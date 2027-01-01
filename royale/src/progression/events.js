// Eventos 2.0 (design/events_2/ARCHITECTURE.md §4.1): calendario con ediciones que vuelven cada año, fichas del evento,
// Camino del evento (15 pasos por fichas GANADAS), tienda de fichas y cierre de la edición (fichas sobrantes → oro).
// save.events = { seen, byId: { <eventId>: { edition, earned, balance, claimed, purchased, daily, startedAt, welcomed,
//   challenge? (antiguo) } }, editions: { <eventId>: última edición vista }, challengesDone, challenges: { <clave>: estado del
//   desafío }, closed: { "<eventId>|<edición>": lo que quedó de una edición cerrada }, notices, teacher: { off, challengesOff, forced } }
// PURO: sin DOM, sin ctx y sin reloj propio (quien llama pasa `now`). Las fechas son locales del dispositivo, como antes.

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const nonNegInt = (v) => Math.max(0, Math.floor(num(v)));
const pad = (n) => String(n).padStart(2, '0');
const DAY_MS = 86400000;
export const EVENT_TOKEN_MAX = 1000000;
export const FORCED_DAYS = [1, 3, 7];
export const UNCAPPED_KINDS = ['mission', 'challenge', 'welcome', 'gift'];
export const EARN_DEFAULTS = { win: 10, crown: 1, onlineWinBonus: 5, mathCorrect: 1, dailyCap: { battle: 120, math: 30 } };

