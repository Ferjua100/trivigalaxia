// TriviGalaxia — MIS CLASES · PROFE · el clan: «Abrir ahora» y el horario del chat (docs/CLAN.md §7). Se guarda al tocar. Ninguna hora está prohibida.
import { h, mount } from '/js/core/dom.js';
import { Button, IconButton, Switch, openModal } from '/js/ui/index.js';
import { CLAN } from '/shared/clan.js';
import { Hint, Warn } from './comun.js';

const AFTERNOONS = CLAN.chat.hours.slots, EVERY_DAY = [{ days: [1, 2, 3, 4, 5, 6, 7], from: '10:00', to: '21:00' }];
export const PLANS = [
  { id: 'tardes', label: 'Por las tardes', text: 'De lunes a viernes, de 17:00 a 20:00', hours: { kind: 'slots', slots: AFTERNOONS } },
  { id: 'todos', label: 'Todos los días', text: 'De 10:00 a 21:00, también sábados y domingos', hours: { kind: 'slots', slots: EVERY_DAY } },
  { id: 'siempre', label: 'Siempre abierto', text: 'A cualquier hora, también en vacaciones', hours: { kind: 'always', slots: [] } },
  { id: 'mano', label: 'Solo cuando yo lo abra', text: 'Con el botón «Abrir ahora»', hours: { kind: 'manual', slots: [] } },
  { id: 'mio', label: 'Las horas que yo diga', text: 'Elige días y horas, también de noche', hours: null },
];
const same = (a, b) => JSON.stringify(a.map(({ days, from, to }) => [days, from, to])) === JSON.stringify(b.map(({ days, from, to }) => [days, from, to]));
export function planOf({ kind, slots }) {
  if (kind !== 'slots') return kind === 'always' ? 'siempre' : 'mano';
  return same(slots, AFTERNOONS) ? 'tardes' : same(slots, EVERY_DAY) ? 'todos' : 'mio';
}

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'], DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const minutes = (time) => { const [hh, mm] = time.split(':'); return Number(hh) * 60 + Number(mm); };
const toTime = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const shown = (time) => time.replace(/^0(\d)/, '$1');
const crosses = ({ from, to }) => minutes(to) <= minutes(from) && to !== '00:00';
function daysText(days) {
  if (days.length === 7) return 'todos los días';
  const run = days.length > 2 && days.every((d, i) => !i || d === days[i - 1] + 1);
  return run ? `de ${DAYS[days[0] - 1]} a ${DAYS[days.at(-1) - 1]}` : new Intl.ListFormat('es').format(days.map((d) => DAYS[d - 1]));
}
/** «por las tardes (de lunes a viernes, de 17:00 a 20:00). En vacaciones, cerrado.» */
export function hoursText(hours) {
  const plan = PLANS.find((p) => p.id === planOf(hours));
  if (plan.id === 'siempre' || plan.id === 'mano') return `${plan.label.toLowerCase()}.`;
  const list = hours.slots.map((s) => `${daysText(s.days)}, de ${shown(s.from)} a ${shown(s.to)}`).join('; ');
  if (!list) return 'sin ninguna hora puesta.';
  return `${list}. En vacaciones${hours.holidays ? ', también' : ', cerrado'}.`;
}
/** ¿Toca algo entre las 22:00 y las 7:00? */
function atNight({ kind, slots }) {
  if (kind !== 'slots') return kind === 'always';
  return slots.some((s) => { const a = minutes(s.from), b = minutes(s.to) + (minutes(s.to) <= a ? 1440 : 0); return a < 420 || b > 1320; });
}

/** «¿Hasta cuándo lo abro?» Vale a cualquier hora. @param open (minutos | null) → promesa */
export function openNowDialog(open) {
  const choice = (label, value, primary) => Button({ label, block: true, variant: primary ? 'primary' : 'secondary', attrs: primary ? { 'data-autofocus': '' } : {}, dataset: { act: `abrir-${value ?? 'mano'}` }, onClick: async () => { await open(value); m.close(); } });
  const m = openModal({ title: '¿Hasta cuándo lo abro?', size: 'sm', class: 'clp-modal', content: h('div.clp-listas', choice('Media hora', 30), choice('Una hora', 60, true), choice('Dos horas', 120), choice('Hasta que yo lo cierre', null),
    Hint('Vale a cualquier hora, esté o no en tu horario. Después sigue el horario de siempre.')) });
  return m;
}

