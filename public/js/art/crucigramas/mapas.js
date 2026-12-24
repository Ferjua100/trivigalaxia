// TriviGalaxia · Arte — CRUCIGRAMAS: los doce mapas. Datos de cada uno (nombre, zonas, paleta, por dónde va el camino) y sus dibujos.
// Guía de uso: docs/CRUCIGRAMAS.md, apartado «Arte». Muestra: /dev/crucigramas.html
//
//   import { MAPS, mapInfo, applyMapPalette, mapSceneEl, mapStampEl, CRU_MAPS_CSS } from '/js/art/crucigramas/mapas.js';
//   await useCss(CRU_MAPS_CSS);
//   const scene = await mapSceneEl('barrio', { animated: true });   // <div class="cru-escena"> del tamaño que le dé su contenedor
//   const stamp = await mapStampEl('barrio');                       // <svg> 300 × 380: la estampa pequeña de tarjetas y sellos
//   mapInfo('barrio').points[6]                                     // [x, y] en tanto por ciento: dónde va el nivel 7
//
// Cada mapa vive en su propio archivo (./mapas/<id>.js) y solo se descarga cuando hace falta.
import { defs, root, f } from '../core.js';
import { kit, W, H } from './kit.js';
import { POINTS } from './puntos.js';

export const CRU_MAPS_CSS = '/js/art/crucigramas/mapas.css';
/** Medidas del lienzo de un mapa y número de niveles. */
export const MAP_SIZE = Object.freeze({ w: W, h: H, levels: 20, zones: 4 });

/**
 * Los doce mapas, en orden. Colores para la partida:
 *   fondo / fondo2  fondo de la pantalla (oscuro: el texto claro contrasta) · bandeja  la madera del tablero
 *   tono  esmalte de las filas resueltas (texto blanco, contraste ≥ 4,5) · toque  acento cálido sobre el fondo
 */
export const MAPS = Object.freeze([
  { id: 'barrio', name: 'El barrio', zones: ['La plaza', 'Las tiendas', 'El mercado', 'La cuesta del reloj'], c: { fondo: '#12324F', fondo2: '#1F5673', bandeja: '#2A6A86', tono: '#C2453F', toque: '#FFC25C' } },
  { id: 'campamento', name: 'El campamento', zones: ['Las tiendas', 'La fogata', 'El lago', 'El mirador'], c: { fondo: '#0D1F33', fondo2: '#17404A', bandeja: '#23565A', tono: '#2B7A4B', toque: '#FFB057' } },
  { id: 'atracciones', name: 'El parque de atracciones', zones: ['La entrada', 'El tiovivo', 'La gran noria', 'La montaña rusa'], c: { fondo: '#331345', fondo2: '#6A2463', bandeja: '#7D2F72', tono: '#C22F6E', toque: '#FFCB4D' } },
  { id: 'pirata', name: 'La isla pirata', zones: ['La cala', 'El galeón', 'La selva', 'La cueva del tesoro'], c: { fondo: '#083A4C', fondo2: '#0F6473', bandeja: '#14707F', tono: '#B4531F', toque: '#FFDB7A' } },
  { id: 'abuela', name: 'La casa de la abuela', zones: ['La cocina', 'El salón', 'El costurero', 'El desván'], c: { fondo: '#3A2030', fondo2: '#6B3A3C', bandeja: '#7E4A42', tono: '#A8473F', toque: '#FFD08A' } },
  { id: 'hotel', name: 'El Gran Hotel', zones: ['La entrada', 'La recepción', 'El ascensor', 'El comedor'], c: { fondo: '#0F3030', fondo2: '#1C5A50', bandeja: '#246A5C', tono: '#A8323F', toque: '#F6CF7C' } },
  { id: 'teatro', name: 'El teatro', zones: ['El vestíbulo', 'El escenario', 'Los títeres', 'Los camerinos'], c: { fondo: '#2A0E33', fondo2: '#5A1B47', bandeja: '#6C2450', tono: '#A3225C', toque: '#FFD36B' } },
  { id: 'detectives', name: 'La agencia de detectives', zones: ['El caso', 'Las huellas', 'El mensaje en clave', 'La solución'], c: { fondo: '#231A22', fondo2: '#4D352F', bandeja: '#5F4438', tono: '#1F6F78', toque: '#FFCF70' } },
  { id: 'puerto', name: 'El puerto', zones: ['La lonja', 'Las redes', 'Las grúas', 'El faro'], c: { fondo: '#17304B', fondo2: '#35617A', bandeja: '#3B6A82', tono: '#C0453C', toque: '#FFD9A0' } },
  { id: 'jardin', name: 'El jardín secreto', zones: ['La verja', 'El huerto', 'El estanque', 'El laberinto'], c: { fondo: '#0F3426', fondo2: '#24633A', bandeja: '#2B6E43', tono: '#A63A77', toque: '#FFE07A' } },
  { id: 'jugueteria', name: 'La juguetería', zones: ['El tren de cuerda', 'Las construcciones', 'Los peluches', 'Las peonzas'], c: { fondo: '#3B1C4E', fondo2: '#7A3D7C', bandeja: '#87468A', tono: '#2F66B8', toque: '#FFD36B' } },
  { id: 'robots', name: 'La ciudad de los robots', zones: ['El taller', 'La plaza de los engranajes', 'La central de pilas', 'La torre de antenas'], c: { fondo: '#1B2A3C', fondo2: '#2D5A66', bandeja: '#33646F', tono: '#A85A14', toque: '#8FF0DC' } },
].map((m, i) => Object.freeze({ ...m, n: i + 1, points: Object.freeze(POINTS[m.id].map(([x, y]) => Object.freeze([x / W * 100, y / H * 100]))) })));

