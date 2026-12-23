// Fechas del juego. «Día» = día natural en Europe/Madrid (SPEC §7), en formato 'YYYY-MM-DD'.
// Todas las funciones aceptan milisegundos epoch o Date; usa ctx.now() como reloj (inyectable en tests).

export const GAME_TIMEZONE = 'Europe/Madrid';
const DAY_MS = 86_400_000;

const madridFormat = new Intl.DateTimeFormat('en-CA', { timeZone: GAME_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const madridHourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: GAME_TIMEZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

/** Día de juego ('YYYY-MM-DD' en Europe/Madrid) del instante dado. */
export function gameDay(at = Date.now()) {
  return madridFormat.format(new Date(at));
}

/** 'YYYY-MM-DD-HHMM' en hora de Madrid, para nombres de archivo. */
export const fileStamp = (at = Date.now()) => `${gameDay(at)}-${madridHourFormat.format(new Date(at)).slice(0, 5).replace(':', '')}`;

/** Día UTC ('YYYY-MM-DD') del instante dado (semilla del reto diario). */
export function utcDay(at = Date.now()) {
  return new Date(at).toISOString().slice(0, 10);
}

const dayToUtcMs = (day) => Date.parse(`${day}T00:00:00Z`);
export const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dayToUtcMs(value));

/** Suma (o resta) días a un día 'YYYY-MM-DD'. */
export function addDays(day, n) {
  return new Date(dayToUtcMs(day) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Días naturales de `from` a `to` (positivo si `to` es posterior). */
export function dayDiff(from, to) {
  return Math.round((dayToUtcMs(to) - dayToUtcMs(from)) / DAY_MS);
}

/** Mes 'YYYY-MM' de un día. */
export const monthOf = (day) => day.slice(0, 7);

/** Día de la semana ISO de un día: 1 = lunes ... 7 = domingo. */
export function weekdayOf(day) {
  return new Date(dayToUtcMs(day)).getUTCDay() || 7;
}

/** Lunes ('YYYY-MM-DD') de la semana a la que pertenece el día. */
export function weekStart(day) {
  return addDays(day, 1 - weekdayOf(day));
}

/** Semana ISO 8601 de un día, como 'YYYY-Www' (p. ej. '2026-W52'). Las semanas empiezan en lunes. */
export function isoWeek(day) {
  // El jueves de la semana decide a qué año ISO pertenece.
  const thursday = addDays(day, 4 - weekdayOf(day));
  const year = Number(thursday.slice(0, 4));
  const week = Math.floor(dayDiff(`${year}-01-01`, thursday) / 7) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** Semana ISO del día de juego actual. */
export const gameWeek = (at = Date.now()) => isoWeek(gameDay(at));

/** Milisegundos que faltan para que empiece el siguiente día de juego (medianoche de Madrid). */
export function msUntilNextGameDay(at = Date.now()) {
  const [h, m, s] = madridHourFormat.format(new Date(at)).split(':').map(Number);
  const elapsed = ((h * 60 + m) * 60 + s) * 1000 + (new Date(at).getMilliseconds());
  // En los cambios de hora el día dura 23 o 25 h; se corrige buscando el cambio real de fecha.
  let guess = at + (DAY_MS - elapsed);
  const today = gameDay(at);
  while (gameDay(guess) === today) guess += 3_600_000;
  while (gameDay(guess - 3_600_000) !== today) guess -= 3_600_000;
  return guess - at;
}

/** ISO 8601 UTC a partir de milisegundos epoch (null si no hay valor). */
export const toIso = (ms) => (ms === null || ms === undefined ? null : new Date(ms).toISOString());

/**
 * Calcula la racha de días al entrar hoy.
 * - Mismo día → no cambia. Día siguiente → +1. Si se saltó exactamente UN día y el protector mensual
 *   está libre → +1 y se gasta el protector. En cualquier otro caso la racha vuelve a 1.
 * @param {{ streak: number, lastDay: string|null, today: string, shieldMonth: string|null }} state
 *        shieldMonth = mes ('YYYY-MM') en el que se usó por última vez el protector
 * @returns {{ streak: number, changed: boolean, shieldUsed: boolean, shieldMonth: string|null, reset: boolean }}
 */
export function computeStreak({ streak, lastDay, today, shieldMonth = null }) {
  if (!lastDay) return { streak: 1, changed: true, shieldUsed: false, shieldMonth, reset: false };
  const gap = dayDiff(lastDay, today);
  if (gap <= 0) return { streak, changed: false, shieldUsed: false, shieldMonth, reset: false };
  if (gap === 1) return { streak: streak + 1, changed: true, shieldUsed: false, shieldMonth, reset: false };
  if (gap === 2 && shieldMonth !== monthOf(today)) {
    return { streak: streak + 1, changed: true, shieldUsed: true, shieldMonth: monthOf(today), reset: false };
  }
  return { streak: 1, changed: true, shieldUsed: false, shieldMonth, reset: streak > 1 };
}

/** ¿Queda protector de racha este mes? */
export const shieldAvailable = (shieldMonth, today) => shieldMonth !== monthOf(today);
