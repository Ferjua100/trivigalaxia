// Pantalla Cofres: 4 huecos de cofres con TIEMPO DE APERTURA (como en Clash Royale).
// 3.0: el reloj de cada cofre empieza solo al conseguirlo y todos cuentan a la vez → ¡Abrir! → chestOpen (y su hueco queda libre).
// El tiempo se adelanta con gemas o con el «Reto exprés» (5 multiplicaciones, −10 % por acierto, una vez por cofre).
// Exporta utilidades que usa también el Inicio: openChestModal, chestStatusEl, startChestTicker.
import { h, clear, imgWithFallback } from '../dom.js';
import { RARITY_LABEL, RARITY_COLOR, fmt } from '../../core/util.js';
import { MAX_CHESTS, chestOdds, formatChestTime, formatCountdown, gemCostForSeconds, EXPRESS_QUESTIONS, EXPRESS_CUT_PER_CORRECT } from '../../economy/chests.js';
import { sfx } from './customize.js';
import { currencyIcon } from './shop.js';
import { cosRarityLabel } from './cosmeticArt.js';

let rootEl = null;
let offs = [];
let stopTicker = null;

export function chestArt(def, className = '') {
  return imgWithFallback(def?.image, { emoji: '🎁', color: def?.color || '#a1887f', className: `chest-art ${className}`, alt: def?.name || 'Cofre' });
}

const pctDone = (e) => (e.totalSec > 0 ? Math.max(0, Math.min(100, (1 - e.remainingSec / e.totalSec) * 100)) : 100);

/** Etiqueta de estado de un cofre (hueco de la cofrera o del Inicio). Se actualiza sola con startChestTicker. */
export function chestStatusEl(entry, { compact = false } = {}) {
  const st = entry.status;
  if (st === 'ready') return h('div.chest-state.is-ready', { dataset: { chestState: 'ready' } }, compact ? '¡Abrir!' : '✨ ¡Abrir!');
  if (st === 'unlocking') {
    return h('div.chest-state.is-unlocking', { dataset: { chestState: 'unlocking' } },
      h('div.chest-state-bar', {}, h('div.chest-state-fill.js-chest-fill', { style: { width: `${pctDone(entry)}%` } })),
      h('span.chest-state-time', {}, compact ? null : '⏳ ', h('span.js-chest-cd', {}, formatCountdown(entry.remainingSec))));
  }
  // (Solo una partida antigua recién cargada, un instante antes de que chests.tick() ponga su reloj en marcha.)
  return h('div.chest-state.is-locked', { dataset: { chestState: 'locked' } }, h('span', {}, '⏳'), h('span', {}, formatChestTime(entry.remainingSec)));
}

/**
 * Reloj de la pantalla: cada segundo actualiza cuentas atrás y barras de los elementos con data-chest-uid.
 * Si algún cofre cambia de estado llama a onChange(). → función para pararlo (en unmount).
 */
export function startChestTicker(root, ctx, onChange) {
  const id = setInterval(() => {
    if (!root.isConnected) return;
    let changed = false;
    for (const el of root.querySelectorAll('[data-chest-uid]')) {
      const e = ctx.chests.get(el.dataset.chestUid);
      if (!e) { changed = true; continue; }
      const shown = el.querySelector('[data-chest-state]')?.dataset.chestState;
      if (shown && shown !== e.status) { changed = true; continue; }
      const cd = el.querySelector('.js-chest-cd'); if (cd) cd.textContent = formatCountdown(e.remainingSec);
      const fill = el.querySelector('.js-chest-fill'); if (fill) fill.style.width = `${pctDone(e)}%`;
    }
    if (changed) onChange?.();
  }, 1000);
  return () => clearInterval(id);
}

