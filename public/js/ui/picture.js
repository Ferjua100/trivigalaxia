// TriviGalaxia — imágenes de las preguntas: una sola pieza para la tarjeta, las respuestas, las miniaturas y el visor.
//
//   import { Picture, PictureThumb, OptionThumbs, openPicture, preloadPictures } from '/js/ui/index.js';
//   Picture({ src, alt, w, h })                 // imagen que llena su caja sin deformarse; hueco reservado con w/h
//   Picture(img, { decorative: true })          // el lector de pantalla no la anuncia (el botón que la contiene ya lo dice todo)
//   PictureThumb(img, { size: 'sm', zoom: true })   // miniatura en marco blanco; con zoom es un botón que abre el visor
//   OptionThumbs({ images: optionImages, labels: options, correct: 1, chosen: 2 })   // las 4 respuestas en miniatura
//   openPicture(img)                            // visor a pantalla completa (Escape, clic fuera o ✕ lo cierran)
//   openPictures([izquierda, derecha])          // los dibujos de las tarjetas de unir u ordenar, en grande
//
//   withThumb(h('p', q.q), q.image)             // enunciado con su miniatura al lado (listas e informes)
//
// `img` es siempre lo que manda el servidor: { src, alt?, w, h }. Con src null (o si la descarga falla) se enseña el
// texto alternativo en el mismo hueco (y se prueba una vez más): nada se mueve y la partida sigue. Estilos en css/picture.css.

import { h, animate, reducedMotion } from '../core/dom.js';
import { isMapSrc, preloadMaps } from '../core/maps.js';
import { isRealPhoto, loadCredits, showCredits } from './credit.js';
import { glyph, ANSWER_SHAPES, ANSWER_SHAPE_NAMES } from './glyphs.js';
import { closePicture, openViewer } from './viewer.js';

const NO_ALT = 'Imagen de la pregunta';
const RETRY_MS = 1200;

/**
 * Imagen que se adapta a la caja que le dé el CSS del sitio (object-fit: contain).
 * o: { alt (gana al de la imagen), decorative, lazy, class }
 * Las fotos de verdad llevan la clase pic--photo (se recortan para llenar una respuesta) y data-photo, con lo que showCredits() sabe de quién son.
 * Clases de estado: is-loading, is-ready, is-broken. Propiedad: .img (el <img>, o null si no hay src)
 */
export function Picture(img, o = {}) {
  const alt = String(o.alt ?? img?.alt ?? '').trim() || NO_ALT;
  const w = Number(img?.w) || 4, hh = Number(img?.h) || 3;
  const el = h('span', { class: ['pic', o.class], style: { '--pic-ar': (w / hh).toFixed(4) }, aria: { hidden: o.decorative ? 'true' : null } });
  if (isRealPhoto(img?.src)) { el.classList.add('pic--photo'); el.dataset.photo = img.src.slice(img.src.lastIndexOf('/') + 1); loadCredits(); }
  const broken = () => {
    el.classList.remove('is-loading', 'is-ready'); el.classList.add('is-broken');
    el.replaceChildren(h('span.pic__alt', alt));
  };
  el.img = null;
  if (!img?.src) { broken(); return el; }
  const node = h('img.pic__img', { alt: o.decorative ? '' : alt, width: w, height: hh, decoding: 'async', draggable: 'false', loading: o.lazy ? 'lazy' : null });
  const ready = () => { if (!node.parentNode) el.replaceChildren(node); el.classList.remove('is-loading', 'is-broken'); el.classList.add('is-ready'); };
  let retried = false;
  node.addEventListener('load', ready);
  node.addEventListener('error', () => {
    broken();
    if (retried) return;
    retried = true;                                      // un tropiezo de la wifi: se prueba otra vez y, si llega, sustituye al texto
    setTimeout(() => { if (el.isConnected) { node.loading = 'eager'; node.src = img.src; } }, RETRY_MS);
  });
  el.classList.add('is-loading');
  node.src = img.src;
  if (node.complete && node.naturalWidth) ready();      // ya estaba descargada: sin fundido
  el.img = node;
  el.appendChild(node);
  return el;
}

/**
 * Miniatura con marco blanco, para listas, informes y resúmenes.
 * o: { alt, decorative, size: 'xs' | 'sm' (def.) | 'md' | 'lg', zoom (la convierte en botón que abre el visor), class }
 */
