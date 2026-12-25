// Símbolos de los mapas: un dibujo blanco sobre una placa de color, como en los planos y las rutas. El dibujo cambia siempre, no solo el color.
// Iconos de Game-icons.net (CC BY 3.0); las letras, con la tipografía del juego.
import { createRequire } from 'node:module';
import { circulo, el, grupo, lienzo, rect, texto, trazo, unoDe } from './_comun.mjs';

const { icons } = createRequire(import.meta.url)('@iconify-json/game-icons/icons.json');
const AZUL = '#2456C7', VERDE = '#2E8B57', MARRON = '#8A5427', ROJO = '#D03A3F', MORADO = '#6B3FB0';
const icono = (nombre, k = 0.62) => { const lado = 512, t = 100 * k; return grupo(icons[nombre].body.replaceAll('currentColor', '#fff'), { transform: `translate(${50 - t / 2} ${50 - t / 2}) scale(${t / lado})` }); };
const letra = (s) => texto(s, 50, 50, 78, { color: '#fff', peso: 700 });
const cruz = () => trazo('M40 20H60V40H80V60H60V80H40V60H20V40H40Z', { fill: '#fff' });
const sombrilla = () => [trazo('M17 47C22 22 46 12 66 20C78 25 86 36 87 48Z', { fill: '#fff', transform: 'rotate(-8 50 46)' }), trazo('M52 44L58 80', { stroke: '#fff', 'stroke-width': 6, 'stroke-linecap': 'round', fill: 'none' }), trazo('M16 82q8-7 17 0t17 0t17 0t17 0', { stroke: '#fff', 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' })];
/** nombre → [en español, color de la placa, dibujo] */
export const SIMBOLOS = {
  camping: ['Camping', VERDE, () => icono('camping-tent', 0.72)], mirador: ['Mirador', MARRON, () => icono('binoculars', 0.68)], hospital: ['Hospital', AZUL, () => letra('H')], gasolinera: ['Gasolinera', AZUL, () => icono('gas-pump', 0.68)],
  aeropuerto: ['Aeropuerto', AZUL, () => icono('commercial-airplane', 0.72)], puerto: ['Puerto', AZUL, () => icono('anchor', 0.7)], informacion: ['Información', AZUL, () => [circulo(50, 26, 9, { fill: '#fff' }), rect(42, 41, 16, 40, { rx: 5, fill: '#fff' })]], parking: ['Aparcamiento', AZUL, () => letra('P')],
  fuente: ['Fuente', '#1187B8', () => icono('tap', 0.72)], refugio: ['Refugio', MARRON, () => icono('wood-cabin', 0.72)], castillo: ['Castillo', MORADO, () => icono('castle', 0.7)], playa: ['Playa', '#1187B8', sombrilla], museo: ['Museo', MORADO, () => icono('greek-temple', 0.7)],
  bici: ['Carril bici', VERDE, () => icono('dutch-bike', 0.76)], restaurante: ['Restaurante', ROJO, () => icono('knife-fork', 0.66)], farmacia: ['Farmacia', VERDE, cruz],
  ermita: ['Ermita', MORADO, () => icono('church', 0.72)], puente: ['Puente', MARRON, () => icono('arch-bridge', 0.76)], cascada: ['Cascada', '#1187B8', () => icono('waterfall', 0.72)], cueva: ['Cueva', '#4D4A63', () => icono('cave-entrance', 0.74)], embarcadero: ['Embarcadero', AZUL, () => icono('sailboat', 0.68)],
};
/** La placa sola, de 100 × 100, para meterla en otro dibujo. @param {{ redonda?: boolean }} [o] */
export function placa(nombre, { redonda = false } = {}) {
  const [, color, dibujo] = SIMBOLOS[nombre];
  return [redonda ? circulo(50, 50, 48, { fill: color, stroke: '#fff', 'stroke-width': 4 }) : rect(3, 3, 94, 94, { rx: 20, fill: color }), redonda ? grupo(dibujo(), { transform: 'translate(12 12) scale(.76)' }) : dibujo()];
}
export const id = 'simbolo';
export const help = `\`simbolo:<nombre>\`: un símbolo de los que salen en los mapas, blanco sobre una placa de color. Hay: ${Object.keys(SIMBOLOS).join(', ')}. \`hospital\` es una H, \`parking\` una P, \`informacion\` una i y \`farmacia\` una cruz.`;
export const list = () => Object.keys(SIMBOLOS);
export const names = (p) => SIMBOLOS[p]?.[0];
export function render(p) {
  unoDe(p, list(), 'el símbolo');
  return lienzo(320, 320, el('svg', { width: 320, height: 320, viewBox: '0 0 100 100' }, placa(p)));
}