function infoBody(ctx, def) {
  const odds = chestOdds(def) || { gold: [0, 0], gems: [0, 0], cards: [0, 0], rarities: [], cosmeticPct: 0 };
  const rng = (a) => (a[0] === a[1] ? fmt(a[0]) : `${fmt(a[0])}–${fmt(a[1])}`);
  // Con un evento activo (p. ej. +25 % de oro) se enseña el oro que de verdad saldrá.
  let boost = null;
  try { const p = ctx.rewards?.preview?.({ gold: odds.gold, gems: odds.gems }); if (p?.boosted) boost = p; } catch { /* nada */ }
  if (boost) { odds.gold = boost.reward.gold; odds.gems = boost.reward.gems; }
  const evTag = boost ? h('span.ci-event', { title: `¡Bonus de ${boost.eventName || 'evento'}!` }, ' 🎉') : null;
  return [
    h('div.chest-info-hero', {}, h('div.chest-info-rays'), chestArt(def, 'chest-info-art')),
    h('p.chest-info-desc', {}, def?.description || 'Un cofre lleno de sorpresas.'),
    h('div.chest-info-rows', {},
      h('div.chest-info-row', {}, currencyIcon('gold'), h('span', {}, 'Oro'), h('b', {}, rng(odds.gold), evTag)),
      odds.gems[1] > 0 ? h('div.chest-info-row', {}, currencyIcon('gems'), h('span', {}, 'Gemas'), h('b', {}, rng(odds.gems))) : null,
      h('div.chest-info-row', {}, h('span.ci-emoji', {}, '🃏'), h('span', {}, 'Cartas'), h('b', {}, rng(odds.cards))),
      // Una sola línea de cosmético: si hay reparto por rarezas, va en su caja (abajo) con el mismo nombre.
      odds.cosmeticPct > 0 && !odds.cosmetics?.rarities?.length ? h('div.chest-info-row', {}, h('span.ci-emoji', {}, '🎨'), h('span', {}, 'Cosmético sorpresa'), h('b', {}, `${odds.cosmeticPct} %`)) : null),
    odds.rarities.length ? h('div.chest-info-card-odds', {},
      h('div.chest-info-sub', {}, '🃏 Rareza de las cartas'),
      h('div.chest-info-rarities', {}, odds.rarities.map((r) => h('div.chest-rarity', { style: { '--rc': RARITY_COLOR[r.rarity] || RARITY_COLOR.common } },
        h('span.chest-rarity-dot'), h('span.chest-rarity-name', {}, RARITY_LABEL[r.rarity] || r.rarity), h('b', {}, `${r.pct < 1 ? r.pct.toLocaleString('es-ES') : Math.round(r.pct)} %`))))) : null,
    odds.cosmetics?.rarities?.length && odds.cosmeticPct > 0 ? h('div.chest-info-cos', {},
      h('div.chest-info-cos-title', {}, `🎨 Cosmético sorpresa: ${odds.cosmeticPct} %${odds.cosmetics.expected > 1 ? ' (¡a veces 2!)' : ''}`),
      h('div.chest-info-cos-rows', {}, odds.cosmetics.rarities.map((r) => h('span.chest-info-cos-r', { style: { '--rc': RARITY_COLOR[r.rarity] || RARITY_COLOR.common } }, h('span.chest-rarity-dot'), `${cosRarityLabel(r.rarity) || r.rarity} ${String(r.pct).replace('.', ',')} %`))),
      h('small.chest-info-cos-note', {}, 'Es un premio de más: nunca quita cartas ni oro. Si ya lo tienes, se convierte en oro y fragmentos.')) : null,
    boost ? h('p.chest-info-note', {}, `🎉 ¡Incluye el bonus de ${boost.eventName || 'evento'}!`) : null,
    h('p.chest-info-note', {}, '🏟️ Las cartas salen de las arenas que ya has desbloqueado.'),
    odds.guaranteed ? h('div.chest-info-guarantee', {}, '⭐ ', `¡Al menos ${odds.guaranteed.count || 1} carta ${(RARITY_LABEL[odds.guaranteed.rarity] || '').toLowerCase()} seguro!`) : null,
    odds.mathLock ? h('div.chest-info-lock', {}, h('span', {}, '🔒'), h('span', {}, `Cerrado con un hechizo: acierta ${odds.mathLock.minCorrect} de ${odds.mathLock.questions} multiplicaciones para abrirlo. ¡Si las aciertas todas, +10 % de oro!`)) : null,
  ];
}

function goOpen(ctx, uid, returnTo) {
  ctx.router.go('chestOpen', { uid, returnTo: returnTo || ctx.router.current || 'chests' });
}

