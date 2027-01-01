// Emparejamiento del modo Online (design/online/ARCHITECTURE.md §5). Una cola por clase y modo:
//   /queue/$code/$mode/$uid   { uid, nick, avatar, v, ts, hb, lock?, match?: { room, host, guest, by } }
// Cada uno escribe SOLO su entrada. Emparejar es reclamar a otro: el que llega empareja con el que más lleva esperando
// (más antiguo que él, misma versión, con latido reciente y libre). Para que nadie acabe en dos parejas:
//   1) transacción en MI entrada: lock = <rival> (mientras tanto nadie puede reclamarme: las reglas lo impiden);
//   2) transacción en la entrada del rival: si sigue libre (sin match ni lock), match = { room, host, guest, by: yo };
//   3) si salió bien, escribo el mismo match en la mía (y quito el lock); si no, quito el lock y pruebo otra vez.
// Las reglas solo dejan tocar la entrada de otro para poner un match en el que estén él y quien escribe, sin cambiar
// nada más, o para borrarla si lleva más de 45 s sin latido. host = uid más bajo (bando 0). El anfitrión crea la sala.
// También: reto directo a un compañero (/challenges/$code/$to/$from).
import { readOnce } from './firebaseClient.js';

export const ONLINE_QUEUE_MODES = ['classic', 'touchdown'];

const before = (a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0) || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0);

/**
 * Paso puro del emparejamiento (se prueba sin Firebase): a quién reclamar y qué entradas viejas borrar.
 * q = cola leída, me = { uid, v, ts }. → { partner: entrada | null, stale: [uid] }.
 * Solo se reclama a quien llegó ANTES (así dos que llegan a la vez no se bloquean el uno al otro).
 * accept(entrada) (opcional): filtro extra (la cola de guerra solo acepta a jugadores de OTRO clan). Sin él, como siempre.
 */
export function pickPartner(q, me, { now, staleMs, accept = null }) {
  const stale = []; const free = [];
  for (const [uid, e] of Object.entries(q || {})) {
    if (uid === me.uid || !e || typeof e !== 'object') continue;
    const fresh = now - (Number(e.hb) || 0) <= staleMs;
    // Sin latido: se borra. Con emparejamiento se espera el doble (por si la sala se está creando): un emparejamiento MUERTO
    // (quien lo tenía se fue sin llegar a la sala) no puede quedarse en la cola para siempre.
    if (!fresh) { if (!e.match || now - (Number(e.hb) || 0) > 2 * staleMs) stale.push(uid); continue; }
    if (e.match || e.lock || e.v !== me.v || e.uid !== uid) continue;
    if (accept && !accept(e)) continue;
    if (before(e, { uid: me.uid, ts: me.ts }) < 0) free.push(e);
  }
  free.sort(before);
  return { partner: free[0] || null, stale };
}

/** El emparejamiento que se escribe en las dos entradas. */
export function makeMatch(a, b, by, room) {
  return { room, host: a < b ? a : b, guest: a < b ? b : a, by };
}

/**
 * Buscador de rival. o = { code, mode, me: { nick, avatar, v }, cfg: { heartbeatSec, staleSec, aiOfferAfterSec },
 *   onMatched(match), onLonely(), onError(err) }. Devuelve { search(), cancel(), keepWaiting(), stop(), get state }.
 * Opcionales (cola de guerra, createWarMatchmaker): queuePath (otra cola; por defecto queue/$code/$mode), extra (campos que
 * se añaden a mi entrada) y accept(entrada) (a quién se puede reclamar). Sin ellos el comportamiento es el de siempre.
 * onQueue(cola) (opcional): aviso con cada cambio de la cola (el desafío de evento lo usa para explicar por qué se espera).
 */
