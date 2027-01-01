// Se hicieron para Planeta Súper y ahora los usan Curiosix y otros planetas. Qué hacer en una emergencia: carteles, planos, cinturón, playa y rescates. Sin humo ni fuego que asusten.
import { C, L, LETRAS, P, cabeza, chapa, circ, elip, fallo, letra, linea, mover, p, persona, rect, vineta } from './_superheroes.mjs';
import { recta } from './_laboratorio.mjs';
import { lamina } from './_fino.mjs';

const SEG = '#0C9A57', B = { fill: '#fff' };
const cartel = (w, h, cuerpo) => [w + 10, h + 10, [rect(5, 5, w, h, p(SEG, 7), 14), rect(17, 17, w - 24, h - 24, p('none', 5, '#fff'), 6), cuerpo]];
/** Figura blanca que corre hacia la derecha; mide unos 150. */
const corre = (x, y, k = 1, espejo = false) => mover(`<g transform="scale(${espejo ? -1 : 1} 1)">${[circ(26, -122, 17, B), L('M14-92L-8-46', '#fff', 27), L('M12-92L46-78L62-94M10-90L-22-88L-36-64', '#fff', 14), L('M-4-44L30-32L24 0M-8-44L-26-10L-58-8', '#fff', 17)].join('')}</g>`, x, y, k);
const puertaV = (x, y, w, h) => [rect(x, y, w, h, B)];

// ---------- Cinturón ----------
const cinta = (d) => [L(d, C.tinta, 24), L(d, '#6D74A8', 14), L(d, '#C9CEE2', 3)];
const asiento = (modo) => {
  const hebilla = [rect(140, 246, 32, 38, p('#C9CEE2'), 5), rect(147, 253, 18, 11, p(C.rojo, 3), 3)];
  const anclaje = circ(196, 74, 11, p('#C9CEE2'));
  const nino = [P('M62 270Q58 150 92 138H124Q158 150 154 270Z', p('#0FA391')), P('M58 292V262Q60 240 82 240H134Q156 240 158 262V292Z', p('#5B5F86')), L('M108 262V292', C.tinta, 5)];
  const brazos = (dd) => [L('M72 166L54 222L74 250', C.tinta, 27), L('M72 166L54 222L74 250', '#0FA391', 17), circ(76, 254, 10, p('#F7C79C')), dd ? [L('M146 166L164 218L144 238', C.tinta, 27), L('M146 166L164 218L144 238', '#0FA391', 17), circ(141, 240, 10, p('#F7C79C'))] : ''];
  const cab = mover(cabeza('nino', { boca: modo === 'bien' ? 'sonrisa' : 'recta' }), 108, 92, 1.1), baja = cinta('M58 260Q108 238 154 262');
  return [216, 314, [
    rect(26, 92, 164, 206, p('#3D4270'), 30), rect(60, 26, 96, 82, p('#3D4270'), 24), rect(14, 262, 188, 44, p('#4C5288'), 18),
    modo === 'detras' ? cinta('M196 78L148 128L70 176') : '', nino, modo === 'suelto' ? [brazos(true), cinta('M196 78V226'), rect(184, 224, 24, 26, p('#C9CEE2'), 4)] : '',
    modo === 'bien' ? [brazos(true)[3], cinta('M196 78L140 142L60 258'), baja, hebilla, brazos(true).slice(0, 2)] : '',
    // por debajo del brazo: la cinta pasa por la cintura y el brazo queda por encima
    modo === 'bajo' ? [cinta('M196 78L176 184L62 214'), baja, hebilla, brazos(true)] : '', modo === 'detras' ? [baja, hebilla, brazos(true)] : '', cab, anclaje]];
};

// ---------- Planos ----------
const pared = (d) => [L(d, C.tinta, 13), L(d, '#8A90B8', 5)];
const quien = (x, y, k = 1, silla = false) => mover(silla ? [circ(0, 14, 24, p('none', 13)), circ(0, 14, 24, p('none', 5, C.azul)), L('M-10-22V12H24L32 34', C.tinta, 16), L('M-10-22V12H24L32 34', C.azul, 7), circ(-10, -42, 15, p('#F7C79C'))] : [P('M-22 40Q-24-6 0-6T22 40Z', p(C.naranja)), circ(0, -24, 18, p('#F7C79C'))], x, y, k);
const salida = (i, x, y, r = 28) => chapa(LETRAS[i], x, y, r, SEG);
const camino = (d) => P(d, { ...p('none', 6, C.senal), strokeDasharray: '3 15' });
const nube = (x, y, k = 1) => mover([P('M-52 26C-82 22-78-14-50-14C-46-46-6-50 6-28C30-48 62-26 52-2C78 4 70 30 46 28Z', p('#C9CCDA', 5)), L('M-34 2q12-14 26-2M8 8q12-14 26-2', '#8D93AD', 5)], x, y, k);

