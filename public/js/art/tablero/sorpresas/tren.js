// TriviGalaxia · «El Gran Viaje» · SORPRESA: el tren (circuito de juguete). Interfaz: ./index.js.
//
// «Cada dos rondas, el tren recorre la vía encendida y lleva a cada uno a su próxima estación.» (cuántas: RULES.train.every). Todo eso está a la vista desde antes: la vía encendida
// (bombillas) y la apagada (en sombra), la palanca hacia la encendida, el tren en su andén con el cartel de cuándo sale y, en la ronda en que sale, un billete sobre quien
// va a viajar y su camino de puntos hasta la estación. A quién lleva y a dónde lo deciden trainRides() y moveTrain() (shared/tablero/mecanicas.js); aquí solo se dibuja.
//
// La locomotora se ve de lado: en vez de girar como un coche de carreras, se inclina un poco con la vía y se da la vuelta en la punta de cada lazo.
// Con «menos movimiento» el tren y las fichas aparecen en su sitio, un aro dice dónde ha bajado cada una y lo cuentan el cartel y tell().
import * as M from '../../../../../shared/tablero/mecanicas.js';      // entero, y no por nombres: una pestaña abierta con las reglas de antes se queda sin tren, no sin partida
import { g, C, R, f, stroke } from '../../core.js';
import { RAD, tr, poly, h } from '../base.js';
import { bodyR } from '../reglas.js';
import { SEATS, TILT, rail, siding, saleSign, wagon, wink, lever, ticket, route, leverWords, trips, listOf, stopName, ridesText, ridesEl, explainEl } from './tren-piezas.js';
import { scene, lerp, ease, hopFrames, still, ghost, haloOf, bubble } from './escena.js';

export { leverEl, ridesEl, ridesText, explainEl, TRAIN_RULE } from './tren-piezas.js';
export const css = '/css/tablero-sorpresas.css';
/** Para quien elige vía en una ronda en la que no sale el tren: cuándo sale y las estaciones de cada vía. Si sale en esta, null: se dice a quién se lleva. */
export function leverWait(spec, round) {
  const at = M.trainRound(round);
  return at === round ? null : { text: `El tren sale en la ronda ${at}.`, stops: Object.fromEntries(M.LEVERS.map((lever) => [lever, listOf(M.trainPath(lever).map((id) => spec.cells[id]).filter((c) => c.kind === 'station').map(stopName))])) };
}
const HUB = 0, LOBE = 15, SIZE = 0.84, LEAN = 0.42;      // SIZE: la locomotora, respecto a la del rincón · LEAN: cuánto se inclina con la vía
/** Cuánto dura cada cosa del viaje, en ms. Si `ms` no da para tanto, todo va más deprisa por igual; si sobra, se queda más rato el cartel. */
const T = { silbato: 1150, paso: 210, libre: 120, sube: 300, baja: 460, vuelve: 420, cartel: 2300, vacio: { silbato: 350, vuelta: 1250, guino: 950 } };
/** El andén de cada vía, dentro de su lazo y junto a su estación: el centro de la locomotora, hacia dónde mira y el poste del cartel (mapa apaisado y de pie). */
const YARD = {
  false: { izquierda: { x: 252, y: 412, side: -1, sign: 372 }, derecha: { x: 1260, y: 412, side: 1, sign: 1140 } },
  true: { izquierda: { x: 316, y: 340, side: -1, sign: 398 }, derecha: { x: 320, y: 1196, side: -1, sign: 350 } },
};

