// 3.0 Touchdown Royale: manejador del modo de combate (TOUCHDOWN_SPEC.md §1, §2 y §4).
// Sin torres. Una tropa anota cuando su CENTRO cruza la línea rival (R16); una anotación por ronda (R17); tras anotar todo se
// congela (R18), se celebra (celebrateSec), se limpia el campo (R9), saque (kickoffSec) y se sigue jugando. La energía, la mano
// y la cola de cada jugador NO cambian (R7). Las cartas no cambian: este archivo solo decide la META de las tropas sin
// objetivo (su columna, hasta la zona rival; desvío anti-atascos R23), cuándo hay touchdown y el flujo de la partida.
// Determinista: solo usa el estado del motor y los ids (sin azar del navegador).
//
// Reglas (eng.rules, entrada «touchdown» de content/game_modes.json) con los valores de la spec por defecto:
//   targetScore 3 · celebrateSec 2.5 · kickoffSec 1.5 · overtime 60 (muerte súbita) · duration 180.
//
// Eventos que emite (además de los del motor):
//   touchdown  {side, unit, unitId, x, y, cardId, unitDefId, air, score:[a,b], round, overtime, name, record}
//   kickoff    {round, score}      (campo limpio; «¡Listos!»)
//   roundStart {round, score}      («¡Ya!»: se vuelve a jugar)
//   overtime   {suddenDeath: true}
import { TD_FIELD, overshoot } from './field.js';
import { createRng } from '../../core/rng.js';
import { buildAIDeck, aiPoolFor, SKILL_OF } from '../ai.js';
import { createTouchdownAI } from './touchdownAI.js';
import { createAutoAbilityController } from './autoAbility.js';
import { aiSkillFor, difficultyFor, rivalLevel } from '../../progression/touchdown.js';
import { M } from '../detMath.js';
import { cardMaxLevel } from '../../cards/cardSystem.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const EPS = 1e-9;

// Anti-atascos (R23).
export const TD_WATCH_EVERY = 0.5;      // s entre revisiones
export const TD_STUCK_SEC = 3.0;        // sin avanzar durante...
export const TD_STUCK_MIN_ADVANCE = 0.25;   // ...al menos esto hacia la línea
export const TD_DETOUR_DX = 1.6;        // desvío lateral (casillas)
export const TD_DETOUR_SEC = 1.5;       // duración del desvío
const PARENT_RADIUS = 3.5;              // radio para buscar quién creó una unidad (hijos de generadores, muertes, clones)

/** Reglas efectivas del modo (eng.rules con los valores de la spec por defecto). */
export function tdRules(eng) {
  const r = eng?.rules || {};
  return {
    targetScore: Math.max(1, Math.round(num(r.targetScore, 3))),
    celebrateSec: Math.max(0, num(r.celebrateSec, 2.5)),
    kickoffSec: Math.max(0, num(r.kickoffSec, 1.5)),
    overtime: Math.max(0, num(r.overtime, 60)),
    duration: Math.max(0, num(r.duration, 180)),
  };
}

const disabled = (u) => !!(u.statuses && (u.statuses.freeze || u.statuses.stun || u.statuses.bubble || u.statuses.stasis));

/** ¿Esta entidad puede anotar? (R16). Tierra y aire; sin globo (carrier), sin brote (rooted), ya desplegada. */
export function canScore(e) {
  return !!e && e.alive && !e.removed && e.kind === 'unit' && !(e.deployTimer > 0) && !e.carrier && !e.rooted;
}

// ------------------------------------------------------------------------------------------------ autoría (crédito)
// Estado de ejecución por motor (no va en modeData: son referencias a entidades).
const RUNTIME = new WeakMap();
function rt(eng) {
  let r = RUNTIME.get(eng);
  if (!r) { r = { pending: [], groups: new Map(), anywhereCtx: null }; RUNTIME.set(eng, r); }
  return r;
}

const isCardId = (eng, id) => { const c = eng.content?.cardsById?.[id]; return !!c && !c.token; };

function guessParent(eng, u) {
  let best = null; let bd = Infinity;
  for (const e of eng.state.entities) {
    if (e === u || e.side !== u.side || e.kind === 'tower') continue;
    const d = M.hypot(e.x - u.x, e.y - u.y);
    if (d > PARENT_RADIUS) continue;
    if (d < bd - EPS || (Math.abs(d - bd) <= EPS && best && e.id < best.id)) { bd = d; best = e; }
  }
  return best;
}

