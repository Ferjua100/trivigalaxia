// Lo que paga un crucigrama (docs/CRUCIGRAMAS.md §6.5): una sola vez, repetir, dobles clics, zonas y mapas, diario con su cofre y
// calendario, tope del día, misiones y logros.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CROSSWORDS, CROSSWORD_PRIZES } from '../../shared/crosswords.js';
import { MISSIONS, MISSIONS_BY_ID, isCrossword, pickMissions, pickReplacement } from '../../server/data/missions.js';
import { gameDay } from '../../server/lib/dates.js';
import { MONDAY, range, startSolo } from '../cruci-solo-kit.js';

const DAY = 86_400_000;
const day = (n) => `d-2026-01-${String(n).padStart(2, '0')}`;

test('terminar paga filas, estrellas y experiencia; el final se guarda y volver a mirarlo no paga', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const { finished } = await solo.finish(ana, 'barrio-01');
  assert.deepEqual([finished.stars, finished.newStars, finished.own, finished.first, finished.guessed], [3, 3, 4, true, false]);
  assert.deepEqual(finished.parts, { rows: 8, stars: 30, secret: 0, daily: 0, sent: 0, zone: 0, map: 0 });
  assert.equal(finished.rewards.xp >= 4 * 14 + 20, true);
  assert.equal(solo.log(ana, 'crossword'), 38);
  const wallet = solo.services.users.getWallet(ana.id);
  assert.deepEqual(finished.wallet, wallet);
  const { last } = await solo.see(ana, 'barrio-01');
  assert.deepEqual([last.parts, last.wallet], [finished.parts, wallet]);
  for (const outcome of [await solo.word(ana, 'barrio-01', 3), await solo.secret(ana, 'barrio-01'), await solo.help(ana, 'barrio-01', { kind: 'letter', row: 0, seen: 0 })]) assert.equal(outcome.finished, null);
  assert.deepEqual(solo.services.users.getWallet(ana.id), wallet);
});

test('doble clic y dos pestañas en la última fila: se cobra una vez', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  for (let row = 0; row < 3; row += 1) await solo.word(ana, 'barrio-01', row);
  const all = await Promise.all(Array.from({ length: 6 }, () => solo.word(ana, 'barrio-01', 3)));
  assert.equal(all.filter((v) => v.finished).length, 1);
  assert.ok(all.every((v) => v.board.done && v.last.stars === 3), 'todas ven el final con sus premios');
  assert.equal(solo.log(ana, 'crossword'), 38);
  assert.equal(solo.row(ana, 'barrio-01').times_done, 1);
});

test('si algo falla al terminar, no se cobra ni se da por hecho: se puede repetir', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  for (let row = 0; row < 3; row += 1) await solo.word(ana, 'barrio-01', row);
  const { events } = solo.services, emit = events.emit;
  events.emit = () => { throw new Error('fallo de prueba'); };
  assert.equal((await ana.client.post(solo.url('barrio-01', 'word'), { row: 3, word: solo.solution('barrio-01').rows[3] })).status, 500);
  events.emit = emit;
  assert.deepEqual([solo.log(ana, 'crossword'), solo.row(ana, 'barrio-01').stars, solo.services.crosswordHelps.plays(ana.id)], [0, 0, false]);
  assert.equal((await solo.word(ana, 'barrio-01', 3)).finished.first, true);
});

test('repetir solo paga las estrellas nuevas, y no mueve ni la barra ni los contadores', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const low = await solo.finish(ana, 'barrio-01', { told: 2 });
  assert.deepEqual([low.finished.stars, low.finished.own, low.finished.told, low.finished.parts.rows, low.finished.parts.stars], [1, 2, 2, 4, 10]);
  const better = await solo.finish(ana, 'barrio-01', { again: true });
  assert.deepEqual([better.finished.newStars, better.finished.first, better.finished.parts.rows, better.finished.parts.stars, better.best.stars, better.best.timesDone], [2, false, 0, 20, 3, 2]);
  assert.deepEqual(better.finished.helpsWon, []);
  const same = await solo.finish(ana, 'barrio-01', { again: true });
  assert.deepEqual([same.finished.newStars, same.finished.rewards.coins, same.finished.rewards.xp], [0, 0, 0]);
  assert.equal(solo.services.activity.getCounter(ana.id, 'cw:done'), 1);
  assert.equal(solo.services.activity.getCounter(ana.id, 'cw:stars'), 3);
  assert.equal(same.finished.bar.at, 1);
});

