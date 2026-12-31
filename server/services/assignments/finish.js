// Por dónde va cada persona, acabar una parada y dar el cofre, una sola vez (docs/DEBERES.md §8.4 y §9).
//
// El cofre es por TERMINAR: ni aciertos, ni fecha, ni repaso. `people.chest` dice qué se ha dado: '' aún nada · look espera a que mire unas
// falladas con calma · wood el cofre · coins 30 monedas (hoy ya hubo cofre) · none tope del día. De look siempre se sale con premio: al
// mirarlas, al cerrar los deberes o si no queda ninguna que enseñar.
import { ASSIGNMENTS, isBlindStop } from '../../../shared/assignments.js';
import { parseJson } from '../../db/index.js';
import { gameDay } from '../../lib/dates.js';
import { emptyRewards, mergeRewards } from '../rewards.js';
import { createAttempts } from '../groups/attempts.js';
import { firstTrySql } from './common.js';

const GONE_KEEP = { ms: 5 * 60_000, max: 4000 };
const GIVEN = new Set(['wood', 'coins', 'none']);

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear: aún pueden faltar. */
export function createFinish(ctx, parts) {
  const { db } = ctx, { takeBonus } = createAttempts(ctx);
  const sql = {
    // Una fila por parada: su primer intento que vale (`number` más bajo con void = 0) y el que tenga abierto. No lee content, answers ni picks,
    // salvo contar las contestadas del abierto.
    stops: db.prepare(`SELECT k.assignment_id AS assignmentId, k.id, k.pos, k.kind, k.total, k.config, f.id AS workId, ${firstTrySql('f')} AS right, f.total - f.correct AS missed, f.total AS worked, f.blind, f.finished_at AS finishedAt,
        o.id AS openId, o.number AS openNumber, o.updated_at AS openAt, CASE WHEN k.kind = 'crossword' THEN o.score ELSE json_array_length(o.answers) END AS answered,
        (SELECT MAX(updated_at) FROM assignment_work w WHERE w.task_id = k.id AND w.user_id = @userId AND w.void = 0) AS lastAt,
        EXISTS (SELECT 1 FROM assignment_work w WHERE w.task_id = k.id AND w.user_id = @userId AND w.void = 1) AS voided
      FROM assignment_tasks k
      LEFT JOIN assignment_work f ON f.id = (SELECT id FROM assignment_work w WHERE w.task_id = k.id AND w.user_id = @userId AND w.void = 0 ORDER BY number LIMIT 1)
      LEFT JOIN assignment_work o ON o.task_id = k.id AND o.user_id = @userId AND o.finished_at IS NULL
      WHERE k.assignment_id IN (SELECT value FROM json_each(@ids)) ORDER BY k.assignment_id, k.pos, k.id`),
    person: db.prepare(`SELECT p.finished_at AS finishedAt, p.chest, p.fixes, p.excused_at AS excusedAt, COALESCE(p.due_day, a.due_day) AS dueDay, a.fixes AS fixable, a.closed_at AS closedAt,
        a.repeatable, a.group_id AS groupId, COALESCE(g.grade, u.grade) AS grade
      FROM assignment_people p JOIN assignments a ON a.id = p.assignment_id JOIN class_groups g ON g.id = a.group_id JOIN users u ON u.id = p.user_id
      WHERE p.assignment_id = ? AND p.user_id = ?`),
    taskOf: db.prepare('SELECT assignment_id FROM assignment_tasks WHERE id = ?').pluck(),
    open: db.prepare('SELECT id, number FROM assignment_work WHERE task_id = ? AND user_id = ? AND finished_at IS NULL'),
    first: db.prepare('SELECT MIN(number) FROM assignment_work WHERE task_id = ? AND user_id = ? AND void = 0').pluck(),
    close: db.prepare('UPDATE assignment_work SET finished_at = @now, updated_at = @now, correct = @correct, total = @total, blind = @blind, late = @late, result = @result WHERE id = @id AND finished_at IS NULL'),
    done: db.prepare('UPDATE assignment_people SET finished_at = @now, late = @late WHERE assignment_id = @id AND user_id = @userId AND finished_at IS NULL'),
    setChest: db.prepare('UPDATE assignment_people SET chest = @chest WHERE assignment_id = @id AND user_id = @userId'),
    waiting: db.prepare("SELECT user_id FROM assignment_people WHERE assignment_id = ? AND chest = 'look'").pluck(),
    content: db.prepare('SELECT content FROM assignment_tasks WHERE id = ?').pluck(),
  };

  // ───────── lo que ya no se puede hacer ─────────
  const goneMemo = new Map();
  /** ¿Se ha quedado sin nada que hacer? (el mapa o los sonidos de lo que le falta ya no existen) Solo se mira de verdad si puede llevar alguno. */
  function isGone(row, userId) {
    const config = row.config;
    if (row.kind === 'calc') return false;
    const mayGo = row.kind === 'crossword' || config.withSounds || !config.packs?.length || config.packs.some(({ id }) => !ctx.services.packs.get(id) || ctx.services.packs.get(id).maps);
    if (!mayGo) return false;
    const key = `${row.id}:${row.kind === 'crossword' ? '' : `${userId}:${row.answered ?? 0}`}`, now = ctx.now(), kept = goneMemo.get(key);
    if (kept && now - kept.at < GONE_KEEP.ms && now >= kept.at) return kept.gone;
    const gone = row.kind === 'crossword' ? crosswordGone(row.id) : parts.play.nothingLeft(userId, row.id);
    if (goneMemo.size >= GONE_KEEP.max) goneMemo.clear();
    goneMemo.set(key, { at: now, gone });
    return gone;
  }
  function crosswordGone(taskId) {
    return parts.play.puzzleOf({ id: taskId, content: parseJson(sql.content.get(taskId), {}) }, 'easy') === null;
  }

  /**
   * Las paradas de unos deberes para esa persona, en orden.
   * @param {number[]} ids
   * @returns {Map<number, Array<{ id, pos, kind, total, config, status: 'todo'|'half'|'done', answered, right: number|null, missed, blind, lastAt, voided, gone, openId }>>} pos, desde 1. `right`: a la primera. `missed`: las que se repasan (de un crucigrama, solo las que enseñó Lumi)
   */
  function stopsOf(userId, ids) {
    const out = new Map(ids.map((id) => [id, []]));
    for (const row of sql.stops.all({ userId, ids: JSON.stringify(ids) })) {
      const config = parseJson(row.config, {}), done = row.finishedAt !== null, stops = out.get(row.assignmentId);
      const stop = {
        id: row.id, pos: stops.length + 1, kind: row.kind, total: done ? row.worked : row.total, config, status: done ? 'done' : row.openId === null ? 'todo' : 'half', missed: done ? row.missed : 0,
        answered: done ? row.worked : row.answered ?? 0, right: done ? row.right : null, blind: done ? row.blind : 0, lastAt: row.lastAt, voided: row.voided === 1, openId: row.openId,
      };
      stop.gone = !done && isGone(stop, userId);
      stops.push(stop);
    }
    return out;
  }
  const todoOf = (stops) => stops.filter((stop) => stop.status !== 'done' && !stop.gone);
  /** La que brilla: la que tenga a medias o la primera que falte. */
  const nextOf = (stops) => { const todo = todoOf(stops); return todo.find((stop) => stop.status === 'half') ?? todo[0] ?? null; };

  // ───────── repasar: cuántas se le ofrecen ─────────
  const fixMaxOf = (grade) => ASSIGNMENTS.fixMax[grade] ?? ASSIGNMENTS.fixMax[3];
  /** Cuántas puede repasar ahora. Con el cofre en espera, las que le faltan por mirar aunque el docente haya quitado el repaso o los haya cerrado. */
  function canFix(person, stops) {
    if (!stops.length || (person.finishedAt === null && todoOf(stops).length)) return 0;
    const tried = parseJson(person.fixes, []).length, left = stops.reduce((n, stop) => n + stop.missed, 0) - tried;
    if (person.chest === 'look') return Math.max(0, Math.min(ASSIGNMENTS.lookCount - tried, left));
    return person.fixable && person.closedAt === null ? Math.max(0, Math.min(fixMaxOf(person.grade) - tried, left)) : 0;
  }

  // ───────── el cofre ─────────

  /** Da lo que toque por terminar y lo apunta. Llamar DENTRO de una transacción. @returns {{ chest: 'wood'|'coins'|'none', bonus: number, rewards: object }} */
  function deliver(userId, assignmentId) {
    const kind = takeBonus(userId, { chest: true }), chest = kind === 'chest' ? ASSIGNMENTS.chest : kind === 'coins' ? 'coins' : 'none';
    const reason = 'game:homework';
    const rewards = chest === 'none' ? emptyRewards()
      : ctx.services.rewards.grant(userId, chest === 'coins' ? { coins: ASSIGNMENTS.bonusCoins } : { chests: [ASSIGNMENTS.chest] }, { reason, gameCoins: chest === 'coins' });
    sql.setChest.run({ chest, id: assignmentId, userId });
    return { chest, bonus: chest === 'coins' ? rewards.coins : 0, rewards };
  }

  /**
   * Si ya no le falta ninguna parada, los da por terminados y decide el cofre. Una vez: quien llega segundo no encuentra nada que hacer.
   * Llamar DENTRO de una transacción. @returns {{ chest: string|null, bonus: number, rewards: object }}
   */
  function complete(userId, assignmentId, person, stops) {
    const nothing = { chest: null, bonus: 0, rewards: emptyRewards() };
    if (!person || person.excusedAt !== null || person.finishedAt !== null || todoOf(stops).length || !stops.some((stop) => stop.status === 'done')) return nothing;
    const now = ctx.now();
    if (!sql.done.run({ now, late: gameDay(now) > person.dueDay ? 1 : 0, id: assignmentId, userId }).changes) return nothing;
    const emote = mergeRewards(ctx.services.emotes?.earned(userId, 'deberes'));      // el de terminar unos deberes (docs/EMOTES.md §12), también si no hay cofre
    if (GIVEN.has(person.chest)) return { ...nothing, rewards: emote, chest: 'none' };        // se los han vuelto a poner: no hay segundo cofre
    const hurried = person.grade >= ASSIGNMENTS.lookFromGrade && person.closedAt === null && stops.some((stop) => stop.status === 'done' && isBlindStop(stop.blind, stop.total));
    if (hurried && parts.review.toLook(userId, assignmentId) > 0) {
      sql.setChest.run({ chest: 'look', id: assignmentId, userId });
      return { ...nothing, rewards: emote, chest: 'look' };
    }
    const given = deliver(userId, assignmentId);
    return { ...given, rewards: mergeRewards(emote, given.rewards) };
  }

  /** Todo lo que hace falta para montar un Finish (§7.3) de esa persona en esos deberes. */
  function stateOf(userId, assignmentId) {
    const person = sql.person.get(assignmentId, userId) ?? null, stops = person ? stopsOf(userId, [assignmentId]).get(assignmentId) : [];
    return { person, stops };
  }
  /** Finish (§7.3), sin las monedas y la XP de lo contestado: las suma quien las ha dado. */
  function finishView(assignmentId, { person, stops }, { right, total, chest = null, bonus = 0, secret }) {
    const todo = person && person.excusedAt === null ? todoOf(stops) : [], next = person?.closedAt === null ? nextOf(stops) : null;
    return {
      id: assignmentId, right, total, xp: 0, coins: 0, left: todo.length, next: next && todo.length ? { taskId: next.id, kind: next.kind, label: next.config.label } : null,
      done: Boolean(person) && person.finishedAt !== null, chest, bonus, canFix: person ? canFix(person, stops) : 0, ...(secret && { secret }),
    };
  }

  /**
   * Cierra la parada que tenga abierta y, si era la última, los deberes. Llamar DENTRO de la transacción de la jugada: dos toques o dos
   * pestañas dan un solo cofre. Si la parada ya no existe, está anulada o ya estaba cerrada, no toca nada y devuelve lo que se pueda decir.
   * @param {{ correct: number, total: number, result?: object|null, blind?: number, secret?: string }} o
   * @returns {{ finish: object, rewards: object, first: boolean }} first: era su primer intento, el que cuenta
   */
  function settle(userId, taskId, { correct, total, result = null, blind = 0, secret }) {
    return ctx.tx(() => {
      const assignmentId = sql.taskOf.get(taskId) ?? null, row = assignmentId === null ? null : sql.open.get(taskId, userId), shown = { right: result?.rows ? result.rows.filter((one) => !one.told && !one.tries).length : correct, total, secret };
      if (!row) return { finish: finishView(assignmentId, assignmentId === null ? { person: null, stops: [] } : stateOf(userId, assignmentId), shown), rewards: emptyRewards(), first: false };
      const now = ctx.now(), first = sql.first.get(taskId, userId) === row.number, before = sql.person.get(assignmentId, userId);
      sql.close.run({ now, correct, total, blind, late: before && gameDay(now) > before.dueDay ? 1 : 0, result: result && JSON.stringify(result), id: row.id });
      const { person, stops } = stateOf(userId, assignmentId), { chest, bonus, rewards } = first ? complete(userId, assignmentId, person, stops) : { chest: null, bonus: 0, rewards: emptyRewards() };
      return { finish: finishView(assignmentId, chest ? stateOf(userId, assignmentId) : { person, stops }, { ...shown, chest, bonus }), rewards, first };
    });
  }

  return {
    /** finishTask(userId, taskId, { correct, total, result, blind }) → Finish (§7.3) */
    finishTask: (userId, taskId, result) => settle(userId, taskId, result).finish,
    settle, stateOf, stopsOf, todoOf, nextOf, canFix, finishView, fixMaxOf,
    /**
     * Lo que se haya quedado sin nadie que lo cierre: no le falta nada que se pueda hacer (lo que quedaba ya no existe), o el cofre espera y ya no hay
     * ninguna que enseñar. @returns {boolean} si ha cambiado algo
     */
    settleStuck(userId, assignmentId) {
      return ctx.tx(() => {
        const { person, stops } = stateOf(userId, assignmentId);
        if (!person || person.excusedAt !== null) return false;
        if (person.finishedAt === null) return complete(userId, assignmentId, person, stops).chest !== null;
        if (person.chest !== 'look' || (parseJson(person.fixes, []).length < ASSIGNMENTS.lookCount && parts.review.toLook(userId, assignmentId) > 0)) return false;
        deliver(userId, assignmentId);
        return true;
      });
    },
    /** Ya ha mirado las que tenía que mirar: se le da. @returns {{ chest: string|null, bonus: number, rewards: object }} */
    release(userId, assignmentId) {
      return ctx.tx(() => (sql.person.get(assignmentId, userId)?.chest === 'look' ? deliver(userId, assignmentId) : { chest: null, bonus: 0, rewards: emptyRewards() }));
    },
    /** closeWaiting(assignmentId) → void: al cerrar unos deberes, los cofres en espera se entregan */
    closeWaiting(assignmentId) {
      ctx.tx(() => { for (const userId of sql.waiting.all(assignmentId)) deliver(userId, assignmentId); });
    },
  };
}
