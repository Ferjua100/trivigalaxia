// Piezas sueltas del juego online: bots, trofeos, informes de clase, configuración de sala y tiempos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoreTestContext, createTestContext } from '../helpers.js';
import { DIFFICULTIES, LEAGUES, ROOM, TROPHY_DELTAS, pointsForAnswer } from '../../shared/constants.js';
import { AVATARS } from '../../shared/catalog.js';
import { createRng } from '../../server/lib/rng.js';
import { BOT_AVATARS, BOT_BADGE, BOT_NAMES, BOT_PROFILES } from '../../server/data/bots.js';
import { botAccuracy, createBots, pickBotCount, planBotAnswer } from '../../server/realtime/lib/bots.js';
import { DEFAULT_TIMINGS, mergeTimings, scaledTimings } from '../../server/realtime/lib/timings.js';
import { applyConfigPatch, defaultRoomConfig, parseGuestName, parseRoomCode } from '../../server/realtime/lib/config.js';
import { reportToCsv } from '../../server/services/classReports.js';
import { leagueProgress, trophyDelta } from '../../server/services/trophies.js';
import { containsProfanity } from '../../server/lib/profanity.js';

const thrownCode = (fn) => {
  try { fn(); } catch (err) { return err.code ?? err.constructor.name; }
  return null;
};

// ───────── bots ─────────

test('bots: los datos son válidos y aptos para niños', () => {
  assert.ok(BOT_NAMES.length >= 20);
  assert.equal(new Set(BOT_NAMES).size, BOT_NAMES.length, 'sin nombres repetidos');
  for (const name of BOT_NAMES) assert.ok(!containsProfanity(name), name);
  for (const avatar of BOT_AVATARS) assert.equal(AVATARS.find((a) => a.id === avatar)?.species, 'robot', `${avatar} debe ser un robot`);
  for (const profile of BOT_PROFILES) {
    for (const d of [1, 2, 3]) assert.ok(profile.accuracy[d] > 0.3 && profile.accuracy[d] < 0.9);
    assert.ok(profile.accuracy[1] >= profile.accuracy[2] && profile.accuracy[2] >= profile.accuracy[3], 'acierta menos cuanto más difícil');
    assert.ok(profile.speed[0] < profile.speed[1]);
  }
});

test('bots: siempre van marcados con 🤖 y no se repiten en una sala', () => {
  const rng = createRng('bots');
  for (let i = 0; i < 50; i++) {
    const bots = createBots(3, rng);
    assert.equal(new Set(bots.map((bot) => bot.name)).size, 3);
    for (const bot of bots) {
      assert.ok(bot.name.endsWith(BOT_BADGE), bot.name);
      assert.ok(BOT_AVATARS.includes(bot.avatar));
    }
  }
});

test('bots: el número de bots completa la sala sin pasar de 4 jugadores', () => {
  const rng = createRng('count');
  for (let i = 0; i < 300; i++) {
    const alone = pickBotCount(1, rng);
    assert.ok(alone >= 1 && alone <= 3, 'un jugador solo siempre tiene rival');
    assert.ok(pickBotCount(2, rng) <= 2);
    assert.ok(pickBotCount(3, rng) <= 1);
    assert.equal(pickBotCount(4, rng), 0);
  }
});

test('bots: contestan algo válido, dentro del tiempo y nunca antes del mínimo', () => {
  const rng = createRng('plan');
  const [bot] = createBots(1, rng);
  const multiple = { t: 'multiple', order: [2, 0, 3, 1], correct: 1 };
  const truefalse = { t: 'truefalse', order: null, correct: false };
  for (let i = 0; i < 500; i++) {
    const d = (i % 3) + 1;
    const key = i % 4 === 0 ? truefalse : multiple;
    const plan = planBotAnswer(bot, { question: { d, t: key.t }, key, durationMs: 20_000, minMs: 1500, botCount: 2, rng });
    assert.ok(plan.delayMs >= 1500 && plan.delayMs <= 20_000, `tarda ${plan.delayMs}`);
    assert.equal(plan.correct, plan.answer === key.correct);
    if (key.t === 'truefalse') assert.equal(typeof plan.answer, 'boolean');
    else assert.ok(Number.isInteger(plan.answer) && plan.answer >= 0 && plan.answer <= 3);
  }
  assert.ok(botAccuracy(bot, { d: 1, t: 'multiple' }, 1) > botAccuracy(bot, { d: 3, t: 'multiple' }, 3), 'más difícil y más rivales = menos aciertos');
});

