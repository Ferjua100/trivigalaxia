// TriviGalaxia — Camino de niveles: los rangos y el premio de cada nivel (docs/NIVELES.md).
// CONTRATO compartido, como constants.js y catalog.js: el servidor PAGA con esta tabla y el cliente la DIBUJA.
// No hay otra lista de premios por nivel en ningún sitio. Se sirve en /shared/levels.js. ESM puro.
//
//   RANKS, rankFor(level), rankById(id), rankUpAt(level), nextRankUp(level)
//   LEVEL_TRACK, trackEntry(level), levelPrizes(level, { packs }), nextPrize(level, { packs })
//   levelReward(level, { packs })    lote que paga el servidor al llegar a ese nivel
//   legacyReward(level, { packs })   lo que pagaba el juego antes del Camino (alias: LEGACY_REWARD)
//   levelCatchUp(level)              la diferencia, para quien ya tenía ese nivel
//   legacyXpToNext(level), legacyLevelFromXp(xp)   la curva de antes (la de ahora está en constants.js)
//
// `packs` (opcional) es la lista de planetas tal como la tienen el servidor (control.activePacks()) o el cliente
// (GET /api/packs): objetos con `id`, `name` y `unlock`. El planeta de cada nivel sale de ahí (del manifiesto), no de
// esta tabla: hoy solo hay uno, el del nivel 8.
import { CHESTS, ECONOMY, MAX_LEVEL, POWERUPS } from './constants.js';
import { findItem } from './catalog.js';

// ---------- Rangos ----------
// Diez rangos de diez niveles (el primero va del 1 al 9 y el último del 90 al 100). Se sube de rango en los niveles
// 10, 20… 90. colors = [principal, sombra, brillo]; emblem = el motivo de la insignia (public/js/art/ranks.js).
export const RANKS = Object.freeze([
  { id: 'cadete',     name: 'Cadete',     from: 1,  to: 9,   colors: ['#3DD6C6', '#12827B', '#DFFFFB'], emblem: 'estrella' },
  { id: 'explorador', name: 'Explorador', from: 10, to: 19,  colors: ['#5FD68B', '#1F8A57', '#D8FFE8'], emblem: 'brujula' },
  { id: 'piloto',     name: 'Piloto',     from: 20, to: 29,  colors: ['#4CC9F0', '#1D6FD1', '#DDF6FF'], emblem: 'alas' },
  { id: 'navegante',  name: 'Navegante',  from: 30, to: 39,  colors: ['#7C8CFF', '#3B3FBF', '#E3E6FF'], emblem: 'timon' },
  { id: 'capitan',    name: 'Capitán',    from: 40, to: 49,  colors: ['#B388FF', '#6A3FD1', '#F0E6FF'], emblem: 'ancla' },
  { id: 'comandante', name: 'Comandante', from: 50, to: 59,  colors: ['#FF7EB6', '#C2307A', '#FFE3F0'], emblem: 'galones' },
  { id: 'almirante',  name: 'Almirante',  from: 60, to: 69,  colors: ['#FF8A5B', '#C4421A', '#FFE9DD'], emblem: 'laurel' },
  { id: 'guardian',   name: 'Guardián',   from: 70, to: 79,  colors: ['#FFC43D', '#B87A00', '#FFF4CC'], emblem: 'escudo' },
  { id: 'supernova',  name: 'Supernova',  from: 80, to: 89,  colors: ['#F5FBFF', '#3EC6E0', '#FF5FA2'], emblem: 'supernova' },
  { id: 'leyenda',    name: 'Leyenda',    from: 90, to: MAX_LEVEL, colors: ['#FFD700', '#B8860B', '#FFFFFF'], emblem: 'corona' },
].map((rank, i) => Object.freeze({ index: i + 1, ...rank, colors: Object.freeze(rank.colors) })));

/** Rango de un nivel (1-100; fuera de ahí se ajusta). null si no hay nivel (invitados: `level` null). */
export function rankFor(level) {
  if (!Number.isFinite(level)) return null;
  const n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return RANKS.find((rank) => n >= rank.from && n <= rank.to) ?? RANKS[0];
}
/** Rango por su id ('cadete'…), o null. */
export const rankById = (id) => RANKS.find((rank) => rank.id === id) ?? null;
/** El rango que se ESTRENA justo al llegar a ese nivel (10, 20… 90), o null. */
export const rankUpAt = (level) => RANKS.find((rank) => rank.from === level && level > 1) ?? null;
/** El siguiente cambio de rango desde ese nivel: { level, rank }, o null si ya es Leyenda. */
export function nextRankUp(level) {
  const rank = RANKS.find((r) => r.from > level);
  return rank ? { level: rank.from, rank } : null;
}

