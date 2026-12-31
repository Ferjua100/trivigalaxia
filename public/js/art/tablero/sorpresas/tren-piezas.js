// TriviGalaxia · «El Gran Viaje» · EL TREN, LOS DIBUJOS: la vía encendida y la apagada, el andén, el vagón, la palanca, el billete, los carteles y los
// dos botones de la palanca. La locomotora es la del mapa (loco(), en ../mapas/juguete.js). Quién los mueve: ./tren.js.
import { g, P, C, R, E, f, stroke, root, defs, starD } from '../../core.js';
import { GOLD_INK, NIGHT, tr, nest, circleD, kit, poly, text, h, calm } from '../base.js';
import { usePlanet, avatarUse } from '../piezas.js';
import { shortName } from '../reglas.js';
import { lerp, ease, put } from './escena.js';
import * as M from '../../../../../shared/tablero/mecanicas.js';      // entero: una pestaña abierta con las reglas de antes no tiene todo lo nuevo

const WOOD = ['#F7DDB0', '#EFCB93', '#D9A866', '#B77A3C'], WOOD_INK = '#6B3F16', RED = ['#FF8FB1', '#E0336B'], RED_INK = '#7A1548', PURPLE = '#3B2A7A';
const EVERY = M.RULES.train.every ?? 1;
/** La regla, en una frase: la de la explicación, la ayuda y los avisos. */
export const TRAIN_RULE = `${EVERY > 1 ? `Cada ${{ 2: 'dos', 3: 'tres' }[EVERY] ?? EVERY} rondas` : 'Al acabar la ronda'}, el tren recorre la vía encendida y lleva a cada uno a su próxima estación.`;

