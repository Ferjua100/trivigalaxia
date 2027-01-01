// Red del DESAFÍO ONLINE de los eventos (design/events_2/ARCHITECTURE.md §5). Muy poco servidor: la cola de emparejamiento
// (src/net/matchmaking.js createEventChallengeMatchmaker) y una marca «superado» que hace que la cola rechace a quien ya terminó.
//
//   eventQueue/$code/$key/$uid   cola del desafío $key en la clase $code
//   eventDone/$code/$key/$uid    true: lo escribe UNA vez el jugador al superarlo (no se puede borrar ni cambiar)
//
// El progreso (victorias, derrotas, premios) vive en la partida guardada del dispositivo, como los Caminos Online.
// Reglas: tools/rules/eventChallenge.mjs. Con reglas antiguas la cola no se puede leer: probe() → 'rulesOld'.
import { readOnce } from './firebaseClient.js';

const KEY_RE = /^[a-z0-9_]{3,60}$/;
const isDenied = (e) => /permission|denied/i.test(`${e?.code || ''} ${e?.message || ''}`);
const queuePath = (code, key) => `eventQueue/${code}/${key}`;
const donePath = (code, key, uid) => `eventDone/${code}/${key}/${uid}`;

/**
 * ¿Se puede jugar el desafío en este servidor? → 'ok' | 'rulesOld' (el profe aún no ha pegado las reglas nuevas) |
 * 'noClass' (ese código de clase ya no existe o está cerrado) | 'offline'.
 */
export async function probe(fb, code, key) {
  if (!fb?.uid || !code || !KEY_RE.test(String(key || ''))) return 'offline';
  let meta;
  try { meta = await readOnce(fb, `classes/${code}/meta`); } catch { return 'offline'; }
  if (!meta || meta.closed === true) return 'noClass';
  try { await readOnce(fb, queuePath(code, key)); return 'ok'; } catch (e) { return isDenied(e) ? 'rulesOld' : 'offline'; }
}

/** ¿Tiene este jugador la marca «superado» en el servidor? (false si no se puede leer). */
export async function isDone(fb, code, key) {
  if (!fb?.uid || !code || !key) return false;
  try { return (await readOnce(fb, donePath(code, key, fb.uid))) === true; } catch { return false; }
}

/**
 * Marca el desafío como superado (la cola deja de aceptarle). Los errores se ignoran: el candado del dispositivo
 * (save.events.challengesDone) ya impide volver a jugar. → true si quedó escrita (o ya lo estaba).
 */
export async function markDone(fb, code, key) {
  if (!fb?.uid || !code || !KEY_RE.test(String(key || ''))) return false;
  try { await fb.sdk.set(fb.ref(donePath(code, key, fb.uid)), true); return true; } catch { return isDone(fb, code, key); }
}

/** Sale de la cola del desafío (por si quedó una entrada vieja). Nunca falla. */
export async function leaveQueue(fb, code, key) {
  if (!fb?.uid || !code || !key) return;
  try { await fb.sdk.remove(fb.ref(`${queuePath(code, key)}/${fb.uid}`)); } catch { /* nada */ }
}

/** Cuántos compañeros están buscando rival en este desafío ahora (sin contarme; 0 si no se puede leer). */
export async function queueCount(fb, code, key, { staleMs = 45000 } = {}) {
  try {
    const q = (await readOnce(fb, queuePath(code, key))) || {};
    const now = fb.serverNow();
    return Object.entries(q).filter(([uid, e]) => uid !== fb.uid && e && now - (Number(e.hb) || 0) <= staleMs && !e.match).length;
  } catch { return 0; }
}
