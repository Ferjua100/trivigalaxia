// Clásicos · los datos y los premios (docs/CLASICOS.md §8, §9 y §17.3): services/classics.js, llamado con partidas inventadas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../../shared/catalog.js';
import { ECONOMY } from '../../shared/constants.js';
import { makeOp } from '../../shared/clasicos/calculo.js';
import { BACKS, PRIZES } from '../../shared/clasicos/premios.js';
import { ACHIEVEMENTS, ACHIEVEMENTS_BY_ID } from '../../server/data/achievements.js';
import { createRng } from '../../server/lib/rng.js';
import { fullRoomTables, emptySavedRooms } from '../../server/lib/dbCopy.js';
import { createTestContext } from '../helpers.js';

const MIN = 60_000;
let games = 0;
/** Una persona de la partida, como la deja summary() del juego. */
const who = (user, seat, o = {}) => ({
  userId: user.id, seat, acts: 10, table: { counts: [], scores: [], rounds: [] }, moments: [], leftCards: 2, side: 0, calcBy: [0, 0, 0, 0, 0, 0], calc: null, ...o,
  counts: { calls: 0, caught: 0, doubts: 0, wildwins: 0, ...o.counts },
});
/** Operaciones bien, por curso, y las falladas. */
const sums = (calcBy, wrong = 0) => { const right = calcBy.reduce((a, b) => a + b, 0); return { calcBy, calc: { right, total: right + wrong, list: [], resisted: [] } }; };
const match = (people, o = {}) => ({ gameId: `partida-${++games}`, game: 'cards', variant: 'classic', endedAt: Date.now(), durationMs: 10 * MIN, reason: 'empty', winners: [0], people, ...o });

async function start(t, n = 3) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { classics, activity, users, control } = tc.services;
  return { ...tc, classics, control, people: Array.from({ length: n }, () => tc.createUser()), counter: (user, key) => activity.getCounter(user.id, key), coins: (user) => users.getById(user.id).coins, xp: (user) => users.getById(user.id).xp };
}
/** Lo que ha puesto en la cuenta la propia partida (los logros van aparte). */
const row = (db, user, gameId) => db.prepare('SELECT * FROM classic_games WHERE user_id = ? AND game_id = ?').get(user.id, gameId);

test('cobrar: acabar 10, ganar 40 más; y nadie cobra dos veces, tampoco si se corta entre medias', async (t) => {
  const { classics, db, people: [ana, beto, caro], coins, xp, counter, services } = await start(t);
  const game = match([who(ana, 0), who(beto, 1), who(caro, 2)]);
  // a mitad del reparto, a Beto le falla la base
  const { grant } = services.rewards;
  services.rewards.grant = (userId, ...rest) => { if (userId === beto.id) throw new Error('se ha cortado'); return grant(userId, ...rest); };
  const first = classics.settle(game);
  services.rewards.grant = grant;
  assert.deepEqual([...first.keys()], [ana.id, caro.id], 'los demás cobran');
  assert.equal(row(db, beto, game.gameId), undefined, 'y de Beto no queda nada a medias');
  assert.deepEqual(first.get(ana.id).paid, { play: true, win: true, why: null });
  assert.deepEqual(first.get(caro.id).paid, { play: true, win: false, why: null });

  const before = [coins(ana), xp(ana), coins(caro)];
  const again = classics.settle(game);
  assert.deepEqual([...again.keys()], [beto.id], 'la segunda vez, solo quien faltaba');
  assert.equal(classics.settle(game).size, 0);
  assert.deepEqual([coins(ana), xp(ana), coins(caro)], before);
  assert.deepEqual([row(db, ana, game.gameId), row(db, beto, game.gameId)].map((r) => [r.coins, r.xp, r.won, r.paid_win, r.players, r.left_cards]), [[50, 20, 1, 1, 3, 2], [10, 20, 0, 0, 3, 2]]);
  assert.deepEqual([counter(ana, 'cl:games'), counter(ana, 'cl:wins'), counter(ana, 'cl:cards:games'), counter(ana, 'cl:cards:wins'), counter(beto, 'cl:games'), counter(beto, 'cl:wins')], [1, 1, 1, 1, 1, 0]);
  assert.equal(db.prepare('SELECT COUNT(*) FROM game_history').pluck().get() + db.prepare('SELECT COUNT(*) FROM answer_stats').pluck().get(), 0, 'nada en lo del Trivial');
});

