// Gigantes y nivel experto en el servidor (docs/CRUCIGRAMAS.md §13): cuándo se abren, qué pagan (una sola vez), que no se mezclan con el
// camino normal, que no se usan ayudas en experto, que no se envían y que nada dice la solución ni la frase antes de tiempo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, findItem } from '../../shared/catalog.js';
import { CROSSWORD_MAPS, EXPERT_PRIZES, GIANT_PRIZES, expertPuzzleId, giantFrame } from '../../shared/crosswords.js';
import { droppableItems } from '../../server/data/loot.js';
import { SAMPLE_GIANT } from '../fixtures/crosswordSpecials.js';
import { MONDAY, range, startSolo } from '../cruci-solo-kit.js';

const DAY = 86_400_000;
const PHRASE = SAMPLE_GIANT.s, ROWS = SAMPLE_GIANT.words.length;
const start = (t, opts) => startSolo(t, { specials: ['barrio', 'campamento'], ...opts });
/** Una cuenta con esos mapas completos, como la que llega de la versión publicada: sin nada más que sus jugadas. */
async function veteran(solo, maps = ['barrio'], opts) {
  const who = await solo.registerUser(opts);
  for (const map of maps) solo.mark(who, range(map, 1, 20));
  return who;
}
const experts = (map, from, to) => range(map, from, to).map((id) => `x-${id}`);
const mapOf = async (solo, who, id = 'barrio') => (await solo.ok(who.client.get('/api/crosswords'))).maps.find((m) => m.id === id);
const counters = (solo, who) => Object.fromEntries(Object.entries(solo.services.activity.getCounters(who.id)).filter(([key]) => key.startsWith('cw:')));
const newPlay = (who, play) => who.client.post('/api/crosswords/plays', { play });

test('se abren los dos con los 20 del mapa, y ni antes ni a mano; el que no está escrito no se enseña', async (t) => {
  const solo = await start(t);
  const ana = await solo.registerUser();
  solo.mark(ana, range('barrio', 1, 17));
  let map = await mapOf(solo, ana);
  assert.deepEqual(map.giant, { play: 'g-barrio', open: false, started: false, stars: 0, missing: 3 });
  assert.deepEqual(map.expert, { open: false, crowns: 0, missing: 3 });
  const giant = await solo.fails(newPlay(ana, 'g-barrio'), 403, 'locked');
  assert.deepEqual([giant.message, giant.details], ['Te faltan 3 crucigramas para abrir el gigante.', { reason: 'giant', missing: 3 }]);
  const expert = await solo.fails(newPlay(ana, 'x-barrio-01'), 403, 'locked');
  assert.deepEqual([expert.message, expert.details], ['Te faltan 3 crucigramas para abrir el nivel experto.', { reason: 'expert', missing: 3 }]);
  for (const play of ['g-barrio', 'x-barrio-01']) {
    await solo.fails(ana.client.get(solo.url(play)), 404, 'not_found');
    await solo.fails(ana.client.post(solo.url(play, 'word'), { row: 0, word: 'CASA' }), 404, 'not_found');
    assert.equal(solo.row(ana, play), undefined, 'no se crea nada');
  }
  // los de otro mapa no cuentan para este
  solo.mark(ana, range('campamento', 1, 20));
  await solo.fails(newPlay(ana, 'g-barrio'), 403, 'locked');
  assert.equal((await mapOf(solo, ana, 'campamento')).giant.open, true);

  // atracciones no los tiene: ni cerrado ni abierto, aunque esté completo
  solo.mark(ana, range('atracciones', 1, 20));
  map = await mapOf(solo, ana, 'atracciones');
  assert.deepEqual([map.giant, map.expert, map.done], [null, null, 20]);
  for (const play of ['g-atracciones', 'x-atracciones-01', 'g-luna', 'x-barrio-21', 'x-d-2026-01-12', 'x-g-barrio', 'x-x-barrio-01', 'G-barrio']) await solo.fails(newPlay(ana, play), 404, 'not_found');
});

