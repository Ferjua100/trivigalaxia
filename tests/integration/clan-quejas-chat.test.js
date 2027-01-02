// Quejas, silencios, decisiones del profe y caducidad del chat del clan (docs/CLAN.md §12, §13 y §22).
import test from 'node:test';
import assert from 'node:assert/strict';
import { HI, chatSetup, fails, got, ok, refused, say, spainMs, texts } from '../clan-chat-kit.js';

const DAY = 86_400_000;
const report = (x, who, id) => ok(who.client.post(`${x.url}/report`, { id }));
const review = (x, body) => ok(x.profe.client.post(`${x.desk}/review`, body));
const desk = (x) => ok(x.profe.client.get(`${x.desk}/messages`));
const seen = async (x, who) => texts((await ok(who.client.get(x.url))).messages);

test('una queja: quien se queja deja de ver lo de esa persona, los demás lo ven, y quien escribió no nota nada', async (t) => {
  const x = await chatSetup(t, { own: true }), { ws, clase, kids, srv } = x, [ana, leo, noa] = kids;
  const { id } = await say(ws[0], clase, 'own', 'hoy gano yo');
  await report(x, leo, id); await report(x, leo, id);
  assert.deepEqual((await ws[1].waitFor('clan_gone')).ids, [id]);
  srv.advanceTime(30_000); await say(ws[0], clase, 'own', 'otra más');
  assert.deepEqual([await seen(x, ana), await seen(x, leo), await seen(x, noa)], [['hoy gano yo', 'otra más'], [], ['hoy gano yo', 'otra más']]);
  assert.deepEqual([(await got(ws[1], 'clan_msg')).length, (await got(ws[2], 'clan_msg')).length], [1, 2]);
  assert.equal((await got(ws[0], 'clan_gone')).length, 0);
  const d = await desk(x);
  assert.deepEqual(d.attention.map((a) => [a.kind, a.id, a.message.reports]), [['report', id, 1]]);
  assert.ok(!JSON.stringify(d.attention).includes(`"${leo.username}"`), 'no se dice quién se ha quejado');
  // «Dejarlo»: lo nuevo le vuelve a llegar
  assert.equal((await review(x, { id, action: 'keep' })).attention.length, 0);
  srv.advanceTime(30_000); await say(ws[0], clase, 'own', 'y otra');
  assert.ok((await seen(x, leo)).includes('y otra'));
});

test('dos quejas lo esconden a la clase, y quien lo escribió lo sigue viendo; tras «Dejarlo», ya no se esconde', async (t) => {
  const x = await chatSetup(t, { n: 5, own: true }), { ws, clase, kids } = x, [ana, leo, noa, eva, nil] = kids;
  const { id } = await say(ws[0], clase, 'own', 'hoy gano yo');
  await report(x, leo, id);
  assert.deepEqual(await seen(x, eva), ['hoy gano yo']);
  await report(x, noa, id);
  assert.deepEqual((await ws[3].waitFor('clan_gone')).ids, [id]);
  assert.deepEqual([await seen(x, eva), await seen(x, ana), (await got(ws[0], 'clan_gone')).length], [[], ['hoy gano yo'], 0]);
  await fails(eva.client.post(`${x.url}/report`, { id }), 404, 'not_found');
  await review(x, { id, action: 'keep' });
  assert.deepEqual(await seen(x, eva), ['hoy gano yo']);
  await report(x, eva, id); await report(x, nil, id);
  assert.deepEqual(await seen(x, leo), ['hoy gano yo'], 'las nuevas le llegan al profe, pero no lo esconden');
  assert.equal((await desk(x)).attention[0].kind, 'report');
});

test('cada persona solo puede ayudar a esconder tres al día', async (t) => {
  const x = await chatSetup(t, { n: 4 }), { srv, clase, kids } = x, [ana, leo, noa] = kids;
  const add = (i) => Number(srv.db.prepare("INSERT INTO clan_messages (group_id, user_id, kind, body, created_at) VALUES (?, ?, 'own', ?, ?)").run(clase.id, ana.id, `m${i}`, srv.ctx.now()).lastInsertRowid);
  const ids = [0, 1, 2, 3].map(add);
  for (const id of ids) { srv.advanceTime(1000); await report(x, leo, id); }
  const shown = [];
  for (const id of ids) { srv.advanceTime(1000); await report(x, noa, id); shown.push(srv.db.prepare('SELECT status FROM clan_messages WHERE id = ?').pluck().get(id)); }
  assert.deepEqual(shown, ['hidden', 'hidden', 'hidden', 'sent']);
});

