// TriviGalaxia — una pregunta del editor tal como le llega al jugador (docs/FORMATOS.md §3): barajada y con la respuesta buena en
// las posiciones en que se ha servido. Lo usan la vista previa y «Probar paquete», que no pasan por el servidor de partidas.
//
//   playable(q)        pregunta guardada → la de jugar, con judge(respuesta) → { ok, share, near }
//   drawable(draft)    lo que se está escribiendo → { q, correct } para pintarlo en la vista previa (siempre en el mismo orden: no baila al escribir)

import { WRITE_MAX_LENGTH, isWrittenNear, isWrittenRight } from '/shared/formats.js';
import { cleanText, shuffled } from './comun.js';

const positions = (list) => list.map((_, i) => i);
/** Un orden que no sea el bueno: con las tarjetas ya colocadas no habría nada que ordenar. */
function mixed(list) {
  let order;
  do order = shuffled(positions(list)); while (order.every((at, i) => at === i));
  return order;
}

/** Lo propio de cada formato nuevo, en el orden dado. `correct` va en posiciones servidas. */
function served(q, order) {
  if (q.t === 'match') return { left: order.left.map((i) => q.left[i]), right: order.right.map((i) => q.right[i]), correct: order.left.map((i) => order.right.indexOf(i)) };
  if (q.t === 'order') return { items: order.map((i) => q.items[i]), ends: q.ends ?? null, correct: positions(order).map((i) => order.indexOf(i)) };
  return { kind: q.kind, unit: q.unit ?? null, maxLength: WRITE_MAX_LENGTH[q.kind], correct: q.a };
}

export function playable(q) {
  const common = { id: q.id, d: q.d, t: q.t, q: q.q, image: q.image ?? null, options: null, optionImages: null, explanation: q.x, sound: q.sound ?? null, say: q.say ?? '' };
  const whole = (right) => (answer) => { const ok = answer !== null && right(answer); return { ok, share: ok ? 1 : 0, near: false }; };
  switch (q.t) {
    case 'truefalse': return { ...common, correct: q.a === true, judge: whole((answer) => answer === (q.a === true)) };
    case 'write': return { ...common, ...served(q), judge: (answer) => ({ ...whole((text) => isWrittenRight(q, text))(answer), near: answer !== null && isWrittenNear(q, answer) }) };
    case 'match': case 'order': {
      const own = served(q, q.t === 'match' ? { left: shuffled(positions(q.left)), right: shuffled(positions(q.right)) } : mixed(q.items));
      return { ...common, ...own, judge: (answer) => { const share = own.correct.filter((at, i) => answer?.[i] === at).length / own.correct.length; return { ok: share === 1, share, near: false }; } };
    }
    default: {
      const order = shuffled([0, 1, 2, 3]), correct = order.indexOf(q.a);
      return { ...common, options: order.map((i) => q.o[i]), optionImages: q.optionImages ? order.map((i) => q.optionImages[i]) : null, correct, judge: whole((answer) => answer === correct) };
    }
  }
}

/** Con algo escrito a medias, cada hueco dice qué es. */
const draftCards = (texts, images, on, name) => texts.map((text, i) => ({ text: cleanText(text) || `${name} ${i + 1}`, image: on ? images[i] : null }));
export function drawable(d) {
  const own = d.t === 'match' ? { left: draftCards(d.l, d.li, d.conLi, 'Tarjeta'), right: draftCards(d.r, d.ri, d.conRi, 'Pareja') }
    : d.t === 'order' ? { items: draftCards(d.it, d.ii, d.conIi, 'Tarjeta'), ends: d.ends.every((text) => cleanText(text)) ? d.ends.map(cleanText) : null }
      : { kind: d.kind, unit: d.kind === 'number' ? cleanText(d.unit) || null : null, a: cleanText(d.w) };
  const turned = (list, by) => list.map((_, i) => (i + by) % list.length);
  const { correct, ...q } = served({ t: d.t, ...own }, d.t === 'match' ? { left: positions(d.l), right: turned(d.r, d.r.length - 1) } : d.t === 'order' ? turned(d.it, 2) : null);
  return { q: { t: d.t, q: cleanText(d.q), ...q }, correct };
}
