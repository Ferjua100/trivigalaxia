// Camino de niveles (docs/NIVELES.md): la tabla de premios por nivel, los rangos, la curva de XP y los totales de economía.
// Solo datos de shared/: lo que hace el servidor con ellos tiene sus propios tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHESTS, ECONOMY, LEVEL_XP, MAX_LEVEL, POWERUPS, levelFromXp, xpToNext } from '../../shared/constants.js';
import { CATALOG, DEFAULT_EQUIPPED, RARITIES, findItem } from '../../shared/catalog.js';
import {
  LEGACY_REWARD, LEVEL_TRACK, PRIZE_TYPES, RANKS, isCosmeticPrize, legacyLevelFromXp, legacyReward, legacyXpToNext, levelCatchUp, levelPrizes,
  levelReward, nextPrize, nextRankUp, rankById, rankFor, rankUpAt, trackEntry,
} from '../../shared/levels.js';

const LEVELS = Array.from({ length: MAX_LEVEL - 1 }, (_, i) => i + 2); // 2..100
const RANK_LEVELS = LEVELS.filter((level) => level % 10 === 0);        // 10, 20… 100
const sameItem = (a, b) => a.kind === b.kind && a.id === b.id;
const key = (item) => `${item.kind}/${item.id}`;
/** Cosméticos del catálogo que se consiguen por nivel: [{ kind, id, level }]. */
const catalogLevelItems = () => Object.entries(CATALOG).flatMap(([kind, items]) => items
  .filter((item) => item.obtain.type === 'level').map((item) => ({ kind, id: item.id, level: item.obtain.value })));
const manifestPacks = () => JSON.parse(readFileSync(join(import.meta.dirname, '../../content/packs.manifest.json'), 'utf8')).packs;
const CHEST_ORDER = ['wood', 'silver', 'gold'];

// ───────────────────────── rangos ─────────────────────────

test('rangos: diez, de diez niveles, sin huecos del 1 al 100, con los nombres del contrato', () => {
  assert.equal(RANKS.length, 10);
  assert.deepEqual(RANKS.map((rank) => [rank.from, rank.to]), [[1, 9], [10, 19], [20, 29], [30, 39], [40, 49], [50, 59], [60, 69], [70, 79], [80, 89], [90, 100]]);
  assert.deepEqual([RANKS[0].name, RANKS[1].name, RANKS[2].name, RANKS[9].name], ['Cadete', 'Explorador', 'Piloto', 'Leyenda']);
  assert.equal(new Set(RANKS.map((rank) => rank.id)).size, 10);
  assert.equal(new Set(RANKS.map((rank) => rank.name)).size, 10);
  assert.equal(new Set(RANKS.map((rank) => rank.emblem)).size, 10, 'cada insignia tiene su motivo');
  assert.equal(new Set(RANKS.map((rank) => rank.colors[0])).size, 10, 'cada rango tiene su color');
  RANKS.forEach((rank, i) => {
    assert.equal(rank.index, i + 1);
    assert.match(rank.id, /^[a-z]+$/);
    assert.equal(rank.colors.length, 3);
    for (const color of rank.colors) assert.match(color, /^#[0-9A-F]{6}$/);
    assert.ok(Object.isFrozen(rank) && Object.isFrozen(rank.colors));
  });
});

test('rangos: rankFor cubre todos los niveles, se ajusta fuera de rango y no inventa rango a los invitados', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const rank = rankFor(level);
    assert.ok(level >= rank.from && level <= rank.to, `nivel ${level}`);
  }
  assert.equal(rankFor(1).id, 'cadete');
  assert.equal(rankFor(9).id, 'cadete');
  assert.equal(rankFor(10).id, 'explorador');
  assert.equal(rankFor(20).id, 'piloto');
  assert.equal(rankFor(89).id, 'supernova');
  assert.equal(rankFor(90).id, 'leyenda');
  assert.equal(rankFor(100).id, 'leyenda');
  assert.equal(rankFor(0).id, 'cadete');
  assert.equal(rankFor(250).id, 'leyenda');
  assert.equal(rankFor(23.9).id, 'piloto');
  for (const nothing of [null, undefined, NaN, 'siete']) assert.equal(rankFor(nothing), null);
  assert.equal(rankById('capitan').name, 'Capitán');
  assert.equal(rankById('nadie'), null);
});

test('rangos: se estrena rango en los niveles 10, 20… 90 y en ninguno más', () => {
  const ups = [];
  for (let level = 1; level <= MAX_LEVEL; level++) if (rankUpAt(level)) ups.push(level);
  assert.deepEqual(ups, [10, 20, 30, 40, 50, 60, 70, 80, 90]);
  assert.equal(rankUpAt(30).id, 'navegante');
  assert.deepEqual(nextRankUp(1), { level: 10, rank: rankById('explorador') });
  assert.deepEqual(nextRankUp(10), { level: 20, rank: rankById('piloto') });
  assert.deepEqual(nextRankUp(89), { level: 90, rank: rankById('leyenda') });
  assert.equal(nextRankUp(90), null);
  assert.equal(nextRankUp(100), null);
  for (const entry of LEVEL_TRACK) assert.equal(entry.rank, rankUpAt(entry.level)?.id ?? null, `nivel ${entry.level}`);
});

