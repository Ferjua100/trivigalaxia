// MOTOR DE NIVELES SECRETOS (3.0). Dueño final: agente "secrets". Contrato: docs/V3_SPEC.md §3.
//
// Los niveles secretos (data/levels/secret/worldN.js) NO aparecen desbloqueados: cada uno declara una
// condición `unlock` DECLARATIVA que este módulo evalúa contra el guardado. Cuando se cumple:
//   save.secretLevels.discovered[id] = timestamp  +  EventBus 'secretLevel:discovered' {id, worldId, level}
// La pantalla de descubrimiento (escena 'Discovery') se enseña una vez (save.secretLevels.seen[id]).
//
//   SecretLevels.init(game)            conecta los oyentes del EventBus (idempotente; lo llama main.js)
//   SecretLevels.evaluate(cond, save?) → boolean
//   SecretLevels.progress(cond, save?) → {done, current, target, text, parts?}   (para pistas / UI)
//   SecretLevels.check()               evalúa todos los no descubiertos → ids recién descubiertos
//   SecretLevels.discover(id, {silent}) → boolean (true si era nuevo)
//   SecretLevels.isDiscovered(id) / isCompleted(id) / stars(id) / best(id) / isSeen(id) / markSeen(id)
//   SecretLevels.pending()             ids descubiertos cuya pantalla de descubrimiento no se ha visto
//   SecretLevels.applyRewards(id, result) / complete(id, {stars, score})   (los llama GameScene al ganar)
//   SecretLevels.list(worldId?)        [{id, level, discovered, completed, stars, best, seen}]
//   SecretLevels.totalStars() / maxStars()      estrellas EXTRA (nunca obligatorias)
//   SecretLevels.state()               resumen para QA (__MB.secretState())
//   SecretLevels.registerCondition(type, {test(c, save) → bool, progress?(c, save) → {current, target, text}})
//
// Agente "secrets" (versión final):
//   SecretLevels.typeInfo(idOrLevel)   → {id, name, icon, color, dark, short}  (los 5 tipos)
//   SecretLevels.rewardItems(level)    → [{icon, text, color}]  premios de la primera vez, para pintar
//   SecretLevels.anchorLevels(cond)    → ids de niveles de campaña a los que apunta una condición
//   SecretLevels.mystery(worldId)      → {levels: {[levelId]: n}, loose: n}  marcas «aquí hay algo oculto»:
//        SOLO cuenta lo que el jugador tiene como pista desbloqueada (save.exploration.hints) y aún no ha
//        encontrado. No dice qué es ni cómo se consigue.
//   SecretLevels.afterGame(scene)      cola de descubrimiento: al salir de Victoria (o de Derrota hacia el
//        mapa) se pasa antes por la pantalla 'Discovery' con todo lo descubierto y después se sigue al
//        destino original. Se engancha sola a las escenas (init); no hay que llamarla.
//   SecretLevels.decorateVictory(scene) Victoria ESPECIAL de un nivel secreto (escenario exclusivo, rayos,
//        franja con tipo + resultado de la regla + premios de la primera vez).
//   Recompensas (level.rewards): coins, gems, fragments, cosmetic, badge, hints, legendaryChests.
//
// Momentos en que se evalúan las condiciones (todas pasan por check()):
//   al ganar un nivel ('level:complete': stars3, score, noErrors, levelDone) · al recoger un objeto
//   ('pickup:collected', 'secret:found') · al destruir una estructura con tag ('structure:destroyed') ·
//   al encontrar una entrada ('entrance:found') · al vencer un encuentro ('encounter:defeated') · en cada
//   acierto que mejora la racha ('exploration:stats') · al superar otro secreto (complete()) · al arrancar
//   (init: guardados migrados). Nunca hay niveles descubiertos de salida: sin `unlock` no se descubren.
//
// Regla: las estrellas secretas se SUMAN al total (SaveManager.totalStars) pero ningún mundo sube sus
// `requiredStars` por ellas: jamás hacen falta para avanzar en la campaña.

