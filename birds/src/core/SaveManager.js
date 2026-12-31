// Única puerta a localStorage. Todo acceso va envuelto en try/catch (modo privado, cuotas...).
// SaveManager.get() → objeto de guardado; SaveManager.update(fn) → muta y persiste.

import { SAVE_KEY } from '../config/constants.js';
import { almacen, nombre } from '../../casa/puente.js'; // [web]

// v2 (EXPANSIÓN 2.0): añade cosmetics, collection, challenges, shop, worldRewards, missions.weekly.
// La CLAVE de localStorage NO cambia (multiplicaBirds.save.v1): las migraciones solo AÑADEN.
// v3 (ACTUALIZACIÓN 3.0): añade secretLevels y exploration (docs/V3_SPEC.md §2). Solo AÑADE.
// v4 (4.0 ULTIMATE): añade profile, endgame, album, math y el inventario de cofres por categoría; los cosméticos
// pasan de 5 a 9 ranuras (el antiguo 'accessory' se reparte en glasses/face/neck/back). docs/V4_SPEC.md §1.
export const SAVE_VERSION = 4;
/** Ranuras de cosméticos 4.0 (orden de menús). 'accessory' sigue aceptándose como ALIAS en la API (data/cosmetics.js). */
export const COSMETIC_SLOTS = ['hat', 'glasses', 'face', 'neck', 'back', 'skin', 'trail', 'impact', 'aura'];
/** Ranuras 3.0 (compatibilidad: menús antiguos) */
export const LEGACY_COSMETIC_SLOTS = ['hat', 'accessory', 'skin', 'trail', 'impact'];
/** Sub-ranuras en las que se reparte el antiguo 'accessory' */
export const ACCESSORY_SLOTS = ['glasses', 'face', 'neck', 'back'];
/** Accesorio 3.0 → sub-ranura 4.0 (lo usan la migración y data/cosmetics.js). Un id desconocido va a 'neck'. */
export const ACCESSORY_SLOT_BY_ID = {
  acc_sunglasses: 'glasses',
  acc_futureglasses: 'glasses',
  acc_monocle: 'glasses',
  acc_headphones: 'face',
  acc_scarf: 'neck',
  acc_necklace: 'neck',
  acc_medallion: 'neck',
  acc_backpack: 'back',
  acc_wings: 'back',
  acc_cape: 'back',
  acc_jetpack: 'back',
};
/** Categorías de cofre 4.0, de menor a mayor */
export const CHEST_TIERS = ['wood', 'silver', 'gold', 'epic', 'legend'];
/** Nivel cuyo jefe abre el endgame (jefe final del mundo 8). tools/check-levels.mjs comprueba que sigue siendo el último. */
export const ENDGAME_GATE_LEVEL = '8-14';
const MAX_ANSWERS = 5000;

/** Valores por defecto (esquema completo de docs/SPEC.md) */
export function defaultSave() {
  return {
    version: SAVE_VERSION,
    player: { name: nombre(), xp: 0, level: 1, coins: 0, gems: 0 },
    progress: { levels: {}, lastPlayed: { worldId: 1, levelIndex: 0 } },
    birds: { unlocked: ['red'], selectedSkin: { red: 'default' } },
    skins: { owned: [] },
    achievements: { unlocked: {}, counters: {} },
    missions: { date: '', list: [], weekly: { week: '', list: [] } },
    // v4: inventory = cofres SIN abrir por categoría (fuente de verdad); list/pending son restos de la 1.0-3.0
    chests: { pending: 0, list: [], ...defaultChests() },
    // ---- v2 (EXPANSIÓN 2.0) ----
    // cosméticos por ranura; equipped = {[birdId]: {hat, accessory, skin, trail, impact}} (null = ninguno)
    cosmetics: { owned: [], equipped: {} },
    collection: { enemiesSeen: {}, bossesDefeated: {}, secrets: {}, rewardsClaimed: {} },
    challenges: { best: {}, completed: {} },
    shop: { offers: { seed: 0, items: [] }, purchases: {} },
    worldRewards: { claimed: {} },
    // ---- v3 (ACTUALIZACIÓN 3.0) ----
    // niveles secretos: ids 'W-Sn' (data/levels/secret/worldN.js). Nunca son obligatorios para avanzar.
    secretLevels: { discovered: {}, completed: {}, stars: {}, best: {}, seen: {} },
    // exploración: objetos, encuentros, estructuras, rutas, insignias, pistas y estadísticas para condiciones
    exploration: defaultExploration(),
    // ---- v4 (4.0 ULTIMATE) ---- docs/V4_SPEC.md §1
    profile: defaultProfile(),
    endgame: defaultEndgame(),
    album: defaultAlbum(),
    math: defaultMath(),
    stats: { answers: [], byFact: {}, sessions: [] },
    settings: {
      music: 0.6,
      sfx: 0.8,
      difficulty: 'facil',
      maxTable: 10,
      showTrajectory: true,
      playerName: nombre(),
    },
  };
}