test('el nivel que completa el mapa dice los dos que se abren; quien ya lo tenía los encuentra abiertos', async (t) => {
  const solo = await start(t);
  const ana = await solo.registerUser();
  solo.mark(ana, range('barrio', 1, 18));
  const almost = (await solo.finish(ana, 'barrio-19')).finished;
  assert.deepEqual([almost.mapDone, almost.openedGiant, almost.openedExpert, almost.crown, almost.frame], [false, null, null, null, null]);
  const done = (await solo.finish(ana, 'barrio-20')).finished;
  assert.deepEqual([done.mapDone, done.openedGiant, done.openedExpert], [true, 'g-barrio', 'x-barrio-01']);
  const again = (await solo.finish(ana, 'barrio-20', { again: true })).finished;
  assert.deepEqual([again.mapDone, again.openedGiant, again.openedExpert], [false, null, null], 'solo la primera vez');

  const eva = await solo.registerUser();
  solo.mark(eva, range('atracciones', 1, 19));
  const bare = (await solo.finish(eva, 'atracciones-20')).finished;
  assert.deepEqual([bare.mapDone, bare.openedGiant, bare.openedExpert], [true, null, null], 'un mapa sin ellos no anuncia nada');

  const leo = await veteran(solo);
  const { map, levels } = await solo.ok(leo.client.get('/api/crosswords/maps/barrio'));
  assert.deepEqual([map.giant.open, map.giant.missing, map.expert], [true, 0, { open: true, crowns: 0, missing: 0 }]);
  assert.deepEqual(levels.map((l) => l.expert), experts('barrio', 1, 20).map((play) => ({ play, crown: false, started: false })));
  assert.ok((await solo.ok(leo.client.get('/api/crosswords/maps/campamento'))).levels.every((l) => l.expert === null));
  await solo.open(leo, 'x-barrio-13');      // el que quiera, sin orden
  await solo.open(leo, 'g-barrio');
});

