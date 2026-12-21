// Auditoría «juego online en tiempo real»: regresiones de los hallazgos RT-1, RT-3, RT-4, RT-5 y RT-7.
//   RT-1 trofeos sin jugar (y abandonar que suma) · RT-3 expulsar invitados y cerrar la sala
//   RT-4 probar códigos sin límite cambiando de invitado · RT-5 clase en pausa cerrada a los 30 min
//   RT-7 invitado con el apodo de una cuenta de la clase
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM, TROPHY_DELTAS } from '../../shared/constants.js';
import { startOnlineServer, waitRoom, waitPhase, waitError, answer } from '../rt-kit.js';

const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj?.[k]]));

const matched = (ws) => ws.waitFor('queue', { where: (m) => m.status === 'matched' });
const HOUR = 60 * 60_000;

async function waitUntil(check, timeout = 3000) {
  const limit = Date.now() + timeout;
  while (!check()) {
    if (Date.now() > limit) throw new Error('La condición no se ha cumplido a tiempo');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function classRoom(teacher, config = {}) {
  teacher.ws.drain();
  teacher.ws.send({ t: 'room_create', mode: 'class', config });
  return (await waitRoom(teacher.ws, (room) => room.phase === 'lobby')).room.code;
}

async function joinGuest(srv, code, name) {
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name });
  guest.joined = await waitRoom(guest.ws, (room) => room.code === code);
  return guest;
}

/** Intenta entrar como invitado nuevo y devuelve el código de error (o 'joined'). */
async function tryGuest(srv, code, name) {
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name });
  for (;;) {
    const msg = await guest.ws.next();
    if (msg.t === 'error' && msg.re === 'room_join') return msg.code;
    if (msg.t === 'room' && msg.room.code === code) return 'joined';
  }
}

// ───────── RT-1 ─────────

test('RT-1: si el rival se va en la cuenta atrás (0 preguntas jugadas) el que se queda NO suma trofeos', async (t) => {
  const srv = await startOnlineServer({ timings: { quickCountdownMs: 3000, matchmakingWaitMs: 200 } });
  t.after(() => srv.close());
  const [ana, mula] = [await srv.player(), await srv.player()];
  srv.services.progression.addTrophies(ana.id, 40);

  ana.ws.send({ t: 'queue_join' });
  mula.ws.send({ t: 'queue_join' });
  await Promise.all([matched(ana.ws), matched(mula.ws)]);
  const countdown = await waitPhase(ana.ws, 'countdown');
  assert.equal(countdown.room.players.length, 2);
  mula.ws.send({ t: 'room_leave' });

  const final = await waitPhase(ana.ws, 'finished');
  assert.deepEqual([final.room.results.ended, final.room.results.questionsPlayed], ['opponents_left', 0]);
  const { trophies } = final.you.outcome;
  assert.equal(trophies.delta, 0, 'sin jugar ninguna pregunta no hay trofeos');
  assert.equal(trophies.total, 40);
  assert.deepEqual([trophies.leagueChanged, trophies.league.id, trophies.previousLeague.id], [false, 'bronce', 'bronce']);
  assert.ok('nextLeague' in trophies && 'progress' in trophies, 'misma forma que siempre');
  assert.equal(final.room.results.ranking.find((line) => line.playerId === final.you.id).trophiesDelta, 0);
  assert.equal(srv.services.users.getById(ana.id).trophies, 40);
  assert.equal(srv.services.users.getById(mula.id).trophies, 0, 'la mula sigue en 0 (abandonar no la deja en negativo)');
});

