// Duraciones de las salas de crucigramas (docs/CRUCIGRAMAS.md §6.6). Las que son del juego online en general salen de lib/timings.js.
// Los tests las aceleran con `srv.services.crosswordRooms.setTimings({ lastCallMs: 200 })` y un servidor de pruebas con ONLINE_TIME_SCALE.
import { CROSSWORD_ONLINE } from '../../../shared/crosswords.js';
import { DEFAULT_TIMINGS } from '../lib/timings.js';

const { countdownMs, reconnectGraceMs, disconnectHoldMs, lobbyIdleMs, finishedLingerMs, quickLingerMs, restartWaitMs, restartAnswerMs, inviteTtlMs, sweepMs } = DEFAULT_TIMINGS;

export const CROSSWORD_TIMINGS = Object.freeze({
  countdownMs, reconnectGraceMs, disconnectHoldMs, lobbyIdleMs, finishedLingerMs, quickLingerMs, restartWaitMs, inviteTtlMs, sweepMs,
  restartMinMs: restartAnswerMs,                                  // al seguir tras una actualización, lo que queda como mínimo
  raceMs: CROSSWORD_ONLINE.modes.race.minutes * 60_000,
  duoMs: CROSSWORD_ONLINE.modes.duo.minutes * 60_000,
  lastCallMs: CROSSWORD_ONLINE.lastCallSeconds * 1000,            // carrera: desde que termina el primero
});

/** Mezcla un parche (`{ scale }` parte de las de siempre, multiplicadas). Lanza con una clave o un valor que no valen. */
export function mergeTimings(current, { scale, ...patch } = {}) {
  const next = scale === undefined ? { ...current } : Object.fromEntries(Object.entries(CROSSWORD_TIMINGS).map(([key, ms]) => [key, Math.max(1, Math.round(ms * scale))]));
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in CROSSWORD_TIMINGS) || !Number.isFinite(value) || value < 0) throw new TypeError(`timings: «${key}» = ${value} no es válido`);
    next[key] = value;
  }
  return next;
}
