// Sesión Online (design/online/ARCHITECTURE.md §2.1): une cliente de Firebase, clase, emparejamiento, sala, transporte y
// lockstep. Es la API que usan las pantallas (y las pruebas con el emulador). Sin DOM salvo window.__MR_ONLINE (depuración).
//
//   const s = createOnlineSession({ content, config });   await s.connect();
//   await s.joinClass(code, { nick, avatar });            s.watchClassmates(fn)
//   const match = await s.findMatch('classic', { onLonely });   (o s.challenge / s.answerChallenge; Competitivo Online:
//                 s.findLeagueMatch() o s.challenge(uid, 'classic', fn, { league: 1 | 2 }))
//   const room = await s.prepareRoom(match, 'classic');    await s.publishMe(room, { nick, deck, ... , ready: true })
//   const start = await s.startMatch(room);                → { setup, meta, players }
//   const engine = createOnlineBattle(content, start.setup);  setDeterministicMath(true)
//   const rt = s.createMatchRuntime(room, { engine, onWaiting, onRivalGone, onEnd });  rt.driver.frame() en cada fotograma
//   const final = await s.finishMatch(room, engine)        → { winner, reason, agreed }
import { createFirebaseClient, readOnce } from './firebaseClient.js';
import { checkClass, joinPresence, watchPresence, watchSeason as watchSeasonRef, housekeeping } from './classService.js';
import { createMatchmaker, createWarMatchmaker, createEventChallengeMatchmaker, createDraftMatchmaker, createLeagueMatchmaker, challenge as sendChallenge, watchChallenges as watchCh, answerChallenge as answerCh } from './matchmaking.js';
import { createRoom, waitRoomMeta, openRoom, setupFromRoom, roomMetaProblem, isDraftMeta } from './room.js';
import { createRtdbTransport, rejoinStateFromRoom } from './rtdbTransport.js';
import { createLockstepDriver, DEFAULT_LOCKSTEP } from './lockstep.js';
import { PROTOCOL, createCommandGuard } from './protocol.js';
import { fnv32 } from '../battle/snapshot.js';
import { createClanService } from './clanService.js';
import { probeDraft as probeDraftRules } from './draftService.js';
import { probeLeague as probeLeagueRules, readLeagueRanking, publishLeagueRow, removeLeagueRow, cleanLeagueRanking } from './leagueService.js';
import { draftConfigHash } from '../draft/draft.js';
import { createClanWarService } from './clanWarService.js';
import { warConfig } from './clanWarLogic.js';
import { createDuoApi } from './duoSession.js';
import { entrar, esNegado, yaNoEsta } from '../../casa/entrar.js';   // [web]

const HOUSEKEEP_EVERY_MS = 10 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Promesa con tiempo máximo (sin red, las escrituras de Firebase esperan a reconectar: el final no se queda colgado). */
const within = (p, ms, fallback = null) => Promise.race([Promise.resolve(p).catch(() => fallback), sleep(ms).then(() => fallback)]);
const HOUSEKEEP_KEY = 'mr_online_housekeeping';

/**
 * Versión del juego para emparejar (solo se empareja a quien tiene la misma). Incluye la configuración de la Elección
 * (content.draft): dos clientes con listas distintas generarían parejas distintas, así que nunca comparten partida.
 */
export function gameVersion(content) {
  const ids = (content?.cards || []).map((c) => c.id).sort().join(',');
  return `${PROTOCOL}|${content?.version || '0'}|${fnv32(`${ids}|${content?.version || ''}|${draftConfigHash(content)}|${JSON.stringify(content?.duo?.battle || null)}`)}`;
}

/** Configuración del lockstep a partir de content.online (+ ?dcTimeout= en el emulador). */
export function lockstepConfig(content, dev = null) {
  const o = content?.online || {};
  const ls = o.lockstep || {};
  const cfg = { ...DEFAULT_LOCKSTEP };
  for (const k of Object.keys(DEFAULT_LOCKSTEP)) if (Number.isFinite(ls[k])) cfg[k] = ls[k];
  if (Number.isFinite(o.disconnectSec)) cfg.disconnectMs = o.disconnectSec * 1000;
  if (Number.isFinite(o.emotes?.cooldownSec)) cfg.emoteCooldownMs = o.emotes.cooldownSec * 1000;
  if (Number.isFinite(o.emotes?.maxPerMatch)) cfg.emoteMax = o.emotes.maxPerMatch;
  if (dev?.dcTimeout) cfg.disconnectMs = dev.dcTimeout * 1000;
  return cfg;
}

/**
 * @param {{ content, config, dev?, sdk?, persistence?, timeScale?, storage?, log?, fb?, fbOptions? }} o
 *   config: de loadOnlineConfig (null = sin servidor). dev: parámetros ?emulator (mmAiAfter, dcTimeout).
 *   timeScale: SOLO pruebas (acelera el reloj de la partida).
 */
