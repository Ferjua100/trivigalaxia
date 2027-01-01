// Guardar en SQLite. Lo de las clases (clanes, ligas, guerras…) se guarda solo cada 2 s si cambia; lo del momento (salas, colas, quién está) solo al apagar, para que una actualización no corte las batallas.
import { en, fuera, normal, pon } from './arbol.js';
const MOMENTO = new Set(['rooms', 'duoRooms', 'roomIndex', 'duoRoomIndex', 'presence', 'queue', 'draftQueue', 'leagueQueue', 'eventQueue', 'warQueue', 'challenges', 'leagueChallenges', 'duoSolo', 'duoInvites', 'duoMates', 'duoTeams']);
export function creaGuarda({ almacen: A, db, cada = 2000, maxParadoMs = 15 * 60_000 }) {
  db.exec('CREATE TABLE IF NOT EXISTS royale_nodos (ruta TEXT PRIMARY KEY, json TEXT NOT NULL, en INTEGER NOT NULL) WITHOUT ROWID');
  const mete = db.prepare('INSERT INTO royale_nodos VALUES (?, ?, ?) ON CONFLICT (ruta) DO UPDATE SET json = excluded.json, en = excluded.en'), quita = db.prepare('DELETE FROM royale_nodos WHERE ruta = ?'), sucios = new Set(), stats = { filas: 0, ms: 0 };
  let d = A.datos; for (const f of db.prepare('SELECT * FROM royale_nodos').all()) { const ps = f.ruta.split('/'); if (MOMENTO.has(ps[0])) { quita.run(f.ruta); if (A.now() - f.en > maxParadoMs) continue; } d = pon(d, ps, normal(JSON.parse(f.json), 0)); } A.datos = d;
  const escribe = (rutas) => { const a = performance.now(); db.transaction(() => { for (const r of rutas) { const v = en(A.datos, r.split('/')); if (v === null) quita.run(r); else mete.run(r, JSON.stringify(fuera(v)), A.now()); stats.filas++; } })(); stats.ms += performance.now() - a; };
  A.ganchos.push({ despues(auth, sets, antes) { for (const [ps] of sets) { if (!ps.length || MOMENTO.has(ps[0])) continue; if (ps.length >= 2) sucios.add(ps.slice(0, 2).join('/')); else for (const k in { ...en(antes, ps), ...en(A.datos, ps) }) sucios.add(`${ps[0]}/${k}`); } } });
  const vacia = () => { if (sucios.size) { escribe(sucios); sucios.clear(); } }, reloj = setInterval(vacia, cada); reloj.unref();
  return { stats, vacia, cierra() { clearInterval(reloj); vacia(); const r = []; for (const k of MOMENTO) for (const x in en(A.datos, [k]) || {}) r.push(`${k}/${x}`); escribe(r); } };
}
