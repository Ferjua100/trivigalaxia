// TriviGalaxia · Arte — el portal «¿A qué jugamos hoy?»: una tarjeta grande y viva por juego. Preparado para dos, tres o cuatro.
// El dibujo de Clásicos está en art/clasicos/portada.js y el de Torres, en art/torres/portada.js. Estilos: ./portal.css (CRU_PORTAL_CSS), y /js/art/art.css por Lumi, los planetas y el cohete. Interfaz: docs/CRUCIGRAMAS.md, «Arte».
import { h } from '../../core/dom.js';
import { root, P, C, E, R, g, defs, el as nodo, starD, stroke, spark, rng } from '../core.js';
import { icon } from '../icons.js';
import { guideEl } from '../guias/index.js';
import { planetEl } from '../planets.js';
import { rocketEl } from '../scenes.js';
import { kit } from './kit.js';
import { guideMapEl } from '../guias/gorros.js';

export const CRU_PORTAL_CSS = '/js/art/crucigramas/portal.css';
const pon = (s, list) => { const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) s.append(n); }; put(list); return s; };
const letra = (l, x, y, size, fill) => nodo('text', { x, y, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 600, 'font-size': size, fill }, l);
const pieza = (cls, nodes) => h('span.cru-juego__pieza', { class: cls }, nodes);

/* ───────── las dos escenas (640 × 460) ───────── */

function escenaTrivial() {
  const d = defs(), k = kit(d), s = root('0 0 640 460', { cls: 'cru-juego__lamina' }), q = rng('trivial');
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  s.append(d.el);
  pon(s, [
    R(0, 0, 640, 460, 0, d.lin(['#1A1650', [0.55, '#4A2F9E'], [1, '#8A4BC4']])), k.halo(150, 330, 260, '#FF7FC2', 0.5), k.halo(520, 90, 240, '#4CC9F0', 0.5),
    P(Array.from({ length: 60 }, () => starD(q.r(0, 640), q.r(0, 400), q.r(1.6, 5), 1)).join(''), '#FFFFFF', { opacity: 0.85 }),
    P('M-20 300Q160 200 330 250T660 130', null, stroke('#FFFFFF', 3, { 'stroke-dasharray': '2 16', opacity: 0.6 })),
    // suelo de un planeta
    P('M-20 460V400Q160 340 330 352T660 392V460Z', k.vv('#7CE0C4', '#2E9E9A'), k.o('#2E9E9A', 5)), E(110, 420, 40, 11, '#2A8A88', { opacity: 0.6 }), E(430, 408, 52, 13, '#2A8A88', { opacity: 0.6 }), E(560, 438, 34, 10, '#2A8A88', { opacity: 0.6 }), P('M20 398Q160 354 320 364', null, stroke('#D5FFF0', 6, { opacity: 0.6 })),
  ]);
  // las cuatro respuestas, con su forma y su color
  const resp = (x, y, c, forma, a) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [R(-42, -30, 84, 66, 18, k.v(c, 0.2, 0.3), k.o(c, 5)), R(-36, -26, 72, 12, 7, '#FFFFFF', { opacity: 0.3 }), P(forma, '#FFFFFF')]);
  pon(s, [resp(88, 362, '#EE3F7F', 'M0-16L18 14H-18Z', -8), resp(186, 386, '#3F6DFF', 'M0-18L18 0L0 18L-18 0Z', 5), resp(452, 380, '#EE7A0E', 'M-16 0A16 16 0 1 0 16 0A16 16 0 1 0-16 0', -5), resp(552, 356, '#0FA391', 'M-15-15H15V15H-15Z', 8)]);
  const d2 = defs(), k2 = kit(d2), gran = root('0 0 200 240', {}); gran.append(d2.el);
  pon(gran, [P('M44 78Q44 22 102 22T160 76Q160 112 124 128Q118 132 118 152H80Q76 116 104 102Q122 92 122 76Q122 58 102 58T80 82Z', k2.v('#FFD23F'), k2.o('#C98A00', 10)), P('M58 70Q62 36 100 34', null, stroke('#FFFFFF', 9, { opacity: 0.8 })), C(99, 188, 23, k2.r('#FFD23F'), k2.o('#C98A00', 9)), C(91, 181, 6, '#FFFFFF', { opacity: 0.85 })]);
  return [s, pieza('es-planeta-1', planetEl({ id: 'anillos', colors: ['#FFB454', '#E2563F', '#FFE7A8'], style: 'rings' }, { size: null, animated: false })), pieza('es-planeta-2', planetEl({ id: 'verde', colors: ['#58D3E8', '#2F7FD6', '#8BE07A'], style: 'continents' }, { size: null, animated: false })), pieza('es-cohete', rocketEl({ size: null })), pieza('es-duda', gran), pieza('es-lumi', guideEl({ size: null, mood: 'cheer', animated: true }))];
}

