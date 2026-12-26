// TriviGalaxia — MIS CLASES · DOCENTE · piezas de lo que se mira después de mandar deberes: resultados, ficha e informe (docs/DEBERES.md §13).
//
//   SideSheet({ title, content, actions, wide })   hoja a un lado (en el móvil, la pantalla entera): es un Modal, con su foco y su Escape
//   undoBar({ strong, rest, onUndo })              «Dicho a 20.» con Deshacer: 10 segundos; con el foco encima, 30 (§18)
//   sendSheet(ctx, { … })                          el refuerzo, el reto y el repaso de una persona, con todo puesto (§13.3). Nada sale hasta «Mandar»
//   Rows(acciones)                                 filas grandes que se tocan
//   Face(avatar) · bold(frase) · dayChoices(…)     una cara · la frase con lo importante en negrita · «2 días más», «Hasta el lunes»

import { h, uid, useCss } from '/js/core/dom.js';
import { Button, glyph, openModal, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { paradaEl, tipoDe } from '/js/art/deberes.js';
import { ASSIGNMENTS } from '/shared/assignments.js';
import { addDays, today } from './profe-comun.js';
import { sendArt } from './mandar/comun.js';
import { daysBetween, dueText, minutesText, newRequestId, peopleText, weekdayOf } from './mandar/estado.js';

export const loadStyles = () => Promise.all(['/css/views/deberes-profe.css', '/css/nota.css', '/css/views/clase.css'].map((href) => useCss(href)));
export const Face = (avatar, cls) => h('span.dp-cara', { class: cls, aria: { hidden: 'true' } }, avatarEl(avatar, { size: null }));
/** Las frases del servidor llegan sin punto. */
export const dot = (text) => (/[.?!…]$/.test(text) ? text : `${text}.`);
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);
export const names = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list.at(-1)}`);

/** «A 9 les cuesta **restar llevando**»: lo que se busca con los ojos, en negrita. */
export function bold(text, tag = 'b') {
  const [, before, what] = /^(.*?(?:cuestan?|costando|han fallado)\s)(.+)$/.exec(text) ?? [];
  if (what) return [before, h(tag, what)];
  const [, word, after] = /^(.+?)( es la palabra que .+)$/.exec(text) ?? [];
  return word ? [h(tag, word), after] : [text];
}

/* ───────── hojas ───────── */
/** @param {{ title: string, content: any, actions?: Node[], wide?: boolean, class?: string, onClose?: () => void }} o @returns lo de openModal() */
export function SideSheet({ title, content, actions = null, wide = false, class: cls, onClose }) {
  const m = openModal({ title, content, actions, align: 'left', class: ['dp-hoja', wide && 'es-ancha', cls].filter(Boolean).join(' '), onClose });
  m.backdrop.classList.add('dp-hoja-fondo');
  return m;
}
/** Filas de una hoja: [{ icon, label, sub, act, href, danger, onClick }] */
export const Rows = (rows) => h('div.dp-filas', rows.filter(Boolean).map((row) => h(row.href ? 'a' : 'button', { type: row.href ? null : 'button', href: row.href, class: { 'es-borrar': row.danger }, download: row.download, dataset: { act: row.act }, 'on:click': row.onClick },
  icon(row.icon, { size: 32 }), h('span', h('b', row.label), row.sub ? h('small', row.sub) : null), glyph('next'))));
export const Section = (title, ...content) => h('section.dp-campo', title ? h('h3', title) : null, content);

/* ───────── más días ───────── */
/** Los tres botones de «Más días». `from`: el día que tiene ahora; nunca se propone uno anterior. */
export function dayChoices({ from, onPick }) {
  const start = from > today() ? from : today(), monday = addDays(start, 8 - weekdayOf(start));
  const input = h('input', { type: 'date', min: start, max: addDays(today(), ASSIGNMENTS.maxDays), aria: { label: 'Otro día' } }), ok = Button({ label: 'Poner ese día', size: 'sm', dataset: { act: 'poner-dia' }, onClick: () => (input.value ? onPick(input.value) : input.focus()) });
  const other = h('div.dp-otro-dia', { hidden: true }, input, ok);
  const choice = (label, act, onClick) => Button({ label, size: 'sm', variant: 'secondary', dataset: { act }, onClick });
  const more = choice('Otro día', 'otro-dia', () => { other.hidden = false; more.setAttribute('aria-expanded', 'true'); input.focus(); });
  more.setAttribute('aria-expanded', 'false');
  return h('div', h('div.dp-tres', choice('2 días más', 'dos-dias', () => onPick(addDays(start, 2))), choice('Hasta el lunes', 'lunes', () => onPick(monday)), more), other);
}
/** «el miércoles 13», «ayer», «hoy». */
export const dayName = (day) => (daysBetween(day, today()) === 1 ? 'ayer' : dueText(day, today()));

/* ───────── Deshacer ───────── */
let bar = null;
export const hideBar = () => bar?.();
/** Vive fuera de la pantalla. @param {{ strong: string, rest?: string, onUndo: () => Promise<any>, done?: string }} o done: lo que se dice al deshacer */
export function undoBar(ctx, { strong, rest = '', onUndo, done = 'Hecho.' }) {
  hideBar();
  useCss('/css/views/deberes-profe.css');
  const started = Date.now(), left = h('small', { aria: { hidden: 'true' } }, String(ASSIGNMENTS.undoMs / 1000)), before = document.activeElement;
  const button = h('button', { type: 'button', dataset: { act: 'deshacer' }, 'on:click': undo }, 'Deshacer', left);
  const el = h('div.dp-aviso', { role: 'status' }, h('i', { aria: { hidden: 'true' } }, glyph('check')), h('p', h('b', strong), rest ? ` ${rest}` : null), button);
  let busy = false;
  const timer = setInterval(() => {
    const ms = Date.now() - started, sec = Math.ceil((ASSIGNMENTS.undoMs - ms) / 1000);
    left.textContent = String(Math.max(0, sec)); left.hidden = sec <= 0;
    if (!busy && ms > (el.contains(document.activeElement) ? ASSIGNMENTS.undoGraceMs - 1000 : ASSIGNMENTS.undoMs)) close();
  }, 250);
  function close() {
    clearInterval(timer);
    const had = el.contains(document.activeElement);
    el.remove();
    if (had && before?.isConnected) before.focus({ preventScroll: true });
    if (bar === close) bar = null;
  }
  async function undo() {
    if (busy) return;
    busy = true; button.disabled = true;
    try { await onUndo(); toast.success(done, { id: 'dp-deshacer' }); } catch (e) { toast.info(ctx.api.messageOf(e), { id: 'dp-deshacer' }); }
    close();
  }
  document.body.append(el);
  setTimeout(() => { if (el.isConnected) button.focus({ preventScroll: true }); }, 250);
  bar = close;
  return close;
}

/* ───────── refuerzo, reto y repaso ───────── */
const OPS_SHOWN = 8, QUESTIONS_SHOWN = 3;
const baseOf = (title) => capital(title.replace(/^Más (de la )?/, ''));
/** «de restas», «de la tabla del 7», «de Matemáticas». */
const about = (task, title) => { const base = baseOf(title); return task.kind !== 'calc' ? `de ${base}` : /^Tabla del/.test(base) ? `de la ${lower(base)}` : `de ${lower(base)}`; };
const each = (task) => (task.kind === 'calc' ? (task.count === 1 ? 'cuenta' : 'cuentas') : task.count === 1 ? 'pregunta' : 'preguntas');

/**
 * La hoja de «Mandar un refuerzo», «Mandar un reto» y «Mandarle un repaso»: todo viene puesto y nada sale hasta tocar «Mandar».
 * @param {object} ctx de la vista
 * @param {{ kind: 'reinforce'|'challenge'|'person', people: number, load: (to: 'class'|'those') => Promise<{ recipe: object, people: number, already?: boolean }>,
 *   packs?: object[], className?: string, name?: string, changeUrl?: (to: string) => string, onChange?: (recipe: object) => Promise<void>, onSent?: () => void }} o
 *   people: las de la clase · load: la receta para cada una de las dos opciones · changeUrl u onChange: «Cambiar algo antes»
 */
export function sendSheet(ctx, { kind, people, load, packs = [], className = '', name = '', changeUrl, onChange, onSent }) {
  const group = uid('para'), solo = kind === 'person', easier = kind !== 'challenge';
  const recipes = new Map(), previews = new Map(), ids = new Map();
  let to = 'class', sending = false;
  const who = h('div.dp-para', { role: 'radiogroup', aria: { label: 'Para' } }), arrives = h('div'), sample = h('div.dp-muestra', { aria: { live: 'polite' } }), quiet = h('div.dp-callado'), already = h('p.dp-pista', { hidden: true }), error = h('p.dp-error', { role: 'alert', hidden: true });
  const send = Button({ label: 'Mandar', icon: sendArt(), size: 'lg', block: true, disabled: true, dataset: { act: 'mandar', autofocus: '' }, onClick: submit });
  const change = Button({ label: 'Cambiar algo antes', variant: 'ghost', block: true, dataset: { act: 'cambiar-antes' }, onClick: async () => { const { recipe } = recipes.get(to) ?? {}; if (!recipe) return; if (onChange) { try { await onChange(recipe); } catch (e) { fail(e); return; } } m.close(); if (changeUrl) ctx.navigate(changeUrl(to)); } });
  const m = SideSheet({ title: solo ? `Un repaso para ${name}` : easier ? 'Un refuerzo' : 'Un reto', class: 'dp-mandar', content: [solo ? null : Section('Para', who), Section(solo ? 'Le llega así' : 'Les llega así', arrives, sample, already), quiet, error], actions: [send, change] });
  const fail = (e) => { if (e?.name === 'AbortError') return; error.textContent = ctx.api.messageOf(e); error.hidden = false; };

  const Option = (value, label, sub, art) => h('label.dp-aquien', { class: { 'es-on': to === value } },
    h('input', { type: 'radio', name: group, value, checked: to === value, 'on:change': () => choose(value) }), h('i', { aria: { hidden: 'true' } }, glyph('check')), h('span', h('b', label), h('small', sub)), art);
  function paintWho(those) {
    if (those >= people) { who.replaceChildren(Option('class', 'A toda la clase, a medida', `A cada persona, ${easier ? 'más sencillas' : 'más difíciles'} que las suyas.`, icon('cerebro', { size: 32 }))); return; }
    const these = those === 1 ? 'esta persona' : `estas ${those}`, theirs = those === 1 ? 'A ella' : `A ${these}`;
    who.replaceChildren(
      Option('class', 'A toda la clase, a medida', `${theirs}, más ${easier ? 'sencillas' : 'difíciles'}; al resto, las suyas.`, icon('cerebro', { size: 32 })),
      Option('those', `Solo a ${these}`, those === 1 ? 'Tendrá unos deberes más.' : 'Tendrán unos deberes más.', icon('amigos', { size: 32 })));
  }
  function choose(value) {
    to = value;
    for (const label of who.children) label.classList.toggle('es-on', label.querySelector('input').checked);
    show();
  }
  async function show() {
    const mine = to;
    send.setDisabled(!recipes.has(mine)); error.hidden = true;
    try { if (!recipes.has(mine)) recipes.set(mine, await load(mine)); } catch (e) { fail(e); return; }
    if (mine !== to || !m.isOpen) return;
    const { recipe, people: those, already: open } = recipes.get(mine), [task] = recipe.tasks;
    if (!solo) { if (!who.children.length) paintWho(those); m.setTitle(`Un ${easier ? 'refuerzo' : 'reto'} ${about(task, recipe.title)}`); }
    const count = solo ? 1 : mine === 'those' ? those : people, stop = { kind: task.kind, label: baseOf(recipe.title), packs: (task.packIds ?? []).map((id) => packs.find((pack) => pack.id === id) ?? { id }) };
    const paintCard = (minutes) => arrives.replaceChildren(h('div.dp-llega', h('span.dp-llega__art', paradaEl(tipoDe(stop))), h('div', h('b', recipe.title), h('small', `${task.count} ${each(task)}${minutes ? ` · ${minutesText(minutes)}` : ''}`))));
    paintCard(previews.get(mine)?.minutes);
    already.hidden = !open; already.textContent = 'Ya tienen abiertos unos iguales.';
    quiet.replaceChildren(icon('ojo-off', { size: 30 }), h('p', solo ? [h('b', 'No pone para qué son. '), 'Si pregunta, verá que solo los tiene esa persona.'] : mine === 'class' ? [h('b', 'Nadie nota nada. '), `Toda la clase tiene los mismos deberes, con ${each({ ...task, count: 2 })} distintas.`] : ['No pone «refuerzo», pero si se preguntan entre ellos verán que ', h('b', 'no los tienen todos.')]));
    const label = (n) => send.setLabel('Mandar', `Para ${dueText(recipe.due.day, today())} · ${peopleText(n)}`);
    label(previews.get(mine)?.people?.length ?? count);
    send.setDisabled(false);
    if (!m.el.contains(document.activeElement) || document.activeElement === m.el) (who.querySelector('input:checked') ?? send).focus({ preventScroll: true });
    // La muestra es de adorno: si falla, se manda igual
    try { if (!previews.has(mine)) previews.set(mine, await ctx.api.post('/assignments/preview', { recipe }, { signal: ctx.signal, retries: 0 })); } catch { sample.replaceChildren(); return; }
    if (mine !== to || !m.isOpen) return;
    const shown = previews.get(mine), [first] = shown.tasks;
    paintCard(shown.minutes);
    if (shown.people?.length) label(shown.people.length);
    sample.replaceChildren(first?.ops ? h('ul.dp-ops', { aria: { label: 'Algunas' } }, first.ops.slice(0, OPS_SHOWN).map((op) => h('li', op.text))) : first?.questions ? h('ul.dp-tresq', first.questions.slice(0, QUESTIONS_SHOWN).map((q) => h('li', q.q))) : '');
  }
  async function submit() {
    if (sending) return;
    const { recipe } = recipes.get(to), chosen = to;
    sending = true; error.hidden = true;
    if (!ids.has(chosen)) ids.set(chosen, newRequestId());                            // un doble toque o una red lenta no los mandan dos veces
    try {
      const done = await ctx.api.post('/assignments', { recipe, requestId: ids.get(chosen) }, { retries: 0 });
      ctx.sfx.play('achievement');
      await m.close();
      undoBar(ctx, { strong: solo ? `Mandado a ${name}.` : chosen === 'class' ? `Mandados a ${className}.` : `Mandados a ${peopleText(recipes.get(chosen).people)}.`, rest: solo ? 'Le saldrá al entrar.' : 'Les saldrán al entrar.', done: 'Hecho. No lo ha visto nadie.',
        onUndo: () => ctx.api.post('/assignments/withdraw', { ids: done.assignments.map((one) => one.id) }) });
      onSent?.();
    } catch (e) { fail(e); } finally { sending = false; }
  }
  show();
  return m;
}
