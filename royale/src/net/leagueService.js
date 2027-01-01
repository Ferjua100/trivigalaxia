// Red del COMPETITIVO ONLINE / LIGA ONLINE (design/competitive_online/ARCHITECTURE.md §6.3). La cola y los retos de liga
// viven en matchmaking.js y la sala en room.js; aquí están la sonda de compatibilidad con las reglas del servidor y el
// RANKING DE LA CLASE:
//   leagueRank/$code/s$temporada/$uid = { n: apodo, a?: id de avatar, p: puntos, l: índice de liga, w: victorias, g: partidas,
//                                         s: temporada, at: hora del servidor }
// Cada jugador publica SOLO su fila (lo imponen las reglas) y la lee cualquiera de la clase. Solo personas reales: nadie
// escribe filas de IA ni inventadas. Honestidad: los puntos los calcula el dispositivo de cada alumno (como las copas Online);
// el servidor valida formatos, rangos, temporada y una subida máxima por tiempo, no quién ganó.
import { readOnce } from './firebaseClient.js';
import { publishablePoints, LEAGUE_PUBLISH_LIMITS } from '../progression/onlineLeague.js';

const isDenied = (e) => /permission|denied/i.test(`${e?.code || ''} ${e?.message || ''}`);
/** ¿El error es un «permiso denegado» del servidor? (cola, reto o ranking de liga con reglas antiguas). Puro. */
export const isLeagueDenied = isDenied;

const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => { const e = new Error('timeout'); e.code = 'timeout'; rej(e); }, ms))]);

/**
 * ¿Admite este servidor el Competitivo Online? → 'ok' | 'rulesOld' (el profe aún no ha pegado las reglas nuevas: la cola de
 * liga no se puede leer) | 'offline' (no se pudo preguntar). No escribe nada.
 */
export async function probeLeague(fb, code) {
  if (!fb?.uid || !code) return 'offline';
  try { await readOnce(fb, `leagueQueue/${code}/classic`); return 'ok'; } catch (e) { return isDenied(e) ? 'rulesOld' : 'offline'; }
}

/** Ruta del ranking de una clase y temporada (o de una fila). Pura. */
export const leagueRankPath = (code, season, uid = null) => `leagueRank/${code}/s${Math.max(0, Math.floor(Number(season) || 0))}${uid ? `/${uid}` : ''}`;

/** Ranking de la clase en una temporada → nodo { [uid]: fila } ({} si está vacío). Lanza si no se puede leer. */
export async function readLeagueRanking(fb, code, season) {
  const v = await readOnce(fb, leagueRankPath(code, season));
  return v && typeof v === 'object' ? v : {};
}

/**
 * Publica MI fila. row = leagueRow(...) ({ n, a?, p, l, w, g, s }). Lee antes lo que hay en el servidor y aplica el mismo
 * tope que las reglas (publishablePoints): si quedaron varias victorias sin publicar, la fila sube por tramos en las
 * siguientes publicaciones (capped: true). prev = { p, at } = último publicado conocido (solo si el servidor no se pudo leer).
 * → { ok: true, row (lo escrito, con at), capped } | { ok: false, reason: 'rulesOld' | 'offline' | 'denied' | 'empty' }
 */
export async function publishLeagueRow(fb, { code, season, row, prev = null, limits = LEAGUE_PUBLISH_LIMITS, timeoutMs = 6000 } = {}) {
  if (!fb?.uid || !code) return { ok: false, reason: 'offline' };
  if (!row || typeof row.n !== 'string') return { ok: false, reason: 'empty' };
  const S = fb.sdk;
  const path = leagueRankPath(code, season, fb.uid);
  let cur = prev;
  try {
    const onServer = await timeout(readOnce(fb, path), timeoutMs);
    cur = onServer && typeof onServer === 'object' && Number.isFinite(Number(onServer.p)) ? { p: Number(onServer.p), at: Number(onServer.at) || 0 } : null;
  } catch (e) { if (isDenied(e)) return { ok: false, reason: 'rulesOld' }; if (!prev) return { ok: false, reason: 'offline' }; }
  const now = fb.serverNow();
  const p = publishablePoints(row, cur, now, limits);
  const data = { n: row.n, p, l: Math.max(0, Math.floor(Number(row.l) || 0)), w: Math.max(0, Math.floor(Number(row.w) || 0)), g: Math.max(1, Math.floor(Number(row.g) || 1)), s: Math.floor(Number(row.s) || 0), at: S.serverTimestamp() };
  if (row.a) data.a = row.a;
  try { await timeout(S.set(fb.ref(path), data), timeoutMs); } catch (e) { return { ok: false, reason: isDenied(e) ? 'denied' : 'offline' }; }
  return { ok: true, row: { ...data, at: now }, capped: p < Number(row.p) };
}

/** Quita una fila (la mía; o la de un alumno, si soy la profe). → true | false (no se pudo). */
export async function removeLeagueRow(fb, { code, season, uid = fb?.uid, timeoutMs = 6000 } = {}) {
  if (!fb?.uid || !code || !uid) return false;
  try { await timeout(fb.sdk.remove(fb.ref(leagueRankPath(code, season, uid))), timeoutMs); return true; } catch { return false; }
}

/**
 * Limpieza: borra las filas de temporadas de hace dos o más (las reglas lo permiten a cualquiera). Quien llama decide cada
 * cuánto (como mucho una vez al día por dispositivo). → nº de filas borradas.
 */
export async function cleanLeagueRanking(fb, code, season) {
  let removed = 0;
  try {
    const all = (await readOnce(fb, `leagueRank/${code}`)) || {};
    for (const [sn, rows] of Object.entries(all)) {
      const m = /^s(\d+)$/.exec(sn);
      if (!m || Number(m[1]) > Number(season) - 2) continue;
      for (const uid of Object.keys(rows || {})) { try { await fb.sdk.remove(fb.ref(`leagueRank/${code}/${sn}/${uid}`)); removed++; } catch { /* nada */ } }
    }
  } catch { /* nada */ }
  return removed;
}
