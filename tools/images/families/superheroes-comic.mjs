// Planeta Súper, historietas: viñetas, bocadillos y páginas nuestras, con gente y animales inventados, para preguntar cómo se lee y cómo se hace un cómic.
import { C, L, LETRAS, P, busto, cabeza, chapa, circ, elip, fallo, gato, globo, letra, linea, mover, n, nota, p, perro, persona, rect, suelo, tarta, tubo, vacio, vineta } from './_superheroes.mjs';
import { recta, sol } from './_laboratorio.mjs';
import { lamina } from './_fino.mjs';

const CIELO = '#DDF1FF', PARED = '#FFF1DC', NOCHE = '#CFC6F2', CESPED = '#BFE6A8', MADERA = '#C98F55';
const chapaV = (i, x, y, r = 22) => chapa(LETRAS[i], x + r + 8, y + r + 8, r);
const jarron = (x, y, giro = 0, k = 1) => mover([P('M-14-36H14L10-22C30-8 28 24 14 36H-14C-28 24-30-8-10-22Z', p(C.azul)), L('M-19 0q6-7 12 0t12 0t13 0', '#CFE3FF', 5), L('M0-36Q-4-56-16-60M2-36Q6-58 18-62', C.verdeOsc, 5), circ(-17, -61, 8, p(C.rosa, 3)), circ(19, -63, 8, p(C.amarillo, 3))], x, y, k, giro);
const ventana = (x, y, w = 90, h = 90, fondo = CIELO, dentro = '') => [rect(x, y, w, h, p(fondo, 6), 3), dentro, L(`M${x + w / 2} ${y}V${y + h}M${x} ${y + h / 2}H${x + w}`, C.tinta, 5)];
const cocina = (w, y) => [ventana(24, 26, 84, 74), rect(w - 124, y - 92, 132, 300, p('#E3E7F3', 5)), rect(w - 106, y - 58, 82, 46, p('#57507A', 4), 6), [0, 1, 2].map((i) => circ(w - 94 + i * 28, y - 76, 6, p(C.rojo, 3)))];
const arbol = (x, y, k = 1) => mover([P('M-9 0L-7-50H7L9 0Z', p(C.marron)), P('M-20-44C-52-42-54-78-32-84C-34-116 8-124 18-102C46-104 54-72 36-62C38-42 14-36 4-46C-4-38-14-38-20-44Z', p(C.verde))], x, y, k);
const casa = (x, y, k = 1, color = '#FFE0B8') => mover([rect(-34, -56, 68, 56, p(color)), P('M-44-54L0-92L44-54Z', p(C.rojo)), rect(-10, -30, 20, 30, p(C.marron, 4)), rect(-28, -44, 14, 14, p(CIELO, 3)), rect(14, -44, 14, 14, p(CIELO, 3))], x, y, k);
const bola = (x, y, r) => [circ(x, y, r, p('#fff')), P(`M${x} ${y - r * 0.45}l${r * 0.43} ${r * 0.31}l${-r * 0.16} ${r * 0.5}h${-r * 0.54}l${-r * 0.16}${-r * 0.5}Z`, { fill: C.tinta })];

