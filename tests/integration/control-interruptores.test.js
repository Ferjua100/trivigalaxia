// Panel del profe (docs/CONTROL.md): interruptores de planetas, modos y dificultades por la API, y su efecto en las
// partidas individuales, la tienda, el reto diario, las misiones, el Repaso y los deberes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { doHomework, newGroup, newStudent, newTeacher, sendHomework } from '../clases-kit.js';
import { fails, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';
import { MISSIONS_BY_ID } from '../../server/data/missions.js';
import { CONTROL } from '../../shared/constants.js';

const NOTHING_OFF = { packsOff: [], modesOff: [], difficultiesOff: [], soundsOff: false, emotesOff: false, messagesOn: false, plansOn: false, globeOn: false, reportsOff: false, clansOff: false };

async function setup(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  srv.setNow('2031-03-10T11:00:00Z'); // lunes
  const teacher = await newTeacher(srv);
  const pupil = await srv.registerUser({ grade: 3 });
  const set = (patch, who = teacher) => ok(who.client.patch('/api/teacher/control', patch));
  return { srv, teacher, pupil, set, get: (path, who = pupil) => ok(who.client.get(path)) };
}
const lockedBy = async (promise, reason) => {
  const error = await fails(promise, 403, 'locked');
  assert.equal(error.details.reason, reason);
  return error;
};
const abandon = (who) => ok(who.client.post('/api/games/current/abandon'));

// ───────────────────────── panel ─────────────────────────

test('el panel es solo para profes, y se comprueba en cada petición', async (t) => {
  const { srv, teacher, pupil, set } = await setup(t);
  assert.equal((await srv.client().get('/api/teacher/control')).status, 401);
  await fails(pupil.client.get('/api/teacher/control'), 403, 'teacher_required');
  await fails(pupil.client.patch('/api/teacher/control', { modes: { wheel: false } }), 403, 'teacher_required');
  await set({ modes: { wheel: false } });
  srv.services.users.setTeacher(teacher.id, false);
  await fails(teacher.client.patch('/api/teacher/control', { modes: { wheel: true } }), 403, 'teacher_required');
  assert.deepEqual(srv.services.control.view().modesOff, ['wheel'], 'lo apagado sigue apagado aunque el profe deje de serlo');
});

test('GET y PATCH del panel: forma, dos profes a la vez, sin cambios no avisa', async (t) => {
  const { srv, teacher, pupil, set, get } = await setup(t);
  const other = await newTeacher(srv);
  const panel = await get('/api/teacher/control', teacher);
  assert.deepEqual(Object.keys(panel), ['packs', 'modes', 'difficulties', 'sounds', 'emotes', 'messages', 'plans', 'globe', 'reports', 'clans', 'storePacks', 'updatedAt', 'updatedBy']);
  assert.deepEqual(panel.packs[0], {
    id: 'alfa', name: 'Planeta alfa', subject: 'Asignatura alfa', emoji: '🪐', colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings',
    unlock: { type: 'free' }, free: true, on: true, owners: 3,
  });
  assert.deepEqual([panel.packs.length, panel.packs[2].free, panel.packs[2].owners], [8, false, 0]);
  assert.deepEqual(panel.modes, CONTROL.switchableModes.map((id) => ({ id, on: true })));
  assert.deepEqual(panel.difficulties, [{ d: 1, on: true, locked: true }, { d: 2, on: true, locked: false }, { d: 3, on: true, locked: false }, { d: 4, on: true, locked: false }]);
  assert.deepEqual([panel.updatedAt, panel.updatedBy], [null, null]);

  const ws = await srv.connectWs({ client: pupil.client });
  await ws.waitFor('hello');
  const changed = await set({ packs: { gamma: false } });
  assert.equal(changed.updatedBy, teacher.username);
  assert.match(changed.updatedAt, /^2031-03-10T11:00:/);
  assert.equal(changed.packs.find((p) => p.id === 'gamma').on, false);
  assert.deepEqual((await ws.waitFor('control_changed')).control, { ...NOTHING_OFF, packsOff: ['gamma'] });
  await set({ difficulties: { 4: false } }, other);
  assert.deepEqual((await ws.waitFor('control_changed')).control, { packsOff: ['gamma'], modesOff: [], difficultiesOff: [4], soundsOff: false, emotesOff: false, messagesOn: false, plansOn: false, globeOn: false, reportsOff: false, clansOff: false }, 'el segundo profe no pisa al primero');
  assert.equal((await set({ packs: { gamma: false } })).updatedBy, other.username, 'sin cambios, sigue constando el último de verdad');
  await set({ packs: { gamma: true } });
  assert.deepEqual((await ws.waitFor('control_changed')).control.packsOff, [], 'el PATCH sin cambios no ha avisado');

  assert.equal((await fails(teacher.client.patch('/api/teacher/control', { packs: { alfa: false, beta: false } }), 409, 'conflict')).details.reason, 'last_free_pack');
  await fails(teacher.client.patch('/api/teacher/control', { modes: { classic: false } }), 400, 'validation');
  assert.deepEqual((await get('/api/me')).control, { ...NOTHING_OFF, difficultiesOff: [4] });
});

// ───────────────────────── planetas ─────────────────────────

test('planeta apagado: quien lo tiene lo ve en gris y no lo juega; quien no, no lo ve; al encenderlo todo sigue igual', async (t) => {
  const { srv, teacher, pupil, set, get } = await setup(t);
  srv.services.packs.addOwned(pupil.id, 'gamma', 'test');
  srv.db.prepare("INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, 'gamma', 1, 3, 0)").run(pupil.id);
  const newcomer = await srv.registerUser();
  const paths = ['/api/packs', '/api/adventure', `/api/profile/${pupil.username}`];
  const before = await Promise.all(paths.map((path) => get(path)));
  await set({ packs: { gamma: false } });

  const list = await get('/api/packs');
  assert.deepEqual(list.packs.filter((p) => p.off).map((p) => [p.id, p.owned, p.adventure.stars]), [['gamma', true, 3]]);
  assert.deepEqual(list.totals, before[0].totals, 'los totales de la colección no cambian');
  const map = await get('/api/adventure');
  const planet = map.planets.find((p) => p.packId === 'gamma');
  assert.deepEqual([planet.off, planet.owned, planet.stars, planet.nextLevel], [true, true, 3, null]);
  assert.deepEqual(map.totals, before[1].totals);
  assert.equal((await get('/api/adventure/gamma')).planet.off, true);

  // Quien no lo tiene, y los visitantes, no lo ven. El profe sí.
  assert.equal((await get('/api/packs', newcomer)).packs.some((p) => p.id === 'gamma'), false);
  assert.equal((await get('/api/packs', newcomer)).totals.total, 8);
  assert.equal((await get('/api/adventure', newcomer)).planets.some((p) => p.packId === 'gamma'), false);
  await fails(newcomer.client.get('/api/packs/gamma'), 404, 'not_found');
  await fails(newcomer.client.get('/api/adventure/gamma'), 404, 'not_found');
  assert.equal((await ok(srv.client().get('/api/packs'))).packs.length, 7);
  await fails(srv.client().get('/api/packs/gamma'), 404, 'not_found');
  assert.equal((await get('/api/packs', teacher)).packs.find((p) => p.id === 'gamma').off, true);
  assert.equal((await get('/api/packs/gamma')).pack.off, true);

  // No se puede empezar nada con él, ni siquiera el profe.
  for (const mode of ['classic', 'timeattack', 'survival']) {
    const error = await lockedBy(pupil.client.post('/api/games', { mode, packIds: ['alfa', 'gamma'], difficulty: 1 }), 'pack_off');
    assert.equal(error.message, 'Tu profe ha apagado este planeta por ahora.');
  }
  await lockedBy(pupil.client.post('/api/games', { mode: 'adventure', packId: 'gamma', level: 1 }), 'pack_off');
  await lockedBy(newcomer.client.post('/api/games', { mode: 'classic', packIds: ['gamma'], trial: true }), 'pack_off');
  srv.services.packs.addOwned(teacher.id, 'gamma', 'test');
  await lockedBy(teacher.client.post('/api/games', { mode: 'classic', packIds: ['gamma'] }), 'pack_off');

  await set({ packs: { gamma: true } });
  assert.deepEqual(await Promise.all(paths.map((path) => get(path))), before, 'al encenderlo, todo como estaba');
});

test('planeta apagado: ni se vende, ni es la oferta del día, ni sale en cofres; lo ya tuyo sigue en la tienda como tuyo', async (t) => {
  const { srv, pupil, set, get } = await setup(t);
  srv.db.prepare('UPDATE users SET coins = 5000, gems = 100 WHERE id = ?').run(pupil.id);
  srv.services.packs.addOwned(pupil.id, 'delta', 'test');
  await set({ packs: { gamma: false, delta: false } });
  const shop = await get('/api/shop');
  assert.deepEqual(shop.packs.filter((p) => ['gamma', 'delta'].includes(p.id)).map((p) => [p.id, p.off, p.state]), [['delta', true, 'owned']]);
  await lockedBy(pupil.client.post('/api/shop/buy', { kind: 'pack', id: 'gamma' }), 'pack_off');
  await fails(pupil.client.post('/api/shop/buy', { kind: 'pack', id: 'delta' }), 409, 'already_owned');
  assert.equal((await get('/api/me')).user.coins, 5000, 'no se ha cobrado nada');

  // Muchos días y muchos cofres: nunca sale. Y apagar un planeta que no era la oferta no la cambia.
  const offers = (days) => days.map((day) => srv.services.shop.dailyOffer(day)?.id);
  const days = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2031, 0, 1 + i)).toISOString().slice(0, 10));
  const off = offers(days);
  await set({ packs: { gamma: true } });
  const on = offers(days);
  assert.ok(on.includes('gamma'), 'encendido sí toca algún día');
  assert.ok(!off.includes('gamma'));
  on.forEach((id, i) => { if (id !== 'gamma') assert.equal(off[i], id); });
  await set({ packs: { gamma: false } });
  assert.deepEqual(srv.services.chests.lockedPaidPackIds(pupil.id), []);
  for (let i = 0; i < 60; i++) srv.services.inventory.addChest(pupil.id, 'gold', 'test');
  for (const { id } of srv.db.prepare('SELECT id FROM chests WHERE user_id = ?').all(pupil.id)) srv.services.chests.open(pupil.id, id);
  assert.equal(srv.services.packs.owns(pupil.id, 'gamma'), false);
});

