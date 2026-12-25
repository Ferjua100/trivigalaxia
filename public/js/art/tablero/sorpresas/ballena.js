// TriviGalaxia · «El Gran Viaje» · SORPRESA: la ballena (mapa estelar). Interfaz: ./index.js.
//
// La ballena que se ve pequeña en su rincón crece, recoge en el lomo a quien viaja, cruza el mapa, estornuda y cada ficha cae en su estación. Si no sube
// nadie, pasa saludando. La ronda antes asoma y avisa. Quién viaja y a dónde lo trae el suceso (whaleRide(), en shared/tablero/mecanicas.js).
//
// Las fichas van DENTRO del grupo de la ballena mientras viajan: se mueven con ella sin animarlas una a una.
// Con «menos movimiento» no pasa volando: las fichas aparecen en su estación, un aro dice cuál y lo cuenta tell().
import { g, P, C, E, f, stroke, starD, sparkD } from '../../core.js';
import { RAD, tr, circleD } from '../base.js';
import { shortName } from '../reglas.js';
import { scene, lerp, ease, put, hopFrames, still, haloOf, bubble } from './escena.js';

export const css = '/css/tablero-sorpresas.css';
const INK = '#12235E', BLOW = [88, -98];      // BLOW: el agujerito por el que sale el estornudo

/** La ballena en grande, mirando a la derecha y centrada en el cuerpo (unos 500 de ancho). `sway` es lo que se inclina; `riders`, donde van las fichas. */
function whale(K) {
  const skin = K.memo('sor-whale', () => K.vert('#8FD0FF', '#3E78E6', '#2743AE')), dark = K.memo('sor-whale-fin', () => K.vert('#66AEF8', '#2743AE'));
  const riders = g(), tail = g({ class: 'tb-sor-whale__tail' }, [
    P('M-150 6C-196 0 -212 -30 -224 -66C-262 -84 -296 -78 -312 -54C-292 -48 -276 -36 -268 -18C-292 -8 -304 14 -300 40C-270 42 -238 30 -224 6C-206 34 -178 46 -146 44Z', dark, stroke(INK, 6)),
    P('M-300 -58C-276 -62 -252 -54 -238 -36M-290 32C-268 30 -248 18 -238 0', null, stroke('#BFE4FF', 5, { opacity: 0.55 })),
  ]);
  const fin = g({ class: 'tb-sor-whale__fin' }, [P('M0 0C-8 44 14 82 56 96C62 66 56 28 38 0Z', dark, stroke(INK, 6)), P('M14 22C16 46 28 64 44 74', null, stroke('#BFE4FF', 4.5, { opacity: 0.5 }))]);
  const lids = g({ class: 'tb-sor-whale__lids' }, [E(150, 2, 17, 19, '#4C8BEC'), P('M133 4Q150 17 167 4', null, stroke(INK, 5))]);
  const sway = g({ class: 'tb-sor-whale__sway' }, [
    tail,
    P('M-190 8C-178 -62 -92 -104 10 -104C122 -104 206 -58 214 14C220 80 124 118 14 116C-96 114 -186 78 -190 8Z', skin, stroke(INK, 7)),
    P('M-164 46C-96 72 76 76 212 22C210 82 118 114 14 113C-82 112 -152 86 -164 46Z', '#E2F3FF'),
    P('M-112 66C-92 82 -64 94 -34 100M-66 70C-44 88 -14 98 18 101M-10 73C14 90 44 97 78 96M50 70C74 84 100 88 130 83', null, stroke('#9DC4EE', 4.6)),
    P('M-154 -26C-118 -70 -48 -90 18 -90', null, stroke('#FFFFFF', 9, { opacity: 0.42 })), P('M40 -89C54 -88 62 -86 72 -84', null, stroke('#FFFFFF', 9, { opacity: 0.42 })),
    P(circleD(-138, -6, 6) + circleD(-112, -30, 4) + circleD(-96, 8, 5) + circleD(98, -48, 4.4) + circleD(120, -58, 3), '#FFFFFF', { opacity: 0.75 }),
    P(starD(-60, 6, 12, 5.4, 5) + starD(-122, 24, 7.5, 3.4, 5), '#FFE27A', stroke('#B77A00', 2)),
    E(BLOW[0], BLOW[1] + 4, 15, 5.5, INK),
    // la manta donde se sientan
    P('M-116 -92C-76 -112 28 -122 66 -104C70 -78 66 -58 60 -44C20 -58 -66 -52 -104 -32C-114 -50 -118 -72 -116 -92Z', K.vert('#FF7FA8', '#D93B6E'), stroke('#7A1548', 5)),
    P('M-108 -48C-66 -68 20 -74 63 -58', null, stroke('#FFD23F', 7)), P(circleD(-104, -28, 6.5) + circleD(-66, -44, 6.5) + circleD(-22, -51, 6.5) + circleD(22, -51, 6.5) + circleD(60, -40, 6.5), '#FFD23F', stroke('#8A5A00', 2.6)),
    riders,
    C(150, 2, 19, '#FFFFFF', stroke(INK, 4)), C(154, 3, 12.5, '#141038'), C(159, -3, 4.6, '#FFFFFF'), C(150, 8, 2.4, '#FFFFFF', { opacity: 0.9 }), lids,
    E(176, 34, 15, 9, '#FF8FB1', { opacity: 0.62 }), P('M128 38Q158 62 202 30', null, stroke(INK, 5.5)), P('M124 32Q124 38 130 42', null, stroke(INK, 5)),
    g({ transform: 'translate(20 52)' }, [fin]),
  ]);
  return { node: g({ class: 'tb-sor-whale', role: 'img', 'aria-label': 'La ballena' }, [sway]), sway, riders, fin };
}
/** Sitio de cada ficha en la manta, según cuántas suban. */
const seats = (n) => Array.from({ length: n }, (_, i) => {
  const wide = n > 4 ? 40 : n > 2 ? 50 : 62, x = -26 + (i - (n - 1) / 2) * wide;
  return { x, y: -88 + (x + 26) ** 2 / 720 - (n > 4 && i % 2 ? 24 : 0), sc: n > 4 ? 0.6 : n > 2 ? 0.7 : 0.8, back: n > 4 && i % 2 === 1 };
});

