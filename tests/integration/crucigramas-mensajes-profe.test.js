// Mensajes secretos (docs/CRUCIGRAMAS.md §12.4 y §12.6): las quejas, lo que ve y puede hacer el profe, y el borrado de lo antiguo.
// Escribir y enviar, en crucigramas-mensajes.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGE_RULES } from '../../server/services/crosswordMessages.js';
import { openMessage } from '../../server/lib/messagePuzzle.js';
import { newGroup, newTeacher } from '../clases-kit.js';
import { persistentServer } from '../niveles-kit.js';
import { board, friendIn, inbox, join, ok, options, preview, refuses, report, setup, solve, talk, tryPreview, trySend, write } from '../mensajes-kit.js';

const count = (srv, table, where = '1') => srv.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;
/** Avisos sin ver, en total; `help`: cuántos son peticiones de ayuda. */
const alertsOf = async (who) => (await ok(who.client.get('/api/me'))).notices.messageAlerts;
const notices = async (who) => (await alertsOf(who)).n;
const url = (clase, ...rest) => `/api/groups/${clase.id}/${rest.join('/')}`;

test('«Esto no me ha gustado»: se quita, lo siguiente ya no le llega, quien lo mandó no lo nota, y lo ve el profe', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const send = await write(ana, leo, 'eres muy valiente');
  await solve(srv, leo, send);
  const ready = await preview(ana, leo, 'mañana jugamos');      // uno ya montado, sin enviar
  const before = await inbox(ana), choices = await options(ana);
  ana.ws.drain();
  profe.ws.drain();

  await refuses(report(ana, send.id), 404, 'not_found');        // solo quien lo ha recibido
  const eva = await srv.player();
  await refuses(report(eva, send.id), 404, 'not_found');
  const said = await ok(report(leo, send.id));
  assert.deepEqual([said.reported, said.toTeacher], [true, true]);
  assert.match(said.message, /se lo hemos dicho a tu profe\. A quien lo mandó no le diremos nada\. Hasta que tu profe lo mire, no te llegará nada más de esa persona\. Si la quitas de tus amigos, tampoco te llegarán sus solicitudes en un mes\./);
  assert.deepEqual(said.friend, { id: ana.id, username: ana.username });
  assert.deepEqual(await profe.ws.waitFor('cw_message_alert'), { t: 'cw_message_alert', groupId: clase.id, kind: 'report', urgent: false });
  assert.deepEqual(await ok(report(leo, send.id)), said, 'repetirlo no hace nada');

  // quien lo recibió ya no lo ve, ni lo puede abrir
  assert.deepEqual((await inbox(leo)).received, []);
  await refuses(leo.client.get(`/api/crosswords/plays/s-${send.id}`), 404, 'not_found');
  await refuses(leo.client.post(`/api/crosswords/sends/${send.id}/gesture`, { i: 0 }), 404, 'not_found');
  assert.equal(count(srv, 'crossword_plays', `play = 's-${send.id}'`), 0);

  // quien lo mandó ve lo mismo que antes, sin avisos; y su gesto no le llega
  assert.deepEqual((await inbox(ana)).sent, before.sent);
  await ok(ana.client.post(`/api/crosswords/sends/${send.id}/gesture`, { i: 0 }));
  assert.deepEqual([...ana.ws.messages, ...leo.ws.messages].filter((m) => /message_alert|gesture/.test(m.t)), []);

  // para quien lo mandó, todo sigue igual: puede escribirle, y lo que escribe sale enviado. Pero a Leo no le llega ni se entera
  assert.deepEqual(await options(ana), choices);
  const held = (await ok(trySend(ana, ready.token))).send;
  const normal = before.sent[0];
  assert.deepEqual([Object.keys(held).sort(), held.status, held.news, held.message.text], [Object.keys(normal).sort(), 'pending', false, 'MAÑANA JUGAMOS']);
  assert.equal((await inbox(ana)).sent.length, 2);
  assert.deepEqual((await inbox(leo)).received, []);
  assert.equal((await ok(leo.client.get('/api/me'))).notices.crosswords.sends, 0);
  await refuses(leo.client.post('/api/crosswords/plays', { play: `s-${held.id}` }), 404, 'not_found');
  assert.ok(!leo.ws.messages.some((m) => m.id === held.id), 'ni un aviso');
  assert.equal((await options(ana)).leftToday, choices.leftToday - 1, 'cuenta como los demás');
  const exported = JSON.stringify(srv.services.accountData.exportUser(ana.id).tables);
  assert.ok(!/held|to_hidden|reported_at|reviewed_at/.test(exported), 'ni bajándose sus datos');
  await write(ana, leo, 'Feliz cumpleaños');                     // uno preparado, tampoco le llega
  assert.deepEqual((await inbox(leo)).received, []);
  await preview(leo, ana, 'eres genial');                        // y al revés, también

  // el profe: aviso, conversación y «Ya lo he visto»
  assert.equal(await notices(profe), 1);
  assert.deepEqual((await ok(profe.client.get('/api/groups'))).messageAlerts, { [clase.id]: { n: 1, help: 0, waiting: 0 } });
  const { alerts, pairs, pending, people, on, keepDays } = await board(profe, clase);
  assert.deepEqual([on, keepDays, pending, alerts.length, people.length], [true, 60, 1, 1, 2]);
  assert.ok(people.every((p) => p.avatar && p.frame && p.level >= 1), 'cada cual, con su dibujo y su nivel');
  assert.deepEqual([alerts[0].text, alerts[0].reported, alerts[0].pending, alerts[0].solved, alerts[0].from], ['ERES MUY VALIENTE', true, true, true, ana.id]);
  assert.deepEqual([pairs[0].sent, pairs[0].reports, pairs[0].pending], [3, 1, 1]);
  assert.deepEqual((await talk(profe, clase, ana, leo)).messages.map((m) => m.held), [null, 'report', 'report'], 'el profe lee también lo que no ha llegado');
  const seen = await ok(profe.client.post(url(clase, 'messages', alerts[0].id, 'reviewed')));
  assert.deepEqual([seen.pending, seen.message.pending, seen.message.reported], [0, false, true]);
  assert.equal(await notices(profe), 0);
  assert.deepEqual((await ok(profe.client.get('/api/groups'))).messageAlerts, {});
  srv.advanceDays(1);
  const next = await write(ana, leo, 'eres genial');
  assert.deepEqual((await inbox(leo)).received.map((s) => s.id).includes(next.id), true, 'visto por el profe, vuelve a llegar');
});

