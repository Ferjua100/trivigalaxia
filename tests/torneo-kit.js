// Utilidades de los tests del modo torneo (docs/TORNEO.md §17): el servidor con los tiempos acelerados, gente que se conecta como el cliente de
// ahora (?torneo=1), sockets mudos (la tableta que se apaga no cierra nada) y un torneo de mentira para probar los duelos sin las demás partes.
import assert from 'node:assert/strict';
import { DEFAULT_TEST_PACKS, correctAnswerFor, openWs, wrongAnswerFor } from './helpers.js';
import { formatsQuery, startOnlineServer, waitRoom } from './rt-kit.js';
import { FORMATS_VERSION } from '../shared/formats.js';
import { TOURNAMENT_CLIENT } from '../shared/torneo/version.js';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Lo que dura cada cosa en un duelo de prueba: corto, pero con sitio para que contesten varias personas. */
export const DUEL_TIMINGS = Object.freeze({ countdownMs: 30, revealMs: 60, scoreboardMs: 20, nobodyMs: 120 });
/** Lo que dice al conectarse el cliente de ahora. */
export const tourQuery = (more = {}) => ({ ...formatsQuery(FORMATS_VERSION, 0), torneo: String(TOURNAMENT_CLIENT), ...more });

/** Servidor de pruebas. `pulse`: { pingMs, muteMs } de la pasarela. Las preguntas duran `seconds` × 40 ms (rt-kit.js). */
export async function startTournamentServer({ pulse = null, ...opts } = {}) {
  const srv = await startOnlineServer({ packs: DEFAULT_TEST_PACKS, ...opts });
  if (pulse) srv.ctx.gateway.setPulse(pulse);
  return { ...srv, tournaments: srv.services.tournaments, ...peopleOf(srv) };
}

/** `person()`, `guest()` y `back()` sobre un servidor cualquiera. Cada persona: { id, key, client?, ws, hello, session }. */
export function peopleOf(srv) {
  async function open(who, query) {
    who.ws = await openWs(srv.wsUrl, { ...(who.guest ? { guest: who.guest } : { client: who.client }), query: tourQuery(query) });
    who.hello = await who.ws.waitFor('hello');
    if (who.guest) { who.guest = who.hello.guest.token; who.key = srv.ctx.gateway.getConnection(who.hello.connId).key; }
    who.ws.send({ t: 'session_get' });
    who.session = await who.ws.waitFor('session');
    return who;
  }
  return {
    /** Cuenta nueva, conectada. `teacher: true`, de profe. */
    async person({ teacher = false, query, ...account } = {}) {
      const user = await srv.registerUser(account);
      if (teacher) srv.services.users.setTeacher(user.id, true);
      return open({ id: user.id, username: user.username, client: user.client, key: `u${user.id}` }, query);
    },
    guest: (name = 'Vega', { query } = {}) => open({ id: null, username: name, guest: true }, query),
    /** La misma persona, con otra conexión. */
    back: (who, { query } = {}) => open({ ...who }, query),
  };
}

/** Deja mudo un socket: sigue abierto y no contesta ni a los latidos, como una tableta que se apaga. `unmute` lo devuelve a la vida. */
export const mute = (who) => who.ws.ws._socket.pause();
export const unmute = (who) => who.ws.ws._socket.resume();
/** Corta sin despedirse. */
export const cut = (who) => { who.ws.ws.terminate(); return who.ws.closed; };

/** Conexión del servidor que corresponde a esta persona. */
export const connOf = (srv, who) => srv.ctx.gateway.getConnection(who.hello.connId);
/** Lo que necesita openDuel() de cada persona. */
export const seatFor = (srv, who) => ({ key: who.key, user: who.id === null ? null : srv.services.users.getById(who.id), guestName: who.id === null ? who.username : null, conn: connOf(srv, who) });

// ───────────────────────── un torneo de mentira ─────────────────────────

/**
 * Pone unos ganchos sencillos en el hub del Trivial y apunta lo que pasa: luces en `room.duel.view.marks`, y la vista, por lista blanca y con la
 * forma de §8.2. Sirve para probar el motor; las reglas de verdad están en shared/torneo/reglas.js y tournament-lib/duels.js.
 * @param {object} srv @param {object} [hooks] ganchos que cambian los suyos
 * @returns {{ log: any[], open(people, opts): object, pick(count, opts): object[] }}
 */
