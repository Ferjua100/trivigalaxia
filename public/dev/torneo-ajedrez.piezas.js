// Torneo de ajedrez · MUESTRA: lo que aún no existe en el juego y usan varias pantallas. Lo demás se importa de donde está.
//   mini({ pos, last, end, flip, tema })     un tablero en pequeño, sin botones: vale para veinte a la vez (el fondo es una sola imagen)
//   copaAjedrez({ size, animated }) · emblemaAjedrez() · CORONA    LA COPA, una: el rey con su corona. Mismo pie que las del Trivial
//   medalla(2 | 3)                           medalla de plata, con el caballo, y de bronce, con la torre
//   reloj(ms, { on }) · rey('w'|'b')         el reloj de la mesa y el rey de cada color
//   recorrido({ pasos, me })                 el camino del torneo: acaba en la última partida, que la tiene todo el mundo; la Copa, al lado
//   hechos(jugadas, color, { gana })         lo que ha hecho una persona en su partida: es facts() de views/ajedrez/voz.js, la misma del juego
//   Dias({ hechas, corto })                  el calendario del torneo
import { h } from '/js/core/dom.js';
import { el, g, P, C, E, R, stroke, root, defs, starD, spark, eye, cheeks } from '/js/art/core.js';
import { fondoEl, piezaEl, casillaEn } from '/js/art/clasicos/ajedrez.js';
import { SQUARES } from '/shared/clasicos/ajedrez/reglas.js';
import { glyph } from '/js/ui/index.js';
import { clockText } from '/js/views/ajedrez/piezas.js';
import { facts, follow } from '/js/views/ajedrez/voz.js';
import { Camino } from '/js/ui/torneo/piezas.js';

