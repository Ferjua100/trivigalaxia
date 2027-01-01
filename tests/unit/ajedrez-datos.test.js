// Ajedrez · los datos (docs/AJEDREZ.md §8 y §9.3): Partidas, lecciones y retos, logros y la cuenta, con partidas inventadas. Lo que se cobra, en ajedrez-premios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../../shared/catalog.js';
import { ENDS, LIMITS } from '../../shared/clasicos/ajedrez/opciones.js';
import { ACHIEVEMENTS } from '../../server/data/achievements.js';
import { createTestContext } from '../helpers.js';
import { allAnswers, answersOf, chessMatch, player } from '../ajedrez-datos-kit.js';

async function start(t, n = 2) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { classics, chess, activity, users } = tc.services, one = (user, id) => tc.db.prepare('SELECT * FROM chess_games WHERE user_id = ? AND game_id = ?').get(user.id, id);
  return {
    ...tc, classics, chess, one, people: Array.from({ length: n }, () => tc.createUser()), counter: (user, key) => activity.getCounter(user.id, `cl:chess:${key}`),
    mine: (user) => chess.mine(users.getById(user.id)), user: (user) => users.getById(user.id), rowsOf: (user) => tc.db.prepare('SELECT * FROM chess_games WHERE user_id = ?').all(user.id),
  };
}

test('una partida acabada queda en Partidas de las dos personas, cada una con lo suyo, y solo si ha entrado en classic_games', async (t) => {
  const { classics, db, one, mine, chess, people: [ana, leo], services } = await start(t);
  const game = chessMatch([player(ana, 'w'), player(leo, 'b')], { winners: [0], reason: 'mate' });
  // a mitad, a Leo le falla la base: no queda ni lo uno ni lo otro, y al repetir entra todo
  const { grant } = services.rewards;
  services.rewards.grant = (userId, ...rest) => { if (userId === leo.id) throw new Error('se ha cortado'); return grant(userId, ...rest); };
  classics.settle(game);
  services.rewards.grant = grant;
  const both = () => [ana, leo].map((who) => [Boolean(one(who, game.gameId)), db.prepare('SELECT COUNT(*) FROM classic_games WHERE user_id = ?').pluck().get(who.id)]);
  assert.deepEqual(both(), [[true, 1], [false, 0]]);
  assert.deepEqual([...classics.settle(game).keys()], [leo.id]);
  assert.deepEqual(both(), [[true, 1], [true, 1]]);
  const { moves } = game.people[0].record;
  assert.deepEqual(one(ana, game.gameId), { user_id: ana.id, game_id: game.gameId, ended_at: game.endedAt, rival_id: leo.id, color: 'w', result: 'won', reason: 'mate', time: '10+0', help: 1, plies: moves.length / 4, moves, reviewed: 0 });
  assert.deepEqual([one(leo, game.gameId).color, one(leo, game.gameId).result, one(leo, game.gameId).rival_id], ['b', 'lost', ana.id]);
  // si se borra de Partidas, pagarla otra vez no la devuelve
  db.prepare('DELETE FROM chess_games').run();
  assert.equal(classics.settle(game).size, 0);
  assert.equal(db.prepare('SELECT COUNT(*) FROM chess_games').pluck().get(), 0);

  const next = chessMatch([player(ana, 'w', { time: 'none', help: false }), player(leo, 'b', { time: 'none', help: false })], { reason: 'agreed', winners: [] });
  classics.settle(next);
  const [seen] = mine(ana).games;
  assert.deepEqual(seen, { id: next.gameId, endedAt: new Date(next.endedAt).toISOString(), rival: { id: leo.id, name: leo.username }, color: 'w', result: 'draw', reason: 'agreed', time: 'none', help: false, plies: 20, reviewed: false });
  assert.deepEqual(chess.game(ana.id, next.gameId), { ...seen, moves: next.people[0].record.moves });
  const other = chessMatch([player(ana, 'w'), player(leo, 'b')]);
  classics.settle({ ...other, people: [other.people[0]] });
  assert.throws(() => chess.game(leo.id, other.gameId), { status: 404 }, 'la de otra persona no existe');
});

