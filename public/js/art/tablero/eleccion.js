// TriviGalaxia · «El Gran Viaje» · ELEGIR MAPA: las piezas de la pantalla (capas HTML; estilos en /css/tablero-eleccion.css).
//
// Al crear la sala se decide cómo sale el mapa: SORTEO, VOTACIÓN de los jugadores o un MAPA CONCRETO. Este módulo
// trae las piezas de ese momento, que valen para cualquier número de mapas del registro (MAPS) y usan la miniatura
// que da cada mapa (mapThumbEl). No sabe nada de redes ni de salas: quien lo use (la demo de public/dev/ hoy, la
// vista real mañana) le dice quién ha votado qué y cuándo se acaba. Las cuentas (recuento, empates, sorteo) están en
// ./eleccion-reglas.js, puras y sin DOM, para que el día del motor las haga el servidor.
// Cómo se usa y qué reglas hay fijadas: docs/TABLERO-MAPAS.md, «Elegir mapa».
//
//   loadMaps(ids?)                    carga los mapas (módulo, estilos y miniatura) → [{ id, name, blurb, article }]
//   mapChoiceEl(o)                    PIEZA para quien crea la sala: «¿En qué mapa jugáis?» (Sorteo · Votación · Elegir yo)
//   mapVote(host, o)                  ESCENA de votación: tarjetas, quién ha votado qué, cuenta atrás, recuento y desempate
//                                     view: 'jugadores' (2-6, con avatares) · 'pizarra' (clase: contador y barra) · 'alumno'
//   mapDraw(host, o)                  ESCENA de sorteo: la luz salta entre las tarjetas y se para en una
//   mapReveal(host, o)                PRESENTACIÓN del mapa elegido: «¡Viajáis por el Sistema solar!»
//   mapTitle(map)                     «el Sistema solar» (el nombre con su artículo, para frases)
//   …y todo lo de ./eleccion-reglas.js (MAP_MODES, VOTE_SECONDS, tallyVotes, resolveVote, resolveChoice, drawHops…)
//
// Las escenas ocupan todo su `host` (sustituyen lo que hubiera) y llevan el foco a su título. Solo se animan transform
// y opacity; con «menos movimiento» no se anima nada y el sorteo enseña el resultado directamente. Nada depende solo
// del color: cada tarjeta lleva número, nombre y dibujo, y cada voto, el avatar y la forma de su jugador.
import { root, g, P, C, R, uid, starD } from '../core.js';
import { avatarEl } from '../avatars.js';
import { h, wait, calm } from './base.js';
import { shapeEl } from './piezas.js';
import { MAPS, loadMap, mapInfo, mapThumbEl } from './mapas/index.js';
import { VOTE_SECONDS, tallyVotes, drawHops, drawTimes } from './eleccion-reglas.js';

export * from './eleccion-reglas.js';

// ═════════════════════════ Textos ═════════════════════════
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** «Ana, Leo y Nora» («e» delante de i-). */
const andList = (names) => { if (names.length < 2) return names.join(''); const last = names[names.length - 1]; return `${names.slice(0, -1).join(', ')} ${/^h?i(?![aeou])/i.test(last) ? 'e' : 'y'} ${last}`; };
/** Con mayúscula la primera letra: para empezar una frase por el nombre de un mapa. */
const upper = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/**
 * El nombre de un mapa con su artículo, para meterlo en una frase: «el Sistema solar», «la Feria de Carnaval».
 * Usa `map.article` ('el' | 'la' | 'los' | 'las'), que cada mapa trae en sus datos; si el nombre ya empieza por artículo, lo deja.
 */
export function mapTitle(map) {
  const name = String(map?.name ?? '').trim();
  if (/^(el|la|los|las)\s/i.test(name)) return name.charAt(0).toLowerCase() + name.slice(1);
  return `${map?.article ?? 'el'} ${name}`;
}
/** [«el », <b>Sistema solar</b>]: lo mismo, con el nombre resaltado. */
function titleNodes(map) {
  const full = mapTitle(map), name = String(map.name).trim(), cut = full.length - name.length;
  return /^(el|la|los|las)\s/i.test(name) ? [h('b', { text: full })] : [full.slice(0, cut), h('b', { text: name })];
}

/**
 * Carga los mapas del registro (su módulo, su hoja de estilos y, con ellos, su miniatura) y devuelve su ficha, en el
 * orden del registro. Hay que esperarla antes de montar cualquier pieza de este módulo. Un mapa que no carga se deja
 * fuera (y el error sale por la consola): la elección sigue con los demás.
 * @param {string[]} [ids]  por defecto, todos los de MAPS
 * @returns {Promise<Array<{id:string, name:string, blurb:string, article:string}>>}
 */
export async function loadMaps(ids = MAPS.map((m) => m.id)) {
  const out = await Promise.all(ids.map(async (id) => {
    try { await loadMap(id); const { name, blurb, article } = mapInfo(id); return { id, name, blurb, article }; } catch (err) { console.error(err); return null; }
  }));
  return out.filter(Boolean);
}

