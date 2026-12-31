// TriviGalaxia — EDITOR DE UN PAQUETE PROPIO · #/paquetes/:id (pantalla completa, sin cromo)
//
// Composición (css/views/paquete-editor.css):
//
//   .pqe
//     header.pqe-bar            volver · planeta + nombre (abre «Datos del paquete») · estado de guardado · Probar · Importar · Exportar
//     .pqe-body[data-pane]      3 columnas en escritorio, 2 en tableta, 1 (lista ⇄ formulario) en móvil
//       .pqe-col--list          estado y «En la tienda» (paquetes/tienda.js) + QuestionList    (paquetes/lista.js)       buscar, filtrar, reordenar, duplicar, borrar
//       .pqe-col--form          QuestionForm    (paquetes/formulario.js)  tipo, dificultad, enunciado, imagen, respuestas, explicación
//                               openImagePicker (paquetes/selector.js)    dibujos del juego o foto propia, para la pregunta o las 4 respuestas
//                               openSoundPicker (paquetes/sonidos.js)     grabar la voz, subir un archivo o elegir un sonido del juego
//       .pqe-col--prev          Preview         (paquetes/previa.js)      la tarjeta real del juego, en vivo
//     (createTrial(...).el)     «Probar paquete»: sustituye al editor mientras dura la prueba
//
// Guardado: EXPLÍCITO por pregunta («Guardar» / Ctrl+S, «Guardar y añadir otra» / Ctrl+Intro) con indicador en la barra.
// El orden y el borrado se guardan al momento (el borrado se puede deshacer). Lo que se está escribiendo se conserva
// si se recarga la página (sessionStorage) y hay aviso al salir con cambios sin guardar.
//
// ?pregunta=345 abre esa: así se llega desde una pregunta avisada (docs/AVISOS.md §8).
//
// Datos: GET /api/custom-packs/:id (+ GET /api/custom-packs para los límites) · PATCH /:id · POST|PUT|DELETE /:id/questions[/:qid] ·
//        PUT /:id/store · POST /:id/questions/reorder · POST /:id/import · GET /:id/export.

import { h, useCss, fx, plural } from '/js/core/dom.js';
import { onControl } from '/js/core/control.js';
import { Button, IconButton, BackButton, Skeleton, SkeletonRows, EmptyState, openModal, alertDialog, toast } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { createMascot, icon } from '/js/art/index.js';
import { packArt, StatusChip, packStatus, CountedField, CountedArea, cleanText, sameColors, isAbort, errorText } from './paquetes/comun.js';
import { LookPicker } from './paquetes/aspecto.js';
import { QuestionList } from './paquetes/lista.js';
import { QuestionForm } from './paquetes/formulario.js';
import { keepOf, toPayload, toDraft } from './paquetes/borrador.js';
import { Preview } from './paquetes/previa.js';
import { openImportDialog } from './paquetes/importar.js';
import { openExportDialog } from './paquetes/exportar.js';
import { createTrial } from './paquetes/probar.js';
import { openStoreDialog, storeText } from './paquetes/tienda.js';

const TRIAL_COUNT = 5;

