// El horario del chat del clan (docs/CLAN.md §7): ¿está abierto?, ¿hasta cuándo?, ¿cuándo abre? Funciones sin base de datos ni reloj.
//
//   hours  { kind: 'slots' | 'always' | 'manual', holidays: bool, slots: [{ days: [1..7], from: '21:30', to: '01:00' }] }     `to` <= `from`: acaba al día siguiente
//   hand   { open: bool, until: ms | null } | null      lo que ha hecho el profe con el botón; until null = hasta que lo cambie
//
// Cualquier hora vale, también de noche y «siempre»: lo decidió el dueño. Aquí no se prohíbe ninguna ni se avisa de nada.
// Las cuentas se hacen con texto 'AAAA-MM-DD HH:MM' en hora de España, así un cambio de hora no mueve nada: se comparan letras.
import { CLAN } from '../../shared/clan.js';
import { dayDiff, gameDay } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { plus, weekday } from './assignments/calendar.js';
import { spainTime } from './assignments/plans.js';

const HOUR = 3_600_000;
const NAMES = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** El instante de una hora de España. La que no existe (28 de marzo, 2:30) es la de una hora después; la que pasa dos veces, la primera. */
export function spainMs(text) {
  const utc = Date.parse(`${text.replace(' ', 'T')}:00Z`);
  return [2, 1].map((h) => utc - h * HOUR).find((ms) => spainTime(ms) === text) ?? utc - HOUR;
}
const isHoliday = (day, holidays) => holidays.some((h) => day >= h.from && day <= h.to);

/** Los ratos abiertos desde ayer hasta dentro de `ahead` días, juntando los que se tocan. */
function windows(hours, today, holidays, ahead) {
  const all = [];
  for (let i = -1; i <= ahead; i++) {
    const day = plus(today, i);
    if (!hours.holidays && isHoliday(day, holidays)) continue;
    for (const { days, from, to: until } of hours.slots) {
      if (!days.includes(weekday(day))) continue;
      const to = until === '24:00' ? '00:00' : until;
      all.push([`${day} ${from}`, `${to > from ? day : plus(day, 1)} ${to}`]);
    }
  }
  const out = [];
  for (const one of all.sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const last = out.at(-1);
    if (last && one[0] <= last[1]) { if (one[1] > last[1]) last[1] = one[1]; } else out.push(one);
  }
  return out;
}

function byHours(hours, now, holidays) {
  const shut = (next = null) => ({ open: false, by: 'hours', until: null, next: next && spainMs(next) });
  if (hours.kind === 'always') return { open: true, by: 'hours', until: null, next: null };
  if (hours.kind === 'manual') return shut();
  const text = spainTime(now), today = text.slice(0, 10), near = windows(hours, today, holidays, 8), inside = near.find(([from, to]) => from <= text && text < to);
  if (inside) return { open: true, by: 'hours', until: spainMs(inside[1]), next: null };
  const nextIn = (list) => list.find(([from]) => from > text)?.[0];
  return shut(nextIn(near) ?? nextIn(windows(hours, today, holidays, 90)) ?? null);
}

/** @returns {{ open: boolean, by: 'hours'|'hand'|'off', until: number|null, next: number|null }} until: cuándo cierra, si se sabe; next: cuándo abre */
export function chatState(hours, hand, now, holidays = []) {
  if (!hand || (hand.until !== null && now >= hand.until)) return byHours(hours, now, holidays);
  const after = hand.until === null ? null : byHours(hours, hand.until, holidays);
  if (!hand.open) return { open: false, by: 'hand', until: null, next: after && (after.open ? hand.until : after.next) };
  // si el tiempo se acaba dentro de un rato del horario, sigue abierto: se dice la hora a la que cierra de verdad
  return { open: true, by: 'hand', until: after?.open ? after.until : hand.until, next: null };
}

/** «Cerrar»: hasta que acabe este rato del horario, y se abre en el siguiente. En «siempre», hasta que lo abra. `stay`: «Que no se abra». Devuelve el `hand` nuevo. */
export function closeNow(hours, now, holidays = [], { stay = false } = {}) {
  const state = byHours(hours, now, holidays);
  if (stay) return { open: false, until: null };
  return state.open ? { open: false, until: state.until } : null;
}

/** Lo que manda el profe, comprobado. Hasta 6 ratos, de cuarto en cuarto, cualquier día y hora. */
export function parseHours(input) {
  const body = v.object(input, 'horario', { field: 'hours' }), at = { field: 'hours' };
  const kind = v.oneOf(body.kind, 'horario', ['slots', 'always', 'manual'], at), holidays = v.boolean(body.holidays, 'También en vacaciones y fiestas', { ...at, default: false });
  const time = (value, end) => {
    const [, h, m] = /^(\d{2}):(\d{2})$/.exec(typeof value === 'string' ? value : '') ?? [];
    const minutes = Number(h) * 60 + Number(m);
    if (!(Number(m) < 60 && Number(m) % CLAN.chat.minuteStep === 0 && (minutes < 1440 || (end && minutes === 1440)))) throw errors.validation('Las horas van de cuarto en cuarto, de 0:00 a 24:00.', at);
    return value;
  };
  const slots = v.array(body.slots, 'ratos', { ...at, default: [], max: CLAN.chat.maxSlots, of: (one) => {
    const slot = v.object(one, 'rato', at), from = time(slot.from, false), to = time(slot.to, true);
    if (from === to && from !== '00:00') throw errors.validation('Ese rato empieza y acaba a la misma hora.', at);
    return { days: v.array(slot.days, 'días', { ...at, min: 1, max: 7, unique: true, of: (d) => v.int(d, 'día', { ...at, min: 1, max: 7 }) }).sort(), from, to };
  } });
  return { kind, holidays, slots };
}

/** Días naturales de curso que han pasado desde `from` (sin contar el suyo): los fines de semana cuentan; las vacaciones y las fiestas, no (§9.1). */
export function courseDays(from, now, holidays = []) {
  const first = gameDay(from), n = dayDiff(first, gameDay(now));
  let count = 0;
  for (let i = 1; i <= n && count < 400; i++) if (CLAN.chat.unseenInHolidays || !isHoliday(plus(first, i), holidays)) count++;
  return count;
}

/** «a las 20:00», «mañana a las 17:00», «el viernes a las 21:30», «el 8 de enero a las 17:00». */
function when(ms, now) {
  const [day, time] = spainTime(ms).split(' '), days = dayDiff(gameDay(now), day), hour = Number(time.slice(0, 2));
  const at = `a la${hour === 1 ? '' : 's'} ${hour}:${time.slice(3)}`;
  if (days <= 0) return at;
  return `${days === 1 ? 'mañana' : days < 7 ? `el ${NAMES[weekday(day)]}` : `el ${Number(day.slice(8))} de ${MONTHS[Number(day.slice(5, 7)) - 1]}`} ${at}`;
}
/** Cómo está, dicho para el profe. */
export function saysOf({ open, until, next }, now) {
  if (open) return until === null ? 'Abierto ahora. Se queda abierto.' : `Abierto ahora, hasta ${when(until, now).replace(/^a /, '')}.`;
  return next === null ? 'Cerrado. Lo abres tú, cuando quieras.' : `Cerrado ahora. Se abre ${when(next, now)}.`;
}

/** ctx.services.clanHours, para quien no lo importe. */
export default function createClanHoursService() {
  return { chatState, closeNow, parseHours, courseDays, saysOf };
}