// ═════════════════════════ En el mapa ═════════════════════════
/** Un lado del circuito, encendido (bombillas y borde dorado) y apagado (en sombra, con las bombillas muertas). CSS enseña uno u otro. */
export const rail = (side, { band, edges }, k) => g({ class: `tb-sor-via tb-sor-via--${side}` }, [
  g({ class: 'tb-sor-via__off' }, [P(band, '#1A1452', { 'fill-rule': 'evenodd', opacity: 0.62 }), P(edges, null, stroke('#1A1452', 13 * k)), P(edges, null, stroke('#7A74B8', 6 * k, { 'stroke-dasharray': `0.1 ${f(27 * k)}` }))]),
  g({ class: 'tb-sor-via__on' }, [
    P(edges, null, stroke('#FFD23F', 30 * k, { opacity: 0.3 })), P(edges, null, stroke('#5A3200', 17 * k)), P(edges, null, stroke('#FFB020', 11 * k)),
    ...[0, 27].map((off, i) => P(edges, null, stroke('#FFFDE8', 9.5 * k, { 'stroke-dasharray': `0.1 ${f(54 * k)}`, 'stroke-dashoffset': f(-off * k), class: `tb-sor-bulbs tb-sor-bulbs--${i}` }))),
  ]),
]);
/** El andén en el que espera el tren: un trozo de vía. Centrado; el tren se apoya en y = 0. */
export const siding = () => {
  let ties = ''; for (let x = -92; x <= 92; x += 23) ties += `M${x} -3V11`;
  return g(null, [E(0, 12, 112, 10, NIGHT, { opacity: 0.35 }), P(ties, null, stroke(WOOD_INK, 11)), P(ties, null, stroke(WOOD[2], 6.5)), P('M-104 1H104', null, stroke('#141B5C', 8)), P('M-104 1H104', null, stroke('#DDE6FF', 3.6))]);
};
/** El cartel de la salida: cuánto falta para que salga. Con su poste, que llega al suelo en (0,0). */
export function saleSign(K, top, big) {
  const w = Math.max(132, big.length * 16 + 30);
  return g({ class: 'tb-sor-sale' }, [
    P('M0 0V-30', null, stroke(WOOD_INK, 11)), P('M0 0V-30', null, stroke(WOOD[1], 5.5)),
    R(-w / 2, -92, w, 64, 13, '#7A1548', { transform: 'translate(0 5)' }), R(-w / 2, -92, w, 64, 13, '#FFF9E8', stroke(RED_INK, 4)),
    P(`M${f(-w / 2 + 2)} -70V-79A11 11 0 0 1 ${f(-w / 2 + 13)} -90H${f(w / 2 - 13)}A11 11 0 0 1 ${f(w / 2 - 2)} -79V-70Z`, K.vert(...RED)),
    text(0, -73.5, top, 18, '#FFFFFF', { 'font-weight': 700 }), text(0, -41, big, 28, '#4A0E30', { 'font-weight': 700 }),
  ]);
}
/** El vagón: { back, front }; las fichas van entre las dos partes. Centrado como la locomotora, con las ruedas a la misma altura. */
export function wagon(K) {
  const planks = [-30, -10, 10, 30].map((x) => `M${x} -4V18`).join('');
  return {
    back: [
      E(0, 40, 48, 7, NIGHT, { opacity: 0.35 }), P('M46 20H64', null, stroke(WOOD_INK, 6)), P('M46 20H64', null, stroke('#FFC93C', 2.6)),
      R(-44, -20, 88, 36, 7, K.vert('#8A5424', '#5A3210'), stroke(WOOD_INK, 2.6)),
    ],
    front: [
      R(-46, -8, 92, 30, 7, K.vert('#8FF0C4', '#1FA98C'), stroke('#0B5E50', 2.6)), P(planks, null, stroke('#0B5E50', 2, { opacity: 0.4 })), R(-41, -4, 82, 6, 3, '#FFFFFF', { opacity: 0.35 }),
      P(starD(0, 8, 10, 4.7, 5), '#FFD23F', stroke(GOLD_INK, 2)),
      P(circleD(-27, 28, 13.5) + circleD(27, 28, 13.5), K.vert('#B58CFF', '#6E48D9'), stroke(PURPLE, 2.6)), P(circleD(-27, 28, 4.5) + circleD(27, 28, 4.5), '#FFF3B0', stroke(PURPLE, 1.6)),
    ],
  };
}
/** Sitio de cada ficha en el vagón, según cuántas suban (en unidades del mapa, desde el centro del vagón). */
export const SEATS = { 1: [[0, 0, 0.82]], 2: [[-22, 0, 0.64], [22, 0, 0.64]], 3: [[0, -7, 0.56], [-29, 0, 0.56], [29, 0, 0.56]], 4: [[-17, -20, 0.5], [17, -20, 0.5], [-23, 2, 0.5], [23, 2, 0.5]], 5: [[-17, -21, 0.47], [17, -21, 0.47], [-29, 2, 0.47], [29, 2, 0.47], [0, 2, 0.47]], 6: [[-29, -21, 0.46], [29, -21, 0.46], [0, -21, 0.46], [-29, 2, 0.46], [29, 2, 0.46], [0, 2, 0.46]] };
/** El guiño de la locomotora: un párpado sobre su ojo de delante, en las mismas unidades que ella. */
export const wink = () => g({ opacity: 0 }, [C(31, 0, 6.4, '#4DB7E8'), P('M25.5 1Q31 -5 36.5 1', null, stroke('#0E2A5C', 3))]);
/** La palanca: una caja con dos flechas y el mando, que cae hacia la vía encendida. `arm` es lo que se mueve. */
export function lever(K) {
  const arm = g({ class: 'tb-sor-lever__arm' }, [P('M0 0V-42', null, stroke(WOOD_INK, 11)), P('M0 0V-42', null, stroke('#E8ECFF', 5.5)), C(0, -46, 12, K.vert(...RED), stroke(RED_INK, 2.8)), E(-3.5, -50, 4, 2.6, '#FFFFFF', { opacity: 0.85 })]);
  const lamp = (sg) => P(`M${sg * 40} 3V-8L${sg * 66} 14L${sg * 40} 36V25H${sg * 14}V3Z`, '#FFD23F', { ...stroke(GOLD_INK, 3), class: `tb-sor-lever__lamp tb-sor-lever__lamp--${sg < 0 ? 'izquierda' : 'derecha'}` });
  return { arm, node: g({ class: 'tb-sor-lever' }, [E(0, 36, 58, 8, NIGHT, { opacity: 0.4 }), arm, R(-34, -4, 68, 36, 9, K.vert(WOOD[0], WOOD[2]), stroke(WOOD_INK, 3)), lamp(-1), lamp(1), C(0, 14, 7, K.vert('#8A5424', '#5A3210'), stroke(WOOD_INK, 2))]) };
}
export const TILT = { izquierda: -38, derecha: 38 };
/** Silueta de la locomotora, para el billete (en una caja de 36×26). */
const LOCO = `M-17 -11H-5V-3H5V-10H3V-13H13V-10H11V-3Q17 -2 17 4V6H-17Z${circleD(-10, 9, 4.4)}${circleD(1, 9, 4.4)}${circleD(11, 9, 4.4)}`;
/** Una parada en pequeño, centrada en (0,0): el planeta de su estación o, para quien ya los tiene todos, la Gran Estrella a la que lleva la puerta. */
const stopArt = (K, cell, size) => (cell.pack ? usePlanet(cell.pack, size * (cell.pack.style === 'rings' ? 1.25 : 1), true) : P(starD(0, 0, size * 0.36, size * 0.18), '#FFD23F', stroke(GOLD_INK, 2.4)));
/** El billete: papel dorado con sus muescas, el tren y la parada en la que se baja. Centrado en (0,0). */
export const ticket = (K, cell) => g({ class: 'tb-sor-ticket' }, [
  P('M-47 -21H47V-7A7 7 0 0 0 47 7V21H-47V7A7 7 0 0 0 -47 -7Z', '#5A3200', stroke('#5A3200', 5)), P('M-47 -21H47V-7A7 7 0 0 0 47 7V21H-47V7A7 7 0 0 0 -47 -7Z', K.gold()),
  P(LOCO, '#5A3200', { transform: 'translate(-26 0) scale(0.92)' }), P('M-6 -6L0 0L-6 6', null, stroke('#5A3200', 4)), C(27, 0, 24, '#5A3200'), C(27, 0, 21, '#241A66'), g({ transform: 'translate(27 0)' }, stopArt(K, cell, 58)),
]);
/** El camino hasta la estación: puntos por dentro del lazo y una punta de flecha. pts: el recorrido; el último, ya junto a la estación. `stubs`: de la vía de cada ficha al camino. */
export function route(pts, stubs, k) {
  const d = poly(pts) + stubs.map((s) => poly(s)).join(''), [x, y] = pts.at(-1), [px, py] = pts.at(-2), an = Math.atan2(y - py, x - px) * 180 / Math.PI, head = 'M-15 -14L9 0L-15 14Z';
  return g({ class: 'tb-sor-ruta' }, [
    P(d, null, stroke('#241A66', 14 * k)), P(d, null, stroke('#FFFFFF', 7.5 * k, { 'stroke-dasharray': `0.1 ${f(16 * k)}`, class: 'tb-sor-ruta__dots' })),
    g({ transform: `${tr(x, y, k)} rotate(${f(an)})` }, [P(head, '#241A66', stroke('#241A66', 12)), P(head, '#FFFFFF', stroke('#FFFFFF', 3))]),
  ]);
}

