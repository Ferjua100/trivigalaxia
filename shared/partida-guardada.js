// Lo que se le mira a la partida guardada de un juego que la trae hecha de casa (Multiplica Birds, Multiplication Royale) antes de guardarla. Sin imports.

export const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const NUNCA = new Set(['__proto__', 'constructor', 'prototype']);
/**
 * Qué le pasa a esa partida, o null si vale. Se mira la forma, no si lo ganado está bien ganado.
 * @param {object} save @param {object} PARTIDA { version, nodos, profundidad, texto, clave } @param {string[]} secciones las que tiene que llevar @param {string} [campo] donde dice su versión
 */
export function problemaDe(save, PARTIDA, secciones, campo = 'version') {
  if (!esObjeto(save)) return 'no es un objeto';
  if (!Number.isInteger(save[campo]) || save[campo] < 1) return 'sin versión';
  if (save[campo] > PARTIDA.version) return 'versión desconocida';
  for (const s of secciones) if (!esObjeto(save[s])) return `falta ${s}`;
  let nodos = 0;
  const pila = [[save, 0]];
  while (pila.length) {
    const [x, hondo] = pila.pop();
    if (++nodos > PARTIDA.nodos) return 'demasiadas cosas';
    if (typeof x === 'string') { if (x.length > PARTIDA.texto) return 'un texto demasiado largo'; continue; }
    if (typeof x === 'number') { if (!Number.isFinite(x)) return 'un número imposible'; continue; }
    if (x === null || typeof x === 'boolean') continue;
    if (typeof x !== 'object') return 'algo que no se puede guardar';
    if (hondo >= PARTIDA.profundidad) return 'demasiado hondo';
    if (Array.isArray(x)) { for (const y of x) pila.push([y, hondo + 1]); continue; }
    for (const k of Object.keys(x)) { if (k.length > PARTIDA.clave || NUNCA.has(k)) return 'un nombre que no vale'; pila.push([x[k], hondo + 1]); }
  }
  return null;
}
