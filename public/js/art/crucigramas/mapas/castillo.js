// Mapa 13 · El castillo encantado. Atardecer: el puente levadizo, el patio del pozo, el gran salón y la torre donde duerme el dragón.
// El fondo es una ilustración. La senda es un empedrado con musgo.
import { P, C, g, stroke } from '../kit.js';
import { POINTS } from '../puntos.js';
import { destellos, humo, luz, mariposa } from '../vida.js';

/** Fantasma simpático con su farolillo. */
const fantasma = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [
  P('M-40 40Q-46-62 0-64Q46-62 40 40Q28 26 20 40Q10 54 0 40Q-10 26-20 40Q-30 54-40 40Z', k.vv('#FFFFFF', '#CFC6F5', 0.96, 0.8), stroke('#7E6DB8', 4.5)),
  P('M-26-30Q-20-50-4-53', null, stroke('#FFFFFF', 6)), k.cara(-2, -20, 1.05, { c: '#43337A', mood: 'happy' }),
  P('M34-6Q50-8 54 4', null, stroke('#7E6DB8', 14)), P('M34-6Q50-8 54 4', null, stroke('#EDE8FF', 7)),
  P('M54 4V14', null, stroke('#5B4A2E', 3)), P('M44 14H64L61 40H47Z', k.vv('#FFF7C2', '#FFC14A'), stroke('#6E4A1C', 4)), C(54, 28, 5, '#FFFFFF'),
]);

export function pinta(k) {
  k.foto('#A99FDC', '#E6BFB0', '#B59C92', '#9FBF56');
  const ruta = [[-60, 1150], ...POINTS.castillo, [2460, 1110]];
  k.pinta(k.senda(ruta, [['#2F5A22', 100, { transform: 'translate(0 9)', opacity: 0.35 }], ['#6E9440', 94], ['#7C7690', 82], ['#A39DB4', 72]]));
  const fila = [[], [], []];
  k.along(ruta, 24).forEach((p) => [-24, 0, 24].forEach((v, i) => fila[(p.n * 2 + i * ((p.n % 3) + 1)) % 3].push([...k.side(p, v, p.n % 2 ? 6 : -4), p.a + (i - 1) * 3, 20, 20])));
  k.pinta(fila.map((l, i) => P(k.tiles(l, 7), ['#D9D3E4', '#C4BCD4', '#EAE5F0'][i], stroke('#8A83A0', 2))));
  k.along(ruta, 118, 1, 60).forEach((p) => { const s = p.n % 2 ? 1 : -1, [x, y] = k.side(p, s * 46); if (y < 1210) k.pinta(k.hierba(x, y + 8, 0.85, p.n % 3 ? '#5B8F35' : '#76A844'), p.n % 3 ? null : k.flor(x + 20, y + 4, 0.62, ['#C9A2F2', '#FFFFFF', '#FF9DBE'][p.n % 4 % 3])); });
  // la magia del sitio
  luz(k, 1366, 830, 120, '#FFD36B', 0.6); luz(k, 1872, 830, 110, '#FFD36B', 0.55, 1.6); luz(k, 1618, 850, 190, '#FFC45E', 0.5, 0.8, 5);
  luz(k, 870, 890, 70, '#FFD36B', 0.45, 2.2);
  humo(k, 1922, 262, 0.8, '#E9FFE0', 0.75, 0, 4.4); humo(k, 1908, 268, 0.55, '#FFFFFF', 0.75, 2.2, 4.4);
  k.figura([686, 660, 150, 150], [fantasma(k, 752, 736, 0.92)], 'cru-flota', { dur: 6 });
  mariposa(k, 1236, 930, 0.9, '#FFB13D'); mariposa(k, 430, 900, 0.75, '#8FD8FF', 2);
  destellos(k, [[250, 960, 13], [560, 976, 11], [1700, 560, 13], [2240, 300, 14], [1120, 330, 12]], '#FFF6C9');
}

export const tarjeta = (k) => k.sello('castillo', '#A99FDC', '#C9A9C6', '#A79AA6');
