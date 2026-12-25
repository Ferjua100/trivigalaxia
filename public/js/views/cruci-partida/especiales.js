// TriviGalaxia — GIGANTES Y NIVEL EXPERTO en las pantallas de crucigramas (docs/CRUCIGRAMAS.md §13.9): sus dibujos, el aire del experto y la
// ventana que los explica, que es la misma en el mapa, en el inicio y al completar un mapa. Hoja: /css/views/cruci-especiales.css
//
//   giantPic('pirata', 'cerrado')          el gigante de ese mapa: 'cerrado' | 'nuevo' | 'a-medias' | 'hecho'. Sin tamaño: lo pone el CSS
//   sheetsPic('pirata')                    un tablero en dos hojas, para explicar qué es
//   crownPic(true)                         corona ganada, o su hueco (false)
//   expertLook(el, 'pirata')               la paleta de ese mapa «de noche», con el oro de la corona
//   framePic(ctx, 'pirata')                su avatar con el marco que da ese gigante
//   frameCard(ctx, 'pirata')               el marco recién ganado, puesto en su avatar, con «Ponérmelo»
//   firstTime(ctx, 'jugar-giant')          ¿es la primera vez en este aparato? (y desde ahora ya no)
//   guideBubble(ctx, { el, map, text })    el guía dice una cosa al empezar, sin tapar nada, y se quita solo · .porLeer() · .fin()
//   goToGiant(ctx, { map, giant, go })     entra en un gigante abierto; la primera vez, antes se cuenta qué es y el marco que da
//   openExtra(ctx, { que, map, info, onPlay })   'gigante' | 'experto': qué es, cómo se abre y qué se gana, con dibujos y pocas palabras

