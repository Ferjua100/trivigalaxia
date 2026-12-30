// TriviGalaxia — piezas de la pantalla de partida: cabecera (HUD), progreso por preguntas, marcador y veredicto.
//
//   import { GameLayout, GameHud, QuestionProgress, ScoreCounter, PowerupBar, showVerdict } from '/js/ui/index.js';
//
//   const progress = QuestionProgress({ total: 10, index: 3, results: [true, true, false] });
//   const score = ScoreCounter({ value: 2450 });
//   const hud = GameHud({ left: [pausa, progress], center: ring, right: [combo, score] });
//   ...al corregir:  progress.mark(3, true);  score.add(150, { from: boton });  showVerdict(true, { points: 150, bonus: '¡Racha ×4!' });
//
// Maqueta de referencia: #/dev/maqueta-partida (public/js/views/dev-maqueta-partida.js).

import { h, animate, reducedMotion, fmtNumber, fmtSigned, countUp, centerOf, wait } from '../core/dom.js';
import { particles } from '../fx/particles.js';
import { isNewFormat } from '/shared/formats.js';
import { isHands } from '/shared/hands.js';
import { glyph, iconNode } from './glyphs.js';

/* ------------------------------------------------------------------ */
/* Progreso por preguntas                                              */
/* ------------------------------------------------------------------ */

/**
 * Tira de progreso de la partida: una pastilla por pregunta (verde = acertada, rosa = fallada, dorada y latiendo = actual).
 * o: { total = 10, index = 0 (pregunta actual, base 0), results: [true|false|null|'done'...] ('done' = contestada en otro rato, en gris), label = true (muestra «4 / 10»), class }
 * Métodos: mark(i, ok), setCurrent(i), reset({ total, index, results }), index, total
 */
