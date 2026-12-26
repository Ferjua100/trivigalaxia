// Mensajes secretos (docs/CRUCIGRAMAS.md §12): quién puede escribir a quién, la vista previa y su ficha, lo que NO viaja a quien lo recibe,
// los topes y los premios. La parte del profe y las quejas, en crucigramas-mensajes-profe.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGE_RULES } from '../../server/services/crosswordMessages.js';
import { finishPlay } from '../cruci-kit.js';
import { newTeacher } from '../clases-kit.js';
import { API, board, friendIn, inbox, join, options, preview, refuses, setup, solve, talk, tryPreview, trySend, turn, write, ok } from '../mensajes-kit.js';

const count = (srv, table, where = '1') => srv.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;

test('de principio a fin: montar, enviar, resolver y descubrirlo', async (t) => {
  const { srv, ana, leo } = await setup(t);
  const start = await options(ana);
  assert.deepEqual([start.allowed, start.canSend, start.stopped, start.leftToday, start.pausedUntil], [true, true, false, 10, null]);
  assert.deepEqual(start.limits, { letters: 24, words: 6, wordLetters: 14, minLetters: 2 });
  assert.equal(start.note, 'Tu profe puede leer los mensajes.');
  assert.deepEqual(start.friends.map((f) => [f.friend.id, f.own, f.why, f.leftToday]), [[leo.id, true, null, 3]]);
  assert.ok(start.groups.length > 3 && start.groups.every((g) => g.id && g.name && g.messages.length));
  assert.ok(start.maps.length && !start.maps.includes('pirata'), 'solo los mapas abiertos');

  const seen = await preview(ana, leo, 'Eres muy  valiente!');
  assert.deepEqual([seen.text, seen.own, seen.map, seen.to.id, seen.board.done], ['ERES MUY VALIENTE', true, start.maps[0], leo.id, true]);
  assert.deepEqual(seen.board.secret.letters.map((l) => l.l ?? l).join('').replace(/[^A-ZÑ]/g, ''), 'ERESMUYVALIENTE');
  assert.ok(seen.board.rows.every((row) => row.clue && row.cells));
  assert.deepEqual(seen.board.sheets.map((s) => [s.from, s.to]).flat().at(-1), 15);
  assert.ok(seen.board.sheets.every((s) => s.to - s.from <= 10));

  leo.ws.drain();
  const { send, leftToday } = await ok(trySend(ana, seen.token));
  assert.equal(leftToday, 9);
  assert.deepEqual([send.kind, send.mine, send.status, send.message, send.results, send.n, send.day], ['message', true, 'pending', { text: 'ERES MUY VALIENTE' }, { from: null, to: null }, null, null]);
  // lo enviado es EXACTAMENTE lo que ha visto
  assert.deepEqual(srv.services.crosswordContent.get(send.puzzle).rows.map((r) => r.key.length), seen.board.rows.map((r) => r.cells.length ?? r.cells));
  const notice = await leo.ws.waitFor('cw_send_new');
  assert.deepEqual(Object.keys(notice).sort(), ['from', 'id', 'kind', 't']);
  assert.equal(notice.kind, 'message');

  const last = await solve(srv, leo, send);
  assert.deepEqual(last.message, { text: 'ERES MUY VALIENTE', canReply: true, canReport: true });
  assert.equal(last.finished.sent[0].result, null);
  assert.equal((await inbox(leo)).received[0].message.text, 'ERES MUY VALIENTE');
  assert.equal((await inbox(ana)).sent[0].status, 'done');
  await ana.ws.waitFor('cw_send_done');
});

