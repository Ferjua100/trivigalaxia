// Clanes (pantallas): conexión de los clanes compartida por la pantalla Clan, el Inicio (aviso del botón) y la pestaña
// Clanes del profe. Usa la MISMA sesión de Firebase que Online (onlineClient.js): el SDK solo se descarga al conectar.
//
// En segundo plano (design/clans/ARCHITECTURE.md §11), solo si el profe activó Online, el alumno entró en su clase y
// la partida tiene clan (o una donación pendiente), a los 2 s de llegar al Inicio:
//   - vigila playerClan/$me (si me expulsan o el profe borra el clan: aviso una vez; si un oficial me acepta: entro);
//   - recoge el buzón de copias donadas (exactamente una vez) con un aviso y una pequeña celebración;
//   - resuelve una donación de resultado desconocido (recarga a mitad);
//   - avisos del botón (invitaciones, solicitudes, mensajes nuevos) y latido del miembro cada 60 s;
//   - guerras de clanes (design/clan_wars): alta silenciosa en la guerra de la semana (así el clan sale en la clasificación
//     de la clase), liquidación de una batalla de guerra que quedó sin puntuar y aviso del cofre de guerra por recoger.
//     Con reglas antiguas en el servidor no pasa nada (se intenta, falla en silencio y lo explica la pestaña Guerra).
import { onlineConfigInfo, connectOnline, getOnlineSession } from './onlineClient.js';
import { createClanSaveBridge, getClanState, takeClanNotice } from '../progression/clans.js';
import { clanAccess, clanHomeBadge, unreadCount, receivedToastText, removedText, goneText } from './clanView.js';
import { ROLE } from '../net/clanLogic.js';
import { puente } from '../../casa/puente.js';   // [web]

const PUBLISH_EVERY_MS = 5 * 60 * 1000;
let bg = null;   // { session, svc, offs: [], cid, rank, timers }
const badgeState = { invitations: 0, requests: 0, seq: 0, warChests: 0 };
let publishedAt = 0;
let bridgeCache = null;
let selfLeave = null;   // clan del que acabo de salir yo (sin aviso «Ya no estás…»)

const emit = (ctx, e, p = {}) => { try { ctx.bus?.emit?.(e, p); } catch { /* nada */ } };

/** Avatar equipado (id) para la ficha del servidor. */
export function myAvatarId(ctx) {
  try { const d = ctx.cosmetics?.equippedDef?.('avatar'); if (d?.id) return d.id; } catch { /* nada */ }
  return ctx.store.get().profile?.avatar || null;
}

/** Quién soy para los clanes: apodo y código de Online, avatar y trofeos clásicos (nada más). */
export function clanIdentity(ctx) {
  const s = ctx.store.get();
  return { nick: s.online?.nick || '', av: myAvatarId(ctx), code: s.online?.classCode || null, tr: Math.max(0, Math.floor(Number(s.trophies) || 0)) };
}

/** 'noconfig' | 'noclass' | 'ok'. */
export function clanAccessOf(ctx) {
  return clanAccess({ configured: !!onlineConfigInfo(ctx).config, save: ctx.store.get() });
}

/** Puente partida ↔ servicio (una sola vez por ctx). */
export function clanBridge(ctx) {
  if (!bridgeCache || bridgeCache.ctx !== ctx) {
    // [web] Las monedas y la experiencia de donar las da el servidor (piezas/clanes.js); aquí solo se mueve la carta, que él también ha movido ya.
    const bridge = createClanSaveBridge({ store: ctx.store, bus: ctx.bus, get content() { return ctx.content; }, wallet: { add() {} }, player: { addXp() {} } });
    /** Lo jugado hasta ahora, en la cuenta: el servidor mira ahí qué cartas tiene cada uno. */
    bridge.flush = async () => {
      await ctx.store.saveNow?.();
      await Promise.race([(async () => { await puente.enviar(); await puente.enviar(); })(), new Promise((r) => { setTimeout(r, 6000); })]);
    };
    bridgeCache = { ctx, bridge };
  }
  return bridgeCache.bridge;
}

/**
 * Servicio de clanes conectado y con mi ficha publicada (W1). Lanza el error de conexión (mensaje en español).
 * También arranca lo de segundo plano.
 */
export async function connectClans(ctx, { publish = true } = {}) {
  const session = await connectOnline(ctx);
  const svc = session.clans;
  svc.setMe(clanIdentity(ctx));
  if (publish && (Date.now() - publishedAt > PUBLISH_EVERY_MS || bg?.session !== session)) {
    await svc.publishPlayer();
    publishedAt = Date.now();
  }
  if (bg?.session !== session) startBackground(ctx, session);
  return svc;
}