test('una queja, o que el profe lo pare, se lleva también lo que esa persona ya había mandado y nadie ha abierto', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const eva = await srv.player();
  await join(eva, clase);
  srv.befriend(ana, eva);
  const first = await write(ana, leo, 'eres muy valiente'), second = await write(ana, leo, 'mañana jugamos');
  await write(ana, leo, 'Feliz cumpleaños');
  const toEva = await write(ana, eva, 'eres genial'), before = (await inbox(ana)).sent;
  await ok(report(leo, first.id));
  assert.deepEqual((await inbox(leo)).received, [], 'de lo suyo no queda nada, tampoco el preparado');
  await refuses(leo.client.post('/api/crosswords/plays', { play: `s-${second.id}` }), 404, 'not_found');
  assert.equal((await inbox(eva)).received.length, 1, 'lo de los demás sigue');
  await ok(profe.client.put(url(clase, 'members', ana.id, 'messages'), { stopped: true }));
  assert.deepEqual([(await inbox(leo)).received, (await inbox(eva)).received], [[], []]);
  await refuses(eva.client.post('/api/crosswords/plays', { play: `s-${toEva.id}` }), 404, 'not_found');
  assert.deepEqual((await inbox(ana)).sent, before, 'para quien los mandó siguen igual');
  assert.deepEqual((await talk(profe, clase, ana, leo)).messages.map((m) => [m.text, m.held]), [['ERES MUY VALIENTE', null], ['MAÑANA JUGAMOS', 'report'], ['FELIZ CUMPLEAÑOS', 'report']]);
});

