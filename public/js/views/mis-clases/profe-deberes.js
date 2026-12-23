// TriviGalaxia — MIS CLASES · PROFE · #/mis-clases/:id/deberes/nuevo (?planeta=<id>): preparar y mandar deberes en dos pasos.
//
//   1. «Qué»: planetas (los 23 y los paquetes propios), dificultad (la del curso de la clase) y número de preguntas.
//   2. «Revisar y mandar»: las preguntas con su respuesta (POST /groups/homework/preview) y «Cambiar esta»; título (propuesto
//      solo), fecha, si se pueden repetir y para qué clases → POST /groups/homework.

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, mount, fx, listText, plural, useCss } from '/js/core/dom.js';
import { control, onControl, onPacksChanged } from '/js/core/control.js';
import { DIFFICULTIES, GROUPS, gradeToDifficulty } from '/shared/constants.js';
import { Button, DifficultyIcon, EmptyState, LinkButton, Panel, ScreenHeader, Segmented, Skeleton, SkeletonRows, Switch, TextField, confirmDialog, glyph, toast, withThumb } from '/js/ui/index.js';
import { SoundLine } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver core/stale.js
import { icon, planetEl } from '/js/art/index.js';
import { FORMATS_VERSION, isNewFormat } from '/shared/formats.js';
import { DIFF_GRADES, shortPack } from '/js/views/clase/comun.js';
import { questionLines } from '/js/views/clase/lineas.js';
import { ClassEmblem, DateField, Field, Note, actionFailed, addDays, classExit, dayLong, failBox, today, topicName } from './profe-comun.js';

const norm = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const DEFAULT_COUNT = 10;

/** Título propuesto según lo elegido: «Repaso de Matemáticas», «Inglés y Mundo animal», «Repaso de 5 temas». */
function suggestTitle(packs) {
  const names = packs.map(topicName);
  const title = names.length === 1 ? `Repaso de ${names[0]}` : names.length === 2 ? listText(names) : `Repaso de ${names.length} temas`;
  return title.length <= GROUPS.homeworkTitleMax ? title : names.length === 1 ? names[0].slice(0, GROUPS.homeworkTitleMax) : 'Repaso de 2 temas';
}