export function createMatchmaker(fb, o) {
  const S = fb.sdk;
  const cfg = { heartbeatSec: 10, staleSec: 45, aiOfferAfterSec: 60, ...(o.cfg || {}) };
  if (!o.queuePath && !ONLINE_QUEUE_MODES.includes(o.mode)) throw new Error(`modo no válido ${o.mode}`);
  const qPath = o.queuePath || `queue/${o.code}/${o.mode}`;
  const accept = typeof o.accept === 'function' ? o.accept : null;
  const extraFields = o.extra && typeof o.extra === 'object' ? o.extra : null;
  const myPath = `${qPath}/${fb.uid}`;
  let state = 'idle';   // idle | searching | matched | cancelled
  let hbTimer = null; let lonelyTimer = null; let offWatch = null; let offQueue = null; let matched = null;
  let myTs = null; let lastQueue = null;
  let busy = null; let again = false;

  const me = { uid: fb.uid, nick: o.me.nick, avatar: o.me.avatar || null, v: o.me.v };
  const newRoomId = () => S.push(fb.ref(`rooms/${o.code}`)).key;
  const entry = (extra = {}) => {
    const e = { uid: me.uid, nick: me.nick, v: me.v, ts: myTs, hb: fb.serverNow(), ...(extraFields || {}), ...extra };
    if (me.avatar) e.avatar = me.avatar;
    return e;
  };

  /**
   * Entra (o vuelve) en la cola con su entrada propia. Si ya tenía emparejamiento RECIENTE, lo respeta. Uno CADUCADO (mi
   * latido es más viejo que staleSec: me fui a medias y el rival ya se rindió de esperar la sala) se tira y se entra de nuevo;
   * si no, «Buscar rival» devolvería siempre esa sala muerta.
   */
  async function enterQueue() {
    const res = await S.runTransaction(fb.ref(myPath), (cur) => {
      const dead = !!(cur && cur.match) && fb.serverNow() - (Number(cur.hb) || 0) > cfg.staleSec * 1000;
      if (cur && cur.match && !dead) return undefined;   // ya emparejado: no se toca
      myTs = (dead ? 0 : Number(cur?.ts)) || myTs || fb.serverNow();
      return entry();
    }, { applyLocally: false });
    const v = res.snapshot.val();
    if (v?.match) { gotMatch(v.match); return; }
    if (v?.ts) myTs = v.ts;
  }

  /** Intenta reclamar al que más lleva esperando. Devuelve true si hay pareja. */
  async function tryPair() {
    if (state !== 'searching' || matched) return false;
    const q = lastQueue || (await readOnce(fb, qPath)) || {};
    const { partner, stale } = pickPartner(q, { uid: me.uid, v: me.v, ts: myTs }, { now: fb.serverNow(), staleMs: cfg.staleSec * 1000, accept });
    for (const uid of stale) { S.remove(fb.ref(`${qPath}/${uid}`)).catch(() => {}); }
    if (!partner || state !== 'searching') return false;
    // 1) Me bloqueo (nadie me reclama mientras pruebo).
    const lockRes = await S.runTransaction(fb.ref(myPath), (cur) => {
      if (!cur || cur.match || cur.lock) return undefined;
      return { ...cur, lock: partner.uid };
    }, { applyLocally: false }).catch(() => null);
    const mine = lockRes?.snapshot?.val();
    if (mine?.match) { gotMatch(mine.match); return true; }
    if (!lockRes?.committed) return false;
    // 2) Reclamo al rival.
    const m = makeMatch(me.uid, partner.uid, me.uid, newRoomId());
    const staleMs = cfg.staleSec * 1000;
    let claimed = false;
    if (state === 'searching') {
      const res = await S.runTransaction(fb.ref(`${qPath}/${partner.uid}`), (cur) => {
        if (!cur || cur.match || cur.lock || cur.v !== me.v || fb.serverNow() - (Number(cur.hb) || 0) > staleMs) return undefined;
        if (accept && !accept(cur)) return undefined;
        return { ...cur, match: m };
      }, { applyLocally: false }).catch(() => null);
      claimed = !!(res?.committed && res.snapshot.val()?.match?.room === m.room);
    }
    // 3) Mi entrada: con el emparejamiento (y sin lock) o solo sin lock.
    if (claimed) {
      await S.set(fb.ref(myPath), entry({ match: m })).catch((e) => o.onError?.(e));
      gotMatch(m);
      return true;
    }
    await S.runTransaction(fb.ref(myPath), (cur) => {
      if (!cur) return undefined;
      const { lock, ...rest } = cur; void lock;
      return rest;
    }, { applyLocally: false }).catch(() => {});
    return false;
  }

  /** Reintentos ordenados: uno cada vez; si la cola cambia mientras tanto, otro al terminar. */
  function schedulePair() {
    if (state !== 'searching' || matched) return;
    if (busy) { again = true; return; }
    busy = (async () => {
      try {
        do {
          again = false;
          await new Promise((r) => setTimeout(r, 20 + Math.floor(Math.random() * 120)));
          if (await tryPair()) break;
        } while (again && state === 'searching' && !matched);
      } catch (e) { o.onError?.(e); }
      finally { busy = null; }
    })();
  }

  function gotMatch(m) {
    if (state !== 'searching' || matched) return;
    matched = m; state = 'matched';
    clear();
    o.onMatched?.(m);
  }
  function clear() {
    if (hbTimer) clearInterval(hbTimer); hbTimer = null;
    if (lonelyTimer) clearTimeout(lonelyTimer); lonelyTimer = null;
    offWatch?.(); offWatch = null;
    offQueue?.(); offQueue = null;
  }
  function armLonely() {
    if (lonelyTimer) clearTimeout(lonelyTimer);
    lonelyTimer = setTimeout(() => { if (state === 'searching') o.onLonely?.(); }, cfg.aiOfferAfterSec * 1000);
  }

  return {
    get state() { return state; },
    get match() { return matched; },
    async search() {
      if (state === 'searching') return;
      state = 'searching'; matched = null; myTs = null; lastQueue = null;
      // Lo que hubiera en mi entrada ANTES de entrar lo decide enterQueue (respeta un emparejamiento reciente y tira uno
      // caducado): la escucha solo cuenta desde que he entrado.
      let entered = false;
      offWatch = S.onValue(fb.ref(`${myPath}/match`), (snap) => { const m = snap.val(); if (entered && m && m.room) gotMatch(m); });
      try { await enterQueue(); entered = true; } catch (e) { state = 'idle'; clear(); o.onError?.(e); throw e; }
      if (state !== 'searching') return;
      // Cada cambio de la cola (alguien entra, sale o se libera) es una ocasión de emparejar.
      offQueue = S.onValue(fb.ref(qPath), (snap) => { lastQueue = snap.val() || {}; try { o.onQueue?.(lastQueue); } catch { /* nada */ } schedulePair(); }, () => {});
      // Latido: hb propio (los demás borran a quien deja de latir). Si me han borrado, vuelvo a entrar.
      hbTimer = setInterval(async () => {
        if (state !== 'searching') return;
        try {
          const cur = await readOnce(fb, myPath);
          if (!cur) await enterQueue();
          else if (cur.match) gotMatch(cur.match);
          else await S.set(fb.ref(`${myPath}/hb`), fb.serverNow());
        } catch (e) { o.onError?.(e); }
      }, cfg.heartbeatSec * 1000);
      armLonely();
    },
    /** «Seguir esperando»: vuelve a contar los 60 s. */
    keepWaiting() { if (state === 'searching') armLonely(); },
    /** Sale de la cola. Si ya había rival, la partida sigue: devuelve { matched }. */
    async cancel() {
      if (state !== 'searching') return { matched: matched || null };
      if (busy) { try { await busy; } catch { /* nada */ } }
      if (matched) return { matched };
      let got = null;
      const res = await S.runTransaction(fb.ref(myPath), (cur) => {
        if (cur && cur.match) { got = cur.match; return cur; }
        return null;
      }, { applyLocally: false });
      if (got || res.snapshot.val()?.match) { const m = got || res.snapshot.val().match; gotMatch(m); return { matched: m }; }
      state = 'cancelled'; clear();
      return { matched: null };
    },
    /** Tras entrar en la sala: borra la entrada propia de la cola. */
    async leaveQueue() { clear(); try { await S.remove(fb.ref(myPath)); } catch { /* nada */ } },
    /** El invitado no vio la sala a tiempo: quita el emparejamiento y vuelve a buscar. */
    async requeue() {
      clear(); matched = null; state = 'idle';
      try { await S.remove(fb.ref(myPath)); } catch { /* nada */ }
      return this.search();
    },
    stop() { clear(); state = 'cancelled'; },
  };
}

