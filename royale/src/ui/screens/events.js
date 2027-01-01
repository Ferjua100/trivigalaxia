// Pantalla Eventos (id `events`, design/events_2/ARCHITECTURE.md §6.2): el «hub» del evento activo.
//   Cabecera con el cartel del evento, la cuenta atrás y las fichas; pestañas Camino / Tienda / Misiones / Desafío online.
//   Un evento sencillo (sin fichas) solo tiene Misiones (y un acceso a sus ofertas de la tienda). Sin evento activo: el
//   próximo evento, su fecha y el calendario del curso (nunca una pantalla en blanco).
// params: { event?: id, tab?: 'road'|'shop'|'missions'|'challenge', chPreview?: vista de ejemplo del desafío (maquetación) }
// Reutiliza el aspecto del Camino de trofeos (tr-*), las fichas de la tienda (shop-tile), las filas de misiones y la
// revelación de cosméticos / carta exclusiva.
import { h, clear } from '../dom.js';
import { fmt, RARITY_COLOR } from '../../core/util.js';
import { timeLeftText } from '../../core/time.js';
import { rewardPills, summaryToReward, convertedPills, CONVERTED_NOTE, showRewardModal, blockIfChestsFull, burst, chestCountOf, freeChestSlots, missionRow, sortRows } from './missions.js';
import { cosmeticVisual, sfx, isReduced } from './cosmeticArt.js';
import { revealCosmetics, revealItemsFromSummary, cardRevealItemsFromSummary } from './cosmeticReveal.js';
import { openCosmeticDetail } from './customize.js';
import { renderCard, openCardDetail } from '../components/cardView.js';
import { offerVisual } from './shop.js';
import { dayMonthText, daysUntil, isTokenEvent } from '../../progression/events.js';
import { tokenIcon, tokenPill, tokenWord } from '../eventsView.js';
import { connectOnline } from '../onlineClient.js';
import { livesText } from '../../progression/eventChallenge.js';
import { gemIco } from '../gemIcon.js';

export const EVENT_TABS = [
  { id: 'road', label: 'Camino', icon: '🛤️' },
  { id: 'shop', label: 'Tienda', icon: '🛍️' },
  { id: 'missions', label: 'Misiones', icon: '📜' },
  { id: 'challenge', label: 'Desafío online', short: 'Desafío', icon: '🏆' },
];

const safe = (fn, fb) => { try { const v = fn(); return v ?? fb; } catch { return fb; } };
const nonCosmeticReward = (reward = {}) => { const { cosmetic, cosmetics, card, eventTokens, ...rest } = reward || {}; void cosmetic; void cosmetics; void card; void eventTokens; return rest; };
const hasAnyReward = (rw = {}) => Object.entries(rw).some(([k, v]) => k !== 'converted' && (Array.isArray(v) ? v.length : v));
const cosmeticIdsOf = (reward = {}) => [...(reward?.cosmetic ? [reward.cosmetic] : []), ...(reward?.cosmetics || [])];
const cardOf = (ctx, reward = {}) => (reward?.card ? ctx.content.cardsById?.[reward.card] || null : null);
const memory = { event: null, tab: {} };
let st = null;

// ---------------------------------------------------------------- lógica pura (probada en tests/unit)

/** Pestañas que tiene un evento: con fichas → las cuatro (el Desafío solo si lo define); sencillo → Misiones (+ Tienda si tiene ofertas). */
export function eventTabsFor(ev) {
  if (!ev) return [];
  if (isTokenEvent(ev)) return EVENT_TABS.filter((t) => t.id !== 'challenge' || !!ev.challenge).map((t) => t.id);
  return ['missions', ...((ev.shopOffers || []).length ? ['shop'] : [])];
}

/** Texto de las fechas de una edición: «del 19 de octubre al 2 de noviembre». */
export function editionRangeText(ed) {
  if (!ed?.start || !ed?.end) return '';
  return `del ${dayMonthText(ed.start)} al ${dayMonthText(ed.end)}`;
}

/** «Empieza hoy» / «Empieza mañana» / «Empieza en N días» (now inyectable). */
export function startsInText(startIso, now = new Date()) {
  const d = daysUntil(startIso, now);
  return d <= 0 ? '¡Empieza hoy!' : d === 1 ? 'Empieza mañana' : `Empieza en ${d} días`;
}

/**
 * Calendario del curso para la pantalla (puro): rows = ctx.events.teacher.list(). Solo los eventos encendidos que están
 * activos o tienen una edición por venir; primero los activos y luego por fecha de inicio.
 * → [{ id, name, emoji, active, range, when, start }]
 */
export function calendarRows(rows = [], now = new Date()) {
  const out = [];
  for (const r of rows || []) {
    if (!r?.ev || r.enabled === false) continue;
    const ed = r.active ? (r.current || null) : r.next;
    if (!r.active && !ed) continue;
    out.push({ id: r.ev.id, name: r.ev.name, emoji: r.ev.emoji || '🎉', active: !!r.active,
      range: r.forced && !r.current ? 'Evento de prueba de tu profe' : editionRangeText(ed),
      when: r.active ? '¡Ahora!' : startsInText(ed.start, now), start: Date.parse(ed?.start) || 0 });
  }
  return out.sort((a, b) => (b.active - a.active) || (a.start - b.start));
}

/** Líneas de «¿Cómo se ganan fichas?» con los números del evento y lo de hoy. rules = ctx.events.rules(id); t = ctx.events.tokens(id). */
export function earnLines(rules = {}, t = {}, tok = {}) {
  const plural = tok?.plural || 'fichas';
  const caps = t.caps || rules.dailyCap || {};
  const today = t.today || {};
  return [
    { icon: '⚔️', text: `Gana una batalla (contra la IA u online): +${rules.win ?? 10} ${plural}` },
    { icon: '👑', text: `Cada corona de una victoria: +${rules.crown ?? 1}` },
    { icon: '🌐', text: `Victoria online contra un compañero: +${rules.onlineWinBonus ?? 5} más` },
    { icon: '✖️', text: `Cada multiplicación acertada: +${rules.mathCorrect ?? 1}` },
    { icon: '📜', text: 'Misiones del evento y Desafío online: ¡muchas de golpe!' },
    { icon: '📅', text: `Hoy: ${today.battle || 0}/${caps.battle ?? 120} por batallas · ${today.math || 0}/${caps.math ?? 30} por multiplicar` },
  ];
}

// ---------------------------------------------------------------- piezas

const E = (ctx) => ctx.events;
const tokOf = (ctx, id) => safe(() => E(ctx).tokenDef(id), null) || { name: 'ficha', plural: 'fichas', emoji: '🎉', icon: null };
const rerender = (ctx, opts) => { if (st?.root?.isConnected) render(ctx, opts); };

