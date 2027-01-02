// Sala Online — modo «👫 2 VS 2» (design/two_v_two/SPEC.md §2-§4; ARCHITECTURE.md §10 y §10.1). La pantalla online.js solo
// gana el cuarto botón y delega aquí: panel del modo, invitaciones (enviar / recibir / responder), «Buscar compañero», la
// espera «Sois N de 4», el equipo formado, las cancelaciones y la entrada en la sala de CUATRO. Navega a `duoBattle`.
// SOLO PERSONAS: en ningún sitio se ofrece jugar contra la IA ni se rellena un hueco; si no hay cuatro, se espera.
// `scr` es el objeto de la pantalla online.js (ctx, session, cls, me, classmates, state, searchToken, later, frame…).
import { conexion } from '../../casa/juego/firebase.js';   // [web]
import { h, imgWithFallback } from './dom.js';
import { fmt } from '../core/util.js';
import { DUO_TEXT, duoWaitText, duoClock, duoModeInfo, duoMateRow, duoMateStatus, duoAbandonNotice } from './duoView.js';
import { getOnline, settleOnlinePending, clearOnlinePending } from '../progression/onlineStats.js';
import { connectOnline, currentOnlineSession } from './onlineClient.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
const avatarOf = (content, id) => { const def = id ? content.cosmeticsById?.[id] : null; return { src: def?.image || def?.art?.[0]?.path || null, emoji: def?.emoji || '👥' }; };
const avatarEl = (ctx, id, cls = 'ol-avatar') => { const a = avatarOf(ctx.content, id); return h(`div.${cls}`, {}, imgWithFallback(a.src, { emoji: a.emoji || '👥', color: '#3a8dff', className: 'ol-avatar-img' })); };
const duoTrophies = (ctx) => { try { return Math.max(0, Number(ctx.duo?.trophies?.()) || 0); } catch { return 0; } };
const isDenied = (e) => e?.code === 'PERMISSION_DENIED' || /permission|denied/i.test(String(e?.message || e || ''));

/** ¿Hay modo 2 vs 2 en este juego? */
export const duoEnabled = (ctx) => { try { return !!ctx.duo?.enabled?.(); } catch { return false; } };

/** Lo que se sabe del 2 vs 2 en este servidor: 'ok' | 'rulesOld' | null (aún no se ha preguntado). */
export function duoSupport(scr) { try { return scr.session?.duoSupport?.(scr.cls?.code) || null; } catch { return null; } }

/** Datos del cuarto botón de modo (candado de reglas antiguas incluido). */
export function duoModeButtonInfo(scr) { return duoModeInfo({ enabled: duoEnabled(scr.ctx), support: duoSupport(scr), trophies: duoTrophies(scr.ctx) }); }

/** Ventana del candado (reglas antiguas). Nunca un botón muerto. */
export function openDuoLock(ctx) {
  return ctx.ui.modal.open({ title: DUO_TEXT.lockTitle, className: 'duo-lock-modal',
    content: h('div.duo-lock', {}, h('div.ol-big-icon', { 'aria-hidden': 'true' }, '🔒'), h('p', {}, DUO_TEXT.lockBody)),
    actions: [{ label: DUO_TEXT.lockOk, primary: true, value: 'ok' }] });
}

/** Vuelve a preguntar al servidor (el profe puede haber pegado las reglas con el juego abierto). → true si ya se puede. */
export async function recheckDuo(scr) {
  try { await scr.session?.probeDuo?.(scr.cls?.code, { force: true }); } catch { /* nada */ }
  const ok = duoSupport(scr) !== 'rulesOld';
  if (ok) publishDuoTrophies(scr);
  return ok;
}

/** Mis copas 2 vs 2 en la presencia (las ven los compañeros con el modo 2 vs 2 elegido). */
export function publishDuoTrophies(scr) { try { scr.session?.setPresenceDuo?.(0, duoTrophies(scr.ctx))?.catch?.(() => {}); } catch { /* nada */ } }