test('rangos y títulos: nadie puede llevar un título con el nombre de un rango más alto que el suyo', () => {
  const names = RANKS.map((rank) => ({ rank, word: rank.name.toLowerCase() }));
  // Los de Multiplica Birds conservan el nombre de su juego, lleven o no «Leyenda»: se ganan allí, y con algo muy difícil.
  for (const item of CATALOG.title.filter(({ obtain }) => obtain.type !== 'birds')) {
    for (const { rank, word } of names) {
      if (!item.name.toLowerCase().includes(word)) continue;
      assert.equal(item.obtain.type, 'level', `«${item.name}» nombra el rango ${rank.name} y no se consigue por nivel`);
      assert.ok(item.obtain.value >= rank.from, `«${item.name}» se da en el nivel ${item.obtain.value} y nombra el rango ${rank.name} (desde el ${rank.from})`);
    }
  }
  // Los ids de siempre siguen ahí, en su nivel: nadie pierde lo que tiene.
  assert.equal(DEFAULT_EQUIPPED.title, 'novato');
  assert.deepEqual(findItem('title', 'novato').obtain, { type: 'free' });
  for (const [id, level] of [['curioso', 3], ['cadete', 6], ['piloto', 12], ['capitan', 20], ['comandante', 35], ['leyenda', 50]]) {
    assert.deepEqual(findItem('title', id).obtain, { type: 'level', value: level }, id);
  }
});

// ───────────────────────── la tabla ─────────────────────────

test('tabla: todos los niveles del 2 al 100 tienen premio principal con su clase y su texto', () => {
  assert.deepEqual(LEVEL_TRACK.map((entry) => entry.level), LEVELS);
  assert.equal(trackEntry(1), null);
  assert.equal(trackEntry(101), null);
  for (const entry of LEVEL_TRACK) {
    const { level, main, extras, bundle } = entry;
    assert.equal(trackEntry(level), entry);
    assert.ok(Object.hasOwn(PRIZE_TYPES, main.type), `nivel ${level}: clase ${main.type}`);
    assert.ok(typeof main.text === 'string' && main.text.length >= 3 && main.text.length <= 40, `nivel ${level}: texto «${main.text}»`);
    for (const prize of extras) {
      assert.ok(Object.hasOwn(PRIZE_TYPES, prize.type), `nivel ${level}: acompañamiento ${prize.type}`);
      assert.ok(typeof prize.text === 'string' && prize.text.length >= 3 && prize.text.length <= 40);
    }
    // El lote es válido para rewards.grant.
    assert.ok(Number.isInteger(bundle.coins) && bundle.coins > 0, `nivel ${level}: monedas`);
    assert.ok(Number.isInteger(bundle.gems) && bundle.gems > 0, `nivel ${level}: gemas`);
    for (const [id, qty] of Object.entries(bundle.powerups)) assert.ok(Object.hasOwn(POWERUPS, id) && Number.isInteger(qty) && qty > 0, `nivel ${level}: comodín ${id}`);
    for (const type of bundle.chests) assert.ok(Object.hasOwn(CHESTS, type), `nivel ${level}: cofre ${type}`);
    for (const item of bundle.items) assert.ok(findItem(item.kind, item.id), `nivel ${level}: ${key(item)} no está en el catálogo`);
    assert.ok(Object.isFrozen(entry) && Object.isFrozen(bundle) && Object.isFrozen(bundle.items) && Object.isFrozen(main), `nivel ${level}: la tabla no se puede tocar`);
  }
});

test('tabla: el premio principal está de verdad en el lote que paga el servidor', () => {
  for (const { level, main, bundle, fallback } of LEVEL_TRACK) {
    const where = `nivel ${level}`;
    if (isCosmeticPrize(main)) {
      assert.equal(main.kind, main.type, where);
      assert.deepEqual(bundle.items[0], { kind: main.kind, id: main.id }, where);
      const item = findItem(main.kind, main.id);
      assert.equal(main.name, item.name, where);
      assert.equal(main.rarity, item.rarity, where);
      assert.ok(Object.hasOwn(RARITIES, main.rarity), where);
      assert.ok(main.text.includes(item.name), where);
    } else if (main.type === 'coins') {
      assert.equal(main.amount, bundle.coins, where);
      assert.ok(main.amount >= 150, `${where}: una bolsa de monedas es más que las ${ECONOMY.levelUpCoins} de siempre`);
      assert.ok(main.text.includes(String(main.amount)), where);
    } else if (main.type === 'gems') {
      assert.equal(main.amount, bundle.gems, where);
      assert.ok(main.amount >= 3, where);
      assert.ok(main.text.includes(String(main.amount)), where);
    } else if (main.type === 'powerups') {
      assert.deepEqual(main.powerups, bundle.powerups, where);
      assert.equal(main.count, Object.values(main.powerups).reduce((sum, n) => sum + n, 0), where);
      assert.ok(main.count >= 2, where);
    } else if (main.type === 'chest') {
      assert.equal(bundle.chests[0], main.chest, where);
      assert.equal(main.text, CHESTS[main.chest].name, where);
    } else {
      assert.equal(main.type, 'planet', where);
      assert.equal(fallback.type, 'coins', `${where}: sin planeta, bolsa de monedas`);
      assert.equal(fallback.amount, bundle.coins, where);
    }
    assert.equal(Boolean(fallback), main.type === 'planet', where);
    if (main.type !== 'powerups') assert.deepEqual(bundle.powerups, {}, where);
  }
});