// ------------------------------------------------------------------------------------------------ cola de Elección
// Elección (design/draft/ARCHITECTURE.md §4): cola aparte /draftQueue/$code/$mode/$uid, igual que la de siempre. Solo empareja
// con quien busca Elección en ESE modo. Nunca hay IA.

/** Buscador de partida de Elección. o = { code, mode, me: { nick, avatar, v }, cfg, onMatched, onLonely, onError }. */
export function createDraftMatchmaker(fb, o) {
  if (!ONLINE_QUEUE_MODES.includes(o.mode)) throw new Error(`modo no válido ${o.mode}`);
  return createMatchmaker(fb, { ...o, queuePath: `draftQueue/${o.code}/${o.mode}` });
}

// ------------------------------------------------------------------------------------------------ cola de liga
// Competitivo Online (design/competitive_online/ARCHITECTURE.md §6): cola aparte /leagueQueue/$code/classic/$uid, igual que la
// de siempre. Solo empareja con quien busca Competitivo (un cliente antiguo no conoce esta cola). Nunca hay IA.

/** Buscador de partida POR LIGA. o = { code, me: { nick, avatar, v }, cfg, onMatched, onLonely, onError }. */
export function createLeagueMatchmaker(fb, o) {
  return createMatchmaker(fb, { ...o, mode: 'classic', queuePath: `leagueQueue/${o.code}/classic` });
}

