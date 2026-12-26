// La receta (docs/DEBERES.md §6): comprobarla y sacarla de unos deberes ya mandados. Es una sola para mandar, borradores, guardados,
// programados, «Otra vez», refuerzo y reto. Aquí no se elige ninguna pregunta: eso es de build.js.
//
//   check(user, recipe)                  para mandar: todo tiene que estar y valer HOY (planetas encendidos, gente de la clase, topes)
//   check(user, recipe, { draft })       un borrador: se limpia y se rellena lo que falte; lo que no valga se deja en su valor de partida
//   check(user, recipe, { kept })        uno guardado con estrella: como un borrador, pero con alguna parada
//   check(user, recipe, { schedule })    un programado: como para mandar, con la entrega en día de la semana
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASSIGNMENTS, CALC_OPS, CONCEPTS, STOP_KINDS } from '../../../shared/assignments.js';
import { KINDS, TABLES } from '../../../shared/clasicos/calculo.js';
import { GROUPS } from '../../../shared/constants.js';
import { parsePuzzleId } from '../../../shared/crosswords.js';
import { parseJson } from '../../db/index.js';
import { addDays, gameDay, isDay } from '../../lib/dates.js';
import { AppError, errors } from '../../lib/errors.js';
import { messageWords } from '../../lib/messagePuzzle.js';
import { isBlank } from '../../../shared/ownWords.js';
import { v } from '../../lib/validate.js';
import { parseText, reasonError } from '../groups/common.js';

const MAX_PACKS = 60, MAX_POOL = 200, SEED_MAX = 2 ** 31 - 1;
const CLUES = ['auto', 'easy', 'hard'];
const randomSeed = () => Math.floor(Math.random() * SEED_MAX);
const bad = (reason, message, details = {}) => errors.validation(message, { reason, ...details });

/** ¿Son «los mismos deberes»? Lo que se elige, sin la gente, la fecha, el título ni lo que sacó el azar. @param {object} recipe */
export const signatureOf = (recipe) => JSON.stringify([Boolean(recipe.tailored), (recipe.tasks ?? []).map(({ kind, packIds, concept, difficulty, count, shift, sounds, fixed, ops, tables, carry, secret, map, puzzle, clues, words, auto }) => [
  kind, packIds ?? null, concept ?? null, difficulty ?? null, count ?? null, shift || 0, Boolean(sounds), fixed ?? [], ops ?? null, tables ?? null, Boolean(carry), words && auto ? 'auto' : secret ?? null, secret ? map : null, puzzle ?? null, clues ?? null, (Array.isArray(words) ? words : null)?.map(({ word, clue }) => [word, clue]) ?? null,
])]);

