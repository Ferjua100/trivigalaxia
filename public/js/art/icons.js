// TriviGalaxia · Arte — juego de iconos propio (trazo grueso redondeado, relleno a dos tonos con volumen).
//   icon(name, { size = 24, mono = false, color, title, open })   → <svg viewBox="0 0 24 24">
//   listIcons()                                                    → nombres canónicos (para la galería)
//   hasIcon(name)
//   coinEl({ size = 64, animated = false, title })  ·  gemEl({ size = 64, animated = false, title })
// mono:true dibuja con currentColor (hereda el color del texto del botón). color cambia el tono principal.
// Admite alias: 'coleccion' = 'mochila', 'racha' = 'fuego', 'llave' = 'sala', 'cohete' = 'aventura'…
import { el, g, P, C, E, R, f, stroke, root, defs, tint, shade, ink, mix, starD, sparkD, spark } from './core.js';
import { chestEl } from './chest.js';

const ci = (x, y, r) => `M${f(x - r)} ${y}a${r} ${r} 0 1 0 ${f(r * 2)} 0a${r} ${r} 0 1 0 ${f(-r * 2)} 0Z`;
const rr = (x, y, w, h, r) => `M${f(x + r)} ${y}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${f(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${f(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
function gearD(cx, cy, ro, ri, n) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i * 360 / n) * Math.PI / 180, w = Math.PI / n;
    const p = (r, ang) => `${f(cx + Math.cos(ang) * r)} ${f(cy + Math.sin(ang) * r)}`;
    d += `${i ? 'L' : 'M'}${p(ri, a - w * 0.62)}L${p(ro, a - w * 0.34)}L${p(ro, a + w * 0.34)}L${p(ri, a + w * 0.62)}`;
  }
  return d + 'Z';
}
function flakeD() {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 - 90) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), p = (r, off = 0) => `${f(12 + c * r - s * off)} ${f(12 + s * r + c * off)}`;
    d += `M12 12L${p(9.4)}M${p(8.6, -2.5)}L${p(6)}L${p(8.6, 2.5)}`;
  }
  return d;
}
const wedges = (cx, cy, r, n, odd) => Array.from({ length: n / 2 }, (_, i) => {
  const a1 = ((i * 2 + odd) * 360 / n - 90) * Math.PI / 180, a2 = ((i * 2 + odd + 1) * 360 / n - 90) * Math.PI / 180;
  return `M${cx} ${cy}L${f(cx + Math.cos(a1) * r)} ${f(cy + Math.sin(a1) * r)}A${r} ${r} 0 0 1 ${f(cx + Math.cos(a2) * r)} ${f(cy + Math.sin(a2) * r)}Z`;
}).join('');

const Y = '#FFC93C', RED = '#FF5D73', BLUE = '#4CC9F0', GREEN = '#4ADE80', PURPLE = '#B79CFF', PINK = '#FF6FA8', UI = '#C7D5FF', ORANGE = '#FF8A3D', TEAL = '#2EC4A6';
const ARROW_R = 'M4 12H19.400M13.600 5.800L19.800 12L13.600 18.200';
const SPEAKER = 'M3.400 9.400H6.800L11.600 5.200V18.800L6.800 14.600H3.400Z';
const SHIELD = 'M12 2.700L19.800 5.500V11.400C19.800 16.100 16.500 19.500 12 21.400C7.500 19.500 4.200 16.100 4.200 11.400V5.500Z';
const HEART = 'M12 20.400C5.400 15.700 2.900 12.300 2.900 8.900C2.900 6.200 5 4.100 7.600 4.100C9.400 4.100 11.100 5.100 12 6.700C12.900 5.100 14.600 4.100 16.400 4.100C19 4.100 21.100 6.200 21.100 8.900C21.100 12.300 18.600 15.700 12 20.400Z';
const STAR = starD(12, 12.6, 9.8, 5.1);
const TRI = 'M12 3.400L21.200 19.400H2.800Z', ROM = 'M12 2.400L21.400 12L12 21.600L2.600 12Z';

// Formas: [rol, d, colorDeRelleno?, transform?]
//  a = tono principal · b = segundo tono · k = tono oscuro · w = blanco   (todas con contorno)
//  l = línea de contorno · t = «tubo» (línea gruesa de color con contorno) · r = tubo rojo
//  W = línea blanca · v = relleno blanco sin contorno · h = brillo · H = línea de brillo · d = detalle oscuro · s = sombra
const ICONS = {
  moneda: { c: Y, d: [['a', ci(12, 12, 9.3)], ['b', ci(12, 12, 6.3), '#FFE89A'], ['k', starD(12, 12.2, 4.2, 2.1), '#F4A300'], ['H', 'M5.300 10A7 7 0 0 1 9.600 5.500']] },
  gema: { c: BLUE, d: [['a', 'M7 3.500H17L21.300 9L12 21L2.700 9Z'], ['b', 'M7 3.500H17L21.300 9H2.700Z', '#B8F1FF'], ['l', 'M2.700 9H21.300M8.800 9L12 21L15.200 9M7 3.500L8.800 9L12 3.500L15.200 9L17 3.500', null, null, 1.1], ['H', 'M6.200 7.400L7.800 5.200']] },
  estrella: { c: Y, d: [['a', STAR], ['h', 'M8.400 9.200Q9.400 6.400 11.200 6.800Q9 7.800 8.400 9.200Z'], ['H', 'M7.200 10.800L9.200 10.400L10.400 7.600']] },
  'estrella-vacia': { c: '#6E78B8', d: [['a', STAR]] },
  trofeo: { c: Y, d: [['l', 'M7 5.200H4.400V7.400a3.200 3.200 0 0 0 3.200 3.200M17 5.200H19.600V7.400a3.200 3.200 0 0 1-3.200 3.200'], ['k', 'M10.400 13.600H13.600V17.400H10.400Z'], ['a', 'M6.800 3.400H17.200V9.400a5.200 5.200 0 0 1-10.400 0Z'], ['a', rr(7, 17, 10, 3.8, 1.3)], ['H', 'M9 5.600V9.400'], ['v', starD(12.6, 8.2, 2.3, 1.1), '#FFF3B0']] },
  corazon: { c: RED, d: [['a', HEART], ['H', 'M6 8.600C6 7.300 6.900 6.400 8 6.200']] },
  'corazon-vacio': { c: '#6E78B8', d: [['a', HEART]] },
  rayo: { c: Y, d: [['a', 'M13.800 2.400L4.800 13.400H10.600L9.400 21.600L19.200 10.200H13.200Z'], ['H', 'M11.600 6.400L8.400 10.600']] },
  reloj: { c: BLUE, d: [['a', ci(12, 12, 9.3)], ['w', ci(12, 12, 6.5)], ['l', 'M12 8.200V12L14.800 13.600'], ['H', 'M5.200 9.600A7.200 7.200 0 0 1 9 5.400']] },
  cronometro: { c: ORANGE, d: [['l', 'M9.800 2.600H14.200M12 2.800V5.400M18.300 6.900L19.700 5.500'], ['a', ci(12, 13.400, 8.100)], ['w', ci(12, 13.400, 5.600)], ['t', 'M12 13.400L14.300 10.700', RED], ['d', ci(12, 13.400, 1)]] },
  candado: { c: Y, d: [['t', 'M7.800 10.400V7.600a4.200 4.200 0 0 1 8.400 0V10.400', '#DCE6FA'], ['a', rr(4.600, 10, 14.800, 11, 3)], ['d', 'M12 13.400a1.700 1.700 0 0 1 1 3.100l.500 2.300h-3l.500-2.300a1.700 1.700 0 0 1 1-3.100Z'], ['H', 'M7.200 12.200H13']] },
  'candado-abierto': { c: GREEN, d: [['t', 'M7.800 10.400V6.800a4.200 4.200 0 0 1 8.200-1.300', '#DCE6FA'], ['a', rr(4.600, 10, 14.800, 11, 3)], ['d', 'M12 13.400a1.700 1.700 0 0 1 1 3.100l.500 2.300h-3l.500-2.300a1.700 1.700 0 0 1 1-3.100Z'], ['H', 'M7.200 12.200H13']] },
  check: { c: GREEN, d: [['t', 'M4.800 12.600L9.600 17.400L19.400 6.800', null, null, 3.2]] },
  cruz: { c: RED, d: [['t', 'M6.200 6.200L17.800 17.800M17.800 6.200L6.200 17.800', null, null, 3.2]] },
  'flecha-derecha': { c: UI, d: [['t', ARROW_R, null, null, 2.6]] },
  'flecha-atras': { c: UI, d: [['t', ARROW_R, null, 'rotate(180 12 12)', 2.6]] },
  'flecha-arriba': { c: UI, d: [['t', ARROW_R, null, 'rotate(-90 12 12)', 2.6]] },
  'flecha-abajo': { c: UI, d: [['t', ARROW_R, null, 'rotate(90 12 12)', 2.6]] },
  ajustes: { c: '#A9B8E8', d: [['a', gearD(12, 12, 9.800, 7.400, 8)], ['w', ci(12, 12, 3.200)], ['H', 'M7.400 9A5.600 5.600 0 0 1 10 6.800']] },
  'sonido-on': { c: BLUE, d: [['a', SPEAKER], ['l', 'M14.800 9.200a4 4 0 0 1 0 5.600M17.600 6.600a7.700 7.700 0 0 1 0 10.800'], ['H', 'M6.800 10.800L9.600 8.400']] },
  'sonido-off': { c: '#93A0CF', d: [['a', SPEAKER], ['r', 'M15.400 9.400L20.600 14.600M20.600 9.400L15.400 14.600']] },
  'musica-on': { c: PURPLE, d: [['l', 'M9.200 17V6.200M19.200 15V4.200'], ['a', 'M9.200 5.200L19.200 3.200V6.800L9.200 8.800Z'], ['a', 'M9.300 17.200a2.900 2.300 0 1 1-5.800 0a2.900 2.300 0 1 1 5.800 0ZM19.300 15.200a2.900 2.300 0 1 1-5.800 0a2.900 2.300 0 1 1 5.800 0Z']] },
  'musica-off': { c: '#93A0CF', d: [['l', 'M9.200 17V6.200M19.200 15V4.200'], ['a', 'M9.200 5.200L19.200 3.200V6.800L9.200 8.800Z'], ['a', 'M9.300 17.200a2.900 2.300 0 1 1-5.800 0a2.900 2.300 0 1 1 5.800 0ZM19.300 15.200a2.900 2.300 0 1 1-5.800 0a2.900 2.300 0 1 1 5.800 0Z'], ['r', 'M4.200 4.600L19.800 20.200']] },
  microfono: { c: PINK, d: [['t', 'M5.600 11.400a6.400 6.400 0 0 0 12.800 0M12 17.800V21M8.600 21H15.400', '#DCE6FA', null, 2], ['a', rr(8.400, 2.400, 7.200, 12.600, 3.600)], ['H', 'M10.400 6V9.400']] },
  'altavoz-voz': { c: '#7CF5C4', d: [['w', 'M5.400 4.400H12.800a3 3 0 0 1 3 3V12a3 3 0 0 1-3 3H9.600L6.200 18.400V15H5.400a3 3 0 0 1-3-3V7.400a3 3 0 0 1 3-3Z'], ['t', 'M5.800 8.300H12M5.800 11.300H9.600', null, null, 1.2], ['t', 'M18.600 6.800a4.600 4.600 0 0 1 0 6.200M20.900 4.600a8 8 0 0 1 0 10.600', null, null, 1.3]] },
  casa: { c: ORANGE, d: [['w', 'M5 10.400H19V19.400a1.200 1.200 0 0 1-1.200 1.200H6.200A1.200 1.200 0 0 1 5 19.400Z', '#FFF1DC'], ['k', 'M10 20.600V15.400a2 2 0 0 1 4 0V20.600Z', '#8A5428'], ['a', 'M12 2.800L21.700 11.300a.900.900 0 0 1-.600 1.600H2.900a.900.900 0 0 1-.600-1.600Z'], ['H', 'M7.200 9.600L11.400 5.900']] },
  jugar: { c: GREEN, d: [['a', ci(12, 12, 9.4)], ['w', 'M9.800 7.600L16.600 12L9.800 16.400Z'], ['H', 'M5.200 9.800A7.400 7.400 0 0 1 9.200 5.200']] },
  tienda: { c: PINK, d: [['w', 'M4.800 11V19.600a1 1 0 0 0 1 1H18.200a1 1 0 0 0 1-1V11Z', '#FFF1DC'], ['k', 'M9.600 20.600V15.200H14.400V20.600Z', '#5E8BFF'], ['a', 'M5 3.600H19L21 9.200a3 3 0 0 1-6 .400a3 3 0 0 1-6 0a3 3 0 0 1-6-.400Z'], ['v', 'M9.200 3.600L8.400 9.600A3 3 0 0 0 9 9.600L9.900 3.600ZM14.800 3.600L15.600 9.600A3 3 0 0 1 15 9.600L14.100 3.600Z', '#FFFFFF']] },
  mochila: { c: '#5E8BFF', c2: Y, d: [['l', 'M9.400 4.600V4.200a2.600 2.600 0 0 1 5.200 0V4.600'], ['a', 'M5.600 9.800a6.400 6.400 0 0 1 12.800 0V18.800a2.200 2.200 0 0 1-2.200 2.200H7.800a2.200 2.200 0 0 1-2.200-2.200Z'], ['b', rr(8.200, 13, 7.600, 5.400, 1.600)], ['l', 'M5.800 10.600H18.200M12 13V14.800', null, null, 1.3], ['H', 'M8 7.600A4.400 4.400 0 0 1 10.600 5.600']] },
  misiones: { c: '#FFB347', d: [['a', rr(4.400, 4, 15.200, 17.400, 2.600)], ['w', rr(6.600, 6.800, 10.800, 12.400, 1.400)], ['k', rr(8.800, 2.400, 6.400, 3.600, 1.400), '#8D99C9'], ['t', 'M8.600 10.800L9.800 12L12 9.600M8.600 15.400L9.800 16.600L12 14.200', GREEN, null, 1.2], ['l', 'M13.800 11H15.400M13.800 15.600H15.400', null, null, 1.3]] },
  logros: { c: Y, c2: '#5E8BFF', d: [['b', 'M7.600 2.600H16.400L14.400 10H9.600Z'], ['v', 'M10.600 2.900H13.400L12.900 9.400H11.100Z', '#FFFFFF'], ['a', ci(12, 14.800, 6.500)], ['k', starD(12, 15, 3.400, 1.700), '#F4A300'], ['H', 'M7.400 13.600A4.800 4.800 0 0 1 10.400 10.600']] },
  ranking: { c: Y, d: [['b', rr(2.400, 12.400, 6.800, 8.400, 1.200), '#C7D5FF'], ['k', rr(14.800, 14.400, 6.800, 6.400, 1.200), '#E8975A'], ['a', rr(8.400, 8.400, 7.200, 12.400, 1.200)], ['a', starD(12, 4.300, 3.100, 1.500)], ['W', 'M11.200 11.800L12.300 11V15.400', '#8A5A00', null, 1.5]] },
  amigos: { c: BLUE, c2: PURPLE, d: [['b', ci(16.400, 8.200, 3.300)], ['b', 'M10.800 20a5.600 5.600 0 0 1 11.200 0Z'], ['a', ci(8.600, 9, 3.800)], ['a', 'M2 20.400a6.600 6.600 0 0 1 13.200 0Z'], ['H', 'M6.200 8.200A2.600 2.600 0 0 1 8 6.600']] },
  perfil: { c: '#7CF5C4', d: [['b', ci(12, 12, 9.400), '#DDFBF0'], ['a', ci(12, 9.400, 3.500)], ['a', 'M5.600 18.600a6.500 5.200 0 0 1 12.800 0A9.300 9.300 0 0 1 5.600 18.600Z']] },
  online: { c: BLUE, d: [['a', ci(12, 12, 9.400)], ['b', 'M9 4.200C7.600 5.800 9.600 7.600 8.400 9.200S5 10 4 11.600A8 8 0 0 1 9 4.200ZM14.600 9.600C16.200 8.800 18 10 19.800 9.800A8.200 8.200 0 0 1 17.200 18.400C15.800 17.200 16.600 15.200 15 14.200S12.800 10.600 14.600 9.600Z', '#7CF5C4'], ['H', 'M5.200 9.800A7.400 7.400 0 0 1 7.600 6.200']] },
  sala: { c: Y, d: [['t', 'M11.400 12L19.800 20.400M16.200 16.800L18.400 14.600M18.600 19.200L20.400 17.400', null, null, 2.2], ['a', ci(8, 8.400, 5)], ['w', ci(7.300, 7.700, 1.700), '#2B2F6B']] },
  clase: { c: TEAL, d: [['l', 'M8.400 16.600L6.800 21M15.600 16.600L17.200 21M12 16.600V19.200'], ['a', rr(2.600, 3.800, 18.800, 12.800, 1.800)], ['W', 'M6 8H11.400M6 11.400H14.400', null, null, 1.5], ['v', 'M16.400 12.600l.700 1.500l1.600.200l-1.200 1.100l.300 1.600l-1.400-.800l-1.400.800l.300-1.600l-1.200-1.100l1.600-.200Z', '#FFE66D'], ['k', rr(2.200, 15.200, 19.600, 2.200, 1), '#C98A4B']] },
  aventura: { c: RED, c2: Y, d: [['b', 'M8.400 13.600L10.400 15.600C9.800 18.200 7 19.800 3.800 20.200C4.200 17 5.800 14.200 8.400 13.600Z'], ['a', 'M9.800 9.400L5.200 9.800L3.200 13L8.200 12.400ZM14.600 14.200L14.200 18.800L11 20.800L11.600 15.800Z'], ['w', 'M20.700 3.300C16.200 3 12.600 4.600 10.200 8.400L8 12.400L11.600 16L15.600 13.800C19.400 11.400 21 7.800 20.700 3.300Z'], ['a', ci(15.300, 8.700, 2), BLUE], ['a', 'M20.700 3.300C19 3.200 17.500 3.400 16.200 3.800L20.200 7.800C20.600 6.500 20.800 5 20.700 3.300Z']] },
  calendario: { c: RED, d: [['w', rr(3.200, 4.800, 17.600, 16, 2.800)], ['a', 'M3.200 9.800V7.600a2.800 2.800 0 0 1 2.800-2.800H18a2.800 2.800 0 0 1 2.800 2.800V9.800Z'], ['l', 'M8 3V6.400M16 3V6.400'], ['a', starD(12, 15.200, 3.600, 1.800), Y]] },
  cerebro: { c: '#FF8FB1', d: [['a', 'M9 3.600a3.300 3.300 0 0 0-3.300 2.600a3.400 3.400 0 0 0-2.300 5.200a3.600 3.600 0 0 0 1.300 5.600a3.400 3.400 0 0 0 4.300 3.400a3 3 0 0 0 3-1.200a3 3 0 0 0 3 1.200a3.400 3.400 0 0 0 4.300-3.400a3.600 3.600 0 0 0 1.300-5.600a3.400 3.400 0 0 0-2.300-5.200A3.300 3.300 0 0 0 15 3.600a3 3 0 0 0-3 1.500a3 3 0 0 0-3-1.500Z'], ['l', 'M12 5.200V19M8 9.200c1.300 0 2.100.900 2.100 2.100M16 9.200c-1.300 0-2.100.900-2.100 2.100M7 14.800c1.100.600 2.300.300 2.900-.600M17 14.800c-1.100.600-2.300.300-2.900-.600', null, null, 1.3], ['H', 'M6.200 8.200A2.400 2.400 0 0 1 8 6.200']] },
  ruleta: { c: PURPLE, c2: Y, d: [['a', ci(12, 13, 8.600)], ['v', wedges(12, 13, 7.400, 8, 0), Y], ['w', ci(12, 13, 2.100)], ['a', 'M9.800 2.400H14.200L12 6.800Z', RED]] },
  regalo: { c: PINK, c2: Y, d: [['a', rr(4, 10.600, 16, 10.200, 1.800)], ['b', 'M10.400 10.600H13.600V20.800H10.400Z'], ['a', rr(2.800, 7, 18.400, 4.400, 1.400)], ['b', 'M10.400 7H13.600V11.400H10.400Z'], ['b', 'M12 7C10.400 2.800 5.400 3.400 7 6.200C7.800 7 10 7 12 7ZM12 7C13.600 2.800 18.600 3.400 17 6.200C16.200 7 14 7 12 7Z']] },
  fuego: { c: '#FF7B1C', c2: '#FFD84A', d: [['a', 'M12.600 2.200C13.200 6 18.200 8 18.200 13.600A6.200 6.200 0 0 1 5.800 13.600C5.800 11.200 7 9.400 8.200 8.400C8.600 9.800 9.200 10.800 10.200 11.200C10 8 11 4.600 12.600 2.200Z'], ['b', 'M12 12.800C13.400 14.400 14.800 15.400 14.800 17.200A2.800 2.800 0 0 1 9.200 17.200C9.200 15.600 10.800 14.600 12 12.800Z']] },
  escudo: { c: '#5E8BFF', d: [['a', SHIELD], ['b', 'M12 5.200V18.900C8.900 17.500 6.600 15 6.600 11.400V7.100Z', '#A9C2FF'], ['H', 'M7.400 8.400L9.800 7.500']] },
  '50-50': { c: PINK, d: [['w', 'M8 15L16.800 3.200C17.600 4.800 17.200 6.600 16 8L10.400 15.800Z', '#E6ECFF'], ['w', 'M16 15L7.200 3.200C6.400 4.800 6.800 6.600 8 8L13.600 15.800Z', '#E6ECFF'], ['a', ci(6.600, 17.200, 3.200)], ['a', ci(17.400, 17.200, 3.200)], ['v', ci(6.600, 17.200, 1.200), '#2B2F6B'], ['v', ci(17.400, 17.200, 1.200), '#2B2F6B'], ['d', ci(12, 10.600, 0.900)]] },
  copo: { c: '#8FE3FF', d: [['t', flakeD(), null, null, 1.8]] },
  x2: { c: '#B36BFF', d: [['a', ci(12, 12, 9.400)], ['W', 'M6.400 9.800L10.400 14.600M10.400 9.800L6.400 14.600M13 10.600a2.300 2.300 0 1 1 3.900 1.700L13 15.800H17.800', null, null, 2], ['H', 'M5.200 9.800A7.400 7.400 0 0 1 8.400 5.600']] },
  saltar: { c: BLUE, d: [['a', 'M3.600 6.400L10.800 12L3.600 17.600Z'], ['a', 'M11.400 6.400L18.600 12L11.400 17.600Z'], ['t', 'M20.600 6.600V17.400', null, null, 1.6]] },
  siguiente: { c: GREEN, d: [['a', ci(12, 12, 9.400)], ['W', 'M7.600 12H16M12.600 8.200L16.400 12L12.600 15.800', null, null, 2.2], ['H', 'M5.200 9.800A7.400 7.400 0 0 1 8.400 5.600']] },
  pausa: { c: Y, d: [['a', rr(5.600, 4.600, 4.800, 14.800, 1.800)], ['a', rr(13.600, 4.600, 4.800, 14.800, 1.800)], ['H', 'M7.200 7V12M15.200 7V12']] },
  editar: { c: Y, d: [['a', 'M5.400 15.200L15.400 5.200L18.800 8.600L8.800 18.600Z'], ['w', 'M4 20L5.400 15.200L8.800 18.600Z', '#FFE0B8'], ['a', 'M15.400 5.200L17.200 3.400a1.500 1.500 0 0 1 2.100 0L20.600 4.700a1.500 1.500 0 0 1 0 2.100L18.800 8.600Z', PINK], ['d', 'M4 20L4.700 17.600L6.400 19.300Z'], ['H', 'M8 14.600L14.600 8']] },
  borrar: { c: '#FF6B81', d: [['l', 'M9.600 5.200V4a1.200 1.200 0 0 1 1.200-1.200h2.400a1.200 1.200 0 0 1 1.200 1.200V5.200'], ['a', 'M5.800 8H18.200L17.200 19.200a2 2 0 0 1-2 1.800H8.800a2 2 0 0 1-2-1.800Z'], ['k', rr(4, 5, 16, 3.400, 1.300)], ['W', 'M10 11.400V17.200M14 11.400V17.200', null, null, 1.5]] },
  anadir: { c: GREEN, d: [['a', ci(12, 12, 9.400)], ['W', 'M12 7.400V16.600M7.400 12H16.600', null, null, 2.4], ['H', 'M5.200 9.800A7.400 7.400 0 0 1 8.400 5.600']] },
  compartir: { c: BLUE, d: [['l', 'M8.400 10.800L15.600 6.800M8.400 13.200L15.600 17.200'], ['a', ci(6, 12, 3.100)], ['a', ci(18, 5.600, 3.100)], ['a', ci(18, 18.400, 3.100)]] },
  copiar: { c: '#7FB0FF', d: [['b', rr(8.400, 3.200, 12.200, 14, 2.400)], ['a', rr(3.400, 6.800, 12.200, 14, 2.400)], ['W', 'M6.600 11H12.400M6.600 14.200H12.400M6.600 17.400H10', null, null, 1.3]] },
  info: { c: BLUE, d: [['a', ci(12, 12, 9.400)], ['W', 'M12 11.200V16.600', null, null, 2.4], ['v', ci(12, 7.600, 1.400)], ['H', 'M5.200 9.800A7.400 7.400 0 0 1 8.400 5.600']] },
  ayuda: { c: PURPLE, d: [['a', ci(12, 12, 9.400)], ['W', 'M9.300 9.600a2.800 2.800 0 1 1 4.200 2.300c-1 .600-1.500 1.100-1.500 2.200', null, null, 2.2], ['v', ci(12, 17.100, 1.300)], ['H', 'M5.200 9.800A7.400 7.400 0 0 1 8.400 5.600']] },
  salir: { c: ORANGE, d: [['a', rr(3.400, 3.200, 9.600, 17.600, 2.200)], ['d', ci(10, 12, 0.900)], ['t', 'M13.400 12H20.600M17.600 8.600L21 12L17.600 15.400', null, null, 1.8]] },
  adultos: { c: TEAL, d: [['a', SHIELD], ['v', `${ci(10.200, 9.200, 1.900)}M7.200 16a3 3 0 0 1 6 0Z${ci(15.300, 11.400, 1.400)}M13.200 16a2.100 2.100 0 0 1 4.200 0Z`], ['H', 'M7.200 8.200L9 7.500']] },
  robot: { c: '#8EC5FF', d: [['l', 'M12 7.600V4.800'], ['a', ci(12, 3.700, 1.500), Y], ['k', rr(2, 11.200, 2.600, 4.800, 1.100)], ['k', rr(19.400, 11.200, 2.600, 4.800, 1.100)], ['a', rr(4.400, 7.400, 15.200, 12.200, 3.600)], ['w', rr(6.800, 10, 10.400, 7, 2.400), '#1D2B6B'], ['v', `${ci(9.600, 12.800, 1.200)}${ci(14.400, 12.800, 1.200)}`, '#7CF5C4'], ['W', 'M10.400 15.200Q12 16.200 13.600 15.200', '#7CF5C4', null, 1.1]] },
  corona: { c: Y, d: [['a', 'M3.400 7.600L7.800 11.600L12 4.800L16.200 11.600L20.600 7.600L19 18.800H5Z'], ['b', rr(4.600, 16.200, 14.800, 3.400, 1.200), '#FFE89A'], ['a', ci(12, 13, 1.500), RED], ['H', 'M6 10.600L7.600 13.400']] },
  mapa: { c: GREEN, d: [['a', 'M3 6.200L9 3.800V17.800L3 20.200Z'], ['w', 'M9 3.800L15 6.200V20.200L9 17.800Z', '#FFF3C4'], ['a', 'M15 6.200L21 3.800V17.800L15 20.200Z', BLUE], ['W', 'M5.200 15.600Q6.400 11.800 9.200 13.400T13.200 14.200', RED, null, 1.5], ['a', 'M16.600 15.200C14.200 12.400 13.200 10.900 13.200 9.200a3.400 3.400 0 0 1 6.800 0C20 10.900 19 12.400 16.600 15.200Z', RED], ['v', ci(16.600, 9.200, 1.200)], ['H', 'M4.600 8V11.600']] },
  bandera: { c: RED, d: [['a', 'M6.200 4.600C8.800 3 11.200 5.800 14 4.800C15.800 4.200 17.600 4.200 19.800 5.200V13.200C17.600 12.200 15.800 12.200 14 12.800C11.200 13.800 8.800 11 6.200 12.600Z'], ['t', 'M5.400 3.200V21', '#C7D5FF', null, 1.7], ['H', 'M8.200 6.200C9.600 5.600 10.800 6.400 12.200 6.800']] },
  descargar: { c: BLUE, d: [['t', 'M12 3.400V14.400M7.600 10.200L12 14.600L16.400 10.200M4.200 16V18.600a1.800 1.800 0 0 0 1.800 1.800H18a1.800 1.800 0 0 0 1.800-1.800V16', null, null, 2.2]] },
  subir: { c: GREEN, d: [['t', 'M12 14.600V3.600M7.600 7.800L12 3.400L16.400 7.800M4.200 16V18.600a1.800 1.800 0 0 0 1.800 1.800H18a1.800 1.800 0 0 0 1.800-1.800V16', null, null, 2.2]] },
  imagen: { c: BLUE, d: [['a', rr(2.600, 4.200, 18.800, 15.600, 2.800)], ['w', rr(5, 6.600, 14, 10.800, 1.200), '#DFF6FF'], ['v', ci(15.400, 9.800, 1.700), Y], ['v', 'M5 16.200V14.600L9.400 10.200L13.400 14.200L15.400 12.400L19 15.800V16.200a1.200 1.200 0 0 1-1.200 1.200H6.200A1.200 1.200 0 0 1 5 16.200Z', '#38A169']] },
  camara: { c: PURPLE, d: [['k', 'M8.200 6.600L9.600 3.800H14.400L15.800 6.600Z'], ['a', rr(2.600, 6.400, 18.800, 13.400, 2.800)], ['w', ci(12, 13, 4.700)], ['b', ci(12, 13, 2.900), '#4CC9F0'], ['v', ci(10.900, 11.900, 0.900)], ['v', ci(18.500, 9.300, 0.900)]] },
  buscar: { c: BLUE, d: [['t', 'M15.200 15.200L20.400 20.400', '#FFB347', null, 2.4], ['b', ci(10.200, 10.200, 6.600), '#DDF6FF'], ['H', 'M6.600 9A4 4 0 0 1 9 6.600']] },
  recargar: { c: BLUE, d: [['t', 'M19.200 13a7.300 7.300 0 1 1-2.100-6.200M19.600 3.600V7.600H15.600', null, null, 2.2]] },
  juegos: { c: BLUE, d: [['a', rr(2.800, 2.800, 8.400, 8.400, 2.600)], ['a', rr(12.800, 2.800, 8.400, 8.400, 2.600), Y], ['a', rr(2.800, 12.800, 8.400, 8.400, 2.600), PINK], ['a', rr(12.800, 12.800, 8.400, 8.400, 2.600), GREEN], ['H', 'M5 6.600V5.400M15 6.600V5.400M5 16.600V15.400M15 16.600V15.400']] },
  crucigrama: { c: BLUE, d: [['a', rr(1.600, 1.600, 4.800, 4.800, 1.300)], ['a', rr(12.400, 1.600, 4.800, 4.800, 1.300)], ['a', rr(12.400, 7.000, 4.800, 4.800, 1.300)], ['a', rr(17.800, 7.000, 4.800, 4.800, 1.300)], ['a', rr(1.600, 12.400, 4.800, 4.800, 1.300)], ['a', rr(12.400, 17.800, 4.800, 4.800, 1.300)], ['a', rr(17.800, 17.800, 4.800, 4.800, 1.300)], ['a', rr(7.000, 1.600, 4.800, 4.800, 1.300), Y], ['a', rr(7.000, 7.000, 4.800, 4.800, 1.300), Y], ['a', rr(7.000, 12.400, 4.800, 4.800, 1.300), Y], ['a', rr(7.000, 17.800, 4.800, 4.800, 1.300), Y]] },
  menu: { c: UI, d: [['t', 'M4.600 6.600H19.400M4.600 12H19.400M4.600 17.400H19.400', null, null, 2.2]] },
  ojo: { c: BLUE, d: [['w', 'M2.400 12C4.600 7.800 8 5.600 12 5.600S19.400 7.800 21.600 12C19.400 16.200 16 18.400 12 18.400S4.600 16.200 2.400 12Z'], ['a', ci(12, 12, 3.600)], ['d', ci(12, 12, 1.500)], ['v', ci(10.900, 10.900, 0.800)]] },
  'ojo-off': { c: '#93A0CF', d: [['w', 'M2.400 12C4.600 7.800 8 5.600 12 5.600S19.400 7.800 21.600 12C19.400 16.200 16 18.400 12 18.400S4.600 16.200 2.400 12Z'], ['a', ci(12, 12, 3.600)], ['r', 'M4.600 4.600L19.400 19.400']] },
  'sin-conexion': { c: '#93A0CF', d: [['t', 'M3 9.600a13 13 0 0 1 18 0M6.200 13a8.400 8.400 0 0 1 11.600 0M9.400 16.200a3.800 3.800 0 0 1 5.200 0', null, null, 1.8], ['d', ci(12, 19.400, 1.300)], ['r', 'M5 4.400L19 20']] },
  'pantalla-completa': { c: UI, d: [['t', 'M4.200 9.400V4.200H9.400M14.600 4.200H19.800V9.400M19.800 14.600V19.800H14.600M9.400 19.800H4.200V14.600', null, null, 2.2]] },
  planeta: { c: PURPLE, c2: Y, d: [['t', 'M3.200 12A9.200 3.200 0 0 1 20.800 12', Y, 'rotate(-22 12 12)', 1.5], ['a', ci(12, 12, 6.400)], ['H', 'M8 10.400A4.400 4.400 0 0 1 10.200 8'], ['t', 'M3.200 12A9.200 3.200 0 0 0 20.800 12', Y, 'rotate(-22 12 12)', 1.5]] },
  triangulo: { c: '#FFFFFF', flat: true, d: [['a', TRI]] },
  rombo: { c: '#FFFFFF', flat: true, d: [['a', ROM]] },
  circulo: { c: '#FFFFFF', flat: true, d: [['a', ci(12, 12, 9.200)]] },
  cuadrado: { c: '#FFFFFF', flat: true, d: [['a', rr(3.400, 3.400, 17.200, 17.200, 3.200)]] },
};
const CHESTS = { 'cofre-madera': 'wood', 'cofre-plata': 'silver', 'cofre-oro': 'gold' };
const ALIASES = {
  xp: 'estrella', coleccion: 'mochila', medalla: 'logros', podio: 'ranking', globo: 'online', llave: 'sala', pizarra: 'clase', cohete: 'aventura',
  repaso: 'cerebro', racha: 'fuego', tijeras: '50-50', 'cincuenta': '50-50', congelar: 'copo', doble: 'x2', 'añadir': 'anadir', mas: 'anadir', cerrar: 'cruz',
  'escudo-familia': 'adultos', bot: 'robot', 'bandera-equipo': 'bandera', equipo: 'bandera', vida: 'corazon', 'flecha-izquierda': 'flecha-atras', atras: 'flecha-atras',
  volver: 'flecha-atras', coin: 'moneda', gem: 'gema', star: 'estrella', lupa: 'buscar', papelera: 'borrar', lapiz: 'editar', engranaje: 'ajustes', reintentar: 'recargar',
  voz: 'altavoz-voz', play: 'jugar', home: 'casa', inicio: 'casa', 'cofre': 'cofre-madera',
  // comodines por id de POWERUPS
  fifty: '50-50', freeze: 'copo', double: 'x2', shield: 'escudo', skip: 'saltar',
};
const canon = (name) => (ICONS[name] || CHESTS[name] ? name : ALIASES[name] ?? null);

/** Nombres canónicos de todos los iconos. */
export const listIcons = () => [...Object.keys(ICONS), ...Object.keys(CHESTS)];
export const hasIcon = (name) => canon(name) != null;

/**
 * Icono del juego.
 * @param {string} name  nombre canónico o alias (ver listIcons())
 * @param {{size?:number|string|null, mono?:boolean, color?:string, title?:string, open?:boolean}} o
 *   open solo aplica a los cofres (versión abierta).
 */
export function icon(name, { size = 24, mono = false, color, title, open = false } = {}) {
  const key = canon(name);
  if (key && CHESTS[key]) { const s0 = chestEl(CHESTS[key], { size, open, title }); s0.classList.add('tga-icon'); s0.setAttribute('viewBox', '0 -12 200 200'); if (size != null) s0.setAttribute('height', size); return s0; }
  const def = ICONS[key] ?? ICONS.ayuda;
  const s = root('0 0 24 24', { size, title, cls: `tga-icon tga-icon--${key ?? 'desconocido'}` });
  const c = color ?? def.c, c2 = def.c2 ?? tint(c, 0.5), I = def.flat ? 'none' : ink(c, 0.4), SWD = 1.7, cc = 'currentColor';
  let grad = null;
  const main = () => {
    if (mono) return cc;
    if (!grad) { const d = defs(); s.insertBefore(d.el, s.firstChild); grad = def.flat ? d.lin([[0, c], [1, mix(c, '#B9C4EE', 0.45)]]) : d.lin([[0, tint(c, 0.34)], [0.55, c], [1, shade(c, 0.16)]]); }
    return grad;
  };
  const out = [];
  for (const [role, dd, ov, tr, w] of def.d) {
    const t = tr ? { transform: tr } : null;
    let n = null;
    if (mono) {
      const fo = { a: 0.3, b: 0.14, k: 0.5 }[role];
      if (fo && def.flat) n = P(dd, cc, t);
      else if (fo) n = P(dd, cc, { 'fill-opacity': fo, ...stroke(cc, SWD), ...t });
      else if (role === 'w') n = P(dd, null, { ...stroke(cc, SWD), ...t });
      else if (role === 'l') n = P(dd, null, { ...stroke(cc, w ?? SWD), ...t });
      else if (role === 't' || role === 'r') n = P(dd, null, { ...stroke(cc, Math.max(1.7, (w ?? 2) * 0.9)), ...t });
      else if (role === 'W') n = P(dd, null, { ...stroke(cc, (w ?? 2) * 0.9), ...t });
      else if (role === 'v' || role === 'd') n = P(dd, cc, t);
    } else {
      switch (role) {
        case 'a': n = P(dd, ov ?? main(), { ...stroke(ov ? ink(ov, 0.4) : I, SWD), ...t }); break;
        case 'b': n = P(dd, ov ?? c2, { ...stroke(I, SWD), ...t }); break;
        case 'k': n = P(dd, ov ?? shade(c, 0.24), { ...stroke(I, SWD), ...t }); break;
        case 'w': n = P(dd, ov ?? '#FFFFFF', { ...stroke(I, SWD), ...t }); break;
        case 'l': n = P(dd, null, { ...stroke(I, w ?? SWD), ...t }); break;
        case 't': n = [P(dd, null, { ...stroke(ov ? ink(ov, 0.4) : I, (w ?? 2) + 2.2), ...t }), P(dd, null, { ...stroke(ov ?? c, w ?? 2), ...t })]; break;
        case 'r': n = [P(dd, null, { ...stroke(ink(RED, 0.4), 4), ...t }), P(dd, null, { ...stroke(RED, 1.9), ...t })]; break;
        case 'W': n = P(dd, null, { ...stroke(ov ?? '#FFFFFF', w ?? 2), ...t }); break;
        case 'v': n = P(dd, ov ?? '#FFFFFF', t); break;
        case 'h': n = P(dd, '#FFFFFF', { opacity: 0.6, ...t }); break;
        case 'H': n = P(dd, null, { ...stroke('#FFFFFF', 1.3, { opacity: 0.7 }), ...t }); break;
        case 'd': n = P(dd, I === 'none' ? '#2B2F6B' : I, t); break;
        case 's': n = P(dd, I, { opacity: 0.18, ...t }); break;
      }
    }
    if (n) out.push(n);
  }
  s.appendChild(g(null, out));
  return s;
}

/** Moneda grande ilustrada (la del contador y las recompensas). */
export function coinEl({ size = 64, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 100 100', { size, title, cls: 'tga-coin' });
  s.appendChild(d.el);
  const rim = d.lin([[0, '#FFF3B0'], [0.45, '#FFD23F'], [1, '#F08A00']], 0.2, 0, 0.8, 1);
  const face = d.rad([[0, '#FFF8C9'], [0.55, '#FFD84A'], [1, '#FFB21A']], 0.36, 0.3, 0.8);
  const I = '#9A5B00';
  s.appendChild(g({ class: animated ? 'tga-coin-spin' : null }, [
    C(50, 54, 42, '#C97700', stroke(I, 3)),                                     // canto (grosor)
    C(50, 49, 42, rim, stroke(I, 3)),
    C(50, 49, 33, face, { stroke: '#E89A00', 'stroke-width': 2.6 }),
    P('M22 49A28 28 0 0 1 50 21', null, stroke('#FFFFFF', 2.6, { opacity: 0.6 })),
    P(starD(50, 53.500, 19, 9.600), '#C97700', { opacity: 0.55 }),              // sombra del relieve
    P(starD(50, 50.500, 19, 9.600), d.lin([[0, '#FFE680'], [1, '#FFA51F']]), stroke('#D98200', 2.4)),
    P(starD(50, 50.500, 19, 9.600), null, { stroke: '#FFF8C9', 'stroke-width': 1.3, opacity: 0.8, transform: 'translate(-0.8 -1.2)', 'stroke-linejoin': 'round' }),
    P('M17 38A36 36 0 0 1 38 15', null, stroke('#FFFFFF', 4.6, { opacity: 0.8 })), C(14.500, 46, 2.3, '#FFFFFF', { opacity: 0.8 }),
    P('M83 60A36 36 0 0 1 66 81', null, stroke('#FFF3B0', 2.6, { opacity: 0.5 })),
    spark(80, 20, 9, '#FFFFFF', { stroke: I, 'stroke-width': 1.4, 'stroke-linejoin': 'round', class: animated ? 'tga-twinkle' : null }),
  ]));
  return s;
}

/** Gema grande ilustrada. */
export function gemEl({ size = 64, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 100 100', { size, title, cls: 'tga-gem' });
  s.appendChild(d.el);
  const I = '#12589C';
  const facet = (dd, c, more) => P(dd, c, more);
  s.appendChild(g({ class: animated ? 'tga-gem-shine' : null }, [
    C(50, 54, 46, d.rad([[0, '#7FE7FF', 0.45], [1, '#7FE7FF', 0]], 0.5, 0.5, 0.5)),
    P('M27 14H73L94 39L50 92L6 39Z', '#3AA9F5', stroke(I, 3.4)),
    facet('M27 14L36 39H6Z', '#8CE4FF'), facet('M27 14H50L36 39Z', '#C9F6FF'), facet('M50 14L64 39H36Z', '#9BEAFF'),
    facet('M50 14H73L64 39Z', '#63CFFF'), facet('M73 14L94 39H64Z', '#3AA9F5'),
    facet('M6 39H36L50 92Z', '#4FC3FF'), facet('M36 39H64L50 92Z', '#2E9BEF'), facet('M64 39H94L50 92Z', '#1F78D6'),
    P('M6 39H94M27 14L36 39L50 14L64 39L73 14M36 39L50 92L64 39', null, { stroke: '#E9FBFF', 'stroke-width': 1.5, opacity: 0.75, 'stroke-linejoin': 'round' }),
    P('M27 14H73L94 39L50 92L6 39Z', null, stroke(I, 3.4)),
    P('M30 19H46L40 31H22Z', '#FFFFFF', { opacity: 0.75 }), P('M20 45H32L40 66Z', '#FFFFFF', { opacity: 0.35 }),
    g({ fill: '#FFFFFF', stroke: I, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, [spark(84, 16, 9, undefined, { class: animated ? 'tga-twinkle' : null }), spark(13, 68, 5.5, undefined, { class: animated ? 'tga-twinkle tga-d3' : null })]),
  ]));
  return s;
}