// ---------------------------------------------------------------------------
// v4: secciones nuevas (cada función devuelve la sección COMPLETA por defecto)
// ---------------------------------------------------------------------------
/** Parte v4 de save.chests */
export function defaultChests() {
  return {
    inventory: { wood: 0, silver: 0, gold: 0, epic: 0, legend: 0 }, // cofres por abrir
    opened: { wood: 0, silver: 0, gold: 0, epic: 0, legend: 0 }, //    cofres abiertos (histórico)
    // protección contra la mala suerte: cofres abiertos SEGUIDOS sin premio de esa rareza (o mejor)
    pity: { rare: 0, epic: 0, legendary: 0 },
    history: [], //   últimas aperturas [{tier, t, source, rewards:[{type, id, amount, rarity}]}] (máx. 30)
    fragments: 0, //  fragmentos de colección (premio de cofre; el agente chests-shop decide su canje)
  };
}

/** save.profile (núcleo: progression/Profile.js) */
export function defaultProfile() {
  return {
    xp: 0, //        COPIA de save.player.xp (la fuente de verdad sigue siendo save.player: Progression.addXP)
    level: 1, //     COPIA de save.player.level
    title: '', //    id del título equipado ('' = ninguno)
    titles: {}, //   {[titleId]: timestamp} títulos conseguidos
    avatar: 'red', // id de pájaro que se enseña como avatar
    frame: '', //    id del marco equipado ('' = ninguno)
    frames: {}, //   {[frameId]: timestamp} marcos conseguidos
    favorites: [], // [birdId] pájaros favoritos (máx. 3)
    loadouts: [], //  [{name, bird, slots:{hat, glasses, face, neck, back, skin, trail, impact, aura}}] (máx. 6)
  };
}

/** save.endgame (núcleo: progression/Endgame.js) */
export function defaultEndgame() {
  return {
    unlocked: false, //  jefe final del mundo 8 vencido
    unlockedAt: 0,
    seenIntro: false, // presentación del endgame ya vista (la enseña EndgameHub)
    ascended: {}, //     {[worldId]: {unlocked: ts, levels: {[levelId]: {stars, best, done}}}}
    bossLairs: {}, //    {[bossId]: {wins, bestTime}} guaridas de los 6 jefes adicionales
    tower: { bestFloor: 0, runs: 0, bestTime: 0, kills: 0, rewards: {}, current: null },
    survival: { bestWave: 0, runs: 0, kills: 0, rewards: {} },
    legendary: {}, //    {[challengeId]: {done, ts, progress}}
    rank: { id: '', claimed: {} }, // rango de endgame ('' = sin rango) y recompensas de rango recogidas
  };
}

