// RANGOS DE ENDGAME (4.0, petición §13). Dueño: agente `profile-ranks`. Catálogo: data/profile.js → RANKS.
//
// Ocho rangos (Bronce … Leyenda Suprema). Cada uno pide una lista de OBJETIVOS de tres tipos —habilidad, constancia
// y aprendizaje— que se leen del guardado (METRICS): nunca «horas de juego». Se sube de uno en uno, en orden, y un
// rango conseguido no se pierde aunque una medida baje (p. ej. la precisión).
//
//   Ranks.init()                          oyentes (idempotente); lo llama Profile.init
//   Ranks.metrics() → {c2Stars, ascStars, worlds2, ascWorlds, lairs, tower, survival, legendary, mastered, accuracy,
//                      answers, streak, days}
//   Ranks.list() → [{…rank, index, reached, current, next, complete, done, total, frac,
//                    objectives: [{kind, metric, target, text, value, done, frac}]}]
//   Ranks.current() → rango alcanzado | null     ·   Ranks.next() → siguiente rango (con objetivos) | null
//   Ranks.check({silent}) → [ids de rangos recién alcanzados]     (sube todos los que ya se cumplan, en orden)
//   Ranks.promote(id, {silent}) → bool     sube a ese rango y entrega las recompensas pendientes hasta él
//   Ranks.pendingCelebration() → rango | null   ·   Ranks.markCelebrated()      (la fiesta se ve en el Perfil)
// Recompensas al subir (RANKS[i].reward): monedas, gemas y cosméticos (aquí); marco y títulos (Profile.check, con su
// condición `auto: {type: 'rank'}`); cofre (progression/index.js al oír 'profile:rank').
// Guardado: save.endgame.rank = { id, claimed: {[rankId]: ts}, seen: rankId (última fiesta vista) }.
// Eventos: 'profile:rank' {id, prev} (lo emite Profile.setRank) · 'rank:up' {id, index, reward}.
// QA (window.__MB): Ranks, ranks(), rankCheck(), saveEdit(ruta, valor) (edita el guardado: 'math.bestStreak', 20).

import SaveManager, { dayKey } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import AudioManager from '../core/AudioManager.js';
import { RANKS, getRank, rankIndex } from '../data/profile.js';
import { LEGENDARY_CHALLENGES, legendaryState } from '../data/legendary.js';
import { ENDGAME_WORLD_IDS } from '../data/worlds.js';
import { own, getCosmetic } from '../data/cosmetics.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import Progression from './Progression.js';
import Endgame from './Endgame.js';
import { Overlay } from '../scenes/OverlayScene.js';

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** Respuestas mínimas para que la precisión cuente (con tres respuestas no vale presumir de un 100 %) */
export const ACCURACY_MIN_ANSWERS = 100;

function sec(s = SaveManager.get()) {
  if (!obj(s.endgame)) s.endgame = {};
  if (!obj(s.endgame.rank)) s.endgame.rank = { id: '', claimed: {} };
  if (!obj(s.endgame.rank.claimed)) s.endgame.rank.claimed = {};
  if (typeof s.endgame.rank.id !== 'string') s.endgame.rank.id = '';
  return s.endgame.rank;
}

/** Medidas que usan los objetivos. Cada una: (guardado) → número. */
export const METRICS = {
  c2Stars: () => SaveManager.campaign2Stars(),
  ascStars: () => SaveManager.ascendedStars(),
  worlds2: () => ENDGAME_WORLD_IDS.filter((w) => isWorldComplete(w)).length,
  ascWorlds: () => ENDGAME_WORLD_IDS.filter((w) => Endgame.ascended(w).complete).length,
  lairs: (s) => Object.values((s.endgame || {}).bossLairs || {}).filter((l) => l && l.wins > 0).length,
  tower: (s) => ((s.endgame || {}).tower || {}).bestFloor || 0,
  survival: (s) => ((s.endgame || {}).survival || {}).bestWave || 0,
  legendary: (s) => LEGENDARY_CHALLENGES.filter((c) => legendaryState(c, s).done).length,
  mastered: (s) => Object.keys((s.math || {}).mastered || {}).length,
  answers: (s) => Object.values((s.math || {}).byTable || {}).reduce((n, t) => n + ((t && t.c) || 0) + ((t && t.w) || 0), 0),
  accuracy: (s) => {
    let c = 0;
    let w = 0;
    for (const t of Object.values((s.math || {}).byTable || {})) {
      c += (t && t.c) || 0;
      w += (t && t.w) || 0;
    }
    return c + w >= ACCURACY_MIN_ANSWERS ? Math.floor((100 * c) / (c + w)) : 0;
  },
  streak: (s) => Math.max((s.math || {}).bestStreak || 0, (((s.achievements || {}).counters || {}).bestStreak) || 0),
  days: (s) => Math.max(Object.keys((s.math || {}).days || {}).length, Object.keys((s.profile || {}).days || {}).length),
};

