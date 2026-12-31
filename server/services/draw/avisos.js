// Clásicos · DIBUJA Y ADIVINA, los dibujos avisados (docs/DIBUJA.md §8.5 y §9.4). Los ve solo el profe de esa clase, y duran hasta que los da por vistos o 15 días.
//
//   report(data)          guarda ese dibujo → 'new' | 'twice' (ya lo había avisado alguien) | 'full' (esa persona tiene demasiados sin mirar)
//   count(clase, partida?)
//   pending(profe)        { total, group: { id, name } } de todas sus clases, con la del más nuevo; null si no hay ninguno. Es notices.drawReports de GET /api/me
//   list(clase)           { total, notes }: los 20 más nuevos, con `now` si esa partida sigue
//   see(clase, id)        «Visto. Borrar el aviso» → cuántos quedan. Si ya no estaba (otra pestaña), no es un fallo
//   purge()               fuera los de hace más de 15 días
const DAY_MS = 86_400_000, KEEP_DAYS = 15, SHOWN = 20;
/** Avisos sin mirar de una misma persona en una clase: a partir de ahí no se guardan más, para que avisar no sirva para llenarlo todo. */
const EACH = 10;

export function createNotes(ctx) {
  const { db } = ctx, sql = {
    add: db.prepare('INSERT OR IGNORE INTO draw_reports (group_id, user_id, by_id, game_id, sheet, sign, word, log, created_at) VALUES (@group, @user, @by, @game, @sheet, @sign, @word, @log, @now)'),
    mine: db.prepare('SELECT COUNT(*) FROM draw_reports WHERE group_id = ? AND by_id = ?').pluck(),
    count: db.prepare('SELECT COUNT(*) FROM draw_reports WHERE group_id = ? AND (? IS NULL OR game_id = ?)').pluck(),
    pending: db.prepare(`SELECT g.id, g.name, COUNT(*) OVER () AS total FROM draw_reports r JOIN class_groups g ON g.id = r.group_id
      WHERE g.teacher_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT 1`),
    // con el nombre que le ha puesto su profe en la clase; quien ya no está en ella, con el suyo
    list: db.prepare(`SELECT r.*, COALESCE(NULLIF(a.alias, ''), u.username) AS name, COALESCE(NULLIF(b.alias, ''), w.username) AS byName
      FROM draw_reports r JOIN users u ON u.id = r.user_id LEFT JOIN users w ON w.id = r.by_id
      LEFT JOIN class_group_members a ON a.group_id = r.group_id AND a.user_id = r.user_id LEFT JOIN class_group_members b ON b.group_id = r.group_id AND b.user_id = r.by_id
      WHERE r.group_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ${SHOWN}`),
    game: db.prepare('SELECT game_id FROM draw_reports WHERE id = ? AND group_id = ?').pluck(),
    see: db.prepare('DELETE FROM draw_reports WHERE id = ? AND group_id = ?'),
    old: db.prepare('DELETE FROM draw_reports WHERE created_at < ?'),
  };
  const count = (group, game = null) => sql.count.get(group, game, game), hub = () => ctx.services.tableRooms;
  /** La mesa donde está ese dibujo, si sigue abierta. `member`, a quién quitarle el lápiz: acabada la partida, o si ya se ha ido, a nadie; pero la lámina de la galería sí se puede borrar. */
  function nowOf({ game_id: game, user_id: user, sheet }) {
    const room = hub()?.byGame(game);
    if (!room) return null;
    const who = room.phase === 'playing' ? [...room.members.values()].find((m) => m.userId === user && m.seat !== null && !m.left) : null;
    return { code: room.code, sheet, member: who?.id ?? null };
  }
  return {
    count,
    report(data) {
      if (sql.mine.get(data.group, data.by) >= EACH) return 'full';
      return sql.add.run({ sign: null, ...data, now: ctx.now() }).changes ? 'new' : 'twice';
    },
    pending(teacher) {
      const row = sql.pending.get(teacher);
      return row ? { total: row.total, group: { id: row.id, name: row.name } } : null;
    },
    list: (group) => ({
      total: count(group),
      notes: sql.list.all(group).map((r) => {
        const { avatar, frame } = ctx.services.users.getById(r.user_id).equipped;
        return { id: r.id, at: r.created_at, word: r.word, sign: r.sign, log: r.log, author: { id: r.user_id, name: r.name, avatar, frame }, by: r.by_id === null ? null : { id: r.by_id, name: r.byName }, now: nowOf(r) };
      }),
    }),
    see(group, id) {
      const game = sql.game.get(id, group), room = game && hub()?.byGame(game);
      sql.see.run(id, group);
      if (room) hub().teacher.changed(room);      // su mesa ya no lleva la marca
      return count(group);
    },
    purge: () => sql.old.run(ctx.now() - KEEP_DAYS * DAY_MS).changes,
  };
}
