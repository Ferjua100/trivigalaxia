// REGISTRO DEL ÁLBUM 4.0 (docs/V4_SPEC.md §9). Fundación; el agente `album` construye la escena sobre esta API.
// Solo REGISTRA y CONSULTA (qué se ha conseguido, cuándo, cuántas veces); los catálogos siguen en data/*.
// Guardado: save.album (obtained, kills, bossWins, claimed, seen) y save.math (álbum matemático).
//
// Qué se registra solo (Album.init engancha el EventBus):
//   bird:unlocked            → obtained.birds[id] = fecha
//   cosmetic:owned, skin:owned → obtained.cosmetics[id] = fecha
//   enemy:spawned            → obtained.enemies[tipo] = fecha del PRIMER avistamiento (el bestiario lo destapa)
//   enemy:killed             → kills[tipo] += 1 (y kills['tipo:variante'] si no es normal)
//   boss:defeated            → bossWins[id] = {wins, bestTime (ms, 0 = sin medir), first}; obtained.bosses[id]
//                              id = bossType, o 'v1' para el Rey Gremlin de la 1.0
//   level:complete           → obtained.worlds[mundo] al completar un mundo
//   profile:title / frame    → obtained.titles / obtained.frames
//   answer                   → save.math: por tabla, racha, por día, factor oculto, tablas dominadas
// Al MIGRAR un guardado antiguo (SaveManager.migrateToV4) lo ya conseguido se rellena con la fecha de la migración.
//
// Consulta
//   Album.date(kind, id) → timestamp | 0        kind: 'birds'|'cosmetics'|'enemies'|'bosses'|'worlds'|'titles'|'frames'
//   Album.has(kind, id) → bool    ·   Album.obtained(kind) → {id: fecha}   ·   Album.count(kind) → nº
//   Album.kills(tipo?) → nº (sin tipo: total)   ·   Album.variantKills(tipo, variante) → nº
//   Album.boss(id) → {wins, bestTime, first}    ·   Album.bosses() → {id: {…}}
//   Album.isNew(kind, id) / Album.markSeen(kind, id)      avisos «¡Nuevo!» de las fichas
//   Album.isClaimed(collectionId) / Album.claim(collectionId) → bool (solo MARCA; el premio lo aplica quien llama)
//   Album.math() → {tables: [{table, c, w, total, pct, mastered}], mastered: [n], pending: [n], accuracy, bestStreak,
//                   streak, operations, hidden: {c, w}, days: [{day, c, w, pct}] (orden cronológico)}
//   Album.fmtDate(ts) → '2 de diciembre de 2026'
// Eventos: 'album:new' {kind, id} · 'album:mastered' {table} · 'album:claimed' {id}
//
// DESCUBRIMIENTO DE PÁJAROS (agente `album`): cada pájaro NUEVO queda en save.album.reveal y se presenta con la
// pantalla 'AlbumReveal' (scenes/AlbumRevealScene.js) en cuanto se abre Victoria, el Menú, el Mapa, la Selección de
// nivel, la Tienda, el Álbum o el mapa del Endgame. Un desbloqueo en bloque (más de 3 a la vez: atajos de QA) no
// enseña pantallas.
//   Album.pendingReveals() → [birdId]   ·   Album.takeReveals() → [birdId] (y vacía la cola)
//   Album.queueReveal(id)               ·   Album.setReveals(bool)   (QA: __MB.albumReveals(false) las apaga)
//   Album.claim(id, {silent: true})     marca sin emitir 'album:claimed' (hitos intermedios: el cofre lo da el álbum)

import SaveManager, { defaultAlbum, defaultMath, dayKey } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { getFinalLevelIndex } from '../data/levels/index.js';
import { persistSoon } from './Progression.js';

