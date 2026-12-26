// TriviGalaxia · Arte — LOS DEBERES (docs/DEBERES.md §15.3). Islas que flotan al atardecer, unidas por piedras de luz, con un cofre al
// final. Luz arriba a la izquierda y contorno del mismo tono, como el resto del arte. Nada de aquí sabe de datos: pinta lo que se le dice.
//
//   escenaEl({ w, h, paradas, ahora })   → { el, sitios: [x, y][], s, ancho }: el camino entero, del tamaño de su hueco; encima de cada
//                                          sitio, la pantalla pone el botón de verdad (el dibujo no se toca con el dedo ni lo lee nadie)
//   paradaEl(parada, { size })           → emblema redondo de una parada: agenda, listas del profe y resultados
//   globoEl({ etapa, c, title })         → el globo de la clase, con el aspecto que manda el servidor (0 a 4)
//   bloquesEl(steps)                     → decenas y unidades de una suma o una resta llevando (Steps, §7.2)
//
//   parada: { tipo: 'preguntas'|'elegidas'|'crucigrama'|'calculo'|'faro', pack?, signo? }. tipoDe(stop) la saca de una parada de la API.
import { kit, along, el, g, P, C, E, R, f, stroke, tint, shade, ink, rng, starD, spark, root } from './crucigramas/kit.js';
import { defs } from './core.js';
import { avatarEl, chestEl, planetEl } from './index.js';

const T = (s, x, y, o = {}) => el('text', { x: f(x), y: f(y), 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 600, ...o }, String(s));
/** Mete un dibujo del juego dentro de otro, centrado en x y apoyado en y. */
const nido = (n, x, y, w, hh = w) => { n.setAttribute('x', f(x - w / 2)); n.setAttribute('y', f(y - hh)); n.setAttribute('width', f(w)); n.setAttribute('height', f(hh)); return n; };
const en = (x, y, s, kids) => g({ transform: `translate(${f(x)} ${f(y)}) scale(${f(s * 100) / 100})` }, kids);

/* ───────── la isla ───────── */
const SUELO = { preguntas: ['#6FD08A', '#8E6BB8'], elegidas: ['#6FD08A', '#8E6BB8'], crucigrama: ['#8FD468', '#A06A7C'], calculo: ['#5CCBB0', '#7C6BC0'], faro: ['#7FC8E8', '#7C74C4'], cofre: ['#FFD98A', '#B0628F'] };
function isla(k, tipo, seed) {
  const [c, r] = SUELO[tipo] ?? SUELO.preguntas, q = rng(`isla${seed}${tipo}`), I = ink(r, 0.5), gema = ['#7BE7F7', '#FF9ECD', '#FFD76B'][seed % 3];
  const borde = Array.from({ length: 9 }, (_, i) => { const a = -100 + i * 200 / 9, b = a + 200 / 9; return [a, b, q.r(8, 17)]; });
  const yb = (x) => 26 * Math.sqrt(Math.max(0, 1 - (x / 102) ** 2));
  return [g({ transform: 'scale(1 .8)' }, [
    P('M-99 4C-98 34-76 42-66 66C-60 84-40 80-31 104C-26 118-14 122-6 142C-1 153 8 150 12 138C18 120 30 122 37 100C44 80 62 86 70 62C78 42 98 34 99 4Z', k.vv(tint(r, 0.22), shade(r, 0.32)), stroke(I, 5)),
    P('M-66 66C-50 60-42 40-46 26M-31 104C-14 92-8 60-12 34M37 100C30 80 34 56 26 36M70 62C60 56 58 42 62 24', null, stroke(shade(r, 0.36), 4.5, { opacity: 0.55 })),
    P('M-84 34C-72 44-62 54-58 64M-42 78C-34 84-28 94-24 102', null, stroke(tint(r, 0.5), 5, { opacity: 0.6 })),
    [[-30, 74, 1, -14], [46, 62, 0.8, 16], [4, 112, 0.7, 4]].map(([x, y, s, a]) => g({ transform: `translate(${x} ${y}) rotate(${a}) scale(${s})` }, [P('M-9-16L0-24L9-16L7 14L0 24L-7 14Z', k.vv(tint(gema, 0.45), shade(gema, 0.12)), k.o(gema, 3.4)), P('M-3-12L-3 8', null, stroke('#FFFFFF', 3, { opacity: 0.75 }))]))]),
    P(`M-102 0${borde.map(([a, b, y]) => `L${f(a)} ${f(yb(a) + 3)}Q${f((a + b) / 2)} ${f(yb((a + b) / 2) + y * 1.7)} ${f(b)} ${f(yb(b) + 3)}`).join('')}L102 0Z`, k.vv(c, shade(c, 0.2)), stroke(ink(c, 0.5), 5)),
    E(0, 0, 102, 29, k.vv(tint(c, 0.34), c), stroke(ink(c, 0.5), 5)), E(-14, -5, 74, 16, tint(c, 0.45), { opacity: 0.55 }),
    P('M-78 -4q6-9 4-13q8 4 6 13M70 8q4-10 0-14q10 4 8 13M-50 15q5-8 2-12q8 3 7 11', shade(c, 0.12)),
  ];
}
const flores = (k, l) => l.map(([x, y, c]) => k.flor(x, y, 0.62, c));

