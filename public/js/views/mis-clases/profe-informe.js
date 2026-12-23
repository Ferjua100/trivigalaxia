// TriviGalaxia — MIS CLASES · PROFE · #/mis-clases/:id/deberes/:hid: resultados de unos deberes
// (GET /api/groups/homework/:id). Por alumno y por pregunta (?ver=preguntas), CSV, cambiar, cerrar o reabrir y borrar.

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, mount, fx, plural, useCss } from '/js/core/dom.js';
import { DIFFICULTIES, GROUPS } from '/shared/constants.js';
import { Button, Chip, EmptyState, ProgressBar, ScreenHeader, Segmented, Skeleton, SkeletonRows, StatTile, Switch, Tabs, TextField, confirmDialog, glyph, openModal, toast, withThumb } from '/js/ui/index.js';
import { SoundLine } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver core/stale.js
import { icon } from '/js/art/index.js';
import { questionLines } from '/js/views/clase/lineas.js';
import { DateField, PackStack, PctPill, StudentAvatar, StudentName, WEAK, actionFailed, classExit, csvButton, dayLong, dayOf, dayText, failBox, nameOf, pct } from './profe-comun.js';
import { homeworkState } from './profe-clase.js';
import { statusChip } from './profe-ficha.js';

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const byName = (a, b) => collator.compare(nameOf(a), nameOf(b));
const WATCH_MS = 15_000;                     // cada cuánto se mira si alguien ha avanzado
const TODO = { pending: 0, started: 1, done: 2 };
const SORTS = {
  todo: { label: 'Los que faltan', compare: (a, b) => TODO[a.status] - TODO[b.status] || byName(a, b) },
  low: { label: 'Nota más baja', compare: (a, b) => (a.bestPct ?? 101) - (b.bestPct ?? 101) || byName(a, b) },
  name: { label: 'Por nombre', compare: byName },
};