test('gigante: dos hojas, se deja a medias, se sigue otro día desde otro sitio, y al terminarlo da lo suyo una sola vez', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo, ['barrio'], { grade: 2 });
  const before = counters(solo, ana), view = await solo.open(ana, 'g-barrio');
  assert.deepEqual([view.kind, view.play, view.puzzle, view.map, view.n, view.zone, view.day, view.clues], ['giant', 'g-barrio', 'g-barrio', 'barrio', null, null, null, 'easy']);
  assert.deepEqual([view.board.rows.length, view.board.sheets.length, view.secretPrize], [ROWS, 2, GIANT_PRIZES.secretMax]);
  assert.equal(view.board.rows[0].clue, SAMPLE_GIANT.words[0].e);
  assert.equal((await solo.ok(ana.client.get(`${solo.url('g-barrio')}?pistas=hard`))).board.rows[0].clue, SAMPLE_GIANT.words[0].h, 'la otra pista se puede pedir');
  assert.equal((await mapOf(solo, ana)).giant.started, false, 'abrirlo y salir no cuenta');

  for (let row = 0; row < 5; row += 1) await solo.word(ana, 'g-barrio', row);
  assert.equal((await mapOf(solo, ana)).giant.started, true);
  solo.setNow(MONDAY + 3 * DAY);
  const other = { ...ana, client: solo.client() };      // otro ordenador
  await solo.ok(other.client.post('/api/auth/login', { username: ana.username, password: ana.password }));
  const { resume } = await solo.ok(other.client.get('/api/crosswords'));
  assert.deepEqual(resume, { play: 'g-barrio', kind: 'giant', message: false, map: 'barrio', n: null, day: null, rowsDone: 5, rows: ROWS });
  assert.equal((await solo.open(other, 'g-barrio')).board.rows.filter((r) => r.done).length, 5);

  const last = await solo.finish(other, 'g-barrio'), { finished } = last;
  assert.deepEqual([finished.stars, finished.newStars, finished.own, finished.first, finished.next, finished.crown, finished.mapDone], [3, 3, ROWS, true, null, null, false]);
  assert.deepEqual(finished.parts, { rows: ROWS * GIANT_PRIZES.rowCoins, stars: 3 * GIANT_PRIZES.coinsPerStar, secret: 0, daily: 0, sent: 0, zone: 0, map: 0 });
  assert.equal(finished.frame, 'gigante-barrio');
  assert.ok(finished.rewards.items.some((item) => item.kind === 'frame' && item.id === 'gigante-barrio'));
  assert.ok(finished.rewards.gems >= GIANT_PRIZES.gems && finished.rewards.chests.includes(GIANT_PRIZES.chest));
  assert.deepEqual([last.board.secret.word, last.board.secret.phrase], [PHRASE, SAMPLE_GIANT.t], 'con sus espacios');
  assert.ok(finished.rewards.achievements.some((a) => a.id === 'cruci-gigantes' && a.tier === 1));
  assert.equal(solo.services.inventory.ownsItem(ana.id, 'frame', 'gigante-barrio'), true);
  assert.deepEqual((await mapOf(solo, ana)).giant, { play: 'g-barrio', open: true, started: false, stars: 3, missing: 0 });

  // repetirlo no paga nada, y no se pierde la marca
  const wallet = solo.services.users.getWallet(ana.id), chests = solo.services.inventory.listChests(ana.id).length, counted = counters(solo, ana);
  const { finished: again } = await solo.finish(ana, 'g-barrio', { again: true });
  assert.deepEqual([again.frame, again.first, again.newStars, again.rewards.coins, again.rewards.gems, again.rewards.xp, again.rewards.chests, again.rewards.items], [null, false, 0, 0, 0, 0, [], []]);
  assert.deepEqual([solo.services.users.getWallet(ana.id), solo.services.inventory.listChests(ana.id).length, counters(solo, ana)], [wallet, chests, counted]);

  // y en el camino normal no ha cambiado nada
  assert.deepEqual([counted['cw:giants'], counted['cw:bar'], counted['cw:clean'], counted['cw:done'], counted['cw:stars'], counted['cw:maps']], [1, 1, 1, before['cw:done'], before['cw:stars'], before['cw:maps']]);
  const home = await solo.ok(ana.client.get('/api/crosswords'));
  assert.deepEqual([home.done, home.stars, home.maps[0].done], [20, 20, 20]);
});

test('gigante: adivinar la frase entera, el doble de ayudas que en uno normal, y las estrellas que falten al repetir', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo), leo = await veteran(solo);
  await solo.open(ana, 'g-barrio');
  assert.equal((await solo.secret(ana, 'g-barrio', 'la plaza')).outcome.status, 'length');
  assert.equal((await solo.secret(ana, 'g-barrio', 'la plaza del barrip')).outcome.status, 'wrong');
  const guessed = await solo.secret(ana, 'g-barrio', '  La plaza del barrio ');
  assert.deepEqual([guessed.outcome.status, guessed.board.secret.word], ['right', PHRASE]);
  assert.equal((await solo.finish(ana, 'g-barrio')).finished.parts.secret, GIANT_PRIZES.secretMax);
  assert.equal(counters(solo, ana)['cw:secrets'], 1);

  solo.setBag(leo, { letter: 20 });
  let view = await solo.open(leo, 'g-barrio');
  for (let i = 0; i < 6; i += 1) view = await solo.help(leo, 'g-barrio', { kind: 'letter', row: i, cell: 1, seen: i });
  assert.deepEqual([view.board.helps, view.board.stars, solo.bag(leo).letter], [6, 2, 14]);
  const low = (await solo.finish(leo, 'g-barrio')).finished;
  assert.deepEqual([low.stars, low.parts.stars, low.frame], [2, 2 * GIANT_PRIZES.coinsPerStar, 'gigante-barrio']);
  const better = (await solo.finish(leo, 'g-barrio', { again: true })).finished;
  assert.deepEqual([better.newStars, better.parts.stars, better.parts.rows, better.frame, better.rewards.xp], [1, GIANT_PRIZES.coinsPerStar, 0, null, 0]);
});

