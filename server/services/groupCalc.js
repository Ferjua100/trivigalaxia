// «Cálculo mental» de «Mis clases» (docs/CLASICOS.md §13): qué operaciones salen y cuáles no, en la clase y en cada alumno. Sale de calc_* (lo que se
// contesta jugando a los clásicos con cálculo; repasar no cuenta) y va aparte de las preguntas del Trivial (groupProgress.js), con sus mismos permisos.
//
// Siempre desde que entró en la clase. Lo de cada tipo respeta el periodo pedido. La tabla de multiplicar y las que se resisten se guardan sin días: son
// de siempre, y se cuentan las casillas y las operaciones que ha vuelto a hacer (o a fallar) después de entrar.
import { SKILLS } from '../../shared/clasicos/calculo.js';
import { addDays, gameDay } from '../lib/dates.js';

const ALWAYS = '0000-00-00';
const HARD_SHOWN = 5;

/** @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx */
export default function createGroupCalcService(ctx) {
  const { db } = ctx;
  const ONE = '(@userId IS NULL OR m.user_id = @userId)';
  const sql = {
    skills: db.prepare(`SELECT s.user_id AS userId, s.skill, s.level, SUM(s.answers) AS answers, SUM(s.correct) AS correct, SUM(s.timeouts) AS timeouts
      FROM class_group_members m JOIN calc_stats s ON s.user_id = m.user_id AND s.day >= MAX(m.joined_day, @from) WHERE m.group_id = @groupId AND ${ONE} GROUP BY s.user_id, s.skill, s.level ORDER BY s.level`),
    facts: db.prepare(`SELECT f.fact, f.answers, f.correct, f.recent FROM class_group_members m JOIN calc_facts f ON f.user_id = m.user_id AND f.last_at >= m.joined_at WHERE m.group_id = @groupId AND ${ONE}`),
    // de cada operación, a cuántos se les resiste ahora; entre las iguales, la más fallada
    hard: db.prepare(`SELECT json_extract(r.op, '$.text') AS text, json_extract(r.op, '$.result') AS result, COUNT(*) AS people
      FROM class_group_members m JOIN calc_resisted r ON r.user_id = m.user_id AND r.last_at >= m.joined_at WHERE m.group_id = @groupId AND ${ONE} AND json_valid(r.op)
      GROUP BY r.key ORDER BY people DESC, SUM(r.misses) DESC, r.key LIMIT ${HARD_SHOWN}`),
    joinedAt: db.prepare('SELECT joined_at FROM class_group_members WHERE group_id = ? AND user_id = ?').pluck(),
    since: db.prepare('SELECT key FROM calc_resisted WHERE user_id = ? AND last_at >= ?').pluck(),
  };
  const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
  const line = (rows) => ({ answers: sum(rows, 'answers'), correct: sum(rows, 'correct'), timeouts: sum(rows, 'timeouts') });

  function read(groupId, days, userId = null) {
    const from = days === 'all' ? null : addDays(gameDay(ctx.now()), 1 - days), where = { groupId, userId };
    const rows = sql.skills.all({ ...where, from: from ?? ALWAYS }), facts = {};
    for (const { fact, answers, correct, recent } of sql.facts.all(where)) {
      const all = (facts[fact] ??= { answers: 0, correct: 0, recent: 0, recentRight: 0 });
      all.answers += answers;
      all.correct += correct;
      all.recent += recent.length;
      all.recentRight += [...recent].filter((x) => x === '1').length;
    }
    const skills = Object.entries(SKILLS).flatMap(([id, name]) => {
      const mine = rows.filter((row) => row.skill === id);
      return mine.length ? [{ id, name, ...line(mine), levels: [...new Set(mine.map((row) => row.level))].map((level) => ({ level, ...line(mine.filter((row) => row.level === level)) })) }] : [];
    });
    return { rows, view: { days, from, skills, facts, hard: sql.hard.all(where) } };
  }
  /** Una persona: su curso, el que ha elegido (`base`) y el que le sale ahora (`level`); null si aún no ha jugado con el curso que tiene. */
  function person(member, rows) {
    const track = ctx.services.classics.trackOf(member.userId, member.grade), { answers, correct } = line(rows);
    return { id: member.userId, name: member.alias || member.username, answers, correct, grade: member.grade, base: track?.base ?? null, level: track?.level ?? null };
  }

  /** La clase entera; las personas, por orden de lista: ni se ordenan ni se comparan. */
  function group(teacherId, groupId, days) {
    const { groups } = ctx.services;
    groups.requireOwned(teacherId, groupId);
    const { rows, view } = read(groupId, days);
    return { ...view, members: groups.members(groupId).map((member) => person(member, rows.filter((row) => row.userId === member.userId))) };
  }
  /** Lo mismo, de una persona, y las que se le resisten. */
  function student(teacherId, groupId, userId, days) {
    const { groups, classics } = ctx.services;
    groups.requireOwned(teacherId, groupId);
    const member = groups.requireMember(groupId, userId), { rows, view } = read(groupId, days, userId);
    const mine = new Set(sql.since.all(userId, sql.joinedAt.get(groupId, userId)));
    return { ...view, members: [person(member, rows)], resisted: classics.resistedOf(userId).filter(({ key }) => mine.has(key)) };
  }

  return { group, student };
}
