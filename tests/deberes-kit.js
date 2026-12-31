// Utilidades de los tests de los deberes nuevos (tests/**/deberes-*.test.js). Mete en las TABLAS una clase, una tanda, una parada de cada
// tipo, personas y trabajos, sin pasar por el servicio: así cada parte prueba lo suyo sin esperar a las demás (docs/DEBERES.md §22.1).
//
//   const klass = await newClass(srv, { people: 3 });                       // { teacher, group, students: [Ana, Leo, Nora] }
//   const homework = putAssignment(srv, klass);                             // una parada de cada tipo, para toda la clase
//   homework.tasks.calc.id                                                  // el id de la parada
//   putWork(srv, homework, 'questions', klass.students[0], { right: 8 });   // la ha terminado con 8 de 10
//   finishAll(srv, homework, klass.students[0]);                            // todas hechas y el cofre dado
//
// Para hacer la parada del crucigrama, el servidor tiene que llevarlos: startTestServer({ crosswords: true }).
// Y lo que comparan «no se nota» y la lista cerrada: comparable(), unlisted(), hiddenKeys() y example().
import { readFileSync } from 'node:fs';
import { publicAssignment, stopLabel, titleOf } from '../shared/assignments.js';
import { bank } from '../shared/clasicos/calculo.js';
import { addDays, gameDay } from '../server/lib/dates.js';
import { keyOf } from '../server/services/assignments/texts.js';

const NAMES = ['Ana', 'Leo', 'Nora', 'Hugo', 'Aya', 'Marcos', 'Vera', 'Izan', 'Lola', 'Bruno', 'Carla', 'Dani'];
const SHARES = { 5: 2, 10: 3, 15: 4, 20: 5 };                          // comunes a medida (§3.2)
export const RECIPES = [[10, 0, 0, 0], [7, 3, 0, 0], [4, 6, 0, 0], [2, 7, 1, 0], [1, 5, 4, 0], [0, 4, 6, 0], [0, 2, 8, 0], [0, 1, 6, 3], [0, 0, 4, 6]];