// ------------------------------------------------------------------------------------------------ cola de guerra
// Guerras de clanes (design/clan_wars/ARCHITECTURE.md §5.1): cola aparte /warQueue/$code/$uid con { ..., cid, wk }. Solo se
// empareja con jugadores de OTRO clan y de la misma semana (lo filtra el cliente y lo imponen las reglas). Nunca hay IA.

/** Filtro de la cola de guerra: otro clan, misma semana. me = { cid, wk }. Puro. */
export const warAccept = (me) => (e) => !!e && typeof e.cid === 'string' && !!e.cid && e.cid !== me.cid && e.wk === me.wk;

/** Buscador de batalla de guerra. o = { code, me: { nick, avatar, v }, cid, wk, cfg, onMatched, onLonely, onError }. */
export function createWarMatchmaker(fb, o) {
  return createMatchmaker(fb, { ...o, mode: 'classic', queuePath: `warQueue/${o.code}`, extra: { cid: o.cid, wk: o.wk }, accept: warAccept({ cid: o.cid, wk: o.wk }) });
}

// ------------------------------------------------------------------------------------------------ cola del desafío de evento
// Desafío online de los eventos (design/events_2/ARCHITECTURE.md §5): una cola por clase y por desafío
// /eventQueue/$code/$key/$uid con { ..., ch: $key, prev?: <uid de mi rival anterior> }. Solo se empareja con quien está en el
// MISMO desafío y nunca dos veces seguidas con el mismo rival (lo filtra el cliente y lo imponen las reglas). Nunca hay IA.

/** Filtro de la cola del desafío: mismo desafío y no el rival anterior (en los dos sentidos). me = { uid, key, prev }. Puro. */
export const challengeAccept = (me) => (e) => !!e && e.ch === me.key && e.uid !== me.uid && (!me.prev || e.uid !== me.prev) && (!e.prev || e.prev !== me.uid);

