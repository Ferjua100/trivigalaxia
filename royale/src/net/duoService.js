// Red del modo «2 VS 2» (design/two_v_two/ARCHITECTURE.md §9): sonda de compatibilidad con las reglas del servidor. Las colas
// y los equipos viven en duoMatch.js, la sala en duoRoom.js y el transporte en duoTransport.js.
import { readOnce } from './firebaseClient.js';

const isDenied = (e) => /permission|denied/i.test(`${e?.code || ''} ${e?.message || ''}`);
/** ¿El error es un «permiso denegado» del servidor? (cola, invitación o sala de 2 vs 2 con reglas antiguas). Puro. */
export const isDuoDenied = isDenied;

/**
 * ¿Admite este servidor el 2 vs 2? → 'ok' | 'rulesOld' (el profe aún no ha pegado las reglas nuevas: la cola de sueltos no se
 * puede leer) | 'offline' (no se pudo preguntar). No escribe nada.
 */
export async function probeDuo(fb, code) {
  if (!fb?.uid || !code) return 'offline';
  try { await readOnce(fb, `duoSolo/${code}`); return 'ok'; } catch (e) { return isDenied(e) ? 'rulesOld' : 'offline'; }
}
