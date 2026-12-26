// Clásicos · LAS CARTAS QUE VUELAN (contrato: docs/CLASICOS.md §10.7). Son copias en una capa aparte: la mesa ya está pintada debajo con lo nuevo.
//
//   createFlights(capa, { still }) → { fly(vuelo) → Promise<boolean>, land(), busy, until, clear() }
//     vuelo: { from, to, front?, back?, ms, delay?, flip?, lift?, onStart?, onLand? }     from/to: { x, y, w, r } (centro, ancho y giro, en píxeles de la mesa)
//     front/back: el dibujo de cada cara (un nodo o una función que lo hace al salir) · flip: sale de dorso y se da la vuelta
//     Se cumple con true si ha llegado y con false si se ha cortado. `land()`: todo lo que vuela llega ya
//   queueOf(pintar) → la cola de una instantánea: ver abajo
//   dealStep(n) · MINE_MS     el ritmo del reparto y lo que tarda la mía en salir de la mano y llegar
import { ANIM } from '/shared/clasicos/online.js';

const CURVE = 'cubic-bezier(.22,.8,.3,1)';
export const DEAL_MS = 330;
export const MINE_MS = Object.freeze({ lift: 170, fly: 420, back: 200 });
/** Milisegundos entre dos cartas al repartir: 88, o menos si no cabrían en su rato (con ocho personas son 56 cartas). */
export const dealStep = (n) => Math.min(88, (ANIM.deal - DEAL_MS) / Math.max(1, n));

export function createFlights(layer, { still = () => false } = {}) {
  const live = new Set();
  let until = 0;
  const node = (x) => (typeof x === 'function' ? x() : x);
  function fly({ from, to, front = null, back = null, ms, delay = 0, flip = false, lift = 34, onStart, onLand }) {
    if (still()) { onStart?.(); onLand?.(); return Promise.resolve(true); }
    until = Math.max(until, performance.now() + delay + ms);
    return new Promise((done) => {
      const job = { timer: 0, anims: [], el: null, over: false };
      const finish = (landed) => {
        if (job.over) return;
        job.over = true; clearTimeout(job.timer); live.delete(job);
        for (const a of job.anims) a.cancel();
        job.el?.remove(); onLand?.(); done(landed);
      };
      job.finish = finish;
      live.add(job);
      const start = () => {
        onStart?.();
        const w = Math.max(from.w, to.w), h = w * 1.5, el = document.createElement('div');
        el.className = 'cme__vuela'; el.style.width = `${w}px`; el.style.height = `${h}px`;
        const side = (x, cls) => { const s = document.createElement('span'); s.className = cls; s.append(node(x)); el.append(s); return s; };
        const F = front && side(front, 'es-cara'), B = back && side(back, 'es-dorso');
        layer.append(el); job.el = el;
        const at = (p, k = 1, dy = 0, r = p.r ?? 0) => `translate(${p.x - w / 2}px,${p.y - h / 2 + dy}px) rotate(${r}deg) scale(${(p.w / w) * k})`;
        const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, w: Math.max(from.w, to.w), r: ((from.r ?? 0) + (to.r ?? 0)) / 2 - 5 };
        const opts = { duration: ms, fill: 'both' }, main = el.animate([{ transform: at(from) }, { transform: at(mid, 1.06, -lift), offset: 0.5 }, { transform: at(to) }], { ...opts, easing: CURVE });
        job.anims.push(main);
        if (flip && F && B) {
          job.anims.push(F.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(0)', offset: 0.45 }, { transform: 'scaleX(1)', offset: 0.7 }, { transform: 'none' }], opts));
          job.anims.push(B.animate([{ transform: 'none' }, { transform: 'scaleX(0)', offset: 0.45 }, { transform: 'scaleX(0)' }], opts));
        }
        main.finished.then(() => finish(true), () => finish(false));
      };
      if (delay > 0) job.timer = setTimeout(start, delay); else start();
    });
  }
  return {
    fly,
    /** Todo llega ya: la mesa de debajo está bien. */
    land() { for (const job of [...live]) job.finish(false); until = 0; },
    get busy() { return live.size > 0; },
    get until() { return until; },
    clear() { this.land(); layer.replaceChildren(); },
  };
}

/**
 * La cola de una instantánea: mientras algo se mueve, la que llega espera; si llega otra, la que esperaba se pinta sin animar y espera la nueva.
 * `show(room, { move })` pinta y devuelve cuánto dura lo que ha puesto en marcha (ms) · `urgent(room)`: no puede esperar · `cut()`: corta lo que vuela.
 * Con la página escondida no se mueve nada, y al volver no se repite lo que pasó: solo se ve cómo está la mesa.
 */
export function queueOf({ show, urgent, cut, hidden = () => document.hidden, clock = () => performance.now() }) {
  let free = 0, waiting = null, timer = 0;
  const run = (room, move) => { clearTimeout(timer); timer = 0; const ms = show(room, { move }) || 0; free = clock() + ms; };
  const next = () => { timer = 0; if (!waiting) return; const room = waiting; waiting = null; run(room, !hidden()); };
  return {
    push(room) {
      if (hidden()) { if (waiting) { show(waiting, { move: false }); waiting = null; } cut(); run(room, false); return; }
      if (clock() >= free && !waiting) return run(room, true);
      if (waiting) { cut(); show(waiting, { move: false }); waiting = null; }
      if (urgent(room)) { cut(); return run(room, true); }
      waiting = room; clearTimeout(timer); timer = setTimeout(next, Math.max(0, free - clock()));
    },
    /** Lo que esperaba, ya y sin moverse. */
    flush() { clearTimeout(timer); timer = 0; if (waiting) { const room = waiting; waiting = null; cut(); show(room, { move: false }); } free = 0; },
    /** Ya he jugado: lo que queda de lo de antes acaba en `ms`, como mucho. Si no, la mesa seguiría un rato diciendo que me toca. */
    soon(ms) { if (clock() + ms >= free) return; free = clock() + ms; if (waiting) { clearTimeout(timer); timer = setTimeout(next, ms); } },
    get waiting() { return waiting; },
    clear() { clearTimeout(timer); waiting = null; },
  };
}
