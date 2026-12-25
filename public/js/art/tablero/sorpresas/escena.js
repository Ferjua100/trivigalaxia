// TriviGalaxia · «El Gran Viaje» · LO COMÚN A LAS TRES SORPRESAS: una escena que se puede parar, cortar o saltar al final.
//
// Todo lo que se mueve aquí son animaciones del navegador (Web Animations: transform y opacity), nunca relojes sueltos: así se paran a la vez,
// van solas aunque la página esté ocupada y, si hay que acabar ya, se cancelan y se pone el resultado.
//
//   const s = scene();
//   await s.run(ms, async (t) => { …await s.to(nodo, fotogramas, { duration })… }, end)
//        end()  deja todo como tiene que quedar. Se llama SIEMPRE y una vez: al acabar, al cortar, si la pantalla va lenta y se pasa de `ms`, o si algo falla
//   s.to(node, frames, opts)   una animación; se queda en su último fotograma hasta que acabe la escena
//   s.at(ms)                   espera (también se para con pause)
//   s.later(ms, fn)            lo mismo, sin esperar aquí
//   s.finish()                 corta: pone el final y cumple la promesa de run()
//   s.pause(on)
import { g, C, P, E, f, stroke } from '../../core.js';
import { calm, tr, text, circleD } from '../base.js';
import { tokenNodes } from '../piezas.js';

const CUT = Symbol('cortada');
export function scene() {
  let anims = new Set(), held = new Set(), clock = null, stop = null, paused = false;
  const track = (a) => { anims.add(a); if (paused) { a.pause(); held.add(a); } return a; };
  const api = {
    get busy() { return stop != null; },
    to(node, frames, opts) {
      if (!stop) return Promise.resolve();
      const p = track(node.animate(frames, { fill: 'both', ...opts })).finished.catch(() => { throw CUT; });
      p.catch(() => {});                    // si nadie la espera, cortarla no es un error
      return p;
    },
    /** Dentro de un rato, y solo si para entonces la escena sigue. */
    later: (ms, fn) => { api.at(ms).then(fn).catch((e) => { if (e !== CUT) console.error(e); }); },
    at: (ms) => (ms > 0 ? api.to(ticker(), [], { duration: ms, fill: 'none' }) : Promise.resolve()),
    run(ms, body, end) {
      api.finish();
      return new Promise((resolve) => {
        const done = () => {
          if (stop !== done) return;
          stop = null; clearTimeout(clock?.id); clock = null;
          const old = anims; anims = new Set(); held.clear();
          try { end(); } finally { old.forEach((a) => a.cancel()); resolve(); }      // primero el final y después soltar: no se ve ningún salto
        };
        stop = done;
        clock = { left: ms * 0.985, from: performance.now(), id: 0 };
        if (!paused) clock.id = setTimeout(done, clock.left);
        body().then(done, (e) => { done(); if (e !== CUT) console.error(e); });
      });
    },
    finish() { stop?.(); },
    pause(on) {
      if (paused === !!on) return;
      paused = !!on;
      if (paused) { for (const a of anims) if (a.playState !== 'finished' && a.playState !== 'idle') { a.pause(); held.add(a); } } else { held.forEach((a) => a.playState === 'paused' && a.play()); held.clear(); }      // las que ya habían acabado no se tocan: volverían a empezar
      if (!clock) return;
      if (paused) { clearTimeout(clock.id); clock.left -= performance.now() - clock.from; } else { clock.from = performance.now(); clock.id = setTimeout(() => stop?.(), Math.max(0, clock.left)); }
    },
  };
  return api;
}
/** Un elemento suelto que solo sirve para contar tiempo con el mismo reloj que las animaciones. */
let tick = null;
const ticker = () => (tick ??= document.createElement('i'));

