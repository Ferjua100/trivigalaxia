// Ayudas de los crucigramas (docs/CRUCIGRAMAS.md §6.12): se ganan, se guardan, se gastan y se compran. Y las trampas de siempre:
// doble clic, dos pestañas, repetir, cambiar de día y comprar dos veces con la misma petición.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HELPS, HELP_RULES, HELP_SOURCES } from '../../shared/crosswords.js';
import { MONDAY, range, startSolo } from '../cruci-solo-kit.js';

const DAY = 86_400_000;
const NONE = { letter: 0, column: 0, sweep: 0, word: 0 };

test('sin ayudas no hay ayuda: 400 no_help y el tablero sigue igual', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  const before = solo.row(ana, 'barrio-01').state;
  for (const kind of Object.keys(HELPS)) assert.equal((await solo.fails(ana.client.post(solo.url('barrio-01', 'help'), { kind, row: 0, seen: 0 }), 400, 'no_help')).details.kind, kind);
  assert.equal(solo.row(ana, 'barrio-01').state, before);
  assert.deepEqual(solo.bag(ana), NONE);
});

test('cada ayuda hace lo suyo y gasta una', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  solo.setBag(ana, { letter: 1, column: 1, sweep: 1, word: 1 });
  const { rows } = solo.solution('barrio-01');
  await solo.open(ana, 'barrio-01');
  const letter = await solo.help(ana, 'barrio-01', { kind: 'letter', row: 0, cell: 2, seen: 0 });
  assert.deepEqual([letter.outcome, letter.board.rows[0].cells[2], letter.bag.letter, letter.board.helps], [{ type: 'help', status: 'used', row: 0, cell: 2 }, rows[0][2], 0, 1]);
  const sweep = await solo.help(ana, 'barrio-01', { kind: 'sweep', row: 1, seen: 1 });
  assert.equal(sweep.board.rows[1].removed.length, HELP_RULES.sweepLetters);
  assert.ok(sweep.board.rows[1].removed.every((c) => !rows[1].includes(c)));
  const column = await solo.help(ana, 'barrio-01', { kind: 'column', row: 2, seen: 2 });
  assert.ok(column.board.secret.letters[2]);
  const word = await solo.help(ana, 'barrio-01', { kind: 'word', row: 3, seen: 3 });
  assert.deepEqual([word.board.rows[3].by, word.board.told, word.board.stars], ['lumi', 1, 2]);
  assert.deepEqual(solo.bag(ana), NONE);
});

test('lo que no serviría de nada no gasta: fila hecha, casilla ya vista, escoba repetida', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  solo.setBag(ana, { letter: 3, sweep: 3, column: 3 });
  await solo.open(ana, 'barrio-01');
  await solo.word(ana, 'barrio-01', 0);
  assert.equal((await solo.help(ana, 'barrio-01', { kind: 'letter', row: 0, seen: 0 })).outcome.status, 'done');
  await solo.help(ana, 'barrio-01', { kind: 'sweep', row: 1, seen: 0 });
  assert.equal((await solo.help(ana, 'barrio-01', { kind: 'sweep', row: 1, seen: 1 })).outcome.status, 'useless');
  await solo.help(ana, 'barrio-01', { kind: 'column', row: 1, seen: 1 });
  assert.equal((await solo.help(ana, 'barrio-01', { kind: 'column', row: 1, seen: 2 })).outcome.status, 'useless');
  assert.deepEqual(solo.bag(ana), { letter: 3, column: 2, sweep: 2, word: 0 });
});

test('doble clic en la última ayuda, y dos pestañas: se gasta una', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  solo.setBag(ana, { letter: 1 });
  await solo.open(ana, 'barrio-01');
  const clicks = await Promise.all(Array.from({ length: 5 }, () => solo.help(ana, 'barrio-01', { kind: 'letter', row: 0, seen: 0 })));
  assert.deepEqual(clicks.map((v) => v.outcome.status).sort(), ['stale', 'stale', 'stale', 'stale', 'used']);
  assert.deepEqual([solo.bag(ana).letter, solo.row(ana, 'barrio-01').state.match(/"helps":(\d+)/)[1]], [0, '1']);
  // Dos crucigramas abiertos en dos pestañas y una sola ayuda: solo una la gasta.
  solo.setBag(ana, { word: 1 });
  await solo.open(ana, 'barrio-02');
  const tabs = await Promise.all([ana.client.post(solo.url('barrio-01', 'help'), { kind: 'word', row: 1, seen: 1 }), ana.client.post(solo.url('barrio-02', 'help'), { kind: 'word', row: 1, seen: 0 })]);
  assert.deepEqual(tabs.map((res) => res.status).sort(), [200, 400]);
  assert.equal(solo.bag(ana).word, 0);
});