test('tabla: el acompañamiento cuenta todo lo demás del lote, sin repetir el premio principal', () => {
  for (const { level, main, extras, bundle } of LEVEL_TRACK) {
    const where = `nivel ${level}`;
    const all = [main, ...extras];
    const total = (type) => all.filter((prize) => prize.type === type).reduce((sum, prize) => sum + prize.amount, 0);
    assert.equal(total('coins'), bundle.coins, where);
    assert.equal(total('gems'), bundle.gems, where);
    assert.deepEqual(all.filter((prize) => prize.type === 'chest').map((prize) => prize.chest).sort(), [...bundle.chests].sort(), where);
    assert.deepEqual(all.filter(isCosmeticPrize).map(key).sort(), bundle.items.map(key).sort(), where);
    assert.equal(extras.filter((prize) => prize.type === main.type && !isCosmeticPrize(prize) && prize.type !== 'chest').length, 0, where);
  }
});

test('tabla: dos niveles seguidos no repiten la clase del premio principal', () => {
  for (let i = 1; i < LEVEL_TRACK.length; i++) {
    const [before, now] = [LEVEL_TRACK[i - 1], LEVEL_TRACK[i]];
    assert.notEqual(now.main.type, before.main.type, `niveles ${before.level} y ${now.level}: ${now.main.type}`);
    // Tampoco si el planeta está apagado y en su sitio queda la bolsa de monedas.
    if (now.fallback) assert.notEqual(now.fallback.type, before.main.type, `nivel ${now.level} sin planeta`);
    if (before.fallback) assert.notEqual(now.main.type, before.fallback.type, `nivel ${before.level} sin planeta`);
  }
});

test('tabla: cada cosmético está en el catálogo con obtain level igual a su nivel, y al revés', () => {
  const inTrack = LEVEL_TRACK.flatMap((entry) => entry.bundle.items.map((item) => ({ ...item, level: entry.level })));
  for (const item of inTrack) {
    assert.deepEqual(findItem(item.kind, item.id)?.obtain, { type: 'level', value: item.level }, `${key(item)} (nivel ${item.level})`);
  }
  const inCatalog = catalogLevelItems();
  for (const item of inCatalog) {
    assert.ok(Number.isInteger(item.level) && item.level >= 2 && item.level <= MAX_LEVEL, `${key(item)}: nivel ${item.level}`);
    assert.ok(trackEntry(item.level).bundle.items.some((other) => sameItem(other, item)), `${key(item)} es de nivel ${item.level} en el catálogo y la tabla no lo da ahí`);
  }
  assert.equal(inTrack.length, inCatalog.length);
});

test('tabla: ningún cosmético se da en dos niveles', () => {
  const seen = new Map();
  for (const { level, bundle } of LEVEL_TRACK) {
    for (const item of bundle.items) {
      assert.ok(!seen.has(key(item)), `${key(item)} sale en los niveles ${seen.get(key(item))} y ${level}`);
      seen.set(key(item), level);
    }
  }
});

test('tabla: al menos 45 niveles dan un cosmético y los avatares están repartidos por todo el Camino', () => {
  const withCosmetic = LEVEL_TRACK.filter((entry) => entry.bundle.items.length > 0);
  assert.equal(withCosmetic.length, 51);
  assert.ok(withCosmetic.length >= 45);
  const avatarLevels = LEVEL_TRACK.filter((entry) => entry.main.type === 'avatar').map((entry) => entry.level);
  assert.deepEqual(avatarLevels, [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]);
  // En cada rango hay algún cosmético de cada clase barata de hacer y, como mucho, cuatro niveles seguidos sin cosmético.
  let gap = 0;
  for (const entry of LEVEL_TRACK) {
    gap = entry.bundle.items.length ? 0 : gap + 1;
    assert.ok(gap <= 4, `demasiados niveles seguidos sin cosmético hasta el ${entry.level}`);
  }
  // Cosméticos nuevos del Camino (los que no se daban antes): 17 avatares, 10 marcos, 8 temas y 9 títulos.
  const legacy = LEVELS.flatMap((level) => legacyReward(level).items);
  const fresh = catalogLevelItems().filter((item) => !legacy.some((old) => sameItem(old, item)));
  const count = (kind) => fresh.filter((item) => item.kind === kind).length;
  assert.deepEqual({ avatar: count('avatar'), frame: count('frame'), theme: count('theme'), title: count('title') }, { avatar: 17, frame: 10, theme: 8, title: 9 });
});