/** Fila de un compañero con el modo 2 vs 2 elegido: «👫 Invitar», «versión antigua»… → elemento. */
export function duoMateRowEl(scr, p) {
  const { ctx } = scr;
  const row = duoMateRow(p, { inLobby: scr.state === 'lobby' });
  const why = !p.sameVersion ? `${p.nick || 'Tu compañero'} tiene otra versión del juego: no podéis jugar juntos hasta que los dos tengáis la misma.` : row.why;
  const other = !why ? {} : { role: 'button', tabindex: '0', 'aria-label': `${p.nick || 'Compañero'}: ${p.sameVersion ? DUO_TEXT.oldVersionRow : 'otra versión del juego'}`,
    onclick: () => { sfx(ctx, 'click'); ctx.ui.toast?.show(why, { icon: '🔄', type: 'info', duration: 5000 }); },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } } };
  const status = !p.sameVersion ? 'otra versión del juego' : row.old ? DUO_TEXT.oldVersionRow : (duoMateStatus(p) || (p.status === 'playing' ? 'jugando' : p.status === 'searching' ? 'buscando rival' : 'en la sala'));
  return h(`div.ol-mate.duo-mate${why ? '.is-other' : ''}`, { dataset: { uid: p.uid, tv: p.tv == null ? 'old' : String(p.tv) }, ...other },
    avatarEl(ctx, p.avatar),
    h('div.ol-mate-info', {}, h('div.ol-mate-top', {}, h('b.ol-mate-nick', {}, p.nick || '¿?'), row.chip ? h('span.ol-mate-tr.duo-mate-tr', { title: 'Copas 2 vs 2' }, row.chip) : null),
      h('small', {}, status)),
    row.canInvite ? h('button.btn.btn-small.btn-green.duo-invite', { 'aria-label': `Invitar a ${p.nick || 'tu compañero'} a tu equipo`, onclick: () => { sfx(ctx, 'click'); inviteMate(scr, p); } }, DUO_TEXT.invite) : null);
}

/**
 * Paso «2 · ¿Con quién?» con «👫 2 vs 2» elegido (sala ordenada, design/online_menu §2.4): «🔎 Buscar compañero» (principal),
 * copas 2 vs 2 y estadísticas. La explicación, las reglas y «O invita…» van a «❓ ¿Cómo funciona?» (duoHelpParts) y el
 * «🛣️ Camino 2 vs 2» a «🎁 Premios». La lista con «👫 Invitar» la pinta la sala (duoMateRowEl). → [elementos]
 */
export function duoPlayParts(scr) {
  const { ctx } = scr;
  const find = h('button.btn.btn-primary.btn-big.ol-search.duo-find', { onclick: () => { sfx(ctx, 'deploy'); findMate(scr); } }, DUO_TEXT.findMate);
  let stats = ''; try { stats = ctx.duo.statsLine(); } catch { stats = ''; }
  return [
    find,
    h('p.duo-headline', {}, h('b', {}, DUO_TEXT.mode), ` · 🏆 ${fmt(duoTrophies(ctx))} copas 2 vs 2`),
    stats ? h('p.ol-stats.duo-stats', {}, stats) : null,
  ].filter(Boolean);
}
/** Textos de «❓ ¿Cómo funciona?» del 2 vs 2 (los de siempre, palabra por palabra). */
export function duoHelpParts(ctx) {
  const level = ctx.content.duo?.battle?.level ?? ctx.content.online?.level ?? 9;
  return [DUO_TEXT.explain, DUO_TEXT.fair(level), DUO_TEXT.inviteHint];
}
/** Copas 2 vs 2 (para la tarjeta de «🎁 Premios»). */
export const duoTrophyCount = duoTrophies;

// ---------------------------------------------------------------------------------------------------------------- espera
/**
 * Pantalla ÚNICA de espera (SPEC §4): cuatro casillas, «Sois N de 4», reloj, aviso a los 60 s y Cancelar. Nunca muda.
 * → { setCount(n), setMate(info), setRivals([info, info]), setReady(text?), showLonely(), setSub(text), stop() }
 */