test('con menos de la mitad de filas propias cuenta como hecho pero no paga; se cobra al repetirlo bien', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const lumi = await solo.finish(ana, 'barrio-01', { told: 3 });
  assert.deepEqual([lumi.finished.stars, lumi.finished.own, solo.log(ana, 'crossword')], [1, 1, 0]);
  assert.equal((await solo.ok(ana.client.get('/api/crosswords'))).done, 1, 'y abre camino igual');
  const own = await solo.finish(ana, 'barrio-01', { again: true });
  assert.deepEqual([own.finished.first, own.finished.parts.rows, own.finished.parts.stars], [false, 8, 30]);
});

test('adivinar la secreta paga por letra tapada, y al repetir ya no', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  await solo.secret(ana, 'barrio-01');
  const { finished } = await solo.finish(ana, 'barrio-01');
  assert.deepEqual([finished.guessed, finished.parts.secret], [true, 8]);
  await solo.open(ana, 'barrio-01', { again: true });
  await solo.secret(ana, 'barrio-01');
  assert.equal((await solo.finish(ana, 'barrio-01')).finished.parts.secret, 0);
  assert.equal(solo.services.activity.getCounter(ana.id, 'cw:secrets'), 1);
});

test('zona y mapa enteros: sus premios, una sola vez', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  solo.mark(ana, range('barrio', 1, 4));
  const zone = await solo.finish(ana, 'barrio-05');
  assert.deepEqual([zone.finished.zoneDone, zone.finished.mapDone, zone.finished.parts.zone], [true, false, CROSSWORD_PRIZES.zoneCoins]);
  solo.mark(ana, range('barrio', 6, 19));
  const map = await solo.finish(ana, 'barrio-20');
  assert.deepEqual([map.finished.zoneDone, map.finished.mapDone, map.finished.next], [true, true, null]);
  assert.deepEqual([solo.log(ana, 'crossword_zone'), solo.log(ana, 'crossword_map')], [50, 100]);
  assert.ok(map.finished.rewards.chests.includes('silver') && map.finished.rewards.gems >= 3);
  assert.ok(map.finished.helpsWon.some((won) => won.source === 'map' && won.lot.word === 1));
  const again = await solo.finish(ana, 'barrio-20', { again: true });
  assert.deepEqual([again.finished.zoneDone, again.finished.mapDone], [false, false]);
  assert.equal(solo.log(ana, 'crossword_map'), 100);
});

test('las monedas por filas y estrellas entran en el tope diario del juego; las del diario, no', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  solo.services.rewards.grant(ana.id, { coins: 5000 }, { reason: 'test', gameCoins: true });
  const { finished } = await solo.finish(ana, 'barrio-01');
  assert.deepEqual([finished.coinsCapped, solo.log(ana, 'crossword')], [true, 0]);
  await solo.finish(ana, day(12));
  assert.equal(solo.log(ana, 'crossword_daily'), 60);
});