/** save.album (núcleo: progression/Album.js) */
export function defaultAlbum() {
  return {
    // fecha de obtención / primer avistamiento por tipo
    obtained: { birds: {}, cosmetics: {}, enemies: {}, bosses: {}, worlds: {}, titles: {}, frames: {} },
    kills: {}, //     {[enemyType]: n} derrotas por tipo de enemigo
    bossWins: {}, //  {[bossId]: {wins, bestTime (ms; 0 = sin medir), first}}
    claimed: {}, //   {[collectionId]: timestamp} recompensas de colección recogidas
    seen: {}, //      {['kind:id']: true} fichas ya vistas (para el aviso «¡Nuevo!»)
    migratedAt: 0,
  };
}

/** save.math: lo que necesita el álbum matemático y no está en save.stats */
export function defaultMath() {
  return {
    byTable: {}, //    {[tabla 1..12]: {c, w}} aciertos y fallos por tabla
    bestStreak: 0, //  récord de aciertos seguidos (entre niveles)
    streak: 0, //      racha en curso
    operations: 0, //  operaciones respondidas en total
    hidden: { c: 0, w: 0 }, // preguntas de factor oculto (7 × ? = 56)
    days: {}, //       {'AAAA-MM-DD': {c, w}} evolución por días (se conservan los últimos 120)
    mastered: {}, //   {[tabla]: timestamp} tablas dominadas (≥ 20 respuestas y ≥ 90 % de aciertos)
    seeded: 0, //      fecha de la migración que rellenó lo anterior desde save.stats
  };
}