test('«Ya lo he visto» de un profe no le quita el aviso a otro, y nada vuelve a llegar hasta que lo ven todos', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const otro = await srv.connect(await newTeacher(srv)), coro = await newGroup(otro), otra = await newGroup(profe);
  for (const who of [ana, leo]) { await join(who, coro); await join(who, otra); }
  await ok(report(leo, (await write(ana, leo, 'eres muy valiente')).id));
  assert.deepEqual([await notices(profe), await notices(otro)], [1, 1]);
  const [{ id }] = (await board(otro, coro)).alerts;
  await ok(otro.client.post(url(coro, 'messages', id, 'reviewed')));
  assert.deepEqual([await notices(profe), await notices(otro)], [1, 0]);
  const held = await write(ana, leo, 'mañana jugamos');
  assert.deepEqual((await inbox(leo)).received, []);
  // el mismo profe con dos clases lo mira una vez
  await ok(profe.client.post(url(clase, 'messages', id, 'reviewed')));
  assert.equal(await notices(profe), 0);
  assert.deepEqual((await board(profe, otra)).alerts, []);
  const free = await write(ana, leo, 'eres genial');
  assert.deepEqual((await inbox(leo)).received.map((s) => s.id), [free.id], `lo retenido (${held.id}) no vuelve`);
});

test('quejarse sin haberlo terminado: a quien lo mandó no se le nota, y no se ofrece seguir', async (t) => {
  const { srv, ana, leo } = await setup(t);
  const send = await write(ana, leo, 'eres muy valiente');
  await ok(leo.client.post('/api/crosswords/plays', { play: `s-${send.id}` }));
  const { rows } = srv.services.crosswordContent.get(send.puzzle);
  await ok(leo.client.post(`/api/crosswords/plays/s-${send.id}/word`, { row: 0, word: rows[0].key }));
  const home = await ok(leo.client.get('/api/crosswords'));
  assert.deepEqual([home.resume.play, home.resume.message], [`s-${send.id}`, true]);
  const before = (await inbox(ana)).sent[0];
  assert.equal(before.status, 'started');
  srv.services.control.update(srv.db.prepare('SELECT id FROM users WHERE is_teacher = 1').get().id, { modes: { crosswords: false } });
  await ok(report(leo, send.id));                                // también con los crucigramas apagados
  srv.services.control.update(srv.db.prepare('SELECT id FROM users WHERE is_teacher = 1').get().id, { modes: { crosswords: true } });
  assert.deepEqual((await inbox(ana)).sent[0], before);
  assert.equal((await ok(leo.client.get('/api/crosswords'))).resume, null);
  assert.equal((await ok(leo.client.get('/api/me'))).notices.crosswords.sends, 0);
  await refuses(leo.client.post(`/api/crosswords/plays/s-${send.id}/word`, { row: 1, word: rows[1].key }), 404, 'not_found');
});

test('una queja entre amigos sin clase en común: se quita, y no se promete que lo vea nadie', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  await ok(leo.client.delete(`/api/groups/mine/${clase.id}`));
  const send = await write(ana, leo, 'Feliz cumpleaños');
  const said = await ok(report(leo, send.id));
  assert.equal(said.toTeacher, false);
  assert.doesNotMatch(said.message, /profe/);
  assert.match(said.message, /Si la quitas de tus amigos/);
  assert.equal(await notices(profe), 0);
  assert.equal((await board(profe, clase)).pairs.length, 0, 'lo de fuera de la clase no se ve');
  assert.equal(count(srv, 'crossword_messages', 'reported_at IS NOT NULL'), 1);
  // uno de cuando no compartían clase, con queja cuando ya sí: lo ve
  const eva = await srv.player();
  srv.befriend(ana, eva);
  const other = await write(ana, eva, 'Mil gracias');
  await join(eva, clase);
  assert.equal((await ok(report(eva, other.id))).toTeacher, true);
  assert.equal((await board(profe, clase)).alerts[0].text, 'MIL GRACIAS');
});