test('desbloqueos automáticos: esperan mientras está apagado y llegan al encenderlo, en la siguiente partida', async (t) => {
  const { srv, pupil, set } = await setup(t);
  const owns = (id) => srv.services.packs.owns(pupil.id, id);
  await set({ packs: { nivel: false, estrellas: false } });
  const levelUp = srv.services.rewards.grant(pupil.id, { xp: 150 }, { reason: 'test' });
  assert.ok(!JSON.stringify(levelUp).includes('"nivel"'), 'la subida de nivel no anuncia un planeta que no da');
  srv.db.prepare("INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, 'alfa', 1, 3, 0)").run(pupil.id);
  srv.services.progression.checkUnlocks(pupil.id);
  assert.deepEqual([owns('nivel'), owns('estrellas')], [false, false]);

  await set({ packs: { nivel: true, estrellas: true } });
  assert.deepEqual([owns('nivel'), owns('estrellas')], [false, false], 'encender no recorre todas las cuentas');
  const { question } = await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const { end } = await playToEnd(pupil.client, question);
  assert.deepEqual([owns('nivel'), owns('estrellas')], [true, true]);
  assert.deepEqual(end.rewards.packs.map((p) => p.id ?? p).sort(), ['estrellas', 'nivel'], 'y sale en las recompensas de la partida');
});

