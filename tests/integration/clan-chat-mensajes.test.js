// El chat del clan: escribir, leer, el freno, los emotes, las tarjetas y volver de un corte (docs/CLAN.md §8 a §11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EMOTES } from '../../shared/emotes.js';
import { HI, chatSetup, fails, got, ok, refused, say, spainMs, texts } from '../clan-chat-kit.js';
import { newStudent, newTeacher } from '../clases-kit.js';
import { enter } from '../clan-kit.js';

const MIN = 60_000;

test('una frase: se guarda con sus ids, llega a la clase y a quien la manda antes su confirmación', async (t) => {
  const x = await chatSetup(t), { ws, clase, kids, profe, jefe } = x;
  const said = await say(ws[0], clase, 'phrase', { id: 'jugar.jugamos-cuando', v: 'esta-tarde' });
  for (const one of [ws[0], ws[1], jefe]) {
    const { m } = await one.waitFor('clan_msg');
    assert.deepEqual([m.id, m.kind, m.body, m.by.id, m.by.teacher, 'mine' in m], [said.id, 'phrase', { id: 'jugar.jugamos-cuando', v: 'esta-tarde' }, kids[0].id, false, false]);
  }
  const order = ws[0].messages.map((m) => m.t);
  assert.ok(order.indexOf('clan_said') < order.indexOf('clan_msg'));
  assert.deepEqual((await ok(kids[0].client.get(x.url))).messages.map((m) => m.mine), [true]);
  assert.deepEqual((await ok(kids[1].client.get(x.url))).messages.map((m) => m.mine), [false]);
  assert.equal((await ok(profe.client.get(`${x.desk}/messages`))).messages[0].text, '¿Jugamos esta tarde?');
  assert.deepEqual((await ok(kids[0].client.get(x.url))).phrases.often, ['jugar.jugamos-cuando']);
  for (const bad of [{ id: 'jugar.jugamos-cuando', v: 'tonto' }, { id: 'profe.manana-traed-la-flauta' }, 'hola']) assert.equal((await refused(ws[1], clase, 'phrase', bad)).code, 'validation');
});

test('nace solo con frases; con el texto encendido, sale, se pregunta, se para o pide ayuda, y lo parado no llega a nadie', async (t) => {
  const x = await chatSetup(t), { ws, clase, srv, profe, jefe } = x, next = () => srv.advanceTime(20_000);
  assert.equal((await refused(ws[0], clase, 'own', 'hola a todos')).code, 'clan_phrases_only');
  await ok(profe.client.patch(x.desk, { textMode: 'own' }));
  const name = (await ok(x.kids[1].client.get('/api/me'))).user.username;
  await say(ws[0], clase, 'own', 'hola  a todos'); next();
  assert.equal((await ws[1].waitFor('clan_msg')).m.body, 'hola a todos');
  assert.equal((await refused(ws[0], clase, 'own', `${name} jajaja`)).code, 'clan_ask');
  assert.ok((await say(ws[0], clase, 'own', `${name} jajaja`, { sure: true })).id); next();
  const rude = await refused(ws[0], clase, 'own', 'eres tonto'); next();
  assert.deepEqual([rude.code, rude.details.reason], ['message_stopped', 'rude']);
  assert.equal((await refused(ws[0], clase, 'own', 'a'.repeat(101))).code, 'message_format');
  const help = await refused(ws[0], clase, 'own', 'mi padre me pega');
  assert.equal(help.code, 'message_help'); assert.match(help.message, /112/);
  assert.deepEqual({ ...(await jefe.waitFor('clan_alert')), rid: undefined }, { t: 'clan_alert', groupId: clase.id, kind: 'help', urgent: true, rid: undefined });
  assert.deepEqual(texts((await got(ws[1], 'clan_msg')).map((m) => m.m)), ['hola a todos', `${name} jajaja`]);
  const desk = await ok(profe.client.get(`${x.desk}/messages`));
  assert.deepEqual(desk.messages.map((m) => [m.status, m.reason]), [['sent', null], ['sent', null], ['stopped', 'rude'], ['stopped', 'help']]);
  assert.deepEqual([desk.attention.length, desk.attention[0].kind, desk.attention[0].urgent, desk.attention[0].before.text, desk.look.length], [1, 'help', true, `${name} jajaja`, 1]);
  assert.equal((await ok(x.kids[0].client.get(x.url))).messages.length, 2, 'tampoco en su historial');
});