test('tabla: cada 10 niveles, premio de rango: un avatar propio y un cofre bueno', () => {
  const rankAvatars = new Set();
  for (const level of RANK_LEVELS) {
    const { main, bundle } = trackEntry(level);
    const where = `nivel ${level}`;
    assert.equal(main.type, 'avatar', where);
    assert.ok(['raro', 'epico', 'legendario'].includes(main.rarity), where);
    assert.equal(bundle.chests.length, 1, where);
    assert.equal(bundle.chests[0], level >= 50 ? 'gold' : 'silver', where);
    assert.ok(bundle.coins >= 100 && bundle.gems >= 2, `${where}: más monedas y gemas que un nivel cualquiera`);
    rankAvatars.add(main.id);
  }
  assert.equal(rankAvatars.size, RANK_LEVELS.length);
  // Del 60 en adelante, y el último, son legendarios; y el premio crece con el rango.
  for (const level of [60, 70, 80, 90, 100]) assert.equal(trackEntry(level).main.rarity, 'legendario', `nivel ${level}`);
  for (let i = 1; i < RANK_LEVELS.length; i++) {
    assert.ok(trackEntry(RANK_LEVELS[i]).bundle.coins >= trackEntry(RANK_LEVELS[i - 1]).bundle.coins, `monedas del nivel ${RANK_LEVELS[i]}`);
    assert.ok(trackEntry(RANK_LEVELS[i]).bundle.gems >= trackEntry(RANK_LEVELS[i - 1]).bundle.gems, `gemas del nivel ${RANK_LEVELS[i]}`);
  }
});

test('tabla: las bolsas de monedas y de gemas no encogen al subir', () => {
  for (const type of ['coins', 'gems']) {
    const amounts = LEVEL_TRACK.filter((entry) => entry.main.type === type).map((entry) => entry.main.amount);
    assert.deepEqual(amounts, [...amounts].sort((a, b) => a - b), type);
  }
});

// ───────────────────────── lo de antes ─────────────────────────

test('lo de antes: legacyReward es lo que pagaba el juego (50 monedas, 1 gema, cofre de madera cada 5 y sus objetos)', () => {
  assert.equal(LEGACY_REWARD, legacyReward);
  assert.deepEqual(legacyReward(2), { coins: 50, gems: 1, powerups: {}, chests: [], items: [], packs: [] });
  assert.deepEqual(legacyReward(5), { coins: 50, gems: 1, powerups: {}, chests: ['wood'], items: [{ kind: 'avatar', id: 'dino' }], packs: [] });
  assert.deepEqual(legacyReward(12).items, [{ kind: 'theme', id: 'selva' }, { kind: 'title', id: 'piloto' }]);
  assert.deepEqual(legacyReward(20), { coins: 50, gems: 1, powerups: {}, chests: ['wood'], items: [{ kind: 'avatar', id: 'mago' }, { kind: 'title', id: 'capitan' }], packs: [] });
  assert.deepEqual(legacyReward(100).chests, ['wood']);
  const withItems = LEVELS.filter((level) => legacyReward(level).items.length);
  assert.deepEqual(withItems, [3, 5, 6, 7, 10, 12, 20, 35, 50]);
  for (const level of [0, 1, 101, 2.5]) assert.deepEqual(legacyReward(level), { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] });
  // El planeta de nivel sale de la lista de planetas (el manifiesto), antes y ahora.
  const packs = manifestPacks();
  assert.deepEqual(legacyReward(8, { packs }).packs, ['oceanos']);
  assert.deepEqual(levelReward(8, { packs }).packs, ['oceanos']);
  assert.deepEqual(LEVELS.filter((level) => levelReward(level, { packs }).packs.length), [8]);
  // Devuelve copias: tocar una no estropea la siguiente.
  legacyReward(5).items.push({ kind: 'avatar', id: 'lumi' });
  assert.equal(legacyReward(5).items.length, 1);
});

test('lo de antes sigue en su nivel: cada nivel da todo lo que daba, o más', () => {
  for (const level of LEVELS) {
    const [now, before] = [levelReward(level), legacyReward(level)];
    const where = `nivel ${level}`;
    assert.ok(now.coins >= before.coins, `${where}: monedas`);
    assert.ok(now.gems >= before.gems, `${where}: gemas`);
    for (const item of before.items) assert.ok(now.items.some((other) => sameItem(other, item)), `${where}: falta ${key(item)}`);
    // El cofre de madera de cada 5 niveles sigue, o en su sitio hay uno mejor.
    assert.ok(now.chests.length >= before.chests.length, `${where}: cofres`);
    if (before.chests.length) assert.ok(Math.max(...now.chests.map((type) => CHEST_ORDER.indexOf(type))) >= CHEST_ORDER.indexOf(before.chests[0]), `${where}: cofre peor`);
  }
});

