// TriviGalaxia — piezas compartidas por las pantallas de coleccionismo (#/tienda, #/coleccion, #/logros).
//
// Arte de cada tipo de artículo, vista previa de un tema, placa de título, tarjeta de jugador y los textos de
// «cómo se consigue». Estilos en /css/views/tienda-piezas.css (cárgalo con useCss antes de usarlas).
//
//   import { arteDe, ThemePreview, TitlePlate, PlayerCard, comoSeConsigue, SECCIONES } from '/js/views/tienda/piezas.js';
//   arteDe('avatar', item)                        → SVG sin tamaño (lo dimensiona tu CSS)
//   ThemePreview('aurora')                        → mini pantalla con los colores del tema
//   const card = PlayerCard({ username, level, avatar, frame, title });   card.set({ frame: 'fuego' });

import { h, animate } from '/js/core/dom.js';
import { avatarEl, planetEl, chestEl, icon } from '/js/art/index.js';
import { control } from '/js/core/control.js';
import { isMine } from '/js/core/access.js';
import { findItem, THEMES } from '/shared/catalog.js';
import { LEAGUES } from '/shared/constants.js';
import { BIRDS_NAME } from '/shared/birds/contrato.js';
import { ROUTES } from '/js/core/routes.js';

/** Ruta del Camino de niveles (docs/NIVELES.md), o null si esta pestaña no la tiene (se abrió con la versión anterior del
 *  juego: allí lo de nivel sigue mandando a jugar). */
export const RUTA_CAMINO = ROUTES.some(([ruta]) => ruta === '/niveles') ? '/niveles' : null;

export const CSS_PIEZAS = '/css/views/tienda-piezas.css';

/** El mapa de cada crucigrama gigante, en corto: tiene que caber en la chapa de una tarjeta. */
const DE_MAPA = { barrio: 'del barrio', campamento: 'del campamento', atracciones: 'del parque', pirata: 'de la isla', abuela: 'de la abuela', hotel: 'del hotel', teatro: 'del teatro', detectives: 'de detectives', puerto: 'del puerto', jardin: 'del jardín', jugueteria: 'de los juguetes', robots: 'de los robots',
  castillo: 'del castillo', pasteleria: 'de los pasteles', nieve: 'de la nieve', oeste: 'del oeste', tren: 'del tren', aeropuerto: 'del aeropuerto', magia: 'de la magia', granja: 'de la granja' };

/** Secciones de la tienda (en orden) y tipo de artículo de cada una. */
export const SECCIONES = [
  { id: 'planetas', kind: 'pack', label: 'Planetas' },
  { id: 'avatares', kind: 'avatar', label: 'Avatares' },
  { id: 'marcos', kind: 'frame', label: 'Marcos' },
  { id: 'temas', kind: 'theme', label: 'Temas' },
  { id: 'titulos', kind: 'title', label: 'Títulos' },
  { id: 'comodines', kind: 'powerup', label: 'Comodines' },
  { id: 'cofres', kind: 'chest', label: 'Cofres' },
];
export const seccionDe = (kind) => SECCIONES.find((s) => s.kind === kind)?.id ?? 'planetas';

/**
 * Un cofre de GET /api/shop sin prometer lo que hoy no puede salir: ni la ruleta si está apagada, ni un planeta si no queda
 * ninguno por conseguir (son suyos todos, o el profe ha apagado los que le faltan). `packs`: los de la misma respuesta.
 */
export function cofreHonesto(chest, packs = []) {
  const queda = packs.some((p) => ['coins', 'gems'].includes(p.unlock?.type) && !isMine(p) && !p.off);
  return {
    ...chest,
    howTo: chest.id === 'wood' && !control.modeOn('wheel') ? 'Se gana con las misiones diarias y en el Camino de niveles.' : chest.howTo,
    loot: (chest.loot ?? []).filter((line) => queda || !/planeta/i.test(line)),
  };
}

export const NOMBRE_TIPO = { pack: 'Planeta', avatar: 'Avatar', frame: 'Marco', theme: 'Tema', title: 'Título', powerup: 'Comodín', chest: 'Cofre' };
export const MONEDA = {
  coins: { kind: 'coin', uno: 'moneda', varios: 'monedas', clave: 'coins' },
  gems: { kind: 'gem', uno: 'gema', varios: 'gemas', clave: 'gems' },
};

/** Mini pantalla con los colores de un tema (id de THEMES o su definición). */
export function ThemePreview(theme, o = {}) {
  const def = typeof theme === 'string' ? findItem('theme', theme) : theme;
  const c = def?.colors ?? THEMES[0].colors;
  return h('span', {
    class: ['tienda-theme', o.class], aria: { hidden: 'true' },
    style: { '--t0': c[0], '--t1': c[1], '--t2': c[2], '--t3': c[3], '--t4': c[4] },
  },
  h('span.tienda-theme__neb'), h('span.tienda-theme__stars'), h('span.tienda-theme__planet'),
  h('span.tienda-theme__panel', h('i'), h('i')), h('span.tienda-theme__btn'));
}

/** Placa con un título de jugador («Cadete espacial»). */
export function TitlePlate(name, rarity = 'comun', o = {}) {
  return h('span', { class: ['tienda-title', `tienda-title--${rarity}`, o.class] },
    h('span.tienda-title__icon', { aria: { hidden: 'true' } }, icon('corona', { size: null })), h('span.tienda-title__text', name ?? ''));
}

/**
 * Arte de un artículo, sin tamaño propio (lo dimensiona el CSS del contenedor).
 * kind: pack | custom | avatar | frame | theme | title | powerup | chest · it: la entrada del servidor ({ id, name, rarity, colors... })
 * o: { animated, avatar (para enseñar un marco puesto en ese avatar) }
 */