test('cómo queda cada final: ganada, perdida, tablas, para seguir o nada', async (t) => {
  const { classics, one, people: [ana, leo] } = await start(t);
  for (const reason of Object.keys(ENDS)) {
    const { won, again, counts } = ENDS[reason], game = chessMatch([player(ana, 'w'), player(leo, 'b')], { reason, winners: won ? [1] : [] });
    classics.settle(game);
    const expected = again ? ['open', 'open'] : !counts ? [undefined, undefined] : won ? ['lost', 'won'] : ['draw', 'draw'];
    assert.deepEqual([ana, leo].map((who) => one(who, game.gameId)?.result), expected, reason);
    if (expected[0]) assert.equal(one(ana, game.gameId).reason, reason);
  }
  // motivos que no existen, y partidas sin nada dentro
  for (const o of [{ reason: 'invento' }, { reason: 'toString' }]) { const game = chessMatch([player(ana, 'w'), player(leo, 'b')], o); classics.settle(game); assert.equal(one(ana, game.gameId), undefined); }
  const tiny = chessMatch([player(ana, 'w', { moves: 'e2e4', plies: 1, acts: 1 }), player(leo, 'b', { moves: 'e2e4', plies: 1, acts: 0 })], { reason: 'resign', winners: [1] });
  classics.settle(tiny); assert.equal(one(ana, tiny.gameId), undefined);
  const bare = chessMatch([{ userId: ana.id, seat: 0, acts: 0 }, { userId: leo.id, seat: 1, acts: 0 }], { reason: 'broken', winners: [] });
  assert.doesNotThrow(() => classics.settle(bare)); assert.equal(one(ana, bare.gameId), undefined);
});

test('quien sale a secas llega solo y antes del final: se le apunta perdida, sin saber cómo acabará para la otra persona', async (t) => {
  const { classics, one, counter, people: [ana, leo] } = await start(t);
  const game = chessMatch([player(ana, 'w'), player(leo, 'b')], { reason: 'leftMaterial', winners: [] });
  classics.settle({ ...game, reason: 'left', people: [{ ...game.people[1], left: true }] });
  assert.deepEqual([one(leo, game.gameId).result, one(leo, game.gameId).reason, one(leo, game.gameId).rival_id, one(ana, game.gameId)], ['lost', 'gone', ana.id, undefined]);
  assert.equal(counter(leo, 'games'), 0, 'no la ha terminado');
  classics.settle({ ...game, people: [game.people[0], { ...game.people[1], left: true }] });
  assert.deepEqual([one(ana, game.gameId).result, one(ana, game.gameId).rival_id, one(leo, game.gameId).result], ['draw', leo.id, 'lost'], 'y al acabar no se le toca');
  // sin haber movido las dos, no hay nada que guardar; tampoco al volver a una guardada y salir enseguida: sigue como estaba
  const short = chessMatch([player(ana, 'w', { moves: 'e2e4', plies: 1, acts: 1 }), player(leo, 'b', { moves: 'e2e4', plies: 1, acts: 0 })]);
  classics.settle({ ...short, reason: 'left', people: [{ ...short.people[0], left: true }] });
  assert.equal(one(ana, short.gameId), undefined);
  const kept = chessMatch([player(ana, 'w'), player(leo, 'b')], { reason: 'adjourned', winners: [] });
  classics.settle(kept);
  const back = chessMatch([player(ana, 'w', { acts: 1 }), player(leo, 'b', { acts: 0 })]);
  classics.settle({ ...back, reason: 'left', people: [{ ...back.people[0], left: true }] });
  assert.deepEqual([one(ana, kept.gameId).result, one(ana, back.gameId)], ['open', undefined]);
});

