// ctx.eventChallenge — Desafío online de los eventos (design/events_2/ARCHITECTURE.md §4.3 y §5). La lógica pura está en
// eventChallenge.js; aquí se guarda el progreso, se cobran las monedas del reintento, se entregan los premios (una sola vez por
// edición) y se habla con la sesión Online (cola propia del desafío; NUNCA la IA).
//
//   view(id)                       lo que enseña la pestaña (estado, victorias, derrotas, premios, botones)
//   availability(id)               'ok' | 'locked' | 'noOnline' | 'noClass' | 'off' | 'ended' | 'rulesOld'   (sin red: usa la última sonda)
//   check(session, id)             sonda del servidor (reglas antiguas, clase borrada, marca «superado») → availability
//   enter(id) · retry(id)          → { ok, view } | { ok: false, reason, missing? }
//   search(session, id, { nick, avatar, onLonely, onBlocked })   → { match, ev: { eventId, key }, def }   (lanza Error con .code)
//   cancelSearch(session)
//   battleStarted(id, { room, opp })      la partida ha empezado (si se queda así = abandono = derrota)
//   battleCancelled(id, { room })        la sala no llegó a empezar estando aquí: se quita la marca (no cuenta)
//   recordResult(id, { result, opp, room, session? })   → { view, paid: [resumen], completed, out, counted }
//   settleAbandon(pending)         partida online del desafío abandonada (onlineStats.settleOnlinePending) → derrota
// `id` es el id del evento (o 'ch:<id>' / el id de un desafío suelto de config.standaloneChallenges).
// Eventos del bus: eventChallenge:changed { eventId, key, status } · eventChallenge:completed { eventId, key, cosmetics }.
import { now as clockNow } from '../core/time.js';
import { loadOnlineConfig } from '../net/onlineConfig.js';
import { probe as probeServer, isDone as serverDone, markDone as serverMarkDone } from '../net/eventChallengeService.js';
import { eventEditions, isTokenEvent } from './events.js';
import {
  challengeDef, challengeKey, challengeStoreId, defaultChallengeState, normalizeChallengeState, enterChallenge, retryChallenge, markChallengeBattle,
  applyChallengeResult, previousOpponent, challengeView, milestoneReward, milestoneTokens, challengeExplain, CHALLENGE_MESSAGES, STANDALONE_PREFIX,
} from './eventChallenge.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function createEventChallenge(ctx, opts = {}) {
  const content = () => ctx.content || {};
  const emit = (e, p) => { try { ctx.bus?.emit?.(e, p); } catch { /* nada */ } };
  const persist = () => { try { ctx.store.saveNow?.(); } catch { /* nada */ } };
  const nowMs = () => clockNow().getTime();
  const save = () => ctx.store?.get?.() || {};
  const onlineConfigured = opts.onlineConfigured || (() => { try { return !!loadOnlineConfig(content()).config; } catch { return false; } });
  const standalone = () => (Array.isArray(content().events?.config?.standaloneChallenges) ? content().events.config.standaloneChallenges : []);
  const probes = new Map();   // `${code}|${key}` → 'ok' | 'rulesOld' | 'noClass' (última respuesta del servidor)

  // ------------------------------------------------------------ a qué desafío se refiere un id
  /** → { id, def, storeId, edition, key, active, tokens } | null */
  function subject(id) {
    if (!id) return null;
    const evDef = ctx.events?.def?.(id) || (content().events?.events || []).find((e) => e.id === id) || null;
    if (evDef) {
      const def = challengeDef(content().events, evDef);
      if (!def) return null;
      const live = ctx.events?.get ? ctx.events.get(id) : (content().activeEvents || []).find((e) => e.id === id) || null;
      const edition = live?.edition ?? null;
      return { id, def, storeId: challengeStoreId(def), edition, key: challengeKey(def, edition), active: !!live, tokens: def.tokens };
    }
    const raw = String(id).startsWith(STANDALONE_PREFIX) ? String(id).slice(STANDALONE_PREFIX.length) : String(id);
    const ch = standalone().find((c) => c?.id === raw);
    const def = ch ? challengeDef(content().events, ch) : null;
    if (!def) return null;
    const cur = ch.enabled === false ? null : eventEditions(ch, clockNow()).current;
    return { id: `${STANDALONE_PREFIX}${def.id}`, def, storeId: challengeStoreId(def), edition: cur?.id ?? null, key: challengeKey(def, cur?.id ?? null), active: !!cur, tokens: false };
  }
  /** Todos los desafíos que existen ahora (eventos activos con desafío + sueltos en fecha). */
  function list() {
    const out = [];
    for (const ev of (ctx.events?.active?.() || content().activeEvents || [])) { const s = subject(ev.id); if (s) out.push(s); }
    for (const ch of standalone()) { const s = subject(`${STANDALONE_PREFIX}${ch?.id}`); if (s?.active) out.push(s); }
    return out;
  }

  // ------------------------------------------------------------ estado guardado
  const slot = (sub) => save().events?.byId?.[sub.storeId] || null;
  /**
   * Progreso del desafío de ESTA edición: save.events.challenges[<clave>] (no se borra nunca: si la misma edición vuelve a
   * abrirse, sigue fuera / con sus premios cobrados). Las partidas guardadas antes lo tenían en byId[<evento>].challenge:
   * se lee de ahí si es de la misma edición (y la siguiente escritura lo pasa a challenges).
   */
  function stateOf(sub) {
    if (!sub) return defaultChallengeState(null);
    const own = sub.key ? save().events?.challenges?.[sub.key] : null;
    if (isObj(own)) return normalizeChallengeState({ ...own, edition: String(sub.edition) });
    const raw = slot(sub)?.challenge;
    const st = isObj(raw) ? normalizeChallengeState(raw) : null;
    // Otra edición (el desafío ha vuelto): empieza de cero. El de la edición pasada ya entregó sus premios.
    if (!st || (sub.edition != null && st.edition !== String(sub.edition))) return defaultChallengeState(sub.edition);
    return st;
  }
  const isDone = (sub) => !!(sub?.key && save().events?.challengesDone?.[sub.key]);
  /** El estado de un evento con fichas lo crea ctx.events (sync): sin él no se juega (el evento no está abierto). */
  function ready(sub) {
    if (!sub?.active || !sub.key) return false;
    if (!sub.tokens) return true;
    if (!slot(sub)) { try { ctx.events?.sync?.(); } catch { /* nada */ } }
    const s = slot(sub);
    return !!s && String(s.edition) === String(sub.edition);
  }
  function write(sub, st, extra = null) {
    let ok = false;
    ctx.store.update((s) => {
      s.events = isObj(s.events) ? s.events : {};
      s.events.byId = isObj(s.events.byId) ? s.events.byId : {};
      if (sub.tokens && !isObj(s.events.byId[sub.storeId])) return;
      s.events.challenges = isObj(s.events.challenges) ? s.events.challenges : {};
      s.events.challenges[sub.key] = { ...st, edition: String(sub.edition) };
      // La copia antigua dentro del estado del evento ya no hace falta (así no hay dos versiones).
      const cur = s.events.byId[sub.storeId];
      if (isObj(cur) && 'challenge' in cur) { const { challenge, ...rest } = cur; void challenge; s.events.byId[sub.storeId] = rest; }
      if (extra) extra(s.events, s);
      ok = true;
    });
    return ok;
  }
  const monedas = () => { try { return Number(ctx.wallet?.get?.().gold) || 0; } catch { return 0; } };

  // ------------------------------------------------------------ disponibilidad
  const classCode = () => { const c = save().online?.classCode; return typeof c === 'string' && c ? c : null; };
  function availability(id) {
    const sub = subject(id);
    if (!sub) return 'ended';
    const evId = sub.def.eventId || sub.id;
    if (ctx.events?.challengeEnabled && !ctx.events.challengeEnabled(evId)) return 'off';
    if (!sub.active || !sub.key) return 'ended';
    try { if (ctx.tutorial?.rankedLocked?.()) return 'locked'; } catch { /* nada */ }
    if (!onlineConfigured()) return 'noOnline';
    const code = classCode();
    if (!code || !save().online?.nick) return 'noClass';
    const p = probes.get(`${code}|${sub.key}`);
    if (p === 'rulesOld' || p === 'noClass') return p;
    return 'ok';
  }
  /**
   * Pregunta al servidor (sesión Online ya conectada): reglas antiguas, clase que ya no existe y la marca «superado» (si el
   * dispositivo lo superó y la marca falta, se vuelve a escribir; si el servidor la tiene, el dispositivo la respeta).
   * → availability(id). Nunca lanza.
   */
  async function check(session, id) {
    const sub = subject(id);
    const code = classCode();
    const fb = session?.fb;
    if (!sub?.key || !code || !fb?.uid) return availability(id);
    let p = 'offline';
    try { p = await probeServer(fb, code, sub.key); } catch { p = 'offline'; }
    if (p !== 'offline') probes.set(`${code}|${sub.key}`, p);
    if (p === 'ok') {
      try {
        if (isDone(sub)) serverMarkDone(fb, code, sub.key).catch(() => {});
        else if (await serverDone(fb, code, sub.key)) {
          ctx.store.update((s) => { s.events = isObj(s.events) ? s.events : {}; s.events.challengesDone = { ...(s.events.challengesDone || {}), [sub.key]: nowMs() }; });
          persist();
          emit('eventChallenge:changed', { eventId: sub.id, key: sub.key, status: 'completed' });
        }
      } catch { /* nada */ }
    }
    return availability(id);
  }

  // ------------------------------------------------------------ vista
  function view(id) {
    const sub = subject(id);
    if (!sub) return null;
    const v = challengeView(stateOf(sub), sub.def, { done: isDone(sub), gold: monedas() });
    const av = availability(id);
    return { ...v, eventId: sub.id, key: sub.key, name: sub.def.name, emoji: sub.def.emoji, explain: challengeExplain(sub.def), availability: av,
      canEnter: v.canEnter && av === 'ok', canSearch: v.canSearch && av === 'ok',
      text: v.status === 'completed' ? CHALLENGE_MESSAGES.completed : av !== 'ok' ? CHALLENGE_MESSAGES[av] : v.status === 'out' ? CHALLENGE_MESSAGES.out : null };
  }
  const changed = (sub, st) => emit('eventChallenge:changed', { eventId: sub.id, key: sub.key, status: st.status });

  // ------------------------------------------------------------ entrar / reintentar
  function enter(id) {
    const sub = subject(id);
    if (!sub) return { ok: false, reason: 'ended' };
    const av = availability(id);
    if (av !== 'ok') return { ok: false, reason: av };
    if (!ready(sub)) return { ok: false, reason: 'ended' };
    let st;
    try { st = enterChallenge(stateOf(sub), { done: isDone(sub) }); } catch (e) { return { ok: false, reason: e.code || 'ended' }; }
    if (!write(sub, st)) return { ok: false, reason: 'ended' };
    persist(); changed(sub, st);
    return { ok: true, view: view(id) };
  }
  function retry(id) {
    const sub = subject(id);
    if (!sub) return { ok: false, reason: 'ended' };
    const av = availability(id);
    if (av !== 'ok') return { ok: false, reason: av };   // sin poder jugar no se cobran monedas
    if (!ready(sub)) return { ok: false, reason: 'ended' };
    let st;
    try { st = retryChallenge(stateOf(sub), { done: isDone(sub) }); } catch (e) { return { ok: false, reason: e.code || 'ended' }; }
    const cost = sub.def.retryGold;
    if (cost > 0) {
      const missing = Math.max(0, cost - monedas());
      if (missing > 0 || !ctx.wallet?.spend?.({ gold: cost }, 'eventChallenge:retry')) return { ok: false, reason: 'gold', missing: missing || cost, text: `Te faltan ${missing || cost} monedas. Se ganan en misiones, cofres y el Camino.` };
    }
    if (!write(sub, st)) return { ok: false, reason: 'ended' };
    persist(); changed(sub, st);
    return { ok: true, spent: cost, view: view(id) };
  }

  // ------------------------------------------------------------ buscar rival
  let searching = null;
  /**
   * Busca rival del desafío (solo compañeros de clase que están en el MISMO desafío, nunca el rival anterior, NUNCA la IA:
   * onLonely() y onBlocked(bool) solo cambian el texto y se sigue esperando hasta cancelSearch()).
   * Lanza Error con .code = availability | 'completed' | 'out' | 'idle' | 'offline' y el mensaje en español.
   */
  async function search(session, id, { nick = null, avatar = null, onLonely = null, onBlocked = null } = {}) {
    const fail = (c, msg = null) => { const e = new Error(msg || CHALLENGE_MESSAGES[c] || CHALLENGE_MESSAGES.ended); e.code = c; throw e; };
    const sub = subject(id);
    if (!sub) fail('ended');
    if (!session?.fb?.uid) fail('offline');
    if (isDone(sub)) fail('completed');
    let av = availability(id);
    if (av !== 'ok') fail(av);
    av = await check(session, id);
    if (isDone(sub)) fail('completed');
    if (av !== 'ok') fail(av);
    const st = stateOf(sub);
    if (st.status !== 'active') fail(st.status === 'completed' ? 'completed' : st.status === 'out' ? 'out' : 'idle');
    const code = classCode();
    if (nick) session.setIdentity({ nick, avatar });
    const prev = previousOpponent(st);
    searching = { session, id: sub.id };
    try {
      const match = await session.findEventChallengeMatch({ code, key: sub.key, prev, lonelyAfterSec: sub.def.lonelyAfterSec, onLonely, onBlocked });
      return { match, ev: { eventId: sub.id, key: sub.key }, def: sub.def };
    } catch (e) {
      if (/permission|denied/i.test(`${e?.code || ''} ${e?.message || ''}`)) {
        // La cola no nos deja entrar: reglas antiguas, o el servidor dice que ya lo superamos.
        const again = await check(session, id);
        fail(isDone(sub) ? 'completed' : again !== 'ok' ? again : 'rulesOld');
      }
      throw e;
    } finally { searching = null; }
  }
  async function cancelSearch(session) {
    try { return await session.cancelSearch(); } catch { return { matched: null }; }
  }

  // ------------------------------------------------------------ partidas
  function battleStarted(id, { room = null, opp = null } = {}) {
    const sub = subject(id);
    if (!sub || !ready(sub)) return false;
    const st = markChallengeBattle(stateOf(sub), { room, opp, at: nowMs() });
    if (!st.pending) return false;
    write(sub, st); persist();
    return true;
  }

  /** La partida no llegó a empezar (el rival no llegó y seguimos aquí): se quita la marca de esa sala. No cuenta. */
  function battleCancelled(id, { room = null } = {}) {
    const sub = subject(id);
    if (!sub || !ready(sub)) return false;
    const st = stateOf(sub);
    if (!st.pending || (room && st.pending.room !== room)) return false;
    write(sub, { ...st, pending: null }); persist();
    return true;
  }

  /** Entrega un premio (una vez): monedas/cofres/cosméticos exactos (sin multiplicadores de evento) + fichas del evento. */
  function pay(sub, m) {
    const reward = milestoneReward(sub.def, m);
    let sum = null;
    try { sum = ctx.rewards?.grant?.(reward, `eventChallenge:${sub.key}:${m.wins}`, { modifiers: false, pendingIfFull: true }) || null; } catch (e) { console.warn('[desafío] premio', e); }
    const tokens = milestoneTokens(sub.def, m);
    let gained = 0;
    if (tokens > 0 && sub.def.eventId) { try { gained = Number(ctx.events?.addTokens?.(sub.def.eventId, tokens, 'challenge')?.gained) || 0; } catch (e) { console.warn('[desafío] fichas', e); } }
    return { ...(sum || {}), wins: m.wins, exclusive: !!m.exclusive, reward, eventTokens: gained, eventId: sub.id };
  }

  /**
   * Resultado de una partida del desafío. result: 'win' | 'lose' | 'draw'. opp = uid del rival; room = id de la sala (una sala
   * solo cuenta una vez). session (opcional): para dejar la marca «superado» en el servidor.
   * → { view, paid: [resumen de cada premio recién ganado], completed, out, counted }
   */
  function recordResult(id, { result, opp = null, room = null, session = null } = {}) {
    const sub = subject(id);
    const none = { view: view(id), paid: [], completed: false, out: false, counted: false };
    if (!sub || !sub.key || !ready(sub) || isDone(sub)) return none;
    const r = applyChallengeResult(stateOf(sub), sub.def, { result, opp, room, now: nowMs() });
    if (!r.counted) return none;
    const at = nowMs();
    if (!write(sub, r.state, r.completed ? (evs) => { evs.challengesDone = { ...(isObj(evs.challengesDone) ? evs.challengesDone : {}), [sub.key]: at }; } : null)) return none;
    const paid = r.newlyPaid.map((m) => pay(sub, m));
    persist();
    changed(sub, r.state);
    if (r.completed) {
      emit('eventChallenge:completed', { eventId: sub.id, key: sub.key, cosmetics: Object.values(sub.def.exclusive).filter(Boolean) });
      const fb = session?.fb; const code = classCode();
      if (fb?.uid && code) serverMarkDone(fb, code, sub.key).catch(() => {});
    }
    return { view: view(id), paid, completed: r.completed, out: r.out, counted: true };
  }

  /**
   * Partida online del desafío abandonada (recarga o cierre sin volver, conexión perdida): una derrota. pending = la partida
   * pendiente de save.online ({ ev: clave, evId, room }). Si esa sala ya tenía resultado, no cuenta dos veces. → resultado | null
   */
  function settleAbandon(pending) {
    const p = pending || {};
    const sub = subject(p.evId) || list().find((s) => s.key === p.ev) || null;
    if (!sub || (p.ev && sub.key !== p.ev)) return null;   // otra edición: aquel desafío ya terminó
    const st = stateOf(sub);
    const r = recordResult(sub.id, { result: 'lose', opp: st.pending?.room === p.room ? st.pending.opp : null, room: p.room || st.pending?.room || null });
    return r.counted ? { ...r, abandoned: true } : null;
  }
  /**
   * Batallas del desafío que se quedaron «empezadas» sin partida online pendiente que las liquide (p. ej. se borró la
   * pendiente): cuentan como derrota. Se llama en app:ready. → cuántas.
   */
  function settleOrphans() {
    let n = 0;
    const onlinePending = save().online?.pending || null;
    for (const sub of list()) {
      const st = stateOf(sub);
      if (!st.pending || st.status !== 'active') continue;
      if (onlinePending && onlinePending.room === st.pending.room) continue;   // la liquida settleOnlinePending (o se vuelve a la partida)
      if (recordResult(sub.id, { result: 'lose', opp: st.pending.opp, room: st.pending.room }).counted) n++;
    }
    return n;
  }

  // ------------------------------------------------------------ título de campeón (presencia de la sala)
  /** Id del título puesto si es el de un desafío online (lo único que se publica en la presencia: `ti`), o null. */
  function presenceTitle() {
    try {
      const id = ctx.cosmetics?.equipped?.('title');
      const d = typeof id === 'string' ? content().cosmeticsById?.[id] : null;
      return d && d.type === 'title' && d.unlock?.type === 'eventChallenge' ? id : null;
    } catch { return null; }
  }
  /** Texto del título de un compañero (su `ti`), solo si es un título de desafío que existe en el contenido. Nunca texto libre. */
  function titleText(ti) {
    const d = typeof ti === 'string' ? content().cosmeticsById?.[ti] : null;
    return d && d.type === 'title' && d.unlock?.type === 'eventChallenge' ? (d.data?.text || d.name || null) : null;
  }

  try { ctx.bus?.on?.('app:ready', () => { try { settleOrphans(); } catch (e) { console.warn('[desafío] pendientes', e); } }); } catch { /* sin bus */ }

  return {
    def: (id) => subject(id)?.def || null,
    key: (id) => subject(id)?.key || null,
    list: () => list().map((s) => ({ eventId: s.id, key: s.key, def: s.def })),
    view, availability, check, enter, retry, search, cancelSearch, battleStarted, battleCancelled, recordResult, settleAbandon, settleOrphans,
    presenceTitle, titleText,
    get searching() { return !!searching; },
    messages: CHALLENGE_MESSAGES,
    isTokenChallenge: (id) => { const ev = ctx.events?.def?.(id); return !!ev && isTokenEvent(ev); },
  };
}
