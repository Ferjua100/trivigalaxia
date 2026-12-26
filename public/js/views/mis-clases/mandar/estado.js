// TriviGalaxia — MANDAR DEBERES · lo que se piensa, sin pantalla (docs/DEBERES.md §2, §4, §6 y §14): quitar y poner paradas, cuentas, fechas
// y los textos de los botones. No toca el DOM ni habla con el servidor: lo prueban tests/unit/deberes-mandar*.test.js.
//
//   addTask(recipe, task) → { recipe } | { refused: texto }      removeTask · moveTask · setCount · itemsOf
//   sendButton({ recipe, start, … }) → { label, sub, disabled }   lo que dice SIEMPRE el botón: a quién, para cuándo y a cuánta gente
//   dueText(día, hoy) → «el viernes 15»                          dueOptions · monthsOf (el calendario de «Otro día»)
//   difficultyText · countWords · sidesText · calcText · minutesText
//   boardOf(filas, palabra) → el tablero de un crucigrama, para dibujarlo
//   refill(antes, ahora) → los ids en su sitio, con los nuevos en los huecos («Cambiar»)
//   keepsDraft(recipe, { touched }) → ¿merece la pena guardarlo al salir?
//
// Una receta (Recipe, §6) no se cambia nunca en el sitio: cada función devuelve otra.

import { ASSIGNMENTS, SUBGROUP_NAMES, conceptCounts, isLoadedName, minutesOf } from '/shared/assignments.js';
import { DIFFICULTIES, gradeToDifficulty } from '/shared/constants.js';
import { boardLayout, onlyLetters } from '/shared/crosswords.js';
import { wordsProblem } from '/shared/ownWords.js';

