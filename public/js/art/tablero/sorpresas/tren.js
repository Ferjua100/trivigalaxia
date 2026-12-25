// TriviGalaxia · «El Gran Viaje» · SORPRESA: el tren (circuito de juguete). Interfaz: ./index.js.
//
// La locomotora del mapa, con un vagón, da vueltas por la vía. Están a la vista desde antes: las tres casillas por las que va a pasar, un billete
// sobre la ficha a la que va a recoger y la palanca del cruce, con la flecha que dice por qué lazo irá. A quien no recoge lo despeina al pasar.
// Quién sube, por dónde va y dónde baja lo deciden moveTrain() y trainForecast() (shared/tablero/mecanicas.js); aquí solo se dibuja.
//
// La locomotora se ve de lado: en vez de girar como un coche de carreras, se inclina un poco con la vía y se da la vuelta en la punta de cada lazo.
// Con «menos movimiento» el tren y las fichas aparecen en su sitio, un aro dice dónde ha bajado cada una y lo cuenta tell().
import { trainAhead, trainForecast, moveTrain } from '../../../../../shared/tablero/mecanicas.js';
import { ANIM } from '../../../../../shared/tablero/online.js';
import { g, P, C, f, stroke } from '../../core.js';
import { RAD, tr, nest, poly } from '../base.js';
import { avatarUse } from '../piezas.js';
import { shortName } from '../reglas.js';
import { SEATS, TILT, wagon, lever, ticket, mark, messy, leverWords } from './tren-dibujos.js';
import { scene, lerp, put, hopFrames, still, ghost, haloOf, bubble } from './escena.js';

export { leverEl } from './tren-dibujos.js';
export const css = '/css/tablero-sorpresas.css';
const HUB = 0, LOBE = 15, LAST = 30, SIZE = 0.84, LEAN = 0.42;      // SIZE: la locomotora, respecto a la del rincón · LEAN: cuánto se inclina con la vía

// ═════════════════════════ La vía: un punto cada tanto camino ═════════════════════════
/** at(s): el punto de la vía a `s` de la salida (0 y `half` son el cruce), con su dirección. */
function railOf(L) {
  const pts = L.track, cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum.at(-1), half = 2 * L.cells[8].s, fit = total / (2 * half);
  const at = (s) => {
    const d = Math.min(total, Math.max(0, s * fit)); let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
    const u = (d - cum[lo]) / (cum[hi] - cum[lo] || 1), p = pts[lo], q = pts[hi], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return { x: lerp(p[0], q[0], u), y: lerp(p[1], q[1], u), dx: (q[0] - p[0]) / len, dy: (q[1] - p[1]) / len };
  };
  /** El tramo de una casilla a la siguiente: [desde, hasta]. */
  const step = (from, to) => { const base = (to > LOBE || from > LOBE ? half : 0); return [from === HUB ? base : L.cells[from].s, to === HUB ? base + half : L.cells[to].s]; };
  /** El recorrido por esas casillas, con lo que queda detrás de la primera (para el vagón): along(d), con d = 0 en la primera. */
  const route = (cells) => {
    const back = []; for (let id = cells[0], need = 260 * L.k; need > 0;) { const prev = id === HUB ? LOBE : id === 1 || id === LOBE + 1 ? HUB : id - 1, s = step(prev, id); back.unshift(s); need -= s[1] - s[0]; id = prev; }
    // hacia dónde mira en cada casilla (siempre a un lado u otro, nunca de canto): si cambia, se da la vuelta a mitad de camino
    const segs = [...back, ...cells.slice(1).map((id, i) => step(cells[i], id))], face = (q) => (at(Math.max(0, q - 20 * L.k)).dx < 0 ? -1 : 1), faces = segs.map(([p, q]) => [face(p), face(q)]), lens = segs.map(([p, q]) => q - p), before = lens.slice(0, back.length).reduce((x, y) => x + y, 0), stops = [0];
    lens.slice(back.length).forEach((x) => stops.push(stops.at(-1) + x));
    return { stops, along(d) { let r = d + before; for (let i = 0; i < segs.length; i++) { if (r <= lens[i] || i === segs.length - 1) { const u = Math.min(1, Math.max(0, (Math.max(0, r) / lens[i] - 0.3) / 0.4)); return { ...at(segs[i][0] + Math.max(0, r)), side: lerp(faces[i][0], faces[i][1], u * u * (3 - 2 * u)) }; } r -= lens[i]; } return at(0); } };
  };
  return { route };
}