export default async function paqueteEditor(ctx) {
  await Promise.all([useCss('/css/views/paquetes.css'), useCss('/css/views/paquete-editor.css'), useCss('/css/views/paquete-imagen.css'), useCss('/css/views/paquete-sonido.css'), useCss('/css/views/paquete-hacer.css'), useCss('/css/maps.css'), useCss('/css/hands.css')]);
  const { api, sfx } = ctx;
  const packId = /^\d{1,12}$/.test(String(ctx.params.id ?? '')) ? Number(ctx.params.id) : null;
  const draftKey = `tg:paquete-editor:${packId}`;
  const base = `/custom-packs/${packId}`;

  let pack = null, L = null, styles = [], csvColumns = [], csvExtraColumns = [];
  let selected = 'new', copyAfter = null, lastDefaults = { d: 1, t: 'multiple' };
  let saving = false, reordering = false, trial = null, shown = false, built = false, openAsked = null;
  let list = null, form = null, preview = null, bar = null, editor = null;

  const root = h('section.view--full.pqe', loadingSkeleton());

  function loadingSkeleton() {
    return h('div.pqe-loading', { aria: { busy: 'true', label: 'Cargando el paquete' } },
      Skeleton({ variant: 'block', height: '4rem' }),
      h('div.pqe-loading__cols', h('div', SkeletonRows({ rows: 6 })), Skeleton({ variant: 'block', height: '26rem' }), Skeleton({ variant: 'block', height: '18rem' })));
  }
  function problem(kind, title, text, action) {
    ctx.setLeaveGuard(null);
    root.replaceChildren(h('div.pqe-problem', EmptyState({ guide: 'lumi', kind, title, text, action })));
  }
  const backToList = () => Button({ label: 'Volver a mis paquetes', icon: 'back', href: '#/paquetes' });

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  async function load() {
    if (packId == null) { problem('generico', 'Este paquete no existe', 'Puede que la dirección esté mal escrita.', backToList()); return; }
    root.replaceChildren(loadingSkeleton());
    try {
      const [one, all] = await Promise.all([api.get(base, { signal: ctx.signal }), api.get('/custom-packs', { signal: ctx.signal })]);
      if (!all.canEdit) { problem('generico', 'Los paquetes los hacen los profes', 'Este lo hiciste tú antes y sigue guardado: puedes ver sus preguntas, descargarlo o borrarlo desde «Mis paquetes».', backToList()); return; }
      pack = one.pack; L = all.limits; styles = all.styles ?? []; csvColumns = all.csvColumns ?? []; csvExtraColumns = all.csvExtraColumns ?? [];
      pack.questions ??= [];
      build();
    } catch (e) {
      if (isAbort(e)) return;
      if (e.status === 404 || e.status === 400 || e.status === 403) problem('generico', 'No encontramos este paquete', 'Puede que lo hayas borrado o que no sea tuyo.', backToList());
      else problem(e.isNetwork ? 'conexion' : 'error', 'No hemos podido abrir el paquete', errorText(ctx, e), h('div.pqe-problem__actions', Button({ label: 'Reintentar', icon: 'recargar', onClick: () => load() }), Button({ label: 'Volver', variant: 'ghost', href: '#/paquetes' })));
    }
  }

  /** Vuelve a pedir el paquete (tras importar o si algo se ha desincronizado) y repinta sin perder la selección si sigue existiendo. */
  async function reload({ keepDraft = false } = {}) {
    const one = await api.get(base, { signal: ctx.signal });
    pack = one.pack; pack.questions ??= [];
    if (!keepDraft || (selected !== 'new' && !byId(selected))) {
      const first = pack.questions[0];
      selected = selected !== 'new' && byId(selected) ? selected : (first ? first.id : 'new');
      loadSelected();
    }
    refresh();
  }

  const byId = (id) => pack.questions.find((q) => q.id === id);
  const indexOf = (id) => pack.questions.findIndex((q) => q.id === id);
  const isFull = () => pack.questions.length >= L.maxQuestions;
  const mobile = () => window.matchMedia('(max-width: 43.99rem)').matches;
  function mergeSummary(summary) { if (summary) { const qs = summary.questions ?? pack.questions; Object.assign(pack, summary, { questions: qs }); } }

  /* ================================================================ */
  /* Construcción                                                       */
  /* ================================================================ */
  function build() {
    built = true;
    ctx.setTitle(pack.name);

    /* ---------- barra ---------- */
    const art = h('span.pqe-bar__art', { aria: { hidden: 'true' } });
    const name = h('span.pqe-bar__name');
    const statusHost = h('div.pqe-ready', { role: 'status' });
    const packBtn = h('button.pqe-bar__pack', { type: 'button', title: 'Cambiar el nombre, la descripción o el planeta', 'on:click': () => { sfx.play('click'); openSettings(); }, dataset: { pqe: 'datos' } },
      art, h('span.pqe-bar__titles', name, h('span.pqe-bar__hint', icon('editar', { size: 16 }), h('span', 'Datos del paquete'))));
    const saveState = h('span.pqe-save', { role: 'status', aria: { live: 'polite' } });
    const trialBtn = Button({ label: 'Probar', icon: 'jugar', variant: 'success', size: 'sm', class: 'pqe-bar__btn', ariaLabel: 'Probar paquete', title: 'Jugar una prueba rápida de 5 preguntas (sin premios)', attrs: { 'data-pqe': 'probar' }, onClick: () => startTrial() });
    const importBtn = Button({ label: 'Importar', icon: 'subir', variant: 'ghost', size: 'sm', class: 'pqe-bar__btn', ariaLabel: 'Importar preguntas', title: 'Importar muchas preguntas de golpe (CSV o JSON)', attrs: { 'data-pqe': 'importar' }, onClick: () => openImport() });
    const exportBtn = Button({ label: 'Exportar', icon: 'descargar', variant: 'ghost', size: 'sm', class: 'pqe-bar__btn', ariaLabel: 'Exportar paquete', title: 'Descargar el paquete (JSON o CSV)', attrs: { 'data-pqe': 'exportar' }, onClick: () => openExportDialog(ctx, pack, { note: form.dirty ? 'Lo que estás escribiendo y aún no has guardado no se incluye.' : null }) });
    const barEl = h('header.pqe-bar',
      BackButton({ label: 'Volver a mis paquetes', onClick: () => ctx.back('/paquetes'), class: 'pqe-bar__back' }),
      packBtn, saveState,
      h('div.pqe-bar__actions', { role: 'toolbar', aria: { label: 'Acciones del paquete' } }, trialBtn, importBtn, exportBtn));
    bar = { el: barEl, art, name, statusHost, saveState, trialBtn };

    /* ---------- columnas ---------- */
    list = QuestionList(ctx, {
      limits: L,
      onSelect: (id) => trySelect(id),
      onNew: () => tryNew(),
      onReorder: (ids) => reorder(ids),
      onDuplicate: (id) => duplicate(id),
      onDelete: (id) => removeQuestion(id),
    });
    form = QuestionForm(ctx, {
      limits: L,
      onChange: (draft) => { preview.update(draft); if (selected === 'new') list.setDraftRow(cleanText(draft.q)); paintSave(); persistSoon(); },
      onSave: ({ andNew }) => save({ andNew }),
      onDiscard: () => discard(),
      onBack: () => showPane('lista'),
    });
    preview = Preview(ctx, { pack });
    const tips = tipsStrip();
    editor = h('div.pqe-body', { dataset: { pane: 'lista' } },
      h('div.pqe-col.pqe-col--list', statusHost, list),
      h('div.pqe-col.pqe-col--form', tips, form),
      h('div.pqe-col.pqe-col--prev', preview));
    root.replaceChildren(barEl, editor);

    /* ---------- selección inicial (o borrador recuperado tras recargar) ---------- */
    const stored = readStored(), wanted = Number(ctx.query?.pregunta) || null;
    if (stored && (stored.draft.id == null || byId(stored.draft.id))) {
      selected = stored.draft.id ?? 'new';
      copyAfter = stored.copyAfter && byId(stored.copyAfter) ? stored.copyAfter : null;
      loadSelected({ draft: stored.draft });
      showPane('form', { focus: false });
      toast('Hemos recuperado lo que estabas escribiendo.', { type: 'info', id: 'pqe-recuperado' });
      if (byId(wanted) && wanted !== selected) openAsked = () => trySelect(wanted);      // antes pregunta qué hacer con lo escrito
    } else {
      clearStored();
      selected = byId(wanted) ? wanted : pack.questions.length ? pack.questions[0].id : 'new';      // (?nuevo=1 llega con el paquete recién creado, que está vacío)
      loadSelected();
      if (!pack.questions.length || byId(wanted)) showPane('form', { focus: false });
    }
    if (wanted && !byId(wanted)) toast.info('Esa pregunta ya no está en el paquete.', { id: 'pqe-recuperado' });
    refresh();

    /* ---------- atajos, guarda de salida y archivo pendiente de importar ---------- */
    ctx.keys({
      'mod+s': () => { if (!trial) save({ andNew: false }); },
      'mod+enter': () => { if (!trial) save({ andNew: true }); },
    }, { allowInInputs: true });
    ctx.setLeaveGuard(() => (!ctx.session.authed || trial ? true : resolveDirty({ leaving: true })));
    ctx.on(window, 'beforeunload', (e) => { if (form?.dirty && ctx.session.authed) { persistNow(); e.preventDefault(); e.returnValue = ''; } });

    fx.stagger([bar.el, ...editor.children], { step: 60 });
    if (shown) enter();
  }

  function enter() {
    // Archivo CSV elegido en #/paquetes: se abre aquí, ya comprobado (después de mostrarse la vista: al navegar se cierran los diálogos).
    const pending = ctx.store.get('paquetes:importar');
    if (pending?.text) { ctx.store.set('paquetes:importar', null); openImportDialog(ctx, importOptions({ text: pending.text, fileName: pending.fileName, autoCheck: true })); }
    if (openAsked) { openAsked(); openAsked = null; return; }
    if (!mobile() && !document.querySelector('.modal')) form.focusFirst();
    if (ctx.query?.pregunta) root.querySelector(`.pqe-row[data-id="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  /** Franja de bienvenida (solo la primera vez; se guarda con POST /api/me/flags). */
  function tipsStrip() {
    if (ctx.session.me?.flags?.customPacksIntroSeen) return null;
    const lumi = createMascot({ size: 64, mood: 'wave' });
    ctx.onCleanup(() => lumi.destroy());
    const strip = h('aside.pqe-tips', { aria: { label: 'Cómo funciona el editor' } },
      h('div.pqe-tips__lumi', lumi.el),
      h('p.pqe-tips__text', h('b', '¡Tu taller de preguntas! '), 'Elige el tipo de pregunta, escríbela y guarda. En las del mapa, el reloj y pagar, haz tú la respuesta y el enunciado se propone solo. La vista previa te enseña cómo le saldrá al jugador.'),
      Button({ label: 'Entendido', size: 'sm', variant: 'ghost', class: 'pqe-tips__ok', onClick: async () => {
        fx.popOut(strip, { duration: 180 }).then(() => strip.remove());
        try { await api.post('/me/flags', { key: 'customPacksIntroSeen', value: true }); ctx.session.refresh?.(); } catch { /* no pasa nada: volverá a salir */ }
      } }));
    return strip;
  }

  /* ================================================================ */
  /* Pintar                                                             */
  /* ================================================================ */
  function refresh() {
    bar.art.replaceChildren(packArt(pack, { size: null }));
    bar.name.textContent = pack.name;
    paintStatus();
    const n = pack.questions.length;
    bar.trialBtn.title = n ? `Jugar una prueba rápida de ${Math.min(TRIAL_COUNT, n)} ${Math.min(TRIAL_COUNT, n) === 1 ? 'pregunta' : 'preguntas'} (sin premios)` : 'Escribe alguna pregunta para poder probar el paquete';
    list.set(pack.questions, { selected, draftRow: selected === 'new' ? cleanText(form.draft.q) : null });
    list.setFull(isFull());
    form.setFull(selected === 'new' ? pack.questions.length >= L.maxQuestions - 1 : isFull());
    if (selected !== 'new') form.setNumber(indexOf(selected) + 1);
    preview.setPack(pack);
    paintSave();
  }

  /** ¿Se puede jugar ya? También cambia si se apagan las preguntas con sonido. */
  function paintStatus() {
    const st = packStatus(pack, L);
    bar.statusHost.replaceChildren(StatusChip(pack, L), h('span.pqe-ready__text', st.ready ? 'Ya puedes usarlo en el Modo clase, en deberes y en tus partidas.' : st.muted ? 'Enciéndelas en el Panel del profe para poder jugarlo.' : `Con ${st.min} preguntas ya se puede jugar.`), storeLine());
  }
  onControl(ctx, paintStatus);

  /** «En la tienda»: su precio y quién lo tiene, el botón para ponerlo o lo que falta. */
  function storeLine() {
    const { store } = pack;
    if (!store.on && !store.canPublish) return h('span.pqe-ready__text.pqe-ready__store', icon('tienda', { size: 18 }), h('span', st10(store.missing)));
    return h('div.pqe-ready__store',
      Button({ label: store.on ? 'En la tienda' : 'Poner en la tienda', icon: 'tienda', size: 'sm', variant: store.on ? 'success' : 'secondary', attrs: { 'data-pqe': 'tienda' }, title: store.on ? 'Cambiar el precio o quitarlo de la tienda' : 'Elegir su precio y ponerlo a la venta', onClick: () => openStoreDialog(ctx, pack, { onChange: (p) => { mergeSummary(p); refresh(); } }) }),
      store.on ? h('span.pqe-ready__text', storeText(store)) : null);
  }
  const st10 = (n) => `Con ${n === 1 ? '1 pregunta más' : `${n} preguntas más`} podrás ponerlo en la tienda.`;

  let saveKind = 'saved';
  function paintSave(kind) {
    if (kind) saveKind = kind;
    const state = saving || reordering ? 'saving' : form.dirty ? 'dirty' : (saveKind === 'error' ? 'error' : 'saved');
    const map = {
      saved: ['check', 'Todo guardado'],
      dirty: ['info', 'Cambios sin guardar'],
      saving: ['dots', 'Guardando…'],
      error: ['warn', 'No se ha guardado'],
    };
    if (bar.saveState.dataset.state === state) return;
    bar.saveState.dataset.state = state;
    bar.saveState.replaceChildren(glyph(map[state][0]), h('span', map[state][1]));
  }

  function showPane(pane, { focus = true } = {}) {
    editor.dataset.pane = pane;
    if (!mobile()) return;
    window.scrollTo({ top: 0 });
    if (!focus) return;
    if (pane === 'form') form.focusFirst(); else if (selected !== 'new') list.focusRow(selected); else list.focusNew();
  }

  /** Carga en el formulario la pregunta seleccionada (o una nueva). */
  function loadSelected({ draft = null, copy = null } = {}) {
    if (selected === 'new') form.load(null, { defaults: lastDefaults, draft, copy });
    else form.load(byId(selected), { number: indexOf(selected) + 1, draft });
    preview.update(form.draft);
  }

  /* ================================================================ */
  /* Borrador que sobrevive a una recarga                               */
  /* ================================================================ */
  let persistTimer = 0;
  function readStored() { try { const v = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null'); return v?.draft && Array.isArray(v.draft.o) ? v : null; } catch { return null; } }
  function clearStored() { clearTimeout(persistTimer); try { sessionStorage.removeItem(draftKey); } catch { /* */ } }
  function persistNow() {
    clearTimeout(persistTimer);
    try { if (form.dirty) sessionStorage.setItem(draftKey, JSON.stringify({ draft: form.draft, copyAfter })); else sessionStorage.removeItem(draftKey); } catch { /* modo privado: sin borrador */ }
  }
  function persistSoon() { clearTimeout(persistTimer); persistTimer = setTimeout(persistNow, 250); }

  /* ================================================================ */
  /* Selección y cambios sin guardar                                    */
  /* ================================================================ */
  /** Pregunta qué hacer con lo no guardado. Resuelve 'save' | 'discard' | 'stay'. */
  function askUnsaved({ leaving = false } = {}) {
    return new Promise((resolve) => {
      let m;
      const what = form.isNew ? 'la pregunta nueva' : `la pregunta ${indexOf(selected) + 1}`;
      m = openModal({
        title: 'Tienes cambios sin guardar', size: 'sm', role: 'alertdialog', hero: icon('editar', { size: 84 }), class: 'pqe-unsaved',
        content: h('p', `¿Qué hacemos con lo que has escrito en ${what}?`),
        actions: [
          Button({ label: 'Guardar', icon: 'check', variant: 'primary', attrs: { 'data-autofocus': '', 'data-pqe': 'dlg-guardar' }, onClick: () => m.close('save') }),
          Button({ label: 'Descartar', variant: 'danger', attrs: { 'data-pqe': 'dlg-descartar' }, onClick: () => m.close('discard') }),
          Button({ label: leaving ? 'Quedarme aquí' : 'Seguir editando', variant: 'ghost', attrs: { 'data-pqe': 'dlg-seguir' }, onClick: () => m.close('stay') }),
        ],
        onClose: (r) => resolve(r ?? 'stay'),
      });
    });
  }
  /** true si se puede seguir (no había cambios, se han guardado o se han descartado). */
  let asking = null;
  function resolveDirty(opts) {
    if (!form?.dirty) return true;
    asking ??= (async () => {
      try {
        const answer = await askUnsaved(opts);
        if (answer === 'save') return await save({ andNew: false, quiet: true });
        if (answer === 'discard') { dropDraft(); return true; }
        return false;
      } finally { asking = null; }
    })();
    return asking;
  }
  function dropDraft() {
    clearStored(); copyAfter = null;
    if (selected === 'new') form.load(null, { defaults: lastDefaults }); else form.load(byId(selected), { number: indexOf(selected) + 1 });
    preview.update(form.draft); list.setDraftRow(selected === 'new' ? '' : null); paintSave('saved');
  }
  function discard() {
    sfx.play('back');
    dropDraft();
    toast('Cambios descartados.', { type: 'info', id: 'pqe-descartado', duration: 2200 });
    form.focusFirst();
  }

  async function trySelect(id) {
    if (id === selected) { showPane('form'); return; }
    if (!(await resolveDirty())) return;
    if (id !== 'new' && !byId(id)) return;
    selected = id; copyAfter = null;
    loadSelected();
    refresh();
    showPane('form');
    if (!mobile()) form.focusFirst();
  }
  async function tryNew() {
    if (selected === 'new' && !form.dirty) { showPane('form'); form.focusFirst(); return; }
    if (!(await resolveDirty())) return;
    if (fullNotice()) return;
    selected = 'new'; copyAfter = null;
    loadSelected();
    refresh();
    showPane('form'); form.focusFirst();
  }
  function fullNotice() {
    if (!isFull()) return false;
    alertDialog({ title: 'El paquete está lleno', icon: 'mochila', message: `Caben ${L.maxQuestions} preguntas y ya las tienes todas. Borra alguna o crea otro paquete para seguir.`, okLabel: 'Entendido' });
    return true;
  }

  /* ================================================================ */
  /* Guardar                                                            */
  /* ================================================================ */
  /** Guarda la pregunta del formulario. Devuelve true si se ha guardado (o no hacía falta). */
  async function save({ andNew = false, quiet = false } = {}) {
    if (saving || !built) return false;
    const draft = form.draft;
    if (!form.dirty && draft.id) {                      // nada que guardar
      if (andNew) { await tryNew(); return true; }
      fx.bump(bar.saveState); return true;
    }
    saving = true; form.setBusy(true, andNew); paintSave();
    list.flushOrder(); await reorderIdle();
    try {
      const body = toPayload(draft);
      const res = draft.id ? await api.put(`${base}/questions/${draft.id}`, body) : await api.post(`${base}/questions`, body);
      const q = res.question;
      lastDefaults = { d: q.d, t: q.t, keep: keepOf(draft) };
      if (draft.id) pack.questions[indexOf(draft.id)] = q;
      else {
        pack.questions.push(q);
        if (copyAfter && byId(copyAfter)) {             // una copia va justo detrás de su original
          const from = pack.questions.length - 1, to = indexOf(copyAfter) + 1;
          if (to < from) { pack.questions.splice(to, 0, pack.questions.splice(from, 1)[0]); queueReorder(); }
        }
      }
      mergeSummary(res.pack);
      copyAfter = null; clearStored();
      saving = false; form.setBusy(false);
      sfx.play('pop');
      if (andNew && !isFull()) {
        selected = 'new';
        form.load(null, { defaults: lastDefaults });
        preview.update(form.draft);
        refresh(); list.flash(q.id);
        form.focusFirst();
        toast.success(`Pregunta ${indexOf(q.id) + 1} guardada. ¡A por la siguiente!`, { id: 'pqe-guardada', duration: 2200, sound: false });
      } else {
        selected = q.id;
        form.commit(q, indexOf(q.id) + 1);
        preview.update(form.draft);
        refresh(); list.flash(q.id);
        if (!quiet) toast.success(andNew ? 'Guardada. El paquete ya está lleno.' : 'Pregunta guardada.', { id: 'pqe-guardada', duration: 2000, sound: false });
      }
      paintSave('saved'); fx.bump(bar.saveState);
      celebrateIfReady();
      return true;
    } catch (e) {
      saving = false; form.setBusy(false);
      if (isAbort(e)) return false;
      if (e.status === 404 && draft.id) {               // la pregunta ya no existe (borrada en otra pestaña)
        toast.error('Esa pregunta ya no existe. La guardamos como nueva si vuelves a pulsar «Guardar».');
        pack.questions = pack.questions.filter((x) => x.id !== draft.id);
        selected = 'new'; form.load(null, { defaults: lastDefaults, draft: { ...draft, id: null } }); refresh();
      } else if (e.code === 'validation' || e.status === 409 || e.status === 400) {
        showPane('form', { focus: false });                       // antes: en el móvil sube arriba del todo y el fallo quedaría fuera de la vista
        form.setErrors(e);
      } else {
        toast.error(errorText(ctx, e), { id: 'pqe-error' });
      }
      paintSave(e.code === 'validation' || e.status === 409 ? 'saved' : 'error');
      return false;
    }
  }

  let wasPlayable = null, couldPublish = null;
  const remember = () => { wasPlayable = !!pack.playable; couldPublish = pack.store.canPublish; };
  function celebrateIfReady() {
    if (wasPlayable === false && pack.playable) {
      sfx.play('achievement'); ctx.particles.confetti({ count: 70 });
      toast.success('¡Tu paquete ya se puede jugar! Úsalo en el Modo clase o en unos deberes.', { id: 'pqe-listo', duration: 6000 });
    }
    if (couldPublish === false && pack.store.canPublish && !pack.store.on) {
      sfx.play('achievement');
      toast.success('¡Ya tiene bastantes preguntas para ponerlo en la tienda!', { id: 'pq-tienda', icon: 'tienda', duration: 8000, action: { label: 'Ponerlo', onClick: () => openStoreDialog(ctx, pack, { onChange: (p) => { mergeSummary(p); refresh(); } }) } });
    }
    remember();
  }

  /* ================================================================ */
  /* Reordenar (se guarda al momento, en serie)                         */
  /* ================================================================ */
  let reorderP = Promise.resolve(), reorderWanted = false;
  const reorderIdle = () => reorderP;
  function reorder(ids) {
    const map = new Map(pack.questions.map((q) => [q.id, q]));
    if (ids.length !== map.size || ids.some((id) => !map.has(id))) { refresh(); return; }
    pack.questions = ids.map((id) => map.get(id));
    refresh();
    queueReorder();
  }
  function queueReorder() {
    if (reorderWanted) return;
    reorderWanted = true;
    reorderP = reorderP.then(async () => {
      reorderWanted = false;
      const order = pack.questions.map((q) => q.id);
      reordering = true; paintSave();
      try {
        const res = await api.post(`${base}/questions/reorder`, { order });
        if (!reorderWanted && res.pack?.questions) {
          const map = new Map(pack.questions.map((q) => [q.id, q]));
          for (const q of res.pack.questions) { const mine = map.get(q.id); if (mine) mine.position = q.position; }
        }
      } catch (e) {
        if (isAbort(e)) return;
        toast.error(`No se ha podido guardar el orden. ${errorText(ctx, e)}`, { id: 'pqe-orden' });
        try { await reload({ keepDraft: true }); } catch { /* seguirá con el orden local */ }
      } finally { reordering = false; paintSave(); }
    });
  }

  /* ================================================================ */
  /* Duplicar y borrar (con deshacer)                                   */
  /* ================================================================ */
  async function duplicate(id) {
    const q = byId(id);
    if (!q || !(await resolveDirty())) return;
    if (fullNotice()) return;
    selected = 'new'; copyAfter = id;
    loadSelected({ copy: q });
    refresh(); persistSoon();
    showPane('form', { focus: false });
    form.focusFirst({ select: true });
    toast('Copia lista. Cambia el enunciado y guarda.', { type: 'info', id: 'pqe-copia', duration: 3200 });
  }

  async function removeQuestion(id) {
    const i = indexOf(id), q = byId(id);
    if (!q) return;
    list.flushOrder(); await reorderIdle();
    try {
      const res = await api.del(`${base}/questions/${id}`);
      mergeSummary(res.pack);
    } catch (e) {
      if (isAbort(e)) return;
      if (e.details?.reason === 'store_min_questions') { alertDialog({ title: 'Está en la tienda', icon: 'tienda', message: `Mientras se vende necesita al menos ${e.details.min} preguntas. Añade otra antes de borrar esta, o quítalo de la tienda un momento.`, okLabel: 'Entendido' }); return; }
      if (e.status !== 404) { toast.error(errorText(ctx, e), { id: 'pqe-error' }); return; }
    }
    pack.questions = pack.questions.filter((x) => x.id !== id);
    pack.questionCount = pack.questions.length;
    if (copyAfter === id) copyAfter = null;
    if (selected === id) {
      clearStored();
      const next = pack.questions[i] ?? pack.questions[i - 1];
      selected = next ? next.id : 'new';
      loadSelected();
    }
    remember();
    refresh();
    if (selected !== 'new') list.focusRow(selected); else list.focusNew();
    let undone = false;
    toast(`Pregunta ${i + 1} borrada.`, {
      type: 'info', icon: 'borrar', id: 'pqe-borrada', duration: 9000,
      action: { label: 'Deshacer', onClick: () => { if (!undone) { undone = true; undoDelete(q, i); } } },
    });
  }
  async function undoDelete(q, i) {
    try {
      const res = await api.post(`${base}/questions`, toPayload(toDraft(q)));
      mergeSummary(res.pack);
      const at = Math.min(i, pack.questions.length);
      pack.questions.splice(at, 0, res.question);
      if (at < pack.questions.length - 1) queueReorder();
      remember();
      refresh(); list.flash(res.question.id);
      sfx.play('pop');
      toast.success('Pregunta recuperada.', { id: 'pqe-borrada', duration: 2200, sound: false });
    } catch (e) {
      if (!isAbort(e)) toast.error(`No se ha podido recuperar. ${errorText(ctx, e)}`, { id: 'pqe-borrada' });
    }
  }

  /* ================================================================ */
  /* Datos del paquete                                                  */
  /* ================================================================ */
  function openSettings() {
    let m, busy = false;
    const name = CountedField({ label: 'Nombre', value: pack.name, max: L.nameMax, hint: `Entre ${L.nameMin} y ${L.nameMax} letras.`, autofocus: true, onEnter: () => saveBtn.press() });
    const desc = CountedArea({ label: 'Descripción', optional: true, value: pack.description ?? '', max: L.descriptionMax, rows: 2, hint: 'Una frase para acordarte de qué trata.', onEnter: () => saveBtn.press() });
    const look = LookPicker({ colors: pack.colors, style: pack.style, styles, seed: pack.packId });
    const saveBtn = Button({
      label: 'Guardar', icon: 'check', attrs: { 'data-pqe': 'datos-guardar' },
      onClick: async () => {
        if (busy) return;
        const changes = {};
        if (cleanText(name.value) !== pack.name) changes.name = name.value;
        if (cleanText(desc.value) !== (pack.description ?? '')) changes.description = desc.value;
        const lk = look.value;
        if (!sameColors(lk.colors, pack.colors)) changes.colors = lk.colors;
        if (lk.style !== pack.style) changes.style = lk.style;
        if (!Object.keys(changes).length) { m.close(); return; }
        busy = true;
        try {
          const res = await api.patch(base, changes);
          mergeSummary(res.pack);
          ctx.setTitle(pack.name);
          refresh(); preview.update(form.draft);
          m.close();
          sfx.play('pop'); fx.bump(bar.art);
          toast.success('Datos del paquete guardados.', { id: 'pqe-datos', duration: 2200, sound: false });
        } catch (e) {
          if (isAbort(e)) return;
          const errs = e.details?.errors ?? (e.details?.field ? [{ field: e.details.field, message: e.message }] : []);
          const mine = errs.filter((x) => x.field === 'name' || x.field === 'description');
          if (mine.length) { for (const x of mine) (x.field === 'name' ? name : desc).setError(x.message); (mine[0].field === 'name' ? name : desc).focus(); }
          else toast.error(errorText(ctx, e));
        } finally { busy = false; }
      },
    });
    m = openModal({
      title: 'Datos del paquete', size: 'lg', align: 'left', class: 'pq-wiz-modal pqe-settings',
      content: h('div.pq-wiz', h('div.pq-wiz__pane', name, desc, look)),
      actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close() }), saveBtn],
    });
  }

  /* ================================================================ */
  /* Importar y probar                                                  */
  /* ================================================================ */
  function importOptions(initial = null) {
    return {
      pack, limits: L, csvColumns, csvExtraColumns, initial,
      onImported: async (report) => {
        try { mergeSummary(report.pack); await reload(); celebrateIfReady(); } catch (e) { if (!isAbort(e)) toast.error(errorText(ctx, e)); }
      },
    };
  }
  async function openImport() {
    if (!(await resolveDirty())) return;
    remember();
    openImportDialog(ctx, importOptions());
  }

  async function startTrial() {
    if (trial) return;
    if (!pack.questions.length) {
      toast('Escribe alguna pregunta y podrás probar el paquete.', { type: 'info', id: 'pqe-prueba' });
      fx.wiggle(bar.trialBtn); showPane('form');
      return;
    }
    if (!(await resolveDirty())) return;
    list.flushOrder();
    bar.el.hidden = true; editor.hidden = true;
    root.classList.add('is-trial');
    trial = createTrial(ctx, { pack, questions: pack.questions, count: TRIAL_COUNT, onExit: ({ editId } = {}) => stopTrial(editId) });
    root.appendChild(trial.el);
    window.scrollTo({ top: 0 });
    trial.start();
  }
  function stopTrial(editId) {
    if (!trial) return;
    trial.destroy(); trial = null;
    root.classList.remove('is-trial');
    bar.el.hidden = false; editor.hidden = false;
    if (editId && byId(editId)) { selected = editId; loadSelected(); refresh(); showPane('form'); list.flash(editId); }
    else bar.trialBtn.focus({ preventScroll: true });
    fx.settle(editor);
  }

  load().then(() => { if (pack) remember(); });

  return {
    el: root,
    onShow() { shown = true; if (built) enter(); },
    destroy() {
      clearTimeout(persistTimer);
      if (built) { try { persistNow(); } catch { /* */ } }
      trial?.destroy(); list?.destroy(); preview?.destroy();
    },
  };
}