// ═════════════════════════ La vía: un punto cada tanto camino ═════════════════════════
/** at(s): el punto de la vía a `s` de la salida (0 y `half` son el cruce), con su dirección. */
function railOf(L) {
  const pts = L.track, cum = [0], k = L.k;
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum.at(-1), half = 2 * L.cells[8].s, fit = total / (2 * half);
  const at = (s) => {
    const d = Math.min(total, Math.max(0, s * fit)); let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
    const u = (d - cum[lo]) / (cum[hi] - cum[lo] || 1), p = pts[lo], q = pts[hi], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return { x: lerp(p[0], q[0], u), y: lerp(p[1], q[1], u), dx: (q[0] - p[0]) / len, dy: (q[1] - p[1]) / len };
  };
  /** A un lado de la vía: `off` hacia dentro del lazo (o hacia fuera, si es negativo). */
  const beside = (s, off) => { const p = at(s), sg = (s < half ? 1 : -1) * (L.vertical ? -1 : 1); return [p.x - p.dy * off * sg, p.y + p.dx * off * sg]; };
  /** El tramo de una casilla a la siguiente: [desde, hasta]. */
  const step = (from, to) => { const base = (to > LOBE || from > LOBE ? half : 0); return [from === HUB ? base : L.cells[from].s, to === HUB ? base + half : L.cells[to].s]; };
  /** El recorrido por esas casillas, con lo que queda detrás de la primera (para el vagón): along(d), con d = 0 en la primera. */
  const route = (cells) => {
    const back = []; for (let id = cells[0], need = 260 * k; need > 0;) { const prev = id === 1 || id === LOBE + 1 ? HUB : id - 1, s = step(prev, id); back.unshift(s); need -= s[1] - s[0]; id = prev; }
    // hacia dónde mira en cada casilla (siempre a un lado u otro, nunca de canto): si cambia, se da la vuelta a mitad de camino
    const segs = [...back, ...cells.slice(1).map((id, i) => step(cells[i], id))], face = (q) => (at(Math.max(0, q - 20 * k)).dx < 0 ? -1 : 1), faces = segs.map(([p, q]) => [face(p), face(q)]), lens = segs.map(([p, q]) => q - p), before = lens.slice(0, back.length).reduce((x, y) => x + y, 0), stops = [0];
    lens.slice(back.length).forEach((x) => stops.push(stops.at(-1) + x));
    return { stops, along(d) { let r = d + before; for (let i = 0; i < segs.length; i++) { if (r <= lens[i] || i === segs.length - 1) { const u = Math.min(1, Math.max(0, (Math.max(0, r) / lens[i] - 0.3) / 0.4)); return { ...at(segs[i][0] + Math.max(0, r)), side: lerp(faces[i][0], faces[i][1], u * u * (3 - 2 * u)) }; } r -= lens[i]; } return at(0); } };
  };
  /** Lo que se pinta de un lado: `band`, la madera con el hueco de sus casillas (para la sombra), y `edges`, los dos bordes sin pisar estaciones, planetas, puerta ni cruce. */
  const look = (side) => {
    const s0 = side === 'izquierda' ? half : 0, wide = L.r.cell + 11 * k, hub = L.cells[HUB], cells = L.cells.filter((c) => c.id !== HUB && c.lobe === (side === 'izquierda' ? 1 : 0)), pads = cells.filter((c) => c.kind === 'station');
    const near = (x, y, o, r) => Math.hypot(x - o.x, y - o.y) < r, taken = (x, y) => near(x, y, hub, 108 * k) || near(x, y, L.cells[L.star], 134 * k) || pads.some((c) => near(x, y, c, c.r + 24 * k) || near(x, y, c.planet, bodyR(c.pack, c.planet.size) + 10 * k)) || (side === 'izquierda' && near(x, y, L.door, 56 * k));
    const runs = (off, bad) => { const out = [[]]; for (let s = s0; s <= s0 + half; s += 9 * k) { const [x, y] = beside(s, off); if (bad(x, y)) { if (out.at(-1).length) out.push([]); } else out.at(-1).push([x, y]); } return out.filter((r) => r.length > 2); };
    const middle = []; let run = null;
    for (let s = s0; s <= s0 + half; s += 9 * k) { const p = at(s); if (near(p.x, p.y, hub, 74 * k) || pads.some((c) => near(p.x, p.y, c, c.r + 16 * k))) run = null; else { if (!run) middle.push(run = []); run.push(s); } }
    const holes = cells.filter((c) => c.kind !== 'station').map((c) => { const r = c.r + 2 * k, lip = 9 * k; return `M${f(c.x - r)} ${f(c.y)}a${f(r)} ${f(r)} 0 0 1 ${f(2 * r)} 0v${f(lip)}a${f(r)} ${f(r)} 0 0 1 ${f(-2 * r)} 0Z`; });
    return { band: middle.map((ss) => poly([...ss.map((s) => beside(s, wide - 5 * k)), ...ss.toReversed().map((s) => beside(s, 5 * k - wide))], true)).join('') + holes.join(''), edges: [...runs(wide + 3 * k, taken), ...runs(-wide - 3 * k, taken)].map((r) => poly(r)).join('') };
  };
  /** El camino de puntos por dentro del lazo, de `from` a la estación `to`; `joins`: otras casillas que se unen a él. */
  const lane = (from, to, lever, joins) => {
    const loop = M.trainPath(lever), i0 = loop.indexOf(from), way = [from], off = L.r.cell + 32 * k, hub = L.cells[HUB], end = L.cells[to], pts = [];
    for (let i = i0; way.at(-1) !== to; i++) way.push(loop[(i + 1) % loop.length]);
    const clear = (p) => Math.hypot(p[0] - hub.x, p[1] - hub.y) > off * 1.35 && Math.hypot(p[0] - end.x, p[1] - end.y) > end.r + 34 * k;
    for (let i = 1; i < way.length; i++) { const [a, b] = step(way[i - 1], way[i]); for (let s = a; s < b; s += 12 * k) { const p = beside(s, off); if (clear(p)) pts.push(p); } }
    const last = pts.at(-1) ?? [L.cells[from].x, L.cells[from].y], an = Math.atan2(end.y - last[1], end.x - last[0]), tip = [end.x - Math.cos(an) * (end.r + 26 * k), end.y - Math.sin(an) * (end.r + 26 * k)];
    const far = (p) => Math.hypot(p[0] - hub.x, p[1] - hub.y), stub = (id) => { const c = L.cells[id]; return [[c.x, c.y], id === HUB ? pts.reduce((a, b) => (far(b) < far(a) ? b : a), tip) : beside(c.s, off)]; };
    return { pts: [...stub(from).slice(0, 1), ...pts, tip], stubs: joins.map(stub) };
  };
  return { route, look, lane };
}

