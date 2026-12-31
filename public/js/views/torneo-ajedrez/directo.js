// Clásicos · AJEDREZ · TORNEO · LA PIZARRA: todas las partidas, en directo (docs/TORNEO-AJEDREZ.md §6 `round` y `resume`, §6.6), y lo que comparten
// las pantallas de la pizarra: el pie, la tira de lo último y los relojes.
//
// En la lista de mesas no viaja quién ha ganado (§9.2): la pizarra nombra solo a quien gana, y lo sabe por `tour.moments` (mate y punto: `id` es quien
// gana; tablas: el texto nombra a las dos personas). El hueco que queda en la rejilla es para el último momento, no para quien descansa.
import { h, mount } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { Cara } from '/js/ui/torneo/piezas.js';
import { mini, reloj, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { TIMINGS } from '/shared/clasicos/ajedrez/torneo-online.js';
import { Nombre, enJuego, tramo } from './barra.js';
import { Mate } from './mate.js';

export const dato = (ic, text) => h('span.tor-dato', icon(ic, { size: null }), text);
export const Pie = (ronda, cartel, dice) => h('footer.tor-pie-ronda', h('span.tor-luz', ronda), h('span.tor-pie__cartel', cartel), h('span.tor-pie__dice', dice));
export const partidas = (n) => (n === 1 ? 'Queda 1 partida' : `Quedan ${n} partidas`);
/** Lo último que ha pasado, para la tira de abajo: el rey y la frase, que ya viene escrita. */
export const Suceso = (m) => h('span.ta-suceso', h('i', rey(m.kind === 'draw' ? 'b' : 'w')), m.text);
/** «Tablero 4. Blancas, Brisa; negras, Trébol. Jaque.» */
export const dice = (env, t, x) => `Tablero ${t.n}. Blancas, ${env.person(t.white).name}; negras, ${env.person(t.black).name}.${x?.k ? ' Jaque.' : ''}`;
/** El reloj de un lado de una mesa: lleva su mesa y su lado en `data-reloj`, para ponerlo al día sin repintar la pantalla. @param {0|1} i blancas o negras */
export function Reloj(env, n, i) {
  const ms = env.reloj(n, i), x = env.tablero(n);
  if (ms === null) return null;
  const on = env.mesa(n)?.state === 'playing' && (x.t === 'w' ? 0 : 1) === i, node = reloj(ms, { on });
  node.dataset.reloj = `${n}:${i}`; node.dataset.s = `${Math.ceil(ms / 1000)}:${on}`;
  return node;
}
/** Pone al día los relojes ya pintados. */
export function relojes(env, root) {
  for (const box of root.querySelectorAll('[data-reloj]')) {
    const [n, i] = box.dataset.reloj.split(':').map(Number), nuevo = Reloj(env, n, i);
    if (nuevo && nuevo.dataset.s !== box.dataset.s) box.replaceWith(nuevo);
  }
}
/** Quién ha ganado una mesa acabada, si la pizarra lo sabe: lo ha dicho un momento. */
// `tour.moments` es una ventana con los últimos: la pizarra se acuerda de todos los de la ronda, para que la primera mesa acabada no pierda su «+1» cuando acaba la séptima.
const vistos = new Map();      // torneo:ronda:persona → 'mate' | 'point' | 'pass' | 'draw'
const clave = (tour, id) => `${tour.id}:${tour.round}:${id}`;
function recuerda(tour) {
  if (vistos.size > 600) vistos.clear();
  for (const m of tour.moments ?? []) if (['mate', 'point', 'pass', 'draw'].includes(m.kind)) vistos.set(clave(tour, m.id), m.kind);
}
export const ganaDe = (tour, t) => { recuerda(tour); return [t.white, t.black].find((id) => ['mate', 'point', 'pass'].includes(vistos.get(clave(tour, id)))) ?? null; };
const fueMate = (tour, t) => { recuerda(tour); return [t.white, t.black].some((id) => vistos.get(clave(tour, id)) === 'mate'); };
/** ¿Acabó en tablas? (el momento de unas tablas lleva el `id` de quien llevaba blancas) */
export const fueTablas = (tour, t) => { recuerda(tour); return [t.white, t.black].some((id) => vistos.get(clave(tour, id)) === 'draw'); };

const REJA = (n) => (n <= 4 ? [Math.max(1, n), 1] : n <= 6 ? [3, 2] : n <= 8 ? [4, 2] : n <= 10 ? [5, 2] : n <= 12 ? [6, 2] : n <= 18 ? [6, 3] : [7, 3]);

export function Directo(env) {
  const lista = h('ul.ta-directo__l'), cab = h('header.tor-cab'), capas = h('div.ta-capas'), el = h('section.tor-piz.ta-directo', cab, lista, h('footer'));
  capas.append(el);
  let ultimo = null, mate = null, mateAt = 0, forma = '', cola = [];

  function Mesa(t, i) {
    const { tour } = env, x = env.tablero(t.n), fin = t.state === 'done', gana = fin ? ganaDe(tour, t) : null;
    const abajo = x ? x.b.indexOf(x.t === 'w' ? 'K' : 'k') >= 32 : false;
    const fila = (id, c, k) => { const p = env.person(id), on = !fin && t.state === 'playing' && x?.t === c; return h('div.ta-vivo__p', { class: { 'es-turno': on, 'es-largo': p.name.length > 10 } }, Cara(p), Nombre(p), fin ? (gana === id ? h('span.ta-gana', '+1') : null) : Reloj(env, t.n, k)); };
    return h('li.ta-vivo', { class: { 'es-fin': fin, 'es-guardada': t.state === 'saved' }, dataset: { n: t.n }, style: { '--i': String(i) } }, h('i.ta-vivo__n', String(t.n)), fila(t.black, 'b', 1),
      h('div.ta-vivo__t', x ? mini({ ...x, mate: fin && fueMate(tour, t), label: dice(env, t, x) }) : h('span.ta-mini.es-vacio', { role: 'img', aria: { label: dice(env, t, null) } }),
        fin ? h('span.ta-vivo__fin', { class: { 'es-arriba': abajo } }, fueMate(tour, t) ? '¡Jaque mate!' : fueTablas(tour, t) ? 'Tablas' : 'Acabada') : t.state === 'saved' ? h('span.ta-vivo__fin', 'Guardada') : x?.k ? h('span.ta-vivo__jaque', { class: { 'es-arriba': abajo } }, '¡Jaque!') : null), fila(t.white, 'w', 0));
  }
  function Ultimo(m) { const p = env.person(m.id); return h('li.ta-vivo.ta-vivo--libra', h('small', 'Lo último'), h('span.ta-vivo__guia', Cara(p, { animated: true })), Nombre(p), h('p', m.text)); }
  function pinta() {
    const { tour } = env, tables = tour.tables, [cols, rows] = REJA(tables.length), vivas = enJuego(tour).length, resume = tour.phase === 'resume', quedan = env.left();
    mount(cab, h('div', h('h1', { tabindex: '-1' }, resume ? 'Primero, las partidas a medias' : 'Las partidas, en directo'), resume ? h('p', 'Las demás personas, retos o a mirar. Luego, la ronda nueva.') : null),
      quedan !== null ? h('span.tap-quedan', dato('reloj', `Como mucho, ${Math.max(1, Math.ceil(quedan / 60_000))} minutos más`)) : dato('cronometro', `${tour.minutes} minutos por persona`));
    lista.classList.toggle('tap-pocas', tables.length <= 3); lista.dataset.cols = String(cols); lista.style.setProperty('--cols', String(cols)); lista.style.setProperty('--rows', String(rows));
    const ahora = `${tables.map((t) => t.n).join()}`;
    el.classList.toggle('tap-ya', forma === ahora); forma = ahora;
    mount(lista, tables.map(Mesa), cols * rows > tables.length && ultimo ? Ultimo(ultimo) : null);
    el.lastChild.replaceWith(Pie(resume ? 'Partidas a medias' : tramo(tour), ultimo ? Suceso(ultimo) : tour.resting !== null && !resume ? 'Quien descansa esta ronda se lleva 1 punto' : 'Mira y piensa. ¡Sin soplar!', partidas(vivas)));
    env.encoge(el);
  }
  /** El jaque mate, a pantalla completa: 5 segundos como mucho y uno cada 30; con dos mesas o menos en juego, siempre. Los demás, a la tira (§6.6). */
  function grande(m) {
    const t = env.tour.tables.find((one) => one.white === m.id || one.black === m.id), ahora = Date.now();
    if (!t || mate || (ahora - mateAt < TIMINGS.mateGapMs && enJuego(env.tour).length > 2)) return false;
    mateAt = ahora; el.inert = true;
    mate = Mate(env, { m, t, x: env.tablero(t.n) });
    capas.append(mate.el); env.encoge(mate.el); env.suena('win');
    mate.timer = setTimeout(quita, TIMINGS.mateMs);
    return true;
  }
  function quita() { if (!mate) return; clearTimeout(mate.timer); mate.el.remove(); mate = null; el.inert = false; if (cola.length) grande(cola.shift()); }

  pinta();
  return {
    el: capas, update: pinta,
    boards(changed) {
      for (const x of changed) { const li = lista.querySelector(`[data-n="${x.n}"]`), t = env.mesa(x.n); if (li && t) li.replaceWith(Mesa(t, 0)); }
      el.classList.add('tap-ya'); env.encoge(lista);
    },
    tick() { relojes(env, lista); const quedan = env.left(), box = cab.querySelector('.tap-quedan'); if (box && quedan !== null) { const text = `Como mucho, ${Math.max(1, Math.ceil(quedan / 60_000))} minutos más`; if (box.textContent !== text) mount(box, dato('reloj', text)); } },
    moment(m) { ultimo = m; if (m.kind === 'mate' && !grande(m) && mate && enJuego(env.tour).length <= 2) cola.push(m); pinta(); },
    lee: () => `${env.tour.phase === 'resume' ? 'Las partidas a medias' : 'Las partidas, en directo'}. ${partidas(enJuego(env.tour).length)}.`,
    destroy() { clearTimeout(mate?.timer); cola = []; },
  };
}
