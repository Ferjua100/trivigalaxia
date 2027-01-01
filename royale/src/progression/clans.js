// Clanes: lo que guarda la partida (design/clans/ARCHITECTURE.md §6 y §12). Puro salvo las funciones con ctx.
//
// save.clan = { clanId, name, badge, role, joinedAt, lastRequestAt, lastReadSeq,
//               donations: { week, weekCount, day, dayCount, total, received },
//               claimed: { did: at },   donated: { did: at },   pendingDonation: null | { did, cid, rid, card, rarity, to, at },
//               sentRequests: [{ cid, at }], rejected: [{ did, card, at }], unseenReceived, notices: [] }
//
// Exactamente una vez (§6.3-6.4):
//  - donar: la donación pendiente se guarda ANTES de escribir en el servidor; la copia se descuenta (y se dan oro y XP)
//    solo cuando el servidor la aceptó, una única vez por id (donated);
//  - recibir: la copia entra en la colección y el id va a claimed ANTES de borrar el aviso del servidor; si el aviso
//    vuelve a llegar (recarga, sin red) se reconoce por claimed y no se suma otra vez.
import { requestSpec, weekOf, dayOf, clanConfig } from '../net/clanLogic.js';

export const CLAN_ID_KEEP_DAYS = 14;
export const CLAIMED_MIN_KEEP_DAYS = 2;
const DAY = 24 * 3600 * 1000;
const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
const idMap = (o) => {
  const out = {};
  if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) if (typeof k === 'string' && k) out[k] = num(v);
  return out;
};
const role = (r) => (r === 1 || r === 2 || r === 3 || r === 4 ? r : null);

/** Estado de clan normalizado (idempotente; nunca borra campos desconocidos). */
export function normalizeClan(c) {
  const src = c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  const d = src.donations && typeof src.donations === 'object' ? src.donations : {};
  const p = src.pendingDonation;
  return {
    ...src,
    clanId: typeof src.clanId === 'string' && src.clanId ? src.clanId : null,
    name: typeof src.name === 'string' ? src.name : null,
    badge: typeof src.badge === 'string' ? src.badge : null,
    role: role(src.role),
    joinedAt: num(src.joinedAt) || null,
    lastRequestAt: num(src.lastRequestAt),
    lastReadSeq: num(src.lastReadSeq),
    donations: { ...d, week: num(d.week), weekCount: num(d.weekCount), day: num(d.day), dayCount: num(d.dayCount), total: num(d.total), received: num(d.received) },
    claimed: idMap(src.claimed),
    donated: idMap(src.donated),
    pendingDonation: p && typeof p === 'object' && typeof p.did === 'string' && typeof p.cid === 'string' ? { ...p } : null,
    sentRequests: Array.isArray(src.sentRequests) ? src.sentRequests.filter((x) => x && typeof x.cid === 'string').slice(0, 3) : [],
    rejected: Array.isArray(src.rejected) ? src.rejected.slice(-20) : [],
    unseenReceived: num(src.unseenReceived),
    notices: Array.isArray(src.notices) ? src.notices.slice(-5) : [],
  };
}

export function defaultClanState() { return normalizeClan({}); }

/** Recompensa del donante por una copia de esa rareza ({ gold, xp }) según content/clans.json. */
export function donationReward(rarity, content) {
  const s = requestSpec(rarity, content);
  return { gold: s?.gold || 0, xp: s?.xp || 0 };
}

/**
 * Aplica a la partida una donación ACEPTADA por el servidor (solo una vez por did). Muta save.
 * → { applied, reward: { gold, xp } }. El oro y la XP los suma quien llama (wallet / player) si applied.
 */
export function applyDonationToSave(save, pending, content, now = Date.now()) {
  save.clan = normalizeClan(save.clan);
  const cl = save.clan;
  if (!pending?.did || cl.donated[pending.did]) {
    if (cl.pendingDonation?.did === pending?.did) cl.pendingDonation = null;
    return { applied: false, reward: { gold: 0, xp: 0 } };
  }
  const card = save.cards?.[pending.card];
  if (card) card.shards = Math.max(0, (Number(card.shards) || 0) - 1);
  const t = Number(pending.serverAt) || now;
  const wk = weekOf(t); const dd = dayOf(t);
  const dn = cl.donations;
  dn.weekCount = dn.week === wk ? dn.weekCount + 1 : 1; dn.week = wk;
  dn.dayCount = dn.day === dd ? dn.dayCount + 1 : 1; dn.day = dd;
  dn.total += 1;
  cl.donated[pending.did] = now;
  if (cl.pendingDonation?.did === pending.did) cl.pendingDonation = null;
  return { applied: true, reward: donationReward(pending.rarity, content) };
}