test('diario: el de hoy paga 60 y cuenta para el cofre; los atrasados, como uno normal; el de mañana no se abre', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const today = await solo.finish(ana, day(12));
  assert.deepEqual(today.finished.daily, { onTime: true, nextChestIn: 6, streak: 1, chest: null });
  assert.deepEqual([today.finished.parts.daily, solo.log(ana, 'crossword_daily')], [60, 60]);
  const late = await solo.finish(ana, day(11));
  assert.deepEqual([late.finished.daily, late.finished.parts.daily, late.finished.parts.stars], [{ onTime: false, nextChestIn: 6, streak: 1, chest: null }, 0, 30]);
  assert.equal((await solo.fails(ana.client.post('/api/crosswords/plays', { play: day(13) }), 403, 'locked')).details.reason, 'not_yet');
  const { crosswords } = (await ana.client.get('/api/me')).body.notices;
  assert.deepEqual(crosswords, { daily: 'done', nextChestIn: 6, streak: 1, sends: 0 });
});

test('diario empezado hoy y terminado mañana: ya no es a tiempo', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.open(ana, day(12));
  await solo.word(ana, day(12), 0);
  solo.setNow(MONDAY + DAY);
  const { finished } = await solo.finish(ana, day(12));
  assert.deepEqual([finished.daily.onTime, finished.parts.daily, solo.log(ana, 'crossword_daily')], [false, 0, 0]);
  assert.equal((await solo.ok(ana.client.get('/api/crosswords/daily'))).streak.current, 0);
});

/** Lo que dice el menú del diario: [cómo está el de hoy, los que lleva en su día, los que faltan para el cofre, los seguidos]. */
const dailyOf = async (solo, who) => { const { daily } = await solo.ok(who.client.get('/api/crosswords')); return [daily.status, daily.total, daily.nextChestIn, daily.streak.current]; };
/** Diarios ya hechos en su día (o tarde), sin jugarlos. `chests`: en cuáles cobró el cofre, con la ayuda que lo apunta. */
function pastDailies(solo, who, days, { onTime = 1, chests = [] } = {}) {
  for (const d of days) solo.db.prepare("INSERT INTO crossword_plays (user_id, play, puzzle, stars, on_time, times_done, created_at, updated_at) VALUES (?, ?, ?, 3, ?, 1, 1, 1)").run(who.id, `d-${d}`, `d-${d}`, onTime);
  for (const d of chests) solo.services.crosswordHelps.grant(who.id, 'streak', `d-${d}`);
}

test('cofre del diario: uno cada siete hechos en su día, aunque sean dos por semana; los atrasados no suman', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  for (const [i, offset] of [0, 3, 7, 10, 14, 17, 21, 24].entries()) {      // lunes y jueves
    solo.setNow(MONDAY + offset * DAY);
    assert.deepEqual(await dailyOf(solo, ana), ['todo', i, i < 7 ? 7 - i : 7, 0]);
    const { finished } = await solo.finish(ana, `d-${gameDay(MONDAY + offset * DAY)}`);
    assert.deepEqual(finished.daily, { onTime: true, nextChestIn: i < 6 ? 6 - i : i === 6 ? 7 : 6, streak: 1, chest: i === 6 ? 'silver' : null });
    assert.equal(finished.helpsWon.some((won) => won.source === 'streak' && won.lot.word === 1), i === 6, 'y con el cofre, su ayuda');
    assert.deepEqual(finished.rewards.achievements.filter(({ id }) => id === 'cruci-diario').map(({ tierName }) => tierName), { 2: ['bronce'], 6: ['plata'] }[i] ?? [], '«Cita diaria» cuenta los mismos');
    if (i === 3) {
      const late = (await solo.finish(ana, day(13))).finished;
      assert.deepEqual([late.daily, late.rewards.chests], [{ onTime: false, nextChestIn: 3, streak: 1, chest: null }, []]);
      assert.deepEqual(await dailyOf(solo, ana), ['done', 4, 3, 1]);
    }
  }
  const { total, nextChestIn, streak, days } = await solo.ok(ana.client.get('/api/crosswords/daily'));
  assert.deepEqual([total, nextChestIn, streak, days.length], [8, 6, { current: 1, best: 1 }, 5]);
  assert.equal(solo.services.inventory.listChests(ana.id).filter(({ type }) => type === 'silver').length, 1);
});