/**
 * ¿Se espera solo porque el único que busca es el rival anterior? (para el texto «No puedes jugar dos veces seguidas…»).
 * q = cola leída, me = { uid, key, prev, v }. Puro.
 */
export function onlyPreviousOpponent(q, me, { now, staleMs }) {
  const others = Object.entries(q || {}).filter(([uid, e]) => uid !== me.uid && e && typeof e === 'object' && e.uid === uid
    && now - (Number(e.hb) || 0) <= staleMs && e.ch === me.key && (me.v == null || e.v === me.v));
  return others.length > 0 && others.every(([, e]) => !challengeAccept(me)(e));
}

/**
 * Buscador de rival del desafío. o = { code, key, prev, me: { nick, avatar, v }, cfg, onMatched, onLonely, onBlocked(bool),
 * onError }. onBlocked(true) = solo está el rival anterior (se sigue esperando).
 */
export function createEventChallengeMatchmaker(fb, o) {
  const prev = typeof o.prev === 'string' && o.prev ? o.prev : null;
  const meF = { uid: fb.uid, key: o.key, prev, v: o.me?.v };
  let blocked = false;
  const staleMs = ((o.cfg?.staleSec) ?? 45) * 1000;
  return createMatchmaker(fb, { ...o, mode: 'classic', queuePath: `eventQueue/${o.code}/${o.key}`, extra: { ch: o.key, ...(prev ? { prev } : {}) }, accept: challengeAccept(meF),
    onQueue: (q) => { const b = onlyPreviousOpponent(q, meF, { now: fb.serverNow(), staleMs }); if (b !== blocked) { blocked = b; o.onBlocked?.(b); } } });
}

// ------------------------------------------------------------------------------------------------ reto directo
// /challenges/$code/$to/$from = { nick, avatar, mode, v, at, state, room, friendly?, draft? }. draft = reto de ELECCIÓN (siempre
// con friendly; con reglas antiguas el servidor lo rechaza y se avisa con onError). friendly = partida Amistosa (sin
// trofeos): la elige quien reta y las reglas impiden que quien responde la cambie. $code es la clase de QUIEN RECIBE el reto
// (en la sala de la clase, la de los dos; desde el clan, la del compañero, que puede ser de otra clase).
// COMPETITIVO ONLINE: el reto va en OTRO nodo, /leagueChallenges/$code/$to/$from = { nick, avatar, mode: 'classic', v, at,
// state, room, k } con k = 1 (por liga) o 2 (amistosa de Competitivo). Un cliente antiguo no escucha ese nodo, así que nunca
// puede aceptarlo como si fuera un reto normal. En el código, `league` = 0 (reto de siempre) | 1 | 2.

/** Tipo de reto de Competitivo válido (1 | 2) o 0. Puro. */
export const leagueKindOf = (k) => (k === 1 || k === 2 ? k : 0);
const challengeNode = (league) => (league ? 'leagueChallenges' : 'challenges');

/**
 * Reta a un compañero. Devuelve { cancel(), stop() }; onAnswer({ state: 'accepted'|'declined', match? }).
 * draft = reto de Elección (siempre amistoso). onError(e): el servidor no aceptó el reto (p. ej. reglas antiguas).
 * league = 1 (por liga) | 2 (amistosa de Competitivo): reto de Competitivo, siempre clásico, sin friendly ni draft.
 */
