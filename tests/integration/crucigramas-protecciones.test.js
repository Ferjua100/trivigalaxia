// Las tres protecciones de los mensajes secretos (docs/CRUCIGRAMAS.md §12.1): el visto bueno del profe a los nuevos, una queja lo para
// todo, y los preparados de cariño solo entre compañeros. Lo demás de los mensajes, en crucigramas-mensajes*.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGE_RULES } from '../../server/services/crosswordMessages.js';
import { ask, finishPlay, openRoom, sleep } from '../cruci-kit.js';
import { newGroup, newTeacher } from '../clases-kit.js';
import { persistentServer } from '../niveles-kit.js';
import { approve, board, friendIn, inbox, join, ok, options, preview, refuses, report, setup, solve, talk, tryPreview, trySend, turn, write } from '../mensajes-kit.js';

const API = '/api/crosswords/messages';
const alertsOf = async (who) => (await ok(who.client.get('/api/me'))).notices.messageAlerts;
const whyNot = async (who, friend) => (await friendIn(who, friend)).why;
const leave = (who, clase) => ok(who.client.delete(`/api/groups/mine/${clase.id}`));
const received = async (who) => (await inbox(who)).received;
const heldOf = async (profe, clase, a, b) => (await talk(profe, clase, a, b)).messages.map((m) => m.held);
const unquiet = (who, friend) => who.client.delete(`${API}/quiet/${friend.id}`);

// ───────────────────────── visto bueno ─────────────────────────

test('visto bueno: sin él todo lo de la clase funciona, menos escribir y recibir con sus palabras; se da uno a uno o a los que ha visto', async (t) => {
  const { srv, profe, clase, ana } = await setup(t);
  const eva = await srv.player(), nil = await srv.player();
  for (const who of [eva, nil]) srv.befriend(ana, who);
  profe.ws.drain();
  await join(eva, clase, { approved: false });
  assert.deepEqual(await profe.ws.waitFor('class_waiting'), { t: 'class_waiting', groupId: clase.id });
  await join(nil, clase, { approved: false });
  const mine = (await ok(eva.client.get('/api/groups/mine'))).groups[0];
  assert.deepEqual([mine.id, mine.waiting], [clase.id, true]);

  // Ni una ni otra pueden, y a cada una se le dice lo suyo.
  assert.deepEqual([await whyNot(eva, ana), await whyNot(ana, eva)], ['waiting', 'waiting_friend']);
  assert.match((await refuses(tryPreview(eva, ana, 'eres muy valiente'), 409, 'conflict', 'own_waiting')).message, /Cuando tu profe te dé el visto bueno podrás escribir con tus palabras/);
  assert.match((await refuses(tryPreview(ana, eva, 'eres muy valiente'), 409, 'conflict', 'own_waiting')).message, /os dé el visto bueno a los dos/);
  await write(eva, ana, 'Te quiero');                            // los preparados, también los de cariño, desde el primer momento
  await write(ana, eva, 'Feliz cumpleaños');

  // El profe: cuántos esperan, y quiénes.
  assert.deepEqual(await alertsOf(profe), { n: 0, help: 0, waiting: 2 });
  assert.deepEqual((await ok(profe.client.get('/api/groups'))).messageAlerts, { [clase.id]: { n: 0, help: 0, waiting: 2 } });
  const { groups } = await ok(profe.client.get('/api/groups/waiting'));
  assert.deepEqual(groups.map((g) => [g.id, g.students.map((s) => s.userId).sort()]), [[clase.id, [eva.id, nil.id].sort()]]);
  assert.deepEqual((await ok(profe.client.get(`/api/groups/${clase.id}`))).members.filter((m) => !m.approved).map((m) => m.userId).sort(), [eva.id, nil.id].sort());

  // Se aprueba a quien se ha visto: quien entra mientras tanto no se cuela, y uno que ya no está no estorba.
  eva.ws.drain();
  const gone = await srv.player();
  assert.deepEqual(await approve(profe, clase, eva, gone), { approved: [eva.id], waiting: 1 });
  assert.deepEqual(await eva.ws.waitFor('class_approved'), { t: 'class_approved', groupId: clase.id, groupName: clase.name });
  assert.deepEqual(await approve(profe, clase, eva), { approved: [], waiting: 1 }, 'repetirlo no hace nada');
  assert.deepEqual([await whyNot(eva, ana), await whyNot(ana, eva)], [null, null]);
  await write(eva, ana, 'eres muy valiente');
  assert.equal((await ok(eva.client.get('/api/groups/mine'))).groups[0].waiting, false);
  assert.equal((await alertsOf(profe)).waiting, 1);
});

