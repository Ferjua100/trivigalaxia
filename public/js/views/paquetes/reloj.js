// TriviGalaxia — la respuesta de «Poner el reloj» en el formulario del editor (paquetes/formulario.js): se mueven las agujas del reloj de la pregunta, o se
// escribe la hora. Con «Contar minutos», ese reloj marca la hora de salida y la respuesta se calcula sola.
//
//   const box = ClockBox(ctx, { draft: () => borrador, onChange(), onNext() });      // métodos, como los de paquetes/escribir.js
// `fixed: true` (editar una pregunta del juego): solo la hora; el reloj, su salto y dónde empieza no se cambian.

import { h } from '/js/core/dom.js';
import { Button, IconButton, Segmented } from '/js/ui/index.js';
import { ClockBoard } from '/js/ui/clock.js';
import { clockArt } from '/js/ui/clock-face.js';
import { CLOCK_FACES, CLOCK_STEPS, HANDS_LIMITS, isDigital, spanOf, timeDigits, timeText, timeWords } from '/shared/hands.js';
import { handsAdvice, readHour } from '/shared/teacher-formats.js';
import { CountedField, cleanText } from './comun.js';
import { rightTimes, tidyDraft } from './propuestas.js';
import { Note } from './tarjetas.js';

const FACES = { numeros: 'Números', romanos: 'Romanos', rayas: 'Rayas', digital: 'Digital', digital24: '24 horas' };
const capital = (text) => text[0].toUpperCase() + text.slice(1);

