// Revelación de cosméticos (README §7 «Revelación al desbloquear»): cofres, Camino de trofeos, tienda y logros.
// común/especial: pop + brillo (0,8 s) · épico: rayos + partículas (1,2 s) · legendario: flash dorado + lluvia de estrellas (1,8 s)
// mítico: oscurece, vibra, grieta de luz arcoíris, explosión y nombre letra a letra (2,8 s, se puede saltar).
// Botones «Equipar» (equipa al instante) y «Seguir». Los repetidos muestran su compensación (oro / gemas / fragmentos).
import { h, clear } from '../dom.js';
import { RARITY_COLOR, RARITY_LABEL, fmt, isExclusiveCard, isEventExclusiveCard } from '../../core/util.js';
import { TYPE_LABEL } from '../../progression/cosmetics.js';
import { cosmeticVisual, sfx, isReduced, fxSprite, cosRarityLabel } from './cosmeticArt.js';
import { gemIco } from '../gemIcon.js';
import { renderCard, renderCardMini, equippedCardFrame, openCardDetail } from '../components/cardView.js';

export const REVEAL_MS = { common: 800, special: 800, epic: 1200, legendary: 1800, mythic: 2800 };
const SOURCE_TEXT = { chest: '¡Del cofre!', trophyRoad: '¡Premio del Camino de trofeos!', shop: '¡Comprado en la tienda!', achievement: '¡Premio de logro!', event: '¡Premio del evento!',
  eventRoad: '¡Premio del Camino del evento!', eventShop: '¡De la tienda del evento!', eventChallenge: '¡Premio del Desafío online!',
  onlineRoad: '¡Premio del Camino Online!', onlineTdRoad: '¡Premio del Camino Online Touchdown!', onlineLeague: '¡Premio de la Liga Online!', duoRoad: '¡Premio del Camino 2 vs 2!' };

/** Normaliza lo que llega de un resumen (rewards.grant / chests.open) a [{ id, rarity, type, duplicate, compensation }]. */
export function revealItemsFromSummary(summary = {}, content = {}) {
  if (summary.cosmeticItems?.length) {
    return summary.cosmeticItems.map((it) => ({ ...it, compensation: it.compensation || (summary.cosmeticDuplicates || []).find((d) => d.id === it.id) || null }));
  }
  const out = (summary.cosmetics || []).map((id) => ({ id, rarity: content.cosmeticsById?.[id]?.rarity || 'common', duplicate: false }));
  for (const d of summary.cosmeticDuplicates || []) out.push({ id: d.id, rarity: d.rarity || content.cosmeticsById?.[d.id]?.rarity || 'common', duplicate: true, compensation: d });
  return out;
}

/** Texto de compensación de un repetido: «+150 de oro · 4 fragmentos de carta especial». */
export function compensationText(comp) {
  if (!comp) return '';
  const bits = [];
  if (comp.gold) bits.push(`+${fmt(comp.gold)} de oro`);
  if (comp.gems) bits.push(`+${fmt(comp.gems)} ${comp.gems === 1 ? 'gema' : 'gemas'}`);
  if (comp.shards?.amount) bits.push(`+${comp.shards.amount} fragmento${comp.shards.amount === 1 ? '' : 's'} de carta ${(RARITY_LABEL[comp.shards.rarity] || '').toLowerCase()}`);
  return bits.join(' · ');
}

function compPills(comp) {
  if (!comp) return null;
  return h('div.cr-comp', {},
    comp.gold ? h('span.reward-pill.rp-gold', {}, h('span.rp-icon', {}, '💰'), h('span', {}, `+${fmt(comp.gold)}`)) : null,
    comp.gems ? h('span.reward-pill.rp-gems', {}, h('span.rp-icon', {}, gemIco()), h('span', {}, `+${fmt(comp.gems)}`)) : null,
    comp.shards?.amount ? h('span.reward-pill.rp-shards', { style: { '--rc': RARITY_COLOR[comp.shards.rarity] } }, h('span.rp-icon', {}, '🧩'), h('span', {}, `+${comp.shards.amount} ${(RARITY_LABEL[comp.shards.rarity] || '').toLowerCase()}`)) : null);
}

