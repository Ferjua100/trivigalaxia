// Repasar los fallos y «mirar 3 con calma» (docs/DEBERES.md §10): qué se repasa, con qué y qué queda apuntado.
//
// Un repaso es una partida corta del modo 'assignment' con `state.homework.review`: sus preguntas llevan id propio ('fix:<parada>:<n>') y detrás
// saben de qué fallo vienen. Un intento por fallo, se guarda uno a uno en `people.fixes` y NO toca lo que hizo a la primera.
//   una cuenta              → otra del mismo concepto y peldaño; antes se mira la suya
//   una pregunta de texto   → otra parecida, igual o más fácil (content/parecidas.json, o dentro del paquete propio); antes se mira la suya
//   las demás preguntas     → la misma, con las respuestas en otro orden; sin enseñarla antes y al final
//   una palabra             → la palabra, para escribir, con la otra pista
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASSIGNMENTS, charsOf, isBlind } from '../../../shared/assignments.js';
import { DIFFICULTY_IDS } from '../../../shared/constants.js';
import { FORMATS_VERSION, answerText, rightAnswer } from '../../../shared/formats.js';
import { parseJson } from '../../db/index.js';
import { mergeRewards } from '../rewards.js';
import { calcTrick, reasonError } from './common.js';
import { calcQuestion } from './play.js';

export const WORD_PACK = 'crucigrama';
const EXCLUDE_LAST = 10;             // deberes pendientes suyos cuyas preguntas no se le adelantan

/* ───────── parecidas dentro de un paquete propio, al vuelo ───────── */
const plain = (text) => String(text ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const wordsIn = (q) => new Set(plain(`${q.q} ${q.t === 'multiple' ? q.o?.[q.a] ?? '' : ''}`).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 3));
const moldOf = (q) => plain(String(q.q).replace(/«[^»]*»/g, ' _ ').replace(/\d[\d.,:]*/g, ' _ ')).replace(/[^a-zñ_]+/g, ' ').trim();
/** Cuánto se parecen dos preguntas escritas por un docente: 0 = nada. El mismo enunciado cambiando números o comillas, o la mitad de las palabras. */
export function likeness(a, b) {
  const mold = moldOf(a);
  if (mold.includes('_') && mold.replace(/[_ ]/g, '').length >= 6 && mold === moldOf(b)) return 2;
  const one = wordsIn(a), other = wordsIn(b), shared = [...one].filter((w) => other.has(w)).length;
  return shared >= 2 && shared / Math.min(one.size, other.size) >= 0.5 ? shared / Math.max(one.size, other.size) : 0;
}
/** ¿Se entiende contada solo con texto? Las que llevan dibujo, mapa, sonido, reloj o dinero, no: al «mirar la suya» no se verían. */
const isTextOnly = (q) => !q.img && !q.oi && !q.li && !q.map && !q.snd && !['tap', 'clock', 'pay'].includes(q.t);

/**
 * Cuáles tocan: repartidas entre paradas y primero las que tienen con qué practicar. Después, su orden: las de mirar antes, las palabras y, al final, las mismas.
 * @param {Array<{ task: number, rank: 0|1|2 }>} list en orden (en «mirar 3», primero las de a ciegas) @param {number} count
 */
