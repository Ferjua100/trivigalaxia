// Mapa 20 · La granja. Mañana de verano: el gallinero, el establo, el tractor y el granero con su molino.
// El fondo es una ilustración. La senda es el camino de tierra, con las rodadas del tractor.
import { P, C, E, g, f, stroke } from '../kit.js';
import { POINTS } from '../puntos.js';
import { humo, luz, mariposa, nubes } from '../vida.js';

const pollito = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [
  P('M-5 0V8M7 0V8', null, stroke('#D9822B', 3.4)), P('M-22-14L-32-24L-18-24Z', '#FFD23F', k.o('#F2B632', 3)), P('M-24-16Q-22 3 2 3Q24 2 24-18Q26-40 8-40Q-6-40-8-27Q-20-28-24-16Z', k.r('#FFDC4A'), k.o('#F2A62A', 3.6)),
  P('M23-28L34-24L23-19Z', '#FF9A2E', k.o('#E07A1E', 2.6)), C(13, -28, 3.6, '#2A2350'), C(14.2, -29.4, 1.3, '#FFFFFF'), P('M-12-16Q-4-8 6-14Q2-22-10-22Z', '#F2B632', { opacity: 0.8 }),
]);
const abeja = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [E(-4, -17, 9, 13, '#E8F7FF', stroke('#7FA2CC', 2.6, { transform: 'rotate(-18)' })), E(10, -16, 8, 12, '#FFFFFF', stroke('#7FA2CC', 2.6, { transform: 'rotate(14)' })), E(0, 0, 19, 13.5, '#FFD23F', stroke('#6B4A12', 3.4)), P('M-6-12V12M5-12.5V12.5', null, stroke('#6B4A12', 5)), C(13, -3, 2.6, '#2A2350')]);

export function pinta(k) {
  k.foto('#CECFEB', '#D3C08E', '#B9CA52', '#98BB51');
  const ruta = [[-60, 1060], ...POINTS.granja, [2460, 1040]];
  k.pinta(k.senda(ruta, [['#4E7A22', 102, { transform: 'translate(0 6)', opacity: 0.35 }], ['#A8713C', 94], ['#D9A768', 84], ['#E8C188', 50]]));
  // rodadas del tractor
  for (const v of [-22, 22]) k.pinta(P(k.tiles(k.along(ruta, 15).map((p) => [...k.side(p, v), p.a + (p.n % 2 ? 28 : -28), 6, 21]), 2), '#B98045', { opacity: 0.8 }));
  k.pinta(g({ fill: '#F6DDB0' }, k.along(ruta, 41).map((p) => { const [x, y] = k.side(p, ((p.n * 7) % 5 - 2) * 5); return E(f(x), f(y), 5, 3.4, false); })));
  k.along(ruta, 57, 1, 20).forEach((p) => { const s = p.n % 2 ? 1 : -1, [x, y] = k.side(p, s * 46); if (y < 1215) k.pinta(k.hierba(x, y + 9, 0.8, p.n % 3 ? '#6FA336' : '#89B945'), p.n % 4 ? null : k.flor(x + 20, y + 3, 0.64, ['#FFFFFF', '#FFB3CB', '#FFE27A'][p.n % 3])); });
  nubes(k, [[520, 150, 0.5], [1500, 120, 0.44]], '#FFFFFF', 0.85);
  humo(k, 1470, 590, 0.8, '#FFFFFF', 0.6, 0, 4.4); humo(k, 1476, 566, 0.6, '#FFFFFF', 0.6, 2, 4.4);
  k.figura([330, 836, 64, 60], [pollito(k, 362, 884, 0.94)], 'cru-salta', { dur: 3.4 });
  k.figura([402, 850, 56, 52], [pollito(k, 430, 892, 0.8)], 'cru-salta', { dur: 3.4, dl: 0.6 });
  k.figura([660, 852, 56, 52], [pollito(k, 688, 894, 0.8)], 'cru-salta', { dur: 4, dl: 1.6 });
  mariposa(k, 1130, 700, 0.8, '#FF9DBE'); mariposa(k, 2330, 850, 0.8, '#8FD8FF', 2);
  k.figura([1890, 640, 70, 56], [abeja(k, 1925, 676, 0.9)], 'cru-aletea', { dur: 5, dl: 1 });
  luz(k, 2196, 60, 300, '#FFF3C4', 0.4, 0, 8);
}

export const tarjeta = (k) => k.sello('granja', '#EBD9D2', '#E6CF9A', '#A9C458');
