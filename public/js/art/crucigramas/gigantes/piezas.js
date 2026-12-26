// TriviGalaxia · Arte — CRUCIGRAMAS: lo que comparten los hitos gigantes (docs/CRUCIGRAMAS.md, «Arte de los gigantes y del nivel experto»).
// Cada hito se dibuja en una caja de 320 × 370 con el suelo en y = 0 y el centro en x = 0: de −160 a 160 y de −350 a 20.
//   export const silueta   → el contorno entero, un solo trazo: de él salen el hueco cerrado, el borde y la mitad que falta
//   export function hito(k) → los nodos a todo color (k: la caja de dibujo de ../kit.js)
// Los de los ocho últimos mapas son una imagen (/img/crucigramas/g-<mapa>.webp): su módulo solo dice dónde va y trae la silueta, sacada de la transparencia.
// Todos llevan una tira de casillas en blanco, con una dorada: es lo que dice «esto es un crucigrama». Nunca una letra: no se destripa nada.
import { R, P, g, stroke } from '../kit.js';
import { imagen } from '../imagen.js';

/** Tira de n casillas en blanco centrada en (x, y); la del medio, dorada. */
export function casillas(k, x, y, { n = 5, s = 26, vertical = false, giro = 0, borde = '#7A4A1E' } = {}) {
  const medio = n >> 1, paso = s + 1, o = -(n * paso) / 2;
  return g({ transform: `translate(${x} ${y})${giro ? ` rotate(${giro})` : ''}` }, Array.from({ length: n }, (_, i) => {
    const u = o + i * paso, [a, b] = vertical ? [-s / 2, u] : [u, -s / 2], oro = i === medio;
    return [R(a, b, s, s, 5, oro ? k.vv('#FFF0A0', '#FFC22E') : k.vv('#FFFFFF', '#F3E6CC'), stroke(borde, 3.4)), P(`M${a + 6} ${b + 5.5}H${a + s - 7}`, null, stroke('#FFFFFF', 3, { opacity: oro ? 0.9 : 0.7 }))];
  }).flat());
}

/** El hito que es una imagen. caja: [x, y, ancho, alto] en las coordenadas de arriba. Mientras llega, o si falla, se ve su silueta dorada con las casillas. */
export const foto = (id, [x, y, width, height]) => imagen(`g-${id}`, { x, y, width, height });