test('cada profe, solo lo de sus clases; un alumno, nada', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  await write(ana, leo, 'eres muy valiente');
  await refuses(tryPreview(ana, leo, 'me pegan en casa'), 400, 'message_help');
  const { id } = (await talk(profe, clase, ana, leo)).messages[0];
  const otro = await srv.connect(await newTeacher(srv)), suya = await newGroup(otro);
  await join(ana, suya);                                         // Ana también está en la otra clase; Leo, no

  const paths = (where) => [['get', url(where, 'messages')], ['get', url(where, 'messages', ana.id, leo.id)], ['post', url(where, 'messages', id, 'reviewed')],
    ['delete', url(where, 'messages', id)], ['put', url(where, 'members', leo.id, 'messages'), { stopped: true }]];
  for (const [method, path, body] of paths(clase)) {
    await refuses(otro.client[method](path, body), 404, 'not_found');
    await refuses(ana.client[method](path, body), 403, 'teacher_required');
    assert.equal((await srv.client()[method](path, body)).status, 401, path);
  }
  for (const [method, path, body] of paths(suya).slice(1)) await refuses(otro.client[method](path, body), 404, 'not_found');
  const empty = await board(otro, suya);
  assert.deepEqual([empty.pairs, empty.alerts, empty.people.map((p) => p.userId)], [[], [], [ana.id]], 'la petición de ayuda es de antes de entrar en esta clase');
  assert.equal(otro.ws.messages.some((m) => m.t === 'cw_message_alert'), false);
  await refuses(tryPreview(ana, leo, 'me pegan en casa'), 400, 'message_help');
  assert.deepEqual((await board(otro, suya)).alerts.map((a) => [a.from, a.to]), [[ana.id, null]], 'ahora sí, sin decir a quién');
  srv.db.prepare('DELETE FROM crossword_messages WHERE id = (SELECT MAX(id) FROM crossword_messages)').run();
  assert.deepEqual([await notices(otro), await notices(profe), await notices(ana)], [0, 1, 0]);
  assert.deepEqual(await alertsOf(profe), { n: 1, help: 1, waiting: 0 });
  assert.equal(count(srv, 'crossword_messages'), 2, 'nadie ha borrado nada');
  // «Mis clases» del alumno sigue funcionando: las dos rutas cuelgan de /api/groups
  assert.equal((await ok(ana.client.get('/api/groups/mine'))).groups.length, 2);
});

test('salirse de la clase no borra el rastro; cuando se van los dos, deja de verse lo que ya está visto', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  await write(ana, leo, 'eres muy valiente');
  await ok(ana.client.delete(`/api/groups/mine/${clase.id}`));
  const view = await board(profe, clase);
  assert.equal(view.pairs.length, 1);
  assert.deepEqual(view.people.map((p) => [p.userId, p.inClass]).sort((a, b) => a[0] - b[0]), [[ana.id, false], [leo.id, true]]);
  await ok(leo.client.delete(`/api/groups/mine/${clase.id}`));
  assert.deepEqual((await board(profe, clase)).pairs, []);
  assert.equal((await ok(profe.client.get('/api/groups'))).messageAlerts[clase.id], undefined);
  // borrar la clase no borra los mensajes, pero ya no los ve nadie
  await ok(profe.client.delete(`/api/groups/${clase.id}`));
  assert.deepEqual([count(srv, 'crossword_messages'), count(srv, 'crossword_message_groups')], [1, 0]);
});

test('una queja o una petición de ayuda sin ver no desaparece aunque se salgan los dos', async (t) => {
  const { profe, clase, ana, leo } = await setup(t);
  await ok(report(leo, (await write(ana, leo, 'eres muy valiente')).id));
  await refuses(tryPreview(ana, leo, 'me pegan en casa'), 400, 'message_help');
  for (const who of [ana, leo]) await ok(who.client.delete(`/api/groups/mine/${clase.id}`));
  const { alerts, people } = await board(profe, clase);
  assert.deepEqual([await alertsOf(profe), alerts.length], [{ n: 2, help: 1, waiting: 0 }, 2]);
  assert.ok(people.length === 2 && people.every((p) => !p.inClass && p.username && p.joinedAt === null));
  assert.equal((await talk(profe, clase, ana, leo)).messages.length, 2);
  for (const [i, { id }] of alerts.entries()) assert.equal((await ok(profe.client.post(url(clase, 'messages', id, 'reviewed')))).pending, 1 - i);
  assert.deepEqual([await notices(profe), (await board(profe, clase)).pairs], [0, []]);
});