test('visto bueno: solo lo da el profe de esa clase, y con una lista de verdad', async (t) => {
  const { srv, profe, clase, ana } = await setup(t);
  const eva = await srv.player(), otro = await newTeacher(srv);
  await join(eva, clase, { approved: false });
  const path = `/api/groups/${clase.id}/approvals`;
  await refuses(ana.client.post(path, { userIds: [eva.id] }), 403, 'teacher_required');
  await refuses(eva.client.post(path, { userIds: [eva.id] }), 403, 'teacher_required');
  await refuses(otro.client.post(path, { userIds: [eva.id] }), 404, 'not_found');
  await refuses(eva.client.get('/api/groups/waiting'), 403, 'teacher_required');
  assert.deepEqual((await ok(otro.client.get('/api/groups/waiting'))).groups, []);
  for (const userIds of [undefined, [], 'todos', ['x'], [null]]) await refuses(profe.client.post(path, { userIds }), 400, 'validation');
  assert.equal((await alertsOf(profe)).waiting, 1);
});

test('visto bueno: salir, o que lo quiten, y volver a entrar lo exige otra vez; lo escrito sin abrir se retira', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const own = await write(ana, leo, 'eres muy valiente'), love = await write(ana, leo, 'Te quiero'), plain = await write(ana, leo, 'Feliz cumpleaños');
  const draft = await preview(leo, ana, 'eres genial'), before = (await inbox(ana)).sent;
  await leave(ana, clase);
  assert.deepEqual((await received(leo)).map((s) => s.id), [plain.id], 'se queda el preparado que vale para cualquier amigo');
  for (const { id } of [own, love]) await refuses(leo.client.post('/api/crosswords/plays', { play: `s-${id}` }), 404, 'not_found');
  assert.deepEqual((await inbox(ana)).sent, before, 'para quien los mandó, siguen igual');
  assert.deepEqual(await heldOf(profe, clase, ana, leo), ['class', 'class', null]);
  await refuses(trySend(leo, draft.token), 409, 'conflict', 'own_friend');

  await join(ana, clase, { approved: false });
  assert.deepEqual([await whyNot(ana, leo), await whyNot(leo, ana)], ['waiting', 'waiting_friend']);
  await refuses(trySend(leo, draft.token), 409, 'conflict', 'own_waiting');
  assert.deepEqual((await received(leo)).map((s) => s.id), [plain.id], 'lo retirado no vuelve');
  await approve(profe, clase, ana);
  await ok(trySend(leo, draft.token));

  await ok(profe.client.delete(`/api/groups/${clase.id}/members/${leo.id}`));
  assert.deepEqual(await received(ana), []);
  await join(leo, clase, { approved: false });
  assert.equal(await whyNot(leo, ana), 'waiting');
});