export function mount(board, o) {
  const { base } = o, k = base.k, K = board.paints.top, s = scene(), rail = railOf(base), ghosted = ghost(board, K), hub = base.cells[HUB];
  let { trip, players } = o, round = trip.round, last = false, train = { ...trip.train }, route = rail.route([train.at]), halos = [], extras = [], tickets = new Map();

  // ───── lo que hay en el mapa ─────
  const car = wagon(K), riders = g(), chug = g({ class: 'tb-sor-chug' }, board.loose.loco), size = `scale(${f(SIZE * k * 100) / 100})`;
  const engine = g({ class: 'tb-sor-loco' }, [g({ transform: size }, [chug])]), coach = g({ class: 'tb-sor-wagon' }, [g({ transform: size }, car.back), riders, g({ transform: size }, car.front)]);
  const convoy = g({ class: 'tb-sor-train', role: 'img', 'aria-label': 'El tren' }, [engine, coach]);
  board.layers.ride.appendChild(convoy);
  const GAP = 95 * k, up = 15 * k;      // del centro de la locomotora al del vagón · cuánto se levantan de la vía para que se apoyen las ruedas
  const pose = (d, wag) => {
    const p = route.along(wag ? d - GAP : d), side = p.side, lean = Math.asin(Math.max(-1, Math.min(1, p.dy))) / RAD * LEAN;
    return { x: p.x, y: p.y - up, side, lean, turn: wag ? lean * side : lean };
  };
  const eframe = (d) => { const p = pose(d); return `translate(${f(p.x)}px, ${f(p.y)}px) scale(${f(p.side * 100) / 100}, 1) rotate(${f(p.lean)}deg)`; };
  const wframe = (d) => { const p = pose(d, true); return `translate(${f(p.x)}px, ${f(p.y)}px) rotate(${f(p.turn)}deg)`; };
  const park = () => { engine.style.transform = eframe(0); coach.style.transform = wframe(0); };

  // la palanca, en el hueco que dejan los dos lazos junto al cruce, y la flecha del cruce
  const stick = lever(K), spot = base.vertical ? { x: hub.x + 166 * k, y: hub.y } : { x: hub.x, y: hub.y + 192 * k }, chip = g({ class: 'tb-sor-lever__who' }), pointer = g({ class: 'tb-sor-pointer' }), marks = g({ class: 'tb-sor-marks' });
  const leverNode = g({ transform: `translate(${f(spot.x)} ${f(spot.y)})${base.vertical ? ' rotate(90)' : ''} scale(${f((base.vertical ? 1.1 : 1.3) * k * 100) / 100})` }, [stick.node]);
  board.layers.marks.append(marks, pointer, leverNode, chip);
  board.avoid = [base.vertical ? { x0: spot.x - 45 * k, y0: spot.y - 75 * k, x1: spot.x + 75 * k, y1: spot.y + 75 * k } : { x0: spot.x - 75 * k, y0: spot.y - 80 * k, x1: spot.x + 75 * k, y1: spot.y + 40 * k }];      // lo que no debe tapar el número que hace falta
  let who = null, real = null;          // real: cómo está la palanca de verdad mientras alguien mira cómo quedaría
  function setWho(i) {
    who = i; chip.replaceChildren();
    const p = i == null ? null : board.tokenAt(i)?.player; if (!p) return;
    const [x, y] = base.vertical ? [spot.x - 14 * k, spot.y + 66 * k] : [spot.x + 76 * k, spot.y + 18 * k];
    chip.append(g({ transform: tr(x, y, k) }, [C(0, 0, 21, '#141038'), C(0, 0, 19, p.color), C(0, 0, 15.5, '#FFFFFF'), nest(avatarUse(p.avatar), -15, -15, 30)]));
  }
  function setLeverTo(side) {
    train = { ...train, lever: side };
    stick.arm.style.transform = `rotate(${TILT[side]}deg)`; stick.node.classList.toggle('is-izquierda', side === 'izquierda'); stick.node.classList.toggle('is-derecha', side === 'derecha');
    const to = base.cells[side === 'izquierda' ? LOBE + 1 : 1], an = Math.atan2(to.y - hub.y, to.x - hub.x), dist = base.r.hub + 14 * k;
    pointer.setAttribute('transform', `translate(${f(hub.x + Math.cos(an) * dist)} ${f(hub.y + Math.sin(an) * dist)}) rotate(${f(an / RAD)}) scale(${f(k * 100) / 100})`);
    if (!pointer.firstChild) pointer.append(P('M-15 -9H1V-21L25 0L1 21V9H-15Z', '#4A2E00', stroke('#4A2E00', 9)), P('M-15 -9H1V-21L25 0L1 21V9H-15Z', '#FFD23F', stroke('#FFD23F', 2)));
  }
  const cellsNow = () => players.map((p, i) => board.tokenAt(i)?.cell ?? p.cell);
  /** Las tres marcas y los billetes: lo que pasará la próxima vez que salga. */
  function announce(cells = cellsNow()) {
    marks.replaceChildren(...trainAhead(train).map((id) => mark(K, base.cells[id], k)));
    const goes = round < 2 ? [] : moveTrain(base, train, players.map((p, i) => ({ ...p, cell: cells[i] }))).moves.map((m) => m.player);
    for (const [i, node] of tickets) if (!goes.includes(i) || !node.isConnected) { node.remove(); board.tokenAt(i)?.node.removeAttribute('aria-description'); tickets.delete(i); }
    for (const i of goes) if (!tickets.has(i)) { const t = board.tokenAt(i); if (!t) continue; const node = g({ transform: 'translate(0 -134)' }, [ticket(K)]); t.node.append(node); t.node.setAttribute('aria-description', 'Tiene billete: lo recogerá el tren'); tickets.set(i, node); }
  }
  const tidy = () => { for (const n of [...halos, ...extras]) n.remove(); halos = []; extras = []; };
  const extra = (host, node) => { extras.push(node); host.appendChild(node); return node; };

  // ───── lo que se mueve ─────
  function ride(event, ms) {
    const from = train.at, cells = cellsNow(), after = cells.map((c, i) => event.moves.find((m) => m.player === i)?.to ?? c), on = event.moves, all = [from, ...event.path], T = ANIM.tren;
    const end = () => { tidy(); train = { ...event.train }; route = rail.route([train.at]); park(); setLeverTo(train.lever); setWho(null); board.land(after); announce(after); };
    return s.run(ms, async () => {
      route = rail.route(all);
      const tot = T.sale + event.path.length * T.paso + (on.length ? T.sube + T.baja : 0), z = ms * 0.97 / tot, spots = board.spotsAt(after), before = board.spotsAt(cells);
      for (const [i, node] of tickets) { node.remove(); board.tokenAt(i)?.node.removeAttribute('aria-description'); }
      tickets.clear();
      // cuándo llega a cada casilla: en las que recoge a alguien, para un momento
      const stopsAt = all.map((id) => on.some((m) => m.from === id)), pauses = stopsAt.filter(Boolean).length, rest = (i) => (stopsAt[i] ? T.sube * z / pauses : 0), keys = [];
      let t = T.sale * z;
      all.forEach((_, i) => { if (i) t += T.paso * z; keys.push({ arrive: i ? t : 0, leave: t += rest(i) }); });
      const done = keys.at(-1).arrive, soft = (u) => u * u * (2 - u);
      const where = (time) => {
        for (let i = 0; i < keys.length; i++) {
          if (time <= keys[i].leave) return route.stops[i];
          const n = keys[i + 1]; if (!n) break;
          if (time < n.arrive) { let u = (time - keys[i].leave) / (n.arrive - keys[i].leave); if (!i || rest(i)) u = soft(u); else if (i + 1 === keys.length - 1 || rest(i + 1)) u = 1 - soft(1 - u); return lerp(route.stops[i], route.stops[i + 1], u); }
        }
        return route.stops.at(-1);
      };
      const n = Math.max(2, Math.round(done / 40)), ds = Array.from({ length: n + 1 }, (_, i) => where(done * i / n)), opt = { duration: done, easing: 'linear' };
      s.to(engine, ds.map((d) => ({ transform: eframe(d) })), opt); s.to(coach, ds.map((d) => ({ transform: wframe(d) })), opt);
      s.to(chug, [{ transform: 'translateY(0)' }, { transform: 'translateY(-3.4px)' }, { transform: 'translateY(0)' }], { duration: 170, iterations: Math.max(1, Math.floor(done / 170)) });
      // humo: una nube cada dos casillas y tres al salir
      const puff = (time, d, j) => s.later(time, () => {
        const p = pose(d), c = extra(board.layers.air, g({ transform: tr(p.x + p.side * 22 * k, p.y - 42 * k) }, [C(0, 0, (11 + j % 3 * 3) * k, '#FFFFFF', stroke('#C9D0FF', 2.4))]));
        s.to(c.firstChild, [{ transform: 'translate(0, 0) scale(.4)', opacity: 0.95 }, { transform: `translate(${f(-p.side * 26 * k)}px, ${f(-46 * k)}px) scale(1.7)`, opacity: 0 }], { duration: 760, easing: 'ease-out' });
      });
      [0, 0.34, 0.68].forEach((u, j) => puff(T.sale * z * u, 0, j)); all.forEach((_, i) => { if (i && i % 2 === 0) puff(keys[i].arrive, route.stops[i], i); });
      // suben: en cuanto llega a su casilla, de un salto al vagón (que ya puede estar en marcha: van colgadas de él)
      const seats = SEATS[Math.min(6, on.length || 1)];
      on.forEach((m, j) => {
        const i = Math.max(0, all.indexOf(m.from)), seat = seats[j];
        s.later(i ? keys[i].arrive : T.sale * z * 0.25, () => {
          const w = pose(where(i ? keys[i].arrive : 0), true), a = before[m.player], tk = board.tokenAt(m.player); if (!tk) return;
          board.lift(m.player, riders);
          const last1 = { x: seat[0] * k, y: seat[1] * k, sc: seat[2] * k };
          s.to(tk.node, hopFrames({ x: a.x - w.x, y: a.y - w.y, sc: a.sc }, last1, 74 * k), { duration: Math.max(300, Math.min(440, T.sube * z * 0.86)), easing: 'linear' });
        });
      });
      // a quien no recoge le pita, lo despeina y pasa
      const seen = new Set();
      for (const i of event.passed) {
        const id = cells[i], at = all.indexOf(id, 1); if (at < 1) continue;
        s.later(Math.max(0, keys[at].arrive - 60), () => {
          const tk = board.tokenAt(i); if (!tk) return;
          extra(tk.hop, messy());
          s.to(tk.hop, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(15deg) translateX(7px)', offset: 0.2 }, { transform: 'rotate(-11deg)', offset: 0.45 }, { transform: 'rotate(6deg)', offset: 0.7 }, { transform: 'rotate(0deg)' }], { duration: 620, easing: 'ease-out' });
          if (seen.has(id)) return;
          seen.add(id);
          const p = tk.spot, some = event.passed.filter((q) => cells[q] === id).length > 1, side = p.x < 190 * k ? 0.7 : p.x > base.W - 190 * k ? -0.7 : 0, high = p.y < 210 * k;
          const b = extra(board.layers.air, g({ transform: tr(p.x, high ? p.y + 50 * k : p.y - 112 * p.sc, k) }, [bubble(some ? '¡Esa ya la tenéis!' : '¡Esa ya la tienes!', { size: 24, side, below: high })]));
          s.to(b.firstChild, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 240, easing: 'ease-out' });
        });
      }
      await s.at(done);
      if (!on.length) { if (event.passed.length) await s.at(ms * 0.97 - done - 30); return; }
      // bajan todos en la estación
      const w = pose(route.stops.at(-1), true), D = T.baja * z;
      board.burst(on[0].to);
      await Promise.all(on.map((m, j) => {
        const tk = board.tokenAt(m.player), q = spots[m.player], seat = seats[j], gap = Math.min(70, D * 0.3 / on.length) * j;
        return tk ? s.at(gap).then(() => s.to(tk.node, hopFrames({ x: seat[0] * k, y: seat[1] * k, sc: seat[2] * k }, { x: q.x - w.x, y: q.y - w.y, sc: q.sc }, 86 * k), { duration: D - gap - 20, easing: 'linear' })) : null;
      }));
    }, end);
  }
  function pull(event, ms) {
    const was = train.lever;
    return s.run(ms, async () => {
      setWho(event.player);
      if (was !== event.lever) {
        await s.to(stick.arm, [{ transform: `rotate(${TILT[was]}deg)` }, { transform: `rotate(${TILT[event.lever] * 1.25}deg)`, offset: 0.7 }, { transform: `rotate(${TILT[event.lever]}deg)` }], { duration: ms * 0.5, easing: 'ease-in-out' });
        setLeverTo(event.lever); announce();
      }
      await s.to(pointer.lastChild, [{ transform: 'scale(1)' }, { transform: 'scale(1.35)', offset: 0.5 }, { transform: 'scale(1)' }], { duration: ms * 0.42, easing: 'ease-in-out' });
    }, () => { setLeverTo(event.lever); setWho(event.player); announce(); });
  }

  const api = {
    spec: () => base,
    update(next) {
      s.finish(); tidy(); ghosted.hide(); real = null;
      ({ trip = trip, players = players, last = false } = next ?? {});
      const moved = trip.train.at !== train.at; round = trip.round; train = { ...trip.train };
      if (moved) { route = rail.route([train.at]); setWho(null); }
      park(); setLeverTo(train.lever); announce(players.map((p) => p.cell));
    },
    /** Quien decide mira un lado (o ninguno): la palanca, la flecha y las marcas de la vía enseñan por dónde iría. */
    aim(side) { if (s.busy) return; real ??= train.lever; setLeverTo(side ?? real); announce(); if (side == null) real = null; },
    preview(cell) {
      const me = players[o.you], c = cell == null || !me ? null : base.cells[cell], at = c?.kind === 'worm' ? c.mate : cell;      // el remolino salta antes de que salga el tren
      const on = players.map((p, i) => i).filter((i) => !players[i].away && !players[i].gone), outs = round < 2 ? on.filter((i) => i < o.you).length : last ? on.filter((i) => i >= o.you).length : on.length;      // cuántas veces sale antes de su próximo turno (en la última ronda, las que quedan)
      const go = !c || c.kind === 'comet' || at > LAST || !outs ? null : trainForecast(base, train, me, outs, at);
      if (go?.station == null) { ghosted.hide(); return null; }
      const way = [at]; while (way.at(-1) !== go.station && way.length < 34) way.push(trainAhead({ at: way.at(-1), lever: train.lever }, 1)[0]);
      const r = rail.route(way), len = r.stops.at(-1), n = Math.max(2, Math.round(len / 26)), pts = Array.from({ length: n + 1 }, (_, i) => { const p = r.along(len * i / n); return [p.x, p.y]; });
      ghosted.show(base, board.tokenAt(o.you).player, go.station, poly(pts), board.spotsAt(players.map((p, i) => (i === o.you ? go.station : board.tokenAt(i)?.cell ?? p.cell)))[o.you]);
      return { cell: go.station, text: `El tren te llevará a ${shortName(base.cells[go.station].pack)}${go.sure ? '' : ' si nadie mueve la palanca'}`, sure: go.sure };
    },
    play(event, { ms }) {
      if (event.t !== 'tren' && event.t !== 'palanca') return Promise.resolve();
      s.finish(); tidy(); ghosted.hide();
      if (real) { setLeverTo(real); real = null; }
      if (!still(o)) return event.t === 'tren' ? ride(event, ms) : pull(event, ms);
      if (event.t === 'palanca') { setLeverTo(event.lever); setWho(event.player); announce(); return Promise.resolve(); }
      const after = cellsNow().map((c, i) => event.moves.find((m) => m.player === i)?.to ?? c);
      const end = () => { tidy(); train = { ...event.train }; route = rail.route([train.at]); park(); setLeverTo(train.lever); setWho(null); board.land(after); announce(after); };
      return s.run(ms, async () => { end(); if (event.moves.length) { halos = [haloOf(base.cells[event.moves[0].to], k)]; board.layers.marks.append(...halos); } await s.at(Math.min(ms * 0.9, 1400)); }, end);
    },
    tell(event) {
      if (event.t === 'palanca') return `${leverWords(event.lever, base.vertical)}.`;
      const names = event.moves.map((m) => board.tokenAt(m.player)?.player.name), who1 = names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0];
      return names.length ? `El tren ha llevado a ${who1} a ${shortName(base.cells[event.moves[0].to].pack)}.` : 'El tren pasa y sigue su camino.';
    },
    finish: () => s.finish(),
    pause: (on) => s.pause(on),
    destroy() { board.avoid = []; s.finish(); tidy(); ghosted.hide(); for (const [, n] of tickets) n.remove(); tickets.clear(); for (const n of [convoy, marks, pointer, leverNode, chip]) n.remove(); },
  };
  park(); setLeverTo(train.lever); announce();
  return api;
}