/* ───────── lo que hay encima de cada isla ───────── */
const FICHA = (k, x, y, t, { s = 34, oro = false, vacia = false } = {}) => {
  const c = oro ? '#FFCB45' : '#FFF6E2', lado = oro ? '#C77F0C' : '#CBA871';
  return [R(x - s / 2, y - s / 2 + 4, s, s, 8, lado, stroke(ink(lado, 0.52), 3.4)), R(x - s / 2, y - s / 2, s, s - 1, 8, k.vv(tint(c, 0.4), c), stroke(ink(lado, 0.52), 3.4)), P(`M${x - s / 2 + 6} ${y - s / 2 + 5}H${x + s / 2 - 8}`, null, stroke('#FFFFFF', 3, { opacity: 0.8 })), vacia ? null : T(t, x, y + 8, { 'font-size': 23, fill: oro ? '#6B3D00' : '#3B2A5A' })];
};
const COSAS = {
  /** Observatorio con el planeta del tema flotando encima. */
  preguntas(k, p) {
    const c = p.pack.colors?.[1] ?? '#4361EE', b = '#F3EEFF', pl = planetEl(p.pack, { size: null, animated: false });
    return [k.sombra(0, 5, 62, 12, 0.25), k.pino(-74, 6, 0.24, '#3FAE7C'), k.mata(68, 10, 0.34, '#4CBB7A', { flores: '#FFE27A' }),
      P('M-44 4V-50H44V4Q0 14-44 4Z', k.h(b, 0.3, 0.2), stroke('#5B4C94', 5)), P('M-44-32H44', null, stroke('#C9BEEC', 5)), k.puerta(-13, -28, 26, 36, '#8F6BE8', { arco: true }),
      C(-29, -14, 6.5, '#9FE4FF', stroke('#5B4C94', 3.4)), C(29, -14, 6.5, '#9FE4FF', stroke('#5B4C94', 3.4)),
      g({ transform: 'rotate(38 0 -58)' }, [R(-9, -128, 18, 62, 6, k.h('#FFC94D'), stroke('#8A5206', 4)), R(-13, -134, 26, 13, 5, k.h('#FFE08F'), stroke('#8A5206', 4))]),
      P('M-50-48A50 48 0 0 1 50-48Z', k.vv(tint(c, 0.42), c), stroke(ink(c, 0.5), 5)), P('M-34-66A36 34 0 0 1-8-84', null, stroke('#FFFFFF', 6, { opacity: 0.65 })), R(-55, -54, 110, 12, 6, k.v('#E9E2FF'), stroke('#5B4C94', 4)),
      k.halo(-38, -132, 62, '#FFF1B8', 0.75), nido(pl, -38, -92, 82)];
  },
  /** Pizarrín: preguntas elegidas una a una por el profe. */
  elegidas(k) {
    return [k.sombra(0, 6, 70, 12, 0.25), k.mata(-72, 8, 0.36, '#4CBB7A', { flores: '#FF9ECD' }), P('M-40 6L-26-96M40 6L26-96M0 0V-20', null, k.o('#A9713F', 15)), P('M-40 6L-26-96M40 6L26-96', null, stroke('#D39A5E', 8)),
      R(-66, -112, 132, 88, 10, k.v('#D39A5E'), stroke('#7A4A22', 5)), R(-55, -101, 110, 66, 6, k.vv('#3D8C72', '#256B58'), stroke('#174A3D', 3.4)), P(starD(0, -68, 22, 11), '#FFE27A', stroke('#FFF8D8', 3)), P('M-42-86h16M-42-74h10M30-52h14', null, stroke('#D9FFF0', 4, { opacity: 0.8 })), R(-60, -30, 120, 10, 5, k.v('#E9B679'), stroke('#7A4A22', 4)), R(20, -36, 18, 7, 3, '#FFFFFF')];
  },
  /** Monumento de fichas: tres filas y su columna dorada. */
  crucigrama(k) {
    const s = 33, X = (n) => n * (s + 1), Y = (n) => -24 - n * (s + 3);
    return [k.sombra(0, 6, 78, 13, 0.25), k.arbol(-78, 6, 0.3, '#57BE68', { frutos: '#FF7B7B' }), R(-70, -8, 140, 15, 7, k.v('#C98A5E'), stroke('#74431F', 4.5)),
      FICHA(k, X(-1), Y(0), 'S'), FICHA(k, X(0), Y(0), '?', { oro: true }), FICHA(k, X(1), Y(0), 'L'), FICHA(k, X(0), Y(1), '?', { oro: true }), FICHA(k, X(1), Y(1), 'A'), FICHA(k, X(2), Y(1), 'R'), FICHA(k, X(-2), Y(2), 'L'), FICHA(k, X(-1), Y(2), 'U'), FICHA(k, X(0), Y(2), '?', { oro: true }), FICHA(k, X(1), Y(2), 'A'),
      P(`M0 ${Y(2) - 18}V${Y(2) - 46}`, null, stroke('#74431F', 5)), P(`M2 ${Y(2) - 46}Q18 ${Y(2) - 52} 34 ${Y(2) - 42}L28 ${Y(2) - 34}L34 ${Y(2) - 26}Q16 ${Y(2) - 32} 2 ${Y(2) - 26}Z`, k.v('#FF6B8A'), k.o('#E5486B', 3.4))];
  },
  /** Ábaco gigante con su letrero. */
  calculo(k, p) {
    const cs = ['#FF6B8A', '#FFC93C', '#4CC9F0'], fila = (y, c, a, b) => [P(`M-56 ${y}H56`, null, stroke('#8C93C8', 5)), [...Array.from({ length: a }, (_, i) => -46 + i * 19), ...Array.from({ length: b }, (_, i) => 46 - i * 19)].map((x) => [E(x, y, 10, 13, k.r(c), k.o(c, 3.4)), E(x - 3, y - 5, 3, 4, '#FFFFFF', { opacity: 0.8 })])];
    return [k.sombra(0, 6, 74, 12, 0.25), k.pino(80, 6, 0.24, '#2FA68A'),
      R(-66, -118, 13, 122, 6, k.h('#D9925A'), stroke('#74431F', 4.5)), R(53, -118, 13, 122, 6, k.h('#D9925A'), stroke('#74431F', 4.5)), R(-72, -126, 144, 14, 7, k.v('#E9A86C'), stroke('#74431F', 4.5)), R(-72, -4, 144, 13, 6, k.v('#C98A5E'), stroke('#74431F', 4.5)),
      fila(-92, cs[0], 2, 3), fila(-60, cs[1], 4, 1), fila(-28, cs[2], 1, 3),
      g({ transform: 'translate(-60 -128) rotate(-9)' }, [R(-34, -26, 68, 46, 11, k.v('#FFFFFF'), stroke('#4B3B8F', 4.5)), T(p.signo ?? '+ −', 0, 7, { 'font-size': 28, fill: '#5B3FD6' })])];
  },
  /** Faro: la parada de repasar los fallos. */
  faro(k) {
    return [k.sombra(0, 6, 46, 10, 0.25), k.piedra(48, 8, 32, '#C9C4DE'), k.halo(0, -112, 74, '#FFF3A8', 0.95), P('M0-112L-108-140L-108-96ZM0-112L108-140L108-96Z', '#FFF3A8', { opacity: 0.4 }),
      P('M-28 4L-19-88H19L28 4Q0 13-28 4Z', k.h('#FFF7F0'), stroke('#7A3550', 5)), P('M-25.500-24L-22.500-50H22.500L25.500-24ZM-20-72L-19-88H19L20-72Z', k.h('#FF6B7F')), P('M-28 4L-19-88H19L28 4Q0 13-28 4Z', null, stroke('#7A3550', 5)), R(-26, -96, 52, 10, 5, k.v('#FFE08F'), stroke('#7A3550', 4)),
      R(-15, -126, 30, 30, 5, k.vv('#FFFDE6', '#FFD95A'), stroke('#7A3550', 4)), P('M-21-124Q0-154 21-124Z', k.v('#FF6B7F'), stroke('#7A3550', 4)), k.puerta(-9, -18, 18, 24, '#7A6BD0', { arco: true })];
  },
  cofre(k, p) {
    const d = k.d;
    const abre = p.abierto, ch = chestEl('gold', { size: null, open: abre, animated: false }), poste = (x, m) => [P(`M${x} 4V-104`, null, k.o('#B8763A', 11)), P(`M${x} 4V-104`, null, stroke('#F0B36B', 5)), C(x, -108, 7, '#FFE27A', stroke('#9A6400', 3)), P(`M${x} -100h${m * 34}l${-m * 9} 12l${m * 9} 12h${-m * 34}Z`, k.v('#7B5BF0'), k.o('#5B3FD6', 4)), P(starD(x + m * 13, -88, 7, 3.4), '#FFE27A')];
    return [k.halo(0, -58, abre ? 170 : 118, '#FFE9A0', abre ? 1 : 0.75), abre ? g({ opacity: 0.7 }, Array.from({ length: 10 }, (_, i) => { const a = (i * 36 - 90) * Math.PI / 180, b = a + 0.13; return P(`M0-60L${f(Math.cos(a) * 190)} ${f(-60 + Math.sin(a) * 170)}L${f(Math.cos(b) * 190)} ${f(-60 + Math.sin(b) * 170)}Z`, d.rad([[0, '#FFF6CF', 1], [0.45, '#FFF6CF', 0.7], [1, '#FFF6CF', 0]], 0, -60, 185, true)); })) : null,
      poste(-80, -1), poste(80, 1), E(0, 4, 70, 18, k.v('#FFF1CF'), stroke('#A46A3A', 4.5)), E(0, -3, 58, 13, k.v('#FFFAEC'), stroke('#D8AE77', 3)), nido(ch, 0, 4, 128, 115), spark(-54, -98, 11, '#FFFFFF'), spark(58, -112, 8, '#FFF3B0'), spark(0, -146, 7, '#FFFFFF')];
  },
};