test('seguir una guardada: al acabar, la vieja se va de las dos listas; las demás, no', async (t) => {
  const { classics, one, mine, people: [ana, leo, eva] } = await start(t, 3), long = 'e2e4e7e5g1f3b8c6f1c4g8f6', other = 'd2d4d7d5c1f4g8f6';
  const keep = (a, b, moves, from = null) => { const game = chessMatch([player(a, 'w', { moves, from, plies: moves.length / 4 }), player(b, 'b', { moves, from, plies: moves.length / 4 })], { reason: 'adjourned', winners: [] }); classics.settle(game); return game.gameId; };
  const mia = keep(ana, leo, long), distinta = keep(ana, leo, other), conEva = keep(ana, eva, long);
  assert.equal(mine(ana).open, 3);
  const more = `${long}e1g1f6e4`, again = keep(ana, leo, more, long);
  assert.deepEqual([ana, leo].map((who) => [mia, distinta, again].map((id) => Boolean(one(who, id)))), [[false, true, true], [false, true, true]], 'guardarla otra vez también la cambia');
  assert.ok(one(ana, conEva) && one(eva, conEva), 'con otra persona es otra partida');
  const end = chessMatch([player(ana, 'w', { moves: `${more}f1e1`, from: more, plies: 9 }), player(leo, 'b', { moves: `${more}f1e1`, from: more, plies: 9 })], { reason: 'resign', winners: [0] });
  classics.settle(end);
  assert.deepEqual([one(ana, again), one(leo, again), one(ana, end.gameId).result, one(leo, end.gameId).result], [undefined, undefined, 'won', 'lost']);
  // una acabada que empieza igual no se borra nunca
  classics.settle(chessMatch([player(ana, 'w', { moves: `${more}f1e1e4d6`, plies: 10 }), player(leo, 'b', { moves: `${more}f1e1e4d6`, plies: 10 })], { reason: 'agreed', winners: [] }));
  assert.ok(one(ana, end.gameId));
});

test('una guardada cortita no se borra porque otra partida nueva empiece igual', async (t) => {
  const { classics, one, people: [ana, leo] } = await start(t), short = { moves: 'e2e4e7e5', plies: 2, acts: 1 };
  const kept = chessMatch([player(ana, 'w', short), player(leo, 'b', short)], { reason: 'adjourned', winners: [] }); classics.settle(kept);
  for (const o of [{ reason: 'mate', winners: [0] }, { reason: 'adjourned', winners: [] }]) classics.settle(chessMatch([player(ana, 'w'), player(leo, 'b')], o));
  assert.deepEqual([ana, leo].map((who) => one(who, kept.gameId)?.result), ['open', 'open']);
});

test('las guardadas están siempre en la lista, por muchas que se jueguen después, y no se van para dejar sitio', async (t) => {
  const { classics, chess, one, mine, rowsOf, people: [ana, leo] } = await start(t), at = Date.now(), T = LIMITS.kept + 10;
  const add = (i, o) => { const game = chessMatch([player(ana, 'w'), player(leo, 'b')], { endedAt: at + i * 1000, ...o }); classics.settle(game); return game.gameId; }, open = { reason: 'adjourned', winners: [] };
  const kept = add(0, open); for (let i = 1; i <= T; i++) add(i);
  assert.equal(one(ana, kept).result, 'open'); assert.equal(rowsOf(ana).length, LIMITS.kept);
  const seen = mine(ana); assert.deepEqual([seen.open, seen.games.length, seen.games.at(-1).id, seen.games.at(-1).result], [1, 21, kept, 'open'], 'las 20 últimas y la guardada'); assert.deepEqual(seen.games.map((g) => g.endedAt), seen.games.map((g) => g.endedAt).sort().reverse());
  // y si se guardan muchísimas, quedan las últimas: tampoco se comen el sitio de las acabadas
  const all = [kept]; for (let i = 1; i <= LIMITS.open + 3; i++) all.push(add(T + i, open));
  assert.deepEqual(all.filter((id) => one(ana, id)), all.slice(-LIMITS.open)); assert.deepEqual([mine(ana).open, mine(ana).games.length, rowsOf(ana).length], [LIMITS.open, LIMITS.open + 20, LIMITS.kept]);
  assert.equal(chess.shared(ana.id, leo.id, player(ana, 'w').record.moves), true); assert.equal(chess.shared(ana.id, ana.id, player(ana, 'w').record.moves), false); assert.equal(chess.shared(ana.id, leo.id, 'e2e4e7e5'), false);
});