// ═════════════════════════ Dibujos pequeños ═════════════════════════
const tick = (cls = 'tb-el-tick') => { const s = root('0 0 24 24', { cls }); s.appendChild(P('M5 12.5l4.6 4.6L19 7.6', null, { stroke: 'currentColor', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); return s; };
const INK = '#141038', LINE = { stroke: INK, 'stroke-width': 2.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
/** Icono de cada manera de elegir (64×64): tres tarjetas y un destello · una tarjeta con su marca y quienes votan · una tarjeta señalada. */
function wayIcon(kind) {
  const s = root('0 0 64 64', { cls: `tb-el-ico tb-el-ico--${kind}` }), card = (x, y, w, hh, fill, more) => R(x, y, w, hh, 4, fill, { ...LINE, ...more });
  const land = (x, y, w, hh) => P(`M${x + 3} ${y + hh - 4}q${w * 0.2} ${-hh * 0.6} ${w * 0.42} ${-hh * 0.22}t${w * 0.42} ${-hh * 0.3}`, null, { stroke: '#FFFFFF', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.85 });
  if (kind === 'sorteo') s.appendChild(g(null, [
    card(3, 30, 17, 22, '#5560D6'), card(44, 30, 17, 22, '#5560D6'),
    card(20, 22, 24, 30, '#FFD23F', { 'stroke-width': 3 }), P(starD(32, 37, 8.5, 4, 5), '#FFFBE0', { stroke: '#B36B00', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }),
    P(starD(32, 9, 7, 2.4, 4), '#FFFFFF'), P(starD(14, 18, 4.4, 1.5, 4), '#FFFFFF'), P(starD(51, 17, 4.4, 1.5, 4), '#FFFFFF'),
  ]));
  else if (kind === 'voto') s.appendChild(g(null, [
    card(12, 5, 40, 30, '#35C8F5'), land(12, 5, 40, 30),
    C(46, 30, 11, '#3DDC84', LINE), P('M40.5 30.5l4 4L52 26.5', null, { stroke: '#FFFFFF', 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    C(12, 51, 7, '#FF5B8A', LINE), C(29, 53, 7, '#FFC93C', LINE), P('M43 59v-9l7 4.6z', '#B58CFF', LINE),
  ]));
  else s.appendChild(g(null, [
    card(6, 22, 44, 34, '#B58CFF'), land(6, 22, 44, 34),
    P('M42 4c-8.6 0-14 6.2-14 13.4 0 9.6 14 22.6 14 22.6s14-13 14-22.6C56 10.2 50.6 4 42 4z', '#FFD23F', { ...LINE, 'stroke-width': 3 }), C(42, 17.5, 5.2, '#FFFBE0', { stroke: '#B36B00', 'stroke-width': 1.6 }),
  ]));
  return s;
}
/** Cielo de adorno de las escenas: unas pocas estrellas que parpadean (el alto contraste lo quita). */
const skyEl = () => h('div', { class: 'tb-el__sky', 'aria-hidden': 'true' }, Array.from({ length: 10 }, () => h('i')));
/** Chapa de un votante: su avatar con el aro de su color y la chapa de su forma (nunca solo el color). */
function voterChip(player, i) {
  const name = String(player?.name ?? '').trim() || '?';
  const chip = h('span', { class: 'tb-el-voter', 'data-i': i, title: name }, [h('span', { class: 'tb-el-voter__av' }, [avatarEl(player.avatar, { size: null }), shapeEl(player, { size: null })]), h('span', { class: 'tb-el-voter__n', text: name })]);
  chip.style.setProperty('--pc', player.color); chip.style.setProperty('--z', String(20 - i));
  return chip;
}
/** Destello al pararse la luz: unas chispas que salen de la tarjeta (se quitan solas). */
function sparkBurst(card) {
  if (calm()) return;
  const box = h('span', { class: 'tb-el-burst', 'aria-hidden': 'true' }, Array.from({ length: 10 }, (_, i) => { const s = h('i'); s.style.setProperty('--a', `${i * 36 + 8}deg`); s.style.setProperty('--d', `${(i % 3) * 40}ms`); return s; }));
  card.appendChild(box);
  setTimeout(() => box.remove(), 1200);
}

// ═════════════════════════ Tarjeta de un mapa ═════════════════════════
/**
 * Tarjeta de un mapa: número, miniatura, nombre y una línea. `tag`: 'button' (se vota o se elige), 'label' (lleva un
 * <input> dentro) o 'div' (solo se mira). Devuelve sus huecos para que cada escena ponga lo suyo.
 */
function cardEl(map, i, { tag = 'div', extra = [] } = {}) {
  const flag = h('span', { class: 'tb-el-card__flag' }, [tick(), h('span')]), blurb = h('span', { class: 'tb-el-card__blurb', id: uid(), text: map.blurb });
  const thumb = mapThumbEl(map.id, { size: null });
  thumb.setAttribute('aria-hidden', 'true'); thumb.removeAttribute('role'); thumb.removeAttribute('aria-label');      // de adorno: el nombre ya va escrito al lado
  const el = h(tag, { class: 'tb-el-card', 'data-mapa': map.id, type: tag === 'button' ? 'button' : null }, [
    h('span', { class: 'tb-el-card__pic' }, [thumb, h('b', { class: 'tb-el-card__n', 'aria-hidden': 'true', text: String(i + 1) })]),
    h('span', { class: 'tb-el-card__txt' }, [h('b', { class: 'tb-el-card__name', text: map.name }), blurb]),
    ...extra, flag,
  ]);
  const setFlag = (txt) => { flag.lastChild.textContent = txt ?? ''; el.classList.toggle('has-flag', !!txt); };
  return { el, map, blurb, setFlag };
}
/** Cuántos mapas hay, para los estilos: --n, data-n y, con 5 o más, data-many (tarjetas más recogidas). */
function sized(el, n) { el.style.setProperty('--n', n); el.dataset.n = n; el.toggleAttribute('data-many', n > 4); return el; }
/** La luz del sorteo: enciende una tarjeta cada vez, siguiendo `seq`, cada vez más despacio. Con «menos movimiento», nada. */
async function runHops(cards, seq, onHop) {
  if (calm()) return;
  const times = drawTimes(seq.length), scene = cards.get(seq[0]).el.closest('.tb-el');
  scene?.classList.add('is-drawing');      // mientras salta, las tarjetas sin luz se quedan a media luz: así se sigue con la vista
  for (let i = 0; i < seq.length; i++) {
    for (const [id, c] of cards) c.el.classList.toggle('is-lit', id === seq[i]);
    onHop?.(seq[i], i, seq.length);
    if (i < seq.length - 1) await wait(times[i]);
  }
  await wait(260);
  scene?.classList.remove('is-drawing');
}
/** Deja la tarjeta ganadora encendida («¡Elegido!») y apaga las demás. */
function crown(cards, winner, flagText = '¡Elegido!') {
  for (const [id, c] of cards) { c.el.classList.remove('is-lit', 'is-top'); c.el.classList.toggle('is-win', id === winner); c.el.classList.toggle('is-out', id !== winner); c.setFlag(id === winner ? flagText : null); }
  sparkBurst(cards.get(winner).el);
}

// ═════════════════════════ Armazón de una escena ═════════════════════════
/**
 * Armazón común de las escenas: cielo, cabecera con título y subtítulo, cuerpo, pie y una línea para el lector de
 * pantalla (say()). mount(host) la pone en pantalla (ocupa todo el host) y lleva el foco al título.
 * @returns {{el, head, main, foot, title, sub, setTitle(nodos, sub?), say(texto), mount(host), destroy()}}
 */
export function sceneShell(kind, { title = '', sub = '', label = 'Elegir mapa' } = {}) {
  const t = h('h1', { class: 'tb-el__t', tabindex: '-1' }), s = h('p', { class: 'tb-el__s' });
  const live = h('p', { class: 'tb-el__live', role: 'status', 'aria-live': 'polite' });
  const head = h('header', { class: 'tb-el__head' }, [h('div', { class: 'tb-el__titles' }, [t, s])]);
  const main = h('div', { class: 'tb-el__main' }), foot = h('footer', { class: 'tb-el__foot' });
  const el = h('section', { class: `tb-el tb-el--${kind}`, 'aria-label': label }, [skyEl(), h('div', { class: 'tb-el__in' }, [head, main, foot]), live]);
  let timer = 0, alive = true;
  const api = {
    el, head, main, foot, title: t, sub: s,
    get alive() { return alive; },
    setTitle(nodes, subText) { t.replaceChildren(...[].concat(nodes)); if (subText != null) { s.textContent = subText; s.hidden = !subText; } return api; },
    /** Lo dice el lector de pantalla (región viva, educada). */
    say(text) { clearTimeout(timer); live.textContent = ''; timer = setTimeout(() => { live.textContent = text; }, 80); return api; },
    mount(host) { host.replaceChildren(el); t.focus({ preventScroll: true }); return api; },
    destroy() { alive = false; clearTimeout(timer); el.remove(); },
  };
  return api.setTitle(title, sub);
}

// ═════════════════════════ 1 · «¿En qué mapa jugáis?» (para quien crea la sala) ═════════════════════════
const WAYS = {
  sorteo: { name: 'Sorteo', sub: 'La suerte elige el mapa' },
  voto: { name: 'Votación', sub: 'Cada jugador vota su favorito', subClass: 'Vota toda la clase' },
  fijo: { name: 'Elegir yo', sub: 'Tú decides el mapa' },
};
/**
 * La pieza de la pantalla de crear sala: «¿En qué mapa jugáis?» con tres maneras (Sorteo · Votación · Elegir yo) y,
 * debajo, las tarjetas de los mapas. Con «Elegir yo» se toca una; tocar una tarjeta en cualquier momento ya es
 * «Elegir yo». Son botones de opción de verdad (flechas, espacio y lector de pantalla).
 * @param {{maps:Array, modo?:'sorteo'|'voto'|'fijo', mapa?:string|null, clase?:boolean, title?:string|false, onChange?:Function}} o
 *   maps: lo que devuelve loadMaps() · clase: textos para el profe («Vota toda la clase») · onChange({ modo, mapa })
 * @returns {HTMLElement & { value:{modo:string, mapa:string|null}, set(v) }}   value.mapa solo cuenta con modo 'fijo'
 */
export function mapChoiceEl({ maps, modo = 'sorteo', mapa = null, clase = false, title = '¿En qué mapa jugáis?', onChange } = {}) {
  const key = uid(), st = { modo: WAYS[modo] ? modo : 'sorteo', mapa: maps.some((m) => m.id === mapa) ? mapa : null };
  let last = st.mapa ?? maps[0]?.id ?? null;      // el mapa que se propone al pasar a «Elegir yo»
  const cap = h('p', { class: 'tb-el-choice__cap', id: `${key}c`, role: 'status' });
  const ways = Object.entries(WAYS).map(([id, w]) => {
    const input = h('input', { type: 'radio', name: `${key}w`, value: id, class: 'tb-el-way__in' });
    input.addEventListener('change', () => { if (input.checked) set({ modo: id }, true); });
    return { id, input, el: h('label', { class: `tb-el-way tb-el-way--${id}` }, [input, h('span', { class: 'tb-el-way__face' }, [wayIcon(id), h('b', { class: 'tb-el-way__name', text: w.name }), h('span', { class: 'tb-el-way__sub', text: clase && w.subClass ? w.subClass : w.sub }), tick('tb-el-tick tb-el-way__tick')])]) };
  });
  const cards = maps.map((m, i) => {
    const input = h('input', { type: 'radio', name: `${key}m`, value: m.id, class: 'tb-el-card__in', 'aria-label': m.name });
    const c = cardEl(m, i, { tag: 'label', extra: [input, h('span', { class: 'tb-el-card__ring', 'aria-hidden': 'true' })] });
    input.setAttribute('aria-describedby', c.blurb.id);
    input.addEventListener('change', () => { if (input.checked) set({ modo: 'fijo', mapa: m.id }, true); });
    return { ...c, input };
  });
  const el = h('section', { class: 'tb-el-choice' }, [
    title ? h('h2', { class: 'tb-el-choice__t', id: `${key}t`, text: title }) : null,
    h('div', { class: 'tb-el-ways', role: 'radiogroup', 'aria-labelledby': title ? `${key}t` : null, 'aria-label': title ? null : 'Cómo se elige el mapa' }, ways.map((w) => w.el)),
    cap,
    h('div', { class: 'tb-el-choice__maps' }, [h('div', { class: 'tb-el-cards tb-el-cards--pick', role: 'radiogroup', 'aria-label': 'Mapas: toca uno para jugar en él', 'aria-describedby': `${key}c` }, cards.map((c) => c.el))]),
  ]);
  sized(el, maps.length);
  function paint() {
    for (const w of ways) { w.input.checked = w.id === st.modo; w.el.classList.toggle('is-on', w.id === st.modo); }
    for (const c of cards) { const on = st.modo === 'fijo' && c.map.id === st.mapa; c.input.checked = on; c.el.classList.toggle('is-mine', on); c.setFlag(on ? 'Elegido' : null); }
    el.dataset.modo = st.modo;
    const n = plural(maps.length, 'mapa', 'mapas'), picked = maps.find((m) => m.id === st.mapa);
    cap.textContent = st.modo === 'sorteo' ? `La suerte elegirá uno de estos ${n}.`
      : st.modo === 'voto' ? (clase ? `La clase votará entre estos ${n}. Gana el más votado.` : `Votaréis entre estos ${n}. Gana el más votado.`)
        : picked ? `Jugaréis en ${mapTitle(picked)}.` : 'Toca el mapa que quieras.';
  }
  function set(v, tell = false) {
    if (v.modo && WAYS[v.modo]) st.modo = v.modo;
    if (v.mapa !== undefined && (v.mapa == null || maps.some((m) => m.id === v.mapa))) st.mapa = v.mapa;
    if (st.modo === 'fijo') { st.mapa ??= last; last = st.mapa; } else st.mapa = null;
    paint();
    if (tell) onChange?.({ ...st });
    return el;
  }
  Object.defineProperty(el, 'value', { get: () => ({ ...st }) });
  el.set = (v) => set(v ?? {});
  return set({});
}

// ═════════════════════════ 2 · Votación ═════════════════════════
/**
 * Escena de VOTACIÓN, a pantalla completa. Tres vistas:
 *   'jugadores'  sala de 2 a 6: cada tarjeta enseña los avatares de quienes la han votado, y abajo, quién falta.
 *   'pizarra'    clase: nadie vota aquí; por cada mapa, un contador y una barra que crece, y cuántos faltan. No se ve
 *                el voto de nadie.
 *   'alumno'     el ordenador de cada alumno: toca su mapa y ve solo su voto; el recuento sale al cerrar.
 * La escena NO decide nada: enseña. Quien la usa le pasa los votos (setVote / setCounts), pone en marcha el reloj
 * (start) y, cuando toca, la cierra con el resultado (close), que ella cuenta: recuento, empate, sorteo entre los
 * empatados y mapa elegido.
 * @param {HTMLElement} host
 * @param {object} o
 *   maps: de loadMaps() · players: [{ name, avatar, color, shape }] (vista 'jugadores') · me: índice de quien vota en
 *   esta pantalla (null: solo mira) · total: cuántos pueden votar (por defecto, players.length) · seconds
 *   onVote(mapId): este jugador ha votado (o cambiado su voto) · onTimeUp(): se acabó el tiempo del reloj de la pantalla
 *   onEndNow(): alguien pulsó «Terminar ya» (solo sale si se pasa; en la pizarra es el botón del profe)
 * @returns {{el, setVote(i, mapId), setCounts(counts, voted, total?), setMine(mapId), start(seconds?), endIn(ms), left(),
 *            close(result, opts) → Promise<string>, destroy()}}
 */
export function mapVote(host, { maps, players = [], me = null, view = 'jugadores', total = players.length, seconds = VOTE_SECONDS, onVote, onTimeUp, onEndNow, endLabel = 'Terminar ya' } = {}) {
  const board = view === 'pizarra', faces = view === 'jugadores', ids = maps.map((m) => m.id);
  const sc = sceneShell(`voto tb-el--${view}`, {
    title: '¡Votad el mapa!', label: 'Votación del mapa',
    sub: board ? 'Cada uno vota en su ordenador. Gana el mapa más votado.' : 'Toca el mapa que más te guste. Puedes cambiar de idea hasta que acabe el tiempo.',
  });
  const life = new AbortController();
  // ── reloj: un número grande y una barra que se acorta; tranquilo (ni rojo ni parpadeos)
  const num = h('b', { class: 'tb-el-clock__n', text: String(seconds) }), unit = h('span', { class: 'tb-el-clock__u', text: 'segundos' }), fill = h('i');
  const clock = h('div', { class: 'tb-el-clock', role: 'timer', 'aria-label': 'Tiempo para votar' }, [h('span', { class: 'tb-el-clock__l', text: 'Quedan' }), num, unit, h('span', { class: 'tb-el-clock__bar', 'aria-hidden': 'true' }, [fill])]);
  sc.head.append(clock);
  // ── tarjetas
  const cards = new Map(), chips = new Map(), waiting = new Map();
  const grid = h('div', { class: 'tb-el-cards', role: board ? 'list' : 'group', 'aria-label': 'Mapas' });
  sized(sc.el, maps.length);
  maps.forEach((m, i) => {
    const cid = uid(), voters = h('span', { class: 'tb-el-card__votes' }), cnum = h('b', { text: '0' }), cunit = h('span', { text: 'votos' }), count = h('span', { class: 'tb-el-card__count', id: cid }, [cnum, ' ', cunit]), bar = h('i');
    const tally = h('span', { class: 'tb-el-card__tally' }, board ? [count, h('span', { class: 'tb-el-bar', 'aria-hidden': 'true' }, [bar])] : [faces ? voters : null, count]);
    const c = cardEl(m, i, { tag: board ? 'div' : 'button', extra: [tally] });
    if (board) { c.el.setAttribute('role', 'listitem'); c.el.setAttribute('aria-label', `${i + 1}: ${m.name}`); } else {
      c.el.setAttribute('aria-pressed', 'false'); c.el.setAttribute('aria-label', `${i + 1}: ${m.name}`); c.el.setAttribute('aria-describedby', cid);
      c.el.addEventListener('click', () => cast(m.id));
    }
    cards.set(m.id, { ...c, voters, cnum, cunit, bar });
    grid.appendChild(c.el);
  });
  sc.main.append(grid);
  // ── pie: cuántos han votado y quién falta
  const status = h('p', { class: 'tb-el-status' }), pending = h('div', { class: 'tb-el-pending' }), allBar = h('i');
  const endBtn = onEndNow ? h('button', { type: 'button', class: 'btn btn--secondary tb-el-end', onclick: () => { if (open) onEndNow(); } }, [h('span', { class: 'btn__face' }, [h('span', { class: 'btn__label', text: endLabel })])]) : null;
  sc.foot.append(h('div', { class: 'tb-el-count' }, [status, board ? h('span', { class: 'tb-el-bar tb-el-bar--all', 'aria-hidden': 'true' }, [allBar]) : null, faces ? pending : null]), ...(endBtn ? [endBtn] : []));
  if (faces) players.forEach((p, i) => { const chip = voterChip(p, i); waiting.set(i, chip); pending.appendChild(chip); });

  const votes = new Map();      // vista 'jugadores': índice del jugador → mapa
  let counts = Object.fromEntries(ids.map((id) => [id, 0])), voted = 0, mine = null, open = true, everyone = false;
  const nameOf = (id) => maps.find((m) => m.id === id);
  function paint() {
    for (const [id, c] of cards) {
      const n = counts[id] ?? 0;
      c.cnum.textContent = String(n); c.cunit.textContent = n === 1 ? 'voto' : 'votos';
      if (board) c.bar.style.setProperty('--f', total ? (n / total).toFixed(3) : 0);
      c.el.classList.toggle('is-mine', open && id === mine);
      if (open) { c.setFlag(id === mine ? 'Tu voto' : null); if (!board) c.el.setAttribute('aria-pressed', String(id === mine)); }
    }
    const left = Math.max(0, total - voted), all = total > 0 && left === 0;
    if (view === 'alumno' && open) status.textContent = mine ? `Has votado por ${mapTitle(nameOf(mine))}. Puedes cambiar hasta que acabe el tiempo.` : 'Todavía no has votado: toca un mapa.';
    else if (!open) status.textContent = voted ? `Han votado ${voted} de ${total}.` : 'No ha votado nadie.';
    else status.textContent = all ? `¡Ya habéis votado todos! (${total} de ${total})` : `Han votado ${voted} de ${total}${board ? ` · ${left === 1 ? 'Falta 1' : `Faltan ${left}`}` : ''}`;
    if (board) allBar.style.setProperty('--f', total ? (voted / total).toFixed(3) : 0);
    if (faces) {
      for (const [i, chip] of waiting) chip.hidden = votes.has(i);
      pending.dataset.label = all ? '' : left === 1 ? 'Falta por votar:' : 'Faltan por votar:'; pending.classList.toggle('is-empty', all);
    }
    if (all && !everyone && open) sc.say('Ya habéis votado todos.');
    everyone = all;
  }
  /** Este jugador vota (o cambia su voto). Tocar el mismo mapa otra vez no lo quita: un toque doble no deja sin voto. */
  function cast(id) {
    if (!open || !cards.has(id) || id === mine) return;
    mine = id;
    if (faces && me != null) api.setVote(me, id); else paint();
    sc.say(`Has votado por ${mapTitle(nameOf(id))}.`);
    onVote?.(id);
  }
  // del 1 al 9: votar con el teclado sin buscar la tarjeta (además de Tab e Intro)
  if (!board) document.addEventListener('keydown', (ev) => { const n = +ev.key; if (open && n >= 1 && n <= maps.length && !ev.ctrlKey && !ev.altKey && !ev.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target?.tagName ?? '')) { cast(ids[n - 1]); cards.get(ids[n - 1]).el.focus({ preventScroll: true }); } }, { signal: life.signal });

  // ── el reloj de la pantalla (lo que manda es lo que diga quien usa la escena: aquí solo se enseña)
  let deadline = 0, span = seconds * 1000, ticker = 0, shown = null, warned = false;
  const now = () => performance.now();
  function paintClock() {
    const left = Math.max(0, deadline - now()), s = Math.ceil(left / 1000);
    if (s !== shown) {
      shown = s; num.textContent = String(s); unit.textContent = s === 1 ? 'segundo' : 'segundos'; clock.classList.toggle('is-ending', s <= 5);
      if (calm()) fill.style.setProperty('--f', (s * 1000 / span).toFixed(3));
      if (s === 5 && !warned && span > 7000) { warned = true; sc.say('Quedan 5 segundos.'); }
    }
    if (!calm()) fill.style.setProperty('--f', (left / span).toFixed(3));
    if (left <= 0) { clearInterval(ticker); ticker = 0; if (open) onTimeUp?.(); }
  }

  const api = {
    el: sc.el, scene: sc,
    get open() { return open; }, get mine() { return mine; },
    /** Vista 'jugadores': el jugador `i` vota `mapId` (null: retira su voto). Su avatar salta a esa tarjeta. */
    setVote(i, mapId) {
      if (!faces || !players[i] || votes.get(i) === (mapId ?? undefined)) return api;
      chips.get(i)?.remove();
      if (mapId == null || !cards.has(mapId)) votes.delete(i);
      else {
        votes.set(i, mapId);
        const chip = chips.get(i) ?? voterChip(players[i], i), box = cards.get(mapId).voters;
        chips.set(i, chip);
        box.insertBefore(chip, [...box.children].find((x) => +x.dataset.i > i) ?? null);
        if (i !== me && open) sc.say(`${players[i].name} vota por ${mapTitle(nameOf(mapId))}.`);
      }
      if (i === me) mine = mapId ?? null;
      const t = tallyVotes(ids, votes); counts = t.counts; voted = t.voted;
      for (const [id, c] of cards) c.voters.toggleAttribute('data-few', counts[id] <= 3);      // con pocos votos caben los nombres
      paint();
      return api;
    },
    /** Vistas 'pizarra' y 'alumno': los totales por mapa (sin saber quién votó qué), cuántos han votado y de cuántos. */
    setCounts(c, v, tot = total) { counts = { ...counts, ...c }; voted = v ?? Object.values(counts).reduce((a, b) => a + b, 0); total = tot; paint(); return api; },
    /** El voto de esta pantalla, cuando lo confirma otro (el servidor). */
    setMine(mapId) { mine = cards.has(mapId) ? mapId : null; paint(); return api; },
    /** Arranca la cuenta atrás visible. */
    start(sec = seconds) { span = sec * 1000; deadline = now() + span; shown = null; clearInterval(ticker); ticker = setInterval(paintClock, 200); paintClock(); return api; },
    /** Acorta la cuenta atrás (por ejemplo, cuando ya han votado todos). */
    endIn(ms) { if (ticker && deadline - now() > ms) { deadline = now() + ms; paintClock(); } return api; },
    /** Milisegundos que quedan en el reloj de la pantalla. */
    left: () => Math.max(0, deadline - now()),
    /**
     * Cierra la votación y la cuenta: recuento → (si hay empate, «¡Empate! Lo decide la suerte» y la luz salta SOLO
     * entre los empatados) → mapa elegido. Se cumple con el id del mapa cuando ha terminado de contarlo.
     * @param {{counts, voted, leaders:string[], tie:boolean, nobody:boolean, drawn:boolean, winner:string}} result  resolveVote()
     * @param {{hops?:string[], onHop?:Function, hold?:'recuento'|'empate'|'elegido'|null}} o  hold: se queda quieta ahí (capturas)
     */
    async close(result, { hops, onHop, hold = null } = {}) {
      if (!open) return result.winner;
      open = false; clearInterval(ticker); ticker = 0;
      sc.el.classList.add('is-closed'); clock.hidden = true; if (endBtn) endBtn.hidden = true;
      counts = { ...result.counts }; voted = result.voted;
      paint();
      for (const [, c] of cards) { c.setFlag(null); if (!board) { c.el.setAttribute('aria-disabled', 'true'); c.el.removeAttribute('aria-pressed'); } }
      const win = nameOf(result.winner), slow = calm() ? 0.75 : 1, stay = () => new Promise(() => {});
      const tied = result.leaders.map((id) => mapTitle(nameOf(id)));
      sc.title.focus({ preventScroll: true });
      if (!result.drawn) {
        for (const [id, c] of cards) { c.el.classList.toggle('is-top', id === result.winner); c.el.classList.toggle('is-out', id !== result.winner); }
        cards.get(result.winner).setFlag('El más votado');
        sc.setTitle(['¡Gana ', ...titleNodes(win), '!'], `Con ${plural(result.max, 'voto', 'votos')} de ${result.voted}.`);
        sc.say(`Recuento: gana ${mapTitle(win)} con ${plural(result.max, 'voto', 'votos')} de ${result.voted}.`);
        if (hold === 'recuento' || hold === 'elegido') return stay();
        await wait(2000 * slow);
        if (sc.alive) sparkBurst(cards.get(result.winner).el);
        await wait(700 * slow);
        return result.winner;
      }
      // empate (o nadie ha votado): se sortea solo entre los empatados; los demás quedan fuera
      for (const [id, c] of cards) { const inn = result.leaders.includes(id); c.el.classList.toggle('is-top', inn); c.el.classList.toggle('is-out', !inn); c.setFlag(inn ? (result.nobody ? 'Entra en el sorteo' : 'Empate') : null); }
      if (result.nobody) { sc.setTitle('Nadie ha votado. ¡Lo decide la suerte!', 'Se sortea entre todos los mapas.'); sc.say('Nadie ha votado. Lo decide la suerte: se sortea entre todos los mapas.'); }
      else { sc.setTitle('¡Empate! Lo decide la suerte', `${upper(andList(tied))} empatan a ${plural(result.max, 'voto', 'votos')}. Se sortea solo entre ellos.`); sc.say(`¡Empate! Lo decide la suerte. ${upper(andList(tied))} empatan a ${plural(result.max, 'voto', 'votos')}.`); }
      if (hold === 'recuento' || hold === 'empate') return stay();
      await wait(2400 * slow);
      if (!sc.alive) return result.winner;
      const among = new Map([...cards].filter(([id]) => result.leaders.includes(id)));
      for (const [, c] of among) { c.setFlag(null); c.el.classList.remove('is-top'); }      // el marco dorado, solo para la que tenga la luz
      await runHops(among, hops ?? drawHops(result.leaders, result.winner), onHop);
      if (!sc.alive) return result.winner;
      crown(cards, result.winner);
      sc.setTitle(['¡Ha salido ', ...titleNodes(win), '!'], result.nobody ? 'Lo ha decidido la suerte.' : 'La suerte ha deshecho el empate.');
      sc.say(`Ha salido ${mapTitle(win)}.`);
      if (hold === 'elegido') return stay();
      await wait(1700 * slow);
      return result.winner;
    },
    destroy() { open = false; clearInterval(ticker); life.abort(); sc.destroy(); },
  };
  paint();
  sc.mount(host);
  return api;
}

// ═════════════════════════ 3 · Sorteo ═════════════════════════
/**
 * Escena de SORTEO: las tarjetas en fila y una luz dorada que salta de una a otra, cada vez más despacio, hasta
 * pararse en `winner` (unos 3 s). Con «menos movimiento» el resultado sale directamente. No es una ruleta ni gira nada.
 * El ganador se decide antes (resolveChoice / pickMap): esto solo es el espectáculo.
 * @param {HTMLElement} host
 * @param {{maps:Array, winner:string, among?:string[], hops?:string[], onHop?:Function, hold?:'luz'|'elegido'|null}} o
 *   among: entre cuáles se sortea (por defecto, todos) · hops: los saltos (drawHops) · onHop(id, i, n): para el sonido
 * @returns {Promise<string>}  el id del mapa, cuando la luz se ha parado y se ha visto
 */
export async function mapDraw(host, { maps, winner, among = maps.map((m) => m.id), hops, onHop, hold = null } = {}) {
  const sc = sceneShell('sorteo', { title: '¡Sorteo de mapa!', sub: calm() ? 'La suerte elige el mapa.' : 'La luz salta de mapa en mapa. ¿Dónde se parará?', label: 'Sorteo del mapa' });
  const cards = new Map(), grid = h('div', { class: 'tb-el-cards', role: 'list', 'aria-label': 'Mapas' });
  sized(sc.el, maps.length);
  maps.forEach((m, i) => { const c = cardEl(m, i); c.el.setAttribute('role', 'listitem'); c.el.classList.toggle('is-out', !among.includes(m.id)); cards.set(m.id, c); grid.appendChild(c.el); });
  sc.main.append(grid);
  sc.mount(host);
  const win = maps.find((m) => m.id === winner), stay = () => new Promise(() => {});
  await wait(calm() ? 500 : 700);
  if (!sc.alive) return winner;
  const pool = new Map([...cards].filter(([id]) => among.includes(id))), seq = hops ?? drawHops(among, winner);
  if (hold === 'luz') { sc.el.classList.add('is-drawing'); cards.get(seq[Math.max(0, seq.length - 4)])?.el.classList.add('is-lit'); return stay(); }
  await runHops(pool, seq, onHop);
  if (!sc.alive) return winner;
  crown(cards, winner);
  sc.setTitle(['¡Ha salido ', ...titleNodes(win), '!'], 'Lo ha decidido la suerte.');
  sc.say(`Sorteo: ha salido ${mapTitle(win)}.`);
  if (hold === 'elegido') return stay();
  await wait(calm() ? 1500 : 1700);
  return winner;
}

// ═════════════════════════ 4 · El mapa elegido ═════════════════════════
const HOW = { sorteo: 'Ha salido en el sorteo', voto: 'Ha ganado la votación', empate: 'Empate en la votación: lo ha decidido la suerte', nadie: 'Nadie votó: lo ha decidido la suerte', fijo: 'Mapa elegido' };
/**
 * Presentación del mapa elegido, antes de pasar al tablero: su miniatura en grande, «¡Viajáis por el Sistema solar!»,
 * su línea y el botón de empezar. Se cumple al pulsar el botón (o sola, pasados `auto` ms).
 * @param {HTMLElement} host
 * @param {{map:object, how?:'sorteo'|'voto'|'empate'|'nadie'|'fijo', kick?:string, button?:string|false, auto?:number, hold?:boolean}} o
 *   map: una ficha de loadMaps() · how: cómo ha salido (cambia el rótulo de arriba) · button: texto del botón (false: sin
 *   botón, para quien solo espera) · auto: ms para seguir sola (0: espera al botón)
 * @returns {Promise<void>}
 */
export function mapReveal(host, { map, how = 'fijo', kick = HOW[how] ?? HOW.fijo, button = '¡Empezar el viaje!', auto = 0, hold = false } = {}) {
  return new Promise((res) => {
    const sc = sceneShell('elegido', { label: 'Mapa elegido' });
    let done = false, timer = 0;
    const end = async () => { if (done) return; done = true; clearTimeout(timer); sc.el.classList.add('is-out'); await wait(calm() ? 0 : 240); res(); };
    const go = button ? h('button', { type: 'button', class: 'btn btn--primary btn--lg tb-el-go', onclick: end }, [h('span', { class: 'btn__face' }, [h('span', { class: 'btn__label', text: button })])]) : null;
    sc.setTitle(['¡Viajáis por ', ...titleNodes(map), '!'], map.blurb);
    sc.head.prepend(h('p', { class: 'tb-el-kick', text: kick }));
    sc.main.append(h('div', { class: 'tb-el-hero' }, [
      h('span', { class: 'tb-el-hero__glow', 'aria-hidden': 'true' }),
      h('span', { class: 'tb-el-hero__pic' }, [mapThumbEl(map.id, { size: null, title: `Así es ${mapTitle(map)}` })]),
      h('span', { class: 'tb-el-hero__stars', 'aria-hidden': 'true' }, Array.from({ length: 6 }, () => h('i'))),
    ]));
    if (go) sc.foot.append(go); else sc.foot.append(h('p', { class: 'tb-el-status', text: 'El viaje empieza enseguida…' }));
    sc.mount(host);
    sc.say(`${kick}. Viajáis por ${mapTitle(map)}.`);
    if (hold) return;
    go?.focus({ preventScroll: true });
    if (auto) timer = setTimeout(end, auto);
  });
}
