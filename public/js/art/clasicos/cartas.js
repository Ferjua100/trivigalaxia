// Clásicos · LA BARAJA de La Última Carta: 108 cartas dibujadas en SVG, sin un solo archivo de imagen (contrato: docs/CLASICOS.md §10.1).
//
//   cartaEl({ color, sign, op }, { title })     una carta. color: 'red'|'yellow'|'green'|'blue'|null · sign: el de shared/clasicos/cartas.js ('0'…'9', 'skip',
//                                               'turn', '+2', 'wild', '+4') · op: { text, mark } o un texto. title: true (se lee sola), un texto, o false (la nombra quien la pone)
//   reversoEl(back, { title })                  el dorso `back` (BACKS de shared/clasicos/premios.js; los dibujos, en ./reversos.js)
//   formaEl(color) · ruedaEl()                  la forma de cada color y la rueda de los cuatro
//   COLOR_ART · cardName(carta)                 tonos, forma y nombre de cada color · «7 rojo», «Más dos verde»
//   splitOp(texto)                              dónde se parte una operación larga
//
// Lienzo de 200 × 300. Lo que se repite se dibuja una vez: los degradados, en una hoja escondida; los dorsos, como imagen: en una mesa
// de ocho hay más de cien dibujos a la vista. Una carta es siempre un nodo nuevo; quien la pone la guarda y la recoloca, no la vuelve a pedir.
import { el, g, P, C, R, add, root, defs, stroke, starD, rng } from '/js/art/core.js';
import { logoEl } from '/js/art/logo.js';

/** hi, base, lo: el degradado · ink: la versión oscura, para contornos y para el número de la carta dentro de su operación · d: la forma, centrada en 0,0 (±15). */
export const COLOR_ART = Object.freeze({
  red: { name: 'Rojo', shape: 'triángulo', hi: '#FF6157', base: '#E22B33', lo: '#A30F22', ink: '#7A0A1C', d: 'M0-13.500L14.500 11.500H-14.500Z' },
  yellow: { name: 'Amarillo', shape: 'círculo', hi: '#FFE067', base: '#FFC41F', lo: '#E89400', ink: '#8A4B00', d: 'M-13 0A13 13 0 1 0 13 0A13 13 0 1 0-13 0Z' },
  green: { name: 'Verde', shape: 'cuadrado', hi: '#4FD07A', base: '#1FA24D', lo: '#0C6E35', ink: '#07502A', d: 'M-9.500-12H9.500Q12-12 12-9.500V9.500Q12 12 9.500 12H-9.500Q-12 12-12 9.500V-9.500Q-12-12-9.500-12Z' },
  blue: { name: 'Azul', shape: 'rombo', hi: '#5B9BFF', base: '#1F66E5', lo: '#0E3FA8', ink: '#0A2C7C', d: 'M0-15.500L13 0L0 15.500L-13 0Z' },
});
const COLORS = Object.keys(COLOR_ART);
const BLACK = { hi: '#3A3566', base: '#1E1A3E', lo: '#0E0B24', ink: '#0A0820' };
const SIGN_NAMES = { skip: 'Salta', turn: 'Cambio de sentido', '+2': 'Más dos', wild: 'Cambia color', '+4': 'Cambia color y más cuatro' };
/** Cómo se llama una carta en voz alta. */
export const cardName = ({ color, sign }) => `${SIGN_NAMES[sign] ?? sign}${color ? ` ${COLOR_ART[color].name.toLowerCase()}` : ''}`;

const DISPLAY = 'Fredoka, Nunito, sans-serif', BODY = 'Nunito, sans-serif', M = 13, W = 200 - M * 2, H = 300 - M * 2, BORDER = 15;
const text = (t, x, y, size, o = {}) => el('text', { x, y, 'text-anchor': 'middle', 'font-size': size, 'font-family': o.family ?? DISPLAY, 'font-weight': o.weight ?? 700, fill: o.fill ?? '#fff', stroke: o.ink, 'stroke-width': o.width, 'stroke-linejoin': 'round', 'paint-order': 'stroke', 'letter-spacing': o.gap, 'text-rendering': 'geometricPrecision' }, t);      // sin geometricPrecision, el navegador rehace el texto en cada tamaño: se nota al volar