function tokenChip(ctx, ev, n, cls = '') {
  const tok = tokOf(ctx, ev.id);
  return h(`span.evh-tokens${cls}`, { title: `Tus ${tok.plural}`, dataset: { balance: String(n) }, 'aria-label': `${n} ${tokenWord(tok, n)}` }, tokenIcon(tok), h('b', {}, fmt(n)));
}

/** Aviso del evento que terminó (fichas → oro y premios del Camino recogidos solos). → Promise al cerrar todos. */
export function showEventNotices(ctx, notices = []) {
  const list = (notices || []).filter((n) => n?.type === 'ended');
  return list.reduce((p, n) => p.then(() => new Promise((resolve) => {
    const tokens = Math.max(0, Number(n.tokens) || 0); const gold = Math.max(0, Number(n.gold) || 0);
    const prizes = n.prizes || {};
    const pr = { gold: Math.max(0, (Number(prizes.gold) || 0)), gems: Number(prizes.gems) || 0, chests: prizes.chests || [], cosmetics: prizes.cosmetics || [],
      cards: (prizes.cards || []).map((id) => ({ id, newCard: true })) };
    const hasPrizes = hasAnyReward(pr);
    const next = safe(() => E(ctx).next(), null);
    const body = h('div.pg-reward-modal.evh-ended', { dataset: { event: n.eventId || '' } },
      h('div.pg-reward-hero', {}, h('div.pg-reward-rays'), h('div.pg-reward-icon', {}, n.emoji || '🎉')),
      h('p.pg-reward-text', {}, `¡${n.name || 'El evento'} ha terminado!`),
      tokens > 0 ? h('p.evh-ended-conv', { dataset: { tokens: String(tokens), gold: String(gold) } },
        `Te sobraban ${fmt(tokens)} ${tokens === 1 ? 'ficha' : (n.tokenPlural || 'fichas')} ${n.tokenEmoji || ''}: se han cambiado por `, h('b', {}, `💰 ${fmt(gold)} de oro`), '.') : null,
      hasPrizes ? h('p.evh-ended-auto', {}, 'Y hemos recogido por ti los premios del Camino que te faltaban por reclamar:') : null,
      hasPrizes ? rewardPills(ctx, pr) : null,
      h('p.dim', {}, next?.ev && next.ev.id === n.eventId ? `¡Volverá el ${dayMonthText(next.start)} con los mismos premios!` : next?.ev ? `Próximo evento: ${next.ev.emoji || '🎉'} ${next.ev.name}, el ${dayMonthText(next.start)}. ¡Y este volverá el año que viene!` : '¡Volverá el año que viene con los mismos premios!'));
    sfx(ctx, 'coin');
    let closed = false;
    const done = () => { if (closed) return; closed = true; resolve(); };
    try {
      ctx.ui.modal.open({ title: 'Fin del evento', content: body, className: 'pg-reward-dialog.evh-ended-dialog', onClose: done, actions: [{ label: '¡Genial!', primary: true, onClick: done }] });
    } catch { done(); }
    // Por si la ventana se cierra sin avisar (otra pantalla la quita): no se bloquea la cola de celebraciones.
    const iv = setInterval(() => { if (closed || !(ctx.ui.modal?.count > 0)) { clearInterval(iv); done(); } }, 500);
  })), Promise.resolve());
}

// ---------------------------------------------------------------- Camino

async function showClaimed(ctx, ev, sum, title, text) {
  const cardItems = cardRevealItemsFromSummary(sum, ctx.content);
  const items = [...cardItems, ...revealItemsFromSummary(sum, ctx.content)];
  const revealed = new Set(cardItems.map((c) => c.id));
  const shown = { ...sum, trophies: 0, cards: (sum.cards || []).filter((c) => !revealed.has(c.id)) };
  if (!items.length) { showRewardModal(ctx, { title, icon: ev.emoji || '🎁', text, summary: shown }); return; }
  const { converted = [], cosmetics, ...rest } = summaryToReward(shown);
  void cosmetics;
  let extras = null;
  if (hasAnyReward(rest) || converted.length) {
    const pills = rewardPills(ctx, rest);
    for (const p of convertedPills(ctx, converted)) pills.appendChild(p);
    extras = h('div.cr-extras', {}, h('div.cr-extras-title', {}, 'Y además:'), pills,
      sum.chests?.length ? h('p.pg-reward-note', {}, '🎁 Los cofres te esperan en la sección de Cofres.') : null,
      converted.length ? h('p.pg-reward-note.is-warn', {}, CONVERTED_NOTE) : null);
  }
  await revealCosmetics(ctx, items, { title, source: 'eventRoad', extras });
}

async function onClaimStep(ctx, ev, s, el) {
  if (!s?.claimable) return;
  if (blockIfChestsFull(ctx, s.reward)) return;
  sfx(ctx, 'click');
  if (el && !isReduced(ctx)) burst(el, { count: 20, symbols: ['★', '✦', ev.token?.emoji || '🎉', '✨'] });
  const sum = safe(() => E(ctx).claimStep(ev.id, s.id), null);
  if (!sum) { sfx(ctx, 'error'); rerender(ctx, { keepScroll: true }); return; }
  await showClaimed(ctx, ev, sum, `¡Premio del Camino: ${ev.name}!`, `Paso de ${fmt(s.tokens)} ${tokOf(ctx, ev.id).plural}`);
  rerender(ctx, { keepScroll: true });
}

async function onClaimAll(ctx, ev, steps) {
  const ready = steps.filter((s) => s.claimable);
  if (!ready.length) return;
  sfx(ctx, 'click');
  let free = freeChestSlots(ctx);
  const total = { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], convertedChests: [], pendingChests: [] };
  let n = 0; let left = 0;
  for (const s of ready) {
    const c = chestCountOf(s.reward);
    if (c && c > free) { left++; continue; }
    const sum = safe(() => E(ctx).claimStep(ev.id, s.id), null);
    if (!sum) continue;
    free -= c; n++;
    total.gold += Number(sum.gold) || 0; total.gems += Number(sum.gems) || 0; total.xp += Number(sum.xp) || 0;
    for (const k of ['cards', 'chests', 'cosmetics', 'cosmeticItems', 'cosmeticDuplicates', 'convertedChests', 'pendingChests']) if (Array.isArray(sum[k])) total[k].push(...sum[k]);
  }
  if (left) ctx.ui?.toast?.show?.(`${left === 1 ? 'Un premio con cofre te espera' : `${left} premios con cofre te esperan`}: abre algún cofre y vuelve a reclamar${left === 1 ? 'lo' : 'los'}.`, { icon: '🎁', type: 'warn', duration: 4200 });
  if (!n) { if (!left) sfx(ctx, 'error'); rerender(ctx, { keepScroll: true }); return; }
  await showClaimed(ctx, ev, total, `¡${n} premio${n === 1 ? '' : 's'} del Camino: ${ev.name}!`, `Has reclamado ${n} premio${n === 1 ? '' : 's'}.`);
  rerender(ctx, { keepScroll: true });
}

