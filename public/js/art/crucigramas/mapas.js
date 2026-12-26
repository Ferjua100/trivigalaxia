// TriviGalaxia · Arte — CRUCIGRAMAS: los mapas. Datos de cada uno (nombre, zonas, paleta, por dónde va el camino) y sus dibujos.
// Guía de uso: docs/CRUCIGRAMAS.md, apartado «Arte». Muestra: /dev/crucigramas.html
//
//   import { MAPS, mapInfo, applyMapPalette, mapSceneEl, mapStampEl, CRU_MAPS_CSS } from '/js/art/crucigramas/mapas.js';
//   await useCss(CRU_MAPS_CSS);
//   const scene = await mapSceneEl('barrio', { animated: true });   // <div class="cru-escena"> del tamaño que le dé su contenedor
//   const stamp = await mapStampEl('barrio');                       // <svg> 300 × 380: la estampa pequeña de tarjetas y sellos
//   En una lista larga, putStamp() de ./estampa.js la pone cuando está a punto de verse.
//   mapInfo('barrio').points[6]                                     // [x, y] en tanto por ciento: dónde va el nivel 7
//
// Cada mapa vive en su propio archivo (./mapas/<id>.js) y solo se descarga cuando hace falta. Los doce primeros son dibujo de arriba abajo; los
// ocho últimos tienen de fondo una ilustración (/img/crucigramas/<id>.webp, `k.foto`) y encima, dibujados, la senda y lo que se mueve.
import { defs, root, f } from '../core.js';
import { kit, W, H } from './kit.js';
import { POINTS } from './puntos.js';

export const CRU_MAPS_CSS = '/js/art/crucigramas/mapas.css';
/** Medidas del lienzo de un mapa y número de niveles. */
export const MAP_SIZE = Object.freeze({ w: W, h: H, levels: 20, zones: 4 });

/**
 * Los mapas, en orden (el de shared/crosswords.js). Colores para la partida:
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
  { id: 'castillo', name: 'El castillo encantado', zones: ['El puente levadizo', 'El patio', 'El gran salón', 'La torre del dragón'], c: { fondo: '#2A2150', fondo2: '#4F3F86', bandeja: '#5D4C96', tono: '#6D45B4', toque: '#FFD58A' } },
  { id: 'pasteleria', name: 'La pastelería', zones: ['El mostrador', 'El horno', 'El obrador', 'La tarta gigante'], c: { fondo: '#451B2C', fondo2: '#83384F', bandeja: '#93455C', tono: '#C0326A', toque: '#FFDDA6' } },
  { id: 'nieve', name: 'La aldea de la nieve', zones: ['Las cabañas', 'La pista de hielo', 'El telesilla', 'El refugio'], c: { fondo: '#12364F', fondo2: '#23607F', bandeja: '#2C6C8C', tono: '#1C6BA8', toque: '#C4F0FF' } },
  { id: 'oeste', name: 'El pueblo del oeste', zones: ['La diligencia', 'Las tiendas', 'El corral', 'La mina'], c: { fondo: '#42200F', fondo2: '#7E4220', bandeja: '#8A4E26', tono: '#A8431B', toque: '#FFD77E' } },
  { id: 'tren', name: 'El tren nocturno', zones: ['El andén', 'El vagón comedor', 'El coche cama', 'La locomotora'], c: { fondo: '#151A44', fondo2: '#333A7C', bandeja: '#40478A', tono: '#1F6B4C', toque: '#FFE08A' } },
  { id: 'aeropuerto', name: 'El aeropuerto', zones: ['La terminal', 'El embarque', 'El avión', 'La torre de control'], c: { fondo: '#0F305E', fondo2: '#26598F', bandeja: '#2F659D', tono: '#B5480F', toque: '#FFDF8F' } },
  { id: 'magia', name: 'La escuela de magia', zones: ['Las pociones', 'Los libros voladores', 'El invernadero', 'El mirador'], c: { fondo: '#2B1840', fondo2: '#58346C', bandeja: '#663F7A', tono: '#17716A', toque: '#FFE48A' } },
  { id: 'granja', name: 'La granja', zones: ['El gallinero', 'El establo', 'El tractor', 'El granero'], c: { fondo: '#22380F', fondo2: '#476820', bandeja: '#527526', tono: '#B4322A', toque: '#FFE680' } },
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
  if (k.fondo) box.append(fondoEl(id, box, k.fondo));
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

/**
 * La ilustración de un mapa que la tiene. Mientras llega, o si no llega, quedan sus colores de arriba abajo y encima la senda: se puede jugar igual.
 * `sizes`: en el móvil el mapa mide a lo ancho casi el doble que la pantalla de alto.
 */
function fondoEl(id, box, tonos) {
  box.style.background = `linear-gradient(180deg, ${tonos.join(', ')})`;
  const img = document.createElement('img');
  img.className = 'cru-fondo'; img.alt = ''; img.decoding = 'async'; img.draggable = false; img.width = W; img.height = H;
  img.sizes = 'max(100vw, 150vh)'; img.srcset = `/img/crucigramas/${id}-1600.webp 1600w, /img/crucigramas/${id}.webp 2400w`;
  img.addEventListener('error', () => img.remove(), { once: true });
  img.src = `/img/crucigramas/${id}-1600.webp`;
  return img;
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

