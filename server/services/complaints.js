// «Esto no me ha gustado»: quién no quiere ver nada de quién (docs/CLAN.md §12.1). Hay quejas en dos sitios, los mensajes secretos (crossword_messages) y el chat
// del clan (clan_reports), y UNA sola lista de personas quitadas (crossword_message_quiet). Aquí está la única pregunta que las junta: «¿queda alguna queja de esta
// persona sobre aquella que su profe no ha visto?». Mirar solo una de las dos tablas devolvería a la pantalla lo que la otra había quitado.
//
// Quien escribió no se entera por ninguna vía: nada de aquí sale hacia él.

/** @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx */
export default function createComplaintsService(ctx) {
  const { db } = ctx;
  const sql = {
    // de los mensajes secretos, mientras haya un profe que la pueda ver
    message: db.prepare(`SELECT 1 FROM crossword_messages m JOIN crossword_message_groups l ON l.message_id = m.id AND l.reviewed_at IS NULL
      JOIN class_groups g ON g.id = l.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
      WHERE m.from_user = @author AND m.to_user = @other AND m.reported_at IS NOT NULL LIMIT 1`),
    clan: db.prepare(`SELECT 1 FROM clan_messages m JOIN clan_reports r ON r.message_id = m.id AND r.user_id = @other AND r.reviewed_at IS NULL
      JOIN class_groups g ON g.id = m.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 WHERE m.user_id = @author LIMIT 1`),
    setQuiet: db.prepare(`INSERT INTO crossword_message_quiet (user_id, other_id, created_at) VALUES (@other, @author, @now)
      ON CONFLICT (user_id, other_id) DO UPDATE SET created_at = excluded.created_at`),
    endQuiet: db.prepare('DELETE FROM crossword_message_quiet WHERE user_id = @other AND other_id = @author'),
    quietOf: db.prepare('SELECT other_id FROM crossword_message_quiet WHERE user_id = ?').pluck(),
    reported: db.prepare('SELECT DISTINCT m.user_id FROM clan_reports r JOIN clan_messages m ON m.id = r.message_id WHERE r.user_id = ? AND r.reviewed_at IS NULL').pluck(),
  };

  /** ¿Queda alguna queja de `other` sobre `author` sin ver, de los mensajes secretos? */
  const inMessages = (author, other) => sql.message.get({ author, other }) !== undefined;
  /** ¿Y en total, allí o en el clan? */
  const pending = (author, other) => inMessages(author, other) || sql.clan.get({ author, other }) !== undefined;

  /** Desde ahora a `other` no le llega nada de `author`. */
  const add = (author, other) => { sql.setQuiet.run({ author, other, now: ctx.now() }); };
  /** Un profe ha visto una queja. Si no queda otra, en ninguno de los dos sitios, vuelve a llegarle lo nuevo. */
  function seen(author, other) { if (!pending(author, other)) sql.endQuiet.run({ author, other }); }

  /** De quién no quiere ver nada `userId`: lo contrario de clanAccess.hiddenFrom(). Los profes se quitan allí y en quien lo use. */
  function hiddenTo(userId) {
    const ids = new Set(sql.reported.all(userId)), { crosswordMessages } = ctx.services;
    for (const author of sql.quietOf.all(userId)) if (!crosswordMessages || crosswordMessages.isQuiet(author, userId)) ids.add(author);
    return ids;
  }
  return { pending, inMessages, add, seen, hiddenTo };
}