function cardTile(ctx, def) {
  const owned = safe(() => ctx.cards.isOwned(def.id), false);
  return h('div.tr-cos.or-card-row', {},
    h(`button.tr-cos-item.or-card-item.r-${def.rarity}`, { 'aria-label': `Carta ${def.name}${owned ? ', conseguida' : ''}`, dataset: { card: def.id },
      onclick: () => { sfx(ctx, 'tap'); openCardDetail(ctx, def.id, { onChange: () => rerender(ctx, { keepScroll: true }) }); } },
    h('div.tr-cos-vis.or-card-vis', {}, renderCard(def, { size: 's', owned, locked: !owned, reveal: !owned, tilt: false, showLevel: owned, level: safe(() => ctx.cards.level(def.id), 1) })),
    h('div.tr-cos-name', {}, `🃏 ${def.name}`),
    h('span.tr-cos-ribbon', {}, 'CARTA EXCLUSIVA'),
    owned ? h('span.tr-cos-owned', {}, '✔') : null));
}

function stepEl(ctx, ev, s, earned, tok) {
  const state = s.claimable ? 'is-claimable' : s.claimed ? 'is-claimed' : 'is-locked';
  const cosIds = cosmeticIdsOf(s.reward);
  const rest = nonCosmeticReward(s.reward);
  const card = cardOf(ctx, s.reward);
  const exclusive = cosIds.length > 0 || !!card;
  const el = h(`div.tr-ms.evh-step.${state}`, { dataset: { tokens: s.tokens, step: s.id || '' }, class: exclusive ? 'is-exclusive' : '' },
    h('div.tr-dot', {}, s.claimed ? '✔' : s.claimable ? '🎁' : '🔒'),
    h('div.tr-card', {},
      h('div.tr-card-head', {},
        h('span.tr-trophies.evh-step-tokens', {}, tokenIcon(tok), ` ${fmt(s.tokens)}`),
        card ? h('span.tr-excl', {}, '⭐ CARTA EXCLUSIVA') : exclusive ? h('span.tr-excl', {}, '⭐ EXCLUSIVO') : null),
      hasAnyReward(rest) ? rewardPills(ctx, rest, { small: true }) : null,
      card ? cardTile(ctx, card) : null,
      cosIds.length ? h('div.tr-cos', {}, cosIds.map((id) => {
        const d = ctx.content.cosmeticsById?.[id];
        if (!d) return null;
        const owned = safe(() => ctx.cosmetics.isOwned(id), false);
        return h(`button.tr-cos-item.t-${d.type}.r-${d.rarity}`, { 'aria-label': `${d.name}${owned ? ', conseguido' : ''}`,
          onclick: () => { sfx(ctx, 'tap'); openCosmeticDetail(ctx, id, { onChange: () => rerender(ctx, { keepScroll: true }) }); } },
        h('div.tr-cos-vis', {}, cosmeticVisual(d, { size: 's', ctx })),
        h('div.tr-cos-name', {}, d.name),
        h('span.tr-cos-ribbon', {}, 'EXCLUSIVO'),
        owned ? h('span.tr-cos-owned', {}, '✔') : null);
      })) : null,
      h('div.tr-card-foot', {},
        s.claimable ? h('button.btn.btn-green.tr-claim.evh-claim', { onclick: (e) => { e.stopPropagation(); onClaimStep(ctx, ev, s, el); } }, '🎁 ¡Reclamar!')
          : s.claimed ? h('span.tr-state', {}, '✔ Reclamado')
            : h('span.tr-state.is-locked', {}, `🔒 Faltan ${fmt(Math.max(0, s.tokens - earned))} ${tokenWord(tok, Math.max(0, s.tokens - earned))}`))));
  return el;
}

function roadTab(ctx, ev) {
  const tok = tokOf(ctx, ev.id);
  const v = safe(() => E(ctx).roadState(ev.id), null) || { steps: [], earned: 0, max: 0, pct: 0, next: null, claimableCount: 0 };
  const t = safe(() => E(ctx).tokens(ev.id), null) || { balance: 0, earned: 0, today: {}, caps: {} };
  const steps = v.steps || [];
  const earned = v.earned || 0;
  const next = v.next || null;
  const claimable = steps.filter((s) => s.claimable);
  const nextCard = next ? cardOf(ctx, next.reward) : null;
  const nextCos = next && !nextCard ? cosmeticIdsOf(next.reward).map((id) => ctx.content.cosmeticsById?.[id]).filter(Boolean)[0] : null;
  const evCard = safe(() => ctx.content.cardsById?.[E(ctx).cardOf(ev.id)], null);
  const hero = h('div.tr-hero.panel.evh-road-hero', {},
    h('p.or-summary.evh-earned', { dataset: { earned: String(earned) } }, 'Tienes ', h('b', {}, `${fmt(earned)} ${tokenWord(tok, earned)}`), ` ganad${/a$/.test(tok.name || '') ? 'as' : 'os'} en este evento`),
    h('div.tr-hero-next', {},
      next ? [h('div.tr-hero-label', {}, 'Siguiente premio: ', h('b.evh-next-at', {}, tokenIcon(tok), ` ${fmt(next.tokens)}`), nextCos || nextCard ? h('span.tr-excl.is-inline', {}, '⭐ EXCLUSIVO') : null),
        nextCard ? h('div.tr-hero-cos.or-hero-card', {}, renderCard(nextCard, { size: 's', owned: false, locked: true, reveal: true, tilt: false }), h('span', {}, `🃏 Carta: ${nextCard.name}`)) : null,
        nextCos ? h('div.tr-hero-cos', {}, cosmeticVisual(nextCos, { size: 's', ctx }), h('span', {}, nextCos.name)) : null,
        h('div.tr-bar', {}, h('div.tr-bar-fill', { style: { width: `${Math.round((v.pct || 0) * 100)}%` } }), h('span.tr-bar-text', {}, `${fmt(earned)} / ${fmt(next.tokens)}`))]
        : h('div.tr-hero-label', {}, steps.length ? `🌟 ¡Has completado el Camino del evento ${ev.name}!` : 'El Camino del evento aparecerá pronto.')),
    h('div.tr-hero-btns', {},
      claimable.length > 1 ? h('button.btn.btn-primary.or-claimall.evh-claimall', { onclick: () => onClaimAll(ctx, ev, steps) }, `🎁 Reclamar todo (${claimable.length})`)
        : claimable.length ? h('button.btn.btn-primary.tr-jump', { onclick: () => { sfx(ctx, 'click'); st?.root?.querySelector('.tr-ms.is-claimable')?.scrollIntoView({ behavior: isReduced(ctx) ? 'auto' : 'smooth', block: 'center' }); } }, '🎁 1 premio por reclamar') : null,
      h('button.btn.btn-green.evh-play', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('play'); } }, `⚔️ ¡A ganar ${tok.plural}!`)),
    h('p.tr-note', {}, `El Camino cuenta ${/a$/.test(tok.name || '') ? 'todas las' : 'todos los'} ${tok.plural} que ganas: gastar en la Tienda no te hace retroceder.`),
    evCard ? h('p.tr-note', {}, `🃏 La carta exclusiva ${evCard.name} solo se consigue aquí. Cuando sea tuya, también saldrá en tus cofres para mejorarla. ¡El evento vuelve cada año!`) : null);

  const track = h('div.tr-road');
  let here = false;
  for (const s of steps) {
    if (!here && !s.reached && earned < s.tokens) { track.appendChild(h('div.tr-here', {}, h('span.tr-here-pin', {}, '📍'), h('span', {}, `¡Estás aquí! ${fmt(earned)} ${tokenWord(tok, earned)}`))); here = true; }
    track.appendChild(stepEl(ctx, ev, s, earned, tok));
  }
  if (steps.length && !here) track.appendChild(h('div.tr-here.is-end', {}, h('span.tr-here-pin', {}, '👑'), h('span', {}, '¡Camino completado!')));
  const road = steps.length ? h('div.tr-road-wrap', {}, h('div.tr-line'), h('div.tr-line-fill'), track) : null;
  const how = h('div.panel.evh-how', {},
    h('h2.evh-h2', {}, tokenIcon(tok), ` ¿Cómo se ganan ${tok.plural}?`),
    h('ul.evh-how-list', {}, earnLines(safe(() => E(ctx).rules(ev.id), {}), t, tok).map((l) => h('li', {}, h('span.evh-how-ic', { 'aria-hidden': 'true' }, l.icon), h('span', {}, l.text)))),
    h('p.dim', {}, `Cada día hay un máximo por batallas y por multiplicar. ¡Mañana puedes ganar más!`));
  return [hero, road, how];
}