test('nada de la solución ni del mensaje llega antes de resolverlo', async (t) => {
  const { srv, ana, leo } = await setup(t);
  leo.ws.drain();
  const send = await write(ana, leo, 'eres muy valiente');
  const puzzle = srv.services.crosswordContent.get(send.puzzle);
  await leo.ws.waitFor('cw_send_new');
  const opened = await leo.client.post('/api/crosswords/plays', { play: `s-${send.id}` });
  const wrong = await leo.client.post(`/api/crosswords/plays/s-${send.id}/secret`, { word: 'eres muy cobarde ya vale' });
  const all = [
    (await leo.client.get('/api/crosswords/sends')).text, (await leo.client.get('/api/crosswords')).text, (await leo.client.get('/api/me')).text, opened.text, wrong.text,
    (await leo.client.get(`/api/crosswords/plays/s-${send.id}`)).text, JSON.stringify(leo.ws.messages), (await leo.client.get(API)).text,
  ].join('\n').toUpperCase();
  assert.equal(opened.body.message.text, null);
  assert.equal(opened.body.message.canReply, true);
  for (const word of ['VALIENTE', 'ERESMUY', ...puzzle.rows.map((r) => r.key).filter((w) => w.length > 3)]) assert.ok(!all.includes(`"${word}`), `ha salido «${word}»`);
  assert.ok(!all.includes('VALIENTE'));
  assert.ok(!all.includes(puzzle.secret.t.toUpperCase()), 'tampoco la frase del final');
  // ni entrando por el identificador del tablero, ni otra persona
  const eva = await srv.player();
  for (const [who, play] of [[leo, send.puzzle], [ana, send.puzzle], [ana, `s-${send.id}`], [eva, `s-${send.id}`], [eva, send.puzzle]]) {
    await refuses(who.client.post('/api/crosswords/plays', { play }), 404, 'not_found');
  }
  // el mensaje entero vale aunque se escriba con espacios y tildes
  const right = await ok(leo.client.post(`/api/crosswords/plays/s-${send.id}/secret`, { word: 'Eres muy valiénte' }));
  assert.equal(right.message.text, 'ERES MUY VALIENTE');
});

test('con sus palabras: solo amigos que comparten clase, nunca profes, y solo encendido', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t, { on: false });
  const amigo = await srv.player(), companero = await srv.player(), nadie = await srv.player();
  srv.befriend(ana, amigo);
  await join(companero, clase);
  const can = async (friend) => (await tryPreview(ana, friend, 'eres muy valiente')).status === 200;

  // apagado de fábrica: ni con un compañero
  await refuses(tryPreview(ana, leo, 'eres muy valiente'), 409, 'conflict', 'own_off');
  assert.deepEqual([(await friendIn(ana, leo)).own, (await friendIn(ana, leo)).why], [false, 'off']);
  assert.ok((await preview(ana, leo, 'Feliz cumpleaños')).token, 'los preparados funcionan apagado');

  await turn(profe, true);
  assert.equal(await can(leo), true);
  await refuses(tryPreview(ana, amigo, 'eres muy valiente'), 409, 'conflict', 'own_friend');       // amigo, de fuera
  await refuses(tryPreview(ana, companero, 'eres muy valiente'), 409, 'conflict', 'not_friends');  // compañero, sin ser amigo
  await refuses(tryPreview(ana, nadie, 'Feliz cumpleaños'), 409, 'conflict', 'not_friends');       // ni un preparado a quien no es amigo
  await refuses(tryPreview(ana, { id: 999_999 }, 'Feliz cumpleaños'), 409, 'conflict', 'not_friends');
  await refuses(tryPreview(ana, ana, 'Feliz cumpleaños'), 409, 'conflict', 'not_friends');
  assert.equal((await preview(ana, amigo, 'feliz CUMPLEANOS')).own, false, 'preparado, a cualquier amigo');

  // profes: ni el de la clase, ni otro que se ha metido en ella como alumno, ni escribiendo ellos
  srv.befriend(ana, profe);
  await refuses(tryPreview(ana, profe, 'eres muy valiente'), 409, 'conflict', 'own_friend');
  const otro = await srv.connect(await newTeacher(srv));
  srv.db.prepare('INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 1, ?)').run(clase.id, otro.id, '2020-01-01');
  srv.befriend(ana, otro);
  const why = await refuses(tryPreview(ana, otro, 'eres muy valiente'), 409, 'conflict', 'own_friend');
  assert.equal(why.message, 'A esta persona solo le puedes mandar mensajes preparados.');
  await refuses(tryPreview(otro, ana, 'eres muy valiente'), 409, 'conflict', 'own_friend');
  assert.equal((await friendIn(ana, otro)).why, 'friend');
  // la clase de quien ya no es profe no cuenta
  srv.services.users.setTeacher(profe.id, false);
  assert.equal(await can(leo), false);
  srv.services.users.setTeacher(profe.id, true);
  assert.equal(await can(leo), true);

  // sin sesión y con el juego online apagado, nada
  assert.equal((await srv.client().post(`${API}/preview`, { to: leo.id, text: 'Feliz cumpleaños' })).status, 401);
  srv.db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(leo.id);
  srv.services.users.forget?.(leo.id);
  await refuses(tryPreview(ana, leo, 'Feliz cumpleaños'), 409, 'conflict', 'friend_unavailable');
  assert.equal(await friendIn(ana, leo), null);
  await refuses(tryPreview(leo, ana, 'Feliz cumpleaños'), 403, 'online_off');
  assert.deepEqual([(await options(leo)).allowed, (await options(leo)).friends], [false, []]);
});

