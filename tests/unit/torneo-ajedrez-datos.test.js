// Torneo de ajedrez · LOS DATOS (docs/TORNEO-AJEDREZ.md §9 y §12): premios, podio, vitrina, cuenta y limpieza, con torneos escritos a mano en la base
// (tests/torneo-ajedrez-datos-kit.js). Las listas y el REST, en torneo-ajedrez-datos-listas; por HTTP, en integration/torneo-ajedrez-datos-http.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS as IDS, PRIZES } from '../../shared/clasicos/ajedrez/torneo-online.js';
import { ACHIEVEMENTS } from '../../server/data/achievements.js';
import { COUNTERS, createPrizes } from '../../server/realtime/tournament-chess-lib/prizes.js';
import { createTestContext } from '../helpers.js';
import { TINY, classOf8, friendsOf4, writer } from '../torneo-ajedrez-datos-kit.js';
import { stateProblems } from '../torneo-ajedrez-forma.js';
import { EXAMPLES } from '../../public/dev/torneo-ajedrez-ejemplos.js';

const DAY = 86_400_000;
async function start(t, n = 8) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const people = Array.from({ length: n }, () => tc.createUser()), teacher = tc.createUser({ teacher: true });
  const group = tc.services.groups.create(teacher.id, { name: '3.º B' });
  const user = (who) => tc.services.users.getById(who.id);
  const rows = (id) => tc.db.prepare('SELECT user_id AS id, place, paid, finished_at AS at FROM chess_tournament_players WHERE tournament_id = ? ORDER BY user_id').all(id);
  /** Lo que ha entrado en su monedero por el torneo, sin lo que den un nivel o un logro. */
  const earned = (who) => tc.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND currency = 'coins' AND reason = ?").pluck().get(who.id, PRIZES.reason);
  return { ...tc, people, teacher, group, w: () => writer(tc.db, tc.ctx.now() - 3_600_000), prizes: createPrizes({ ctx: tc.ctx }), records: tc.services.chessTournamentRecords, user, rows, earned,
    counter: (who, key) => tc.services.activity.getCounter(who.id, key), tiers: (who) => Object.fromEntries(tc.services.achievements.tiersOf(who.id).filter(({ id }) => Object.values(IDS).includes(id)).map(({ id, tier }) => [id, tier])) };
}
const FINISH = { coins: PRIZES.finishCoins, xp: PRIZES.finishXp, finish: true, cup: false, place: null, why: null };
const NOTHING = { coins: 0, xp: 0, finish: false, cup: false, place: null, why: 'games' };

test('el servicio se llama chessTournamentRecords (chessTournaments es el hub de los abiertos), y los dos logros son los del contrato', async (t) => {
  const { services } = await start(t, 0);
  assert.equal(typeof services.chessTournamentRecords.read, 'function');
  assert.ok(services.chessTournaments.rooms instanceof Map, 'el hub sigue en su sitio');
  const mine = ACHIEVEMENTS.filter(({ id }) => Object.values(IDS).includes(id));
  assert.deepEqual(mine.map(({ id, name, category, modes, tiers }) => [id, name, category, modes, tiers.map(({ target }) => target)]),
    [['ajedrez-torneo', 'De torneo en torneo', 'ajedrez', ['classics', 'chess'], [1, 3, 10]], ['ajedrez-copa', 'Copa de Ajedrez', 'ajedrez', ['classics', 'chess'], [1]]]);
  for (const { desc, tiers } of mine) for (const { target } of tiers) assert.doesNotMatch(desc(target), /suizo|elimina|derrota|trofeo|reina/i);
});