import SaveManager, { defaultExploration } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import AudioManager from '../core/AudioManager.js';
import { FONTS } from '../config/constants.js';
import { SECRET_LEVELS, SECRET_TYPES, secretDef } from '../data/levels/secret/index.js';
import { getBadge } from '../data/exploration.js';
import { getCosmetic } from '../data/cosmetics.js';
import { isWorldUnlocked } from '../ui/MapProgress.js';

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Secciones v3 del guardado, siempre completas (por si otro módulo las pisó) */
function sections(save = SaveManager.get()) {
  if (!obj(save.secretLevels)) save.secretLevels = {};
  const sl = save.secretLevels;
  for (const k of ['discovered', 'completed', 'stars', 'best', 'seen']) if (!obj(sl[k])) sl[k] = {};
  if (!obj(save.exploration)) save.exploration = defaultExploration();
  const ex = save.exploration;
  if (!obj(ex.stats)) ex.stats = defaultExploration().stats;
  return { sl, ex, levels: (save.progress && save.progress.levels) || {} };
}

/** Colores de cada tipo de nivel secreto (la ficha, el nodo de la selección de nivel y la Victoria) */
const TYPE_STYLE = {
  hidden: { color: 0x7e57c2, dark: 0x4a2f8f, short: 'Oculto' },
  challenge: { color: 0xff7043, dark: 0xc63f17, short: 'Desafío' },
  treasure: { color: 0xe0a100, dark: 0x9a6a00, short: 'Tesoro' },
  survival: { color: 0x3f8ee6, dark: 0x1f5aa6, short: 'Supervivencia' },
  legendary: { color: 0xd81b60, dark: 0x880e4f, short: 'Legendario' },
};

/**
 * Estadísticas de UN mundo (stats.byWorld[w]) para las condiciones `streak` y `noErrors: n`: el secreto se
 * gana jugando SU mundo, no con rachas hechas en otro. Sin `world` (o 'any') → null = estadística global.
 */
function worldStats(ex, world) {
  if (world == null || world === 'any') return null;
  const bw = obj(ex.stats.byWorld) ? ex.stats.byWorld[world] : null;
  return obj(bw) ? bw : {};
}

/** Las condiciones `streak` y `noErrors: n` de un secreto valen, por defecto, para el mundo del secreto */
function bindWorld(c, world) {
  if (!obj(c)) return;
  for (const k of ['all', 'any']) if (Array.isArray(c[k])) c[k].forEach((x) => bindWorld(x, world));
  if ((c.type === 'streak' || (c.type === 'noErrors' && !Array.isArray(c.levels))) && c.world == null) c.world = world;
}
for (const l of SECRET_LEVELS) if (Number(l.world) > 0) bindWorld(l.unlock, Number(l.world));

const listText = (ids) => (ids.length <= 1 ? ids.join('') : `${ids.slice(0, -1).join(', ')} y ${ids[ids.length - 1]}`);