/** Aviso amable si no llegan las gemas, con acceso a la tienda. */
function notEnoughGems(ctx, cost) {
  const have = ctx.wallet?.get?.().gems || 0;
  sfx(ctx, 'error');
  ctx.ui.modal.open({ title: '¡Te faltan gemas!', className: 'chest-gems-modal',
    content: h('div.chest-gems-msg', {}, h('div.chest-gems-big', {}, currencyIcon('gems', 'big')),
      h('p', {}, `Para terminarlo ya necesitas ${cost} gemas y tienes ${have}. ¡Te faltan ${cost - have}!`),
      h('p.chest-info-note', {}, 'No pasa nada: el cofre se abre solo con el tiempo. Las gemas se ganan en misiones, logros, cofres y el regalo diario.')),
    actions: [{ label: 'Vale' }, { label: '🏪 Ir a la tienda', primary: true, onClick: () => ctx.router.go('shop', { focus: 'gems' }) }] });
}

/** Paga gemas (con confirmación) y abre el cofre. */
async function payAndOpen(ctx, uid, modalApi, returnTo) {
  const cost = ctx.chests.speedUpCost(uid);
  if (cost > 0 && !ctx.wallet?.canAfford?.({ gems: cost })) { modalApi?.close(); notEnoughGems(ctx, cost); return; }
  if (cost > 0) {
    // El mismo icono de gema que el contador de arriba (para que se vea qué se gasta).
    const ok = await ctx.ui.modal.confirm('¿Usar gemas?', h('p.chest-gems-ask', {}, '¿Gastar ', h('b', {}, String(cost), ' ', currencyIcon('gems')), ' para abrir el cofre ya?'),
      { okLabel: h('span.chest-gems-ok', {}, currencyIcon('gems'), ` Sí, ${cost}`), cancelLabel: 'No, espero' });
    if (!ok) return;
  }
  const r = ctx.chests.speedUp(uid);
  if (!r.ok) { modalApi?.close(); if (r.reason === 'gems') notEnoughGems(ctx, r.cost); return; }
  sfx(ctx, 'coin');
  modalApi?.close();
  goOpen(ctx, uid, returnTo);
}

/**
 * Reto exprés: 5 multiplicaciones; cada acierto quita el 10 % del tiempo total. Una vez por cofre.
 * Cada respuesta se guarda al momento (y su acierto ya adelanta el reloj): si se cierra con ✕ o se recarga la página,
 * lo ganado no se pierde y el reto se puede seguir donde se dejó (las respondidas, fallos incluidos, ya cuentan).
 */