const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${/^h?i(?!e)/i.test(words.at(-1)) ? 'e' : 'y'} ${words.at(-1)}`);
export const listOf = list;
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export const peopleText = (n) => many(n, 'persona', 'personas').replace(' ', '\u00a0');       // la cifra y «personas» no se parten
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

/* ───────── las paradas ───────── */
export const questionsTask = (packIds, count, more = {}) => ({ kind: 'questions', packIds, concept: null, difficulty: null, count, shift: 0, sounds: false, fixed: [], pool: null, ...more });
export const mistakesTask = (count = 5) => ({ kind: 'mistakes', packIds: [], count, pool: null });
export const calcTask = (count = 10) => ({ kind: 'calc', ops: [], tables: [], carry: false, count, shift: 0, pool: null });
/** Elegidas a mano: solo ellas, en su orden. */
export const pickedTask = (questions) => questionsTask([...new Set(questions.map((q) => q.packId))], questions.length, { fixed: questions.map((q) => q.id) });
export const isPicked = (task) => task.kind === 'questions' && task.fixed.length > 0 && task.fixed.length >= task.count;

/** Preguntas y operaciones que suman para el tope de 40 (el crucigrama no cuenta). */
export const itemsOf = (recipe) => recipe.tasks.reduce((n, task) => n + (task.count ?? 0), 0);

/** Un crucigrama con sus palabras a medio escribir: se queda puesto y se guarda, pero así no se puede mandar. */
export const unfinished = (task) => Boolean(task.words && wordsProblem(task.words));

export function addTask(recipe, task) {
  if (recipe.tasks.length >= ASSIGNMENTS.stops) return { refused: `Unos deberes llevan ${ASSIGNMENTS.stops} paradas como mucho.` };
  if (task.kind === 'crossword' && recipe.tasks.some((one) => one.kind === 'crossword')) return { refused: 'Ya hay un crucigrama. Quita el que hay para poner otro.' };
  const left = ASSIGNMENTS.items - itemsOf(recipe);
  let next = task;
  if (task.count && task.count > left) {
    const fits = [...(task.kind === 'mistakes' ? ASSIGNMENTS.mistakeCounts : ASSIGNMENTS.counts)].reverse().find((n) => n <= left);
    if (!fits || isPicked(task)) return { refused: `Entre todas las paradas caben ${ASSIGNMENTS.items} preguntas.` };
    next = { ...task, count: fits };
  }
  return { recipe: { ...recipe, tasks: [...recipe.tasks, next] } };
}
export const removeTask = (recipe, i) => ({ ...recipe, tasks: recipe.tasks.filter((_, at) => at !== i) });
export const replaceTask = (recipe, i, task) => ({ ...recipe, tasks: recipe.tasks.map((one, at) => (at === i ? task : one)) });
/** La parada `from` pasa a ser la `to`. */
export function moveTask(recipe, from, to) {
  if (to < 0 || to >= recipe.tasks.length || from === to) return recipe;
  const tasks = [...recipe.tasks];
  tasks.splice(to, 0, ...tasks.splice(from, 1));
  return { ...recipe, tasks };
}

/** Dificultades con las que sale una parada de preguntas: las elegidas o la del curso. */
export const difficultiesOf = (task, grade) => (task.difficulty?.length ? task.difficulty : [gradeToDifficulty(grade)]);
export const conceptOf = (task, start) => (task.concept ? start.packs.find((p) => p.id === task.packIds[0])?.concepts?.find((c) => c.id === task.concept) ?? null : null);
/** Cuántas quedan de un contenido con esas dificultades. */
export const availableIn = (concept, difficulties) => difficulties.reduce((n, d) => n + (concept.available[d] ?? 0), 0);

/** Las dificultades encendidas en el Panel. */
export const levelsOn = (start) => start.can.levels ?? [1, 2, 3, 4].filter((d) => d < 4 || start.can.experto);

/* Un paquete propio puede tener pocas o ninguna de la dificultad del curso: salen las más cercanas (lo mismo que hace el servidor). */
const ownOnly = (task, start) => (task.kind === 'questions' && !isPicked(task) && task.packIds.length ? task.packIds.map((id) => start.ownPacks.find((p) => p.id === id)?.[task.sounds && start.can.sounds ? 'withSounds' : 'available']) : [null]);
/** Cuántas hay de cada dificultad en sus paquetes propios: [fáciles, medias, difíciles, experto]. null si la parada lleva algo más. */
function ownCounts(task, start) {
  const all = ownOnly(task, start);
  return all.every(Boolean) ? [1, 2, 3, 4].map((d) => all.reduce((n, one) => n + one[d], 0)) : null;
}
/** Las que caben de sus paquetes propios con lo elegido. Infinity si la parada lleva algo más. */
export function ownMax(task, start) {
  const counts = ownCounts(task, start);
  return counts ? counts.reduce((n, k, i) => n + (!task.difficulty?.length || task.difficulty.includes(i + 1) ? k : 0), 0) : Infinity;
}
/** La parada con una cantidad a la que llegue su paquete: 8 preguntas dan para 5. Con menos de 5 se queda como está, y el servidor dice por qué no. */
export function fitOwn(task, start) {
  const most = ownMax(task, start);
  return task.count <= most ? task : { ...task, count: [...ASSIGNMENTS.counts].reverse().find((n) => n <= most && n >= (task.fixed?.length ?? 0)) ?? task.count };
}
/** De qué dificultad saldrán de verdad las de un paquete propio sin dificultad elegida: [8, 0, 0, 0]. null si son todas de la del curso, o si no es un paquete propio. */
export function ownLevels(task, start, count = task.count) {
  const counts = task.difficulty?.length ? null : ownCounts(task, start), usual = gradeToDifficulty(start.group.grade), out = [0, 0, 0, 0];
  if (!counts || counts[usual - 1] >= count) return null;
  let left = count;
  for (const d of [1, 2, 3, 4].sort((a, b) => Math.abs(a - usual) - Math.abs(b - usual) || a - b)) { out[d - 1] = Math.min(left, counts[d - 1]); left -= out[d - 1]; }
  return left ? null : out;
}

/* ───────── lo que está apagado en el Panel ───────── */
/**
 * Unos deberes de otro día pueden llevar algo que hoy está apagado: así no se pueden mandar, y se dice en su parada qué es (§19.1).
 * @returns {{ text: string, panel: boolean }|null} panel: se arregla en el Panel del profe
 */
export function troubleOf(task, start) {
  if (task.kind === 'crossword') return start.can.crossword ? null : { text: 'Los crucigramas están apagados en el Panel.', panel: true };
  if (task.kind !== 'questions' && task.kind !== 'mistakes') return null;
  const known = new Set([...start.packs, ...start.ownPacks].map((p) => p.id)), others = new Map((start.others ?? []).map((p) => [p.id, p]));
  const off = task.packIds.map((id) => others.get(id)).filter((p) => p?.off);
  if (off.length) return { text: `${list(off.map((p) => p.name))} ${off.length > 1 ? 'están apagados' : 'está apagado'} en el Panel.`, panel: true };
  if (start.others && !isPicked(task) && task.packIds.some((id) => !known.has(id) && !others.has(id))) return { text: 'Uno de sus temas ya no está, o no llega a 5 preguntas.', panel: false };
  const levels = (task.difficulty ?? []).filter((d) => !levelsOn(start).includes(d));
  return levels.length ? { text: `${list(levels.map((d) => `«${DIFFICULTIES[d].name}»`))} ${levels.length > 1 ? 'están apagadas' : 'está apagada'} en el Panel.`, panel: true } : null;
}

/** Cantidades que se pueden poner en esa parada sin pasar de 40 en total. Un contenido corto solo deja 5 (§23.1). */
export function countsFor(recipe, i, start) {
  const task = recipe.tasks[i];
  if (!task?.count || isPicked(task)) return [];
  const room = ASSIGNMENTS.items - itemsOf(recipe) + task.count, concept = conceptOf(task, start);
  const all = task.kind === 'mistakes' ? ASSIGNMENTS.mistakeCounts : concept ? conceptCounts(availableIn(concept, difficultiesOf(task, start.group.grade))) : ASSIGNMENTS.counts;
  const least = task.fixed?.length ?? 0, most = Math.min(room, ownMax(task, start));
  const fits = all.filter((n) => n <= most && n >= least);
  return fits.includes(task.count) ? fits : [...fits, task.count].sort((a, b) => a - b);
}
/** Al bajar la cantidad se quedan las primeras que ya se veían; al subir, se quedan todas y el servidor completa. */
export const setCount = (task, count) => ({ ...task, count, pool: task.pool ? task.pool.slice(0, count) : null });
/** Ha cambiado de qué salen: lo elegido por el servidor ya no vale. */
export const again = (task, change) => ({ ...task, ...change, pool: null });
/** Una receta para otro día: sin lo que ya había elegido el servidor (en los programados salen preguntas nuevas cada vez). */
export const freshRecipe = (recipe) => ({ ...recipe, tasks: recipe.tasks.map((task) => ('pool' in task ? { ...task, pool: null } : task)) });

/** «Cambiar una»: los ids nuevos se ponen en el hueco de los que ya no están, y los demás no se mueven. */
export function refill(before, now) {
  const kept = new Set(now), extra = now.filter((id) => !before.includes(id));
  const out = before.map((id) => (kept.has(id) ? id : extra.shift())).filter((id) => id !== undefined);
  return [...out, ...extra];
}

/** El tablero de la vista previa, como lo entiende el dibujo de Crucigramas: ya resuelto y, si el mensaje es largo, en hojas de 12 filas como mucho. */
export function boardOf(rows, secret = '') {
  const { col, cols, starts } = boardLayout(rows.map((r) => ({ at: r.at, len: r.cells }))), words = secret.trim().split(/\s+/).map((w) => onlyLetters(w).length).filter(Boolean);
  const pieces = words.reduce((n, len) => n + len, 0) === rows.length ? words : [rows.length], sheets = [];
  let from = 0;
  for (const len of pieces) {
    const last = sheets.at(-1);
    if (last && last.to - last.from + len <= 12) { last.words.push({ from, len }); last.to += len; } else sheets.push({ from, to: from + len, cut: false, words: [{ from, len }] });
    from += len;
  }
  return { cols, col, rows: rows.map((r, i) => ({ i, start: starts[i], len: r.cells, clue: r.clue, image: null, cells: [...onlyLetters(r.word)], word: r.word, done: true, by: 'me', tries: 0, removed: [] })), sheets, secret: null };
}

/* ───────── nombres y cuentas ───────── */
/** El nombre corto de los dos temas largos, solo para las fichas: en 90 px no cabe «Ciencias de la naturaleza». */
export const tileName = (name) => ({ 'Lengua castellana': 'Lengua', 'Ciencias de la naturaleza': 'Ciencias' })[name] ?? name;
/** Todos los que se saben nombrar: los que se ofrecen y los que solo pueden venir en unos deberes de otro día. */
const allPacks = (start) => [...start.packs, ...start.ownPacks, ...(start.others ?? [])];
export const packNames = (start) => new Map(allPacks(start).map((p) => [p.id, p.name]));
export const packOf = (start, id) => allPacks(start).find((p) => p.id === id) ?? null;
/** El planeta de una parada, para ponerlo pequeño junto a su asignatura: «Númerix», «Númerix y Letralia». '' si no lleva planetas, si se han elegido una a una o si son más de dos. */
export function planetsOf(task, start) {
  if (task.kind !== 'questions' || isPicked(task) || task.packIds.length > 2) return '';
  return list(task.packIds.map((id) => packOf(start, id)?.planet).filter(Boolean));
}
/** Cómo se llama la parada para el docente (el alumno lee stopLabel). */
export function taskName(task, start) {
  if (task.kind === 'mistakes') return 'Sus fallos';
  if (task.kind === 'calc') return 'Cálculo';
  if (task.kind === 'crossword') return 'Crucigrama';
  if (isPicked(task)) return 'Una a una';
  const names = task.packIds.map((id) => packOf(start, id)?.name ?? 'Un tema');
  const concept = conceptOf(task, start);
  if (concept) return `${names[0]} · ${concept.label}`;
  return !names.length ? 'Todos los temas' : names.length <= 2 ? list(names) : `${names.slice(0, 2).join(', ')} y ${names.length - 2} más`;
}

const EACH = [null, ['fácil', 'fáciles'], ['media', 'medias'], ['difícil', 'difíciles'], ['de experto', 'de experto']];
/** [7, 3, 0, 0] → «7 fáciles y 3 medias». */
export const countWords = (counts) => list(counts.map((n, i) => (n ? many(n, ...EACH[i + 1]) : null)).filter(Boolean));
/** Reparte por igual: 10 entre 2 → [5, 5]. Lo que sobra, a las primeras. */
export const evenly = (count, parts) => Array.from({ length: parts }, (_, i) => Math.floor(count / parts) + (i < count % parts ? 1 : 0));
export const gradeName = (grade) => `${grade}.º`;
/** «Media · la de 3.º», «5 medias y 5 difíciles» o «A medida». `real`: las que saldrán de verdad de un paquete propio (ownLevels). */
export function difficultyText(task, { grade, tailored, real = null }) {
  if (tailored) return 'A medida';
  if (real) return countWords(real);
  const usual = gradeToDifficulty(grade), chosen = task.difficulty;
  if (!chosen?.length || (chosen.length === 1 && chosen[0] === usual)) return `${DIFFICULTIES[usual].name} · la de ${gradeName(grade)}`;
  if (chosen.length === 1) return DIFFICULTIES[chosen[0]].name;
  const sorted = [...chosen].sort(), parts = evenly(task.count, sorted.length), counts = [0, 0, 0, 0];
  sorted.forEach((d, i) => { counts[d - 1] = parts[i]; });
  return countWords(counts);
}

const OPS = { suma: 'Sumas', resta: 'Restas', tablas: 'Tablas', division: 'Divisiones', dobles: 'Dobles y mitades', retos: 'Retos' };
export const OP_NAMES = Object.freeze(OPS);
/** «Restas y tabla del 7», «Lo de 3.º». */
export function calcText(task, grade) {
  if (!task.ops.length) return `Lo de ${gradeName(grade)}`;
  const names = task.ops.map((op) => (op !== 'tablas' || !task.tables.length ? OPS[op] : task.tables.length === 1 ? `Tabla del ${task.tables[0]}` : `Tablas del ${list(task.tables.map(String))}`));
  const text = list(names.map((name, i) => (i ? lower(name) : name)));
  return task.carry && task.ops.some((op) => op === 'suma' || op === 'resta') ? `${text}, solo llevando` : text;
}

/** «6 con más fáciles · 13 como su curso · 5 con más difíciles». */
export function sidesText(people) {
  const n = (side) => people.filter((one) => one.side === side).length;
  return [[n('easier'), 'con más fáciles'], [n('same'), 'como su curso'], [n('harder'), 'con más difíciles']].filter(([k]) => k).map(([k, text]) => `${k} ${text}`).join(' · ');
}
export const SIDES = Object.freeze({ easier: 'Más fáciles', same: 'Como su curso', harder: 'Más difíciles' });

/** Minutos sin preguntar al servidor: con los segundos de cada tema y la dificultad puesta. La vista previa los afina. */
export function minutesFor(recipe, start, { letters = null } = {}) {
  const { grade } = start.group;
  return minutesOf(recipe.tasks.map((task) => {
    if (task.kind === 'crossword') return { kind: 'crossword', total: task.words ? task.words.length : letters ?? (task.secret ? [...task.secret.replace(/\s/g, '')].length : 6) };
    if (task.kind !== 'questions') return { kind: task.kind, total: task.count };
    const each = task.packIds.flatMap((id) => difficultiesOf(task, grade).map((d) => packOf(start, id)?.seconds?.[d])).filter(Boolean);
    return { kind: 'questions', total: task.count, ...(each.length && { seconds: each.reduce((a, b) => a + b, 0) / each.length }) };
  }), grade);
}
export const minutesText = (minutes) => (minutes === 1 ? 'un minuto' : `unos ${minutes} minutos`);

/* ───────── fechas ───────── */
const DAY = 86_400_000, at = (day) => new Date(`${day}T00:00:00Z`);
export const addDays = (day, n) => new Date(at(day).getTime() + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((at(to) - at(from)) / DAY);
/** 1 = lunes … 7 = domingo. */
export const weekdayOf = (day) => at(day).getUTCDay() || 7;
export const WEEKDAYS = Object.freeze(['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']);
export const MONTHS = Object.freeze(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']);
const monthOf = (day) => MONTHS[Number(day.slice(5, 7)) - 1], dayNumber = (day) => Number(day.slice(8));
/** «hoy», «mañana», «el viernes 15» o, si es otro mes y no está cerca (o ya ha pasado), «el lunes 12 de abril». */
export function dueText(day, today) {
  const n = daysBetween(today, day);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  return `el ${WEEKDAYS[weekdayOf(day) - 1]} ${dayNumber(day)}${day.slice(0, 7) !== today.slice(0, 7) && (n > 13 || n < 0) ? ` de ${monthOf(day)}` : ''}`;
}
/** «18 de diciembre». */
export const dateText = (day) => `${dayNumber(day)} de ${monthOf(day)}`;
/** «hoy», «ayer», «hace 3 días», «el 18 de diciembre»: cuándo se dejó algo a medias. */
export function agoText(day, today) {
  const n = daysBetween(day, today);
  return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : n < 7 ? `hace ${n} días` : `el ${dateText(day)}`;
}
const SHORT = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
/** Los tres días de siempre y «Otro día», que enseña el que se haya elegido. */
export function dueOptions(start, day) {
  const set = start.dueChoices.map((one) => ({ value: one.day, label: one.label, sub: one.label === 'Mañana' ? `${SHORT[weekdayOf(one.day) - 1]} ${dayNumber(one.day)}` : `día ${dayNumber(one.day)}` }));
  const other = day && !set.some((one) => one.value === day);
  return [...set, { value: 'otro', label: 'Otro día', sub: other ? (day === start.today ? 'hoy' : `${SHORT[weekdayOf(day) - 1]} ${dayNumber(day)}`) : 'elegir' }];
}
/** Los meses del calendario, de hoy a dentro de 120 días: semanas de lunes a domingo, con los huecos en `null`. */
export function monthsOf(today, noSchool = [], days = ASSIGNMENTS.maxDays) {
  const last = addDays(today, days), closed = new Map(noSchool.map((one) => [one.day, one.name])), out = [];
  for (let first = `${today.slice(0, 7)}-01`; first <= last; first = `${addDays(first, 31).slice(0, 7)}-01`) {
    const month = first.slice(0, 7), cells = Array.from({ length: weekdayOf(first) - 1 }, () => null);
    for (let day = first; day.startsWith(month); day = addDays(day, 1)) cells.push({ day, n: dayNumber(day), off: day < today || day > last, name: closed.get(day) ?? null, weekend: weekdayOf(day) > 5, today: day === today });
    while (cells.length % 7) cells.push(null);
    out.push({ month, title: `${monthOf(first)} de ${month.slice(0, 4)}`, weeks: Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7)) });
  }
  return out;
}

/* ───────── a quién ───────── */
/** Los elegidos, sin repetir y solo si siguen en la clase. `rest`: los que no están en `sentTo`. */
export function audiencePeople(recipe, start, sentTo = []) {
  const { audience } = recipe, ids = start.people.map((p) => p.userId);
  if (audience.kind === 'class') return ids;
  if (audience.kind === 'rest') return ids.filter((id) => !sentTo.includes(id));
  const chosen = new Set([...audience.userIds, ...audience.subgroupIds.flatMap((id) => start.subgroups.find((g) => g.id === id)?.userIds ?? [])]);
  return ids.filter((id) => chosen.has(id));
}
/** Cuánta gente los recibe, con todas las clases marcadas. */
export function peopleCount(recipe, start, sentTo) {
  if (recipe.audience.kind !== 'class') return audiencePeople(recipe, start, sentTo).length;
  return recipe.groupIds.reduce((n, id) => n + (id === start.group.id ? start.group.people : start.groups.find((g) => g.id === id)?.people ?? 0), 0);
}
/** «a 3.º B», «al grupo», «a Vega», «a 3 personas», «a los demás». */
export function audienceText(recipe, start) {
  const { audience } = recipe;
  if (audience.kind === 'rest') return 'a los demás';
  if (audience.kind === 'some') {
    const { subgroupIds, userIds } = audience;
    if (subgroupIds.length && !userIds.length) return subgroupIds.length === 1 ? 'al grupo' : 'a los grupos';
    const people = audiencePeople(recipe, start);
    return people.length === 1 ? `a ${start.people.find((p) => p.userId === people[0]).alias}` : people.length ? `a ${people.length} personas` : 'a…';
  }
  const names = recipe.groupIds.map((id) => start.groups.find((g) => g.id === id)?.name ?? start.group.name);
  return names.length <= 2 ? `a ${list(names)}` : `a ${names.length} clases`;
}

/* ───────── programados ───────── */
/** «todos los lunes», «los lunes y miércoles», «de lunes a viernes». */
export function daysText(days) {
  const sorted = [...days].sort();
  if (!sorted.length) return '';
  if (sorted.length === 5) return 'de lunes a viernes';
  return `los ${list(sorted.map((d) => WEEKDAYS[d - 1]))}`;
}
/** Horas para elegir, en punto y a y media. */
export function hoursOf([from, to] = ASSIGNMENTS.scheduleHours) {
  const out = [];
  for (let m = Number(from.slice(0, 2)) * 60; m <= Number(to.slice(0, 2)) * 60; m += 30) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
}
/** Hasta cuándo sale si no se dice otra cosa: el próximo 20 de junio. */
export const untilJune = (today) => { const day = `${today.slice(0, 4)}-06-20`; return today < day ? day : `${Number(today.slice(0, 4)) + 1}-06-20`; };
/** El próximo día en que toca salir: el de hoy solo vale si aún no es la hora. `now`: 'HH:MM' en España. */
export function nextOut({ days, at: hour }, today, now) {
  for (let n = 0; n < 8; n += 1) { const day = addDays(today, n); if (days.includes(weekdayOf(day)) && (n || now < hour)) return day; }
  return null;
}
/** Para cuándo son los que salen ese día: el primer `weekday` de después. */
export const dueAfter = (out, weekday) => addDays(out, ((weekday - weekdayOf(out) + 6) % 7) + 1);
export const spainNow = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' }).format(new Date());
/** «Los lunes a las 14:00, para el viernes. Preguntas nuevas cada vez.» · «Salen el lunes 11 a las 14:00, para el viernes 15.» */
export function scheduleText(schedule, today, now = '00:00') {
  const { repeat, days, at: hour, weekday } = schedule;
  if (!days.length) return repeat === 'once' ? 'Elige qué día salen.' : 'Elige qué días salen.';
  const when = `${Number(hour.slice(0, 2)) === 1 ? 'a la' : 'a las'} ${hour.replace(/^0/, '')}`;
  if (repeat === 'once') { const out = nextOut(schedule, today, now); return `Salen ${dueText(out, today)} ${when}, para ${dueText(dueAfter(out, weekday), today)}.`; }
  return `${daysText(days).replace(/^./, (c) => c.toUpperCase())} ${when}, para el ${WEEKDAYS[weekday - 1]}. Preguntas nuevas cada vez.`;
}
/** Lo que lleva POST /assignments/plans de un programado. */
export const planBody = (recipe, schedule) => ({
  kind: 'schedule', repeat: schedule.repeat, days: [...schedule.days].sort(), at: schedule.at, untilDay: schedule.untilDay,
  recipe: { ...freshRecipe(recipe), turns: schedule.repeat === 'week' && recipe.turns, due: { weekday: schedule.weekday } },
});

/* ───────── lo que dice el botón ───────── */
/**
 * @param {{ recipe: object, start: object, schedule?: object|null, sentTo?: number[], editing?: boolean, pick?: string, blocked?: boolean }} o blocked: alguna parada lleva algo apagado (troubleOf) · pick: «group» si se está eligiendo un grupo · schedule: { repeat: 'once'|'week', days, at, weekday, untilDay }
 * @returns {{ label: string, sub: string, disabled: boolean }}
 */
export function sendButton({ recipe, start, schedule = null, sentTo = [], editing = false, pick = null, blocked = false }) {
  const n = peopleCount(recipe, start, sentTo), nobody = recipe.audience.kind === 'some' && !n;
  const label = editing ? 'Guardar los cambios'
    : !schedule ? `Mandar ${audienceText(recipe, start)}`
      : schedule.repeat === 'once' ? `Programar ${audienceText(recipe, start)}`
        : schedule.days.length === 1 ? `Programar todos los ${WEEKDAYS[schedule.days[0] - 1]}` : schedule.days.length ? `Programar ${daysText(schedule.days)}` : 'Programar';
  const due = schedule ? `el ${WEEKDAYS[schedule.weekday - 1]}` : recipe.due?.day ? dueText(recipe.due.day, start.today) : '';
  if (!recipe.tasks.length) return { label, sub: 'Pon algo primero', disabled: true };
  if (blocked) return { label, sub: 'Hay algo que ahora no se puede mandar', disabled: true };
  if (recipe.tasks.some(unfinished)) return { label, sub: 'Al crucigrama le falta algo', disabled: true };
  if (nobody) return { label: 'Mandar', sub: pick === 'group' ? 'Elige un grupo' : 'Elige a quién', disabled: true };
  if (schedule && !schedule.days.length) return { label, sub: 'Elige cuándo salen', disabled: true };
  return { label, sub: `Para ${due} · ${peopleText(n)}`, disabled: !due };
}
/** Lo que se dice al mandar: «Mandados a 3.º B. Les saldrán al entrar.» */
export const sentText = (recipe, start) => ({ strong: `Mandados ${audienceText(recipe, start)}.`, rest: peopleCount(recipe, start) === 1 && recipe.audience.kind === 'some' ? 'Le saldrán al entrar.' : 'Les saldrán al entrar.' });

/* ───────── avisos y borradores ───────── */
const LONG = 'long';
/** Los avisos van de uno en uno (§14.2): el primero que importe. El servidor los calcula; lo largo se mira también aquí, que no espera. */
export function oneWarning(warnings = [], { minutes = 0, grade = 3, hidden = new Set() } = {}) {
  const all = warnings.filter((one) => one.code !== LONG);
  if (minutes > ASSIGNMENTS.longMinutes[grade]) all.push({ code: LONG, text: `${minutesText(minutes).replace(/^u/, 'U')}. Para ${gradeName(grade)} es bastante.` });
  const order = ['few', 'no_school', LONG, 'sent_before', 'repeated'];
  return all.filter((one) => !hidden.has(one.code)).sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code))[0] ?? null;
}
/** Con un planeta tocado y nada más no se guarda nada (§2.5): no hay trabajo que perder. */
export const keepsDraft = (recipe, touched) => recipe.tasks.length > 1 || (recipe.tasks.length === 1 && (touched || recipe.tasks[0].kind !== 'questions' || recipe.tasks[0].fixed.length > 0)) || (recipe.tasks.length > 0 && !!recipe.note);

/** Dos nombres neutros que no estén cogidos, para cuando el escrito dice de más. */
export const neutralNames = (used, n = 2) => SUBGROUP_NAMES.filter((name) => !used.includes(name)).slice(0, n);
/** El título de unos deberes para pocos no puede decir para qué son. */
export const titleTip = (recipe) => recipe.audience.kind === 'some' || isLoadedName(recipe.title);

/** Para no mandar dos veces: el mismo número hasta que cambie algo. */
export const newRequestId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`).slice(0, 64);