export async function NewHomeworkView(ctx) {
  await useCss('/css/views/clase.css');                  // el selector de planetas y las formas de las respuestas son los del modo clase
  const id = Number(ctx.params.id), classUrl = `/mis-clases/${id}`, exit = classExit(ctx, classUrl);
  let groups = [], official = [], own = [];              // clases del profe, planetas del juego y paquetes propios
  const what = { packIds: new Set(ctx.query.planeta ? [ctx.query.planeta] : []), difficulty: 2, count: DEFAULT_COUNT, sounds: false };
  let questions = [], questionsKey = '', sent = false;
  const discarded = new Set();                           // las que se han cambiado: no se vuelven a proponer
  const targets = new Set([id]);

  const header = ScreenHeader({ title: 'Mandar deberes', icon: 'misiones', back: () => (step === 2 ? goTo(1) : ctx.back(classUrl)) });
  const body = h('div.mcp-new', h('div.mcp-new__cols', Skeleton({ variant: 'card', height: '26rem' }), Skeleton({ variant: 'card', height: '18rem' })));
  const el = h('section.view--wide.mcp', header, body);
  let step = 1;

  /* ================================================================ */
  /* Paso 1: qué                                                        */
  /* ================================================================ */
  const allPacks = () => [...official, ...own];
  const chosen = () => allPacks().filter((p) => what.packIds.has(p.id));
  let query = '';
  const countChip = h('span.clase-count.t-num');
  const packHost = h('div.clase-packs.mcp-new__packs', { role: 'group', aria: { label: 'Temas de los deberes' } });
  const search = TextField({ ariaLabel: 'Buscar tema, planeta o paquete', placeholder: 'Asignatura, planeta o paquete…', icon: 'buscar', class: 'clase-search', onInput: (v) => { query = norm(v.trim()); paintPacks(); } });
  const clear = LinkButton({ label: 'Quitar todos', onClick: () => { what.packIds.clear(); paintPacks(); } });

  function packButton(p) {
    const btn = h('button.clase-pack', {
      type: 'button', aria: { pressed: String(what.packIds.has(p.id)) }, dataset: { pack: p.id }, title: p.name,
      'on:click': () => {
        const on = !what.packIds.has(p.id);
        if (on) what.packIds.add(p.id); else what.packIds.delete(p.id);
        ctx.sfx.play(on ? 'toggleOn' : 'toggleOff');
        btn.setAttribute('aria-pressed', String(on));
        if (on) fx.bump(btn.querySelector('.clase-pack__art'));
        paintCount();
      },
    },
    h('span.clase-pack__art', planetEl(p, { size: null, animated: false })),
    h('span.clase-pack__text',
      h('span.clase-pack__name.mcp-new__name', topicName(p)),
      h('span.clase-pack__sub', p.custom ? `${p.mine === false ? 'Paquete de otro profe' : 'Paquete propio'} · ${plural(p.questionCount ?? 0, 'pregunta', 'preguntas')}` : shortPack(p.name))),
    h('span.clase-pack__check', { aria: { hidden: 'true' } }, glyph('check')));
    return btn;
  }
  function paintCount() {
    const n = chosen().length;
    countChip.textContent = `${n} ${n === 1 ? 'elegido' : 'elegidos'}`;
    countChip.classList.toggle('is-empty', n === 0);
    clear.hidden = !n;
    mount(goText, h('b', n ? chosen().slice(0, 3).map(topicName).join(', ') + (n > 3 ? ` y ${n - 3} más` : '') : 'Elige al menos un tema'), h('span', `${what.count} preguntas · ${DIFFICULTIES[what.difficulty].name}`));
  }
  function paintPacks() {
    const match = (p) => !query || norm(`${p.name} ${p.subject ?? ''}`).includes(query);
    const section = (title, list, extra) => (list.length || extra ? h('section.clase-packs__section', h('h3.clase-packs__title', title, h('span.clase-packs__n', String(list.length))), list.length ? h('div.clase-packs__grid', list.map(packButton)) : null, extra) : null);
    const mio = (p) => p.mine !== false;
    const makeOne = own.some(mio) ? null : h('a.clase-packs__make', { href: '#/paquetes' }, icon('anadir', { size: 28 }), h('span', h('b', 'Crea tus propias preguntas'), h('span', 'Tus paquetes con 5 preguntas o más salen aquí.')));
    const found = [official.filter(match), own.filter(match)];
    mount(packHost, found.flat().length || !query
      ? [section('Tus paquetes', found[1].filter(mio), null), section('Paquetes de otros profes', found[1].filter((p) => !mio(p)), null), section('Planetas del juego', found[0]), !query && makeOne ? section('Tus paquetes', [], makeOne) : null]
      : EmptyState({ kind: 'resultados', size: 120, title: 'No hay nada con ese nombre', text: 'Prueba con otra palabra o borra la búsqueda.' }));
    paintCount();
  }

  const goText = h('p.clase-new__summary', { role: 'status' });
  const reviewBtn = Button({ label: 'Ver las preguntas', iconRight: 'siguiente', size: 'lg', dataset: { act: 'revisar' }, onClick: review });
  let stepOne = null, shownDiffs = 0, shownSounds = true;
  function buildStepOne() {
    shownDiffs = control.difficulties().length; shownSounds = control.soundsOn();
    const diffHint = h('span.mcp-field__hint');
    const paintHint = () => { diffHint.textContent = `Preguntas pensadas para ${DIFF_GRADES[what.difficulty]}.`; };
    paintHint();
    const difficulty = Segmented({ size: 'sm', fill: true, label: 'Dificultad', value: what.difficulty, options: control.difficulties().map((d) => ({ value: d, label: DIFFICULTIES[d].name, icon: DifficultyIcon(d) })), onChange: (v) => { what.difficulty = v; paintHint(); paintCount(); } });
    const count = Segmented({ size: 'sm', fill: true, label: 'Número de preguntas', value: what.count, options: GROUPS.homeworkCounts.map((n) => ({ value: n, label: String(n) })), onChange: (v) => { what.count = v; paintCount(); } });
    const sounds = Switch({ checked: shownSounds && what.sounds, disabled: !shownSounds, label: 'Con preguntas de sonido', sub: shownSounds ? 'Si hay de esos temas, saldrán algunas. Tus alumnos necesitarán altavoces o auriculares.' : 'Están apagadas en el Panel del profe.', onChange: (on) => { what.sounds = on; } });
    sounds.dataset.act = 'con-sonido';
    return h('div.mcp-new__cols',
      Panel({ pad: 'sm', title: h('span', 'Temas ', countChip), icon: 'planeta', class: 'mcp-panel mcp-new__content', actions: clear }, search, packHost),
      h('div.mcp-new__side',
        Panel({ pad: 'sm', title: 'Cómo son', icon: 'ajustes', class: 'mcp-panel' }, Field('Dificultad', h('div', difficulty, diffHint)), Field('Número de preguntas', count), sounds),
        Panel({ pad: 'sm', title: 'Cómo los hacen', icon: 'info', class: 'mcp-panel' }, h('ul.mcp-privacy',
          h('li', icon('reloj', { size: 22 }), h('span', h('b', 'Sin prisas: '), 'no hay tiempo por pregunta y pueden dejarlos a medias y seguir otro día.')),
          h('li', icon('cerebro', { size: 22 }), h('span', h('b', 'Aprenden: '), 'tras cada pregunta ven la respuesta y la explicación.')),
          h('li', icon('planeta', { size: 22 }), h('span', h('b', 'Vale cualquier planeta: '), 'no hace falta que lo tengan.'))))),
      h('div.clase-new__go', h('span.clase-new__go-icon', icon('misiones', { size: null })), goText, reviewBtn));
  }

  /* ================================================================ */
  /* Paso 2: revisar y mandar                                           */
  /* ================================================================ */
  const list = h('ol.mcp-qs', { aria: { label: 'Preguntas de los deberes' } });
  const title = TextField({ label: 'Título', maxLength: GROUPS.homeworkTitleMax, icon: 'editar', hint: 'Lo verán tus alumnos.', onInput: () => { titleTouched = true; } });
  let titleTouched = false;
  const due = DateField({ value: addDays(today(), 7), onChange: () => paintSend() });
  const repeat = Switch({ checked: true, label: 'Se pueden repetir', sub: 'Cuenta la mejor nota y tú ves también la primera.' });
  const classesHost = h('div.mcp-targets', { role: 'group', aria: { label: 'Para qué clases' } });
  const sendBtn = Button({ label: 'Mandar deberes', icon: 'check', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'enviar' }, onClick: send });
  const allNew = LinkButton({ label: 'Cambiar todas', onClick: () => { for (const q of questions) discarded.add(q.id); refill([]); } });

  function paintTargets() {
    mount(classesHost, groups.map((g) => {
      const input = h('input', { type: 'checkbox', checked: targets.has(g.id), 'on:change': () => { if (input.checked) targets.add(g.id); else targets.delete(g.id); paintSend(); } });
      return h('label.mcp-target', input, h('span.mcp-target__box', glyph('check')), ClassEmblem(g, { size: 'sm' }), h('span.mcp-target__name', g.name), h('span.mcp-target__n', plural(g.memberCount, 'alumno', 'alumnos')));
    }));
    paintSend();
  }
  const sendText = h('p.clase-new__summary');
  function paintSend() {
    const names = groups.filter((g) => targets.has(g.id)).map((g) => g.name).join(', ');
    mount(sendText, h('b', names || 'Elige al menos una clase'), h('span', [plural(questions.length, 'pregunta', 'preguntas'), due.value ? `para el ${dayLong(due.value)}` : null].filter(Boolean).join(' · ')));
    sendBtn.setDisabled(!targets.size || !questions.length);
    sendBtn.setLabel(targets.size > 1 ? `Mandar a ${targets.size} clases` : 'Mandar deberes');
  }

  function questionRow(q, i) {
    const change = Button({ label: 'Cambiar esta', icon: 'recargar', size: 'sm', variant: 'ghost', ariaLabel: `Cambiar la pregunta ${i + 1}`, dataset: { act: 'cambiar' }, onClick: () => changeOne(i) });
    return h('li.mcp-q', { dataset: { id: q.id } },
      h('div.mcp-q__head', h('span.mcp-q__n', String(i + 1)), withThumb(h('p.mcp-q__text', q.q), q.image), change),
      SoundLine(q),
      h('ul.mcp-q__options', questionLines(q).lines.map(({ mark, body, good, tag }) => h('li', { class: { 'is-right': good, 'is-plain': isNewFormat(q.t) } }, mark, h('span', body), tag ? h('span.mcp-q__ok', glyph('check'), h('span', tag)) : null))),
      h('p.mcp-q__more', q.x ? h('span', q.x) : null, h('span.mcp-q__pack', topicName(allPacks().find((p) => p.id === q.packId) ?? { name: q.packName }))));
  }

  const config = () => ({ packIds: chosen().map((p) => p.id), difficulty: what.difficulty, count: what.count, withSounds: what.sounds && control.soundsOn() });
  /** Cambia si hay que elegir las preguntas de nuevo (el número, no: se conservan las que ya estaban). */
  const keyNow = () => { const { packIds, difficulty, withSounds } = config(); return JSON.stringify([packIds, difficulty, withSounds]); };
  const fetchPreview = async (keepIds, excludeIds) => (await ctx.api.post('/groups/homework/preview', { ...config(), keepIds, excludeIds, formats: FORMATS_VERSION })).questions;

  /** Pide preguntas conservando `keepIds` (null = hueco). Devuelve true si ha podido. */
  async function refill(keepIds) {
    try {
      questions = await fetchPreview(keepIds, [...discarded].slice(-2000));
    } catch (e) {
      if (e.code !== 'not_enough_questions' || !discarded.size) { previewFailed(e); return false; }
      discarded.clear();                                 // ya han salido todas: se vuelve a empezar, sin repetir las de ahora
      try { questions = await fetchPreview(keepIds, questions.map((q) => q.id).filter((x) => !keepIds.includes(x))); toast.info('Ya habían salido todas: pueden volver a salir algunas.', { id: 'mcp-preguntas' }); } catch (again) { previewFailed(again); return false; }
    }
    mount(list, questions.map(questionRow));
    paintSend();
    return true;
  }
  function previewFailed(e) {
    if (e.code === 'not_enough_questions') { ctx.sfx.play('error'); toast.info(step === 2 ? 'No quedan más preguntas distintas con estos temas y esta dificultad.' : e.message, { id: 'mcp-preguntas', duration: 6000 }); } else actionFailed(ctx, e);
  }
  async function changeOne(i) {
    const old = questions[i].id;
    discarded.add(old);
    if (!await refill(questions.map((q, n) => (n === i ? null : q.id)))) { discarded.delete(old); return; }
    ctx.sfx.play('pop');
    const row = list.children[i];
    fx.bump(row);
    row.querySelector('[data-act="cambiar"]').focus({ preventScroll: true });
  }

  async function review() {
    if (!chosen().length) { ctx.sfx.play('error'); fx.wiggle(goText); toast.info('Elige al menos un tema.', { id: 'mcp-preguntas', icon: 'planeta' }); return; }
    // Con lo mismo elegido se conservan las que ya estaban; si ha cambiado, se eligen de nuevo.
    const key = keyNow();
    const same = key === questionsKey;
    if (!same) discarded.clear();
    if (!(same && questions.length === what.count) && !await refill(same ? questions.map((q) => q.id) : [])) return;
    questionsKey = key;
    if (!titleTouched) title.value = suggestTitle(chosen());
    goTo(2);
  }

  let stepTwo = null;
  function buildStepTwo() {
    return h('div.mcp-new__cols.mcp-new__cols--review',
      Panel({ pad: 'sm', title: 'Las preguntas', icon: 'misiones', class: 'mcp-panel', actions: allNew }, Note('info', 'Son las mismas para toda la clase, en distinto orden para cada uno.'), list),
      h('div.mcp-new__side.mcp-new__side--first', Panel({ pad: 'sm', title: 'Cuándo y para quién', icon: 'calendario', class: 'mcp-panel' }, title, due, repeat, Field('Para', classesHost))),
      h('div.clase-new__go', h('span.clase-new__go-icon', icon('misiones', { size: null })), sendText, sendBtn));
  }

  // Solo se pregunta al salir del paso 2; en el paso 1 no hay nada que perder y «atrás» funciona sin rodeos.
  const askLeave = () => sent || confirmDialog({ title: '¿Salir sin mandarlos?', message: 'Se perderán las preguntas que has elegido.', confirmLabel: 'Salir', cancelLabel: 'Seguir aquí', danger: true });
  function goTo(next) {
    step = next;
    ctx.setLeaveGuard(next === 2 ? askLeave : null);
    header.setSubtitle(next === 1 ? 'Paso 1 de 2: elige los temas.' : 'Paso 2 de 2: revisa las preguntas y mándalos.');
    stepOne ??= buildStepOne();
    if (next === 2) stepTwo ??= buildStepTwo();
    mount(body, next === 1 ? stepOne : stepTwo);
    if (next === 1) paintPacks();
    window.scrollTo({ top: 0 });
    fx.settle(body);
    // Al paso 2 el foco va al título de la pantalla (no a un campo: en la tableta saldría el teclado).
    if (next === 1) { reviewBtn.focus({ preventScroll: true }); return; }
    const heading = header.querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }

  async function send() {
    const name = title.value.trim().replace(/\s+/g, ' ');
    if (!name) { title.setError('Ponles un título.'); title.focus(); return; }
    if (!due.value) { due.setError('Elige la fecha de entrega.'); return; }
    const { packIds, difficulty } = config();
    try {
      const { homework } = await ctx.api.post('/groups/homework', { groupIds: [...targets], title: name, packIds, difficulty, questionIds: questions.map((q) => q.id), dueDay: due.value, repeatable: repeat.checked });
      sent = true;
      ctx.sfx.play('achievement');
      toast.success(homework.length > 1 ? `«${name}» mandados a ${homework.length} clases.` : `«${name}» mandados. Les saldrán al entrar.`, { icon: 'misiones', id: 'mcp-mandados' });
      if (targets.has(id)) exit(); else ctx.navigate(`/mis-clases/${homework[0].groupId}`, { replace: true });
    } catch (e) {
      const field = e.details?.field;
      if (field === 'title') { title.setError(e.message); title.focus(); } else if (field === 'dueDay') due.setError(e.message);
      else if (e.details?.reason === 'stale_questions') {
        const stale = new Set(e.details.ids);
        if (await refill(questions.map((q) => (stale.has(q.id) ? null : q.id)))) toast.info('Alguna pregunta había cambiado y la hemos sustituido. Revísalas y vuelve a mandarlos.', { id: 'mcp-preguntas', duration: 7000 });
      } else actionFailed(ctx, e);
    }
  }

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  async function load() {
    try {
      const [mine, online] = await Promise.all([ctx.api.get('/groups', { signal: ctx.signal }), ctx.api.get('/online', { signal: ctx.signal })]);
      groups = mine.groups; official = online.classPacks ?? []; own = online.customPacks ?? [];
      const group = groups.find((g) => g.id === id);
      if (!group) { mount(body, failBox(ctx, { status: 404 }, load)); return; }
      what.difficulty = control.effective(group.grade ? gradeToDifficulty(group.grade) : 2);
      const asked = ctx.query.planeta;
      if (asked && !official.some((p) => p.id === asked) && !control.packOn(asked)) toast.info('Ese planeta está apagado. Enciéndelo en el Panel del profe para poder mandarlo.', { id: 'mcp-preguntas', icon: 'pausa', duration: 7000 });
      groups.sort((a, b) => (b.id === id) - (a.id === id));                 // la clase desde la que se viene, la primera
      ctx.setTitle(`Deberes para ${group.name}`);
      header.setTitle(`Deberes para ${group.name}`);
      paintTargets();
      stepOne = buildStepOne();
      paintPacks();
      header.setSubtitle('Paso 1 de 2: elige los temas.');
      mount(body, stepOne);
      fx.stagger([...stepOne.children], { step: 60 });
    } catch (e) {
      if (e.name === 'AbortError') return;
      mount(body, failBox(ctx, e, () => { mount(body, SkeletonRows({ rows: 6 })); return load(); }));
    }
  }

  // Se apaga o se enciende algo con esta pantalla abierta: los temas y las dificultades se ponen al día sin perder lo elegido.
  async function reloadTopics() {
    if (!stepOne || sent) return;
    const online = await ctx.api.get('/online', { signal: ctx.signal }).catch(() => null);
    if (!online || ctx.signal.aborted) return;
    const same = JSON.stringify([official, own]) === JSON.stringify([online.classPacks ?? [], online.customPacks ?? []]);
    if (same && control.effective(what.difficulty) === what.difficulty && control.difficulties().length === shownDiffs && control.soundsOn() === shownSounds) return;
    official = online.classPacks ?? []; own = online.customPacks ?? [];
    what.difficulty = control.effective(what.difficulty);
    stepOne = buildStepOne();
    paintPacks();
    if (step === 1) mount(body, stepOne);
  }
  /** Se apagan las preguntas con sonido mientras se revisan: las que había se cambian por otras. */
  async function dropSounds() {
    if (step !== 2 || sent || control.soundsOn() || !questions.some((q) => q.sound)) return;
    if (!await refill(questions.map((q) => (q.sound ? null : q.id)))) return;
    questionsKey = keyNow();
    toast.info('Las preguntas con sonido se han apagado: las hemos cambiado por otras.', { id: 'mcp-preguntas', icon: 'sonido-off', duration: 7000 });
  }
  onControl(ctx, () => { reloadTopics().then(dropSounds); });
  onPacksChanged(ctx, reloadTopics);              // otro profe pone o quita un paquete de la tienda

  ctx.keys({ Escape: () => header.backButton.click() });
  load();
  fx.stagger([header, body], { step: 60 });
  return { el };
}
