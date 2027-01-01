// Pantalla de apertura de cofre: reto (si tiene mathLock) → caída → abrir → revelar premios uno a uno → resumen.
import { h, clear, imgWithFallback } from '../dom.js';
import { RARITIES, RARITY_LABEL, RARITY_COLOR, fmt } from '../../core/util.js';
import { renderCard, burstParticles, equippedCardFrame } from '../components/cardView.js';
import { sfx, cosmeticVisual } from './cosmeticArt.js';
import { cosmeticRevealCard, revealItemsFromSummary } from './cosmeticReveal.js';
import { currencyIcon } from './shop.js';
import { chestDisplayName } from './chests.js';

/**
 * Cola de revelado a partir del resumen de open(): oro, gemas, cartas (de menor a mayor rareza), cosméticos (al final,
 * de menor a mayor rareza; los repetidos llevan su compensación). El oro/gemas de la compensación se enseña con el
 * cosmético repetido, no en el montón de monedas.
 */
export function buildRevealQueue(summary, content = {}) {
  if (!summary) return [];
  const q = [];
  const dups = summary.cosmeticDuplicates || [];
  const dupGold = dups.reduce((s, d) => s + (d.gold || 0), 0);
  const dupGems = dups.reduce((s, d) => s + (d.gems || 0), 0);
  const gold = (summary.gold || 0) - dupGold;
  if (gold > 0) q.push({ type: 'gold', amount: gold, bonus: summary.bonusGold || 0 });
  const gems = (summary.gems || 0) - dupGems;
  if (gems > 0) q.push({ type: 'gems', amount: gems });
  const rank = (id) => RARITIES.indexOf(content.cardsById?.[id]?.rarity || 'common');
  [...(summary.cards || [])].sort((a, b) => rank(a.id) - rank(b.id) || (a.newCard - b.newCard)).forEach((c) => q.push({ type: 'card', ...c, rarity: content.cardsById?.[c.id]?.rarity || 'common' }));
  const cos = revealItemsFromSummary(summary, content);
  const crank = (it) => RARITIES.indexOf(content.cosmeticsById?.[it.id]?.rarity || it.rarity || 'common');
  cos.sort((a, b) => crank(a) - crank(b)).forEach((it) => q.push(it.duplicate
    ? { type: 'dup', id: it.id, rarity: it.rarity, gems: it.compensation?.gems || 0, gold: it.compensation?.gold || 0, shards: it.compensation?.shards || null, compensation: it.compensation }
    : { type: 'cosmetic', id: it.id, rarity: it.rarity }));
  return q;
}

const solvedLocks = new Map(); // uid → goldBonusPct (reto superado en esta sesión)
let st = null;

const isRare = (r) => r === 'legendary' || r === 'mythic';
const openImage = (src) => (src ? src.replace(/(\.\w+)$/, '_open$1') : null);

function T(ms) { return st?.reduced ? Math.min(ms, 120) : ms; }
function later(fn, ms) { const id = setTimeout(() => { if (st && !st.dead) fn(); }, T(ms)); st?.timers.push(id); return id; }

function chestImg(def, open = false) {
  return imgWithFallback(open ? openImage(def?.image) : def?.image, { emoji: open ? '🎉' : '🎁', color: def?.color || '#a1887f', className: 'co-chest-img', alt: def?.name || 'Cofre' });
}

// ---------------------------------------------------------------- Fases

function phaseLock(ctx, { failed = false, cancelled = false } = {}) {
  st.phase = 'lock';
  const { def } = st;
  const lock = def.mathLock;
  clear(st.center);
  st.hint.textContent = '';
  const panel = h('div.co-lock.panel', {},
    h('div.co-lock-chest', {}, h('div.co-lock-aura'), chestImg(def), h('div.co-lock-chains', {}, h('span.c1'), h('span.c2')), h('div.co-lock-padlock', {}, '🔒'),
      h('div.co-lock-runes', {}, ['×', '7', '=', '8', '×', '5'].map((r, i) => h(`span.r${i}`, {}, r)))),
    h('h2.co-lock-title', {}, failed ? '¡Casi! El hechizo resiste…' : lock.title ? `${lock.title} ¡Este cofre se abre con multiplicaciones!` : '¡Este cofre mágico está cerrado con un hechizo de multiplicar!'),
    h('p.co-lock-text', {}, failed
      ? 'No pasa nada: el cofre te espera aquí. Puedes intentarlo otra vez ahora o cuando quieras.'
      : cancelled ? 'El cofre sigue cerrado. ¡Cuando estés listo, rompe el hechizo!'
        : `Acierta ${lock.minCorrect ?? lock.questions} de ${lock.questions} operaciones para romper el hechizo.`),
    h('p.co-lock-bonus', {}, '✨ Si las aciertas todas: ¡+10 % de oro extra!'),
    h('div.co-lock-btns', {},
      h('button.btn.btn-primary.btn-big', { onclick: () => startChallenge(ctx) }, failed ? '🔁 ¡Otra vez!' : '✨ ¡Romper el hechizo!'),
      h('button.btn.btn-blue', { onclick: () => { sfx(ctx, 'click'); leave(ctx); } }, 'Más tarde')));
  st.center.appendChild(panel);
  if (failed) sfx(ctx, 'wrong');
}