test('un torneo de clase entero: el podio sale de la base, cada cual cobra lo suyo una sola vez y queda apuntado', async (t) => {
  const { ctx, people, teacher, group, w, prizes, records, user, rows, earned, counter, tiers, db } = await start(t), [a, b, c, d, e, f, g, h] = people;
  const { id, expect } = classOf8(w(), people, { host: teacher, group, title: 'Torneo de invierno' });
  assert.deepEqual(records.podium(records.read(id)), expect, 'la final la ganó c; la semifinal de c y e la decidió la cortita');
  assert.deepEqual([...records.realGames(records.read(id)).values()], [5, 5, 5, 5, 5, 5, 5, 5], 'las cortitas no cuentan');
  const xpBefore = people.map((p) => user(p).xp);
  const paid = prizes.pay(id);
  assert.deepEqual(paid.get(c.id), { coins: PRIZES.finishCoins + PRIZES.cupCoins, xp: PRIZES.finishXp, finish: true, cup: true, place: 1, why: null });
  assert.deepEqual(paid.get(a.id), { ...FINISH, place: 2 }, 'la plata no da monedas de más');
  assert.deepEqual([paid.get(g.id), paid.get(e.id)], [{ ...FINISH, place: 3 }, { ...FINISH, place: 3 }], 'dos bronces');
  for (const who of [b, d, f, h]) assert.deepEqual(paid.get(who.id), FINISH);
  assert.equal(paid.has(teacher.id), false, 'quien lo lleva no juega');
  assert.deepEqual([...paid.keys()].sort(), people.map((p) => p.id).sort());
  // la forma es la de `you.prize` de los ejemplos
  const example = structuredClone(Object.values(EXAMPLES).find((m) => m.you?.prize));
  for (const prize of paid.values()) { example.you.prize = prize; assert.deepEqual(stateProblems(example), []); }
  people.forEach((p, i) => { assert.equal(earned(p), paid.get(p.id).coins); assert.equal(user(p).xp - xpBefore[i], PRIZES.finishXp); });
  assert.deepEqual(rows(id).map(({ place, paid: n }) => [place, n]), [[2, 1], [null, 1], [1, 2], [null, 1], [3, 1], [null, 1], [3, 1], [null, 1]]);
  assert.ok(rows(id).every(({ at }) => at === ctx.now() || Math.abs(at - ctx.now()) < 5000));
  // logros: «De torneo en torneo» para todo el mundo; «Copa de Ajedrez», solo para quien gana
  assert.deepEqual([counter(c, COUNTERS.finish), counter(c, COUNTERS.cup), counter(a, COUNTERS.finish), counter(a, COUNTERS.cup)], [1, 1, 1, 0]);
  assert.deepEqual([tiers(c), tiers(a)], [{ [IDS.finish]: 1, [IDS.cup]: 1 }, { [IDS.finish]: 1 }]);
  assert.deepEqual(paid.rewards.get(c.id).achievements.map((x) => x.id).filter((x) => Object.values(IDS).includes(x)).sort(), [IDS.cup, IDS.finish].sort(), 'el logro llega con el premio, para enseñarlo');
  assert.equal(db.prepare('SELECT COUNT(*) FROM game_history').pluck().get(), 0, 'el torneo no se apunta como otra partida');
  assert.deepEqual(db.prepare("SELECT state, finished_at FROM chess_tournaments WHERE id = ?").get(id), { state: 'playing', finished_at: null }, 'cerrar el torneo es cosa de quien lo lleva (store.js)');

  // pedirlo otra vez, ahora o tras un reinicio (otro createPrizes, sin memoria): lo mismo, y ni una moneda más
  const coins = () => people.map((p) => [user(p).coins, user(p).xp, counter(p, COUNTERS.finish), counter(p, COUNTERS.cup)]), was = coins();
  assert.equal(prizes.pay(id), paid);
  const again = createPrizes({ ctx }).pay(id);
  assert.deepEqual([...again].sort(), [...paid].sort());
  assert.equal(again.rewards.size, 0);
  assert.deepEqual(coins(), was);
  assert.deepEqual(createPrizes({ ctx }).shown(id, c.id), paid.get(c.id));
  assert.equal(createPrizes({ ctx }).shown(id, teacher.id), null);
  assert.equal(createPrizes({ ctx }).pay(999_999).size, 0, 'un torneo que no existe no paga a nadie, y no rompe');
});

