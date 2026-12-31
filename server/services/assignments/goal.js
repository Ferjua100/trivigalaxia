// El globo de la clase (docs/DEBERES.md §11): se llena con quienes terminan, tarde o a tiempo, y vuela entre todos.
//
// Se mira UNA vez al día, pasada la medianoche y con lo terminado hasta esa noche: si cambiara al momento se vería quién acaba de terminar.
// Nunca baja, no enseña ningún número y sale uno por clase. Con menos de 8 personas no hay: se sabría quién falta.
import { ASSIGNMENTS, stageOf } from '../../../shared/assignments.js';
import { addDays, gameDay, msUntilNextGameDay, weekStart } from '../../lib/dates.js';

const REASON = 'homework:globe';                                                            // el motivo del pago y, en sus datos, { week, count }: los de esa semana

/** El momento en que empezó ese día en España. @param {string} day 'AAAA-MM-DD' */
export function startOf(day) {
  const before = Date.parse(`${addDays(day, -1)}T12:00:00Z`);
  return before + msUntilNextGameDay(before);
}
/** Cuántos hacen falta con quienes quedan: la meta que se fijó al mandar solo puede bajar, y solo si alguien se va. */
export const needNow = (need, people) => Math.min(need, Math.max(1, Math.ceil(people * ASSIGNMENTS.goalShare)));

export function createGoal(ctx) {
  const { db } = ctx;
  // Tandas con globo: encendido, con meta fijada y para toda la clase (la entera, o unos y después los demás), ya a la vista.
  const LIVE = `FROM assignment_batches b WHERE b.goal = 1 AND b.goal_need IS NOT NULL
    AND (EXISTS (SELECT 1 FROM assignments a WHERE a.batch_id = b.id AND a.audience = 'class' AND a.visible_at <= @now)
      OR (EXISTS (SELECT 1 FROM assignments a WHERE a.batch_id = b.id AND a.audience = 'some' AND a.visible_at <= @now)
        AND EXISTS (SELECT 1 FROM assignments a WHERE a.batch_id = b.id AND a.audience = 'rest' AND a.visible_at <= @now)))
    AND (SELECT MAX(a.due_day) FROM assignments a WHERE a.batch_id = b.id) >= @oldest`;
  // Quienes siguen en la clase y cuentan
  const LEFT = `(SELECT COUNT(DISTINCT p.user_id) FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id AND p.excused_at IS NULL
    JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id WHERE a.batch_id = b.id)`;
  const sql = {
    due: db.prepare(`SELECT b.id, b.group_id AS groupId, b.goal_need AS need, b.goal_stage AS stage, ${LEFT} AS people,
        (SELECT COUNT(DISTINCT p.user_id) FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id AND p.excused_at IS NULL WHERE a.batch_id = b.id AND p.finished_at < @midnight) AS done
      ${LIVE} AND b.goal_at IS NULL AND (b.goal_day IS NULL OR b.goal_day < @day) ORDER BY b.id`),
    look: db.prepare('UPDATE assignment_batches SET goal_day = @day, goal_need = @need, goal_stage = MAX(goal_stage, @stage) WHERE id = @id'),
    fly: db.prepare('UPDATE assignment_batches SET goal_at = @now WHERE id = @id AND goal_at IS NULL'),
    // El premio es para toda la tanda, también para quien «no le hace falta»
    unpaid: db.prepare(`SELECT p.assignment_id AS assignmentId, p.user_id AS userId FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id AND p.goal_at IS NULL
      JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id WHERE a.batch_id = ?`),
    paid: db.prepare('UPDATE assignment_people SET goal_at = @at WHERE assignment_id = @assignmentId AND user_id = @userId'),
    groupsOf: db.prepare(`SELECT g.id AS groupId, g.name AS groupName FROM class_group_members m JOIN class_groups g ON g.id = m.group_id
      JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 WHERE m.user_id = ? ORDER BY g.name, g.id`),
    waiting: db.prepare(`SELECT b.goal_stage AS stage, ${LEFT} AS people ${LIVE} AND b.group_id = @groupId AND b.goal_at IS NULL ORDER BY b.id`),
    flown: db.prepare('SELECT COUNT(*) AS n, MAX(goal_at) AS lastAt FROM assignment_batches WHERE group_id = ? AND goal_at IS NOT NULL'),
  };
  const isOn = () => ctx.services.control.isGlobeOn();                                       // apagado en el panel: ni se mira ni se ve (§11.1)
  const range = (day) => ({ now: ctx.now(), oldest: addDays(day, -ASSIGNMENTS.goalLookDays) });

  function reward(batchId, day) {
    const now = ctx.now(), week = weekStart(day), { users } = ctx.services;
    for (const { assignmentId, userId } of sql.unpaid.all(batchId)) {
      // Cuántos lleva esta semana lo guarda cada cual: borrar los deberes no hace que se cobren más
      const saved = users.getData(userId, REASON, null), { count } = saved?.week >= week ? saved : { count: 0 }, pays = count < ASSIGNMENTS.goalCoinsPerWeek;
      sql.paid.run({ at: pays ? now : 0, assignmentId, userId });
      ctx.services.emotes?.earned(userId, 'globo');        // aunque esta semana ya no haya más monedas
      if (!pays) continue;
      users.setData(userId, REASON, { week: saved?.week >= week ? saved.week : week, count: count + 1 });
      ctx.services.rewards.grant(userId, { coins: ASSIGNMENTS.goalCoins }, { reason: REASON }); // no es dinero de jugar: no gasta el tope del día
    }
  }

  /** tick(day) → void: la llama plans.tick() cada poco; cada globo se mira una sola vez por día. @param {string} [day] hoy, en España */
  function tick(day = gameDay(ctx.now())) {
    if (!isOn()) return;
    for (const batch of sql.due.all({ ...range(day), day, midnight: startOf(day) })) {
      ctx.tx(() => {
        const need = needNow(batch.need, batch.people), stage = batch.people < ASSIGNMENTS.goalMin ? 0 : stageOf(batch.done, need);
        sql.look.run({ id: batch.id, day, need, stage });
        if (stage === 4 && sql.fly.run({ now: ctx.now(), id: batch.id }).changes) reward(batch.id, day);
      });
    }
  }

  /**
   * El globo que se ve en una clase: el más antiguo que aún no ha volado. El día que vuela se ve volando; después, el siguiente o uno por estrenar.
   * null = en esa clase no hay (y no se dice por qué).
   */
  function ofGroup(groupId) {
    if (!isOn()) return null;
    const today = gameDay(ctx.now()), { n: flown, lastAt } = sql.flown.get(groupId);
    if (flown && gameDay(lastAt) === today) return { stage: 4, flown };
    const next = sql.waiting.all({ ...range(today), groupId }).find((batch) => batch.people >= ASSIGNMENTS.goalMin);
    return next || flown ? { stage: Math.min(3, next?.stage ?? 0), flown } : null;
  }

  return {
    tick,
    /** globesOf(userId) → [{ groupId, groupName, stage, flown }]: uno por clase. Va por la CLASE: quien no tiene esos deberes ve lo mismo */
    globesOf: (userId) => (isOn() ? sql.groupsOf.all(userId) : []).map((group) => ({ ...group, ...ofGroup(group.groupId) })).filter((globe) => globe.stage !== undefined),
    /** forTeacher(groupId) → { stage, flown } | null */
    forTeacher: ofGroup,
  };
}
