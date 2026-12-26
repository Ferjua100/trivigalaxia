// TriviGalaxia — MIS CLASES · PROFE · «Cálculo mental» (docs/CLASICOS.md §13): lo que se contesta en los Clásicos con cálculo.
// (Se llama «cuentas» para que nadie lo confunda con shared/clasicos/calculo.js, que no puede llegar al navegador: hay un test que lo mira.)
//
//   CalcSection(ctx, { groupId, userId })  → { el, load(days) }     en Seguimiento (la clase) y en la ficha (con `userId`). GET /api/groups/:id/calc
//
// No se ve nada si aún no hay datos. Es un extra: si falla la carga, lo dice y deja reintentar, sin tocar lo demás de la pantalla.
// La tabla de multiplicar es una sola parada del tabulador: dentro se va con las flechas, y cada casilla se lee entera. Siempre número y color.
import { h, mount, useCss, fmtOrdinal, plural } from '/js/core/dom.js';
import { Button, Panel } from '/js/ui/index.js';
import { GOOD, LEVELS, Note, PctPill, WEAK, levelOf, pct } from './profe-comun.js';

const FEW = 5;                                   // con menos, «aún pocas»: no dicen nada
const SIDE = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const percent = (right, all) => (all ? Math.round((right / all) * 100) : null);
const factOf = (a, b) => (a <= b ? `${a}x${b}` : `${b}x${a}`);
const course = (n) => fmtOrdinal(n);

/** «Sumas»: aciertos, y aparte las que se quedaron sin tiempo. */
function skillRow({ id, name, answers, correct, timeouts, levels }) {
  const few = answers < FEW, wrong = answers - correct - timeouts;
  const parts = [`${correct} bien de ${answers}`, wrong ? plural(wrong, 'equivocada', 'equivocadas') : null, timeouts ? `${timeouts} sin tiempo` : null].filter(Boolean).join(' · ');
  return h('li.mcc-skill', { dataset: { skill: id } },
    h('div.mcc-skill__main', h('b', name), h('span', parts),
      h('span.mcc-skill__levels', levels.map((l) => h('span', `De ${course(l.level)}: `, l.answers < FEW ? `${l.correct} de ${l.answers}` : pct(percent(l.correct, l.answers)))))),
    few ? h('span.mcc-few', 'Aún pocas') : PctPill(percent(correct, answers)));
}

/** La tabla de multiplicar. El color y el número grande salen de las 8 últimas veces de cada cual; el total, en pequeño. */
function factGrid(facts, { one }) {
  // no es una región viva: quien usa lector ya oye la casilla entera al llegar a ella
  const detail = h('p.mcc-detail', 'Toca una casilla para ver sus números. Con el teclado, ve de una a otra con las flechas.');
  const cells = new Map();
  const say = (a, b) => {
    const f = facts[factOf(a, b)];
    if (!f) return `${a} por ${b}, ${a * b}: ${a === 10 && b === 10 ? 'no se pregunta' : 'todavía no ha salido'}`;
    const last = one ? `${f.recentRight} bien de ${f.recent === 1 ? 'la última vez' : `las ${f.recent} últimas`}` : `${f.recentRight} bien de ${f.recent} recientes`;
    return `${a} por ${b}, ${a * b}: ${last}, ${pct(percent(f.recentRight, f.recent))}. En total, ${f.correct} de ${f.answers}${f.recent < FEW ? '. Aún pocas' : ''}`;
  };
  function cell(a, b) {
    const f = facts[factOf(a, b)], few = f && f.recent < FEW, value = f ? percent(f.recentRight, f.recent) : null;
    const el = h('td.mcc-fact', { class: f ? (few ? 'is-few' : `is-${levelOf(value)}`) : 'is-none', tabindex: '-1', aria: { label: say(a, b) }, dataset: { fact: `${a}x${b}` } },
      f ? [h('b', String(value)), h('small', `${f.correct}/${f.answers}`)] : h('span', '·'));
    cells.set(`${a}x${b}`, el);
    return el;
  }
  const table = h('table.mcc-grid', { role: 'grid', aria: { readonly: 'true' } }, h('caption.sr-only', 'La tabla de multiplicar, con el porcentaje de aciertos de las últimas veces en cada casilla. Suma las divisiones.'),
    h('thead', h('tr', h('th', { scope: 'col' }, h('span', { aria: { hidden: 'true' } }, '×'), h('span.sr-only', 'Tabla')), SIDE.map((b) => h('th', { scope: 'col' }, String(b))))),
    h('tbody', SIDE.map((a) => h('tr', h('th', { scope: 'row' }, String(a)), SIDE.map((b) => cell(a, b))))));

  let at = [SIDE[0], SIDE[0]];
  const cellAt = ([a, b]) => cells.get(`${a}x${b}`);
  const show = ([a, b]) => { cellAt(at).tabIndex = -1; at = [a, b]; cellAt(at).tabIndex = 0; for (const [key, el] of cells) el.classList.toggle('is-on', key === `${a}x${b}`); detail.textContent = `${say(a, b)}.`; };
  cellAt(at).tabIndex = 0;
  const from = (e) => e.target.closest?.('td.mcc-fact')?.dataset.fact.split('x').map(Number);
  table.addEventListener('focusin', (e) => { const next = from(e); if (next) show(next); });
  table.addEventListener('click', (e) => { const next = from(e); if (next) cellAt(next).focus({ preventScroll: true }); });
  table.addEventListener('keydown', (e) => {
    const [a, b] = from(e) ?? []; if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
    const stay = (n) => Math.min(SIDE.at(-1), Math.max(SIDE[0], n));
    const next = { ArrowLeft: [a, stay(b - 1)], ArrowRight: [a, stay(b + 1)], ArrowUp: [stay(a - 1), b], ArrowDown: [stay(a + 1), b], Home: [a, SIDE[0]], End: [a, SIDE.at(-1)] }[e.key];
    if (!next) return;
    e.preventDefault(); e.stopPropagation();
    cellAt(next).focus();
  });
  // los nombres de los colores, con su muestra escrita: nunca solo color
  const legend = h('ul.mcc-legend', { aria: { label: 'Qué significa cada color' } }, LEVELS.map(({ id, sample }) => h('li', h('span.mcc-key', { class: `is-${id}`, aria: { hidden: 'true' } }, String(sample)), { low: `Para repasar (menos de ${WEAK})`, mid: `En camino (${WEAK}-${GOOD - 1})`, high: `Se la ${one ? 'sabe' : 'saben'} (${GOOD} o más)` }[id])),
    h('li', h('span.mcc-key.is-few', { aria: { hidden: 'true' } }, '50'), `Aún pocas (menos de ${FEW})`));
  return h('div.mcc-table', legend, h('div.mcc-scroll', table), detail);
}

