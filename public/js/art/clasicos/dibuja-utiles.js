// TriviGalaxia · Arte — «Dibuja y adivina»: los útiles de dibujar (docs/DIBUJA.md). Los usan los botones de lienzo.js y el lápiz que se mueve en lamina.js.
//
//   toolEl('lapiz' | 'recta' | 'redondel' | 'cubo' | 'goma' | 'deshacer' | 'hoja' | 'raton')
//
// La mina, el mango y la pintura del cubo van en `currentColor`: el color elegido se pone por CSS, sin volver a dibujar nada.
// El lápiz y la goma apuntan abajo a la izquierda: la punta cae en TIP (en tantos por uno del dibujo).
import { root, P, C, E, R, g, defs, stroke } from '../core.js';
import { kit } from '../crucigramas/kit.js';

export const TIP = Object.freeze([0.11, 0.89]);
/** El borde de lo que cambia de color: no se sabe cuál será, así que es una sombra. */
const EDGE = { stroke: '#1D1747', 'stroke-opacity': 0.5, 'stroke-width': 2.6, 'stroke-linejoin': 'round' };

const TOOLS = {
  lapiz: (k) => g({ transform: 'translate(7 57) rotate(45)' }, [
    P('M-9-19L0 0L9-19Z', '#FFE3B8', k.o('#C98A3A', 2.6)), P('M-4.4-9.3L0 0L4.4-9.3Q0-6.6-4.4-9.3Z', 'currentColor', { ...EDGE, 'stroke-width': 1.6 }),
    R(-9, -51, 18, 32, 2, 'currentColor', EDGE), R(-5.6, -49, 4, 28, 2, '#FFFFFF', { opacity: 0.45 }), P('M4.4-49.6V-20.6', null, stroke('#1D1747', 3, { opacity: 0.16, 'stroke-linecap': 'butt' })),
    R(-9, -56, 18, 6, 1.5, '#E3E6F2', k.o('#8C93AE', 2.2)), P('M-9-56V-60Q-9-66-3-66H3Q9-66 9-60V-56Z', '#FFB3C7', k.o('#C75A7C', 2.4))]),
  goma: (k) => g({ transform: 'translate(7 57) rotate(45)' }, [
    P('M-13-6Q-13 0-7 0H7Q13 0 13-6V-22H-13Z', k.v('#FFB3C7', 0.1, 0.08), k.o('#C75A7C', 2.8)), R(-13, -53, 26, 33, 4, k.v('#4C9BFF', 0.14, 0.1), k.o('#2457B8', 2.8)), R(-9, -50, 5, 27, 2.5, '#FFFFFF', { opacity: 0.45 }),
    P('M-13-29H13', null, stroke('#FFFFFF', 4, { 'stroke-linecap': 'butt', opacity: 0.85 }))]),
  cubo: (k) => [
    P('M14 21Q3 25 4 41Q4.5 48 9.5 48Q14.5 48 14.4 41L14.6 32Q16 26 22 24Z', 'currentColor', EDGE),
    g({ transform: 'rotate(-20 34 34)' }, [P('M18 22V27Q18 8 35 8Q52 8 52 27V22', null, stroke('#8C93AE', 3.4)), P('M15 23L20 52Q21 58 35 58Q49 58 50 52L55 23Z', k.v('#DDE3F5', 0.1, 0.16), k.o('#7079A0', 2.8)), P('M24 32L26.6 52', null, stroke('#FFFFFF', 4, { opacity: 0.75 })), E(35, 23, 20, 6.4, '#B9C1DD', k.o('#7079A0', 2.8)), E(35, 24, 15.6, 4, 'currentColor')])],
  recta: () => [P('M13 51L51 13', null, stroke('#1D1747', 12.6, { 'stroke-opacity': 0.5 })), P('M13 51L51 13', null, stroke('currentColor', 8)), ...[[13, 51], [51, 13]].map(([x, y]) => C(x, y, 7, '#FFFFFF', { stroke: '#1D1747', 'stroke-width': 3 }))],
  redondel: () => [C(31, 31, 22, null, { stroke: '#1D1747', 'stroke-opacity': 0.5, 'stroke-width': 12 }), C(31, 31, 22, null, { stroke: 'currentColor', 'stroke-width': 7.6 }), C(31, 31, 2.8, '#1D1747'), C(46.6, 46.6, 7, '#FFFFFF', { stroke: '#1D1747', 'stroke-width': 3 })],
  /** Un ratón, con el botón que hay que mantener pulsado encendido. */
  raton: (k) => [
    P('M32 14Q32 4 42 5T54 3', null, stroke('#6A71A8', 4)),
    g({ transform: 'rotate(8 32 37)' }, [R(16, 14, 32, 46, 16, k.v('#EEF0FF', 0.1, 0.14), k.o('#6A71A8', 3)), P('M32 14.6Q17 15 17.4 30V33H32Z', '#FFB52E', k.o('#A8700A', 2.8)), P('M16.6 33H47.6', null, stroke('#6A71A8', 2.8, { 'stroke-linecap': 'butt' })), R(29.2, 20, 5.6, 9.6, 2.8, '#1D1747')])],
  deshacer: () => [P('M22 25H39Q54 25 54 38.5T39 52H25', null, stroke('#2C2190', 13)), P('M27 9.5L10 25L27 40.5Z', '#2C2190', stroke('#2C2190', 8)), P('M24 25H39Q54 25 54 38.5T39 52H25', null, stroke('#8A78FF', 6.5)), P('M25 13.5L12.5 25L25 36.5Z', '#8A78FF', stroke('#8A78FF', 3))],
  hoja: (k) => [
    g({ transform: 'rotate(-7 32 34)' }, [P('M15 9H38L52 23V54Q52 58 48 58H15Q11 58 11 54V13Q11 9 15 9Z', k.v('#FFFDF4', 0, 0.07), k.o('#B99F78', 2.8)), P('M38 9V19Q38 23 42 23H52Z', '#F1E2C2', k.o('#B99F78', 2.6))]),
    P('M34 32V50M25 41H43', null, stroke('#0E6B4A', 11.5)), P('M34 32V50M25 41H43', null, stroke('#2FCB7A', 6))],
};
export const TOOL_ART = Object.freeze(Object.keys(TOOLS));

export function toolEl(id, { cls } = {}) {
  const d = defs(), svg = root('0 0 64 64', { cls }), parts = TOOLS[id](kit(d));
  svg.append(d.el, ...[parts].flat());
  return svg;
}