/* ───────── el globo de la clase ───────── */
function globoPiezas(k, d, { nivel = 0.6, c = '#FF7B9C', suelto = false } = {}) {
  const forma = 'M0-196C62-196 92-150 92-108C92-58 44-30 24-2H-24C-44-30-92-58-92-108C-92-150-62-196 0-196Z', alto = 194 * nivel;
  const banda = 'M0-196C22-196 34-150 34-108C34-58 16-30 9-2H-9C-16-30-34-58-34-108C-34-150-22-196 0-196Z';
  const cl = d.clip(P(forma));
  const ola = `M-110 ${f(-2 - alto)}Q-82 ${f(-12 - alto)}-55 ${f(-2 - alto)}T0 ${f(-2 - alto)}T55 ${f(-2 - alto)}T110 ${f(-2 - alto)}V10H-110Z`;
  return [
    suelto ? null : k.halo(0, -100, 150, '#FFE9B0', 0.35 + nivel * 0.4),
    P('M-22 0L-16 34M22 0L16 34M0 0V34', null, stroke('#7A4A22', 3.4)),
    P(forma, k.r('#F4EEFF', 0.6, 0.14)), g({ 'clip-path': cl }, [P(ola, k.v(c, 0.24, 0.14)), g({ opacity: 0.32 }, [P(banda, '#FFFFFF')]), P('M-92-108C-92-150-62-196 0-196C-50-180-58-140-58-108C-58-58-34-30-24-2C-44-30-92-58-92-108Z', '#FFFFFF', { opacity: 0.28 }), P(ola.replace(/V10H-110Z/, ''), null, stroke('#FFFFFF', 5, { opacity: 0.9 }))]),
    P(banda, null, stroke(shade(c, 0.3), 3.4, { opacity: 0.55 })), P(forma, null, stroke(ink(c, 0.55), 5.5)), P('M-66-146Q-50-176-24-184', null, stroke('#FFFFFF', 8, { opacity: 0.8 })),
    P(starD(0, -112, 25, 12.5), '#FFE27A', stroke('#A86A00', 4)),
    R(-27, -4, 54, 12, 6, k.v('#FFE08F'), stroke('#8A5206', 4)), P('M-24 32H24L19 62Q0 68-19 62Z', k.v('#D9925A'), stroke('#74431F', 4.5)), P('M-22 42H22M-20 52H20', null, stroke('#A9693A', 3)), R(-28, 28, 56, 9, 4.5, k.v('#F0B36B'), stroke('#74431F', 4)),
  ];
}
const LLENO = [0.05, 0.3, 0.52, 0.8, 1];
/** @param {{ etapa?: number, nivel?: number, c?: string, size?: number|null, title?: string }} [o] etapa 0-4, la del servidor; `nivel` (0-1), solo para dibujarlo suelto */
export function globoEl({ etapa = null, nivel = etapa === null ? 0.6 : LLENO[etapa] ?? 0, c, size = null, title } = {}) {
  const d = defs(), k = kit(d), s = root('-104 -206 208 282', { size, title, cls: 'dbr-globo' });
  s.append(d.el, g(null, globoPiezas(k, d, { nivel, c, suelto: true })));
  return s;
}

