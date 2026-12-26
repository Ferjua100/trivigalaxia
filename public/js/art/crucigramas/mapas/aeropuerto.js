// Mapa 18 · El aeropuerto. Mañana despejada: la terminal, el embarque, el avión y la torre de control.
// El fondo es una ilustración. La senda es una cinta de equipajes con sus maletas.
import { P, C, g, f, stroke } from '../kit.js';
import { POINTS } from '../puntos.js';
import { luz, nube } from '../vida.js';

const gaviota = (k, x, y, s) => P(`M${x - 30 * s} ${y - 8 * s}Q${x - 14 * s} ${y - 20 * s} ${x} ${y}Q${x + 14 * s} ${y - 20 * s} ${x + 30 * s} ${y - 8 * s}`, null, stroke('#5C7FA8', 6 * s));

export function pinta(k) {
  k.foto('#82D2FC', '#C7DDE7', '#C9BDB5', '#DDD1C3');
  const ruta = [[-60, 960], ...POINTS.aeropuerto, [2460, 1110]];
  k.pinta(k.senda(ruta, [['#5B5468', 100, { transform: 'translate(0 10)', opacity: 0.35 }], ['#4B5470', 96], ['#C9D2E2', 88], ['#8E99B4', 80], ['#3A4159', 72]]));
  k.pinta(P(k.tiles(k.along(ruta, 26).map((p) => [p.x, p.y, p.a, 21, 68]), 4), k.vv('#5D6685', '#4A5270')), P(k.along(ruta, 26).map((p) => { const [a, b] = k.side(p, -28, -7), [c, e] = k.side(p, 28, -7); return `M${f(a)} ${f(b)}L${f(c)} ${f(e)}`; }).join(''), null, stroke('#7F8AAC', 2.5)));
  // flechas amarillas: hacia dónde va la cinta
  k.pinta(P(k.along(ruta, 78, 1, 39).map((p) => { const q = (u, v) => k.side(p, v, u).map(f).join(' '); return `M${q(-9, -17)}L${q(9, 0)}L${q(-9, 17)}`; }).join(''), null, stroke('#FFD23F', 8)));
  k.pinta(g({ fill: '#FFFFFF', ...stroke('#4B5470', 2) }, k.along(ruta, 52).flatMap((p) => [40, -40].map((v) => { const [x, y] = k.side(p, v); return C(f(x), f(y), 3.6, false); }))));
  // luces de la torre, señalero y pájaros
  luz(k, 2088, 150, 60, '#FF6B5E', 0.85, 0, 2); luz(k, 2106, 292, 150, '#FFFFFF', 0.4, 1, 5); luz(k, 1312, 750, 70, '#FFFFFF', 0.5, 2, 5);
  k.figura([1068, 800, 110, 136], [k.vecino(1120, 928, 1.04, { ropa: '#FF8A2B', piel: '#C98D62', pelo: '#3A2A2A', brazo: 'sube', mood: 'happy', extra: [P('M-24-30H24M-12-50V-10M12-50V-10', null, stroke('#FFF3A0', 5)), P('M38-72L48-104', null, stroke('#9A2B12', 13)), P('M38-72L48-104', null, stroke('#FF5B3D', 7)), P('M-32-12L-42 12', null, stroke('#9A2B12', 13)), P('M-32-12L-42 12', null, stroke('#FF5B3D', 7)), P('M-28-78A28 28 0 0 1 28-78', null, stroke('#2F5FA8', 8)), C(-27, -72, 8, '#4F86D8', stroke('#23457E', 3)), C(27, -72, 8, '#4F86D8', stroke('#23457E', 3))] })], 'cru-mece', { dur: 3.4, origen: '50% 94%' });
  k.figura([420, 300, 150, 80], [gaviota(k, 460, 350, 0.9), gaviota(k, 530, 326, 0.66)], 'cru-cruza', { dur: 60, dl: 12, '--de': '-380%', '--a': '1380%' });
  k.figura([1240, 330, 300, 130], [nube(k, 1390, 410, 0.9, '#FFFFFF', 0.95, '#EAF4FC')], 'cru-bruma', { dur: 48 });
}

export const tarjeta = (k) => k.sello('aeropuerto', '#A9DBF6', '#DDE9EE', '#D3C7BC');
