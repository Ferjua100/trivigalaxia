// Piezas comunes de Planeta Personajes Célebres: cosas, inventos y maneras de trabajar de gente de verdad, sin la cara de nadie.
import { C, L, P, azar, circ, elip, fallo, g, lamina, letra, mover, n, negro, p, pon, rect, sueltos, tubo, vineta } from './_cine.mjs';
import { recorta } from './_piedra.mjs';

export const MADERA = '#C98F55', MADERA2 = '#9C6332', LATON = '#E3B04B', HIERRO = '#6B6F8C', PAPEL = '#FFF6E2', CIELO = '#D8F0FF', HIELO = '#EAF7FF';
/** Un dibujo que se recorta dentro de una forma y después lleva su borde. */
export const dentro = (id, d, cuerpo, borde = 6) => [recorta(id, d, [cuerpo].flat(12).join('')), P(d, p('none', borde))];
export const brillo = (d, w = 5) => L(d, '#fff', w, { strokeOpacity: 0.75 });
export const suelo = (w, y, color = '#E4E0F4') => elip(w / 2, y, w * 0.4, 11, { fill: color });
/** Maniquí sin cara, de pie en (0, 0) y de 300 de alto, para enseñar ropa de otros tiempos. La cabeza queda en (0, -262). */
export const PIELES = ['#F2C9A4', '#C98E62', '#8C5A3A', '#E0AC80'];
export const cara = (piel = PIELES[0], x = 0, y = -262) => [elip(x, y, 27, 31, p(piel)), L(`M${x - 9} ${y - 2}v5M${x + 9} ${y - 2}v5M${x - 7} ${y + 14}q7 6 14 0`, C.tinta, 4)];
export { C, L, P, azar, circ, elip, fallo, g, lamina, letra, mover, n, negro, p, pon, rect, sueltos, tubo, vineta };
