// Planeta Hechizo: lo que miden las ilusiones y lo que pasa en los trucos, sin dibujar nada. De aquí salen el dibujo, la respuesta y la prueba.
import { fallo } from './_trazo.mjs';

export const ABC = ['A', 'B', 'C', 'D'];
/** Quién gana al medir: «A», «B» o «igual» (con tres, los que empatan: «A=C»). */
export const mayor = (ms) => { const m = Math.max(...ms), q = ms.flatMap((v, i) => (v === m ? [ABC[i]] : [])); return q.length === ms.length ? 'igual' : q.join('='); };

/** Las ilusiones de comparar: `mide` = lo que mide cada cosa en el dibujo (largos o radios), en el orden de las letras. */
export const COMPARAR = {
  'muller-lyer:igual': [220, 220], 'muller-lyer:b': [212, 264], 'muller-lyer:tres:a=c': [270, 216, 270],
  'muller-lyer:par-1': [120, 120], 'muller-lyer:par-2': [120, 120], 'muller-lyer:par-3': [120, 120], 'muller-lyer:par-distinto': [104, 156],
  'ebbinghaus:igual': [36, 36], 'ebbinghaus:a': [42, 34], 'ebbinghaus:cuadricula:a': [50, 40],
  'ebbinghaus:par-1': [27, 27], 'ebbinghaus:par-2': [27, 27], 'ebbinghaus:par-3': [27, 27], 'ebbinghaus:par-distinto': [32, 21],
  'delboeuf:igual': [44, 44], 'ponzo:igual': [128, 128], 'ponzo:b': [116, 146],
  'jastrow:igual': [58, 58], 'jastrow:a': [64, 52], 'sander:igual': [1, 1], 'sombrero:igual': [250, 250],
};

/** Los vasos: dónde acaba la bola que sale de `desde` después de cada cambio. Con `fin`, se va hacia atrás. */
export function vasos(q) {
  const [k, ini, cs, final] = String(q).split(':'), N = Number(k), no = (m) => fallo('cubiletes', q, m);
  if (!(N >= 3 && N <= 4)) no('3 o 4 vasos');
  const cambios = (cs ?? '').split(',').map((c) => { const m = /^([1-4])-([1-4])$/.exec(c); if (!m || m[1] === m[2] || m[1] > N || m[2] > N) no('cada cambio son dos sitios distintos, como «1-3»'); return [Number(m[1]), Number(m[2])]; });
  if (cambios.length > 4) no('cuatro cambios como mucho');
  const pasa = (s, [a, b]) => (s === a ? b : s === b ? a : s), fin = final && Number(/^fin=([1-4])$/.exec(final)?.[1]);
  if (ini === 'x' ? !(fin >= 1 && fin <= N) : !(ini >= 1 && ini <= N) || final) no('se dice dónde empieza la bola (`3:1:…`) o, con una «x», dónde acaba (`3:x:…:fin=2`)');
  const sale = fin ? cambios.reduceRight(pasa, fin) : Number(ini);
  return { N, cambios, tapado: Boolean(fin), sale, acaba: cambios.reduce(pasa, sale) };
}

export const PALOS = { corazon: 'corazones', rombo: 'rombos', trebol: 'tréboles', pica: 'picas' };
const DORSO = /^reverso(?:-([a-d]))?$/;
/** Una fila de naipes, o dos montones separados por «/». */
export function naipes(q) {
  const montones = String(q).split('/').map((m) => m.split(',').map((c) => {
    const d = DORSO.exec(c); if (d) return { dorso: true, letra: d[1]?.toUpperCase() };
    const m2 = /^([a-z]+)-(\d)$/.exec(c); if (!m2 || !PALOS[m2[1]] || m2[2] === '0') fallo('naipes', q, `«${c}» no es una carta: palo (${Object.keys(PALOS).join(', ')}) y número del 1 al 9, como «trebol-7», o «reverso»`);
    return { palo: m2[1], n: Number(m2[2]) };
  }));
  if (montones.length > 2 || montones.flat().length > 5) fallo('naipes', q, 'cinco cartas y dos montones como mucho');
  return montones;
}

/** ABRACADABRA quitando una letra cada vez. */
export function abracadabra(q) {
  const [n, h] = String(q).split(':'), filas = Number(n), hueco = h ? Number(/^hueco=(\d+)$/.exec(h)?.[1]) : 0;
  if (!(filas >= 3 && filas <= 11) || (h && !(hueco >= 1 && hueco <= filas))) fallo('abracadabra', q, 'de 3 a 11 líneas y, si se quiere, la que está vacía: `7:hueco=5`');
  return Array.from({ length: filas }, (_, i) => ({ t: 'ABRACADABRA'.slice(0, 11 - i), hueco: i + 1 === hueco }));
}

