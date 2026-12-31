// Piezas que comparten los dibujos de Planeta Súper: maniquíes con capa, antifaz, botas…, viñetas, bocadillos y la gente de las historietas.
// Todo es inventado y genérico: nada en el pecho, ni letras, ni animales, ni trajes rojos y azules, ni antifaces con orejas o picos.
import { C, L, P, chapa, circ, elip, letra, linea, mover, p, poli, rect } from './_laboratorio.mjs';
import { fallo, g, lista, n } from './_trazo.mjs';

export const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const MANIQUI = '#CDD3E6', TELA = '#8A5CF0', BOTA = '#0FA391', GUANTE = '#FFC93C', CORREA = '#EE7A0E', ANTIFAZ = '#3B2A78';
/** Trazo grueso con borde de tinta: brazos, piernas, cuerdas. */
export const tubo = (d, color, w = 16, b = 5) => L(d, C.tinta, w + b * 2) + L(d, color, w);

// ---------- Disfraces ----------
/** Tela de una capa: lisa, a rayas o de lunares. `rayas` y `puntos` son los trazos que caben dentro de esa silueta. */
const tejido = (clase, { rayas, puntos, r = 8 }) => (clase === 'rayas' ? L(rayas, '#FFE27A', 8) : clase === 'lunares' ? puntos.map(([x, y]) => circ(x, y, r, { fill: '#FFE27A' })) : '');
const COLOR_CAPA = { lisa: TELA, rayas: '#0E8F8A', lunares: '#D6417B' };
export const PIEZAS = { capa: 'capa', antifaz: 'antifaz', botas: 'botas', guantes: 'guantes', cinturon: 'cinturón' };
const ORDEN = Object.keys(PIEZAS);
/** `capa-rayas+botas` → { capa: 'rayas', botas: true }; `liso` = sin nada. */
export function leeTraje(t, familia, q) {
  const s = {}; if (t === 'liso') return s;
  for (const x of t.split('+')) {
    const [, k, clase] = /^([a-z]+)(?:-(lisa|rayas|lunares))?$/.exec(x) ?? [];
    if (!Object.hasOwn(PIEZAS, k ?? '') || (clase && k !== 'capa') || s[k]) fallo(familia, q, `«${x}» no es una pieza (hay: ${lista(PIEZAS)}, capa-rayas, capa-lunares; o «liso»)`);
    s[k] = k === 'capa' ? clase ?? 'lisa' : true;
  }
  return s;
}
export const dicho = (s) => { const xs = ORDEN.filter((k) => s[k]).map((k) => (k === 'capa' && s.capa !== 'lisa' ? `capa ${s.capa === 'rayas' ? 'a rayas' : 'de lunares'}` : PIEZAS[k])); return xs.length ? xs.join(', ').replace(/, ([^,]+)$/, ' y $1') : 'nada'; };