const COMIC = {
  'puntos-suspensivos': ['Una maestra pregunta y un niño contesta con tres puntos', 520, 340, () => vineta(5, 5, 510, 330, [
    suelo(276, 510), rect(24, 128, 178, 100, p('#2F6B57', 6), 4), L('M44 160H120M44 182H96', '#CFEBDD', 5),
    mover(persona('maestra', { brazos: [[-34, -36], [62, -98]], cara: { boca: 'abierta', mira: 4 } }), 152, 316, 1.12), mover(persona('nino', { cara: { boca: 'recta', mira: -4 } }), 366, 316, 1.02),
    globo(150, 52, 116, 76, [[156, 122]], { cuerpo: letra('?', 150, 52, 70, { peso: 16 }) }), globo(376, 78, 172, 82, [[370, 142]], { cuerpo: [-42, 0, 42].map((x) => circ(376 + x, 78, 12, { fill: C.tinta })) })], { fondo: PARED })],
  'hola-grande-pequeno': ['Dos niños dicen lo mismo con letras de distinto tamaño', 560, 350, () => vineta(5, 5, 550, 340, [
    suelo(256, 550, CESPED), mover(persona('otra', { cara: { boca: 'abierta', ojos: 'cerrados' } }), 124, 292, 0.94), mover(persona('otro', { cara: { boca: 'o' } }), 456, 292, 0.94),
    globo(184, 64, 340, 112, [[136, 140]], { cuerpo: letra('¡HOLA!', 184, 64, 94, { peso: 17 }) }), globo(456, 88, 104, 54, [[456, 138]], { cuerpo: letra('hola', 456, 90, 30, { peso: 11 }) }), chapa('A', 48, 312, 24), chapa('B', 380, 312, 24)], { fondo: CIELO })],
  'pagina-5': ['Una página de cómic con sus viñetas', 340, 448, () => [rect(5, 5, 330, 438, p('#fff', 6), 6), PAG5(20, 20)]],
  'ojos-corazon': ['Un niño mira una tarta con corazones en los ojos', 440, 330, () => vineta(5, 5, 430, 320, [mover(busto('nino', { ojos: 'corazones', boca: 'baba' }), 146, 150, 1.62), rect(236, 262, 240, 100, p(MADERA)), rect(226, 252, 240, 18, p('#E8B878')), tarta(340, 244, 1.42, false), circ(340, 186, 12, p(C.rojo)), [[280, 60, 1], [338, 96, 0.7], [250, 110, 0.6]].map(([x, y, k]) => mover(P('M0 14C-26-4-12-20 0-7C12-20 26-4 0 14Z', p(C.rosa, 4)), x, y, k * 1.5))], { fondo: '#FFF0F6' })],
  'sin-bocadillos': ['Tres viñetas con una gata y un ovillo', 700, 250, () => {
    const ovillo = (x, y, k = 1) => mover([L('M20 18Q50 30 74 20', C.tinta, 8), L('M20 18Q50 30 74 20', C.rosa, 3), circ(0, 0, 26, p(C.rosa)), L('M-23-8Q0-26 23-8M-25 6Q0-12 25 6M-14-22Q-20 2-6 25', '#B8437A', 4)], x, y, k), f = { fondo: '#EAF7EE' };
    return [
      vineta(5, 5, 222, 240, [suelo(190, 222), mover(gato({ color: '#9AA3C4' }), 78, 204, 1.3), ovillo(170, 186)], f),
      vineta(239, 5, 222, 240, [suelo(190, 222), L('M24 176Q40 150 52 138M46 190Q58 166 68 156', C.grisOsc, 5), mover(gato({ color: '#9AA3C4', cola: 'M-24-10Q-58-4-62 30' }), 104, 146, 1.2, 24), ovillo(172, 188)], f),
      vineta(473, 5, 222, 240, [suelo(190, 222), mover(gato({ color: '#9AA3C4', ojos: 'cerrados' }), 108, 206, 1.35), ['M50 176Q110 140 170 178Q128 212 62 196', 'M58 118Q118 158 160 112', 'M70 158Q120 196 158 146Q190 170 196 214'].map((d) => [L(d, C.tinta, 11), L(d, C.rosa, 5)]), circ(196, 214, 17, p(C.rosa)), L('M182 208q14-10 28 2', '#B8437A', 4)], f)];
  }],
  'dos-bocadillos-altura': ['Una niña y un perro, con un bocadillo cada uno a distinta altura', 500, 360, () => vineta(5, 5, 490, 350, [
    suelo(290, 490, CESPED), arbol(454, 292, 1), mover(persona('nina', { cara: { boca: 'abierta' }, brazos: [[-38, -48], [46, -60]] }), 118, 330, 1.08), mover(perro({ boca: 'abierta' }), 300, 330, 1.12),
    globo(160, 50, 250, 76, [[128, 126]], { cuerpo: letra('¿Jugamos?', 160, 50, 46) }), globo(382, 174, 176, 70, [[336, 246]], { cuerpo: letra('¡Guau!', 382, 174, 48) })], { fondo: CIELO })],
  'bocadillo-dos-rabillos': ['Un bocadillo con dos picos, uno hacia cada niño', 460, 340, () => vineta(5, 5, 450, 330, [
    suelo(270, 450, CESPED), mover(persona('nina', { cara: { boca: 'abierta', mira: 3 } }), 104, 314, 1.04), mover(persona('nino', { cara: { boca: 'abierta', mira: -3 } }), 346, 314, 1.04),
    globo(225, 56, 300, 84, [[122, 128], [328, 128]], { cuerpo: letra('¡A la una!', 225, 56, 52) })], { fondo: CIELO })],
  'notas-en-bocadillo': ['Una niña en la ducha y un bocadillo con notas de música', 440, 360, () => vineta(5, 5, 430, 350, [
    L('M0 60H430M0 130H430M0 200H430M0 270H430M70 0V60M210 0V60M350 0V60M0 60V130M140 60V130M280 60V130M420 60V130M70 130V200M210 130V200M350 130V200M0 200V270M140 200V270M280 200V270', '#B5DDE8', 4),
    L('M18 380V44Q18 18 46 18H92V44', C.tinta, 17), L('M18 380V44Q18 18 46 18H92V44', '#C9CEE2', 8), P('M60 48H124L136 66H48Z', p('#C9CEE2')), L('M60 84v26M80 84v44M100 84v30M120 84v46M52 132v26M132 146v22M70 150v20', '#5CC3F2', 6),
    mover(cabeza('nina', { ojos: 'cerrados', boca: 'canta' }), 134, 208, 1.3), [[84, 166, 15], [102, 146, 17], [128, 138, 19], [156, 144, 17], [178, 162, 14]].map(([x, y, r]) => circ(x, y, r, p('#fff', 4))),
    rect(-6, 268, 300, 120, p('#fff', 6), 26), [[36, 264, 22], [74, 256, 26], [116, 262, 24], [158, 254, 27], [202, 262, 23], [240, 258, 25], [270, 268, 18]].map(([x, y, r]) => circ(x, y, r, p('#EAF7FF', 4))),
    globo(312, 104, 210, 130, [[194, 206]], { cuerpo: [nota(264, 112, 1.5), nota(318, 96, 1.5), nota(372, 118, 1.5)] })], { fondo: '#D3F1F8' })],
  'lejos-cerca': ['La misma niña en dos viñetas: entera en la calle y solo la cara', 640, 330, () => [
    vineta(5, 5, 308, 320, [suelo(232, 308, '#D9DCEF'), casa(62, 234, 1.35), casa(252, 234, 1.2, '#D5E8FF'), arbol(160, 234, 0.9), sol(262, 46, 18), mover(persona('nina', { cara: { boca: 'o' } }), 158, 304, 0.62)], { fondo: CIELO }),
    vineta(327, 5, 308, 320, [mover(busto('nina', { boca: 'o' }), 154, 176, 2.75)], { fondo: CIELO }), chapaV(0, 5, 5), chapaV(1, 327, 5)]],
  'rabillo-fuera': ['Una cocina vacía y un bocadillo cuyo pico sale del dibujo', 480, 340, () => vineta(5, 5, 470, 330, [
    suelo(262, 470), ventana(40, 40, 96, 96, CIELO, sol(66, 66, 9, 6)), rect(-10, 178, 214, 92, p('#A9DDF2')), rect(-10, 166, 220, 18, p('#E8B878')), L('M96 186V262M64 214h14M114 214h14', C.tinta, 5), P('M40 166V132H88V166ZM52 132q12-14 24 0', p(C.rojo)), L('M88 140q18 0 16 18', C.tinta, 6), rect(230, 60, 96, 212, p('#E3E7F3'), 10), L('M230 134H326M244 104V122M244 152V186', C.tinta, 6),
    rect(376, 34, 104, 240, p('#8F6A4A')), rect(388, 46, 92, 228, { fill: '#4A3A58' }), globo(272, 92, 280, 96, [[474, 150]], { cuerpo: letra('¡Ya voy!', 268, 92, 66) })], { fondo: PARED })],
  'lapiz-hueco-color': ['Tres recuadros: un gato a lápiz, un hueco y el gato a todo color', 700, 250, () => {
    const boceto = (d) => L(d, '#A7ABBD', 3);
    return [vineta(5, 5, 210, 240, [mover([boceto('M-30-98L-14-86H14L30-98L32-66Q30-42 0-42T-32-66ZM-34-92L-14-88M-28-46Q0-34 30-46M-28 0Q-34-46-12-54H12Q34-46 28 0ZM-32 2H32M-26-4Q-36-40-14-58M26-8Q58-10 50-50M30-4Q64-8 56-52M-10 0V-16M10 0V-16M0-100V-40M-36-66H36M0-54q-5 7-10 2M0-54q5 7 10 2M-24-58L-42-62M-24-53L-42-50M24-58L42-62M24-53L42-50'), [-13, 13].map((x) => circ(x, -66, 4.6, { fill: 'none', stroke: '#A7ABBD', strokeWidth: 3 }))], 96, 214, 1.75), mover([rect(-6, -52, 12, 44, p(C.amarillo, 4)), P('M-6-8L0 8L6-8Z', p('#F7C79C', 4)), rect(-6, -62, 12, 11, p(C.rosa, 4))], 176, 58, 1, 38)], { fondo: '#FFFEF8' }),
      vacio(246, 8, 208, 234, 130), vineta(485, 5, 210, 240, [suelo(190, 210, CESPED), mover(gato(), 96, 214, 1.75)], { fondo: CIELO }), recta(218, 125, 242, 125, C.senal, 7, 17), recta(458, 125, 482, 125, C.senal, 7, 17)];
  }],
  'borde-ondulado': ['Un abuelo mira una foto; en otra viñeta de borde ondulado, un niño con una peonza', 640, 330, () => {
    const O = (x, y, w, h) => { const a = Math.round(w / 38), b = Math.round(h / 38), dx = w / a, dy = h / b; return `M${x} ${y}${`q${n(dx / 2)} -16 ${n(dx)} 0`.repeat(a)}${`q16 ${n(dy / 2)} 0 ${n(dy)}`.repeat(b)}${`q${n(-dx / 2)} 16 ${n(-dx)} 0`.repeat(a)}${`q-16 ${n(-dy / 2)} 0 ${n(-dy)}`.repeat(b)}Z`; };

    return [vineta(5, 5, 300, 320, [suelo(276, 300), P('M44 300V150Q44 116 80 116H190Q226 116 226 150V300Z', p('#7FB6A8', 6)), mover(persona('abuelo', { brazos: [[-14, -62], [44, -66]], cara: { mira: 6 } }), 128, 296, 1.16), mover([rect(-28, -22, 56, 44, p('#fff', 5), 2), rect(-20, -15, 40, 30, { fill: '#E9CFA0' }), circ(0, -3, 7, { fill: '#8A5A33' }), P('M-11 15Q0-2 11 15Z', { fill: '#8A5A33' })], 192, 206, 1.15, -8)], { fondo: PARED }),
      P(O(340, 22, 282, 286), { fill: '#FBE9C6' }), rect(340, 236, 282, 72, { fill: '#E5C795' }), linea(332, 236, 630, 236, 5, '#8A6A45'), mover(persona('nino', { cara: { boca: 'abierta' }, brazos: [[-38, -50], [44, -58]] }), 432, 296, 1.1), mover([P('M-24-8Q0-22 24-8Q20 14 0 34Q-20 14-24-8Z', p(C.rojo)), rect(-4, -27, 8, 14, p(C.marron, 4)), L('M-36 26q-12 6 0 12M36 26q12 6 0 12', C.grisOsc, 5)], 548, 258, 1.15), L('M480 232Q514 206 540 232', '#8A6A45', 4), P(O(340, 22, 282, 286), p('none', 7))];
  }],
  'mientras-tanto': ['Un perro come tarta en la cocina; en otra viñeta, una niña pone la mesa en el jardín', 660, 330, () => [
    vineta(5, 5, 318, 320, [cocina(318, 238), suelo(238, 318), rect(108, 232, 190, 14, p('#E8B878')), rect(126, 246, 13, 90, p(MADERA)), rect(268, 246, 13, 90, p(MADERA)), mover([P('M-42 0V-26H-4Q-12-18-4-12Q-14-6-6 0Z', p('#F2B8C9')), P('M-42-26H-4Q-12-20-8-16Q-20-8-26-17Q-34-8-42-17Z', p('#fff', 4)), elip(0, 4, 56, 7, p('#DDE1F2', 4)), circ(14, -6, 4, { fill: '#F2B8C9' }), circ(28, -3, 3, { fill: '#F2B8C9' })], 222, 224, 1.35), mover([perro({ boca: 'abierta' }), circ(-13, -50, 4, p('#fff', 3)), circ(12, -47, 5, p('#fff', 3))], 62, 302, 1.36)], { fondo: PARED }),
    vineta(337, 5, 318, 320, [suelo(238, 318, CESPED), arbol(272, 240, 1.25), mover(persona('nina', { cara: { ojos: 'contentos' }, brazos: [[-36, -46], [58, -56]] }), 86, 306, 1.12), rect(140, 236, 168, 14, p('#fff')), P('M140 250H308V268Q296 280 284 268T260 268T236 268T212 268T188 268T164 268T140 268Z', p('#FFD0DC', 4)), rect(156, 272, 12, 60, p(MADERA)), rect(282, 272, 12, 60, p(MADERA)), [188, 256].map((x) => [elip(x, 232, 24, 6, p('#D5E0FF', 4)), P(`M${x + 24} 230V208H${x + 40}V230Z`, p(C.celeste, 4))]), rect(4, 4, 252, 56, p('#FFF0B8', 5)), letra('Mientras tanto...', 130, 32, 33)], { fondo: CIELO })]],
  'pagina-entera': ['Dos páginas: una con ocho viñetas pequeñas y otra con un solo dibujo', 600, 440, () => {
    const mini = [() => mover(cabeza('nina'), 58, 44, 0.75), () => mover(gato(), 56, 82, 0.72), () => casa(58, 78, 0.72), () => mover(cabeza('nino', { boca: 'o' }), 58, 44, 0.75), () => arbol(58, 82, 0.62), () => mover(cabeza('nina', { boca: 'o', ojos: 'susto' }), 58, 44, 0.75), () => mover(perro(), 58, 82, 0.72), () => mover(cabeza('nino', { ojos: 'susto', boca: 'abierta' }), 58, 44, 0.75)], f = [CIELO, PARED, CIELO, '#FFF0F6', CESPED, PARED, '#EAF7EE', CIELO];
    return [rect(5, 5, 280, 378, p('#fff', 6), 5), mini.map((m, i) => vineta(18 + (i % 2) * 132, 18 + Math.floor(i / 2) * 90, 122, 82, m(), { fondo: f[i], borde: 4 })), rect(315, 5, 280, 378, p('#fff', 6), 5),
      vineta(328, 18, 254, 352, [rect(0, 0, 254, 352, { fill: '#BFE7FF' }), sol(204, 44, 22), mover([P('M0 96C-26 78-78 30-78-24A78 78 0 0 1 78-24C78 30 26 78 0 96Z', p(C.rojo)), P('M0 96C-14 70-32 20-32-24Q-28-86 0-102Q28-86 32-24C32 20 14 70 0 96Z', p(C.amarillo)), L('M-14 98L-20 128M14 98L20 128', C.tinta, 4), rect(-26, 126, 52, 36, p(MADERA), 5)], 118, 124, 1), mover(cabeza('nina', { boca: 'abierta' }), 106, 252, 0.34), mover(cabeza('nino', { boca: 'abierta' }), 132, 252, 0.34), rect(92, 262, 52, 24, p(MADERA)), P('M-10 330Q40 292 90 326T190 320T270 322V400H-10Z', p(CESPED)), casa(204, 338, 0.44), casa(48, 336, 0.36, '#D5E8FF')], { borde: 5 }), chapa('A', 145, 410, 25), chapa('B', 455, 410, 25)];
  }],
  'desde-arriba': ['Una plaza vacía vista desde muy arriba, con un niño pequeño en medio', 460, 340, () => vineta(5, 5, 450, 330, [
    L([-3, -2, -1, 0, 1, 2, 3].map((i) => `M${225 + i * 40} 0L${225 + i * 90} 330`).join('') + [22, 70, 128, 196, 276].map((y) => `M0 ${y}H450`).join(''), '#D8CBAE', 4),
    [[24, 46], [428, 46], [18, 300], [436, 300]].map(([x, y]) => [circ(x + 10, y + 12, 34, { fill: '#C9BC9D' }), circ(x, y, 36, p(C.verde)), circ(x - 8, y - 8, 14, { fill: '#7BD486' })]), mover([rect(-34, -9, 68, 18, p(MADERA, 4), 3), L('M-30 0H30', C.marronOsc, 3)], 380, 170, 1, 78),
    P('M225 172L318 216L300 230L222 186Z', { fill: '#A99C80' }), L('M218 180L212 190M232 180L240 188', C.tinta, 12), L('M218 180L212 190M232 180L240 188', '#5B5F86', 5), elip(225, 172, 15, 11, p('#0FA391', 4)), circ(225, 162, 11, p('#B5562A', 4))], { fondo: '#EFE3C8' })],
  'caida-1-o-6': ['La caída de un jarrón en dos páginas: una viñeta o seis estrechas', 700, 400, () => {
    const mesa = (w) => [suelo(262, w), rect(-6, 112, w * 0.5, 14, p('#E8B878'))], una = (x, w, cuerpo, borde) => vineta(x, 18, w, 304, cuerpo, { fondo: '#EAF0FF', borde });
    return [rect(5, 5, 248, 330, p('#fff', 6), 5), una(18, 222, [suelo(262, 222), rect(-6, 86, 96, 14, p('#E8B878')), rect(8, 100, 14, 180, p(MADERA)), jarron(144, 186, 30, 1.15), L('M112 96Q136 104 144 122M96 62Q134 66 156 92', C.grisOsc, 5)], 5),
      rect(271, 5, 424, 330, p('#fff', 6), 5), [40, 78, 122, 166, 206, 0].map((y, i) => una(284 + i * 67, 62, [mesa(62)[0], i < 5 ? jarron(31, y + 24, i * 24, 0.62) : [[14, 250, 20], [34, 256, -30], [50, 248, 70]].map(([x, yy, a]) => mover(P('M-9 7L-5-9L9-3L6 8Z', p(C.azul, 4)), x, yy, 1, a))], 4)), chapa('A', 129, 366, 26), chapa('B', 483, 366, 26)];
  }],
  'hoja-doblada': ['Una hoja doblada con cuatro páginas numeradas y un montón de seis hojas grapadas', 620, 300, () => [
    P('M168 40L300 14V206L168 236Z', p('#fff', 6)), P('M168 40L36 14V206L168 236Z', p('#F4F1FF', 6)), letra(2, 102, 130, 84), letra(3, 234, 130, 84), 
    P('M36 14L20 34V222L36 206Z', p('#E2DBFF', 5)), P('M300 14L316 34V222L300 206Z', p('#E2DBFF', 5)), chapa('1', 28, 254, 23), chapa('4', 308, 254, 23), L('M28 228V214M308 228V214', C.senal, 5), letra('1 hoja', 168, 270, 38),
    Array.from({ length: 6 }, (_, i) => [P(`M${492} ${210 - i * 20}L${384 + i * 2} ${184 - i * 20}V${74 - i * 6}L492 ${100 - i * 6}`, { fill: 'none' }), P(`M382 ${200 - i * 22}Q440 ${180 - i * 22} 492 ${206 - i * 22}Q544 ${180 - i * 22} 602 ${200 - i * 22}V${216 - i * 22}Q544 ${196 - i * 22} 492 ${222 - i * 22}Q440 ${196 - i * 22} 382 ${216 - i * 22}Z`, p(i % 2 ? '#F4F1FF' : '#fff', 5))]), L('M478 92l28 2', C.tinta, 7), letra('6 hojas', 492, 270, 38)]],
  'cuadernillo-8': ['Un cuadernillo abierto por fuera: a la derecha la página 1 y a la izquierda una interrogación', 520, 330, () => [
    P('M260 286L40 298V40L260 28L480 40V298Z', p('#CDB8FF', 6)), P('M260 28L48 16V274L260 286Z', p('#FFE4EE', 6)), P('M260 28L472 16V274L260 286Z', p('#fff', 6)), letra('?', 154, 148, 150, { color: C.senal, peso: 14 }), letra(1, 366, 148, 150), L('M260 96V126M260 188V218', C.tinta, 13), L('M260 96V126M260 188V218', '#C9CEE2', 5), L('M44 312Q150 300 258 306Q370 300 476 312', C.grisOsc, 5)]],
  'tres-veces-la-misma': ['Una sola viñeta con la misma niña tres veces en una escalera', 500, 400, () => vineta(5, 5, 490, 390, [
    P('M-10 152H98V196H176V240H254V284H332V328H500V420H-10Z', p('#E8B878', 6)), L('M98 160V190M176 204V234M254 248V278M332 292V322', '#B98448', 5), tubo('M40 66L392 254', C.marron, 9, 4),
    [[52, 152, 0], [214, 240, 1], [404, 328, 2]].map(([x, y, i]) => mover(persona('nina', { piernas: i === 2 ? [[-14, 0], [16, 0]] : [[-12, 0], [28, i ? 8 : 0]], brazos: i % 2 ? [[-44, -60], [38, -40]] : [[-32, -40], [46, -58]], cara: { mira: 5 } }), x, y, 0.8)), L('M100 60Q142 78 158 112M268 150Q308 168 330 204', C.grisOsc, 5)], { fondo: '#E9E2FB' })],
  'dice-que-no-tiembla': ['Un niño con las piernas temblando dice que no tiene miedo', 440, 420, () => vineta(5, 5, 430, 410, [
    suelo(340, 430), mover([persona('nino', { piernas: [[2, 0], [-2, 0]], brazos: [[-24, -54], [24, -54]], cara: { ojos: 'susto', boca: 'nerviosa' } }), [[-44, -152], [46, -146], [50, -118]].map(([x, y]) => P(`M${x} ${y - 9}Q${x + 7} ${y + 2} ${x} ${y + 7}Q${x - 7} ${y + 2} ${x} ${y - 9}Z`, p('#8FD8F7', 3)))], 222, 384, 1.42),
    L('M166 330q-9 9 0 18t0 18M150 334q-8 8 0 16t0 16M280 330q9 9 0 18t0 18M296 334q8 8 0 16t0 16', C.senal, 5), globo(215, 56, 390, 82, [[222, 138]], { cuerpo: letra('No tengo miedo', 215, 56, 48) })], { fondo: NOCHE })],
  'original-y-libro': ['Un dibujo grande de 30 centímetros y un tebeo pequeño, con una flecha que dice la mitad', 600, 380, () => {
    const pag = (x, y, k) => mover([vineta(0, 0, 200, 300, [suelo(236, 200, CESPED), sol(158, 44, 17), arbol(76, 262, 1.4), mover(gato(), 150, 276, 0.62)], { fondo: CIELO, borde: 5 })], x, y, k);
    return [rect(92, 12, 232, 332, p('#fff', 6), 3), pag(108, 28, 1), L('M64 16V340M52 16h24M52 340h24', C.tinta, 5), mover(letra('30 cm', 0, 0, 42), 30, 178, 1, -90), recta(340, 178, 444, 178, C.senal, 11, 28), letra('la mitad', 392, 140, 34, { color: C.senal }), rect(464, 95, 116, 166, p('#fff', 5), 3), L('M472 98V258', C.grisOsc, 4), pag(476, 104, 0.48)];
  }],
};
/** Página de cinco viñetas: dos arriba, una grande en medio y dos abajo. */
function PAG5(x, y) {
  return mover([vineta(0, 0, 145, 118, mover(cabeza('nina'), 72, 66, 0.98), { fondo: CIELO }), vineta(155, 0, 145, 118, mover(gato(), 70, 114, 1), { fondo: PARED }), vineta(0, 130, 300, 148, [suelo(110, 300, CESPED), casa(246, 112, 1), arbol(40, 114, 0.85), mover(persona('nina', { brazos: [[-40, -60], [44, -64]], piernas: [[-24, 0], [22, 0]] }), 118, 138, 0.76), mover(gato({ cola: 'M26-8Q54-26 48-60' }), 186, 138, 0.68)], { fondo: CIELO }),
    vineta(0, 290, 145, 118, mover(cabeza('nina', { ojos: 'contentos', boca: 'abierta' }), 72, 66, 0.98), { fondo: '#FFF0F6' }), vineta(155, 290, 145, 118, mover(gato({ ojos: 'cerrados' }), 70, 114, 1), { fondo: NOCHE })], x, y);
}
/** Páginas para preguntar en qué orden se lee: solo viñetas con su letra. */
const PAGINAS = { '2x2': [[0, 0, 170, 200], [180, 0, 170, 200], [0, 210, 170, 200], [180, 210, 170, 200]], manga: [[0, 0, 170, 200], [180, 0, 170, 200], [0, 210, 170, 200], [180, 210, 170, 200]], alta: [[0, 0, 150, 280], [160, 0, 190, 135], [160, 145, 190, 135], [0, 290, 350, 120]] };
const orden = (k) => [374, 434, [rect(5, 5, 364, 424, p('#fff', 6), 5), PAGINAS[k].map(([x, y, w, h], i) => [rect(x + 12, y + 12, w, h, p(['#DDF1FF', '#FFF1DC', '#EAF7EE', '#FFE8F0'][i], 6), 3), letra(LETRAS[i], x + 12 + w / 2, y + 12 + h / 2, 110, { peso: 16 })])]];
const comic = {
  id: 'comic', help: `Viñetas y páginas de historieta, todas nuestras: ${Object.keys(COMIC).map((k) => `\`comic:${k}\``).join(', ')}. Y páginas con letras para preguntar el orden de lectura: \`comic:orden-2x2\`, \`comic:orden-manga\` y \`comic:orden-alta\` (una viñeta alta a la izquierda, dos a su derecha y una ancha debajo).`,
  list: () => [...Object.keys(COMIC), ...Object.keys(PAGINAS).map((k) => `orden-${k}`)], names: (k) => COMIC[k]?.[0] ?? 'Página de historieta con letras en las viñetas',
  render(k) {
    if (Object.hasOwn(COMIC, k)) { const [, w, h, f] = COMIC[k]; return lamina(w, h, f()); }
    const o = /^orden-(.+)$/.exec(k)?.[1]; if (!Object.hasOwn(PAGINAS, o ?? '')) fallo('comic', k, 'no existe esa viñeta (mira el catálogo)'); return lamina(...orden(o));
  },
};