function waitScreen(scr, { token, mate = null, onCancel }) {
  const { ctx } = scr;
  const slot = (cls, info, label) => h(`div.duo-slot${cls}${info ? '' : '.is-empty'}`, {},
    info ? avatarEl(ctx, info.avatar, 'ol-avatar.duo-slot-avatar') : h('div.ol-avatar.duo-slot-avatar.duo-slot-q', { 'aria-hidden': 'true' }, '?'),
    h('b.duo-slot-nick', {}, info ? (info.nick || 'Compañero') : '…'), h('small', {}, label));
  const mine = h('div.duo-slots-team.is-mine');
  const theirs = h('div.duo-slots-team.is-rivals');
  let mateInfo = mate; let rivals = [null, null]; let count = mateInfo ? 2 : 1;
  // Otras personas que ya esperan pero aún no son de mi partida: se pintan como siluetas «Esperando», para que el dibujo
  // cuadre con «Sois N de 4» (nunca son inventadas: salen del recuento real de las colas).
  const others = (n) => h('div.duo-slot.is-waiting', {}, h('div.ol-avatar.duo-slot-avatar.duo-slot-q', { 'aria-hidden': 'true' }, '👤'), h('b.duo-slot-nick', {}, 'Esperando'), h('small', {}, n));
  const paintSlots = () => {
    let extra = Math.max(0, (ready ? 0 : count) - 1 - (mateInfo ? 1 : 0) - rivals.filter(Boolean).length);
    const mateEl = mateInfo ? slot('.is-mate', mateInfo, 'Tu compañero') : extra > 0 ? (extra--, others('Compañero')) : slot('.is-mate', null, 'Compañero');
    const rivalEl = (i) => (rivals[i] ? slot('.is-rival', rivals[i], 'Rival') : extra > 0 ? (extra--, others('Rival')) : slot('.is-rival', null, 'Rival'));
    mine.replaceChildren(slot('.is-me', { nick: scr.me.nick, avatar: scr.me.avatar }, 'Tú'), mateEl);
    theirs.replaceChildren(rivalEl(0), rivalEl(1));
  };
  const main = h('p.ol-wait-text.duo-wait-main', { role: 'status' });
  const sub = h('span.duo-wait-sub');
  const clock = h('b.duo-wait-clock', {}, '0:00');
  const lonely = h('div.ol-lonely.duo-lonely');
  let ready = false; let lateCancel = null; let lateShown = false;
  const cancel = h('button.btn.btn-red.ol-cancel.duo-cancel', { onclick: async () => { sfx(ctx, 'click'); cancel.disabled = true; const late = ready && lateCancel; await (late ? lateCancel() : onCancel?.()); if (scr.alive && (late || token === scr.searchToken)) cancel.disabled = false; } }, DUO_TEXT.cancel);
  const paintText = () => {
    const t = duoWaitText(ready ? 4 : count, { hasMate: !!mateInfo });
    main.textContent = t.main; sub.textContent = t.sub;
    main.dataset.n = String(t.n);
    cancel.hidden = t.ready && !lateShown; clock.parentElement.hidden = t.ready;
    if (t.ready) lonely.replaceChildren();
  };
  paintSlots();
  const t0 = Date.now();
  scr.frame(DUO_TEXT.mode, `${conexion.saludo?.clase.nombre ?? 'Tu clase'} · con copas 2 vs 2`,
    h('div.ol-card.ol-searching.duo-wait', {},
      h('div.duo-slots', {}, mine, h('div.duo-slots-vs', { 'aria-hidden': 'true' }, 'VS'), theirs),
      main,
      h('p.ol-dim.duo-wait-line', {}, sub, ' ', clock),
      h('p.ol-dim.duo-wait-note', {}, 'Solo compañeros de tu clase. Aquí nunca juega la IA.'),
      lonely, cancel));
  paintText();
  let alive = true;
  const tick = () => { if (!alive || !scr.alive || token !== scr.searchToken) return; clock.textContent = duoClock((Date.now() - t0) / 1000); scr.later(tick, 500); };
  tick();
  return {
    setCount(n) { if (!alive) return; count = Math.max(mateInfo ? 2 : 1, Math.min(3, Number(n) || 0)); if (Number(n) >= 4) ready = true; paintSlots(); paintText(); },
    /** Ya hay cuatro y se prepara la sala: si tarda más de afterMs, «Cancelar» vuelve a salir y hace fn (salir de verdad). */
    allowCancelLater(fn, afterMs = 8000, still = () => true) {
      lateCancel = fn;
      scr.later(() => { if (!alive || !scr.alive || !still()) return; lateShown = true; paintText(); }, afterMs);
    },
    setMate(info) { mateInfo = info || null; paintSlots(); paintText(); },
    setRivals(list) { rivals = [list?.[0] || null, list?.[1] || null]; paintSlots(); },
    setReady(text = null) { ready = true; paintSlots(); paintText(); if (text) main.textContent = text; },
    setSub(text) { sub.textContent = text; },
    showLonely() {
      if (!alive || ready) return;
      lonely.replaceChildren(h('p.ol-lonely-text', {}, DUO_TEXT.lonely),
        h('div.ol-actions', {},
          h('button.btn.btn-blue.duo-keep', { onclick: () => { sfx(ctx, 'click'); lonely.replaceChildren(); try { scr.session.keepWaitingDuo?.(); } catch { /* nada */ } } }, DUO_TEXT.keepWaiting),
          h('button.btn.duo-back', { onclick: () => { sfx(ctx, 'click'); onCancel?.(); } }, DUO_TEXT.backLobby)));
    },
    stop() { alive = false; },
  };
}

function deckOk(scr) {
  const { problem } = scr.deckOrProblem();
  if (!problem) return true;
  scr.ctx.ui.toast?.show(`${problem} Prepáralo en Mazos.`, { icon: '🃏', type: 'warn', duration: 3500 });
  return false;
}

/** Candado: si el servidor tiene reglas antiguas se explica y no se sigue. → true si se puede jugar. */
async function ensureRules(scr) {
  if (duoSupport(scr) !== 'rulesOld') return true;
  const ok = await recheckDuo(scr);
  if (!ok && scr.alive) { sfx(scr.ctx, 'error'); openDuoLock(scr.ctx); if (scr.state === 'lobby') scr.renderLobby(); }
  return ok;
}

async function backToLobby(scr, notice = null) {
  scr.searchToken++;
  scr.duo.wait?.stop(); scr.duo.wait = null; scr.duo.pair = null;
  try { await scr.session.cancelDuo?.(); } catch { /* nada */ }
  publishDuoTrophies(scr);
  if (scr.alive) scr.renderLobby(notice);
}

