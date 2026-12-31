// NÚCLEO DE PERFIL 4.0 (docs/V4_SPEC.md §8). Fundación + agente `profile-ranks` (rangos: progression/Ranks.js;
// desafíos legendarios: progression/Legendary.js; los dos se inician desde Profile.init). Guardado: save.profile (+ save.player para XP/nivel, que ya existían).
//
// EXPERIENCIA. La fuente de verdad sigue siendo save.player.{xp, level, totalXp} (Progression.addXP, que ya recibe
// XP por acierto, gremlin, nivel, estrella nueva, jefe y mundo). save.profile.{xp, level} es una COPIA sincronizada.
//   Curva: para pasar del nivel L al L+1 hacen falta  100 + 50 × (L − 1)  puntos (100, 150, 200…).
//   Cada subida da monedas (30 + 10 × nivel), gemas (1; 5 cada 5 niveles) y cofre (madera cada 3 niveles, oro cada 6).
//   XP por acción (Profile.XP): acierto 5 (+2 si es en menos de 3 s) · gremlin 2 · nivel superado 15 · estrella nueva 20 ·
//   jefe 40 · mundo 100 · variante vencida: élite 6, legendaria 12, ascendida 10 · nivel ascendido 25 · piso de la Torre 12
//   (+10 cada 5) · oleada de supervivencia 8 · guarida de jefe 60 · desafío legendario 80 · cofre abierto 10-100.
//   Profile.addXp(n | 'idDeFuente', motivo) → niveles alcanzados.
//
// API
//   Profile.init(game)                         oyentes (idempotente)
//   Profile.summary() → {name, level, xp, xpNeeded, xpFrac, totalXp, title, titleName, avatar, frame, rank, favorites}
//   Profile.stats() → {levelsDone, stars, campaign2Stars, ascendedStars, secretsDone, kills, bosses, correct, accuracy,
//                      bestStreak, cosmetics, birds, chestsOpened, towerBest, survivalBest, worldsDone, worlds2Done}
//   Títulos:  titles() → [{…def, owned, ts, equipped}] · hasTitle(id) · grantTitle(id, {silent}) → bool · equipTitle(id | '')
//   Marcos:   frames() · hasFrame(id) · grantFrame(id, {silent}) → bool · equipFrame(id | '')
//   Avatar:   setAvatar(birdId) → bool (pájaro desbloqueado)
//   Favoritos: favorites() · isFavorite(id) · toggleFavorite(id) → bool (máx. MAX_FAVORITES)
//   Conjuntos: loadouts() · saveLoadout(i | null, {name, bird, slots?}) → índice (slots por defecto = lo equipado ahora) ·
//              applyLoadout(i) → bool · deleteLoadout(i) · MAX_LOADOUTS
//   Rango:    rank() → def | null · setRank(id) → bool (lo decide el agente profile-ranks con sus objetivos)
//   check() → concede los títulos/marcos `auto` ya cumplidos → ids nuevos
//   records() → {bestScore, bestScoreLevel, bestStreak, towerBest, towerTime, survivalBest, lairBest: {id, time} | null,
//                legendaryDone, legendaryTotal, collectionsDone, collectionsTotal, daysPlayed}
//   pendingLevelUp() → {from, to} | null · markLevelSeen()        fiesta de subida de nivel (se ve en el Perfil)
//   Ranks / Legendary: accesos a los otros dos núcleos del agente profile-ranks
// Eventos: 'profile:xp' {xp, level, delta, reason} · 'profile:title' {id, action: 'granted'|'equipped'} ·
//   'profile:frame' {id, action} · 'profile:rank' {id, prev} · 'profile:changed' {field}

import SaveManager, { defaultProfile } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { BIRDS } from '../data/birds.js';
import { TITLES, FRAMES, RANKS, getTitle, getFrame, getRank } from '../data/profile.js';
import { equippedFor, equipSet, COSMETICS, isOwned, SLOTS } from '../data/cosmetics.js';
import { ENDGAME_WORLD_IDS } from '../data/worlds.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import Progression, { XP as BASE_XP, xpForLevel, ensureSchema } from './Progression.js';
import { Overlay } from '../scenes/OverlayScene.js';
import Ranks from './Ranks.js';
import Legendary from './Legendary.js';
import Endgame from './Endgame.js';
import Collections from './Collections.js';
import { COLLECTION_REWARDS } from '../data/collections.js';
import { LEGENDARY_CHALLENGES, legendaryState } from '../data/legendary.js';
import { rankIndex } from '../data/profile.js';

