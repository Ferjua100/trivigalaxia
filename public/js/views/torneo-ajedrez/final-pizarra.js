// Clásicos · AJEDREZ · TORNEO · LA PIZARRA: LA GRAN FINAL (docs/TORNEO-AJEDREZ.md §4.7 y §6 `final`).
//
//   Final          el tablero de la final, en grande, con sus relojes. Los jaques mate de las demás mesas no la tapan nunca: van a la tira
//   Empate         tablas: «¡Empate! Otra partida cortita», con los colores cambiados, y quién se lleva la Copa si vuelven a empatar, dicho ANTES
//   FinalAcabada   la final ha acabado y otras mesas no: no se dice quién ha ganado. «¡Enseguida la vemos!» (la repite la ceremonia)
import { h, mount } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { Cara, rayos } from '/js/ui/torneo/piezas.js';
import { COLORES, chapa, copaAjedrez, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { SHORT } from '/shared/clasicos/ajedrez/torneo.js';
import { mountBoard } from '/js/views/ajedrez/tablero.js';
import { Mayus, Nombre, calendario, enJuego } from './barra.js';
import { Pie, Reloj, Suceso, dato, relojes } from './directo.js';

/** Lo que pide el tablero grande, de una mesa de `ct_boards`. */
export const posDe = (x) => ({ pos: { board: x.b, turn: x.t, castle: '', ep: null, half: 0, full: 1 }, last: x.l ? { from: x.l.slice(0, 2), to: x.l.slice(2, 4) } : null });
const hoy = (env) => { const c = calendario(env.tour, env.now()); return c.hoy ? Mayus(c.hoy.texto) : 'La Gran Final'; };
const otras = (env) => { const n = enJuego(env.tour).filter((t) => t.n !== env.tour.cup.final.n).length; return n ? `${n === 1 ? '1 partida' : `${n} partidas`} más, a la vez` : 'Todo el mundo, mirando'; };

export function Final(env) {
  const caja = h('div.ta-final__t'), lados = [h('div.ta-final__p'), h('div.ta-final__p')], cab = h('header.tor-cab');
  const el = h('section.tor-piz.ta-final', { style: COLORES }, cab, h('div.ta-final__m', lados[0], caja, lados[1]), h('footer'));
  const board = mountBoard(caja, { readOnly: true, coords: true });
  let ultimo = null, puesto = '';

  function tablero() {
    const g = env.tour.cup.final, x = env.tablero(g.n);
    if (!x || puesto === `${x.b}${x.t}`) return;
    puesto = `${x.b}${x.t}`; board.set({ ...posDe(x), turn: x.t });
  }
  function pinta() {
    const { tour } = env, g = tour.cup.final, t = env.mesa(g.n), x = env.tablero(g.n), [w, b] = t ? [t.white, t.black] : g.ids, corta = g.leg === 2;
    const lado = (node, id, c, k) => { const p = env.person(id), on = t?.state === 'playing' && x?.t === c; node.className = `ta-final__p${on ? ' es-turno' : ''}`; mount(node, h('div.ta-final__c', on ? rayos('#FFD34D') : null, Cara(p), rey(c)), Nombre(p), t && x ? Reloj(env, g.n, k) : null, h('span.ta-final__toca', on ? 'Le toca' : '\u00a0')); };
    mount(cab, h('div', h('h1', { tabindex: '-1' }, corta ? 'La Gran Final: la partida cortita' : 'La Gran Final')), chapa('Por la Copa de Ajedrez'));
    lado(lados[0], w, 'w', 0); lado(lados[1], b, 'b', 1);
    tablero();
    el.lastChild.replaceWith(Pie(hoy(env), ultimo ? Suceso(ultimo) : corta && g.first !== null ? `Si volvéis a empatar, la Copa es para ${env.person(g.first).name}, que llegó por delante` : 'Si hay empate, otra partida cortita', dato('ojo', otras(env))));
    env.encoge(el);
  }
  pinta();
  return {
    el, update: pinta,
    boards(changed) { if (changed.some((x) => x.n === env.tour.cup.final.n)) pinta(); },
    tick() { relojes(env, el); },
    moment(m) { ultimo = m; pinta(); },
    lee: () => { const g = env.tour.cup.final; return `La Gran Final: ${env.person(g.ids[0]).name} y ${env.person(g.ids[1]).name}.`; },
    destroy() { board.destroy(); },
  };
}

export function Empate(env) {
  const el = h('section.tor-piz.tor-presenta.ta-presenta', { style: COLORES });
  function pinta() {
    const g = env.tour.cup.final, t = env.mesa(g.n), [w, b] = t ? [t.black, t.white] : [g.ids[1], g.ids[0]];      // en la cortita, los colores van cambiados
    const card = (id, c) => { const p = env.person(id); return h('div.tor-presenta__quien', h('div.tor-presenta__cara', Cara(p, { animated: true }), h('span.ta-presenta__rey', rey(c))), Nombre(p), h('p', c === 'w' ? 'Ahora, con blancas' : 'Ahora, con negras')); };
    el.replaceChildren(h('header', h('p', 'La Gran Final'), h('h1', { tabindex: '-1' }, '¡Empate!')),
      h('div.tor-presenta__medio', { dataset: { n: 2 } }, card(w, 'w'), h('div.ta-corta', icon('reloj', { size: null }), h('b', String(SHORT)), h('span', 'minutos', h('br'), 'por persona')), card(b, 'b')),
      h('p.ta-presenta__pie', icon('recargar', { size: null }), h('span', h('b', 'Otra partida cortita, con los colores cambiados.'), g.first !== null ? ` Si hay otro empate, la Copa es para ${env.person(g.first).name}, que llegó por delante.` : '')));
    env.encoge(el);
  }
  pinta();
  return { el, update: pinta, shown() { env.suena('reveal'); }, lee: () => '¡Empate! Otra partida cortita, con los colores cambiados.' };
}

export function FinalAcabada(env) {
  const el = h('section.tor-piz.tor-presenta.ta-presenta.tap-acabada', { style: COLORES });
  function pinta() {
    const g = env.tour.cup.final, n = enJuego(env.tour).length;
    const card = (id) => { const p = env.person(id); return h('div.tor-presenta__quien', h('div.tor-presenta__cara', Cara(p)), Nombre(p), h('p', 'Finalista')); };
    el.replaceChildren(h('header', h('p', 'La Gran Final ha terminado'), h('h1', { tabindex: '-1' }, '¡Enseguida la vemos!')),
      h('div.tor-presenta__medio', { dataset: { n: 2 } }, card(g.ids[0]), h('div.tor-presenta__copa', rayos('#FFD34D'), copaAjedrez({ animated: true })), card(g.ids[1])),
      h('p.ta-presenta__pie', icon('reloj', { size: null }), h('span', h('b', n === 1 ? 'Queda 1 partida.' : `Quedan ${n} partidas.`), ' Cuando acaben, las últimas jugadas de la final y… ¡la Copa!')));
    env.encoge(el);
  }
  pinta();
  return { el, update: pinta, lee: () => 'La Gran Final ha terminado. ¡Enseguida la vemos!' };
}