test('RT-1: abandonar nunca suma trofeos aunque el puesto de abandono fuera positivo (2.º de 3)', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 200, matchmakingWaitMs: 200 } });
  t.after(() => srv.close());
  // Tres personas: sala de 3, donde el 2.º puesto vale TROPHY_DELTAS[3][1] = +5.
  assert.ok(TROPHY_DELTAS[3][1] > 0);
  const [ana, beto, caro] = [await srv.player(), await srv.player(), await srv.player()];
  srv.services.progression.addTrophies(ana.id, 100);
  srv.services.progression.addTrophies(beto.id, 100);

  for (const p of [ana, beto, caro]) p.ws.send({ t: 'queue_join' });
  await Promise.all([matched(ana.ws), matched(beto.ws), matched(caro.ws)]);
  const q0 = await waitPhase(ana.ws, 'question', 0);
  assert.equal(q0.room.players.length, 3);

  beto.ws.send({ t: 'room_leave' });
  await beto.ws.waitFor('room_left');
  assert.equal(srv.services.users.getById(beto.id).trophies, 100 + TROPHY_DELTAS[3][2], 'el primero en irse queda último');
  // Volver a una batalla rápida de la que ya se ha salido: game_in_progress con details.mode = 'quick'.
  beto.ws.send({ t: 'room_join', code: q0.room.code });
  const back = await waitError(beto.ws, 'game_in_progress');
  assert.deepEqual(back.details, { mode: 'quick' });
  ana.ws.send({ t: 'room_leave' });
  await ana.ws.waitFor('room_left');
  assert.equal(srv.services.users.getById(ana.id).trophies, 100, 'el segundo en irse no gana los +5 del 2.º puesto');
  // Caro se queda sola: gana por abandono de los rivales y, al salir, la sala desaparece.
  const final = await waitPhase(caro.ws, 'finished');
  assert.equal(final.room.results.ended, 'opponents_left');
  caro.ws.send({ t: 'room_leave' });
  await caro.ws.waitFor('room_left');
  await waitUntil(() => srv.online.stats().rooms === 0);
});

// ───────── RT-3 ─────────