test('se guardan las 50 últimas, aunque todas sean de la misma hora; en la lista salen 20', async (t) => {
  const { classics, rowsOf, mine, people: [ana, leo] } = await start(t), at = Date.now(), ids = [];
  for (let i = 0; i < LIMITS.kept + 5; i++) { const game = chessMatch([player(ana, 'w'), player(leo, 'b')], { endedAt: i < 5 ? at + i : at + 10 }); ids.push(game.gameId); classics.settle(game); }
  const left = new Set(rowsOf(ana).map((row) => row.game_id));
  assert.equal(left.size, LIMITS.kept);
  assert.deepEqual(ids.slice(0, 5).filter((id) => left.has(id)), [], 'se van las más viejas');
  assert.ok(left.has(ids.at(-1)));
  assert.equal(mine(ana).games.length, 20);
  assert.equal(mine(ana).stats.games, LIMITS.kept + 5, 'el total no baja');
  assert.equal(JSON.stringify(mine(ana)).includes('moves'), false);
});

test('repasar: cuenta una vez por partida, y solo las suyas', async (t) => {
  const { classics, chess, counter, mine, people: [ana, leo, eva] } = await start(t, 3), game = chessMatch([player(ana, 'w'), player(leo, 'b')]);
  classics.settle(game);
  assert.deepEqual([chess.review(ana.id, game.gameId), chess.review(ana.id, game.gameId)], [{ first: true }, { first: false }]);
  assert.deepEqual([counter(ana, 'reviewed'), counter(leo, 'reviewed'), mine(ana).games[0].reviewed, mine(leo).games[0].reviewed], [1, 0, true, false]);
  for (const id of [game.gameId, 'no-existe', '']) assert.throws(() => chess.review(eva.id, id), { status: 404 });
  assert.equal(counter(eva, 'reviewed'), 0);
});

test('aprender: el premio sale una vez y solo si las respuestas lo resuelven de verdad', async (t) => {
  const { chess, db, user, mine, services, people: [ana, leo] } = await start(t), book = JSON.parse(chess.content());
  db.prepare('UPDATE users SET xp = 90000000 WHERE id = ?').run(ana.id);      // sin niveles que subir, que también dan monedas
  chess.learn(ana.id, 'alfil', answersOf(book.lessons.find(({ id }) => id === 'alfil').steps));
  const coins = () => user(ana).coins, before = coins(), xp = user(ana).xp;
  const torre = answersOf(book.lessons[0].steps), first = chess.learn(ana.id, 'torre', torre);
  assert.deepEqual([first.first, first.rewards.coins, first.rewards.xp, coins() - before, user(ana).xp - xp], [true, 15, 15, 15, 15]);
  const again = chess.learn(ana.id, 'torre', torre);
  assert.deepEqual([again.first, again.rewards.coins, again.rewards.xp, coins() - before], [false, 0, 0, 15]);
  const reto = book.mate[0], sol = answersOf([{ ...reto, kind: 'mate' }]), won = chess.learn(ana.id, reto.id, sol);
  assert.deepEqual([won.first, won.rewards.coins, won.rewards.xp], [true, 3, 5]);
  assert.deepEqual(mine(ana).learned.toSorted(), ['alfil', reto.id, 'torre'].toSorted());
  assert.deepEqual(mine(ana).stats, { games: 0, lessons: 2, mates: 1, takes: 0 });
  assert.deepEqual(mine(leo).learned, []);

  const now = coins(), step = sol[0][0], last = torre.at(-1), junk = [
    undefined, null, '', 'd1d8', 0, true, {}, { length: 1, 0: sol[0] }, [], [[]], [[], []], [null], [undefined], ['x'], [[null]], [[{}]], [[[]]], [[step, step]], [...sol, []], [{ ...step }], step,
    [[{ from: step.to, to: step.from }]], [[{ from: '__proto__', to: 'constructor' }]], [[{ from: {}, to: [] }]], [[{ ...step, promo: 'k' }]], [Array(3000).fill(step)], [[{ ...step, x: 'z'.repeat(5000) }]], Array(5000).fill([]), [[Number.NaN]],
  ];
  const second = book.mate[1].id;
  for (const answers of junk) assert.throws(() => chess.learn(leo.id, reto.id, answers), { status: 400, code: 'validation' }, JSON.stringify(answers)?.slice(0, 60));
  for (const answers of [sol, ...junk]) assert.throws(() => chess.learn(ana.id, second, answers), { status: 400 });
  for (const answers of [torre.slice(1), torre.slice(0, -1), [...torre, last], torre.with(1, []), [...torre].reverse(), ...junk]) assert.throws(() => chess.learn(leo.id, 'torre', answers), { status: 400 });
  let deep = []; for (let i = 0; i < 500; i++) deep = [deep];
  assert.throws(() => chess.learn(leo.id, reto.id, deep), { status: 400 });
  for (const id of ['', 'nada', '__proto__', 'constructor', 'torre-1', 'TORRE', 'm99']) assert.throws(() => chess.learn(leo.id, id, sol), { status: 404 }, id);
  assert.deepEqual([coins(), mine(ana).learned.length, mine(leo).learned.length], [now, 3, 0]);
});