test('el podio que ya enseñó el torneo manda; sin final, ni Copa ni medallas, y lo de terminar se paga igual', async (t) => {
  const { people, teacher, group, w, prizes, records, rows } = await start(t), [a, b, c, d, e, , g, h] = people;
  // faltó quien se ganó una semifinal y jugó otra persona: el torneo dice que también tiene su bronce (medals() con `missed`)
  const one = classOf8(w(), people, { host: teacher, group });
  const paid = prizes.pay(one.id, { champion: c.id, silver: a.id, bronze: [g.id, e.id, h.id] });
  assert.deepEqual([c, a, g, e, h, b].map((who) => paid.get(who.id).place), [1, 2, 3, 3, 3, null]);
  // … y de la base sale lo mismo si `missed` lo lleva la columna `cup`
  const two = classOf8(w(), people, { host: teacher, group });
  w().set(two.id, { cup: { semis: [[a.id, g.id], [c.id, e.id]], final: [a.id, c.id], minutes: 10, missed: [h.id] } });
  assert.deepEqual(records.podium(records.read(two.id)), { champion: c.id, silver: a.id, bronze: [g.id, e.id, h.id] });
  // «Terminar sin final»
  const three = classOf8(w(), people, { host: teacher, group });
  const stopped = prizes.pay(three.id, { champion: null });
  assert.ok([...stopped.values()].every((prize) => prize.place === null && prize.cup === false && prize.finish));
  assert.ok(rows(three.id).every(({ place }) => place === null));
  assert.equal(stopped.get(d.id).coins, PRIZES.finishCoins);
});

test('si el torneo ya ha apuntado el podio (y la hora) al enseñarlo, vale ese, y se paga igual: la marca de haber cobrado es `paid`', async (t) => {
  const { ctx, db, people, teacher, group, w, prizes, rows, earned, counter } = await start(t), [a, b, c, , e, , g] = people;
  const { id } = classOf8(w(), people, { host: teacher, group });
  // una semifinal se decidió sin jugarla y el podio no es el que sale de las partidas: gana a, plata b, bronce c
  const place = db.prepare('UPDATE chess_tournament_players SET place = ?, finished_at = ? WHERE tournament_id = ? AND user_id = ?');
  for (const [who, n] of [[a, 1], [b, 2], [c, 3]]) place.run(n, ctx.now(), id, who.id);
  const paid = prizes.pay(id);
  assert.deepEqual([a, b, c, e, g].map((who) => [paid.get(who.id).place, paid.get(who.id).coins]), [[1, 80], [2, 40], [3, 40], [null, 40], [null, 40]]);
  assert.deepEqual([earned(a), earned(b), earned(c), counter(a, COUNTERS.cup), counter(c, COUNTERS.cup)], [80, 40, 40, 1, 0]);
  assert.deepEqual(rows(id).map(({ place: n, paid: m }) => [n, m]).slice(0, 3), [[1, 2], [2, 1], [3, 1]]);
  createPrizes({ ctx }).pay(id); prizes.pay(id);
  assert.deepEqual([earned(a), earned(b), earned(e)], [80, 40, 40]);
});

test('a quien no cobró nada se le puede volver a mirar, y sigue sin haber nada que repetir', async (t) => {
  const { ctx, people, w, rows, earned, counter } = await start(t, 4), [a] = people;
  const { id } = friendsOf4(w(), people, { moves: TINY });
  for (let i = 0; i < 3; i++) assert.deepEqual(createPrizes({ ctx }).pay(id).get(a.id), { ...NOTHING, place: 1 });
  assert.deepEqual([earned(a), counter(a, COUNTERS.finish), counter(a, COUNTERS.cup), rows(id).map(({ paid }) => paid)], [0, 0, 0, [0, 0, 0, 0]]);
});

