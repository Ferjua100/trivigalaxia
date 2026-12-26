// Clásicos · LA MESA: dónde va cada cosa (contrato: docs/CLASICOS.md §10.4). Funciones puras, sin DOM: se prueban en tests/unit/clasicos-mesa.test.js.
//
//   layout({ w, h, others, cards, calc, watching, text }) → todo lo que hace falta para pintar y para hacer volar cartas, en píxeles de la mesa
//   sortHand(ids, { first })                              el orden de la mano: por color y, dentro, por número; especiales detrás y comodines al final
//   seatsAround(seats, me)                                los demás, en el sentido de las agujas desde mi izquierda
//   beamTo(L, i)                                          el haz que señala a quien le toca: su giro y hasta dónde llega. `i`: su lugar en L.seats; -1, yo
//
// La mesa sale de la ventana, de cuánta gente hay y de cuántas cartas se tienen: no hay tamaños escritos en ningún otro sitio. Tres formas:
//   'flat' tumbada (baja y más ancha que alta) · 'wide' ancha (ordenador) · 'tall' de pie (lo demás)
import { COLORS, card } from '/shared/clasicos/cartas.js';

export const RATIO = 1.5;                    // alto entre ancho de una carta
export const TOUCH = 44;                     // lo menos que se toca con el dedo
const PEEK = { flat: 38, wide: TOUCH, tall: TOUCH };                  // en abanico, lo que asoma de cada carta como poco
const SIGN_ORDER = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'turn', '+2', 'wild', '+4'];
const round = (n) => Math.round(n * 10) / 10;

/** `first`: las que valen, delante. Solo cuando la mano se desliza y si no quedarían fuera de la vista. */
export function sortHand(ids, { first = [] } = {}) {
  const key = (id) => { const c = card(id); return (first.includes(id) ? 0 : 10_000) + (c.wild ? 4 : COLORS.indexOf(c.color)) * 100 + SIGN_ORDER.indexOf(c.sign); };
  return [...ids].sort((a, b) => key(a) - key(b) || (a < b ? -1 : 1));
}
/** De `seats` (los asientos con alguien), los demás, empezando por el que juega después de mí con el sentido de salida: el de mi izquierda. */
export function seatsAround(seats, me) {
  const list = [...seats].sort((a, b) => a - b), at = list.indexOf(me);
  return at < 0 ? list : [...list.slice(at + 1), ...list.slice(0, at)];
}

