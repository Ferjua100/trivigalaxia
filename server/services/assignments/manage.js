// Mandar, deshacer, retirar, cambiar y borrar (docs/DEBERES.md §2.5 y §7.1). También quien entra y quien sale de la clase.
//
// `sendTo()` es la única que escribe unos deberes: la usan el botón «Mandar» y el reloj de los programados. Lo que lleva cada uno lo elige
// build.js. Hasta `visible_at` (10 segundos) no existen para nadie más que quien los manda: ni agenda, ni globo rojo, ni aviso.
import { ASSIGNMENTS, goalOf, minutesOf, placeOf, publicAssignment, titleOf } from '../../../shared/assignments.js';
import { parseJson } from '../../db/index.js';
import { gameDay, toIso, weekdayOf } from '../../lib/dates.js';
import { errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { parseText, reasonError } from '../groups/common.js';
import { secretError, secretIn, signatureOf } from './recipe.js';

const NOT_YET = 'assignments:notYet', LAST = 'assignments:last', DAY_MS = 86_400_000, PAGE = 40;
const LABELS = { calc: 'Cálculo', crossword: 'Crucigrama', mistakes: 'Sus fallos' };
/** Un número de deberes no llega a esto en la vida; un momento en milisegundos, siempre lo pasa. */
const IS_TIME = 1e12;

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createManage(ctx, parts) {
  const { db } = ctx;
  const ROW = `SELECT a.id, a.batch_id AS batchId, a.group_id AS groupId, a.title, a.note, a.audience, a.tailored, a.due_day AS dueDay, a.minutes, a.repeatable, a.fixes, a.closed_at AS closedAt, a.created_at AS createdAt, a.recipe, a.request_key AS requestKey,
      (SELECT COUNT(*) FROM assignment_people p JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id WHERE p.assignment_id = a.id AND p.excused_at IS NULL) AS people,
      (SELECT COUNT(*) FROM assignment_people p JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id WHERE p.assignment_id = a.id AND p.excused_at IS NULL AND p.finished_at IS NOT NULL) AS done
    FROM assignments a`;
  const sql = {
    one: db.prepare(`${ROW} WHERE a.id = ?`),
    open: db.prepare(`${ROW} WHERE a.group_id = @groupId AND a.closed_at IS NULL AND a.due_day >= @today ORDER BY a.due_day, a.id DESC`),
    past: db.prepare(`${ROW} WHERE a.group_id = @groupId AND (a.closed_at IS NOT NULL OR a.due_day < @today) AND a.created_at < @before ORDER BY a.created_at DESC, a.id DESC LIMIT ${PAGE + 1}`),
    openClassic: db.prepare('SELECT id, created_at AS at FROM homework WHERE group_id = @groupId AND closed_at IS NULL AND due_day >= @today'),
    pastClassic: db.prepare(`SELECT id, created_at AS at FROM homework WHERE group_id = @groupId AND (closed_at IS NOT NULL OR due_day < @today) AND created_at < @before ORDER BY created_at DESC, id DESC LIMIT ${PAGE + 1}`),
    sentAt: db.prepare('SELECT created_at FROM assignments WHERE id = @id AND group_id = @groupId').pluck(),
    sentAtClassic: db.prepare('SELECT created_at FROM homework WHERE id = @id AND group_id = @groupId').pluck(),
    ids: db.prepare('SELECT id, batch_id AS batchId FROM assignments WHERE group_id = ? ORDER BY id'),
    idsClassic: db.prepare('SELECT id FROM homework WHERE group_id = ? ORDER BY id').pluck(),
    openCount: db.prepare('SELECT COUNT(*) FROM assignments WHERE group_id = ? AND closed_at IS NULL AND due_day >= ?').pluck(),
    tasks: db.prepare('SELECT id, pos, kind, total, config, content FROM assignment_tasks WHERE assignment_id = ? ORDER BY pos'),
    byRequest: db.prepare('SELECT id, batch_id AS batchId, visible_at AS visibleAt FROM assignments WHERE request_key = ? ORDER BY id'),
    count: db.prepare('SELECT (SELECT COUNT(*) FROM assignments WHERE group_id = @groupId) + (SELECT COUNT(*) FROM homework WHERE group_id = @groupId)').pluck(),
    group: db.prepare('SELECT g.id, g.name, g.teacher_id AS teacherId, u.is_teacher AS isTeacher FROM class_groups g JOIN users u ON u.id = g.teacher_id WHERE g.id = ?'),
    batch: db.prepare('INSERT INTO assignment_batches (group_id, goal, goal_need, created_at) VALUES (@groupId, @goal, @need, @now)'),
    batchGoal: db.prepare('SELECT goal, goal_need AS need FROM assignment_batches WHERE id = ?'),
    setGoal: db.prepare('UPDATE assignment_batches SET goal = @goal, goal_need = @need WHERE id = @id'),
    dropBatch: db.prepare('DELETE FROM assignment_batches WHERE id = ? AND NOT EXISTS (SELECT 1 FROM assignments a WHERE a.batch_id = assignment_batches.id)'),
    firstOf: db.prepare('SELECT title, due_day AS dueDay FROM assignments WHERE batch_id = ? ORDER BY id LIMIT 1'),
    insert: db.prepare(`INSERT INTO assignments (batch_id, group_id, title, note, audience, tailored, due_day, minutes, repeatable, fixes, visible_at, created_at, request_key, plan_id, plan_day, recipe)
      VALUES (@batchId, @groupId, @title, @note, @audience, @tailored, @dueDay, @minutes, @repeatable, @fixes, @visibleAt, @now, @requestKey, @planId, @planDay, @recipe)`),
    insertTask: db.prepare('INSERT INTO assignment_tasks (assignment_id, pos, kind, total, pay, config, content) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    dropTasks: db.prepare('DELETE FROM assignment_tasks WHERE assignment_id = ?'),
    insertPerson: db.prepare('INSERT INTO assignment_people (assignment_id, user_id, picks) VALUES (?, ?, ?) ON CONFLICT DO NOTHING'),
    setPicks: db.prepare('UPDATE assignment_people SET picks = ? WHERE assignment_id = ? AND user_id = ?'),
    peopleOf: db.prepare('SELECT user_id FROM assignment_people WHERE assignment_id = ?').pluck(),
    started: db.prepare(`SELECT COUNT(*) FROM (SELECT w.user_id FROM assignment_tasks k JOIN assignment_work w ON w.task_id = k.id WHERE k.assignment_id = @id
      UNION SELECT c.user_id FROM assignment_tasks k JOIN assignment_people p ON p.assignment_id = k.assignment_id JOIN crossword_plays c ON c.user_id = p.user_id AND c.play = 'h-' || k.id WHERE k.assignment_id = @id AND k.kind = 'crossword')`).pluck(),
    // Los que cuentan: siguen en la clase y no están en «No hace falta»
    begun: db.prepare(`SELECT COUNT(DISTINCT p.user_id) FROM assignment_people p JOIN assignments a ON a.id = p.assignment_id JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id
      WHERE p.assignment_id = @id AND p.excused_at IS NULL AND (p.finished_at IS NOT NULL OR EXISTS (SELECT 1 FROM assignment_tasks k LEFT JOIN assignment_work w ON w.task_id = k.id AND w.user_id = p.user_id AND w.void = 0
        LEFT JOIN crossword_plays c ON k.kind = 'crossword' AND c.user_id = p.user_id AND c.play = 'h-' || k.id WHERE k.assignment_id = p.assignment_id AND (w.id IS NOT NULL OR c.play IS NOT NULL)))`).pluck(),
    remove: db.prepare('DELETE FROM assignments WHERE id = ?'),
    update: db.prepare('UPDATE assignments SET title = @title, note = @note, due_day = @dueDay, minutes = @minutes, repeatable = @repeatable, fixes = @fixes, closed_at = @closedAt, tailored = @tailored, recipe = @recipe WHERE id = @id'),
    sameDue: db.prepare('UPDATE assignment_people SET due_day = NULL WHERE assignment_id = ? AND due_day <= ?'),
    finishers: db.prepare('SELECT user_id AS userId, finished_at AS finishedAt, due_day AS dueDay FROM assignment_people WHERE assignment_id = ?'),
    setLate: db.prepare('UPDATE assignment_people SET late = ? WHERE assignment_id = ? AND user_id = ?'),
    finishedWork: db.prepare('SELECT w.id, w.user_id AS userId, w.finished_at AS finishedAt FROM assignment_tasks k JOIN assignment_work w ON w.task_id = k.id WHERE k.assignment_id = ? AND w.finished_at IS NOT NULL'),
    setWorkLate: db.prepare('UPDATE assignment_work SET late = ? WHERE id = ?'),
    keptPlans: db.prepare("SELECT id, title, recipe FROM assignment_plans WHERE teacher_id = ? AND kind = 'kept'"),
    namedIn: db.prepare("SELECT id, recipe FROM assignments WHERE json_type(recipe, @path) IS NOT NULL OR EXISTS (SELECT 1 FROM json_each(recipe, '$.audience.userIds') WHERE value = @userId)"),
    namedInPlans: db.prepare(`SELECT id, recipe, prepared FROM assignment_plans WHERE json_type(recipe, @path) IS NOT NULL OR EXISTS (SELECT 1 FROM json_each(recipe, '$.audience.userIds') WHERE value = @userId)
      OR (prepared IS NOT NULL AND (json_type(prepared, '$.view.recipe' || substr(@path, 2)) IS NOT NULL OR EXISTS (SELECT 1 FROM json_each(prepared, '$.view.recipe.audience.userIds') WHERE value = @userId)))`),
    setRecipe: db.prepare('UPDATE assignments SET recipe = ? WHERE id = ?'),
    setPlanRecipe: db.prepare('UPDATE assignment_plans SET recipe = ?, prepared = ? WHERE id = ?'),
    dropDraft: db.prepare("DELETE FROM assignment_plans WHERE id = ? AND teacher_id = ? AND kind = 'draft'"),
    // Para el globo (§11): quién ha entrado estas semanas y qué parte terminó las últimas tandas que ya vencieron
    active: db.prepare('SELECT COUNT(DISTINCT p.user_id) FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id JOIN users u ON u.id = p.user_id WHERE a.batch_id = @id AND u.last_seen_at >= @since').pluck(),
    shares: db.prepare(`SELECT AVG(p.finished_at IS NOT NULL) FROM (SELECT b.id FROM assignment_batches b WHERE b.group_id = @groupId AND b.id <> @id AND EXISTS (SELECT 1 FROM assignments a WHERE a.batch_id = b.id AND a.audience IN ('class', 'rest') AND a.due_day < @today)
      ORDER BY b.id DESC LIMIT 3) b JOIN assignments a ON a.batch_id = b.id JOIN assignment_people p ON p.assignment_id = a.id AND p.excused_at IS NULL JOIN users u ON u.id = p.user_id AND u.last_seen_at >= @since GROUP BY b.id ORDER BY b.id DESC`).pluck(),
    // Quien entra: de cada tanda abierta y en plazo, la versión de toda la clase o la de «los demás», si no tiene ya alguna
    missing: db.prepare(`SELECT a.id, a.batch_id AS batchId, a.recipe FROM assignments a WHERE a.group_id = @groupId AND a.closed_at IS NULL AND a.due_day >= @today AND a.audience IN ('class', 'rest')
      AND NOT EXISTS (SELECT 1 FROM assignments o JOIN assignment_people p ON p.assignment_id = o.id WHERE o.batch_id = a.batch_id AND p.user_id = @userId) ORDER BY a.id`),
    openSome: db.prepare("SELECT a.id, a.recipe FROM assignments a WHERE a.group_id = @groupId AND a.closed_at IS NULL AND a.due_day >= @today AND a.audience = 'some' ORDER BY a.id"),
    isMember: db.prepare('SELECT 1 FROM class_group_members WHERE group_id = ? AND user_id = ?').pluck(),
    lateJoiners: db.prepare(`SELECT DISTINCT m.group_id AS groupId, m.user_id AS userId FROM assignments a JOIN class_group_members m ON m.group_id = a.group_id
      WHERE a.closed_at IS NULL AND a.due_day >= @today AND a.audience IN ('class', 'rest') AND NOT EXISTS (SELECT 1 FROM assignments o JOIN assignment_people p ON p.assignment_id = o.id WHERE o.batch_id = a.batch_id AND p.user_id = m.user_id)`),
    leaveGroups: db.prepare('DELETE FROM class_subgroup_members WHERE user_id = @userId AND subgroup_id IN (SELECT id FROM class_subgroups WHERE group_id = @groupId)'),
    leavePref: db.prepare('DELETE FROM class_member_prefs WHERE group_id = @groupId AND user_id = @userId'),
    toldTo: db.prepare('SELECT a.id, a.title, g.name AS groupName, p.user_id AS userId FROM assignments a JOIN class_groups g ON g.id = a.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 JOIN assignment_people p ON p.assignment_id = a.id JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id WHERE a.id = ? AND p.excused_at IS NULL'),
  };
  const today = () => gameDay(ctx.now());
  const full = (groupId) => sql.count.get({ groupId }) >= ASSIGNMENTS.perGroup;

  // ───────── lo que ve el docente ─────────

  /** ¿Ya no está alguno de sus temas (borrado o apagado)? Lo mandado sigue: lleva su copia. */
  const isGone = (packs) => packs.some(({ id }) => (id.startsWith('custom:') ? !ctx.services.customPacks.lookOf(id) : !ctx.services.packs.get(id) || !ctx.services.control.isPackOn(id)));
  function stopOf({ id, kind, total, config }, task) {
    const { label, packs = [] } = parseJson(config, {}), book = task?.concept && task.packIds?.[0] ? parts.recipe.concepts(task.packIds[0]) : null;
    return { id, kind, label: LABELS[kind] ?? label, packs, concept: book?.list.find((one) => one.id === task.concept)?.label ?? null, total, gone: isGone(packs) };
  }
  /** Las recetas que ha guardado con la estrella → su número: título y receta iguales. */
  const keptOf = (teacherId) => new Map(sql.keptPlans.all(teacherId).map(({ id, title, recipe }) => [`${title}|${signatureOf(parseJson(recipe, {}))}`, id]));

  function toItem(row, kept) {
    const recipe = parseJson(row.recipe, {}), closed = row.closedAt !== null, started = sql.begun.get({ id: row.id }), keptId = kept.get(`${row.title}|${signatureOf(recipe)}`) ?? null;
    return {
      id: row.id, kind: 'path', title: row.title, note: row.note, dueDay: row.dueDay, when: placeOf(closed, row.dueDay, today()), closed, createdAt: toIso(row.createdAt), audience: row.audience, tailored: Boolean(row.tailored), minutes: row.minutes,
      repeatable: Boolean(row.repeatable), fixes: Boolean(row.fixes), people: row.people, started, done: row.done, canWithdraw: !closed && sql.started.get({ id: row.id }) === 0, kept: keptId !== null, keptId,
      stops: sql.tasks.all(row.id).map((task, i) => stopOf(task, recipe.tasks?.[i])), subgroupIds: recipe.audience?.subgroupIds ?? [],
    };
  }
  /** Item (§7.1). `subgroupIds`: a qué grupos se mandó, para «¿Le mandamos también los 2 abiertos de Cometa?». */
  const item = (teacherId, id) => toItem(sql.one.get(id), keptOf(teacherId));

  /** Uno de los de antes con la misma forma. */
  function classicItem(row) {
    // Lo mandado guardó el nombre del planeta («Planeta Letralia»); aquí se dice la asignatura, como en los nuevos. Un paquete de profe se queda con el suyo.
    const packs = row.packs.map(({ id, name, emoji, colors, style }) => ({ id, name: ctx.services.packs.get(id) ? parts.build.subjectOf(id) : name, emoji, colors, style }));
    const { questionCount: total, memberCount: people, doneCount: done, openCount } = row;
    return {
      id: row.id, kind: 'classic', title: row.title, note: '', dueDay: row.dueDay, when: placeOf(row.closed, row.dueDay, today()), closed: row.closed, createdAt: row.createdAt, audience: 'class', tailored: false,
      minutes: minutesOf([{ kind: 'questions', total }]), repeatable: row.repeatable, fixes: false, people, started: done + openCount, done, canWithdraw: false, kept: false, keptId: null,
      stops: [{ id: null, kind: 'questions', label: packs.map(({ name }) => name).join(', '), packs, concept: null, total, gone: packs.length > 0 && isGone(packs) }], subgroupIds: [],
    };
  }

  /**
   * Lo mandado a una clase, lo nuevo y lo de antes. `now`, todo lo que está abierto y en plazo; `past`, lo demás de lo último mandado a lo primero, de 40 en 40.
   * @param {{ groupId: number, before?: number|null }} o before: el `next` de la página anterior (o el número de su último, si es de los nuevos)
   */
  function list(user, { groupId, before = null }) {
    const day = today(), kept = keptOf(user.id), classic = new Map(ctx.services.homework.tools.rowsOfGroup(groupId).map((row) => [row.id, row]));
    const from = before === null ? Number.MAX_SAFE_INTEGER : before >= IS_TIME ? before : sql.sentAt.get({ id: before, groupId }) ?? sql.sentAtClassic.get({ id: before, groupId }) ?? 0;
    const key = { groupId, today: day, before: from };
    const old = [...sql.past.all(key).map((row) => ({ at: row.createdAt, get: () => toItem(row, kept) })), ...sql.pastClassic.all(key).map(({ id, at }) => ({ at, get: () => classicItem(classic.get(id)) }))].sort((a, b) => b.at - a.at);
    const page = old.slice(0, PAGE);
    const now = before !== null ? [] : [...sql.open.all({ groupId, today: day }).map((row) => toItem(row, kept)), ...sql.openClassic.all({ groupId, today: day }).map(({ id }) => classicItem(classic.get(id)))].sort((a, b) => a.dueDay.localeCompare(b.dueDay) || b.createdAt.localeCompare(a.createdAt));
    return {
      today: day, now, past: page.map(({ get }) => get()), more: old.length > PAGE, next: old.length > PAGE ? page.at(-1).at : null,
      plans: parts.plans.list(user, { groupId }).plans, subgroups: parts.subgroups.ofGroup(groupId), globe: globeOf(groupId),
    };
  }
  function globeOf(groupId) {
    try { return parts.goal.forTeacher(groupId) ?? null; } catch (err) {
      if (err?.code !== 'not_implemented') ctx.log.error('fallo leyendo el globo de una clase:', err);
      return null;
    }
  }

  // ───────── mandar ─────────

  /** ¿Lleva globo? (§11). `need` solo se sabe cuando la tanda ya cubre a toda la clase; hasta entonces se guarda que lo quiere. */
  function setGoal(batchId, groupId, want) {
    const since = ctx.now() - ASSIGNMENTS.goalActiveDays * DAY_MS, key = { id: batchId, groupId, since, today: today() };
    const need = want ? goalOf(sql.active.get({ id: batchId, since }), sql.shares.all(key)) : null;
    sql.setGoal.run({ id: batchId, goal: need === null ? 0 : 1, need });
  }

  function putTasks(id, built) {
    const taskIds = built.tasks.map(({ kind, total, pay, config, content }, pos) => Number(sql.insertTask.run(id, pos, kind, total, pay, JSON.stringify(config), JSON.stringify(content)).lastInsertRowid));
    parts.texts.keep(built.texts);
    return new Map(built.people.map(({ userId, picks }) => [userId, picks && JSON.stringify(Object.fromEntries(Object.entries(picks).map(([i, one]) => [taskIds[i], one])))]));
  }

  /**
   * Escribe unos deberes para UNA clase, dentro de la transacción de quien llama. La receta ya está comprobada y su fecha es un día.
   * @param {{ id: number }} user @param {object} recipe
   * @param {{ groupId: number, requestKey?: string|null, plan?: { id: number, day: string }|null, visibleAt: number, strict?: boolean, fresh?: number|null, shared?: object|null }} o shared: un {} para todas las clases de un mismo envío, para mirar una sola vez lo que no cambia
   * @returns {number|null} su número; null si no hay a quién mandárselos
   */
  function sendTo(user, recipe, { groupId, requestKey = null, plan = null, visibleAt, strict = true, fresh = null, shared = null }) {
    if (full(groupId)) throw reasonError('max_assignments', `Esta clase ya tiene ${ASSIGNMENTS.perGroup} deberes. Borra alguno de los antiguos y vuelve a probar.`);
    const now = ctx.now(), { kind, batchId: given } = recipe.audience, built = parts.build.build(user, recipe, { groupId, strict, fresh, shared });
    if (!built.people.length) return null;
    const batchId = kind === 'rest' ? given : Number(sql.batch.run({ groupId, goal: Number(recipe.goal), need: null, now }).lastInsertRowid);
    const row = {
      batchId, groupId, title: built.title, note: recipe.note, audience: kind, tailored: Number(recipe.tailored), dueDay: recipe.due.day, minutes: built.minutes, repeatable: Number(recipe.repeatable), fixes: Number(recipe.fixes),
      visibleAt, now, requestKey, planId: plan?.id ?? null, planDay: plan?.day ?? null, recipe: JSON.stringify({ ...recipe, groupIds: [groupId] }),
    };
    const id = Number(sql.insert.run(row).lastInsertRowid), picks = putTasks(id, built);
    for (const [userId, mine] of picks) sql.insertPerson.run(id, userId, mine);
    if (kind !== 'some') setGoal(batchId, groupId, recipe.goal && ctx.services.control.isGlobeOn() && (kind === 'class' || sql.batchGoal.get(batchId).goal === 1));
    tell(id, visibleAt);
    return id;
  }

  /** Lo de la última vez en cada clase, para que mañana salga puesto (§2.1). */
  function remember(user, recipe) {
    const { users } = ctx.services, all = users.getData(user.id, LAST, {}), stop = recipe.tasks.find((task) => task.kind === 'questions');
    // Las 8 que se eligen una a una no son la cantidad de costumbre: con ese número no se puede mandar «8 de Matemáticas»
    const last = recipe.tasks.findLast((task) => ASSIGNMENTS.counts.includes(task.count) && !(task.fixed?.length >= task.count));
    const groups = { ...all.groups };
    for (const groupId of recipe.groupIds) {
      groups[groupId] = {
        tailored: recipe.tailored, goal: recipe.audience.kind === 'class' && ctx.services.control.isGlobeOn() ? recipe.goal : groups[groupId]?.goal ?? true, weekday: weekdayOf(recipe.due.day),
        difficulty: recipe.tailored || !stop ? groups[groupId]?.difficulty ?? null : stop.difficulty,
      };
    }
    users.setData(user.id, LAST, { groupId: recipe.groupIds[0], count: last?.count ?? all.count ?? null, groups });
  }

  const answer = (user, sent) => {
    const kept = keptOf(user.id);
    // batchId: para «Mandar algo también a los demás». Con varias clases no se ofrece.
    return { assignments: sent.map(({ id }) => toItem(sql.one.get(id), kept)), undoUntil: toIso(sent[0].visibleAt), batchId: sent.length === 1 ? sent[0].batchId : null };
  };

  /** Mandar. El mismo `requestId` devuelve lo que ya se mandó. @returns {{ assignments: object[], undoUntil: string }} */
  function create(user, { recipe, requestId, planId = null }) {
    const requestKey = `${user.id}:${requestId}`, before = sql.byRequest.all(requestKey);
    if (before.length) return answer(user, before);
    ctx.tx(() => {
      let clean = parts.recipe.check(user, recipe);
      if (clean.audience.kind === 'rest') {                      // la misma tanda: mismo título y misma fecha, si aún vale (§2.2)
        const first = sql.firstOf.get(clean.audience.batchId);
        if (!first) throw reasonError('batch_gone', 'Esos deberes ya no están. Manda estos a toda la clase.');
        clean = { ...clean, title: first.title, due: { day: first.dueDay >= today() ? first.dueDay : clean.due.day } };
        const told = secretIn(clean);
        if (told) throw secretError(told);
      }
      const visibleAt = ctx.now() + ASSIGNMENTS.undoMs, shared = {};
      for (const groupId of clean.groupIds) {
        if (sendTo(user, clean, { groupId, requestKey, visibleAt, shared }) === null) throw reasonError('nobody', clean.audience.kind === 'class' ? 'En esta clase aún no hay nadie. Dales el código y podrás mandar deberes.' : 'No queda nadie a quien mandárselos.');
      }
      remember(user, clean);
      if (planId) sql.dropDraft.run(planId, user.id);
    });
    return answer(user, sql.byRequest.all(requestKey));
  }

  // ───────── quitar ─────────

  /** Los cofres que estén esperando se entregan antes: lo ganado se queda (§20). */
  function settle(id) {
    try { parts.finish.closeWaiting(id); } catch (err) { if (err?.code !== 'not_implemented') throw err; }
  }
  /** Los crucigramas a medias se los lleva un disparador de la base (580). */
  function drop({ id, batchId }) {
    sql.remove.run(id);
    sql.dropBatch.run(batchId);
  }
  /** Borra los deberes y lo hecho. Lo que ganaron se conserva. */
  function remove(user, id) {
    ctx.tx(() => { settle(id); drop(sql.one.get(id)); });
  }
  /** «Borrar los deberes de este curso»: los nuevos y los de antes, todos o ninguno. Los programados y los guardados se quedan. @returns {{ removed: number }} */
  function removeAll(user, groupId) {
    return ctx.tx(() => {
      const mine = sql.ids.all(groupId), old = sql.idsClassic.all(groupId);
      for (const row of mine) { settle(row.id); drop(row); }
      for (const id of old) ctx.services.homework.remove(user.id, id);
      return { removed: mine.length + old.length };
    });
  }
  const startedError = () => reasonError('started', 'Ya hay alguien que ha empezado. Puedes cerrarlos.');

  /** Deshacer y Retirar: mientras no haya empezado nadie, vuelven a borrador. Nunca falla por el tope de borradores. @param {number[]} ids */
  function withdraw(user, ids) {
    return ctx.tx(() => {
      const rows = ids.map((id) => sql.one.get(id));
      if (rows.some(({ id }) => sql.started.get({ id }) > 0)) throw startedError();
      if (rows.some(({ closedAt }) => closedAt !== null)) throw reasonError('closed', 'Estos deberes están cerrados. Puedes borrarlos.');
      // Varios a la vez, solo los de un mismo envío (uno por clase): juntan un borrador, y dos distintos no caben en uno
      if (rows.some(({ requestKey }) => requestKey !== rows[0].requestKey) || (rows.length > 1 && rows[0].requestKey === null)) throw errors.validation('Esos deberes no se mandaron juntos. Retíralos de uno en uno.', { field: 'ids' });
      const [first] = rows, recipe = parseJson(first.recipe, {}), { kind } = recipe.audience ?? {};
      for (const row of rows) drop(row);
      return { plan: parts.plans.saveDraft(user, { ...recipe, groupIds: rows.map(({ groupId }) => groupId), audience: kind === 'some' ? recipe.audience : { kind: 'class' }, note: first.note, due: { day: first.dueDay } }, first.title) };
    });
  }

  // ───────── cambiar lo mandado ─────────

  /** Con otra fecha, quién llegó «fuera de plazo» también cambia. Las personales no se tocan, salvo las que ya no dan más días. */
  function setDue(id, dueDay) {
    sql.sameDue.run(id, dueDay);
    const own = new Map();
    for (const { userId, finishedAt, dueDay: mine } of sql.finishers.all(id)) {
      own.set(userId, mine ?? dueDay);
      sql.setLate.run(Number(finishedAt !== null && gameDay(finishedAt) > (mine ?? dueDay)), id, userId);
    }
    for (const { id: workId, userId, finishedAt } of sql.finishedWork.all(id)) sql.setWorkLate.run(Number(gameDay(finishedAt) > (own.get(userId) ?? dueDay)), workId);
  }

  /** Título, texto, fecha, repetir, repasar y cerrar: siempre (§2.5). @param {object} changes */
  function update(user, id, changes) {
    const given = ['title', 'note', 'dueDay', 'repeatable', 'fixes', 'closed'].filter((key) => changes[key] !== undefined);
    if (!given.length) throw errors.validation('No has cambiado nada.');
    ctx.tx(() => {
      const row = sql.one.get(id), recipe = parseJson(row.recipe, {}), next = { ...row };
      if (given.includes('title')) {
        recipe.title = parseText(changes.title ?? '', 'título', { field: 'title', min: 0, max: ASSIGNMENTS.titleMax });
        next.title = recipe.title || titleOf(recipe.tasks, parts.build.taskNames(recipe.tasks));
      }
      if (given.includes('note')) next.note = recipe.note = parseText(changes.note ?? '', 'texto', { field: 'note', min: 0, max: ASSIGNMENTS.noteMax });
      const told = secretIn(recipe, { title: next.title, note: next.note });
      if (told && (given.includes('title') || given.includes('note'))) throw secretError(told);
      if (given.includes('dueDay') && changes.dueDay !== row.dueDay) next.dueDay = parts.recipe.dayOf(changes.dueDay);
      if (given.includes('repeatable')) next.repeatable = Number(v.boolean(changes.repeatable, 'se pueden repetir', { field: 'repeatable' }));
      if (given.includes('fixes')) next.fixes = Number(v.boolean(changes.fixes, 'repasar los fallos', { field: 'fixes' }));
      if (given.includes('closed')) next.closedAt = v.boolean(changes.closed, 'cerrados', { field: 'closed' }) ? row.closedAt ?? ctx.now() : null;
      Object.assign(recipe, { repeatable: Boolean(next.repeatable), fixes: Boolean(next.fixes), due: { day: next.dueDay } });
      sql.update.run({ ...next, recipe: JSON.stringify(recipe) });
      if (next.dueDay !== row.dueDay) setDue(id, next.dueDay);
      if (next.closedAt !== null && row.closedAt === null) settle(id);
    });
    return { assignment: item(user.id, id) };
  }

  /** Otras paradas, mientras no haya empezado nadie. A quién, para cuándo y el título escrito a mano se quedan como estaban. */
  function setTasks(user, id, given) {
    ctx.tx(() => {
      const row = sql.one.get(id), old = parseJson(row.recipe, {});
      if (row.closedAt !== null) throw reasonError('closed', 'Estos deberes están cerrados.');
      if (sql.started.get({ id }) > 0) throw startedError();
      const due = { day: row.dueDay >= today() ? row.dueDay : today() };
      const clean = { ...parts.recipe.check(user, { ...given, title: old.title, note: row.note, groupIds: [row.groupId], audience: { kind: 'class' }, due, repeatable: Boolean(row.repeatable), fixes: Boolean(row.fixes) }), audience: old.audience, due: { day: row.dueDay }, goal: old.goal };
      const chosen = new Set(sql.peopleOf.all(id)), members = parts.build.audienceNow({ audience: { kind: 'class' } }, row.groupId).filter(({ userId }) => chosen.has(userId));
      const built = parts.build.build(user, clean, { groupId: row.groupId, ignore: id, members });
      sql.dropTasks.run(id);
      for (const userId of chosen) sql.setPicks.run(null, id, userId);
      for (const [userId, picks] of putTasks(id, built)) sql.setPicks.run(picks, id, userId);
      sql.update.run({ ...row, title: old.title || old.audience?.kind === 'rest' ? row.title : built.title, minutes: built.minutes, tailored: Number(clean.tailored), recipe: JSON.stringify(clean) });
    });
    return { assignment: item(user.id, id) };
  }

  // ───────── «No lo hemos dado» (§14.3) ─────────

  /** Las preguntas que esta clase aún no ha dado: ni se mandan, ni entran en bolsas ni en programados. Como mucho 500: se van las más antiguas. */
  function notYet(user, { groupId, ids, on = true }) {
    const { users } = ctx.services, all = users.getData(user.id, NOT_YET, {}), mine = all[groupId] ?? [];
    if (!ids) return { ids: mine, total: mine.length };
    const touched = new Set(ids.map((id) => v.string(id, 'pregunta', { field: 'ids', min: 1, max: 80 })));
    const next = [...mine.filter((id) => !touched.has(id)), ...(on ? touched : [])].slice(-ASSIGNMENTS.notYetMax);
    const { [groupId]: gone, ...others } = all;
    void gone;
    // Las de clases que ya no existen se van con el siguiente cambio
    const live = new Set(ctx.services.groups.list(user.id).map(({ id }) => String(id)));
    users.setData(user.id, NOT_YET, { ...Object.fromEntries(Object.entries(others).filter(([id]) => live.has(id))), ...(next.length && { [groupId]: next }) });
    return { ids: next, total: next.length };
  }

  /** Las mismas, con su texto, para poder reconocerlas en Ajustes. Las que ya no existen van solo con su número. @returns {{ ids, total, questions: object[] }} */
  function notYetList(user, groupId) {
    const { ids, total } = notYet(user, { groupId }), { questions, homework } = ctx.services;
    const found = ids.map((id) => questions.getQuestion(id)).filter((q) => q && parts.build.mayUse(user, q));
    const names = new Map([...new Set(found.map((q) => q.packId))].map((id) => [id, parts.build.subjectOf(id)]));
    return { ids, total, questions: found.map((q) => homework.tools.teacherQuestion(q, names)) };
  }

  // ───────── quien entra y quien sale ─────────

  /** Pone unos deberes ya mandados a una persona más. */
  function addPerson(id, userId) {
    const row = sql.one.get(id), { teacherId } = sql.group.get(row.groupId), recipe = parseJson(row.recipe, {});
    const tasks = sql.tasks.all(id).map((task) => ({ ...task, content: parseJson(task.content, {}) }));
    const { picks, texts } = row.tailored || tasks.some(({ kind }) => kind === 'mistakes') ? parts.build.picksFor({ id: teacherId }, { id, groupId: row.groupId, recipe, tasks }, userId) : { picks: null, texts: [] };
    parts.texts.keep(texts);
    return sql.insertPerson.run(id, userId, picks && JSON.stringify(picks)).changes > 0;
  }
  /** Alguien entra en la clase: le tocan los abiertos y en plazo, una versión de cada tanda. Si algo falla, entra igual: se repasa al arrancar. */
  function enroll(groupId, userId) {
    try {
      ctx.tx(() => {
        const seen = new Set();
        for (const { id, batchId } of sql.missing.all({ groupId, userId, today: today() })) if (!seen.has(batchId)) { seen.add(batchId); addPerson(id, userId); }
      });
    } catch (err) { ctx.log.error(`fallo poniendo los deberes a quien entra en la clase ${groupId}:`, err); }
  }
  /** Alguien sale: deja sus grupos y su ajuste. Lo mandado y lo hecho se quedan, y lo recupera si vuelve (§20). */
  function leave(groupId, userId) {
    sql.leaveGroups.run({ groupId, userId });
    sql.leavePref.run({ groupId, userId });
  }
  /**
   * Se borra la cuenta de alguien: su número y su ajuste salen de las recetas de sus docentes (lo mandado, lo guardado y lo programado). Dentro de la transacción de quien llama.
   * @param {number} userId
   */
  function forget(userId) {
    const strip = (recipe) => {
      if (!recipe || typeof recipe !== 'object') return false;
      const { audience, people } = recipe, inside = audience?.userIds?.includes(userId) ?? false, tuned = Boolean(people && Object.hasOwn(people, userId));
      if (inside) audience.userIds = audience.userIds.filter((id) => id !== userId);
      if (tuned) delete people[userId];
      return inside || tuned;
    };
    const key = { userId, path: `$.people."${userId}"` };
    for (const { id, recipe } of sql.namedIn.all(key)) { const clean = parseJson(recipe, {}); if (strip(clean)) sql.setRecipe.run(JSON.stringify(clean), id); }
    for (const { id, recipe, prepared } of sql.namedInPlans.all(key)) {
      const clean = parseJson(recipe, {}), next = parseJson(prepared, null);
      if ([strip(clean), strip(next?.view?.recipe)].some(Boolean)) sql.setPlanRecipe.run(JSON.stringify(clean), next && JSON.stringify(next), id);
    }
  }
  /** Los abiertos de ese grupo, también para quien acaba de entrar en él. @returns {number} cuántos se han puesto */
  function sendOpenTo(groupId, subgroupId, userIds) {
    let sent = 0;
    for (const { id, recipe } of sql.openSome.all({ groupId, today: today() })) {
      if (!parseJson(recipe, {}).audience?.subgroupIds?.includes(subgroupId)) continue;
      for (const userId of userIds) if (sql.isMember.get(groupId, userId) && addPerson(id, userId)) sent += 1;
    }
    return sent;
  }
  /** Al arrancar: si a alguien no se le pudieron poner al entrar, se le ponen ahora. */
  function repair() {
    for (const { groupId, userId } of sql.lateJoiners.all({ today: today() })) enroll(groupId, userId);
  }

  // ───────── el aviso, cuando ya se ven ─────────

  let waiting = [];
  const tell = (id, at) => { waiting.push({ id, at }); };
  /** Avisa de los que ya han cumplido sus 10 segundos, solo a quien los tiene (§3.3). Los deshechos ya no están y no avisan. */
  function announce() {
    const now = ctx.now(), ready = waiting.filter(({ at }) => at <= now);
    if (!ready.length) return;
    waiting = waiting.filter(({ at }) => at > now);
    for (const { id } of ready) for (const { title, groupName, userId } of sql.toldTo.all(id)) ctx.gateway.sendToUser(userId, publicAssignment({ t: 'assignment_new', assignmentId: id, title, groupName }));
  }

  /** `assignmentsOpen`: los abiertos y en plazo. */
  const openIn = (groupId) => sql.openCount.get(groupId, today());

  return { create, withdraw, list, item, update, setTasks, remove, removeAll, notYet, notYetList, enroll, leave, forget, openIn, sendTo, sendOpenTo, announce, repair };
}
