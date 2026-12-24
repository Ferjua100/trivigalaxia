// Dibujos hechos para el juego: lo que no trae Fluent Emoji y en primaria hace falta. Lienzo de 100×100, al estilo de los demás.
import { C, circulo as cir, el, grupo, polar, rect, texto, trazo } from './_comun.mjs';

const TONOS = {
  rojo: ['#FF5A5F', '#D7263D'], naranja: ['#FFA24C', '#EE6C0E'], amarillo: ['#FFDD55', '#F5B400'], verde: ['#4CD07D', '#1F9D55'], azul: ['#5B9BFF', '#2563EB'], morado: ['#A77BFF', '#6D3BE0'],
  rosa: ['#FF9CC6', '#F0569A'], marron: ['#B57B4F', '#7F4A26'], negro: ['#4A4660', '#211D33'], gris: ['#C9CCDD', '#9094AE'], blanco: ['#FFFFFF', '#E3E5F2'], celeste: ['#BDEBFF', '#6CC8F2'], crema: ['#FFE9C2', '#F3C98B'], piel: ['#FFD9A8', '#F0B878'],
};
/** Relleno degradado de arriba abajo con un tono de la lista (se define dentro del propio dibujo). */
const de = (t) => `url(#${t})`;
const defs = (cuerpo) => {
  const usados = Object.keys(TONOS).filter((t) => cuerpo.includes(`url(#${t})`));
  return usados.length ? el('defs', {}, usados.map((t) => el('linearGradient', { id: t, x1: 0, y1: 0, x2: 0, y2: 1 }, TONOS[t].map((c, i) => el('stop', { offset: i, 'stop-color': c }))))) : '';
};
const T = (d, fill, attrs) => trazo(d, { fill, ...attrs });
const L = (d, stroke, w, attrs) => trazo(d, { fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...attrs });
const elip = (cx, cy, rx, ry, fill, attrs) => el('ellipse', { cx, cy, rx, ry, fill, ...attrs });
const caja = (x, y, w, h, rx, fill, attrs) => rect(x, y, w, h, { rx, fill, ...attrs });
const girar = (hijos, g, x = 50, y = 50) => grupo(hijos, { transform: `rotate(${g} ${x} ${y})` });

