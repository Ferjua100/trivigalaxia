// Lógica pura de las LIGAS DE GUERRA (design/war_leagues/SPEC.md; design/clan_wars/ARCHITECTURE.md §15 «Ligas»). Sin Firebase
// ni DOM. Puntos de liga de un clan = TODOS los puntos de guerra que sus miembros han ganado con él, de todas las semanas. Nunca
// bajan (perder una guerra o que alguien se vaya no quita nada).
//
// En el servidor, cada registro de guerra (clanWar/$code/$wk/$cid/$uid › p) tiene un ESPEJO en
//   clanLeague/$cid/$uid/$code/$wk = p
// que las reglas (tools/rules/clanWars.mjs) solo dejan escribir con el MISMO valor que el registro (y que nunca baja). Así,
// leyendo clanLeague/$cid se suman los puntos de un clan de todas las semanas y clases de una vez, sin agregador de confianza.
import { weekKey } from './clanWarLogic.js';

/** Las 12 ligas por defecto (content/clan_wars.json › leagues manda). */
export const LEAGUE_DEFAULTS = [
  ['bronce_1', 'Bronce 1', 0], ['bronce_2', 'Bronce 2', 2000], ['bronce_3', 'Bronce 3', 5000],
  ['plata_1', 'Plata 1', 9000], ['plata_2', 'Plata 2', 14000], ['plata_3', 'Plata 3', 20000],
  ['oro_1', 'Oro 1', 27000], ['oro_2', 'Oro 2', 35000], ['oro_3', 'Oro 3', 45000],
  ['leyenda_1', 'Leyenda 1', 57000], ['leyenda_2', 'Leyenda 2', 72000], ['leyenda_3', 'Leyenda 3', 90000],
].map(([id, name, points], i) => ({ id, name, points, chestBonusPct: 10 * i }));

/** Ruta del emblema de una liga. */
export const leagueEmblem = (id) => `assets/clanwar/leagues/${id}.webp`;

const n0 = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const fmt = (n) => (Number(n) || 0).toLocaleString('es-ES', { useGrouping: 'always' });

/** Ligas del contenido (o las de por defecto), ordenadas por puntos, con index y emblema. */
export function leagueList(content) {
  const src = Array.isArray(content?.clanWars?.leagues) && content.clanWars.leagues.length ? content.clanWars.leagues : LEAGUE_DEFAULTS;
  return src.filter((l) => l && typeof l.id === 'string' && l.id)
    .map((l) => ({ id: l.id, name: typeof l.name === 'string' && l.name ? l.name : l.id, points: n0(l.points), chestBonusPct: n0(l.chestBonusPct) }))
    .sort((a, b) => a.points - b.points)
    .map((l, index) => ({ ...l, index, emblem: leagueEmblem(l.id) }));
}

/**
 * Liga de un clan con `points` puntos de liga. → { index, id, name, emblem, chestBonusPct, from (puntos de esta liga), total,
 * next: liga | null, toNext (puntos que faltan), progress (0..1 dentro de esta liga), max (es la última) }.
 */
export function leagueFor(points, content = null, list = null) {
  const L = list || leagueList(content);
  const total = n0(points);
  let i = 0;
  for (let k = 0; k < L.length; k++) if (total >= L[k].points) i = k;
  const cur = L[i] || LEAGUE_DEFAULTS[0]; const next = L[i + 1] || null;
  const span = next ? next.points - cur.points : 1;
  return { index: i, id: cur.id, name: cur.name, emblem: leagueEmblem(cur.id), chestBonusPct: cur.chestBonusPct, from: cur.points, total,
    next: next ? { index: i + 1, id: next.id, name: next.name, points: next.points, emblem: leagueEmblem(next.id) } : null,
    toNext: next ? Math.max(0, next.points - total) : 0, progress: next ? Math.max(0, Math.min(1, (total - cur.points) / span)) : 1, max: !next };
}

/** «Faltan 1.234 puntos para Plata 1» · «¡Liga más alta! Tu clan es una leyenda». */
export function leagueProgressText(info) {
  if (!info || info.max || !info.next) return '¡Liga más alta! Tu clan es una leyenda';
  return `${info.toNext === 1 ? 'Falta 1 punto' : `Faltan ${fmt(info.toNext)} puntos`} para ${info.next.name}`;
}

/** «+30 % de oro en el cofre de guerra» · «Sin extra de oro (sube de liga para ganarlo)». */
export const leagueBonusText = (pct) => (n0(pct) ? `+${n0(pct)} % de monedas en el cofre de guerra` : 'Cofre de guerra normal (sube de liga para ganar más monedas)');

/**
 * Cofre de guerra con el extra de la liga: el oro sube chestBonusPct % (redondeado). → { ...reward, gold, leagueBonus?: { pct, gold, league } }.
 * Las gemas y el cofre no cambian.
 */
export function leagueChestReward(reward, pct, leagueName = null) {
  if (!reward) return reward;
  const p = n0(pct); const base = n0(reward.gold);
  const extra = Math.round((base * p) / 100);
  const out = { ...reward, gold: base + extra };
  if (p && extra) out.leagueBonus = { pct: p, gold: extra, league: leagueName || null };
  return out;
}

