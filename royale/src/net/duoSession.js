// Sesión del modo «2 VS 2» (design/two_v_two/ARCHITECTURE.md §4.7): lo que onlineSession.js añade a la sesión Online para
// formar equipo, buscar rivales, jugar en una sala de CUATRO y terminar. Nada de lo que ya existía cambia: son métodos nuevos.
//
//   await s.probeDuo()                                   → 'ok' | 'rulesOld' | 'offline'
//   const pair = await s.findDuoMate({ onLonely, onCount })     (o s.inviteDuo / s.watchDuoInvites / s.answerDuoInvite)
//   const match = await s.searchDuoRivals(pair, { onCount, onMateGone, onLonely })   → { room, seats, duo, code } | null
//   const room = await s.prepareDuoRoom(match);  await s.publishMe(room, { nick, deck, …, ready: true })
//   const start = await s.startDuoMatch(room);            → { setup, meta, players, startAt, info }
//   const engine = createDuoBattle(content, start.setup);
//   const rt = s.createDuoRuntime(room, { engine, onWaiting, onPeerLeft, onKicked, onEnd });   rt.driver.frame() en cada fotograma
//   const final = await s.finishDuoMatch(room, engine)    → { winner, reason, agreed, seats }
// Solo personas: en ningún sitio de este archivo se crea una IA ni un jugador inventado.
import { readOnce } from './firebaseClient.js';
import { probeDuo as probeDuoRules } from './duoService.js';
import { createDuoSoloMatchmaker, createDuoTeam, duoWaitConfig, duoPair, duoMateInfo, watchDuoCount, inviteDuo as sendInvite, watchDuoInvites as watchInv, answerDuoInvite as answerInv } from './duoMatch.js';
import { createDuoRoom, waitDuoRoomMeta, openDuoRoom, duoRoomMetaProblem, duoSetupFromRoom, duoPlayersInfo, duoSeatUids, DUO_PEERS } from './duoRoom.js';
import { createDuoTransport, rejoinStateFromDuoRoom } from './duoTransport.js';
import { createLockstepDriver } from './lockstep.js';
import { createCommandGuard } from './protocol.js';
import { esNegado, yaNoEsta } from '../../casa/entrar.js';   // [web]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms, fallback = null) => Promise.race([Promise.resolve(p).catch(() => fallback), sleep(ms).then(() => fallback)]);
const coded = (msg, code) => { const e = new Error(msg); e.code = code; return e; };

/**
 * d = { fb, content, v, log, dev, timeScale, mmCfg, lockstepCfg(), oldTtlMs, classCode(), me(), presence(), setStatus(status, mode),
 *       debug, setRuntime(rt), getRuntime() }
 */