test('todo se vuelve a mirar al enviar: clase, amistad, interruptor, permisos y cuenta de profe', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const { token } = await preview(ana, leo, 'eres muy valiente');
  const nothing = () => assert.equal(count(srv, 'crossword_sends'), 0);

  await turn(profe, false);
  await refuses(trySend(ana, token), 409, 'conflict', 'own_off');
  await turn(profe, true);

  await ok(leo.client.delete(`/api/groups/mine/${clase.id}`));
  await refuses(trySend(ana, token), 409, 'conflict', 'own_friend');
  await join(leo, clase);

  srv.services.users.setTeacher(leo.id, true);
  await refuses(trySend(ana, token), 409, 'conflict', 'own_friend');
  srv.services.users.setTeacher(leo.id, false);

  srv.db.prepare('DELETE FROM friends').run();
  await refuses(trySend(ana, token), 409, 'conflict', 'not_friends');
  srv.befriend(ana, leo);

  await ok(profe.client.patch('/api/teacher/control', { modes: { crosswords: false } }));
  await refuses(trySend(ana, token), 403, 'locked', 'mode_off');
  await ok(profe.client.patch('/api/teacher/control', { modes: { crosswords: true } }));

  await ok(profe.client.put(`/api/groups/${clase.id}/members/${ana.id}/messages`, { stopped: true }));
  await refuses(trySend(ana, token), 403, 'locked', 'messages_stopped');
  await ok(profe.client.put(`/api/groups/${clase.id}/members/${ana.id}/messages`, { stopped: false }));
  nothing();
  assert.equal((await ok(trySend(ana, token))).leftToday, 9, 'cuando todo vuelve a estar en orden, sale');

  // uno preparado no depende ni de la clase ni del interruptor
  const ready = await preview(ana, leo, 'Feliz cumpleaños');
  await turn(profe, false);
  await ok(leo.client.delete(`/api/groups/mine/${clase.id}`));
  await ok(trySend(ana, ready.token));
});

test('la ficha: una por jugador, de un solo uso, caduca, y el cliente no elige el tablero', async (t) => {
  const { srv, ana, leo } = await setup(t);
  const eva = await srv.player();
  srv.befriend(eva, leo);
  const first = await preview(ana, leo, 'eres muy valiente'), second = await preview(ana, leo, 'eres muy valiente');
  assert.notEqual(first.token, second.token);
  assert.notDeepEqual(first.board.rows.map((r) => r.clue), second.board.rows.map((r) => r.clue), 'cambiar palabras las cambia');
  await refuses(trySend(ana, first.token), 409, 'conflict', 'preview_gone');         // hay otra más nueva
  await refuses(trySend(eva, second.token), 409, 'conflict', 'preview_gone');        // la de otra persona
  await refuses(trySend(ana, 'inventada-del-todo'), 409, 'conflict', 'preview_gone');
  const maps = (await options(ana)).maps;
  await refuses(trySend(ana, second.token, { map: 'pirata' }), 403, 'locked', 'map');
  await refuses(tryPreview(ana, leo, 'Hola guapa', { map: 'pirata' }), 403, 'locked', 'map');
  assert.equal(count(srv, 'crossword_messages'), 0, 'montar no guarda nada');

  // lo que mande de más no cuenta; el fondo sí, sin tocar las palabras
  const sent = await ok(trySend(ana, second.token, { map: maps.at(-1), text: 'otra cosa', board: { rows: [] }, to: eva.id }));
  assert.deepEqual([sent.send.message.text, sent.send.map, sent.send.friend.id], ['ERES MUY VALIENTE', maps.at(-1), leo.id]);
  const again = await ok(trySend(ana, second.token));
  assert.deepEqual([again.send.id, again.leftToday], [sent.send.id, 9], 'repetir la petición no envía dos');
  assert.equal(count(srv, 'crossword_sends'), 1);
  assert.equal((await ok(leo.client.post('/api/crosswords/plays', { play: `s-${sent.send.id}` }))).map ?? sent.send.map, maps.at(-1));

  const late = await preview(ana, leo, 'Feliz cumpleaños');
  srv.advanceTime(MESSAGE_RULES.draftMs);
  await refuses(trySend(ana, late.token), 409, 'conflict', 'preview_gone');
});

