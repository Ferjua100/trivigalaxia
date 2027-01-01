// TriviGalaxia — piezas de la pantalla de pregunta: botones de respuesta (color + forma ▲◆●■),
// Verdadero/Falso y tarjeta de pregunta.
//
//   import { AnswerGrid, TrueFalse, QuestionCard, AnswerButton } from '/js/ui/index.js';
//   const grid = AnswerGrid({ options: ['Seis', 'Ocho', 'Diez', 'Cuatro'], onSelect: (i) => enviar(i) });
//   // onSelect se llama UNA vez; la rejilla marca la elegida como «seleccionada» y bloquea el resto.
//   grid.reveal({ correct: 1, chosen: 2 });     // tras la respuesta del servidor: anima acierto/fallo
//   grid.eliminate([0, 3]);                     // comodín 50/50
//   grid.setOptions([...]);                     // siguiente pregunta (reinicia estados)
//   grid.lock() / grid.unlock()                 // p. ej. mientras se muestra la explicación
//   grid.press(i)                               // pulsación programática (las teclas 1-4 ya funcionan solas; { keys: false } lo desactiva)
//
//   // elegir y confirmar (Escalera estelar): tocar MARCA la respuesta y se puede cambiar o quitar; nada se envía hasta commit()
//   const grid = AnswerGrid({ mark: true, onMark: (i) => boton.disabled = i === null });
//   grid.mark(2) · grid.marked → 2 · grid.commit() → 2 (la deja «seleccionada» y bloquea el resto, como un onSelect de siempre)
//
//   const tf = TrueFalse({ onSelect: (valor) => enviar(valor) });  tf.reveal({ correct: true, chosen: false });
//
//   // con imagen (lo que manda el servidor en `image` y `optionImages`; ver ui/picture.js):
//   grid.setOptions(q.options, { images: q.optionImages });      card.setQuestion({ text: q.q, image: q.image });
//   layout.setMedia(q);                         // GameLayout: reparte el alto para que todo quepa sin desplazarse
//
//   const card = QuestionCard({ text, number: 3, total: 10, category: 'Planeta Númerix', categoryIcon: '🔢', difficulty: 2 });
//   card.setQuestion({ text, number, ... });  card.showExplanation('Las arañas tienen 8 patas.', { correct: true });

import { h, animate, reducedMotion } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { juntas } from './juntas.js';
import { glyph, iconNode, ANSWER_SHAPES, ANSWER_SHAPE_NAMES } from './glyphs.js';
import { safeArt } from '../core/art.js';
import { showCredits } from './credit.js';
import { Picture, closePicture, openPicture, glide } from './picture.js';
import { SoundBox } from './soundbox.js';

const MAX_D = Math.max(...Object.keys(DIFFICULTIES).map(Number));
/** Barras (o puntos) que se dibujan: 3 para Fácil, Media y Difícil; Experto lleva una más, la más alta, y las 4 encendidas. */
const marksFor = (n) => Math.max(3, n);

/**
 * Icono de dificultad sin emojis: barras crecientes («cobertura») con 1, 2 o 3 de 3 encendidas (verde / ámbar / rojo);
 * Experto (4) son 4 barras violetas encendidas, una más alta que Difícil.
 * DifficultyIcon(1|2|3|4) · DifficultyIcon('auto') → icono «cerebro» (se adapta a ti). Sirve como `icon` de Segmented, Chip...
 */
export function DifficultyIcon(d) {
  if (d === 'auto' || d == null) return iconNode('cerebro');
  const n = Math.max(1, Math.min(MAX_D, Number(d) || 1));
  return h('span', { class: ['diff-icon', `diff-icon--${n}`], aria: { hidden: 'true' } }, Array.from({ length: marksFor(n) }, (_, i) => h('i', { class: i < n ? 'is-on' : null })));
}