export const MAX_FAVORITES = 3;
export const MAX_LOADOUTS = 6;

/** XP por acción. Las siete primeras ya las suma progression/index.js; el resto las piden los modos 4.0. */
export const XP = {
  ...BASE_XP,
  variant_elite: 6,
  variant_legendary: 12,
  variant_ascended: 10,
  ascendedLevel: 25,
  towerFloor: 12,
  towerMilestone: 10,
  survivalWave: 8,
  bossLair: 60,
  legendaryChallenge: 80,
};

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function sec(s = SaveManager.get()) {
  if (!obj(s.profile)) s.profile = defaultProfile();
  const p = s.profile;
  const def = defaultProfile();
  for (const [k, v] of Object.entries(def)) {
    if (Array.isArray(v) ? !Array.isArray(p[k]) : obj(v) ? !obj(p[k]) : typeof p[k] !== typeof v) p[k] = v;
  }
  return p;
}

function sync() {
  const s = ensureSchema();
  const p = sec(s);
  p.xp = s.player.xp;
  p.level = s.player.level;
  return p;
}

function counters() {
  return (SaveManager.get().achievements || {}).counters || {};
}

let initialized = false;

const Profile = {
  XP,
  MAX_FAVORITES,
  MAX_LOADOUTS,
  xpForLevel,
  Ranks,
  Legendary,

  init() {
    if (initialized) return this;
    initialized = true;
    const p0 = sync();
    // la fiesta de subida de nivel del Perfil empieza a contar desde el nivel que ya se tenía
    if (!Number.isFinite(p0.seenLevel)) SaveManager.update((s) => (sec(s).seenLevel = s.player.level || 1));
    Ranks.profile = this;
    Ranks.init();
    Legendary.init();
    EventBus.on('xp:changed', (ev = {}) => {
      const p = sync();
      EventBus.emit('profile:xp', { xp: p.xp, level: p.level, delta: ev.delta || 0, reason: ev.reason || '' });
    });
    // XP extra por vencer variantes (los gremlins normales ya dan XP en progression/index.js)
    EventBus.on('enemy:killed', (ev = {}) => {
      const n = XP[`variant_${ev.variant}`];
      if (n) Progression.addXP(n, 'variant');
    });
    const recheck = () => setTimeout(() => this.check(), 0);
    ['boss:defeated', 'level:complete', 'cosmetic:owned', 'chest:opened', 'tower:floor', 'tower:end', 'survival:wave', 'survival:end', 'album:mastered', 'endgame:worldComplete', 'endgame:lairWin', 'endgame:ascendedComplete', 'legendary:completed', 'profile:rank'].forEach((ev) => EventBus.on(ev, recheck));
    EventBus.on('settings:changed', () => sync());
    setTimeout(() => this.check({ silent: true }), 1200);
    return this;
  },

  // ---- experiencia ---------------------------------------------------------
  /** Suma XP (número o id de Profile.XP). Devuelve los niveles alcanzados. */
  addXp(n, reason = '') {
    const amount = typeof n === 'string' ? XP[n] || 0 : Number(n) || 0;
    if (!(amount > 0)) return [];
    const ups = Progression.addXP(Math.round(amount), reason || (typeof n === 'string' ? n : 'profile'));
    sync();
    return ups;
  },

  summary() {
    const s = ensureSchema();
    const p = sync();
    const need = xpForLevel(s.player.level);
    const t = getTitle(p.title);
    return {
      name: (s.settings && s.settings.playerName) || s.player.name || 'Jugador',
      level: s.player.level,
      xp: s.player.xp,
      xpNeeded: need,
      xpFrac: Math.min(1, s.player.xp / need),
      totalXp: s.player.totalXp || 0,
      title: p.title,
      titleName: t ? t.name : '',
      avatar: p.avatar,
      frame: p.frame,
      rank: ((s.endgame || {}).rank || {}).id || '',
      favorites: p.favorites.slice(),
      loadouts: p.loadouts.length,
    };
  },

  stats() {
    const s = SaveManager.get();
    const c = counters();
    const lv = Object.values(s.progress.levels || {});
    const eg = s.endgame || {};
    const al = s.album || {};
    const correct = c.correct || 0;
    const answered = (s.math && s.math.operations) || correct;
    const wrong = Math.max(0, answered - correct);
    return {
      levelsDone: lv.filter((l) => l && l.done).length,
      stars: SaveManager.campaignStars(),
      campaign2Stars: SaveManager.campaign2Stars(),
      ascendedStars: SaveManager.ascendedStars(),
      secretsDone: Object.keys((s.secretLevels || {}).completed || {}).length,
      kills: c.kills || 0,
      bosses: c.bosses || 0,
      bossKinds: Object.keys(al.bossWins || {}).length,
      correct,
      accuracy: correct + wrong > 0 ? correct / (correct + wrong) : 0,
      bestStreak: Math.max((s.math || {}).bestStreak || 0, c.bestStreak || 0),
      cosmetics: COSMETICS.filter((x) => isOwned(x.id)).length,
      cosmeticsTotal: COSMETICS.length,
      birds: (s.birds.unlocked || []).length,
      birdsTotal: BIRDS.length,
      chestsOpened: c.chestsOpened || 0,
      towerBest: (eg.tower || {}).bestFloor || 0,
      survivalBest: (eg.survival || {}).bestWave || 0,
      worldsDone: ((s.progression || {}).worldsDone || []).length,
      worlds2Done: ENDGAME_WORLD_IDS.filter((w) => isWorldComplete(w)).length,
      titles: Object.keys(sec(s).titles).length,
      frames: Object.keys(sec(s).frames).length,
      titlesTotal: TITLES.length,
      framesTotal: FRAMES.length,
    };
  },

  /** Récords y colecciones para el Perfil */
  records() {
    const s = SaveManager.get();
    const eg = s.endgame || {};
    let bestScore = 0;
    let bestScoreLevel = '';
    for (const [id, l] of Object.entries(s.progress.levels || {})) {
      if (l && l.best > bestScore) {
        bestScore = l.best;
        bestScoreLevel = id;
      }
    }
    for (const w of Object.values(eg.ascended || {})) {
      for (const [id, l] of Object.entries((w && w.levels) || {})) {
        if (l && l.best > bestScore) {
          bestScore = l.best;
          bestScoreLevel = `${id} ascendido`;
        }
      }
    }
    let lairBest = null;
    for (const [id, l] of Object.entries(eg.bossLairs || {})) if (l && l.bestTime > 0 && (!lairBest || l.bestTime < lairBest.time)) lairBest = { id, time: l.bestTime };
    let collectionsDone = 0;
    let collectionsTotal = 0;
    try {
      collectionsTotal = COLLECTION_REWARDS.length;
      collectionsDone = COLLECTION_REWARDS.filter((r) => Collections.goalProgress(r).done).length;
    } catch (e) {
      /* colecciones en obras (agente album) */
    }
    // colecciones nuevas del álbum 4.0 ya reclamadas que no estén en la lista clásica
    const extra = Object.keys((s.album || {}).claimed || {}).filter((id) => !COLLECTION_REWARDS.some((r) => r.id === id)).length;
    return {
      bestScore,
      bestScoreLevel,
      bestStreak: Math.max((s.math || {}).bestStreak || 0, counters().bestStreak || 0),
      towerBest: (eg.tower || {}).bestFloor || 0,
      towerTime: (eg.tower || {}).bestTime || 0,
      survivalBest: (eg.survival || {}).bestWave || 0,
      lairBest,
      legendaryDone: LEGENDARY_CHALLENGES.filter((c) => legendaryState(c, s).done).length,
      legendaryTotal: LEGENDARY_CHALLENGES.length,
      collectionsDone: collectionsDone + extra,
      collectionsTotal: collectionsTotal + extra,
      daysPlayed: Ranks.metrics().days,
    };
  },

  /** Subida de nivel que aún no se ha celebrado en el Perfil */
  pendingLevelUp() {
    const s = ensureSchema();
    const seen = Number(sec(s).seenLevel) || 1;
    return s.player.level > seen ? { from: seen, to: s.player.level } : null;
  },
  markLevelSeen() {
    const lv = ensureSchema().player.level;
    if (sec().seenLevel !== lv) SaveManager.update((s) => (sec(s).seenLevel = lv));
  },

  // ---- títulos -------------------------------------------------------------
  titles() {
    const p = sec();
    return TITLES.map((t) => ({ ...t, owned: !!p.titles[t.id], ts: p.titles[t.id] || 0, equipped: p.title === t.id }));
  },
  hasTitle(id) {
    return !!sec().titles[id];
  },
  grantTitle(id, { silent = false } = {}) {
    const def = getTitle(id);
    if (!def || this.hasTitle(id)) return false;
    SaveManager.update((s) => (sec(s).titles[id] = Date.now()));
    EventBus.emit('profile:title', { id, action: 'granted' });
    if (!silent && !Progression.quiet) Overlay.notify({ kind: 'title', title: '¡Nuevo título!', text: def.name, icon: 'icon_title_scroll' });
    return true;
  },
  equipTitle(id) {
    if (id && !this.hasTitle(id)) return false;
    SaveManager.update((s) => (sec(s).title = id || ''));
    EventBus.emit('profile:title', { id: id || '', action: 'equipped' });
    EventBus.emit('profile:changed', { field: 'title' });
    return true;
  },

  // ---- marcos --------------------------------------------------------------
  frames() {
    const p = sec();
    return FRAMES.map((f) => ({ ...f, owned: !!p.frames[f.id], ts: p.frames[f.id] || 0, equipped: p.frame === f.id }));
  },
  hasFrame(id) {
    return !!sec().frames[id];
  },
  grantFrame(id, { silent = false } = {}) {
    const def = getFrame(id);
    if (!def || this.hasFrame(id)) return false;
    SaveManager.update((s) => (sec(s).frames[id] = Date.now()));
    EventBus.emit('profile:frame', { id, action: 'granted' });
    if (!silent && !Progression.quiet) Overlay.notify({ kind: 'frame', title: '¡Nuevo marco!', text: def.name, icon: id });
    return true;
  },
  equipFrame(id) {
    if (id && !this.hasFrame(id)) return false;
    SaveManager.update((s) => (sec(s).frame = id || ''));
    EventBus.emit('profile:frame', { id: id || '', action: 'equipped' });
    EventBus.emit('profile:changed', { field: 'frame' });
    return true;
  },

  // ---- avatar y favoritos --------------------------------------------------
  setAvatar(birdId) {
    if (!(SaveManager.get().birds.unlocked || []).includes(birdId)) return false;
    SaveManager.update((s) => (sec(s).avatar = birdId));
    EventBus.emit('profile:changed', { field: 'avatar' });
    return true;
  },
  favorites() {
    return sec().favorites.slice();
  },
  isFavorite(birdId) {
    return sec().favorites.includes(birdId);
  },
  /** Marca / desmarca un pájaro favorito. Devuelve si queda marcado. Con el cupo lleno, sale el más antiguo. */
  toggleFavorite(birdId) {
    if (!(SaveManager.get().birds.unlocked || []).includes(birdId)) return false;
    let on = false;
    SaveManager.update((s) => {
      const p = sec(s);
      const i = p.favorites.indexOf(birdId);
      if (i >= 0) p.favorites.splice(i, 1);
      else {
        p.favorites.push(birdId);
        if (p.favorites.length > MAX_FAVORITES) p.favorites.shift();
        on = true;
      }
    });
    EventBus.emit('profile:changed', { field: 'favorites' });
    return on;
  },

  // ---- conjuntos (configuraciones guardadas del vestidor) ----------------------
  loadouts() {
    return JSON.parse(JSON.stringify(sec().loadouts));
  },
  saveLoadout(index, { name, bird, slots } = {}) {
    if (!bird) return -1;
    const eq = slots || equippedFor(bird);
    const clean = {};
    for (const k of SLOTS) clean[k] = eq[k] || null;
    let at = -1;
    SaveManager.update((s) => {
      const p = sec(s);
      at = Number.isInteger(index) && index >= 0 && index < p.loadouts.length ? index : p.loadouts.length;
      if (at >= MAX_LOADOUTS) {
        at = -1;
        return;
      }
      p.loadouts[at] = { name: String(name || `Conjunto ${at + 1}`).slice(0, 24), bird, slots: clean };
    });
    if (at >= 0) EventBus.emit('profile:changed', { field: 'loadouts' });
    return at;
  },
  applyLoadout(index) {
    const l = sec().loadouts[index];
    if (!l || !(SaveManager.get().birds.unlocked || []).includes(l.bird)) return false;
    equipSet(l.bird, l.slots || {});
    EventBus.emit('profile:changed', { field: 'loadout', index });
    return true;
  },
  deleteLoadout(index) {
    let ok = false;
    SaveManager.update((s) => {
      const p = sec(s);
      if (index >= 0 && index < p.loadouts.length) {
        p.loadouts.splice(index, 1);
        ok = true;
      }
    });
    if (ok) EventBus.emit('profile:changed', { field: 'loadouts' });
    return ok;
  },

  // ---- rango de endgame ------------------------------------------------------
  rank() {
    return getRank(((SaveManager.get().endgame || {}).rank || {}).id) || null;
  },
  setRank(id) {
    if (id && !getRank(id)) return false;
    const prev = ((SaveManager.get().endgame || {}).rank || {}).id || '';
    if (prev === (id || '')) return true;
    SaveManager.update((s) => {
      if (!obj(s.endgame.rank)) s.endgame.rank = { id: '', claimed: {} };
      s.endgame.rank.id = id || '';
    });
    EventBus.emit('profile:rank', { id: id || '', prev });
    return true;
  },

  // ---- títulos y marcos automáticos -----------------------------------------
  meets(auto) {
    if (!auto) return false;
    const s = SaveManager.get();
    const c = counters();
    const al = s.album || {};
    switch (auto.type) {
      case 'boss':
        return ((al.bossWins || {})[auto.bossType] || {}).wins > 0;
      case 'bosses':
        return (c.bosses || 0) >= auto.n;
      case 'counter':
        return (c[auto.key] || 0) >= auto.n;
      case 'worlds2':
        return ENDGAME_WORLD_IDS.filter((w) => isWorldComplete(w)).length >= auto.n;
      case 'tower':
        return (((s.endgame || {}).tower || {}).bestFloor || 0) >= auto.floor;
      case 'cosmetics':
        return COSMETICS.filter((x) => isOwned(x.id)).length >= auto.n;
      case 'mastered':
        return Object.keys((s.math || {}).mastered || {}).length >= auto.n;
      case 'survival':
        return (((s.endgame || {}).survival || {}).bestWave || 0) >= auto.wave;
      case 'lairs':
        return Object.values((s.endgame || {}).bossLairs || {}).filter((l) => l && l.wins > 0).length >= auto.n;
      case 'ascendedWorlds':
        return ENDGAME_WORLD_IDS.filter((w) => Endgame.ascended(w).complete).length >= auto.n;
      case 'legendary': {
        const def = LEGENDARY_CHALLENGES.find((c) => c.id === auto.id);
        return !!def && legendaryState(def, s).done;
      }
      case 'legendaryCount':
        return LEGENDARY_CHALLENGES.filter((c) => legendaryState(c, s).done).length >= auto.n;
      case 'rank': {
        const need = rankIndex(auto.id);
        return need >= 0 && rankIndex(((s.endgame || {}).rank || {}).id || '') >= need;
      }
      default:
        return false;
    }
  },
  check({ silent = false } = {}) {
    const out = [];
    for (const t of TITLES) if (t.auto && !this.hasTitle(t.id) && this.meets(t.auto) && this.grantTitle(t.id, { silent })) out.push(t.id);
    for (const f of FRAMES) if (f.auto && !this.hasFrame(f.id) && this.meets(f.auto) && this.grantFrame(f.id, { silent })) out.push(f.id);
    return out;
  },

  /** Estado completo para QA (__MB.profile()) */
  state() {
    return { summary: this.summary(), stats: this.stats(), records: this.records(), save: JSON.parse(JSON.stringify(sec())), ranks: RANKS.map((r) => r.id), pendingLevelUp: this.pendingLevelUp() };
  },
};

export default Profile;
export { Profile };
