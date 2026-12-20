// TriviGalaxia — formulario de una pregunta de un paquete propio (editor #/paquetes/:id).
//
//   const form = QuestionForm(ctx, { limits, onChange(draft), onSave({ andNew }), onDiscard(), onBack() });
//   form.load(question | null, { number, draft, defaults: { d, t }, copy })   carga una pregunta guardada (o una nueva en blanco)
//   form.draft      → borrador tal cual está escrito: { id, t, d, q, o: [4], a: 0..3|null, tf: true|false|null, x }
//   form.payload()  → cuerpo para la API: { d, t, q, o?, a, x }
//   form.dirty      → ¿hay cambios sin guardar?     form.setErrors(apiError) · form.clearErrors() · form.setBusy(bool)
//
// El formulario NO valida por su cuenta: avisa de lo que sobra con los contadores (límites reales del servidor) y
// pinta, campo a campo, los mensajes que devuelve el servidor al guardar (incluido el filtro de palabras).

import { h, fx } from '/js/core/dom.js';
import { Button, Segmented, DifficultyIcon, IconButton } from '/js/ui/index.js';
import { glyph, ANSWER_SHAPES, ANSWER_SHAPE_NAMES } from '/js/ui/glyphs.js';
import { icon } from '/js/art/index.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { CountedField, CountedArea, cleanText, fieldLabel } from './comun.js';

const LETTERS = ['a', 'b', 'c', 'd'];
const blank = (defaults = {}) => ({ id: null, t: defaults.t ?? 'multiple', d: defaults.d ?? 1, q: '', o: ['', '', '', ''], a: null, tf: null, x: '' });

/** Pregunta guardada → borrador editable. */
export function toDraft(q) {
  if (!q) return blank();
  const tf = q.t === 'truefalse';
  return { id: q.id ?? null, t: q.t, d: q.d, q: q.q ?? '', o: tf ? ['', '', '', ''] : [...(q.o ?? ['', '', '', ''])], a: tf ? null : q.a, tf: tf ? q.a : null, x: q.x ?? '' };
}
/** Borrador → cuerpo de la API. */
export function toPayload(d) {
  const base = { d: d.d, t: d.t, q: d.q, x: d.x ?? '' };
  return d.t === 'truefalse' ? { ...base, a: d.tf } : { ...base, o: [...d.o], a: d.a };
}
/** Huella para saber si dos borradores son el mismo contenido (como lo guardaría el servidor). */
const print = (d) => JSON.stringify(d.t === 'truefalse'
  ? [d.t, d.d, cleanText(d.q), d.tf, cleanText(d.x)]
  : [d.t, d.d, cleanText(d.q), d.o.map(cleanText), d.a, cleanText(d.x)]);