/* ───────── cielo ───────── */
/** `limpio`: hasta qué altura no se ponen estrellas, porque encima va el título. */
function cielo(k, d, w, h, ancho, limpio = 0) {
  const q = rng('atardecer'), U = Math.max(w, h) / 844;
  const estrellas = Array.from({ length: ancho ? 120 : 80 }, () => [q.r(0, w), q() ** 1.5 * h * 0.55, q.r(0.6, 1.7)]);
  const lejos = (x, y, s, o) => g({ transform: `translate(${f(x)} ${f(y)}) scale(${s})`, opacity: o }, [P('M-60 0Q0-16 60 0Q44 22 26 30Q12 60 0 66Q-12 54-22 32Q-46 20-60 0Z', '#7A5CC8'), P('M-60 0Q0-16 60 0Q0 12-60 0Z', '#A78AE0'), P('M-20-4L-10-34L0-4ZM4-4L16-26L26-3Z', '#8D70D4')]);
  return [
    R(0, 0, w, h, 0, d.lin(['#171A5C', [0.24, '#36329A'], [0.5, '#7A4CC0'], [0.72, '#D66FB6'], [0.87, '#FF9F9A'], [1, '#FFD39A']])),
    k.halo(w * 0.78, h * 0.86, 330 * U, '#FFE3A0', 0.9), k.halo(w * 0.1, h * 0.3, 260 * U, '#5CC8F0', 0.3), k.halo(w * 0.95, h * 0.28, 230 * U, '#FF7BD0', 0.3),
    P(`M${-0.1 * w} ${0.3 * h}C${0.25 * w} ${0.12 * h} ${0.55 * w} ${0.42 * h} ${1.1 * w} ${0.16 * h}L${1.1 * w} ${0.26 * h}C${0.6 * w} ${0.52 * h} ${0.3 * w} ${0.24 * h} ${-0.1 * w} ${0.42 * h}Z`, d.lin([[0, '#8FF0E0', 0], [0.5, '#8FF0E0', 0.3], [1, '#B79CFF', 0]], 0, 0, 0, 1)),
    g({ fill: '#FFFFFF', opacity: 0.85 }, estrellas.filter(([, y]) => y > limpio).map(([x, y, r]) => C(x, y, r))), Array.from({ length: 7 }, () => [q.r(0, w), q.r(0, h * 0.42), q.r(4, 7)]).filter(([, y, r]) => y - r > limpio).map(([x, y, r]) => spark(x, y, r, '#FFFFFF', { opacity: 0.9 })),
    lejos(w * 0.9, h * 0.46, 0.5 * U, 0.55), lejos(w * 0.06, h * 0.6, 0.42 * U, 0.5), ancho ? lejos(w * 0.55, h * 0.3, 0.4 * U, 0.4) : null,
    ...[[0.1, 0.5, 0.42, 0.35], [0.94, 0.64, 0.5, 0.45], [0.02, 0.76, 0.6, 0.6]].map(([x, y, s, o]) => k.nube(w * x, h * y, s * U, '#FFE6F4', o)),
  ];
}
function mar(k, w, h, U) {
  const q = rng('mar'), n = Math.ceil(w / (90 * U)) + 1, fila = (y, s, c, o) => Array.from({ length: n }, (_, i) => k.nube((i + q.r(-0.3, 0.3)) * w / (n - 1), y + q.r(-8, 8) * U, s * U * q.r(0.85, 1.25), c, o));
  return [R(0, h - 46 * U, w, 48 * U, 0, '#F3C6D6', { opacity: 0.7 }), fila(h - 58 * U, 0.62, '#FFD3DC', 0.75), fila(h - 14 * U, 0.86, '#FFEDE4', 0.97), fila(h + 14 * U, 0.8, '#FFF4EC', 1)];
}

