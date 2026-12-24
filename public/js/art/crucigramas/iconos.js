// TriviGalaxia · Arte — CRUCIGRAMAS: dibujos pequeños. Emblema de cada mapa, dibujo de cada ayuda y Lumi vestida para cada mapa.
//
//   mapIconEl('pirata', { size: '2rem' })            emblema del mapa (48 × 48)
//   helpIconEl('letter')                             letter | column | sweep | word | secret | send | clue (48 × 48)
//   lumiMapEl('hotel', { size, mood, animated })     Lumi con el gorro de ese mapa. Necesita /js/art/art.css, como cualquier Lumi
import { defs, g, P, C, E, R, stroke, starD, root } from '../core.js';
import { lumiEl } from '../mascot.js';
import { kit } from './kit.js';

const T = '#2A2350';
const EMBLEMAS = {
  barrio: (k) => [R(9, 20, 30, 23, 3, k.v('#FFF1D8'), k.o('#C98F5A', 2.6)), P('M5 22L24 6L43 22Z', k.v('#E2563F'), k.o('#E2563F', 2.6)), R(20, 29, 9, 14, 2, k.v('#46B9A8'), k.o('#46B9A8', 2.2)), R(12, 26, 6, 7, 1.5, '#8FD3F0', k.o('#C98F5A', 1.8)), R(31, 26, 6, 7, 1.5, '#8FD3F0', k.o('#C98F5A', 1.8))],
  campamento: (k) => [P('M4 41L24 8L44 41Z', k.v('#FF9B4A'), k.o('#FF9B4A', 2.8)), P('M24 12L15 41H33Z', '#5E3A2A'), P('M24 12L18 41H15Z M24 12L30 41H33Z', '#FFD9A0'), P('M24 8V3', null, stroke('#5E3A2A', 3)), P(starD(39, 10, 5, 2.4), '#FFE27A')],
  atracciones: (k) => [P('M24 24L14 44M24 24L34 44', null, k.o('#8C6BE0', 5)), C(24, 21, 15, null, k.o('#FF6B8A', 5.5)), C(24, 21, 15, null, stroke('#FF9EB8', 2.6)), P('M24 6V36M9 21H39M13.4 10.4L34.6 31.6M34.6 10.4L13.4 31.6', null, stroke('#FFFFFF', 1.8)), [[24, 6, '#FFC23C'], [39, 21, '#46B9D6'], [24, 36, '#7CCB5E'], [9, 21, '#9A7BE8'], [34.6, 10.4, '#FF8A4A'], [13.4, 31.6, '#F0566F']].map(([x, y, c]) => C(x, y, 4, c, k.o(c, 1.8))), C(24, 21, 4, '#FFD166', k.o('#C2822A', 2))],
  pirata: (k) => [P('M5 24Q5 11 24 11T43 24Z', k.v('#A8663A'), k.o('#A8663A', 2.8)), R(5, 23, 38, 19, 2, k.v('#8E4E2A'), k.o('#8E4E2A', 2.8)), P('M12 12.5V42M36 12.5V42M5 23H43', null, stroke('#FFC93C', 3.4)), R(19, 19, 10, 11, 2, k.v('#FFD94F'), k.o('#C2822A', 2)), C(24, 24, 1.8, T)],
  abuela: (k) => [P('M7 22H35V34Q35 42 27 42H15Q7 42 7 34Z', k.v('#F7F2FF'), k.o('#A98CC9', 2.8)), P('M35 25Q45 24 43 31T34 36', null, k.o('#D9C2F2', 5)), P('M35 25Q45 24 43 31T34 36', null, stroke('#F7F2FF', 2.4)), C(21, 31, 4, '#FF8FB1'), C(21, 31, 1.6, '#FFD94F'), P('M15 17Q12 13 15 9M21 17Q18 13 21 8M27 17Q24 13 27 9', null, stroke('#FFFFFF', 2.8, { opacity: 0.9 })), E(21, 22, 14, 3, '#C98F5A', k.o('#A98CC9', 2))],
  hotel: (k) => [P('M24 12V8M19 7H29', null, stroke('#A8741C', 3.4)), P('M6 34Q7 13 24 13T42 34Z', k.v('#FFD166'), k.o('#C2822A', 2.8)), R(3, 34, 42, 8, 3, k.v('#A8323F'), k.o('#A8323F', 2.8)), P('M12 29Q14 20 21 18', null, stroke('#FFFFFF', 3, { opacity: 0.85 }))],
  teatro: (k) => [P('M4 10Q15 5 27 10Q28 28 16 34Q4 28 4 10Z', k.v('#FFC93C'), k.o('#C2822A', 2.6)), P('M9 18Q11 14.5 13.5 18M18 18Q20.5 14.5 23 18', null, stroke(T, 2.4)), P('M10 23Q16 25 21.5 23Q20 30 15.5 30T10 23Z', T), P('M24 20Q34 15 45 20Q45 37 34 43Q23 37 24 20Z', k.v('#D9C2F2'), k.o('#8C6BE0', 2.6)), P('M29 28Q31 30.5 33 28.5M37 28.5Q39 30.5 41 28', null, stroke(T, 2.4)), P('M30.5 37Q35 32 39.5 37', null, stroke(T, 2.6))],
  detectives: (k) => [P('M29 29L42 42', null, k.o('#8E4A2A', 7)), P('M29 29L42 42', null, stroke('#C9743C', 4)), C(19, 19, 14, '#DFF4FA', k.o('#D9A34A', 6)), C(19, 19, 14, null, stroke('#F2C860', 3)), g({ fill: '#A8623C' }, [E(19, 23, 5, 4.4), C(12.5, 17.5, 2.2), C(16.6, 14, 2.4), C(21.6, 14, 2.4), C(25.6, 17.5, 2.2)])],
  puerto: (k) => [P('M17 42L20 16H28L31 42Z', k.h('#FFFFFF', 0, 0.16), k.o('#8FA3B8', 2.6)), P('M18.2 33L19 25H29L29.8 33Z', '#E2513F'), R(18.5, 9, 11, 7, 1.5, '#FFE27A', k.o('#3A3F55', 2.2)), P('M16.5 9L24 3L31.5 9Z', '#E2513F', k.o('#A8342C', 2)), P('M4 43Q9 39 14 43T24 43T34 43T44 43', null, stroke('#5FB0CC', 3.6)), P('M31 12L44 8V17Z', '#FFF3B8', { opacity: 0.9 })],
  jardin: (k) => [P('M24 26V44M24 38Q14 38 12 29Q22 28 24 38ZM24 35Q34 35 36 26Q26 25 24 35Z', '#4FA35A', k.o('#3E9A55', 2.6)), g({ fill: '#FF8FB1', ...k.o('#D9447E', 2) }, Array.from({ length: 7 }, (_, i) => E(0, 0, 4.6, 7.4, null, { fill: '#FF8FB1', transform: `translate(24 16) rotate(${i * 360 / 7}) translate(0 -8)` }))), C(24, 16, 5.6, k.r('#FFD23F'), k.o('#C2822A', 2))],
  jugueteria: (k) => [P('M24 45L10 25Q9 17 24 17T38 25Z', k.v('#F0566F'), k.o('#F0566F', 2.8)), P('M10 25Q24 32 38 25L34.5 30Q24 36 13.5 30Z', '#FFC23C'), E(24, 21, 14, 4.5, '#FF9EB0', k.o('#F0566F', 2.4)), P('M24 21V7', null, k.o('#C2822A', 5)), P('M24 21V7', null, stroke('#FFD166', 2.4)), C(24, 6, 3.4, '#FFD166', k.o('#C2822A', 2)), P('M4 40Q8 44 13 43M44 40Q40 44 35 43', null, stroke('#FFFFFF', 2.4, { opacity: 0.8 }))],
  robots: (k) => [P('M24 13V6', null, stroke('#5E6E84', 3.2)), C(24, 5.5, 3.4, '#F0566F', k.o('#A82038', 1.8)), R(3, 21, 6, 12, 2.5, '#8FA3B8', k.o('#8FA3B8', 2.2)), R(39, 21, 6, 12, 2.5, '#8FA3B8', k.o('#8FA3B8', 2.2)), R(8, 13, 32, 29, 8, k.v('#E9883F'), k.o('#D9823F', 2.8)), R(13, 19, 22, 13, 5, '#22384E'), E(19, 25.5, 2.8, 3.4, '#8FF0DC'), E(29, 25.5, 2.8, 3.4, '#8FF0DC'), P('M18 37H30', null, stroke('#8E4A1C', 3))],
};