/** Simula batallas de 7 preguntas de un humano «medio» (70 % de aciertos) contra los bots. */
function humanWinRate({ matches, accuracy, seed }) {
  const rng = createRng(seed);
  let wins = 0;
  for (let m = 0; m < matches; m++) {
    const d = rng.int(1, 3);
    const durationMs = DIFFICULTIES[d].seconds * 1000;
    const botCount = pickBotCount(1, rng);
    const bots = createBots(botCount, rng).map((bot) => ({ bot, score: 0, streak: 0 }));
    const human = { score: 0, streak: 0 };
    for (let q = 0; q < 7; q++) {
      const t = rng.chance(0.2) ? 'truefalse' : 'multiple';
      const key = t === 'truefalse' ? { t, order: null, correct: true } : { t, order: [0, 1, 2, 3], correct: 1 };
      const hit = rng.chance(accuracy);
      const spent = 0.2 + 0.4 * rng();
      human.streak = hit ? human.streak + 1 : 0;
      if (hit) human.score += pointsForAnswer({ difficulty: d, remainingRatio: 1 - spent, streak: human.streak });
      for (const rival of bots) {
        const plan = planBotAnswer(rival.bot, { question: { d, t }, key, durationMs, minMs: 1500, botCount, rng });
        rival.streak = plan.correct ? rival.streak + 1 : 0;
        if (plan.correct) rival.score += pointsForAnswer({ difficulty: d, remainingRatio: 1 - plan.delayMs / durationMs, streak: rival.streak });
      }
    }
    if (human.score > Math.max(...bots.map((rival) => rival.score))) wins++;
  }
  return wins / matches;
}

test('bots: un niño de nivel medio les gana a menudo (55-60 % aprox.)', () => {
  const rate = humanWinRate({ matches: 6000, accuracy: 0.7, seed: 'equilibrio' });
  assert.ok(rate > 0.5 && rate < 0.67, `el humano medio gana el ${(rate * 100).toFixed(1)} %`);
  const beginner = humanWinRate({ matches: 3000, accuracy: 0.55, seed: 'novato' });
  assert.ok(beginner > 0.25, `un principiante también gana a veces (${(beginner * 100).toFixed(1)} %)`);
  const expert = humanWinRate({ matches: 3000, accuracy: 0.9, seed: 'experto' });
  assert.ok(expert > rate, 'quien sabe más, gana más');
});

// ───────── trofeos ─────────

test('trofeos: el cambio por puesto sale de TROPHY_DELTAS', () => {
  for (const [players, table] of Object.entries(TROPHY_DELTAS)) {
    table.forEach((delta, i) => assert.equal(trophyDelta(Number(players), i + 1), delta));
  }
  assert.throws(() => trophyDelta(5, 1), TypeError);
  assert.throws(() => trophyDelta(2, 3), TypeError);
  assert.throws(() => trophyDelta(2, 0), TypeError);
});

test('trofeos: liga actual, siguiente liga y progreso', () => {
  const start = leagueProgress(0);
  assert.equal(start.league.id, 'bronce');
  assert.equal(start.nextLeague.id, 'plata');
  assert.equal(start.nextLeague.missing, LEAGUES[1].min);
  assert.equal(start.progress, 0);
  const half = leagueProgress(350);
  assert.equal(half.league.id, 'plata');
  assert.equal(half.progress, 0.5);
  const top = leagueProgress(5000);
  assert.equal(top.league.id, 'leyenda');
  assert.equal(top.nextLeague, null);
  assert.equal(top.progress, 1);
});