test('ponerse al día: levelCatchUp es justo lo que la tabla da de más, y nunca resta', () => {
  for (const level of LEVELS) {
    const [now, before, extra] = [levelReward(level), legacyReward(level), levelCatchUp(level)];
    const where = `nivel ${level}`;
    assert.equal(extra.coins, now.coins - before.coins, where);
    assert.equal(extra.gems, now.gems - before.gems, where);
    assert.ok(extra.coins >= 0 && extra.gems >= 0, where);
    assert.deepEqual(extra.powerups, now.powerups, where);
    assert.deepEqual(extra.packs, [], where);
    assert.deepEqual([...extra.items, ...before.items].map(key).sort(), now.items.map(key).sort(), where);
    // Cofres: se entrega lo que no se dio. Madera por madera, nada; plata u oro donde había madera, el nuevo entero.
    const stillWood = before.chests.length && now.chests.includes('wood');
    assert.deepEqual(extra.chests, stillWood ? now.chests.filter((type, i) => i !== now.chests.indexOf('wood')) : now.chests, where);
  }
  assert.deepEqual(levelCatchUp(3), { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] });
  assert.deepEqual(levelCatchUp(5), { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] });
  assert.deepEqual(levelCatchUp(2), { coins: 0, gems: 0, powerups: {}, chests: [], items: [{ kind: 'frame', id: 'fugaz' }], packs: [] });
  assert.deepEqual(levelCatchUp(10), { coins: 50, gems: 1, powerups: {}, chests: ['silver'], items: [], packs: [] });
  assert.deepEqual(levelCatchUp(1), { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] });
});

// ───────────────────────── funciones para pagar y para enseñar ─────────────────────────

test('levelReward: lote completo y siempre una copia nueva', () => {
  assert.deepEqual(levelReward(2), { coins: 50, gems: 1, powerups: {}, chests: [], items: [{ kind: 'frame', id: 'fugaz' }], packs: [] });
  assert.deepEqual(levelReward(4), { coins: 50, gems: 1, powerups: { double: 1, skip: 1 }, chests: [], items: [], packs: [] });
  assert.deepEqual(levelReward(10), { coins: 100, gems: 2, powerups: {}, chests: ['silver'], items: [{ kind: 'avatar', id: 'astro' }], packs: [] });
  assert.deepEqual(levelReward(100), { coins: 1000, gems: 10, powerups: {}, chests: ['gold'], items: [{ kind: 'avatar', id: 'superlumi' }], packs: [] });
  for (const level of [0, 1, 101, 3.5, null]) assert.deepEqual(levelReward(level), { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] });
  const first = levelReward(20);
  first.items.pop(); first.chests.push('gold'); first.powerups.fifty = 9; first.items[0].id = 'otro';
  assert.deepEqual(levelReward(20), { coins: 100, gems: 2, powerups: {}, chests: ['silver'], items: [{ kind: 'avatar', id: 'mago' }, { kind: 'title', id: 'capitan' }], packs: [] });
  // Un planeta de nivel en cualquier otro nivel (paquetes de prueba, un manifiesto futuro) también se paga.
  const packs = [{ id: 'nivel', name: 'Planeta de prueba', unlock: { type: 'level', value: 2 } }, { id: 'otro', unlock: { type: 'coins', price: 100 } }];
  assert.deepEqual(levelReward(2, { packs }).packs, ['nivel']);
  assert.deepEqual(levelReward(3, { packs }).packs, []);
  assert.deepEqual(levelReward(1, { packs: [{ id: 'raro', unlock: { type: 'level', value: 1 } }] }).packs, ['raro']);
});

test('levelPrizes: el planeta sale de la lista de planetas; si no está, bolsa de monedas', () => {
  const packs = manifestPacks();
  const generic = levelPrizes(8);
  assert.deepEqual(generic.main, { type: 'planet', text: 'Planeta nuevo' });
  assert.deepEqual(generic.extras.map((prize) => prize.text), ['Bolsa de 150 monedas', '1 gema']);
  const real = levelPrizes(8, { packs });
  assert.equal(real.main.type, 'planet');
  assert.equal(real.main.packId, 'oceanos');
  assert.equal(real.main.text, 'Planeta Abisal');
  assert.equal(real.main.pack, packs.find((pack) => pack.id === 'oceanos'));
  assert.deepEqual(real.extras.map((prize) => prize.text), ['Bolsa de 150 monedas', '1 gema']);
  const off = levelPrizes(8, { packs: packs.filter((pack) => pack.id !== 'oceanos') });
  assert.deepEqual(off.main, { type: 'coins', amount: 150, text: 'Bolsa de 150 monedas' });
  assert.deepEqual(off.extras.map((prize) => prize.text), ['1 gema']);
  // Un planeta donde la tabla no lo anuncia va de acompañamiento, el primero.
  const extra = levelPrizes(2, { packs: [{ id: 'nivel', name: 'Planeta de prueba', unlock: { type: 'level', value: 2 } }] });
  assert.equal(extra.main.text, 'Marco Fugaz');
  assert.deepEqual(extra.extras.map((prize) => prize.text), ['Planeta de prueba', 'Bolsa de 50 monedas', '1 gema']);
  assert.equal(levelPrizes(1), null);
  assert.equal(levelPrizes(101, { packs }), null);
  assert.deepEqual(levelPrizes(20), { level: 20, rank: 'piloto', main: trackEntry(20).main, extras: trackEntry(20).extras });
});

