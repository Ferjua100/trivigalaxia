// TriviGalaxia — MANDAR DEBERES · «¿Qué mandas?» y «Qué mandas» (docs/DEBERES.md §4 y §14.2): lo que se puede poner y las paradas puestas.
//
//   WhatPanel(M) → { el, refresh(minutos) }
//   openTopics(M, i|null)     hoja de una parada de preguntas: temas, contenido (§23.1), dificultad y sonido. null = poner una nueva
//
// Las paradas se ordenan arrastrando, con las flechas del teclado sobre el asa o con «Subir» y «Bajar» (salen al tocar el asa).

import { h, mount, fx } from '/js/core/dom.js';
import { Button, DifficultyIcon, IconButton, Stepper, Switch, glyph } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { paradaEl } from '/js/art/deberes.js';
import { DIFFICULTIES, gradeToDifficulty } from '/shared/constants.js';
import { ASSIGNMENTS, conceptCounts } from '/shared/assignments.js';
import { wordsText } from '/shared/ownWords.js';
import { Field, Pill, Planet, Sheet, TaskArt, TaskName, TextButton, keepFocus } from './comun.js';
import { again, availableIn, calcTask, calcText, conceptOf, countWords, countsFor, dateText, difficultiesOf, difficultyText, gradeName, isPicked, fitOwn, levelsOn, minutesText, mistakesTask, moveTask, ownLevels, packOf, questionsTask, removeTask, replaceTask, setCount, taskName, tileName, unfinished } from './estado.js';
import { openCalc } from './cuentas.js';
import { openChoose } from './elegir.js';
import { openCrossword } from './crucigrama.js';
import { openView } from './ver.js';

const questionCount = (n) => (n === 1 ? '1 pregunta' : `${n} preguntas`);

