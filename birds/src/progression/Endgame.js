// NÚCLEO DEL ENDGAME 4.0 (docs/V4_SPEC.md §3, §4 y §6). Fundación; el agente `endgame-hub` construye el mapa
// (scenes/EndgameHubScene.js) sobre esta API. Guardado: save.endgame.
//
// DESBLOQUEO. El endgame se abre al derrotar al jefe final del mundo 8 (nivel 8-14). Los mundos de la segunda
// campaña se abren EN ORDEN (9 → 10 → 11 → 12: cada uno al completar el anterior). Las estrellas de la campaña 2
// no abren ni cierran nada de la campaña 1 (ni al revés). Un mundo especial completado abre su versión ASCENDIDA.
//
//   Endgame.init(game)                     oyentes (idempotente); abre el endgame si el guardado ya lo merecía
//   Endgame.isUnlocked() → bool   ·   Endgame.unlock({silent, source}) → bool (true si era nuevo)   evento 'endgame:unlocked'
//   Endgame.seenIntro() / markIntroSeen()
//   Endgame.worlds() → [{id, world (data/worlds.js), unlocked, complete, done, total, stars, maxStars, ascended: {…}}]
//   Endgame.isWorldUnlocked(id) · isWorldComplete(id) · allWorldsComplete()
//   Ascendido:
//     Endgame.hasAscended(worldId) → bool (algún nivel con versión ascendida)
//     Endgame.isAscendedUnlocked(worldId) → bool (mundo completado)
//     Endgame.ascended(worldId) → {unlocked, total, done, stars, maxStars, complete, levels: [{index, id, name, unlocked, done, stars, best}]}
//     Endgame.playAscended(scene, worldId, levelIndex)   = scene.start('Game', {worldId, levelIndex, ascended: true})
//   Guaridas de jefes (modo 'lair'):
//     Endgame.lairs() → [{id, boss (data/endgameBosses.js), unlocked, wins, bestTime}]
//     Endgame.isLairUnlocked(bossId) · Endgame.playLair(scene, bossId, {variant})
//   Endgame.state() → resumen para QA (__MB.endgame())
//   4.0 (agente endgame-hub):
//     Endgame.introPending() → hay que enseñar la cinemática de desbloqueo (escena 'EndgameCinema' {kind: 'unlock'})
//     Endgame.worldPercent(id) → 0-100 (niveles y estrellas) · Endgame.summary() → {percent, stars, maxStars, done, total, worldsDone}
//     Endgame.collection() → Colección del Multiverso {pieces: [{worldId, got, …}], got, total, complete, claimed, reward}
//     Endgame.claimCollection() → premio entregado (una vez) | null      evento 'endgame:collection' {reward}
//     Endgame.creditsSeen() / markCreditsSeen() · Endgame.celebrated(worldId) / markCelebrated(worldId)
//   Guardado propio (dentro de save.endgame): introPending, introNotified, collection {claimed}, creditsSeen, celebrated {[mundo]: ts}
// Eventos: 'endgame:unlocked' {source} · 'endgame:worldComplete' {worldId} · 'endgame:ascendedUnlocked' {worldId} ·
//   'endgame:ascendedLevel' {worldId, levelId, stars, firstClear} · 'endgame:ascendedComplete' {worldId} ·
//   'endgame:lairWin' {bossId, timeMs, first, variant}
//
// MODOS que registra en core/Modes.js: 'ascended' (nivel base + cambios de data/levels/ascended) y 'lair'.