test('la bienvenida llega con el primero que se termina, una vez; la barra, cada tres distintos', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const won = [];
  for (const play of range('barrio', 1, 4)) won.push(...(await solo.finish(ana, play)).finished.helpsWon.map((w) => w.source));
  assert.deepEqual(won.filter((s) => s === 'welcome'), ['welcome']);
  assert.deepEqual(won.filter((s) => s === 'bar'), ['bar']);
  for (let i = 0; i < 4; i += 1) assert.deepEqual((await solo.finish(ana, 'barrio-01', { again: true })).finished.helpsWon, [], 'repetir no da ayudas');
  const { bar } = await solo.ok(ana.client.get('/api/crosswords/helps'));
  assert.deepEqual(bar, { at: 1, every: 3, next: 'sweep' });
});

test('topes de la semana: el diario y la secreta dan una; el lunes siguiente, otra', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const sources = async (n, now) => {
    solo.setNow(now);
    const play = `d-2026-01-${n}`;
    await solo.open(ana, play);
    await solo.secret(ana, play);
    return (await solo.finish(ana, play)).finished.helpsWon.map((w) => w.source).filter((s) => ['daily', 'secret'].includes(s)).sort();
  };
  assert.deepEqual(await sources(12, MONDAY), ['daily', 'secret']);
  assert.deepEqual(await sources(13, MONDAY + DAY), []);
  assert.deepEqual(await sources(18, MONDAY + 6 * DAY), [], 'el domingo es la misma semana');
  assert.deepEqual(await sources(19, MONDAY + 7 * DAY), ['daily', 'secret']);
});

test('grant: la misma cosa no paga dos veces, ni al día siguiente; no pasa de 99; y rechaza lo que no existe', async (t) => {
  const solo = await startSolo(t);
  const { id } = await solo.registerUser();
  const { crosswordHelps: helps } = solo.services;
  assert.deepEqual(helps.grant(id, 'map', 'barrio'), HELP_SOURCES.map.lot);
  solo.setNow(MONDAY + 30 * DAY);
  assert.equal(helps.grant(id, 'map', 'barrio'), null);
  assert.deepEqual(helps.grant(id, 'teacher', 'r1', { letter: 98 }), { letter: 98 });
  assert.deepEqual(helps.grant(id, 'teacher', 'r2', { letter: 5, sweep: 1 }), { letter: 1, sweep: 1 }, 'lo que no cabe se pierde');
  assert.equal(helps.grant(id, 'teacher', 'r3', { letter: 1 }), null);
  assert.equal(helps.bag(id).letter, HELP_RULES.max);
  for (const args of [['otra', 'x', { letter: 1 }], ['teacher', 'x', { oro: 1 }], ['teacher', 'x', { letter: -1 }], ['teacher', 'x', { letter: 0.5 }], ['teacher', 'x']]) assert.throws(() => helps.grant(id, ...args), TypeError);
  assert.throws(() => solo.ctx.tx(() => { helps.spend(id, 'letter'); throw new Error('fallo de prueba'); }), /fallo de prueba/);
  assert.equal(helps.bag(id).letter, HELP_RULES.max, 'si lo que viene después falla, la ayuda vuelve');
});

test('tienda: cobra su precio, repetir la petición no cobra otra vez, y hay tope al día', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const coins = () => solo.services.users.getWallet(ana.id).coins;
  const buy = (kind, requestId) => ana.client.post('/api/crosswords/helps/buy', { kind, requestId });
  solo.db.prepare('UPDATE users SET coins = 1000 WHERE id = ?').run(ana.id);
  const twice = await Promise.all([buy('letter', 'compra-0001'), buy('letter', 'compra-0001'), buy('letter', 'compra-0001')]);
  assert.deepEqual(twice.map((res) => [res.status, res.body.bag.letter, res.body.buyLeft]), Array(3).fill([200, 1, 4]));
  assert.equal(solo.log(ana, 'shop:help:letter'), -HELPS.letter.price);
  for (let i = 2; i <= HELP_RULES.buyPerDay; i += 1) await solo.ok(buy('sweep', `compra-000${i}`));
  const spent = coins();
  assert.equal((await solo.fails(buy('sweep', 'compra-0009'), 409, 'conflict')).details.reason, 'buy_limit');
  assert.equal(coins(), spent);
  await solo.ok(buy('sweep', 'compra-0005'));
  solo.setNow(MONDAY + DAY);
  await solo.ok(buy('letter', 'compra-0001'));
  assert.deepEqual([solo.log(ana, 'shop:help:letter'), solo.bag(ana).letter], [-HELPS.letter.price, 1], 'ni al día siguiente con una petición antigua');
  assert.equal((await solo.ok(buy('word', 'compra-0010'))).bag.word, 1);
  solo.setBag(ana, { word: HELP_RULES.max });
  assert.equal((await solo.fails(buy('word', 'compra-0011'), 409, 'conflict')).details.reason, 'bag_full');
  solo.db.prepare('UPDATE users SET coins = 5 WHERE id = ?').run(ana.id);
  await solo.fails(buy('sweep', 'compra-0012'), 400, 'not_enough_coins');
  assert.equal(coins(), 5);
  for (const body of [{ kind: 'oro', requestId: 'compra-0013' }, { kind: 'letter' }, { kind: 'letter', requestId: 'x' }, { kind: 'letter', requestId: 'con espacios y más' }]) await solo.fails(ana.client.post('/api/crosswords/helps/buy', body), 400, 'validation');
});