export function ClockBox(ctx, o) {
  const d = o.draft;
  const mode = Segmented({
    label: 'Qué se pregunta', value: 'hora', fill: true, class: 'pqh-mode', options: [{ value: 'hora', label: 'Poner una hora' }, { value: 'cuenta', label: 'Contar minutos' }],
    onChange: (v) => {
      const was = main();
      d().cuenta = v === 'cuenta';
      if (!cleanText(main())) setMain(was);          // la hora que ya se veía en el reloj sirve para lo otro
      const keep = wanted;
      reach(); box.paint(); wanted = keep; changed();
    },
  });

  /* ---------- la hora que se ve en el reloj: la respuesta o, al contar minutos, la de salida ---------- */
  const main = () => (d().cuenta ? d().base : d().ha[0] ?? '');
  const setMain = (text) => { if (d().cuenta) d().base = text; else d().ha[0] = text; };
  const board = ClockBoard({ keys: false, autofocus: false, hint: false, animateIn: false, sound: false, onChange: (n) => { if (n === null) return; setMain(timeDigits(n, d().face)); hour.value = main(); hour.clearState(); changed(); } });
  const hour = CountedField({
    label: 'O escríbela', hint: '', placeholder: '16:35', class: 'pqh-hour', onEnter: () => (d().cuenta ? shift.focus() : o.onNext()),
    onInput: (text) => { setMain(text); reach(); paintBoard(); changed(); },
  });
  hour.input.inputMode = 'text'; hour.input.autocapitalize = 'none';
  const words = h('p.pqh-words', { role: 'status' });
  let shown = '';
  /** Escribiendo 4:12, o contando 7 minutos, con saltos de 5 no se llegaría: se baja el salto y se dice. */
  function reach() {
    if (o.fixed) return;
    const { cuenta, ha, shift: gone, from: start } = d(), times = [main(), ...(cuenta ? [] : ha.slice(1)), start].map(readHour).filter((n) => n !== null);
    if (cuenta) times.push(Number(/^\s*[+−-]?\s*(\d{1,3})\s*$/.exec(gone)?.[1] ?? 0));       // lo que pasa, desde una hora a la que se llega
    if (!times.length) return;
    d().step = [...CLOCK_STEPS].reverse().find((step) => step <= wanted && times.every((n) => n % step === 0));
    stepSel.setValue(d().step);
  }
  let wanted = 5;                                        // el salto que se ha elegido: si la hora siguiente ya lo permite, se vuelve a él
  function paintBoard() {
    legend.replaceChildren(d().cuenta ? 'Son…' : 'Hay que poner…', h('span.pqe-form__legend-tip', isDigital(d().face) ? 'Pulsa los botones del reloj' : 'Mueve las agujas'));
    box.classList.toggle('is-digital', isDigital(d().face));
    const { face, step } = d(), key = `${face}|${step}`, n = readHour(main()), value = n === null ? null : n % spanOf(face);
    if (key !== shown) { shown = key; board.setQuestion({ hands: { face, step, from: 0, say: 'place' } }, { value }); board.actions.hidden = true; } else board.setValue(value);
  }

  /* ---------- contar minutos ---------- */
  const shift = CountedField({ label: 'Pasan', hint: '', placeholder: '25', class: 'pqh-shift__n', affix: h('span.pqh-shift__unit', 'minutos'), onInput: (v) => { d().shift = v; reach(); paintBoard(); changed(); }, onEnter: () => o.onNext() });
  shift.input.inputMode = 'numeric';
  const way = Segmented({ label: 'Hacia dónde se cuenta', value: 'despues', fill: true, class: 'pqh-shift__way', options: [{ value: 'despues', label: 'Después' }, { value: 'antes', label: 'Antes' }], onChange: (v) => { d().antes = v === 'antes'; changed(); } });
  const shiftBox = h('div.pqh-shift', shift, way);

  /* ---------- también vale… ---------- */
  const others = h('div.pqe-write__others');
  let fields = [];
  const add = Button({ label: 'También vale…', icon: 'anadir', variant: 'ghost', size: 'sm', class: 'pqe-cards__add', title: 'Añadir otra hora que también se dará por buena', onClick: () => { d().ha.push(''); paintOthers(); changed(); fields.at(-1).focus(); } });
  function paintOthers() {
    fields = d().ha.slice(1).map((text, k) => CountedField({ ariaLabel: `También vale, hora ${k + 2}`, value: text, placeholder: '5:00', hint: '', class: 'pqe-card__field', onInput: (v) => { d().ha[k + 1] = v; reach(); paintBoard(); changed(); }, onEnter: () => (fields[k + 1] ?? add).focus() }));
    others.replaceChildren(...fields.map((field, k) => h('div.pqe-write__other', field, IconButton({ icon: 'close', label: `Quitar la hora ${k + 2}`, size: 'sm', variant: 'ghost', class: 'pqe-cards__remove', onClick: () => { d().ha.splice(k + 1, 1); paintOthers(); changed(); (fields[k] ?? add).focus(); } }))));
    add.hidden = d().cuenta || d().ha.length >= HANDS_LIMITS.rights; others.hidden = d().cuenta;
  }

  /* ---------- cómo es el reloj ---------- */
  const faceSel = Segmented({
    label: 'Cómo es el reloj', value: 'numeros', fill: true, class: 'pqh-faces', options: Object.entries(FACES).map(([value, label]) => ({ value, label, icon: clockArt(value === 'digital24' ? 970 : 250, value) })),
    onChange: (v) => {
      const n = readHour(main());
      d().face = v;
      if (n !== null) setMain(timeDigits(n % spanOf(v), v));
      hour.value = main(); paintBoard(); changed();
    },
  });
  faceSel.querySelectorAll('[role="radio"]').forEach((btn, i) => { btn.title = CLOCK_FACES[Object.keys(FACES)[i]]; btn.setAttribute('aria-label', btn.title); });
  const stepSel = Segmented({
    label: 'De cuánto en cuánto se mueven los minutos', value: 5, fill: true, class: 'pqh-steps', options: CLOCK_STEPS.map((step) => ({ value: step, label: `${step} en ${step}` })),
    onChange: (v) => { d().step = wanted = v; paintBoard(); changed(); },
  });
  stepSel.querySelectorAll('[role="radio"]').forEach((btn, i) => { btn.title = `De ${CLOCK_STEPS[i]} en ${CLOCK_STEPS[i]} minutos`; btn.setAttribute('aria-label', btn.title); });
  const from = CountedField({ label: 'Al empezar marca', optional: true, hint: 'Vacío: las 12:00, o la hora de salida.', placeholder: '12:00', class: 'pqh-from', onInput: (v) => { d().from = v; reach(); paintBoard(); changed(); }, onEnter: () => o.onNext() });
  const more = h('details.pqm-list.pqh-more', h('summary', h('span', 'Más opciones')), from);

  /* ---------- avisos ---------- */
  const note = Note();
  /** Aquí hacia dónde se cuenta se dice con un botón, no con el signo. */
  const told = (message) => (o.fixed ? message.replace(/ Pon saltos de \d+\.$/, ' Pon otra hora.').replace(/ Elige otra hora de salida\.$/, ' Pon otra hora.') : message).replace(/, con un menos delante si se va hacia atrás: .*|: 50, o -20 si se va hacia atrás\./, '.');
  function paintResult() {
    const { value, errors } = tidyDraft(d()), { cuenta } = d(), n = readHour(main());
    if (!cuenta) words.textContent = n === null ? '' : capital(isDigital(d().face) ? `${timeText(n, d().face)}: ${timeWords(n)}.` : `${timeWords(n)}.`);
    else words.textContent = value ? `Hay que poner ${timeText(rightTimes(value)[0], value.face)}.` : '';
    words.hidden = !words.textContent;
    const ready = cleanText(main()) && (!cuenta || cleanText(d().shift));
    note.say(value ? (d().step < wanted ? `Para llegar a esa hora, los minutos irán de ${d().step} en ${d().step}.` : cleanText(d().q) || d().step === 1 ? handsAdvice({ ...value, t: 'clock', q: d().q, d: d().d })[0] ?? '' : '') : ready ? told(errors[0].message) : '');
  }
  const changed = () => { err.hidden = true; box.classList.remove('is-error'); o.onChange(); paintResult(); };

  const err = h('p.pqe-form__err', { role: 'alert', hidden: true });
  const legend = h('legend.pqe-form__legend');
  const box = h('fieldset.pqe-form__opts.pqh', legend, o.fixed ? null : mode,
    h('div.pqh-stage', h('div.pqh-clock', board), h('div.pqh-side', hour, shiftBox, words, others, add)),
    o.fixed ? null : h('div.pqh-look', h('div.pqh-set', h('span.pqe-form__label', 'Reloj'), faceSel), h('div.pqh-set', h('span.pqe-form__label', 'Va de'), stepSel)),
    o.fixed ? null : more, note, err);

  box.paint = () => {
    const { cuenta, antes, face, step } = d();
    wanted = step;
    mode.setValue(cuenta ? 'cuenta' : 'hora'); way.setValue(antes ? 'antes' : 'despues'); faceSel.setValue(face); stepSel.setValue(step);
    hour.value = main(); shift.value = d().shift; from.value = d().from; shiftBox.hidden = !cuenta; if (d().from) more.open = true;
    paintBoard(); paintOthers(); paintResult();
  };
  box.clear = () => { err.hidden = true; box.classList.remove('is-error'); for (const f of [hour, shift, from, ...fields]) f.clearState(); };
  box.place = (field, i, message, opts = {}) => {
    note.say('');                                        // lo mismo ya sale en su campo
    if (o.fixed) { hour.setError(told(message), opts); return hour; }
    if (field === 'face' || field === 'step') { err.textContent = message; err.hidden = false; return (field === 'face' ? faceSel : stepSel).querySelector('[tabindex="0"]'); }
    if (field === 'from') more.open = true;
    // las horas en blanco no se mandan: el índice es el de las escritas
    const written = [hour, ...fields].filter((f) => cleanText(f.value));
    const target = { a: i === null ? hour : written[i] ?? hour, base: hour, shift, from }[field];
    target?.setError(told(message), opts);
    return target ?? null;
  };
  box.focusFirst = () => hour.focus();
  return box;
}
