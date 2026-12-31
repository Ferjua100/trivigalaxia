// TriviGalaxia · «El Gran Viaje» · CÓMO SE CUENTA UN MINIJUEGO AL ACABAR: la frase grande, lo que ha conseguido cada cual y las respuestas buenas.
// Lo pinta marco.js en `mini-solucion` (docs/TABLERO-ONLINE.md §8.3).
//
//   closing(mini, m, { own, hits }) → { title, line }   `m`: you.mini · `own`: lo último que se vio jugando · `hits`: Map tarjeta → si se acertó
//        Con el objetivo a medias se cuenta lo que SÍ se ha hecho («¡Has cazado uno!»); en los de equipo, además, lo suyo: «Tú has encendido…».
//        Y se dice si hay truco para el dado: solo lo elige quien lo ha superado.
//   SolutionList(soluciones, ctx) → nodo    las preguntas de `you.mini.solution` con su respuesta buena y la tuya. Igual en los seis
//        Da tiempo a leer porque se explica solo lo que hace falta: primero las falladas, con su porqué; las acertadas, en corto.
import { h, listText } from '/js/core/dom.js';
import { glyph } from '/js/ui/glyphs.js';
import { PictureThumb } from '/js/ui/picture.js';
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { withTexts } from '/js/ui/formats.js';
import { answerText, isWrittenRight } from '/shared/formats.js';
import { MINIS } from '/shared/tablero/online.js';
import { count } from './piezas.js';

const cardText = (c) => (typeof c === 'string' ? c : c?.text ?? ''), cardPic = (c) => (typeof c === 'string' ? null : c?.image ?? null);
const chip = (c) => h('span.vm-sol__chip', cardPic(c) ? PictureThumb(cardPic(c), { size: 'xs', alt: cardText(c) }) : null, cardText(c) ? h('span', cardText(c)) : null);
const some = (x) => x !== null && x !== undefined;

/** ¿Lo que se hizo está bien? En las luces, `mine` son las apagadas: bien si no se ha apagado la buena. null: no ha hecho nada. */
function isGood({ question: q, reveal = {}, mine }) {
  const right = reveal.correctAnswer;
  if (!some(mine) || (Array.isArray(mine) && !mine.some(some))) return null;
  if (Array.isArray(mine)) return Array.isArray(right) ? right.every((x, i) => x === mine[i]) : !mine.includes(right);
  return q.t === 'write' ? mine === right || isWrittenRight({ ...q, a: right, ok: reveal.ok ?? [] }, String(mine)) : mine === right;
}

/** La respuesta buena, dibujada según el formato: la fila en orden, las parejas o la opción con su imagen. */
function goodAnswer(q, right) {
  if (q.t === 'order' && Array.isArray(right)) return h('ol.vm-sol__row', right.map((i) => h('li', chip(q.items?.[i]))));
  if (q.t === 'match' && Array.isArray(right)) return h('ul.vm-sol__pairs', (q.left ?? []).map((l, i) => h('li', chip(l), h('i', { aria: { hidden: 'true' } }), chip(q.right?.[right[i]]))));
  const pic = q.optionImages?.[right];
  return h('p.vm-sol__ok', glyph('check'), pic ? PictureThumb(pic, { size: 'sm', alt: q.options?.[right] ?? '', decorative: !!q.options?.[right] }) : null, h('b', h('span.sr-only', 'La respuesta es: '), answerText(q, right)));
}
/** Lo que se hizo, sin nota ni color: es para acordarse, no para señalar. */
function myAnswer(q, mine) {
  if (!some(mine) || q.t === 'order' || q.t === 'match') return null;
  const text = Array.isArray(mine) ? listText(mine.map((i) => q.options?.[i]).filter(Boolean)) : answerText(q, mine);
  return text ? h('p.vm-sol__mine', Array.isArray(mine) ? 'Has apagado: ' : 'Has dicho: ', h('span', text)) : null;
}
export function SolutionList(solution, ctx) {
  const list = solution.map((one) => ({ ...one, good: isGood(one) === true })), missed = list.some((one) => !one.good);
  if (missed) list.sort((a, b) => a.good - b.good);
  return h('ol', { class: ['vm-sol', list.length > 2 ? 'is-many' : null] }, list.map(({ question, reveal = {}, mine, good }) => {
    const q = withTexts(question, reveal.texts) ?? question, short = good && (missed || list.length > 2);
    return h('li', { class: ['vm-sol__item', short ? 'is-short' : null] }, q.image ? PictureThumb(q.image, { size: short ? 'sm' : 'md', zoom: true }) : null,
      h('div.vm-sol__txt', h('p.vm-sol__q', q.q), goodAnswer(q, reveal.correctAnswer), good && !Array.isArray(mine) ? null : myAnswer(q, mine), reveal.explanation && !short ? h('p.vm-sol__why', reveal.explanation) : null), ReportButton({ ctx, questionId: question.id, packId: question.packId, rev: reveal.reportRev, compact: true }));
  }));
}

