// Datos de la economía: tablas de botín, ruleta, definiciones de misiones y de logros.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHESTS, DAILY_LOGIN_REWARDS, LEAGUES, POWERUPS } from '../../shared/constants.js';
import { CATALOG, findItem } from '../../shared/catalog.js';
import { createRng } from '../../server/lib/rng.js';
import { GAME_EVENTS } from '../../server/services/events.js';
import { HELPS } from '../../shared/crosswords.js';
import { CHEST_LOOT, DUPLICATE_COINS, WHEEL, describeLoot, droppableItems, publicSector, rollChest, spinWheel, wheelSectors } from '../../server/data/loot.js';
import { MISSIONS, MISSIONS_BY_ID, MISSION_EVENTS, applyProgress, isEligible, missionsOf, pickMissions } from '../../server/data/missions.js';
import { ACHIEVEMENTS, ACHIEVEMENTS_BY_ID, ACHIEVEMENT_CATEGORIES, REQUIRED_ACHIEVEMENT_IDS, tierName } from '../../server/data/achievements.js';
import { loginRewardBundle } from '../../server/services/daily.js';

const ROLLS = 3000;
const rollMany = (type, owner) => Array.from({ length: ROLLS }, (_, seed) => rollChest(type, createRng(`${type}:${seed}`), owner));
const count = (rolls, type) => rolls.filter((r) => r.contents.some((c) => c.type === type)).length;
const powerupTotal = (roll) => Object.values(roll.bundle.powerups).reduce((sum, n) => sum + n, 0);
const FULL_PROFILE = { online: true, packs: 22, wrong: 50 };

// ───────────────────────── cofres ─────────────────────────

test('botín: el cofre de madera da 40-120 monedas y a veces un comodín, nada más', () => {
  const rolls = rollMany('wood');
  for (const { bundle, contents } of rolls) {
    assert.ok(bundle.coins >= 40 && bundle.coins <= 120, `monedas fuera de rango: ${bundle.coins}`);
    assert.ok(powerupTotal({ bundle }) <= 1);
    assert.equal(bundle.gems, 0);
    assert.deepEqual(bundle.items, []);
    assert.deepEqual(bundle.packs, []);
    assert.equal(contents[0].type, 'coins');
  }
  const withPowerup = count(rolls, 'powerup') / ROLLS;
  assert.ok(withPowerup > 0.25 && withPowerup < 0.35, `≈30 % con comodín, salió ${withPowerup}`);
});

test('botín: el cofre de plata da 120-300 monedas, 1-2 comodines, a veces gemas y objetos comunes o raros', () => {
  const rolls = rollMany('silver');
  for (const roll of rolls) {
    assert.ok(roll.bundle.coins >= 120 && roll.bundle.coins <= 300);
    assert.ok(powerupTotal(roll) >= 1 && powerupTotal(roll) <= 2);
    assert.ok(roll.bundle.gems === 0 || (roll.bundle.gems >= 1 && roll.bundle.gems <= 3));
    assert.deepEqual(roll.bundle.packs, []);
    for (const item of roll.bundle.items) assert.ok(['comun', 'raro'].includes(findItem(item.kind, item.id).rarity));
  }
  const items = count(rolls, 'item') / ROLLS;
  const gems = count(rolls, 'gems') / ROLLS;
  assert.ok(items > 0.11 && items < 0.19, `≈15 % con objeto, salió ${items}`);
  assert.ok(gems > 0.16 && gems < 0.24, `≈20 % con gemas, salió ${gems}`);
});

test('botín: el cofre de oro da 300-600 monedas, 2-3 comodines, 3-8 gemas, objetos y (raro) un planeta', () => {
  const locked = ['gamma', 'delta'];
  const rolls = rollMany('gold', { lockedPackIds: locked });
  const rarities = { raro: 0, epico: 0, legendario: 0 };
  for (const roll of rolls) {
    assert.ok(roll.bundle.coins >= 300 && roll.bundle.coins <= 600);
    assert.ok(powerupTotal(roll) >= 2 && powerupTotal(roll) <= 3);
    assert.ok(roll.bundle.gems >= 3 && roll.bundle.gems <= 8);
    assert.ok(roll.bundle.items.length <= 1);
    for (const item of roll.bundle.items) rarities[findItem(item.kind, item.id).rarity]++;
    for (const packId of roll.bundle.packs) assert.ok(locked.includes(packId));
  }
  assert.equal(Object.keys(rarities).length, 3, 'nunca sale un objeto común en el de oro');
  const legendary = rarities.legendario / ROLLS;
  const rareOrEpic = (rarities.raro + rarities.epico) / ROLLS;
  const packs = count(rolls, 'pack') / ROLLS;
  assert.ok(legendary > 0.055 && legendary < 0.105, `≈8 % legendario, salió ${legendary}`);
  assert.ok(rareOrEpic > 0.36 && rareOrEpic < 0.44, `≈40 % raro/épico, salió ${rareOrEpic}`);
  assert.ok(packs > 0.025 && packs < 0.055, `≈4 % planeta, salió ${packs}`);
});

