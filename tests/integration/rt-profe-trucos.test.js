// Cuenta de profe (SPEC §5 y §10): trucos de un niño listo contra el modo clase y la cuenta de profe. Variantes de
// room_create, convertir una sala privada en clase, órdenes de anfitrión desde un alumno, pasar el mando en una clase,
// clase entera sin ganar planetas y tokens de adulto caducados, de otra sesión o tras cerrar sesión.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startOnlineServer, waitRoom, waitPhase, waitError, answer } from '../rt-kit.js';

const ADULT = 'clave-adultos-del-cole'; // contraseña de adultos de prueba (inventada)
const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.reason];

test('profe (trucos): un niño no crea ni dirige clases por WebSocket y nadie gana planetas en una clase entera', async (t) => {
  const srv = await startOnlineServer({ config: { ADULT_PASSWORD: ADULT }, timings: { secondMs: 60 } });
  t.after(() => srv.close());
  const kid = await srv.player({ username: 'NinoListo' });
  const kid2 = await srv.player({ username: 'NinaLista' });
  const teacher = await srv.player({ teacher: true, username: 'ProfeAdv' });
  for (const msg of [
    { t: 'room_create', mode: 'CLASS' }, { t: 'room_create', mode: ' class' }, { t: 'room_create', kind: 'class' },
    { t: 'room_create', mode: ['class'] }, { t: 'room_create', mode: 'class', teacher: true, isTeacher: true },
  ]) {
    kid.ws.drain();
    kid.ws.send(msg);
    const err = await kid.ws.waitFor('error');
    assert.ok(['validation', 'teacher_required'].includes(err.code), JSON.stringify([msg, err]));
  }
  assert.equal(srv.online.stats().rooms, 0);
  // sala privada -> intentar volverla clase
  kid.ws.send({ t: 'room_create', mode: 'private', config: { packIds: ['alfa'] } });
  const priv = await waitRoom(kid.ws, (r) => r.phase === 'lobby');
  for (const config of [{ mode: 'class' }, { packIds: ['gamma'] }, { packIds: ['alfa', 'delta'] }]) {
    kid.ws.drain();
    kid.ws.send({ t: 'room_config', config });
    const err = await kid.ws.waitFor('error');
    assert.ok(['validation', 'locked'].includes(err.code), JSON.stringify([config, err]));
  }
  kid.ws.drain();
  kid.ws.send({ t: 'room_config', config: { pace: 'manual', title: 'x' } });
  const r = await waitRoom(kid.ws);
  assert.equal(r.room.mode, 'private'); assert.deepEqual(r.room.config.packIds, ['alfa']);
  kid.ws.send({ t: 'room_leave' }); await kid.ws.waitFor('room_left');

  // Clase del profe con planetas no comprados; entra kid con cuenta.
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { packIds: ['gamma', 'delta', 'logro'], questionCount: 5, seconds: 10 } });
  const lobby = await waitRoom(teacher.ws, (r) => r.phase === 'lobby');
  const { code } = lobby.room;
  kid.ws.send({ t: 'room_join', code }); await waitRoom(kid.ws, (r) => r.code === code);
  kid2.ws.send({ t: 'room_join', code }); await waitRoom(kid2.ws, (r) => r.code === code);
  const kidId = (await waitRoom(teacher.ws, (r) => r.players.length === 2)).room.players.find((p) => p.name === 'NinoListo').id;
  // El profe intenta pasar el mando
  teacher.ws.send({ t: 'room_host', playerId: kidId });
  assert.equal((await waitError(teacher.ws, 'wrong_phase')).code, 'wrong_phase');
  // El alumno intenta mandar
  for (const msg of [{ t: 'room_config', config: { packIds: ['gamma'] } }, { t: 'room_start' }, { t: 'room_again' }, { t: 'room_host', playerId: kidId }, { t: 'host_next' }, { t: 'host_end' }, { t: 'room_kick', playerId: kidId }, { t: 'host_lock', locked: true }]) {
    kid.ws.drain();
    kid.ws.send(msg);
    const err = await kid.ws.waitFor('error');
    assert.ok(err.code !== undefined, JSON.stringify([msg, err]));
  }
  // Clase entera con 5 preguntas y final natural
  const before = { kid: srv.services.packs.ownedIds(kid.id), kid2: srv.services.packs.ownedIds(kid2.id), teacher: srv.services.packs.ownedIds(teacher.id) };
  const owned = [];
  srv.services.events.on('pack_owned', (userId, data) => { owned.push({ userId, data }); }, { name: 'test-profe-trucos' });
  teacher.ws.send({ t: 'room_start' });
  for (let i = 0; i < 5; i++) {
    const [a, b] = await Promise.all([waitPhase(kid.ws, 'question', i, 8000), waitPhase(kid2.ws, 'question', i, 8000)]);
    answer(kid.ws, a, true); answer(kid2.ws, b, i % 2 === 0);
  }
  const fin = await waitPhase(kid.ws, 'finished', null, 8000);
  assert.equal(fin.room.results.questionsPlayed, 5);
  assert.deepEqual(fin.you.outcome.rewards.packs, []);
  // Con sus 5 aciertos (10 de experiencia cada uno, más 20 por terminar) el niño sube al nivel 2 y estrena el planeta de nivel
  // de la prueba: ese es suyo de verdad, por subir de nivel. Los de la clase no se los queda nadie.
  const levelPack = (id) => id === 'nivel';
  assert.deepEqual(owned.filter((o) => !levelPack(o.data.packId)), []);
  assert.deepEqual(owned.filter((o) => levelPack(o.data.packId)).map((o) => o.userId), [kid.id]);
  assert.deepEqual(srv.services.packs.ownedIds(kid.id).filter((id) => !levelPack(id)), before.kid);
  assert.deepEqual(srv.services.packs.ownedIds(kid2.id), before.kid2);
  assert.deepEqual(srv.services.packs.ownedIds(teacher.id), before.teacher);
  // Tras la clase el niño no puede usar gamma en solitario ni en sala privada
  const solo = await kid.client.post('/api/games', { mode: 'classic', packIds: ['gamma'] });
  assert.notEqual(solo.status, 200);
  kid.ws.send({ t: 'room_leave' }); await kid.ws.waitFor('room_left');
  kid.ws.send({ t: 'room_create', mode: 'private', config: { packIds: ['gamma'] } });
  await waitError(kid.ws, 'locked');
});