export function fakeTournament(srv, hooks = {}) {
  const { online } = srv.services, log = [];
  let number = 0;
  Object.assign(online.duels, {
    scored(room, round, results) {
      log.push(['scored', room.duel.id, round.index]);
      for (const { playerId, correct } of results) (room.duel.view.marks[playerId] ??= []).push(correct ? 1 : 0);
    },
    extra: () => null,
    finished(room, ended) { log.push(['finished', room.duel.id, ended]); },
    sent(room, view) { log.push(['sent', room.duel.id, view.room.phase]); },
    view: fakeView,
    waits: () => true,
    ...hooks,
  });
  return {
    log,
    /** Preguntas internas distintas, cortas. */
    pick: (count, { packIds = ['alfa'], difficulty = 1, ...more } = {}) => srv.services.questions.pickQuestions({ userId: null, running: true, sounds: false, formats: 0, packIds, difficulty, count, ...more }),
    /** Abre un duelo con esa gente. Las preguntas duran `seconds` × 40 ms. */
    open(people, { questions = this.pick(3), difficulty = 1, seconds = 20, timings = {}, view = {}, config = {}, id = `r1d${++number}`, t = 'TORNE' } = {}) {
      return online.openDuel({
        duel: { t, id, timings: { ...DUEL_TIMINGS, ...timings }, view: { marks: {}, ...view } }, config: { seconds, ...config }, questions, difficulty,
        people: people.map((who) => (who.ws ? seatFor(srv, who) : who)),
      });
    },
  };
}

const FACE = ['avatar', 'frame', 'title', 'guide'];
/** La instantánea `room` de §8.2, construida de cero. */
export function fakeView(room, member) {
  const round = room.match?.round, solved = room.phase === 'reveal', open = round && ['question', 'reveal', 'scoreboard'].includes(room.phase);
  const mine = member && round && (round.by ? round.by[member.id] ?? Object.values(round.by)[0] : round), reveal = solved ? mine?.reveal ?? round.reveal : null;
  const did = member?.round?.index === round?.index ? member?.round : null;
  const shown = [...room.players.values()].filter((player) => !player.left && (!room.duel.view.finals || player === member || room.duel.view.finals.some(({ who }) => who.includes(player.id))));
  const answered = (player) => player.round?.index === round?.index && player.round?.ms !== undefined;
  return {
    t: 'room',
    room: {
      code: room.code, mode: 'duel', tournament: room.duel.t, phase: room.phase, phaseStartedAt: room.phaseStartedAt, phaseEndsAt: room.phaseEndsAt, phaseDurationMs: room.phaseDurationMs,
      paused: Boolean(room.paused), pausedReason: room.paused?.reason ?? null, pauseRemainingMs: room.paused?.remainingMs ?? null, restart: Boolean(room.restart),
      config: { seconds: room.config.seconds, emotes: room.config.emotes }, preload: room.preload ?? [],
      round: open ? {
        index: round.index, total: room.match.total, question: (mine ?? round).question, answeredIds: shown.filter(answered).map((player) => player.id),
        ...(reveal && { correctAnswer: reveal.correctAnswer, texts: reveal.texts ?? null, explanation: reveal.explanation, say: reveal.say ?? null }),
      } : null,
      players: shown.map((player) => ({ id: player.id, name: player.name, equipped: Object.fromEntries(FACE.map((key) => [key, player.equipped?.[key] ?? null])), connected: player.connected, answered: Boolean(open) && answered(player) })),
      results: solved && did ? [{ id: member.id, correct: Boolean(did.correct), answer: did.answer ?? null }] : [],
      duel: { id: room.duel.id, marks: Object.fromEntries(shown.map((player) => [player.id, room.duel.view.marks[player.id] ?? []])) },
    },
    ...(member && { you: { id: member.id, answered: Boolean(open && did && did.ms !== undefined), answer: open ? did?.answer ?? null : null, near: solved && Boolean(did?.near), deadline: open ? did?.deadline ?? null : null, ready: false } }),
  };
}

// ───────────────────────── jugar ─────────────────────────

/** Espera el duelo de esa persona en una fase (y en una pregunta). */
export const waitDuel = (who, phase, index = null, timeout = 4000) => waitRoom(who.ws, (room) => room.mode === 'duel' && room.phase === phase && (index === null || room.round?.index === index), timeout);
export const reply = (who, snapshot, right = true) => who.ws.send({ t: 'answer', index: snapshot.room.round.index, answer: (right ? correctAnswerFor : wrongAnswerFor)(snapshot.room.round.question) });
/** Todas contestan esa pregunta. `plan(i)`: true acierta, false falla, null no contesta. @returns {Promise<object[]>} sus instantáneas */
export async function play(people, index, plan = () => true) {
  const seen = await Promise.all(people.map((who) => waitDuel(who, 'question', index)));
  seen.forEach((snapshot, i) => { const right = plan(i); if (right !== null) reply(people[i], snapshot, right); });
  return seen;
}

// ───────────────────────── nada de más ─────────────────────────

