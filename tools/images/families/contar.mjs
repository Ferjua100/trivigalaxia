// Dibujos repetidos para contar, comparar, sumar, restar, multiplicar y repartir.
import { C, el, entero, grupo, incrustar, lienzo, n, rect, trazo } from './_comun.mjs';
import * as dibujo from './dibujo.mjs';

export const id = 'contar';
export const help = [
  'El dibujo es cualquiera de `dibujo:`. Formas:',
  '- `contar:7:manzana-roja` — 7 manzanas en filas (1-40). Con `:revuelto` al final, desordenadas (1-20).',
  '- `contar:3x4:estrella` — 3 filas de 4 (hasta 10x10).',
  '- `contar:8-3:globo` — 8 globos, 3 de ellos tachados (hasta 20).',
  '- `contar:3:pera+4:platano` — dos o tres grupos, cada uno en su recuadro (hasta 12 por grupo).',
  '- `contar:3de4:galleta` — 3 cajas con 4 galletas en cada una (hasta 6 cajas y 9 por caja).',
].join('\n');
const LISTA = ['5:manzana-roja', '8:estrella', '12:pez', '20:globo', '9:mariposa:revuelto', '13:caramelo:revuelto', '3x4:estrella', '5x6:galleta', '8-3:globo', '3:pera+4:platano', '6:gato+4:perro', '2:cerezas+5:fresa+3:limon', '3de4:galleta', '4de2:calcetines'];
export const list = () => LISTA;

const L = 100;            // lado de cada dibujo en el lienzo
/** Reparto en filas parecidas: 7 → [4, 3]. */
function filas(cuantos, maxPorFila) {
  const f = Math.ceil(cuantos / maxPorFila), base = Math.floor(cuantos / f), sobran = cuantos % f;
  return Array.from({ length: f }, (_, i) => base + (i < sobran ? 1 : 0));
}
/** Filas centradas de casillas de lado L: { w, h, sitios: [[x, y]…] } */
function enFilas(reparto) {
  const w = Math.max(...reparto) * L;
  return { w, h: reparto.length * L, sitios: reparto.flatMap((k, f) => Array.from({ length: k }, (_, c) => [(w - k * L) / 2 + c * L, f * L])) };
}
/** Desorden repetible: casillas salteadas de una cuadrícula holgada, con un pequeño empujón. */
function revueltos(cuantos) {
  let s = cuantos * 7919 + 13;
  const azar = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const cols = Math.ceil(Math.sqrt(cuantos * 1.9)) + 1, fils = Math.ceil(cuantos / cols) + 1, paso = L * 1.12;
  const casillas = Array.from({ length: cols * fils }, (_, i) => [i % cols, Math.floor(i / cols)]);
  for (let i = casillas.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [casillas[i], casillas[j]] = [casillas[j], casillas[i]]; }
  const sitios = casillas.slice(0, cuantos).map(([c, f]) => [c * paso + azar() * 12, f * paso + azar() * 12]);
  const [x0, y0] = [0, 1].map((i) => Math.min(...sitios.map((s2) => s2[i])));
  return { w: Math.max(...sitios.map(([x]) => x)) - x0 + L, h: Math.max(...sitios.map(([, y]) => y)) - y0 + L, sitios: sitios.map(([x, y]) => [x - x0, y - y0]) };
}

