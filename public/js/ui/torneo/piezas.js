// TriviGalaxia · Modo torneo — PIEZAS que usan varias pantallas (docs/TORNEO.md §12.1). Lo demás (botones, tarjeta de pregunta, reloj, paneles) es
// del juego. Estilos: css/views/torneo-piezas.css (`await useCss(PIECES_CSS)`).
//
// Aquí una «persona» es la de `to_people`: { id, name, equipped: { avatar, frame, title, guide } }.
//   Cara(p, { animated })            su avatar con su marco            Guia(p, mood, { animated })     su guía
//   nombreEl(p.name)                 el nombre: con «_» puede partirse por ahí, y solo por ahí          tituloDe(p)   «Saltalunas» o ''
//   luces({ marks, total, now })     las luces de un duelo: una por pregunta y la última, doble. marks: 1 encendida, 0 sin encender (§8.2)
//   cuerda(a, b, { covered })        la cuerda de luz: la estrella va hacia quien lleva más y nunca llega al borde
//   Marcador(o)                      el marcador de un duelo; `el.set(o)` lo pone al día sin rehacer el reloj
//   Camino({ steps, cup, me })       tu recorrido en el torneo         chapaCopa(id, texto?)           pastilla con el color de una copa
//   Estampa({ … })                   la estampa del torneo             rayos(color) · confeti(…)       adornos
//   encogeNombre(raíz, selector)     encoge la letra de cada nombre hasta que quepa; se llama con la pantalla ya puesta
import { h } from '/js/core/dom.js';
import { avatarEl, guideEl } from '/js/art/index.js';
import { el, g, P, C, R, f, stroke, root, defs, starD, rng } from '/js/art/core.js';
import { copaEl, emblemaEl, CUP_ART } from '/js/art/torneo/copas.js';
import { cieloEl } from '/js/art/torneo/cielo.js';
import { puenteEl, rondaEl } from '/js/art/torneo/rondas.js';
import { findItem } from '/shared/catalog.js';
import { CUP_NAMES, CUPS } from '/shared/torneo/online.js';
import { FIGURES } from '/shared/torneo/figuras.js';
import { GALAXY } from '/shared/torneo/galaxia.js';

export const PIECES_CSS = '/css/views/torneo-piezas.css';

/* ------------------------------------------------------------------ */
/* textos de las rondas sorpresa (§13.4)                                */
/* ------------------------------------------------------------------ */
/** @param {{ goal?: number, pay?: boolean }} [o] goal: tablas del puente. pay: hay preguntas de monedas en el torneo */
export const RONDAS = Object.freeze({
  'dos-rumbos': { name: 'Dos rumbos', rule: () => 'Cada cual elige un planeta. La última, sorpresa.' },
  eclipse: { name: 'Eclipse', rule: () => 'No se ve cómo va hasta el final.' },
  manos: { name: 'Manos a la obra', rule: ({ pay = false } = {}) => `Hoy se une, se ordena${pay ? ', se paga' : ''}… Sin prisa.` },
  puente: { name: 'Puente', rule: ({ goal = null } = {}) => (goal ? `Jugáis juntos. Con ${goal} luces entre todos, cruzáis.` : 'Jugáis juntos. Cada luz es una tabla.') },
});

/* ------------------------------------------------------------------ */
/* personas                                                             */
/* ------------------------------------------------------------------ */
export const nombreEl = (name) => String(name ?? '').split('_').flatMap((x, i, all) => (i < all.length - 1 ? [`${x}_`, h('wbr')] : [x]));
export const tituloDe = (p) => (p?.equipped?.title ? findItem('title', p.equipped.title)?.name ?? '' : '');
const frameOf = (p) => (p?.equipped?.frame && p.equipped.frame !== 'basico' ? p.equipped.frame : null);
/** Solo el dibujo, para meterlo en otro <svg>. */
export const caraSvg = (p, { frame = false, animated = false } = {}) => avatarEl(p?.equipped?.avatar ?? 'lumi', { size: null, frame: frame ? frameOf(p) : null, animated });
export const Cara = (p, { animated = false, class: cls } = {}) => h('span.tor-cara', { class: cls }, caraSvg(p, { frame: true, animated }));
export const Guia = (p, mood = 'cheer', { animated = false } = {}) => h('span.tor-guia', guideEl({ guide: p?.equipped?.guide ?? 'lumi', size: null, mood, animated }));

