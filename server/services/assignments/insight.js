// La frase de los resultados y cuándo se puede decir «le cuesta» (docs/DEBERES.md §13.1, §13.2 y §13.6).
// Parte 3. Funciones puras: ni base de datos ni reloj. Los datos llegan ya leídos por facts.js.
//
//   Entry = { correct, fast?, stop?, blind?, skip?, d?, day?, at?, keys: [Key] }     una respuesta A LA PRIMERA de una persona
//     fast: contestada sin tiempo de leerla · blind: de una parada a ciegas · skip: «No lo hemos dado» · keys: de qué va, para contarla
//   Key = { id: 'calc:resta-llevando', kind: 'calc'|'concept'|'pack', label, plural }
//
// Los umbrales son los de §13.1 y están calculados para no decir cosas falsas de personas ni de clases: cambiarlos es volver a hacer las
// cuentas (pruebas/cierre/umbral.mjs y tests/unit/deberes-frase.test.js, que las repite con alumnos iguales).
import { ASSIGNMENTS } from '../../../shared/assignments.js';

/**
 * Respuestas de cada persona para hablar de un CONTENIDO de Mates o Lengua («las fracciones»). No son las 5 de las cuentas: en una pregunta
 * con cuatro respuestas se acierta una de cada cuatro sin saberla y en un mes salen muchos contenidos a la vez. Medido con 24 y con 20
 * alumnos iguales, de 3 a 10 paradas al mes: con 5, la frase sale por azar hasta el 11,5 % de las veces; con 8, el 1,8 % como mucho.
 */
export const CONCEPT_MIN = 8;
const { weakCalcMin, weakCalcBelow, weakPackMin, weakPackShare, weakPeople, weakClassShare, soonPeople, goodMin, goodShare, changeMin, changePoints, trendMin, trendPoints } = ASSIGNMENTS;
const RULES = {
  calc: { min: weakCalcMin, weak: (share) => share < weakCalcBelow - 1e-9 },
  concept: { min: CONCEPT_MIN, weak: (share) => share < weakCalcBelow - 1e-9 },
  pack: { min: weakPackMin, weak: (share) => share <= weakPackShare + 1e-9 },
};
const MORE = 3;                                                       // frases de «También:», como mucho
const SAME_WRONG = 4;                                                 // «9 han puesto 54»: cuántas personas tienen que coincidir
const WHY_MIN = 3;

/** Lo que sirve para juzgar: ni rápidas, ni de una parada a ciegas, ni lo que no se ha dado. */
export const usable = (entries) => entries.filter((entry) => !entry.fast && !entry.blind && !entry.skip);

/** Cuenta por contenido. @param {object[]} entries de UNA persona @returns {Map<string, { id, kind, label, plural, answers, correct }>} */
export function tally(entries) {
  const all = new Map();
  for (const { correct, keys } of usable(entries)) {
    for (const key of keys) {
      const line = all.get(key.id) ?? { ...key, answers: 0, correct: 0 };
      line.answers += 1;
      if (correct) line.correct += 1;
      all.set(key.id, line);
    }
  }
  return all;
}
const enough = ({ kind, answers }) => answers >= RULES[kind].min;
const isWeak = (line) => enough(line) && RULES[line.kind].weak(line.correct / line.answers);

/** Lo que le cuesta a UNA persona, de lo que menos acierta a lo que más. @param {object[]} entries */
export const strugglesWith = (entries) => [...tally(entries).values()].filter(isWeak).sort((a, b) => a.correct / a.answers - b.correct / b.answers || b.answers - a.answers);

// ═════════════════════════ La frase ═════════════════════════
const say = (id, kind, text, count, action = null, { why = null, sample = null } = {}) => ({ id, kind, text, count, action, why, sample });
const costs = (n, { plural }) => `A ${n} ${n === 1 ? 'le' : 'les'} ${plural ? 'cuestan' : 'cuesta'}`;
/** «BRÚJULA» → «Brújula». */
const written = (word) => word.charAt(0) + word.slice(1).toLocaleLowerCase('es');
const have = (n) => (n === 1 ? 'lo ha' : 'lo han');