/**
 * Mete en la partida UNA copia recibida del buzón del servidor. Muta save.
 * → 'applied' (sumada) | 'dup' (ya estaba sumada: borrar el aviso) | 'rejected' (carta que no se puede pedir: borrar
 *   el aviso sin efecto) | 'unknown' (carta de una versión más nueva del juego: dejar el aviso para más tarde).
 */
export function applyInboxItemToSave(save, did, item, content, now = Date.now()) {
  save.clan = normalizeClan(save.clan);
  const cl = save.clan;
  if (cl.claimed[did]) return 'dup';
  const def = content?.cardsById?.[item?.c];
  if (!def) return 'unknown';
  if (def.rarity !== item.y || !requestSpec(def.rarity, content)) {
    cl.rejected = [...cl.rejected, { did, card: String(item?.c || ''), at: now }].slice(-20);
    cl.claimed[did] = now;
    return 'rejected';
  }
  save.cards = save.cards || {};
  if (save.cards[item.c]) save.cards[item.c].shards = (Number(save.cards[item.c].shards) || 0) + 1;
  else save.cards[item.c] = { level: 1, shards: 1, obtainedAt: now, skin: null };
  cl.claimed[did] = now;
  cl.unseenReceived += 1;
  cl.donations.received += 1;
  return 'applied';
}

/**
 * Limpia ids viejos: donated > 14 días; claimed > 2 días SOLO si ya no está en el último buzón completo leído
 * (inboxIds = Set o lista; null = no se sabe → no se quita ningún claimed).
 */
export function pruneClanIds(save, inboxIds = null, now = Date.now()) {
  save.clan = normalizeClan(save.clan);
  const cl = save.clan;
  for (const [id, at] of Object.entries(cl.donated)) if (at < now - CLAN_ID_KEEP_DAYS * DAY) delete cl.donated[id];
  if (inboxIds) {
    const still = new Set(inboxIds);
    for (const [id, at] of Object.entries(cl.claimed)) if (at < now - CLAIMED_MIN_KEEP_DAYS * DAY && !still.has(id)) delete cl.claimed[id];
  }
  if (cl.pendingDonation && Number(cl.pendingDonation.at) < now - CLAN_ID_KEEP_DAYS * DAY) cl.pendingDonation = null;
  return cl;
}

// ---------------------------------------------------------------- con ctx (store)

const saveNow = (ctx) => { try { ctx.store.saveNow?.(); } catch { /* nada */ } };

export function getClanState(ctx) { return normalizeClan(ctx?.store?.get?.()?.clan); }

/** Copia local del clan (para pintar antes de conectar). */
export function setClanMembership(ctx, { clanId, name = null, badge = null, role: r = null, joinedAt = null }) {
  ctx.store.update((s) => {
    s.clan = normalizeClan(s.clan);
    s.clan.clanId = clanId; s.clan.name = name; s.clan.badge = badge; s.clan.role = role(r);
    s.clan.joinedAt = joinedAt || s.clan.joinedAt || Date.now();
    s.clan.sentRequests = [];
    s.clan.lastReadSeq = 0;
  });
  saveNow(ctx);
}

/** Ya no estoy en el clan (salí, me expulsaron o se borró). Conserva contadores e ids. notice = texto para avisar una vez. */
export function clearClanMembership(ctx, notice = null) {
  ctx.store.update((s) => {
    s.clan = normalizeClan(s.clan);
    s.clan.clanId = null; s.clan.name = null; s.clan.badge = null; s.clan.role = null; s.clan.joinedAt = null; s.clan.lastReadSeq = 0;
    if (notice) s.clan.notices = [...s.clan.notices, { text: String(notice), at: Date.now() }].slice(-5);
  });
  saveNow(ctx);
}