// ═════════════════════════ En la página: a quién lleva y a dónde ═════════════════════════
/** Los viajes, juntando a quienes bajan en el mismo sitio: [{ to, who: [índices] }]. */
export const trips = (rides) => rides.reduce((out, { player, to }) => { const same = out.find((x) => x.to === to); if (same) same.who.push(player); else out.push({ to, who: [player] }); return out; }, []);
export const listOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0] ?? '');
export const stopName = (cell) => (cell.pack ? shortName(cell.pack) : 'la puerta dorada');
/** «Naira y Leo → Cronos · Sami → Vital» */
export const ridesText = (spec, players, rides) => trips(rides).map(({ to, who }) => `${listOf(who.map((i) => players[i].name))} → ${stopName(spec.cells[to])}`).join(' · ');
/** Lo mismo con las caras y el dibujo de cada parada: para el cartel del final y los dos botones de la palanca. */
export function ridesEl(spec, players, rides) {
  return h('span', { class: 'tb-sor-viajes' }, trips(rides).map(({ to, who }) => {
    const d = defs(), pic = root('0 0 48 48', { size: null }); pic.append(d.el, g({ transform: 'translate(24 24)' }, [stopArt(kit(d), spec.cells[to], 60)]));
    return h('span', { class: 'tb-sor-viaje' }, [
      h('span', null, [h('span', { class: 'tb-sor-viaje__caras' }, who.map((i) => h('span', { class: 'tb-sor-viaje__cara', style: `--pc:${players[i].color}` }, [avatarUse(players[i].avatar)]))), h('em', { text: listOf(who.map((i) => players[i].name)) })]),
      h('i', { text: '→' }), h('span', null, [h('span', { class: 'tb-sor-viaje__pic' }, [pic]), h('em', { text: stopName(spec.cells[to]) })]),
    ]);
  }));
}