test('el filtro: lo que no cabe se dice, lo que hace daño se para y queda para el profe, y a los cinco, pausa', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  for (const [text, reason] of [['', 'empty'], ['a', 'short'], ['yo te voy a dar un oso', 'words'], ['hola 123 amigo', 'characters'], ['me gustan mucho las matematicas', 'long']]) {
    const error = await refuses(tryPreview(ana, leo, text), 400, 'message_format', reason);
    assert.ok(error.message.length > 5);
  }
  assert.equal(count(srv, 'crossword_messages'), 0, 'lo que no cabe no se guarda');

  for (let i = 1; i <= 5; i += 1) {
    const error = await refuses(tryPreview(ana, leo, 'eres un inutil'), 400, 'message_stopped');
    assert.ok(!/inutil/i.test(JSON.stringify(error)), 'no se dice qué ha saltado');
    assert.equal(error.details.pausedUntil !== null, i === 5);
  }
  const paused = await refuses(tryPreview(ana, leo, 'eres muy valiente'), 429, 'rate_limited', 'paused');
  assert.match(paused.message, /dentro de 15 minutos/);
  assert.equal((await friendIn(ana, leo)).why, 'paused');
  assert.ok((await options(ana)).pausedUntil);
  await write(ana, leo, 'Feliz cumpleaños');       // los preparados, sí
  srv.advanceTime(MESSAGE_RULES.pauseMs);
  await write(ana, leo, 'eres muy valiente');
  const { messages } = await talk(profe, clase, ana, leo);
  assert.deepEqual(messages.map((m) => m.status), [...Array(5).fill('stopped'), 'sent', 'sent']);
  assert.deepEqual([messages[0].text, messages[0].kind, messages[0].label], ['eres un inutil', 'hurtful', 'Puede hacer daño']);
  assert.equal((await inbox(leo)).received.length, 2, 'a quien iban no le llega nada de lo parado');

  // cuatro parados repartidos en más de una hora no son una pausa
  for (let i = 0; i < 6; i += 1) { await refuses(tryPreview(ana, leo, 'eres un inutil'), 400, 'message_stopped'); srv.advanceTime(16 * 60_000); }
  assert.equal((await options(ana)).pausedUntil, null);
});