test('cofre del diario, siete días seguidos: igual que siempre, y al octavo vuelve a contar', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  for (let i = 0; i < 8; i += 1) {
    solo.setNow(MONDAY + i * DAY);
    const { finished } = await solo.finish(ana, day(12 + i));
    assert.deepEqual(finished.daily, { onTime: true, nextChestIn: i < 6 ? 6 - i : i === 6 ? 7 : 6, streak: i + 1, chest: i === 6 ? 'silver' : null });
  }
  assert.deepEqual(await dailyOf(solo, ana), ['done', 8, 6, 8]);
  solo.setNow(MONDAY + 35 * DAY);
  assert.deepEqual(await dailyOf(solo, ana), ['todo', 8, 6, 0], 'cuatro semanas después, lo que llevaba sigue ahí');
  assert.deepEqual((await solo.ok(ana.client.get('/api/crosswords/daily'))).streak, { current: 0, best: 8 });
});

test('cofre del diario, quien venía de contar días seguidos: ni más lejos que antes, ni lo cobra dos veces', async (t) => {
  const solo = await startSolo(t);
  const who = {}, january = (from, n) => Array.from({ length: n }, (_, i) => gameDay(MONDAY + (from - 12 + i) * DAY));
  for (const name of ['five', 'paid', 'ten', 'loose', 'late']) who[name] = await solo.registerUser();
  pastDailies(solo, who.five, january(7, 5));                                              // iba 5 seguidos: le faltaban 2
  pastDailies(solo, who.paid, january(5, 7), { chests: january(11, 1) });                  // ayer cobró el de los 7
  pastDailies(solo, who.ten, january(2, 10), { chests: january(8, 1) });                   // iba 10 seguidos: cobró el de los 7 y le faltaban 4
  pastDailies(solo, who.loose, [...january(1, 6), ...january(8, 3), ...january(11, 1)]);   // diez sueltos y ningún cofre
  pastDailies(solo, who.late, january(1, 9), { onTime: 0 });                               // hechos otro día: no cuentan, como siempre
  const now = async () => Object.fromEntries(await Promise.all(Object.entries(who).map(async ([name, one]) => [name, (await dailyOf(solo, one)).slice(1, 3)])));
  assert.deepEqual(await now(), { five: [5, 2], paid: [7, 7], ten: [10, 4], loose: [10, 1], late: [0, 7] });
  const chest = async (one, offset) => { solo.setNow(MONDAY + offset * DAY); return (await solo.finish(one, `d-${gameDay(MONDAY + offset * DAY)}`)).finished.daily.chest; };
  assert.deepEqual([await chest(who.five, 0), await chest(who.five, 3)], [null, 'silver'], 'dos días sueltos, y llega');
  assert.deepEqual([await chest(who.loose, 3), (await dailyOf(solo, who.loose)).slice(1, 3)], ['silver', [11, 3]], 'los que ya tenía le valen, y los que sobran, para el siguiente');
  for (const offset of [4, 5, 6, 7, 8, 9]) assert.equal(await chest(who.paid, offset), null);
  assert.equal(await chest(who.paid, 10), 'silver');
  // Repetir el del día, o que lleguen dos últimas filas a la vez, no da otro
  solo.setNow(MONDAY + 10 * DAY);
  const again = await solo.finish(who.paid, `d-${gameDay(MONDAY + 10 * DAY)}`, { again: true });
  assert.deepEqual([again.finished.daily, solo.services.inventory.listChests(who.paid.id).filter(({ type }) => type === 'silver').length], [{ onTime: false, nextChestIn: 7, streak: 7, chest: null }, 1]);
});

