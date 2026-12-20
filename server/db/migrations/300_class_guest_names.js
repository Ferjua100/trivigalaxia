// Área tiempo real (privacidad de menores): hasta ahora cada partida del modo clase guardaba en
// online_matches.summary el nombre de los invitados (alumnos sin cuenta, a menudo su nombre real). Esa
// copia no la podía ver ni borrar nadie y sobrevivía al informe del profesor y a su cuenta. Desde esta
// versión el nombre de los invitados solo vive en class_reports (server/realtime/lib/results.js); esta
// migración limpia lo que ya estaba guardado:
//   1. En las partidas de clase, los invitados pasan a llamarse «Invitado».
//   2. Las clases cuyo profesor ya borró su cuenta pierden el título y, si no queda ningún jugador
//      con cuenta que las tenga en su historial, se borran.
const GUEST = 'Invitado';

export function up(db) {
  const rows = db.prepare("SELECT id, summary FROM online_matches WHERE mode = 'class' AND summary IS NOT NULL").all();
  const update = db.prepare('UPDATE online_matches SET summary = ? WHERE id = ?');
  for (const row of rows) {
    let summary;
    try {
      summary = JSON.parse(row.summary);
    } catch {
      continue;
    }
    if (!Array.isArray(summary?.ranking)) continue;
    let changed = false;
    for (const line of summary.ranking) {
      if (line && typeof line === 'object' && line.isGuest === true && line.name !== GUEST) {
        line.name = GUEST;
        changed = true;
      }
    }
    if (changed) update.run(JSON.stringify(summary), row.id);
  }
  db.prepare(`UPDATE online_matches SET config = json_set(config, '$.title', '')
    WHERE mode = 'class' AND host_user_id IS NULL AND json_valid(config) AND json_extract(config, '$.title') <> ''`).run();
  db.prepare(`DELETE FROM online_matches WHERE mode = 'class' AND host_user_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM online_match_players p WHERE p.match_id = online_matches.id)`).run();
}