const ficha = (k, x, y, w, c = '#FFF6E0', o = '#C9964E', a = 0) => R(x, y, w, w, w * 0.22, k.v(c, 0.3, 0.1), { ...k.o(o, 2.4), transform: a ? `rotate(${a} ${x + w / 2} ${y + w / 2})` : null });
const AYUDAS = {
  // linterna: alumbra una letra
  letter: (k) => [P('M20 20L45 3Q49 14 45 27Z', k.vv('#FFF3B0', '#FFD96B', 0.6, 0.95)), g({ transform: 'rotate(-32 16 28)' }, [R(-1, 22.5, 21, 12, 4, k.v('#F0566F'), k.o('#A82038', 2.4)), P('M20 21.5L29 17V40L20 35.5Z', k.v('#FFD23F'), k.o('#C2822A', 2.4)), R(28, 16, 4, 25, 2, '#FFF6E0', k.o('#C2822A', 2)), P('M3 26H15', null, stroke('#FFFFFF', 2.4, { opacity: 0.6 })), R(8, 19.5, 6.5, 4.5, 2, '#FFD23F', k.o('#C2822A', 1.6))]), ficha(k, 33, 28, 14, '#FFF6E0', '#C9964E', 8), P('M37.5 39L40.6 31.6L42.8 39.6M38.8 37H42.2', null, stroke('#5A3412', 1.9))],
  // llave: abre una letra de la columna secreta
  column: (k) => [P('M20 20L41 41M35 35L41 29M40 40L45.5 34.5', null, k.o('#A8660A', 7.4)), C(14.5, 14.5, 9.5, null, k.o('#A8660A', 8.6)), P('M20 20L41 41M35 35L41 29M40 40L45.5 34.5', null, stroke('#FFD23F', 4)), C(14.5, 14.5, 9.5, null, stroke('#FFD23F', 5)), P('M7.6 12.4A7.6 7.6 0 0 1 13 7.4', null, stroke('#FFFFFF', 2.2)), P(starD(14.5, 14.8, 5.2, 2.4), '#FFFFFF', stroke('#A8660A', 1))],
  // quitar letras: escoba que barre una ficha
  sweep: (k) => [P('M41 4L25 25', null, k.o('#A8623C', 5.5)), P('M41 4L25 25', null, stroke('#D9A06A', 2.8)), P('M18 20L31 30Q28 41 14 43Q8 38 5 30Q14 30 18 20Z', k.v('#FFC23C'), k.o('#C2822A', 2.6)), P('M12 32Q18 32 22 26M17 38Q23 35 27 30', null, stroke('#A8741C', 2)), P('M17 21L31 31', null, stroke('#F0566F', 4)), ficha(k, 32, 32, 12, '#FFF6E0', '#C9964E', 16)],
  // susurro de Lumi: la carita de Lumi, con la mano en la boca, soplando letras
  word: (k) => [P('M17 13Q16 6 21 4', null, stroke('#1C8F7A', 2.6)), P(starD(23, 5, 4.8, 2.3), '#FFE66D', stroke('#C98A00', 1.3)), P('M17 11C25 11 32 21 32 31C32 40 26 45 17 45C8 45 2 40 2 31C2 21 9 11 17 11Z', k.v('#7CF5C4'), k.o('#1C8F7A', 2.6)), E(11, 27, 2.6, 3.4, '#1B2340'), E(23, 27, 2.6, 3.4, '#1B2340'), C(12, 25.8, 1, '#FFFFFF'), C(24, 25.8, 1, '#FFFFFF'), E(7.4, 33, 2.6, 1.6, '#FF9AA8', { opacity: 0.8 }), C(19, 34, 2.2, '#A82038'), P('M22 41Q21 33 27 30Q32 30 30 36Q28 42 22 41Z', '#A6FFDD', k.o('#1C8F7A', 2)), P('M35 24Q39 31 35 38M40.5 20Q47 31 40.5 42', null, stroke('#FFFFFF', 2.8))],
  // ya sé la secreta: la ficha dorada de la estrella, brillando
  secret: (k) => [P('M24 1.5V6M24 42V46.5M1.5 24H6M42 24H46.5M8 8L11 11M37 37L40 40M40 8L37 11M11 37L8 40', null, stroke('#FFFFFF', 3)), ficha(k, 10, 10, 28, '#FFF6E0', '#A8660A'), P(starD(24, 24.6, 10.5, 4.9), '#FFC21F', k.o('#A8660A', 2.4))],
  // enviar: postal con sello
  send: (k) => [R(4, 10, 40, 29, 4, k.v('#FFF6E0'), k.o('#C9964E', 2.6)), R(31, 14, 9, 11, 1.5, '#F0566F', k.o('#A82038', 1.6)), P(starD(35.5, 19.5, 3.2, 1.5), '#FFFFFF'), P('M9 18H24M9 25H26M9 32H21', null, stroke('#C9A66B', 2.6))],
  // otra pista: bombilla
  clue: (k) => [P('M13 21A11 11 0 1 1 35 21Q35 27 30 31V35H18V31Q13 27 13 21Z', k.v('#FFE27A'), k.o('#C98A00', 2.6)), R(18, 35, 12, 8, 3, '#8FA3B8', k.o('#5E6E84', 2.2)), P('M18 20Q19 15 24 15', null, stroke('#FFFFFF', 3)), P('M24 2V5M5 10L8 12M43 10L40 12', null, stroke('#FFE27A', 3))],
};

