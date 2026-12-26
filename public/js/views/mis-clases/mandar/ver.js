// TriviGalaxia — MANDAR DEBERES · «Las 10 de Matemáticas»: verlas con su respuesta y cambiar las que no convenzan (docs/DEBERES.md §14.3).
//
//   openView(M, i)              la pantalla de la parada `i`
//   QuestionText(q, hijos)      el enunciado con su dibujo y la respuesta buena, para cualquier tipo de pregunta
//   openTry(ctx, q)             «Verla»: la pregunta con las piezas de la partida; se puede contestar
//
// Cambiar una = la vista previa sin ella (`exclude`): el servidor completa y la nueva entra en el mismo hueco, sin mover las demás.

import { h, mount } from '/js/core/dom.js';
import { AnswerGrid, Button, DifficultyIcon, FormatBoard, QuestionCard, Skeleton, TrueFalse, glyph, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { isNewFormat } from '/shared/formats.js';
import { withPicture } from '/js/views/clase/dibujo.js';
import * as play from '/js/views/paquetes/jugable.js';      // con «* as»: una pestaña de la versión publicada tiene este módulo sin lo nuevo (docs/CLIENT.md §4.10 quater)
import { Bottom, SubScreen, TextButton, keepFocus } from './comun.js';
import { refill, replaceTask, taskName } from './estado.js';

const { playable } = play, shown = play.shown ?? ((q) => q), rightText = play.rightText ?? ((q) => String(q.options?.[q.correct]?.text ?? q.options?.[q.correct] ?? q.answer ?? ''));

export const rightOf = (q) => rightText(q.t === 'tap' ? { ...q, mapView: q.map } : q);
export const QuestionText = (q, ...more) => withPicture(h('div', h('p', q.q), q.t === 'match' || q.t === 'order' ? null : h('span.mnd-buena', glyph('check'), rightOf(q)),
  q.t === 'order' ? h('span.mnd-buena', q.items.map((one) => one.text).join(' → ')) : q.t === 'match' ? h('span.mnd-buena', q.left.map((one, i) => `${one.text} – ${q.right[i].text}`).join(' · ')) : null, q.sound ? h('small.mnd-suena', icon('altavoz-voz', { size: 18 }), 'Se escucha') : null, more), shown({ ...q, mapView: q.map, correct: q.correct }), { size: 'sm' });

const Act = (iconName, label, onClick, o = {}) => h('button.mnd-acc', { type: 'button', class: o.class, aria: { label: o.aria }, dataset: { k: o.k, act: o.act }, 'on:click': onClick }, icon(iconName, { size: 22 }), h('span', label));

/** «Verla como la verán», contestable y sin contar para nada. */
export function openTry(ctx, question) {
  const host = h('div.mnd-prueba');
  const close = Button({ label: 'Cerrar', variant: 'secondary', onClick: () => m.close() }), again = Button({ label: 'Otra vez', icon: 'recargar', variant: 'secondary', onClick: () => paint() });
  function paint() {
    const q = playable({ ...question, mapView: question.map });
    const card = QuestionCard({ text: q.q, image: q.image, category: question.packName, sound: q.sound, soundId: q.id, onSpeak: () => (isNewFormat(q.t) ? ctx.tts.speakFormat(q, { force: true }) : ctx.tts.speakQuestion(q.q, q.options ?? ['Verdadero', 'Falso'], { force: true, pictures: !!q.optionImages })) });
    let answers = null;
    const done = (chosen) => {
      const { ok, near } = q.judge(chosen);
      answers.lock?.(); answers.reveal({ correct: q.correct, chosen, ok, near, texts: q.texts }); ctx.sfx.play(ok ? 'correct' : 'wrong');
      if (q.explanation) card.showExplanation(q.explanation, { correct: ok, say: q.say });
      again.focus({ preventScroll: true });                       // lo tocado se apaga: sin esto, el teclado se queda fuera y Escape no cierra
    };
    if (q.t === 'truefalse') answers = TrueFalse({ onSelect: done });
    else if (isNewFormat(q.t)) { answers = FormatBoard({ onSelect: done }); answers.setQuestion(q); } else { answers = AnswerGrid({ onSelect: done }); answers.setOptions(q.options, { images: q.optionImages }); }
    mount(host, card, h('div.partida-answers', answers), answers.actions ?? null);
  }
  paint();
  const m = openModal({ title: 'Así la verán', size: 'xl', class: 'mnd-prueba-caja', content: host, actions: [again, close], onClose: () => ctx.tts.cancel?.() });
}

export function openView(M, i) {
  const { S, ctx } = M;
  let busy = false, note = null;                       // note: { id de la nueva, text, undo }
  const list = h('div'), task = () => S.recipe.tasks[i], seen = () => M.seenOf(task());
  const name = taskName(task(), S.start), title = task().count === 1 ? `La de ${name}` : `Las ${task().count} de ${name}`;
  const all = Button({ label: 'Cambiar todas', icon: 'recargar', variant: 'secondary', dataset: { act: 'cambiar-todas', k: 'todas' }, onClick: () => change(seen().questions.map((q) => q.id).filter((id) => !task().fixed.includes(id)), {}) });
  const screen = SubScreen({ title, subtitle: 'Ya están elegidas. Cambia las que quieras.', back: () => M.back(), actions: all, class: 'mnd-ver' }, list, Bottom(Button({ label: 'Listo', icon: 'check', size: 'lg', block: true, dataset: { act: 'listo' }, onClick: () => M.back() })));

  /** Cambia esas por otras. Si no quedan más, todo sigue como estaba. @returns {Promise<string[]|null>} los ids nuevos */
  async function change(ids, { quiet = false } = {}) {
    if (busy || !ids.length) return null;
    busy = true; list.classList.add('es-pensando');
    const before = task(), had = seen(), gone = new Set(ids), order = had.questions.map((q) => q.id), excluded = new Set(S.excluded);
    S.recipe = replaceTask(S.recipe, i, { ...before, fixed: before.fixed.filter((id) => !gone.has(id)), pool: (before.pool ?? order).filter((id) => !gone.has(id)) });
    S.touched = true;
    try {
      const data = await M.preview({ exclude: ids });
      if (!data) return null;
      const now = task(), got = seen(), next = refill(order, got.questions.map((q) => q.id)), byId = new Map(got.questions.map((q) => [q.id, q]));
      const sorted = { ...now, pool: now.pool && !S.recipe.tailored ? refill(before.pool ?? order, now.pool) : now.pool };
      S.recipe = replaceTask(S.recipe, i, sorted); S.seen.set(sorted, { ...got, questions: next.map((id) => byId.get(id)).filter(Boolean) });
      M.set(S.recipe, { preview: false });
      if (!quiet) { note = null; ctx.sfx.play('select'); }
      return next.filter((id) => !order.includes(id));
    } catch (e) {
      S.recipe = replaceTask(S.recipe, i, before); S.seen.set(before, had); S.excluded = excluded; S.failed = null; S.warnings = [];
      ctx.sfx.play('error');
      toast.info(e.details?.reason === 'not_enough_questions' ? 'No quedan más de este tema con esa dificultad.' : ctx.api.messageOf(e), { id: 'mnd-no-quedan' });
      return null;
    } finally { busy = false; list.classList.remove('es-pensando'); paint(); }
  }
  /** «No lo hemos dado»: entra otra y la vieja deja de salir en esa clase, también en bolsas y programados. */
  async function notYet(q) {
    const groupId = S.start.group.id, before = { task: task(), seen: seen(), excluded: new Set(S.excluded) };
    try { await ctx.api.put('/assignments/not-yet', { groupId, ids: [q.id], on: true }); } catch (e) { M.failed(e); return; }
    const added = await change([q.id], { quiet: true });
    if (!added?.length) { ctx.api.put('/assignments/not-yet', { groupId, ids: [q.id], on: false }).catch(() => {}); return; }
    note = { id: added[0], text: `Esta es nueva. La otra, «${q.q}», ya no saldrá en ${S.start.group.name}. `, async undo() {
      try { await ctx.api.put('/assignments/not-yet', { groupId, ids: [q.id], on: false }); } catch (e) { M.failed(e); return; }
      note = null; S.excluded = before.excluded; S.recipe = replaceTask(S.recipe, i, before.task); S.seen.set(before.task, before.seen); M.set(S.recipe, { preview: false }); paint();
      list.querySelector(`[data-k="dado-${CSS.escape(q.id)}"]`)?.focus({ preventScroll: true });
    } };
    paint();
    list.querySelector('.es-nueva .mnd-enlace')?.focus({ preventScroll: true });
  }
  const Card = (q, n) => h('li', { class: { 'es-nueva': note?.id === q.id }, dataset: { id: q.id } }, h('i', String(n + 1)),
    QuestionText(q, note?.id === q.id ? h('small', note.text, TextButton('Deshacer', note.undo, { dataset: { k: 'deshacer' } })) : null),
    h('footer', Act('recargar', 'Cambiar', () => change([q.id]), { k: `cambiar-${n}`, act: 'cambiar', aria: `Cambiar la ${n + 1}` }),
      Act('candado', 'No lo hemos dado', () => notYet(q), { class: 'es-dado', k: `dado-${q.id}`, act: 'no-dado' }),
      Act('ojo', 'Verla', () => openTry(ctx, q), { k: `verla-${n}`, act: 'verla', aria: `Ver la ${n + 1} como la verán` })));
  function paint() {
    const now = seen();
    all.setDisabled(!now || busy);
    if (!now) { mount(list, h('ol.mnd-diez', Array.from({ length: 6 }, () => h('li.es-pronto', Skeleton({ height: '6.5rem' }))))); return; }
    const { tailored } = S.recipe, { questions, bag } = now;
    keepFocus(list, () => mount(list,
      tailored ? h('p.mnd-pista', questions.length ? `Estas ${questions.length} son iguales para toda la clase. Las demás salen de las de abajo, a cada cual las suyas.` : 'A cada cual le tocan las suyas, de entre estas.') : null,
      questions.length ? h('ol.mnd-diez', questions.map(Card)) : null,
      tailored && bag?.length ? [h('h3.mnd-h3', `De aquí salen las demás: ${bag.length}`), h('ul.mnd-diez.son-bolsa', bag.map((q) => h('li', h('i', DifficultyIcon(q.d)), QuestionText(q), h('footer', Act('candado', 'No lo hemos dado', () => notYetBag(q), { class: 'es-dado', k: `bolsa-${q.id}` }), Act('ojo', 'Verla', () => openTry(ctx, q), { k: `bver-${q.id}` })))))] : null));
  }
  async function notYetBag(q) {
    try { await ctx.api.put('/assignments/not-yet', { groupId: S.start.group.id, ids: [q.id], on: true }); await M.preview({ exclude: [q.id] }); toast.info(`Ya no saldrá en ${S.start.group.name}. La recuperas en Ajustes.`, { id: 'mnd-no-dado' }); } catch (e) { M.failed(e); }
    paint();
  }
  paint();
  M.open(screen);
  if (!seen()) M.preview().then(paint, (e) => { M.back(); M.failed(e); });
}
