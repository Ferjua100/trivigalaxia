// Elegir lo que lleva cada parada y lo que le toca a cada persona (docs/DEBERES.md §3.2 y §4). Es la ÚNICA función para mandar, programar y ver
// antes: lo que se ve es lo que se manda. Con la misma receta (y su `seed`) sale siempre lo mismo. NO ESCRIBE NADA: quien manda guarda los textos.
//
//   build(user, recipe, { groupId }) → { tasks, texts, people, minutes, warnings, title }
//     tasks[i]  = { kind, total, pay, config, content }         lo que va en assignment_tasks (config se puede enseñar; content lleva la solución)
//     texts     = [{ ownerId, question }]                       para texts.keep(), en la misma transacción
//     people[j] = { userId, picks: null | { '<i>': {…} } }      por POSICIÓN de parada: al guardar se cambia por su número
//
// Lo que lleva cada `content` y cada `picks` (además de lo de §5):
//   preguntas a medida  content { fixed: [], common, bag } · picks { keys, r, own, s }
//   cálculo a medida    content { ops, level, step } · picks { ops: [operaciones] | null, s }. null: hace las de `content.ops`
//   crucigrama          content { boards | puzzle, clues: 'auto'|'easy'|'hard' }
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASSIGNMENTS, minutesOf, questionSeconds, shortSubject, titleOf, stopLabel } from '../../../shared/assignments.js';
import { bank, firstStep, floorOf, KINDS } from '../../../shared/clasicos/calculo.js';
import { DIFFICULTY_IDS, GROUPS, gradeToDifficulty } from '../../../shared/constants.js';
import { clueLevel, onlyLetters } from '../../../shared/crosswords.js';
import { soundCap } from '../../../shared/sounds.js';
import { FIRST_MAPS, readBanks } from '../../../tools/crosswords/bank.mjs';
import { parseJson } from '../../db/index.js';
import { addDays, dayDiff, gameDay, weekdayOf } from '../../lib/dates.js';
import { errors } from '../../lib/errors.js';
import { EXTRA_BANK, buildMessage, messageShelf, openMessage, withTexts } from '../../lib/messagePuzzle.js';
import { findBadWord } from '../../lib/profanity.js';
import { createRng } from '../../lib/rng.js';
import { byName, reasonError } from '../groups/common.js';
import { mixFormats, takeTurns } from '../questions.js';
import * as tailor from './tailor.js';