import SaveManager, { defaultEndgame, ENDGAME_GATE_LEVEL } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import Modes from '../core/Modes.js';
import { ENDGAME_WORLDS, getWorld } from '../data/worlds.js';
import { LEVELS_BY_WORLD, getAscendedLevel, ascendedIndices, getFinalLevelIndex, CAMPAIGN1_LAST_WORLD } from '../data/levels/index.js';
import { getLairLevel } from '../data/levels/lairs.js';
import { ENDGAME_BOSSES, getEndgameBoss } from '../data/endgameBosses.js';
import { isWorldComplete, isWorldUnlocked, worldStars, worldMaxStars, worldDoneCount } from '../ui/MapProgress.js';
import Progression from './Progression.js';
import { Overlay } from '../scenes/OverlayScene.js';
import { own, getCosmetic } from '../data/cosmetics.js';
import Chests from './Chests.js';

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function sec(s = SaveManager.get()) {
  if (!obj(s.endgame)) s.endgame = defaultEndgame();
  const e = s.endgame;
  const def = defaultEndgame();
  for (const [k, v] of Object.entries(def)) {
    if (obj(v)) {
      if (!obj(e[k])) e[k] = v;
      else for (const [k2, v2] of Object.entries(v)) if (v2 !== null && typeof e[k][k2] !== typeof v2) e[k][k2] = v2;
    } else if (typeof e[k] !== typeof v) e[k] = v;
  }
  return e;
}

/** Mundo que hay que completar para abrir la guarida de cada jefe adicional (el agente endgame-hub puede cambiarlo) */
export const LAIR_REQUIRES = { spiderQueen: 9, colossus: 9, darkPhoenix: 10, kraken: 10, skeletonKing: 11, meteorEater: 11 };

/**
 * COLECCIÓN DEL MULTIVERSO (petición §15): una reliquia por mundo legendario completado. Con las cuatro se entrega el
 * premio de colección (una sola vez). Las coronas de jefe las concede el sistema de cosméticos al vencer a cada jefe;
 * aquí solo se enseñan como piezas de la colección.
 */
export const MULTIVERSE_COLLECTION = {
  id: 'multiverse',
  name: 'Colección del Multiverso',
  pieces: [
    { worldId: 9, cosmetic: 'ex4_titancrown', name: 'Corona de titán', texture: 'ex4_titancrown' },
    { worldId: 10, cosmetic: 'ex4_dragoncrown', name: 'Corona del dragón', texture: 'ex4_dragoncrown' },
    { worldId: 11, cosmetic: 'ex4_chaoscrown', name: 'Corona del caos', texture: 'ex4_chaoscrown' },
    { worldId: 12, cosmetic: 'ex4_starcrown', name: 'Corona de las estrellas', texture: 'ex4_starcrown' },
  ],
  reward: { cosmetic: 'ex4_cosmicwings', chest: 'legend', coins: 1500, gems: 15 },
};

let initialized = false;