test('calendario: hasta hoy, con lo hecho y a tiempo; meses sin diarios o por llegar, no', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.finish(ana, day(12));
  await solo.open(ana, day(3));
  await solo.word(ana, day(3), 0);
  await solo.open(ana, day(4));
  const month = await solo.ok(ana.client.get('/api/crosswords/daily'));
  assert.deepEqual([month.today, month.month, month.prev, month.next, month.days.length], ['2026-01-12', '2026-01', null, null, 12]);
  assert.deepEqual([month.days[11].stars, month.days[11].onTime, month.days[2].started, month.days[3].started, month.days[0].started], [3, true, true, false, false], 'abrirlo y salir no es dejarlo a medias');
  await solo.fails(ana.client.get('/api/crosswords/daily?month=2026-02'), 403, 'locked');
  await solo.fails(ana.client.get('/api/crosswords/daily?month=2025-11'), 404, 'not_found');
  for (const bad of ['2026-13', 'enero', '2026-1', '2026-01-01']) await solo.fails(ana.client.get(`/api/crosswords/daily?month=${bad}`), 400, 'validation');
  solo.setNow(Date.parse('2026-02-03T16:00:00Z'));
  const next = await solo.ok(ana.client.get('/api/crosswords/daily'));
  assert.deepEqual([next.month, next.prev, next.days.length], ['2026-02', '2026-01', 3]);
  const back = await solo.ok(ana.client.get('/api/crosswords/daily?month=2026-01'));
  assert.deepEqual([back.next, back.days.length], ['2026-02', 31]);
});

test('uno enviado por un amigo: 10 monedas y 40 XP, solo los tres primeros del día, y nada si ya lo tenía hecho', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const puzzles = { 1: 'pirata-01', 2: 'pirata-02', 3: 'pirata-03', 4: 'pirata-04', 5: 'barrio-01' };
  const answered = [];
  solo.services.crosswordSends.forPlay = (userId, id) => (userId === ana.id && puzzles[id] ? { id, puzzle: puzzles[id], from: { id: 9, username: 'Leo' } } : null);
  solo.services.crosswordSends.onDone = (userId, done) => { answered.push(done); return []; };
  await solo.finish(ana, 'barrio-01');
  const known = await solo.finish(ana, 's-5');
  assert.deepEqual([known.finished.first, known.finished.parts.sent, known.finished.rewards.xp], [false, 0, 0]);
  const paid = [];
  for (const id of [1, 2, 3, 4]) { const { finished, sent } = await solo.finish(ana, `s-${id}`); paid.push(finished.parts.sent); assert.equal(sent.from.username, 'Leo'); }
  assert.deepEqual(paid, [10, 10, 10, 0]);
  const home = await solo.ok(ana.client.get('/api/crosswords'));
  assert.deepEqual([home.done, home.stars], [1, 3], 'no cuentan para los mapas');
  assert.deepEqual(answered.at(-1), { play: 's-4', puzzle: 'pirata-04', result: { stars: 3, helps: 0, told: 0, guessed: false }, first: true });
  assert.equal(answered.find((done) => done.play === 's-5').first, false);
  assert.deepEqual(solo.services.crosswords.lastResult(ana.id, 's-4'), { puzzle: 'pirata-04', stars: 3, helps: 0, told: 0, guessed: false });
  assert.deepEqual([solo.services.crosswords.isDone(ana.id, 'pirata-04'), solo.services.crosswords.isDone(ana.id, 'pirata-05')], [true, false]);
  await solo.fails(ana.client.post('/api/crosswords/plays', { play: 's-77' }), 404, 'not_found');
});