export function render(p) {
  const defs = [], usados = new Map();
  /** Coloca un dibujo en (x, y) con lado `lado`; el dibujo se define una sola vez. */
  const poner = (nombre, x, y, lado = L) => {
    if (!usados.has(nombre)) {
      const k = usados.size, { dentro, caja } = incrustar(dibujo.render(nombre).svg, `d${k}`);
      defs.push(el('g', { id: `g${k}` }, dentro));
      usados.set(nombre, { k, caja });
    }
    const { k, caja: [cx, cy, cw, ch] } = usados.get(nombre), m = lado * 0.06, e = (lado - 2 * m) / Math.max(cw, ch);
    return el('use', { href: `#g${k}`, transform: `translate(${n(x + m - cx * e)} ${n(y + m - cy * e)}) scale(${Math.round(e * 1000) / 1000})` });
  };
  const pintar = ({ w, h, sitios }, nombre, M = 10) => acabar(w + 2 * M, h + 2 * M, sitios.map(([x, y]) => poner(nombre, x + M, y + M)));
  const acabar = (w, h, cuerpo) => lienzo(w, h, [el('defs', {}, defs), cuerpo]);

  // Grupos: 3:pera+4:platano
  if (p.includes('+')) {
    const grupos = p.split('+').map((g) => { const [k, d] = g.split(':'); return { k: entero(k, 1, 12, 'cada grupo'), d }; });
    if (grupos.length > 3 || grupos.some((g) => !g.d)) throw new Error('escribe dos o tres grupos: 3:pera+4:platano');
    const porFila = Math.max(...grupos.map((g) => g.k)) > 6 ? 4 : 3, M = 22, hueco = 34;
    const partes = grupos.map((g) => enFilas(filas(g.k, porFila)));
    // recuadros iguales, salvo con uno o dos dibujos por grupo: ahí cada uno se ajusta al suyo para que se vean grandes
    const pocos = grupos.every((g) => g.k <= 2), ancho = Math.max(...partes.map((x) => x.w)), h = Math.max(...partes.map((x) => x.h));
    let x0 = -hueco, w = 0;
    return acabar(partes.reduce((suma, x) => suma + (pocos ? x.w : ancho) + 2 * M + hueco, -hueco), h + 2 * M, partes.flatMap((x, i) => {
      x0 += (i ? w + 2 * M : 0) + hueco; w = pocos ? x.w : ancho;
      return [rect(x0 + 2, 2, w + 2 * M - 4, h + 2 * M - 4, { rx: 26, fill: C.papel2, stroke: C.tinta, 'stroke-opacity': 0.35, 'stroke-width': 4 }),
        ...x.sitios.map(([a, b]) => poner(grupos[i].d, x0 + M + (w - x.w) / 2 + a, M + (h - x.h) / 2 + b))];
    }));
  }
  const [cuanto = '', nombre = '', modo] = p.split(':');
  if (!nombre) throw new Error('falta el dibujo: contar:7:manzana-roja');
  let m;
  if (modo !== undefined && (modo !== 'revuelto' || !/^\d+$/.test(cuanto))) throw new Error('lo único que puede ir al final es «revuelto», y solo con un número suelto');
  if ((m = /^(\d+)x(\d+)$/.exec(cuanto))) return pintar(enFilas(Array(entero(m[1], 1, 10, 'las filas')).fill(entero(m[2], 1, 10, 'las columnas'))), nombre);
  if ((m = /^(\d+)-(\d+)$/.exec(cuanto))) {
    const total = entero(m[1], 1, 20, 'el total'), fuera = entero(m[2], 1, total, 'los tachados'), M = 10;
    const { w, h, sitios } = enFilas(filas(total, 5));
    return acabar(w + 2 * M, h + 2 * M, sitios.map(([x, y], i) => [i >= total - fuera ? grupo(poner(nombre, x + M, y + M), { opacity: 0.55 }) : poner(nombre, x + M, y + M),
      i >= total - fuera && trazo(`M${n(x + M + 14)} ${n(y + M + 14)}l72 72m0-72l-72 72`, { stroke: C.rojo, 'stroke-width': 11, 'stroke-linecap': 'round', fill: 'none' })].filter(Boolean)));
  }
  if ((m = /^(\d+)de(\d+)$/.exec(cuanto))) {
    const cajas = entero(m[1], 1, 6, 'las cajas'), dentro = entero(m[2], 1, 9, 'lo que hay en cada caja');
    const x = enFilas(filas(dentro, dentro <= 4 ? 2 : 3)), M = 20, hueco = 26, cols = cajas <= 3 ? cajas : Math.ceil(cajas / 2), W = x.w + 2 * M, H = x.h + 2 * M;
    return acabar(cols * W + (cols - 1) * hueco, Math.ceil(cajas / cols) * (H + hueco) - hueco, Array.from({ length: cajas }, (_, i) => {
      const x0 = (i % cols) * (W + hueco) + (i >= cols ? (cols * Math.ceil(cajas / cols) - cajas) * (W + hueco) / 2 : 0), y0 = Math.floor(i / cols) * (H + hueco);
      return [rect(x0 + 2, y0 + 2, W - 4, H - 4, { rx: 24, fill: C.papel2, stroke: C.tinta, 'stroke-opacity': 0.35, 'stroke-width': 4 }), ...x.sitios.map(([a, b]) => poner(nombre, x0 + M + a, y0 + M + b))];
    }));
  }
  if (modo) return pintar(revueltos(entero(cuanto, 1, 20, 'la cantidad revuelta')), nombre);
  const k = entero(cuanto, 1, 40, 'la cantidad');
  return pintar(enFilas(filas(k, k <= 4 ? 4 : k <= 6 ? 3 : k <= 8 ? 4 : k <= 20 ? 5 : k <= 32 ? 8 : 10)), nombre);
}