const capaDetras = (clase) => [
  P('M-24-154C-54-128-76-66-86-24C-70-8-54-32-36-20S-14-10 0-20S20-32 36-20S70-8 86-24C76-66 54-128 24-154Z', p(COLOR_CAPA[clase])),
  tejido(clase, { rayas: 'M-46-118L-72-36M-32-96L-47-38M46-118L72-36M32-96L47-38M0-58V-34', puntos: [[-49, -106], [-64, -68], [-70, -34], [-44, -44], [49, -106], [64, -68], [70, -34], [44, -44], [0, -40]] }),
];
const broche = (clase) => [P('M-31-152Q0-168 31-152Q26-134 0-130Q-26-134-31-152Z', p(COLOR_CAPA[clase])), circ(0, -138, 8, p(C.dorado, 4))];
const mano = (s) => [L(`M${s * 62}-88l${s * 13} 1M${s * 62}-82l${s * 11} 9M${s * 58}-79l${s * 4} 13`, C.tinta, 13), circ(s * 60, -88, 14, p(MANIQUI)), L(`M${s * 62}-88l${s * 13} 1M${s * 62}-82l${s * 11} 9M${s * 58}-79l${s * 4} 13`, MANIQUI, 6)];
const manopla = (s) => [P(`M${s * 34}-124L${s * 52}-140L${s * 66}-118L${s * 52}-102Z`, p('#fff', 4)), P(`M${s * 44}-114L${s * 58}-122C${s * 74}-106 ${s * 88}-96 ${s * 84}-80C${s * 80}-66 ${s * 58}-66 ${s * 50}-78C${s * 44}-88 ${s * 44}-100 ${s * 44}-114Z`, p(GUANTE)), L(`M${s * 55}-92q${s * 4} 8 ${s * 13} 7`, C.tinta, 4)];
const zapatilla = (s) => [P(`M${s * 6}-20H${s * 28}Q${s * 46}-14 ${s * 46}-2H${s * 4}Q${s * 2}-14 ${s * 6}-20Z`, p('#fff')), L(`M${s * 6}-6H${s * 44}`, C.grisOsc, 4)];
const bota = (s) => [P(`M${s * 5}-50H${s * 32}V-24Q${s * 50}-20 ${s * 50}-2H${s * 3}V-24Z`, p(BOTA)), P(`M${s * 2}-59H${s * 36}V-43H${s * 2}Z`, p('#BFF0E6', 4))];
/** Persona disfrazada, de pie en (0, 0) y de unos 235 de alto. Sin cara: es un maniquí. `extra` va encima del cuerpo y debajo del cinturón. */
export function figura(s, { extra = '', cabeza = true } = {}) {
  return [
    s.capa ? capaDetras(s.capa) : '',
    [-1, 1].map((k) => [tubo(`M${k * 26}-138L${k * 56}-96`, MANIQUI, 15), tubo(`M${k * 17}-72V-20`, MANIQUI, 20)]),
    s.guantes ? [-1, 1].map(manopla) : [-1, 1].map(mano),
    [-1, 1].map(s.botas ? bota : zapatilla),
    P('M-32-138Q-30-150 0-150T32-138L28-94Q36-76 34-62H-34Q-36-76-28-94Z', p('#E3E7F3')), L('M0-76V-64', C.grisOsc, 4), extra,
    s.cinturon ? [P('M-33-96Q0-86 33-96L34-78Q0-68-34-78Z', p(CORREA)), circ(0, -83, 14, p(C.amarillo)), circ(0, -83, 5, p('#fff', 3))] : '',
    s.capa ? broche(s.capa) : L('M-14-149Q0-138 14-149', C.grisOsc, 4),
    cabeza ? [elip(0, -190, 37, 41, p(MANIQUI)), P('M-23-207q6-11 16-13', p('none', 5, '#fff')), s.antifaz ? antifaz(0, -190) : L('M0-182v9', '#A9B0CB', 5)] : '',
  ];
}
/** Antifaz liso, centrado en los ojos. */
export const antifaz = (x, y, k = 1, color = ANTIFAZ, forma = 0) => mover([
  P(['M-38-12Q0-20 38-12Q42 6 28 13Q12 17 0 5Q-12 17-28 13Q-42 6-38-12Z', 'M-38-14H38V12H6L0 4L-6 12H-38Z', 'M-22-15Q0-8 22-15Q40-12 40 0Q38 15 22 15Q8 15 0 4Q-8 15-22 15Q-38 15-40 0Q-40-12-22-15Z', 'M-40-8Q-20-20 0-10Q20-20 40-8L30 12Q14 16 0 4Q-14 16-30 12Z'][forma], p(color)),
  elip(-18, -1, 9, 6.5, { fill: '#fff' }), elip(18, -1, 9, 6.5, { fill: '#fff' })], x, y, k);
