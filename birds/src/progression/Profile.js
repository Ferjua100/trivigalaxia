// PERFIL (4.0). [web] El nombre, el nivel, los títulos, los marcos y el avatar son los de la cuenta, y su pantalla es la de la web. Aquí se queda lo que usa el juego:
//   Favoritos: favorites() · isFavorite(id) · toggleFavorite(id) → bool (máx. MAX_FAVORITES)
//   Conjuntos: loadouts() · saveLoadout(i | null, {name, bird, slots?}) → índice (slots por defecto = lo equipado ahora) ·
//              applyLoadout(i) → bool · deleteLoadout(i) · MAX_LOADOUTS
//   Alas:      rank() → def | null · setRank(id) → bool (lo decide progression/Ranks.js con sus objetivos)
//   meets(auto) → ¿se cumple? (marcos de los jefes finales, en el Álbum)     ·   stats() → lo jugado, en números
//   Ranks / Legendary: accesos a los otros dos núcleos
// Eventos: 'profile:rank' {id, prev} · 'profile:changed' {field}

import SaveManager, { defaultProfile } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { BIRDS } from '../data/birds.js';
import { RANKS, getRank } from '../data/profile.js';
import { equippedFor, equipSet, COSMETICS, isOwned, SLOTS } from '../data/cosmetics.js';
import { ENDGAME_WORLD_IDS } from '../data/worlds.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import { ensureSchema } from './Progression.js';
import Ranks from './Ranks.js';
import Legendary from './Legendary.js';
import Endgame from './Endgame.js';
import { LEGENDARY_CHALLENGES, legendaryState } from '../data/legendary.js';
import { rankIndex } from '../data/profile.js';

export const MAX_FAVORITES = 3;
export const MAX_LOADOUTS = 6;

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
  return sec(s);
}

function counters() {
  return (SaveManager.get().achievements || {}).counters || {};
}

let initialized = false;

const Profile = {
  MAX_FAVORITES,
  MAX_LOADOUTS,
  Ranks,
  Legendary,

  init() {
    if (initialized) return this;
    initialized = true;
    sync();
    Ranks.profile = this;
    Ranks.init();
    Legendary.init();
    EventBus.on('settings:changed', () => sync());
    return this;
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
    };
  },

  // ---- avatar y favoritos --------------------------------------------------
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
  /** Estado completo para QA (__MB.profile()) */
  state() {
    return { stats: this.stats(), save: JSON.parse(JSON.stringify(sec())), ranks: RANKS.map((r) => r.id) };
  },
};

export default Profile;
export { Profile };
