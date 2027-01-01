// Formación de equipos y cola del modo «2 VS 2» (design/two_v_two/ARCHITECTURE.md §5). Solo personas de la misma clase:
// aquí no hay IA ni jugadores inventados, tampoco para rellenar un hueco. Dos pasos, los dos con el emparejador de siempre
// (createMatchmaker):
//   1) PAREJA  → { duo, cap, mate }  (cap = uid más bajo de los dos; duo = id del dúo)
//        - sueltos:     duoSolo/$code/$uid  (cola de «Buscar compañero»; el match de la cola es el dúo)
//        - invitación:  duoInvites/$code/$to/$from = { nick, avatar?, v, at, state: pending|accepted|declined, room? }
//   2) RIVALES → { room, seats: [p0, p1, p2, p3], duo, code }
//        - el COMPAÑERO (no capitán) escribe duoMates/$code/$yo = { cap, duo, hb } (su consentimiento y su latido) y mira la
//          entrada de su capitán en la cola de equipos;
//        - el CAPITÁN espera a ver ese consentimiento y entra en duoTeams/$code/$yo = { …cola, mate, mn, ma?, duo }.
//      Emparejados dos capitanes a < b: asientos [a, compañero de a, b, compañero de b]; la sala la crea a.
// Las entradas propias (duoTeams / duoMates) se conservan hasta que la partida arranca (finish()): la regla de creación de
// la sala las comprueba y el compañero lee en ellas el emparejamiento.
import { readOnce } from './firebaseClient.js';
import { createMatchmaker } from './matchmaking.js';

export const DUO_WAIT_DEFAULTS = { lonelyAfterSec: 60, readyWaitSec: 45, inviteSec: 30, mateStaleSec: 15, mateHeartbeatSec: 5, mateWaitSec: 10 };
const QUEUE_STALE_MS = 45000;

/** Tiempos de espera del 2 vs 2 (content.duo.wait con valores por defecto). Puro. */
export function duoWaitConfig(content) {
  const w = content?.duo?.wait || {};
  const out = { ...DUO_WAIT_DEFAULTS };
  for (const k of Object.keys(out)) if (Number.isFinite(Number(w[k])) && Number(w[k]) > 0) out[k] = Number(w[k]);
  return out;
}

/** Pareja a partir de dos uids: capitán = el más bajo. Puro. */
export function duoPair(a, b, duo) {
  return { duo, cap: a < b ? a : b, mate: a < b ? b : a };
}

/** Asientos de la sala a partir de las entradas de los dos capitanes ({ uid, mate }): [a, mate(a), b, mate(b)] con a < b. Puro. */
export function duoSeatsOf(x, y) {
  if (!x || !y || typeof x.uid !== 'string' || typeof y.uid !== 'string' || typeof x.mate !== 'string' || typeof y.mate !== 'string') return null;
  const [a, b] = x.uid < y.uid ? [x, y] : [y, x];
  const seats = [a.uid, a.mate, b.uid, b.mate];
  return new Set(seats).size === 4 ? seats : null;
}

/**
 * «Sois N de 4» (SPEC §4): personas reales que buscan 2 vs 2 ahora mismo en la clase. Yo (1) + mi compañero (1 si lo hay) +
 * los demás: entradas frescas de la cola de sueltos + 2 por cada equipo fresco de la cola de equipos. Tope 3 hasta que la
 * partida está hecha (matched ⇒ 4). mine = uids que ya cuento (yo y mi compañero). Puro.
 */
export function duoWaitCount({ solo = null, teams = null, mine = [], hasMate = false, matched = false, now = 0, staleMs = QUEUE_STALE_MS, v = null } = {}) {
  if (matched) return 4;
  const skip = new Set(mine);
  const fresh = (e, uid) => !!e && typeof e === 'object' && e.uid === uid && now - (Number(e.hb) || 0) <= staleMs && (v == null || e.v === v);
  let n = 1 + (hasMate ? 1 : 0);
  for (const [uid, e] of Object.entries(solo || {})) if (!skip.has(uid) && fresh(e, uid) && !e.match) n += 1;
  for (const [uid, e] of Object.entries(teams || {})) if (!skip.has(uid) && !skip.has(e?.mate) && fresh(e, uid) && !e.match) n += 2;
  return Math.max(1, Math.min(3, n));
}