/** De aquí allá con el mismo aire en toda la casa: arranca y frena suave. */
export const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2);
export const lerp = (a, b, u) => a + (b - a) * u;
export const put = (x, y, sc = 1) => `translate(${f(x)}px, ${f(y)}px) scale(${Math.round(sc * 1000) / 1000})`;
/** Salto en arco de un sitio a otro ({ x, y, sc }), con la altura `up`. */
export function hopFrames(a, b, up, { turn = 0, n = 14 } = {}) {
  const out = [];
  for (let i = 0; i <= n; i++) { const u = i / n; out.push({ transform: `${put(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - up * 4 * u * (1 - u), lerp(a.sc, b.sc, u))}${turn ? ` rotate(${f(turn * u)}deg)` : ''}` }); }
  return out;
}
/** ¿Sin vuelos? Lo pide la partida o el ajuste «menos movimiento». */
export const still = (o) => !!o.calm || calm();

/** Un bocadillo corto. Centrado en la punta, que está en (0,0). `side`: hacia dónde se corre el globo; `below`: cuelga por debajo de la punta. */
export function bubble(str, { size = 26, side = 0, below = false } = {}) {
  const w = str.length * size * 0.54 + size * 1.5, hh = size * 1.75, y = -size * 0.75 - hh;
  return g({ class: 'tb-sor-bubble' }, [
    P(`M${f(side * w / 2 - w / 2 + hh / 2)} ${f(y)}h${f(w - hh)}a${f(hh / 2)} ${f(hh / 2)} 0 0 1 0 ${f(hh)}H${f(size * 0.42)}L0 0L${f(-size * 0.42)} ${f(y + hh)}H${f(side * w / 2 - w / 2 + hh / 2)}a${f(hh / 2)} ${f(hh / 2)} 0 0 1 0 ${f(-hh)}Z`, '#FFFFFF', { ...stroke('#1B1F6B', 3.4), transform: below ? 'scale(1 -1)' : null }),
    text(side * w / 2, (below ? -y - hh : y) + hh * 0.67, str, size, '#1B1F6B', { 'font-weight': 700 }),
  ]);
}
/** Aro dorado y quieto alrededor de una casilla: con «menos movimiento», dice a dónde se ha ido una ficha sin que nada vuele. */
export const haloOf = (c, k) => g({ transform: tr(c.x, c.y), class: 'tb-sor-halo' }, [C(0, 0, c.r + 10 * k, null, stroke('#2A1A00', 14 * k, { opacity: 0.6 })), C(0, 0, c.r + 10 * k, null, stroke('#FFE066', 7 * k))]);

/**
 * La ficha transparente de quien mira, en la casilla donde lo dejará la sorpresa, y el camino de puntos hasta ella. `at`: su sitio, si comparte casilla.
 * @returns {{ show(spec, player, cell, way:string, at?:{x,y,sc}):void, hide():void }}
 */
export function ghost(board, K) {
  let node = null, key = '';
  const hide = () => { node?.remove(); node = null; key = ''; };
  return {
    hide,
    show(spec, player, cell, way, at = null) {
      const c = spec.cells[cell], k = spec.k, next = `${cell}|${way}`;
      if (next === key && node?.isConnected) return;
      hide(); key = next;
      node = g({ class: 'tb-sor-ghost', 'aria-hidden': 'true' }, [
        P(way, null, stroke('#241A66', 13 * k, { opacity: 0.55 })), P(way, null, stroke('#FFFFFF', 7 * k, { 'stroke-dasharray': `0.1 ${f(17 * k)}` })),
        g({ transform: tr(c.x, c.y) }, [
          P(circleD(0, 0, c.r + 9 * k), null, stroke('#241A66', 12 * k, { opacity: 0.6 })), P(circleD(0, 0, c.r + 9 * k), null, stroke('#FFFFFF', 6 * k, { 'stroke-dasharray': `${f(11 * k)} ${f(12 * k)}` })),
        ]), g({ transform: tr(at?.x ?? c.x, at?.y ?? c.y) }, [
          E(0, 6 * k, 44 * k, 15 * k, '#FFFFFF', { opacity: 0.35 }),
          g({ class: 'tb-sor-ghost__token', transform: `scale(${f((at?.sc ?? 0.94 * k) * 100) / 100})` }, [tokenNodes(K, player, { label: false })]),
        ]),
      ]);
      board.layers.ride.appendChild(node);
    },
  };
}