export function createOnlineSession(o = {}) {
  const content = o.content || {};
  const online = content.online || {};
  const dev = o.dev || null;
  const log = o.log || (() => {});
  // Cuentas (design/accounts/ARCHITECTURE.md §8.6): o.fb = cliente ya creado y COMPARTIDO (el de la cuenta, que también usa el
  // guardado en la nube: close() no lo cierra); o.fbOptions = { appName, mode, linked } para crear uno propio.
  const ownFb = !o.fb;
  const fb = o.fb || createFirebaseClient({ config: o.config, sdk: o.sdk || null, persistence: o.persistence || 'auto', ...(o.fbOptions || {}) });
  const v = o.version || gameVersion(content);
  const mmCfg = { ...(online.matchmaking || {}) };
  if (dev?.mmAiAfter) mmCfg.aiOfferAfterSec = dev.mmAiAfter;
  let classCode = null; let presence = null; let me = null;
  let seasonWatch = null;   // { code, off }: escucha de meta.season de la última clase (sigue viva durante la partida)
  let matchmaker = null; let runtime = null;
  let clans = null;   // servicio de clanes (design/clans/ARCHITECTURE.md §13), se crea al usarlo
  const draftProbe = new Map();   // clase → 'ok' | 'rulesOld' ('ok' se recuerda toda la sesión; 'rulesOld', solo un rato)
  const draftProbeAt = new Map(); // clase → cuándo se preguntó
  const DRAFT_OLD_TTL_MS = Number.isFinite(o.draftOldTtlMs) ? o.draftOldTtlMs : 15000;   // o.draftOldTtlMs: solo pruebas
  const leagueProbe = new Map();   // Competitivo Online: clase → 'ok' | 'rulesOld' (igual que la sonda de la Elección)
  const leagueProbeAt = new Map();
  const leagueWatchers = new Set();   // escuchas de retos de Competitivo: { code, retry() } (se remontan cuando la sonda pasa a 'ok')
  let clanWar = null;   // servicio de las guerras de clanes (design/clan_wars/ARCHITECTURE.md §9.1), se crea al usarlo
  const debug = { uid: null, classCode: null, room: null, tick: 0, rivalAck: null, desyncs: 0, resyncs: 0, waitingMs: 0, status: 'idle', delay: null };
  if (typeof window !== 'undefined') window.__MR_ONLINE = debug;

  const session = {
    fb, version: v, debug,
    get uid() { return fb.uid; },
    get classCode() { return classCode; },
    get configured() { return !!o.config; },
    /** Clanes (crear, entrar, chat, pedir y donar cartas, moderación del profe). Necesita connect() antes de usarlo. */
    get clans() { return clans || (clans = createClanService(fb, { content, log })); },
    /** Guerras de clanes (alta, registro de la semana, empezar / puntuar batallas, clasificación). Necesita connect() antes. */
    get clanWar() { return clanWar || (clanWar = createClanWarService(fb, { content, log, storage: o.storage || null, everyDay: !!dev?.warEveryDay })); },

    async connect() {
      debug.status = 'connecting';
      const r = await fb.connect();
      debug.uid = r.uid; debug.status = 'connected';
      return r.uid;
    },

    /**
     * Entra en la clase: { ok, reason?, label?, season? }. me = { nick, avatar, tr?, ti?, lg? } (lg = Competitivo Online: 0
     * bloqueado | 1 desbloqueado; ti = id del título de campeón de
     * un desafío online que lleva puesto; tr = copas Online de la modalidad
     * elegida; si el servidor tiene reglas antiguas se publica la presencia sin ellas). season = «curso nuevo» del profe.
     */
    async joinClass(code, meIn) {
      const chk = await checkClass(fb, code);
      if (!chk.ok) return chk;
      if (presence) await presence.leave();
      classCode = chk.code; debug.classCode = classCode;
      me = { nick: meIn.nick, avatar: meIn.avatar || null, v };
      // 2 vs 2: un juego que lo conoce publica tv (0) y, si las dan, sus copas 2 vs 2 (td). meIn.tv === null = no publicar.
      const duoMark = content.duo && meIn.tv !== null ? { tv: 0, ...(meIn.td != null ? { td: meIn.td } : {}) } : {};
      presence = await joinPresence(fb, classCode, { ...me, ...(meIn.tr != null ? { tr: meIn.tr } : {}), ...(meIn.ti ? { ti: meIn.ti } : {}), ...(meIn.lg != null ? { lg: meIn.lg } : {}), ...duoMark });
      maybeHousekeeping().catch(() => {});
      return chk;
    },
    watchClassmates(fn) {
      if (!classCode) throw new Error('primero joinClass');
      return watchPresence(fb, classCode, (list) => fn(list.map((p) => ({ ...p, sameVersion: p.v === v }))));
    },
    /**
     * Escucha el «curso nuevo» (meta.season) de una clase: fn(season). Solo UNA escucha por sesión (otra clase la sustituye)
     * y, a diferencia de la presencia, NO se quita al salir de la sala ni al jugar (leaveClass): así el curso nuevo se aplica
     * en cuanto el profe lo pulsa, también a media partida. Se quita con close(). → función para dejar de escuchar.
     */
    watchSeason(code, fn) {
      if (!code) return () => {};
      seasonWatch?.off?.();
      const w = { code, off: null };
      w.off = watchSeasonRef(fb, code, (season) => { if (seasonWatch === w) fn(season); });
      seasonWatch = w;
      return () => { if (seasonWatch === w) { seasonWatch = null; try { w.off?.(); } catch { /* nada */ } } };
    },
    async setStatus(status, mode = null, extra = {}) { if (presence) await presence.setStatus(status, mode, extra); },
    /** Actualiza las copas Online publicadas en la presencia (p. ej. al cambiar de modalidad o tras una partida). */
    async setPresenceTrophies(tr) { if (presence) await presence.setTrophies(tr); },
    /** Título de campeón de un desafío (id de cosmético) publicado en la presencia; null = quitarlo. */
    async setPresenceTitle(ti) { if (presence) await presence.setTitle(ti); },
    /** Competitivo Online en la presencia: 0 = bloqueado, 1 = desbloqueado (mientras se busca liga se publica 2). */
    async setPresenceLeague(lg) { if (presence) await presence.setLeague(lg); },

    /** Busca rival. Resuelve con el emparejamiento { room, host, guest, by, mode }. onLonely() a los 60 s. */
    findMatch(mode, { onLonely = null } = {}) {
      if (!classCode) return Promise.reject(new Error('primero joinClass'));
      return new Promise((resolve, reject) => {
        matchmaker = createMatchmaker(fb, { code: classCode, mode, me, cfg: mmCfg,
          onMatched: (m) => resolve({ ...m, mode }), onLonely, onError: (e) => log(`cola: ${e?.message || e}`) });
        session.setStatus('searching', mode).catch(() => {});
        matchmaker.search().catch(reject);
      });
    },
    /**
     * Busca partida de ELECCIÓN (design/draft): cola aparte (draftQueue/$code/$mode), solo contra quien busca Elección en ESE
     * modo y NUNCA contra la IA (onLonely solo avisa). Siempre sin trofeos. → { room, host, guest, by, mode, draft: true }.
     * Con reglas antiguas en el servidor la promesa se rechaza con «permiso denegado» (ver probeDraft).
     */
    findDraftMatch(mode, { onLonely = null } = {}) {
      if (!classCode) return Promise.reject(new Error('primero joinClass'));
      return new Promise((resolve, reject) => {
        try {
          matchmaker = createDraftMatchmaker(fb, { code: classCode, mode, me, cfg: mmCfg,
            onMatched: (m) => resolve({ ...m, mode, draft: true }), onLonely, onError: (e) => log(`cola de Elección: ${e?.message || e}`) });
        } catch (e) { reject(e); return; }
        session.setStatus('searching', mode, { draft: true }).catch(() => {});
        matchmaker.search().catch(reject);
      });
    },
    /**
     * ¿Admite el servidor la Elección online? → 'ok' | 'rulesOld' | 'offline'. Se recuerda por clase ('offline' no se
     * recuerda: se vuelve a preguntar). force = preguntar otra vez (p. ej. tras un «permiso denegado»).
     */
    async probeDraft(code = classCode, { force = false } = {}) {
      if (!code) return 'offline';
      // «rulesOld» solo se recuerda un rato: el profe puede publicar las reglas nuevas con el juego abierto.
      const fresh = draftProbe.get(code) !== 'rulesOld' || Date.now() - (draftProbeAt.get(code) || 0) < DRAFT_OLD_TTL_MS;
      if (!force && draftProbe.has(code) && fresh) return draftProbe.get(code);
      const r = await probeDraftRules(fb, code);
      if (r !== 'offline') { draftProbe.set(code, r); draftProbeAt.set(code, Date.now()); }
      return r;
    },
    /** Lo último que dijo la sonda para esa clase (sin preguntar): 'ok' | 'rulesOld' | null. */
    draftSupport(code = classCode) { return draftProbe.get(code) || null; },
    /**
     * Busca partida POR LIGA del COMPETITIVO ONLINE (design/competitive_online): cola aparte (leagueQueue/$code/classic), solo
     * contra quien busca Competitivo y NUNCA contra la IA (onLonely solo avisa; se sigue esperando). Siempre clásica.
     * → { room, host, guest, by, mode: 'classic', league: 1 }. Con reglas antiguas en el servidor la promesa se rechaza con
     * «permiso denegado» (ver probeLeague).
     */
    findLeagueMatch({ onLonely = null } = {}) {
      if (!classCode) return Promise.reject(new Error('primero joinClass'));
      return new Promise((resolve, reject) => {
        matchmaker = createLeagueMatchmaker(fb, { code: classCode, me, cfg: mmCfg,
          onMatched: (m) => resolve({ ...m, mode: 'classic', league: 1 }), onLonely, onError: (e) => log(`cola de liga: ${e?.message || e}`) });
        session.setStatus('searching', 'classic', { league: true }).catch(() => {});
        matchmaker.search().catch(reject);
      });
    },
    /**
     * ¿Admite el servidor el Competitivo Online? → 'ok' | 'rulesOld' | 'offline'. Misma caché que la sonda de la Elección:
     * 'ok' se recuerda toda la sesión, 'rulesOld' solo un rato (el profe puede pegar las reglas con el juego abierto).
     */
    async probeLeague(code = classCode, { force = false } = {}) {
      if (!code) return 'offline';
      const fresh = leagueProbe.get(code) !== 'rulesOld' || Date.now() - (leagueProbeAt.get(code) || 0) < DRAFT_OLD_TTL_MS;
      if (!force && leagueProbe.has(code) && fresh) return leagueProbe.get(code);
      const r = await probeLeagueRules(fb, code);
      if (r !== 'offline') { leagueProbe.set(code, r); leagueProbeAt.set(code, Date.now()); }
      if (r === 'ok') { for (const w of [...leagueWatchers]) { if (w.code === code) { try { w.retry(); } catch { /* nada */ } } } }
      return r;
    },
    /** Lo último que dijo la sonda del Competitivo Online para esa clase (sin preguntar): 'ok' | 'rulesOld' | null. */
    leagueSupport(code = classCode) { return leagueProbe.get(code) || null; },
    /**
     * Ranking de la clase de la Liga Online (leagueRank/$code/s$temporada). Cada jugador publica SOLO su fila; aquí no hay IA.
     * readRanking(season, code) → nodo · publishRow({ season, row, prev, code }) · removeRow({ season, uid, code }) · clean(season, code)
     */
    league: {
      readRanking: (season, code = classCode) => readLeagueRanking(fb, code, season),
      publishRow: ({ season, row, prev = null, code = classCode } = {}) => publishLeagueRow(fb, { code, season, row, prev }),
      removeRow: ({ season, uid = fb.uid, code = classCode } = {}) => removeLeagueRow(fb, { code, season, uid }),
      clean: (season, code = classCode) => cleanLeagueRanking(fb, code, season),
    },
    /**
     * Busca batalla de GUERRA DE CLANES: cola aparte (warQueue/$code), solo contra jugadores de OTRO clan de la misma clase
     * y NUNCA contra la IA (onLonely solo avisa; se sigue esperando). No hace falta estar en la sala de la clase: basta
     * setIdentity. o = { code, cid, wk, onLonely }. → { room, host, guest, by, mode: 'classic', war: true, code }.
     */
    findWarMatch({ code, cid, wk, onLonely = null } = {}) {
      if (!code || !cid || !me) return Promise.reject(new Error('primero setIdentity (y code, cid)'));
      return new Promise((resolve, reject) => {
        const lonely = dev?.mmAiAfter || warConfig(content).search.lonelyAfterSec;
        matchmaker = createWarMatchmaker(fb, { code, me, cid, wk, cfg: { ...mmCfg, aiOfferAfterSec: lonely },
          onMatched: (m) => resolve({ ...m, mode: 'classic', war: true, code }), onLonely, onError: (e) => log(`cola de guerra: ${e?.message || e}`) });
        matchmaker.search().catch(reject);
      });
    },
    /**
     * Busca rival del DESAFÍO ONLINE de un evento: cola aparte (eventQueue/$code/$key), solo contra compañeros que están en
     * el MISMO desafío, nunca el rival anterior (prev) y NUNCA contra la IA (onLonely solo avisa; se sigue esperando hasta
     * cancelar). Basta setIdentity. o = { code, key, prev, lonelyAfterSec, onLonely, onBlocked(bool) }.
     * → { room, host, guest, by, mode: 'classic', ev: key, code }.
     */
    findEventChallengeMatch({ code, key, prev = null, lonelyAfterSec = null, onLonely = null, onBlocked = null } = {}) {
      if (!code || !key || !me) return Promise.reject(new Error('primero setIdentity (y code, key)'));
      return new Promise((resolve, reject) => {
        const lonely = dev?.mmAiAfter || lonelyAfterSec || 45;
        matchmaker = createEventChallengeMatchmaker(fb, { code, key, prev, me, cfg: { ...mmCfg, aiOfferAfterSec: lonely },
          onMatched: (m) => resolve({ ...m, mode: 'classic', ev: key, code }), onLonely, onBlocked, onError: (e) => log(`cola del desafío: ${e?.message || e}`) });
        matchmaker.search().catch(reject);
      });
    },
    keepWaiting() { matchmaker?.keepWaiting(); },
    async cancelSearch() {
      const r = matchmaker ? await matchmaker.cancel() : { matched: null };
      if (!r.matched) await session.setStatus('lobby').catch(() => {});
      return r;
    },
    /**
     * Identidad para retar sin entrar en la sala de la clase (desde el clan): { nick, avatar }. No publica presencia.
     */
    setIdentity(meIn) { me = { nick: meIn.nick, avatar: meIn.avatar || null, v }; return me; },
    /**
     * Reto directo. o = { friendly, draft, code, onError } (code = clase de quien recibe el reto; por defecto la mía).
     * friendly = Amistosa. draft = Elección (siempre amistosa). onError(e) = el servidor no aceptó el reto (reglas antiguas).
     */
    challenge(toUid, mode, onAnswer, { friendly = false, draft = false, league = 0, code = classCode, onError = null } = {}) {
      if (!code || !me) throw new Error('primero joinClass o setIdentity');
      // league = 1 (por liga) | 2 (amistosa de Competitivo): reto de Competitivo Online, en su propio nodo (siempre clásico).
      if (league === 1 || league === 2) return sendChallenge(fb, { code, toUid, mode: 'classic', me, league, onAnswer: (a) => onAnswer?.(a), onError });
      return sendChallenge(fb, { code, toUid, mode, me, friendly: !!friendly || !!draft, draft: !!draft, onAnswer: (a) => onAnswer?.(a), onError });
    },
    /** Código de clase de un compañero (su ficha players/$uid, la que publica al entrar en Online o en el Clan) o null. */
    async playerClassCode(uid) {
      const c = await readOnce(fb, `players/${uid}/code`).catch(() => null);
      return typeof c === 'string' && /^[A-HJKMNP-Z2-9]{6}$/.test(c) ? c : null;
    },
    /**
     * Retos recibidos (en mi clase, o en code): los de siempre y los de COMPETITIVO ONLINE (nodo aparte; llevan league: 1 | 2)
     * en una sola lista. Con reglas antiguas la escucha de los de Competitivo falla en silencio y la lista es la de siempre.
     */
    watchChallenges(fn, code = classCode) {
      let normal = []; let lg = []; let offB = null; let dead = false; let closed = false;
      // Un reto pendiente más viejo que el tiempo de respuesta (más un margen) es de alguien que ya se fue: no se enseña.
      const maxAgeMs = ((mmCfg.challengeSec ?? 30) + 90) * 1000;
      const offA = watchCh(fb, code, (l) => { normal = l; fn([...normal, ...lg]); }, { maxAgeMs });
      // Con reglas antiguas el servidor CANCELA esta escucha. Se vuelve a montar cuando la sonda diga que las reglas ya
      // están al día (el profe las pega con el juego abierto): si no, este niño saldría como retable sin enterarse de nada.
      const listen = () => {
        dead = false;
        offB = watchCh(fb, code, (l) => { const had = lg.length; lg = l; if (had || l.length) fn([...normal, ...lg]); }, { node: 'leagueChallenges', maxAgeMs, onError: () => { dead = true; } });
      };
      listen();
      const w = { code, retry: () => { if (!closed && dead) { try { offB?.(); } catch { /* nada */ } listen(); } } };
      leagueWatchers.add(w);
      return () => { closed = true; leagueWatchers.delete(w); try { offA(); } catch { /* nada */ } try { offB?.(); } catch { /* nada */ } };
    },
    /** Responde a un reto. o = { friendly, draft, league, code } (los del reto recibido). */
    answerChallenge(fromUid, accept, mode, { friendly = false, draft = false, league = 0, code = classCode } = {}) { return answerCh(fb, { code, fromUid, accept, mode, friendly, draft, league }); },

    /**
     * Prepara la sala del emparejamiento. El anfitrión la crea; el invitado la espera (roomWaitSec). Si no aparece,
     * lanza un error con code 'room-timeout' (la pantalla vuelve a buscar: «Tu rival se ha desconectado...»).
     */
    async prepareRoom(match, mode, { arenaId = null, stadiumId = null, seed = null } = {}) {
      let meta;
      // La sala vive en la clase del reto (match.code: la de quien lo recibió) o en la mía (emparejamiento).
      const code = match.code || classCode;
      // Amistosa solo si el reto lo era (el emparejamiento «Buscar rival» siempre es por trofeos).
      const friendly = match.friendly === true;
      // Guerra de clanes solo si viene de la cola de guerra (findWarMatch). meta.level sigue siendo el de Online (las reglas
      // de la sala no cambian de forma); en guerra no se usa: cada jugador publica sus niveles reales (lv, tl).
      const war = match.war === true;
      // Desafío online de un evento solo si viene de su cola (findEventChallengeMatch): nivel 9 como el resto de Online.
      const ev = typeof match.ev === 'string' && match.ev ? match.ev : null;
      // Elección: del reto de Elección (sala friendly + draft) o de la cola de Elección (sala draft sin friendly: las reglas
      // atan friendly a un reto). En los dos casos el cliente la trata como amistosa (isDraftMeta).
      const draft = match.draft === true;
      // Competitivo Online: 1 = por liga (cola de liga o reto «Por liga»), 2 = amistosa de Competitivo (reto). Sala clásica con
      // meta.lg; nunca lleva friendly/war/ev/draft (la amistosa de Competitivo se distingue por lg === 2).
      const league = match.league === 1 || match.league === 2 ? match.league : 0;
      if (league && (mode !== 'classic' || friendly || war || ev || draft)) { const e = new Error('Sala no válida'); e.code = 'room-invalid'; if (matchmaker) await matchmaker.leaveQueue(); throw e; }
      if (match.host === fb.uid) {
        // Si el servidor no deja crear la sala (p. ej. un emparejamiento viejo cuyo rival ya no está en la cola), mi entrada
        // se borra igualmente: si se quedara, cada «Buscar rival» devolvería la misma sala imposible.
        try {
          meta = await createRoom(fb, { code, match, mode, level: online.level ?? 9, arenaId: league ? null : arenaId, stadiumId, v, seed, friendly, war, ev, draft, league });
        } catch (e) { if (matchmaker) await matchmaker.leaveQueue(); throw e; }
      } else {
        meta = await waitRoomMeta(fb, code, match.room, (mmCfg.roomWaitSec ?? 10) * 1000);
        if (!meta) { const e = new Error('room-timeout'); e.code = 'room-timeout'; if (matchmaker) await matchmaker.leaveQueue(); throw e; }
        // Partida justa: el nivel de la sala tiene que ser el del juego (un anfitrión modificado no puede subirlo), y el tipo
        // de partida el acordado (nadie convierte una Amistosa en una por trofeos ni al revés).
        if (roomMetaProblem(meta, { level: online.level ?? 9, mode, friendly, war, ev, draft, league })) {
          const e = new Error('Sala no válida'); e.code = 'room-invalid'; if (matchmaker) await matchmaker.leaveQueue(); throw e;
        }
      }
      if (matchmaker) await matchmaker.leaveQueue();
      debug.room = match.room;
      await session.setStatus('playing', mode).catch(() => {});
      return openRoom(fb, { code, room: match.room, meta });
    },
    /** [web] Con la partida guardada al día: el servidor mira en ella si el mazo es suyo. Si no le deja, el error lleva code 'deck' y el motivo, para el alumno. */
    async publishMe(room, player) {
      await entrar.antes();
      try { return await room.publishPlayer(player); } catch (e) {
        if (!esNegado(e)) throw e;
        const texto = await entrar.porQue(room.room);
        entrar.avisa(texto);
        throw Object.assign(new Error(texto), { code: 'deck' });
      }
    },

    /**
     * Espera a que los dos estén listos (el anfitrión arranca). → { setup, meta, players, startAt (hora del servidor) }.
     * Elección: el anfitrión NO empieza si el invitado no llega a decir «listo» (se rechaza con code 'rival-not-ready'):
     * como el mazo publicado no cuenta, nada más impediría entrar en una batalla contra nadie.
     */
    async startMatch(room, { countdownMs = 3000, maxWaitMs = 45000 } = {}) {
      const requireBoth = true;   // [web] nunca una batalla contra nadie
      const waiting = room.waitPlaying(maxWaitMs + 15000);
      if (!room.isHost) { const { meta, players, draft } = await waiting; return { setup: setupFromRoom(meta, players, draft), meta, players, startAt: meta.startAt }; }
      const notReady = room.startWhenReady({ countdownMs, maxWaitMs, requireBoth }).then((startAt) => {
        if (startAt != null || !requireBoth) return new Promise(() => {});
        const e = new Error('el rival no ha llegado a estar listo'); e.code = 'rival-not-ready'; throw e;
      });
      waiting.catch(() => {});
      const { meta, players, draft } = await Promise.race([waiting, notReady]);
      return { setup: setupFromRoom(meta, players, draft), meta, players, startAt: meta.startAt };
    },

    /**
     * Pone en marcha la red de la partida. o = { engine, startAt?, initial?, onWaiting, onDesync, onResynced, onRivalGone,
     * onLostByDisconnect, onEnd, onEmote, now? }. Devuelve { driver, transport, stop() }.
     * Abandono (§6.6): si el rival no contesta en disconnectSec, este cliente RECLAMA la victoria con una transacción en la
     * sala (forfeit). Las reglas solo la aceptan si el rival lleva >15 s sin latir; la primera que entra manda. Quien se
     * quedó sin red no puede reclamar (su transacción espera a reconectar y entonces ya está la del rival): pierde.
     */
    createMatchRuntime(room, rto) {
      const transport = createRtdbTransport(fb, room, { onError: (e) => log(`red: ${e?.message || e}`) });
      room.trackConnection();
      // Reloj de la partida = hora del servidor (los dos clientes empiezan a la vez). timeScale (solo pruebas) lo acelera.
      const scale = rto.timeScale || o.timeScale || 1;
      const now = rto.now || (() => fb.serverNow() * scale);
      const startAt = (rto.startAt ?? room.meta.startAt ?? fb.serverNow()) * scale;
      const engine = rto.engine;
      const mySide = room.mySide; const rivalSide = 1 - mySide;
      let stopped = false; let claiming = false;
      // Mi propia conexión (corte de wifi de la clase): sin red no se reclama; al volver, la cuenta del abandono empieza de cero
      // y se dejan unos segundos de gracia para que el rival vuelva a latir. Así el primero que recupera la red no gana a un
      // rival que también estaba sin red (design/two_v_two/ARCHITECTURE.md §4.4; el mismo arreglo que en el 2 vs 2).
      const graceMs = Math.max(0, Number(rto.reconnectGraceMs ?? 8000));
      let connEpoch = 0; let backAt = 0; let wasOff = false; let pingFailed = false;
      const markBack = () => { connEpoch++; backAt = Date.now(); try { driver.resetGone(); } catch { /* nada */ } };
      const pingOk = () => within(room.ping ? room.ping().then(() => true) : Promise.resolve(fb.connected), 3000, false);
      const guard = createCommandGuard({ content, rules: engine.state?.rules || {}, allowMath: (room.meta?.mode || 'classic') !== 'touchdown' });
      // Fin por abandono (decidido por la sala): gana quien no es «loser».
      const applyForfeit = (f) => {
        if (stopped || !f || engine.state.ended) return;
        const iLost = f.loser === fb.uid;
        if (!iLost && f.by !== fb.uid) return;
        engine.end(iLost ? rivalSide : mySide, 'rivalLeft');
        driver.stop();
        if (iLost) rto.onLostByDisconnect?.(f); else rto.onRivalGone?.(f);
        rto.onEnd?.(engine.state.result);
      };
      const claim = async () => {
        if (claiming) return;
        claiming = true;
        const ep = connEpoch;
        try {
          while (!stopped && !engine.state.ended) {
            if (connEpoch !== ep) break;   // he estado sin red: se vuelve a contar desde cero
            if (!fb.connected || Date.now() - backAt < graceMs) { await sleep(1000); continue; }
            if (!(await pingOk())) { pingFailed = true; await sleep(1000); continue; }
            if (stopped || engine.state.ended) break;
            if (pingFailed) { pingFailed = false; markBack(); break; }
            let r = null;
            try { r = await room.claimForfeit(); } catch (e) { log(`abandono: ${e?.message || e}`); r = null; }
            if (stopped || engine.state.ended) break;
            if (r?.committed) { applyForfeit(r.forfeit); break; }
            if (r?.existing) { applyForfeit(r.existing); break; }
            // Denegada: según el servidor el rival sigue ahí. Si la partida ha vuelto a andar, se vuelve a contar.
            if (!driver.waiting) { driver.resetGone(); break; }
            await sleep(2000);
          }
        } finally { claiming = false; }
      };
      const driver = createLockstepDriver({
        engine, transport, mySide, isHost: false,   // [web] si las pantallas se separan, la partida buena la manda el servidor
        cfg: { ...lockstepConfig(content, dev), ...(rto.cfg || {}) },
        now, startAt, initial: rto.initial || null, log, guard,
        onWaiting: (w) => rto.onWaiting?.(w),
        onDesync: (d) => { debug.desyncs++; rto.onDesync?.(d); },
        onResynced: (r) => { debug.resyncs++; rto.onResynced?.(r); },
        onEmote: (c) => rto.onEmote?.(c),
        onEnd: (r) => rto.onEnd?.(r),
        onRivalGone: (g) => { log(`rival sin contestar (${g?.reason}): se reclama la victoria`); claim(); },
      });
      room.watchForfeit(applyForfeit);
      const offConn = fb.onConnected((on) => {
        if (!on) { wasOff = true; return; }
        // [web] si el servidor se paró de golpe, al volver la sala ya no existe: nadie va a contestar nunca
        if (wasOff) yaNoEsta(() => readOnce(fb, room.path('meta'))).then((gone) => { if (gone && !stopped && !engine.state.ended) rto.onRoomLost?.(); });
        if (wasOff) { wasOff = false; pingFailed = false; markBack(); }
      });
      // Sin red mucho rato ya no se da la partida por perdida aquí (si los dos estaban sin red, perderían los dos): al volver,
      // si el rival reclamó la victoria llega su «forfeit» (watchForfeit); si no, la partida sigue.
      const timer = setInterval(() => {
        const st = driver.stats();
        Object.assign(debug, { tick: st.localTick, rivalAck: st.rivalAck, waitingMs: st.waitingMs, delay: st.delay, epoch: st.epoch });
      }, 500);
      runtime = { driver, transport, room, get stopped() { return stopped; }, stop() { stopped = true; clearInterval(timer); try { offConn?.(); } catch { /* nada */ } driver.stop(); transport.close(); } };
      return runtime;
    },

    /**
     * Fin de partida: escribe el resultado propio. Si en la sala hay una victoria por abandono (forfeit), esa manda para
     * los dos. Si no, el invitado espera (hasta 3 s) el del anfitrión y, si no coinciden, adopta el del anfitrión (§6.5).
     * → { winner, reason, agreed }.
     */
    async finishMatch(room, engine, { waitMs = 3000 } = {}) {
      const r = engine.state.result || {};
      let hash = '';
      try { hash = engine.checksum(); } catch { /* nada */ }
      await within(room.writeResult({ winner: r.winner ?? null, reason: r.reason || '', tick: engine.state.tick, hash }), 4000);
      let final = { winner: r.winner ?? null, reason: r.reason || null, agreed: true };
      const forfeit = await within(readOnce(fb, room.path('forfeit')), 4000);
      if (forfeit && (forfeit.loser === room.meta.host || forfeit.loser === room.meta.guest)) {
        const w = forfeit.loser === room.meta.host ? 1 : 0;
        if (w !== final.winner || r.reason !== 'rivalLeft') final = { winner: w, reason: 'rivalLeft', agreed: w === final.winner };
      } else if (!room.isHost) {
        const hostRes = await new Promise((resolve) => {
          let off = null;
          const t = setTimeout(() => { off?.(); resolve(null); }, waitMs);
          off = room.watchResults((all) => { const h = all[room.meta.host]; if (h) { clearTimeout(t); setTimeout(() => off?.(), 0); resolve(h); } });
        });
        if (hostRes) {
          const hw = hostRes.w === -1 ? null : hostRes.w;
          if (hw !== final.winner) final = { winner: hw, reason: hostRes.r || final.reason, agreed: false };
        }
      }
      if (room.isHost) await within(room.setStatus('ended'), 3000);
      runtime?.stop(); runtime = null;
      await within(room.leave(), 3000);
      await within(session.setStatus('lobby'), 3000);
      return final;
    },

    /**
     * Estado de una partida a medias (pantalla «Partida a medias»): 'playing' | 'ended' | 'gone' (no existe o no se puede
     * leer). No toca nada.
     */
    async pendingStatus(code, roomId) {
      const base = `rooms/${code}/${roomId}`;
      const meta = await readOnce(fb, `${base}/meta`).catch((e) => (esNegado(e) ? null : undefined));
      if (meta === undefined) return 'playing';   // [web] sin red no se sabe: se vuelve a mirar
      if (!meta) return 'gone';
      if (meta.status !== 'playing') return 'ended';
      const [forfeit, result] = await Promise.all([readOnce(fb, `${base}/forfeit`).catch(() => null), readOnce(fb, `${base}/result`).catch(() => null)]);
      return forfeit || (result && Object.keys(result).length) ? 'ended' : 'playing';
    },

    /** Reincorporarse a una sala (recarga antes de 20 s). → { room, setup, initial, meta, ended, lost } o null. */
    async rejoin(code, roomId) {
      classCode = classCode || code;
      const meta = await readOnce(fb, `rooms/${code}/${roomId}/meta`).catch(() => null);
      if (!meta || meta.status !== 'playing') return null;
      const room = openRoom(fb, { code, room: roomId, meta });
      const data = await room.load();
      if (!data) return null;
      const ended = !!((data.result && Object.keys(data.result).length) || data.forfeit);
      const lost = !!(data.forfeit && data.forfeit.loser === fb.uid);
      return { room, meta, ended, lost, setup: setupFromRoom(meta, data.players, data.draft || null), initial: rejoinStateFromRoom(data, meta, fb.uid) };
    },

    async leaveClass() { if (presence) { await presence.leave(); presence = null; } classCode = null; },
    async close() {
      runtime?.stop(); runtime = null;
      matchmaker?.stop();
      try { session.stopDuo(); } catch { /* nada */ }
      try { seasonWatch?.off?.(); } catch { /* nada */ } seasonWatch = null;
      if (presence) { try { await presence.leave(); } catch { /* nada */ } presence = null; }
      if (ownFb) await fb.close();
      debug.status = 'closed';
    },
  };

  // Modo 2 vs 2 (design/two_v_two/ARCHITECTURE.md §4.7): métodos NUEVOS de la sesión (equipos, sala de 4, lockstep de 4).
  // Viven en duoSession.js; lo de arriba no cambia.
  Object.defineProperties(session, Object.getOwnPropertyDescriptors(createDuoApi({
    fb, content, v, log, dev, timeScale: o.timeScale || 1, mmCfg, debug, oldTtlMs: DRAFT_OLD_TTL_MS,
    lockstepCfg: () => lockstepConfig(content, dev),
    classCode: () => classCode, me: () => me, presence: () => presence,
    setStatus: (status, mode = null) => session.setStatus(status, mode),
    setRuntime: (rt) => { runtime = rt; }, getRuntime: () => runtime,
  })));

  async function maybeHousekeeping() {
    let last = 0;
    try { last = Number(o.storage?.getItem?.(HOUSEKEEP_KEY) ?? globalThis.localStorage?.getItem(HOUSEKEEP_KEY)) || 0; } catch { /* nada */ }
    if (Date.now() - last < HOUSEKEEP_EVERY_MS) return 0;
    try { (o.storage || globalThis.localStorage)?.setItem(HOUSEKEEP_KEY, String(Date.now())); } catch { /* nada */ }
    return housekeeping(fb, classCode, { hours: online.housekeepingHours ?? 2 });
  }

  return session;
}
