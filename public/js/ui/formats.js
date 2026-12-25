// TriviGalaxia — UNIR, ORDENAR, ESCRIBIR, TOCAR EL MAPA, PONER EL RELOJ Y PAGAR en cualquier pantalla (reglas en docs/FORMATOS.md, docs/MAPAS.md,
// docs/HACER.md y /shared/formats.js).
//
//   import { FormatBoard, FormatAnswer, isNewFormat, knowsQuestion } from '/js/ui/index.js';
//   const board = FormatBoard({ onSelect: (respuesta) => enviar(respuesta) });    // vale para todos: cambia sola de pieza
//   board.setQuestion(q);                         // q, tal cual la manda el servidor (t: 'match' | 'order' | 'write' | 'tap' | 'clock' | 'pay')
//   enviar(board.value());                        // al acabarse el tiempo: lo hecho hasta ahora (null si no hay nada)
//   board.reveal({ correct: r.correctAnswer, chosen: r.answer, ok: r.correct, near: r.near, texts: r.texts });
//
//   FormatBoard({ readOnly: true })               // pizarra: letras y números en grande, sin tocar
//   FormatAnswer(q, { correct, chosen })          // versión pequeña para listas e informes
//
// Las seis piezas (y FormatBoard, que las envuelve) tienen los mismos métodos:
//   setQuestion(q, { animate, value })  value()  setValue(v)  check()  reset()  lock()  unlock()  reveal({...})
//   y las propiedades complete, checkBtn, actions (el nodo con «Comprobar»: se puede mover a otro sitio de la pantalla).

import { h } from '../core/dom.js';
import { answerText, isNewFormat, rightAnswer } from '/shared/formats.js';
import { isHands, solutionOf } from '/shared/hands.js';
import { CARD_LETTERS, cardsOf, okMark } from './formats-base.js';
import { PictureThumb } from './picture.js';
import { MatchBoard } from './match.js';
import { OrderBoard } from './order.js';
import { WriteBox } from './write.js';
import { MapBoard, MapThumb, withMap } from './map.js';
import { ClockBoard } from './clock.js';
import { PayBoard } from './pay.js';
import { HandsThumb, handsAnswer, withHands } from './hands-thumb.js';

export { MatchBoard, OrderBoard, WriteBox, MapBoard, MapThumb, withMap, ClockBoard, PayBoard, HandsThumb, withHands, CARD_LETTERS, isNewFormat };

/** La pregunta con los nombres de los dibujos (o de los sitios del mapa, o la solución del reloj o del pago) que el servidor solo dice al corregir (`texts` de la corrección; sin él, tal cual). */
export function withTexts(q, texts) {
  if (!texts) return q;
  if (q.t === 'tap') return { ...q, names: texts };
  if (isHands(q)) return { ...q, solution: texts };
  const named = (cards, names) => cards.map((card, i) => ({ ...card, text: names[i] }));
  if (q.t === 'match') return { ...q, left: named(q.left, texts.left), right: named(q.right, texts.right) };
  return q.t === 'order' ? { ...q, items: named(q.items, texts) } : { ...q, options: texts };
}

const BOARDS = { match: MatchBoard, order: OrderBoard, write: WriteBox, tap: MapBoard, clock: ClockBoard, pay: PayBoard };

/** ¿Sabe esta versión del juego enseñar la pregunta? Si no, NewVersion() (update.js) sin gastarla. */
export const knowsQuestion = (q) => ['multiple', 'truefalse'].includes(q?.t) || isNewFormat(q?.t);

/**
 * La pieza que toque según la pregunta. o: las de cada pieza:
 * { onSelect(respuesta) (al comprobar, una vez), onChange(respuesta | null) (con cada paso), readOnly, hint = 'auto' (primera vez) | true | false,
 *   keys = true, sound = true, animateIn = true, autofocus = true (escribir), class }
 */
export function FormatBoard(o = {}) {
  let board = null, t = null;
  const slot = h('div.fmt-slot');
  const actions = h('div.fmt-actions');
  const el = h('div', { class: ['fmt-host', o.class] }, slot, actions);
  const { class: _own, ...rest } = o;
  el.setQuestion = (q, opts) => {
    if (!BOARDS[q?.t]) return el;
    if (q.t !== t) {
      t = q.t; board = BOARDS[t](rest);
      slot.replaceChildren(board); actions.replaceChildren(board.actions);
    }
    board.setQuestion(q, opts);
    return el;
  };
  for (const name of ['setValue', 'check', 'reset', 'lock', 'unlock', 'reveal']) el[name] = (...args) => { board?.[name](...args); return el; };
  el.value = () => board?.value() ?? null;
  Object.defineProperties(el, {
    actions: { value: actions }, board: { get: () => board }, checkBtn: { get: () => board?.checkBtn ?? null }, complete: { get: () => !!board?.complete },
  });
  if (o.question) el.setQuestion(o.question);
  return el;
}

