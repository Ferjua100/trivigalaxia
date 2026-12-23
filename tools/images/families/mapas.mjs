// Mapas del mundo, de cada continente y de España, y la forma suelta de un país (world-atlas, dominio público de Natural Earth).
import { geoAzimuthalEqualArea, geoConicConformal, geoMercator, geoNaturalEarth1, geoPath } from 'd3-geo';
import { C, lienzo, rect, trazo, unoDe } from './_comun.mjs';
import { CONTINENTES, paises } from './_paises.mjs';
import { M, aligerar, fronteras, geoBounds, geoCentroid, marco, mundo, poligonos, resaltar, unir } from './_mapas.mjs';

const W = 640;
/** No se resaltan: su frontera está en disputa (docs/IMAGENES.md §6). */
const DISPUTA = new Set(['rs', 'il', 'sy']);
const una = (hacer) => { let v; return () => (v ??= hacer()); };
const m110 = una(() => mundo('110m')), m50 = una(() => mundo('50m')), m10 = una(() => mundo('10m'));
const geoDe = (cod) => { const { num } = paises.get(cod); return m50().de(num) ?? m10().de(num); };

/** Ajusta la proyección para que quepan unos puntos [lon, lat] en w px de ancho; devuelve el alto. */
function encajar(proj, puntos, w, margen = 0) {
  const f = { type: 'MultiPoint', coordinates: puntos };
  proj.fitWidth(w - 2 * margen, f);
  const [, [, y1]] = geoPath(proj).bounds(f), [tx, ty] = proj.translate();
  proj.translate([tx + margen, ty + margen]);
  return Math.round(y1 + 2 * margen);
}
const tierra = (d, fill = M.tierra) => trazo(d, { fill, stroke: M.costa, 'stroke-width': 1, 'stroke-linejoin': 'round' });
const raya = (d, attrs) => trazo(d, { fill: 'none', stroke: M.frontera, 'stroke-width': 1, 'stroke-linejoin': 'round', ...attrs });

// ---------- Un mapa por continente y el del mundo ----------
const REGIONES = {
  mundo: { nombre: 'el mundo', de: 'el mundo entero', proj: () => geoNaturalEarth1().rotate([-11, 0]), puntos: [[-168.9, 0], [190.9, 0], [11, 84.5], [11, -57]], datos: m110, minimo: 26, aro: 26 },
  europa: { proj: () => geoConicConformal().parallels([40, 62]).rotate([-13, 0]), puntos: [[-11, 35], [-24, 64], [13, 71.5], [13, 34.2], [43, 40], [46, 60]], datos: m50 },
  africa: { proj: () => geoAzimuthalEqualArea().rotate([-17, -2]), puntos: [[-30, 15], [62, -12], [17, 38.5], [20, -36]], datos: m50, ancho: 560 },
  asia: { proj: () => geoAzimuthalEqualArea().rotate([-92, -30]), puntos: [[25, 36], [38, 8], [154, 48], [142, 5], [100, -12], [95, 62]], datos: m50 },
  america: { proj: () => geoAzimuthalEqualArea().rotate([85, -8]), puntos: [[-34, -8], [-75, -57], [-60, 82], [-156, 72], [-155, 58], [-168, 66], [-166, 54]], datos: m50, ancho: 480, motas: 4, tol: 0.65 },
  oceania: { proj: () => geoMercator().rotate([-155, 0]), puntos: [[110, -10], [198, -20], [140, 14], [150, -48]], datos: m50 },
};
/** En el mapa de Europa, Canarias va en un recuadro a la izquierda, en el Atlántico. */
function recuadroCanarias(h) {
  const islas = poligonos(m50().de('724')).filter((g) => geoCentroid(g)[0] < -12), [x, y, w, a] = [12, Math.round(h * 0.5), 112, 56];
  const proj = geoMercator().fitExtent([[x + 8, y + 8], [x + w - 8, y + a - 8]], { type: 'MultiPolygon', coordinates: islas.map((g) => g.coordinates) });
  const d = islas.map((g) => geoPath(proj).digits(1)(g)).join('');
  return (cods) => [rect(x, y, w, a, { rx: 8, fill: M.mar, stroke: C.tinta, 'stroke-opacity': 0.45, 'stroke-width': 2 }), trazo(d, cods.includes('es') ? { fill: M.si, stroke: M.siBorde, 'stroke-width': 1 } : { fill: M.tierra, stroke: M.costa, 'stroke-width': 1 })];
}
function mapa(region) {
  const { proj: nueva, puntos, datos, minimo = 30, aro = 28, ancho = W, motas = 1.5, tol = 0.6 } = REGIONES[region];
  const proj = nueva(), h = encajar(proj, puntos, ancho, 4), { topo, geoms } = datos();
  proj.clipExtent([[-20, -20], [ancho + 20, h + 20]]);
  const p = geoPath(proj).digits(2);
  const dentroDe = new Set([...paises.values()].filter((x) => region === 'mundo' || x.continente === region).map((x) => x.num));
  // Tampoco se pintan de gris los territorios sin asiento propio dentro del continente.
  const extra = { africa: ['W. Sahara', 'Fr. Guiana'], europa: ['Kosovo', 'Faeroe Is.'], asia: ['Palestine', 'Taiwan', 'Hong Kong', 'Macao'], america: ['Greenland', 'Puerto Rico', 'Falkland Is.', 'Fr. Guiana'], oceania: ['New Caledonia'] }[region] ?? [];
  const suyos = region === 'mundo' ? geoms.filter((g) => g.id !== '010') : geoms.filter((g) => dentroDe.has(g.id) || extra.includes(g.properties.name));
  // Rusia, Turquía y Chipre están a caballo: se ven como tierra normal en los dos mapas.
  if (region === 'europa') suyos.push(...geoms.filter((g) => ['792'].includes(g.id)));
  if (region === 'asia') suyos.push(...geoms.filter((g) => ['643'].includes(g.id)));
  const otros = geoms.filter((g) => !suyos.includes(g) && g.id !== '010');
  const fondo = [otros.length && tierra(aligerar(p(unir(topo, otros)), { motas: 3, tol: 0.8 }), M.fuera), tierra(aligerar(p(unir(topo, suyos)), { motas, tol })),
    raya(aligerar(p(fronteras(topo, geoms.filter((g) => g.id !== '010'))), { tol: 0.65 }))];
  return { proj, h, ancho, fondo, encima: region === 'europa' ? recuadroCanarias(h) : () => '', geo: (cod) => datos().de(paises.get(cod).num) ?? geoDe(cod), minimo, aro };
}
const hecho = {};
const mapaDe = (region) => (hecho[region] ??= mapa(region));

