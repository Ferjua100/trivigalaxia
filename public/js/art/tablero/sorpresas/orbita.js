// TriviGalaxia · «El Gran Viaje» · SORPRESA: la órbita que gira (mapa solar). Interfaz: ./index.js.
//
// Las ocho plataformas sueltas pasan de puesto en puesto con lo que llevan pintado; los dos muelles de estación se quedan quietos y las
// plataformas les pasan por debajo. Las fichas van subidas en su plataforma y quien pasa por lo que busca se baja allí. Qué pasa lo deciden
// specAt() y orbitCarry() (shared/tablero/mecanicas.js); aquí solo se dibuja. Las piezas sueltas las da el mapa: looseRing(), en ../mapas/solar.js.
//
// Cada plataforma y su ficha siguen la MISMA curva y empiezan a la vez, aunque estén en lienzos distintos: por eso van juntas.
// Con «menos movimiento» todo aparece en su sitio, un aro dice dónde se ha quedado cada ficha y lo cuenta tell().
import { specAt, orbitCarry } from '../../../../../shared/tablero/mecanicas.js';
import { g, P, f, stroke } from '../../core.js';
import { shortName, cellName } from '../reglas.js';
import { scene, ease, lerp, put, still, ghost, haloOf } from './escena.js';

export const css = '/css/tablero-sorpresas.css';
const TAU = Math.PI * 2, STEPS = 9;          // STEPS: puntos de la curva por cada puesto que se avanza

