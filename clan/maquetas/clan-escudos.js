// MAQUETA · El escudo del clan. Todo son piezas dibujadas de antemano: 6 formas × 6 fondos × 12 figuras × 8 parejas de color. Nadie sube ni escribe nada.
//   escudoEl({ forma, fondo, figura, color, nivel })   viewBox 0 0 200 232 · nivel 1-4 plata, 5-9 oro, 10 cristal (en el juego: hasta 4 zonas, de 5 a 14 y con las 15)
import { root, defs, g, P, C, E, R, stroke, tint, shade, ink, starD, spark, eye, cheeks, polar } from '/js/art/core.js';
import { kit } from '/js/art/crucigramas/kit.js';

export const COLORES = {
  aurora: ['#2BC4A8', '#5B4BE0', '#FFD166'], brasa: ['#FF7A3D', '#C22D63', '#FFE08A'], cielo: ['#3FA9FF', '#2547C9', '#FFF0B0'], bosque: ['#4CC46A', '#13795F', '#FFE27A'],
  uva: ['#A56BFF', '#5A27B8', '#7BF0E0'], sol: ['#FFC93C', '#F0851E', '#7A2E8E'], rosa: ['#FF7DB4', '#C4307F', '#FFF1A8'], noche: ['#5667C9', '#1D2468', '#FFD166'],
};
const FORMAS = {
  clasico: 'M100 12Q142 36 184 30Q192 118 162 164Q140 198 100 220Q60 198 38 164Q8 118 16 30Q58 36 100 12Z',
  puntas: 'M100 10L126 32H182V122Q178 180 100 222Q22 180 18 122V32H74Z',
  redondo: 'M100 18A98 98 0 1 1 99.8 18Z',
  hexagono: 'M88 15Q100 8 112 15L178 53Q190 60 190 74V156Q190 170 178 177L112 215Q100 222 88 215L22 177Q10 170 10 156V74Q10 60 22 53Z',
  estandarte: 'M20 22Q20 14 28 14H172Q180 14 180 22V172Q180 178 174 181L104 218Q100 220 96 218L26 181Q20 178 20 172Z',
  flor: 'M100 14Q124 6 138 28Q166 22 172 50Q198 66 184 94Q198 122 176 140Q176 170 146 174Q132 204 100 220Q68 204 54 174Q24 170 24 140Q2 122 16 94Q2 66 28 50Q34 22 62 28Q76 6 100 14Z',
};
const FONDOS = {
  liso: () => null,
  partido: (k, c) => P('M100 0H200V232H100Z', c, { opacity: 0.9 }),
  banda: (k, c) => P('M-10 150L150-10H214L-10 214Z', c, { opacity: 0.85 }),
  rayos: (k, c) => P(Array.from({ length: 8 }, (_, i) => { const a = polar(100, 112, 170, i * 45 - 11), b = polar(100, 112, 170, i * 45 + 11); return `M100 112L${a.join(' ')}L${b.join(' ')}Z`; }).join(''), c, { opacity: 0.6 }),
  montes: (k, c) => [P('M-10 232V150L46 104L92 146L140 92L210 150V232Z', c), P('M46 104L30 118L46 128L60 118ZM140 92L122 112L140 126L158 108Z', '#FFFFFF', { opacity: 0.75 })],
  olas: (k, c) => [150, 172, 194].map((y, i) => P(`M-20 ${y}q20-20 40 0t40 0t40 0t40 0t40 0t40 0V240H-20Z`, i % 2 ? shade(c, 0.12) : c)),
};
/* Las figuras: dentro de ±46 alrededor del 0,0 */
const FIGURAS = {
  estrella: (k) => [P(starD(0, 2, 44, 21), k.r('#FFD23F'), k.o('#E39A00', 5)), eye(-9, 0, 4.5), eye(9, 0, 4.5), P('M-6 11Q0 17 6 11', null, stroke('#8A5200', 3.2))],
  tortuga: (k) => { const c = '#4FC97E'; return [P('M-26 22L-38 40Q-26 46-16 28M20 24L30 42Q42 40 32 18M-34 8L-52 12L-36 18Z', k.v(c), k.o(c, 4.5)), P('M24 6Q28-16 44-22Q62-22 61-4Q58 14 34 18Z', k.v(c, 0.3, 0.12), k.o(c, 5)), P('M-40 16Q-40-36-4-38Q32-36 34 16Q-4 32-40 16Z', k.v('#8F6BE8', 0.24, 0.2), k.o('#5A3BB8', 5)), P('M-38 14Q-4 28 33 14', null, stroke('#FFE08A', 6)), P(starD(-4, -8, 15, 7), '#FFD23F', stroke('#B87A00', 3)), P('M-32-4L-20-2M12-2L25-6M-14-34L-10-26', null, stroke('#C9B3FF', 3.5)), eye(48, -8, 4.6), P('M42 3Q48 8 55 2', null, stroke(ink(c), 3))]; },
  buho: (k) => { const c = '#B98657'; return [P('M-32-24L-34-44L-14-34Q0-38 14-34L34-44L32-24Q42 38 0 42Q-42 38-32-24Z', k.v(c), k.o(c, 5)), P('M-18 14Q0 4 18 14Q20 36 0 37Q-20 36-18 14Z', '#F6E3C2'), P('M-9 20l4 4l4-4M1 20l4 4l4-4M-4 28l4 4l4-4', null, stroke('#C79B68', 2.6)), C(-14, -13, 14, '#FFFFFF', k.o(c, 3.5)), C(14, -13, 14, '#FFFFFF', k.o(c, 3.5)), eye(-13, -12, 7), eye(13, -12, 7), P('M-5-1H5L0 9Z', '#FFB02E', stroke('#B36B00', 2.5))]; },
  faro: (k) => [P('M8-30L58-48V-10Z', '#FFF3B0', { opacity: 0.75 }), P('M-8-30L-58-48V-10Z', '#FFF3B0', { opacity: 0.75 }), P('M-22 44L-13-16H13L22 44Z', k.h('#FFFFFF', 0, 0.16), k.o('#8AA0C0', 5)), P('M-17.500 14L-15-3H15L17.500 14ZM-22 44L-19.800 29H19.800L22 44Z', '#F0566F'), R(-18, -21, 36, 7, 3, '#465178', k.o('#465178', 3)), R(-11, -38, 22, 17, 3, k.vv('#FFFDE0', '#FFD23F'), k.o('#465178', 4)), P('M-16-38L0-52L16-38Z', k.v('#F0566F'), k.o('#F0566F', 4))],
  brujula: (k) => [C(0, 0, 42, k.v('#FFD166'), k.o('#E0A21E', 5)), C(0, 0, 31, '#FFFDF2', k.o('#E0A21E', 3)), P(starD(0, 0, 28, 7, 4), '#C9D3F0'), g({ transform: 'rotate(28)' }, [P('M0-29L9 0H-9Z', '#F0566F', stroke('#9C1F3B', 2.5)), P('M0 29L9 0H-9Z', '#5A79E8', stroke('#25408F', 2.5))]), C(0, 0, 5, '#FFFFFF', stroke('#3A4470', 3))],
  cohete: (k) => [P('M-10 30Q-18 50 0 60Q18 50 10 30Z', k.vv('#FFE27A', '#FF7A3D')), P('M-15 6Q-36 16-34 38L-14 28ZM15 6Q36 16 34 38L14 28Z', k.v('#F0566F'), k.o('#F0566F', 4.500)), P('M0-52Q22-30 18 8L13 31H-13L-18 8Q-22-30 0-52Z', k.h('#FFFFFF', 0, 0.16), k.o('#7E8DB8', 5)), P('M0-52Q14-38 17.500-20H-17.500Q-14-38 0-52Z', '#F0566F'), C(0, -5, 10, k.vv('#CFF4FF', '#3FA9E8'), k.o('#465178', 4))],
  arbol: (k) => [P('M-6 44Q-1 20-3 2H5Q4 22 10 44Z', k.h('#A8703F'), k.o('#A8703F', 4.500)), P('M-2 16Q-34 18-36-6Q-46-28-22-36Q-10-54 8-44Q36-46 38-20Q46 4 24 12Q10 22-2 16Z', k.r('#58C97B'), k.o('#2F8F58', 5)), P('M10-38A20 20 0 1 0 22-6A15 15 0 0 1 10-38Z', '#FFF0A8', stroke('#C9A03A', 2.500)), spark(-20, -14, 6), spark(24, -26, 4)],
  planeta: (k) => [C(0, 0, 30, k.r('#FF9F5A'), k.o('#D9622B', 5)), P('M-28-8Q0 4 28-8M-29 8Q0 20 27 10', null, stroke('#FFD9A8', 6, { opacity: 0.8 })), P('M-27-9Q-62 22-48 27Q-22 32 28-2Q58-24 46-29Q40-32 27-24', null, stroke('#6B3BC4', 12)), P('M-27-9Q-62 22-48 27Q-22 32 28-2Q58-24 46-29Q40-32 27-24', null, stroke('#C9A2FF', 6.500)), eye(-9, -9, 4.200), eye(9, -11, 4.200)],
  pulpo: (k) => { const c = '#FF7FA8'; return [P('M-24 8Q-46 18-42 36Q-32 40-28 28M24 8Q46 18 42 36Q32 40 28 28M-12 14Q-22 34-14 44M12 14Q22 34 14 44M0 16V46', null, k.o(c, 15)), P('M-24 8Q-46 18-42 36Q-32 40-28 28M24 8Q46 18 42 36Q32 40 28 28M-12 14Q-22 34-14 44M12 14Q22 34 14 44M0 16V46', null, stroke(c, 8)), P('M-31-8Q-32-46 0-46T31-8Q31 18 0 18T-31-8Z', k.r(c), k.o(c, 5)), eye(-11, -8, 6), eye(11, -8, 6), P('M-6 5Q0 11 6 5', null, stroke(ink(c), 3.200)), cheeks(0, 3, 20, 4, '#E0406F')]; },
  volcan: (k) => [P('M-8-16Q-26-40-16-50Q-6-44 0-54Q8-42 18-48Q24-36 8-16Z', k.vv('#FFE27A', '#FF6A3D'), k.o('#E04A2A', 4)), P('M-46 42Q-22 14-16-18Q0-10 16-18Q22 14 46 42Q0 52-46 42Z', k.v('#8D6BB0'), k.o('#5E3F86', 5)), P('M-16-18Q0-10 16-18Q17-8 20 0Q12 4 10 16Q4 10 0 22Q-6 6-12 10Q-14 0-20 0Q-17-8-16-18Z', '#FF8A3D'), eye(-9, 28, 4), eye(9, 28, 4), P('M-4 35Q0 39 4 35', null, stroke('#3B2358', 3))],
  telescopio: (k) => [P('M0 8L-22 46M0 8L22 46M0 8V44', null, k.o('#8A5B34', 11)), P('M0 8L-22 46M0 8L22 46M0 8V44', null, stroke('#D9A066', 5)), g({ transform: 'rotate(-32)' }, [R(-44, -13, 40, 22, 6, k.v('#5A79E8'), k.o('#25408F', 4.500)), R(-6, -17, 46, 30, 7, k.v('#7FA0FF'), k.o('#25408F', 4.500)), R(36, -21, 12, 38, 5, k.v('#FFD166'), k.o('#C98A12', 4))]), spark(36, -44, 9, '#FFF3B0'), spark(-34, -30, 6)],
  zorro: (k) => { const c = '#FF9340'; return [P('M-40-42L-14-28Q0-32 14-28L40-42Q46-8 30 12L0 42L-30 12Q-46-8-40-42Z', k.v(c), k.o(c, 5)), P('M-34 0Q-14-2 0 18Q14-2 34 0Q30 14 0 40Q-30 14-34 0Z', '#FFF7EC'), P('M-34-32L-20-24L-33-14ZM34-32L20-24L33-14Z', '#7A3A1E'), eye(-14, -4, 5), eye(14, -4, 5), E(0, 28, 6, 4.500, '#3A2036')]; },
  robot: (k) => [P('M0-34V-46', null, k.o('#5E6E84', 8)), C(0, -48, 6, '#F0566F', k.o('#A82038', 3)), R(-36, -34, 72, 58, 16, k.v('#8FD6E8'), k.o('#2F7F9C', 5)), R(-27, -23, 54, 32, 11, '#1D2E5C'), eye(-12, -8, 6, { color: '#7CF5C4', mood: 'happy' }), eye(12, -8, 6, { color: '#7CF5C4', mood: 'happy' }), P('M-6 2Q0 7 6 2', null, stroke('#7CF5C4', 3)), P('M-14 32H14M-20 42H20', null, k.o('#2F7F9C', 9)), P('M-14 32H14M-20 42H20', null, stroke('#BDEBF5', 4)), R(-46, -18, 9, 24, 4, '#FFD166', k.o('#C98A12', 3)), R(37, -18, 9, 24, 4, '#FFD166', k.o('#C98A12', 3))],
};
export const NOMBRES_FIGURA = { tortuga: 'Tortuga de estrellas', buho: 'Búho', faro: 'Faro', brujula: 'Brújula', cohete: 'Cohete', arbol: 'Árbol y luna', planeta: 'Planeta', pulpo: 'Pulpo', volcan: 'Volcán', telescopio: 'Telescopio', zorro: 'Zorro', robot: 'Robot' };
const BORDES = { plata: ['#F4F7FF', '#9AA7C9', '#4B577D'], oro: ['#FFF0B0', '#F0A92B', '#8A5200'], cristal: ['#E9FFFF', '#7FE3F2', '#2B6FA8'] };