const USED_LOOK = 60;                  // hasta cuántos deberes atrás se mira qué ha salido
const STATS_DAYS = 400;                // más atrás ya no pesa nada (la mitad cada 60 días)
const WRONG_LOOK = 150;                // fallos de cada persona, los más recientes
const SECRET_TRIES = 6;
const MISTAKE_PACKS = 6;               // «Sus fallos» de todos los temas: con cuántos se completa, de los que más usa la clase
const WEEKDAYS = [null, 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const SLIP_DAYS = 3;                              // «Ya mandaste esto»: solo si fue hace nada
/** En 1.º no se pasa de 99: «200 + 300» está en Fácil, pero es de 2.º. */
export const fitsGrade = (q, grade) => grade !== 1 || q.packId !== 'mates' || !/\d{3}/.test([q.q, q.a, ...(q.o ?? [])].join(' '));
/** «el viernes 9» y «2 de marzo» */
export const dayText = (day) => `${WEEKDAYS[weekdayOf(day)]} ${Number(day.slice(8))}`;
export const dateText = (day) => `${Number(day.slice(8))} de ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
export { WEEKDAYS };

const isCustom = (packId) => packId.startsWith('custom:');
const sum = (list) => list.reduce((a, b) => a + b, 0);
const noMore = (available) => reasonError('not_enough_questions', available ? `Solo quedan ${available} preguntas así. Elige menos o cambia el tema.` : 'No quedan preguntas así. Cambia el tema.', { available });
const stale = (ids) => errors.validation('Alguna de las preguntas ya no vale. Cámbiala y vuelve a intentarlo.', { reason: 'stale_question', ids });

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createBuild(ctx, parts) {
  const { db } = ctx;
  const MEMBER = 'FROM class_group_members m WHERE m.group_id = @groupId AND (@only IS NULL OR m.user_id = @only)';
  const sql = {
    group: db.prepare('SELECT id, name, grade FROM class_groups WHERE id = ?'),
    commonGrade: db.prepare('SELECT u.grade FROM class_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND u.is_teacher = 0 GROUP BY u.grade ORDER BY COUNT(*) DESC, u.grade LIMIT 1').pluck(),
    members: db.prepare(`SELECT m.user_id AS userId, m.alias, u.username, u.equipped_avatar AS avatar, COALESCE(p.shift, 0) AS pref
      FROM class_group_members m JOIN users u ON u.id = m.user_id LEFT JOIN class_member_prefs p ON p.group_id = m.group_id AND p.user_id = m.user_id
      WHERE m.group_id = @groupId AND (@only IS NULL OR m.user_id = @only) ORDER BY m.user_id`),
    subgroup: db.prepare('SELECT s.user_id FROM class_subgroup_members s JOIN class_subgroups g ON g.id = s.subgroup_id WHERE s.subgroup_id = ? AND g.group_id = ?').pluck(),
    inBatch: db.prepare('SELECT p.user_id FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id WHERE a.batch_id = ?').pluck(),
    // Por semanas: así una persona con años de respuestas son unas pocas filas. Solo desde que entró en la clase (§3.1).
    stats: db.prepare(`SELECT s.user_id AS userId, s.pack_id AS packId, s.difficulty AS d, CAST((julianday(@today) - julianday(s.day)) / 7 AS INTEGER) AS week, SUM(s.answers) AS answers, SUM(s.correct) AS correct
      FROM class_group_members m JOIN answer_stats s ON s.user_id = m.user_id AND s.day >= MAX(m.joined_day, @from)
      WHERE m.group_id = @groupId AND (@only IS NULL OR m.user_id = @only) GROUP BY s.user_id, s.pack_id, s.difficulty, week`),
    wrong: db.prepare(`SELECT w.user_id AS userId, w.question_id AS id, w.pack_id AS packId FROM class_group_members m JOIN wrong_answers w ON w.user_id = m.user_id AND w.last_wrong_at >= m.joined_at
      WHERE m.group_id = @groupId AND (@only IS NULL OR m.user_id = @only) ORDER BY w.user_id, w.last_wrong_at DESC, w.question_id`),
    seen: db.prepare(`SELECT s.user_id AS userId, s.question_id AS id FROM seen_questions s WHERE s.user_id IN (SELECT m.user_id ${MEMBER}) AND s.question_id IN (SELECT value FROM json_each(@ids))`),
    usedNew: db.prepare(`SELECT a.batch_id AS batch, a.created_at AS at, k.kind, k.content FROM (SELECT id, batch_id, created_at FROM assignments WHERE group_id = @groupId AND id <> @ignore ORDER BY id DESC LIMIT ${USED_LOOK}) a
      JOIN assignment_tasks k ON k.assignment_id = a.id AND k.kind IN ('questions', 'mistakes', 'calc')`),
    usedOld: db.prepare(`SELECT created_at AS at, question_ids AS ids FROM homework WHERE group_id = ? ORDER BY id DESC LIMIT ${USED_LOOK}`),
    idsOf: db.prepare("SELECT key, json_extract(body, '$.id') AS id FROM assignment_texts WHERE key IN (SELECT value FROM json_each(?))"),
    popular: db.prepare(`SELECT s.pack_id AS packId FROM class_group_members m JOIN answer_stats s ON s.user_id = m.user_id AND s.day >= MAX(m.joined_day, @from) WHERE m.group_id = @groupId GROUP BY s.pack_id ORDER BY SUM(s.answers) DESC, s.pack_id`).pluck(),
    sentBefore: db.prepare(`SELECT recipe, created_at AS at, due_day AS day FROM assignments WHERE group_id = ? AND id <> ? ORDER BY id DESC LIMIT ${USED_LOOK}`),
  };

  // ───────── la clase ─────────

  /** El curso de la clase: el suyo o, si no tiene, el más corriente entre sus alumnos; sin nadie, 3.º (§2.1). Nunca el de cada cual. */
  const gradeOf = (groupId) => sql.group.get(groupId)?.grade ?? sql.commonGrade.get(groupId) ?? 3;
  /** Las dificultades encendidas en el Panel. */
  const allowedNow = () => ctx.services.control.difficultyLimit() ?? DIFFICULTY_IDS;
  /** La dificultad del curso o, si está apagada, la encendida más cercana. */
  const usualOf = (grade) => { const d = gradeToDifficulty(grade); return tailor.fold(Array.from({ length: 4 }, (_, i) => (i + 1 === d ? 1 : 0)), allowedNow()).indexOf(1) + 1; };
  const notYetOf = (user, groupIds) => { const all = ctx.services.users.getData(user.id, 'assignments:notYet', {}); return new Set(groupIds.flatMap((id) => all[id] ?? [])); };

  /** A quién le tocan, HOY. Los grupos se resuelven ahora; quien ya no está, no sale. */
  function audienceNow(recipe, groupId, only = null) {
    const all = sql.members.all({ groupId, only }), { kind } = recipe.audience;
    if (kind === 'class') return all;
    if (kind === 'rest') { const has = new Set(sql.inBatch.all(recipe.audience.batchId)); return all.filter(({ userId }) => !has.has(userId)); }
    const chosen = new Set([...recipe.audience.userIds, ...recipe.audience.subgroupIds.flatMap((id) => sql.subgroup.all(id, groupId))]);
    return all.filter(({ userId }) => chosen.has(userId));
  }

  /**
   * Lo que ya ha salido en la clase: { ids: id → { times, at }, calc: claves de cuentas de las 10 últimas }. `times` 0 = en los últimos que se mandaron.
   * Cuentan los de antes. De unos a medida, toda la bolsa: a alguien le tocaron.
   */
  function usedIn(groupIds, ignore = 0) {
    const ids = new Map(), calc = new Set();
    for (const groupId of groupIds) {
      const sent = [];
      const byBatch = new Map();
      for (const { batch, at, kind, content } of sql.usedNew.all({ groupId, ignore })) {
        if (!byBatch.has(batch)) { byBatch.set(batch, { at, keys: [], ids: [], calc: [] }); sent.push(byBatch.get(batch)); }
        const one = byBatch.get(batch), { fixed = [], common = [], bag = {}, ops = [] } = parseJson(content, {});
        if (kind === 'calc') one.calc.push(...ops.map(({ key }) => key)); else one.keys.push(...fixed, ...common, ...Object.values(bag).flat());
      }
      const names = new Map(sql.idsOf.all(JSON.stringify([...new Set(sent.flatMap(({ keys }) => keys))])).map(({ key, id }) => [key, id]));
      for (const one of sent) one.ids = one.keys.map((key) => names.get(key)).filter(Boolean);
      for (const { at, ids: list } of sql.usedOld.all(groupId)) sent.push({ at, ids: parseJson(list, []), calc: [] });
      sent.sort((a, b) => b.at - a.at).forEach(({ at, ids: list, calc: keys }, times) => {
        for (const id of list) if (!ids.has(id) || ids.get(id).at < at) ids.set(id, { times: Math.min(times, ids.get(id)?.times ?? times), at });
        if (times < ASSIGNMENTS.bagTimes) for (const key of keys) calc.add(key);
      });
    }
    return { ids, calc };
  }

  // ───────── las preguntas de un tema ─────────

  /** Todas las que se pueden mandar de un paquete, en un orden que no cambia. */
  function questionsOf(user, packId) {
    const { packs, homework, maps, customPacks, questions } = ctx.services;
    if (!isCustom(packId)) return packs.get(packId)?.questions.filter((q) => !maps.isGone(q)) ?? [];
    const own = customPacks.lookOf(packId)?.authorId === user.id ? customPacks.list(user.id).find((pack) => pack.packId === packId) : null;
    // «Mis preguntas» con menos de 5: aún no se puede jugar ni mandar entero, pero sí buscar en él y elegir a mano.
    if (own && !own.playable) return customPacks.get(user.id, own.id).questions.map(({ id }) => questions.getQuestion(`${packId}:${id}`)).filter((q) => q && !maps.isGone(q));
    return homework.tools.poolOf(user.id, [packId]).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  }
  /** Una pregunta elegida a mano: ¿puede mandarla? Las suyas valen aunque su paquete aún no llegue a 5. */
  function mayUse(user, q) {
    const { control, customPacks, maps, homework, questions } = ctx.services;
    if (!q || questions.isOff(q.id) || maps.isGone(q) || (q.snd && !control.isSoundsOn()) || !control.isDifficultyOn(q.d)) return false;
    if (!isCustom(q.packId)) return control.isPackOn(q.packId);
    if (customPacks.lookOf(q.packId)?.authorId === user.id) return true;
    try { return Boolean(homework.tools.describePack(user.id, q.packId)); } catch { return false; }
  }

  const lengths = new Map();
  let lengthsOf = 0;
  /** Segundos de una pregunta de ese paquete, por dificultad: [null, 34, 31, 36, 40]. Los del juego se calculan una vez por curso, y otra si el profe cambia o apaga alguna. */
  function secondsOf(user, packId, grade) {
    const version = ctx.services.control.version();
    if (version !== lengthsOf) { lengths.clear(); lengthsOf = version; }
    const key = `${packId}:${grade}`;
    if (lengths.has(key)) return lengths.get(key);
    const all = questionsOf(user, packId).filter((q) => !q.snd);
    const out = [null, ...DIFFICULTY_IDS.map((d) => { const list = all.filter((q) => q.d === d); return list.length ? Math.round(sum(list.map((q) => questionSeconds(q, grade))) / list.length) : null; })];
    if (!isCustom(packId)) lengths.set(key, out);
    return out;
  }
  /** Los de una pregunta cualquiera de una parada: SIEMPRE con el curso de la clase, igual para todos (§4.5). */
  function stopSeconds(user, packIds, difficulties, grade) {
    const list = packIds.flatMap((id) => { const all = secondsOf(user, id, grade), own = difficulties.map((d) => all[d]).filter(Boolean); return own.length ? own : all.filter(Boolean); });
    return list.length ? sum(list) / list.length : undefined;
  }

  const subjectOf = (packId) => shortSubject(ctx.services.packs.get(packId)?.subject ?? ctx.services.customPacks.lookOf(packId)?.name ?? '');
  const namesOf = (packIds) => new Map(packIds.map((id) => [id, subjectOf(id)]));
  /** Cómo se enseña un paquete: el nombre es el del tema. */
  function lookOf(packId) {
    const pack = ctx.services.packs.get(packId) ?? ctx.services.customPacks.lookOf(packId);
    return pack ? { id: packId, name: shortSubject(pack.subject ?? pack.name), emoji: pack.emoji, colors: pack.colors, style: pack.style } : null;
  }
  const taskNames = (tasks) => namesOf([...new Set(tasks.flatMap((task) => task.packIds ?? []))]);

  /** El título que se escribe solo. */
  const titleFor = ({ tasks = [] }) => titleOf(tasks, taskNames(tasks));

  // ───────── una tanda ─────────

  /** Todo lo que comparten las paradas de unos deberes. Lo caro se mira la primera vez que hace falta. `like`: la mesa de otra vuelta de lo mismo, para no volver a mirarlo. `shared`: lo que vale para todas las clases de un mismo envío. */
  function desk(user, recipe, groupId, { only = null, ignore = 0, exclude = [], strict = true, fresh = null, members = null, like = null, shared = null } = {}) {
    const grade = gradeOf(groupId), groupIds = recipe.groupIds.length ? recipe.groupIds : [groupId], today = gameDay(ctx.now()), from = addDays(today, -STATS_DAYS);
    const once = (make) => { let value; return () => (value ??= make()); };
    const stats = like?.stats ?? once(() => {
      const by = new Map();
      for (const { userId, packId, d, week, answers, correct } of sql.stats.iterate({ groupId, only, today, from })) {
        if (!by.has(userId)) by.set(userId, []);
        by.get(userId).push({ packId, d, answers, correct, ageDays: week * 7 + 3 });
      }
      return by;
    });
    const wrong = like?.wrong ?? once(() => {
      const by = new Map();
      for (const { userId, id, packId } of sql.wrong.iterate({ groupId, only })) {
        if (!by.has(userId)) by.set(userId, []);
        if (by.get(userId).length < WRONG_LOOK) by.get(userId).push({ id, packId });
      }
      return by;
    });
    const same = like ?? shared ?? {}, real = same.real ??= new Map(), author = same.author ??= new Map();
    /** «Sus fallos» y el repaso: solo del juego o de quien los manda. Lo que escribió otro docente ni se enseña ni se copia (§4.2). */
    const isMine = (packId) => {
      const { control, packs, customPacks } = ctx.services;
      if (!author.has(packId)) author.set(packId, isCustom(packId) ? customPacks.lookOf(packId)?.authorId === user.id : Boolean(packs.get(packId)) && control.isPackOn(packId));
      return author.get(packId);
    };
    const questionOf = (id) => { if (!real.has(id)) real.set(id, ctx.services.questions.getQuestion(id)); return real.get(id); };
    const texts = same.texts ??= new Map(), keys = same.keys ??= new Map();
    /** La clave de una pregunta, y se apunta su texto para guardarlo. */
    const keyOf = (q) => {
      if (keys.has(q.id)) return keys.get(q.id);
      const { d, ...copy } = ctx.services.homework.tools.copyOf(q), question = { ...copy, real: d }, ownerId = isCustom(q.packId) ? user.id : null;
      const key = parts.texts.keyOf(ownerId, JSON.stringify(question));
      keys.set(q.id, key);
      texts.set(key, { ownerId, question });
      return key;
    };
    const desk = {
      user, recipe, groupId, grade, only, strict, fresh, stats, wrong, real, author, keys, exclude: new Set(exclude), ignore, allowed: allowedNow(), usual: usualOf(grade), seed: recipe.seed, texts, keyOf, questionOf, isMine, from,
      members: members ?? audienceNow(recipe, groupId, only), notYet: notYetOf(user, groupIds), used: same.used ??= once(() => usedIn(groupIds, ignore)), 
      /** Lo que sale igual para otra clase del mismo envío se hace una vez: con ocho clases, la espera de los demás se nota. */
      memo: (name, make) => { if (!shared) return make(); const made = shared.made ??= new Map(); if (!made.has(name)) made.set(name, make()); return made.get(name); },
      rowsOf: (userId) => stats().get(userId) ?? [], wrongOf: (userId) => wrong().get(userId) ?? [], warnings: [],
    };
    return desk;
  }

  /** ¿Cuánto hace que salió? 0, no ha salido en las 10 últimas veces. */
  const ageOf = (D, q) => { const u = D.used().ids.get(q.id); return !u ? 0 : u.times >= ASSIGNMENTS.bagTimes ? 1 : 1 + u.at; };
  /** ¿En qué puesto va? Primero lo que no ha salido en las 10 últimas veces; si no llega, lo más antiguo (§3.2, 5). */
  function rank(D, list, rng) {
    return rng.shuffle(list).map((q) => [q, ageOf(D, q)]).sort((a, b) => a[1] - b[1]).map(([q]) => q);
  }

  /** Lo que se puede elegir para esa parada, sin las que no han dado, las quitadas ni las que ya están puestas. */
  const candidates = (D, task, packIds) => D.memo(`hay:${D.grade}:${packIds}:${task.concept ?? ''}:${Boolean(task.sounds)}`, () => findCandidates(D, task, packIds));
  function findCandidates(D, task, packIds) {
    const book = task.concept ? parts.recipe.concepts(packIds[0]) : null, soundsOn = ctx.services.control.isSoundsOn();
    const all = packIds.flatMap((id) => questionsOf(D.user, id)).filter((q) => D.allowed.includes(q.d) && fitsGrade(q, D.grade) && (!book || book.of.get(q.id) === task.concept));
    const withSound = Boolean(task.sounds) && soundsOn, since = D.fresh === null ? null : ctx.now() - D.fresh, used = D.used().ids;
    const open = all.filter((q) => (withSound || !q.snd) && !D.notYet.has(q.id) && !D.exclude.has(q.id) && !(since !== null && (used.get(q.id)?.at ?? -Infinity) > since));
    return { all, open };
  }

  /**
   * `count` de esa lista, tantas de un planeta como de otro contando las que ya están (`had`; `last`, además, las de otras dificultades: la que sobre es
   * de quien menos lleve), y con el tope de siempre de tarjetas, mapas y sonidos (los paquetes de docente no lo tienen).
   */
  function mixed(D, packIds, list, count, sounds, had, last = []) {
    const { questions } = ctx.services;
    if (count <= 0) return [];
    const turns = (some) => takeTurns(some, createRng(`${D.seed}:${packIds}:turnos`), { tier: (q) => `${Boolean(sounds && q.snd)} ${ageOf(D, q) > 0}`, had, last });
    if (packIds.every(isCustom)) return mixFormats(turns(list), count, Infinity);
    const rule = questions.mixOf(packIds), ranked = sounds ? [...list.filter((q) => q.snd), ...list.filter((q) => !q.snd)] : list;
    return mixFormats(turns(ranked), count, rule.cap(count), soundCap(count), rule.own ? rule.share(count) : null, rule.own ?? undefined);
  }

  /** Las elegidas a mano y las que ya eligió la vista previa. Si alguna ya no vale: al mandar, se dice; al ver antes, se cambia. */
  function chosenBefore(D, task) {
    const lost = [], pick = (ids, ok) => ids.map((id) => { const q = D.questionOf(id); if (ok(q)) return q; lost.push(id); return null; }).filter(Boolean);
    const packs = new Set(task.packIds), mine = (q) => mayUse(D.user, q);
    const fixed = pick((task.fixed ?? []).filter((id) => !D.exclude.has(id)), mine), have = new Set(fixed.map((q) => q.id));
    const pool = pick((task.pool ?? []).filter((id) => !D.exclude.has(id) && !have.has(id)), (q) => mine(q) && (!packs.size || packs.has(q.packId)) && !D.notYet.has(q.id));
    if (lost.length && D.strict) throw stale(lost);
    return { fixed, pool, lost };
  }

  /** Reparte `n` por igual entre esas dificultades: «5 medias y 5 difíciles»; lo que sobre, a las más fáciles. */
  const evenly = (n, levels) => new Map([...levels].sort().map((d, i) => [d, Math.floor(n / levels.length) + (i < n % levels.length ? 1 : 0)]));

  /** Las mismas para todos. @returns {{ list: object[], available: number }} */
  function sameForAll(D, task, i) {
    const { fixed, pool } = chosenBefore(D, task), rng = createRng(`${D.seed}:${i}:preguntas`), levels = task.difficulty ?? [D.usual];
    const list = [...fixed, ...pool].slice(0, task.count), have = new Set(list.map((q) => q.id));
    if (list.length >= task.count && !task.packIds.length) return { list, available: list.length };
    const { open } = candidates(D, task, task.packIds), free = rank(D, open.filter((q) => !have.has(q.id)), rng);
    const add = (some) => { for (const q of some) if (list.length < task.count && !have.has(q.id)) { have.add(q.id); list.push(q); } };
    const inLevel = (d) => free.filter((q) => q.d === d && !have.has(q.id));
    // Un paquete propio puede no tener de la dificultad del curso: van las más cercanas.
    const loose = !task.difficulty && task.packIds.every(isCustom), usable = free.filter((q) => loose || levels.includes(q.d));
    const missing = evenly(task.count - fixed.length, levels);
    for (const q of list.slice(fixed.length)) if (missing.has(q.d)) missing.set(q.d, missing.get(q.d) - 1);
    for (const [d, n] of missing) add(mixed(D, task.packIds, inLevel(d), Math.min(n, task.count - list.length), task.sounds, list));
    if (list.length < task.count) add([...usable].filter((q) => levels.includes(q.d)));
    if (loose && list.length < task.count) { const [d] = levels; add([...usable].sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d) || a.d - b.d)); }
    const available = list.length + usable.filter((q) => !have.has(q.id)).length;
    if (list.length < task.count) throw noMore(available);
    return { list, available };
  }

  /** Lo que sabe una persona de esos temas y la receta que le toca. */
  function levelOf(D, person, packIds, shift) {
    const rows = D.rowsOf(person.userId), inside = new Set(packIds), own = packIds.length ? rows.filter((row) => inside.has(row.packId)) : rows, others = packIds.length ? rows.filter((row) => !inside.has(row.packId)) : [];
    const known = (list) => list.filter(({ d }) => d >= 1 && d <= 4);
    const once = D.recipe.people?.[person.userId]?.shift ?? 0;
    const { r, theta } = tailor.recipeFor({ grade: D.grade, own: known(own), others: known(others), shift: person.pref + once + shift, allowed: D.allowed });
    return { ...person, r, theta, s: once, right: sum(own.map((row) => row.correct)), total: sum(own.map((row) => row.answers)) };
  }

  /** Los fallos de una persona que se le pueden volver a poner, del más reciente al más antiguo. */
  function mistakesOf(D, userId, { packIds, concept = null, max }) {
    const inside = new Set(packIds), book = concept ? parts.recipe.concepts(packIds[0]) : null, out = [], { maps, questions } = ctx.services;
    for (const { id, packId } of D.wrongOf(userId)) {
      if (out.length >= max) break;
      if ((inside.size && !inside.has(packId)) || !D.isMine(packId) || questions.isOff(id) || D.notYet.has(id) || (book && book.of.get(id) !== concept)) continue;
      const q = D.questionOf(id);
      if (q && !q.snd && D.allowed.includes(q.d) && !maps.isGone(q)) out.push({ key: D.keyOf(q), d: q.d });
    }
    return out;
  }

  /** La bolsa: de lo que ya venía elegido y, hasta llegar, de lo que queda de cada dificultad que alguien necesite. */
  function bagFor(D, task, i, { packIds, common, pool, people }) {
    const { open } = candidates(D, task, packIds), taken = new Set([...common, ...pool].map((q) => q.id)), bagSeed = `${D.seed}:${i}:bolsa`;
    const free = D.memo(`${bagSeed}:${D.grade}:${packIds}:${[...taken]}`, () => rank(D, open.filter((q) => !taken.has(q.id)), createRng(bagSeed))), bag = { 1: [], 2: [], 3: [], 4: [] };
    for (const q of pool) bag[q.d].push(q);
    const most = [0, 0, 0, 0];
    // Sin nadie todavía (un grupo vacío, la próxima tanda de un programado), la bolsa es la de alguien con la receta del curso.
    for (const { r } of people.length ? people : [{ r: tailor.BASE[D.grade] }]) tailor.without(tailor.fold(tailor.counts(r, task.count), D.allowed), common).forEach((n, k) => { most[k] = Math.max(most[k], n); });
    const spare = [];
    most.forEach((n, k) => {
      if (!n) return;
      const d = k + 1, size = Math.max(ASSIGNMENTS.bagPerDifficulty, n);
      bag[d].push(...mixed(D, packIds, free.filter((q) => q.d === d), size - bag[d].length, task.sounds, bag[d], [...common, ...Object.values(bag).flat()]));
      if (bag[d].length < n) spare.push([d, n - bag[d].length]);
    });
    // Si de una dificultad no hay bastantes, sus huecos se llenan con la más cercana del mismo tema.
    const inBag = new Set(DIFFICULTY_IDS.flatMap((d) => bag[d].map((q) => q.id)));
    for (const [d, n] of spare) {
      const more = free.filter((q) => !inBag.has(q.id)).sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d) || a.d - b.d).slice(0, n);
      for (const q of more) { inBag.add(q.id); bag[q.d].push(q); }
    }
    return { bag, available: common.length + inBag.size + free.filter((q) => !inBag.has(q.id)).length };
  }

  /** Reparte una parada a esas personas. `spec` es lo que hay en `content`, con su dificultad. */
  function dealTo(D, i, people, { count, common, bag, packIds, concept, ownMax }) {
    const ids = [...common, ...DIFFICULTY_IDS.flatMap((d) => bag[d] ?? [])], seen = new Map();
    const byId = new Map(ids.map(({ id, key }) => [id, key]));
    for (const { userId, id } of sql.seen.iterate({ groupId: D.groupId, only: D.only, ids: JSON.stringify([...byId.keys()]) })) {
      if (!seen.has(userId)) seen.set(userId, new Set());
      seen.get(userId).add(byId.get(id));
    }
    const list = people.map((person) => ({ ...person, seen: seen.get(person.userId), own: mistakesOf(D, person.userId, { packIds, concept, max: Math.max(ownMax * 4, 20) }) }));
    return tailor.deal({ people: list, bag: Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, (bag[d] ?? []).map(({ key }) => key)])), common: common.map(({ key, d }) => ({ key, d })), count, seed: `${D.seed}:${i}`, ownMax, allowed: D.allowed });
  }
  const keyed = (D, list) => list.map((q) => ({ id: q.id, key: D.keyOf(q), d: q.d }));
  const bagKeys = (bag) => Object.fromEntries(DIFFICULTY_IDS.filter((d) => bag[d]?.length).map((d) => [d, bag[d].map(({ key }) => key)]));
  const hasSound = (list) => list.some((q) => q.snd);
  const stopConfig = (task, packIds, sounds) => ({ label: stopLabel(task, namesOf(task.packIds ?? [])), packs: packIds.map(lookOf).filter(Boolean), withSounds: sounds });
  /**
   * Con qué dificultad se paga la parada, igual para todos (§9.2): la que se pide o la del curso. Las elegidas a mano, la suya de verdad; y las de un paquete propio, como
   * mucho Media: su dificultad la escribe quien las manda.
   */
  function payOf(D, task, fixed = []) {
    const base = task.difficulty?.length ? sum(task.difficulty) / task.difficulty.length : gradeToDifficulty(D.grade), cap = (packId, d) => (isCustom(packId) ? Math.min(2, d) : d);
    const own = fixed.map((q) => cap(q.packId, q.d)), rest = Math.max(0, (task.count ?? 0) - own.length), packs = task.packIds?.length ? task.packIds : [''];
    if (!own.length && !rest) return Math.round(base);
    return Math.max(1, Math.round((sum(own) + (rest * sum(packs.map((id) => cap(id, base)))) / packs.length) / (own.length + rest)));
  }

  const STOPS = {
    questions(D, task, i) {
      const picked = task.fixed.length >= task.count, custom = task.packIds.length > 0 && task.packIds.every(isCustom);
      let few = false;
      if (D.recipe.tailored && !picked && custom) {
        const { open } = candidates(D, task, task.packIds);
        few = DIFFICULTY_IDS.filter((d) => open.filter((q) => q.d === d).length >= ASSIGNMENTS.bagPerDifficulty).length < 2;
        if (few) D.warnings.push({ code: 'few', text: 'Este paquete tiene pocas preguntas para repartir. Irán las mismas para todos.' });
      }
      const pay = payOf(D, task, chosenBefore(D, task).fixed);
      if (!D.recipe.tailored || picked || few) {
        const { list, available } = sameForAll(D, task, i), seconds = picked ? sum(list.map((q) => questionSeconds(q, D.grade))) / list.length : stopSeconds(D.user, task.packIds, task.difficulty ?? [D.usual], D.grade);
        return { total: list.length, pay, config: stopConfig(task, [...new Set(list.map((q) => q.packId))], hasSound(list)), content: { fixed: keyed(D, list).map(({ key }) => key), common: [], bag: {} }, seconds, view: { questions: list, bag: [], available } };
      }
      const { fixed, pool } = chosenBefore(D, task), rng = createRng(`${D.seed}:${i}:comunes`), wanted = Math.min(task.count, Math.max(fixed.length, ASSIGNMENTS.common[task.count] ?? 0));
      const common = [...fixed, ...pool.slice(0, wanted - fixed.length)], rest = pool.slice(wanted - fixed.length);
      if (common.length < wanted) {
        const taken = new Set([...common, ...rest].map((q) => q.id)), free = rank(D, candidates(D, task, task.packIds).open.filter((q) => !taken.has(q.id)), rng);
        common.push(...mixed(D, task.packIds, free.filter((q) => q.d === D.usual), wanted - common.length, task.sounds, common));
        const left = free.filter((q) => !common.includes(q)).sort((a, b) => Math.abs(a.d - D.usual) - Math.abs(b.d - D.usual) || a.d - b.d);
        common.push(...left.slice(0, wanted - common.length));
      }
      const people = D.members.map((person) => levelOf(D, person, task.packIds, task.shift));
      const { bag, available } = bagFor(D, task, i, { packIds: task.packIds, common, pool: rest, people });
      const inBag = DIFFICULTY_IDS.flatMap((d) => bag[d]);
      if (common.length + inBag.length < task.count) throw noMore(available);
      const spec = { count: task.count, common: keyed(D, common), bag: Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, keyed(D, bag[d])])), packIds: task.packIds, concept: task.concept, ownMax: ASSIGNMENTS.own[task.count] ?? 0 };
      return {
        total: task.count, pay, config: stopConfig(task, task.packIds, hasSound([...common, ...inBag])), content: { fixed: [], common: spec.common.map(({ key }) => key), bag: bagKeys(spec.bag) },
        seconds: stopSeconds(D.user, task.packIds, [D.usual], D.grade), picks: dealTo(D, i, people, spec), people, view: { questions: common, bag: inBag, available },
      };
    },

    /** «Sus fallos»: siempre de cada cual, esté o no encendido «A medida». A quien le falten, se le completa con las de su receta. */
    mistakes(D, task, i) {
      const { packs, control } = ctx.services, pool = chosenBefore({ ...D, strict: false }, { ...task, fixed: [] }).pool;
      let packIds = task.packIds;
      if (!packIds.length) {                                     // de todos los temas: se completa con los que más usa la clase
        const popular = sql.popular.all({ groupId: D.groupId, from: D.from }).filter((id) => packs.get(id) && control.isPackOn(id));
        packIds = [...new Set([...popular, ...packs.list().map(({ id }) => id).filter((id) => control.isPackOn(id))])].slice(0, MISTAKE_PACKS);
      }
      const people = D.members.map((person) => levelOf(D, person, task.packIds, 0)), fill = { ...task, sounds: false, concept: null };
      const { bag, available } = bagFor(D, fill, i, { packIds, common: [], pool, people });
      const inBag = DIFFICULTY_IDS.flatMap((d) => bag[d]);
      if (inBag.length < task.count) throw noMore(available);
      const spec = { count: task.count, common: [], bag: Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, keyed(D, bag[d])])), packIds: task.packIds, concept: null, ownMax: task.count }, picks = dealMistakes(D, i, people, spec);
      return {
        total: task.count, pay: payOf(D, task), config: stopConfig(task, task.packIds, false), content: { fixed: [], common: [], bag: bagKeys(spec.bag) },
        seconds: stopSeconds(D.user, packIds, [D.usual], D.grade), picks, view: { questions: [], bag: inBag, available, own: [...picks.values()].filter((one) => one.own > 0).length, people: people.length },
      };
    },

    calc(D, task, i) {
      const start = { level: D.grade, step: firstStep(Number(gameDay(ctx.now()).slice(5, 7))) }, base = moveStep(start, task.shift, task), make = calcMaker(D, task, i);
      let ops = make(base);
      if (!ops) throw noMore(0);
      const kept = (task.pool ?? []).filter((key) => !D.exclude.has(key));
      if (kept.length && kept.join('|') !== ops.map(({ key }) => key).join('|')) {
        const known = calcByKey(task, base.level), mine = kept.map((key) => ops.find((op) => op.key === key) ?? known.get(key)).filter(Boolean).slice(0, task.count);
        const more = mine.length < task.count ? make(base, [...kept, ...D.exclude]) ?? ops : [], has = new Set([...mine.map(({ key }) => key), ...D.exclude]);
        ops = [...mine, ...more.filter(({ key }) => !has.has(key)), ...more.filter(({ key }) => has.has(key))].slice(0, task.count);
      }
      const content = { ops, level: base.level, step: base.step }, picks = D.recipe.tailored ? new Map(D.members.map((person) => [person.userId, calcOf(D, person, task, content, make)])) : null;
      // Más fáciles o más difíciles, frente a las del curso sin ningún ajuste: lo que se lee en «Quién lleva qué».
      const usual = moveStep(start, 0, task), sides = picks && new Map(D.members.map((person) => { const at = calcStep(D, person, task); return [person.userId, Math.sign((at.level - usual.level) * 3 + at.step - usual.step)]; }));
      return { total: task.count, pay: payOf(D, task), config: { label: stopLabel(task) }, content, picks, sides, view: { ops: ops.map(({ key, text, result }) => ({ key, text, result })) } };
    },

    crossword(D, task, i) {
      const clues = task.clues ?? 'auto', pay = payOf(D, task), shown = clues === 'auto' ? clueLevel(D.grade, 'auto') : clues;
      if (task.puzzle) {
        const puzzle = ctx.services.crosswordContent.get(task.puzzle);
        if (!puzzle) throw errors.validation('Ese crucigrama no existe.', { field: 'puzzle' });
        return { total: puzzle.rows.length, pay, config: { label: stopLabel(task), map: puzzle.map, secret: false, words: puzzle.rows.length }, content: { puzzle: task.puzzle, clues }, view: boardOf(puzzle, shown) };
      }
      if (task.words) {
        const { board, warnings } = D.memo(`palabras:${i}`, () => parts.words.build(task)), puzzle = openMessage(null, board, { id: 'h-0' });
        D.warnings.push(...warnings);
        return { total: puzzle.rows.length, pay, config: { label: stopLabel(task), map: task.map, secret: Boolean(task.secret), words: puzzle.rows.length }, content: { boards: { easy: board }, clues }, view: boardOf(puzzle, shown) };
      }
      const boards = D.memo(`secreta:${i}`, () => secretBoards(task)), puzzle = openMessage(null, boards[shown], { id: 'h-0' });
      if (findBadWord(task.secret)) D.warnings.push({ code: 'secret', text: 'Esa palabra puede sonar mal. Míralo antes de mandarla.' });
      return { total: puzzle.rows.length, pay, config: { label: stopLabel(task), map: task.map, secret: true, words: puzzle.rows.length }, content: { boards, clues }, view: boardOf(puzzle, shown) };
    },
  };
  /** Sus fallos, del más reciente al más antiguo: aquí no van por receta, van todos los que quepan; lo que falte, sí. */
  function dealMistakes(D, i, people, spec) {
    const out = new Map();
    for (const person of people) {
      const own = mistakesOf(D, person.userId, { packIds: spec.packIds, max: spec.count }), left = spec.count - own.length;
      if (!left) { out.set(person.userId, { keys: createRng(`${D.seed}:${i}:${person.userId}`).shuffle(own.map(({ key }) => key)), r: person.r, own: own.length, s: person.s }); continue; }
      const mine = new Set(own.map(({ key }) => key)), bag = Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, (spec.bag[d] ?? []).filter(({ key }) => !mine.has(key)).map(({ key }) => key)]));
      const [[, got]] = tailor.deal({ people: [person], bag, common: own, count: spec.count, seed: `${D.seed}:${i}`, allowed: D.allowed });
      out.set(person.userId, { ...got, own: own.length });
    }
    return out;
  }

  // ───────── cálculo ─────────

  /** Hace listas de cuentas de un curso y peldaño: con la misma receta, para el mismo peldaño, siempre la misma. */
  function calcMaker(D, task, i) {
    const avoid = [...D.used().calc], made = new Map();
    return (at, more = []) => {
      const name = `${at.level}:${at.step}:${more.length}`;
      if (!made.has(name)) made.set(name, parts.calc.pick({ ops: task.ops, tables: task.tables, carry: task.carry, grade: at.level, step: at.step, count: task.count, avoid: [...avoid, ...more], seed: createRng(`${D.seed}:${i}:cuentas:${name}`).int(1, 2 ** 31 - 1) }));
      return made.get(name);
    };
  }
  const calcStep = (D, person, task) => moveStep(parts.calc.trackOf(person.userId, D.grade), person.pref + (D.recipe.people?.[person.userId]?.shift ?? 0) + (task.shift ?? 0), task);
  /** Las cuentas de una persona: las del peldaño por el que va en Clásicos, con sus ajustes. `ops: null` = las de todos. */
  function calcOf(D, person, task, { level, step }, make) {
    const s = D.recipe.people?.[person.userId]?.shift ?? 0, at = calcStep(D, person, task);
    return { ops: at.level === level && at.step === step ? null : make(at), s };
  }

  /** Mueve el peldaño: del 1 se baja al curso anterior, peldaño 3, sin pasar de lo que permite Clásicos ni del primer curso de esa operación; hacia arriba, hasta el 3 (§4.3). */
  function moveStep({ level, step }, shift, { ops, carry }) {
    const least = Math.max(floorOf(level, ops), ...ops.map((op) => KINDS[op].from), carry ? 2 : 1);
    let at = { level: Math.max(level, least), step: step + shift };
    while (at.step < 1 && at.level > least) at = { level: at.level - 1, step: at.step + 3 };
    return { level: at.level, step: Math.max(1, Math.min(3, at.step)) };
  }
  /** Todas las cuentas de ese curso y los de al lado, por su clave: para volver a montar las que ya eligió la vista previa. */
  function calcByKey(task, level) {
    const out = new Map(), kinds = task.ops.length ? task.ops : Object.keys(KINDS);
    for (const l of [level, level - 1, level + 1]) for (const kind of kinds) for (let n = 0; n <= 9 && l >= 1 && l <= 6; n += 1) {
      if (KINDS[kind].from > l) continue;
      for (const op of bank({ n, level: l, kind, tables: kind === 'tablas' && task.tables.length ? task.tables : null }).flat()) if (!out.has(op.key)) out.set(op.key, op);
    }
    return out;
  }

  // ───────── crucigrama ─────────

  let shelf = null;
  function shelfOf(map) {
    if (!shelf) {
      const dir = join(ctx.config.CONTENT_DIR, 'crosswords'), { banks } = readBanks(dir, [...new Set([...FIRST_MAPS, ...ctx.services.crosswordContent.maps])]), extra = join(dir, `${EXTRA_BANK}.json`);
      if (existsSync(extra)) banks[EXTRA_BANK] = JSON.parse(readFileSync(extra, 'utf8'));
      shelf = messageShelf(banks);
    }
    return shelf(map);
  }
  /** Los dos tableros de una palabra secreta, el de pistas fáciles y el de reto, con sus textos dentro. */
  function secretBoards({ secret, map, seed }) {
    const prepared = shelfOf(map), out = {};
    for (const clues of ['easy', 'hard']) {
      let got;
      for (let n = 0; n < SECRET_TRIES && !got?.ok; n += 1) { got = buildMessage(prepared, { message: secret, clues, map, seed: `${seed}:${n}` }); if (!got.ok && got.reason !== 'build') break; }
      if (!got.ok) {
        const text = got.reason === 'empty' || onlyLetters(secret).length < 2 ? 'Escribe una palabra de 2 a 24 letras.' : got.reason === 'words' ? 'Como mucho, 6 palabras.' : got.reason === 'letters' ? 'Como mucho, 24 letras.'
          : got.letter ? `Con esa palabra no sale un crucigrama: hay demasiadas ${got.letter}.` : 'Con esa palabra no sale un crucigrama. Prueba con otra.';
        throw reasonError('secret_not_possible', text, { letter: got.letter ?? null });
      }
      out[clues] = withTexts(prepared, got.board);
    }
    return out;
  }
  /** Lo que se ve antes de mandar. `letters`: las de la secreta; 0 si no lleva. */
  const boardOf = (puzzle, clues) => ({ rows: puzzle.rows.map(({ key, at, w, e, h }) => ({ cells: key.length, at, word: w, clue: clues === 'easy' ? e : h })), letters: puzzle.secret?.key.length ?? 0, map: puzzle.map });

  // ───────── todo junto ─────────

  function run(user, recipe, { groupId = recipe.groupIds[0], rnd = null, ...how } = {}) {
    if (!groupId) throw errors.validation('Elige a qué clase se los mandas.', { field: 'groupIds' });
    const D = desk(user, rnd === null ? recipe : { ...recipe, seed: rnd }, groupId, how);
    const stops = recipe.tasks.map((task, i) => STOPS[task.kind](D, task, i));
    const minutes = minutesOf(stops.map(({ total, seconds }, i) => ({ kind: recipe.tasks[i].kind, total, seconds })), D.grade);
    const people = D.members.map(({ userId }) => {
      const picks = Object.fromEntries(stops.flatMap(({ picks: all }, i) => { const mine = all?.get(userId); return mine ? [[i, mine]] : []; }));
      return { userId, picks: Object.keys(picks).length ? picks : null };
    });
    // Solo se guardan los textos que alguien lleva: las de la bolsa, las comunes y los fallos repartidos.
    const kept = new Set(stops.flatMap(({ content, picks }) => [...(content.fixed ?? []), ...(content.common ?? []), ...Object.values(content.bag ?? {}).flat(), ...[...(picks?.values() ?? [])].flatMap(({ keys = [] }) => keys)]));
    return {
      D, stops, minutes, people, warnings: warningsOf(D, stops, minutes), title: recipe.title || titleFor(recipe),
      tasks: stops.map(({ total, pay, config, content }, i) => ({ kind: recipe.tasks[i].kind, total, pay, config, content })), texts: [...D.texts].filter(([key]) => kept.has(key)).map(([, text]) => text),
    };
  }

  function warningsOf(D, stops, minutes) {
    const out = [...D.warnings], used = D.used().ids, shown = new Set(stops.flatMap(({ view }) => [...(view.questions ?? []), ...(view.bag ?? [])].map((q) => q.id)));
    const { recipe } = D, day = recipe.due?.day, holidays = parts.plans.holidaysOf(D.user.id, day);
    for (const { userId, alias, username, r, theta } of stops.flatMap(({ people = [] }) => people)) {
      if (r === 0 && tailor.recipeP(theta, 0, D.allowed) < 0.5 && out.filter(({ code }) => code === 'no_easier').length < 3) out.push({ code: 'no_easier', userId, text: `Para ${alias ?? username} no hay preguntas más fáciles de este tema. Quizá le venga mejor una parada de Cálculo.` });
    }
    if (minutes > ASSIGNMENTS.longMinutes[D.grade]) out.push({ code: 'long', text: `Unos ${minutes} minutos. Para ${D.grade}.º es bastante.` });
    if (day && !parts.calendar.isSchool(day, holidays)) out.push({ code: 'no_school', text: `El ${dayText(day)} no hay clase.` });
    const same = recipe.tasks.length && sql.sentBefore.all(D.groupId, D.ignore).find((row) => parts.recipe.signatureOf(parseJson(row.recipe, {})) === parts.recipe.signatureOf(recipe));
    const again = [...shown].filter((id) => used.has(id)).length;
    // Lo mismo cada semana es lo corriente: solo se avisa si puede ser un despiste (hace nada, o para el mismo día) o si se repiten preguntas
    const slip = same && (again || same.day === day || dayDiff(gameDay(same.at), gameDay(ctx.now())) <= SLIP_DAYS);
    if (slip) out.push({ code: 'sent_before', text: `Ya mandaste esto el ${dateText(gameDay(same.at))}.${again ? '' : ' Las preguntas serán otras.'}` });
    if (again) out.push({ code: 'repeated', text: again === 1 ? '1 ya salió en deberes de esta clase.' : `${again} ya salieron en deberes de esta clase.` });
    return out;
  }

  /** La receta con lo que ha elegido el servidor: es la que se manda después, y sale lo mismo. */
  const withPools = (recipe, stops) => ({
    ...recipe, tasks: recipe.tasks.map((task, i) => {
      if (task.kind === 'crossword') return task;
      const { view } = stops[i], fixed = new Set(task.fixed ?? []);
      return { ...task, ...(task.fixed && { fixed: task.fixed.filter((id) => view.questions.some((q) => q.id === id)) }), pool: view.ops ? view.ops.map(({ key }) => key) : [...view.questions, ...view.bag].map((q) => q.id).filter((id) => !fixed.has(id)) };
    }),
  });

  /** Lo que ve el docente de unos deberes ya elegidos (Preview, §7.1). */
  function viewOf({ D, stops, minutes, warnings }, recipe) {
    const { teacherQuestion } = ctx.services.homework.tools, names = new Map();
    const nameOf = (packId) => { if (!names.has(packId)) names.set(packId, subjectOf(packId)); return names; };
    const show = (q) => teacherQuestion(q, nameOf(q.packId));
    const tasks = stops.map(({ view }, i) => {
      const { kind } = recipe.tasks[i];
      return kind === 'calc' || kind === 'crossword' ? { kind, ...view } : { kind, questions: view.questions.map(show), bag: view.bag.map(show), available: view.available, ...(kind === 'mistakes' && { own: view.own, people: view.people }) };
    });
    return { recipe, minutes, warnings, tasks, people: recipe.tailored ? whoGetsWhat(D, stops) : null };
  }

  /** «Quién lleva qué», por orden alfabético: nunca por nivel (§14.3). */
  function whoGetsWhat(D, stops) {
    const base = tailor.BASE[D.grade];
    const levels = new Map([...D.texts].map(([key, { question }]) => [key, question.real])), ids = new Map([...D.texts].map(([key, { question }]) => [key, question.id]));
    return [...D.members].sort(byName).map((person) => {
      const counts = [0, 0, 0, 0], questionIds = [], once = D.recipe.people?.[person.userId]?.shift ?? 0;
      let side = 0, right = 0, total = 0, noEasier = false;
      for (const { people = [], picks, view, sides } of stops) {
        side += sides?.get(person.userId) ?? 0;
        const level = people.find(({ userId }) => userId === person.userId), mine = picks?.get(person.userId);
        if (mine?.keys && level) for (const key of mine.keys) counts[levels.get(key) - 1] += 1;
        questionIds.push(...(mine?.keys ? mine.keys.map((key) => ids.get(key)) : (view.questions ?? []).map((q) => q.id)));
        if (!level) continue;
        side += Math.sign(level.r - base);
        right += level.right;
        total += level.total;
        noEasier ||= level.r === 0 && tailor.recipeP(level.theta, 0, D.allowed) < 0.5;
      }
      return { userId: person.userId, alias: person.alias ?? person.username, avatar: person.avatar, side: side < 0 ? 'easier' : side > 0 ? 'harder' : 'same', counts, right, total, shift: person.pref + once, noEasier, questionIds };
    });
  }

  /**
   * Ver antes de mandar. Lo que ya no vale se cambia por otra. La segunda vuelta es a propósito: enseña justo lo que sale de la receta que se devuelve.
   * @param {{ exclude?: string[] }} [o] preguntas (o cuentas) que no quiere @returns {object} Preview (§7.1)
   */
  function preview(user, recipe, { exclude = [], groupId } = {}) {
    const clean = parts.recipe.check(user, recipe.due ? recipe : { ...recipe, due: { day: gameDay(ctx.now()) } }, { schedule: recipe.due?.weekday !== undefined });
    return previewOf(user, recipe.due ? clean : { ...clean, due: null }, { exclude, groupId });
  }
  /** Lo mismo con una receta ya comprobada (los programados). */
  function previewOf(user, clean, how = {}) {
    const first = run(user, clean, { ...how, strict: false }), full = withPools(clean, first.stops);
    // Al quitar elegidas a mano quedan menos fijas: se completa con otras del mismo tema.
    const second = run(user, full, { groupId: how.groupId, fresh: how.fresh, strict: false, like: first.D });
    return { ...viewOf(second, full), warnings: [...second.warnings] };
  }

  /**
   * Lo que le toca a UNA persona de unos deberes ya mandados: quien entra en la clase o en un grupo. Usa la bolsa que ya hay.
   * @param {{ id: number }} teacher @param {{ id: number, groupId: number, recipe: object, tasks: Array<{ id: number, kind: string, total: number, content: object }> }} sent
   * @returns {{ picks: object|null, texts: object[] }} picks por número de parada, y los textos nuevos (sus fallos) que hay que guardar
   */
  function picksFor(teacher, { id: ignore, groupId, recipe, tasks }, userId) {
    const [member] = sql.members.all({ groupId, only: userId });
    if (!member) return { picks: null, texts: [] };
    const D = desk(teacher, recipe, groupId, { only: userId, ignore, strict: false, members: [member] }), picks = {};
    tasks.forEach(({ id, kind, total, content }, i) => {
      const task = recipe.tasks[i] ?? {};
      if (kind === 'calc' && recipe.tailored) picks[id] = calcOf(D, member, task, content, calcMaker(D, task, i));
      if ((kind !== 'questions' && kind !== 'mistakes') || content.fixed?.length) return;
      const texts = parts.texts.read([...content.common, ...Object.values(content.bag).flat()]);
      const asItem = (key) => { const q = texts.get(key); return q ? { id: q.id, key, d: q.real } : null; }, packIds = task.packIds ?? [];
      const spec = { count: total, common: content.common.map(asItem).filter(Boolean), bag: Object.fromEntries(Object.entries(content.bag).map(([d, keys]) => [d, keys.map(asItem).filter(Boolean)])), packIds, concept: task.concept ?? null };
      const person = levelOf(D, member, packIds, task.shift ?? 0);
      picks[id] = (kind === 'mistakes' ? dealMistakes(D, i, [person], spec) : dealTo(D, i, [person], { ...spec, ownMax: ASSIGNMENTS.own[total] ?? 0 })).get(userId);
    });
    const kept = new Set(Object.values(picks).flatMap(({ keys = [] }) => keys));
    return { picks: Object.keys(picks).length ? picks : null, texts: [...D.texts].filter(([key]) => kept.has(key)).map(([, text]) => text) };
  }

  /** build(user, recipe, { groupId, rnd }): la receta, ya comprobada con recipe.check(). `fresh`: en los programados, cuánto tiempo no puede repetirse una. */
  function build(user, recipe, options = {}) {
    const { tasks, texts, people, minutes, warnings, title } = run(user, recipe, options);
    return { tasks, texts, people, minutes, warnings, title };
  }

  return { build, preview, previewOf, picksFor, subjectOf, gradeOf, allowedNow, usualOf, audienceNow, usedIn, questionsOf, mayUse, secondsOf, lookOf, taskNames, titleFor, notYetOf };
}