test('trofeos: se aplican sin bajar de cero y avisan del cambio de liga', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const user = tc.createUser();
  const { trophies } = tc.services;

  const loss = trophies.applyBattleResult(user.id, { players: 2, place: 2 });
  assert.equal(loss.expected, -12);
  assert.equal(loss.delta, 0, 'con 0 trofeos no se puede perder nada');
  assert.equal(loss.trophies, 0);

  const win = trophies.applyBattleResult(user.id, { players: 4, place: 1 });
  assert.equal(win.delta, 28);
  assert.equal(win.leagueChanged, false);

  tc.services.progression.addTrophies(user.id, 160);
  const promoted = trophies.applyBattleResult(user.id, { players: 3, place: 1 });
  assert.equal(promoted.trophies, 213);
  assert.equal(promoted.leagueChanged, true);
  assert.equal(promoted.previousLeague.id, 'bronce');
  assert.equal(promoted.league.id, 'plata');

  const fourth = trophies.applyBattleResult(user.id, { players: 4, place: 4 });
  assert.equal(fourth.delta, -15);
  assert.equal(fourth.league.id, 'bronce');
  assert.deepEqual(trophies.summary(user.id).bestTrophies, 213);
  assert.throws(() => trophies.applyBattleResult(user.id, { players: 7, place: 1 }), TypeError);
});

// ───────── informes de clase ─────────

const SAMPLE_REPORT = {
  title: 'Mates 3.º B', roomCode: 'AB2CD', teams: null,
  summary: { players: 2, questions: 2, avgCorrectPct: 50, avgScore: 100 },
  players: [
    { place: 1, name: 'Lucía; "la rápida"', isGuest: true, userId: null, team: null, score: 200, correct: 2, answered: 2, total: 2, correctPct: 100, avgMs: 2340, left: false },
    { place: 2, name: '=SUMA(A1)', isGuest: false, userId: 7, team: null, score: 0, correct: 0, answered: 1, total: 2, correctPct: 0, avgMs: null, left: false },
  ],
  questions: [
    { index: 0, id: 'q1', t: 'multiple', q: '¿Cuánto es 2 + 2?', options: ['3', '4', '5', '22'], correctAnswer: 1, answers: 2, correct: 1, noAnswer: 0, correctPct: 50, distribution: [1, 1, 0, 0], avgMs: 3000, skipped: false },
    { index: 1, id: 'q2', t: 'truefalse', q: 'El Sol es una estrella.', options: null, correctAnswer: true, answers: 1, correct: 1, noAnswer: 1, correctPct: 50, distribution: { true: 1, false: 0 }, avgMs: 1500, skipped: false },
  ],
};

test('informes: el CSV lleva BOM, separador «;», comillas donde hacen falta y ninguna fórmula', () => {
  const csv = reportToCsv(SAMPLE_REPORT);
  assert.ok(csv.startsWith('\uFEFF'));
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines[0], 'Puesto;Alumno;Tipo;Aciertos;Respondidas;Preguntas;% de acierto;Puntos;Tiempo medio (s)');
  assert.equal(lines[1], '1;"Lucía; ""la rápida""";Invitado;2;2;2;100;200;2,3');
  assert.equal(lines[2], "2;'=SUMA(A1);Cuenta;0;1;2;0;0;");
  assert.equal(lines[3], '', 'línea en blanco entre las dos tablas');
  assert.ok(lines[4].startsWith('N.º;Pregunta;Respuesta correcta;% de acierto'));
  assert.equal(lines[5], '1;¿Cuánto es 2 + 2?;4;50;1;2;0;3,0;3;1;4;1;5;0;22;0');
  assert.equal(lines[6], '2;El Sol es una estrella.;Verdadero;50;1;1;1;1,5;Verdadero;1;Falso;0');
});