/** La mano: cuántas filas y qué ancho de carta. Gana la que deja la carta más grande; en la normal, una fila puede ir en abanico. */
function handOf({ form, small, w, h, cards: n, calc, text }) {
  if (!n) return { rows: 0, cols: 0, cw: 0, step: 0, gap: 0, height: 0, slide: false, width: 0, fan: false };
  const wide = form === 'wide', flat = form === 'flat', side = wide ? 272 : small ? 9 : 20, room = w - side * 2, gap = small || flat ? 5 : 8;
  const maxH = flat ? 108 : wide ? Math.min(210, h * 0.25) : h < 700 ? (n > 12 ? 222 : 176) : small ? 224 : 330, cap = flat ? 72 : wide ? 128 : small ? 88 : 128;
  const byHeight = (rows) => Math.min(cap, (maxH * (rows > 1 && wide ? 1.32 : 1) - (rows - 1) * gap - 10) / rows / RATIO);
  let best = null;
  for (let rows = 1; rows <= 3; rows++) {
    const cols = Math.ceil(n / rows), tall = byHeight(rows);
    let cw = Math.min(tall, (room - (cols - 1) * gap) / cols), step = cw + gap, fan = false;
    if (!calc && rows === 1 && cw < tall && n > 1) { const p = (room - tall - (small ? 10 : 0)) / (n - 1); if (p >= Math.max(PEEK[form], tall * 0.5)) { cw = tall; step = p; fan = true; } }
    if (!best || cw > best.cw * 1.12) best = { rows, cols, cw, step, gap, fan };
  }
  let slide = false;
  if (best.cw < TOUCH - 0.5) {               // no caben: se deslizan de lado todas las filas juntas, con las cartas a un tamaño que se lee
    const rows = [3, 2, 1].find((r) => byHeight(r) >= TOUCH + 2) ?? 1, cw = Math.min(byHeight(rows), Math.max(TOUCH + 4, 52 * text));
    best = { rows, cols: Math.ceil(n / rows), cw, step: cw + gap, gap, fan: false };
    slide = true;
  }
  const { rows, cols, cw, step } = best;
  return { ...best, slide, height: rows * cw * RATIO + (rows - 1) * gap, width: (cols - 1) * step + cw };
}
/** El centro de cada carta, desde el centro de arriba de la mano (si se desliza, desde su esquina izquierda), y lo que se inclina. */
function spots({ rows, cols, cw, step, gap, slide }, n, calc) {
  const height = cw * RATIO, short = n - (rows - 1) * cols;              // la fila de arriba es la que puede ir más vacía
  return Array.from({ length: n }, (_, i) => {
    if (slide) { const row = i % rows, col = Math.floor(i / rows); return { row, col, x: round(col * step + cw / 2), y: round(row * (height + gap) + height / 2), r: 0 }; }
    const top = i < short, row = top ? 0 : 1 + Math.floor((i - short) / cols), col = top ? i : (i - short) % cols, inRow = top ? short : cols;
    const off = col - (inRow - 1) / 2, bend = rows === 1 && inRow > 2 && !calc ? off : 0;
    return { row, col, x: round(off * step), y: round(row * (height + gap) + height / 2 + Math.abs(bend) ** 2 * Math.min(1.4, 12 / inRow ** 1.6)), r: round(bend * Math.min(2.2, 16 / inRow)) };
  });
}

/**
 * A quien le toca le crece la cara y su placa lleva «Le toca» (los tamaños, en clasicos-mesa.css). Aquí, lo que cabe en cada sitio, sin salirse ni pisar los
 * botones de arriba, las placas de los demás, las pilas ni lo mío: `line`, si la etiqueta va en el renglón del nombre (si no, encima) · `lift`, lo que sube la
 * cara · `drop`, lo que baja la placa · `room`, su ancho como mucho · `reach`, hasta dónde se acerca a las pilas, desde el centro del sitio · `face` y `plate`, lo
 * que ocupan.
 */
