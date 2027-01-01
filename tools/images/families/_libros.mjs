// Piezas que comparten los dibujos de Planeta Libros: libros cerrados, abiertos y antiguos, renglones, hojas y gente leyendo.
// Todo es nuestro y genérico: ni cubiertas de libros de verdad, ni personajes como los dibujaron sus autores.
import { C, L, P, arbol, azar, busto, cabeza, circ, elip, g, gato, letra, mover, n, nube, p, perro, persona, polar, poli, pon, rect, recta, sol, sueltos, tubo, vineta, CIELO, PARED, NOCHE, CESPED, MADERA, ARENA } from './_cine.mjs';

export const HOJA = '#FFFBEF', CREMA = '#FFF0CC', PERGAMINO = '#F3DDAE', LOMO = '#2B4AA8', TAPA = '#4D78E0', CORAL = '#FF6F59', CUERO = '#A5623A', CUEROOSC = '#74401F', ORO = '#F2B83A', MAR = '#63BEEA', ROCA = '#8D88A8';
/** Renglones de texto: barras redondeadas. `anchos` = largo de cada uno (0 = hueco). */
export const renglones = (x, y, anchos, { paso = 17, grueso = 6, color = '#8A86A8', centro = false } = {}) => L(anchos.map((a, i) => (a ? `M${n(centro ? x - a / 2 : x)} ${n(y + i * paso)}h${n(a)}` : '')).join(''), color, grueso);
/** Hoja suelta de `w` × `h`, lo que llena una lámina de página. */
export const hoja = (w, h, cuerpo, fondo = HOJA) => [w, h, [rect(14, 14, w - 20, h - 20, { fill: C.tinta, fillOpacity: 0.16 }, 6), rect(6, 6, w - 20, h - 20, p(fondo, 6), 5), cuerpo]];
/** Libro cerrado visto de frente, con el lomo a la izquierda y un poco de hojas debajo. Esquina en (0, 0). */
export const cerrado = (w, h, { color = TAPA, lomo = LOMO, d = 20, dibujo = '' } = {}) => [
  P(`M10 ${h - 4}L${10 + d * 0.5} ${h + d}H${w + d * 0.5 - 4}L${w - 4} ${h - 4}Z`, p(HOJA)), L(`M18 ${n(h + d * 0.32)}H${w}M22 ${n(h + d * 0.66)}H${w + 3}`, '#B9AE90', 3),
  P(`M6 ${h - 8}Q-2 ${h + d * 0.5} 8 ${h + d + 2}H${w + d * 0.5}`, p('none', 7, C.tinta)),
  rect(0, 0, w, h, p(color, 6), 9), P(`M6 3H30V${h - 3}H6Q3 ${h - 3} 3 ${h - 9}V9Q3 3 6 3Z`, { fill: lomo }), L(`M31 2V${h - 2}`, C.tinta, 4), dibujo];
/** Libro abierto centrado en (0, 0): `izq` y `der` van encima de cada página, con el origen en el centro del pliegue, arriba. */
export const abierto = (w, h, { izq = '', der = '', tapa = TAPA, hojas = HOJA, gi = 10, gd = 10 } = {}) => { const a = w / 2, b = h / 2; return [
  P(`M${-a - 12} ${-b + 4}H${a + 12}V${b + 16}H12Q0 ${b + 24}-12 ${b + 16}H${-a - 12}Z`, p(tapa, 6)),
  Array.from({ length: Math.round(gi / 5) }, (_, i) => P(`M0 ${-b + 14}Q${-a * 0.5} ${-b - 14} ${-a + i * 3} ${-b}V${b + 9 - i * 4}Q${-a * 0.5} ${b - 5 - i * 4} 0 ${b + 12}Z`, p(hojas, 3))), Array.from({ length: Math.round(gd / 5) }, (_, i) => P(`M0 ${-b + 14}Q${a * 0.5} ${-b - 14} ${a - i * 3} ${-b}V${b + 9 - i * 4}Q${a * 0.5} ${b - 5 - i * 4} 0 ${b + 12}Z`, p(hojas, 3))),
  P(`M0 ${-b + 14}Q${-a * 0.5} ${-b - 16} ${-a} ${-b}V${b}Q${-a * 0.5} ${b - 16} 0 ${b + 8}Q${a * 0.5} ${b - 16} ${a} ${b}V${-b}Q${a * 0.5} ${-b - 16} 0 ${-b + 14}Z`, p(hojas, 5)), L(`M0 ${-b + 14}V${b + 8}`, C.tinta, 4), izq, der]; };
