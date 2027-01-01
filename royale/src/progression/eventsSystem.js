// ctx.events — Eventos 2.0 (design/events_2/ARCHITECTURE.md §4.2). La lógica pura está en events.js; aquí se guarda, se
// escuchan las batallas/multiplicaciones/misiones para dar fichas y se entregan los premios (ctx.rewards.grant).
//   - refresh(): recalcula content.activeEvents (fechas de la edición en curso + ajustes del profe) y llama a sync().
//   - sync(): adopta la edición en curso (regalo de bienvenida), cierra la que terminó (pasos sin reclamar + fichas → oro,
//     con aviso) y entrega las cartas exclusivas de pasos ya reclamados que falten. Idempotente.
// Eventos del bus: events:changed { ids } · events:tokens { eventId, gained, balance, earned, kind, capped } ·
//   events:roadClaimed { eventId, stepId } · events:bought { eventId, key, offerId } · events:ended { eventId, edition }.
import { now as clockNow, dayKey as dayKeyOf } from '../core/time.js';
import { offerReward } from '../economy/shop.js';
import {
  resolveActiveEvents, nextEvent, eventEditions, normalizeEventsState, normalizeEventState, newEventState, normalizeTeacher, tokenRules, earnTokens,
  tokensToday, eventRoadState, claimEventRoadStep, eventRoadSteps, tokenShopOffers, buyTokenOffer, closeEdition, editionDayIndex, isTokenEvent,
  eventCardId, FORCED_DAYS, closedKey, CLOSED_KEEP,
} from './events.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const emptySum = () => ({ gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], convertedChests: [], pendingChests: [], chestsPending: 0 });
function mergeSum(a, b) {
  if (!b) return a;
  a.gold += num(b.gold); a.gems += num(b.gems); a.xp += num(b.xp);
  for (const k of ['cards', 'chests', 'cosmetics', 'cosmeticItems', 'cosmeticDuplicates', 'convertedChests', 'pendingChests']) if (Array.isArray(b[k])) a[k].push(...b[k]);
  a.chestsPending += Array.isArray(b.pendingChests) ? b.pendingChests.length : 0;
  return a;
}
const CAP_TEXT = { battle: 'Ya tienes todas las fichas de hoy por batallas. ¡Mañana más!', math: 'Ya tienes todas las fichas de hoy por multiplicar. ¡Mañana más!' };

