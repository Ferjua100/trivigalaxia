// TriviGalaxia — ESCALERA ESTELAR · la escalera de 15 peldaños (docs/ESCALERA.md §4.12).
//
//   const ladder = LadderPanel({ table: 2, step: 6, question: 7 });      // entera: 15 arriba, 1 abajo, la nave en el peldaño superado
//   ladder.update(game.ladder)                    // pone al día peldaños, premios y «te llevas seguro…»
//   await ladder.climbTo(7)                       // la nave sube (sin animación con «menos movimiento»)
//   await ladder.fallTo(5)                        // baja a la estación (o a la salida, 0)
//   const bar = LadderBar({ onOpen })             // plegada (móvil y tableta de pie): «Peldaño 6 · llevas 32 · ahora 40 · estación 25»
//   bar.update(game.ladder)
//   LadderMini({ table, step, finalStep, outcome })   // en pequeño, para los resultados
//
// Es un dibujo propio del juego: una escalera de nave espacial, con dos estaciones y una estrella arriba. Nada depende solo del
// color: cada peldaño lleva su número y su premio, los superados una marca, y el de ahora la palabra «ahora».

import { h, animate, reducedMotion, fmtNumber } from '/js/core/dom.js';
import { glyph } from '/js/ui/glyphs.js';
import { coinEl } from '/js/art/index.js';
import { rungEl, stationEl, summitEl, climberEl } from '/js/art/escalera.js';
import { LADDER, ladderCoins, ladderSafeStep } from '/shared/constants.js';
import { barParts, barLabel, rungLabel, safeShort, safeLine, isStation, isSummit, coinsText } from './textos.js';

const STEPS = LADDER.steps;

/** Estado de un peldaño: superado, el de ahora, perdido (se llegó y se cayó) o pendiente. */
function rungState(n, { step, question, outcome, finalStep }) {
  if (outcome === 'fell') return n <= (finalStep ?? 0) ? 'done' : n <= step ? 'lost' : n === step + 1 ? 'missed' : 'todo';
  if (n <= step) return 'done';
  if (question != null && n === question) return 'now';
  return 'todo';
}

/**
 * La escalera entera.
 * o: { table, step, question, outcome, finalStep, coinsLeftToday, safeStep, safeCoins, animated = true, class }
 */
export function LadderPanel(o = {}) {
  let L = { table: 1, step: 0, question: 1, outcome: null, finalStep: null, ...o };
  let at = L.outcome === 'fell' ? (L.finalStep ?? 0) : L.step;          // peldaño en el que está la nave
  const rungs = new Map();
  const list = h('ol.esc-rungs', { reversed: true, aria: { label: `La escalera: ${STEPS} peldaños` } });
  for (let n = STEPS; n >= 1; n--) {
    // cada peldaño lleva su dibujo: plataforma, estación o cima. `lit` (y `current`) cambian el dibujo, no solo el color: se redibuja
    const draw = isSummit(n) ? summitEl : isStation(n) ? stationEl : rungEl;
    const art = h('span.esc-rung__art', { aria: { hidden: 'true' } }, draw({ size: null }));
    const coins = h('span.esc-rung__coins.t-num');
    const tag = h('span.esc-rung__tag', { aria: { hidden: 'true' } });
    const sr = h('span.sr-only');
    const li = h('li.esc-rung', { class: { 'esc-rung--station': isStation(n), 'esc-rung--summit': isSummit(n) }, dataset: { step: String(n) } },
      h('span.esc-rung__n.t-num', { aria: { hidden: 'true' } }, String(n)),
      art,
      tag,
      h('span.esc-rung__prize', { aria: { hidden: 'true' } }, coins, h('span.esc-rung__coin', coinEl({ size: null }))),
      h('span.esc-rung__mark', { aria: { hidden: 'true' } }, glyph('check')),
      sr);
    rungs.set(n, { li, coins, tag, sr, art, draw, look: '' });
    list.append(li);
  }
  const base = h('li.esc-rung.esc-rung--base', { dataset: { step: '0' }, aria: { hidden: 'true' } }, h('span.esc-rung__tag', 'Salida'));
  list.append(base);
  const ship = h('span.esc-ship', { aria: { hidden: 'true' } }, climberEl({ size: null, animated: o.animated !== false }));
  const safe = h('p.esc-ladder__safe', { role: 'status' });
  const rail = h('div.esc-ladder__rail', list, ship);
  const el = h('div', { class: ['esc-ladder', o.class] }, rail, safe);

  function paint() {
    const tbl = LADDER.coins[L.table] ?? LADDER.coins[1];
    for (const [n, r] of rungs) {
      const st = rungState(n, L);
      r.li.dataset.state = st;
      r.coins.textContent = fmtNumber(tbl[n - 1]);
      r.tag.textContent = st === 'now' ? 'ahora' : isSummit(n) ? 'La cima' : isStation(n) ? 'Estación' : '';
      r.sr.textContent = rungLabel(n, tbl[n - 1], st);
      const lit = st === 'done', current = st === 'now';
      const look = `${lit ? 'lit' : ''}${current ? 'now' : ''}`;
      if (r.look !== look) { r.look = look; r.art.replaceChildren(r.draw({ size: null, lit, current, animated: lit && r.draw !== rungEl && o.animated !== false })); }
    }
    el.dataset.at = String(at);
    const info = { safeStep: L.safeStep ?? ladderSafeStep(L.step), safeCoins: L.safeCoins ?? ladderCoins(L.table, L.safeStep ?? ladderSafeStep(L.step)) };
    if (L.outcome) { safe.hidden = true; }
    else { safe.hidden = false; safe.textContent = safeShort({ ...L, ...info }); safe.title = safeLine({ ...L, ...info }); safe.classList.toggle('is-safe', info.safeStep > 0); }
  }
  /** Coloca la nave a la altura de su peldaño. */
  function place() {
    const target = at > 0 ? rungs.get(Math.min(STEPS, at))?.li : base;
    if (!target || !rail.isConnected) return;
    const y = target.offsetTop + target.offsetHeight / 2;
    ship.style.setProperty('--esc-y', `${Math.round(y)}px`);
  }
  async function moveTo(n, { fall = false } = {}) {
    const from = at;
    at = Math.max(0, Math.min(STEPS, n));
    el.dataset.at = String(at);
    const before = ship.getBoundingClientRect().top;
    place();
    if (reducedMotion() || !ship.isConnected || from === at) return;
    const dy = before - ship.getBoundingClientRect().top;
    const a = animate(ship, fall
      ? [{ transform: `translateY(${dy}px) rotate(0deg)` }, { transform: `translateY(${dy * .55}px) rotate(-9deg)`, offset: .45 }, { transform: 'translateY(0) rotate(0deg)' }]
      : [{ transform: `translateY(${dy}px) scale(1)` }, { transform: `translateY(${dy * .1}px) scale(1.18)`, offset: .7 }, { transform: 'translateY(0) scale(1)' }],
    { duration: fall ? Math.min(1500, 600 + Math.abs(from - at) * 110) : 620, easing: fall ? 'in-out' : 'spring', fill: 'none' });
    const li = rungs.get(at)?.li;
    if (li && !fall) animate(li, [{ transform: 'scale(1)' }, { transform: 'scale(1.06)', offset: .4 }, { transform: 'scale(1)' }], { duration: 520, easing: 'out', fill: 'none' });
    try { await a.finished; } catch { /* cancelada al salir */ }
  }

  el.update = (next = {}) => {
    L = { ...L, ...next };
    if (L.outcome === 'fell') at = L.finalStep ?? ladderSafeStep(L.step);
    else at = L.step;
    paint(); place();
    return el;
  };
  /** Solo los datos (peldaños encendidos y textos), sin mover la nave: para animarla después con climbTo / fallTo. */
  el.set = (next = {}) => { L = { ...L, ...next }; paint(); return el; };
  el.climbTo = (n) => moveTo(n);
  el.fallTo = (n) => moveTo(n, { fall: true });
  el.place = place;
  Object.defineProperty(el, 'at', { get: () => at });

  if (typeof ResizeObserver === 'function') new ResizeObserver(() => place()).observe(rail);
  paint();
  requestAnimationFrame(place);
  return el;
}

