// Los mapas de «tocar» (tools/images/maps, docs/MAPAS.md) como dibujos normales, para las preguntas de elegir, unir, ordenar y escribir.
import { MAPS } from '../maps/claves.mjs';
import { INK, build, outline, picture, pinMark } from '../maps/_base.mjs';
import { C, circulo, grupo, texto, trazo } from './_comun.mjs';

// Los módulos se cargan de una vez (pesan poco); dibujar, que es lo que tarda, solo cuando se pide y una vez por mapa.
const draws = new Map(await Promise.all(Object.keys(MAPS).map(async (id) => [id, (await import(`../maps/${id}.mjs`)).default])));
const made = new Map();
export function mapOf(id, quiet = false) {
  if (!draws.has(id)) throw new Error(`no hay ningún mapa «${id}» (hay: ${Object.keys(MAPS).join(', ')})`);
  const key = `${id}${quiet ? ' mudo' : ''}`;
  if (!made.has(key)) { const def = draws.get(id)(); made.set(key, build(id, quiet ? { ...def, labels: '' } : def)); }
  return made.get(key);
}
const LOOKS = ['n', 'ne', 'e', 'se', 's', 'so', 'o', 'no'];

/** «si=aragon+navarra:letras=a+b+c+d:pin=entrada,n:ruta=a+b:mudo» → { si, letras, pin, ruta, mudo } */
function options(id, parts) {
  const zones = Object.keys(MAPS[id].zones), spots = [...zones, ...(MAPS[id].points ?? [])], got = {};
  const known = (key, list) => { if (!list.includes(key)) throw new Error(`en «${id}» no hay «${key}» (hay: ${list.join(', ')})`); return key; };
  for (const part of parts) {
    const [name, value, extra] = part.split('=');
    if (Object.hasOwn(got, name)) throw new Error(`«${name}» está dos veces`);
    if (name === 'mudo' && value === undefined) { got.mudo = true; continue; }
    if (!value || extra !== undefined || !['si', 'letras', 'pin', 'ruta'].includes(name)) throw new Error(`no entiendo «${part}»: vale si=, letras=, pin=, ruta= y mudo`);
    if (name === 'pin') { const [spot, look, more] = value.split(','); if (more !== undefined || (look !== undefined && !LOOKS.includes(look))) throw new Error(`la chincheta es pin=<punto> o pin=<punto>,<${LOOKS.join(', ')}>`); got.pin = [known(spot, spots), look]; continue; }
    const keys = value.split('+').map((key) => known(key, name === 'ruta' ? spots : zones));
    if (name !== 'ruta' && new Set(keys).size !== keys.length) throw new Error(`«${name}» repite una zona`);
    if (name === 'letras' && (keys.length < 2 || keys.length > 4)) throw new Error('las letras son de dos a cuatro zonas: A, B, C y D');
    if (name === 'ruta' && (keys.length < 2 || keys.some((key, i) => key === keys[i - 1]))) throw new Error('una ruta pasa por dos sitios o más, distintos cada vez');
    got[name] = keys;
  }
  return got;
}
/** Una letra en su sitio. En una zona pequeña va al lado, con una rayita, para no taparla. */
function letter(name, zone, w, h) {
  const tight = zone.r < 15 && !zone.line, [x, y] = tight ? [zone.x + (zone.x > w - 50 ? -30 : 30), zone.y + (zone.y < 40 ? 28 : -28)] : [zone.x, zone.y];
  return [tight ? trazo(`M${zone.x},${zone.y}L${x},${y}`, { stroke: INK, 'stroke-width': 3 }) + circulo(zone.x, zone.y, 3.4, { fill: INK }) : '', circulo(x, Math.min(h - 16, y), 16.5, { fill: C.violeta, stroke: '#fff', 'stroke-width': 3 }), texto(name, x, Math.min(h - 16, y), 21, { color: '#fff', peso: 700 })];
}
/** El recorrido: línea roja con borde blanco, un punto en la salida y la flecha en la llegada. */
function trail(points) {
  const [a, b] = points.slice(-2), long = Math.hypot(b[0] - a[0], b[1] - a[1]), [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], end = [b[0] - ux * 16, b[1] - uy * 16], d = outline([...points.slice(0, -1), end], false);
  const line = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, head = outline([[b[0] + ux * 6, b[1] + uy * 6], [end[0] - uy * 15 - ux * 4, end[1] + ux * 15 - uy * 4], [end[0] + uy * 15 - ux * 4, end[1] - ux * 15 - uy * 4]]);
  return [trazo(d, { ...line, stroke: '#fff', 'stroke-width': 13 }), trazo(head, { fill: '#D8344A', stroke: '#fff', 'stroke-width': 6, 'stroke-linejoin': 'round' }), trazo(d, { ...line, stroke: '#D8344A', 'stroke-width': 7.5 }), trazo(head, { fill: '#D8344A' }), circulo(...points[0], 9, { fill: '#fff', stroke: '#D8344A', 'stroke-width': 5 })];
}
export const id = 'plano';
export const help = 'Los mapas y planos de Planeta Brújula (docs/MAPAS.md §4). `plano:<mapa>` y detrás, en cualquier orden: `:si=zona+zona` (en rosa), `:letras=zona+zona+zona+zona` (A, B, C y D, en ese orden), `:pin=punto` o `:pin=punto,ne` (chincheta de «Estás aquí», con flecha hacia donde se mira), `:ruta=punto+punto+punto` (recorrido rojo con flecha) y `:mudo` (sin rótulos). Un punto es una zona o uno de los puntos del mapa. Las claves: `node tools/images/maps/claves.mjs <mapa>`.';
const SAMPLES = ['cole:pin=entrada,e', 'cole:pin=pasillo-centro,n:letras=biblioteca+gimnasio+comedor+huerto', 'zoo:ruta=entrada+cruce-sur+monos', 'barrio:ruta=puerta-del-cole+x1-y1+x1-y2+puerta-de-la-estacion', 'prado:ruta=arbol+iglesia+pozo', 'clase:mudo:si=mesa-2', 'isla-tesoro:si=b2', 'espana-comunidades:si=aragon', 'espana-comunidades:letras=galicia+aragon+murcia+cataluna', 'europa:si=italia', 'europa-de-cerca:letras=luxemburgo+monaco+andorra+san-marino', 'espana-rios:si=ebro', 'mundo-continentes:si=africa', 'metro:ruta=puerto+faro+plaza-mayor+teatro', 'curvas-nivel:letras=ladera-empinada+ladera-suave+collado+lago'];
export const list = () => [...Object.keys(MAPS), ...SAMPLES];
export const names = (p) => MAPS[p.split(':')[0]]?.name;
export function render(params) {
  const [name, ...parts] = String(params).split(':');
  if (!Object.hasOwn(MAPS, name)) throw new Error(`no hay ningún mapa «${name}» (hay: ${Object.keys(MAPS).join(', ')})`);
  const { si = [], letras = [], pin, ruta, mudo = false } = options(name, parts), map = mapOf(name, mudo), { file, entry } = map;
  const zone = (key) => file.zones.find(({ n }) => n === entry.zones[key].n), at = (key) => entry.points?.[key] ?? [zone(key).x, zone(key).y];
  const extra = [ruta ? trail(ruta.map(at)) : '', letras.map((key, i) => letter('ABCD'[i], zone(key), file.w, file.h)), pin ? pinMark(...at(pin[0]), pin[1]) : ''];
  const drawing = picture(map, { on: si });
  return { ...drawing, svg: drawing.svg.replace(/<\/svg>\s*$/, `${[grupo(extra)].flat(9).join('')}</svg>`) };
}
