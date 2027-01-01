// Piezas que comparten los dibujos de Planeta Compás: violín, guitarra, pentagramas y notas. Todo es nuestro y genérico, sin marcas.
import { C, HIERRO, L, LETRAS, MADERA, P, cabeza, chapa, circ, cuadro, elip, fallo, g, lamina, linea, mover, n, negro, p, persona, pon, rect, sueltos, tubo } from './_cine.mjs';
import { flecha } from './_trazo.mjs';
import { MUSICA } from './_letras.mjs';

export const PAPEL = '#FFFBEF', LATON = '#F2B632', SALA = '#FFF1DC', ROJIZA = '#C4683A', OSCURA = '#5B3424';
export const glifo = (k, x, y, esp, col = C.tinta) => mover(P(MUSICA[k][1], { fill: col }), x, y, esp / 25);
export const anchoG = (k, esp) => (MUSICA[k][0] * esp) / 25;

// ---------- Instrumentos ----------
const CAJA = 'M0 0C-58 0-76 40-60 74Q-44 96-60 118C-90 160-68 214 0 214C68 214 90 160 60 118Q44 96 60 74C76 40 58 0 0 0Z';
/** Violín de frente, con el mástil hacia arriba. La caja va de (0, 0) a (0, 214) y la voluta acaba en -222. */
export const violin = ({ color = ROJIZA, cuerdas = true, barbada = true, pica = false } = {}) => [pica ? [L('M0 214V262', C.tinta, 11), L('M0 214V258', '#9AA0C4', 4)] : '', P(CAJA, p(color)), P('M-11-176Q-26-182-24-202Q-20-224 2-222Q22-218 18-200L11-176Z', p(color)), L('M-2-204q8-6 10 2q-2 12-14 8', C.tinta, 4), [[-1, -188], [1, -180], [-1, -168], [1, -160]].map(([s, y]) => [L(`M${s * 9} ${y}H${s * 24}`, C.tinta, 9), circ(s * 26, y, 6, p(OSCURA, 3))]), rect(-11, -176, 22, 184, p(color)), P('M-9-160H9L13 84H-13Z', p('#2B2A52', 4)),
  [-1, 1].map((s) => L(`M${s * 34} 92q${s * -9} 3 ${s * -3} 12q${s * 9} 12 ${s * 4} 28q${s * -2} 9 ${s * 8} 9`, C.tinta, 6)), P('M-15 150H15L9 198H-9Z', p('#2B2A52', 4)), cuerdas ? L('M-6-160L-9 152M-2-160L-3 152M2-160L3 152M6-160L9 152', '#F4F1E4', 1.8) : '', P('M-23 126Q-20 114-12 116H12Q20 114 23 126Z', p('#F3D9A4', 4)), barbada ? P('M-60 172Q-56 152-34 158Q-12 166-10 188Q-14 210-32 208Q-58 198-60 172Z', p('#2B2A52', 4)) : ''];
/** Guitarra española tumbada, con el mástil a la derecha. Caja de x = 0 a 250 y mástil hasta 470; el centro, en y = 0. */
export const guitarra = ({ cuerdas = true, color = '#E6A85C' } = {}) => [P('M232-58C196-58 186-40 158-46C128-52 124-92 72-92C20-92 0-50 0 0S20 92 72 92C124 92 128 52 158 46C186 40 196 58 232 58C262 58 268 28 268 0S262-58 232-58Z', p(color)), circ(176, 0, 31, p(OSCURA)), circ(176, 0, 38, p('none', 4, OSCURA)), rect(44, -34, 15, 68, p(OSCURA, 4), 4), P('M206-15L432-13V13L206 15Z', p('#6B4426')), L('M236-15V15M262-15V15M286-14V14M309-14V14M331-14V14M352-14V14M372-13V13M391-13V13M410-13V13', '#F3D9A4', 4), [450, 468, 486].map((x) => [-1, 1].map((s) => [L(`M${x} ${s * 18}V${s * 32}`, C.tinta, 6), elip(x, s * 36, 8, 6, p('#F4F1E4', 3))])), P('M428-15L444-24H502V24H444L428 15Z', p(color)),
  cuerdas ? L('M52-11L432-10M52-6.500L432-6M52-2L432-2M52 2L432 2M52 6.500L432 6M52 11L432 10', '#FFFDF4', 2.4) : ''];