/**
 * La escalera plegada en una barra (móvil y tableta de pie). Es un botón: al tocarlo se abre la escalera entera.
 * o: { onOpen() }
 */
export function LadderBar(o = {}) {
  const parts = h('span.esc-bar__parts');
  const el = h('button.esc-bar', { type: 'button', aria: { haspopup: 'dialog' }, 'on:click': () => o.onOpen?.() },
    h('span.esc-bar__ship', { aria: { hidden: 'true' } }, climberEl({ size: null, animated: false })),
    parts,
    h('span.esc-bar__more', { aria: { hidden: 'true' } }, glyph('up')));
  el.update = (L) => {
    parts.replaceChildren(...barParts(L).map((p) => h('span.esc-bar__part', { dataset: { key: p.key }, aria: { hidden: 'true' } }, h('span.esc-bar__label', p.label), ' ', h('b.t-num', p.value))));
    el.setAttribute('aria-label', barLabel(L));
    return el;
  };
  return el;
}

/**
 * La escalera en pequeño para los resultados: 15 casillas en fila, con las estaciones y la cima marcadas, hasta dónde se llegó
 * y con qué peldaño se cobra. Solo dibujo: el texto que lo cuenta va al lado.
 * o: { table, step, finalStep, outcome }
 */
export function LadderMini(o = {}) {
  const step = o.step ?? 0, final = o.finalStep ?? step;
  const cells = Array.from({ length: STEPS }, (_, i) => {
    const n = i + 1;
    const state = n <= final ? 'done' : n <= step ? 'lost' : (o.outcome === 'fell' && n === step + 1) ? 'missed' : 'todo';
    return h('li.esc-mini__cell', { class: { 'is-station': isStation(n), 'is-summit': isSummit(n), 'is-final': n === final && final > 0 }, dataset: { state } },
      isSummit(n) ? summitEl({ size: null, lit: state === 'done' }) : isStation(n) ? stationEl({ size: null, lit: state === 'done' }) : h('span.t-num', String(n)));
  });
  const tbl = LADDER.coins[o.table] ?? LADDER.coins[1];
  const text = final > 0 ? `Escalera: ${step === final ? `peldaño ${final}` : `llegaste al peldaño ${step} y cobras el ${final}`}, ${coinsText(tbl[final - 1])}.` : `Escalera: llegaste al peldaño ${step}.`;
  return h('div.esc-mini', { role: 'img', aria: { label: text } }, h('ol.esc-mini__cells', { aria: { hidden: 'true' } }, cells));
}