/** Etiqueta de dificultad sin emojis: nombre + 1-3 puntos de color (Experto: 4 violetas). DifficultyChip(1|2|3|4) */
export function DifficultyChip(d) {
  const D = DIFFICULTIES[d];
  if (!D) return null;
  return h('span', { class: ['chip', 'chip--diff', `chip--diff-${D.id}`], aria: { label: `Dificultad: ${D.name}` } },
    h('span.chip__pips', { aria: { hidden: 'true' } }, Array.from({ length: marksFor(D.id) }, (_, i) => h('i', { class: i < D.id ? 'is-on' : null }))), D.name);
}

export const ANSWER_STATES = ['idle', 'marked', 'selected', 'correct', 'wrong', 'dim', 'eliminated', 'disabled'];
// el lector de pantalla nombra cada respuesta como se ve y se pulsa: número (tecla 1-4) y forma
const answerLabel = (i, t) => `${i + 1}, ${ANSWER_SHAPE_NAMES[i] ?? ''}: ${t ?? ''}`;

/**
 * Un botón de respuesta. Normalmente se usa a través de AnswerGrid.
 * o: { index: 0..3, text, image ({ src, w, h }: la respuesta es un dibujo y `text` su pie, que solo se ve al corregir), onSelect(index), keyHint=true (muestra 1-4), state='idle', shape (nodo propio) }
 * Métodos: setState(estado), setText(t), state
 * El estado `marked` (elegida sin confirmar, ver AnswerGrid `mark`) es el único, con `idle`, en el que el botón sigue pulsable.
 */
export function AnswerButton(o = {}) {
  const i = o.index ?? 0;
  const text = h('span.answer__text', juntas(o.text));
  const mark = h('span.answer__mark', { aria: { hidden: 'true' } });
  const el = h('button.answer', {
    type: 'button', dataset: { i: String(i) }, class: [o.image ? 'answer--img' : null, o.class],
    aria: { label: answerLabel(i, o.text) },
  },
  h('span.answer__face',
    h('span.answer__shape', { aria: { hidden: 'true' } }, o.shape ?? glyph(ANSWER_SHAPES[i] ?? 'circle')),
    o.image ? h('span.answer__pic', Picture(o.image, { alt: o.text, decorative: true })) : null,
    text,
    o.keyHint === false ? null : h('kbd.kbd.kbd--auto.answer__key', { aria: { hidden: 'true' } }, String(i + 1))),
  mark);
  let state = 'idle';
  el.setState = (s) => {
    if (!ANSWER_STATES.includes(s)) s = 'idle';
    state = s;
    for (const k of ANSWER_STATES) if (k !== 'idle') el.classList.toggle(`is-${k}`, k === s);
    el.disabled = s !== 'idle' && s !== 'marked';
    el.setAttribute('aria-pressed', String(s === 'marked' || s === 'selected' || s === 'correct' || s === 'wrong'));
    if (s === 'correct') mark.replaceChildren(glyph('check'));
    else if (s === 'wrong') mark.replaceChildren(glyph('cross'));
    else mark.replaceChildren();
    return el;
  };
  el.setText = (t) => { text.textContent = juntas(t); el.setAttribute('aria-label', answerLabel(i, t)); return el; };
  Object.defineProperty(el, 'state', { get: () => state });
  el.addEventListener('click', () => { if (state === 'idle' || state === 'marked') o.onSelect?.(i); });
  el.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && (state === 'idle' || state === 'marked')) sfx.play('hover'); });
  if (o.state) el.setState(o.state);
  return el;
}

function celebrate(btn) {
  if (reducedMotion()) return;
  particles.sparks(btn, { color: '#6FE9A6', count: 18, power: 1.25 });
  particles.ring(btn, { color: '#6FE9A6', radius: 150, width: 6 });
}