test('cinco parados en una hora: 15 minutos sin escribir, con las frases abiertas', async (t) => {
  const x = await chatSetup(t, { own: true }), { ws, clase, srv } = x;
  for (let i = 0; i < 5; i++) assert.equal((await refused(ws[0], clase, 'own', `eres tonto ${'!'.repeat(i)}`)).code, 'message_stopped');
  const rest = await refused(ws[0], clase, 'own', 'vale, perdón');
  assert.deepEqual([rest.code, rest.details.reason], ['rate_limited', 'paused']);
  assert.ok((await say(ws[0], clase, 'phrase', HI)).id);
  srv.advanceTime(15 * MIN + 1);
  assert.ok((await say(ws[0], clase, 'own', 'vale, perdón')).id);
});

test('pedir ayuda funciona en pausa, cerrado, solo con frases y silenciado; y el botón también', async (t) => {
  const x = await chatSetup(t), { ws, clase, srv, profe, kids } = x;
  await ok(profe.client.patch(`${x.desk}/students/${kids[0].id}`, { mute: 'always' }));
  assert.equal((await refused(ws[0], clase, 'phrase', HI)).code, 'clan_muted');
  assert.equal((await refused(ws[0], clase, 'own', 'me quiero morir')).code, 'message_help');
  srv.setNow(spainMs('2027-01-17 04:00'));
  assert.equal((await refused(ws[0], clase, 'own', 'mi padre me pega')).code, 'message_help');
  for (let i = 0; i < 2; i++) assert.match((await ok(kids[0].client.post(`${x.url}/help`))).message, /Puede tardar en verlo/);
  const { attention } = await ok(profe.client.get(`${x.desk}/messages`));
  assert.deepEqual(attention.map((a) => [a.kind, a.urgent]), [['help', true], ['help', true], ['help', false]], 'el botón, una vez mientras espera');
  assert.equal((await ok(profe.client.get('/api/me'))).notices.messageAlerts.n, 3);
  assert.deepEqual((await ok(profe.client.get('/api/groups'))).messageAlerts, { [clase.id]: { n: 0, help: 0, waiting: 0, clan: 3 } });
  for (const { id } of attention) await ok(profe.client.post(`${x.desk}/review`, { id, action: 'keep' }));
  assert.equal((await ok(profe.client.get('/api/me'))).notices.messageAlerts.n, 0);
});

test('el freno: crece con la gente, la misma frase no se repite, y un saludo no lo hace crecer', async (t) => {
  const x = await chatSetup(t, { n: 3 }), { ws, clase, srv } = x;
  await say(ws[0], clase, 'phrase', HI);
  const slow = await refused(ws[0], clase, 'phrase', { id: 'responder.vale' });
  assert.deepEqual([slow.code, slow.details.waitMs], ['clan_slow', 3000]);
  srv.advanceTime(5000);
  assert.equal((await refused(ws[0], clase, 'phrase', HI)).details.reason, 'same');
  for (const one of ws) { await say(one, clase, 'phrase', { id: 'responder.vale' }); }
  assert.equal((await refused(ws[0], clase, 'phrase', { id: 'responder.si' })).details.waitMs, 9000, 'tres escribiendo, 9 segundos');
  assert.equal(srv.services.clanPace.wait(clase.id, x.kids[0].id), 9000);
  for (let i = 0; i < 25; i++) srv.services.clanPace.add(clase.id, 10_000 + i, { kind: 'phrase', key: 'x' });
  assert.equal(srv.services.clanPace.wait(clase.id, x.kids[0].id), 20_000, 'como mucho, 20 segundos, aunque escriban todos');
  srv.advanceTime(11 * MIN); srv.services.clanChat.tick();
  assert.equal(srv.services.clanPace.size(), 0, 'la memoria se limpia');
});

test('40 al día, contados en la base; a medianoche se empieza de cero', async (t) => {
  const x = await chatSetup(t), { ws, clase, srv, kids } = x;
  await ok(x.profe.client.patch(x.desk, { hours: { kind: 'always' } }));
  const add = srv.db.prepare("INSERT INTO clan_messages (group_id, user_id, kind, body, status, created_at) VALUES (?, ?, 'own', 'x', ?, ?)");
  for (let i = 0; i < 39; i++) add.run(clase.id, kids[0].id, 'sent', srv.ctx.now());
  for (let i = 0; i < 5; i++) add.run(clase.id, kids[0].id, 'stopped', srv.ctx.now());
  assert.ok((await say(ws[0], clase, 'phrase', HI)).id);
  srv.advanceTime(MIN);
  const no = await refused(ws[0], clase, 'phrase', { id: 'responder.vale' });
  assert.deepEqual([no.code, no.details.waitMs], ['clan_slow', spainMs('2027-01-12 00:00') - srv.ctx.now()]);
  srv.setNow(spainMs('2027-01-12 00:00'));
  assert.ok((await say(ws[0], clase, 'phrase', { id: 'responder.vale' })).id);
});