test('visto bueno: con dos clases, los dos lo necesitan en la misma', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const eva = await srv.player(), otro = await newTeacher(srv), coro = await newGroup(otro);
  srv.befriend(ana, eva);
  await join(ana, coro, { approved: false });
  await join(eva, coro);
  await join(eva, clase, { approved: false });
  assert.deepEqual([await whyNot(ana, eva), await whyNot(eva, ana)], ['waiting_friend', 'waiting_friend'], 'cada una lo tiene en una distinta');
  await approve(otro, coro, ana);
  assert.deepEqual([await whyNot(ana, eva), await whyNot(eva, ana)], [null, null]);
  assert.equal(await whyNot(ana, leo), null);
  // Esa clase se borra, o su profe deja de serlo: se acaba lo que solo valía por ella.
  await write(ana, eva, 'eres muy valiente');
  srv.services.users.setTeacher(otro.id, false);
  assert.deepEqual([await received(eva), await whyNot(ana, eva)], [[], 'waiting_friend']);
  await write(ana, eva, 'Te quiero');
  await ok(profe.client.delete(`/api/groups/${clase.id}`));
  assert.deepEqual([await received(eva), await whyNot(ana, eva)], [[], 'friend']);
});

test('visto bueno: con los mensajes apagados no se avisa ni al profe ni a quien espera', async (t) => {
  const { srv, profe, clase } = await setup(t, { on: false });
  const eva = await srv.player();
  profe.ws.drain();
  await join(eva, clase, { approved: false });
  assert.equal((await ok(eva.client.get('/api/groups/mine'))).groups[0].waiting, false);
  assert.deepEqual(await alertsOf(profe), { n: 0, help: 0, waiting: 0 });
  assert.deepEqual((await ok(profe.client.get('/api/groups'))).messageAlerts, {});
  assert.equal((await ok(profe.client.get('/api/groups/waiting'))).groups[0].students[0].userId, eva.id, 'pero al encenderlos se ven');
  await approve(profe, clase, eva);
  await sleep(40);
  assert.ok(![...profe.ws.messages, ...eva.ws.messages].some((m) => /^class_/.test(m.t)));
  await turn(profe, true);
  assert.equal((await alertsOf(profe)).waiting, 0);
});

test('visto bueno: quien espera sigue pudiendo pedir ayuda, y el profe lo lee', async (t) => {
  const { srv, profe, clase, ana } = await setup(t);
  const eva = await srv.player();
  srv.befriend(ana, eva);
  await join(eva, clase, { approved: false });
  await refuses(tryPreview(eva, ana, 'me quiero morir'), 400, 'message_help');
  assert.equal((await board(profe, clase)).alerts.length, 1);
});

test('visto bueno: sus amigos de esa clase que ya lo tienen se enteran sin recargar', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const eva = await srv.player(), nil = await srv.player();
  srv.befriend(ana, eva);
  await join(eva, clase, { approved: false });
  await join(nil, clase);
  for (const who of [ana, leo, nil]) who.ws.drain();
  await approve(profe, clase, eva);
  assert.deepEqual(await ana.ws.waitFor('class_friend_approved'), { t: 'class_friend_approved', groupId: clase.id });
  await sleep(30);
  assert.ok(![...leo.ws.messages, ...nil.ws.messages].some((m) => /^class_/.test(m.t)), 'a quien no es su amigo, nada');
});

// ───────────────────────── una queja lo para todo ─────────────────────────