/** El porqué, solo si un mismo error explica 3 fallos o más y al menos la mitad. @param {Array<{ id: string, text: string }|null>} mistakes uno por fallo; null = no se reconoce */
export function whyOf(mistakes) {
  const counts = new Map();
  for (const mistake of mistakes) if (mistake) counts.set(mistake.id, { ...mistake, n: (counts.get(mistake.id)?.n ?? 0) + 1 });
  const top = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  return top && top.n >= WHY_MIN && top.n * 2 >= mistakes.length ? { id: top.id, text: top.text } : null;
}

/** Cuántas personas hacen falta para que sea «la clase»: 3 o más, y el 20 % de quienes tienen datos. */
const isClass = (weak, withData) => weak >= weakPeople && weak >= withData * weakClassShare - 1e-9;

/** Nada que señalar: solo se dice «Va bien» si es verdad. */
function calmSay({ people, done, tailored, persons }) {
  const scored = persons.filter((person) => person.score?.total), share = ({ score }) => score.right / score.total;
  const top = scored.filter((person) => share(person) >= 0.9 - 1e-9).length, action = top >= weakPeople ? 'challenge' : null;
  if (scored.length) {
    if (tailored) {                                                   // a medida se espera que acierten 8 de cada 10: con 6 ya está en lo suyo
      const fine = scored.filter((person) => share(person) >= 0.6 - 1e-9).length;
      if (fine >= scored.length * 0.8) return say('fine', 'fine', 'Va bien: casi todos han hecho lo que se esperaba', fine, action);
    } else {
      const fine = scored.filter((person) => share(person) >= 0.8 - 1e-9).length;
      return say('fine', 'fine', `${fine * 2 >= scored.length ? 'Va bien' : 'De momento'}: ${fine} de ${scored.length} ${fine === 1 ? 'ha' : 'han'} acertado 8 de cada 10 o más`, fine, action);
    }
  }
  return say('fine', 'fine', `Los ${done === 1 ? 'ha' : 'han'} acabado ${done} de ${people}`, done, action);
}

/**
 * Todas las frases que se cumplen, en su orden, con las personas de cada una (los ids solo salen al tocar «Ver quiénes»).
 * @param {{
 *   people: number, started: number, done: number, past?: boolean, tailored?: boolean,
 *   persons: Array<{ userId: number, entries: object[], score: { right: number, total: number }|null }>,   entries: sus 30 días en esa clase
 *   about?: string[]|null,                                                 de qué van ESTOS deberes (ids de Key); null = todo
 *   questions?: Array<{ id: string, text: string, answers: number, wrong: number, who: number[], put: { text: string, n: number }|null }>,
 *   words?: Array<{ word: string, people: number, who: number[] }>,        who: a quién hubo que enseñársela
 *   notes?: Record<string, { why: string|null, sample: object|null }>,
 * }} facts
 * @returns {Array<{ say: object, userIds: number[] }>}
 */