/** Dónde va cada parada (y el cofre, la última) según el hueco. Alto: en zigzag de abajo arriba. Ancho: de izquierda a derecha. */
function sitios(n, w, h, { arriba = 110, abajo = 150, ancho = n > 0 && w > h * 1.15 } = {}) {
  const N = n + 1, alto = Math.max(1, h - arriba - abajo);        // sin hueco (pantalla muy baja, banda puesta), nada de tamaños negativos: camino.js lo ve pequeño y pasa a la lista
  if (ancho) { const x0 = w * (N < 3 ? 0.3 : 0.13), dx = (w * (N < 3 ? 0.4 : 0.725)) / (N - 1), s = Math.min(1.35, dx / 238, alto / 270); return { ancho, s, p: Array.from({ length: N }, (_, i) => [x0 + dx * i, arriba + alto * (i === N - 1 ? 0.6 : i % 2 ? 0.56 : 0.84)]) }; }
  const paso = Math.min(alto / (N - 0.25), 220), s = Math.min(1.25, paso / 192, w / 345), y0 = h - abajo - paso * 0.42;
  return { ancho, s, p: Array.from({ length: N }, (_, i) => [i === N - 1 ? w * 0.5 : w * (i % 2 ? 0.715 : 0.285), y0 - paso * i - (i === N - 1 ? paso * 0.06 : 0)]) };
}

