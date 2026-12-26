// TriviGalaxia · Arte — CRUCIGRAMAS: los caminos. El atlas (los mapas, como un álbum de sellos) y el mapa por dentro, con sus veinte
// niveles, las cuatro zonas y Lumi esperando en el siguiente. Reciben los datos de §6.4 y avisan de los toques.
// Estilos: ./mapas.css y ./atlas.css (CRU_ATLAS_CSS). Interfaz: docs/CRUCIGRAMAS.md, «Arte».
import { h, reducedMotion } from '../../core/dom.js';
import { root, P, C, g, defs, starD, stroke, f } from '../core.js';
import { icon } from '../icons.js';
import { MAP_SIZE, mapInfo, mapSceneEl, applyMapPalette } from './mapas.js';
import { putStamp } from './estampa.js';
import { mapIconEl } from './iconos.js';
import { guideMapEl } from '../guias/gorros.js';
import { putGiant } from './gigantes.js';
import { nightEl } from './experto.js';

export const CRU_ATLAS_CSS = '/js/art/crucigramas/atlas.css';
const POR_ZONA = MAP_SIZE.levels / MAP_SIZE.zones;
const MUCHOS = 6;      // con más mapas abiertos, sellos más pequeños para verlos juntos

const estrellita = (cls, ganada) => { const s = root('0 0 24 24', { cls }); s.append(P(starD(12, 12.6, 10.4, 5), ganada ? '#FFD23F' : '#FFF6E0', stroke(ganada ? '#9A5A00' : '#B99B74', 2.4))); return s; };

/* ───────── matasellos ───────── */

/** Matasellos redondo con ondas. Decorativo. texto: hasta 12 letras. */
export function postmarkEl(texto = 'COMPLETO', { size = null, color = '#A3321F' } = {}) {
  const s = root('0 0 120 80', { width: size, cls: 'cru-matasellos' }), t = { stroke: color, 'stroke-width': 3, fill: 'none' };
  const letras = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  for (const [k, v] of Object.entries({ x: 40, y: 45, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 600, 'font-size': f(Math.min(15, 80 / texto.length)), fill: color })) letras.setAttribute(k, v);
  letras.textContent = texto;
  s.append(g(t, [C(40, 40, 36, null), C(40, 40, 29, null, { 'stroke-width': 1.6 }), P('M78 22Q88 14 98 22T118 22M80 34Q90 26 100 34T118 34M80 46Q90 38 100 46T118 46M78 58Q88 50 98 58T118 58', null)]), P(`${starD(40, 24, 5, 2.4)}${starD(40, 60, 5, 2.4)}`, color), letras);
  return s;
}

/* ───────── atlas ───────── */

/**
 * Los sellos de unos mapas en una hoja de álbum: es la lista tal cual. El álbum entero, con lo que falta por abrir, es albumArt().
 * @param {Array<{ id, open, missing, done, stars }>} maps   como `maps` de GET /api/crosswords
 * @param {{ current?: string|null, onOpen?: (id) => void, extra?: (m) => { nodes: Node[], label: string, gold?: boolean }|null }} [o]
 *   current: el mapa por el que va (lo señala Lumi) · extra: lo de más que lleva un sello completo (su gigante y sus coronas) y cómo se dice; con `gold`, el sello es de oro
 */
