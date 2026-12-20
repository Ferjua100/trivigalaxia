// TriviGalaxia — indicadores de estado de partida y de perfil: racha/combo con llama, vidas,
// estrellas, insignia de liga, rareza, insignias de aviso, chips y botón de comodín.
//
//   import { ComboMeter, Hearts, Stars, LeagueBadge, RarityTag, Badge, Chip, PowerupButton } from '/js/ui/index.js';
//   const combo = ComboMeter();  combo.set(4);            // la llama se enciende a partir de SCORING.comboStart y crece
//   const vidas = Hearts({ max: 3, value: 3 });  vidas.set(2);   // anima el corazón que se rompe
//   const st = Stars({ value: 0, size: '4rem', arc: true });  await st.reveal(3);   // aparecen una a una con sonido
//   LeagueBadge({ league: 'oro', trophies: 640, showName: true })
//   RarityTag('epico') · Badge({ count: 3 }) · Badge({ text: 'NUEVO', variant: 'new' }) · Badge({ dot: true })
//   PowerupButton({ id: 'fifty', count: 2, onUse })       // datos de POWERUPS (shared/constants.js)

import { h, s, animate, wait, reducedMotion, fmtNumber } from '../core/dom.js';
import { safeArt } from '../core/art.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import { SCORING, LEAGUES, leagueFor, POWERUPS } from '/shared/constants.js';
import { RARITIES } from '/shared/catalog.js';
import { glyph, iconNode } from './glyphs.js';

/**
 * Indicador de racha de aciertos con llama que crece.
 * o: { value=0, label='Racha', showBonus=true }
 * Métodos: set(n, { sound=true }) , value
 */
export function ComboMeter(o = {}) {
  let value = 0;
  const num = h('span.combo__num', '0');
  const bonus = h('span.combo__bonus'); bonus.hidden = true;
  const el = h('div.combo', { class: o.class, role: 'status', aria: { label: 'Racha de aciertos: 0' } },
    h('span.combo__flame', { aria: { hidden: 'true' } }, glyph('flame')),
    h('span.combo__body', num, h('span.combo__label', o.label ?? 'Racha')), bonus);
  el.set = (n, { sound = true } = {}) => {
    n = Math.max(0, n | 0);
    const prev = value; value = n;
    const lit = n >= SCORING.comboStart;
    const steps = Math.max(0, n - SCORING.comboStart + 1);
    const heat = Math.min(1, steps / 6);
    el.style.setProperty('--heat', lit ? String(0.25 + heat * 0.75) : '0');
    el.classList.toggle('is-lit', lit);
    num.textContent = String(n);
    el.setAttribute('aria-label', `Racha de aciertos: ${n}`);
    const pct = Math.round(Math.min(SCORING.comboMax, steps * SCORING.comboStep) * 100);
    bonus.hidden = !(lit && o.showBonus !== false);
    bonus.textContent = `+${pct} %`;
    if (n > prev) {
      el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump');
      if (lit && sound) { sfx.play('combo', { level: steps }); if (steps === 1 || steps % 3 === 0) particles.sparks(el.firstChild, { color: '#FF8A1F', count: 14 }); }
    } else if (n < prev && prev >= SCORING.comboStart && !reducedMotion()) {
      animate(el, [{ transform: 'none' }, { transform: 'translateY(4px) scale(.92)' }, { transform: 'none' }], { duration: 300, fill: 'none' });
    }
    return el;
  };
  Object.defineProperty(el, 'value', { get: () => value });
  el.set(o.value ?? 0, { sound: false });
  return el;
}

/**
 * Corazones de vidas. o: { max=3, value=max, size ('2.1rem') }
 * Métodos: set(n, { sound=true }) (anima pérdida o ganancia), value
 */
