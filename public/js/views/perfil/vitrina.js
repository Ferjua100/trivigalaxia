// TriviGalaxia — «MI VITRINA» en el perfil: las copas y las estampas de los torneos (docs/TORNEO.md §11.3). La de otra persona, solo sus copas.
// La usa views/perfil.js. Datos: GET /api/tournaments/mine, y `tournamentCups` del perfil de los demás. Se llega a ella con #/perfil?ver=vitrina.
// Lo último, primero. Nunca enseña lo que falta: ni huecos, ni «3 de 50», ni copas en sombra.
// Los torneos de ajedrez (docs/TORNEO-AJEDREZ.md §12): la Copa viene entre las demás copas, ya por fecha, con `cup: 'ajedrez'`, su clase y el mes; y en
// `chess: [{ place, at, month, title }]`, las medallas de plata (2) y de bronce (3), que van debajo. A otra persona solo se le enseña la Copa y el mes.
// El dibujo de la Copa y de las medallas, y su hoja, se piden solo si hay algo de ajedrez que enseñar: quien no ha jugado ningún torneo de ajedrez no carga nada de más.
import { h, useCss, fx } from '/js/core/dom.js';
import { control } from '/js/core/control.js';
import { Button, SkeletonRows, toast } from '/js/ui/index.js';
import { guideEl } from '/js/art/index.js';
import { Estampa, colorDeCopa, copaEl, encogeNombre, rayos, PIECES_CSS } from '/js/ui/torneo/piezas.js';
import { CUP_NAMES } from '/shared/torneo/online.js';
import { GALAXY } from '/shared/torneo/galaxia.js';

const CSS = '/css/views/perfil-vitrina.css', CHESS_CSS = '/css/views/perfil-vitrina-ajedrez.css';
const FIRST_CUPS = 6;                                  // dos baldas en el móvil, una en el portátil
const FIRST_MEDALS = 8;
/** La Copa de Ajedrez entre las copas: con este nombre viene en `tournamentCups` (services/chessTournaments.js). */
const CHESS = 'ajedrez';
const known = ({ cup }) => cup === CHESS || cup === GALAXY.id || Object.hasOwn(CUP_NAMES, cup);
const MEDALS = [2, 3];                                 // plata y bronce. La Copa (1) ya viene entre las copas
/** Lo de ajedrez: art/torneo/copa-ajedrez.js, cuando ha hecho falta. Hasta entonces, null. */
let art = null, asked = null;
const chessReady = () => (asked ??= Promise.all([import('/js/art/torneo/copa-ajedrez.js').then((module) => { art = module; }), useCss(CHESS_CSS)]).catch((e) => { asked = null; throw e; }));

/** Una copa en su sitio. `lines`: la clase y el día (la de ajedrez, el mes), o solo el mes. */
const piece = ({ cup }, lines) => h('li.perfil-vit__copa', { style: cup === CHESS ? art.COLORES : colorDeCopa(cup) },
  h('b', { dataset: { fit: '' } }, cup === CHESS ? art.NOMBRE_COPA : cup === GALAXY.id ? GALAXY.name : CUP_NAMES[cup]), lines.map((text) => h('small', { dataset: { fit: '' } }, text)),
  h('span.perfil-vit__art', { aria: { hidden: 'true' } }, rayos('var(--cc)'), cup === CHESS ? art.copaAjedrez({ animated: true }) : copaEl(cup, { size: null, animated: true })));
/** Una medalla, con dónde se ganó y cuándo. No se llama ganar ni dice un puesto: «Medalla de plata», «Medalla de bronce». */
const medal = ({ place, title, month }) => h('li.perfil-vit__medalla', h('span.perfil-vit__metal', { aria: { hidden: 'true' } }, art.medalla(place)),
  h('span.perfil-vit__de', h('b', { dataset: { fit: '' } }, art.nombreMedalla(place)), h('small', { dataset: { fit: '' } }, title), h('small', month)));
/** Las medallas de los torneos de ajedrez, debajo de las copas. */
function medals(all) {
  const list = h('ul.perfil-vit__medallas', { aria: { label: 'Mis medallas de ajedrez' } }), box = h('div', h('h3.perfil-vit__h3', 'Mis medallas de ajedrez'), list);
  const show = (some) => { list.append(...some.map(medal)); if (box.isConnected) fit(box); };
  show(all.slice(0, FIRST_MEDALS));
  if (all.length > FIRST_MEDALS) {
    const more = Button({ label: 'Ver todas las medallas', variant: 'secondary', size: 'sm', class: 'perfil-vit__mas', onClick: () => {
      more.remove(); show(all.slice(FIRST_MEDALS)); const next = list.children[FIRST_MEDALS]; next.tabIndex = -1; next.focus({ preventScroll: true });
    } });
    box.append(more);
  }
  return box;
}

function shelf(cups, linesOf) {
  const list = h('ul.perfil-vit__balda', { aria: { label: 'Copas' } }), box = h('div.perfil-vit__mueble', list);
  const show = (some) => { list.append(...some.map((cup) => piece(cup, linesOf(cup)))); if (box.isConnected) fit(box); };
  show(cups.slice(0, FIRST_CUPS));
  if (cups.length > FIRST_CUPS) {
    const more = Button({ label: 'Ver todas las copas', icon: 'corona', variant: 'secondary', size: 'sm', class: 'perfil-vit__mas', onClick: () => {
      more.remove(); show(cups.slice(FIRST_CUPS)); const next = list.children[FIRST_CUPS]; next.tabIndex = -1; next.focus({ preventScroll: true });
    } });
    box.append(more);
  }
  return box;
}

