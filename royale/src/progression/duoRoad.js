// Copas 2 VS 2 y Camino 2 VS 2 (design/two_v_two/SPEC.md §7 y §8; ARCHITECTURE.md §7.1). Copas PROPIAS del modo: no son las
// copas Online de Clásico o Touchdown, ni puntos de la Liga Online, ni trofeos de la Subida, ni nada de las guerras.
// save.duo = { version, trophies, best, claimed:[idPaso], season, updatedAt, stats:{ wins, losses, draws, soloWins, mateLeft },
//              pending: { room, code, mate, rivals, at } | null, rooms:[últimas salas YA aplicadas], lastResult }
//   best = récord (lo que «alcanza» los pasos); claimed NUNCA se borra (ni con «Empezar curso nuevo»: nada se da dos veces);
//   rooms = idempotencia: una sala aplicada no vuelve a cambiar las copas (recarga, doble final, volver a entrar).
// PURO: sin DOM, sin ctx y sin Date.now (quien llama pasa `now`).
import { onlineTrophyDelta, ONLINE_TROPHY_MAX } from './onlineRoad.js';

export const DUO_ROOMS_MAX = 12;
export const DUO_TROPHY_DEFAULTS = { win: 30, loss: 20, protectionBelow: 300, draw: 0, mateLeftNoLoss: false };
export const DUO_BATTLE_DEFAULTS = { rulesFrom: 'ladder', level: 9 };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const count = (v) => Math.max(0, Math.floor(num(v)));
const cup = (v) => Math.max(0, Math.min(ONLINE_TROPHY_MAX, Math.floor(num(v))));
const nick = (v) => (typeof v === 'string' && v ? v.slice(0, 12) : null);

/** content.duo normalizado (acepta el contenido cargado o el propio two_v_two.json). Nunca lanza; sin contenido, valores por defecto y camino vacío. */
export function duoConfig(content) {
  const src = isObj(content?.duo) ? content.duo : (isObj(content) && (content.road || content.trophies || content.battle) ? content : {});
  const t = isObj(src.trophies) ? src.trophies : {};
  const trophies = { ...DUO_TROPHY_DEFAULTS };
  for (const k of ['win', 'loss', 'protectionBelow', 'draw']) if (Number.isFinite(Number(t[k]))) trophies[k] = Number(t[k]);
  if (typeof t.mateLeftNoLoss === 'boolean') trophies.mateLeftNoLoss = t.mateLeftNoLoss;
  const road = (Array.isArray(src.road) ? src.road : []).filter((s) => isObj(s) && typeof s.id === 'string' && s.id)
    .map((s) => ({ ...s, trophies: num(s.trophies), reward: isObj(s.reward) ? s.reward : {} })).sort((a, b) => a.trophies - b.trophies);
  return { name: typeof src.name === 'string' ? src.name : '2 vs 2', icon: typeof src.icon === 'string' ? src.icon : '👫', trophies, road,
    battle: { ...DUO_BATTLE_DEFAULTS, ...(isObj(src.battle) ? src.battle : {}) }, texts: isObj(src.texts) ? src.texts : {} };
}

export function defaultDuoState() {
  return { version: 1, trophies: 0, best: 0, claimed: [], season: null, updatedAt: 0, stats: { wins: 0, losses: 0, draws: 0, soloWins: 0, mateLeft: 0 }, pending: null, rooms: [], lastResult: null };
}

/** Normaliza (idempotente; conserva campos desconocidos; sanea números y listas; nunca borra datos). Objeto NUEVO. */
export function normalizeDuoState(s) {
  const src = isObj(s) ? s : {};
  const st = isObj(src.stats) ? src.stats : {};
  const trophies = cup(src.trophies);
  const season = src.season !== null && src.season !== '' && Number.isFinite(Number(src.season)) && Number(src.season) > 0 ? Number(src.season) : null;
  const p = isObj(src.pending) && typeof src.pending.room === 'string' && src.pending.room ? src.pending : null;
  return {
    ...src,
    version: 1,
    trophies,
    best: Math.max(cup(src.best), trophies),
    claimed: [...new Set((Array.isArray(src.claimed) ? src.claimed : []).filter((id) => typeof id === 'string' && id))],
    season,
    updatedAt: Math.max(0, num(src.updatedAt)),
    stats: { ...st, wins: count(st.wins), losses: count(st.losses), draws: count(st.draws), soloWins: count(st.soloWins), mateLeft: count(st.mateLeft) },
    pending: p ? { ...p } : null,
    rooms: [...new Set((Array.isArray(src.rooms) ? src.rooms : []).filter((r) => typeof r === 'string' && r))].slice(-DUO_ROOMS_MAX),
    lastResult: isObj(src.lastResult) ? { ...src.lastResult } : null,
  };
}