/** Ruta del espejo de un registro. */
export const leagueMirrorPath = (cid, uid, code, wk) => `clanLeague/${cid}/${uid}/${code}/${weekKey(wk)}`;

/** Suma de todos los espejos de un clan (clanLeague/$cid = { uid: { code: { wk: p } } }). */
export function mirrorTotal(node) {
  let s = 0;
  for (const byCode of Object.values(node && typeof node === 'object' ? node : {})) {
    for (const byWk of Object.values(byCode && typeof byCode === 'object' ? byCode : {})) {
      for (const p of Object.values(byWk && typeof byWk === 'object' ? byWk : {})) s += n0(p);
    }
  }
  return s;
}

/** Puntos de un clan en un nodo de semana (clanWar/$code/$wk) → { uid: p }. */
const weekPointsOf = (weekNode, cid) => Object.fromEntries(Object.entries(weekNode?.[cid] && typeof weekNode[cid] === 'object' ? weekNode[cid] : {})
  .filter(([, r]) => r && typeof r === 'object').map(([uid, r]) => [uid, n0(r.p)]));

/**
 * Puntos de liga de un clan juntando lo que se sabe (nunca menos que cualquiera de las fuentes):
 *   mirror     = clanLeague/$cid (null si las reglas aún no lo tienen);
 *   code, wk, weekNode = la semana EN CURSO de mi clase (registros que quizá aún no tienen espejo: un juego antiguo los puntuó);
 *   classSum   = puntos del clan en las semanas TERMINADAS de mi clase (de los registros, por si no hay espejos).
 * Por registro se toma el mayor de espejo y registro; el total es el mayor de «espejos + semana» y «registros de mi clase».
 */
export function leagueTotal({ cid, mirror = null, code = null, wk = null, weekNode = null, classSum = 0 }) {
  const week = weekPointsOf(weekNode, cid);
  const wkK = wk == null ? null : weekKey(wk);
  let viaMirror = 0;
  const m = mirror && typeof mirror === 'object' ? mirror : {};
  for (const [uid, byCode] of Object.entries(m)) {
    for (const [c, byWk] of Object.entries(byCode && typeof byCode === 'object' ? byCode : {})) {
      for (const [k, p] of Object.entries(byWk && typeof byWk === 'object' ? byWk : {})) {
        if (c === code && k === wkK && uid in week) continue;   // la semana en curso se cuenta abajo (el mayor de los dos)
        viaMirror += n0(p);
      }
    }
  }
  for (const [uid, p] of Object.entries(week)) viaMirror += Math.max(p, n0(m?.[uid]?.[code]?.[wkK]));
  const viaClass = n0(classSum) + Object.values(week).reduce((a, p) => a + p, 0);
  return Math.max(viaMirror, viaClass);
}

/**
 * Espejos que faltan (o se han quedado cortos) para los registros de una clase. weeks = { wk: nodo de la semana } (clanWar/$code
 * entero o parte); mirrors = { cid: clanLeague/$cid }. Solo registros con puntos. → { ruta: p } para una escritura multi-ruta.
 */
export function leagueMirrorUpdates(code, weeks, mirrors = {}) {
  const out = {};
  for (const [k, node] of Object.entries(weeks && typeof weeks === 'object' ? weeks : {})) {
    const wk = Number(String(k).replace(/^w/, ''));
    if (!Number.isInteger(wk) || !node || typeof node !== 'object') continue;
    for (const cid of Object.keys(node)) {
      for (const [uid, p] of Object.entries(weekPointsOf(node, cid))) {
        if (p > n0(mirrors?.[cid]?.[uid]?.[code]?.[weekKey(wk)])) out[leagueMirrorPath(cid, uid, code, wk)] = p;
      }
    }
  }
  return out;
}

/** Puntos por clan de las semanas de una clase (clanWar/$code o parte): { cid: puntos }. */
export function classLeagueSums(weeks, { upTo = Infinity, from = -Infinity } = {}) {
  const out = {};
  for (const [k, node] of Object.entries(weeks && typeof weeks === 'object' ? weeks : {})) {
    const wk = Number(String(k).replace(/^w/, ''));
    if (!Number.isInteger(wk) || wk > upTo || wk < from || !node || typeof node !== 'object') continue;
    for (const cid of Object.keys(node)) for (const p of Object.values(weekPointsOf(node, cid))) out[cid] = (out[cid] || 0) + p;
  }
  return out;
}

/**
 * ¿Hay que celebrar la subida de liga? seen = última liga celebrada de ese clan en este dispositivo (undefined: nunca visto).
 * La primera vez que se ve un clan NO se celebra (ya estaba en esa liga: por ejemplo, al entrar en un clan que ya es de Oro).
 * → { celebrate, remember } (remember = índice que hay que guardar, o null si no cambia nada).
 */
export function promotionCheck(seen, index) {
  const i = n0(index);
  if (!Number.isInteger(seen)) return { celebrate: false, remember: i };
  if (i > seen) return { celebrate: true, remember: i };
  return { celebrate: false, remember: null };
}

/** «¡Vuestro clan sube a Plata 1!» */
export const promotionText = (info) => `¡Vuestro clan sube a ${info?.name || 'una liga nueva'}!`;
