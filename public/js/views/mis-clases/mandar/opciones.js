// TriviGalaxia — MANDAR DEBERES · «Más opciones» (docs/DEBERES.md §12.1 y §14.2): lo raro, junto y solo aquí.
//
//   openOptions(M, { field, error })     abre la hoja; con `field`, en ese campo y con lo que le pasa
//   optionsText(M)                       lo que se lee en la línea que la abre: lo que se ha cambiado o, si no, qué hay dentro

import { h, mount } from '/js/core/dom.js';
import { control } from '/js/core/control.js';
import { Segmented, Switch, TextField } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { ASSIGNMENTS, titleOf } from '/shared/assignments.js';
import { Field, Pill, Sheet, TextButton, keepFocus } from './comun.js';
import { dateText, hoursOf, packNames, scheduleText, spainNow, titleTip, untilJune, weekdayOf } from './estado.js';
import { openHolidays } from '../vacaciones.js';

export function optionsText({ S }) {
  const { recipe, start, schedule } = S;
  const said = [recipe.note && 'con nota', recipe.title && `«${recipe.title}»`, schedule && (schedule.repeat === 'once' ? 'salen otro día' : 'cada semana'), control.globeOn() && recipe.goal !== start.recipe.goal && (recipe.goal ? 'con globo' : 'sin globo'), !recipe.fixes && 'sin repasar los fallos', !recipe.repeatable && 'una sola vez'].filter(Boolean);
  return said.length ? said.join(', ').replace(/^./, (c) => c.toUpperCase()) : `${['Nota', control.plansOn() ? 'cada semana' : 'título', control.globeOn() ? 'globo' : 'repetir'].join(', ')}…`;
}

/** Lo que no cambia de una semana a otra en un crucigrama programado, dicho antes de programarlo. '' = todo cambia. */
export function sameEachWeek({ tasks }) {
  const task = tasks.find((one) => one.kind === 'crossword');
  if (!task) return '';
  return !task.words && task.secret ? 'La palabra secreta será la misma cada semana. Las demás palabras cambian.' : 'El crucigrama será el mismo cada semana.';
}

