// Lo que hay guardado de unos deberes, leído UNA vez y listo para contarlo: lo usan los resultados, la lista de personas, la pizarra, la ficha y
// la hoja de cálculo (docs/DEBERES.md §5, §9 y §13). Parte 3. Solo lee.
//
//   «A la primera» es siempre el intento de `number` más bajo con void = 0 · toda consulta une con class_group_members · quien «no hace falta que
//   los haga» no entra en ninguna cuenta · las respuestas rápidas y las paradas a ciegas se marcan aquí y se quitan en insight.js.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASSIGNMENTS, charsOf, CONCEPTS, isBlind, isBlindStop, isFast, isPlural, shortSubject } from '../../../shared/assignments.js';
import { parseJson } from '../../db/index.js';
import { addDays, gameDay } from '../../lib/dates.js';
import { byName } from '../groups/common.js';
import { firstTrySql } from './common.js';
import { startOf } from './goal.js';

const DAY_MS = 86_400_000;
/** La dificultad de un curso: 1.º-2.º fácil, 3.º-4.º media, 5.º-6.º difícil. */
export const levelOfGrade = (grade) => (grade <= 2 ? 1 : grade <= 4 ? 2 : 3);
const calcKey = (id, label) => ({ id: `calc:${id}`, kind: 'calc', label, plural: isPlural(label) || id === 'dobles' });