/** Encoge la letra de lo que no quepa, sin bajar de `min` de su tamaño ni de `minPx`. Si ni así cabe, se corta con puntos (CSS). */
export function encogeNombre(host, selector = '[data-fit]', { min = 0.58, minPx = 11 } = {}) {
  for (const node of host.querySelectorAll(selector)) {
    node.style.fontSize = '';
    const base = parseFloat(getComputedStyle(node).fontSize), floor = Math.max(minPx, base * min);
    for (let px = base; node.scrollWidth > node.clientWidth + 1 && px > floor;) { px = Math.max(floor, px - base * 0.04); node.style.fontSize = `${px}px`; }
  }
}

/* ------------------------------------------------------------------ */
/* luces, cuerda y marcador                                             */
/* ------------------------------------------------------------------ */
const say = (n) => `${n} ${n === 1 ? 'luz' : 'luces'}`;
/** Lo que valen unas marcas: la de la última pregunta, dos. Las del desempate no cuentan. */
export const lucesDe = (marks, total) => marks.slice(0, total).reduce((n, on, i) => n + (on ? (i === total - 1 ? 2 : 1) : 0), 0);
/** @param {{ marks: number[], total: number, now?: number|null }} o now: la pregunta de ahora */
export const luces = ({ marks, total, now = null }) => h('span.tor-luces', { role: 'img', aria: { label: say(lucesDe(marks, total)) } }, Array.from({ length: total }, (_, i) => h('i', { class: [marks[i] === 1 ? 'is-on' : marks[i] === 0 ? 'is-off' : null, i === now ? 'is-now' : null, i === total - 1 ? 'is-double' : null] }, i === total - 1 && marks[i] !== 1 ? '×2' : null)));

const ropeSpot = (a, b) => `${Math.max(14, Math.min(86, 50 - (a - b) * 11))}%`;
const ropeText = (a, b) => (a === b ? 'Vais igualados' : a > b ? 'Llevas más luces' : 'Tu rival lleva más luces');
export function cuerda(a, b, { covered = false, label } = {}) {
  const star = root('0 0 60 60');
  star.append(P(starD(30, 31, 21, 11.5), '#7A4600', stroke('#7A4600', 11)), P(starD(30, 31, 21, 11.5), '#FFD34D', stroke('#FFD34D', 5)), P('M20 26L27 24.500L30 17', null, stroke('#FFFFFF', 3.4)));
  const node = h('div.tor-cuerda', { class: { 'is-covered': covered }, role: 'img', aria: { label: covered ? 'La cuerda está tapada hasta el final' : label ?? ropeText(a, b) }, style: { '--p': covered ? '50%' : ropeSpot(a, b) } }, h('i'), h('span', covered ? rondaEl('eclipse') : star));
  node.set = (x, y) => { if (covered) return; node.style.setProperty('--p', ropeSpot(x, y)); node.setAttribute('aria-label', label ?? ropeText(x, y)); };
  return node;
}

/**
 * El marcador de un duelo de dos o de tres: el primer lado es siempre el azul, el de quien mira; luego naranja y lima.
 * @param {{ sides: Array<{ person: object, marks: number[], lights?: number, you?: boolean, answered?: boolean, away?: boolean }>, total: number, now?: number|null,
 *   clock?: Node|null, covered?: boolean, bridge?: { planks: number, goal: number }|null, rope?: boolean }} o
 *   covered: en Eclipse, los demás lados van tapados. bridge: en Puente, en vez de cuerda. rope: false en el desempate
 */
