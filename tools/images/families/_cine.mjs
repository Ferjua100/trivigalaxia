// Piezas que comparten los dibujos de Planeta Palomitas: cámara, foco, micrófono de palo, tira de película, butacas, calle y gente de rodaje.
// Todo es nuestro y genérico: ni letras de marcas, ni logotipos, ni nada que recuerde a un personaje de una película.
import { C, GENTE, L, LETRAS, P, busto, cabeza, chapa, circ, elip, fallo, g, gato, letra, linea, mover, n, p, perro, persona, poli, rect, tubo, vineta } from './_superheroes.mjs';
import { recta, sol } from './_laboratorio.mjs';
import { lamina } from './_fino.mjs';
import { azar, polar } from './_trazo.mjs';

export const CIELO = '#D8F0FF', PARED = '#FFF1DC', NOCHE = '#3A3470', SUELO = '#E9D8BE', CESPED = '#BFE6A8', MADERA = '#C98F55', CROMA = '#3DD26B', HIERRO = '#4A4E78', BUTACA = '#D8364A', ARENA = '#F6DFA4';

/** Familia hecha de dibujos sueltos: { nombre: ['Cómo se dice', () => [ancho, alto, cuerpo]] }. */
export const sueltos = (id, intro, D) => ({
  id, help: `${intro} ${Object.entries(D).map(([k, v]) => `\`${id}:${k}\` (${v[0][0].toLowerCase()}${v[0].slice(1)})`).join('; ')}.`,
  list: () => Object.keys(D), names: (k) => D[k]?.[0] ?? k,
  render(k) { if (!Object.hasOwn(D, k)) fallo(id, k, `solo hay ${Object.keys(D).join(', ')}`); const [w, h, cuerpo] = D[k][1](); return lamina(w, h, [cuerpo].flat(12).filter((t) => t !== false)); },
});
/** Un solo cuadro con marco. */
export const cuadro = (w, h, cuerpo, fondo = CIELO) => [w, h, vineta(5, 5, w - 10, h - 10, cuerpo, { fondo })];
/** Mover, girar y, si hace falta, mirar al otro lado. */
export const pon = (cuerpo, x, y, k = 1, { giro = 0, espejo = false } = {}) => g(cuerpo, { transform: `translate(${n(x)} ${n(y)})${giro ? ` rotate(${n(giro)})` : ''} scale(${Math.round(k * (espejo ? -1000 : 1000)) / 1000} ${Math.round(k * 1000) / 1000})` });
/** Lo mismo, pero todo de un color: una sombra o un contraluz. */
export const negro = (cuerpo, color = '#241E44') => [cuerpo].flat(12).join('').replace(/(fill|stroke)="#[0-9A-Fa-f]+"/g, `$1="${color}"`);

// ---------- Cosas del rodaje ----------
/** Trípode con las patas en (0, 0) y la cabeza en (0, -alto). */
export const tripode = (alto = 110) => { const d = `M0${-alto}L-34 0M0${-alto}L34 0M0${-alto}V-6`; return [L(d, C.tinta, 13), L(d, '#9AA0C4', 4), circ(0, -alto, 9, p(HIERRO, 4))]; };
/** Cámara de cine de lado, centrada en (0, 0) y de unos 130 de ancho. Mira a la derecha. */
export const camara = () => [L('M-30-26V-42H18V-26', C.tinta, 11), L('M-30-26V-42H18V-26', '#9AA0C4', 3), rect(-64, -12, 24, 22, p('#2B2A52'), 5), P('M30-15H44L66-27V27L44 15H30Z', p('#2B2A52')), elip(66, 0, 7, 24, p('#9BD8FF', 4)), rect(-46, -27, 80, 54, p('#6A70A8'), 9),
  circ(-16, 0, 16, p('#9AA0C4', 4)), circ(-16, 0, 4, { fill: C.tinta }), circ(20, -14, 5, { fill: C.rojo }), rect(8, 2, 17, 12, p(C.amarillo, 3), 2)];
export const camaraEnPie = (x, y, k = 1, { alto = 96, giro = 0, espejo = false } = {}) => pon([tripode(alto), pon(camara(), 0, -alto - 34, 1, { giro })], x, y, k, { espejo });
/** Foco de rodaje, con sus viseras, que alumbra a la derecha. Cabeza en (0, 0). */
export const foco = (luz = true) => [luz ? P('M34-26L190-96V96L34 26Z', { fill: '#FFF3B0', fillOpacity: 0.75 }) : '', P('M30-34L62-58V-44L34-22ZM30 34L62 58V44L34 22Z', p(HIERRO)), P('M-34-20Q-34-34-18-34H30V34H-18Q-34 34-34 20Z', p('#6A70A8')), elip(30, 0, 9, 32, p('#FFE27A', 4)), L('M-20-18H6M-20 0H6M-20 18H6', C.tinta, 4)];
export const focoEnPie = (x, y, k = 1, { alto = 130, giro = 0, espejo = false, luz = true } = {}) => pon([tripode(alto), pon(foco(luz), 0, -alto, 1, { giro })], x, y, k, { espejo });
/** Micrófono peludo en la punta de un palo. El micrófono, en (0, 0); el palo sale hacia `hasta`. */
export const microPeludo = (hasta = [170, -60], k = 1) => [tubo(`M26-10L${hasta[0]} ${hasta[1]}`, '#9AA0C4', 5, 4), pon([P('M-52 0Q-56-10-46-14Q-48-24-36-22Q-32-32-22-25Q-14-34-4-26Q6-34 14-25Q26-31 30-21Q42-22 42-12Q54-8 50 0Q54 8 42 12Q42 22 30 21Q26 31 14 25Q6 34-4 26Q-14 34-22 25Q-32 32-36 22Q-48 24-46 14Q-56 10-52 0Z', p('#8C7BB8')), L('M-34-8l-6-3M-20-12l-3-6M-4-12v-7M12-11l4-6M28-6l6-3M-34 8l-6 3M-20 12l-3 6M-4 12v7M12 11l4 6M28 6l6 3M-10 0h-8M16 0h-8', '#5C4E8C', 4)], 0, 0, k)];
export const claqueta = (titulos = true, abierta = 18) => [pon([rect(-70, -18, 140, 22, p('#fff')), [-58, -26, 6, 38].map((x) => P(`M${x}-18h18l-12 22h-18Z`, { fill: C.tinta }))], -70, -42, 1, { giro: -abierta }), rect(-140, -40, 140, 100, p('#3A3760'), 6), rect(-140, -40, 140, 22, p('#fff')), [-128, -96, -64, -32].map((x) => P(`M${x}-40h18l12 22h-18Z`, { fill: C.tinta })), titulos ? L('M-126 2H-14M-126 24H-14M-70 24V56', '#fff', 3) : ''].map((t) => pon(t, 70, 0));
/** Butaca de cine vista de frente, con el asiento en (0, 0). */
export const butaca = (color = BUTACA) => [P('M-40 8V-58Q-40-84 0-84T40-58V8Z', p(color)), L('M-18-62V-12M0-66V-12M18-62V-12', '#9E1F38', 4), rect(-42, -14, 84, 28, p('#F0596B'), 10), rect(-58, -26, 18, 54, p(HIERRO), 7), rect(40, -26, 18, 54, p(HIERRO), 7), L('M-26 14V34M26 14V34', C.tinta, 8)];

// ---------- Tira de película ----------
/** Tira con fotogramas de `fw` × `fh`. `cuadros`: lo que va en cada uno (con el 0, 0 en su esquina) o null si es el hueco. */
export function tira(x, y, fw, fh, cuadros, { fondo = '#fff', letras = false, sep = 12, primera = 0 } = {}) {
  const w = cuadros.length * (fw + sep) + sep, h = fh + 56, agujeros = Array.from({ length: Math.round(w / 26) }, (_, i) => { const a = x + ((i + 0.5) * w) / Math.round(w / 26) - 6; return rect(a, y + 8, 12, 12, { fill: '#fff' }, 3) + rect(a, y + h - 20, 12, 12, { fill: '#fff' }, 3); });
  return { w, h, cuerpo: [rect(x, y, w, h, p('#2B2A52'), 5), agujeros, cuadros.map((c, i) => { const a = x + sep + i * (fw + sep), b = y + 28; return c === null ? [rect(a, b, fw, fh, { ...p('#FFE4EE', 5, C.senal), strokeDasharray: '11 10' }, 6), letra('?', a + fw / 2, b + fh / 2, Math.min(fw, fh) * 0.62, { color: C.senal, peso: 15 })] : vineta(a, b, fw, fh, c, { fondo, borde: 4 }); }), letras ? cuadros.map((_, i) => chapa(LETRAS[i + primera], x + sep + i * (fw + sep) + fw / 2, y + h + 24, 20)) : ''] };
}
export const laTira = (fw, fh, cuadros, o = {}) => { const t = tira(5, 5, fw, fh, cuadros, o); return [t.w + 10, t.h + (o.letras ? 56 : 10), t.cuerpo]; };

// ---------- Decorados ----------
export const arbol = (x, y, k = 1, color = C.verde) => pon([P('M-9 0L-7-50H7L9 0Z', p(C.marron)), P('M-20-44C-52-42-54-78-32-84C-34-116 8-124 18-102C46-104 54-72 36-62C38-42 14-36 4-46C-4-38-14-38-20-44Z', p(color))], x, y, k);
const portal = (x, alto, color, tejado, suelo) => [rect(x, suelo - alto, 92, alto, p(color)), P(`M${x - 8} ${suelo - alto}L${x + 46} ${suelo - alto - 34}L${x + 100} ${suelo - alto}Z`, p(tejado)), rect(x + 34, suelo - 42, 26, 42, p(C.marron, 4), 3), [0, 1].map((f) => alto > 78 + f * 46 ? [14, 56].map((a) => [rect(x + a, suelo - alto + 14 + f * 42, 22, 26, p('#CFEFFF', 4), 2)]) : '')];
/** Calle con casas: el suelo empieza en `s`. */
export const calle = (w, s) => [[['#FFD9A8', C.rojo, 130], ['#BFE3D0', '#7A5CC8', 98], ['#FFC4D8', '#3D83F5', 146], ['#FFF0B8', C.rojo, 108], ['#D5CCFF', '#E9A92C', 134], ['#FFD9A8', '#2B8A46', 100]].map(([c, t, a], i) => (i * 100 < w ? portal(4 + i * 100, a, c, t, s) : '')), rect(-5, s, w + 10, 400, p('#D5D8E8')), L(`M-5 ${s + 26}H${w + 5}`, C.tinta, 4), rect(-8, s + 28, w + 16, 400, { fill: '#8A90B0' })];
/** Fondo desenfocado: las mismas cosas, sin bordes y pálidas. */
export const borroso = (w, h, s) => [[['#FFE6C7', 130], ['#D8EEE0', 98], ['#FFDDE8', 150], ['#FFF6D2', 110], ['#E6E0FF', 138]].map(([c, a], i) => rect(i * (w / 5), s - a, w / 5 + 2, a, { fill: c })), rect(0, s, w, h, { fill: '#E2E4EF' }), [[40, 60], [150, 30], [260, 70], [380, 36], [450, 90]].map(([x, y]) => circ(x, y, 17, { fill: '#fff', fillOpacity: 0.55 }))];
export const cortina = (w, h, color = '#B5283C') => Array.from({ length: Math.ceil(w / 34) }, (_, i) => rect(i * 34, -6, 36, h, p(i % 2 ? color : '#D8364A', 4)));
export const lagrima = (x, y, k = 1) => mover(P('M0-12C7-2 9 3 9 8A9 9 0 0 1-9 8C-9 3-7-2 0-12Z', p('#9BD8FF', 3)), x, y, k);
export const nube = (x, y, k = 1, c = '#fff') => pon(P('M-44 14C-62 14-62-10-42-10C-38-32-8-34 0-18C14-30 38-20 36-4C56-4 56 14 40 14Z', p(c, 4)), x, y, k);
export const bici = () => [[-44, 44].map((x) => [circ(x, 0, 30, p('none', 9)), circ(x, 0, 30, p('none', 3, '#9AA0C4')), L(`M${x - 28} 0H${x + 28}M${x} -28V28`, C.grisOsc, 2)]), L('M-44 0L-14-46H28L0 0ZM-14-46L0 0M28-46L44 0M28-46L24-66H40M-14-46L-18-58', C.tinta, 11), L('M-44 0L-14-46H28L0 0ZM-14-46L0 0M28-46L44 0', C.rojo, 4), rect(-32, -66, 28, 9, p(C.tinta, 2), 4)];
export const rayo = (x, y, k = 1) => pon(P('M8-50L-22 6H-2L-12 50L24-12H4L20-50Z', p(C.amarillo)), x, y, k);
export const cofre = (x, y, k = 1) => pon([P('M-44-14Q-44-48 0-48T44-14Z', p('#B5703A')), rect(-46, -14, 92, 46, p('#C98F55')), rect(-10, -22, 20, 24, p(C.amarillo, 4), 3)], x, y, k);
export { C, GENTE, L, LETRAS, P, azar, busto, cabeza, chapa, circ, elip, fallo, g, gato, lamina, letra, linea, mover, n, p, perro, persona, polar, poli, recta, rect, sol, tubo, vineta };
