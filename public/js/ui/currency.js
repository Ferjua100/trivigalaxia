// TriviGalaxia — contadores de monedas, gemas, trofeos, estrellas y días que se ha venido, con animación de
// incremento y punto de destino para las «monedas voladoras».
//
//   import { Currency, CoinCounter, GemCounter, Price } from '/js/ui/index.js';
//   const coins = CoinCounter({ value: 320, onClick: () => navigate('/tienda') });   // con «+» verde
//   coins.setValue(470);                       // cuenta hacia arriba con «boing»
//   coins.add(50);                             // suma (anima)
//   await coins.collect(botonEl, 150);         // vuelan monedas desde botonEl al contador y va sumando
//   coins.target                               // nodo del icono: destino para particles.flyCoins()
//   Price({ kind: 'gem', amount: 15 })         // «💎 15» para botones y tarjetas de tienda

import { h, countUp, fmtNumber, fmtCompact, animate } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import { glyph, iconNode } from './glyphs.js';

const KINDS = {
  coin: { glyph: 'coin', label: 'Monedas', sound: 'coin', sprite: 'coin' },
  gem: { glyph: 'gem', label: 'Gemas', sound: 'gem', sprite: 'gem' },
  trophy: { glyph: 'trophy', label: 'Trofeos', sound: 'coin', sprite: 'star' },
  star: { glyph: 'star', label: 'Estrellas', sound: 'star', sprite: 'star' },
  streak: { glyph: 'calendario', label: 'Días que has venido', sound: 'combo', sprite: 'star' },
  xp: { glyph: 'bolt', label: 'Experiencia', sound: 'xp', sprite: 'xp' },
};

/**
 * Contador genérico.
 * o: { kind: 'coin'|'gem'|'trophy'|'star'|'streak'|'xp', value=0, size: 'sm'|'md'|'lg', plain (sin cápsula),
 *      onClick (lo convierte en botón y muestra el «+» si plus !== false), href, plus, compact (12,5 k), icon (nodo propio), label }
 * Métodos: setValue(n, { animate=true, sound=false }), add(n, opts), collect(from, amount, { count }) → Promise, bump(), value, target
 */
export function Currency(o = {}) {
  const kind = KINDS[o.kind] ? o.kind : 'coin';
  const K = KINDS[kind];
  const fmt = o.compact ? fmtCompact : fmtNumber;
  let value = Math.round(o.value ?? 0);
  let shown = value;
  const icon = h('span.currency__icon', iconNode(o.icon ?? K.glyph));
  const val = h('span.currency__value', fmt(value));
  const interactive = !!(o.onClick || o.href);
  const el = h(o.href ? 'a' : (interactive ? 'button' : 'div'), {
    class: ['currency', `currency--${kind}`, o.size && o.size !== 'md' ? `currency--${o.size}` : null, { 'currency--plain': o.plain }, o.class],
    href: o.href, type: interactive && !o.href ? 'button' : undefined,
    role: interactive ? undefined : 'status',
    aria: { label: `${o.label ?? K.label}: ${fmtNumber(value)}` },
  }, icon, val, interactive && o.plus !== false ? h('span.currency__plus', { aria: { hidden: 'true' } }, glyph('plus')) : null);
  if (interactive) el.addEventListener('click', (ev) => { sfx.play('click'); o.onClick?.(ev); });

  el.bump = () => {
    animate(icon, [{ transform: 'scale(1)' }, { transform: 'scale(1.35) rotate(-10deg)', offset: 0.3 }, { transform: 'scale(.92) rotate(4deg)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 380, fill: 'none' });
    el.classList.remove('is-gain'); void el.offsetWidth; el.classList.add('is-gain');
    return el;
  };
  el.setValue = (n, { animate: anim = true, sound = false, ms } = {}) => {
    n = Math.round(Number(n) || 0);
    const from = shown; value = n; shown = n;
    el.setAttribute('aria-label', `${o.label ?? K.label}: ${fmtNumber(n)}`);
    if (!anim || from === n) { val.textContent = fmt(n); return Promise.resolve(); }
    if (n > from) el.bump();
    if (sound) sfx.play(K.sound);
    return countUp(val, from, n, ms ?? Math.min(1200, 300 + Math.abs(n - from) * 4), { format: fmt });
  };
  el.add = (n, opts) => el.setValue(value + n, opts);
  /** Vuelan `count` fichas desde `from` hasta el icono; el número sube a cada llegada. */
  el.collect = (from, amount, { count } = {}) => {
    const total = Math.round(amount);
    if (total <= 0) return Promise.resolve();
    const n = count ?? Math.max(3, Math.min(14, Math.round(Math.sqrt(total) * 0.9)));
    const start = value; value = start + total;
    el.setAttribute('aria-label', `${o.label ?? K.label}: ${fmtNumber(value)}`);
    let arrived = 0;
    return particles.flyCoins(from, icon, {
      count: n, kind: K.sprite,
      onArrive: () => {
        arrived++;
        shown = Math.round(start + (total * arrived) / n);
        val.textContent = fmt(shown);
        if (arrived === 1 || arrived % 2 === 0 || arrived === n) { sfx.play(K.sound, { pitch: Math.min(4, Math.floor(arrived / 3)) }); el.bump(); }
      },
    }).then(() => { shown = value; val.textContent = fmt(value); });
  };
  Object.defineProperty(el, 'value', { get: () => value });
  el.target = icon;
  return el;
}

export const CoinCounter = (o = {}) => Currency({ ...o, kind: 'coin' });
export const GemCounter = (o = {}) => Currency({ ...o, kind: 'gem' });

/**
 * Precio en línea para botones y tarjetas: Price({ kind: 'coin'|'gem', amount, old (precio tachado), short (no te llega) })
 */
export function Price(o = {}) {
  const K = KINDS[o.kind] ?? KINDS.coin;
  return h('span', { class: ['price', { 'is-short': o.short }], aria: { label: `${fmtNumber(o.amount)} ${K.label.toLowerCase()}` } },
    glyph(K.glyph), o.old != null ? h('span.price.price--old', fmtNumber(o.old)) : null, h('span', fmtNumber(o.amount)));
}
