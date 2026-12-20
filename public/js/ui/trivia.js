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
//   grid.press(i)                               // desde atajos de teclado: ctx.keys({ '1': () => grid.press(0), ... })
//
//   const tf = TrueFalse({ onSelect: (valor) => enviar(valor) });  tf.reveal({ correct: true, chosen: false });
//
//   const card = QuestionCard({ text, number: 3, total: 10, category: 'Planeta Númerix', categoryIcon: '🔢', difficulty: 2 });
//   card.setQuestion({ text, number, ... });  card.showExplanation('Las arañas tienen 8 patas.', { correct: true });

import { h, animate, reducedMotion } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { glyph, iconNode, ANSWER_SHAPES, ANSWER_SHAPE_NAMES } from './glyphs.js';

export const ANSWER_STATES = ['idle', 'selected', 'correct', 'wrong', 'dim', 'eliminated', 'disabled'];
const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Un botón de respuesta. Normalmente se usa a través de AnswerGrid.
 * o: { index: 0..3, text, onSelect(index), keyHint=true (muestra 1-4), state='idle', shape (nodo propio) }
 * Métodos: setState(estado), setText(t), state
 */
export function AnswerButton(o = {}) {
  const i = o.index ?? 0;
  const text = h('span.answer__text', o.text ?? '');
  const mark = h('span.answer__mark', { aria: { hidden: 'true' } });
  const el = h('button.answer', {
    type: 'button', dataset: { i: String(i) }, class: o.class,
    aria: { label: `${LETTERS[i] ?? i + 1}, ${ANSWER_SHAPE_NAMES[i] ?? ''}: ${o.text ?? ''}` },
  },
  h('span.answer__face',
    h('span.answer__shape', { aria: { hidden: 'true' } }, o.shape ?? glyph(ANSWER_SHAPES[i] ?? 'circle')),
    text,
    o.keyHint === false ? null : h('kbd.kbd.kbd--auto.answer__key', { aria: { hidden: 'true' } }, String(i + 1))),
  mark);
  let state = 'idle';
  el.setState = (s) => {
    if (!ANSWER_STATES.includes(s)) s = 'idle';
    state = s;
    for (const k of ANSWER_STATES) if (k !== 'idle') el.classList.toggle(`is-${k}`, k === s);
    el.disabled = s !== 'idle';
    el.setAttribute('aria-pressed', String(s === 'selected' || s === 'correct' || s === 'wrong'));
    if (s === 'correct') mark.replaceChildren(glyph('check'));
    else if (s === 'wrong') mark.replaceChildren(glyph('cross'));
    else mark.replaceChildren();
    return el;
  };
  el.setText = (t) => { text.textContent = t ?? ''; el.setAttribute('aria-label', `${LETTERS[i] ?? i + 1}, ${ANSWER_SHAPE_NAMES[i] ?? ''}: ${t ?? ''}`); return el; };
  Object.defineProperty(el, 'state', { get: () => state });
  el.addEventListener('click', () => { if (state === 'idle') o.onSelect?.(i); });
  el.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && state === 'idle') sfx.play('hover'); });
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
 * o: { options: [texto...], onSelect(index), layout: 'grid'|'stack'|'compact'|'shapes', keyHint, sound=true, animateIn=true }
 * Métodos: setOptions(arr, { animate }), select(i) (marca sin avisar), press(i) (como un clic), reveal({ correct, chosen, sound }),
 *          eliminate([i...]), lock(), unlock(), buttons (array), chosen
 */