async function expressChallenge(ctx, uid, modalApi) {
  if (!ctx.chests.canExpress(uid)) return;
  modalApi?.close();
  const p0 = ctx.chests.expressProgress(uid);
  const left = Math.max(1, p0.left);
  let answered = 0;
  const controller = {};
  // Se guarda en cuanto se responde (no al pasar a la siguiente): así ni ✕ ni recargar la página pierden nada.
  const record = (r) => {
    if (!r) return;
    answered++;
    ctx.chests.recordExpressAnswer(uid, !!r.correct);
    // Si el cofre ya está listo, no hace falta seguir preguntando (se deja ver el ✓ un momento).
    if (ctx.chests.status(uid) === 'ready') setTimeout(() => { try { controller.cancel?.(); } catch { /* nada */ } }, 900);
  };
  const resumed = p0.answered > 0;
  try {
    await ctx.ui.mathPrompt.ask({ context: 'chest', questions: left, minCorrect: 1, playAll: true, showSummary: false, controller,
      title: resumed ? `Reto exprés (sigues: ${p0.answered + 1}.ª de ${EXPRESS_QUESTIONS})` : 'Reto exprés',
      subtitle: `Cada acierto: −${Math.round(EXPRESS_CUT_PER_CORRECT * 100)} % de tiempo`, icon: '🧠', allowCancel: true,
      onAnswer: (r) => record(r) });
  } catch (e) { console.warn('[chests] reto exprés', e); }
  if (!ctx.chests.get(uid)) return;
  if (!answered) {
    // Cerrado sin contestar: el reto sigue disponible. Se vuelve a la ventana del cofre para verlo.
    // (En otro turno: si se cerró con Escape, esa misma tecla aún va de camino y cerraría la ventana nueva.)
    setTimeout(() => { if (ctx.chests.get(uid)) openChestModal(ctx, uid); }, 120);
    return;
  }
  const prog = ctx.chests.expressProgress(uid);
  const correct = prog.correct;
  // Tiempo adelantado por todo el reto (también lo de antes de una pausa): lo mismo que recorta cada acierto.
  const saved = correct * Math.round((ctx.chests.get(uid)?.totalSec || 0) * EXPRESS_CUT_PER_CORRECT);
  const ready = ctx.chests.status(uid) === 'ready';
  const paused = prog.left > 0 && !ready;
  if (saved > 0) sfx(ctx, 'unlock'); else sfx(ctx, 'tap');
  const title = paused ? '⏸️ Reto exprés a medias' : correct ? '¡Reto exprés superado!' : '¡Buen intento!';
  ctx.ui.modal.open({ title, className: 'chest-express-modal',
    content: h('div.chest-express-res', {},
      h('div.chest-express-score', {}, Array.from({ length: EXPRESS_QUESTIONS }, (_, i) => h(`span${i < correct ? '.is-ok' : ''}`, {}, '★'))),
      h('p', {}, paused ? `Llevas ${prog.answered} de ${EXPRESS_QUESTIONS} respondidas y ${correct} ${correct === 1 ? 'acierto' : 'aciertos'}.` : `Has acertado ${correct} de ${EXPRESS_QUESTIONS}.`),
      saved ? h('p.chest-express-cut', {}, `⏩ ¡El cofre se abre ${formatChestTime(saved)} antes!`)
        : paused ? null : h('p', {}, 'Esta vez no se ha adelantado el tiempo, ¡pero has practicado las tablas! 💪'),
      paused ? h('p', {}, `Te ${prog.left === 1 ? 'queda 1 pregunta' : `quedan ${prog.left} preguntas`}: toca el cofre y pulsa «🧠 Seguir el reto» cuando quieras.`) : null,
      ready ? h('p.chest-express-cut', {}, '✨ ¡Y ya está listo!') : null),
    actions: ready ? [{ label: 'Luego' }, { label: '🎁 ¡Abrir!', primary: true, onClick: () => goOpen(ctx, uid) }]
      : paused ? [{ label: 'Luego' }, { label: '🧠 Seguir el reto', primary: true, onClick: () => { setTimeout(() => expressChallenge(ctx, uid), 120); } }]
        : [{ label: '¡Genial!', primary: true }] });
}

/** Botón «… por N 💎» (el número se actualiza solo en el modal). */
function gemBtn(ctx, label, cost, gems, onclick) {
  return h(`button.btn.btn-gems.btn-big.js-chest-gems${gems < cost ? '.is-short' : ''}`, { onclick, 'aria-label': `${label} por ${cost} gemas` },
    h('span.cb-label', {}, label), h('span.cb-sub', {}, 'por ', h('b.js-chest-cost', {}, String(cost)), currencyIcon('gems')));
}

