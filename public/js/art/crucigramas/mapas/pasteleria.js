// Mapa 14 · La pastelería. Por dentro, recién abierta: el mostrador, el horno de ladrillo, el obrador y la tarta de cinco pisos.
// El fondo es una ilustración. La senda son baldosas de azúcar de colores entre dos cordones de nata.
import { P, C, E, g, f, stroke } from '../kit.js';
import { POINTS } from '../puntos.js';
import { destellos, humo, luz } from '../vida.js';

/** Ratón con gorro de cocina y una magdalena. */
const raton = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [
  k.sombra(0, 2, 36, 8), P('M26-8Q58-4 56-28Q54-40 64-46', null, stroke('#8A6F78', 9)), P('M26-8Q58-4 56-28Q54-40 64-46', null, stroke('#F0B7C0', 4)),
  P('M-26-2Q-30-46 0-48Q30-46 26-2Q0 6-26-2Z', k.r('#C9BFC9'), k.o('#A99DAC', 4)), P('M-16-4Q-18-34 0-36Q18-34 16-4Q0 2-16-4Z', '#FFFFFF', stroke('#C9A9B4', 3)),
  C(-26, -84, 15, k.r('#C9BFC9'), k.o('#A99DAC', 4)), C(26, -84, 15, k.r('#C9BFC9'), k.o('#A99DAC', 4)), C(-26, -84, 7.5, '#FFB3C4'), C(26, -84, 7.5, '#FFB3C4'),
  E(0, -62, 30, 25, k.r('#D6CDD6'), k.o('#A99DAC', 4)), k.cara(0, -64, 0.95), E(0, -55, 4.4, 3.2, '#E86A8A'),
  P('M-19-82Q-34-100-18-110Q-10-124 4-116Q22-122 24-106Q34-94 19-82Z', k.vv('#FFFFFF', '#E6E1F0'), stroke('#9A90B4', 4)), P('M-19-83Q0-76 19-83', null, stroke('#9A90B4', 4)),
  P('M-34-22L-30-4H-12L-8-22Z', '#E8A35C', stroke('#8A5226', 3.4)), P('M-38-22Q-38-40-21-40Q-4-40-4-22Z', '#FF9DBE', stroke('#A83E66', 3.4)), C(-21, -42, 5, '#E63946', stroke('#8E1220', 2.4)),
]);

export function pinta(k) {
  k.foto('#DCC49A', '#E2BB88', '#F8D9A2', '#FDDEA4');
  const ruta = [[-60, 1130], ...POINTS.pasteleria, [2460, 1010]], A = '#B4697E';
  k.pinta(k.senda(ruta, [['#8A4B2E', 98, { transform: 'translate(0 9)', opacity: 0.28 }], [A, 96], ['#FFF9F0', 88], ['#F6D9D2', 72]]));
  const cs = ['#FFB3CB', '#A9E4DC', '#FFE08A', '#CDB8F5'], loseta = [[], [], [], []];
  k.along(ruta, 33).forEach((p) => [-17, 17].forEach((v, i) => loseta[(p.n + i * 2) % 4].push([...k.side(p, v), p.a, 28, 29])));
  k.pinta(loseta.map((l, i) => P(k.tiles(l, 8), cs[i], stroke('#FFFFFF', 2.5))));
  k.pinta(g({ fill: '#FFFFFF', opacity: 0.75 }, k.along(ruta, 33).flatMap((p) => [-17, 17].map((v) => { const [x, y] = k.side(p, v); return E(x - 6, y - 8, 5, 3, false); }))));
  // cordón de nata y confites en el borde
  k.pinta(g({ fill: '#FFFDF8', ...stroke('#E3B9B4', 2.4) }, k.along(ruta, 17).flatMap((p) => [42, -42].map((v) => { const [x, y] = k.side(p, v); return C(f(x), f(y), 8.5, false); }))));
  k.pinta(k.along(ruta, 68).flatMap((p) => [42, -42].map((v, i) => { const [x, y] = k.side(p, v); return C(f(x), f(y - 2), 4.6, ['#E63946', '#4FB7C4', '#8E5BD0'][(p.n + i) % 3]); })));
  luz(k, 966, 440, 220, '#FFB648', 0.62, 0, 3); luz(k, 966, 758, 110, '#FF9A3D', 0.5, 1, 2.6);
  humo(k, 966, 452, 0.7, '#FFF3DC', 0.4);
  humo(k, 1836, 520, 0.7, '#FFFFFF', 0.6, 1.2, 6);
  k.figura([636, 760, 120, 150], [raton(k, 694, 902, 1)], 'cru-salta', { dur: 5 });
  destellos(k, [[2046, 300, 15], [2262, 330, 13], [2010, 560, 13], [2280, 600, 15], [2136, 206, 16], [96, 296, 12], [470, 540, 12]], '#FFFFFF');
}

export const tarjeta = (k) => k.sello('pasteleria', '#E4EBD2', '#EFD3B4', '#F6D9A6');