import { h, animate, reducedMotion, useCss } from '/js/core/dom.js';
import { Button, openModal, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { root, defs, g, P, R, stroke, starD, tint, shade } from '/js/art/core.js';
import { CRU_GIANT_CSS, giantEl } from '/js/art/crucigramas/gigantes.js';
import { CRU_EXPERT_CSS, crownEl } from '/js/art/crucigramas/experto.js';
import { applyMapPalette, mapInfo } from '/js/art/crucigramas/mapas.js';
import { helpIconEl, mapIconEl } from '/js/art/crucigramas/iconos.js';
import { guideMapEl } from '/js/art/guias/gorros.js';
import { speakerEl } from '/js/art/crucigramas/tablero.js';
import { CROSSWORDS, giantFrame } from '/shared/crosswords.js';
import { FRAMES } from '/shared/catalog.js';
import { deMapa, estadoGigante, faltanCrucigramas } from './textos.js';

export const useExtraCss = () => Promise.all([useCss('/css/views/cruci-especiales.css'), useCss(CRU_GIANT_CSS), useCss(CRU_EXPERT_CSS)]);

/* ───────── dibujos ───────── */

const FILAS = [[1, 5], [2, 4], [0, 6], [1, 6], [2, 5], [0, 5], [1, 4]];      // [dónde empieza, cuántas casillas]: la columna dorada es la tercera
/** Un tablero que no cabe en una hoja: dos, una detrás de otra, y la columna dorada de arriba abajo. */
export function sheetsPic(map, hecho = false) {
  const { c } = mapInfo(map), d = defs(), s = root('0 0 240 250', { cls: 'cruc-gig' });
  const madera = c.bandeja, borde = shade(c.bandeja, 0.45), tapa = d.lin([[0, tint(madera, 0.28)], [0.4, madera], [1, shade(madera, 0.22)]]);
  const oro = d.lin([[0, '#FFF0A8'], [1, '#FFC021']]), ficha = d.lin([[0, tint(c.tono, 0.2)], [1, c.tono]]), vacia = '#FFF6E0', hechas = hecho ? 7 : 0;
  const hoja = (more) => R(26, 18, 188, 214, 24, tapa, { ...stroke(borde, 7), ...more }), tinta = '#8A5506';
  const casilla = (x, y) => { const llena = y < hechas; return R(40.5 + x * 23, 38.5 + y * 25.5, 21, 22, 6, x === 2 ? oro : llena ? ficha : vacia, stroke(x === 2 ? tinta : borde, 2)); };
  s.append(d.el, g({ transform: 'rotate(8 120 125)' }, [hoja({ fill: shade(c.bandeja, 0.3) })]), g({ transform: 'rotate(-2.5 120 125)' }, [
    hoja(), P('M44 31H196', null, stroke('#FFFFFF', 5, { opacity: 0.5 })),
    R(80.5, 32, 33, 187, 10, '#F2AE1D', stroke(tinta, 4)),
    FILAS.map(([desde, n], y) => Array.from({ length: n }, (_, i) => casilla(desde + i, y))),
  ]), hecho ? P(starD(198, 42, 30, 14), '#FFD23F', stroke('#9A5A00', 5)) : null);
  return s;
}

/** El hito de ese mapa, el mismo que se ve en su camino. Aparece en cuanto llega su dibujo. */
export const giantPic = (map, estado = 'nuevo') => giantEl(map, estado);
/** La corona del nivel experto, o el hueco que deja. */
export const crownPic = (ganada = true) => crownEl(ganada);

/** El mismo mapa, de noche: así se ve de un vistazo que se está en experto. Las filas acertadas siguen con el color del mapa. */
export function expertLook(el, map) {
  applyMapPalette(el, map);
  const { c } = mapInfo(map);
  for (const [name, color, noche, cuanto] of [['--cru-fondo', c.fondo, '#140A33', 74], ['--cru-fondo2', c.fondo2, '#37207A', 70], ['--cru-bandeja', c.bandeja, '#43289A', 78]]) el.style.setProperty(name, `color-mix(in srgb, ${noche} ${cuanto}%, ${color})`);
  el.style.setProperty('--cru-toque', '#FFD96B');
  el.classList.add('es-experto');
  return el;
}

/** Su avatar con el marco que da ese gigante. */
export const framePic = (ctx, map, animated = false) => avatarEl(ctx.session.me?.equipped?.avatar ?? 'lumi', { size: null, frame: giantFrame(map), animated });

/** El marco recién ganado: se ve ya puesto en su avatar y, con un toque, se lo pone de verdad (y se avisa con `onPut`). */
export function frameCard(ctx, map, { onPut } = {}) {
  const id = giantFrame(map), nombre = FRAMES.find((x) => x.id === id)?.name ?? 'Marco nuevo';
  const dicho = h('span.sr-only', { role: 'status' });
  const poner = Button({ label: 'Ponérmelo', size: 'md', class: 'cruc-marco__poner', onClick: async () => {
    if (card.classList.contains('esta-puesto')) return;
    try {
      await ctx.api.post('/inventory/equip', { kind: 'frame', id });
      if (ctx.signal.aborted) return;
      ctx.sfx.play('success'); poner.setLabel('¡Puesto!'); card.classList.add('esta-puesto');
      poner.setAttribute('aria-disabled', 'true'); dicho.textContent = '¡Puesto!';      // sin apagarlo: perdería el foco
      ctx.session.refresh(); onPut?.();
    } catch (e) { if (e?.name !== 'AbortError') toast(e?.isNetwork ? 'Sin conexión. También puedes ponértelo en tu perfil.' : 'Ahora no se puede. Lo tienes en tu perfil.', { type: 'error' }); }
  } });
  const card = h('div.cruc-marco', h('span.cruc-marco__dibujo', { role: 'img', aria: { label: `${nombre}, en tu avatar` } }, framePic(ctx, map, true)), h('div.cruc-marco__texto', h('small', '¡Marco nuevo!'), h('b', nombre)), poner, dicho);
  return card;
}

/* ───────── lo que se dice una vez ───────── */

const VISTO = 'tg:cruci:visto';
export function firstTime(ctx, que) {
  const clave = `${ctx.session.me?.id}:${que}`;
  try { const ya = JSON.parse(localStorage.getItem(VISTO) ?? '[]'); if (ya.includes(clave)) return false; localStorage.setItem(VISTO, JSON.stringify([...ya, clave].slice(-60))); } catch { /* modo privado: se dice otra vez */ }
  return true;
}

/** Como las frases del primer crucigrama (./tutorial.js): en vertical ocupa su renglón. Se va al acertar una fila, al tocarla o en un rato. */
export function guideBubble(ctx, { el, map, text, onEnd }) {
  let pendiente = text, vivo = true;
  const bola = h('div.cruc-guia.cruc-guia--una', { role: 'status', 'on:click': () => fin() }, h('span.cruc-guia__lumi', { aria: { hidden: 'true' } }, guideMapEl(map, { size: null, mood: 'happy', animated: false })), h('p.cruc-guia__texto', text));
  function fin() { if (!vivo) return; vivo = false; bola.remove(); el.classList.remove('con-guia'); onEnd?.(); }
  el.querySelector('.cru-cabecera').after(bola); el.classList.add('con-guia');
  if (!reducedMotion()) animate(bola, [{ translate: '0 -30%', scale: '.85', opacity: 0 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 320, easing: 'back', fill: 'none' });
  ctx.timeout(fin, 14_000);
  return { fin, porLeer() { const t = pendiente; pendiente = null; return t; } };
}

/* ───────── qué es ───────── */

const LINEAS = {
  gigante: (ctx, map) => [[sheetsPic(map), 'Es enorme: va en dos hojas'], [h('span.cruc-extra__frase', { aria: { hidden: 'true' } }, h('i'), h('i'), h('i'), h('i')), 'En la columna dorada hay una frase'], [framePic(ctx, map), 'Ganas este marco']],
  experto: () => [[helpIconEl('clue', { size: null }), 'Los mismos 20, con pistas más difíciles'], [h('span.cruc-extra__sin', helpIconEl('letter', { size: null })), 'Sin ayudas'], [crownPic(true), 'Ganas una corona en cada uno']],
};
/** Tres dibujos con su frase corta: lo que hay que saber antes de abrir uno. */
export const extraLines = (ctx, que, map) => h('ul.cruc-extra__lista', LINEAS[que](ctx, map).map(([dibujo, texto]) => h('li', h('span.cruc-extra__dibujo', { aria: { hidden: 'true' } }, dibujo), h('span', texto))));

/** A jugar un gigante abierto. La primera vez en este aparato se cuenta antes qué es: a quien ya tenía el mapa hecho, nadie le había enseñado el marco. */
export function goToGiant(ctx, { map, giant, go }) { if (!giant.started && !giant.stars && firstTime(ctx, 'gigante')) return openExtra(ctx, { que: 'gigante', map, info: giant, onPlay: go }); return go(); }

/** @param {{ que: 'gigante'|'experto', map: string, info: { open, missing }, onPlay?: () => void, playLabel?: string }} o */
export async function openExtra(ctx, { que, map, info, onPlay, playLabel = '¡A jugar!' }) {
  await useExtraCss();
  if (ctx.signal.aborted) return null;
  const nombre = mapInfo(map).name, title = que === 'gigante' ? `El gigante ${deMapa(nombre)}` : 'Nivel experto', hechos = CROSSWORDS.perMap - info.missing;
  const lista = extraLines(ctx, que, map), falta = info.open ? null : `Se abre al hacer los ${CROSSWORDS.perMap} de este mapa: ${faltanCrucigramas(info.missing)}.`;
  const leer = () => ctx.tts?.speak([title, ...[...lista.children].map((n) => n.textContent), falta].filter(Boolean).join('. '), { force: true });
  const m = openModal({
    title, size: 'sm', class: 'modal--cruci cruc-extra', sound: false,
    hero: h('span.cruc-extra__hero', que === 'gigante' ? giantPic(map, estadoGigante(info) ?? 'nuevo') : crownPic(true), info.open ? null : h('span.cruc-extra__candado', icon('candado', { size: null }))),
    content: [lista,
      falta ? h('div.cruc-extra__falta', h('span.cruc-extra__barra', { aria: { hidden: 'true' } }, mapIconEl(map, { size: null }), h('i', { style: { '--v': hechos / CROSSWORDS.perMap } }), h('b', `${hechos}/${CROSSWORDS.perMap}`)), h('p', falta)) : null,
      ctx.tts?.supported ? h('button.cruc-extra__oir', { type: 'button', 'on:click': leer }, speakerEl(), 'Escuchar') : null].filter(Boolean),
    actions: [Button({ label: info.open && onPlay ? playLabel : 'Vale', block: true, attrs: { 'data-autofocus': '' }, onClick: () => { m.close(); if (info.open) onPlay?.(); } })],
  });
  applyMapPalette(m.el, map);
  if (ctx.tts?.enabled) leer();
  m.closed.then(() => ctx.tts?.cancel?.());
  return m;
}
