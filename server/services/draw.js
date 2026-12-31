// Clásicos · DIBUJA Y ADIVINA, lo que va con la base de datos (docs/DIBUJA.md §7 a §10): la puerta de clase, cuándo se juega, repartir y la limpieza. Las palabras del banco están en
// draw/palabras.js; las listas del profe, en draw/listas.js; los dibujos avisados, en draw/avisos.js; las palabras que han salido en cada clase, en draw/informe.js, y lo que suma en los logros, en draw/logros.js.
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { tableError } from '../realtime/tables-lib/errors.js';
import { createNotes } from './draw/avisos.js';
import { createReport } from './draw/informe.js';
import { createLists } from './draw/listas.js';
import { noteCounts } from './draw/logros.js';
import { createWords } from './draw/palabras.js';

/** user_kv: 'tiles' o 'write', si su profe se lo ha puesto. */
const HOW_KEY = 'draw:how';
const PURGE_EVERY_MS = 6 * 60 * 60_000;

export default function createDraw(ctx) {
  const { db } = ctx, words = createWords(ctx), lists = createLists(ctx), notes = createNotes(ctx), report = createReport(ctx);
  if (ctx.config.isProduction) words.warm();
  const sql = {
    // de qué clases es: como alumno (si su profe sigue siéndolo) o como profe
    groups: db.prepare(`SELECT g.id, g.name, g.color, 0 AS teacher, COALESCE(d.play, 'always') AS play
        FROM class_group_members m JOIN class_groups g ON g.id = m.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 LEFT JOIN draw_groups d ON d.group_id = g.id WHERE m.user_id = @userId
      UNION ALL SELECT g.id, g.name, g.color, 1, COALESCE(d.play, 'always') FROM class_groups g JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 LEFT JOIN draw_groups d ON d.group_id = g.id WHERE g.teacher_id = @userId
      ORDER BY 2, 1`),
    name: db.prepare('SELECT id, name FROM class_groups WHERE id = ?'),
    teacher: db.prepare('SELECT teacher_id FROM class_groups WHERE id = ?').pluck(),
    play: db.prepare('SELECT play FROM draw_groups WHERE group_id = ?').pluck(),
    setPlay: db.prepare('INSERT INTO draw_groups (group_id, play, updated_at) VALUES (?, ?, ?) ON CONFLICT (group_id) DO UPDATE SET play = excluded.play, updated_at = excluded.updated_at'),
    // con el nombre que le ha puesto su profe en la clase, si se lo ha puesto: esto solo lo ve él
    members: db.prepare(`SELECT m.user_id AS id, COALESCE(NULLIF(m.alias, ''), u.username) AS name, u.online_permission <> 'off' AS allowed
      FROM class_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? ORDER BY 2 COLLATE NOCASE`),
    last: db.prepare(`INSERT INTO draw_groups (group_id, config, updated_at) VALUES (?, ?, ?) ON CONFLICT (group_id) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`),
    lastOf: db.prepare('SELECT config FROM draw_groups WHERE group_id = ?').pluck(),
  };
  const groupsOf = (userId) => sql.groups.all({ userId }).map((row) => ({ ...row, teacher: Boolean(row.teacher) }));
  const belongs = (userId, group) => groupsOf(userId).find((g) => g.id === group) ?? null;
  const playOf = (group) => sql.play.get(group) ?? 'always';
  const closed = ({ play, teacher }, byTeacher) => (teacher ? null : play === 'never' ? 'class_off' : play === 'tables' && !byTeacher ? 'class_wait' : null);

  function purge() { return { notes: notes.purge(), words: report.purge() }; }
  function init() {
    ctx.registry.addMeNotice('drawReports', (user) => (user.isTeacher ? notes.pending(user.id) : null));
    purge();
    const timer = setInterval(() => { try { purge(); } catch (err) { ctx.log.error('dibuja: no se han podido borrar los avisos y las palabras antiguos:', err); } }, PURGE_EVERY_MS);
    timer.unref();
    ctx.registry.onClose(() => clearInterval(timer));
  }

  return {
    init, purge, groupsOf, belongs, playOf, lists, judge: words.judge, subjects: words.subjects,
    nameOf: (group) => sql.name.get(group) ?? null,
    membersOf: (group) => sql.members.all(group).map((row) => ({ ...row, allowed: Boolean(row.allowed) })),

    // ───────── lo que pone el profe ─────────

    /** Cuándo se juega en esa clase. Las salas que esperan y ya no podrían empezar, se cierran; lo empezado, termina. */
    setPlay(group, play) { sql.setPlay.run(group, play, ctx.now()); ctx.services.tableRooms?.classPlay(group); return playOf(group); },
    /** Cómo contesta esa persona mientras no elija otra cosa: 'tiles', 'write' o null, lo que diga la mesa. */
    setHow(userId, how) { const { users } = ctx.services; if (how === null) users.deleteData(userId, HOW_KEY); else users.setData(userId, HOW_KEY, how); return how; },

    // ───────── la puerta ─────────

    /** De qué clase es la mesa que se abre. */
    groupFor(userId, asked) {
      const mine = groupsOf(userId);
      if (!mine.length) throw tableError('no_class');
      if ((asked === undefined || asked === null) && mine.length > 1) throw errors.validation('Elige con qué clase juegas.', { field: 'group' });
      const group = asked === undefined || asked === null ? mine[0] : mine.find((g) => g.id === asked);
      if (!group) throw tableError('other_class');
      const no = closed(group, false);
      if (no) throw tableError(no);
      return group.id;
    },
    /** ¿Se puede empezar? Con «solo cuando yo abra mesas», las del profe y las que él juega. */
    assertStart({ group, byTeacher }, users) {
      const no = closed({ play: playOf(group), teacher: false }, byTeacher);
      if (no === 'class_off' || (no && !users.some((id) => belongs(id, group)?.teacher))) throw tableError(no);
    },
    /** ¿Puede estar en esa mesa? Lanza si no. `how`: 'invite' (a quien se invita) · 'back' (ya estaba: solo importa que siga en la clase). En las que reparte el profe, solo quien ha puesto él. */
    assertIn(userId, { group, byTeacher, reserved }, how = null) {
      const mine = belongs(userId, group);
      if (!mine) throw tableError(how === null && !groupsOf(userId).length ? 'no_class' : 'other_class', how === 'invite' ? { message: 'Solo puedes invitar a gente de tu clase.' } : {});
      const no = closed(mine, byTeacher);
      if (how === 'back') return;
      if (no === 'class_off') throw tableError(no);
      if (byTeacher && !mine.teacher && !reserved.includes(userId)) throw tableError('other_table', how === 'invite' ? { message: 'Eso lo decide tu profe.' } : {});
    },
    /** Una lista la pone solo el profe de esa clase, y de las suyas. Dejarla como estaba, cualquiera que lleve la mesa. */
    checkConfig(group, { list }, { by = null, before = null } = {}) {
      if (list === null || list === before?.list) return;
      if (!belongs(by, group)?.teacher || !lists.wordsOf(by, list)) throw errors.validation('Esa lista ya no está.', { field: 'list' });
    },

    // ───────── la partida ─────────

    /** Cómo contesta esa persona si no ha elegido otra cosa en la mesa: lo que le haya puesto su profe. */
    howOf: (userId) => { const how = ctx.services.users.getData(userId, HOW_KEY); return how === 'tiles' || how === 'write' ? how : null; },
    /** Las tarjetas de una partida. `people`: [{ userId, grade, how }]. */
    deck: ({ config, group }, people, rnd) => words.deck(config, people.map((p) => ({ ...p, teacher: Boolean(ctx.services.users.getById(p.userId)?.isTeacher) })), rnd, config.list === null ? null : lists.wordsOf(sql.teacher.get(group), config.list)),      // si ha borrado la lista mientras tanto, los temas de clase
    /** Lo que ha salido en una partida de clase: cuántas veces cada palabra, y cuántas se ha acertado. Ni de quién era, ni quién no la sabía. */
    noteWords: report.note,
    /** El informe de la clase. `days`: 7, 30 o 'all'. */
    wordsOf: (group, days) => report.of(group, days, words.subjects()),
    counts: (userId, counts, paid) => noteCounts(ctx, userId, counts, paid),

    // ───────── repartir la clase ─────────

    /** Cómo ha repartido el profe, para «Como la última vez». `tables`: ids de alumnos por mesa. */
    remember: (group, { config, tables }) => { sql.last.run(group, JSON.stringify({ config, tables }), ctx.now()); },
    /** Lo último, sin quien ya no está en la clase. null si nunca ha repartido. */
    lastOf(group) {
      const { config, tables } = parseJson(sql.lastOf.get(group), null) ?? {}, here = new Set(sql.members.all(group).map((m) => m.id));
      return config ? { config, tables: tables.map((ids) => ids.filter((id) => here.has(id))).filter((ids) => ids.length) } : null;
    },

    // ───────── los avisos ─────────

    report: notes.report, notes: notes.list, seeNote: notes.see,
    /** Avisos sin mirar de esa clase, o de una partida. */
    notesOf: notes.count,
  };
}