// ═════════════════════════ El ocho en pequeño: los botones de la palanca y la explicación ═════════════════════════
/** El ocho, con un lazo encendido y el otro apagado. `at(u)`: el punto del lazo encendido, de 0 a 1 (0 y 1, el cruce), en el sentido del tren. */
function eight(side, vertical, A, B, w) {
  const spot = (t) => { const x = A * Math.sin(t), y = -B * Math.sin(2 * t); return vertical ? [y, x] : [x, y]; };
  const half = (t0) => poly(Array.from({ length: 41 }, (_, i) => spot(t0 + Math.PI * i / 40))), t0 = side === 'izquierda' ? Math.PI : 0, on = half(t0), off = half(Math.PI - t0), hub = spot(0);
  return {
    at: (u) => { const [x, y] = spot(t0 + Math.PI * u); return { x, y }; },
    node: g(null, [
      P(off, null, stroke('#141038', w)), P(off, null, stroke('#6F69A6', w * 0.62)), P(off, null, stroke('#3E3878', w * 0.24, { 'stroke-dasharray': `0.1 ${f(w * 0.72)}` })),
      P(on, null, stroke('#FFD23F', w * 1.75, { opacity: 0.35 })), P(on, null, stroke('#5A3200', w * 1.32)), P(on, null, stroke('#FFB020', w * 1.02)), P(on, null, stroke('#FFFDE8', w * 0.36, { 'stroke-dasharray': `0.1 ${f(w * 0.85)}` })),
      C(...hub, w * 0.6, WOOD[0], stroke(WOOD_INK, w * 0.16)),
    ]),
  };
}
/** La locomotora en pequeño, mirando a la derecha, en una caja de 64×58 centrada. */
const engine = () => [
  P('M-24 -16H-3V-4H10V-13H8V-18H19V-13H17V-4Q25 -2 25 6V12H-24Z', '#E0336B', stroke('#1B1F6B', 3.4)), R(-19, -11, 11, 10, 2, '#BFF0FF', stroke('#1B1F6B', 2.4)), R(-24, 6, 49, 6, 2, '#FFD23F', stroke('#1B1F6B', 2)),
  ...[-15, 0, 15].flatMap((x) => [C(x, 15, 7, '#6E48D9', stroke('#1B1F6B', 2.6)), C(x, 15, 2.4, '#FFF3B0')]),
];
export const leverWords = (side, vertical) => `Se enciende la vía ${vertical ? (side === 'izquierda' ? 'de arriba' : 'de abajo') : side === 'izquierda' ? 'de la izquierda' : 'de la derecha'}`;
/**
 * El ocho con ese lado encendido y el tren en él: el dibujo de los dos botones de la fase `palanca`.
 * @param {'izquierda'|'derecha'} side   @param {{size?:number|null, title?:string, vertical?:boolean}} o  vertical: con el mapa de pie, la vía izquierda es la de arriba
 */
export function leverEl(side, { size = 96, title, vertical = false } = {}) {
  const s = root(vertical ? '0 0 92 132' : '0 0 132 92', { size, title: title ?? leverWords(side, vertical), cls: 'tb-sor-leverico' }), sg = side === 'izquierda' ? -1 : 1, { node } = eight(side, vertical, 54, 34, 12);
  s.append(g({ transform: vertical ? 'translate(46 66)' : 'translate(66 46)' }, [node, g({ transform: vertical ? `translate(0 ${sg * 36}) scale(0.72)` : `translate(${sg * 35} 0) scale(${0.72 * -sg} 0.72)` }, engine())]));
  return s;
}
/**
 * La regla contada con un dibujo que se mueve: alguien en la vía encendida, el tren que lo recoge y su estación. Y una sola frase.
 * @param {object} o  pack: el planeta de la estación · player: quién viaja · move(node, frames, opts): quien lo mueve; si no, da vueltas solo · still: quieto
 * @returns {HTMLElement}
 */
