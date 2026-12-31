// Modo torneo: los premios (docs/TORNEO.md §11.1), lo que se guarda (§10.1) y los logros (§11.2). La entrada es la de EXAMPLES.result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestContext } from '../helpers.js';
import { EXAMPLES } from '../../public/dev/torneo-ejemplos.js';
import { ACHIEVEMENTS } from '../../server/data/achievements.js';
import { createPrizes } from '../../server/realtime/tournament-lib/prizes.js';
import { buildTournamentReport } from '../../server/realtime/tournament-lib/report.js';
import { mentionKey } from '../../server/services/tournaments.js';
import { CATALOG } from '../../shared/catalog.js';
import { TOURNAMENT_PRIZES as PRIZES } from '../../shared/torneo/online.js';

const NOON = Date.parse('2027-01-13T11:00:00Z'), HOUR = 3_600_000, DAY = 24 * HOUR;
let turn = 0;

/** Un servidor sin red, con su reloj, y `settle` como lo llama el torneo. */
async function setup(t, { teacher = true } = {}) {
  const env = await createTestContext();
  t.after(() => env.close());
  env.setNow(NOON);
  const host = env.createUser({ teacher });
  return { ...env, host, prizes: createPrizes({ ctx: env.ctx }), coinsOf: (user) => env.services.users.getWallet(user.id).coins, xpOf: (user) => env.services.users.getById(user.id).xp,
    counter: (user, key) => env.services.activity.getCounter(user.id, `torneo:${key}`), games: (user) => env.db.prepare('SELECT * FROM game_history WHERE user_id = ?').all(user.id) };
}

/** Una persona: por defecto, contesta 20 de 24, acierta 12 y juega las cinco rondas. */
const person = (id, user, { answered = 20, right = 12, asked = 24, difficulty = 2, crowd = 0, ...more } = {}) => ({
  id, userId: user?.id ?? null, name: user?.username ?? `Invitado ${id}`, isGuest: !user, here: true, lights: right + 2, duels: 5,
  answers: Array.from({ length: answered }, (_, i) => ({ correct: i < right, difficulty, crowd: i < crowd })), asked, answered, cup: null, rivalAnswered: null, comebacks: 0, notGivingUp: false,
  mention: { id: 'racha', arg: null }, seal: false, star: 3, rounds: 5, blank: asked - answered, home: { duels: 5, lights: right + 2, shape: 'gato', learned: 'Algo', ask: '¿Qué?' }, eventRewards: null, ...more,
});
const tournament = (env, more = {}) => {
  const now = env.ctx.now();
  return { kind: 'friends', title: '', hostId: env.host.id, packs: ['alfa'], difficulty: 2, pace: 'normal', lights: 90, shape: 'gato', stage: 2, colors: ['#17CFC0'], startedAt: now - 900_000 + (turn += 1), finishedAt: now, ...more };
};
const four = (env) => Array.from({ length: 4 }, () => env.createUser());
const BY_ANSWERS = { class: 12 * PRIZES.classCoins, friends: 12 * 5 };      // Media: 3 × 1,5 = 5 (redondeado)
const win = (people, id, cup = 'luna') => people.map((one) => (one.id === id ? { ...one, cup, rivalAnswered: 1 } : one));