/** ¿Es un cofre de Touchdown? (content.touchdown.chests o marcado mode 'touchdown'). */
function isTdChest(ctx, def) {
  if (!def) return false;
  return def.mode === 'touchdown' || !!def.touchdown || !!ctx.content?.touchdown?.chestsById?.[def.id];
}

async function startChallenge(ctx) {
  sfx(ctx, 'click');
  const lock = st.def.mathLock;
  if (!ctx.ui?.mathPrompt?.ask) { solvedLocks.set(st.uid, 0); phaseDrop(ctx); return; }
  st.center.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  let res;
  try {
    res = await ctx.ui.mathPrompt.ask({ context: 'chest', questions: lock.questions || 3, minCorrect: lock.minCorrect ?? lock.questions ?? 3,
      title: lock.title || 'Hechizo del cofre', subtitle: `Acierta ${lock.minCorrect ?? lock.questions} de ${lock.questions}`, icon: '🔒', allowCancel: true,
      // Cofres de Touchdown: cada acierto suma al contador «Multiplicaciones acertadas» de la pantalla de Touchdown.
      onAnswer: isTdChest(ctx, st.def) ? (r) => { if (r?.correct) { try { ctx.touchdown?.addMathCorrect?.(1); } catch { /* nada */ } } } : undefined });
  } catch (e) { console.warn('[chestOpen] reto', e); res = { cancelled: true }; }
  if (!st || st.dead) return;
  if (res?.cancelled) { phaseLock(ctx, { cancelled: true }); return; }
  const passed = res?.passed ?? res?.correct;
  if (!passed) { phaseLock(ctx, { failed: true }); return; }
  const perfect = (res.correctCount ?? 0) >= (lock.questions || 1);
  solvedLocks.set(st.uid, perfect ? 0.1 : 0);
  sfx(ctx, 'unlock');
  // Las cadenas se rompen.
  const chest = st.center.querySelector('.co-lock-chest');
  chest?.classList.add('is-breaking');
  if (chest) burstParticles(chest, { count: 22, colors: ['#ffd54f', '#b388ff', '#fff'], symbols: ['✦', '×', '★'] });
  if (perfect) ctx.ui.toast.show('¡Hechizo perfecto! +10 % de oro', { icon: '✨', type: 'reward' });
  later(() => phaseDrop(ctx), 900);
}

function phaseDrop(ctx) {
  st.phase = 'drop';
  clear(st.center);
  const { def } = st;
  st.chestEl = h('div.co-chest.is-dropping', { style: { '--cc': def.color || '#a1887f', '--rc': RARITY_COLOR[def.rarity] || RARITY_COLOR.common } },
    h('div.co-chest-shadow'), h('div.co-chest-glow'), h('div.co-chest-body', {}, chestImg(def)));
  st.center.appendChild(h('div.co-chest-zone', {}, st.chestEl, h('div.co-chest-name', {}, st.name || def.name)));
  st.hint.textContent = '';
  sfx(ctx, 'whoosh');
  later(() => { sfx(ctx, 'hit'); st.chestEl.classList.remove('is-dropping'); st.chestEl.classList.add('is-idle'); st.hint.textContent = '👆 ¡Toca para abrir!'; st.canTap = true; }, 650);
}

