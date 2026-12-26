// Todo lo que hace falta para abrir la pantalla de mandar, de una vez (docs/DEBERES.md §2.1 y §7.1).
import { ASSIGNMENTS, isPlural, whenOf } from '../../../shared/assignments.js';
import { parseJson } from '../../db/index.js';
import { addDays, dayDiff, gameDay, weekdayOf } from '../../lib/dates.js';
import { errors } from '../../lib/errors.js';
import { byName } from '../groups/common.js';
import { WEEKDAYS, fitsGrade } from './build.js';
import { dueOf, isSchool } from './calendar.js';
import { signatureOf } from './recipe.js';

const LAST = 'assignments:last', AGAIN = 3, AGAIN_LOOK = 40;
/** La cantidad de costumbre, siempre una de las que se pueden mandar: la última vez pudieron ser 8 elegidas una a una. */
const usualCount = (last, grade) => (Number.isInteger(last) ? ASSIGNMENTS.counts.reduce((best, n) => (Math.abs(n - last) < Math.abs(best - last) ? n : best)) : grade <= 2 ? 5 : 10);
const capital = (text) => text.replace(/^./, (c) => c.toUpperCase());

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createStart(ctx, parts) {
  const { db } = ctx;
  const sql = {
    lastDue: db.prepare('SELECT due_day AS day, created_at AS at FROM assignments WHERE group_id = @groupId UNION ALL SELECT due_day, created_at FROM homework WHERE group_id = @groupId ORDER BY 2 DESC LIMIT 1'),
    lastGroup: db.prepare(`SELECT group_id FROM (SELECT a.group_id, a.created_at AS at FROM assignments a JOIN class_groups g ON g.id = a.group_id WHERE g.teacher_id = @teacherId
      UNION ALL SELECT h.group_id, h.created_at FROM homework h JOIN class_groups g ON g.id = h.group_id WHERE g.teacher_id = @teacherId) ORDER BY at DESC LIMIT 1`).pluck(),
    people: db.prepare('SELECT m.user_id AS userId, m.alias, u.username, u.equipped_avatar AS avatar FROM class_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ?'),
    sent: db.prepare(`SELECT id, title, due_day AS day, created_at AS at, recipe FROM assignments WHERE group_id = ? ORDER BY id DESC LIMIT ${AGAIN_LOOK}`),
    sentClassic: db.prepare(`SELECT id, title, due_day AS day, created_at AS at, pack_ids AS packIds, difficulty, question_count AS count FROM homework WHERE group_id = ? ORDER BY id DESC LIMIT ${AGAIN_LOOK}`),
    // Qué temas usa la clase y a cuántas personas les cuestan (12 respuestas o más este mes y 4 de cada 10 o menos)
    packs: db.prepare(`SELECT packId, SUM(answers) AS answers, SUM(answers >= @min) AS known, SUM(answers >= @min AND correct <= answers * @share) AS weak FROM
      (SELECT s.pack_id AS packId, SUM(s.answers) AS answers, SUM(s.correct) AS correct FROM class_group_members m JOIN answer_stats s ON s.user_id = m.user_id AND s.day >= MAX(m.joined_day, @from) WHERE m.group_id = @groupId GROUP BY m.user_id, s.pack_id) GROUP BY packId`),
  };

  // ───────── fechas (§2.3) ─────────

  /** El primer día con ese nombre, desde mañana, que tenga clase. */
  const nextDay = (today, weekday, holidays) => dueOf(today, weekday, holidays);
  function datesFor(groupId, today, holidays) {
    const last = sql.lastDue.get({ groupId }), want = last && weekdayOf(last.day) <= 5 ? weekdayOf(last.day) : null;
    const friday = nextDay(today, 5, holidays), usual = want ? nextDay(today, want, holidays) : friday && dayDiff(today, friday) >= 2 ? friday : nextDay(today, 1, holidays);
    let next = addDays(today, 1);
    for (let i = 0; i < ASSIGNMENTS.maxDays && !isSchool(next, holidays); i += 1) next = addDays(next, 1);
    // En vacaciones casi todos caen en el mismo día: se sigue por las semanas de después hasta tener 3.
    const later = Array.from({ length: 16 }, (_, i) => addDays(today, 7 * i)).flatMap((day) => [5, 1, 3].map((weekday) => nextDay(day, weekday, holidays)));
    const days = [...new Set([next, usual, ...later])].filter((day) => day && dayDiff(today, day) <= ASSIGNMENTS.maxDays).slice(0, 3).sort();
    const label = (day) => { const when = whenOf(day, today); return when === 'tomorrow' ? 'Mañana' : capital(WEEKDAYS[weekdayOf(day)]); };
    return { usualDay: usual ?? next, dueChoices: days.map((day) => ({ day, label: label(day) })) };
  }
  /** Los días de fiesta entre semana de los próximos 120: en gris en el calendario. */
  function noSchoolFrom(today, holidays) {
    const out = [];
    for (let i = 0; i <= ASSIGNMENTS.maxDays; i += 1) {
      const day = addDays(today, i), name = weekdayOf(day) <= 5 && holidays.find(({ from, to }) => day >= from && day <= to)?.name;
      if (name) out.push({ day, name });
    }
    return out;
  }

  // ───────── temas ─────────

  function packsOf(user, group, today) {
    const { packs, control } = ctx.services, { build, recipe } = parts, { weakPackMin: min, weakPackShare: share, weakDays, weakPeople, weakClassShare } = ASSIGNMENTS;
    const facts = new Map(sql.packs.all({ groupId: group.id, from: addDays(today, -weakDays), min, share }).map((row) => [row.packId, row])), notYet = build.notYetOf(user, [group.id]), allowed = new Set(build.allowedNow());
    const list = packs.list().filter(({ id }) => control.isPackOn(id)).map(({ id }) => {
      const book = recipe.concepts(id), { known = 0, weak = 0, answers = 0 } = facts.get(id) ?? {}, count = new Map();
      if (book) for (const q of build.questionsOf(user, id)) if (!q.snd && allowed.has(q.d) && !notYet.has(q.id) && fitsGrade(q, group.grade)) { const key = `${book.of.get(q.id)}:${q.d}`; count.set(key, (count.get(key) ?? 0) + 1); }
      return {
        ...build.lookOf(id), planet: packs.get(id).name.replace(/^Planeta\s+/, ''), seconds: build.secondsOf(user, id, group.grade), hard: weak >= weakPeople && weak >= known * weakClassShare - 1e-9, answers,
        // Se enseñan desde el curso en que se dan: «Decimales» no le dice nada a 1.º
        concepts: (book?.list ?? []).filter(({ from = 1 }) => from <= group.grade).map((one) => ({ id: one.id, label: one.label, short: one.short, plural: isPlural(one.short), available: [null, ...[1, 2, 3, 4].map((d) => count.get(`${one.id}:${d}`) ?? 0)] })),
      };
    });
    // Los que cuestan y los que más usa, delante; los demás, en el orden del juego.
    return list.map((pack, i) => ({ pack, i })).sort((a, b) => b.pack.hard - a.pack.hard || b.pack.answers - a.pack.answers || a.i - b.i).map(({ pack: { answers, ...pack } }) => { void answers; return pack; });
  }
  function ownPacksOf(user, group) {
    const { customPacks, homework } = ctx.services, { build } = parts, out = [], { grade } = group, notYet = build.notYetOf(user, [group.id]), allowed = new Set(build.allowedNow());
    for (const { packId } of customPacks.list(user.id)) {
      try { homework.tools.describePack(user.id, packId); } catch { continue; }          // aún no llega a 5 preguntas
      const all = build.questionsOf(user, packId), usable = all.filter((q) => allowed.has(q.d) && !notYet.has(q.id) && fitsGrade(q, grade)), count = (list) => [null, ...[1, 2, 3, 4].map((d) => list.filter((q) => q.d === d).length)];
      // Cuántas hay de cada dificultad, sin y con las de sonido: el «+» no pasa de ahí y se dice la dificultad que saldrá de verdad
      out.push({ ...build.lookOf(packId), seconds: build.secondsOf(user, packId, grade), total: all.length, available: count(usable.filter((q) => !q.snd)), withSounds: count(usable) });
    }
    return out;
  }
  /** Los que no se ofrecen pero pueden venir en unos deberes de otro día: planetas apagados y paquetes de otros docentes. Para decir su nombre y qué les pasa. */
  function othersOf(user) {
    const { packs, control, customPacks } = ctx.services;
    return [
      ...packs.list().filter(({ id }) => !control.isPackOn(id)).map(({ id }) => ({ ...parts.build.lookOf(id), off: true })),
      ...customPacks.teacherPacks(ctx.services.users.getById(user.id)).filter(({ mine }) => !mine).map(({ packId, off }) => ({ ...parts.build.lookOf(packId), off })),
    ];
  }

  // ───────── «Otra vez» (§12.4) ─────────

  /** Los 3 últimos distintos: las recetas iguales salen una vez, con la fecha de la última. */
  function againOf(groupId) {
    const mine = sql.sent.all(groupId).map(({ recipe, ...row }) => { const clean = parseJson(recipe, {}); return { ...row, kind: 'path', key: signatureOf(clean), count: clean.tasks.reduce((n, task) => n + (task.count ?? 0), 0) }; });
    const old = sql.sentClassic.all(groupId).map(({ packIds, difficulty, ...row }) => ({ ...row, kind: 'classic', key: signatureOf({ tasks: [{ kind: 'questions', packIds: parseJson(packIds, []), difficulty: [difficulty], count: row.count, fixed: [] }] }) }));
    const seen = new Set();
    return [...mine, ...old].sort((a, b) => b.at - a.at).filter(({ key }) => !seen.has(key) && seen.add(key)).slice(0, AGAIN).map(({ id, kind, title, count, day }) => ({ id, kind, title, count, day }));
  }

  /** @param {{ groupId: number|null }} o sin clase, la última a la que mandó @returns {object} Start (§7.1) */
  function start(user, { groupId = null } = {}) {
    const { groups, users, control, crosswordContent } = ctx.services, all = groups.list(user.id);
    if (!all.length) throw errors.notFound('Primero crea una clase.');
    const last = users.getData(user.id, LAST, {}), wanted = groupId ?? last.groupId ?? sql.lastGroup.get({ teacherId: user.id }), group = all.find(({ id }) => id === wanted) ?? all[0];
    const today = gameDay(ctx.now()), holidays = parts.plans.holidaysOf(user.id, today), { usualDay, dueChoices } = datesFor(group.id, today, holidays), grade = parts.build.gradeOf(group.id), before = last.groups?.[group.id] ?? {};
    const people = sql.people.all(group.id).sort(byName).map(({ userId, alias, username, avatar }) => ({ userId, alias: alias ?? username, avatar })), info = { ...group, grade };
    const { plans } = parts.plans.list(user, { groupId: group.id }), draft = plans.find(({ kind, auto }) => kind === 'draft' && auto) ?? plans.find(({ kind }) => kind === 'draft');
    const recipe = parts.recipe.check(user, { groupIds: [group.id], due: { day: usualDay }, tailored: before.tailored ?? false, goal: before.goal ?? true, tasks: [] }, { draft: true });
    return {
      today, group: { id: group.id, name: group.name, color: group.color, grade, people: people.length }, groups: all.map(({ id, name, memberCount }) => ({ id, name, people: memberCount })), recipe, dueChoices, usualDay,
      // Lo de la última vez: cuántas preguntas y, si eligió dificultad en esta clase, cuál
      usual: { count: usualCount(last.count, grade), difficulty: before.difficulty ?? null },
      packs: packsOf(user, info, today), ownPacks: ownPacksOf(user, info), others: othersOf(user), subgroups: parts.subgroups.ofGroup(group.id), people, draft: draft ? { id: draft.id, title: draft.title } : null, again: againOf(group.id),
      kept: plans.filter(({ kind }) => kind === 'kept').map(({ id, title }) => ({ id, title })), noSchool: noSchoolFrom(today, holidays),
      can: { calc: parts.calc.available(), crossword: Boolean(crosswordContent?.available) && control.isModeOn('crosswords'), sounds: control.isSoundsOn(), experto: control.isDifficultyOn(4), levels: [1, 2, 3, 4].filter((d) => control.isDifficultyOn(d)) },
    };
  }

  return { start };
}