export function Hearts(o = {}) {
  const max = o.max ?? 3;
  let value = Math.min(max, o.value ?? max);
  const hs = Array.from({ length: max }, () => h('span.hearts__h', glyph('heartEmpty'), glyph('heart', { class: 'hearts__full' })));
  const el = h('div.hearts', { class: o.class, role: 'status', style: o.size ? { '--size': o.size } : null }, hs);
  const paint = () => {
    hs.forEach((x, i) => x.classList.toggle('is-empty', i >= value));
    el.classList.toggle('is-low', value === 1);
    el.setAttribute('aria-label', `Vidas: ${value} de ${max}`);
  };
  el.set = (n, { sound = true } = {}) => {
    n = Math.max(0, Math.min(max, n | 0));
    const prev = value; value = n;
    if (n < prev) {
      for (let i = n; i < prev; i++) {
        const x = hs[i]; x.classList.add('is-breaking');
        if (!reducedMotion()) particles.sparks(x, { color: '#FF5B77', count: 10, power: 0.8 });
        setTimeout(() => { x.classList.remove('is-breaking'); x.classList.add('is-empty'); }, 560);
      }
      if (sound) sfx.play('heartLose');
      el.classList.toggle('is-low', value === 1); el.setAttribute('aria-label', `Vidas: ${value} de ${max}`);
    } else {
      paint();
      for (let i = prev; i < n; i++) { hs[i].classList.remove('is-gain'); void hs[i].offsetWidth; hs[i].classList.add('is-gain'); }
      if (n > prev && sound) sfx.play('pop');
    }
    return el;
  };
  Object.defineProperty(el, 'value', { get: () => value });
  paint();
  return el;
}

/**
 * Estrellas 0-3 (o `max`). o: { value=0, max=3, size ('3rem'), arc=false (la del centro más alta y grande) }
 * Métodos: set(n) (sin animar), reveal(n, { sound=true, interval=420, burst=true }) → Promise (una a una), value
 */
export function Stars(o = {}) {
  const max = o.max ?? 3;
  let value = 0;
  const ss = Array.from({ length: max }, () => h('span.stars__s', glyph('starEmpty', { class: 'stars__empty' }), glyph('star', { class: 'stars__full' })));
  const el = h('div', { class: ['stars', { 'stars--arc': o.arc }, o.class], role: 'img', style: o.size ? { '--size': o.size } : null }, ss);
  const label = () => el.setAttribute('aria-label', `${value} de ${max} estrellas`);
  el.set = (n) => { value = Math.max(0, Math.min(max, n | 0)); ss.forEach((x, i) => { x.classList.remove('is-pop'); x.classList.toggle('is-on', i < value); }); label(); return el; };
  el.reveal = async (n, { sound = true, interval = 420, burst = true } = {}) => {
    n = Math.max(0, Math.min(max, n | 0));
    el.set(0); value = n; label();
    if (reducedMotion()) { el.set(n); return; }
    for (let i = 0; i < n; i++) {
      await wait(i === 0 ? 150 : interval);
      if (!el.isConnected) { el.set(n); return; }
      ss[i].classList.add('is-on', 'is-pop');
      if (sound) sfx.play('star', { index: Math.min(2, i) });
      if (burst) particles.starBurst(ss[i], { count: i === max - 1 ? 16 : 8, power: i === max - 1 ? 1.1 : 0.7 });
    }
    await wait(450);
  };
  Object.defineProperty(el, 'value', { get: () => value });
  el.set(o.value ?? 0);
  return el;
}

/**
 * Insignia de liga (escudo con el color de la liga).
 * o: { league: id | objeto de LEAGUES (o se deduce de trophies), trophies, size ('3.4rem'), showName=false,
 *      animated=false (la copa brilla), shield=false (true = escudo plano en vez de la copa ilustrada) }
 */