const lista = [];
let cat = '';
const nuevo = (name, tags, hijos) => {
  const cuerpo = [hijos].flat(9).join('');
  lista.push({ name, tags: tags.split(', '), cat, dibujar: () => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="320" height="320">${defs(cuerpo)}${cuerpo}</svg>`, w: 320, h: 320 }) });
};

// ---------- Reciclaje: los contenedores de España por su color ----------
cat = 'Reciclaje';
const contenedor = (tono, oscuro, dibujo) => [
  cir(28, 90, 6, { fill: '#3A3650' }), cir(72, 90, 6, { fill: '#3A3650' }), T('M14 34H86L80 84Q79 89 74 89H26Q21 89 20 84Z', de(tono)), T('M70 34H86L80 84Q79 89 74 89H66Z', oscuro, { opacity: 0.35 }),
  T('M10 26Q10 12 26 12H74Q90 12 90 26V32Q90 36 86 36H14Q10 36 10 32Z', de(tono)), T('M10 28H90V32Q90 36 86 36H14Q10 36 10 32Z', oscuro, { opacity: 0.45 }), dibujo,
];
nuevo('Contenedor amarillo', 'reciclar, envases, plástico, latas, basura', contenedor('amarillo', '#B27A00', [caja(30, 18, 40, 6, 3, '#5B4300'), cir(50, 62, 15, { fill: '#fff', opacity: 0.35 })]));
nuevo('Contenedor azul', 'reciclar, papel, cartón, basura', contenedor('azul', '#12337F', [caja(24, 19, 52, 5, 2.5, '#0E2459'), cir(50, 62, 15, { fill: '#fff', opacity: 0.3 })]));
nuevo('Contenedor marrón', 'reciclar, orgánico, restos de comida, basura', contenedor('marron', '#4A2710', [caja(38, 18, 24, 6, 3, '#3B1E0B'), cir(50, 62, 15, { fill: '#fff', opacity: 0.25 })]));
nuevo('Contenedor gris', 'resto, basura', contenedor('gris', '#5A5E78', [caja(36, 18, 28, 6, 3, '#43465C'), cir(50, 62, 15, { fill: '#fff', opacity: 0.35 })]));
nuevo('Contenedor verde', 'reciclar, vidrio, botellas, iglú, basura', [T('M14 84C14 30 30 10 50 10S86 30 86 84Q86 90 80 90H20Q14 90 14 84Z', de('verde')), T('M64 13C78 22 86 44 86 84Q86 90 80 90H68C76 60 74 30 64 13Z', '#0B5B2E', { opacity: 0.35 }),
  cir(50, 40, 11, { fill: '#0F6B38' }), cir(50, 40, 7.5, { fill: '#06351B' }), cir(46, 66, 12, { fill: '#fff', opacity: 0.3 }), caja(45, 5, 10, 8, 3, '#0F6B38')]);
nuevo('Botella de plástico', 'envase, agua, reciclar, contenedor amarillo', [caja(41, 5, 18, 9, 2.5, de('azul')), T('M42 15H58V22Q70 28 70 40V88Q70 95 63 95H37Q30 95 30 88V40Q30 28 42 22Z', de('celeste'), { opacity: 0.85 }), caja(30, 46, 40, 20, 0, de('azul')), L('M36 74H64M36 82H64M37 38H63', '#3FA9DD', 2.5), T('M36 40Q36 32 43 27V44H36Z', '#fff', { opacity: 0.7 })]);
nuevo('Botella de vidrio', 'envase, reciclar, contenedor verde', [T('M43 6H57V32Q70 40 70 54V88Q70 95 63 95H37Q30 95 30 88V54Q30 40 43 32Z', de('verde')), caja(41, 5, 18, 8, 2.5, '#0F6B38'), T('M36 56Q36 46 44 40V86Q36 86 36 80Z', '#fff', { opacity: 0.45 }), caja(30, 58, 40, 20, 0, '#F4F1DE'), L('M38 65H62M42 71H58', '#8AA58F', 2.5)]);
nuevo('Lata de refresco', 'envase, metal, reciclar, contenedor amarillo', [T('M28 16H72L76 24V82L70 92H30L24 82V24Z', de('rojo')), T('M62 16H72L76 24V82L70 92H62Z', '#7D0F20', { opacity: 0.35 }), elip(50, 16, 22, 6, '#D9DCEF'), elip(50, 16, 17, 4, '#A9ADC4'), elip(54, 15.5, 6, 2, '#6E728A'), T('M30 92H70L66 96H34Z', '#A9ADC4'), T('M24 40Q40 30 50 46T76 50V64Q60 66 50 56T24 56Z', '#fff', { opacity: 0.9 })]);
nuevo('Cáscara de plátano', 'piel, orgánico, fruta, contenedor marrón', [T('M50 20C44 34 30 46 10 52C6 60 14 66 24 64C38 62 46 56 50 48C54 58 62 72 78 84C88 88 94 80 88 72C76 62 66 46 56 20Z', de('amarillo')), T('M50 24C48 44 42 66 34 82C36 92 48 92 52 84C58 70 58 44 56 24Z', '#FFE98A'), T('M48 22L49 10Q53 7 57 10L58 22Q53 26 48 22Z', '#7F6A1E'), L('M44 78Q50 62 52 40', '#F5B400', 2)]);
nuevo('Raspa de pescado', 'pez, espinas, orgánico, resto', [L('M32 50H76', '#B9BED6', 5), L('M42 34L46 50L42 66M53 36L57 50L53 64M64 40L67 50L64 60', '#B9BED6', 4.5), T('M34 28C16 30 8 42 6 50C8 58 16 70 34 72Q40 50 34 28Z', de('gris')), cir(20, 45, 4.5, { fill: '#fff' }), cir(20, 45, 2.2, { fill: C.tinta }), T('M74 50L94 32Q88 50 94 68Z', de('gris'))]);
nuevo('Corazón de manzana', 'resto, fruta, orgánico, contenedor marrón', [T('M30 22Q50 14 70 22Q74 30 66 36Q58 50 66 66Q74 72 70 80Q50 92 30 80Q26 72 34 66Q42 50 34 36Q26 30 30 22Z', '#FFF3CF'), T('M30 22Q50 14 70 22Q74 30 66 36Q50 42 34 36Q26 30 30 22Z', de('rojo')), T('M34 66Q50 60 66 66Q74 72 70 80Q50 92 30 80Q26 72 34 66Z', de('rojo')), L('M50 20Q50 10 56 6', '#7F4A26', 4), elip(47, 51, 2.4, 4.5, '#5B3418'), elip(54, 53, 2.4, 4.5, '#5B3418')]);

// ---------- Comida ----------
cat = 'Comida';
nuevo('Naranja', 'fruta, cítrico, zumo, vitamina C', [cir(40, 48, 32, { fill: de('naranja') }), T('M40 18Q44 6 60 6Q58 18 42 20Z', de('verde')), cir(68, 66, 26, { fill: '#F27A12' }), cir(68, 66, 22.5, { fill: '#FFF1DC' }), Array.from({ length: 8 }, (_, i) => { const a = polar(68, 66, 19.5, i * 45 + 5), b = polar(68, 66, 19.5, i * 45 + 40), c = polar(68, 66, 4, i * 45 + 22.5); return T(`M${c}L${a}Q${polar(68, 66, 22, i * 45 + 22.5)} ${b}Z`, '#FF9A2E'); })]);
nuevo('Calabaza', 'verdura, hortaliza, naranja, otoño', [elip(24, 58, 18, 28, '#E8690B'), elip(76, 58, 18, 28, '#E8690B'), elip(36, 58, 18, 31, '#F47E1B'), elip(64, 58, 18, 31, '#F47E1B'), elip(50, 58, 16, 33, '#FF9A3D'), T('M45 28Q46 14 38 8L48 5Q56 14 56 28Z', '#3E8E41')]);
nuevo('Ciruela', 'fruta, morado', [T('M50 24C74 14 92 34 88 58C84 82 64 94 50 94S16 82 12 58C8 34 26 14 50 24Z', de('morado')), L('M50 26Q42 54 50 92', '#4B21B0', 2.5, { opacity: 0.6 }), L('M50 26Q50 14 58 6', '#7F4A26', 4.5), T('M56 14Q66 2 82 8Q76 22 56 16Z', de('verde')), elip(28, 46, 6, 11, '#fff', { opacity: 0.35, transform: 'rotate(20 28 46)' })]);
nuevo('Aceite de oliva', 'botella, grasa, aceituna, cocina', [caja(43, 5, 14, 11, 3, '#5A4A1C'), T('M44 16H56V30Q72 38 72 52V88Q72 95 65 95H35Q28 95 28 88V52Q28 38 44 30Z', '#E9F2C4'), T('M28 54Q50 48 72 54V88Q72 95 65 95H35Q28 95 28 88Z', '#C9B515'), T('M34 56Q34 46 42 41V86Q34 86 34 80Z', '#fff', { opacity: 0.5 }), elip(47, 72, 7.5, 10, '#5E8C31', { transform: 'rotate(25 47 72)' }), elip(59, 70, 6.5, 9, '#7BA23F', { transform: 'rotate(-20 59 70)' }), L('M52 62Q54 56 62 56', '#3F5F1E', 2.5)]);
nuevo('Yogur', 'lácteo, postre, calcio, vaso', [T('M24 34H76L69 88Q68 94 62 94H38Q32 94 31 88Z', '#F4F5FC'), T('M25.5 46H74.500L70 76H30Z', de('rosa')), elip(50, 34, 27, 8, '#DDE1F2'), elip(50, 33, 22, 5.5, '#fff'), T('M44 58Q50 52 56 58Q58 66 50 72Q42 66 44 58Z', de('rojo')), T('M45 57Q50 51 55 57L50 59Z', de('verde')), L('M62 32L82 8', '#A9ADC4', 5)]);
nuevo('Paella', 'arroz, Valencia, España, plato, marisco', [
  [0, 180].map((a) => girar(L('M12 40Q-2 50 12 60', '#4A4660', 5), a)), cir(50, 50, 42, { fill: '#4A4660' }), cir(50, 50, 38, { fill: '#6E728A' }), cir(50, 50, 36, { fill: de('amarillo') }),
  Array.from({ length: 70 }, (_, i) => { const [x, y] = polar(50, 50, 33 * Math.sqrt((i + 0.5) / 70), i * 137.5); return elip(x, y, 2, 0.9, i % 3 ? '#FFF0A8' : '#D9920A', { transform: `rotate(${i * 67} ${x.toFixed(1)} ${y.toFixed(1)})` }); }),
  [[20, 0], [140, 1], [260, 0]].map(([a]) => girar([T('M50 40C40 38 36 26 44 20C52 15 62 20 62 28L57 29C56 24 50 22 47 26C45 31 48 35 53 36Z', '#FF7A45', { stroke: '#C7401A', 'stroke-width': 1.2 }), L('M42 25L47 27M43 32L47 31M48 20L50 24M56 20L55 25', '#C7401A', 1.2), T('M50 40L58 41L54 35Z', '#C7401A')], a)),
  [[80, 0], [200, 0], [320, 0]].map(([a]) => girar([elip(50, 25, 11, 6.5, '#2A2440'), elip(50, 25.5, 8.5, 4.2, '#FFE9C2'), elip(50, 26, 5.5, 2.8, '#F5923E')], a)),
  [[45, 13], [165, 15], [285, 13]].map(([a, r]) => { const [x, y] = polar(50, 50, r, a); return L(`M${(x - 6).toFixed(1)} ${y.toFixed(1)}q6-5 12 0`, '#D7263D', 3.6); }), [[110, 12], [230, 12], [350, 10]].map(([a, r]) => { const [x, y] = polar(50, 50, r, a); return L(`M${(x - 5).toFixed(1)} ${(y - 3).toFixed(1)}l10 6`, '#1F9D55', 3.4); })]);
nuevo('Tortilla de patatas', 'huevo, patata, España, plato', [elip(50, 68, 47, 20, '#DDE1F2'), elip(50, 65, 47, 20, '#fff'), elip(50, 65, 38, 14, '#E9ECF7'), T('M13 46Q11 54 14 61Q18 75 50 75T86 61Q89 54 87 46Z', '#E9AE34'), elip(50, 46, 37.5, 15.5, '#F6C445'), elip(50, 45, 33, 12.5, '#EFAF33', { opacity: 0.7 }),
  [[34, 41, 11, 4, -8], [60, 38, 12, 3.6, 5], [70, 47, 9, 3.6, 10], [45, 51, 12, 4, 4], [26, 48, 6, 2.6, -10]].map(([x, y, rx, ry, g]) => elip(x, y, rx, ry, '#B9671A', { opacity: 0.55, transform: `rotate(${g} ${x} ${y})` })),
  T('M50 46L85 52Q78 60 64 61Z', '#FFFDF6'), T('M50 46L64 61V75.4Q56 76 50 75.4Z', '#FFE79A'), T('M50 46L85 52L86 61Q80 72 64 75.4V61Z', '#FFFDF6'), T('M50 46L85 52L85.5 62L50 74Z', '#FFE79A'), [[58, 54, 5, 2], [70, 56, 6, 2], [60, 63, 6, 2.2], [76, 60, 5, 1.8]].map(([x, y, rx, ry]) => elip(x, y, rx, ry, '#FFF7D9')), T('M50 46L64 61V75.4Q56 76.5 50 75.500Z', '#F9D978')]);
nuevo('Espiga de trigo', 'cereal, pan, harina, campo', [L('M50 96Q48 70 50 24', '#C98A12', 4), [28, 40, 52, 64].map((y) => [elip(40, y, 6, 11, '#F0B32E', { transform: `rotate(-32 40 ${y})` }), elip(60, y, 6, 11, '#E0A020', { transform: `rotate(32 60 ${y})` })]), elip(50, 18, 6, 12, '#F7C64B'), L('M36 18L28 4M64 18L72 4M50 8V2M42 12L38 2M58 12L62 2', '#C98A12', 2.2)]);
const vaso = (liquido, extra = '') => [T('M24 10H76L69 88Q68 94 62 94H38Q32 94 31 88Z', '#DCEFFA', { opacity: 0.9 }), T('M27 30H73L68 86Q67.5 90 62 90H38Q32.5 90 32 86Z', de(liquido)), elip(50, 30, 23, 4, '#fff', { opacity: 0.45 }), T('M31 34H38L41 82H35Z', '#fff', { opacity: 0.5 }), extra];
nuevo('Vaso de agua', 'bebida, líquido, transparente', vaso('celeste'));
nuevo('Zumo de naranja', 'bebida, fruta, vaso', vaso('naranja', [cir(76, 18, 14, { fill: '#F27A12' }), cir(76, 18, 11, { fill: '#FFC27A' }), L('M76 8V28M66 18H86M69 11L83 25M83 11L69 25', '#FFF1DC', 1.8)]));
nuevo('Churros', 'desayuno, dulce, chocolate, España', [T('M50 56H94L90 88Q89 94 82 94H62Q55 94 54 88Z', '#fff'), T('M50 56H94L90 88Q89 94 82 94H62Q55 94 54 88Z', de('celeste'), { opacity: 0.6 }), elip(72, 56, 22, 6, '#fff'), elip(72, 56, 18.5, 4.5, '#5B2E12'), ['M10 60L46 14', 'M22 74L58 24', 'M36 84L64 40'].map((d) => [L(d, '#C77A2B', 13), L(d, '#E9A24E', 8), L(d, '#C77A2B', 1.8)])]);
nuevo('Sandía entera', 'fruta, verano, verde, redonda', [elip(50, 54, 44, 38, de('verde')), ['M50 16Q36 54 50 92', 'M30 21Q12 54 30 87', 'M70 21Q88 54 70 87'].map((d) => L(d, '#0F6B38', 6)), L('M50 17Q52 8 60 6', '#6B8E23', 4)]);

// ---------- Música ----------
cat = 'Música y arte';
nuevo('Guitarra española', 'instrumento, cuerda, flamenco, clásica', girar([caja(45.5, 6, 9, 46, 1, '#5A3216'), caja(43, 0, 14, 13, 2.5, '#3B1E0B'), T('M50 44C64 42 70 50 67 58C65 63 66 66 70 71C78 82 68 97 50 97S22 82 30 71C34 66 35 63 33 58C30 50 36 42 50 44Z', de('naranja')), T('M50 48C61 46 66 52 63 58C61 64 62 67 66 73C72 82 64 93.5 50 93.500S28 82 34 73C38 67 39 64 37 58C34 52 39 46 50 48Z', '#FFC37D'), cir(50, 63, 7.5, { fill: '#7F4A26' }), cir(50, 63, 5.5, { fill: '#2B1408' }), caja(41, 80, 18, 4, 1, '#3B1E0B'), L('M47 8V81M49 8V81M51 8V81M53 8V81', '#F4F1DE', 0.7), [16, 24, 32, 40].map((y) => L(`M46 ${y}H54`, '#C9A46B', 0.9))], 30));
nuevo('Castañuelas', 'instrumento, percusión, flamenco, España', [L('M34 26Q50 4 68 24', '#D7263D', 5), L('M34 26Q24 10 40 6M68 24Q80 8 62 5', '#D7263D', 4), girar([T('M10 48Q8 30 22 28H38Q52 30 50 48Q50 76 30 78Q10 76 10 48Z', de('marron')), elip(30, 54, 12, 15, '#5A3216'), elip(26, 50, 4, 6, '#fff', { opacity: 0.25 })], 14, 30, 50), girar([T('M52 50Q50 32 64 30H80Q94 32 92 50Q92 80 72 82Q52 80 52 50Z', de('marron')), L('M58 48Q58 38 66 36', '#E0B084', 3)], -12, 72, 54)]);
nuevo('Triángulo (instrumento)', 'percusión, metal, música', [L('M50 6V18', '#D7263D', 3), L('M58 82H18L50 20L82 82H72', '#9094AE', 8), L('M58 82H18L50 20L82 82H72', '#D9DCEF', 3.5), L('M92 30L66 62', '#6E728A', 5)]);
nuevo('Pandereta', 'instrumento, percusión, sonajas, Navidad', [cir(50, 50, 40, { fill: de('naranja') }), cir(50, 50, 31, { fill: '#FFF3DC' }), cir(50, 50, 31, { fill: 'none', stroke: '#C2570A', 'stroke-width': 2 }), [0, 60, 120, 180, 240, 300].map((a) => { const [x, y] = polar(50, 50, 38, a); return [girar(caja(x - 9, y - 4.5, 18, 9, 3, '#7A3506'), a, x, y), girar([elip(x, y - 1.5, 7.5, 2.6, '#FFE07A'), elip(x, y + 1.8, 7.5, 2.6, '#F5B400')], a, x, y)]; })]);
nuevo('Xilófono', 'instrumento, percusión, láminas, baquetas', [T('M8 30L92 40V46L8 40ZM8 74L92 62V68L8 84Z', '#7F4A26'), ['rojo', 'naranja', 'amarillo', 'verde', 'azul', 'morado'].map((t, i) => [caja(10 + i * 14, 22 + i * 3, 11, 66 - i * 6, 3, de(t)), cir(15.5 + i * 14, 36 + i * 2, 1.4, { fill: '#fff' }), cir(15.5 + i * 14, 76 - i * 2.2, 1.4, { fill: '#fff' })]), L('M30 96L74 14M58 96L92 22', '#D9A066', 3), cir(75, 12, 6, { fill: de('rojo') }), cir(93, 20, 6, { fill: de('azul') })]);
nuevo('Platillos', 'instrumento, percusión, metal', [girar([elip(34, 52, 13, 42, '#D99A00'), elip(31, 52, 12, 41, de('amarillo')), elip(30, 52, 5, 14, '#F9D14A'), caja(10, 46, 17, 12, 5, '#7A3506')], 10), girar([elip(66, 52, 13, 42, '#D99A00'), elip(69, 52, 12, 41, de('amarillo')), elip(70, 52, 5, 14, '#F9D14A'), caja(73, 46, 17, 12, 5, '#7A3506')], -10)]);
const cabeza = (x, y, llena, r = 1) => (llena ? elip(x, y, 13 * r, 9.5 * r, C.tinta, { transform: `rotate(-22 ${x} ${y})` }) : elip(x, y, 12 * r, 8.5 * r, '#fff', { stroke: C.tinta, 'stroke-width': 5 * r, transform: `rotate(-22 ${x} ${y})` }));
const plica = (x = 61.5) => L(`M${x} 72V12`, C.tinta, 4.5);
nuevo('Redonda', 'nota musical, figura, cuatro tiempos', [elip(50, 52, 24, 16, C.tinta), elip(50, 52, 10, 13, '#fff', { transform: 'rotate(-35 50 52)' })]);
nuevo('Blanca', 'nota musical, figura, dos tiempos', [plica(), cabeza(50, 78, false)]);
nuevo('Negra', 'nota musical, figura, un tiempo', [plica(), cabeza(50, 78, true)]);
nuevo('Corchea', 'nota musical, figura, medio tiempo', [plica(51.5), cabeza(40, 78, true), T('M49.3 10H53.700Q56 26 68 34Q80 44 70 62Q72 46 53.7 36Z', C.tinta)]);
nuevo('Semicorchea', 'nota musical, figura', [plica(51.5), cabeza(40, 78, true), [0, 15].map((y) => T(`M49.3 ${10 + y}H53.700Q56 ${24 + y} 68 ${31 + y}Q78 ${39 + y} 71 ${52 + y}Q72 ${41 + y} 53.7 ${33 + y}Z`, C.tinta))]);

// ---------- Animales ----------
cat = 'Animales';
nuevo('Lince ibérico', 'mamífero, felino, España, Doñana, peligro de extinción, cara', grupo([T('M16 6Q18 26 24 38L42 28Q30 20 16 6ZM84 6Q82 26 76 38L58 28Q70 20 84 6Z', '#B9783C'), T('M16 6L14 0L20 8ZM84 6L86 0L80 8Z', C.tinta), L('M17 9L14 1M83 9L86 1', C.tinta, 4), T('M22 18Q26 28 30 32L37 28Q28 24 22 18ZM78 18Q74 28 70 32L63 28Q72 24 78 18Z', '#FFD9A8'),
  T('M50 24C74 24 84 38 84 54C86 66 90 80 82 94C74 88 72 86 66 84Q58 92 50 92T34 84C28 86 26 88 18 94C10 80 14 66 16 54C16 38 26 24 50 24Z', '#D9964F'), T('M34 84C28 86 26 88 18 94C10 80 14 70 16 60Q26 62 34 84ZM66 84C72 86 74 88 82 94C90 80 86 70 84 60Q74 62 66 84Z', '#FFF3DC'), L('M20 88Q24 76 24 66M80 88Q76 76 76 66', '#5A3216', 2.5),
  elip(50, 74, 17, 14, '#FFF3DC'), [[38, 34], [50, 31], [62, 34], [30, 44], [70, 44], [44, 40], [56, 40]].map(([x, y]) => elip(x, y, 2.2, 3.2, '#5A3216')), elip(36, 54, 7, 6.5, '#F9E27A'), elip(64, 54, 7, 6.5, '#F9E27A'), elip(36, 54, 2.8, 5, C.tinta), elip(64, 54, 2.8, 5, C.tinta), T('M44 66H56Q56 72 50 74Q44 72 44 66Z', '#8E4B4B'), L('M50 74V78M50 78Q44 83 40 79M50 78Q56 83 60 79', '#5A3216', 2.2)], { transform: 'translate(4 6) scale(.92)' }));
nuevo('Cigüeña', 'ave, nido, campanario, patas largas, España', [L('M46 66V94M56 66V94M46 94H36M56 94H46', '#E5383B', 3.5), T('M30 24Q22 36 28 46Q34 66 56 68Q78 68 92 56Q80 46 60 44Q44 42 42 26Z', '#fff'), T('M30 24Q22 36 28 46Q34 66 56 68Q78 68 92 56Q80 46 60 44Q44 42 42 26Z', de('blanco')), T('M52 50Q74 48 94 60Q78 70 60 66Q50 60 52 50Z', de('negro')), cir(36, 20, 10, { fill: de('blanco') }), T('M28 18L2 28L30 25Z', '#E5383B'), cir(33, 18, 2, { fill: C.tinta })]);
nuevo('Estrella de mar', 'mar, cinco brazos, invertebrado', [T(`M${Array.from({ length: 10 }, (_, i) => polar(50, 54, i % 2 ? 21 : 44, i * 36).join(' ')).join('L')}Z`, de('naranja'), { stroke: '#F47E1B', 'stroke-width': 11, 'stroke-linejoin': 'round' }), Array.from({ length: 5 }, (_, i) => [16, 25, 34].map((r, k) => { const [x, y] = polar(50, 54, r, i * 72); return cir(x, y, 2.8 - k * 0.5, { fill: '#FFE0BF' }); })), cir(50, 54, 3.5, { fill: '#FFE0BF' })]);
nuevo('Orca', 'mamífero, mar, cetáceo, blanco y negro', [T('M50 32L56 6Q66 14 68 32Z', de('negro')), T('M4 56C8 36 28 28 50 28C70 28 80 40 86 50Q94 44 98 34Q99 50 92 58Q98 66 96 78Q86 72 82 62C70 72 50 76 34 74C16 74 4 68 4 56Z', de('negro')), T('M5 60Q20 62 34 66Q56 70 70 66Q52 77 34 74C16 74 6 68 5 60Z', '#fff'), elip(25, 46, 8, 4, '#fff', { transform: 'rotate(-12 25 46)' }), cir(18, 51, 2, { fill: '#fff' }), T('M36 66Q38 84 54 90Q56 76 48 67Z', de('negro')), T('M58 34Q70 36 76 46Q66 46 58 34Z', '#C9CCDD')]);
nuevo('Toro', 'mamífero, granja, cuernos, macho de la vaca, cara', [T('M30 26Q8 26 6 4Q14 14 34 14ZM70 26Q92 26 94 4Q86 14 66 14Z', de('crema')), T('M28 34Q10 28 6 40Q16 50 30 46ZM72 34Q90 28 94 40Q84 50 70 46Z', '#5A3216'), T('M50 10C70 10 78 24 76 42C74 58 72 66 72 76Q70 94 50 94T28 76C28 66 26 58 24 42C22 24 30 10 50 10Z', de('marron')), T('M38 12Q50 4 62 12Q58 26 50 30Q42 26 38 12Z', '#4A2710'), elip(50, 78, 21, 15, '#E9BFA0'), elip(42, 77, 3.5, 4.5, '#5A3216'), elip(58, 77, 3.5, 4.5, '#5A3216'), L('M43 82Q43 92 50 92T57 82', '#C9A227', 3), elip(37, 46, 3.5, 5, C.tinta), elip(63, 46, 3.5, 5, C.tinta)]);

// ---------- Señales ----------
cat = 'Formas y señales';
const poli = (lados, r, giro = 0, cx = 50, cy = 50) => `M${Array.from({ length: lados }, (_, i) => polar(cx, cy, r, giro + i * 360 / lados).join(' ')).join('L')}Z`;
nuevo('Señal de stop', 'parar, tráfico, octógono, rojo', [T(poli(8, 49, 22.5), '#fff', { stroke: '#C9CCDD', 'stroke-width': 1.5 }), T(poli(8, 44.5, 22.5), '#D7263D'), texto('STOP', 50, 50, 30, { color: '#fff', peso: 700 })]);
const triangulo = (abajo) => (abajo ? 'M9 14H91Q97 14 94 20L54 88Q50 94 46 88L6 20Q3 14 9 14Z' : 'M9 88H91Q97 88 94 82L54 12Q50 6 46 12L6 82Q3 88 9 88Z');
const dentro = (abajo) => (abajo ? 'M22 24H78L50 73Z' : 'M22 78H78L50 29Z');
nuevo('Ceda el paso', 'tráfico, triángulo, señal', [T(triangulo(true), '#D7263D'), T(dentro(true), '#fff')]);
const nino = (x, y, e) => grupo([cir(0, -14, 4, { fill: C.tinta }), L('M0 -9V2M0 -6L-6 0M0 -6L6 -1M0 2L-5 12M0 2L6 11', C.tinta, 3.6)], { transform: `translate(${x} ${y}) scale(${e})` });
nuevo('Peligro, niños', 'tráfico, triángulo, señal, colegio', [T(triangulo(false), '#D7263D'), T(dentro(false), '#fff'), nino(42, 65, 0.950), nino(58, 66, 0.820)]);
nuevo('Paso de peatones', 'tráfico, señal, cebra, cruzar', [caja(4, 4, 92, 92, 10, de('azul')), T('M50 16L88 82H12Z', '#fff'), [18, 30, 42, 54, 66, 78].map((x) => T(`M${x} 82L${x + 5} 74H${x + 10}L${x + 7} 82Z`, C.tinta)), cir(50, 34, 4.5, { fill: C.tinta }), L('M50 40L48 55M49 44L41 52M49 44L58 50M48 55L40 70M48 55L58 69', C.tinta, 4.5)]);
nuevo('Velocidad máxima 30', 'tráfico, límite, señal, prohibición', [cir(50, 50, 47, { fill: '#D7263D' }), cir(50, 50, 37, { fill: '#fff' }), texto('30', 50, 50, 46, { peso: 700 })]);
nuevo('Carril bici', 'tráfico, bicicleta, señal, obligación', [cir(50, 50, 47, { fill: de('azul') }), cir(30, 60, 13, { fill: 'none', stroke: '#fff', 'stroke-width': 4 }), cir(70, 60, 13, { fill: 'none', stroke: '#fff', 'stroke-width': 4 }), L('M30 60L42 40H62L70 60M42 40L50 60L62 40M30 60H50M42 40L40 34H36M62 40L60 32H66', '#fff', 4)]);
cat = 'Transportes';
for (const [luz, i] of [['rojo', 0], ['ámbar', 1], ['verde', 2]]) {
  nuevo(`Semáforo en ${luz}`, `luces, tráfico, ${['parar', 'precaución', 'pasar'][i]}`, [caja(46, 84, 8, 16, 0, '#6E728A'), caja(28, 3, 44, 84, 14, de('negro')), ['#FF3B3F', '#FFB000', '#22C55E'].map((c, k) => [cir(50, 18 + k * 27, 11.5, { fill: k === i ? c : '#5B576F' }), k === i ? [cir(50, 18 + k * 27, 13.5, { fill: 'none', stroke: c, 'stroke-width': 2, opacity: 0.6 }), elip(46, 13 + k * 27, 4, 2.6, '#fff', { opacity: 0.7 })] : ''])]);
}
// Círculos y cuadrados lisos (los de Fluent parecen bolas y botones).
cat = 'Formas y señales';
const PLANOS = { rojo: '#E5262F', azul: '#1F6BE8', amarillo: '#FFD21F', verde: '#22A652', naranja: '#FF8A1F', morado: '#7C3AED', rosa: '#FF8FC0', 'marrón': '#8A5230', negro: '#1B1829', blanco: '#FFFFFF', gris: '#9A9DB0' };
for (const [nombre, c] of Object.entries(PLANOS)) {
  const borde = { stroke: nombre === 'blanco' ? '#8A8FB0' : 'none', 'stroke-width': 2.5 };
  nuevo(`Círculo ${nombre}`, `forma, color, ${nombre}, redondo`, cir(50, 50, 44, { fill: c, ...borde }));
  nuevo(`Cuadrado ${nombre}`, `forma, color, ${nombre}`, caja(8, 8, 84, 84, 2, c, borde));
}

// ---------- Casa y colegio ----------
cat = 'Casa y objetos';
nuevo('Mesa', 'mueble, comer, madera', [T('M8 30L22 18H78L92 30Z', '#C98B57'), caja(6, 30, 88, 10, 3, de('marron')), T('M12 40H22L20 88H13ZM78 40H88L87 88H80Z', '#7F4A26'), T('M28 40H34L33 72H29ZM66 40H72L71 72H67Z', '#5A3216')]);
nuevo('Lámpara', 'luz, mesa, casa', [T('M34 10H66L82 50H18Z', de('amarillo')), T('M56 10H66L82 50H64Z', '#D99A00', { opacity: 0.4 }), caja(46.5, 50, 7, 32, 0, '#9094AE'), elip(50, 86, 22, 7, de('gris')), L('M68 50V62', '#6E728A', 2), cir(68, 64, 2.5, { fill: '#6E728A' })]);
nuevo('Nevera', 'frigorífico, cocina, frío, electrodoméstico', [caja(22, 4, 56, 90, 7, de('celeste')), L('M22 36H78', '#3FA9DD', 2.5), L('M31 18V29M31 44V62', '#fff', 5), caja(28, 93, 8, 5, 1, '#6E728A'), caja(64, 93, 8, 5, 1, '#6E728A'), T('M66 4H71Q78 4 78 11V87Q78 94 71 94H66Z', '#2C8FC4', { opacity: 0.3 })]);
nuevo('Lavadora', 'lavar, ropa, electrodoméstico', [caja(12, 6, 76, 88, 7, de('blanco'), { stroke: '#B9BED6', 'stroke-width': 1.5 }), L('M12 26H88', '#B9BED6', 2), caja(18, 12, 24, 8, 2, '#C9CCDD'), cir(66, 16, 4.5, { fill: '#9094AE' }), cir(78, 16, 3, { fill: '#22C55E' }), cir(50, 60, 27, { fill: '#9094AE' }), cir(50, 60, 21, { fill: '#DFF4FF' }), T('M29.5 62Q38 54 50 62T70.5 62A21 21 0 0 1 29.5 62Z', de('azul')), cir(43, 50, 3, { fill: '#fff' }), cir(56, 46, 2, { fill: '#fff' })]);
nuevo('Armario', 'mueble, ropa, dormitorio', [caja(14, 5, 72, 86, 4, de('marron')), caja(19, 11, 29, 74, 2, '#C98B57'), caja(52, 11, 29, 74, 2, '#C98B57'), cir(44, 50, 2.8, { fill: '#FFD21F' }), cir(56, 50, 2.8, { fill: '#FFD21F' }), caja(18, 91, 9, 6, 1, '#5A3216'), caja(73, 91, 9, 6, 1, '#5A3216')]);
nuevo('Buzón amarillo', 'carta, correo, enviar', [caja(44, 70, 12, 28, 0, '#6E728A'), T('M20 30Q20 8 50 8T80 30V72H20Z', de('amarillo')), T('M62 9Q80 13 80 30V72H66Z', '#C98A12', { opacity: 0.35 }), caja(29, 30, 42, 7, 3, C.tinta), caja(36, 26, 28, 9, 1, '#fff'), caja(32, 48, 36, 14, 2, '#fff'), L('M37 53H63M37 57H55', '#9094AE', 2)]);
nuevo('Silbato', 'árbitro, deporte, pitar', [T('M8 30H62A28 28 0 1 1 34 62L32 48H8Z', de('rojo')), cir(62, 58, 13, { fill: '#8E1525' }), cir(62, 58, 6, { fill: '#FFD9A8' }), caja(38, 24, 15, 11, 1.5, '#8E1525'), caja(4, 28, 8, 22, 3, '#8E1525'), cir(88, 38, 6, { fill: 'none', stroke: '#9094AE', 'stroke-width': 3.5 })]);
nuevo('Placa solar', 'energía, Sol, renovable, electricidad, panel', [cir(80, 21, 10, { fill: de('amarillo') }), L('M80 6V3M65 21H62M69 10L67 8M91 10L93 8M95 21H98', '#F5B400', 3), T('M22 34H78L92 78H8Z', '#D9DCEF'), T('M25 37H75L87.5 75H12.500Z', '#1E3A8A'), L('M41.5 37L37.5 75M58.5 37L62.5 75M21 49.500H79M17 62H83', '#8FB4FF', 1.8), T('M46 78H54V92H46Z', '#9094AE'), caja(32, 91, 36, 5, 2, '#6E728A')]);
nuevo('Aerogenerador', 'energía, viento, renovable, electricidad, molino', [T('M47 40H53L56 97H44Z', de('gris')), [0, 120, 240].map((a) => girar(T('M50 42Q57 28 52 5Q46 8 45 26Q45 36 50 42Z', '#F4F5FC', { stroke: '#9094AE', 'stroke-width': 1.5 }), a + 8, 50, 42)), cir(50, 42, 5.5, { fill: '#9094AE' })]);
nuevo('Molino de La Mancha', 'viento, harina, Quijote, aspas, España', [T('M28 36H72L78 96H22Z', de('blanco'), { stroke: '#B9BED6', 'stroke-width': 1.5 }), T('M24 38Q50 2 76 38Z', de('negro')), T('M43 96V78Q43 71 50 71T57 78V96Z', '#5A3216'), caja(35, 58, 7, 8, 1, '#3F6DFF'), caja(59, 58, 7, 8, 1, '#3F6DFF'), [45, 135, 225, 315].map((a) => girar([L('M50 36V-6', '#5A3216', 2.8), T('M50 26H60V-4H50Z', '#FFE9C2', { stroke: '#7F4A26', 'stroke-width': 1.4 }), L('M55 26V-4M50 18H60M50 10H60M50 3H60', '#7F4A26', 1)], a, 50, 36)), cir(50, 36, 4, { fill: '#5A3216' })]);
cat = 'Ciencia y colegio';
nuevo('Globo terráqueo', 'mundo, mapa, geografía, Tierra', [L('M66 8A40 40 0 1 1 22 74', '#C98A12', 5), cir(46, 42, 32, { fill: de('azul') }), T('M26 24Q40 12 48 18Q46 28 38 32Q40 42 32 46Q22 40 20 34ZM52 34Q66 28 72 36Q78 50 66 60Q56 62 54 50Q48 42 52 34ZM34 56Q44 54 46 62Q42 72 36 70Q30 62 34 56Z', de('verde')), caja(44, 82, 7, 10, 0, '#C98A12'), T('M24 97Q28 89 47 89T70 97Z', '#7F4A26')]);
nuevo('Pizarra', 'clase, tiza, escribir, verde', [caja(4, 14, 92, 66, 4, de('marron')), caja(10, 20, 80, 54, 1, '#1F6B4A'), L('M20 34H50M20 46H62M20 58H42', '#E8F5EE', 3), caja(14, 80, 72, 6, 2, '#5A3216'), caja(64, 76, 12, 4.5, 1.5, '#fff')]);
nuevo('Goma de borrar', 'colegio, estuche, borrar', girar([caja(10, 34, 80, 34, 8, de('rosa')), caja(38, 34, 52, 34, 6, de('azul')), caja(38, 34, 8, 34, 0, '#fff'), caja(12, 58, 76, 8, 4, '#000', { opacity: 0.1 })], -22));
nuevo('Sacapuntas', 'colegio, estuche, lápiz, afilar', [
  T('M0 40H34V60H0Z', de('amarillo')), T('M0 47H34V53H0Z', '#C98A12', { opacity: 0.45 }),
  T('M34 26H88Q92 26 92 30V70Q92 74 88 74H34Q30 74 30 70Q36 50 30 30Q30 26 34 26Z', de('gris')), T('M34 66H92V70Q92 74 88 74H34Q30 74 30 70Z', '#6E728A', { opacity: 0.5 }), L('M38 31V69M42 31V69', '#7C809C', 1.6),
  girar([caja(48, 36, 42, 19, 1.5, '#F7F8FF', { stroke: '#6E728A', 'stroke-width': 1.6 }), L('M49 52.5H89', '#9094AE', 1.6), cir(69, 44.5, 5.5, { fill: '#9094AE' }), L('M65.5 44.5H72.5', '#3A3650', 2)], 9, 69, 46),
  T('M62 20C54 6 74-2 84 8C92 18 80 26 74 20C80 20 84 14 78 10C70 6 64 12 68 20Z', '#FFE9C2', { stroke: '#C98A12', 'stroke-width': 1.6 })]);

cat = 'Ropa';
nuevo('Falda', 'prenda, vestir', [caja(30, 14, 40, 10, 3, '#4B21B0'), T('M30 24H70L90 84Q50 96 10 84Z', de('morado')), L('M40 26L30 88M50 26V91M60 26L70 88', '#4B21B0', 2.2, { opacity: 0.6 })]);
nuevo('Jersey', 'prenda, invierno, abrigo, lana', [T('M34 12Q50 22 66 12L84 22L96 74L82 79L76 50V90H24V50L18 79L4 74L16 22Z', de('verde')), L('M36 14Q50 25 64 14', '#0F6B38', 5), T('M24 82H76V90H24Z', '#0F6B38'), T('M4 74L6 66L20 71L18 79ZM96 74L94 66L80 71L82 79Z', '#0F6B38'), L('M26 50L34 42L42 50L50 42L58 50L66 42L74 50', '#fff', 4), L('M26 60L34 52L42 60L50 52L58 60L66 52L74 60', '#FFD21F', 3)]);
nuevo('Zapato de cordones', 'calzado, vestir, suela, tacón', [
  T('M6 82H96Q97 90 90 90H40V86Q38 84 34 84V94Q34 96 32 96H9Q6 96 6 93Z', '#3B1E0B'), T('M5 76H95Q98 80 96 84H6Q4 80 5 76Z', '#FFE9C2'), T('M5 80.5H96', 'none', { stroke: '#E0B273', 'stroke-width': 1.4, 'stroke-dasharray': '3 2' }),
  T('M8 26Q24 32 40 23L55 46Q64 56 80 58Q95 61 95 76H6Q3 50 8 26Z', de('azul')), T('M8 26Q24 32 40 23L43 28Q25 38 7.500 32Z', '#12337F'), T('M13 28Q11 18 18 17Q32 20 40 23Q25 32 13 28Z', '#0E2459'),
  T('M95 76Q95 61 80 58Q71 57 69 76Z', '#12337F', { opacity: 0.55 }), T('M6 76Q4 56 7 40Q20 44 22 76Z', '#12337F', { opacity: 0.55 }), L('M69 75Q70 62 77 58', '#BFD4FF', 1.6, { 'stroke-dasharray': '2.4 2.4' }), L('M22 75Q20 48 8 41', '#BFD4FF', 1.6, { 'stroke-dasharray': '2.4 2.4' }),
  T('M40 23L55 46Q60 52 66 54.5L56 66Q42 58 33 34Z', '#1D4FC4'), L('M36 36L48 31M41 45L53 40M47 54L59 48', '#fff', 4), L('M42 33Q26 12 21 21Q19 30 42 33Q46 13 55 15Q62 20 42 33', '#fff', 3.4), L('M13 58Q14 66 16 71', '#fff', 3, { opacity: 0.35 })]);

export const propios = lista;

// ---------- Siluetas (lienzo de 512, como las de Game-icons) ----------
const S = (d) => trazo(d, { fill: 'currentColor' });
const placas = (pts, a, b) => pts.map(([x, y, g, e]) => `<path fill="currentColor" stroke="#fff" stroke-width="5" d="M0 ${b}C${-a} ${b * 0.3} ${-a * 0.7} ${-b * 0.4} 0 ${-b}C${a * 0.7} ${-b * 0.4} ${a} ${b * 0.3} 0 ${b}Z" transform="translate(${x} ${y}) rotate(${g}) scale(${e})"/>`).join('');
const huella = (x, y, g) => `<g transform="translate(${x} ${y}) rotate(${g})">${[-38, 0, 38].map((a) => `<path fill="currentColor" transform="rotate(${a} 0 60)" d="M-20 62C-32 10-26-44 0-${a ? 78 : 104}C26-44 32 10 20 62Z"/>`).join('')}<ellipse cx="0" cy="66" rx="34" ry="30" fill="currentColor"/></g>`;
export const siluetasPropias = [
  { name: 'Oso hormiguero', tags: ['mamífero', 'hormigas'], grupo: 'Animales', cuerpo: [
    S('M196 318C204 346 202 372 190 392C186 402 192 408 200 408H240C248 408 250 400 244 392C236 378 236 360 246 336ZM276 330C284 352 284 374 276 392C272 402 278 408 286 408H322C330 408 332 400 324 394C314 382 314 356 326 326Z'),
    '<path fill="currentColor" stroke="#fff" stroke-width="7" stroke-linejoin="round" d="M500 352C470 318 428 288 384 262C380 240 362 230 348 242C322 214 282 196 238 192C196 190 160 196 138 220C108 192 62 192 36 228C8 268 4 344 10 420L28 388L38 430L54 392L68 434L84 394L100 426L112 386C118 360 130 344 146 334C152 360 146 388 134 408C126 420 130 430 142 430H196C206 430 208 420 201 411C193 400 193 388 198 374C204 358 216 346 232 340C264 348 292 346 314 338C324 362 324 388 314 408L300 430L318 426L320 438L334 428L342 440L350 428L366 434C372 416 366 404 358 392C352 370 358 342 372 322C412 326 450 344 482 368C498 380 512 366 500 352Z"/>',
    '<path fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" d="M364 312C330 298 292 268 262 220"/><path fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" d="M32 336C34 298 46 268 70 252M58 350C62 318 72 294 94 278"/><ellipse cx="388" cy="291" rx="7" ry="5" fill="#fff" transform="rotate(32 388 291)"/>'].join('') },
  { name: 'Huevo de dinosaurio', tags: ['nido', 'cría', 'cáscara'], grupo: 'Dinosaurios y prehistoria', cuerpo: [
    S('M256 34C348 34 420 170 420 296C420 402 350 478 256 478S92 402 92 296C92 170 164 34 256 34Z'),
    '<path fill="none" stroke="#fff" stroke-width="12" stroke-linejoin="round" d="M88 262L150 226L188 276L238 218L284 272L330 214L372 262L426 230"/>',
    [[196, 146, 22], [300, 124, 15], [286, 178, 10], [170, 366, 26], [262, 344, 14], [338, 372, 24], [262, 426, 16]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('')].join('') },
  { name: 'Huellas de dinosaurio', tags: ['pisadas', 'icnitas', 'tres dedos'], grupo: 'Dinosaurios y prehistoria', cuerpo: huella(158, 330, -8) + huella(354, 156, 10) },
  { name: 'Pirámides de Egipto', tags: ['faraones', 'desierto', 'Guiza', 'monumento'], grupo: 'Monumentos e historia', cuerpo: [
    '<circle cx="424" cy="100" r="42" fill="currentColor"/>', S('M330 226L486 420H174Z'),
    '<path fill="currentColor" stroke="#fff" stroke-width="12" stroke-linejoin="round" d="M196 96L392 426H8Z"/>', '<path fill="#fff" fill-opacity="0.28" d="M196 108L380 420H250Z"/>',
    '<path fill="none" stroke="#fff" stroke-width="6" d="M196 104L250 420M150 182L209 182M120 234L218 234M89 286L227 286M58 338L236 338M330 236L364 420"/>', S('M10 420H502V436H10Z')].join('') },
  { name: 'Presa', tags: ['energía', 'agua', 'embalse', 'pantano'], grupo: 'Inventos y energía', cuerpo: [
    S('M206 84H286V130L356 452H206Z'), '<path fill="none" stroke="#fff" stroke-width="7" d="M206 154H292M206 224H308M206 294H323M206 364H338M246 84V154M262 154V224M240 224V294M276 294V364M242 364V452M300 364V452"/>',
    S('M10 150Q34 130 58 150T106 150T154 150T194 146V452H10Z'), '<path fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" d="M34 210q18-14 36 0t36 0t36 0M34 286q18-14 36 0t36 0t36 0M34 362q18-14 36 0t36 0t36 0"/>',
    S('M364 398Q388 380 412 398T460 398T502 394V452H374Z')].join('') },
  { name: 'Estegosaurio', tags: ['dinosaurio', 'placas en la espalda', 'herbívoro'], grupo: 'Dinosaurios y prehistoria', cuerpo: [
    placas([[118, 262, -38, 0.6], [152, 214, -26, 0.85], [198, 172, -14, 1.1], [252, 152, 0, 1.25], [306, 166, 14, 1.1], [352, 204, 26, 0.9], [392, 246, 38, 0.65]], 34, 44),
    S('M22 330C26 304 52 292 80 290C108 280 120 262 150 236C190 202 240 188 280 196C330 204 366 234 390 268C414 300 446 306 494 282C480 322 440 344 400 340L392 352L398 424H350L344 370C320 378 270 380 236 374L228 424H178L176 362C150 350 130 340 112 334C92 348 60 352 36 346C26 344 20 340 22 330Z'),
    S('M452 304L492 246L474 300ZM430 312L446 252L452 308Z'), '<circle cx="58" cy="314" r="6" fill="#fff"/>'].join('') },
  { name: 'Triceratops', tags: ['dinosaurio', 'tres cuernos', 'herbívoro'], grupo: 'Dinosaurios y prehistoria', cuerpo: [
    S('M236 232C286 196 350 194 396 226C430 250 452 288 498 326C462 332 430 326 410 316C408 332 402 344 398 354L408 430H354L342 368C318 376 284 378 254 372L246 430H192L188 350C184 330 200 262 236 232Z'),
    '<path fill="currentColor" stroke="#fff" stroke-width="7" stroke-linejoin="round" d="M150 330C190 340 226 330 244 300C262 268 258 214 226 176L214 188L198 162L182 182L160 164L150 192C138 214 134 236 136 262Z"/>',
    S('M150 262L34 176C40 214 74 262 104 286ZM176 250L98 148C98 192 118 236 142 268ZM66 300L40 254C32 276 32 298 38 316Z'),
    S('M30 342C24 318 40 300 64 292C92 276 130 256 164 258C196 262 200 306 180 328C156 352 112 356 84 356C70 366 50 372 40 366C46 358 34 354 30 342Z'),
    '<circle cx="124" cy="294" r="8" fill="#fff"/><path fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" d="M42 344C60 346 78 342 94 334"/>'].join('') },
  { name: 'Anquilosaurio', tags: ['dinosaurio', 'coraza', 'maza en la cola', 'herbívoro'], grupo: 'Dinosaurios y prehistoria', cuerpo: [
    S('M18 322C22 298 48 284 78 286C96 246 150 210 226 208C306 206 352 244 378 282C400 298 424 300 440 290C436 262 462 246 484 260C504 272 504 304 486 316C468 328 446 322 438 312C414 332 392 336 376 334L384 392H338L328 350C290 360 220 360 180 352L172 392H126L122 340C104 346 78 350 50 346C30 344 16 336 18 322Z'),
    S('M112 252L104 216L140 232ZM158 226L160 186L194 214ZM218 210L232 170L256 210ZM284 218L306 184L318 232ZM336 246L364 222L364 266Z'),
    [[140, 274], [186, 252], [236, 244], [286, 254], [330, 278], [162, 304], [212, 292], [262, 292], [310, 310]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#fff"/>`).join(''), '<circle cx="56" cy="308" r="6" fill="#fff"/>'].join('') },
  { name: 'Torre Eiffel', tags: ['París', 'Francia', 'monumento', 'hierro'], grupo: 'Monumentos e historia', cuerpo: [
    S('M250 14H262V44H268V66H272L280 170H288V186H282C292 270 316 340 352 396H362V416H360L396 484H316C314 440 290 414 256 414S198 440 196 484H116L152 416H150V396H160C196 340 220 270 230 186H224V170H232L240 66H244V44H250Z'),
    '<path fill="none" stroke="#fff" stroke-width="7" d="M246 196L238 250M266 196L274 250M236 262L276 262M232 274L280 330M280 274L232 330M222 340H290M214 354C206 368 198 380 190 392M298 354C306 368 314 380 322 392M247 80L243 160M265 80L269 160"/>'].join('') },
  { name: 'Coliseo', tags: ['Roma', 'Italia', 'monumento', 'gladiadores', 'anfiteatro'], grupo: 'Monumentos e historia', cuerpo: [
    S('M24 410V212C40 196 70 184 110 176V122C150 108 210 100 268 100C350 100 430 114 488 136V410C420 428 340 436 256 436S92 428 24 410Z'),
    '<path fill="none" stroke="#fff" stroke-width="8" d="M110 176C160 166 210 164 256 164C340 164 430 176 488 194M24 288C90 270 170 262 256 262S422 270 488 288"/>',
    [52, 104, 158, 212, 268, 322, 374, 424].map((x, i) => { const y = 352 + 10 * Math.sin(Math.PI * i / 7); return `<path fill="#fff" d="M${x} ${y + 52}V${y}a18 20 0 0 1 36 0V${y + 52 + (i < 4 ? 3 : -3)}Z"/>`; }).join(''),
    [104, 158, 212, 268, 322, 374, 424].map((x) => `<path fill="#fff" d="M${x} ${244}V${212}a16 18 0 0 1 32 0V${244}Z"/>`).join(''),
    [158, 212, 268, 322, 374, 424].map((x) => `<rect x="${x + 6}" y="${124 + Math.abs(x - 268) / 14}" width="16" height="18" fill="#fff"/>`).join('')].join('') },
];