test('profe (trucos): la cuenta de profe no se activa con un token de adulto caducado, de otra sesión o tras cerrar sesión', async (t) => {
  const srv = await startOnlineServer({ config: { ADULT_PASSWORD: ADULT } });
  t.after(() => srv.close());
  const kid = await srv.registerUser({ username: 'KidToken' });
  const tok = (await kid.client.post('/api/adults/unlock', { password: ADULT })).body.adultToken;
  assert.ok(tok);
  // otra sesión del mismo jugador (login en otro navegador)
  const other = srv.client();
  const login = await other.post('/api/auth/login', { username: 'KidToken', password: kid.password });
  assert.equal(login.status, 200);
  assert.deepEqual(errorOf(await other.patch('/api/adults/teacher', { enabled: true }, { headers: { 'x-adult-token': tok } })).slice(0, 2), [403, 'adult_required']);
  // caducado
  srv.advanceTime(24 * 3600 * 1000);
  const late = await kid.client.patch('/api/adults/teacher', { enabled: true }, { headers: { 'x-adult-token': tok } });
  assert.deepEqual(errorOf(late).slice(0, 2), [403, 'adult_required'], late.text);
  assert.equal(srv.services.users.getById(kid.id).isTeacher, false);
  // body raro
  const tok2 = (await kid.client.post('/api/adults/unlock', { password: ADULT })).body.adultToken;
  for (const body of [{ enabled: 1 }, { enabled: 'true' }, { enabled: null }, [true]]) {
    const res = await kid.client.patch('/api/adults/teacher', body, { headers: { 'x-adult-token': tok2 } });
    assert.equal(res.status, 400, JSON.stringify(body) + res.text);
  }
  // logout invalida
  await kid.client.post('/api/auth/logout');
  const after = await kid.client.patch('/api/adults/teacher', { enabled: true }, { headers: { 'x-adult-token': tok2 } });
  assert.ok([401, 403].includes(after.status));
  assert.equal(srv.services.users.getById(kid.id).isTeacher, false);
});