// ---------------------------------------------------------------- Tienda

function tokenPrice(tok, n) { return h('span.evh-price', { dataset: { tokens: String(n) } }, tokenIcon(tok), h('b', {}, fmt(n))); }
const offerRarity = (ctx, o) => (o.kind === 'cosmetic' ? ctx.content.cosmeticsById?.[o.item?.cosmeticId]?.rarity : o.kind === 'chest' ? (ctx.content.rewards?.chestsById?.[o.item?.chestId]?.rarity || 'special')
  : o.kind === 'cardShards' ? (ctx.content.cardsById?.[o.item?.cardId]?.rarity || o.item?.rarity) : null) || 'common';

function buyOffer(ctx, ev, o, tileEl) {
  const tok = tokOf(ctx, ev.id);
  const r = safe(() => E(ctx).buy(ev.id, o.key), { ok: false, reason: 'unknown' });
  if (!r.ok) {
    sfx(ctx, 'error');
    const miss = r.missing || o.missing || 0;
    const msg = { tokens: `Te faltan ${miss} ${tokenWord(tok, miss)}.`, soldout: '¡Agotado!', owned: '¡Ya lo tienes!', locked: 'Primero consigue la carta en el Camino del evento.',
      chestsFull: '¡Tu cofrera está llena! Abre algún cofre primero.', ended: 'El evento ya ha terminado.', unknown: 'Esta oferta ya no está disponible.' }[r.reason] || 'No se pudo comprar.';
    ctx.ui.toast.show(msg, { icon: r.reason === 'chestsFull' ? '🎁' : tok.emoji || '⚠️', type: 'warn' });
    rerender(ctx, { keepScroll: true });
    return;
  }
  sfx(ctx, o.kind === 'chest' ? 'whoosh' : 'coin');
  if (tileEl && !isReduced(ctx)) burst(tileEl, { count: 14, symbols: ['✦', '★', tok.emoji || '✨'] });
  const sum = r.summary || {};
  const items = revealItemsFromSummary(sum, ctx.content);
  if (items.length) revealCosmetics(ctx, items, { title: '¡Nuevo cosmético!', source: 'eventShop' }).then(() => rerender(ctx, { keepScroll: true }));
  else showRewardModal(ctx, { title: '¡Comprado!', icon: tok.emoji || '🛍️', text: o.title || 'Oferta del evento', summary: sum });
  setTimeout(() => rerender(ctx, { keepScroll: true }), 350);
}

function onOffer(ctx, ev, o, tileEl) {
  const tok = tokOf(ctx, ev.id);
  sfx(ctx, 'click');
  if (o.owned) { ctx.ui.toast.show('¡Ya lo tienes! Está en tu colección.', { icon: '✔', type: 'info' }); return; }
  if (o.soldOut) { ctx.ui.toast.show(o.daily ? '¡Agotado! Mañana hay otra oferta del día.' : '¡Agotado! Ya te has llevado todos.', { icon: '⏳', type: 'info' }); return; }
  if (o.locked) { ctx.ui.toast.show('Primero consigue la carta en el Camino del evento.', { icon: '🔒', type: 'info' }); return; }
  if (!o.affordable) { sfx(ctx, 'error'); ctx.ui.toast.show(`Te faltan ${o.missing} ${tokenWord(tok, o.missing)}.`, { icon: tok.emoji || '🎉', type: 'warn' }); return; }
  const v = offerVisual(ctx, o);
  const body = h('div.shop-confirm.evh-confirm', { style: { '--rc': RARITY_COLOR[offerRarity(ctx, o)] || RARITY_COLOR.common } },
    h('div.shop-confirm-art', {}, h('div.shop-confirm-rays'), v.art, v.amount ? h('div.shop-tile-amount', {}, v.amount) : null),
    h('p.shop-confirm-desc', {}, o.kind === 'gold' ? `${fmt(o.item?.gold || 0)} monedas de oro.` : v.desc),
    h('div.shop-confirm-price', {}, h('span', {}, 'Precio:'), tokenPrice(tok, o.price?.tokens || 0)),
    h('p.dim', {}, `Tienes ${fmt(safe(() => E(ctx).tokens(ev.id).balance, 0))} ${tok.plural}.`));
  ctx.ui.modal.open({ title: v.title, content: body, className: 'shop-modal',
    actions: [{ label: 'Cancelar' }, { label: '¡Comprar!', primary: true, className: 'btn-green', onClick: () => buyOffer(ctx, ev, o, tileEl) }] });
}