test('un torneo de clase entero: cobra quien juega, los invitados ven lo suyo, y todo queda guardado', async (t) => {
  const env = await setup(t), { result } = EXAMPLES, made = new Map();
  const people = result.people.map((one) => { const user = one.isGuest ? null : env.createUser(); made.set(one.id, user); return { ...one, userId: user?.id ?? null }; });
  const out = env.prizes.settle({ ...result, tournament: { ...result.tournament, hostId: env.host.id }, people });
  assert.equal(out.size, people.length);
  for (const one of people) {
    const got = out.get(one.id), user = made.get(one.id), right = one.answers.filter(({ correct }) => correct).length;
    assert.deepEqual(got.stamp, { shape: result.tournament.shape, stage: result.tournament.stage, colors: result.tournament.colors, lights: result.tournament.lights, mention: one.mention, seal: one.seal, star: one.star < 0 ? null : one.star }, one.id);
    assert.deepEqual(got.home, one.home);
    if (one.isGuest) { assert.deepEqual([got.reason, got.finish, got.coins, got.xp, got.events, got.wallet], ['guest', false, 0, 0, null, null]); continue; }
    const finish = one.id !== 't11', cup = finish && one.cup;
    assert.deepEqual([got.finish, got.reason], finish ? [true, null] : [false, 'few-answers'], one.id);
    assert.equal(got.coins, right + (finish ? PRIZES.finishCoins : 0) + (cup ? PRIZES.cupCoins : 0), one.id);
    assert.equal(got.xp, right * PRIZES.classXp + (finish ? PRIZES.finishXp : 0));
    assert.deepEqual([got.cup, got.cupPaid, got.cupReason], [one.cup, Boolean(cup), null]);
    assert.equal(got.wallet.coins, env.coinsOf(user));
    const row = env.services.tournamentRecords.get(1, user.id);
    assert.deepEqual([row.cup, row.paid, row.lights, row.duels], [one.cup, cup ? 2 : finish ? 1 : 0, one.lights, one.duels]);
    const games = env.games(user);
    assert.equal(games.length, finish ? 1 : 0, 'una partida por torneo, y solo si se termina');
    if (finish) { const [game] = games; assert.deepEqual([game.mode, game.online, game.place, game.won, game.players, game.correct, game.score], ['tournament', 1, null, cup ? 1 : 0, 25, right, one.lights]); assert.deepEqual(Object.keys(JSON.parse(game.meta)), ['tournament', 'kind']); }
  }
  assert.equal(env.db.prepare('SELECT COUNT(*) FROM leaderboard_weekly WHERE points > 0').pluck().get(), 0, 'sin puntos semanales');
  assert.equal(env.db.prepare('SELECT COUNT(*) FROM online_matches').pluck().get(), 0);
  const stored = JSON.stringify([env.db.prepare('SELECT * FROM tournaments').all(), env.db.prepare('SELECT * FROM tournament_players').all()]);
  for (const { name } of people) assert.ok(!stored.includes(name), `la vitrina no guarda nombres: ${name}`);
  assert.ok(Number.isInteger(out.reportId));
});

test('con amigos, los aciertos pagan como en una partida; en clase, 1 moneda y 10 de experiencia', async (t) => {
  const env = await setup(t);
  for (const kind of ['friends', 'class']) {
    const users = four(env), people = users.map((user, i) => person(`t${i + 1}`, user)), out = env.prizes.settle({ tournament: tournament(env, { kind }), people, entries: [] });
    assert.equal(out.get('t1').coins, BY_ANSWERS[kind] + PRIZES.finishCoins, kind);
    assert.equal(out.reportId === null, kind === 'friends', 'el informe, solo en clase');
  }
});

test('«Acabar ya»: en la presentación no se paga ni se guarda nada; tras una pregunta, solo lo acertado', async (t) => {
  const env = await setup(t), users = four(env);
  const before = users.map(env.coinsOf), none = env.prizes.settle({ tournament: tournament(env, { kind: 'class' }), people: users.map((user, i) => person(`t${i + 1}`, user, { answered: 0, right: 0, asked: 0, rounds: 0, duels: 0 })), entries: [] });
  assert.deepEqual(users.map(env.coinsOf), before);
  assert.deepEqual([none.get('t1').coins, none.get('t1').finish, none.get('t1').reason, none.reportId], [0, false, 'cut-short', null]);
  assert.equal(env.db.prepare('SELECT COUNT(*) FROM tournaments').pluck().get(), 0, 'ni un cielo vacío en la espera de la clase');

  const one = env.prizes.settle({ tournament: tournament(env, { kind: 'class' }), people: users.map((user, i) => person(`t${i + 1}`, user, { answered: 1, right: i ? 1 : 0, asked: 1, rounds: 1, duels: 1, cup: i === 1 ? 'luna' : null, rivalAnswered: i === 1 ? 1 : null })), entries: [] });
  assert.deepEqual([one.get('t1').coins, one.get('t1').reason], [0, 'cut-short']);
  assert.deepEqual([one.get('t2').coins, one.get('t2').xp, one.get('t2').finish, one.get('t2').cupPaid], [1, 10, false, false]);
  assert.equal(env.games(users[1]).length, 0);
  for (const key of ['terminados', 'dias', 'duelos', 'copas']) assert.equal(env.counter(users[1], key), 0, key);
});