export function challenge(fb, { code, toUid, mode, me, onAnswer, friendly = false, draft = false, league = 0, onError = null }) {
  const S = fb.sdk;
  league = leagueKindOf(league);
  if (league) { mode = 'classic'; friendly = false; draft = false; }
  const r = fb.ref(`${challengeNode(league)}/${code}/${toUid}/${fb.uid}`);
  let done = false;
  const rec = { nick: me.nick, avatar: me.avatar || null, mode, v: me.v, at: fb.serverNow(), state: 'pending', room: null };
  if (draft) friendly = true;
  if (friendly) rec.friendly = true;
  if (draft) rec.draft = true;
  if (league) rec.k = league;
  S.set(r, rec).catch((e) => { if (done) return; try { onError?.(e); } catch { /* nada */ } });
  const off = S.onValue(r, (snap) => {
    const c = snap.val();
    if (done || !c || c.state === 'pending') return;
    done = true; off();
    if (c.state === 'accepted' && c.room) {
      const host = fb.uid < toUid ? fb.uid : toUid; const guest = fb.uid < toUid ? toUid : fb.uid;
      // El tipo de partida es el que ELEGÍ yo (no el que diga la respuesta): la sala tiene que coincidir.
      onAnswer?.({ state: 'accepted', match: { room: c.room, host, guest, by: toUid, mode, code, friendly: !!friendly, ...(draft ? { draft: true } : {}), ...(league ? { league } : {}) } });
    } else onAnswer?.({ state: 'declined' });
  });
  return {
    async cancel() { done = true; off(); try { await S.remove(r); } catch { /* nada */ } },
    stop() { done = true; off(); },
  };
}

/**
 * Retos recibidos pendientes: fn([{ fromUid, nick, avatar, mode, v, at, friendly, draft, code }]).
 * node = 'leagueChallenges': los retos de Competitivo (cada uno con league: 1 | 2; los que no traen un k válido se ignoran).
 */
export function watchChallenges(fb, code, fn, { node = 'challenges', onError = null, maxAgeMs = 0 } = {}) {
  const lg = node === 'leagueChallenges';
  return fb.sdk.onValue(fb.ref(`${lg ? 'leagueChallenges' : 'challenges'}/${code}/${fb.uid}`), (snap) => {
    const val = snap.val() || {};
    // maxAgeMs > 0: un reto pendiente más viejo que eso ya no se enseña (quien retó se fue sin retirarlo).
    const fresh = (c) => !(maxAgeMs > 0) || !(Number(c.at) > 0) || fb.serverNow() - Number(c.at) <= maxAgeMs;
    const list = Object.entries(val).filter(([, c]) => c && c.state === 'pending' && (!lg || leagueKindOf(c.k)) && fresh(c));
    fn(list.map(([fromUid, c]) => (lg ? { fromUid, ...c, mode: 'classic', friendly: false, draft: false, league: leagueKindOf(c.k), code }
      : { fromUid, ...c, friendly: c.friendly === true, draft: c.draft === true, code })));
  }, (e) => { fn([]); try { onError?.(e); } catch { /* nada */ } });
}

/**
 * Responde a un reto. Aceptar crea el id de sala; devuelve el match ({ room, host, guest, mode, code, friendly }) o null.
 * friendly / draft = los del reto que se vio (la ventana se lo dijo al niño); la sala se crea con esos mismos valores.
 * league = 1 | 2: reto de Competitivo (nodo leagueChallenges); el match devuelto lleva league.
 */
export async function answerChallenge(fb, { code, fromUid, accept, mode, friendly = false, draft = false, league = 0 }) {
  const S = fb.sdk;
  league = leagueKindOf(league);
  if (league) { mode = 'classic'; friendly = false; draft = false; }
  const r = fb.ref(`${challengeNode(league)}/${code}/${fb.uid}/${fromUid}`);
  if (!accept) { await S.update(r, { state: 'declined' }); return null; }
  const room = S.push(fb.ref(`rooms/${code}`)).key;
  await S.update(r, { state: 'accepted', room });
  const host = fb.uid < fromUid ? fb.uid : fromUid; const guest = fb.uid < fromUid ? fromUid : fb.uid;
  return { room, host, guest, by: fb.uid, mode, code, friendly: !!friendly || !!draft, ...(draft ? { draft: true } : {}), ...(league ? { league } : {}) };
}