function burstFx(host, content, { count = 18, rarity = 'epic', rainbow = false } = {}) {
  const star = fxSprite(content, 'fx_star'); const sparkle = fxSprite(content, 'fx_sparkle');
  const layer = h(`div.cr-burst${rainbow ? '.is-rainbow' : ''}`);
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.3; const r = 90 + Math.random() * 140;
    const src = i % 2 ? sparkle : star;
    layer.appendChild(h('i', { style: { '--dx': `${Math.cos(a) * r}px`, '--dy': `${Math.sin(a) * r}px`, backgroundImage: src ? `url("${src}")` : null,
      color: RARITY_COLOR[rarity], animationDelay: `${Math.random() * 120}ms`, '--sz': `${14 + Math.random() * 22}px` } }, src ? null : '★'));
  }
  host.appendChild(layer);
  setTimeout(() => layer.remove(), 1500);
}

/**
 * Tarjeta de revelación de UN cosmético. Devuelve { el, ms } (ms = duración de la animación antes de poder seguir).
 * opts: { source, onEquip(def), showEquip (true), onSkip }
 */
export function cosmeticRevealCard(ctx, item, { source = null, showEquip = true } = {}) {
  const c = ctx.content;
  const def = c.cosmeticsById?.[item.id];
  const rarity = def?.rarity || item.rarity || 'common';
  const reduced = isReduced(ctx);
  const ms = reduced ? 200 : REVEAL_MS[rarity] || 800;
  const mythic = rarity === 'mythic';
  const exclusive = def ? (def.exclusive === true || def.unlock?.type === 'trophyRoad') : !!item.exclusive;
  const nameEl = h('div.cr-name', {}, mythic && !reduced ? '' : def?.name || '');
  // Emote con los 6 huecos llenos: en vez de sustituir uno sin avisar, se pregunta en qué hueco ponerlo.
  const markDone = (btn) => { btn.textContent = '✔ ¡Equipado!'; btn.classList.add('is-done'); };
  let slotPicker = null;
  const showSlotPicker = (btn) => {
    if (slotPicker) { slotPicker.remove(); slotPicker = null; return; }
    const slots = ctx.cosmetics.emoteSlots?.() || [];
    slotPicker = h('div.cr-slotpick', { onclick: (e) => e.stopPropagation() },
      h('p.cr-slotpick-q', {}, '¡Tus 6 huecos de emotes están llenos! Toca el emote que quieres cambiar:'),
      h('div.cr-slotpick-row', {}, slots.map((sid, i) => {
        const old = sid ? c.cosmeticsById?.[sid] : null;
        return h('button.cr-slotpick-btn', { 'aria-label': `Hueco ${i + 1}${old ? `: ${old.name}` : ''}`, title: old?.name || '',
          onclick: (e) => {
            e.stopPropagation();
            if (!ctx.cosmetics.equip(def.id, { slot: i })) return;
            sfx(ctx, 'unlock');
            markDone(btn);
            slotPicker?.remove(); slotPicker = null;
            ctx.ui?.toast?.show?.(old ? `${def.name} sustituye a ${old.name} (hueco ${i + 1})` : `¡Listo! ${def.name} está en el hueco ${i + 1}`, { icon: '💬', type: 'success' });
          } },
        old ? cosmeticVisual(old, { size: 's', ctx }) : h('span.cr-slotpick-plus', {}, '+'), h('small', {}, String(i + 1)));
      })),
      h('button.btn.btn-small.cr-slotpick-cancel', { onclick: (e) => { e.stopPropagation(); sfx(ctx, 'tap'); slotPicker?.remove(); slotPicker = null; } }, 'Ahora no'));
    btn.closest('.cr-btns')?.after(slotPicker);
  };
  const equipBtn = showEquip && def && ctx.cosmetics?.isOwned?.(def.id) ? h('button.btn.btn-green.cr-equip', {
    onclick: (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      if (ctx.cosmetics.isEquipped?.(def.id)) return;
      if (def.type === 'emote') {
        const slots = ctx.cosmetics.emoteSlots?.() || [];
        if (slots.length && !slots.includes(null)) { sfx(ctx, 'tap'); showSlotPicker(btn); return; }
      }
      if (ctx.cosmetics.equip(def.id)) {
        sfx(ctx, 'unlock');
        markDone(btn);
        ctx.ui?.toast?.show?.(`¡Listo! Ya usas: ${def.name}`, { icon: '🎨', type: 'success', tag: 'equip', replace: true });
      }
    },
  }, ctx.cosmetics.isEquipped?.(def.id) ? '✔ ¡Equipado!' : '🎨 Equipar') : null;
  if (equipBtn && ctx.cosmetics.isEquipped?.(def.id)) equipBtn.classList.add('is-done');
  const card = h(`div.cr-card.r-${rarity}`, { style: { '--rc': RARITY_COLOR[rarity] || RARITY_COLOR.common } },
    h('div.cr-flip', {},
      h('div.cr-back', {}, h('span.cr-back-q', {}, '?'), h('span.cr-back-logo', {}, '✦')),
      h('div.cr-front', {},
        exclusive ? h('div.cr-excl', {}, '⭐ EXCLUSIVO') : null,
        h('div.cr-vis', {}, cosmeticVisual(def, { size: 'l', lazy: false, ctx, animate: !reduced })))));
  const info = h('div.cr-info', {},
    h('div.cr-kicker', {}, item.duplicate ? '¡Repetido!' : (SOURCE_TEXT[source] || '¡Nuevo cosmético!')),
    nameEl,
    h('div.cr-type', {}, `${def ? TYPE_LABEL[def.type] || '' : ''} · ${cosRarityLabel(rarity, def?.type)}`),
    def?.description ? h('p.cr-desc', {}, def.description) : null,
    item.duplicate ? h('div.cr-dup', {}, h('p', {}, 'Ya lo tenías. ¡Se convierte en premio!'), compPills(item.compensation)) : null,
    equipBtn && !item.duplicate ? h('div.cr-btns', {}, equipBtn) : null);
  const el = h(`div.cr-item.r-${rarity}${mythic ? '.is-mythic' : ''}${reduced ? '.is-reduced' : ''}`, { style: { '--rc': RARITY_COLOR[rarity] || RARITY_COLOR.common, '--ms': `${ms}ms` } },
    h('div.cr-rays'), mythic ? h('div.cr-crack') : null, card, info);
  // Coreografía
  const timers = [];
  const at = (t, fn) => timers.push(setTimeout(() => { if (el.isConnected) fn(); }, reduced ? Math.min(t, 120) : t));
  sfx(ctx, mythic || rarity === 'legendary' ? 'reveal' : 'whoosh');
  const flipAt = ms * (mythic ? 0.55 : 0.4);
  at(flipAt, () => {
    card.classList.add('is-flipped');
    sfx(ctx, item.duplicate ? 'coin' : (rarity === 'legendary' || mythic ? 'rareReveal' : 'reveal'));
    if (!reduced) burstFx(el, ctx.content, { count: mythic ? 28 : rarity === 'legendary' ? 22 : rarity === 'epic' ? 16 : 10, rarity, rainbow: mythic });
    if (mythic && !reduced) {
      const name = def?.name || '';
      // Letra a letra, pero agrupadas por palabra para que una palabra nunca se parta entre dos líneas.
      let n = 0;
      name.split(' ').forEach((word, wi) => {
        const w = h('span.cr-word');
        at(n * 55, () => { if (wi) nameEl.appendChild(document.createTextNode(' ')); nameEl.appendChild(w); });
        [...word].forEach((ch) => { at(n * 55, () => { w.appendChild(h('span.cr-letter', {}, ch)); }); n++; });
      });
    }
  });
  at(ms, () => { el.classList.add('is-done'); info.classList.add('is-in'); });
  el.__skip = () => { timers.forEach(clearTimeout); card.classList.add('is-flipped'); el.classList.add('is-done'); info.classList.add('is-in'); if (mythic) nameEl.textContent = def?.name || ''; };
  if (reduced) { el.classList.add('is-done'); info.classList.add('is-in'); }
  return { el, ms, def };
}