test('quién gana, sacado de la base: la partida, la cortita con los colores al revés, o quien llegó por delante; y sin final acabada, nadie', async (t) => {
  const { people, w, records } = await start(t, 4), [a, b, c, d] = people, W = w();
  const make = (final, short) => {
    const id = W.tour({ kind: 'friends', mode: 'today', rounds: 3, round: 4, cup: { semis: null, final: [b.id, a.id], minutes: 5, missed: [] } });
    W.join(id, people);
    W.game(id, 1, 1, a, b, 'w'); W.game(id, 1, 2, c, d, 'w'); W.game(id, 2, 1, c, a, 'b'); W.game(id, 2, 2, b, d, 'w'); W.game(id, 3, 1, a, d, 'w'); W.game(id, 3, 2, b, c, 'w');
    if (final) W.game(id, 4, 1, b, a, final, { cup: 'final' });
    if (short) W.short(id, 4, 1, a, b, short);
    W.game(id, 4, 2, d, c, 'b');
    return records.podium(records.read(id));
  };
  assert.deepEqual(make('w'), { champion: b.id, silver: a.id, bronze: [c.id] });
  assert.deepEqual(make('b'), { champion: a.id, silver: b.id, bronze: [c.id] });
  assert.deepEqual(make('draw', 'w'), { champion: a.id, silver: b.id, bronze: [c.id] }, 'en la cortita, blancas es quien llevaba negras');
  assert.deepEqual(make('draw', 'b'), { champion: b.id, silver: a.id, bronze: [c.id] });
  assert.deepEqual(make('draw', 'draw'), { champion: b.id, silver: a.id, bronze: [c.id] }, 'tablas dos veces: quien va primero en la columna `cup`, que llegó por delante');
  const none = { champion: null, silver: null, bronze: [] };
  assert.deepEqual([make(null), make('draw'), make('draw', 'playing'), make('saved')], [none, none, none, none]);
  // un cuadro mal escrito no rompe nada: es como si no lo hubiera
  const id = W.tour({ round: 1 }); W.join(id, people); W.game(id, 1, 1, a, b, 'w');
  for (const cup of ['{', '[]', { final: [a.id, a.id] }, { final: [a.id, 'x'] }, { semis: [[a.id, b.id]], final: null }]) { W.set(id, { cup }); assert.deepEqual(records.podium(records.read(id)), none); }
});

test('solo cobra quien ha jugado dos partidas de verdad; y la Copa, si lo han hecho cuatro personas. La Copa se guarda igual', async (t) => {
  const { people, w, prizes, rows, earned, tiers, counter, records } = await start(t, 8), [a, b, c, d, e, f, g, h] = people;
  // cuatro amigos que se rinden en la primera jugada: tres minutos de torneo y ni una moneda
  const tiny = friendsOf4(w(), [a, b, c, d], { moves: TINY });
  const paid = prizes.pay(tiny.id);
  assert.deepEqual(paid.get(a.id), { ...NOTHING, place: 1 });
  assert.deepEqual([paid.get(b.id), paid.get(c.id), paid.get(d.id)], [{ ...NOTHING, place: 2 }, { ...NOTHING, place: 3 }, NOTHING]);
  assert.deepEqual(rows(tiny.id).map(({ place, paid: n }) => [place, n]), [[1, 0], [2, 0], [3, 0], [null, 0]]);
  assert.deepEqual([earned(a), tiers(a), counter(a, COUNTERS.cup)], [0, {}, 0], 'ni logro: no ha sido un torneo de verdad');
  // partidas largas en jugadas pero de menos de dos minutos: tampoco
  const quick = friendsOf4(w(), [e, f, g, h], { minutes: 1 });
  assert.deepEqual(prizes.pay(quick.id).get(e.id), { ...NOTHING, place: 1 });
  // de verdad han jugado tres (d casi no mueve): cada cual cobra lo de terminar, y la Copa no paga
  const W = w(), id = W.tour({ kind: 'friends', mode: 'today', rounds: 3, round: 4, cup: { semis: null, final: [a.id, b.id], minutes: 5, missed: [] } });
  W.join(id, [a, b, c, d]);
  W.game(id, 1, 1, a, b, 'w'); W.game(id, 1, 2, c, d, 'w', { moves: TINY }); W.game(id, 2, 1, c, a, 'b'); W.game(id, 2, 2, b, d, 'w', { moves: TINY });
  W.game(id, 3, 1, a, d, 'w', { moves: TINY }); W.game(id, 3, 2, b, c, 'w'); W.game(id, 4, 1, b, a, 'b', { cup: 'final' }); W.game(id, 4, 2, d, c, 'b', { moves: TINY });
  assert.deepEqual([...records.realGames(records.read(id)).values()], [3, 3, 2, 0]);
  const few = prizes.pay(id);
  assert.deepEqual(few.get(a.id), { ...FINISH, place: 1, why: 'people' });
  assert.deepEqual([few.get(b.id), few.get(c.id), few.get(d.id)], [{ ...FINISH, place: 2 }, { ...FINISH, place: 3 }, NOTHING]);
  assert.deepEqual([earned(a), counter(a, COUNTERS.finish), counter(a, COUNTERS.cup), tiers(a)], [PRIZES.finishCoins, 1, 0, { [IDS.finish]: 1 }]);
  // con 7 jugadas propias de 4 vale; una partida a medias o guardada no cuenta
  const seven = 'e2e4e7e5g1f3b8c6f1c4f8c5c2c3', W2 = w(), id2 = W2.tour({ round: 2 });
  W2.join(id2, [a, b]); W2.game(id2, 1, 1, a, b, 'w', { moves: seven }); W2.game(id2, 2, 1, b, a, 'saved');
  assert.deepEqual([...records.realGames(records.read(id2)).values()], [1, 0], '7 medias jugadas: 4 de blancas y 3 de negras');
});

