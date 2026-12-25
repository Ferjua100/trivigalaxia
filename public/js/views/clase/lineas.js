// TriviGalaxia — una pregunta por dentro, en líneas: lo que se enseña al profe de cada una en los deberes, en los informes y en
// los paquetes. Vale para todos los tipos (docs/FORMATOS.md §6, docs/MAPAS.md y docs/HACER.md §10).
//
//   questionLines(q, { size, hideWritten }) → { caption, lines: [{ mark, body, label, good, tag, n }] }
//     q        con su solución: { t, o | options, a | correctAnswer, … } y, si es un informe, { distribution, answers, correct }
//     mark     la forma de la opción, el número de la pareja o del puesto, o ✓ / ✗ (nodo)
//     body     el texto, con sus dibujos si los lleva (nodo o texto) · label: lo mismo, solo en texto
//     good     se pinta como acierto · tag: 'Correcta' | 'También vale' | null
//     n        cuántos alumnos (null si no es un informe): quién eligió la opción, quién tiene bien la pareja o el puesto, quién escribió eso
//     hideWritten  no enseña lo que han escrito mal los alumnos, solo cuántos: el informe se está viendo en la pizarra
//     caption  qué cuentan esos números, cuando no son votos

import { h } from '/js/core/dom.js';
import { glyph, PictureThumb } from '/js/ui/index.js';
import { answerText } from '/shared/formats.js';
import { handsText, isHands } from '/shared/hands.js';
import { optionMark } from './comun.js';
import { capital, zoneName, zonesOf } from './dibujo.js';

const badge = (kind, content, size, pair = null) => h('span', { class: ['clase-opt', `clase-opt--${kind}`, size && `clase-opt--${size}`], dataset: pair === null ? null : { pair }, aria: { hidden: 'true' } }, content);
/** Número de la pareja o del puesto, con el color que tiene al jugar. */
export const numberBadge = (i, { size } = {}) => badge('n', String(i + 1), size, i);
/** ✓ o ✗ en verde o rojo, para lo escrito. */
export const verdictBadge = (good, { size } = {}) => badge(good ? 'ok' : 'bad', glyph(good ? 'check' : 'cross'), size);

const card = ({ text, image }) => h('span.linea-card', image ? PictureThumb(image, { size: 'xs', decorative: true }) : null, h('span', text));

export function questionLines(q, { size = 'xs', hideWritten = false } = {}) {
  const right = 'correctAnswer' in q ? q.correctAnswer : q.a;
  const dist = q.distribution ?? null, votes = (key) => (dist ? dist[key] ?? 0 : null);
  if (q.t === 'match') {
    return { caption: dist && 'Cuántos tienen bien cada pareja', lines: q.left.map((left, i) => ({
      mark: numberBadge(i, { size }), body: h('span.linea-pair', card(left), h('span.linea-pair__to', { aria: { hidden: 'true' } }, glyph('next')), card(q.right[i])),
      label: `${left.text} con ${q.right[i].text}`, good: !!dist, tag: null, n: votes(i),
    })) };
  }
  if (q.t === 'order') {
    const ends = (i) => (q.ends && (i === 0 ? q.ends[0] : i === q.items.length - 1 ? q.ends[1] : null)) || null;
    return { caption: dist && 'Cuántos tienen bien cada puesto', lines: q.items.map((item, i) => ({
      mark: numberBadge(i, { size }), body: h('span.linea-pair', card(item), ends(i) ? h('span.linea-end', ends(i)) : null), label: item.text, good: !!dist, tag: null, n: votes(i),
    })) };
  }
  if (q.t === 'write') {
    const line = (text, good, tag, n = null) => ({ mark: verdictBadge(good, { size }), body: text, label: text, good, tag, n });
    if (!dist) return { caption: null, lines: [line(answerText(q, right), true, 'Correcta'), ...(q.ok ?? []).map((text) => line(answerText(q, text), true, 'También vale'))] };
    const shown = hideWritten ? [] : dist;
    const others = (q.answers ?? 0) - (q.correct ?? 0) - shown.reduce((sum, wrong) => sum + wrong.count, 0);
    return { caption: null, lines: [line(answerText(q, right), true, 'Correcta', q.correct), ...shown.map((wrong) => line(wrong.text, false, null, wrong.count)), ...(others > 0 ? [line('Otras respuestas', false, null, others)] : [])] };
  }
  if (q.t === 'tap') {                                       // las zonas buenas y, en un informe, también las demás que se han tocado
    const line = (n, name, good, count = null) => ({ mark: verdictBadge(good, { size }), body: h('span.linea-zone', name), label: name, good, tag: good ? 'Correcta' : null, n: count });
    const zones = dist?.zones ?? [], missing = zonesOf(q).filter((n) => !zones.some((zone) => zone.n === n));
    return { caption: null, lines: [...missing.map((n) => line(n, zoneName(q, n), true, dist ? 0 : null)), ...zones.map((zone) => line(zone.n, zone.name ? capital(zone.name) : zoneName(q, zone.n), zone.right, zone.count))].sort((a, b) => b.good - a.good) };
  }
  if (isHands(q)) {                                          // la buena y, en un informe, las horas puestas o las cantidades pagadas
    const line = (text, good, n = null) => ({ mark: verdictBadge(good, { size }), body: h('span.linea-zone', text), label: text, good, tag: good ? 'Correcta' : null, n });
    const put = dist?.hands ?? [], shown = put.filter(({ right: ok }, i) => ok || i < 8), rest = put.reduce((sum, one) => sum + one.count, 0) - shown.reduce((sum, one) => sum + one.count, 0);
    return { caption: null, lines: [...(put.some((one) => one.right) ? [] : [line(handsText(q, right), true, dist ? 0 : null)]), ...shown.map((one) => line(one.text, one.right, one.count)), ...(rest ? [line('Otras respuestas', false, rest)] : [])].sort((a, b) => b.good - a.good) };
  }
  const options = q.t === 'truefalse' ? [[true, 'Verdadero'], [false, 'Falso']] : (q.o ?? q.options ?? []).map((text, i) => [i, text]);
  return { caption: null, lines: options.map(([value, text]) => ({ mark: optionMark(q, value, { size }), body: text, label: text, good: value === right, tag: value === right ? 'Correcta' : null, n: votes(value) })) };
}