test('al volver a encenderlo, también llega en la siguiente entrada de otro día', async (t) => {
  const { srv, pupil, set, get } = await setup(t);
  await set({ packs: { racha: false } });
  srv.advanceDays(1);
  await get('/api/me');
  assert.equal(srv.services.packs.owns(pupil.id, 'racha'), false);
  await set({ packs: { racha: true } });
  srv.advanceDays(1);
  await get('/api/me');
  assert.equal(srv.services.packs.owns(pupil.id, 'racha'), true);
});

// ───────────────────────── modos y dificultades ─────────────────────────

test('modos apagados: no se pueden empezar, tampoco el profe; Partida rápida siempre', async (t) => {
  const { srv, teacher, pupil, set, get } = await setup(t);
  await set({ modes: Object.fromEntries(CONTROL.switchableModes.map((id) => [id, false])) });
  const bodies = { timeattack: { packIds: ['alfa'] }, survival: { packIds: ['alfa'] }, adventure: { packId: 'alfa', level: 1 }, daily: {}, review: {} };
  for (const who of [pupil, teacher]) {
    for (const [mode, body] of Object.entries(bodies)) {
      const error = await lockedBy(who.client.post('/api/games', { mode, ...body }), 'mode_off');
      assert.equal(error.message, 'Tu profe ha apagado este modo por ahora.');
      assert.equal(error.details.mode, mode);
    }
  }
  const daily = await get('/api/daily');
  assert.deepEqual([daily.wheel.available, daily.wheel.off], [false, true]);
  await lockedBy(pupil.client.post('/api/daily/wheel/spin'), 'mode_off');
  const challenge = await get('/api/daily-challenge');
  assert.deepEqual([challenge.status, challenge.canPlay, challenge.off], ['unavailable', false, true]);
  const { notices } = await get('/api/me');
  assert.deepEqual([notices.wheel, notices.dailyChallenge, notices.review], [false, false, 0]);

  await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'] });
  await abandon(pupil);
  await set({ modes: { wheel: true, daily: true } });
  assert.equal((await get('/api/daily')).wheel.available, true);
  assert.equal((await get('/api/me')).notices.dailyChallenge, true);
  srv.advanceDays(1);
  await get('/api/me');
  await set({ modes: { wheel: false } });
  srv.advanceDays(1);
  assert.equal((await get('/api/me')).user.streak.current, 3, 'los días que ha venido no dependen de la ruleta');
});