/**
 * 3.3: tarjeta de revelación de una CARTA nueva (cartas exclusivas del Camino Online Clásico): giro + rayos de su rareza,
 * «¡NUEVA CARTA!» y botón para verla. item: { kind: 'card', id, newCard, exclusive }. → { el, ms, def }
 */
export function cardRevealCard(ctx, item, { source = null } = {}) {
  const def = ctx.content.cardsById?.[item.id];
  const rarity = def?.rarity || 'common';
  const reduced = isReduced(ctx);
  const ms = reduced ? 200 : REVEAL_MS[rarity] || 800;
  const level = ctx.cards?.level?.(item.id) || 1;
  const exclusive = isExclusiveCard(def) || !!item.exclusive;
  const evName = isEventExclusiveCard(def) ? (ctx.content.events?.events || []).find((e) => e.id === def.unlock.value)?.name || null : null;
  const card = h(`div.cr-card.cr-card-game.r-${rarity}`, { style: { '--rc': RARITY_COLOR[rarity] || RARITY_COLOR.common } },
    h('div.cr-flip', {},
      h('div.cr-back', {}, h('span.cr-back-q', {}, '?'), h('span.cr-back-logo', {}, '×')),
      h('div.cr-front', {},
        exclusive ? h('div.cr-excl', {}, '⭐ EXCLUSIVA') : null,
        h('div.cr-vis', {}, renderCard(def, { size: 'l', level, tilt: false, isNew: item.newCard !== false, frame: equippedCardFrame(ctx) })))));
  const seeBtn = def && ctx.cards?.isOwned?.(def.id) ? h('button.btn.btn-blue.cr-see-card', {
    onclick: (e) => { e.stopPropagation(); sfx(ctx, 'click'); openCardDetail(ctx, def.id); },
  }, '🃏 Ver carta') : null;
  const info = h('div.cr-info', {},
    h('div.cr-kicker', {}, item.newCard === false ? '¡Más fragmentos!' : '¡NUEVA CARTA!'),
    h('div.cr-name', {}, def?.name || ''),
    h('div.cr-type', {}, `Carta ${(RARITY_LABEL[rarity] || '').toLowerCase()}${exclusive ? (isEventExclusiveCard(def) ? ` · exclusiva del evento${evName ? ` ${evName}` : ''}` : ' · exclusiva del Camino Online Clásico') : ''}`),
    def?.description ? h('p.cr-desc', {}, def.description) : null,
    item.newCard !== false ? h('p.cr-desc.dim', {}, '¡Ya está en tu colección! Ponla en tu mazo y, desde ahora, también puede salir en tus cofres para mejorarla.') : null,
    seeBtn ? h('div.cr-btns', {}, seeBtn) : null);
  void source;
  const el = h(`div.cr-item.cr-item-card.r-${rarity}${reduced ? '.is-reduced' : ''}`, { style: { '--rc': RARITY_COLOR[rarity] || RARITY_COLOR.common, '--ms': `${ms}ms` } },
    h('div.cr-rays'), card, info);
  const timers = [];
  const at = (t, fn) => timers.push(setTimeout(() => { if (el.isConnected) fn(); }, reduced ? Math.min(t, 120) : t));
  sfx(ctx, rarity === 'legendary' || rarity === 'mythic' ? 'reveal' : 'whoosh');
  at(ms * 0.4, () => {
    card.classList.add('is-flipped');
    sfx(ctx, rarity === 'legendary' || rarity === 'mythic' ? 'rareReveal' : 'reveal');
    at(300, () => sfx(ctx, 'unlock'));
    if (!reduced) burstFx(el, ctx.content, { count: rarity === 'legendary' ? 22 : rarity === 'epic' ? 16 : 10, rarity });
  });
  at(ms, () => { el.classList.add('is-done'); info.classList.add('is-in'); });
  el.__skip = () => { timers.forEach(clearTimeout); card.classList.add('is-flipped'); el.classList.add('is-done'); info.classList.add('is-in'); };
  if (reduced) { el.classList.add('is-done'); info.classList.add('is-in'); }
  return { el, ms, def };
}

