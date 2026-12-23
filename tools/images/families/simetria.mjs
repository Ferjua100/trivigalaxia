// Ejes de simetría, y dibujos de cuadrícula para completar la otra mitad.
import { C, P, azar, circ, elip, entero, fallo, linea, lista, mover, pinta, poli, rect, svg } from './_trazo.mjs';
import { FORMAS as FIGURAS, forma } from './figura.mjs';

const o = pinta;
// Dibujos propios centrados en (0,0), en un cuadrado de unos 260 de lado. El segundo dato son sus ejes verdaderos.
const mariposa = () => [[1, -1].map((s) => mover([P(`M${s * 8} -20C${s * 40}-120 ${s * 150}-130 ${s * 140}-50C${s * 135} 0 ${s * 60} 20 ${s * 8} 5Z`, o(C.morado, 7)), P(`M${s * 8} 5C${s * 70} 10 ${s * 120} 40 ${s * 100} 95C${s * 80} 130 ${s * 25} 90 ${s * 8} 35Z`, o(C.rosa, 7)), circ(s * 88, -62, 22, { fill: C.amarillo }), circ(s * 66, 66, 14, { fill: C.amarillo })], 0, 0)),
  P('M-3-55Q-10-100-40-118M3-55Q10-100 40-118', o('none', 6)), elip(0, 0, 13, 62, o(C.tinta, 4))];
const arbol = () => [rect(-20, 60, 40, 75, o(C.marron, 7)), poli([[0, -135], [55, -60], [30, -60], [80, 5], [48, 5], [105, 80], [-105, 80], [-48, 5], [-80, 5], [-30, -60], [-55, -60]], o(C.verde, 7))];
const pez = () => [P('M60 0L130-65V65Z', o(C.naranja, 7)), elip(-20, 0, 100, 68, o(C.naranja, 7)), P('M-62-52Q-40 0-62 52M-10-40V40M25-32V32', o('none', 6, '#fff'))];
const hoja = () => [P('M0 135V95', o('none', 12, C.verdeOsc)), P('M0-135C95-70 95 45 0 100C-95 45-95-70 0-135Z', o(C.lima, 7)), P('M0-100V95M0-40L38-65M0-40L-38-65M0 10L50-20M0 10L-50-20M0 55L40 28M0 55L-40 28', o('none', 6, C.verdeOsc))];
const cohete = () => [P('M-38 60L-85 120V40L-40-10ZM38 60L85 120V40L40-10Z', o(C.rojo, 7)), P('M-22 95L0 145L22 95Z', o(C.amarillo, 6)), P('M0-140C62-85 58 20 38 95H-38C-58 20-62-85 0-140Z', o('#EEF1FF', 7)), circ(0, -35, 24, o(C.agua, 7))];
const taza = () => [P('M70-40C130-50 130 60 60 50', o('none', 18)), P('M70-40C130-50 130 60 60 50', o('none', 6, C.azul)), P('M-90-70H75V20C75 80 50 100 10 100H-25C-65 100-90 80-90 20Z', o(C.azul, 7))];
const V = 'vertical'; const H = 'horizontal'; const D = 'diagonal';
const PROPIOS = { mariposa: ['Mariposa', [V], mariposa], abeto: ['Abeto', [V], arbol], pez: ['Pez', [H], pez], hoja: ['Hoja', [V], hoja], cohete: ['Cohete', [V], cohete], taza: ['Taza', [], taza] };
const EJES_FIGURA = {
  cuadrado: [V, H, D], rectangulo: [V, H], rombo: [V, H], romboide: [], circulo: [V, H, D], ovalo: [V, H], semicirculo: [V], corazon: [V], estrella: [V], cruz: [V, H, D], flecha: [H],
  'triangulo-equilatero': [V], 'triangulo-isosceles': [V], 'triangulo-escaleno': [], 'trapecio-isosceles': [V], 'trapecio-rectangulo': [], pentagono: [V], hexagono: [V, H], octogono: [V, H, D], luna: [H],
};
// Letras: solo las que en este tipo de letra son simétricas de verdad (se dibujan con líneas propias).
const L = { a: ['M-75 120L0-120L75 120M-47 35H47', [V]], h: ['M-70-120V120M70-120V120M-70 0H70', [V, H]], t: ['M-80-120H80M0-120V120', [V]], e: ['M70-120H-60V120H70M-60 0H50', [H]], m: ['M-85 120V-120L0 20L85-120V120', [V]], x: ['M-75-120L75 120M75-120L-75 120', [V, H]], f: ['M70-120H-60V120M-60 0H45', []], n: ['M-70 120V-120L70 120V-120', []], d: ['M-65-120V120H0A120 120 0 0 0 0-120Z', [H]] };
const COSAS = { ...Object.fromEntries(Object.entries(PROPIOS).map(([k, v]) => [k, [v[0], v[1]]])), ...Object.fromEntries(Object.entries(EJES_FIGURA).map(([k, v]) => [k, [FIGURAS[k], v]])), ...Object.fromEntries(Object.entries(L).map(([k, v]) => [`letra-${k}`, [`Letra ${k.toUpperCase()}`, v[1]]])) };
/** ¿La línea dibujada es de verdad un eje de simetría de esa figura? */
export const esEje = (cosa, eje) => COSAS[cosa][1].includes(eje);