/* ───────── la hoja de piezas comunes ───────── */
let sheet = null;
function common() {
  if (sheet?.isConnected) return sheet;
  const lin = (id, k) => el('linearGradient', { id, x1: 0, y1: 0, x2: 0.55, y2: 1 }, [[0, k.hi], [0.5, k.base], [1, k.lo]].map(([offset, c]) => el('stop', { offset, 'stop-color': c })));
  sheet = el('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false', class: 'cta-hoja' }, [el('defs', null, [...COLORS.map((c) => lin(`cta-${c}`, COLOR_ART[c])), lin('cta-black', BLACK)])]);
  document.body.prepend(sheet);
  return sheet;
}

/* ───────── signos ───────── */
/** Un signo de trazo con su contorno, para que se lea también sobre el amarillo. */
const outlined = (d, ink, w, b = BORDER) => [P(d, null, stroke(ink, w + b, { transform: 'translate(0 5)' })), P(d, null, stroke(ink, w + b)), P(d, null, stroke('#FFFFFF', w))];
function arrows(ink, border, shadow = false) {
  const body = 'M-25 48V-14M25-48V14', tips = 'M-49-13L-25-46L-1-13ZM49 13L25 46L1 13Z', w = 20;
  const edge = [P(body, null, stroke(ink, w + border)), P(tips, ink, stroke(ink, border + 6))];
  return shadow ? edge : [...edge, P(body, null, stroke('#fff', w)), P(tips, '#fff', stroke('#fff', 6))];
}
function wheel(r = 62, shapes = true) {
  const s = 4;
  return g(null, [C(0, 0, r + 8, '#FFFFFF'), ...[['red', -1, -1], ['yellow', 1, -1], ['blue', -1, 1], ['green', 1, 1]].map(([c, sx, sy]) => g(null, [
    P(`M${sx * s} ${sy * s}V${sy * r}A${r} ${r} 0 0 ${sx * sy > 0 ? 0 : 1} ${sx * r} ${sy * s}Z`, COLOR_ART[c].base),
    shapes ? g({ transform: `translate(${sx * r * 0.43} ${sy * r * 0.43}) scale(${r / 65})` }, [P(COLOR_ART[c].d, '#FFFFFF')]) : null]))]);
}
export function formaEl(color, { size = null, fill = '#FFFFFF', title } = {}) {
  const s = root('-20 -20 40 40', { size, title, cls: 'cta-forma' });
  s.append(P(COLOR_ART[color].d, fill));
  return s;
}
export function ruedaEl({ size = null, shapes = true, title } = {}) {
  const s = root('-72 -72 144 144', { size, title, cls: 'cta-rueda' });
  s.append(wheel(62, shapes));
  return s;
}

/* ───────── la operación ───────── */
/**
 * Una operación en una línea o en dos, partida por donde se lee bien: «doble / 13», «100 − / 7 × 8», «(6 + 4) / × 3», «50 % / de 70».
 * @returns {Array<{ text:string, at:number }>}  `at`: dónde empieza cada línea en el texto, para saber dónde ha caído el número de la carta
 */