test('cobrar: partida corta, quien apenas juega, quien se va y quien se queda a solas', async (t) => {
  const { classics, db, people: [ana, beto, caro], counter } = await start(t);
  const short = classics.settle(match([who(ana, 0, sums([0, 0, 2, 0, 0, 0])), who(beto, 1), who(caro, 2)], { durationMs: 2 * MIN - 1 }));
  assert.deepEqual([...short.values()].map(({ paid }) => paid), Array(3).fill({ play: true, win: false, why: 'short' }), 'entre uno y dos minutos: unas pocas, y ganar no suma');
  assert.deepEqual([short.get(ana.id).rewards.coins, short.get(ana.id).rewards.xp, short.get(caro.id).rewards.coins, short.get(caro.id).rewards.xp], [4 + 9, 8 + 30, 4, 8], 'y lo de sus operaciones');
  assert.equal(counter(ana, 'cl:games'), 0, 'no cuenta como partida');
  db.prepare('UPDATE users SET xp = 90000000 WHERE id = ?').run(ana.id);      // sin niveles que subir, que también dan monedas
  const quick = match([who(ana, 0, sums([0, 0, 2, 0, 0, 0])), who(beto, 1), who(caro, 2)], { durationMs: MIN - 1 }), tiny = classics.settle(quick);
  assert.deepEqual([...tiny.values()].map(({ paid }) => paid), Array(3).fill({ play: false, win: false, why: 'tiny' }));
  assert.deepEqual([row(db, ana, quick.gameId).coins, row(db, caro, quick.gameId).coins], [9, 0], 'por debajo del minuto, solo las operaciones');
  assert.equal(classics.settle(match([who(ana, 0), who(beto, 1, { acts: 3 }), who(caro, 2)], { durationMs: MIN })).get(beto.id).paid.why, 'few');

  const few = classics.settle(match([who(ana, 0), who(beto, 1, { acts: 3 }), who(caro, 2)]));
  assert.deepEqual([few.get(ana.id).paid, few.get(beto.id).paid], [{ play: true, win: true, why: null }, { play: false, win: false, why: 'few' }]);
  const alone = classics.settle(match([who(ana, 0), who(beto, 1, { acts: 0 }), who(caro, 2, { acts: 2 })]));
  assert.deepEqual(alone.get(ana.id).paid, { play: true, win: false, why: 'rival' });
  assert.equal(counter(ana, 'cl:wins'), 1, 'y ganar sin nadie enfrente no es una victoria');

  // Beto se va a mitad: solo lo suyo. Al acabar, vuelve a venir en la lista y ya no cobra, pero vale como rival
  const game = match([who(ana, 0), who(beto, 1, { left: true, leftCards: null, ...sums([2, 0, 0, 0, 0, 0], 1) }), who(caro, 2, { left: true, acts: 0, leftCards: null })]);
  const gone = classics.settle({ ...game, reason: 'left', winners: [], people: [game.people[1]] });
  assert.deepEqual([gone.get(beto.id).paid, gone.get(beto.id).rewards.coins, gone.get(beto.id).rewards.xp], [{ play: false, win: false, why: null }, 6, 20]);
  assert.deepEqual([...classics.settle(game).keys()], [ana.id], 'quien se fue sin hacer nada no deja ni la fila');
  const left = row(db, beto, game.gameId);
  assert.deepEqual([left.reason, left.left_cards, left.won, left.calc_right, left.calc_total], ['left', null, 0, 2, 3]);
  assert.equal(row(db, ana, game.gameId).paid_win, 1);
  // a solas: nadie gana, pero lo jugado vale
  const solo = classics.settle(match([who(ana, 0), who(beto, 1, { left: true })], { reason: 'alone', winners: [] }));
  assert.deepEqual(solo.get(ana.id).paid, { play: true, win: false, why: null });
  // si el resumen falla, viene solo { acts: 0 }: ni rompe ni paga
  const broken = classics.settle(match([{ userId: ana.id, seat: 0, acts: 0 }, { userId: beto.id, seat: 1, acts: 0 }], { reason: 'broken', winners: [] }));
  assert.deepEqual(broken.get(ana.id).paid, { play: false, win: false, why: 'few' });
  assert.equal(classics.settle(match([{ ...who(ana, 0), userId: 99_999 }, { ...who(beto, 1), userId: null }])).size, 0, 'cuentas borradas');
});

