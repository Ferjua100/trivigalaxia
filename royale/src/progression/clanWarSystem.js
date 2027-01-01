// ctx.clanWar — Guerras de clanes (design/clan_wars/SPEC.md y ARCHITECTURE.md §5, §7 y §9): lo que usan las pantallas.
// La lógica pura está en src/net/clanWarLogic.js, la red en src/net/clanWarService.js (session.clanWar) y el guardado en
// src/progression/clanWar.js; aquí se juntan. Las funciones con red reciben la SESIÓN Online ya conectada (la de
// connectClans / connectOnline): este módulo no abre conexiones ni toca el DOM.
//
//  Sin conexión (mazos de guerra, se guardan al momento):
//    decks() · setCard(deck, slot, cardId) · removeCard(deck, slot) · clearDeck(deck) · autoFill() · cardDeck(cardId) ·
//    deckProblems() · dailyBattles() · deckStates(record?) · battleEntry(deck) → { deck, lv, tl, towerTroopId }
//  Con sesión:
//    load(session, { code, cid })            → modelo de la pestaña «Guerra» (nunca lanza: status 'ok'|'rules'|'offline'|…)
//    enrolBackground(session, { code, cid }) → alta silenciosa (segundo plano del clan) + liquida la batalla pendiente
//    search(session, { code, cid, deck, onLonely }) → emparejamiento de guerra (otro clan; nunca la IA) · cancelSearch(session)
//    battleStarted(session, room, { deck })  → al empezar la partida: guarda la pendiente y gasta el mazo en el servidor
//    recordResult(session, room, final)      → al terminar: puntos de guerra (una vez) → { outcome, left, points, saved, text }
//    settle(session)                         → batalla que se quedó sin puntuar (juego cerrado, sin red)
//    standings(session, code, wk?) · lastWeekResult(session, { code }) · markResultSeen(wk)
//    chests(session, { code }) → cofres de guerra por recoger · claim(wk, rank) → { ok, reward, granted }
//    wins(session, code, cid) → «Guerras ganadas»
//  LIGAS (design/war_leagues): el modelo de load() trae league (mi clan: { points, league, rules }) y cada clan de standings su
//    league; leagues() → las 12 ligas; leaguesOf(session, cids, { code }) → { cid: { points, league } } (lista de clanes);
//    promotion(cid, league) → ¿celebrar la subida? (una vez por liga y dispositivo); los cofres llevan el extra de oro de la liga.
// Eventos: clanWar:decks · clanWar:started { room, deck } · clanWar:scored { outcome, points, saved } · clanWar:claimed { wk, rank, reward }.
import {
  warConfig, warPhase, countdownText, normalizeWarDecks, warDeckProblems, setWarDeckCard, removeWarDeckCard, autoFillWarDecks, warDeckOf,
  dailyBattleCount, deckStates, battlesToday, usedDecksOf, isCompleteDeck, warBattleLevels, warOutcome, warPoints, searchState, claimState,
  claimOpensAt, warWins, WAR_MESSAGES, WAR_DECKS,
} from '../net/clanWarLogic.js';
import { weekOf, dayOf } from '../net/clanLogic.js';
import { loadOnlineConfig } from '../net/onlineConfig.js';
import { createClanWarBridge } from './clanWar.js';
import { leagueList, leagueFor, leagueChestReward, promotionCheck } from '../net/clanLeagueLogic.js';

const START_RETRY_MS = 5000;
const START_WINDOW_MS = 10 * 60 * 1000;

