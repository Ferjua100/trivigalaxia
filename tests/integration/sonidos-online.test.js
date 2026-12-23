// Preguntas con sonido en salas, Batalla rápida y clase (docs/SONIDO.md §3): quién las recibe, el margen para oírlas, Congelar,
// el interruptor del profe, reconexiones e informe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { leadFor } from '../../shared/sounds.js';
import { TEST_SOUNDS, makeQuestions, makeSoundQuestions } from '../fixtures/packs.js';
import { correctAnswerFor } from '../helpers.js';
import { answer, assertNoLeaks, formatsQuery, playMatch, privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';
import { SOUND_PACKS, assertNoSound, assertSound, setSounds, startSoundServer } from '../sonidos-kit.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const [LOUD, LOUD2] = makeSoundQuestions('alfa', { 1: 2 }).map((q) => ({ ...q, packId: 'alfa' }));
const [PLAIN] = makeQuestions('alfa').filter((q) => q.t === 'multiple').map((q) => ({ ...q, packId: 'alfa' }));

const online = (t, opts = {}) => startSoundServer(t, { start: startOnlineServer, packs: SOUND_PACKS, ...opts });
/** Servidor donde las partidas llevan justo estas preguntas, empezando por la última. */
async function fixed(t, list, opts) {
  const srv = await online(t, opts);
  srv.services.questions.pickQuestions = ({ sounds }) => list.filter((q) => sounds || !q.snd);
  srv.online.rng.shuffle = (items) => [...items].reverse();
  return srv;
}
const now = (srv, opts = {}) => srv.player({ formats: true, sounds: 1, ...opts });
async function classRoom(srv, config = {}, opts = {}) {
  const teacher = await now(srv, { teacher: true, ...opts });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10, packIds: ['alfa'], ...config } });
  const { room } = await waitRoom(teacher.ws, (r) => r.phase === 'lobby');
  return { teacher, code: room.code };
}
/** `sounds`: null = pestaña antigua. */
async function joinGuest(srv, code, name, sounds = 1) {
  const guest = await srv.guest(true, { formats: true, sounds: sounds ?? undefined });
  guest.ws.send({ t: 'room_join', code, name });
  const joined = await waitRoom(guest.ws, (room) => room.code === code);
  return { ...guest, id: joined.you.id };
}
const lead = (q, scale) => Math.round(leadFor(TEST_SOUNDS[q.snd].ms) * scale);
const soundsIn = (room, srv) => srv.online.rooms.get(room.code).match.questions.filter((q) => q.snd).length;