/** Batería vista de frente. */
export const bateria = () => [L('M70 250L96 110M330 250L304 110M96 110V84M304 110V84', C.tinta, 9), elip(88, 84, 66, 13, { ...p(LATON), transform: 'rotate(-8 88 84)' }), elip(314, 84, 66, 13, { ...p(LATON), transform: 'rotate(8 314 84)' }), [[150, 124], [250, 124]].map(([x, y]) => [P(`M${x - 42} ${y}V${y + 44}Q${x} ${y + 62} ${x + 42} ${y + 44}V${y}Z`, p('#3D83F5')), elip(x, y, 42, 14, p('#F4F1FA'))]), L('M66 262L84 222M110 262L92 222', C.tinta, 8), P('M38 190V224Q84 244 130 224V190Z', p('#3D83F5')), elip(84, 190, 46, 14, p('#F4F1FA')), P('M276 196V268H368V196Z', p('#3D83F5')), elip(322, 196, 46, 14, p('#F4F1FA')), L('M282 268V284M362 268V284', C.tinta, 8), circ(200, 214, 74, p('#3D83F5')), circ(200, 214, 58, p('#F4F1FA')), circ(200, 214, 16, { fill: '#CDB8FF' })];
/** Gaita con el soplete a la izquierda, el puntero abajo y el roncón hacia arriba. */
export const gaita = () => [L('M206 118L286 20', C.tinta, 24), L('M206 118L286 20', OSCURA, 13), L('M232 86l20 16M258 54l20 16', LATON, 9), P('M272 20L304 46L320 26L288 0Z', p(OSCURA)), L('M120 116L58 62', C.tinta, 19), L('M120 116L58 62', OSCURA, 9), rect(36, 42, 26, 16, { ...p('#F4F1E4', 4), transform: 'rotate(42 48 50)' }, 4), L('M104 196L70 300', C.tinta, 22), L('M104 196L70 300', OSCURA, 11), P('M60 300L82 306L86 324L44 314Z', p(OSCURA)), L('M95 222h2M89 240h2M83 259h2M77 278h2', '#FFF6E2', 7), P('M84 148Q84 100 140 102Q196 84 250 124Q292 160 262 204Q228 246 160 232Q84 220 84 148Z', p('#C22F3A')), L('M104 190Q150 218 230 204', C.amarillo, 7, { strokeDasharray: '4 14' }), circ(122, 118, 13, p(LATON, 4)), circ(206, 116, 14, p(LATON, 4)), circ(106, 192, 13, p(LATON, 4))];
/** Teclado: `blancas` teclas desde (x, y); `negras`, detrás de qué blancas hay una (0 = entre la primera y la segunda). */
export const teclado = (x, y, blancas, w, h, { negras = true, desde = 0 } = {}) => [Array.from({ length: blancas }, (_, i) => rect(x + i * w, y, w, h, p('#fff', 4), 4)), negras ? Array.from({ length: blancas - 1 }, (_, i) => ([0, 1, 3, 4, 5].includes((i + desde) % 7) ? rect(x + (i + 1) * w - w * 0.3, y, w * 0.6, h * 0.6, p('#2B2A52', 4), 3) : '')) : ''];
export const baqueta = (x1, y1, x2, y2, punta = C.rojo, r = 11) => [linea(x1, y1, x2, y2, 12), linea(x1, y1, x2, y2, 5, '#F3D9A4'), circ(x2, y2, r, p(punta, 4))];

// ---------- Pentagrama ----------
/** Cinco líneas desde `y` (la de abajo) hacia arriba, separadas `e`. */
export const lineas = (x1, x2, y, e, cuantas = 5) => Array.from({ length: cuantas }, (_, i) => linea(x1, y - i * e, x2, y - i * e, 3.4));
/** Nota en el pentagrama: `grado` 0 es la línea de abajo, y cada uno son medio espacio. */
export function nota(x, y, e, grado, tipo = 'negra', { color = C.tinta, plica, corta = false } = {}) {
  const cy = y - (grado * e) / 2, cab = tipo === 'redonda' || tipo === 'blanca' ? tipo : 'negra', a = anchoG(cab, e), sube = plica ?? grado < 4, px = x + (sube ? 1 : -1) * (a / 2 - 2), py = cy + (sube ? -1 : 1) * e * (corta ? 2.9 : 3.4);
  return [grado <= -2 ? linea(x - a * 0.85, y + e, x + a * 0.85, y + e, 3.4) : '', tipo === 'redonda' ? '' : linea(px, cy, px, py, 4.6, color), tipo === 'corchea' ? glifo('gancho', px - 2, py, e, color) : '', glifo(cab, x - a / 2, cy, e, color)];
}
export const barra = (x, y, e, ancho = 4) => linea(x, y, x, y - 4 * e, ancho);
/** Barra de repetición: puntos a la izquierda (`cierra`) o a la derecha. */
export const repite = (x, y, e, cierra = true) => { const s = cierra ? 1 : -1; return [linea(x, y, x, y - 4 * e, 10), linea(x - s * 13, y, x - s * 13, y - 4 * e, 3.4), circ(x - s * 24, y - 1.5 * e, 5, { fill: C.tinta }), circ(x - s * 24, y - 2.5 * e, 5, { fill: C.tinta })]; };
export const papel = (w, h, cuerpo) => [w, h, [rect(5, 5, w - 10, h - 10, p(PAPEL, 5), 12), cuerpo]];
export const letras = (puntos, r = 23) => puntos.map(([x, y], i) => chapa(LETRAS[i], x, y, r));
export { C, HIERRO, L, LETRAS, MADERA, P, cabeza, chapa, circ, cuadro, elip, fallo, flecha, g, lamina, linea, mover, n, negro, p, persona, pon, rect, sueltos, tubo };
