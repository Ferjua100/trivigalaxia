// Inventario de cofres (máx. 4 huecos) con TIEMPO DE APERTURA, como en Clash Royale.
//   unlocking (abriéndose, unlockEndsAt) → ready (¡listo!) → open() lo abre y deja libre su hueco.
// 3.0: el reloj de cada cofre empieza SOLO en cuanto se consigue y TODOS cuentan a la vez (no hay que pulsar
// «Empezar a abrir» ni esperar a que acabe otro). 'locked' solo queda en partidas antiguas: la migración 7 → 8 y tick()
// lo pasan a 'unlocking' con el tiempo que le quedaba. Con 4 o más cofres no entra ninguno nuevo (se cambia por oro o va
// al buzón pendingChests) hasta que se abra uno. El tiempo se puede adelantar con gemas
// (gemCostForSeconds) o recortar con el «Reto exprés» (applyTimeCut). El profe puede quitar las esperas
// (save.settings.chestTimers = 'off'). Los cofres comprados en la tienda llegan ya listos.
// El reto matemático de apertura (mathLock) lo hace la PANTALLA chestOpen antes de llamar a open().
import { now as clockNow } from '../core/time.js';
import { cosmeticOdds } from './rewards.js';

/** Huecos de la cofrera (3.0: 4; las partidas antiguas con más los conservan todos). */
export const MAX_CHESTS = 4;
/** Segundos de apertura por defecto si el cofre no define `unlockSeconds`. */
export const DEFAULT_UNLOCK_SECONDS = 3600;
/** Preguntas del «Reto exprés» y fracción del tiempo total que quita cada acierto. */
export const EXPRESS_QUESTIONS = 5;
export const EXPRESS_CUT_PER_CORRECT = 0.1;

/** Oro que se da si el inventario está lleno: la mitad del oro medio del cofre (mín. 1). */
export function conversionGoldFor(def) {
  if (!def) return 2;
  const g = Array.isArray(def.gold) ? (Number(def.gold[0]) + Number(def.gold[1] ?? def.gold[0])) / 2 : Number(def.gold) || 4;
  return Math.max(1, Math.round(g / 2));
}

/** Información legible del contenido posible de un cofre (para el modal de información). */
export function chestOdds(def) {
  if (!def) return null;
  const w = def.cards?.rarityWeights || {};
  const total = Object.values(w).reduce((s, v) => s + (v || 0), 0) || 1;
  const rarities = Object.entries(w).filter(([, v]) => v > 0).map(([rarity, v]) => ({ rarity, pct: Math.round((v / total) * 1000) / 10 }));
  const range = (v) => (Array.isArray(v) ? [Number(v[0]) || 0, Number(v[1] ?? v[0]) || 0] : [Number(v) || 0, Number(v) || 0]);
  return {
    gold: range(def.gold), gems: range(def.gems), cards: range(def.cards?.count ?? [2, 3]),
    rarities, guaranteed: def.cards?.guaranteed || null, cosmeticPct: cosmeticOdds(def).pct, cosmetics: cosmeticOdds(def),
    mathLock: def.mathLock || null, unlockSeconds: unlockSecondsFor(def),
  };
}

/** Monedas para terminar ya: 2 por cada 10 minutos (o parte) que falten. 0 s → 0. */
export function gemCostForSeconds(sec) {
  const s = Number(sec);
  if (!Number.isFinite(s) || s <= 0) return 0;
  return 2 * Math.max(1, Math.ceil(Math.ceil(s / 60) / 10));
}

/** Duración de apertura de un cofre (s) según su definición. */
export function unlockSecondsFor(def) {
  const v = Number(def?.unlockSeconds);
  return Number.isFinite(v) && v >= 0 ? Math.round(v) : DEFAULT_UNLOCK_SECONDS;
}

/** Duración en texto corto para niños: «3 h», «1 h 30 min», «15 min», «45 s». */
export function formatChestTime(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = s % 60;
  if (h > 0) return m ? `${h} h ${m} min` : `${h} h`;
  if (m > 0) return r && m < 10 ? `${m} min ${r} s` : `${m} min`;
  return `${r} s`;
}