export function atlasArt(maps, { current = null, onOpen, extra } = {}) {
  const el = h('ol.cru-atlas', { class: { 'es-muchos': maps.length > MUCHOS } });
  maps.forEach((m, i) => {
    const info = mapInfo(m.id), completo = m.done >= MAP_SIZE.levels, mas = completo ? extra?.(m) ?? null : null, aqui = m.id === current && m.open && !completo;
    const estado = completo ? 'completo' : aqui ? 'actual' : m.open ? 'abierto' : 'cerrado';
    const foto = h('span.cru-sello__foto');
    putStamp(foto, m.id);
    if (!m.open) foto.append(h('span.cru-sello__candado', icon('candado', { size: '2.2rem' })));
    const pie = m.open
      ? h('span.cru-sello__cuenta', h('span.cru-sello__barra', { style: { '--v': m.done / MAP_SIZE.levels } }), h('b', `${m.done}/${MAP_SIZE.levels}`), h('span.cru-sello__estrellas', estrellita('cru-sello__estrella', true), String(m.stars ?? 0)))
      : h('span.cru-sello__cuenta', h('b', m.missing === 1 ? 'Te falta 1 crucigrama' : `Te faltan ${m.missing} crucigramas`));
    const boton = h('button.cru-sello', { type: 'button', class: [`es-${estado}`, { 'es-coronado': mas?.gold }], style: { '--giro': `${[-1.6, 1.2, -0.7, 1.7, -1.2, 0.8][i % 6]}deg` },
      aria: { label: `${info.name}. ${completo ? 'Completo' : m.open ? `${m.done} de ${MAP_SIZE.levels} hechos` : `Cerrado: ${m.missing === 1 ? 'te falta 1 crucigrama' : `te faltan ${m.missing} crucigramas`}`}${m.open ? `, ${m.stars ?? 0} estrellas` : ''}${mas ? `. ${mas.label}` : ''}` }, 'on:click': () => onOpen?.(m.id) },
      h('span.cru-sello__papel', foto, h('span.cru-sello__nombre', info.name), pie), completo ? (mas?.gold ? postmarkEl('CORONADO', { color: '#8A5506' }) : postmarkEl('COMPLETO')) : null, mas?.nodes ?? null,
      aqui ? [h('span.cru-sello__aqui', 'Sigue aquí'), h('span.cru-sello__lumi', { aria: { hidden: 'true' } }, guideMapEl(m.id, { size: null, mood: 'wave', animated: true }))] : null);
    applyMapPalette(boton, m.id);
    el.append(h('li.cru-atlas__hueco', boton));
  });
  return el;
}

/**
 * El álbum entero. Arriba, por dónde va (cuando los abiertos ya no caben de un vistazo); luego los sellos de los mapas abiertos y, aparte y en pequeño,
 * los que faltan por abrir, con el siguiente destacado. Mismos datos y opciones que atlasArt(); `current` puede ser null.
 */
export function albumArt(maps, { current = null, onOpen, extra } = {}) {
  const abiertos = maps.filter((m) => m.open), cerrados = maps.filter((m) => !m.open), aqui = abiertos.find((m) => m.id === current && m.done < MAP_SIZE.levels);
  const hechos = abiertos.filter((m) => m.done >= MAP_SIZE.levels).length, faltan = (n) => (n === 1 ? 'Te falta 1 crucigrama' : `Te faltan ${n} crucigramas`);
  const titulo = (texto, cuenta) => h('div.cru-album__titulo', h('h2', texto), h('span', cuenta));
  return h('div.cru-album',
    aqui && abiertos.length > MUCHOS ? sigue(aqui, onOpen) : null,
    abiertos.length > MUCHOS || cerrados.length ? titulo('Tus sellos', hechos === 1 ? '1 completo' : `${hechos} completos`) : null,
    atlasArt(abiertos, { current, onOpen, extra }),
    cerrados.length ? [titulo('Por abrir', cerrados.length === 1 ? '1 mapa' : `${cerrados.length} mapas`), h('ol.cru-porabrir', cerrados.map((m, i) => {
      const info = mapInfo(m.id), pronto = i === 0;
      const b = h('button.cru-sello.es-cerrado.cru-porabrir__mapa', { type: 'button', class: { 'es-pronto': pronto }, aria: { label: `${info.name}. Cerrado: ${faltan(m.missing).toLowerCase()}` }, 'on:click': () => onOpen?.(m.id) },
        h('span.cru-porabrir__emblema', mapIconEl(m.id, { size: null }), icon('candado', { size: null })), h('span.cru-porabrir__texto', h('b', info.name), h('small', pronto ? faltan(m.missing) : `Te faltan ${m.missing}`)));
      return h('li', b);
    }))] : null);
}
/** Por dónde va: la tarjeta de arriba del álbum. */
function sigue(m, onOpen) {
  const info = mapInfo(m.id), foto = h('span.cru-sigue__foto', { aria: { hidden: 'true' } });
  putStamp(foto, m.id);
  const b = h('button.cru-sigue', { type: 'button', aria: { label: `Sigue por aquí: ${info.name}, ${m.done} de ${MAP_SIZE.levels} hechos` }, 'on:click': () => onOpen?.(m.id) },
    foto, h('span.cru-sigue__texto', h('small', 'Vas por aquí'), h('b', info.name), h('span.cru-sello__cuenta', h('span.cru-sello__barra', { style: { '--v': m.done / MAP_SIZE.levels } }), h('span', `${m.done}/${MAP_SIZE.levels}`))),
    h('span.cru-sigue__ir', { aria: { hidden: 'true' } }, 'Seguir'));
  applyMapPalette(b, m.id);
  return b;
}

