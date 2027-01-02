// Utilidades de los tests del clan de la clase (tests/**/clan-*.test.js). Nombres inventados.
import { gameDay } from '../server/lib/dates.js';
import { startTestServer } from './helpers.js';
import { fails, newGroup, newStudent, newTeacher, ok } from './clases-kit.js';
export { fails, ok };

/** Una clase con su profe y `n` alumnos. `clan`: su clan, ya creado (con la clase entera aprobada); `welcomed`: y todos han pulsado «Entendido». */
export async function setup(t, { n = 3, clan = true, welcomed = true, ...opts } = {}) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  const profe = await newTeacher(srv), clase = await newGroup(profe), kids = [];
  for (let i = 0; i < n; i++) kids.push(await newStudent(srv, clase));
  if (clan) await createClan(profe, clase, kids);
  if (clan && welcomed) for (const kid of kids) await enter(kid, clase);
  return { srv, profe, clase, kids };
}
export const createClan = (profe, clase, kids = [], body = {}) => ok(profe.client.post(`/api/groups/${clase.id}/clan`, { approve: kids.map((k) => k.id), ...body }));
export const enter = (kid, clase) => ok(kid.client.post(`/api/clan/${clase.id}/welcome`));
/** Abre su conexión y mira el chat de la clase. */
export async function watch(srv, who, clase) {
  const ws = await srv.connectWs({ client: who.client });
  await ws.waitFor('hello');
  ws.send({ t: 'clan_watch', groupId: clase.id });
  await ws.waitFor('clan_state');
  return ws;
}
/** Manda algo a la clase como si `author` lo hubiera escrito, y dice a quién de esas conexiones le ha llegado. */
export async function reaches(srv, clase, sockets, { author = null } = {}) {
  const mark = Math.floor(Math.random() * 1e9);
  srv.services.clanLive.send(clase.id, { t: 'clan_new', mark }, { authorId: author?.id ?? null });
  const out = [];
  for (const ws of sockets) {
    ws.send({ t: 'ping', c: mark });      // el eco va detrás de lo demás: si al llegar no está, no se le ha mandado
    await ws.waitFor('pong');
    out.push(ws.messages.some((m) => m.mark === mark));
  }
  return out;
}
/** Una fila de cada cosa para esa persona en esa clase. `otherId`: de quién es el mensaje del que se queja. */
export function fill(db, groupId, userId, otherId) {
  const now = Date.now();      // con fechas viejas, la limpieza del arranque se los llevaría
  const mid = db.prepare("INSERT INTO clan_messages (group_id, user_id, kind, body, reason, level, look, created_at) VALUES (?, ?, 'own', 'hola clase', 'rude', 'alta', 1, ?)").run(groupId, userId, now).lastInsertRowid;
  const his = db.prepare("INSERT INTO clan_messages (group_id, user_id, kind, body, created_at) VALUES (?, ?, 'own', 'lo de otra persona', ?)").run(groupId, otherId, now).lastInsertRowid;
  db.prepare('INSERT INTO clan_reports (message_id, user_id, created_at, reviewed_at) VALUES (?, ?, 7, 8)').run(his, userId);
  db.prepare('INSERT INTO clan_reports (message_id, user_id, created_at) VALUES (?, ?, 7)').run(mid, otherId);
  db.prepare('INSERT INTO clan_limits (group_id, user_id, muted, quits_seen) VALUES (?, ?, 1, 3)').run(groupId, userId);
  db.prepare('INSERT INTO clan_reads (group_id, user_id, last_id) VALUES (?, ?, 1)').run(groupId, userId);
  db.prepare("INSERT INTO clan_days (user_id, day, games) VALUES (?, ?, 2)").run(userId, gameDay(now));
  db.prepare('INSERT INTO clan_step_share (group_id, user_id, energy) VALUES (?, ?, 4.5)').run(groupId, userId);
  const mission = db.prepare("INSERT INTO clan_missions (group_id, slot, mission, goal, progress, share, started_day) VALUES (?, 'big', 'triatlon', '{}', '{}', '{}', '2027-01-02')").run(groupId).lastInsertRowid;
  db.prepare("INSERT INTO clan_mission_share (mission_id, user_id, part, amount) VALUES (?, ?, 'trivial', 2)").run(mission, userId);
  db.prepare("INSERT INTO clan_rewards (mission_id, user_id, week, coins) VALUES (?, ?, '2026-12-28', 40)").run(mission, userId);
  db.prepare("INSERT INTO clan_votes (group_id, user_id, shields, names) VALUES (?, ?, '[]', '[]')").run(groupId, userId);
  return { mid, his };
}