export function createEvents(ctx) {
  const content = () => ctx.content || {};
  const emit = (e, p) => { try { ctx.bus?.emit?.(e, p); } catch { /* nada */ } };
  const persist = () => { try { ctx.store.saveNow?.(); } catch { /* nada */ } };
  const defs = () => content().events?.events || [];
  const defOf = (id) => defs().find((e) => e.id === id) || null;
  const all = () => normalizeEventsState(ctx.store.get()?.events);
  const teacherState = () => normalizeTeacher(ctx.store.get()?.events?.teacher);
  const stateOf = (id) => { const s = ctx.store.get()?.events?.byId?.[id]; return s ? normalizeEventState(s) : null; };
  const mutate = (fn, opts) => ctx.store.update((s) => { s.events = normalizeEventsState(s.events); fn(s.events, s); }, opts);
  const writeState = (id, st, opts) => mutate((ev) => { ev.byId[id] = { ...(ev.byId[id] || {}), ...st }; }, opts);
  const missionsOf = (ev) => (content().missions || []).filter((m) => m.eventId === ev.id || (ev.missions || []).includes(m.id));
  const rulesOf = (ev) => tokenRules(content().events, ev);
  const grant = (reward, source, opts) => { try { return ctx.rewards?.grant?.(reward, source, opts) || null; } catch (e) { console.warn('[events] grant', e); return null; } };

  let lastSig = null;
  let closing = null;   // evento que se está cerrando (sus misiones se cobran a mano, sin el oyente)
  const toastDay = {};

  // ------------------------------------------------------------ activos
  function active() {
    const end = (e) => Date.parse(e.end) || Infinity;
    return [...(content().activeEvents || [])].sort((a, b) => (isTokenEvent(b) - isTokenEvent(a)) || (end(a) - end(b)));
  }
  const get = (id) => (content().activeEvents || []).find((e) => e.id === id) || null;
  const primary = () => active()[0] || null;
  const next = () => nextEvent(content().events, clockNow(), teacherState());

  function refresh({ sync: doSync = true } = {}) {
    const list = resolveActiveEvents(content().events, clockNow(), teacherState());
    const sig = list.map((e) => `${e.id}:${e.edition}:${e.end}`).join('|');
    if (ctx.content) ctx.content.activeEvents = list;
    const changed = lastSig !== null && sig !== lastSig;
    lastSig = sig;
    if (doSync) sync();
    if (changed) emit('events:changed', { ids: list.map((e) => e.id) });
    return list;
  }
  /** Comprobación barata antes de dar fichas: si ha terminado o empezado algo desde la última vez, se recalcula. */
  function touch() {
    const sig = resolveActiveEvents(content().events, clockNow(), teacherState()).map((e) => `${e.id}:${e.edition}:${e.end}`).join('|');
    if (sig !== lastSig) ctx.events.refresh();
  }

  // ------------------------------------------------------------ fichas
  function addTokens(id, amount, kind = 'gift') {
    const ev = get(id); const st = stateOf(id);
    if (!ev || !st || !isTokenEvent(ev) || !(num(amount) > 0)) return { gained: 0, capped: false };
    const r = earnTokens(st, { kind, amount }, rulesOf(ev), dayKeyOf(clockNow()));
    writeState(id, r.state, { silent: r.gained === 0 });
    if (r.gained > 0 || r.justCapped) emit('events:tokens', { eventId: id, gained: r.gained, balance: r.state.balance, earned: r.state.earned, kind, capped: r.capped });
    if (r.justCapped && CAP_TEXT[kind]) {
      const k = `${dayKeyOf(clockNow())}:${kind}`;
      if (!toastDay[k]) { toastDay[k] = true; try { ctx.ui?.toast?.show?.(CAP_TEXT[kind], { icon: ev.token?.emoji || '🎉', type: 'info' }); } catch { /* sin UI */ } }
    }
    return { gained: r.gained, capped: r.capped, balance: r.state.balance, earned: r.state.earned };
  }
  /** Fichas a TODOS los eventos con fichas activos (cada uno con sus reglas). calc(rules) → cantidad. */
  function earnAll(kind, calc) {
    touch();
    for (const ev of active()) { if (!isTokenEvent(ev) || !stateOf(ev.id)) continue; const n = num(calc(rulesOf(ev))); if (n > 0) addTokens(ev.id, n, kind); }
  }
  function tokens(id) {
    const ev = get(id) || defOf(id); const st = stateOf(id) || newEventState(null);
    return { balance: st.balance, earned: st.earned, today: tokensToday(st, dayKeyOf(clockNow())), caps: { ...rulesOf(ev).dailyCap } };
  }
  const tokenDef = (id) => (get(id) || defOf(id))?.token || null;

  // ------------------------------------------------------------ sincronizar ediciones
  function closeState(ev, st) {
    const sum = emptySum();
    // Misiones del evento completadas y sin reclamar: se cobran solas y sus fichas aún cuentan para el Camino.
    let cur = st;
    closing = ev.id;
    try {
      const perm = ctx.store.get()?.missions?.permanent || {};
      for (const m of missionsOf(ev)) {
        const slot = perm[m.id];
        if (!slot || slot.claimed || num(slot.progress) < Math.max(1, num(m.target) || 1)) continue;
        mergeSum(sum, ctx.missions?.claim?.(m.id) || null);
        if (num(m.reward?.eventTokens) > 0) cur = earnTokens(cur, { kind: 'mission', amount: m.reward.eventTokens }, rulesOf(ev), null).state;
      }
    } catch (e) { console.warn('[events] misiones al cerrar', e); }
    closing = null;
    const c = closeEdition(cur, ev);
    for (const step of c.autoClaim) mergeSum(sum, grant({ ...(step.reward || {}) }, `eventRoad:${step.id}`, { pendingIfFull: true }));
    if (c.gold > 0) grant({ gold: c.gold }, `event:${ev.id}:fichas`, { modifiers: false });
    mutate((evs) => {
      delete evs.byId[ev.id];
      // Se recuerda lo que quedó de esta edición (fichas ganadas, pasos ya cobrados, compras y tope del día). Si la MISMA
      // edición vuelve a abrirse (el profe para y vuelve a empezar la prueba, o cambia la fecha del dispositivo) se recupera
      // tal cual y no se paga nada otra vez. El saldo ya se convirtió en oro: queda a 0.
      const claimedNow = [...new Set([...cur.claimed, ...c.autoClaim.map((s) => s.id)])];
      evs.closed = evs.closed || {};
      evs.closed[closedKey(ev.id, cur.edition)] = { ...cur, claimed: claimedNow, balance: 0, welcomed: true, closedAt: clockNow().getTime() };
      const mine = Object.keys(evs.closed).filter((k) => k.startsWith(`${ev.id}|`)).sort((a, b) => num(evs.closed[a].closedAt) - num(evs.closed[b].closedAt));
      for (const k of mine.slice(0, Math.max(0, mine.length - CLOSED_KEEP))) delete evs.closed[k];
      if (cur.earned > 0 && (c.tokens > 0 || c.autoClaim.length)) {
        evs.notices.push({ type: 'ended', eventId: ev.id, edition: cur.edition, name: ev.name, emoji: ev.emoji || '🎉', tokenEmoji: ev.token?.emoji || null, tokenPlural: ev.token?.plural || 'fichas',
          tokens: c.tokens, gold: c.gold, autoClaimed: c.autoClaim.map((s) => s.id),
          prizes: { gold: sum.gold, gems: sum.gems, chests: [...sum.chests, ...sum.pendingChests], cosmetics: sum.cosmetics.slice(), cards: sum.cards.map((x) => x.id) }, at: clockNow().getTime() });
        if (evs.notices.length > 12) evs.notices = evs.notices.slice(-12);
      }
    });
    emit('events:ended', { eventId: ev.id, edition: cur.edition, tokens: c.tokens, gold: c.gold });
  }
  function openState(ev) {
    const prevEdition = all().editions[ev.id] ?? null;
    const archived = all().closed[closedKey(ev.id, ev.edition)] || null;
    // La misma edición vuelve a abrirse (ya se vio y se cerró): se recupera lo que quedó, SIN regalo de bienvenida ni fichas
    // de misiones (ya se pagaron). Si es de una partida anterior a recordar las ediciones cerradas, empieza vacía pero
    // tampoco paga nada otra vez.
    const reopened = !!archived || prevEdition === ev.edition;
    const isNew = !reopened && prevEdition !== null && prevEdition !== ev.edition;
    const ms = missionsOf(ev);
    mutate((evs, s) => {
      // Edición NUEVA de un evento que vuelve: sus misiones especiales empiezan de cero. (Al adoptar una edición que ya
      // estaba en marcha cuando llegó la actualización NO se tocan: el progreso y lo reclamado se conservan.)
      if (isNew && s.missions?.permanent) for (const m of ms) delete s.missions.permanent[m.id];
      if (archived) {
        const { closedAt, ...rest } = archived;
        void closedAt;
        evs.byId[ev.id] = { ...newEventState(ev.edition, clockNow().getTime()), ...rest, edition: ev.edition, balance: 0, welcomed: true };
        delete evs.closed[closedKey(ev.id, ev.edition)];
      } else evs.byId[ev.id] = { ...newEventState(ev.edition, clockNow().getTime()), ...(reopened ? { welcomed: true } : {}) };
      evs.editions[ev.id] = ev.edition;
    }, { silent: true });
    if (reopened) return;
    const welcome = num(ev.token?.welcome);
    if (welcome > 0) addTokens(ev.id, welcome, 'welcome'); else writeState(ev.id, { welcomed: true }, { silent: true });
    if (prevEdition === null) {
      // Adopción (primera vez que este dispositivo ve el evento con fichas, p. ej. justo tras la actualización): las misiones
      // del evento que ya se habían reclamado antes de que existieran las fichas las pagan ahora. Solo esta vez.
      const perm = ctx.store.get()?.missions?.permanent || {};
      const owed = ms.reduce((n, m) => n + (perm[m.id]?.claimed ? num(m.reward?.eventTokens) : 0), 0);
      if (owed > 0) addTokens(ev.id, owed, 'mission');
    }
  }
  function sync() {
    if (!ctx.store?.get?.()) return;
    const tNow = clockNow();
    const t = teacherState();
    // «Sin el interruptor del profe»: un evento apagado por el profe queda CONGELADO (no se cierra ni se convierte).
    const real = resolveActiveEvents(content().events, tNow, { ...t, off: {} });
    const live = content().activeEvents || [];
    for (const def of defs()) {
      if (!isTokenEvent(def)) continue;
      const st = stateOf(def.id);
      const r = real.find((e) => e.id === def.id) || null;
      if (st && (!r || r.edition !== st.edition)) closeState({ ...def, edition: st.edition }, st);
      const a = live.find((e) => e.id === def.id) || null;
      if (a && !stateOf(def.id)) openState(a);
    }
    syncExclusiveCards();
  }

  /** Cartas exclusivas de pasos YA reclamados que falten (p. ej. partida importada). Idempotente; solo añade. → [ids] */
  function syncExclusiveCards() {
    if (!ctx.cards?.unlock || !ctx.cards?.isOwned) return [];
    const out = [];
    for (const def of defs()) {
      const st = stateOf(def.id); if (!st || !st.claimed.length) continue;
      const claimed = new Set(st.claimed);
      for (const step of eventRoadSteps(def)) {
        const id = step.reward?.card;
        if (!id || !claimed.has(step.id) || !content().cardsById?.[id] || ctx.cards.isOwned(id)) continue;
        try { if (ctx.cards.unlock(id)) out.push(id); } catch (e) { console.warn('[events] carta exclusiva', e); }
      }
    }
    if (out.length) persist();
    return out;
  }

  // ------------------------------------------------------------ Camino
  function roadState(id) {
    const ev = get(id) || defOf(id);
    return eventRoadState(stateOf(id) || newEventState(null), ev);
  }
  /** Reclama un paso. → resumen concedido (+ eventId, stepId, tokens) | null */
  function claimStep(id, stepId) {
    const ev = get(id); const st = stateOf(id);
    if (!ev || !st) return null;
    let r;
    try { r = claimEventRoadStep(st, ev, stepId); } catch { return null; }
    writeState(id, r.state);
    const sum = mergeSum(emptySum(), grant({ ...(r.step.reward || {}) }, `eventRoad:${r.step.id}`, { pendingIfFull: true }));
    sum.eventId = id; sum.stepId = r.step.id; sum.tokens = num(r.step.tokens);
    emit('events:roadClaimed', { eventId: id, stepId: r.step.id });
    persist();
    return sum;
  }
  function claimAll(id) {
    const total = { ...emptySum(), eventId: id, steps: [] };
    for (const s of roadState(id).steps.filter((x) => x.claimable)) { const r = claimStep(id, s.id); if (r) { mergeSum(total, r); total.steps.push(s.id); } }
    return total;
  }

  // ------------------------------------------------------------ tienda de fichas
  function shopInfo(ev) {
    return { dayKey: dayKeyOf(clockNow()), dayIndex: editionDayIndex(ev, clockNow()), ownsCard: (cid) => !!ctx.cards?.isOwned?.(cid), ownsCosmetic: (cid) => !!ctx.cosmetics?.isOwned?.(cid) };
  }
  function shopOffers(id) {
    const ev = get(id); const st = stateOf(id);
    if (!ev || !st || !ev.tokenShop) return [];
    return tokenShopOffers(ev, st, shopInfo(ev)).map((o) => ({ ...o, affordable: st.balance >= num(o.price?.tokens), missing: Math.max(0, num(o.price?.tokens) - st.balance) }));
  }
  /** Compra con fichas. → { ok: true, summary, offer } | { ok: false, reason: 'unknown'|'soldout'|'tokens'|'locked'|'owned'|'chestsFull'|'ended', missing? } */
  function buy(id, key) {
    const ev = get(id); const st = stateOf(id);
    if (!ev || !st) return { ok: false, reason: 'ended' };
    const info = shopInfo(ev);
    const pre = tokenShopOffers(ev, st, info).find((o) => o.key === key);
    if (pre && offerReward(pre).chest && ctx.chests?.isFull?.()) return { ok: false, reason: 'chestsFull', offer: pre };
    let r;
    try { r = buyTokenOffer(st, ev, key, info); } catch (e) { return { ok: false, reason: e.code || 'unknown', ...(e.missing ? { missing: e.missing } : {}), ...(pre ? { offer: pre } : {}) }; }
    writeState(id, r.state);
    // Lo que se compra es exactamente lo que se anuncia: sin multiplicadores de evento.
    const summary = grant(offerReward(r.offer), `eventShop:${r.offer.id}`, { modifiers: false });
    emit('events:bought', { eventId: id, key, offerId: r.offer.id, kind: r.offer.kind, price: r.offer.price });
    persist();
    return { ok: true, summary, offer: r.offer, balance: r.state.balance };
  }

  // ------------------------------------------------------------ misiones / avisos
  function missions(id) {
    const ev = get(id); if (!ev) return [];
    const ids = new Set(missionsOf(ev).map((m) => m.id));
    try { return (ctx.missions?.getActive?.().permanent || []).filter((r) => ids.has(r.def.id)); } catch { return []; }
  }
  function claimableCount(id = null) {
    const list = id ? [get(id)].filter(Boolean) : active();
    let n = 0;
    for (const ev of list) {
      if (isTokenEvent(ev) && stateOf(ev.id)) n += roadState(ev.id).claimableCount;
      n += missions(ev.id).filter((r) => r.done && !r.claimed).length;
    }
    return n;
  }
  function consumeNotices() {
    const list = all().notices;
    if (list.length) { mutate((evs) => { evs.notices = []; }, { silent: true }); persist(); }
    return list;
  }

  // ------------------------------------------------------------ profe
  const challengeEnabled = (id) => { const t = teacherState(); return !t.challengesOff && !t.off[id]; };
  function teacherList() {
    const t = teacherState(); const n = clockNow();
    return defs().map((ev) => {
      const ed = eventEditions(ev, n);
      const f = t.forced[ev.id]; const forced = !!f && n.getTime() >= f.start && n.getTime() <= f.end && !ed.current;
      return { ev, enabled: !t.off[ev.id], active: !!get(ev.id), edition: get(ev.id)?.edition ?? null, forced, forcedUntil: forced ? f.end : null, current: ed.current, next: ed.next, hasTokens: isTokenEvent(ev), hasChallenge: !!ev.challenge };
    });
  }
  const setTeacher = (fn) => { mutate((evs) => { fn(evs.teacher); }); ctx.events.refresh(); persist(); };
  const teacher = {
    list: teacherList,
    state: teacherState,
    days: FORCED_DAYS,
    setEnabled(id, on) { if (!defOf(id)) return false; setTeacher((t) => { if (on) delete t.off[id]; else t.off[id] = true; }); return true; },
    setChallenges(on) { setTeacher((t) => { t.challengesOff = !on; }); return true; },
    /** Empieza el evento ahora durante 1, 3 o 7 días (si ya está activo por fecha, no hace nada). */
    startNow(id, days = 1) {
      const ev = defOf(id);
      if (!ev || eventEditions(ev, clockNow()).current) return false;
      const d = FORCED_DAYS.includes(Number(days)) ? Number(days) : 1;
      const s = clockNow().getTime();
      setTeacher((t) => { t.forced[id] = { start: s, end: s + d * 86400000 }; delete t.off[id]; });
      return true;
    },
    stopNow(id) { if (!teacherState().forced[id]) return false; setTeacher((t) => { delete t.forced[id]; }); return true; },
  };

  // ------------------------------------------------------------ oyentes
  try {
    ctx.bus?.on?.('app:ready', () => refresh());
    ctx.bus?.on?.('battle:ended', (p) => { if (p?.result === 'win') earnAll('battle', (r) => r.win + r.crown * Math.max(0, Math.min(3, num(p.crowns)))); });
    ctx.bus?.on?.('touchdown:won', () => earnAll('battle', (r) => r.win));
    ctx.bus?.on?.('online:ended', (p) => { if (p?.result === 'win' && !p.friendly && !p.war) earnAll('battle', (r) => r.onlineWinBonus); });
    ctx.bus?.on?.('math:answered', (p) => { if (p?.correct) earnAll('math', (r) => r.mathCorrect); });
    ctx.bus?.on?.('mission:claimed', (p) => {
      const m = content().missionsById?.[p?.missionId];
      const n = num(m?.reward?.eventTokens);
      if (m?.eventId && n > 0 && closing !== m.eventId) addTokens(m.eventId, n, 'mission');
    });
  } catch { /* sin bus */ }
  if (typeof setInterval === 'function' && typeof window !== 'undefined') setInterval(() => { try { ctx.events.refresh(); } catch (e) { console.warn('[events] refresh', e); } }, 60000);

  // Al crearse solo calcula los eventos activos (con los ajustes del profe). Adoptar/cerrar ediciones (que da premios) se
  // hace en app:ready, cuando ya están instaladas las celebraciones («¡Carta nueva!», cosméticos…).
  refresh({ sync: false });

  return { refresh, sync, active, primary, get, def: defOf, next, tokens, tokenDef, addTokens, roadState, claimStep, claimAll, shopOffers, buy, missions,
    claimableCount, consumeNotices, syncExclusiveCards, challengeEnabled, teacher, cardOf: (id) => eventCardId(defOf(id)), rules: (id) => rulesOf(get(id) || defOf(id)) };
}