test('dificultades apagadas: no se eligen, y donde la pone el juego se usa la encendida más alta que no la supere', async (t) => {
  const { srv, pupil, set, get } = await setup(t);
  await ok(pupil.client.patch('/api/me/settings', { difficulty: 3 }));
  await set({ difficulties: { 2: false, 3: false } });
  const error = await lockedBy(pupil.client.post('/api/games', { mode: 'classic', packIds: ['alfa'], difficulty: 3 }), 'difficulty_off');
  assert.equal(error.message, 'Tu profe ha apagado esta dificultad por ahora.');
  await lockedBy(pupil.client.patch('/api/me/settings', { difficulty: 2 }), 'difficulty_off');
  await ok(pupil.client.patch('/api/me/settings', { sound: false, difficulty: 3 }));
  assert.equal((await get('/api/me')).user.settings.difficulty, 3, 'su preferencia se conserva');

  // La recordada (Difícil) baja a Fácil; nunca sale una pregunta apagada.
  const difficulties = async (body, decide, who = pupil) => {
    const { question } = await startGame(who.client, body);
    const { questions, end } = await playToEnd(who.client, question, decide);
    return { ds: questions.map((q) => q.d), end };
  };
  assert.deepEqual(new Set((await difficulties({ mode: 'classic', packIds: ['alfa'] })).ds), new Set([1]));
  assert.deepEqual(new Set((await difficulties({ mode: 'daily' })).ds), new Set([1]));
  srv.services.users.setGrade(pupil.id, 6);
  const auto = (await difficulties({ mode: 'classic', packIds: ['alfa'], difficulty: 'auto' })).ds;
  assert.deepEqual(auto.slice(0, 1), [1]);
  assert.ok(auto.every((d) => d === 1 || d === 4), `salta de Fácil a Experto: ${auto}`);
  const survival = await difficulties({ mode: 'survival', packIds: ['alfa'], difficulty: 1 }, (n) => n <= 18);
  assert.ok(survival.ds.every((d) => d === 1 || d === 4), String(survival.ds));
  assert.ok(survival.ds.includes(4), 'con bastantes aciertos llega a la siguiente encendida');
  srv.db.prepare("INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) SELECT ?, 'alfa', value, 3, 0 FROM json_each('[1,2,3,4,5,6,7,8,9]')").run(pupil.id);
  const boss = await difficulties({ mode: 'adventure', packId: 'alfa', level: 10 });
  assert.ok(boss.ds.every((d) => d === 1 || d === 4), String(boss.ds));
});

