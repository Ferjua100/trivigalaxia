// TriviGalaxia — la respuesta de una pregunta de «Escribir» en el formulario del editor (paquetes/formulario.js).
//
//   const box = WriteBox(ctx, { draft: () => borrador, onChange(), onNext() });
//   box.paint() · box.place(campo, índice, mensaje, opts) → nodo o null · box.clear() · box.focusFirst()   (como paquetes/tarjetas.js)
//
// `fixed: true` (editar una pregunta del juego): no se puede pasar de número a palabra.
// Número (con su unidad, que se enseña al lado y no hay que escribir) o palabra, y «También vale…» para otras respuestas buenas.

import { h } from '/js/core/dom.js';
import { Button, IconButton, Segmented } from '/js/ui/index.js';
import { FORMAT_LIMITS, WRITE_MAX_LENGTH, normalizeWritten, redundantAlternatives } from '/shared/formats.js';
import { CountedField, cleanText } from './comun.js';
import { Note } from './tarjetas.js';

const LONG = 14;                                   // a partir de aquí, un niño se equivoca al escribir aunque se lo sepa
const maxOf = (kind) => Math.min(FORMAT_LIMITS.written, WRITE_MAX_LENGTH[kind]);

export function WriteBox(ctx, o) {
  const d = o.draft;
  const kindSel = Segmented({
    label: 'Qué hay que escribir', value: 'number', fill: true, class: 'pqe-write__kind',
    options: [{ value: 'number', label: 'Un número' }, { value: 'text', label: 'Una palabra' }],
    onChange: (v) => { d().kind = v; box.paint(); changed(); },
  });
  const answer = CountedField({ label: 'Respuesta correcta', hint: '', class: 'pqe-write__answer', onInput: (v) => { d().w = v; changed(); }, onEnter: () => (d().kind === 'number' ? unit.focus() : o.onNext()) });
  const unit = CountedField({ label: 'Unidad', optional: true, max: FORMAT_LIMITS.unit, placeholder: 'cm', hint: '', class: 'pqe-write__unit', onInput: (v) => { d().unit = v; changed(); }, onEnter: () => o.onNext() });
  answer.input.autocapitalize = unit.input.autocapitalize = 'none';

  /* ---------- también vale… ---------- */
  const others = h('div.pqe-write__others');
  let fields = [];
  const add = Button({ label: 'También vale…', icon: 'anadir', variant: 'ghost', size: 'sm', class: 'pqe-cards__add', title: 'Añadir otra respuesta que también se dará por buena', attrs: { 'data-pqe': 'tambien-vale' }, onClick: () => { d().ok.push(''); paintOthers(); changed(); fields.at(-1).focus(); } });
  function paintOthers() {
    fields = d().ok.map((text, i) => {
      const field = CountedField({ ariaLabel: `También vale, respuesta ${i + 1}`, value: text, max: maxOf(d().kind), placeholder: 'También vale…', hint: '', class: 'pqe-card__field', onInput: (v) => { d().ok[i] = v; changed(); }, onEnter: () => (fields[i + 1] ?? add).focus() });
      field.input.autocapitalize = 'none';
      return field;
    });
    others.replaceChildren(...fields.map((field, i) => h('div.pqe-write__other', field,
      IconButton({ icon: 'close', label: `Quitar la otra respuesta ${i + 1}`, size: 'sm', variant: 'ghost', class: 'pqe-cards__remove', onClick: () => { d().ok.splice(i, 1); paintOthers(); changed(); (fields[i] ?? add).focus(); } }))));
    add.hidden = d().ok.length >= FORMAT_LIMITS.alternatives;
  }

  /* ---------- avisos mientras se escribe ---------- */
  const note = Note();
  function warning() {
    const { kind, w, ok } = d();
    const text = cleanText(w), unitText = cleanText(d().unit) || undefined;
    const written = ok.map(cleanText).filter(Boolean);
    if (kind === 'number') {
      const wrong = [text, ...written].find((t) => t && normalizeWritten('number', t, unitText) === '');
      if (wrong) return `«${wrong}» no es un número. Escribe solo las cifras y pon la unidad aparte.`;
    }
    const spare = text ? redundantAlternatives({ t: 'write', q: d().q, kind, a: text, unit: unitText, ok: written }) : [];
    if (spare.length) return `«${written[spare[0]]}» ya vale sin ponerla: puedes quitarla.`;
    if (kind === 'text' && text.length > LONG && text.length <= maxOf(kind)) return 'Es una respuesta larga: cuanto más corta, menos se equivocan al escribirla.';
    return '';
  }
  const changed = () => { err.hidden = true; note.say(warning()); o.onChange(); };

  const err = h('p.pqe-form__err', { role: 'alert', hidden: true });
  const tip = h('p.pqe-write__tip');
  const box = h('fieldset.pqe-form__opts.pqe-write', h('legend.pqe-form__legend', o.fixed ? 'Respuesta' : 'Hay que escribir…'), o.fixed ? null : kindSel, h('div.pqe-write__row', answer, unit), tip, others, add, note, err);

  box.paint = () => {
    const { kind, w } = d(), isNumber = kind === 'number';
    kindSel.setValue(kind);
    answer.setMax(maxOf(kind)); answer.value = w; unit.value = d().unit;
    answer.input.placeholder = isNumber ? '56' : 'volcán';
    answer.input.inputMode = isNumber ? 'decimal' : 'text';
    unit.hidden = !isNumber;
    tip.textContent = isNumber ? 'Da igual que pongan 3,5 o 3.5. La unidad se enseña al lado y no hace falta escribirla.' : 'No importan las mayúsculas, las tildes ni el artículo: «el volcán» y «volcan» valen igual.';
    paintOthers(); note.say(warning());
  };
  box.clear = () => { err.hidden = true; for (const f of [answer, unit, ...fields]) f.clearState(); };
  box.place = (field, i, message, opts = {}) => {
    if (field === 'kind' || (field === 'ok' && i === null)) { err.textContent = message; err.hidden = false; return field === 'kind' ? kindSel.querySelector('[tabindex="0"]') : add; }
    // los huecos en blanco de «También vale» no se mandan: el índice es el de los escritos
    const target = { a: answer, unit, ok: fields.filter((f) => cleanText(f.value))[i] }[field];
    target?.setError(message, opts);
    return target ?? null;
  };
  box.focusFirst = () => answer.focus();
  return box;
}