/** Pasos del Camino 2 vs 2 (ordenados por copas). cfg = duoConfig(content) (o el contenido). */
export function duoSteps(cfg) { return (cfg?.road && cfg?.trophies ? cfg : duoConfig(cfg)).road; }

/**
 * Estado del camino: { steps:[{...paso, reached, claimed, claimable}], claimableCount, next, prev, best, trophies, max, pct }.
 * reached = récord ≥ copas del paso. Un paso cobrado sigue «claimed» aunque las copas bajen (curso nuevo).
 */
export function duoRoadState(cfg, state) {
  const s = normalizeDuoState(state);
  const claimed = new Set(s.claimed);
  const steps = duoSteps(cfg).map((st) => {
    const reached = s.best >= st.trophies; const isClaimed = claimed.has(st.id);
    return { ...st, reached, claimed: isClaimed, claimable: reached && !isClaimed };
  });
  const next = steps.find((x) => !x.reached) || null;
  const prevStep = [...steps].reverse().find((x) => x.reached) || null;
  const prev = prevStep ? prevStep.trophies : 0;
  const max = steps.length ? steps[steps.length - 1].trophies : 0;
  const pct = next ? Math.max(0, Math.min(1, (s.best - prev) / Math.max(1, next.trophies - prev))) : 1;
  return { steps, claimableCount: steps.filter((x) => x.claimable).length, next, prev, best: s.best, trophies: s.trophies, max, pct };
}

/** Reclama un paso (una sola vez). PURA. → { state, step } o lanza Error con .code 'unknown' | 'locked' | 'claimed'. */
export function claimDuoStep(cfg, state, stepId) {
  const fail = (code, msg) => { const e = new Error(msg); e.code = code; throw e; };
  const step = duoSteps(cfg).find((x) => x.id === stepId);
  if (!step) fail('unknown', `Paso del Camino 2 vs 2 desconocido: ${stepId}`);
  const s = normalizeDuoState(state);
  if (s.claimed.includes(step.id)) fail('claimed', `Paso ya reclamado: ${stepId}`);
  if (s.best < step.trophies) fail('locked', `Paso aún no alcanzado: ${stepId}`);
  s.claimed = [...s.claimed, step.id];
  return { state: s, step };
}

/** Empieza una partida: se apunta como pendiente (si la sala ya se aplicó, no). PURA. */
export function markDuoBattle(state, { room, code = null, mate = null, rivals = null, at = 0 } = {}) {
  const s = normalizeDuoState(state);
  if (typeof room !== 'string' || !room || s.rooms.includes(room)) return s;
  s.pending = { room, code: typeof code === 'string' ? code : null, mate: nick(mate), rivals: (Array.isArray(rivals) ? rivals : []).map(nick).filter(Boolean).slice(0, 2), at: Math.max(0, num(at)) };
  return s;
}

/**
 * Aplica el resultado de UNA sala. PURA. o = { room, result: 'win'|'lose'|'draw', now, abandoned?, mateLeft?, solo? }.
 *   - sala ya aplicada → { state, outcome: state.lastResult (si es de esa sala) | null, duplicate: true } y nada cambia;
 *   - victoria: +win. Empate: draw. Derrota: −loss con protectionBelow copas o más (por debajo, 0: protectedBy 'low');
 *   - derrota DESPUÉS de que mi compañero se fuera (mateLeft): solo protege si trophies.mateLeftNoLoss (hoy false: pierden los dos);
 *   - abandoned (salí, cerré o me dieron de baja): SIEMPRE derrota con la regla normal, aunque el equipo ganara o mateLeft.
 * → { state, duplicate: false, outcome: { result, before, after, delta, protectedBy, abandoned, solo, mateLeft, room, at } }
 */