test('si las preguntas de lo encendido no llegan, la partida no usa las apagadas', async (t) => {
  const { pupil, set } = await setup(t, { packs: [{ id: 'alfa', questionsPerDifficulty: 100 }, { id: 'beta' }] });
  await set({ difficulties: { 2: false, 3: false, 4: false } });
  const { question } = await startGame(pupil.client, { mode: 'timeattack', packIds: ['alfa'], difficulty: 1 });
  let next = question;
  for (let i = 0; i < 110 && next; i++) {
    assert.equal(next.d, 1);
    const body = await ok(sendAnswer(pupil.client, next, true, { advance: true }));
    next = body.finished ? null : body.question;
  }
});

test('lo que ya está en marcha se termina: la partida acaba con lo que tenía', async (t) => {
  const { srv, pupil, set, get } = await setup(t);
  srv.services.packs.addOwned(pupil.id, 'gamma', 'test');
  const survival = await startGame(pupil.client, { mode: 'survival', packIds: ['gamma'], difficulty: 2 });
  await set({ packs: { gamma: false }, modes: { survival: false }, difficulties: { 3: false, 4: false } });
  assert.equal((await get('/api/games/current')).game.id, survival.game.id);
  const { questions, end } = await playToEnd(pupil.client, survival.question, (n) => n <= 6);
  assert.ok(questions.every((q) => q.packId === 'gamma'));
  assert.deepEqual([...new Set(questions.map((q) => q.d))], [2, 3], 'con las dificultades que había al empezar');
  assert.equal(end.finished, true);
  await lockedBy(pupil.client.post('/api/games', { mode: 'survival', packIds: ['alfa'] }), 'mode_off');
});

// ───────────────────────── reto diario ─────────────────────────

test('reto diario: las preguntas del día se fijan y sobreviven a cambios del panel y a un reinicio; mañana ya cambian', async (t) => {
  const { srv, pupil, set } = await setup(t);
  const challenge = srv.services.dailyChallenge;
  const ids = () => challenge.questionsFor().map((q) => q.id);
  const first = ids();
  assert.equal(first.length, 10);
  assert.ok(first.some((id) => id.startsWith('beta')) && first.some((id) => id.startsWith('alfa')));
  assert.deepEqual(JSON.parse(srv.db.prepare("SELECT value FROM app_kv WHERE key = 'daily:questions'").get().value), { day: '2031-03-10', ids: first });
  await set({ packs: { beta: false }, difficulties: { 2: false, 3: false, 4: false } });
  assert.deepEqual(ids(), first);
  // Un reinicio: el servicio nuevo no tiene nada en memoria.
  const { default: createDailyChallenge } = await import('../../server/services/dailyChallenge.js');
  const restarted = createDailyChallenge({ ...srv.ctx, registry: { ...srv.ctx.registry, addMeNotice() {} } });
  assert.deepEqual(restarted.questionsFor().map((q) => q.id), first);
  const { question } = await startGame(pupil.client, { mode: 'daily' });
  assert.deepEqual((await playToEnd(pupil.client, question)).questions.map((q) => q.id), first);

  srv.advanceDays(1);
  const tomorrow = challenge.questionsFor();
  assert.equal(tomorrow.length, 10);
  assert.ok(tomorrow.every((q) => q.packId === 'alfa' && q.d === 1));
  assert.equal(JSON.parse(srv.db.prepare("SELECT value FROM app_kv WHERE key = 'daily:questions'").get().value).day, '2031-03-11', 'solo se guarda el día en curso');
});

test('reto diario: si el contenido cambia y falta una pregunta guardada, se eligen otras', async (t) => {
  const { srv } = await setup(t);
  srv.db.prepare("INSERT INTO app_kv (key, value, updated_at) VALUES ('daily:questions', ?, 0)").run(JSON.stringify({ day: '2031-03-10', ids: ['alfa-1-001', 'marte-1-001'] }));
  assert.equal(srv.services.dailyChallenge.questionsFor().length, 10);
});

// ───────────────────────── repaso y deberes ─────────────────────────

