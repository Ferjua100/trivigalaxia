// TriviGalaxia — lista de preguntas del editor de paquetes (#/paquetes/:id).
//
//   const list = QuestionList(ctx, { limits, onSelect(id), onNew(), onReorder(ids), onDuplicate(id), onDelete(id) });
//   list.set(questions, { selected, draftRow })   repinta (draftRow: texto de la fila «nueva, sin guardar» o null)
//   list.setSelected(id | 'new' | null) · list.flash(id) · list.focusRow(id)
//
// Buscador + filtro por dificultad. Reordenar: arrastrando el asa (ratón o dedo), con ↑/↓ sobre el asa o con los
// botones «Subir» / «Bajar» de la pregunta elegida. Con un filtro o una búsqueda puestos no se puede reordenar
// (no se vería el orden real) y se explica.

import { h, fmtNumber, fx } from '/js/core/dom.js';
import { Button, IconButton, PictureThumb } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { MapThumb } from '/js/ui/map.js';
import { HandsThumb } from '/js/ui/hands-thumb.js';
import { icon, createMascot } from '/js/art/index.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { isHands } from '/shared/hands.js';
import { hasImage, KIND_NAMES } from './comun.js';
import { rightText, shown } from './jugable.js';
import { TYPES, TypeArt } from './tipos.js';

const fold = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Dibujo de la fila: el de la pregunta, el de la respuesta buena o el de la primera tarjeta. */
const pictureOf = (q) => q.image ?? q.optionImages?.[q.a] ?? [...(q.left ?? []), ...(q.right ?? []), ...(q.items ?? [])].find((card) => card.image)?.image ?? null;
/** Todo lo que se puede buscar de una pregunta. */
const wordsOf = (q) => [q.q, q.x, q.say, ...(q.o ?? []), ...(q.l ?? []), ...(q.r ?? []), ...(q.t === 'write' ? [q.a, ...(q.ok ?? [])] : []), ...(q.t === 'tap' || isHands(q) ? [rightText(q)] : [])].join(' ');
/** Lo que se ve a la derecha de la fila: su imagen o, si no lleva, el mapa con lo que hay que tocar, el reloj en hora. */
function thumbOf(q) {
  if (hasImage(q)) return PictureThumb(pictureOf(q), { size: 'xs', decorative: true });
  if (q.t === 'tap') return MapThumb(shown(q), { correct: q.correct, size: 'xs' });
  return q.t === 'clock' ? HandsThumb(q, { answer: q.solution.right[0], size: 'xs' }) : null;
}