export async function HomeworkReportView(ctx) {
  const { id, hid } = ctx.params, classUrl = `/mis-clases/${id}`, url = `/groups/homework/${hid}`, exit = classExit(ctx, classUrl);
  await useCss('/css/views/clase.css');                  // formas y colores de las respuestas
  let hw = null, results = [], questions = [], sort = 'name', order = 'order';

  const header = ScreenHeader({ title: 'Deberes', icon: 'misiones', back: classUrl, backLabel: 'Volver a la clase' });
  const top = h('div.mcp-report__top', Skeleton({ variant: 'card', height: '4rem' }), h('div.mcp-tiles', [0, 1, 2, 3].map(() => Skeleton({ variant: 'card', height: '5rem' }))));
  const tabsHost = h('div', SkeletonRows({ rows: 5 }));
  const el = h('section.view--wide.mcp.mcp-report', header, top, tabsHost);

  /* ---------- cabecera: estado, acciones y cifras ---------- */
  function paintTop() {
    header.setTitle(hw.title);
    header.setSubtitle([hw.packs.length > 3 ? plural(hw.packs.length, 'tema', 'temas') : hw.packs.map((p) => p.name).join(', '), `${hw.questionCount} preguntas`, DIFFICULTIES[hw.difficulty].name, ...(hw.withSounds ? ['Con sonido'] : [])].join(' · '));
    header.querySelector('.screen-head__icon').replaceChildren(PackStack(hw.packs.slice(0, 1)));
    ctx.setTitle(hw.title);
    const pending = hw.memberCount - hw.doneCount - hw.openCount;
    mount(top,
      h('div.mcp-report__bar',
        h('div.mcp-report__state', homeworkState(hw).chip, h('span', `${hw.overdue ? 'Eran para el' : 'Para el'} ${dayLong(hw.dueDay)}`), h('span.mcp-report__repeat', icon('recargar', { size: 18 }), hw.repeatable ? 'Se pueden repetir' : 'Un solo intento')),
        h('div.mcp-report__actions',
          Button({ label: 'Cambiar fecha', icon: 'calendario', size: 'sm', variant: 'secondary', dataset: { act: 'cambiar' }, onClick: edit }),
          Button({ label: hw.closed ? 'Reabrir' : 'Cerrar', icon: hw.closed ? 'candado-abierto' : 'candado', size: 'sm', variant: 'secondary', dataset: { act: 'cerrar' }, onClick: toggleClosed }),
          csvButton(`/api${url}/csv`),
          Button({ label: 'Borrar', icon: 'borrar', size: 'sm', variant: 'ghost', dataset: { act: 'borrar' }, onClick: remove }))),
      h('div.mcp-tiles',
        StatTile({ icon: 'check', value: `${hw.doneCount} de ${hw.memberCount}`, label: hw.doneCount === 1 ? 'los ha hecho' : 'los han hecho', tone: 'ok' }),
        StatTile({ icon: 'pausa', value: hw.openCount, label: 'a medias', tone: 'info' }),
        StatTile({ icon: 'reloj', value: pending, label: 'sin empezar', tone: 'accent' }),
        StatTile({ icon: 'estrella', value: pct(hw.avgBestPct), label: 'nota media', tone: 'xp' })));
  }

  async function change(patch, done) {
    hw = (await ctx.api.patch(url, patch)).homework;
    paintTop();
    toast.success(done, { icon: 'misiones', id: 'mcp-deberes' });
  }
  async function toggleClosed() {
    if (!hw.closed && !await confirmDialog({ title: '¿Cerrar estos deberes?', message: 'Ya no se podrán empezar ni repetir. Los resultados se quedan aquí y puedes reabrirlos cuando quieras.', confirmLabel: 'Cerrar', cancelLabel: 'Cancelar' })) return;
    await change({ closed: !hw.closed }, hw.closed ? 'Deberes reabiertos.' : 'Deberes cerrados.').catch((e) => actionFailed(ctx, e));
    top.querySelector('[data-act="cerrar"]').focus({ preventScroll: true });
  }
  async function remove() {
    const ok = await confirmDialog({ title: '¿Borrar estos deberes?', message: `«${hw.title}» y sus resultados se borrarán para siempre. Los alumnos conservan lo que ganaron. Si solo quieres que no se hagan más, ciérralos.`, confirmLabel: 'Borrar', cancelLabel: 'Cancelar', danger: true });
    if (!ok) return;
    try {
      await ctx.api.del(url);
      toast.success('Deberes borrados.', { icon: 'borrar', id: 'mcp-deberes' });
      exit();
    } catch (e) { actionFailed(ctx, e); }
  }
  function edit() {
    const due = DateField({ value: hw.dueDay });
    const title = TextField({ label: 'Título', value: hw.title, maxLength: GROUPS.homeworkTitleMax, icon: 'editar', onEnter: () => ok.press() });
    const repeat = Switch({ checked: hw.repeatable, label: 'Se pueden repetir', sub: 'Cuenta la mejor nota.' });
    const ok = Button({ label: 'Guardar', icon: 'check', dataset: { act: 'guardar' }, onClick: save });
    const dialog = openModal({ title: 'Cambiar los deberes', align: 'left', class: 'mcp-dialog', content: [due, title, repeat], actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => dialog.close() }), ok] });
    async function save() {
      const name = title.value.trim().replace(/\s+/g, ' ');
      if (!name) { title.setError('Ponles un título.'); title.focus(); return; }
      if (!due.value) { due.setError('Elige la fecha de entrega.'); return; }
      const late = due.value !== hw.dueDay;
      try {
        await change({ title: name, dueDay: due.value, repeatable: repeat.checked }, 'Cambios guardados.');
        dialog.close();
        if (late) load();                                // con otra fecha cambia quién llegó fuera de plazo
      } catch (e) {
        if (e.details?.field === 'dueDay') due.setError(e.message); else if (e.details?.field === 'title') { title.setError(e.message); title.focus(); } else actionFailed(ctx, e);
      }
    }
  }

  /* ---------- por alumno ---------- */
  const studentList = h('ol.mcp-results', { aria: { label: 'Resultados por alumno' } });
  function resultRow(r) {
    const done = r.status === 'done';
    const fact = (label, node) => h('span.mcp-result__fact', h('span', label), node);
    return h('li.mcp-result', { class: `is-${r.status}`, dataset: { id: r.userId } },
      h('a.mcp-result__who', { href: `#/mis-clases/${id}?alumno=${r.userId}`, aria: { label: `Ficha de ${nameOf(r)}` }, dataset: { focusKey: `resultado-${r.userId}` } }, StudentAvatar(r), StudentName(r)),
      h('span.mcp-result__state', statusChip(r.status), r.late ? Chip({ icon: 'reloj', label: 'Fuera de plazo' }) : null),
      done ? h('span.mcp-result__facts',
        fact('Mejor nota', h('span', PctPill(r.bestPct), h('small', `${r.correct}\u00a0de\u00a0${r.total}`))),
        fact('Primer intento', h('b.t-num', pct(r.firstPct))),
        fact('Intentos', h('b.t-num', String(r.attempts))),
        fact('Entregado', h('b', dayText(dayOf(r.finishedAt)))))
        : h('span.mcp-result__facts', r.status === 'started' ? h('span.mcp-result__half', h('span', `Lleva ${r.answered} de ${r.total}`), ProgressBar({ value: r.answered / r.total, color: 'info', size: 'sm', shine: false, ariaLabel: `Lleva ${r.answered} de ${r.total} preguntas` })) : h('span.mcp-none', 'Todavía no ha empezado')));
  }
  const paintStudents = () => mount(studentList, [...results].sort(SORTS[sort].compare).map(resultRow));
  function studentsTab() {
    if (!results.length) return EmptyState({ kind: 'amigos', size: 170, title: 'Aún no le tocan a nadie', text: 'Quien entre en la clase antes de la fecha de entrega los tendrá.', action: Button({ label: 'Ver el código de la clase', icon: 'sala', variant: 'secondary', href: `#${classUrl}` }) });
    paintStudents();
    return h('div.mcp-tab', h('div.mcp-tools', h('p.mcp-note', icon('info', { size: 20 }), h('span', 'Si repiten, cuenta la mejor nota.')), Segmented({ size: 'sm', label: 'Orden de los alumnos', value: sort, options: Object.entries(SORTS).map(([value, s]) => ({ value, label: s.label })), onChange: (v) => { sort = v; paintStudents(); } })), studentList);
  }

  /* ---------- por pregunta ---------- */
  const questionList = h('ol.mcp-qs', { aria: { label: 'Resultados por pregunta' } });
  function questionRow({ q, i }) {
    const { caption, lines } = questionLines(q);
    return h('li.mcp-q', { class: { 'is-low': q.answers && q.correctPct < WEAK } },
      h('div.mcp-q__head', h('span.mcp-q__n', String(i + 1)), withThumb(h('p.mcp-q__text', q.q), q.image), PctPill(q.correctPct)),
      SoundLine(q),
      caption ? h('p.mcp-q__caption', caption) : null,
      h('ul.mcp-q__votes', lines.map(({ mark, body, good, tag, n }) => h('li', { class: { 'is-right': good } },
        mark, h('span.mcp-q__opt', body, tag ? h('span.mcp-q__ok', glyph('check'), h('span', tag)) : null),
        h('span.mcp-q__bar', { aria: { hidden: 'true' } }, h('i', { style: { '--w': q.answers ? (n / q.answers).toFixed(3) : 0 } })),
        h('span.mcp-q__votes-n', h('b.t-num', { aria: { hidden: 'true' } }, String(n)), h('span.sr-only', caption ? plural(n, 'acierto', 'aciertos') : plural(n, 'respuesta', 'respuestas')))))),
      h('p.mcp-q__more', h('span', q.answers ? `Aciertos: ${q.correct} de ${plural(q.answers, 'alumno', 'alumnos')}` : 'Nadie la ha contestado todavía'), h('span.mcp-q__pack', q.packName)));
  }
  const paintQuestions = () => {
    const rows = questions.map((q, i) => ({ q, i }));
    if (order === 'hard') rows.sort((a, b) => (a.q.correctPct ?? 101) - (b.q.correctPct ?? 101) || a.i - b.i);
    mount(questionList, rows.map(questionRow));
  };
  function questionsTab() {
    paintQuestions();
    return h('div.mcp-tab', h('div.mcp-tools', h('p.mcp-note', icon('info', { size: 20 }), h('span', 'Lo que contestó cada alumno en su primer intento.')), Segmented({ size: 'sm', label: 'Orden de las preguntas', value: order, options: [{ value: 'order', label: 'En orden' }, { value: 'hard', label: 'Más falladas primero' }], onChange: (v) => { order = v; paintQuestions(); } })), questionList);
  }

  function paint() {
    const current = tabsHost.querySelector('.tabs')?.value ?? (ctx.query.ver === 'preguntas' ? 'preguntas' : 'alumnos');
    paintTop();
    mount(tabsHost, Tabs({
      label: 'Resultados', class: 'mcp-tabs', value: current,
      tabs: [{ id: 'alumnos', label: 'Por alumno', icon: 'amigos', content: studentsTab }, { id: 'preguntas', label: 'Por pregunta', icon: 'ayuda', content: questionsTab }],
      onChange: (tab) => history.replaceState(history.state, '', `#${classUrl}/deberes/${hid}${tab === 'preguntas' ? '?ver=preguntas' : ''}`),
    }));
  }

  /** Con el informe abierto mientras los hacen, se pone al día solo (sin mover el foco ni nada si no hay cambios). */
  let painted = '';
  async function refresh() {
    if (!painted || document.hidden || document.querySelector('.modal')) return;
    const data = await ctx.api.get(url, { signal: ctx.signal, retries: 0 }).catch(() => null), json = JSON.stringify(data);
    if (!data || json === painted || document.querySelector('.modal')) return;
    const wasEmpty = !results.length, { focusKey, act } = el.contains(document.activeElement) ? document.activeElement.dataset : {};
    ({ homework: hw, results, questions } = data);
    painted = json;
    if (wasEmpty) paint(); else { paintTop(); paintStudents(); paintQuestions(); }
    if (focusKey || act) el.querySelector(focusKey ? `[data-focus-key="${focusKey}"]` : `[data-act="${act}"]`)?.focus({ preventScroll: true });
  }

  async function load() {
    try {
      const data = await ctx.api.get(url, { signal: ctx.signal });
      ({ homework: hw, results, questions } = data);
      painted = JSON.stringify(data);
      const first = !tabsHost.querySelector('.tabs');
      paint();
      if (first) fx.stagger([top, tabsHost], { step: 60 });
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (hw) { actionFailed(ctx, e); return; }
      mount(top, failBox(ctx, e, () => { mount(top, SkeletonRows({ rows: 3 })); return load(); }, { gone: 'Estos deberes ya no están' }));
      mount(tabsHost);
    }
  }

  load();
  ctx.interval(refresh, WATCH_MS);
  ctx.on(document, 'visibilitychange', refresh);
  ctx.keys({ Escape: () => ctx.back(classUrl) });
  fx.stagger([header, top, tabsHost], { step: 60 });
  return { el };
}
