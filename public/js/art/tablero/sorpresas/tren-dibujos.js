// TriviGalaxia · «El Gran Viaje» · EL TREN, LOS DIBUJOS: el vagón, la palanca, el billete, las señales de la vía y los dos botones de la palanca.
// La locomotora es la del mapa (loco(), en ../mapas/juguete.js). Quién los mueve: ./tren.js.
import { g, P, C, R, E, f, stroke, root, defs, starD } from '../../core.js';
import { GOLD_INK, NIGHT, tr, circleD, kit } from '../base.js';

const WOOD = ['#F7DDB0', '#EFCB93', '#D9A866', '#B77A3C'], WOOD_INK = '#6B3F16', RED = ['#FF8FB1', '#E0336B'], RED_INK = '#7A1548';

/** El vagón: { back, front }; las fichas van entre las dos partes. Centrado como la locomotora, con las ruedas a la misma altura. */
export function wagon(K) {
  const I = '#3B2A7A', planks = [-30, -10, 10, 30].map((x) => `M${x} -4V18`).join('');
  return {
    back: [
      E(0, 40, 48, 7, NIGHT, { opacity: 0.35 }), P('M46 20H64', null, stroke(WOOD_INK, 6)), P('M46 20H64', null, stroke('#FFC93C', 2.6)),
      R(-44, -20, 88, 36, 7, K.vert('#8A5424', '#5A3210'), stroke(WOOD_INK, 2.6)),
    ],
    front: [
      R(-46, -8, 92, 30, 7, K.vert('#8FF0C4', '#1FA98C'), stroke('#0B5E50', 2.6)), P(planks, null, stroke('#0B5E50', 2, { opacity: 0.4 })), R(-41, -4, 82, 6, 3, '#FFFFFF', { opacity: 0.35 }),
      P(starD(0, 8, 10, 4.7, 5), '#FFD23F', stroke(GOLD_INK, 2)),
      P(circleD(-27, 28, 13.5) + circleD(27, 28, 13.5), K.vert('#B58CFF', '#6E48D9'), stroke(I, 2.6)), P(circleD(-27, 28, 4.5) + circleD(27, 28, 4.5), '#FFF3B0', stroke(I, 1.6)),
    ],
  };
}
/** Sitio de cada ficha en el vagón, según cuántas suban (en unidades del mapa, desde el centro del vagón). */
export const SEATS = { 1: [[0, 0, 0.6]], 2: [[-17, 0, 0.5], [17, 0, 0.5]], 3: [[-22, 1, 0.45], [22, 1, 0.45], [0, -3, 0.45]], 4: [[-14, -17, 0.42], [14, -17, 0.42], [-19, 2, 0.42], [19, 2, 0.42]], 5: [[-14, -18, 0.4], [14, -18, 0.4], [-24, 2, 0.4], [24, 2, 0.4], [0, 2, 0.4]], 6: [[-24, -18, 0.4], [24, -18, 0.4], [0, -18, 0.4], [-24, 2, 0.4], [24, 2, 0.4], [0, 2, 0.4]] };
/** La palanca: una caja con dos luces y el mando, que cae hacia el lado elegido. `arm` es lo que se mueve. */
export function lever(K) {
  const arm = g({ class: 'tb-sor-lever__arm' }, [P('M0 0V-42', null, stroke(WOOD_INK, 11)), P('M0 0V-42', null, stroke('#E8ECFF', 5.5)), C(0, -46, 12, K.vert(...RED), stroke(RED_INK, 2.8)), E(-3.5, -50, 4, 2.6, '#FFFFFF', { opacity: 0.85 })]);
  const lamp = (sg) => P(`M${sg * 16} 6L${sg * 29} 14L${sg * 16} 22Z`, '#FFD23F', { ...stroke(GOLD_INK, 2.4), class: `tb-sor-lever__lamp tb-sor-lever__lamp--${sg < 0 ? 'izquierda' : 'derecha'}` });
  return { arm, node: g({ class: 'tb-sor-lever' }, [E(0, 30, 42, 8, NIGHT, { opacity: 0.4 }), arm, R(-38, 0, 76, 28, 9, K.vert(WOOD[0], WOOD[2]), stroke(WOOD_INK, 3)), R(-32, 4, 64, 5, 2.5, '#FFFFFF', { opacity: 0.45 }), C(0, 14, 6, K.vert('#8A5424', '#5A3210'), stroke(WOOD_INK, 2)), lamp(-1), lamp(1)]) };
}
export const TILT = { izquierda: -34, derecha: 34 };
/** El billete: papel dorado con sus muescas y una locomotora en silueta. Centrado en (0,0). */
export const ticket = (K) => g({ class: 'tb-sor-ticket' }, [g({ transform: 'rotate(-8)' }, [
  P('M-35 -19H35V-6A6.5 6.5 0 0 0 35 7V19H-35V7A6.5 6.5 0 0 0 -35 -6Z', K.gold(), stroke('#5A3200', 3.6)),
  P('M-18 -14V14', null, stroke('#5A3200', 2, { 'stroke-dasharray': '3 5' })),
  P(LOCO, '#5A3200', { transform: 'translate(8 1) scale(0.9)' }), P(starD(-26, 0, 5.5, 2.6, 5), '#5A3200'),
])]);
/** Silueta de la locomotora, para el billete y las señales (en una caja de 36×26). */
const LOCO = `M-17 -11H-5V-3H5V-10H3V-13H13V-10H11V-3Q17 -2 17 4V6H-17Z${circleD(-10, 9, 4.4)}${circleD(1, 9, 4.4)}${circleD(11, 9, 4.4)}`;
/** Una casilla por la que va a pasar: vía encendida a su alrededor y una señal. */
export const mark = (K, c, k) => g({ transform: tr(c.x, c.y) }, [
  C(0, 0, c.r + 8 * k, null, stroke('#4A1E00', 11 * k, { opacity: 0.55 })), C(0, 0, c.r + 8 * k, null, stroke('#FFB347', 6.5 * k, { 'stroke-dasharray': `${f(12 * k)} ${f(11 * k)}` })),
  g({ transform: tr(-c.r * 0.86, -c.r * 0.86, 0.9 * k) }, [C(0, 0, 21, '#5A1030'), C(0, 0, 18, '#FFFFFF'), C(0, 0, 16.4, null, stroke('#E0336B', 3.6)), P(LOCO, '#1B1F6B', { transform: 'translate(0 .5) scale(0.62)' })]),
]);
/** El pelo de punta de quien se queda mirando cómo pasa el tren. En la caja de la ficha. */
export const messy = () => g({ class: 'tb-sor-messy' }, [P('M-26 -96L-34 -114L-15 -104L-14 -125L-1 -107L9 -127L14 -105L31 -117L25 -96', '#FFF6D6', stroke('#1B1F6B', 3.4)), P('M-66 -78Q-54 -86 -48 -78T-34 -78M-72 -58Q-58 -66 -52 -58', null, stroke('#FFFFFF', 4.4))]);