/** Estado de los avisos para el botón Clan del Inicio. → { count, dot } */
export function clanBadgeInfo(ctx) {
  const cl = getClanState(ctx);
  return clanHomeBadge({
    invitations: badgeState.invitations,
    requests: cl.clanId ? badgeState.requests : 0,
    received: cl.unseenReceived,
    unread: cl.clanId ? unreadCount(badgeState.seq, cl.lastReadSeq) : 0,
    warChests: cl.clanId ? badgeState.warChests : 0,
  });
}
export const clanBadgeCounters = () => ({ ...badgeState });

/** Llamar al llegar al Inicio: conecta en segundo plano si hace falta (y nunca para quien no tiene clan). */
export function maybeStartClanBackground(ctx, delay = 2000, siempre = false) {   // [web] siempre: aunque no tenga clan
  if (bg) return;
  if (clanAccessOf(ctx) !== 'ok') return;
  const cl = getClanState(ctx);
  if (!siempre && !cl.clanId && !cl.pendingDonation && !cl.sentRequests.length) return;
  setTimeout(() => { if (!bg) connectClans(ctx).catch(() => { /* sin red: la pantalla Clan lo explica */ }); }, delay);
}

function stopBackground() {
  if (!bg) return;
  for (const f of bg.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
  for (const f of bg.inner.splice(0)) { try { f?.(); } catch { /* nada */ } }
  clearInterval(bg.beat);
  bg = null;
}

function startBackground(ctx, session) {
  stopBackground();
  const svc = session.clans;
  const bridge = clanBridge(ctx);
  bg = { session, svc, offs: [], inner: [], cid: null, rank: null, beat: null, first: true };
  const me = bg;
  // Donación que quedó a medias (recarga): se resuelve una vez al conectar.
  svc.resolvePendingDonation(bridge).then((r) => { if (r === 'applied') emit(ctx, 'clan:changed'); }).catch(() => {});
  // Buzón: copias que me han donado.
  me.offs.push(svc.watchInbox(bridge, (items) => {
    const text = receivedToastText(items, ctx.content);
    if (text) {
      try { ctx.ui.toast?.show(text, { icon: '🎁', type: 'reward', duration: 4200 }); } catch { /* nada */ }
      celebrate(ctx, items.filter((x) => x.status === 'applied' || x.status === 'dup'));
      emit(ctx, 'clan:received', { items });
      emit(ctx, 'clan:changed');
    }
  }));
  // Mis invitaciones (también sin clan).
  me.offs.push(svc.watchInvitations((list) => { badgeState.invitations = list.length; emit(ctx, 'clan:badges'); }));
  // ¿En qué clan estoy según el servidor?
  me.offs.push(svc.watchMyClan((cid) => onMyClan(ctx, me, cid)));
  // Guerra: al recoger un cofre (o puntuar una batalla) se recalcula el aviso del botón.
  try { me.offs.push(ctx.bus.on('clanWar:claimed', () => { refreshWarBadge(ctx, me); })); } catch { /* sin bus */ }
  me.beat = setInterval(() => {
    if (bg !== me || !me.cid) return;
    svc.setMe(clanIdentity(ctx));
    svc.heartbeat(me.cid).catch(() => {});
    if (Date.now() - publishedAt > PUBLISH_EVERY_MS) svc.publishPlayer().then(() => { publishedAt = Date.now(); }, () => {});
  }, (svc.config?.heartbeatSec || 60) * 1000);
}

async function onMyClan(ctx, me, cid) {
  if (bg !== me) return;
  const svc = me.svc; const bridge = clanBridge(ctx);
  const cl = getClanState(ctx);
  if (cid === me.cid && !me.first) return;
  me.first = false;
  // Fuera del clan anterior: quitar los vigilantes del clan.
  for (const f of me.inner.splice(0)) { try { f?.(); } catch { /* nada */ } }
  me.cid = cid; me.rank = null;
  badgeState.requests = 0; badgeState.seq = 0; badgeState.warChests = 0;
  if (!cid) {
    // Sin clan también puede quedar una batalla de guerra sin puntuar (salí del clan a media semana).
    try { ctx.clanWar?.settle?.(me.session)?.catch?.(() => {}); } catch { /* nada */ }
    if (cl.clanId) {
      // Me han sacado (o el profe borró el clan). Si he salido yo, la pantalla ya lo había quitado de la partida.
      const gone = await clanGone(svc, cl.clanId);
      if (bg !== me) return;
      if (selfLeave === cl.clanId) { selfLeave = null; bridge.clearMembership(); }
      else if (getClanState(ctx).clanId === cl.clanId) {
        bridge.clearMembership(gone ? goneText(cl.name || '') : removedText(cl.name || ''));
      }
    }
    emit(ctx, 'clan:changed'); emit(ctx, 'clan:badges');
    return;
  }
  selfLeave = null;
  if (cl.clanId !== cid) {
    // He entrado (me aceptaron una solicitud) o la partida guardaba otro clan.
    let meta = null;
    try { meta = (await svc.getClan(cid))?.meta || null; } catch { meta = null; }
    if (bg !== me || me.cid !== cid) return;
    bridge.setMembership({ clanId: cid, name: meta?.name || null, badge: meta?.badge || null, role: ROLE.MEMBER });
    if (cl.sentRequests.length) for (const r of cl.sentRequests) bridge.removeSentRequest(r.cid);
    emit(ctx, 'clan:joined', { cid, name: meta?.name || '' });
  }
  svc.heartbeat(cid).catch(() => {});
  warBackground(ctx, me, cid);
  me.inner.push(svc.watchSeq(cid, (n) => { badgeState.seq = n; emit(ctx, 'clan:badges'); }));
  me.inner.push(svc.watchMyMember(cid, (m) => {
    if (bg !== me || me.cid !== cid || !m) return;
    if (m.r !== getClanState(ctx).role) bridge.setRole(m.r);
    if (m.r !== me.rank) {
      me.rank = m.r;
      if (me.reqOff) { me.reqOff(); me.reqOff = null; }
      badgeState.requests = 0;
      if (m.r >= ROLE.ELDER) {
        me.reqOff = svc.watchJoinRequests(cid, (list) => { badgeState.requests = list.length; emit(ctx, 'clan:badges'); });
        me.inner.push(() => { me.reqOff?.(); me.reqOff = null; });
      }
      emit(ctx, 'clan:badges');
    }
  }));
  emit(ctx, 'clan:changed'); emit(ctx, 'clan:badges');
}

/** Guerra de clanes en segundo plano: alta de la semana + batalla pendiente + cofres por recoger. Nunca lanza ni avisa. */
async function warBackground(ctx, me, cid) {
  const war = ctx.clanWar;
  const code = ctx.store.get().online?.classCode || null;
  if (!war || !code) return;
  try { await war.enrolBackground(me.session, { code, cid }); } catch { /* reglas antiguas o sin red */ }
  if (bg !== me || me.cid !== cid) return;
  await refreshWarBadge(ctx, me);
}
async function refreshWarBadge(ctx, me) {
  const war = ctx.clanWar;
  const code = ctx.store.get().online?.classCode || null;
  if (!war || !code || bg !== me || !me.cid) return;
  let n = 0;
  try { n = (await war.chests(me.session, { code })).filter((c) => c.state === 'ready').length; } catch { n = 0; }
  if (bg !== me) return;
  if (n !== badgeState.warChests) { badgeState.warChests = n; emit(ctx, 'clan:badges'); }
}

/**
 * ¿Se ha borrado el clan? El aviso «ya no estás en el clan» puede llegar antes que el borrado del clan (son consultas
 * distintas en el servidor), así que si el clan aún se ve se mira otra vez un momento después.
 */
export async function clanGone(svc, cid, retryMs = 1500) {
  for (let i = 0; i < 2; i++) {
    try { if (!(await svc.getClan(cid))) return true; } catch { return false; }
    if (i === 0) await new Promise((r) => setTimeout(r, retryMs));
  }
  return false;
}

/** Pequeña celebración al recibir copias: la carta salta en el centro con «+N». */
function celebrate(ctx, items) {
  if (!items.length || typeof document === 'undefined') return;
  try {
    if (ctx.store.get().settings?.reducedMotion) return;
    const c = items[0].c; const def = ctx.content.cardsById?.[c];
    const el = document.createElement('div');
    el.className = 'cl-gift-pop';
    el.setAttribute('aria-hidden', 'true');
    const card = ctx.ui.cardView?.renderCardMini?.(def, { showLevel: false }) || document.createElement('span');
    const n = document.createElement('b'); n.textContent = `+${items.length}`;
    const s = document.createElement('span'); s.className = 'cl-gift-sparkles'; s.textContent = '✦ ✦ ✦';
    el.append(s, card, n);
    document.body.appendChild(el);
    try { ctx.audio?.play?.('reward'); } catch { /* nada */ }
    setTimeout(() => el.remove(), 2400);
  } catch { /* nada */ }
}

/** Aviso pendiente (expulsado, clan borrado…) para enseñarlo una vez. */
export function nextClanNotice(ctx) { return takeClanNotice(ctx); }

/** La pantalla avisa de que SOY YO quien sale (así no se avisa «Ya no estás en el clan»). */
export function markSelfLeave(cid) { selfLeave = cid; }

/** Para pruebas y la pantalla: ¿está activo el segundo plano y en qué clan? */
export function clanBackgroundInfo() { return bg ? { cid: bg.cid, rank: bg.rank } : null; }