test('un insulto repartido en varios mensajes: se miran los tres últimos a esa persona, también al enviar', async (t) => {
  const { srv, ana, leo } = await setup(t);
  const parts = ['eres un', 'poco', 'tonto'];
  const results = [];
  for (const text of parts) {
    const res = await tryPreview(ana, leo, text);
    results.push(res.body?.error?.code ?? 'ok');
    if (res.status === 200) await ok(trySend(ana, res.body.token));
  }
  assert.ok(results.includes('message_stopped'), results.join());
  // montado antes de que saliera la primera parte: al enviarlo se vuelve a pasar el filtro, con lo que ya ha recibido
  const eva = await srv.player();
  srv.befriend(ana, eva);
  srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day, message_ok_at) SELECT id, ?, 1, '2020-01-01', 1 FROM class_groups").run(eva.id);
  const held = await preview(ana, eva, 'cuatro ocho');
  srv.db.prepare("INSERT INTO crossword_messages (from_user, to_user, status, own, text, created_at) VALUES (?, ?, 'sent', 1, 'SEIS UNO DOS', 1)").run(ana.id, eva.id);
  await refuses(trySend(ana, held.token), 400, 'message_stopped');
  // los preparados de en medio no hacen olvidar lo escrito
  const luis = await srv.player();
  srv.befriend(ana, luis);
  srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day, message_ok_at) SELECT id, ?, 1, '2020-01-01', 1 FROM class_groups").run(luis.id);
  const add = srv.db.prepare("INSERT INTO crossword_messages (from_user, to_user, status, own, text, created_at) VALUES (?, ?, 'sent', ?, ?, 1)");
  for (const [own, text] of [[1, 'ERES UNA'], [0, 'TE QUIERO'], [0, 'TE QUIERO'], [0, 'TE QUIERO']]) add.run(ana.id, luis.id, own, text);
  await refuses(tryPreview(ana, luis, 'vaca'), 400, 'message_stopped');
});

test('pedir ayuda: no se envía, no cuenta para la pausa y lo ve su profe, aunque esté apagado', async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t, { on: false });
  const error = await refuses(tryPreview(ana, leo, 'me pegan en casa'), 400, 'message_help');
  assert.equal(error.details.toTeacher, true);
  assert.match(error.message, /Llama al 112\. .*Tu profe lo leerá, pero puede tardar\. No esperes: /);
  const alert = await profe.ws.waitFor('cw_message_alert');
  assert.deepEqual(alert, { t: 'cw_message_alert', groupId: clase.id, kind: 'help', urgent: true });
  for (let i = 0; i < 6; i += 1) await refuses(tryPreview(ana, leo, 'no quiero vivir'), 400, 'message_help');
  for (const text of ['mi padre me pega todos los dias', 'me pegan en casa y tengo miedo']) await refuses(tryPreview(ana, leo, text), 400, 'message_help');      // aunque no quepa
  assert.equal((await options(ana)).pausedUntil, null);
  assert.equal(count(srv, 'crossword_sends'), 0);
  await refuses(tryPreview(ana, ana, 'me pegan en casa'), 400, 'message_help');       // ni con un destinatario imposible se rompe
  await refuses(tryPreview(ana, { id: 999_999 }, 'me pegan en casa'), 400, 'message_help');
  // escrito a una amiga de fuera de la clase: también lo ve su profe, que no sabe a quién se lo escribía
  const eva = await srv.player();
  srv.befriend(ana, eva);
  assert.equal((await refuses(tryPreview(ana, eva, 'estoy muy triste'), 400, 'message_help')).details.toTeacher, true);
  const { alerts, people, pairs } = await board(profe, clase);
  const outside = alerts.find((alert) => alert.text === 'estoy muy triste');
  assert.deepEqual([outside.from, outside.to, outside.urgent], [ana.id, null, false]);
  assert.ok(!people.some((p) => p.userId === eva.id) && pairs.every((pair) => ![pair.a, pair.b].includes(eva.id)), 'la amiga de fuera no sale por ningún lado');
  await refuses(profe.client.get(`/api/groups/${clase.id}/messages/${ana.id}/${eva.id}`), 404, 'not_found');
  // solo se promete si es verdad: sin ninguna clase, o cuando hoy ya se han guardado demasiadas
  const alone = await refuses(tryPreview(eva, ana, 'me pegan en casa'), 400, 'message_help');
  assert.equal(alone.details.toTeacher, false);
  assert.doesNotMatch(alone.message, /profe/);
  for (let i = count(srv, 'crossword_messages'); i < MESSAGE_RULES.helpPerDay; i += 1) await refuses(tryPreview(ana, leo, 'no quiero vivir'), 400, 'message_help');
  assert.equal((await refuses(tryPreview(ana, leo, 'no quiero vivir'), 400, 'message_help')).details.toTeacher, false);
  assert.equal(count(srv, 'crossword_messages'), MESSAGE_RULES.helpPerDay);
});

