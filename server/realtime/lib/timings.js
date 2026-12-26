// Duraciones del juego online. Viven en un objeto por servidor (hub.timings) para que los tests
// puedan acelerarlas: `srv.services.online.setTimings({ revealMs: 30 })` o `{ scale: 0.01 }`.
// En un servidor real se puede acelerar todo con la variable de entorno ONLINE_TIME_SCALE (p. ej.
// 0.2 para pruebas E2E).
import { ROOM } from '../../../shared/constants.js';
import { IDLE } from '../../../shared/torneo/online.js';

export const DEFAULT_TIMINGS = Object.freeze({
  secondMs: 1000,                             // duración real de cada «segundo» del tiempo por pregunta
  countdownMs: 3000,                          // cuenta atrás 3-2-1 antes de la primera pregunta
  quickCountdownMs: 5000,                     // en Batalla rápida incluye la presentación de rivales
  revealMs: 6000,                             // revelación (respuesta, puntos y explicación)
  scoreboardMs: 4000,                         // clasificación parcial
  answerGraceMs: 500,                         // tolerancia de red: una respuesta que llega justo al acabar el tiempo aún vale
  freezeMs: 10_000,                           // comodín «Congelar»
  matchmakingWaitMs: ROOM.matchmakingWaitMs,  // con 2-3 personas en la cola, espera por si llegan más antes de empezar
  reconnectGraceMs: ROOM.reconnectGraceMs,    // tiempo para volver a tu sitio tras una desconexión
  disconnectHoldMs: 6000,                     // la pregunta espera este rato a quien se acaba de caer sin contestar
  nobodyMs: IDLE.nobodyMs,                    // duelos del torneo: sin nadie a quien esperar, la pregunta se cierra a los 8 s
  classHostGraceMs: 180_000,                  // modo clase: si el profesor no vuelve, la sala se cierra
  lobbyIdleMs: 30 * 60_000,                   // sala de espera sin actividad
  pausedIdleMs: 3 * 60 * 60_000,              // modo clase en pausa (contado desde que se pausó): el recreo cabe de sobra
  finishedLingerMs: 10 * 60_000,              // sala terminada (privada/clase) a la espera de «otra partida»
  quickLingerMs: 90_000,                      // sala de batalla rápida ya terminada
  restartWaitMs: 30_000,                      // tras una actualización, una privada o una batalla sigue a los 30 s con los que hayan vuelto
  restartClassGraceMs: 180_000,               // y a los alumnos y al profe de una clase se les guarda el sitio 3 min
  restartAnswerMs: 10_000,                    // lo que le queda como mínimo a la pregunta que estaba abierta
  inviteTtlMs: 60_000,                        // validez de una invitación
  sweepMs: 30_000,                            // cada cuánto se barren las salas abandonadas
});

/** Devuelve DEFAULT_TIMINGS multiplicado por `scale` (mínimo 1 ms por duración). */
export function scaledTimings(scale) {
  const factor = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return Object.fromEntries(Object.entries(DEFAULT_TIMINGS).map(([key, ms]) => [key, Math.max(1, Math.round(ms * factor))]));
}

/**
 * Mezcla un parche en unas duraciones. `{ scale }` parte de los valores por defecto escalados;
 * el resto de claves deben existir en DEFAULT_TIMINGS y ser números ≥ 0.
 */
export function mergeTimings(current, patch = {}) {
  const { scale, ...rest } = patch;
  const next = scale === undefined ? { ...current } : scaledTimings(scale);
  for (const [key, value] of Object.entries(rest)) {
    if (!(key in DEFAULT_TIMINGS) || !Number.isFinite(value) || value < 0) throw new TypeError(`timings: «${key}» = ${value} no es válido`);
    next[key] = value;
  }
  return next;
}