export function LeagueBadge(o = {}) {
  const L = typeof o.league === 'object' && o.league ? o.league : (LEAGUES.find((l) => l.id === o.league) ?? leagueFor(o.trophies ?? 0));
  const shield = s('svg', { viewBox: '0 0 60 68', 'aria-hidden': 'true' },
    s('path', { d: 'M30 3l24 7v24c0 15-10 25-24 31C16 59 6 49 6 34V10z', fill: 'rgba(3,5,25,.4)', transform: 'translate(0 3)' }),
    s('path', { d: 'M30 3l24 7v24c0 15-10 25-24 31C16 59 6 49 6 34V10z', fill: L.color, stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('path', { d: 'M30 3l24 7v20H6V10z', fill: 'rgba(255,255,255,.28)' }),
    s('path', { d: 'M30 9.5l18 5.2v19.800c0 11.500-7.300 19.500-18 24.500-10.700-5-18-13-18-24.500V14.700z'.replace(/(\.\d)00/g, '$1'), fill: 'none', stroke: 'rgba(3,5,25,.25)', 'stroke-width': 2 }));
  const trophy = o.shield ? null : safeArt('trophyEl', L.id, { size: null, animated: !!o.animated });
  return h('div.league', { class: o.class, style: { '--lc': L.color, ...(o.size ? { '--size': o.size } : {}) }, role: 'img', aria: { label: `Liga ${L.name}${o.trophies != null ? `, ${fmtNumber(o.trophies)} trofeos` : ''}` } },
    trophy ? h('span.league__trophy', trophy) : h('span.league__shield', shield, h('span.league__icon.emoji', L.icon)),
    o.showName ? h('span.league__text', h('span.league__name', `Liga ${L.name}`), o.trophies != null ? h('span.league__trophies', `${fmtNumber(o.trophies)} trofeos`) : null) : null);
}

/** Etiqueta de rareza: RarityTag('comun'|'raro'|'epico'|'legendario') */
export function RarityTag(rarity) {
  const R = RARITIES[rarity] ?? RARITIES.comun;
  return h('span', { class: ['rarity', `rarity--${R.id}`] }, R.name);
}

/**
 * Insignia: contador de avisos, «NUEVO» o punto.
 * o: { count (0 la oculta; >99 → '99+'), text, dot, variant: 'alert' (rojo, def.) | 'new' (verde) | 'accent' }
 * Métodos: set(count)
 */
export function Badge(o = {}) {
  const variant = o.variant ?? (o.text && o.count == null ? 'new' : 'alert');
  const el = h('span', { class: ['badge', { 'badge--dot': o.dot, 'badge--new': variant === 'new', 'badge--accent': variant === 'accent' }, o.class] });
  el.set = (c) => {
    if (o.dot) { el.hidden = c === 0; el.setAttribute('aria-label', 'Hay novedades'); return el; }
    if (typeof c === 'number') { el.hidden = c <= 0; el.textContent = c > 99 ? '99+' : String(c); el.setAttribute('aria-label', `${c} avisos`); }
    else { el.hidden = !c; el.textContent = c ?? ''; }
    el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop');
    return el;
  };
  el.set(o.dot ? 1 : (o.count ?? o.text ?? 0));
  el.classList.remove('is-pop');
  return el;
}

/** Etiqueta pequeña: Chip({ icon, label, variant: 'accent'|'ok'|'bad'|'info' }) */
export function Chip(o = {}) {
  if (typeof o === 'string') o = { label: o };
  return h('span', { class: ['chip', o.variant ? `chip--${o.variant}` : null, o.class] }, o.icon ? iconNode(o.icon) : null, o.label ?? '');
}

/**
 * Botón de comodín para el HUD de partida.
 * o: { id (clave de POWERUPS) | { name, icon, desc }, count, onUse(id), disabled, icon (nodo propio) }
 * Métodos: setCount(n), setDisabled(bool), setActive(bool), use() (animación de uso)
 */
// nombre del icono en /js/art/icons.js (si el arte está cargado se usa; si no, el emoji de POWERUPS)
const POWERUP_ART = { fifty: '50-50', freeze: 'copo', double: 'x2', shield: 'escudo', skip: 'saltar' };

export function PowerupButton(o = {}) {
  const P = (typeof o.id === 'string' ? POWERUPS[o.id] : null) ?? { id: o.id, name: o.name ?? '', icon: o.icon ?? 'regalo', desc: o.desc ?? '' };
  let count = o.count ?? 0;
  const badge = Badge({ count, variant: 'accent' });
  const el = h('button.powerup', { type: 'button', class: o.class, title: P.desc, aria: { label: `${P.name}: ${P.desc} Tienes ${count}.` } },
    h('span.powerup__icon', o.icon instanceof Node ? o.icon : (safeArt('icon', POWERUP_ART[P.id], { size: null }) ?? iconNode(P.icon))), h('span.powerup__name', P.name), h('span.powerup__count', badge));
  const sync = () => { el.disabled = !!o.disabled || count <= 0; el.setAttribute('aria-label', `${P.name}: ${P.desc} Tienes ${count}.`); };
  el.setCount = (n) => { count = Math.max(0, n | 0); badge.set(count); sync(); return el; };
  el.setDisabled = (v) => { o.disabled = !!v; sync(); return el; };
  el.setActive = (v) => { el.classList.toggle('is-active', !!v); return el; };
  el.use = () => { el.classList.remove('is-used'); void el.offsetWidth; el.classList.add('is-used'); sfx.play(P.id === 'freeze' ? 'freeze' : P.id === 'shield' ? 'shield' : 'powerup'); particles.sparks(el, { count: 16 }); return el; };
  el.addEventListener('click', () => { if (!el.disabled) o.onUse?.(P.id); });
  sync();
  return el;
}
