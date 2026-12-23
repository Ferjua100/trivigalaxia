// Piezas comunes de los mapas: colores, geometrías (world-atlas y es-atlas) y la forma de resaltar.
import { createRequire } from 'node:module';
import { geoArea, geoBounds, geoCentroid, geoContains, geoPath } from 'd3-geo';
import { feature, merge, mesh } from 'topojson-client';
import { C, circulo, n, trazo } from './_comun.mjs';

const require = createRequire(import.meta.url);

/** Mar, tierra neutra, tierra de fuera del tema, fronteras y lo resaltado. */
export const M = { mar: '#D3ECFA', tierra: '#FFF8E6', fuera: '#E4E6EE', frontera: '#B9A878', costa: '#8FA9BD', si: C.rosa, siBorde: '#8E1247', marSi: '#2F7DE1' };

/** Países de world-atlas ya arreglados: { topo, geoms, de(num) → geometría GeoJSON }. */
export function mundo(escala) {
  const topo = require(`world-atlas/countries-${escala}.json`);
  const geoms = topo.objects.countries.geometries;
  const porNombre = (x) => geoms.find((g) => g.properties.name === x);
  // Trozos que el mapa trae sueltos y aquí van con su país reconocido.
  const juntar = (nombre, parteDe) => {
    const a = porNombre(parteDe), b = porNombre(nombre);
    if (!a || !b) return;
    const arcos = merge2(a, b);
    a.type = 'MultiPolygon'; a.arcs = arcos;
    geoms.splice(geoms.indexOf(b), 1);
  };
  const merge2 = (a, b) => [a, b].flatMap((g) => (g.type === 'Polygon' ? [g.arcs] : g.arcs));
  juntar('Somaliland', 'Somalia'); juntar('N. Cyprus', 'Cyprus');
  // Crimea, a Ucrania (el atlas la pinta como parte de Rusia).
  const ru = porNombre('Russia'), ua = porNombre('Ukraine');
  if (ru && ua && !topo.crimea) {
    const i = ru.arcs.findIndex((arcs) => { const f = feature(topo, { type: 'Polygon', arcs }); return geoArea(f) < 1e-3 && geoContains(f, [34.2, 45.3]); });
    if (i >= 0) { const [trozo] = ru.arcs.splice(i, 1); ua.arcs = [...merge2(ua, { type: 'Polygon', arcs: trozo })]; ua.type = 'MultiPolygon'; }
    topo.crimea = true;
  }
  // Los territorios franceses de ultramar, aparte: no están en Europa.
  const fr = porNombre('France');
  if (fr && !topo.ultramar) {
    const lejos = fr.arcs.filter((arcs) => { const [x, y] = geoCentroid(feature(topo, { type: 'Polygon', arcs })); return x < -10 || y < 35; });
    if (lejos.length) { fr.arcs = fr.arcs.filter((a) => !lejos.includes(a)); geoms.push({ type: 'MultiPolygon', arcs: lejos, id: '254', properties: { name: 'Fr. Guiana' } }); }
    topo.ultramar = true;
  }
  // Un número puede repetirse (Australia y unos islotes suyos): vale el que tiene más costa.
  const porNum = new Map(), puntos = (g) => g.arcs.flat(3).reduce((t, a) => t + topo.arcs[a < 0 ? ~a : a].length, 0);
  for (const g of geoms) if (g.id && !(porNum.has(g.id) && puntos(porNum.get(g.id)) > puntos(g))) porNum.set(g.id, g);
  return { topo, geoms, de: (num) => porNum.get(num) && merge(topo, [porNum.get(num)]) };
}
export const unir = (topo, geoms) => merge(topo, geoms);
/** Fronteras interiores (las que comparten dos) de las geometrías que pasen el filtro. */
export const fronteras = (topo, geoms, filtro = () => true) => mesh(topo, { type: 'GeometryCollection', geometries: geoms }, (a, b) => a !== b && filtro(a, b));