test('tres personas la han quitado: el profe lo sabe, y con «Ya lo he hablado» no vuelve hasta que haya una más', async (t) => {
  const x = await chatSetup(t, { n: 5 }), { srv, clase, kids } = x, ana = kids[0];
  const add = () => Number(srv.db.prepare("INSERT INTO clan_messages (group_id, user_id, kind, body, created_at) VALUES (?, ?, 'own', 'x', ?)").run(clase.id, ana.id, srv.ctx.now()).lastInsertRowid);
  const quits = async () => (await desk(x)).attention.filter((a) => a.kind === 'quits').map((a) => a.userId);
  for (const who of kids.slice(1, 3)) await report(x, who, add());
  assert.deepEqual(await quits(), []);
  await report(x, kids[3], add());
  assert.deepEqual(await quits(), [ana.id]);
  await review(x, { quits: ana.id });
  assert.deepEqual(await quits(), []);
  await report(x, kids[4], add());
  assert.deepEqual(await quits(), [ana.id]);
});

test('una queja en el chat y otra en los mensajes secretos: hasta que no se ven las dos, no le llega nada', async (t) => {
  const x = await chatSetup(t, { own: true }), { srv, clase, kids, ws } = x, [ana, leo] = kids, { complaints } = srv.services;
  const { id } = await say(ws[0], clase, 'own', 'hoy gano yo');
  const secret = srv.db.prepare("INSERT INTO crossword_messages (from_user, to_user, status, own, text, created_at, reported_at) VALUES (?, ?, 'sent', 1, 'x', 1, 3)").run(ana.id, leo.id).lastInsertRowid;
  srv.db.prepare('INSERT INTO crossword_message_groups (message_id, group_id) VALUES (?, ?)').run(secret, clase.id);
  complaints.add(ana.id, leo.id);
  await report(x, leo, id);
  const quiet = () => srv.db.prepare('SELECT COUNT(*) FROM crossword_message_quiet').pluck().get();
  await review(x, { id, action: 'erase' });
  assert.deepEqual([complaints.pending(ana.id, leo.id), quiet()], [true, 1], 'queda la de los mensajes secretos');
  srv.advanceTime(30_000); await say(ws[0], clase, 'own', 'otra más');
  assert.deepEqual([await seen(x, leo), await seen(x, kids[2])], [[], ['otra más']], 'y lo borrado, borrado para todos');
  srv.db.prepare('UPDATE crossword_message_groups SET reviewed_at = 9').run(); complaints.seen(ana.id, leo.id);
  assert.deepEqual([complaints.pending(ana.id, leo.id), quiet(), await seen(x, leo)], [false, 0, ['otra más']]);
});

test('«Quitar»: los demás dejan de verlo y quien lo escribió sabe que ha sido su profe', async (t) => {
  const x = await chatSetup(t, { own: true }), { ws, clase, kids } = x, { id } = await say(ws[0], clase, 'own', 'hoy gano yo');
  await review(x, { id, action: 'remove' });
  assert.equal((await ws[1].waitFor('clan_gone')).by, undefined); assert.equal((await ws[0].waitFor('clan_gone')).by, 'teacher');
  const [mine] = (await ok(kids[0].client.get(x.url))).messages;
  assert.deepEqual([mine.removed, mine.body], [true, null]); assert.deepEqual(await seen(x, kids[1]), []);
  await fails(x.profe.client.post(`${x.desk}/review`, { id: 99999, action: 'keep' }), 404, 'not_found');
});

test('lo que no se puede marcar: lo propio, lo del profe y los avisos del juego', async (t) => {
  const x = await chatSetup(t), { srv, ws, clase, kids, profe } = x, { id } = await say(ws[0], clase, 'phrase', HI);
  const { message } = await ok(profe.client.post(`${x.desk}/messages`, { text: 'Buenas tardes' }));
  srv.services.clanChat.system(clase.id, { id: 'level', level: 2 });
  const notice = (await ok(kids[0].client.get(x.url))).messages.at(-1);
  assert.deepEqual([notice.kind, notice.by, notice.mine], ['system', null, false]);
  for (const bad of [id, message.id, notice.id]) await fails(kids[0].client.post(`${x.url}/report`, { id: bad }), 400, 'validation');
});

