// TriviGalaxia — LANZAR UNA PARTIDA INDIVIDUAL desde cualquier pantalla.
//
// Contrato entre pantallas (no lo cambies sin avisar):
//   · Solo hay UNA partida individual por jugador en el servidor (docs/API.md §10).
//   · Quien quiera empezar una llama a `startGame(ctx, cuerpo)`; el cuerpo es el de `POST /api/games`.
//   · La pantalla `#/partida` NO recibe parámetros: carga la partida con `takeLaunch()` (lo recién creado)
//     o, si no hay, con `GET /api/games/current` (reanudar tras recargar). Sin partida → vuelve a `#/jugar`, salvo que
//     la de esa pestaña acabe de terminar y falte enseñar sus resultados (se recargó en la corrección de la última
//     pregunta): entonces va a `#/resultados`.
//   · Al terminar, `#/partida` guarda el final con `setLastResult()` y navega a `#/resultados`, que lo lee
//     con `takeLastResult()` o, si no hay (recarga), con `recallLastResult()` / `GET /api/games/last`.
//
//   import { startGame, resumeGame } from '/js/core/launch.js';
//   await startGame(ctx, { mode: 'classic', packIds: ['mates'], difficulty: 'auto' });
//   await startGame(ctx, { mode: 'adventure', packId: 'mates', level: 3 }, { from: '/planeta/mates' });
//   await startGame(ctx, { mode: 'daily' });
//   await startGame(ctx, { mode: 'homework', homeworkId: 12 });     // empezar, seguir o repetir unos deberes
//
// `startGame` devuelve `true` si se ha navegado a la partida. Gestiona sola los errores (aviso apto para un
// niño) y el caso «ya tienes una partida en marcha» (pregunta si continuarla o dejarla).
//
// Todas las partidas se crean «en espera» (`hold: true`, salvo que el cuerpo diga otra cosa): así la pantalla
// de partida hace la cuenta atrás 3-2-1 (y la entrada del jefe) sin que corra ningún reloj del servidor.

import { api } from '/js/core/api.js';
import { confirmDialog } from '/js/ui/modal.js';
import { toast } from '/js/ui/toast.js';
import { control, offReason } from '/js/core/control.js';
import { session } from '/js/core/session.js';
import { soundsWanted } from '/js/core/sounds-wanted.js';
import { askReload, isOutdated } from '/js/ui/update.js';
import { ECONOMY } from '/shared/constants.js';
import { FORMATS_VERSION } from '/shared/formats.js';
import { VIEWS_VERSION } from '/shared/version.js';

let pendingLaunch = null;   // { game, question, finished, serverTime, receivedAt, from, body }
let lastResult = null;      // { game, summary, rewards, wallet, from, body }

const RESULT_KEY = 'tg:partida:resultado:v1';   // copia del final en sessionStorage (sobrevive a una recarga)
const SHOWN_KEY = 'tg:partida:final:v1';        // en localStorage (lo ven todas las pestañas): la partida cuyo final ya enseña una pestaña
let shownHere = null;                           // … y si esa pestaña es esta (en esta carga de la página)

/**
 * La misma partida abierta en dos pestañas (una duplicada): la celebración del final es de la primera que lo recibe.
 * La primera llamada con ese `gameId` lo apunta para todas y devuelve `false`; en otra pestaña, después, `true`.
 */
function shownElsewhere(gameId) {
  if (!gameId || gameId === shownHere) return false;
  try {
    if (localStorage.getItem(SHOWN_KEY) === gameId) return true;
    localStorage.setItem(SHOWN_KEY, gameId);
  } catch { return false; }                     // sin almacenamiento: como siempre
  shownHere = gameId;
  return false;
}

/**
 * Crea la partida y navega a `#/partida`.
 * @param {object} ctx   contexto de la vista
 * @param {object} body  cuerpo de `POST /api/games` (mode, packIds, difficulty, packId, level, trial...)
 * @param {{ from?: string, replace?: boolean }} [opts]  `from`: ruta a la que volver al salir de la partida
 * @returns {Promise<boolean>}
 */