function escenaCrucigramas() {
  const d = defs(), k = kit(d), s = root('0 0 640 460', { cls: 'cru-juego__lamina' });
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  s.append(d.el);
  pon(s, [
    R(0, 0, 640, 460, 0, d.lin(['#1E7F8E', [0.45, '#6CC5BE'], [0.8, '#FFE2A8']])), k.halo(330, 250, 300, '#FFF6CF', 0.95),
    k.nube(92, 74, 0.6, '#FFFFFF', 0.9), k.nube(548, 60, 0.7, '#FFFFFF', 0.9), k.nube(330, 40, 0.4, '#FFFFFF', 0.7),
    P('M0 330H640V460H0Z', k.vv('#C27A4A', '#8A4A30')), P('M0 356H640M0 394H640', null, stroke('#7A3F2A', 3, { opacity: 0.4 })), P('M0 330H640', null, stroke('#7A3F2A', 5)),
    // álbum abierto, desplegable
    E(320, 424, 300, 22, '#3A1A10', { opacity: 0.4 }), P('M20 400L74 312H566L620 400Q470 392 320 414Q170 392 20 400Z', k.v('#B23A2A'), k.o('#8E2A1E', 6)),
    P('M42 390L88 312Q210 296 320 318Q430 296 552 312L598 390Q460 376 320 400Q180 376 42 390Z', k.vv('#FFFDF4', '#F3DFB4'), k.o('#C9A46A', 4)), P('M320 318V400', null, stroke('#C9A46A', 4)), P('M74 368Q180 352 300 372M340 372Q460 352 566 368', null, stroke('#E3C896', 3, { 'stroke-dasharray': '9 9' })),
    // islas de papel que se levantan
    P('M66 336Q96 268 176 262T304 334Q190 312 66 336Z', k.v('#7CCB6A'), k.o('#4F9C5E', 5)), P('M336 334Q372 258 470 254T574 334Q450 312 336 334Z', k.v('#5FC4CC'), k.o('#2F86A0', 5)), P('M400 316q12-9 24 0t24 0M470 306q12-9 24 0t24 0', null, stroke('#FFFFFF', 4, { opacity: 0.8 })),
    // noria y tienda
    P('M128 270L106 322M128 270L150 322', null, k.o('#8C6BE0', 9)),
    P('M196 322L236 236L276 322Z', k.v('#FF9B4A'), k.o('#C96A1E', 5)), P('M236 244L220 322H252Z', '#5E3A2A'), P('M236 236V220', null, stroke('#5E3A2A', 5)), P('M236 220L256 227L236 234Z', '#F0566F', k.o('#A82038', 2.5)), k.pino(66, 330, 0.42), k.pino(290, 334, 0.34),
    // faro y robot
    g({ transform: 'translate(26 0)' }, [P('M428 308L438 176H480L490 308Z', k.h('#FFFFFF', 0, 0.16), k.o('#8FA3B8', 5)), P('M432 266L435 226H483L486 266ZM437 192L438 176H480L481 192Z', '#E2513F', k.o('#A8342C', 4)), R(424, 168, 70, 10, 3, '#5A617E', k.o('#3A3F55', 3.5)), R(442, 136, 34, 32, 4, k.vv('#FFFBE0', '#FFD25C'), k.o('#3A3F55', 4)), P('M434 138L459 114L484 138Z', k.v('#E2513F'), k.o('#A8342C', 4)), k.halo(459, 152, 62, '#FFE9A0', 0.8), P('M476 144L600 104V190Z', '#FFF6C9', { opacity: 0.5 })]),
  ]);
  const noria = root('0 0 160 160', {}), dn = defs(), kn = kit(dn); noria.append(dn.el);
  pon(noria, [C(80, 80, 62, null, kn.o('#F0566F', 12)), C(80, 80, 62, null, stroke('#FF9EB8', 6)), P('M80 18V142M18 80H142M36 36L124 124M124 36L36 124', null, stroke('#FFF6E0', 5)), [[80, 18, '#FFC23C'], [142, 80, '#46B9D6'], [80, 142, '#7CCB5E'], [18, 80, '#9A7BE8'], [124, 36, '#FF8A4A'], [36, 124, '#FFD166'], [124, 124, '#F0566F'], [36, 36, '#46B9A8']].map(([x, y, c]) => C(x, y, 15, kn.r(c), kn.o(c, 4))), C(80, 80, 13, kn.r('#FFD166'), kn.o('#C2822A', 4))]);
  const robot = root('0 0 90 130', {}), dr = defs(), kr = kit(dr); robot.append(dr.el);
  pon(robot, [P('M30 104V122M60 104V122', null, kr.o('#5E6E84', 13)), P('M20 74L8 92M70 74L82 56', null, kr.o('#8FA3B8', 9)), R(20, 64, 50, 44, 9, kr.v('#E9883F'), kr.o('#C2621E', 5)), R(35, 76, 20, 16, 4, '#FFF0D2'), P('M45 20V10', null, stroke('#5E6E84', 4)), C(45, 8, 6, '#F0566F', kr.o('#A82038', 2.5)), R(13, 20, 64, 44, 13, kr.v('#E9883F'), kr.o('#C2621E', 5)), R(21, 28, 48, 27, 9, '#22384E'), P('M29 44Q34 34 39 44M51 44Q56 34 61 44', null, stroke('#8FF0DC', 4.5))]);
  // el acróstico: SOL, LUNA, MAR y NIDO dejan LUMI en la columna dorada
  const t = root('0 0 300 236', {}), dt = defs(), kt = kit(dt); t.append(dt.el);
  const L = 48, col = 2, filas = [['SOL', 2], ['LUNA', 1], ['MAR', 0], ['NIDO', 1]], tonos = ['#C2453F', '#2F66B8', '#2B7A4B', '#8C4BB8'];
  pon(t, [R(48 + (col) * L - 5, 6, L + 10, 224, 14, kt.v('#E0A21E'), kt.o('#A8660A', 5))]);
  filas.forEach(([w, i], y) => [...w].forEach((c, x) => { const X = 48 + (col - i + x) * L, Y = 18 + y * 51, oro = x === i, color = oro ? '#FFD23F' : tonos[y]; pon(t, [R(X + 2, Y + 5, L - 4, L - 4, 11, '#1B1030', { opacity: 0.35 }), R(X + 2, Y, L - 4, L - 4, 11, kt.v(color, 0.24, 0.16), kt.o(color, 3.5)), P(`M${X + 11} ${Y + 7}H${X + L - 13}`, null, stroke('#FFFFFF', 4, { opacity: 0.6 })), letra(c, X + L / 2, Y + 35, 33, oro ? '#4A2A00' : '#FFFFFF')]); }));
  return [s, pieza('es-noria', noria), pieza('es-robot', robot), pieza('es-fichas', t), pieza('es-lumi', guideMapEl('detectives', { size: null, mood: 'happy', animated: false }))];
}