test('pedir ayuda entre dos mensajes: al profe le llega entera', async (t) => {
  const { profe, clase, ana, leo } = await setup(t);
  await write(ana, leo, 'mi padre me');
  const error = await refuses(tryPreview(ana, leo, 'pega'), 400, 'message_help');
  assert.equal(error.details.toTeacher, true);
  assert.equal((await profe.ws.waitFor('cw_message_alert')).urgent, true);
  const { alerts } = await board(profe, clase);
  assert.deepEqual(alerts.map((alert) => [alert.text, alert.urgent]), [['MI PADRE ME / pega', true]]);
});

test('topes: los mismos que los crucigramas enviados, y juntos', async (t) => {
  const { srv, ana, leo } = await setup(t);
  await finishPlay(srv, ana, 'barrio-01');
  await ok(ana.client.post('/api/crosswords/sends', { play: 'barrio-01', to: leo.id }));
  await write(ana, leo, 'eres muy valiente');
  await write(ana, leo, 'Feliz cumpleaños');
  await refuses(tryPreview(ana, leo, 'eres genial'), 429, 'rate_limited', 'sends_friend');
  await refuses(ana.client.post('/api/crosswords/sends', { play: 'barrio-01', to: leo.id }), 409, 'conflict', 'already_sent');
  assert.equal((await friendIn(ana, leo)).leftToday, 0);
  const friends = [];
  for (let i = 0; i < 3; i += 1) { const who = await srv.player(); srv.befriend(ana, who); friends.push(who); }
  for (const who of [friends[0], friends[0], friends[0], friends[1], friends[1], friends[1], friends[2]]) await write(ana, who, 'Feliz cumpleaños');
  await refuses(tryPreview(ana, friends[2], 'Feliz cumpleaños'), 429, 'rate_limited', 'sends_day');
  assert.deepEqual([(await options(ana)).leftToday, (await options(ana)).canSend], [0, false]);
});

test('premios: los de un envío, con su tope; no se fabrican entre dos cuentas, ni se reenvían', async (t) => {
  const { srv, ana, leo } = await setup(t);
  const eva = await srv.player();
  srv.befriend(eva, leo);
  srv.befriend(ana, eva);
  const paid = [];
  for (const [from, text] of [[ana, 'eres muy valiente'], [ana, 'Feliz cumpleaños'], [ana, 'eres genial'], [eva, 'Feliz cumpleaños'], [eva, 'Mil gracias']]) {
    const { finished } = await solve(srv, leo, await write(from, leo, text));
    paid.push(finished.parts.sent);
  }
  assert.deepEqual(paid.map((n) => n > 0), [true, true, true, false, false], JSON.stringify(paid));
  assert.equal(srv.services.activity.getCounters(ana.id)['cw:sent_done'], 3);
  assert.equal(srv.services.activity.getCounters(eva.id)['cw:sent_done'] ?? 0, 0, 'fuera del tope no cuenta para sus logros');
  const send = (await inbox(leo)).received[0];
  await refuses(leo.client.post('/api/crosswords/sends', { play: `s-${send.id}`, to: ana.id }), 409, 'conflict', 'not_forwardable');
});

test('uno muy corto no cuenta para logros, misiones ni barra', async (t) => {
  const { srv, ana, leo } = await setup(t);
  await solve(srv, leo, await write(ana, leo, 'ay'));
  assert.equal(srv.services.activity.getCounters(ana.id)['cw:sent_done'] ?? 0, 0);
  assert.deepEqual(srv.services.activity.getCounters(leo.id)['cw:done'] ?? 0, 0);
});

test('un mensaje de dos cifras (el 10, el 42) se juega igual que los demás', async (t) => {
  const { srv, ana, leo } = await setup(t);
  srv.db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('crossword_messages', 41)").run();
  const send = await write(ana, leo, 'claro que sí');
  assert.equal(send.puzzle, 'm-42');
  assert.equal((await inbox(leo)).received.length, 1, 'está en su bandeja');
  await solve(srv, leo, send);
  assert.equal((await inbox(leo)).received[0].message.text, 'CLARO QUE SÍ');
});