test('nextPrize: el premio principal del nivel siguiente, y nada en el máximo', () => {
  assert.deepEqual(nextPrize(1), { type: 'frame', kind: 'frame', id: 'fugaz', name: 'Fugaz', rarity: 'comun', text: 'Marco Fugaz', level: 2, rank: null });
  assert.deepEqual(nextPrize(4), { type: 'avatar', kind: 'avatar', id: 'dino', name: 'Dino', rarity: 'raro', text: 'Avatar Dino', level: 5, rank: null });
  assert.equal(nextPrize(9).rank, 'explorador');
  assert.equal(nextPrize(9).text, 'Avatar Astro');
  assert.equal(nextPrize(7, { packs: manifestPacks() }).text, 'Planeta Abisal');
  assert.equal(nextPrize(7).text, 'Planeta nuevo');
  assert.equal(nextPrize(99).id, 'superlumi');
  assert.equal(nextPrize(100), null);
  for (let level = 1; level < MAX_LEVEL; level++) assert.equal(nextPrize(level).level, level + 1);
});

test('textos: cortos, en castellano y con el nombre de cada cosa', () => {
  const text = (level) => trackEntry(level).main.text;
  assert.equal(text(3), 'Título «Mente curiosa»');
  assert.equal(text(4), 'Lote de 2 comodines');
  assert.equal(text(7), 'Marco Estrellado');
  assert.equal(text(9), '3 gemas');
  assert.equal(text(11), 'Bolsa de 150 monedas');
  assert.equal(text(12), 'Tema Selva');
  assert.equal(text(13), '2 comodines 50/50');
  assert.equal(text(18), 'Cofre de plata');
  assert.equal(text(98), 'Cofre de oro');
  assert.equal(text(99), 'Lote de 10 comodines');
  assert.deepEqual(trackEntry(12).extras.map((prize) => prize.text), ['Título «Explorador estelar»', 'Bolsa de 50 monedas', '1 gema']);
  assert.deepEqual(trackEntry(50).extras.map((prize) => prize.text), ['Título «Comandante del universo»', 'Cofre de oro', 'Bolsa de 200 monedas', '5 gemas']);
});

// ───────────────────────── cosméticos nuevos ─────────────────────────

test('cosméticos de nivel: datos completos para dibujarlos', () => {
  const hex = /^#[0-9A-F]{6}$/;
  for (const { kind, id } of catalogLevelItems()) {
    const item = findItem(kind, id);
    assert.match(item.id, /^[a-z][a-z0-9-]*$/, key({ kind, id }));
    assert.ok(item.name.length >= 3 && item.name.length <= 24, `${key({ kind, id })}: «${item.name}»`);
    assert.ok(Object.hasOwn(RARITIES, item.rarity), key({ kind, id }));
    if (kind === 'avatar') {
      assert.match(item.species, /^[a-z]+$/, id);
      assert.match(item.extra, /^[a-z-]+$/, id);
      assert.equal(item.colors.length, 3, id);
    }
    if (kind === 'frame') {
      assert.match(item.style, /^[a-z]+$/, id);
      assert.ok(item.colors.length >= 2 && item.colors.length <= 5, id);
    }
    if (kind === 'theme') assert.equal(item.colors.length, 5, id);
    for (const color of item.colors ?? []) assert.match(color, hex, `${key({ kind, id })}: ${color}`);
  }
  for (const [kind, items] of Object.entries(CATALOG)) {
    assert.equal(new Set(items.map((item) => item.id)).size, items.length, `ids repetidos en ${kind}`);
    assert.equal(new Set(items.map((item) => item.name)).size, items.length, `nombres repetidos en ${kind}`);
  }
});

// ───────────────────────── la curva ─────────────────────────