/**
 * Carta a la que se acredita la unidad (para «touchdowns por carta»): la carta desplegada; si la unidad la creó otra (generador,
 * muerte, clon, transformación, hechizo, globo, brote...) la carta de origen. Último recurso: su propia definición.
 */
export function sourceCardOf(eng, u, depth = 0) {
  if (!u) return null;
  if (u.sourceCardId) return u.sourceCardId;
  let id = null;
  if (u.fromSpell) id = u.fromSpell;
  else if (u.deployGroupId != null && eng && rt(eng).groups.has(u.deployGroupId)) id = rt(eng).groups.get(u.deployGroupId);
  else if (u.deployGroupId != null && u._tdDeployed && eng && isCardId(eng, u.defId)) id = u.defId;   // globo/brote: aterriza la carta
  else if (u._tdParent && u._tdParent !== u && depth < 12) id = sourceCardOf(eng, u._tdParent, depth + 1);
  if (!id) id = u.defId || u.def?.id || null;
  return id;
}

function settlePending(eng) {
  const R = rt(eng);
  if (!R.pending.length) return;
  const list = R.pending; R.pending = [];
  for (const u of list) {
    if (!u.sourceCardId) u.sourceCardId = sourceCardOf(eng, u);
    u._tdParent = null;
  }
}

function installCredit(eng) {
  const R = rt(eng);
  eng.on('anywhereDeploy', (e) => { R.anywhereCtx = { side: e.side, cardId: e.cardId }; });
  eng.on('spawn', (e) => {
    const u = e?.unit;
    if (!u || u.kind === 'tower' || u.sourceCardId) return;
    u._tdDeployed = !!e.deployed;
    const ctx = R.anywhereCtx;
    if (ctx && ctx.side === u.side) { u.sourceCardId = ctx.cardId; if (u.deployGroupId != null) R.groups.set(u.deployGroupId, ctx.cardId); return; }
    u._tdParent = guessParent(eng, u);
    R.pending.push(u);
  });
  eng.on('deploy', (e) => {
    R.anywhereCtx = null;
    for (const u of e.units || []) {
      u.sourceCardId = e.cardId;
      if (u.deployGroupId != null) R.groups.set(u.deployGroupId, e.cardId);
    }
  });
  eng.on('fieldCleared', () => { R.pending = []; R.groups.clear(); R.anywhereCtx = null; });
}

// ------------------------------------------------------------------------------------------------ flujo de partida
function playedSec(eng) {
  const st = eng.state; const r = tdRules(eng);
  const reg = Math.max(0, r.duration - num(st.timeLeft, 0));
  const ot = st.overtime ? Math.max(0, r.overtime - num(st.overtimeLeft, 0)) : 0;
  return reg + ot;
}

const r2 = (v) => Math.round(v * 100) / 100;

/** Anota la tropa `u` (R16-R17): marcador, registro, evento, fin o celebración. */
export function startScore(eng, u) {
  const st = eng.state; const md = st.modeData; const R = tdRules(eng);
  const side = u.side === 1 ? 1 : 0;
  md.score[side]++;
  st.players[0].crowns = md.score[0]; st.players[1].crowns = md.score[1];
  const cardId = sourceCardOf(eng, u);
  if (!u.sourceCardId) u.sourceCardId = cardId;
  const record = {
    side, cardId, unitDefId: u.defId, air: !!u.air, x: r2(u.x), y: r2(u.y),
    time: r2(st.time), playSec: r2(playedSec(eng)), roundSec: r2(md.roundPlay || 0),
    timeLeft: r2(st.overtime ? num(st.overtimeLeft, 0) : num(st.timeLeft, 0)), overtime: !!st.overtime, round: md.round,
  };
  md.touchdowns.push(record);
  md.lastScore = { side, round: md.round, cardId, tick: st.tick };
  eng.emit('touchdown', { side, unit: u, unitId: u.id, x: u.x, y: u.y, cardId, unitDefId: u.defId, air: !!u.air,
    score: [md.score[0], md.score[1]], round: md.round, overtime: !!st.overtime, name: st.players[side].name, record });
  if (md.score[side] >= R.targetScore || st.overtime) {
    md.phase = 'over'; md.phaseLeft = 0;
    eng.end(side, st.overtime ? 'overtime' : 'touchdown');
    return;
  }
  md.phase = 'celebrate'; md.phaseLeft = R.celebrateSec;
}

