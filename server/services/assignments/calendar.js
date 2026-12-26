// Días sin clase y cuándo sale un programado (docs/DEBERES.md §12.2 y §12.3). Funciones puras, sin base de datos ni reloj: los días son
// texto 'AAAA-MM-DD' y las horas, 'AAAA-MM-DD HH:MM' en hora de España. Así un cambio de hora no mueve nada: se comparan letras.
//
// Una fiesta es { from, to, name }, con los dos días incluidos. `days` son días de la semana: 1 = lunes … 5 = viernes.

export const plus = (day, n) => new Date(Date.parse(`${day}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (day) => new Date(`${day}T12:00Z`).getUTCDay() || 7;          // 1 = lunes … 7 = domingo
const two = (n) => String(n).padStart(2, '0');

/** Domingo de Resurrección (gregoriano). */
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${y}-${two(Math.floor(n / 31))}-${two((n % 31) + 1)}`;
}

/** Lo que viene puesto en un curso que empieza en septiembre de `y`. Se quita con un toque. */
export function defaultHolidays(y) {
  const e = easter(y + 1), one = (day, name) => ({ from: day, to: day, name });
  return [
    one(`${y}-10-12`, 'Fiesta nacional'), one(`${y}-11-01`, 'Todos los Santos'), one(`${y}-12-06`, 'Día de la Constitución'), one(`${y}-12-08`, 'La Inmaculada'),
    { from: `${y}-12-22`, to: `${y + 1}-01-07`, name: 'Navidad' }, { from: plus(e, -9), to: plus(e, 1), name: 'Semana Santa' },
    one(`${y + 1}-05-01`, 'Día del Trabajo'), { from: `${y + 1}-06-20`, to: `${y + 1}-09-10`, name: 'Verano' },
  ];
}
/** El año en que empezó el curso de ese día: desde septiembre, el suyo. */
export const schoolYear = (day) => Number(day.slice(0, 4)) - (day.slice(5, 7) < '09' ? 1 : 0);

export const isSchool = (day, holidays) => weekday(day) <= 5 && !holidays.some((h) => day >= h.from && day <= h.to);

/** El día en que sale la tanda que tocaba `day`: ese o, si es fiesta, el siguiente de clase de la misma semana. null (se salta) si antes viene otra tanda. */
export function outDay(day, days, holidays) {
  if (isSchool(day, holidays)) return day;
  for (let d = plus(day, 1); weekday(d) > weekday(day) && weekday(d) <= 5; d = plus(d, 1)) {
    if (days.includes(weekday(d))) return null;
    if (isSchool(d, holidays)) return d;
  }
  return null;
}

/** Entrega: el primer `want` (1-5) DESPUÉS de salir. En fiesta, el día de clase anterior si sigue siendo posterior a la salida; si no, el siguiente. */
export function dueOf(out, want, holidays) {
  let due = plus(out, 1);
  while (weekday(due) !== want) due = plus(due, 1);
  if (isSchool(due, holidays)) return due;
  for (let d = plus(due, -1); d > out; d = plus(d, -1)) if (isSchool(d, holidays)) return d;
  for (let i = 1, d = plus(due, 1); i < 120; i++, d = plus(d, 1)) if (isSchool(d, holidays)) return d;
  return null;
}

/**
 * La siguiente tanda que aún no ha pasado. Vale para crear, reanudar y cambiar días u hora.
 * @param {{ days: number[], at: string, until?: string|null }} plan @param {string} now 'AAAA-MM-DD HH:MM'
 * @param {object[]} holidays @param {string|null} [after] el `planDay` de la última que ya salió o se saltó
 * @returns {{ planDay: string, nextAt: string }|null} planDay = el día que le tocaba, no el de salida
 */
export function nextRun({ days, at, until = null }, now, holidays, after = null) {
  let day = after ? plus(after, 1) : plus(now.slice(0, 10), -6);
  for (let i = 0; i < 400; i++, day = plus(day, 1)) {
    if (!days.includes(weekday(day))) continue;
    const out = outDay(day, days, holidays);
    if (!out || `${out} ${at}` < now) continue;
    if (until && out > until) return null;
    return { planDay: day, nextAt: `${out} ${at}` };
  }
  return null;
}
