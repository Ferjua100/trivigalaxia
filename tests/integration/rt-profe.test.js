// Cuenta de profe (decisión del dueño, SPEC §5 y §10): solo una cuenta de profe crea y dirige clases, y en
// ellas puede elegir cualquier planeta del juego aunque no sea suyo. Se activa SOLO desde la zona de adultos.
// Jugar una clase no da planetas a nadie; las salas privadas y la Batalla rápida usan los de quien juega: un alumno, los suyos; un profe,
// todos (docs/CONTROL.md §1.6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startOnlineServer, waitRoom, waitPhase, waitError, answer } from '../rt-kit.js';

const ADULT = 'clave-adultos-del-cole'; // contraseña de adultos de prueba (inventada)
const TEACHER_REQUIRED = 'El modo clase es para profes. Se activa en la Zona de adultos.';
const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.field ?? res.body?.error?.details?.reason];

async function adultToken(client) {
  const res = await client.post('/api/adults/unlock', { password: ADULT });
  assert.equal(res.status, 200, res.text);
  return { headers: { 'x-adult-token': res.body.adultToken } };
}

test('cuenta de profe: solo se activa y desactiva desde la zona de adultos; /api/me, /api/online, WebSocket y exportación', async (t) => {
  const srv = await startOnlineServer({ config: { ADULT_PASSWORD: ADULT } });
  t.after(() => srv.close());
  const ana = await srv.player({ username: 'AnaProfe' });

  // Cuenta nueva: no es de profe.
  assert.equal((await ana.client.get('/api/me')).body.user.isTeacher, false);
  assert.equal(ana.session.canClass, false);
  const online = (await ana.client.get('/api/online')).body;
  assert.deepEqual([online.isTeacher, online.canClass, online.classPacks], [false, false, []]);

  // Nada accesible al niño la cambia: ni sus ajustes, ni sus marcas, ni la ruta sin sesión de adulto.
  for (const body of [{ isTeacher: true }, { teacher: true }, { is_teacher: 1 }]) {
    assert.deepEqual(errorOf(await ana.client.patch('/api/me/settings', body)).slice(0, 2), [400, 'validation'], JSON.stringify(body));
  }
  assert.deepEqual(errorOf(await ana.client.post('/api/me/flags', { key: 'isTeacher', value: true })).slice(0, 2), [400, 'validation']);
  assert.deepEqual(errorOf(await ana.client.patch('/api/adults/teacher', { enabled: true })), [403, 'adult_required', 'missing']);
  assert.deepEqual(errorOf(await ana.client.patch('/api/adults/teacher', { enabled: true }, { headers: { 'x-adult-token': 'inventado' } })), [403, 'adult_required', 'invalid']);
  assert.deepEqual(errorOf(await srv.client().patch('/api/adults/teacher', { enabled: true })).slice(0, 2), [401, 'unauthorized']);
  // El token de adulto de otra cuenta no vale para esta.
  const luis = await srv.registerUser({ username: 'LuisAjeno' });
  assert.deepEqual(errorOf(await ana.client.patch('/api/adults/teacher', { enabled: true }, await adultToken(luis.client))), [403, 'adult_required', 'invalid']);
  assert.equal(srv.services.users.getById(ana.id).isTeacher, false);

  // Con la sesión de adulto: validación y activación.
  const adult = await adultToken(ana.client);
  assert.deepEqual((await ana.client.get('/api/adults/overview', adult)).body.teacher, { enabled: false });
  assert.deepEqual(errorOf(await ana.client.patch('/api/adults/teacher', {}, adult)), [400, 'validation', 'enabled']);
  assert.deepEqual(errorOf(await ana.client.patch('/api/adults/teacher', { enabled: 'sí' }, adult)), [400, 'validation', 'enabled']);
  ana.ws.drain();
  const on = await ana.client.patch('/api/adults/teacher', { enabled: true }, adult);
  assert.equal(on.status, 200, on.text);
  assert.deepEqual(on.body, { teacher: { enabled: true } });
  // El WebSocket se entera al momento (canClass) y /api/me también.
  const pushed = await ana.ws.waitFor('session');
  assert.deepEqual([pushed.canClass, pushed.canRooms, pushed.onlinePermission], [true, true, 'all']);
  assert.equal((await ana.client.get('/api/me')).body.user.isTeacher, true);
  assert.deepEqual((await ana.client.get('/api/adults/overview', adult)).body.teacher, { enabled: true });
  const asTeacher = (await ana.client.get('/api/online')).body;
  assert.deepEqual([asTeacher.isTeacher, asTeacher.canClass], [true, true]);
  const catalog = srv.services.packs.list().map((pack) => pack.id);
  assert.deepEqual(asTeacher.classPacks.map((pack) => pack.id), catalog, 'en clase: todos los planetas del juego');
  assert.deepEqual(asTeacher.classPacks.filter((pack) => pack.owned).map((pack) => pack.id), srv.services.packs.ownedIds(ana.id));
  assert.deepEqual(asTeacher.packs.map((pack) => pack.id), catalog, 'packs (salas privadas): también todos, porque los tiene abiertos (docs/CONTROL.md §1.6)');

  // Sin online, no puede dirigir clases aunque sea de profe.
  srv.services.users.setOnlinePermission(ana.id, 'off');
  assert.equal((await ana.client.get('/api/online')).body.canClass, false);
  srv.services.users.setOnlinePermission(ana.id, 'all');

  // Exportación de datos: el campo va en la fila de la cuenta.
  assert.equal((await ana.client.get('/api/adults/export', adult)).body.user.is_teacher, 1);

  // Desactivar: igual de fácil; la exportación lo refleja.
  const off = await ana.client.patch('/api/adults/teacher', { enabled: false }, adult);
  assert.deepEqual([off.status, off.body], [200, { teacher: { enabled: false } }]);
  assert.equal((await ana.ws.waitFor('session', { where: (m) => m.canClass === false })).canClass, false);
  assert.equal((await ana.client.get('/api/me')).body.user.isTeacher, false);
  assert.deepEqual((await ana.client.get('/api/online')).body.classPacks, []);
  assert.equal((await ana.client.get('/api/adults/export', adult)).body.user.is_teacher, 0);
});