// ---------- Historietas de varias viñetas ----------
const HV = 240;
const tira = (vs, { w = 216, letras = true, h = HV, fondo } = {}) => [vs.length * (w + 12) + 2, h + 10, vs.map((v, i) => { const x = 5 + i * (w + 12); return v === null ? vacio(x, 5, w, h, 130) : [vineta(x, 5, w, h, v.cuerpo ?? v, { fondo: v.fondo ?? fondo ?? '#fff' }), letras ? chapaV(i, x, 5) : '']; })];
const HIST = {
  'balon-ventana': ['Una niña chuta un balón, un recuadro vacío y una ventana rota', () => tira([
    [suelo(196, 216, CESPED), mover(persona('nina', { cara: { boca: 'abierta', mira: 4 }, piernas: [[-14, 0], [34, -16]], brazos: [[-44, -66], [30, -44]] }), 76, 218, 0.98), bola(166, 160, 21), L('M124 178l14-6M128 192l12-4', C.grisOsc, 5)], null,
    [rect(28, 30, 160, 164, p('#FFF', 7), 3), rect(42, 44, 132, 136, p(CIELO, 5)), P('M108 74L126 92L150 84L142 108L164 124L138 132L140 158L112 144L88 160L84 134L58 126L78 106L66 82L92 90Z', p('#4A4668')), L('M126 92L148 50M142 108L172 98M138 132L168 164M88 160L78 180M58 126L42 138M66 82L50 58', C.tinta, 4), mover(bola(0, 0, 20), 108, 118, 1), [[60, 214, 10], [102, 220, -30], [150, 212, 50]].map(([x, y, a]) => mover(P('M-9 7L-2-10L10 6Z', p(CIELO, 4)), x, y, 1, a))]], { letras: false, fondo: PARED })],
  bufanda: ['Cuatro viñetas seguidas de un niño en un tren', () => {
    const paisaje = [arbol(170, 116, 0.55), casa(172, 116, 0.6), arbol(154, 116, 0.6), [P('M130 118L160 74L200 118Z', p('#8FC79A', 4))]], buf = [P('M-26 34Q0 48 26 34L28 54Q0 66-28 54Z', p(C.rojo)), P('M6 52L30 50L34 92L10 94Z', p(C.rojo)), L('M12 78L33 76M-14 40v18M14 40v18', '#FFE27A', 5)];
    return tira(['sonrisa', 'abierta', 'sonrisa', 'o'].map((b, i) => [vineta(118, 34, 84, 88, [suelo(82, 84, CESPED), mover(paisaje[i], -118, -34)], { fondo: CIELO, borde: 6 }), rect(-8, 206, 240, 60, p('#8F6A4A')), P('M8 214V96Q10 76 34 76H58V214Z', p('#3D83F5')), mover([P('M-46 132Q-48 62-14 48H14Q48 62 46 132Z', p('#0FA391')), cabeza('nino', { boca: b, mira: i % 2 ? 5 : 0 }), i === 2 ? '' : buf], 84, 96, 0.98)]), { fondo: '#F6E7C8' });
  }],
};
const historieta = {
  id: 'historieta', help: `Historietas de varias viñetas; las desordenadas llevan letras: ${Object.entries(HIST).map(([k, v]) => `\`historieta:${k}\` (${v[0].toLowerCase()})`).join(', ')}.`,
  list: () => Object.keys(HIST), names: (k) => HIST[k]?.[0] ?? k,
  render(k) { if (!Object.hasOwn(HIST, k)) fallo('historieta', k, `solo hay ${Object.keys(HIST).join(', ')}`); return lamina(...HIST[k][1]()); },
};

export const familias = [comic, historieta];
