// TriviGalaxia — MIS CLASES · DOCENTE · #/mis-clases/:id/deberes/nuevo: mandar deberes (docs/DEBERES.md §2 y §14.2).
//
// La pantalla nace con todo puesto (GET /assignments/start): se toca un tema y se manda. Tres toques desde Inicio.
//
//   ?borrador=5            seguir uno a medias (o uno retirado o deshecho; &hecho=1|2 dice que se acaba de deshacer)
//   ?otra=32 · ?clasico=12 «Otra vez», de uno nuevo o de uno de antes
//   ?guardado=6            uno de «Los que guardas»
//   ?refuerzo=31&de=calc:resta-llevando (&tipo=challenge · &para=those)   lo que propone la pantalla de resultados
//   ?cambiar=31            unos ya mandados
//   ?programado=7 (&solo=1: cambiar solo los próximos)
//   ?planeta=mates         con un tema ya puesto (enlaces de «Seguimiento»)
//
// Lo que se manda es una receta (Recipe, §6): vive en `S.recipe` y no se cambia nunca en el sitio. M.set(receta) la cambia, repinta y pide la
// vista previa; de ella salen las tres preguntas que se ven, los avisos y quién lleva qué. Mandar NO espera a la vista previa: si no ha llegado,
// elige el servidor. Las piezas están en ./mandar/ y todo lo que se piensa sin pantalla, en ./mandar/estado.js.

import { h, mount, fx, useCss } from '/js/core/dom.js';
import { Button, EmptyState, ScreenHeader, Skeleton, glyph, toast } from '/js/ui/index.js';
import { escenaEl } from '/js/art/deberes.js';
import { ASSIGNMENTS } from '/shared/assignments.js';
import { actionFailed, failBox } from './profe-comun.js';
import { CheckRow, Sheet, artOf, hideSent, keepFocus, sendArt, sent } from './mandar/comun.js';
import { addTask, keepsDraft, minutesFor, minutesText, newRequestId, oneWarning, peopleText, planBody, questionsTask, sendButton, sentText, setCount, troubleOf, unfinished, untilJune, dueText, freshRecipe } from './mandar/estado.js';
import { WhatPanel } from './mandar/paradas.js';
import { WhoField } from './mandar/quien.js';
import { WhenField } from './mandar/cuando.js';
import { TailorBox } from './mandar/medida.js';
import { openOptions, optionsText } from './mandar/opciones.js';

const PREVIEW_MS = 260, DRAFT_MS = 1500;

