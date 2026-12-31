// TriviGalaxia — LA RUEDA de quien juega: los ocho emotes que ha puesto en «Mis emotes» (docs/EMOTES.md §3 y §6, API §30).
//
//   myWheel()        → Promise<ids>   Se pide una vez y se guarda. Quien juega sin cuenta, sin conexión o contra un servidor anterior tiene los de entrada: nunca falla
//   saveWheel(ids)   → Promise<ids>   La cambia. Si el servidor no la acepta, falla con su error y se queda la de antes
//   onWheel(fn)      → quitar         fn(ids) al cambiarla: en un final se pone el emote recién ganado con la rueda de la sala a la vista
import { api } from '/js/core/api.js';
import { session } from '/js/core/session.js';
import { DEFAULT_WHEEL } from '/shared/emotes.js';

let mine = { who: null, wheel: null };
const watching = new Set();
const keep = (who, wheel) => { mine = { who, wheel }; return wheel; };

export async function myWheel() {
  const who = session.me?.id ?? null;
  if (who === null) return DEFAULT_WHEEL;
  if (mine.who === who) return mine.wheel;
  try { return keep(who, (await api.get('/emotes')).wheel); } catch { return DEFAULT_WHEEL; }
}
export async function saveWheel(ids) {
  const who = session.me.id;
  const wheel = keep(who, (await api.put('/emotes/wheel', { ids })).wheel);
  for (const fn of watching) fn(wheel);
  return wheel;
}
export const onWheel = (fn) => { watching.add(fn); return () => watching.delete(fn); };
