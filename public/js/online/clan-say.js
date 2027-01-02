// Mandar algo al chat del clan de la clase (docs/CLAN.md §16.2), desde el chat o desde una sala de espera.
//
//   say(groupId, tipo, cuerpo, { sure })   → { id, wait }   `wait`: los ms que hay que esperar para escribir otra vez
//       falla con { code, message, details } del servidor, o con { isNetwork: true } si no contesta. Sin conexión no se guarda para luego: saldría cuando ya no viene a cuento
//   tellClan(groupId, código, pregunta)    la tarjeta de esa sala. Si aún no toca escribir, espera lo que haga falta y la manda entonces
import { ws } from '/js/core/ws.js';

const ANSWER_MS = 8_000;
let last = 0;
const refused = (message, more) => Object.assign(new Error(message), more);

export function say(groupId, kind, body, { sure = false } = {}) {
  const rid = `clan${++last}-${Date.now().toString(36)}`;
  return new Promise((resolve, reject) => {
    const offs = [ws.on('clan_said', (m) => { if (m.rid === rid) end(resolve, m); }), ws.on('error', (m) => { if (m.rid === rid) end(reject, refused(m.message, { code: m.code, details: m.details ?? {} })); })];
    const timer = setTimeout(() => end(reject, refused('No hay conexión. Prueba otra vez.', { isNetwork: true })), ANSWER_MS);
    function end(fn, value) { clearTimeout(timer); offs.forEach((off) => off()); fn(value); }
    if (!ws.send('clan_say', { groupId, kind, body, ...(sure && { sure }), cid: rid, rid }, { queue: false })) end(reject, refused('No hay conexión. Prueba otra vez.', { isNetwork: true }));
  });
}

const SHORT_MS = 65_000;
export async function tellClan(groupId, code, ask = null) {
  for (;;) {
    try { return await say(groupId, 'game', { code, ...(ask && { ask }) }); } catch (e) {
      const ms = e.code === 'clan_slow' ? e.details.waitMs : 0;
      if (!ms || ms > SHORT_MS) throw e;
      await new Promise((ok) => { setTimeout(ok, ms + 50); });
    }
  }
}