/**
 * La palanca puesta hacia un lado, con el ocho en pequeño y su lazo encendido: para los dos botones de la fase `palanca`.
 * @param {'izquierda'|'derecha'} side   @param {{size?:number|null, title?:string, vertical?:boolean}} o  vertical: con el mapa de pie, el lazo de la izquierda es el de arriba
 */
export function leverEl(side, { size = 96, title, vertical = false } = {}) {
  const d = defs(), K = kit(d), s = root('0 0 128 116', { size, title: title ?? leverWords(side, vertical), cls: 'tb-sor-leverico' }), sg = side === 'izquierda' ? -1 : 1, L = lever(K);
  const loop = (q) => `M0 0C${q * 22} -34 ${q * 54} -28 ${q * 54} 0C${q * 54} 28 ${q * 22} 34 0 0Z`, on = (q, w, c) => P(loop(q), null, stroke(c, w));
  L.arm.style.transform = `rotate(${TILT[side]}deg)`; L.node.classList.add(`is-${side}`);
  const eight = g({ transform: vertical ? 'translate(34 58) rotate(90)' : 'translate(64 38)' }, [on(-sg, 15, WOOD_INK), on(-sg, 10, WOOD[2]), on(sg, 19, '#5A3200'), on(sg, 13, '#FFD23F'), P(`M${sg * 32} -36L${sg * 48} -25L${sg * 32} -14Z`, '#FFFFFF', stroke('#5A3200', 4)), C(0, 0, 9, WOOD[0], stroke(WOOD_INK, 3))]);
  s.append(d.el, eight, g({ transform: vertical ? 'translate(86 58) scale(0.72) rotate(90)' : 'translate(64 92) scale(0.66)' }, [L.node]));
  return s;
}
export const leverWords = (side, vertical) => `El tren irá por el lazo ${vertical ? (side === 'izquierda' ? 'de arriba' : 'de abajo') : side === 'izquierda' ? 'de la izquierda' : 'de la derecha'}`;