/** Cuenta atrás tipo reloj: «2:05:09», «14:59», «0:42». */
export function formatCountdown(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(r)}` : `${m}:${p(r)}`;
}

/**
 * Estado efectivo de una entrada (función pura).
 * → 'locked' | 'unlocking' | 'ready'
 */
export function entryStatus(entry, nowMs, { timersOff = false } = {}) {
  if (!entry) return null;
  // keepTimer: el cofre de la lección del tutorial conserva su tiempo aunque el profe quite las esperas
  // (la lección enseña el reloj y las gemas, y luego adelanta el tiempo sola: nadie espera).
  if (timersOff && !entry.keepTimer) return 'ready';
  const st = entry.state || 'ready'; // entradas antiguas sin estado: listas (no se castiga a nadie)
  if (st === 'ready') return 'ready';
  if (st === 'unlocking') return Number(entry.unlockEndsAt) <= nowMs ? 'ready' : 'unlocking';
  return totalSecondsOf(entry) - (entry.cutSec || 0) <= 0 ? 'ready' : 'locked';
}
function totalSecondsOf(entry) { return Math.max(0, Number(entry?.unlockSeconds) || 0); }

/** Segundos que faltan (función pura). Cerrado → duración completa (menos recortes). Listo → 0. */
export function entryRemainingSec(entry, nowMs, opts = {}) {
  const st = entryStatus(entry, nowMs, opts);
  if (!st || st === 'ready') return 0;
  if (st === 'unlocking') return Math.max(0, Math.ceil((Number(entry.unlockEndsAt) - nowMs) / 1000));
  return Math.max(0, totalSecondsOf(entry) - (entry.cutSec || 0));
}

/**
 * 3.0 (migración 7 → 8): un cofre 'locked' (cerrado, esperando a «Empezar a abrir») empieza a contar YA con el tiempo que
 * le quedaba (duración − recortes del Reto exprés). No se borra ni se cambia nada más. → entrada nueva (o la misma).
 */
export function startLockedEntry(entry, nowMs) {
  if (!entry || entry.state !== 'locked') return entry;
  const secs = Math.max(0, totalSecondsOf(entry) - (Number(entry.cutSec) || 0));
  return secs > 0
    ? { ...entry, state: 'unlocking', unlockStartedAt: nowMs, unlockEndsAt: nowMs + secs * 1000 }
    : { ...entry, state: 'ready', unlockEndsAt: null, readyAt: nowMs };
}

/** Migración de inventario antiguo (schema 1): todos los cofres pasan a «listos». */
export function migrateChestEntries(list) {
  return (Array.isArray(list) ? list : []).map((c) => ({ ...c, state: 'ready', unlockSeconds: Number(c?.unlockSeconds) || 0, unlockEndsAt: null }));
}

export function createChests(ctx) {
  const content = () => ctx.content || {};
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const inv = () => ctx.store.get().chests || [];
  const nowMs = () => clockNow().getTime();
  const timersOff = () => ctx.store.get().settings?.chestTimers === 'off';

  function def(chestId) { return content().rewards?.chestsById?.[chestId] || null; }
  function raw(uid) { return inv().find((x) => x.uid === uid) || null; }
  function decorate(c, t = nowMs()) {
    const off = timersOff();
    return { ...c, def: def(c.chestId), status: entryStatus(c, t, { timersOff: off }), remainingSec: entryRemainingSec(c, t, { timersOff: off }), totalSec: totalSecondsOf(c) };
  }
  function list() { const t = nowMs(); return inv().map((c) => decorate(c, t)); }
  function get(uid) { const c = raw(uid); return c ? decorate(c) : null; }
  function count() { return inv().length; }
  function isFull() { return inv().length >= MAX_CHESTS; }
  function conversionGold(chestId) { return conversionGoldFor(def(chestId)); }

  function status(uid) { const c = raw(uid); return c ? entryStatus(c, nowMs(), { timersOff: timersOff() }) : null; }
  function remainingSec(uid) { const c = raw(uid); return c ? entryRemainingSec(c, nowMs(), { timersOff: timersOff() }) : 0; }
  function isReady(uid) { return status(uid) === 'ready'; }
  /** Cofres que se están abriendo ahora (todos cuentan a la vez), del que acaba antes al que acaba después. */
  function unlockingEntries() {
    const t = nowMs(); const off = timersOff();
    return inv().filter((x) => entryStatus(x, t, { timersOff: off }) === 'unlocking').map((c) => decorate(c, t)).sort((a, b) => a.remainingSec - b.remainingSec);
  }
  function readyCount() { const t = nowMs(); const off = timersOff(); return inv().filter((c) => entryStatus(c, t, { timersOff: off }) === 'ready').length; }
  /** Huecos libres (0 si hay 4 o más: una partida antigua con más cofres no recibe ninguno hasta bajar de 4). */
  function freeSlots() { return Math.max(0, MAX_CHESTS - inv().length); }
  function speedUpCost(uid) { return gemCostForSeconds(remainingSec(uid)); }

  /** Marca el cofre como listo y emite chest:ready (una vez). */
  function markReady(uid, extra = {}) {
    const c = raw(uid);
    if (!c) return false;
    const was = c.state;
    ctx.store.update((s) => { const e = (s.chests || []).find((x) => x.uid === uid); if (e) { e.state = 'ready'; e.readyAt = nowMs(); } });
    if (was !== 'ready') emit('chest:ready', { uid, chestId: c.chestId, ...extra });
    return true;
  }

  /**
   * Añade un cofre: su reloj empieza YA (estado 'unlocking'; todos cuentan a la vez). Si los 4 huecos están ocupados lo
   * convierte en oro y devuelve false.
   * opts.unlockSeconds: duración propia de esta entrada (0 = listo al momento; p. ej. cofres de tutorial).
   * Los cofres de la tienda (source «shop:…») llegan ya listos, como en Clash Royale.
   * Los del tutorial (source «tutorial:…», u opts.keepTimer) conservan su tiempo aunque el profe quite las esperas.
   * opts.pendingIfFull: con el inventario lleno va al buzón (pendingChests) en vez de cambiarse por oro → 'pending'.
   */
  function add(chestId, source = 'unknown', opts = {}) {
    if (!def(chestId) && content().rewards?.chests?.length) { console.warn(`[chests] cofre desconocido ${chestId}`); return false; }
    if (isFull() && opts.pendingIfFull) {
      // 2.0 (Competitivo): los cofres de liga/temporada nunca se pierden ni se cambian por oro: esperan en el buzón.
      ctx.store.update((s) => { s.pendingChests = [...(Array.isArray(s.pendingChests) ? s.pendingChests : []), { chestId, source, instant: !!opts.instant }]; });
      emit('chest:queued', { chestId, source });
      return 'pending';
    }
    if (isFull()) {
      const gold = conversionGold(chestId);
      api.lleno = ctx.wallet.add({ gold }, 'chest_overflow').dado;
      emit('chest:overflow', { chestId, gold: api.lleno });
      return false;
    }
    const keepTimer = !opts.instant && (opts.keepTimer ?? String(source).startsWith('tutorial:'));
    const instant = opts.instant || String(source).startsWith('shop:') || (timersOff() && !keepTimer);
    const secs = instant ? 0 : (Number.isFinite(Number(opts.unlockSeconds)) ? Math.max(0, Math.round(Number(opts.unlockSeconds))) : unlockSecondsFor(def(chestId)));
    const uid = `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const t = nowMs();
    ctx.store.update((s) => {
      s.chests = s.chests || [];
      s.chests.push({ uid, chestId, source, obtainedAt: t, state: secs > 0 ? 'unlocking' : 'ready', unlockSeconds: secs,
        unlockStartedAt: secs > 0 ? t : null, unlockEndsAt: secs > 0 ? t + secs * 1000 : null, cutSec: 0, expressDone: false, ...(keepTimer && secs > 0 ? { keepTimer: true } : {}) });
    });
    emit('chest:added', { uid, chestId, source, endsAt: secs > 0 ? t + secs * 1000 : null });
    return true;
  }

  /** Cofres antiguos 'locked' (partida vieja o creada sin pasar por add): empiezan a contar ya con lo que les quedaba. */
  function startLegacyLocked() {
    if (!inv().some((c) => c.state === 'locked')) return 0;
    const t = nowMs(); let n = 0;
    ctx.store.update((s) => { s.chests = (s.chests || []).map((c) => { if (c.state !== 'locked') return c; n++; return startLockedEntry(c, t); }); });
    return n;
  }

  /** Paga monedas para terminarlo ya (cerrado o abriéndose). → { ok, cost, reason?: 'gold'|'missing', missing? } */
  function speedUp(uid) {
    const c = raw(uid);
    if (!c) return { ok: false, reason: 'missing', cost: 0 };
    if (isReady(uid)) { if (c.state !== 'ready') markReady(uid); return { ok: true, cost: 0 }; }
    const cost = speedUpCost(uid);
    if (!ctx.wallet?.spend?.({ gold: cost }, 'chest_speedup')) {
      const have = ctx.wallet?.get?.().gold || 0;
      return { ok: false, reason: 'gold', cost, missing: Math.max(0, cost - have) };
    }
    emit('chest:speedUp', { uid, chestId: c.chestId, gold: cost, free: false });
    markReady(uid, { speedUp: true });
    return { ok: true, cost };
  }

  /** Termina ya. {free:true} → sin pagar (el tutorial adelanta el tiempo solo). Sin free → igual que speedUp. */
  function finishNow(uid, { free = false } = {}) {
    if (!free) return speedUp(uid);
    const c = raw(uid);
    if (!c || (!c.keepTimer && !isReady(uid))) return { ok: false, reason: 'missing', cost: 0 };   // [web] gratis, solo el de la lección
    if (c.state !== 'ready') emit('chest:speedUp', { uid, chestId: c.chestId, gold: 0, free: true });
    markReady(uid, { free: true });
    return { ok: true, cost: 0 };
  }

  /**
   * Quita una fracción (0..1) del tiempo TOTAL del cofre (Reto exprés). Si se está abriendo, adelanta su final;
   * si está cerrado, acorta lo que durará. → segundos recortados.
   */
  function applyTimeCut(uid, fraction) {
    const c = raw(uid);
    const f = Math.max(0, Math.min(1, Number(fraction) || 0));
    if (!c || !f || isReady(uid)) return 0;
    const cut = Math.round(totalSecondsOf(c) * f);
    if (!cut) return 0;
    ctx.store.update((s) => {
      const e = (s.chests || []).find((x) => x.uid === uid); if (!e) return;
      e.cutSec = (e.cutSec || 0) + cut;
      if (e.state === 'unlocking') e.unlockEndsAt = Number(e.unlockEndsAt) - cut * 1000;
    });
    emit('chest:timeCut', { uid, chestId: c.chestId, seconds: cut });
    tick();
    return cut;
  }
  /** ¿Se puede hacer el Reto exprés en este cofre? (una vez por cofre y solo mientras se abre: desde que se consigue) */
  function canExpress(uid) { const c = raw(uid); return !!c && !c.expressDone && status(uid) === 'unlocking'; }
  function markExpressDone(uid) { ctx.store.update((s) => { const e = (s.chests || []).find((x) => x.uid === uid); if (e) e.expressDone = true; }); }
  /** Progreso del Reto exprés de un cofre: { answered, correct, left } (se guarda pregunta a pregunta). */
  function expressProgress(uid) {
    const c = raw(uid) || {};
    const answered = Math.max(0, Math.min(EXPRESS_QUESTIONS, Number(c.expressAnswered) || 0));
    return { answered, correct: Math.max(0, Math.min(answered, Number(c.expressCorrect) || 0)), left: c.expressDone ? 0 : EXPRESS_QUESTIONS - answered };
  }
  /**
   * Una respuesta del Reto exprés: cuenta, y si es correcta recorta ya su parte del tiempo (así se conserva aunque se
   * cierre el reto o se recargue la página). Al llegar a EXPRESS_QUESTIONS el reto queda hecho. → segundos recortados.
   */
  function recordExpressAnswer(uid, correct) {
    if (!raw(uid) || raw(uid).expressDone) return 0;
    ctx.store.update((s) => {
      const e = (s.chests || []).find((x) => x.uid === uid); if (!e) return;
      e.expressAnswered = Math.min(EXPRESS_QUESTIONS, (Number(e.expressAnswered) || 0) + 1);
      if (correct) e.expressCorrect = (Number(e.expressCorrect) || 0) + 1;
      if (e.expressAnswered >= EXPRESS_QUESTIONS) e.expressDone = true;
    });
    const cut = correct ? applyTimeCut(uid, EXPRESS_CUT_PER_CORRECT) : 0;
    try { ctx.store.saveNow?.(); } catch { /* nada */ }
    return cut;
  }

  /**
   * Buzón de cofres (save.pendingChests: [{ chestId, source }]): regalos que llegaron con el inventario lleno
   * (p. ej. el «Cofre del Festival» de la migración a 1.1.0). Entran solos en cuanto hay hueco. → nº entregados.
   */
  function pending() { return [...(ctx.store.get().pendingChests || [])]; }
  function deliverPending() {
    const list = pending();
    if (!list.length) return 0;
    let n = 0;
    while (list.length && !isFull()) {
      const p = list.shift();
      ctx.store.update((s) => { s.pendingChests = list.slice(); });
      if (p?.chestId && add(p.chestId, p.source || 'gift', { instant: !!p.instant })) n++;
    }
    return n;
  }

  /** Pasa a «listo» lo que ha terminado (también lo que acabó con el juego cerrado). Emite chest:ready. */
  function tick() {
    startLegacyLocked();
    if (!isFull() && (ctx.store.get().pendingChests || []).length) api.deliverPending();
    const t = nowMs();
    // Modo clase: todo cofre sin keepTimer debe estar GUARDADO como listo (no solo parecerlo), para que siga
    // listo si el profe vuelve a poner las esperas. Cubre los cofres que entran por otros caminos que no pasan
    // por setTimersMode (partida nueva de «Reiniciar», partida cargada, cofres iniciales…).
    if (timersOff() && inv().some((c) => !c.keepTimer && c.state !== 'ready')) settleForTimersOff();
    for (const c of inv()) if (c.state === 'unlocking' && Number(c.unlockEndsAt) <= t) markReady(c.uid);
  }
  function settleForTimersOff() {
    ctx.store.update((s) => { for (const e of s.chests || []) { if (e.keepTimer || e.state === 'ready') continue; e.state = 'ready'; e.unlockEndsAt = null; } });
  }

  /**
   * Abre el cofre: tira contenido, lo concede y lo quita del inventario.
   * Solo si está LISTO (salvo opts.force). opts.goldBonusPct: bonus de oro (p. ej. 0.1 si el reto matemático se hizo perfecto).
   * → GrantedSummary + { chestId, uid, bonusGold } o null si no existe / no está listo.
   */
  function open(uid, { goldBonusPct = 0, arenaId, force = false } = {}) {
    const entry = raw(uid);
    if (!entry) return null;
    if (!force && !isReady(uid)) { console.warn('[chests] el cofre aún no está listo'); return null; }
    const d = def(entry.chestId);
    let reward = ctx.rewards?.rollChestContents?.(entry.chestId, { arenaId }) || { gold: conversionGoldFor(d) * 2, cards: [] };
    let bonusGold = 0;
    if (goldBonusPct > 0 && reward.gold > 0) { bonusGold = Math.max(1, Math.round(reward.gold * goldBonusPct)); reward = { ...reward, gold: reward.gold + bonusGold }; }
    const roll = reward.cosmeticRoll || null;
    ctx.store.update((s) => {
      s.chests = (s.chests || []).filter((x) => x.uid !== uid);
      s.stats = s.stats || {};
      s.stats.chestsOpened = (s.stats.chestsOpened || 0) + 1;
      // Pity de cosméticos (rewards.pity): contador de cofres contados seguidos sin cosmético.
      if (roll && Number.isFinite(roll.pity)) { s.cosmetics = s.cosmetics || { owned: [], equipped: {} }; s.cosmetics.pity = roll.pity; }
    });
    const { cosmeticRoll, ...toGrant } = reward;
    const summary = ctx.rewards?.grant?.(toGrant, `chest:${entry.chestId}`) || { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], cosmeticItems: [] };
    const out = { ...summary, chestId: entry.chestId, uid, bonusGold, pityTriggered: !!roll?.pityTriggered };
    deliverPending();
    emit('chest:opened', { chestId: entry.chestId, rarity: d?.rarity, rewards: out });
    return out;
  }

  /**
   * Ajuste del profe: 'normal' (cofres con tiempo) | 'off' (modo clase: sin esperas).
   * Al quitar las esperas, los cofres que ya había quedan listos para siempre (al volver a 'normal' no se cierran).
   */
  function setTimersMode(mode) {
    const m = mode === 'off' ? 'off' : 'normal';
    ctx.store.update((s) => {
      s.settings = s.settings || {};
      s.settings.chestTimers = m;
    });
    if (m === 'off') settleForTimersOff();
    emit('chest:timersChanged', { mode: m });
    return m;
  }

  /** Fin del tutorial: sus cofres dejan de conservar el tiempo (con el modo clase quedan listos). */
  function releaseKeptTimers() {
    if (!inv().some((e) => e.keepTimer)) return 0;
    let n = 0;
    ctx.store.update((s) => { for (const e of s.chests || []) if (e.keepTimer) { delete e.keepTimer; n++; if (s.settings?.chestTimers === 'off') { e.state = 'ready'; e.unlockEndsAt = null; } } });
    return n;
  }

  // Reloj: en el navegador se revisa cada segundo (los cofres acaban aunque no haya ninguna pantalla mirando).
  if (typeof window !== 'undefined' && typeof setInterval === 'function') {
    const start = () => { tick(); setInterval(tick, 1000); };
    if (ctx.bus?.on) ctx.bus.on('app:ready', start); else start();
  }

  const api = {
    list, get, def, add, open, count, isFull, conversionGold, max: MAX_CHESTS, odds: (chestId) => chestOdds(def(chestId)),
    status, remainingSec, isReady, unlockingEntries, readyCount, freeSlots, speedUpCost, speedUp, finishNow, releaseKeptTimers,
    applyTimeCut, canExpress, markExpressDone, expressProgress, recordExpressAnswer, tick, timersOff, setTimersMode,
    pending, deliverPending,
  };
  return api;
}