/** De espaldas: `parche` es 'izq', 'der' o ''. Sin capa, para que se vea la espalda. */
export const parche = (x, y) => mover([rect(-13, -13, 26, 26, p('#FF8A5C', 4), 4), L('M-7-18v8M4-18v8M-18-6h8M-18 6h8M10-6h8M10 6h8M-6 10v8M5 10v8', C.tinta, 3)], x, y, 1.05);
export const espalda = (lado) => [
  [-1, 1].map((k) => [tubo(`M${k * 26}-138L${k * 56}-96`, MANIQUI, 15), tubo(`M${k * 17}-72V-20`, MANIQUI, 20), mano(k), P(`M${k * 6}-20H${k * 28}Q${k * 34}-14 ${k * 34}-2H${k * 4}Q${k * 2}-14 ${k * 6}-20Z`, p('#fff')), L(`M${k * 8}-10h${k * 22}`, C.grisOsc, 4)]),
  P('M-36-138Q-34-150 0-150T36-138L30-94Q36-76 34-62H-34Q-36-76-30-94Z', p('#E3E7F3')), L('M0-134V-70', C.grisOsc, 3), lado ? parche(lado === 'izq' ? -20 : 20, -122) : '',
  elip(0, -190, 37, 41, p('#7A4B2E')), L('M-20-216Q-26-190-16-164M0-222V-160M20-216Q26-190 16-164', '#5B3524', 4), rect(-12, -156, 24, 12, p(MANIQUI, 4), 3),
];
/** Capa suelta y extendida, vista por detrás, con el cuello en (0, 0): `largo` de tela. `puntos`: dónde van los lunares. */
export function capaSuelta(clase = 'lisa', largo = 110, { puntos, color } = {}) {
  const b = 34 + largo * 0.2, y = largo, w = b / 2, ancho = (h) => 30 + (b - 30) * (h / y);
  const filas = Math.max(2, Math.round(largo / 34)), rayas = Array.from({ length: 5 }, (_, i) => { const t = (i - 2) / 2.6; return `M${n(ancho(18) * t)} ${i % 4 ? 14 : 26}L${n(b * t)} ${n(y - 13)}`; }).join('');
  const pts = puntos ?? Array.from({ length: filas }, (_, f) => { const h = 26 + (f * (y - 42)) / (filas - 1), k = f % 2 ? 2 : 3; return Array.from({ length: k }, (_, i) => [(i - (k - 1) / 2) * ancho(h) * 0.62, h]); }).flat();
  return [P(`M-12-2C-26 0-33 6-37 20L${n(-b)} ${y}q${n(w / 2)} 12 ${n(w)} 0t${n(w)} 0t${n(w)} 0t${n(w)} 0L37 20C33 6 26 0 12-2Z`, p(color ?? COLOR_CAPA[clase])), puntos ? puntos.map(([x, h]) => circ(x, h, 8.5, { fill: '#FFE27A' })) : tejido(clase, { rayas, puntos: pts, r: 6.5 }),
    P('M-16-16Q-8-9 0-9T16-16L22 4Q8 12 0 12T-22 4Z', p(C.dorado, 4))];
}
export const botaSuelta = (x, y, k = 1, color = BOTA, giro = 0) => mover([P('M-17-52H13V-16Q36-14 36 6H-19Z', p(color)), P('M-21-62H17V-48H-21Z', p('#fff', 4)), L('M-17 0H34', C.tinta, 4)], x, y, k, giro);

// ---------- Viñetas y bocadillos ----------
/** Viñeta: lo que se sale del recuadro no se ve. `cuerpo` se dibuja con el (0, 0) en su esquina. */
export const vineta = (x, y, w, h, cuerpo, { fondo = '#fff', borde = 6, marco } = {}) => [
  `<svg x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}">${[rect(0, 0, w, h, { fill: fondo }), cuerpo].flat(12).filter((t) => t !== false).join('')}</svg>`,
  marco ?? rect(x, y, w, h, p('none', borde), 3)];