test('topes del día: tres torneos cobrados, y dos Copas en clase (una con amigos). Al día siguiente, otra vez', async (t) => {
  const { people, teacher, group, w, prizes, earned, counter, advanceDays, rows } = await start(t), [a, b, c] = people, o = { host: teacher, group };
  const pay = () => prizes.pay(classOf8(w(), people, o).id);
  assert.deepEqual([1, 2, 3, 4].map(() => pay().get(c.id)), [
    { coins: 80, xp: 60, finish: true, cup: true, place: 1, why: null }, { coins: 80, xp: 60, finish: true, cup: true, place: 1, why: null },
    { coins: 40, xp: 60, finish: true, cup: false, place: 1, why: 'day' }, { coins: 0, xp: 0, finish: true, cup: false, place: 1, why: 'day' }]);
  assert.deepEqual([earned(c), earned(a), earned(b)], [200, 120, 120]);
  assert.deepEqual([counter(c, COUNTERS.finish), counter(c, COUNTERS.cup)], [3, 3], 'la tercera Copa cuenta aunque ya no pague; el torneo que no se cobra, no');
  advanceDays(1);
  const next = classOf8(w(), people, o);
  assert.equal(prizes.pay(next.id).get(c.id).coins, 80);
  assert.deepEqual(rows(next.id).find(({ id }) => id === c.id).paid, 2);
  // con amigos, una Copa al día (y las de clase no gastan las de amigos)
  const four = people.slice(0, 4), first = prizes.pay(friendsOf4(w(), four).id), second = prizes.pay(friendsOf4(w(), four).id);
  assert.deepEqual([first.get(a.id), second.get(a.id)], [{ coins: 80, xp: 60, finish: true, cup: true, place: 1, why: null }, { coins: 40, xp: 60, finish: true, cup: false, place: 1, why: 'day' }]);
});

test('si a alguien no se le puede pagar, a los demás sí; y al repetir cobra solo quien faltaba', async (t) => {
  const { ctx, people, teacher, group, w, prizes, earned, rows, services } = await start(t), [a, , c] = people;
  const { id } = classOf8(w(), people, { host: teacher, group }), { grant } = services.rewards;
  services.rewards.grant = (userId, ...rest) => { if (userId === c.id) throw new Error('se ha cortado'); return grant(userId, ...rest); };
  const cut = prizes.pay(id);
  services.rewards.grant = grant;
  assert.deepEqual([cut.has(c.id), cut.get(a.id).coins, earned(c), earned(a), rows(id).find((row) => row.id === c.id).at], [false, 40, 0, 40, null], 'ni fila cerrada ni monedas: va todo junto');
  const again = prizes.pay(id);
  assert.deepEqual([again.get(c.id).coins, again.get(a.id).coins, earned(c), earned(a), again.rewards.has(a.id)], [80, 40, 80, 40, false]);
  assert.equal(createPrizes({ ctx }).pay(id).rewards.size, 0);
  assert.equal(earned(c), 80);
});

