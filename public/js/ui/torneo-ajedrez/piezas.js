// Clásicos · AJEDREZ · TORNEO · LAS PIEZAS COMUNES de sus pantallas (docs/TORNEO-AJEDREZ.md §7 y §13): quien juega, la pizarra, los mandos, crear y Mis
// clases pintan con estas, y ninguna las copia. Salen de las muestras aprobadas (public/dev/torneo-ajedrez.piezas.js y .cuadro.js), con los mismos nombres.
// Estilos: PIECES_CSS (css/views/torneo-ajedrez-piezas.css, detrás de las piezas del torneo del Trivial y del arte del ajedrez): `await piezasCss()`.
//
//   mini({ b, t, l, k, mate, flip, tema, label })   un tablero en pequeño, sin botones: vale para veinte a la vez (el fondo es una sola imagen). Los mismos
//                                                   campos que una mesa de `ct_boards` (§8.3); también vale { pos, last, end, jaque }, de replay()
//   rey('w'|'b') · reloj(ms, { on })                el rey de cada color y el reloj de una mesa (corre en el cliente: quien lo pinta lo vuelve a pintar)
//   Cuadro({ semis, gana, copa, cuando, alto, yo, mini, solo, animado })      EL CUADRO: dos semifinales a los lados, la Gran Final hacia el centro y la Copa
//                                                   en medio. Tumbado (92×41 u), de pie (`alto`, 40×53 u), pequeño (`mini`: solo el dibujo) y con una sola
//                                                   partida (`solo`, con 7 personas o menos). Todo se mide en --u: lo pone quien lo enseña
//   cuadroDe(tour, people, { yo })                  → lo que pide Cuadro, sacado de un `ct_state`: `tour.cup`, `tour.rounds`, `tour.champion` y la gente
//   anima(cuadro, { desde }) · pasa(cuadro) · corona(cuadro)      las caras vuelan a su sitio · quien gana va a la final · la Copa. Con «menos movimiento», ya están
//   copaAjedrez · emblemaAjedrez · chapa() · medalla(2|3) · nombreMedalla · CORONA · COLORES · NOMBRE_COPA      la Copa, una, y las medallas (art/torneo/copa-ajedrez.js)
//   recorrido({ pasos, me })                        el camino del torneo: acaba en la última partida, que la tiene todo el mundo; la Copa, al lado
//   hechos(jugadas, color, { gana }) · Hechos(lista)      lo que ha hecho una persona en su partida: es facts() de views/ajedrez/voz.js, la misma del juego (§6.5)
//   Dias(dias, { hechas, corto }) · diasDe(tour.days)     el calendario del torneo, y sus días con palabras: «Ronda 3 y semifinales», «martes 19»
//   punto(n) · cuantos(n) · ganadas(n)              «2½» · «2½ puntos» · «3 partidas ganadas» (desde que hay cuadro se dice esto, y no los puntos)
//   persona(p)                                      { id, name, equipped }: la gente de `ct_state` trae `username`
import { h, useCss } from '/js/core/dom.js';
import { el, P, root, stroke } from '/js/art/core.js';
import { fondoEl, piezaEl, casillaEn } from '/js/art/clasicos/ajedrez.js';
import { COLORES, NOMBRE_COPA, copaAjedrez, emblemaAjedrez } from '/js/art/torneo/copa-ajedrez.js';
import { SQUARES } from '/shared/clasicos/ajedrez/reglas.js';
import { glyph } from '/js/ui/glyphs.js';
import { clockText } from '/js/views/ajedrez/piezas.js';
import { facts, follow } from '/js/views/ajedrez/voz.js';
import { Camino, Cara, nombreEl, rayos } from '/js/ui/torneo/piezas.js';

export { CORONA, COLORES, NOMBRE_COPA, copaAjedrez, emblemaAjedrez, medalla, nombreMedalla } from '/js/art/torneo/copa-ajedrez.js';

/** Las hojas que hacen falta, en este orden: las piezas del torneo del Trivial (caras, chapa, camino, rayos), el arte del ajedrez y lo de aquí. */
export const PIECES_CSS = Object.freeze(['/css/views/torneo-piezas.css', '/js/art/clasicos/ajedrez.css', '/css/views/torneo-ajedrez-piezas.css']);
export async function piezasCss() { for (const href of PIECES_CSS) await useCss(href); }