test('gigante: con menos de la mitad de las filas propias cuenta como hecho, pero lo que da espera a que se haga de verdad', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo);
  const { finished } = await solo.finish(ana, 'g-barrio', { told: 9 });
  assert.deepEqual([finished.stars, finished.own, finished.frame, finished.parts.rows, finished.parts.stars], [1, 7, null, 0, 0]);
  assert.deepEqual([solo.log(ana, 'crossword'), solo.row(ana, 'g-barrio').paid, solo.services.inventory.ownsItem(ana.id, 'frame', 'gigante-barrio')], [0, 0, false]);
  assert.equal((await mapOf(solo, ana)).giant.stars, 1);
  const real = (await solo.finish(ana, 'g-barrio', { again: true })).finished;
  assert.deepEqual([real.frame, real.stars, real.parts.rows, real.parts.stars, real.first], ['gigante-barrio', 3, ROWS * GIANT_PRIZES.rowCoins, 3 * GIANT_PRIZES.coinsPerStar, false]);
  assert.equal(counters(solo, ana)['cw:giants'], 1);
});

test('gigante: dos pestañas en la última fila cobran una vez, y si algo falla al terminar no se da nada', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo);
  await solo.open(ana, 'g-barrio');
  for (let row = 0; row < ROWS - 1; row += 1) await solo.word(ana, 'g-barrio', row);
  const { events } = solo.services, emit = events.emit, chests = () => solo.services.inventory.listChests(ana.id).filter((c) => c.source === 'crossword_giant').length;
  events.emit = () => { throw new Error('fallo de prueba'); };
  assert.equal((await ana.client.post(solo.url('g-barrio', 'word'), { row: ROWS - 1, word: solo.solution('g-barrio').rows[ROWS - 1] })).status, 500);
  events.emit = emit;
  assert.deepEqual([solo.log(ana, 'crossword'), chests(), solo.services.inventory.ownsItem(ana.id, 'frame', 'gigante-barrio'), counters(solo, ana)['cw:giants']], [0, 0, false, undefined]);
  const all = await Promise.all(Array.from({ length: 6 }, () => solo.word(ana, 'g-barrio', ROWS - 1)));
  assert.equal(all.filter((v) => v.finished).length, 1);
  assert.ok(all.every((v) => v.last.frame === 'gigante-barrio'));
  assert.deepEqual([solo.log(ana, 'crossword'), chests(), counters(solo, ana)['cw:giants']], [ROWS * 6 + 60, 1, 1]);
});

