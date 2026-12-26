// TriviGalaxia — MANDAR DEBERES · «Para cuándo»: tres días y «Otro día», con su calendario (docs/DEBERES.md §2.3 y §12.3).
//
//   WhenField(M) → { el, refresh() }
//   openCalendar({ today, value, noSchool, first, onPick })   el calendario, con «Hoy, en clase» lo primero y las fiestas en gris

import { h, mount } from '/js/core/dom.js';
import { Button, IconButton, Segmented } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Sheet, Title } from './comun.js';
import { WEEKDAYS, addDays, dateText, dueAfter, dueOptions, dueText, monthsOf, nextOut, spainNow, weekdayOf } from './estado.js';

export function WhenField(M) {
  const { S } = M, el = h('div.mnd-campo.mnd-cuando');
  let key = null, bar = null;
  const set = (day) => M.set({ ...S.recipe, due: { day } });
  return {
    el,
    refresh() {
      const { recipe, start, schedule } = S, next = JSON.stringify([recipe.due, !!schedule, schedule?.weekday, schedule?.days, schedule?.at, !!S.rest, start.group.id]);
      if (next === key) return;
      key = next;
      if (S.rest) { mount(el, Title('calendario', 'Para cuándo'), h('p.mnd-fijo', icon('candado', { size: 20 }), dueText(recipe.due.day, start.today).replace(/^./, (c) => c.toUpperCase()))); return; }
      if (schedule) {                                            // programados: qué día de la semana se entregan
        const out = nextOut(schedule, start.today, spainNow()), sub = out && schedule.repeat === 'once' ? `Serán para ${dueText(dueAfter(out, schedule.weekday), start.today)}.` : 'El primero después de salir.';
        const box = Segmented({ size: 'sm', fill: true, label: 'Para qué día', value: String(schedule.weekday), options: [1, 2, 3, 4, 5].map((d) => ({ value: String(d), label: WEEKDAYS[d - 1].slice(0, 3) })), onChange: (v) => { M.setSchedule({ ...schedule, weekday: Number(v) }); el.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }); } });
        mount(el, Title('calendario', 'Son para el…'), box, h('p.mnd-pista', sub)); return;
      }
      const options = dueOptions(start, recipe.due.day), value = start.dueChoices.some((one) => one.day === recipe.due.day) ? recipe.due.day : 'otro', had = bar && el.contains(document.activeElement);
      bar = Segmented({ size: 'sm', fill: true, label: 'Para cuándo', value, options, onChange: (v) => { if (v === 'otro') ask(); else set(v); } });
      // «Otro día» ya elegido se puede volver a tocar para cambiar de día
      bar.addEventListener('click', (e) => { if (value === 'otro' && e.target.closest('[role="radio"]')?.getAttribute('aria-checked') === 'true') ask(); }, true);
      mount(el, Title('calendario', 'Para cuándo'), bar);
      if (had) bar.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
    },
  };
  function ask() {
    let picked = false;
    openCalendar({ today: S.start.today, value: S.recipe.due.day, noSchool: S.start.noSchool, onPick: (day) => { picked = true; set(day); }, onClose: () => { if (!picked) { key = null; M.refresh(); } } });
  }
}

export function openCalendar({ title = 'Para otro día', today, value, noSchool = [], inClass = true, onPick, onClose }) {
  const months = monthsOf(today, noSchool), host = h('div.mnd-mes');
  let at = Math.max(0, months.findIndex((m) => value?.startsWith(m.month)));
  const pick = (day) => { sheet.close(); onPick(day); };
  const has = new Map(noSchool.map((one) => [one.day, one.name]));
  function paint(focus) {
    const m = months[at], names = [...new Set(m.weeks.flat().filter((c) => c?.name).map((c) => c.name))];
    mount(host, h('header', IconButton({ icon: 'back', label: 'Mes anterior', size: 'sm', round: true, variant: 'ghost', onClick: () => go(-1) }), h('h3', { aria: { live: 'polite' } }, m.title), IconButton({ icon: 'next', label: 'Mes siguiente', size: 'sm', round: true, variant: 'ghost', onClick: () => go(1) })),
      h('div.mnd-mes__dias', { role: 'group', aria: { label: m.title } }, ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d, i) => h('i', { aria: { hidden: 'true' }, title: WEEKDAYS[i] }, d)),
        m.weeks.flat().map((c) => (c ? h('button', { type: 'button', disabled: c.off, tabindex: '-1', class: { 'es-fiesta': c.name, 'es-finde': c.weekend, 'es-hoy': c.today }, aria: { label: `${WEEKDAYS[weekdayOf(c.day) - 1]} ${dateText(c.day)}${c.name ? `, ${c.name}: sin clase` : ''}`, pressed: String(c.day === value) }, dataset: { day: c.day }, 'on:click': () => pick(c.day) }, String(c.n)) : h('span')))),
      h('p.mnd-pista', names.length ? `En gris, sin clase: ${names.join(', ')}.` : 'Se pueden entregar hasta la noche de ese día.'));
    host.querySelectorAll('header button')[0].disabled = at === 0; host.querySelectorAll('header button')[1].disabled = at === months.length - 1;
    const stop = host.querySelector(`[data-day="${focus ?? value}"]:not([disabled])`) ?? host.querySelector('[data-day]:not([disabled])');
    if (stop) { stop.tabIndex = 0; if (focus) stop.focus({ preventScroll: true }); }
  }
  const go = (by) => { const to = at + by; if (!months[to]) return; at = to; paint(); (host.querySelectorAll('header button')[by > 0 ? 1 : 0].disabled ? host.querySelector('[tabindex="0"]') : host.querySelectorAll('header button')[by > 0 ? 1 : 0])?.focus({ preventScroll: true }); };
  host.addEventListener('keydown', (e) => {
    const day = e.target.dataset?.day, by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!day || !by) return;
    e.preventDefault();
    const to = addDays(day, by), month = months.findIndex((m) => to.startsWith(m.month));
    if (month < 0 || !months[month].weeks.flat().some((c) => c?.day === to && !c.off)) return;
    at = month; paint(to);
  });
  paint();
  const sheet = Sheet({ title, done: null, onClose, content: [
    !inClass ? null : Button({ label: 'Hoy, en clase', sub: has.has(today) ? `${has.get(today)}: hoy no hay clase` : 'Para hacerlos ahora, en el aula', icon: 'sala', variant: 'secondary', block: true, dataset: { act: 'hoy' }, onClick: () => pick(today) }), host] });
  return sheet;
}