/**
 * Rejilla de 2-4 respuestas.
 * o: { options: [texto...], onSelect(index), layout: 'grid'|'stack'|'compact'|'shapes', keyHint, sound=true, animateIn=true, keys=true (teclas 1-4 integradas),
 *      mark=false (elegir y confirmar: tocar marca, tocar otra la cambia, tocar la misma la quita; no llama a onSelect), onMark(index|null), markSound='select' }
 * Métodos: setOptions(arr, { animate, images: [{ src, w, h } ×4] | null }), select(i) (marca sin avisar), press(i) (como un clic), reveal({ correct, chosen, texts, sound }),
 *          eliminate([i...]), lock(), unlock(), buttons (array), chosen
 *          con `mark`: mark(i|null) (sin avisar ni sonar), marked, commit() (la marcada pasa a elegida y se bloquea el resto; devuelve el índice o null)
 */
// ---------- atajos de teclado integrados ----------
// Las rejillas de respuesta responden solas a 1-4 y Verdadero/Falso a V / F mientras están en pantalla
// (opción { keys: false } para desactivarlo). Actúa la pieza más reciente que esté montada, visible y no inerte
// (un modal abierto deja el fondo inerte, así que no se cuelan pulsaciones). Sin fugas: de cada pieza solo hay un WeakRef, y lo que hace con
// las teclas vive en ella (WeakMap). Junto al WeakRef no valdría: esa función usa la pieza, y la agarraría para siempre.
const keyTargets = new Set();
const keyHandles = new WeakMap();
let keysInstalled = false;
function typingIn(t) {
  if (!t || !t.tagName) return false;
  if (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return true;
  return t.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit'].includes(t.type);
}
function onAnswerKey(e) {
  if (e.defaultPrevented || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typingIn(e.target)) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  for (const ref of [...keyTargets].reverse()) {
    const el = ref.deref();
    if (!el) { keyTargets.delete(ref); continue; }
    if (!el.isConnected || el.closest('[inert], [hidden]') || el.getClientRects().length === 0) continue;
    if (keyHandles.get(el)(key)) { e.preventDefault(); return; } // gana la pieza activa más reciente que acepte la tecla
  }
}
/** Teclas de una pieza de respuesta: `handle(tecla)` devuelve true si la ha usado. */
export function listenKeys(el, handle) {
  if (!keyHandles.has(el)) keyTargets.add(new WeakRef(el));
  keyHandles.set(el, handle);
  if (!keysInstalled) { keysInstalled = true; window.addEventListener('keydown', onAnswerKey); }
}

export function AnswerGrid(o = {}) {
  const el = h('div', { class: ['answers', o.layout && o.layout !== 'grid' ? `answers--${o.layout}` : null, o.class], role: 'group', aria: { label: 'Respuestas' } });
  let buttons = [], chosen = null, locked = false, revealed = false, marked = null;

  /** Elegir y confirmar: pinta cuál está marcada (las tachadas y las bloqueadas no se tocan). */
  function paintMark() {
    buttons.forEach((b, k) => {
      if (k === marked) { if (b.state === 'idle') b.setState('marked'); }
      else if (b.state === 'marked') b.setState(locked ? 'disabled' : 'idle');
    });
    el.classList.toggle('has-mark', marked !== null);
  }
  function onPick(i) {
    if (locked || chosen !== null || revealed) return;
    if (o.mark) {
      marked = marked === i ? null : i;
      if (o.sound !== false) sfx.play(marked === null ? 'toggleOff' : (o.markSound ?? 'select'));
      paintMark();
      o.onMark?.(marked);
      return;
    }
    chosen = i;
    if (o.sound !== false) sfx.play('click');
    buttons.forEach((b, k) => { if (b.state === 'eliminated') return; b.setState(k === i ? 'selected' : 'disabled'); });
    o.onSelect?.(i);
  }
  el.setOptions = (opts = [], { animate: anim = o.animateIn !== false, images = null } = {}) => {
    chosen = null; locked = false; revealed = false; marked = null;
    el.classList.remove('is-revealed', 'has-mark');
    el.classList.toggle('answers--img', !!images);
    buttons = opts.map((t, i) => AnswerButton({ index: i, text: t, image: images ? images[i] ?? {} : null, keyHint: o.keyHint, onSelect: onPick }));
    el.replaceChildren(...buttons);
    if (anim && !reducedMotion()) {
      buttons.forEach((b, i) => animate(b, [{ opacity: 0, transform: 'translateY(26px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 60 + i * 70, easing: 'spring', fill: 'backwards' }));
    }
    return el;
  };
  el.select = (i) => { chosen = i; buttons.forEach((b, k) => { if (b.state !== 'eliminated') b.setState(k === i ? 'selected' : 'disabled'); }); return el; };
  el.mark = (i) => { if (!o.mark || chosen !== null || revealed) return el; marked = Number.isInteger(i) && ['idle', 'marked'].includes(buttons[i]?.state) ? i : null; paintMark(); return el; };
  el.commit = () => {
    if (marked === null || chosen !== null || revealed) return null;
    chosen = marked; marked = null;
    el.classList.remove('has-mark');
    buttons.forEach((b, k) => { if (b.state !== 'eliminated') b.setState(k === chosen ? 'selected' : 'disabled'); });
    return chosen;
  };
  el.press = (i) => { const b = buttons[i]; if (b && (b.state === 'idle' || (o.mark && b.state === 'marked')) && !locked) { b.classList.add('is-pressed'); setTimeout(() => b.classList.remove('is-pressed'), 140); onPick(i); } return el; };
  /** Muestra la corrección. correct: índice correcto; chosen: lo que eligió el jugador (o null si no contestó).
   *  texts: los de verdad, si había dibujos cuyo nombre no se podía decir antes (los manda el servidor al corregir).
   *  No suena salvo `sound: true`: lo normal es que la vista elija sfx.play('correct', { combo }) / 'wrong' / 'timeUp'. */
  el.reveal = ({ correct, chosen: ch = chosen, texts = null, sound = false } = {}) => {
    revealed = true;
    texts?.forEach((t, k) => buttons[k]?.setText(t));
    // con imágenes, ahora sale el pie de cada una: la imagen se encoge un poco sin dar un salto
    glide(el.classList.contains('answers--img') ? el.querySelectorAll('.answer__pic') : [], () => el.classList.add('is-revealed'));
    showCredits(el);
    buttons.forEach((b, k) => {
      if (k === correct) b.setState('correct');
      else if (k === ch) b.setState('wrong');
      else if (b.state !== 'eliminated') b.setState('dim');
    });
    if (ch !== null && ch !== undefined && ch === correct) { celebrate(buttons[correct]); }
    if (sound === true) sfx.play(ch === correct ? 'correct' : (ch == null ? 'timeUp' : 'wrong'));
    return el;
  };
  el.eliminate = (idxs = []) => {
    // una respuesta marcada que se tacha deja de estarlo ya (no cuando termina la animación): no se puede confirmar una tachada
    if (marked !== null && idxs.includes(marked)) { marked = null; el.classList.remove('has-mark'); o.onMark?.(null); }
    idxs.forEach((i, n) => setTimeout(() => { const b = buttons[i]; if (!b) return; b.setState('eliminated'); sfx.play('pop'); }, n * 160));
    return el;
  };
  el.lock = () => { locked = true; buttons.forEach((b) => { if (b.state === 'idle') b.setState('disabled'); }); return el; };
  el.unlock = () => { locked = false; if (chosen === null && !revealed) buttons.forEach((b) => { if (b.state === 'disabled') b.setState('idle'); }); return el; };
  Object.defineProperty(el, 'buttons', { get: () => buttons });
  Object.defineProperty(el, 'chosen', { get: () => chosen });
  Object.defineProperty(el, 'marked', { get: () => marked });
  if (o.keys !== false) listenKeys(el, (key) => {
    const i = '1234'.indexOf(key);
    if (key.length !== 1 || i < 0 || i >= buttons.length || locked || chosen !== null || revealed) return false;
    if (buttons[i].state !== 'idle' && !(o.mark && buttons[i].state === 'marked')) return false;
    el.press(i); return true;
  });
  if (o.options) el.setOptions(o.options);
  return el;
}

/**
 * Botones Verdadero / Falso.
 * o: { onSelect(boolean), labels: ['Verdadero', 'Falso'], keyHint=true (V / F), sound, keys=true (teclas V / F integradas) }
 * Métodos: reveal({ correct: boolean, chosen: boolean|null }), reset(), lock(), unlock(), press(boolean), chosen
 */
export function TrueFalse(o = {}) {
  const labels = o.labels ?? ['Verdadero', 'Falso'];
  let chosen = null, locked = false, revealed = false;
  const mk = (val) => {
    const mark = h('span.answer__mark', { aria: { hidden: 'true' } });
    const b = h('button.answer.answer--tf', { type: 'button', class: val ? 'answer--true' : 'answer--false', aria: { label: val ? labels[0] : labels[1] } },
      h('span.answer__face',
        h('span.answer__shape', { aria: { hidden: 'true' } }, glyph(val ? 'check' : 'cross')),
        h('span.answer__text', val ? labels[0] : labels[1]),
        o.keyHint === false ? null : h('kbd.kbd.kbd--auto.answer__key', { aria: { hidden: 'true' } }, val ? 'V' : 'F')),
      mark);
    b._mark = mark; b._val = val;
    b.addEventListener('click', () => pick(val));
    b.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && !b.disabled) sfx.play('hover'); });
    return b;
  };
  const bt = mk(true), bf = mk(false);
  const el = h('div', { class: ['truefalse', o.class], role: 'group', aria: { label: 'Verdadero o falso' } }, bt, bf);
  const setCls = (b, s) => { for (const k of ['selected', 'correct', 'wrong', 'dim', 'disabled']) b.classList.toggle(`is-${k}`, k === s); b.disabled = s !== null; b._mark.replaceChildren(...(s === 'correct' ? [glyph('check')] : s === 'wrong' ? [glyph('cross')] : [])); };
  function pick(val) {
    if (locked || chosen !== null || revealed) return;
    chosen = val;
    if (o.sound !== false) sfx.play('click');
    setCls(val ? bt : bf, 'selected'); setCls(val ? bf : bt, 'disabled');
    o.onSelect?.(val);
  }
  el.press = (val) => { const b = val ? bt : bf; if (!b.disabled) { b.classList.add('is-pressed'); setTimeout(() => b.classList.remove('is-pressed'), 140); pick(val); } return el; };
  el.reveal = ({ correct, chosen: ch = chosen, sound = false } = {}) => {
    revealed = true;
    const good = correct ? bt : bf, other = correct ? bf : bt;
    setCls(good, 'correct'); setCls(other, ch === !correct ? 'wrong' : 'dim');
    if (ch === correct) celebrate(good);
    if (sound === true) sfx.play(ch === correct ? 'correct' : (ch == null ? 'timeUp' : 'wrong'));
    return el;
  };
  el.reset = () => { chosen = null; locked = false; revealed = false; setCls(bt, null); setCls(bf, null); return el; };
  el.lock = () => { locked = true; if (chosen === null) { bt.disabled = bf.disabled = true; bt.classList.add('is-disabled'); bf.classList.add('is-disabled'); } return el; };
  el.unlock = () => { locked = false; if (chosen === null && !revealed) el.reset(); return el; };
  Object.defineProperty(el, 'chosen', { get: () => chosen });
  if (o.keys !== false) listenKeys(el, (key) => {
    if ((key !== 'v' && key !== 'f') || locked || chosen !== null || revealed) return false;
    el.press(key === 'v'); return true;
  });
  return el;
}


/**
 * Tarjeta de pregunta (papel blanco, texto grande).
 * o: { text, image ({ src, alt, w, h } | null: dibujo bajo el enunciado), zoom=true (tocarlo lo amplía; nunca con projector), number, total, category, categoryIcon (emoji|nodo), difficulty (1|2|3|4), align: 'center'|'left',
 *      onSpeak (muestra botón 🔊), slot (nodo decorativo arriba-izquierda: mascota), projector (texto enorme, modo clase), chips: [nodos] }
 *      guide ('lumi': quien acompaña a la explicación es Lumi y no el guía elegido; tutorial, clase proyectada y paquetes),
 *      sound ({ src, ms } | null: botón de escuchar), canSkipSound, soundTimed, soundRemote, soundTyping (ver ui/soundbox.js), onCannotHear (cambiar la pregunta por otra sin sonido),
 * Métodos: setQuestion({ ...lo mismo }, { animate=true }), showExplanation(texto, { correct: true|false|null, title, say (qué se oía), report (nodo en la línea del título, a la derecha: ReportButton) }), hideExplanation(), closeZoom() (cierra lo que haya
 * ampliado, sea su imagen, las tarjetas o un mapa: al acabarse el tiempo o llegar la corrección), textEl, sound (la pieza del sonido: auto(), stop())
 */
export function QuestionCard(o = {}) {
  const top = h('div.qcard__top');
  const text = h('h2.qcard__text', { tabindex: '-1' });
  const explain = h('div.qcard__explain', { role: 'status', aria: { live: 'polite' } });
  explain.hidden = true;
  const pic = h('div.qcard__pic');
  pic.hidden = true;
  const sound = SoundBox({ onCannotHear: o.onCannotHear });
  let shownPic;
  let speakBtn = null;
  const el = h('article', { class: ['qcard', 'on-paper', { 'qcard--center': o.align !== 'left', 'qcard--projector': o.projector }, o.class], aria: { label: 'Pregunta' } },
    o.slot ? h('div.qcard__slot', o.slot) : null, top, text, sound, pic, explain);
  if (o.onSpeak) {
    speakBtn = h('button.btn.btn--info.btn--sm.btn--icon.btn--round.qcard__speak', { type: 'button', aria: { label: 'Leer en voz alta' }, title: 'Leer en voz alta', 'on:click': () => { sfx.play('click'); o.onSpeak(); } },
      h('span.btn__face', h('span.btn__icon', glyph('sound'))));
    el.appendChild(speakBtn);
  }
  function paintPic(img) {
    const key = img ? `${img.src}|${img.alt}` : '';
    if (key === shownPic) return;                    // misma pregunta repintada (doble, escudo): la imagen no parpadea
    shownPic = key;
    pic.hidden = !img;
    el.classList.toggle('has-pic', !!img);
    if (!img) { pic.replaceChildren(); return; }
    const ar = { '--pic-ar': ((Number(img.w) || 4) / (Number(img.h) || 3)).toFixed(4) };
    const zoom = o.zoom !== false && !o.projector && img.src;
    if (!zoom) { pic.replaceChildren(h('div.qcard__frame', { style: ar }, Picture(img))); return; }
    const p = Picture(img);                          // el alt lo lee la imagen; el botón solo dice que se puede ampliar
    pic.replaceChildren(h('button.qcard__frame.qcard__frame--zoom', { type: 'button', style: ar, title: 'Ampliar', 'on:click': () => openPicture(img, { credit: el.classList.contains('is-explained') }) },
      p, h('span.sr-only', ' (ampliar)'), h('span.qcard__loupe', { aria: { hidden: 'true' } }, glyph('zoom'))));
  }
  el.closeZoom = () => { closePicture(); return el; };      // también los dibujos de las tarjetas y un mapa en grande: taparían la corrección
  function paint(q) {
    paintPic(q.image ?? null);
    const d = DIFFICULTIES[q.difficulty];
    top.replaceChildren(
      ...(q.category ? [h('span.chip.chip--cat', q.categoryIcon ? iconNode(q.categoryIcon) : null, q.category)] : []),
      ...(d ? [DifficultyChip(d.id)] : []),
      ...(q.chips ?? []),
      ...(q.number != null ? [h('span.qcard__count', { aria: { label: `Pregunta ${q.number}${q.total ? ` de ${q.total}` : ''}` } }, h('b', String(q.number)), q.total ? ` / ${q.total}` : '')] : []),
    );
    top.hidden = !top.childNodes.length;
    text.textContent = juntas(q.text);
  }
  // aparte de `paint`: quien llama hace sonar la pregunta sin esperar a la animación del texto
  function setSound(q) {
    el.classList.toggle('has-sound', !!q.sound);
    sound.set(q.sound, { id: q.soundId ?? q.text, canSkip: q.canSkipSound, timed: q.soundTimed, typing: q.soundTyping, remote: q.soundRemote });
  }
  el.setQuestion = async (q, { animate: anim = true } = {}) => {
    explain.hidden = true; el.classList.remove('is-explained');
    setSound(q);
    el.closeZoom();
    // con imagen (la de antes o la de ahora) cambia el reparto de la pantalla: se pinta de una vez, sin fundido previo
    if (anim && !reducedMotion() && (q.image || shownPic)) {
      paint(q);
      animate(text, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'spring' });
      if (q.image) animate(pic, [{ opacity: 0, transform: 'translateY(18px) scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 60, easing: 'spring', fill: 'backwards' });
    } else if (anim && !reducedMotion() && text.textContent) {
      await animate(text, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-12px)' }], { duration: 130, easing: 'in' }).finished;
      paint(q);
      animate(text, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'spring' });
    } else paint(q);
    return el;
  };
  el.showExplanation = (msg, { correct = null, title, say, report = null } = {}) => {
    sound.finish();
    // los profes pueden no escribir explicación: nada de «¿Sabías que…?» ni «Mira:» sin nada detrás
    if (!msg && !say && correct === null) return el.hideExplanation();
    let t = title ?? (correct === true ? '¡Correcto!' : correct === false ? '¡Casi! Mira:' : '¿Sabías que...?');
    if (!msg && correct === null) t = 'Lo que se oía';
    else if (!msg) t = t.replace(/\s*(Mira|Fíjate):$/, '').replace(/:$/, '.');
    explain.className = `qcard__explain${correct === true ? ' is-ok' : correct === false ? ' is-bad' : ''}`;
    const mood = correct === true ? 'cheer' : correct === false ? 'sad-soft' : 'point';
    explain.replaceChildren(h('span.qcard__explain-icon', { aria: { hidden: 'true' } }, safeArt('guideEl', { guide: o.guide, size: 54, mood, animated: true }) ?? iconNode(correct === true ? 'check' : 'info')), h('div', report ? h('div.qcard__explain-head', h('b', t), report) : h('b', t), juntas(msg), say ? h('span.qcard__say', msg || correct !== null ? 'Se oía: ' : null, h('strong', say.includes('«') ? say : `«${say}»`)) : null));
    el.closeZoom();
    showCredits(pic);
    // al aparecer la explicación las imágenes ceden sitio: se deslizan a su nuevo tamaño
    const screen = el.closest('.has-media');
    glide(screen?.querySelectorAll('.qcard__frame, .answers--img .answer') ?? [], () => { explain.hidden = false; el.classList.add('is-explained'); report?.fit?.(); });
    animate(explain, [{ opacity: 0, transform: 'translateY(12px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'spring' });
    return el;
  };
  el.hideExplanation = () => { explain.hidden = true; el.classList.remove('is-explained'); return el; };
  el.textEl = text;
  el.sound = sound;
  setSound(o); paint(o);
  return el;
}