function doOpen(ctx) {
  st.canTap = false;
  st.phase = 'opening';
  st.hint.textContent = '';
  st.chestEl.classList.remove('is-idle');
  st.chestEl.classList.add('is-shaking');
  sfx(ctx, 'tick');
  later(() => sfx(ctx, 'tick'), 250);
  later(() => {
    const summary = ctx.chests.open(st.uid, { goldBonusPct: solvedLocks.get(st.uid) || 0 });
    solvedLocks.delete(st.uid);
    if (!summary) { leave(ctx); return; }
    st.summary = summary;
    st.queue = buildRevealQueue(summary, ctx.content);
    st.total = st.queue.length;
    sfx(ctx, 'chestOpen');
    st.chestEl.classList.remove('is-shaking');
    st.chestEl.classList.add('is-open');
    st.root.classList.add('is-flash');
    later(() => st.root.classList.remove('is-flash'), 500);
    // Imagen abierta si existe.
    const pre = st.openPre;
    if (pre) {
      const swap = () => { const body = st?.chestEl?.querySelector('.co-chest-body'); if (body) { clear(body); body.appendChild(chestImg(st.def, true)); } };
      if (pre.complete && pre.naturalWidth) swap(); else pre.onload = swap;
    }
    st.chestEl.appendChild(h('div.co-lid-burst'));
    burstParticles(st.chestEl, { count: 30, colors: [st.def.color || '#ffcc33', '#fff', '#ffcc33', RARITY_COLOR[st.def.rarity] || '#fff'], symbols: ['✦', '★', '✨', '●'] });
    st.center.classList.add('is-revealing');
    later(() => nextReveal(ctx), 750);
  }, 650);
}