test('repaso: lo apagado se guarda pero no sale, y vuelve al encenderlo', async (t) => {
  const { srv, pupil, set, get } = await setup(t);
  const miss = (packId, d, n) => srv.services.activity.recordAnswer({ userId: pupil.id, questionId: `${packId}-${d}-00${n}`, packId, difficulty: d, correct: false, ms: 900, streak: 0, mode: 'classic', online: false });
  [['alfa', 1, 1], ['alfa', 3, 1], ['beta', 1, 1], ['beta', 1, 2]].forEach((args) => miss(...args));
  assert.equal((await get('/api/review')).pending, 4);
  await set({ packs: { beta: false }, difficulties: { 3: false } });
  assert.equal((await get('/api/review')).pending, 1);
  assert.equal((await get('/api/me')).notices.review, 1);
  const { question } = await startGame(pupil.client, { mode: 'review' });
  const { questions, end } = await playToEnd(pupil.client, question);
  assert.deepEqual(questions.map((q) => q.id), ['alfa-1-001']);
  assert.equal(end.summary.review.remaining, 1, 'un acierto no basta para quitarla, y las apagadas no se cuentan');
  await set({ packs: { alfa: false, beta: true } });
  assert.equal((await get('/api/review')).pending, 2);
  await set({ packs: { alfa: true }, difficulties: { 3: true } });
  assert.equal((await get('/api/review')).pending, 4);
});

test('deberes: no se preparan con lo apagado, pero los ya mandados se hacen enteros', async (t) => {
  const { srv, teacher, set } = await setup(t);
  const group = await newGroup(teacher);
  const student = await newStudent(srv, group);
  const homework = await sendHomework(srv, teacher, group, { packIds: ['gamma'], difficulty: 3, count: 5 });
  await set({ packs: { gamma: false }, difficulties: { 3: false }, modes: { review: false, survival: false } });
  const preview = (body) => teacher.client.post('/api/groups/homework/preview', { packIds: ['alfa'], difficulty: 1, count: 5, ...body });
  assert.equal((await lockedBy(preview({ packIds: ['alfa', 'gamma'] }), 'pack_off')).message, 'Ese planeta está apagado. Enciéndelo en el Panel del profe.');
  await lockedBy(preview({ difficulty: 3 }), 'difficulty_off');
  await ok(preview({}));
  const { body, ids } = await doHomework(student, homework);
  assert.equal(body.finished, true);
  assert.equal(ids.length, 5);
  assert.ok(ids.every((id) => id.startsWith('gamma-3-')));
});

// ───────────────────────── misiones ─────────────────────────

/** Pone a mano las misiones del día (o de la semana) de un jugador. */
function deal(srv, userId, period, ids) {
  srv.services.missions.list(userId);
  const { day, week } = srv.services.missions.list(userId);
  const key = period === 'daily' ? day : week;
  srv.db.prepare('DELETE FROM missions_state WHERE user_id = ? AND period = ?').run(userId, period);
  ids.forEach((id, slot) => srv.db.prepare('INSERT INTO missions_state (user_id, period, period_key, mission_id, slot, target) VALUES (?, ?, ?, ?, ?, ?)')
    .run(userId, period, key, id, slot, MISSIONS_BY_ID.get(id).target));
}

test('misiones: las que se vuelven imposibles se cambian por otras, sin tocar las completadas ni sus premios', async (t) => {
  const { srv, pupil, set, get } = await setup(t);
  const daily = async () => (await get('/api/missions')).daily.missions;
  deal(srv, pupil.id, 'daily', ['d-reto-diario', 'd-campana-2', 'd-aciertos-35']);
  srv.db.prepare("UPDATE missions_state SET progress = 2, completed_at = 1 WHERE user_id = ? AND mission_id = 'd-campana-2'").run(pupil.id);
  srv.db.prepare("UPDATE missions_state SET progress = 7 WHERE user_id = ? AND mission_id = 'd-aciertos-35'").run(pupil.id);
  await set({ modes: { daily: false, adventure: false, survival: false, timeattack: false, quick: false } });
  const after = await daily();
  assert.equal(after.length, 3);
  assert.ok(!['d-reto-diario', 'd-supervivencia-10', 'd-contrarreloj-8', 'd-online-1', 'd-estrellas-5'].includes(after[0].id), after[0].id);
  assert.deepEqual([after[0].slot, after[0].progress, after[0].completed], [0, 0, false]);
  assert.deepEqual([after[1].id, after[1].claimable], ['d-campana-2', true]);
  assert.deepEqual([after[2].id, after[2].progress], ['d-aciertos-35', 7]);
  assert.deepEqual(await daily(), after, 'no baila en cada visita');
  await ok(pupil.client.post('/api/missions/d-campana-2/claim'));
  await set({ modes: { daily: true, adventure: true } });
  assert.equal((await daily())[0].id, after[0].id, 'volver a encender no la cambia otra vez');
});