function watchStuck(eng, dt) {
  const st = eng.state; const md = st.modeData;
  md.watchAcc = (md.watchAcc || 0) + dt;
  if (md.watchAcc + EPS < TD_WATCH_EVERY) return;
  md.watchAcc = 0;
  const t = st.time;
  const prev = md.progress || {};
  const next = {};
  for (const u of st.entities) {
    if (!u.alive || u.removed || u.kind !== 'unit' || !(u.speed > 0) || u.carrier || u.rooted || u.deployTimer > 0) continue;
    const gy = TD_FIELD.goalY(u.side);
    const d = Math.abs(u.y - gy);
    const r = prev[u.id];
    const walking = u.moving && !u.attacking && u.targetId == null && !disabled(u) && !u.leap && !u.pull && !u.burrowed;
    if (!walking || !r || r.d - d >= TD_STUCK_MIN_ADVANCE) { next[u.id] = { d, t }; continue; }
    if (t - r.t + EPS >= TD_STUCK_SEC) {
      let sign = u.id % 2 ? 1 : -1;
      let x = u.x + sign * TD_DETOUR_DX;
      if (x < 0.5 || x > TD_FIELD_W_MAX) { sign = -sign; x = u.x + sign * TD_DETOUR_DX; }
      x = Math.max(0.5, Math.min(TD_FIELD_W_MAX, x));
      u.tdDetour = { x, until: t + TD_DETOUR_SEC };
      eng.emit('tdDetour', { unit: u, x });
      next[u.id] = { d, t };
    } else next[u.id] = r;
  }
  md.progress = next;
}
const TD_FIELD_W_MAX = 17.5;

// ------------------------------------------------------------------------------------------------ configuración (§5)

/** Nivel medio de las cartas del mazo del jugador (levels: número o {id: nivel}). */
export function avgDeckLevel(deck = [], levels = 1) {
  if (typeof levels === 'number' && Number.isFinite(levels)) return Math.max(1, levels);
  const ids = (deck || []).filter(Boolean);
  if (!ids.length || !levels || typeof levels !== 'object') return 1;
  const sum = ids.reduce((a, id) => a + Math.max(1, num(levels[id], 1)), 0);
  return sum / ids.length;
}