/** Escucha las dos colas y avisa con el recuento: fn(n). → función para dejar de escuchar. */
export function watchDuoCount(fb, code, { mine = () => [], hasMate = () => false, v = null } = {}, fn) {
  const S = fb.sdk;
  let solo = {}; let teams = {}; let last = null;
  const emit = () => {
    const n = duoWaitCount({ solo, teams, mine: mine(), hasMate: hasMate(), now: fb.serverNow(), v });
    if (n !== last) { last = n; try { fn(n); } catch { /* nada */ } }
  };
  const a = S.onValue(fb.ref(`duoSolo/${code}`), (s) => { solo = s.val() || {}; emit(); }, () => {});
  const b = S.onValue(fb.ref(`duoTeams/${code}`), (s) => { teams = s.val() || {}; emit(); }, () => {});
  const t = setInterval(emit, 5000);   // las entradas caducan sin que cambie nada en el servidor
  emit();
  return () => { clearInterval(t); try { a(); } catch { /* nada */ } try { b(); } catch { /* nada */ } };
}

/** Buscador de COMPAÑERO (cola de sueltos). o = { code, me: { nick, avatar, v }, cfg, onMatched(match), onLonely, onError }. */
export function createDuoSoloMatchmaker(fb, o) {
  return createMatchmaker(fb, { ...o, mode: 'classic', queuePath: `duoSolo/${o.code}` });
}

/** Apodo y avatar de un compañero de clase: de su entrada en la cola de sueltos o, si ya no está, de su presencia. */
export async function duoMateInfo(fb, code, uid) {
  const pick = (x) => (x && typeof x.nick === 'string' ? { uid, nick: x.nick, avatar: x.avatar || null } : null);
  const a = pick(await readOnce(fb, `duoSolo/${code}/${uid}`).catch(() => null));
  if (a) return a;
  return pick(await readOnce(fb, `presence/${code}/${uid}`).catch(() => null)) || { uid, nick: 'Compañero', avatar: null };
}

// ------------------------------------------------------------------------------------------------ invitación
/**
 * Invita a un compañero a formar equipo. → { cancel(), stop() }; onAnswer({ state: 'accepted', pair } | { state: 'declined' }).
 * onError(e): el servidor no aceptó la invitación (p. ej. reglas antiguas).
 */
export function inviteDuo(fb, { code, toUid, me, onAnswer, onError = null }) {
  const S = fb.sdk;
  const r = fb.ref(`duoInvites/${code}/${toUid}/${fb.uid}`);
  let done = false;
  const rec = { nick: me.nick, v: me.v, at: fb.serverNow(), state: 'pending' };
  if (me.avatar) rec.avatar = me.avatar;
  S.set(r, rec).catch((e) => { if (done) return; done = true; try { off(); } catch { /* nada */ } try { onError?.(e); } catch { /* nada */ } });
  const off = S.onValue(r, (snap) => {
    const c = snap.val();
    if (done || !c || c.state === 'pending') return;
    done = true; off();
    if (c.state === 'accepted' && typeof c.room === 'string' && c.room) onAnswer?.({ state: 'accepted', pair: duoPair(fb.uid, toUid, c.room) });
    else onAnswer?.({ state: 'declined' });
  }, () => {});
  return {
    async cancel() { done = true; off(); try { await S.remove(r); } catch { /* nada */ } },
    stop() { done = true; off(); },
  };
}

