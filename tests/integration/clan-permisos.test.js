// QUIÉN ENTRA Y QUIÉN RECIBE en el clan de la clase (docs/CLAN.md §2 y §3): se mira en cada envío, así que vale aunque nadie avise a nadie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClan, enter, fails, ok, reaches, setup, watch } from '../clan-kit.js';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';

const clans = async (who) => (await ok(who.client.get('/api/me'))).notices.clans;
const outOf = (ws, what) => ws.waitFor('clan_out', { where: (m) => m.what === what });

test('nace apagado: sin crearlo, la clase no nota nada, ni por la API ni en los avisos', async (t) => {
  const { srv, profe, clase, kids: [ana] } = await setup(t, { n: 1, clan: false });
  assert.deepEqual(await clans(ana), []);
  assert.deepEqual(await ok(ana.client.get('/api/clan')), { clans: [] });
  await fails(ana.client.get(`/api/clan/${clase.id}`), 404, 'clan_off');
  const mine = (await ok(ana.client.get('/api/groups/mine'))).groups[0];
  assert.equal('clan' in mine, false); assert.equal(mine.waiting, false, 'sin nada que lo use, no espera ningún visto bueno');
  assert.deepEqual(await ok(profe.client.get(`/api/groups/${clase.id}/clan`)), { allOn: true, ready: false, on: false, clan: null, chat: null });
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM clans').get().n, 0);
});

test('crearlo: avisa a cada uno, y cada cual entra cuando tiene el visto bueno y ha leído la bienvenida', async (t) => {
  const { srv, profe, clase, kids: [ana, beto] } = await setup(t, { n: 2, clan: false });
  const ws = await srv.connectWs({ client: ana.client });
  const view = await createClan(profe, clase, [ana]);
  assert.equal(view.on, true); assert.equal(view.chat.textMode, 'phrases', 'solo frases: escribir lo suyo lo enciende el profe');
  const told = await ws.waitFor('class_approved');
  assert.deepEqual([told.groupId, told.clan, told.messages], [clase.id, true, false]);
  await ws.waitFor('clan_dot');
  await fails(profe.client.post(`/api/groups/${clase.id}/clan`, {}), 409, 'conflict');

  const gate = async (who) => (await ok(who.client.get(`/api/clan/${clase.id}`))).clan;
  assert.deepEqual([(await gate(ana)).gate, (await gate(beto)).gate], ['welcome', 'waiting']);
  assert.equal((await ok(beto.client.get('/api/groups/mine'))).groups[0].waiting, true, 'ahora sí sirve de algo');
  await fails(ana.client.get(`/api/clan/${clase.id}/people`), 403, 'clan_welcome');
  await fails(beto.client.post(`/api/clan/${clase.id}/welcome`), 403, 'clan_waiting');
  assert.deepEqual(srv.services.clanAccess.people(clase.id), []);
  await enter(ana, clase);
  assert.deepEqual((await gate(ana)).gate, null);
  const { people } = await ok(ana.client.get(`/api/clan/${clase.id}/people`));
  assert.deepEqual(people.map((p) => Object.keys(p)), [['id', 'username', 'avatar', 'frame']], 'apodo y avatar; nada de niveles ni de cuándo juega');
  assert.deepEqual(people.map((p) => p.id), [ana.id]);
  assert.deepEqual(srv.services.clanAccess.audience(clase.id), [ana.id, profe.id]);
});

