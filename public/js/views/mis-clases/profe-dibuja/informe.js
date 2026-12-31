// Mis clases · Seguimiento · «Dibuja y adivina» (docs/DIBUJA.md §9.5): quién ha jugado y qué palabras de clase salen menos.
//
//   DrawSection(ctx, { groupId })  → { el, load(days) }     en Seguimiento. GET /api/draw/groups/:id/words
//
// No se ve nada si nadie ha jugado. Es un extra: si falla la carga, lo dice y deja reintentar. Ni cuántas ha jugado cada cual, ni quién falla una palabra: el servidor no lo sabe.
import { h, listText, mount } from '/js/core/dom.js';
import { Button, Panel, ProgressBar } from '/js/ui/index.js';

const FEW = 12;                        // a la vista; las demás, con un toque
const row = (w) => h('li', { style: { display: 'grid', gridTemplateColumns: 'minmax(7rem, 14rem) minmax(4rem, 1fr) 5.5rem', alignItems: 'center', gap: '.8rem', minHeight: '2.3rem' } },
  h('b', { style: { overflowWrap: 'anywhere' } }, w.word, w.name ? h('small', { style: { display: 'block', color: 'var(--text-dim)' } }, w.name) : null), ProgressBar({ value: w.times ? w.hits / w.times : 0, color: 'info', size: 'sm', shine: false, ariaLabel: `${w.word}: ${w.hits} de ${w.times}` }), h('span', { aria: { hidden: 'true' } }, `${w.hits} de ${w.times}`));
const plain = { listStyle: 'none', margin: '0', padding: '0' };

/** «Han jugado 18 de 19. Falta ALBA.» Con muchas faltas, cuántas y ya está. */
export function playedText({ n, of }, missing) {
  const who = !missing.length ? '' : missing.length > 6 ? ` Faltan ${missing.length}.` : ` ${missing.length === 1 ? 'Falta' : 'Faltan'} ${listText(missing.map((m) => m.name))}.`;
  return `${n === 1 ? 'Ha' : 'Han'} jugado ${n} de ${of}.${who}`;
}

export function DrawSection(ctx, { groupId }) {
  const el = h('div', { hidden: true });
  let request = 0;
  const box = (...nodes) => Panel({ pad: 'sm', title: 'Dibuja y adivina', icon: 'editar', class: 'mcp-panel' }, nodes);
  async function load(days) {
    const mine = ++request;
    try {
      const data = await ctx.api.get(`/draw/groups/${groupId}/words`, { query: { days }, signal: ctx.signal });
      if (mine === request) paint(data);
    } catch (e) {
      if (e.name === 'AbortError' || mine !== request) return;
      el.hidden = e.status === 404 || e.code === 'teacher_required';      // si es que la clase ya no está, lo dice la pantalla entera
      mount(el, box(h('p.mcp-none', 'No se ha podido cargar.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', dataset: { act: 'reintentar-dibuja' }, onClick: () => load(days) })));
    }
  }
  function paint({ played, missing, words }) {
    el.hidden = !played.n && !words.length;
    if (el.hidden) { mount(el); return; }
    const list = h('ul', { style: plain }, words.slice(0, FEW).map(row)), rest = words.slice(FEW);
    const more = rest.length ? Button({ label: `Ver ${rest.length === 1 ? 'la otra' : `las otras ${rest.length}`}`, size: 'sm', variant: 'secondary', onClick: () => { list.append(...rest.map(row)); more.remove(); list.children[FEW].tabIndex = -1; list.children[FEW].focus({ preventScroll: true }); } }) : null;
    mount(el, box(h('p', h('b', playedText(played, missing))), words.length ? [h('h4', 'Palabras de clase, de la que menos se acierta a la que más'), list, more, h('p.mcp-none', 'Una palabra que no sale puede ser difícil de dibujar, no de saber.')] : h('p.mcp-none', 'Todavía no han jugado con palabras de clase.')));
  }
  return { el, load };
}