/** «🔎 Buscar compañero» (SPEC §3.2): entro solo; el juego me junta con el primero que también busque. */
export async function findMate(scr) {
  const { ctx } = scr;
  if (scr.state !== 'lobby' || !deckOk(scr) || !(await ensureRules(scr))) return;
  if (!scr.alive || scr.state !== 'lobby') return;
  const token = ++scr.searchToken;
  scr.state = 'duoSolo';
  const wait = waitScreen(scr, { token, onCancel: async () => {
    const r = await scr.session.cancelDuo().catch(() => ({}));
    if (!scr.alive || token !== scr.searchToken) return;
    if (r?.paired) { ctx.ui.toast?.show('¡Ya había compañero! Sois equipo.', { icon: '👫', type: 'info', duration: 2500 }); return; }
    backToLobby(scr);
  } });
  scr.duo.wait = wait;
  try { onDuoInvites(scr, scr.duo.invites || []); } catch { /* nada */ }
  let pair = null;
  try { pair = await scr.session.findDuoMate({ onCount: (n) => { if (token === scr.searchToken) wait.setCount(n); }, onLonely: () => { if (token === scr.searchToken) wait.showLonely(); } }); }
  catch (e) {
    wait.stop();
    if (!scr.alive || token !== scr.searchToken) return;
    if (isDenied(e)) { await recheckDuo(scr); if (duoSupport(scr) === 'rulesOld') { await backToLobby(scr); if (scr.alive) openDuoLock(ctx); return; } }
    backToLobby(scr, DUO_TEXT.searchFailed);
    return;
  }
  wait.stop();
  if (!scr.alive || token !== scr.searchToken || !pair) return;   // null = cancelado
  teamReady(scr, pair);
}

/** «👫 Invitar» (SPEC §3.1): espera de 30 s con Cancelar; si acepta, somos equipo. */
export async function inviteMate(scr, p) {
  const { ctx } = scr;
  if (scr.state !== 'lobby' || !deckOk(scr) || !(await ensureRules(scr))) return;
  if (!scr.alive || scr.state !== 'lobby') return;
  const token = ++scr.searchToken;
  scr.state = 'duoInvite';
  const secs = Math.max(10, Number(ctx.content.duo?.wait?.inviteSec) || 30);
  const t0 = Date.now();
  const text = h('p.ol-wait-text.duo-invite-wait', { role: 'status' }, DUO_TEXT.waitingInvite(p.nick, secs));
  const stop = async (notice = null) => {
    if (token !== scr.searchToken) return;
    scr.searchToken++;
    const out = scr.duo.inviteOut; scr.duo.inviteOut = null; scr.duo.inviteTo = null;
    try { await out?.cancel?.(); } catch { /* nada */ }
    if (scr.alive) { scr.state = 'lobby'; scr.renderLobby(notice); }
  };
  scr.frame('Invitación enviada', `${DUO_TEXT.mode} con ${p.nick || 'tu compañero'}`,
    h('div.ol-card.ol-searching.duo-inviting', {},
      h('div.ol-radar', { 'aria-hidden': 'true' }, h('i'), h('i'), h('span.ol-radar-me', {}, avatarEl(ctx, p.avatar))),
      text,
      h('p.ol-dim', {}, DUO_TEXT.inviteBody),
      h('button.btn.btn-red.ol-cancel.duo-cancel', { onclick: () => { sfx(ctx, 'click'); stop(); } }, DUO_TEXT.cancel)));
  const tick = () => {
    if (!scr.alive || token !== scr.searchToken) return;
    const left = secs - (Date.now() - t0) / 1000;
    if (left <= 0) { sfx(ctx, 'error'); stop(DUO_TEXT.declined(p.nick)); return; }
    text.textContent = DUO_TEXT.waitingInvite(p.nick, left);
    scr.later(tick, 500);
  };
  scr.duo.inviteTo = { uid: p.uid, nick: p.nick, avatar: p.avatar || null };
  try {
    scr.duo.inviteOut = scr.session.inviteDuo(p.uid, (a) => {
      if (!scr.alive || token !== scr.searchToken) return;
      scr.duo.inviteOut = null; scr.duo.inviteTo = null;
      if (a.state === 'accepted' && a.pair) { scr.searchToken++; teamReady(scr, a.pair); }
      else { sfx(ctx, 'error'); scr.searchToken++; scr.state = 'lobby'; scr.renderLobby(DUO_TEXT.declined(p.nick)); }
    }, { mateInfo: { nick: p.nick, avatar: p.avatar || null },
      onError: async (e) => {
        if (!scr.alive || token !== scr.searchToken) return;
        const old = isDenied(e) ? !(await recheckDuo(scr)) : false;
        await stop(old ? null : DUO_TEXT.inviteFailed(p.nick));
        if (old && scr.alive) openDuoLock(ctx);
      } });
  } catch { stop(DUO_TEXT.inviteFailed(p.nick)); return; }
  tick();
}