/** Saca el siguiente aviso pendiente (o null). */
export function takeClanNotice(ctx) {
  let out = null;
  ctx.store.update((s) => { s.clan = normalizeClan(s.clan); out = s.clan.notices.shift() || null; });
  if (out) saveNow(ctx);
  return out;
}

/**
 * Puente entre la partida y clanService (la parte de red llama a estas funciones en el orden del protocolo).
 * ctx = { store: { get, update, saveNow }, content, wallet?, player? }.
 */
export function createClanSaveBridge(ctx) {
  const content = () => ctx.content || {};
  return {
    get: () => normalizeClan(ctx.store.get()?.clan),
    save: () => ctx.store.get(),
    /** Paso 1: guarda la donación pendiente (antes de tocar el servidor). */
    setPending(pending) {
      ctx.store.update((s) => { s.clan = normalizeClan(s.clan); s.clan.pendingDonation = { ...pending }; });
      saveNow(ctx);
    },
    clearPending(did = null) {
      ctx.store.update((s) => { s.clan = normalizeClan(s.clan); if (!did || s.clan.pendingDonation?.did === did) s.clan.pendingDonation = null; });
      saveNow(ctx);
    },
    /** Paso 3: el servidor aceptó → descuenta la copia y da oro + XP, una sola vez. → { applied, reward } */
    applyDonation(pending) {
      let res = null;
      ctx.store.update((s) => { res = applyDonationToSave(s, pending, content()); });
      if (res.applied) {
        if (ctx.wallet?.add) ctx.wallet.add({ gold: res.reward.gold }, 'clan:donation');
        else if (res.reward.gold) ctx.store.update((s) => { s.wallet = s.wallet || { gold: 0, gems: 0 }; s.wallet.gold = (s.wallet.gold || 0) + res.reward.gold; });
        if (ctx.player?.addXp) ctx.player.addXp(res.reward.xp);
        else if (res.reward.xp) ctx.store.update((s) => { s.profile = s.profile || { level: 1, xp: 0 }; s.profile.xp = (s.profile.xp || 0) + res.reward.xp; });
        try { ctx.bus?.emit?.('clan:donated', { card: pending.card, reward: res.reward }); } catch { /* nada */ }
      }
      saveNow(ctx);
      return res;
    },
    /** Recibir: suma la copia (o la reconoce como repetida). Se guarda ANTES de que se borre el aviso del servidor. */
    claim(did, item) {
      let res = null;
      ctx.store.update((s) => { res = applyInboxItemToSave(s, did, item, content()); });
      if (res === 'applied' || res === 'rejected') saveNow(ctx);
      if (res === 'applied') { try { ctx.bus?.emit?.('clan:received', { card: item.c, from: item.fn }); } catch { /* nada */ } }
      return res;
    },
    prune(inboxIds) { ctx.store.update((s) => { pruneClanIds(s, inboxIds); }); saveNow(ctx); },
    markRequest(at) {
      ctx.store.update((s) => { s.clan = normalizeClan(s.clan); s.clan.lastRequestAt = Math.max(s.clan.lastRequestAt, Number(at) || 0); });
      saveNow(ctx);
    },
    addSentRequest(cid, at = Date.now()) {
      ctx.store.update((s) => { s.clan = normalizeClan(s.clan); s.clan.sentRequests = [...s.clan.sentRequests.filter((x) => x.cid !== cid), { cid, at }].slice(-clanConfig(content()).maxSentRequests); });
      saveNow(ctx);
    },
    removeSentRequest(cid) {
      ctx.store.update((s) => { s.clan = normalizeClan(s.clan); s.clan.sentRequests = s.clan.sentRequests.filter((x) => x.cid !== cid); });
      saveNow(ctx);
    },
    setMembership: (info) => setClanMembership(ctx, info),
    clearMembership: (notice) => clearClanMembership(ctx, notice),
    setRole(r) { ctx.store.update((s) => { s.clan = normalizeClan(s.clan); s.clan.role = role(r); }); saveNow(ctx); },
    markRead(seq) { ctx.store.update((s) => { s.clan = normalizeClan(s.clan); s.clan.lastReadSeq = Math.max(s.clan.lastReadSeq, Number(seq) || 0); }); },
    seenReceived() { ctx.store.update((s) => { s.clan = normalizeClan(s.clan); s.clan.unseenReceived = 0; }); },
  };
}