function grown({ form, small, av, w, text, seats, piles, low }) {
  const tall = form === 'tall', flat = form === 'flat', R = av * 0.63 + 9, row = Math.max(23, av * 0.43), tag = Math.max(23, av * 0.37), long = small ? 73 : av * 1.35;
  const heads = tall ? (small ? [31, w - 31, w - 83] : [41, w - 41, w - 95]) : flat ? [] : [289 + (text - 1) * 300, 235 + (text - 1) * 300], hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  return seats.map((s) => {
    const rest = s.y - av * 0.275, top = s.y + av * 0.095, others = seats.filter((o) => o !== s);             // el centro de la cara y el borde de arriba de la placa, sin crecer
    const above = [...heads.map((x) => ({ x, y: small ? 28 : 31, hw: 0, r: 23 })), ...others.filter((o) => o.y < s.y).map((o) => ({ x: o.x, y: o.y + av * 0.095 + row + 2, hw: av * 0.9, r: 0 }))];
    const lowest = Math.max(R + 2, ...above.map((o) => { const dx = Math.max(0, Math.abs(s.x - o.x) - o.hw), r = R + o.r; return dx < r ? o.y + Math.sqrt(r * r - dx * dx) : 0; }));
    const x = Math.max(long + 2, Math.min(w - long - 2, s.x)), box = { x0: x - long, x1: x + long, y0: top, y1: top + row }, free = !piles.some((p) => hits(box, p)) && !others.some((o) => hits(box, { x0: o.x - av * 0.9, x1: o.x + av * 0.9, y0: o.y - av * 0.775, y1: o.y + av * 0.095 + row }));
    const line = !tall || (free && top - tag - Math.max(rest - av * 0.3, lowest) + av * 0.63 < av * 0.7);
    const beneath = others.filter((o) => o.y > s.y && Math.abs(o.x - s.x) < av * 1.2).map((o) => o.y - av * 0.775 - 1);                      // las caras de debajo
    const drop = !flat ? 0 : Math.max(-4, Math.min(7, ...[...(s.x + long < piles[0].x0 || s.x - long > piles[0].x1 ? [] : [piles[0].y0 - 1]), ...beneath].map((y) => y - top - row)));
    const y = Math.min(Math.max(line ? rest : rest - av * 0.3, lowest), top + drop - (line ? 0 : tag) + av * 0.06);                   // y como poco se ve media cara
    const at = { y0: top + drop, y1: top + drop + row }, level = (o) => at.y0 < o.y1 && at.y1 > o.y0, inward = Math.sign(w / 2 - s.x);
    const reach = !line || Math.abs(s.x - w / 2) < av ? 999 : Math.min(999, ...piles.filter(level).map((p) => Math.max(p.x0 - s.x, s.x - p.x1) - 4),
      ...others.filter((o) => (o.x - s.x) * inward > av * 1.2 && level({ y0: o.y - av * 0.775, y1: o.y + av * 0.095 + row })).map((o) => Math.abs(o.x - s.x) - av * 1.2));
    return { line, lift: round(rest - y), drop: round(drop), reach: round(reach), room: round(flat && s.side === 'left' && top + row > low ? Math.min(160, reach + s.x - 157) : tall && small ? 146 : small ? 160 : av * 3.4), face: { x: s.x, y: round(y), hw: R, hh: R }, plate: { x: s.x, y: round(line ? top + drop + row / 2 : top + (row - tag) / 2), hw: line ? long : av * 0.95, hh: line ? row / 2 : (row + tag) / 2 } };
  });
}

/**
 * @param {{ w:number, h:number, others:number, cards:number, calc:boolean, watching?:boolean, text?:number }} o
 *   w, h: la mesa entera · others: cuántas personas se ven alrededor · text: cuánto crece la letra (1 lo normal; letra grande y dislexia, más)
 */