export function WhatPanel(M) {
  const el = h('div.mnd-que'), { ctx, S } = M;
  let moving = null, key = '';                                 // moving: la parada con «Subir» y «Bajar» a la vista

  /* ───────── vacía ───────── */
  const Tile = ({ art, name, sub, onClick, hard, act }) => h('button.mnd-ficha', { type: 'button', class: { 'es-cuesta': hard }, dataset: { act, k: act }, 'on:click': onClick }, h('span.mnd-ficha__art', art), h('b', name), h('small', sub));
  function empty() {
    const { start } = S, first = start.packs.slice(0, 5), more = start.packs.slice(5, 8), { can } = start;
    const trio = (more.length ? more : first.slice(0, 3)).map(Planet);
    const others = [
      can.crossword && Tile({ art: paradaEl({ tipo: 'crucigrama' }), name: 'Crucigrama', sub: 'Con tus palabras o de un mapa', act: 'crucigrama', onClick: () => openCrossword(M) }),
      can.calc && Tile({ art: paradaEl({ tipo: 'calculo', signo: '−' }), name: 'Cálculo', sub: `Lo de ${gradeName(M.grade)} o lo que elijas`, act: 'calculo', onClick: () => M.add(calcTask(start.count)) }),
      Tile({ art: paradaEl({ tipo: 'faro' }), name: 'Sus fallos', sub: 'Cada cual, los suyos', act: 'fallos', onClick: () => M.add(mistakesTask()) }),
      Tile({ art: paradaEl({ tipo: 'elegidas' }), name: 'Una a una', sub: 'Busca, mezcla o escribe', act: 'una-a-una', onClick: () => openChoose(M) }),
    ].filter(Boolean);
    return [
      h('h2', '¿Qué mandas?'), h('p.mnd-pista', 'Toca algo y queda puesto. Puedes poner varias cosas.'),
      start.draft && !S.planId ? h('button.mnd-seguir', { type: 'button', dataset: { act: 'borrador', k: 'borrador' }, 'on:click': () => M.openPlan(start.draft.id, { draft: true }) }, icon('editar', { size: 24 }), h('span', 'Sigue donde lo dejaste: ', h('b', start.draft.title || 'sin título')), glyph('next')) : null,
      h('div.mnd-fichas', first.map((p) => Tile({ art: Planet(p), name: tileName(p.name), sub: p.hard ? 'Les está costando' : p.planet, hard: p.hard, act: `pack-${p.id}`, onClick: () => M.add(questionsTask([p.id], start.count)) })),
        Tile({ art: h('span.mnd-ficha__trio', trio), name: 'Todos los temas', sub: 'Y tus paquetes', act: 'temas', onClick: () => openTopics(M, null) })),
      h('div.mnd-fichas.son-anchas', { class: `son-${others.length}` }, others),
      start.again.length || start.kept.length ? h('div.mnd-otravez', h('h3.mnd-h3', icon('recargar', { size: 22 }), 'Otra vez'),
        start.again.map((one) => h('button', { type: 'button', dataset: { k: `otra-${one.kind}-${one.id}`, act: 'otra' }, 'on:click': () => M.again({ id: one.id, classic: one.kind === 'classic', same: false }) }, h('span', one.title, h('em', ` · del ${dateText(one.day)}`)), one.count ? h('small', one.count) : null)),
        start.kept.map((one) => h('button', { type: 'button', dataset: { k: `guardado-${one.id}`, act: 'guardado' }, 'on:click': () => M.openPlan(one.id) }, icon('estrella', { size: 20 }), h('span', one.title)))) : null,
    ];
  }

  /* ───────── con algo puesto ───────── */
  function detail(task) {
    const { grade } = M, { tailored } = S.recipe;
    if (task.words) return unfinished(task) ? [icon('editar', { size: 18 }), 'Le falta algo. Sigue con él'] : wordsText(task.words, 2);
    if (task.kind === 'crossword') return task.secret ? ['Palabra secreta: ', h('strong', task.secret)] : ['Del mapa, nivel ', String(Number(task.puzzle?.split('-').at(-1) ?? 1))];
    if (task.kind === 'calc') return tailored ? `${calcText(task, grade)} · a medida` : calcText(task, grade);
    if (task.kind === 'mistakes') return task.packIds.length ? `De ${taskName({ ...task, kind: 'questions', fixed: [] }, S.start)}` : 'Los de todos los temas';
    const fixed = task.fixed.length;
    if (isPicked(task)) return fixed === 1 ? '1 elegida por ti' : `${fixed} elegidas por ti`;
    const real = tailored ? null : ownLevels(task, S.start, task.count - fixed), text = difficultyText({ ...task, count: task.count - fixed }, { grade, tailored, real });
    if (fixed) return `${fixed === 1 ? '1 elegida' : `${fixed} elegidas`} por ti y ${task.count - fixed} ${tailored ? 'a medida' : 'más'}`;
    return [tailored ? icon('cerebro', { size: 18 }) : DifficultyIcon(real ? real.indexOf(Math.max(...real)) + 1 : difficultiesOf(task, grade)[0]), text];
  }
  /** Algo apagado en el Panel: se dice en su parada, con lo que se puede hacer. */
  function trouble(task, i) {
    const what = M.trouble(task);
    return what ? h('div.mnd-tarea__mal', { role: 'alert', dataset: { aviso: 'apagado' } }, h('p', what.text), h('span', Button({ label: 'Quitar', icon: 'close', size: 'sm', variant: 'secondary', ariaLabel: `Quitar ${taskName(task, S.start)}`, dataset: { act: 'quitar-apagado', k: `mal-${i}` }, onClick: () => remove(i) }),
      what.panel ? Button({ label: 'Ir al Panel', icon: 'ajustes', size: 'sm', variant: 'secondary', dataset: { act: 'ir-al-panel', k: `panel-${i}` }, onClick: () => { S.touched = true; ctx.navigate('/panel'); } }) : null)) : null;
  }
  const remove = (i) => { moving = null; ctx.sfx.play('back'); M.set(removeTask(S.recipe, i)); (el.querySelector('.mnd-tarea__det') ?? el.querySelector('.mnd-ficha'))?.focus({ preventScroll: true }); };
  const open = (i) => { const task = S.recipe.tasks[i]; if (task.kind === 'crossword') openCrossword(M, i); else if (task.kind === 'calc') openCalc(M, i); else if (isPicked(task)) openChoose(M, i); else openTopics(M, i); };
  /** «Sus fallos»: a cuántas personas les salen los suyos y a cuántas, otras. */
  function mistakesLine(task) {
    const seen = M.seenOf(task), others = seen ? seen.people - seen.own : 0;
    if (!seen) return null;
    return h('p.mnd-pista', { dataset: { aviso: 'fallos' } }, !seen.own ? 'Aún no tienen fallos guardados: les saldrán preguntas nuevas.' : `${seen.own === 1 ? '1 tiene' : `${seen.own} tienen`} fallos que repasar.${others ? ` A ${others} ${others === 1 ? 'le' : 'les'} saldrán preguntas nuevas.` : ''}`);
  }
  function samples(task, i) {
    if (task.kind === 'mistakes') return mistakesLine(task);
    if (task.kind === 'crossword' || (task.kind === 'calc' && S.recipe.tasks.length > 2)) return null;
    const seen = M.seenOf(task), n = S.recipe.tasks.length > 1 ? 1 : 3;
    const texts = seen ? (seen.questions?.length ? seen.questions : seen.bag ?? []).slice(0, n).map((q) => q.q) : null, ops = seen?.ops?.slice(0, 3).map((op) => op.text);
    if (!seen && S.failed) return null;
    return h('div.mnd-ejs', { class: { 'es-pronto': !seen } }, (ops ?? texts ?? Array.from({ length: n }, () => '\u00a0')).map((t) => h('span', { aria: { hidden: seen ? null : 'true' } }, t)),
      task.kind === 'calc' ? null : TextButton(task.count === 1 ? 'Verla o cambiarla' : `Ver las ${task.count} o cambiar alguna`, () => openView(M, i), { icon: 'ojo', class: 'mnd-ejs__ver', dataset: { k: `ver-${i}`, act: 'ver' } }));
  }
  function move(from, to) {
    if (to < 0 || to >= S.recipe.tasks.length) { ctx.sfx.play('error'); return; }
    const name = taskName(S.recipe.tasks[from], S.start);
    if (moving !== null) moving = to;
    ctx.sfx.play('select');
    M.set(moveTask(S.recipe, from, to));
    el.querySelector(`[data-k="asa-${to}"]`)?.focus({ preventScroll: true });
    said.textContent = `${name}, parada ${to + 1} de ${S.recipe.tasks.length}`;
  }
  const said = h('p.sr-only', { aria: { live: 'polite' } });

  /** «De todo ▾»: elegir fracciones, tildes… sin tener que adivinar que está dentro de la dificultad. */
  function topicButton(task, i) {
    const pack = task.kind === 'questions' && !isPicked(task) && task.packIds.length === 1 ? S.start.packs.find((p) => p.id === task.packIds[0]) : null;
    if (!pack?.concepts?.length) return null;
    const concept = conceptOf(task, S.start);
    return h('button.mnd-tarea__det', { type: 'button', aria: { label: `De qué, en ${pack.name}: ${concept?.label ?? 'de todo'}` }, dataset: { k: `tema-${i}`, act: 'contenido' }, 'on:click': () => openTopics(M, i, { topic: true }) }, h('span', concept?.label ?? 'De todo'), glyph('down'));
  }
  function Stop(task, i) {
    const name = taskName(task, S.start), many = S.recipe.tasks.length > 1, counts = countsFor(S.recipe, i, S.start);
    const li = h('li.mnd-tarea', { class: { 'son-varias': many }, dataset: { parada: i } },
      many ? h('button.mnd-tarea__asa', { type: 'button', aria: { label: `Mover ${name}: con las flechas, arriba o abajo`, expanded: String(moving === i) }, dataset: { k: `asa-${i}`, act: 'asa' }, 'on:pointerdown': (e) => drag(e, i, li),
        'on:keydown': (e) => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); move(i, i + by); } },
        'on:click': () => { if (dragged) return; moving = moving === i ? null : i; paint(); } }, h('i'), h('i'), h('i')) : null,
      h('span.mnd-tarea__art', TaskArt(task, S.start)),
      h('div.mnd-tarea__txt', h('b', TaskName(task, S.start)), h('div.mnd-tarea__dets', topicButton(task, i), h('button.mnd-tarea__det', { type: 'button', aria: { label: `Cambiar ${name}` }, dataset: { k: `det-${i}`, act: 'detalle' }, 'on:click': () => open(i) }, h('span', detail(task)), glyph('down')))),
      counts.length ? Stepper({ value: task.count, values: counts, label: 'Cuántas', onChange: (v) => M.set(replaceTask(S.recipe, i, setCount(task, v))) }) : null,
      IconButton({ icon: 'close', label: `Quitar ${name}`, size: 'sm', round: true, variant: 'ghost', onClick: () => remove(i) }),
      many && moving === i ? h('div.mnd-mover', Button({ label: 'Subir', icon: 'up', size: 'sm', variant: 'secondary', disabled: i === 0, onClick: () => move(i, i - 1) }), Button({ label: 'Bajar', icon: 'down', size: 'sm', variant: 'secondary', disabled: i === S.recipe.tasks.length - 1, onClick: () => move(i, i + 1) })) : null,
      M.trouble(task) ? trouble(task, i) : samples(task, i));
    li.querySelector('.stepper')?.querySelectorAll('button').forEach((b, at) => { b.dataset.k = `n-${i}-${at}`; });
    return li;
  }
  /* arrastrar: la fila sigue al dedo y, al soltar, ocupa el sitio de la que tenga debajo */
  let dragged = false;
  function drag(e, i, li) {
    if (e.button) return;
    dragged = false;
    const handle = e.currentTarget, y0 = e.clientY, rows = [...el.querySelectorAll('.mnd-tarea')], mid = rows.map((row) => { const r = row.getBoundingClientRect(); return r.top + r.height / 2; });
    let to = i;
    handle.setPointerCapture(e.pointerId);
    const onMove = (ev) => {
      const by = ev.clientY - y0;
      if (!dragged && Math.abs(by) < 6) return;
      dragged = true; li.classList.add('es-arrastrada'); li.style.transform = `translateY(${by}px)`;
      to = mid.filter((y, at) => at !== i && mid[i] + by > y).length;
      rows.forEach((row, at) => row.classList.toggle('es-hueco', at === to && at !== i));
    };
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove); handle.removeEventListener('pointerup', onEnd); handle.removeEventListener('pointercancel', onEnd);
      li.style.transform = ''; li.classList.remove('es-arrastrada'); rows.forEach((row) => row.classList.remove('es-hueco'));
      if (dragged && to !== i) move(i, to); else dragged = false;      // soltarla en su sitio es un clic: con el panel táctil, el dedo resbala
      setTimeout(() => { dragged = false; }, 0);
    };
    handle.addEventListener('pointermove', onMove); handle.addEventListener('pointerup', onEnd); handle.addEventListener('pointercancel', onEnd);
  }

  function full(minutes) {
    const { tasks } = S.recipe, { can } = S.start, room = tasks.length < ASSIGNMENTS.stops;
    const Add = (name, art, act, onClick) => h('button', { type: 'button', dataset: { act: `poner-${act}`, k: `poner-${act}` }, 'on:click': onClick }, h('i', paradaEl(art)), name);
    return [
      h('h2.mnd-que__h', 'Qué mandas', h('small', { aria: { live: 'polite' } }, minutesText(minutes))),
      S.again ? againLine() : null,
      h('ol.mnd-tareas', tasks.map(Stop)),
      room ? h('div.mnd-anade', h('span', 'Poner otra'),
        Add('Preguntas', { tipo: 'preguntas', pack: S.start.packs.find((p) => !tasks.some((t) => t.packIds?.includes(p.id))) ?? S.start.packs[0] }, 'preguntas', () => openTopics(M, null)),
        can.crossword && !tasks.some((t) => t.kind === 'crossword') ? Add('Crucigrama', { tipo: 'crucigrama' }, 'crucigrama', () => openCrossword(M)) : null,
        can.calc ? Add('Cálculo', { tipo: 'calculo', signo: '−' }, 'calculo', () => M.add(calcTask(Math.min(10, S.start.count)))) : null,
        tasks.some((t) => t.kind === 'mistakes') ? null : Add('Sus fallos', { tipo: 'faro' }, 'fallos', () => M.add(mistakesTask())),
        Add('Una a una', { tipo: 'elegidas' }, 'una-a-una', () => openChoose(M))) : h('p.mnd-pista', `Ya hay ${ASSIGNMENTS.stops} paradas, que es el máximo.`),
    ];
  }
  /** «Otra vez»: de cuándo son y si las preguntas salen nuevas o las mismas (§12.4). */
  function againLine() {
    const { same, day } = S.again;
    return h('div.mnd-deotra', { role: 'group', aria: { label: 'Preguntas' } }, h('span', day ? `Los del ${dateText(day)}. Preguntas:` : 'Preguntas:'),
      Pill({ label: 'nuevas', on: !same, k: 'nuevas', onClick: () => same && M.again({ ...S.again, same: false }) }), Pill({ label: 'las mismas', on: same, k: 'mismas', onClick: () => !same && M.again({ ...S.again, same: true }) }));
  }

  let last = 0;
  function paint(minutes = last) {
    last = minutes;
    const had = key.startsWith('llena');
    keepFocus(el, () => mount(el, S.recipe.tasks.length ? full(minutes) : empty(), said), S.recipe.tasks.length ? '.mnd-tarea__det' : '.mnd-ficha');
    if (S.recipe.tasks.length && !had) fx.settle?.(el);
  }
  return {
    el,
    refresh(minutes) {
      // Se repinta solo si cambia algo de aquí: elegir la fecha o la nota no hace parpadear las paradas.
      const { recipe } = S, next = `${recipe.tasks.length ? 'llena' : 'vacia'}|${JSON.stringify([recipe.tasks, recipe.tailored, minutes, S.again, recipe.tasks.map((t) => !!M.seenOf(t)), recipe.tasks.map((t) => M.trouble(t)?.text ?? null), !!S.failed, S.planId && !recipe.tasks.length])}`;
      if (next === key) return;
      if (!recipe.tasks.length) moving = null;
      paint(minutes); key = next;
    },
  };
}

