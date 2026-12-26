// Ajedrez · lo que ve el profe (docs/AJEDREZ.md §10.2) y las rutas de /api/classics/chess (§8.3), por HTTP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayIn, fails, newGroup, newStudent, newTeacher, ok } from '../clases-kit.js';
import { createClient, startTestServer } from '../helpers.js';
import { allAnswers, chessMatch, player } from '../ajedrez-datos-kit.js';

const RESULTS = /won|lost|draw|"open|result|reason|winner|"wins|losses|rival|moves|color|plies|victoria|derrota|ganad|perdid|adjourned|e2e4/i;

test('Seguimiento: lecciones, retos y cuánto juega cada cual; ni resultados, ni con quién, ni las partidas', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { classics, chess, groups } = srv.services, answers = allAnswers(JSON.parse(chess.content()));
  const learn = (who, ...ids) => { for (const id of ids) assert.equal(chess.learn(who.id, id, answers.get(id)).first, true); };
  const teacher = await newTeacher(srv), group = await newGroup(teacher), url = `/api/groups/${group.id}/chess`;
  const zoe = await newStudent(srv, null), leo = await newStudent(srv, group), eva = await newStudent(srv, group), at = () => srv.ctx.now();
  const play = (a, b, o = {}) => { const game = chessMatch([player(a, 'w'), player(b, 'b')], { reason: 'mate', winners: [0], endedAt: at(), ...o }); classics.settle(game); return game; };
  learn(zoe, 'torre', 'm01'); play(zoe, leo);                                       // antes de que Zoe entre en la clase
  srv.advanceDays(1);
  await ok(zoe.client.post('/api/groups/join', { code: group.code }));
  await ok(teacher.client.patch(`/api/groups/${group.id}/members/${zoe.id}`, { alias: 'Ágata' }));

  learn(zoe, 'alfil', 'c01', 'c02'); learn(leo, 'torre', 'alfil', 'm01', 'm02', 'm03'); learn(eva, 'torre');
  play(zoe, leo); play(leo, zoe, { reason: 'agreed', winners: [] });
  play(zoe, eva, { reason: 'adjourned', winners: [] }); play(zoe, eva, { reason: 'nostart', winners: [] });      // estas no están acabadas
  const gone = chessMatch([player(eva, 'w'), player(leo, 'b')], { endedAt: at() }); classics.settle({ ...gone, reason: 'left', winners: [], people: [{ ...gone.people[0], left: true }] });
  const data = await ok(teacher.client.get(`${url}?days=7`));
  assert.deepEqual(Object.keys(data), ['days', 'from', 'lessons', 'members']);
  assert.deepEqual([data.days, data.from], [7, dayIn(srv, -6)]);
  assert.deepEqual(data.members.map(({ id }) => id), groups.members(group.id).map(({ userId }) => userId), 'en el orden de la lista de la clase, no por puntos');
  const of = (who, from = data) => from.members.find(({ id }) => id === who.id);
  assert.deepEqual(of(zoe), { id: zoe.id, name: 'Ágata', lessons: 1, mate: 0, cometela: 2, games: 2 }, 'lo de antes de entrar, no');
  assert.deepEqual(of(leo), { id: leo.id, name: leo.username, lessons: 2, mate: 3, cometela: 0, games: 3 });
  assert.deepEqual(of(eva), { id: eva.id, name: eva.username, lessons: 1, mate: 0, cometela: 0, games: 0 }, 'irse a mitad no es terminarla');
  assert.equal(data.lessons.length, 12);
  assert.deepEqual(data.lessons.filter(({ people }) => people).map(({ id, people }) => [id, people]), [['torre', 2], ['alfil', 2]]);

  // en el texto que sale, por todas las puertas del profe
  for (const path of [`${url}?days=all`, `/api/groups/${group.id}`, `/api/groups/${group.id}/progress?days=all`, `/api/groups/${group.id}/members/${zoe.id}`]) {
    const { status, text } = await teacher.client.get(path);
    assert.equal(status, 200, path);
    assert.doesNotMatch(text, /e2e4|"rival|"won"|"lost"|"result"|adjourned|victoria|derrota|chess_games/i, path);
    if (path.startsWith(url)) assert.doesNotMatch(text, RESULTS);
  }

  // el periodo es para las partidas; lo aprendido se queda
  srv.advanceDays(8);
  assert.deepEqual(of(leo, await ok(teacher.client.get(`${url}?days=7`))), { ...of(leo), games: 0 });
  assert.deepEqual([(await ok(teacher.client.get(url))).days, of(leo, await ok(teacher.client.get(url))).games, (await ok(teacher.client.get(`${url}?days=all`))).from], [30, 3, null]);

  const other = await newTeacher(srv), anon = createClient(srv.url);
  await fails(other.client.get(url), 404, 'not_found');
  await fails(leo.client.get(url), 403, 'teacher_required');
  await fails(anon.get(url), 401, 'unauthorized');
  await fails(teacher.client.get(`${url}?days=8`), 400, 'validation');
  await fails(teacher.client.get('/api/groups/99999/chess'), 404, 'not_found');
  groups.leave(zoe.id, group.id);
  assert.equal(of(zoe, await ok(teacher.client.get(url))), undefined);
});