const mini = (card, size) => h('span.fmtans__card', card.image ? PictureThumb(card.image, { size, alt: card.text, decorative: true }) : null, h('span', card.text));
const state = (ok) => h('span', { class: ['fmtans__mark', ok === null ? 'is-plain' : ok ? 'is-ok' : 'is-bad'] }, ok === null ? null : okMark(ok), ok === null ? null : h('span.sr-only', ok ? 'Bien: ' : 'Mal: '));

/**
 * La solución de una pregunta de estas en pequeño y, si se da `chosen`, qué estuvo bien y qué puso.
 * @param {object} q pública (posiciones servidas) o interna (índices originales; entonces `correct` sobra)
 * @param {{ correct?, chosen?, ok?: boolean, size?: 'xs'|'sm', class? }} o  `ok`: si lo escrito valía (puede haber varias formas)
 */
export function FormatAnswer(q, o = {}) {
  if (q.t === 'tap') return tapAnswer(q, o);
  if (isHands(q)) return handsAnswer(q.solution || q.texts || q.hands || q.a === undefined ? q : { ...q, solution: solutionOf(q) }, { ...o, correct: o.correct ?? q.correctAnswer });
  const correct = o.correct ?? (q.l || q.o || q.a !== undefined ? rightAnswer(q) : null);
  const judged = o.chosen !== undefined, chosen = o.chosen ?? null, size = o.size ?? 'xs';
  const cls = ['fmtans', `fmtans--${q.t}`, o.class];
  if (q.t === 'write') {
    const right = judged && (o.ok ?? chosen === correct);
    return h('div', { class: cls },
      judged && !right ? h('span.fmtans__row.is-bad', state(false), h('span', chosen === null ? 'Sin contestar' : answerText(q, chosen))) : null,
      h('span.fmtans__row.is-ok', state(judged && !right ? null : true), h('b', answerText(q, right ? chosen : correct))));
  }
  const left = cardsOf(q.left ?? q.l), right = cardsOf(q.right ?? q.r), items = cardsOf(q.items ?? q.o);
  const rows = (correct ?? []).map((good, i) => {
    const ok = judged ? chosen?.[i] === good : null;
    const mine = ok === false && chosen?.[i] != null ? chosen[i] : null;
    const row = q.t === 'match'
      ? [mini(left[i], size), h('span.fmtans__arrow', { aria: { hidden: 'true' } }, '→'), h('span.sr-only', 'con'), mini(right[good], size)]
      : [h('span.fmtans__n', String(i + 1)), mini(items[good], size)];
    return h('li', { class: ['fmtans__row', ok === null ? null : ok ? 'is-ok' : 'is-bad'] }, state(ok), row,
      mine === null ? null : h('span.fmtans__mine', `Pusiste: ${(q.t === 'match' ? right : items)[mine].text}`));
  });
  return h('ul', { class: cls }, rows);
}

/** Tocar el mapa: la miniatura con la buena en verde (y la tocada en rojo) y los nombres. Los trae `q.names` o, tal cual los manda el servidor, `q.texts`. */
function tapAnswer(q, o) {
  const correct = [o.correct ?? q.correctAnswer ?? []].flat(), names = q.names ?? q.texts ?? {}, named = { ...q, names };
  const judged = o.chosen !== undefined, chosen = o.chosen ?? null, right = judged && (o.ok ?? correct.includes(chosen));
  return h('div', { class: ['fmtans', 'fmtans--tap', o.class] },
    MapThumb(q, { correct, chosen, names, size: 'md', zoom: true }),
    h('div.fmtans__names',
      judged && !right ? h('span.fmtans__row.is-bad', state(false), h('span', chosen === null ? 'Sin contestar' : answerText(named, chosen) || 'Otro sitio')) : null,
      h('span.fmtans__row.is-ok', state(judged && !right ? null : true), h('b', answerText(named, right && chosen !== null ? chosen : correct)))));
}