test('topes: cinco victorias al día, 20 operaciones por partida, 20 «¿Y tú?» y 1500 monedas al día', async (t) => {
  const { classics, db, advanceDays, people, coins, services } = await start(t, 4), [ana, beto, caro, dani] = people;
  const play = (o) => classics.settle(match([who(ana, 0, o), who(beto, 1), who(caro, 2)]));
  for (let i = 0; i < 5; i++) assert.deepEqual(play().get(ana.id).paid, { play: true, win: true, why: null }, `victoria ${i + 1}`);
  assert.deepEqual(play().get(ana.id).paid, { play: true, win: false, why: 'wins' });
  assert.equal(services.activity.getCounter(ana.id, 'cl:wins'), 6, 'pero ganada está');

  db.prepare('UPDATE users SET xp = 90000000 WHERE id = ?').run(dani.id);      // sin niveles que subir, que también dan monedas
  // 24 operaciones: se pagan 20, las mejores (10 de 6.º y 10 de 4.º de las 14)
  const paidFor = (o) => { const game = match([who(dani, 1, o), who(beto, 0), who(caro, 2)]); classics.settle(game); const { coins: c, xp } = row(db, dani, game.gameId); return [c, xp]; };
  assert.deepEqual(paidFor({ side: 30, ...sums([0, 0, 0, 14, 0, 10]) }), [10 + 10 * 6 + 10 * 4.5, 20 + 10 * 20 + 10 * 15 + 20 * 5]);
  // las monedas con decimales se redondean al final, no una a una
  assert.deepEqual(paidFor(sums([0, 0, 3, 0, 0, 0])), [Math.round(10 + 3 * 4.5), 20 + 3 * 15]);

  db.prepare('UPDATE daily_state SET game_coins = ? WHERE user_id = ?').run(ECONOMY.dailyGameCoinCap - 7, dani.id);
  const before = coins(dani), capped = classics.settle(match([who(dani, 1), who(beto, 0), who(caro, 2)])).get(dani.id).rewards;
  assert.deepEqual([capped.coins, capped.coinsCapped, coins(dani) - before], [7, true, 7]);

  advanceDays(1);
  assert.equal(classics.settle(match([who(ana, 0), who(beto, 1), who(caro, 2)], { endedAt: Date.now() + 86_400_000 })).get(ana.id).paid.win, true, 'al día siguiente se vuelve a cobrar');
});