/** Invitaciones recibidas (SPEC §3.1): ventana «👫 Lucía te invita a su equipo». Fuera de la sala se rechazan solas. */
export function onDuoInvites(scr, list) {
  const { ctx } = scr;
  const D = scr.duo;
  const valid = (list || []).filter((x) => x && x.fromUid && (x.v == null || x.v === scr.session.version));
  D.invites = valid;
  if (!scr.alive) return;
  // Los dos se han invitado a la vez («👫 Otra con Marco» en los dos): el de uid más bajo acepta la del otro y retira la suya.
  D.declined ||= new Set();
  const key = (x) => `${x.fromUid}:${x.at || ''}`;
  const decline = (x) => { if (D.declined.has(key(x))) return; D.declined.add(key(x)); scr.session.answerDuoInvite(x, false).catch(() => {}); };
  // La invitación de la ventana abierta ya no está (quien invitaba canceló o se le acabó el tiempo): se cierra y se avisa,
  // sin contestar (el servidor ya no la tiene). Si la ventana ya se contestó, no se toca.
  if (D.modalFor && D.closeModal && !valid.some((x) => x.fromUid === D.modalFor)) {
    const gone = D.modalInvite;
    D.withdrawn = true;
    try { D.closeModal(); } catch { /* nada */ }
    ctx.ui.toast?.show(DUO_TEXT.inviteWithdrawn(gone?.nick), { icon: '👫', type: 'info', duration: 3500 });
  }
  const to = D.inviteTo;
  if (scr.state === 'duoInvite' && to) {
    // Estoy invitando a otro: las demás invitaciones se contestan «ahora no» enseguida (nadie espera 30 s en balde).
    for (const x of valid) if (x.fromUid !== to.uid) decline(x);
    const c = valid.find((x) => x.fromUid === to.uid);
    if (c && scr.session.uid < c.fromUid) {
      scr.searchToken++;
      const out = D.inviteOut; D.inviteOut = null; D.inviteTo = null;
      Promise.resolve(out?.cancel?.()).catch(() => {}).then(() => scr.session.answerDuoInvite(c, true)).then((pair) => {
        if (!scr.alive) return;
        if (pair) teamReady(scr, pair); else { scr.state = 'lobby'; scr.renderLobby(DUO_TEXT.inviteFailed(c.nick)); }
      }).catch(() => { if (scr.alive) { scr.state = 'lobby'; scr.renderLobby(DUO_TEXT.inviteFailed(c.nick)); } });
    }
    return;
  }
  // Quien está buscando o jugando no recibe invitaciones: se contestan «ahora no» para que quien invita no espere 30 s.
  if (scr.state !== 'lobby') {
    for (const x of valid) decline(x);
    return;
  }
  const c = valid.find((x) => !D.declined.has(key(x)));
  if (!c || D.modalFor) return;
  // Otra ventana abierta (un reto, un premio…): se mira otra vez en un momento, sin perder la invitación.
  if (scr.challengeModalFor || (ctx.ui.modal.count || 0) > 0) { scr.later(() => onDuoInvites(scr, D.invites), 1500); return; }
  D.modalFor = c.fromUid; D.modalInvite = c; D.withdrawn = false;
  sfx(ctx, 'unlock');
  let answered = false;
  const answer = async (accept) => {
    if (answered) return; answered = true;
    D.closeModal = null;
    D.declined.add(key(c));
    // Retirada mientras estaba abierta: no hay nada que contestar (el aviso ya ha salido).
    if (D.withdrawn) { D.withdrawn = false; D.modalFor = null; D.modalInvite = null; return; }
    const can = accept && scr.alive && scr.state === 'lobby' && !scr.deckOrProblem().problem;
    try {
      const pair = await scr.session.answerDuoInvite(c, can);
      D.modalFor = null; D.modalInvite = null;
      if (can && pair && scr.alive) { scr.searchToken++; if (scr.memory) scr.memory.mode = 'duo'; teamReady(scr, pair); return; }
      if (accept && !can && scr.alive) { const p = scr.deckOrProblem().problem; if (p) ctx.ui.toast?.show(`${p} Prepáralo en Mazos.`, { icon: '🃏', type: 'warn' }); }
      else if (accept && !pair && scr.alive) ctx.ui.toast?.show(DUO_TEXT.inviteWithdrawn(c.nick), { icon: '👫', type: 'info', duration: 3500 });
    } catch (e) {
      // El servidor ya no tiene la invitación (la retiró justo antes): mismo aviso que si no estuviera.
      if (accept && scr.alive) ctx.ui.toast?.show(isDenied(e) ? DUO_TEXT.inviteWithdrawn(c.nick) : DUO_TEXT.inviteFailed(c.nick), { icon: '👫', type: 'info', duration: 3500 });
    }
    D.modalFor = null; D.modalInvite = null;
  };
  const handle = ctx.ui.modal.open({ title: DUO_TEXT.inviteTitle(c.nick), className: 'ol-challenge-modal.duo-invite-modal',
    content: h('div.ol-challenge-in.duo-invite-in', {}, avatarEl(ctx, c.avatar, 'ol-avatar.ol-avatar-big'), h('p', {}, DUO_TEXT.inviteBody),
      h('p.ol-dim', {}, 'Cartas a nivel 9 para los cuatro. Solo personas de tu clase.')),
    onClose: (v) => answer(v === 'yes'),
    actions: [{ label: DUO_TEXT.inviteNo, value: 'no' }, { label: DUO_TEXT.inviteYes, primary: true, value: 'yes' }] });
  D.closeModal = () => { try { handle?.close?.('no'); } catch { /* nada */ } };
  scr.later(() => { if (!answered) { try { handle?.close?.('no'); } catch { answer(false); } } }, Math.max(10, Number(ctx.content.duo?.wait?.inviteSec) || 30) * 1000);
}

