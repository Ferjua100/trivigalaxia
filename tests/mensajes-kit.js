// Utilidades de los tests de mensajes secretos (tests/integration/crucigramas-mensajes*.test.js).
import assert from 'node:assert/strict';
import { startCruciServer } from './cruci-kit.js';
import { newGroup, newTeacher } from './clases-kit.js';
import { solutionOf } from './fixtures/crosswords.js';
import { fails, ok } from './solo-kit.js';

export { fails, ok };
export const API = '/api/crosswords/messages';

/** La base del último servidor de setup(): los tests de un archivo van de uno en uno. */
let db = null;
/** Servidor con una clase: { srv, profe, clase, ana, leo }. Ana y Leo son amigos y compañeros con el visto bueno, y los mensajes están encendidos (`on`). */
export async function setup(t, { on = true, ...opts } = {}) {
  const srv = await startCruciServer(opts);
  t.after(() => srv.close());
  db = srv.db;
  const profe = await srv.connect(await newTeacher(srv));
  const clase = await newGroup(profe);
  const ana = await srv.player(), leo = await srv.player();
  for (const who of [ana, leo]) await join(who, clase);
  srv.befriend(ana, leo);
  if (on) await turn(profe, true);
  return { srv, profe, clase, ana, leo };
}
/** Entra en la clase y, salvo con `approved: false`, con el visto bueno del profe ya dado. */
export async function join(who, clase, { approved = true } = {}) {
  await ok(who.client.post('/api/groups/join', { code: clase.code }));
  if (approved) db.prepare('UPDATE class_group_members SET message_ok_at = 1 WHERE group_id = ? AND user_id = ?').run(clase.id, who.id);
}
export const approve = (profe, clase, ...who) => ok(profe.client.post(`/api/groups/${clase.id}/approvals`, { userIds: who.map((w) => w.id) }));
export const turn = (profe, on) => ok(profe.client.patch('/api/teacher/control', { messages: on }));

export const options = (who) => ok(who.client.get(API));
export const friendIn = async (who, friend) => (await options(who)).friends.find((f) => f.friend.id === friend.id) ?? null;
export const preview = (who, to, text, extra = {}) => ok(who.client.post(`${API}/preview`, { to: to.id, text, ...extra }));
export const tryPreview = (who, to, text, extra = {}) => who.client.post(`${API}/preview`, { to: to.id, text, ...extra });
export const trySend = (who, token, extra = {}) => who.client.post(API, { token, ...extra });
/** Monta y envía. Devuelve el Send que ve quien lo manda. */
export const write = async (who, to, text) => (await ok(trySend(who, (await preview(who, to, text)).token))).send;
export const inbox = (who) => ok(who.client.get('/api/crosswords/sends'));
export const report = (who, id) => who.client.post(`${API}/${id}/report`, {});
export const talk = (profe, clase, a, b) => ok(profe.client.get(`/api/groups/${clase.id}/messages/${a.id}/${b.id}`));
export const board = (profe, clase) => ok(profe.client.get(`/api/groups/${clase.id}/messages`));

/** Lo resuelve entero, fila a fila. Devuelve la última respuesta. */
export async function solve(srv, who, send) {
  await ok(who.client.post('/api/crosswords/plays', { play: `s-${send.id}` }));
  const { rows } = solutionOf(srv.services.crosswordContent.get(send.puzzle));
  let last;
  for (const [row, word] of rows.entries()) last = await ok(who.client.post(`/api/crosswords/plays/s-${send.id}/word`, { row, word }));
  assert.ok(last.finished, JSON.stringify(last).slice(0, 300));
  return last;
}

/** Comprueba que falla con ese código y ese motivo. Devuelve el error. */
export async function refuses(promise, status, code, reason) {
  const res = await promise;
  assert.deepEqual([res.status, res.body?.error?.code], [status, code], JSON.stringify(res.body));
  if (reason) assert.equal(res.body.error.details?.reason, reason);
  return res.body.error;
}