test('la vitrina: la Copa y las medallas, para su dueño con su clase; para los demás, solo la Copa y el mes', async (t) => {
  const { ctx, people, teacher, group, w, prizes, services, advanceDays } = await start(t), [a, b, c] = people, { tournamentRecords, profile, groups } = services;
  assert.deepEqual(tournamentRecords.showcase(c.id), { cups: [], chess: [], stamps: [], next: null });
  const shelf = (who) => tournamentRecords.showcase(who.id).cups;
  prizes.pay(classOf8(w(), people, { host: teacher, group, title: 'Torneo de invierno' }).id);
  advanceDays(40);
  prizes.pay(classOf8(w(), people, { host: teacher, group: null, title: 'Con código' }).id);
  prizes.pay(friendsOf4(w(), [a, b, c, people[3]]).id);
  const month = (at) => ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', month: 'numeric' }).format(at)) - 1];
  const year = (at) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric' }).format(at), now = ctx.now(), then = now - 40 * DAY;
  const text = (at) => `${month(at)}${year(at) === year(now) ? '' : ` de ${year(at)}`}`;
  const mine = tournamentRecords.showcase(c.id).chess;
  assert.deepEqual(mine.map(({ place, month: m, title }) => [place, m, title]), [[3, text(now), 'Con amigos'], [1, text(now), 'Con código'], [1, text(then), '3.º B']], 'lo último, primero; la clase, antes que el título');
  assert.ok(mine.every(({ at }) => !Number.isNaN(Date.parse(at))));
  // la Copa va, además, entre las demás copas: con su clase y el mes. Las medallas, no
  assert.deepEqual(shelf(c), [{ cup: 'ajedrez', title: 'Con código', day: text(now) }, { cup: 'ajedrez', title: '3.º B', day: text(then) }]);
  assert.deepEqual([shelf(a), shelf(b)], [[{ cup: 'ajedrez', title: 'Con amigos', day: text(now) }], []], 'a ganó la de amigos; b solo tiene medallas');
  assert.deepEqual(tournamentRecords.showcase(a.id).chess.map(({ place }) => place), [1, 2, 2]);
  assert.deepEqual(tournamentRecords.showcase(people[7].id).chess, [], 'sin Copa ni medalla no hay nada que poner');
  assert.deepEqual(tournamentRecords.showcase(c.id, '5-5').chess, [], 'solo en la primera página');
  // los demás
  assert.deepEqual(profile.get(b, c.username).tournamentCups, [{ cup: 'ajedrez', month: month(now) }, { cup: 'ajedrez', month: month(then) }]);
  assert.deepEqual(profile.get(c, a.username).tournamentCups, [{ cup: 'ajedrez', month: month(now) }], 'la plata no se enseña a nadie más');
  assert.doesNotMatch(JSON.stringify(profile.get(b, c.username)), /3\.º B|invierno|Con código/);
  // se borra la clase: quien jugó conserva su Copa, ya sin su nombre
  groups.remove(teacher.id, group.id);
  assert.deepEqual(tournamentRecords.showcase(c.id).chess.map(({ place, title }) => [place, title]), [[3, 'Con amigos'], [1, 'Con código'], [1, 'Torneo de invierno']]);
});