/** Día de juego del servidor de pruebas, más `days`. */
export const dayIn = (srv, days = 0) => addDays(gameDay(srv.ctx.now()), days);
const json = JSON.stringify;
const insert = (srv, table, row) => Number(srv.db.prepare(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map((key) => `@${key}`).join(', ')})`).run(row).lastInsertRowid);

/* ───────── la clase ───────── */
let codes = 0;
/** Cuentas de verdad (por la API) y la clase, directa en las tablas. @param {{ people?: number, grade?: number, name?: string, teacher?: object }} [o] */
export async function newClass(srv, { people = 3, grade = 3, name = '3.º B', teacher = null } = {}) {
  const now = srv.ctx.now(), owner = teacher ?? await srv.registerUser({ teacher: true });
  const code = `KIT${String(codes += 1).padStart(3, '0')}`;
  const id = insert(srv, 'class_groups', { teacher_id: owner.id, name, grade, color: '#4CC9F0', code, created_at: now, updated_at: now });
  const klass = { teacher: owner, group: { id, name, grade, code }, students: [] };
  for (let i = 0; i < people; i += 1) klass.students.push(await addStudent(srv, klass, NAMES[i % NAMES.length]));
  return klass;
}
/** Una persona más en la clase, sin que nadie le reparta lo que ya había. */
export async function addStudent(srv, { group }, alias = null, account = null) {
  const student = account ?? await srv.registerUser({ grade: group.grade });
  srv.db.prepare('INSERT INTO class_group_members (group_id, user_id, alias, joined_at, joined_day) VALUES (?, ?, ?, ?, ?)').run(group.id, student.id, alias, srv.ctx.now(), dayIn(srv));
  return { ...student, alias };
}
export function putSubgroup(srv, { group }, students, { name = 'Cometa', icon = 'cometa' } = {}) {
  const id = insert(srv, 'class_subgroups', { group_id: group.id, name, icon, created_at: srv.ctx.now() });
  for (const student of students) srv.db.prepare('INSERT INTO class_subgroup_members (subgroup_id, user_id) VALUES (?, ?)').run(id, student.id);
  return id;
}

/* ───────── los textos ───────── */
/** Guarda una pregunta como la guarda el servicio (`real` en vez de `d`) y devuelve su clave. @param {number|null} [ownerId] docente, si es de un paquete propio */
export function putText(srv, question, ownerId = null) {
  const { d, real = d, ...rest } = question, body = json({ ...rest, real }), key = keyOf(ownerId, body);
  const media = /"(?:foto|audio):/.test(body) ? 1 : 0;
  srv.db.prepare('INSERT OR IGNORE INTO assignment_texts (key, owner_id, media, body) VALUES (?, ?, ?, ?)').run(key, ownerId, media, body);
  return key;
}
/** Preguntas de un planeta: [{ id, packId, d, t, q, o, a, x }], desde la `from`-ésima de esa dificultad. */
export const questionsOf = (srv, packId, d, count, from = 0) => srv.services.packs.get(packId).questions.filter((q) => q.d === d && !q.snd).slice(from, from + count).map((q) => ({ packId, ...q }));
export const textOf = (srv, key) => JSON.parse(srv.db.prepare('SELECT body FROM assignment_texts WHERE key = ?').pluck().get(key));

/** `count` operaciones enteras, como las guarda la parada. */
export function opsOf({ kind = 'resta', level = 3, step = 2, count = 5, tables = null } = {}) {
  const all = new Map();
  for (let n = 0; n < 10; n += 1) for (const op of bank({ n, level, kind, tables })[step - 1]) all.set(op.text, op);
  return [...all.values()].filter((_, i, list) => i % Math.max(1, Math.floor(list.length / count)) === 0).slice(0, count);
}

/* ───────── los deberes ───────── */
const PAY = (grade) => (grade <= 2 ? 1 : grade <= 4 ? 2 : 3);
const packOf = (srv, id) => { const { name, emoji, colors, style } = srv.services.packs.get(id); return { id, name, emoji, colors, style }; };
const subjects = (srv, ids) => Object.fromEntries(ids.map((id) => [id, srv.services.packs.get(id).subject]));
const DEFAULT_TASKS = [{ kind: 'questions', packIds: ['alfa'], count: 10 }, { kind: 'mistakes', packIds: ['alfa'], count: 5 }, { kind: 'calc', ops: ['resta'], tables: [], count: 5 }, { kind: 'crossword', puzzle: 'barrio-01', clues: 'auto' }];

/** Lo que va en `config` y `content` de una parada (§5), y las claves comunes a todos. */
function buildTask(srv, { grade }, task, { tailored, needs }) {
  const pay = PAY(grade), packIds = task.packIds ?? [], label = stopLabel(task, subjects(srv, packIds));
  if (task.kind === 'calc') {
    const step = task.step ?? 2, ops = opsOf({ kind: task.ops[0], level: grade, step, count: task.count, tables: task.tables.length ? task.tables : null });
    return { total: ops.length, pay, config: { label }, content: { ops, level: grade, step } };
  }
  if (task.kind === 'crossword') {
    const words = task.words ?? srv.services.crosswordContent.get(task.puzzle)?.rows.length ?? 5;       // sin crucigramas de prueba, las filas dan igual
    return { total: words, pay, config: { label, map: task.map ?? task.puzzle.replace(/-\d+$/, ''), secret: Boolean(task.boards), words }, content: task.boards ? { boards: task.boards } : { puzzle: task.puzzle } };
  }
  const take = (d, count, from = 0) => questionsOf(srv, packIds[0], d, count, from).map((q) => putText(srv, q));
  const config = { label, packs: packIds.map((id) => packOf(srv, id)), withSounds: false };
  if (!tailored) return { total: task.count, pay, config, content: { fixed: take(task.difficulty?.[0] ?? pay, task.count), common: [], bag: {} } };
  const levels = [1, 2, 3, 4].filter((d) => needs.some((r) => RECIPES[r][d - 1]));
  return { total: task.count, pay, config, content: { fixed: [], common: take(pay, SHARES[task.count] ?? 0), bag: Object.fromEntries(levels.map((d) => [d, take(d, Math.max(10, task.count), 10)])) } };
}

/** Reparto de una persona: las comunes que quepan en su receta y el resto de la bolsa (§3.2). */
function picksFor(content, count, r) {
  const want = RECIPES[r].map((n) => Math.round((n * count) / 10)), keys = [];
  for (let d = 1; d <= 4; d += 1) keys.push(...(content.bag[d] ?? []).slice(0, want[d - 1]));
  return { keys: [...content.common, ...keys].slice(0, count), r, own: 0, s: 0 };
}

/**
 * Unos deberes, ya visibles, con su tanda.
 * @param {object} klass de newClass()
 * @param {object} [o] title, note, audience, tailored, dueDay, tasks (paradas de la receta; por defecto, una de cada tipo), repeatable, fixes, closed,
 *   to: a quién (por defecto, toda la clase) · levels: { [userId]: receta 0-8 } a medida (los demás, la 3) · batchId · goal, goalNeed, goalStage, goalAt ·
 *   hidden: aún dentro de los 10 segundos · planId, planDay, requestKey
 * @returns {{ id: number, batchId: number, groupId: number, dueDay: string, tasks: Record<string, { id: number, kind: string, total: number, content: object }>, list: object[], people: Record<number, object> }}
 *   tasks va por tipo (la primera de cada uno); list, en orden
 */
export function putAssignment(srv, klass, {
  title, note = '', audience = 'class', tailored = false, dueDay = dayIn(srv, 3), tasks = DEFAULT_TASKS, repeatable = true, fixes = true, closed = false, to = klass.students, levels = {},
  batchId = null, goal = false, goalNeed = null, goalStage = 0, goalAt = null, hidden = false, planId = null, planDay = null, requestKey = null, minutes = 10,
} = {}) {
  return srv.db.transaction(() => {
    const now = srv.ctx.now(), { group } = klass, levelOf = (student) => levels[student.id] ?? 3;
    const batch = batchId ?? insert(srv, 'assignment_batches', { group_id: group.id, goal: goal ? 1 : 0, goal_need: goalNeed, goal_stage: goalStage, goal_at: goalAt, created_at: now });
    const recipe = {
      v: 1, title: title ?? '', note, groupIds: [group.id], audience: audience === 'some' ? { kind: 'some', userIds: to.map((s) => s.id), subgroupIds: [] } : audience === 'rest' ? { kind: 'rest', batchId: batch } : { kind: 'class' },
      due: { day: dueDay }, tailored, repeatable, fixes, goal, turns: false, tasks, people: {}, seed: 1,
    };
    const id = insert(srv, 'assignments', {
      batch_id: batch, group_id: group.id, title: title ?? titleOf(tasks, subjects(srv, tasks.flatMap((task) => task.packIds ?? []))), note, audience, tailored: tailored ? 1 : 0, due_day: dueDay, minutes,
      repeatable: repeatable ? 1 : 0, fixes: fixes ? 1 : 0, visible_at: hidden ? now + 10_000 : now - 1, closed_at: closed ? now : null, created_at: now - 10_001, request_key: requestKey, plan_id: planId, plan_day: planDay, recipe: json(recipe),
    });
    const list = tasks.map((task, pos) => {
      const built = buildTask(srv, group, task, { tailored, needs: to.map(levelOf) });
      return { ...built, kind: task.kind, id: insert(srv, 'assignment_tasks', { assignment_id: id, pos, kind: task.kind, total: built.total, pay: built.pay, config: json(built.config), content: json(built.content) }) };
    });
    const people = {};
    for (const student of to) {
      const picks = tailored ? Object.fromEntries(list.filter((task) => task.content.bag).map((task) => [task.id, picksFor(task.content, task.total, levelOf(student))])) : null;
      insert(srv, 'assignment_people', { assignment_id: id, user_id: student.id, picks: picks && json(picks) });
      people[student.id] = picks;
    }
    const byKind = {};
    for (const task of list) byKind[task.kind] ??= task;
    return { id, batchId: batch, groupId: group.id, dueDay, tasks: byKind, list, people };
  })();
}

/** Las preguntas (u operaciones) que le tocan a esa persona, enteras, en el orden guardado. */
export function itemsOf(srv, assignment, task, student) {
  if (task.kind === 'calc') return task.content.ops.map((op, i) => ({ id: `calc:${task.id}:${i + 1}`, op, a: String(op.result), t: 'write' }));
  if (task.kind === 'crossword') return srv.services.crosswordContent.get(task.content.puzzle).rows;
  return (assignment.people[student.id]?.[task.id]?.keys ?? task.content.fixed).map((key) => ({ key, ...textOf(srv, key) }));
}
const wrongFor = (item) => (item.t === 'truefalse' ? !item.a : item.t === 'multiple' ? (item.a + 1) % item.o.length : String(Number(item.a) + 1));

/**
 * Un trabajo de una parada, terminado o a medias.
 * @param {string|object} which tipo de parada ('questions') o la parada
 * @param {{ right?: number, answered?: number, number?: number, ms?: number, late?: boolean, voided?: boolean, at?: number, blind?: number, stars?: number, told?: number[] }} [o]
 *   right: cuántas acierta (las primeras; por defecto, todas) · answered: solo ha contestado esas (a medias) · ms: lo que tarda en cada una · told: filas del crucigrama que le enseñaron
 */
export function putWork(srv, assignment, which, student, { right = Infinity, answered = null, number = 1, ms = 6000, late = false, voided = false, at = srv.ctx.now(), blind = 0, stars = 3, told = [] } = {}) {
  const task = typeof which === 'string' ? assignment.tasks[which] : which, items = itemsOf(srv, assignment, task, student), crossword = task.kind === 'crossword';
  const done = answered === null, count = answered ?? items.length;
  const answers = crossword ? [] : items.slice(0, count).map((item, i) => ({ id: item.id, answer: i < right ? item.a : wrongFor(item), correct: i < right, ms }));
  const correct = crossword ? items.length - told.length : answers.filter((entry) => entry.correct).length;
  return insert(srv, 'assignment_work', {
    task_id: task.id, user_id: student.id, number, correct: done || !crossword ? correct : 0, total: items.length, score: 0, blind, late: late ? 1 : 0, void: voided ? 1 : 0, started_at: at - 60_000, updated_at: at, finished_at: done ? at : null,
    question_order: json(crossword ? [] : items.map((item) => item.id)), answers: json(answers),
    result: crossword && done ? json({ stars, rows: items.map((row, i) => ({ row: i, word: row.w, tries: told.includes(i) ? 4 : 0, letters: 0, told: told.includes(i), other: false })) }) : null,
  });
}
/** Todas las paradas hechas, con la hora de acabar y su cofre. @param {{ right?: number, chest?: string, late?: boolean, at?: number }} [o] `right` vale para preguntas y cuentas */
export function finishAll(srv, assignment, student, { right = Infinity, chest = 'wood', late = false, at = srv.ctx.now(), ...rest } = {}) {
  for (const task of assignment.list) putWork(srv, assignment, task, student, { right, late, at, ...rest });
  setPerson(srv, assignment, student, { finished_at: at, late: late ? 1 : 0, chest });
}
/** Cambia columnas de su fila: { due_day, excused_at, feedback, feedback_at, seen_at, fixes, goal_at… }. */
export function setPerson(srv, assignment, student, fields) {
  srv.db.prepare(`UPDATE assignment_people SET ${Object.keys(fields).map((key) => `${key} = @${key}`).join(', ')} WHERE assignment_id = @assignment AND user_id = @user`).run({ ...fields, assignment: assignment.id, user: student.id });
}
/** Las misiones salen al azar para cada cuenta: así dos personas tienen las mismas, para poder compararlas. */
export async function sameMissions(srv, one, other) {
  for (const who of [one, other]) await who.client.get('/api/missions');
  srv.db.transaction(() => {
    srv.db.prepare('DELETE FROM missions_state WHERE user_id = ?').run(other.id);
    srv.db.prepare('INSERT INTO missions_state (user_id, period, period_key, mission_id, slot, progress, target, data) SELECT ?, period, period_key, mission_id, slot, progress, target, data FROM missions_state WHERE user_id = ?').run(other.id, one.id);
  })();
}
export const personRow = (srv, assignment, student) => srv.db.prepare('SELECT * FROM assignment_people WHERE assignment_id = ? AND user_id = ?').get(assignment.id, student.id);
export const workRows = (srv, task, student) => srv.db.prepare('SELECT * FROM assignment_work WHERE task_id = ? AND user_id = ? ORDER BY number').all(task.id, student.id);

/** Un borrador, uno guardado o un programado. `fields`, columnas de assignment_plans. */
export const putPlan = (srv, { teacher, group }, { kind = 'schedule', recipe = {}, ...fields } = {}) => insert(srv, 'assignment_plans', {
  teacher_id: teacher.id, kind, recipe: json({ v: 1, title: '', note: '', groupIds: [group.id], audience: { kind: 'class' }, due: { weekday: 5 }, tailored: false, repeatable: true, fixes: true, goal: true, turns: false, tasks: DEFAULT_TASKS.slice(0, 1), people: {}, seed: 1, ...recipe }),
  created_at: srv.ctx.now(), updated_at: srv.ctx.now(), ...fields,
});

/* ───────── el ejemplo de la API ───────── */
/** tests/fixtures/deberes-api.json, leído de nuevo cada vez: se puede estropear sin miedo. */
export const example = () => JSON.parse(readFileSync(new URL('./fixtures/deberes-api.json', import.meta.url), 'utf8'));

/* ───────── «no se nota» y la lista cerrada (§21, 1 y 17) ───────── */
/** Caminos de lo que NO está en la lista cerrada: ['question.d']. Vacío = todo lo que lleva puede salir. */
export function unlisted(body) {
  const found = [];
  const walk = (all, kept, path) => {
    if (!all || typeof all !== 'object') return;
    for (const [key, child] of Object.entries(all)) {
      const at = Array.isArray(all) ? `${path}[${key}]` : path ? `${path}.${key}` : key;
      if (kept === undefined || !Object.hasOwn(Object(kept), key)) found.push(at); else walk(child, kept[key], at);
    }
  };
  walk(body, publicAssignment(body), '');
  return found;
}

/** Lo que nunca puede llevar una respuesta de este modo, esté donde esté. Las de antes (`homework` de su tarjeta) siguen diciendo su dificultad. */
const HIDDEN = new Set('d real difficulty currentDifficulty finalDifficulty difficultyChange score points pay stars bestStars newStars bag secretPrize tailored audience recipe concept concepts picks shift side counts group subgroups need goalNeed people started userIds userId username alias request_key planId excused excusedAt op a ok x key order'.split(' '));
export function hiddenKeys(body, path = '') {
  if (!body || typeof body !== 'object') return [];
  return Object.entries(body).flatMap(([key, child]) => {
    const at = path ? `${path}.${key}` : key;
    if ((key === 'homework' && path.includes('card')) || key === 'about') return [];         // la tarjeta de los de antes, y el repaso (lleva `x`: es una ya contestada)
    return [...(HIDDEN.has(key) && !(key === 'ok' && path === '') && !Array.isArray(body) ? [at] : []), ...hiddenKeys(child, at)];
  });
}

const VARIES = new Set(['id', 'gameId', 'taskId', 'assignmentId', 'startedAt', 'finishedAt', 'serverTime', 'expiresInMs', 'remainingMs', 'lastAt', 'completedAt', 'createdAt', 'nextDayInMs', 'resetsInMs', 'ms', 'avgMs', 'durationMs']);
const QUESTION_OWN = 'packId t q options kind unit maxLength ends image optionImages map sound left right items hands canSkipSound'.split(' ');
const SOLVED_OWN = 'answer correctAnswer explanation say texts steps questionId reportId reportRev'.split(' ');
/**
 * Una respuesta lista para comparar con la de otra persona: sin los números que cambian de una a otra (ids, horas) y sin las preguntas ni sus
 * textos, que es lo ÚNICO que puede ser distinto. Lo demás tiene que ser igual, campo a campo.
 */
export function comparable(value, name = '') {
  if (Array.isArray(value)) return value.map((item) => comparable(item, name));
  if (!value || typeof value !== 'object') return value;
  const isQuestion = name === 'question' || name === 'lastQuestion' || name === 'answers', own = new Set([...(isQuestion ? QUESTION_OWN : []), ...(isQuestion || name === 'result' ? SOLVED_OWN : [])]);
  return Object.fromEntries(Object.entries(value).filter(([key]) => !own.has(key)).map(([key, child]) => [key, name === 'about' && child !== null ? '·' : VARIES.has(key) ? (child === null ? null : typeof child) : comparable(child, key)]));
}
