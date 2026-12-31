// GENERADOR DE NIVELES (4.0). Dueño: agente `tower-survival`.
// Construye un nivel completo y ESTABLE (piezas de prefabs.js, ya probadas) a partir de una semilla: lo usan la Torre
// del Caos, la Supervivencia y tools/check-levels.mjs (muestra de 40). Mismo esquema que un nivel de campaña, así que
// GameScene lo juega tal cual. Sin dependencias de Phaser.
//
//   generateLevel({ seed, difficulty = 1, id, name, bg, ground, world = 11, pool = ['basic', 'bucket', 'helmet'],
//                   elite: tipo | null, eliteVariant, boss: {id, variant} | null, birds: [ids] | null,
//                   hidden = 0.15, tables,
//                   // ---- ampliación del agente tower-survival (todo opcional) ----
//                   archetype: id (fuerza la estructura), avoid: id | [ids] (estructuras que NO deben salir),
//                   count: nº de enemigos (por defecto según la dificultad), extraEnemies: n,
//                   minBirds, maxBirds, birdsDelta: n (pájaros de más o de menos), noMechanics: true (solo
//                   estructuras sin mecánicas: se pueden montar a mitad de partida), frontYard: false (no usar la
//                   explanada delantera), reinforced: factor de daño de los bloques (0,7 = estructuras reforzadas),
//                   regen: n (enemigos con «rebrote»), obstacles: n (0-2 obstáculos móviles), gravity: {y},
//                   extra: [entradas de enemigo ya hechas], airMax: n (voladores como mucho; 0-3) }) → nivel
//   El nivel devuelto lleva además `archetype` (id de la estructura) y `gen: {archetype, count, threat}`.
//
//   ARCHETYPES → [{id, name, mech}] las diez estructuras: torres, fortaleza, bunker, plataformas, pasarela, piramide,
//                torrealta, colgante, cabanas, demolicion.
//   Dificultad: 1 → 2-3 enemigos y estructuras bajas de madera/cristal; cada punto añade pisos, piedra y enemigos
//   (máx. 7). El nº de pájaros sale de la «amenaza» real (0,7 + vida/60 por enemigo, +0,4 los duros), más 2 de margen.
import { GROUND_Y } from '../../config/constants.js';
import { makeRng } from '../../systems/util.js';
import { foe } from './helpers.js';
import { fin, compose } from './world7.js';
import { tower, fortress, bunker, platforms, pyramidFort, wall, hut, tallTower, hangingPlatform, wreckingBall, movingObstacle } from './prefabs.js';
import { getLairLevel } from './lairs.js';
import { ENEMIES } from '../enemies.js';
import { eliteSetup } from '../enemies/v4elites.js';

const G = GROUND_Y;
const T = 22;
const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const FLOCK = ['red', 'yellow', 'black', 'red', 'blue', 'black', 'yellow', 'red', 'black'];
/** Enemigos que necesitan suelo abierto (ni dentro de un marco ni sobre un tejado) */
const GROUND_ONLY = new Set(['worm', 'giant', 'giantalien', 'colossusbot', 'ogre', 'mole', 'elite_bomb']);
/** Tipos que el generador no sabe colocar (necesitan un montaje a medida): se filtran del pool */
const UNSUPPORTED = new Set(['boss', 'golden', 'ogre', 'chestguard', 'runelock', 'ambusher', 'thiefbat', 'thief', 'spiderbot', 'sneaky', 'builder', 'camouflaged', 'chameleon', 'shieldguard', 'dimmage', 'mole']);

/** Enemigos que alargan la partida (curan, armadura, mucha vida): como mucho UNO de cada por nivel y cuentan más */
const TOUGH = new Set(['medic', 'armordragon', 'abyssgolem', 'lavaguard', 'colossusbot', 'dimdestroyer', 'cosmicguard', 'deepguard', 'darkknight', 'ironknight', 'crystalgolem', 'giant', 'giantalien', 'shiftspecter', 'fireknight', 'armoredrobot', 'squire']);