test('quien no es de la clase, otro profe y una cuenta sin entrar: no existe', async (t) => {
  const { srv, profe, clase } = await setup(t);
  const other = await newTeacher(srv), hers = await newGroup(other), stranger = await newStudent(srv, hers), anyone = await srv.registerUser();
  const routes = [['get', ''], ['post', '/welcome'], ['get', '/people'], ['get', '/missions'], ['post', '/claim'], ['post', '/seen'], ['get', '/vote'], ['post', '/vote'],
    ['get', '/chat'], ['patch', '/chat'], ['post', '/chat/report'], ['post', '/chat/help'], ['delete', '/chat/1']];
  for (const who of [stranger, anyone, other]) for (const [method, path] of routes) await fails(who.client[method](`/api/clan/${clase.id}${path}`), 404, 'clan_off');
  for (const [method, path] of routes) assert.equal((await srv.client()[method](`/api/clan/${clase.id}${path}`)).status, 401);
  const teachers = [['get', ''], ['post', ''], ['patch', ''], ['get', '/vote'], ['post', '/vote'], ['post', '/open'], ['post', '/close'], ['get', '/messages'], ['post', '/messages'], ['post', '/review'], ['get', '/students'], ['patch', '/students/1']];
  for (const [method, path] of teachers) {
    assert.equal((await other.client[method](`/api/groups/${clase.id}/clan${path}`)).status, 404, `${method} ${path}`);
    assert.equal((await stranger.client[method](`/api/groups/${clase.id}/clan${path}`)).status, 403, `${method} ${path}`);
  }
  await fails(profe.client.get(`/api/clan/${clase.id}/vote`), 404, 'clan_off');      // en la suya lo ve todo, pero no vota
  const ws = await srv.connectWs({ client: stranger.client });
  for (const type of ['clan_watch', 'clan_say', 'clan_read']) { ws.send({ t: type, groupId: clase.id, rid: type }); assert.equal((await ws.waitFor('error')).code, 'clan_off'); }
  assert.equal(srv.services.clanLive.watchers(clase.id), 0);
});

test('en cada envío: salir, que le quiten, perder el visto bueno, el juego en línea, apagar el chat, el clan o todos', async (t) => {
  const { srv, profe, clase, kids } = await setup(t, { n: 6 });
  const [ana, beto, carla, dani, eva, fede] = kids, sockets = [];
  for (const who of [...kids, profe]) sockets.push(await watch(srv, who, clase));
  const who = () => reaches(srv, clase, sockets);
  assert.deepEqual(await who(), [true, true, true, true, true, true, true]);

  await ok(ana.client.delete(`/api/groups/mine/${clase.id}`)); await outOf(sockets[0], 'clan');
  await ok(profe.client.delete(`/api/groups/${clase.id}/members/${beto.id}`)); await outOf(sockets[1], 'clan');
  assert.deepEqual(await who(), [false, false, true, true, true, true, true]);
  // por detrás, sin avisar a nadie: manda lo que dice la base en ese momento
  srv.db.prepare('UPDATE class_group_members SET message_ok_at = NULL WHERE user_id = ?').run(carla.id);
  srv.db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(dani.id);
  assert.deepEqual(await who(), [false, false, false, false, true, true, true]);
  await fails(dani.client.get(`/api/clan/${clase.id}/chat`), 403, 'clan_online_off');
  await ok(dani.client.get(`/api/clan/${clase.id}/people`));      // sin juego en línea sigue siendo del clan: lo que no tiene es chat
  srv.services.users.setTeacher(eva.id, true); await outOf(sockets[4], 'clan');
  assert.deepEqual(await who(), [false, false, false, false, false, true, true]);

  await ok(profe.client.patch(`/api/groups/${clase.id}/clan`, { chat: false })); await outOf(sockets[5], 'chat');
  assert.deepEqual(await who(), Array(7).fill(false));
  await ok(fede.client.get(`/api/clan/${clase.id}`)); await fails(fede.client.get(`/api/clan/${clase.id}/chat`), 404, 'clan_off');
  await ok(profe.client.patch(`/api/groups/${clase.id}/clan`, { chat: true }));
  sockets[5] = await watch(srv, fede, clase);
  await ok(profe.client.patch(`/api/groups/${clase.id}/clan`, { enabled: false })); await outOf(sockets[5], 'clan');
  assert.deepEqual(await clans(fede), []); assert.deepEqual(srv.services.clanAccess.audience(clase.id), []);
  await ok(profe.client.patch(`/api/groups/${clase.id}/clan`, { enabled: true }));
  sockets[5] = await watch(srv, fede, clase);
  await ok(profe.client.patch('/api/teacher/control', { clans: false })); await outOf(sockets[5], 'clan');
  assert.deepEqual(await who(), Array(7).fill(false));
  await fails(profe.client.post(`/api/groups/${clase.id}/clan`, {}), 403, 'locked');
  await ok(profe.client.patch('/api/teacher/control', { clans: true }));
  assert.equal((await clans(fede)).length, 1, 'al volver a encenderlos está como estaba');
});

