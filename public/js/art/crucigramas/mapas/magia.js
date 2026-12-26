// Mapa 19 · La escuela de magia. Dentro de un árbol enorme: las pociones, la biblioteca, el invernadero y el mirador de las estrellas.
// El fondo es una ilustración. La senda es una alfombra morada con estrellas que brillan.
import { P, C, f, starD } from '../kit.js';
import { POINTS } from '../puntos.js';
import { destellos, enElGato, humo, luz, mariposa } from '../vida.js';

export function pinta(k) {
  k.foto('#926A58', '#816B5B', '#9A6754', '#845358');
  const ruta = [[-60, 1060], ...POINTS.magia, [2460, 1060]];
  k.pinta(k.senda(ruta, [['#FFD98A', 118, { opacity: 0.16 }], ['#2A1030', 98, { transform: 'translate(0 8)', opacity: 0.5 }], ['#3B1D5E', 92], ['#F0B94A', 84], ['#4B2A86', 74], ['#6A41B4', 66], ['#8560CF', 40, { transform: 'translate(-2 -4)', opacity: 0.5 }]]));
  k.pinta(P(k.along(ruta, 52).map((p) => starD(f(p.x), f(p.y), 13, 6)).join(''), '#FFE27A'), P(k.along(ruta, 52, 1, 26).flatMap((p) => [17, -17].map((v) => { const [x, y] = k.side(p, v); return starD(f(x), f(y), 6, 2.6); })).join(''), '#D9C2FF'));
  luz(k, 316, 258, 200, '#FFD36B', 0.6); luz(k, 914, 150, 190, '#FFD36B', 0.55, 1.4); luz(k, 1516, 180, 180, '#FFD36B', 0.55, 2.4);
  luz(k, 1374, 290, 160, '#8FF5FF', 0.55, 0.6, 5); luz(k, 1682, 330, 160, '#FFB08A', 0.55, 1.8, 5); luz(k, 2230, 420, 190, '#A9B8FF', 0.4, 0, 7);
  humo(k, 336, 590, 1, '#B9F5E4', 0.7); humo(k, 362, 580, 0.8, '#E6B8FF', 0.7, 2.4);
  k.figura([1016, 766, 120, 134], [k.gato(1070, 892, 0.94, '#5B4A86'), enElGato(1070, 892, 0.94, 1, [P('M-44-88Q0-104 42-88Q22-78-2-79Q-28-78-44-88Z', k.v('#2FA08F'), k.o('#17716A', 4)), P('M-24-90Q-14-124 14-140Q10-116 22-90Q0-98-24-90Z', k.v('#38B7A3'), k.o('#17716A', 4)), P(starD(0, -106, 8, 3.8), '#FFE27A')])], 'cru-mece', { dur: 6, origen: '46% 94%' });
  // luciérnagas
  [[520, 470], [1080, 420], [1260, 640], [1770, 560], [2060, 420], [700, 860], [1890, 860]].forEach(([x, y], i) => k.figura([x - 26, y - 26, 52, 52], [k.halo(x, y, 26, '#FFF0A0', 0.9), C(x, y, 5, '#FFFBD6')], 'cru-aletea', { dur: 7 + i % 3, dl: i * 1.3 }));
  mariposa(k, 1440, 700, 0.8, '#7CE0F5', 1);
  destellos(k, [[250, 360, 12], [196, 470, 11], [1130, 510, 12], [2096, 160, 12], [2280, 330, 11], [2150, 480, 10], [452, 610, 11]], '#FFF6C9');
}

export const tarjeta = (k) => k.sello('magia', '#8A6248', '#A77A55', '#7A4B33');
