// Seguimiento de «Mis clases» (docs/CLASES.md): qué temas lleva mejor y peor la clase y cada alumno.
// Sale de answer_stats (todo lo que juega el alumno, en cualquier modo) y SOLO desde el día en que entró en el grupo.
// Los paquetes de profe salen como un tema más, con su nombre. Al borrar uno, sus estadísticas se van con él.
import { DIFFICULTY_IDS, GROUPS } from '../../shared/constants.js';
import { answerText, rightAnswer } from '../../shared/formats.js';
import { isHands, solutionOf } from '../../shared/hands.js';
import { addDays, gameDay, isoWeek, weekStart } from '../lib/dates.js';
import { tablesToCsv } from './classReports.js';
import { percent } from './groups/common.js';
import { isTap } from './maps.js';

/** Periodos que se pueden pedir. */
export const PROGRESS_DAYS = Object.freeze([7, 30, 'all']);
const WEEKS_SHOWN = 8;
const HARDEST_SHOWN = 10;
const ALWAYS = '0000-00-00'; // «desde siempre»: manda el día de entrada de cada alumno

const line = (answers, correct) => ({ answers, correct, accuracy: percent(correct, answers) });

/** @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx */
export default function createGroupProgressService(ctx) {
  const { db } = ctx;
  // El día de entrada de cada alumno manda siempre: MAX(entrada, inicio del periodo).
  const SINCE = 'FROM class_group_members m JOIN answer_stats s ON s.user_id = m.user_id AND s.day >= MAX(m.joined_day, @from) WHERE m.group_id = @groupId';
  const SUMS = 'SUM(s.answers) AS answers, SUM(s.correct) AS correct';
  const sql = {
    byStudentAndPack: db.prepare(`SELECT s.user_id AS userId, s.pack_id AS packId, ${SUMS} ${SINCE} GROUP BY s.user_id, s.pack_id`),
    ofMember: db.prepare(`SELECT s.pack_id AS packId, s.difficulty AS d, ${SUMS} ${SINCE} AND m.user_id = @userId GROUP BY s.pack_id, s.difficulty`),
    daysOfMember: db.prepare(`SELECT s.day, ${SUMS} ${SINCE} AND m.user_id = @userId GROUP BY s.day`),
    hardest: db.prepare(`SELECT w.question_id AS id, w.wrong_count AS wrongCount FROM class_group_members m
      JOIN wrong_answers w ON w.user_id = m.user_id AND w.last_wrong_at >= m.joined_at
      WHERE m.group_id = @groupId AND m.user_id = @userId ORDER BY w.wrong_count DESC, w.last_wrong_at DESC, w.question_id`),
  };

  const fromOf = (days) => (days === 'all' ? null : addDays(gameDay(ctx.now()), 1 - days));

  /** Suma filas { packId, answers, correct } por tema, del que peor va al que mejor (los de pocas respuestas, al final). */
  function topicsOf(rows) {
    const byPack = new Map();
    for (const row of rows) {
      const topic = byPack.get(row.packId) ?? { answers: 0, correct: 0, users: new Set() };
      topic.answers += row.answers;
      topic.correct += row.correct;
      topic.users.add(row.userId);
      byPack.set(row.packId, topic);
    }
    const topics = [...byPack].map(([packId, topic]) => {
      const pack = ctx.services.packs.get(packId); // null si es un paquete de profe o si el planeta se ha retirado del juego
      const look = pack ? null : ctx.services.customPacks?.lookOf(packId);
      return {
        packId, name: pack?.name ?? look?.name ?? packId, subject: pack?.subject ?? '', custom: Boolean(look),
        ...(look && { emoji: look.emoji, colors: look.colors, style: look.style }),
        ...line(topic.answers, topic.correct), students: topic.users.size, enough: topic.answers >= GROUPS.minAnswersForTopic,
      };
    });
    return topics.sort((a, b) => b.enough - a.enough || a.accuracy - b.accuracy || b.answers - a.answers || a.name.localeCompare(b.name, 'es'));
  }

  /** Seguimiento del grupo entero. Tres consultas, sea cual sea el número de alumnos. */
  function progress(teacherId, groupId, days) {
    const { groups } = ctx.services;
    groups.requireOwned(teacherId, groupId);
    const from = fromOf(days);
    const rows = sql.byStudentAndPack.all({ groupId, from: from ?? ALWAYS });
    const byStudent = new Map();
    for (const row of rows) {
      if (!byStudent.has(row.userId)) byStudent.set(row.userId, []);
      byStudent.get(row.userId).push(row);
    }
    const newOnes = ctx.services.assignments.parts.report.countsOf(groupId);   // los deberes nuevos (docs/DEBERES.md §7), aparte de los de siempre
    const students = groups.members(groupId).map((member) => {
      const mine = byStudent.get(member.userId) ?? [];
      return {
        userId: member.userId, username: member.username, alias: member.alias, avatar: member.avatar, level: member.level,
        ...line(mine.reduce((n, r) => n + r.answers, 0), mine.reduce((n, r) => n + r.correct, 0)),
        homeworkDone: member.homework.done,
        homeworkTotal: member.homework.total,
        assignments: newOnes.get(member.userId) ?? { done: 0, total: 0 },
        topics: Object.fromEntries(mine.map((r) => [r.packId, line(r.answers, r.correct)])),
      };
    });
    return {
      days,
      from,
      totals: {
        ...line(students.reduce((n, s) => n + s.answers, 0), students.reduce((n, s) => n + s.correct, 0)),
        activeStudents: students.filter((s) => s.answers > 0).length,
        memberCount: students.length,
      },
      topics: topicsOf(rows),
      students,
    };
  }

  function progressCsv(teacherId, groupId, days) {
    const { topics, students } = progress(teacherId, groupId, days);
    const byStudent = [
      ['Alumno', 'Nombre en clase', 'Respuestas', 'Aciertos', '% de acierto', 'Deberes hechos', 'Deberes mandados', ...topics.map((t) => `${t.name} (%)`)],
      ...students.map((s) => [s.username, s.alias, s.answers, s.correct, s.accuracy, s.homeworkDone + s.assignments.done, s.homeworkTotal + s.assignments.total, ...topics.map((t) => s.topics[t.packId]?.accuracy)]),
    ];
    const byTopic = [
      ['Tema', 'Asignatura', '% de acierto', 'Aciertos', 'Respuestas', 'Alumnos'],
      ...topics.map((t) => [t.name, t.custom ? 'Paquete del profe' : t.subject, t.accuracy, t.correct, t.answers, t.students]),
    ];
    return { filename: `seguimiento-clase-${groupId}${days === 'all' ? '' : `-${days}-dias`}.csv`, body: tablesToCsv([byStudent, byTopic]) };
  }

  /** Últimas semanas (lunes a domingo), de la más antigua a la actual; las vacías, a cero. */
  function weeksOf(groupId, userId) {
    const first = addDays(weekStart(gameDay(ctx.now())), -7 * (WEEKS_SHOWN - 1));
    const weeks = Array.from({ length: WEEKS_SHOWN }, (_, i) => ({ from: addDays(first, 7 * i), answers: 0, correct: 0 }));
    const byMonday = new Map(weeks.map((week) => [week.from, week]));
    for (const row of sql.daysOfMember.all({ groupId, userId, from: first })) {
      const week = byMonday.get(weekStart(row.day));
      if (!week) continue;
      week.answers += row.answers;
      week.correct += row.correct;
    }
    return weeks.map((week) => ({ week: isoWeek(week.from), from: week.from, ...line(week.answers, week.correct) }));
  }

  /**
   * Preguntas que más falla y aún tiene por repasar, con un fallo posterior a su entrada. De los paquetes de profe, solo
   * los de quien lo mira: las preguntas y respuestas de los paquetes de otro profe no se enseñan aquí.
   */
  function hardestOf(teacherId, groupId, userId) {
    const { packs, questions, images, sounds, maps, customPacks } = ctx.services;
    const out = [];
    for (const row of sql.hardest.all({ groupId, userId })) {
      const q = questions.getQuestion(row.id);
      if (!q || maps.isGone(q)) continue; // pregunta retirada
      const look = questions.isProviderPack(q.packId) ? customPacks.lookOf(q.packId) : null;
      if (look && look.authorId !== teacherId) continue;
      const right = isTap(q) ? maps.correct(q) : rightAnswer(q);
      out.push({
        id: q.id, packId: q.packId, packName: packs.get(q.packId)?.name ?? look?.name ?? '', t: q.t, q: q.q, a: right, answer: answerText(isTap(q) ? { ...q, names: maps.texts(q) } : q, right),
        ...images.fields(q), ...images.cards(q), ...(isHands(q) && { solution: solutionOf(q) }), ...sounds.fields(q, { solved: true }), wrongCount: row.wrongCount,
      });
      if (out.length === HARDEST_SHOWN) break;
    }
    return out;
  }

  /** Ficha de un alumno del grupo. */
  function student(teacherId, groupId, userId, days) {
    const { groups, homework } = ctx.services;
    groups.requireOwned(teacherId, groupId);
    const member = groups.requireMember(groupId, userId);
    const rows = sql.ofMember.all({ groupId, userId, from: fromOf(days) ?? ALWAYS });
    return {
      member: { ...member, assignments: ctx.services.assignments.parts.report.countsOf(groupId).get(userId) ?? { done: 0, total: 0 } },
      days,
      topics: topicsOf(rows.map((row) => ({ ...row, userId }))),
      byDifficulty: DIFFICULTY_IDS.map((d) => {
        const mine = rows.filter((row) => row.d === d);
        return { d, ...line(mine.reduce((n, r) => n + r.answers, 0), mine.reduce((n, r) => n + r.correct, 0)) };
      }),
      weeks: weeksOf(groupId, userId),
      homework: homework.ofMember(groupId, userId),
      hardest: hardestOf(teacherId, groupId, userId),
    };
  }

  return { progress, progressCsv, student };
}
