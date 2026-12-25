// Duraciones de las salas de «El Gran Viaje» (docs/TABLERO-ONLINE.md §3). Las del juego online en general salen de lib/timings.js; las de
// la partida, de shared/tablero/online.js. Los tests las aceleran con `srv.services.boardRooms.setTimings({ scale: 0.01 })` y un
// servidor de pruebas con ONLINE_TIME_SCALE (con NODE_ENV=production no se mira).
import { ANIM, BOARD_TIMES, GAME_PHASES, MAP_STAGES, MINI } from '../../../shared/tablero/online.js';
import { DEFAULT_TIMINGS } from '../lib/timings.js';

const { reconnectGraceMs, disconnectHoldMs, lobbyIdleMs, finishedLingerMs, restartWaitMs, inviteTtlMs, sweepMs, secondMs } = DEFAULT_TIMINGS;

/** `phases`: ms de cada fase con duración fija · `secondMs`: lo que dura un segundo de pregunta o de minijuego · `animScale`: 0 en los tests, para no esperar a las animaciones. */
export const BOARD_TIMINGS = Object.freeze({
  reconnectGraceMs, disconnectHoldMs, lobbyIdleMs, finishedLingerMs, restartWaitMs, inviteTtlMs, sweepMs, secondMs, animScale: 1, animMaxMs: ANIM.max,
  voteMs: MAP_STAGES.vote.ms, voteAllInMs: MAP_STAGES.vote.allInMs, drawMs: MAP_STAGES.draw.ms, showMs: MAP_STAGES.show.ms,
  othersMs: BOARD_TIMES.othersMs, othersHandsMs: BOARD_TIMES.othersHandsMs, othersDoingMs: BOARD_TIMES.othersDoingMs, graceMs: BOARD_TIMES.graceMs, whaleChooseMs: BOARD_TIMES.whaleChooseMs, resumeMinMs: BOARD_TIMES.resumeMinMs,
  firstExplainMs: MINI.firstExplainMs, solutionMaxMs: MINI.solutionMaxMs, quietMs: MINI.quietMs, resumePeekMs: MINI.resumePeekMs,
  ...Object.fromEntries(Object.entries(GAME_PHASES).filter(([, phase]) => phase.ms).map(([id, phase]) => [`${id}Ms`, phase.ms])),
});

/** Mezcla un parche (`{ scale }` parte de las de siempre, multiplicadas). Lanza con una clave o un valor que no valen. */
export function mergeTimings(current, { scale, ...patch } = {}) {
  const next = scale === undefined ? { ...current } : Object.fromEntries(Object.entries(BOARD_TIMINGS).map(([key, ms]) => [key, key === 'animScale' ? Math.min(1, scale) : Math.max(1, Math.round(ms * scale))]));
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in BOARD_TIMINGS) || !Number.isFinite(value) || value < 0) throw new TypeError(`timings: «${key}» = ${value} no es válido`);
    next[key] = value;
  }
  return next;
}