test('experto: una pista que no es ninguna de las otras dos, sin ayudas ni adivinar, y las letras buenas se quedan', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo);
  const normal = await solo.open(ana, 'barrio-01'), puzzle = solo.services.crosswordContent.get('barrio-01'), bank = solo.services.crosswordContent.get('x-barrio-01');
  for (const clues of ['', '?pistas=easy', '?pistas=hard']) {
    const view = await solo.ok(ana.client.post(`/api/crosswords/plays${clues}`, { play: 'x-barrio-01' }));
    assert.deepEqual([view.kind, view.clues, view.secretPrize, view.map, view.n, view.zone, view.play, view.puzzle], ['expert', 'expert', 0, 'barrio', 1, 1, 'x-barrio-01', 'x-barrio-01']);
    assert.deepEqual(view.board.rows.map((r) => [r.clue, r.image]), bank.rows.map((r) => [r.h, null]));
    for (const { e, h } of puzzle.rows) for (const clue of [e, h]) assert.equal(JSON.stringify(view).includes(clue), false, 'ni la fácil ni la de reto');
  }
  assert.deepEqual([bank.rows.map((r) => r.key), normal.board.cols], [puzzle.rows.map((r) => r.key), bank.cols], 'es el mismo tablero');

  solo.setBag(ana, { letter: 3, column: 3, sweep: 3, word: 3 });
  const refused = async (play) => {
    for (const kind of ['letter', 'column', 'sweep', 'word']) {
      const error = await solo.fails(ana.client.post(solo.url(play, 'help'), { kind, row: 0, seen: 0 }), 409, 'conflict');
      assert.deepEqual([error.message, error.details], ['En experto se juega sin ayudas.', { reason: 'expert' }]);
    }
    assert.equal((await solo.fails(ana.client.post(solo.url(play, 'secret'), { word: puzzle.secret.key }), 409, 'conflict')).details.reason, 'expert');
  };
  await refused('x-barrio-01');
  assert.deepEqual(solo.bag(ana), { letter: 3, column: 3, sweep: 3, word: 3 }, 'no se gasta nada');
  const { secret } = (await solo.see(ana, 'x-barrio-01')).board;
  assert.deepEqual([secret.known, secret.word, secret.phrase, secret.triesLeft, secret.letters.every((c) => c === null)], [false, null, null, 3, true], 'ni se destapa ni cuenta un intento, y no se dice la que ya sabe');

  const { key } = puzzle.rows[0], wrong = key.slice(0, -1) + (key.at(-1) === 'A' ? 'E' : 'A');
  const miss = await solo.word(ana, 'x-barrio-01', 0, wrong);
  assert.deepEqual([miss.outcome.status, miss.board.rows[0].cells], ['wrong', [...key.slice(0, -1), null]]);
  const { finished } = await solo.finish(ana, 'x-barrio-01');
  assert.deepEqual([finished.stars, finished.newStars, finished.first, finished.crown, finished.next], [1, 0, false, { new: true, count: 1, total: 20, mapDone: false }, 'x-barrio-02']);
  await refused('x-barrio-01');
});

test('experto: la corona se cobra una vez y no toca nada del normal; las 20 de un mapa dan su premio', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo);
  const events = [];
  solo.services.events.on('crossword_done', (userId, data) => { events.push(data); });
  const rows = solo.solution('x-barrio-07').rows.length;
  const { finished, best } = await solo.finish(ana, 'x-barrio-07');
  assert.deepEqual(finished.parts, { rows: rows * EXPERT_PRIZES.rowCoins, stars: EXPERT_PRIZES.crownCoins, secret: 0, daily: 0, sent: 0, zone: 0, map: 0 });
  assert.deepEqual([solo.log(ana, 'crossword'), best, finished.rewards.gems, finished.rewards.chests], [rows * 5 + 15, { stars: 1, timesDone: 1 }, 0, []]);
  assert.deepEqual(counters(solo, ana), { 'cw:crowns': 1 }, 'ni hechos, ni estrellas, ni barra, ni «sin ayudas»');
  assert.deepEqual([events[0].kind, events[0].first, events[0].newStars, events[0].mapDone, events[0].zoneDone], ['expert', false, 0, false, false]);
  const wallet = solo.services.users.getWallet(ana.id);
  const again = (await solo.finish(ana, 'x-barrio-07', { again: true })).finished;
  assert.deepEqual([again.crown, again.rewards.coins, again.rewards.xp, solo.services.users.getWallet(ana.id)], [{ new: false, count: 1, total: 20, mapDone: false }, 0, 0, wallet]);
  const { map, levels } = await solo.ok(ana.client.get('/api/crosswords/maps/barrio'));
  assert.deepEqual([map.expert.crowns, map.done, map.stars, levels[6].expert, levels[6].stars], [1, 20, 20, { play: 'x-barrio-07', crown: true, started: false }, 1]);
  assert.equal(solo.row(ana, 'barrio-07').times_done, 1, 'el normal sigue como estaba');

  solo.mark(ana, [...experts('barrio', 1, 6), ...experts('barrio', 8, 18)]);
  assert.deepEqual([(await solo.finish(ana, 'x-barrio-20')).finished.next], ['x-barrio-19'], 'el siguiente sin corona, dando la vuelta');
  const last = (await solo.finish(ana, 'x-barrio-19')).finished;
  assert.deepEqual([last.crown, last.next, last.parts.map, last.mapDone], [{ new: true, count: 20, total: 20, mapDone: true }, null, EXPERT_PRIZES.mapCoins, false]);
  assert.ok(last.rewards.gems >= EXPERT_PRIZES.mapGems && last.rewards.chests.includes(EXPERT_PRIZES.mapChest));
  assert.deepEqual([solo.log(ana, 'crossword_crowns'), counters(solo, ana)['cw:crown_maps'], counters(solo, ana)['cw:maps']], [150, 1, undefined]);
  await solo.finish(ana, 'x-barrio-19', { again: true });
  assert.deepEqual([solo.log(ana, 'crossword_crowns'), counters(solo, ana)['cw:crown_maps'], counters(solo, ana)['cw:crowns']], [150, 1, 3]);
});

