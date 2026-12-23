// Mapa de España: comunidades, provincias, ciudades, ríos, cordilleras, mares e islas. Canarias, siempre en su recuadro.
// Límites de es-atlas (Instituto Geográfico Nacional, CC BY 4.0) y países vecinos de world-atlas.
import { createRequire } from 'node:module';
import { geoConicConformal, geoContains, geoMercator, geoPath } from 'd3-geo';
import { C, circulo, lienzo, n, slug, trazo, unoDe } from './_comun.mjs';
import { M, aligerar, feature, fronteras, marco, mundo, poligonos, resaltar, unir } from './_mapas.mjs';
import { CIUDADES, CORDILLERAS, ISLAS, MARES, RIOS } from '../datos/espana.mjs';

const topo = createRequire(import.meta.url)('es-atlas/es/provinces.json');
const COMUNIDADES = {
  '01': 'Andalucía', '02': 'Aragón', '03': 'Asturias', '04': 'Islas Baleares', '05': 'Canarias', '06': 'Cantabria', '07': 'Castilla y León', '08': 'Castilla-La Mancha', '09': 'Cataluña', 10: 'Comunidad Valenciana',
  11: 'Extremadura', 12: 'Galicia', 13: 'Madrid', 14: 'Murcia', 15: 'Navarra', 16: 'País Vasco', 17: 'La Rioja', 18: 'Ceuta', 19: 'Melilla',
};
const PROVINCIAS = {
  '01': 'Álava', '02': 'Albacete', '03': 'Alicante', '04': 'Almería', '05': 'Ávila', '06': 'Badajoz', '07': 'Islas Baleares', '08': 'Barcelona', '09': 'Burgos', 10: 'Cáceres', 11: 'Cádiz', 12: 'Castellón', 13: 'Ciudad Real',
  14: 'Córdoba', 15: 'A Coruña', 16: 'Cuenca', 17: 'Girona', 18: 'Granada', 19: 'Guadalajara', 20: 'Gipuzkoa', 21: 'Huelva', 22: 'Huesca', 23: 'Jaén', 24: 'León', 25: 'Lleida', 26: 'La Rioja', 27: 'Lugo', 28: 'Madrid', 29: 'Málaga',
  30: 'Murcia', 31: 'Navarra', 32: 'Ourense', 33: 'Asturias', 34: 'Palencia', 35: 'Las Palmas', 36: 'Pontevedra', 37: 'Salamanca', 38: 'Santa Cruz de Tenerife', 39: 'Cantabria', 40: 'Segovia', 41: 'Sevilla', 42: 'Soria', 43: 'Tarragona',
  44: 'Teruel', 45: 'Toledo', 46: 'Valencia', 47: 'Valladolid', 48: 'Bizkaia', 49: 'Zamora', 50: 'Zaragoza',
};
/** «comunidad/…» no se escribe: es lo que vale sin prefijo. slug → { nombre, valor } */
const tabla = (obj, porClave) => new Map(Object.entries(obj).map(([k, v]) => (porClave ? [slug(k), { nombre: k, valor: v }] : [slug(v), { nombre: v, valor: k }])));
const TIPOS = {
  comunidad: tabla(COMUNIDADES), provincia: tabla(PROVINCIAS), ciudad: tabla(CIUDADES, true), rio: tabla(RIOS, true),
  cordillera: tabla(CORDILLERAS, true), mar: tabla(MARES, true), isla: tabla(ISLAS, true),
};
const GRUPOS = { comunidad: 'Comunidades y ciudades autónomas', provincia: 'Provincias', ciudad: 'Ciudades', rio: 'Ríos', cordillera: 'Cordilleras', mar: 'Mares', isla: 'Islas' };
const partir = (p) => (p.includes('/') ? p.split('/') : ['comunidad', p]);

export const id = 'mapa-espana';
export const help = [
  'Mapa de España con lo que se pide en rosa y Canarias en su recuadro:',
  '- `mapa-espana:andalucia` — una comunidad (varias con `+`: `mapa-espana:galicia+asturias`).',
  '- `mapa-espana:provincia/sevilla`, `mapa-espana:ciudad/bilbao` (un punto), `mapa-espana:rio/ebro`, `mapa-espana:cordillera/pirineos`, `mapa-espana:mar/mar-cantabrico`.',
  '- `mapa-espana:isla/tenerife` — su archipiélago de cerca, con la isla en rosa.',
  '- Mudos: `mapa-espana:comunidades` y `mapa-espana:provincias`.',
].join('\n');
export const list = () => ['comunidades', 'provincias', ...Object.entries(TIPOS).flatMap(([t, m]) => [...m.keys()].sort().map((s) => (t === 'comunidad' ? s : `${t}/${s}`)))];
export const names = (p) => ({ comunidades: 'Mapa mudo de comunidades', provincias: 'Mapa mudo de provincias' }[p] ?? p.split('+').map((x) => { const [t, s] = partir(x); return TIPOS[t]?.get(s)?.nombre; }).join(' y '));
export const group = (p) => (['comunidades', 'provincias'].includes(p) ? 'Mudos' : GRUPOS[partir(p)[0]]);