export function layout({ w, h, others: k, cards: n, calc, watching = false, text = 1 }) {
  const form = h < 520 && w > h ? 'flat' : w >= 1000 ? 'wide' : 'tall', small = w < 600 || form === 'flat', flat = form === 'flat', wide = form === 'wide';
  const hand = handOf({ form, small, w, h, cards: n, calc, text });
  const headH = flat ? 0 : small ? 52 : 62, youH = form === 'tall' ? (small ? 58 : 84) * (text > 1 ? 1 + (text - 1) * 1.6 : 1) : 0;
  const foot = hand.height + 10 + (flat ? 8 : small ? 12 : 22), air = flat ? 5 : small ? 4 : 10;
  // el tapete
  const F = flat ? { x: 168, y: 6, w: w - 336, h: h - foot - 14 } : { x: small ? 6 : 18, y: headH + air, w: w - (small ? 12 : 36), h: h - headH - youH - foot - air * 2 };
  if (wide) { F.y = 24; F.h = h - foot - 42; F.w = Math.min(w - 420, 1100); F.x = (w - F.w) / 2; }
  // las caras: por el borde, en una curva entre óvalo y rectángulo
  const av = flat ? (k > 5 ? 34 : 40) : small ? (k > 4 ? 42 : k > 2 ? 48 : 58) : wide ? (k > 5 ? 58 : 68) : k > 5 ? 70 : 82;
  const sH = av * 1.55, sW = av * 1.7, a = F.w / 2 - sW / 2 + (small ? 6 : 2), b = F.h / 2 - sH / 2, bend = form === 'tall' ? 2.7 : 3, long = form === 'tall' && F.h > F.w * 1.05;
  const arc = k === 1 ? 0 : k === 2 ? 96 : k === 3 ? (long ? 128 : 180) : k <= 5 ? (long ? 176 : 206) : k >= 8 ? 262 : form === 'tall' ? 236 : 222;
  const seats = Array.from({ length: k }, (_, i) => {
    const t = ((k === 1 ? 270 : 270 - arc / 2 + (arc * i) / (k - 1)) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), r = (Math.abs(c) ** bend + Math.abs(s) ** bend) ** (-1 / bend);
    return { x: round(F.x + F.w / 2 + a * c * r), y: round(F.y + F.h / 2 + b * s * r), side: c < -0.5 ? 'left' : c > 0.5 ? 'right' : 'top' };
  });
  // las dos pilas, tan grandes como deje la gente de alrededor; con poca gente las caras van arriba y las pilas crecen debajo
  const sides = long ? k > 3 : k > 2, dy = sides ? sH * 0.42 : sH * (k > 1 ? 1.02 : 0.62);
  const freeH = F.h - (sides ? sH * 1.05 : dy + sH * 0.3) - (form === 'tall' && small ? 38 : small ? 22 : 40), freeW = F.w - (sides ? sW * 2 + 6 : sW * 0.9);
  const chip = (p) => Math.max(14, p * 0.17) * 1.62 + Math.max(9, p * 0.13), pw = Math.max(46, Math.min(wide ? 128 : small ? 104 : 168, (freeW - 22) / 2.75, (freeH - 34) / 1.92));
  const bW = pw * 2.45, bH = pw * RATIO + chip(pw), rx = Math.min(bW * 0.72 + 6, freeW / 2 + (small ? 6 : 0)), ry = Math.min(bH * 0.71 + 4, freeH / 2 + 6);
  const cx = F.x + F.w / 2, cy = F.y + F.h / 2 + dy / 2, py = cy - chip(pw) / 2;
  const handTop = h - 8 - hand.height, handLeft = hand.slide ? (wide ? 272 : small ? 9 : 20) + 48 : w / 2, handW = hand.slide ? w - handLeft * 2 : hand.width;
  const at = spots(hand, n, calc);
  const bigger = text > 1.05, em = Math.max(14, pw * 0.17) * (bigger ? 1.16 : 1), end = py + pw * 0.75 + chip(pw);                   // las pilas, y sus chapas: con «Amarillo» son más anchas
  const piles = [{ x0: cx - pw * 1.31, x1: cx + pw * 1.31, y0: py - pw * 0.81, y1: end }, { x0: cx - pw * 0.725 - em * 2.15, x1: cx + pw * 0.725 + em * 3.35, y0: end - em * 1.62 - 3, y1: end + 3 }];
  grown({ form, small, av, w, text, seats, piles, low: h - foot - (bigger ? 120 : 104) }).forEach((t, i) => { seats[i].turn = t; });
  // «¡Te toca!», en grande: en el hueco entre las chapas de las pilas y lo mío (la franja, o la mano con las que suben). En un móvil ahí saldría
  // pequeño o taparía algo: lo dice mi franja (`band`)
  const under = py + pw * 0.75 + chip(pw) + 3, over = (form === 'tall' ? h - foot - youH - 10 : handTop - (hand.rows === 1 ? hand.cw * 0.15 : 0) - 7), gap = over - under;
  const beside = seats.filter((s) => s.y + av * 0.8 > under && s.y - av * 0.8 < over).map((s) => 2 * (Math.abs(s.x - cx) - av * 0.95));             // entre quienes estén a los lados
  const size = Math.max(18, Math.min(54, (gap - 14) / 1.8, ...beside.map((free) => free / 7.8))), point = gap >= size * 2.35 + 16;
  const tail = F.y + F.h - av * 0.5 - 20, tip = pw * 1.45 >= 74 * text + 28 || tail - under >= 11;                // la punta del haz hacia mí: entre las dos chapas, o por debajo
  return {
    form, small, text, field: F, av: round(av), seats, pw: round(pw), rx: round(rx), ry: round(ry), dy: round(dy), center: { x: round(cx), y: round(cy) },
    deck: { x: round(cx - pw * 0.725), y: round(py), w: round(pw) }, pile: { x: round(cx + pw * 0.725), y: round(py), w: round(pw) },
    you: { h: round(youH), bottom: round(foot + (flat ? 6 : 0)), x: round(w / 2), y: round(handTop + hand.height / 2) },
    /** Dónde van los carteles: debajo de las pilas y sin tapar lo de abajo. Es su centro; en un móvil de pie, su borde de abajo (los de dos líneas crecen hacia arriba). */
    sign: { x: round(cx), y: round(flat ? F.y + F.h - 18 : form === 'tall' && small ? Math.min(cy + ry + 26, F.y + F.h + 10) : Math.min(cy + ry + 4, F.y + F.h - 26)) },
    mine: { band: small || size < 30, y: round(under + (gap - (point ? size * 0.5 : 0)) / 2), size: round(size), point, tail: round(tail), tip },
    low: wide && gap < 112,                  // no cabe un panel alto debajo de las pilas
    hand: { ...hand, cw: round(hand.cw), height: round(hand.height), width: round(hand.width), top: round(handTop), left: round(handLeft), view: round(handW) }, spots: at,
    watching,
  };
}
/** Dónde entra en una caja (centro y medio lado) la línea que sale de `o` hacia (ux, uy): su distancia, o infinito si no la toca. */
const enters = (o, ux, uy, { x, y, hw, hh }) => {
  const a = [(x - hw - o.x) / ux, (x + hw - o.x) / ux].sort((p, q) => p - q), b = [(y - hh - o.y) / uy, (y + hh - o.y) / uy].sort((p, q) => p - q), near = Math.max(a[0], b[0]);
  return near > 0 && near <= Math.min(a[1], b[1]) ? near : Infinity;
};
/**
 * El haz de luz que señala a quien le toca: de dónde sale (x, y), sus grados (0, a la derecha; 90, hacia mí), su largo y si le cabe la punta.
 * Sale del centro; si las pilas lo taparían casi entero, de la altura de su cara. Acaba justo antes de su cara y su placa, o en el borde si me toca a mí.
 */