export function mount(board, o) {
  const { base } = o, k = base.k, K = board.paints.top, s = scene(), way = railOf(base), ghosted = ghost(board, K), hub = base.cells[HUB], host = o.stage ?? board.parentElement;
  let { trip, players, played = players.length, sides = null } = o, last = false, side = trip.train.lever, halos = [], extras = [], routes = new Map(), tickets = new Map(), cards = [], said = '';

  // ───── lo que hay en el mapa ─────
  const layer = (cls, kids) => { const n = g({ class: cls }, kids); board.layers.marks.append(n); return n; };
  const vias = M.LEVERS.map((x) => layer(null, [rail(x, way.look(x), k)]).firstChild);
  // el foco: mientras el tren da la vuelta, la otra mitad del mapa se queda en penumbra
  const { W, H } = base, half = base.vertical ? [27, H / 2, W - 54, H / 2 - 27] : [W / 2, 27, W / 2 - 27, H - 54];
  const shade = Object.fromEntries(M.LEVERS.map((x) => [x, layer('tb-sor-foco', [g({ transform: x === 'izquierda' ? null : `rotate(180 ${W / 2} ${H / 2})` }, [R(...half, 17, K.memo(`foco${base.vertical}`, () => K.d.lin([[0, '#0A0830', 0], [0.3, '#0A0830', 0.62], [1, '#0A0830', 0.72]], 0, 0, base.vertical ? 0 : 1, base.vertical ? 1 : 0)))])])]));
  const yards = YARD[!!base.vertical], signs = layer('tb-sor-anden');
  signs.append(...M.LEVERS.map((x) => g({ transform: tr(yards[x].x - yards[x].side * 46 * k, yards[x].y + 34 * k, k) }, siding())));
  const signAt = g(); signs.append(signAt);
  const car = wagon(K), riders = g(), lid = wink(), chug = g({ class: 'tb-sor-chug' }, [board.loose.loco, lid]), size = `scale(${f(SIZE * k * 100) / 100})`;
  const engine = g({ class: 'tb-sor-loco' }, [g({ transform: size }, [chug])]), coach = g({ class: 'tb-sor-wagon' }, [g({ transform: size }, car.back), riders, g({ transform: size }, car.front)]);
  const convoy = g({ class: 'tb-sor-train', role: 'img' }, [engine, coach]);
  board.layers.ride.appendChild(convoy);
  const GAP = 95 * k, up = 15 * k;      // del centro de la locomotora al del vagón · cuánto se levantan de la vía para que se apoyen las ruedas
  const css2 = (p) => `translate(${f(p.x)}px, ${f(p.y)}px) scale(${f(p.side * 100) / 100}, 1) rotate(${f(p.lean)}deg)`;
  const parked = (x = side) => { const y = yards[x]; return { loco: { x: y.x, y: y.y, side: y.side, lean: 0 }, car: { x: y.x - y.side * GAP, y: y.y, side: y.side, lean: 0 } }; };
  /** Dónde van la locomotora y el vagón a `d` del principio del recorrido. */
  const pose = (r, d) => { const one = (q) => { const p = r.along(q); return { x: p.x, y: p.y - up, side: p.side, lean: Math.asin(Math.max(-1, Math.min(1, p.dy))) / RAD * LEAN }; }; return { loco: one(d), car: one(d - GAP) }; };
  // el vagón no se da la vuelta (es igual por los dos lados y lleva gente): solo se inclina
  const carCss = (p) => `translate(${f(p.x)}px, ${f(p.y)}px) rotate(${f(p.lean * Math.sign(p.side))}deg)`;
  const stand = (p) => { engine.style.transform = css2(p.loco); coach.style.transform = carCss(p.car); };
  /** El tren salta de un sitio a otro (del andén a la vía, o de un andén al otro). */
  const jump = (a, b, high, ms) => {
    const mid = (p, q, u) => ({ x: lerp(p.x, q.x, u), y: lerp(p.y, q.y, u) - high * 4 * u * (1 - u), side: u < 0.5 ? p.side : q.side, lean: lerp(p.lean, q.lean, u) }), us = Array.from({ length: 15 }, (_, i) => i / 14), opt = { duration: ms, easing: 'ease-in-out' };
    return Promise.all([s.to(engine, us.map((u) => ({ transform: css2(mid(a.loco, b.loco, u)) })), opt), s.to(coach, us.map((u) => ({ transform: carCss(mid(a.car, b.car, u)) })), opt)]);
  };

  // la palanca, en el hueco que dejan los dos lazos junto al cruce
  const stick = lever(K), spot = base.vertical ? { x: hub.x + 166 * k, y: hub.y } : { x: hub.x + 24 * k, y: hub.y + 196 * k };
  layer(null, [g({ transform: `translate(${f(spot.x)} ${f(spot.y)})${base.vertical ? ' rotate(90)' : ''} scale(${f((base.vertical ? 0.95 : 1.2) * k * 100) / 100})` }, [stick.node])]);
  const box = (x, y, w, up_, down) => ({ x0: x - w * k, y0: y - up_ * k, x1: x + w * k, y1: y + down * k });
  function light(to) {
    side = to;
    vias.forEach((n, i) => n.classList.toggle('is-on', M.LEVERS[i] === side));
    stick.arm.style.transform = `rotate(${TILT[side]}deg)`; for (const x of M.LEVERS) stick.node.classList.toggle(`is-${x}`, x === side);
    board.avoid = [box(spot.x, spot.y, 84, 80, 48), box(yards[side].x - yards[side].side * 46 * k, yards[side].y, 110, 112, 46)];      // lo que no debe tapar el número que hace falta
    stand(parked());
  }
  const cellsNow = () => players.map((p, i) => board.tokenAt(i)?.cell ?? p.cell);
  /** ¿Sale al acabar esta ronda? */
  const leaves = () => !last && M.trainRound(trip.round) === trip.round;
  /** Cuándo sale: en qué ronda o, si es en esta, los turnos que faltan. */
  function countdown() {
    const at = M.trainRound(trip.round), left = players.filter((p, i) => i >= played && !p.away && !p.gone).length, [top, big] = last ? ['El tren', 'Ya no sale'] : !leaves() ? ['Sale en la', `ronda ${at}`] : left ? [left === 1 ? 'Falta' : 'Sale en', left === 1 ? '1 turno' : `${left} turnos`] : ['Todos listos', '¡Ya sale!'], y = yards[side], now = `${big}${side}`;
    convoy.setAttribute('aria-label', last ? 'El tren ya no sale: es la última ronda' : !leaves() ? `El tren sale en la ronda ${at}` : left ? `El tren sale en ${left === 1 ? '1 turno' : `${left} turnos`}` : 'El tren va a salir');
    if (now === said) return;
    said = now; signAt.replaceChildren(g({ transform: tr(y.sign, y.y - 16 * k, k) }, [saleSign(K, top, big)]));
  }
  /** Ya ha salido: el cartel se quita hasta que empiece la ronda siguiente (update). */
  const signOff = () => { said = ''; signAt.replaceChildren(); };
  const clearRoutes = () => { routes.forEach((n) => n.remove()); routes.clear(); };
  const dropTicket = (i) => { tickets.get(i)?.node.remove(); tickets.delete(i); board.tokenAt(i)?.node.removeAttribute('aria-description'); };
  /** Los billetes y los caminos: a quién se llevará el tren y a dónde. */
  function announce(list) {
    const loop = M.trainPath(side), rides = list.filter((m) => loop.includes(m.from) && loop.includes(m.to));
    for (const [i, t] of [...tickets]) if (!t.node.isConnected || !rides.some((m) => m.player === i && m.to === t.to)) dropTicket(i);
    for (const { player, to } of rides) {
      const t = board.tokenAt(player); if (!t || tickets.has(player)) continue;
      const cell = base.cells[to], node = g({ transform: 'translate(0 -136)' }, [ticket(K, cell)]);
      t.node.append(node); t.node.setAttribute('aria-description', `Tiene billete de tren a ${stopName(cell)}`); tickets.set(player, { node, to });
    }
    clearRoutes();
    for (const { to, who } of trips(rides)) {
      const far = (id) => (loop.indexOf(to) - loop.indexOf(id) + loop.length) % loop.length, cells = [...new Set(who.map((i) => rides.find((m) => m.player === i).from))].sort((a, b) => far(b) - far(a)), { pts, stubs } = way.lane(cells[0], to, side, cells.slice(1));
      const node = route(pts, stubs, k); board.layers.marks.appendChild(node); routes.set(to, node);
    }
  }
  /** Lo que pasaría si saliera ahora, con quien ya ha jugado. Mientras alguien elige vía, lo que ha contado el servidor (`sides`): esa persona puede estar de paso, en un remolino o un cometa. */
  const expected = (cells = cellsNow()) => (!leaves() ? [] : sides ? sides[side] : M.trainRides(base, players.map((p, i) => ({ ...p, cell: cells[i] })), side, played));
  const tidy = () => { for (const n of [...halos, ...extras, ...cards]) n.remove(); halos = []; extras = []; cards = []; };
  const extra = (to, node) => { extras.push(node); to.appendChild(node); return node; };
  /** Un cartel de la página, encima del mapa: la explicación (en el centro) o a quién ha llevado (sobre la vía apagada, que no hace falta mirar). */
  const card = (cls, kids) => { const n = h('div', { class: `tb-sor-cartel tb-sor-cartel--${cls} ${base.vertical ? 'es-de-pie' : ''}`, 'aria-hidden': 'true', style: `--cuarto:${Math.round(board.offsetWidth / 4)}px` }, kids); cards.push(n); host.append(n); return n; };
  const arrivals = (rides) => card(side, rides.length ? ridesEl(base, players, rides) : [h('b', { text: '¡Nadie a bordo!' })]);
  const pop = (n, ms = 260) => s.to(n, [{ opacity: 0, scale: '.7' }, { opacity: 1, scale: '1.04', offset: 0.7 }, { opacity: 1, scale: '1' }], { duration: ms, easing: 'ease-out' });
  const explain = (ms, quiet) => { const me = players[o.you] ?? players[0]; return card('explica', [explainEl({ pack: base.cells[M.TRAIN_HOME.izquierda].pack, player: me, vertical: base.vertical, ms, still: quiet, move: (...a) => s.to(...a) })]); };

  // ───── lo que se mueve ─────
  const puff = (time, p, j) => s.later(time, () => {
    const at = p(), c = extra(board.layers.air, g({ transform: tr(at.x + at.side * 22 * k, at.y - 42 * k) }, [C(0, 0, (11 + j % 3 * 3) * k, '#FFFFFF', stroke('#C9D0FF', 2.4))]));
    s.to(c.firstChild, [{ transform: 'translate(0, 0) scale(.4)', opacity: 0.95 }, { transform: `translate(${f(-at.side * 26 * k)}px, ${f(-46 * k)}px) scale(1.7)`, opacity: 0 }], { duration: 760, easing: 'ease-out' });
  });
  const say = (str, p) => { const b = extra(board.layers.air, g({ transform: tr(p.x + p.side * 20 * k, p.y - 66 * k, k) }, [bubble(str, { size: 30, side: p.x < W / 2 ? 0.45 : -0.45 })])); s.to(b.firstChild, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 240, easing: 'ease-out' }); return b; };
  const rattle = (ms) => s.to(chug, [{ transform: 'translateY(0)' }, { transform: 'translateY(-3.4px)' }, { transform: 'translateY(0)' }], { duration: 170, iterations: Math.max(1, Math.floor(ms / 170)) });
  /** El silbato: la locomotora se encabrita y echa humo; la otra mitad del mapa se apaga y el tren salta a la vía. */
  async function whistle(ms, first) {
    const p = parked().loco, b = say('¡Chu, chuuu!', p);
    o.sound?.('silbato');
    s.to(shade[side], [{ opacity: 0 }, { opacity: 1 }], { duration: ms * 0.6 });
    s.to(chug, [0, -9, 3, -7, 2, 0].map((a) => ({ transform: `translateY(${a ? -5 : 0}px) rotate(${a}deg)` })), { duration: ms * 0.62, easing: 'ease-in-out' });
    [0, 0.14, 0.28, 0.42].forEach((u, j) => puff(ms * u, () => p, j));
    await s.at(ms * 0.64); b.remove(); signOff();
    await jump(parked(), first, 46 * k, ms * 0.35);
  }
  /** El viaje, cada cosa a su tiempo: silbato, vuelta entera (suben al pasar y bajan en su estación), y el cartel de a quién ha llevado. */
  function ride(event, ms) {
    const on = event.moves, cells = cellsNow(), after = cells.map((c, i) => on.find((m) => m.player === i)?.to ?? c), all = [M.TRAIN_HOME[side], ...event.path], explains = event.first ? ms * 0.38 : 0;
    const end = () => { tidy(); clearRoutes(); for (const i of [...tickets.keys()]) dropTicket(i); stand(parked()); board.land(after); };
    return s.run(ms, async () => {
      const t0 = performance.now();
      if (explains) { const c = explain(explains, false); await pop(c); await s.at(explains - 260 - 200); await s.to(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 }); c.remove(); }
      const r = way.route(all), left = (ms - explains) * 0.97;
      if (!on.length) return empty(r, all, left);
      const spots = board.spotsAt(after), before = board.spotsAt(cells), many = (list) => new Set(list).size;
      const stopOf = (m) => all.indexOf(m.to, 1), upAt = (m) => all.indexOf(m.from), firstUp = Math.min(...on.map(upAt)), lastDown = Math.max(...on.map(stopOf)), upsAt = (i) => on.filter((m) => upAt(m) === i), downsAt = (i) => on.filter((m) => stopOf(m) === i);
      // sin nadie que lleve o que vaya a subir, va ligero
      const pace = (i) => (i > firstUp && i <= lastDown ? T.paso : T.libre), natural = T.silbato + all.reduce((x, _, i) => x + (i ? pace(i) : 0), 0) + many(on.map(upAt)) * T.sube + many(on.map(stopOf)) * T.baja, back = (all.length - 1 - lastDown) * T.libre; let z = Math.min(1, left / (natural + Math.max(T.cartel - back, T.vuelve)));      // back: lo que tarda en volver ya vacío, con el cartel puesto
      await whistle(T.silbato * z, pose(r, 0));
      // en un ordenador lento todo empieza más tarde: lo que falta va más deprisa, para que dé tiempo a leer el cartel
      z = Math.min(z, Math.max(z * 0.6, (ms * 0.97 - (performance.now() - t0) - Math.max(T.cartel - back, T.vuelve) * z) / (natural - T.silbato)));
      const rest = (i) => (upsAt(i).length ? T.sube : 0) * z + (downsAt(i).length ? T.baja : 0) * z, keys = [];
      let t = 0; all.forEach((_, i) => { if (i) t += pace(i) * z; keys.push({ arrive: t, leave: t += rest(i) }); });
      const total = keys.at(-1).leave, soft = (u) => u * u * (2 - u);
      const where = (time) => {
        for (let i = 0; i < keys.length; i++) {
          if (time <= keys[i].leave) return r.stops[i];
          const n = keys[i + 1]; if (!n) break;
          if (time < n.arrive) { let u = (time - keys[i].leave) / (n.arrive - keys[i].leave); if (!i || rest(i)) u = soft(u); else if (i + 1 === keys.length - 1 || rest(i + 1)) u = 1 - soft(1 - u); return lerp(r.stops[i], r.stops[i + 1], u); }
        }
        return r.stops.at(-1);
      };
      const n = Math.max(2, Math.round(total / 40)), poses = Array.from({ length: n + 1 }, (_, i) => pose(r, where(total * i / n))), opt = { duration: total, easing: 'linear' };
      s.to(engine, poses.map((p) => ({ transform: css2(p.loco) })), opt); s.to(coach, poses.map((p) => ({ transform: carCss(p.car) })), opt); rattle(total);
      all.forEach((_, i) => { if (i && i % 2 === 0) puff(keys[i].arrive, () => pose(r, r.stops[i]).loco, i); });
      // cada cual va hasta la estación siguiente: quienes van a la vez en el vagón bajan siempre en la misma
      const seat = (m) => { const mates = on.filter((q) => q.to === m.to), [x, y, sc] = SEATS[Math.min(6, mates.length)][mates.indexOf(m)]; return { x: x * k, y: y * k, sc: sc * k }; };
      for (const m of on) {
        const at = keys[upAt(m)].arrive, off = keys[stopOf(m)], j = upsAt(upAt(m)).indexOf(m), dj = downsAt(stopOf(m)).indexOf(m);
        s.later(at + j * 50, () => {      // sube de un salto; el billete se queda en la taquilla
          const w = pose(r, where(at)).car, a = before[m.player], tk = board.tokenAt(m.player); if (!tk) return;
          dropTicket(m.player); board.lift(m.player, riders);
          s.to(tk.node, hopFrames({ x: a.x - w.x, y: a.y - w.y, sc: a.sc }, seat(m), 80 * k), { duration: Math.max(260, T.sube * z), easing: 'linear' });
        });
        s.later(off.arrive + 30 + dj * 60, () => {      // y baja en su estación
          const w = pose(r, r.stops[stopOf(m)]).car, q = spots[m.player], tk = board.tokenAt(m.player); if (!tk) return;
          if (!dj) { board.burst(m.to); routes.get(m.to)?.remove(); }
          s.to(tk.node, hopFrames(seat(m), { x: q.x - w.x, y: q.y - w.y, sc: q.sc }, 92 * k), { duration: Math.max(280, T.baja * z - 70 - dj * 60), easing: 'linear' }).then(() => { board.layers.ride.appendChild(tk.node); s.to(tk.node, hopFrames(q, q, 0, { n: 1 }), { duration: 1 }); }, () => {});
        });
      }
      // las que ya estaban en esas casillas se apretujan o se ensanchan
      players.forEach((_, i) => { const a = before[i], b = spots[i], tk = board.tokenAt(i); if (!tk || !a || !b || on.some((m) => m.player === i) || (a.x === b.x && a.y === b.y && a.sc === b.sc)) return; s.later(keys[lastDown].arrive, () => s.to(tk.node, hopFrames(a, b, 0, { n: 1 }), { duration: 240, easing: 'ease-in-out' })); });
      s.later(keys[lastDown].leave, () => { pop(arrivals(on)); });
      await s.at(total);
      await jump(pose(r, r.stops.at(-1)), parked(), 46 * k, T.vuelve * z);
      await s.to(shade[side], [{ opacity: 1 }, { opacity: 0 }], { duration: 200 });
      await s.at(ms);                       // el cartel se queda hasta que se acaba el tiempo
    }, end);
  }
  /** Sin nadie en la vía: una vuelta a toda prisa y un guiño. */
  async function empty(r, all, left) {
    const V = T.vacio, z = Math.min(1, left / (V.silbato + V.vuelta + V.guino)), n = 40, len = r.stops.at(-1), from = parked(), poses = Array.from({ length: n + 1 }, (_, i) => pose(r, len * ease(i / n)));
    for (let j = 0; j < 3; j++) puff(j * 90, () => from.loco, j);
    signOff(); o.sound?.('silbato');
    await jump(from, poses[0], 40 * k, V.silbato * z);
    const ms = V.vuelta * z; rattle(ms); for (let j = 1; j < 7; j++) puff(ms * j / 7, () => poses[Math.round(n * j / 7)].loco, j);
    await Promise.all([s.to(engine, poses.map((p) => ({ transform: css2(p.loco) })), { duration: ms }), s.to(coach, poses.map((p) => ({ transform: carCss(p.car) })), { duration: ms })]);
    await jump(poses.at(-1), from, 40 * k, V.guino * z * 0.28);
    say('¡Nadie a bordo!', from.loco);
    s.to(lid, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.62 }, { opacity: 0, offset: 0.75 }, { opacity: 0 }], { duration: V.guino * z * 0.7 });
    s.to(chug, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-7deg)', offset: 0.25 }, { transform: 'rotate(0deg)' }], { duration: V.guino * z * 0.5, easing: 'ease-in-out' });
    await s.at(V.guino * z * 0.7);
  }
  /** La palanca cae hacia el otro lado, la vía se enciende y el tren salta a su andén. */
  function pull(event, ms) {
    const was = side, from = parked(was), to = parked(event.lever), end = () => { light(event.lever); countdown(); announce(expected()); };
    if (was === event.lever) { end(); return Promise.resolve(); }      // quien la ha elegido ya la ve encendida, de mirar el botón: no se le vuelve atrás
    clearRoutes(); for (const i of [...tickets.keys()]) dropTicket(i);
    return s.run(ms, async () => {
      await s.to(stick.arm, [{ transform: `rotate(${TILT[was]}deg)` }, { transform: `rotate(${TILT[event.lever] * 1.25}deg)`, offset: 0.7 }, { transform: `rotate(${TILT[event.lever]}deg)` }], { duration: ms * 0.34, easing: 'ease-in-out' });
      light(event.lever); countdown();
      await jump(from, to, 210 * k, ms * 0.5);
    }, end);
  }

  const api = {
    spec: () => base,
    update(next) {
      s.finish(); tidy(); ghosted.hide();
      ({ trip = trip, players = players, played = players.length, sides = null, last = false } = next ?? {});
      light(trip.train.lever); countdown(); announce(expected(players.map((p) => p.cell)));
    },
    /** Quien decide mira un lado (o ninguno): el mapa enseña esa vía encendida y a quién se llevaría. */
    aim(to) { if (s.busy) return; light(to ?? trip.train.lever); countdown(); announce(expected()); },
    preview(cell) {
      const me = players[o.you], at = cell == null || !me ? null : M.restsAt(base, cell), to = at === null || !leaves() ? null : M.trainStop(base, me, side, at);
      if (to === null) { ghosted.hide(); return null; }
      const { pts } = way.lane(at, to, side, []), loop = M.trainPath(side), hops = [at]; while (hops.at(-1) !== to) hops.push(loop[(loop.indexOf(hops.at(-1)) + 1) % loop.length]);
      // seguro del todo solo si nadie más puede mover la palanca antes de que salga (quien mira, si pasa por el cruce, la elige)
      const sure = !players.some((p, i) => i > o.you && !p.away && !p.gone);
      ghosted.show(base, board.tokenAt(o.you).player, to, poly(pts), board.spotsAt(cellsNow().map((c, i) => (i === o.you ? to : c)))[o.you]);
      return { cell: to, text: `El tren te llevará a ${stopName(base.cells[to])}${sure ? '' : ', si no cambia la vía'}`, sure };
    },
    play(event, { ms }) {
      if (event.t !== 'tren' && event.t !== 'palanca') return Promise.resolve();
      s.finish(); tidy(); ghosted.hide();
      if (event.t === 'palanca') trip = { ...trip, train: { ...trip.train, lever: event.lever } }; else { light(trip.train.lever); countdown(); }
      if (!still(o)) return event.t === 'tren' ? ride(event, ms) : pull(event, ms);
      if (event.t === 'palanca') { light(event.lever); countdown(); announce(expected()); return Promise.resolve(); }
      const after = cellsNow().map((c, i) => event.moves.find((m) => m.player === i)?.to ?? c), end = () => { tidy(); announce([]); board.land(after); };
      return s.run(ms, async () => {
        const reads = event.first ? ms * 0.38 : 0;
        if (reads) { const c = explain(reads, true); await s.at(reads); c.remove(); }
        o.sound?.('silbato'); signOff(); announce([]); board.land(after);
        halos = trips(event.moves).map(({ to }) => haloOf(base.cells[to], k)); board.layers.marks.append(...halos);
        arrivals(event.moves);
        await s.at(ms);
      }, end);
    },
    tell(event) {
      if (event.t === 'palanca') return `${leverWords(event.lever, base.vertical)}.`;
      return event.moves.length ? `El tren ha llevado a ${listOf(trips(event.moves).map(({ to, who }) => `${listOf(who.map((i) => players[i].name))} a ${stopName(base.cells[to])}`))}.` : 'El tren da la vuelta vacío.';
    },
    finish: () => s.finish(),
    pause: (on) => s.pause(on),
    destroy() { board.avoid = []; s.finish(); tidy(); ghosted.hide(); clearRoutes(); for (const i of [...tickets.keys()]) dropTicket(i); board.layers.marks.replaceChildren(); convoy.remove(); },
  };
  light(side); countdown(); announce(expected());
  return api;
}