test('un reintento con el mismo `cid` no lo duplica', async (t) => {
  const { ws, clase, srv } = await chatSetup(t);
  const a = await say(ws[0], clase, 'phrase', HI, { cid: 'mio-1' }), b = await say(ws[0], clase, 'phrase', HI, { cid: 'mio-1' });
  assert.equal(a.id, b.id);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_messages').pluck().get(), 1);
  assert.equal((await got(ws[1], 'clan_msg')).length, 1);
});

test('emotes: el suyo sale; uno que no tiene, uno que pica o con los emotes apagados, no', async (t) => {
  const x = await chatSetup(t), { ws, clase, srv, kids } = x, { emotes } = srv.services;
  const real = EMOTES.filter((e) => emotes.find(e.id)), has = real.find((e) => emotes.has(kids[0].id, e.id) && !e.pica), not = real.find((e) => !emotes.has(kids[0].id, e.id) && !e.pica), sting = real.find((e) => e.pica);
  assert.ok((await say(ws[0], clase, 'emote', has.id)).id);
  assert.equal((await ws[1].waitFor('clan_msg')).m.body, has.id);
  assert.equal((await refused(ws[1], clase, 'emote', not.id)).code, 'emote_locked');
  assert.equal((await refused(ws[1], clase, 'emote', sting.id)).code, 'emote_not_here');
  assert.equal((await refused(ws[1], clase, 'emote', 'no-existe')).code, 'validation');
  await ok(x.profe.client.patch('/api/teacher/control', { emotes: false }));
  srv.advanceTime(30_000);
  assert.equal((await refused(ws[0], clase, 'emote', has.id)).code, 'validation');
});

test('una amenaza se para y avisa a su profe en el acto, sin texto ni nombres', async (t) => {
  const x = await chatSetup(t, { own: true }), { ws, clase, jefe } = x;
  assert.deepEqual((await refused(ws[0], clase, 'own', 'te voy a pegar en el recreo')).details.reason, 'threat');
  assert.deepEqual(await jefe.waitFor('clan_alert'), { t: 'clan_alert', groupId: clase.id, kind: 'threat', urgent: true });
  assert.equal((await got(ws[1], 'clan_msg')).length + (await got(ws[1], 'clan_alert')).length, 0);
});

test('avisar de una partida: solo la sala propia; si en tres minutos no entra nadie, se va de la pantalla de los demás', async (t) => {
  const x = await chatSetup(t), { ws, clase, srv } = x;
  ws[0].send({ t: 'room_create', mode: 'private', config: {} });
  const { code } = (await ws[0].waitFor('room')).room;
  assert.equal((await refused(ws[1], clase, 'game', { code })).code, 'conflict', 'la de otra persona, no');
  const card = await say(ws[0], clase, 'game', { code });
  const { m } = await ws[1].waitFor('clan_msg');
  assert.deepEqual([m.id, m.body.state, m.body.href, 'code' in m.body], [card.id, 'open', `#/unirse/${code}`, false]);
  srv.advanceTime(10_000);
  assert.equal((await refused(ws[0], clase, 'game', { code })).details.reason, 'card');
  srv.services.clanCards.tick();
  assert.equal((await got(ws[1], 'clan_gone')).length, 0);
  srv.advanceTime(3 * MIN); srv.services.clanCards.tick();
  assert.deepEqual((await ws[1].waitFor('clan_gone')).ids, [card.id]);
  assert.equal((await ws[0].waitFor('clan_game')).alone, true);
  assert.equal((await ok(x.kids[1].client.get(x.url))).messages.length, 0);
});

