// TriviGalaxia — EL MAPA DE JUEGOS · los mundos, la nave y el viaje (docs/MAPA-JUEGOS.md). Aquí no se sabe nada de sesiones ni de avisos: entra una lista y sale un mapa.
//
//   const mapa = GameMap({ onOpen(id), onStar(id, on), say(texto) });
//   mapa.set([{ id, name, line, fresh, starred, ribbon }], { at: 'trivia' })     `ribbon`: lleva la cinta del profe; `at`: dónde está aparcada la nave
//   mapa.dim((id) => bool)          los que no pasan el filtro se apagan (null: todos encendidos)
//   await mapa.fly('classics')      la nave va hasta allí (sin mundo, ya ha llegado). false si ya iba a otro. Un clic o una tecla la hacen llegar ya
//   await mapa.surprise(ids)        baila de mundo en mundo y dice cuál ha tocado
//   mapa.rest()                     ha llegado y no se ha cambiado de pantalla (un corte, algo que no se abre): se puede volver a elegir
//   mapa.worlds() · mapa.focus(id)  los botones de los mundos, para moverse con el teclado
//   mapa.destroy()

import { h, reducedMotion } from '/js/core/dom.js';
import { P } from '/js/art/core.js';
import { draw, worldOf } from '/js/art/mapa/mundos.js';
import { ART, placeWorlds } from './sitios.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const STAR = 'M15 2.5L18.8 10.7L27.7 11.7L21.1 17.8L22.9 26.6L15 22.2L7.1 26.6L8.9 17.8L2.3 11.7L11.2 10.7Z';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export function GameMap({ onOpen, onStar, say }) {
  const sky = s('svg', { class: 'mj-rutas', 'aria-hidden': 'true' }), list = h('ol.mj-mundos');
  const tilt = h('span.mj-nave__vuela', h('span.mj-nave__quieta')), ship = h('div.mj-nave', { aria: { hidden: 'true' }, hidden: true }, tilt);
  const canvas = h('div.mj-lienzo', sky, list, ship), el = h('div.mj-mapa', { role: 'group', aria: { label: 'Mapa de juegos' } }, canvas);
  const cells = new Map();                       // id → { li, go, star, … }
  let games = [], at = null, layout = null, spots = {}, trip = null, passes = null;
  draw(tilt.firstChild, 'nave').then((there) => { ship.classList.toggle('hay', there); });

  /* ---------- pintar ---------- */
  function Cell(id) {
    const look = worldOf(id), art = h('span.mj-mundo__arte'), name = h('b'), line = h('span.mj-rotulo__frase'), fresh = h('em.mj-nuevo', 'Nuevo'), ribbon = h('span.mj-cinta', h('i'), h('span'));
    const go = h('button.mj-mundo__ir', { type: 'button', tabindex: -1, dataset: { focusKey: `juego-${id}` }, 'on:click': () => onOpen(id) },
      art, h('span.mj-mundo__pie', h('span.mj-rotulo', fresh, name, line), ribbon));
    const star = h('button.mj-estrella', { type: 'button', tabindex: -1, 'on:click': () => onStar(id, star.getAttribute('aria-pressed') !== 'true') });
    star.append(s('svg', { viewBox: '0 0 30 30', 'aria-hidden': 'true' })); star.firstChild.append(P(STAR));
    const li = h('li.mj-mundo', { dataset: { id }, style: { '--borde': look.edge, '--fondo': look.fill, '--canto': look.lip } }, go, star);
    draw(art, id); draw(ribbon.firstChild, 'ico-profe');
    go.addEventListener('focus', () => seal(id));
    return { li, go, star, name, line, fresh, ribbon };
  }
  function set(next, { at: where = at } = {}) {
    const same = next.length === games.length && next.every(({ id }, i) => id === games[i].id), hadRibbon = games.some((g) => g.ribbon);
    const first = !games.length;
    games = next;
    for (const [id, cell] of cells) if (!games.some((g) => g.id === id)) { cell.li.remove(); cells.delete(id); }
    games.forEach((g, i) => {
      if (!cells.has(g.id)) cells.set(g.id, Cell(g.id));
      const c = cells.get(g.id);
      if (list.children[i] !== c.li) list.insertBefore(c.li, list.children[i] ?? null);
      c.name.textContent = g.name; c.line.textContent = g.line;
      c.fresh.hidden = !g.fresh; c.ribbon.hidden = !g.ribbon;
      c.li.classList.toggle('es-hoy', !!g.ribbon);
      c.go.setAttribute('aria-label', [g.name, g.line, g.fresh && 'Nuevo', g.ribbon && 'Hoy jugamos a esto'].filter(Boolean).join('. '));
      c.star.setAttribute('aria-pressed', String(!!g.starred)); c.star.setAttribute('aria-label', `${g.name}: favorito`); c.star.title = g.starred ? 'Quitar de favoritos' : 'Guardar en favoritos';
    });
    if (where !== at && !trip) at = where;
    if (!games.some((g) => g.id === sealed)) seal(games.some((g) => g.id === at) ? at : games[0]?.id);
    if (first || !same || hadRibbon !== games.some((g) => g.ribbon)) place(); else if (!trip) park();
  }
  /** Con el tabulador se entra en un solo mundo, el último en el que se estuvo; de uno a otro se va con las flechas. */
  let sealed = null;
  function seal(id) {
    sealed = id;
    for (const [other, c] of cells) c.go.tabIndex = c.star.tabIndex = other === id ? 0 : -1;
  }

  /* ---------- cada mundo en su sitio ---------- */
  function place() {
    let W = canvas.clientWidth; const H = el.clientHeight;
    if (!W || !H || !games.length) return;
    const k = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, ribbon = games.some((g) => g.ribbon);
    layout = placeWorlds(games.length, W, H, { k: Math.max(1, k), ribbon });
    el.classList.toggle('corre', layout.scroll);
    if (layout.scroll) W = canvas.clientWidth, layout = placeWorlds(games.length, W, H, { k: Math.max(1, k), ribbon });
    const { size, foot, height, big } = layout, cell = W / Math.min(games.length, Math.ceil(games.length / layout.rows));
    el.classList.toggle('es-grande', big);
    for (const c of cells.values()) c.ribbon.lastChild.textContent = big ? 'Hoy jugamos a esto' : '¡Hoy toca!';
    canvas.style.height = `${height}px`;
    for (const [name, value] of Object.entries({ '--lado': size, '--pie': foot, '--celda': Math.min(W - 8, layout.rows === 1 ? cell * 1.12 : cell * 0.97), '--nave': Math.min(116, Math.max(58, size * 0.42)) })) canvas.style.setProperty(name, `${Math.round(value)}px`);
    spots = {};
    games.forEach(({ id }, i) => {
      const { x, y } = layout.spots[i];
      cells.get(id).li.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      spots[id] = { x: x + size / 2, y: y + size * 0.46, right: x + size * 1.32 < W };
    });
    paths(W, height, size);
    park();
  }
  /** Una nebulosa detrás de cada mundo, con su color, y el camino de puntos que los une. */
  function paths(W, H, size) {
    sky.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const defs = s('defs', {}), clouds = [], roads = [];
    games.forEach(({ id }, i) => {
      const a = spots[id], glow = s('radialGradient', { id: `mj-n-${id}` });
      for (const [offset, opacity] of [[0, 0.52], [0.45, 0.24], [1, 0]]) glow.append(s('stop', { offset, 'stop-color': worldOf(id).edge, 'stop-opacity': opacity }));
      defs.append(glow); clouds.push(s('circle', { cx: a.x, cy: a.y, r: size * 0.98, fill: `url(#mj-n-${id})` }));
      const b = spots[games[i + 1]?.id];
      if (b) roads.push(s('path', { d: `M${a.x} ${a.y}Q${(a.x + b.x) / 2 - (b.y - a.y) * 0.16} ${(a.y + b.y) / 2 + (b.x - a.x) * 0.1} ${b.x} ${b.y}`, class: 'mj-camino' }));
    });
    sky.replaceChildren(defs, ...clouds, ...roads);
  }

  /* ---------- la nave ---------- */
  /** Aparca al costado del mundo, sin tapar su nombre ni su estrella. */
  function dock(id) {
    const p = spots[id], w = Math.min(116, Math.max(58, layout.size * 0.42)), side = p.right ? 1 : -1;
    return { x: p.x + side * layout.size * 0.5 - w / 2, y: Math.max(0, p.y + layout.size * (side > 0 ? 0.1 : layout.big ? -0.36 : 0.2) - w * 0.36), side };
  }
  function park() {
    ship.hidden = !spots[at];
    if (ship.hidden) return;
    const d = dock(at);
    ship.style.transform = `translate(${d.x}px, ${d.y}px)`; tilt.style.transform = `scaleX(${d.side})`;
  }
  async function fly(id) {
    if (trip) return false;
    if (!spots[id]) { trip = { id }; return true; }      // el profe lo ha apagado y ahí sigue su partida: no hay adónde volar, pero se entra
    const mine = trip = { id }, cell = cells.get(id).li;
    cell.classList.add('es-destino');
    const from = spots[at] ? dock(at) : null, to = dock(id), far = from ? Math.hypot(from.x - to.x, from.y - to.y) : 0;
    if (from && at !== id && far > 4 && !reducedMotion()) {
      if (layout.scroll) cell.scrollIntoView({ block: 'nearest' });
      const cx = (from.x + to.x) / 2, cy = Math.min(from.y, to.y) - 30 - far * 0.1, way = to.x >= from.x ? 1 : -1, steps = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, u = 1 - t, x = u * u * from.x + 2 * u * t * cx + t * t * to.x, y = u * u * from.y + 2 * u * t * cy + t * t * to.y;
        const dx = 2 * u * (cx - from.x) + 2 * t * (to.x - cx), dy = 2 * u * (cy - from.y) + 2 * t * (to.y - cy);
        const lean = Math.max(-38, Math.min(38, Math.atan2(dy, Math.abs(dx) + 40) * 57.3)) * Math.sin(Math.PI * t);
        steps.push({ transform: `translate(${x}px, ${y}px) rotate(${lean * way}deg)` });
      }
      tilt.style.transform = `scaleX(${way})`; ship.classList.add('vuela');
      mine.flight = ship.animate(steps, { duration: Math.min(700, 340 + far * 0.4), easing: 'cubic-bezier(.45,.05,.35,1)' });
      await mine.flight.finished.catch(() => {});
      ship.classList.remove('vuela');
    }
    if (trip !== mine) return false;
    at = id; park();
    return true;
  }
  /** El viaje no hace esperar a nadie: con cualquier clic o tecla, la nave ya ha llegado. */
  function skip(ev) {
    if (!trip?.flight || trip.flight.playState !== 'running' || ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(ev.key)) return;
    ev.preventDefault(); ev.stopPropagation();
    if (ev.repeat) return;
    swallow = ev.type === 'pointerdown';       // ese clic era para llegar ya: no abre lo que haya debajo
    trip.flight.finish();
  }
  let swallow = false;
  const click = (ev) => { if (swallow) { swallow = false; ev.preventDefault(); ev.stopPropagation(); } };
  const LISTEN = [['pointerdown', skip], ['keydown', skip], ['click', click]];
  for (const [type, fn] of LISTEN) addEventListener(type, fn, true);

  let dancing = false;
  async function surprise(ids) {
    if (dancing || trip || !ids.length) return null;
    const others = ids.length > 1 ? ids.filter((id) => id !== at) : ids, pick = others[Math.floor(Math.random() * others.length)];
    if (reducedMotion()) return pick;
    dancing = true;
    const round = [...ids].filter((id) => id !== pick).sort(() => Math.random() - 0.5).slice(0, 3).concat(pick);
    for (const id of round) {
      const { classList } = cells.get(id)?.li ?? h('i');
      classList.add('salta'); await wait(id === pick ? 240 : 120); classList.remove('salta');
    }
    dancing = false;
    return el.isConnected ? pick : null;
  }

  let frame = 0;
  const watch = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); });
  watch.observe(el);
  return {
    el, set, fly, surprise, place,
    dim(test) {
      passes = test;
      for (const [id, c] of cells) c.li.classList.toggle('es-gris', !!passes && !passes(id));
      const on = games.filter(({ id }) => !passes || passes(id));
      if (passes) say(`${on.length} ${on.length === 1 ? 'juego' : 'juegos'}: ${on.map((g) => g.name).join(', ')}`);
    },
    worlds: () => games.map(({ id }) => cells.get(id).go),
    focus: (id) => cells.get(id)?.go.focus(),
    hop(id) { const { star } = cells.get(id) ?? {}; if (star && !reducedMotion()) star.firstChild.animate([{ transform: 'none' }, { transform: 'scale(1.6) rotate(24deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' }); },
    rest() { cells.get(trip?.id)?.li.classList.remove('es-destino'); trip = null; },
    get busy() { return !!trip; },
    destroy() { watch.disconnect(); cancelAnimationFrame(frame); for (const [type, fn] of LISTEN) removeEventListener(type, fn, true); },
  };
}