/** Quita los puntos que se apartan menos de `tol` px de la línea (Douglas-Peucker). */
function simplificar(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], largo = Math.hypot(dx, dy);
  let lejos = 0, donde = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], d = largo ? Math.abs(dy * (x - a[0]) - dx * (y - a[1])) / largo : Math.hypot(x - a[0], y - a[1]);
    if (d > lejos) { lejos = d; donde = i; }
  }
  return lejos <= tol ? [a, b] : [...simplificar(pts.slice(0, donde + 1), tol).slice(0, -1), ...simplificar(pts.slice(donde), tol)];
}
/** Aligera un trazado de geoPath: menos puntos y, con `motas`, sin los islotes que no llegan a esos px. */
export const aligerar = (d, { motas = 0, tol = 0.6 } = {}) => (d ?? '').split(/(?=M)/).filter(Boolean).map((aro) => {
  const cerrado = aro.endsWith('Z'), pts = aro.replace(/[MZ]/g, '').split('L').map((q) => q.split(',').map(Number));
  const lado = (i) => { const v = pts.map((q) => q[i]); return Math.max(...v) - Math.min(...v); };
  if (motas && lado(0) < motas && lado(1) < motas) return '';
  if (cerrado) pts.push(pts[0]);
  const menos = simplificar(pts, tol);
  if (cerrado && menos.length < 4) return aro;
  return `M${(cerrado ? menos.slice(0, -1) : menos).map((q) => q.map((x) => x.toFixed(1)).join(',')).join('L')}${cerrado ? 'Z' : ''}`;
}).join('');

/** Los polígonos de una geometría, de mayor a menor. */
export const poligonos = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((coordinates) => ({ type: 'Polygon', coordinates })).sort((a, b) => geoArea(b) - geoArea(a));

/**
 * Lo resaltado: relleno fuerte con borde blanco y oscuro. Si es tan pequeño que no se vería, un aro alrededor
 * (y un punto dentro si casi ni se dibuja). `minimo` es el lado, en px del mapa, por debajo del cual lleva aro.
 */
export function resaltar(proj, geo, { minimo = 30, aro = 30 } = {}) {
  const p = geoPath(proj).digits(2), d = aligerar(p(geo));
  const partes = [];
  if (d) partes.push(trazo(d, { fill: M.si, stroke: M.siBorde, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
  const grande = p.bounds(poligonos(geo)[0]), todo = p.bounds(geo);
  const lado = Math.max(grande[1][0] - grande[0][0], grande[1][1] - grande[0][1]);
  if (!(lado >= minimo)) {
    const ancho = Math.max(todo[1][0] - todo[0][0], todo[1][1] - todo[0][1]);
    const junto = ancho < 90;                       // archipiélago recogido: el aro lo abarca entero
    const [x, y] = junto ? [(todo[0][0] + todo[1][0]) / 2, (todo[0][1] + todo[1][1]) / 2] : proj(geoCentroid(poligonos(geo)[0]));
    const r = Math.max(aro, junto ? ancho / 2 + 10 : 0);
    if (!Number.isFinite(x)) throw new Error('queda fuera de este mapa');
    if (lado < 7 || !d) partes.push(circulo(x, y, 5, { fill: M.si, stroke: M.siBorde, 'stroke-width': 1.5 }));
    partes.push(circulo(x, y, r, { fill: 'none', stroke: '#fff', 'stroke-width': 11 }), circulo(x, y, r, { fill: 'none', stroke: M.si, 'stroke-width': 6 }));
  }
  return partes;
}
/** Marco con el mar y las esquinas redondas, y lo de dentro recortado a él. */
export const marco = (w, h, cuerpo) => [
  `<clipPath id="m"><rect width="${n(w)}" height="${n(h)}" rx="18"/></clipPath>`,
  `<g clip-path="url(#m)"><rect width="${n(w)}" height="${n(h)}" fill="${M.mar}"/>`, cuerpo, '</g>',
];
export { feature, geoBounds, geoCentroid, geoPath };