test('el mismo crucigrama por dos vías cuenta una vez para la barra y los contadores; en el mapa sigue dando lo suyo', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const puzzles = { 1: 'barrio-01', 2: 'barrio-01', 3: 'barrio-02' };
  solo.services.crosswordSends.forPlay = (userId, id) => (puzzles[id] ? { id, puzzle: puzzles[id], from: { id: 9, username: 'Leo' } } : null);
  solo.services.crosswordSends.onDone = () => [];
  const count = () => { const n = solo.services.activity.getCounters(ana.id); return ['cw:bar', 'cw:clean', 'cw:secrets', 'cw:done', 'cw:stars'].map((key) => n[key] ?? 0); };
  const guess = async (play) => { await solo.open(ana, play, { again: true }); await solo.secret(ana, play); return solo.finish(ana, play); };

  // primero de un amigo, luego en el mapa y luego de otro amigo
  assert.equal((await guess('s-1')).finished.first, true);
  assert.deepEqual(count(), [1, 1, 1, 0, 0], 'de un amigo no es de los mapas');
  const { finished } = await guess('barrio-01');
  assert.deepEqual([finished.first, finished.newStars, finished.bar.at, finished.next], [false, 3, 1, 'barrio-02']);
  assert.ok(finished.parts.rows > 0 && finished.parts.stars > 0, 'el del mapa se cobra');
  assert.deepEqual(count(), [1, 1, 1, 1, 3], 'suma en el mapa, y nada más');
  assert.equal((await guess('s-2')).finished.first, false);
  assert.deepEqual(count(), [1, 1, 1, 1, 3]);

  // al revés: en el mapa y luego de un amigo
  assert.equal((await solo.finish(ana, 'barrio-02')).finished.first, true);
  assert.deepEqual(count(), [2, 2, 1, 2, 6]);
  await solo.finish(ana, 's-3');
  assert.deepEqual(count(), [2, 2, 1, 2, 6]);
  const home = await solo.ok(ana.client.get('/api/crosswords'));
  assert.deepEqual([home.done, home.stars, home.bar.at], [2, 6, 2]);
});

test('si avisar al amigo falla, el crucigrama se termina y se cobra igual', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  solo.services.crosswordSends.onDone = () => { solo.services.crosswordHelps.grant(ana.id, 'sent', 7); throw new Error('fallo de prueba'); };
  const { finished } = await solo.finish(ana, 'barrio-01');
  assert.ok(!finished.helpsWon.some((won) => won.source === 'sent'), 'la ayuda deshecha no se enseña');
  assert.deepEqual([finished.stars, finished.sent, solo.log(ana, 'crossword')], [3, null, 38]);
});

// ───────────────────────── misiones y logros ─────────────────────────

test('misiones: sin crucigramas el reparto es el de siempre; con los dos juegos toca una; solo crucigramas, las tres', () => {
  const profile = { online: true, packs: 20, wrong: 30, modesOff: [] };
  for (const period of ['daily', 'weekly']) for (let i = 0; i < 200; i += 1) {
    const usual = pickMissions(period, `s${i}`, profile).map((m) => m.id);
    assert.ok(usual.every((id) => !isCrossword(MISSIONS_BY_ID.get(id))));
    const one = pickMissions(period, `s${i}`, { ...profile, crosswords: 1 }).map((m) => m.id);
    assert.deepEqual([one.filter((id) => isCrossword(MISSIONS_BY_ID.get(id))).length, one.filter((id) => usual.includes(id)).length], [1, 2], 'cambia una y deja las otras dos');
    const three = pickMissions(period, `s${i}`, { ...profile, crosswords: 3 });
    assert.ok(three.length === 3 && three.every(isCrossword));
    assert.equal(new Set(three.map((m) => m.group)).size, 3, 'de temas distintos');
    const swapped = pickReplacement(period, `r${i}`, { ...profile, crosswords: 1 }, { takenIds: one, canUse: () => true });
    assert.ok(swapped && !isCrossword(swapped), 'si ya tiene la suya, no le toca otra de crucigramas');
  }
  assert.ok(pickMissions('daily', 'x', { ...profile, crosswords: 3, modesOff: ['crosswords'] }).every((m) => !isCrossword(m)));
});