test('una tarjeta a la que no va nadie y de la que alguien se ha quejado se va igual para toda la clase; el profe la sigue viendo', async (t) => {
  const x = await chatSetup(t), { ws, clase, srv, kids } = x;
  ws[0].send({ t: 'room_create', mode: 'private', config: {} });
  const { id } = await say(ws[0], clase, 'game', { code: (await ws[0].waitFor('room')).room.code });
  await ok(kids[1].client.post(`${x.url}/report`, { id }));
  srv.advanceTime(3 * MIN); srv.services.clanCards.tick();
  for (const kid of kids) assert.equal((await ok(kid.client.get(x.url))).messages.length, 0, 'tampoco quien la puso, al recargar');
  const [m] = (await ok(x.profe.client.get(`${x.desk}/messages`))).messages;
  assert.deepEqual([m.id, m.status, m.reason, m.reports], [id, 'self_removed', 'alone', 1]);
});

test('pedir ayuda muchas veces con lo mismo es un solo aviso, y se le contesta siempre igual', async (t) => {
  const x = await chatSetup(t, { own: true }), { ws, clase, srv } = x, saved = () => srv.db.prepare("SELECT COUNT(*) FROM clan_messages WHERE reason = 'help'").pluck().get(), says = [];
  for (const text of ['necesito ayuda', 'Necesito ayuda!!', 'necesito ayuda']) { const r = await refused(ws[0], clase, 'own', text); says.push([r.code, r.message, r.details.toTeacher]); }
  assert.equal(saved(), 1); assert.deepEqual(says[1], says[0]); assert.deepEqual(says[2], says[0]); assert.equal(says[0][2], true);
  await refused(ws[0], clase, 'own', 'me siento sola'); assert.equal(saved(), 2, 'otra cosa, sí');
  srv.advanceTime(11 * MIN); await refused(ws[0], clase, 'own', 'necesito ayuda'); assert.equal(saved(), 3, 'y pasado un rato, también');
});

test('en una partida de clase se lee, pero no se escribe', async (t) => {
  const { ws, clase, jefe } = await chatSetup(t);
  jefe.send({ t: 'room_create', mode: 'class', config: {} });
  const { room } = await jefe.waitFor('room');
  ws[0].send({ t: 'room_join', code: room.code });
  await ws[0].waitFor('room');
  assert.equal((await refused(ws[0], clase, 'phrase', HI)).code, 'clan_in_class');
  assert.ok((await say(ws[1], clase, 'phrase', HI)).id);
});

test('volver de un corte: llegan los que faltan, en orden; si son más de 50, que recargue', async (t) => {
  const x = await chatSetup(t), { clase, srv, kids } = x, back = await srv.connectWs({ client: kids[1].client });
  await back.waitFor('hello');
  const add = srv.db.prepare("INSERT INTO clan_messages (group_id, user_id, kind, body, created_at) VALUES (?, ?, 'own', ?, ?)");
  for (let i = 0; i < 60; i++) add.run(clase.id, kids[0].id, `m${i}`, srv.ctx.now());
  const ids = srv.db.prepare('SELECT id FROM clan_messages ORDER BY id').pluck().all();
  back.send({ t: 'clan_watch', groupId: clase.id, after: ids[49] });
  assert.equal((await back.waitFor('clan_state')).reload, undefined);
  assert.deepEqual(texts((await got(back, 'clan_msg')).map((m) => m.m)), Array.from({ length: 10 }, (_, i) => `m${i + 50}`));
  back.send({ t: 'clan_watch', groupId: clase.id, after: ids[0] });
  assert.equal((await back.waitFor('clan_state')).reload, true);
  const last = await ok(kids[1].client.get(x.url)), before = await ok(kids[1].client.get(`${x.url}?before=${last.messages[0].id}`));
  assert.deepEqual([last.messages.length, last.more, last.messages.at(-1).body, before.messages.length, before.more], [50, true, 'm59', 10, false]);
});

test('se lee lo de 7 días, y nunca lo de antes del visto bueno', async (t) => {
  const x = await chatSetup(t), { clase, srv, kids, profe } = x;
  const add = (text, days) => srv.db.prepare("INSERT INTO clan_messages (group_id, user_id, kind, body, created_at) VALUES (?, ?, 'own', ?, ?)").run(clase.id, kids[0].id, text, srv.ctx.now() - days * 86_400_000);
  add('de hace ocho', 8); add('de hace seis', 6); add('de ayer', 1);
  srv.db.prepare('UPDATE class_group_members SET message_ok_at = 1 WHERE group_id = ?').run(clase.id);
  const nueva = await newStudent(srv, clase);
  await ok(profe.client.post(`/api/groups/${clase.id}/approvals`, { userIds: [nueva.id] })); await enter(nueva, clase);
  assert.deepEqual(texts((await ok(kids[1].client.get(x.url))).messages), ['de hace seis', 'de ayer']);
  assert.deepEqual((await ok(nueva.client.get(x.url))).messages, []);
});