test('experto: el tope diario de monedas vale también aquí, y lo de completar no entra en él', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo);
  solo.mark(ana, experts('barrio', 1, 19));
  solo.services.rewards.grant(ana.id, { coins: 100_000 }, { reason: 'game', gameCoins: true });
  const { finished } = await solo.finish(ana, 'x-barrio-20');
  assert.equal(finished.coinsCapped, true);
  assert.deepEqual([solo.log(ana, 'crossword'), solo.log(ana, 'crossword_crowns')], [0, 150]);
  const giant = (await solo.finish(ana, 'g-barrio')).finished;
  assert.deepEqual([giant.coinsCapped, solo.log(ana, 'crossword'), giant.frame], [true, 0, 'gigante-barrio']);
});

test('no se mezclan con mapas, zonas, guías, diario ni «Seguir» del normal', async (t) => {
  const solo = await start(t);
  const ana = await solo.registerUser();
  solo.mark(ana, range('barrio', 1, 3));
  solo.mark(ana, [...experts('barrio', 1, 20), ...experts('campamento', 1, 20), 'g-barrio', 'g-campamento']);   // imposible jugando: solo para ver que no suman
  const home = await solo.ok(ana.client.get('/api/crosswords'));
  assert.deepEqual([home.done, home.stars, home.maps.filter((m) => m.open).length, home.maps[0].zones.map((z) => z.open)], [3, 3, 3, [true, false, false, false]]);
  assert.deepEqual(solo.services.crosswords.openMaps(ana.id), ['barrio', 'campamento', 'atracciones']);
  const maps = (user) => solo.services.guides.list(user).guides.filter((g) => g.obtain.type === 'maps').map((g) => [g.id, g.owned, g.progress?.current]);
  const eva = await solo.registerUser();
  solo.mark(eva, range('barrio', 1, 3));
  const of = (who) => solo.services.users.getById(who.id);
  assert.deepEqual(maps(of(ana)), maps(of(eva)), 'los guías que piden mapas completos ven lo mismo');
  assert.equal(solo.services.crosswords.nearest(ana.id).map.left, 17);
  assert.equal(solo.services.crosswords.isDone(ana.id, 'campamento-01'), false);

  const leo = await veteran(solo, ['barrio', 'campamento']);
  await solo.open(leo, 'x-campamento-03');
  await solo.word(leo, 'x-campamento-03', 0);
  const { resume } = await solo.ok(leo.client.get('/api/crosswords'));
  assert.deepEqual([resume.play, resume.kind, resume.n, resume.map, resume.rowsDone], ['x-campamento-03', 'expert', 3, 'campamento', 1]);
  assert.equal((await mapOf(solo, leo, 'campamento')).expert.crowns, 0);
  assert.equal((await solo.ok(leo.client.get('/api/crosswords/maps/campamento'))).levels[2].expert.started, true);
  await solo.finish(leo, 'campamento-03', { again: true });
  assert.equal((await solo.see(leo, 'x-campamento-03')).board.rows.filter((r) => r.done).length, 1, 'repetir el normal no toca el de experto');
});