const operation = ({ text, result }) => h('b', `${text} = ${result}`);
const hardList = (hard) => h('ol.mcc-hard', hard.map((x) => h('li', operation(x), h('span', plural(x.people, 'persona', 'personas')))));
const resistedList = (list) => h('ul.mcc-hard.mcc-hard--one', list.slice(0, 10).map((x) => h('li', operation(x), h('span', x.trick))));

/** «Curso 6.º · ha elegido 5.º · le salen de 5.º» */
export const trackText = ({ grade, base, level }) => [`Curso ${course(grade)}`, base ? `ha elegido ${course(base)}` : null, level ? `le salen de ${course(level)}` : null].filter(Boolean).join(' · ');
function memberList(members, groupId) {
  const played = members.filter((m) => m.answers || m.base), rest = members.length - played.length;
  return [h('ul.mcc-people', played.map((m) => h('li', h('a', { href: `#/mis-clases/${groupId}/alumno/${m.id}?ver=juego&alumno=${m.id}` }, m.name), h('span', trackText(m)),
    h('span.mcc-people__n', m.answers ? `${m.correct} bien de ${m.answers}` : 'Nada en este periodo')))),
  rest ? h('p.mcp-none', `${plural(rest, 'persona', 'personas')} aún no ${rest === 1 ? 'ha' : 'han'} jugado con cálculo.`) : null];
}

export function CalcSection(ctx, { groupId, userId = null }) {
  useCss('/css/views/profe-cuentas.css');
  const el = h('div.mcc', { hidden: true });
  const path = `/groups/${groupId}/calc${userId === null ? '' : `/${encodeURIComponent(userId)}`}`;
  let request = 0;

  async function load(days) {
    const mine = ++request;
    try {
      const data = await ctx.api.get(path, { query: { days }, signal: ctx.signal });
      if (mine === request) paint(data);
    } catch (e) {
      if (e.name === 'AbortError' || mine !== request) return;
      // si es que la clase ya no está, lo dice la pantalla entera
      el.hidden = e.status === 404 || e.code === 'teacher_required';
      mount(el, Panel({ pad: 'sm', title: 'Cálculo mental', icon: 'cerebro', class: 'mcp-panel' }, h('p.mcp-none', 'No se ha podido cargar.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', dataset: { act: 'reintentar-calculo' }, onClick: () => load(days) })));
    }
  }
  function paint({ skills, facts, hard, members, resisted = [] }) {
    const one = userId !== null, any = skills.length || Object.keys(facts).length || hard.length;
    el.hidden = !any;
    if (!any) { mount(el); return; }
    const part = (title, ...content) => h('section.mcc-part', h('h4.mcp-sub', title), content);
    mount(el, Panel({ pad: 'sm', title: 'Cálculo mental', icon: 'cerebro', class: 'mcp-panel' },
      one ? h('p.mcc-track', trackText(members[0])) : null,
      h('div.mcc-cols',
        part('Por tipo de operación', skills.length ? h('ul.mcc-skills', skills.map(skillRow)) : h('p.mcp-none', 'Nada en este periodo.')),
        h('div.mcc-col',
          Object.keys(facts).length ? part('La tabla de multiplicar', factGrid(facts, { one })) : null,
          one ? (resisted.length ? part('Las que se le resisten', resistedList(resisted)) : null) : hard.length ? part('Las que más se resisten', hardList(hard)) : null)),
      one ? null : part('Cada alumno', memberList(members, groupId)),
      Note('info', one ? 'Sale de lo que juega en los Clásicos con cálculo desde que está en la clase. La tabla y las que se le resisten son de siempre, no del periodo. Sin tiempo quiere decir que no le dio tiempo a contestar.'
        : 'Sale de lo que juegan en los Clásicos con cálculo desde que entraron en la clase. La tabla y las que más se resisten son de siempre, no del periodo. Sin tiempo quiere decir que no les dio tiempo a contestar.')));
  }
  return { el, load };
}
