// Enviar un crucigrama a un amigo (docs/CRUCIGRAMAS.md §6.7): bandeja, jugarlo, los dos resultados, gestos, topes, caducidad, amigos
// que dejan de serlo, permisos y avisos. Con cuentas y conexiones de verdad.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { CROSSWORDS } from '../../shared/crosswords.js';
import { createClient } from '../helpers.js';
import { finishPlay, sleep, startCruciServer } from '../cruci-kit.js';

const DAY = 86_400_000;
const SENDS = '/api/crosswords/sends';
let srv, ana, leo;
const live = [];
const player = async (overrides) => { const who = await srv.player(overrides); live.push(who); return who; };
const box = async (who) => (await who.client.get(SENDS)).body;
const send = (from, play, to) => from.client.post(SENDS, { play, to: to.id });
const reason = (res) => [res.status, res.body.error.code, res.body.error.details?.reason];
const permission = (who, value) => srv.db.prepare('UPDATE users SET online_permission = ? WHERE id = ?').run(value, who.id);

before(async () => { srv = await startCruciServer(); });
after(async () => { for (const who of live) await who.ws.close(); await srv.stop(); });
beforeEach(async () => { ana = await player(); leo = await player(); srv.befriend(ana, leo); });

describe('enviar, jugar y comparar', () => {
  it('de principio a fin: aviso, bandeja, partida, los dos resultados, premio, ayudas y gestos', async () => {
    assert.deepEqual(reason(await send(ana, 'barrio-01', leo)), [409, 'conflict', 'not_finished']);
    await finishPlay(srv, ana, 'barrio-01');
    const sent = await send(ana, 'barrio-01', leo);
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    assert.equal(sent.body.leftToday, CROSSWORDS.sendsPerDay - 1);
    const { id } = sent.body.send;
    const notice = await leo.ws.waitFor('cw_send_new');
    assert.deepEqual([notice.id, notice.from.username], [id, ana.username]);

    const { received: [got] } = await box(leo);
    const { rows } = srv.services.crosswordContent.get('barrio-01');
    assert.deepEqual({ play: got.play, puzzle: got.puzzle, map: got.map, kind: got.kind, n: got.n, day: got.day, rows: got.rows, at: got.at, status: got.status, mine: got.mine, results: got.results, news: got.news },
      { play: `s-${id}`, puzzle: 'barrio-01', map: 'barrio', kind: 'map', n: 1, day: null, rows: rows.map((row) => row.key.length), at: rows.map((row) => row.at), status: 'pending', mine: false, results: { from: null, to: null }, news: true });
    assert.equal(Date.parse(got.expiresAt) - Date.parse(got.createdAt), CROSSWORDS.sendDays * DAY);
    assert.equal((await leo.client.get('/api/me')).body.notices.crosswords.sends, 1);

    // empezado: lo que hizo Ana sigue sin verse
    const word = rows[0].key;
    await leo.client.post('/api/crosswords/plays', { play: got.play });
    await leo.client.post(`/api/crosswords/plays/${got.play}/word`, { row: 0, word });
    assert.deepEqual((({ status, results }) => [status, results.from])((await box(leo)).received[0]), ['started', null]);
    assert.deepEqual(reason(await leo.client.post(`${SENDS}/${id}/gesture`, { i: 0 })), [409, 'conflict', 'not_finished']);

    const before = srv.services.crosswordHelps.bag(ana.id).letter;
    const { finished } = await finishPlay(srv, leo, got.play);
    assert.deepEqual([finished.sent.length, finished.sent[0].id, finished.sent[0].result.stars], [1, id, 3]);
    assert.ok(finished.parts.sent > 0, 'cobra por jugar el de un amigo');
    assert.ok(finished.helpsWon.some((won) => won.source === 'sent'));
    assert.equal(srv.services.crosswordHelps.bag(ana.id).letter, before + 1, 'y quien lo envió gana también su Linterna');
    assert.equal(srv.services.activity.getCounter(ana.id, 'cw:sent_done'), 1);
    const done = await ana.ws.waitFor('cw_send_done');
    assert.deepEqual([done.id, done.from.username, done.helps], [id, leo.username, { letter: 1 }]);

    const [mine] = (await box(ana)).sent;
    assert.deepEqual([mine.status, mine.news, mine.canGesture, mine.results.from.stars, mine.results.to.stars], ['done', true, true, 3, 3]);
    assert.equal((await leo.client.get('/api/crosswords/maps/barrio')).body.levels[0].stars, 0, 'no cuenta para el mapa');

    assert.equal((await ana.client.post(`${SENDS}/${id}/gesture`, { i: 0 })).body.send.gestures.from, 0);
    assert.deepEqual(reason(await ana.client.post(`${SENDS}/${id}/gesture`, { i: 1 })), [409, 'conflict', 'gesture_sent']);
    assert.equal((await ana.client.post(`${SENDS}/${id}/gesture`, { i: 99 })).status, 400);
    assert.equal((await leo.ws.waitFor('cw_send_gesture')).i, 0);
    assert.deepEqual((({ gestures, news }) => [gestures, news])((await box(leo)).received[0]), [{ from: 0, to: null }, true]);
    assert.equal((await leo.client.post(`${SENDS}/seen`)).body.news, 0);
    assert.equal((await box(leo)).received[0].news, false);
    assert.equal((await box(ana)).sent[0].news, true, 'cada uno, lo suyo');
  });

  it('un diario se juega en su día del calendario y contesta a todos los que se lo enviaron', async () => {
    const noa = await player(); srv.befriend(noa, leo);
    const today = (await ana.client.get('/api/crosswords/daily')).body.today, play = `d-${today}`;
    await finishPlay(srv, ana, play); await finishPlay(srv, noa, play);
    await send(ana, play, leo); await send(noa, play, leo);
    assert.deepEqual((await box(leo)).received.map((s) => [s.play, s.kind, s.day, s.status]), [[play, 'daily', today, 'pending'], [play, 'daily', today, 'pending']]);
    const { finished } = await finishPlay(srv, leo, play);
    assert.equal(finished.sent.length, 2);
    assert.ok((await box(leo)).received.every((s) => s.status === 'done'));
    await finishPlay(srv, noa, 'barrio-01');
    assert.deepEqual(reason(await send(ana, play, leo)), [409, 'conflict', 'already_played']);
  });

  it('enviar otra vez el mismo al mismo amigo no hincha «Cartero de palabras», ni siquiera cuando el envío viejo ya se ha borrado', async () => {
    const sent = () => srv.services.activity.getCounter(ana.id, 'cw:sent_done'), bar = () => srv.services.activity.getCounter(leo.id, 'cw:bar');
    const again = async (play) => { const { id } = (await send(ana, play, leo)).body.send; await finishPlay(srv, leo, `s-${id}`); };
    await finishPlay(srv, ana, 'barrio-01'); await finishPlay(srv, ana, 'barrio-02');
    await again('barrio-01'); await again('barrio-01');
    assert.deepEqual([sent(), bar()], [1, 1]);
    try {
      srv.advanceDays(20);
      assert.equal((await box(ana)).sent.length, 0, 'los viejos se limpian');
      await again('barrio-01');
      assert.deepEqual([sent(), bar()], [1, 1]);
      await again('barrio-02');
      assert.deepEqual([sent(), bar()], [2, 2], 'otro distinto sí cuenta');
    } finally { srv.advanceDays(-20); }
  });

  it('uno recibido se puede reenviar: va el mismo crucigrama', async () => {
    const noa = await player(); srv.befriend(noa, leo);
    await finishPlay(srv, ana, 'barrio-01');
    const { body: { send: { id } } } = await send(ana, 'barrio-01', leo);
    await finishPlay(srv, leo, `s-${id}`);
    const again = await send(leo, `s-${id}`, noa);
    assert.equal(again.body.send.puzzle, 'barrio-01');
    assert.notEqual(again.body.send.id, id);
  });

  it('ninguna respuesta de la bandeja lleva la solución', async () => {
    await finishPlay(srv, ana, 'barrio-02');
    await send(ana, 'barrio-02', leo);
    const text = JSON.stringify([await box(leo), leo.ws.messages]);
    const puzzle = srv.services.crosswordContent.get('barrio-02');
    for (const word of [puzzle.secret.key, puzzle.secret.w, ...puzzle.rows.flatMap((row) => [row.key, row.w])]) assert.ok(!text.includes(word));
  });

  it('un envío ajeno ni se abre, ni se contesta, ni se quita', async () => {
    const eva = await player();
    await finishPlay(srv, ana, 'barrio-01');
    const { id } = (await send(ana, 'barrio-01', leo)).body.send;
    assert.equal((await eva.client.post('/api/crosswords/plays', { play: `s-${id}` })).status, 404);
    assert.equal((await ana.client.post('/api/crosswords/plays', { play: `s-${id}` })).status, 404, 'ni quien lo envió');
    assert.equal((await eva.client.post(`${SENDS}/${id}/gesture`, { i: 0 })).status, 404);
    assert.equal((await eva.client.delete(`${SENDS}/${id}`)).status, 404);
    assert.equal((await ana.client.delete(`${SENDS}/${id}`)).status, 403);
  });
});

