// Mapa 17 · El tren nocturno. Noche de luna: el andén, el vagón comedor, el coche cama y la locomotora echando humo.
// El fondo es una ilustración. La senda es la alfombra roja del andén.
import { P, C, R, f, stroke, starD } from '../kit.js';
import { POINTS } from '../puntos.js';
import { destellos, enElGato, humo, luz } from '../vida.js';

const maleta = (k, x, y, w, h, c) => [R(x + w / 2 - 12, y - 11, 24, 16, 5, null, stroke('#5A3416', 5)), R(x, y, w, h, 8, k.v(c), k.o(c, 4)), P(`M${x + w * 0.22} ${y + 3}V${y + h - 3}M${x + w * 0.78} ${y + 3}V${y + h - 3}`, null, stroke('#F2D08A', 6)), P(`M${x + 8} ${y + 7}H${x + w - 8}`, null, stroke('#FFFFFF', 3, { opacity: 0.4 }))];

export function pinta(k) {
  k.foto('#252D64', '#554A85', '#4C4A5C', '#6D8197');
  const ruta = [[-60, 1150], ...POINTS.tren, [2460, 1000]];
  k.pinta(k.senda(ruta, [['#101638', 98, { transform: 'translate(0 9)', opacity: 0.45 }], ['#6B3A12', 92], ['#E9B44C', 84], ['#8A1F33', 72], ['#BE3444', 66], ['#D24C58', 42, { transform: 'translate(-2 -4)', opacity: 0.55 }]]));
  k.pinta(P(k.along(ruta, 46).map((p) => starD(f(p.x), f(p.y), 10, 4.6)).join(''), '#F6CF7C', { opacity: 0.8 }), P(k.tiles(k.along(ruta, 19).flatMap((p) => [30, -30].map((v) => [...k.side(p, v), p.a + 45, 6, 6])), 0), '#F6CF7C', { opacity: 0.8 }));
  luz(k, 780, 730, 200, '#FFC45E', 0.42); luz(k, 1000, 730, 170, '#FFC45E', 0.36, 1.5); luz(k, 1390, 730, 200, '#FFC45E', 0.42, 0.7); luz(k, 1610, 730, 160, '#FFC45E', 0.36, 2.2); luz(k, 330, 770, 200, '#FFC45E', 0.42, 2.8);
  luz(k, 2262, 748, 170, '#FFE9A8', 0.7, 0, 3); luz(k, 1580, 190, 190, '#FFF3C9', 0.4, 0, 7);
  humo(k, 2184, 612, 1.1, '#E3E4F6', 0.4, 0, 4); humo(k, 2166, 580, 1.5, '#C9CCEA', 0.32, 1.6, 4.6); humo(k, 1956, 632, 0.6, '#E3E4F6', 0.45, 2.4, 4);
  k.figura([878, 872, 170, 122], [k.gato(930, 984, 0.94, '#C9C4DC'), enElGato(930, 984, 0.94, 1, [P('M-30-88Q-32-116 0-116Q30-116 28-88Q0-98-30-88Z', k.v('#2F6B52'), k.o('#1F5B42', 4)), P('M-32-88Q0-100 30-88L34-80Q0-90-36-80Z', '#E9B44C', stroke('#6B3A12', 3.4)), C(0, -105, 5, '#FFE27A', stroke('#6B3A12', 2.4))]), k.sombra(1010, 984, 34, 6), maleta(k, 978, 944, 62, 40, '#C8763A')], 'cru-mece', { dur: 6, origen: '32% 94%' });
  k.figura([900, 60, 230, 130], [P('M910 180L1070 94', null, stroke('#FFFFFF', 5, { opacity: 0.7 })), P(starD(1082, 88, 16, 7), '#FFF3B0')], 'cru-fugaz', { dur: 11 });
  destellos(k, [[180, 140, 11], [560, 300, 9], [980, 178, 13], [1370, 140, 11], [1720, 390, 12], [2110, 110, 11], [2290, 250, 10]], '#FFFDF0');
}

export const tarjeta = (k) => k.sello('tren', '#2A2F66', '#4A3F7E', '#54496A');