export function QuestionForm(ctx, { limits, onChange, onSave, onDiscard, onBack }) {
  let draft = blank(), baseline = print(draft), number = null, busy = false, isCopy = false;

  /* ---------- cabecera ---------- */
  const title = h('h2.pqe-form__title', 'Nueva pregunta');
  const badge = h('span.pqe-form__badge', { role: 'status' }, 'Sin guardar'); badge.hidden = true;
  const backBtn = IconButton({ icon: 'back', label: 'Volver a la lista de preguntas', size: 'sm', class: 'pqe-form__back', sound: 'back', onClick: () => onBack?.() });
  const head = h('header.pqe-form__head', backBtn, title, badge);

  /* ---------- tipo y dificultad ---------- */
  const typeSel = Segmented({
    label: 'Tipo de pregunta', value: draft.t, fill: true, class: 'pqe-form__type',
    options: [{ value: 'multiple', label: '4 opciones' }, { value: 'truefalse', label: 'Verdadero o falso' }],
    onChange: (v) => { draft.t = v; paintKind(); clearError('t'); clearError('o'); clearError('a'); changed(); },
  });
  const diffSel = Segmented({
    label: 'Dificultad', value: draft.d, fill: true, class: 'pqe-form__diff',
    options: [1, 2, 3].map((d) => ({ value: d, label: DIFFICULTIES[d].name, sub: DIFFICULTIES[d].grades, icon: DifficultyIcon(d) })),
    onChange: (v) => { draft.d = v; clearError('d'); changed(); },
  });
  const typeErr = h('p.pqe-form__err', { role: 'alert' }); typeErr.hidden = true;
  const diffErr = h('p.pqe-form__err', { role: 'alert' }); diffErr.hidden = true;

  /* ---------- enunciado ---------- */
  const qField = CountedArea({
    label: 'Pregunta', max: limits.questionMax, rows: 2, placeholder: '¿Cuál es el río más largo de España?',
    hint: '', focusKey: 'pqe-q', class: 'pqe-form__q',
    onInput: (v) => { draft.q = v; changed(); }, onEnter: () => (draft.t === 'multiple' ? optFields[0].focus() : tfInputs[0].focus()),
  });

  /* ---------- respuestas (4 opciones) ---------- */
  const optFields = [], okInputs = [];
  const optRows = [0, 1, 2, 3].map((i) => {
    const field = CountedField({
      ariaLabel: `Respuesta ${i + 1} (${ANSWER_SHAPE_NAMES[i]})`, max: limits.optionMax, placeholder: `Respuesta ${i + 1}`, hint: '', class: 'pqe-opt__field',
      lead: h('span', { class: ['pqe-opt__shape', `pqe-opt__shape--${LETTERS[i]}`], aria: { hidden: 'true' } }, glyph(ANSWER_SHAPES[i])),
      onInput: (v) => { draft.o[i] = v; clearError('o'); changed(); },
      onEnter: () => (i < 3 ? optFields[i + 1].focus() : xField.focus()),
    });
    const input = h('input.sr-only', { type: 'radio', name: 'pqe-correcta', value: String(i), aria: { label: `La respuesta ${i + 1} es la correcta` } });
    input.addEventListener('change', () => { if (!input.checked) return; draft.a = i; ctx.sfx.play('select'); fx.bump(face); paintCorrect(); clearError('a'); changed(); });
    const face = h('span.pqe-opt__ok-face', glyph('check'), h('span', 'Correcta'));
    const ok = h('label.pqe-opt__ok', { title: 'Marcar como respuesta correcta' }, input, face);
    optFields.push(field); okInputs.push(input);
    return h('div.pqe-opt', field, ok);
  });
  const optErr = h('p.pqe-form__err', { role: 'alert' }); optErr.hidden = true;
  const optBox = h('fieldset.pqe-form__opts', h('legend.pqe-form__legend', 'Respuestas', h('span.pqe-form__legend-tip', 'Marca cuál es la correcta')), optRows, optErr);

  /* ---------- verdadero o falso ---------- */
  const tfInputs = [];
  const tfOption = (val, label, cls) => {
    const input = h('input.sr-only', { type: 'radio', name: 'pqe-vf', value: String(val) });
    input.addEventListener('change', () => { if (!input.checked) return; draft.tf = val; ctx.sfx.play('select'); fx.bump(face); clearError('a'); changed(); });
    const face = h('span', { class: ['pqe-tf__face', cls] }, glyph(val ? 'check' : 'cross'), h('span', label));
    tfInputs.push(input);
    return h('label.pqe-tf__opt', input, face);
  };
  const tfErr = h('p.pqe-form__err', { role: 'alert' }); tfErr.hidden = true;
  const tfBox = h('fieldset.pqe-form__tf', h('legend.pqe-form__legend', 'La frase es…', h('span.pqe-form__legend-tip', 'Escribe una afirmación y di si es cierta')),
    h('div.pqe-tf', tfOption(true, 'Verdadera', 'pqe-tf__face--v'), tfOption(false, 'Falsa', 'pqe-tf__face--f')), tfErr);

  /* ---------- explicación ---------- */
  const xField = CountedArea({
    label: 'Explicación', optional: true, max: limits.explanationMax, rows: 2, placeholder: 'El Tajo recorre 1.007 km hasta Lisboa.',
    hint: 'Se enseña después de responder. Ayuda a aprender.', class: 'pqe-form__x',
    onInput: (v) => { draft.x = v; changed(); }, onEnter: () => saveBtn.focus(),
  });

  /* ---------- avisos generales y botones ---------- */
  const alertBox = h('div.pqe-form__alert', { role: 'alert' }); alertBox.hidden = true;
  const discardBtn = Button({ label: 'Descartar', variant: 'ghost', class: 'pqe-form__discard', onClick: () => onDiscard?.() });
  const saveBtn = Button({ label: 'Guardar', sub: 'Ctrl + S', icon: 'check', variant: 'secondary', title: 'Guardar (Ctrl+S)', attrs: { 'data-pqe': 'guardar' }, onClick: () => onSave?.({ andNew: false }) });
  const saveNewBtn = Button({ label: 'Guardar y añadir otra', sub: 'Ctrl + Intro', icon: 'anadir', variant: 'primary', title: 'Guardar y añadir otra (Ctrl+Intro)', attrs: { 'data-pqe': 'guardar-otra' }, onClick: () => onSave?.({ andNew: true }) });
  const foot = h('footer.pqe-form__foot', discardBtn, h('span.pqe-form__foot-gap'), saveBtn, saveNewBtn);

  const fields = h('div.pqe-form__fields',
    h('div.pqe-form__row', h('div.pqe-form__group', h('span.pqe-form__label', { id: 'pqe-l-tipo' }, 'Tipo'), typeSel, typeErr), h('div.pqe-form__group', h('span.pqe-form__label', { title: 'El curso es orientativo' }, 'Dificultad'), diffSel, diffErr)),
    qField, optBox, tfBox, xField, alertBox);
  const el = h('form.pqe-form', { novalidate: true, aria: { label: 'Editar pregunta' }, 'on:submit': (e) => e.preventDefault() }, head, fields, foot);

  /* ---------- pintar ---------- */
  function paintKind() {
    const tf = draft.t === 'truefalse';
    optBox.hidden = tf; tfBox.hidden = !tf;
    qField.input.placeholder = tf ? 'El Tajo es el río más largo de España.' : '¿Cuál es el río más largo de España?';
  }
  function paintCorrect() {
    optRows.forEach((row, i) => row.classList.toggle('is-correct', draft.a === i));
  }
  function paintHead() {
    const d = print(draft) !== baseline;
    title.textContent = draft.id ? `Pregunta ${number ?? ''}`.trim() : (isCopy ? 'Copia de una pregunta' : 'Nueva pregunta');
    badge.hidden = !d;
    discardBtn.hidden = !d;
    el.classList.toggle('is-dirty', d);
  }
  function changed() { paintHead(); onChange?.(draft); }

  function fill() {
    typeSel.setValue(draft.t); diffSel.setValue(draft.d);
    qField.value = draft.q; xField.value = draft.x;
    optFields.forEach((f, i) => { f.value = draft.o[i] ?? ''; });
    okInputs.forEach((inp, i) => { inp.checked = draft.a === i; });
    tfInputs[0].checked = draft.tf === true; tfInputs[1].checked = draft.tf === false;
    paintKind(); paintCorrect(); paintHead();
  }

  /* ---------- errores del servidor ---------- */
  function clearError(field) {
    if (field === 't') typeErr.hidden = true;
    if (field === 'd') diffErr.hidden = true;
    if (field === 'o') optErr.hidden = true;
    if (field === 'a') { optErr.hidden = true; tfErr.hidden = true; optBox.classList.remove('is-error'); tfBox.classList.remove('is-error'); }
    alertBox.hidden = true;
  }
  function clearErrors() {
    for (const f of [qField, xField, ...optFields]) f.clearState();
    for (const n of [typeErr, diffErr, optErr, tfErr, alertBox]) n.hidden = true;
    optBox.classList.remove('is-error'); tfBox.classList.remove('is-error');
  }
  const say = (node, msg) => { node.textContent = msg; node.hidden = false; };
  /** Pinta los errores de una respuesta de la API. Devuelve true si ha podido colocar alguno en su campo. */
  function setErrors(e) {
    clearErrors();
    const list = e?.details?.errors?.length ? e.details.errors : [{ field: e?.details?.field ?? null, message: e?.message ?? 'No se ha podido guardar.' }];
    let first = null; const loose = [];
    const mark = (node) => { first ??= node; };
    for (const { field, message } of list) {
      const m = /^o\[(\d)\]$/.exec(field ?? '');
      if (field === 'q') { qField.setError(message, { quiet: !!first }); mark(qField); }
      else if (field === 'x') { xField.setError(message, { quiet: !!first }); mark(xField); }
      else if (m && optFields[Number(m[1])]) { optFields[Number(m[1])].setError(message, { quiet: !!first }); mark(optFields[Number(m[1])]); }
      else if (field === 'o') { say(optErr, message); mark(optFields[0]); }
      else if (field === 'a') { if (draft.t === 'truefalse') { say(tfErr, message); tfBox.classList.add('is-error'); mark(tfInputs[0]); } else { say(optErr, optErr.hidden ? message : `${optErr.textContent} ${message}`); optBox.classList.add('is-error'); mark(okInputs[0]); } }
      else if (field === 'd') { say(diffErr, message); mark(diffSel.querySelector('[tabindex="0"]')); }
      else if (field === 't') { say(typeErr, message); mark(typeSel.querySelector('[tabindex="0"]')); }
      else loose.push(field && !['id', 'questionId'].includes(field) ? `${fieldLabel(field)}: ${message}` : message);
    }
    if (loose.length) {
      alertBox.replaceChildren(icon('info', { size: 22 }), h('div', loose.map((t) => h('p', t))));
      alertBox.hidden = false;
      if (!first) { ctx.sfx.play('error'); fx.wiggle(alertBox); }
    } else if (first && first !== qField && first !== xField && !optFields.includes(first)) ctx.sfx.play('error');
    const target = first ?? alertBox;
    try { (target.focus ? target : target.input)?.focus({ preventScroll: true }); } catch { /* */ }
    (first?.scrollIntoView ? first : alertBox).scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    return !!first;
  }

  /* ---------- API ---------- */
  Object.defineProperties(el, {
    draft: { get: () => ({ ...draft, o: [...draft.o] }) },
    dirty: { get: () => print(draft) !== baseline },
    isNew: { get: () => !draft.id },
    blank: { get: () => !draft.id && print(draft) === print(blank({ t: draft.t, d: draft.d })) },
  });
  el.payload = () => toPayload(draft);
  /** Carga una pregunta (o null = nueva). opts.draft: borrador recuperado que se pinta encima de la pregunta guardada. */
  el.load = (question, opts = {}) => {
    number = opts.number ?? null; isCopy = !!opts.copy;
    const base = question ? toDraft(question) : blank(opts.defaults);
    baseline = opts.copy ? print(blank(opts.defaults)) : print(base);
    draft = opts.draft ? { ...blank(), ...opts.draft, o: [...(opts.draft.o ?? ['', '', '', ''])] } : (opts.copy ? { ...toDraft(opts.copy), id: null } : base);
    clearErrors(); fill();
    qField.setHint(isCopy ? 'Es una copia: cambia el enunciado para poder guardarla (no puede haber dos preguntas iguales).' : '');
    return el;
  };
  /** Tras guardar: lo escrito pasa a ser la versión guardada. */
  el.commit = (question, n) => { number = n ?? number; isCopy = false; draft = toDraft(question); baseline = print(draft); clearErrors(); fill(); qField.setHint(''); return el; };
  el.setNumber = (n) => { number = n; paintHead(); };
  el.setErrors = setErrors;
  el.clearErrors = clearErrors;
  el.setBusy = (v, andNew = false) => { busy = !!v; saveBtn.setLoading(busy && !andNew); saveNewBtn.setLoading(busy && andNew); saveBtn.setDisabled(busy && andNew); saveNewBtn.setDisabled(busy && !andNew); };
  el.focusFirst = ({ select = false } = {}) => { qField.focus({ preventScroll: true }); if (select) qField.input.select(); };
  el.saveButton = saveBtn; el.saveNewButton = saveNewBtn;
  /** «Guardar y añadir otra» no cabe si el paquete está lleno. */
  el.setFull = (full) => { saveNewBtn.hidden = !!full; };
  fill();
  return el;
}