const barca = (x, y, k = 1, color = C.rojo, extra = '') => mover([extra, P('M-46-14H52L36 14H-34Z', p(color)), L('M-40-4H44', '#fff', 5)], x, y, k);
const heli = (x, y, k = 1) => mover([L('M-62-44H54M-4-44V-28', C.tinta, 6), P('M34-16L82-24V-6L34 4Z', p(C.naranja)), circ(84, -16, 12, p('none', 5)), P('M-46 0C-46-24-26-30 0-30C26-30 42-18 42 2C42 14 28 18 0 18C-30 18-46 14-46 0Z', p(C.naranja)), P('M-42-2C-40-20-26-24-12-24V-2Z', p('#CFEFFF', 4)), L('M-34 30H34M-20 18V30M20 18V30', C.tinta, 6)], x, y, k);
const pastilla = (t, x, y, w = 124) => [rect(x - w / 2, y - 22, w, 44, p('#fff', 5), 22), letra(t, x, y, 34)];

const EMER = {
  'salida-izquierda': ['Cartel verde con una figura que corre y una flecha hacia un lado', () => cartel(460, 210, [L('M56 114H186', '#fff', 25), P('M98 60L48 114L98 168', { ...p('none', 27, '#fff') }), puertaV(214, 34, 96, 160), rect(228, 48, 68, 146, { fill: SEG }), corre(368, 190, 1.02, true)])],
  'punto-encuentro': ['Cartel verde con cuatro flechas que apuntan a un grupo de personas', () => cartel(290, 290, [[0, 90, 180, 270].map((a) => mover([L('M-104-104L-74-74', '#fff', 19), P('M-46-46L-52-88L-88-52Z', B)], 150, 150, 1, a)), [[-38, 6, 0.98], [38, 6, 0.98], [0, 18, 1.2]].map(([x, y, k]) => mover([P('M-24 44V8Q-24-10 0-10T24 8V44Z', { ...p('#fff', 5, SEG) }), circ(0, -28, 17, p('#fff', 5, SEG))], 150 + x, 150 + y, k))])],
  'cinturon-bien': ['Cinturón que cruza el hombro y la barriga', () => asiento('bien')], 'cinturon-bajo-el-brazo': ['Cinturón que pasa por debajo del brazo', () => asiento('bajo')], 'cinturon-por-detras': ['Cinturón que pasa por detrás de la espalda', () => asiento('detras')], 'cinturon-suelto': ['Cinturón sin abrochar', () => asiento('suelto')],
  'plano-sin-escalones': ['Plano con cuatro salidas: escaleras, una puerta cerrada, una rampa y un escalón', () => [600, 470, [
    rect(150, 130, 300, 210, { fill: '#F3F0FF' }), pared('M150 130H264M336 130H450V200M450 270V340H336M264 340H150V270M150 200V130'), quien(272, 232, 0.95), quien(330, 236, 0.95, true),
    // A, arriba: escaleras; B, derecha: puerta con candado; C, abajo: rampa; D, izquierda: un escalón
    mover([P('M-50 0V-20H-30V-38H-10V-56H12V-74H50V0Z', p('#fff'))], 300, 116), rect(440, 198, 22, 74, p('#9A6236')), mover([L('M-16-10V-26A16 16 0 0 1 16-26V-10', C.tinta, 10), rect(-26, -12, 52, 42, p(C.amarillo), 6), circ(0, 8, 6, { fill: C.tinta })], 504, 240, 1.08),
    mover([P('M-60 0L60 34V52H-60Z', p('#BFE6A8')), recta(-30, -8, 34, 10, SEG, 7, 18)], 300, 368), mover([L('M56-12H8V30H-46', C.tinta, 9), P('M8-12H56V34H8Z', { fill: '#D9DCEF' }), L('M56-12H8V30H-46', C.tinta, 9), recta(-18, -14, -18, 20, C.senal, 7, 18)], 84, 238, 1.02),
    salida(0, 206, 60, 31), salida(1, 548, 172, 31), salida(2, 202, 404, 31), salida(3, 60, 176, 31)]]],
  'plano-con-humo': ['Plano con una persona en el centro y tres salidas: a 10 pasos con humo, a 25 pasos y a 15 pasos y luego 15 más', () => [660, 420, [
    rect(24, 150, 612, 110, { fill: '#F3F0FF' }), rect(250, 44, 110, 110, { fill: '#F3F0FF' }), rect(94, 256, 110, 116, { fill: '#F3F0FF' }), pared('M250 40V150H24V260H94V378M204 378V260H636V244M636 166V150H360V40'), rect(256, 32, 98, 18, p('#CFF3DC', 5)), rect(628, 166, 18, 78, p('#CFF3DC', 5)), rect(100, 370, 98, 18, p('#CFF3DC', 5)),
    camino('M342 204H624M270 204H150V362M306 170V54'), nube(306, 104, 0.92), quien(306, 206, 0.92), letra('10 pasos', 460, 106, 38), L('M384 106H366', C.tinta, 4), letra('25 pasos', 490, 178, 38), letra('15 pasos', 128, 124, 38), L('M170 144L190 194', C.tinta, 4), letra('15 pasos', 296, 318, 38), L('M214 318H170', C.tinta, 4), salida(0, 214, 34, 29), salida(1, 592, 300, 29), L('M612 280L634 246', SEG, 7), salida(2, 62, 388, 29)]]],
  'banderas-playa': ['Una playa con dos banderas iguales, rojas por arriba y amarillas por abajo, con un hueco en medio', () => [560, 340, vineta(5, 5, 550, 330, [rect(0, 96, 550, 120, { fill: '#5CB8E8' }), linea(0, 96, 550, 96, 4), P('M0 210Q70 196 138 210T276 210T414 210T552 210V340H0Z', p(C.arena ?? '#F1DDB0')), L('M40 130q20-12 40 0t40 0M240 150q20-12 40 0t40 0M430 126q20-12 40 0t40 0', '#CFEFFF', 6), [[104, 300], [388, 300]].map(([x, y]) => [L(`M${x} ${y}V${y - 236}`, C.tinta, 14), L(`M${x} ${y}V${y - 236}`, '#fff', 5), rect(x + 5, y - 232, 118, 40, { fill: C.rojo }), rect(x + 5, y - 192, 118, 40, { fill: C.amarillo }), rect(x + 5, y - 232, 118, 80, p('none')), elip(x, y + 2, 24, 7, { fill: '#D9BF8A' })])], { fondo: '#DDF1FF' })]],
  'rescate-tiempos': ['Mapa con una barca en apuros y tres ayudas: un barco a 25 minutos, un helicóptero a 10 y una lancha a 15', () => [640, 420, vineta(5, 5, 630, 410, [L('M40 60q20-12 40 0t40 0M480 360q20-12 40 0t40 0M60 250q20-12 40 0t40 0M420 60q20-12 40 0t40 0', '#8FD0F0', 6), P('M-10 330Q100 300 170 350T300 430H-10Z', p('#BFE6A8')), P('M460-10Q470 50 540 64T640 120V-10Z', p('#BFE6A8')),
    camino('M308 206L150 110M340 198L520 104M344 236L508 310'), barca(318, 220, 0.92, '#9A6236', [L('M0-14V-62', C.tinta, 6), P('M4-62L36-50L4-38Z', p(C.naranja, 4))]), L('M282 258q14 10 28 0t28 0t28 0', '#8FD0F0', 6),
    barca(104, 96, 1.2, C.azul, [rect(-22, -46, 48, 34, p('#fff')), rect(-4, -70, 18, 26, p(C.rojo, 4)), circ(-8, -30, 5, p(CIELO_, 3)), circ(12, -30, 5, p(CIELO_, 3))]), heli(536, 88, 0.98), barca(544, 324, 1.05, C.naranja, [P('M-10-14L6-40H24L30-14Z', p('#CFEFFF', 4)), L('M-62 8h-20M-58 18h-14', '#fff', 6)]),
    pastilla('25 min', 104, 150, 134), pastilla('10 min', 536, 152, 134), pastilla('15 min', 544, 376, 134)], { fondo: '#CDEBFA' })]],
  'busqueda-cuadricula': ['Un monte dividido en cuadros de seis por cuatro; ocho están tachados', () => { const l = 76, x = 6, y = 6; return [6 * l + 12, 4 * l + 12, [vineta(x, y, 6 * l, 4 * l, [P('M-10 230L90 90L150 160L250 40L360 190L420 120L480 220V320H-10Z', { fill: '#A9D99A' }), P('M0 260Q110 220 230 256T470 240V320H0Z', { fill: '#8CC97B' }), [[60, 214], [190, 226], [322, 246], [410, 206], [262, 270], [120, 280]].map(([a, b]) => P(`M${a} ${b - 34}L${a + 17} ${b}H${a - 17}Z`, { fill: '#4C9A55' })), L([1, 2, 3, 4, 5].map((i) => `M${i * l} 0V${4 * l}`).join('') + [1, 2, 3].map((i) => `M0 ${i * l}H${6 * l}`).join(''), '#fff', 4), Array.from({ length: 8 }, (_, i) => { const a = (i % 6) * l, b = Math.floor(i / 6) * l; return [rect(a, b, l, l, { fill: '#fff', fillOpacity: 0.45 }), L(`M${a + 17} ${b + 17}L${a + l - 17} ${b + l - 17}M${a + l - 17} ${b + 17}L${a + 17} ${b + l - 17}`, C.senal, 10)]; }), L([1, 2, 3, 4, 5].map((i) => `M${i * l} 0V${4 * l}`).join('') + [1, 2, 3].map((i) => `M0 ${i * l}H${6 * l}`).join(''), C.tinta, 4)], { fondo: '#DDF1FF' })]]; }],
};
const CIELO_ = '#CFEFFF';
const emergencia = {
  id: 'emergencia', help: `Carteles, planos y gente que ayuda: ${Object.entries(EMER).map(([k, v]) => `\`emergencia:${k}\` (${v[0][0].toLowerCase()}${v[0].slice(1)})`).join('; ')}.`,
  list: () => Object.keys(EMER), names: (k) => EMER[k]?.[0] ?? k,
  render(k) { if (!Object.hasOwn(EMER, k)) fallo('emergencia', k, `solo hay ${Object.keys(EMER).join(', ')}`); return lamina(...EMER[k][1]()); },
};
export const familias = [emergencia];
