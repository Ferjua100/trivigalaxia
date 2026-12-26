// TriviGalaxia — MIS CLASES · DOCENTE · pestaña «Deberes» de una clase (docs/DEBERES.md §14.5): los de ahora, los que se mandan solos, lo que está
// sin terminar y los anteriores. Junta los de antes (`kind: 'classic'`) y los nuevos.
//
//   HomeworkTab({ ctx, id, S, newUrl, onSubgroups }) → { el, refresh(), load() }
//
// `homeworkList(datos)` reparte lo que llega en «Ahora» y «Anteriores» y no toca el DOM (tests/unit/deberes-mandar*.test.js).

import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState, IconButton, ProgressBar, SkeletonRows, glyph, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { globoEl, paradaEl, tipoDe } from '/js/art/deberes.js';
import { actionFailed } from './profe-comun.js';
import { gameAvailable } from '/js/core/games.js';
import { Sheet, keepFocus } from './mandar/comun.js';
import { agoText, dateText, daysText, dueText } from './mandar/estado.js';

const FEW = 5;                                                      // anteriores que se ven sin tocar «Ver todos»
/** «Ahora» lleva los abiertos en plazo y los que vencieron hace dos semanas o menos (`when`, que pone el servidor). Los demás están en «Anteriores», aunque aún se puedan hacer. */
export function homeworkList({ now = [], past = [] }) {
  const open = [...now, ...past].filter((one) => one.when !== 'past' && !one.closed), ids = new Set(open);
  // Lo primero que toca, arriba; y de los ya pasados, el último
  const order = (a, b) => (a.when === 'late') - (b.when === 'late') || (a.when === 'late' ? b.dueDay.localeCompare(a.dueDay) : a.dueDay.localeCompare(b.dueDay)) || b.id - a.id;
  return { now: open.sort(order), past: [...now, ...past].filter((one) => !ids.has(one)).sort((a, b) => b.dueDay.localeCompare(a.dueDay) || b.id - a.id) };
}
/** «Para el miércoles 13» · «Eran para el viernes 8. Aún pueden hacerlos». */
export function whenText(one, today) {
  const day = dueText(one.dueDay, today);
  if (one.closed || one.when === 'past') return `Para ${day.startsWith('el ') && one.dueDay < today ? `el ${dateText(one.dueDay)}` : day}`;
  return one.when === 'late' ? `Eran para ${day}. Aún pueden hacerlos` : `Para ${day}`;
}
/** El globo de la clase, con palabras: nunca un número. */
export const globeText = (stage) => ['El globo aún está en el suelo', 'El globo empieza a llenarse', 'El globo va por la mitad', 'Al globo le falta poco', '¡El globo ha salido volando!'][stage] ?? '';
/** «lunes 11, Matemáticas y Lengua». */
export function nextText(plan, today) {
  if (plan.state === 'paused') return 'En pausa';
  if (!plan.nextAt) return 'Ya no salen más';
  return `Próximos: ${dueText(plan.nextAt.slice(0, 10), today).replace(/^el /, '')} a las ${plan.nextAt.slice(11).replace(/^0/, '')}`;
}
const WEEK = ['L', 'M', 'X', 'J', 'V'];

const Art = (stops) => h('span.mnd-hw__art', { aria: { hidden: 'true' } }, stops.slice(0, 3).map((stop) => paradaEl(tipoDe(stop))));

