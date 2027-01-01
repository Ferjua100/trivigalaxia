// Desafío online de los eventos (design/events_2/ARCHITECTURE.md §1.6, §4.3 y SPEC C/F). Lógica PURA: sin DOM, sin ctx y con
// `now` inyectado. El sistema con ctx está en eventChallengeSystem.js; la red, en src/net/eventChallengeService.js.
//
// Estado (save.events.byId[<evento>].challenge; los desafíos sueltos y los de eventos sin fichas, save.events.byId['ch:<id>']):
//   { edition, status: 'idle' | 'active' | 'out' | 'completed', wins, losses, attempts, paid: [victorias ya premiadas],
//     lastOpp, lastOppAt, lastRoom, pending: { room, opp, at } | null, completedAt }
// Máquina de estados:
//   idle --enter (gratis)--> active --victoria--> active | completed (wins >= objetivo: para siempre en esta edición)
//                                   --derrota o abandono--> active | out (3 derrotas)      --empate--> active (no cuenta)
//   out --retry (monedas)--> active (victorias y derrotas a 0; los premios ya cobrados NO se vuelven a cobrar)
// Clave del desafío (cola del servidor y «superado para siempre»): <idDesafío>__<edición>, p. ej. festival_invierno__2026.
import { isTokenEvent } from './events.js';

export const CHALLENGE_KEY_RE = /^[a-z0-9_]{3,60}$/;
export const CHALLENGE_STATUSES = ['idle', 'active', 'out', 'completed'];
export const CHALLENGE_DEFAULTS = { wins: 6, losses: 3, retryGold: 20, mode: 'classic', lonelyAfterSec: 45 };
/** Prefijo de save.events.byId para los desafíos que no viven dentro del estado de un evento con fichas. */
export const STANDALONE_PREFIX = 'ch:';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, min = 0) => (Number.isFinite(Number(v)) ? Math.max(min, Math.floor(Number(v))) : min);
const str = (v, max = 128) => (typeof v === 'string' && v ? v.slice(0, max) : null);

/** Textos para el niño (los usa el sistema y las pantallas). */
export const CHALLENGE_MESSAGES = {
  rulesOld: 'El desafío online todavía no está activado en tu clase. Dile a tu profe que actualice las reglas del servidor.',
  noOnline: '¡Muy pronto! El desafío se jugará en Online, contra tus compañeros.',
  noClass: 'Entra primero en tu clase en Online para jugar el desafío.',
  locked: 'Termina antes las batallas de práctica del tutorial.',
  off: 'Tu profe ha apagado los desafíos online en este dispositivo.',
  ended: 'Este desafío no está abierto ahora.',
  offline: 'No hay conexión. Prueba otra vez dentro de un momento.',
  completed: 'Ya has superado este desafío. ¡Vuelve el año que viene!',
  out: 'Estás fuera. Lo ganado hasta aquí es tuyo.',
  idle: 'Entra primero en el desafío.',
  gold: 'Te faltan monedas. Se ganan en misiones, cofres y el Camino.',
  deck: 'Tu mazo no está completo.',
  searching: 'Buscando rival del desafío…',
  lonely: 'Todavía no hay nadie más en el desafío. Sigue esperando o avisa a tus compañeros.',
  rematch: 'No puedes jugar dos veces seguidas contra el mismo rival. Espera a que entre otro compañero.',
  abandoned: 'Saliste del desafío antes de terminar: cuenta como derrota.',
  rejoin: 'Si no vuelves, cuenta como derrota en el desafío.',
};
/** Vidas que quedan, bien dicho para un niño: «Sin vidas» / «Te queda 1 vida» / «Te quedan N vidas». lower: en minúscula. */
export function livesText(n, { lower = false } = {}) {
  const k = Math.max(0, Math.floor(Number(n) || 0));
  const t = k === 0 ? 'Sin vidas' : k === 1 ? 'Te queda 1 vida' : `Te quedan ${k} vidas`;
  return lower ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}