export async function SendView(ctx) {
  await Promise.all([useCss('/css/views/mandar.css'), useCss('/css/nota.css')]);
  hideSent();
  const id = Number(ctx.params.id), classUrl = `/mis-clases/${id}`, q = ctx.query;
  const cameFromClass = ctx.direction === 'forward' && ctx.store.get('route')?.path === classUrl;
  const el = h('section.view--wide.mnd');
  const S = {
    start: null, recipe: null, schedule: null,            // schedule: null = ahora · { repeat, days, at, weekday, untilDay }
    seen: new Map(), people: null, warnings: [], letters: null, serverMinutes: null, stale: false, failed: null,
    touched: false, hidden: new Set(), planId: null, planOwn: false, requestId: newRequestId(),
    excluded: new Set(),                                  // las que se han cambiado: no vuelven a salir en estos
    again: null,                                          // «Otra vez»: { id, classic, same }
    rest: null,                                           // «los demás» de una tanda: { batchId, userIds }
    thenRest: false, editing: null, onlyNext: false, sending: false, gone: false,
  };
  let sub = null, parts = null, previewTimer = 0, previewCtl = null, draftTimer = 0, draftJob = Promise.resolve();

  /* ───────── lo que ven las piezas ───────── */
  const M = {
    ctx, S, id,
    get start() { return S.start; }, get recipe() { return S.recipe; }, get grade() { return S.start.group.grade; },
    /**
     * Cambia la receta y repinta. @param {{ preview?: boolean, touch?: boolean }} o preview: false si no cambia lo que sale (la nota, el título)
     */
    set(recipe, { preview = true, touch = true } = {}) {
      if (recipe.tasks !== S.recipe.tasks) {
        S.requestId = newRequestId();
        // Al cambiar solo la cantidad, lo que ya se veía se sigue viendo mientras llega lo demás.
        if (recipe.tasks.length === S.recipe.tasks.length) recipe.tasks.forEach((task, i) => { const old = S.recipe.tasks[i]; if (task !== old && task.kind === old.kind && task.pool && old.pool && S.seen.has(old)) S.seen.set(task, S.seen.get(old)); });
      }
      S.recipe = recipe; if (touch) S.touched = true;
      if (parts) parts.errorBox.hidden = true;                  // lo que no se pudo mandar ya no es esto
      if (preview) askPreview();
      refresh(); draftSoon();
    },
    add(task, o = {}) {
      const { recipe, refused } = addTask(S.recipe, task);
      if (refused) { ctx.sfx.play('error'); toast.info(refused, { id: 'mnd-tope' }); return false; }
      const first = !S.recipe.tasks.length;
      M.set(recipe, { touch: !first || !!o.touch });
      return true;
    },
    setSchedule(schedule) { S.schedule = schedule; S.requestId = newRequestId(); S.touched = true; refresh(); },
    /** Lo que se ha visto de una parada: { questions, bag, ops, rows… } o null si aún no ha llegado. */
    seenOf: (task) => S.seen.get(task) ?? null,
    /** Pide la vista previa ya y espera a que llegue. `exclude`: ids que no pueden volver a salir. */
    preview: (o) => runPreview(o),
    refresh: () => refresh(),
    /** Algo de esa parada está apagado en el Panel: { text, panel } o null. Lo ya mandado no se mira: sigue su curso. */
    trouble: (task) => (S.editing ? null : troubleOf(task, S.start)),
    open: openSub, back: closeSub,
    failed: (e) => actionFailed(ctx, e),
  };

  /* ───────── pantallas de dentro ───────── */
  let homeFocus = null, homeScroll = 0;
  /** Abre una pantalla encima (Las 10, Una a una, Crucigrama…). Con «atrás» o Escape se vuelve a la de mandar, no se sale. */
  function openSub(node, { onClose } = {}) {
    if (!sub) { homeFocus = document.activeElement?.closest?.('[data-k]')?.dataset.k ?? null; homeScroll = window.scrollY; }
    sub?.onClose?.();
    sub = { node, onClose };
    mount(el, node); el.classList.add('es-dentro'); window.scrollTo(0, 0);
    fx.settle?.(node);
    (node.querySelector('[data-autofocus]') ?? node.querySelector('.screen-head button'))?.focus({ preventScroll: true });
  }
  function closeSub() {
    if (!sub) return;
    const { onClose } = sub; sub = null; onClose?.();
    el.classList.remove('es-dentro'); mount(el, parts.home); refresh(); window.scrollTo(0, homeScroll);
    const back = homeFocus && el.querySelector(`[data-k="${CSS.escape(homeFocus)}"]`);
    (back ?? parts.header.backButton)?.focus({ preventScroll: true });
  }
  ctx.setLeaveGuard(() => {
    // «Atrás» del navegador o del móvil con una pantalla de dentro abierta: se cierra esa. Un enlace del menú sí sale.
    const e = window.event;
    if (sub && e?.type === 'popstate' && e.state) { closeSub(); return false; }
    return true;
  });
  ctx.keys({ Escape: () => { if (sub) closeSub(); else leave(); } });
  const leave = () => ctx.back(classUrl);

  /* ───────── vista previa ───────── */
  const nobody = () => S.recipe.audience.kind === 'some' && !S.recipe.audience.userIds.length && !S.recipe.audience.subgroupIds.length;
  function askPreview() {
    clearTimeout(previewTimer); previewCtl?.abort(); S.stale = true;
    if (!S.recipe.tasks.length) { S.people = null; S.warnings = []; S.serverMinutes = null; S.stale = false; return; }
    previewTimer = setTimeout(() => runPreview().catch(() => {}), PREVIEW_MS);
  }
  async function runPreview({ exclude } = {}) {
    clearTimeout(previewTimer); previewCtl?.abort();
    // Un crucigrama a medio escribir, o algo apagado en el Panel, no se pregunta: el servidor lo devolvería, y las demás paradas sí se pueden ver.
    const ctl = previewCtl = new AbortController(), asked = { ...S.recipe, tasks: S.recipe.tasks.filter((task) => !unfinished(task) && !M.trouble(task)) }, skipped = S.recipe.tasks.length - asked.tasks.length;
    if (S.gone) return null;
    if (!asked.tasks.length) { S.stale = false; S.serverMinutes = null; S.warnings = []; refresh(); return null; }
    S.stale = true;
    exclude?.forEach((one) => S.excluded.add(one));
    // Sin nadie elegido todavía, las preguntas se ven igual: se miran como si fueran para toda la clase.
    const recipe = { ...asked, ...(nobody() && { audience: { kind: 'class' } }), ...(!recipeDay(asked) && { due: S.start.recipe.due }) };
    try {
      const data = await ctx.api.post('/assignments/preview', { recipe, ...(S.excluded.size && { exclude: [...S.excluded] }) }, { signal: ctl.signal });
      if (ctl.signal.aborted || S.gone) return null;
      S.failed = null;
      // Mientras contestaba se ha podido quitar o mover una parada: cada respuesta va a la suya.
      const tasks = S.recipe.tasks.map((task) => {
        const at = asked.tasks.indexOf(task);
        if (at < 0) return task;
        const next = { ...task, ...('pool' in task && { pool: data.recipe.tasks[at].pool }), ...(task.auto && { secret: data.recipe.tasks[at].secret }) };      // la palabra que ha puesto el juego: se manda la que se ha visto
        S.seen.set(next, data.tasks[at]);
        if (task.kind === 'crossword' && !task.words) S.letters = data.tasks[at].letters;
        return next;
      });
      S.recipe = { ...S.recipe, tasks };
      S.people = data.people; S.warnings = data.warnings; S.stale = S.recipe.tasks.length !== asked.tasks.length + skipped;
      if (!S.stale) S.serverMinutes = skipped ? null : data.minutes;
      refresh();
      return data;
    } catch (e) {
      if (e?.name === 'AbortError' || ctl.signal.aborted) return null;
      S.stale = false; S.failed = e;
      const { reason, ids, available } = e.details ?? {};
      if (isOff(e) && await lookAgain()) { S.failed = null; if (!exclude) return runPreview(); }
      if (reason === 'stale_question' && ids?.length) {     // alguna ya no vale: se quita y se piden otras, una sola vez
        const gone = new Set(ids), tasks = S.recipe.tasks.map((task) => (task.kind === 'questions' ? { ...task, pool: task.pool?.filter((one) => !gone.has(one)) ?? null, fixed: task.fixed.filter((one) => !gone.has(one)) } : task));
        S.recipe = { ...S.recipe, tasks }; S.failed = null;
        toast.info(ids.length === 1 ? 'Una pregunta ya no estaba. Hemos puesto otra.' : `${ids.length} preguntas ya no estaban. Hemos puesto otras.`, { id: 'mnd-viejas' });
        if (!exclude) return runPreview({ exclude: ids });
      }
      if (reason === 'not_enough_questions' && S.excluded.size && !exclude) { S.excluded.clear(); S.failed = null; return runPreview(); }
      S.warnings = reason === 'not_enough_questions' ? [{ code: 'few', text: available ? `De esto solo quedan ${available} preguntas. Baja la cantidad o cambia el tema.` : ctx.api.messageOf(e) }] : reason === 'max_assignments' || reason === 'calc_unavailable' || reason === 'secret_not_possible' || reason === 'words' ? [{ code: 'few', text: ctx.api.messageOf(e) }] : [];
      refresh();
      throw e;
    }
  }
  /** Han apagado algo en el Panel con esta pantalla abierta. */
  const isOff = (e) => ['pack_off', 'mode_off', 'difficulty_off'].includes(e?.details?.reason);
  /** Mira otra vez qué se puede mandar. @returns {Promise<boolean>} true si ya se sabe qué parada es: lo dice ella */
  async function lookAgain() {
    try {
      const start = await getStart(S.start.group.id);
      if (S.gone) return false;
      S.start = start;
    } catch { return false; }
    refresh();
    return S.recipe.tasks.some((task) => M.trouble(task));
  }
  const recipeDay = (recipe) => recipe.due?.day;
  const minutes = () => (!S.stale && S.serverMinutes) || minutesFor(S.recipe, S.start, { letters: S.letters });

  /* ───────── el borrador que se guarda solo ───────── */
  const drafts = () => !S.editing && !S.onlyNext && !S.rest && S.start && keepsDraft(S.recipe, S.touched);
  function draftSoon() { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, DRAFT_MS); }
  function saveDraft() {
    clearTimeout(draftTimer);
    if (S.sending || S.gone || S.programId || !S.start) return draftJob;
    const { recipe, planId } = S;
    draftJob = draftJob.then(async () => {
      try {
        if (drafts()) {
          const { plan } = await (planId ?? S.planId ? ctx.api.patch(`/assignments/plans/${planId ?? S.planId}`, { recipe }) : ctx.api.post('/assignments/plans', { kind: 'draft', recipe }));
          S.planId = plan?.id ?? S.planId; S.planOwn = true;
        } else if (S.planOwn && !recipe.tasks.length && S.planId) { const gone = S.planId; S.planId = null; S.planOwn = false; await ctx.api.del(`/assignments/plans/${gone}`); }
      } catch (e) { if (e?.status === 404) S.planId = null; }        // sin conexión: se vuelve a intentar con el siguiente cambio
    });
    return draftJob;
  }
  const onHide = () => { if (document.visibilityState === 'hidden') saveDraft(); };
  document.addEventListener('visibilitychange', onHide);
  ctx.onCleanup(() => { document.removeEventListener('visibilitychange', onHide); if (!S.sending) saveDraft(); S.gone = true; clearTimeout(previewTimer); previewCtl?.abort(); });

  /* ───────── mandar ───────── */
  function toClass() { ctx.setLeaveGuard(null); if (cameFromClass) ctx.back(classUrl); else ctx.navigate(classUrl, { replace: true }); }
  async function send() {
    if (S.sending) return;
    clearTimeout(previewTimer); clearTimeout(draftTimer);
    S.sending = true; parts.errorBox.hidden = true;
    const { recipe, start, schedule, editing } = S;
    try {
      await draftJob;                                       // el número del borrador que se gasta
      if (editing) await saveChanges();
      else if (schedule) await saveSchedule();
      else {
        const done = await ctx.api.post('/assignments', { recipe, requestId: S.requestId, ...(S.planId && { planId: S.planId }) }, { retries: 0 });
        ctx.sfx.play('achievement');
        const ids = done.assignments.map((one) => one.id);
        sent(ctx, { ...sentText(recipe, start), onUndo: async ({ late }) => {
          const { plan } = await ctx.api.post('/assignments/withdraw', { ids });
          ctx.navigate(`${classUrl}/deberes/nuevo`, { query: { borrador: plan.id, hecho: late ? 2 : 1 }, force: true });
        } });
        if (S.thenRest && done.batchId) { startRest(done.batchId, recipe); return; }
        toClass();
      }
    } catch (e) {
      S.sending = false;
      if (e?.name === 'AbortError') return;
      if (isOff(e) && await lookAgain()) { ctx.sfx.play('error'); askPreview(); document.querySelector('[data-aviso="apagado"] button')?.focus(); return; }
      showError(e);
    }
  }
  async function saveSchedule() {
    const body = planBody(S.recipe, S.schedule);
    if (S.programId) await ctx.api.patch(`/assignments/plans/${S.programId}`, S.onlyNext ? { prepared: S.recipe } : body);
    else { await ctx.api.post('/assignments/plans', body); if (S.planId) ctx.api.del(`/assignments/plans/${S.planId}`).catch(() => {}); }
    ctx.sfx.play('achievement');
    toast.success(S.onlyNext ? 'Cambiados los próximos. Los demás siguen igual.' : 'Programados. Los ves en «Se mandan solos».', { id: 'mnd-programado', icon: 'calendario' });
    toClass();
  }
  async function saveChanges() {
    const { item, tasks, due, title } = S.editing, { recipe } = S;
    if (!item.started && JSON.stringify(recipe.tasks) !== JSON.stringify(tasks)) await ctx.api.put(`/assignments/${item.id}/tasks`, { recipe });
    await ctx.api.patch(`/assignments/${item.id}`, { ...(recipe.title !== title && { title: recipe.title }), note: recipe.note, repeatable: recipe.repeatable, fixes: recipe.fixes, ...(recipe.due.day !== due && { dueDay: recipe.due.day }) });
    toast.success('Cambios guardados.', { id: 'mnd-cambios' });
    ctx.setLeaveGuard(null); ctx.back(`${classUrl}/deberes/n/${item.id}`);
  }
  /** Cada error, donde se arregla. Lo demás: «No se han podido mandar. Sigue todo aquí.» */
  function showError(e) {
    const { reason, field } = e.details ?? {};
    ctx.sfx.play('error');
    refresh();
    if (reason === 'secret_in_text') { openOptions(M, { field: field === 'note' ? 'note' : 'title', error: ctx.api.messageOf(e) }); return; }
    // Lo que el servidor sabe explicar, con sus palabras. Un corte, o una pregunta que ya no valía (se cambia sola), se arreglan probando otra vez.
    const known = e.status >= 400 && e.status < 500 && reason !== 'stale_question';
    if (reason === 'stale_question') { S.recipe = { ...S.recipe, tasks: S.recipe.tasks.map((task) => (task.pool ? { ...task, pool: null } : task)) }; askPreview(); }
    mount(parts.errorBox, h('p', known ? ctx.api.messageOf(e) : S.editing ? 'No se han podido guardar. Sigue todo aquí.' : 'No se han podido mandar. Sigue todo aquí.'),
      known ? null : Button({ label: 'Probar otra vez', size: 'sm', variant: 'secondary', dataset: { act: 'otra-vez' }, onClick: send }));
    parts.errorBox.hidden = false; parts.warnBox.hidden = true;
    parts.errorBox.querySelector('button')?.focus({ preventScroll: true });
  }
  /** Los deberes de los demás de la misma tanda: mismo título y fecha, que ya no se tocan, y las mismas paradas (§2.2). */
  function startRest(batchId, from) {
    const userIds = from.audience.userIds.concat(from.audience.subgroupIds.flatMap((one) => S.start.subgroups.find((g) => g.id === one)?.userIds ?? []));
    Object.assign(S, { rest: { batchId, userIds }, sending: false, thenRest: false, planId: null, planOwn: false, requestId: newRequestId(), touched: true });
    parts.header.setTitle('Deberes para los demás'); parts.header.querySelector('.mnd-clases')?.remove();
    M.set({ ...from, audience: { kind: 'rest', batchId }, people: {} });
    window.scrollTo(0, 0);
  }

  /* ───────── la pantalla ───────── */
  function build() {
    const { start } = S;
    const header = ScreenHeader({ title: `Deberes para ${start.group.name}`, back: leave });
    const what = WhatPanel(M), who = WhoField(M), when = WhenField(M), tailor = TailorBox(M);
    const sky = h('div.mnd-asi__cielo', { aria: { hidden: 'true' } }), skyText = h('span'), scene = h('div.mnd-asi', sky, skyText);
    const moreText = h('span');
    const more = h('button.mnd-mas', { type: 'button', dataset: { k: 'opciones', act: 'opciones' }, 'on:click': () => openOptions(M) }, h('b', 'Más opciones'), moreText, glyph('next'));
    const warnBox = h('div.mnd-ambar', { role: 'status', hidden: true }), errorBox = h('div.mnd-ambar.es-error', { role: 'alert', hidden: true });
    const button = Button({ label: 'Mandar', sub: '\u00a0', icon: sendArt(), size: 'lg', block: true, dataset: { act: 'mandar', k: 'mandar' }, onClick: send });
    const under = h('p.mnd-debajo'), others = h('div.mnd-demas', { hidden: true }), allHint = h('p.mnd-pista', { hidden: true });
    who.el.append(allHint);
    const sendBox = h('div.mnd-manda', warnBox, errorBox, button, under, others);
    const side = h('div.mnd-lado', scene, who.el, when.el, tailor.el, more, sendBox);
    const home = h('div.mnd-casa', header, h('div.mnd-cols', what.el, side));
    parts = { home, header, what, who, when, tailor, scene, sky, skyText, moreText, warnBox, errorBox, button, under, others, allHint, sendBox };
    if (start.groups.length > 1 && !S.editing && !S.rest && !S.programId) header.querySelector('.screen-head__titles').append(h('button.mnd-clases', { type: 'button', dataset: { k: 'clases', act: 'clases' }, aria: { label: 'Mandar también a otra clase' }, 'on:click': openClasses }, glyph('down')));
    if (!sub) mount(el, home);
    new ResizeObserver(() => paintSky()).observe(sky);
    // En el móvil el botón va pegado abajo: la pantalla deja debajo justo lo que ocupa.
    new ResizeObserver(() => el.style.setProperty('--mnd-manda', `${Math.round(sendBox.getBoundingClientRect().height)}px`)).observe(sendBox);
  }
  let skyKey = '';
  function paintSky() {
    const { width: w, height: hh } = parts.sky.getBoundingClientRect();
    if (!w || !hh) return;
    const tasks = S.recipe.tasks.slice(0, ASSIGNMENTS.stops).map((task) => artOf(task, S.start)), key = JSON.stringify([Math.round(w), Math.round(hh), tasks.map((t) => [t.tipo, t.pack?.id, t.signo])]);
    if (key === skyKey) return;
    skyKey = key;
    parts.sky.replaceChildren((tasks.length
      ? escenaEl({ w: w * 1.9, h: hh * 1.9, paradas: tasks, ahora: -1, mini: true, arriba: hh * 0.42, abajo: 24 })
      : escenaEl({ w: w * 2, h: hh * 2, paradas: [], ahora: 5, mini: true, fijo: { x: w * 1.4, y: hh * 1.25, s: 1.1 } })).el);
  }
  function refresh() {
    if (!parts) return;
    for (const task of S.seen.keys()) if (!S.recipe.tasks.includes(task)) S.seen.delete(task);
    const { recipe, start, schedule } = S, n = recipe.tasks.length, mins = minutes();
    parts.header.setTitle(S.rest ? 'Deberes para los demás' : S.editing ? 'Cambiar los deberes' : S.onlyNext ? 'Cambiar los próximos' : recipe.groupIds.length > 1 ? `Deberes para ${recipe.groupIds.map((one) => start.groups.find((g) => g.id === one)?.name).join(' y ')}` : `Deberes para ${start.group.name}`);
    parts.what.refresh(mins);
    parts.who.refresh(); parts.when.refresh(); parts.tailor.refresh();
    parts.scene.classList.toggle('es-vacia', !n); parts.skyText.textContent = n ? 'Así lo verán' : 'Aquí verás el camino';
    parts.home.classList.toggle('es-medida', recipe.tailored);
    parts.moreText.textContent = optionsText(M);
    paintSky();
    const say = sendButton({ recipe, start, schedule: S.onlyNext ? null : schedule, sentTo: S.rest?.userIds, editing: !!S.editing || S.onlyNext, pick: parts.who.pick(), blocked: recipe.tasks.some((task) => M.trouble(task)) });
    parts.button.setLabel(say.label.replace(/(\d\.º) (?=\S{1,2}(\s|$))/g, '$1\u00a0'), say.sub);      // «4.º A» no se parte en dos renglones
    parts.button.setDisabled(say.disabled); parts.button.classList.toggle('btn--shine', !say.disabled);
    parts.under.textContent = !n || S.editing || S.programId ? '\u00a0' : drafts() ? 'Aún sin mandar. Si sales, te espera aquí.' : 'Aún sin mandar';
    paintWarning(mins); paintOthers();
  }
  function paintWarning(mins) {
    const { recipe, warnings } = S, one = recipe.tasks.length ? oneWarning(warnings.filter((w) => !(S.schedule && w.code === 'no_school') && !(/^(sent_before|repeated)$/.test(w.code) && (S.schedule || S.editing || S.onlyNext || S.rest)) && !(w.code === 'sent_before' && (S.again || q.refuerzo))), { minutes: mins, grade: M.grade, hidden: S.hidden }) : null;
    parts.warnBox.hidden = !one || !parts.errorBox.hidden;
    if (!one) return;
    const fix = one.code === 'long' ? ['Quitar algo', shorten] : one.code === 'few' ? null : ['Vale', () => { S.hidden.add(one.code); refresh(); parts.button.focus({ preventScroll: true }); }];
    if (parts.warnBox.dataset.text === one.text) return;
    parts.warnBox.dataset.text = one.text;
    mount(parts.warnBox, h('p', one.text), fix ? h('button', { type: 'button', dataset: { k: 'aviso' }, 'on:click': () => { delete parts.warnBox.dataset.text; fix[1](); } }, fix[0]) : null);
  }
  /** «Quitar algo»: baja la parada más larga a la cantidad de antes; si no se puede más, quita la última. */
  function shorten() {
    const { recipe } = S, i = recipe.tasks.reduce((best, task, at) => ((task.count ?? 0) > (recipe.tasks[best].count ?? 0) ? at : best), 0), task = recipe.tasks[i];
    const less = [...(task.kind === 'mistakes' ? ASSIGNMENTS.mistakeCounts : ASSIGNMENTS.counts)].reverse().find((n) => n < task.count && n >= (task.fixed?.length ?? 0));
    M.set({ ...recipe, tasks: less ? recipe.tasks.map((one) => (one === task ? setCount(task, less) : one)) : recipe.tasks.slice(0, -1) });
  }
  function paintOthers() {
    const { audience, due } = S.recipe, some = audience.kind === 'some' && S.recipe.tasks.length && !nobody() && !S.editing;
    parts.others.hidden = !some; parts.allHint.hidden = !some || !!S.schedule || parts.who.pick() !== 'person' || parts.who.people().length > 2;
    if (!some) return;
    if (!parts.allHint.hidden && !parts.allHint.firstChild) mount(parts.allHint, '¿Y si va a medida para toda la clase? Así nadie tiene unos aparte. ', h('button.mnd-enlace', { type: 'button', dataset: { k: 'toda-la-clase' }, 'on:click': () => { S.thenRest = false; parts.who.reset(); M.set({ ...S.recipe, audience: { kind: 'class' }, tailored: true }); parts.button.focus({ preventScroll: true }); } }, h('span', 'Sí, a toda la clase')));
    keepFocus(parts.others, () => {
      if (S.schedule) { mount(parts.others, h('p', `Esto sale solo para ${parts.who.names()}.`)); return; }
      mount(parts.others,
        h('p', S.thenRest ? 'Al mandar, pones los de los demás.' : `Los demás no tendrán deberes ${dueText(due.day, S.start.today)}.`),
        h('button.mnd-enlace', { type: 'button', aria: { pressed: String(S.thenRest) }, dataset: { k: 'los-demas' }, 'on:click': () => { S.thenRest = !S.thenRest; ctx.sfx.play('select'); refresh(); } }, S.thenRest ? glyph('check') : null, h('span', 'Mandar algo también a los demás')));
    });
  }

  /* ───────── ▾: otras clases ───────── */
  function openClasses() {
    const picked = new Set(S.recipe.groupIds);
    Sheet({
      title: 'Mandar también a…',
      content: [h('p.mnd-pista', 'Las mismas preguntas para todas. Cada clase tendrá sus resultados.'), h('div.mnd-lista', S.start.groups.map((g) => CheckRow({ label: g.name, sub: g.people ? peopleText(g.people) : 'Aún no hay nadie', checked: picked.has(g.id), k: `clase-${g.id}`, onChange: (on) => {
        if (!on && picked.size === 1) { ctx.sfx.play('error'); return false; }
        if (on && !g.people) { toast.info('En esa clase aún no hay nadie.', { id: 'mnd-vacia' }); return false; }
        ctx.sfx.play(on ? 'toggleOn' : 'toggleOff'); if (on) picked.add(g.id); else picked.delete(g.id);
        return true;
      } })))],
      onClose: () => changeClasses(S.start.groups.map((g) => g.id).filter((one) => picked.has(one))),
    });
  }
  async function changeClasses(groupIds) {
    if (groupIds.join() === S.recipe.groupIds.join() || S.gone) return;
    const main = groupIds.includes(S.start.group.id) ? S.start.group.id : groupIds[0];
    try {
      if (main !== S.start.group.id) { S.start = await getStart(main); S.planId = null; S.planOwn = false; }
      parts.who.reset();
      M.set({ ...S.recipe, groupIds: [main, ...groupIds.filter((one) => one !== main)], audience: { kind: 'class' }, people: {} });
    } catch (e) { M.failed(e); }
  }

  /* ───────── con qué se abre ───────── */
  const readable = (recipe, { start }) => {
    const base = start.recipe, due = recipe.due?.day && recipe.due.day >= start.today ? recipe.due : base.due;
    return { ...base, ...recipe, due, groupIds: recipe.groupIds?.length ? recipe.groupIds.filter((one) => start.groups.some((g) => g.id === one)) : [start.group.id], audience: recipe.audience?.kind === 'some' ? recipe.audience : { kind: 'class' }, people: recipe.people ?? {} };
  };
  async function openWith() {
    const { start } = S, get = (url) => ctx.api.get(url, { signal: ctx.signal });
    if (q.borrador || q.guardado || q.programado) {
      const { plans } = await get(`/assignments/plans?groupId=${start.group.id}`), plan = plans.find((one) => String(one.id) === String(q.borrador ?? q.guardado ?? q.programado));
      sayGone(plan);
      if (!plan) { toast.info('Eso ya no está. Puedes empezar unos nuevos.', { id: 'mnd-no-esta' }); return; }
      S.recipe = readable(q.solo && plan.prepared?.recipe ? plan.prepared.recipe : plan.recipe, S); S.touched = true;
      if (q.borrador) { S.planId = plan.id; S.planOwn = true; }
      if (q.programado) {
        S.programId = plan.id; S.onlyNext = q.solo === '1';
        S.schedule = { repeat: plan.repeat, days: plan.days ?? [], at: plan.at, weekday: plan.recipe.due?.weekday ?? 5, untilDay: plan.untilDay ?? untilJune(start.today) };
      }
      if (q.hecho) { history.replaceState(history.state, '', `#${classUrl}/deberes/nuevo?borrador=${plan.id}`); toast.success(q.hecho === '2' ? 'Hecho. No había empezado nadie.' : 'Hecho. No lo ha visto nadie.', { id: 'mnd-hecho' }); }
    } else if (q.otra || q.clasico) await openAgain({ id: q.otra ?? q.clasico, classic: !q.otra, same: false });
    else if (q.refuerzo) {
      const { recipe } = await get(`/assignments/${Number(q.refuerzo)}/next?say=${encodeURIComponent(q.de ?? '')}&kind=${q.tipo === 'challenge' ? 'challenge' : 'reinforce'}&to=${q.para === 'those' ? 'those' : 'class'}`);
      S.recipe = readable(recipe, S); S.touched = true;
    } else if (q.cambiar) {
      const [{ assignment }, { recipe }] = await Promise.all([get(`/assignments/${Number(q.cambiar)}`), get(`/assignments/${Number(q.cambiar)}/recipe?same=1&groupId=${start.group.id}`)]);
      // el título que pone el juego no se da por escrito a mano: así cambia con las paradas
      const title = recipe.title || (assignment.audience === 'rest' ? assignment.title : '');
      S.recipe = { ...readable(recipe, S), title, note: assignment.note, repeatable: assignment.repeatable, fixes: assignment.fixes, due: { day: assignment.dueDay } };
      S.editing = { item: assignment, tasks: S.recipe.tasks, due: assignment.dueDay, title };
    } else if (q.planeta && [...start.packs, ...start.ownPacks].some((p) => p.id === q.planeta)) S.recipe = addTask(S.recipe, questionsTask([q.planeta], start.count)).recipe;
  }
  /** Unos guardados para algunos, y alguien ya no está en la clase. */
  const sayGone = (plan) => { if (plan?.left) toast.info(plan.left === 1 ? 'Una persona ya no está en la clase. La hemos quitado.' : `${plan.left} personas ya no están en la clase. Las hemos quitado.`, { id: 'mnd-quitadas' }); };
  /** «Otra vez»: a la misma clase, preguntas nuevas; a otra, las mismas. Se cambia con un toque (§12.4). */
  async function openAgain(again) {
    const { recipe, sentTo } = await ctx.api.get(`/assignments/${Number(again.id)}/recipe?groupId=${S.start.group.id}${again.classic ? '&classic=1' : ''}${again.same ? '&same=1' : ''}`, { signal: ctx.signal });
    S.again = { ...again, day: sentTo.day, same: again.same || sentTo.groupId !== S.start.group.id };
    S.recipe = { ...readable({ ...(S.again.same ? recipe : freshRecipe(recipe)), groupIds: null }, S), ...(S.recipe.tasks.length && { due: S.recipe.due }) };
  }
  M.again = async (again) => { try { await openAgain(again); S.touched = false; M.set(S.recipe, { touch: false }); parts.button.focus({ preventScroll: true }); } catch (e) { M.failed(e); } };
  M.openPlan = async (planId, { draft = false } = {}) => {
    try {
      const { plans } = await ctx.api.get(`/assignments/plans?groupId=${S.start.group.id}`, { signal: ctx.signal }), plan = plans.find((one) => one.id === planId);
      if (!plan) return;
      sayGone(plan);
      if (draft) { S.planId = plan.id; S.planOwn = true; }
      M.set(readable(plan.recipe, S), { touch: draft }); parts.button.focus({ preventScroll: true });
    } catch (e) { M.failed(e); }
  };

  /** Lo que hace falta para una clase, con la cantidad de costumbre: la última usada; la primera vez, 10 (5 en 1.º y 2.º). */
  async function getStart(groupId) {
    const start = await ctx.api.get(`/assignments/start?groupId=${groupId}`, { signal: ctx.signal });
    start.count = start.usual?.count ?? (start.group.grade <= 2 ? 5 : 10);
    return start;
  }
  async function load() {
    mount(el, ScreenHeader({ title: 'Deberes', back: leave }), h('div.mnd-cols', Skeleton({ variant: 'card', height: '26rem' }), Skeleton({ variant: 'card', height: '26rem' })));
    try {
      const start = await getStart(id);
      S.start = start; S.recipe = start.recipe;
      if (!start.group.people && !q.programado) { mount(el, ScreenHeader({ title: `Deberes para ${start.group.name}`, back: leave }), EmptyState({ guide: 'lumi', kind: 'amigos', size: 170, title: 'En esta clase aún no hay nadie.', text: 'Dales el código y podrás mandar deberes.', action: Button({ label: 'Ver el código', icon: 'sala', dataset: { act: 'codigo' }, onClick: () => ctx.navigate(classUrl) }) })); return; }
      await openWith();
      ctx.setTitle(`Deberes para ${S.start.group.name}`);
      build(); refresh();
      if (S.recipe.tasks.length) askPreview();
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.details?.reason === 'nothing_to_send') { mount(el, ScreenHeader({ title: 'Deberes', back: leave }), EmptyState({ guide: 'lumi', size: 170, title: e.message, action: Button({ label: 'Mandar otros', icon: 'misiones', href: `/mis-clases/${id}/deberes/nuevo` }) })); return; }
      if (e.status === undefined) console.error(e);                 // un fallo nuestro, no del servidor
      mount(el, ScreenHeader({ title: 'Deberes', back: leave }), failBox(ctx, e, load, q.cambiar ? { gone: 'Estos deberes ya no están', goneText: 'Puede que se hayan borrado.' } : undefined));
    }
  }
  M.minutesText = () => minutesText(minutes());
  await load();
  return { el };
}