/* ───────── un mapa por dentro ───────── */

/** Medalla de un nivel: disco, o roseta en el último de cada zona. */
function medalla(estado, remate) {
  const d = defs(), s = root('0 0 64 64', { cls: 'cru-nivel__medalla' });
  const [a, b, borde] = { hecho: ['var(--cru-nodo-1)', 'var(--cru-nodo-2)', '#FFFFFF'], actual: ['#FFF0A8', '#FFBE22', '#FFFFFF'], abierto: ['#FFFFFF', '#FFE9C2', '#C98A3E'], cerrado: ['#7D86A3', '#59617E', '#DDE2F0'] }[estado];
  const dd = remate ? Array.from({ length: 12 }, (_, i) => { const t = i * Math.PI / 6, u = t + Math.PI / 12, r = 28, q = 33; return `${i ? 'Q' : `M${f(32 + Math.cos(t - Math.PI / 12) * r)} ${f(31 + Math.sin(t - Math.PI / 12) * r)}Q`}${f(32 + Math.cos(t) * q)} ${f(31 + Math.sin(t) * q)} ${f(32 + Math.cos(u) * r)} ${f(31 + Math.sin(u) * r)}`; }).join('') + 'Z' : null;
  const forma = (fill, more) => (remate ? P(dd, fill, more) : C(32, 31, 26, fill, more));
  const lg = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient'), id = `n${Math.random().toString(36).slice(2, 9)}`;
  for (const [k, v] of Object.entries({ id, x1: 0, y1: 0, x2: 0, y2: 1 })) lg.setAttribute(k, v);
  [[0, a], [1, b]].forEach(([o, c]) => { const st = document.createElementNS('http://www.w3.org/2000/svg', 'stop'); st.setAttribute('offset', o); st.style.stopColor = c; lg.append(st); });
  d.el.append(lg); s.append(d.el, g({ transform: 'translate(0 4)' }, [forma('#1B1030', { opacity: 0.45 })]), forma(`url(#${id})`, stroke(borde, 4)), P('M15 26Q19 13 32 11', null, stroke('#FFFFFF', 4, { opacity: estado === 'cerrado' ? 0.3 : 0.75 })));
  return s;
}

/**
 * Un mapa para jugar: escena, camino, niveles, letreros de zona y Lumi.
 * @param {{ map: string, levels: Array<{ n, zone, open, stars, started }>, zones: Array<{ zone, open, done }>, onOpen?: (n) => void, animated?: boolean, giant?: { open, started, stars, missing, onOpen }, crown?: (won: boolean) => Node }} o
 *   giant: `map.giant` de la API y qué hacer al tocarlo (docs/CRUCIGRAMAS.md §13.9): ./gigantes.js lo dibuja en su sitio. Se devuelve en `giant`
 *   crown: con ella el mapa es el del nivel experto: cada nivel es `{ play, crown, started }` de `level.expert` y lleva su corona, o el hueco, en vez de estrellas
 * @returns {{ el: HTMLElement, current: number|null, center(n?, smooth?): void, pop(n): void }}
 *   el es una ventana que se desliza a lo ancho cuando no cabe entero; center() lleva a un nivel (sin número, al que dejó a medias o al siguiente)
 */
