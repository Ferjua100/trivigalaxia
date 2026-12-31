// Clásicos · AJEDREZ · TORNEO · LA PIZARRA: ¡jaque mate! (docs/TORNEO-AJEDREZ.md §6.6). Ocupa la pizarra 5 segundos como mucho y se quita sola: lo
// pone y lo quita directo.js. Solo se nombra a quien gana. Nunca tapa la final ni una semifinal: esas pantallas no lo usan.
import { h } from '/js/core/dom.js';
import { Cara, confeti, rayos } from '/js/ui/torneo/piezas.js';
import { COLORES, mini } from '/js/ui/torneo-ajedrez/piezas.js';
import { Nombre } from './barra.js';

/** @param {{ m: { id: number, text: string }, t: { n: number }, x: object|null }} o el momento, su mesa y su tablero, si ha llegado */
export function Mate(env, { m, t, x }) {
  const p = env.person(m.id);
  const el = h('section.ta-mate', { style: COLORES, role: 'status' }, confeti({ n: 70, seed: `mate-${t.n}` }), h('div.ta-mate__t', x ? mini({ ...x, mate: true, label: 'El jaque mate' }) : null),
    h('div.ta-mate__x', h('p.ta-mate__m', `Tablero ${t.n}`), h('h1', '¡Jaque', h('br'), 'mate!'), h('div.ta-mate__q', rayos('#FFD34D'), Cara(p, { animated: true })), Nombre(p), /mate/i.test(m.text) ? null : h('p', m.text)));
  return { el };
}