/** «es» o varios: «es+pt». Vacío, el mapa mudo sin resaltar nada. */
function resaltados(p, validos, donde) {
  return p === 'mudo' ? [] : p.split('+').map((c) => unoDe(c, validos, `en ${donde}, el país`));
}
const familiaMapa = (region) => {
  // Fuera de cada mapa, los que no caben o quedan partidos.
  const quitar = { mundo: ['ki', 'fm', 'mh', 'tv', 'nr', 'va', 'sm', 'mc', 'li'], oceania: ['ki'], europa: [], asia: [], africa: [], america: [] }[region];
  const validos = [...paises.values()].filter((x) => (region === 'mundo' || x.continente === region || (region === 'europa' && x.cod === 'tr') || (region === 'asia' && x.cod === 'ru')) && !DISPUTA.has(x.cod) && !quitar.includes(x.cod)).map((x) => x.cod);
  const id = `mapa-${region}`;
  return {
    id,
    help: `\`${id}:<código de país>\`: mapa de ${REGIONES[region].de ?? CONTINENTES[region]} con ese país en rosa (los pequeños llevan un aro). Varios a la vez: \`${id}:${validos.slice(0, 2).join('+')}\`. Sin resaltar: \`${id}:mudo\`.${region === 'mundo' ? ' Para países pequeños es mejor el mapa de su continente.' : ''}`,
    list: () => ['mudo', ...validos],
    names: (p) => (p === 'mudo' ? 'Mapa mudo' : p.split('+').map((c) => paises.get(c)?.nombre).join(' y ')),
    render(p) {
      const { proj, h, ancho, fondo, encima, geo, minimo, aro } = mapaDe(region), cods = resaltados(p, validos, id);
      const si = cods.map((c) => resaltar(proj, geo(c), { minimo, aro }));
      return lienzo(ancho, h, marco(ancho, h, [fondo, si, encima(cods)]));
    },
  };
};

