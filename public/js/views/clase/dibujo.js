// TriviGalaxia — el enunciado de una pregunta con su dibujo al lado: la imagen (docs/IMAGENES.md) o, si es de tocar, el mapa con la
// zona buena marcada (docs/MAPAS.md), o el reloj o las monedas de la respuesta (docs/HACER.md). Lo usan los deberes, los informes y la pizarra.
//
// Va en su propio archivo porque hay piezas del profe que llegan nuevas a una pestaña abierta con la versión anterior (docs/CLIENT.md §4.10 quater).
//
//   withPicture(nodo, q, { size })      // q: de los deberes (`correct`) o de un informe (`correctAnswer`), con sus `names`

import { withThumb } from '/js/ui/index.js';
import { withMap } from '/js/ui/map.js';
import { withHands } from '/js/ui/hands-thumb.js';

/** Los números de las zonas que valen. */
export const zonesOf = (q) => [q.correctAnswer ?? (Array.isArray(q.correct) ? q.correct : q.a) ?? []].flat();
export const capital = (text) => (text ? text[0].toUpperCase() + text.slice(1) : '');
export const zoneName = (q, n) => capital(q.names?.[n] || 'Zona sin nombre');
/** «Galicia, Extremadura, la clase de 1.º». */
export const zonesText = (q) => capital(zonesOf(q).map((n) => q.names?.[n]).filter(Boolean).join(', '));
export const withPicture = (node, q, o = {}) => (q.t === 'tap' ? withMap(node, q, { correct: zonesOf(q), names: q.names, ...o }) : withHands(withThumb(node, q.image, o), q, { correct: q.correctAnswer ?? q.a ?? null }));