export function createFacts(ctx, parts) {
  const { db } = ctx;
  const sql = {
    assignment: db.prepare(`SELECT id, batch_id AS batchId, group_id AS groupId, title, note, audience, tailored, due_day AS dueDay, minutes, repeatable, fixes,
      visible_at AS visibleAt, closed_at AS closedAt, created_at AS createdAt, plan_id AS planId FROM assignments WHERE id = ?`),
    group: db.prepare('SELECT id, name, color, grade FROM class_groups WHERE id = ?'),
    commonGrade: db.prepare('SELECT u.grade FROM class_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? GROUP BY u.grade ORDER BY COUNT(*) DESC, u.grade LIMIT 1').pluck(),
    tasks: db.prepare('SELECT id, assignment_id AS assignmentId, pos, kind, total, config, content FROM assignment_tasks WHERE assignment_id IN (SELECT value FROM json_each(?)) ORDER BY assignment_id, pos'),
    people: db.prepare(`SELECT p.assignment_id AS assignmentId, p.user_id AS userId, m.alias, u.username, u.equipped_avatar AS avatar, p.due_day AS ownDay, p.finished_at AS finishedAt, p.late,
        p.feedback, p.feedback_at AS feedbackAt, p.seen_at AS seenAt, p.picks, p.fixes, p.excused_at AS excusedAt
      FROM assignment_people p JOIN assignments a ON a.id = p.assignment_id JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id
      JOIN users u ON u.id = p.user_id WHERE p.assignment_id = @id AND (@userId IS NULL OR p.user_id = @userId)`),
    works: db.prepare(`SELECT w.task_id AS taskId, w.user_id AS userId, w.number, ${firstTrySql('w')} AS correct, w.total, w.blind, w.updated_at AS updatedAt, w.finished_at AS finishedAt, w.answers, w.result
      FROM assignment_work w JOIN assignment_tasks k ON k.id = w.task_id JOIN assignments a ON a.id = k.assignment_id
      JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = w.user_id WHERE k.assignment_id = @id AND w.void = 0 AND (@userId IS NULL OR w.user_id = @userId) ORDER BY w.number`),
    // Lo contestado a la primera en una clase desde un momento: una fila por parada y persona
    firsts: db.prepare(`SELECT w.task_id AS taskId, w.user_id AS userId, w.blind, w.updated_at AS updatedAt, w.answers, p.picks, k.assignment_id AS assignmentId
      FROM assignments a JOIN assignment_tasks k ON k.assignment_id = a.id AND k.kind != 'crossword' JOIN assignment_work w ON w.task_id = k.id AND w.void = 0
      JOIN assignment_people p ON p.assignment_id = a.id AND p.user_id = w.user_id AND p.excused_at IS NULL
      JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = w.user_id
      WHERE a.group_id = @groupId AND w.updated_at >= @since AND w.updated_at < @until AND (@userId IS NULL OR w.user_id = @userId)
        AND w.number = (SELECT MIN(o.number) FROM assignment_work o WHERE o.task_id = w.task_id AND o.user_id = w.user_id AND o.void = 0)`),
  };

  // ───────── de qué va cada pregunta ─────────

  let concepts = null;
  /** Contenido principal de cada pregunta de Mates y Lengua: { packId: { of: { idPregunta: idContenido }, names: Map id → { label, short } } }. */
  function conceptsOf(packId) {
    if (!CONCEPTS.packs.includes(packId)) return null;
    concepts ??= Object.fromEntries(CONCEPTS.packs.map((id) => {
      try {
        const data = JSON.parse(readFileSync(join(ctx.config.CONTENT_DIR, 'conceptos', `${id}.json`), 'utf8'));
        return [id, { of: data.questions, names: new Map(data.concepts.map((one) => [one.id, one])) }];
      } catch { return [id, null]; }                                       // contenido de prueba, o sin repartir: se queda sin contenidos
    }));
    return concepts[packId];
  }
  function conceptKey({ id, packId }) {
    const all = conceptsOf(packId), concept = all?.of[id]?.[0], found = concept && concept !== CONCEPTS.never ? all.names.get(concept) : null;
    return found ? { id: `concept:${packId}:${concept}`, kind: 'concept', label: found.short, plural: isPlural(found.short) } : null;
  }
  /** «Matemáticas»: la asignatura; si no, el nombre del paquete tal como iba en los deberes. */
  const packLabel = (packId, config = null) => shortSubject(ctx.services.packs.get(packId)?.subject) || config?.packs?.find((pack) => pack.id === packId)?.name || ctx.services.packs.get(packId)?.name || ctx.services.customPacks?.lookOf(packId)?.name || 'Tus preguntas';

  // ───────── las paradas ─────────

  const parseTask = (row) => ({ ...row, config: parseJson(row.config, {}), content: parseJson(row.content, {}) });
  const keysIn = ({ content }, picks) => [...(content.fixed ?? []), ...(content.common ?? []), ...Object.values(content.bag ?? {}).flat(), ...(picks?.keys ?? [])];
  /** Las cuentas de una persona en esa parada: las suyas si van a medida; si no, las de todos. */
  const opsIn = ({ content }, picks) => picks?.ops ?? content.ops ?? [];

  /** Preguntas guardadas, por su id. @param {string[]} keys @returns {Map<string, object>} con `d` = la dificultad DE VERDAD (no la de pagar) */
  function questionsOf(keys) {
    const texts = parts.texts.read([...new Set(keys)]);
    return new Map([...texts].map(([key, text]) => [text.id, { ...text, key, d: text.real ?? text.d, chars: charsOf(text) }]));
  }

  /**
   * Lo que alguien ha contestado en una parada, respuesta a respuesta, con lo que hace falta para juzgarla.
   * @returns {Array<{ id, answer, correct, ms, fast, blind, skip, d, op?, question?, keys: object[] }>}  blind: la parada entera es a ciegas
   */
  function entriesOf(task, { answers, blind }, { picks, questions, notYet = new Set() }) {
    const list = parseJson(answers, []), ops = task.kind === 'calc' ? opsIn(task, picks) : null, out = [];
    let blinds = 0;
    for (const entry of list) {
      if (ops) {
        const op = ops[Number(String(entry.id).split(':')[2]) - 1];
        if (!op) continue;
        const { id, label } = parts.calc.conceptOf(op);
        if (isBlind(entry)) blinds += 1;
        out.push({ ...entry, op, d: null, fast: isFast(entry), skip: false, keys: [calcKey(id, label)] });
        continue;
      }
      const question = questions.get(entry.id);
      if (!question) continue;
      if (isBlind(entry, question.chars)) blinds += 1;
      const concept = conceptKey(question);
      out.push({
        ...entry, question, d: question.d, fast: isFast(entry, question.chars), skip: notYet.has(entry.id),
        keys: [...(concept ? [concept] : []), { id: `pack:${question.packId}`, kind: 'pack', label: packLabel(question.packId, task.config), plural: false }],
      });
    }
    const whole = isBlindStop(Math.max(blind, blinds), list.length);
    return out.map((entry) => ({ ...entry, blind: whole }));
  }

  /** Lo marcado «No lo hemos dado» en esa clase (parte 1). */
  const notYetOf = (user, groupId) => new Set(parts.manage.notYet(user, { groupId }).ids);
  const gradeOf = (group) => group.grade ?? sql.commonGrade.get(group.id) ?? 3;
  const today = () => gameDay(ctx.now());

  // ───────── unos deberes ─────────

  /**
   * Todo lo de unos deberes que ya se sabe que son de quien pregunta. Con `userId`, solo lo de esa persona (la ficha pide muchos a la vez).
   * @returns {{ a, group, grade, tasks, people, active, first: (task, userId) => work|undefined, tries: (task, userId) => work[], questions: Map, picksOf }}
   *   people: todas, por orden alfabético · active: sin las de «No hace falta que los haga»
   */
  function load(id, userId = null) {
    const a = sql.assignment.get(id), group = sql.group.get(a.groupId), tasks = sql.tasks.all(JSON.stringify([id])).map(parseTask), works = new Map();
    a.tailored = Boolean(a.tailored);
    for (const work of sql.works.all({ id, userId })) works.set(`${work.taskId}:${work.userId}`, [...(works.get(`${work.taskId}:${work.userId}`) ?? []), work]);
    const people = sql.people.all({ id, userId }).map((row) => ({ ...row, late: Boolean(row.late), picks: parseJson(row.picks, null), fixes: parseJson(row.fixes, []) ?? [] })).sort(byName);
    const picksOf = (person, task) => person.picks?.[task.id] ?? null;
    const questions = questionsOf(tasks.flatMap((task) => [...keysIn(task), ...people.flatMap((person) => picksOf(person, task)?.keys ?? [])]));
    const tries = (task, userId) => works.get(`${task.id}:${userId}`) ?? [], first = (task, userId) => tries(task, userId)[0], read = new Map();
    return {
      a, group, grade: gradeOf(group), tasks, people, active: people.filter((person) => person.excusedAt === null), tries, first, questions, picksOf,
      /** entriesOf() de una persona en una parada, a la primera. Se guarda: lo piden la frase, las paradas y la pizarra. */
      entriesOf(task, person) {
        const at = `${task.id}:${person.userId}`, work = first(task, person.userId);
        if (!read.has(at)) read.set(at, work ? entriesOf(task, work, { picks: picksOf(person, task), questions }) : []);
        return read.get(at);
      },
    };
  }

  const answersIn = (work) => parseJson(work.answers, []).length;
  /** Lo que hizo una persona en una parada, a la primera. @returns {{ status, right, total, stars, helps, told, counts }} */
  function stopOf(loaded, person, task) {
    const work = loaded.first(task, person.userId), result = work?.finishedAt ? parseJson(work.result, null) : null, picks = loaded.picksOf(person, task), counts = [0, 0, 0, 0];
    const level = new Map([...loaded.questions.values()].map((q) => [q.key, q.d])), mixed = loaded.a.tailored && picks?.keys;
    if (mixed) for (const key of picks.keys) counts[(level.get(key) ?? 1) - 1] += 1;
    return {
      status: !work ? 'todo' : work.finishedAt ? 'done' : 'half', right: work ? work.correct : null, total: work?.total ?? task.total,
      stars: result?.stars ?? null, helps: result ? result.rows.reduce((n, row) => n + (row.letters ?? 0), 0) + result.rows.filter((row) => row.told).length : null, told: result ? result.rows.filter((row) => row.told).length : null,
      counts: mixed ? counts : null,
    };
  }
  /** ¿Alguna parada sin tiempo de leer? [falladas deprisa, contestadas], de la peor. */
  function blindOf(loaded, person) {
    const found = loaded.tasks.filter((task) => task.kind !== 'crossword').flatMap((task) => {
      const work = loaded.first(task, person.userId);
      if (!work || !loaded.entriesOf(task, person).some((entry) => entry.blind)) return [];
      const fast = loaded.entriesOf(task, person).filter((entry) => entry.fast && !entry.correct).length;
      return [[Math.max(work.blind, fast), answersIn(work)]];
    });
    return found.sort((a, b) => b[0] / b[1] - a[0] / a[1])[0] ?? null;
  }
  /** Una persona en unos deberes: Person (§7.2). Sin «nombre en clase» va con su apodo: nadie sale en blanco. @param {object} loaded lo de load() */
  function personOf(loaded, person) {
    const { a, tasks } = loaded, due = person.ownDay ?? a.dueDay, stops = {}, sum = (list, name) => list.reduce((n, one) => n + one[name], 0);
    const all = tasks.map((task) => loaded.tries(task, person.userId)), done = person.finishedAt !== null, blind = blindOf(loaded, person), finished = all.map((list) => list.filter((work) => work.finishedAt !== null)).filter((list) => list.length);
    for (const task of tasks) stops[task.id] = stopOf(loaded, person, task);
    const best = finished.map((list) => list.reduce((top, work) => (work.correct > top.correct ? work : top)));
    return {
      userId: person.userId, alias: person.alias ?? person.username, avatar: person.avatar, username: person.username,
      status: done ? 'done' : all.some((list) => list.length) ? 'half' : 'todo', late: done ? person.late : today() > due, dueDay: due, extended: person.ownDay !== null, tailored: a.tailored && person.picks !== null,
      feedback: person.feedback ?? '', feedbackSeen: person.seenAt !== null, excused: person.excusedAt !== null, fast: blind !== null, blind,
      first: done && finished.length ? { right: sum(finished.map((list) => list[0]), 'correct'), total: sum(finished.map((list) => list[0]), 'total') } : null,
      best: done && finished.length ? { right: sum(best, 'correct'), total: sum(best, 'total'), times: Math.max(...finished.map((list) => list.length)) } : null,
      fixed: person.fixes.length ? [person.fixes.filter((fix) => fix.ok).length, person.fixes.length] : null, stops,
    };
  }

  // ───────── lo contestado en una clase ─────────

  /**
   * Lo contestado a la primera en los deberes nuevos de una clase, por persona.
   * @param {object} group { id, grade } @param {{ user: object, userId?: number|null, since: number, until?: number }} o since, until: ms
   * @returns {Map<number, object[]>} userId → entradas de entriesOf, más { day, at, assignmentId, level: 1 si es de la dificultad de su curso o más }
   */
  function answered(group, { user, userId = null, since, until = Number.MAX_SAFE_INTEGER }) {
    const rows = sql.firsts.all({ groupId: group.id, userId, since, until }), byUser = new Map();
    if (!rows.length) return byUser;
    const tasks = new Map(sql.tasks.all(JSON.stringify([...new Set(rows.map((row) => row.assignmentId))])).map((row) => [row.id, parseTask(row)]));
    for (const row of rows) row.picks = parseJson(row.picks, null)?.[row.taskId] ?? null;
    const questions = questionsOf([...[...tasks.values()].flatMap((task) => keysIn(task)), ...rows.flatMap((row) => row.picks?.keys ?? [])]);
    const notYet = notYetOf(user, group.id), grade = gradeOf(group), own = levelOfGrade(grade);
    for (const row of rows) {
      const day = gameDay(row.updatedAt), list = byUser.get(row.userId) ?? [];
      for (const entry of entriesOf(tasks.get(row.taskId), row, { picks: row.picks, questions, notYet })) {
        list.push({ ...entry, day, at: row.updatedAt, assignmentId: row.assignmentId, level: entry.op ? Number(entry.op.level >= grade) : Number(entry.d >= own) });
      }
      byUser.set(row.userId, list);
    }
    return byUser;
  }
  /**
   * El mes con el que se dice «les cuesta» (§13.1): el último mientras estén en plazo y, después, el que acabó con esos deberes (su fecha o quien los terminó más
   * tarde). Así lo que dicen unos resultados no cambia con los meses.
   */
  function monthOf(loaded, options) {
    const { a, group, active, tasks, first } = loaded, dues = active.map((person) => person.ownDay ?? a.dueDay), last = [a.dueDay, ...dues].sort().at(-1);
    const done = Math.max(0, ...active.flatMap((person) => tasks.map((task) => (first(task, person.userId)?.finishedAt ?? -1) + 1)));
    const until = Math.min(ctx.now() + 1, Math.max(startOf(addDays(last, 1)), done));
    return answered(group, { ...options, since: until - ASSIGNMENTS.weakDays * DAY_MS, until });
  }

  // ───────── una pregunta, como la ve su docente ─────────

  const packName = (packId) => packLabel(packId);
  /** TeacherQuestion (§7.1), con la solución. */
  function teacherQuestion({ key, chars, real, ...question }) {
    void key; void chars; void real;
    return ctx.services.homework.tools.teacherQuestion(question, new Map([[question.packId, packName(question.packId)]]));
  }

  return { load, personOf, answered, monthOf, notYetOf, gradeOf, today, teacherQuestion, packLabel, opsIn };
}