/** Equipo formado (SPEC §3.3 y §4): «¡Sois equipo!» y empieza sola la búsqueda de rivales. */
export async function teamReady(scr, pair, { notice = null, avoidRoom = null } = {}) {
  const { ctx } = scr;
  const token = ++scr.searchToken;
  scr.state = 'duoTeam';
  scr.duo.pair = pair;
  const mate = pair.mateInfo || { nick: 'Compañero', avatar: null };
  let mateGone = null;
  const wait = waitScreen(scr, { token, mate, onCancel: async () => {
    const r = await scr.session.cancelDuo().catch(() => ({}));
    if (!scr.alive || token !== scr.searchToken) return;
    if (r?.matched) { wait.setReady(DUO_TEXT.alreadyMatched); return; }
    backToLobby(scr);
  } });
  scr.duo.wait = wait;
  try { onDuoInvites(scr, scr.duo.invites || []); } catch { /* nada */ }   // ya tengo equipo: las pendientes, «ahora no»
  sfx(ctx, 'unlock');
  ctx.ui.toast?.show(notice || DUO_TEXT.team(scr.me.nick, mate.nick), { icon: '👫', type: notice ? 'warn' : 'success', duration: 3200 });
  let match = null;
  try {
    match = await scr.session.searchDuoRivals(pair, { avoidRoom, onCount: (n) => { if (token === scr.searchToken) wait.setCount(n); },
      onMateGone: (why) => { mateGone = why || 'gone'; }, onLonely: () => { if (token === scr.searchToken) wait.showLonely(); } });
  } catch (e) {
    wait.stop();
    if (!scr.alive || token !== scr.searchToken) return;
    if (isDenied(e)) { await recheckDuo(scr); if (duoSupport(scr) === 'rulesOld') { await backToLobby(scr); if (scr.alive) openDuoLock(ctx); return; } }
    backToLobby(scr, DUO_TEXT.searchFailed);
    return;
  }
  if (!scr.alive || token !== scr.searchToken) { wait.stop(); return; }
  if (!match) {
    wait.stop();
    if (mateGone) { mateLeftTeam(scr, mate); return; }
    return;   // cancelado por mí: backToLobby ya pinta la sala
  }
  enterMatch(scr, match, pair, wait);
}

/** Mi compañero ha salido del equipo antes de encontrar rivales (SPEC §3.3): nunca me quedo esperando sin saberlo. */
function mateLeftTeam(scr, mate) {
  const { ctx } = scr;
  scr.searchToken++;
  scr.state = 'duoMateLeft';
  scr.duo.pair = null;
  sfx(ctx, 'error');
  publishDuoTrophies(scr);
  scr.frame(DUO_TEXT.mode, null,
    h('div.ol-card.ol-rejoin-card.duo-mate-left', {},
      h('div.ol-big-icon', { 'aria-hidden': 'true' }, '👋'),
      h('h2', {}, DUO_TEXT.mateLeftTeam(mate?.nick)),
      h('p', {}, 'No pasa nada: nadie pierde copas. ¡Busca otro compañero!'),
      h('div.ol-actions', {},
        h('button.btn.btn-primary.btn-big.duo-find-another', { onclick: () => { sfx(ctx, 'deploy'); scr.state = 'lobby'; findMate(scr); } }, DUO_TEXT.findAnother),
        h('button.btn.duo-back', { onclick: () => { sfx(ctx, 'click'); scr.state = 'lobby'; scr.renderLobby(); } }, DUO_TEXT.backLobby))));
}