const toDate = (v) => (v instanceof Date ? v : new Date(v));
/** Fecha local → "YYYY-MM-DDTHH:MM:SS" (sin zona: se lee como hora local, igual que las fechas de content/events.json). */
export function localIso(d) {
  const x = toDate(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}:${pad(x.getSeconds())}`;
}
/** "MM-DD" → { m, d } o null si no es un día real (29 de febrero no vale: no existe todos los años). */
export function parseMonthDay(s) {
  const m = /^(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return null;
  const mo = Number(m[1]); const d = Number(m[2]);
  if (mo < 1 || mo > 12 || d < 1 || d > [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]) return null;
  return { m: mo, d };
}
const eventsList = (c) => (Array.isArray(c) ? c : Array.isArray(c?.events) ? c.events : Array.isArray(c?.events?.events) ? c.events.events : []);
const eventsConfig = (c) => (isObj(c?.config) ? c.config : isObj(c?.events?.config) ? c.events.config : {});
export const isTokenEvent = (ev) => isObj(ev?.token) && Array.isArray(ev?.road);

/**
 * Todas las ediciones «de calendario» de un evento alrededor de `now` (sin las forzadas por el profe), ordenadas.
 * → [{ id, start: Date, end: Date }]
 */
export function scheduledEditions(ev, now = new Date()) {
  const n = toDate(now);
  const sch = ev?.schedule;
  const out = [];
  if (isObj(sch) && sch.repeat === 'yearly') {
    const a = parseMonthDay(sch.from); const b = parseMonthDay(sch.to);
    if (!a || !b) return out;
    const wraps = b.m < a.m || (b.m === a.m && b.d < a.d);
    for (let y = n.getFullYear() - 1; y <= n.getFullYear() + 1; y++) {
      out.push({ id: String(y), start: new Date(y, a.m - 1, a.d, 0, 0, 0), end: new Date(y + (wraps ? 1 : 0), b.m - 1, b.d, 23, 59, 59) });
    }
  } else if (isObj(sch) && sch.repeat === 'dates') {
    for (const e of Array.isArray(sch.editions) ? sch.editions : []) {
      const s = new Date(e?.start); const f = new Date(e?.end);
      if (Number.isNaN(s.getTime()) || Number.isNaN(f.getTime())) continue;
      out.push({ id: String(e.id ?? s.getFullYear()), start: s, end: f });
    }
  } else if (ev?.start || ev?.end) {
    const s = ev.start ? new Date(ev.start) : new Date(0); const f = ev.end ? new Date(ev.end) : new Date(8640000000000000);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(f.getTime())) out.push({ id: String(ev.start ? s.getFullYear() : 'siempre'), start: s, end: f });
  }
  return out.sort((x, y) => x.start - y.start);
}

/** Edición en curso y siguiente de un evento (por calendario). → { current: { id, start, end } | null, next: {...} | null } (ISO local) */
export function eventEditions(ev, now = new Date()) {
  const n = toDate(now);
  const iso = (e) => (e ? { id: e.id, start: localIso(e.start), end: localIso(e.end) } : null);
  const list = scheduledEditions(ev, n);
  return { current: iso(list.find((e) => n >= e.start && n <= e.end)), next: iso(list.find((e) => e.start > n)) };
}

/** Ajustes del profe saneados: { off: { id: true }, challengesOff, forced: { id: { start, end } (ms) } }. */
export function normalizeTeacher(t) {
  const src = isObj(t) ? t : {};
  const off = {}; for (const [k, v] of Object.entries(isObj(src.off) ? src.off : {})) if (v) off[k] = true;
  const forced = {};
  for (const [k, v] of Object.entries(isObj(src.forced) ? src.forced : {})) {
    const s = num(v?.start); const e = num(v?.end);
    if (s > 0 && e > s) forced[k] = { start: s, end: e };
  }
  return { ...src, off, challengesOff: src.challengesOff === true, forced };
}

/**
 * Id de la edición de prueba del profe («Empezar ahora»): "t<año del inicio>". Es la MISMA para todos los dispositivos que la
 * empiecen ese año (aunque sea otro día) y si el profe la para y la vuelve a empezar: así los compañeros comparten la cola
 * del desafío y lo ya ganado / cobrado en esa edición de prueba se conserva (no se vuelve a pagar).
 */
export const forcedEdition = (f) => `t${toDate(num(f?.start)).getFullYear()}`;

/**
 * Eventos activos ahora, con las fechas CONCRETAS de su edición: copias de la definición con start / end (ISO local) y
 * edition. Así todo lo que ya leía content.activeEvents (premios, tienda, misiones, Inicio) funciona con eventos anuales.
 * teacher.off[id] lo quita; teacher.forced[id] = { start, end } (ms) lo activa fuera de fecha con edición "t<AAAA>" (forcedEdition).
 */
export function resolveActiveEvents(eventsContent, now = new Date(), teacher = null) {
  const n = toDate(now);
  const t = normalizeTeacher(teacher);
  const out = [];
  for (const ev of eventsList(eventsContent)) {
    if (!ev || !ev.id || ev.enabled === false || t.off[ev.id]) continue;
    const cur = eventEditions(ev, n).current;
    if (cur) { out.push({ ...ev, start: cur.start, end: cur.end, edition: cur.id }); continue; }
    const f = t.forced[ev.id];
    if (f && n.getTime() >= f.start && n.getTime() <= f.end) out.push({ ...ev, start: localIso(new Date(f.start)), end: localIso(new Date(f.end)), edition: forcedEdition(f), forced: true });
  }
  return out;
}

/** Próxima edición de cualquier evento con fichas que el profe no haya apagado. → { ev, start, end, edition } | null */
export function nextEvent(eventsContent, now = new Date(), teacher = null) {
  const n = toDate(now);
  const t = normalizeTeacher(teacher);
  let best = null;
  for (const ev of eventsList(eventsContent)) {
    if (!ev || ev.enabled === false || t.off[ev.id] || !isTokenEvent(ev)) continue;
    const nx = eventEditions(ev, n).next;
    if (nx && (!best || Date.parse(nx.start) < Date.parse(best.start))) best = { ev, start: nx.start, end: nx.end, edition: nx.id };
  }
  return best;
}

// ---------------------------------------------------------------- estado guardado

export function defaultEventsState() {
  return { seen: [], byId: {}, editions: {}, challengesDone: {}, challenges: {}, closed: {}, notices: [], teacher: { off: {}, challengesOff: false, forced: {} } };
}
/** Clave de save.events.closed para una edición cerrada: "<eventId>|<edición>". */
export const closedKey = (id, edition) => `${id}|${edition}`;
/** Ediciones cerradas que se recuerdan por evento (para no volver a pagar si la misma edición se abre otra vez). */
export const CLOSED_KEEP = 6;
/** Estado de UN evento (una edición). challenge se conserva tal cual: es de eventChallenge.js. */
export function normalizeEventState(s) {
  const src = isObj(s) ? s : {};
  const earned = Math.min(EVENT_TOKEN_MAX, nonNegInt(src.earned));
  const d = isObj(src.daily) ? src.daily : {};
  const purchased = {};
  for (const [k, v] of Object.entries(isObj(src.purchased) ? src.purchased : {})) if (nonNegInt(v) > 0) purchased[k] = nonNegInt(v);
  return {
    ...src,
    edition: src.edition == null ? null : String(src.edition),
    earned,
    balance: Math.min(earned, nonNegInt(src.balance)),
    claimed: [...new Set((Array.isArray(src.claimed) ? src.claimed : []).filter((id) => typeof id === 'string' && id))],
    purchased,
    daily: { ...d, key: typeof d.key === 'string' ? d.key : null, battle: nonNegInt(d.battle), math: nonNegInt(d.math) },
    startedAt: Math.max(0, num(src.startedAt)),
    welcomed: src.welcomed === true,
  };
}
/** Normaliza save.events (idempotente; conserva campos desconocidos; sanea números y listas). Devuelve un objeto NUEVO. */
export function normalizeEventsState(s) {
  const src = isObj(s) ? s : {};
  const byId = {};
  for (const [id, st] of Object.entries(isObj(src.byId) ? src.byId : {})) if (isObj(st)) byId[id] = normalizeEventState(st);
  const editions = {};
  for (const [id, e] of Object.entries(isObj(src.editions) ? src.editions : {})) if (e != null) editions[id] = String(e);
  const done = {};
  for (const [k, v] of Object.entries(isObj(src.challengesDone) ? src.challengesDone : {})) if (v) done[k] = num(v, 1) || 1;
  // Progreso de cada desafío por clave de edición (<id>__<edición>): NUNCA se borra al cerrar el evento (premios una vez).
  const challenges = {};
  for (const [k, v] of Object.entries(isObj(src.challenges) ? src.challenges : {})) if (isObj(v)) challenges[k] = { ...v };
  // Lo que queda de cada edición cerrada (fichas ganadas, pasos reclamados, compras): si la MISMA edición se vuelve a abrir
  // (el profe la para y la vuelve a empezar, o cambia la fecha del dispositivo) se recupera en vez de pagar otra vez.
  const closed = {};
  for (const [k, v] of Object.entries(isObj(src.closed) ? src.closed : {})) if (isObj(v) && k.includes('|')) closed[k] = normalizeEventState(v);
  return {
    ...src,
    seen: Array.isArray(src.seen) ? src.seen.slice() : [],
    byId,
    editions,
    challengesDone: done,
    challenges,
    closed,
    notices: (Array.isArray(src.notices) ? src.notices : []).filter(isObj).slice(-12),
    teacher: normalizeTeacher(src.teacher),
  };
}
/** Estado nuevo de una edición. */
export function newEventState(edition, now = 0) {
  return normalizeEventState({ edition, earned: 0, balance: 0, claimed: [], purchased: {}, daily: { key: null, battle: 0, math: 0 }, startedAt: Math.max(0, num(now)), welcomed: false });
}

// ---------------------------------------------------------------- fichas

/** Reglas de fichas de un evento: config.earn del contenido + lo que el evento sobrescriba en ev.earn. */
export function tokenRules(eventsContent, ev = null) {
  const cfg = eventsConfig(eventsContent).earn || {};
  const own = isObj(ev?.earn) ? ev.earn : {};
  const out = { ...EARN_DEFAULTS, dailyCap: { ...EARN_DEFAULTS.dailyCap } };
  for (const src of [cfg, own]) {
    for (const k of ['win', 'crown', 'onlineWinBonus', 'mathCorrect']) if (Number.isFinite(Number(src[k])) && Number(src[k]) >= 0) out[k] = Number(src[k]);
    for (const k of ['battle', 'math']) if (Number(src.dailyCap?.[k]) > 0) out.dailyCap[k] = Number(src.dailyCap[k]);
  }
  return out;
}

/**
 * Suma fichas. kind 'battle' y 'math' tienen tope diario (rules.dailyCap); 'mission', 'challenge', 'welcome' y 'gift' no.
 * → { state, gained, capped, justCapped } (capped: el tope de hoy de ese tipo ya está lleno; justCapped: se llenó AHORA)
 */
export function earnTokens(evState, { kind = 'gift', amount = 0 } = {}, rules = null, dayKey = null) {
  const st = normalizeEventState(evState);
  const want = nonNegInt(amount);
  let gained = want; let capped = false; let justCapped = false;
  if (kind === 'battle' || kind === 'math') {
    const cap = nonNegInt((rules || EARN_DEFAULTS).dailyCap?.[kind] ?? EARN_DEFAULTS.dailyCap[kind]);
    if (st.daily.key !== dayKey) st.daily = { ...st.daily, key: dayKey, battle: 0, math: 0 };
    const before = st.daily[kind];
    gained = Math.max(0, Math.min(want, cap - before));
    st.daily = { ...st.daily, [kind]: before + gained };
    capped = st.daily[kind] >= cap;
    justCapped = capped && before < cap;
  }
  gained = Math.min(gained, EVENT_TOKEN_MAX - st.earned);
  st.earned += gained; st.balance += gained;
  if (kind === 'welcome') st.welcomed = true;
  return { state: st, gained, capped, justCapped };
}

/** Fichas de hoy por tipo (0 si el contador es de otro día). */
export function tokensToday(evState, dayKey) {
  const st = normalizeEventState(evState);
  return st.daily.key === dayKey ? { battle: st.daily.battle, math: st.daily.math } : { battle: 0, math: 0 };
}

// ---------------------------------------------------------------- Camino del evento

export function eventRoadSteps(ev) {
  return (Array.isArray(ev?.road) ? ev.road : []).filter((s) => isObj(s) && typeof s.id === 'string').map((s) => ({ ...s, tokens: num(s.tokens) })).sort((a, b) => a.tokens - b.tokens);
}
/**
 * Estado del Camino: { steps: [{ ...step, reached, claimed, claimable }], claimableCount, next, prev, pct, earned, max }.
 * reached = fichas GANADAS (earned) ≥ fichas del paso: gastar en la tienda nunca hace retroceder.
 */
export function eventRoadState(evState, ev) {
  const st = normalizeEventState(evState);
  const claimed = new Set(st.claimed);
  const steps = eventRoadSteps(ev).map((s) => { const reached = st.earned >= s.tokens; const c = claimed.has(s.id); return { ...s, reached, claimed: c, claimable: reached && !c }; });
  const next = steps.find((x) => !x.reached) || null;
  const prevStep = [...steps].reverse().find((x) => x.reached) || null;
  const prev = prevStep ? prevStep.tokens : 0;
  const max = steps.length ? steps[steps.length - 1].tokens : 0;
  const pct = next ? Math.max(0, Math.min(1, (st.earned - prev) / Math.max(1, next.tokens - prev))) : 1;
  return { steps, claimableCount: steps.filter((x) => x.claimable).length, next, prev, pct, earned: st.earned, max };
}
const fail = (code, msg) => { const e = new Error(msg); e.code = code; throw e; };
/** Reclama un paso (una sola vez). → { state, step } o lanza Error con .code 'unknown' | 'locked' | 'claimed'. */
export function claimEventRoadStep(evState, ev, stepId) {
  const step = eventRoadSteps(ev).find((x) => x.id === stepId);
  if (!step) fail('unknown', `Paso del Camino del evento desconocido: ${stepId}`);
  const st = normalizeEventState(evState);
  if (st.claimed.includes(step.id)) fail('claimed', `Paso ya reclamado: ${stepId}`);
  if (st.earned < step.tokens) fail('locked', `Paso aún no alcanzado: ${stepId}`);
  st.claimed = [...st.claimed, step.id];
  return { state: st, step };
}
/** Carta exclusiva del evento (la del paso con reward.card) o null. */
export function eventCardId(ev) { return eventRoadSteps(ev).find((s) => s.reward?.card)?.reward.card || null; }

// ---------------------------------------------------------------- tienda de fichas

/** Días completos desde que empezó la edición (0 = primer día). */
export function editionDayIndex(ev, now = new Date()) {
  const s = new Date(ev?.start); const n = toDate(now);
  if (Number.isNaN(s.getTime())) return 0;
  const a = new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime(); const b = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / DAY_MS));
}
/**
 * Ofertas de la tienda de fichas: las fijas (stock por edición, clave = id) y la(s) del día (rotation.pool[dayIndex % n],
 * stock por día, clave = "<id>@<dayKey>"). → [{ ...offer, key, left, soldOut, owned, locked, reason, daily }]
 * owned: cosmético que ya se tiene; locked/reason 'card': fragmentos de la carta del evento sin tener aún la carta.
 */
export function tokenShopOffers(ev, evState, { dayKey = null, dayIndex = 0, ownsCard = () => false, ownsCosmetic = () => false } = {}) {
  const st = normalizeEventState(evState);
  const shop = isObj(ev?.tokenShop) ? ev.tokenShop : {};
  const mk = (o, daily) => {
    const key = daily ? `${o.id}@${dayKey}` : o.id;
    const stock = Math.max(1, nonNegInt(o.stock ?? 1));
    const left = Math.max(0, stock - (st.purchased[key] || 0));
    const owned = o.kind === 'cosmetic' && !!ownsCosmetic(o.item?.cosmeticId);
    const locked = o.requiresCard === true && !ownsCard(o.item?.cardId);
    return { ...o, key, stock, left, soldOut: left <= 0, owned, locked, reason: locked ? 'card' : null, daily };
  };
  const out = (Array.isArray(shop.offers) ? shop.offers : []).filter((o) => isObj(o) && o.id).map((o) => mk(o, false));
  const pool = (Array.isArray(shop.rotation?.pool) ? shop.rotation.pool : []).filter((o) => isObj(o) && o.id);
  const per = Math.min(pool.length, Math.max(1, nonNegInt(shop.rotation?.perDay ?? 1)));
  for (let i = 0; i < per; i++) out.push(mk(pool[(nonNegInt(dayIndex) + i) % pool.length], true));
  return out;
}
/** Compra una oferta con fichas del SALDO. → { state, offer } o lanza .code 'unknown' | 'soldout' | 'tokens' | 'locked' | 'owned'. */
export function buyTokenOffer(evState, ev, key, info = {}) {
  const offer = tokenShopOffers(ev, evState, info).find((o) => o.key === key);
  if (!offer) fail('unknown', `Oferta desconocida: ${key}`);
  if (offer.owned) fail('owned', 'Ya lo tienes');
  if (offer.locked) fail('locked', 'Consigue antes la carta');
  if (offer.soldOut) fail('soldout', 'Agotado');
  const st = normalizeEventState(evState);
  const price = nonNegInt(offer.price?.tokens);
  if (st.balance < price) { const e = new Error('Faltan fichas'); e.code = 'tokens'; e.missing = price - st.balance; throw e; }
  st.balance -= price;
  st.purchased = { ...st.purchased, [offer.key]: (st.purchased[offer.key] || 0) + 1 };
  return { state: st, offer };
}

// ---------------------------------------------------------------- final de la edición

/**
 * Cierre de una edición: pasos alcanzados sin reclamar (se entregan solos) y fichas sobrantes → oro.
 * → { tokens, gold, autoClaim: [step] }
 */
export function closeEdition(evState, ev) {
  const st = normalizeEventState(evState);
  const autoClaim = eventRoadState(st, ev).steps.filter((s) => s.claimable).map(({ reached, claimed, claimable, ...s }) => s);
  const per = Math.max(0, num(ev?.token?.goldPerToken, 5));
  return { tokens: st.balance, gold: Math.round(st.balance * per), autoClaim };
}

/** «19 de octubre» (día y mes de una fecha ISO local). */
export const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function dayMonthText(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} de ${MONTHS_ES[d.getMonth()]}`; }
/** Días (redondeando hacia arriba) hasta una fecha. */
export function daysUntil(iso, now = new Date()) { const t = Date.parse(iso); return Number.isFinite(t) ? Math.max(0, Math.ceil((t - toDate(now).getTime()) / DAY_MS)) : 0; }