export function Marcador(o) {
  const clock = h('div.tor-marcador__clock', o.clock), node = h('header.tor-marcador', { aria: { label: 'Marcador del duelo' } });
  let rope = null;
  node.set = ({ sides, total, now = null, covered = false, bridge = null, rope: wanted = true }) => {
    const lights = sides.map((side) => side.lights ?? lucesDe(side.marks, total));
    const views = sides.map((side, i) => {
      const hidden = covered && i > 0;
      return h('div', { class: ['tor-lado', `tor-lado--${'abc'[i]}`, { 'is-away': side.away }] },
        h('div.tor-lado__face', Cara(side.person), side.answered ? h('span.tor-lado__done', '¡Ya!') : null),
        h('b.tor-lado__n.t-num', hidden ? '?' : lights[i] ? String(lights[i]) : '\u00a0'),
        h('span.tor-lado__name', { dataset: { fit: '' } }, side.you ? 'Tú' : nombreEl(side.person.name)),
        hidden ? h('span.tor-lado__covered', 'Tapado') : luces({ marks: side.marks, total, now }));
    });
    const pair = sides.length === 2 && !bridge && wanted;
    if (!pair) rope = null; else if (!rope || rope.classList.contains('is-covered') !== covered) rope = cuerda(lights[0], lights[1], { covered }); else rope.set(lights[0], lights[1]);
    node.className = ['tor-marcador', sides.length === 3 ? 'tor-marcador--three' : ''].join(' ').trim();
    node.replaceChildren(views[0], clock, ...views.slice(1), ...(bridge ? [h('div.tor-marcador__bridge', puenteEl({ ...bridge, faces: sides.map((side) => caraSvg(side.person)) }))] : rope ? [rope] : []));
  };
  node.set(o);
  return node;
}

/* ------------------------------------------------------------------ */
/* copas y camino                                                       */
/* ------------------------------------------------------------------ */
/** Los colores de una copa, como variables CSS (--cc color, --ch claro, --cl oscuro, --ct tinta). */
export const colorDeCopa = (id) => { const { c, hi, lo, ink } = CUP_ART[id]; return { '--cc': c, '--ch': hi, '--cl': lo, '--ct': ink }; };
export const chapaCopa = (id, text) => h('span.tor-chapa', { style: colorDeCopa(id) }, emblemaEl(id, { size: null }), h('span', text ?? (id === GALAXY.id ? GALAXY.name : CUP_NAMES[id])));

const nest = (host, node, x, y, w, height = w) => { for (const [k, v] of Object.entries({ x: f(x), y: f(y), width: f(w), height: f(height) })) node.setAttribute(k, v); host.append(node); };
/** Las tres copas en sombra: aún no se sabe cuál toca. Son iguales de grandes. */
export function tresSombras() {
  const s = root('0 0 172 90', { cls: 'tor-sombras' });
  CUPS.ids.forEach((id, i) => nest(s, copaEl(id, { size: null, hollow: true }), 2 + i * 50, 4, 68, 82));
  return s;
}
/**
 * @param {{ steps: Array<{ label: string, state: 'won'|'played'|'now'|'next' }>, cup?: string|null, me?: object|null, width?: number, height?: number }} o
 *   won: duelo ganado · played: jugado · now: donde estás · next: por jugar. cup: tu copa; sin ella, las tres en sombra
 */