export function QuestionList(ctx, { limits, onSelect, onNew, onReorder, onDuplicate, onDelete }) {
  let questions = [], selected = null, draftRow = null, filter = 0, term = '';
  let lumi = null;

  /* ---------- cabecera ---------- */
  const count = h('span.pqe-list__count', '0');
  const newBtn = Button({ label: 'Nueva', icon: 'anadir', size: 'sm', variant: 'primary', class: 'pqe-list__new', title: 'Nueva pregunta', attrs: { 'data-pqe': 'nueva' }, onClick: () => onNew?.() });
  const head = h('header.pqe-list__head', h('div.pqe-list__heading', h('h2.pqe-list__title', 'Preguntas'), count), newBtn);

  /* ---------- buscador y filtro ---------- */
  const search = h('input.pqe-search__input', { type: 'search', placeholder: 'Buscar en las preguntas', autocomplete: 'off', enterkeyhint: 'search', aria: { label: 'Buscar en las preguntas' } });
  const clearBtn = h('button.pqe-search__clear', { type: 'button', aria: { label: 'Borrar la búsqueda' }, 'on:click': () => { search.value = ''; term = ''; clearBtn.hidden = true; paint(); search.focus(); } }, glyph('close'));
  clearBtn.hidden = true;
  search.addEventListener('input', () => { term = fold(search.value.trim()); clearBtn.hidden = !search.value; paint(); });
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape' && search.value) { e.stopPropagation(); clearBtn.click(); } });
  const searchBox = h('div.pqe-search', h('span.pqe-search__icon', { aria: { hidden: 'true' } }, icon('buscar', { size: 20 })), search, clearBtn);

  const chips = [0, 1, 2, 3].map((d) => h('button.pqe-filter', {
    type: 'button', role: 'radio', aria: { checked: String(d === 0) }, tabindex: d === 0 ? '0' : '-1', dataset: { d: String(d) },
    'on:click': () => { if (filter !== d) ctx.sfx.play('select'); setFilter(d); },
  }, d ? h('span.pqe-filter__dot', { aria: { hidden: 'true' } }) : null, h('span.pqe-filter__name', d ? DIFFICULTIES[d].name : 'Todas'), h('b.pqe-filter__n', '0')));
  const filterBar = h('div.pqe-filters', { role: 'radiogroup', aria: { label: 'Filtrar por dificultad' } }, chips);
  filterBar.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault(); ctx.sfx.play('select');
    setFilter((filter + dir + 4) % 4); chips[filter].focus();
  });
  function setFilter(d) {
    filter = d;
    chips.forEach((c, i) => { c.setAttribute('aria-checked', String(i === d)); c.tabIndex = i === d ? 0 : -1; });
    paint();
  }

  const note = h('p.pqe-list__note', { role: 'status' }); note.hidden = true;
  const live = h('p.sr-only', { role: 'status', aria: { live: 'polite' } });
  const rows = h('ol.pqe-rows', { aria: { label: 'Preguntas del paquete' } });
  const empty = h('div.pqe-list__empty'); empty.hidden = true;
  const scroller = h('div.pqe-list__scroll', rows, empty);
  const el = h('section.pqe-list', { aria: { label: 'Lista de preguntas' } }, head, h('div.pqe-list__tools', searchBox, filterBar, note), scroller, live);

  const filtered = () => !!term || filter !== 0;
  const visible = () => questions.filter((q) => (filter === 0 || q.d === filter) && (!term || fold(wordsOf(q)).includes(term)));
  const indexOf = (id) => questions.findIndex((q) => q.id === id);

  /* ---------- fila ---------- */
  function row(q) {
    const n = indexOf(q.id) + 1;
    const isSel = selected === q.id;
    const locked = filtered(), thumb = thumbOf(q);
    const handle = h('button.pqe-row__handle', {
      type: 'button', disabled: locked || questions.length < 2, title: locked ? 'Quita el filtro para cambiar el orden' : 'Arrastra para cambiar el orden (o usa las flechas ↑ ↓)',
      aria: { label: `Mover la pregunta ${n}. Usa las flechas arriba y abajo.` }, dataset: { pqe: 'asa' },
    }, grip());
    handle.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault(); e.stopPropagation();
      move(q.id, e.key === 'ArrowUp' ? -1 : 1, { focusHandle: true });
    });
    handle.addEventListener('pointerdown', (e) => startDrag(e, q.id, li, handle));
    const main = h('button.pqe-row__main', { type: 'button', aria: { current: isSel ? 'true' : undefined, label: `Pregunta ${n}: ${q.q}` }, dataset: { pqe: 'fila' }, 'on:click': () => { ctx.sfx.play('click'); onSelect?.(q.id); } },
      h('span.pqe-row__num.t-num', { aria: { hidden: 'true' } }, String(n)),
      h('span.pqe-row__text',
        h('span.pqe-row__q', q.q),
        h('span.pqe-row__meta',
          h('span', { class: ['pqe-row__diff', `pqe-row__diff--${q.d}`], title: DIFFICULTIES[q.d]?.name }, h('span.pqe-filter__pips', { aria: { hidden: 'true' } }, [1, 2, 3].map((k) => h('i', { class: k <= q.d ? 'is-on' : null }))), h('span.sr-only', DIFFICULTIES[q.d]?.name)),
          h('span.pqe-row__kind', TypeArt(q.t), q.t === 'tap' || q.t === 'clock' ? TYPES[q.t].name : KIND_NAMES[q.t]),
          q.snd ? h('span.pqe-row__snd', { title: 'Lleva sonido' }, icon('sonido-on', { size: 18 }), h('span.sr-only', 'Lleva sonido')) : null,
          h('span.pqe-row__ans', glyph('check'), h('span', rightText(q))))),
      thumb ? h('span.pqe-row__pic', { class: { 'is-task': !hasImage(q) } }, thumb) : null);
    const li = h('li.pqe-row', { class: { 'is-selected': isSel }, dataset: { id: String(q.id) } }, handle, main);
    if (isSel) {
      const i = indexOf(q.id);
      li.appendChild(h('div.pqe-row__actions', { role: 'group', aria: { label: `Acciones de la pregunta ${n}` } },
        IconButton({ icon: 'flecha-arriba', label: 'Subir', size: 'sm', disabled: locked || i === 0, onClick: () => move(q.id, -1, { focusAction: 0 }), attrs: { 'data-pqe': 'subir' } }),
        IconButton({ icon: 'flecha-abajo', label: 'Bajar', size: 'sm', disabled: locked || i === questions.length - 1, onClick: () => move(q.id, 1, { focusAction: 1 }), attrs: { 'data-pqe': 'bajar' } }),
        IconButton({ label: 'Duplicar', icon: 'copiar', size: 'sm', onClick: () => onDuplicate?.(q.id), attrs: { 'data-pqe': 'duplicar' } }),
        IconButton({ label: 'Borrar', icon: 'borrar', size: 'sm', class: 'pqe-row__del', onClick: () => onDelete?.(q.id), attrs: { 'data-pqe': 'borrar' } })));
    }
    return li;
  }
  const grip = () => h('span.pqe-row__grip', { aria: { hidden: 'true' } }, h('i'), h('i'), h('i'), h('i'), h('i'), h('i'));

  /* ---------- pintar ---------- */
  function paint() {
    const list = visible();
    const max = limits.maxQuestions;
    count.textContent = questions.length >= max ? `${fmtNumber(questions.length)} de ${fmtNumber(max)} · lleno` : `${fmtNumber(questions.length)} de ${fmtNumber(max)}`;
    count.classList.toggle('is-full', questions.length >= max);
    count.title = questions.length >= max ? 'El paquete está lleno' : `Caben ${fmtNumber(max - questions.length)} más`;
    const counts = [questions.length, 0, 0, 0];
    for (const q of questions) counts[q.d]++;
    chips.forEach((c, i) => { c.querySelector('.pqe-filter__n').textContent = String(counts[i]); c.setAttribute('aria-label', `${i ? DIFFICULTIES[i].name : 'Todas'}: ${counts[i]}`); });
    el.classList.toggle('is-empty', questions.length === 0);

    const kids = list.map(row);
    if (draftRow != null && !filtered()) {
      kids.push(h('li.pqe-row.pqe-row--draft', { class: { 'is-selected': selected === 'new' }, dataset: { id: 'new' } },
        h('span.pqe-row__handle.pqe-row__handle--none', { aria: { hidden: 'true' } }, glyph('plus')),
        h('button.pqe-row__main', { type: 'button', aria: { current: selected === 'new' ? 'true' : undefined }, 'on:click': () => onSelect?.('new') },
          h('span.pqe-row__num.t-num', { aria: { hidden: 'true' } }, String(questions.length + 1)),
          h('span.pqe-row__text', h('span.pqe-row__q', draftRow || 'Nueva pregunta'), h('span.pqe-row__meta', h('span.pqe-row__kind', 'Sin guardar'))))));
    }
    // repintar no debe robar el foco (p. ej. al guardar el orden mientras se mueve una fila con el teclado)
    const active = document.activeElement;
    const keep = active && rows.contains(active) ? { id: active.closest('.pqe-row')?.dataset.id, sel: active.dataset.pqe ? `[data-pqe="${active.dataset.pqe}"]` : '.pqe-row__main' } : null;
    rows.replaceChildren(...kids);
    if (keep?.id) { const again = rows.querySelector(`.pqe-row[data-id="${keep.id}"] ${keep.sel}`); if (again && !again.disabled) again.focus({ preventScroll: true }); }

    note.hidden = !filtered() || questions.length === 0;
    if (!note.hidden) note.textContent = list.length ? `${list.length === 1 ? 'Se ve 1 pregunta' : `Se ven ${list.length} preguntas`} de ${questions.length}. Quita el filtro para cambiar el orden.` : '';
    if (!note.textContent) note.hidden = true;

    if (questions.length === 0 && draftRow == null) showEmpty('none');
    else if (questions.length === 0) showEmpty('first');
    else if (!list.length) showEmpty('nomatch');
    else showEmpty(null);
  }
  function showEmpty(kind) {
    empty.hidden = !kind;
    if (lumi) { lumi.destroy(); lumi = null; }
    if (!kind) { empty.replaceChildren(); return; }
    if (kind === 'nomatch') {
      empty.replaceChildren(h('p.pqe-list__empty-text', 'Ninguna pregunta coincide con lo que buscas.'),
        Button({ label: 'Ver todas', variant: 'ghost', size: 'sm', onClick: () => { search.value = ''; term = ''; clearBtn.hidden = true; setFilter(0); } }));
      return;
    }
    lumi = createMascot({ size: 96, mood: 'point' });
    empty.replaceChildren(...[lumi.el, h('p.pqe-list__empty-text', h('b', 'Aún no hay preguntas.'), ` Escribe la primera: con ${limits.minQuestionsToPlay} ya se puede jugar.`),
      kind === 'none' ? Button({ label: 'Escribir la primera', icon: 'anadir', size: 'sm', onClick: () => onNew?.() }) : null].filter(Boolean));
  }

  /* ---------- mover (teclado y botones) ---------- */
  let commitTimer = 0, pendingOrder = null;
  function commitSoon() {
    pendingOrder = questions.map((q) => q.id);
    clearTimeout(commitTimer);
    commitTimer = setTimeout(flush, 450);        // varias pulsaciones seguidas = un solo guardado
  }
  function flush() { clearTimeout(commitTimer); if (pendingOrder) { const o = pendingOrder; pendingOrder = null; onReorder?.(o); } }
  function move(id, dir, { focusHandle = false, focusAction = null } = {}) {
    if (filtered()) return;
    const i = indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= questions.length) { ctx.sfx.play('error'); return; }
    const next = [...questions]; [next[i], next[j]] = [next[j], next[i]];
    questions = next;
    ctx.sfx.play('tick');
    paint();
    const li = rows.querySelector(`.pqe-row[data-id="${id}"]`);
    if (li) {
      li.scrollIntoView({ block: 'nearest' });
      fx.bump(li.querySelector('.pqe-row__num'));
      if (focusHandle) li.querySelector('.pqe-row__handle')?.focus();
      else if (focusAction != null) { const b = li.querySelectorAll('.pqe-row__actions .btn')[focusAction]; (b && !b.disabled ? b : li.querySelector('.pqe-row__main'))?.focus(); }
    }
    live.textContent = `Pregunta movida a la posición ${j + 1} de ${questions.length}.`;
    commitSoon();
  }

  /* ---------- arrastrar ---------- */
  let drag = null;
  function startDrag(e, id, li, handle) {
    if (e.button > 0 || filtered() || questions.length < 2 || drag) return;
    e.preventDefault();
    handle.focus({ preventScroll: true });
    try { handle.setPointerCapture(e.pointerId); } catch { /* */ }
    const before = questions.map((q) => q.id);
    drag = { id, li, handle, pointerId: e.pointerId, before, lastY: e.clientY, moved: false, raf: 0 };
    li.classList.add('is-dragging'); el.classList.add('is-sorting');
    const onMove = (ev) => { if (ev.pointerId !== drag?.pointerId) return; drag.lastY = ev.clientY; place(); autoScroll(); };
    const end = (commit) => () => {
      if (!drag) return;
      handle.removeEventListener('pointermove', onMove); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', onKey, true);
      cancelAnimationFrame(drag.raf);
      const d = drag; drag = null;
      li.classList.remove('is-dragging'); el.classList.remove('is-sorting');
      try { handle.releasePointerCapture(d.pointerId); } catch { /* */ }
      const order = [...rows.querySelectorAll('.pqe-row[data-id]')].map((n) => n.dataset.id).filter((x) => x !== 'new').map(Number);
      if (!commit) { questions = d.before.map((qid) => questions.find((q) => q.id === qid)); paint(); return; }
      if (order.join() !== d.before.join()) {
        questions = order.map((qid) => questions.find((q) => q.id === qid));
        ctx.sfx.play('pop');
        paint();
        const now = rows.querySelector(`.pqe-row[data-id="${id}"]`);
        if (now) fx.bump(now.querySelector('.pqe-row__num'));
        live.textContent = `Pregunta movida a la posición ${order.indexOf(id) + 1} de ${order.length}.`;
        pendingOrder = order; flush();
      }
      rows.querySelector(`.pqe-row[data-id="${id}"] .pqe-row__handle`)?.focus({ preventScroll: true });
    };
    const up = end(true), cancel = end(false);
    const onKey = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancel(); } };
    handle.addEventListener('pointermove', onMove); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', cancel); window.addEventListener('keydown', onKey, true);
    ctx.sfx.play('select');
  }
  /** Coloca la fila arrastrada donde corresponde según la altura del puntero (intercambia con las vecinas al cruzar su mitad). */
  function place() {
    if (!drag) return;
    const { li, lastY } = drag;
    for (let guard = 0; guard < 400; guard++) {
      const prev = li.previousElementSibling, next = li.nextElementSibling;
      if (prev && prev.dataset.id !== 'new') { const r = prev.getBoundingClientRect(); if (lastY < r.top + r.height / 2) { swap(() => rows.insertBefore(li, prev)); continue; } }
      if (next && next.dataset.id !== 'new') { const r = next.getBoundingClientRect(); if (lastY > r.top + r.height / 2) { swap(() => rows.insertBefore(next, li)); continue; } }
      break;
    }
  }
  /** Mueve la fila sin que el navegador «corrija» el desplazamiento por su cuenta. */
  function swap(fn) { const box = scrollBox(); const top = box.scrollTop; fn(); if (box.scrollTop !== top) box.scrollTop = top; tick(); }
  let lastTick = 0;
  function tick() { drag.moved = true; const t = performance.now(); if (t - lastTick > 70) { lastTick = t; ctx.sfx.play('tick'); } }
  function autoScroll() {
    if (!drag) return;
    const box = scrollBox();
    const r = box === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : box.getBoundingClientRect();
    const edge = 56; let dy = 0;
    if (drag.lastY < r.top + edge) dy = -Math.ceil((r.top + edge - drag.lastY) / 5);
    else if (drag.lastY > r.bottom - edge) dy = Math.ceil((drag.lastY - (r.bottom - edge)) / 5);
    cancelAnimationFrame(drag.raf);
    if (!dy) return;
    drag.raf = requestAnimationFrame(() => { if (!drag) return; box.scrollTop += Math.max(-18, Math.min(18, dy)); place(); autoScroll(); });
  }
  const scrollBox = () => (scroller.scrollHeight > scroller.clientHeight + 2 && getComputedStyle(scroller).overflowY !== 'visible' ? scroller : document.scrollingElement);

  /* ---------- API ---------- */
  el.set = (list, opts = {}) => {
    questions = [...list];
    if ('selected' in opts) selected = opts.selected;
    if ('draftRow' in opts) draftRow = opts.draftRow;
    paint();
    return el;
  };
  el.setSelected = (id, { scroll = true } = {}) => {
    selected = id; paint();
    if (scroll && id != null) rows.querySelector(`.pqe-row[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    return el;
  };
  el.setDraftRow = (text) => {
    if (text === draftRow) return el;
    const had = draftRow != null; draftRow = text;
    const node = rows.querySelector('.pqe-row--draft .pqe-row__q');
    if (had && text != null && node) node.textContent = text || 'Nueva pregunta'; else paint();
    return el;
  };
  el.flash = (id) => { const li = rows.querySelector(`.pqe-row[data-id="${id}"]`); if (li) { li.scrollIntoView({ block: 'nearest' }); li.classList.remove('is-flash'); void li.offsetWidth; li.classList.add('is-flash'); } };
  el.focusRow = (id) => rows.querySelector(`.pqe-row[data-id="${id}"] .pqe-row__main`)?.focus({ preventScroll: true });
  el.focusNew = () => newBtn.focus({ preventScroll: true });
  el.clearFilters = () => { search.value = ''; term = ''; clearBtn.hidden = true; setFilter(0); };
  el.flushOrder = flush;
  el.setFull = (full) => { newBtn.setDisabled(!!full); newBtn.title = full ? 'El paquete está lleno' : 'Nueva pregunta'; };
  Object.defineProperty(el, 'filtered', { get: filtered });
  el.destroy = () => { clearTimeout(commitTimer); if (lumi) lumi.destroy(); };
  paint();
  return el;
}