test('terminar pide dos rondas cerradas, seis respuestas y la mitad de lo preguntado', async (t) => {
  const env = await setup(t), cases = [
    [{ answered: 12, right: 0, asked: 24 }, true, null], [{ answered: 11, right: 0, asked: 24 }, false, 'few-answers'], [{ answered: 5, right: 5, asked: 5 }, false, 'few-answers'], [{ answered: 6, right: 6, asked: 6, rounds: 1 }, true, null],
  ];
  for (const [more, finish, reason] of cases) {
    const [a, b] = [env.createUser(), env.createUser()], out = env.prizes.settle({ tournament: tournament(env), people: [person('t1', a, more), person('t2', b)], entries: [] });
    assert.deepEqual([out.get('t1').finish, out.get('t1').reason], [finish, reason], JSON.stringify(more));
  }
  const short = env.prizes.settle({ tournament: tournament(env), people: [person('t1', env.createUser(), { rounds: 1 }), person('t2', env.createUser(), { rounds: 1 })], entries: [] });
  assert.equal(short.get('t1').reason, 'cut-short');
});

test('la copa vale aunque quien perdía se fuera después de jugar su parte', async (t) => {
  const env = await setup(t), users = four(env);
  const people = win(users.map((user, i) => person(`t${i + 1}`, user, { here: i < 1 })), 't1'), out = env.prizes.settle({ tournament: tournament(env), people, entries: [] });
  assert.deepEqual([out.get('t1').cup, out.get('t1').cupPaid, out.get('t1').cupReason], ['luna', true, null]);
  assert.equal(out.get('t1').coins, BY_ANSWERS.friends + PRIZES.finishCoins + PRIZES.cupCoins);
  assert.equal(out.get('t3').finish, true, 'y quien se fue cobra lo que jugó');
});

test('la copa que no vale: tres personas, o la final sin jugar', async (t) => {
  const env = await setup(t), notEnough = (people, more) => env.prizes.settle({ tournament: tournament(env, more), people, entries: [] }).get('t1');
  const three = four(env).map((user, i) => person(`t${i + 1}`, user, i === 3 ? { answered: 3, right: 1 } : {}));
  assert.deepEqual([notEnough(win(three, 't1')).cup, notEnough(win(three, 't1')).cupReason], [null, 'few-people']);
  const quiet = four(env).map((user, i) => person(`t${i + 1}`, user, i ? {} : { cup: 'luna', rivalAnswered: 0.4 })), got = notEnough(quiet);
  assert.deepEqual([got.cup, got.cupPaid, got.cupReason, got.finish], [null, false, 'few-people', true]);
  assert.equal(env.db.prepare('SELECT COUNT(*) FROM tournament_players WHERE cup IS NOT NULL').pluck().get(), 0);
});

test('tres invitados del mismo navegador: en clase la copa se guarda, pero ni paga ni suma', async (t) => {
  const env = await setup(t), user = env.createUser(), people = win([person('t1', user), ...['t2', 't3', 't4'].map((id) => person(id, null))], 't1');
  const got = env.prizes.settle({ tournament: tournament(env, { kind: 'class', title: '4.º B' }), people, entries: [] }).get('t1');
  assert.deepEqual([got.cup, got.cupPaid, got.cupReason, got.coins], ['luna', false, null, BY_ANSWERS.class + PRIZES.finishCoins]);
  assert.deepEqual([env.counter(user, 'copas'), env.counter(user, 'terminados')], [0, 1]);
  assert.equal(env.games(user)[0].won, 0);
  const two = win([person('t1', env.createUser()), person('t2', env.createUser()), person('t3', null), person('t4', null)], 't1');
  assert.equal(env.prizes.settle({ tournament: tournament(env, { kind: 'class' }), people: two, entries: [] }).get('t1').cupPaid, true, 'con dos cuentas, sí');
});