/** Lo que no puede viajar en ningún mensaje de un torneo (§8.4): puestos, puntos, nivel, liga, y lo que ha contestado otra persona. */
const FORBIDDEN = ['score', 'place', 'level', 'league', 'trophies', 'distribution', 'points', 'lastPoints', 'streak', 'answeredCount', 'playerCount', 'totalMs', 'correctCount', 'key', 'coinsEarned'];
const ROOM_FIELDS = Object.freeze({
  room: ['code', 'mode', 'tournament', 'phase', 'phaseStartedAt', 'phaseEndsAt', 'phaseDurationMs', 'paused', 'pausedReason', 'pauseRemainingMs', 'restart', 'config', 'preload', 'round', 'players', 'results', 'duel'],
  round: ['index', 'total', 'question', 'answeredIds', 'correctAnswer', 'texts', 'explanation', 'say'],
  solution: ['correctAnswer', 'texts', 'explanation', 'say'],
  player: ['id', 'name', 'equipped', 'connected', 'answered'],
  you: ['id', 'answered', 'answer', 'near', 'deadline', 'ready', 'moment', 'muted'],
  duel: ['id', 'rule', 'special', 'passes', 'questions', 'lights', 'marks', 'ready', 'tie', 'waiting', 'away', 'owners', 'bridge', 'finals', 'crowd', 'won'],
});
const only = (value, fields, where) => assert.deepEqual(Object.keys(value ?? {}).filter((key) => !fields.includes(key)), [], `sobran campos en ${where}`);
const keysOf = (value, out = new Set()) => { if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) { if (!Array.isArray(value)) out.add(key); keysOf(inner, out); } return out; };

/** En la Copa Galaxia (§24.6), de cada equipo van sus dos filas de luces, y de la gente, quienes los llevan y quien mira: ni cuántos aciertan ni quién. */
function assertGalaxyTeams({ room, you }) {
  const { teams, team } = room.duel, leads = teams.map(({ lead }) => lead);
  for (const one of teams) {
    only(one, ['cup', 'lead', 'marks'], 'teams'); only(one.marks, ['lead', 'crew'], 'teams.marks');
    assert.ok([...one.marks.lead, ...one.marks.crew].every((on) => on === 0 || on === 1), 'una luz está encendida o apagada: no dice cuántos han acertado');
  }
  assert.equal(team === null, !you, 'la pizarra no es de ningún equipo'); assert.ok(team === null || teams.some(({ cup }) => cup === team));
  for (const id of [...room.players.map((player) => player.id), ...Object.keys(room.duel.marks), ...Object.keys(room.duel.lights)]) assert.ok(leads.includes(id) || id === you?.id, `«${id}» no lleva ningún equipo: no viaja`);
}

/** Un `room` de duelo (o un `to_watch`) solo lleva los campos de §8.2, y la solución, solo al corregir. */
export function assertDuelMessage(msg) {
  const { room, you } = msg;
  only(room, ROOM_FIELDS.room, 'room');
  assert.equal(typeof room.tournament, 'string', 'el duelo dice de qué torneo es: con eso las demás pantallas llevan a él');
  if (you) only(you, ROOM_FIELDS.you, 'you');
  only(room.duel, room.duel.rule === 'galaxy' ? [...ROOM_FIELDS.duel, 'teams', 'team'] : ROOM_FIELDS.duel, 'room.duel');
  if (room.duel.rule === 'galaxy') assertGalaxyTeams(msg);
  if (room.round) only(room.round, ROOM_FIELDS.round, 'room.round');
  for (const player of room.players) only(player, ROOM_FIELDS.player, 'players');
  for (const line of room.results) { only(line, ['id', 'correct', 'answer'], 'results'); assert.equal(line.id, you?.id, 'el resultado es solo el de quien mira'); }
  if (room.phase !== 'reveal') {
    assert.deepEqual(room.results, [], 'los resultados, solo al corregir');
    for (const field of ROOM_FIELDS.solution) assert.equal(room.round?.[field], undefined, `«${field}» solo viaja al corregir`);
  }
  if (room.phase === 'countdown') assert.equal(room.round, null, 'antes de la primera pregunta no viaja ninguna');
  const seen = keysOf(room);
  for (const field of [...FORBIDDEN, 'userId']) assert.ok(!seen.has(field), `«${field}» no viaja en un duelo`);
}

/** Un `to_state` sin lo que sí puede llevar esos nombres: los puntos del dibujo y lo que ha cobrado quien mira. */
const ownAside = (msg) => (msg.t === 'to_state' ? { ...msg, tour: { ...msg.tour, sky: msg.tour.sky.lights }, you: { ...msg.you, prizes: msg.you.prizes && { ...msg.you.prizes, events: null, wallet: null } } } : msg);

/** Repasa todo lo que ha recibido una conexión de un torneo. */
export function assertNoTournamentLeaks(messages) {
  for (const msg of messages) {
    if ((msg.t === 'room' && msg.room.mode === 'duel') || msg.t === 'to_watch') assertDuelMessage(msg);
    else if (msg.t === 'answered') only(msg, ['t', 'index', 'playerId'], 'answered');
    else if (msg.t.startsWith('to_')) { const seen = keysOf(ownAside(msg)); for (const field of FORBIDDEN) assert.ok(!seen.has(field), `«${field}» no viaja en ${msg.t}`); }
  }
}