/**
 * La escena entera, del tamaño que se le diga (en píxeles de pantalla).
 * yo: { avatar } · globo: { x, y, s, nivel, c } en partes del hueco · mini: sin banderas ni cara · fijo: { x, y, s }, una sola isla ahí
 * paradas: [{ tipo: 'preguntas'|'elegidas'|'crucigrama'|'calculo'|'faro', pack?, signo?, hecha? }] · ahora: índice (paradas.length = el cofre)
 * @returns {{ el: SVGElement, sitios: [x, y][], s: number }}
 */
export function escenaEl({ w, h, paradas, ahora = 0, abierto = false, globo = null, yo = null, arriba, abajo, mini = false, sinMar = false, fijo = null, limpio = 0 }) {
  const d = defs(), k = kit(d), S = root(`0 0 ${w} ${h}`, { cls: 'dbr-escena' }), U = Math.max(w, h) / 844, l = sitios(paradas.length, w, h, { arriba, abajo });
  S.setAttribute('preserveAspectRatio', 'xMidYMid slice'); S.append(d.el);
  const add = (n) => { if (Array.isArray(n)) n.forEach(add); else if (n) S.append(n); };
  add(cielo(k, d, w, h, l.ancho, limpio));
  if (globo) add(en(globo.x * w, globo.y * h, globo.s ?? 0.5, globoPiezas(k, d, globo)));
  if (!sinMar) add(mar(k, w, h, U));
  // piedras de luz entre isla e isla
  const pts = fijo ? [[fijo.x, fijo.y]] : l.p, s = fijo ? fijo.s : l.s;
  const tramo = (i) => { const [a, b] = [pts[i], pts[i + 1]]; const m = l.ancho ? [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) + Math.abs(a[1] - b[1]) * 0.35 + 34 * s] : [(a[0] + b[0]) / 2 + (b[0] > a[0] ? 26 : -26) * s, (a[1] + b[1]) / 2 + 16 * s]; return [a, m, b]; };
  const piedras = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const luz = i < ahora;
    for (const p of along(tramo(i), 25 * s + 2)) {
      const lejosA = Math.hypot((p.x - pts[i][0]) / 1.05, (p.y - pts[i][1]) * 2.5), lejosB = Math.hypot((p.x - pts[i + 1][0]) / 1.05, (p.y - pts[i + 1][1]) * 2.5); if (lejosA < 98 * s || lejosB < 98 * s) continue;
      const rx = 12.5 * s, c = luz ? '#FFD75E' : '#CDBEF5';
      piedras.push(luz ? C(p.x, p.y, rx * 1.9, '#FFE38A', { opacity: 0.28 }) : null, E(p.x, p.y + 4.5 * s, rx, rx * 0.56, shade(c, 0.36)), E(p.x, p.y, rx, rx * 0.56, k.vv(tint(c, 0.5), c), stroke(ink(c, 0.62), 2.2 * s)), luz ? P(starD(p.x, p.y, 5.4 * s, 2.7 * s), '#FFFFFF') : null);
    }
  }
  // de atrás (arriba) adelante (abajo)
  const orden = pts.map((_, i) => i).sort((a, b) => pts[a][1] - pts[b][1]);
  add(piedras);
  for (const i of orden) {
    const [x, y] = pts[i], p = i === paradas.length ? { tipo: 'cofre', abierto } : paradas[i], z = i === paradas.length ? s * 1.14 : s, ya = i === ahora;
    const bandera = i < ahora && i < paradas.length;
    add(en(x, y, z, [ya && !mini ? [E(0, 6, 146, 58, '#FFF3B0', { opacity: 0.32, class: 'tga-pulse-soft' }), E(0, 5, 122, 42, '#FFF9DC', { opacity: 0.42 })] : null, isla(k, p.tipo, i + 1), COSAS[p.tipo](k, p),
      bandera && !mini ? [P('M88 8V-56', null, k.o('#B8763A', 8)), P('M88 8V-56', null, stroke('#F0B36B', 4)), P('M90-55H128L117-41L128-27H90Z', k.v('#2FCB7A'), k.o('#128A4B', 4)), P('M97-42L103-36L113-48', null, stroke('#FFFFFF', 4.5))] : null]));
    if (yo && ya && i < paradas.length && !mini) { const m = l.ancho || i % 2 ? -1 : 1, ax = x + m * 88 * s, ay = y + 4 * s, r = 27 * Math.max(0.66, s), a = avatarEl(yo.avatar, { size: null }); add([E(ax, ay + 4, r * 0.8, r * 0.22, '#1B1638', { opacity: 0.35 }), C(ax, ay - r, r + 4.5, '#FFFFFF', stroke('#5B3FD6', 3)), C(ax, ay - r, r, '#E8E2FF'), nido(a, ax, ay + 1, r * 2)]); }
  }
  add(spark(w * 0.5, h * 0.2, 0.01));
  return { el: S, sitios: pts, s, ancho: l.ancho };
}