test('modo clase solo para profes; en clase y en sala privada el profe usa planetas que no tiene; un alumno no', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 100 } });
  t.after(() => srv.close());
  const kid = await srv.player({ username: 'NinaAlumna' });
  const teacher = await srv.player({ teacher: true, username: 'ProfeNueva' });
  const owned = (account) => srv.services.packs.ownedIds(account.id);
  // Cuenta nueva de profe: solo tiene los planetas gratuitos.
  assert.deepEqual(owned(teacher), ['alfa', 'beta']);
  assert.deepEqual(teacher.session.canClass, true);

  // Un niño sin cuenta de profe no crea clases (ni vacías, ni con planetas suyos).
  kid.ws.send({ t: 'room_create', mode: 'class' });
  const refused = await waitError(kid.ws, 'teacher_required');
  assert.deepEqual([refused.message, refused.re], [TEACHER_REQUIRED, 'room_create']);
  kid.ws.send({ t: 'room_create', mode: 'class', config: { packIds: ['alfa'] } });
  await waitError(kid.ws, 'teacher_required');
  assert.equal(srv.online.stats().rooms, 0, 'no se ha creado ninguna sala');

  // Sala privada: el alumno, solo con planetas suyos; el profe, con cualquiera (lo tiene todo abierto: docs/CONTROL.md §1.6).
  kid.ws.send({ t: 'room_create', mode: 'private', config: { packIds: ['alfa', 'gamma'] } });
  assert.equal((await waitError(kid.ws, 'locked')).details.field, 'packIds');
  assert.equal(srv.online.stats().rooms, 0);
  teacher.ws.send({ t: 'room_create', mode: 'private', config: { packIds: ['alfa', 'gamma'] } });
  assert.deepEqual((await waitRoom(teacher.ws, (room) => room.phase === 'lobby')).room.config.packIds, ['alfa', 'gamma']);
  teacher.ws.send({ t: 'room_leave' });
  await teacher.ws.waitFor('room_left');
  assert.equal(srv.online.stats().rooms, 0);

  // Clase: el profe elige planetas que no tiene (de pago y de logro).
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { packIds: ['gamma', 'delta'], questionCount: 5, seconds: 10 } });
  const lobby = await waitRoom(teacher.ws, (room) => room.phase === 'lobby');
  assert.deepEqual(lobby.room.config.packIds, ['gamma', 'delta']);
  assert.deepEqual(lobby.room.config.packs.map((p) => p.id), ['gamma', 'delta']);
  teacher.ws.send({ t: 'room_config', config: { packIds: ['logro', 'gamma', 'nivel', 'estrellas', 'racha', 'delta', 'alfa', 'beta'] } });
  await waitRoom(teacher.ws, (room) => room.config.packIds.length === 8);
  teacher.ws.send({ t: 'room_config', config: { packIds: ['no-existe'] } });
  assert.equal((await waitError(teacher.ws, 'validation')).details.field, 'packIds');
  teacher.ws.send({ t: 'room_config', config: { packIds: ['gamma', 'delta'] } });
  await waitRoom(teacher.ws, (room) => room.config.packIds.length === 2);

  // Los alumnos entran con el código sin necesitar nada: una alumna con cuenta y un invitado.
  const { code } = lobby.room;
  kid.ws.send({ t: 'room_join', code });
  await waitRoom(kid.ws, (room) => room.code === code);
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name: 'Lucas' });
  await waitRoom(guest.ws, (room) => room.code === code);

  const packOwned = [];
  srv.services.events.on('pack_owned', (userId, data) => { packOwned.push({ userId, data }); }, { name: 'test-profe' });
  const kidBefore = owned(kid);
  const kidGrantedPacks = () => srv.db.prepare('SELECT pack_id FROM owned_packs WHERE user_id = ?').all(kid.id).map((row) => row.pack_id).sort();
  const kidRowsBefore = kidGrantedPacks();

  // Dos preguntas de planetas que el profe no tiene; luego el profe termina.
  teacher.ws.send({ t: 'room_start' });
  for (const index of [0, 1]) {
    const [kidQ, guestQ] = await Promise.all([waitPhase(kid.ws, 'question', index), waitPhase(guest.ws, 'question', index)]);
    assert.ok(['gamma', 'delta'].includes(kidQ.room.round.question.packId));
    answer(kid.ws, kidQ, true);
    answer(guest.ws, guestQ, index === 0);
    await waitPhase(teacher.ws, 'reveal', index);
  }
  kid.ws.drain();
  teacher.ws.send({ t: 'host_end' });
  const final = await waitPhase(kid.ws, 'finished');
  const teacherFinal = await waitPhase(teacher.ws, 'finished');
  assert.equal(final.room.results.questionsPlayed, 2);
  assert.ok(teacherFinal.you.reportId, 'el informe se guarda para el profe');

  // Nadie gana planetas por jugar la clase: ni la alumna ni el profe.
  const { rewards } = final.you.outcome;
  assert.deepEqual(rewards.packs, [], 'la clase no da planetas');
  assert.ok(rewards.xp > 0, 'los premios de clase (XP) siguen como estaban');
  assert.deepEqual(owned(kid), kidBefore);
  assert.deepEqual(kidGrantedPacks(), kidRowsBefore);
  assert.ok(!owned(kid).includes('gamma') && !owned(kid).includes('delta'));
  assert.deepEqual(owned(teacher), ['alfa', 'beta']);
  assert.deepEqual(packOwned, [], 'ningún pack_owned durante la clase');
  assert.deepEqual((await kid.client.get('/api/me')).body.user.ownedPacks, kidBefore);

  // Si la cuenta deja de ser de profe: ni otra ronda, ni configurar, ni empezar; los informes se quedan.
  srv.makeTeacher(teacher, false);
  teacher.ws.drain();
  teacher.ws.send({ t: 'room_again' });
  assert.equal((await waitError(teacher.ws, 'teacher_required')).message, TEACHER_REQUIRED);
  assert.equal((await waitRoom(teacher.ws, (room) => room.phase === 'lobby', 200).catch(() => null)), null, 'la sala no vuelve a la espera');
  const reports = (await teacher.client.get('/api/class-reports')).body;
  assert.equal(reports.reports.length, 1, 'conserva sus informes');
  assert.equal((await teacher.client.get(`/api/class-reports/${teacherFinal.you.reportId}`)).status, 200);
  assert.equal((await teacher.client.get(`/api/class-reports/${teacherFinal.you.reportId}/csv`)).status, 200);

  // Con la cuenta de profe otra vez, otra ronda funciona; si se quita en la sala de espera, no se configura ni se empieza.
  srv.makeTeacher(teacher, true);
  teacher.ws.send({ t: 'room_again' });
  await waitRoom(teacher.ws, (room) => room.phase === 'lobby');
  srv.makeTeacher(teacher, false);
  teacher.ws.send({ t: 'room_config', config: { seconds: 15 } });
  await waitError(teacher.ws, 'teacher_required');
  teacher.ws.send({ t: 'room_start' });
  await waitError(teacher.ws, 'teacher_required');
  // Y no puede crear otra clase.
  teacher.ws.send({ t: 'room_leave' });
  await teacher.ws.waitFor('room_left');
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { packIds: ['gamma'] } });
  await waitError(teacher.ws, 'teacher_required');
});

test('Batalla rápida: el profe juega solo con planetas que tiene (la cuenta de profe no cambia nada fuera de la clase)', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const rival = await srv.player();
  teacher.ws.send({ t: 'queue_join' });
  rival.ws.send({ t: 'queue_join' }); // solo personas: sin un rival no empieza ninguna batalla
  const battle = await waitRoom(teacher.ws, (room) => room.mode === 'quick');
  assert.deepEqual(battle.room.players.map((p) => p.userId), [teacher.id, rival.id]);
  assert.ok(battle.room.config.packIds.length > 0);
  for (const id of battle.room.config.packIds) assert.ok(srv.services.packs.owns(teacher.id, id), `${id} es suyo`);
  assert.ok(!battle.room.config.packIds.includes('gamma'));
});