test('el perfil: sus amistades ven cuánto juega, nunca si gana o pierde', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const [ana, leo, eva] = [await srv.registerUser(), await srv.registerUser(), await srv.registerUser()];
  const { classics, chess } = srv.services;
  for (let i = 0; i < 3; i++) classics.settle(chessMatch([player(ana, 'w'), player(leo, 'b')], { reason: 'resign', winners: [0], endedAt: srv.ctx.now() }));
  await ok(ana.client.post('/api/friends/requests', { username: leo.username }));
  const { incoming } = await ok(leo.client.get('/api/friends')); await ok(leo.client.post(`/api/friends/requests/${incoming[0].id}/accept`));
  const see = async (viewer, who) => { const body = await ok(viewer.client.get(`/api/profile/${who.username}`)); return (body.profile ?? body).classics; };
  const expected = { played: 0, won: 0, calcRight: 0, bestCalcStreak: 0, chess: { games: 3, lessons: 0, mates: 0, takes: 0 } };
  assert.deepEqual([await see(leo, ana), await see(ana, leo), await see(ana, ana)], [expected, expected, expected], 'quien ha ganado las tres y quien las ha perdido salen igual');
  assert.equal(await see(eva, ana), null, 'y quien no es amistad, nada');
  // solo cada cual ve lo suyo
  const mine = await ok(ana.client.get('/api/classics/chess/me')), id = mine.games[0].id;
  assert.deepEqual([mine.games[0].result, (await ok(leo.client.get('/api/classics/chess/me'))).games[0].result], ['won', 'lost']);
  await fails(eva.client.get(`/api/classics/chess/games/${id}`), 404, 'not_found');
  await fails(eva.client.post(`/api/classics/chess/games/${id}/reviewed`), 404, 'not_found');
  assert.equal(chess.mine({ id: eva.id }).games.length, 0);
});

test('/api/classics/chess: sesión, contenido con ETag, aprender con sus límites, y el interruptor', async (t) => {
  const srv = await startTestServer({ rateLimits: true });
  t.after(() => srv.close());
  const ana = await srv.registerUser(), leo = await srv.registerUser(), anon = createClient(srv.url), base = '/api/classics/chess', { chess, control, classics } = srv.services;
  for (const res of [anon.get(`${base}/content`), anon.get(`${base}/me`), anon.get(`${base}/games/x`), anon.post(`${base}/games/x/reviewed`), anon.post(`${base}/learned`, {})]) await fails(res, 401, 'unauthorized');
  const got = await ana.client.get(`${base}/content`);
  assert.equal(got.status, 200);
  assert.deepEqual([Object.keys(got.body), got.body.lessons.length, got.body.mate.length, got.body.cometela.length], [['groups', 'lessons', 'batch', 'mate', 'cometela'], 12, 30, 30]);
  const header = (name) => got.headers.get(name);
  assert.match(header('cache-control'), /private, max-age=3600/); assert.match(header('content-type'), /application\/json/); assert.ok(header('etag'));
  assert.deepEqual(await ok(ana.client.get(`${base}/me`)), { games: [], open: 0, learned: [], stats: { games: 0, lessons: 0, mates: 0, takes: 0 } });

  const answers = allAnswers(got.body), learn = (id, list) => ana.client.post(`${base}/learned`, { id, answers: list });
  const first = await ok(learn('torre', answers.get('torre')));
  assert.deepEqual([Object.keys(first), first.first, first.rewards.coins >= 15], [['first', 'rewards'], true, true]);
  assert.equal((await ok(learn('torre', answers.get('torre')))).first, false);
  for (const [id, list] of [['alfil', null], ['alfil', undefined], ['alfil', []], ['alfil', answers.get('torre')], ['m01', [[{ from: 'd1' }]]], ['m01', 'x'.repeat(20_000)], [5, []], [null, []], ['', []]]) await fails(learn(id, list), 400, 'validation');
  await fails(learn('nada', []), 404, 'not_found');
  assert.ok([400, 413].includes((await learn('m01', [Array(60_000).fill({ from: 'a1', to: 'a2' })])).status), 'enorme');
  await fails(ana.client.post(`${base}/learned`, []), 400, 'validation');
  await fails(ana.client.get(`${base}/games/${'x'.repeat(100)}`), 400, 'validation');
  await fails(ana.client.get(`${base}/games/__proto__`), 404, 'not_found');

  const game = chessMatch([player(ana, 'w'), player(leo, 'b')], { endedAt: srv.ctx.now() }); classics.settle(game);
  const one = await ok(ana.client.get(`${base}/games/${game.gameId}`)); assert.equal(one.moves, game.people[0].record.moves);
  assert.deepEqual([await ok(ana.client.post(`${base}/games/${game.gameId}/reviewed`)), await ok(ana.client.post(`${base}/games/${game.gameId}/reviewed`))], [{ first: true }, { first: false }]);

  // apagado: nada que aprender, pero sus partidas siguen siendo suyas
  for (const modes of [{ chess: false }, { chess: true, classics: false }]) {
    control.update(ana.id, { modes });
    for (const res of [ana.client.get(`${base}/content`), learn('alfil', answers.get('alfil'))]) assert.equal((await fails(res, 403, 'locked')).details.reason, 'mode_off');
    assert.equal((await ok(ana.client.get(`${base}/me`))).games.length, 1); await ok(ana.client.get(`${base}/games/${game.gameId}`));
  }
  control.update(ana.id, { modes: { classics: true } });
  // sin permiso para jugar en línea sí se puede aprender: no hay nadie al otro lado
  srv.db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(leo.id);
  assert.equal((await ok(leo.client.post(`${base}/learned`, { id: 'torre', answers: answers.get('torre') }))).first, true);
  let status = 200;
  for (let i = 0; i < 40 && status !== 429; i++) ({ status } = await learn('torre', answers.get('torre')));
  assert.equal(status, 429);
  assert.equal(chess.mine({ id: ana.id }).learned.length, 1);
});