export function choose(list, count) {
  const picked = [], taken = new Set(), used = new Map();
  while (picked.length < count && picked.length < list.length) {
    const next = list.filter((one) => !taken.has(one)).reduce((best, one) => {
      const cost = (one.first ? 0 : 100) + (one.rank ? 10 : 0) + (used.get(one.task) ?? 0);
      return !best || cost < best.cost ? { one, cost } : best;
    }, null).one;
    taken.add(next); picked.push(next); used.set(next.task, (used.get(next.task) ?? 0) + 1);
  }
  return picked.map((one, i) => ({ one, i })).sort((a, b) => a.one.rank - b.one.rank || a.i - b.i).map(({ one }) => one);
}

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear: aún pueden faltar. */
export function createReview(ctx, parts) {
  const { db } = ctx;
  const sql = {
    done: db.prepare(`SELECT k.id, k.kind, k.pay, k.config, k.content, (SELECT COUNT(*) FROM assignment_tasks o WHERE o.assignment_id = k.assignment_id AND o.pos <= k.pos) AS place, f.answers, f.result FROM assignment_tasks k
      JOIN assignment_work f ON f.id = (SELECT id FROM assignment_work w WHERE w.task_id = k.id AND w.user_id = @userId AND w.void = 0 ORDER BY number LIMIT 1) AND f.finished_at IS NOT NULL
      WHERE k.assignment_id = @id ORDER BY k.pos, k.id`),
    head: db.prepare(`SELECT a.id, a.title, g.teacher_id AS teacherId, p.picks, p.fixes, (SELECT COUNT(*) FROM assignment_tasks k WHERE k.assignment_id = a.id) AS stops
      FROM assignment_people p JOIN assignments a ON a.id = p.assignment_id JOIN class_groups g ON g.id = a.group_id WHERE a.id = ? AND p.user_id = ?`),
    pending: db.prepare(`SELECT k.id, k.content, p.picks, p.assignment_id AS assignmentId FROM assignment_people p JOIN assignment_tasks k ON k.assignment_id = p.assignment_id
      WHERE p.user_id = @userId AND k.kind IN ('questions', 'mistakes') AND (p.assignment_id = @id OR p.assignment_id IN
        (SELECT assignment_id FROM assignment_people WHERE user_id = @userId AND finished_at IS NULL AND excused_at IS NULL ORDER BY assignment_id DESC LIMIT ${EXCLUDE_LAST}))`),
    fixes: db.prepare('SELECT fixes FROM assignment_people WHERE assignment_id = ? AND user_id = ?').pluck(),
    setFixes: db.prepare('UPDATE assignment_people SET fixes = ? WHERE assignment_id = ? AND user_id = ?'),
    fixed: db.prepare('DELETE FROM wrong_answers WHERE user_id = ? AND question_id = ?'),
    packOwner: db.prepare('SELECT user_id FROM custom_packs WHERE id = ?').pluck(),
  };

  let table = null;
  /** content/parecidas.json, leído la primera vez que hace falta. Sin él, nada tiene parecida y todo se repasa con la misma. */
  function similarTable() {
    if (!table) {
      try { table = new Map(Object.entries(JSON.parse(readFileSync(join(ctx.config.CONTENT_DIR, 'parecidas.json'), 'utf8')).similar)); } catch (err) {
        ctx.log.warn(`deberes: no se ha podido leer parecidas.json (${err.message}). El repaso seguirá con las mismas preguntas.`);
        table = new Map();
      }
    }
    return table;
  }

  /** ¿Se puede enseñar ahora? Existe, está encendida en el Panel (su planeta, su dificultad y ella misma), no lleva sonido y no le falta el mapa. */
  function isServable(q) {
    const { control, questions, sounds, maps } = ctx.services;
    return Boolean(q) && !questions.isOff(q.id) && !sounds.has(q) && !maps.isGone(q) && (questions.isProviderPack(q.packId) || (control.isPackOn(q.packId) && control.isDifficultyOn(q.d)));
  }
  /**
   * similar(id, { exclude }) → id | null: otra parecida, igual o más fácil. La usa también la pizarra.
   * @param {string} id @param {{ exclude?: Iterable<string>, teacherId?: number }} [o] teacherId: solo de paquetes propios suyos (en los del juego no se mira)
   */
  function similar(id, { exclude = [], teacherId } = {}) {
    const { questions } = ctx.services, q = questions.getQuestion(id), not = new Set([...exclude, id]);
    if (!q) return null;
    if (!questions.isProviderPack(q.packId)) return (similarTable().get(id) ?? []).find((other) => !not.has(other) && isServable(questions.getQuestion(other))) ?? null;
    if (teacherId !== undefined && sql.packOwner.get(Number(q.packId.split(':')[1])) !== teacherId) return null;
    const all = questions.pickQuestions({ userId: null, packIds: [q.packId], difficulty: DIFFICULTY_IDS.filter((d) => d <= q.d), count: 500, excludeIds: [...not], formats: FORMATS_VERSION, sounds: false, running: true });
    const best = all.filter((other) => other.d <= q.d && isServable(other)).map((other) => ({ id: other.id, n: likeness(q, other) })).filter(({ n }) => n > 0).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1))[0];
    return best?.id ?? null;
  }

  // ───────── qué falló ─────────

  /** Sus fallos a la primera que aún no ha repasado: [{ task, stop, id, blind, yours?, q?, op?, word? }], en orden. Lo que ya no se puede contestar no está. */
  function mistakesOf(userId, assignmentId, head) {
    const picks = parseJson(head.picks, {}) ?? {}, tried = new Set(parseJson(head.fixes, []).map((fix) => `${fix.task} ${fix.id}`)), { sounds, maps } = ctx.services;
    const out = [];
    for (const row of sql.done.all({ userId, id: assignmentId })) {
      const task = { ...row, content: parseJson(row.content, {}), picks: picks[row.id] ?? null }, stop = { taskId: row.id, label: parseJson(row.config, {}).label, stop: row.kind, pos: row.place, pay: row.pay };
      const add = (id, more) => { if (!tried.has(`${row.id} ${id}`)) out.push({ task: row.id, stop, id, blind: false, ...more }); };
      if (row.kind === 'crossword') {
        const told = (parseJson(row.result, null)?.rows ?? []).filter((one) => one.told), puzzle = told.length ? parts.play.puzzleOf(task, picks[row.id]?.board ?? 'easy') : null;
        if (puzzle) for (const one of told) if (puzzle.rows[one.row]) add(`w${one.row}`, { word: puzzle.rows[one.row], clues: picks[row.id]?.board ?? 'easy' });
        continue;
      }
      const wrong = parseJson(row.answers, []).filter((entry) => !entry.correct);
      if (!wrong.length) continue;
      const items = new Map(parts.play.itemsOf(task).map((q) => [q.id, q]));
      for (const entry of wrong) {
        const q = items.get(entry.id);
        if (q && !sounds.isGone(q) && !maps.isGone(q)) add(entry.id, { q, op: q.op, yours: entry.answer, blind: isBlind(entry, charsOf(q)) });
      }
    }
    return out;
  }

  /** Lo que ya tiene en esta tanda o en otros deberes sin hacer: no se le adelanta. */
  function busyIds(userId, assignmentId) {
    const keys = new Set();
    for (const row of sql.pending.all({ userId, id: assignmentId })) for (const key of parseJson(row.picks, {})?.[row.id]?.keys ?? parseJson(row.content, {}).fixed ?? []) keys.add(key);
    return new Set([...parts.texts.read([...keys]).values()].map((q) => q.id));
  }

  /** «Pusiste 35 · Es 25» y el truco. null si no se puede contar con texto. */
  function aboutOf({ q, op, yours }) {
    if (op) return { q: op.text, yours: String(yours ?? ''), right: String(op.result), x: calcTrick(op), steps: parts.calc.stepsOf(op) };
    const about = { q: q.q, yours: answerText(q, yours), right: answerText(q, rightAnswer(q)), x: q.x ?? '', steps: null };
    return about.yours && about.right ? about : null;
  }

  /** Con qué se repasa cada fallo. rank: 0 mirar la suya y otra · 1 una palabra · 2 la misma. */
  function planFor(mistake, { used, ops, teacherId, young }) {
    const { q, op, word, stop } = mistake;
    if (word) {
      const easy = young || mistake.clues !== 'easy', letters = [...word.w].length;
      const clue = `${easy ? word.e : word.h}. ${young ? `Empieza por ${[...word.w][0]} y tiene ${letters} letras.` : `Tiene ${letters} letras.`}`.replace(/([.!?…])\./, '$1');
      return { rank: 1, by: null, same: false, about: null, question: { packId: WORD_PACK, d: stop.pay, t: 'write', kind: 'text', q: clue, a: word.w, ok: [], x: word.x ?? '' } };
    }
    if (op) {
      const other = parts.calc.again(op, ops);
      if (!other) return { rank: 2, by: null, same: true, about: null, question: calcQuestion('', op, stop.pay) };
      ops.push(other);
      return { rank: 0, by: other.text, same: false, about: aboutOf(mistake), question: calcQuestion('', other, stop.pay) };
    }
    const about = isTextOnly(q) ? aboutOf(mistake) : null, id = about && similar(q.id, { exclude: used, teacherId });
    if (!id) return { rank: 2, by: null, same: true, about: null, question: { ...q, d: stop.pay } };
    used.add(id);
    const other = ctx.services.questions.getQuestion(id);
    return { rank: 0, by: id, same: false, about, question: { ...other, real: other.d, d: stop.pay } };
  }

  // ───────── la partida ─────────

  /** reviewSetup(userId, assignmentId) → lo mismo que play.gameSetup. Con el cofre en espera, las que le faltan por mirar; si no, hasta 3 o 5. */
  function reviewSetup(userId, assignmentId) {
    parts.access.mine(userId, assignmentId);
    parts.finish.settleStuck(userId, assignmentId);        // si esperaba y ya no queda ninguna que enseñar, se le da
    const { person, stops } = parts.finish.stateOf(userId, assignmentId), head = sql.head.get(assignmentId, userId);
    const looking = person.chest === 'look', count = parts.finish.canFix(person, stops), young = person.grade <= ASSIGNMENTS.aloudToGrade;
    const mistakes = count ? mistakesOf(userId, assignmentId, head) : [];
    if (!mistakes.length) throw reasonError('nothing_to_review', 'No te queda nada por repasar. ¡Muy bien!');
    const used = busyIds(userId, assignmentId);
    const ops = mistakes.filter((one) => one.op).map((one) => one.op);
    const ready = mistakes.map((one) => ({ ...planFor(one, { used, ops, teacherId: head.teacherId, young }), mistake: one, task: one.task, first: !looking || one.blind }));
    const items = {}, frozen = {}, plan = [], numbers = {};
    for (const one of choose(ready, count)) {
      const n = numbers[one.task] = (numbers[one.task] ?? 0) + 1, id = `fix:${one.task}:${n}`;
      plan.push(id);
      frozen[id] = { ...one.question, id };
      items[id] = { ...one.mistake.stop, origin: one.mistake.id, question: one.question.op || one.mistake.word ? null : one.by ?? one.mistake.id, by: one.by, same: one.same, about: one.about };
    }
    const first = items[plan[0]];
    return {
      state: {
        packIds: [...new Set(plan.map((id) => frozen[id].packId))], difficulty: first.pay, plan, frozen,
        homework: {
          kind: 'assignment', review: true, looking, id: assignmentId, assignmentId, taskId: first.taskId, title: head.title, stops: head.stops, items, rewarded: true,
          totalQuestions: plan.length, answeredBefore: 0, correctBefore: 0, scoreBefore: 0,
        },
      },
    };
  }

  /** saveFix(state, entry) → void: un intento por fallo. Dentro de la transacción de la jugada; si los deberes ya no están, no hace nada. */
  function saveFix(state, entry) {
    const { userId, homework } = state, item = homework.items[entry.id], fixes = parseJson(sql.fixes.get(homework.assignmentId, userId) ?? null, []);
    if (sql.fixes.get(homework.assignmentId, userId) === undefined || fixes.some((fix) => fix.task === item.taskId && fix.id === item.origin)) return;
    fixes.push({ task: item.taskId, id: item.origin, by: item.by, same: item.same, ok: entry.correct, at: ctx.now() });
    sql.setFixes.run(JSON.stringify(fixes), homework.assignmentId, userId);
    if (entry.correct && item.question) sql.fixed.run(userId, item.origin);          // arreglada: sale también del «Repaso» de siempre
  }

  /** La parada y lo de «mirar la suya» de la pregunta que tiene delante (o de la que acaba de contestar). */
  function positionOf(state) {
    const { homework, plan, index, phase } = state, at = Math.max(0, Math.min(plan.length - 1, phase === 'question' || phase === 'ready' ? index : index - 1)), item = homework.items[plan[at]];
    return {
      info: { ...homework, taskId: item.taskId, label: item.label, stop: item.stop, pos: item.pos },
      review: { index: at + 1, total: plan.length, same: item.same, about: item.about },
    };
  }

  /** Fin del repaso, entero o a medias: si el cofre esperaba y ya ha mirado las que tocaban, se le da. @returns {{ finish, rewards }} */
  function closeReview(state, { correct, answered }) {
    const { userId, homework } = state, before = parts.finish.stateOf(userId, homework.assignmentId);
    const tried = parseJson(sql.fixes.get(homework.assignmentId, userId) ?? null, []).length;
    const out = before.person?.chest === 'look' && before.person.excusedAt === null && (tried >= ASSIGNMENTS.lookCount || !toLook(userId, homework.assignmentId))
      ? parts.finish.release(userId, homework.assignmentId) : { chest: null, bonus: 0, rewards: null };
    return { finish: parts.finish.finishView(homework.assignmentId, parts.finish.stateOf(userId, homework.assignmentId), { right: correct, total: answered, chest: out.chest, bonus: out.bonus }), rewards: mergeRewards(out.rewards, ctx.services.emotes?.earned(userId, 'repaso')) };
  }

  /** Cuántas se le pueden enseñar todavía. */
  function toLook(userId, assignmentId) {
    const head = sql.head.get(assignmentId, userId);
    return head ? mistakesOf(userId, assignmentId, head).length : 0;
  }

  return { reviewSetup, saveFix, similar, toLook, positionOf, closeReview };
}