/** Las tres líneas que explican el desafío, con sus números. */
export const challengeExplain = (def) => [
  `Gana ${def?.wins ?? CHALLENGE_DEFAULTS.wins} partidas contra compañeros.`,
  `Con ${def?.losses ?? CHALLENGE_DEFAULTS.losses} derrotas estás fuera.`,
  'Solo online, sin IA.',
];

// ---------------------------------------------------------------- definición

const config = (eventsContent) => (isObj(eventsContent?.config) ? eventsContent.config : {});

/** Premios por victorias, ordenados y saneados: [{ wins, reward, exclusive }]. */
function milestonesOf(list, target) {
  const out = [];
  const seen = new Set();
  for (const m of Array.isArray(list) ? list : []) {
    const w = int(m?.wins);
    if (!isObj(m) || w < 1 || w > target || seen.has(w)) continue;
    seen.add(w);
    out.push({ wins: w, reward: isObj(m.reward) ? { ...m.reward } : {}, exclusive: m.exclusive === true });
  }
  return out.sort((a, b) => a.wins - b.wins);
}

/**
 * Definición completa del desafío de un evento (o de un desafío suelto): config.challenge + lo que sobrescriba `src.challenge`
 * (evento) o el propio objeto (suelto). → { id, eventId, name, emoji, wins, losses, retryGold, mode,
 * lonelyAfterSec, rewards: [{ wins, reward, exclusive }], exclusive: { title, frame, emote }, tokens, standalone } | null
 */
export function challengeDef(eventsContent, ev) {
  if (!isObj(ev)) return null;
  const standalone = !isObj(ev.challenge) && Array.isArray(config(eventsContent).standaloneChallenges) && config(eventsContent).standaloneChallenges.includes(ev);
  const own = standalone ? ev : ev.challenge;
  if (!isObj(own) || typeof own.id !== 'string' || !own.id) return null;
  const base = { ...CHALLENGE_DEFAULTS, ...(isObj(config(eventsContent).challenge) ? config(eventsContent).challenge : {}) };
  const pick = (k) => (own[k] !== undefined ? own[k] : base[k]);
  const wins = int(pick('wins'), 1);
  const ex = isObj(own.exclusive) ? own.exclusive : {};
  return {
    id: own.id,
    eventId: standalone ? null : ev.id,
    name: typeof own.name === 'string' && own.name ? own.name : 'Desafío online',
    emoji: (standalone ? own.emoji : ev.emoji) || '🏆',
    wins,
    losses: int(pick('losses'), 1),
    retryGold: int(pick('retryGold')),
    mode: 'classic',   // las reglas del servidor solo aceptan salas clásicas de desafío
    lonelyAfterSec: int(pick('lonelyAfterSec')) || CHALLENGE_DEFAULTS.lonelyAfterSec,
    rewards: milestonesOf(Array.isArray(own.rewards) ? own.rewards : base.rewards, wins),
    exclusive: { title: str(ex.title, 60), frame: str(ex.frame, 60), emote: str(ex.emote, 60) },
    tokens: !standalone && isTokenEvent(ev),
    standalone,
  };
}

/** Dónde se guarda el estado: dentro del evento con fichas, o en byId['ch:<id>'] (evento sin fichas / desafío suelto). */
export const challengeStoreId = (def) => (def ? (def.tokens && def.eventId ? def.eventId : `${STANDALONE_PREFIX}${def.id}`) : null);