export function arteDe(kind, it, o = {}) {
  switch (kind) {
    case 'custom':                 // paquete de un profe: el mismo arte que un planeta
    case 'pack': return planetEl(it, { size: null, animated: !!o.animated });
    case 'avatar': return avatarEl(it.id, { size: null, animated: !!o.animated, frame: o.frame ?? null });
    case 'frame': return avatarEl(o.avatar ?? 'lumi', { size: null, frame: it.id, animated: !!o.animated });
    case 'theme': return ThemePreview(it.id);
    case 'title': return TitlePlate(it.name, it.rarity);
    case 'powerup': return icon(it.id, { size: null });
    case 'chest': return chestEl(it.id, { size: null, animated: !!o.animated });
    default: return icon('regalo', { size: null });
  }
}

/**
 * Tarjeta de jugador (avatar con marco + nombre + título): la vista previa de «así te verán».
 * o: { username, level, avatar, frame, title (id de TITLES), animated = true }
 * Métodos: set({ avatar, frame, title }) repinta solo lo que cambia (con un «boing»).
 */
export function PlayerCard(o = {}) {
  const st = { avatar: o.avatar ?? 'lumi', frame: o.frame ?? 'basico', title: o.title ?? 'novato' };
  const slot = h('span.tienda-player__avatar');
  const titleEl = h('span.tienda-player__title');
  const el = h('div', { class: ['tienda-player', o.class] },
    slot,
    h('span.tienda-player__text',
      h('span.tienda-player__name', o.username ?? ''),
      titleEl,
      o.level != null ? h('span.tienda-player__level', `Nivel ${o.level}`) : null));
  const paintAvatar = () => {
    const def = findItem('avatar', st.avatar);
    slot.replaceChildren(avatarEl(st.avatar, { size: null, frame: st.frame, animated: o.animated !== false, title: `Avatar ${def?.name ?? ''}` }));
  };
  const paintTitle = () => { titleEl.textContent = findItem('title', st.title)?.name ?? ''; };
  el.set = (next = {}) => {
    const av = (next.avatar && next.avatar !== st.avatar) || (next.frame && next.frame !== st.frame);
    const ti = next.title && next.title !== st.title;
    Object.assign(st, Object.fromEntries(Object.entries(next).filter(([, v]) => v)));
    if (av) { paintAvatar(); animate(slot, [{ transform: 'scale(.82) rotate(-6deg)' }, { transform: 'scale(1.08) rotate(3deg)', offset: .55 }, { transform: 'none' }], { duration: 420, easing: 'out', fill: 'none' }); }
    if (ti) { paintTitle(); animate(titleEl, [{ transform: 'scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'spring', fill: 'none' }); }
    return el;
  };
  Object.defineProperty(el, 'state', { get: () => ({ ...st }) });
  paintAvatar(); paintTitle();
  return el;
}

/** Cómo se consigue algo que no se vende: etiqueta corta para tarjetas y destino donde se trabaja en ello.
 *  `volver`: la pantalla desde la que se pregunta ('/tienda', '/coleccion'); lo de nivel lleva a su sitio en el Camino de
 *  niveles, y el botón de atrás de allí vuelve a esa pantalla. */
export function comoSeConsigue(regla, volver = null) {
  switch (regla?.type) {
    case 'level': return {
      corto: `Nivel ${regla.value}`, icono: 'flecha-arriba',
      ir: RUTA_CAMINO ? { label: 'Verlo en el Camino', icon: 'bandera', to: RUTA_CAMINO, query: { nivel: regla.value, ...(volver ? { volver } : {}) } } : { label: '¡A jugar!', icon: 'jugar', to: '/jugar' },
    };
    case 'stars': return { corto: `${regla.value} estrellas`, icono: 'estrella', ir: { label: 'Ir a la Campaña', icon: 'aventura', to: '/aventura' } };
    case 'streak': return { corto: `Ven ${regla.value} días`, icono: 'calendario', ir: { label: 'Ver mi calendario', icon: 'calendario', to: '/recompensa-diaria' } };
    case 'achievement': return { corto: 'Con un logro', icono: 'logros', ir: { label: 'Ver logros', icon: 'logros', to: '/logros' } };
    case 'league': return { corto: `Liga ${LEAGUES.find((l) => l.id === regla.value)?.name ?? ''}`.trim(), icono: 'trofeo', ir: { label: 'Jugar online', icon: 'online', to: '/online' } };
    case 'giant': return { corto: `Gigante ${DE_MAPA[regla.value] ?? 'de un mapa'}`, icono: 'escudo', ir: { label: 'Ver su mapa', icon: 'aventura', to: `/crucigramas/mapas/${regla.value}` } };
    case 'birds': return { corto: `En ${BIRDS_NAME}`, icono: 'jugar', ir: { label: `Ir a ${BIRDS_NAME}`, icon: 'jugar', to: '/birds' } };
    case 'chest': return { corto: 'En cofres', icono: 'cofre-oro', ir: { label: 'Ver cofres', icon: 'cofre-oro', to: '/tienda', query: { seccion: 'cofres' } } };
    case 'season': return { corto: 'De temporada', icono: 'calendario', ir: { label: 'Ver misiones', icon: 'misiones', to: '/misiones' } };
    default: return { corto: 'Se gana jugando', icono: 'jugar', ir: { label: 'Ver misiones', icon: 'misiones', to: '/misiones' } };
  }
}

/** Progreso hacia una liga con los trofeos actuales: { current, target } o null. */
export function progresoLiga(ligaId, trofeos = 0) {
  const liga = LEAGUES.find((l) => l.id === ligaId);
  return liga ? { current: Math.min(trofeos, liga.min), target: liga.min } : null;
}