const isAir = (t) => !!(ENEMIES[t] && ENEMIES[t].ignoreGravity);
const radius = (t) => (ENEMIES[t] ? ENEMIES[t].radius : 30);

/** Hueco de enemigo: kind 'in' (dentro de un marco), 'top' (sobre una viga) o 'ground' (suelo abierto) */
const slot = (x, base, kind = 'in', room = 40) => ({ x, base, kind, room });
const towerSlots = (x, floors, { h = 100, room = 40 } = {}) => {
  const out = [];
  for (let i = 0; i < floors; i++) out.push(slot(x, G - i * (h + T), 'in', room));
  out.push(slot(x, G - floors * (h + T), 'top', 40));
  return out;
};

function matsFor(rng, d, n, allowed) {
  const soft = ['wood', 'glass', 'wood', 'ice'];
  const hard = ['stone', 'wood', 'ice', 'stone', 'glass'];
  const list = (d >= 5 ? hard : d >= 3 ? [...soft, 'stone'] : soft).filter((m) => !allowed || allowed.includes(m));
  const from = list.length ? list : ['wood'];
  return Array.from({ length: n }, () => rng.pick(from));
}

/**
 * ESTRUCTURAS. Cada una ocupa x ∈ [1380, 2240] (la explanada 1110-1350 queda libre para el élite o para enemigos
 * sueltos) y devuelve { pieces, slots, air: [{x, y}] (sitios libres para voladores) }.
 */