// ---------------------------------------------------------------------------
// Condiciones: type → {test, progress}. progress devuelve {current, target, text}.
// ---------------------------------------------------------------------------
const CONDITIONS = {
  stars3: {
    progress(c, save) {
      const { levels } = sections(save);
      const ids = c.levels || [];
      return { current: ids.filter((id) => ((levels[id] && levels[id].stars) || 0) >= 3).length, target: ids.length, text: `Consigue 3 estrellas en ${ids.length === 1 ? 'el nivel' : 'los niveles'} ${listText(ids)}` };
    },
  },
  object: {
    progress(c, save) {
      const { ex } = sections(save);
      const sec = (save.collection && save.collection.secrets) || {};
      // vale un objeto 3.0 (exploration.objects) o un secreto 2.0 (collection.secrets)
      return { current: ex.objects[c.objectId] || sec[c.objectId] ? 1 : 0, target: 1, text: 'Encuentra un objeto oculto en un escenario' };
    },
  },
  structure: {
    progress(c, save) {
      const { ex } = sections(save);
      return { current: ex.structures[`${c.levelId}:${c.tag}`] ? 1 : 0, target: 1, text: `Destruye una estructura secundaria en el nivel ${c.levelId}` };
    },
  },
  noErrors: {
    progress(c, save) {
      const { ex } = sections(save);
      if (Array.isArray(c.levels)) {
        return { current: c.levels.filter((id) => ex.stats.cleanLevels[id]).length, target: c.levels.length, text: `Supera sin ningún fallo ${c.levels.length === 1 ? 'el nivel' : 'los niveles'} ${listText(c.levels)}` };
      }
      const n = Number(c.levels) || 1;
      const w = worldStats(ex, c.world);
      if (w) return { current: Math.min(n, w.bestCleanRun || 0), target: n, text: `Supera ${n} niveles seguidos del mundo ${c.world} sin fallar ninguna multiplicación` };
      return { current: Math.min(n, ex.stats.bestCleanRun || 0), target: n, text: `Supera ${n} niveles seguidos sin fallar ninguna multiplicación` };
    },
  },
  path: {
    progress(c, save) {
      const { ex } = sections(save);
      return { current: ex.routes[`${c.levelId}:${c.entranceId}`] ? 1 : 0, target: 1, text: `Encuentra el camino escondido del nivel ${c.levelId}` };
    },
  },
  encounter: {
    progress(c, save) {
      const { ex } = sections(save);
      const e = ex.encounters[c.encounterId];
      return { current: e && e.defeated > 0 ? 1 : 0, target: 1, text: 'Derrota a un enemigo especial' };
    },
  },
  score: {
    progress(c, save) {
      const { levels } = sections(save);
      const best = (levels[c.levelId] && levels[c.levelId].best) || 0;
      return { current: Math.min(c.min, best), target: c.min, text: `Consigue ${Number(c.min).toLocaleString('es-ES')} puntos en el nivel ${c.levelId}` };
    },
  },
  streak: {
    progress(c, save) {
      const { ex } = sections(save);
      const w = worldStats(ex, c.world);
      if (w) return { current: Math.min(c.n, w.bestStreak || 0), target: c.n, text: `Acierta ${c.n} multiplicaciones seguidas en un nivel del mundo ${c.world}` };
      return { current: Math.min(c.n, ex.stats.bestStreak || 0), target: c.n, text: `Acierta ${c.n} multiplicaciones seguidas en un nivel` };
    },
  },
  fragments: {
    progress(c, save) {
      const { ex } = sections(save);
      return { current: Math.min(c.n, ex.fragments || 0), target: c.n, text: `Reúne ${c.n} fragmentos del artefacto legendario` };
    },
  },
  levelDone: {
    progress(c, save) {
      const { levels } = sections(save);
      return { current: levels[c.levelId] && levels[c.levelId].done ? 1 : 0, target: 1, text: `Supera el nivel ${c.levelId}` };
    },
  },
  secretDone: {
    progress(c, save) {
      const { sl } = sections(save);
      return { current: sl.completed[c.secretId] ? 1 : 0, target: 1, text: 'Supera otro nivel secreto' };
    },
  },
};