export function HomeworkTab({ ctx, id, S, newUrl, onSubgroups }) {
  useCss('/css/views/mandar.css');                                  // una pestaña de la versión anterior no lo trae puesto
  const el = h('div.mcp-tab.mnd-lista-clase');
  let data = null, failed = null, all = false;
  const go = (one) => `#/mis-clases/${id}/deberes/${one.kind === 'classic' ? '' : 'n/'}${one.id}`, send = (query) => `${newUrl}?${query}`;
  const BOARD_FROM = 5;                                             // con menos personas todavía no hay nada que repasar
  const Board = (one) => (one.kind === 'classic' || one.done < Math.min(BOARD_FROM, one.people || 1) ? null : h('a.mnd-hw__piz', { href: `#/pizarra/deberes/${one.id}`, dataset: { act: 'pizarra' } }, icon('repaso', { size: 22 }), 'Repasar en la pizarra'));
  const againUrl = (one) => send(one.kind === 'classic' ? `clasico=${one.id}` : `otra=${one.id}`);

  const Now = (one) => h('li.mnd-hw', { class: { 'es-tarde': one.when === 'late' }, dataset: { id: one.id, kind: one.kind } }, Art(one.stops),
    h('div.mnd-hw__txt', h('a', { href: go(one), dataset: { focusKey: `deberes-${one.kind}-${one.id}` } }, one.title), h('small', whenText(one, data.today), one.audience === 'some' ? ' · Para algunos' : one.audience === 'rest' ? ' · Para los demás' : '')),
    h('div.mnd-hw__va', h('span', h('b.t-num', `${one.done} de ${one.people}`), one.people === 1 || one.done === 1 ? ' ha acabado' : ' han acabado'), ProgressBar({ value: one.people ? one.done / one.people : 0, color: 'accent', size: 'sm', shine: false, ariaLabel: `${one.done} de ${one.people} han acabado` })),
    Board(one), h('span.mnd-hw__ir', { aria: { hidden: 'true' } }, glyph('next')));

  function Before(one) {
    const star = IconButton({ icon: icon(one.kept ? 'estrella' : 'estrella-vacia', { size: null }), label: one.kept ? `«${one.title}» está entre los que guardas` : `Guardar «${one.title}» para otro día`, size: 'sm', round: true, variant: 'ghost', onClick: () => keep(one) });
    star.dataset.k = `estrella-${one.kind}-${one.id}`; star.setAttribute('aria-pressed', String(!!one.kept));
    return h('li.mnd-hw.es-mini.con-estrella', { dataset: { id: one.id, kind: one.kind } }, Art(one.stops.slice(0, 1)),
      h('div.mnd-hw__txt', h('a', { href: go(one), dataset: { focusKey: `deberes-${one.kind}-${one.id}` } }, one.title), h('small', `${dateText(one.dueDay)} · ${one.done} de ${one.people}`)),
      h('div.mnd-hw__acc', Button({ label: 'Otra vez', icon: 'recargar', size: 'sm', variant: 'secondary', href: againUrl(one), ariaLabel: `Otra vez: ${one.title}`, dataset: { act: 'otra-vez' } }), Board(one)), one.kind === 'classic' ? null : star);
  }
  /** La estrella guarda una copia de la receta en «Los que guardas». */
  async function keep(one) {
    try {
      if (one.kept) { await ctx.api.del(`/assignments/plans/${one.keptId}`); one.kept = false; toast.info('Ya no está entre los que guardas.', { id: 'mnd-estrella' }); }
      else { const { recipe } = await ctx.api.get(`/assignments/${one.id}/recipe?groupId=${id}`); const { plan } = await ctx.api.post('/assignments/plans', { kind: 'kept', title: one.title, recipe }); one.kept = true; one.keptId = plan.id; toast.success('Guardados. Los verás al mandar, en «Otra vez».', { id: 'mnd-estrella', icon: 'estrella' }); }
      ctx.sfx.play('select'); repaint();
    } catch (e) { actionFailed(ctx, e); }
  }

  /* ───────── los que se mandan solos ───────── */
  async function plan(one, patch, said) { try { const done = await ctx.api.patch(`/assignments/plans/${one.id}`, patch); Object.assign(one, done.plan); toast.info(said(done.plan), { id: 'mnd-plan' }); repaint(); } catch (e) { actionFailed(ctx, e); } }
  const Auto = (one) => h('li.mnd-solo', { class: `es-${one.state}`, dataset: { plan: one.id } },
    h('span.mnd-semana', { role: 'img', aria: { label: one.repeat === 'once' ? 'Una vez' : daysText(one.days) } }, WEEK.map((d, i) => h('i', { class: { 'es-on': one.days.includes(i + 1) } }, d))),
    h('div.mnd-hw__txt', h('b', one.title || 'Sin título'), one.state === 'stuck' ? h('small.mnd-ambar', one.problem?.text) : h('small', nextText(one, data.today), one.recipe.audience.kind === 'some' ? ' · Para algunos' : '')),
    h('div.mnd-solo__acc',
      one.state === 'stuck' ? Button({ label: 'Arreglar', size: 'sm', href: send(`programado=${one.id}`), dataset: { act: 'arreglar' } }) : one.nextAt ? Button({ label: 'Ver', size: 'sm', variant: 'secondary', icon: 'ojo', ariaLabel: `Ver los próximos: ${one.title}`, dataset: { k: `ver-${one.id}` }, onClick: () => show(one) }) : null,
      one.state === 'on' && one.nextAt && one.repeat === 'week' ? Button({ label: 'Saltar esta', size: 'sm', variant: 'ghost', icon: 'saltar', dataset: { k: `saltar-${one.id}` }, onClick: () => plan(one, { skipNext: true }, (p) => `Saltada. ${nextText(p, data.today)}.`) }) : null,
      one.state === 'on' ? Button({ label: 'Pausar', size: 'sm', variant: 'ghost', icon: 'pausa', dataset: { k: `pausa-${one.id}` }, onClick: () => plan(one, { paused: true }, () => 'En pausa. No sale nada hasta que los reanudes.') }) : one.state === 'paused' ? Button({ label: 'Reanudar', size: 'sm', icon: 'jugar', variant: 'secondary', dataset: { k: `pausa-${one.id}` }, onClick: () => plan(one, { paused: false }, (p) => `En marcha. ${nextText(p, data.today)}.`) }) : null));
  function show(one) {
    const tasks = one.prepared?.tasks ?? [];
    const m = Sheet({ title: one.title || 'Los próximos', done: null, content: [
      h('p.mnd-pista', `${nextText(one, data.today)}${one.nextDue ? `, para ${dueText(one.nextDue, data.today)}` : ''}.`),
      ...tasks.map((task) => (task.kind === 'questions' ? h('ol.mnd-lineas', task.questions.map((q) => h('li', q.q))) : task.kind === 'calc' ? h('p.mnd-lineas', task.ops.map((op) => op.text).join(' · ')) : h('p.mnd-lineas', `Crucigrama: ${task.rows.map((r) => r.word).join(', ')}`))),
      tasks.length ? null : h('p.mnd-pista', 'Las preguntas se eligen al salir, nuevas cada vez.'),
      h('div.mnd-botones', Button({ label: 'Cambiar solo estos', icon: 'editar', variant: 'secondary', block: true, onClick: () => { m.close(); ctx.navigate(`/mis-clases/${id}/deberes/nuevo`, { query: { programado: one.id, solo: 1 } }); } }),
        Button({ label: 'Cambiarlos para siempre', icon: 'editar', variant: 'secondary', block: true, onClick: () => { m.close(); ctx.navigate(`/mis-clases/${id}/deberes/nuevo`, { query: { programado: one.id } }); } }),
        Button({ label: 'Que no se manden más', icon: 'borrar', variant: 'ghost', block: true, onClick: async () => { m.close(); try { await ctx.api.del(`/assignments/plans/${one.id}`); data.plans = data.plans.filter((p) => p !== one); toast.info('Quitados. Los que ya han salido siguen igual.', { id: 'mnd-plan' }); repaint(); } catch (e) { actionFailed(ctx, e); } } }))] });
  }

  function Unfinished(one) {
    const remove = IconButton({ icon: 'close', label: `Quitar «${one.title || 'sin título'}»`, size: 'sm', round: true, variant: 'ghost', onClick: async () => { try { await ctx.api.del(`/assignments/plans/${one.id}`); data.plans = data.plans.filter((p) => p !== one); repaint(); } catch (e) { actionFailed(ctx, e); } } });
    return h('li.mnd-hw.es-mini.es-linea', { dataset: { plan: one.id } }, h('span.mnd-hw__art', icon('editar', { size: null })), h('div.mnd-hw__txt', h('b', one.title || 'Sin título'), h('small', one.updatedAt ? `Lo dejaste ${agoText(one.updatedAt.slice(0, 10), data.today)}` : 'Sin mandar')), h('div.mnd-hw__acc', Button({ label: 'Seguir', size: 'sm', href: send(`borrador=${one.id}`), ariaLabel: `Seguir: ${one.title}`, dataset: { act: 'seguir' } }), remove));
  }

  /** Un crucigrama con sus palabras, para hacerlo juntos: no son deberes ni guarda resultados (§13.7). */
  const Together = () => (gameAvailable('crosswords') ? h('a.mnd-juntos', { href: `#/mis-clases/${id}/crucigrama`, dataset: { act: 'crucigrama-clase', focusKey: 'crucigrama-clase' } }, h('span.mnd-juntos__art', { aria: { hidden: 'true' } }, paradaEl({ tipo: 'crucigrama' })), h('span', h('b', 'Un crucigrama en la pizarra'), h('small', 'Con tus palabras, para hacerlo juntos')), glyph('next')) : null);

  /* ───────── pintar ───────── */
  const Section = (title, ...content) => h('section.mnd-seccion', h('h2', title), content);
  function repaint() { keepFocus(el, refresh, 'a, button'); }
  function refresh() {
    if (failed && !data) { mount(el, h('div.mnd-vacio', h('p', ctx.api.messageOf(failed)), Button({ label: 'Probar otra vez', variant: 'secondary', onClick: load }))); return; }
    if (!data) { mount(el, SkeletonRows({ rows: 4 })); return; }
    const { now, past } = homeworkList(data), plans = data.plans.filter((p) => p.kind === 'schedule' && p.state !== 'done'), drafts = data.plans.filter((p) => p.kind === 'draft'), kept = data.plans.filter((p) => p.kind === 'kept');
    if (!now.length && !past.length && !plans.length && !drafts.length) {
      mount(el, EmptyState({ guide: 'lumi', kind: 'misiones', size: 170, ...(S.members.length ? { title: 'Todavía no has mandado deberes.', text: 'Son tres toques.', action: Button({ label: 'Mandar deberes', icon: 'misiones', href: newUrl }) } : { title: 'En esta clase aún no hay nadie.', text: 'Dales el código y podrás mandar deberes.' }) }), Together());
      return;
    }
    const shown = all ? past : past.slice(0, FEW);
    const globe = data.globe && now.some((one) => one.kind === 'path') ? h('span.mnd-globo', globoEl({ etapa: data.globe.stage, size: 40, title: '' }), h('span', globeText(data.globe.stage))) : null;
    const main = h('div', h('section.mnd-seccion', h('div.mnd-ahora', h('h2', 'Ahora'), globe), now.length ? h('ul.mnd-hws', now.map(Now)) : h('p.mnd-pista', 'Ahora no hay ninguno abierto.')),
      plans.length ? Section('Se mandan solos', h('ul.mnd-solos', plans.map(Auto))) : null, Together());
    const side = drafts.length || past.length || kept.length ? h('div', drafts.length ? h('section.mnd-caja', h('h2', 'Sin terminar'), h('ul.mnd-hws', drafts.map(Unfinished))) : null,
      kept.length ? h('section.mnd-caja', h('h2', 'Los que guardas'), h('ul.mnd-hws', kept.map((one) => h('li.mnd-hw.es-mini.es-linea', h('span.mnd-hw__art', icon('estrella', { size: null })), h('div.mnd-hw__txt', h('b', one.title)), h('div.mnd-hw__acc', Button({ label: 'Usar', size: 'sm', variant: 'secondary', href: send(`guardado=${one.id}`), ariaLabel: `Usar: ${one.title}` })))))) : null,
      past.length ? h('section.mnd-caja', h('h2', 'Anteriores'), h('ul.mnd-hws', shown.map(Before)), past.length > shown.length || (all && data.more) ? Button({ label: past.length > shown.length ? 'Ver todos' : 'Ver más', variant: 'ghost', size: 'sm', block: true, dataset: { k: 'todos' }, onClick: more }) : null) : null) : null;
    mount(el, h('div.mnd-lista__cols', { class: { 'es-sola': !side } }, main, side));
  }
  async function more() {
    if (!all) { all = true; repaint(); return; }
    try { const next = await ctx.api.get(`/assignments?groupId=${id}&before=${data.next}`); data.past = [...data.past, ...next.past]; data.more = next.more; data.next = next.next; repaint(); } catch (e) { actionFailed(ctx, e); }
  }
  async function load() {
    try { data = await ctx.api.get(`/assignments?groupId=${id}`, { signal: ctx.signal }); failed = null; onSubgroups?.(data.subgroups); } catch (e) { if (e.name === 'AbortError') return; failed = e; }
    refresh();
  }
  return { el, refresh, load, get data() { return data; } };
}