// ---------- Proyecciones ----------
const W = 640, H = 520;
const peninsula = geoConicConformal().parallels([37, 43]).rotate([3, 0]).fitExtent([[12, 14], [W - 10, H - 12]], { type: 'MultiPoint', coordinates: [[-9.4, 43.8], [4.4, 40.1], [-9.6, 38.7], [3.35, 42.4], [-3, 35.15]] });
const CAJA = [408, 404, 220, 104];    // recuadro de Canarias: x, y, ancho, alto
const CANARIAS = { type: 'MultiPoint', coordinates: [[-18.2, 27.6], [-13.4, 29.3]] };
const canarias = geoConicConformal().parallels([27, 30]).rotate([16, 0]).fitExtent([[CAJA[0] + 8, CAJA[1] + 6], [CAJA[0] + CAJA[2] - 8, CAJA[1] + CAJA[3] - 6]], CANARIAS);
for (const p of [peninsula, canarias]) p.clipExtent([[-10, -10], [W + 10, H + 10]]);

const { autonomous_regions: { geometries: ccaa }, provinces: { geometries: provs } } = topo.objects;
const esCanaria = (g) => (provs.includes(g) ? ['35', '38'].includes(g.id) : g.id === '05');
const proyDe = ([lon]) => (lon < -12 ? canarias : peninsula);
const raya = (d, attrs) => trazo(d, { fill: 'none', stroke: M.frontera, 'stroke-linejoin': 'round', ...attrs });

let base;
/** Lo que no cambia de un mapa a otro. */
function fondo() {
  if (base) return base;
  const { topo: mt, geoms } = mundo('10m'), vecinos = geoms.filter((g) => ['620', '250', '504', '012', '020'].includes(g.id));
  const esp = geoms.filter((g) => g.id === '724');
  const d = (proj, geo, op) => aligerar(geoPath(proj).digits(2)(geo), op);
  // España del atlas del mundo va debajo, del color de los vecinos: tapa las rendijas entre los dos atlas.
  const fuera = d(peninsula, unir(mt, [...vecinos, ...esp.map((g) => ({ ...g, arcs: g.arcs.filter((a) => a.flat().length > 1) }))]), { motas: 3, tol: 0.9 });
  const pen = (gs) => gs.filter((g) => !esCanaria(g) && !['54', '20'].includes(g.id)), can = (gs) => gs.filter(esCanaria);
  const rayas = (gs, attrs) => raya(d(peninsula, fronteras(topo, pen(gs)), { tol: 0.7 }), attrs);
  base = {
    vecinos: [trazo(fuera, { fill: M.fuera, stroke: M.costa, 'stroke-width': 1 }), raya(d(peninsula, fronteras(mt, vecinos.filter((g) => g.id !== '020'))), { stroke: M.costa, 'stroke-width': 1 })],
    tierra: trazo(d(peninsula, unir(topo, pen(ccaa)), { motas: 1.2 }), { fill: M.tierra, stroke: '#6F8498', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }),
    canarias: [`<rect x="${CAJA[0]}" y="${CAJA[1]}" width="${CAJA[2]}" height="${CAJA[3]}" rx="10" fill="${M.mar}" stroke="${C.tinta}" stroke-opacity=".45" stroke-width="2"/>`,
      trazo(d(canarias, unir(topo, can(ccaa)), { motas: 1 }), { fill: M.tierra, stroke: '#6F8498', 'stroke-width': 1.4, 'stroke-linejoin': 'round' })],
    lineasCom: rayas(ccaa, { stroke: '#93815A', 'stroke-width': 1.5 }),
    lineasProv: rayas(provs, { 'stroke-width': 1.2, stroke: '#B5A477' }),
  };
  return base;
}

