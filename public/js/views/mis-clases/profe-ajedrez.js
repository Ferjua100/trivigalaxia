// TriviGalaxia — MIS CLASES · PROFE · «Ajedrez» (docs/AJEDREZ.md §10.2): qué lecciones y retos lleva hechos cada cual, y cuánto juega.
//
//   ChessSection(ctx, { groupId })  → { el, load(days) }     en Seguimiento. GET /api/groups/:id/chess
//
// No se ve nada si aún no hay datos. Es un extra: si falla la carga, lo dice y deja reintentar, sin tocar lo demás de la pantalla.
// Ni resultados, ni con quién se juega, ni las partidas: el servidor no los manda. Por orden alfabético, sin comparar. Siempre número y barra.
import { h, mount, useCss, plural } from '/js/core/dom.js';
import { Button, Panel, ProgressBar } from '/js/ui/index.js';
import { Note } from './profe-comun.js';

const PUZZLES = 30;                    // de cada clase (content/ajedrez/retos.json)
const started = (m) => m.lessons + m.mate + m.cometela + m.games > 0;

function part(name, label, n, all) {
  return h('div.mcj-part', { dataset: { part: name } }, h('span.mcj-part__name', label), ProgressBar({ value: all ? n / all : 0, color: n >= all ? 'ok' : 'info', size: 'sm', shine: false, ariaLabel: `${label}: ${n} de ${all}` }), h('span.mcj-part__n', { aria: { hidden: 'true' } }, `${n} de ${all}`));
}
const person = (m, groupId, lessons) => h('li.mcj-person', { dataset: { alumno: m.id } },
  h('div.mcj-person__head', h('a', { href: `#/mis-clases/${groupId}?alumno=${m.id}` }, m.name), h('span', plural(m.games, 'partida', 'partidas'))),
  part('lecciones', 'Lecciones', m.lessons, lessons), part('mate', 'Mate en una', m.mate, PUZZLES), part('cometela', 'Cómetela', m.cometela, PUZZLES));

/** La lección que menos gente ha hecho; entre iguales, la que va antes. Hecha por todos, no hace falta ninguna. */
function forTheBoard(lessons, people) {
  const least = lessons.reduce((a, b) => (b.people < a.people ? b : a), lessons[0]);
  if (!least || !people) return null;
  if (least.people >= people) return h('p.mcj-board', h('b', '¡Toda la clase ha hecho todas las lecciones!'));
  return h('div.mcj-board', h('p', 'Para la pizarra, la lección que menos gente ha hecho: ', h('b', `«${least.title}»`)),
    ProgressBar({ value: least.people / people, color: 'info', size: 'sm', shine: false, ariaLabel: `${least.title}: ${least.people} de ${plural(people, 'persona', 'personas')}` }), h('span.mcj-part__n', { aria: { hidden: 'true' } }, `${least.people} de ${people}`));
}

export function ChessSection(ctx, { groupId }) {
  useCss('/css/views/profe-ajedrez.css');
  const el = h('div.mcj', { hidden: true });
  let request = 0;

  async function load(days) {
    const mine = ++request;
    try {
      const data = await ctx.api.get(`/groups/${groupId}/chess`, { query: { days }, signal: ctx.signal });
      if (mine === request) paint(data);
    } catch (e) {
      if (e.name === 'AbortError' || mine !== request) return;
      // si es que la clase ya no está, lo dice la pantalla entera
      el.hidden = e.status === 404 || e.code === 'teacher_required';
      mount(el, Panel({ pad: 'sm', title: 'Ajedrez', icon: 'juegos', class: 'mcp-panel' }, h('p.mcp-none', 'No se ha podido cargar.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', dataset: { act: 'reintentar-ajedrez' }, onClick: () => load(days) })));
    }
  }
  function paint({ lessons, members }) {
    const some = members.filter(started), rest = members.length - some.length;
    el.hidden = !some.length;
    if (!some.length) { mount(el); return; }
    mount(el, Panel({ pad: 'sm', title: 'Ajedrez', icon: 'juegos', class: 'mcp-panel' },
      forTheBoard(lessons, members.length),
      h('ul.mcj-people', some.map((m) => person(m, groupId, lessons.length))),
      rest ? h('p.mcp-none', `${plural(rest, 'persona', 'personas')} aún no ${rest === 1 ? 'ha' : 'han'} empezado con el ajedrez.`) : null,
      Note('info', 'Aquí no salen los resultados: el ajedrez se aprende perdiendo. Las partidas son las terminadas en este periodo; las lecciones y los retos, los hechos desde que está en la clase.')));
  }
  return { el, load };
}