test('ni se envían a un amigo ni se juegan en línea', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo), leo = await solo.registerUser();
  const [low, high] = [ana.id, leo.id].sort((a, b) => a - b);
  solo.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', 1, 1)").run(low, high, ana.id);
  const send = (play) => ana.client.post('/api/crosswords/sends', { play, to: leo.id });
  for (const play of ['g-barrio', 'x-barrio-01']) {
    assert.equal((await solo.fails(send(play), 409, 'conflict')).details.reason, 'not_sendable', `${play} sin empezar`);
    await solo.finish(ana, play);
    assert.equal((await solo.fails(send(play), 409, 'conflict')).details.reason, 'not_sendable', `${play} terminado`);
  }
  assert.equal(solo.db.prepare('SELECT COUNT(*) FROM crossword_sends').pluck().get(), 0);
  await solo.finish(ana, 'barrio-01', { again: true });
  await solo.ok(send('barrio-01'));
});

test('la frase, las respuestas y las pistas del normal no salen antes de tiempo por ninguna vía', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo);
  const words = SAMPLE_GIANT.words.map((q) => q.w), expert = solo.services.crosswordContent.get('x-barrio-05');
  await solo.open(ana, 'g-barrio');
  await solo.open(ana, 'x-barrio-05');
  const answers = [
    await solo.see(ana, 'g-barrio'), await solo.word(ana, 'g-barrio', 1, 'A'.repeat(8)), await solo.secret(ana, 'g-barrio', 'A'.repeat(ROWS)),
    (await ana.client.post(solo.url('g-barrio', 'word'), { row: 77, word: 'A' })).body, (await ana.client.get('/api/shop')).body, (await ana.client.get('/api/inventory')).body,
    (await ana.client.get('/api/achievements')).body, (await ana.client.get('/api/me')).body, (await ana.client.get('/api/stats')).body, (await ana.client.get('/api/crosswords')).body, (await ana.client.get('/api/crosswords/maps/barrio')).body,
    (await ana.client.get(`/api/profile/${ana.username}`)).body, solo.services.accountData.exportUser(ana.id),
  ];
  const text = JSON.stringify(answers).toUpperCase();
  for (const word of [PHRASE, PHRASE.replaceAll(' ', ''), SAMPLE_GIANT.t.toUpperCase(), ...words]) assert.equal(text.includes(`"${word}"`), false, word);
  const views = JSON.stringify([await solo.see(ana, 'x-barrio-05'), await solo.word(ana, 'x-barrio-05', 1, 'A'.repeat(expert.rows[1].key.length))]).toUpperCase();
  for (const { key, w } of expert.rows) for (const word of [key, w]) assert.equal(views.includes(`"${word}"`), false, word);
  assert.equal(/"(KEY|REV|REF|AT|BASE|SOLUTION)":|FIGURA:/.test(views + JSON.stringify(answers.slice(0, 3)).toUpperCase()), false);
  for (const path of ['/content/crosswords.giants.json', '/crosswords.giants.json', '/content/crosswords/barrio.json', '/shared/../content/crosswords.giants.json']) assert.equal((await (await fetch(ana.client.baseUrl + path)).text()).includes(PHRASE), false, path);
});