test('curva: 60 XP el primer nivel, 40 más cada uno y nunca más de 1500', () => {
  assert.deepEqual(LEVEL_XP, { first: 60, step: 40, cap: 1500 });
  assert.equal(xpToNext(1), 60);
  assert.equal(xpToNext(2), 100);
  assert.equal(xpToNext(10), 420);
  assert.equal(xpToNext(36), 1460);
  assert.equal(xpToNext(37), 1500);
  assert.equal(xpToNext(99), 1500);
  let total = 0;
  for (let level = 1; level < MAX_LEVEL; level++) {
    assert.ok(xpToNext(level) >= xpToNext(Math.max(1, level - 1)), `el nivel ${level} cuesta menos que el anterior`);
    assert.ok(xpToNext(level) <= legacyXpToNext(level), `el nivel ${level} cuesta más que antes`);
    total += xpToNext(level);
  }
  assert.equal(total, 121_860);
  assert.deepEqual(levelFromXp(0), { level: 1, xpInLevel: 0, xpToNext: 60 });
  assert.deepEqual(levelFromXp(59), { level: 1, xpInLevel: 59, xpToNext: 60 });
  assert.deepEqual(levelFromXp(60), { level: 2, xpInLevel: 0, xpToNext: 100 });
  assert.deepEqual(levelFromXp(480), { level: 5, xpInLevel: 0, xpToNext: 220 });
  assert.deepEqual(levelFromXp(121_859), { level: 99, xpInLevel: 1499, xpToNext: 1500 });
  assert.deepEqual(levelFromXp(121_860), { level: 100, xpInLevel: 0, xpToNext: 0 });
  assert.deepEqual(levelFromXp(999_999).level, 100);
});

test('curva: la de antes sigue disponible tal cual era', () => {
  assert.equal(legacyXpToNext(1), 100);
  assert.equal(legacyXpToNext(99), 5000);
  assert.deepEqual(legacyLevelFromXp(0), { level: 1, xpInLevel: 0, xpToNext: 100 });
  assert.deepEqual(legacyLevelFromXp(100), { level: 2, xpInLevel: 0, xpToNext: 150 });
  assert.deepEqual(legacyLevelFromXp(700), { level: 5, xpInLevel: 0, xpToNext: 300 });
  assert.deepEqual(legacyLevelFromXp(252_449).level, 99);
  assert.deepEqual(legacyLevelFromXp(252_450), { level: 100, xpInLevel: 0, xpToNext: 0 });
});

test('curva: con la misma XP nadie queda en un nivel más bajo que antes (toda la XP, de 0 al máximo)', () => {
  const LEGACY_MAX_XP = 252_450; // lo que pedía antes el nivel 100
  // Se recorre la XP de una en una llevando los dos niveles a la vez (y se compara con las funciones de verdad cada 97).
  let [now, nowLeft, before, beforeLeft] = [1, xpToNext(1), 1, legacyXpToNext(1)];
  let raised = 0;
  for (let xp = 0; xp <= LEGACY_MAX_XP + 2000; xp++) {
    if (xp > 0) {
      if (now < MAX_LEVEL && --nowLeft === 0) { now++; nowLeft = xpToNext(now); }
      if (before < MAX_LEVEL && --beforeLeft === 0) { before++; beforeLeft = legacyXpToNext(before); }
    }
    if (now < before) assert.fail(`con ${xp} XP: nivel ${before} antes y ${now} ahora`);
    if (now > before) raised++;
    if (xp % 97 === 0) {
      assert.equal(levelFromXp(xp).level, now, `levelFromXp(${xp})`);
      assert.equal(legacyLevelFromXp(xp).level, before, `legacyLevelFromXp(${xp})`);
    }
  }
  assert.ok(raised > 0, 'la curva nueva sube a alguien');
  // Cuánto sube quien ya jugaba: poco al principio, más cuanto más alto estaba.
  const atLegacyLevel = (level) => { let xp = 0; for (let n = 1; n < level; n++) xp += legacyXpToNext(n); return levelFromXp(xp).level; };
  assert.deepEqual([2, 5, 10, 15, 20, 30, 50].map(atLegacyLevel), [2, 6, 11, 17, 22, 34, 61]);
});

// ───────────────────────── economía ─────────────────────────

test('economía: totales del Camino entero, del nivel 2 al 100', () => {
  const sum = (pick) => LEVELS.reduce((total, level) => total + pick(levelReward(level)), 0);
  const chests = (type) => sum((bundle) => bundle.chests.filter((id) => id === type).length);
  const powerups = (id) => sum((bundle) => bundle.powerups[id] ?? 0);
  // Lo que se reparte en total (antes: 4950 monedas, 99 gemas, 20 cofres de madera y ningún comodín).
  assert.equal(sum((bundle) => bundle.coins), 9875);
  assert.equal(sum((bundle) => bundle.gems), 199);
  assert.deepEqual({ wood: chests('wood'), silver: chests('silver'), gold: chests('gold') }, { wood: 10, silver: 9, gold: 10 });
  assert.deepEqual(Object.fromEntries(Object.keys(POWERUPS).map((id) => [id, powerups(id)])), { fifty: 16, freeze: 15, double: 16, shield: 20, skip: 11 });
  // Lo de antes, con la misma cuenta.
  const legacy = (pick) => LEVELS.reduce((total, level) => total + pick(legacyReward(level)), 0);
  assert.equal(legacy((bundle) => bundle.coins), 4950);
  assert.equal(legacy((bundle) => bundle.gems), 99);
  assert.equal(legacy((bundle) => bundle.chests.length), 20);
  // Lo que recibe de golpe, como mucho, quien ya estaba en el nivel 100: la diferencia.
  const extra = (pick) => LEVELS.reduce((total, level) => total + pick(levelCatchUp(level)), 0);
  assert.equal(extra((bundle) => bundle.coins), 4925);
  assert.equal(extra((bundle) => bundle.gems), 100);
  assert.equal(extra((bundle) => bundle.chests.length), 19);
});

