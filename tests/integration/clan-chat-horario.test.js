// El chat del clan, el horario en el servidor (docs/CLAN.md §7 y §9.1): a cualquier hora, a mano, y la semana sin mirar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HI, chatSetup, fails, ok, refused, say, spainMs } from '../clan-chat-kit.js';

const open = (x, minutes) => ok(x.profe.client.post(`${x.desk}/open`, { minutes }));
const close = (x, body = {}) => ok(x.profe.client.post(`${x.desk}/close`, body));

test('a las 20:00 en punto no entra nada más, pero se lee', async (t) => {
  const x = await chatSetup(t), { srv, ws, clase, kids } = x;
  srv.setNow(spainMs('2027-01-11 20:00') - 1000);
  assert.ok((await say(ws[0], clase, 'phrase', HI)).id);
  srv.setNow(spainMs('2027-01-11 20:00'));
  const no = await refused(ws[1], clase, 'phrase', HI);
  assert.deepEqual([no.code, no.details.next], ['clan_closed', spainMs('2027-01-12 17:00')]);
  const { messages, state } = await ok(kids[1].client.get(x.url));
  assert.deepEqual([messages.length, state.open, state.by], [1, false, 'hours']);
});

test('el profe lo abre a las 3 de la mañana, en domingo y en vacaciones, y a todos les llega', async (t) => {
  const x = await chatSetup(t, { at: '2027-01-11 21:00' }), { srv, ws, clase } = x;
  for (const when of ['2027-01-12 03:00', '2027-01-17 23:30', '2027-08-15 03:00']) {
    srv.setNow(spainMs(when)); ws[0].drain();
    assert.equal((await refused(ws[0], clase, 'phrase', HI)).code, 'clan_closed', when);
    const { chat } = await open(x, null);
    assert.deepEqual([chat.state.open, chat.state.by, chat.state.until, chat.says], [true, 'hand', null, 'Abierto ahora. Se queda abierto.']);
    assert.equal((await ws[0].waitFor('clan_state')).open, true);
    assert.ok((await say(ws[0], clase, 'phrase', HI)).id, when);
    assert.equal((await close(x)).chat.state.open, false);
    assert.equal((await ws[0].waitFor('clan_state', { where: (m) => !m.open })).open, false);
    assert.equal((await refused(ws[1], clase, 'phrase', HI)).code, 'clan_closed', 'en el acto');
  }
});

test('por un rato se cierra solo; cerrado dentro de su horario vuelve al día siguiente, y con «que no se abra», no', async (t) => {
  const x = await chatSetup(t, { at: '2027-01-16 23:00' }), { srv, ws, clase } = x;
  assert.equal((await open(x, 30)).chat.hand.until, spainMs('2027-01-16 23:30'));
  srv.services.clanChat.tick();
  await ws[1].waitFor('clan_state', { where: (m) => m.open });
  srv.setNow(spainMs('2027-01-16 23:30'));
  srv.services.clanChat.tick();
  assert.equal((await ws[1].waitFor('clan_state', { where: (m) => !m.open })).open, false, 'el reloj avisa');
  assert.equal((await refused(ws[0], clase, 'phrase', HI)).code, 'clan_closed');

  srv.setNow(spainMs('2027-01-18 18:00'));
  assert.equal((await close(x)).chat.state.next, spainMs('2027-01-19 17:00'));
  srv.setNow(spainMs('2027-01-19 17:00'));
  assert.ok((await say(ws[0], clase, 'phrase', HI)).id);
  assert.equal((await close(x, { stay: true })).chat.state.next, null);
  srv.setNow(spainMs('2027-01-20 18:00'));
  assert.equal((await refused(ws[0], clase, 'phrase', HI)).code, 'clan_closed');
  await ok(x.profe.client.patch(x.desk, { hours: { kind: 'always' } }));
  assert.ok((await say(ws[0], clase, 'phrase', HI)).id, 'cambiar el horario quita lo hecho a mano');
  await fails(x.profe.client.post(`${x.desk}/open`, { minutes: 7 }), 400, 'validation');
});

test('«Abrir ahora» enciende el chat si estaba apagado; con el clan apagado, no', async (t) => {
  const x = await chatSetup(t);
  await ok(x.profe.client.patch(x.desk, { chat: false }));
  await x.ws[0].waitFor('clan_out');
  await fails(x.kids[0].client.get(x.url), 404, 'clan_off');
  assert.deepEqual([(await open(x, 60)).chat.on, (await ok(x.kids[0].client.get(x.url))).state.open], [true, true]);
  await ok(x.profe.client.patch(x.desk, { enabled: false }));
  await fails(x.profe.client.post(`${x.desk}/open`, { minutes: null }), 409, 'conflict');
});

test('una semana sin mirar: 7 días sigue, al octavo solo frases, y mirar lo devuelve', async (t) => {
  const x = await chatSetup(t, { own: true, teacher: false }), { srv, ws, clase, kids, profe } = x, mode = async () => { const { state } = await ok(kids[0].client.get(x.url)); return [state.mode, state.me.own]; };
  await ok(profe.client.patch(x.desk, { hours: { kind: 'always' } }));
  await say(ws[0], clase, 'own', 'hola a todos');
  srv.setNow(spainMs('2027-01-15 18:00'));
  assert.equal((await ok(profe.client.get('/api/me'))).notices.messageAlerts.unseen, undefined);
  srv.setNow(spainMs('2027-01-16 18:00'));
  assert.deepEqual((await ok(profe.client.get('/api/me'))).notices.messageAlerts.unseen, [{ groupId: clase.id, days: 5, own: true }]);
  srv.setNow(spainMs('2027-01-18 23:59'));
  assert.deepEqual(await mode(), ['own', true]);
  srv.setNow(spainMs('2027-01-19 00:00'));
  assert.deepEqual(await mode(), ['phrases', false]);
  assert.equal((await refused(ws[0], clase, 'own', 'sigo aquí')).code, 'clan_phrases_only');
  assert.ok((await say(ws[0], clase, 'phrase', HI)).id);
  assert.equal((await refused(ws[0], clase, 'own', 'mi padre me pega')).code, 'message_help', 'pedir ayuda funciona siempre');
  ws[0].drain();
  srv.advanceTime(10_000);
  await ok(profe.client.get(`${x.desk}/messages`));
  assert.equal((await ws[0].waitFor('clan_state')).mode, 'own');
  assert.ok((await say(ws[0], clase, 'own', 'ya se puede')).id);
  // quien no quiere que pase a frases lo quita
  await ok(profe.client.patch(x.desk, { fallback: false }));
  srv.setNow(spainMs('2027-02-15 18:00'));
  assert.deepEqual(await mode(), ['own', true]);
});