/** Libro antiguo de cuero, de frente. */
export const viejo = (w, h, { dibujo = '', color = CUERO } = {}) => cerrado(w, h, { color, lomo: CUEROOSC, d: 24, dibujo: [rect(44, 16, w - 60, h - 32, p('none', 4, ORO), 4), dibujo] });
/** Libro pequeño para llevar en la mano o en un estante. */
export const librito = (x, y, k = 1, color = CORAL, giro = 0) => pon([rect(-22, -30, 44, 60, p(color), 4), L('M-12-30V30', C.tinta, 4), L('M-2-14H14M-2-2H14', '#fff', 5)], x, y, k, { giro });
/** Libros de pie en un estante, entre `x` y `x + w`, con la base en `y`. */
export const estante = (x, y, w, alto = 60, semilla = 3, { tabla = true } = {}) => { const r = azar(semilla), cs = ['#4D78E0', CORAL, '#F2B83A', '#3DA86B', '#8A5CF0', '#E86A92', '#FFF0CC']; let a = x + 3, s = []; while (a < x + w - 12) { const b = Math.min(12 + Math.floor(r() * 10), x + w - 2 - a), h = alto * (0.68 + r() * 0.3); s.push(rect(a, y - h, b, h, p(cs[Math.floor(r() * 7)], 3), 2)); a += b; } return [s, tabla ? L(`M${x - 4} ${y}H${x + w + 4}`, C.tinta, 7) : '']; };
/** Hombre de otra época, de pie en (0, 0) y de unos 170 de alto: sombrero y casaca lisos. */
export const antiguo = ({ ropa = '#7A4E8C', pelo = '#5B3524', sombrero = '#3A3760', brazos = [[-40, -46], [40, -46]], boca = 'recta', piernas = [[-13, 0], [13, 0]], ojos = 'abiertos', barba = false, ala = true } = {}) => [
  [-1, 1].map((s, i) => [tubo(`M${s * 11}-44L${piernas[i][0]} ${piernas[i][1] - 10}`, '#6B5340', 13), P(`M${piernas[i][0] - 11} ${piernas[i][1] - 13}H${piernas[i][0] + 9}Q${piernas[i][0] + 18} ${piernas[i][1] - 10} ${piernas[i][0] + 17} ${piernas[i][1]}H${piernas[i][0] - 11}Z`, p('#3A2A24', 4))]),
  brazos.map(([x, y], i) => [tubo(`M${i ? 20 : -20}-82L${n(x)} ${n(y)}`, ropa, 11), circ(x, y, 8.5, p('#F3C8A2', 4))]), P('M-26-92Q-24-98 0-98T26-92L30-36H-30Z', p(ropa)), L('M0-92V-40', C.tinta, 3),
  P('M-38-132Q-42-96-30-94H30Q42-96 38-132Z', p(pelo)), elip(0, -126, 34, 34, p('#F3C8A2')), ojos === 'susto' ? [-13, 13].map((x) => [circ(x, -128, 8, p('#fff', 3)), circ(x, -127, 3, { fill: C.tinta })]) : [-13, 13].map((x) => circ(x, -128, 4.5, { fill: C.tinta })), barba ? P('M-31-120Q-28-88 0-84Q28-88 31-120Q16-108 0-108T-31-120Z', p(pelo, 4)) : '', boca === 'sonrisa' ? L('M-11-112q11 10 22 0', C.tinta, 4) : boca === 'o' ? elip(0, -108, 6, 7, p('#8E2F45', 3)) : L('M-9-108H9', C.tinta, 4),
  sombrero ? (ala ? P('M-52-146Q0-162 52-146Q54-136 46-136Q0-148-46-136Q-54-136-52-146ZM-28-152Q-28-184 0-184T28-152Q0-160-28-152Z', p(sombrero, 4)) : P('M-35-136Q-36-168 0-168T35-136Q0-150-35-136Z', p(sombrero, 4))) : P('M-35-130Q-38-164 0-164T35-130Q20-148 0-146T-35-130Z', p(pelo, 4))];
export { ARENA, C, CESPED, CIELO, L, MADERA, NOCHE, P, PARED, arbol, azar, busto, cabeza, circ, elip, g, gato, letra, mover, n, nube, p, perro, persona, polar, poli, pon, rect, recta, sol, sueltos, tubo, vineta };