function escenaPronto() {
  const d = defs(), k = kit(d), s = root('0 0 640 460', { cls: 'cru-juego__lamina' }), q = rng('pronto');
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  s.append(d.el);
  return [pon(s, [R(0, 0, 640, 460, 0, d.lin(['#3A4468', '#5D6A94'])), Array.from({ length: 24 }, () => spark(q.r(20, 620), q.r(20, 330), q.r(4, 10), '#FFFFFF', { opacity: 0.5 })), E(320, 392, 170, 22, '#1B2140', { opacity: 0.5 }), R(200, 210, 240, 180, 16, k.v('#8E9CC8'), k.o('#4A5788', 7)), R(180, 170, 280, 56, 14, k.v('#A9B6DE'), k.o('#4A5788', 7)), R(298, 170, 44, 220, 0, '#FFD166', { opacity: 0.95 }), P('M320 168Q236 92 236 140T320 168Q404 92 404 140T320 168Z', k.v('#FFD166'), k.o('#C2822A', 6)), letra('?', 250, 338, 96, '#FFFFFF'), letra('?', 392, 338, 96, '#FFFFFF')])];
}
const ESCENAS = { trivia: escenaTrivial, crosswords: escenaCrucigramas };
/** El de Clásicos trae la baraja detrás: solo lo baja quien tiene ese juego. views/juegos.js lo pide antes, y entonces ya sale puesto. */
const LEJOS = { classics: () => import('../clasicos/portada.js').then((m) => m.sceneClassics()), torres: () => import('../torres/portada.js').then((m) => m.escenaTorres()) };
/** Dibujo grande de un juego (se adapta a su hueco). Un juego sin dibujo propio lleva el paquete de «muy pronto». */
export function gameArtEl(id) {
  const escena = h('span.cru-juego__escena', { aria: { hidden: 'true' } }, LEJOS[id] ? null : (ESCENAS[id] ?? escenaPronto)());
  LEJOS[id]?.().then((nodos) => escena.append(...nodos), () => escena.append(...escenaPronto()));
  return escena;
}