test('economía: razonable frente a los precios de la tienda', () => {
  const packs = manifestPacks();
  const coinPrices = packs.filter((pack) => pack.unlock.type === 'coins').map((pack) => pack.unlock.price);
  const cheapestPlanet = Math.min(...coinPrices);
  const allPlanets = coinPrices.reduce((sum, price) => sum + price, 0);
  const coinsUpTo = (last) => LEVELS.filter((level) => level <= last).reduce((sum, level) => sum + levelReward(level).coins, 0);
  // Ningún nivel suelto paga un planeta, salvo el último; los diez primeros niveles juntos no pagan ni dos del más barato.
  for (const level of LEVELS.filter((n) => n < MAX_LEVEL)) assert.ok(levelReward(level).coins <= cheapestPlanet, `nivel ${level}: ${levelReward(level).coins} monedas`);
  assert.equal(levelReward(MAX_LEVEL).coins, 1000);
  assert.equal(coinsUpTo(10), 600);
  assert.ok(coinsUpTo(10) < 2 * cheapestPlanet);
  // Subir los 100 niveles (unas 870 partidas) da en monedas, contando los cofres, casi lo que cuestan todos los planetas de monedas juntos (17 100).
  assert.equal(allPlanets, 17100);
  assert.ok(coinsUpTo(MAX_LEVEL) <= allPlanets * 1.25);
  // De media, un nivel da de más poco más que una partida buena (~60 monedas), y cuesta entre 1 y 11 partidas.
  assert.ok((coinsUpTo(MAX_LEVEL) - 4950) / LEVELS.length <= 70);
  // Gemas: todo el Camino da de más menos de siete cofres de oro, y ningún nivel suelto paga uno.
  const goldChest = CHESTS.gold.price.gems;
  assert.ok(100 <= 7 * goldChest);
  for (const level of LEVELS) assert.ok(levelReward(level).gems < goldChest, `nivel ${level}: ${levelReward(level).gems} gemas`);
  // Comodines: nunca más de 3 de una clase en un nivel; 78 en total (la tienda los vende de 1 a 10).
  for (const level of LEVELS) for (const qty of Object.values(levelReward(level).powerups)) assert.ok(qty <= 3, `nivel ${level}`);
});

test('los premios crecen con el nivel: bolsas, gemas, comodines y cofres valen cada tramo algo más (o lo mismo), nunca menos', () => {
  const main = (level) => trackEntry(level).main;
  const tens = (digit) => Array.from({ length: 10 }, (_, k) => k * 10 + digit).filter((level) => level >= 2);
  const shopValue = (prize) => Object.entries(prize.powerups).reduce((sum, [id, n]) => sum + n * POWERUPS[id].price, 0);
  const rising = (values, strict, what) => values.forEach((value, k) => { if (k > 0) assert.ok(strict ? value > values[k - 1] : value >= values[k - 1], `${what}: ${values.join(', ')}`); });
  // las bolsas de monedas (niveles acabados en 1) y las de gemas (el 9 y los acabados en 6): ninguna repite cantidad
  assert.ok(tens(1).every((level) => main(level).type === 'coins'));
  rising(tens(1).map((level) => main(level).amount), true, 'bolsas de monedas');
  const gemLevels = [9, ...tens(6).filter((level) => level > 9)];
  assert.ok(gemLevels.every((level) => main(level).type === 'gems'));
  rising(gemLevels.map((level) => main(level).amount), true, 'gemas');
  // los comodines, a precio de tienda: los acabados en 3 y los lotes de los acabados en 9
  for (const digit of [3, 9]) {
    const levels = tens(digit).filter((level) => main(level).type === 'powerups');
    assert.equal(levels.length, 9, `niveles acabados en ${digit} con comodines`);
    rising(levels.map((level) => shopValue(main(level))), false, `comodines de los niveles acabados en ${digit}`);
  }
  // nunca una bolsa a cada lado del nivel de rango
  for (const level of tens(9)) assert.notEqual(main(level).type, 'coins', `nivel ${level}`);
  // el cofre de los acabados en 8: de plata hasta el 58 y de oro desde el 68
  assert.deepEqual(tens(8).filter((level) => level > 8).map((level) => main(level).chest), ['silver', 'silver', 'silver', 'silver', 'silver', 'gold', 'gold', 'gold', 'gold']);
});