test('la cuenta: se exporta lo suyo sin el número de nadie más, y al borrarla el rival conserva su punto', async (t) => {
  const { people, teacher, group, w, prizes, records, services, db } = await start(t), [a, b, c] = people, { accountData } = services;
  const { id } = classOf8(w(), people, { host: teacher, group, title: 'Torneo de invierno', live: { code: 'KM7RT', phase: 'ceremony' } });
  prizes.pay(id);
  const out = accountData.exportUser(c.id).tables;
  assert.deepEqual(out.chess_tournament_players.map(({ tournament_id, user_id, place, paid }) => [tournament_id, user_id, place, paid]), [[id, c.id, 1, 2]]);
  assert.equal(out.chess_tournament_games.length, 6, 'sus cinco partidas y la cortita');
  for (const row of out.chess_tournament_games) {
    assert.deepEqual([row.white_id, row.black_id].filter((x) => x !== null), [c.id], 'el número de la otra persona sale null');
    assert.equal('extra' in row, false);
  }
  assert.equal(out.chess_tournaments, undefined, 'el torneo es de quien lo montó');
  // quien lo montó: su torneo, sin el cuadro ni lo abierto (llevan números de cuenta de su alumnado), y ninguna partida
  const hers = accountData.exportUser(teacher.id).tables;
  assert.deepEqual(hers.chess_tournaments.map(({ id: n, title, host_user_id, cup, live }) => [n, title, host_user_id, cup, live]), [[id, 'Torneo de invierno', teacher.id, undefined, undefined]]);
  assert.equal(hers.chess_tournament_games, undefined);

  // se borra una cuenta que jugó: se va su fila, sus partidas quedan sin su número y los puntos de los demás no cambian
  const points = () => { const d = records.detail(teacher.id, id); return Object.fromEntries(d.table.map((row) => [row.id, row.half])); }, was = points();
  let forgot = null; services.chessTournaments.forgetUser = (userId) => { forgot = userId; };
  assert.deepEqual(accountData.deleteUser(b.id), { deleted: true });
  assert.equal(forgot, b.id, 'antes de borrar, sale del torneo abierto');
  assert.deepEqual(accountData.remainingRows(b.id), {});
  const { [b.id]: gone, ...rest } = was;
  assert.ok(gone !== undefined); assert.deepEqual(points(), rest);
  assert.equal(db.prepare('SELECT COUNT(*) FROM chess_tournament_games WHERE tournament_id = ? AND (white_id IS NULL OR black_id IS NULL) AND n > 0').pluck().get(id), 5);
  assert.deepEqual(records.detail(teacher.id, id).people.map((p) => p.id).includes(b.id), false);
  assert.equal(prizes.shown(id, a.id).place, 2);

  // se borra la de quien lo montó: sin título; el acabado se queda como estaba y el que seguía ya no sigue. Las Copas, en su sitio
  const open = w().tour({ host: teacher, group, title: 'El de primavera', state: 'playing', round: 1, live: { code: 'QX4HN' } }), done = w().tour({ host: teacher, group, title: 'El de otoño', state: 'done' });
  assert.deepEqual(accountData.deleteUser(teacher.id), { deleted: true });
  assert.deepEqual(db.prepare('SELECT id, title, state, host_user_id AS host, group_id AS grp, live FROM chess_tournaments ORDER BY id').all(),
    [{ id, title: '', state: 'stopped', host: null, grp: null, live: null }, { id: open, title: '', state: 'stopped', host: null, grp: null, live: null }, { id: done, title: '', state: 'done', host: null, grp: null, live: null }]);
  assert.deepEqual(accountData.remainingRows(teacher.id), {});
  assert.deepEqual(services.tournamentRecords.showcase(c.id).chess.map(({ place, title }) => [place, title]), [[1, 'En clase']]);
  assert.deepEqual(services.tournamentRecords.showcase(a.id).chess.map(({ place }) => place), [2]);
});