test('RT-3: el invitado expulsado no vuelve con otra pestaña y su mismo nombre; el profesor puede cerrar la sala', async (t) => {
  const srv = await startOnlineServer({ timings: { reconnectGraceMs: 30_000 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const code = await classRoom(teacher, { questionCount: 5, seconds: 10 });
  const pesado = await joinGuest(srv, code, 'Pesado');
  const marta = await joinGuest(srv, code, 'Marta');

  teacher.ws.send({ t: 'room_kick', playerId: pesado.joined.you.id });
  await pesado.ws.waitFor('kicked');
  // Con su identidad: vetado (ya pasaba). Con una identidad nueva (?guest=1) y el mismo nombre: también.
  pesado.ws.send({ t: 'room_join', code, name: 'Pesado' });
  await waitError(pesado.ws, 'banned');
  assert.equal(await tryGuest(srv, code, 'Pesado'), 'banned');
  assert.equal(await tryGuest(srv, code, 'pésado'), 'banned', 'sin distinguir mayúsculas ni tildes');

  // Cerrar la sala: nadie nuevo entra (ni invitados ni cuentas); quien ya tiene sitio, sí.
  teacher.ws.send({ t: 'host_lock', locked: true });
  const locked = await waitRoom(teacher.ws, (room) => room.locked === true);
  assert.equal(locked.room.players.length, 1);
  // La comprobación del código (REST, sin cuenta) ya lo dice antes de pedir el nombre.
  assert.deepEqual(pick((await srv.client().get(`/api/online/rooms/${code}`)).body.room, ['joinable', 'reason']), { joinable: false, reason: 'locked' });
  assert.equal(await tryGuest(srv, code, 'Lucia'), 'room_locked');
  const nora = await srv.player();
  nora.ws.send({ t: 'room_join', code });
  assert.equal((await waitError(nora.ws, 'room_locked')).message, 'El anfitrión ha cerrado la sala: ya no puede entrar nadie más.');
  // Marta pierde la conexión (y su token): vuelve con su nombre y recupera su sitio.
  await marta.ws.close();
  assert.equal(await tryGuest(srv, code, 'Marta'), 'joined');
  // Solo el profesor puede cerrarla.
  marta.ws = (await srv.guest()).ws;
  marta.ws.send({ t: 'host_lock', locked: false });
  await waitError(marta.ws, 'unauthorized');

  teacher.ws.send({ t: 'host_lock', locked: false });
  await waitRoom(teacher.ws, (room) => room.locked === false);
  assert.deepEqual(pick((await srv.client().get(`/api/online/rooms/${code}`)).body.room, ['joinable', 'reason']), { joinable: true, reason: null });
  assert.equal(await tryGuest(srv, code, 'Lucia'), 'joined');
});

// ───────── RT-4 ─────────

test('RT-4: los códigos que no existen se cuentan por IP, no solo por identidad de invitado', async (t) => {
  const srv = await startOnlineServer({ rateLimits: true });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const realCode = await classRoom(teacher);
  const alphabet = ROOM.codeAlphabet;
  const randomCode = () => {
    let code;
    do code = Array.from({ length: ROOM.codeLength }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    while (code === realCode);
    return code;
  };

  // 4 identidades de invitado × 20 intentos (cada una dentro de su límite de 20/min): antes eran 80 room_not_found.
  const counts = { room_not_found: 0, rate_limited: 0 };
  for (let g = 0; g < 4; g++) {
    const guest = await srv.guest();
    for (let i = 0; i < 20; i++) {
      guest.ws.send({ t: 'room_join', code: randomCode(), name: 'Curioso', rid: i });
      const err = await guest.ws.waitFor('error', { where: (m) => m.rid === i });
      counts[err.code] = (counts[err.code] ?? 0) + 1;
    }
    await guest.ws.close();
  }
  assert.deepEqual(counts, { room_not_found: 60, rate_limited: 20 });
  // Pasado el cupo, desde esa IP tampoco se acierta un código real (si no, se sabría que existe).
  const late = await srv.guest();
  late.ws.send({ t: 'room_join', code: realCode, name: 'Curioso' });
  assert.ok((await waitError(late.ws, 'rate_limited')).details.retryAfterSeconds > 0);
  // Un minuto después vuelve a poder entrar.
  srv.advanceTime(61_000);
  late.ws.send({ t: 'room_join', code: realCode, name: 'Curioso' });
  await waitRoom(late.ws, (room) => room.code === realCode);
});

// ───────── RT-5 ─────────

test('RT-5: una clase pausada por el profesor no se cierra a los 30 min; si se cierra por inactividad, guarda el informe', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 300 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const code = await classRoom(teacher, { questionCount: 5, seconds: 10 });
  const ana = await srv.player();
  ana.ws.send({ t: 'room_join', code });
  await waitRoom(ana.ws, (room) => room.code === code);
  teacher.ws.send({ t: 'room_start' });
  answer(ana.ws, await waitPhase(ana.ws, 'question', 0), true);
  await waitPhase(ana.ws, 'question', 1);
  teacher.ws.send({ t: 'host_pause' });
  await waitRoom(ana.ws, (room) => room.paused && room.pausedReason === 'host');

  // El recreo: 45 minutos en pausa, con el profesor conectado. La sala sigue ahí.
  srv.advanceTime(45 * 60_000);
  srv.online.sweep();
  assert.ok(srv.online.rooms.has(code), 'la clase en pausa sigue abierta tras el recreo');
  teacher.ws.send({ t: 'host_resume' });
  await waitRoom(ana.ws, (room) => !room.paused);
  teacher.ws.send({ t: 'host_pause' });
  await waitRoom(ana.ws, (room) => room.paused);

  // Una pausa de más de 3 horas sí cierra la sala, pero antes termina la partida y guarda lo jugado.
  srv.advanceTime(3 * HOUR + 60_000);
  srv.online.sweep();
  assert.equal(srv.online.rooms.has(code), false);
  const finished = await waitPhase(ana.ws, 'finished');
  assert.deepEqual([finished.room.results.ended, finished.room.results.questionsPlayed], ['ended_by_host', 1]);
  assert.equal((await teacher.ws.waitFor('room_closed')).reason, 'idle');
  const reports = (await teacher.client.get('/api/class-reports')).body;
  assert.equal(reports.total, 1, 'el informe de la clase se ha guardado');
  assert.equal(reports.reports[0].questionCount, 1);
  const history = (await ana.client.get('/api/online/history')).body.matches;
  assert.deepEqual([history.length, history[0].mode], [1, 'class'], 'y el historial de la alumna');
});

// ───────── RT-7 ─────────

test('RT-7: si un invitado se pone el apodo de una cuenta, al llegar la cuenta el renombrado es el invitado', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const code = await classRoom(teacher);
  const lucia = await srv.player({ username: 'LuciaGomez' });

  const impostor = await joinGuest(srv, code, 'luciagómez');
  lucia.ws.send({ t: 'room_join', code });
  const { room } = await waitRoom(teacher.ws, (r) => r.players.length === 2);
  const byId = Object.fromEntries(room.players.map((p) => [p.id, p]));
  const guestLine = byId[impostor.joined.you.id];
  const accountLine = room.players.find((p) => !p.isGuest);
  assert.deepEqual([accountLine.name, accountLine.userId], ['LuciaGomez', lucia.id], 'la cuenta conserva su apodo');
  assert.deepEqual([guestLine.name, guestLine.isGuest], ['luciagómez (2)', true], 'el invitado pasa a llevar el número');
  // Ya no cabe otro invitado con ese nombre (lo tiene la cuenta).
  assert.equal(await tryGuest(srv, code, 'LuciaGomez'), 'name_taken');
});