const BUILDERS = {
  torres(rng, d) {
    const xs = d >= 4 ? [1460, 1760, 2060] : rng() < 0.5 ? [1560, 1960] : [1460, 1860];
    const pieces = [];
    const slots = [];
    xs.forEach((x, i) => {
      const floors = Math.max(1, Math.min(3, 1 + Math.floor((d + i) / 3) + (rng() < 0.3 ? 1 : 0)));
      const m = matsFor(rng, d, floors);
      pieces.push(tower(m[0], x, floors, { mats: m }));
      slots.push(...towerSlots(x, floors));
    });
    const gx = xs.length === 3 ? [1610, 1910, 2190] : [(xs[0] + xs[1]) / 2, xs[1] + 190];
    gx.forEach((x) => slots.push(slot(x, G, 'ground', 52)));
    return { pieces, slots, air: [{ x: 1610, y: 380 }, { x: 1910, y: 330 }, { x: 2180, y: 470 }] };
  },
  fortaleza(rng, d) {
    const floors = d >= 3 ? 2 : 1;
    const m = matsFor(rng, d, 2);
    const pieces = [fortress(m[0], 1720, { cols: 3, floors, cell: 120, mats: m })];
    const slots = [];
    for (let f = 0; f < floors; f++) {
      const n = 3 - f;
      for (let i = 0; i < n; i++) slots.push(slot(1720 - (n * 120) / 2 + (i + 0.5) * 120, G - f * 122, 'in', 42));
    }
    slots.push(slot(1720, G - floors * 122, 'top', 40));
    pieces.push(wall(rng.pick(['wood', 'ice', 'stone']), 1440, 1, d >= 4 ? 3 : 2));
    if (d >= 3) {
      const tf = d >= 6 ? 2 : 1;
      const tm = matsFor(rng, d, tf);
      pieces.push(tower(tm[0], 2090, tf, { mats: tm }));
      slots.push(...towerSlots(2090, tf));
    } else slots.push(slot(2080, G, 'ground', 52));
    slots.push(slot(1962, G, 'ground', 34), slot(2200, G, 'ground', 40));
    return { pieces, slots, air: [{ x: 1500, y: 420 }, { x: 1930, y: 380 }, { x: 2200, y: 360 }] };
  },
  bunker(rng, d) {
    const pieces = [bunker(1560, { width: 220, roofM: d >= 7 ? 'stone' : rng.pick(['wood', 'glass', 'wood']) })];
    const slots = [slot(1505, G, 'in', 34), slot(1615, G, 'in', 34), slot(1560, G - 110 - T, 'top', 44)];
    const floors = d >= 4 ? 2 : 1;
    const m = matsFor(rng, d, floors);
    pieces.push(tower(m[0], 1930, floors, { mats: m }));
    slots.push(...towerSlots(1930, floors), slot(2110, G, 'ground', 52), slot(2205, G, 'ground', 40));
    return { pieces, slots, air: [{ x: 1760, y: 420 }, { x: 2110, y: 400 }, { x: 1440, y: 440 }] };
  },
  plataformas(rng, d) {
    const hi = rng() < 0.5;
    const list = [
      [1480, hi ? 560 : 600, 170],
      [1780, hi ? 440 : 480, 190],
      [2080, hi ? 580 : 540, 170],
    ];
    const pieces = [platforms(list, { m: 'stone' })];
    const slots = list.map(([x, y]) => slot(x, y - T / 2, 'top', 46));
    pieces.push(wall(rng.pick(['wood', 'glass', 'ice']), 1630, 1, 2), wall(rng.pick(['wood', 'stone']), 1930, 1, d >= 4 ? 3 : 2));
    slots.push(slot(1480, G, 'ground', 50), slot(1780, G, 'ground', 50), slot(2080, G, 'ground', 50), slot(2200, G, 'ground', 36));
    return { pieces, slots, air: [{ x: 1630, y: 330 }, { x: 1930, y: 300 }, { x: 2190, y: 380 }] };
  },
  pasarela(rng, d) {
    const m = matsFor(rng, d, 1);
    const pieces = [fortress(m[0], 1790, { cols: 3, floors: 1, cell: 190, h: 110 })];
    const top = G - 110 - T;
    const slots = [1600, 1790, 1980].map((x) => slot(x, G, 'in', 50));
    [1600, 1790, 1980].forEach((x) => slots.push(slot(x, top, 'top', 44)));
    if (d >= 4) {
      const hm = rng.pick(['wood', 'glass', 'ice']);
      pieces.push(hut(hm, 1790, { base: top, span: 140, h: 90 }));
      slots.splice(4, 1, slot(1790, top, 'in', 40));
    }
    slots.push(slot(1420, G, 'ground', 40), slot(2170, G, 'ground', 52));
    return { pieces, slots, air: [{ x: 1500, y: 400 }, { x: 2100, y: 400 }, { x: 1790, y: 300 }] };
  },
  piramide(rng, d) {
    const rows = d >= 4 ? 4 : 3;
    const m = matsFor(rng, d, 3);
    const pieces = [pyramidFort(m[0], 1480, { rows }), hut(m[1], 1790), pyramidFort(m[2], 2070, { rows: 2 })];
    const slots = [slot(1480, G - rows * 44, 'top', 40), slot(1790, G, 'in', 42), slot(2070, G - 88, 'top', 40), slot(1640, G, 'ground', 46), slot(1940, G, 'ground', 46), slot(2190, G, 'ground', 46)];
    return { pieces, slots, air: [{ x: 1640, y: 420 }, { x: 1940, y: 400 }, { x: 2190, y: 420 }] };
  },
  torrealta(rng, d) {
    const floors = d >= 5 ? 4 : 3;
    const pieces = [tallTower(rng.pick(['wood', 'ice', 'glass']), 1800, floors, { stoneFloors: d >= 4 ? 2 : 1 })];
    const slots = towerSlots(1800, floors, { h: 92, room: 36 });
    slots[slots.length - 1].room = 36;
    pieces.push(wall(rng.pick(['wood', 'stone']), 1480, 2, 2));
    slots.push(slot(1480, G - 88, 'top', 40), slot(1630, G, 'ground', 50), slot(2010, G, 'ground', 52), slot(2160, G, 'ground', 52));
    return { pieces, slots, air: [{ x: 1600, y: 380 }, { x: 2030, y: 380 }, { x: 2190, y: 520 }] };
  },
  colgante(rng, d) {
    const pieces = [hangingPlatform(1620, 480, 260, { m: d >= 4 ? 'stone' : 'wood' })];
    const top = 480 - T / 2;
    const slots = [slot(1565, top, 'top', 40), slot(1675, top, 'top', 40)];
    const floors = d >= 4 ? 2 : 1;
    const m = matsFor(rng, d, floors);
    pieces.push(tower(m[0], 2030, floors, { mats: m }));
    slots.push(...towerSlots(2030, floors), slot(1470, G, 'ground', 46), slot(1620, G, 'ground', 52), slot(1800, G, 'ground', 50), slot(2190, G, 'ground', 46));
    return { pieces, slots, air: [{ x: 1850, y: 400 }, { x: 2200, y: 400 }, { x: 1420, y: 420 }] };
  },
  cabanas(rng, d) {
    const m = matsFor(rng, d, 3);
    const xs = [1470, 1770, 2070];
    const pieces = xs.map((x, i) => hut(m[i], x, { span: 150 }));
    const slots = xs.map((x) => slot(x, G, 'in', 42));
    slots.push(slot(1620, G, 'ground', 50), slot(1920, G, 'ground', 50), slot(2200, G, 'ground', 40));
    return { pieces, slots, air: [{ x: 1620, y: 420 }, { x: 1920, y: 400 }, { x: 1770, y: 320 }] };
  },
  demolicion(rng, d) {
    const m = matsFor(rng, d, 2);
    const pieces = [fortress(m[0], 1640, { cols: 2, floors: 1, cell: 130 }), wreckingBall(1640, 430, { s: 70 })];
    const slots = [slot(1575, G, 'in', 44), slot(1705, G, 'in', 44)];
    const floors = d >= 4 ? 2 : 1;
    pieces.push(tower(m[1], 1990, floors, { mats: matsFor(rng, d, floors) }));
    slots.push(...towerSlots(1990, floors), slot(1440, G, 'ground', 46), slot(1850, G, 'ground', 46), slot(2170, G, 'ground', 52));
    return { pieces, slots, air: [{ x: 1840, y: 400 }, { x: 2180, y: 420 }, { x: 1440, y: 440 }] };
  },
};

