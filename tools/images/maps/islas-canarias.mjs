// Las siete islas grandes de Canarias, de cerca. La Graciosa y los islotes se ven, sin zona.
import { geoMercator, geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import { ES_ATLAS, SEA, SHALLOW, TINTS, el, sprite, trazo, waves } from './_geo.mjs';
import { compassRose, flatAtlas, outline } from './_base.mjs';
import { ISLAS } from '../datos/espana.mjs';
import { slug } from './claves.mjs';
import { poligonos } from '../families/_mapas.mjs';

const spots = Object.fromEntries(Object.entries(ISLAS).map(([name, point]) => [slug(name), point]));
/** Mapa de un archipiélago: cada isla es una zona. */
export function islands({ w, h, extent, provinces, keys, tol = 0.8, deco, says, alt, rose }) {
  const project = geoMercator().fitExtent([[34, 34], [w - 34, h - 34]], { type: 'MultiPoint', coordinates: extent }), flat = flatAtlas(ES_ATLAS, project, { tol, specks: 2 });
  const all = ES_ATLAS.objects.provinces.geometries.filter((g) => provinces.includes(g.id)), pieces = all.flatMap((g) => g.arcs.map((arcs) => ({ type: 'Polygon', arcs }))), used = new Set();
  const zones = Object.fromEntries(keys.map((key, i) => {
    const piece = pieces.find((g) => geoContains(poligonos(feature(ES_ATLAS, g).geometry)[0], spots[key]));
    if (!piece) throw new Error(`no encuentro la isla «${key}»`);
    used.add(piece);
    return [key, { d: flat.d([piece]), fill: TINTS[i % TINTS.length], say: says[key], ring: false }];
  }));
  const rings = flat.rings(all), shore = rings.map((ring) => outline(ring)).join(''), rest = pieces.filter((g) => !used.has(g));
  return {
    w, h, alt, zones, project,
    under: [el('rect', { width: w, height: h, fill: SEA }), trazo(shore, { fill: 'none', stroke: SHALLOW, 'stroke-width': 22, 'stroke-linejoin': 'round' }),
      waves(keys[0], w, h, rings, { boxes: [[rose[0] - 30, rose[1] - 30, 60, 60], ...deco.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size])] }),
      rest.length ? trazo(flat.d(rest), { fill: '#FFF8E6', stroke: '#8FA9BD', 'stroke-width': 1 }) : '', deco.map(([name, x, y, size]) => sprite(name, x, y, size)), compassRose(...rose, 26)],
  };
}
export default () => islands({
  w: 640, h: 340, extent: [[-18.2, 27.6], [-13.4, 29.3]], provinces: ['35', '38'], keys: Object.keys(spots).filter((key) => spots[key][0] < -12), rose: [330, 46], alt: 'Mapa de siete islas grandes en medio del mar, sin nombres.',
  deco: [['ballena-echando-agua', 60, 60, 46], ['velero', 470, 60, 42], ['delfin', 250, 300, 32]],
  says: { tenerife: 'isla grande, con forma de triángulo', 'gran-canaria': 'isla redonda', lanzarote: 'isla alargada, la primera del noreste', fuerteventura: 'isla larga y estrecha', 'la-palma': 'isla con forma de lágrima', 'la-gomera': 'isla pequeña y redonda', 'el-hierro': 'isla pequeña, la última del oeste' },
});
