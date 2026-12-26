// Resultados, sin un solo nombre, y la ficha con su informe (docs/DEBERES.md §13.4, §13.6 y §7.2). Parte 3.
// `get` es lo que se pinta al entrar y el ordenador del aula suele estar puesto en la pizarra: ahí NUNCA va un alias, una cara ni un userId.
import { ASSIGNMENTS, conceptCounts, titleOf } from '../../../shared/assignments.js';
import { homeIdeas } from '../../../shared/home-ideas.js';
import { distributionOf } from '../../lib/answerStats.js';
import { addDays, dayDiff, isDay } from '../../lib/dates.js';
import { errors } from '../../lib/errors.js';
import { openMessage } from '../../lib/messagePuzzle.js';
import { createFacts, levelOfGrade } from './facts.js';
import { changeOf, nowOf, saysOf, shownSays, strugglesWith, tally, trendOf, usable, whyOf } from './insight.js';

const DAY_MS = 86_400_000, PERIOD_DAYS = 90, LINES = 6, SHOWN_ASSIGNMENTS = 40, RECIPE_COUNT = 10;
const LEVEL_NAMES = ['fácil', 'media', 'difícil', 'experto'];
const asList = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`);
const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createReport(ctx, parts) {
  const facts = createFacts(ctx, parts), { db } = ctx;
  const sql = {
    group: db.prepare('SELECT id, name, grade FROM class_groups WHERE id = ?'),
    titles: db.prepare('SELECT a.title, a.closed_at AS closedAt, a.due_day AS dueDay FROM assignments a WHERE a.group_id = ?'),
    counts: db.prepare(`SELECT p.user_id AS userId, COUNT(*) AS total, SUM(p.finished_at IS NOT NULL) AS done FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id
      JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id
      WHERE a.group_id = @groupId AND a.visible_at <= @now AND p.excused_at IS NULL GROUP BY p.user_id`),
    member: db.prepare('SELECT m.user_id AS userId, m.alias, m.joined_day AS joinedDay, u.username, u.equipped_avatar AS avatar FROM class_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND m.user_id = ?'),
    shift: db.prepare('SELECT shift FROM class_member_prefs WHERE group_id = ? AND user_id = ?').pluck(),
    ofPerson: db.prepare(`SELECT a.id, COALESCE(p.due_day, a.due_day) AS dueDay, p.finished_at AS finishedAt, p.excused_at AS excusedAt FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id
      WHERE a.group_id = @groupId AND p.user_id = @userId AND a.visible_at <= @now ORDER BY dueDay DESC, a.id DESC`),
  };

  // ───────── la frase ─────────

  /** De qué van estos deberes: solo se habla de lo que llevan. */
  function aboutOf(loaded) {
    const ids = new Set();
    for (const task of loaded.tasks) for (const person of loaded.active) for (const entry of loaded.entriesOf(task, person)) for (const key of entry.keys) ids.add(key.id);
    return [...ids];
  }

  /** El porqué y el ejemplo de una clase de cuentas, con lo que han escrito a quienes les cuesta. */
  function noteOf(id, loaded, month) {
    const weak = [...month].filter(([, entries]) => strugglesWith(entries).some((line) => line.id === id));
    const wrong = weak.flatMap(([, entries]) => usable(entries).filter((entry) => !entry.correct && entry.op && entry.keys[0].id === id));
    const why = whyOf(wrong.map((entry) => parts.calc.mistakeOf(entry.op, entry.answer)));
    // El ejemplo, de estos deberes y no de otros: el docente los tiene en la cabeza
    const here = loaded.tasks.filter((task) => task.kind === 'calc').flatMap((task) => loaded.active.flatMap((person) => usable(loaded.entriesOf(task, person)))).filter((entry) => !entry.correct && entry.keys[0].id === id);
    const pairs = new Map();
    for (const { op, answer } of here) {
      const put = String(answer ?? '').trim();
      if (!/^\d{1,5}$/.test(put) || (why && parts.calc.mistakeOf(op, put)?.id !== why.id)) continue;
      const key = `${op.text}|${put}`;
      pairs.set(key, { text: op.text, put, is: String(op.result), n: (pairs.get(key)?.n ?? 0) + 1 });
    }
    const top = [...pairs.values()].sort((a, b) => b.n - a.n)[0];
    return { why: why?.text ?? null, sample: top ? { text: top.text, put: top.put, is: top.is } : null };
  }

  /** Lo equivocado que más se repite en una pregunta, dicho con sus palabras. */
  function commonWrong(q, distribution) {
    if (q.t === 'write') return distribution[0] ? { text: distribution[0].text, n: distribution[0].count } : null;
    if (q.t !== 'multiple') return null;
    const [i, n] = distribution.map((votes, at) => [at, votes]).filter(([at]) => at !== q.a).sort((a, b) => b[1] - a[1])[0];
    return n ? { text: q.o[i], n } : null;
  }

  /** Preguntas de una parada con lo que ha contestado la clase a la primera. `clean`: sin rápidas, sin paradas a ciegas y sin lo no dado. */
  function missesOf(loaded, task, { notYet = new Set(), clean = false } = {}) {
    const all = new Map();
    for (const person of loaded.active) {
      for (const entry of loaded.entriesOf(task, person)) {
        if (!entry.question || (clean && (entry.fast || entry.blind || notYet.has(entry.id)))) continue;
        const line = all.get(entry.id) ?? { q: entry.question, given: [], who: [], correct: 0 };
        line.given.push(entry.answer);
        if (entry.correct) line.correct += 1; else line.who.push(person.userId);
        all.set(entry.id, line);
      }
    }
    return [...all.values()].map((line) => ({ ...line, answers: line.given.length, wrong: line.given.length - line.correct, votes: distributionOf(line.q, line.given) }));
  }

  /** Las cuentas de una parada, juntas por lo que se lee: dos personas pueden tener la misma en sitios distintos. */
  function sumsOf(loaded, task, { clean = false } = {}) {
    const all = new Map();
    for (const person of loaded.active) {
      for (const entry of loaded.entriesOf(task, person)) {
        if (!entry.op || (clean && (entry.fast || entry.blind))) continue;
        const line = all.get(entry.op.text) ?? { id: entry.id, op: entry.op, answers: 0, correct: 0, wrong: new Map() }, put = String(entry.answer ?? '').trim().slice(0, 12);
        line.answers += 1;
        if (entry.correct) line.correct += 1; else line.wrong.set(put, (line.wrong.get(put) ?? 0) + 1);
        all.set(entry.op.text, line);
      }
    }
    return [...all.values()];
  }

  /** Las palabras con sus pistas: las del mapa o las que llevan guardadas dentro los de palabra secreta. */
  const puzzleRows = ({ content }) => (content.puzzle ? ctx.services.crosswordContent.get(content.puzzle) : openMessage(null, content.boards?.easy ?? content.boards?.hard, { id: 'r-0' }))?.rows ?? [];
  /** Las palabras de un crucigrama: a cuántas personas les salió y a cuáles hubo que enseñársela. */
  function wordsOf(loaded, task) {
    const clues = new Map(puzzleRows(task).map((row) => [row.w, (task.content.clues === 'hard' ? row.h : row.e) ?? row.h ?? ''])), all = new Map();
    for (const person of loaded.active) {
      const work = loaded.first(task, person.userId), result = work?.finishedAt ? JSON.parse(work.result ?? 'null') : null;
      for (const row of result?.rows ?? []) {
        const line = all.get(row.word) ?? { word: row.word, clue: clues.get(row.word) ?? '', people: 0, resisted: 0, who: [] };
        line.people += 1;
        if (row.told) line.who.push(person.userId);
        if (row.told || row.tries >= 3) line.resisted += 1;
        all.set(row.word, line);
      }
    }
    return [...all.values()].sort((a, b) => b.resisted - a.resisted || b.who.length - a.who.length || a.word.localeCompare(b.word, 'es'));
  }

  /** Los datos de insight.js para unos deberes. @param {object} user su docente @param {object} loaded facts.load() */
  function saysFacts(user, loaded) {
    const notYet = facts.notYetOf(user, loaded.group.id), about = aboutOf(loaded), month = facts.lastMonth(loaded.group, { user }), members = new Map(loaded.active.map((person) => [person.userId, person]));
    const persons = [...new Set([...members.keys(), ...month.keys()])].map((userId) => {
      const mine = members.get(userId), entries = mine?.finishedAt != null ? usable(loaded.tasks.flatMap((task) => loaded.entriesOf(task, mine))).filter((entry) => !notYet.has(entry.id)) : [];
      return { userId, entries: month.get(userId) ?? [], score: entries.length ? { right: entries.filter((entry) => entry.correct).length, total: entries.length } : null };
    });
    const asked = loaded.tasks.filter((task) => task.kind === 'questions' || task.kind === 'mistakes');
    return {
      people: loaded.active.length, started: loaded.active.filter((person) => person.finishedAt !== null || loaded.tasks.some((task) => loaded.first(task, person.userId))).length,
      done: loaded.active.filter((person) => person.finishedAt !== null).length, past: facts.today() > loaded.a.dueDay, tailored: loaded.a.tailored, about, persons,
      questions: asked.flatMap((task) => missesOf(loaded, task, { notYet, clean: true })).map((line) => ({ id: line.q.id, text: line.q.q, answers: line.answers, wrong: line.wrong, who: line.who, put: commonWrong(line.q, line.votes) })),
      words: loaded.tasks.filter((task) => task.kind === 'crossword').flatMap((task) => wordsOf(loaded, task)),
      notes: Object.fromEntries(about.filter((id) => id.startsWith('calc:')).map((id) => [id, noteOf(id, loaded, month)])),
    };
  }

  // ───────── resultados ─────────

  function stopReport(loaded, task) {
    const works = loaded.active.map((person) => loaded.first(task, person.userId)).filter((work) => work?.finishedAt), base = { id: task.id, kind: task.kind, finished: works.length };
    if (task.kind === 'crossword') {
      const results = works.map((work) => JSON.parse(work.result ?? 'null')).filter(Boolean), stars = [0, 0, 0, 0];
      for (const result of results) stars[result.stars] += 1;
      const helps = results.reduce((n, { rows }) => n + rows.reduce((m, row) => m + (row.letters ?? 0) + Number(Boolean(row.told)), 0), 0);
      return { ...base, words: wordsOf(loaded, task).map(({ word, clue, resisted, people }) => ({ word, clue, resisted, people })), stars, helps: { mean: results.length ? Math.round((helps * 10) / results.length) / 10 : 0 } };
    }
    if (task.kind === 'calc') {
      const lines = sumsOf(loaded, task).map(({ id, op, answers, correct, wrong }) => ({ id, text: op.text, result: op.result, answers, correct, wrong: [...wrong].map(([answer, n]) => ({ answer, n })).sort((a, b) => b.n - a.n).slice(0, 4) }));
      return { ...base, questions: lines.sort((a, b) => (b.answers - b.correct) - (a.answers - a.correct) || a.correct / a.answers - b.correct / b.answers) };
    }
    const lines = missesOf(loaded, task).sort((a, b) => b.wrong - a.wrong || a.correct / a.answers - b.correct / b.answers);
    return { ...base, questions: lines.map(({ q, answers, correct, given }) => ({ ...facts.teacherQuestion(q), answers, correct, distribution: distributionOf(q, given, ctx.services.maps) })) };
  }

  /** Lo que se pinta al entrar: ni un nombre. @returns {{ assignment, group, says, more, stops }} */
  function get(user, id) {
    const loaded = facts.load(id), assignment = parts.manage.item(user.id, id), { id: groupId, name, color } = loaded.group;
    const labels = new Map(assignment.stops.map((stop) => [stop.id, stop.label]));
    return { assignment, group: { id: groupId, name, color }, ...saysOf(saysFacts(user, loaded)), stops: loaded.tasks.map((task) => ({ ...stopReport(loaded, task), label: labels.get(task.id) ?? task.config.label })) };
  }

  /** A quién se refiere cada frase que se enseña: solo al tocar «Ver quiénes» o «Ver la lista». @returns {Record<string, number[]>} */
  const whoOf = (user, loaded) => Object.fromEntries(shownSays(saysFacts(user, loaded)).filter((one) => one.userIds.length).map((one) => [one.say.id, one.userIds]));

  // ───────── refuerzo y reto ─────────

  const CALC_RECIPES = { 'suma-llevando': { ops: ['suma'], carry: true }, suma: { ops: ['suma'] }, 'resta-llevando': { ops: ['resta'], carry: true }, resta: { ops: ['resta'] }, dobles: { ops: ['dobles'] }, retos: { ops: ['retos'] }, multiplicar: { ops: ['tablas'] }, dividir: { ops: ['division'] } };
  function calcTask(concept) {
    const [, kind, table] = /^(tabla|division)-(\d+)$/.exec(concept) ?? [];
    return { kind: 'calc', ops: [], tables: [], carry: false, count: RECIPE_COUNT, shift: 0, pool: null, ...(kind ? { ops: [kind === 'tabla' ? 'tablas' : 'division'], tables: [Number(table)] } : CALC_RECIPES[concept]) };
  }
  const packTask = (packId, concept = null, count = RECIPE_COUNT) => ({ kind: 'questions', packIds: [packId], concept, difficulty: null, count, shift: 0, sounds: false, fixed: [], pool: null });

  /** La parada que repasa un contenido, una clase de cuentas o un tema; null si es otra cosa. */
  function repairTask(id, grade, concepts) {
    const [kind, ...rest] = (id ?? '').split(':');
    if (kind === 'calc') return calcTask(rest[0]);
    if (kind === 'concept') {
      const concept = concepts(rest[0])?.find((one) => one.id === rest[1]), counts = conceptCounts(concept?.available[levelOfGrade(grade)] ?? 0);
      return counts.length ? packTask(rest[0], rest[1], counts.at(-1)) : packTask(rest[0]);
    }
    return kind === 'pack' ? packTask(rest.join(':')) : null;
  }
  /** De qué va lo que se manda detrás de una frase. Sin frase (o «Va bien»), la primera parada que se pueda repetir. */
  function taskFor(loaded, sayId, concepts) {
    const repair = repairTask(sayId, loaded.grade, concepts), [kind, ...rest] = (sayId ?? '').split(':');
    if (repair) return repair;
    const asked = kind === 'question' ? loaded.questions.get(rest.join(':')) : null;
    if (asked) return packTask(asked.packId);
    const task = loaded.tasks.find((one) => one.kind === 'questions') ?? loaded.tasks.find((one) => one.kind === 'calc') ?? loaded.tasks.find((one) => one.kind === 'mistakes');
    if (task?.kind === 'calc') return calcTask(parts.calc.conceptOf(task.content.ops?.[0] ?? { kind: 'retos' }).id);
    const packId = [...loaded.questions.values()][0]?.packId;
    return packId ? packTask(packId) : null;
  }

  const namesOf = (task) => Object.fromEntries((task.packIds ?? []).map((packId) => [packId, facts.packLabel(packId)]));
  /** «Restas», o «Más restas» si ya hubo unos «Restas». Nunca dice para qué son. */
  function titleFor(groupId, task, names) {
    const title = titleOf([task], names), before = sql.titles.all(groupId), today = facts.today();
    const again = task.kind === 'questions' ? `Más ${title}` : /^Tabla/.test(title) ? `Más de la ${lower(title)}` : `Más ${lower(title)}`;
    const same = before.filter((one) => one.title === title || one.title === again);
    return { title: same.length ? again : title, already: same.some((one) => one.closedAt === null && one.dueDay >= today) };
  }

  /**
   * La receta de un refuerzo o un reto, con todo puesto. No manda nada.
   * @param {{ say: string|null, kind: 'reinforce'|'challenge', to: 'class'|'those' }} o class = a toda la clase, a medida, y a esas personas más fácil o más difícil
   * @returns {{ recipe: object, people: number, already: boolean }} people: a cuántas personas se refiere · already: ya tienen abiertos unos iguales
   */
  function next(user, id, { say, kind, to }) {
    const loaded = facts.load(id), data = saysFacts(user, loaded), shown = shownSays(data), found = shown.find((one) => one.say.id === say), groupId = loaded.group.id;
    if (say && !found) throw errors.notFound('Eso ya ha cambiado. Vuelve a abrir los resultados.');
    const share = ({ score }) => score.right / score.total;
    const those = kind === 'challenge' ? data.persons.filter((person) => person.score && share(person) >= 0.9 - 1e-9).map((person) => person.userId) : found?.userIds ?? shown[0].userIds;
    const start = parts.start.start(user, { groupId }), task = taskFor(loaded, say, (packId) => start.packs.find((pack) => pack.id === packId)?.concepts);
    if (!task || !those.length) throw errors.validation('De estos deberes no se puede sacar otro repaso.', { reason: 'nothing_to_send' });
    const { title, already } = titleFor(groupId, task, namesOf(task)), shift = kind === 'challenge' ? 2 : -1;
    const recipe = {
      ...start.recipe, title, note: '', groupIds: [groupId], tailored: true, turns: false,
      audience: to === 'those' ? { kind: 'some', userIds: those, subgroupIds: [] } : { kind: 'class' },
      tasks: [to === 'those' ? { ...task, shift } : task], people: to === 'those' ? {} : Object.fromEntries(those.map((userId) => [userId, { shift }])),
    };
    return { recipe, people: those.length, already };
  }

  /** «Mandarle un repaso», en su ficha: lo primero que le cuesta, solo para esa persona. null si no hay nada, o si ahora no se puede. */
  function repairOf(user, group, userId, hard) {
    if (!hard) return null;
    const start = parts.start.start(user, { groupId: group.id }), task = repairTask(hard.id, facts.gradeOf(group), (packId) => start.packs.find((pack) => pack.id === packId)?.concepts);
    if (!task) return null;
    return { ...start.recipe, title: titleFor(group.id, task, namesOf(task)).title, note: '', groupIds: [group.id], audience: { kind: 'some', userIds: [userId], subgroupIds: [] }, tailored: true, turns: false, tasks: [{ ...task, shift: -1 }], people: {} };
  }

  // ───────── la ficha y el informe ─────────

  /** «Fácil y media»: la receta de la última vez que fue a medida en cada tema. */
  function easyOf(groupId, userId, list) {
    const byPack = new Map();
    for (const { id } of list) {
      const loaded = facts.load(id, userId), person = loaded.people[0];
      if (!loaded.a.tailored || !person) continue;
      for (const task of loaded.tasks) {
        const counts = new Map();
        for (const key of loaded.picksOf(person, task)?.keys ?? []) {
          const q = [...loaded.questions.values()].find((one) => one.key === key);
          if (q) counts.set(q.packId, (counts.get(q.packId) ?? [0, 0, 0, 0]).map((n, i) => n + Number(i === q.d - 1)));
        }
        for (const [packId, levels] of counts) {
          const total = levels.reduce((a, b) => a + b, 0), names = LEVEL_NAMES.filter((_, i) => levels[i] >= Math.max(1, total * 0.2));
          if (!byPack.has(packId)) byPack.set(packId, { name: facts.packLabel(packId), text: upper(asList(names)) });
        }
      }
    }
    return { shift: sql.shift.get(groupId, userId) ?? 0, byPack: [...byPack.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')) };
  }

  /** @param {{ from: string|null, to: string|null }} period días incluidos; de entrada, los últimos tres meses @returns {object} Report (§7.2) y, además, `repair`: la receta de «Mandarle un repaso» o null */
  function person(user, groupId, userId, { from, to }) {
    const member = sql.member.get(groupId, userId), today = facts.today();
    if (!member) throw errors.notFound('Ese alumno no está en esta clase.');
    for (const day of [from, to]) if (day !== null && !isDay(day)) throw errors.validation('Esa fecha no vale.', { field: 'from' });
    const last = to && to < today ? to : today, wanted = from ?? addDays(last, 1 - PERIOD_DAYS), first = wanted < member.joinedDay ? member.joinedDay : wanted;
    if (first > last) throw errors.validation('En esas fechas aún no estaba en la clase.', { field: 'from' });
    const group = sql.group.get(groupId), own = levelOfGrade(facts.gradeOf(group));
    const all = facts.answered(group, { user, userId, since: ctx.now() - (dayDiff(first, today) + 2) * DAY_MS }).get(userId) ?? [];
    const entries = all.filter((entry) => entry.day >= first && entry.day <= last), questions = entries.filter((entry) => entry.question), monthAgo = addDays(last, 1 - ASSIGNMENTS.weakDays);
    // «Le cuesta» sale solo del último mes; lo demás, del periodo entero
    const now = nowOf(entries), hard = strugglesWith(all.filter((entry) => entry.day >= monthAgo && entry.day <= last)), weak = new Set(hard.map((line) => line.id));
    const line = ({ id, label, answers, correct, right = correct, total = answers }) => ({ id, label, right, total });
    const good = now.good.filter((one) => !weak.has(one.id)).map(line), learning = [...hard.map((one) => ({ ...line(one), hard: true })), ...now.learning.filter((one) => !weak.has(one.id)).map(line)];
    const topics = [...tally(questions).values()].filter((key) => key.kind === 'pack').sort((a, b) => b.answers - a.answers || a.label.localeCompare(b.label, 'es'));
    const isCalc = ({ id }) => id.startsWith('calc:'), sums = { good: good.filter(isCalc).map((one) => one.label), learning: learning.filter(isCalc).map((one) => one.label) };

    const list = sql.ofPerson.all({ groupId, userId, now: ctx.now() }).filter((one) => one.dueDay >= first && dayDiff(last, one.dueDay) <= ASSIGNMENTS.maxDays && (last === today || one.dueDay <= last));
    const classic = ctx.services.homework.ofMember(groupId, userId).filter((one) => one.dueDay >= first && (last === today || one.dueDay <= last));
    // Los que aún están en plazo y sin hacer no van en contra: «18 de 20» cuenta lo hecho y lo que ya se ha pasado
    const counted = [...list.filter((one) => one.excusedAt === null).map((one) => ({ done: one.finishedAt !== null, dueDay: one.dueDay })), ...classic.map((one) => ({ done: one.status === 'done', dueDay: one.dueDay }))].filter((one) => one.done || one.dueDay < today);
    const shown = list.slice(0, SHOWN_ASSIGNMENTS).map(({ id }) => { const loaded = facts.load(id, userId); return { ...parts.manage.item(user.id, id), ...facts.personOf(loaded, loaded.people[0]) }; });
    return {
      person: { alias: member.alias ?? member.username, avatar: member.avatar }, group: { id: group.id, name: group.name }, since: member.joinedDay, from: first, to: last,
      done: [counted.filter((one) => one.done).length, counted.length], fixed: shown.reduce((n, one) => n + (one.excused ? 0 : one.fixed?.[0] ?? 0), 0),
      trend: trendOf(questions),
      packs: topics.map((key) => ({ id: key.id.slice('pack:'.length), name: key.label, ...changeOf(questions.filter((entry) => entry.keys.some((one) => one.id === key.id)), { from: first, to: last }) })),
      good: good.slice(0, LINES), learning: learning.slice(0, LINES), home: homeIdeas({ learning, topics }),
      calc: sums.good.length || sums.learning.length ? sums : null,
      tell: own > 1 ? now.easyOnly.map((key) => `En ${key.label} casi todo han sido preguntas ${own === 2 ? 'fáciles' : 'más fáciles que las de su curso'}. La hoja no lo dice: cuéntalo tú si hace falta.`) : [],
      repair: repairOf(user, group, userId, learning.find((one) => one.hard)), easy: easyOf(groupId, userId, list.slice(0, SHOWN_ASSIGNMENTS)),
      assignments: [...shown, ...classic.map((one) => ({ id: one.id, kind: 'classic', title: one.title, dueDay: one.dueDay, status: one.status === 'started' ? 'half' : one.status === 'pending' ? 'todo' : 'done', late: one.late, pct: one.bestPct }))]
        .sort((a, b) => (a.dueDay < b.dueDay ? 1 : a.dueDay > b.dueDay ? -1 : b.id - a.id)),
    };
  }

  return {
    get, next, person,
    /** Hechos y mandados de cada persona de una clase, sin los de «No hace falta»: para el seguimiento, la ficha y el CSV. @returns {Map<number, { done: number, total: number }>} */
    countsOf: (groupId) => new Map(sql.counts.all({ groupId, now: ctx.now() }).map(({ userId, done, total }) => [userId, { done, total }])),
    // Para las demás piezas de esta parte
    facts, saysFacts, whoOf, missesOf, sumsOf, wordsOf,
  };
}