test('marcos: cerrados hasta terminar su gigante; ni se compran ni salen en cofres ni en la oferta; al tenerlo, se lleva puesto', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo), leo = await solo.registerUser();
  const frame = async (who, id) => (await solo.ok(who.client.get('/api/shop'))).items.frame.find((i) => i.id === id);
  const locked = await frame(ana, 'gigante-barrio');
  assert.deepEqual([locked.state, locked.owned, locked.price, locked.canAfford, locked.howTo], ['locked', false, null, false, 'Completa el gigante del barrio.']);
  assert.equal(await frame(ana, 'gigante-robots'), undefined, 'el que todavía no se puede ganar no se enseña');
  solo.services.wallet.addCoins(ana.id, 100_000, 'prueba');
  await solo.fails(ana.client.post('/api/shop/buy', { kind: 'frame', id: 'gigante-barrio' }), 403, 'locked');
  await solo.fails(ana.client.post('/api/inventory/equip', { kind: 'frame', id: 'gigante-barrio' }), 403, 'locked');
  assert.ok(!droppableItems(['comun', 'raro', 'epico', 'legendario']).some((i) => i.id.startsWith('gigante-')));
  for (let i = 0; i < 400; i += 1) assert.ok(!solo.services.shop.dailyOffer(new Date(MONDAY + i * DAY).toISOString().slice(0, 10)).id.startsWith('gigante-'));
  for (const { id } of CROSSWORD_MAPS) assert.ok(findItem('frame', giantFrame(id)), id);
  assert.equal(CATALOG.frame.filter((i) => i.obtain.type === 'giant').length, CROSSWORD_MAPS.length);

  await solo.finish(ana, 'g-barrio');
  assert.equal((await solo.ok(ana.client.post('/api/inventory/equip', { kind: 'frame', id: 'gigante-barrio' }))).equipped.frame, 'gigante-barrio');
  assert.deepEqual([(await frame(ana, 'gigante-barrio')).equipped, solo.services.profile.get(solo.services.users.getById(leo.id), ana.username).equipped.frame], [true, 'gigante-barrio']);
});

test('perfil, estadísticas, descarga de datos, borrado y copia de la cuenta los llevan', async (t) => {
  const solo = await start(t);
  const ana = await veteran(solo), leo = await veteran(solo);
  await solo.finish(ana, 'g-barrio');
  await solo.finish(ana, 'x-barrio-02');
  await solo.open(ana, 'x-barrio-03');
  await solo.word(ana, 'x-barrio-03', 0);
  await solo.finish(leo, 'x-barrio-02');
  const { crosswords } = await solo.ok(ana.client.get('/api/stats'));
  assert.deepEqual([crosswords.giants, crosswords.crowns, crosswords.done, crosswords.stars], [1, 1, 20, 20]);
  assert.equal(solo.services.profile.get(solo.services.users.getById(ana.id), ana.username).crosswords.crowns, 1);
  const { tables } = solo.services.accountData.exportUser(ana.id);
  assert.deepEqual(tables.crossword_plays.map((r) => r.play).filter((play) => /^[gx]-/.test(play)).sort(), ['g-barrio', 'x-barrio-02', 'x-barrio-03']);
  assert.ok(tables.owned_items.some((r) => r.item_id === 'gigante-barrio'));
  solo.services.accountData.deleteUser(ana.id);
  assert.deepEqual(solo.services.accountData.remainingRows(ana.id), {});
  assert.deepEqual(solo.db.prepare("SELECT user_id FROM crossword_plays WHERE play GLOB '[gx]-*'").pluck().all(), [leo.id], 'los de los demás siguen');
});

test('con los crucigramas apagados no se abre uno nuevo, pero lo empezado se puede terminar', async (t) => {
  const solo = await start(t);
  const teacher = await solo.registerUser({ teacher: true }), ana = await veteran(solo);
  await solo.open(ana, 'g-barrio');
  await solo.ok(teacher.client.patch('/api/teacher/control', { modes: { crosswords: false } }));
  assert.equal((await solo.fails(newPlay(ana, 'x-barrio-01'), 403, 'locked')).details.reason, 'mode_off');
  let last;
  for (let row = 0; row < ROWS; row += 1) last = await solo.word(ana, 'g-barrio', row);
  assert.equal(last.finished.frame, 'gigante-barrio');
  assert.deepEqual([expertPuzzleId('barrio', 1), (await solo.fails(ana.client.get('/api/crosswords'), 403, 'locked')).code], ['x-barrio-01', 'locked']);
});
