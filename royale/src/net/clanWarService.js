// Servicio de red de las GUERRAS DE CLANES (design/clan_wars/ARCHITECTURE.md §3, §5.3 y §9.1). Lo expone la sesión Online como
// session.clanWar. Cada jugador escribe SOLO su registro de guerra de la semana (y su candado); las reglas
// (tools/rules/clanWars.mjs) comprueban todo lo que importa. Los totales de cada clan se calculan leyendo los registros.
//
//   const war = session.clanWar;
//   await war.probe(code)                         → 'ok' | 'rules' (reglas antiguas) | 'noPlayer' | 'offline'
//   await war.enrol({ code, cid })                → { record, lockCid }   (lockCid !== cid: esta semana juega con otro clan)
//   await war.standings(code, wk?)                → clasificación de la semana (clanStandings)
//   [web] empezar una batalla y puntuarla es cosa del servidor (server/realtime/royale-lib/piezas/premios.js)
//   await war.history(code)                       semanas terminadas (para «Guerras ganadas»)
//   await war.leagues(code, cids, { weekNode })   LIGAS: { cid: { points, league } } + rellena los espejos que falten (§15)
//   await war.leaguePoints(cids, { code? })       LIGAS solo leyendo (lista de clanes, otros clanes): { cid: { points, league } }
//
// Errores: ClanWarError con .code ('rules' | 'denied' | 'network' | 'not-member' | 'weekend' | 'no-record') y mensaje en español.
import { readOnce, classifyError, FB_MESSAGES } from './firebaseClient.js';
import { weekOf, dayOf } from './clanLogic.js';
import { warConfig, warPhase, weekKey, enrolUpdate, lockOf, clanStandings, weekTop, WAR_MESSAGES } from './clanWarLogic.js';
import { leagueTotal, classLeagueSums, leagueFor } from './clanLeagueLogic.js';

export const CLAN_WAR_ERRORS = {
  rules: WAR_MESSAGES.rules,
  denied: WAR_MESSAGES.denied,
  network: FB_MESSAGES.network,
  'not-member': 'Ya no estás en ese clan.',
  weekend: WAR_MESSAGES.weekend,
  'no-record': WAR_MESSAGES.denied,
};

export class ClanWarError extends Error {
  constructor(code, msg = null) { super(msg || CLAN_WAR_ERRORS[code] || CLAN_WAR_ERRORS.denied); this.code = code; }
}
// get() del SDK rechaza con el mensaje «Permission denied» (con espacio y sin código): también cuenta.
const isDenied = (e) => classifyError(e) === 'permission' || /permission[ _-]denied/i.test(String(e?.message || ''));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const n0 = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const HIST_KEY = (code) => `mr_war_hist_${code}`;
/** LIGAS: puntos por clan de las semanas terminadas de una clase (no cambian) y hasta qué semana se rellenaron los espejos. */
const LEAGUE_KEY = (code) => `mr_war_league_${code}`;
const LEAGUE_TTL_MS = 30000;

/**
 * @param fb cliente de createFirebaseClient (conectado).
 * @param {{ content, log?, storage?, everyDay? }} o  everyDay: SOLO pruebas (todos los días son de batalla; ver warPhase).
 */