function counterAnim(el, to, ms = 800) {
  if (st?.reduced) { el.textContent = `+${fmt(to)}`; return; }
  const t0 = performance.now();
  const step = (t) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = `+${fmt(Math.round(to * (1 - Math.pow(1 - k, 3))))}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderRevealItem(ctx, item) {
  const c = ctx.content;
  switch (item.type) {
    case 'gold': case 'gems': {
      const amt = h('div.co-amount', {}, '+0');
      const el = h(`div.co-item.co-cur.is-${item.type}`, {},
        h('div.co-cur-pile', {}, [0, 1, 2, 3, 4].map((i) => h(`div.co-coin.c${i}`, {}, currencyIcon(item.type)))),
        amt, h('div.co-item-label', {}, item.type === 'gold' ? 'Oro' : 'Gemas'),
        item.bonus ? h('div.co-bonus', {}, `✨ +${fmt(item.bonus)} por el hechizo perfecto`) : null);
      requestAnimationFrame(() => counterAnim(amt, item.amount));
      sfx(ctx, 'coin'); later(() => sfx(ctx, 'coin'), 180); later(() => sfx(ctx, 'coin'), 360);
      return el;
    }
    case 'card': {
      const def = c.cardsById?.[item.id];
      const rare = isRare(item.rarity);
      const st2 = ctx.cards?.state?.(item.id);
      const after = st2?.shards ?? item.shards;
      const need = ctx.cards?.upgradeCost?.(item.id)?.shards || 0;
      const level = st2?.level || 1;
      const flip = h('div.co-flip', {},
        h('div.co-flip-inner', {},
          h('div.co-cardback', { style: { '--rc': RARITY_COLOR[item.rarity] || RARITY_COLOR.common } }, h('span.co-cardback-logo', {}, '×'), h('span.co-cardback-q', {}, '?')),
          h('div.co-cardfront', {}, renderCard(def, { size: 'l', level, tilt: false, isNew: item.newCard, frame: equippedCardFrame(ctx) }))));
      const info = h('div.co-card-info', {},
        h('div.co-card-rarity', { style: { color: RARITY_COLOR[item.rarity] } }, RARITY_LABEL[item.rarity] || ''),
        item.newCard ? h('div.co-new', {}, '¡NUEVA CARTA!') : null,
        h('div.co-shards', {},
          h('span.co-shards-plus', {}, `+${item.shards}`), h('span', {}, '🧩'),
          need ? h('div.co-shards-bar', {}, h('div.co-shards-fill.js-fill', { style: { width: `${Math.min(100, ((after - item.shards) / need) * 100)}%` } }), h('span', {}, `${after}/${need}`)) : h('span.co-shards-max', {}, 'Nivel máximo'),
          need && after >= need ? h('span.co-upgrade-ready', {}, '⬆ ¡Mejorable!') : null));
      const el = h(`div.co-item.co-card.r-${item.rarity}${rare ? '.is-rare' : ''}`, { style: { '--rc': RARITY_COLOR[item.rarity] || RARITY_COLOR.common } },
        rare ? h('div.co-rare-beams') : null, h('div.co-card-halo'), flip, info);
      const flipDelay = rare ? 1100 : 380;
      if (rare) { sfx(ctx, 'reveal'); st.root.classList.add('is-rare-dim'); }
      else sfx(ctx, 'whoosh');
      later(() => {
        flip.classList.add('is-flipped');
        st.root.classList.remove('is-rare-dim');
        sfx(ctx, rare ? 'rareReveal' : 'reveal');
        if (item.newCard) later(() => sfx(ctx, 'unlock'), 300);
        burstParticles(el, { count: rare ? 36 : 18, colors: [RARITY_COLOR[item.rarity], '#ffffff', RARITY_COLOR[item.rarity], '#ffcc33'], symbols: rare ? ['★', '✦', '✨', '◆'] : ['✦', '★'] });
        if (rare) st.root.classList.add('is-rare-flash');
        later(() => st.root.classList.remove('is-rare-flash'), 900);
        later(() => { const f = el.querySelector('.js-fill'); if (f && need) f.style.width = `${Math.min(100, (after / need) * 100)}%`; info.classList.add('is-in'); }, 250);
      }, flipDelay);
      return el;
    }
    case 'cosmetic': case 'dup': {
      // Revelación de cosméticos (README §7): giro + brillo de rareza; mítico con grieta de luz y nombre letra a letra.
      const r = cosmeticRevealCard(ctx, { id: item.id, rarity: item.rarity, duplicate: item.type === 'dup', compensation: item.compensation || { gold: item.gold, gems: item.gems, shards: item.shards } }, { source: 'chest' });
      st.lastReveal = r.el;
      st.revealMs = r.ms;
      const mythic = (r.def?.rarity || item.rarity) === 'mythic' && !st.reduced;
      if (mythic) { st.root.classList.add('is-mythic-dim'); later(() => st.root.classList.remove('is-mythic-dim'), r.ms); }
      return h('div.co-item.co-cos', {}, r.el);
    }
    default: return h('div.co-item', {}, '🎁');
  }
}

function nextReveal(ctx) {
  if (!st.queue.length) { phaseSummary(ctx); return; }
  st.phase = 'reveal';
  st.lastReveal = null;
  const item = st.queue.shift();
  const left = st.queue.length;
  clear(st.reveal);
  st.reveal.appendChild(renderRevealItem(ctx, item));
  st.counter.textContent = left ? `Quedan ${left}` : '¡Último!';
  st.counter.classList.toggle('is-hidden', false);
  st.skip.classList.toggle('is-hidden', left === 0);
  st.hint.textContent = left ? '👆 Toca para seguir' : '👆 Toca para ver el resumen';
  st.canTap = false;
  const wait = item.type === 'card' && isRare(item.rarity) ? 1500 : (item.type === 'cosmetic' || item.type === 'dup') ? Math.min(1200, st.revealMs || 800) : 450;
  later(() => { st.canTap = true; }, wait);
}

function phaseSummary(ctx) {
  st.phase = 'summary';
  st.canTap = false;
  st.queue = [];
  const s = st.summary || {};
  const c = ctx.content;
  clear(st.reveal); clear(st.center);
  st.counter.classList.add('is-hidden'); st.skip.classList.add('is-hidden');
  st.hint.textContent = '';
  st.center.classList.remove('is-revealing');
  const tiles = [];
  // Lo que viene de un cosmético repetido (oro, gemas y el fragmento de carta) se enseña EN la ficha del repetido
  // (como en la revelación), no mezclado con el oro del cofre ni como una segunda ficha de la misma carta.
  const dups = s.cosmeticDuplicates || [];
  const dupGold = dups.reduce((n, d) => n + (d.gold || 0), 0);
  const dupGems = dups.reduce((n, d) => n + (d.gems || 0), 0);
  const gold = Math.max(0, (s.gold || 0) - dupGold);
  const gems = Math.max(0, (s.gems || 0) - dupGems);
  if (gold) tiles.push(h('div.co-sum-tile.is-gold', {}, currencyIcon('gold'), h('b', {}, `+${fmt(gold)}`), h('small', {}, 'Oro')));
  if (gems) tiles.push(h('div.co-sum-tile.is-gems', {}, currencyIcon('gems'), h('b', {}, `+${fmt(gems)}`), h('small', {}, 'Gemas')));
  const dupCards = (s.cards || []).filter((x) => x.fromDuplicate);
  // Una sola ficha por carta (si sale dos veces en el mismo cofre, se suman sus fragmentos).
  const merged = new Map();
  for (const card of (s.cards || []).filter((x) => !x.fromDuplicate)) {
    const m = merged.get(card.id);
    if (m) { m.shards += card.shards || 0; m.newCard = m.newCard || card.newCard; } else merged.set(card.id, { ...card });
  }
  for (const card of [...merged.values()].sort((a, b) => RARITIES.indexOf(c.cardsById?.[b.id]?.rarity) - RARITIES.indexOf(c.cardsById?.[a.id]?.rarity))) {
    const def = c.cardsById?.[card.id];
    tiles.push(h(`div.co-sum-card.r-${def?.rarity || 'common'}`, {},
      renderCard(def, { size: 's', level: ctx.cards?.level?.(card.id) || 1, tilt: false, isNew: card.newCard, showCost: false }),
      h('div.co-sum-shards', {}, `+${card.shards} 🧩`),
      card.newCard ? h('div.co-sum-new', {}, '¡NUEVA!') : ctx.cards?.canUpgrade?.(card.id) ? h('div.co-sum-up', {}, '⬆ ¡Mejorable!') : null));
  }
  const canUp = (s.cards || []).some((card) => ctx.cards?.canUpgrade?.(card.id));
  let dupShardIdx = 0;
  for (const it of revealItemsFromSummary(s, c)) {
    const d = c.cosmeticsById?.[it.id];
    if (!d) continue;
    let comp = null;
    if (it.duplicate) {
      const cp = it.compensation || {};
      const shardCard = cp.shards ? dupCards[dupShardIdx++] : null;
      const cardName = shardCard ? c.cardsById?.[shardCard.id]?.name : null;
      comp = h('div.co-sum-comp', {},
        cp.gold ? h('span', {}, currencyIcon('gold'), `+${fmt(cp.gold)}`) : null,
        cp.gems ? h('span', {}, currencyIcon('gems'), `+${fmt(cp.gems)}`) : null,
        shardCard ? h('span', { title: cardName || '' }, `+${shardCard.shards} 🧩 ${cardName || ''}`) : null);
    }
    tiles.push(h(`div.co-sum-tile.is-cos.r-${d.rarity}${it.duplicate ? '.is-dup' : ''}`, { style: { '--rc': RARITY_COLOR[d.rarity] } },
      cosmeticVisual(d, { size: 's', ctx }), h('small', {}, d.name), it.duplicate ? h('span.co-sum-dup', {}, 'Repetido') : h('span.co-sum-new', {}, '¡Nuevo!'), comp));
  }
  // «Abrir otro» solo con cofres LISTOS (los demás tienen que esperar su tiempo).
  const more = ctx.chests.list().filter((x) => x.uid !== st.uid && (x.status ?? 'ready') === 'ready');
  // Los premios se desplazan por encima de los botones (siempre visibles) con un aviso «⬇ Hay más abajo» si no caben.
  const scroll = h('div.co-summary-scroll', {}, h('div.co-summary-grid', {}, tiles.map((t, i) => { t.style.animationDelay = `${i * 70}ms`; return t; })));
  const moreHint = h('button.co-summary-more', { type: 'button', 'aria-label': 'Ver más premios', onclick: () => { sfx(ctx, 'tap'); scroll.scrollBy({ top: Math.max(120, scroll.clientHeight * 0.7), behavior: 'smooth' }); } }, '⬇ Hay más abajo');
  const updateMore = () => { if (!scroll.isConnected) return; moreHint.classList.toggle('is-on', scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 8); };
  scroll.addEventListener('scroll', updateMore, { passive: true });
  const panel = h('div.co-summary.panel', {},
    h('h2.co-summary-title', {}, '¡Cofre abierto!'),
    h('p.co-summary-sub', {}, st.name || st.def.name),
    scroll,
    moreHint,
    h('div.co-summary-btns', {},
      canUp ? h('button.btn.btn-green.btn-big', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('cards', { tab: 'decks', filter: 'upgradable' }, { replace: true }); } }, '⬆ Mejorar cartas') : null,
      more.length ? h('button.btn.btn-blue.btn-big', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('chestOpen', { uid: more[0].uid, returnTo: st.params.returnTo }, { replace: true }); } }, `🎁 Abrir otro (${more.length})`) : null,
      h('button.btn.btn-primary.btn-big', { onclick: () => { sfx(ctx, 'click'); leave(ctx); } }, 'Continuar')));
  st.center.appendChild(panel);
  requestAnimationFrame(updateMore);
  later(updateMore, 700); // tras la animación de entrada de las fichas
  sfx(ctx, 'victory');
}

function skipAll(ctx) {
  sfx(ctx, 'click');
  phaseSummary(ctx);
}

function leave(ctx) {
  const to = st?.params?.returnTo || 'chests';
  ctx.router.go(to, st?.params?.returnParams || {}, { replace: true });
}

function onStageTap(ctx, e) {
  if (!st || e.target.closest('button')) return;
  if (st.phase === 'drop' && st.canTap) doOpen(ctx);
  else if (st.phase === 'reveal' && st.canTap) { sfx(ctx, 'tap'); nextReveal(ctx); }
  else if (st.phase === 'reveal' && st.lastReveal?.isConnected && st.lastReveal.__skip) { st.lastReveal.__skip(); st.lastReveal = null; st.canTap = true; }
}

export default {
  id: 'chestOpen', title: 'Abrir cofre', showTopBar: false, showNav: false,
  mount(root, params = {}, ctx) {
    const entry = ctx.chests.get(params.uid);
    st = { root: null, params, timers: [], dead: false, reduced: !!ctx.store.get().settings?.reducedMotion, queue: [], canTap: false };
    if (!entry) {
      root.appendChild(h('div.co-missing.panel', {}, h('div', { style: { fontSize: '64px' } }, '🎁'), h('h2', {}, 'Este cofre ya no está'), h('p', {}, 'Puede que ya lo hayas abierto.'),
        h('button.btn.btn-primary.btn-big', { onclick: () => ctx.router.go('chests', {}, { replace: true }) }, 'Ver mis cofres')));
      return;
    }
    // Un cofre que aún no ha terminado su tiempo no se puede abrir aquí: se vuelve a la cofrera.
    if (entry.status && entry.status !== 'ready') {
      const d = entry.def || {};
      root.appendChild(h('div.co-missing.panel', {}, h('div', { style: { fontSize: '64px' } }, '⏳'), h('h2', {}, '¡Este cofre todavía no está listo!'),
        h('p', {}, `${d.name || 'El cofre'} necesita un poco más de tiempo. Puedes esperar o terminarlo ya con gemas.`),
        h('button.btn.btn-primary.btn-big', { onclick: () => ctx.router.go('chests', { uid: entry.uid }, { replace: true }) }, 'Ver mis cofres')));
      return;
    }
    st.uid = entry.uid;
    st.def = entry.def || { name: 'Cofre', color: '#a1887f', rarity: 'common' };
    st.name = chestDisplayName(entry, st.def);
    // Precarga la imagen del cofre abierto para cambiarla sin parpadeo al abrir.
    const openSrc = openImage(st.def.image);
    if (openSrc) { st.openPre = new Image(); st.openPre.src = openSrc; }
    st.center = h('div.co-center');
    st.reveal = h('div.co-reveal');
    st.hint = h('div.co-hint');
    st.counter = h('div.co-counter.is-hidden');
    st.skip = h('button.btn.btn-small.co-skip.is-hidden', { onclick: () => skipAll(ctx) }, 'Saltar ⏭');
    st.root = h('div.co-stage', { style: { '--cc': st.def.color || '#a1887f', '--rc': RARITY_COLOR[st.def.rarity] || RARITY_COLOR.common }, onclick: (e) => onStageTap(ctx, e) },
      h('div.co-bg'), h('div.co-rays'), h('div.co-stars'),
      h('div.co-top', {}, h('button.co-close', { 'aria-label': 'Salir', onclick: () => { sfx(ctx, 'click'); if (st.phase === 'opening') return; if (st.phase === 'reveal') phaseSummary(ctx); else leave(ctx); } }, '✕'),
        h('div.co-title', {}, st.name), st.counter, st.skip),
      st.center, st.reveal, st.hint);
    root.appendChild(st.root);
    if (st.def.mathLock && !solvedLocks.has(st.uid)) phaseLock(ctx);
    else phaseDrop(ctx);
  },
  unmount() {
    if (st) { st.dead = true; st.timers.forEach(clearTimeout); }
    st = null;
  },
};