export function createDuoApi(d) {
  const { fb, content, v, log } = d;
  const online = content.online || {};
  const wait = duoWaitConfig(content);
  const level = content?.duo?.battle?.level ?? online.level ?? 9;
  const probe = new Map(); const probeAt = new Map();
  let solo = null;       // emparejador de la cola de sueltos
  let team = null;       // equipo formado que busca rivales (createDuoTeam)
  let offCount = null;
  let settle = null;     // resuelve (con null) la búsqueda en curso al cancelar: ninguna promesa se queda colgada
  const settled = () => { const f = settle; settle = null; try { f?.(null); } catch { /* nada */ } };
  const stopCount = () => { try { offCount?.(); } catch { /* nada */ } offCount = null; };
  const needClass = () => { if (!d.classCode() || !d.me()) throw new Error('primero joinClass'); return d.classCode(); };
  const setTv = (tv) => { try { d.presence()?.setDuo?.(tv).catch(() => {}); } catch { /* nada */ } };

  return {
    /** ¿Hay modo 2 vs 2 en el contenido de este juego? */
    get duoEnabled() { return !!content.duo; },
    /**
     * ¿Admite el servidor el 2 vs 2? → 'ok' | 'rulesOld' | 'offline'. 'ok' se recuerda toda la sesión; 'rulesOld', solo un rato
     * (el profe puede pegar las reglas nuevas con el juego abierto); 'offline' no se recuerda. force = preguntar otra vez.
     */
    async probeDuo(code = d.classCode(), { force = false } = {}) {
      if (!code) return 'offline';
      const fresh = probe.get(code) !== 'rulesOld' || Date.now() - (probeAt.get(code) || 0) < d.oldTtlMs;
      if (!force && probe.has(code) && fresh) return probe.get(code);
      const r = await probeDuoRules(fb, code);
      if (r !== 'offline') { probe.set(code, r); probeAt.set(code, Date.now()); }
      if (r === 'ok') { try { d.presence()?.retryDuo?.(); } catch { /* nada */ } }
      return r;
    },
    /** Lo último que dijo la sonda para esa clase (sin preguntar): 'ok' | 'rulesOld' | null. */
    duoSupport(code = d.classCode()) { return probe.get(code) || null; },
    /** 2 vs 2 en la presencia: tv = 0 (lo conozco) | 1 (busco compañero) | 2 (en equipo); td = mis copas 2 vs 2 (opcional). */
    async setPresenceDuo(tv, td = undefined) { const p = d.presence(); if (p?.setDuo) await p.setDuo(tv, td); },

    /**
     * «Buscar compañero»: entra solo en la cola de sueltos. → pareja { duo, cap, mate, mateInfo: { uid, nick, avatar } }.
     * NUNCA empareja con la IA: onLonely() solo avisa (se sigue esperando hasta cancelar). onCount(n) = «Sois n de 4».
     * Si se cancela (cancelDuo) la promesa termina con null.
     */
    findDuoMate({ onLonely = null, onCount = null } = {}) {
      let code;
      try { code = needClass(); } catch (e) { return Promise.reject(e); }
      return new Promise((resolve, reject) => {
        settled(); stopCount(); settle = resolve;
        if (onCount) offCount = watchDuoCount(fb, code, { mine: () => [fb.uid], hasMate: () => false, v }, onCount);
        solo = createDuoSoloMatchmaker(fb, { code, me: d.me(), cfg: { ...d.mmCfg, aiOfferAfterSec: d.dev?.mmAiAfter || wait.lonelyAfterSec },
          onLonely, onError: (e) => log(`cola de 2 vs 2: ${e?.message || e}`),
          onMatched: async (m) => {
            const mm = solo;
            const pair = duoPair(m.host, m.guest, m.room);
            const mateUid = pair.cap === fb.uid ? pair.mate : pair.cap;
            const mateInfo = await duoMateInfo(fb, code, mateUid);
            await mm?.leaveQueue().catch(() => {});
            if (solo === mm) solo = null;
            if (settle === resolve) settle = null;
            resolve({ ...pair, mateInfo });
          } });
        d.setStatus('searching', null).catch(() => {});
        setTv(1);
        solo.search().catch((e) => { stopCount(); solo = null; setTv(0); d.setStatus('lobby').catch(() => {}); reject(e); });
      });
    },

    /**
     * «Jugar con un amigo»: invita a un compañero de la clase. onAnswer({ state: 'accepted', pair } | { state: 'declined' }).
     * mateInfo = { nick, avatar } del invitado (de la lista de la sala). → { cancel(), stop() }
     */
    inviteDuo(toUid, onAnswer, { onError = null, mateInfo = null } = {}) {
      const code = needClass();
      return sendInvite(fb, { code, toUid, me: d.me(), onError,
        onAnswer: (a) => onAnswer?.(a.state === 'accepted' ? { state: 'accepted', pair: { ...a.pair, mateInfo: { uid: toUid, nick: mateInfo?.nick || 'Compañero', avatar: mateInfo?.avatar || null } } } : a) });
    },
    /** Invitaciones recibidas: fn([{ fromUid, nick, avatar, v, at, code }]). Con reglas antiguas la lista está siempre vacía. */
    watchDuoInvites(fn, code = d.classCode()) {
      if (!code) return () => {};
      return watchInv(fb, code, fn, { maxAgeMs: (wait.inviteSec + 90) * 1000 });
    },
    /** Responde a una invitación. invite = la que se vio ({ fromUid, nick, avatar }). → pareja (con mateInfo) | null. */
    async answerDuoInvite(invite, accept, code = d.classCode()) {
      const fromUid = typeof invite === 'string' ? invite : invite?.fromUid;
      const pair = await answerInv(fb, { code, fromUid, accept });
      return pair ? { ...pair, mateInfo: { uid: fromUid, nick: invite?.nick || 'Compañero', avatar: invite?.avatar || null } } : null;
    },

    /**
     * Equipo formado: busca OTRO equipo. → { room, seats: [p0..p3], duo, code } cuando hay cuatro, o null si el compañero se va
     * antes (entonces también se llama a onMateGone(motivo)) o si yo cancelo (cancelDuo). onCount(n) = «Sois n de 4» (2 o 3; 4 al encontrar partida).
     * avoidRoom = sala que acaba de fallar (no llegó a formarse): un emparejamiento viejo con ella no vale.
     */
    searchDuoRivals(pair, { onCount = null, onMateGone = null, onLonely = null, avoidRoom = null } = {}) {
      let code;
      try { code = needClass(); } catch (e) { return Promise.reject(e); }
      return new Promise((resolve, reject) => {
        settled(); stopCount(); settle = resolve;
        const mateUid = pair.cap === fb.uid ? pair.mate : pair.cap;
        if (onCount) offCount = watchDuoCount(fb, code, { mine: () => [fb.uid, mateUid], hasMate: () => true, v }, (n) => { if (team?.state !== 'matched') onCount(Math.max(2, n)); });
        const t = createDuoTeam(fb, { code, pair, me: d.me(), mateInfo: pair.mateInfo || null, cfg: d.mmCfg, avoidRooms: avoidRoom ? [avoidRoom] : [], wait: d.dev?.mmAiAfter ? { ...wait, lonelyAfterSec: d.dev.mmAiAfter } : wait, onLonely,
          onError: (e) => log(`equipo 2 vs 2: ${e?.message || e}`),
          onMatched: (m) => { if (settle === resolve) settle = null; stopCount(); try { onCount?.(4); } catch { /* nada */ } resolve(m); },
          onMateGone: (why) => { stopCount(); if (team === t) team = null; setTv(0); d.setStatus('lobby').catch(() => {}); try { onMateGone?.(why); } catch { /* nada */ } resolve(null); } });
        team = t;
        d.setStatus('searching', null).catch(() => {});
        setTv(2);
        t.start().catch((e) => { stopCount(); if (team === t) team = null; setTv(0); d.setStatus('lobby').catch(() => {}); reject(e); });
      });
    },
    /** «Seguir esperando»: vuelve a contar el aviso de «todavía faltan jugadores». */
    keepWaitingDuo() { solo?.keepWaiting(); team?.keepWaiting(); },
    /** Sale de todo (cola de sueltos, equipo, cola de equipos). Si justo ya había partida o pareja, eso manda: → { matched }. */
    async cancelDuo() {
      let matched = null;
      if (team) { const r = await team.cancel().catch(() => ({ matched: null })); matched = r?.matched || null; if (!matched) team = null; }
      else if (solo) { const r = await solo.cancel().catch(() => ({ matched: null })); if (r?.matched) return { matched: null, paired: true }; solo = null; }
      if (!matched) { stopCount(); setTv(0); settled(); await d.setStatus('lobby').catch(() => {}); }
      return { matched };
    },

    /**
     * Ya había cuatro pero la sala tarda (alguien no llega) y el niño pulsa «Cancelar»: se sale del equipo y de la cola sin
     * esperar más. Nadie pierde copas (la partida no ha empezado).
     */
    async abortDuo() {
      const t = team; team = null;
      await t?.finish().catch(() => {});
      try { solo?.stop(); } catch { /* nada */ }
      solo = null;
      stopCount(); setTv(0); settled();
      await d.setStatus('lobby').catch(() => {});
    },

    /**
     * Prepara la sala de 4. El primer capitán la crea; los otros tres la esperan. Si no aparece: error con code 'room-timeout'
     * (o 'room-failed' si el servidor no dejó crearla: alguien se fue justo antes). La pantalla dice «Un jugador no ha llegado.
     * Volvemos a buscar.» Nadie pierde copas.
     */
    async prepareDuoRoom(match, { arenaId = null, seed = null } = {}) {
      const code = match.code || d.classCode();
      const t = team;
      const fail = async (e) => { await t?.finish().catch(() => {}); if (team === t) team = null; setTv(0); d.setStatus('lobby').catch(() => {}); throw e; };
      let meta;
      if (match.seats[0] === fb.uid) {
        try { meta = await createDuoRoom(fb, { code, match, level, arenaId, v, seed }); } catch (e) { e.code = e.code === 'PERMISSION_DENIED' || /permission|denied/i.test(String(e?.message)) ? 'room-failed' : (e.code || 'room-failed'); return fail(e); }
      } else {
        meta = await waitDuoRoomMeta(fb, code, match.room, (d.mmCfg.roomWaitSec ?? 10) * 1000);
        if (!meta) return fail(coded('room-timeout', 'room-timeout'));
        if (duoRoomMetaProblem(meta, { level, seats: match.seats })) return fail(coded('Sala no válida', 'room-invalid'));
      }
      d.debug.room = match.room;
      await d.setStatus('playing', null).catch(() => {});
      const room = openDuoRoom(fb, { code, room: match.room, meta });
      room.team = t || null;
      return room;
    },

    /**
     * Espera a que LOS CUATRO estén listos (el primer capitán arranca; nunca con menos). → { setup, meta, players, startAt, info }
     * (info = fichas de los cuatro en orden de asiento). Si alguien no llega: error con code 'not-ready' y nadie pierde nada.
     */
    async startDuoMatch(room, { countdownMs = 3000, maxWaitMs = wait.readyWaitSec * 1000 } = {}) {
      const done = async () => { const t = room.team || team; await t?.finish().catch(() => {}); if (team === t) team = null; stopCount(); setTv(0); };
      const waiting = room.waitPlaying(maxWaitMs + (room.isFirst ? 15000 : 8000));
      waiting.catch(() => {});
      try {
        let got;
        if (room.isFirst) {
          const notReady = room.startWhenAllReady({ countdownMs, maxWaitMs }).then((startAt) => { if (startAt != null) return new Promise(() => {}); throw coded('un jugador no ha llegado', 'not-ready'); });
          got = await Promise.race([waiting, notReady]);
        } else got = await waiting;
        await done();
        const { meta, players } = got;
        return { setup: duoSetupFromRoom(meta, players), meta, players, startAt: meta.startAt, info: duoPlayersInfo(meta, players) };
      } catch (e) {
        await done();
        if (e?.code === 'timeout') e.code = 'not-ready';
        await within(room.leave(), 2000);
        d.setStatus('lobby').catch(() => {});
        throw e;
      }
    },

    /**
     * Pone en marcha la red de la partida de 4. o = { engine, startAt?, initial?, cfg?, timeScale?, onWaiting(bool, { seats, uids }),
     * onDesync, onResynced, onPeerLeft({ seat, uid, why, tick }), onKicked({ local? }), onEnd, onEmote(cmd, seat) }.
     * → { driver, transport, room, stop() }.
     * Caída (§4.4): si un jugador no contesta en disconnectSec, este cliente pide su BAJA (duoRooms/…/out). Las reglas solo la
     * aceptan si lleva más de 15 s sin latir y con su último ack: los tres desactivan su asiento en el mismo tick y siguen.
     * Nunca se reclama sin red propia ni en los reconnectGraceMs (8 s) tras volver; volver reinicia la cuenta de 20 s.
     * onNotStarted({ seat, uid }): la baja es de quien nunca llegó a jugar (cuenta atrás): la partida no cuenta para nadie.
     */
    createDuoRuntime(room, rto) {
      const transport = createDuoTransport(fb, room, { onError: (e) => log(`red 2v2: ${e?.message || e}`) });
      room.trackConnection();
      const scale = rto.timeScale || d.timeScale || 1;
      const now = rto.now || (() => fb.serverNow() * scale);
      const startAt = (rto.startAt ?? room.meta.startAt ?? fb.serverNow()) * scale;
      const engine = rto.engine;
      const lsCfg = { ...d.lockstepCfg(), ...(rto.cfg || {}) };
      let stopped = false;
      const claiming = new Set();
      const guard = createCommandGuard({ content, rules: engine.state?.rules || {}, allowMath: true });
      const kicked = (info = {}) => { if (stopped) return; rt.kicked = true; try { rto.onKicked?.(info); } catch (e) { log(`onKicked: ${e?.message || e}`); } };
      // Mi propia conexión (corte de wifi de toda la clase, ARCHITECTURE §4.4): sin red NADIE reclama bajas; al volver, cada uno
      // empieza a contar de cero (resetGone) y espera graceMs a que los demás vuelvan a latir. Si el aviso de «sin red» llega
      // tarde (el SDK tarda en notar el corte), lo descubre el ping: si no lo confirma el servidor, tampoco se reclama.
      const graceMs = Math.max(0, Number(rto.reconnectGraceMs ?? 8000));
      let connEpoch = 0; let backAt = 0; let wasOff = false; let pingFailed = false;
      const markBack = (why) => { connEpoch++; backAt = Date.now(); log(`vuelvo a tener red (${why}): las bajas se vuelven a contar de cero`); try { driver.resetGone(); } catch { /* nada */ } };
      const pingOk = () => within(room.ping ? room.ping().then(() => true) : Promise.resolve(fb.connected), 3000, false);
      const claim = async (peer) => {
        if (claiming.has(peer)) return;
        claiming.add(peer);
        const ep = connEpoch;
        try {
          while (!stopped && !engine.state.ended && driver.peerStatus()[peer] === 'active') {
            if (connEpoch !== ep) break;   // he estado sin red: la cuenta de 20 s vuelve a empezar (resetGone)
            if (!fb.connected || Date.now() - backAt < graceMs) { await sleep(1000); continue; }
            if (!(await pingOk())) { pingFailed = true; await sleep(1000); continue; }
            if (stopped || engine.state.ended) break;
            if (pingFailed) { pingFailed = false; markBack('ping'); break; }
            if (connEpoch !== ep) break;
            let r = null;
            try { r = await room.claimOut(room.seats[peer]); } catch (e) { log(`baja: ${e?.message || e}`); }
            if (stopped || engine.state.ended) break;
            if (r?.out) { applyOut(peer, r.out); break; }
            // Denegada: según el servidor sigue latiendo. Si la partida ha vuelto a andar con él, se vuelve a contar.
            if (!driver.waitingFor.includes(peer)) { driver.resetGone(peer); break; }
            await sleep(2000);
          }
        } finally { claiming.delete(peer); }
      };
      const driver = createLockstepDriver({
        engine, transport, peers: DUO_PEERS, me: room.mySeat, cfg: lsCfg, now, startAt, initial: rto.initial || null, log, guard,
        onWaiting: (w, info) => { const seats = info?.peers || []; rto.onWaiting?.(w, { seats, uids: seats.map((i) => room.seats[i]) }); },
        onDesync: (x) => { d.debug.desyncs++; rto.onDesync?.(x); },
        onResynced: (x) => { d.debug.resyncs++; rto.onResynced?.(x); },
        onEmote: (c, from) => rto.onEmote?.(c, from),
        onEnd: (r) => rto.onEnd?.(r),
        onPeerSilent: (g) => { log(`el asiento ${g.peer} no contesta (${g.reason}): se pide su baja`); claim(g.peer); },
        onPeerLeft: (x) => rto.onPeerLeft?.({ seat: x.peer, uid: room.seats[x.peer], why: x.why, tick: x.tick }),
        onKicked: () => kicked({}),
      });
      const offConn = fb.onConnected((on) => {
        if (!on) { wasOff = true; return; }
        // [web] si el servidor se paró de golpe, al volver la sala ya no existe: nadie va a contestar nunca
        if (wasOff) yaNoEsta(() => readOnce(fb, room.path('meta'))).then((gone) => { if (gone && !stopped && !engine.state.ended) rto.onRoomLost?.(); });
        if (wasOff) { wasOff = false; pingFailed = false; markBack('conexión'); }
      });
      // Baja de alguien que NUNCA llegó a jugar (se fue en la cuenta atrás: su último ack no pasa del primer tick y no envió
      // nada): la partida no ha empezado de verdad (SPEC §6.5). Los tres que quedan reciben la misma baja y deciden lo mismo.
      const firstTicks = Math.max(1, Math.round(Number(lsCfg.inputDelayTicks) || 8));
      let notStarted = false;
      function applyOut(seat, out) {
        if (seat < 0 || stopped) return;
        if (seat !== room.mySeat && rto.onNotStarted && !rto.initial && (Number(out?.n) || 0) === 0 && (Number(out?.t) || 0) < firstTicks && engine.state.tick < firstTicks * 2 + 30) {
          if (notStarted) return;
          notStarted = true;
          try { rto.onNotStarted({ seat, uid: room.seats[seat] }); } catch (e) { log(`onNotStarted: ${e?.message || e}`); }
          return;
        }
        if (notStarted) return;
        driver.peerOut(seat, out);
      }
      room.watchOut((uid, out) => applyOut(room.seatOf(uid), out));
      // Sin red mucho rato ya NO se da la partida por perdida aquí (un corte de la clase entera haría perder a los cuatro): al
      // volver, si los demás me dieron de baja llega out/$yo (watchOut → onKicked); si no, la partida sigue. Si nunca vuelve,
      // la liquida el arranque con la partida pendiente caducada (o el botón de salir).
      const timer = setInterval(() => {
        const st = driver.stats();
        Object.assign(d.debug, { tick: st.localTick, rivalAck: st.rivalAck, waitingMs: st.waitingMs, delay: st.delay, epoch: st.epoch });
      }, 500);
      const rt = { driver, transport, room, duo: true, kicked: false, get stopped() { return stopped; }, stop() { stopped = true; clearInterval(timer); try { offConn?.(); } catch { /* nada */ } driver.stop(); transport.close(); } };
      d.setRuntime(rt);
      return rt;
    },

    /**
     * «Salir de la partida» (2 vs 2): envía el comando de salida y espera un momento a que llegue al servidor. Los otros tres
     * no esperan nada: mi asiento sale en el tick del comando. → true si se envió.
     */
    async leaveDuoMatch(room, rt, { flushMs = 1500 } = {}) {
      let sent = false;
      try { sent = !!rt?.driver?.issue('surrender', {}); } catch { /* nada */ }
      if (sent) await sleep(Math.min(flushMs, 3000));
      rt?.stop();
      if (d.getRuntime() === rt) d.setRuntime(null);
      await within(room.leave(), 2000);
      await within(d.setStatus('lobby'), 2000);
      return sent;
    },

    /**
     * Fin de partida: escribe el resultado propio. Quien no es la autoridad espera (hasta 3 s) el de la autoridad y, si no
     * coincide, adopta el suyo (agreed: false). → { winner, reason, agreed, seats: [null | 'leave' | 'out' ×4] }.
     */
    async finishDuoMatch(room, engine, { waitMs = 3000 } = {}) {
      const r = engine.state.result || {};
      const rt = d.getRuntime();
      let hash = '';
      try { hash = engine.checksum(); } catch { /* nada */ }
      await within(room.writeResult({ winner: r.winner ?? null, reason: r.reason || '', tick: engine.state.tick, hash }), 4000);
      let final = { winner: r.winner ?? null, reason: r.reason || null, agreed: true, seats: Array.isArray(r.seats) ? [...r.seats] : [null, null, null, null] };
      const leftSeats = final.seats;
      const authSeat = [0, 1, 2, 3].find((i) => leftSeats[i] == null) ?? room.mySeat;
      if (authSeat !== room.mySeat) {
        const authUid = room.seats[authSeat];
        const res = await new Promise((resolve) => {
          let off = null;
          const t = setTimeout(() => { try { off?.(); } catch { /* nada */ } resolve(null); }, waitMs);
          off = room.watchResults((all) => { const h = all[authUid]; if (h) { clearTimeout(t); setTimeout(() => { try { off?.(); } catch { /* nada */ } }, 0); resolve(h); } });
        });
        if (res) {
          const hw = res.w === -1 ? null : res.w;
          if (hw !== final.winner) final = { ...final, winner: hw, reason: res.r || final.reason, agreed: false };
        }
      }
      await within(room.setEnded(), 3000);
      rt?.stop(); if (d.getRuntime() === rt) d.setRuntime(null);
      await within(room.leave(), 3000);
      await within(d.setStatus('lobby'), 3000);
      return final;
    },

    /** Estado de un 2 vs 2 a medias (pantalla «Partida a medias»): 'playing' | 'ended' | 'gone'. No toca nada. */
    async duoPendingStatus(code, roomId) {
      const base = `duoRooms/${code}/${roomId}`;
      const meta = await readOnce(fb, `${base}/meta`).catch((e) => (esNegado(e) ? null : undefined));
      if (meta === undefined) return 'playing';   // [web] sin red no se sabe: se vuelve a mirar
      if (!meta) return 'gone';
      if (meta.status !== 'playing') return 'ended';
      const [out, result] = await Promise.all([readOnce(fb, `${base}/out/${fb.uid}`).catch(() => null), readOnce(fb, `${base}/result`).catch(() => null)]);
      return out || (result && Object.keys(result).length) ? 'ended' : 'playing';
    },

    /**
     * Reincorporarse a un 2 vs 2 (recarga antes de 20 s). → { room, meta, setup, initial, info, ended, kicked } o null si la sala
     * ya no está en juego. kicked: ya me dieron de baja (no se vuelve: cuenta como abandono). ended: alguien ya escribió resultado.
     */
    async rejoinDuo(code, roomId) {
      const meta = await readOnce(fb, `duoRooms/${code}/${roomId}/meta`).catch(() => null);
      if (!meta || meta.status !== 'playing' || !duoSeatUids(meta).includes(fb.uid)) return null;
      const room = openDuoRoom(fb, { code, room: roomId, meta });
      const data = await room.load();
      if (!data) return null;
      const ended = !!(data.result && Object.keys(data.result).length);
      const kicked = !!data.out?.[fb.uid];
      return { room, meta, ended, kicked, setup: duoSetupFromRoom(meta, data.players), info: duoPlayersInfo(meta, data.players), initial: rejoinStateFromDuoRoom(data, meta, fb.uid) };
    },

    /** Cierre de la sesión: se para todo lo del 2 vs 2. */
    stopDuo() { settled(); stopCount(); try { solo?.stop(); } catch { /* nada */ } try { team?.stop(); } catch { /* nada */ } solo = null; team = null; },
  };
}