/** Clave de la edición (cola y «superado para siempre»): <id>__<edición>, o null si no vale para el servidor. */
export function challengeKey(defOrId, edition) {
  const id = typeof defOrId === 'string' ? defOrId : defOrId?.id;
  if (!id || edition == null || edition === '') return null;
  const k = `${id}__${edition}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  return CHALLENGE_KEY_RE.test(k) ? k : null;
}

/** Recompensa que se entrega por un premio: lo normal + (el exclusivo) los tres cosméticos. Sin eventTokens (van aparte). */
export function milestoneReward(def, m) {
  const { eventTokens, ...reward } = m?.reward || {};
  void eventTokens;
  if (m?.exclusive) {
    const ids = [def?.exclusive?.title, def?.exclusive?.frame, def?.exclusive?.emote].filter(Boolean);
    if (ids.length) reward.cosmetics = [...new Set([...(reward.cosmetics || []), ...ids])];
  }
  return reward;
}
/** Fichas de evento de un premio (0 si el desafío no pertenece a un evento con fichas). */
export const milestoneTokens = (def, m) => (def?.tokens ? int(m?.reward?.eventTokens) : 0);

// ---------------------------------------------------------------- estado

export function defaultChallengeState(edition = null) {
  return { edition: edition == null ? null : String(edition), status: 'idle', wins: 0, losses: 0, attempts: 0, paid: [], lastOpp: null, lastOppAt: 0, lastRoom: null, pending: null, completedAt: 0 };
}

/** Estado saneado (idempotente; conserva campos desconocidos). Devuelve un objeto NUEVO. */
export function normalizeChallengeState(s) {
  const src = isObj(s) ? s : {};
  const p = isObj(src.pending) && str(src.pending.room, 60) ? { room: str(src.pending.room, 60), opp: str(src.pending.opp), at: int(src.pending.at) } : null;
  return {
    ...src,
    edition: src.edition == null ? null : String(src.edition),
    status: CHALLENGE_STATUSES.includes(src.status) ? src.status : 'idle',
    wins: int(src.wins),
    losses: int(src.losses),
    attempts: int(src.attempts),
    paid: [...new Set((Array.isArray(src.paid) ? src.paid : []).map((n) => int(n)).filter((n) => n > 0))].sort((a, b) => a - b),
    lastOpp: str(src.lastOpp),
    lastOppAt: int(src.lastOppAt),
    lastRoom: str(src.lastRoom, 60),
    pending: p,
    completedAt: int(src.completedAt),
  };
}

const fail = (code) => { const e = new Error(`desafío: ${code}`); e.code = code; return e; };

/** Entrar (gratis). done = ya superado en esta edición (save.events.challengesDone). Lanza .code 'completed' | 'active' | 'out'. */
export function enterChallenge(state, { done = false } = {}) {
  const st = normalizeChallengeState(state);
  if (done || st.status === 'completed') throw fail('completed');
  if (st.status === 'active') throw fail('active');
  if (st.status === 'out') throw fail('out');
  return { ...st, status: 'active', wins: 0, losses: 0, attempts: st.attempts + 1, pending: null };
}

/** Reintentar tras quedar fuera (las monedas las cobra el sistema). Lanza .code 'completed' | 'notOut'. */
export function retryChallenge(state, { done = false } = {}) {
  const st = normalizeChallengeState(state);
  if (done || st.status === 'completed') throw fail('completed');
  if (st.status !== 'out') throw fail('notOut');
  return { ...st, status: 'active', wins: 0, losses: 0, attempts: st.attempts + 1, pending: null };
}

/** La batalla ha empezado: se apunta la sala (si se queda así al arrancar el juego = abandono = derrota). */
export function markChallengeBattle(state, { room, opp = null, at = 0 } = {}) {
  const st = normalizeChallengeState(state);
  if (st.status !== 'active' || !str(room, 60)) return st;
  return { ...st, pending: { room: str(room, 60), opp: str(opp), at: int(at) } };
}

/**
 * Resultado de una partida del desafío. result: 'win' | 'lose' | 'draw' (abandonar = 'lose').
 * → { state, counted, newlyPaid: [premio], completed, out }. No cuenta (counted: false) si el desafío no está en marcha o
 * si esa sala ya se apuntó (una partida = un resultado, aunque se avise dos veces).
 */
export function applyChallengeResult(state, def, { result, opp = null, room = null, now = 0 } = {}) {
  const st = normalizeChallengeState(state);
  const none = { state: st, counted: false, newlyPaid: [], completed: false, out: false };
  if (!def || st.status !== 'active') return none;
  const r = str(room, 60);
  if (r && st.lastRoom === r) return none;
  const next = { ...st, pending: null, lastRoom: r || st.lastRoom, lastOpp: str(opp) || st.lastOpp, lastOppAt: str(opp) ? int(now) : st.lastOppAt };
  const newlyPaid = [];
  let completed = false; let out = false;
  if (result === 'win') {
    next.wins = st.wins + 1;
    const paid = new Set(st.paid);
    for (const m of def.rewards) if (m.wins <= next.wins && !paid.has(m.wins)) { paid.add(m.wins); newlyPaid.push(m); }
    next.paid = [...paid].sort((a, b) => a - b);
    if (next.wins >= def.wins) { next.status = 'completed'; next.completedAt = int(now) || 1; completed = true; }
  } else if (result === 'lose') {
    next.losses = st.losses + 1;
    if (next.losses >= def.losses) { next.status = 'out'; out = true; }
  }
  return { state: next, counted: true, newlyPaid, completed, out };
}

/**
 * Rival anterior, que no puede repetir (o null). SPEC C: «nunca dos veces seguidas contra el mismo rival», sin caducidad: solo
 * deja de bloquear cuando se juega contra OTRO compañero (applyChallengeResult cambia lastOpp). Si solo quedan esos dos en el
 * desafío, se sigue esperando y la pantalla lo explica.
 */
export function previousOpponent(state) {
  return normalizeChallengeState(state).lastOpp;
}

/**
 * Lo que enseña la pestaña «Desafío online». info = { done (superado en esta edición), gold (saldo) }.
 * → { status, wins, losses, target, maxLosses, attempts, retryGold, milestones: [{ wins, reward, paid, exclusive, reached }],
 *     exclusive: { title, frame, emote }, canEnter, canSearch, canRetry, missingGold, reason }
 */
export function challengeView(state, def, { done = false, gold = 0 } = {}) {
  const st = normalizeChallengeState(state);
  const status = done || st.status === 'completed' ? 'completed' : st.status;
  const paid = new Set(st.paid);
  const wins = status === 'completed' ? Math.max(st.wins, def?.wins || 0) : st.wins;
  const retryGold = def?.retryGold ?? CHALLENGE_DEFAULTS.retryGold;
  const missingGold = status === 'out' ? Math.max(0, retryGold - int(gold)) : 0;
  return {
    status, wins, losses: st.losses, target: def?.wins ?? CHALLENGE_DEFAULTS.wins, maxLosses: def?.losses ?? CHALLENGE_DEFAULTS.losses,
    attempts: st.attempts, retryGold,
    milestones: (def?.rewards || []).map((m) => ({ wins: m.wins, reward: { ...m.reward }, exclusive: m.exclusive, paid: paid.has(m.wins) || (status === 'completed' && done), reached: wins >= m.wins })),
    exclusive: { ...(def?.exclusive || { title: null, frame: null, emote: null }) },
    completedAt: st.completedAt,
    canEnter: status === 'idle',
    canSearch: status === 'active',
    canRetry: status === 'out' && missingGold === 0,
    missingGold,
    reason: status === 'completed' ? 'completed' : status === 'out' ? (missingGold ? 'gold' : 'out') : status === 'idle' ? 'idle' : null,
  };
}

/** Datos del cuadro de resultados (puro): puntos, corazones y lo que acaba de pasar. r = lo que devuelve recordResult. */
export function challengeResultData(r) {
  const v = r?.view;
  if (!v) return null;
  return {
    wins: v.wins, target: v.target, losses: v.losses, maxLosses: v.maxLosses, hearts: Math.max(0, v.maxLosses - v.losses),
    completed: !!r.completed, out: !!r.out, counted: r.counted !== false, retryGold: v.retryGold,
    paid: (r.paid || []).map((p) => ({ wins: p.wins, exclusive: !!p.exclusive, reward: p.reward, eventTokens: p.eventTokens || 0 })),
    title: r.completed ? '¡Desafío superado!' : r.out ? 'Estás fuera' : `${v.wins} de ${v.target} victorias`,
  };
}
