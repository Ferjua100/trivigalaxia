// Auditoría «paquetes propios, contenido y privacidad de menores»: regresiones de PRIV-1, PRIV-2 y CONT-1.
//   PRIV-1 nombres de invitados del modo clase guardados para siempre en online_matches
//   PRIV-2 el PIN de adultos se restablecía con el código de recuperación sin dejar rastro (hoy ya no existe:
//          la zona se abre con la contraseña de adultos de la instalación)
//   CONT-1 el filtro de palabras se saltaba con letras disfrazadas, «*» y palabras partidas
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEST_ADULT_PASSWORD, TEST_PASSWORD } from '../helpers.js';
import { startOnlineServer, waitRoom, waitPhase, waitError, answer } from '../rt-kit.js';

const adultHeaders = (adultToken) => ({ headers: { 'x-adult-token': adultToken } });

/** Entra en la zona de adultos con la contraseña de adultos de la instalación. */
async function enterAdults(client, password = TEST_ADULT_PASSWORD) {
  const res = await client.post('/api/adults/unlock', { password });
  assert.equal(res.status, 200, res.text);
  return adultHeaders(res.body.adultToken);
}

async function classRoom(teacher, config = {}) {
  teacher.ws.drain();
  teacher.ws.send({ t: 'room_create', mode: 'class', config });
  return (await waitRoom(teacher.ws, (room) => room.phase === 'lobby')).room.code;
}

async function joinGuest(srv, code, name) {
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name });
  await waitRoom(guest.ws, (room) => room.code === code && room.players.some((p) => p.name === name));
  return guest;
}

/** Juega la primera pregunta (todos aciertan) y el profesor termina. Devuelve el id del informe. */
async function playOneAndEnd(teacher, students) {
  teacher.ws.send({ t: 'room_start' });
  const everyone = [teacher, ...students];
  const q0 = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'question', 0)));
  students.forEach((p, i) => answer(p.ws, q0[i + 1], true));
  await waitPhase(teacher.ws, 'reveal', 0);
  teacher.ws.send({ t: 'host_end' });
  const [final] = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'finished')));
  assert.ok(Number.isInteger(final.you.reportId));
  return final.you.reportId;
}

const dumpDatabase = (db) => JSON.stringify(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
  .map((row) => db.prepare(`SELECT * FROM "${row.name}"`).all()));

test('PRIV-1: el nombre de los invitados del modo clase solo vive en el informe y se va con él y con la cuenta del profesor', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 150 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true, username: 'ProfeDatos' });
  const adult = await enterAdults(teacher.client);

  // Clase 1: dos invitados con nombre y apellido y una alumna con cuenta.
  const code = await classRoom(teacher, { questionCount: 5, seconds: 10, title: 'Clase de 4B Colegio Sol' });
  const lucia = await joinGuest(srv, code, 'Lucía Pérez');
  const marcos = await joinGuest(srv, code, 'Marcos García');
  const nora = await srv.player({ username: 'NoraDatos' });
  nora.ws.send({ t: 'room_join', code });
  await waitRoom(nora.ws, (room) => room.players.length === 3);
  const reportId = await playOneAndEnd(teacher, [lucia, marcos, nora]);

  // El informe del profesor sí tiene los nombres...
  const { report } = (await teacher.client.get(`/api/class-reports/${reportId}`)).body;
  assert.deepEqual(report.players.map((p) => p.name).sort(), ['Lucía Pérez', 'Marcos García', 'NoraDatos']);
  // ...pero el historial de partidas no: ahí los invitados son «Invitado».
  const row = srv.db.prepare("SELECT summary FROM online_matches WHERE mode = 'class'").get();
  const ranking = JSON.parse(row.summary).ranking;
  assert.deepEqual(ranking.map((line) => [line.isGuest, line.name]).sort(), [[false, 'NoraDatos'], [true, 'Invitado'], [true, 'Invitado']]);
  const history = (await nora.client.get('/api/online/history')).body.matches;
  assert.deepEqual(history[0].ranking.filter((line) => line.isGuest).map((line) => line.name), ['Invitado', 'Invitado']);
  assert.equal(dumpDatabase(srv.db).includes('Lucía Pérez'), true, 'solo en class_reports');

  // Borrar el informe borra los nombres de los invitados de toda la base de datos.
  assert.equal((await teacher.client.delete(`/api/class-reports/${reportId}`)).status, 200);
  const afterReport = dumpDatabase(srv.db);
  for (const name of ['Lucía Pérez', 'Marcos García']) assert.equal(afterReport.includes(name), false, `«${name}» sigue en la base de datos`);

  // Clase 2: solo invitados. Al borrar la cuenta del profesor no queda nada de ella, y de la clase 1
  // queda la partida de Nora (su historial) sin el título que puso el profesor.
  const code2 = await classRoom(teacher, { questionCount: 5, seconds: 10, title: 'Grupo de refuerzo' });
  const hugo = await joinGuest(srv, code2, 'Hugo Martín');
  await playOneAndEnd(teacher, [hugo]);
  const res = await teacher.client.post('/api/adults/delete-account', { password: TEST_PASSWORD }, adult);
  assert.deepEqual([res.status, res.body], [200, { ok: true, deleted: true }]);

  const matches = srv.db.prepare('SELECT mode, host_user_id AS host, config FROM online_matches').all();
  assert.equal(matches.length, 1, 'la clase sin jugadores con cuenta desaparece');
  assert.deepEqual([matches[0].host, JSON.parse(matches[0].config).title], [null, '']);
  assert.equal((await nora.client.get('/api/online/history')).body.matches.length, 1, 'Nora conserva su partida');
  const everything = dumpDatabase(srv.db);
  for (const text of ['Hugo Martín', 'Clase de 4B Colegio Sol', 'Grupo de refuerzo', 'ProfeDatos']) {
    assert.equal(everything.includes(text), false, `«${text}» sigue en la base de datos`);
  }
});