test('cofres: a quien juega a los crucigramas le traen ayudas, una vez por semana; a los demás, nada nuevo', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser(), leo = await solo.registerUser();
  const { chests, inventory } = solo.services;
  const helpsIn = (who, type) => { const { contents, rewards } = chests.open(who.id, inventory.addChest(who.id, type, 'test')); return [contents.filter((c) => c.type === 'help').reduce((n, c) => n + c.qty, 0), rewards.helps]; };
  assert.deepEqual(helpsIn(leo, 'gold'), [0, undefined]);
  await solo.finish(ana, 'barrio-01');
  assert.deepEqual(helpsIn(ana, 'wood'), [0, undefined]);
  const before = solo.bag(ana);
  const [n, lot] = helpsIn(ana, 'gold');
  assert.deepEqual([n, Object.values(lot).reduce((a, b) => a + b, 0), lot.word], [2, 2, undefined]);
  for (const [kind, qty] of Object.entries(lot)) assert.equal(solo.bag(ana)[kind], before[kind] + qty);
  assert.deepEqual(helpsIn(ana, 'silver'), [0, undefined]);
  solo.setNow(MONDAY + 7 * DAY);
  assert.equal(helpsIn(ana, 'silver')[0], 1);
});

test('misión semanal: su ayuda se da al recogerla, una vez, y la tarjeta la anuncia', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.ok(ana.client.get('/api/missions'));
  const { period_key: key } = solo.db.prepare("SELECT period_key FROM missions_state WHERE user_id = ? AND period = 'weekly'").get(ana.id);
  solo.db.prepare("UPDATE missions_state SET mission_id = 'w-cruci-hechos-10', target = 10, progress = 10, completed_at = 1 WHERE user_id = ? AND period = 'weekly' AND slot = 0").run(ana.id);
  const card = (await solo.ok(ana.client.get('/api/missions'))).weekly.missions.find((m) => m.id === 'w-cruci-hechos-10');
  assert.deepEqual(card.reward.helps, { column: 1 });
  const claims = await Promise.all([1, 2].map(() => ana.client.post('/api/missions/w-cruci-hechos-10/claim')));
  const paid = claims.filter((res) => res.status === 200 && res.body.rewards.helps);
  assert.equal(paid.length, 1, claims.map((r) => r.text).join());
  assert.deepEqual([solo.bag(ana).column, solo.db.prepare("SELECT ref FROM crossword_help_log WHERE user_id = ? AND source = 'mission'").pluck().get(ana.id)], [1, `${key}:w-cruci-hechos-10`]);
});

test('cómo conseguir más: primero lo más cercano, luego lo ya cobrado y al final la tienda', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const { ways, buyLeft, bag } = await solo.ok(ana.client.get('/api/crosswords/helps'));
  assert.deepEqual([buyLeft, bag], [HELP_RULES.buyPerDay, NONE]);
  assert.equal(ways[0].source, 'welcome');
  assert.equal(ways.at(-1).source, 'shop');
  const counted = ways.filter((w) => !w.done && w.left !== null).map((w) => w.left);
  assert.deepEqual(counted, [...counted].sort((a, b) => a - b));
  await solo.finish(ana, 'd-2026-01-12');
  await solo.finish(ana, 'barrio-01');
  const after = (await solo.ok(ana.client.get('/api/crosswords/helps'))).ways;
  assert.deepEqual([after[0].source === 'welcome', after.find((w) => w.source === 'welcome'), after.find((w) => w.source === 'daily').done, after.find((w) => w.source === 'bar').left], [false, undefined, true, 1]);
  assert.ok(after.findIndex((w) => w.source === 'daily') > after.findIndex((w) => w.source === 'map'));
  assert.ok(!after.some((w) => w.source === 'teacher'), 'solo si está en una clase');
});

test('dos cuentas que se envían crucigramas: cada una gana como mucho una Linterna a la semana', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser(), leo = await solo.registerUser();
  solo.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', 1, 1)").run(ana.id, leo.id, ana.id);
  const from = { [ana.id]: 'barrio', [leo.id]: 'campamento' };
  for (const [a, b] of [[ana, leo], [leo, ana]]) for (let n = 1; n <= 3; n += 1) {
    const play = `${from[a.id]}-0${n}`;
    await solo.finish(a, play);
    const { send } = await solo.ok(a.client.post('/api/crosswords/sends', { play, to: b.id }));
    await solo.finish(b, send.play);
  }
  for (const who of [ana, leo]) assert.equal(solo.db.prepare("SELECT COUNT(*) FROM crossword_help_log WHERE user_id = ? AND source = 'sent'").pluck().get(who.id), 1);
});