const stamp = ({ mention, day, ...rest }) => h('li', Estampa({ ...rest, mention, day }));

/** Las estampas, de página en página. */
function stamps(ctx, first, next) {
  const list = h('ul.perfil-vit__estampas', { aria: { label: 'Mis estampas' } }, first.map(stamp)), box = h('div', h('h3.perfil-vit__h3', 'Mis estampas'), list);
  const more = Button({ label: 'Ver más estampas', variant: 'secondary', size: 'sm', class: 'perfil-vit__mas', onClick: async () => {
    try {
      const page = await ctx.api.get('/tournaments/mine', { query: { before: next }, signal: ctx.signal }), at = list.children.length;
      list.append(...page.stamps.map(stamp));
      next = page.next;
      if (!next) more.remove();
      const from = list.children[at];
      if (from) { from.tabIndex = -1; from.focus({ preventScroll: true }); }
    } catch (e) { if (e.name !== 'AbortError') toast(ctx.api.messageOf(e), { type: 'warn' }); }
  } });
  if (next) box.append(more);
  return box;
}

const empty = () => h('div.perfil-vit__vacia', h('span.perfil-vit__guia', rayos('#8F7BFF'), guideEl({ size: null, mood: 'wave', animated: true })),
  h('div', h('h3', 'Aquí irán tus copas, tus medallas y tus estampas'), h('p', 'Termina un torneo y tendrás la primera.'),
    control.modeOn('tournament') ? Button({ label: 'Ir a los torneos', href: '#/torneo', icon: 'bandera', shine: true }) : null));

/**
 * «Copa de Ajedrez» es el nombre más largo de la balda, y en un móvil se queda a menos de un punto de caber: encogeNombre() lo da por bueno (mide en puntos
 * enteros) y el navegador le pone puntos suspensivos. Aquí se mide el texto de verdad y se encoge lo justo.
 */
function fit(box) {
  encogeNombre(box);
  for (const node of box.querySelectorAll('.perfil-vit__copa b, .perfil-vit__de b')) {
    const text = document.createRange(); text.selectNodeContents(node);
    for (let n = 0; n < 14 && text.getBoundingClientRect().width > node.getBoundingClientRect().width + 0.05; n++) node.style.fontSize = `${parseFloat(getComputedStyle(node).fontSize) * 0.96}px`;
  }
}
/** … y otra vez cuando llega la letra del juego, que es más ancha que la de reserva. Sin nada de ajedrez, lo de siempre. */
const settle = (box, chess) => { if (!chess) { encogeNombre(box); return; } fit(box); document.fonts?.ready.then(() => { if (box.isConnected) fit(box); }); };

const head = (title, sub = null) => h('header.perfil-vit__top', h('h2', title), sub ? h('p', sub) : null);
const section = (own, ...nodes) => h('section.perfil-vit.panel', { id: 'vitrina', aria: { label: own ? 'Mi vitrina' : 'Su vitrina' } }, nodes);

/**
 * @param {object} ctx
 * @param {{ cups?: Array<{ cup: string, month: string }>|null }} o cups: las de otra persona; sin ellas, la tuya
 * @returns {Node|null} null si es de otra persona y aún no tiene ninguna copa
 */
export function Showcase(ctx, { cups = null } = {}) {
  const styled = Promise.all([useCss(PIECES_CSS), useCss(CSS)]);
  if (cups) {
    const mine = cups.filter(known), chess = mine.some(({ cup }) => cup === CHESS);
    if (!mine.length) return null;
    if (!chess) {
      const box = section(false, head('Su vitrina'), shelf(mine, ({ month }) => [month]));
      styled.then(() => encogeNombre(box));
      return box;
    }
    const box = section(false, head('Su vitrina'));
    // si el dibujo no llega, se enseñan las demás copas
    chessReady().then(() => mine, () => mine.filter(({ cup }) => cup !== CHESS)).then((shown) => { if (shown.length) box.append(shelf(shown, ({ month }) => [month])); return styled; }).then(() => settle(box, true));
    return box;
  }
  const body = h('div.perfil-vit__body', SkeletonRows({ rows: 2 })), box = section(true, head('Mi vitrina'), body);
  async function load() {
    try {
      const [got] = await Promise.all([ctx.api.get('/tournaments/mine', { signal: ctx.signal }), styled]), won = got.cups.filter(known), hung = (got.chess ?? []).filter(({ place }) => MEDALS.includes(place));
      const chess = hung.length > 0 || won.some(({ cup }) => cup === CHESS);
      if (chess) await chessReady();
      if (won.length) box.querySelector('.perfil-vit__top').append(h('p', 'Una copa ganada se queda aquí para siempre'));
      body.replaceChildren(...[won.length ? shelf(won, ({ title, day }) => [title, day]) : null, hung.length ? medals(hung) : null, got.stamps.length ? stamps(ctx, got.stamps, got.next) : null,
        !won.length && !hung.length && !got.stamps.length ? empty() : null].filter(Boolean));
      settle(body, chess);
      fx.stagger([...body.querySelectorAll('.perfil-vit__balda > li, .perfil-vit__medallas > li, .perfil-vit__estampas > li')].slice(0, 12), { step: 45 });
    } catch (e) {
      if (e.name === 'AbortError') return;
      body.replaceChildren(h('p.perfil-note', 'No hemos podido abrir tu vitrina.'), Button({ label: 'Probar otra vez', variant: 'secondary', size: 'sm', class: 'perfil-vit__mas', onClick: () => { body.replaceChildren(SkeletonRows({ rows: 2 })); load(); } }));
    }
  }
  box.loaded = load();
  return box;
}