// ---------- Continentes y océanos ----------
const COLOR = { america: '#4DB878', europa: '#6C8CFF', africa: '#FFC93C', asia: '#EB6A7C', oceania: '#9B6BDF', antartida: '#FFFFFF' };
/** Contorno aproximado de cada océano en [lon, lat]; la tierra se pinta encima. */
const OCEANOS = {
  'oceano-atlantico': [[[-64, 62], [-45, 66], [12, 66], [10, 60], [9.5, 55], [8, 50], [0, 46], [-2, 42], [-5.6, 38], [-5.6, 33], [16, 15], [20, -20], [20, -34], [20, -60], [-67, -60], [-67, -56], [-69, -52], [-60, -35], [-45, -15], [-50, -5], [-65, 0], [-76, 5], [-79.5, 9], [-84, 11.5], [-92, 16], [-100, 20], [-99, 30], [-88, 32], [-82, 34], [-76, 42], [-68, 48], [-62, 54]]],
  'oceano-indico': [[[20, -34], [20, -60], [147, -60], [147, -42], [145, -37], [135, -25], [130, -13], [120, -9], [105, -6], [98, 4], [99, 18], [88, 24], [78, 24], [66, 27], [55, 29], [45, 29], [36, 18], [36, 0], [30, -20]]],
  'oceano-pacifico': [
    [[147, -60], [147, -42], [149, -30], [144, -15], [142, -9], [130, -6], [117, -1], [104, 3], [102, 13], [106, 22], [118, 33], [117, 40], [127, 42], [138, 54], [158, 63], [175, 66], [190.9, 66], [190.9, -60]],
    [[-168.9, 66], [-160, 65], [-140, 62], [-118, 45], [-110, 30], [-98, 18], [-92, 16], [-84, 10.5], [-80, 8.7], [-76, 6], [-76, -5], [-69, -20], [-70, -50], [-67.5, -56], [-67, -60], [-168.9, -60]]],
  'oceano-artico': [[[-168.9, 66.5], [-168.9, 89.9], [190.9, 89.9], [190.9, 66.5]]],
  'oceano-antartico': [[[-168.9, -60], [-168.9, -89.9], [190.9, -89.9], [190.9, -60]]],
};
/** Puntos intermedios cada pocos grados, para que los bordes sigan la curva de la proyección. */
const denso = (l) => l.flatMap((q, i) => { const r = l[(i + 1) % l.length], k = Math.ceil(Math.max(Math.abs(r[0] - q[0]), Math.abs(r[1] - q[1])) / 5); return Array.from({ length: k }, (_, j) => [q[0] + (r[0] - q[0]) * j / k, q[1] + (r[1] - q[1]) * j / k]); });
const NOMBRES = { ...CONTINENTES, antartida: 'Antártida', colores: 'Los continentes, cada uno de un color', mudo: 'Mapa mudo', 'oceano-atlantico': 'Océano Atlántico', 'oceano-indico': 'Océano Índico', 'oceano-pacifico': 'Océano Pacífico', 'oceano-artico': 'Océano Ártico', 'oceano-antartico': 'Océano Antártico' };
const deContinente = una(() => {
  const { topo, geoms } = m110(), g = { antartida: geoms.filter((x) => x.id === '010') };
  const otros = { america: ['Greenland', 'Puerto Rico', 'Falkland Is.', 'Fr. Guiana'], africa: ['W. Sahara'], europa: ['Kosovo'], asia: ['Palestine', 'Taiwan'], oceania: ['New Caledonia'] };
  for (const c of Object.keys(CONTINENTES)) {
    const nums = new Set([...paises.values()].filter((x) => x.continente === c).map((x) => x.num));
    g[c] = geoms.filter((x) => (nums.has(x.id) || otros[c].includes(x.properties.name)) && x.id !== '643');
  }
  // Rusia se parte por los Urales: se dibuja entera en Asia y encima, recortada, la parte europea.
  const rusia = geoms.find((x) => x.id === '643');
  return { geo: Object.fromEntries(Object.entries(g).map(([c, xs]) => [c, unir(topo, c === 'asia' ? [...xs, rusia] : xs)])), rusia: unir(topo, [rusia]) };
});
/** Urales y Cáucaso, para separar la Rusia europea. */
const URALES = [[19, 72], [19, 50], [32, 44], [37, 44.5], [47, 41.5], [50, 45], [52, 51], [59, 52], [60, 60], [66, 68], [60, 71], [70, 77], [50, 82], [19, 72]];
const continentes = {
  id: 'continentes',
  help: '`continentes:<cuál>`: mapa del mundo con un continente en rosa (`europa`, `asia`, `africa`, `america`, `oceania`, `antartida`) o un océano en azul fuerte (`oceano-atlantico`…). `continentes:colores` los pinta todos de distinto color, sin rótulos.',
  list: () => ['mudo', 'colores', ...Object.keys(CONTINENTES), 'antartida', ...Object.keys(OCEANOS)],
  names: (p) => NOMBRES[p],
  render(p) {
    unoDe(p, this.list(), 'el continente u océano');
    const proj = geoNaturalEarth1().rotate([-11, 0]), h = encajar(proj, [[-168.9, 0], [190.9, 0], [11, 89.9], [11, -89.9]], W);
    const ruta = geoPath(proj).digits(2), { geo, rusia } = deContinente();
    const color = (c) => (p === 'colores' ? COLOR[c] : p === c ? M.si : M.tierra), borde = (c) => (p === c ? M.siBorde : p === 'colores' ? '#fff' : M.costa);
    const forma = (c, d, extra) => trazo(aligerar(d, { motas: 1.5 }), { fill: color(c), stroke: borde(c), 'stroke-width': 1, 'stroke-linejoin': 'round', ...extra });
    const orden = Object.keys(geo).sort((a, b) => (a === p) - (b === p));
    const oceano = OCEANOS[p] && OCEANOS[p].map((l) => trazo(`M${denso(l).map((q) => proj(q).map((x) => x.toFixed(1)).join(' ')).join('L')}Z`, { fill: M.marSi }));
    return lienzo(W, h, [
      `<clipPath id="u"><path d="M${URALES.map((q) => proj(q).map((x) => x.toFixed(1)).join(' ')).join('L')}Z"/></clipPath><clipPath id="g"><path d="${ruta({ type: 'Sphere' })}"/></clipPath>`,
      trazo(ruta({ type: 'Sphere' }), { fill: M.mar }), oceano ? `<g clip-path="url(#g)">${oceano.join('')}</g>` : '',
      orden.map((c) => [forma(c, ruta(geo[c])), c === 'asia' ? forma('europa', ruta(rusia), { 'clip-path': 'url(#u)', stroke: borde('europa'), 'stroke-width': 1.6 }) : '']),
      trazo(ruta({ type: 'Sphere' }), { fill: 'none', stroke: M.costa, 'stroke-width': 1.5 }),
    ]);
  },
};