/** ¿Alguno de esos textos descubre la palabra secreta? Palabras enteras, sin tildes ni mayúsculas. @returns {string|null} el campo que la dice */
export function secretIn(recipe, { title = recipe.title, note = recipe.note } = {}) {
  const spaced = (text) => ` ${messageWords(text).join(' ')} `;
  for (const task of recipe.tasks ?? []) {
    if (!task.secret) continue;
    const secret = spaced(task.secret);
    if (secret.trim() && spaced(title).includes(secret)) return 'title';
    if (secret.trim() && spaced(note).includes(secret)) return 'note';
  }
  return null;
}
export const secretError = (field) => bad('secret_in_text', field === 'title' ? 'El título descubre la palabra secreta.' : 'La nota descubre la palabra secreta.', { field });
export const calcError = () => reasonError('calc_unavailable', 'Las cuentas todavía no están listas.');

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createRecipe(ctx, parts) {
  const { db } = ctx;
  const sql = {
    mates: db.prepare('SELECT user_id FROM class_group_members WHERE group_id = ?').pluck(),
    subgroups: db.prepare('SELECT id FROM class_subgroups WHERE group_id = ?').pluck(),
    batch: db.prepare('SELECT id FROM assignment_batches WHERE id = ? AND group_id = ?').pluck(),
    recipe: db.prepare('SELECT group_id AS groupId, title, due_day AS dueDay, recipe FROM assignments WHERE id = ?'),
    tasks: db.prepare('SELECT pos, kind, content FROM assignment_tasks WHERE assignment_id = ? ORDER BY pos'),
    classic: db.prepare('SELECT group_id AS groupId, title, pack_ids AS packIds, difficulty, question_count AS count, question_ids AS ids, due_day AS dueDay, repeatable, instr(questions, \'"snd":\') > 0 AS sounds FROM homework WHERE id = ?'),
  };

  // ───────── contenidos de Mates y Lengua (§23.1) ─────────
  const books = new Map();
  /** Los contenidos de un planeta, sin «otras», y el principal de cada pregunta. @returns {{ list: object[], of: Map<string, string> }|null} null: ese planeta no los tiene */
  function concepts(packId) {
    if (!CONCEPTS.packs.includes(packId)) return null;
    if (!books.has(packId)) {
      let book = null;
      try {
        const { concepts: list, questions } = JSON.parse(readFileSync(join(ctx.config.CONTENT_DIR, 'conceptos', `${packId}.json`), 'utf8'));
        book = { list: list.filter(({ id }) => id !== CONCEPTS.never), of: new Map(Object.entries(questions).map(([id, [main]]) => [id, main])) };
      } catch (err) { if (err.code !== 'ENOENT') ctx.log.warn(`contenidos de ${packId}: no se han podido leer (${err.message}). Se manda sin elegir contenido.`); }
      books.set(packId, book);
    }
    return books.get(packId);
  }

  // ───────── las paradas ─────────

  const ids = (value, name, field, max) => v.array(value ?? [], name, { field, max, unique: true, of: (id) => v.string(id, name, { field, min: 1, max: 80 }) });
  const poolOf = (value) => (value === null || value === undefined ? null : ids(value, 'preguntas', 'pool', MAX_POOL));

  function packsOf(user, value, { min, loose }) {
    const list = v.array(value ?? [], 'temas', { field: 'packIds', min: loose ? 0 : min, max: MAX_PACKS, unique: true, of: (id) => v.string(id, 'tema', { field: 'packIds', min: 1, max: 40 }) });
    if (!loose) for (const id of list) ctx.services.homework.tools.describePack(user.id, id);      // apagado, borrado o ajeno: lanza y lo dice
    return list;
  }

  const TASKS = {
    questions(user, task, { loose, tailored }) {
      const fixed = ids(task.fixed, 'preguntas elegidas', 'fixed', 20), full = Math.max(...ASSIGNMENTS.counts);
      const count = v.int(task.count, 'número de preguntas', { field: 'count', min: 1, max: full });
      const picked = fixed.length > 0 && fixed.length >= count;
      if (picked ? fixed.length !== count : !ASSIGNMENTS.counts.includes(count)) throw errors.validation(`Una parada lleva ${ASSIGNMENTS.counts.join(', ').replace(/, (\d+)$/, ' o $1')} preguntas, o las que elijas a mano.`, { field: 'count' });
      let packIds;
      if (picked) {                                             // los temas que llevan de verdad, por orden de aparición
        const real = fixed.map((id) => ctx.services.questions.getQuestion(id)?.packId).filter(Boolean);
        packIds = [...new Set(real)];
      } else packIds = packsOf(user, task.packIds, { min: 1, loose });
      const concept = picked ? null : v.string(task.concept, 'contenido', { field: 'concept', max: 40, default: null }) || null;
      if (concept) {
        const known = packIds.length === 1 && concepts(packIds[0])?.list.some(({ id }) => id === concept);
        if (!known) throw errors.validation('Ese contenido no se puede elegir.', { field: 'concept' });
        if (![CONCEPTS.few, CONCEPTS.full].includes(count)) throw errors.validation(`De un contenido suelto van ${CONCEPTS.few} o ${CONCEPTS.full} preguntas.`, { field: 'count' });
      }
      const wanted = v.array(task.difficulty, 'dificultades', { field: 'difficulty', min: 1, max: 3, unique: true, default: null, of: (d) => v.oneOf(d, 'dificultad', [1, 2, 3, 4], { field: 'difficulty' }) });
      const difficulty = tailored || !wanted ? null : [...wanted].sort();
      if (!loose) for (const d of difficulty ?? []) ctx.services.control.assertDifficulty(d, { teacher: true });
      return {
        kind: 'questions', packIds, concept, difficulty, count, shift: v.int(task.shift, 'ajuste', { field: 'shift', min: -2, max: 2, default: 0 }),
        sounds: v.boolean(task.sounds, 'con sonido', { field: 'sounds', default: false }), fixed, pool: poolOf(task.pool),
      };
    },
    mistakes: (user, task, { loose }) => ({
      kind: 'mistakes', packIds: packsOf(user, task.packIds, { min: 0, loose }), count: v.oneOf(task.count, 'número de preguntas', ASSIGNMENTS.mistakeCounts, { field: 'count' }), pool: poolOf(task.pool),
    }),
    calc(user, task, { loose, grades }) {
      const ops = v.array(task.ops ?? [], 'operaciones', { field: 'ops', max: CALC_OPS.length, unique: true, of: (op) => v.oneOf(op, 'operación', CALC_OPS, { field: 'ops' }) });
      const tables = v.array(task.tables ?? [], 'tablas', { field: 'tables', max: TABLES.length, unique: true, of: (n) => v.oneOf(n, 'tabla', TABLES, { field: 'tables' }) }).sort((a, b) => a - b);
      if (tables.length && !ops.includes('tablas')) throw errors.validation('Para elegir tablas, pon también «Tablas».', { field: 'tables' });
      const carry = v.boolean(task.carry, 'solo llevando', { field: 'carry', default: false }) && ops.some((op) => op === 'suma' || op === 'resta');
      const lowest = Math.min(6, ...grades);
      if (!loose) {
        if (!parts.calc.available()) throw calcError();
        const early = ops.find((op) => KINDS[op].from > lowest);
        if (early) throw errors.validation(`«${KINDS[early].name}» sale desde ${KINDS[early].from}.º.`, { field: 'ops' });
        if (carry && lowest < 2) throw errors.validation('«Solo llevando» sale desde 2.º.', { field: 'carry' });
      }
      return {
        kind: 'calc', ops, tables, carry, count: v.oneOf(task.count, 'número de operaciones', ASSIGNMENTS.counts, { field: 'count' }),
        shift: v.int(task.shift, 'ajuste', { field: 'shift', min: -2, max: 2, default: 0 }), pool: poolOf(task.pool),
      };
    },
    crossword(user, task, { loose, texts }) {
      const { crosswordContent: content, control } = ctx.services, maps = content?.maps ?? [];
      const clues = v.oneOf(task.clues, 'pistas', CLUES, { field: 'clues', default: 'auto' });
      if (!loose) {
        if (!content?.available) throw reasonError('crossword_off', 'Ahora mismo no hay crucigramas.');
        control.assertMode('crosswords', { teacher: true });
      }
      if (task.words !== undefined && task.words !== null) return parts.words.clean(task, { loose, avoid: texts });
      if (task.puzzle !== undefined && task.puzzle !== null) {
        const puzzle = v.string(task.puzzle, 'crucigrama', { field: 'puzzle', max: 40 });
        if (parsePuzzleId(puzzle)?.kind !== 'map' || (!loose && !content.get(puzzle))) throw errors.validation('Ese crucigrama no existe.', { field: 'puzzle' });
        return { kind: 'crossword', puzzle, clues };
      }
      return {
        kind: 'crossword', secret: v.string(task.secret, 'palabra secreta', { field: 'secret', min: loose ? 0 : 1, max: 80 }),
        map: maps.length && !loose ? v.oneOf(task.map, 'mapa', maps, { field: 'map', default: maps[0] }) : v.string(task.map, 'mapa', { field: 'map', max: 40, default: maps[0] ?? 'pirata' }),
        clues, seed: v.int(task.seed, 'semilla', { field: 'seed', min: 0, max: SEED_MAX, default: 1 }),
      };
    },
  };

  function tasksOf(user, value, how) {
    const list = v.array(value, 'paradas', { field: 'tasks', max: 50, ...(how.loose && { default: [] }) });
    if (!list.length && !how.loose) throw errors.validation('Pon algo primero.', { field: 'tasks' });
    if (list.length > ASSIGNMENTS.stops) throw bad('too_much', `Unos deberes llevan ${ASSIGNMENTS.stops} paradas como mucho.`, { field: 'tasks', max: ASSIGNMENTS.stops });
    const tasks = list.map((raw) => {
      const task = v.object(raw, 'parada', { field: 'tasks' });
      return TASKS[v.oneOf(task.kind, 'tipo de parada', STOP_KINDS, { field: 'tasks' })](user, task, how);
    });
    const items = tasks.reduce((n, task) => n + (task.count ?? 0), 0);
    if (items > ASSIGNMENTS.items) throw bad('too_much', `Entre todas las paradas caben ${ASSIGNMENTS.items} preguntas.`, { field: 'tasks', max: ASSIGNMENTS.items });
    if (tasks.filter(({ kind }) => kind === 'crossword').length > ASSIGNMENTS.crosswords) throw bad('too_much', 'Unos deberes llevan un crucigrama como mucho.', { field: 'tasks', max: ASSIGNMENTS.crosswords });
    return tasks;
  }

  // ───────── a quién y para cuándo ─────────

  const personIds = (value, max = GROUPS.maxMembers) => v.array(value ?? [], 'personas', { field: 'userIds', max, unique: true, of: (id) => v.id(id, 'persona', { field: 'userIds' }) });
  const notMember = () => bad('not_member', 'Alguien de los que has elegido no está en esta clase.', { field: 'audience' });

  function audienceOf(value, groupIds, { loose, kept, schedule }) {
    const given = v.object(value, 'a quién', { field: 'audience', default: { kind: 'class' } });
    const kind = v.oneOf(given.kind, 'a quién', ['class', 'some', 'rest'], { field: 'audience' });
    if (kind === 'class') return { kind };
    if (kind === 'rest') {                                       // depende de una tanda que ya pasó: no se puede guardar para otro día (§2.2)
      if (kept || schedule) throw bad('rest_not_reusable', '«Los demás» solo vale para los deberes que acabas de mandar.', { field: 'audience' });
      if (loose) return { kind: 'class' };
      if (groupIds.length !== 1) throw errors.validation('Para mandar a los demás, elige una sola clase.', { field: 'groupIds' });
      const batchId = v.id(given.batchId, 'tanda', { field: 'batchId' });
      if (!sql.batch.get(batchId, groupIds[0])) throw reasonError('batch_gone', 'Esos deberes ya no están. Manda estos a toda la clase.');
      return { kind, batchId };
    }
    if (groupIds.length > 1) throw errors.validation('A varias clases a la vez solo se puede mandar a toda la clase.', { field: 'groupIds' });
    const userIds = personIds(given.userIds), subgroupIds = v.array(given.subgroupIds ?? [], 'grupos', { field: 'subgroupIds', max: ASSIGNMENTS.subgroups, unique: true, of: (id) => v.id(id, 'grupo', { field: 'subgroupIds' }) });
    const mates = new Set(groupIds.length ? sql.mates.all(groupIds[0]) : []), groups = new Set(groupIds.length ? sql.subgroups.all(groupIds[0]) : []);
    // En un programado, a quien ya no esté se le quita sin decir nada al salir (§12.1). Al mandar, 400 sin decir quién.
    if (loose) return { kind, userIds: userIds.filter((id) => mates.has(id)), subgroupIds: subgroupIds.filter((id) => groups.has(id)) };
    if (userIds.some((id) => !mates.has(id)) || subgroupIds.some((id) => !groups.has(id))) throw notMember();
    if (!userIds.length && !subgroupIds.length) throw errors.validation('Elige a quién se los mandas.', { field: 'audience' });
    return { kind, userIds, subgroupIds };
  }

  /** Un día de entrega: de hoy a dentro de 120 días. @param {unknown} value */
  function dayOf(value) {
    const from = gameDay(ctx.now()), until = addDays(from, ASSIGNMENTS.maxDays);
    if (!isDay(value) || addDays(value, 0) !== value) throw errors.validation('Elige la fecha de entrega.', { field: 'due' });      // un «31 de febrero» no se queda igual
    if (value < from || value > until) throw errors.validation(`La fecha de entrega tiene que estar entre hoy y dentro de ${ASSIGNMENTS.maxDays} días.`, { field: 'due', from, until });
    return value;
  }
  function dueOf(value, { loose, schedule }) {
    if (loose && (value === null || value === undefined)) return null;
    const due = v.object(value, 'fecha de entrega', { field: 'due' });
    if (schedule || (loose && due.weekday !== undefined)) return { weekday: v.int(due.weekday, 'día de entrega', { field: 'due', min: 1, max: 5 }) };
    if (!loose) return { day: dayOf(due.day) };
    return isDay(due.day) && addDays(due.day, 0) === due.day ? { day: due.day } : null;      // un borrador de hace días puede llevar una fecha pasada
  }

  function peopleOf(value) {
    const out = {};
    for (const [id, one] of Object.entries(v.object(value, 'ajustes', { field: 'people', default: {} })).slice(0, GROUPS.maxMembers)) {
      const shift = v.int(one?.shift, 'ajuste', { field: 'people', min: -8, max: 8, default: 0 });
      if (/^[1-9]\d{0,14}$/.test(id) && shift) out[id] = { shift };
    }
    return out;
  }

  /**
   * La receta limpia y con todos sus campos. Lanza con lo primero que no valga.
   * @param {{ id: number }} user docente @param {object} recipe tal como llega
   * @param {{ draft?: boolean, kept?: boolean, schedule?: boolean }} [how] ver arriba
   */
  function check(user, recipe, { draft = false, kept = false, schedule = false } = {}) {
    const raw = v.object(recipe, 'receta', { field: 'recipe' }), loose = draft || kept, how = { loose, kept, schedule };
    let groupIds = v.array(raw.groupIds ?? [], 'clases', { field: 'groupIds', max: GROUPS.maxPerTeacher, unique: true, of: (id) => v.id(id, 'clase', { field: 'groupIds' }) });
    const { groups } = ctx.services, mine = new Map(groups.list(user.id).map((group) => [group.id, group]));
    if (loose) groupIds = groupIds.filter((id) => mine.has(id)); else for (const id of groupIds) if (!mine.has(id)) throw errors.notFound('No encontramos esa clase.');
    if (!groupIds.length && !loose) throw errors.validation('Elige a qué clase se los mandas.', { field: 'groupIds' });
    const audience = audienceOf(raw.audience, groupIds, how), tailored = v.boolean(raw.tailored, 'a medida', { field: 'tailored', default: false });
    const text = (value, name, field, max) => (value === undefined || value === null || value === '' ? '' : parseText(value, name, { field, min: 0, max }));
    const title = text(raw.title, 'título', 'title', ASSIGNMENTS.titleMax), note = text(raw.note, 'texto', 'note', ASSIGNMENTS.noteMax);
    const clean = {
      v: 1, title, note, groupIds, audience, due: dueOf(raw.due, how), tailored,
      repeatable: v.boolean(raw.repeatable, 'se pueden repetir', { field: 'repeatable', default: true }), fixes: v.boolean(raw.fixes, 'repasar los fallos', { field: 'fixes', default: true }),
      goal: v.boolean(raw.goal, 'globo', { field: 'goal', default: true }), turns: v.boolean(raw.turns, 'por turnos', { field: 'turns', default: false }) && schedule,
      tasks: tasksOf(user, raw.tasks, { ...how, tailored, texts: [title, note], grades: loose ? [] : groupIds.map((id) => parts.build.gradeOf(id)) }), people: peopleOf(raw.people),
      seed: v.int(raw.seed, 'semilla', { field: 'seed', min: 0, max: SEED_MAX, default: randomSeed() }),
    };
    // Un crucigrama a medio escribir se guarda como borrador; con estrella, no.
    if (kept) clean.tasks = clean.tasks.filter((task) => !task.words || task.words.some((row) => !isBlank(row)));
    if (kept && !clean.tasks.length) throw errors.validation('Pon algo primero.', { field: 'tasks' });
    const told = secretIn(clean);
    if (told) throw secretError(told);
    return clean;
  }

  // ───────── «Otra vez» (§12.4) ─────────

  /** Lo que salió en cada parada, para volver a mandarlo igual. null en las que no lo tienen (sus fallos, el crucigrama). */
  function sentIn(id) {
    return sql.tasks.all(id).map(({ kind, content }) => {
      const { fixed = [], common = [], bag = {}, ops = [] } = parseJson(content, {});
      if (kind === 'calc') return ops.map(({ key }) => key);
      if (kind !== 'questions') return null;
      const keys = [...fixed, ...common, ...Object.values(bag).flat()], texts = parts.texts.read(keys);
      return keys.map((key) => texts.get(key)?.id).filter(Boolean);
    });
  }

  /**
   * La receta de unos ya mandados, lista para volver a mandarla: sin fecha, sin ajustes de nadie, «los demás» → toda la clase y sin las preguntas de
   * entonces: a la misma clase van nuevas. A OTRA clase (`groupId`), o si se pide (`same`), van las mismas, en `pool` (§12.4).
   * @returns {{ recipe: object, sentTo: { groupId: number, day: string } }}
   */
  function ofAssignment(user, id, { classic = false, groupId = null, same = false } = {}) {
    const row = (classic ? sql.classic : sql.recipe).get(id);
    if (!row) throw new AppError('not_found', 'No encontramos esos deberes.', 404);
    const sentTo = { groupId: row.groupId, day: row.dueDay }, keep = same || (groupId !== null && groupId !== row.groupId);
    if (classic) {
      const task = { kind: 'questions', packIds: parseJson(row.packIds, []), concept: null, difficulty: [row.difficulty], count: row.count, shift: 0, sounds: Boolean(row.sounds), fixed: [], pool: keep ? parseJson(row.ids, []) : null };
      return { recipe: check(user, { title: row.title, groupIds: [row.groupId], repeatable: Boolean(row.repeatable), tasks: [task] }, { draft: true }), sentTo };
    }
    const recipe = parseJson(row.recipe, {}), all = keep ? sentIn(id) : [];
    const tasks = (recipe.tasks ?? []).map((task, i) => (task.kind === 'crossword' ? task : { ...task, pool: all[i]?.filter((one) => !task.fixed?.includes(one)) ?? null }));
    return { recipe: check(user, { ...recipe, groupIds: [row.groupId], due: null, people: {}, turns: false, seed: undefined, tasks }, { draft: true }), sentTo };
  }

  return { check, ofAssignment, concepts, dayOf, signatureOf, secretIn };
}