/** Ya hay cuatro (SPEC §4): sala de 4, «listo» y a la batalla. Si alguien no llega: «Un jugador no ha llegado. Volvemos a buscar.» */
async function enterMatch(scr, match, pair, wait) {
  const { ctx } = scr;
  const token = ++scr.searchToken;
  scr.state = 'duoFound';
  const info = (uid) => { const p = (scr.classmates || []).find((x) => x.uid === uid); return p ? { nick: p.nick, avatar: p.avatar || null } : null; };
  const mine = match.seats.indexOf(scr.session.uid);
  const rivalUids = match.seats.filter((_, i) => (i < 2) !== (mine < 2));
  wait.setRivals(rivalUids.map(info));
  wait.setReady();
  sfx(ctx, 'unlock');
  let room = null;
  const failed = async (e) => {
    wait.stop();
    try { await room?.leave?.(); } catch { /* nada */ }
    if (!scr.alive || token !== scr.searchToken) return;
    if (e?.code === 'deck') { try { await scr.session.abortDuo?.(); } catch { /* nada */ } backToLobby(scr); return; }   // [web] su mazo no vale: el motivo ya lo dice el aviso (casa/entrar.js); esperar otra vez sería lo mismo
    // El equipo sigue completo: vuelve solo a la espera (si mi compañero es quien no llegó, la espera lo dirá en segundos).
    teamReady(scr, pair, { notice: DUO_TEXT.notArrived, avoidRoom: match.room });
  };
  // Si preparar la sala tarda (alguien no llega), «Cancelar» vuelve a salir: nadie se queda atrapado en esta pantalla.
  wait.allowCancelLater(async () => {
    if (token !== scr.searchToken) return;
    scr.searchToken++;
    wait.stop();
    try { await room?.leave?.(); } catch { /* nada */ }
    try { await scr.session.abortDuo?.(); } catch { /* nada */ }
    if (scr.alive) backToLobby(scr);
  }, 8000, () => token === scr.searchToken);
  try {
    let arenaId = null; try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
    room = await scr.session.prepareDuoRoom(match, { arenaId });
    if (!scr.alive || token !== scr.searchToken) { room.leave?.().catch?.(() => {}); return; }
    const { deck } = scr.deckOrProblem();
    const cosm = {}; try { const t = ctx.cosmetics?.equipped?.('towerSkin') || ctx.store.get().cosmetics?.equipped?.towerSkin; if (typeof t === 'string') cosm.towerSkin = t; } catch { /* nada */ }
    await scr.session.publishMe(room, { nick: scr.me.nick, avatar: scr.me.avatar, deck: deck.slice(0, 8), ready: true, trophies: duoTrophies(ctx), cosmetics: cosm,
      towerTroopId: (() => { try { return ctx.towerTroops?.selected?.() || null; } catch { return null; } })() });
    const start = await scr.session.startDuoMatch(room);
    if (!scr.alive || token !== scr.searchToken) return;
    wait.stop();
    scr.toBattle = true;
    ctx.router.go('duoBattle', { room, start, classCode: room.code || scr.cls.code, me: { nick: scr.me.nick, avatar: scr.me.avatar } }, { replace: true });
  } catch (e) {
    console.warn('[2v2] sala', e?.code || e?.message || e);
    await failed(e);
  }
}

// --------------------------------------------------------------------------------------------------- partida a medias
/** Pantalla «Partida a medias» de un 2 vs 2 (SPEC §6.2). pending = save.online.pending con duo: true. */
export function renderDuoRejoin(scr, pending) {
  const { ctx } = scr;
  scr.state = 'rejoin';
  const token = ++scr.searchToken;
  const leave = () => { sfx(ctx, 'click'); settleDuoRejoin(scr, true); ctx.router.go('home', {}, { replace: true }); };
  scr.frame(DUO_TEXT.rejoinTitle, null,
    h('div.ol-card.ol-rejoin-card.duo-rejoin', {},
      h('div.ol-big-icon', { 'aria-hidden': 'true' }, '⏱️'),
      h('h2', {}, DUO_TEXT.rejoinLine(pending.mate || null)),
      h('p', {}, DUO_TEXT.rejoinHurry),
      h('div.ol-actions', {},
        h('button.btn.btn-primary.btn-big.ol-rejoin', { onclick: () => { sfx(ctx, 'click'); tryDuoRejoin(scr, pending); } }, '▶ Volver a la partida'),
        h('button.btn.ol-rejoin-leave', { onclick: leave }, DUO_TEXT.rejoinLeave))));
  // Mientras se decide se mira la sala: si ya no se puede volver, la pantalla lo dice (no promete una partida acabada).
  const watch = async () => {
    if (!scr.alive || token !== scr.searchToken || scr.state !== 'rejoin') return;
    let st = 'playing';
    try { const s = await connectOnline(ctx); st = await s.duoPendingStatus(pending.classCode, pending.room); } catch { st = 'playing'; }
    if (!scr.alive || token !== scr.searchToken || scr.state !== 'rejoin') return;
    if (st === 'gone') { scr.renderRoomLost(); return; }   // [web]
    if (st !== 'playing') { renderDuoRejoinOver(scr, pending); return; }
    scr.later(watch, 3000);
  };
  watch();
}