export const ARCHETYPES = [
  { id: 'torres', name: 'Las torres gemelas' },
  { id: 'fortaleza', name: 'La fortaleza' },
  { id: 'bunker', name: 'El búnker' },
  { id: 'plataformas', name: 'Las plataformas' },
  { id: 'pasarela', name: 'La pasarela' },
  { id: 'piramide', name: 'Las pirámides' },
  { id: 'torrealta', name: 'La torre alta' },
  { id: 'colgante', name: 'El balcón colgante', mech: true },
  { id: 'cabanas', name: 'El poblado' },
  { id: 'demolicion', name: 'La bola de demolición', mech: true },
];
export const ARCHETYPE_IDS = ARCHETYPES.map((a) => a.id);
export const archetypeName = (id) => (ARCHETYPES.find((a) => a.id === id) || { name: 'Estructura' }).name;

/** Estructura que saldría con esas opciones (misma elección que generateLevel) */
export function pickArchetype(rng, o = {}) {
  if (o.archetype && BUILDERS[o.archetype]) return o.archetype;
  const avoid = new Set(Array.isArray(o.avoid) ? o.avoid : o.avoid ? [o.avoid] : []);
  let list = ARCHETYPES.filter((a) => !avoid.has(a.id) && !(o.noMechanics && a.mech));
  if (!list.length) list = ARCHETYPES.filter((a) => !(o.noMechanics && a.mech));
  return rng.pick(list).id;
}