/** Sección save.exploration completa (v3) */
export function defaultExploration() {
  return {
    objects: {}, //      {[pickupId]: timestamp}  objetos ocultos recogidos (ids únicos 'nivel:nombre')
    fragments: 0, //     fragmentos del artefacto legendario
    keys: 0, //          llaves sin gastar
    relics: 0,
    goldStars: 0,
    maps: 0,
    chests: 0, //        cofres de escenario abiertos
    gemstones: { red: 0, blue: 0, green: 0 }, // gemas de COLECCIÓN (no son la moneda player.gems)
    encounters: {}, //   {[encounterId]: {seen: n, defeated: n, t}}
    hints: {}, //        {[hintId]: true} pistas desbloqueadas
    badges: {}, //       {[badgeId]: timestamp} insignias de explorador
    routes: {}, //       {['nivel:entrada']: timestamp} caminos alternativos encontrados
    structures: {}, //   {['nivel:tag']: timestamp} estructuras secundarias destruidas
    // estadísticas auxiliares para las condiciones de los niveles secretos
    stats: {
      cleanRun: 0, //      niveles de campaña seguidos SIN fallos matemáticos (serie actual)
      bestCleanRun: 0, //  mejor serie
      cleanLevels: {}, //  {[levelId]: timestamp} niveles superados sin ningún fallo
      bestStreak: 0, //    mejor racha de aciertos seguidos dentro de un nivel
      byWorld: {}, //      {[mundo]: {bestStreak, cleanRun, bestCleanRun}} lo mismo, pero jugando ESE mundo
      events: {}, //       {[eventType]: n} eventos vividos
    },
  };
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Fusión segura: parte de los valores por defecto y copia del guardado solo
 * lo que tiene un tipo compatible. Claves desconocidas dentro de objetos
 * "diccionario" (levels, byFact, unlocked...) se conservan.
 */
function safeMerge(def, saved) {
  if (saved === undefined || saved === null) return def;
  if (Array.isArray(def)) return Array.isArray(saved) ? saved : def;
  if (isPlainObject(def)) {
    if (!isPlainObject(saved)) return def;
    const out = { ...def };
    for (const k of Object.keys(saved)) {
      if (k in def) out[k] = safeMerge(def[k], saved[k]);
      else out[k] = saved[k]; // diccionarios dinámicos / campos añadidos por otros módulos
    }
    return out;
  }
  if (typeof def === typeof saved) {
    if (typeof def === 'number' && !Number.isFinite(saved)) return def;
    return saved;
  }
  return def;
}

/** Migraciones de versión: cada función recibe el objeto bruto y devuelve el migrado */
const MIGRATIONS = {
  // v1 → v2: NO se borra nada. Se añaden las secciones nuevas y los aspectos v1 pasan a cosméticos
  // (save.skins.owned y save.birds.selectedSkin se CONSERVAN tal cual para el código v1).
  2: (data) => migrateToV2(data),
  // v2 → v3: NO se borra nada. Se añaden secretLevels y exploration; las estadísticas auxiliares
  // se inicializan con lo que ya se sabe (racha máxima de los logros).
  3: (data) => migrateToV3(data),
  // v3 → v4: NO se borra nada. Perfil, endgame, álbum, matemáticas, inventario de cofres por categoría y
  // reparto del 'accessory' equipado en su sub-ranura.
  4: (data) => migrateToV4(data),
};

/** 'AAAA-MM-DD' local de un timestamp */
export function dayKey(t = Date.now()) {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Migración v3 → v4 (exportada para las pruebas). IDEMPOTENTE: ejecutarla dos veces da el mismo resultado y
 * nunca pisa lo que ya exista. Repara secciones dañadas (tipos incorrectos → valores por defecto).
 */
export function migrateToV4(data) {
  const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  const d = data;
  /** completa `target` con las claves de `def` que falten o tengan un tipo incompatible (recursivo en objetos) */
  const fill = (target, def) => {
    for (const [k, v] of Object.entries(def)) {
      const cur = target[k];
      if (obj(v)) {
        if (!obj(cur)) target[k] = JSON.parse(JSON.stringify(v));
        else fill(cur, v);
      } else if (Array.isArray(v)) {
        if (!Array.isArray(cur)) target[k] = [];
      } else if (v === null) {
        if (cur === undefined) target[k] = null;
      } else if (typeof cur !== typeof v || (typeof v === 'number' && !Number.isFinite(cur))) target[k] = v;
    }
    return target;
  };

  // ---- álbum (primero: su fecha de migración sirve de marca de tiempo estable para todo lo demás)
  if (!obj(d.album)) d.album = {};
  fill(d.album, defaultAlbum());
  const al = d.album;
  if (!al.migratedAt) al.migratedAt = Date.now();
  const ts = al.migratedAt;
  const mark = (dict, id, t = ts) => {
    if (typeof id === 'string' && id && !dict[id]) dict[id] = t;
  };
  const birds = obj(d.birds) && Array.isArray(d.birds.unlocked) ? d.birds.unlocked : ['red'];
  for (const id of birds) mark(al.obtained.birds, id);
  const cosOwned = obj(d.cosmetics) && Array.isArray(d.cosmetics.owned) ? d.cosmetics.owned : [];
  const skinsOwned = obj(d.skins) && Array.isArray(d.skins.owned) ? d.skins.owned : [];
  for (const id of [...cosOwned, ...skinsOwned]) mark(al.obtained.cosmetics, id);
  const col = obj(d.collection) ? d.collection : {};
  for (const [id, v] of Object.entries(obj(col.enemiesSeen) ? col.enemiesSeen : {})) if (v) mark(al.obtained.enemies, id, Number(v) > 1e11 ? Number(v) : ts);
  // jefes ya vencidos: las claves 'level:<id>' y 'boss' son el Rey Gremlin v1 ('v1')
  for (const [key, n] of Object.entries(obj(col.bossesDefeated) ? col.bossesDefeated : {})) {
    if (!(Number(n) > 0)) continue;
    const id = key === 'boss' || key.startsWith('level:') ? 'v1' : key;
    mark(al.obtained.bosses, id);
    if (!obj(al.bossWins[id])) al.bossWins[id] = { wins: 0, bestTime: 0, first: ts, migrated: 0 };
    // las victorias anteriores a la 4.0 se suman UNA sola vez (campo migrated = cuántas se han contado ya)
    const bw = al.bossWins[id];
    if (!obj(bw.keys)) bw.keys = {};
    if (!bw.keys[key]) {
      bw.keys[key] = 1;
      bw.wins = num(bw.wins) + Number(n);
      bw.migrated = num(bw.migrated) + Number(n);
    }
  }
  const prog = obj(d.progression) ? d.progression : {};
  for (const w of Array.isArray(prog.worldsDone) ? prog.worldsDone : []) mark(al.obtained.worlds, String(w));

  // ---- perfil
  if (!obj(d.profile)) d.profile = {};
  fill(d.profile, defaultProfile());
  const pf = d.profile;
  const pl = obj(d.player) ? d.player : {};
  pf.level = Math.max(1, Math.floor(num(pl.level)) || 1);
  pf.xp = num(pl.xp);
  if (!birds.includes(pf.avatar)) pf.avatar = birds[0] || 'red';
  pf.favorites = pf.favorites.filter((b) => typeof b === 'string');
  pf.loadouts = pf.loadouts.filter((l) => obj(l) && typeof l.bird === 'string');

  // ---- cofres: lista 1.0-3.0 (y contador 1.0) → inventario por categoría
  if (!obj(d.chests)) d.chests = { pending: 0 };
  const ch = d.chests;
  const hadInventory = obj(ch.inventory);
  fill(ch, defaultChests());
  for (const t of CHEST_TIERS) {
    ch.inventory[t] = Math.floor(num(ch.inventory[t]));
    ch.opened[t] = Math.floor(num(ch.opened[t]));
  }
  if (Array.isArray(ch.list)) {
    for (const c of ch.list) {
      const t = obj(c) && CHEST_TIERS.includes(c.type) ? c.type : 'wood';
      ch.inventory[t] += 1;
    }
  } else if (!hadInventory) ch.inventory.wood += Math.min(50, Math.floor(num(ch.pending))); // 1.0: solo un contador
  ch.list = [];
  ch.pending = 0;
  // cofres legendarios de exploración (3.0) → categoría 'legend'
  if (obj(d.exploration) && num(d.exploration.legendaryChests) > 0) {
    ch.inventory.legend += Math.floor(num(d.exploration.legendaryChests));
    d.exploration.legendaryChests = 0;
  }

  // ---- endgame
  if (!obj(d.endgame)) d.endgame = {};
  fill(d.endgame, defaultEndgame());
  const lv = obj(d.progress) && obj(d.progress.levels) ? d.progress.levels : {};
  if (!d.endgame.unlocked && obj(lv[ENDGAME_GATE_LEVEL]) && lv[ENDGAME_GATE_LEVEL].done) {
    d.endgame.unlocked = true;
    d.endgame.unlockedAt = ts;
  }

  // ---- matemáticas (para el álbum matemático): se reconstruye UNA vez desde save.stats
  if (!obj(d.math)) d.math = {};
  fill(d.math, defaultMath());
  const mt = d.math;
  if (!mt.seeded) {
    mt.seeded = ts;
    const st = obj(d.stats) ? d.stats : {};
    for (const [key, f] of Object.entries(obj(st.byFact) ? st.byFact : {})) {
      const m = /^(\d+)x(\d+)$/.exec(key);
      if (!m || !obj(f)) continue;
      const table = String(Math.max(Number(m[1]), Number(m[2])));
      const row = obj(mt.byTable[table]) ? mt.byTable[table] : { c: 0, w: 0 };
      row.c = num(row.c) + num(f.c);
      row.w = num(row.w) + num(f.w);
      mt.byTable[table] = row;
      mt.operations += num(f.c) + num(f.w);
    }
    for (const a of Array.isArray(st.answers) ? st.answers : []) {
      if (!obj(a) || !Number.isFinite(a.t)) continue;
      const k = dayKey(a.t);
      const day = obj(mt.days[k]) ? mt.days[k] : { c: 0, w: 0 };
      if (a.correct) day.c += 1;
      else day.w += 1;
      mt.days[k] = day;
    }
    const counters = obj(d.achievements) && obj(d.achievements.counters) ? d.achievements.counters : {};
    mt.bestStreak = Math.max(num(mt.bestStreak), num(counters.bestStreak));
  }

  // ---- cosméticos: el 'accessory' equipado pasa a su sub-ranura (nada se pierde: solo había UNO por pájaro)
  if (obj(d.cosmetics) && obj(d.cosmetics.equipped)) {
    for (const slots of Object.values(d.cosmetics.equipped)) {
      if (!obj(slots) || !('accessory' in slots)) continue;
      const id = slots.accessory;
      if (typeof id === 'string' && id) {
        const sub = ACCESSORY_SLOT_BY_ID[id] || 'neck';
        if (!slots[sub]) slots[sub] = id;
      }
      delete slots.accessory;
    }
  }
  return d;
}

/** Migración v2 → v3 (exportada para las pruebas). Idempotente: no pisa nada que ya exista. */
export function migrateToV3(data) {
  const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const d = data;
  if (!obj(d.secretLevels)) d.secretLevels = {};
  for (const k of ['discovered', 'completed', 'stars', 'best', 'seen']) if (!obj(d.secretLevels[k])) d.secretLevels[k] = {};
  const def = defaultExploration();
  if (!obj(d.exploration)) d.exploration = {};
  const ex = d.exploration;
  for (const [k, v] of Object.entries(def)) {
    if (typeof v === 'number') {
      if (!Number.isFinite(ex[k])) ex[k] = v;
    } else if (!obj(ex[k])) ex[k] = v;
  }
  for (const [k, v] of Object.entries(def.gemstones)) if (!Number.isFinite(ex.gemstones[k])) ex.gemstones[k] = v;
  for (const [k, v] of Object.entries(def.stats)) {
    if (typeof v === 'number') {
      if (!Number.isFinite(ex.stats[k])) ex.stats[k] = v;
    } else if (!obj(ex.stats[k])) ex.stats[k] = v;
  }
  // INTEGRACIÓN 3.0: stats.bestStreak NO hereda la racha histórica de los logros (achievements.counters.bestStreak
  // cuenta aciertos entre niveles): si la heredara, un guardado 1.0/2.0 descubriría al arrancar niveles secretos
  // de mundos lejanos sin haberlos buscado. La racha «dentro de un nivel» se gana jugando la 3.0.
  return d;
}

/** Migración v1 → v2 (exportada para las pruebas de migración) */
export function migrateToV2(data) {
  const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const d = data;
  const owned = obj(d.skins) && Array.isArray(d.skins.owned) ? d.skins.owned.filter((x) => typeof x === 'string') : [];
  const sel = obj(d.birds) && obj(d.birds.selectedSkin) ? d.birds.selectedSkin : {};
  if (!obj(d.cosmetics)) d.cosmetics = {};
  const c = d.cosmetics;
  if (!Array.isArray(c.owned)) c.owned = [];
  for (const id of owned) if (!c.owned.includes(id)) c.owned.push(id);
  if (!obj(c.equipped)) c.equipped = {};
  for (const [birdId, skinId] of Object.entries(sel)) {
    if (typeof skinId !== 'string' || !skinId || skinId === 'default') continue;
    const slots = obj(c.equipped[birdId]) ? c.equipped[birdId] : {};
    // los aspectos v1 (color + accesorio en un solo objeto) ocupan la ranura 'skin' con su MISMO id
    if (!slots.skin) slots.skin = skinId;
    c.equipped[birdId] = slots;
  }
  if (!obj(d.collection)) d.collection = {};
  for (const k of ['enemiesSeen', 'bossesDefeated', 'secrets', 'rewardsClaimed']) if (!obj(d.collection[k])) d.collection[k] = {};
  // jefes v1 ya vencidos (progression.bossesBeaten = ids de nivel) → colección
  const beaten = obj(d.progression) && Array.isArray(d.progression.bossesBeaten) ? d.progression.bossesBeaten : [];
  for (const lid of beaten) if (typeof lid === 'string' && !d.collection.bossesDefeated[`level:${lid}`]) d.collection.bossesDefeated[`level:${lid}`] = 1;
  if (!obj(d.challenges)) d.challenges = {};
  if (!obj(d.challenges.best)) d.challenges.best = {};
  if (!obj(d.challenges.completed)) d.challenges.completed = {};
  if (!obj(d.shop)) d.shop = {};
  if (!obj(d.shop.offers)) d.shop.offers = { seed: 0, items: [] };
  if (!obj(d.shop.purchases)) d.shop.purchases = {};
  if (!obj(d.worldRewards)) d.worldRewards = {};
  if (!obj(d.worldRewards.claimed)) d.worldRewards.claimed = {};
  if (obj(d.missions) && !obj(d.missions.weekly)) d.missions.weekly = { week: '', list: [] };
  return d;
}

function migrate(raw) {
  let data = raw;
  let v = Number(data.version) || 0;
  while (v < SAVE_VERSION) {
    const fn = MIGRATIONS[v + 1];
    if (fn) data = fn(data);
    v += 1;
    data.version = v;
  }
  return data;
}

let cache = null;
let memoryFallback = null; // si localStorage no está disponible

// AUDITORÍA 4.0: si el guardado no se puede leer (texto dañado) o es de una versión más nueva que este juego, antes
// de empezar de cero se guarda el texto ORIGINAL en una clave aparte (`<SAVE_KEY>.corrupt.<fecha>`, se conservan las
// 3 últimas) y el menú lo avisa con un mensaje sencillo (SaveManager.takeRecoveryNotice). SAVE_KEY no cambia.
let recovery = null;
const BACKUP_PREFIX = `${SAVE_KEY}.corrupt.`;

function backupRaw(txt, kind) {
  try {
    const ls = almacen; // [web]
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const key = `${BACKUP_PREFIX}${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    ls.setItem(key, txt);
    const old = [];
    for (let i = 0; i < ls.length; i++) if (String(ls.key(i)).startsWith(BACKUP_PREFIX)) old.push(ls.key(i));
    old.sort();
    while (old.length > 3) ls.removeItem(old.shift());
    recovery = { kind, key };
  } catch (e) {
    recovery = { kind, key: null };
  }
  console.warn('[SaveManager] guardado', kind === 'future' ? 'de una versión más nueva' : 'dañado', '→ copia en', recovery.key);
}

function readStorage() {
  let txt = null;
  try {
    txt = almacen.getItem(SAVE_KEY); // [web]
  } catch (e) {
    return memoryFallback ? JSON.parse(memoryFallback) : null;
  }
  if (!txt) return null;
  let raw = null;
  try {
    raw = JSON.parse(txt);
  } catch (e) {
    backupRaw(txt, 'corrupt');
    return null;
  }
  if (!isPlainObject(raw)) {
    backupRaw(txt, 'corrupt');
    return null;
  }
  if (Number(raw.version) > SAVE_VERSION) backupRaw(txt, 'future'); // se sigue leyendo lo que se pueda, pero queda copia
  return raw;
}

function writeStorage(obj) {
  const txt = JSON.stringify(obj);
  memoryFallback = txt;
  try {
    almacen.setItem(SAVE_KEY, txt); // [web]
    return true;
  } catch (e) {
    console.warn('[SaveManager] No se pudo guardar en localStorage', e);
    return false;
  }
}

const SaveManager = {
  /** Carga (o recarga) desde almacenamiento */
  load() {
    const raw = readStorage();
    let data = defaultSave();
    if (raw && isPlainObject(raw)) {
      try {
        data = safeMerge(defaultSave(), migrate(raw));
      } catch (e) {
        console.warn('[SaveManager] Guardado corrupto, se usan valores por defecto', e);
        if (!recovery) {
          try {
            backupRaw(JSON.stringify(raw), 'corrupt');
          } catch (e2) {
            /* sin copia */
          }
        }
        data = defaultSave();
      }
    }
    data.version = SAVE_VERSION;
    cache = data;
    return cache;
  },

  get() {
    return cache || this.load();
  },

  /** Aviso pendiente de «guardado dañado / de otra versión» ({kind, key}) o null. Se entrega una sola vez. */
  takeRecoveryNotice() {
    const r = recovery;
    recovery = null;
    return r;
  },

  save() {
    return writeStorage(this.get());
  },

  /** Aplica una mutación y persiste. Devuelve el guardado. */
  update(fn) {
    const data = this.get();
    try {
      fn(data);
    } catch (e) {
      console.error('[SaveManager] error en update()', e);
    }
    this.save();
    return data;
  },

  reset() {
    cache = defaultSave();
    this.save();
    return cache;
  },

  getSettings() {
    return this.get().settings;
  },

  // ---- Utilidades de progreso ----
  levelKey(worldId, levelIndex) {
    return `${worldId}-${levelIndex + 1}`;
  },

  getLevelProgress(worldId, levelIndex) {
    return this.get().progress.levels[this.levelKey(worldId, levelIndex)] || null;
  },

  /** Estrellas totales: campaña + EXTRA de niveles secretos (ayudan, pero nunca son obligatorias) */
  totalStars() {
    return this.campaignStars() + this.secretStars();
  },

  /** Solo las estrellas de los niveles de campaña (lo que contaba la 1.0/2.0) */
  campaignStars() {
    const lv = this.get().progress.levels;
    return Object.values(lv).reduce((s, l) => s + (l && l.stars ? l.stars : 0), 0);
  },

  /** v4: estrellas de la SEGUNDA campaña (mundos 9-12). Ya están incluidas en campaignStars(). */
  campaign2Stars() {
    const lv = this.get().progress.levels;
    return Object.entries(lv).reduce((s, [id, l]) => s + (Number(id.split('-')[0]) >= 9 && l && l.stars ? l.stars : 0), 0);
  },

  /** v4: estrellas de las versiones ascendidas (aparte: no cuentan para abrir nada de las campañas) */
  ascendedStars() {
    const asc = (this.get().endgame || {}).ascended || {};
    let n = 0;
    for (const w of Object.values(asc)) for (const l of Object.values((w && w.levels) || {})) n += (l && l.stars) || 0;
    return n;
  },

  /** Estrellas extra de los niveles secretos (v3) */
  secretStars() {
    const st = (this.get().secretLevels || {}).stars || {};
    return Object.values(st).reduce((s, n) => s + (Number(n) || 0), 0);
  },

  /**
   * Registra una respuesta en stats (lista acotada + agregados por hecho).
   * Clave de hecho normalizada 'min x max' (3x4 == 4x3).
   */
  recordAnswer({ a, b, correct, ms, mode, table }) {
    this.update((s) => {
      const st = s.stats;
      st.answers.push({ a, b, correct: !!correct, ms: Math.round(ms || 0), t: Date.now(), mode: mode || 'campaign', table: table ?? Math.max(a, b) });
      if (st.answers.length > MAX_ANSWERS) st.answers.splice(0, st.answers.length - MAX_ANSWERS);
      const key = factKey(a, b);
      const f = st.byFact[key] || { c: 0, w: 0, ms: 0 };
      if (correct) {
        // media móvil del tiempo de respuesta en aciertos
        f.ms = f.c ? Math.round((f.ms * f.c + ms) / (f.c + 1)) : Math.round(ms);
        f.c += 1;
      } else f.w += 1;
      st.byFact[key] = f;
    });
  },
};

export function factKey(a, b) {
  return `${Math.min(a, b)}x${Math.max(a, b)}`;
}

export default SaveManager;
export { SaveManager };