const Endgame = {
  LAIR_REQUIRES,
  GATE_LEVEL: ENDGAME_GATE_LEVEL,

  init(game) {
    if (initialized) return this;
    initialized = true;
    sec();
    // guardados que ya vencieron al jefe final del mundo 8 (o lo vencen ahora)
    if (!this.isUnlocked() && isWorldComplete(CAMPAIGN1_LAST_WORLD)) this.unlock({ silent: true, source: 'save' });
    EventBus.on('level:complete', (ev = {}) => this.onLevelComplete(ev));
    EventBus.on('settings:changed', () => sec());
    // guardado que ya tenía la campaña completa (p. ej. migrado de la 3.0) y aún no ha visto la presentación
    const e = sec();
    if (e.unlocked && !e.seenIntro && !e.introPending && isWorldComplete(CAMPAIGN1_LAST_WORLD) && worldDoneCount(9) === 0) {
      SaveManager.update((s) => (sec(s).introPending = true));
    }
    this.hookMenu(game);
    return this;
  },

  /** Aviso (una vez) en el menú a los guardados que ya completaron la campaña: «¡Endgame desbloqueado!» */
  hookMenu(game, tries = 0) {
    if (!game || !game.scene) return;
    const menu = game.scene.getScene('Menu');
    if (!menu) {
      if (tries < 40) setTimeout(() => this.hookMenu(game, tries + 1), 250);
      return;
    }
    menu.events.on('create', () => {
      const e = sec();
      if (!e.unlocked || e.seenIntro || !e.introPending || e.introNotified) return;
      SaveManager.update((s) => (sec(s).introNotified = true));
      setTimeout(() => Overlay.notify({ kind: 'endgame', title: '¡Endgame desbloqueado!', text: 'Un portal legendario te espera', icon: 'menu_endgame' }), 900);
    });
  },

  // ---- desbloqueo --------------------------------------------------------------
  isUnlocked() {
    return !!sec().unlocked;
  },

  unlock({ silent = false, source = '' } = {}) {
    if (this.isUnlocked()) return false;
    SaveManager.update((s) => {
      const e = sec(s);
      e.unlocked = true;
      e.unlockedAt = Date.now();
      if (source !== 'qa') e.introPending = true; // la cinemática del portal se enseña una vez (no en QA)
    });
    EventBus.emit('endgame:unlocked', { source });
    if (!silent && !Progression.quiet) Overlay.notify({ kind: 'endgame', title: '¡Endgame desbloqueado!', text: 'Una segunda aventura te espera en el menú', icon: 'menu_endgame' });
    return true;
  },

  seenIntro() {
    return !!sec().seenIntro;
  },
  markIntroSeen() {
    if (!this.seenIntro() || sec().introPending)
      SaveManager.update((s) => {
        sec(s).seenIntro = true;
        sec(s).introPending = false;
      });
  },
  /** ¿Falta enseñar la cinemática del portal? (desbloqueo real, nunca con el atajo de QA) */
  introPending() {
    const e = sec();
    return !!e.unlocked && !e.seenIntro && !!e.introPending;
  },

  // ---- progreso global, colección y celebraciones (agente endgame-hub) ----------
  worldPercent(id) {
    const total = (LEVELS_BY_WORLD[id] || []).length;
    const max = worldMaxStars(id);
    if (!total || !max) return 0;
    return Math.round(100 * (0.5 * (worldDoneCount(id) / total) + 0.5 * (worldStars(id) / max)));
  },
  summary() {
    const ws = ENDGAME_WORLDS.map((w) => w.id);
    const done = ws.reduce((n, w) => n + worldDoneCount(w), 0);
    const total = ws.reduce((n, w) => n + (LEVELS_BY_WORLD[w] || []).length, 0);
    const stars = ws.reduce((n, w) => n + worldStars(w), 0);
    const maxStars = ws.reduce((n, w) => n + worldMaxStars(w), 0);
    const percent = Math.round(ws.reduce((n, w) => n + this.worldPercent(w), 0) / Math.max(1, ws.length));
    return { percent, stars, maxStars, done, total, worldsDone: ws.filter((w) => isWorldComplete(w)).length, worlds: ws.length };
  },
  collection() {
    const e = sec();
    const pieces = MULTIVERSE_COLLECTION.pieces.map((p) => ({ ...p, world: getWorld(p.worldId), got: isWorldComplete(p.worldId) }));
    const got = pieces.filter((p) => p.got).length;
    const c = obj(e.collection) ? e.collection : {};
    const rw = MULTIVERSE_COLLECTION.reward;
    const item = getCosmetic(rw.cosmetic);
    return { id: MULTIVERSE_COLLECTION.id, name: MULTIVERSE_COLLECTION.name, pieces, got, total: pieces.length, complete: got === pieces.length, claimed: !!c.claimed, claimedAt: c.claimed || 0, reward: { ...rw, cosmeticName: item ? item.name : 'Alas cósmicas', cosmeticTexture: (item && (item.texture || item.id)) || rw.cosmetic } };
  },
  /** Entrega (una sola vez) el premio de la colección: alas cósmicas, cofre legendario, monedas y gemas */
  claimCollection() {
    const c = this.collection();
    if (!c.complete || c.claimed) return null;
    SaveManager.update((s) => {
      sec(s).collection = { claimed: Date.now() };
    });
    const rw = MULTIVERSE_COLLECTION.reward;
    const quiet = Progression.quiet;
    Progression.quiet = true; // la pantalla de celebración ya lo enseña todo: sin avisos repetidos
    try {
      own(rw.cosmetic);
      Chests.grant(rw.chest, 'collection2');
      Progression.addCoins(rw.coins, 'collection2');
      Progression.addGems(rw.gems, 'collection2');
    } finally {
      Progression.quiet = quiet;
    }
    EventBus.emit('endgame:collection', { reward: { ...rw } });
    return this.collection();
  },
  creditsSeen() {
    return !!sec().creditsSeen;
  },
  markCreditsSeen() {
    if (!this.creditsSeen()) SaveManager.update((s) => (sec(s).creditsSeen = Date.now()));
  },
  celebrated(worldId) {
    const c = sec().celebrated;
    return !!(obj(c) && c[worldId]);
  },
  markCelebrated(worldId) {
    if (this.celebrated(worldId)) return;
    SaveManager.update((s) => {
      const e = sec(s);
      if (!obj(e.celebrated)) e.celebrated = {};
      e.celebrated[worldId] = Date.now();
    });
  },

  onLevelComplete({ worldId, levelIndex, mode } = {}) {
    if (mode !== 'campaign' || !Number.isFinite(worldId)) return;
    if (levelIndex !== getFinalLevelIndex(worldId)) return;
    if (worldId === CAMPAIGN1_LAST_WORLD) {
      // la pantalla de Victoria del jefe final enseña su propia celebración; el aviso sale después, en el menú
      if (this.unlock({ silent: true, source: 'boss' })) {
        setTimeout(() => Overlay.notify({ kind: 'endgame', title: '¡Endgame desbloqueado!', text: 'Una segunda aventura te espera', icon: 'menu_endgame' }), 2600);
      }
      return;
    }
    const w = getWorld(worldId);
    if (w && w.campaign === 2 && w.id === worldId) {
      EventBus.emit('endgame:worldComplete', { worldId });
      if (this.hasAscended(worldId)) {
        const asc = sec().ascended;
        if (!obj(asc[worldId]) || !asc[worldId].unlocked) {
          SaveManager.update((s) => {
            const a = sec(s).ascended;
            a[worldId] = { levels: {}, ...(obj(a[worldId]) ? a[worldId] : {}), unlocked: Date.now() };
          });
          EventBus.emit('endgame:ascendedUnlocked', { worldId });
        }
      }
    }
  },

  // ---- mundos ------------------------------------------------------------------
  isWorldUnlocked(id) {
    return isWorldUnlocked(id);
  },
  isWorldComplete(id) {
    return isWorldComplete(id);
  },
  allWorldsComplete() {
    return ENDGAME_WORLDS.every((w) => isWorldComplete(w.id));
  },
  worlds() {
    return ENDGAME_WORLDS.map((w) => ({
      id: w.id,
      world: w,
      unlocked: isWorldUnlocked(w.id),
      complete: isWorldComplete(w.id),
      done: worldDoneCount(w.id),
      total: (LEVELS_BY_WORLD[w.id] || []).length,
      stars: worldStars(w.id),
      maxStars: worldMaxStars(w.id),
      ascended: this.ascended(w.id),
    }));
  },

  // ---- versiones ascendidas ------------------------------------------------------
  hasAscended(worldId) {
    return ascendedIndices(worldId).length > 0;
  },
  isAscendedUnlocked(worldId) {
    const e = sec();
    return !!e.unlockAll || isWorldComplete(worldId);
  },
  ascendedSave(worldId) {
    const a = sec().ascended[worldId];
    return obj(a) && obj(a.levels) ? a.levels : {};
  },
  ascended(worldId) {
    const idx = ascendedIndices(worldId);
    const saved = this.ascendedSave(worldId);
    const unlocked = this.isAscendedUnlocked(worldId);
    const all = !!sec().unlockAll;
    let prevDone = true;
    const levels = idx.map((i) => {
      const base = LEVELS_BY_WORLD[worldId][i];
      const p = saved[base.id] || {};
      const row = { index: i, id: base.id, name: base.name, unlocked: unlocked && (all || prevDone || !!p.done), done: !!p.done, stars: p.stars || 0, best: p.best || 0 };
      prevDone = !!p.done;
      return row;
    });
    const done = levels.filter((l) => l.done).length;
    return { unlocked, total: levels.length, done, stars: levels.reduce((n, l) => n + l.stars, 0), maxStars: levels.length * 3, complete: levels.length > 0 && done === levels.length, levels };
  },
  playAscended(scene, worldId, levelIndex) {
    scene.scene.start('Game', { worldId, levelIndex, ascended: true });
  },

  // ---- guaridas ------------------------------------------------------------------
  isLairUnlocked(bossId) {
    const e = sec();
    if (!getEndgameBoss(bossId) || !(e.unlocked || e.unlockAll)) return false;
    return !!e.unlockAll || isWorldComplete(LAIR_REQUIRES[bossId] || 9) || !!(e.bossLairs[bossId] && e.bossLairs[bossId].wins);
  },
  lairs() {
    const e = sec();
    return ENDGAME_BOSSES.filter((b) => b.kind === 'lair').map((b) => {
      const r = e.bossLairs[b.id] || {};
      return { id: b.id, boss: b, unlocked: this.isLairUnlocked(b.id), requiresWorld: LAIR_REQUIRES[b.id] || 9, wins: r.wins || 0, bestTime: r.bestTime || 0 };
    });
  },
  playLair(scene, bossId, opts = {}) {
    scene.scene.start('Game', { mode: 'lair', run: { bossId, variant: opts.variant || null } });
  },

  state() {
    const e = sec();
    return {
      unlocked: e.unlocked,
      seenIntro: e.seenIntro,
      introPending: this.introPending(),
      summary: this.summary(),
      collection: (() => {
        const c = this.collection();
        return { got: c.got, total: c.total, complete: c.complete, claimed: c.claimed };
      })(),
      creditsSeen: this.creditsSeen(),
      worlds: this.worlds().map((w) => ({ id: w.id, unlocked: w.unlocked, complete: w.complete, done: w.done, total: w.total, stars: w.stars, ascended: { unlocked: w.ascended.unlocked, done: w.ascended.done, total: w.ascended.total, stars: w.ascended.stars } })),
      lairs: this.lairs().map((l) => ({ id: l.id, unlocked: l.unlocked, wins: l.wins, bestTime: l.bestTime })),
      tower: JSON.parse(JSON.stringify(e.tower)),
      survival: JSON.parse(JSON.stringify(e.survival)),
      legendary: JSON.parse(JSON.stringify(e.legendary)),
      rank: JSON.parse(JSON.stringify(e.rank)),
      ascendedSave: JSON.parse(JSON.stringify(e.ascended)),
    };
  },
};