test('dos torneos seguidos con amigos: la segunda copa se guarda sin monedas; el cuarto torneo ya no paga terminar', async (t) => {
  const env = await setup(t), users = four(env), seen = [];
  const play = () => env.prizes.settle({ tournament: tournament(env), people: win(users.map((user, i) => person(`t${i + 1}`, user, { answered: 12, right: 2 })), 't1'), entries: [] }).get('t1');
  for (let i = 0; i < 4; i += 1) { seen.push(play()); env.advanceTime(HOUR); }
  assert.deepEqual(seen.map(({ coins }) => coins), [10 + 40 + 40, 10 + 40, 10 + 40, 10]);
  assert.deepEqual(seen.map(({ cup, cupPaid, cupReason, reason, finish }) => [cup, cupPaid, cupReason, reason, finish]), [
    ['luna', true, null, null, true], ['luna', false, 'day-cap', null, true], ['luna', false, 'day-cap', null, true], ['luna', false, 'day-cap', 'day-cap', true]]);
  assert.deepEqual(['copas', 'terminados', 'dias', 'duelos'].map((key) => env.counter(users[0], key)), [1, 3, 1, 15], 'lo que no paga no suma en los logros');
  assert.equal(env.games(users[0]).length, 4, 'las cuatro salen en el historial');
  env.advanceTime(DAY);
  assert.deepEqual([play().coins, env.counter(users[0], 'dias')], [90, 2], 'al día siguiente, otra vez');
});

test('en clase, dos copas al día; las de amigos se cuentan aparte', async (t) => {
  const env = await setup(t), users = four(env), paid = [];
  for (const kind of ['class', 'friends', 'class']) { paid.push(env.prizes.settle({ tournament: tournament(env, { kind }), people: win(users.map((user, i) => person(`t${i + 1}`, user)), 't1'), entries: [] }).get('t1').cupPaid); env.advanceTime(HOUR); }
  assert.deepEqual(paid, [true, true, true]);
});

test('el día cambia a medianoche de Madrid', async (t) => {
  const env = await setup(t), users = four(env), play = () => env.prizes.settle({ tournament: tournament(env), people: win(users.map((user, i) => person(`t${i + 1}`, user)), 't1'), entries: [] }).get('t1');
  env.setNow('2027-01-13T22:50:00Z');                 // 23:50
  assert.equal(play().cupPaid, true);
  env.setNow('2027-01-13T23:10:00Z');                 // 0:10 del 14
  assert.equal(play().cupPaid, true);
});

test('se cobra una sola vez: pedirlo dos veces, a la vez o tras un reinicio, da lo mismo', async (t) => {
  const env = await setup(t), users = four(env), result = { tournament: tournament(env, { kind: 'class', title: '4.º B' }), people: win(users.map((user, i) => person(`t${i + 1}`, user)), 't1'), entries: EXAMPLES.result.entries };
  const [first, second] = await Promise.all([0, 1].map(async () => env.prizes.settle(result))), coins = users.map(env.coinsOf), xp = users.map(env.xpOf);
  assert.strictEqual(second, first);
  const again = createPrizes({ ctx: env.ctx }).settle(result);                // otro proceso: ya no se acuerda de nada
  assert.deepEqual([users.map(env.coinsOf), users.map(env.xpOf)], [coins, xp], 'ni una moneda más');
  assert.equal(again.reportId, first.reportId);
  for (const id of ['t1', 't2']) for (const key of ['coins', 'xp', 'finish', 'cup', 'cupPaid']) assert.equal(again.get(id)[key], first.get(id)[key], `${id}.${key}`);
  for (const table of ['tournaments', 'class_reports']) assert.equal(env.db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get(), 1, table);
  assert.equal(env.games(users[0]).length, 1);
});