/** 3.3: cartas NUEVAS de un resumen que hay que revelar a lo grande (las exclusivas del Camino Online). → [{ kind:'card', id, newCard }] */
export function cardRevealItemsFromSummary(summary = {}, content = {}) {
  const seen = new Set();
  return (summary.cards || []).filter((c) => c?.newCard && isExclusiveCard(content.cardsById?.[c.id]) && !seen.has(c.id) && seen.add(c.id))
    .map((c) => ({ kind: 'card', id: c.id, newCard: true, rarity: content.cardsById[c.id].rarity }));
}

/**
 * Capa a pantalla completa que revela varios cosméticos seguidos (Camino de trofeos, tienda, logros).
 * opts: { title, source, extras: Node (resumen de oro/gemas/cofres al final), onDone }
 * → Promise que se resuelve al cerrar.
 */
export function revealCosmetics(ctx, items = [], { title = '¡Nuevo cosmético!', source = null, extras = null, onDone = null } = {}) {
  // 3.3: también cartas nuevas ({ kind: 'card', id }) — van primero, con su propia tarjeta.
  const isCardItem = (it) => it?.kind === 'card';
  const list = items.filter((it) => (isCardItem(it) ? ctx.content.cardsById?.[it.id] : ctx.content.cosmeticsById?.[it.id]));
  return new Promise((resolve) => {
    if (!list.length) { onDone?.(); resolve(); return; }
    const layer = document.getElementById('modal-layer') || document.body;
    let i = -1; let canNext = false; let cur = null;
    const stage = h('div.cr-stage');
    const counter = h('div.cr-counter');
    const hint = h('div.cr-hint');
    const nextBtn = h('button.btn.btn-primary.btn-big.cr-next', { onclick: (e) => { e.stopPropagation(); next(); } }, 'Seguir');
    const skipBtn = h('button.btn.btn-small.cr-skip', { onclick: (e) => { e.stopPropagation(); sfx(ctx, 'click'); i = list.length - 1; finish(); } }, 'Saltar ⏭');
    const overlay = h('div.cr-overlay', { role: 'dialog', 'aria-label': title, onclick: (e) => { if (e.target.closest('button')) return; if (!canNext) { cur?.el.__skip?.(); canNext = true; return; } next(); } },
      h('div.cr-bg'), h('div.cr-rays.cr-rays-full'), h('div.cr-top', {}, h('div.cr-title', {}, title), counter, skipBtn), stage, h('div.cr-foot', {}, nextBtn, hint));
    const onKey = (e) => {
      // Un modal normal abierto ENCIMA (p. ej. «Ver carta») se queda sus teclas: Escape lo cierra a él, no avanza la revelación.
      if (document.querySelector('#modal-layer > .cr-overlay ~ .modal-backdrop:not(.closing)')) return;
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!canNext) { cur?.el.__skip?.(); canNext = true; } else next(); } };
    document.addEventListener('keydown', onKey, true);
    layer.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));
    // Ronda 2 de QA: la capa cuenta como modal (closeAll / count) y se cierra al cambiar de pantalla, para no tapar ni
    // bloquear los toques de la pantalla siguiente (aviso o enlace directo mientras estaba abierta).
    let closed = false;
    const unregister = ctx.ui?.modal?.register ? ctx.ui.modal.register(() => close()) : () => {};
    const offNav = ctx.bus?.on ? ctx.bus.on('ui:navigate', (e) => { if (!e?.inPlace) close(); }) : () => {};
    function close() {
      if (closed) return;
      closed = true;
      unregister(); offNav();
      document.removeEventListener('keydown', onKey, true);
      overlay.classList.add('closing');
      setTimeout(() => overlay.remove(), 200);
      onDone?.(); resolve();
    }
    function finish() {
      if (!extras) { close(); return; }
      // Resumen final con todo lo conseguido
      clear(stage);
      canNext = true;
      counter.textContent = '';
      skipBtn.classList.add('is-hidden');
      stage.appendChild(h('div.cr-summary', {}, h('h2', {}, '¡Todo esto es tuyo!'),
        h('div.cr-summary-cos', {}, list.map((it) => (isCardItem(it)
          ? h('div.cr-summary-item.is-card', {}, renderCardMini(ctx.content.cardsById[it.id], { level: ctx.cards?.level?.(it.id) || 1 }), h('small', {}, ctx.content.cardsById[it.id].name))
          : h('div.cr-summary-item', {}, cosmeticVisual(ctx.content.cosmeticsById[it.id], { size: 's', lazy: false, ctx }), h('small', {}, ctx.content.cosmeticsById[it.id].name))))),
        extras));
      nextBtn.textContent = '¡Genial!';
      hint.textContent = '';
      extras = null;
    }
    function next() {
      if (i >= list.length - 1) { if (extras) finish(); else close(); return; }
      i++;
      sfx(ctx, 'tap');
      clear(stage);
      cur = isCardItem(list[i]) ? cardRevealCard(ctx, list[i], { source }) : cosmeticRevealCard(ctx, list[i], { source });
      stage.appendChild(cur.el);
      overlay.classList.toggle('is-mythic', (cur.def?.rarity || list[i].rarity) === 'mythic' && !isReduced(ctx));
      // Rayos a pantalla completa (fuera del escenario desplazable, para que no queden recortados en una caja).
      const rr = cur.def?.rarity || list[i].rarity || 'common';
      overlay.style.setProperty('--rc', RARITY_COLOR[rr] || RARITY_COLOR.common);
      overlay.classList.toggle('is-low-rays', rr === 'common' || rr === 'special');
      counter.textContent = list.length > 1 ? `${i + 1} / ${list.length}` : '';
      skipBtn.classList.toggle('is-hidden', i >= list.length - 1);
      nextBtn.textContent = i >= list.length - 1 ? (extras ? 'Ver resumen' : '¡Genial!') : 'Siguiente';
      hint.textContent = '';
      canNext = false;
      setTimeout(() => { canNext = true; }, isReduced(ctx) ? 150 : Math.min(cur.ms, 1200));
    }
    next();
  });
}
