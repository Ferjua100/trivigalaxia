// Red de la ELECCIÓN online (design/draft/ARCHITECTURE.md §4.3). Casi todo vive en room.js (elecciones) y matchmaking.js
// (cola draftQueue y retos con draft); aquí solo la sonda de compatibilidad con las reglas del servidor.
import { readOnce } from './firebaseClient.js';

const isDenied = (e) => /permission|denied/i.test(`${e?.code || ''} ${e?.message || ''}`);

/**
 * ¿Admite este servidor la Elección online? → 'ok' | 'rulesOld' (el profe aún no ha pegado las reglas nuevas: la cola de
 * Elección no se puede leer) | 'offline' (no se pudo preguntar). No escribe nada.
 */
export async function probeDraft(fb, code) {
  if (!fb?.uid || !code) return 'offline';
  try { await readOnce(fb, `draftQueue/${code}/classic`); return 'ok'; } catch (e) { return isDenied(e) ? 'rulesOld' : 'offline'; }
}

/** ¿El error es un «permiso denegado» del servidor? (reto o cola de Elección con reglas antiguas). Puro. */
export const isDraftDenied = isDenied;