/** Modal de un cofre: qué trae + qué se puede hacer según su estado. Se actualiza en vivo cada segundo. */
export function openChestModal(ctx, uid, { returnTo } = {}) {
  // Partida antigua recién cargada: tick() pone en marcha el reloj de sus cofres 'locked' antes de enseñar nada.
  if (ctx.chests.get(uid)?.status === 'locked') { try { ctx.chests.tick?.(); } catch { /* nada */ } }
  const entry = ctx.chests.get(uid);
  if (!entry) return null;
  const def = entry.def || { name: 'Cofre', color: '#a1887f', rarity: 'common' };
  const stateBox = h('div.chest-modal-state');
  const [hero, desc, ...details] = infoBody(ctx, def);
  const body = h('div.chest-info', { style: { '--cc': def.color || '#a1887f' } }, hero, desc, stateBox, ...details);
  let api = null; let timer = null; let shown = null;

  function renderState() {
    const e = ctx.chests.get(uid);
    if (!e) { api?.close(); return; }
    shown = e.status;
    clear(stateBox);
    const gems = ctx.wallet?.get?.().gems || 0;
    if (e.status === 'ready') {
      stateBox.appendChild(h('div.chest-modal-box.is-ready', {},
        h('div.chest-modal-ready', {}, '✨ ¡Este cofre está listo!'),
        h('button.btn.btn-primary.btn-big.js-chest-open', { onclick: () => { sfx(ctx, 'click'); api?.close(); goOpen(ctx, uid, returnTo); } }, def.mathLock ? '🔒 ¡Al reto y abrir!' : '🎁 ¡Abrir!')));
      return;
    }
    if (e.status === 'unlocking' || e.status === 'locked') {
      const cost = gemCostForSeconds(e.remainingSec);
      stateBox.appendChild(h('div.chest-modal-box.is-unlocking', {},
        h('div.chest-modal-timer', {}, h('span', {}, '⏳ Se está abriendo…'), h('b.js-chest-cd', {}, formatCountdown(e.remainingSec))),
        h('div.chest-state-bar.is-big', {}, h('div.chest-state-fill.js-chest-fill', { style: { width: `${pctDone(e)}%` } })),
        h('p.chest-modal-started', {}, `⏰ Su reloj empezó solo al ganarlo: estará listo en ${formatChestTime(e.remainingSec)}, aunque cierres el juego.`),
        h('div.chest-modal-btns', {},
          gemBtn(ctx, 'Terminar ya', cost, gems, () => payAndOpen(ctx, uid, api, returnTo)),
          ctx.chests.canExpress(uid) ? h('button.btn.btn-purple.btn-big.js-chest-quiz', { onclick: () => { sfx(ctx, 'click'); expressChallenge(ctx, uid, api); } },
            ctx.chests.expressProgress(uid).answered ? '🧠 Seguir el reto' : '🧠 Reto exprés') : null),
        ctx.chests.canExpress(uid)
          ? h('p.chest-info-note', {}, ctx.chests.expressProgress(uid).answered
            ? `🧠 Reto exprés a medias: te ${ctx.chests.expressProgress(uid).left === 1 ? 'queda 1 pregunta' : `quedan ${ctx.chests.expressProgress(uid).left} preguntas`}. ¡Cada acierto quita el ${Math.round(EXPRESS_CUT_PER_CORRECT * 100)} % del tiempo!`
            : `🧠 Reto exprés: ${EXPRESS_QUESTIONS} multiplicaciones. ¡Cada acierto quita el ${Math.round(EXPRESS_CUT_PER_CORRECT * 100)} % del tiempo! (Solo una vez por cofre)`)
          : h('p.chest-info-note', {}, '🧠 Ya hiciste el Reto exprés en este cofre.')));
      return;
    }
  }

  renderState();
  api = ctx.ui.modal.open({ title: chestDisplayName(entry, def), content: body, className: 'chest-modal', actions: [{ label: 'Cerrar' }], onClose: () => clearInterval(timer) });
  timer = setInterval(() => {
    if (!body.isConnected) { clearInterval(timer); return; }
    const e = ctx.chests.get(uid);
    if (!e) { api.close(); return; }
    if (e.status !== shown) { renderState(); return; }
    if (e.status !== 'unlocking') return;
    const st = stateBox.querySelector('.chest-modal-started'); if (st) st.textContent = `⏰ Su reloj empezó solo al ganarlo: estará listo en ${formatChestTime(e.remainingSec)}, aunque cierres el juego.`;
    const cd = stateBox.querySelector('.js-chest-cd'); if (cd) cd.textContent = formatCountdown(e.remainingSec);
    const fill = stateBox.querySelector('.js-chest-fill'); if (fill) fill.style.width = `${pctDone(e)}%`;
    const cost = gemCostForSeconds(e.remainingSec);
    const c = stateBox.querySelector('.js-chest-cost'); if (c) c.textContent = String(cost);
  }, 1000);
  return api;
}

/** ¿Es el cofre que se acaba de ganar en la batalla de prueba (lección de cofres del tutorial)? */
export function isLessonChest(ctx, uid) {
  try {
    const t = ctx.tutorial?.get?.();
    if (!t || t.done || (t.step !== 'unlocked' && t.step !== 'chest') || t.chestOpened) return false;
    return ctx.tutorial.lessonChest()?.uid === uid;
  } catch { return false; }
}

/** ¿Es el regalo del Festival (partida migrada)? Lleva su propio nombre y un lazo para distinguirlo de un cofre mágico normal. */
export function isFestivalGift(entry) { return !!entry && (entry.gift === 'festival_reinos' || entry.source === 'gift:festival_reinos'); }
/** Nombre que ve el niño: «Cofre del Festival» para el regalo, si no el del tipo de cofre. */
export function chestDisplayName(entry, def = entry?.def) { return isFestivalGift(entry) ? 'Cofre del Festival' : (def?.name || 'Cofre'); }