test('silencio por una hora, hasta mañana a las 8:00 y siempre; y quitar solo el texto', async (t) => {
  const x = await chatSetup(t, { own: true }), { srv, ws, clase, kids, profe } = x, set = (body) => ok(profe.client.patch(`${x.desk}/students/${kids[0].id}`, body));
  ws[0].drain(); ws[1].drain();
  assert.equal((await set({ mute: 'hour' })).student.mutedUntil, srv.ctx.now() + 3_600_000);
  assert.equal((await ws[0].waitFor('clan_state')).me.muted, true);
  assert.equal((await refused(ws[0], clase, 'phrase', HI)).code, 'clan_muted');
  assert.equal((await got(ws[1], 'clan_state')).length, 1, 'a los demás no se les dice');
  srv.advanceTime(3_600_000); assert.ok((await say(ws[0], clase, 'phrase', HI)).id);
  assert.equal((await set({ mute: 'tomorrow' })).student.mutedUntil, spainMs('2027-01-12 08:00'));
  assert.deepEqual(Object.values((await set({ mute: 'always' })).student).includes(true), true);
  srv.setNow(spainMs('2027-01-25 18:00')); assert.equal((await refused(ws[0], clase, 'phrase', HI)).code, 'clan_muted');
  assert.equal((await set({ mute: null, own: false })).student.muted, false);
  assert.equal((await refused(ws[0], clase, 'own', 'hola a todos')).code, 'clan_phrases_only');
  assert.ok((await say(ws[0], clase, 'phrase', HI)).id);
  const { students } = await ok(profe.client.get(`${x.desk}/students`));
  assert.deepEqual([students.length, students.filter((s) => !s.own).map((s) => s.userId)], [3, [kids[0].id]]);
  await fails(profe.client.patch(`${x.desk}/students/999999`, { own: false }), 404, 'not_found');
});

test('caduca: a los 30 días lo normal, a los 60 lo marcado, a los 180 lo que espera; y 5.000 por clase sin tocar lo pendiente', async (t) => {
  const x = await chatSetup(t), { srv, clase, kids } = x, { clanChat } = srv.services;
  const add = srv.db.prepare('INSERT INTO clan_messages (group_id, user_id, kind, body, status, reason, look, reviewed_at, created_at) VALUES (?, ?, \'own\', ?, ?, ?, ?, ?, ?)');
  const put = (name, days, { status = 'sent', reason = null, look = 0, reviewed = null } = {}) => Number(add.run(clase.id, kids[0].id, name, status, reason, look, reviewed, srv.ctx.now() - days * DAY).lastInsertRowid);
  put('a29', 29); put('a31', 31); put('mirar59', 59, { look: 1 }); put('mirar61', 61, { look: 1 }); put('parado59', 59, { status: 'stopped', reason: 'rude' }); put('parado61', 61, { status: 'stopped', reason: 'rude' });
  put('ayuda179', 179, { status: 'stopped', reason: 'help' }); put('ayuda181', 181, { status: 'stopped', reason: 'help' }); put('ayudaVista', 100, { status: 'stopped', reason: 'help', reviewed: 5 });
  const queja = put('queja100', 100); srv.db.prepare('INSERT INTO clan_reports (message_id, user_id, created_at) VALUES (?, ?, 1)').run(queja, kids[1].id);
  clanChat.purge();
  const left = () => srv.db.prepare('SELECT body FROM clan_messages ORDER BY id').pluck().all();
  assert.deepEqual(left(), ['a29', 'mirar59', 'parado59', 'ayuda179', 'queja100']);
  srv.db.transaction(() => { for (let i = 0; i < 5010; i++) put(`n${i}`, 0); })();
  clanChat.purge();
  const now = left();
  assert.equal(now.length, 5000); assert.ok(now.includes('ayuda179') && now.includes('queja100') && now.includes('n5009') && !now.includes('a29'));
});