// ---------- Clases de premio ----------
// Un premio (principal o de acompañamiento) es { type, text, ... }:
//   'avatar' | 'frame' | 'theme' | 'title'  → kind (igual que type), id, name, rarity   (cosmético del catálogo)
//   'coins' | 'gems'                        → amount
//   'powerups'                              → powerups: { id: n }, count (total)
//   'chest'                                 → chest: 'wood' | 'silver' | 'gold'
//   'planet'                                → packId, name y pack si se conocen (levelPrizes con `packs`)
// `text` es la frase corta para niños («Avatar Toby», «Bolsa de 200 monedas», «2 comodines Escudo»).
export const PRIZE_TYPES = Object.freeze({
  avatar: 'Avatar', frame: 'Marco', theme: 'Tema', title: 'Título', powerups: 'Comodines', chest: 'Cofre', coins: 'Monedas', gems: 'Gemas', planet: 'Planeta',
});
const COSMETIC_TYPES = Object.freeze(['avatar', 'frame', 'theme', 'title']);
/** ¿Es un cosmético del catálogo (avatar, marco, tema o título)? */
export const isCosmeticPrize = (prize) => COSMETIC_TYPES.includes(prize?.type);

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const cosmetic = (kind, id) => {
  const item = findItem(kind, id);
  if (!item) throw new Error(`shared/levels.js: ${kind}/${id} no está en el catálogo`);
  const text = kind === 'title' ? `Título «${item.name}»` : `${PRIZE_TYPES[kind]} ${item.name}`;
  return { type: kind, kind, id, name: item.name, rarity: item.rarity, text };
};
const avatar = (id) => cosmetic('avatar', id);
const frame = (id) => cosmetic('frame', id);
const theme = (id) => cosmetic('theme', id);
const title = (id) => cosmetic('title', id);
const coins = (amount) => ({ type: 'coins', amount, text: `Bolsa de ${amount} monedas` });
const gems = (amount) => ({ type: 'gems', amount, text: plural(amount, 'gema', 'gemas') });
const chest = (id) => ({ type: 'chest', chest: id, text: CHESTS[id].name });
function powerups(lot) {
  const ids = Object.keys(lot);
  const count = ids.reduce((sum, id) => sum + lot[id], 0);
  const text = ids.length === 1 ? `${plural(count, 'comodín', 'comodines')} ${POWERUPS[ids[0]].name}` : `Lote de ${count} comodines`;
  return { type: 'powerups', powerups: { ...lot }, count, text };
}
const PLANET = { type: 'planet', text: 'Planeta nuevo' };