test('si a una persona le falla el cobro, las demás cobran; y a ella no le queda nada a medias', async (t) => {
  const env = await setup(t), users = four(env), { activity } = env.services, record = activity.recordGame;
  activity.recordGame = (game) => { if (game.userId === users[1].id) throw new Error('fallo de prueba'); return record(game); };
  const before = env.coinsOf(users[1]), out = env.prizes.settle({ tournament: tournament(env), people: users.map((user, i) => person(`t${i + 1}`, user)), entries: [] });
  activity.recordGame = record;
  assert.deepEqual([out.get('t1').finish, out.get('t3').finish, out.get('t2').finish, out.get('t2').coins], [true, true, false, 0]);
  assert.deepEqual([env.coinsOf(users[1]), env.counter(users[1], 'terminados'), env.services.tournamentRecords.get(1, users[1].id)], [before, 0, null]);
});

test('una cuenta borrada, o la de quien lo creó, no rompe el cobro', async (t) => {
  const env = await setup(t), users = four(env), given = tournament(env, { kind: 'class', title: '4.º B' }), people = users.map((user, i) => person(`t${i + 1}`, user));
  env.services.accountData.deleteUser(users[0].id);
  env.services.accountData.deleteUser(env.host.id);
  const out = env.prizes.settle({ tournament: given, people, entries: EXAMPLES.result.entries });
  assert.deepEqual([out.get('t1').coins, out.get('t2').finish, out.reportId], [0, true, null]);
  assert.deepEqual(env.db.prepare('SELECT host_user_id, title FROM tournaments').get(), { host_user_id: null, title: '' }, 'sin quien lo dirigía, el título no se guarda');
});

test('los logros: ocho, con sus contadores, y sus marcos y títulos con el primer nivel', async (t) => {
  const env = await setup(t), users = four(env), mine = ACHIEVEMENTS.filter(({ id }) => id.startsWith('torneo-'));
  assert.deepEqual(mine.map(({ id }) => id), ['torneo-1', 'torneo-dias', 'torneo-duelos', 'torneo-cielos', 'torneo-remontada', 'torneo-no-me-rindo', 'torneo-grada', 'torneo-copa']);
  const gifts = Object.entries(CATALOG).flatMap(([kind, items]) => items.filter(({ obtain }) => obtain.type === 'achievement' && String(obtain.value).startsWith('torneo-')).map((item) => `${kind}/${item.name}`));
  assert.deepEqual(gifts, ['frame/Cuerda de luz', 'frame/Cielo de luces', 'frame/Copa de luz', 'title/La voz de la grada', 'title/Nunca me rindo', 'title/Alma de torneo']);

  const people = win(users.map((user, i) => person(`t${i + 1}`, user, i ? {} : { duels: 30, comebacks: 2, notGivingUp: true, crowd: 9 })), 't1');
  const { events } = env.prizes.settle({ tournament: tournament(env), people, entries: [] }).get('t1');
  const got = events.achievements.map(({ id }) => id).filter((id) => id.startsWith('torneo-')).sort();
  assert.deepEqual(got, ['torneo-1', 'torneo-copa', 'torneo-duelos', 'torneo-no-me-rindo', 'torneo-remontada'], 'saltan en el mismo cobro');
  assert.deepEqual(['cielos', 'remontadas', 'grada', 'copas'].map((key) => env.counter(users[0], key)), [1, 2, 9, 1]);
  assert.ok(['copa-luz', 'cuerda'].every((id) => env.services.inventory.ownsItem(users[0].id, 'frame', id)) && env.services.inventory.ownsItem(users[0].id, 'title', 'nomerindo'), 'y sus premios, con ellos');
});

test('los aciertos en la grada suman aunque no se llegue a cobrar por terminar', async (t) => {
  const env = await setup(t), [a, b] = four(env);
  env.prizes.settle({ tournament: tournament(env, { stage: 1 }), people: [person('t1', a, { answered: 4, right: 3, crowd: 3 }), person('t2', b)], entries: [] });
  assert.deepEqual([env.counter(a, 'grada'), env.counter(a, 'terminados'), env.counter(b, 'cielos')], [3, 0, 0]);
});

// ───────── la Copa Galaxia (§24.8) ─────────

const inTeam = (people, ids, lead, share = 1) => people.map((one) => (ids.includes(one.id) ? { ...one, galaxy: { lead: one.id === lead, share } } : one));

