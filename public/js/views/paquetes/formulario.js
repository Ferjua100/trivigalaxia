// TriviGalaxia — formulario de una pregunta de un paquete propio (editor #/paquetes/:id).
//
//   const form = QuestionForm(ctx, { limits, onChange(draft), onSave({ andNew }), onDiscard(), onBack() });
//   form.load(question | null, { number, draft, defaults: { d, t }, copy })   carga una pregunta guardada (o una nueva en blanco)
//   form.draft      → borrador tal cual está escrito (paquetes/borrador.js explica sus campos y lo convierte)
//   form.payload()  → cuerpo para la API
//   form.dirty      → ¿hay cambios sin guardar?     form.setErrors(apiError) · form.clearErrors() · form.setBusy(bool)
//
// El formulario NO valida por su cuenta: avisa de lo que sobra con los contadores (límites reales del servidor) y
// pinta, campo a campo, los mensajes que devuelve el servidor al guardar (incluido el filtro de palabras).
// Lo propio de «Unir» y «Ordenar» está en paquetes/tarjetas.js; lo de «Escribir», en paquetes/escribir.js; lo de tocar el mapa, poner el reloj y pagar, en
// tocar.js, reloj.js y pagar.js. En estas tres el enunciado y la explicación se proponen solos (propuestas.js) mientras no se toquen.

import { h, fx, listText } from '/js/core/dom.js';
import { Button, Segmented, DifficultyIcon, IconButton, PictureThumb, Switch } from '/js/ui/index.js';
import { ListenButton } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver docs/CLIENT.md §4.10 quater
import { glyph, ANSWER_SHAPES, ANSWER_SHAPE_NAMES } from '/js/ui/glyphs.js';
import { icon } from '/js/art/index.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { FORMAT_LIMITS } from '/shared/formats.js';
import { SOUND_LIMITS } from '/shared/sounds.js';
import { control, onControl } from '/js/core/control.js';
import { listen } from '/js/core/listen.js';
import { CountedField, CountedArea, cleanText, fieldLabel } from './comun.js';
import * as comun from './comun.js';   // con * y no por su nombre: una pestaña de la versión anterior puede tener en memoria el archivo de antes (docs/CLIENT.md §4.10 quater)
import { openImagePicker, pickCardImages } from './selector.js';
import { imageFrom } from './foto.js';
import { openSoundPicker } from './sonidos.js';
import { soundFrom } from './sonido.js';
import { libraryName, loadSounds } from './biblioteca.js';
import { blank, restore, samePrint, toDraft, toPayload } from './borrador.js';
import { PairsBox, ItemsBox } from './tarjetas.js';
import { WriteBox } from './escribir.js';
import { TYPES, TypePicker } from './tipos.js';
import { TapBox } from './tocar.js';
import { ClockBox } from './reloj.js';
import { PayBox } from './pagar.js';
import { propose } from './propuestas.js';

const LETTERS = ['a', 'b', 'c', 'd'];
/** En estas se hace la respuesta con la pieza del juego y el enunciado se propone solo. */
const DOING = ['tap', 'clock', 'pay'];
/** Los campos que tienen todos los tipos. */
const SHARED = new Set(['q', 'x', 'd', 't', 'img', 'alt', 'snd', 'say', null]);
const SAY_HINT = 'Los alumnos lo leen al corregir. Antes no lo ven.';