test('el profe borra un mensaje: desaparece para los dos, también a medias', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const send = await write(ana, leo, 'eres muy valiente');
  await solve(srv, leo, send);
  const [{ id }] = (await talk(profe, clase, ana, leo)).messages;
  assert.equal((await ok(profe.client.delete(url(clase, 'messages', id)))).deleted, true);
  assert.deepEqual([(await inbox(ana)).sent, (await inbox(leo)).received], [[], []]);
  await refuses(leo.client.get(`/api/crosswords/plays/s-${send.id}`), 404, 'not_found');
  assert.deepEqual(['crossword_messages', 'crossword_sends', 'crossword_plays'].map((table) => count(srv, table)), [0, 0, 0]);
  await refuses(profe.client.delete(url(clase, 'messages', id)), 404, 'not_found');
  assert.equal((await options(ana)).leftToday, 9, 'borrarlo no devuelve el envío');
});

test('borrar un aviso que otro profe todavía no ha visto lo quita solo de las clases de quien lo borra', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const otro = await srv.connect(await newTeacher(srv)), coro = await newGroup(otro), otra = await newGroup(profe);
  for (const who of [ana, leo]) { await join(who, coro); await join(who, otra); }
  const bad = await write(ana, leo, 'eres muy valiente');
  await ok(report(leo, bad.id));
  await refuses(tryPreview(ana, leo, 'me pegan en casa'), 400, 'message_help');
  const { alerts } = await board(profe, clase), complaint = alerts.find((m) => m.reported).id, help = alerts.find((m) => m.kind === 'help').id;
  assert.deepEqual(alerts.map((m) => m.others), [true, true], 'se le puede decir antes de borrarlo');
  for (const id of [complaint, help]) assert.deepEqual(await ok(profe.client.delete(url(clase, 'messages', id))), { deleted: true, others: true, pending: id === complaint ? 1 : 0 });
  assert.deepEqual([await notices(profe), (await board(profe, otra)).alerts, await notices(otro)], [0, [], 2]);
  await refuses(profe.client.delete(url(otra, 'messages', complaint)), 404, 'not_found');
  // La queja sigue: a Leo no le llega nada, y Ana no nota nada.
  assert.ok((await inbox(ana)).sent.some((s) => s.id === bad.id));
  await write(ana, leo, 'mañana jugamos');
  assert.deepEqual((await inbox(leo)).received, []);
  // El otro la ve, y entonces sí.
  assert.deepEqual((await board(otro, coro)).alerts.map((m) => m.others), [false, false]);
  await ok(otro.client.post(url(coro, 'messages', complaint, 'reviewed')));
  const next = await write(ana, leo, 'eres genial');
  assert.deepEqual((await inbox(leo)).received.map((s) => s.id), [next.id]);
  // Ya no queda nadie que tenga que ver la otra: se borra del todo.
  assert.deepEqual(await ok(otro.client.delete(url(coro, 'messages', help))), { deleted: true, others: false, pending: 0 });
  assert.equal(count(srv, 'crossword_messages', `id = ${help}`), 0);
  // Una cuenta que ya no es de profe no cuenta.
  srv.advanceDays(1);
  await ok(report(leo, (await write(ana, leo, 'eres un crack')).id));
  srv.services.users.setTeacher(otro.id, false);
  const [last] = (await board(profe, clase)).alerts;
  assert.equal(last.others, false);
  await ok(profe.client.delete(url(clase, 'messages', last.id)));
  assert.equal(count(srv, 'crossword_messages', `id = ${last.id}`), 0);
});