/** La gente de `ct_state` trae `username`; las piezas del torneo del Trivial piden `name`. */
export const persona = (p) => (p && p.name === undefined ? { ...p, name: p.username } : p);

/* ───── el tablero en pequeño ───── */
const fondos = new Map();
const fondo = (tema) => { if (!fondos.has(tema)) fondos.set(tema, `url("data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(fondoEl(tema, { coords: false })))}")`); return fondos.get(tema); };
const pon = (node, sq, flip) => { const { x, y, size } = casillaEn(sq, { flip, coords: false }); Object.assign(node.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${size * 100}%`, height: `${size * 100}%` }); return node; };
/**
 * @param {{ b?: string, t?: 'w'|'b', l?: string|null, k?: boolean, mate?: boolean, pos?: object, last?: object|null, end?: object|null, jaque?: boolean, flip?: boolean, tema?: string, label?: string }} o
 *   b: las 64 casillas, de a8 a h1 ('.' vacía) · t: a quién le toca · l: la última jugada, 'e2e4' · k: está en jaque · mate: es mate
 */
export function mini({ b, t, l, k, mate, pos = null, last = null, end = null, jaque = false, flip = false, tema = 'madera', label = 'La partida' }) {
  const board = b ?? pos.board, turn = t ?? pos.turn, move = last ?? (l ? { from: l.slice(0, 2), to: l.slice(2, 4) } : null), check = k ?? jaque, over = mate ?? end?.reason === 'mate';
  const box = h('span.ta-mini', { role: 'img', aria: { label }, style: { backgroundImage: fondo(tema) } });
  if (move) for (const sq of [move.from, move.to]) box.append(pon(h('i.ta-mini__ult'), sq, flip));
  if (check) box.append(pon(h('i.ta-mini__jaque', { class: { 'es-mate': over } }), SQUARES[board.indexOf(turn === 'w' ? 'K' : 'k')], flip));
  SQUARES.forEach((sq, i) => {
    const p = board[i];
    if (p !== '.') box.append(pon(h('i.ta-mini__p', piezaEl(p, { title: false })), sq, flip));
  });
  return box;
}
export const rey = (color) => h('span.ta-rey', { class: `es-${color}`, aria: { hidden: 'true' } }, piezaEl(`${color}K`, { title: false }));
const arena = () => { const s = root('0 0 24 24', { cls: 'ta-arena' }); s.append(P('M6 3H18M6 21H18M7.500 3V6.500Q7.500 9 12 12Q16.500 9 16.500 6.500V3M7.500 21V17.500Q7.500 15 12 12Q16.500 15 16.500 17.500V21', null, { stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); return s; };
/** `on`: es el que corre. Con menos de un minuto, el reloj de arena. */
export const reloj = (ms, { on = false } = {}) => h('span.ta-reloj', { class: { 'es-on': on, 'es-poco': on && ms < 60_000 } }, on && ms < 60_000 ? arena() : null, clockText(ms));

/* ───── la Copa y su chapa ───── */
export const chapa = (text = NOMBRE_COPA) => h('span.tor-chapa', { style: COLORES }, emblemaAjedrez(), h('span', text));

/* ───── el camino, lo que ha hecho y el calendario ───── */
/** El camino del Trivial con la Copa al final, en vez de las tres en sombra. */
export function recorrido({ pasos, me = null, width = 360, height = 150 }) {
  const s = Camino({ steps: pasos, cup: 'luna', me, width, height }), old = s.querySelector('.tor-copa'), cup = copaAjedrez({ animated: true });
  for (const key of ['x', 'y', 'width', 'height']) cup.setAttribute(key, old.getAttribute(key));
  old.replaceWith(cup);
  /* El camino no llega a la Copa: la última partida la juega todo el mundo; la final, dos personas. */
  const legs = s.querySelector('g').querySelectorAll('path'); legs[legs.length - 1].remove(); legs[legs.length - 2].remove();
  s.append(el('text', { x: Number(cup.getAttribute('x')) + Number(cup.getAttribute('width')) / 2, y: height - 4, 'text-anchor': 'middle', class: 'tor-camino__t' }, 'Gran Final'));
  return s;
}
/** Tres datos como mucho, contados de las jugadas; nunca una nota. @param {string} moves 'e2e4e7e5…' @param {'w'|'b'} color el suyo @returns {{ piece: string, text: string }[]} */
export const hechos = (moves, color, { gana = false } = {}) => facts({ state: { white: 0 }, final: { reason: 'mate', winners: gana === (color === 'w') ? [0] : [1] } }, follow(moves), color === 'w' ? 0 : 1);
export const Hechos = (list) => h('ul.ta-hechos', list.map(({ piece, text }) => h('li', h('span', piezaEl(piece, { title: false })), h('b', text))));

const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const juntas = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list.at(-1)}`);
/** Qué se juega un día, con palabras: «Rondas 1 y 2», «Ronda 3 y semifinales», «Semifinales», «Gran Final». */
export const queDia = ({ rounds = [], semis = false, final = false }) => {
  const r = rounds.length ? `${rounds.length > 1 ? 'Rondas' : 'Ronda'} ${juntas(rounds)}` : '', rest = [semis ? 'semifinales' : '', final ? (r || semis ? 'la Gran Final' : 'Gran Final') : ''].filter(Boolean);
  const text = juntas([r, ...rest].filter(Boolean));
  return text.charAt(0).toUpperCase() + text.slice(1);
};
/** Los días de `tour.days` (§8.2), como los pide Dias: { que, dia, n, mes, texto, semis, final }. `texto`: «martes 19»; con `mes`, «4 de febrero» cuando cambia. */
export const diasDe = (days) => (days ?? []).map((d) => {
  const [y, m, n] = d.day.split('-').map(Number), dia = SEMANA[new Date(y, m - 1, n).getDay()];
  return { que: queDia(d), dia, n, mes: MESES[m - 1], texto: `${dia} ${n}`, semis: Boolean(d.semis), final: Boolean(d.final) };
});
/** El calendario del torneo: lo jugado, lo que toca y la final. `hechas`: cuántos días se han jugado ya. */
export const Dias = (DIAS, { hechas = 1, corto = false } = {}) => h('ol.ta-cal', { aria: { label: 'Los días del torneo' }, dataset: { n: DIAS.length } }, DIAS.map((d, i) => h('li', { class: { 'es-hecha': i < hechas, 'es-ahora': i === hechas, 'es-final': d.final } },
  h('span.ta-cal__d', h('small', { title: d.dia }, corto ? d.dia.slice(0, 3) : d.dia), h('b', String(d.n))), h('span.ta-cal__q', d.que), i < hechas ? h('i', glyph('check')) : d.final ? h('span.ta-cal__copa', copaAjedrez()) : null)));

/** Puntos, con su medio: 0.5 → «½», 2.5 → «2½». `n` en puntos; de medios (`you.half`), `punto(half / 2)`. */
export const punto = (n) => (n === 0.5 ? '½' : `${Math.floor(n) || ''}${n % 1 ? '½' : ''}` || '0');
export const cuantos = (n) => `${punto(n)} ${n === 1 || n === 0.5 ? 'punto' : 'puntos'}`;
/** Desde que hay cuadro no se le dicen a nadie sus puntos (§6.5): «3 partidas ganadas». */
export const ganadas = (n) => `${n} ${n === 1 ? 'partida ganada' : 'partidas ganadas'}`;

/* ───── EL CUADRO ───── */
/** Dónde va cada cosa, en u: las cuatro casillas, los dos puestos de la final y las líneas de cada semifinal y de la final. */
const TUMBADO = { box: [92, 41], linea: [
  (k) => `M18 ${k ? 31.5 : 9.5}H20.2Q21.4 ${k ? 31.5 : 9.5} 21.4 ${k ? 30.3 : 10.7}V${k ? 21.7 : 19.3}Q21.4 20.5 22.6 20.5H30.9`,
  (k) => `M74 ${k ? 31.5 : 9.5}H71.8Q70.6 ${k ? 31.5 : 9.5} 70.6 ${k ? 30.3 : 10.7}V${k ? 21.7 : 19.3}Q70.6 20.5 69.4 20.5H61.1`], final: ['M30.9 20.5H46', 'M61.1 20.5H46'] };
const DE_PIE = { box: [40, 53], linea: [
  (k) => `M${k ? 14.6 : 4.7} 12V13.600Q${k ? 14.6 : 4.7} 14.600 ${k ? 13.6 : 5.7} 14.600H${k ? 10.65 : 8.65}Q9.65 14.600 9.65 15.600V18`,
  (k) => `M${k ? 35.3 : 25.4} 12V13.600Q${k ? 35.3 : 25.4} 14.600 ${k ? 34.3 : 26.4} 14.600H${k ? 31.35 : 29.35}Q30.35 14.600 30.35 15.600V18`], final: ['M9.65 @V32.400Q9.65 33.400 10.65 33.400H19Q20 33.400 20 34.400V37', 'M30.35 @V32.400Q30.35 33.400 29.35 33.400H21Q20 33.400 20 34.400V37'] };
const SOLO = { box: [92, 41], linea: [], final: ['M27 20.5H46', 'M65 20.5H46'] };

const nombre = (p) => h('b.ta-cu__n', { dataset: { fit: '' } }, nombreEl(p.name));
const hueco = () => h('span.ta-cu__hueco', { aria: { hidden: 'true' } }, '?');
const lista = (a, b) => (a && b ? `${a.name} contra ${b.name}` : a ?? b ? `${(a ?? b).name}, y falta saber con quién` : 'aún no se sabe quiénes');
/** Lo que lee un lector de pantalla: «Semifinal: Marea y Rulo. Ha pasado Marea.» Sin decir quién iba 1.ª ni 4.ª. */
function cuenta({ semis, gana, copa, solo }) {
  if (solo) return `Gran Final: ${lista(...gana)}.${copa ? ` La Copa es para ${copa.name}.` : ''}`;
  if (!semis) return 'El cuadro, aún vacío: dos semifinales, la Gran Final y la Copa';
  const una = ([a, b], won) => `Semifinal: ${a && b ? `${a.name} y ${b.name}` : lista(a, b)}.${won ? ` Ha pasado ${won.name}.` : ''}`;
  return `${una(semis[0], gana[0])} ${una(semis[1], gana[1])}${gana[0] && gana[1] ? ` Gran Final: ${lista(...gana)}.` : ''}${copa ? ` La Copa es para ${copa.name}.` : ''}`;
}

/**
 * @param {object} o
 *   semis  [[blancas, negras], [blancas, negras]] (personas, o null en un hueco) o null: aún no se sabe quién entra
 *   gana   [persona|null, persona|null]: quién ha ganado cada semifinal; con `solo`, las dos personas de la final
 *   copa   quien gana la Copa · cuando  el día de la final, bajo la Copa («el jueves 21») · yo  quien mira: su casilla lleva «Tú»
 *   alto   de pie: para el móvil y las columnas estrechas · mini  solo el dibujo, sin letras · solo  con 7 personas o menos: solo la partida del medio
 * Quien no gana una semifinal se queda en su sitio, igual de grande y con el mismo color. Las personas se comparan por su `id`.
 */
export function Cuadro({ semis = null, gana = [null, null], copa = null, cuando = '', alto = false, yo = null, animado = true, mini: chico = false, solo = false, class: cls = null } = {}) {
  const { box, linea, final } = solo ? SOLO : alto ? DE_PIE : TUMBADO, lineas = root(`0 0 ${box[0]} ${box[1]}`, { cls: 'ta-cu__lineas' }), trazo = (d, on) => [P(d, null, stroke('#04170E', 1.7, { opacity: 0.55 })), P(d, null, stroke(on ? '#FFD34D' : '#BFE8D2', on ? 1.15 : 0.62, { class: on ? 'es-oro' : null, pathLength: 1 }))];
  const es = (a, b) => Boolean(a && b) && a.id === b.id, plano = [], oro = [];
  if (!solo) [0, 1].forEach((s) => [0, 1].forEach((k) => { const on = es(semis?.[s][k], gana[s]); (on ? oro : plano).push(...trazo(linea[s](k), on)); }));
  [0, 1].forEach((s) => { const on = es(gana[s], copa); (on ? oro : plano).push(...trazo(final[s].replace('@', gana[s] ? '30.6' : '22'), on)); });
  lineas.append(...plano, ...oro);
  const casilla = (s, k) => { const p = semis?.[s][k] ?? null, c = k ? 'b' : 'w'; return h('div.ta-cu__p', { class: [`es-${s}${k}`, `es-${c}`, { 'es-vacia': !p, 'es-gana': es(p, gana[s]), 'es-yo': es(p, yo) }], dataset: { p: p?.id } }, h('span.ta-cu__c', p ? Cara(p, { animated: animado }) : hueco(), p ? rey(c) : null), p ? nombre(p) : null, es(p, yo) ? h('i.ta-cu__yo', 'Tú') : null); };
  const puesto = (s) => { const p = gana[s]; return h('div.ta-cu__f', { class: [`es-${s}`, { 'es-vacia': !p, 'es-gana': es(p, copa) }], dataset: { p: p?.id } }, h('span.ta-cu__c', p ? Cara(p, { animated: animado }) : hueco()), p ? nombre(p) : null); };
  return h('div.ta-cuadro', { class: [cls, { 'es-alto': alto && !solo, 'es-mini': chico, 'es-solo': solo, 'es-vacio': !semis && !solo, 'es-copa': copa }], role: 'img', aria: { label: cuenta({ semis, gana, copa, solo }) }, style: COLORES }, rayos('#FFD34D'), lineas,
    solo ? null : [casilla(0, 0), casilla(0, 1), casilla(1, 0), casilla(1, 1), h('span.ta-cu__s.es-0', 'Semifinal'), h('span.ta-cu__s.es-1', 'Semifinal')], puesto(0), puesto(1),
    h('div.ta-cu__m', copa ? h('span.ta-cu__campeon', Cara(copa, { animated: animado })) : null, h('span.ta-cu__copa', copaAjedrez({ animated: animado })),
      h('span.ta-cu__cinta', copa ? h('b.ta-cu__n', { dataset: { fit: '' } }, nombreEl(copa.name)) : h('b', 'Gran Final'), copa ? h('small', NOMBRE_COPA) : cuando ? h('small', cuando) : null)));
}

/**
 * Lo que pide Cuadro, sacado de un `ct_state` (§8.2). Vale con el cuadro aún sin hacer (`tour.cup` null: vacío, o `solo` si no va a haber semifinales),
 * con una semifinal acabada, en la cortita, guardada, con huecos si falta alguien, y con la Copa (`tour.champion`, solo en `ceremony`).
 * En cada semifinal va primero quien lleva blancas; en la final, en `gana`, quien viene de cada semifinal.
 * @param {{ cup: object|null, champion?: number|null, total?: number }} tour @param {{ id: number, username: string, equipped: object }[]} people
 * @param {{ yo?: number|null, solo?: boolean }} [o] solo: sin semifinales (por defecto, lo que diga `tour.cup`; sin cuadro aún, con menos de 8 personas)
 */
export function cuadroDe(tour, people, { yo = null, solo = null } = {}) {
  const by = new Map(people.map((p) => [p.id, persona(p)])), who = (id) => (id === null || id === undefined ? null : by.get(id) ?? { id, name: 'Alguien', equipped: {} }), cup = tour.cup ?? null;
  const single = solo ?? (cup ? !cup.semis : Number.isInteger(tour.total) && tour.total < 8), me = who(yo), copa = who(tour.champion ?? null);
  if (!cup) return { semis: null, gana: [null, null], copa: null, solo: single, yo: me };
  if (single) return { semis: null, gana: cup.final.ids.map(who), copa, solo: true, yo: me };
  // en la final, cada persona va del lado de su semifinal; si entró por otra que faltaba, donde haya hueco
  const semis = cup.semis.map((game) => game.ids.map(who)), gana = cup.semis.map((game) => who(game.won)), final = cup.final.ids.filter((id) => id !== null && id !== undefined);
  for (const id of final) if (!gana.some((p) => p?.id === id)) { const side = cup.semis.findIndex((game, s) => game.ids.includes(id) && !final.includes(gana[s]?.id)), free = side >= 0 ? side : gana.findIndex((p) => !p || !final.includes(p.id)); if (free >= 0) gana[free] = who(id); }
  return { semis, gana, copa, solo: false, yo: me };
}

/* ───── el movimiento ───── */
const quieto = () => document.documentElement.classList.contains('reduce-motion');
const centro = (node) => { const r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };
/** Una cara sale de `desde` y llega a su sitio dando un salto por arriba, con su brillo. */
function vuela(cara, desde, delay, { salto = 0.16, duration = 1150 } = {}) {
  const a = centro(desde), b = centro(cara), dx = a.x - b.x, dy = a.y - b.y, k = a.w / b.w, alto = innerHeight * salto;
  cara.style.zIndex = '9';
  cara.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, easing: 'cubic-bezier(.3, 0, .5, 1)' }, { offset: 0.22, transform: `translate(${dx}px, ${dy - alto * 0.5}px) scale(${k * 1.5})`, easing: 'cubic-bezier(.45, 0, .35, 1)' }, { offset: 0.62, transform: `translate(${dx * 0.3}px, ${dy * 0.3 - alto}px) scale(1.28)`, easing: 'cubic-bezier(.4, 0, .7, 1)' }, { offset: 0.86, transform: 'scale(1.1)', easing: 'ease-out' }, { transform: 'none' }], { delay, duration, fill: 'backwards' });
}
const sale = (node, delay, frames = [{ opacity: 0, transform: 'scale(.6)' }, { offset: 0.65, opacity: 1, transform: 'scale(1.08)' }, { opacity: 1, transform: 'none' }], duration = 420) => node?.animate(frames, { delay, duration, fill: 'backwards', easing: 'ease-out' });
const dibuja = (cuadro, delay) => { for (const p of cuadro.querySelectorAll('.ta-cu__lineas .es-oro')) p.animate([{ strokeDasharray: '0 1', opacity: 0 }, { offset: 0.05, strokeDasharray: '.05 1', opacity: 1 }, { strokeDasharray: '1 0', opacity: 1 }], { delay, duration: 700, fill: 'backwards', easing: 'ease-in-out' }); };
/**
 * Quién juega las semifinales, de una en una: primero una casilla de cada lado y luego sus rivales. `desde(id)`: de dónde sale cada cara (un nodo, o null: aparece sin volar).
 * Con lo que viene puesto dura unos 6,5 s (REVEAL.flyMs, de shared/clasicos/ajedrez/torneo-online.js): mientras, el servidor no manda el cuadro a los portátiles (§6).
 */