test('una queja lo para todo: preparados, crucigramas, gestos, invitaciones y solicitudes; y quien molesta no lo nota', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  for (const play of ['barrio-01', 'barrio-02', 'barrio-03']) await finishPlay(srv, ana, play);
  await finishPlay(srv, leo, 'barrio-04');
  const sendTo = (from, play, to) => from.client.post('/api/crosswords/sends', { play, to: to.id });
  const done = (await ok(sendTo(ana, 'barrio-01', leo))).send, waiting = (await ok(sendTo(ana, 'barrio-02', leo))).send;
  await finishPlay(srv, leo, done.play);
  const reply = (await ok(sendTo(leo, 'barrio-04', ana))).send;
  await finishPlay(srv, ana, reply.play);
  const bad = await write(ana, leo, 'eres muy valiente');
  const before = await inbox(ana);
  await sleep(30);
  await ok(report(leo, bad.id));
  assert.deepEqual((await received(leo)).map((s) => s.id), [done.id], 'solo queda lo que ya había terminado');
  await refuses(leo.client.post('/api/crosswords/plays', { play: waiting.play }), 404, 'not_found');
  assert.deepEqual((await inbox(ana)).sent, before.sent);

  srv.advanceDays(1);                                            // caben tres al día para cada amigo
  const mark = [leo, ana].map((who) => who.ws.messages.length), since = (i) => [leo, ana][i].ws.messages.slice(mark[i]);
  const news = (await ok(leo.client.get('/api/me'))).notices.crosswords.sends;
  // Lo que manda Ana desde ahora sale como enviado, con los mismos avisos y topes de siempre.
  const third = (await ok(sendTo(ana, 'barrio-03', leo))).send;
  assert.deepEqual([third.status, Object.keys(third).sort()], ['pending', Object.keys(waiting).sort()]);
  await refuses(sendTo(ana, 'barrio-03', leo), 409, 'conflict', 'already_sent');
  await refuses(sendTo(ana, 'barrio-02', leo), 409, 'conflict', 'already_sent');
  await write(ana, leo, 'Te quiero');
  await write(ana, leo, 'Feliz cumpleaños');
  const gestured = [(await ok(ana.client.post(`/api/crosswords/sends/${done.id}/gesture`, { i: 0 }))).send, (await ok(ana.client.post(`/api/crosswords/sends/${reply.id}/gesture`, { i: 1 }))).send];
  assert.deepEqual([gestured[0].gestures.from, gestured[1].gestures.to], [0, 1]);
  await refuses(ana.client.post(`/api/crosswords/sends/${done.id}/gesture`, { i: 0 }), 409, 'conflict', 'gesture_sent');
  const room = await ask(ana.ws, 'cw_room_create', { mode: 'race', level: 1 });
  assert.equal(room.t, 'cw_room');
  const invited = await ask(ana.ws, 'cw_invite', { userId: leo.id });
  assert.notEqual(invited.t, 'error', JSON.stringify(invited));

  const box = await inbox(leo);
  assert.deepEqual([box.received.map((s) => [s.id, s.gestures.from]), box.sent.map((s) => [s.id, s.gestures.to])], [[[done.id, null]], [[reply.id, null]]]);
  assert.equal((await ok(leo.client.get('/api/me'))).notices.crosswords.sends, news);
  await sleep(60);
  assert.deepEqual(since(0).filter((m) => /^cw_|invite/.test(m.t)), [], 'ni un aviso');
  assert.deepEqual(since(1).filter((m) => /decline|quiet|report|alert/.test(m.t)), []);
  const again = await srv.connect({ ...leo });
  assert.ok(!JSON.stringify(again.ws.messages).includes('invite":{') && !again.ws.messages.some((m) => /invite/.test(m.t)), 'ni al volver a entrar');
  await again.ws.close();

  // Leo sabe de quién no le llega nada, y que lo mira su profe; Ana no lo sabe por ningún sitio.
  assert.deepEqual(box.quiet, [{ id: ana.id, username: ana.username, byTeacher: true }]);
  assert.deepEqual((await inbox(ana)).quiet, []);
  assert.match((await refuses(unquiet(leo, ana), 409, 'conflict', 'teacher_looks')).message, /Tu profe todavía/);
  const exported = srv.services.accountData.exportUser(ana.id).tables;
  assert.ok(!('crossword_message_quiet' in exported) && !/held|to_hidden|reported_at/.test(JSON.stringify(exported)));
  assert.equal(srv.services.accountData.exportUser(leo.id).tables.crossword_message_quiet.length, 1);
  // Y al revés funciona: Leo puede escribirle.
  await write(leo, ana, 'mañana jugamos');

  // El profe lo ve: vuelve a llegar lo nuevo, y lo de antes no.
  const [{ id }] = (await board(profe, clase)).alerts;
  await ok(profe.client.post(`/api/groups/${clase.id}/messages/${id}/reviewed`));
  assert.deepEqual((await inbox(leo)).quiet, []);
  srv.advanceDays(1);
  const fresh = await write(ana, leo, 'Mil gracias');
  assert.deepEqual((await received(leo)).map((s) => s.id).sort(), [done.id, fresh.id].sort());
  assert.equal((await received(leo)).find((s) => s.id === done.id).gestures.from, null, 'el gesto de antes, tampoco');
});