/* ───── el tablero en pequeño ───── */
const fondos = new Map();
const fondo = (tema) => { if (!fondos.has(tema)) fondos.set(tema, `url("data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(fondoEl(tema, { coords: false })))}")`); return fondos.get(tema); };
const pon = (node, sq, flip) => { const { x, y, size } = casillaEn(sq, { flip, coords: false }); Object.assign(node.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${size * 100}%`, height: `${size * 100}%` }); return node; };
export function mini({ pos, last = null, end = null, jaque = false, flip = false, tema = 'madera', label = 'La partida' }) {
  const box = h('span.ta-mini', { role: 'img', aria: { label }, style: { backgroundImage: fondo(tema) } });
  if (last) for (const sq of [last.from, last.to]) box.append(pon(h('i.ta-mini__ult'), sq, flip));
  if (jaque) box.append(pon(h('i.ta-mini__jaque', { class: { 'es-mate': end?.reason === 'mate' } }), SQUARES[pos.board.indexOf(pos.turn === 'w' ? 'K' : 'k')], flip));
  SQUARES.forEach((sq, k) => {
    const p = pos.board[k];
    if (p !== '.') box.append(pon(h('i.ta-mini__p', piezaEl(p, { title: false })), sq, flip));
  });
  return box;
}
export const rey = (color) => h('span.ta-rey', { class: `es-${color}`, aria: { hidden: 'true' } }, piezaEl(`${color}K`, { title: false }));
const arena = () => { const s = root('0 0 24 24', { cls: 'ta-arena' }); s.append(P('M6 3H18M6 21H18M7.500 3V6.500Q7.500 9 12 12Q16.500 9 16.500 6.500V3M7.500 21V17.500Q7.500 15 12 12Q16.500 15 16.500 17.500V21', null, { stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); return s; };
export const reloj = (ms, { on = false } = {}) => h('span.ta-reloj', { class: { 'es-on': on, 'es-poco': on && ms < 60_000 } }, on && ms < 60_000 ? arena() : null, clockText(ms));

/* ───── LA COPA ───── */
export const CORONA = Object.freeze({ c: '#2FBF71', hi: '#C9FFDF', lo: '#0E7A45', ink: '#04331D' });
export const COLORES = { '--cc': CORONA.c, '--ch': CORONA.hi, '--cl': CORONA.lo, '--ct': CORONA.ink };
const ORO = ['#FFF6C9', '#FFD34D', '#E8920C'], OI = '#7A4600', K = CORONA;
const brillo = (d, w, op = 0.85) => P(d, null, stroke('#FFFFFF', w, { opacity: op }));
/** El pie de art/torneo/copas.js, igual: al construirlo se exporta de allí y esta copia sobra. */
function pie(d, oro) {
  const noche = d.lin([[0, '#4A4FA8'], [0.5, '#2A2E78'], [1, '#171A4E']]);
  return g(null, [E(120, 279, 74, 8, '#050822', { opacity: 0.35 }), P('M62 246H178Q184 246 185 252L190 270Q192 278 184 278H56Q48 278 50 270L55 252Q56 246 62 246Z', noche, stroke('#0E1038', 4)), P('M66 252H150', null, stroke('#FFFFFF', 3, { opacity: 0.35 })),
    P('M74 231H166Q172 231 173 237L175 247H65L67 237Q68 231 74 231Z', oro, stroke(OI, 3.6)), brillo('M76 236.500H140', 2.6, 0.8), P('M90 255H150Q154 255 154 259V267Q154 271 150 271H90Q86 271 86 267V259Q86 255 90 255Z', oro, stroke(OI, 2.6)),
    P(starD(120, 263, 6.6, 3.2), K.c, stroke(K.ink, 1.6)), P('M95 263H106M134 263H145', null, stroke(OI, 2.6, { opacity: 0.55 }))]);
}
export function copaAjedrez({ size = null, animated = false, title } = {}) {
  const d = defs(), s = root('0 0 240 288', { size, title, cls: 'tor-copa' }), tw = (x = '') => (animated ? `tga-twinkle ${x}`.trim() : null);
  s.append(d.el);
  const oro = d.lin([[0, ORO[0]], [0.45, ORO[1]], [1, ORO[2]]], 0.1, 0, 0.9, 1), marfil = d.lin([[0, '#FFF3DA'], [0.28, '#FFFFFF'], [0.55, '#FFEFCF'], [1, '#D9AE74']], 0, 0, 1, 0.15), gema = d.rad([[0, '#F2FFF7'], [0.3, K.hi], [0.66, K.c], [1, K.lo]], 0.38, 0.3, 0.8);
  // el rey: la corona es la copa, y la gema de dentro, su cara
  const lob = 'M120 62C136 62 146 70 149 82C168 66 194 70 202 90C210 112 194 138 172 154C140 164 100 164 68 154C46 138 30 112 38 90C46 70 72 66 91 82C94 70 104 62 120 62Z';
  const cuerpo = 'M88 158C92 188 84 208 68 226Q120 240 172 226C156 208 148 188 152 158Z', cruz = 'M112 14H128V28H142V43H128V64H112V43H98V28H112Z';
  const damero = []; for (let i = 0; i < 7; i += 1) for (let j = 0; j < 2; j += 1) damero.push(R(85 + i * 10, 184 + j * 10, 10, 10, 0, (i + j) % 2 ? '#FFFDF4' : K.lo));
  const banda = d.clip(P(cuerpo, '#fff'));
  s.append(g(null, [
    pie(d, oro),
    g({ class: animated ? 'tga-pulse-soft' : null }, [C(120, 104, 112, d.rad([[0, '#FFE99A', 0.65], [0.55, K.c, 0.2], [1, K.c, 0]], 0.5, 0.5, 0.5))]),
    P(cuerpo, marfil, stroke('#4A2A12', 4.6)), g({ 'clip-path': banda }, damero), g({ 'clip-path': banda }, [P('M70 183H170M70 205H170', null, stroke(OI, 7)), P('M70 183H170M70 205H170', null, stroke('#FFD34D', 3.6))]), brillo('M97 166Q98 174 97 179', 4),
    R(76, 148, 88, 17, 8.5, oro, stroke(OI, 4)), brillo('M86 154H138', 2.8),
    P(cruz, oro, stroke(OI, 4.4)), brillo('M117 19V33M104 33H112', 3, 0.9),
    P(lob, oro, stroke(OI, 5)), P('M120 74C130 74 137 80 139 92C158 78 182 80 190 96C196 112 184 132 166 144C138 152 102 152 74 144C56 132 44 112 50 96C58 80 82 78 101 92C103 80 110 74 120 74Z', gema, stroke(K.ink, 3.4)),
    brillo('M60 104C64 92 76 88 88 93', 6, 0.95), C(56, 116, 3.4, '#FFFFFF'), brillo('M46 86C52 76 64 74 74 78', 3, 0.8),
    C(38, 88, 8, oro, stroke(OI, 3.4)), C(202, 88, 8, oro, stroke(OI, 3.4)), C(120, 63, 8.5, '#FF5D73', stroke('#6B0F22', 3)), C(117, 60.500, 2.4, '#FFFFFF'),
    eye(104, 116, 9, { color: K.ink, mood: 'happy' }), eye(136, 116, 9, { color: K.ink, mood: 'happy' }), cheeks(120, 128, 27, 5.4, '#FF4F86', 0.55), P('M112 126Q120 137 128 126', null, stroke(K.ink, 3.8)),
    spark(214, 40, 12, '#FFF6C9', { ...stroke(OI, 2), class: tw() }), spark(26, 44, 9, '#FFFFFF', { class: tw('tga-d3') }), spark(196, 190, 9, K.hi, { class: tw('tga-d2') }), C(52, 190, 4, '#FFF6C9'), C(66, 26, 3.4, '#FFFFFF'), C(222, 128, 3.2, '#FFFFFF'),
  ]));
  return s;
}
export function emblemaAjedrez({ size = null, title } = {}) {
  const d = defs(), s = root('0 0 48 48', { size, title, cls: 'tor-emblema' }), m = '#FFFFFF';
  s.append(d.el, C(24, 24, 21.6, d.lin([[0, '#7FE3AB'], [0.5, K.c], [1, K.lo]]), stroke(K.ink, 2.8)), C(24, 24, 18.4, null, { stroke: '#FFD34D', 'stroke-width': 2.2 }), P('M13 18.500L18.500 24L24 15L29.500 24L35 18.500L32.500 32H15.500Z', m, stroke(m, 2.6)), P('M24 8.500V13.500M21.500 11H26.500', null, stroke(m, 2.6)), P('M16 35.600H32', null, stroke(m, 2.6)));
  return s;
}
export const NOMBRE_COPA = 'Copa de Ajedrez';
export const chapa = (text = NOMBRE_COPA) => h('span.tor-chapa', { style: COLORES }, emblemaAjedrez(), h('span', text));

/* ───── las medallas ───── */
const METAL = { 2: { m: ['#FFFFFF', '#CFDAEE', '#8494B8'], ink: '#38456B', pieza: 'N', name: 'Medalla de plata' }, 3: { m: ['#FFE3C4', '#E79A5B', '#A8571F'], ink: '#5A2708', pieza: 'R', name: 'Medalla de bronce' } };
export const nombreMedalla = (n) => METAL[n].name;
export function medalla(n, { size = null } = {}) {
  const { m, ink, pieza, name } = METAL[n], d = defs(), s = root('0 0 160 210', { size, title: name, cls: 'ta-medalla' }), metal = d.lin([[0, m[0]], [0.5, m[1]], [1, m[2]]], 0.1, 0, 0.9, 1);
  s.append(d.el, P('M44 6H78L94 78L66 92Z', K.c, stroke(K.ink, 4)), P('M116 6H82L66 78L94 92Z', K.lo, stroke(K.ink, 4)), P('M54 8L76 84M106 8L84 84', null, stroke('#FFFFFF', 5, { opacity: 0.85 })), E(80, 204, 46, 5, '#050822', { opacity: 0.3 }),
    C(80, 138, 58, metal, stroke(ink, 5)), C(80, 138, 46, d.lin([[0, m[1]], [1, m[0]]]), stroke(m[2], 3)), brillo('M33 122A50 50 0 0 1 58 95', 5, 0.95));
  const p = piezaEl(`w${pieza}`, { title: false }); for (const [k, v] of Object.entries({ x: 42, y: 98, width: 76, height: 76 })) p.setAttribute(k, v); s.append(p);
  s.append(C(124, 180, 19, '#FFD34D', stroke('#7A4600', 4)), el('text', { x: 124, y: 188.5, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': 25, fill: '#4A2B00' }, String(n)));
  return s;
}

/** El camino del Trivial con la Copa al final, en vez de las tres en sombra. */
export function recorrido({ pasos, me = null, width = 360, height = 150 }) {
  const s = Camino({ steps: pasos, cup: 'luna', me, width, height }), old = s.querySelector('.tor-copa'), cup = copaAjedrez({ animated: true });
  for (const k of ['x', 'y', 'width', 'height']) cup.setAttribute(k, old.getAttribute(k));
  old.replaceWith(cup);
  /* El camino no llega a la Copa: la última partida la juega todo el mundo; la final, dos personas. */
  const legs = s.querySelector('g').querySelectorAll('path'); legs[legs.length - 1].remove(); legs[legs.length - 2].remove();
  s.append(el('text', { x: Number(cup.getAttribute('x')) + Number(cup.getAttribute('width')) / 2, y: height - 4, 'text-anchor': 'middle', class: 'tor-camino__t' }, 'Gran Final'));
  return s;
}
export const hechos = (moves, color, { gana = false } = {}) => facts({ state: { white: 0 }, final: { reason: 'mate', winners: gana === (color === 'w') ? [0] : [1] } }, follow(moves), color === 'w' ? 0 : 1);
export const Hechos = (list) => h('ul.ta-hechos', list.map(({ piece, text }) => h('li', h('span', piezaEl(piece, { title: false })), h('b', text))));
/** El calendario del torneo: lo jugado, lo que toca y la final. */
export const Dias = (DIAS, { hechas = 1, corto = false } = {}) => h('ol.ta-cal', { aria: { label: 'Los días del torneo' }, dataset: { n: DIAS.length } }, DIAS.map((d, i) => h('li', { class: { 'es-hecha': i < hechas, 'es-ahora': i === hechas, 'es-final': d.final } },
  h('span.ta-cal__d', h('small', { title: d.dia }, corto ? d.dia.slice(0, 3) : d.dia), h('b', String(d.n))), h('span.ta-cal__q', d.que), i < hechas ? h('i', glyph('check')) : d.final ? h('span.ta-cal__copa', copaAjedrez()) : null)));
export const punto = (n) => (n === 0.5 ? '½' : `${Math.floor(n) || ''}${n % 1 ? '½' : ''}` || '0');
export const cuantos = (n) => `${punto(n)} ${n === 1 || n === 0.5 ? 'punto' : 'puntos'}`;