export function applyDuoResult(cfg, state, o = {}) {
  const c = cfg?.road && cfg?.trophies ? cfg : duoConfig(cfg);
  const s = normalizeDuoState(state);
  const room = typeof o.room === 'string' && o.room ? o.room : null;
  if (room && s.rooms.includes(room)) return { state: s, outcome: s.lastResult?.room === room ? s.lastResult : null, duplicate: true };
  const abandoned = o.abandoned === true;
  const mateLeft = o.mateLeft === true;
  const result = abandoned ? 'lose' : (o.result === 'win' || o.result === 'lose' ? o.result : 'draw');
  const before = s.trophies;
  let protectedBy = null; let delta;
  if (result === 'lose' && mateLeft && !abandoned && c.trophies.mateLeftNoLoss) { delta = 0; protectedBy = 'mateLeft'; }
  else {
    delta = onlineTrophyDelta(result, before, c.trophies);
    if (result === 'lose' && before < c.trophies.protectionBelow && c.trophies.loss > 0) protectedBy = 'low';
  }
  const after = cup(before + delta);
  const at = Math.max(0, num(o.now));
  const solo = !abandoned && (o.solo === true || mateLeft);
  s.trophies = after; s.best = Math.max(s.best, after);
  if (after !== before) s.updatedAt = at;
  if (result === 'win') { s.stats.wins++; if (solo) s.stats.soloWins++; } else if (result === 'lose') s.stats.losses++; else s.stats.draws++;
  if (mateLeft && !abandoned) s.stats.mateLeft++;
  if (room) s.rooms = [...s.rooms, room].slice(-DUO_ROOMS_MAX);
  if (!room || s.pending?.room === room) s.pending = null;
  const outcome = { result, before, after, delta: after - before, protectedBy, abandoned, solo, mateLeft, room, at };
  s.lastResult = outcome;
  return { state: s, outcome, duplicate: false };
}

/**
 * «Empezar curso nuevo» del profe: la misma regla que los Caminos Online (onlineRoad.applySeason). Si la season es más nueva
 * que la ya aplicada y las copas de este dispositivo cambiaron ANTES de ella: copas y récord a 0. `claimed`, estadísticas y
 * salas aplicadas se conservan SIEMPRE. → { state, reset }
 */
export function applyDuoSeason(state, season) {
  const s = normalizeDuoState(state);
  const n = Number(season);
  if (season === null || season === undefined || !Number.isFinite(n) || n <= 0) return { state: s, reset: false };
  if (s.season !== null && n <= s.season) return { state: s, reset: false };
  let reset = false;
  if (s.updatedAt < n) { reset = !!(s.trophies || s.best); s.trophies = 0; s.best = 0; }
  s.season = n;
  return { state: s, reset };
}

/** Línea de copas para la pantalla de resultados (SPEC §7). → { icon, text, tone: 'up'|'down'|'safe'|'same' } | null */
export function duoResultLine(outcome, cfg = null) {
  if (!isObj(outcome)) return null;
  const below = (cfg?.trophies || DUO_TROPHY_DEFAULTS).protectionBelow;
  const d = num(outcome.delta);
  if (outcome.abandoned) return { icon: '🏆', tone: d < 0 ? 'down' : 'same', text: `Saliste antes de terminar: cuenta como derrota${d < 0 ? ` (−${Math.abs(d)} copas 2 vs 2)` : ''}` };
  if (outcome.result === 'win') return { icon: '🏆', tone: 'up', text: `+${d} copas 2 vs 2${outcome.solo ? ' · ¡Ganaste tú solo!' : ''}` };
  if (outcome.result === 'draw') return { icon: '🤝', tone: 'same', text: 'Empate: las copas no cambian' };
  if (outcome.protectedBy === 'mateLeft') return { icon: '🛡️', tone: 'safe', text: 'Tu compañero se fue: no pierdes copas' };
  if (outcome.protectedBy === 'low') return { icon: '🛡️', tone: 'safe', text: `Protegido: por debajo de ${below} copas no se pierden` };
  return { icon: '🏆', tone: d < 0 ? 'down' : 'same', text: d < 0 ? `−${Math.abs(d)} copas 2 vs 2` : 'Las copas no cambian' };
}