test('una petición de ayuda al final de un texto largo también llega, entera', async (t) => {
  const { profe, clase, ana, leo } = await setup(t);
  await refuses(tryPreview(ana, leo, `${'hola que tal estas hoy '.repeat(8)}mi padre me pega todos los dias`), 400, 'message_help');
  assert.match((await board(profe, clase)).alerts[0].text, /^hola que tal .* mi padre me pega todos los dias$/);
});

test('parar los mensajes de un alumno: ni con sus palabras ni preparados; los crucigramas, sí; salirse no lo quita', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const stop = (stopped, who = ana) => profe.client.put(url(clase, 'members', who.id, 'messages'), { stopped });
  assert.deepEqual(await ok(stop(true)), { userId: ana.id, stopped: true });
  assert.deepEqual([(await options(ana)).stopped, (await options(ana)).canSend], [true, false]);
  await refuses(tryPreview(ana, leo, 'Feliz cumpleaños'), 403, 'locked', 'messages_stopped');
  await refuses(tryPreview(ana, leo, 'eres genial'), 403, 'locked', 'messages_stopped');
  await refuses(tryPreview(ana, leo, 'me pegan en casa'), 400, 'message_help');     // pedir ayuda se atiende siempre
  await preview(leo, ana, 'eres genial');
  assert.equal((await board(profe, clase)).people.find((p) => p.userId === ana.id).stopped, true);
  // salirse no sirve: ni preparados, ni con sus palabras en otra clase que compartan
  const coro = await newGroup(profe);
  for (const who of [ana, leo]) await join(who, coro);
  await ok(ana.client.delete(`/api/groups/mine/${clase.id}`));
  for (const text of ['Feliz cumpleaños', 'eres genial']) await refuses(tryPreview(ana, leo, text), 403, 'locked', 'messages_stopped');
  assert.deepEqual((await board(profe, clase)).people.filter((p) => p.stopped).map((p) => [p.userId, p.inClass]), [[ana.id, false]], 'el profe la sigue viendo, para poder quitárselo');
  await ok(stop(false));
  await refuses(stop(true, await srv.player()), 404, 'not_found');       // alguien que nunca ha estado, no
  await join(ana, clase);
  await preview(ana, leo, 'eres genial');
  await refuses(profe.client.put(url(clase, 'members', ana.id, 'messages'), {}), 400, 'validation');
  assert.equal(count(srv, 'crossword_message_stops'), 0);
});

test('lo urgente va primero, luego las otras peticiones de ayuda y después las quejas; y la conversación se pide de 50 en 50', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  await refuses(tryPreview(ana, leo, 'nadie me habla'), 400, 'message_help');
  const send = await write(ana, leo, 'Feliz cumpleaños');
  await ok(report(leo, send.id));
  await refuses(tryPreview(leo, ana, 'me pegan en casa'), 400, 'message_help');
  const { alerts } = await board(profe, clase);
  assert.deepEqual(alerts.map((a) => [a.kind, a.urgent, a.reported]), [['help', true, false], ['help', false, false], [null, false, true]]);
  assert.equal(alerts[0].label, 'Puede que pida ayuda');

  const add = srv.db.prepare("INSERT INTO crossword_messages (from_user, to_user, status, own, text, created_at) VALUES (?, ?, 'sent', 1, ?, ?)");
  const link = srv.db.prepare('INSERT INTO crossword_message_groups (group_id, message_id) VALUES (?, ?)');
  for (let i = 0; i < 60; i += 1) link.run(clase.id, add.run(...(i % 2 ? [ana.id, leo.id] : [leo.id, ana.id]), `M${i}`, srv.ctx.now()).lastInsertRowid);
  const last = await talk(profe, clase, leo, ana);
  assert.deepEqual([last.messages.length, last.more, last.messages.at(-1).text], [50, true, 'M59']);
  const older = await ok(profe.client.get(`${url(clase, 'messages', ana.id, leo.id)}?before=${last.messages[0].id}`));
  assert.deepEqual([older.messages.length, older.more, older.messages.at(-1).text], [13, false, 'M9']);
});