/** Bocadillo redondeado centrado en (x, y), con un pico hacia cada punto de `picos`. */
export function globo(x, y, w, h, picos = [], { fill = '#fff', cuerpo = '', borde = 5 } = {}) {
  const colas = picos.map(([tx, ty]) => {   // la base del pico, en el lado del bocadillo que mira a quien habla
    const abajo = ty > y + h / 2 || ty < y - h / 2, s = abajo ? Math.sign(ty - y) : Math.sign(tx - x), base = Math.min(24, (abajo ? w : h) * 0.32);
    const bx = abajo ? Math.max(x - w / 2 + base * 1.2, Math.min(x + w / 2 - base * 1.2, x + (tx - x) * 0.45)) : x + s * (w / 2 - 4), by = abajo ? y + s * (h / 2 - 4) : y;
    return abajo ? [[bx - base / 2, by], [tx, ty], [bx + base / 2, by]] : [[bx, by - base / 2], [tx, ty], [bx, by + base / 2]];
  });
  const r = Math.min(h / 2, 28);
  return [colas.map((c) => poli(c, p(fill, borde))), rect(x - w / 2, y - h / 2, w, h, p(fill, borde), r), colas.map(([a, b, c]) => poli([a, [a[0] + (b[0] - a[0]) * 0.35, a[1] + (b[1] - a[1]) * 0.35], [c[0] + (b[0] - c[0]) * 0.35, c[1] + (b[1] - c[1]) * 0.35], c], { fill })), cuerpo];
}
export const suelo = (y, w, color = '#E9D8BE') => [rect(-4, y, w + 8, 400, { fill: color }), linea(-4, y, w + 4, y, 5)];