export function allSays(facts) {
  const { people, started, done, past = false, persons, about = null, questions = [], words = [], notes = {} } = facts, out = [];
  const add = (one, userIds = []) => out.push({ say: one, userIds });
  if (!started) { add(say('soon', 'soon', 'Todavía no los ha abierto nadie', 0)); return out; }
  if (done < soonPeople && done * 2 < people) {
    add(say('soon', 'soon', done === 0 ? 'Aún es pronto: no los ha acabado nadie' : past ? `La fecha ya ha pasado y ${have(done)} acabado ${done} de ${people}` : `Aún es pronto: ${have(done)} acabado ${done} de ${people}`, done));
    return out;
  }
  const lines = new Map();
  for (const person of persons) {
    for (const line of tally(person.entries).values()) {
      if ((about && !about.includes(line.id)) || !enough(line)) continue;
      const all = lines.get(line.id) ?? { key: line, withData: 0, weak: [] };
      all.withData += 1;
      if (isWeak(line)) all.weak.push(person.userId);
      lines.set(line.id, all);
    }
  }
  const weak = [...lines.values()].filter((line) => line.weak.length).sort((a, b) => b.weak.length - a.weak.length);
  const inClass = weak.filter((line) => isClass(line.weak.length, line.withData)), few = weak.filter((line) => !inClass.includes(line));
  const addWeak = (kind) => {
    for (const { key, weak: ids } of inClass) {
      if (key.kind !== kind) continue;
      const text = kind === 'pack' ? `A ${ids.length} les está costando ${key.label}` : `${costs(ids.length, key)} ${key.label}`;
      add(say(key.id, kind, text, ids.length, 'reinforce', notes[key.id]), ids);
    }
  };
  addWeak('calc');
  const missed = questions.filter((q) => q.answers >= ASSIGNMENTS.boardAnswers && q.wrong * 2 >= q.answers).sort((a, b) => b.wrong / b.answers - a.wrong / a.answers || b.answers - a.answers);
  for (const q of missed) {
    const same = q.put && q.put.n >= SAME_WRONG && q.put.n * 3 >= q.answers;
    add(say(`question:${q.id}`, 'question', `${q.wrong} de ${q.answers} han fallado ${quoted(q.text)}`, q.wrong, 'board', { why: same ? `${q.put.n} han puesto ${quoted(q.put.text)}.` : null }), q.who);
  }
  addWeak('concept');
  addWeak('pack');
  const hard = words.filter((w) => w.people >= ASSIGNMENTS.boardAnswers && w.who.length * 2 >= w.people).sort((a, b) => b.who.length - a.who.length)[0];
  if (hard) add(say(`word:${hard.word}`, 'word', `${written(hard.word)} es la palabra que más se ha resistido`, hard.who.length, 'board'), hard.who);
  for (const { key, weak: ids } of few) add(say(key.id, 'few', `${costs(ids.length, key)} ${key.label}`, ids.length, 'reinforce', notes[key.id]), ids);
  if (!out.length) add(calmSay(facts));
  return out;
}
/** Las que se enseñan: la primera y hasta tres más, sin repetir la misma cosa por dos sitios. */
export function shownSays(facts) {
  const [first, ...rest] = allSays(facts), seen = new Map([[first.say.kind, 1]]);
  const more = rest.filter(({ say: { kind } }) => { const n = seen.get(kind) ?? 0; seen.set(kind, n + 1); return n < (kind === 'question' ? 1 : 2); });
  return [first, ...more.slice(0, MORE)];
}
/** «7 × 8» tal cual; una pregunta con palabras, entre comillas y sin su punto: «6 × 6 son 32». */
const quoted = (text) => (/\p{L}{2}/u.test(text) ? `«${text.replace(/\.$/, '')}»` : text);
/** @param {object} facts como en allSays @returns {{ says: object, more: object[] }} SIN personas: es lo que va en la primera pintura */
export function saysOf(facts) {
  const [first, ...more] = shownSays(facts);
  return { says: first.say, more: more.map((one) => one.say) };
}

// ═════════════════════════ La evolución de una persona (§13.6) ═════════════════════════
const DAY = 86_400_000, dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY);
const count = (rows) => [rows.filter((row) => row.correct).length, rows.length];
const pctOf = ([right, total]) => Math.round((right * 100) / total);

/**
 * La gráfica: SOLO preguntas igual de difíciles (la dificultad en la que más ha contestado), en tramos de dos semanas que se juntan hasta tener 20.
 * @param {Array<{ day: string, d: number, correct: boolean }>} entries @returns {{ difficulty: number, points: Array<{ day, pct, answers }> }|null} null = «Aún no se ve»
 */
export function trendOf(entries) {
  const rows = usable(entries).filter((row) => row.d), byD = new Map();
  for (const row of rows) byD.set(row.d, [...(byD.get(row.d) ?? []), row]);
  const [difficulty, mine = []] = [...byD].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])[0] ?? [];
  if (mine.length < trendMin * trendPoints) return null;
  mine.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const start = dayNumber(mine[0].day), spans = [];
  for (const row of mine) (spans[Math.floor((dayNumber(row.day) - start) / 14)] ??= []).push(row);
  const groups = [];
  let open = [];
  for (const span of spans) {
    open = open.concat(span ?? []);
    if (open.length >= trendMin) { groups.push(open); open = []; }
  }
  if (open.length && groups.length) groups.push(groups.pop().concat(open));             // lo que sobra al final va con el último tramo
  if (groups.length < trendPoints) return null;
  return { difficulty, points: groups.map((group) => ({ day: group.at(-1).day, pct: pctOf(count(group)), answers: group.length })) };
}