export function mount(board, o) {
  const { base } = o, k = base.k, K = board.paints.top, s = scene(), home = board.loose?.home ?? null, air = board.layers.air;
  const { players } = o, SIZE = 0.98 * k, den = home ? { x: home.x, y: home.y, s: home.s * 0.29 } : { x: -40 * k, y: base.H * 0.3, s: 0.3 * k };      // den: su rincón, y el tamaño con el que calza con el dibujo pequeño
  const stops = base.vertical ? [[0.42, 0.34], [0.52, 0.6]] : [[0.36, 0.44], [0.6, 0.56]], [A, B] = stops.map(([x, y]) => ({ x: base.W * x, y: base.H * y })), out = { x: base.W + 330 * k, y: base.H * 0.2 };
  // «¡Ya voy!» va por debajo de los números que hacen falta, y ellos le buscan otro sitio: lo que importa para jugar es el número
  const side = den.x < base.W / 2 ? 0.36 : -0.36, says = { x: home ? den.x : 70 * k, y: den.y - (home ? 190 * den.s + (base.vertical ? 36 * k : 0) : 60 * k) }, wide = 160 * k, mid = says.x + side * wide / 2;
  board.avoid = [{ x0: mid - wide / 2, y0: says.y - 68 * k, x1: mid + wide / 2, y1: says.y }];
  let call = null, extras = [], seen = players;
  const extra = (host, node) => { extras.push(node); host.appendChild(node); return node; };
  const tidy = () => { extras.forEach((n) => n.remove()); extras = []; home?.node.classList.remove('is-gone'); };
  const pose = (p, sc, rot = 0) => `${put(p.x, p.y, sc)} rotate(${f(rot)}deg)`;
  /** Camino con ondas de un sitio a otro. */
  const swim = (from, to, { s0 = SIZE, s1 = SIZE, wave = 0, tilt = 0, soft = ease } = {}) => Array.from({ length: 25 }, (_, i) => {
    const u = i / 24, v = soft(u), y = Math.sin(v * Math.PI * 2) * wave;
    return { transform: pose({ x: lerp(from.x, to.x, v), y: lerp(from.y, to.y, v) + y }, lerp(s0, s1, Math.min(1, v * 1.6)), Math.cos(v * Math.PI * 2) * tilt * Math.sin(u * Math.PI)) };
  });
  const pop = (str, x, y, more) => { const b = g({ transform: tr(x, y) }, [bubble(str, more)]); s.to(b.firstChild, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260, easing: 'ease-out' }); return b; };
  function peek(on) {
    call?.remove(); call = null; home?.node.classList.toggle('is-awake', on);
    if (!on) return;
    const w = home ? null : whale(K);
    if (w) w.node.style.transform = pose({ x: 40 * k, y: den.y }, 0.4 * k);      // en este mapa no cabe su rincón: asoma por el borde
    call = g({ class: 'tb-sor-call' }, [w?.node, g({ transform: tr(says.x, says.y, k) }, [bubble('¡Ya voy!', { size: 27, side })])]);
    board.layers.names.appendChild(call);
  }
  function drops(at, n = 16) {
    const cols = ['#BFEBFF', '#7FD0FF', '#FFFFFF', '#FFE27A'];
    for (let i = 0; i < n; i++) {
      const a = (-90 + (i / (n - 1) - 0.5) * 150) * RAD, d = (130 + (i * 53) % 90) * k, x = Math.cos(a) * d, y = Math.sin(a) * d, z = (1 + (i % 3) * 0.35) * k;
      const node = extra(air, g({ transform: tr(at.x, at.y) }, [i % 4 === 3 ? P(sparkD(0, 0, 15 * z), cols[3], stroke('#8A5A00', 2)) : P(`M0 ${f(-13 * z)}C${f(7 * z)} ${f(-3 * z)} ${f(8 * z)} ${f(8 * z)} 0 ${f(8 * z)}C${f(-8 * z)} ${f(8 * z)} ${f(-7 * z)} ${f(-3 * z)} 0 ${f(-13 * z)}Z`, cols[i % 3], stroke('#2B55C9', 2.4))]));
      s.to(node.firstChild, [{ transform: 'translate(0, 0) scale(.3)', opacity: 1 }, { transform: `translate(${f(x)}px, ${f(y)}px) scale(1)`, opacity: 1, offset: 0.45, easing: 'ease-in' }, { transform: `translate(${f(x * 1.25)}px, ${f(y + 190 * k)}px) scale(.8)`, opacity: 0 }], { duration: 950, easing: 'ease-out' });
    }
  }

  function fly(event, ms) {
    const on = event.moves.filter((m) => m.moved), cells = seen.map((p, i) => board.tokenAt(i)?.cell ?? p.cell), after = cells.map((c, i) => on.find((m) => m.player === i)?.to ?? c);
    return s.run(ms, async () => {
      const D = ms * 0.94, before = board.spotsAt(cells), final = board.spotsAt(after), w = whale(K);
      extra(air, w.node); home?.node.classList.add('is-gone');
      if (!on.length) {      // pasa saludando
        const mid = { x: base.W * 0.5, y: base.H * (base.vertical ? 0.42 : 0.46) };
        w.node.appendChild(g({ transform: tr(150, -112) }, [g({ class: 'tb-sor-hi' }, [bubble('¡Hasta luego!', { size: 36 })])]));
        s.to(w.node.lastChild.firstChild, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 260, delay: D * 0.3, easing: 'ease-out' });
        s.to(w.fin, [0, -46, -18, -46, -18, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: D * 0.42, delay: D * 0.3, easing: 'ease-in-out' });
        await s.to(w.node, swim(den, mid, { s0: den.s, tilt: -9 }), { duration: D * 0.42 });
        await s.at(D * 0.16);
        await s.to(w.node, swim(mid, out, { tilt: -10, soft: (u) => u * u }), { duration: D * 0.38 });
        return;
      }
      const seat = seats(on.length), T = (x) => D * x, local = (q, at) => ({ x: (q.x - at.x) / SIZE, y: (q.y - at.y) / SIZE, sc: q.sc / SIZE });
      await s.to(w.node, swim(den, A, { s0: den.s, tilt: -9 }), { duration: T(0.17) });
      // suben de uno en uno, casi a la vez
      const each = T(0.12), gap = Math.min(110, T(0.05) / Math.max(1, on.length - 1));
      await Promise.all([...on.keys()].sort((p, q) => seat[q].back - seat[p].back).map(async (j, n) => {
        await s.at(gap * n);
        const m = on[j], t = board.tokenAt(m.player), a = before[m.player]; if (!t) return;
        board.lift(m.player, w.riders);
        await s.to(t.node, hopFrames(local(a, A), seat[j], 130), { duration: each, easing: 'linear' });
      }));
      s.to(w.sway, [{ transform: 'scale(1, 1)' }, { transform: 'scale(1.03, .94)' }, { transform: 'scale(1, 1)' }], { duration: 200 });
      // cruza el mapa
      await s.to(w.node, swim(A, B, { wave: -46 * k, tilt: 8 }), { duration: T(0.27) });
      // «¡Achís!»: coge aire, encoge y ¡zas!
      const say = extra(air, pop('¡Aaa…', B.x + 178 * SIZE, B.y - 66 * SIZE, { size: 34 * k, side: base.vertical ? -0.1 : 0.2 }));
      await s.to(w.sway, [{ transform: 'rotate(0deg) scale(1, 1)' }, { transform: 'rotate(-7deg) scale(1.03, 1.05)', offset: 0.8 }, { transform: 'rotate(-8deg) scale(1.02, 1.06)' }], { duration: T(0.11), easing: 'ease-out' });
      say.remove();
      s.to(w.sway, [{ transform: 'rotate(-8deg) scale(1.02, 1.06)' }, { transform: 'rotate(9deg) scale(1.05, .93)', offset: 0.25 }, { transform: 'rotate(-3deg) scale(.99, 1.02)', offset: 0.6 }, { transform: 'rotate(0deg) scale(1, 1)' }], { duration: 520, easing: 'ease-out' });
      const hole = { x: B.x + BLOW[0] * SIZE, y: B.y + BLOW[1] * SIZE };
      drops(hole);
      s.to(extra(air, g({ transform: tr(hole.x, hole.y) }, [C(0, 0, 40 * k, null, stroke('#FFFFFF', 12 * k))])).firstChild, [{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(3)', opacity: 0 }], { duration: 480, easing: 'ease-out' });
      const boom = extra(air, pop('¡Achís!', B.x + 178 * SIZE, B.y - 66 * SIZE, { size: 50 * k, side: base.vertical ? -0.1 : 0.2 }));
      const land = Promise.all(on.map(async (m, j) => {
        const t = board.tokenAt(m.player), q = final[m.player], a = seat[j]; if (!t) return;
        board.lift(m.player, air);
        await s.to(t.node, hopFrames({ x: B.x + a.x * SIZE, y: B.y + a.y * SIZE, sc: a.sc * SIZE }, q, 170 * k, { turn: 360 * (j % 2 ? -1 : 1), n: 20 }), { duration: T(0.17) + 60 * j * Math.min(1, D / 5000), easing: 'linear' });
        board.burst(m.to);
      }));
      land.catch(() => {});      // si se corta antes de esperarlas, no es un error
      await s.at(T(0.06));
      s.to(boom, [{ opacity: 1 }, { opacity: 0 }], { duration: T(0.06), delay: T(0.03) });
      const bye = s.to(w.node, swim(B, out, { tilt: -10, soft: (u) => u * u }), { duration: T(0.2) });
      await Promise.all([bye, land]);
    }, () => { tidy(); board.land(after); });
  }

  const api = {
    spec: () => base,
    update(next) { s.finish(); tidy(); seen = next?.players ?? seen; peek(next?.agenda === 'ballena'); },
    preview: () => null,
    play(event, { ms }) {
      if (event.t !== 'ballena') return Promise.resolve();
      s.finish(); tidy(); peek(false);
      if (!still(o)) return fly(event, ms);
      const on = event.moves.filter((m) => m.moved), after = seen.map((p, i) => on.find((m) => m.player === i)?.to ?? board.tokenAt(i)?.cell ?? p.cell);
      return s.run(ms, async () => {
        board.land(after);
        for (const id of new Set(on.map((m) => m.to))) extra(board.layers.marks, haloOf(base.cells[id], k));
        await s.at(Math.min(ms * 0.9, 1400));
      }, () => { tidy(); board.land(after); });
    },
    tell(event) {
      const by = new Map();
      for (const m of event.moves) if (m.moved) by.set(m.to, [...(by.get(m.to) ?? []), board.tokenAt(m.player)?.player.name]);
      if (!by.size) return 'La ballena pasa saludando.';
      return `La ballena ha llevado a ${[...by].map(([id, names]) => `${names.join(' y ')} a ${shortName(base.cells[id].pack)}`).join(', ')}.`;
    },
    finish: () => s.finish(),
    pause: (on) => s.pause(on),
    destroy() { board.avoid = []; s.finish(); tidy(); peek(false); },
  };
  return api;
}