export function openOptions(M, { field = null, error = null } = {}) {
  const { S, ctx } = M, editing = !!S.editing;
  const put = (patch) => M.set({ ...S.recipe, ...patch }, { preview: false });
  /* la nota */
  const left = h('small', { aria: { live: 'polite' } }), noteWrong = h('p.mnd-falta', { role: 'alert' }, field === 'note' ? error : null);
  const area = h('textarea.mnd-area', { rows: 2, maxlength: ASSIGNMENTS.noteMax, aria: { label: 'Una nota tuya' }, dataset: { act: 'nota' }, 'on:input': () => { noteWrong.textContent = ''; count(); put({ note: area.value.trim() }); } });
  area.value = S.recipe.note;
  const count = () => { const n = ASSIGNMENTS.noteMax - area.value.length; left.textContent = n <= 40 ? ` Quedan ${n} letras.` : ''; };
  count();
  /* el título */
  const auto = () => titleOf(S.recipe.tasks, packNames(S.start)) || 'Se pone solo';
  const title = TextField({ ariaLabel: 'Título', value: S.recipe.title, placeholder: auto(), maxLength: ASSIGNMENTS.titleMax, hint: titleTip(S.recipe) ? 'El título lo ve quien los recibe. Mejor «Restas» que «Refuerzo de restas».' : 'Si lo dejas vacío, se pone solo.', onInput: (v) => { title.clearState(); put({ title: v.trim() }); if (titleTip(S.recipe)) title.setHint('El título lo ve quien los recibe. Mejor «Restas» que «Refuerzo de restas».'); } });
  if (field === 'title') title.setError(error);
  /* cuándo salen */
  const when = h('div.mnd-salen');
  const base = () => ({ repeat: 'week', days: [1], at: ASSIGNMENTS.scheduleHour, weekday: weekdayOf(S.recipe.due?.day ?? S.start.usualDay) > 5 ? 5 : weekdayOf(S.recipe.due?.day ?? S.start.usualDay), untilDay: untilJune(S.start.today) });
  function paintWhen() {
    const s = S.schedule, { start } = S;
    keepFocus(when, () => mount(when, mode, s ? [
      h('div.mnd-dias', { role: 'group', aria: { label: s.repeat === 'once' ? 'Qué día' : 'Qué días' } }, ['L', 'M', 'X', 'J', 'V'].map((d, i) => h('button', { type: 'button', aria: { pressed: String(s.days.includes(i + 1)), label: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'][i] }, dataset: { k: `dia-${i + 1}`, act: 'dia' }, 'on:click': () => { const on = s.days.includes(i + 1); change({ days: s.repeat === 'once' ? [i + 1] : on ? s.days.filter((x) => x !== i + 1) : [...s.days, i + 1].sort() }); } }, d)),
        h('label.mnd-hora', h('span.sr-only', 'A qué hora'), icon('reloj', { size: 22 }), h('select', { dataset: { k: 'hora' }, 'on:change': (e) => change({ at: e.target.value }) }, hoursOf().map((t) => h('option', { value: t, selected: t === s.at }, t.replace(/^0/, '')))))),
      h('p.mnd-frase', { aria: { live: 'polite' } }, scheduleText(s, start.today, spainNow())),
      s.repeat === 'week' && sameEachWeek(S.recipe) ? h('p.mnd-pista', { dataset: { aviso: 'crucigrama' } }, sameEachWeek(S.recipe)) : null,
      s.repeat === 'week' && S.recipe.tasks.some((t) => t.kind === 'questions' && t.packIds.length > 1) ? h('div.mnd-chapas', { role: 'group', aria: { label: 'Temas' } }, Pill({ label: 'Todos los temas cada vez', on: !S.recipe.turns, k: 'todos', onClick: () => { put({ turns: false }); paintWhen(); } }), Pill({ label: 'Por turnos, uno cada vez', on: S.recipe.turns, k: 'turnos', onClick: () => { put({ turns: true }); paintWhen(); } })) : null,
      s.repeat === 'week' ? h('label.mnd-hasta', 'Hasta el ', h('input', { type: 'date', value: s.untilDay, min: start.today, dataset: { k: 'hasta' }, aria: { label: `Hasta el ${dateText(s.untilDay)}` }, 'on:change': (e) => { if (e.target.value) change({ untilDay: e.target.value }); } })) : null,
      h('p.mnd-sinclase', icon('calendario', { size: 22 }), h('span', 'No salen en Navidad, Semana Santa ni fiestas. ', TextButton('Añade las de tu cole', () => openHolidays(ctx), { dataset: { k: 'fiestas' } })))] : null));
  }
  const change = (patch) => { ctx.sfx.play('select'); M.setSchedule({ ...S.schedule, ...patch }); paintWhen(); };
  const mode = Segmented({ size: 'sm', fill: true, label: '¿Cuándo salen?', value: S.schedule ? S.schedule.repeat : 'now', options: [...(S.programId ? [] : [{ value: 'now', label: 'Ahora' }]), { value: 'once', label: 'Otro día' }, { value: 'week', label: 'Cada semana' }], onChange: (v) => {
    if (v === 'now') M.setSchedule(null); else { const s = S.schedule ?? base(); M.setSchedule({ ...s, repeat: v, days: v === 'once' ? s.days.slice(0, 1) : s.days }); if (S.thenRest) S.thenRest = false; }
    M.refresh(); paintWhen();
  } });
  const plans = control.plansOn() && !editing && !S.rest && !S.onlyNext;       // «Deberes que salen solos», en el Panel del profe
  if (plans) paintWhen();
  const wholeClass = S.recipe.audience.kind === 'class';
  const content = [
    Field('altavoz-voz', 'Una nota tuya', area, h('p.mnd-pista', wholeClass ? 'La ve toda la clase.' : 'La ve quien los recibe.', left), noteWrong),
    S.rest ? null : Field('editar', 'Título', title),
    plans ? Field('reloj', '¿Cuándo salen?', when) : null,
    editing || !control.globeOn() ? null : Switch({ checked: S.recipe.goal, label: 'El globo de la clase', sub: 'Se llena con lo que hace toda la clase. Premio para cada persona al llenarlo.', onChange: (goal) => put({ goal }) }),
    Switch({ checked: S.recipe.fixes, label: 'Repasar los fallos al acabar', sub: 'Otra pregunta parecida, si la hay. No cambia lo que sacaron a la primera.', onChange: (fixes) => put({ fixes }) }),
    Switch({ checked: S.recipe.repeatable, label: 'Se pueden repetir', sub: 'Cuenta la primera vez; las demás las ves al lado.', onChange: (repeatable) => put({ repeatable }) }),
  ];
  const m = Sheet({ title: 'Más opciones', content, class: 'mnd-opciones' });
  if (field) requestAnimationFrame(() => (field === 'note' ? area : title.input).focus());
  return m;
}