export async function startGame(ctx, body, opts = {}) {
  const payload = { ...body, formats: FORMATS_VERSION, sounds: soundsWanted() };          // esta versión sabe enseñar unir, ordenar y escribir, y poner sonidos
  if (payload.hold === undefined) payload.hold = true;
  let res;
  try {
    res = await api.post('/games', payload);
  } catch (e) {
    if (e.name === 'AbortError') return false;
    if (isOutdated(e)) { askReload(); return false; }
    if (api.is(e, 'game_in_progress')) return handleInProgress(ctx, payload, opts, e.details);
    if (offReason(e)) {       // el profe lo ha apagado y esta pantalla aún no lo sabía: aviso amable y a repintar
      toast.info(api.messageOf(e), { id: 'apagado', icon: 'pausa' });
      session.refresh();
    } else if (e.details?.reason === 'sounds_muted') toast.info(api.messageOf(e), { id: 'sonidos', icon: 'sonido-off', action: { label: 'Ajustes', onClick: () => ctx.navigate('/ajustes') } });
    else toast.error(api.messageOf(e));
    return false;
  }
  pendingLaunch = { ...res, receivedAt: performance.now(), from: opts.from ?? ctx.path ?? '/jugar', body: payload };
  // sale más corta sin las de sonido, o la Escalera estelar sale de un nivel más bajo porque el paquete no tiene de más difíciles
  if (res.notice) toast.info(res.notice.message, res.notice.code === 'ladder_lowered' ? { id: 'escalera', icon: 'info', duration: 7000 } : { id: 'sonidos', icon: 'sonido-off', duration: 7000 });
  return ctx.navigate('/partida', { replace: !!opts.replace });
}

/** Texto del aviso «partida a medias» según lo que se perdería (el reto diario y la prueba del día son de una vez al día). */
function inProgressText(pending) {
  if (pending?.mode === 'homework') {
    return {
      title: 'Estabas con unos deberes',
      message: `${pending.homework?.title ? `«${pending.homework.title}» está a medias. ` : ''}Tus respuestas están guardadas: puedes seguir ahora o jugar a otra cosa y terminarlos luego.`,
      confirmLabel: 'Seguir con los deberes', icon: 'mochila',
    };
  }
  if (pending?.mode === 'daily') {
    return {
      title: 'Tu reto de hoy está a medias',
      message: `Es tu reto diario. Si empiezas otra partida, hoy ya no podrás terminarlo ni ganar sus ${ECONOMY.dailyChallengeCoins ?? 60} monedas.`,
      confirmLabel: 'Continuar el reto', icon: 'calendario',
    };
  }
  if (pending?.trial) {
    return {
      title: 'Tu prueba del día está a medias',
      message: 'Estás probando un planeta nuevo. Si empiezas otra partida, la prueba de hoy se pierde y no podrás probar otro planeta hasta mañana.',
      confirmLabel: 'Continuar la prueba', icon: 'planeta',
    };
  }
  if (pending?.mode === 'ladder') {
    // En la Escalera estelar dejar la partida es plantarse (docs/ESCALERA.md §4.6): lo ganado no se pierde, pero ya no se sigue subiendo.
    const step = pending.ladder?.step ?? 0;
    return {
      title: 'Tu Escalera estelar está a medias',
      message: step > 0
        ? `Vas por el peldaño ${step}. Si empiezas otra partida, te plantas ahí y te llevas lo que tienes ganado.`
        : '¿Quieres continuarla? Si empiezas otra, esa se cierra sin premio.',
      confirmLabel: 'Seguir subiendo', icon: 'jugar',
    };
  }
  return { title: 'Tienes una partida a medias', message: '¿Quieres continuarla? Si empiezas otra, la partida a medias se pierde.', confirmLabel: 'Continuarla', icon: 'jugar' };
}

async function handleInProgress(ctx, payload, opts, details) {
  // Deberes nuevos (docs/DEBERES.md §8 y §15): si es esa misma parada, a seguir; si es otra cosa, se dejan sin preguntar, porque están guardados
  if (details?.mode === 'assignment') {
    const same = payload.taskId ? payload.taskId === details.taskId : payload.review && payload.assignmentId === details.assignmentId && !details.taskId;
    if (same) return resumeGame(ctx, opts);
    try { await api.post('/games/current/abandon', { gameId: details.gameId, views: VIEWS_VERSION }); }
    catch (e) { if (!api.is(e, 'not_found') && e.details?.reason !== 'not_current') { toast.error(api.messageOf(e)); return false; } }
    return startGame(ctx, payload, opts);
  }
  // ¿qué partida es? El 409 trae { gameId, mode }; GET /api/games/current dice además si es la prueba del día
  let pending = details && typeof details === 'object' ? { mode: details.mode } : null;
  if (payload.homeworkId && details?.homeworkId === payload.homeworkId) return resumeGame(ctx, opts);   // esos mismos deberes: a seguir, sin preguntar
  try { const cur = await api.get('/games/current', { query: { formats: FORMATS_VERSION, sounds: soundsWanted(), views: VIEWS_VERSION }, timeout: 6000, retries: 0 }); if (cur?.game) pending = cur.game; } catch { /* nos vale lo del 409 */ }
  const t = inProgressText(pending);
  const seguir = await confirmDialog({ ...t, cancelLabel: 'Empezar otra' });
  if (seguir) return resumeGame(ctx, opts);
  // Se deja ESA partida (`gameId`), sabiendo lo que es dejarla en su modo (`views`). Si ya no es la que hay en marcha (otro
  // dispositivo), no se toca: al crear la nueva saldrá el aviso de la que haya de verdad.
  try { await api.post('/games/current/abandon', { gameId: pending?.id ?? details?.gameId, views: VIEWS_VERSION }); }
  catch (e) { if (!api.is(e, 'not_found') && e.details?.reason !== 'not_current') { toast.error(api.messageOf(e)); return false; } }
  return startGame(ctx, payload, opts);
}