test('entre dos: cinco partidas y tres victorias al día con la misma persona, aunque haya alguien más parado', async (t) => {
  const { classics, db, people: [ana, beto, caro] } = await start(t);
  const two = (o = {}) => classics.settle(match([who(ana, 0), who(beto, 1), ...(o.third ? [who(caro, 2, { acts: 3 })] : [])], o.match));
  const seen = [];
  for (let i = 0; i < 6; i++) { const paid = two({ third: i % 2 === 1 }); seen.push([paid.get(ana.id).paid, paid.get(beto.id).paid]); }
  assert.deepEqual(seen.map(([a]) => [a.play, a.win, a.why]), [[true, true, null], [true, true, null], [true, true, null], [true, false, 'pair'], [true, false, 'pair'], [false, false, 'pair']]);
  assert.deepEqual(seen.map(([, b]) => [b.play, b.why]), [[true, null], [true, null], [true, null], [true, null], [true, null], [false, 'pair']]);
  assert.deepEqual(db.prepare('SELECT user_id, rival_id, games FROM classic_pairs ORDER BY user_id').raw().all(), [[ana.id, beto.id, 5], [beto.id, ana.id, 5]].sort((x, y) => x[0] - y[0]));
  // con una tercera que juega de verdad, el tope de dos no cuenta
  assert.deepEqual(classics.settle(match([who(ana, 0), who(beto, 1), who(caro, 2)])).get(ana.id).paid, { play: true, win: true, why: null });
  // y con otra persona, tampoco
  assert.deepEqual(classics.settle(match([who(ana, 0), who(caro, 1)])).get(ana.id).paid, { play: true, win: true, why: null });
  const tomorrow = classics.settle(match([who(ana, 0), who(beto, 1)], { endedAt: Date.now() + 86_400_000 }));
  assert.deepEqual(tomorrow.get(ana.id).paid, { play: true, win: true, why: null });
  assert.equal(db.prepare('SELECT COUNT(DISTINCT day) FROM classic_pairs').pluck().get(), 1, 'de los días de antes no se guarda con quién');
});

test('entre dos: las cortitas cuentan en las cinco del día, y las operaciones se pagan hasta sesenta', async (t) => {
  const { classics, db, people: [ana, beto, caro] } = await start(t);
  db.prepare('UPDATE users SET xp = 90000000').run();
  const two = (o, extra) => { const game = match([who(ana, 0, o), who(beto, 1)], extra), paid = classics.settle(game).get(ana.id).paid; return [row(db, ana, game.gameId).coins, paid.play, paid.why]; };
  for (let i = 0; i < 5; i++) assert.deepEqual(two({}, { durationMs: MIN }), [4, true, 'short']);
  assert.deepEqual([two({}, { durationMs: MIN }), two({})], [[0, false, 'pair'], [0, false, 'pair']], 'ni otra cortita ni una entera');
  // 20 de 6.º por partida: tres enteras y ni una más, tampoco yéndose a mitad ni con una tercera que apenas juega
  const twenty = sums([0, 0, 0, 0, 0, 20]);
  for (let i = 0; i < 3; i++) assert.equal(two(twenty)[0], 120);
  assert.deepEqual(two(twenty), [0, false, 'pair']);
  const table = [{ userId: ana.id, acts: 10 }, { userId: beto.id, acts: 10 }, { userId: caro.id, acts: 2 }], quit = match([who(ana, 0, { left: true, leftCards: null, ...twenty })], { reason: 'left', winners: [], table });
  classics.settle(quit); assert.equal(row(db, ana, quit.gameId).coins, 0);
  assert.equal(db.prepare('SELECT ops FROM classic_pairs WHERE user_id = ?').pluck().get(ana.id), PRIZES.pair.calcPerDay);
  // con más gente, o con otra persona, sí
  const three = match([who(ana, 0, twenty), who(beto, 1), who(caro, 2)]); classics.settle(three); assert.equal(row(db, ana, three.gameId).coins, 170);
  const other = match([who(ana, 0, twenty), who(caro, 1)]); classics.settle(other); assert.equal(row(db, ana, other.gameId).coins, 170);
});

test('«Mis partidas»: de una partida a puntos se guardan los puntos', async (t) => {
  const { classics, people: [ana, beto] } = await start(t, 2);
  classics.settle(match([who(ana, 0, { points: 48 }), who(beto, 1, { points: null })]));
  assert.equal(classics.mine(ana).last[0].points, 48); assert.equal(classics.mine(beto).last[0].points, null);
});

const op = (n, kinds, level, seed) => makeOp({ n, level, kinds }, createRng(seed));
const note = (o, ok, extra = {}) => ({ skill: o.skill, key: o.key, fact: o.fact ?? null, level: o.level, op: o, ok, late: false, ms: 1500, ...extra });