test('una queja y las salas del Trivial: la invitación no llega, y quien invita ve lo de siempre', async (t) => {
  const { ana, leo } = await setup(t);
  await ok(report(leo, (await write(ana, leo, 'Te quiero')).id));
  ana.ws.send({ t: 'room_create', mode: 'private', config: {} });
  await ana.ws.waitFor('room');
  ana.ws.send({ t: 'invite_send', userId: leo.id });
  assert.equal((await ana.ws.waitFor('invite_sent')).userId, leo.id);
  await sleep(60);
  assert.ok(!leo.ws.messages.some((m) => /invite/.test(m.t)));
});

test('borrar el mensaje de la queja también es haberla visto; dejar de ser amigos con ella sin ver no la quita', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  await ok(report(leo, (await write(ana, leo, 'Te quiero')).id));
  await ok(leo.client.delete(`/api/friends/${ana.id}`));
  leo.ws.drain();
  const asked = await ok(ana.client.post('/api/friends/requests', { username: leo.username }));
  assert.equal(asked.status, 'pending');
  assert.deepEqual((await ok(leo.client.get('/api/friends'))).incoming ?? [], [], 'su solicitud tampoco le llega');
  srv.db.prepare('DELETE FROM friends').run();
  srv.befriend(ana, leo);
  const held = await write(ana, leo, 'Mil gracias');
  assert.deepEqual(await received(leo), []);
  const [{ id }] = (await board(profe, clase)).alerts;
  await ok(profe.client.delete(`/api/groups/${clase.id}/messages/${id}`));
  assert.deepEqual((await inbox(leo)).quiet, []);
  const next = await write(ana, leo, 'Feliz cumpleaños');
  assert.deepEqual((await received(leo)).map((s) => s.id), [next.id], `lo retenido (${held.id}) no vuelve`);
});

test('una queja sin clase en común: vale hasta que la quita quien se quejó o dejan de ser amigos', async (t) => {
  const { srv, ana } = await setup(t);
  const eva = await srv.player();
  srv.befriend(ana, eva);
  const said = await ok(report(eva, (await write(ana, eva, 'Mil gracias')).id));
  assert.deepEqual([said.toTeacher, said.friend], [false, { id: ana.id, username: ana.username }]);
  assert.match(said.message, /Desde ahora no te llegará nada de esa persona, hasta que lo cambies en «De tus amigos» o dejéis de ser amigos\. No lo sabrá\..*Si la quitas de tus amigos, tampoco te llegarán sus solicitudes en un mes\./);
  await write(ana, eva, 'Feliz cumpleaños');
  assert.deepEqual([(await inbox(eva)).received, (await inbox(eva)).quiet], [[], [{ id: ana.id, username: ana.username, byTeacher: false }]]);
  // No caduca con el mensaje, que se borra a los 60 días.
  srv.db.prepare('UPDATE crossword_messages SET created_at = ?').run(Date.now() - (MESSAGE_RULES.keepDays + 1) * 86_400_000);
  srv.services.crosswordMessages.purge();
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM crossword_messages').get().n, 0);
  assert.equal((await inbox(eva)).quiet.length, 1);
  await write(ana, eva, 'Mucha suerte');
  assert.deepEqual(await received(eva), []);
  assert.deepEqual((await ok(unquiet(eva, ana))).quiet, []);
  srv.advanceDays(1);
  await write(ana, eva, 'Mil gracias');
  assert.equal((await received(eva)).length, 1);
  // Dejar de ser amigos la acaba: si vuelven a serlo, empiezan de cero.
  const [{ id }] = await received(eva);
  await ok(report(eva, id));
  await ok(eva.client.delete(`/api/friends/${ana.id}`));
  srv.advanceDays(1);
  await ok(eva.client.post('/api/friends/requests', { username: ana.username }));
  await ok(ana.client.post(`/api/friends/requests/${eva.id}/accept`));
  await write(ana, eva, 'Mil gracias');
  assert.equal((await received(eva)).length, 1);
  srv.services.crosswordMessages.purge();
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM crossword_message_quiet').get().n, 0);
});