test('misiones de planetas distintos: cuentan los planetas encendidos que le quedan', async (t) => {
  const { srv, pupil, set, get } = await setup(t);
  srv.services.packs.addOwned(pupil.id, 'gamma', 'test');
  deal(srv, pupil.id, 'daily', ['d-planetas-3', 'd-aciertos-20', 'd-combo-5']);
  const first = async () => (await get('/api/missions')).daily.missions[0];
  await set({ packs: { delta: false } });
  assert.equal((await first()).id, 'd-planetas-3', 'todavía puede: alfa, beta y gamma');
  srv.db.prepare("UPDATE missions_state SET progress = 1, data = ? WHERE user_id = ? AND mission_id = 'd-planetas-3'").run(JSON.stringify({ seen: ['gamma'] }), pupil.id);
  await set({ packs: { gamma: false } });
  assert.deepEqual([(await first()).id, (await first()).progress], ['d-planetas-3', 1], 'gamma ya está contado');
  await set({ packs: { beta: false } });
  assert.notEqual((await first()).id, 'd-planetas-3');
});

test('misiones: la que está cumpliendo ahora mismo no se le quita a mitad de partida', async (t) => {
  const { srv, pupil, set, get } = await setup(t);
  deal(srv, pupil.id, 'daily', ['d-reto-diario', 'd-supervivencia-10', 'd-combo-8']);
  const { question } = await startGame(pupil.client, { mode: 'daily' });
  await set({ modes: { daily: false, survival: false } });
  const during = (await get('/api/missions')).daily.missions;
  assert.equal(during[0].id, 'd-reto-diario');
  assert.notEqual(during[1].id, 'd-supervivencia-10');
  const { end } = await playToEnd(pupil.client, question);
  assert.ok(end.rewards.missions.some((m) => m.id === 'd-reto-diario' && m.completed));
  assert.equal((await get('/api/missions')).daily.missions[0].claimable, true);
});

test('misiones: sin abrir la pantalla, el recambio empieza a contar desde la siguiente respuesta', async (t) => {
  const { srv, pupil, set } = await setup(t);
  deal(srv, pupil.id, 'daily', ['d-reto-diario', 'd-campana-2', 'd-supervivencia-10']);
  deal(srv, pupil.id, 'weekly', ['w-reto-3', 'w-campana-8', 'w-supervivencia-15']);
  await set({ modes: { daily: false, adventure: false, survival: false } });
  const { question } = await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  await playToEnd(pupil.client, question);
  const rows = srv.db.prepare('SELECT mission_id AS id, progress FROM missions_state WHERE user_id = ?').all(pupil.id);
  assert.equal(rows.length, 6);
  for (const { id } of rows) assert.ok(!MISSIONS_BY_ID.get(id).requires?.modes?.every((mode) => ['daily', 'adventure', 'survival'].includes(mode)), id);
  assert.ok(rows.some((row) => row.progress > 0));
});

test('misiones: a un alumno nuevo no se le reparten imposibles', async (t) => {
  const { srv, set } = await setup(t);
  await set({ modes: { daily: false, adventure: false, survival: false, timeattack: false, ladder: false, review: false, quick: false, private: false } });
  for (let i = 0; i < 12; i++) {
    const { client } = await srv.registerUser();
    const { daily, weekly } = await ok(client.get('/api/missions'));
    assert.deepEqual([daily.missions.length, weekly.missions.length], [3, 3]);
    for (const { id } of [...daily.missions, ...weekly.missions]) assert.equal(MISSIONS_BY_ID.get(id).requires?.modes, undefined, id);
  }
});