export function QuestionProgress(o = {}) {
  let total = o.total ?? 10, index = o.index ?? 0, results = [...(o.results ?? [])];
  const track = h('div.qprog__track', { aria: { hidden: 'true' } });
  const num = h('b');
  const count = h('span.qprog__count', { aria: { hidden: 'true' } }, num, h('span'));
  const el = h('div', { class: ['qprog', o.class], role: 'progressbar', aria: { valuemin: 1, label: 'Progreso de la partida' } }, o.label === false ? null : count, track);
  function build() {
    track.replaceChildren(...Array.from({ length: total }, () => h('i.qprog__seg')));
    track.classList.toggle('qprog__track--dense', total > 14);
    sync();
  }
  function sync() {
    [...track.children].forEach((seg, i) => {
      seg.className = `qprog__seg${results[i] === true ? ' is-ok' : results[i] === false ? ' is-bad' : results[i] === 'done' ? ' is-done' : i === index ? ' is-current' : ''}`;
    });
    num.textContent = String(Math.min(total, index + 1));
    count.lastChild.textContent = ` / ${total}`;
    el.setAttribute('aria-valuemax', String(total));
    el.setAttribute('aria-valuenow', String(Math.min(total, index + 1)));
    el.setAttribute('aria-valuetext', `Pregunta ${Math.min(total, index + 1)} de ${total}`);
  }
  el.mark = (i, ok) => {
    results[i] = !!ok; sync();
    const seg = track.children[i];
    if (seg) animate(seg, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(2.1)', offset: .35 }, { transform: 'scaleY(1)' }], { duration: 420, easing: 'out', fill: 'none' });
    return el;
  };
  el.setCurrent = (i) => { index = i; sync(); return el; };
  el.reset = (n = {}) => { total = n.total ?? total; index = n.index ?? 0; results = [...(n.results ?? [])]; build(); return el; };
  Object.defineProperties(el, { index: { get: () => index }, total: { get: () => total }, results: { get: () => [...results] } });
  build();
  return el;
}

/* ------------------------------------------------------------------ */
/* Marcador                                                            */
/* ------------------------------------------------------------------ */

/**
 * Marcador de puntos del HUD: cifra grande que cuenta hacia arriba y da un bote al sumar.
 * o: { value = 0, label = 'Puntos', icon = 'star' (glifo | nombre de icono | nodo), class }
 * Métodos: set(n, { animate = true }), add(n, { from (elemento u {x,y}: salen estrellas volando hasta el marcador) }) → Promise,
 *          value, target (nodo destino para particles.flyCoins)
 */
export function ScoreCounter(o = {}) {
  let value = Math.round(o.value ?? 0);
  const icon = h('span.score__icon', { aria: { hidden: 'true' } }, iconNode(o.icon ?? 'star'));
  const num = h('span.score__value', fmtNumber(value));
  const label = o.label ?? 'Puntos';
  const el = h('div', { class: ['score', o.class], role: 'status', aria: { label: `${label}: ${fmtNumber(value)}` } }, icon, h('span.score__text', num, h('span.score__label', { aria: { hidden: 'true' } }, label)));
  el.set = (n, { animate: anim = true } = {}) => {
    n = Math.round(Number(n) || 0);
    const from = value; value = n;
    el.setAttribute('aria-label', `${label}: ${fmtNumber(n)}`);
    if (!anim || from === n) { num.textContent = fmtNumber(n); return Promise.resolve(); }
    if (n > from) {
      animate(icon, [{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(1.5) rotate(-18deg)', offset: .3 }, { transform: 'scale(.9) rotate(6deg)', offset: .62 }, { transform: 'scale(1) rotate(0)' }], { duration: 460, fill: 'none' });
      el.classList.remove('is-gain'); void el.offsetWidth; el.classList.add('is-gain');
    }
    return countUp(num, from, n, Math.min(900, 260 + Math.abs(n - from) * 2));
  };
  el.add = async (n, { from = null } = {}) => {
    if (from && !reducedMotion()) await particles.flyCoins(from, icon, { count: Math.max(3, Math.min(8, Math.round(n / 40))), kind: 'star', size: 24, duration: .55 });
    return el.set(value + n);
  };
  Object.defineProperty(el, 'value', { get: () => value });
  el.target = icon;
  return el;
}

/* ------------------------------------------------------------------ */
/* Cabecera de partida                                                 */
/* ------------------------------------------------------------------ */

/**
 * Cabecera (HUD) de una partida: tres zonas sobre una barra translúcida. El centro (temporizador) sobresale por abajo.
 * o: { left: [nodos] (pausa/salir + QuestionProgress), center: nodo (TimerRing), right: [nodos] (ComboMeter, Hearts, ScoreCounter), class }
 * Propiedades: .left, .center, .right (contenedores, por si hay que añadir o cambiar piezas)
 */
export function GameHud(o = {}) {
  const left = h('div.ghud__left', o.left ?? null);
  const center = h('div.ghud__center', o.center ?? null);
  const right = h('div.ghud__right', o.right ?? null);
  const el = h('header', { class: ['ghud', o.class], aria: { label: 'Marcador de la partida' } }, left, center, right);
  el.left = left; el.center = center; el.right = right;
  return el;
}

/** Marca una pantalla de juego según lleve imagen la pregunta (has-qimg) o las respuestas (has-oimg), o sea de unir, ordenar, escribir, tocar el mapa, poner el reloj o pagar (has-format; is-hands, las dos últimas) o lleve sonido (has-sound). */
export function setMedia(el, q) {
  el.classList.toggle('has-format', isNewFormat(q?.t));
  if (isNewFormat(q?.t)) el.dataset.format = q.t; else delete el.dataset.format;
  el.classList.toggle('is-hands', isHands(q));
  if (q?.map?.w) el.style.setProperty('--map-ar', (q.map.w / q.map.h).toFixed(4));       // la forma del mapa decide el reparto (css/maps.css)
  const qi = !!q?.image, oi = !!q?.optionImages;
  el.classList.toggle('has-media', qi || oi);
  el.classList.toggle('has-qimg', qi);
  el.classList.toggle('has-oimg', oi);
  // solo texto y cuatro respuestas: en un móvil se junta todo para que se vean las cuatro (css/picture.css)
  el.classList.toggle('has-text', !qi && !oi && !!q?.options?.length && !isNewFormat(q.t));
  // «La B», «Asturias», «26 grados»: en un móvil bajo caben de dos en dos (alguna en dos renglones) y ganan sitio el dibujo o la explicación
  el.classList.toggle('has-short', !oi && !!q?.options?.every((o) => String(o).length <= 22 && String(o).split(/\s+/).every((word) => word.length <= 11)));
  el.classList.toggle('has-sound', !!q?.sound);
}

/** De aquí para arriba hay reparto por alto (css/hub.css, «Pantallas bajas»): ni un móvil de pie ni uno tumbado. */
const WIDE = '(min-width: 40.01rem) and (min-height: 30.01rem)';

/* Girar el móvil, o que aparezcan las barras del navegador: una sola escucha para todas las pantallas de partida, y sin agarrarlas. Con una
   por pantalla, en un portátil (donde la ventana no cambia de tamaño) se quedaban en la memoria todas las que se habían abierto. */
const screens = new Set();      // WeakRef de cada GameLayout
let watching = false;
function watchWindow(el) {
  screens.add(new WeakRef(el));
  if (watching) return;
  watching = true;
  window.addEventListener('resize', () => { for (const ref of screens) { const screen = ref.deref(); if (screen) screen.fit(); else screens.delete(ref); } });
}

/**
 * Composición completa de una pantalla de partida (devuélvela tal cual desde la vista: es un `section.view--full`).
 * Columna central de 58rem con la tarjeta y las respuestas, pie con comodines / «Siguiente», y un hueco lateral
 * (mascota) que solo aparece en pantallas anchas. En portátiles se compacta sola para que todo quepa (css/hub.css, «Pantallas bajas»).
 * o: { hud (GameHud), main: [QuestionCard, AnswerGrid...], bottom: [nodos], side: nodo, foot: nodo, class, fit = true (false: la vista se recoge a su manera) }
 * Propiedades: .col (columna central), .bottom (pie), .side
 * Métodos: setMedia(q) (image, optionImages, t) en cada pregunta: con imágenes, la pantalla se reparte el alto para que la
 *   imagen salga lo más grande posible y todo quepa sin desplazarse (css/picture.css). fit(): mide ya si cabe y se recoge lo que haga
 *   falta; sola lo hace al cambiar de tamaño la ventana, la tarjeta, las respuestas o el pie, un fotograma después.
 */
export function GameLayout(o = {}) {
  const bottom = h('div.gplay__bottom', o.bottom ?? null);
  const col = h('div.gplay__col', o.main ?? null, bottom);
  const side = o.side ? h('div.gplay__side', o.side) : null;
  const el = h('section', { class: ['view--full', 'gplay', o.class] }, o.hud ?? null, h('div.gplay__stage', col, side), o.foot ?? null);
  el.setMedia = (q) => { setMedia(el, q); settled = ''; refit(); return el; };

  // Si la pregunta no cabe entera en la ventana (barras del navegador, letra grande, un enunciado largo, el jefe, la explicación…), se recoge
  // por pasos: `is-snug` y, si ni así, también `is-tight`. Cuánto cede cada cosa lo dice la tabla «Pantallas bajas» de css/hub.css. En un
  // móvil las de elegir ya van a su medida (css/picture.css), así que ahí solo se recogen las de unir, ordenar, escribir, tocar, reloj y pagar.
  // En esas, si aún sobra y el pie va pegado abajo, se vuelve opaco (`is-cut`): así no se pulsa «Comprobar» creyendo tocar una tecla.
  let frame = 0, settled = '';
  const sizes = () => [window.innerWidth, window.innerHeight, ...[el, ...col.children].map((node) => node.offsetHeight)].join();
  const fit = el.fit = () => {
    if (!el.isConnected || el.classList.contains('is-keyboard')) return;
    const over = () => el.offsetTop + el.offsetHeight > window.innerHeight + 1;
    const board = el.classList.contains('has-format');
    el.classList.remove('is-snug', 'is-tight', 'is-cut');
    if (o.fit === false || !(board || window.matchMedia(WIDE).matches)) return;
    for (const step of ['is-snug', 'is-tight']) if (over()) el.classList.add(step);
    if (board && over() && getComputedStyle(bottom).position === 'sticky') el.classList.add('is-cut');
    settled = sizes();
  };
  // Al recogerse cambian los tamaños y el observador avisa otra vez: si todo mide lo que se dejó, no hay nada que volver a probar.
  const refit = () => { frame ||= requestAnimationFrame(() => { frame = 0; if (settled !== sizes()) fit(); }); };
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(refit);
    for (const node of [el, col, bottom, ...col.children]) observer.observe(node);
  }
  watchWindow(el);
  el.col = col; el.bottom = bottom; el.side = side;
  return el;
}

/**
 * Bandeja de comodines (o de acciones de la partida).
 * o: { items: [PowerupButton...], label = 'Comodines', showLabel = true, class }
 */
export function PowerupBar(o = {}) {
  return h('div', { class: ['pwbar', o.class], role: 'toolbar', aria: { label: o.label ?? 'Comodines' } },
    o.showLabel === false ? null : h('span.pwbar__label', { aria: { hidden: 'true' } }, o.label ?? 'Comodines'), o.items ?? null);
}

/* ------------------------------------------------------------------ */
/* Veredicto                                                           */
/* ------------------------------------------------------------------ */

const OK_WORDS = ['¡Correcto!', '¡Genial!', '¡Muy bien!', '¡Eso es!', '¡Brillante!'];
const BAD_WORDS = ['¡Casi!', '¡Uy, casi!', '¡La próxima sale!'];
let lastWord = '';
const pickWord = (list) => { let w; do { w = list[Math.floor(Math.random() * list.length)]; } while (list.length > 1 && w === lastWord); lastWord = w; return w; };

/**
 * Veredicto a lo grande tras responder: una palabra que entra con rebote sobre la zona de juego, con los puntos
 * y el extra de racha debajo, y se va sola. Nunca humilla: al fallar es suave y breve.
 *   showVerdict(true,  { points: 150, bonus: 'Racha ×4', at: tarjeta })      showVerdict(false, { text: '¡Casi!' })
 *   showVerdict(null,  { text: '¡Tiempo!' })                                 // neutro (se acabó el tiempo)
 * o: { text, points, bonus, at (elemento —sale sobre su parte alta— o {x,y}; por defecto, centro de la ventana a 1/3 de alto),
 *      duration = 1150 (ms en pantalla), burst = true (estrellas al acertar) }
 * Devuelve una promesa que se cumple cuando desaparece. No suena: la vista elige sfx.play('correct', { combo }).
 */
export function showVerdict(ok, o = {}) {
  const layer = document.getElementById('fx-layer') ?? document.body;
  const kind = ok === true ? 'ok' : ok === false ? 'bad' : 'neutral';
  const text = o.text ?? (ok === true ? pickWord(OK_WORDS) : ok === false ? pickWord(BAD_WORDS) : '¡Tiempo!');
  let at = { x: innerWidth / 2, y: innerHeight * .36 };
  const word = h('span.verdict__word', { dataset: { text } }, text);
  const extra = (o.points != null || o.bonus)
    ? h('span.verdict__extra', o.points != null ? h('b.verdict__points', glyph('star'), typeof o.points === 'number' ? fmtSigned(o.points) : String(o.points)) : null, o.bonus ? h('span.verdict__bonus', o.bonus) : null)
    : null;
  const el = h('div', { class: ['verdict', `verdict--${kind}`], aria: { hidden: 'true' } }, word, extra);
  layer.appendChild(el);
  if (o.at instanceof Element) {
    // Sobre una tarjeta de pregunta: el rótulo se apoya en su borde de arriba (encima de la fila de etiquetas y del
    // reloj, que ya está parado) para NO tapar el enunciado que el niño está leyendo.
    const r = o.at.getBoundingClientRect();
    const tags = o.at.querySelector?.('.qcard__top:not([hidden])')?.getBoundingClientRect();
    const edge = o.above ? r.top : tags && tags.height ? tags.bottom : r.top + 14;         // `above`: entero por encima de la tarjeta
    const half = el.offsetHeight / 2;
    at = { x: r.left + r.width / 2, y: Math.max(half + 6, edge - half) };
  } else if (o.at) at = centerOf(o.at);
  el.style.left = `${Math.round(at.x)}px`; el.style.top = `${Math.round(at.y)}px`;
  const hold = o.duration ?? 1150;
  if (ok === true && o.burst !== false) particles.starBurst(at, { count: 16, power: 1.15 });
  const tilt = ok === true ? -4 : ok === false ? 2 : 0;
  const enter = ok === false
    ? [{ opacity: 0, transform: 'translateY(18px) scale(.8)' }, { opacity: 1, transform: `translateY(0) scale(1) rotate(${tilt}deg)` }]
    : [
      { opacity: 0, transform: 'scale(.2) rotate(-14deg)' },
      { opacity: 1, transform: `scale(1.22) rotate(${tilt + 3}deg)`, offset: .45 },
      { opacity: 1, transform: `scale(.94) rotate(${tilt - 2}deg)`, offset: .7 },
      { opacity: 1, transform: `scale(1) rotate(${tilt}deg)` },
    ];
  animate(word, enter, { duration: ok === false ? 300 : 520, easing: ok === false ? 'out' : 'ease-out' });
  if (extra) animate(extra, [{ opacity: 0, transform: 'translateY(-14px) scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: ok === false ? 120 : 260, easing: 'spring' });
  return wait(hold).catch(() => {}).then(() => animate(el, [{ opacity: 1, transform: 'translate(-50%, -50%)' }, { opacity: 0, transform: 'translate(-50%, calc(-50% - 46px)) scale(1.06)' }], { duration: 300, easing: 'in' }).finished)
    .then(() => { el.remove(); });
}