function offerTile(ctx, ev, o) {
  const tok = tokOf(ctx, ev.id);
  const v = offerVisual(ctx, o);
  const rarity = offerRarity(ctx, o);
  const label = o.owned ? '¡Ya lo tienes!' : o.soldOut ? 'Agotado' : o.locked ? '🔒 Consigue la carta' : null;
  return h(`button.shop-tile.evh-offer.r-${rarity}.k-${o.kind}`, {
    class: [o.soldOut || o.owned ? 'is-soldout' : '', o.locked ? 'is-locked' : '', !o.affordable && !label ? 'is-poor' : '', o.daily ? 'is-daily' : ''].join(' '),
    style: { '--rc': RARITY_COLOR[rarity] || RARITY_COLOR.common }, dataset: { offer: o.key, offerId: o.id, left: String(o.left ?? '') },
    'aria-label': `${v.title}${label ? `, ${label}` : `, ${o.price?.tokens} ${tok.plural}`}`,
    onclick: (e) => onOffer(ctx, ev, o, e.currentTarget) },
  h('div.shop-tile-glow'),
  o.daily ? h('div.shop-slot-badge.evh-daily-badge', {}, '🌞 Oferta del día') : null,
  h('div.shop-tile-art', {}, v.art, v.amount ? h('div.shop-tile-amount', {}, v.amount) : null),
  h('div.shop-tile-title', {}, v.title),
  h('div.shop-tile-sub', {}, o.locked ? 'Primero consíguela en el Camino' : o.daily ? 'Cambia mañana' : v.sub),
  !label && (o.stock || 1) > 1 ? h('div.shop-tile-stock', {}, `Quedan ${o.left}`) : null,
  h('div.shop-tile-price', {}, label ? h('span.shop-soldout', {}, label) : tokenPrice(tok, o.price?.tokens || 0)));
}

function shopTab(ctx, ev) {
  const legacy = (ev.shopOffers || []).length > 0;
  const legacyBtn = legacy ? h('div.panel.evh-legacy', {},
    h('h2.evh-h2', {}, '💎 Ofertas por gemas y oro'),
    h('p.dim', {}, 'Las ofertas especiales del evento que se pagan con gemas u oro están en la Tienda.'),
    h('button.btn.btn-blue.evh-to-shop', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('shop', { focus: 'event' }); } }, '🏪 Ver en la Tienda')) : null;
  if (!isTokenEvent(ev)) return [legacyBtn || emptyPanel(ctx, '🛍️', 'Este evento no tiene tienda.', 'missions')];
  const tok = tokOf(ctx, ev.id);
  const offers = safe(() => E(ctx).shopOffers(ev.id), []) || [];
  const bal = safe(() => E(ctx).tokens(ev.id).balance, 0);
  const head = h('div.panel.evh-shop-head', {},
    h('div.evh-shop-bal', {}, 'Tienes ', tokenChip(ctx, ev, bal, '.is-big'), ` ${tokenWord(tok, bal)} para gastar`),
    h('p.dim', {}, `Las ofertas tienen un número limitado para todo el evento. La oferta del día cambia cada día.`));
  const daily = offers.filter((o) => o.daily); const fixed = offers.filter((o) => !o.daily);
  const grid = offers.length ? h('div.shop-grid.evh-shop-grid', {}, [...daily, ...fixed].map((o) => offerTile(ctx, ev, o)))
    : h('div.empty-state', {}, h('p', {}, 'La tienda del evento abrirá pronto.'));
  const foot = h('p.evh-foot', {}, `💰 ${/a$/.test(tok.name || '') ? 'Las' : 'Los'} ${tok.plural} que te sobren se cambian por oro al terminar el evento (1 ${tok.name} = ${tok.goldPerToken ?? 5} de oro). ¡No se pierde nada!`);
  return [head, grid, foot, legacyBtn];
}

// ---------------------------------------------------------------- Misiones

function emptyPanel(ctx, icon, text, toTab) {
  const t = EVENT_TABS.find((x) => x.id === toTab);
  return h('div.panel.evh-empty', {}, h('div.evh-empty-ic', { 'aria-hidden': 'true' }, icon), h('p', {}, text),
    t && st?.tabs?.includes(toTab) ? h('button.btn.btn-primary', { onclick: () => { sfx(ctx, 'click'); setTab(ctx, toTab); } }, `${t.icon} Ir a ${t.label}`)
      : h('button.btn.btn-primary', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('play'); } }, '⚔️ ¡A jugar!'));
}

function missionsTab(ctx, ev) {
  const rows = sortRows(safe(() => E(ctx).missions(ev.id), []) || []);
  if (!rows.length) return [emptyPanel(ctx, '📜', 'Este evento no tiene misiones ahora mismo.', isTokenEvent(ev) ? 'road' : 'shop')];
  const done = rows.filter((r) => r.claimed).length;
  const claim = (r, el) => {
    if (blockIfChestsFull(ctx, r.def.reward)) return;
    const sum = safe(() => ctx.missions.claim(r.def.id), null);
    if (!sum) { sfx(ctx, 'error'); return; }
    el.classList.add('is-claiming');
    burst(el, { count: 22 });
    const tokens = isTokenEvent(ev) ? Math.max(0, Number(r.def.reward?.eventTokens) || 0) : 0;
    const tok = tokOf(ctx, ev.id);
    showRewardModal(ctx, { title: '¡Misión cumplida!', icon: r.def.icon || '📜', text: tokens ? `${r.def.title} · +${tokens} ${tokenWord(tok, tokens)} ${tok.emoji || ''}` : r.def.title, summary: sum });
    setTimeout(() => rerender(ctx, { keepScroll: true }), 650);
  };
  return [h('div.pg-mission-info', {}, h('span', {}, `${ev.emoji || '🎉'} ${ev.name}: `), h('b', {}, `${done} / ${rows.length} misiones completadas`)),
    h('div.pg-mission-list.evh-missions', {}, rows.map((r, i) => missionRow(ctx, r, i, { onClaim: claim })))];
}

// ---------------------------------------------------------------- Desafío online

function milestoneRow(ctx, ev, m, v) {
  const tokens = Math.max(0, Number(m.reward?.eventTokens) || 0);
  const pills = rewardPills(ctx, nonCosmeticReward(m.reward), { small: true });
  if (tokens && isTokenEvent(ev)) pills.appendChild(tokenPill(ctx, ev.id, tokens, { small: true }));
  const stateCls = m.paid ? '.is-paid' : v.status === 'active' && v.wins + 1 === m.wins ? '.is-next' : '';
  return h(`div.evc-ms${stateCls}${m.exclusive ? '.is-exclusive' : ''}`, { dataset: { wins: String(m.wins), paid: String(!!m.paid) } },
    h('span.evc-ms-wins', {}, m.paid ? '✔' : String(m.wins), h('small', {}, m.wins === 1 ? 'victoria' : 'victorias')),
    h('div.evc-ms-body', {}, m.exclusive ? h('span.tr-excl.is-inline', {}, '⭐ PREMIO EXCLUSIVO') : null, pills));
}

