// Los resultados en una hoja de cálculo, con la protección de fórmulas de siempre (docs/DEBERES.md §7.2). Parte 3.
// Es para su docente: lleva nombres y dice cuántas eran fáciles o difíciles. Se descarga; no se enseña en ninguna pantalla.
import { DIFFICULTIES } from '../../../shared/constants.js';
import { answerText, rightAnswer } from '../../../shared/formats.js';
import { textWithSound } from '../../../shared/sounds.js';
import { distributionCells } from '../../lib/answerStats.js';
import { tablesToCsv } from '../classReports.js';

const STATUS_TEXT = { todo: 'Sin empezar', half: 'A medias', done: 'Hecho' };
const yes = (value) => (value ? 'Sí' : 'No');

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createCsv(ctx, parts) {
  /** @returns {{ filename: string, body: string }} una tabla por personas y otra por cada parada, separadas por una línea en blanco */
  function csv(user, id) {
    const { stops, assignment } = parts.report.get(user, id), { people } = parts.people.list(user, id), loaded = parts.report.facts.load(id);
    const byPerson = [
      ['Alumno', 'Nombre en clase', 'Estado', 'Fecha', 'Fuera de plazo', 'Muy deprisa', 'No hace falta', 'A la primera', 'De', 'La mejor vez', 'De', 'Veces', 'Fallos arreglados', 'Mensaje', ...stops.flatMap((stop) => [stop.label, 'De']),
        ...(assignment.tailored ? stops.filter((stop) => stop.kind === 'questions' || stop.kind === 'mistakes').flatMap((stop) => Object.values(DIFFICULTIES).map((level) => `${stop.label} · ${level.name}`)) : [])],
      ...people.map((p) => [p.username, p.alias, STATUS_TEXT[p.status], p.dueDay, yes(p.late), yes(p.fast), yes(p.excused), p.first?.right, p.first?.total, p.best?.right, p.best?.total, p.best?.times, p.fixed?.[0], p.feedback,
        ...stops.flatMap((stop) => [p.stops[stop.id].right, p.stops[stop.id].total]),
        ...(assignment.tailored ? stops.filter((stop) => stop.kind === 'questions' || stop.kind === 'mistakes').flatMap((stop) => p.stops[stop.id].counts ?? ['', '', '', '']) : [])]),
    ];
    const tables = stops.map((stop) => {
      if (stop.kind === 'crossword') return [[stop.label, 'Pista', 'Se ha resistido a', 'De'], ...stop.words.map((word) => [word.word, word.clue, word.resisted, word.people])];
      if (stop.kind === 'calc') return [[stop.label, 'Resultado', 'Aciertos', 'Respuestas', 'Fallos que más se repiten'], ...stop.questions.map((q) => [q.text, q.result, q.correct, q.answers, q.wrong.map(({ answer, n }) => `${answer || 'en blanco'} (${n})`).join(', ')])];
      const cells = stop.questions.map((q) => distributionCells(ctx.services.maps.named(loaded.questions.get(q.id)), q.distribution)), columns = Array.from({ length: Math.max(4, ...cells.map((list) => list.length)) }, (_, i) => 'ABCDEF'[i]);
      return [
        [stop.label, 'Dificultad', 'Respuesta correcta', 'Aciertos', 'Respuestas', ...columns.flatMap((letter) => [`Opción ${letter}`, `Votos ${letter}`])],
        ...stop.questions.map((q, i) => { const own = ctx.services.maps.named(loaded.questions.get(q.id)); return [textWithSound(q), DIFFICULTIES[q.d]?.name ?? '', answerText(own, rightAnswer(own)), q.correct, q.answers, ...cells[i].flat()]; }),
      ];
    });
    return { filename: `deberes-${id}.csv`, body: tablesToCsv([byPerson, ...tables]) };
  }
  return { csv };
}