test('volver a entrar en la clase no devuelve el visto bueno', async (t) => {
  const { srv, clase, kids: [ana] } = await setup(t, { n: 1 });
  await ok(ana.client.delete(`/api/groups/mine/${clase.id}`));
  await ok(ana.client.post('/api/groups/join', { code: clase.code }));
  assert.equal((await ok(ana.client.get(`/api/clan/${clase.id}`))).clan.gate, 'waiting');
  assert.deepEqual(srv.services.clanAccess.people(clase.id), []);
});

test('borrar la clase, quitar al profe o borrar su cuenta: se cierra para todos', async (t) => {
  for (const end of ['group', 'demoted', 'account']) {
    const { srv, profe, clase, kids: [ana] } = await setup(t, { n: 1 });
    const ws = await watch(srv, ana, clase);
    if (end === 'group') await ok(profe.client.delete(`/api/groups/${clase.id}`));
    if (end === 'demoted') srv.services.users.setTeacher(profe.id, false);
    if (end === 'account') srv.services.accountData.deleteUser(profe.id);
    await outOf(ws, 'clan');
    assert.deepEqual(await reaches(srv, clase, [ws]), [false], end);
    assert.deepEqual(await clans(ana), [], end);
    await fails(ana.client.get(`/api/clan/${clase.id}`), 404, 'clan_off');
  }
});

test('una queja sin mirar: lo de esa persona no le llega a quien se quejó, en ninguna de sus clases. A su profe, siempre', async (t) => {
  const { srv, profe, clase, kids: [ana, beto, carla] } = await setup(t);
  const sockets = [];
  for (const who of [ana, beto, carla, profe]) sockets.push(await watch(srv, who, clase));
  const mid = srv.db.prepare("INSERT INTO clan_messages (group_id, user_id, kind, body, created_at) VALUES (?, ?, 'phrase', '{}', 1)").run(clase.id, ana.id).lastInsertRowid;
  srv.db.prepare('INSERT INTO clan_reports (message_id, user_id, created_at) VALUES (?, ?, 1)').run(mid, beto.id);
  assert.deepEqual(await reaches(srv, clase, sockets, { author: ana }), [true, false, true, true]);
  assert.deepEqual(await reaches(srv, clase, sockets, { author: carla }), [true, true, true, true]);
  assert.deepEqual(srv.services.clanAccess.hiddenFrom(ana.id, clase.id), [beto.id]);
  srv.db.prepare('UPDATE clan_reports SET reviewed_at = 2').run();
  assert.deepEqual(await reaches(srv, clase, sockets, { author: ana }), [true, true, true, true]);
});

test('lo escrito va solo a quien tiene el chat abierto, y deja de ir al cerrarlo; el punto no dice nada', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await setup(t, { n: 2 });
  const open = await watch(srv, ana, clase), shut = await srv.connectWs({ client: beto.client });
  assert.deepEqual(await reaches(srv, clase, [open, shut]), [true, false]);
  srv.services.clanLive.dot(clase.id, 'chat', ana.id);
  assert.deepEqual(Object.keys(await shut.waitFor('clan_dot')).sort(), ['groupId', 't']);
  open.send({ t: 'clan_leave', groupId: clase.id }); open.send({ t: 'ping', c: 0 }); await open.waitFor('pong');
  assert.deepEqual(await reaches(srv, clase, [open]), [false]);
  assert.equal(srv.services.clanLive.watchers(clase.id), 0);
});

test('los interruptores los mueve solo un profe, y lo demás de su pestaña va con la clase que es', async (t) => {
  const { profe, clase, kids: [ana] } = await setup(t, { n: 1 });
  assert.equal((await ana.client.patch('/api/teacher/control', { clans: false })).status, 403);
  await fails(profe.client.patch(`/api/groups/${clase.id}/clan`, { enabled: 'sí' }), 400, 'validation');
  const view = await ok(profe.client.get(`/api/groups/${clase.id}/clan`));
  assert.deepEqual([view.ready, view.on, view.clan.name, view.clan.level, view.clan.border], [true, true, 'Clan de 3.º B', 1, 'silver']);
  assert.equal((await ok(profe.client.get(`/api/groups/${clase.id}`))).group.clan, true);
});