export function AnswerGrid(o = {}) {
  const el = h('div', { class: ['answers', o.layout && o.layout !== 'grid' ? `answers--${o.layout}` : null, o.class], role: 'group', aria: { label: 'Respuestas' } });
  let buttons = [], chosen = null, locked = false, revealed = false;

  function onPick(i) {
    if (locked || chosen !== null || revealed) return;
    chosen = i;
    if (o.sound !== false) sfx.play('click');
    buttons.forEach((b, k) => { if (b.state === 'eliminated') return; b.setState(k === i ? 'selected' : 'disabled'); });
    o.onSelect?.(i);
  }
  el.setOptions = (opts = [], { animate: anim = o.animateIn !== false } = {}) => {
    chosen = null; locked = false; revealed = false;
    buttons = opts.map((t, i) => AnswerButton({ index: i, text: t, keyHint: o.keyHint, onSelect: onPick }));
    el.replaceChildren(...buttons);
    if (anim && !reducedMotion()) {
      buttons.forEach((b, i) => animate(b, [{ opacity: 0, transform: 'translateY(26px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 60 + i * 70, easing: 'spring', fill: 'backwards' }));
    }
    return el;
  };
  el.select = (i) => { chosen = i; buttons.forEach((b, k) => { if (b.state !== 'eliminated') b.setState(k === i ? 'selected' : 'disabled'); }); return el; };
  el.press = (i) => { const b = buttons[i]; if (b && b.state === 'idle' && !locked) { b.classList.add('is-pressed'); setTimeout(() => b.classList.remove('is-pressed'), 140); onPick(i); } return el; };
  /** Muestra la corrección. correct: índice correcto; chosen: lo que eligió el jugador (o null si no contestó). */
  el.reveal = ({ correct, chosen: ch = chosen, sound = o.sound !== false } = {}) => {
    revealed = true;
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
    idxs.forEach((i, n) => setTimeout(() => { const b = buttons[i]; if (!b) return; b.setState('eliminated'); sfx.play('pop'); }, n * 160));
    return el;
  };
  el.lock = () => { locked = true; buttons.forEach((b) => { if (b.state === 'idle') b.setState('disabled'); }); return el; };
  el.unlock = () => { locked = false; if (chosen === null && !revealed) buttons.forEach((b) => { if (b.state === 'disabled') b.setState('idle'); }); return el; };
  Object.defineProperty(el, 'buttons', { get: () => buttons });
  Object.defineProperty(el, 'chosen', { get: () => chosen });
  if (o.options) el.setOptions(o.options);
  return el;
}

/**
 * Botones Verdadero / Falso.
 * o: { onSelect(boolean), labels: ['Verdadero', 'Falso'], keyHint=true (V / F), sound }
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
  el.reveal = ({ correct, chosen: ch = chosen, sound = o.sound !== false } = {}) => {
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
  return el;
}

/**
 * Tarjeta de pregunta (papel blanco, texto grande).
 * o: { text, number, total, category, categoryIcon (emoji|nodo), difficulty (1|2|3), align: 'center'|'left',
 *      onSpeak (muestra botón 🔊), slot (nodo decorativo arriba-izquierda: mascota), projector (texto enorme, modo clase), chips: [nodos] }
 * Métodos: setQuestion({ ...lo mismo }, { animate=true }), showExplanation(texto, { correct: true|false|null, title }), hideExplanation(), textEl
 */
export function QuestionCard(o = {}) {
  const top = h('div.qcard__top');
  const text = h('h2.qcard__text', { tabindex: '-1' });
  const explain = h('div.qcard__explain', { role: 'status', aria: { live: 'polite' } });
  explain.hidden = true;
  let speakBtn = null;
  const el = h('article', { class: ['qcard', 'on-paper', { 'qcard--center': o.align !== 'left', 'qcard--projector': o.projector }, o.class], aria: { label: 'Pregunta' } },
    o.slot ? h('div.qcard__slot', o.slot) : null, top, text, explain);
  if (o.onSpeak) {
    speakBtn = h('button.btn.btn--info.btn--sm.btn--icon.btn--round.qcard__speak', { type: 'button', aria: { label: 'Leer en voz alta' }, title: 'Leer en voz alta', 'on:click': () => { sfx.play('click'); o.onSpeak(); } },
      h('span.btn__face', h('span.btn__icon', glyph('sound'))));
    el.appendChild(speakBtn);
  }
  function paint(q) {
    const d = DIFFICULTIES[q.difficulty];
    top.replaceChildren(
      ...(q.category ? [h('span.chip', q.categoryIcon ? iconNode(q.categoryIcon) : null, q.category)] : []),
      ...(d ? [h('span.chip', iconNode(d.icon), d.name)] : []),
      ...(q.chips ?? []),
      ...(q.number != null ? [h('span.qcard__count', { aria: { label: `Pregunta ${q.number}${q.total ? ` de ${q.total}` : ''}` } }, h('b', String(q.number)), q.total ? ` / ${q.total}` : '')] : []),
    );
    top.hidden = !top.childNodes.length;
    text.textContent = q.text ?? '';
  }
  el.setQuestion = async (q, { animate: anim = true } = {}) => {
    explain.hidden = true;
    if (anim && !reducedMotion() && text.textContent) {
      await animate(text, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-12px)' }], { duration: 130, easing: 'in' }).finished;
      paint(q);
      animate(text, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'spring' });
    } else paint(q);
    return el;
  };
  el.showExplanation = (msg, { correct = null, title } = {}) => {
    const t = title ?? (correct === true ? '¡Correcto!' : correct === false ? '¡Casi! Mira:' : '¿Sabías que...?');
    explain.className = `qcard__explain${correct === true ? ' is-ok' : correct === false ? ' is-bad' : ''}`;
    explain.replaceChildren(h('span.qcard__explain-icon.emoji', { aria: { hidden: 'true' } }, correct === true ? '🎉' : '💡'), h('div', h('b', t), msg ?? ''));
    explain.hidden = false;
    animate(explain, [{ opacity: 0, transform: 'translateY(12px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'spring' });
    return el;
  };
  el.hideExplanation = () => { explain.hidden = true; return el; };
  el.textEl = text;
  paint(o);
  return el;
}
