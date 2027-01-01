// MultiGalaxia — DE QUÉ JUEGO ES CADA COSA: la fila de juegos de arriba de la tienda y de «Mi colección», y la chapa de cada artículo.
//
//   FilaJuegos({ juegos: ['todo', 'trivia', 'birds'], value: 'todo', label, onChange: (id) => … })      pestañas: flechas, Inicio y Fin
//   juegoDe(a)   'birds' | 'crosswords' | 'trivia' | 'classics' | null (se consigue en cualquiera)      a: { kind, obtain | regla }
//   ChapaJuego(a)   la chapa con su nombre, o null
import { h } from '/js/core/dom.js';
import { Chip } from '/js/ui/index.js';
import { iconNode } from '/js/ui/glyphs.js';
import { sfx } from '/js/audio/sfx.js';
import { gameById } from '/js/core/games.js';
import { PAQUETE } from '/shared/birds/contrato.js';
import { FIJO } from '/shared/royale/contrato.js';

export const CSS_JUEGOS = '/css/views/tienda-juegos.css';
export const TODO = 'todo';
const ICONO = { [TODO]: 'juegos', trivia: 'planeta', crosswords: 'crucigrama', classics: 'juegos', torres: () => h('img.tj-pajaro', { src: `${FIJO}assets/icons/logo.webp`, alt: '' }), birds: () => h('img.tj-pajaro', { src: `${PAQUETE.arte}bird_red.webp`, alt: '' }) };
const nombre = (id) => (id === TODO ? 'Para todo' : gameById(id)?.name ?? '');

export function FilaJuegos({ juegos, value, label, onChange }) {
  const elegir = (id, foco) => {
    if (id !== el.value) { sfx.play('select'); el.pon(id); onChange(id); }
    if (foco) botones.get(id)?.focus({ preventScroll: true });
  };
  const botones = new Map(juegos.map((id) => [id, h('button.tj-juego', { type: 'button', role: 'tab', dataset: { juego: id }, 'on:click': () => elegir(id) }, iconNode(ICONO[id]), h('span', nombre(id)))]));
  const el = h('div.tj-juegos', { role: 'tablist', aria: { label } }, [...botones.values()]);
  el.pon = (id) => {
    el.value = id;
    for (const [k, b] of botones) { b.setAttribute('aria-selected', String(k === id)); b.tabIndex = k === id ? 0 : -1; }
    aLaVista();
  };
  /** En un móvil la fila se desliza: la elegida, a la vista. */
  const aLaVista = () => { const b = botones.get(el.value); if (b && el.scrollWidth > el.clientWidth) el.scrollLeft = b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2; };
  new ResizeObserver(aLaVista).observe(el);
  el.addEventListener('keydown', (e) => {
    const i = juegos.indexOf(el.value), n = { ArrowRight: (i + 1) % juegos.length, ArrowLeft: (i - 1 + juegos.length) % juegos.length, Home: 0, End: juegos.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault(); elegir(juegos[n], true);
  });
  el.pon(value);
  return el;
}

const DE_LOGRO = [[/^cruci/, 'crosswords'], [/^(clasicos|ajedrez|dibuja)/, 'classics'], [/^(estrellas|primer-(nivel|jefe)|escalera|supervivencia|contrarreloj|planeta)/, 'trivia']];
export function juegoDe({ kind, obtain, regla }) {
  const como = obtain ?? regla;
  if (como?.type === 'birds') return 'birds';
  if (como?.type === 'giant') return 'crosswords';
  if (['pack', 'custom', 'powerup'].includes(kind) || ['stars', 'league'].includes(como?.type)) return 'trivia';
  return como?.type === 'achievement' ? DE_LOGRO.find(([de]) => de.test(como.value))?.[1] ?? null : null;
}
export function ChapaJuego(a) { const id = juegoDe(a); return id ? Chip({ icon: ICONO[id], label: nombre(id), class: 'tj-chapa' }) : null; }