/** Liquida el 2 vs 2 a medias como derrota por abandono (una sola vez por sala). → outcome | null */
export function settleDuoRejoin(scr, showToast) {
  const { ctx } = scr;
  const p = getOnline(ctx).pending;
  if (!p) return null;
  let now = null;
  try { const fb = currentOnlineSession()?.fb; if (fb?.uid) now = fb.serverNow(); } catch { now = null; }
  let res = null;
  try { res = settleOnlinePending(ctx, { now }); } catch { clearOnlinePending(ctx); }
  const out = res?.duoResult || null;
  if (showToast) ctx.ui.toast?.show(duoAbandonNotice(out), { icon: '🏳️', type: 'warn', duration: 5000 });
  return out;
}

function renderDuoRejoinOver(scr, pending, text = null) {
  const { ctx } = scr;
  scr.state = 'rejoinOver';
  scr.searchToken++;
  const out = settleDuoRejoin(scr, false);
  // Tres finales posibles: no llegó a empezar (sin copas), ya había terminado (vale su resultado) o siguió sin mí (derrota).
  const ns = !!out?.notStarted;
  const ended = !ns && !!out && out.abandoned === false && ['win', 'lose', 'draw'].includes(out.result);
  sfx(ctx, ended && out.result === 'win' ? 'victory' : ns ? 'click' : 'error');
  let line = null; try { line = out && !ns ? ctx.duo.resultLine(out) : null; } catch { line = null; }
  scr.frame(ns ? DUO_TEXT.notStartedTitle : ended ? DUO_TEXT.endedTitle : DUO_TEXT.rejoinOverTitle, null,
    h('div.ol-card.ol-rejoin-card.ol-rejoin-over.duo-rejoin-over', {},
      h('div.ol-big-icon', { 'aria-hidden': 'true' }, ns ? '👫' : ended ? (out.result === 'win' ? '🏆' : '🤝') : '🏳️'),
      h('h2', {}, text || (ns ? DUO_TEXT.notStartedSelf : ended ? DUO_TEXT.endedWhileAway : DUO_TEXT.kicked)),
      line ? h('p.duo-rejoin-line', {}, `${line.icon} ${line.text}`) : ns ? null : h('p', {}, 'Cuenta como derrota.'),
      ns || ended ? null : h('p.ol-dim', {}, '¡Ánimo! En la siguiente partida, no cierres el juego hasta el final.'),
      h('div.ol-actions', {},
        h('button.btn.btn-primary.btn-big.ol-rejoin-lobby', { onclick: () => { sfx(ctx, 'click'); if (scr.memory) scr.memory.mode = 'duo'; scr.params = { ...scr.params, rejoin: null, again: true, mode: 'duo' }; scr.start(); } }, '🌐 Ir a la sala de la clase'),
        h('button.btn', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('home', {}, { replace: true }); } }, 'Inicio'))));
}

export async function tryDuoRejoin(scr, pending) {
  const { ctx } = scr;
  scr.state = 'rejoining'; scr.searchToken++;
  scr.frame('Volviendo a la partida…', null, h('div.ol-card.ol-connecting', {}, h('div.ol-spinner'), h('p', {}, 'Conectando…')));
  try {
    scr.session = await connectOnline(ctx);
    const r = await scr.session.rejoinDuo(pending.classCode, pending.room);
    if (!scr.alive) return;
    if (!r && (await scr.session.duoPendingStatus(pending.classCode, pending.room)) === 'gone') { scr.renderRoomLost(); return; }   // [web]
    if (!r || r.ended || r.kicked) { renderDuoRejoinOver(scr, pending); return; }
    const o = getOnline(ctx);
    const mine = r.info?.[r.room.mySeat] || {};
    scr.toBattle = true;
    ctx.router.go('duoBattle', { room: r.room, start: { setup: r.setup, meta: r.meta, startAt: r.meta.startAt, info: r.info }, initial: r.initial, classCode: pending.classCode,
      me: { nick: o.nick || mine.nick || 'Tú', avatar: mine.avatar || null }, rejoined: true }, { replace: true });
  } catch (e) {
    if (!scr.alive) return;
    renderDuoRejoinOver(scr, pending, `No se pudo volver (${e?.message || 'sin conexión'}).`);
  }
}

/** Al salir de la pantalla Online sin ir a la batalla: se sale de colas, equipo e invitaciones (nadie se queda esperándome). */
export function stopDuoLobby(scr) {
  const D = scr.duo || {};
  try { D.wait?.stop(); } catch { /* nada */ }
  try { D.closeModal?.(); } catch { /* nada */ }
  try { D.inviteOut?.cancel?.()?.catch?.(() => {}); } catch { /* nada */ }
  D.inviteOut = null; D.inviteTo = null; D.modalFor = null;
  if (!scr.toBattle) { try { currentOnlineSession()?.cancelDuo?.()?.catch?.(() => {}); } catch { /* nada */ } }
}