test('el cálculo: aciertos por tipo y curso, casillas con sus ocho últimas, racha y las que se resisten', async (t) => {
  const { classics, db, people: [ana], counter } = await start(t, 1);
  const seven = { kind: 'tablas', skill: 'tablas', a: 7, b: 8, text: '7 × 8', result: 56, key: '7x8', fact: '7x8', n: 6, level: 3, step: 2 };
  const divided = { kind: 'division', skill: 'division', a: 56, b: 7, text: '56 : 7', result: 8, key: '56:7', fact: '7x8', n: 8, level: 4, step: 2 };
  classics.noteCalc(ana.id, note(seven, false, { late: true, ms: 12_000 }));
  classics.noteCalc(ana.id, note(seven, false));
  assert.deepEqual(classics.againOf(ana.id), ['7x8']);
  classics.noteCalc(ana.id, note(seven, true));
  assert.equal(counter(ana, 'cl:calc:tamed'), 0);
  classics.noteCalc(ana.id, note(divided, true));
  classics.noteCalc(ana.id, note(seven, true));
  assert.deepEqual([classics.againOf(ana.id), counter(ana, 'cl:calc:tamed'), counter(ana, 'cl:calc:right'), counter(ana, 'cl:calc:streak')], [[], 1, 3, 3]);
  assert.deepEqual(db.prepare('SELECT skill, level, answers, correct, timeouts, total_ms FROM calc_stats ORDER BY skill').raw().all(), [['division', 4, 1, 1, 0, 1500], ['tablas', 3, 4, 2, 1, 16_500]]);
  assert.deepEqual(db.prepare('SELECT fact, answers, correct, recent FROM calc_facts').raw().all(), [['7x8', 5, 3, '00111']], 'la división suma en su casilla');
  for (let i = 0; i < 6; i++) classics.noteCalc(ana.id, note(seven, i > 0));
  assert.deepEqual(db.prepare('SELECT answers, correct, recent FROM calc_facts').raw().get(), [11, 8, '11011111'], 'las ocho últimas, la de ahora al final');
  assert.equal(counter(ana, 'cl:calc:streak'), 5);

  // la lista no crece sin fin, y se queda con las de ahora
  for (let i = 0; i < 70; i++) classics.noteCalc(ana.id, note({ ...seven, skill: 'suma', kind: 'suma', a: i, b: 1, text: `${i} + 1`, result: i + 1, key: `1+${i}`, fact: undefined }, false));
  assert.equal(db.prepare('SELECT COUNT(*) FROM calc_resisted').pluck().get(), 60);
  assert.equal(classics.againOf(ana.id).length, 12);
  assert.deepEqual([classics.noteSide(ana.id, false), classics.noteSide(ana.id, true)], [{ xp: 0 }, { xp: PRIZES.side.xp }]);
  for (let i = 1; i < PRIZES.side.perGame; i++) classics.noteSide(ana.id, true);
  assert.deepEqual([classics.noteSide(ana.id, true), counter(ana, 'cl:calc:side')], [{ xp: 0 }, 21], 'más de veinte por partida no dan experiencia, pero cuentan');
  classics.settle(match([who(ana, 0, { side: 21 })]));
  assert.equal(classics.noteSide(ana.id, true).xp, PRIZES.side.xp, 'en otra partida se empieza de cero');
});

test('por dónde va: se guarda, y al cambiar de curso se empieza de nuevo', async (t) => {
  const { classics, people: [ana], services } = await start(t, 1);
  assert.equal(classics.trackOf(ana.id, 3), null);
  classics.saveTrack(ana.id, { base: 2, level: 1, step: 3, run: 2 });
  assert.deepEqual(classics.trackOf(ana.id, 3), { base: 2, level: 1, step: 3 });
  assert.equal(classics.trackOf(ana.id, 6), null);
  services.users.setGrade(ana.id, 6);
  assert.equal(classics.trackOf(ana.id, 6), null);
  classics.saveTrack(ana.id, { base: 5, level: 5, step: 2, run: 0 });
  assert.equal(classics.trackOf(ana.id, 6).base, 5);
});