test('informes: se puede pedir solo una tabla y los equipos añaden su columna', () => {
  const students = reportToCsv(SAMPLE_REPORT, 'students');
  assert.ok(!students.includes('Pregunta;'));
  const questions = reportToCsv(SAMPLE_REPORT, 'questions');
  assert.ok(!questions.includes('Alumno'));
  const withTeams = reportToCsv({ ...SAMPLE_REPORT, teams: [{ id: 1, name: 'Equipo Cometa' }], players: [{ ...SAMPLE_REPORT.players[0], team: 1 }] }, 'students');
  assert.ok(withTeams.includes('Equipo;Aciertos'));
  assert.ok(withTeams.includes('Invitado;Equipo Cometa;2'));
});

test('informes: solo los ve su autor', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const teacher = tc.createUser();
  const other = tc.createUser();
  const { classReports } = tc.services;
  const id = classReports.save({ hostUserId: teacher.id, roomCode: 'AB2CD', title: 'Mates', packIds: ['alfa'], report: SAMPLE_REPORT });
  assert.equal(classReports.get(teacher.id, id).players.length, 2);
  assert.equal(thrownCode(() => classReports.get(other.id, id)), 'not_found');
  assert.equal(classReports.list(other.id).length, 0);
  const [entry] = classReports.list(teacher.id);
  assert.deepEqual({ id: entry.id, title: entry.title, roomCode: entry.roomCode, playerCount: entry.playerCount, questionCount: entry.questionCount, avgCorrectPct: entry.avgCorrectPct },
    { id, title: 'Mates', roomCode: 'AB2CD', playerCount: 2, questionCount: 2, avgCorrectPct: 50 });
  assert.equal(thrownCode(() => classReports.remove(other.id, id)), 'not_found');
  classReports.remove(teacher.id, id);
  assert.equal(classReports.count(teacher.id), 0);
});

// ───────── configuración y nombres ─────────

test('sala: nombres de invitado filtrados', () => {
  assert.equal(parseGuestName('  Lucía   G  '), 'Lucía G');
  assert.equal(parseGuestName('Equipo 3'), 'Equipo 3');
  assert.equal(thrownCode(() => parseGuestName('L')), 'validation');
  assert.equal(thrownCode(() => parseGuestName('x'.repeat(17))), 'validation');
  assert.equal(thrownCode(() => parseGuestName('<b>hola</b>')), 'bad_name');
  assert.equal(thrownCode(() => parseGuestName('=cmd')), 'bad_name');
  assert.equal(thrownCode(() => parseGuestName('puta')), 'bad_name');
  assert.equal(thrownCode(() => parseGuestName(42)), 'validation');
});

test('sala: códigos de sala', () => {
  assert.equal(parseRoomCode(' ab2cd '), 'AB2CD');
  for (const bad of ['AB2C', 'AB2CDE', 'AB0CD', 'ABICD', 'AB-CD', '', null, 12345]) assert.equal(thrownCode(() => parseRoomCode(bad)), 'validation', String(bad));
});