// Medios dibujos en 4 columnas × 6 filas (la columna 4 toca el eje).
export function mitad(k) {
  const r = azar(k * 7919 + 5); const filas = [];
  for (let intento = 0; intento < 200; intento++) {
    filas.length = 0; let x = 1 + Math.floor(r() * 3);
    for (let y = 0; y < 6; y++) { filas.push([0, 1, 2, 3].map((c) => (c >= 4 - x ? 1 + (y > 1 && y < 4 && c === 3 && x > 1 ? 1 : 0) : 0))); x = Math.max(1, Math.min(4, x + [-2, -1, 1, 2][Math.floor(r() * 4)])); }
    const anchos = filas.map((f) => f.filter(Boolean).length); // que tenga gracia y que copiar sin girar se note
    if (new Set(anchos).size >= 3 && anchos.join() !== [...anchos].reverse().join() && anchos[0] !== anchos[5]) break;
  }
  return filas;
}
/** La mitad derecha: la buena (0) o una equivocada (1 copiada sin girar, 2 del revés, 3 con un trozo cambiado). */
export function otraMitad(m, error = 0) {
  const bien = m.map((f) => [...f].reverse());
  if (error === 1) return m.map((f) => [...f]);
  if (error === 2) return [...bien].reverse();
  if (error === 3) { const y = bien.findIndex((f) => f[2] === 0); const z = y < 0 ? 0 : y; return bien.map((f, i) => (i === z ? (y < 0 ? [f[0], 0, 0, 0] : [f[0] || 1, 1, 1, f[3]]) : f)); }
  return bien;
}

export default {
  id: 'simetria',
  help: `\`simetria:<cosa>:<eje>\` dibuja una cosa con una línea de puntos encima; eje: vertical, horizontal, diagonal o ninguno (sin línea). OJO: la línea se dibuja aunque NO sea eje de simetría, para poder preguntarlo. Cosas y sus ejes verdaderos: ${Object.entries(COSAS).map(([k, v]) => `${k} (${v[1].join(', ') || 'ninguno'})`).join('; ')}. Cuadrículas: \`simetria:mitad-K\` (K de 1 a 20) es medio dibujo con su eje; \`simetria:otra-K\` es la otra mitad correcta y \`simetria:mal-K-1\`, \`-2\`, \`-3\` son tres equivocadas; \`simetria:entera-K\` es el dibujo completo.`,
  list: () => [...Object.entries(COSAS).map(([k, v]) => `${k}:${v[1][0] ?? 'vertical'}`), 'corazon:horizontal', 'mariposa:horizontal', 'rectangulo:diagonal', 'pez:vertical', 'cuadrado:diagonal', 'mariposa:ninguno',
    ...[1, 2, 3].flatMap((k) => [`mitad-${k}`, `otra-${k}`, `mal-${k}-1`, `mal-${k}-2`, `mal-${k}-3`, `entera-${k}`])],
  names: (p) => { const [c] = p.split(':'); return COSAS[c]?.[0] ?? (c.startsWith('entera') ? 'Dibujo simétrico' : 'Medio dibujo en cuadrícula'); },
  render(params) {
    const cuad = /^(mitad|otra|entera|mal)-(\d+)(?:-([123]))?$/.exec(params);
    if (cuad) {
      const [, que, kk, e] = cuad; const k = entero(kk);
      if (!(k >= 1 && k <= 20) || (que === 'mal') !== (e !== undefined)) fallo('simetria', params, 'K va de 1 a 20, y solo «mal» lleva un error detrás (1, 2 o 3)');
      const m = mitad(k); const T = 50; const s = []; const colores = [null, [C.azul, C.verde, C.naranja, C.morado][k % 4], C.amarillo];
      const x0 = que === 'otra' || que === 'mal' ? 4 : 0; const cols = que === 'mitad' || que === 'entera' ? 8 : 4;
      const celda = (v, x, y) => s.push(rect(8 + (x - x0) * T, 8 + y * T, T, T, v ? pinta(colores[v], 5) : { fill: '#fff', stroke: C.gris, strokeWidth: 3 }));
      const der = otraMitad(m, e ? Number(e) : 0);
      for (const lleno of [false, true]) for (let y = 0; y < 6; y++) for (let x = x0; x < x0 + cols; x++) { const v = x < 4 ? m[y][x] : que === 'mitad' ? 0 : der[y][x - 4]; if (Boolean(v) === lleno) celda(v, x, y); }
      s.push(linea(8 + (4 - x0) * T, 6, 8 + (4 - x0) * T, 310, 8, C.senal, { strokeDasharray: '14 14' }));
      return svg(cols * T + 16, 316, s);
    }
    const [cosa, eje, sobra] = String(params).split(':');
    if (!Object.hasOwn(COSAS, cosa)) fallo('simetria', params, `cosas: ${lista(COSAS)}; o mitad-K, otra-K, mal-K-E, entera-K`);
    if (sobra !== undefined || ![V, H, D, 'ninguno'].includes(eje)) fallo('simetria', params, 'el eje es vertical, horizontal, diagonal o ninguno');
    const letra = cosa.startsWith('letra-') && L[cosa.slice(6)]; const dibujo = PROPIOS[cosa] ? PROPIOS[cosa][2]() : letra ? P(letra[0], pinta('none', 34, C.azul)) : forma(cosa, 270, pinta(C.agua, 8));
    const lin = { vertical: [200, 12, 200, 388], horizontal: [12, 200, 388, 200], diagonal: [40, 40, 360, 360] }[eje];
    return svg(400, 400, [mover(dibujo, 200, 200), lin ? [linea(...lin, 17, '#fff', { strokeDasharray: '20 20' }), linea(...lin, 9, C.senal, { strokeDasharray: '20 20' })] : '']);
  },
};