export function splitOp(op) {
  const half = /^(?:(?:el|la) )?(doble|mitad) de (\d+)$/i.exec(op);
  if (half) return [{ text: half[1], at: op.indexOf(half[1]) }, { text: half[2], at: op.length - half[2].length }];
  if (op.length < 9) return [{ text: op, at: 0 }];
  const w = [...op.matchAll(/\S+/g)].map((m) => ({ t: m[0], at: m.index }));
  if (w.length < 2) return [{ text: op, at: 0 }];
  let i = w.length === 2 ? 1 : 2;
  if (op.startsWith('(')) i = w.findIndex((x) => x.t.endsWith(')')) + 1;
  else if (w.length === 3) i = w[1].t === '%' ? 2 : 1;
  else if (w.length === 5 && /[×:]/.test(w[1].t)) i = 3;
  return [{ text: op.slice(0, w[i].at).trimEnd(), at: 0 }, { text: op.slice(w[i].at), at: w[i].at }];
}
/** Lo que en palabras no cabe en una carta («La cuarta parte de 16»), como en la mano: «¼ de 16». Con el número de la carta en su sitio. */
function briefOp({ text: t, mark }) {
  for (const [long, brief] of [['La cuarta parte de ', '¼ de '], ['El ', '']]) {
    if (t.startsWith(long) && (brief || t.includes('%'))) return { text: brief + t.slice(long.length), mark: mark < 0 ? mark : mark - long.length + brief.length };
  }
  return { text: t.replace(' al cuadrado', '²'), mark };
}
/** Una línea, con el número de la carta en la versión oscura de su color. */
function line({ text: t, at }, mark, ink, x, y, size, gap) {
  const k = mark - at, inside = mark >= 0 && k >= 0 && k < t.length;
  return text(inside ? [k ? el('tspan', null, t.slice(0, k)) : null, el('tspan', { fill: ink }, t[k]), k + 1 < t.length ? el('tspan', null, t.slice(k + 1)) : null] : t, x, y, size, { family: BODY, weight: 900, fill: '#1D1747', gap });
}

