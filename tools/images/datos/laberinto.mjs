// El laberinto de docs/MAPAS.md §4: 7 columnas (de oeste a este) y 5 filas (de norte a sur). Una casilla es [columna, fila], desde [1, 1], arriba a la izquierda.
// Solo se pasa entre dos casillas que estén seguidas en uno de estos caminos; en lo demás hay seto. No tiene vueltas: a cada sitio se llega por un único camino.
export const COLUMNAS = 7, FILAS = 5;
export const CAMINOS = [
  [[4, 5], [4, 4]], // de la entrada, por abajo, al primer cruce
  [[4, 4], [3, 4], [2, 4]], [[2, 4], [2, 5]], [[2, 5], [1, 5]], [[2, 5], [3, 5]], // a la izquierda: el gato y la llave
  [[2, 4], [2, 3]], [[2, 3], [1, 3], [1, 2], [1, 1]], [[1, 3], [1, 4]], [[2, 3], [2, 2]], [[2, 2], [2, 1], [3, 1]], [[2, 2], [3, 2], [3, 3], [4, 3]], // la estatua, las rosas y la fuente
  [[4, 4], [5, 4], [6, 4]], [[6, 4], [6, 5]], [[6, 5], [5, 5]], [[6, 5], [7, 5], [7, 4]], // a la derecha: el búho y el cofre
  [[6, 4], [6, 3]], [[6, 3], [5, 3], [5, 2], [4, 2], [4, 1]], [[6, 3], [7, 3], [7, 2], [7, 1]], [[6, 3], [6, 2], [6, 1], [5, 1]], // la salida, la paloma y el banco
];
/** Cada zona, en su casilla. La salida es la casilla de arriba del centro, con un hueco en el seto de fuera. */
export const SITIOS_LABERINTO = { gato: [1, 5], llave: [3, 5], estatua: [1, 1], rosas: [3, 1], fuente: [4, 3], buho: [5, 5], cofre: [7, 4], salida: [4, 1], paloma: [7, 1], banco: [5, 1] };
/** Los puntos de la chincheta. La entrada tiene su hueco en el seto de abajo. */
export const PUNTOS_LABERINTO = { entrada: [4, 5], 'cruce-sur': [4, 4], 'cruce-oeste': [2, 4], 'cruce-este': [6, 4], 'cruce-noroeste': [2, 3], 'cruce-noreste': [6, 3] };
/** El camino entre dos casillas, las dos incluidas. */
export function camino(desde, hasta) {
  const id = (p) => p.join('-'), next = new Map();
  for (const path of CAMINOS) for (let i = 1; i < path.length; i += 1) for (const [a, b] of [[path[i - 1], path[i]], [path[i], path[i - 1]]]) next.set(id(a), [...(next.get(id(a)) ?? []), b]);
  const from = new Map([[id(desde), null]]), queue = [desde];
  while (queue.length) { const at = queue.shift(); for (const to of next.get(id(at)) ?? []) if (!from.has(id(to))) { from.set(id(to), at); queue.push(to); } }
  if (!from.has(id(hasta))) return null;
  const out = [];
  for (let at = hasta; at; at = from.get(id(at))) out.unshift(at);
  return out;
}