export function anima(cuadro, { desde, inicio = 900, paso = 1500 } = {}) {
  if (quieto()) return;
  ['.es-01', '.es-11', '.es-10', '.es-00'].forEach((sel, i) => {
    const box = cuadro.querySelector(`.ta-cu__p${sel}`), cara = box?.querySelector('.tor-cara');
    if (!cara) return;                          // un hueco: falta alguien
    const t = inicio + i * paso, from = desde?.(box.dataset.p) ?? null, llega = t + 1000, tapa = h('span.ta-cu__tapa', hueco());
    box.prepend(tapa); box.style.zIndex = String(3 + i);
    if (from) vuela(cara, from, t);
    // hasta que llega, la casilla es una pregunta; y abajo, su cara está con las demás
    tapa.animate([{ opacity: 1 }, { opacity: 0 }], { delay: llega - 120, duration: 260, fill: 'both' }); cara.animate([{ opacity: 0 }, { opacity: 1 }], { delay: t, duration: 60, fill: 'backwards' });
    if (from) { from.animate([{ opacity: 1 }, { opacity: 0 }], { delay: t, duration: 60, fill: 'both' }); from.parentElement.animate([{ boxShadow: 'inset 0 0 0 0 transparent' }, { boxShadow: 'inset 0 0 0 0 transparent' }], { duration: t }); }
    box.animate([{ filter: 'brightness(1)' }, { offset: 0.35, filter: 'brightness(1.45)' }, { filter: 'brightness(1)' }], { delay: llega, duration: 520 });
    sale(box.querySelector('.ta-cu__n'), llega); sale(box.querySelector('.ta-rey'), llega + 160);
  });
}
/** Quien ha ganado su semifinal sigue la línea hasta la final. */
export function pasa(cuadro, { inicio = 700, paso = 1500 } = {}) {
  if (quieto()) return;
  dibuja(cuadro, inicio);
  [0, 1].forEach((s) => { const f = cuadro.querySelector(`.ta-cu__f.es-${s}`), de = cuadro.querySelector(`.ta-cu__p.es-gana.es-${s}0, .ta-cu__p.es-gana.es-${s}1`); if (!f?.querySelector('.tor-cara') || !de) return; vuela(f.querySelector('.tor-cara'), de.querySelector('.tor-cara'), inicio + s * paso, { salto: 0.05 }); sale(f.querySelector('.ta-cu__n'), inicio + s * paso + 1050); });
}
/** Y quien ha ganado la final, hasta la Copa. */
export function corona(cuadro, { inicio = 800 } = {}) {
  const campeon = cuadro.querySelector('.ta-cu__campeon .tor-cara'), de = cuadro.querySelector('.ta-cu__f.es-gana .tor-cara');
  if (quieto() || !campeon || !de) return;
  vuela(campeon, de, inicio, { salto: 0.12, duration: 1400 });
  sale(cuadro.querySelector('.ta-cu__cinta'), inicio + 1300);
}