// ---------- La gente de las historietas ----------
const PELOS = {
  // detrás de la cabeza, delante
  coletas: (c) => [[-1, 1].map((s) => [elip(s * 47, 2, 17, 24, p(c)), circ(s * 38, -12, 6, p(C.amarillo, 3))]), P('M-40-6C-46-50 46-50 40-6C30-22 12-28 0-28S-30-22-40-6Z', p(c))],
  rizos: (c) => ['', [[-30, -26, 15], [-12, -40, 16], [12, -40, 16], [30, -26, 15], [-39, -8, 11], [39, -8, 11]].map(([x, y, r]) => circ(x, y, r, p(c))).concat(P('M-34-14Q0-34 34-14L26-36H-26Z', { fill: c }))],
  corto: (c) => ['', P('M-40-4C-50-52 48-56 40-4C36-18 30-24 24-26C6-18-14-20-24-28C-32-22-38-14-40-4Z', p(c))],
  melena: (c) => [P('M-42-6C-52-56 52-56 42-6C46 24 50 34 44 44H-44C-50 34-46 24-42-6Z', p(c)), P('M-40-4C-42-46 42-46 40-4C28-24 4-26-8-30C-16-20-34-18-40-4Z', p(c))],
  mono: (c) => [circ(0, -48, 17, p(c)), P('M-40-4C-46-48 46-48 40-4C32-24 14-30 0-30S-32-24-40-4Z', p(c))],
  calvo: (c) => ['', [-1, 1].map((s) => P(`M${s * 38} 6C${s * 50}-4 ${s * 48}-22 ${s * 37}-22Z`, p(c)))],
};
export const GENTE = {
  nina: { piel: '#B97A4B', pelo: ['coletas', '#2B1E33'], ropa: C.amarillo, falda: C.verde }, nino: { piel: '#F7C79C', pelo: ['rizos', '#B5562A'], ropa: '#0FA391', falda: '#5B5F86' }, otro: { piel: '#8C5A3A', pelo: ['corto', '#241A2C'], ropa: C.naranja, falda: '#5B5F86' },
  otra: { piel: '#FBD3AE', pelo: ['melena', '#8A4B22'], ropa: C.morado, falda: C.celeste }, maestra: { piel: '#E8B288', pelo: ['melena', '#3B2A24'], ropa: '#E86A92', falda: '#4A4E78', gafas: true }, abuela: { piel: '#F3C8A2', pelo: ['mono', '#E6E8F2'], ropa: '#8A5CF0', falda: '#4A4E78', gafas: true }, abuelo: { piel: '#E3AE84', pelo: ['calvo', '#E6E8F2'], ropa: '#7FA65A', falda: '#6B5340', gafas: true, bigote: true },
};
const OJOS = {
  abiertos: (m = 0) => [-15, 15].map((x) => circ(x + m, -1, 5, { fill: C.tinta })), cerrados: () => L('M-22-1q7 7 14 0M8-1q7 7 14 0', C.tinta, 4.5), contentos: () => L('M-22 1q7-9 14 0M8 1q7-9 14 0', C.tinta, 4.5),
  corazones: () => [-17, 17].map((x) => P(`M${x} 12C${x - 26}-6 ${x - 12}-22 ${x}-9C${x + 12}-22 ${x + 26}-6 ${x} 12Z`, p('#E3145B', 3))), susto: () => [-15, 15].map((x) => [circ(x, -2, 9, p('#fff', 3)), circ(x, -1, 3.6, { fill: C.tinta })]),
};
const BOCAS = {
  sonrisa: () => L('M-12 16q12 11 24 0', C.tinta, 4.5), abierta: () => P('M-13 13Q0 16 13 13Q12 31 0 31T-13 13Z', p('#C2404A', 4)), recta: () => L('M-9 20H9', C.tinta, 4.5), triste: () => L('M-11 23q11-10 22 0', C.tinta, 4.5), o: () => elip(0, 21, 6.5, 8.5, p('#8E2F45', 4)), canta: () => elip(0, 21, 10, 11, p('#8E2F45', 4)), nerviosa: () => L('M-13 20l6-5l6 6l6-6l6 6', C.tinta, 4), baba: () => [P('M-13 13Q0 16 13 13Q12 31 0 31T-13 13Z', p('#C2404A', 4)), P('M12 25q8 10 1 15q-8-4-1-15Z', p('#BDE6FB', 3))],
};
/** Cabeza centrada en (0, 0), de unos 84 de ancho. `mira`: desplaza los ojos. */
export function cabeza(quien, { ojos = 'abiertos', boca = 'sonrisa', mira = 0, extra = '' } = {}) {
  const q = GENTE[quien], [detras, delante] = PELOS[q.pelo[0]](q.pelo[1]);
  return [detras, [-1, 1].map((s) => circ(s * 39, 4, 8, p(q.piel, 4))), elip(0, 0, 39, 39, p(q.piel)), [-1, 1].map((s) => elip(s * 25, 12, 7, 4.5, { fill: '#F0705A', fillOpacity: 0.45 })), OJOS[ojos](mira), BOCAS[boca](), delante,
    q.gafas ? L('M-27-1a11 11 0 1 0 22 0a11 11 0 1 0-22 0M5-1a11 11 0 1 0 22 0a11 11 0 1 0-22 0M-5-2H5', C.tinta, 3.5) : '', q.bigote ? P('M0 9Q-22 8-22 18Q-8 22 0 14Q8 22 22 18Q22 8 0 9Z', p('#fff', 3)) : '', extra];
}
/** Cuerpo entero, de pie en (0, 0): la cabeza queda en (0, -130). `brazos`: [mano izquierda, mano derecha] en coordenadas del dibujo. `piernas`: los dos pies. */
export function persona(quien, { brazos = [[-40, -46], [40, -46]], piernas = [[-13, 0], [13, 0]], cara = {}, espalda: detras = '', delante = '' } = {}) {
  const q = GENTE[quien];
  return [detras, piernas.map(([x, y], i) => [tubo(`M${i ? 11 : -11}-44L${n(x)} ${n(y - 10)}`, q.falda, 13), P(`M${n(x - 11)} ${n(y - 13)}H${n(x + 9)}Q${n(x + 18)} ${n(y - 10)} ${n(x + 17)} ${n(y)}H${n(x - 11)}Z`, p('#fff', 4))]),
    brazos.map(([x, y], i) => [tubo(`M${i ? 20 : -20}-82L${n(x)} ${n(y)}`, q.ropa, 11), circ(x, y, 8.5, p(q.piel, 4))]),
    P('M-25-84Q-22-94 0-94T25-84L30-36Q0-30-30-36Z', p(q.ropa)), P('M-30-44H30L32-26H-32Z', p(q.falda, 4)), mover(cabeza(quien, cara), 0, -130), delante];
}
/** De cintura para arriba, con la cabeza en (0, 0): para viñetas de cerca. */
export const busto = (quien, cara) => [P('M-58 110Q-60 52-20 46H20Q60 52 58 110Z', p(GENTE[quien].ropa)), rect(-12, 32, 24, 20, p(GENTE[quien].piel, 4), 5), cabeza(quien, cara)];