test('un profe que se queja la quita cuando quiere: no hay otro que la mire', async (t) => {
  const { srv, profe, ana } = await setup(t);
  srv.befriend(profe, ana);
  const said = await ok(report(profe, (await write(ana, profe, 'Mil gracias')).id));
  assert.equal(said.toTeacher, false);
  assert.equal((await inbox(profe)).quiet[0].byTeacher, false);
  await ok(unquiet(profe, ana));
});

test('el crucigrama del día que no le llegó: si lo hace por su cuenta, a quien lo mandó le sale hecho y a ella no se le nombra', async (t) => {
  const { srv, ana, leo } = await setup(t);
  await ok(report(leo, (await write(ana, leo, 'Mil gracias')).id));
  const { daily } = await ok(ana.client.get('/api/crosswords'));
  const play = daily.play ?? daily.id;
  await finishPlay(srv, ana, play);
  const send = (await ok(ana.client.post('/api/crosswords/sends', { play, to: leo.id }))).send;
  const last = await finishPlay(srv, leo, play);
  assert.ok(!JSON.stringify(last ?? {}).includes(ana.username));
  assert.deepEqual(await received(leo), []);
  assert.equal((await inbox(ana)).sent.find((s) => s.id === send.id).status, 'done');
});

test('sin clase en común, dejar de ser amigos con una queja activa no le abre otra puerta, la quite quien la quite', async (t) => {
  const { srv, ana } = await setup(t);
  for (const [i, end] of ['quien se quejó', 'quien molesta', 'bloqueo de quien molesta'].entries()) {
    const eva = await srv.player();
    srv.befriend(ana, eva);
    srv.advanceDays(1);
    await ok(report(eva, (await write(ana, eva, 'Mil gracias')).id));
    if (i === 0) await ok(eva.client.delete(`/api/friends/${ana.id}`));
    else if (i === 1) await ok(ana.client.delete(`/api/friends/${eva.id}`));
    else { await ok(ana.client.post(`/api/friends/${eva.id}/block`)); await ok(ana.client.delete(`/api/friends/${eva.id}/block`)); }
    eva.ws.drain();
    assert.equal((await ok(ana.client.post('/api/friends/requests', { username: eva.username }))).status, 'pending', `${end}: a ella le sale como siempre`);
    await sleep(30);
    assert.deepEqual([(await ok(eva.client.get('/api/friends'))).incoming, eva.ws.messages.filter((m) => m.reason === 'request')], [[], []], `${end}: no le llega`);
    // Si es Eva quien quiere volver, vuelven a serlo y empiezan de cero.
    assert.equal((await ok(eva.client.post('/api/friends/requests', { username: ana.username }))).status, 'accepted');
    srv.advanceDays(1);
    const fresh = await write(ana, eva, 'Mucha suerte');
    assert.ok((await received(eva)).some((s) => s.id === fresh.id));
  }
  // Sin queja, dejar de ser amigos no silencia a nadie.
  const nil = await srv.player();
  srv.befriend(ana, nil);
  await ok(nil.client.delete(`/api/friends/${ana.id}`));
  await ok(ana.client.post('/api/friends/requests', { username: nil.username }));
  assert.equal((await ok(nil.client.get('/api/friends'))).incoming.length, 1);
});