function slotEl(ctx, entry, i) {
  if (!entry) return h('div.chest-slot.is-empty', { 'aria-label': 'Hueco vacío' }, h('span.chest-slot-plus', {}, '+'), h('span.chest-slot-empty', {}, 'Vacío'));
  const def = entry.def || { name: 'Cofre', color: '#a1887f', rarity: 'common' };
  const tap = () => {
    sfx(ctx, 'tap');
    if (entry.status === 'ready' && ctx.chests.status(entry.uid) === 'ready') goOpen(ctx, entry.uid, 'chests');
    else openChestModal(ctx, entry.uid);
  };
  const stateLabel = { ready: '¡listo para abrir!', unlocking: `abriéndose, faltan ${formatChestTime(entry.remainingSec)}`, locked: 'abriéndose' }[entry.status] || '';
  const lesson = isLessonChest(ctx, entry.uid);
  return h(`div.chest-slot.r-${def.rarity || 'common'}.is-${entry.status}${lesson ? '.is-lesson' : ''}`, {
    role: 'button', tabindex: '0', dataset: { chestUid: entry.uid },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } },
    style: { '--cc': def.color || '#a1887f', '--rc': RARITY_COLOR[def.rarity] || RARITY_COLOR.common, animationDelay: `${i * 60}ms` },
    'aria-label': `${chestDisplayName(entry, def)}, ${stateLabel}${def.mathLock ? ', con reto matemático' : ''}`,
    onclick: tap,
  },
  h('div.chest-slot-glow'),
  lesson ? h('div.chest-lesson-tag', {}, '🎓 ¡Lo has ganado!') : isFestivalGift(entry) ? h('div.chest-lesson-tag.chest-gift-tag', {}, '🎉 ¡Regalo del Festival!') : null,
  h('div.chest-slot-art', {}, chestArt(def)),
  def.mathLock ? h('div.chest-slot-spell', { title: 'Con reto de multiplicar' }, '🔮') : null,
  h('div.chest-slot-name', {}, chestDisplayName(entry, def)),
  chestStatusEl(entry),
  h('button.chest-slot-info', { 'aria-label': 'Información', onclick: (e) => { e.stopPropagation(); sfx(ctx, 'click'); openChestModal(ctx, entry.uid); } }, 'i'));
}

/** Regalos que esperan hueco (buzón pendingChests, p. ej. el Cofre del Festival de la actualización): se avisa de que llegan. */
function pendingBanner(ctx, full) {
  let list = [];
  try { list = ctx.chests.pending?.() || []; } catch { list = []; }
  if (!list.length) return null;
  const names = list.map((p) => (p.source === 'gift:festival_reinos' ? 'Cofre del Festival' : ctx.content.rewards?.chestsById?.[p.chestId]?.name || 'un cofre regalo'));
  const label = names.length === 1 ? `el ${names[0]}`.replace('el un ', 'un ') : `${names.length} cofres de regalo`;
  return h('div.chests-banner.is-gift', { dataset: { pending: String(list.length) } },
    h('span.chests-banner-icon', {}, '🎁'),
    h('span.chests-banner-text', {}, full
      ? `¡Te ${names.length === 1 ? 'espera' : 'esperan'} ${label}! Abre un cofre para hacer${names.length === 1 ? 'le' : 'les'} sitio y ${names.length === 1 ? 'llegará solo, listo' : 'llegarán solos, listos'} para abrir.`
      : `¡${names.length === 1 ? 'Llega' : 'Llegan'} ${label}!`));
}