/**
 * El portal entero.
 * @param {Array<{ id: string, name: string, line: string, pending?: Array<{ icon: string, text: string }>, last?: boolean, soon?: boolean, action?: string }>} games
 * @param {{ title?: string, hello?: string, onOpen?: (id) => void }} [o]
 */
export function portalArt(games, { title = '¿A qué jugamos hoy?', hello = '', onOpen } = {}) {
  const tarjeta = (j) => h('li.cru-portal__hueco', h('button.cru-juego', { type: 'button', class: [`cru-juego--${j.id}`, { 'es-ultimo': j.last, 'es-pronto': j.soon }], disabled: j.soon, 'on:click': () => onOpen?.(j.id) },
    gameArtEl(j.id),
    h('span.cru-juego__pie', j.last ? h('span.cru-juego__ultimo', 'El último que jugaste') : null, h('span.cru-juego__nombre', j.name), h('span.cru-juego__linea', j.line),
      j.pending?.length ? h('span.cru-juego__avisos', j.pending.map((p) => h('span.cru-juego__aviso', icon(p.icon, { size: '1.35em' }), p.text))) : null,
      h('span.cru-juego__jugar', j.soon ? 'Muy pronto' : j.action ?? '¡A jugar!'))));
  const cielo = root('0 0 1440 900', { cls: 'cru-portal__cielo' }), q = rng('portal'), d = defs();
  cielo.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  cielo.append(d.el);
  pon(cielo, [R(0, 0, 1440, 900, 0, d.lin([[0, '#16124A'], [0.5, '#23326E'], [1, '#0F4C5C']], 0, 0, 1, 0.3)), P(Array.from({ length: 90 }, () => starD(q.r(0, 1440), q.r(0, 900), q.r(1.4, 4.6), 0.9)).join(''), '#FFFFFF', { opacity: 0.55 }), P('M0 760Q300 660 720 740T1440 690V900H0Z', '#0A2440', { opacity: 0.55 }), P('M0 830Q380 760 760 820T1440 790V900H0Z', '#081A32', { opacity: 0.7 })]);
  return h('section.cru-portal', { dataset: { n: Math.min(4, games.length) } }, cielo,
    h('header.cru-portal__cabecera', hello ? h('p.cru-portal__hola', hello) : null, h('h1.cru-portal__titulo', title)), h('ol.cru-portal__juegos', games.map(tarjeta)));
}