export function createClanWar(ctx, o = {}) {
  const content = () => ctx.content || {};
  const cfg = () => warConfig(content());
  const bridge = createClanWarBridge(ctx);
  const emit = (e, p) => { try { ctx.bus?.emit?.(e, p); } catch { /* nada */ } };
  const save = () => ctx.store.get() || {};
  const cardsById = () => content().cardsById || {};
  const isOwned = (id) => (ctx.cards?.isOwned ? ctx.cards.isOwned(id) : !!save().cards?.[id]);
  const levelOf = (id) => Number(save().cards?.[id]?.level) || 1;
  const ownedDefs = () => (content().cards || []).filter((c) => !c.token && isOwned(c.id));
  // ?warEveryDay=1 (solo con ?emulator=): todos los días son de batalla, para que las pruebas pasen también en fin de semana.
  let everyDay = o.everyDay;
  const isEveryDay = () => {
    if (everyDay == null) { try { everyDay = !!loadOnlineConfig(content()).dev?.warEveryDay; } catch { everyDay = false; } }
    return !!everyDay;
  };
  /** Hora del SERVIDOR: la de la sesión si hay; si no, la última diferencia conocida (ctx.onlineRoad). */
  function now(session = null) {
    const t = Number(session?.fb?.uid ? session.fb.serverNow() : NaN);
    if (Number.isFinite(t) && t > 0) { try { ctx.onlineRoad?.syncClock?.(t); } catch { /* nada */ } return t; }
    try { const n = Number(ctx.onlineRoad?.serverNow?.()); if (Number.isFinite(n) && n > 0) return n; } catch { /* nada */ }
    return Date.now();
  }
  const phase = (session = null) => warPhase(now(session), { everyDay: isEveryDay() });

  // ---------------------------------------------------------------- mazos de guerra (sin conexión)
  /** Los 4 mazos tal como se usarán: sin cartas que ya no existan o no se tengan, sin repetidas. No guarda. */
  const decks = () => normalizeWarDecks(bridge.getDecks(), { cardsById: cardsById(), isOwned });
  function writeDecks(next) {
    const clean = normalizeWarDecks(next, { cardsById: cardsById(), isOwned });
    bridge.setDecks(clean);
    emit('clanWar:decks', { decks: clean });
    return clean;
  }
  /** Mazos gastados hoy según la copia local (sin conexión). → registro mínimo { d, db, dk } para deckStates. */
  function localRecord(t = now()) {
    const d = bridge.get().day;
    if (d.day !== dayOf(t)) return null;
    return { d: d.day, db: d.used.length, dk: Object.fromEntries(d.used.map((i) => [i, true])) };
  }
  function rememberDay(record, t) {
    if (!record) return;
    const today = dayOf(t);
    const used = Number(record.d) === today ? Object.keys(usedDecksOf(record.dk)).map(Number) : [];
    const cur = bridge.get().day;
    if (cur.day !== today || cur.used.join() !== used.join()) { bridge.setDay(today, used); try { ctx.store.saveNow?.(); } catch { /* nada */ } }
  }
  /**
   * Mazos GASTADOS hoy (copia local del registro del servidor): no se pueden cambiar hasta mañana. Si se pudieran, bastaría
   * pasar sus cartas a un mazo sin usar para jugarlas otra vez el mismo día.
   */
  function spentDecks(t = now()) {
    const d = bridge.get().day;
    return new Set(d.day === dayOf(t) ? d.used : []);
  }
  const deckLocked = (deck) => spentDecks().has(deck);
  /** ¿La carta está en un mazo gastado hoy? (no se puede mover a otro mazo hasta mañana) */
  const cardLocked = (cardId) => { const w = warDeckOf(decks(), cardId); return w >= 0 && spentDecks().has(w); };
  function setCard(deck, slot, cardId) {
    const def = cardsById()[cardId];
    if (!def || def.token || !isOwned(cardId) || deckLocked(deck) || cardLocked(cardId)) return decks();
    return writeDecks(setWarDeckCard(decks(), deck, slot, cardId));
  }
  const removeCard = (deck, slot) => (deckLocked(deck) ? decks() : writeDecks(removeWarDeckCard(decks(), deck, slot)));
  const clearDeck = (deck) => (deckLocked(deck) ? decks() : writeDecks(decks().map((d, i) => (i === deck ? [] : d))));
  const autoFill = () => writeDecks(autoFillWarDecks(ownedDefs(), { levelOf, keep: decks(), locked: spentDecks() }));

  /** Lo que el jugador publica en la sala para jugar con el mazo `deck`: sus cartas y sus niveles REALES. null si está incompleto. */
  function battleEntry(deck) {
    const d = decks()[deck];
    if (!isCompleteDeck(d)) return null;
    return { deck: [...d], ...warBattleLevels(save(), content(), d, ctx.towerTroops || null) };
  }

  // ---------------------------------------------------------------- red
  const svc = (session) => session?.clanWar || null;
  const metaOf = (standings, cid) => standings.find((c) => c.cid === cid) || null;

  /**
   * Modelo de la pestaña «⚔️ Guerra» del clan cid en la clase code. Nunca lanza.
   * → { status: 'ok'|'rules'|'offline'|'noClan'|'noPlayer', text, now, phase, countdown, wk, cid, lockCid, otherClan, record,
   *     standings, myClan, decks: [{ index, cards, complete, used, available }], battlesToday, battlesPerDay,
   *     search: { ok, reason, text }, wins, changeClanText }
   */
  async function load(session, { code, cid }) {
    const t = now(session); const ph = phase(session);
    const base = { status: 'ok', text: '', now: t, phase: ph, countdown: countdownText(ph.msLeft), wk: ph.wk, cid: cid || null, lockCid: null, otherClan: false, record: null,
      standings: [], myClan: null, wins: 0, changeClanText: WAR_MESSAGES.changeClan, battlesPerDay: dailyBattleCount(decks()) };
    const finish = (m) => {
      const states = deckStates(decks(), m.record || (m.status === 'ok' ? null : localRecord(t)), t);
      const ds = decks();
      m.decks = states.map((s) => ({ ...s, cards: ds[s.index] }));
      m.battlesToday = m.record ? battlesToday(m.record, t) : (localRecord(t)?.db || 0);
      m.search = searchState({ phase: ph, clanId: m.cid, lockCid: m.lockCid, otherClan: m.otherClan, clans: m.clans ?? m.standings.length, states, rulesOk: m.status !== 'rules', connected: m.status !== 'offline' && m.status !== 'noPlayer' });
      if (!m.text && !m.search.ok) m.text = m.search.text;
      return m;
    };
    if (!cid) return finish({ ...base, status: 'noClan', text: WAR_MESSAGES.noClan });
    const s = svc(session);
    if (!s || !code) return finish({ ...base, status: 'offline', text: WAR_MESSAGES.offline });
    try {
      const probe = await s.probe(code);
      if (probe !== 'ok') return finish({ ...base, status: probe === 'rules' ? 'rules' : probe === 'noPlayer' ? 'noPlayer' : 'offline', text: probe === 'rules' ? WAR_MESSAGES.rules : WAR_MESSAGES.offline });
      const en = await s.enrol({ code, cid });
      const node = await s.getWeek(code, ph.wk);
      const standings = await s.standings(code, ph.wk, node);
      // Un clan entra en la clasificación cuando uno de los suyos abre el juego esa semana. Los que jugaron la guerra pasada
      // y aún no han entrado también cuentan (con 0 puntos, al final): si no, cada lunes los primeros verían «hace falta otro clan».
      const idle = await idleClans(s, code, ph.wk, standings);
      idle.forEach((c) => standings.push({ ...c, rank: standings.length + 1 }));
      const m = { ...base, lockCid: en.lockCid || null, otherClan: !!en.other, record: en.record || null, standings, clans: standings.length, myClan: metaOf(standings, cid) };
      if (en.record) rememberDay(en.record, t);
      try { m.wins = warWins(await s.history(code), cid); } catch { m.wins = 0; }
      // LIGAS: puntos de liga de todos los clanes de la clasificación (y del mío aunque no esté); sin red, sin liga (no se inventa).
      // Si faltó una fuente (partial), se usa lo último completo que se supo de ese clan; si no hay nada, sin liga.
      try {
        const lg = await s.leagues(code, [cid, ...standings.map((c) => c.cid)], { weekNode: node, wk: ph.wk });
        for (const c of standings) { const r = settleLeague(c.cid, lg.byCid[c.cid]); if (r) c.league = r.league; }
        const mine = settleLeague(cid, lg.byCid[cid]);
        m.league = mine ? { points: mine.points, league: mine.league, rules: lg.rules, ...(mine.partial ? { partial: true } : {}) } : null;
      } catch (e) { try { console.info('[ligas]', e?.message || e); } catch { /* nada */ } m.league = null; }
      return finish(m);
    } catch (e) {
      return finish({ ...base, status: e?.code === 'rules' ? 'rules' : 'offline', text: e?.code === 'rules' ? WAR_MESSAGES.rules : WAR_MESSAGES.offline });
    }
  }

  const knownLeague = new Map();   // cid → última liga COMPLETA leída en esta sesión de juego ({ points, league })
  /**
   * LIGAS: lo que se puede usar de un resultado de leagues(). Completo → se recuerda y se usa. Parcial (faltó una fuente: los
   * puntos son un mínimo) → la última liga completa de ese clan (o el mínimo, si es mayor), marcado partial; sin nada → null.
   */
  function settleLeague(cid, r) {
    if (!r || !r.league) return null;
    if (!r.partial) { knownLeague.set(cid, { points: r.points, league: r.league }); return r; }
    const k = knownLeague.get(cid);
    if (!k) return null;
    const points = Math.max(k.points, Number(r.points) || 0);
    return { points, league: points > k.points ? leagueFor(points, content()) : k.league, partial: true };
  }

  const lastClans = new Map();   // `${code}|${wk}` → clanes de la semana TERMINADA wk (no cambia)
  /** Clanes que jugaron la guerra de la semana pasada, siguen existiendo y aún no están en la de esta. Nunca lanza. */
  async function idleClans(s, code, wk, standings) {
    try {
      const key = `${code}|${wk - 1}`;
      let cids = lastClans.get(key);
      if (!cids) { cids = Object.keys((await s.getWeek(code, wk - 1)) || {}); lastClans.set(key, cids); }
      const missing = cids.filter((cid) => !standings.some((c) => c.cid === cid));
      if (!missing.length) return [];
      const metas = await s.clanMetas(missing);
      return missing.filter((cid) => metas[cid]).sort().map((cid) => ({ cid, name: typeof metas[cid].name === 'string' && metas[cid].name ? metas[cid].name : 'Clan',
        badge: typeof metas[cid].badge === 'string' ? metas[cid].badge : null, points: 0, battles: 0, players: 0, rank: 0, members: [], idle: true }));
    } catch { return []; }
  }

  /** Segundo plano del clan: alta silenciosa de la semana (así el clan sale en la clasificación) y batalla pendiente. Nunca lanza. */
  async function enrolBackground(session, { code, cid }) {
    const s = svc(session);
    if (!s || !code || !cid) return null;
    try {
      if ((await s.probe(code)) !== 'ok') return null;
      const en = await s.enrol({ code, cid });
      await settle(session);
      return en;
    } catch (e) { try { console.info('[guerra] alta', e?.message || e); } catch { /* nada */ } return null; }
  }

  let searching = null;   // { session }
  /**
   * Busca una batalla de guerra con el mazo `deck` (0..3). Comprueba antes todo lo que haría fallar la búsqueda y lanza un
   * Error con .code (= searchState.reason | 'deckUsed' | 'deckShort') y el mensaje en español. Resuelve con
   * { match, war: { code, cid, wk, deck }, entry: { deck: [8], lv: [8], tl, towerTroopId } }. NUNCA ofrece la IA: onLonely()
   * solo avisa (nadie de otro clan está buscando) y se sigue esperando hasta cancelSearch().
   */
  async function search(session, { code, cid, deck, nick = null, avatar = null, onLonely = null } = {}) {
    const fail = (c, msg = null) => { const e = new Error(msg || WAR_MESSAGES[c] || WAR_MESSAGES.denied); e.code = c; throw e; };
    const s = svc(session);
    if (!s || !code) fail('offline');
    if (!cid) fail('noClan');
    const entry = battleEntry(deck);
    if (!entry) fail('deckShort');
    await settle(session);
    let en;
    try { en = await s.enrol({ code, cid }); } catch (e) { fail(e?.code === 'rules' ? 'rules' : e?.code === 'network' ? 'offline' : 'denied', e?.code === 'not-member' ? e.message : null); }
    if (en.other || (en.lockCid && en.lockCid !== cid)) fail('otherClan');
    const t = now(session); const ph = phase(session);
    if (!ph.canBattle) fail('weekend');
    const st = deckStates(decks(), en.record, t)[deck];
    if (st?.used) fail('deckUsed');
    if (nick) session.setIdentity({ nick, avatar });
    searching = { session };
    try {
      const match = await session.findWarMatch({ code, cid, wk: ph.wk, onLonely });
      return { match, war: { code, cid, wk: ph.wk, deck }, entry };
    } finally { searching = null; }
  }
  async function cancelSearch(session) {
    try { return await session.cancelSearch(); } catch { return { matched: null }; }
  }

  const startTimers = new Map();   // room → temporizador de reintento de «empezar»
  /**
   * La partida de guerra ha empezado (startMatch resuelto: la sala está en 'playing'). Guarda la batalla pendiente en la
   * partida y gasta el mazo en el servidor; si la escritura falla se reintenta cada 5 s (10 min como mucho) sin parar la
   * partida. room = objeto de sala (openRoom) o { code, room }. war = { cid, wk, deck }. → { ok, record? }
   */
  async function battleStarted(session, room, war) {
    const s = svc(session);
    const code = room.code; const roomId = room.room;
    const t = now(session);
    const wk = Number.isInteger(war.wk) ? war.wk : weekOf(t);
    const cur = bridge.getPending();
    if (!cur || cur.room !== roomId) bridge.setPending({ room: roomId, code, wk, cid: war.cid, deck: war.deck, at: t });
    const attempt = async () => {
      const rec = await s.startBattle({ code, cid: war.cid, room: roomId, deck: war.deck });
      rememberDay(rec, now(session));
      emit('clanWar:started', { room: roomId, deck: war.deck });
      return rec;
    };
    try { return { ok: true, record: await attempt() }; } catch (e) {
      if (e?.code === 'weekend' || e?.code === 'no-record') return { ok: false, reason: e.code };
      const until = Date.now() + START_WINDOW_MS;
      const again = () => {
        const p = bridge.getPending();
        if (!p || p.room !== roomId || Date.now() > until) { startTimers.delete(roomId); return; }
        startTimers.set(roomId, setTimeout(() => { attempt().then(() => startTimers.delete(roomId), again); }, o.startRetryMs ?? START_RETRY_MS));
      };
      again();
      return { ok: false, reason: e?.code || 'denied', retrying: true };
    }
  }

  /**
   * La partida de guerra ha terminado. final = { winner, reason } de session.finishMatch; room = objeto de sala (mySide).
   * Calcula los puntos, los guarda en la pendiente (por si no hay red) y los escribe en el servidor una vez.
   * → { outcome, left, points, saved, text }  (saved false: se escribirán con settle() cuando vuelva la conexión; text lo dice)
   */
  async function recordResult(session, room, final, { mySide = room?.mySide } = {}) {
    const t0 = startTimers.get(room?.room); if (t0) { clearTimeout(t0); startTimers.delete(room.room); }
    const { outcome, left } = warOutcome(final, mySide);
    const want = warPoints(outcome, left, cfg());
    const p = bridge.getPending();
    const mine = p && p.room === room?.room ? p : null;
    if (!mine) return { outcome, left, points: 0, saved: false, text: '' };   // esta batalla nunca llegó a apuntarse
    bridge.setPending({ ...mine, points: want });
    const s = svc(session);
    let res = null;
    try {
      // Si «empezar» no llegó al servidor (sin red al principio), se intenta ahora: la sala aún está reciente.
      try { await s.startBattle({ code: mine.code, cid: mine.cid, room: mine.room, deck: mine.deck }); } catch { /* se verá al puntuar */ }
      res = await s.scoreBattle({ code: mine.code, cid: mine.cid, wk: mine.wk, points: want, room: mine.room });
    } catch { res = null; }
    if (res && (res.saved || res.reason === 'no-pending' || res.reason === 'expired')) {
      const points = res.saved ? res.points : 0;
      bridge.recordResult({ outcome, points, room: mine.room });
      if (res.record) rememberDay(res.record, now(session));
      emit('clanWar:scored', { outcome, left, points, saved: !!res.saved });
      return { outcome, left, points, saved: !!res.saved, text: '' };
    }
    emit('clanWar:scored', { outcome, left, points: want, saved: false });
    return { outcome, left, points: want, saved: false, text: WAR_MESSAGES.pendingScore };
  }

  /** Batalla de guerra que se quedó sin puntuar (juego cerrado a media partida o sin red al acabar). Nunca lanza. → resultado | null */
  async function settle(session) {
    const p = bridge.getPending();
    const s = svc(session);
    if (!p || !s) return null;
    try {
      const r = await s.settlePending(p);
      // «Empezar» aún no ha llegado al servidor y la batalla es reciente (o se está reintentando): puede estar jugándose
      // ahora mismo. No se toca la pendiente; si no, al acabar la partida no habría nada que puntuar.
      if (r.reason === 'not-started' && (startTimers.has(p.room) || now(session) - (Number(p.at) || 0) < START_WINDOW_MS)) return { done: false, reason: 'starting' };
      if (!r.done) return r;
      if (r.saved) {
        const pts = cfg().points;
        bridge.recordResult({ outcome: r.points >= pts.win ? 'win' : r.points >= pts.draw ? 'draw' : 'lose', points: r.points, room: p.room });
        emit('clanWar:scored', { outcome: null, points: r.points, saved: true, settled: true });
      } else bridge.clearPending(p.room);
      return r;
    } catch { return null; }
  }

  /** Clasificación de la clase (para el profe también): [] si no se puede leer. */
  async function standings(session, code, wk = null) {
    try { return await svc(session).standings(code, wk ?? phase(session).wk); } catch { return []; }
  }

  /**
   * «Resultado de la guerra» de la semana pasada (se enseña UNA vez: markResultSeen). → null si no participé o ya se vio;
   * si no, { wk, standings, lockCid, myClan, rank, record }.
   */
  async function lastWeekResult(session, { code }) {
    const wk = phase(session).wk - 1;
    if (bridge.get().seenResult >= wk) return null;
    try {
      const sum = await svc(session).weekSummary(code, wk);
      if (!sum.lockCid || !sum.record) { bridge.markSeenResult(wk); return null; }
      const myClan = metaOf(sum.standings, sum.lockCid);
      return { wk, standings: sum.standings, lockCid: sum.lockCid, myClan, rank: myClan?.rank || 0, record: sum.record };
    } catch { return null; }
  }

  const weekCache = new Map();   // `${code}|${wk}` → resumen de una semana TERMINADA (no cambia)
  /**
   * Cofres de guerra: [{ wk, state: 'ready'|'wait'|'claimed'|'none', reason?, rank, reward, opensAt, clan }] de esta semana
   * (si ya han acabado las batallas, o 'wait') y de las anteriores sin recoger (claimLookbackWeeks). Nunca lanza.
   */
  async function chests(session, { code }) {
    const s = svc(session); const out = [];
    if (!s || !code) return out;
    const t = now(session); const cur = weekOf(t); const war = bridge.get(); const c = cfg();
    const lgCache = {};
    let curNode;   // nodo de la semana en curso (si ya se leyó para su cofre): leagues() lo reutiliza
    // LIGAS: el oro del cofre sube según la liga ACTUAL del clan con el que se jugó esa guerra (los puntos de liga nunca bajan).
    // Los mismos puntos que la cabecera (leagues(): espejos + registros de la clase, semana en curso incluida). Si la liga no se
    // puede saber (sin red), un cofre listo NO se deja recoger sin su extra: queda en espera («Cargando…») y se prueba después.
    const withLeague = async (st, lockCid) => {
      if (!st.reward || st.state === 'claimed' || !lockCid) return st;
      if (!(lockCid in lgCache)) {
        let r = null;
        try { r = settleLeague(lockCid, (await s.leagues(code, [lockCid], { weekNode: curNode, wk: cur })).byCid[lockCid]); } catch { r = null; }
        lgCache[lockCid] = r;
      }
      const lg = lgCache[lockCid]?.league;
      if (!lg) return st.state === 'ready' ? { ...st, state: 'wait', leagueLoading: true } : st;
      return { ...st, reward: leagueChestReward(st.reward, lg.chestBonusPct, lg.name), bonusPct: lg.chestBonusPct, league: lg };
    };
    for (let wk = cur; wk >= cur - c.claimLookbackWeeks; wk--) {
      if (war.claimed[wk]) {
        if (wk >= cur - 1) {
          const st = claimState(war, { wk, now: t, cfg: c }); const b = Number(war.claimed[wk].bonus) || 0;
          out.push({ wk, ...st, reward: b ? leagueChestReward(st.reward, b) : st.reward, clan: null });
        }
        continue;
      }
      try {
        const key = `${code}|${wk}`;
        const closed = t >= claimOpensAt(wk);
        let sum = weekCache.get(key);
        if (!sum) { sum = await s.weekSummary(code, wk); if (closed) weekCache.set(key, sum); }
        if (wk === cur && sum.node !== undefined) curNode = sum.node;
        const st = await withLeague(claimState(war, { wk, standings: sum.standings, lockCid: sum.lockCid, myRecord: sum.record, now: t, cfg: c }), sum.lockCid);
        // «No jugaste ninguna batalla»: solo para la guerra recién terminada (el fin de semana), no toda la semana siguiente.
        if (st.state === 'none' && !(st.reason && wk === cur)) continue;
        out.push({ wk, ...st, clan: metaOf(sum.standings, sum.lockCid) });
      } catch { /* esa semana no se pudo leer: se probará otra vez */ }
    }
    return out;
  }

  /**
   * Recoge el cofre de la semana wk (puesto rank). Idempotente. o = { bonusPct, league } (extra de oro de la liga, del cofre de
   * chests()). → { ok, reward (con leagueBonus si lo hay), granted }
   */
  function claim(wk, rank, o2 = {}) { return bridge.claim(wk, rank, now(), { bonusPct: Number(o2.bonusPct) || 0, league: o2.league?.name || o2.league || null }); }

  /** LIGAS de una lista de clanes (lista de clanes, ficha de un clan). Nunca lanza: {} si no se puede. */
  async function leaguesOf(session, cids, { code = null } = {}) {
    const s = svc(session);
    if (!s?.leaguePoints || !cids?.length) return {};
    try { return await s.leaguePoints(cids, { code }); } catch { return {}; }
  }

  /**
   * ¿Celebrar que el clan cid ha subido a la liga `league`? Una vez por liga y dispositivo; la primera vez que se ve un clan no
   * se celebra (ya estaba en esa liga). Guarda lo visto. → true si hay que enseñar la celebración.
   * o = { partial, rules } de model.league: con una liga parcial (faltó una fuente: los puntos son un mínimo) o con las reglas
   * de antes de las ligas (solo cuentan los registros de esta clase) NO se mira ni se guarda nada: así, al leerla entera, no
   * se celebra una «subida» que no ha pasado.
   */
  function promotion(cid, league, o2 = {}) {
    if (o2?.partial || o2?.rules === 'old') return false;
    if (!cid || !league || !Number.isInteger(league.index)) return false;
    const r = promotionCheck(bridge.leagueSeen(cid), league.index);
    if (r.remember != null) bridge.setLeagueSeen(cid, r.remember);
    return r.celebrate;
  }

  async function wins(session, code, cid) {
    try { return warWins(await svc(session).history(code), cid); } catch { return 0; }
  }

  return {
    get config() { return cfg(); },
    messages: WAR_MESSAGES,
    bridge,
    now, phase, countdown: (session = null) => countdownText(phase(session).msLeft),
    // mazos
    decks,
    setDecks: writeDecks,
    setCard, removeCard, clearDeck, autoFill,
    /** Mazo gastado hoy: no se puede cambiar hasta mañana. cardLocked: la carta está en uno de esos mazos. */
    deckLocked, cardLocked,
    cardDeck: (cardId) => warDeckOf(decks(), cardId),
    deckProblems: () => warDeckProblems(bridge.getDecks(), { cardsById: cardsById(), isOwned }),
    dailyBattles: () => dailyBattleCount(decks()),
    deckStates: (record = null, t = now()) => deckStates(decks(), record || localRecord(t), t),
    deckCount: WAR_DECKS,
    battleEntry,
    pending: () => bridge.getPending(),
    stats: () => bridge.get().stats,
    // red
    load, enrolBackground, search, cancelSearch, get searching() { return !!searching; },
    battleStarted, recordResult, settle,
    standings, lastWeekResult, markResultSeen: (wk) => bridge.markSeenResult(wk),
    chests, claim, wins,
    // ligas
    leagues: () => leagueList(content()),
    leagueFor: (points) => leagueFor(points, content()),
    leaguesOf, promotion,
  };
}