/** Emblema redondo de una clase de parada: listas del profe, agenda y resultados. */
export function paradaEl(p, { size = null } = {}) {
  const d = defs(), k = kit(d), s = root('0 0 120 120', { size, cls: 'dbr-parada' }), c = { preguntas: ['#5A4FD0', '#2B2A86'], elegidas: ['#3FA58A', '#1C5E5A'], crucigrama: ['#5C9BE8', '#2B4FA8'], calculo: ['#F08A4B', '#A8433F'], faro: ['#FF8FA8', '#8E3C78'], cofre: ['#FFD98A', '#C77A2C'] }[p.tipo];
  const clip = d.clip(C(60, 60, 55)); s.append(d.el);
  const dentro = p.tipo === 'preguntas' ? [spark(24, 34, 6, '#FFFFFF', { opacity: 0.8 }), spark(98, 82, 5, '#FFFFFF', { opacity: 0.7 }), nido(planetEl(p.pack, { size: null, animated: false }), 60, 103, 86)]
    : p.tipo === 'elegidas' ? en(60, 112, 0.78, COSAS.elegidas(k)) : p.tipo === 'crucigrama' ? [FICHA(k, 30, 48, 'S', { s: 32 }), FICHA(k, 62, 48, '?', { s: 32, oro: true }), FICHA(k, 94, 48, 'L', { s: 32 }), FICHA(k, 62, 82, '?', { s: 32, oro: true })]
      : p.tipo === 'calculo' ? [R(24, 26, 72, 68, 16, k.v('#FFFFFF'), stroke('#7A2C2C', 5)), T(p.signo ?? '+ −', 60, 74, { 'font-size': p.signo?.length > 2 ? 34 : 40, fill: '#C4412F' })] : p.tipo === 'faro' ? en(60, 104, 0.62, COSAS.faro(k)) : nido(chestEl('gold', { size: null }), 60, 102, 92, 83);
  s.append(C(60, 60, 57, '#FFFFFF', { opacity: 0.9 }), C(60, 60, 53, d.lin([[0, c[0]], [1, c[1]]])), g({ 'clip-path': clip }, [k.halo(38, 30, 60, '#FFFFFF', 0.3), ...[dentro].flat(9)].filter(Boolean)));
  return s;
}