export function Camino({ steps, cup = null, me = null, width = 360, height = 150 }) {
  const d = defs(), s = root(`0 0 ${width} ${height}`, { title: 'Tu camino en el torneo', cls: 'tor-camino' });
  s.append(d.el);
  const dx = (width - 100) / Math.max(1, steps.length), at = (i) => [30 + dx * i, height * (i % 2 ? 0.34 : 0.62)], end = [width - 48, height * 0.5];
  const spots = [...steps.map((_, i) => at(i)), end], now = steps.findIndex((step) => step.state === 'now');
  const leg = (a, b) => `M${f(a[0])} ${f(a[1])}C${f(a[0] + dx * 0.5)} ${f(a[1])} ${f(b[0] - dx * 0.5)} ${f(b[1])} ${f(b[0])} ${f(b[1])}`;
  s.append(g(null, spots.slice(1).map((to, i) => [P(leg(spots[i], to), null, stroke('#0A0E33', 9, { opacity: 0.6 })), P(leg(spots[i], to), null, i < now ? stroke('#FFD34D', 4.5) : stroke('#9AA2DB', 3.4, { 'stroke-dasharray': '0.1 9' }))])));
  steps.forEach(({ label, state }, i) => {
    const [x, y] = at(i), here = state === 'now', [hi, base, ink] = state === 'next' ? ['#3A4192', '#262B70', '#6E77C9'] : ['#FFF6C9', '#FFC93C', '#7A4600'];
    s.append(g(null, [
      here ? C(x, y, 32, 'rgba(255, 255, 255, .22)', { class: 'tga-pulse-soft' }) : null,
      C(x, y, here ? 24 : 17, d.rad([[0, hi], [1, base]]), stroke(ink, 3)),
      state === 'won' ? P(starD(x, y + 0.5, 9.5, 5), '#FFFFFF', stroke('#B86A00', 2.4)) : state === 'played' ? C(x - 3, y - 4, 6, '#FFFFFF', { opacity: 0.85 }) : state === 'next' ? el('text', { x: f(x), y: f(y + 5.4), 'text-anchor': 'middle', class: 'tor-camino__n' }, String(i + 1)) : null,
      el('text', { x: f(x), y: f(i % 2 ? y - (here ? 37 : 25) : y + (here ? 48 : 34)), 'text-anchor': 'middle', class: `tor-camino__t${here ? ' is-now' : ''}` }, label),
    ]));
    if (here && me) nest(s, caraSvg(me), x - 22, y - 22, 44);
  });
  if (cup) nest(s, copaEl(cup, { size: null, animated: true }), end[0] - 38, end[1] - 52, 78, 94);
  else nest(s, tresSombras(), end[0] - 56, end[1] - 30, 108, 57);
  return s;
}

/* ------------------------------------------------------------------ */
/* estampa y adornos                                                    */
/* ------------------------------------------------------------------ */
/** @param {{ shape: string, stage?: number, colors?: string[], mention?: string|null, day?: string|null, seal?: boolean, star?: number|null }} o star: tu punto del dibujo */
export const Estampa = ({ shape, stage = 2, colors = [], mention = null, day = null, seal = false, star = null }) => h('figure.tor-estampa', { style: { '--e1': colors[0] ?? '#3B2FB0', '--e2': colors[1] ?? colors[0] ?? '#0F5E86' } },
  h('div.tor-estampa__art', cieloEl({ shape, stage, colors, mini: true, mine: star })),
  h('figcaption', h('b', FIGURES[shape]?.name ?? 'El cielo'), mention ? h('span', mention) : null, day ? h('small', day) : null),
  seal ? h('span.tor-estampa__seal', 'Buen ojo') : null);

/** Rayos de luz detrás de una pieza (va el primero en su caja). */
export const rayos = (color = '#FFD34D') => h('span.tor-rayos', { aria: { hidden: 'true' }, style: { '--rc': color } });
/** Confeti quieto, para el fondo de la foto y las capturas: el que cae lo echan las partículas del juego. */
export function confeti({ n = 90, width = 1920, height = 1080, seed = 'fiesta' } = {}) {
  const r = rng(seed), s = root(`0 0 ${width} ${height}`, { cls: 'tor-confeti' }), COLORS = ['#FF6B8B', '#17CFC0', '#9A7BFF', '#FFD34D', '#7CF5C4', '#FF9F43', '#FFFFFF'];
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  for (let i = 0; i < n; i++) {
    const x = r.r(0, width), y = r.r(0, height) * r.r(0.4, 1), c = r.pick(COLORS), k = r.r(0.7, 1.5) * (width > 800 ? 1.5 : 0.8);
    s.append(i % 4 === 0 ? C(x, y, 3.4 * k, c) : i % 4 === 1 ? P(`M${f(x)} ${f(y)}q${f(6 * k)} ${f(-8 * k)} ${f(12 * k)} 0t${f(12 * k)} 0`, null, stroke(c, 3 * k)) : R(x, y, 12 * k, 6 * k, 2, c, { transform: `rotate(${f(r.r(-70, 70))} ${f(x)} ${f(y)})` }));
  }
  return s;
}
export { copaEl, emblemaEl };