describe('topes y caducidad', () => {
  it('tres al mismo amigo, y quitarlos de su bandeja no deja enviar más; el mismo no se repite', async () => {
    for (const n of ['01', '02', '03', '04']) await finishPlay(srv, ana, `barrio-${n}`);
    const first = (await send(ana, 'barrio-01', leo)).body.send;
    assert.deepEqual(reason(await send(ana, 'barrio-01', leo)), [409, 'conflict', 'already_sent']);
    await send(ana, 'barrio-02', leo); await send(ana, 'barrio-03', leo);
    assert.equal((await leo.client.delete(`${SENDS}/${first.id}`)).body.deleted, true);
    assert.equal((await box(ana)).sent.length, 2);
    assert.deepEqual(reason(await send(ana, 'barrio-04', leo)), [429, 'rate_limited', 'sends_friend']);
  });

  it('diez al día, y al día siguiente, otra vez', async () => {
    const friends = await Promise.all([1, 2, 3, 4].map(() => player()));
    friends.forEach((friend) => srv.befriend(ana, friend));
    for (const n of ['01', '02', '03']) await finishPlay(srv, ana, `barrio-${n}`);
    const jobs = friends.flatMap((friend) => ['01', '02', '03'].map((n) => [friend, `barrio-${n}`]));
    for (const [friend, play] of jobs.slice(0, 10)) assert.equal((await send(ana, play, friend)).status, 200);
    assert.equal((await box(ana)).leftToday, 0);
    assert.deepEqual(reason(await send(ana, jobs[10][1], jobs[10][0])), [429, 'rate_limited', 'sends_day']);
    srv.advanceDays(1);
    try { assert.equal((await send(ana, jobs[10][1], jobs[10][0])).status, 200); } finally { srv.advanceDays(-1); }
  });

  it('con 20 esperando en su bandeja no caben más', async () => {
    await finishPlay(srv, ana, 'barrio-01');
    for (let i = 0; i < CROSSWORDS.sendsPending; i += 1) {
      const friend = await srv.registerUser();
      srv.befriend(friend, leo);
      srv.db.prepare("INSERT INTO crossword_sends (id, from_user, to_user, puzzle, day, from_result, created_at, expires_at) VALUES (?, ?, ?, 'barrio-01', '2026-01-01', '{}', ?, ?)")
        .run(1000 + i, friend.id, leo.id, srv.ctx.now(), srv.ctx.now() + DAY);
    }
    assert.deepEqual(reason(await send(ana, 'barrio-01', leo)), [409, 'conflict', 'inbox_full']);
  });

  it('a los siete días caduca, aunque esté empezado; a los catorce, se borra con su jugada', async () => {
    await finishPlay(srv, ana, 'barrio-01');
    const { id } = (await send(ana, 'barrio-01', leo)).body.send;
    await leo.client.post('/api/crosswords/plays', { play: `s-${id}` });
    try {
      srv.advanceDays(7);
      assert.equal((await box(leo)).received[0].status, 'expired');
      assert.equal((await box(ana)).sent[0].status, 'expired');
      assert.equal((await leo.client.get(`/api/crosswords/plays/s-${id}`)).status, 404);
      assert.equal(srv.services.crosswordSends.countNews(leo.id), 0);
      srv.advanceDays(15);
      assert.equal((await box(ana)).sent.length, 0);
      assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM crossword_plays WHERE play = ?').get(`s-${id}`).n, 0);
    } finally { srv.advanceDays(-22); }
  });

  it('el número de un envío borrado no se vuelve a usar', async () => {
    await finishPlay(srv, ana, 'barrio-01'); await finishPlay(srv, ana, 'barrio-02');
    const first = (await send(ana, 'barrio-01', leo)).body.send.id;
    await leo.client.delete(`${SENDS}/${first}`);
    assert.ok((await send(ana, 'barrio-02', leo)).body.send.id > first);
  });
});