export function mount(board, o) {
  const { base } = o, k = base.k, orbit = base.orbit, { plats, docks, cells: ring, trails } = board.loose, s = scene(), ghosted = ghost(board, board.paints.top);
  const LOOSE = plats.map((p) => p.home).sort((a, b) => a - b), N = LOOSE.length;
  let { trip, players } = o, offset = 0, spec = base, halos = [];

  // ───── la curva: el ángulo de cada puesto y, en cada ángulo, dónde está y a qué tamaño se ve ─────
  const [a, b] = orbit.inn, angle = (id) => { const c = base.cells[id]; return Math.atan2((c.x - orbit.x) / a, -(c.y - orbit.y) / b); };
  const lo = base.cells[LOOSE.reduce((p, q) => (base.cells[q].y < base.cells[p].y ? q : p))], hi = base.cells[LOOSE.reduce((p, q) => (base.cells[q].y > base.cells[p].y ? q : p))], slope = (hi.r - lo.r) / (hi.y - lo.y);
  const spot = (th) => { const y = orbit.y - b * Math.cos(th); return { x: orbit.x + a * Math.sin(th), y, r: lo.r + (y - lo.y) * slope }; };
  /** Cuánto hay de un puesto a otro, siempre hacia delante (en radianes). */
  const ahead = (from, to) => { let d = angle(to) - angle(from); while (d <= 1e-6) d += TAU; return d; };
  const seat = (home, off) => LOOSE[(LOOSE.indexOf(home) + off) % N];

  // ───── lo quieto ─────
  /** De atrás adelante: la de delante tapa a la de detrás. Mientras gira, los muelles van por encima. */
  function order(docksOnTop) {
    const list = [...plats.map((p) => [p.nodes[0], base.cells[seat(p.home, offset)].y]), ...docks.map((d) => [d, base.cells[+d.dataset.cell].y + (docksOnTop ? 1e4 : 0)])].sort((p, q) => p[1] - q[1]);
    if (list.some(([node], i) => ring.children[i] !== node)) ring.append(...list.map(([node]) => node));
  }
  function settle(off) {
    offset = ((off % N) + N) % N; spec = specAt(base, offset); board.setSpec(spec);
    for (const p of plats) { const at = seat(p.home, offset), c = base.cells[at]; p.nodes.forEach((n) => { n.style.transform = put(c.x, c.y, c.r / base.cells[p.home].r); }); p.nodes[0].dataset.cell = at; }
    order(false); trails.draw(spec);
  }
  // la flecha: dos arcos por fuera del carril, uno arriba y otro abajo, con tantos galones como puestos girará (y tanto más largos)
  const arrows = g({ class: 'tb-sor-spin' });
  ring.before(arrows);
  let drawn = 0;
  function arrow(spin) {
    if (spin === drawn) return;
    drawn = spin; arrows.replaceChildren();
    if (!spin) return;
    const ra = a + 73 * k, rb = b + 73 * k, at = (th, e = 0) => [orbit.x + (ra + e) * Math.sin(th), orbit.y - (rb + e) * Math.cos(th)];
    for (const [i0, i1] of [[28, 22], [23, 27]]) {      // el hueco que dejan un puente y el muelle siguiente
      const gap = ahead(i0, i1), len = gap * [0, 0.2, 0.3, 0.41, 0.52][spin], t0 = angle(i0) + gap * 0.5 - len / 2;
      let line = '', chev = '';
      for (let i = 0; i <= 20; i++) line += `${i ? 'L' : 'M'}${at(t0 + len * i / 20).map(f).join(' ')}`;
      const mark = (th, w, back) => { const tip = at(th + back * 0.4), p = at(th - back * 0.6, w), q = at(th - back * 0.6, -w); return [p, tip, q].map((x) => x.map(f).join(' ')); };
      for (let i = 0; i < spin; i++) { const m = mark(t0 + len * (i + 0.45) / (spin + 0.1), 10 * k, 0.05); chev += `M${m.join('L')}`; }
      const head = `M${mark(t0 + len + 0.03, 24 * k, 0.13).join('L')}Z`;
      arrows.append(P(line, null, stroke('#1B1250', 33 * k)), P(head, '#1B1250', stroke('#1B1250', 12 * k)), P(line, null, stroke('#FFD23F', 24 * k)), P(head, '#FFD23F', stroke('#FFD23F', 3 * k)), P(chev, null, stroke('#4A2E00', 6 * k, { class: 'tb-sor-spin__chev' })));
    }
  }
  const clearHalos = () => { halos.forEach((n) => n.remove()); halos = []; };

  // ───── lo que se mueve ─────
  function turn(event, ms) {
    const start = offset, end = (offset + event.spin) % N, gone = event.moves.filter((m) => m.moved), D = ms * 0.96, lead = gone.length ? D * 0.12 : 0, dur = D * (gone.length ? 0.76 : 0.98);
    const n = event.spin * STEPS, us = Array.from({ length: n + 1 }, (_, i) => i / n);
    const cellsNow = players.map((p, i) => board.tokenAt(i)?.cell ?? p.cell), after = cellsNow.map((c, i) => gone.find((m) => m.player === i)?.to ?? c);
    const final = () => { settle(end); board.land(after); arrow(event.next ?? 0); board.classList.remove('is-orbit'); };
    return s.run(ms, async () => {
      const from = board.spotsAt(cellsNow), to = board.spotsAt(after);
      board.classList.add('is-orbit'); order(true);
      if (lead) {      // aviso: la órbita coge impulso y las fichas que van a viajar dan un botecito
        arrows.childNodes.forEach((x) => s.to(x, [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: lead }));
        gone.forEach((m) => { const t = board.tokenAt(m.player); if (t) s.to(t.hop, [{ transform: 'translateY(0)' }, { transform: 'translateY(-16px)', offset: 0.5 }, { transform: 'translateY(0)' }], { duration: lead, easing: 'ease-in-out' }); });
        await s.at(lead);
      }
      const o1 = { duration: dur, easing: 'linear' };
      for (const p of plats) {
        const f0 = seat(p.home, start), way = ahead(f0, seat(p.home, end)), t0 = angle(f0), r0 = base.cells[p.home].r;
        const frames = us.map((u) => { const q = spot(t0 + way * ease(u)); return { transform: put(q.x, q.y, q.r / r0) }; });
        p.nodes.forEach((node) => s.to(node, frames, o1));
      }
      for (const m of gone) {
        const t = board.tokenAt(m.player); if (!t) continue;
        const f0 = m.from, full = ahead(f0, LOOSE[(LOOSE.indexOf(f0) + event.spin) % N]), mine = ahead(f0, m.to), t0 = angle(f0), A = base.cells[f0], B = base.cells[m.to], p = from[m.player], q = to[m.player];
        let landed = 1;
        const way = us.map((u) => {
          const w = Math.min(full * ease(u), mine), v = w / mine, c = spot(t0 + w);
          if (v >= 1) landed = Math.min(landed, u);
          const e = ease(Math.max(0, (v - 0.7) / 0.3));      // va en su sitio de la plataforma; solo al llegar se aparta para hacer hueco
          return { x: c.x + lerp(p.x - A.x, q.x - B.x, e), y: c.y + lerp(p.y - A.y, q.y - B.y, e), sc: lerp(p.sc, q.sc, e) };
        }), l = t.tagSpot, dx = l.x - t.spot.x, dy = l.y - t.spot.y;
        s.to(t.node, way.map((z) => ({ transform: put(z.x, z.y, z.sc) })), o1); s.to(t.tag, way.map((z) => ({ transform: put(z.x + dx, z.y + dy, l.sc) })), o1);
        if (m.to !== LOOSE[(LOOSE.indexOf(f0) + event.spin) % N]) s.later(dur * landed, () => { board.burst(m.to); s.to(t.hop, [{ transform: 'translateY(0) scale(1, 1)' }, { transform: 'translateY(-34px) scale(.96, 1.05)', offset: 0.4 }, { transform: 'translateY(0) scale(1.07, .92)', offset: 0.85 }, { transform: 'translateY(0) scale(1, 1)' }], { duration: Math.min(420, dur * 0.3), easing: 'ease-out' }); });      // se baja: un saltito sobre su estación
      }
      await s.at(dur);
      if (lead) await s.at(D - lead - dur - 20);
    }, final);
  }

  const api = {
    spec: () => spec,
    update(next) {
      s.finish(); clearHalos(); ghosted.hide();
      ({ trip = trip, players = players } = next ?? {});
      if (trip.orbit.offset !== offset) settle(trip.orbit.offset);
      arrow(next?.last ? 0 : trip.orbit.spin);
    },
    preview(cell) {
      const me = players[o.you], c = cell == null || !me ? null : spec.cells[cell], at = c?.kind === 'worm' ? c.mate : cell;      // el remolino salta antes de que gire la órbita
      const go = !c || c.kind === 'comet' ? null : orbitCarry(spec, me, trip.orbit.spin, at);
      if (!go?.moved) { ghosted.hide(); return null; }
      const t0 = angle(at), way = ahead(at, go.to), pts = Array.from({ length: 25 }, (_, i) => spot(t0 + way * i / 24)), d = specAt(base, offset + trip.orbit.spin).cells[go.to];
      ghosted.show(spec, board.tokenAt(o.you).player, go.to, pts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`).join(''), board.spotsAt(players.map((p, i) => (i === o.you ? go.to : board.tokenAt(i)?.cell ?? p.cell)))[o.you]);
      const where = go.station ? shortName(d.pack) : base.gates.includes(go.to) ? 'la puerta dorada' : d.kind === 'planet' ? `una casilla de ${shortName(d.pack)}` : `una casilla: ${cellName(d)}`;
      return { cell: go.to, text: `La órbita te llevará a ${where}`, sure: true };
    },
    play(event, { ms }) {
      if (event.t !== 'giro') return Promise.resolve();
      ghosted.hide(); clearHalos();
      const start = ((event.offset - event.spin) % N + N) % N;
      if (start !== offset) { s.finish(); settle(start); }
      if (!still(o)) return turn(event, ms);
      const after = players.map((p, i) => event.moves.find((m) => m.player === i)?.to ?? board.tokenAt(i)?.cell ?? p.cell), k0 = Math.min(ms * 0.9, 1400);
      return s.run(ms, async () => {
        settle(event.offset); board.land(after);
        halos = [...new Set(event.moves.filter((m) => m.moved).map((m) => m.to))].map((id) => haloOf(base.cells[id], k)); board.layers.marks.append(...halos);
        await s.at(k0);
      }, () => { clearHalos(); settle(event.offset); board.land(after); arrow(event.next ?? 0); });
    },
    tell(event) {
      const on = event.moves.filter((m) => m.moved), off = on.filter((m) => m.station).map((m) => `${board.tokenAt(m.player)?.player.name} se baja en ${shortName(base.cells[m.to].pack)}`);
      return `La órbita ha girado${off.length ? `. ${off.join('. ')}` : on.length ? ' y se ha llevado a quien iba encima' : ''}.`;
    },
    finish: () => s.finish(),
    pause: (on) => s.pause(on),
    destroy() { s.finish(); clearHalos(); ghosted.hide(); arrows.remove(); },
  };
  settle(trip.orbit.offset); arrow(trip.orbit.spin);
  return api;
}