test('botín: sin planetas de pago pendientes el cofre de oro nunca da planeta', () => {
  assert.equal(count(rollMany('gold', { lockedPackIds: [] }), 'pack'), 0);
});

test('botín: un cosmético repetido se convierte en monedas', () => {
  const rolls = rollMany('gold', { ownsItem: () => true });
  const withItem = rolls.filter((r) => r.contents.some((c) => c.type === 'item'));
  assert.ok(withItem.length > 100);
  for (const roll of withItem) {
    const item = roll.contents.find((c) => c.type === 'item');
    assert.equal(item.duplicate, true);
    assert.equal(item.coins, DUPLICATE_COINS[item.rarity]);
    assert.deepEqual(roll.bundle.items, []);
    assert.equal(roll.bundle.coins, roll.contents[0].amount + item.coins);
  }
});

test('botín: misma semilla, mismo resultado; cofre desconocido falla', () => {
  assert.deepEqual(rollChest('gold', createRng('x')), rollChest('gold', createRng('x')));
  assert.throws(() => rollChest('diamante', createRng(1)), TypeError);
});

test('botín: solo salen cosméticos comprables o exclusivos de cofre, y todos los exclusivos pueden salir', () => {
  const pool = droppableItems(['comun', 'raro', 'epico', 'legendario']);
  for (const entry of pool) assert.ok(['chest', 'coins', 'gems'].includes(findItem(entry.kind, entry.id).obtain.type));
  for (const [kind, entries] of Object.entries(CATALOG)) {
    for (const item of entries.filter((i) => i.obtain.type === 'chest')) {
      assert.ok(pool.some((p) => p.kind === kind && p.id === item.id), `${kind}/${item.id} no puede salir en ningún cofre`);
    }
  }
  for (const rarity of ['comun', 'raro', 'epico', 'legendario']) assert.ok(droppableItems([rarity]).length > 0, `sin objetos ${rarity}`);
  assert.deepEqual(Object.keys(CHEST_LOOT).sort(), Object.keys(CHESTS).sort());
  for (const type of Object.keys(CHESTS)) assert.ok(describeLoot(type).length >= 2);
});

// ───────────────────────── ruleta ─────────────────────────

const dayAt = (i) => new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10);

