// Mapa 16 · El pueblo del oeste. Tarde de sol en el desierto: la diligencia, las tiendas, el corral y la mina.
// El fondo es una ilustración. La senda es una acera de tablones.
import { P, C, g, f, stroke } from '../kit.js';
import { POINTS } from '../puntos.js';
import { destellos, enElGato, luz, nubes } from '../vida.js';

const matojo = (k, x, y, r) => g({ transform: `translate(${x} ${y})` }, [
  C(0, 0, r, '#C99A55', stroke('#7A4E22', 4)), P(`M${-r * .8}-${r * .3}Q0-${r * .9} ${r * .8}-${r * .2}M${-r * .9} ${r * .2}Q0 ${r * .8} ${r * .85} ${r * .3}M-${r * .3}-${r * .85}Q${r * .7} 0-${r * .2} ${r * .9}M${r * .4}-${r * .8}Q-${r * .8} 0 ${r * .3} ${r * .85}M-${r * .7} 0H${r * .6}`, null, stroke('#7A4E22', 4)),
  P(`M-${r * .6}-${r * .5}Q-${r * .1}-${r * .9} ${r * .3}-${r * .7}`, null, stroke('#F0CC8A', 5)),
]);

export function pinta(k) {
  k.foto('#BBD2BF', '#E0A170', '#FED27E', '#FCC571');
  const ruta = [[-60, 1010], ...POINTS.oeste, [2460, 940]];
  k.pinta(k.senda(ruta, [['#8A4A1C', 98, { transform: 'translate(0 11)', opacity: 0.35 }], ['#6E3F1E', 90]]));
  const tab = [[], [], []]; k.along(ruta, 23).forEach((p) => tab[(p.n * 2 + (p.n % 5 > 2)) % 3].push([p.x, p.y, p.a + ((p.n * 7) % 5 - 2), 21, 88 + ((p.n * 5) % 4) * 3]));
  k.pinta(tab.map((l, i) => P(k.tiles(l, 3), ['#D09455', '#BC7F45', '#DFA766'][i], stroke('#6E3F1E', 3))));
  k.pinta(P(k.along(ruta, 23).map((p) => { const [a, b] = k.side(p, -26, -4), [c, e] = k.side(p, -4 + (p.n % 3) * 6, -4); return `M${f(a)} ${f(b)}L${f(c)} ${f(e)}`; }).join(''), null, stroke('#F6D09A', 3, { opacity: 0.75 })));
  k.pinta(g({ fill: '#5B3216' }, k.along(ruta, 23).flatMap((p) => [-36, 36].map((v) => { const [x, y] = k.side(p, v); return C(f(x), f(y), 2.8, false); }))));
  nubes(k, [[700, 150, 0.6], [1900, 110, 0.5]], '#FFF1DC', 0.85);
  k.figura([1190, 800, 110, 116], [k.gato(1240, 908, 0.92, '#F0C080'), enElGato(1240, 908, 0.92, 1, [P('M-46-90Q-2-108 44-90Q30-78-2-80Q-34-78-46-90Z', k.v('#A8683A'), k.o('#8A4E26', 4)), P('M-24-90Q-26-120-10-118Q-2-110 8-118Q24-120 22-90Q0-98-24-90Z', k.v('#B97844'), k.o('#8A4E26', 4)), P('M-24-94Q0-102 22-94', null, stroke('#D64550', 6)), P('M-24-34Q0-22 28-34L16-16Q2-6-8-16Z', '#D64550', k.o('#B3262C', 3.4))])], 'cru-mece', { dur: 5, origen: '50% 94%' });
  k.figura([24, 838, 64, 64], [matojo(k, 56, 870, 25)], 'cru-matojo', { dur: 26, '--a': '3700%' });
  luz(k, 2270, 800, 110, '#FFE27A', 0.6);
  destellos(k, [[2240, 776, 15], [2290, 790, 12], [2266, 764, 11], [1860, 830, 10]], '#FFFDE0');
}

export const tarjeta = (k) => k.sello('oeste', '#FBDDA6', '#EFB277', '#F3BC6E');