/** Regla de «tabla dominada»: al menos MASTER_MIN respuestas con MASTER_PCT de aciertos */
export const MASTER_MIN = 20;
export const MASTER_PCT = 0.9;
const MAX_DAYS = 120;
const KINDS = ['birds', 'cosmetics', 'enemies', 'bosses', 'worlds', 'titles', 'frames'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function sec(s = SaveManager.get()) {
  if (!obj(s.album)) s.album = defaultAlbum();
  const a = s.album;
  const def = defaultAlbum();
  for (const [k, v] of Object.entries(def)) if (obj(v) ? !obj(a[k]) : typeof a[k] !== typeof v) a[k] = v;
  for (const k of KINDS) if (!obj(a.obtained[k])) a.obtained[k] = {};
  return a;
}

function math(s = SaveManager.get()) {
  if (!obj(s.math)) s.math = defaultMath();
  const m = s.math;
  const def = defaultMath();
  for (const [k, v] of Object.entries(def)) if (obj(v) ? !obj(m[k]) : typeof m[k] !== typeof v) m[k] = v;
  return m;
}

let initialized = false;
let gameRef = null;
let revealsOn = true;
let revealBurst = [];
let revealTimer = null;
let revealOpen = false;
/** Escenas donde se presenta un pájaro nuevo, con su retraso (ms) */
const REVEAL_IN = { Victory: 2600, Menu: 700, WorldMap: 900, LevelSelect: 700, Shop: 500, Album: 500, EndgameHub: 900 };

const Album = {
  KINDS,
  MASTER_MIN,
  MASTER_PCT,

  init(game) {
    if (game && game.scene && !gameRef) {
      gameRef = game;
      this.hookReveals();
    }
    if (initialized) return this;
    initialized = true;
    sec();
    math();
    EventBus.on('bird:unlocked', (ev = {}) => this.record('birds', ev.id) && this.onNewBird(ev.id));
    EventBus.on('cosmetic:owned', (ev = {}) => this.record('cosmetics', ev.id));
    EventBus.on('skin:owned', (ev = {}) => this.record('cosmetics', ev.skinId));
    EventBus.on('enemy:spawned', (ev = {}) => this.record('enemies', ev.bossType || ev.type === 'boss' ? null : ev.type));
    EventBus.on('enemy:killed', (ev = {}) => this.onKill(ev));
    EventBus.on('boss:defeated', (ev = {}) => this.onBoss(ev));
    EventBus.on('level:complete', (ev = {}) => this.onLevel(ev));
    EventBus.on('profile:title', (ev = {}) => ev.action === 'granted' && this.record('titles', ev.id));
    EventBus.on('profile:frame', (ev = {}) => ev.action === 'granted' && this.record('frames', ev.id));
    EventBus.on('answer', (ev = {}) => this.onAnswer(ev));
    // lo que ya esté en el guardado sin fecha (pájaros de mundo concedidos al arrancar, «dar todo» de QA…)
    this.backfill();
    // tras «Borrar progreso» el guardado es nuevo: el pájaro inicial vuelve a quedar anotado
    EventBus.on('settings:changed', () => {
      sec();
      math();
      this.backfill();
    });
    return this;
  },

  /** Anota en el álbum lo que el guardado ya tiene y aún no está fechado (no pisa fechas existentes) */
  backfill() {
    const s = SaveManager.get();
    const a = sec(s);
    const now = Date.now();
    let n = 0;
    const put = (kind, id) => {
      if (typeof id === 'string' && id && !a.obtained[kind][id]) {
        a.obtained[kind][id] = now;
        n++;
      }
    };
    for (const id of (s.birds && s.birds.unlocked) || []) put('birds', id);
    for (const id of [...((s.cosmetics && s.cosmetics.owned) || []), ...((s.skins && s.skins.owned) || [])]) put('cosmetics', id);
    if (n) persistSoon();
    return n;
  },

  /** Registra la obtención (o el primer avistamiento) de algo. Devuelve true si es nuevo. */
  record(kind, id, t = Date.now()) {
    if (!KINDS.includes(kind) || typeof id !== 'string' || !id) return false;
    const a = sec();
    if (a.obtained[kind][id]) return false;
    a.obtained[kind][id] = t;
    persistSoon();
    EventBus.emit('album:new', { kind, id });
    return true;
  },

  onKill({ type, variant, bossType } = {}) {
    if (!type || bossType || type === 'boss') return;
    const a = sec();
    a.kills[type] = (a.kills[type] || 0) + 1;
    if (variant && variant !== 'normal') a.kills[`${type}:${variant}`] = (a.kills[`${type}:${variant}`] || 0) + 1;
    if (!a.obtained.enemies[type]) this.record('enemies', type);
    persistSoon();
  },

  onBoss({ bossType, timeMs, variant } = {}) {
    const id = bossType || 'v1';
    const a = sec();
    const b = obj(a.bossWins[id]) ? a.bossWins[id] : { wins: 0, bestTime: 0, first: Date.now() };
    b.wins = (b.wins || 0) + 1;
    const t = Math.round(Number(timeMs) || 0);
    if (t > 0 && (!b.bestTime || t < b.bestTime)) b.bestTime = t;
    if (variant && variant !== 'normal') {
      if (!obj(b.variants)) b.variants = {};
      b.variants[variant] = (b.variants[variant] || 0) + 1;
    }
    a.bossWins[id] = b;
    this.record('bosses', id);
    SaveManager.save();
  },

  onLevel({ worldId, levelIndex, mode } = {}) {
    if (mode && mode !== 'campaign') return;
    if (Number.isFinite(worldId) && levelIndex === getFinalLevelIndex(worldId)) this.record('worlds', String(worldId));
  },

  onAnswer({ a, b, correct, table, mode, hidden, shielded } = {}) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    const m = math();
    const key = String(table ?? Math.max(a, b));
    const row = obj(m.byTable[key]) ? m.byTable[key] : { c: 0, w: 0 };
    if (correct) row.c += 1;
    else row.w += 1;
    m.byTable[key] = row;
    m.operations += 1;
    if (correct) {
      m.streak += 1;
      m.bestStreak = Math.max(m.bestStreak, m.streak);
    } else if (!shielded) m.streak = 0;
    if (hidden) m.hidden[correct ? 'c' : 'w'] += 1;
    const dk = dayKey();
    const day = obj(m.days[dk]) ? m.days[dk] : { c: 0, w: 0 };
    day[correct ? 'c' : 'w'] += 1;
    m.days[dk] = day;
    const keys = Object.keys(m.days).sort();
    while (keys.length > MAX_DAYS) delete m.days[keys.shift()];
    // tabla dominada (nunca se «desdomina»: es un logro, no un examen)
    const total = row.c + row.w;
    if (!m.mastered[key] && Number(key) >= 2 && total >= MASTER_MIN && row.c / total >= MASTER_PCT && mode !== 'lab') {
      m.mastered[key] = Date.now();
      EventBus.emit('album:mastered', { table: Number(key) });
    }
    persistSoon();
  },

  // ---- consultas -------------------------------------------------------------
  date(kind, id) {
    return (sec().obtained[kind] || {})[id] || 0;
  },
  has(kind, id) {
    return !!this.date(kind, id);
  },
  obtained(kind) {
    return { ...(sec().obtained[kind] || {}) };
  },
  count(kind) {
    return Object.keys(sec().obtained[kind] || {}).length;
  },
  kills(type) {
    const k = sec().kills;
    if (type) return k[type] || 0;
    return Object.entries(k).reduce((n, [id, v]) => n + (id.includes(':') ? 0 : v), 0);
  },
  variantKills(type, variant) {
    return sec().kills[`${type}:${variant}`] || 0;
  },
  boss(id) {
    const b = sec().bossWins[id];
    return b ? { wins: b.wins || 0, bestTime: b.bestTime || 0, first: b.first || 0, variants: { ...(b.variants || {}) } } : { wins: 0, bestTime: 0, first: 0, variants: {} };
  },
  bosses() {
    const out = {};
    for (const id of Object.keys(sec().bossWins)) out[id] = this.boss(id);
    return out;
  },
  isNew(kind, id) {
    return this.has(kind, id) && !sec().seen[`${kind}:${id}`];
  },
  markSeen(kind, id) {
    const a = sec();
    if (a.seen[`${kind}:${id}`]) return false;
    a.seen[`${kind}:${id}`] = true;
    persistSoon();
    return true;
  },
  isClaimed(collectionId) {
    return !!sec().claimed[collectionId];
  },
  claim(collectionId, { silent = false } = {}) {
    if (!collectionId || this.isClaimed(collectionId)) return false;
    SaveManager.update((s) => (sec(s).claimed[collectionId] = Date.now()));
    if (!silent) EventBus.emit('album:claimed', { id: collectionId });
    return true;
  },

  // ---- descubrimiento de pájaros (pantalla 'AlbumReveal') --------------------
  onNewBird(id) {
    if (!revealsOn || !id || id === 'red') return;
    revealBurst.push(id);
    if (revealTimer) return;
    revealTimer = setTimeout(() => {
      const ids = revealBurst;
      revealBurst = [];
      revealTimer = null;
      if (ids.length > 3) return; // desbloqueo en bloque (atajos de QA): sin pantallas
      for (const b of ids) this.queueReveal(b);
    }, 0);
  },
  queueReveal(id) {
    if (typeof id !== 'string' || !id) return false;
    const a = sec();
    if (!Array.isArray(a.reveal)) a.reveal = [];
    if (a.reveal.includes(id)) return false;
    a.reveal.push(id);
    persistSoon();
    this.armReveals();
    return true;
  },
  pendingReveals() {
    const a = sec();
    return Array.isArray(a.reveal) ? [...a.reveal] : [];
  },
  takeReveals() {
    const a = sec();
    const ids = Array.isArray(a.reveal) ? a.reveal : [];
    a.reveal = [];
    if (ids.length) persistSoon();
    return ids;
  },
  setReveals(on) {
    revealsOn = !!on;
    if (!revealsOn) this.takeReveals();
    return revealsOn;
  },
  /** Cada vez que se crea una de las escenas de REVEAL_IN se presenta lo pendiente (oyentes permanentes) */
  hookReveals() {
    if (!gameRef) return;
    for (const key of Object.keys(REVEAL_IN)) {
      const sc = gameRef.scene.getScene(key);
      if (!sc || sc.__albumRevealHook) continue;
      sc.__albumRevealHook = true;
      sc.events.on('create', () => {
        if (revealsOn && this.pendingReveals().length) sc.time.delayedCall(REVEAL_IN[key], () => this.showReveals(sc));
      });
    }
  },
  /** Un pájaro conseguido con una de esas escenas ya abierta (compra en la Tienda…) se presenta ahí mismo */
  armReveals() {
    if (!gameRef) return;
    this.hookReveals();
    for (const key of Object.keys(REVEAL_IN)) {
      const sc = gameRef.scene.getScene(key);
      if (sc && sc.sys.isActive() && key !== 'Victory') sc.time.delayedCall(900, () => this.showReveals(sc));
    }
  },
  showReveals(sc, tries = 0) {
    if (!revealsOn || revealOpen || !sc || !sc.sys || !sc.sys.isActive() || !this.pendingReveals().length) return false;
    if (!gameRef.scene.getScene('AlbumReveal') || sc.input.enabled === false) return false; // saliendo de la escena
    if ((sc.__modals || 0) > 0) {
      if (tries < 12) sc.time.delayedCall(1500, () => this.showReveals(sc, tries + 1));
      return false;
    }
    const ids = this.takeReveals();
    revealOpen = true;
    sc.scene.launch('AlbumReveal', { ids, from: sc.scene.key });
    sc.scene.pause();
    return true;
  },
  /** La pantalla de descubrimiento avisa al cerrarse */
  revealClosed() {
    revealOpen = false;
  },

  math() {
    const m = math();
    const tables = [];
    for (let t = 1; t <= 12; t++) {
      const r = m.byTable[String(t)] || { c: 0, w: 0 };
      const total = (r.c || 0) + (r.w || 0);
      tables.push({ table: t, c: r.c || 0, w: r.w || 0, total, pct: total ? (r.c || 0) / total : 0, mastered: !!m.mastered[String(t)], masteredAt: m.mastered[String(t)] || 0 });
    }
    const c = tables.reduce((n, r) => n + r.c, 0);
    const w = tables.reduce((n, r) => n + r.w, 0);
    const days = Object.keys(m.days)
      .sort()
      .map((day) => ({ day, c: m.days[day].c || 0, w: m.days[day].w || 0, pct: (m.days[day].c || 0) / Math.max(1, (m.days[day].c || 0) + (m.days[day].w || 0)) }));
    return {
      tables,
      mastered: tables.filter((r) => r.mastered).map((r) => r.table),
      pending: tables.filter((r) => !r.mastered && r.table >= 2).map((r) => r.table),
      accuracy: c + w ? c / (c + w) : 0,
      bestStreak: m.bestStreak,
      streak: m.streak,
      operations: m.operations,
      hidden: { ...m.hidden },
      days,
    };
  },

  fmtDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return `${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
  },

  /** Resumen para QA (__MB.album()) */
  state() {
    const a = sec();
    const counts = {};
    for (const k of KINDS) counts[k] = Object.keys(a.obtained[k]).length;
    return { counts, kills: { ...a.kills }, totalKills: this.kills(), bossWins: this.bosses(), claimed: { ...a.claimed }, math: this.math(), migratedAt: a.migratedAt };
  },
};

// Ganchos de QA del descubrimiento de pájaros (docs/V4_SPEC.md §11)
EventBus.on('qa:ready', (MB) => {
  Object.assign(MB, {
    /** Enciende o apaga las pantallas de «¡pájaro nuevo!» (apagadas, además vacía la cola). → estado */
    albumReveals: (on = true) => Album.setReveals(on),
    /** Encola la presentación de un pájaro (se enseña en la escena abierta o en la siguiente) */
    queueReveal: (id) => Album.queueReveal(id),
    pendingReveals: () => Album.pendingReveals(),
  });
});

export default Album;
export { Album };