test('mis partidas y repasar: solo lo suyo, y repasar no toca nada más que su lista', async (t) => {
  const { classics, db, people: [ana, beto], services, counter } = await start(t);
  const hard = op(7, ['tablas'], 3, 'a');
  classics.noteCalc(ana.id, note(hard, false));
  classics.settle(match([who(ana, 0, sums([0, 0, 4, 0, 0, 0], 1)), who(beto, 1)], { variant: 'calc' }));
  const me = () => classics.mine(services.users.getById(ana.id));
  const { last, calc, games: played, backs, back } = me();
  assert.deepEqual(played, { cards: { played: 1, won: 1, bestCalcStreak: 0 } });
  assert.deepEqual([last.length, last[0].variant, last[0].won, last[0].leftCards, last[0].calcRight, last[0].calcTotal, last[0].players], [1, 'calc', true, 2, 4, 5, 2]);
  assert.ok(!Number.isNaN(Date.parse(last[0].endedAt)));
  assert.deepEqual([calc.right, calc.total, calc.resisted.map(({ key, text, result }) => [key, text, result])], [0, 1, [[hard.key, hard.text, hard.result]]]);
  assert.ok(calc.resisted[0].trick.length > 4);
  assert.equal(back, 'galaxia');
  assert.deepEqual(backs.map(({ id }) => id), BACKS.map(({ id }) => id));
  assert.deepEqual(backs.find(({ id }) => id === 'cometa'), { id: 'cometa', owned: false, howTo: 'Gana 20 partidas', progress: { value: 1, goal: 20 } });
  assert.deepEqual(backs.find(({ id }) => id === 'rayas').owned, true, 'por terminar la primera');

  const snapshot = () => [db.prepare('SELECT * FROM calc_stats').all(), db.prepare('SELECT * FROM calc_facts').all(), counter(ana, 'cl:calc:right'), counter(ana, 'cl:calc:tamed'), services.users.getById(ana.id).coins, services.users.getById(ana.id).xp];
  const before = snapshot(), answer = (value) => classics.review(ana.id, { key: hard.key, value });
  assert.deepEqual([answer(hard.result).gone, answer(hard.result + 1).right, answer(hard.result).gone], [false, false, false], 'un fallo corta la cuenta');
  const done = answer(hard.result);
  assert.deepEqual([done.right, done.result, done.gone], [true, hard.result, true]);
  assert.throws(() => answer(hard.result), { status: 404 });
  assert.throws(() => classics.review(beto.id, { key: hard.key, value: 1 }), { status: 404 }, 'la de otra persona no existe');
  assert.deepEqual(snapshot(), before);
  db.prepare("INSERT INTO calc_resisted VALUES (?, 'rara', '{\"text\":\"?\"}', 1, 0, 5)").run(ana.id);
  assert.equal(me().calc.resisted.every((x) => x.key !== 'rara' || x.trick), true, 'una que ya no se entiende no rompe la pantalla');
});