/** Va a la partida en curso (la pantalla la carga con `GET /api/games/current`). */
export function resumeGame(ctx, opts = {}) {
  pendingLaunch = null;
  return ctx.navigate('/partida', { replace: !!opts.replace, query: opts.from ? { desde: opts.from } : undefined });
}

/** Para `#/partida`: lo recién creado por `startGame` (una sola vez) o `null`. */
export function takeLaunch() {
  const l = pendingLaunch;
  pendingLaunch = null;
  return l;
}

/**
 * Para `#/partida`: guarda el final de la partida antes de navegar a `#/resultados`.
 * `result` = { game, summary, rewards, wallet, from, body }. Se guarda también en sessionStorage para que
 * una recarga de `#/resultados` siga enseñando ESTA partida (también si fue abandonada). Si otra pestaña ya tiene ese
 * final (la misma partida abierta dos veces), aquí nace con `seen: true`: resultados, sin repetir la celebración.
 */
export function setLastResult(result) {
  const seen = shownElsewhere(result?.summary?.gameId);
  lastResult = result && seen ? { ...result, seen: true } : result;
  try {
    if (result) sessionStorage.setItem(RESULT_KEY, JSON.stringify({ ...result, game: undefined, seen }));
    else sessionStorage.removeItem(RESULT_KEY);
  } catch { /* almacenamiento lleno o desactivado: da igual */ }
}

/** Para `#/resultados`: el final de la última partida (una sola vez) o `null` → usa `recallLastResult()` / `GET /api/games/last`. */
export function takeLastResult() {
  const r = lastResult;
  lastResult = null;
  return r;
}

/** Copia guardada del último final (tras recargar). Lleva `seen: true` si los premios ya se enseñaron. */
export function recallLastResult() {
  try { const r = JSON.parse(sessionStorage.getItem(RESULT_KEY) ?? 'null'); return r && r.summary ? r : null; } catch { return null; }
}

/** Marca que la secuencia de premios de ese final ya se ha enseñado (no se repite al recargar). */
export function markResultSeen(gameId) {
  try {
    const r = JSON.parse(sessionStorage.getItem(RESULT_KEY) ?? 'null');
    if (r && (!gameId || r.summary?.gameId === gameId)) sessionStorage.setItem(RESULT_KEY, JSON.stringify({ ...r, seen: true }));
    else if (gameId) sessionStorage.setItem(RESULT_KEY, JSON.stringify({ seenOnly: gameId }));
  } catch { /* */ }
}

/** ¿Ya se enseñaron los premios de esa partida en esta sesión del navegador? */
export function wasResultSeen(gameId) {
  try { const r = JSON.parse(sessionStorage.getItem(RESULT_KEY) ?? 'null'); return !!r && ((r.seen && r.summary?.gameId === gameId) || r.seenOnly === gameId); } catch { return false; }
}

/**
 * Cuerpo de `POST /api/games` para repetir una partida a partir de su `summary` (o `null` si no se puede repetir:
 * reto diario y prueba del día solo se juegan una vez, y el profe puede haber apagado el modo o los planetas).
 */
export function replayBody(summary) {
  if (!summary || summary.trial || summary.mode === 'daily' || summary.mode === 'assignment' || !control.modeOn(summary.mode)) return null;
  if (summary.mode === 'adventure') {
    const a = summary.adventure;
    return a && control.packOn(a.packId) ? { mode: 'adventure', packId: a.packId, level: a.level, difficulty: control.effective(summary.difficulty) } : null;
  }
  if (summary.mode === 'homework') {
    const hw = summary.homework;     // terminar los que quedan a medias o repetirlos, si el profe lo permite
    return hw && (!hw.finished || hw.repeatable) ? { mode: 'homework', homeworkId: hw.id } : null;
  }
  if (summary.mode === 'review') return { mode: 'review' };
  const packIds = (summary.packIds ?? []).filter(control.packOn);
  return packIds.length ? { mode: summary.mode, packIds, difficulty: control.effective(summary.difficulty) } : null;
}