/** Invitaciones recibidas pendientes: fn([{ fromUid, nick, avatar, v, at, code }]). maxAgeMs: las más viejas no se enseñan. */
export function watchDuoInvites(fb, code, fn, { onError = null, maxAgeMs = 0 } = {}) {
  return fb.sdk.onValue(fb.ref(`duoInvites/${code}/${fb.uid}`), (snap) => {
    const val = snap.val() || {};
    const fresh = (c) => !(maxAgeMs > 0) || !(Number(c.at) > 0) || fb.serverNow() - Number(c.at) <= maxAgeMs;
    fn(Object.entries(val).filter(([, c]) => c && c.state === 'pending' && fresh(c)).map(([fromUid, c]) => ({ fromUid, nick: c.nick, avatar: c.avatar || null, v: c.v || '', at: c.at, code })));
  }, (e) => { fn([]); try { onError?.(e); } catch { /* nada */ } });
}

/** Responde a una invitación. Aceptar crea el id del dúo; → pareja { duo, cap, mate } o null. */
export async function answerDuoInvite(fb, { code, fromUid, accept }) {
  const S = fb.sdk;
  const r = fb.ref(`duoInvites/${code}/${fb.uid}/${fromUid}`);
  if (!accept) { await S.update(r, { state: 'declined' }); return null; }
  const duo = S.push(fb.ref(`duoInvites/${code}`)).key;
  await S.update(r, { state: 'accepted', room: duo });
  return duoPair(fb.uid, fromUid, duo);
}

// ------------------------------------------------------------------------------------------------ equipo → rivales
/**
 * Equipo formado que busca rivales. o = { code, pair: { duo, cap, mate }, me: { nick, avatar, v }, mateInfo: { nick, avatar },
 *   cfg (mmCfg), wait (duoWaitConfig), onMatched({ room, seats, duo, code }), onMateGone(motivo), onLonely(), onError(e),
 *   avoidRooms (salas que acaban de fallar: no se vuelve a entrar en ellas) }.
 * El compañero vigila el latido del capitán (su entrada en la cola de equipos) y el capitán el del compañero (duoMates):
 * si cualquiera de los dos cierra el juego, el otro se entera en unos 25 s («X ha salido del equipo»).
 * → { role: 'cap' | 'mate', start(), cancel() → { matched }, keepWaiting(), finish(), stop(), get state, get match }
 *   state: idle | waiting | matched | gone | cancelled.
 * finish() borra las entradas propias: se llama cuando la partida arranca (o al rendirse de esperar la sala).
 */