// ---------------------------------------------------------------------------
// Modo 'ascended': nivel base + cambios. Progreso y estrellas en save.endgame.ascended[mundo].levels[id].
// ---------------------------------------------------------------------------
Modes.register('ascended', {
  label: 'Versión ascendida',
  buildLevel: (data) => getAscendedLevel(data.worldId, data.levelIndex),
  worldId: (data) => data.worldId,
  firstClear: (data, level) => !(Endgame.ascendedSave(data.worldId)[level.id] || {}).done,
  onWin(result, scene) {
    const w = scene.worldId;
    const id = scene.level.id;
    const prev = Endgame.ascendedSave(w)[id] || {};
    result.prevStars = prev.stars || 0;
    result.isNewBest = result.score > (prev.best || 0);
    result.extra.ascended = { worldId: w, levelId: id };
    const first = !prev.done;
    SaveManager.update((s) => {
      const a = sec(s).ascended;
      if (!obj(a[w])) a[w] = { unlocked: Date.now(), levels: {} };
      if (!obj(a[w].levels)) a[w].levels = {};
      a[w].levels[id] = { stars: Math.max(prev.stars || 0, result.stars), best: Math.max(prev.best || 0, result.score), done: true };
    });
    Progression.addXP(25, 'ascended'); // Profile.XP.ascendedLevel
    EventBus.emit('endgame:ascendedLevel', { worldId: w, levelId: id, stars: result.stars, firstClear: first });
    if (first && Endgame.ascended(w).complete) EventBus.emit('endgame:ascendedComplete', { worldId: w });
  },
  nav(data, outcome) {
    const w = Number(data.worldId);
    const exit = { scene: 'EndgameHub', data: { worldId: w, ascended: true }, label: 'Endgame' };
    const retry = { scene: 'Game', data: { worldId: w, levelIndex: data.levelIndex, ascended: true } };
    let next = null;
    if (outcome === 'win') {
      const idx = ascendedIndices(w);
      const at = idx.indexOf(Number(data.levelIndex));
      if (at >= 0 && at + 1 < idx.length) next = { scene: 'Game', data: { worldId: w, levelIndex: idx[at + 1], ascended: true } };
    }
    return { exit, retry, next };
  },
});