test('sala: la configuración solo admite valores del contrato y planetas del anfitrión', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const host = tc.createUser();
  const base = defaultRoomConfig(tc.ctx, 'private');
  assert.deepEqual(base.packIds, ['alfa', 'beta']);
  assert.equal(base.powerups, true);
  const patch = (mode, change) => applyConfigPatch(tc.ctx, { mode, hostUserId: host.id, current: defaultRoomConfig(tc.ctx, mode), patch: change });

  const ok = patch('private', { packIds: ['beta'], difficulty: 3, questionCount: 15, seconds: 30, powerups: false, teams: true, teamCount: 3 });
  assert.deepEqual({ ...ok, title: undefined }, { ...base, packIds: ['beta'], difficulty: 3, questionCount: 15, seconds: 30, powerups: false, teams: true, teamCount: 3, title: undefined });

  assert.equal(thrownCode(() => patch('private', { questionCount: 8 })), 'validation');
  assert.equal(thrownCode(() => patch('private', { seconds: 12 })), 'validation');
  assert.equal(thrownCode(() => patch('private', { difficulty: 4 })), 'validation');
  assert.equal(thrownCode(() => patch('private', { teamCount: 5 })), 'validation');
  assert.equal(thrownCode(() => patch('private', { packIds: [] })), 'validation');
  assert.equal(thrownCode(() => patch('private', { packIds: ['alfa', 'alfa'] })), 'validation');
  assert.equal(thrownCode(() => patch('private', { packIds: ['noexiste'] })), 'validation');
  assert.equal(thrownCode(() => patch('private', { packIds: ['gamma'] })), 'locked', 'gamma es de pago y no lo tiene');
  assert.equal(thrownCode(() => patch('private', { packIds: ['custom:1'] })), 'validation', 'sin proveedor de paquetes propios no existen');
  assert.equal(thrownCode(() => patch('private', 'nada')), 'validation');
  assert.equal(patch('private', { pace: 'manual', title: 'x' }).pace, 'auto', 'ritmo y título son solo del modo clase');

  tc.services.rewards.grant(host.id, { packs: ['gamma'] });
  assert.deepEqual(patch('private', { packIds: ['gamma'] }).packIds, ['gamma']);

  const klass = patch('class', { pace: 'manual', title: '  Repaso de mates  ', teams: true, teamCount: 4 });
  assert.deepEqual([klass.pace, klass.title, klass.powerups, klass.emotes, klass.teamCount], ['manual', 'Repaso de mates', false, false, 4]);
  assert.equal(thrownCode(() => patch('class', { powerups: true })), 'validation');
  assert.equal(thrownCode(() => patch('class', { title: 'clase de mierda' })), 'validation');
  assert.equal(thrownCode(() => patch('class', { title: 'x'.repeat(41) })), 'validation');
});

test('sala: paquetes propios mediante el proveedor de preguntas (opcional)', async (t) => {
  // Solo la base: así el proveedor 'custom' es el de este test y no el del área de paquetes propios.
  const tc = await createCoreTestContext();
  t.after(() => tc.close());
  const owner = tc.createUser();
  const stranger = tc.createUser();
  const question = { id: 'custom:9:1', packId: 'custom:9', d: 1, t: 'truefalse', q: 'Mi pregunta es verdadera.', a: true, x: 'Porque sí.' };
  tc.services.questions.registerProvider('custom', { getQuestions: (packId, { userId }) => (packId === 'custom:9' && userId === owner.id ? [question] : null) });
  const patch = (userId, packIds) => applyConfigPatch(tc.ctx, { mode: 'private', hostUserId: userId, current: defaultRoomConfig(tc.ctx, 'private'), patch: { packIds } });
  assert.deepEqual(patch(owner.id, ['alfa', 'custom:9']).packIds, ['alfa', 'custom:9']);
  assert.equal(thrownCode(() => patch(stranger.id, ['custom:9'])), 'validation', 'el paquete de otro no vale');
  assert.equal(thrownCode(() => patch(owner.id, ['custom:404'])), 'validation');
  assert.equal(thrownCode(() => patch(owner.id, ['otro:1'])), 'validation', 'un prefijo sin proveedor no es un paquete');
});

// ───────── tiempos ─────────

test('tiempos: por defecto respetan el contrato y se pueden escalar o ajustar', () => {
  assert.equal(DEFAULT_TIMINGS.matchmakingWaitMs, ROOM.matchmakingWaitMs);
  assert.equal(DEFAULT_TIMINGS.reconnectGraceMs, ROOM.reconnectGraceMs);
  const fast = scaledTimings(0.01);
  assert.equal(fast.reconnectGraceMs, 450);
  assert.equal(fast.secondMs, 10);
  const merged = mergeTimings(DEFAULT_TIMINGS, { revealMs: 5 });
  assert.equal(merged.revealMs, 5);
  assert.equal(merged.countdownMs, DEFAULT_TIMINGS.countdownMs);
  assert.equal(mergeTimings(merged, { scale: 0.5, revealMs: 7 }).countdownMs, DEFAULT_TIMINGS.countdownMs / 2);
  assert.throws(() => mergeTimings(DEFAULT_TIMINGS, { inventado: 5 }), TypeError);
  assert.throws(() => mergeTimings(DEFAULT_TIMINGS, { revealMs: -1 }), TypeError);
});