function render(ctx) {
  const root = rootEl; if (!root) return;
  clear(root);
  const list = ctx.chests.list();
  // 4 huecos (una partida antigua con más cofres los ve todos: no se pierde ninguno).
  const slots = Array.from({ length: Math.max(MAX_CHESTS, list.length) }, (_, i) => list[i] || null);
  const full = list.length >= MAX_CHESTS;
  const timersOff = ctx.chests.timersOff?.();
  root.appendChild(h('div.eco-page.chests-page', {},
    h('div.eco-head', {},
      h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🎁'), 'Cofres'),
      h(`div.eco-head-chip${full ? '.is-full' : ''}`, {}, `${list.length}/${MAX_CHESTS}`)),
    pendingBanner(ctx, full),
    // Con regalos esperando en el buzón, el aviso dice qué pasa con cada tipo (sin contradecir al de arriba).
    full ? h('div.chests-warn', {}, ctx.chests.pending?.()?.length
      ? `⚠️ ¡Tus ${MAX_CHESTS} huecos están llenos! Los regalos esperan arriba, pero los cofres de batalla que ganes ahora se convertirán en oro. ¡Abre alguno!`
      : list.length > MAX_CHESTS
        ? `⚠️ Tienes ${list.length} cofres guardados y ahora caben ${MAX_CHESTS}: no se pierde ninguno, pero hasta que te queden menos de ${MAX_CHESTS} los cofres nuevos se convertirán en oro. ¡Abre alguno!`
        : `⚠️ ¡Tus ${MAX_CHESTS} huecos están llenos! Los cofres nuevos que ganes se convertirán en oro. ¡Abre uno y en su hueco cabrá otro!`) : null,
    timersOff ? h('div.chests-banner.is-class', {}, list.some((c) => c.keepTimer && c.status !== 'ready')
      ? '🏫 Modo clase: tu profe ha quitado las esperas. Solo el cofre de la lección tiene reloj… ¡y el Profe Búho lo adelantará!'
      : '🏫 Modo clase: tu profe ha quitado las esperas. ¡Todos los cofres están listos!') : null,
    list.length === 0 ? h('div.chests-empty.panel', {},
      h('div.chests-empty-art', {}, '🗝️'),
      h('h2', {}, '¡No tienes cofres!'),
      h('p', {}, 'Gana batallas, supera retos y completa misiones para conseguir cofres llenos de cartas y oro.'),
      h('div.chests-empty-btns', {},
        h('button.btn.btn-primary.btn-big', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('play'); } }, '⚔️ ¡A jugar!'),
        h('button.btn.btn-blue.btn-big', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('shop', { focus: 'chests' }); } }, '🏪 Ir a la tienda'))) : null,
    h('div.chests-grid', {}, slots.map((e, i) => slotEl(ctx, e, i))),
    h('div.chests-tips.panel', {},
      h('h3', {}, '¿Cómo funcionan los cofres?'),
      h('ul', {},
        // Modo clase: sin esperas → nada de «tarda un rato», gemas ni Reto exprés (contradecían el aviso verde).
        timersOff ? h('li', {}, '🏫 Modo clase: tu profe ha quitado las esperas de los cofres') : h('li', {}, '⏳ El reloj de cada cofre empieza solo en cuanto lo ganas. ¡Todos cuentan a la vez!'),
        h('li', {}, `🎁 Caben ${MAX_CHESTS} cofres. Al abrir uno, su hueco queda libre para el siguiente que ganes.`),
        timersOff ? null : h('li', {}, currencyIcon('gems'), ' Si no quieres esperar, termina ya con gemas'),
        timersOff ? null : h('li', {}, '🧠 Reto exprés: cada multiplicación acertada quita un 10 % del tiempo'),
        h('li', {}, '🔒 Los cofres mágicos se abren con un reto de multiplicar'),
        h('li', {}, '⚔️ Consigue cofres ganando batallas, jefes, misiones y logros')),
      list.length ? h('button.btn.btn-blue.chest-shop-link', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('shop', { focus: 'chests' }); } }, '🏪 Más cofres en la tienda (¡llegan listos!)') : null)));
}

export default {
  id: 'chests', title: 'Cofres', showTopBar: true, showNav: true,
  mount(root, params, ctx) {
    rootEl = root;
    render(ctx);
    const rerender = () => { if (rootEl === root) render(ctx); };
    offs = ['chest:added', 'chest:opened', 'chest:ready', 'chest:timeCut', 'chest:speedUp', 'chest:timersChanged'].map((e) => ctx.bus.on(e, rerender));
    stopTicker = startChestTicker(root, ctx, rerender);
    if (params?.uid && ctx.chests.get(params.uid)) setTimeout(() => { if (rootEl === root) openChestModal(ctx, params.uid); }, 50);
  },
  unmount() { offs.forEach((f) => f?.()); offs = []; stopTicker?.(); stopTicker = null; rootEl = null; },
};