/** Lo de cada cual: cuánto ha hecho y de cuánto. */
const TALLY = {
  caza: (list) => [list.filter((s) => isGood(s)).length, list.length],
  luces: (list) => [list.reduce((n, s) => n + (isGood(s) ? s.mine.length : 0), 0), 3 * list.length],
  estrellas: ([one]) => [one?.mine?.filter(some).length ?? 0, one?.reveal?.correctAnswer?.length ?? 0],
  cielo: (list, { hits }) => [list.filter((s, i) => hits?.get(i) ?? isGood(s)).length, list.length],
  motor: (list, { hits }) => [list.filter((s, i) => hits?.get(i) ?? isGood(s)).length, list.length],
  fila: ([one], { own }) => { const right = one?.reveal?.correctAnswer ?? [], mine = own?.mine ?? []; return [mine.filter((c) => right.includes(c) && right.indexOf(c) === one?.mine?.indexOf(c)).length, mine.length]; },
};
const NEXT = 'El truco, ¡a la próxima!';
const SAY = {
  caza: (n, of) => (n >= of ? ['¡Los has cazado los dos!', 'Si cazas uno a la primera, ¡te llevas un truco!'] : ['¡Has cazado uno!', `Mira cuál era el otro. ${NEXT}`]),
  luces: (n) => [`¡Has apagado ${count(n, 'luz falsa', 'luces falsas')}!`, `Estas eran las buenas. ${NEXT}`],
  estrellas: (n, of) => (n >= of ? ['¡Todas despiertas!', 'Con menos despistes, ¡te llevas un truco!'] : [`¡Has despertado ${count(n, 'pareja', 'parejas')}!`, `Así iban todas. ${NEXT}`]),
  cielo: (n, of) => `Tú has encendido ${count(n, 'estrella', 'estrellas')}${n >= of && of > 1 ? ': ¡todas las tuyas!' : '. ¡Bien!'}`,
  motor: (n, of) => `Tú has encendido ${count(n, 'motor', 'motores', false)}${n >= of && of > 1 ? ': ¡todos los tuyos!' : '. ¡Bien!'}`,
  fila: (n, of) => (n >= of ? (of === 1 ? 'Tu tarjeta estaba en su sitio. ¡Bien!' : 'Tus tarjetas estaban en su sitio. ¡Bien!') : `${n === 1 ? 'Una de tus tarjetas estaba' : `${count(n, '', '').trim()} de tus tarjetas estaban`} en su sitio.`.replace(/^./, (c) => c.toUpperCase())),
};
export function closing(mini, m, seen = {}) {
  const { together } = MINIS[mini.id], list = m.solution ?? [], [n, of] = list.length ? TALLY[mini.id](list, seen) : [0, 0];
  const said = n > 0 ? SAY[mini.id](n, of) : null;
  if (m.well === true) return { title: together ? '¡Lo habéis conseguido!' : '¡Conseguido!', line: (together && said) || 'Ahora, ¡a elegir tu truco!' };
  if (m.well !== false) return { title: 'Así era', line: NEXT };
  if (together) return { title: '¡Qué buen intento!', line: said ? `${said} ${NEXT}` : NEXT };
  return said ? { title: said[0], line: said[1] } : { title: '¡Buen intento!', line: `Así era. ${NEXT}` };
}
