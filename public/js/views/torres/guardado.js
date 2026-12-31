// Torres · lo que se recuerda en este equipo, POR CUENTA (docs/TORRES.md §5): lo último que eligió cada cual. Nada más se guarda en la entrega 1.
//
//   guardado(id)              { mazo, campo, nivel }, siempre válido
//   guardar(id, { … })        lo apunta; sin id (nadie dentro) no hace nada
import { eleccion } from '/shared/torres/contrato.js';

const KEY = 'tg:torres', MAX = 40;      // en un ordenador del colegio entran muchos: se recuerdan los 40 últimos
const todo = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };

export const guardado = (id) => eleccion(id ? todo()[id] : null);
export function guardar(id, cosas) {
  if (!id) return;
  // los números, como claves, se ordenan solos: el orden de llegada va dentro
  const { [id]: antes, ...otros } = todo(), hora = Date.now();
  const lista = Object.entries(otros).sort(([, a], [, b]) => (a?.t ?? 0) - (b?.t ?? 0)).slice(-(MAX - 1));
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...lista, [id, { ...eleccion({ ...antes, ...cosas }), t: hora }]]))); } catch { /* modo privado */ }
}