/* ───────── la carta ───────── */
const blanks = new Map();                 // las que no llevan operación se dibujan una vez y se copian
export function cartaEl({ color = null, sign, op = null }, { title = true } = {}) {
  common();
  const o = op && briefOp(typeof op === 'string' ? { text: op, mark: -1 } : op), key = `${color}${sign}`;
  let s;
  if (o) s = draw(color, sign, o);
  else { if (!blanks.has(key)) blanks.set(key, draw(color, sign, null)); s = blanks.get(key).cloneNode(true); }
  if (title) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', title === true ? `${cardName({ color, sign })}${o ? `, operación ${o.text}` : ''}` : title); }
  else s.setAttribute('aria-hidden', 'true');
  return s;
}
function draw(color, sign, op) {
  const K = COLOR_ART[color] ?? BLACK, num = /^\d$/.test(sign), lines = op ? splitOp(op.text) : [], two = lines.length > 1;
  const s = root('0 0 200 300', { cls: 'cta' }), put = (...n) => add(s, n);
  s.removeAttribute('aria-hidden');
  put(R(1, 1, 198, 298, 25, '#FFFFFF', { stroke: '#C9CEE6', 'stroke-width': 2 }), R(M, M, W, H, 15, `url(#cta-${color ?? 'black'})`));
  // la forma del color, enorme y suave, detrás: se distingue el palo sin mirar el color
  if (color) put(g({ transform: `translate(100 ${two ? 104 : op ? 122 : 152}) scale(${op ? 5 : 6.2})` }, [P(K.d, '#FFFFFF', { opacity: 0.17 })]));

  const shape = (x, y, k) => g({ transform: `translate(${x} ${y}) scale(${k})` }, [P(K.d, '#fff', { stroke: K.ink, 'stroke-width': 4, 'paint-order': 'stroke', 'stroke-linejoin': 'round' })]);
  const mini = () => {
    if (num) return text(sign, 0, 0, 44, { ink: K.ink, width: 7 });
    if (sign === '+2' || sign === '+4') return text(sign, 7, 0, 42, { ink: K.ink, width: 7, gap: -2 });
    if (sign === 'skip') return g({ transform: 'translate(2 -16)' }, outlined('M-14 0A14 14 0 1 0 14 0A14 14 0 1 0-14 0M-9.500 9.500L9.500-9.500', K.ink, 6, 6).slice(1));
    if (sign === 'turn') return g({ transform: 'translate(2 -16) scale(.3)' }, arrows(K.ink, 22));
    return g({ transform: 'translate(3 -14) scale(.3)' }, [wheel(62, false)]);
  };
  const corner = () => [g({ transform: `translate(${M + 24} ${M + 43})` }, [mini()]), color ? shape(M + 24, M + 62, 0.74) : null];
  if (op) put(shape(M + 24, M + 25, 1.02)); else put(g(null, corner()), g({ transform: 'rotate(180 100 150)' }, corner()));

  const big = (t, x, y, size, gap) => [text(t, x, y + 6, size, { fill: K.ink, ink: K.ink, width: BORDER, gap }), text(t, x, y, size, { ink: K.ink, width: BORDER, gap })];
  if (num) {
    put(big(sign, 100, two ? 152 : op ? 184 : 220, two ? 140 : op ? 172 : 182));
    if (sign === '6' || sign === '9') put(op ? R(66, two ? 160 : 193, 68, 8, 4, '#fff', { stroke: K.ink, 'stroke-width': 4, 'paint-order': 'stroke' }) : R(64, 235, 72, 9, 4.5, '#fff', { stroke: K.ink, 'stroke-width': 6, 'paint-order': 'stroke' }));
  } else if (sign === '+2') put(big('+2', 98, 191, 132, -4));
  else if (sign === 'skip') put(g({ transform: 'translate(100 150)' }, outlined('M-48 0A48 48 0 1 0 48 0A48 48 0 1 0-48 0M-33 33L33-33', K.ink, 21)));
  else if (sign === 'turn') put(g({ transform: 'translate(100 156)' }, arrows(K.ink, BORDER, true)), g({ transform: 'translate(100 150)' }, arrows(K.ink, BORDER)));
  else if (sign === 'wild') put(g({ transform: 'translate(100 150)' }, [wheel(64)]));
  else if (sign === '+4') put(text('+4', 97, 176, 124, { gap: -4 }), g({ transform: 'translate(100 209)' }, COLORS.map((c, i) => g({ transform: `translate(${(i - 1.5) * 37} 0)` }, [R(-15.5, -15.5, 31, 31, 8, COLOR_ART[c].base, { stroke: '#fff', 'stroke-width': 3.5 }), g({ transform: 'scale(.58)' }, [P(COLOR_ART[c].d, '#fff')])]))));

  if (op) {                 // en su banda blanca, con tinta oscura: igual sea del color que sea
    const n = op.text.length, size = n <= 5 ? 62 : n === 6 ? 55 : n === 7 ? 47 : 42, y0 = two ? 176 : 214, mark = op.mark ?? -1;
    put(R(M - 1.5, y0, W + 3, 300 - M - y0 + 1.5, 13, '#FFFFFF'), R(M - 1.5, y0, W + 3, 30, 0, '#FFFFFF'), P(`M${M} ${y0}H${200 - M}`, null, { stroke: K.ink, 'stroke-width': 4, opacity: 0.85 }));
    if (two) put(line(lines[0], mark, K.ink, 100, 222, lines[0].text.length > 6 ? 44 : 48, -0.5), line(lines[1], mark, K.ink, 100, 273, lines[1].text.length > 7 ? 46 : 54, -0.5));
    else put(line(lines[0], mark, K.ink, 100, 252 + size * 0.34, size, n > 6 ? -1.5 : -0.5));
  }
  put(P(`M${M} ${M + 15}Q${M} ${M} ${M + 15} ${M}H${185 - M}Q${200 - M} ${M} ${200 - M} ${M + 15}V${M + 34}Q100 ${M + 58} ${M} ${M + 92}Z`, '#FFFFFF', { opacity: 0.13 }));       // brillo
  return s;
}