test('una queja que no tenía profe pasa al de la clase que comparten después, en cuanto esa persona vuelve a escribir', async (t) => {
  const { srv, profe, clase, ana } = await setup(t);
  const eva = await srv.player();
  srv.befriend(ana, eva);
  await ok(report(eva, (await write(ana, eva, 'Mil gracias')).id));
  await join(eva, clase);
  assert.equal((await inbox(eva)).quiet[0].byTeacher, false);
  profe.ws.drain();
  await write(ana, eva, 'eres muy valiente');
  assert.deepEqual(await received(eva), []);
  assert.equal((await profe.ws.waitFor('cw_message_alert')).kind, 'report');
  const { alerts } = await board(profe, clase);
  assert.deepEqual(alerts.map((a) => [a.text, a.from, a.reported]), [['MIL GRACIAS', ana.id, true]]);
  assert.equal((await inbox(eva)).quiet[0].byTeacher, true);
  await write(ana, eva, 'eres genial');
  assert.equal((await board(profe, clase)).alerts.length, 1, 'una vez basta');
  await ok(profe.client.post(`/api/groups/${clase.id}/messages/${alerts[0].id}/reviewed`));
  srv.advanceDays(1);
  const next = await write(ana, eva, 'mañana jugamos');
  assert.deepEqual((await received(eva)).map((s) => s.id), [next.id]);
});

test('una queja también calla los gestos en una sala y el aviso de que ha terminado lo que le mandó; y quien molesta no lo nota', async (t) => {
  const { srv, ana, leo } = await setup(t);
  const eva = await srv.player();
  const mine = await write(leo, ana, 'Feliz cumpleaños');
  await ok(report(leo, (await write(ana, leo, 'Te quiero')).id));
  const news = (await ok(leo.client.get('/api/me'))).notices.crosswords.sends;
  leo.ws.drain();
  await solve(srv, ana, mine);
  await sleep(40);
  assert.ok(!leo.ws.messages.some((m) => m.t === 'cw_send_done'));
  assert.equal((await ok(leo.client.get('/api/me'))).notices.crosswords.sends, news, 'ni sale como novedad');
  assert.equal((await inbox(leo)).sent.find((s) => s.id === mine.id).status, 'done', 'en su lista sí está el resultado');

  // Han coincidido en una sala («Buscar rival», o la de otra persona).
  await openRoom(eva, [ana, leo], { mode: 'race' });
  for (const who of [ana, leo, eva]) who.ws.drain();
  assert.equal((await ask(ana.ws, 'cw_emote', { i: 0 })).t, 'cw_emote', 'a ella le sale como siempre');
  assert.equal((await eva.ws.waitFor('cw_emote')).i, 0);
  await ask(leo.ws, 'cw_emote', { i: 1 });
  assert.equal((await ana.ws.waitFor('cw_emote', { where: (m) => m.i === 1 })).i, 1, 'al revés, sí');
  assert.deepEqual(leo.ws.messages.filter((m) => m.t === 'cw_emote').map((m) => m.i), [1]);
  for (const who of [ana, leo, eva]) await ask(who.ws, 'cw_room_leave');

  eva.ws.send({ t: 'room_create', mode: 'private', config: {} });
  const { code } = (await eva.ws.waitFor('room')).room;
  for (const who of [ana, leo]) { who.ws.send({ t: 'room_join', code }); await who.ws.waitFor('room', { where: (m) => m.room.code === code }); }
  for (const who of [ana, leo, eva]) who.ws.drain();
  ana.ws.send({ t: 'emote', i: 2 });
  for (const who of [ana, eva]) assert.equal((await who.ws.waitFor('emote')).i, 2);
  leo.ws.send({ t: 'emote', i: 3 });
  await ana.ws.waitFor('emote', { where: (m) => m.i === 3 });
  await sleep(30);
  assert.deepEqual(leo.ws.messages.filter((m) => m.t === 'emote').map((m) => m.i), [3]);
});

// ───────────────────────── cariño ─────────────────────────