export function QuestionForm(ctx, { limits, onChange, onSave, onDiscard, onBack }) {
  let draft = blank(), baseline = samePrint(draft), number = null, busy = false, isCopy = false, kept = null;

  /* ---------- cabecera ---------- */
  const title = h('h2.pqe-form__title', 'Nueva pregunta');
  const badge = h('span.pqe-form__badge', { role: 'status' }, 'Sin guardar'); badge.hidden = true;
  const backBtn = IconButton({ icon: 'back', label: 'Volver a la lista de preguntas', size: 'sm', class: 'pqe-form__back', sound: 'back', onClick: () => onBack?.() });
  const head = h('header.pqe-form__head', backBtn, title, badge);

  /* ---------- tipo y dificultad ---------- */
  const typeSel = TypePicker({ value: draft.t, onChange: (t) => {
    clearErrors(); draft.t = t;
    // lo que propuso el editor para el tipo de antes no vale para este; lo que se ha escrito, sí
    for (const [field, auto] of [['q', 'autoQ'], ['x', 'autoX']]) if (draft[field] && draft[field] === draft[auto]) draft[field] = '';
    draft.autoQ = draft.autoX = '';
    qField.value = draft.q; xField.value = draft.x;
    suggest(); paintKind(); changed();
  } });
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
    onInput: (v) => { draft.q = v; changed(); }, onEnter: () => afterQuestion(),
  });

  /* ---------- imagen de la pregunta ---------- */
  const imgHost = h('div.pqe-img');
  const imgErr = h('p.pqe-form__err', { role: 'alert' }); imgErr.hidden = true;
  const altField = CountedField({
    label: '¿Qué se ve?', optional: true, max: limits.altMax ?? 120, placeholder: 'Un gato encima de un tejado', hint: 'Se lee en voz alta a quien no puede ver la imagen. No des la respuesta.', class: 'pqe-img__alt',
    onInput: (v) => { draft.alt = v; changed(); }, onEnter: () => afterQuestion(),
  });
  const imgBox = h('div.pqe-form__group.pqe-form__img', { role: 'group', aria: { label: 'Imagen de la pregunta' } }, imgHost, imgErr);
  const pickQuestionImage = (file = null) => openImagePicker(ctx, { file, onPick: (img) => { draft.img = img; clearError('img'); paintImage(); changed(); } })
    .closed.then(() => { if (document.activeElement === document.body) imgHost.querySelector('[data-pqe="imagen"]')?.focus({ preventScroll: true }); });   // el botón que lo abrió se ha vuelto a pintar
  function paintImage() {
    if (!draft.img) {
      imgHost.replaceChildren(Button({ label: 'Poner una imagen', icon: 'imagen', variant: 'ghost', size: 'sm', class: 'pqe-img__add', title: 'Un dibujo del juego o una foto tuya', attrs: { 'data-pqe': 'imagen' }, onClick: () => { pickQuestionImage(); } }));
      return;
    }
    imgHost.replaceChildren(PictureThumb(draft.img, { size: 'md', zoom: true, alt: cleanText(draft.alt) }), h('div.pqe-img__side', altField,
      h('div.pqe-img__actions',
        Button({ label: 'Cambiar', icon: 'imagen', variant: 'ghost', size: 'sm', ariaLabel: 'Cambiar la imagen de la pregunta', attrs: { 'data-pqe': 'imagen' }, onClick: () => { pickQuestionImage(); } }),
        Button({ label: 'Quitar', icon: 'borrar', variant: 'ghost', size: 'sm', ariaLabel: 'Quitar la imagen de la pregunta', attrs: { 'data-pqe': 'imagen-quitar' }, onClick: () => { draft.img = null; draft.alt = ''; altField.value = ''; clearError('img'); paintImage(); changed(); imgHost.querySelector('button').focus(); } }))));
    altField.refresh();
  }

  /* ---------- sonido de la pregunta ---------- */
  const sndHost = h('div.pqe-img.pqe-snd');
  const sndErr = h('p.pqe-form__err', { role: 'alert' }); sndErr.hidden = true;
  const sndOff = h('p.pqe-snd__off', { role: 'status' }, icon('sonido-off', { size: 22 }), h('span', 'Las preguntas con sonido están apagadas en el Panel del profe: esta no saldrá hasta que se enciendan.'));
  const sayField = CountedField({
    label: '¿Qué se oye?', max: limits.sayMax ?? SOUND_LIMITS.say.max, placeholder: 'Canta un gallo', hint: SAY_HINT, class: 'pqe-img__alt',
    onInput: (v) => { draft.say = v; sayField.setHint(SAY_HINT); changed(); }, onEnter: () => afterQuestion(),
  });
  const sndBox = h('div.pqe-form__group.pqe-form__img', { role: 'group', aria: { label: 'Sonido de la pregunta' } }, sndOff, sndHost, sndErr);
  const pickSound = (file = null) => { let stale = false; if (draft.snd) loadSounds().catch(() => {}); openSoundPicker(ctx, { file, onPick: (sound) => {
    // El nombre de un sonido del juego se propone como «qué se oye»; lo que ha escrito el profe se respeta.
    const said = (name) => name?.replace(/ \(otr[oa]\)$/, '') ?? '', before = draft.snd && said(libraryName(draft.snd.ref));
    if (!cleanText(draft.say) || cleanText(draft.say) === before) draft.say = said(sound.name);
    else stale = Boolean(draft.snd);
    draft.snd = sound; sayField.value = draft.say; sayField.clearState();
    sayField.setHint(stale ? 'Has cambiado el sonido: ¿sigue siendo esto lo que se oye?' : SAY_HINT);
    clearError('snd'); paintSound(); changed();
  } }).closed.then((how) => { if (how === 'hecho' && (stale || !cleanText(draft.say))) sayField.input.select(); else sndHost.querySelector('[data-pqe="sonido"]')?.focus({ preventScroll: true }); }); };
  function paintSound() {
    const { snd } = draft;
    sndOff.hidden = !snd || control.soundsOn();
    const change = (label, variant) => Button({ label, icon: 'sonido-on', variant, size: 'sm', class: snd ? null : 'pqe-img__add', ariaLabel: snd ? 'Cambiar el sonido de la pregunta' : undefined, title: snd ? undefined : 'Graba tu voz, sube un archivo o elige un sonido del juego', attrs: { 'data-pqe': 'sonido' }, onClick: () => { pickSound(); } });
    if (!snd) { sndHost.replaceChildren(change('Poner un sonido', 'ghost')); return; }
    sndHost.replaceChildren(
      h('div.pqe-snd__play', ListenButton({ src: snd.src, name: 'el sonido de la pregunta', size: 'lg' }), h('span', snd.src ? comun.secondsText(snd.ms / 1000) : 'Ya no está')),
      h('div.pqe-img__side', sayField, h('div.pqe-img__actions', change('Cambiar', 'ghost'),
        Button({ label: 'Quitar', icon: 'borrar', variant: 'ghost', size: 'sm', ariaLabel: 'Quitar el sonido de la pregunta', attrs: { 'data-pqe': 'sonido-quitar' }, onClick: () => { listen.stop(); draft.snd = null; draft.say = ''; sayField.value = ''; clearError('snd'); paintSound(); changed(); sndHost.querySelector('button').focus(); } }))));
    sayField.refresh();
  }
  onControl(ctx, () => { sndOff.hidden = !draft.snd || control.soundsOn(); });

  /* ---------- respuestas (4 opciones) ---------- */
  const optFields = [], okInputs = [], optThumbs = [];
  const pickOptionImage = (i, file = null) => pickCardImages(ctx, {
    images: draft.oi, texts: draft.o, max: limits.optionMax, index: i, file,
    onChange: (k) => { optFields[k].value = draft.o[k]; clearError('o'); paintOptionImages(); changed(); },
  });
  function paintOptionImages() {
    optBox.classList.toggle('has-images', draft.conImg);
    imagesSwitch.setChecked(draft.conImg);
    optThumbs.forEach((btn, i) => {
      const img = draft.oi[i];
      btn.hidden = !draft.conImg;
      btn.setAttribute('aria-label', img ? `Cambiar la imagen de la respuesta ${i + 1}` : `Poner la imagen de la respuesta ${i + 1}`);
      btn.title = img ? 'Cambiar la imagen' : 'Poner una imagen';
      btn.classList.toggle('is-empty', !img);
      btn.replaceChildren(img ? PictureThumb(img, { decorative: true }) : icon('imagen', { size: 26 }));
      optFields[i].input.placeholder = !draft.conImg ? `Respuesta ${i + 1}` : img?.ref.startsWith('foto:') ? `Foto ${i + 1}` : 'Qué es';
    });
    legendTip.textContent = draft.conImg ? 'El texto sale al corregir' : 'Marca cuál es la correcta';
  }
  const imagesSwitch = Switch({
    label: 'Con imágenes', class: 'pqe-form__switch',
    onChange: (on) => {
      draft.conImg = on; clearError('o'); paintOptionImages(); changed();
      const first = draft.oi.findIndex((img) => !img);
      if (on && first >= 0) pickOptionImage(first);
    },
  });
  imagesSwitch.dataset.pqe = 'respuestas-imagen';
  const legendTip = h('span.pqe-form__legend-tip', 'Marca cuál es la correcta');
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
    const thumb = h('button.pqe-opt__img', { type: 'button', hidden: true, dataset: { pqe: `imagen-${i + 1}` }, 'on:click': () => { ctx.sfx.play('click'); pickOptionImage(i); } });
    optFields.push(field); okInputs.push(input); optThumbs.push(thumb);
    return h('div.pqe-opt', { dataset: { i: String(i) } }, thumb, field, ok);
  });
  const optErr = h('p.pqe-form__err', { role: 'alert' }); optErr.hidden = true;
  const optBox = h('fieldset.pqe-form__opts', h('legend.pqe-form__legend', 'Respuestas', legendTip), imagesSwitch, optRows, optErr);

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

  /* ---------- lo que se propone solo ---------- */
  /** Al cambiar la respuesta, el enunciado y la explicación la siguen mientras sean los propuestos. Una explicación borrada a mano no vuelve. */
  function suggest() {
    const next = propose(draft);
    if (!cleanText(draft.q) || draft.q === draft.autoQ) { if (draft.q !== next.q) { draft.q = next.q; qField.value = next.q; qField.clearState(); } draft.autoQ = next.q; }
    if (draft.x === draft.autoX) { if (draft.x !== next.x) { draft.x = next.x; xField.value = next.x; xField.clearState(); } draft.autoX = next.x; }
  }
  /** Al abrir una pregunta guardada: si su enunciado y su explicación son los que se propondrían, seguirán a la respuesta; si no, se dejan como están. */
  function adopt() {
    if (!draft.id && !isCopy) return;
    const own = propose(draft);
    draft.autoQ = own.q && draft.q === own.q ? own.q : '';
    draft.autoX = own.x && draft.x === own.x ? own.x : null;
  }

  /* ---------- lo de cada tipo ---------- */
  const own = { draft: () => draft, onChange: () => changed(), onNext: () => xField.focus() };
  const done = { ...own, onNext: () => qField.focus(), onChange: () => { suggest(); changed(); }, onKnown: () => { adopt(); suggest(); changed(); } };
  const boxes = { match: PairsBox(ctx, own), order: ItemsBox(ctx, own), write: WriteBox(ctx, own), tap: TapBox(ctx, done), clock: ClockBox(ctx, done), pay: PayBox(ctx, done) };
  const afterQuestion = () => (DOING.includes(draft.t) ? xField : { focus: focusAnswer }).focus();
  const focusAnswer = () => (draft.t === 'multiple' ? optFields[0] : draft.t === 'truefalse' ? tfInputs[0] : { focus: boxes[draft.t].focusFirst }).focus();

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
    typeSel, typeErr,
    h('div.pqe-form__row', h('div.pqe-form__group', h('span.pqe-form__label', { title: 'El curso es orientativo' }, 'Dificultad'), diffSel, diffErr)),
    ...DOING.map((t) => boxes[t]),                           // en las que se hacen, primero la respuesta: de ella sale el enunciado
    qField, h('div.pqe-form__media', imgBox, sndBox), optBox, tfBox, boxes.match, boxes.order, boxes.write, xField, alertBox);
  const el = h('form.pqe-form', { novalidate: true, aria: { label: 'Editar pregunta' }, 'on:submit': (e) => e.preventDefault() }, head, fields, foot);

  /* ---------- pegar o soltar encima una imagen o un sonido ---------- */
  function takeImage(e, data) {
    const file = imageFrom(data), sound = file ? null : soundFrom(data);
    if (sound) { e.preventDefault(); pickSound(sound); }
    if (!file || draft.t === 'tap') return;                  // al tocar el mapa, lo que se ve es el mapa
    e.preventDefault();
    const row = e.target.closest?.('.pqe-opt');
    if (boxes[draft.t]?.takeImage?.(e.target, file)) return;
    if (row && draft.conImg) pickOptionImage(Number(row.dataset.i), file); else pickQuestionImage(file);
  }
  el.addEventListener('paste', (e) => takeImage(e, e.clipboardData));
  el.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  el.addEventListener('drop', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); takeImage(e, e.dataTransfer); } });

  /* ---------- pintar ---------- */
  function paintKind() {
    optBox.hidden = draft.t !== 'multiple'; tfBox.hidden = draft.t !== 'truefalse';
    for (const [t, box] of Object.entries(boxes)) box.hidden = draft.t !== t;
    boxes[draft.t]?.paint();
    imgBox.hidden = draft.t === 'tap';
    qField.setMax(Math.min(limits.questionMax, FORMAT_LIMITS.q[draft.t]));
    qField.input.placeholder = TYPES[draft.t].example;
  }
  function paintCorrect() {
    optRows.forEach((row, i) => row.classList.toggle('is-correct', draft.a === i));
  }
  function paintHead() {
    const d = samePrint(draft) !== baseline;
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
    altField.value = draft.alt; sayField.value = draft.say; sayField.setHint(SAY_HINT);
    listen.stop();
    paintKind(); paintCorrect(); paintImage(); paintSound(); paintOptionImages(); paintHead();
  }

  /* ---------- errores del servidor ---------- */
  function clearError(field) {
    if (field === 't') typeErr.hidden = true;
    if (field === 'd') diffErr.hidden = true;
    if (field === 'o') optErr.hidden = true;
    if (field === 'img') imgErr.hidden = true;
    if (field === 'snd') sndErr.hidden = true;
    if (field === 'a') { optErr.hidden = true; tfErr.hidden = true; optBox.classList.remove('is-error'); tfBox.classList.remove('is-error'); }
    alertBox.hidden = true;
  }
  function clearErrors() {
    for (const f of [qField, xField, altField, sayField, ...optFields]) f.clearState();
    for (const n of [typeErr, diffErr, imgErr, sndErr, optErr, tfErr, alertBox]) n.hidden = true;
    optBox.classList.remove('is-error'); tfBox.classList.remove('is-error');
    boxes[draft.t]?.clear();
  }
  const say = (node, msg) => { node.textContent = msg; node.hidden = false; };
  /** Pinta los errores de una respuesta de la API. Devuelve true si ha podido colocar alguno en su campo. */
  function setErrors(e) {
    clearErrors();
    let list = e?.details?.errors?.length ? e.details.errors : [{ field: e?.details?.field ?? null, message: e?.message ?? 'No se ha podido guardar.' }];
    if (DOING.includes(draft.t)) {      // aquí la respuesta va antes que el enunciado, que sale de ella: con la hora mal, «falta la pregunta» no es lo que hay que arreglar
      const answer = list.filter(({ field }) => !SHARED.has(field)), others = list.filter(({ field }) => SHARED.has(field));
      list = [...answer, ...others.filter(({ field }) => !(field === 'q' && answer.length && !cleanText(draft.q)))];
    }
    let first = null, toldMissing = false; const loose = [];
    const missing = draft.oi.flatMap((img, i) => (img ? [] : [i + 1]));
    const sayOption = (msg) => say(optErr, optErr.hidden ? msg : `${optErr.textContent} ${msg}`);
    const mark = (node) => { first ??= node; };
    for (const { field, message } of list) {
      const m = /^o\[(\d)\]$/.exec(field ?? ''), mi = /^oi(?:\[(\d)\])?$/.exec(field ?? '');
      const [, name, index = null] = /^(\w+)(?:\[(\d+)\])?$/.exec(field ?? '') ?? [];
      const placed = name && boxes[draft.t]?.place(name, index === null ? null : Number(index), message, { quiet: !!first });
      if (placed) mark(placed);
      else if (field === 'q') { qField.setError(message, { quiet: !!first }); mark(qField); }
      else if (field === 'x') { xField.setError(message, { quiet: !!first }); mark(xField); }
      else if (m && optFields[Number(m[1])]) { optFields[Number(m[1])].setError(message, { quiet: !!first }); mark(optFields[Number(m[1])]); }
      else if (field === 'alt' && draft.img) { altField.setError(message, { quiet: !!first }); mark(altField); }
      else if (field === 'img') { say(imgErr, message); mark(imgHost.querySelector('[data-pqe="imagen"]')); }
      else if (field === 'say' && draft.snd) { sayField.setError(message, { quiet: !!first }); mark(sayField); }
      else if (field === 'snd') { say(sndErr, message); mark(sndHost.querySelector('[data-pqe="sonido"]')); }
      else if (mi && missing.includes(Number(mi[1]) + 1)) {          // las que faltan se dicen de una vez
        if (!toldMissing) sayOption(missing.length === 1 ? `Falta la imagen de la respuesta ${missing[0]}.` : `Faltan las imágenes de las respuestas ${listText(missing.map(String))}.`);
        toldMissing = true; mark(optThumbs[missing[0] - 1]);
      } else if (mi) { sayOption(message); mark(optThumbs[mi[1] ?? 0]); }
      else if (field === 'o') { say(optErr, message); mark(optFields[0]); }
      else if (field === 'a') { if (draft.t === 'truefalse') { say(tfErr, message); tfBox.classList.add('is-error'); mark(tfInputs[0]); } else { sayOption(message); optBox.classList.add('is-error'); mark(okInputs[0]); } }
      else if (field === 'd') { say(diffErr, message); mark(diffSel.querySelector('[tabindex="0"]')); }
      else if (field === 't') { say(typeErr, message); mark(typeSel.querySelector('[tabindex="0"]')); }
      else loose.push(field && !['id', 'questionId'].includes(field) ? `${fieldLabel(field)}: ${message}` : message);
    }
    if (loose.length) {
      alertBox.replaceChildren(icon('info', { size: 22 }), h('div', loose.map((t) => h('p', t))));
      alertBox.hidden = false;
      if (!first) { ctx.sfx.play('error'); fx.wiggle(alertBox); }
    } else if (first && !first.classList?.contains('pq-field')) ctx.sfx.play('error');
    const target = first ?? alertBox;
    try { (target.focus ? target : target.input)?.focus({ preventScroll: true }); } catch { /* */ }
    (first?.scrollIntoView ? first : alertBox).scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    return !!first;
  }

  /* ---------- API ---------- */
  Object.defineProperties(el, {
    draft: { get: () => structuredClone(draft) },
    dirty: { get: () => samePrint(draft) !== baseline },
    isNew: { get: () => !draft.id },
    blank: { get: () => !draft.id && [null, kept].some((keep) => samePrint(draft) === samePrint(blank({ t: draft.t, d: draft.d, keep }))) },
  });
  el.payload = () => toPayload(draft);
  /** Carga una pregunta (o null = nueva). opts.draft: borrador recuperado que se pinta encima de la pregunta guardada. */
  el.load = (question, opts = {}) => {
    number = opts.number ?? null; isCopy = !!opts.copy; kept = opts.defaults?.keep ?? null;
    const base = question ? toDraft(question) : blank(opts.defaults);
    baseline = opts.copy ? samePrint(blank(opts.defaults)) : samePrint(base);
    draft = opts.draft ? restore(opts.draft) : (opts.copy ? { ...toDraft(opts.copy), id: null } : base);
    if (!opts.draft) adopt();
    clearErrors(); fill();
    qField.setHint(isCopy ? 'Es una copia: cambia el enunciado, la imagen o el sonido para poder guardarla (no puede haber dos preguntas iguales).' : '');
    return el;
  };
  /** Tras guardar: lo escrito pasa a ser la versión guardada. */
  el.commit = (question, n) => { number = n ?? number; isCopy = false; draft = toDraft(question); baseline = samePrint(draft); adopt(); clearErrors(); fill(); qField.setHint(''); return el; };
  el.setNumber = (n) => { number = n; paintHead(); };
  el.setErrors = setErrors;
  el.clearErrors = clearErrors;
  el.setBusy = (v, andNew = false) => { busy = !!v; saveBtn.setLoading(busy && !andNew); saveNewBtn.setLoading(busy && andNew); saveBtn.setDisabled(busy && andNew); saveNewBtn.setDisabled(busy && !andNew); };
  el.focusFirst = ({ select = false } = {}) => { if (DOING.includes(draft.t) && !select) { focusAnswer(); return; } qField.focus({ preventScroll: true }); if (select) qField.input.select(); };
  el.saveButton = saveBtn; el.saveNewButton = saveNewBtn;
  /** «Guardar y añadir otra» no cabe si el paquete está lleno. */
  el.setFull = (full) => { saveNewBtn.hidden = !!full; };
  fill();
  return el;
}