test('todo se puede conseguir: cada logro, cada reverso, los dos marcos y los tres títulos, jugando', async (t) => {
  const { classics, db, people, control, services, advanceDays } = await start(t, 3), [ana, beto, caro] = people;
  const all = () => services.achievements.list(ana.id).achievements.filter((a) => a.id.startsWith('clasicos-'));
  assert.equal(all().length, 15);
  // tablas elegidas en 6.º: ¿salen de verdad 40 casillas?
  const rnd = createRng('todas');
  for (let i = 0; i < 4000; i++) { const o = makeOp({ n: i % 10, level: 6, kinds: ['tablas', 'division'], tables: [2, 3, 4, 5, 6, 7, 8, 9, 10] }, rnd); if (o.fact) classics.noteCalc(ana.id, note(o, i % 9 !== 0)); }
  for (const [i, kinds] of [['suma'], ['resta'], ['dobles'], ['retos'], ['tablas'], ['division']].entries()) for (let j = 0; j < 80; j++) classics.noteCalc(ana.id, note(op(j % 10, kinds, 1 + (j % 6), `${i}-${j}`), true));
  for (let i = 0; i < 250; i++) classics.noteSide(ana.id, true);
  const team = [ana, beto, caro, ...Array.from({ length: 3 }, () => ({ id: null }))];
  for (let i = 0; i < 200; i++) {
    if (i % 40 === 39) advanceDays(1);
    classics.settle(match(team.map((user, seat) => who(user, seat, seat ? {} : { counts: { calls: 1, caught: 1, doubts: 1, wildwins: 1 }, ...sums([0, 0, 6, 0, 0, 0]) })), { winners: [i % 2] }));
  }
  assert.deepEqual(all().filter((a) => !a.completed).map((a) => [a.id, a.progress, a.target]), []);
  for (const def of ACHIEVEMENTS.filter((a) => a.id.startsWith('clasicos-'))) assert.ok(def.tiers.length === 1 || def.tiers.length === 3);
  const mine = classics.mine(services.users.getById(ana.id));
  assert.deepEqual(mine.backs.filter((b) => !b.owned), []);
  for (const { id } of BACKS) { assert.deepEqual(classics.chooseBack(ana.id, id), { back: id }); assert.equal(classics.backOf(ana.id), id); }
  const owned = (kind, id) => db.prepare('SELECT 1 FROM owned_items WHERE user_id = ? AND kind = ? AND item_id = ?').pluck().get(ana.id, kind, id);
  assert.deepEqual(['cuatro-colores', 'cuentas'].map((id) => owned('frame', id)), [1, 1]);
  assert.deepEqual(['lince', 'sin-borron', 'buena-mesa'].map((id) => owned('title', id)), [1, 1, 1]);
  for (const { achievement } of BACKS) assert.ok(achievement === null || ACHIEVEMENTS_BY_ID.has(achievement));
  assert.equal(Object.values(CATALOG).flat().filter((item) => String(item.obtain.value).startsWith('clasicos-')).length, 5);

  // apagado: se guardan, pero ni salen ni cuentan
  const before = services.achievements.summary(ana.id);
  control.update(ana.id, { modes: { classics: false } });
  assert.deepEqual(all().map(({ id }) => id).sort(), ['clasicos-calculo', 'clasicos-domar', 'clasicos-seguidas', 'clasicos-tablas'], 'los de cálculo también se consiguen en Multiplica Birds');
  control.update(ana.id, { modes: { classics: false, birds: false } });
  assert.equal(all().length, 0);
  assert.ok(!services.achievements.list(ana.id).categories.some(({ id }) => id === 'clasicos' || id === 'calculo'));
  assert.equal(services.achievements.summary(ana.id).total, before.total - 39 - ACHIEVEMENTS.filter((a) => a.category === 'birds').length + 1, 'los de Multiplica Birds (el oculto no se contaba), los 15 suyos, los 12 del ajedrez (con los dos de su torneo) y los 12 de dibujar, que también son de Clásicos');
  assert.ok(services.achievements.featured(ana.id, 50).every(({ id }) => !id.startsWith('clasicos')));
  assert.equal(classics.backOf(ana.id), 'dorado', 'su reverso sigue siendo suyo');
});

test('los reversos: el que no se tiene no se puede poner, y a una cuenta de profe se le abren todos', async (t) => {
  const { classics, people: [ana], services, createUser } = await start(t, 1);
  assert.throws(() => classics.chooseBack(ana.id, 'dorado'), { code: 'not_owned', status: 409 });
  assert.throws(() => classics.chooseBack(ana.id, 'invento'), { status: 404 });
  services.users.updateSettings(ana.id, { classicsBack: 'dorado' });
  assert.equal(classics.backOf(ana.id), 'galaxia', 'aunque lo ponga por los ajustes, se enseña el de siempre');
  assert.throws(() => services.users.updateSettings(ana.id, { classicsBack: 'invento' }), { code: 'validation' });
  const teacher = createUser({ teacher: true });
  assert.deepEqual(classics.chooseBack(teacher.id, 'dorado'), { back: 'dorado' });
  assert.equal(classics.backOf(teacher.id), 'dorado');
  services.users.setTeacher(teacher.id, false);
  assert.equal(classics.backOf(teacher.id), 'galaxia');
});