test('aprender: si se corta al pagar, no queda apuntado; y las 12 lecciones y los 60 retos caben en lo que se admite', async (t) => {
  const { chess, services, mine, people: [ana] } = await start(t), all = allAnswers(JSON.parse(chess.content())), { grant } = services.rewards;
  services.rewards.grant = () => { throw new Error('se ha cortado'); };
  assert.throws(() => chess.learn(ana.id, 'torre', all.get('torre')), /cortado/);
  assert.deepEqual(mine(ana).learned, []);
  let paid = 0;
  services.rewards.grant = (userId, prize, how) => { if (how.reason === 'classics') paid += prize.coins; return grant(userId, prize, how); };
  for (const [id, answers] of all) { const size = JSON.stringify(answers).length; assert.ok(size < 2048, `${id}: ${size}`); assert.equal(chess.learn(ana.id, id, answers).first, true, id); }
  assert.equal(paid, 12 * 15 + 60 * 3, '360 monedas en total, una vez en la vida');
  assert.deepEqual(mine(ana).stats, { games: 0, lessons: 12, mates: 30, takes: 30 });
});

test('los logros: todos se pueden conseguir, y con ellos el marco y el título', async (t) => {
  const { classics, chess, db, services, ctx, advanceDays, people: [ana, leo] } = await start(t), defs = ACHIEVEMENTS.filter(({ id }) => id.startsWith('ajedrez-'));
  const all = () => services.achievements.list(ana.id).achievements.filter(({ id }) => id.startsWith('ajedrez-'));
  assert.deepEqual(defs.map(({ id }) => id.slice(8)), ['primera', 'partidas', 'mate', 'enroque', 'coronar', 'caballo', 'paso', 'lecciones', 'retos', 'repasar', 'torneo', 'copa']);
  assert.deepEqual(all().filter((a) => a.tier > 0), []);
  // en el momento: el cuarto de las lecciones y el décimo de los retos llegan con su premio
  const answers = allAnswers(JSON.parse(chess.content())), got = [];
  for (const [id, list] of answers) for (const { id: a, tier } of chess.learn(ana.id, id, list).rewards.achievements) if (a.startsWith('ajedrez')) got.push(`${a}/${tier}`);
  assert.deepEqual(got, ['ajedrez-lecciones/1', 'ajedrez-lecciones/2', 'ajedrez-lecciones/3', 'ajedrez-retos/1', 'ajedrez-retos/2', 'ajedrez-retos/3']);
  for (let i = 0; i < 200; i++) {
    if (i % 3 === 0) advanceDays(1);
    const game = chessMatch([player(ana, 'w', { counts: { castle: 1, promos: 1, minor: 1, ep: 1, mate: 1 } }), player(leo, 'b')], { reason: 'mate', winners: [0], endedAt: ctx.now() });
    const paid = classics.settle(game).get(ana.id);
    if (i === 0) assert.deepEqual(paid.rewards.achievements.map(({ id }) => id).filter((id) => id.startsWith('ajedrez')).sort(), ['ajedrez-caballo', 'ajedrez-coronar', 'ajedrez-enroque', 'ajedrez-mate', 'ajedrez-paso', 'ajedrez-primera']);
    if (i < 30) chess.review(ana.id, game.gameId);
  }
  // los dos del torneo (docs/TORNEO-AJEDREZ.md §12) se consiguen acabando torneos: tests/unit/torneo-ajedrez-datos.test.js
  assert.deepEqual(all().filter((a) => !a.completed).map((a) => [a.id, a.progress, a.target]), [['ajedrez-torneo', 0, 1], ['ajedrez-copa', 0, 1]]);
  const owned = (kind, id) => db.prepare('SELECT COUNT(*) FROM owned_items WHERE user_id = ? AND kind = ? AND item_id = ?').pluck().get(ana.id, kind, id);
  assert.deepEqual([owned('frame', 'escaques'), owned('title', 'buen-ojo')], [1, 1]);
  assert.equal(Object.values(CATALOG).flat().filter(({ obtain }) => String(obtain.value).startsWith('ajedrez-')).length, 2);
  assert.equal(ACHIEVEMENTS.find(({ id }) => id === 'clasicos-ganar').name, '¡Victoria!');
  for (const { name, desc, tiers } of defs) for (const { target } of tiers) assert.doesNotMatch(`${name} ${desc(target)}`, /reina|error|jugada mala/i);
});