export function explainEl({ pack, player, vertical = false, ms = 4200, still = calm(), move = (node, frames, opts) => node.animate(frames, { ...opts, iterations: Infinity }) }) {
  const d = defs(), K = kit(d), [W, H] = vertical ? [274, 344] : [420, 232], s = root(`0 0 ${W} ${H}`, { size: null, title: null }), o = eight('izquierda', vertical, vertical ? 130 : 150, vertical ? 74 : 70, 26);
  const at = tr(W / 2 + 6, H / 2 + (vertical ? 16 : 20)), HOME = 0.33, FROM = 0.78, stop = o.at(HOME), seat = o.at(FROM), cell = { pack };
  const out = vertical ? { x: stop.x - 30, y: stop.y - 26 } : { x: stop.x - 34, y: stop.y - 34 };
  const face = g(null, [C(0, 0, 21, '#141038'), C(0, 0, 18.5, player.color), C(0, 0, 15.5, '#FFFFFF'), nest(avatarUse(player.avatar), -15, -15, 30)]), pass = g({ transform: 'translate(0 -36) scale(0.62)' }, [ticket(K, cell)]);
  const who = g(null, [face, pass]), train = g(null, [g({ class: 'tb-sor-mini' }, engine())]), party = P(starD(0, 0, 46, 24, 9), '#FFE066', { opacity: 0, transform: tr(stop.x, stop.y) });
  s.append(d.el, g({ transform: at }, [
    g({ transform: tr(out.x, out.y) }, [usePlanet(pack, 112, true)]), o.node, P(circleD(stop.x, stop.y, 21), '#FFD23F', stroke(GOLD_INK, 5)), P(starD(stop.x, stop.y, 11, 5, 5), '#FFFBE0', stroke(GOLD_INK, 2)), party, train, who,
  ]));
  const T = (p, sx = 1, sc = 0.86) => `translate(${f(p.x)}px, ${f(p.y)}px) scale(${f(sx * sc * 100) / 100}, ${sc})`;
  if (still) { train.style.transform = T(o.at(0.6), 1); who.style.transform = put(seat.x, seat.y); s.append(g({ transform: at }, [flight(seat, stop)])); } else {
    // 0,16: sale · hasta 0,78, la vuelta entera · en `up` sube quien esperaba y al final baja en su estación
    const N = 60, go = 0.14, end = 0.76, turn = (t) => { const u = ease(Math.min(1, Math.max(0, (t - go) / (end - go)))); return (HOME + u) % 1; }, up = Array.from({ length: 200 }, (_, i) => i / 200).find((t) => t > go && turn(t) >= FROM), trainAt = (t) => { const u = turn(t), p = o.at(u), q = o.at((u + 0.01) % 1); return { x: p.x, y: p.y - 8, side: Math.max(-1, Math.min(1, (q.x - p.x) * 0.8)) }; };
    const times = Array.from({ length: N + 1 }, (_, i) => i / N), side = (v) => (Math.abs(v) < 0.25 ? (v < 0 ? -0.25 : 0.25) : v);
    move(train, times.map((t) => { const p = trainAt(t); return { transform: T(p, side(p.side)), offset: t }; }), { duration: ms, easing: 'linear' });
    move(who, times.map((t) => { const p = trainAt(t), v = Math.min(1, Math.max(0, (t - up) / 0.05)), w = Math.min(1, Math.max(0, (t - end) / 0.08)), a = { x: lerp(seat.x, p.x, v), y: lerp(seat.y, p.y - 20, v) - 60 * v * (1 - v) }; return { transform: put(lerp(a.x, stop.x, w), lerp(a.y, stop.y - 4, w) - 90 * w * (1 - w), lerp(1, 0.8, v * (1 - w))), offset: t }; }), { duration: ms, easing: 'linear' });
    move(pass, [{ opacity: 1, offset: 0 }, { opacity: 1, offset: up }, { opacity: 0, offset: up + 0.03 }, { opacity: 0, offset: 1 }], { duration: ms, easing: 'linear' });
    move(party, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: end + 0.05 }, { opacity: 0.95, offset: end + 0.1 }, { opacity: 0.55, offset: 1 }], { duration: ms, easing: 'linear' });
  }
  return h('div', { class: 'tb-sor-explica' }, [s, h('p', { text: TRAIN_RULE })]);
}
/** La flecha del dibujo quieto: de donde está a su estación, con un arco. */
const flight = (a, b) => { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = `M${f(a.x)} ${f(a.y)}Q${f(mx + (a.y - b.y) * 0.35)} ${f(my + (b.x - a.x) * 0.35)} ${f(b.x)} ${f(b.y)}`; return g(null, [P(d, null, stroke('#241A66', 10)), P(d, null, stroke('#FFFFFF', 5, { 'stroke-dasharray': '0.1 11' }))]); };
