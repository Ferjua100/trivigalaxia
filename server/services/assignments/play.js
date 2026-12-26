// Hacer una parada de preguntas o cuentas, y abrir la del crucigrama (docs/DEBERES.md §8.1 y §8.3).
//
// Una partida de estos deberes es una partida individual normal con sus preguntas copiadas dentro (`state.frozen`). Empezar, seguir en otro
// ordenador y guardar respuesta a respuesta es lo mismo que en los de antes: lo hace groups/attempts.js con la tabla assignment_work.
// Cada pregunta lleva dos dificultades: `d`, con la que se paga y se puntúa (la misma para todos), y `real`, que solo va a las estadísticas.
import { ASSIGNMENTS, charsOf, isBlind, isFast } from '../../../shared/assignments.js';
import { DIFFICULTIES, ECONOMY, gradeToDifficulty } from '../../../shared/constants.js';
import { clueLevel } from '../../../shared/crosswords.js';
import { trick } from '../../../shared/clasicos/calculo.js';
import { parseJson } from '../../db/index.js';
import { addDays, gameDay } from '../../lib/dates.js';
import { errors } from '../../lib/errors.js';
import { openMessage } from '../../lib/messagePuzzle.js';
import { createRng } from '../../lib/rng.js';
import { createAttempts } from '../groups/attempts.js';
import { emptyRewards, mergeRewards } from '../rewards.js';
import { SOLO_RULES } from '../solo/rules.js';
import { NOT_FOUND_MESSAGE, REACHABLE_SQL, reasonError } from './common.js';

export const CALC_PACK = 'calculo';
const XP_KEY = 'homework:xp';                    // en sus datos: { day, xp }, la experiencia ganada hoy en estos deberes
/** Curso de la clase → nivel de premios de un crucigrama (1.º-2.º, 3.º-4.º, 5.º-6.º). */
const tierOf = (grade) => Math.floor((Math.min(6, Math.max(1, grade)) - 1) / 2);

/** Una cuenta como pregunta de escribir un número. El id lleva la POSICIÓN: 7 × 8 y 8 × 7 tienen la misma clave y son dos preguntas. */
export const calcQuestion = (id, op, pay) => ({ id, packId: CALC_PACK, d: pay, t: 'write', kind: 'number', q: op.text, a: String(op.result), x: trick(op), op });

