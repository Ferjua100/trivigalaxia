// Mapa 15 · La aldea de la nieve. Anochece: cabañas encendidas, la pista de hielo, el telesilla y el refugio bajo la aurora.
// El fondo es una ilustración. La senda es nieve pisada, con las huellas de quien pasó antes.
import { P, E, g, f, stroke } from '../kit.js';
import { POINTS } from '../puntos.js';
import { caen, humo, luz } from '../vida.js';

const pinguino = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [
  k.sombra(0, 6, 34, 6, 0.2), P('M-26 4H-4M6 4H28', null, stroke('#6E88A8', 5)), E(-14, -2, 12, 6, '#FFB52E', k.o('#F08A24', 3)), E(14, -2, 12, 6, '#FFB52E', k.o('#F08A24', 3)),
  P('M-28-46Q-52-40-54-20Q-40-20-26-30ZM28-46Q52-52 60-38Q46-28 28-30Z', '#3B4A78', k.o('#3B4A78', 3.5)),
  P('M-30-6Q-38-88 0-92Q38-88 30-6Q0 4-30-6Z', k.r('#46578C'), k.o('#3B4A78', 4)), P('M-20-8Q-26-50 0-54Q26-50 20-8Q0-2-20-8Z', '#FFFFFF'), P('M-22-66Q-20-82-2-76Q18-84 22-66Q18-52 0-50Q-18-52-22-66Z', '#FFFFFF'),
  k.cara(0, -68, 0.8, { boca: false }), P('M-7-62H7L0-53Z', '#FFB52E', k.o('#F08A24', 2.6)),
  P('M-31-46Q0-34 31-46L31-35Q0-23-31-35Z', '#D64550', k.o('#D64550', 3.4)), P('M12-34L24-8L10-6L4-31Z', '#E8626C', k.o('#D64550', 3.4)),
]);

export function pinta(k) {
  k.foto('#6FB3CC', '#BCC2D2', '#D6E5EE', '#D4E8F8');
  const ruta = [[-60, 900], ...POINTS.nieve, [2460, 1100]];
  k.pinta(k.senda(ruta, [['#6F93BE', 98, { opacity: 0.4 }], ['#FFFFFF', 92, { transform: 'translate(0 5)' }], ['#9DBBDD', 82], ['#B9D2EC', 74, { transform: 'translate(0 5)' }], ['#CDE0F4', 54, { transform: 'translate(0 5)', opacity: 0.8 }]]));
  // huellas: suela y tacón, izquierda y derecha
  k.pinta(g({ fill: '#7FA2CC' }, k.along(ruta, 31).map((p) => { const v = p.n % 2 ? 13 : -13, [x, y] = k.side(p, v), [a, b] = k.side(p, v, -13); return g({ transform: `rotate(${f(p.a + (v > 0 ? 6 : -6))} ${f(x)} ${f(y)})` }, [E(f(x), f(y), 9.5, 6.5, false), E(f(a), f(b), 4.8, 5, false)]); })));
  k.pinta(k.along(ruta, 74, 1, 30).map((p) => { const s = p.n % 2 ? 1 : -1, [x, y] = k.side(p, s * 45); return P(`M${f(x - 24)} ${f(y + 6)}Q${f(x - 20)} ${f(y - 13)} ${f(x)} ${f(y - 14)}Q${f(x + 20)} ${f(y - 12)} ${f(x + 25)} ${f(y + 6)}Z`, k.vv('#FFFFFF', '#E3EEFA')); }));
  luz(k, 2030, 130, 330, '#8CF5D0', 0.34, 0, 8);
  luz(k, 220, 690, 150, '#FFC55C', 0.5); luz(k, 616, 590, 90, '#FFC55C', 0.45, 1.4); luz(k, 2010, 560, 150, '#FFC55C', 0.5, 0.8); luz(k, 1130, 690, 90, '#FFC55C', 0.5, 2);
  humo(k, 204, 516, 0.9, '#FFFFFF', 0.6); humo(k, 516, 500, 0.7, '#FFFFFF', 0.6, 2); humo(k, 2166, 356, 1, '#FFFFFF', 0.6, 1.2, 6);
  k.figura([790, 726, 110, 110], [pinguino(k, 838, 824, 0.8)], 'cru-pasea', { dur: 15, '--a': '190%' });
  caen(k, [[80, 40, 6], [300, 10, 5], [520, 60, 7], [760, 20, 5], [980, 50, 6], [1210, 10, 7], [1430, 60, 5], [1650, 20, 6], [1870, 50, 7], [2080, 20, 5], [2280, 60, 6], [180, 300, 5], [660, 280, 6], [1120, 320, 5], [1560, 290, 6], [2200, 310, 5]], '#FFFFFF', { dur: 15, dx: '420%', dy: '4600%' });
}

export const tarjeta = (k) => k.sello('nieve', '#7FBFD6', '#C3C4DC', '#D6E5EE');