test('el docente cambia un resultado: «ganada» o «perdida» en Partidas de las dos personas, y ni una moneda', async (t) => {
  const { people, services, db, user } = await start(t, 2), [ana, leo] = people, { classics, chess } = services;
  const { chessMatch, player } = await import('../ajedrez-datos-kit.js');
  const game = chessMatch([player(ana, 'w'), player(leo, 'b')], { winners: [0], reason: 'mate' });
  classics.settle(game);
  const seen = () => [ana, leo].map((who) => { const row = chess.game(who.id, game.gameId), c = db.prepare('SELECT won, reason, paid_win, coins FROM classic_games WHERE user_id = ? AND game_id = ?').get(who.id, game.gameId); return [row.result, row.reason, c.won, c.reason, c.paid_win, c.coins]; });
  const money = () => [ana, leo].map((who) => [user(who).coins, user(who).xp, services.activity.getCounter(who.id, 'cl:chess:wins')]), was = money(), [[, , , , paidWin, coins]] = seen();
  assert.deepEqual(seen().map((row) => row.slice(0, 4)), [['won', 'mate', 1, 'mate'], ['lost', 'mate', 0, 'mate']]);
  assert.deepEqual(chess.correct({ gameId: game.gameId, white: ana.id, black: leo.id, won: 'b' }), { changed: 2 });
  assert.deepEqual(seen(), [['lost', 'host', 0, 'host', paidWin, coins], ['won', 'host', 1, 'host', 0, seen()[1][5]]]);
  assert.deepEqual(chess.correct({ gameId: game.gameId, white: ana.id, black: leo.id, won: 'b' }), { changed: 0 }, 'ya lo decía');
  assert.deepEqual(chess.correct({ gameId: game.gameId, white: ana.id, black: leo.id, won: 'draw' }), { changed: 2 });
  assert.deepEqual(seen().map((row) => row.slice(0, 4)), [['draw', 'hostDraw', 0, 'hostDraw'], ['draw', 'hostDraw', 0, 'hostDraw']]);
  assert.deepEqual(chess.correct({ gameId: game.gameId, white: ana.id, black: null, won: 'w', reason: 'mate' }), { changed: 1 }, 'la otra cuenta ya no existe');
  assert.deepEqual(money(), was, 'las monedas, la experiencia y los contadores no se tocan');
  // una guardada para seguir no tiene resultado; y lo que no vale, no entra
  const kept = chessMatch([player(ana, 'w'), player(leo, 'b')], { reason: 'adjourned', winners: [] });
  classics.settle(kept);
  assert.deepEqual(chess.correct({ gameId: kept.gameId, white: ana.id, black: leo.id, won: 'w' }), { changed: 0 });
  assert.equal(chess.game(ana.id, kept.gameId).result, 'open');
  for (const bad of [{ won: 'x' }, { won: 'w', reason: 'adjourned' }, { won: 'w', reason: 'invento' }, { gameId: '' }]) assert.throws(() => chess.correct({ gameId: game.gameId, white: ana.id, black: leo.id, won: 'w', ...bad }), { status: 400 });
  assert.deepEqual(chess.correct({ gameId: 'no-existe', white: ana.id, black: leo.id, won: 'w' }), { changed: 0 });
});

test('la limpieza: las jugadas se van a los 60 días de acabar y un torneo sin tocar en 120 días ya no sigue', async (t) => {
  const { ctx, people, teacher, group, w, prizes, records, db, advanceDays, services } = await start(t);
  const done = classOf8(w(), people, { host: teacher, group }).id; prizes.pay(done);
  w().set(done, { state: 'done', finished_at: ctx.now() });
  const idle = classOf8(w(), people, { host: teacher, group, round: 3, cup: null }).id, open = classOf8(w(), people, { host: teacher, group, live: { code: 'KM7RT' } }).id;
  const moves = (id) => db.prepare("SELECT COUNT(*) FROM chess_tournament_games WHERE tournament_id = ? AND moves <> ''").pluck().get(id), state = (id) => db.prepare('SELECT state FROM chess_tournaments WHERE id = ?').pluck().get(id);
  assert.deepEqual(records.tidy(), { moves: 0, stale: 0 });
  advanceDays(59); assert.deepEqual(records.tidy(), { moves: 0, stale: 0 });
  advanceDays(2); assert.deepEqual(records.tidy(), { moves: 21, stale: 0 });
  assert.deepEqual([moves(done), moves(idle), state(idle)], [0, 21, 'playing']);
  assert.deepEqual(db.prepare('SELECT COUNT(*) AS n, COUNT(result) AS results FROM chess_tournament_games WHERE tournament_id = ?').get(done), { n: 21, results: 21 }, 'quedan los resultados');
  assert.deepEqual(services.tournamentRecords.showcase(people[2].id).chess.map(({ place }) => place), [1], 'y la vitrina');
  assert.equal(prizes.shown(done, people[2].id).coins, 80, 'y lo que cobró, aunque ya no se puedan contar sus jugadas');
  advanceDays(60); assert.deepEqual(records.tidy(), { moves: 0, stale: 1 });
  assert.deepEqual([state(idle), state(open), state(done)], ['stopped', 'playing', 'done'], 'uno abierto no se toca');
  advanceDays(61); assert.deepEqual(records.tidy(), { moves: 21, stale: 0 }, 'y sus jugadas, a los 60 días de pararse');
});