export function createClanWarService(fb, o = {}) {
  const content = o.content || {};
  const cfg = warConfig(content);
  const log = o.log || (() => {});
  const everyDay = !!o.everyDay;
  const S = () => fb.sdk;
  const TS = () => S().serverTimestamp();
  const now = () => fb.serverNow();
  const uid = () => fb.uid;
  const get = (path) => readOnce(fb, path);
  const recPath = (code, wk, cid, u = uid()) => `clanWar/${code}/${weekKey(wk)}/${cid}/${u}`;
  const storage = () => { try { return o.storage || globalThis.localStorage || null; } catch { return null; } };
  /** Lee; un «permiso denegado» o un fallo de red se convierten en ClanWarError. */
  const read = async (path) => { try { return await get(path); } catch (e) { throw new ClanWarError(isDenied(e) ? 'rules' : 'network'); } };
  const memberNick = (cid) => read(`clanMembers/${cid}/${uid()}/nick`);
  let leagueRules = null;          // LIGAS: ¿las reglas publicadas tienen clanLeague? (null = aún no se sabe)
  const mirrorCache = new Map();   // cid → { at, node }
  const loadStore = (k) => { try { const v = JSON.parse(storage()?.getItem(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
  const saveStore = (k, v) => { try { storage()?.setItem(k, JSON.stringify(v)); } catch { /* sin sitio */ } };
  /** clanLeague/$cid (con caché corta). undefined si las reglas no lo dejan leer (reglas de antes de las ligas). */
  async function mirrorOf(cid, { fresh = false } = {}) {
    const c = mirrorCache.get(cid);
    if (!fresh && c && Date.now() - c.at < LEAGUE_TTL_MS) return c.node;
    try {
      const node = (await get(`clanLeague/${cid}`)) || {};
      mirrorCache.set(cid, { at: Date.now(), node }); leagueRules = true;
      return node;
    } catch (e) {
      if (isDenied(e)) { leagueRules = false; return undefined; }
      throw new ClanWarError('network');
    }
  }
  /**
   * Puntos por clan de las semanas TERMINADAS de la clase (registros de clanWar/$code; una semana terminada no cambia) →
   * { upTo, sums, mirrored, weeks? } guardado en el dispositivo (mr_war_league_<code>). weeks = nodos leídos AHORA (si hubo que leer).
   */
  async function classSums(code, cur) {
    const last = cur - 1;
    const c = loadStore(LEAGUE_KEY(code)) || {};
    let st = { upTo: Number.isInteger(c.upTo) ? c.upTo : null, sums: c.sums && typeof c.sums === 'object' ? c.sums : {}, mirrored: Number.isInteger(c.mirrored) ? c.mirrored : null };
    let weeks = null; let readFrom = Infinity;
    if (st.upTo == null || st.upTo < last) {
      const missing = st.upTo == null ? Infinity : last - st.upTo;
      weeks = {};
      if (missing > 3) {
        const all = (await read(`clanWar/${code}`)) || {};
        for (const [k, node] of Object.entries(all)) { const wk = Number(String(k).slice(1)); if (Number.isInteger(wk) && wk <= last) weeks[k] = node; }
        st = { ...st, sums: classLeagueSums(weeks, { upTo: last }) };
        readFrom = -Infinity;
      } else {
        readFrom = st.upTo + 1;
        for (let wk = st.upTo + 1; wk <= last; wk++) weeks[weekKey(wk)] = await service.getWeek(code, wk);
        const add = classLeagueSums(weeks, { upTo: last });
        for (const [cid, p] of Object.entries(add)) st.sums[cid] = (st.sums[cid] || 0) + p;
      }
      st.upTo = last;
      saveStore(LEAGUE_KEY(code), st);
    }
    return { ...st, weeks, readFrom };
  }

  const service = {
    get uid() { return uid(); },
    config: cfg,
    everyDay,
    serverNow: now,
    /** Fase de la guerra según la hora del servidor (warPhase). */
    phase() { return warPhase(now(), { everyDay }); },

    /**
     * ¿Se pueden usar las guerras en este servidor? 'ok' | 'rules' (las reglas publicadas son antiguas: «Pide a tu profe que
     * actualice las reglas») | 'noPlayer' (aún sin ficha de jugador: entra en tu clase) | 'offline'.
     */
    async probe(code) {
      if (!fb.uid) return 'offline';
      try { await get(`playerClan/${uid()}`); } catch (e) { return isDenied(e) ? 'noPlayer' : 'offline'; }
      try { await get(`clanWar/${code}/${weekKey(weekOf(now()))}`); return 'ok'; } catch (e) { return isDenied(e) ? 'rules' : 'offline'; }
    },

    /** Mi candado de la semana: el clan con el que juego la guerra (o null si aún no estoy alistado). */
    async myLock(wk = weekOf(now())) { return (await service.myLockFull(wk))?.cid || null; },
    /** El candado entero: { cid, code } (clan y clase) o null. */
    async myLockFull(wk = weekOf(now())) { return lockOf(await read(`clanWarOf/${weekKey(wk)}/${uid()}`)); },
    /** Mi registro de la semana en ese clan (o null). */
    myRecord(code, cid, wk = weekOf(now())) { return read(recPath(code, wk, cid)); },
    /** Nodo en bruto de una semana: { cid: { uid: registro } } o null. */
    getWeek(code, wk = weekOf(now())) { return read(`clanWar/${code}/${weekKey(wk)}`); },
    /** Escucha la semana: fn(nodo | null); onError(ClanWarError) si se pierde el permiso. → función para dejar de escuchar. */
    watchWeek(code, wk, fn, onError = null) {
      return S().onValue(fb.ref(`clanWar/${code}/${weekKey(wk)}`), (s) => fn(s.val() || null), (e) => onError?.(new ClanWarError(isDenied(e) ? 'rules' : 'network')));
    },
    /** Nombre y escudo de los clanes de una semana: { cid: { name, badge } } (un clan borrado se queda sin nombre). */
    async clanMetas(cids) {
      const out = {};
      await Promise.all([...new Set(cids)].map(async (cid) => {
        // undefined = no se pudo leer (se enseña como «Clan»); false = el clan ya no existe (se quita de la clasificación).
        const m = await get(`clanMeta/${cid}`).catch(() => undefined);
        if (m) out[cid] = { name: m.name, badge: m.badge };
        else if (m === null) out[cid] = false;
      }));
      return out;
    },
    /** Clasificación de la clase en una semana (clanStandings) a partir de un nodo ya leído o leyéndolo. */
    async standings(code, wk = weekOf(now()), node = undefined) {
      const w = node === undefined ? await service.getWeek(code, wk) : node;
      const metas = await service.clanMetas(Object.keys(w || {}));
      return clanStandings(w, metas, now());
    },
    /** Todo lo mío de una semana: { wk, lockCid, record, standings, node }. */
    async weekSummary(code, wk = weekOf(now())) {
      const [lock, node] = await Promise.all([service.myLockFull(wk), service.getWeek(code, wk)]);
      const standings = await service.standings(code, wk, node);
      // El candado es de UNA clase: en otra clase no hay registro mío (ni cofre).
      const lockCid = lock && (!lock.code || lock.code === code) ? lock.cid : null;
      return { wk, lockCid, record: (lockCid && node?.[lockCid]?.[uid()]) || null, standings, node };
    },

    /**
     * ALTA en la guerra de esta semana con el clan cid (idempotente; cualquier día). → { record, lockCid, other }.
     * other true: esta semana ya JUGÓ la guerra con otro clan (o en otra clase): record es null y no puede jugar con este.
     * Si estaba alistado con otro clan pero SIN batallas (el alta es automática), el alta se mueve a este clan.
     */
    async enrol({ code, cid }) {
      const wk = weekOf(now());
      for (let i = 0; i < 2; i++) {
        const lock = await service.myLockFull(wk);
        const here = !!lock && lock.cid === cid && lock.code === code;
        let from = null;
        if (lock && !here) {
          const old = lock.code ? await read(recPath(lock.code, wk, lock.cid)) : null;
          if (!old || n0(old.b) > 0 || !lock.code) return { record: null, lockCid: lock.cid, other: true };
          from = lock;   // 0 batallas con el otro clan: se puede mover
        }
        const rec = here ? await read(recPath(code, wk, cid)) : null;
        if (rec) return { record: rec, lockCid: cid, other: false };
        const nick = await memberNick(cid);
        if (typeof nick !== 'string') throw new ClanWarError('not-member');
        try {
          await S().update(S().ref(fb.db), enrolUpdate({ code, wk, cid, uid: uid(), nick, day: dayOf(now()), hasLock: here, from, ts: TS() }));
        } catch (e) {
          if (!isDenied(e)) throw new ClanWarError('network');
          if (i) { log(`guerra: alta rechazada ${e?.message || ''}`); throw new ClanWarError('denied'); }
          await sleep(60);   // otra pestaña pudo alistarse a la vez, o el reloj cruzó la medianoche: se vuelve a leer
        }
      }
      const lock = await service.myLockFull(wk);
      const here = !!lock && lock.cid === cid && lock.code === code;
      const rec = here ? await read(recPath(code, wk, cid)) : null;
      return { record: rec, lockCid: lock?.cid || null, other: !!lock && !here };
    },

    /**
     * LIGAS de los clanes `cids` vistos desde mi clase `code` → { rules: 'ok'|'old', byCid: { cid: { points, league } } }.
     * Junta los espejos (clanLeague/$cid), los registros de la semana en curso (weekNode, si ya se leyó) y los de las semanas
     * terminadas de la clase (caché del dispositivo). Además RELLENA los espejos que falten (registros de antes de las ligas o
     * puntuados por un juego antiguo): una escritura multi-ruta con valores que las reglas comprueban uno a uno. Nunca baja nada.
     * Con las reglas de antes de las ligas (rules 'old') los puntos salen solo de los registros de la clase.
     * byCid[cid].partial = true si faltó una fuente (fallo de red leyendo la clase o su espejo): los puntos son un mínimo.
     */
    async leagues(code, cids, { weekNode = undefined, wk = weekOf(now()) } = {}) {
      const node = weekNode === undefined ? await service.getWeek(code, wk) : weekNode;
      let sums = { upTo: null, sums: {}, mirrored: null, weeks: null, readFrom: Infinity };
      // partial: falta una fuente (no se pudieron leer las semanas terminadas de la clase, o el espejo de un clan). Los puntos
      // son entonces un MÍNIMO: se pueden enseñar, pero no sirven para celebrar una subida ni para el extra del cofre.
      let sumsFailed = false;
      try { sums = await classSums(code, wk); } catch (e) { if (e?.code === 'rules') throw e; sumsFailed = true; }
      const all = [...new Set([...(cids || []), ...Object.keys(node || {})])];
      const mirrors = {};
      const failed = new Set();
      let old = false;
      {
        const FAIL = Symbol('fail');
        const got = await Promise.all(all.map((cid) => mirrorOf(cid).catch(() => FAIL)));
        all.forEach((cid, i) => { if (got[i] === FAIL) failed.add(cid); else if (got[i] === undefined) old = true; else if (got[i]) mirrors[cid] = got[i]; });
      }
      const byCid = {};
      for (const cid of all) {
        const points = leagueTotal({ cid, mirror: old ? null : mirrors[cid] || {}, code, wk, weekNode: node, classSum: sums.sums?.[cid] || 0 });
        byCid[cid] = { points, league: leagueFor(points, content) };
        if (sumsFailed || (!old && failed.has(cid))) byCid[cid].partial = true;
      }
      return { rules: old ? 'old' : 'ok', byCid, partial: Object.values(byCid).some((x) => x.partial) };
    },

    /** LIGAS solo leyendo (sin rellenar): { cid: { points, league } } con los espejos y, si code, la caché de mi clase. */
    async leaguePoints(cids, { code = null } = {}) {
      const st = code ? loadStore(LEAGUE_KEY(code)) : null;
      const out = {};
      await Promise.all([...new Set(cids || [])].map(async (cid) => {
        const m = await mirrorOf(cid).catch(() => null);
        if (m === null) return;   // sin red: sin liga (no se inventa)
        const points = leagueTotal({ cid, mirror: m || null, classSum: st?.sums?.[cid] || 0 });
        if (m === undefined && !st) return;   // reglas antiguas y nada guardado de esa clase: no se sabe
        out[cid] = { points, league: leagueFor(points, content) };
      }));
      return out;
    },

    /**
     * Semanas terminadas de la clase: [{ wk, top: [{ cid, points }] }] (las últimas `weeks`). Una semana terminada no cambia
     * nunca, así que se guarda en el dispositivo (mr_war_hist_<code>) y solo se leen del servidor las que faltan.
     */
    async history(code, { weeks = cfg.winsLookbackWeeks, cache = true } = {}) {
      const cur = weekOf(now()); const from = cur - weeks;
      let c = { upTo: null, weeks: {} };
      if (cache) { try { const v = JSON.parse(storage()?.getItem(HIST_KEY(code)) || 'null'); if (v && typeof v === 'object' && v.weeks && typeof v.weeks === 'object') c = { upTo: Number.isInteger(v.upTo) ? v.upTo : null, weeks: v.weeks }; } catch { /* sin caché */ } }
      const last = cur - 1;
      if (c.upTo == null || c.upTo < last) {
        const missing = c.upTo == null ? Infinity : last - c.upTo;
        if (missing > 3) {
          const all = (await read(`clanWar/${code}`)) || {};   // primera vez (o mucho tiempo fuera): toda la clase de una vez
          for (const [k, node] of Object.entries(all)) { const wk = Number(String(k).slice(1)); if (Number.isInteger(wk) && wk <= last && wk >= from) { const top = weekTop(node); if (top.length) c.weeks[wk] = top; } }
        } else {
          for (let wk = c.upTo + 1; wk <= last; wk++) { const top = weekTop(await service.getWeek(code, wk)); if (top.length) c.weeks[wk] = top; }
        }
        c.upTo = last;
        for (const k of Object.keys(c.weeks)) if (Number(k) < from) delete c.weeks[k];
        if (cache) { try { storage()?.setItem(HIST_KEY(code), JSON.stringify(c)); } catch { /* sin sitio */ } }
      }
      return Object.entries(c.weeks).map(([wk, top]) => ({ wk: Number(wk), top })).filter((h) => h.wk >= from && h.wk <= last).sort((a, b) => b.wk - a.wk);
    },
  };
  return service;
}