test('misiones de crucigramas: tocan al día siguiente de jugar, avanzan, y se cambian si el profe los apaga', async (t) => {
  const solo = await startSolo(t);
  const teacher = await solo.registerUser({ teacher: true }), ana = await solo.registerUser();
  const crosswordsOf = async () => { const { daily, weekly } = await solo.ok(ana.client.get('/api/missions')); return [daily, weekly].map(({ missions }) => missions.filter((m) => m.id.includes('cruci'))); };
  assert.deepEqual(await crosswordsOf(), [[], []]);
  await solo.finish(ana, 'barrio-01');
  solo.setNow(MONDAY + 7 * DAY - 60_000);
  let [daily] = await crosswordsOf();
  assert.equal(daily.length, 3, 'en la última semana solo ha jugado a los crucigramas');
  assert.equal(new Set(daily.map((m) => m.id)).size, 3);
  await solo.finish(ana, day(19 - 1));
  await solo.finish(ana, 'barrio-02');
  [daily] = await crosswordsOf();
  assert.ok(daily.every((m) => m.progress > 0 || m.id === 'd-cruci-secreta-1' || m.id === 'd-cruci-diario'));
  await solo.ok(teacher.client.patch('/api/teacher/control', { modes: { crosswords: false } }));
  const [off, weekly] = await crosswordsOf();
  assert.ok(off.every((m) => m.completed) && weekly.every((m) => m.completed), 'las que ya no se pueden hacer se han cambiado');
});

test('con finales de verdad se mueven las ocho misiones de crucigramas y los siete logros de jugar solo', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const events = [];
  solo.services.events.on('crossword_done', (userId, data) => { events.push(data); });
  solo.mark(ana, range('barrio', 1, 19));
  await solo.open(ana, 'barrio-20');
  await solo.secret(ana, 'barrio-20');
  await solo.finish(ana, 'barrio-20');
  await solo.finish(ana, day(12));
  assert.deepEqual(MISSIONS.filter(isCrossword).filter((m) => !events.some((data) => m.events.crossword_done(data, { day: '2026-01-12' }))).map((m) => m.id), []);
  const { achievements } = await solo.ok(ana.client.get('/api/achievements'));
  assert.deepEqual(achievements.filter((a) => a.category === 'crucigramas' && !a.progress).map((a) => a.id), ['cruci-online', 'cruci-duo', 'cruci-enviar', 'cruci-gigantes', 'cruci-coronas', 'cruci-veinte-gigantes', 'cruci-todas-coronas'], 'los tres de jugar con otros y los de después del mapa');
});

test('logros de crucigramas: avanzan al terminar, dan sus monedas y un Susurro en el último nivel', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const { finished } = await solo.finish(ana, 'barrio-01');
  const first = finished.rewards.achievements.find((a) => a.id === 'cruci-primero');
  assert.deepEqual(first.reward, { coins: 20, gems: 0, helps: { word: 1 } });
  assert.ok(finished.helpsWon.some((won) => won.source === 'achievement' && won.lot.word === 1));
  assert.equal(finished.rewards.helps, undefined, 'las ayudas van en helpsWon, una sola vez');
  solo.services.activity.incrCounter(ana.id, 'cw:done', 8);
  const tenth = await solo.finish(ana, 'barrio-02');
  assert.ok(tenth.finished.rewards.achievements.some((a) => a.id === 'cruci-hechos' && a.tier === 1 && !a.reward.helps));
  const { achievements, categories } = await solo.ok(ana.client.get('/api/achievements'));
  assert.equal(achievements.filter((a) => a.category === 'crucigramas').length, 15);
  assert.ok(categories.some((c) => c.id === 'crucigramas'));
});

test('barra y constantes: con una ayuda cada 3, ni jugando uno al día se pasan tres días sin ganar', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  let dry = 0;
  for (let i = 0; i < 12; i += 1) {
    solo.setNow(MONDAY + i * DAY);
    solo.mark(ana, i === 4 ? range('campamento', 1, 5) : []);
    const { finished } = await solo.finish(ana, range('barrio', i + 1, i + 1)[0]);
    dry = finished.helpsWon.length ? 0 : dry + 1;
    assert.ok(dry <= 2, `día ${i + 1}`);
  }
  assert.equal(CROSSWORDS.sentPaidPerDay, 3);
});