let initialized = false;
let checking = false;

const Ranks = {
  METRICS,
  ACCURACY_MIN_ANSWERS,

  init() {
    if (initialized) return this;
    initialized = true;
    sec();
    this.touchDay();
    const recheck = () => setTimeout(() => this.check(), 30);
    ['level:complete', 'boss:defeated', 'tower:floor', 'tower:end', 'survival:wave', 'survival:end', 'album:mastered', 'endgame:worldComplete', 'endgame:ascendedLevel', 'endgame:lairWin', 'legendary:completed', 'endgame:unlocked'].forEach((ev) => EventBus.on(ev, recheck));
    EventBus.on('level:complete', () => this.touchDay());
    EventBus.on('level:fail', () => this.touchDay());
    setTimeout(() => this.check({ silent: true }), 1400);
    return this;
  },

  /** Constancia: apunta el día de hoy como «día jugado» (save.profile.days, máx. 400 días) */
  touchDay() {
    const key = dayKey(Date.now());
    const s = SaveManager.get();
    if (obj(s.profile) && obj(s.profile.days) && s.profile.days[key]) return;
    SaveManager.update((sv) => {
      if (!obj(sv.profile)) return;
      if (!obj(sv.profile.days)) sv.profile.days = {};
      sv.profile.days[key] = 1;
      const keys = Object.keys(sv.profile.days).sort();
      while (keys.length > 400) delete sv.profile.days[keys.shift()];
    });
  },

  metrics() {
    const s = SaveManager.get();
    const out = {};
    for (const [k, fn] of Object.entries(METRICS)) {
      try {
        out[k] = Number(fn(s)) || 0;
      } catch (e) {
        out[k] = 0;
      }
    }
    return out;
  },

  /** ¿Los rangos están abiertos? (son del endgame: se abren al completar la aventura principal) */
  isOpen() {
    return Endgame.isUnlocked() || !!(SaveManager.get().endgame || {}).unlockAll;
  },

  list() {
    const m = this.metrics();
    const cur = rankIndex(sec().id);
    return RANKS.map((r, index) => {
      const reached = index <= cur;
      const objectives = r.objectives.map((o) => {
        const value = m[o.metric] || 0;
        const done = reached || value >= o.target;
        return { ...o, value: Math.min(value, o.target), raw: value, done, frac: done ? 1 : Math.max(0, Math.min(1, value / o.target)) };
      });
      const done = objectives.filter((o) => o.done).length;
      return { ...r, index, reached, current: index === cur, next: index === cur + 1, objectives, done, total: objectives.length, complete: done === objectives.length, frac: objectives.reduce((n, o) => n + o.frac, 0) / objectives.length, claimedAt: sec().claimed[r.id] || 0 };
    });
  },

  current() {
    return getRank(sec().id) || null;
  },
  next() {
    return this.list().find((r) => r.next) || null;
  },

  /** Texto de las recompensas de un rango (para la pantalla): [{icon, text}] */
  rewardList(rank) {
    const r = (rank && rank.reward) || {};
    const out = [];
    if (rank.frame) out.push({ icon: rank.frame, text: 'Marco de perfil' });
    for (const t of r.titles || []) out.push({ icon: 'icon_title_scroll', text: 'Título nuevo', title: t });
    for (const c of r.cosmetics || []) {
      const it = getCosmetic(c);
      out.push({ icon: (it && (it.texture || it.icon)) || 'icon_laurel', text: it ? it.name : 'Cosmético exclusivo', cosmetic: c });
    }
    if (r.chest) out.push({ icon: `chest_${r.chest}_closed`, text: { wood: 'Cofre de madera', silver: 'Cofre de plata', gold: 'Cofre de oro', epic: 'Cofre épico', legend: 'Cofre legendario' }[r.chest] || 'Cofre' });
    if (r.coins) out.push({ icon: 'icon_coin', text: `${r.coins} monedas` });
    if (r.gems) out.push({ icon: 'icon_gem', text: `${r.gems} gemas` });
    return out;
  },

  /** Entrega (una sola vez) las recompensas propias de un rango: monedas, gemas y cosméticos */
  payReward(rank) {
    const st = sec();
    if (st.claimed[rank.id]) return false;
    SaveManager.update((s) => (sec(s).claimed[rank.id] = Date.now()));
    const r = rank.reward || {};
    if (r.coins) Progression.addCoins(r.coins, 'rank');
    if (r.gems) Progression.addGems(r.gems, 'rank');
    for (const c of r.cosmetics || []) {
      try {
        if (getCosmetic(c)) own(c);
      } catch (e) {
        console.warn('[Ranks] cosmético de rango', c, e);
      }
    }
    return true;
  },

  /** Sube al rango `id` (y paga los anteriores que faltaran). No baja nunca. */
  promote(id, { silent = false, profile = null } = {}) {
    const to = rankIndex(id);
    const from = rankIndex(sec().id);
    if (to < 0 || to <= from) return false;
    const P = profile || Ranks.profile;
    for (let i = 0; i <= to; i++) this.payReward(RANKS[i]);
    if (P) P.setRank(id);
    else SaveManager.update((s) => (sec(s).id = id));
    const rank = RANKS[to];
    EventBus.emit('rank:up', { id, index: to, reward: rank.reward || {} });
    if (P) P.check({ silent: true }); // marco y títulos del rango (la fiesta del Perfil ya los enseña)
    if (!silent && !Progression.quiet) {
      AudioManager.play('pf_rankup', { intensity: 1 });
      Overlay.notify({ kind: 'rank', title: '¡Nuevo rango!', text: `Rango ${rank.name}: mira tus premios en el Perfil`, icon: rank.texture, color: rank.color });
    }
    return true;
  },

  /** Sube todos los rangos cuyos objetivos ya se cumplen (de uno en uno, en orden) */
  check({ silent = false } = {}) {
    if (checking || !this.isOpen()) return [];
    checking = true;
    const out = [];
    try {
      for (let guard = 0; guard < RANKS.length; guard++) {
        const nx = this.next();
        if (!nx || !nx.complete) break;
        if (!this.promote(nx.id, { silent })) break;
        out.push(nx.id);
      }
      // un rango puesto a mano (QA / versiones anteriores) también cobra sus recompensas
      const cur = rankIndex(sec().id);
      for (let i = 0; i <= cur; i++) this.payReward(RANKS[i]);
    } finally {
      checking = false;
    }
    return out;
  },

  /** Rango alcanzado cuya fiesta aún no se ha visto en el Perfil */
  pendingCelebration() {
    const st = sec();
    return st.id && st.seen !== st.id ? getRank(st.id) : null;
  },
  markCelebrated() {
    const st = sec();
    if (st.seen !== st.id) SaveManager.update((s) => (sec(s).seen = sec(s).id));
  },

  state() {
    const st = sec();
    return { id: st.id, claimed: { ...st.claimed }, seen: st.seen || '', open: this.isOpen(), metrics: this.metrics(), ranks: this.list().map((r) => ({ id: r.id, reached: r.reached, next: r.next, complete: r.complete, done: r.done, total: r.total, objectives: r.objectives.map((o) => ({ metric: o.metric, kind: o.kind, target: o.target, value: o.raw, done: o.done })) })) };
  },
};

EventBus.on('qa:ready', (MB) =>
  Object.assign(MB, {
    Ranks,
    ranks: () => Ranks.state(),
    rankCheck: () => Ranks.check(),
    /** Edita el guardado por ruta: saveEdit('endgame.tower.bestFloor', 12). Solo QA. */
    saveEdit(path, value) {
      SaveManager.update((s) => {
        const keys = String(path).split('.');
        let o = s;
        for (let i = 0; i < keys.length - 1; i++) {
          if (!obj(o[keys[i]])) o[keys[i]] = {};
          o = o[keys[i]];
        }
        o[keys[keys.length - 1]] = value;
      });
      return true;
    },
    saveGet(path) {
      let o = SaveManager.get();
      for (const k of String(path).split('.')) o = o == null ? undefined : o[k];
      return o === undefined ? null : JSON.parse(JSON.stringify(o));
    },
  }),
);

export default Ranks;
export { Ranks };