export function mapArt({ map, levels: datosNiveles, zones = [], onOpen, animated = true, giant = null, crown = null }) {
  const info = mapInfo(map);
  const levels = crown ? datosNiveles.map((l) => ({ ...l, open: true, stars: l.expert?.crown ? 1 : 0, started: !!l.expert?.started })) : datosNiveles;
  const porHacer = levels.filter((l) => l.open && !l.stars), siguiente = porHacer.find((l) => l.started) ?? porHacer[0] ?? null, actual = siguiente?.n ?? null;
  const lienzo = h('div.cru-mapa__lienzo'), el = h('div.cru-mapa', { tabIndex: -1 }, lienzo);
  if (!crown) applyMapPalette(el, map);      // en experto, la paleta la pone la pantalla
  mapSceneEl(map, { animated }).then((escena) => lienzo.prepend(escena)).catch(() => {});
  if (crown) { el.classList.add('es-noche'); lienzo.append(nightEl(map)); }

  const datos = Array.from({ length: MAP_SIZE.zones }, (_, i) => { const z = i + 1, d = zones.find((x) => x.zone === z), suyos = levels.filter((l) => l.zone === z); return { abierta: d && !crown ? d.open : suyos.some((l) => l.open), hechos: (!crown && d?.done) || suyos.filter((l) => l.stars).length }; });
  const primeraCerrada = datos.findIndex((x) => !x.abierta);
  if (primeraCerrada >= 0) lienzo.append(h('div.cru-mapa__velo', { style: { left: `${Math.max(0, primeraCerrada * 25 - 3)}%` }, aria: { hidden: 'true' } }));
  datos.forEach(({ abierta, hechos }, i) => lienzo.append(h('div.cru-letrero', { class: { 'es-cerrado': !abierta }, style: { left: `${(i + 0.5) * 25}%` } }, h('span.cru-letrero__tabla', abierta ? null : icon('candado', { size: '1.1em' }), h('b', info.zones[i]), h('span.cru-letrero__cuenta', `${hechos}/${POR_ZONA}`)))));
  const lista = h('ol.cru-niveles');
  const botones = levels.map((l) => {
    const estado = l.stars ? 'hecho' : !l.open ? 'cerrado' : l.n === actual ? 'actual' : 'abierto', [x, y] = info.points[l.n - 1], remate = l.n % POR_ZONA === 0;
    const b = h('button.cru-nivel', { type: 'button', class: [`es-${estado}`, { 'es-remate': remate, 'a-medias': l.started && !l.stars }], style: { left: `${f(x * 10) / 10}%`, top: `${f(y * 10) / 10}%` },
      aria: { label: `Nivel ${l.n}${crown ? ' en experto' : ''}, ${l.stars ? (crown ? 'corona ganada' : `${l.stars} de 3 estrellas`) : !l.open ? 'cerrado' : l.started ? 'a medias' : 'por hacer'}`, disabled: l.open ? null : 'true' }, 'on:click': () => onOpen?.(l.n) },
      estado === 'actual' ? h('span.cru-nivel__onda') : null, medalla(estado, remate), h('span.cru-nivel__n', l.open || l.stars ? String(l.n) : icon('candado', { size: '1em' })),
      crown ? h('span.cru-nivel__corona', crown(!!l.stars)) : l.stars ? h('span.cru-nivel__estrellas', [1, 2, 3].map((n) => estrellita('cru-nivel__estrella', n <= l.stars))) : null,
      estado === 'actual' ? h('span.cru-nivel__lumi', { aria: { hidden: 'true' } }, guideMapEl(map, { size: null, mood: 'happy', animated: true })) : null);
    lista.append(h('li', b));
    return b;
  });
  lienzo.append(lista);
  const gigante = giant ? putGiant(el, { map, animated, ...giant }) : null;
  // en el móvil, el botón de jugar va abajo en el centro: una parada muy baja se deja a la izquierda, para que se vea
  const irA = ([x, y], smooth) => el.scrollTo({ left: lienzo.offsetWidth * x / 100 - el.clientWidth * (y > 84 && el.clientWidth < 600 ? 0.17 : 0.5), top: el.scrollHeight - el.clientHeight > 60 ? lienzo.offsetHeight * y / 100 - el.clientHeight / 2 : 0, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  return {
    el, current: actual,
    /** Lleva la vista al gigante. */
    toGiant(smooth = false) { gigante?.center(smooth && !reducedMotion()); }, giant: gigante,
    center(n = actual ?? levels.length, smooth = false) { const p = info.points[n - 1]; if (p) irA(p, smooth); },
    pop(n) { const b = botones[n - 1]; if (b) { b.classList.remove('da-un-bote'); void b.offsetWidth; b.classList.add('da-un-bote'); } },
  };
}

/** Cartel con el nombre del mapa, su emblema y lo que lleva hecho. Para la cabecera de la pantalla del mapa. `crowns`: en experto, las que lleva. */
export function mapTitleArt({ map, done = 0, stars = 0, crowns = null }) {
  return h('div.cru-rotulo', mapIconEl(map, { size: null }), h('div', h('h1.cru-rotulo__nombre', mapInfo(map).name), crowns != null ? h('p.cru-rotulo__cuenta', `${crowns} de ${MAP_SIZE.levels} coronas`) : h('p.cru-rotulo__cuenta', `${done} de ${MAP_SIZE.levels} hechos`, h('span', estrellita('cru-sello__estrella', true), `${stars}/${MAP_SIZE.levels * 3}`))));
}
