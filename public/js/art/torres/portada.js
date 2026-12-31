// Torres · su dibujo en el panel del profe (docs/TORRES.md §4). El del mapa de juegos es /img/mapa/torres.svg, y los de la batalla solo se bajan al jugar.
import { root, P, E, defs, starD, stroke } from '../core.js';
import { kit } from '../crucigramas/kit.js';

const put = (svg, ...nodes) => { for (const n of nodes.flat(5)) if (n) svg.append(n); return svg; };

/** Una torre con su bandera y su estrella. */
export function torreEl() {
  const d = defs(), k = kit(d);
  return put(root('0 0 130 190'), d.el, E(65, 180, 54, 8, '#0A1838', { opacity: 0.35 }),
    P('M26 176L36 92H94L104 176Q65 186 26 176Z', k.h('#F4F0FF', 0, 0.22), k.o('#7C78A8', 5)),
    P('M40 116H58M70 116H88M36 146H50M62 146H80M56 131H72', null, stroke('#B9B4DA', 4)),
    P('M52 178V152Q52 138 65 138T78 152V178Q65 181 52 178Z', '#4A3A78', k.o('#2C2154', 4)),
    P('M22 96V62H40V72H56V62H74V72H90V62H108V96Q65 106 22 96Z', k.v('#3F8CFF', 0.22, 0.16), k.o('#173A94', 5)), P('M30 88Q65 96 100 88', null, stroke('#FFFFFF', 4, { opacity: 0.45 })),
    P('M65 68V20', null, stroke('#5A4A86', 6)), P('M65 22Q82 14 100 24Q90 34 100 46Q82 38 65 46Z', k.v('#2A5BD8', 0.2, 0.1), k.o('#173A94', 4)),
    P(starD(65, 18, 14, 6.4, 5), k.v('#FFD84A', 0.2, 0.12), k.o('#B97A00', 3.5)));
}
