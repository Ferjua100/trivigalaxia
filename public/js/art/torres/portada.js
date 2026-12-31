// Torres · LOS DIBUJOS DE LA CASA (docs/TORRES.md §4): su escena en «¿A qué jugamos hoy?» y la torre suelta del panel del profe.
// No usa nada de los dibujos del juego, que solo se bajan al jugar.
//
//   escenaTorres()        lo que va dentro de su tarjeta (art/crucigramas/portal.js), 640 × 460. Lo coloca portal.css
//   torreEl(bando)        una torre con su estrella: 'casa' (azul) u 'otro' (coral)
import { h } from '../../core/dom.js';
import { root, P, C, E, R, g, defs, el, starD, stroke, rng } from '../core.js';
import { kit } from '../crucigramas/kit.js';
import { guideEl } from '../guias/index.js';

const put = (svg, ...nodes) => { for (const n of nodes.flat(5)) if (n) svg.append(n); return svg; };
const BANDOS = { casa: { base: '#3F8CFF', techo: '#2A5BD8', borde: '#173A94' }, otro: { base: '#FF8A6B', techo: '#E2513F', borde: '#8E2A2A' } };

export function torreEl(bando = 'casa') {
  const { base, techo, borde } = BANDOS[bando], d = defs(), k = kit(d), o = k.o(borde, 5);
  return put(root('0 0 130 190'), d.el, E(65, 180, 54, 8, '#0A1838', { opacity: 0.35 }),
    P('M26 176L36 92H94L104 176Q65 186 26 176Z', k.h('#F4F0FF', 0, 0.22), k.o('#7C78A8', 5)),
    P('M40 116H58M70 116H88M36 146H50M62 146H80M56 131H72', null, stroke('#B9B4DA', 4)),
    P('M52 178V152Q52 138 65 138T78 152V178Q65 181 52 178Z', '#4A3A78', k.o('#2C2154', 4)),
    P('M22 96V62H40V72H56V62H74V72H90V62H108V96Q65 106 22 96Z', k.v(base, 0.22, 0.16), o), P('M30 88Q65 96 100 88', null, stroke('#FFFFFF', 4, { opacity: 0.45 })),
    P('M65 68V20', null, stroke('#5A4A86', 6)), P('M65 22Q82 14 100 24Q90 34 100 46Q82 38 65 46Z', k.v(techo, 0.2, 0.1), k.o(borde, 4)),
    P(starD(65, 18, 14, 6.4, 5), k.v('#FFD84A', 0.2, 0.12), k.o('#B97A00', 3.5)));
}

/** Una carta con su operación, como las de jugar. */
function carta(texto, color, borde) {
  const d = defs(), k = kit(d);
  return put(root('0 0 116 150'), d.el, R(6, 9, 104, 138, 18, '#0A1838', { opacity: 0.35 }), R(6, 4, 104, 138, 18, k.v('#FFFDF4', 0, 0.08), k.o(borde, 6)), R(16, 14, 84, 74, 12, k.v(color, 0.24, 0.14)),
    P(starD(58, 51, 27, 12.5, 5), '#FFF6D0', k.o(borde, 3.5)), P('M22 24Q40 18 60 19', null, stroke('#FFFFFF', 5, { opacity: 0.7 })),
    el('text', { x: 58, y: 124, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': 33, fill: '#2B1F5E' }, texto));
}

const pieza = (cls, nodo) => h('span.cru-juego__pieza', { class: cls }, nodo);
/** Atardecer en un planeta: un río con su puente y una torre a cada lado. */
export function escenaTorres() {
  const d = defs(), k = kit(d), q = rng('torres'), s = root('0 0 640 460', { cls: 'cru-juego__lamina' });
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  put(s, d.el, R(0, 0, 640, 460, 0, d.lin(['#122A6B', [0.45, '#2F74B8'], [0.75, '#8FDCE0']])), k.halo(320, 250, 300, '#E9FFF2', 0.75),
    P(Array.from({ length: 36 }, () => starD(q.r(0, 640), q.r(0, 190), q.r(1.6, 4.8), 1)).join(''), '#FFFFFF', { opacity: 0.8 }),
    C(556, 74, 34, k.r('#FFD9A0'), k.o('#D9925A', 4)), E(556, 76, 58, 11, null, stroke('#FFF1CF', 5, { opacity: 0.85 })),
    k.nube(74, 92, 0.5, '#FFFFFF', 0.75), k.nube(420, 54, 0.4, '#FFFFFF', 0.6),
    P('M-10 300Q90 236 190 282T400 262T650 292V460H-10Z', '#4FA79B', { opacity: 0.75 }),
    P('M-20 470V330Q150 296 320 322T660 326V470Z', k.vv('#8BDB74', '#3E9E5E'), k.o('#2F7F4C', 5)), P('M-10 340Q150 306 300 328', null, stroke('#E4FFD2', 6, { opacity: 0.6 })),
    // el río y el puente
    P('M286 322Q330 360 268 396T300 470H392Q346 424 382 392T350 324Z', k.vv('#7FE3F5', '#2F8FD0'), k.o('#2670A8', 4)), P('M306 350q12-7 24 0M296 436q14-8 28 0', null, stroke('#FFFFFF', 4, { opacity: 0.8 })),
    P('M236 400Q326 362 420 398L416 420Q326 386 240 422Z', k.v('#D99A55', 0.2, 0.2), k.o('#8A5426', 5)), P('M270 389V409M306 381V400M344 381V400M382 387V406', null, stroke('#8A5426', 4)),
    E(178, 422, 74, 15, '#2F8550', { opacity: 0.5 }), E(462, 422, 74, 15, '#2F8550', { opacity: 0.5 }));
  return [s, pieza('es-torre-1', torreEl('casa')), pieza('es-torre-2', torreEl('otro')), pieza('es-carta-1', carta('6 × 4', '#8C6BE0', '#4B2FA0')), pieza('es-carta-2', carta('15 + 8', '#FF9B4A', '#B5561A')),
    pieza('es-lumi', guideEl({ size: null, mood: 'cheer', animated: false }))];
}
