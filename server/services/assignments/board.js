// La pizarra «Repasamos juntos» (docs/DEBERES.md §13.5): lo que más se ha resistido, para verlo toda la clase a la vez. Parte 3. No guarda nada.
// Se proyecta: aquí no viaja NI quién NI cuántos lo fallaron, ni el título de los deberes.
import { bank, KIND_IDS, TABLES } from '../../../shared/clasicos/calculo.js';
import { ASSIGNMENTS } from '../../../shared/assignments.js';
import { errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { reasonError } from '../groups/common.js';
import { calcTrick } from './common.js';
import { shownSays } from './insight.js';

const EMPTY = { question: null, op: null, word: null, trick: '', steps: null, hasSimilar: false };

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createBoard(ctx, parts) {
  const similarTo = (id) => ctx.services.assignments.similar(id, { exclude: [] });
  const calcItem = (op) => ({ ...EMPTY, type: 'calc', op: { text: op.text, result: op.result, kind: op.kind, level: op.level, step: op.step, table: op.table ?? null }, trick: calcTrick(op), steps: parts.calc.stepsOf(op), hasSimilar: true });
  const questionItem = (question, hasSimilar) => ({ ...EMPTY, type: 'question', question, trick: question.x ?? '', hasSimilar });

  /** De más a menos falladas, solo con 5 respuestas o más y 3 fallos o más; si se llega desde una frase, las suyas primero. @returns {{ groupId: number, items: object[] }} groupId: salir lleva a la clase */
  function items(user, id, { say = null } = {}) {
    const { facts, missesOf, sumsOf, wordsOf, saysFacts } = parts.report, loaded = facts.load(id), notYet = facts.notYetOf(user, loaded.group.id), found = [];
    for (const task of loaded.tasks) {
      if (task.kind === 'crossword') for (const line of wordsOf(loaded, task)) found.push({ keys: [`word:${line.word}`], answers: line.people, wrong: line.resisted, make: () => ({ ...EMPTY, type: 'word', word: { clue: line.clue, answer: line.word } }) });
      else if (task.kind === 'calc') for (const line of sumsOf(loaded, task, { clean: true })) found.push({ keys: [`calc:${parts.calc.conceptOf(line.op).id}`], answers: line.answers, wrong: line.answers - line.correct, make: () => calcItem(line.op) });
      else for (const line of missesOf(loaded, task, { notYet, clean: true })) {
        found.push({ keys: [`question:${line.q.id}`, ...keysOf(loaded, task, line)], answers: line.answers, wrong: line.wrong, make: () => questionItem(facts.teacherQuestion(line.q), similarTo(line.q.id) !== null) });
      }
    }
    const first = say && shownSays(saysFacts(user, loaded)).some((one) => one.say.id === say) ? say : null, isFirst = ({ keys }) => Number(first !== null && keys.includes(first));
    const chosen = found.filter((line) => line.answers >= ASSIGNMENTS.boardAnswers && line.wrong >= ASSIGNMENTS.boardMisses)
      .sort((a, b) => isFirst(b) - isFirst(a) || b.wrong / b.answers - a.wrong / a.answers || b.wrong - a.wrong);
    return { groupId: loaded.group.id, items: chosen.slice(0, ASSIGNMENTS.boardItems).map((line) => line.make()) };
  }
  /** De qué va una pregunta («concept:mates:fracciones», «pack:mates»), para las que vienen de esa frase. */
  function keysOf(loaded, task, line) {
    for (const person of loaded.active) { const entry = loaded.entriesOf(task, person).find((one) => one.id === line.q.id); if (entry) return entry.keys.map((key) => key.id); }
    return [];
  }

  /** La cuenta entera a partir de lo que manda la pantalla (la de BoardItem): solo vale si es una de las que hace el juego. */
  function opOf(value) {
    const { text, kind, level, step, table = null } = v.object(value, 'cuenta', { field: 'op' }), known = typeof text === 'string' && text.length <= 40 && KIND_IDS.includes(kind) && [1, 2, 3, 4, 5, 6].includes(level) && [1, 2, 3].includes(step) && (table === null || TABLES.includes(table));
    const digits = known ? [...new Set(text.match(/\d/g))].map(Number) : [], tables = table === null ? null : [table];
    for (const n of digits) {
      const op = bank({ n, level, kind, tables })[step - 1].find((one) => one.text === text);
      if (op) return table === null ? op : { ...op, table };
    }
    throw errors.validation('Esa cuenta no vale.', { field: 'op' });
  }

  /** Otra parecida a una pregunta o a una cuenta. @returns {{ item: object|null }} null = no hay */
  function similar(user, { groupId, id, op }) {
    void groupId;
    if (op !== undefined && op !== null) {
      if (!parts.calc.available()) throw reasonError('calc_unavailable', 'Ahora mismo no hay cuentas.');
      const next = parts.calc.again(opOf(op));
      return { item: next ? calcItem(next) : null };
    }
    const other = similarTo(v.string(id, 'pregunta', { field: 'id', max: 80 })), question = other ? ctx.services.questions.getQuestion(other) : null;
    if (!question) return { item: null };
    const look = ctx.services.questions.isProviderPack(question.packId) ? ctx.services.customPacks.lookOf(question.packId) : null;
    if (look && look.authorId !== user.id) return { item: null };                          // las de otro docente no se enseñan nunca
    return { item: questionItem(parts.report.facts.teacherQuestion({ ...question }), similarTo(question.id) !== null) };
  }

  return { items, similar };
}