/** Entrada de nivel de un enemigo en un hueco (con el montaje especial de los tipos que lo necesitan) */
function place(type, s, ctx) {
  if (type === 'worm') {
    const other = ctx.freeGround.find((g) => Math.abs(g.x - s.x) > 120);
    return { ...foe('worm', s.x, G), behavior: { id: 'w9Worm', holes: other ? [s.x, other.x] : [s.x] } };
  }
  if (type === 'clone') {
    const other = ctx.freeGround.find((g) => Math.abs(g.x - s.x) > 120);
    return foe('clone', s.x, s.base, other ? { behavior: { id: 'w11Clone', spots: [[other.x, G]] } } : null);
  }
  if (type === 'portalguard') return foe('portalguard', s.x, s.base, { behavior: { id: 'w11PortalGuard', exit: { x: 1240, y: 300 } } });
  return foe(type, s.x, s.base);
}

/** Volador en un sitio libre del aire */
function placeAir(type, p, ctx) {
  if (type === 'gravgremlin') {
    // vive en el techo: se le pone un trozo de techo (plataforma estática) justo encima
    ctx.blocks.push({ m: 'stone', x: p.x, y: p.y - 60, w: 130, h: T, static: true, invulnerable: true });
    return { type, x: p.x, y: p.y - 60 + T / 2 + 31 };
  }
  if (type === 'galhunter') return { type, x: p.x, y: p.y, behavior: { id: 'w12Hunter', spots: [[p.x, Math.min(620, p.y + 150)]] } };
  return { type, x: p.x, y: p.y };
}