function exclusiveTrio(ctx, v, { big = false } = {}) {
  const ids = [v.exclusive?.title, v.exclusive?.frame, v.exclusive?.emote].filter(Boolean);
  const defs = ids.map((id) => ctx.content.cosmeticsById?.[id]).filter(Boolean);
  if (!defs.length) return null;
  const LABEL = { title: 'Título de campeón', profileFrame: 'Marco dorado', emote: 'Emote exclusivo' };
  return h(`div.evc-trio${big ? '.is-big' : ''}`, {}, defs.map((d) => {
    const owned = safe(() => ctx.cosmetics.isOwned(d.id), false);
    return h(`button.evc-prize.t-${d.type}`, { dataset: { cosmetic: d.id }, 'aria-label': `${LABEL[d.type] || 'Premio'}: ${d.name}${owned ? ', conseguido' : ''}`,
      onclick: () => { sfx(ctx, 'tap'); openCosmeticDetail(ctx, d.id, { onChange: () => rerender(ctx, { keepScroll: true }) }); } },
    h('div.evc-prize-vis', {}, cosmeticVisual(d, { size: big ? 'm' : 's', ctx, lazy: false })),
    h('b.evc-prize-name', {}, d.type === 'emote' && d.text ? `«${d.text}»` : d.name),
    h('small', {}, LABEL[d.type] || ''),
    owned ? h('span.tr-cos-owned', {}, '✔') : null);
  }));
}

function pipsRow(v) {
  const hearts = Math.max(0, v.maxLosses - v.losses);
  return h('div.evc-progress', { dataset: { wins: String(v.wins), losses: String(v.losses) }, 'aria-label': `${v.wins} de ${v.target} victorias. ${livesText(hearts)}.` },
    h('div.evc-pips', {}, Array.from({ length: v.target }, (_, i) => h(`span.evc-pip${i < v.wins ? '.on' : ''}`, {}, i < v.wins ? '🏆' : String(i + 1)))),
    h('div.evc-hearts', {}, Array.from({ length: v.maxLosses }, (_, i) => h(`span.evc-heart${i < hearts ? '.on' : ''}`, {}, i < hearts ? '❤️' : '🖤')),
      h('small', {}, livesText(hearts))));
}

function challengeTab(ctx, ev) {
  const C = ctx.eventChallenge;
  const v = st?.chPreview || safe(() => C?.view?.(ev.id), null);
  if (!v) return [emptyPanel(ctx, '🏆', 'Este evento no tiene desafío online.', 'road')];
  const go = (screen, params) => { sfx(ctx, 'click'); ctx.router.go(screen, params); };
  const ladder = h('div.evc-ladder', {}, h('h3.evh-h3', {}, 'Premios por victorias (se cobran una sola vez)'), (v.milestones || []).map((m) => milestoneRow(ctx, ev, m, v)),
    exclusiveTrio(ctx, v));
  const explain = h('ul.evc-explain', {}, (v.explain || []).map((t, i) => h('li', {}, h('span', { 'aria-hidden': 'true' }, ['🏆', '❤️', '🌐'][i] || '•'), ` ${t}`)));
  const chip = h('p.evc-chip', {}, '🏆 Desafío · sin trofeos · cartas a nivel 9 para todos');
  const head = h('div.evc-head', {}, h('span.evc-emoji', { 'aria-hidden': 'true' }, v.emoji || ev.emoji || '🏆'), h('h2.evc-title', {}, v.name || 'Desafío online'));
  let body;
  if (v.status === 'completed') {
    body = [h('div.evc-done', {}, h('div.evc-done-stamp', {}, '¡Superado!'), h('p', {}, 'Has ganado el desafío y te llevas el premio de campeón:')),
      exclusiveTrio(ctx, v, { big: true }),
      h('p.evc-done-note', {}, 'Ya no puedes volver a jugar este desafío. ¡Vuelve el año que viene!'),
      h('button.btn.btn-purple.evc-customize', { onclick: () => go('cards', { tab: 'collection', cat: 'title' }) }, '🎨 Ponerme mis premios')];
  } else if (v.availability && v.availability !== 'ok') {
    const av = v.availability;
    body = [h(`div.evc-info.is-${av}`, { dataset: { availability: av } }, h('span.evc-info-ic', { 'aria-hidden': 'true' }, av === 'off' ? '🔕' : av === 'locked' ? '🔒' : '📡'), h('p', {}, v.text || C?.messages?.[av] || 'Este desafío no está abierto ahora.')),
      av === 'noOnline' || av === 'noClass' ? h('button.btn.btn-primary.evc-to-online', { onclick: () => go('online') }, '🌐 Ir a Online') : null,
      av === 'rulesOld' ? h('button.btn.btn-small.evc-teacher', { onclick: () => go('teacher') }, '🎓 Soy el profe') : null,
      av === 'locked' ? h('button.btn.btn-primary', { onclick: () => go('play') }, '⚔️ Ir a jugar') : null,
      (v.status === 'active' || v.status === 'out') ? pipsRow(v) : null,
      explain, ladder];
  } else if (v.status === 'active') {
    body = [chip, pipsRow(v),
      h('button.btn.btn-primary.btn-big.evc-search', { onclick: () => { sfx(ctx, 'deploy'); ctx.router.go('online', { direct: { kind: 'eventChallenge', eventId: ev.id, origin: 'events' } }); } }, '🔎 Buscar rival'),
      h('p.dim.evc-noai', {}, 'Solo juegas contra compañeros que también están en el desafío. Si no hay nadie, toca esperar: aquí no juega la IA.'),
      ladder];
  } else if (v.status === 'out') {
    const gems = safe(() => ctx.wallet.get().gems, 0);
    body = [pipsRow(v),
      h('div.evc-out', {}, h('b', {}, 'Estás fuera.'), ' Lo ganado hasta aquí es tuyo.'),
      h('button.btn.btn-primary.btn-big.evc-retry', { dataset: { gems: String(v.retryGems) }, onclick: () => {
        const doRetry = () => {
          const r = safe(() => C.retry(ev.id), { ok: false, reason: 'ended' });
          if (r.ok) { sfx(ctx, 'unlock'); ctx.ui.toast.show(`¡A por ello otra vez! Empiezas con 0 victorias y ${v.maxLosses} vidas.`, { icon: '🏆', type: 'reward' }); rerender(ctx); return; }
          sfx(ctx, 'error');
          ctx.ui.toast.show(r.reason === 'gems' ? (r.text || `Te faltan ${r.missing} gemas. Se ganan en misiones, cofres y el Camino.`) : (C.messages?.[r.reason] || 'Ahora no se puede reintentar.'), { icon: r.reason === 'gems' ? '💎' : '⚠️', type: 'warn', duration: 4200 });
          rerender(ctx);
        };
        sfx(ctx, 'click');
        // Sin gemas suficientes no se pregunta: se explica. Con gemas, primero se confirma (como las compras de la tienda).
        if (gems < v.retryGems) { doRetry(); return; }
        ctx.ui.modal.open({ title: '¿Reintentar el desafío?', className: 'evc-retry-modal',
          content: h('div.evc-retry-confirm', {},
            h('p', {}, '¿Gastar ', h('b', {}, `${v.retryGems} gemas`), ' para volver a intentarlo?'),
            h('p.dim', {}, `Empiezas con 0 victorias y ${v.maxLosses} vidas. Los premios que ya cobraste no se repiten.`)),
          actions: [{ label: 'Cancelar' }, { label: '¡Reintentar!', primary: true, className: 'btn-green', onClick: doRetry }] });
      } }, 'Reintentar · ', h('span.evc-gems', {}, String(v.retryGems), gemIco())),
      h('p.dim.evc-retry-note', {}, `Tienes ${fmt(gems)} gemas. Al reintentar empiezas de 0 victorias; los premios que ya cobraste no se repiten.`),
      ladder];
  } else {
    body = [chip, explain,
      h('button.btn.btn-primary.btn-big.evc-enter', { onclick: () => {
        const r = safe(() => C.enter(ev.id), { ok: false, reason: 'ended' });
        if (r.ok) { sfx(ctx, 'unlock'); rerender(ctx); return; }
        sfx(ctx, 'error'); ctx.ui.toast.show(C.messages?.[r.reason] || 'Ahora no se puede entrar.', { icon: '⚠️', type: 'warn' }); rerender(ctx);
      } }, '¡Entrar gratis!'),
      h('p.dim', {}, 'La primera vez es gratis. Si te quedas fuera, puedes reintentar con gemas.'),
      ladder];
  }
  // Pregunta al servidor una vez por visita (reglas antiguas, clase borrada, marca «superado»).
  if (!st.chPreview && v.availability === 'ok' && v.status !== 'completed' && st.checked !== ev.id) {
    st.checked = ev.id;
    const mine = st;
    connectOnline(ctx).then((s) => C.check(s, ev.id)).then((av) => { if (st === mine && av !== 'ok') rerender(ctx, { keepScroll: true }); }).catch(() => {});
  }
  return [h(`div.panel.evc-card.is-${v.status}`, { dataset: { status: v.status, availability: v.availability || 'ok' } }, head, ...body.filter(Boolean))];
}