// ---------- La tabla ----------
// Cada fila: [nivel, premio principal, acompañamiento]. Lo que no se diga en el acompañamiento es lo de siempre:
// ECONOMY.levelUpCoins monedas y ECONOMY.levelUpGems gema. Reglas (las comprueba tests/unit/niveles-tabla.test.js):
//   - dos niveles seguidos no repiten clase de premio principal;
//   - los niveles 10, 20… 100 dan el avatar de su rango y un cofre bueno (plata hasta el 40, oro desde el 50);
//   - los premios crecen con el nivel y no se repiten al pie de la letra de un tramo a otro: las bolsas de monedas, las de
//     gemas y los lotes de comodines valen siempre algo más que los del tramo anterior, y el cofre del 8 es de plata
//     hasta el 58 y de oro desde el 68;
//   - los acabados en 5 dan un avatar y el cofre de madera de siempre;
//   - cada cosmético de aquí tiene en el catálogo `obtain: level(n)` con este mismo nivel, y al revés;
//   - todo lo que el juego daba antes en un nivel (legacyReward) se sigue dando en ese nivel.
// Ritmo de cada tramo: monedas · marco o tema · comodines · título · AVATAR · gemas · tema o marco · cofre ·
// lote de comodines · AVATAR DE RANGO.
const WOOD = { chests: ['wood'] };
const rankUp = (chestId, coinAmount, gemAmount, items) => ({ chests: [chestId], coins: coinAmount, gems: gemAmount, ...(items ? { items } : {}) });
const ROWS = [
  // Cadete (1-9): todo cae en las primeras sesiones.
  [2, frame('fugaz')],
  [3, title('curioso')],
  [4, powerups({ double: 1, skip: 1 })],
  [5, avatar('dino'), WOOD],
  [6, title('cadete')],
  [7, frame('estrellas')],
  [8, PLANET, { coins: 150 }],                                  // el planeta lo pone el manifiesto (hoy, Planeta Abisal)
  [9, gems(3)],
  // Explorador (10-19)
  [10, avatar('astro'), rankUp('silver', 100, 2)],
  [11, coins(150)],
  [12, theme('selva'), { items: [title('piloto')] }],
  [13, powerups({ fifty: 2 })],
  [14, title('trotaplanetas')],
  [15, avatar('toby'), WOOD],
  [16, gems(4)],
  [17, frame('huellas')],
  [18, chest('silver')],
  [19, powerups({ freeze: 1, double: 1, skip: 1 })],
  // Piloto (20-29)
  [20, avatar('mago'), rankUp('silver', 100, 2, [title('capitan')])],
  [21, coins(200)],
  [22, frame('engranajes')],
  [23, powerups({ freeze: 3 })],
  [24, title('saltalunas')],
  [25, avatar('capi'), WOOD],
  [26, gems(5)],
  [27, theme('marte')],
  [28, chest('silver')],
  [29, powerups({ fifty: 1, shield: 1, skip: 1 })],
  // Navegante (30-39)
  [30, avatar('polar'), rankUp('silver', 150, 3)],
  [31, coins(250)],
  [32, theme('medianoche')],
  [33, powerups({ shield: 2 })],
  [34, title('estrellafugaz')],
  [35, avatar('lolo'), { ...WOOD, items: [title('comandante')] }],
  [36, gems(6)],
  [37, frame('esmeralda')],
  [38, chest('silver')],
  [39, powerups({ fifty: 2, shield: 1, skip: 1 })],
  // Capitán (40-49)
  [40, avatar('vega'), rankUp('silver', 150, 3)],
  [41, coins(300)],
  [42, frame('pixel')],
  [43, powerups({ double: 3 })],
  [44, title('turboneuronas')],
  [45, avatar('tibu'), WOOD],
  [46, gems(7)],
  [47, theme('menta')],
  [48, chest('silver')],
  [49, powerups({ freeze: 1, double: 1, shield: 1, skip: 1 })],
  // Comandante (50-59)
  [50, avatar('koko'), rankUp('gold', 200, 5, [title('leyenda')])],
  [51, coins(350)],
  [52, theme('nebulosa')],
  [53, powerups({ shield: 3 })],
  [54, title('enciclopedia')],
  [55, avatar('croac'), WOOD],
  [56, gems(8)],
  [57, frame('primavera')],
  [58, chest('silver')],
  [59, powerups({ fifty: 1, freeze: 2, double: 1, shield: 1 })],
  // Almirante (60-69)
  [60, avatar('tinta'), rankUp('gold', 200, 5)],
  [61, coins(400)],
  [62, frame('planetario')],
  [63, powerups({ fifty: 3, shield: 1 })],
  [64, title('lumbrera')],
  [65, avatar('turbo'), WOOD],
  [66, gems(9)],
  [67, theme('tormenta')],
  [68, chest('gold')],
  [69, powerups({ fifty: 2, freeze: 1, double: 1, shield: 1 })],
  // Guardián (70-79)
  [70, avatar('lunar'), rankUp('gold', 250, 5)],
  [71, coins(450)],
  [72, theme('arrecife')],
  [73, powerups({ freeze: 3, shield: 1, skip: 1 })],
  [74, title('crack')],
  [75, avatar('narvi'), WOOD],
  [76, gems(10)],
  [77, frame('boreal')],
  [78, chest('gold')],
  [79, powerups({ fifty: 2, freeze: 1, double: 1, shield: 1, skip: 1 })],
  // Supernova (80-89)
  [80, avatar('nova'), rankUp('gold', 250, 5)],
  [81, coins(475)],
  [82, frame('fuegoazul')],
  [83, powerups({ shield: 3, skip: 1 })],
  [84, title('supermente')],
  [85, avatar('nebula'), WOOD],
  [86, gems(11)],
  [87, theme('tesoro')],
  [88, chest('gold')],
  [89, powerups({ fifty: 1, freeze: 1, double: 2, shield: 1, skip: 1 })],
  // Leyenda (90-100)
  [90, avatar('dorado'), rankUp('gold', 300, 5)],
  [91, coins(500)],
  [92, theme('bigbang')],
  [93, powerups({ double: 3, shield: 1 })],
  [94, title('leyendaviva')],
  [95, avatar('aurora'), WOOD],
  [96, gems(12)],
  [97, frame('vialactea')],
  [98, chest('gold')],
  [99, powerups({ fifty: 2, freeze: 2, double: 2, shield: 2, skip: 2 })],
  [100, avatar('superlumi'), rankUp('gold', 1000, 10)],
];

const deepFreeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(deepFreeze); }
  return value;
};
const asItem = (prize) => ({ kind: prize.kind, id: prize.id });

function buildEntry([level, main, extra = {}]) {
  const bundle = {
    coins: main.type === 'coins' ? main.amount : extra.coins ?? ECONOMY.levelUpCoins,
    gems: main.type === 'gems' ? main.amount : extra.gems ?? ECONOMY.levelUpGems,
    powerups: main.type === 'powerups' ? { ...main.powerups } : {},
    chests: [...(main.type === 'chest' ? [main.chest] : []), ...(extra.chests ?? [])],
    items: [...(isCosmeticPrize(main) ? [asItem(main)] : []), ...(extra.items ?? []).map(asItem)],
  };
  // Acompañamiento, en el orden en que se enseña: primero lo que se dibuja (objetos, cofres) y luego monedas y gemas.
  const extras = [
    ...(extra.items ?? []),
    ...(extra.chests ?? []).map(chest),
    ...(main.type === 'coins' ? [] : [coins(bundle.coins)]),
    ...(main.type === 'gems' ? [] : [gems(bundle.gems)]),
  ];
  // Si el planeta de ese nivel no está (el profe lo ha apagado), el premio principal es la bolsa de monedas.
  const fallback = main.type === 'planet' ? coins(bundle.coins) : null;
  return { level, rank: rankUpAt(level)?.id ?? null, main: { ...main }, extras, bundle, ...(fallback ? { fallback } : {}) };
}

/**
 * El Camino: una entrada por nivel, del 2 al 100, en orden.
 *   { level, rank, main, extras, bundle, fallback? }
 *   rank    id del rango que se estrena en ese nivel (10, 20… 90) o null
 *   main    premio principal (ver «Clases de premio»); en el nivel del planeta, { type: 'planet' } sin más datos
 *   extras  lo que lo acompaña, con la misma forma que `main` (para enseñarlo: «y además…»)
 *   bundle  { coins, gems, powerups, chests, items }: TODO lo que paga el nivel, sin el planeta (usa levelReward)
 *   fallback  solo en el nivel del planeta: el premio principal si ese planeta no está disponible
 */
export const LEVEL_TRACK = deepFreeze(ROWS.map(buildEntry));
const BY_LEVEL = new Map(LEVEL_TRACK.map((entry) => [entry.level, entry]));

/** Entrada de la tabla para ese nivel (2-100), o null. */
export const trackEntry = (level) => BY_LEVEL.get(level) ?? null;

/** Planetas que se consiguen exactamente en ese nivel, según la lista dada (la del manifiesto). */
const packsAt = (level, packs) => (Array.isArray(packs) ? packs.filter((pack) => pack?.unlock?.type === 'level' && pack.unlock.value === level) : []);
const planetPrize = (pack) => ({ type: 'planet', packId: pack.id, name: pack.name ?? null, pack, text: pack.name ?? PLANET.text });

/**
 * Premios de un nivel listos para enseñar, con el planeta resuelto: { level, rank, main, extras }, o null fuera de 2-100.
 * Con `packs`: el planeta de ese nivel lleva `packId`, `name` y `pack`; si la tabla anuncia planeta y no hay ninguno
 * (apagado por el profe), `main` pasa a ser la bolsa de monedas; un planeta en un nivel donde la tabla no lo anuncia
 * sale en `extras`. Sin `packs`: el planeta se queda genérico («Planeta nuevo»).
 * @param {number} level
 * @param {{ packs?: Array<{ id: string, name?: string, unlock: { type: string, value?: number } }> }} [opts]
 */
export function levelPrizes(level, { packs } = {}) {
  const entry = trackEntry(level);
  if (!entry) return null;
  const view = { level, rank: entry.rank, main: entry.main, extras: [...entry.extras] };
  if (!Array.isArray(packs)) return view;
  const planets = packsAt(level, packs).map(planetPrize);
  if (entry.main.type === 'planet') {
    if (planets.length) { view.main = planets[0]; view.extras = [...planets.slice(1), ...entry.extras]; }
    else { view.main = entry.fallback; view.extras = entry.extras.filter((prize) => prize.type !== 'coins'); }
  } else if (planets.length) {
    view.extras = [...planets, ...entry.extras];
  }
  return view;
}

/**
 * El siguiente premio para quien está en `level`: el principal del nivel siguiente, con su nivel y su rango si lo estrena.
 * { level, rank, ...premio } o null en el nivel máximo. Para la tarjeta de Inicio y el final de partida.
 */