// ---------- La forma de un país, sola ----------
const FORMAS = ['it', 'pt', 'fr', 'gb', 'ie', 'gr', 'de', 'no', 'se', 'fi', 'pl', 'is', 'tr', 'cl', 'ar', 'br', 'mx', 'cu', 'pe', 'co', 've', 'bo', 'ca', 'us', 'au', 'nz', 'jp', 'in', 'cn', 'vn', 'th', 'ph', 'lk', 'mg', 'eg', 'za', 'so', 'ml', 'ng', 'ke'];
const forma = {
  id: 'forma-pais',
  help: '`forma-pais:<código>`: la silueta de un país, sola, sin islas lejanas ni territorios de ultramar. Para España usa `mapa-espana:mudo`.',
  list: () => FORMAS,
  names: (p) => paises.get(p)?.nombre,
  render(p) {
    unoDe(p, FORMAS, 'el país');
    const trozos = poligonos(geoDe(p)), [[a, b], [c, d]] = geoBounds(trozos[0]), lejos = ['us', 'no'].includes(p) ? 0 : Math.max(2, Math.hypot(c - a, d - b) * 0.3);
    const cerca = trozos.filter((t, i) => { const [x, y] = geoCentroid(t); return i === 0 || (x > a - lejos && x < c + lejos && y > b - lejos && y < d + lejos); });
    const geo = { type: 'MultiPolygon', coordinates: cerca.map((t) => t.coordinates) }, [lon, lat] = geoCentroid(trozos[0]);
    const proj = geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[14, 14], [466, 466]], geo), [[x0, y0], [x1, y1]] = geoPath(proj).bounds(geo);
    const [tx, ty] = proj.translate(); proj.translate([tx - x0 + 14, ty - y0 + 14]);
    return lienzo(x1 - x0 + 28, y1 - y0 + 28, trazo(aligerar(geoPath(proj).digits(2)(geo), { motas: 4 }), { fill: C.verde, stroke: '#04564D', 'stroke-width': 4, 'stroke-linejoin': 'round' }));
  },
};

export const familias = [...Object.keys(REGIONES).map(familiaMapa), continentes, forma];