/** @param get () → Ajustes del chat de ahora  @param save (hours) → promesa de los Ajustes nuevos; null si no se ha podido */
export function scheduleDialog({ get, save }) {
  let hours = structuredClone(get().hours), sel = planOf(hours), mine = sel === 'mio' ? hours.slots : structuredClone(AFTERNOONS), problem = '', turn = 0;
  const now = h('p.clp-ahora', { role: 'status' }), list = h('div.clp-listas.clp-planes', { role: 'radiogroup', aria: { label: 'Horario del chat' } }), own = h('div.clp-mio'), foot = h('div.clp-listas');

  const paintNow = () => { const { state, says } = get(); mount(now, h('i', { class: { si: state.open } }), says); };
  async function store(next) {
    const mineTurn = ++turn;
    const ok = await save({ kind: next.kind, slots: next.slots, holidays: next.holidays });
    if (mineTurn !== turn) return;                         // ha tocado otra cosa mientras tanto
    if (!ok) { hours = structuredClone(get().hours); sel = planOf(hours); if (sel === 'mio') mine = hours.slots; paint(); }
    paintNow();
  }
  function choose(plan) {
    sel = plan.id; problem = '';
    hours = { ...hours, ...(plan.hours ? structuredClone(plan.hours) : { kind: 'slots', slots: mine }) };
    paint(); list.querySelector(`[data-plan="${sel}"]`)?.focus({ preventScroll: true });
    store(hours);
  }
  /** Ha cambiado uno de sus ratos. Si no se puede guardar así, se dice y se espera. */
  function changedMine(focusKey) {
    problem = mine.some((s) => !s.days.length) ? 'Elige al menos un día.' : mine.some((s) => s.from === s.to && s.from !== '00:00') ? 'Ese rato empieza y acaba a la misma hora.' : '';
    hours = { ...hours, kind: 'slots', slots: mine };
    paint(); if (focusKey) own.querySelector(`[data-k="${focusKey}"]`)?.focus({ preventScroll: true });
    if (!problem) store(hours);
  }
  // lista propia y no <input type="time">: el navegador lo pinta en 12 horas si está en inglés
  const TIMES = Array.from({ length: 97 }, (_, i) => toTime(i * CLAN.chat.minuteStep));
  const hourSelect = (slot, key, i) => h('select', { aria: { label: key === 'from' ? 'Desde las' : 'Hasta las' }, dataset: { k: `${key}-${i}` }, 'on:change': (e) => { slot[key] = e.currentTarget.value; changedMine(`${key}-${i}`); } },
    TIMES.slice(key === 'from' ? 0 : 1, key === 'from' ? 96 : 97).map((t) => h('option', { value: t, selected: t === (key === 'to' && slot.to === '00:00' ? '24:00' : slot[key]) }, shown(t))));
  const slotEl = (slot, i) => h('div.clp-rato', { role: 'group', aria: { label: mine.length > 1 ? `Rato ${i + 1}` : 'Días y horas' } },
    h('div.clp-dias', LETTERS.map((letter, d) => { const on = slot.days.includes(d + 1); return h('button', { type: 'button', aria: { pressed: String(on), label: DAYS[d] }, dataset: { k: `dia-${i}-${d}` }, 'on:click': () => { slot.days = on ? slot.days.filter((x) => x !== d + 1) : [...slot.days, d + 1].sort(); changedMine(`dia-${i}-${d}`); } }, letter); })),
    h('div.clp-horas', h('span', 'De'), hourSelect(slot, 'from', i), h('span', 'a'), hourSelect(slot, 'to', i), crosses(slot) ? h('span.clp-sub', 'del día siguiente') : null,
      mine.length > 1 ? IconButton({ icon: 'borrar', label: `Quitar el rato ${i + 1}`, size: 'sm', dataset: { act: 'quitar-rato' }, onClick: () => { mine = mine.filter((s) => s !== slot); changedMine('dia-0-0'); } }) : null));
  function paint() {
    mount(list, PLANS.map((plan) => h('button.clp-op', { type: 'button', role: 'radio', aria: { checked: String(plan.id === sel) }, dataset: { plan: plan.id }, 'on:click': () => choose(plan) }, h('i'), h('b', plan.label), h('span', plan.text))));
    own.hidden = sel !== 'mio';
    mount(own, sel === 'mio' ? [mine.map(slotEl), problem ? Warn(problem) : null,
      mine.length < CLAN.chat.maxSlots ? h('div', Button({ label: 'Añadir otro rato', icon: 'anadir', size: 'sm', variant: 'ghost', dataset: { act: 'otro-rato' }, onClick: () => { mine = [...mine, { days: [6], from: '11:00', to: '13:00' }]; changedMine(`dia-${mine.length - 1}-5`); } })) : null] : null);
    mount(foot, atNight(hours) && !problem ? Warn('Abierto a esas horas, puede que no mires hasta el día siguiente.') : null,
      hours.kind === 'slots' ? Switch({ checked: hours.holidays, label: 'También en vacaciones y fiestas', sub: 'Las que tienes puestas en Ajustes de la clase', onChange: (on) => { hours = { ...hours, holidays: on }; if (!problem) store(hours); } }) : null);
  }
  paint(); paintNow();
  const m = openModal({ title: '¿Cuándo está abierto?', size: 'lg', align: 'left', class: 'clp-modal', content: h('div.clp-listas', now, list, own, foot), actions: [Button({ label: 'Listo', dataset: { act: 'horario-listo' }, onClick: () => m.close() })] });
  return m;
}