/** Playing (§7.3): por dónde va. Va en `game.assignment` y, en el crucigrama, en `assignment`. */
export const playingView = ({ assignmentId, taskId, title, label, stop, pos, stops }, { answered, total, review = null }) => ({ id: assignmentId, taskId, title, label, kind: stop, pos, stops, answered, total, review });

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear: aún pueden faltar. */
export function createPlay(ctx, parts) {
  const { db } = ctx;
  const TASK_COLUMNS = `SELECT k.id, k.kind, k.total, k.pay, k.config, k.content, a.id AS assignmentId, a.group_id AS groupId, a.title, a.repeatable, a.closed_at AS closedAt, g.grade, g.teacher_id AS teacherId, p.picks,
    (SELECT COUNT(*) FROM assignment_tasks o WHERE o.assignment_id = a.id) AS stops, (SELECT COUNT(*) FROM assignment_tasks o WHERE o.assignment_id = a.id AND o.pos <= k.pos) AS place`;
  const sql = {
    task: db.prepare(`${TASK_COLUMNS}
      ${REACHABLE_SQL.replace('WHERE', 'JOIN assignment_tasks k ON k.assignment_id = a.id WHERE')} AND k.id = @id`),
    left: db.prepare(`${TASK_COLUMNS} FROM assignment_people p JOIN assignments a ON a.id = p.assignment_id AND a.visible_at <= @now JOIN class_groups g ON g.id = a.group_id
      JOIN assignment_tasks k ON k.assignment_id = a.id JOIN assignment_work w ON w.task_id = k.id AND w.user_id = p.user_id AND w.finished_at IS NULL
      WHERE p.user_id = @userId AND p.excused_at IS NULL AND k.id = @id`),
    open: db.prepare('SELECT id, answers, correct, blind FROM assignment_work WHERE task_id = ? AND user_id = ? AND finished_at IS NULL'),
    work: db.prepare('SELECT id, correct, total, blind, void, finished_at AS finishedAt FROM assignment_work WHERE id = ?'),
    numbers: db.prepare('SELECT COALESCE(MAX(number), 0) AS top, SUM(void = 0) AS valid FROM assignment_work WHERE task_id = ? AND user_id = ?'),
    insert: db.prepare('INSERT INTO assignment_work (task_id, user_id, number, total, started_at, updated_at) VALUES (@taskId, @userId, @number, @total, @now, @now)'),
    progress: db.prepare('UPDATE assignment_work SET score = @done, updated_at = @now WHERE task_id = @taskId AND user_id = @userId AND finished_at IS NULL'),
    picks: db.prepare('SELECT picks FROM assignment_people WHERE assignment_id = ? AND user_id = ?').pluck(),
    answered: db.prepare(`SELECT DISTINCT x.value ->> '$.id' FROM assignment_work w, json_each(w.answers) x WHERE w.user_id = @userId AND x.value ->> '$.id' IN (SELECT value FROM json_each(@ids))
      UNION SELECT x.value ->> '$.by' FROM assignment_people p, json_each(p.fixes) x WHERE p.user_id = @userId AND p.fixes IS NOT NULL AND x.value ->> '$.by' IN (SELECT value FROM json_each(@ids))
      UNION SELECT question_id FROM assignment_answered WHERE user_id = @userId AND question_id IN (SELECT value FROM json_each(@ids))`).pluck(),
    setPicks: db.prepare('UPDATE assignment_people SET picks = ? WHERE assignment_id = ? AND user_id = ?'),
  };
  const attempts = createAttempts(ctx, { table: 'assignment_work', key: 'task_id', ref: 'workId', valid: 'void = 0', load, isBlind: (entry, q) => isBlind(entry, charsOf(q)) });
  /** El Puzzle (lib/crosswordContent.js) de una parada: el del mapa o el de su palabra secreta, con esas pistas. null si ya no está. LLEVA LA SOLUCIÓN. */
  function puzzleOf({ id, content }, level) {
    const found = content.boards ? openMessage(null, content.boards[level] ?? content.boards.easy ?? content.boards.hard, { id: `t-${id}` }) : ctx.services.crosswordContent?.get(content.puzzle);
    return found ? { ...found, id: `t-${id}`, kind: 'task' } : null;
  }
  const gradeOf = (row, userId) => row.grade ?? ctx.services.users.getById(userId)?.grade ?? 3;

  /** La parada, si esa persona puede llegar a ella; si no, el mismo 404 que un número inventado. `leaving`: o si ya no está en la clase, pero la tiene abierta. */
  function taskFor(userId, taskId, { leaving = false } = {}) {
    const row = sql.task.get({ userId, id: taskId, now: ctx.now() }) ?? (leaving ? sql.left.get({ userId, id: taskId, now: ctx.now() }) : undefined);
    if (!row) throw errors.notFound(NOT_FOUND_MESSAGE);
    return { ...row, config: parseJson(row.config, {}), content: parseJson(row.content, {}), picks: parseJson(row.picks, {})?.[row.id] ?? null };
  }

  /** Sus preguntas u operaciones, enteras y en su orden, con `d` = lo que se paga. Una clave sin texto (no debería pasar) no sale. */
  function itemsOf(row) {
    const { content, picks, pay } = row;
    if (row.kind === 'calc') return (picks?.ops ?? content.ops ?? []).map((op, i) => calcQuestion(`calc:${row.id}:${i + 1}`, op, pay));
    if (row.kind === 'crossword') return [];
    const keys = picks?.keys ?? content.fixed ?? [], texts = parts.texts.read(keys);
    return keys.map((key) => texts.get(key)).filter(Boolean).map((q) => ({ ...q, d: pay }));
  }

  /** Orden de la partida: las cuentas llevan su rampa y las elegidas para esa persona, el suyo; las comunes, barajadas y sin dos de formato nuevo seguidas. Repetir, siempre barajadas. */
  function orderOf(row, questions, repeating) {
    if (!repeating && (row.kind === 'calc' || row.picks?.keys)) return questions.map((q) => q.id);
    const rule = ctx.services.questions.mixOf([...new Set(questions.map((q) => q.packId))]);
    return rule.spread(createRng().shuffle(questions).map(({ id, t, snd }) => ({ id, t, snd }))).map(({ id }) => id);
  }

  const infoOf = (row) => ({ kind: 'assignment', id: row.assignmentId, assignmentId: row.assignmentId, taskId: row.id, title: row.title, label: row.config.label, stop: row.kind, pos: row.place, stops: row.stops });
  const refusals = (userId, row) => ({
    closed: () => reasonError('assignment_closed', 'Tu profe ya ha cerrado estos deberes. Lo que hiciste está guardado.'),
    done: () => reasonError('assignment_done', '¡Esta parada ya está hecha!'),
    // Lo que le quedaba ya no existe: la parada acaba con lo que tenía contestado y no le cierra el paso a nada
    gone() {
      const open = sql.open.get(row.id, userId), answers = parseJson(open?.answers, []);
      if (answers.length) parts.finish.settle(userId, row.id, { correct: open.correct, total: answers.length, blind: open.blind });
      return reasonError('assignment_gone', 'Lo que quedaba de esta parada ya no está. Puedes seguir con las demás.');
    },
  });

  function load(userId, taskId) {
    const row = taskFor(userId, taskId);
    if (row.kind === 'crossword') throw errors.validation('Esa parada es un crucigrama.', { field: 'taskId' });
    const questions = itemsOf(row), packs = (row.config.packs ?? []).map(({ id }) => id);
    return {
      id: row.id, packIds: row.kind === 'calc' ? [CALC_PACK] : packs.length ? packs : [...new Set(questions.map((q) => q.packId))].sort(), difficulty: row.pay, questions,
      order: (repeating) => orderOf(row, questions, repeating), closed: row.closedAt !== null, repeatable: row.repeatable === 1, info: infoOf(row), refusals: refusals(userId, row),
    };
  }

  /** Lo contestado hasta ahora en el trabajo de esa partida, contado de la partida: vale aunque la fila ya no exista. @returns {{ correct, total, blind }} */
  function closeSegment({ homework, answers, frozen }) {
    const row = sql.work.get(homework.workId);
    const blind = row?.blind ?? answers.filter((entry) => isBlind(entry, charsOf(frozen[entry.id] ?? {}))).length;
    return { correct: homework.correctBefore + answers.filter((entry) => entry.correct).length, total: homework.answeredBefore + answers.length, blind };
  }

  const isVoid = ({ homework }) => !homework.review && sql.work.get(homework.workId)?.void === 1;

  /** Lo que valen `n` aciertos: las preguntas, como en una partida; las cuentas, un tercio, redondeando el TOTAL de la parada (por eso se restan los de antes). */
  function answerPrize(homework, difficulty, correct) {
    const { mult } = DIFFICULTIES[difficulty], { stop, correctBefore: before } = homework;
    if (stop !== 'calc') return { coins: correct * Math.round(ECONOMY.coinsPerCorrect * mult), xp: correct * Math.round(ECONOMY.xpPerCorrect * mult) };
    const part = (each) => Math.round((before + correct) * each * mult) - Math.round(before * each * mult);
    return { coins: part(ASSIGNMENTS.calcCoins), xp: part(ASSIGNMENTS.calcXp) };
  }

  /**
   * Da lo contestado y dice cuánto ha sido de verdad: las monedas, con el tope del día ya mirado y sin las que traiga una subida de nivel.
   * La experiencia también tiene un tope al día, muy por encima de unos deberes largos: nadie sube veinte niveles en una tarde a base de deberes (§9.2).
   * @param {{ coins?: number, xp?: number }} what @param {string} reason @returns {{ coins: number, xp: number, rewards: object }}
   */
  function pay(userId, { coins = 0, xp: earned = 0 }, reason) {
    const { users } = ctx.services, day = gameDay(ctx.now()), saved = users.getData(userId, XP_KEY, null), today = saved?.day >= day && saved.day <= addDays(day, 2) ? saved : { day, xp: 0 };
    const xp = Math.min(earned, Math.max(0, ASSIGNMENTS.xpPerDay - today.xp));
    if (xp) users.setData(userId, XP_KEY, { day: today.day, xp: today.xp + xp });
    const paid = ctx.services.rewards.grant(userId, { coins }, { reason, gameCoins: true });
    return { coins: paid.coins, xp, rewards: mergeRewards(paid, ctx.services.rewards.grant(userId, { xp }, { reason })) };
  }

  return {
    pay,
    /** gameSetup(userId, taskId) → lo mismo que homework.gameSetup, con `kind: 'assignment'`, workId, assignmentId y taskId */
    gameSetup: attempts.gameSetup,
    /** saveAnswer(state, entry) → void. Dentro de la transacción de la jugada */
    saveAnswer: (state, entry) => (state.homework.review ? parts.review.saveFix(state, entry) : attempts.saveAnswer(state, entry)),
    closeSegment,

    /**
     * Apunta una respuesta donde toca (en vez de activity.recordAnswer). `real` va a las estadísticas y `pay` a todo lo demás; las cuentas, a Clásicos; las palabras,
     * a ningún sitio; y las contestadas sin tiempo de leerlas, tampoco. @param {object} base lo que games.js le pasaría a recordAnswer @returns {{ cleared, rewards }}
     */
    record(state, q, entry, base) {
      const { activity } = ctx.services, { review, items } = state.homework, item = review ? items[entry.id] : null;
      if (isFast({ ...entry, id: q.op ? 'calc:' : entry.id }, charsOf(q))) return { cleared: false, rewards: emptyRewards() };
      if (q.op) {
        parts.calc.note(state.userId, q.op, { ok: entry.correct, ms: entry.ms });
        return activity.recordAnswer({ ...base, difficulty: q.d, stats: false });
      }
      if (item && !item.question) return { cleared: false, rewards: emptyRewards() };
      return activity.recordAnswer({ ...base, questionId: item?.question ?? q.id, difficulty: q.real ?? q.d, shownDifficulty: q.d });
    },

    /**
     * Cierra una partida de este modo (la llama games.js en vez de lo suyo). Los aciertos se cobran en cada tramo; terminar la parada, el cofre, los puntos de la semana y
     * el historial, una vez y con los datos del intento entero. Repetir no da nada. @returns {{ rewards: object, finish: object, finished: boolean, perfect: boolean }}
     */
    settle(state, stats, earnings) {
      const { userId, homework, difficulty } = state, reason = 'game:homework';
      earnings.homeworkCoins = 0;
      const shown = (finish, got) => ({ ...finish, coins: got.coins, xp: got.xp });
      if (homework.review) {
        const got = pay(userId, { xp: stats.correct * ASSIGNMENTS.fixXp }, reason), out = parts.review.closeReview(state, stats);
        earnings.answerXp = got.xp;
        return { rewards: mergeRewards(got.rewards, out.rewards), finish: shown(out.finish, got), finished: stats.completed, perfect: false };
      }
      const segment = closeSegment(state), finished = stats.completed && segment.total > 0 && segment.total >= homework.totalQuestions, voided = isVoid(state);
      const pays = homework.rewarded && !voided, prize = pays ? answerPrize(homework, difficulty, stats.correct) : { coins: 0, xp: 0 }, stop = pays && finished ? ASSIGNMENTS.stopXp : 0;
      Object.assign(earnings, { answerCoins: prize.coins, answerXp: prize.xp, completionXp: stop });
      const got = pay(userId, { coins: prize.coins, xp: prize.xp + stop }, reason);
      if (!finished || voided) {
        const now = parts.finish.stateOf(userId, homework.assignmentId);
        return { rewards: got.rewards, finish: shown(parts.finish.finishView(homework.assignmentId, now, { right: segment.correct, total: segment.total }), got), finished: false, perfect: false };
      }
      const closed = parts.finish.settle(userId, homework.taskId, segment);
      const perfect = segment.correct === segment.total && segment.total >= SOLO_RULES.perfectMinAnswers;
      let total = mergeRewards(got.rewards, closed.rewards);
      earnings.homeworkCoins = closed.finish.bonus;
      if (homework.rewarded) {
        const score = homework.scoreBefore + stats.score;
        const game = ctx.services.activity.recordGame({
          userId, mode: 'homework', online: false, packIds: state.packIds, difficulty, correct: segment.correct, total: segment.total, score, maxStreak: stats.maxStreak, perfect,
          weeklyPoints: Math.min(score, SOLO_RULES.maxWeeklyPointsPerGame), coins: total.coins, xp: total.xp, durationMs: stats.durationMs,
          meta: { gameId: state.id, assignmentId: homework.assignmentId, taskId: homework.taskId },
        });
        total = mergeRewards(total, game.rewards);
      }
      return { rewards: total, finish: shown(closed.finish, got), finished: true, perfect };
    },
    /** `game.assignment` */
    positionOf(state) {
      const { homework, index } = state;
      if (!homework.review) return playingView(homework, { answered: homework.answeredBefore + index, total: homework.totalQuestions });
      const { info, review } = parts.review.positionOf(state);
      return playingView(info, { answered: index, total: homework.totalQuestions, review });
    },
    /** Lo que enseña los pasos de una cuenta fallada: { steps } o nada. */
    stepsFor: (q, correct) => (q?.op && !correct ? { steps: parts.calc.stepsOf(q.op) } : {}),
    /** ¿Le han puesto «Que los haga otra vez» con esta partida abierta? Se cierra sin contar. Si la fila no está (deberes borrados), la partida sigue. */
    isVoid,
    taskFor, itemsOf, infoOf, puzzleOf,
    /**
     * Para el Repaso de siempre: de esas preguntas, las que esa persona contestó en unos deberes nuevos o en su repaso. Ahí se juegan como si fueran de la dificultad de su curso y sin
     * decir cuál es: la de verdad contaría si le van más fáciles o más difíciles que al resto (§3.3). Si los deberes se han borrado, sigue igual (assignment_answered). @returns {Record<string, object>} copias para `state.frozen`
     */
    hushed(userId, questions) {
      const mine = new Set(sql.answered.all({ userId, ids: JSON.stringify(questions.map((q) => q.id)) })), d = gradeToDifficulty(ctx.services.users.getById(userId)?.grade ?? 3);
      return Object.fromEntries(questions.filter((q) => mine.has(q.id)).map((q) => [q.id, { ...q, d, real: q.d, hushed: true }]));
    },
    /** ¿No le queda nada que se pueda contestar? (los sonidos o los mapas de lo que le falta ya no existen) */
    nothingLeft(userId, taskId) {
      let row;
      try { row = taskFor(userId, taskId); } catch { return false; }
      const done = new Set(parseJson(sql.open.get(taskId, userId)?.answers, []).map(({ id }) => id)), { sounds, maps } = ctx.services;
      return itemsOf(row).filter((q) => !done.has(q.id)).every((q) => sounds.isGone(q) || maps.isGone(q));
    },

    // ───────── crucigrama ─────────

    /**
     * crosswordOf(userId, taskId): lo que hace falta para abrirlo o seguirlo. Quien ha salido de la clase con él abierto lo puede acabar.
     * @returns {{ puzzle: object|null, clues: 'easy'|'hard', tier: number, work: { id: number }|null, started: boolean, repeatable: boolean, closed: boolean, secret: boolean, assignment: object }}
     *   puzzle: el Puzzle entero, CON LA SOLUCIÓN (null si ya no está) · clues: las que le tocan, que no cambian desde que lo abre por primera vez
     */
    crosswordOf(userId, taskId) {
      const row = taskFor(userId, taskId, { leaving: true });
      if (row.kind !== 'crossword') throw errors.notFound(NOT_FOUND_MESSAGE);
      const { valid } = sql.numbers.get(taskId, userId), user = ctx.services.users.getById(userId), wanted = row.content.clues ?? 'auto';
      const clues = row.picks?.board ?? (wanted === 'auto' ? clueLevel(user.grade, user.settings.crosswordClues) : wanted);
      return {
        puzzle: puzzleOf(row, clues), clues, tier: tierOf(gradeOf(row, userId)), work: sql.open.get(taskId, userId) ?? null, started: valid > 0,
        repeatable: row.repeatable === 1, closed: row.closedAt !== null, secret: Boolean((row.content.boards?.easy ?? row.content.boards?.hard)?.s), assignment: infoOf(row),
      };
    },
    /** openCrossword(userId, taskId) → { workId, first }: la fila del trabajo nace al ABRIR, en la transacción de la partida. `board`: con qué pistas, que ya no cambian */
    openCrossword(userId, taskId, { assignmentId, total, board }) {
      const { top, valid } = sql.numbers.get(taskId, userId);
      const workId = sql.open.get(taskId, userId)?.id ?? Number(sql.insert.run({ taskId, userId, number: top + 1, total, now: ctx.now() }).lastInsertRowid);
      const picks = parseJson(sql.picks.get(assignmentId, userId), {}) ?? {};
      if (picks[taskId]?.board !== board) sql.setPicks.run(JSON.stringify({ ...picks, [taskId]: { ...picks[taskId], board } }), assignmentId, userId);
      return { workId, first: !valid };
    },
    /** Cuántas palabras lleva: lo que se enciende bajo la isla. Se guarda en `score`, que en un crucigrama no se usa para otra cosa. */
    crosswordProgress: (userId, taskId, done) => { sql.progress.run({ taskId, userId, done, now: ctx.now() }); },
  };
}