test('sala: el reloj empieza al acabar el sonido, contestar antes es la máxima rapidez y nada dice qué suena', async (t) => {
  const srv = await fixed(t, [LOUD, PLAIN], { timings: { secondMs: 200 } });
  const [ana, leo] = [await now(srv), await now(srv)];
  await privateRoom(ana, [leo], { questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [leo]);
  const plain = await waitPhase(ana.ws, 'question', 0);
  assert.deepEqual([plain.room.round.leadMs, plain.room.round.question.sound, plain.room.preloadSounds], [0, null, []]);
  answer(ana.ws, plain);
  answer(leo.ws, await waitPhase(leo.ws, 'question', 0));
  const before = await waitPhase(ana.ws, 'reveal', 0);
  assert.deepEqual([before.room.preloadSounds, before.room.preload, before.room.round.reveal.say], [[`/snd/q/${TEST_SOUNDS[LOUD.snd].f}`], [], undefined]);
  assertNoSound(before.room);

  const live = await waitPhase(ana.ws, 'question', 1);
  const { round } = live.room;
  assertSound(srv, round.question, LOUD);
  assert.equal(round.leadMs, lead(LOUD, 0.2));
  assert.ok(Math.abs(round.startedAt - live.now - round.leadMs) < 250);
  assert.deepEqual([round.endsAt - round.startedAt, live.room.phaseDurationMs, live.you.deadline], [2000, 2000 + round.leadMs, round.endsAt]);
  assert.ok(Math.abs(live.room.phaseEndsAt - round.endsAt) < 50, 'la fase acaba con la pregunta');
  answer(ana.ws, live); // sin esperar a que acabe
  await sleep(round.leadMs + 400);
  answer(leo.ws, await waitPhase(leo.ws, 'question', 1));
  const { reveal } = (await waitPhase(ana.ws, 'reveal', 1)).room.round;
  assert.equal(reveal.say, LOUD.say);
  const line = (who) => reveal.results.find((r) => r.playerId === who);
  const [mine, his] = [line('p1'), line('p2')];
  assert.equal(mine.ms, 0);
  assert.ok(his.ms >= 390 && his.ms < 2000, `${his.ms}`);
  assert.ok(mine.points > his.points);
  for (const p of [ana, leo]) { await waitPhase(p.ws, 'finished'); assertNoLeaks(p.ws.messages); }
});

test('Congelar mientras suena: se para el reloj desde que empieza a correr, no antes', async (t) => {
  const srv = await fixed(t, [LOUD], { timings: { secondMs: 100, freezeMs: 500 } });
  const [ana, leo] = [await now(srv), await now(srv)];
  srv.services.inventory.addPowerup(ana.id, 'freeze', 1);
  await privateRoom(ana, [leo], { questionCount: 5, seconds: 10, powerups: true });
  await readyAndStart(ana, [leo]);
  const live = await waitPhase(ana.ws, 'question', 0);
  const { round } = live.room;
  ana.ws.send({ t: 'powerup', index: 0, id: 'freeze' });
  const { deadline } = await ana.ws.waitFor('powerup_result');
  assert.equal(deadline, round.endsAt + 500);
  await sleep(round.startedAt - Date.now() + 450);
  answer(ana.ws, live);
  const { ms } = await ana.ws.waitFor('answer_ack');
  assert.equal(ms, 0, 'lo que ha sonado no gasta el Congelar');
  answer(leo.ws, await waitPhase(leo.ws, 'question', 0));
  await waitPhase(ana.ws, 'finished');
});

test('sala y batalla: solo si todos las quieren, con tope de 2 de cada 10; se avisa si por eso sale corta', async (t) => {
  const srv = await online(t);
  const [ana, leo] = [await now(srv), await now(srv)];
  const play = async (mate = leo) => {
    const code = await privateRoom(ana, [mate], { packIds: ['alfa'], questionCount: 20, seconds: 10 });
    await readyAndStart(ana, [mate]);
    const { room } = await waitPhase(ana.ws, 'countdown');
    const n = soundsIn(room, srv);
    for (const p of [mate, ana]) { p.ws.send({ t: 'room_leave' }); await p.ws.waitFor('room_left', { where: (m) => m.code === code }); p.ws.drain(); }
    return n;
  };
  srv.services.questions.markSeen(ana.id, srv.services.packs.get('alfa').questions.filter((q) => !q.snd).map((q) => q.id));
  assert.equal(await play(), 4);
  assert.equal(await play(await now(srv, { sounds: 0 })), 0, 'uno no las quiere');
  assert.equal(await play(await now(srv, { sounds: undefined })), 0, 'uno tiene una pestaña antigua');
  srv.services.users.updateSettings(leo.id, { questionSounds: false });
  assert.equal(await play(), 0, 'uno las tiene apagadas en Ajustes');
  srv.services.users.updateSettings(leo.id, { questionSounds: true });
  assert.equal(await play(), 4);

  // Casi solo hay de sonido: corta, o ninguna, y se dice por qué.
  const quiet = await now(srv, { sounds: 0, username: 'SinCascos' });
  const { questions } = srv.services;
  const pick = questions.pickQuestions;
  let plain = 1;
  questions.pickQuestions = (opts) => { let left = plain; return pick({ ...opts, count: 50 }).filter((q) => q.snd || left-- > 0); };
  await privateRoom(ana, [quiet], { packIds: ['alfa'], questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [quiet]);
  const short = await waitError(ana.ws, 'sounds_left_out');
  assert.deepEqual([short.re, short.details], [null, { players: ['p2'], total: 1 }]);
  assert.equal(short.message, 'Esta vez solo hay 1 pregunta. Las demás llevan sonido, y no todos las tienen encendidas en Ajustes: SinCascos.');
  for (const p of [quiet, ana]) p.ws.send({ t: 'room_leave' });
  await ana.ws.waitFor('room_left');
  ana.ws.drain(); quiet.ws.drain();
  plain = 0;
  await privateRoom(ana, [quiet], { packIds: ['alfa'], questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [quiet]);
  const none = await waitError(ana.ws, 'sounds_unwanted');
  assert.deepEqual([none.re, none.details], ['room_start', { players: ['p2'] }]);
  assert.match(none.message, /SinCascos.*Elige otros planetas/);
});

test('batalla rápida: con sonidos si los dos los quieren', async (t) => {
  const srv = await fixed(t, [PLAIN, LOUD]);
  for (const [sounds, expected] of [[1, 1], [0, 0]]) {
    const pair = [await now(srv), await now(srv, { sounds })];
    for (const p of pair) p.ws.send({ t: 'queue_join' });
    const { room } = await waitPhase(pair[0].ws, 'countdown');
    assert.equal(soundsIn(room, srv), expected, `con sounds=${sounds}`);
    await playMatch(pair);
  }
});

test('clase: basta con saber; un alumno que no quiere no se las quita a los demás, y una pestaña antigua sí', async (t) => {
  const srv = await fixed(t, [PLAIN, LOUD2, LOUD], { timings: { secondMs: 400, reconnectGraceMs: 3000 } });
  const { teacher, code } = await classRoom(srv, { pace: 'manual' });
  const lucia = await joinGuest(srv, code, 'Lucía', 0);
  const old = await joinGuest(srv, code, 'Tableta vieja', null);
  teacher.ws.send({ t: 'room_start' });
  const plain = await waitPhase(teacher.ws, 'question', 0);
  assert.deepEqual([plain.room.round.total, plain.room.round.question.sound], [1, null]);
  const warned = await waitError(teacher.ws, 'players_outdated');
  assert.deepEqual(warned.details, { players: [old.id], total: 1 });
  teacher.ws.drain();
  teacher.ws.send({ t: 'host_end' });
  await waitPhase(teacher.ws, 'finished');
  teacher.ws.send({ t: 'room_again' });
  await waitPhase(teacher.ws, 'lobby');

  // Recarga (aunque las tenga apagadas) y ya salen para toda la clase.
  await old.ws.close();
  const reloaded = await srv.guest(old.token, { formats: true, sounds: 0 });
  teacher.ws.drain(); lucia.ws.drain();
  teacher.ws.send({ t: 'room_start' });
  const live = await waitPhase(teacher.ws, 'question', 0);
  assert.deepEqual([live.room.round.total, live.room.round.question.id], [3, LOUD.id]);
  const his = await waitPhase(lucia.ws, 'question', 0);
  assertSound(srv, his.room.round.question, LOUD);
  assert.equal(his.room.round.leadMs, lead(LOUD, 0.4));

  // Vuelve con una pestaña antigua a mitad: no la ve, y su sitio le espera. Con una de ahora, sigue como estaba.
  await reloaded.ws.close();
  const stale = await srv.guest(old.token, { formats: true });
  await waitError(stale.ws, 'client_outdated');
  const back = await srv.guest(old.token, { formats: true, sounds: 0 });
  const seat = await waitRoom(back.ws);
  assert.deepEqual([seat.you.id, seat.room.round.question], [old.id, live.room.round.question]);
  await teacher.ws.close();
  const oldBoard = await srv.connectWs({ client: teacher.client, query: formatsQuery(true) });
  await waitError(oldBoard, 'client_outdated');
  teacher.ws = await srv.connectWs({ client: teacher.client, query: formatsQuery(true, 1) });
  assert.equal((await waitRoom(teacher.ws)).room.round.question.sound.src, live.room.round.question.sound.src, 'la pizarra que recarga lo puede volver a poner');

  // El informe y su CSV dicen qué se oía.
  const right = correctAnswerFor(live.room.round.question);
  lucia.ws.send({ t: 'answer', index: 0, answer: right });
  await lucia.ws.waitFor('answer_ack');
  teacher.ws.send({ t: 'host_next' });
  assert.equal((await waitPhase(teacher.ws, 'reveal', 0)).room.round.reveal.say, LOUD.say);
  teacher.ws.send({ t: 'host_end' });
  const final = await waitPhase(teacher.ws, 'finished');
  const { report } = (await teacher.client.get(`/api/class-reports/${final.you.reportId}`)).body;
  assert.deepEqual([report.questions[0].say, report.questions[0].sound.src], [LOUD.say, live.room.round.question.sound.src]);
  const csv = (await teacher.client.get(`/api/class-reports/${final.you.reportId}/csv`)).text;
  assert.ok(csv.includes(`${LOUD.q} (se oye: «${LOUD.say}»)`), csv.slice(0, 400));
  assert.doesNotMatch(JSON.stringify(report) + csv, /ruido:/);
  assertNoLeaks(lucia.ws.messages, lucia.id);
});

test('pausa mientras suena: al seguir se vuelve a oír entero, así que el margen vuelve a empezar; después de oírlo no se regala nada', async (t) => {
  const srv = await fixed(t, [LOUD], { timings: { secondMs: 300 } });
  const { teacher, code } = await classRoom(srv);
  const lucia = await joinGuest(srv, code, 'Lucía');
  teacher.ws.send({ t: 'room_start' });
  let { room } = await waitPhase(teacher.ws, 'question', 0);
  const pause = async (ms) => {
    const { round } = room;
    teacher.ws.send({ t: 'host_pause' });
    await waitRoom(teacher.ws, (r) => r.paused);
    await sleep(ms);
    const at = Date.now();
    teacher.ws.send({ t: 'host_resume' });
    const next = (await waitRoom(teacher.ws, (r) => !r.paused && r.phase === 'question' && r.round.startedAt > round.startedAt)).room;
    const shift = next.round.startedAt - round.startedAt;
    assert.deepEqual([next.round.endsAt - round.endsAt, next.phaseEndsAt - room.phaseEndsAt], [shift, shift]);
    room = next;
    return { shift, left: next.round.startedAt - at };
  };
  await sleep(Math.max(0, room.round.startedAt - Date.now() - 150));
  const during = await pause(300);
  assert.ok(Math.abs(during.left - room.round.leadMs) < 120, `${during.left} de ${room.round.leadMs}`);
  await sleep(Math.max(0, room.round.startedAt - Date.now()) + 50);
  const after = await pause(200);
  assert.ok(after.shift >= 190 && after.shift < 500, `${after.shift}`);
  answer(lucia.ws, { room });
  const { ms } = await lucia.ws.waitFor('answer_ack');
  assert.ok(ms >= 0 && ms < 1000, `${ms}`);
});

test('Congelar y recargar: el reloj sigue siendo el suyo', async (t) => {
  const srv = await fixed(t, [PLAIN], { timings: { secondMs: 300 } });
  const [ana, leo] = [await now(srv), await now(srv)];
  srv.services.inventory.addPowerup(ana.id, 'freeze', 1);
  await privateRoom(ana, [leo], { packIds: ['alfa'], questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [leo]);
  const { room } = await waitPhase(ana.ws, 'question', 0);
  ana.ws.send({ t: 'powerup', index: 0, id: 'freeze' });
  const { deadline } = await ana.ws.waitFor('powerup_result');
  await ana.ws.close();
  ana.ws = await srv.connectWs({ client: ana.client, query: formatsQuery(true, 1) });
  const { you } = await waitRoom(ana.ws);
  const { frozenUntil } = you.powerups;
  assert.ok(frozenUntil < deadline, 'es cuando se descongela, no cuando se acaba el tiempo');
  assert.ok(Math.abs(frozenUntil - Date.now() - (deadline - room.round.endsAt)) < 400, `${frozenUntil - Date.now()}`);
});

test('interruptor del profe: en salas, batallas y clases no salen más; lo empezado termina; vuelven al encenderlo', async (t) => {
  const srv = await online(t);
  const [ana, leo] = [await now(srv), await now(srv)];
  const { teacher, code } = await classRoom(srv, { questionCount: 20 });
  const lucia = await joinGuest(srv, code, 'Lucía');
  for (const p of [ana, teacher]) srv.services.questions.markSeen(p.id, srv.services.packs.get('alfa').questions.filter((q) => !q.snd).map((q) => q.id));
  const startClass = async () => {
    teacher.ws.drain();
    teacher.ws.send({ t: 'room_start' });
    const { room } = await waitPhase(teacher.ws, 'countdown');
    return soundsIn(room, srv);
  };
  const again = async () => {
    teacher.ws.send({ t: 'host_end' });
    await waitPhase(teacher.ws, 'finished');
    teacher.ws.send({ t: 'room_again' });
    await waitPhase(teacher.ws, 'lobby');
  };
  assert.equal(await startClass(), 4);
  lucia.ws.drain();
  await setSounds(teacher, false);
  assert.equal((await lucia.ws.waitFor('control_changed')).control.soundsOff, true, 'también a los invitados');
  assert.equal(srv.online.rooms.get(code).match.questions.filter((q) => q.snd).length, 4, 'la empezada sigue con las suyas');
  await waitPhase(teacher.ws, 'question', 0);
  await again();
  assert.equal(await startClass(), 0);
  await waitPhase(teacher.ws, 'question', 0);
  await again();
  await privateRoom(ana, [leo], { packIds: ['alfa'], questionCount: 20, seconds: 10 });
  await readyAndStart(ana, [leo]);
  assert.equal(soundsIn((await waitPhase(ana.ws, 'countdown')).room, srv), 0);
  await setSounds(teacher, true);
  assert.equal(await startClass(), 4);
});
