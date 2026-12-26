// TriviGalaxia — MIS CLASES · DOCENTE · «Vacaciones y fiestas» (docs/DEBERES.md §12.3): valen para todas sus clases.
//
//   openHolidays(ctx, { onChange })      hoja con las de costumbre (puestas; se quitan con un toque y se pueden volver a poner) y las suyas

import { h, mount, useCss } from '/js/core/dom.js';
import { Button, IconButton, SkeletonRows, TextField } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Field, Sheet, keepFocus } from './mandar/comun.js';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const day = (iso) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
/** «22 dic a 7 ene», «19 a 29 mar», «12 oct». */
export const rangeText = ({ from, to }) => (from === to ? day(from) : from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} a ${day(to)}` : `${day(from)} a ${day(to)}`);

export async function openHolidays(ctx, { onChange } = {}) {
  await useCss('/css/views/mandar.css');
  const list = h('div.mnd-vac'), form = h('div.mnd-vac__form', { hidden: true }), said = h('p.sr-only', { aria: { live: 'polite' } });
  let data = null;
  const add = Button({ label: 'Añadir una de tu cole', icon: 'anadir', block: true, dataset: { act: 'anadir-fiesta' }, onClick: () => { if (form.hidden) { form.hidden = false; add.setLabel('Poner'); paintForm(); form.querySelector('input').focus(); } else save(); } });
  let F = null;
  function paintForm() {
    F = { name: TextField({ label: 'Cómo se llama', placeholder: 'Carnaval', maxLength: 30 }), from: h('input.mnd-fecha', { type: 'date', 'on:change': () => { if (!F.to.value || F.to.value < F.from.value) F.to.value = F.from.value; } }), to: h('input.mnd-fecha', { type: 'date' }), wrong: h('p.mnd-falta', { role: 'alert' }) };
    mount(form, F.name, h('div.mnd-vac__fechas', h('label', 'Del', F.from), h('label', 'Al', F.to)), F.wrong);
  }
  async function put(days, off, text) {
    try { data = await ctx.api.put('/assignments/holidays', { days: days.map(({ from, to, name }) => ({ from, to, name })), off }); said.textContent = text; ctx.sfx.play('select'); onChange?.(data); keepFocus(list, paint, 'button'); return true; } catch (e) { said.textContent = ''; if (F) F.wrong.textContent = ctx.api.messageOf(e); return false; }
  }
  const mine = () => data.days.filter((one) => one.own);
  async function save() {
    const name = F.name.value.trim(), from = F.from.value, to = F.to.value || from;
    if (!name || !from) { F.wrong.textContent = name ? 'Pon el día.' : 'Ponle un nombre.'; (name ? F.from : F.name.input).focus(); return; }
    if (to < from) { F.wrong.textContent = 'Acaba antes de empezar.'; F.to.focus(); return; }
    if (await put([...mine(), { from, to, name }], data.off, `${name}, puesta.`)) { form.hidden = true; add.setLabel('Añadir una de tu cole'); add.focus(); }
  }
  const Day = (one) => h('li', { class: { 'es-tuya': one.own } }, icon('calendario', { size: 34 }), h('span', h('b', one.name), h('small', one.own ? `${rangeText(one)} · la has puesto tú` : rangeText(one))),
    IconButton({ icon: 'close', label: `Quitar ${one.name}`, size: 'sm', round: true, variant: 'ghost', onClick: () => put(one.own ? mine().filter((x) => x !== one) : mine(), one.own ? data.off : [...new Set([...data.off, one.name])], `${one.name}, quitada.`) }));
  function paint() {
    mount(list, h('ul', [...data.days].sort((a, b) => a.from.localeCompare(b.from)).map(Day)),
      data.off.length ? Field(null, 'Las que has quitado', h('div.mnd-chapas', data.off.map((name) => Button({ label: `Volver a poner ${name}`, icon: 'anadir', variant: 'ghost', size: 'sm', onClick: () => put(mine(), data.off.filter((one) => one !== name), `${name}, puesta.`) })))) : null);
  }
  mount(list, SkeletonRows({ rows: 4 }));
  Sheet({ title: 'Vacaciones y fiestas', class: 'es-ancha', content: [h('p.mnd-pista', 'Esos días no sale nada ni se entrega nada. Valen para todas tus clases.'), said, list, form], doneButton: add });
  try { data = await ctx.api.get('/assignments/holidays'); paint(); } catch (e) { mount(list, h('p.mnd-ambar', ctx.api.messageOf(e))); add.setDisabled(true); }
}