// ---------- Animales de las historietas ----------
export const gato = ({ color = C.naranja, ojos = 'abiertos', boca = true, cola = 'M26-8Q58-10 50-50' } = {}) => [tubo(cola, color, 9, 4), P('M-28 0Q-34-46-12-54H12Q34-46 28 0Z', p(color)), L('M-10 0V-16M10 0V-16', C.tinta, 4), P('M-30-98L-14-86H14L30-98L32-66Q30-42 0-42T-32-66Z', p(color)), ojos === 'cerrados' ? L('M-19-66q6 6 12 0M7-66q6 6 12 0', C.tinta, 4) : [-13, 13].map((x) => circ(x, -66, 4.6, { fill: C.tinta })), P('M-4-59H4L0-54Z', { fill: C.tinta }), boca ? L('M0-54q-5 7-10 2M0-54q5 7 10 2', C.tinta, 3) : '', L('M-24-58L-42-62M-24-53L-42-50M24-58L42-62M24-53L42-50', C.tinta, 3), L('M-6-86V-78M6-86V-78', '#B5562A', 4)];
export const perro = ({ color = '#D9A066', boca = 'cerrada', chaleco } = {}) => [tubo('M30-14Q52-20 50-42', color, 9, 4), P('M-28 0Q-34-48-12-56H12Q34-48 28 0Z', p(color)), chaleco ? P('M-29-14Q-30-44-14-52H14Q30-44 29-14Z', p(chaleco)) : '', L('M-10 0V-14M10 0V-14', C.tinta, 4), elip(0, -74, 30, 28, p(color)), P('M-24-94Q-46-92-44-66Q-42-48-30-52Q-22-66-24-94ZM24-94Q46-92 44-66Q42-48 30-52Q22-66 24-94Z', p('#8A5A33')), elip(0, -60, 15, 11, p('#FFF1DC', 4)), [-12, 12].map((x) => circ(x, -80, 4.6, { fill: C.tinta })), elip(0, -65, 6.5, 4.6, { fill: C.tinta }), boca === 'abierta' ? P('M-8-56H8Q6-40 0-40T-8-56Z', p('#E8574F', 3)) : L('M0-61v5M0-56q-5 5-9 1M0-56q5 5 9 1', C.tinta, 3)];
export const nota = (x, y, k = 1) => mover([L('M-8 10V-20L14-26V4', C.tinta, 6), elip(-14, 11, 8, 6, { fill: C.tinta }), elip(8, 5, 8, 6, { fill: C.tinta })], x, y, k);
export const tarta = (x, y, k = 1, velas = true) => mover([velas ? [-18, 0, 18].map((h) => [rect(h - 4, -58, 8, 24, p(C.celeste, 3)), P(`M${h}-76Q${h + 9}-64 ${h}-60Q${h - 9}-64 ${h}-76Z`, p(C.amarillo, 3))]) : '', rect(-42, -34, 84, 38, p('#F2B8C9'), 6), P('M-42-34H42V-20Q36-8 28-18Q20-6 10-18Q0-4-10-18Q-20-6-28-18Q-36-8-42-20Z', p('#fff', 4)), elip(0, 6, 56, 8, p('#DDE1F2', 4))], x, y, k);
/** Hueco con interrogación, en vez de una viñeta o de un disfraz. */
export const vacio = (x, y, w, h, cuerpo = Math.min(w, h) * 0.6) => [rect(x, y, w, h, { ...p('#FFE4EE', 5, C.senal), strokeDasharray: '12 12' }, 10), letra('?', x + w / 2, y + h / 2, cuerpo, { color: C.senal, peso: 15 })];
export { C, L, P, chapa, circ, elip, fallo, g, letra, linea, lista, mover, n, p, poli, rect };
