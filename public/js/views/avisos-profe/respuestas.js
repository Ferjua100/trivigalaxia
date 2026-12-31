// TriviGalaxia — las respuestas de «Elegir» y de «Verdadero o falso» en el editor de una pregunta del juego (avisos-profe/editar.js). Las de los demás tipos son las
// cajas del editor de paquetes, con `fixed`. Mismos métodos que ellas: paint · place(campo, índice, mensaje, opts) → nodo o null · clear · focusFirst.
//
//   const box = ChoiceBox(ctx, { draft: () => borrador, max, onChange(), onNext() });      const box = TruthBox(ctx, { draft, onChange });

import { h, fx } from '/js/core/dom.js';
import { PictureThumb } from '/js/ui/index.js';
import { glyph, ANSWER_SHAPES, ANSWER_SHAPE_NAMES } from '/js/ui/glyphs.js';
import { CountedField } from '../paquetes/comun.js';

const LETTERS = ['a', 'b', 'c', 'd'];
const Mistake = () => h('p.pqe-form__err', { role: 'alert', hidden: true });

export function ChoiceBox(ctx, o) {
  const d = o.draft, fields = [], inputs = [], thumbs = [];
  const err = Mistake();
  const changed = () => { err.hidden = true; box.classList.remove('is-error'); o.onChange(); };
  const paintRight = () => rows.forEach((row, i) => row.classList.toggle('is-correct', d().a === i));
  const rows = LETTERS.map((letter, i) => {
    fields[i] = CountedField({
      ariaLabel: `Respuesta ${i + 1} (${ANSWER_SHAPE_NAMES[i]})`, max: o.max, placeholder: `Respuesta ${i + 1}`, hint: '', class: 'pqe-opt__field',
      lead: h('span', { class: ['pqe-opt__shape', `pqe-opt__shape--${letter}`], aria: { hidden: 'true' } }, glyph(ANSWER_SHAPES[i])),
      onInput: (v) => { d().o[i] = v; changed(); }, onEnter: () => (i < 3 ? fields[i + 1].focus() : o.onNext()),
    });
    const face = h('span.pqe-opt__ok-face', glyph('check'), h('span', 'Correcta'));
    inputs[i] = h('input.sr-only', { type: 'radio', name: 'avp-correcta', value: String(i), aria: { label: `La respuesta ${i + 1} es la correcta` }, 'on:change': () => { d().a = i; ctx.sfx.play('select'); fx.bump(face); paintRight(); changed(); } });
    thumbs[i] = h('span.pqe-opt__img.is-fixed', { hidden: true });
    return h('div.pqe-opt', { dataset: { i: String(i) } }, thumbs[i], fields[i], h('label.pqe-opt__ok', { title: 'Marcar como respuesta correcta' }, inputs[i], face));
  });
  const box = h('fieldset.pqe-form__opts', h('legend.pqe-form__legend', 'Respuestas', h('span.pqe-form__legend-tip', 'Marca cuál es la correcta')), rows, err);
  box.paint = () => {
    const { o: texts, a, conImg, oi } = d();
    box.classList.toggle('has-images', conImg);
    texts.forEach((text, i) => {
      fields[i].value = text; inputs[i].checked = a === i; thumbs[i].hidden = !conImg;
      if (conImg) thumbs[i].replaceChildren(PictureThumb(oi[i], { decorative: true }));
    });
    paintRight();
  };
  box.clear = () => { err.hidden = true; box.classList.remove('is-error'); for (const field of fields) field.clearState(); };
  box.place = (field, i, message, opts = {}) => {
    if (field !== 'o' && field !== 'a') return null;
    if (field === 'o' && fields[i]) { fields[i].setError(message, opts); return fields[i]; }
    err.textContent = message; err.hidden = false;
    if (field === 'a') box.classList.add('is-error');
    return field === 'a' ? inputs[0] : fields[0];
  };
  box.focusFirst = () => fields[0].focus();
  return box;
}

export function TruthBox(ctx, o) {
  const d = o.draft, err = Mistake();
  const option = (value, label, cls) => {
    const face = h('span', { class: ['pqe-tf__face', cls] }, glyph(value ? 'check' : 'cross'), h('span', label));
    const input = h('input.sr-only', { type: 'radio', name: 'avp-vf', value: String(value), 'on:change': () => { d().tf = value; ctx.sfx.play('select'); fx.bump(face); box.clear(); o.onChange(); } });
    return { value, input, el: h('label.pqe-tf__opt', input, face) };
  };
  const options = [option(true, 'Verdadera', 'pqe-tf__face--v'), option(false, 'Falsa', 'pqe-tf__face--f')];
  const box = h('fieldset.pqe-form__tf', h('legend.pqe-form__legend', 'La frase es…'), h('div.pqe-tf', options.map(({ el }) => el)), err);
  box.paint = () => { for (const { value, input } of options) input.checked = d().tf === value; };
  box.clear = () => { err.hidden = true; box.classList.remove('is-error'); };
  box.place = (field, i, message) => {
    if (field !== 'a') return null;
    err.textContent = message; err.hidden = false; box.classList.add('is-error');
    return options[0].input;
  };
  box.focusFirst = () => (options.find(({ input }) => input.checked) ?? options[0]).input.focus();
  return box;
}
