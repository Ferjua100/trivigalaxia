// TriviGalaxia — MIS CLASES · DOCENTE · #/mis-clases/:id/alumno/:uid: cómo le va a una persona con los deberes (docs/DEBERES.md §13.6).
// Solo lo ve su docente. No la compara con nadie: ni medias, ni puestos. De aquí sale el informe para la familia (./nuevos-informe.js).
//
//   PersonView(ctx)                        la usa views/mis-clases.js · con ?ver=juego, lo que juega por su cuenta, sus premios y su contraseña (./profe-ficha.js)
//   trendChart(trend, { paper })           la línea de aciertos, siempre con preguntas parecidas y siempre de 0 a 100; se ajusta sola a su hueco

import { h, s, mount, fx, uid } from '/js/core/dom.js';
import { Button, IconButton, Skeleton, confirmDialog, glyph, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { actionFailed, dayLong, failBox, pct, today } from './profe-comun.js';
import { Face, Rows, SideSheet, capital, dayChoices, dayName, loadStyles, names, sendSheet } from './nuevos-piezas.js';

const SHORT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const shortDay = (day) => SHORT.format(new Date(`${day}T00:00:00Z`)).replace('.', '');
/** «14 de septiembre» */
export const longDay = (day) => dayLong(day).replace(/^\S+ /, '');
export const CHANGES = { up: ['Va mejor', 'flecha-arriba'], same: ['Igual', 'flecha-derecha'], down: ['Le cuesta más', 'repaso'], none: ['Aún no se ve', 'reloj'] };
const SHIFTS = [[-1, 'Siempre un poco más fácil', 'Un paso menos que lo que le tocaría'], [0, 'Como salga', 'El juego lo va ajustando con lo que hace'], [1, 'Siempre un poco más difícil', 'Un paso más que lo que le tocaría']];
const FEW = 6, LINES = 4;

/**
 * Una sola serie: aciertos de cada 100. Con número solo el primero y el último.
 * @param {{ points: Array<{ day: string, pct: number, answers: number }> }} trend @param {{ paper?: boolean, height?: number, width?: number }} o width fijo (el papel)
 */
export function trendChart({ points }, { paper = false, height = 215, width = null } = {}) {
  const el = h('div.dp-linea', { class: { 'es-papel': paper }, role: 'img', aria: { label: `Aciertos en los deberes, de cada 100: ${points.map((p) => `${shortDay(p.day)}, ${p.pct}`).join('; ')}` } });
  const base = 0, grid = [0, 20, 40, 60, 80, 100];                 // desde 0: si no, bajar de 75 a 57 parece un desplome
  const at = points.map((p) => Date.parse(p.day)), span = at.at(-1) - at[0] || 1;
  function draw(w) {
    const x0 = 46, x1 = w - 30, y0 = height - 30, y1 = 36, X = (i) => x0 + 10 + ((x1 - x0 - 24) * (at[i] - at[0])) / span, Y = (value) => y0 - ((y0 - y1) * (value - base)) / (100 - base);
    const text = (x, y, content, cls, anchor = 'middle') => s('text', { x, y, class: cls, 'text-anchor': anchor }, content), path = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.pct).toFixed(1)}`).join(''), last = points.length - 1;
    const days = [];                                               // las fechas que caben: la última, la primera y las de en medio
    for (const i of [last, 0, ...points.keys()]) if (days.every((other) => Math.abs(X(other) - X(i)) >= 58)) days.push(i);
    el.replaceChildren(s('svg', { viewBox: `0 0 ${w} ${height}`, width: w, height, 'aria-hidden': 'true' },
      grid.flatMap((value) => [s('line', { x1: x0, x2: x1, y1: Y(value), y2: Y(value), class: 'dp-linea__reja' }), text(x0 - 8, Y(value) + 4.5, `${value} %`, null, 'end')]),
      s('path', { d: `${path}L${X(last)} ${y0}L${X(0)} ${y0}Z`, class: 'dp-linea__area' }), s('path', { d: path, class: 'dp-linea__trazo' }),
      points.map((p, i) => s('circle', { cx: X(i), cy: Y(p.pct), r: i === last ? 7 : 4.5 }, s('title', `${shortDay(p.day)}: ${p.pct} % de ${p.answers} respuestas`))),
      days.map((i) => text(X(i), height - 8, shortDay(points[i].day))), (last ? [0, last] : [0]).map((i) => text(X(i) - (i || !last ? 0 : 7), Y(points[i].pct) - 14, pct(points[i].pct), 'dp-linea__n', i || !last ? 'middle' : 'start'))));
  }
  if (width) draw(width);
  else {
    draw(600);
    if (typeof ResizeObserver === 'function') { let seen = 0; new ResizeObserver(([entry]) => { const w = Math.round(entry.contentRect.width); if (w > 120 && w !== seen) { seen = w; draw(w); } }).observe(el); }
  }
  return el;
}

const mainText = (one) => (one.kind === 'classic' ? (one.pct === null || one.pct === undefined ? '' : pct(one.pct)) : one.first ? `${one.first.right} de ${one.first.total}` : '');
const STATES = { todo: 'Sin empezar', half: 'A medias', done: 'Hechos' };

export async function PersonView(ctx) {
  if (ctx.query.ver === 'juego') return (await import('./profe-ficha.js')).StudentView(ctx);
  await loadStyles();
  const id = Number(ctx.params.id), userId = Number(ctx.params.uid), classUrl = `/mis-clases/${id}`, url = `/assignments/people/${id}/${userId}`;
  let data = null, all = false;
  const cab = h('header.dp-fa__cab', IconButton({ icon: 'back', label: 'Volver a la clase', sound: 'back', onClick: () => ctx.back(`${classUrl}?ver=alumnos`) })), body = h('div', Skeleton({ variant: 'card', height: '22rem' }));
  const el = h('section.view--wide.dp.dp-fa', cab, body);

  const Datum = (name, value, label) => h('div.dp-dato', icon(name, { size: 32 }), h('b', value), h('span', label));
  function paintHead() {
    const { person, done, fixed } = data;
    cab.replaceChildren(cab.firstChild, Face(person.avatar), h('div.dp-fa__quien', h('h1', person.alias), h('p', 'Solo lo ves tú')),
      h('div.dp-fa__datos', done[1] ? Datum('check', `${done[0]} de ${done[1]}`, 'deberes hechos') : null, fixed ? Datum('repaso', String(fixed), fixed === 1 ? 'fallo arreglado' : 'fallos arreglados') : null),
      Button({ label: 'Ha estado fuera', size: 'sm', icon: 'calendario', variant: 'secondary', dataset: { act: 'fuera' }, onClick: away }),
      Button({ label: 'Informe para tutoría', size: 'sm', icon: 'descargar', dataset: { act: 'informe' }, onClick: report }));
  }

  const Topic = (pack) => {
    const [text, art] = CHANGES[pack.change ?? 'none'];
    return h('li', { class: `es-${pack.change ?? 'none'}` }, h('span', pack.name), h('b', icon(art, { size: 20 }), text, pack.change === 'down' ? h('small', `${pack.now[0]} de ${pack.now[1]} · antes, ${pack.before[0]} de ${pack.before[1]}`) : null));
  };
  const Now = (art, lead, lines) => h('div.dp-ahora', icon(art, { size: 30 }), h('p', h('b', `${lead}: `), lines));
  function paint() {
    paintHead();
    const { person, trend, packs, good, learning, repair, tell, easy } = data, hard = learning.filter((one) => one.hard), soft = learning.filter((one) => !one.hard).slice(0, LINES - 1);
    const seen = packs.filter((pack) => pack.change && pack.change !== 'none');
    const evolution = h('section.dp-caja', h('h2', 'Cómo va cambiando'), trend ? [h('p.dp-pista', 'De cada 100 preguntas parecidas, cuántas acierta.'), trendChart(trend)] : h('p.dp-vacio', icon('reloj', { size: 34 }), 'Aún no se ve. Hacen falta unas semanas más.'),
      packs.length ? [h('h3', '¿Va a mejor en cada tema?'), seen.length ? h('ul.dp-temas', seen.map(Topic)) : null, seen.length < packs.length ? h('p.dp-pista', seen.length ? `De ${names(packs.filter((pack) => !seen.includes(pack)).map((pack) => pack.name))} aún no hay bastantes para comparar.` : 'Aún no hay bastantes para comparar.') : null] : null);
    const now = h('section.dp-caja', h('h2', 'Ahora mismo'), good.length ? Now('estrella', 'Le sale', `${names(good.slice(0, LINES).map((one) => one.label))}.`) : null, hard.length ? Now('repaso', 'Le cuesta', `${names(hard.map((one) => one.label))}.`) : null, soft.length ? Now('subir', 'Está aprendiendo', `${soft.map((one) => (one.label.includes(',') ? capital(one.label) : one.label)).join(soft.some((one) => one.label.includes(',')) ? '. ' : ', ')}.`) : null,
      good.length || learning.length ? null : h('p.dp-vacio', icon('reloj', { size: 34 }), 'Aún no se ve. Hacen falta unos deberes más.'),
      repair ? Button({ label: 'Mandarle un repaso', sub: `${repair.tasks[0].count} ${repair.tasks[0].kind === 'calc' ? 'cuentas' : 'preguntas'} · ${hard[0].label}`, icon: 'anadir', variant: 'secondary', block: true, dataset: { act: 'repaso' }, onClick: openRepair }) : null);
    const shift = SHIFTS.find(([value]) => value === easy.shift) ?? SHIFTS[1];
    const measure = h('section.dp-caja', h('h2', 'A su medida', h('button.dp-enlace', { type: 'button', dataset: { act: 'medida' }, 'on:click': openMeasure }, 'Cambiar')), easy.byPack.length ? h('div.dp-nivel', easy.byPack.map((pack) => h('span', h('b', pack.name), pack.text))) : null, h('p.dp-pista', easy.shift ? `${shift[1]}, en los deberes a medida.` : easy.byPack.length ? 'El juego lo va ajustando con lo que hace.' : 'Aún no ha tenido deberes a medida. El juego lo irá ajustando con lo que haga.'));
    const tutor = tell.length ? h('section.dp-caja.es-ojo', tell.map((text, i) => h('p', i ? null : h('b', 'Para la tutoría: '), i ? text : text.charAt(0).toLowerCase() + text.slice(1)))) : null;
    const parts = [h('div', evolution), h('div', now, measure, tutor, Homework())];
    mount(body, h('div.dp-fa__cols', parts), h('a.dp-plegada.es-pie', { href: `#${classUrl}/alumno/${userId}?ver=juego&alumno=${userId}`, dataset: { act: 'juego' } }, icon('jugar', { size: 40 }), h('span', h('b', `Lo que juega ${person.alias}`), h('small', 'Temas, semana a semana, premios y su contraseña.')), glyph('next')));
    return parts;
  }

  /* ───────── sus deberes ───────── */
  function Homework() {
    const list = data.assignments, shown = all ? list : list.slice(0, FEW);
    const Row = (one) => {
      const small = [one.dueDay < today() ? `Eran para ${dayName(one.dueDay)}` : `Para ${dayName(one.dueDay)}`, one.excused ? 'no hace falta que los haga' : one.status !== 'done' ? STATES[one.status].toLowerCase() : null, one.late ? 'fuera de plazo' : null, one.fixed ? `arregló ${one.fixed[0]} de ${one.fixed[1]}` : null, one.blind ? `contestó ${one.blind[0]} de ${one.blind[1]} sin tiempo de leerlas` : null].filter(Boolean).join(' · ');
      return h('li', { class: { 'es-fuera': one.excused } }, h('div', h('a', { href: `#${classUrl}/deberes/${one.kind === 'classic' ? '' : 'n/'}${one.id}` }, one.title), h('small', small)), h('b', one.excused ? '' : mainText(one)));
    };
    return h('section.dp-caja', h('h2', 'Sus deberes'), list.length ? h('ul.dp-suyos', shown.map(Row)) : h('p.dp-pista', 'Todavía no tiene deberes de esta clase.'), list.length > shown.length ? Button({ label: 'Ver todos', size: 'sm', variant: 'ghost', block: true, dataset: { act: 'ver-todos' }, onClick: () => { all = true; const top = body.querySelector('.dp-suyos').parentNode; top.replaceWith(Homework()); body.querySelectorAll('.dp-suyos a')[FEW]?.focus({ preventScroll: true }); } }) : null);
  }

  /* ───────── acciones ───────── */
  function openRepair() {
    sendSheet(ctx, { kind: 'person', people: 1, name: data.person.alias, load: async () => ({ recipe: data.repair, people: 1 }), packs: [], onSent: () => load(),
      onChange: async (recipe) => { const { plan } = await ctx.api.post('/assignments/plans', { kind: 'draft', recipe }); ctx.navigate(`${classUrl}/deberes/nuevo?borrador=${plan.id}`); } });
  }
  function away() {
    const { alias } = data.person;
    const done = async (call, text, none) => { try { const { changed } = await call; await m.close(); if (changed) toast.success(text(changed), { id: 'dp-persona' }); else toast.info(none, { id: 'dp-persona' }); load(); } catch (e) { actionFailed(ctx, e); } };
    const m = SideSheet({ title: `${alias} ha estado fuera`, class: 'dp-persona', content: [
      h('p.dp-pista', 'Más días para todos los deberes que tenga abiertos. Le valen lo mismo que a los demás.'),
      dayChoices({ from: today(), onPick: (dueDay) => done(ctx.api.post('/assignments/away', { groupId: id, userId, dueDay }), (n) => `${n === 1 ? 'Unos deberes, hasta' : `${n} deberes, hasta`} ${dayName(dueDay)}.`, 'No tiene deberes abiertos que acaben antes.') }),
      Rows([{ icon: 'amigos', label: 'No hace falta que haga los que tiene abiertos', sub: 'Dejan de salirle y no le cuentan. Se quita en cada uno de esos deberes.', act: 'no-hace-falta', onClick: async () => {
        if (await confirmDialog({ title: `¿Que ${alias} no los haga?`, message: 'Todos los que tiene abiertos dejan de salirle y no le cuentan. No se le dice nada.', confirmLabel: 'No hace falta que los haga', cancelLabel: 'Dejarlo' })) done(ctx.api.post('/assignments/excuse', { groupId: id, userId }), (n) => `${n === 1 ? 'Unos deberes menos' : `${n} deberes menos`}. No se le dice nada.`, 'No tiene deberes abiertos.');
      } }]),
      h('p.dp-pista', `${alias} solo verá lo suyo. A nadie más se le dice.`)] });
  }
  function openMeasure() {
    const group = uid('medida');
    const m = SideSheet({ title: 'A su medida', class: 'dp-persona', content: [h('div.dp-para', { role: 'radiogroup', aria: { label: 'Cómo de difíciles' } }, SHIFTS.map(([value, label, sub]) => h('label.dp-aquien', { class: { 'es-on': data.easy.shift === value } }, h('input', { type: 'radio', name: group, value, checked: data.easy.shift === value, 'on:change': (ev) => { for (const one of m.body.querySelectorAll('.dp-aquien')) one.classList.toggle('es-on', one.contains(ev.target)); } }), h('i', { aria: { hidden: 'true' } }, glyph('check')), h('span', h('b', label), h('small', sub))))),
      h('p.dp-pista', 'Vale para los próximos deberes a medida. No se nota: ni en la pantalla, ni en el cofre.')],
    actions: [Button({ label: 'Guardar', block: true, dataset: { act: 'guardar-medida' }, onClick: async () => {
      const shift = Number(m.body.querySelector('input:checked').value);
      try { await ctx.api.put('/assignments/prefs', { groupId: id, userId, shift }); data.easy.shift = shift; await m.close(); paint(); toast.success('Guardado.', { id: 'dp-persona' }); body.querySelector('[data-act="medida"]').focus({ preventScroll: true }); } catch (e) { actionFailed(ctx, e); }
    } })] });
  }
  async function report() {
    const { ReportSheet } = await import('./nuevos-informe.js');
    const back = () => { sheet.remove(); cab.hidden = body.hidden = false; view = null; ctx.setTitle('Ficha'); cab.querySelector('[data-act="informe"]').focus({ preventScroll: true }); window.scrollTo(0, 0); };
    const sheet = ReportSheet(ctx, { data, load: (from, to) => ctx.api.get(url, { query: { from, ...(to && { to }) }, signal: ctx.signal }), onBack: back });
    cab.hidden = body.hidden = true; el.append(sheet); view = back;
    window.scrollTo(0, 0);
    const title = sheet.querySelector('h1');
    title.setAttribute('tabindex', '-1'); title.focus({ preventScroll: true });
  }
  let view = null;                                                 // con el informe abierto, Escape vuelve a la ficha

  async function load() {
    try {
      const first = !data;
      data = await ctx.api.get(url, { signal: ctx.signal });
      const parts = paint();
      if (first) fx.stagger(parts, { step: 60 });
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (data) { actionFailed(ctx, e); return; }
      mount(body, failBox(ctx, e, () => { mount(body, Skeleton({ variant: 'card', height: '22rem' })); return load(); }, { gone: 'Esta persona ya no está en la clase', goneText: 'Si vuelve a entrar con el código, aquí verás otra vez su ficha.' }));
    }
  }
  load();
  ctx.keys({ Escape: () => (view ? view() : ctx.back(`${classUrl}?ver=alumnos`)) });
  return { el };
}
