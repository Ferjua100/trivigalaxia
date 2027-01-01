// TriviGalaxia · Arte — los pájaros y los marcos de Multiplica Birds, con los dibujos de su juego (public/birds/v1/arte). Los usa avatars.js.
import { PAQUETE } from '/shared/birds/contrato.js';
import { el } from './core.js';

const imagen = (nombre, x, y, width, height) => el('image', { href: `${PAQUETE.arte}${nombre}.webp`, x, y, width, height });

/** El pájaro entero, dentro del medallón. */
export const birdBody = (art) => imagen(`bird_${art}`, 11, 9, 78, 80);

/** Ancho y alto del dibujo, y centro y radio de su hueco. */
const MARCOS = {
  bronze: [320, 320, 159, 159, 91], silver: [320, 320, 160, 162, 96], gold: [317, 320, 158.5, 160, 90], platinum: [317, 320, 158.5, 154, 91], diamond: [309, 320, 155.5, 159.5, 93], master: [320, 256, 159, 136, 74],
  legend: [307, 320, 153, 173, 64], supreme: [293, 320, 146.5, 173, 79], titan: [320, 320, 160, 159, 92], dragon: [299, 320, 149.5, 176, 80], chaos: [317, 320, 157.5, 159.5, 88], cosmic: [320, 320, 159, 159, 93],
};
const ESCALA = 130 / 320, CABE = 47;      // el lienzo de los marcos mide 130; el avatar es un disco de radio 47

/**
 * Un marco del juego. Son más gruesos que los de la web: en vez de recortarlos, el avatar se encoge hasta caber en su hueco.
 * @returns {{ nodes: SVGElement, avatar: string } | null}  `avatar`: la transformación que lo mete en el hueco
 */
export function birdsFrame(style) {
  const nombre = String(style).replace(/^birds-/, ''), m = nombre !== style && MARCOS[nombre];
  if (!m) return null;
  const [w, h, cx, cy, r] = m, x = 50 - (w * ESCALA) / 2, y = 50 - (h * ESCALA) / 2, k = (r * ESCALA + 2) / CABE;
  return { nodes: imagen(`frame_${nombre}`, x, y, w * ESCALA, h * ESCALA), avatar: `translate(${x + cx * ESCALA} ${y + cy * ESCALA}) scale(${k}) translate(-50 -50)` };
}
export const BIRDS_FRAME_STYLES = Object.keys(MARCOS).map((nombre) => `birds-${nombre}`);
