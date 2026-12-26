// TriviGalaxia · Arte — CRUCIGRAMAS: lo que se mueve sobre los mapas que son una ilustración (castillo… granja). Piezas pequeñas para sus módulos.
// Todo son `k.figura` (./kit.js): solo transform y opacity, y quieto con «menos movimiento».
import { g, P, C, stroke, spark, f, tint, shade } from './kit.js';

/** Nube con la base larga y afilada, como las de las ilustraciones. */
export const nube = (k, x, y, s, c = '#FFFFFF', op = 1, base = '#FFE3C8') => P('M-112 28Q-96 14-70 16Q-74-10-46-14Q-34-46-2-42Q26-44 36-16Q62-20 66 8Q94 6 114 26Q60 36 0 34T-112 28Z', k.vv(c, base), { opacity: op, transform: `translate(${f(x)} ${f(y)}) scale(${s})` });
/** Dos nubes que cruzan despacio de lado a lado. Solo donde el cielo está limpio a esa altura: van por delante de la ilustración. */
export function nubes(k, [[x1, y1, s1], [x2, y2, s2]], c = '#FFFFFF', op = 0.9) {
  const una = (x, y, s, dur, dl) => k.figura([x - 120 * s, y - 70 * s, 240 * s, 110 * s], [nube(k, x, y, s, c, op)], 'cru-cruza', { dur, dl, '--de': `${f(-(x + 200) / (2.4 * s))}%`, '--a': `${f((2600 - x) / (2.4 * s))}%` });
  una(x1, y1, s1, 170, 170 * (x1 + 200) / 2800); una(x2, y2, s2, 220, 220 * (x2 + 200) / 2800);
}
/** Resplandor que late: una ventana, un farol, unas ascuas. */
export const luz = (k, x, y, r, c = '#FFD36B', op = 0.55, dl = 0, dur = 4) => k.figura([x - r, y - r, r * 2, r * 2], [k.halo(x, y, r, c, op)], 'cru-luz', { dl, dur });
/** Bocanada de humo o de vapor que sube y se deshace. */
export function humo(k, x, y, s = 1, c = '#FFFFFF', op = 0.6, dl = 0, dur = 5) {
  k.figura([x - 40 * s, y - 120 * s, 80 * s, 120 * s], [g({ fill: c, opacity: op }, [C(x - 6 * s, y - 24 * s, 17 * s), C(x + 10 * s, y - 52 * s, 22 * s), C(x - 6 * s, y - 86 * s, 18 * s)])], 'cru-humo', { dl, dur });
}
/** Destellos de cuatro puntas, cada uno a su ritmo. lista: [x, y, radio] */
export const destellos = (k, lista, c = '#FFFFFF') => lista.forEach(([x, y, r], i) => k.figura([x - r, y - r, r * 2, r * 2], [spark(x, y, r, c)], 'cru-luz', { dl: i * 0.9, dur: 2.6 + (i % 3) * 0.7 }));
export function mariposa(k, x, y, s, c, dl = 0) {
  k.figura([x - 24 * s, y - 20 * s, 48 * s, 40 * s], [P(`M${x} ${y}C${x - 10 * s} ${y - 26 * s} ${x - 30 * s} ${y - 16 * s} ${x - 20 * s} ${y}C${x - 26 * s} ${y + 14 * s} ${x - 8 * s} ${y + 18 * s} ${x} ${y}C${x + 10 * s} ${y - 26 * s} ${x + 30 * s} ${y - 16 * s} ${x + 20 * s} ${y}C${x + 26 * s} ${y + 14 * s} ${x + 8 * s} ${y + 18 * s} ${x} ${y}Z`, k.r(c), k.o(c, 3)),
    C(x - 13 * s, y - 7 * s, 3.4 * s, tint(c, 0.7)), C(x + 13 * s, y - 7 * s, 3.4 * s, tint(c, 0.7)), P(`M${x} ${y - 10 * s}V${y + 12 * s}`, null, stroke(shade(c, 0.6), 4 * s))], 'cru-aletea', { dl, dur: 5 });
}
/** Motas que caen: copos, harina, pavesas. lista: [x, y, r] */
export const caen = (k, lista, c, { dur = 14, dx = '260%', dy = '3400%', op = 0.95 } = {}) => lista.forEach(([x, y, r], i) => k.figura([x - r * 1.5, y - r * 1.5, r * 3, r * 3], [C(x, y, r, c, { opacity: op })], 'cru-cae', { dl: (i * 1.37) % dur, dur: dur + (i % 4) * 2, '--dx': dx, '--dy': dy }));
/** Sombrero, en la cabeza de k.gato (sin escalar: la cabeza acaba en y = −96). */
export const enElGato = (x, y, s, sx, nodos) => g({ transform: `translate(${x} ${y}) scale(${f(s * sx * 100) / 100} ${s})` }, nodos);