test('la Copa Galaxia: veinte monedas a cada persona del equipo que gana, sin tocar lo demás, y la guarda quien lo llevaba', async (t) => {
  const env = await setup(t), { result } = EXAMPLES.galaxy, made = new Map();
  const people = result.people.map((one) => { const user = one.isGuest ? null : env.createUser(); made.set(one.id, user); return { ...one, userId: user?.id ?? null, eventRewards: null }; });
  const settle = (list) => env.prizes.settle({ ...result, tournament: { ...result.tournament, hostId: env.host.id, title: '4.º B' }, people: list }), out = settle(people);
  const plain = await setup(t), twins = new Map(people.map((one) => [one.id, one.isGuest ? null : plain.createUser()]));
  const without = plain.prizes.settle({ ...result, tournament: { ...result.tournament, hostId: plain.host.id }, people: people.map(({ galaxy, ...one }) => ({ ...one, userId: twins.get(one.id)?.id ?? null })) });
  const team = people.filter(({ galaxy }) => galaxy);
  assert.ok(team.length >= 4 && team.filter(({ galaxy }) => galaxy.lead).length === 1);
  for (const one of people) {
    const got = out.get(one.id), before = without.get(one.id), paid = one.galaxy && !one.isGuest && one.galaxy.share >= PRIZES.minAnswered;
    assert.equal(before.galaxy, undefined);
    assert.deepEqual(got.galaxy, one.galaxy ? { lead: one.galaxy.lead, coins: paid ? PRIZES.galaxyCoins : 0, reason: one.isGuest ? 'guest' : paid ? null : 'few-answers' } : undefined, one.id);
    assert.deepEqual([got.coins - (paid ? PRIZES.galaxyCoins : 0), got.xp, got.finish, got.reason, got.cup, got.cupPaid], [before.coins, before.xp, before.finish, before.reason, before.cup, before.cupPaid], one.id);
    if (one.isGuest) continue;
    const user = made.get(one.id), row = env.services.tournamentRecords.get(1, user.id);
    assert.deepEqual([row.galaxy, row.galaxy_paid], one.galaxy ? [one.galaxy.lead ? 2 : 1, paid ? 1 : 0] : [0, 0]);
    assert.deepEqual([env.counter(user, 'copas'), env.counter(user, 'grada')], [plain.counter(twins.get(one.id), 'copas'), plain.counter(twins.get(one.id), 'grada')], 'ni logro, ni misión');
    assert.deepEqual(env.games(user).map(({ won }) => won), plain.games(twins.get(one.id)).map(({ won }) => won), 'ganar la partida es ganar la copa');
    const cups = env.services.tournamentRecords.showcase(user.id).cups.map(({ cup }) => cup);
    assert.deepEqual(cups, [...(one.galaxy?.lead ? ['galaxia'] : []), ...(got.cup ? [got.cup] : [])]);
  }
  const before = team.filter(({ isGuest }) => !isGuest).map(({ id }) => env.coinsOf(made.get(id))), again = settle(people);
  assert.deepEqual(team.filter(({ isGuest }) => !isGuest).map(({ id }) => env.coinsOf(made.get(id))), before, 'pedirlo otra vez no paga');
  for (const { id, isGuest } of team) if (!isGuest) assert.deepEqual([again.get(id).galaxy, again.get(id).coins], [out.get(id).galaxy, out.get(id).coins], 'y dice lo mismo');
});