/* ───────── el dorso ───────── */
/**
 * `galaxia` está aquí para que haya dorso siempre; los demás llegan de ./reversos.js y, hasta entonces (o si no llega), sale este.
 * Cada dorso se dibuja una vez y se guarda como imagen (data:, sin pedir nada): con <use>, cada copia lleva dentro sus doscientas piezas, y en una mesa
 * de ocho hay más de cuarenta dorsos. Por eso un dorso no puede llevar letras de la web ni clases de una hoja de estilo: solo trazos y atributos.
 */
const pictures = new Map();
let drawings = null, asked = null, late = [];
export function reversoEl(back = 'galaxia', { title } = {}) {
  const s = root('0 0 200 300', { title, cls: 'cta cta-dorso' }), image = el('image', { width: 200, height: 300, href: picture(back) });
  s.append(image);
  if (back !== 'galaxia' && !drawings) {
    late.push([image, back]);
    asked ??= import('./reversos.js').then((m) => m.REVERSOS ?? m.default, () => null).then((list) => { const all = late; late = []; asked = null; if (!list) return; drawings = list; pictures.clear(); for (const [node, id] of all) node.setAttribute('href', picture(id)); });
  }
  return s;
}
function picture(back) {
  if (!pictures.has(back)) {
    const s = root('0 0 200 300', { width: 400, height: 600 }); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    add(s, drawings?.[back]?.() ?? galaxia());
    const url = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(s))}`, warm = new Image();
    warm.src = url; warm.decode?.().catch(() => {});                       // que esté lista antes de la primera que vuele
    pictures.set(back, url);
  }
  return pictures.get(back);
}
/** Fondo de noche con el logotipo del juego: igual del derecho que del revés, menos el nombre. */
export function galaxia() {
  const d = defs(), q = rng('dorso'), sky = d.rad([[0, '#8E6BFF'], [0.45, '#5335C9'], [1, '#1B1159']], 0.5, 0.5, 0.72), clip = d.clip(R(M, M, W, H, 15));
  const half = g(null, [
    P(Array.from({ length: 17 }, () => starD(q.r(26, 174), q.r(24, 96), q.r(1.4, 4.4), 0.8, 4)).join(''), '#FFFFFF', { opacity: 0.8 }),
    C(48, 52, 9, '#FF8FC7'), C(45, 49, 3, '#fff', { opacity: 0.7 }), C(157, 36, 6, '#6FE3F5'), P('M145 37a13 4 -14 0 0 25-5', null, stroke('#FFE08A', 2.4)), P(starD(158, 82, 9, 4.4, 5), '#FFD23F'),
  ]);
  const orbit = (a) => el('ellipse', { cx: 100, cy: 150, rx: 132, ry: 64, fill: 'none', stroke: '#FFFFFF', 'stroke-width': 2.4, opacity: 0.42, 'stroke-linecap': 'round', transform: `rotate(${a} 100 150)` });
  const logo = logoEl({ size: null, variant: 'stacked', title: null });
  for (const [k, v] of Object.entries({ x: 17, y: 101, width: 166, height: 98 })) logo.setAttribute(k, v);
  logo.removeAttribute('class');
  return [d.el, R(1, 1, 198, 298, 25, '#FFFFFF', { stroke: '#C9CEE6', 'stroke-width': 2 }), R(M, M, W, H, 15, sky),
    g({ 'clip-path': clip }, [orbit(58), orbit(-58), C(100, 150, 78, d.rad([[0, '#FFE9A8', 0.55], [0.55, '#C48BFF', 0.3], [1, '#C48BFF', 0]], 0.5, 0.5, 0.5)), half, g({ transform: 'rotate(180 100 150)' }, [half.cloneNode(true)])]),
    R(M + 8, M + 8, W - 16, H - 16, 10, null, { stroke: '#C9B8FF', 'stroke-width': 2, opacity: 0.6 }), logo];
}