describe('amigos y permisos', () => {
  it('solo a amigos; si dejan de serlo, lo pendiente desaparece y lo terminado se queda, sin gestos', async () => {
    const eva = await player();
    await finishPlay(srv, ana, 'barrio-01'); await finishPlay(srv, ana, 'barrio-02');
    assert.deepEqual(reason(await send(ana, 'barrio-01', eva)), [409, 'conflict', 'not_friends']);
    const one = (await send(ana, 'barrio-01', leo)).body.send, two = (await send(ana, 'barrio-02', leo)).body.send;
    await finishPlay(srv, leo, one.play);
    await leo.client.post('/api/crosswords/plays', { play: two.play });
    await leo.client.delete(`/api/friends/${ana.id}`);
    const { received } = await box(leo);
    assert.deepEqual(received.map((s) => [s.id, s.canGesture]), [[one.id, false]]);
    assert.equal((await leo.client.post(`/api/crosswords/plays/${two.play}/word`, { row: 0, word: 'A' })).status, 404);
    assert.deepEqual(reason(await leo.client.post(`${SENDS}/${one.id}/gesture`, { i: 0 })), [409, 'conflict', 'not_friends']);
  });

  it('con el online apagado ni se envía ni se recibe, y no se dice por qué', async () => {
    await finishPlay(srv, ana, 'barrio-01'); await finishPlay(srv, ana, 'barrio-02');
    await send(ana, 'barrio-01', leo);
    permission(leo, 'off');
    const refused = await send(ana, 'barrio-02', leo);
    assert.deepEqual(reason(refused), [409, 'conflict', 'friend_unavailable']);
    assert.ok(!/adulto|permiso|desactivad/i.test(refused.body.error.message));
    assert.deepEqual(await box(leo), { allowed: false, received: [], sent: [], leftToday: 0, quiet: [] });
    assert.equal(srv.services.crosswordSends.countNews(leo.id), 0);
    permission(ana, 'off');
    assert.equal(reason(await send(ana, 'barrio-02', leo))[1], 'online_off');
    permission(leo, 'private-only');
    assert.equal((await box(leo)).received.length, 1, 'al volver a encenderlo, ahí sigue');
  });

  it('con «Crucigramas» apagado, no; con solo «Crucigramas online» apagado, sí', async () => {
    await finishPlay(srv, ana, 'barrio-01');
    const control = (modes) => srv.services.control.update(null, { modes });
    try {
      control({ 'crosswords-online': false });
      assert.equal((await send(ana, 'barrio-01', leo)).status, 200);
      control({ crosswords: false });
      assert.equal((await ana.client.get(SENDS)).status, 403);
    } finally { control({ crosswords: true, 'crosswords-online': true }); }
  });

  it('borrar una cuenta se lleva sus envíos', async () => {
    await finishPlay(srv, ana, 'barrio-01');
    await send(ana, 'barrio-01', leo);
    srv.services.accountData.deleteUser(ana.id);
    await sleep(20);
    assert.equal((await box(leo)).received.length, 0);
  });

  it('sin sesión, 401', async () => {
    assert.equal((await createClient(srv.url).get(SENDS)).status, 401);
  });
});