test('la Copa Galaxia se cobra una vez al día, aunque ya no se cobre por terminar, y sin haber terminado', async (t) => {
  const env = await setup(t), kids = four(env), klass = (people, more = {}) => env.prizes.settle({ tournament: tournament(env, { kind: 'class', title: '4.º B', ...more }), people, entries: [] }), all = kids.map((user, i) => person(`t${i + 1}`, user));
  for (let i = 0; i < PRIZES.finishPerDay; i++) klass(all);
  const [lead, mate, late, few] = kids, last = [...inTeam(all.slice(0, 2), ['t1', 't2'], 't1'), ...inTeam([person('t3', late, { answered: 5, right: 5, asked: 5, rounds: 0 })], ['t3'], 't1'), ...inTeam([all[3]], ['t4'], 't1', 0.4)], first = klass(last);
  assert.deepEqual([first.get('t1').reason, first.get('t1').coins, first.get('t1').galaxy], ['day-cap', 12 + PRIZES.galaxyCoins, { lead: true, coins: PRIZES.galaxyCoins, reason: null }], 'cuarto torneo de hoy: lo de la Copa Galaxia sí');
  assert.deepEqual([first.get('t3').finish, first.get('t3').coins, first.get('t3').galaxy.coins], [false, 5 + PRIZES.galaxyCoins, PRIZES.galaxyCoins], 'llegó para la Copa y contestó las cinco');
  assert.deepEqual(first.get('t4').galaxy, { lead: false, coins: 0, reason: 'few-answers' });
  const second = klass(inTeam(all, ['t1', 't2', 't4'], 't2'));
  assert.deepEqual([second.get('t1').galaxy, second.get('t2').galaxy], [{ lead: false, coins: 0, reason: 'day-cap' }, { lead: true, coins: 0, reason: 'day-cap' }]);
  assert.deepEqual(second.get('t4').galaxy, { lead: false, coins: PRIZES.galaxyCoins, reason: null }, 'antes no la había cobrado');
  const cups = (user) => env.services.tournamentRecords.showcase(user.id).cups.map(({ cup }) => cup);
  assert.deepEqual([cups(lead), cups(mate), cups(few)], [['galaxia'], ['galaxia'], []], 'cobrada o no, la guarda quien lo llevaba');
  env.advanceDays(1);
  assert.deepEqual(klass(inTeam(all, ['t1'], 't1')).get('t1').galaxy, { lead: true, coins: PRIZES.galaxyCoins, reason: null }, 'mañana, otra vez');
});

test('una cuenta borrada en el equipo que gana no rompe el cobro, y borrar la cuenta se lleva su copa', async (t) => {
  const env = await setup(t), kids = four(env), people = inTeam(kids.map((user, i) => person(`t${i + 1}`, user)), ['t1', 't2', 't3', 't4'], 't1');
  env.services.accountData.deleteUser(kids[3].id);
  const out = env.prizes.settle({ tournament: tournament(env, { kind: 'class', title: '4.º B' }), people, entries: [] });
  assert.deepEqual(['t1', 't2', 't3'].map((id) => out.get(id).galaxy.coins), [20, 20, 20]);
  assert.equal(out.get('t4').coins, 0);
  env.services.accountData.deleteUser(kids[0].id);
  assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM tournament_players WHERE galaxy = 2').get().n, 0);
});

test('el informe: por orden alfabético, sin puestos ni segundos, y solo en clase', () => {
  const { result } = EXAMPLES, describe = (ids) => ids.map((id) => ({ id, name: id, emoji: '🌍' })), report = buildTournamentReport(result, describe);
  assert.deepEqual([report.kind, report.title], ['tournament', 'Torneo · 4.º B']);
  assert.deepEqual(report.players.map(({ name }) => name), result.people.map(({ name }) => name).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })));
  for (const player of report.players) { assert.deepEqual(Object.keys(player), ['name', 'guest', 'userId', 'place', 'correct', 'answered', 'lights', 'blank', 'duels']); assert.equal(player.place, null); }
  assert.deepEqual(Object.keys(report.packs[0]), ['id', 'name']);
  assert.equal(buildTournamentReport({ ...result, tournament: { ...result.tournament, kind: 'friends' } }, describe), null);
});

test('una mención se guarda sin decir de quién habla', () => {
  assert.equal(mentionKey({ id: 'racha', arg: null }), 'racha');
  assert.equal(mentionKey({ id: 'luz', arg: 100 }), 'luz:100');
  assert.equal(mentionKey({ id: 'planeta', arg: 'custom:7' }), 'planeta:custom:7');
  for (const id of ['puente', 'igualado', 'duelo']) assert.equal(mentionKey({ id, arg: 't9' }), id);
});
