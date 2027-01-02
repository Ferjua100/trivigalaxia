// Utilidades de los tests del chat del clan (tests/integration/clan-chat-*, clan-quejas-*). Nombres inventados.
import { spainMs } from '../server/services/clanHours.js';
import { fails, ok, setup, watch } from './clan-kit.js';
export { fails, ok, spainMs, watch };

/** Un lunes de curso, a las 18:00: con el horario de fábrica, abierto. */
export const MONDAY = '2027-01-11 18:00';
export const HI = { id: 'saludos.hola-clan' };

/** Una clase con su clan y cada cual con su chat abierto: { srv, profe, clase, kids, ws: [de cada alumno], jefe: la del profe }. */
export async function chatSetup(t, { at = MONDAY, own = false, teacher = true, ...opts } = {}) {
  const all = await setup(t, opts), { srv, profe, clase, kids } = all;
  freeze(srv, spainMs(at));
  if (own) await ok(profe.client.patch(`/api/groups/${clase.id}/clan`, { textMode: 'own' }));
  const ws = [];
  for (const kid of kids) ws.push(await watch(srv, kid, clase));
  return { ...all, ws, jefe: teacher ? await watch(srv, profe, clase) : null, url: `/api/clan/${clase.id}/chat`, desk: `/api/groups/${clase.id}/clan` };
}
/** El reloj del servidor, parado: solo se mueve con setNow() y advanceTime(). Así los plazos se pueden comprobar al milisegundo. Las sesiones no caducan. */
function freeze(srv, now) {
  let at = now;
  const keep = srv.db.prepare('UPDATE sessions SET expires_at = ?');
  const put = () => { keep.run(at + 30 * 86_400_000); srv.ctx.setClock(() => at); };
  Object.assign(srv, { setNow: (value) => { at = value; put(); }, advanceTime: (ms) => { at += ms; put(); } });
  put();
}
let rids = 0;
function send(ws, clase, kind, body, extra) {
  const rid = `r${++rids}`;
  ws.send({ t: 'clan_say', groupId: clase.id, kind, body, cid: rid, ...extra, rid });
  const mine = (type) => ({ where: (m) => m.rid === rid && m.t === type });
  return { said: ws.waitFor('clan_said', mine('clan_said')), error: ws.waitFor('error', mine('error')) };
}
/** Manda algo que tiene que salir: { id, wait }. */
export async function say(ws, clase, kind, body, extra = {}) {
  const { said, error } = send(ws, clase, kind, body, extra);
  said.catch(() => {});
  return Promise.race([said, error.then((m) => { throw new Error(`no ha salido: ${m.code} ${m.message} ${JSON.stringify(m.details)}`); }, () => said)]);
}
/** Y algo que no: { code, message, details }. */
export async function refused(ws, clase, kind, body, extra = {}) {
  const { said, error } = send(ws, clase, kind, body, extra);
  error.catch(() => {});
  return Promise.race([error, said.then(() => { throw new Error('ha salido'); }, () => error)]);
}
/** Todo lo que le ha llegado hasta ahora, de ese tipo. */
export async function got(ws, type) {
  const c = Math.floor(Math.random() * 1e9);
  ws.send({ t: 'ping', c });
  await ws.waitFor('pong');
  return ws.messages.filter((m) => m.t === type);
}
export const texts = (list) => list.map((m) => (typeof m.body === 'string' ? m.body : m.body?.id));
