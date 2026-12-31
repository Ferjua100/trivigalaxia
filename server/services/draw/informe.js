// Clásicos · DIBUJA Y ADIVINA, las palabras de una clase (docs/DIBUJA.md §9.5): cuántas veces ha salido cada una y cuántas se ha acertado. Ni de quién era el dibujo, ni quién no la sabía: no está guardado.
//
//   note(clase, config, palabras)      lo que ha salido en una partida
//   of(clase, días, materias)          el informe: { from, played: { n, of }, missing: [{ id, name }], words: [{ type, name, word, times, hits }] }
//   purge()                            fuera lo de hace más de un año
import { addDays, gameDay } from '../../lib/dates.js';

const KEEP_DAYS = 366, NAMES = { en: 'En inglés', lista: 'De tus listas' };

export function createReport(ctx) {
  const { db } = ctx, sql = {
    // si acaban de borrar la clase, no hay dónde apuntarlo
    add: db.prepare(`INSERT INTO draw_words (group_id, day, type, word, times, hits) SELECT id, @day, @type, @word, 1, @hit FROM class_groups WHERE id = @group
      ON CONFLICT (group_id, day, type, word) DO UPDATE SET times = times + 1, hits = hits + excluded.hits`),
    words: db.prepare("SELECT type, word, SUM(times) AS times, SUM(hits) AS hits FROM draw_words WHERE group_id = ? AND day >= COALESCE(?, '') GROUP BY type, word"),
    // las partidas acabadas desde que cada cual entró en la clase
    people: db.prepare(`SELECT m.user_id AS id, COALESCE(NULLIF(m.alias, ''), u.username) AS name,
        EXISTS (SELECT 1 FROM classic_games g WHERE g.user_id = m.user_id AND g.game = 'draw' AND g.reason <> 'left' AND g.day >= MAX(m.joined_day, COALESCE(@from, ''))) AS played
      FROM class_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = @group ORDER BY 2 COLLATE NOCASE`),
    old: db.prepare('DELETE FROM draw_words WHERE day < ?'),
  };
  return {
    note(group, { words: kind, english, list }, shown) {
      if (kind !== 'class' && english === 'off') return;
      const day = gameDay(ctx.now()), type = english !== 'off' ? 'en' : list === null ? null : 'lista';
      ctx.tx(() => { for (const { w, type: own, ok } of shown) sql.add.run({ group, day, type: type ?? own, word: w, hit: Number(ok) }); });
    },
    of(group, days, subjects) {
      const from = days === 'all' ? null : addDays(gameDay(ctx.now()), 1 - days), people = sql.people.all({ group, from }), names = new Map(subjects.map(({ id, name }) => [id, name]));
      return {
        from, played: { n: people.filter((p) => p.played).length, of: people.length }, missing: people.filter((p) => !p.played).map(({ id, name }) => ({ id, name })),
        // de la que menos se acierta a la que más; a igual, la que más ha salido
        words: sql.words.all(group, from).map(({ type, ...row }) => ({ type, name: names.get(type) ?? NAMES[type] ?? type, ...row }))
          .sort((a, b) => a.hits / a.times - b.hits / b.times || b.times - a.times || a.word.localeCompare(b.word, 'es')),
      };
    },
    purge: () => sql.old.run(addDays(gameDay(ctx.now()), -KEEP_DAYS)).changes,
  };
}