/** Unión (sin repetir, en orden) de los aiDeckPool de las arenas desbloqueadas del jugador. */
export function tdAiPool(content, unlockedArenas = []) {
  const unlocked = new Set(unlockedArenas || []);
  const out = []; const seen = new Set();
  for (const a of content?.arenas || []) {
    if (!unlocked.has(a.id)) continue;
    for (const id of a.aiDeckPool || []) if (!seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out;
}

/** Nombre del rival de Touchdown (content.touchdown.rivals), siempre con « (IA)» (no hay multijugador en línea). */
export function tdRivalName(content, rng) {
  const rv = content?.touchdown?.rivals || {};
  const suffix = typeof rv.suffix === 'string' ? rv.suffix : ' (IA)';
  const names = (rv.names || []).filter((n) => typeof n === 'string' && n);
  const base = names.length ? names[rng.int(0, names.length - 1)] : 'Rival';
  return suffix && !base.endsWith(suffix) ? `${base}${suffix}` : base;
}

/** Estadio válido (content.touchdown.stadiums) o el primero. */
function tdStadium(content, id) {
  const td = content?.touchdown;
  if (id && td?.stadiumsById?.[id]) return id;
  if (id && (td?.stadiums || []).some((s) => s.id === id)) return id;
  return td?.stadiums?.[0]?.id || id || null;
}

/**
 * Hook de battleSetup.buildBattleConfig (§5): devuelve los campos que cambian respecto a la configuración base.
 * Sin torres; mazo de la IA de la unión de aiDeckPool de las arenas desbloqueadas (si no hay: el mazo del jugador);
 * habilidad = params.tdSkill (ctx.touchdown.matchParams()); nivel de la IA por R20 (media del mazo del jugador + ajuste
 * por dificultad); rival de content.touchdown.rivals; estadio; sin matemáticas ni jefes.
 */
export function buildTouchdownConfig(content, params = {}, player = {}, base = {}) {
  const seed = base.seed ?? params.seed ?? 1;
  const rng = createRng((seed ^ 0x7d1c0b5) >>> 0);
  const defOf = (id) => content?.cardsById?.[id] || content?.unitsById?.[id];
  const playerDeck = base.decks?.[0] || (player.deck || []).filter((id) => defOf(id));
  const skillRaw = Number.isFinite(params.tdSkill) ? params.tdSkill
    : params.difficulty && SKILL_OF[params.difficulty] != null ? SKILL_OF[params.difficulty]
      : aiSkillFor({}, content);
  const skill = Math.max(0, Math.min(1, skillRaw));
  const diff = difficultyFor(skill, content) || { id: 'normal', name: 'Normal' };
  const difficulty = ['easy', 'normal', 'hard'].includes(diff.id) ? diff.id : (skill < 0.35 ? 'easy' : skill < 0.75 ? 'normal' : 'hard');
  const unlocked = player.unlockedArenas?.length ? player.unlockedArenas : (base.arena?.id ? [base.arena.id] : []);
  const unionPool = tdAiPool(content, unlocked).filter((id) => defOf(id));
  const pool = unionPool.length ? unionPool : playerDeck;
  const aiDeck = params.aiDeck?.length ? params.aiDeck.filter((id) => defOf(id)) : buildAIDeck(aiPoolFor(pool, defOf, difficulty), defOf, rng);
  // Tope = nivel máximo de carta del contenido (cardLevels.max): la IA de Touchdown no depende del estadio.
  const aiLevel = Math.max(1, Math.min(cardMaxLevel(content), rivalLevel(avgDeckLevel(playerDeck, player.levels ?? 1), skill, content)));
  const rivalName = params.opponentName || tdRivalName(content, rng);
  return {
    difficulty, difficultyName: diff.name || null,
    decks: [playerDeck, aiDeck],
    levels: [player.levels || 1, aiLevel],
    towerLevels: [1, 1], towerTroops: [null, null], towerTroopIds: [null, null],
    names: [player.name || 'Tú', rivalName],
    opponentPortrait: null, opponentEmoji: content?.touchdown?.rivals?.avatarEmoji || null,
    aiLevel, aiSkill: skill, tdSkill: skill, usesAI: true,
    opponent: null, playerTrophies: null, tdTrophies: Number.isFinite(params.tdTrophies) ? params.tdTrophies : null,
    enemyPool: null, bossPool: null, boss: null, mathTables: null,
    bossHpMult: 1, bossLevel: aiLevel, waveLevelBase: Math.max(0, aiLevel - 2),
    raceStage: null, raceTotal: 0,
    stadiumId: tdStadium(content, params.stadiumId),
    // Calentamiento del entrenador: energía inicial SOLO del jugador (bando 0); la IA empieza con la de siempre (null).
    ...(Number.isFinite(params.playerStartElixir) ? { startElixirBySide: [params.playerStartElixir, null] } : {}),
  };
}

/**
 * Hook de battleSetup.createBattle (§5): IA de Touchdown en el bando 1 (y en el 0 con aiForPlayer, para simulaciones y tests)
 * y poderes activos automáticos y simétricos para los dos bandos (rules.activeAbilities === 'auto', R19).
 */
export function createTouchdownControllers(engine, config = {}, { aiForPlayer = false, playerDifficulty = 'normal', playerSkill = null } = {}) {
  const seed = (config.seed ?? 1) >>> 0;
  if (config.usesAI !== false) engine.addController(createTouchdownAI({ side: 1, skill: config.aiSkill ?? SKILL_OF[config.difficulty] ?? 0.6, seed }));
  if (aiForPlayer) {
    const skill = playerSkill != null ? playerSkill : (SKILL_OF[playerDifficulty] ?? 0.6);
    engine.addController(createTouchdownAI({ side: 0, skill, seed: (seed * 31 + 7) >>> 0 }));
  }
  if ((engine.rules?.activeAbilities ?? 'auto') === 'auto') {
    engine.addController(createAutoAbilityController({ side: 0 }));
    engine.addController(createAutoAbilityController({ side: 1 }));
  }
  return engine;
}

const touchdownMode = {
  timed: true,
  usesAI: true,
  field: TD_FIELD,
  // R13: las estructuras (y los edificios para las tropas «solo edificios») solo se persiguen dentro de su vista.
  targetOptions: { structureSight: true },
  // §5: hooks de battleSetup (configuración del combate y controladores).
  buildConfig: buildTouchdownConfig,
  createControllers: createTouchdownControllers,

  setup(eng, opts = {}) {
    // Sin torres (R9/R14): el campo empieza vacío.
    eng.state.modeData = {
      td: true, score: [0, 0], round: 1, phase: 'play', phaseLeft: 0, lastScore: null, touchdowns: [],
      progress: {}, watchAcc: 0, roundPlay: 0,
      stadiumId: opts.stadiumId ?? opts.config?.stadiumId ?? null,
      targetScore: tdRules(eng).targetScore,
    };
    for (const p of eng.state.players) p.crowns = 0;
    installCredit(eng);
  },

  // R12 + R23: recto en su columna hasta más allá de la línea rival (o el desvío anti-atascos mientras dure).
  idleGoal(eng, u) {
    const gy = TD_FIELD.goalY(u.side);
    const d = u.tdDetour;
    if (d) {
      if (d.until > eng.state.time + EPS) return { x: d.x, y: gy };
      u.tdDetour = null;
    }
    return { x: u.x, y: gy };
  },

  onTick(eng, dt) {
    const md = eng.state.modeData;
    if (!md?.td || md.phase !== 'play') return;
    md.roundPlay = (md.roundPlay || 0) + dt;
    watchStuck(eng, dt);
  },

  // R16/R17: una vez por tick, al final (tras las muertes). La tropa que más ha pasado su línea; empate → id más bajo.
  checkEnd(eng) {
    const st = eng.state; const md = st.modeData;
    if (!md?.td || st.ended) return;
    settlePending(eng);
    if (md.phase !== 'play') return;
    let best = null; let bo = -Infinity;
    for (const e of st.entities) {
      if (!canScore(e)) continue;
      const o = overshoot(e);
      if (o < 0) continue;
      if (o > bo + EPS || (Math.abs(o - bo) <= EPS && best && e.id < best.id)) { bo = o; best = e; }
    }
    if (best) startScore(eng, best);
  },

  // R8/R18: congelado mientras no se juega. celebrate → (limpiar campo) → kickoff → play.
  pausedTick(eng, dt) {
    const md = eng.state.modeData;
    if (!md?.td || md.phase === 'play' || md.phase === 'over') return false;
    const R = tdRules(eng);
    md.phaseLeft -= dt;
    if (md.phaseLeft > EPS) return true;
    if (md.phase === 'celebrate') {
      eng.clearField();
      rt(eng).pending = [];
      md.progress = {}; md.watchAcc = 0;
      md.round++;
      md.phase = 'kickoff'; md.phaseLeft = R.kickoffSec;
      eng.emit('kickoff', { round: md.round, score: [md.score[0], md.score[1]] });
      if (md.phaseLeft > EPS) return true;
    }
    md.phase = 'play'; md.phaseLeft = 0; md.roundPlay = 0;
    eng.emit('roundStart', { round: md.round, score: [md.score[0], md.score[1]] });
    return true;
  },

  // R3/R4/R5.
  onTimeUp(eng, fromOvertime) {
    const st = eng.state; const md = st.modeData; const R = tdRules(eng);
    const [a, b] = md.score;
    if (a !== b) { md.phase = 'over'; eng.end(a > b ? 0 : 1, fromOvertime ? 'overtime' : 'time'); return true; }
    if (!fromOvertime && R.overtime > 0) {
      st.overtime = true; st.overtimeLeft = R.overtime;
      eng.emit('overtime', { suddenDeath: true });
      return true;
    }
    md.phase = 'over';
    eng.end(null, 'draw');
    return true;
  },

  // Online (ARCHITECTURE §7.2): datos de ejecución (RUNTIME) en la instantánea del motor. restore muta el MISMO objeto
  // (los oyentes de installCredit lo tienen capturado).
  snapshot(eng) { const R = rt(eng); return { pending: R.pending.slice(), groups: new Map(R.groups), anywhereCtx: R.anywhereCtx ? { ...R.anywhereCtx } : null }; },
  restore(eng, data) {
    const R = rt(eng);
    R.pending = data?.pending ? data.pending.slice() : [];
    R.groups = data?.groups instanceof Map ? new Map(data.groups) : new Map();
    R.anywhereCtx = data?.anywhereCtx ? { ...data.anywhereCtx } : null;
  },

  // Las cartas siguen sin tocar: las torres no existen, así que nunca se llama; por si acaso, no gestiona nada.
  onTowerDestroyed() { return true; },

  summary(eng, side) {
    const st = eng.state; const md = st.modeData || {};
    const score = md.score || [0, 0];
    const s = side === 1 ? 1 : 0;
    const mine = (md.touchdowns || []).filter((t) => t.side === s).map((t) => ({ ...t }));
    return {
      score: score[s], enemyScore: score[1 - s], touchdowns: mine,
      touchdownsConceded: (md.touchdowns || []).filter((t) => t.side !== s).length,
      overtime: !!st.overtime, stadiumId: md.stadiumId ?? null, rounds: md.round || 1,
    };
  },
};

export default touchdownMode;
