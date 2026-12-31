// TriviGalaxia — LA PIZARRA DEL TORNEO: lo que comparten sus pantallas (docs/TORNEO.md §12.3).
//
// Una pantalla es una función `Pantalla(env)` → { el, update(), pulse(msg)?, moment(msg)?, watch(msg)?, lee()?, destroy()? }. `env`, de torneo-pizarra.js:
//   ctx · tour · you · person(id) · people             lo último que ha dicho el servidor
//   left()                                             ms que faltan de la fase, o null si no tiene hora o está en pausa
//   tick(fn)                                           fn(ms que faltan) cinco veces por segundo, mientras la pantalla siga puesta y sin pausa
//   act(acción, datos)  host(do, datos)                lo que pide el profe; si no se puede, sale el aviso y devuelve null
//   read(frases, { onLine, onEnd })                    en voz alta. `lee()` dice qué se vuelve a leer con «Leer otra vez»
import { h, animate, fmtNumber } from '/js/core/dom.js';
import { planetEl, icon } from '/js/art/index.js';
import { Cara, colorDeCopa, nombreEl } from '/js/ui/torneo/piezas.js';
import { CUP_NAMES, MENTIONS, minutesOf } from '/shared/torneo/online.js';
import { plan } from '/shared/torneo/reglas.js';
import { GALAXY } from '/shared/torneo/galaxia.js';

const WORDS = ['ninguna', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
/** «cinco», «Tres»: para frases en femenino (preguntas, copas, rondas). */
export const enLetra = (n) => WORDS[n] ?? fmtNumber(n);
export const Mayus = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const cuenta = (n, one, many) => `${enLetra(n)} ${n === 1 ? one : many}`;
export const luces = (n) => (n === 1 ? '1 luz' : `${fmtNumber(n)} luces`);

const HOUR = new Intl.DateTimeFormat('es-ES', { hour: 'numeric', minute: '2-digit' });
/** «11:52», con el reloj de este ordenador. */
export const hora = (ms) => HOUR.format(new Date(ms));

/** Rondas, copas y preguntas del torneo, tal como saldrían ahora mismo. */
export function planDe(tour, { people, until = null, now = Date.now() }) {
  const { pace, difficulty, rounds, questions, calm } = tour.config;
  return plan({ people: Math.max(4, people), pace, difficulty: difficulty === 'auto' ? 2 : difficulty, rounds, questions, calm, leg: tour.leg, msLeft: until === null ? null : until - now });
}
/** `galaxy`: contando la Copa Galaxia. */
export const minutosDe = (one, { people, pace, difficulty, calm, galaxy = false }) => minutesOf({ ...one, galaxy, people, difficulty: difficulty === 'auto' ? 2 : difficulty, calm, short: pace === 'corto' });

/** ¿Puede tocar pagar? Solo lo hay en el planeta de las monedas. */
export const conMonedas = (tour) => tour.config.packs.some((pack) => pack.id === 'dinero');
export const esPar = (n) => n % 2 === 0;
/** Lo que se dice de una persona al final (`ending.mentions`). */
export function fraseDe({ id, arg }, { packs, person }) {
  const text = MENTIONS.find((mention) => mention.id === id)?.text ?? '';
  return text.replace('{n}', () => fmtNumber(arg)).replace('{planeta}', () => packs.find((pack) => pack.id === arg)?.name ?? 'su planeta').replace('{nombre}', () => person(arg)?.name ?? 'su rival');
}
export const coloresDe = (cup) => (cup ? colorDeCopa(cup) : {});
export const nombreDeCopa = (cup) => (cup === GALAXY.id ? GALAXY.name : CUP_NAMES[cup]);
/** El color y la forma de cada planeta no viajan con el torneo: salen de GET /tournaments/options. */
const looks = new Map();
export const conAspecto = (packs) => packs.forEach((pack) => looks.set(pack.id, pack));
export const planeta = (pack) => planetEl(looks.get(pack.id) ?? pack, { size: null, animated: false });
export const dato = (name, text) => h('span.tor-dato', icon(name, { size: null }), h('span', text));

/** Avatar y nombre, como en todas las pantallas de la pizarra. */
export const Persona = (person, tag = 'div') => h(`${tag}.tor-quien`, { class: { 'is-lejos': person?.here === false } }, Cara(person), h('b', { dataset: { fit: '' } }, nombreEl(person?.name)));

/**
 * Los nombres se encogen hasta 24 px de los de 1080; si ni así caben, se parten en dos líneas: ninguno sale cortado. Se mide todo de una vez y se
 * escribe todo de una vez: con cuarenta nombres, ir de uno en uno son mil cálculos de la página cada vez que entra alguien.
 */
export function ajustaNombres(root) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), nodes = [...root.querySelectorAll('[data-fit]')];
  for (const node of nodes) { node.classList.remove('is-dos'); node.style.fontSize = ''; }
  const sizes = nodes.map((node) => { const base = parseFloat(getComputedStyle(node).fontSize); return { node, base, floor: Math.min(base, Math.max(1.2 * rem, 0.6 * base)), room: node.clientWidth, wide: node.scrollWidth }; });
  let split = [];
  for (const one of sizes) {
    if (one.wide <= one.room + 1) continue;
    one.px = Math.floor(((one.base * one.room) / one.wide) * 98) / 100;
    if (one.px < one.floor) {
      // sin «_» por donde partirlo, por la mitad: que no quede una letra sola abajo
      const { node } = one, text = node.textContent, half = Math.ceil(text.length / 2);
      if (!node.querySelector('wbr')) node.replaceChildren(text.slice(0, half), h('wbr'), text.slice(half));
      node.classList.add('is-dos'); one.px = one.floor; split.push(one);
    }
    one.node.style.fontSize = `${one.px}px`;
  }
  // dieciséis letras muy anchas: un poco menos, hasta que sean dos líneas
  while (split.length) {
    split = split.filter(({ node, px }) => px > Math.max(0.8 * rem, 11 + 0.1 * rem) && (node.scrollHeight > 2.3 * px || node.scrollWidth > node.clientWidth + 1));
    for (const one of split) { one.px -= 0.1 * rem; one.node.style.fontSize = `${one.px}px`; }
  }
}
/** Llama a `fn` cuando cambia el tamaño de `node`, ya puesto en pantalla, o llega una letra. Devuelve cómo dejarlo. */
export function alMedir(node, fn) {
  const again = () => { if (node.isConnected) fn(); }, seen = new ResizeObserver(again);
  seen.observe(node);
  document.fonts?.addEventListener('loadingdone', again);      // al recargar, la letra llega después de la primera medida
  return () => { seen.disconnect(); document.fonts?.removeEventListener('loadingdone', again); };
}
/** Entran de una en una, cada `step` milisegundos. */
export const entran = (nodes, step = 60) => nodes.forEach((node, i) => animate(node, [{ opacity: 0, transform: 'translateY(1.2rem) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * step, easing: 'out', fill: 'backwards' }));