/** Los cuatro cordones: puntos de la curva abierta. Al cruzarse van alternando por encima y por debajo, así que con tres cruces o más el nudo es de verdad; con uno solo, se deshace al tirar. */
const TAU = Math.PI * 2;
const curva = (f, corte, N = 260) => Array.from({ length: N + 1 }, (_, i) => f(corte + (i / N) * (TAU - corte * 2)));
export const CUERDAS = {
  'lazada-falsa': { cruces: 1, nombre: 'Cuerda con un solo cruce' },
  'nudo-simple': { cruces: 3, nombre: 'Cuerda con tres cruces' },
  'nudo-ocho': { cruces: 4, nombre: 'Cuerda con cuatro cruces' },
  'nudo-doble': { cruces: 5, nombre: 'Cuerda con cinco cruces' },
};
const spline = (pts, k = 14) => { // Catmull-Rom por todos los puntos
  const q = [pts[0], ...pts, pts.at(-1)], out = [];
  for (let i = 1; i < q.length - 2; i++) for (let j = 0; j < k; j++) {
    const t = j / k, [a, b, c, d] = [q[i - 1], q[i], q[i + 1], q[i + 2]];
    out.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)));
  }
  return [...out, pts.at(-1)];
};
/** El camino del cordón, de cabo a cabo, en un cuadro de 240. */
export function cordon(k) {
  if (k === 'lazada-falsa') return spline([[8, 206], [54, 194], [108, 162], [156, 116], [166, 66], [120, 34], [74, 66], [84, 116], [132, 162], [186, 194], [232, 206]]);
  if (k === 'nudo-ocho') return spline([[8, 126], [40, 126], [84, 116], [126, 88], [166, 62], [201, 84], [200, 140], [168, 174], [136, 148], [104, 106], [74, 62], [40, 84], [39, 144], [70, 176], [112, 160], [152, 132], [196, 122], [232, 122]]);
  const [f, corte, e] = k === 'nudo-simple' ? [(t) => [Math.sin(t) - 2 * Math.sin(2 * t), Math.cos(t) + 2 * Math.cos(2 * t)], 0.56, 34] : [(t) => { const r = 2.55 + 0.85 * Math.cos(5 * t); return [r * Math.sin(2 * t), r * Math.cos(2 * t)]; }, 0.3, 30];
  const c = curva(f, corte).map(([x, y]) => [120 + x * e, (k === 'nudo-simple' ? 104 : 106) + y * e]).filter((_, i) => i % 10 === 0), s = c[0][0] < 120 ? -1 : 1;
  return spline([[120 + s * 112, 218], [120 + s * 82, 205], ...c, [120 - s * 82, 205], [120 - s * 112, 218]]);
}
/** Dónde se cruza una línea consigo misma: [índice de un paso, índice del otro, punto]. */
export function cruces(pts) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) for (let j = i + 3; j < pts.length - 1; j++) {
    const [a, b, c, d] = [pts[i], pts[i + 1], pts[j], pts[j + 1]], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
    if (Math.abs(den) < 1e-9) continue;
    const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
    if (t >= 0 && t < 1 && u >= 0 && u < 1) out.push([i + t, j + u, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]]);
  }
  return out;
}
/** El determinante del nudo que queda al juntar los cabos por fuera: 1 si no hay nudo; 3, 5… si lo hay de verdad (los cruces, alternos). */
export function determinante(k) {
  const xs = cruces(cordon(k)), pasos = xs.flatMap(([i, j], c) => [{ i, c }, { i: j, c }]).sort((a, b) => a.i - b.i), m = xs.length; let arco = 0;
  const fila = xs.map(() => Array(m).fill(0)); // cada cruce: 2 × el arco que pasa por encima − los dos que llegan por debajo
  pasos.forEach((p, q) => { if (q % 2 === 0) fila[p.c][arco % m] += 2; else { fila[p.c][arco % m] -= 1; arco++; fila[p.c][arco % m] -= 1; } });
  const det = (a) => (a.length ? a[0].reduce((t, v, j) => t + (v ? (j % 2 ? -1 : 1) * v * det(a.slice(1).map((r) => r.filter((_, x) => x !== j))) : 0), 0) : 1);
  return Math.abs(det(fila.slice(1).map((r) => r.slice(1))));
}