test('PRIV-1: el aviso de nombre repetido no pide el apellido', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const code = await classRoom(teacher);
  await joinGuest(srv, code, 'Lucía');
  const other = await srv.guest();
  other.ws.send({ t: 'room_join', code, name: 'lucia' });
  const error = await waitError(other.ws, 'name_taken');
  assert.doesNotMatch(error.message, /apellido/i);
});

test('PRIV-2 (con la contraseña de adultos): el código de recuperación que vio el niño ya no cambia nada de la zona', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const kid = await srv.player();
  const adult = await enterAdults(kid.client);
  // El restablecimiento con el código ya no existe: no hay nada que vigilar (status sin pinResetAt).
  const reset = await kid.client.post('/api/adults/pin/reset', { recoveryCode: kid.recoveryCode, pin: '0000' });
  assert.equal(reset.status, 410, reset.text);
  const status = (await kid.client.get('/api/adults/status')).body;
  assert.equal('pinResetAt' in status, false);
  assert.equal('pinResetAt' in (await kid.client.get('/api/adults/overview', adult)).body.session, false);
  // Con el código solo se recupera la contraseña del jugador; la de adultos sigue siendo la misma.
  assert.equal((await srv.client().post('/api/auth/recover', { username: kid.username, recoveryCode: kid.recoveryCode, newPassword: 'nueva-clave-1' })).status, 200);
  const again = await srv.login(kid.username, 'nueva-clave-1');
  assert.equal((await again.post('/api/adults/unlock', { password: kid.recoveryCode })).status, 400);
  await enterAdults((await srv.registerUser()).client);
});

test('CONT-1: paquetes propios y título de clase rechazan letras disfrazadas, «*» y palabras partidas', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const { client } = teacher;

  for (const name of ['ｐｕｔａ', 'Рutа planeta', 'pu.ta', 'p*ta guay', 'mi erda']) {
    const res = await client.post('/api/custom-packs', { name });
    assert.deepEqual([res.status, res.body.error?.details?.field], [400, 'name'], `debería rechazar el nombre «${name}»`);
  }
  const ok = await client.post('/api/custom-packs', { name: 'Mi planeta' });
  assert.equal(ok.status, 200, ok.text);
  const { id } = ok.body.pack;
  const base = { d: 1, t: 'multiple', q: '¿Cuál es la capital de Francia?', o: ['París', 'Roma', 'Lima', 'Oslo'], a: 0, x: 'Es París.' };
  for (const bad of [{ q: 'Tu madre es una ｚｏｒｒａ' }, { q: 'Vete a la mi erda' }, { q: 'Eres un su bnormal' }, { q: 'Eres una p*ta' },
    { o: ['París', 'ｉｄｉｏｔａ', 'Lima', 'Oslo'] }, { x: 'Eres un ｉｍｂｅｃｉｌ' }]) {
    const res = await client.post(`/api/custom-packs/${id}/questions`, { ...base, ...bad });
    assert.equal(res.status, 400, `debería rechazar ${JSON.stringify(bad)}`);
  }
  // Frases normales con palabras parecidas siguen valiendo.
  for (const q of ['¿Qué es exótico?', 'La vaca garrapata come hierba', '¿Por no estudiar suspendió?', '¿Cuánto es 3*4?']) {
    const res = await client.post(`/api/custom-packs/${id}/questions`, { ...base, q });
    assert.equal(res.status, 200, `«${q}»: ${res.text}`);
  }

  // Título de la clase.
  teacher.ws.drain();
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { title: 'Clase de ｇｉｌｉｐｏｌｌａｓ' } });
  assert.equal((await waitError(teacher.ws, 'validation')).details.field, 'title');
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { title: 'Clase de p*tas' } });
  assert.equal((await waitError(teacher.ws, 'validation')).details.field, 'title');
});