test('leído, «No avisarme» y el punto', async (t) => {
  const x = await chatSetup(t), { clase, srv, kids, ws } = x, { clanChat } = srv.services, [, b, c] = kids;
  const { id } = await say(ws[0], clase, 'phrase', HI);
  assert.deepEqual([kids[0], b, c].map((k) => clanChat.hasNew(k.id, clase.id)), [false, true, true]);
  ws[1].send({ t: 'clan_read', groupId: clase.id, id: id + 999 });
  assert.equal((await ok(b.client.get(x.url))).lastRead, id, 'ni leyendo por adelantado');
  assert.deepEqual(await ok(c.client.patch(x.url, { dotOff: true })), { dotOff: true });
  assert.deepEqual([clanChat.hasNew(b.id, clase.id), clanChat.hasNew(c.id, clase.id)], [false, false]);
  const before = (await got(ws[2], 'clan_dot')).length;
  srv.services.clanLive.dot(clase.id, 'chat');
  srv.advanceTime(5000); await say(ws[1], clase, 'phrase', HI);
  assert.equal((await got(ws[2], 'clan_dot')).length, before);
});

test('cada cual borra lo suyo para todos, y su profe lo sigue viendo; lo de otro, no', async (t) => {
  const x = await chatSetup(t), { clase, kids, ws, profe } = x, { id } = await say(ws[0], clase, 'phrase', HI);
  await fails(kids[1].client.delete(`${x.url}/${id}`), 404, 'not_found');
  await ok(kids[0].client.delete(`${x.url}/${id}`));
  assert.deepEqual((await ws[1].waitFor('clan_gone')).ids, [id]);
  assert.equal((await ok(kids[0].client.get(x.url))).messages.length, 0);
  assert.equal((await ok(profe.client.get(`${x.desk}/messages`))).messages[0].status, 'self_removed');
});

test('el profe escribe con el chat cerrado, lo fija hasta que acaba mañana, y no puede mandar un teléfono', async (t) => {
  const x = await chatSetup(t, { at: '2027-01-16 10:00' }), { srv, kids, ws, profe } = x;
  const { message } = await ok(profe.client.post(`${x.desk}/messages`, { text: 'El lunes, examen de mates', pin: true }));
  assert.deepEqual([(await ws[0].waitFor('clan_msg')).m.by.teacher, message.text, message.mine], [true, 'El lunes, examen de mates', true]);
  await ok(profe.client.post(`${x.desk}/messages`, { phrase: 'profe.los-deberes-son-para-el-dia', v: 'martes' }));
  const pinned = async () => (await ok(kids[0].client.get(x.url))).pinned?.body ?? null;
  assert.equal(await pinned(), 'El lunes, examen de mates');
  srv.setNow(spainMs('2027-01-17 23:59')); assert.equal(await pinned(), 'El lunes, examen de mates');
  srv.setNow(spainMs('2027-01-18 00:00')); assert.equal(await pinned(), null);
  assert.deepEqual(texts((await ok(kids[0].client.get(x.url))).messages), ['El lunes, examen de mates', 'Los deberes son para el martes']);
  await fails(profe.client.post(`${x.desk}/messages`, { text: 'Llamad al 600 12 31 23' }), 400, 'message_stopped');
});

test('quien no es de la clase, otro profe y quien no es profe: nada', async (t) => {
  const x = await chatSetup(t), { srv, kids } = x, fuera = await srv.registerUser(), otro = await newTeacher(srv);
  for (const go of [(c) => c.get(x.url), (c) => c.post(`${x.url}/report`, {}), (c) => c.post(`${x.url}/help`), (c) => c.delete(`${x.url}/1`), (c) => c.patch(x.url, {})]) await fails(go(fuera.client), 404, 'clan_off');
  for (const [m, p] of [['get', 'messages'], ['get', 'students'], ['post', 'open'], ['post', 'close'], ['post', 'messages'], ['post', 'review']]) {
    const res = await kids[0].client[m](`${x.desk}/${p}`, m === 'post' ? {} : undefined);
    assert.ok([403, 404].includes(res.status), `${m} ${p}: ${res.status}`);
    assert.equal((await otro.client[m](`${x.desk}/${p}`, m === 'post' ? {} : undefined)).status, 404, `${m} ${p}`);
  }
});