const SecretLevels = {
  /** La fundación abre sola la pantalla 'Discovery' al entrar en el Mapa o en la Selección de nivel.
   *  El agente "secrets"/"map" puede ponerlo a false cuando lo integre a su manera. */
  autoDiscoveryScreen: true,
  /** INTEGRACIÓN 3.0: un secreto solo se descubre con su mundo abierto (ver check()). Solo las pruebas
   *  automáticas que juegan niveles sueltos de mundos cerrados lo apagan (window.__MB_QA_NO_WORLD_GATE). */
  worldGate: !(typeof window !== 'undefined' && window.__MB_QA_NO_WORLD_GATE),
  CONDITIONS,

  registerCondition(type, def) {
    if (type && def && (def.test || def.progress)) CONDITIONS[type] = def;
  },

  // ---- evaluación ------------------------------------------------------------
  /** Progreso de una condición (simple o compuesta) */
  progress(cond, save = SaveManager.get()) {
    if (!cond) return { done: true, current: 1, target: 1, text: '' };
    if (Array.isArray(cond.all) || Array.isArray(cond.any)) {
      const isAll = Array.isArray(cond.all);
      const parts = (isAll ? cond.all : cond.any).map((c) => this.progress(c, save));
      const doneN = parts.filter((p) => p.done).length;
      const done = parts.length > 0 && (isAll ? doneN === parts.length : doneN > 0); // lista vacía = nunca
      return { done, current: isAll ? doneN : done ? 1 : 0, target: isAll ? parts.length : 1, text: parts.map((p) => p.text).join(isAll ? ' y ' : ' o '), parts, mode: isAll ? 'all' : 'any' };
    }
    const def = CONDITIONS[cond.type];
    if (!def) return { done: false, current: 0, target: 1, text: '', unknown: true };
    let p = { current: 0, target: 1, text: '' };
    try {
      if (def.progress) p = def.progress(cond, save) || p;
      const done = def.test ? !!def.test(cond, save) : p.target > 0 && p.current >= p.target;
      return { ...p, done };
    } catch (e) {
      console.warn('[SecretLevels] condición con error', cond, e);
      return { ...p, done: false };
    }
  },

  evaluate(cond, save = SaveManager.get()) {
    return this.progress(cond, save).done;
  },

  // ---- consultas -------------------------------------------------------------
  isDiscovered(id) {
    return !!sections().sl.discovered[id];
  },
  isCompleted(id) {
    return !!sections().sl.completed[id];
  },
  isSeen(id) {
    return !!sections().sl.seen[id];
  },
  stars(id) {
    return Number(sections().sl.stars[id]) || 0;
  },
  best(id) {
    return Number(sections().sl.best[id]) || 0;
  },
  /** ¿Se puede jugar? (descubierto, o todo desbloqueado en QA) */
  isPlayable(id) {
    return !!secretDef(id) && (this.isDiscovered(id) || !!SaveManager.get().progress.unlockAll);
  },
  totalStars() {
    return SaveManager.secretStars();
  },
  maxStars() {
    return SECRET_LEVELS.length * 3;
  },
  /** Descubiertos sin pantalla de descubrimiento vista */
  pending() {
    const { sl } = sections();
    return SECRET_LEVELS.filter((l) => sl.discovered[l.id] && !sl.seen[l.id]).map((l) => l.id);
  },
  list(worldId = null) {
    const { sl } = sections();
    return SECRET_LEVELS.filter((l) => worldId == null || Number(l.world) === Number(worldId)).map((l) => ({
      id: l.id,
      level: l,
      discovered: !!sl.discovered[l.id],
      completed: !!sl.completed[l.id],
      stars: Number(sl.stars[l.id]) || 0,
      best: Number(sl.best[l.id]) || 0,
      seen: !!sl.seen[l.id],
    }));
  },
  /** Pista de un nivel sin descubrir: texto del diseñador o el generado por la condición */
  hintFor(id) {
    const l = secretDef(id);
    if (!l) return '';
    return l.hint || this.progress(l.unlock).text;
  },
  state() {
    const { sl, ex } = sections();
    return {
      total: SECRET_LEVELS.length,
      discovered: Object.keys(sl.discovered),
      completed: Object.keys(sl.completed),
      stars: { ...sl.stars },
      pending: this.pending(),
      totalStars: this.totalStars(),
      levels: SECRET_LEVELS.map((l) => ({ id: l.id, world: l.world, type: l.secretType, name: l.name, discovered: !!sl.discovered[l.id], progress: this.progress(l.unlock) })),
      stats: { ...ex.stats },
    };
  },

  // ---- cambios ---------------------------------------------------------------
  /** Marca un nivel como descubierto. Devuelve true si es nuevo. */
  discover(id, { silent = false } = {}) {
    const l = secretDef(id);
    if (!l || this.isDiscovered(id)) return false;
    SaveManager.update((s) => {
      sections(s).sl.discovered[id] = Date.now();
    });
    if (!silent) EventBus.emit('secretLevel:discovered', { id, worldId: Number(l.world), level: l });
    return true;
  },

  markSeen(id) {
    if (!secretDef(id) || this.isSeen(id)) return;
    SaveManager.update((s) => {
      sections(s).sl.seen[id] = true;
    });
  },

  /** Evalúa todos los niveles aún ocultos y descubre los que ya cumplen su condición */
  check() {
    const save = SaveManager.get();
    const { sl } = sections(save);
    const out = [];
    for (const l of SECRET_LEVELS) {
      if (sl.discovered[l.id] || !l.unlock) continue;
      // INTEGRACIÓN 3.0: un secreto solo se descubre cuando su mundo ya está abierto. Si la condición se
      // cumple antes (p. ej. un encuentro vencido en otro mundo), queda en espera y se descubre al abrirse
      // el mundo (se vuelve a evaluar en cada victoria y al arrancar). Así nada aparece antes de tiempo.
      if (this.worldGate && !isWorldUnlocked(Number(l.world))) continue;
      if (this.evaluate(l.unlock, save) && this.discover(l.id)) out.push(l.id);
    }
    return out;
  },

  /**
   * ANTES de guardar (GameScene.finishWin, antes de onWin): si es la primera vez que se supera, suma
   * las monedas de level.rewards a result.coins y anota result.extra.secret / result.rewards.
   */
  applyRewards(id, result) {
    const l = secretDef(id);
    if (!l || !result) return null;
    const firstClear = !this.isCompleted(id);
    const rw = firstClear ? l.rewards || {} : {};
    if (rw.coins) result.coins = (result.coins || 0) + rw.coins;
    if (!Array.isArray(result.rewards)) result.rewards = [];
    if (rw.cosmetic) result.rewards.push({ type: 'cosmetic', id: rw.cosmetic });
    if (!result.extra) result.extra = {};
    result.extra.secret = { id, name: l.name, secretType: l.secretType, firstClear, rewards: rw };
    return rw;
  },

  /**
   * Guarda una partida ganada en un nivel secreto (estrellas y mejor puntuación). La primera vez
   * concede el resto de level.rewards: gemas, fragmentos, cosmético e insignia.
   * Devuelve {firstClear, prevStars, isNewBest, rewards}.
   */
  complete(id, { stars = 1, score = 0 } = {}) {
    const l = secretDef(id);
    if (!l) return null;
    const { sl } = sections();
    const firstClear = !sl.completed[id];
    const prevStars = Number(sl.stars[id]) || 0;
    const isNewBest = score > (Number(sl.best[id]) || 0);
    const rw = firstClear ? l.rewards || {} : {};
    SaveManager.update((s) => {
      const sec = sections(s);
      sec.sl.discovered[id] = sec.sl.discovered[id] || Date.now();
      sec.sl.seen[id] = true;
      sec.sl.completed[id] = sec.sl.completed[id] || Date.now();
      sec.sl.stars[id] = Math.max(prevStars, stars);
      sec.sl.best[id] = Math.max(Number(sec.sl.best[id]) || 0, score);
      if (rw.gems) s.player.gems = (s.player.gems || 0) + rw.gems;
      if (rw.fragments) sec.ex.fragments = (sec.ex.fragments || 0) + rw.fragments;
      if (rw.badge && !sec.ex.badges[rw.badge]) sec.ex.badges[rw.badge] = Date.now();
      if (rw.hints) sec.ex.hintTokens = (Number(sec.ex.hintTokens) || 0) + rw.hints;
      if (rw.legendaryChests) sec.ex.legendaryChests = (Number(sec.ex.legendaryChests) || 0) + rw.legendaryChests;
      if (rw.cosmetic && s.cosmetics && Array.isArray(s.cosmetics.owned) && !s.cosmetics.owned.includes(rw.cosmetic)) s.cosmetics.owned.push(rw.cosmetic);
    });
    EventBus.emit('secretLevel:completed', { id, worldId: Number(l.world), stars, score, firstClear, rewards: rw });
    if (rw.gems) EventBus.emit('gems:changed', { gems: SaveManager.get().player.gems, delta: rw.gems });
    this.check(); // otros secretos pueden depender de este (secretDone, fragments…)
    return { firstClear, prevStars, isNewBest, rewards: rw };
  },

  // ---- presentación (agente secrets) ---------------------------------------------
  typeInfo(idOrLevel) {
    const l = typeof idOrLevel === 'string' ? secretDef(idOrLevel) : idOrLevel;
    const id = l && SECRET_TYPES[l.secretType] ? l.secretType : 'hidden';
    return { id, ...SECRET_TYPES[id], ...TYPE_STYLE[id] };
  },

  /** Premios de la primera vez, listos para pintar: [{icon, text, color}] */
  rewardItems(idOrLevel) {
    const l = typeof idOrLevel === 'string' ? secretDef(idOrLevel) : idOrLevel;
    const rw = (l && (l.rewards || l)) || {};
    const out = [];
    if (rw.coins) out.push({ icon: 'icon_coin', text: `+${rw.coins}`, label: `${rw.coins} monedas`, color: 0xd99a10 });
    if (rw.gems) out.push({ icon: 'icon_gem', text: `+${rw.gems}`, label: rw.gems === 1 ? '1 gema' : `${rw.gems} gemas`, color: 0x9c6ade });
    if (rw.fragments) out.push({ icon: 'obj_fragment', text: `+${rw.fragments}`, label: rw.fragments === 1 ? '1 fragmento del sello' : `${rw.fragments} fragmentos del sello`, color: 0x26c6b0 });
    if (rw.hints) out.push({ icon: 'icon_hint', text: `+${rw.hints}`, label: rw.hints === 1 ? '1 pista' : `${rw.hints} pistas`, color: 0xffc93c });
    if (rw.legendaryChests) out.push({ icon: 'obj_chest_gold', text: rw.legendaryChests === 1 ? '' : `×${rw.legendaryChests}`, label: rw.legendaryChests === 1 ? 'Cofre legendario' : `${rw.legendaryChests} cofres legendarios`, color: 0xb388ff });
    if (rw.badge) {
      const b = getBadge(rw.badge);
      if (b) out.push({ icon: b.icon, text: '', label: b.name, color: b.color });
    }
    if (rw.cosmetic) {
      const c = getCosmetic(rw.cosmetic);
      if (c) out.push({ icon: 'icon_cat_hat', text: '', label: c.name, color: 0x7e57c2 });
    }
    return out;
  },

  /** Niveles de campaña a los que apunta una condición (para colgar la rama o la marca misteriosa) */
  anchorLevels(cond, out = []) {
    if (!cond) return out;
    for (const c of cond.all || cond.any || []) this.anchorLevels(c, out);
    if (cond.levelId && !/-S\d+$/.test(cond.levelId)) out.push(cond.levelId);
    if (Array.isArray(cond.levels)) for (const id of cond.levels) if (typeof id === 'string' && !/-S\d+$/.test(id)) out.push(id);
    return [...new Set(out)];
  },

  /**
   * Marcas «aquí hay algo oculto» de un mundo. Solo con PISTA desbloqueada (save.exploration.hints, que
   * rellena progression/Exploration: 'level:<id>', 'route:<nivel>:<entrada>', 'object:<id>') y solo de lo
   * que aún no se ha encontrado. → {levels: {levelId: n}, loose: n} (loose = secretos de este mundo cuya
   * pista no señala ningún nivel suyo).
   */
  mystery(worldId) {
    const save = SaveManager.get();
    const { sl, ex } = sections(save);
    const hints = obj(ex.hints) ? ex.hints : {};
    const w = `${Number(worldId)}-`;
    const levels = {};
    let loose = 0;
    const mark = (id) => {
      levels[id] = (levels[id] || 0) + 1;
    };
    for (const key of Object.keys(hints)) {
      if (!hints[key]) continue;
      const i = key.indexOf(':');
      const kind = key.slice(0, i);
      const id = key.slice(i + 1);
      if (kind === 'level') {
        const l = secretDef(id);
        if (!l || sl.discovered[id] || Number(l.world) !== Number(worldId)) continue;
        const here = this.anchorLevels(l.unlock).filter((x) => x.startsWith(w));
        if (here.length) here.forEach(mark);
        else loose++;
      } else if (kind === 'route') {
        if (ex.routes[id]) continue;
        const lv = id.split(':')[0];
        if (lv.startsWith(w) && !/-S\d+$/.test(lv)) mark(lv);
      } else if (kind === 'object') {
        if (ex.objects[id] || ((save.collection && save.collection.secrets) || {})[id]) continue;
        const lv = id.split(':')[0];
        if (/^\d+-\d+$/.test(lv) && lv.startsWith(w)) mark(lv);
      }
    }
    return { levels, loose };
  },

  // ---- cola de descubrimiento y Victoria especial ---------------------------------
  /**
   * Al SALIR de la escena (Victoria / Derrota), si hay niveles recién descubiertos se pasa primero por la
   * pantalla 'Discovery' y después se sigue al destino original. Se hace interceptando scene.scene.start
   * solo mientras dure la escena (se restaura en su 'shutdown'): así no hay que tocar sus botones.
   * onlyAway = true (Derrota): «Reintentar» va directo a la partida.
   */
  afterGame(scene, { onlyAway = false } = {}) {
    const plugin = scene && scene.scene;
    if (!plugin || Object.prototype.hasOwnProperty.call(plugin, 'start')) return;
    const orig = plugin.start;
    const self = this;
    plugin.start = function start(key, data) {
      delete plugin.start;
      const ids = self.pending();
      if (ids.length && key !== 'Discovery' && !(onlyAway && key === 'Game')) return orig.call(plugin, 'Discovery', { secretIds: ids, next: { scene: key, data: data || {} } });
      return orig.call(plugin, key, data);
    };
    scene.events.once('shutdown', () => {
      if (Object.prototype.hasOwnProperty.call(plugin, 'start')) delete plugin.start;
    });
  },

  /** Aviso en Victoria/Derrota de que hay un descubrimiento esperando */
  announcePending(scene) {
    const ids = this.pending();
    if (!ids.length || !scene.add) return;
    scene.time.delayedCall(1500, () => {
      if (!scene.sys.isActive() || !this.pending().length) return;
      const n = this.pending().length;
      const W = scene.scale.width;
      const c = scene.add.container(W - 290, -60).setDepth(900);
      const txt = scene.add.text(26, 0, n === 1 ? '¡Has descubierto un nivel secreto!' : `¡Has descubierto ${n} niveles secretos!`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#FFFFFF', stroke: '#311B92', strokeThickness: 6 }).setOrigin(0.5);
      const w = txt.width + 130;
      const g = scene.add.graphics();
      g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -26, w, 64, 32);
      g.fillStyle(0x311b92, 1).fillRoundedRect(-w / 2 - 4, -36, w + 8, 68, 34);
      g.fillStyle(0x7e57c2, 1).fillRoundedRect(-w / 2, -32, w, 60, 30);
      g.fillStyle(0xffffff, 0.22).fillRoundedRect(-w / 2 + 16, -28, w - 32, 12, 6);
      c.add(g);
      c.add(txt);
      if (scene.textures.exists('icon_secret_level')) {
        const ic = scene.add.image(-w / 2 + 40, -2, 'icon_secret_level');
        ic.setScale(56 / Math.max(ic.width, ic.height));
        c.add(ic);
        scene.tweens.add({ targets: ic, angle: { from: -8, to: 8 }, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      scene.secretNotice = c;
      scene.tweens.add({ targets: c, y: 40, duration: 450, ease: 'Back.easeOut' });
      AudioManager.play('sec_node');
    });
  },

  /**
   * VICTORIA ESPECIAL de un nivel secreto: se dibuja sobre la escena 'Victory' ya creada (datos en scene.d:
   * {mode:'secret', secretId, extra:{secret, secretRule}}). Siempre: franja con el tipo, el resultado de la regla y
   * los premios de la primera vez. El escenario exclusivo, los rayos y el título solo si la escena no los pone ya.
   */
  decorateVictory(scene) {
    const d = scene.d || {};
    const lv = secretDef(d.secretId);
    if (!lv || d.mode !== 'secret' || scene.secretVictory) return false;
    const W = scene.scale.width;
    const H = scene.scale.height;
    const info = this.typeInfo(lv);
    const root = [];
    const px = scene.panel ? scene.panel.x : 600;
    // Si la escena ya trae su propia celebración de secreto (ui/fx/VictoryFx del agente scenery: escenario
    // del nivel, velo morado, rayos, título y portal) no se duplica; si no, se pone aquí.
    if (!(scene.vfx && scene.vfx.secret)) {
      if (lv.bg && scene.textures.exists(lv.bg)) {
        const bg = scene.add.image(W / 2, H / 2, lv.bg);
        bg.setScale(Math.max(W / bg.width, H / bg.height) * 1.08);
        scene.tweens.add({ targets: bg, scale: bg.scale / 1.08, duration: 6000, ease: 'Sine.easeOut' });
        root.push(bg, scene.add.rectangle(W / 2, H / 2, W, H, 0x1a0b3a, 0.5));
      }
      const rays = scene.add.graphics({ x: px, y: 330 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        rays.fillStyle(i % 2 ? 0xd1b3ff : info.color, 0.16).slice(0, 0, 950, a, a + 0.2, false).fillPath();
      }
      scene.tweens.add({ targets: rays, angle: -360, duration: 26000, repeat: -1 });
      root.push(rays);
      if (scene.panel && scene.panel.titleText) scene.panel.titleText.setText('¡Secreto superado!');
    }
    // franja superior: tipo + resultado de la regla + premios de la primera vez
    const ex = d.extra || {};
    const rule = ex.secretRule && ex.secretRule.text ? ex.secretRule.text : '';
    const first = ex.secret && ex.secret.firstClear;
    const items = first ? this.rewardItems(ex.secret.rewards || {}).filter((it) => it.icon !== 'icon_coin') : [];
    const strip = scene.add.container(px, -70).setDepth(6);
    const sw = 860;
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.28).fillRoundedRect(-sw / 2, -28, sw, 68, 30);
    g.fillStyle(0x2a1458, 1).fillRoundedRect(-sw / 2 - 4, -36, sw + 8, 70, 34);
    g.fillStyle(info.color, 1).fillRoundedRect(-sw / 2, -32, sw, 62, 30);
    g.fillStyle(0xffffff, 0.22).fillRoundedRect(-sw / 2 + 18, -28, sw - 36, 12, 6);
    strip.add(g);
    if (scene.textures.exists(info.icon)) {
      const ic = scene.add.image(-sw / 2 + 44, -1, info.icon);
      ic.setScale(62 / Math.max(ic.width, ic.height));
      strip.add(ic);
    }
    const label = scene.add.text(-sw / 2 + 86, -1, rule ? `${info.name}  ·  ${rule}` : `${info.name}  ·  ¡Lo has conseguido!`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '27px', color: '#FFFFFF', stroke: '#2A1458', strokeThickness: 6 }).setOrigin(0, 0.5);
    strip.add(label);
    let x = sw / 2 - 30;
    for (const it of items.slice().reverse()) {
      if (!scene.textures.exists(it.icon)) continue;
      const t = it.text ? scene.add.text(x, -1, it.text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#FFF59D', stroke: '#2A1458', strokeThickness: 5 }).setOrigin(1, 0.5) : null;
      if (t) {
        strip.add(t);
        x -= t.width + 4;
      }
      const ic = scene.add.image(x - 22, -1, it.icon);
      ic.setScale(44 / Math.max(ic.width, ic.height));
      strip.add(ic);
      x -= 58;
    }
    const room = x - (-sw / 2 + 86) - 10;
    if (label.width > room) label.setScale(Math.max(0.55, room / label.width));
    scene.tweens.add({ targets: strip, y: 38, duration: 500, delay: 500, ease: 'Back.easeOut' });
    scene.secretVictory = { root, strip, items, info };
    return true;
  },

  // ---- conexión --------------------------------------------------------------
  init(game) {
    if (this._init) return;
    this._init = true;
    this.game = game || null;
    const recheck = () => this.check();
    // todo lo que puede cumplir una condición vuelve a evaluar (barato: pocas decenas de condiciones)
    for (const ev of ['level:complete', 'structure:destroyed', 'pickup:collected', 'encounter:defeated', 'entrance:found', 'secret:found', 'exploration:stats']) EventBus.on(ev, recheck);
    // Pantalla de descubrimiento automática al llegar al Mapa o a la Selección de nivel (ver arriba)
    if (game && game.scene) {
      for (const key of ['WorldMap', 'LevelSelect']) {
        const sc = game.scene.getScene(key);
        if (!sc) continue;
        sc.events.on('create', () => {
          if (!this.autoDiscoveryScreen || sc.skipAutoDiscovery) return;
          const ids = this.pending();
          if (!ids.length) return;
          sc.time.delayedCall(350, () => {
            if (!sc.sys.isActive() || !this.pending().length) return;
            sc.scene.start('Discovery', { secretIds: this.pending(), next: { scene: key, data: { ...(sc.sys.settings.data || {}) } } });
          });
        });
      }
      // agente secrets: cola de descubrimiento tras la Victoria (y la Derrota) + Victoria especial de secretos
      const hook = (key, fn) => {
        const sc = game.scene.getScene(key);
        if (sc)
          sc.events.on('create', () => {
            try {
              fn(sc);
            } catch (e) {
              console.warn('[SecretLevels] no se pudo decorar', key, e);
            }
          });
      };
      hook('Victory', (sc) => {
        this.decorateVictory(sc);
        this.afterGame(sc);
        this.announcePending(sc);
      });
      hook('Defeat', (sc) => {
        this.afterGame(sc, { onlyAway: true });
        this.announcePending(sc);
      });
    }
    this.check();
  },
};

export default SecretLevels;
export { SecretLevels };