export function escudoEl({ forma = 'clasico', fondo = 'liso', figura = 'zorro', color = 'aurora', nivel = 1, size = null, title } = {}) {
  const d = defs(), k = kit(d), s = root('-8 -4 216 240', { size, title, cls: 'clan-escudo' }), D = FORMAS[forma], [a, b, c] = COLORES[color];
  const [m1, m2, m3] = BORDES[nivel >= 10 ? 'cristal' : nivel >= 5 ? 'oro' : 'plata'], corte = d.clip(P(D));
  s.append(d.el);
  const nodos = [
    P(D, '#0B0F2E', { opacity: 0.35, transform: 'translate(0 7)' }),
    P(D, null, stroke(m3, 19)), P(D, d.lin([a, b]), stroke(d.lin([[0, m1], [0.5, m2], [1, m1]], 0, 0, 1, 1), 12)),
    g({ 'clip-path': corte }, [FONDOS[fondo]?.(k, shade(b, 0.14)), C(100, 112, 70, d.rad([[0, '#FFFFFF', 0.5], [1, '#FFFFFF', 0]], 0.5, 0.5, 0.5)), P('M0 0H200V52Q100 92 0 60Z', '#FFFFFF', { opacity: 0.16 })]),
    P(D, null, stroke(ink(b), 2.500, { opacity: 0.6 })),
    [[46, 62, 6], [158, 70, 5], [150, 158, 4], [50, 150, 4]].map(([x, y, r]) => spark(x, y, r * 1.5, c, { opacity: 0.9 })),
    g({ transform: 'translate(100 112) scale(1.18)' }, FIGURAS[figura](k)),
  ];
  const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) s.append(n); };
  put(nodos);
  return s;
}
/** Los 24 que se ofrecen para elegir. */
export const LOTE = [
  ['tortuga', 'olas', 'clasico', 'cielo'], ['zorro', 'rayos', 'puntas', 'brasa'], ['buho', 'liso', 'redondo', 'noche'], ['cohete', 'banda', 'estandarte', 'uva'], ['faro', 'olas', 'hexagono', 'aurora'], ['volcan', 'montes', 'puntas', 'sol'],
  ['pulpo', 'olas', 'flor', 'uva'], ['planeta', 'rayos', 'redondo', 'noche'], ['brujula', 'partido', 'clasico', 'bosque'], ['robot', 'liso', 'hexagono', 'rosa'], ['arbol', 'montes', 'clasico', 'aurora'], ['telescopio', 'banda', 'estandarte', 'sol'],
  ['zorro', 'montes', 'flor', 'bosque'], ['tortuga', 'rayos', 'redondo', 'rosa'], ['cohete', 'rayos', 'puntas', 'cielo'], ['buho', 'partido', 'hexagono', 'aurora'], ['robot', 'banda', 'clasico', 'noche'], ['faro', 'liso', 'estandarte', 'brasa'],
  ['planeta', 'olas', 'flor', 'cielo'], ['volcan', 'rayos', 'hexagono', 'uva'], ['pulpo', 'liso', 'clasico', 'sol'], ['arbol', 'rayos', 'redondo', 'bosque'], ['brujula', 'olas', 'puntas', 'noche'], ['telescopio', 'montes', 'flor', 'uva'],
].map(([figura, fondo, forma, color], id) => ({ id, figura, fondo, forma, color }));
export const NUESTRO = { ...LOTE[1] };
export const NOMBRES = ['Zorro Estelar', 'Faro del Cielo', 'Luna Valiente', 'Siete Estrellas', 'Tortuga Galáctica', 'Volcán Dormido', 'Búho Nocturno', 'Aurora', 'Meteoro', 'Pulpo Curioso', 'Robot Soñador', 'Órbita', 'Brújula Loca', 'Eclipse', 'Marea Lunar', 'Constelación', 'Planeta Secreto', 'Rayo Verde', 'Nebulosa', 'Gran Telescopio', 'Astro Feliz', 'Bosque Lunar', 'Cohete Rojo', 'Isla Flotante'];
/** El de salida, hasta que la clase elija el suyo. */
export const DE_SALIDA = { figura: 'estrella', fondo: 'liso', forma: 'clasico', color: 'noche' };