const SIGNOS = [[/^Tabla del (\d+)/, (n) => `×${n}`], [/^Tablas/, () => '×'], [/^Restas/, () => '−'], [/^Sumas$/, () => '+'], [/^Divisiones/, () => ':'], [/^Dobles/, () => '×2']];
/**
 * De una parada de la API (Stop o Item.stops) a la de estos dibujos.
 * @param {{ kind: string, label?: string, packs?: object[], status?: string }} stop
 */
export function tipoDe(stop) {
  const hecha = stop.status === 'done', pack = stop.packs?.[0];
  if (stop.kind === 'crossword') return { tipo: 'crucigrama', hecha };
  if (stop.kind === 'mistakes') return { tipo: 'faro', hecha };
  if (stop.kind === 'questions') return pack && stop.label !== 'De tu profe' ? { tipo: 'preguntas', pack, hecha } : { tipo: 'elegidas', hecha };
  for (const [re, de] of SIGNOS) { const m = re.exec(stop.label ?? ''); if (m) return { tipo: 'calculo', signo: de(m[1]), hecha }; }
  return { tipo: 'calculo', hecha };
}

/* ───────── decenas y unidades ───────── */
const cuantas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;
/**
 * Los bloques de una cuenta de dos cifras llevando. Resta: 42 − 17 son 3 decenas y 12 unidades, y a rayas lo que se quita. Suma: 28 + 35 son 13
 * unidades; las 10 a rayas se han ido a la decena nueva.
 * @param {{ lines: string[], tens: [number, number], ones: [number, number], opened: boolean, kind?: 'resta'|'suma' }} steps lo manda el servidor (calc.stepsOf)
 */
export function bloquesEl(steps, { size = null } = {}) {
  const { tens, ones, opened, kind = 'resta', lines = [] } = steps, suma = kind === 'suma', una = opened ? 1 : 0;
  const s = root('0 0 330 158', { size, title: lines.join(' '), cls: 'dbr-bloques' });
  // cuántos se pintan y cuántos de ellos van a rayas (los últimos)
  const D = suma ? { n: tens[0] + tens[1] + una, fuera: 0 } : { n: tens[0] - una, fuera: tens[1] }, U = suma ? { n: ones[0] + ones[1], fuera: 10 * una } : { n: ones[0] + 10 * una, fuera: ones[1] };
  const cubo = (x, y, l, c, borde, fuera) => R(x, y, l, l, f(l * 0.24), fuera ? '#F3EFFB' : c, { stroke: fuera ? '#B4A8D6' : borde, 'stroke-width': 1.8, 'stroke-dasharray': fuera ? '3.4 2.6' : null });
  const dx = Math.min(37, 111 / Math.max(1, D.n)), x0 = 66 - (dx * (D.n - 1) + 11) / 2, muchas = U.n > 15, porFila = muchas ? 6 : 5, lado = muchas ? 21 : 24, paso = muchas ? 27 : 31;
  const texto = (x, color, t) => T(t, x, 147, { 'font-size': 15, fill: color });
  s.append(g(null, [
    R(4, 2, 124, 154, 14, '#EDF1FF'), R(146, 2, 180, 154, 14, '#FFF6DC'),
    Array.from({ length: D.n }, (_, i) => Array.from({ length: 10 }, (__, j) => cubo(x0 + i * dx, 12 + j * 11.4, 11, suma && opened && i === D.n - 1 ? '#FFCB4D' : '#7C9DFF', suma && opened && i === D.n - 1 ? '#A86A00' : '#2B4FC0', i >= D.n - D.fuera))),
    Array.from({ length: U.n }, (_, i) => cubo(162 + (i % porFila) * paso, 16 + Math.floor(i / porFila) * 35, lado, '#FFCB4D', '#A86A00', i >= U.n - U.fuera)),
    texto(66, '#2B4FC0', cuantas(D.n - D.fuera, 'decena', 'decenas')), texto(236, '#8A5600', cuantas(U.n - U.fuera, 'unidad', 'unidades')),
  ]));
  return s;
}