test('la cuenta: exportar no dice con quién ha jugado, borrarla lo borra todo, y las mesas guardadas no van en las copias', async (t) => {
  const { classics, db, people: [ana, beto], services } = await start(t);
  classics.noteCalc(ana.id, note(op(7, ['tablas'], 3, 'x'), false));
  classics.saveTrack(ana.id, { base: 3, level: 3, step: 2 });
  classics.settle(match([who(ana, 0), who(beto, 1)]));
  const { tables } = services.accountData.exportUser(ana.id);
  assert.deepEqual(Object.keys(tables).filter((name) => /^(classic|calc)_/.test(name)).sort(), ['calc_facts', 'calc_resisted', 'calc_stats', 'calc_track', 'classic_games', 'classic_pairs']);
  assert.equal(tables.classic_pairs.length, 1);
  assert.ok(!('rival_id' in tables.classic_pairs[0]));
  assert.ok(!JSON.stringify(tables).includes(beto.username));
  assert.equal(tables.classic_games.length, 1);

  let released = 0;
  const { tableRooms } = services;
  services.tableRooms = { ...tableRooms, releaseUser(id) { released = id; } };
  services.accountData.deleteUser(ana.id);
  services.tableRooms = tableRooms;
  assert.equal(released, ana.id);
  for (const table of ['classic_games', 'classic_pairs', 'calc_stats', 'calc_facts', 'calc_resisted', 'calc_track']) assert.equal(db.prepare(`SELECT COUNT(*) FROM ${table} WHERE user_id = ?`).pluck().get(ana.id), 0, table);
  assert.equal(db.prepare('SELECT COUNT(*) FROM classic_pairs').pluck().get(), 0, 'tampoco queda en la fila de su rival');
  assert.equal(db.prepare('SELECT COUNT(*) FROM classic_games').pluck().get(), 1);

  db.prepare("INSERT INTO classic_saved_tables (version, saved_at, state) VALUES (1, 1, '{\"nombre\":\"Beto\"}')").run();
  assert.deepEqual(fullRoomTables(db), ['classic_saved_tables']);
  assert.equal(emptySavedRooms(db), true);
  assert.equal(db.prepare('SELECT COUNT(*) FROM classic_saved_tables').pluck().get(), 0);
});

test('no se guarda más de lo que hace falta: 200 partidas por persona', async (t) => {
  const { classics, db, people: [ana, beto] } = await start(t);
  for (let i = 0; i < 205; i++) classics.settle(match([who(ana, 0), who(beto, 1)]));
  assert.equal(db.prepare('SELECT COUNT(*) FROM classic_games WHERE user_id = ?').pluck().get(ana.id), 200);
  assert.equal(db.prepare('SELECT game_id FROM classic_games WHERE user_id = ? ORDER BY id DESC LIMIT 1').pluck().get(ana.id), `partida-${games}`);
});

test('terminar una partida en Halloween da también a Suspiro, aunque haya sido corta; irse, no', async (t) => {
  const { classics, setNow, people: [ana, beto, caro] } = await start(t);
  setNow('2026-10-31T17:00:00Z');
  const at = { endedAt: Date.parse('2026-10-31T17:00:00Z') };
  assert.deepEqual((classics.settle(match([who(ana, 0), who(beto, 1)], at)).get(ana.id).rewards.guides ?? []).map((g) => g.id ?? g), ['suspiro']);
  const short = classics.settle(match([who(caro, 0, { left: true }), who(beto, 1)], { ...at, durationMs: 1000 }));
  assert.equal((short.get(caro.id).rewards.guides ?? []).length, 0);
  assert.equal((classics.settle(match([who(caro, 0), who(beto, 1)], { ...at, durationMs: 1000 })).get(caro.id).rewards.guides ?? []).length, 1);
});