/** «👫 2 vs 2: X victorias · Y derrotas (· Z empates)» (SPEC §10). */
export function duoStatsLine(state) {
  const st = normalizeDuoState(state).stats;
  const v = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  return `👫 2 vs 2: ${v(st.wins, 'victoria', 'victorias')} · ${v(st.losses, 'derrota', 'derrotas')}${st.draws ? ` · ${v(st.draws, 'empate', 'empates')}` : ''}`;
}

/** ¿Ha jugado alguna partida 2 vs 2? */
export function hasDuoGames(state) { const st = normalizeDuoState(state).stats; return st.wins + st.losses + st.draws > 0; }

/**
 * Errores de las copas y la espera de content/two_v_two.json, y su COHERENCIA con las constantes de las reglas del servidor
 * (tools/rules/duo.mjs → DUO_RULE_CONSTANTS). Puro; lo usa tools/validate_content.mjs. → [[dónde, mensaje]]
 */
export function duoContentProblems(duo, ruleConstants = null) {
  const out = []; const W = 'two_v_two.json';
  const int = (v) => Number.isInteger(v);
  if (!isObj(duo)) return [[W, 'debe ser un objeto']];
  const t = duo.trophies;
  if (!isObj(t)) out.push([W, 'falta trophies (copas 2 vs 2)']);
  else {
    if (!int(t.win) || t.win < 1 || t.win > 200) out.push([W, 'trophies.win: entero 1..200']);
    if (!int(t.loss) || t.loss < 0 || t.loss > 200) out.push([W, 'trophies.loss: entero 0..200']);
    if (int(t.win) && int(t.loss) && t.loss > t.win) out.push([W, 'trophies.loss no puede ser mayor que trophies.win']);
    if (!int(t.protectionBelow) || t.protectionBelow < 0 || t.protectionBelow > 5000) out.push([W, 'trophies.protectionBelow: entero 0..5000']);
    if (t.draw !== 0) out.push([W, 'trophies.draw debe ser 0 (un empate no cambia las copas)']);
    if (typeof t.mateLeftNoLoss !== 'boolean') out.push([W, 'trophies.mateLeftNoLoss: true o false']);
  }
  const w = duo.wait;
  if (!isObj(w)) out.push([W, 'falta wait (tiempos de la espera)']);
  else {
    for (const [k, lo, hi] of [['lonelyAfterSec', 20, 600], ['readyWaitSec', 10, 120], ['inviteSec', 10, 120], ['mateStaleSec', 5, 60]]) if (!int(w[k]) || w[k] < lo || w[k] > hi) out.push([W, `wait.${k}: entero ${lo}..${hi}`]);
  }
  if (ruleConstants) {
    if (duo.battle?.level !== ruleConstants.level) out.push([W, `battle.level (${duo.battle?.level}) debe ser el de las reglas del servidor (${ruleConstants.level})`]);
    if (isObj(w) && int(w.mateStaleSec) && w.mateStaleSec * 1000 > ruleConstants.queueStaleMs) out.push([W, 'wait.mateStaleSec no puede pasar de lo que el servidor considera una entrada de cola viva']);
    const top = (Array.isArray(duo.road) ? duo.road : []).reduce((m, s) => Math.max(m, num(s?.trophies)), 0);
    if (top > ruleConstants.trophiesMax) out.push([W, `el camino llega a ${top} copas y el servidor solo admite hasta ${ruleConstants.trophiesMax}`]);
  }
  return out;
}

/**
 * Errores del CAMINO 2 vs 2 (content/two_v_two.json `road`) y de sus cosméticos exclusivos (content/cosmetics_duo.json).
 * Puro (assetExists lo pasa el validador). o = { cosmetics: [defs], chests: { id: def }, assetExists?: (ruta) => bool }.
 *   - pasos ordenados, ids únicos `d<copas>`, cada uno con premio; solo oro, gemas, un cofre existente y cosméticos (SIN cartas);
 *   - cada cosmético de un paso existe y lleva unlock { type: 'duoRoad', value: copas del paso } y exclusive: true;
 *   - a la inversa: todo cosmético `duoRoad` lo concede un paso (nunca un premio imposible de conseguir);
 *   - entre 10 y 16 recompensas con arte nuevo, y sus archivos están en disco.
 * → [[dónde, mensaje]]
 */