const dibujo = (tabla, id, size, title, cls) => {
  if (!tabla[id]) throw new Error(`Dibujo desconocido: ${id}`);
  const d = defs(), k = kit(d), s = root('0 0 48 48', { width: size, height: size, title, cls });
  s.append(d.el);
  const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) s.append(n); };
  put(tabla[id](k));
  return s;
};
/** Emblema de un mapa. Decorativo si no lleva título. */
export const mapIconEl = (id, { size = '1em', title } = {}) => dibujo(EMBLEMAS, id, size, title, 'cru-emblema');
/** Dibujo de una ayuda o acción. */
export const helpIconEl = (kind, { size = '1em', title } = {}) => dibujo(AYUDAS, kind, size, title, 'cru-ayuda-dibujo');

/* Gorros. El lienzo de Lumi es de 240 × 260; la cabeza acaba en y = 58 y a la altura de y = 96 mide unas 84 de ancho. */
// Lo que no va en la cabeza lleva nombre (data-pieza): a cada guía se le coloca en su sitio (art/guias/gorros.js).
const pieza = (nombre, kids) => g({ 'data-pieza': nombre }, kids);
const GORROS = {
  barrio: (k) => [P('M74 100Q66 62 120 58T168 96Q120 82 74 100Z', k.v('#3F6FC4'), k.o('#3F6FC4', 4)), P('M74 100Q50 100 44 112Q70 118 104 92Z', k.v('#2F5AA8'), k.o('#2F5AA8', 4)), C(120, 59, 5, '#FFC23C')],
  campamento: (k) => [E(120, 94, 72, 15, k.v('#C9A05A'), k.o('#8E6A34', 4)), P('M80 92Q82 52 104 56Q120 64 136 56Q158 52 160 92Q120 104 80 92Z', k.v('#D9B46C'), k.o('#8E6A34', 4)), P('M80 88Q120 102 160 88V94Q120 108 80 94Z', '#C2453F'), pieza('panuelo', P('M96 196Q120 214 144 196L132 206L128 226L120 212L112 226L108 206Z', k.v('#E2513F'), k.o('#A8342C', 3.5)))],
  atracciones: (k) => [P('M84 98L112 30L148 92Q116 108 84 98Z', k.v('#F0568F'), k.o('#A82058', 4)), P('M92 78L122 52M88 96L138 72M104 50L112 40', null, stroke('#FFE27A', 6)), C(112, 30, 9, '#FFFFFF', k.o('#46B9D6', 3))],
  pirata: (k) => [P('M58 98Q62 58 92 62Q120 34 148 62Q178 58 182 98Q120 74 58 98Z', k.v('#3A3552'), k.o('#1E1A30', 4)), P('M60 95Q120 71 180 95', null, stroke('#FFC93C', 5)), P(starD(120, 68, 12, 5.6), '#FFFFFF')],
  abuela: (k) => [C(120, 54, 19, k.r('#D9D3E6'), k.o('#8E86A8', 4)), P('M82 96Q84 60 120 60T158 96Q140 72 120 74T82 96Z', k.v('#E9E4F2'), k.o('#8E86A8', 4)), pieza('gafas', [C(98, 142, 23, 'none', stroke('#C2822A', 5)), C(142, 142, 23, 'none', stroke('#C2822A', 5)), P('M119 140Q120 137 121 140', null, stroke('#C2822A', 5))])],
  hotel: (k) => [P('M88 94L92 60H148L152 94Q120 104 88 94Z', k.v('#C2333F'), k.o('#8E1F2E', 4)), P('M88 88Q120 100 152 88V95Q120 107 88 95Z', '#FFC93C', k.o('#C2822A', 2)), E(120, 60, 28, 7, k.v('#D9545E'), k.o('#8E1F2E', 3.5)), pieza('correa', P('M88 96Q96 158 118 170', null, stroke('#FFC93C', 3.5)))],
  teatro: (k) => [E(120, 94, 60, 12, k.v('#2B2360'), k.o('#120C38', 4)), P('M88 92L84 34H156L152 92Q120 102 88 92Z', k.v('#3E3488'), k.o('#120C38', 4)), P('M87 78Q120 88 153 78V90Q120 100 87.5 90Z', '#D9447E'), E(120, 34, 36, 8, k.v('#5A4FB0'), k.o('#120C38', 3.5))],
  detectives: (k) => [P('M82 96Q82 58 120 58T158 96Q120 84 82 96Z', k.v('#A8764A'), k.o('#6B4326', 4)), P('M82 96Q52 98 48 110Q76 114 106 90ZM158 96Q188 98 192 110Q164 114 134 90Z', k.v('#8E5E3A'), k.o('#6B4326', 4)), P('M96 64L112 88M144 64L128 88M88 80Q120 68 152 80', null, stroke('#D9B08A', 3, { opacity: 0.8 })), C(120, 58, 6, '#6B4326')],
  puerto: (k) => [P('M80 78Q78 52 120 50T160 78Q120 66 80 78Z', k.v('#FFFFFF'), k.o('#8FA3B8', 4)), P('M82 78Q120 64 158 78L156 96Q120 84 84 96Z', k.v('#2F5A8E'), k.o('#1B3A60', 4)), P('M120 70V86M113 74H127M112 80Q114 88 120 88T128 80', null, stroke('#FFD166', 3)), P('M157 94L176 104M157 94L172 118', null, stroke('#2F5A8E', 6))],
  jardin: (k) => [E(120, 94, 74, 16, k.v('#F2CB78'), k.o('#B98A3A', 4)), P('M84 92Q84 56 120 56T156 92Q120 104 84 92Z', k.v('#FFDF94'), k.o('#B98A3A', 4)), P('M84 86Q120 100 156 86V93Q120 107 84 93Z', '#4FA35A'), k.flor(92, 88, 1.3, '#FF8FB1')],
  jugueteria: (k) => [P('M82 96L76 52L100 74L120 44L140 74L164 52L158 96Q120 84 82 96Z', k.v('#FFC93C'), k.o('#C2822A', 4)), C(76, 52, 6, '#F0566F', k.o('#A82038', 2.5)), C(120, 44, 6, '#46B9D6', k.o('#1F7F9C', 2.5)), C(164, 52, 6, '#7CCB5E', k.o('#4E9A3A', 2.5)), C(120, 76, 5, '#F0566F')],
  robots: (k) => [P('M78 104Q76 56 120 56T162 104Q120 88 78 104Z', k.v('#E9883F'), k.o('#A8561C', 4)), P('M120 57V80', null, stroke('#A8561C', 4)), C(94, 86, 4, '#FFF0D2', stroke('#A8561C', 2)), C(146, 86, 4, '#FFF0D2', stroke('#A8561C', 2)), C(104, 74, 15, '#8FF0DC', k.o('#5E6E84', 5)), C(138, 74, 15, '#8FF0DC', k.o('#5E6E84', 5)), P('M96 70Q100 64 106 65M130 70Q134 64 140 65', null, stroke('#FFFFFF', 3))],
};
/** El gorro de un mapa en las coordenadas de Lumi: <g>, o null si el mapa no existe. `d` = defs() del dibujo que lo lleva puesto. */
export function gorroEl(id, d) {
  if (!GORROS[id]) return null;
  const caja = g({ class: 'cru-gorro' }), put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) caja.append(n); };
  put(GORROS[id](kit(d)));
  return caja;
}
/** Lumi con el gorro de un mapa (o sin él si el mapa no existe). Opciones de lumiEl(). */
export function lumiMapEl(id, opts = {}) {
  const svg = lumiEl(opts), sitio = svg.querySelector('.lm-move'), d = defs(), caja = sitio && gorroEl(id, d);
  if (caja) { svg.prepend(d.el); sitio.append(caja); }
  return svg;
}
