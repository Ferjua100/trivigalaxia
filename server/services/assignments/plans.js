// Borradores, guardados y programados, y el reloj que los manda (docs/DEBERES.md §12). Las cuentas de días son de calendar.js, que no toca la
// base; aquí se guardan, se prepara la próxima tanda y se manda con manage.sendTo().
//
// `next_at` es texto de España ('AAAA-MM-DD HH:MM') y se compara como texto: un cambio de hora no mueve nada.
// `prepared` = { day, after, turn, view }: `day`, el día que le TOCA a la próxima (una fiesta mueve la salida, no este día); `after`, el de la última
// que ya salió o se saltó; `view`, lo que lleva (Preview, sin personas: a medida se reparte al salir). `view: null` = no se ha podido elegir; se
// vuelve a intentar al salir y, si sigue sin poderse, se para y se dice.
import { createHash } from 'node:crypto';
import { ASSIGNMENTS } from '../../../shared/assignments.js';
import { parseJson } from '../../db/index.js';
import { gameDay, isDay, toIso } from '../../lib/dates.js';
import { errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { parseText, reasonError } from '../groups/common.js';
import { WEEKDAYS } from './build.js';
import { defaultHolidays, dueOf, nextRun, plus, schoolYear } from './calendar.js';

const HOLIDAYS = 'assignments:holidays', MAX_OWN_DAYS = 40, DAY_MS = 86_400_000;
/** Un programado no repite preguntas hasta pasado este tiempo (§12.1). */
const FRESH_MS = 56 * DAY_MS;
const EVERY_MS = 30_000, FIRST_MS = 3000, DONE_DAYS = 30;
const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** 'AAAA-MM-DD HH:MM' en España. */
export const spainTime = (ms) => `${gameDay(ms)} ${CLOCK.format(ms)}`;

/** Por qué está parado, con sus palabras. `name`: el paquete o el tema. */
const WHY = {
  pack_gone: (name) => (name ? `el paquete «${name}» ya no está` : 'uno de sus paquetes ya no está'),
  pack_off: (name) => (name ? `«${name}» está apagado` : 'uno de sus temas está apagado'),
  not_enough: () => 'ya han salido todas las preguntas de ese tema', crossword_off: () => 'ahora mismo no hay crucigramas', calc_unavailable: () => 'las cuentas todavía no están listas',
  group_gone: () => 'esa clase ya no está', max_assignments: () => `la clase ya tiene ${ASSIGNMENTS.perGroup} deberes`, missed: () => 'el juego estaba apagado a su hora y ya se ha pasado la fecha',
  switched_off: () => 'a su hora estaban apagados en el Panel del profe',
  nobody: () => 'ya no queda nadie a quien mandárselos', error: () => 'algo ha fallado al prepararlos',
};
const REASONS = { not_enough_questions: 'not_enough', stale_question: 'not_enough', pack_off: 'pack_off', difficulty_off: 'pack_off', mode_off: 'crossword_off', crossword_off: 'crossword_off', calc_unavailable: 'calc_unavailable', max_assignments: 'max_assignments', nobody: 'nobody' };

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createPlans(ctx, parts) {
  const { db } = ctx;
  const ROW = `SELECT id, teacher_id AS teacherId, kind, title, recipe, repeat, days, at_time AS at, next_at AS nextAt, until_day AS untilDay, runs, prepared, state, problem, auto_group AS autoGroup, created_at AS createdAt, updated_at AS updatedAt FROM assignment_plans`;
  const sql = {
    one: db.prepare(`${ROW} WHERE id = ?`),
    ofTeacher: db.prepare(`${ROW} WHERE teacher_id = @teacherId AND (@kind IS NULL OR kind = @kind) ORDER BY CASE kind WHEN 'schedule' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, updated_at DESC, id DESC`),
    due: db.prepare(`${ROW} WHERE kind = 'schedule' AND state = 'on' AND next_at IS NOT NULL AND next_at <= ? ORDER BY next_at, id`),
    count: db.prepare("SELECT COUNT(*) FROM assignment_plans WHERE teacher_id = ? AND kind = ? AND state <> 'done'").pluck(),
    auto: db.prepare(`${ROW} WHERE teacher_id = ? AND auto_group = ?`),
    oldestAuto: db.prepare("SELECT id FROM assignment_plans WHERE teacher_id = ? AND kind = 'draft' AND auto_group IS NOT NULL ORDER BY updated_at, id LIMIT 1").pluck(),
    insert: db.prepare('INSERT INTO assignment_plans (teacher_id, kind, title, recipe, auto_group, created_at, updated_at) VALUES (@teacherId, @kind, @title, @recipe, @autoGroup, @now, @now)'),
    update: db.prepare('UPDATE assignment_plans SET title = @title, recipe = @recipe, repeat = @repeat, days = @days, at_time = @at, next_at = @nextAt, until_day = @untilDay, runs = @runs, prepared = @prepared, state = @state, problem = @problem, auto_group = @autoGroup, updated_at = @updatedAt WHERE id = @id'),
    // Solo si nadie lo ha movido mientras tanto: puede haber dos servidores a la vez durante una actualización
    stop: db.prepare("UPDATE assignment_plans SET state = 'stuck', next_at = NULL, problem = @problem, updated_at = @now WHERE id = @id AND state = 'on' AND next_at = @nextAt"),
    remove: db.prepare('DELETE FROM assignment_plans WHERE id = ?'),
    oldDrafts: db.prepare("DELETE FROM assignment_plans WHERE kind = 'draft' AND auto_group IS NOT NULL AND updated_at < ?"),
    oldDone: db.prepare("DELETE FROM assignment_plans WHERE kind = 'schedule' AND state = 'done' AND updated_at < ?"),
    mates: db.prepare('SELECT user_id FROM class_group_members WHERE group_id = ?').pluck(),
    sent: db.prepare('SELECT 1 FROM assignments WHERE plan_id = ? AND plan_day = ? LIMIT 1').pluck(),
    teacher: db.prepare('SELECT is_teacher FROM users WHERE id = ?').pluck(),
    people: db.prepare('SELECT COUNT(*) FROM class_group_members WHERE group_id = ?').pluck(),
    // Las dos últimas tandas ya vencidas: ¿las ha empezado alguien? (§12.1)
    lastRuns: db.prepare(`SELECT a.plan_day, EXISTS (SELECT 1 FROM assignments o LEFT JOIN assignment_people p ON p.assignment_id = o.id AND p.finished_at IS NOT NULL WHERE o.plan_id = a.plan_id AND o.plan_day = a.plan_day AND p.user_id IS NOT NULL)
        OR EXISTS (SELECT 1 FROM assignments o JOIN assignment_tasks k ON k.assignment_id = o.id JOIN assignment_work w ON w.task_id = k.id WHERE o.plan_id = a.plan_id AND o.plan_day = a.plan_day) AS begun
      FROM assignments a WHERE a.plan_id = ? AND a.due_day < ? GROUP BY a.plan_day ORDER BY a.plan_day DESC LIMIT 2`),
  };
  const { control } = ctx.services;
  /** «Deberes que salen solos», en el Panel del profe (§11.1). Apagado: no sale ninguno, no se ven y no se pueden tocar; se quedan guardados como estaban. */
  const isOn = () => control.isPlansOn();
  const today = () => gameDay(ctx.now()), local = () => spainTime(ctx.now());

  // ───────── días sin clase (§12.3) ─────────

  const savedDays = (userId) => ({ days: [], off: [], ...ctx.services.users.getData(userId, HOLIDAYS, {}) });
  /** Los días sin clase de ese docente en el curso de `day` y el siguiente, para hacer cuentas. */
  function holidaysOf(userId, day) {
    const { days, off } = savedDays(userId), year = schoolYear(day ?? today());
    return [...[year, year + 1].flatMap(defaultHolidays).filter(({ name }) => !off.includes(name)), ...days];
  }
  /** Lo que ve en Ajustes: las del curso de hoy, sin las quitadas, y las suyas. */
  function holidays(user) {
    const { days, off } = savedDays(user.id), year = schoolYear(today());
    return { days: [...defaultHolidays(year).filter(({ name }) => !off.includes(name)).map((one) => ({ ...one, own: false })), ...days.map((one) => ({ ...one, own: true }))].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)), off };
  }
  function setHolidays(user, { days, off }) {
    const names = defaultHolidays(schoolYear(today())).map(({ name }) => name);
    const own = v.array(days ?? [], 'fiestas', { field: 'days', max: MAX_OWN_DAYS }).map((one) => {
      const { from, to = from, name } = v.object(one, 'fiesta', { field: 'days' });
      if (!isDay(from) || !isDay(to) || to < from || plus(from, 120) < to) throw errors.validation('Revisa los días de esa fiesta.', { field: 'days' });
      return { from, to, name: parseText(name, 'nombre', { field: 'days', min: 1, max: 30 }) };
    });
    const clean = { days: own, off: v.array(off ?? [], 'fiestas quitadas', { field: 'off', max: names.length, unique: true, of: (name) => v.oneOf(name, 'fiesta', names, { field: 'off' }) }) };
    ctx.tx(() => {
      ctx.services.users.setData(user.id, HOLIDAYS, clean);
      // La próxima tanda de cada programado puede caer ahora en otro día.
      for (const plan of sql.ofTeacher.all({ teacherId: user.id, kind: 'schedule' })) if (plan.state === 'on') save(schedule(plan, { keepView: true }));
    });
    return holidays(user);
  }

  // ───────── la próxima tanda ─────────

  const readDays = (days) => (days ? days.split(',').map(Number) : []);
  const whenOf = (plan) => ({ days: readDays(plan.days), at: plan.at, until: plan.repeat === 'week' ? plan.untilDay : null });
  /** «Por turnos»: cada tema de cada parada, por orden, uno cada vez. */
  function turnsOf({ turns, tasks }) {
    if (!turns) return [tasks];
    const units = tasks.flatMap((task) => (task.kind === 'questions' && task.packIds.length > 1 && !task.fixed?.length ? task.packIds.map((packId) => ({ ...task, packIds: [packId], concept: null })) : [task]));
    return units.map((task) => [task]);
  }
  const seedOf = (plan, day) => createHash('sha256').update(`${plan.id}:${day}`).digest().readUInt32BE() % (2 ** 31 - 1);
  const weekdayDue = (recipe) => recipe.due?.weekday ?? 5;

  /** La receta de la tanda que toca, con las preguntas ya elegidas. Lanza si no se puede. */
  function choose(plan, day, groupIds) {
    const user = { id: plan.teacherId }, recipe = parseJson(plan.recipe, {}), units = turnsOf(recipe), seed = seedOf(plan, day);
    // Con una palabra secreta, cada semana otras palabras y otras pistas: la semilla es la del día, no la de la receta
    const tasks = units[plan.runs % units.length].map((task) => (task.kind !== 'crossword' ? { ...task, pool: null } : 'seed' in task ? { ...task, seed } : task));
    const view = parts.build.previewOf(user, { ...recipe, groupIds, tasks, seed, people: {}, tailored: recipe.tailored }, { groupId: groupIds[0], fresh: FRESH_MS });
    return { ...view, people: null };
  }
  /** Las clases y la gente que quedan. A quien ya no esté se le quita sin decir nada (§12.1). */
  function trimmed(plan) {
    const recipe = parseJson(plan.recipe, {}), mine = new Set(ctx.services.groups.list(plan.teacherId).map(({ id }) => id)), groupIds = recipe.groupIds.filter((id) => mine.has(id));
    if (!groupIds.length) throw reasonError('group_gone', 'Esa clase ya no está.');
    const { audience } = recipe;
    if (audience.kind !== 'some') return { ...recipe, groupIds };
    const mates = new Set(ctx.services.groups.memberIds(groupIds[0])), groups = new Set(parts.subgroups.ofGroup(groupIds[0]).map(({ id }) => id));
    const left = { kind: 'some', userIds: audience.userIds.filter((id) => mates.has(id)), subgroupIds: audience.subgroupIds.filter((id) => groups.has(id)) };
    if (!left.userIds.length && !left.subgroupIds.length) throw reasonError('nobody', 'No queda nadie a quien mandárselos.');
    return { ...recipe, groupIds, audience: left };
  }

  /**
   * Pone la próxima salida desde ahora y elige lo que lleva. @returns {object} la fila, para guardarla
   * @param {{ after?: string|null, keepView?: boolean, strict?: boolean }} [o] after: el día de la última que salió o se saltó · strict: si no se puede elegir, lanza
   */
  function schedule(plan, { after = parseJson(plan.prepared, {})?.after ?? null, keepView = false, strict = false } = {}) {
    const next = nextRun(whenOf(plan), local(), holidaysOf(plan.teacherId), after), old = parseJson(plan.prepared, null);
    if (!next) return { ...plan, nextAt: null, state: 'done', problem: null, prepared: JSON.stringify({ day: null, after, view: null }) };
    let view = keepView ? old?.view ?? null : null;
    if (!view) {
      try { view = choose(plan, next.planDay, trimmed(plan).groupIds); } catch (err) {
        if (strict) throw err;
        if (!err?.code) ctx.log.error(`fallo preparando el programado ${plan.id}:`, err);
      }
    }
    return { ...plan, nextAt: next.nextAt, state: 'on', problem: null, prepared: JSON.stringify({ day: next.planDay, after, view }) };
  }
  const save = (plan) => { sql.update.run(plan); return plan; };

  // ───────── lo que se ve ─────────

  const problemOf = (plan) => {
    const problem = parseJson(plan.problem, null);
    if (!problem) return null;
    const days = readDays(plan.days).map((d) => `los ${WEEKDAYS[d]}`), which = plan.repeat === 'once' ? 'Los deberes programados' : `Los deberes de ${days.length > 1 ? `${days.slice(0, -1).join(', ')} y ${days.at(-1)}` : days[0]}`;
    return { code: problem.code, text: `${which} están parados: ${(WHY[problem.code] ?? WHY.error)(problem.name)}.` };
  };
  function isQuiet(plan) {
    if (plan.repeat !== 'week' || plan.state !== 'on') return false;
    const last = sql.lastRuns.all(plan.id, today());
    return last.length === 2 && last.every(({ begun }) => !begun);
  }
  /** Plan (§7.1). `quiet`: las dos últimas tandas no las ha hecho nadie. */
  function toPlan(plan, names) {
    const recipe = parseJson(plan.recipe, {}), prepared = parseJson(plan.prepared, null), auto = plan.kind === 'schedule';
    // Al abrir uno guardado o a medias, quien ya no está en la clase se quita y se dice cuántos eran
    const chosen = recipe.audience?.userIds ?? [], here = chosen.length && !auto ? new Set(sql.mates.all(recipe.groupIds?.[0] ?? 0)) : null, left = here ? chosen.filter((id) => !here.has(id)).length : 0;
    if (left) recipe.audience.userIds = chosen.filter((id) => here.has(id));
    return {
      id: plan.id, kind: plan.kind, title: plan.title || recipe.title || (recipe.tasks?.length && recipe.tasks.every(({ kind }) => kind === 'mistakes') ? 'Sus fallos' : parts.build.titleFor(recipe)), recipe, groupNames: (recipe.groupIds ?? []).map((id) => names.get(id)).filter(Boolean),
      repeat: plan.repeat, days: readDays(plan.days), at: plan.at, nextAt: auto && plan.state === 'on' ? plan.nextAt : null, nextDue: auto && plan.state === 'on' && plan.nextAt ? dueOf(plan.nextAt.slice(0, 10), weekdayDue(recipe), holidaysOf(plan.teacherId)) : null,
      untilDay: plan.untilDay, state: plan.state, problem: problemOf(plan), prepared: auto && plan.state === 'on' ? prepared?.view ?? null : null, quiet: auto && isQuiet(plan), auto: plan.autoGroup !== null, left, updatedAt: toIso(plan.updatedAt),
    };
  }
  const namesOf = (userId) => new Map(ctx.services.groups.list(userId).map(({ id, name }) => [id, name]));
  const show = (id) => { const plan = sql.one.get(id); return toPlan(plan, namesOf(plan.teacherId)); };

  /** Los de esa clase. Los guardados valen para todas; los de una clase que ya no está salen en todas, para poder arreglarlos o quitarlos. */
  function list(user, { kind = null, groupId = null } = {}) {
    const names = namesOf(user.id), rows = sql.ofTeacher.all({ teacherId: user.id, kind }).filter((plan) => plan.kind !== 'schedule' || isOn());
    const here = (plan) => { const ids = (parseJson(plan.recipe, {}).groupIds ?? []).filter((id) => names.has(id)); return groupId === null || plan.kind === 'kept' || !ids.length || ids.includes(groupId); };
    return { plans: rows.filter(here).map((plan) => toPlan(plan, names)) };
  }

  // ───────── guardar ─────────

  const titleIn = (value) => (value === undefined || value === null || value === '' ? '' : parseText(value, 'título', { field: 'title', min: 0, max: ASSIGNMENTS.titleMax }));
  const insert = (user, kind, recipe, title, autoGroup = null) => Number(sql.insert.run({ teacherId: user.id, kind, title, recipe: JSON.stringify(recipe), autoGroup, now: ctx.now() }).lastInsertRowid);
  /** Si ya hay 20 borradores, se va el automático más antiguo. @returns {boolean} si queda sitio */
  function room(user) {
    while (sql.count.get(user.id, 'draft') >= ASSIGNMENTS.drafts) {
      const oldest = sql.oldestAuto.get(user.id);
      if (!oldest) return false;
      sql.remove.run(oldest);
    }
    return true;
  }
  /** El borrador al que vuelven los que se deshacen o se retiran: siempre cabe. @returns {object} Plan */
  function saveDraft(user, recipe, title = '') {
    room(user);
    return show(insert(user, 'draft', parts.recipe.check(user, recipe, { draft: true }), recipe.title ? title : ''));
  }

  const HOURS = Array.from({ length: 29 }, (_, i) => `${String(7 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
  /** Los campos de un programado, con lo que ya tuviera puesto. */
  function scheduleOf(input, plan) {
    const repeat = v.oneOf(input.repeat, 'cada cuánto', ['once', 'week'], { field: 'repeat', default: plan.repeat });
    const days = input.days === undefined ? readDays(plan.days) : v.array(input.days, 'días', { field: 'days', min: 1, max: 5, unique: true, of: (d) => v.int(d, 'día', { field: 'days', min: 1, max: 5 }) }).sort();
    if (!days.length || (repeat === 'once' && days.length > 1)) throw errors.validation(repeat === 'once' ? 'Elige un día para mandarlos.' : 'Elige qué días salen.', { field: 'days' });
    const at = v.oneOf(input.at, 'hora', HOURS, { field: 'at', default: plan.at }), given = input.untilDay === undefined ? plan.untilDay : input.untilDay, day = today();
    if (given !== null && given !== undefined && !isDay(given)) throw errors.validation('Elige hasta cuándo.', { field: 'untilDay' });
    const june = `${schoolYear(day) + 1}-06-20`, untilDay = repeat === 'once' ? null : given ?? (june >= day ? june : `${schoolYear(day) + 2}-06-20`);
    if (untilDay && untilDay < day) throw errors.validation('Ese día ya ha pasado.', { field: 'untilDay' });
    return { repeat, days: days.join(','), at, untilDay };
  }
  const noRun = () => errors.validation('Con esos días no sale ninguno: son fiesta o ya han pasado.', { field: 'days' });
  /** Un programado nuevo o cambiado: que lo que pide se pueda hacer hoy. Si no se puede elegir, se dice ahora y no el lunes. */
  function program(plan, options) {
    const next = schedule(plan, { strict: true, ...options });
    if (!next.nextAt) throw noRun();
    return next;
  }

  function create(user, input) {
    const { kind, recipe, title, auto } = v.object(input), type = v.oneOf(kind, 'qué guardas', ['draft', 'kept', 'schedule'], { field: 'kind' });
    if (type === 'schedule') control.assertPlans();
    const id = ctx.tx(() => {
      if (type === 'draft') {
        const clean = parts.recipe.check(user, recipe, { draft: true }), groupId = clean.groupIds[0] ?? null, own = auto === false || groupId === null ? null : groupId, now = ctx.now();
        const old = own === null ? null : sql.auto.get(user.id, own);
        if (old) { save({ ...old, title: titleIn(title), recipe: JSON.stringify(clean), updatedAt: now }); return old.id; }
        if (!room(user)) throw reasonError('max_plans', `Tienes ${ASSIGNMENTS.drafts} sin terminar. Quita alguno.`, { max: ASSIGNMENTS.drafts });
        return insert(user, 'draft', clean, titleIn(title), own);
      }
      const max = type === 'kept' ? ASSIGNMENTS.kept : ASSIGNMENTS.schedules;
      if (sql.count.get(user.id, type) >= max) throw reasonError('max_plans', type === 'kept' ? `Ya guardas ${max}. Quita alguno.` : `Ya tienes ${max} que se mandan solos. Quita alguno.`, { max });
      const clean = parts.recipe.check(user, recipe, type === 'kept' ? { kept: true } : { schedule: true }), made = insert(user, type, type === 'kept' ? { ...clean, due: null, people: {}, tasks: clean.tasks.map((task) => (task.kind === 'crossword' ? task : { ...task, pool: null })) } : clean, titleIn(title));
      if (type === 'schedule') {
        if (!clean.groupIds.some((groupId) => sql.people.get(groupId))) throw reasonError('nobody', 'En esta clase aún no hay nadie. Dales el código y podrás mandar deberes.');
        const plan = sql.one.get(made);
        save(program({ ...plan, ...scheduleOf({ repeat: 'once', at: ASSIGNMENTS.scheduleHour, ...input }, plan) }));
      }
      return made;
    });
    return { plan: show(id) };
  }

  /** @param {{ recipe?, title?, repeat?, days?, at?, untilDay?, paused?: boolean, skipNext?: true, prepared?: object }} changes */
  function update(user, id, changes) {
    ctx.tx(() => {
      let plan = { ...sql.one.get(id), updatedAt: ctx.now() };
      if (plan.kind === 'schedule') control.assertPlans();
      const given = (...keys) => keys.some((key) => changes[key] !== undefined);
      if (!given('recipe', 'title', 'repeat', 'days', 'at', 'untilDay', 'paused', 'skipNext', 'prepared')) throw errors.validation('No has cambiado nada.');
      const auto = plan.kind === 'schedule';
      if (!auto && given('repeat', 'days', 'at', 'untilDay', 'paused', 'skipNext', 'prepared')) throw errors.validation('Eso solo se puede en los que se mandan solos.', { field: 'kind' });
      if (given('title')) plan.title = titleIn(changes.title);
      if (given('recipe')) {
        const clean = parts.recipe.check(user, changes.recipe, { [plan.kind === 'draft' ? 'draft' : plan.kind]: true }), groupId = clean.groupIds[0] ?? null;
        plan.recipe = JSON.stringify(clean);
        if (plan.autoGroup !== null && groupId !== null && groupId !== plan.autoGroup) {        // el borrador automático se va con su clase nueva
          const other = sql.auto.get(user.id, groupId);
          if (other) sql.remove.run(other.id);
          plan.autoGroup = groupId;
        }
      }
      if (auto) plan = updateSchedule(user, plan, changes, given);
      save(plan);
    });
    return { plan: show(id) };
  }
  function updateSchedule(user, plan, changes, given) {
    const { after = null, day = null, view = null } = parseJson(plan.prepared, {}) ?? {};
    let next = plan;
    if (given('repeat', 'days', 'at', 'untilDay')) next = { ...next, ...scheduleOf(changes, plan) };
    if (given('prepared')) {                                    // «Cambiar solo estos»: a quién y para cuándo, los del programado
      if (plan.state !== 'on' || !plan.nextAt) throw errors.validation('Ahora no hay ninguno a punto de salir.', { field: 'prepared' });
      const own = parseJson(plan.recipe, {}), clean = parts.recipe.check(user, { ...v.object(changes.prepared, 'receta', { field: 'prepared' }), groupIds: own.groupIds, audience: { kind: 'class' }, due: { weekday: weekdayDue(own) } }, { schedule: true });
      const chosen = parts.build.previewOf(user, { ...clean, audience: own.audience }, { groupId: clean.groupIds[0] });
      return { ...next, prepared: JSON.stringify({ day, after, view: { ...chosen, people: null } }) };
    }
    const paused = given('paused') ? v.boolean(changes.paused, 'en pausa', { field: 'paused' }) : null;
    if (paused === true) return { ...next, state: plan.state === 'done' ? 'done' : 'paused', nextAt: null };
    if (plan.state === 'paused' && paused === null) return next;                               // en pausa se puede cambiar todo sin que se ponga en marcha
    if (given('skipNext')) {
      if (changes.skipNext !== true || plan.state !== 'on' || plan.repeat !== 'week' || !day) throw errors.validation('Ahora no hay ninguno que saltar.', { field: 'skipNext' });
      return schedule(next, { after: day, keepView: true });
    }
    // Reanudar, arreglar o cambiar días, hora o receta: el primer hueco que aún no ha pasado (§12.2)
    if (paused === false || given('recipe', 'repeat', 'days', 'at', 'untilDay')) return program(next, { after, keepView: Boolean(view) && !given('recipe') });
    return next;
  }

  const remove = (user, id) => { sql.remove.run(id); };

  // ───────── el reloj (§12.2) ─────────

  /** Manda una tanda y deja puesta la siguiente. Todo o nada: va en su propia transacción. */
  function launch(plan, now) {
    if (!sql.teacher.get(plan.teacherId)) { save({ ...plan, state: 'paused', nextAt: null }); return; }        // dejó de ser docente: se paran (§20)
    const user = { id: plan.teacherId }, saved = parseJson(plan.prepared, {}) ?? {}, off = holidaysOf(plan.teacherId, plan.nextAt.slice(0, 10)), when = whenOf(plan);
    // Con el servidor parado pueden haber pasado varias: sale, como mucho, la última que tocaba, y solo si su fecha no ha pasado.
    let turn = { planDay: saved.day ?? plan.nextAt.slice(0, 10), nextAt: plan.nextAt };
    if (plan.repeat === 'week') for (let next; (next = nextRun(when, plan.nextAt, off, turn.planDay)) && next.nextAt <= now;) turn = next;
    const recipe = trimmed(plan), day = dueOf(turn.nextAt.slice(0, 10), weekdayDue(recipe), off), late = !day || day < now.slice(0, 10);
    if (late && plan.repeat === 'once') { save({ ...plan, state: 'stuck', nextAt: null, problem: JSON.stringify({ code: 'missed' }) }); return; }
    if (!late) {
      const { tasks, seed, title, note } = saved.view?.recipe ?? choose(plan, turn.planDay, recipe.groupIds).recipe;
      const clean = parts.recipe.check(user, { ...recipe, title, note, tasks, seed, people: {} }, { schedule: true });
      const shared = {}, sent = clean.groupIds.map((groupId) => parts.manage.sendTo(user, { ...clean, due: { day } }, { groupId, plan: { id: plan.id, day: turn.planDay }, visibleAt: ctx.now(), strict: false, fresh: FRESH_MS, shared })).filter(Boolean);
      if (!sent.length) throw reasonError('nobody', 'No queda nadie a quien mandárselos.');
    }
    const next = { ...plan, runs: plan.runs + (late ? 0 : 1), updatedAt: ctx.now() };
    save(plan.repeat === 'once' ? { ...next, state: 'done', nextAt: null, prepared: null } : schedule(next, { after: turn.planDay }));
  }
  /** Por qué no ha podido salir: { code, name }. Primero, si le falta algún tema. */
  function whyNot(plan, err) {
    const code = err?.details?.reason ?? err?.code;
    if (code === 'group_gone') return { code };
    const { tasks = [] } = parseJson(plan.recipe, {}), { packs, customPacks, control } = ctx.services, names = new Map((parseJson(plan.prepared, {})?.view?.tasks ?? []).flatMap((task) => [...(task.questions ?? []), ...(task.bag ?? [])]).map((q) => [q.packId, q.packName]));
    for (const id of tasks.flatMap((task) => task.packIds ?? [])) {
      if (id.startsWith('custom:') ? !customPacks.lookOf(id) : !packs.get(id)) return { code: 'pack_gone', name: names.get(id) ?? null };
      if (!id.startsWith('custom:') && !control.isPackOn(id)) return { code: 'pack_off', name: packs.get(id).subject ?? packs.get(id).name };
      try { ctx.services.homework.tools.describePack(plan.teacherId, id); } catch { return { code: 'pack_gone', name: customPacks.lookOf(id)?.name ?? null }; }
    }
    if (REASONS[code]) return { code: REASONS[code] };
    ctx.log.error(`fallo mandando el programado ${plan.id}:`, err);
    return { code: 'error' };
  }
  /**
   * Lo que tocaba con el interruptor apagado no sale con retraso: los de cada semana esperan a su próximo día; los de un solo día se paran y lo dicen.
   * Se mira al encenderlo y en cada repaso, por si el servidor se cayó justo entonces.
   */
  function skipMissed() {
    const since = spainTime(control.plansSince());
    for (const plan of sql.due.all(since)) {
      if (plan.nextAt >= since) continue;
      const updatedAt = ctx.now();
      if (plan.repeat === 'once') sql.stop.run({ id: plan.id, nextAt: plan.nextAt, problem: JSON.stringify({ code: 'switched_off' }), now: updatedAt });
      else save(schedule({ ...plan, updatedAt }, { keepView: true }));
    }
  }
  control.onChange(() => { if (isOn()) ctx.tx(skipMissed); });

  /** Otro servidor tiene la base ocupada o ya ha mandado esa tanda: no es un fallo de los deberes, y se vuelve a mirar en 30 segundos. */
  const isOther = (err) => /^SQLITE_(BUSY|LOCKED)/.test(String(err?.code));
  const claim = db.transaction((id, nextAt, now) => {
    const plan = sql.one.get(id);
    if (plan?.kind === 'schedule' && plan.state === 'on' && plan.nextAt === nextAt && isOn()) launch(plan, now);
  });
  /** Esa tanda ya salió (el reloj del servidor ha vuelto atrás, o la mandó otro): se pasa a la siguiente sin repetirla. @returns {boolean} si de verdad había salido */
  const already = (plan) => ctx.tx(() => {
    const now = sql.one.get(plan.id), day = parseJson(plan.prepared, {})?.day ?? plan.nextAt.slice(0, 10);
    if (!now || now.nextAt !== plan.nextAt) return true;
    if (!sql.sent.get(plan.id, day)) return false;
    save(plan.repeat === 'once' ? { ...now, state: 'done', nextAt: null, prepared: null, updatedAt: ctx.now() } : schedule({ ...now, updatedAt: ctx.now() }, { after: day }));
    return true;
  });
  /** Uno que ya tocaba. Si falla, se queda parado y dice por qué. Se vuelve a leer DENTRO, con la base ya cogida. */
  function runOne(plan, now) {
    try { claim.immediate(plan.id, plan.nextAt, now); } catch (err) {
      if (isOther(err)) return;
      if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE' && already(plan)) return;
      try { sql.stop.run({ id: plan.id, nextAt: plan.nextAt, problem: JSON.stringify(whyNot(plan, err)), now: ctx.now() }); } catch (again) { if (!isOther(again)) ctx.log.error(`fallo parando el programado ${plan.id}:`, again); }
    }
  }

  let lastDay = null;
  const safely = (what, fn) => { try { fn(); } catch (err) { if (err?.code !== 'not_implemented') ctx.log.error(`fallo en el repaso de los deberes (${what}):`, err); } };
  /** Cada 30 segundos: manda lo que toque y avisa. En el primer repaso y en el primero de cada día, además: el globo, los borradores viejos y los textos sin usar. */
  function* steps() {
    const day = today(), now = local();
    if (lastDay === null) safely('quien entró', () => parts.manage.repair());
    let due = [];
    if (isOn()) safely('programados', () => { ctx.tx(skipMissed); due = sql.due.all(now); });
    for (const plan of due) { yield; safely('programados', () => runOne(plan, now)); }
    if (due.length) yield;
    safely('avisos', () => parts.manage.announce());
    if (lastDay === day) return;
    lastDay = day;
    safely('globo', () => parts.goal.tick(day));
    safely('borradores', () => { sql.oldDrafts.run(ctx.now() - ASSIGNMENTS.autoDraftDays * DAY_MS); sql.oldDone.run(ctx.now() - DONE_DAYS * DAY_MS); });
    safely('textos', () => parts.texts.sweep());
  }
  const tick = () => { for (const step of steps()) void step; };
  /** El repaso de verdad: entre un programado y otro contesta a los demás, para no frenar una partida en directo. */
  let walking = null, closed = false;
  function walk() {
    if (closed) return;
    walking ??= steps();
    let done = true;
    try { ({ done } = walking.next()); } catch (err) { ctx.log.error('fallo en el repaso de los deberes:', err); }
    if (done) walking = null; else setImmediate(walk);
  }
  if (ctx.config.NODE_ENV !== 'test') {                         // en las pruebas se llama a mano, con su propio reloj
    const start = () => { if (!walking) walk(); }, first = setTimeout(start, FIRST_MS), timer = setInterval(start, EVERY_MS);
    first.unref();
    timer.unref();
    ctx.registry.onClose(() => { closed = true; clearTimeout(first); clearInterval(timer); });
  }

  return { list, create, update, remove, holidays, setHolidays, tick, holidaysOf, saveDraft };
}