export function beamTo(L, i) {
  const { center, seats, deck, pile } = L, s = seats[i];
  if (!s) return { ...center, r: 90, length: round(L.mine.tail - center.y), tip: L.mine.tip };
  const { face, plate } = s.turn;
  const piles = [deck, pile].map((p) => ({ x: p.x, y: p.y + p.w * 0.17, hw: p.w / 2 + 4, hh: p.w * 0.92 }));
  const from = (o) => {
    const far = Math.hypot(face.x - o.x, face.y - o.y) || 1, ux = (face.x - o.x) / far || 1e-6, uy = (face.y - o.y) / far || 1e-6, length = Math.max(0, Math.min(enters(o, ux, uy, face), enters(o, ux, uy, plate), far) - 4);
    let seen = 4;                             // lo que se ve, desde la punta hasta la primera pila
    while (seen < length && !piles.some((p) => Math.abs(o.x + ux * (length - seen) - p.x) < p.hw + 6 && Math.abs(o.y + uy * (length - seen) - p.y) < p.hh + 6)) seen += 4;
    return { x: round(o.x), y: round(o.y), r: round((Math.atan2(uy, ux) * 180) / Math.PI), length: round(length), tip: seen > 24, seen };
  };
  const straight = from(center), level = straight.seen < 64 ? from({ x: center.x, y: face.y }) : straight;
  return level.seen > straight.seen + 8 ? level : straight;
}
/** Las flechas quietas de la órbita, desde su centro. */
export const orbitMarks = ({ rx, ry }, count = 14) => Array.from({ length: count }, (_, i) => {
  const t = (i / count) * Math.PI * 2 + 0.22;
  return { x: round((rx - 4) * Math.cos(t)), y: round((ry - 4) * Math.sin(t)), r: round((Math.atan2(ry * Math.cos(t), -rx * Math.sin(t)) * 180) / Math.PI) };
});