/**
 * Cómo va un tema: la primera mitad del periodo frente a la segunda, en la MISMA dificultad, con 30 respuestas en cada una y 20 puntos de diferencia.
 * @param {object[]} entries de ese tema @param {{ from: string, to: string }} period
 * @returns {{ change: 'up'|'same'|'down'|null, now: [number, number], before: [number, number] }} null = «Aún no se ve»
 */
export function changeOf(entries, { from, to }) {
  const middle = (dayNumber(from) + dayNumber(to)) / 2, rows = usable(entries);
  const halves = [...new Set(rows.map((row) => row.d))].map((d) => {
    const same = rows.filter((row) => row.d === d), now = same.filter((row) => dayNumber(row.day) > middle);
    return { now: count(now), before: count(same.filter((row) => dayNumber(row.day) <= middle)) };
  }).sort((a, b) => Math.min(b.now[1], b.before[1]) - Math.min(a.now[1], a.before[1]) || b.now[1] + b.before[1] - a.now[1] - a.before[1]);
  const { now, before } = halves[0] ?? { now: [0, 0], before: [0, 0] };
  if (now[1] < changeMin || before[1] < changeMin) return { change: null, now, before };
  // Con los enteros, no con los porcentajes: 0,7 − 0,5 da 0,19999…
  const points = (now[0] * before[1] - before[0] * now[1]) * 100, limit = changePoints * now[1] * before[1];
  return { change: points >= limit ? 'up' : points <= -limit ? 'down' : 'same', now, before };
}

/**
 * Lo que le sale, lo que está aprendiendo y lo que le cuesta.
 * «Le sale» es el 80 % con 12 respuestas de la dificultad de SU CURSO o más; en cálculo, 5 de su peldaño o más. Si solo llega con más fáciles, «está
 * aprendiendo»: sin esto, «a medida» haría decir «le sale bien» de casi todo.
 * @param {object[]} entries cada una con `level`: 1 = de las de su curso o más; 0 = más fácil
 * @returns {{ good: Line[], learning: Line[], hard: Line[], easyOnly: Key[] }} Line = { id, kind, label, plural, right, total }
 */
export function nowOf(entries) {
  const all = tally(entries), own = tally(entries.filter((entry) => entry.level)), line = ({ id, kind, label, plural, answers, correct }) => ({ id, kind, label, plural, right: correct, total: answers });
  const min = (kind) => (kind === 'calc' ? weakCalcMin : goodMin), high = ({ kind, answers, correct }) => answers >= min(kind) && correct >= answers * goodShare - 1e-9;
  const good = [], easy = [], middle = [], hard = strugglesWith(entries).map(line), weak = new Set(hard.map((one) => one.id));
  for (const [id, key] of all) {
    if (weak.has(id)) continue;
    const mine = own.get(id);
    if (mine && high(mine)) good.push(line(mine));
    else if (key.answers >= min(key.kind)) (high(key) ? easy : middle).push(line(key));
  }
  const best = (a, b) => b.right / b.total - a.right / a.total || b.total - a.total;
  const topics = [...all.values()].filter((key) => key.kind === 'pack' && key.answers >= goodMin);
  return {
    good: good.sort(best), hard,
    learning: [
      ...hard,
      ...easy.sort(best).map((one) => ({ ...one, label: one.kind === 'pack' ? `${one.label}: le salen las primeras, vamos a por las de su curso` : one.label })),
      ...middle.sort((a, b) => best(b, a)),
    ],
    easyOnly: topics.filter((key) => (own.get(key.id)?.answers ?? 0) <= key.answers * 0.2),
  };
}