test('a los 60 días se borra todo: lo enviado, lo parado, su envío y su jugada', async (t) => {
  const { srv, ana, leo } = await setup(t);
  await solve(srv, leo, await write(ana, leo, 'eres muy valiente'));
  await write(ana, leo, 'Feliz cumpleaños');
  await refuses(tryPreview(ana, leo, 'eres un inutil'), 400, 'message_stopped');
  srv.advanceDays(MESSAGE_RULES.keepDays - 1);
  assert.equal(srv.services.crosswordMessages.purge(), 0);
  srv.advanceDays(2);
  assert.equal(srv.services.crosswordMessages.purge(), 3);
  for (const table of ['crossword_messages', 'crossword_message_groups', 'crossword_sends', 'crossword_plays']) assert.equal(count(srv, table), 0, table);
});

test('al borrar la cuenta de cualquiera de los dos no queda ni el mensaje, ni el envío, ni la jugada del otro', async (t) => {
  for (const gone of ['ana', 'leo']) {
    const all = await setup(t);
    const { srv, ana, leo } = all;
    await solve(srv, leo, await write(ana, leo, 'eres muy valiente'));
    await write(leo, ana, 'eres genial');
    await refuses(tryPreview(ana, leo, 'eres un inutil'), 400, 'message_stopped');
    srv.services.accountData.deleteUser(all[gone].id);
    for (const table of ['crossword_messages', 'crossword_message_groups', 'crossword_sends']) assert.equal(count(srv, table), 0, `${gone}: ${table}`);
    assert.equal(count(srv, 'crossword_plays'), 0, `${gone}: la jugada llevaba el texto`);
  }
});

test('descargar los datos: lo que ha escrito, sin el tablero ni las quejas; y no lo que le han escrito', async (t) => {
  const { srv, ana, leo } = await setup(t);
  const send = await write(ana, leo, 'eres muy valiente');
  await write(leo, ana, 'eres genial');
  await ok(report(leo, send.id));
  const { tables } = srv.services.accountData.exportUser(ana.id);
  assert.deepEqual(tables.crossword_messages.map((m) => m.text), ['ERES MUY VALIENTE']);
  const text = JSON.stringify(tables);
  assert.ok(!text.includes('GENIAL') && !/reported_at|to_hidden|"board"/.test(text));
});

test('un mensaje enviado se sigue pudiendo jugar tras reiniciar y aunque cambien los bancos; la vista previa se pierde', async (t) => {
  const server = persistentServer(t, { crosswords: true });
  let srv = await server.boot();
  const ana = await srv.registerUser(), leo = await srv.registerUser();
  srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', 1, 1)").run(ana.id, leo.id, ana.id);
  const send = await write(ana, leo, 'Mil gracias'), { token } = await preview(ana, leo, 'Feliz cumpleaños');
  const puzzle = srv.services.crosswordContent.get(send.puzzle);
  const saved = JSON.parse(srv.db.prepare('SELECT board FROM crossword_messages').get().board);
  assert.deepEqual(openMessage({ entries: new Map() }, saved, { id: 'x' }).rows, puzzle.rows, 'las palabras y sus pistas van guardadas: no hacen falta los bancos');

  srv = await server.boot();
  for (const who of [ana, leo]) who.client = await srv.login(who.username, who.password);
  await refuses(trySend(ana, token), 409, 'conflict', 'preview_gone');
  assert.equal((await solve(srv, leo, send)).message.text, 'MIL GRACIAS');
});

test('hay tope de peticiones para montar, enviar y quejarse', async (t) => {
  const { ana, leo } = await setup(t, { rateLimits: true });
  const until = async (max, ask) => { let last; for (let i = 0; i <= max; i += 1) last = await ask(); return last; };
  assert.equal((await until(30, () => tryPreview(ana, leo, 'a'))).status, 429);
  assert.equal((await until(10, () => trySend(ana, 'inventada-del-todo'))).status, 429);
  assert.equal((await until(20, () => report(ana, 1))).status, 429);
});
