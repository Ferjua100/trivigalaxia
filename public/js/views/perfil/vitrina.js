// TriviGalaxia — «MI VITRINA» en el perfil: las copas y las estampas de los torneos (docs/TORNEO.md §11.3). La de otra persona, solo sus copas.
// La usa views/perfil.js. Datos: GET /api/tournaments/mine, y `tournamentCups` del perfil de los demás. Se llega a ella con #/perfil?ver=vitrina.
// Lo último, primero. Nunca enseña lo que falta: ni huecos, ni «3 de 50», ni copas en sombra.
import { h, useCss, fx } from '/js/core/dom.js';
import { control } from '/js/core/control.js';
import { Button, SkeletonRows, toast } from '/js/ui/index.js';
import { guideEl } from '/js/art/index.js';
import { Estampa, colorDeCopa, copaEl, encogeNombre, rayos, PIECES_CSS } from '/js/ui/torneo/piezas.js';
import { CUP_NAMES } from '/shared/torneo/online.js';

const CSS = '/css/views/perfil-vitrina.css';
const FIRST_CUPS = 6;                                  // dos baldas en el móvil, una en el portátil
const known = ({ cup }) => Object.hasOwn(CUP_NAMES, cup);

/** Una copa en su sitio. `lines`: la clase y el día, o solo el mes. */
const piece = ({ cup }, lines) => h('li.perfil-vit__copa', { style: colorDeCopa(cup) },
  h('b', { dataset: { fit: '' } }, CUP_NAMES[cup]), lines.map((text) => h('small', { dataset: { fit: '' } }, text)),
  h('span.perfil-vit__art', { aria: { hidden: 'true' } }, rayos('var(--cc)'), copaEl(cup, { size: null, animated: true })));

function shelf(cups, linesOf) {
  const list = h('ul.perfil-vit__balda', { aria: { label: 'Copas' } }), box = h('div.perfil-vit__mueble', list);
  const show = (some) => { list.append(...some.map((cup) => piece(cup, linesOf(cup)))); if (box.isConnected) encogeNombre(box); };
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
  h('div', h('h3', 'Aquí irán tus copas y tus estampas'), h('p', 'Termina un torneo y tendrás la primera.'),
    control.modeOn('tournament') ? Button({ label: 'Ir a los torneos', href: '#/torneo', icon: 'bandera', shine: true }) : null));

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
    const mine = cups.filter(known);
    if (!mine.length) return null;
    const box = section(false, head('Su vitrina'), shelf(mine, ({ month }) => [month]));
    styled.then(() => encogeNombre(box));
    return box;
  }
  const body = h('div.perfil-vit__body', SkeletonRows({ rows: 2 })), box = section(true, head('Mi vitrina'), body);
  async function load() {
    try {
      const [got] = await Promise.all([ctx.api.get('/tournaments/mine', { signal: ctx.signal }), styled]), won = got.cups.filter(known);
      if (won.length) box.querySelector('.perfil-vit__top').append(h('p', 'Una copa ganada se queda aquí para siempre'));
      body.replaceChildren(...[won.length ? shelf(won, ({ title, day }) => [title, day]) : null, got.stamps.length ? stamps(ctx, got.stamps, got.next) : null, !won.length && !got.stamps.length ? empty() : null].filter(Boolean));
      encogeNombre(body);
      fx.stagger([...body.querySelectorAll('.perfil-vit__balda > li, .perfil-vit__estampas > li')].slice(0, 12), { step: 45 });
    } catch (e) {
      if (e.name === 'AbortError') return;
      body.replaceChildren(h('p.perfil-note', 'No hemos podido abrir tu vitrina.'), Button({ label: 'Probar otra vez', variant: 'secondary', size: 'sm', class: 'perfil-vit__mas', onClick: () => { body.replaceChildren(SkeletonRows({ rows: 2 })); load(); } }));
    }
  }
  box.loaded = load();
  return box;
}
