// Qué hace cada cosa cuando se toca. Todas dan un saltito; estas, además, algo suyo. Se dibuja encima de la pieza, con el origen en su pie y la unidad en px de pantalla.
import { pinta, ESTRELLA, BURBUJA, BOLITA, NOTA, CORAZON, HOJA, PAPEL, azarDe as S } from './vida.js';
import { resplandor } from './cielo.js';
import { entre, suave, TAU } from './geometria.js';
const de = (que, ...claves) => claves.map((c) => [c, que]);
/** clave del dibujo → qué hace. Lo que no está aquí, solo salta. */
export const REACCION = new Map([
  ...de('fuego', 'ed/volcan-3'), ...de('humo', 'ed/volcan-1', 'ed/volcan-2', 'd/caldero', 'd/tetera', 'd/hoguera', 'd/antorcha', 'd/casa-jengibre'),
  ...de('despega', 'ed/desierto-1', 'ed/desierto-2', 'ed/desierto-3', 'ed/pradera-1'),
  ...de('chorro', 'd/fuente', 'd/fuente-ballena', 'd/estanque', 'd/piscina', 'd/pozo', 'm/ballena', 's/ballena'), ...de('burbujas', 'ed/mar-1', 'ed/mar-2', 'ed/mar-3', 'd/ancla'),
  ...de('gira', 'd/dado', 'd/globo-terraqueo', 'd/balon', 'd/sistema-solar', 'd/molinillo', 's/ovni', 's/estacion', 's/planeta-anillo'),
  ...de('baila', 'd/robot', 'd/esqueleto', 'd/espantapajaros', 'd/espantapajaros-paja', 'd/osito', 'd/fantasma', 'd/muneco-nieve', 'd/perro-robot', 'd/dino'),
  ...de('notas', 'ed/feria-1', 'ed/feria-2', 'ed/feria-3', 'd/tambor', 'd/piano', 'd/caballito', 'd/reloj-cuco', 'd/guinol'),
  ...de('tesoro', 'd/cofre-loro', 'd/hucha', 'd/copa', 'd/trono', 'd/baul', 'd/piramide', 'ed/jungla-1', 'ed/jungla-2', 'ed/jungla-3'),
  ...de('deseo', 's/cometa', 's/luna-hielo', 'd/bola-nieve', 'd/bombilla', 'd/telescopio', 'd/pilar-estrella', 'd/escalera-estrella', 'ed/cristal-1', 'ed/cristal-2', 'ed/cristal-3', 'ed/nubes-1', 'ed/nubes-2', 'ed/nubes-3'),
  ...de('hojas', 'd/cerezo', 'd/arbol-puerta', 'd/abeto', 'd/casita-pajaros', 's/isla', 'ed/bosque-1', 'ed/bosque-2', 'ed/bosque-3', 'ed/otono-1', 'ed/otono-2', 'ed/otono-3'),
  ...de('confeti', 'd/canon-confeti', 'd/globo-atado', 'd/globo-viaje', 's/globo', 'd/luces', 'd/helado', 'd/carro-globos', 'd/castillo-arena', 'ed/dulces-1', 'ed/dulces-2', 'ed/dulces-3', 'ed/jardin-1', 'ed/jardin-2', 'ed/jardin-3'),
]);
export const queHace = (clave) => REACCION.get(clave) ?? (clave[0] === 'm' ? 'corazones' : null);
export const DURA = 2.1;
/** Cómo se mueve la pieza mientras reacciona, además del saltito: { gira, ax, sx }. t en segundos. */
export function meneo(que, t) {
  const f = suave(t * 5) * suave((DURA - .5 - t) * 3); if (f <= 0) return null;
  if (que === 'despega') return { ax: Math.sin(t * 62) * 1.6 * f, sube: 5 * f };
  if (que === 'baila') return { gira: Math.sin(t * 11) * .16 * f, ax: Math.sin(t * 5.5) * 5 * f };
  if (que === 'gira') return { sx: Math.cos(Math.min(1, t / 1.4) ** .7 * TAU * 2) };
  return null;
}
/** Lo que sale de la pieza. w × h, lo que mide en pantalla; k, el tamaño del mundo. */
export function reaccion(x, que, t, w, h, k) {
  const base = x.globalAlpha, saca = (n, f) => { for (let i = 0; i < n; i++) { const u = t * (1.05 + .5 * S(i, 61)) - i / n * .7; if (u > 0 && u < 1) f(i, u, S(i, 62) - .5, S(i, 63)); } },
    pon = (img, px, py, l, a, g = 0) => { x.save(); x.globalAlpha = base * entre(a, 0, 1); x.translate(px, py); if (g) x.rotate(g); x.drawImage(img, -l / 2, -l / 2, l, l); x.restore(); };
  if (que === 'humo') saca(9, (i, u, c, z) => pon(resplandor('#FFFFFF'), c * w * .3 + Math.sin(u * 5 + i) * 6 * k, -h * .86 - u * 70 * k, (18 + 40 * u) * k, .8 * (1 - u)));
  if (que === 'fuego') {                                                       // el dragón: una llamarada y humo
    x.globalCompositeOperation = 'lighter';
    saca(16, (i, u, c, z) => pon(resplandor(i % 3 ? '#FF7A2E' : '#FFD04A'), -w * .22 - u * w * .5, -h * .72 + u * 30 * k + c * 34 * k * u, (14 + 58 * u) * k, 1.1 * (1 - u))); x.globalCompositeOperation = 'source-over';
    saca(5, (i, u, c) => pon(resplandor('#FFFFFF'), -w * .5 + c * 30 * k, -h * .66 - u * 60 * k, (20 + 40 * u) * k, .5 * (1 - u)));
  }
  if (que === 'despega') {
    saca(10, (i, u, c, z) => pon(resplandor('#FFFFFF'), (i % 2 ? 1 : -1) * (w * .16 + u * w * .5), -4 * k - z * 12 * k * u, (22 + 34 * u) * k, .85 * (1 - u)));
    x.globalCompositeOperation = 'lighter'; const f = suave(t * 6) * suave((DURA - .5 - t) * 4), l = (52 + 9 * Math.sin(t * 50)) * k; pon(resplandor('#FF9A3D'), 0, -5 * k, l, f); pon(resplandor('#FFE79A'), 0, -7 * k, l * .55, f); x.globalCompositeOperation = 'source-over';
  }
  if (que === 'chorro') saca(26, (i, u, c, z) => pon(i % 4 ? GOTA() : BOLITA(), c * 74 * k * u, -h * .84 - Math.sin(Math.min(1, u * 1.15) * Math.PI) * (46 + 34 * z) * k + u * u * h * .5, (7 + 6 * z) * k, 1.5 * (1 - u)));
  if (que === 'burbujas') saca(18, (i, u, c, z) => pon(BURBUJA(), c * w * .9 + Math.sin(u * 7 + i) * 7 * k, -h * (.2 + .5 * z) - u * 100 * k, (9 + 17 * z) * k, 1.4 * (1 - u)));
  if (que === 'notas') saca(9, (i, u, c) => pon(NOTA(i % 4), c * w * .9 + Math.sin(u * 6 + i) * 9 * k, -h * .55 - u * 84 * k, 24 * k, 1.6 * (1 - u), .3 * Math.sin(u * 8 + i)));
  if (que === 'corazones') saca(6, (i, u, c) => pon(CORAZON(), c * 40 * k, -h * .8 - u * 46 * k, (12 + 8 * u) * k, 1.6 * (1 - u), c * .5));
  if (que === 'tesoro') saca(16, (i, u, c, z) => pon(i % 3 ? MONEDA() : ESTRELLA('#FFE39A'), c * 120 * k * u, -h * .5 - Math.sin(Math.min(1, u * 1.1) * Math.PI) * (46 + 34 * z) * k, (11 + 5 * z) * k, 2 * (1 - u), u * 5 * c));
  if (que === 'deseo') saca(16, (i, u, c, z) => { const a = i / 16 * TAU, r = (Math.max(w, h) * .3 + 60 * k * u); pon(ESTRELLA(['#FFF3C4', '#BFF4FF', '#F3C6FF'][i % 3]), Math.cos(a) * r, -h * .5 + Math.sin(a) * r * .8, (12 + 14 * z) * k, 1.4 * (1 - u), u * 2); });
  if (que === 'hojas') saca(14, (i, u, c, z) => pon(HOJA(i % 3), c * w * (.7 + u * .5) + Math.sin(u * 6 + i) * 10 * k, -h * (.95 - .75 * u * z) + u * 20 * k, (10 + 6 * z) * k, 1.8 * (1 - u), u * 5 + i));
  if (que === 'confeti' || que === 'gira' && t < 1) saca(20, (i, u, c, z) => { x.save(); x.globalAlpha = base * entre(1.8 * (1 - u), 0, 1); x.translate(c * 150 * k * u, -h * .55 - Math.sin(Math.min(1, u * 1.1) * Math.PI) * (52 + 30 * z) * k); x.rotate(u * 9 + i); x.fillStyle = PAPEL[i % 6]; x.fillRect(-2.6 * k, -4 * k, 5.2 * k * Math.abs(Math.cos(u * 8 + i)) + 1, 8 * k); x.restore(); });
  x.globalAlpha = base;
}
const GOTA = () => pinta('gota', (x) => { const g = x.createLinearGradient(0, -20, 0, 16); g.addColorStop(0, '#E8FBFF'); g.addColorStop(1, '#6CC4F5'); x.fillStyle = g; x.strokeStyle = '#3C86C4'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(0, -20); x.bezierCurveTo(14, -2, 13, 16, 0, 16); x.bezierCurveTo(-13, 16, -14, -2, 0, -20); x.fill(); x.stroke(); });
const MONEDA = () => pinta('moneda', (x) => { x.fillStyle = '#FFC93C'; x.strokeStyle = '#9A5A16'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill(); x.stroke(); x.strokeStyle = '#FFE99A'; x.lineWidth = 3.4; x.beginPath(); x.arc(0, 0, 11, 0, 7); x.stroke(); });