export function duoRoadContentProblems(duo, o = {}) {
  const out = []; const W = 'two_v_two.json road';
  const all = Array.isArray(o.cosmetics) ? o.cosmetics.filter(isObj) : [];
  const byId = Object.fromEntries(all.map((c) => [c.id, c]));
  const chests = isObj(o.chests) ? o.chests : null;
  const steps = Array.isArray(duo?.road) ? duo.road : null;
  const granted = new Map();
  if (!steps || !steps.length) out.push([W, 'falta el Camino 2 vs 2 (road: lista de pasos)']);
  const OK = ['gold', 'gems', 'chest', 'cosmetics'];
  const ids = new Set(); let prev = 0;
  (steps || []).forEach((st, i) => {
    const w = `${W}[${i}]${isObj(st) && st.id ? ` "${st.id}"` : ''}`;
    if (!isObj(st)) { out.push([w, 'paso no válido']); return; }
    const tr = Number(st.trophies);
    if (!(Number.isInteger(tr) && tr > prev)) out.push([w, 'trophies debe ser entero y estrictamente creciente']);
    prev = Number.isFinite(tr) ? Math.max(prev, tr) : prev;
    if (st.id !== `d${tr}`) out.push([w, `id debe ser "d${tr}"`]);
    if (ids.has(st.id)) out.push([w, 'id repetido']); ids.add(st.id);
    const rw = st.reward;
    if (!isObj(rw) || !Object.keys(rw).length) { out.push([w, 'falta reward (nunca un paso vacío)']); return; }
    for (const k of Object.keys(rw)) if (!OK.includes(k)) out.push([w, `reward.${k} no válido (${OK.join(', ')}; el Camino 2 vs 2 no da cartas)`]);
    for (const k of ['gold', 'gems']) if (rw[k] !== undefined && !(Number.isInteger(rw[k]) && rw[k] > 0)) out.push([w, `reward.${k} debe ser un entero > 0`]);
    if (rw.chest !== undefined && chests && !chests[rw.chest]) out.push([w, `cofre "${rw.chest}" no existe en rewards.json`]);
    if (rw.cosmetics !== undefined && !Array.isArray(rw.cosmetics)) out.push([w, 'reward.cosmetics debe ser una lista']);
    for (const id of Array.isArray(rw.cosmetics) ? rw.cosmetics : []) {
      const c = byId[id];
      if (!c) { out.push([w, `cosmético "${id}" no existe`]); continue; }
      if (granted.has(id)) out.push([w, `"${id}" ya lo da el paso ${granted.get(id)}`]);
      granted.set(id, st.id);
      if (c.unlock?.type !== 'duoRoad') out.push([w, `"${id}" debe ser exclusivo del Camino 2 vs 2 (unlock.type duoRoad)`]);
      else if (Number(c.unlock.value) !== tr) out.push([w, `"${id}" tiene unlock.value ${c.unlock.value} y este paso es de ${tr}`]);
    }
  });
  let withArt = 0;
  for (const c of all) {
    if (c.unlock?.type !== 'duoRoad') continue;
    const w = `cosmetics_duo.json "${c.id}"`;
    if (c.exclusive !== true) out.push([w, 'los cosméticos del Camino 2 vs 2 deben llevar exclusive: true']);
    if (!granted.has(c.id)) out.push([w, 'cosmético duoRoad que ningún paso del Camino 2 vs 2 concede']);
    const art = Array.isArray(c.art) ? c.art : [];
    if (c.type !== 'title' && !art.length) out.push([w, 'falta el arte (art: [])']);
    if (art.length) withArt++;
    if (typeof o.assetExists === 'function') for (const a of art) if (!a?.path || !o.assetExists(a.path)) out.push([w, `falta el archivo de arte ${a?.path}`]);
  }
  if (steps && steps.length && (withArt < 10 || withArt > 16)) out.push(['cosmetics_duo.json', `debe haber entre 10 y 16 recompensas con arte nuevo (hay ${withArt})`]);
  return out;
}