test('ruleta: cada día, 8 sectores bien formados, con monedas, comodines, ayuda de crucigramas y premio estrella', () => {
  assert.equal(WHEEL.freeSpinsPerDay, 1);
  for (let i = 0; i < 400; i++) {
    const sectors = wheelSectors(dayAt(i));
    assert.deepEqual(sectors.map((s) => s.index), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.equal(sectors.reduce((sum, s) => sum + s.weight, 0), 100);
    assert.equal(new Set(sectors.map((s) => s.label)).size, 8, 'ninguno repetido');
    const count = (kind) => sectors.filter((s) => s.kind === kind && !s.star).length;
    assert.deepEqual([count('coins'), count('powerup'), count('help'), count('gems') + count('chest')], [3, 2, 1, 1]);
    assert.deepEqual(sectors.filter((s) => s.star).map((s) => s.weight), [6]);
    for (const sector of sectors) {
      assert.ok(sector.label && sector.icon && sector.amount > 0);
      if (sector.kind === 'powerup') assert.ok(Object.hasOwn(POWERUPS, sector.powerup));
      if (sector.kind === 'chest') assert.ok(Object.hasOwn(CHESTS, sector.chest));
      if (sector.kind === 'help') assert.ok(Object.hasOwn(HELPS, sector.help));
      const shown = publicSector(sector);
      assert.deepEqual([shown.weight, shown.bundle], [undefined, undefined]);
    }
    assert.ok(wheelSectors(dayAt(i), { helps: false }).every((s) => s.kind !== 'help'), 'con los crucigramas apagados, ninguna ayuda');
  }
});

test('ruleta: los premios cambian cada día y son los mismos para todos', () => {
  const of = (sectors, kind) => sectors.filter((s) => s.kind === kind && !s.star).map((s) => s.label);
  for (let i = 0; i < 400; i++) {
    const today = wheelSectors(dayAt(i)), next = wheelSectors(dayAt(i + 1));
    assert.deepEqual(wheelSectors(dayAt(i)), today);
    assert.notEqual(today.find((s) => s.star).label, next.find((s) => s.star).label, 'otro premio estrella');
    for (const kind of ['powerup', 'help']) assert.ok(!of(today, kind).some((label) => of(next, kind).includes(label)), `otro ${kind}`);
  }
});

test('ruleta: el sector sale según su peso', () => {
  const rng = createRng('ruleta'), sectors = wheelSectors('2026-12-25');
  const hits = new Array(8).fill(0);
  const spins = 20000;
  for (let i = 0; i < spins; i++) hits[spinWheel(rng, sectors).index]++;
  for (const sector of sectors) {
    const expected = sector.weight / 100;
    assert.ok(Math.abs(hits[sector.index] / spins - expected) < 0.015, `sector ${sector.index}: ${hits[sector.index] / spins} vs ${expected}`);
  }
});

// ───────────────────────── recompensa diaria ─────────────────────────

test('recompensa diaria: cada casilla, con su premio', () => {
  assert.deepEqual(loginRewardBundle(DAILY_LOGIN_REWARDS[2]), { coins: 100, gems: 0, powerups: { fifty: 1 }, chests: [] });
  assert.deepEqual(loginRewardBundle(DAILY_LOGIN_REWARDS[6]), { coins: 300, gems: 5, powerups: {}, chests: ['gold'] });
});

// ───────────────────────── misiones ─────────────────────────

test('misiones: al menos 14 diarias y 8 semanales, bien formadas', () => {
  assert.ok(missionsOf('daily').length >= 14);
  assert.ok(missionsOf('weekly').length >= 8);
  assert.equal(MISSIONS_BY_ID.size, MISSIONS.length, 'ids repetidos');
  for (const mission of MISSIONS) {
    assert.match(mission.id, mission.period === 'daily' ? /^d-[a-z0-9-]+$/ : /^w-[a-z0-9-]+$/);
    assert.ok(['count', 'max', 'distinct', 'streak'].includes(mission.kind), mission.id);
    assert.ok(Number.isInteger(mission.target) && mission.target >= 1, mission.id);
    assert.ok(mission.name.length > 5 && mission.name.length <= 60, mission.id);
    assert.ok(mission.icon && mission.group, mission.id);
    assert.ok(Number.isInteger(mission.reward.coins) && mission.reward.coins > 0, mission.id);
    assert.ok(Number.isInteger(mission.reward.xp) && mission.reward.xp > 0, mission.id);
    if (mission.period === 'weekly') assert.ok(mission.reward.gems >= 1, `${mission.id}: las semanales dan gemas`);
    const events = Object.keys(mission.events);
    assert.ok(events.length >= 1, mission.id);
    for (const type of events) assert.ok(GAME_EVENTS.includes(type), `${mission.id}: evento desconocido ${type}`);
  }
  for (const type of MISSION_EVENTS) assert.ok(GAME_EVENTS.includes(type));
  // Variedad: bastantes temas distintos entre las diarias.
  assert.ok(new Set(missionsOf('daily').map((m) => m.group)).size >= 8);
});

test('misiones: las diarias dan un premio razonable (30-80 monedas) y las semanales bastante más', () => {
  for (const mission of missionsOf('daily')) assert.ok(mission.reward.coins >= 30 && mission.reward.coins <= 80, mission.id);
  for (const mission of missionsOf('weekly')) assert.ok(mission.reward.coins >= 150 && mission.reward.coins <= 350, mission.id);
});

test('misiones: el reparto es determinista, de 3 y de temas distintos', () => {
  for (const period of ['daily', 'weekly']) {
    const a = pickMissions(period, `missions:${period}:7:2031-03-10`, FULL_PROFILE);
    const b = pickMissions(period, `missions:${period}:7:2031-03-10`, FULL_PROFILE);
    assert.deepEqual(a.map((m) => m.id), b.map((m) => m.id));
    assert.equal(a.length, 3);
    assert.equal(new Set(a.map((m) => m.id)).size, 3);
    assert.equal(new Set(a.map((m) => m.group)).size, 3);
    for (const mission of a) assert.equal(mission.period, period);
  }
});

test('misiones: rotan con el día y cambian de un jugador a otro', () => {
  const key = (missions) => missions.map((m) => m.id).join(',');
  const byDay = new Set();
  const byUser = new Set();
  const seen = new Set();
  for (let i = 1; i <= 30; i++) {
    const day = `2031-03-${String(i).padStart(2, '0')}`;
    const picked = pickMissions('daily', `missions:daily:7:${day}`, FULL_PROFILE);
    byDay.add(key(picked));
    picked.forEach((m) => seen.add(m.id));
    byUser.add(key(pickMissions('daily', `missions:daily:${i}:2031-03-10`, FULL_PROFILE)));
  }
  assert.ok(byDay.size >= 20, `solo ${byDay.size} repartos distintos en 30 días`);
  assert.ok(byUser.size >= 20, `solo ${byUser.size} repartos distintos entre 30 jugadores`);
  assert.ok(seen.size >= 12, 'en un mes deberían tocar casi todas las diarias');
});

test('misiones: no tocan las que el jugador no puede hacer', () => {
  const limited = { online: false, packs: 2, wrong: 0 };
  assert.equal(isEligible(MISSIONS_BY_ID.get('d-online-1'), limited), false);
  assert.equal(isEligible(MISSIONS_BY_ID.get('d-planetas-3'), limited), false);
  assert.equal(isEligible(MISSIONS_BY_ID.get('d-repaso-1'), limited), false);
  assert.equal(isEligible(MISSIONS_BY_ID.get('d-aciertos-20'), limited), true);
  for (let i = 0; i < 200; i++) {
    for (const period of ['daily', 'weekly']) {
      const picked = pickMissions(period, `seed:${i}`, limited);
      assert.equal(picked.length, 3);
      for (const mission of picked) assert.ok(isEligible(mission, limited), `${mission.id} no debería tocar`);
    }
  }
  // Sin restricciones sí pueden tocar.
  const ids = new Set();
  for (let i = 0; i < 300; i++) pickMissions('daily', `seed:${i}`, FULL_PROFILE).forEach((m) => ids.add(m.id));
  for (const id of ['d-online-1', 'd-planetas-3', 'd-repaso-1']) assert.ok(ids.has(id), id);
});

test('misiones: applyProgress suma, guarda el máximo o cuenta distintos', () => {
  const state = { progress: 2, seen: [] };
  assert.deepEqual(applyProgress({ kind: 'count' }, state, true), { progress: 3, seen: [] });
  assert.deepEqual(applyProgress({ kind: 'count' }, state, 5), { progress: 7, seen: [] });
  assert.equal(applyProgress({ kind: 'count' }, state, false), null);
  assert.equal(applyProgress({ kind: 'count' }, state, -3), null);
  assert.equal(applyProgress({ kind: 'count' }, state, NaN), null);
  assert.deepEqual(applyProgress({ kind: 'max' }, state, 6), { progress: 6, seen: [] });
  assert.equal(applyProgress({ kind: 'max' }, state, 2), null);
  const distinct = applyProgress({ kind: 'distinct' }, { progress: 1, seen: ['alfa'] }, 'beta');
  assert.deepEqual(distinct, { progress: 2, seen: ['alfa', 'beta'] });
  assert.equal(applyProgress({ kind: 'distinct' }, distinct, 'alfa'), null);
  assert.deepEqual(applyProgress({ kind: 'distinct' }, distinct, ['alfa', 'gamma', 'gamma']), { progress: 3, seen: ['alfa', 'beta', 'gamma'] });
  assert.equal(applyProgress({ kind: 'distinct' }, distinct, null), null);
  // los seguidos: el mejor no baja, y un fallo vuelve a empezar la cuenta
  let run = { progress: 0, seen: [] };
  for (const value of [true, true, true, false, null, true]) run = applyProgress({ kind: 'streak' }, run, value) ?? run;
  assert.deepEqual(run, { progress: 3, seen: [], run: 1 });
});

test('misiones: los paquetes propios no cuentan como planetas distintos', () => {
  const handler = MISSIONS_BY_ID.get('d-planetas-3').events.answer;
  assert.equal(handler({ packId: 'alfa' }), 'alfa');
  assert.equal(handler({ packId: 'custom:12' }), null);
});

// ───────────────────────── logros ─────────────────────────

const INTERNAL_TRIGGERS = ['wheel', 'daily_rewards', 'missions', 'mission_sets'];

test('logros: al menos 45, con icono, nombre, categoría, niveles y premio', () => {
  assert.ok(ACHIEVEMENTS.length >= 45, `hay ${ACHIEVEMENTS.length}`);
  assert.equal(ACHIEVEMENTS_BY_ID.size, ACHIEVEMENTS.length, 'ids repetidos');
  const categories = new Set(ACHIEVEMENT_CATEGORIES.map((c) => c.id));
  for (const a of ACHIEVEMENTS) {
    assert.match(a.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(a.icon && a.name, a.id);
    assert.ok(categories.has(a.category), `${a.id}: categoría ${a.category}`);
    assert.ok([1, 3].includes(a.tiers.length), `${a.id}: 1 o 3 niveles`);
    assert.equal(typeof a.metric, 'function');
    assert.ok(a.events.length >= 1);
    for (const trigger of a.events) assert.ok(GAME_EVENTS.includes(trigger) || INTERNAL_TRIGGERS.includes(trigger), `${a.id}: ${trigger}`);
    let previous = 0;
    for (const [i, tier] of a.tiers.entries()) {
      assert.ok(Number.isInteger(tier.target) && tier.target > previous, `${a.id}: objetivos crecientes`);
      previous = tier.target;
      assert.ok(Number.isInteger(tier.reward.coins) && tier.reward.coins > 0, `${a.id}: monedas`);
      assert.ok(Number.isInteger(tier.reward.gems) && tier.reward.gems >= 0, `${a.id}: gemas`);
      const text = a.desc(tier.target);
      assert.ok(typeof text === 'string' && text.length > 8 && text.length <= 90, `${a.id}: descripción «${text}»`);
      assert.equal(tierName(a, i + 1), a.tiers.length === 1 ? 'unico' : ['bronce', 'plata', 'oro'][i]);
    }
  }
  for (const category of categories) assert.ok(ACHIEVEMENTS.some((a) => a.category === category), `categoría vacía: ${category}`);
  assert.ok(ACHIEVEMENTS.filter((a) => a.tiers.length === 3).length >= 20, 'bastantes logros con bronce/plata/oro');
});

test('logros: existen los ids obligatorios y todos los que referencian el catálogo y el manifiesto', () => {
  assert.deepEqual([...REQUIRED_ACHIEVEMENT_IDS].sort(), ['aciertos-500', 'aventura-5-jefes', 'aventura-completa', 'combo-15', 'planetas-10', 'racha-30-dias', 'rapido-50']);
  for (const id of REQUIRED_ACHIEVEMENT_IDS) assert.ok(ACHIEVEMENTS_BY_ID.has(id), id);
  for (const [kind, entries] of Object.entries(CATALOG)) {
    for (const item of entries) {
      if (item.obtain.type === 'achievement') assert.ok(ACHIEVEMENTS_BY_ID.has(item.obtain.value), `${kind}/${item.id} → ${item.obtain.value}`);
    }
  }
  const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'content', 'packs.manifest.json'), 'utf8'));
  for (const pack of manifest.packs) {
    if (pack.unlock.type === 'achievement') assert.ok(ACHIEVEMENTS_BY_ID.has(pack.unlock.value), `planeta ${pack.id} → ${pack.unlock.value}`);
  }
});

test('logros: el primer nivel de los ids con número coincide con su nombre', () => {
  const expected = { 'aciertos-500': 500, 'rapido-50': 50, 'combo-15': 15, 'aventura-5-jefes': 5, 'planetas-10': 10, 'racha-30-dias': 30, 'aventura-completa': 1 };
  for (const [id, target] of Object.entries(expected)) assert.equal(ACHIEVEMENTS_BY_ID.get(id).tiers[0].target, target, id);
});

test('logros: hay uno por cada liga por encima de bronce', () => {
  for (const league of LEAGUES.filter((l) => l.min > 0)) {
    const achievement = ACHIEVEMENTS_BY_ID.get(`liga-${league.id}`);
    assert.ok(achievement, league.id);
    assert.equal(achievement.tiers[0].target, league.min);
  }
});