export function generateLevel(o = {}) {
  const rng = makeRng(o.seed || 1);
  const d = Math.max(1, Math.min(12, Math.round(o.difficulty || 1)));
  const base = { id: o.id || 'GEN', name: o.name || 'Nivel generado', world: o.world || 11, kind: 'normal', bg: o.bg || 'bg_tower_a', ground: o.ground || 'ground_world11', scenery: { clouds: false }, tables: o.tables || ALL, math: { hidden: o.hidden ?? 0.15 } };
  // piso de jefe: su guarida con otro nombre
  if (o.boss && o.boss.id) {
    const lair = getLairLevel(o.boss.id, { variant: o.boss.variant || null });
    if (lair) return { ...lair, ...base, scenery: lair.scenery, kind: 'boss', bg: o.bg || lair.bg, objective: lair.objective, starThresholds: lair.starThresholds, birds: lair.birds, archetype: 'jefe' };
  }
  let pool = (o.pool && o.pool.length ? o.pool : ['basic', 'bucket', 'helmet']).filter((t) => ENEMIES[t] && !UNSUPPORTED.has(t));
  if (!pool.length) pool = ['basic', 'bucket', 'helmet'];
  const arch = pickArchetype(rng, o);
  const built = BUILDERS[arch](rng, d);
  const blocks = [];
  const enemies = [];
  const mechanics = [];

  // explanada delantera: élite, o dos huecos de suelo abierto
  const slots = built.slots.slice();
  const air = built.air.slice();
  const eliteId = o.elite && ENEMIES[o.elite] ? o.elite : null;
  let threat = 0;
  if (eliteId) {
    const setup = eliteSetup(eliteId, 1230, G, { height: 330, extra: o.eliteVariant ? { variant: o.eliteVariant } : null });
    blocks.push(...setup.blocks);
    enemies.push(...setup.enemies);
    threat += 2.2;
  } else if (o.frontYard !== false) {
    slots.push(slot(1180, G, 'ground', 52), slot(1300, G, 'ground', 46));
  }

  // reparto de enemigos
  const want = Math.max(1, Math.min(8, Math.round(o.count ?? 2 + d * 0.45) + (o.extraEnemies || 0)));
  const order = slots.map((s) => ({ s, k: rng() + (s.kind === 'in' ? -0.25 : 0) })).sort((a, b) => a.k - b.k).map((e) => e.s);
  const ctx = { blocks, freeGround: order.filter((s) => s.kind === 'ground') };
  const used = new Set();
  const airMax = Math.min(air.length, o.airMax ?? 1 + (d >= 5 ? 1 : 0));
  let airN = 0;
  const counts = {};
  const regenLeft = { n: Math.max(0, Math.round(o.regen || 0)) };
  for (let i = 0; i < want; i++) {
    let type = null;
    let entry = null;
    for (let tries = 0; tries < 8 && !entry; tries++) {
      type = rng.pick(pool);
      if ((counts[type] || 0) >= (TOUGH.has(type) ? 1 : 2) && pool.length > 2) continue; // variedad: como mucho dos iguales (uno si es de los duros)
      if (isAir(type)) {
        if (airN >= airMax) continue;
        entry = placeAir(type, air[airN++], ctx);
        break;
      }
      const r = radius(type);
      const s = order.find((c) => !used.has(c) && c.room >= r && (!GROUND_ONLY.has(type) || c.kind === 'ground'));
      if (!s) continue;
      used.add(s);
      ctx.freeGround = ctx.freeGround.filter((g) => g !== s);
      entry = place(type, s, ctx);
      // el segundo sitio de un gusano o de un clon también queda ocupado
      const b = entry.behavior;
      const taken = b && (b.holes ? b.holes[1] : b.spots ? b.spots[0][0] : null);
      if (taken != null) {
        const g = ctx.freeGround.find((c) => c.x === taken);
        if (g) {
          used.add(g);
          ctx.freeGround = ctx.freeGround.filter((c) => c !== g);
        }
      }
    }
    if (!entry) {
      // último recurso: un gremlin corriente en cualquier hueco libre
      const s = order.find((c) => !used.has(c));
      if (!s) break;
      used.add(s);
      type = 'basic';
      entry = foe('basic', s.x, s.base);
    }
    if (regenLeft.n > 0 && !isAir(type) && !entry.behavior) {
      entry.mods = [{ id: 'regen', heal: 0.2 }];
      regenLeft.n--;
      threat += 0.4;
    }
    counts[type] = (counts[type] || 0) + 1;
    threat += 0.7 + (ENEMIES[type].hp || 20) / 60 + (TOUGH.has(type) ? 0.4 : 0);
    enemies.push(entry);
  }
  if (Array.isArray(o.extra)) enemies.push(...o.extra);

  // obstáculos móviles (indestructibles, avisados por el modificador del piso)
  const nObs = Math.max(0, Math.min(2, Math.round(o.obstacles || 0)));
  if (nObs >= 1) blocks.push(...movingObstacle(1362, 560, { w: 40, h: 150, dy: -250, period: 4400 }).blocks);
  if (nObs >= 2) blocks.push(...movingObstacle(1560, 185, { w: 150, h: 30, dx: 360, dy: 0, period: 5200 }).blocks);

  const reinforced = Number(o.reinforced) > 0 && Number(o.reinforced) < 1 ? Number(o.reinforced) : 0;
  const nBirds = Math.max(o.minBirds ?? 4, Math.min(o.maxBirds ?? 9, Math.ceil(threat * (reinforced ? 1.1 : 1)) + 2 + (o.birdsDelta || 0)));
  const flock = o.birds && o.birds.length ? o.birds : FLOCK;
  const level = fin(
    compose(
      {
        ...base,
        archetype: arch,
        birds: Array.from({ length: nBirds }, (_, i) => flock[i % flock.length]),
        objective: { type: 'enemies', text: o.objective || '¡Derriba a todos los gremlins!' },
        blocks,
        enemies,
        mechanics,
      },
      ...built.pieces,
    ),
  );
  if (reinforced) for (const b of level.blocks) if (!b.static && !b.invulnerable) b.dmgMult = reinforced;
  if (o.gravity && Number.isFinite(Number(o.gravity.y))) level.gravity = { y: Number(o.gravity.y) };
  level.gen = { archetype: arch, count: level.enemies.length, threat: Math.round(threat * 10) / 10, difficulty: d };
  return level;
}

export default generateLevel;