export function PictureThumb(img, o = {}) {
  const cls = ['picthumb', `picthumb--${o.size ?? 'sm'}`, o.class];
  const alt = String(o.alt ?? img?.alt ?? '').trim() || NO_ALT;
  if (!o.zoom || !img?.src) return h('span', { class: cls }, Picture(img, { alt, decorative: o.decorative, lazy: true }));
  return h('button', { type: 'button', class: [cls, 'picthumb--zoom'], title: 'Ampliar', aria: { label: `Ampliar la imagen: ${alt}` }, 'on:click': (e) => { e.stopPropagation(); openPicture({ ...img, alt }, { credit: true }); } },
    Picture(img, { decorative: true, lazy: true }));
}

/** Un texto con la miniatura de su pregunta al lado; sin imagen devuelve el nodo tal cual. o: las de PictureThumb (con zoom por defecto) */
export const withThumb = (node, image, o = {}) => (image ? h('div.picrow', PictureThumb(image, { zoom: true, ...o }), node) : node);

/**
 * Las respuestas con imagen, en miniatura y con su forma. Marca la correcta y, si se da, la elegida.
 * o: { images: [×4], labels: [×4], correct, chosen, size, only: [índices] (solo esas), captions = true (texto debajo), class }
 */
export function OptionThumbs(o = {}) {
  const images = o.images ?? [];
  const show = o.only ?? images.map((_, i) => i);
  return h('ul', { class: ['optthumbs', o.class] }, show.map((i) => {
    const ok = o.correct === i, bad = o.chosen === i && !ok;
    const label = o.labels?.[i] ?? '';
    return h('li', { class: ['optthumb', { 'is-ok': ok, 'is-bad': bad }], dataset: { i: String(i) } },
      PictureThumb(images[i], { size: o.size ?? 'sm', alt: label, decorative: true }),
      h('span.optthumb__tag', { aria: { hidden: 'true' } }, glyph(ok ? 'check' : bad ? 'cross' : ANSWER_SHAPES[i] ?? 'circle')),
      h('span', { class: ['optthumb__text', o.captions === false ? 'sr-only' : null] }, label,
        h('span.sr-only', ` (${ANSWER_SHAPE_NAMES[i] ?? ''}${ok ? ', correcta' : ''}${o.chosen === i ? ', elegida' : ''})`)));
  }));
}

export { closePicture };

/** Abre la imagen en grande. o: { onClose, credit (si es una foto, de quién es: solo cuando ya se ha contestado) }. Devuelve el modal (m.close() lo cierra). */
export function openPicture(img, o = {}) {
  const alt = String(img?.alt ?? '').trim() || NO_ALT;
  const m = openViewer({ ariaLabel: `Imagen ampliada: ${alt}`, class: 'modal--picture', content: Picture(img, { alt }), onClose: o.onClose });
  if (o.credit) showCredits(m.body);
  m.body.addEventListener('click', () => m.close());      // tocarla otra vez también la cierra
  return m;
}

/**
 * Los dibujos de las tarjetas (unir y ordenar), en grande y en el mismo sitio que en la pregunta: en una tarjeta no se distingue un mapa.
 * @param {Array<Array<{ text: string, image: object|null }>>} columns una lista por columna; las que no llevan dibujos no se enseñan
 */
export function openPictures(columns, o = {}) {
  const shown = columns.filter((list) => list.some((card) => card.image));
  return openViewer({ ariaLabel: 'Los dibujos, en grande', class: 'modal--pictures', onClose: o.onClose,
    content: h('div.bigpics', { dataset: { columns: String(shown.length) } }, shown.map((list) => h('div.bigpics__col', list.map((card) => (card.image ? Picture(card.image, { alt: card.text }) : h('p.bigpics__text', card.text)))))) });
}

/** Aplica `change` (que recoloca la pantalla) y desliza cada nodo desde donde estaba, en vez de dar un salto. */
export function glide(nodes, change) {
  const list = reducedMotion() ? [] : [...nodes].map((n) => [n, n.getBoundingClientRect()]);
  change();
  for (const [n, a] of list) {
    const b = n.getBoundingClientRect();
    if (!a.width || !b.width || (Math.abs(a.height - b.height) < 2 && Math.abs(a.top - b.top) < 2)) continue;
    const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
    animate(n, [{ transform: `translate(${dx}px, ${dy}px) scale(${a.width / b.width}, ${a.height / b.height})` }, { transform: 'none' }], { duration: 320, easing: 'out', fill: 'none' });
  }
}

const preloaded = new Map();
/** Descarga ya las imágenes (o el mapa) de la siguiente pregunta: las direcciones que manda la sala en `preload`. */
export function preloadPictures(srcs) {
  for (const src of srcs ?? []) {
    if (isMapSrc(src)) { preloadMaps([src]); continue; }
    if (!src || preloaded.has(src)) continue;
    const im = new Image();
    im.src = src;
    preloaded.set(src, im);
    if (preloaded.size > 24) preloaded.delete(preloaded.keys().next().value);
  }
}
