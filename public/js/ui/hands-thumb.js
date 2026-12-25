// TriviGalaxia — «poner el reloj» y «pagar con monedas» en pequeño: miniaturas, visor y la solución en listas e informes.
//
//   import { HandsThumb, withHands, handsAnswer } from '/js/ui/hands-thumb.js';      // en su archivo: también lo piden piezas cargadas con import()
//   HandsThumb(q, { answer: 320, kind: 'ok', zoom: true })      // el reloj con esa hora (o las monedas de ese pago); con `zoom` se abre en grande
//
// `q`: la pregunta con `hands` (o `face`); la solución, si se sabe, en `q.solution` o `q.texts` (solutionOf, /shared/hands.js).

import { h, useCss } from '../core/dom.js';
import { answerText } from '/shared/formats.js';
import { countPieces, faceOf, handsVerdict, isHands } from '/shared/hands.js';
import { clockArt } from './clock-face.js';
import { ClockBoard } from './clock.js';
import { PayBoard, pieceRow } from './pay.js';
import { openViewer } from './viewer.js';
import { glyph } from './glyphs.js';

const solutionFor = (q) => q.solution ?? q.texts ?? null;
const goodOf = (q, correct) => (q.t === 'clock' ? [correct ?? solutionFor(q)?.right ?? []].flat()[0] ?? null : solutionFor(q)?.way ?? correct ?? null);

function openHands(q, { chosen = null, correct = null }) {
  const board = (q.t === 'clock' ? ClockBoard : PayBoard)({ readOnly: chosen === null, animateIn: false, sound: false, keys: false, hint: false });
  board.setQuestion({ ...q, hands: q.hands ?? { face: faceOf(q), step: 5, from: 0, say: 'time', purse: countPieces(goodOf(q, correct) ?? []), total: true } }, { animate: false });
  board.reveal({ correct: correct ?? goodOf(q), chosen, texts: solutionFor(q), animate: false });
  return openViewer({ ariaLabel: q.q ?? 'La respuesta', class: 'modal--hands', content: [q.q ? h('p.modal-hands__q', q.q) : null, board] });
}

/**
 * @param {object} q @param {{ answer: number|number[]|null, kind?: 'ok'|'bad'|null, size?: 'sm'|'md'|'lg', zoom?: boolean, chosen?, correct?, class? }} o
 *        `answer`: lo que se dibuja; `chosen` y `correct`: lo que se ve al abrirlo en grande
 */
export function HandsThumb(q, o = {}) {
  useCss('/css/hands.css');
  const answer = o.answer ?? null, size = o.size ?? 'sm', zoom = !!o.zoom, unit = { sm: 34, md: 44, lg: 64 }[size] ?? 34;
  const art = answer === null ? h('span', { aria: { hidden: 'true' } }, '—') : q.t === 'clock' ? clockArt(answer, faceOf(q), o.kind) : pieceRow(countPieces(answer), { unit, lean: unit * 0.28 });
  return h(zoom ? 'button' : 'span', { type: zoom ? 'button' : null, title: zoom ? 'Ampliar' : null, class: ['handsthumb', `handsthumb--${size}`, `handsthumb--${q.t}`, { 'handsthumb--zoom': zoom }, o.class],
    aria: zoom ? { label: q.t === 'clock' ? 'Ver el reloj en grande' : 'Ver las monedas en grande' } : { hidden: 'true' }, 'on:click': zoom ? (ev) => { ev.stopPropagation(); ev.preventDefault(); openHands(q, o); } : null }, art);
}

/** El enunciado con su reloj (o sus monedas) al lado, si la pregunta es de contestar haciendo; como withMap con los mapas. */
export function withHands(node, q, o = {}) {
  if (!isHands(q)) return node;
  const answer = goodOf(q, o.correct);
  return answer === null ? node : h('div.picrow', HandsThumb(q, { answer, kind: 'ok', zoom: true, chosen: o.chosen ?? null, correct: o.correct ?? null, size: o.size }), node);
}

const row = (ok, content, plain = false) => h('span', { class: ['fmtans__row', ok ? 'is-ok' : 'is-bad'] }, plain ? null : h('span', { class: ['fmtans__mark', ok ? 'is-ok' : 'is-bad'] }, glyph(ok ? 'check' : 'cross'), h('span.sr-only', ok ? 'Bien: ' : 'Mal: ')), content);
/** La solución y, si se da `chosen`, qué se puso: con su dibujo y con palabras. La usa FormatAnswer. */
export function handsAnswer(q, o = {}) {
  useCss('/css/hands.css');
  const solution = solutionFor(q), judged = o.chosen !== undefined, chosen = o.chosen ?? null, good = goodOf(q, o.correct);
  const right = judged && (o.ok ?? (solution ? handsVerdict(solution, chosen).right : JSON.stringify([chosen].flat()) === JSON.stringify([o.correct ?? null].flat())));
  const shown = right && chosen !== null ? chosen : good;
  const all = q.t === 'clock' && !right ? [o.correct ?? solution?.right ?? []].flat() : shown;
  return h('div', { class: ['fmtans', 'fmtans--hands', o.class] },
    HandsThumb(q, { answer: shown, kind: 'ok', zoom: true, chosen: judged ? chosen : null, correct: o.correct ?? null }),
    h('div.fmtans__names', judged && !right ? row(false, h('span', chosen === null ? 'Sin contestar' : answerText(q, chosen))) : null, row(true, h('b', answerText(q, all)), judged && !right)));
}