export function createDuoTeam(fb, o) {
  const S = fb.sdk;
  const code = o.code; const pair = o.pair;
  const wait = { ...DUO_WAIT_DEFAULTS, ...(o.wait || {}) };
  const isCap = pair.cap === fb.uid;
  const mateUid = isCap ? pair.mate : pair.cap;
  const myMatePath = `duoMates/${code}/${fb.uid}`;
  const teamPath = (uid) => `duoTeams/${code}/${uid}`;
  let state = 'idle'; let matched = null; let mm = null;
  const offs = []; const timers = [];
  const clear = () => { for (const off of offs.splice(0)) { try { off(); } catch { /* nada */ } } for (const t of timers.splice(0)) { clearInterval(t); clearTimeout(t); } };
  const err = (e) => { try { o.onError?.(e); } catch { /* nada */ } };

  // Salas que acaban de fallar (room-timeout: su creador no llegó). Una entrada vieja de un capitán que se fue puede conservar
  // ese emparejamiento muerto: no se vuelve a entrar en él.
  const avoid = new Set((Array.isArray(o.avoidRooms) ? o.avoidRooms : [o.avoidRooms]).filter((x) => typeof x === 'string' && x));
  // Latido del capitán en la cola de equipos (el emparejador lo renueva cada heartbeatSec): si deja de latir, se fue.
  const capStaleMs = Math.max(25, 2.5 * (Number(o.cfg?.heartbeatSec) || 10)) * 1000;

  async function resolveMatch(m) {
    if (matched || (state !== 'waiting' && state !== 'matching')) return;
    if (!m?.room || avoid.has(m.room)) return;
    state = 'matching';
    const capA = isCap ? fb.uid : pair.cap;
    const capB = m.host === capA ? m.guest : m.host;
    let other = null;
    for (let i = 0; i < 5 && !other; i++) {
      other = await readOnce(fb, teamPath(capB)).catch(() => null);
      if (!other) await new Promise((r) => setTimeout(r, 300));
    }
    const seats = duoSeatsOf({ uid: capA, mate: isCap ? pair.mate : fb.uid }, other);
    if (!seats || state !== 'matching') { if (state === 'matching') gone('rival'); return; }
    matched = { room: m.room, seats, duo: pair.duo, code };
    state = 'matched';
    clear();
    try { o.onMatched?.(matched); } catch (e) { err(e); }
  }
  function gone(why) {
    if (state === 'gone' || state === 'matched' || state === 'cancelled') return;
    state = 'gone';
    clear();
    try { mm?.stop(); } catch { /* nada */ }
    removeMine().catch(() => {});
    try { o.onMateGone?.(why); } catch (e) { err(e); }
  }
  async function removeMine() {
    try { await S.onDisconnect(fb.ref(myMatePath)).cancel(); } catch { /* nada */ }
    try { await S.remove(fb.ref(isCap ? teamPath(fb.uid) : myMatePath)); } catch { /* nada */ }
  }

  // ---- compañero (no capitán): consiente, late y mira la entrada de su capitán.
  async function startMate() {
    const rec = () => ({ cap: pair.cap, duo: pair.duo, hb: fb.serverNow() });
    await S.onDisconnect(fb.ref(myMatePath)).remove().catch(() => {});
    await S.set(fb.ref(myMatePath), rec());
    timers.push(setInterval(() => { if (state === 'waiting') S.set(fb.ref(myMatePath), rec()).catch(err); }, wait.mateHeartbeatSec * 1000));
    let seen = false; let capHb = 0;
    offs.push(S.onValue(fb.ref(teamPath(pair.cap)), (snap) => {
      const e = snap.val();
      if (state !== 'waiting') return;
      if (e && e.duo === pair.duo && e.mate === fb.uid) {
        if (!seen) capHb = Math.max(Number(e.hb) || 0, fb.serverNow() - capStaleMs / 2);
        else capHb = Math.max(capHb, Number(e.hb) || 0);
        seen = true;
        // Un emparejamiento con el latido del capitán caducado es de un capitán que ya no está (cerró el juego).
        if (e.match?.room && fb.serverNow() - (Number(e.hb) || 0) <= capStaleMs) resolveMatch(e.match);
      } else if (seen) gone('left');   // su entrada ha desaparecido (o ya es de otro dúo) sin partida: el capitán se fue
    }, () => {}));
    // El capitán cerró el juego, recargó o se quedó sin batería: su entrada se queda, pero deja de latir. Se avisa (SPEC §3.3).
    timers.push(setInterval(() => { if (state === 'waiting' && seen && fb.serverNow() - capHb > capStaleMs) gone('left'); }, 2000));
    // El capitán no llega a entrar en la cola de equipos: se fue.
    timers.push(setTimeout(() => { if (state === 'waiting' && !seen) gone('timeout'); }, (wait.mateWaitSec + wait.mateHeartbeatSec) * 1000));
    timers.push(setTimeout(function lonely() { if (state === 'waiting') { try { o.onLonely?.(); } catch { /* nada */ } } }, wait.lonelyAfterSec * 1000));
  }

  // ---- capitán: espera el consentimiento del compañero, entra en la cola de equipos y vigila su latido.
  async function startCap() {
    let consent = false; let lastHb = 0; let entering = false;
    const mateRef = fb.ref(`duoMates/${code}/${mateUid}`);
    const enter = async () => {
      if (entering || state !== 'waiting') return;
      entering = true;
      const extra = { mate: mateUid, mn: String(o.mateInfo?.nick || 'Compañero').slice(0, 12), duo: pair.duo };
      if (extra.mn.length < 2) extra.mn = 'Compañero';
      if (o.mateInfo?.avatar) extra.ma = o.mateInfo.avatar;
      mm = createMatchmaker(fb, { code, mode: 'classic', me: o.me, cfg: { ...(o.cfg || {}), aiOfferAfterSec: wait.lonelyAfterSec }, queuePath: `duoTeams/${code}`, extra,
        accept: (e) => typeof e?.mate === 'string' && typeof e?.duo === 'string' && e.mate !== fb.uid && e.mate !== mateUid && e.uid !== mateUid,
        onMatched: (m) => resolveMatch(m), onLonely: () => { try { o.onLonely?.(); } catch { /* nada */ } }, onError: err });
      try { await mm.search(); } catch (e) { err(e); if (state === 'waiting') gone('error'); }
    };
    offs.push(S.onValue(mateRef, (snap) => {
      const m = snap.val();
      if (state !== 'waiting') return;
      if (m && m.cap === fb.uid && m.duo === pair.duo) { consent = true; lastHb = Number(m.hb) || fb.serverNow(); enter(); }
      else if (consent) leftByMate();
    }, () => {}));
    timers.push(setTimeout(() => { if (state === 'waiting' && !consent) gone('timeout'); }, wait.mateWaitSec * 1000));
    timers.push(setInterval(() => { if (state === 'waiting' && consent && fb.serverNow() - lastHb > wait.mateStaleSec * 1000) leftByMate(); }, 2000));
    async function leftByMate() {
      if (state !== 'waiting') return;
      // Si justo ya había rivales, la partida manda.
      const r = mm ? await mm.cancel().catch(() => ({ matched: null })) : { matched: null };
      if (r?.matched || matched || state !== 'waiting') return;
      gone('left');
    }
  }

  return {
    role: isCap ? 'cap' : 'mate', mateUid, pair,
    get state() { return state; },
    get match() { return matched; },
    async start() {
      if (state !== 'idle') return;
      state = 'waiting';
      try { await (isCap ? startCap() : startMate()); } catch (e) { clear(); state = 'idle'; throw e; }
    },
    keepWaiting() {
      if (state !== 'waiting') return;
      if (mm) mm.keepWaiting();
      else timers.push(setTimeout(() => { if (state === 'waiting') { try { o.onLonely?.(); } catch { /* nada */ } } }, wait.lonelyAfterSec * 1000));
    },
    /** Sale del equipo y de la cola. Si ya había partida, la partida manda: → { matched }. */
    async cancel() {
      if (state === 'matched') return { matched };
      if (state !== 'waiting' && state !== 'matching') return { matched: null };
      if (state === 'matching') { for (let i = 0; i < 20 && state === 'matching'; i++) await new Promise((r) => setTimeout(r, 100)); if (matched) return { matched }; }
      if (isCap) {
        const r = mm ? await mm.cancel().catch(() => ({ matched: null })) : { matched: null };
        if (r?.matched) { for (let i = 0; i < 30 && !matched && state !== 'gone'; i++) await new Promise((res) => setTimeout(res, 100)); if (matched) return { matched }; }
      } else {
        const e = await readOnce(fb, teamPath(pair.cap)).catch(() => null);
        if (e?.match?.room && e.mate === fb.uid) { await resolveMatch(e.match); if (matched) return { matched }; }
      }
      if (matched) return { matched };
      state = 'cancelled'; clear();
      await removeMine();
      return { matched: null };
    },
    /** La partida arranca (o la sala no llegó a formarse): borra las entradas propias de las colas. */
    async finish() { clear(); try { mm?.stop(); } catch { /* nada */ } await removeMine(); },
    stop() { clear(); try { mm?.stop(); } catch { /* nada */ } if (state === 'waiting' || state === 'matching') state = 'cancelled'; },
  };
}