test('los logros no cuentan cuando no debe: guardada, sin empezar, estropeada, cortita, con 3 jugadas o al irse', async (t) => {
  const { classics, services, mine, people: [ana, leo, eva] } = await start(t, 3), did = { castle: 1, promos: 1, minor: 1, ep: 1, mate: 1 };
  const play = (o = {}, a = {}) => classics.settle(chessMatch([player(ana, 'w', { counts: did, ...a }), player(leo, 'b')], { reason: 'mate', winners: [0], ...o }));
  for (const reason of ['adjourned', 'alone', 'nostart', 'broken']) play({ reason, winners: [] });
  play({ durationMs: 119_000 }); play({}, { acts: 3 });
  const gone = chessMatch([player(ana, 'w', { counts: did }), player(leo, 'b')]);
  classics.settle({ ...gone, reason: 'left', winners: [], people: [{ ...gone.people[0], left: true }] });
  const counters = () => Object.entries(services.activity.getCounters(ana.id)).filter(([key]) => /^cl:/.test(key));
  assert.deepEqual(counters(), [['cl:chess:ended', 2]], 'las dos cortitas, que no dan nada, solo están en la cuenta de «Mis partidas»');
  assert.deepEqual([mine(ana).stats.games, classics.records(ana.id).chess?.games ?? 0], [2, 0], 'y en el perfil, solo las de verdad');
  classics.settle(chessMatch([player(ana, 'w', { counts: did }), player(eva, 'b')], { reason: 'mate', winners: [0] }));
  assert.deepEqual(Object.fromEntries(counters()), { 'cl:chess:ended': 3, 'cl:games': 1, 'cl:wins': 1, 'cl:chess:games': 1, 'cl:chess:wins': 1, 'cl:chess:mates': 1, 'cl:chess:castle': 1, 'cl:chess:promos': 1, 'cl:chess:minor': 1, 'cl:chess:ep': 1 });
});