// ---------------------------------------------------------------- pantalla

function setTab(ctx, tab) { if (!st) return; st.tab = tab; memory.tab[st.eventId] = tab; render(ctx); }

function calendarPanel(ctx, inModal = false, focus = null) {
  const rows = calendarRows(safe(() => E(ctx).teacher.list(), []));
  if (!rows.length) return null;
  return h(`div.evh-calendar${inModal ? '' : '.panel'}`, {}, inModal ? null : h('h2.evh-h2', {}, '📅 Calendario de eventos'),
    h('div.evh-cal-list', {}, rows.map((r) => h(`div.evh-cal-row${r.active ? '.is-active' : ''}${r.id === focus ? '.is-focus' : ''}`, { dataset: { event: r.id } },
      h('span.evh-cal-emoji', { 'aria-hidden': 'true' }, r.emoji), h('span.evh-cal-main', {}, h('b', {}, r.name), h('small', {}, r.range)),
      h('span.evh-cal-when', {}, r.when)))),
    h('p.dim', {}, 'Los eventos vuelven cada año con sus mismos premios exclusivos.'));
}

function renderNone(ctx, root) {
  const next = safe(() => E(ctx).next(), null);
  const header = h('div.eco-head', {},
    h('button.eco-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); ctx.router.go('home'); } }, '‹'),
    h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🎪'), 'Eventos'));
  const none = h('div.panel.evh-none', { dataset: { state: 'none' } }, h('div.evh-empty-ic', { 'aria-hidden': 'true' }, '🌙'),
    h('h2.evh-h2', {}, 'Ahora no hay ningún evento'), h('p.dim', {}, '¡Pero pronto llega uno! Mientras tanto, sigue jugando y practicando.'),
    h('button.btn.btn-primary', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('play'); } }, '⚔️ ¡A jugar!'));
  let nextCard = null;
  if (next?.ev) {
    const ev = next.ev;
    nextCard = h('div.evh-hero.evh-next', { dataset: { event: ev.id }, style: { '--ev1': ev.theme?.primary || '#5b6ee1', '--ev2': ev.theme?.secondary || '#9fa8ff' } },
      ev.banner ? h('div.evh-hero-img', { style: { backgroundImage: `url("${ev.banner}")` } }) : null, h('div.evh-hero-shade'),
      h('div.evh-hero-body', {},
        h('span.evh-kicker', {}, 'Próximo evento'),
        h('h2.evh-name', {}, h('span', { 'aria-hidden': 'true' }, ev.emoji || '🎉'), ` ${ev.name}`),
        h('p.evh-desc', {}, ev.description || ''),
        h('div.evh-hero-chips', {}, h('span.evh-time', {}, `📅 Empieza el ${dayMonthText(next.start)}`), h('span.evh-time.is-soft', {}, startsInText(next.start)))));
  }
  root.appendChild(h('div.eco-page.tr-page.evh-page', {}, header, nextCard, none, calendarPanel(ctx)));
}

/** Calendario en una ventana (focus = evento que se marca, p. ej. desde «📅 Calendario de eventos» de una carta). */
function openCalendar(ctx, focus = null) {
  const c = calendarPanel(ctx, true, focus);
  if (!c) return;
  ctx.ui.modal.open({ title: 'Calendario de eventos', content: c, className: 'evh-cal-modal', actions: [{ label: 'Vale', primary: true }] });
  if (focus) requestAnimationFrame(() => { try { c.querySelector('.evh-cal-row.is-focus')?.scrollIntoView?.({ block: 'nearest' }); } catch { /* nada */ } });
}