const chincheta = ([x, y]) => [circulo(x, y, 16, { fill: '#fff' }), circulo(x, y, 13, { fill: C.rosa, stroke: M.siBorde, 'stroke-width': 1.5 }), circulo(x, y, 4.4, { fill: '#fff' })];
/** Línea suave que pasa por todos los puntos (Catmull-Rom). */
function curva(pts) {
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] ?? pts[i], b = pts[i], c = pts[i + 1], e = pts[i + 2] ?? c;
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
}
/** Montañitas repartidas a lo largo de una línea. */
function montes(pts) {
  const largos = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])), total = largos.reduce((a, b) => a + b), cuantas = Math.max(3, Math.round(total / 24));
  const en = (t) => { let i = 0; while (i < largos.length - 1 && t > largos[i]) t -= largos[i++]; const f = Math.min(1, t / largos[i]); return [0, 1].map((k) => pts[i][k] + (pts[i + 1][k] - pts[i][k]) * f); };
  return Array.from({ length: cuantas }, (_, i) => en(total * (i + 0.5) / cuantas)).sort((a, b) => a[1] - b[1]).map(([x, y], i) => {
    const h = i % 2 ? 24 : 30, a = i % 2 ? 14 : 17;
    return [trazo(`M${n(x - a)} ${n(y + 10)}L${n(x)} ${n(y + 10 - h)}L${n(x + a)} ${n(y + 10)}Z`, { fill: C.rosa, stroke: M.siBorde, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }),
      trazo(`M${n(x - a * 0.34)} ${n(y + 10 - h * 0.66)}L${n(x)} ${n(y + 10 - h)}L${n(x + a * 0.34)} ${n(y + 10 - h * 0.66)}l${n(-a * 0.34)} 3Z`, { fill: '#fff' })];
  });
}

/** El archipiélago de cerca, con una isla resaltada. */
function islas(nombre, punto) {
  const canaria = punto[0] < -12, prov = provs.filter((g) => (canaria ? esCanaria(g) : g.id === '07')).map((g) => feature(topo, g).geometry);
  const todas = prov.flatMap(poligonos), si = todas.find((g) => geoContains(g, punto));
  if (!si) throw new Error(`no encuentro la isla «${nombre}» en el atlas`);
  const w = 640, h = canaria ? 300 : 420, proj = geoMercator().fitExtent([[26, 26], [w - 26, h - 26]], canaria ? CANARIAS : { type: 'MultiPoint', coordinates: [[1.12, 38.62], [4.35, 40.12]] });
  const d = (g) => aligerar(geoPath(proj).digits(2)(g), { motas: 1 });
  return lienzo(w, h, marco(w, h, [trazo(todas.filter((g) => g !== si).map(d).join(''), { fill: M.tierra, stroke: '#6F8498', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }), trazo(d(si), { fill: M.si, stroke: M.siBorde, 'stroke-width': 2.2, 'stroke-linejoin': 'round' })]));
}

export function render(p) {
  const f = fondo(), si = [], bajo = [], encima = [];
  let provincias = p === 'provincias';
  if (!['comunidades', 'provincias'].includes(p)) {
    for (const x of p.split('+')) {
      const [tipo, s] = partir(x);
      unoDe(tipo, Object.keys(TIPOS), 'el tipo');
      unoDe(s, [...TIPOS[tipo].keys()], `en ${tipo},`);
      const { nombre, valor } = TIPOS[tipo].get(s);
      if (tipo === 'isla') { if (p.includes('+')) throw new Error('las islas, de una en una'); return islas(nombre, valor); }
      if (tipo === 'comunidad' || tipo === 'provincia') {
        const g = (tipo === 'provincia' ? provs : ccaa).find((y) => y.id === valor);
        provincias ||= tipo === 'provincia';
        si.push([esCanaria(g), resaltar(esCanaria(g) ? canarias : peninsula, feature(topo, g).geometry, { minimo: 9, aro: 17 })]);
      } else if (tipo === 'ciudad') encima.push(chincheta(proyDe(valor)(valor)));
      else if (tipo === 'rio') {
        const c = curva(valor.map((q) => peninsula(q)));
        encima.push(raya(c, { stroke: '#fff', 'stroke-width': 10, 'stroke-linecap': 'round' }), raya(c, { stroke: '#1565D8', 'stroke-width': 6, 'stroke-linecap': 'round' }));
      } else if (tipo === 'cordillera') encima.push(montes(valor.map((q) => peninsula(q))));
      else bajo.push(trazo(`M${valor.map((q) => peninsula(q).map(n).join(' ')).join('L')}Z`, { fill: M.marSi }));
    }
  }
  const sinCanarias = si.filter(([c]) => !c).map(([, x]) => x), enCanarias = si.filter(([c]) => c).map(([, x]) => x);
  return lienzo(W, H, marco(W, H, [bajo, f.vecinos, f.tierra, provincias ? [f.lineasProv, f.lineasCom] : f.lineasCom, sinCanarias, f.canarias, enCanarias, encima]));
}