const BY_ID = new Map(MAPS.map((m) => [m.id, m]));
/** Datos de un mapa (o null). */
export const mapInfo = (id) => BY_ID.get(id) ?? null;

/** Pone la paleta de un mapa en un elemento (variables --cru-*). Sin mapa (diario, atlas) quita las que hubiera. */
export function applyMapPalette(node, id) {
  const m = mapInfo(id);
  for (const [name, key] of [['--cru-fondo', 'fondo'], ['--cru-fondo2', 'fondo2'], ['--cru-bandeja', 'bandeja'], ['--cru-tono', 'tono'], ['--cru-toque', 'toque']]) {
    if (m) node.style.setProperty(name, m.c[key]); else node.style.removeProperty(name);
  }
  return node;
}

const load = (id) => { if (!BY_ID.has(id)) throw new Error(`Mapa desconocido: ${id}`); return import(`./mapas/${id}.js`); };
const pct = (v, total) => `${f(v / total * 1000) / 10}%`;

/**
 * Ilustración grande de un mapa. Ocupa el 100 % de su contenedor, que debe guardar la proporción 2400 / 1240 (la clase
 * .cru-escena ya la trae). Es decorativa (aria-hidden): los niveles van encima, como botones, con mapInfo(id).points.
 */
export async function mapSceneEl(id, { animated = true } = {}) {
  const mod = await load(id);
  const d = defs(), k = kit(d);
  mod.pinta(k);
  const box = document.createElement('div');
  box.className = `cru-escena cru-escena--${id}${animated ? '' : ' tga-paused'}`;
  box.setAttribute('aria-hidden', 'true');
  const base = root(`0 0 ${W} ${H}`, { cls: 'cru-lamina' });
  base.append(d.el);
  const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) base.append(n); };
  put(k.lamina);
  box.append(base);
  for (const { caja: [x, y, w, h], nodes, cls, o } of k.figuras) {
    const s = root(`${x} ${y} ${w} ${h}`, { cls: `cru-figura ${cls}`.trim() });
    const st = s.style;
    st.left = pct(x, W); st.top = pct(y, H); st.width = pct(w, W); st.height = pct(h, H);
    if (o.origen) st.transformOrigin = o.origen;
    if (o.dur) st.animationDuration = `${o.dur}s`;
    if (o.dl) st.animationDelay = `${-o.dl}s`;
    for (const key in o) if (key.startsWith('--')) st.setProperty(key, o[key]);
    const add = (n) => { if (Array.isArray(n)) n.forEach(add); else if (n) s.append(n); };
    add(nodes);
    box.append(s);
  }
  return box;
}

/** Estampa pequeña de un mapa (300 × 380), quieta. size como en el resto del arte. */
export async function mapStampEl(id, { size = null, title } = {}) {
  const mod = await load(id);
  const d = defs(), k = kit(d);
  mod.tarjeta(k);
  const s = root('0 0 300 380', { size, title, cls: 'cru-estampa' });
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  s.append(d.el);
  const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) s.append(n); };
  put(k.lamina);
  return s;
}