export function nextPrize(level, opts) {
  const next = levelPrizes(Math.max(1, Math.floor(level)) + 1, opts);
  return next ? { ...next.main, level: next.level, rank: next.rank } : null;
}

/**
 * Lote que el servidor paga al LLEGAR a ese nivel, para rewards.grant: { coins, gems, powerups, chests, items, packs }.
 * Copia nueva en cada llamada. Fuera de 2-100, un lote vacío. `packs` como en levelPrizes: de ahí salen los planetas.
 */
export function levelReward(level, { packs } = {}) {
  const entry = trackEntry(level);
  const planets = packsAt(level, packs).map((pack) => pack.id);
  if (!entry) return { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: planets };
  const { bundle } = entry;
  return { coins: bundle.coins, gems: bundle.gems, powerups: { ...bundle.powerups }, chests: [...bundle.chests], items: bundle.items.map((item) => ({ ...item })), packs: planets };
}

// ---------- Lo de antes ----------
// El juego, antes del Camino: 50 monedas y 1 gema por nivel, cofre de madera cada 5, y estos objetos (más el planeta
// de nivel del manifiesto). Es historia: no se toca aunque cambie el catálogo.
const LEGACY_ITEMS = deepFreeze({
  3: [{ kind: 'title', id: 'curioso' }],
  5: [{ kind: 'avatar', id: 'dino' }],
  6: [{ kind: 'title', id: 'cadete' }],
  7: [{ kind: 'frame', id: 'estrellas' }],
  10: [{ kind: 'avatar', id: 'astro' }],
  12: [{ kind: 'theme', id: 'selva' }, { kind: 'title', id: 'piloto' }],
  20: [{ kind: 'avatar', id: 'mago' }, { kind: 'title', id: 'capitan' }],
  35: [{ kind: 'title', id: 'comandante' }],
  50: [{ kind: 'title', id: 'leyenda' }],
});
const LEGACY = Object.freeze({ coins: 50, gems: 1, chestEvery: 5, chest: 'wood' });

/** Lo que pagaba el juego al llegar a ese nivel ANTES del Camino, con la misma forma que levelReward. */
export function legacyReward(level, { packs } = {}) {
  const planets = packsAt(level, packs).map((pack) => pack.id);
  if (!Number.isInteger(level) || level < 2 || level > MAX_LEVEL) return { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: planets };
  return {
    coins: LEGACY.coins, gems: LEGACY.gems, powerups: {},
    chests: level % LEGACY.chestEvery === 0 ? [LEGACY.chest] : [],
    items: (LEGACY_ITEMS[level] ?? []).map((item) => ({ ...item })),
    packs: planets,
  };
}
export const LEGACY_REWARD = legacyReward;

/**
 * Lo que la tabla nueva da DE MÁS en ese nivel respecto a lo de antes: lo que hay que pagar, una sola vez, a quien ya
 * tenía ese nivel cuando llegó el Camino. Nunca resta: monedas y gemas de más, todos los comodines, los cofres que no
 * estaban (un cofre de madera de antes cuenta como dado; el de plata u oro que ahora hay en su sitio se entrega) y los
 * objetos nuevos. Sin planetas: el del nivel ya se dio y, si no, lo concede checkUnlocks.
 */
export function levelCatchUp(level) {
  const now = levelReward(level);
  const before = legacyReward(level);
  const chests = [...now.chests];
  for (const type of before.chests) { const i = chests.indexOf(type); if (i >= 0) chests.splice(i, 1); }
  return {
    coins: Math.max(0, now.coins - before.coins),
    gems: Math.max(0, now.gems - before.gems),
    powerups: now.powerups,
    chests,
    items: now.items.filter((item) => !before.items.some((old) => old.kind === item.kind && old.id === item.id)),
    packs: [],
  };
}

/** XP que pedía cada nivel antes del Camino (hoy: xpToNext de constants.js, siempre menor o igual). */
export const legacyXpToNext = (level) => 100 + 50 * (level - 1);
/** Nivel que daba esa XP con la curva de antes: { level, xpInLevel, xpToNext }. Para saber qué niveles pagó ya la versión anterior. */
export function legacyLevelFromXp(totalXp) {
  let level = 1, rest = totalXp;
  while (level < MAX_LEVEL && rest >= legacyXpToNext(level)) { rest -= legacyXpToNext(level); level++; }
  return { level, xpInLevel: rest, xpToNext: level >= MAX_LEVEL ? 0 : legacyXpToNext(level) };
}
