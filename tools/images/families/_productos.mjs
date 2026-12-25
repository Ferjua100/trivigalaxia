// Cosas que se compran: dibujos propios y ligeros (unos 300 bytes) para etiquetas, escaparates, tiques y carteles.
// Cada uno se dibuja centrado en (0, 0) dentro de un cuadro de 100 × 100. [singular, plural, dibujo]
import { C, P, circ, elip, linea, mover, pinta, poli, rect } from './_trazo.mjs';

const p = (fill, w = 5, s = C.tinta) => pinta(fill, w, s); const L = (d, c = C.tinta, w = 4) => P(d, p('none', w, c));
export const PRODUCTOS = {
  // comida
  pan: ['pan', 'panes', () => [P('M-44 22C-52-2-16-40 26-42C44-42 50-26 42-14C26 14-6 38-28 38C-38 38-42 32-44 22Z', p('#E9A45B')), L('M-24-2l14 14M-4-18l14 14M16-30l14 12')]],
  leche: ['leche', 'leches', () => [P('M-26-18L-14-40H14L26-18V46H-26Z', p('#fff')), P('M-26 0H26V30H-26Z', p(C.azul)), L('M-26-18H26'), rect(-14, -48, 28, 9, p(C.azul), 2)]],
  manzana: ['manzana', 'manzanas', () => [P('M0-20C-16-34-44-26-42 6C-40 34-20 48 0 40C20 48 40 34 42 6C44-26 16-34 0-20Z', p(C.rojo)), L('M0-20Q0-38 6-46', C.tinta, 6), P('M4-32Q18-50 36-44Q26-28 4-32Z', p(C.verde, 4))]],
  pera: ['pera', 'peras', () => [P('M0-34C18-34 16-12 24 0C44 26 24 46 0 46C-24 46-44 26-24 0C-16-12-18-34 0-34Z', p('#C9DB4F')), L('M0-34Q0-44 6-49', C.tinta, 6)]],
  platano: ['plátano', 'plátanos', () => [P('M-34-38C-38 8-8 40 42 34C46 32 46 24 40 22C8 20-14-2-20-38C-22-46-34-46-34-38Z', p(C.amarillo)), L('M-27-32C-26 4 0 28 34 28', C.dorado, 4)]],
  naranja: ['naranja', 'naranjas', () => [circ(0, 4, 40, p(C.naranja)), P('M0-34Q14-50 32-42Q20-28 0-34Z', p(C.verde, 4)), L('M-26 4a26 26 0 0 1 12-20', '#FFC58A', 5)]],
  tomate: ['tomate', 'tomates', () => [elip(0, 8, 42, 36, p(C.rojo)), P('M0-28l8 12l18-4l-10 14l-16-6l-16 6l-10-14l18 4Z', p(C.verde, 4))]],
  zanahoria: ['zanahoria', 'zanahorias', () => [P('M-10-24C6-34 28-14 18 0L-38 44C-44 46-46 42-44 36Z', p(C.naranja)), P('M6-22C0-44 10-50 14-48C16-36 18-32 16-28C26-46 40-44 40-38C36-28 30-24 24-22C40-26 48-16 44-12C32-8 24-8 18-10Z', p(C.verde, 4)), L('M-18 0l8 6M-28 16l8 6')]],
  patata: ['patata', 'patatas', () => [P('M-42 6C-46-22-10-38 18-32C42-28 50 0 38 20C24 40-36 40-42 6Z', p('#D9A766')), L('M-20-6l6 4M8-16l6 3M14 14l7-3M-14 18l6-2')]],
  huevo: ['huevo', 'huevos', () => [P('M0-42C22-42 34-6 34 12C34 32 18 44 0 44C-18 44-34 32-34 12C-34-6-22-42 0-42Z', p('#F8D3AE')), L('M-18 6q2-16 9-24', '#fff', 6)]],
  queso: ['queso', 'quesos', () => [P('M-44 6L20-34C36-32 46-16 46 6V36H-44Z', p('#FFD55C')), L('M-44 6H46'), circ(-22, 22, 7, p('#F2B23A', 4)), circ(10, 20, 9, p('#F2B23A', 4)), circ(34, 24, 4, p('#F2B23A', 3))]],
  yogur: ['yogur', 'yogures', () => [P('M-32-22H32L24 44H-24Z', p('#fff')), P('M-29 0H29L25 26H-26Z', p(C.rosa)), rect(-38, -34, 76, 13, p(C.gris), 5)]],
  zumo: ['zumo', 'zumos', () => [rect(-26, -26, 52, 72, p(C.naranja), 4), circ(0, 12, 15, p(C.amarillo, 4)), L('M8-26V-48H24', C.tinta, 6)]],
  agua: ['agua', 'aguas', () => [P('M-10-34H10V-24C24-16 24-8 24 0V46H-24V0C-24-8-24-16-10-24Z', p('#C8ECFF')), rect(-11, -48, 22, 14, p(C.azul), 3), rect(-24, 6, 48, 20, p(C.azul))]],
  helado: ['helado', 'helados', () => [P('M-22-4H22L0 48Z', p('#E9A45B')), L('M-12 18L12 2M-6 32L16 10'), circ(0, -20, 26, p(C.rosaClaro)), circ(0, -45, 5, p(C.rojo, 3))]],
  galleta: ['galleta', 'galletas', () => [circ(0, 0, 40, p('#DDA15E')), [[-14, -16], [14, -20], [20, 8], [-8, 8], [-24, 14], [4, 26]].map(([x, y]) => circ(x, y, 5, { fill: C.marronOsc }))]],
  bocadillo: ['bocadillo', 'bocadillos', () => [P('M-46 2C-46-34 46-34 46 2Z', p('#E9A45B')), P('M-46 4q12 14 23 4t23 4t23-4t23-4v6H-46Z', p(C.verde, 4)), rect(-44, 10, 88, 8, p(C.rojo, 4)), P('M-44 18H44C44 36 32 36 24 36H-24C-32 36-44 36-44 18Z', p('#E9A45B'))]],
  chocolate: ['chocolate', 'chocolates', () => [rect(-32, -44, 64, 88, p('#8A5230'), 5), L('M0-44V0M-32-22H32M-32 0H32', '#5B321B'), P('M-32 4H32V44H-32Z', p(C.morado))]],
  caramelo: ['caramelo', 'caramelos', () => [P('M-22 0L-46-20V20ZM22 0L46-20V20Z', p(C.rosa)), circ(0, 0, 25, p(C.rosaClaro)), L('M-10-20Q-22 0-6 22M10-22Q-4 0 10 22', C.senal, 5)]],
  tarta: ['tarta', 'tartas', () => [rect(-38, -6, 76, 44, p('#F3B07C'), 6), P('M-38 8V0C-38-14 38-14 38 0V8Q28 20 19 8Q9 20 0 8Q-9 20-19 8Q-28 20-38 8Z', p('#fff')), linea(0, -12, 0, -30, 7, C.azul), P('M0-48q9 10 0 16q-9-6 0-16Z', p(C.amarillo, 3)), L('M-46 40H46', C.tinta, 6)]],
  cereales: ['cereales', 'cereales', () => [rect(-30, -44, 60, 88, p(C.rojo), 4), P('M-20 4H20Q18 28 0 28T-20 4Z', p('#fff', 4)), [[-10, -2], [2, -5], [12, -2]].map(([x, y]) => circ(x, y, 5, p(C.amarillo, 3))), rect(-20, -34, 40, 14, { fill: C.amarillo }, 4)]],
  aceite: ['aceite', 'aceites', () => [P('M-8-34H8V-20C22-12 22-2 22 6V46H-22V6C-22-2-22-12-8-20Z', p('#C9C93A')), rect(-10, -48, 20, 14, p(C.verdeOsc), 3), rect(-22, 10, 44, 20, p('#fff', 4))]],
  // cole
  lapiz: ['lápiz', 'lápices', () => mover([P('M-10-44H10V24L0 48L-10 24Z', p(C.amarillo)), rect(-10, -48, 20, 14, p(C.rosa), 4), P('M-10 24H10L0 48Z', p(C.piel)), P('M-4 38H4L0 48Z', p(C.tinta, 2))], 0, 0, 1, 35)],
  boli: ['boli', 'bolis', () => mover([P('M-9-30H9V26L0 46L-9 26Z', p(C.azul)), rect(-7, -46, 14, 16, p('#fff'), 3), L('M9-26h7v24')], 0, 0, 1, 35)],
  goma: ['goma', 'gomas', () => mover([rect(-38, -20, 76, 40, p('#fff'), 9), P('M-4-20H29A9 9 0 0 1 38-11V11A9 9 0 0 1 29 20H-4Z', p(C.azul))], 0, 0, 1, -18)],
  cuaderno: ['cuaderno', 'cuadernos', () => [rect(-32, -44, 68, 88, p(C.verde), 6), rect(-12, -26, 36, 22, p('#fff', 4), 3), L('M-38-30h12M-38-10h12M-38 10h12M-38 30h12', C.tinta, 5)]],
  libro: ['libro', 'libros', () => [P('M-34-36Q-34-46-24-46H34V34H-24Q-34 34-34 42Z', p(C.morado)), P('M-34 40Q-34 34-24 34H34V46H-26Q-34 46-34 40Z', p('#fff')), rect(-14, -28, 36, 16, { fill: C.lila }, 4)]],
  regla: ['regla', 'reglas', () => mover([rect(-48, -15, 96, 30, p('#FFE38A'), 4), L('M-36-15v14M-24-15v9M-12-15v14M0-15v9M12-15v14M24-15v9M36-15v14')], 0, 0, 1, -20)],
  tijeras: ['tijeras', 'tijeras', () => [L('M-20-46L14 18M20-46L-14 18', C.grisOsc, 9), circ(-20, 30, 14, p('none', 8, C.rojo)), circ(20, 30, 14, p('none', 8, C.rojo)), circ(0, -8, 4, { fill: C.tinta })]],
  pegamento: ['pegamento', 'pegamentos', () => [rect(-18, -20, 36, 66, p('#fff'), 5), rect(-18, 0, 36, 26, p(C.verde)), P('M-16-20V-34Q0-44 16-34V-20Z', p(C.gris)), rect(-20, -22, 40, 9, p(C.verde), 3)]],
  pinturas: ['pinturas', 'pinturas', () => [[-30, -10, 10, 30].map((x, i) => P(`M${x - 9}-10L${x}-42L${x + 9}-10Z`, p([C.rojo, C.amarillo, C.verde, C.azul][i]))), rect(-44, -10, 88, 52, p(C.naranja), 5), rect(-28, 6, 56, 18, { fill: '#fff' }, 4)]],
  mochila: ['mochila', 'mochilas', () => [L('M-12-36Q0-54 12-36', C.tinta, 6), P('M-34 42V-10Q-34-38 0-38T34-10V42Q34 46 28 46H-28Q-34 46-34 42Z', p(C.azul)), rect(-22, 8, 44, 28, p(C.celeste), 6), L('M-22-12H22'), L('M-8 8v8M8 8v8')]],
  // juguetes
  pelota: ['pelota', 'pelotas', () => [circ(0, 0, 42, p(C.rojo)), P('M-40-12Q0-32 40-12Q46 10 36 20Q0 2-36 20Q-46 10-40-12Z', p(C.amarillo, 4)), circ(-14, -28, 5, { fill: '#fff' })]],
  cometa: ['cometa', 'cometas', () => [P('M4-48L36-14L4 28L-24-14Z', p(C.naranja)), P('M4-48V28L-24-14Z', p(C.amarillo)), L('M-24-14H36M4 28q-18 8-8 14t-14 7')]],
  peonza: ['peonza', 'peonzas', () => [L('M0-46V-24', C.tinta, 8), P('M-38-14Q-38-26 0-26T38-14Q36 10 0 44Q-36 10-38-14Z', p(C.verde)), P('M-36-6Q0 8 36-6L27 12Q0 24-27 12Z', p(C.amarillo, 4))]],
  coche: ['coche', 'coches', () => [P('M-46 18V0L-28-6L-18-28H18L32-6L46 0V18Z', p(C.rojo)), P('M-18-6L-11-20H-1V-6ZM7-6V-20H14L22-6Z', p('#C8ECFF', 4)), circ(-24, 20, 12, p(C.grisOsc)), circ(24, 20, 12, p(C.grisOsc))]],
  oso: ['oso', 'osos', () => [circ(-24, -28, 13, p(C.marron)), circ(24, -28, 13, p(C.marron)), circ(0, 2, 38, p(C.marron)), elip(0, 16, 18, 14, p('#F3D2A8', 4)), circ(-14, -8, 4.5, { fill: C.tinta }), circ(14, -8, 4.5, { fill: C.tinta }), P('M-6 8H6L0 15Z', p(C.tinta, 3))]],
  puzle: ['puzle', 'puzles', () => P('M-38-26H-12C-20-48 20-48 12-26H38V-2C16-12 16 28 38 18V42H-38V18C-16 28-16-12-38-2Z', p(C.morado))],
  dado: ['dado', 'dados', () => [rect(-36, -36, 72, 72, p('#fff'), 14), [[-18, -18], [18, -18], [0, 0], [-18, 18], [18, 18]].map(([x, y]) => circ(x, y, 7, { fill: C.tinta }))]],
  globo: ['globo', 'globos', () => [L('M0 24q-10 12 2 24', C.tinta, 4), elip(0, -12, 30, 36, p(C.rosa)), P('M-6 30H6L0 22Z', p(C.rosa)), L('M-16-16q2-12 10-16', '#fff', 6)]],
  cromo: ['cromo', 'cromos', () => [rect(-30, -42, 60, 84, p(C.amarillo), 6), rect(-20, -32, 40, 46, p('#C8ECFF', 4), 3), P('M0-26l5 11l12 1l-9 8l3 12l-11-6l-11 6l3-12l-9-8l12-1Z', p(C.naranja, 3)), L('M-16 26H16', C.tinta, 5)]],
  comic: ['cómic', 'cómics', () => [rect(-34, -44, 68, 88, p('#fff'), 4), P('M-26-36H4V-6H-26Z', p(C.celeste, 4)), P('M12-36H26V-6H12Z', p(C.amarillo, 4)), P('M-26 2H-6V36H-26Z', p(C.rosa, 4)), P('M2 2H26V36H2Z', p(C.lima, 4))]],
  patinete: ['patinete', 'patinetes', () => [L('M-26 30H22L34-40M22-40H46', C.tinta, 7), P('M-30 22H16V30H-30Z', p(C.azul)), circ(-28, 38, 9, p(C.rosa)), circ(26, 38, 9, p(C.rosa))]],
  bici: ['bici', 'bicis', () => [circ(-26, 18, 20, p('none', 6)), circ(26, 18, 20, p('none', 6)), P('M-26 18L-10-16H16L0 18ZM16-16L26 18M-10-16L0 18', p('none', 6, C.rojo)), L('M-18-24H-2M10-28H22M16-16L13-28', C.tinta, 6)]],
  // ropa y cosas
  camiseta: ['camiseta', 'camisetas', () => [P('M-18-38Q0-24 18-38L46-20L34 2L26-4V42H-26V-4L-34 2L-46-20Z', p(C.verde)), P('M0-8l5 9h10l-8 7l3 10l-10-6l-10 6l3-10l-8-7h10Z', p(C.amarillo, 3))]],
  gorra: ['gorra', 'gorras', () => [P('M-36 12C-38-38 30-40 32 12Z', p(C.azul)), P('M-4 12H32C48 12 50 24 44 26C24 18 8 18-6 20Z', p(C.azulOsc)), circ(-2, -26, 4, p(C.amarillo, 3)), L('M-2-22Q-4-6-8 12')]],
  calcetines: ['calcetines', 'calcetines', () => [P('M-6-42H22V10C22 20-6 44-22 44C-38 44-36 26-26 20L-6 6Z', p(C.naranja)), rect(-6, -42, 28, 14, p('#fff')), L('M-6-12H22M-4 2H22', '#fff', 6)]],
  zapatillas: ['zapatillas', 'zapatillas', () => [P('M-44-20C-34-10-22-14-16-24L18 0C38 2 46 10 46 22H-44Z', p(C.rosa)), rect(-46, 22, 94, 12, p('#fff'), 5), L('M-8-16l-8 10M4-8l-8 10M15-1l-7 9', '#fff', 5)]],
  gafas: ['gafas', 'gafas', () => [circ(-22, 6, 18, p(C.grisOsc)), circ(22, 6, 18, p(C.grisOsc)), L('M-5 2Q0-4 5 2M-40 2L-46-14M40 2L46-14', C.tinta, 6), L('M-30 2q2-6 8-7M14 2q2-6 8-7', '#fff', 4)]],
  paraguas: ['paraguas', 'paraguas', () => [L('M0-40V32Q0 44 10 44T20 32', C.tinta, 6), P('M-46 0C-42-52 42-52 46 0Q36-10 24 0Q12-10 0 0Q-12-10-24 0Q-36-10-46 0Z', p(C.morado))]],
  planta: ['planta', 'plantas', () => [P('M0 4C-6-20-30-24-40-20C-34-2-14 6 0 4C2-26 14-42 34-42C36-18 18 2 0 4Z', p(C.verde)), P('M-26 8H26L20 46H-20Z', p('#D9774B')), rect(-30, 2, 60, 13, p('#D9774B'), 3)]],
  flor: ['flor', 'flores', () => [L('M0 0V46', C.verdeOsc, 7), P('M0 34Q18 14 28 24Q20 40 0 34Z', p(C.verde, 4)), [0, 72, 144, 216, 288].map((a) => mover(elip(0, -17, 11, 13, p(C.rosa)), 0, -14, 1, a)), circ(0, -14, 9, p(C.amarillo, 4))]],
  taza: ['taza', 'tazas', () => [P('M26-16H36A14 14 0 0 1 36 20H24', p('none', 8)), P('M-34-26H28V18Q28 36 10 36H-16Q-34 36-34 18Z', p(C.celeste)), P('M-3-8c8-10 20 0 0 16c-20-16-8-26 0-16Z', p(C.rojo, 3))]],
  vela: ['vela', 'velas', () => [rect(-12, -14, 24, 58, p(C.lila), 3), L('M0-14V-22'), P('M0-48q15 17 0 26q-15-9 0-26Z', p(C.amarillo, 4)), L('M-12 6L12-4M-12 26L12 16', '#fff', 5)]],
  jabon: ['jabón', 'jabones', () => [rect(-40, -14, 80, 46, p(C.lima), 18), elip(0, 8, 22, 11, p('none', 4)), circ(20, -30, 11, p('#C8ECFF', 4)), circ(-4, -36, 7, p('#C8ECFF', 4))]],
  entrada: ['entrada', 'entradas', () => mover([P('M-46-26H46V-9A9 9 0 0 0 46 9V26H-46V9A9 9 0 0 0-46-9Z', p(C.rosa)), P('M22-22V22', { ...p('none', 4), strokeDasharray: '1 9' }), P('M-14-15l5 10l11 1l-8 8l2 11l-10-5l-10 5l2-11l-8-8l11-1Z', p(C.amarillo, 3))], 0, 0, 1, -14)],
  billete: ['billete de bus', 'billetes de bus', () => [rect(-46, -28, 92, 56, p('#fff'), 6), P('M-34-14H8Q16-14 16-4V12H-34Z', p(C.azul, 4)), P('M-28-8H-16V0H-28ZM-10-8H2V0H-10Z', { fill: '#fff' }), circ(-22, 13, 6, p(C.grisOsc, 3)), circ(4, 13, 6, p(C.grisOsc, 3)), L('M28-14V14M36-14V14', C.tinta, 5)]],
  regalo: ['regalo', 'regalos', () => [rect(-34, -10, 68, 54, p(C.verde)), rect(-40, -24, 80, 16, p(C.verde), 3), P('M-7-24H7V44H-7Z', p(C.amarillo, 4)), P('M0-24C-30-22-28-50-12-44C-4-40 0-32 0-24C0-32 4-40 12-44C28-50 30-22 0-24Z', p(C.amarillo, 4))]],
};
const PLURAL = Object.fromEntries(Object.entries(PRODUCTOS).map(([k, [, pl]]) => [pl, k]));
export const listaProductos = () => Object.keys(PRODUCTOS).join(', ');
export const producto = (k, x, y, lado = 100) => mover(PRODUCTOS[k][2](), x, y, lado / 100);
/** «3 yogures», «yogur» */
export const nombreDe = (k, cuantos = 1) => (Object.hasOwn(PRODUCTOS, k) ? PRODUCTOS[k][cuantos > 1 ? 1 : 0] : k);
export { PLURAL, poli };