/* ───────── temas, contenido y dificultad ───────── */
export function openTopics(M, i, { topic = false } = {}) {
  const { S, ctx } = M, { start } = S, isNew = i === null, before = isNew ? null : S.recipe.tasks[i], mistakes = before?.kind === 'mistakes';
  let task = before ?? questionsTask([], start.count);
  // Los apagados y los de otros docentes solo salen si ya venían puestos: así se pueden quitar
  const extra = (before?.packIds ?? []).filter((id) => ![...start.packs, ...start.ownPacks].some((p) => p.id === id)).map((id) => packOf(start, id)).filter(Boolean);
  const host = h('div.mnd-temas'), usual = gradeToDifficulty(M.grade);
  const change = (patch) => {
    task = again(task, patch);
    if (task.concept) {                                          // un contenido corto deja solo 5
      const counts = conceptCounts(availableIn(conceptOf(task, start), difficultiesOf(task, M.grade)));
      if (!counts.length) task = { ...task, concept: null }; else if (!counts.includes(task.count)) task = { ...task, count: counts.at(-1) < task.count ? counts.at(-1) : counts[0] };
    }
    task = fitOwn(task, start);                                  // y un paquete propio, hasta donde llegue
    ctx.sfx.play('select'); keepFocus(host, paint);
  };
  const toggle = (id) => { const on = task.packIds.includes(id); change({ packIds: on ? task.packIds.filter((one) => one !== id) : [...task.packIds, id], concept: null }); };
  const Topic = (p) => Pill({ label: p.planet ? [p.name, h('small', ` ${p.planet}`)] : p.name, on: task.packIds.includes(p.id), k: `tema-${p.id}`, art: h('i', Planet(p)), dataset: { act: `tema-${p.id}` }, onClick: () => toggle(p.id) });
  function difficulty() {
    if (mistakes) return null;
    if (S.recipe.tailored) return Field('trofeo', 'Dificultad', h('p.mnd-pista', 'A medida: a cada cual, la suya. Si apagas «A medida», aquí eliges una para toda la clase.'));
    const chosen = difficultiesOf(task, M.grade), real = ownLevels(task, start);
    return Field('trofeo', 'Dificultad', h('div.mnd-chapas', [1, 2, 3, 4].filter((d) => levelsOn(start).includes(d) || chosen.includes(d)).map((d) => Pill({ label: d === usual ? `${DIFFICULTIES[d].name} · la de ${gradeName(M.grade)}` : DIFFICULTIES[d].name, on: chosen.includes(d), k: `d-${d}`, art: DifficultyIcon(d), onClick: () => {
      const next = chosen.includes(d) ? chosen.filter((one) => one !== d) : [...chosen, d].sort();
      if (!next.length || next.length > 3) { ctx.sfx.play('error'); return; }
      change({ difficulty: next.length === 1 && next[0] === usual ? null : next });
    } }))), h('p.mnd-pista', real ? `De la dificultad de ${gradeName(M.grade)} no hay bastantes: saldrán ${countWords(real)}.` : chosen.length > 1 ? `Saldrán ${difficultyText(task, { grade: M.grade, tailored: false })}.` : 'Puedes poner varias: salen por igual.'));
  }
  function concepts() {
    const pack = task.packIds.length === 1 ? start.packs.find((p) => p.id === task.packIds[0]) : null, all = (pack?.concepts ?? []).map((c) => ({ ...c, counts: conceptCounts(availableIn(c, difficultiesOf(task, M.grade))) })).filter((c) => c.counts.length);
    if (mistakes || !all.length) return null;
    return Field('buscar', [`De qué, en ${pack.name}`, pack.planet && (isNew || before.packIds.join() !== pack.id) ? [' ', h('small.mnd-planeta', pack.planet)] : null], h('div.mnd-chapas', Pill({ label: 'De todo', on: !task.concept, k: 'c-todo', onClick: () => change({ concept: null }) }),
      all.map((c) => Pill({ label: c.counts.length === 1 ? `${c.label} · ${c.counts[0]}` : c.label, on: task.concept === c.id, k: `c-${c.id}`, dataset: { act: `contenido-${c.id}` }, onClick: () => change({ concept: c.id }) }))),
      all.some((c) => c.counts.length === 1) ? h('p.mnd-pista', 'De los que llevan un 5 solo salen 5 preguntas.') : null);
  }
  function paint() {
    const topics = Field('planeta', mistakes ? 'Fallos de…' : 'Temas', mistakes ? h('div.mnd-chapas', Pill({ label: 'Todos los temas', on: !task.packIds.length, k: 'tema-todos', onClick: () => change({ packIds: [] }) })) : null, h('div.mnd-chapas.son-temas', [...start.packs, ...extra].map(Topic)),
      start.ownPacks.length ? [h('h4.mnd-h4', 'Tus paquetes'), h('div.mnd-chapas.son-temas', start.ownPacks.map(Topic))] : null);
    mount(host, isNew || mistakes ? [topics, concepts(), task.packIds.length ? difficulty() : null] : topic ? [concepts(), difficulty(), topics] : [difficulty(), concepts(), topics],
      !mistakes && start.can.sounds ? Switch({ checked: task.sounds, label: 'Con sonido', sub: 'También preguntas de escuchar.', onChange: (on) => { task = again(task, { sounds: on }); } }) : null);
    if (button) { const n = task.packIds.length; button.setDisabled(!n); button.querySelector('.btn__sub').textContent = n ? questionCount(task.count) : 'Elige un tema'; }
  }
  const button = isNew ? Button({ label: 'Poner', sub: 'Elige un tema', icon: 'check', block: true, disabled: true, dataset: { act: 'poner' }, onClick: () => { const put = task; sheet.close(); M.add(put); } }) : null;
  paint();
  const sheet = Sheet({ title: isNew ? 'Preguntas de…' : mistakes ? 'Sus fallos' : TaskName(before, start), content: [mistakes ? h('p.mnd-pista', 'Cada cual repasa las suyas. A quien le falten, se le completan con otras de su nivel. El alumno lee «Repaso».') : null, host], doneButton: button,
    onClose: () => {
      if (isNew || task === before) return;
      if (!mistakes && !task.packIds.length) task = { ...task, packIds: before.packIds, concept: before.concept };
      const at = S.recipe.tasks.indexOf(before), live = at < 0 ? S.recipe.tasks[i] : before;
      if (live) M.set(replaceTask(S.recipe, at < 0 ? i : at, task));
    } });
}