// ---------------------------------------------------------------------------
// Modo 'lair': guarida de un jefe adicional. run = {bossId, variant?}. Récords en save.endgame.bossLairs[bossId].
// ---------------------------------------------------------------------------
Modes.register('lair', {
  label: 'Guarida de jefe',
  buildLevel: (data) => getLairLevel((data.run || {}).bossId, { variant: (data.run || {}).variant }),
  firstClear: (data) => !((sec().bossLairs[(data.run || {}).bossId] || {}).wins > 0),
  onWin(result) {
    const bossId = (result.run || {}).bossId;
    if (!bossId) return;
    const prev = sec().bossLairs[bossId] || {};
    const first = !(prev.wins > 0);
    const t = result.timeMs || 0;
    SaveManager.update((s) => {
      sec(s).bossLairs[bossId] = { wins: (prev.wins || 0) + 1, bestTime: t > 0 && (!prev.bestTime || t < prev.bestTime) ? t : prev.bestTime || 0 };
    });
    result.isNewBest = t > 0 && (!prev.bestTime || t < prev.bestTime);
    result.extra.lair = { bossId, timeMs: t, first, bestTime: sec().bossLairs[bossId].bestTime };
    Progression.addXP(60, 'lair'); // Profile.XP.bossLair
    EventBus.emit('endgame:lairWin', { bossId, timeMs: t, first, variant: (result.run || {}).variant || 'normal' });
  },
  nav(data) {
    return { exit: { scene: 'EndgameHub', data: { lair: (data.run || {}).bossId }, label: 'Endgame' }, retry: { scene: 'Game', data: { mode: 'lair', run: data.run } }, next: null };
  },
});

// QA (agente endgame-hub): ganchos sin tocar main.js
EventBus.on('qa:ready', (MB) =>
  Object.assign(MB, {
    /** Estado del mapa del endgame (escena activa) | null */
    hub: () => {
      const sc = MB.game && MB.game.scene.getScene('EndgameHub');
      return sc && sc.sys.isActive() && sc.hubState ? sc.hubState() : null;
    },
    /** Cinemática o celebración del endgame: 'unlock' | 'world' (worldId) | 'credits' | 'collection' */
    gotoCinema: (kind = 'unlock', worldId = 0) => MB.goto('EndgameCinema', { kind, worldId }),
    endgameCollection: () => Endgame.collection(),
    claimEndgameCollection: () => Endgame.claimCollection(),
  }),
);

export default Endgame;
export { Endgame };