function render(ctx, { keepScroll = false } = {}) {
  const root = st?.root; if (!root) return;
  const prev = root.scrollTop;
  clear(root);
  const active = safe(() => E(ctx).active(), []) || [];
  if (!active.length) { st.eventId = null; renderNone(ctx, root); return; }
  let ev = active.find((e) => e.id === st.eventId) || active[0];
  st.eventId = ev.id; memory.event = ev.id;
  ev = safe(() => E(ctx).get(ev.id), ev) || ev;
  const tabs = eventTabsFor(ev);
  st.tabs = tabs;
  if (!tabs.includes(st.tab)) st.tab = tabs.includes(memory.tab[ev.id]) ? memory.tab[ev.id] : tabs[0];
  const token = isTokenEvent(ev);
  const t = token ? safe(() => E(ctx).tokens(ev.id), null) : null;
  const tok = token ? tokOf(ctx, ev.id) : null;

  const header = h('div.eco-head', {},
    h('button.eco-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); ctx.router.go('home'); } }, '‹'),
    h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🎪'), active.length > 1 ? 'Eventos' : 'Evento'),
    token ? h('div.eco-head-chip.evh-head-chip', {}, tokenChip(ctx, ev, t?.balance || 0)) : null);

  const hero = h('div.evh-hero', { dataset: { event: ev.id }, style: { '--ev1': ev.theme?.primary || '#5b6ee1', '--ev2': ev.theme?.secondary || '#9fa8ff' } },
    ev.banner ? h('div.evh-hero-img', { style: { backgroundImage: `url("${ev.banner}")` } }) : null, h('div.evh-hero-shade'),
    h('div.evh-hero-body', {},
      ev.forced ? h('span.evh-kicker', {}, '🎓 Evento de prueba de tu profe') : null,
      h('h2.evh-name', {}, h('span', { 'aria-hidden': 'true' }, ev.emoji || '🎉'), ` ${ev.name}`),
      h('p.evh-desc', {}, ev.description || ''),
      h('div.evh-hero-chips', {},
        h('span.evh-time', { dataset: { end: ev.end || '' } }, `⏳ ${timeLeftText(ev.end) || '¡Termina hoy!'}`),
        ev.end ? h('span.evh-time.is-soft', {}, `hasta el ${dayMonthText(ev.end)}`) : null,
        token ? h('span.evh-time.is-tokens', {}, tokenIcon(tok), ` ${fmt(t?.balance || 0)} ${tokenWord(tok, t?.balance || 0)}`) : null,
        h('button.evh-cal-btn', { 'aria-label': 'Calendario de eventos', onclick: () => { sfx(ctx, 'click'); openCalendar(ctx); } }, '📅 Calendario'))));

  const chips = active.length > 1 ? h('div.evh-switch', { role: 'group', 'aria-label': 'Eventos activos' }, active.map((e) => {
    const n = safe(() => E(ctx).claimableCount(e.id), 0) || 0;
    return h(`button.evh-switch-btn${e.id === ev.id ? '.on' : ''}`, { dataset: { event: e.id }, 'aria-pressed': String(e.id === ev.id),
      onclick: () => { if (e.id === ev.id) return; sfx(ctx, 'tap'); st.eventId = e.id; st.tab = null; st.checked = null; render(ctx); } },
    h('span', { 'aria-hidden': 'true' }, e.emoji || '🎉'), h('span.evh-switch-name', {}, e.name), n ? h('span.badge.badge-red.pg-tab-badge', {}, String(n)) : null);
  })) : null;

  const badge = (id) => {
    if (id === 'road' && token) return safe(() => E(ctx).roadState(ev.id).claimableCount, 0) || 0;
    if (id === 'missions') return (safe(() => E(ctx).missions(ev.id), []) || []).filter((r) => r.done && !r.claimed).length;
    return 0;
  };
  const tabBar = tabs.length > 1 ? h('div.tabs.pg-tabs.evh-tabs', { role: 'tablist' }, tabs.map((id) => {
    const tdef = EVENT_TABS.find((x) => x.id === id); const n = badge(id);
    return h(`button.tab.pg-tab.evh-tab${id === st.tab ? '.active' : ''}`, { role: 'tab', dataset: { tab: id }, 'aria-selected': id === st.tab ? 'true' : 'false', 'aria-label': tdef.label,
      onclick: () => { if (id === st.tab) return; sfx(ctx, 'tap'); setTab(ctx, id); } },
    h('span.pg-tab-ic', {}, tdef.icon), tdef.short ? [h('span.evh-tab-long', {}, tdef.label), h('span.evh-tab-short', {}, tdef.short)] : h('span', {}, tdef.label),
    n ? h('span.badge.badge-red.pg-tab-badge', {}, String(n)) : null);
  })) : null;

  const body = ({ road: roadTab, shop: shopTab, missions: missionsTab, challenge: challengeTab })[st.tab](ctx, ev).filter(Boolean);
  root.appendChild(h(`div.eco-page.tr-page.evh-page.is-tab-${st.tab}`, { dataset: { event: ev.id, tab: st.tab } }, header, hero, chips, tabBar, h('div.evh-body', { role: 'tabpanel' }, body)));
  requestAnimationFrame(() => {
    const wrap = root.querySelector('.tr-road-wrap'); const here = root.querySelector('.tr-here'); const fill = root.querySelector('.tr-line-fill');
    if (wrap && here && fill) fill.style.height = `${Math.max(0, here.offsetTop + here.offsetHeight / 2)}px`;
  });
  if (keepScroll) root.scrollTop = prev;
}

export default {
  id: 'events', title: 'Eventos', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    safe(() => E(ctx).refresh(), null);
    const eventId = params.event || memory.event || null;
    st = { root, eventId, tab: params.tab || (eventId ? memory.tab[eventId] : null) || null, chPreview: params.chPreview || null, checked: null, tabs: [] };
    render(ctx);
    // Desde una carta exclusiva de un evento que ahora no está abierto: el calendario con ese evento marcado.
    if (params.calendar) setTimeout(() => { if (st?.root === root) openCalendar(ctx, params.calendar); }, 0);
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (st?.root === root && !ctx.ui.modal?.count && !document.querySelector('.cr-overlay')) render(ctx, { keepScroll: true }); }, 300); };
    st.offs = ['events:changed', 'events:tokens', 'events:ended', 'eventChallenge:changed', 'mission:completed', 'cosmetic:unlocked', 'card:unlocked'].map((e) => ctx.bus.on(e, refresh));
    // La cuenta atrás se refresca sola (y si el evento termina con la pantalla abierta, pasa al estado «próximo evento»).
    st.iv = setInterval(() => { const el = root.querySelector('.evh-time[data-end]'); if (el?.dataset.end) el.textContent = `⏳ ${timeLeftText(el.dataset.end) || '¡Termina hoy!'}`; }, 30000);
  },
  unmount() { (st?.offs || []).forEach((f) => f?.()); clearInterval(st?.iv); st = null; },
};
