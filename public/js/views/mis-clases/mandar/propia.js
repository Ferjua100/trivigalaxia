// TriviGalaxia — MANDAR DEBERES · «Escribir una mía» (docs/DEBERES.md §4.1): pregunta, respuestas y pista. Se guarda en «Mis preguntas», un paquete
// propio normal, y entra ya en los deberes.
//
//   openOwn(M, { onDone(pregunta) })

import { h, mount } from '/js/core/dom.js';
import { Button, Segmented, TextField, glyph, openModal } from '/js/ui/index.js';
import { gradeToDifficulty } from '/shared/constants.js';
import { Field, keepFocus } from './comun.js';

const MAX = { q: 150, o: 42, x: 180 };                            // los de CUSTOM_LIMITS (server/services/custom/validate.js)
/** Lo que le falta, o la pregunta como la guarda el editor de paquetes. */
export function readOwn({ t, q, options, good, hint, d }) {
  const text = q.trim(), answers = options.map((one) => one.trim());
  if (text.length < 3) return { missing: 'Escribe la pregunta.', field: 'q' };
  if (t === 'truefalse') return good === null ? { missing: 'Di si es verdadero o falso.', field: 'good' } : { question: { t, d, q: text, a: good === 0, x: hint.trim() } };
  const empty = answers.findIndex((one) => !one);
  if (empty >= 0) return { missing: 'Faltan respuestas: son 4, una buena y tres malas.', field: empty };
  if (new Set(answers.map((one) => one.toLowerCase())).size < 4) return { missing: 'Hay dos respuestas iguales.', field: 0 };
  if (good === null) return { missing: 'Toca el círculo de la buena.', field: 'good' };
  return { question: { t: 'multiple', d, q: text, o: answers, a: good, x: hint.trim() } };
}

export function openOwn(M, { onDone }) {
  const { ctx } = M, D = { t: 'multiple', q: '', options: ['', '', '', ''], good: null, hint: '', d: gradeToDifficulty(M.grade) };
  const area = h('textarea.mnd-area', { rows: 2, maxlength: MAX.q, aria: { label: 'Pregunta' }, 'on:input': () => { D.q = area.value; clear(); } }), answers = h('div'), wrong = h('p.mnd-falta', { role: 'alert' });
  const clear = () => { wrong.textContent = ''; };
  function paint() {
    const two = D.t === 'truefalse';
    keepFocus(answers, () => mount(answers, h('div.mnd-propias', (two ? ['Verdadero', 'Falso'] : D.options).map((text, i) => h('div', { class: { 'es-bien': D.good === i } },
      h('button', { type: 'button', aria: { pressed: String(D.good === i), label: two ? `${text} es la buena` : `La respuesta ${i + 1} es la buena` }, dataset: { k: `buena-${i}`, act: 'buena' }, 'on:click': () => { D.good = i; ctx.sfx.play('select'); clear(); paint(); } }, D.good === i ? glyph('check') : null),
      two ? h('b', text) : h('input', { type: 'text', value: text, maxlength: MAX.o, dataset: { k: `respuesta-${i}` }, aria: { label: `Respuesta ${i + 1}` }, 'on:input': (e) => { D.options[i] = e.target.value; clear(); } }))))));
  }
  const kind = Segmented({ size: 'sm', fill: true, label: 'Tipo', value: 'multiple', options: [{ value: 'multiple', label: '4 respuestas' }, { value: 'truefalse', label: 'Verdadero o falso' }], onChange: (t) => { D.t = t; D.good = null; clear(); paint(); } });
  const add = Button({ label: 'Añadir a los deberes', icon: 'check', block: true, dataset: { act: 'anadir' }, onClick: async () => {
    const { question, missing, field } = readOwn(D);
    if (missing) { wrong.textContent = missing; ctx.sfx.play('error'); (field === 'q' ? area : field === 'good' ? answers.querySelector('button') : answers.querySelector(`[data-k="respuesta-${field}"]`))?.focus(); return; }
    add.setLoading(true);
    try { const done = await ctx.api.post('/assignments/own-question', { question }); m.close(); onDone(done.question); } catch (e) { add.setLoading(false); wrong.textContent = ctx.api.messageOf(e); }
  } });
  paint();
  const m = openModal({ title: 'Una pregunta mía', align: 'left', size: 'lg', class: 'mnd-propia', content: [
    Field(null, 'Pregunta', area), kind, Field(null, 'Respuestas. Toca la buena.', answers),
    TextField({ label: 'Pista al corregir (si quieres)', maxLength: MAX.x, onInput: (v) => { D.hint = v; } }),
    h('p.mnd-pista', 'Se guarda en «Mis preguntas» para otro día. ', h('a', { href: '#/paquetes' }, 'Hacerla completa en Mis paquetes'), ', con foto o sonido.'), wrong], actions: [add] });
  requestAnimationFrame(() => area.focus());
}