test('con el ajedrez apagado, o con todos los Clásicos, sus 12 logros ni salen ni cuentan en el resumen del perfil', async (t) => {
  const { classics, services: { achievements, control }, people: [ana, leo] } = await start(t);
  classics.settle(chessMatch([player(ana, 'w'), player(leo, 'b')], { reason: 'mate', winners: [0] }));
  control.update(ana.id, { modes: { birds: false } });      // con Multiplica Birds, los de cálculo se siguen pudiendo conseguir
  const seen = () => { const { unlocked, total } = achievements.summary(ana.id), ids = achievements.list(ana.id).achievements.map(({ id }) => id); return { unlocked, total, chess: ids.filter((id) => id.startsWith('ajedrez-')).length, classics: ids.filter((id) => id.startsWith('clasicos-')).length, all: ids.length }; };
  const on = seen(); assert.equal(on.chess, 12); assert.equal(on.total, on.all);
  for (const [modes, classicsLeft] of [[{ classics: true, chess: false }, on.classics], [{ classics: false, chess: true }, 0], [{ classics: false, chess: false }, 0]]) {
    control.update(ana.id, { modes }); const now = seen();
    assert.deepEqual([now.chess, now.classics, now.total, now.all], [0, classicsLeft, on.total - 12 - (on.classics - classicsLeft) - (modes.classics ? 0 : ACHIEVEMENTS.filter(({ category }) => category === 'dibuja').length), now.total], JSON.stringify(modes));
    assert.ok(achievements.featured(ana.id, 50).every(({ id }) => !id.startsWith('ajedrez-')));
  }
  // con solo las cartas apagadas, los que únicamente se consiguen con ellas; los que suman todos los juegos se quedan
  control.update(ana.id, { modes: { classics: true, chess: true, cards: false } });
  assert.deepEqual(achievements.list(ana.id).achievements.map(({ id }) => id).filter((id) => id.startsWith('clasicos-')), ['clasicos-primera', 'clasicos-partidas', 'clasicos-ganar']);
  assert.deepEqual([seen().chess, seen().total], [12, on.total - 12]);
  control.update(ana.id, { modes: { classics: true, chess: true, cards: true } }); assert.deepEqual(seen(), on, 'y al encender vuelven');
});

test('las cartas no se mezclan: ni en «Mis partidas» ni en los números del perfil; y de ajedrez no se dice cuántas se han ganado', async (t) => {
  const { classics, user, people: [ana, leo] } = await start(t);
  classics.settle(chessMatch([player(ana, 'w'), player(leo, 'b')], { reason: 'mate', winners: [0] }));
  assert.deepEqual(classics.mine(user(ana)).last, []);
  assert.deepEqual(classics.records(ana.id), { played: 0, won: 0, calcRight: 0, bestCalcStreak: 0, chess: { games: 1, lessons: 0, mates: 0, takes: 0 } });
  assert.deepEqual(classics.records(leo.id), classics.records(ana.id), 'gane quien gane, dice lo mismo');
});

test('borrar la cuenta: lo suyo se va; quien jugó con ella conserva su partida, sin nombre. Y exportar no dice con quién', async (t) => {
  const { classics, chess, db, mine, services, people: [ana, leo] } = await start(t), game = chessMatch([player(ana, 'w'), player(leo, 'b')], { reason: 'adjourned', winners: [] });
  classics.settle(game); chess.learn(ana.id, 'torre', answersOf(JSON.parse(chess.content()).lessons[0].steps));
  const out = services.accountData.exportUser(ana.id), text = JSON.stringify(out);
  assert.equal(out.tables.chess_games.length, 1); assert.equal(out.tables.chess_learned.length, 1); assert.equal(out.tables.chess_games[0].moves, game.people[0].record.moves);
  assert.ok(!('rival_id' in out.tables.chess_games[0])); assert.ok(!text.includes(leo.username));
  services.accountData.deleteUser(ana.id);
  assert.deepEqual(services.accountData.remainingRows(ana.id), {});
  assert.equal(db.prepare('SELECT COUNT(*) FROM chess_learned').pluck().get(), 0);
  const [left, ...more] = mine(leo).games;
  assert.deepEqual([left.id, left.rival, left.result, more.length], [game.gameId, null, 'open', 0]);
  assert.ok(!JSON.stringify([mine(leo), chess.game(leo.id, game.gameId)]).includes(ana.username));
  // y si la cuenta se borra a mitad de la partida, la otra persona cobra y guarda la suya
  const eva = services.users.getById(leo.id), late = chessMatch([player(ana, 'w'), player(eva, 'b')], { reason: 'gone', winners: [1] });
  assert.ok(classics.settle(late).has(leo.id));
  assert.equal(mine(leo).games.find(({ id }) => id === late.gameId).rival, null);
});