test('cariño: se ofrece y se acepta solo entre compañeros, sin visto bueno y con los mensajes escritos apagados', async (t) => {
  const { srv, clase, ana, leo } = await setup(t, { on: false });
  const eva = await srv.player();
  srv.befriend(ana, eva);
  const seen = await options(ana), carino = seen.groups.find((g) => g.id === 'carino').messages;
  assert.deepEqual([...seen.classOnly].sort(), ['Siempre contigo', ...carino].sort());
  assert.deepEqual(seen.friends.map((f) => [f.friend.id, f.classmate]).sort(), [[leo.id, true], [eva.id, false]].sort());
  await write(ana, leo, 'Te quiero');
  for (const text of [...carino, 'Siempre contigo', 'te quiero!!', 'SIEMPRE  CONTIGO']) {
    assert.match((await refuses(tryPreview(ana, eva, text), 409, 'conflict', 'class_only')).message, /solo para gente de tu clase/);
  }
  await write(ana, eva, 'Mil gracias');
  // A quien no tiene a nadie de su clase entre sus amigos no se le enseñan.
  const hers = await options(eva);
  assert.deepEqual([hers.classOnly, hers.groups.some((g) => g.id === 'carino'), JSON.stringify(hers.groups).includes('Siempre contigo')], [[], false, false]);

  // Dejan de ser compañeros: lo que no ha abierto se retira, y el que vale para cualquier amigo se queda.
  const plain = await write(ana, leo, 'Feliz cumpleaños');
  await leave(leo, clase);
  assert.deepEqual((await received(leo)).map((s) => s.id), [plain.id]);
  await refuses(tryPreview(ana, leo, 'Te quiero'), 409, 'conflict', 'class_only');
});

test('cariño: un profe no es compañero de nadie, y uno ya resuelto no se retira', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  srv.befriend(profe, ana);
  await refuses(tryPreview(ana, profe, 'Te quiero'), 409, 'conflict', 'class_only');
  await refuses(tryPreview(profe, ana, 'Te quiero'), 409, 'conflict', 'class_only');
  const solved = await write(ana, leo, 'Te quiero');
  await solve(srv, leo, solved);
  const draft = await preview(ana, leo, 'Siempre contigo');
  await leave(leo, clase);
  assert.deepEqual((await received(leo)).map((s) => s.id), [solved.id]);
  await refuses(trySend(ana, draft.token), 409, 'conflict', 'class_only');
});

// ───────────────────────── datos ─────────────────────────

test('al arrancar se retira lo que dejó de valer mientras corría otra versión, y las cuentas borradas no dejan quejas', async (t) => {
  const server = persistentServer(t, { crosswords: true });
  let srv = await server.boot();
  const befriend = (a, b) => srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', 1, 1)").run(Math.min(a.id, b.id), Math.max(a.id, b.id), a.id);
  const profe = await newTeacher(srv), clase = await newGroup(profe), ana = await srv.registerUser(), leo = await srv.registerUser();
  for (const who of [ana, leo]) await ok(who.client.post('/api/groups/join', { code: clase.code }));
  befriend(ana, leo);
  await write(ana, leo, 'Te quiero');
  const plain = await write(ana, leo, 'Mil gracias');
  // Lo que hace la versión publicada cuando alguien se sale y vuelve a entrar: no conoce la columna del visto bueno.
  srv.db.prepare('UPDATE class_group_members SET message_ok_at = 1').run();
  srv.db.prepare('DELETE FROM class_group_members WHERE user_id = ?').run(ana.id);
  srv = await server.boot();
  leo.client = await srv.login(leo.username, leo.password);
  assert.deepEqual((await received(leo)).map((s) => s.id), [plain.id]);
  srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 1, '2026-01-01')").run(clase.id, ana.id);
  assert.deepEqual(srv.db.prepare('SELECT user_id AS id, message_ok_at AS ok FROM class_group_members ORDER BY ok').all(), [{ id: ana.id, ok: null }, { id: leo.id, ok: 1 }]);
  await ok(report(leo, plain.id));
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM crossword_message_quiet').get().n, 1);
  srv.services.accountData.deleteUser(ana.id);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM crossword_message_quiet').get().n, 0);
});
