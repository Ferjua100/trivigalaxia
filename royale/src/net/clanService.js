// Servicio de red de los CLANES (design/clans/ARCHITECTURE.md §5-§8 y §11). Todas las escrituras W1-W23 contra el
// servidor de Firebase del profe. Las comprobaciones que importan las repiten las reglas (database.rules.json).
//
//   const clans = createClanService(fb, { content });   clans.setMe({ nick, av, code, tr });   await clans.publishPlayer();
//   await clans.createClan({ name, badge, desc, type, minTr })  → cid
//   await clans.joinClan(cid) / requestJoin(cid) / answerRequest(cid, uid, true) / invite(cid, uid) / answerInvitation(cid, true)
//   await clans.sendMessage(cid, { text } | { q } | { e })   clans.watchChat(cid, fn)
//   await clans.requestCard(cid, cardId, bridge)   await clans.donate(cid, rid, bridge)   clans.claimInbox(bridge)
//   (bridge = createClanSaveBridge(ctx) de src/progression/clans.js: la parte que toca la partida, exactamente una vez)
//
// «Transacciones»: actualizaciones multi-ruta que las reglas aceptan solo si los contadores avanzan exactamente en 1
// sobre el valor ACTUAL del servidor (compare-and-set). Si otro alumno se adelanta, el servidor dice que no y se vuelve
// a leer y a intentar (como mucho 4 veces).
//
// Errores: ClanError con .code y un mensaje en español para la pantalla (CLAN_MESSAGES).
import { readOnce, classifyError, FB_MESSAGES } from './firebaseClient.js';
import { chatFilterConfig, chatProblem, clanNameProblem, clanDescProblem, foldName, normalizeChat, cleanChat } from './chatFilter.js';
import { DE_CLASE, clanConfig, pickSuccessor, weekOf, dayOf, requestSpec, clanSettingsProblem, donationCheck, chatRateCheck, requestCooldownLeft, formatWait,
  ROLE, clanTotals } from './clanLogic.js';

export const CLAN_MESSAGES = {
  'not-player': 'Para usar los clanes, primero entra en tu clase.',
  'in-clan': 'Ya estás en un clan.',
  'name-taken': 'Ya hay un clan con ese nombre.',
  full: 'El clan está lleno.',
  trophies: 'No tienes suficientes trofeos para este clan.',
  closed: 'En ese clan solo se entra con invitación.',
  'not-open': 'En ese clan hay que pedir entrar.',
  'not-invite': 'Ese clan no acepta solicitudes.',
  gone: 'Ese clan ya no existe.',
  'other-clan': 'Ya está en otro clan.',
  'no-request': 'Esa solicitud ya no existe.',
  'no-invitation': 'Esa invitación ya no existe.',
  'not-member': 'Ya no estás en ese clan.',
  'not-leader': 'Solo el líder puede eliminar el clan.',
  'rules-outdated': 'No se ha podido eliminar el clan. Prueba otra vez en un momento.',
  rank: 'No tienes permiso para hacer eso.',
  muted: 'Tu profe ha desactivado tu chat por ahora.',
  'mode-quick': 'Tu profe ha activado solo frases rápidas.',
  'mode-off': 'El chat está desactivado por tu profe. Puedes seguir pidiendo y donando cartas.',
  rate: 'Espera un poquito antes de enviar otro mensaje.',
  cooldown: 'Todavía no puedes pedir otra carta.',
  'not-requestable': 'Esa carta no se puede pedir.',
  'donate-denied': 'No se ha podido donar. Prueba otra vez en un momento.',
  'not-mod': 'Este dispositivo no modera los clanes: su clave de profe no está en las reglas publicadas.',
  denied: 'No se pudo hacer. Prueba otra vez.',
  network: FB_MESSAGES.network,
};

export class ClanError extends Error {
  constructor(code, msg = null) { super(msg || CLAN_MESSAGES[code] || CLAN_MESSAGES.denied); this.code = code; }
}
const fail = (code, msg) => { throw new ClanError(code, msg); };
const isDenied = (e) => classifyError(e) === 'permission';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ constructores de actualizaciones (puros)
// ts = valor de «hora del servidor» (serverTimestamp() en el juego; un número en las pruebas unitarias).

/** Registro de miembro nuevo. */
export function memberRecord(me, r, now, ts) {
  const rec = { nick: me.nick, r, tr: Math.max(0, Math.min(100000, Math.floor(Number(me.tr) || 0))), jt: ts, at: ts, dw: 0, wk: weekOf(now), dn: 0, dd: dayOf(now) };
  if (typeof me.av === 'string' && me.av) rec.av = me.av.slice(0, 60);
  return rec;
}

/**
 * Línea de sistema del chat + secuencia (W2-W15). extra = { a, b, ro, w }. w = uid del miembro al que le pasa (entra, sale,
 * cambia de rango o pasa a líder): las reglas exigen que ese cambio vaya en la MISMA escritura y que a/b sean los apodos reales.
 */
export function sysLine({ cid, mid, s, uid, nick, sc, extra = {}, ts }) {
  const msg = { u: uid, n: String(nick || 'Profe').slice(0, 12), k: 'sys', sc, s, at: ts };
  for (const k of ['a', 'b']) if (extra[k]) msg[k] = String(extra[k]).slice(0, 16);
  if (extra.ro) msg.ro = extra.ro;
  if (extra.w) msg.w = String(extra.w);
  return { [`clanChat/${cid}/${mid}`]: msg, [`clanSeq/${cid}`]: { s, m: mid } };
}

/** El autor sigue en el clan: su apodo (el que verán los demás) y su hora de última línea (3 s entre líneas). */
const authorStamp = (cid, a, ts) => ({ [`clanMembers/${cid}/${a.uid}/nick`]: a.nick, [`clanMembers/${cid}/${a.uid}/lm`]: ts });

export const builders = {
  /** W2 crear clan. */
  create({ cid, mid, uid, me, settings, fold, now, ts }) {
    const meta = { name: settings.name, badge: settings.badge, type: settings.type, minTr: settings.minTr, leader: uid, by: uid, createdAt: ts };
    if (settings.desc) meta.desc = settings.desc;
    return {
      [`clanMeta/${cid}`]: meta,
      [`clanNames/${fold}`]: cid,
      [`clanStats/${cid}`]: { n: 1, chg: uid },
      [`clanMembers/${cid}/${uid}`]: memberRecord(me, ROLE.LEADER, now, ts),
      [`playerClan/${uid}`]: cid,
      ...sysLine({ cid, mid, s: 1, uid, nick: me.nick, sc: 'created', extra: { a: me.nick }, ts }),
    };
  },
  /** W3 / W8 / W5: entrar (abierto, por invitación o aceptado por un oficial). */
  join({ cid, mid, s, n, uid, actor, me, via, now, ts }) {
    const sc = via === 'request' ? 'accepted' : via === 'invite' ? 'invited_join' : 'join';
    const u = {
      [`clanMembers/${cid}/${uid}`]: memberRecord(me, ROLE.MEMBER, now, ts),
      [`clanStats/${cid}`]: { n: n + 1, chg: uid },
      [`playerClan/${uid}`]: cid,
      ...sysLine({ cid, mid, s, uid: actor.uid, nick: actor.nick, sc, extra: via === 'request' ? { a: actor.nick, b: me.nick, w: uid } : { a: me.nick, b: me.nick, w: uid }, ts }),
      ...(via === 'request' ? authorStamp(cid, actor, ts) : {}),
    };
    if (via === 'invite') u[`clanInv/${uid}/${cid}`] = null;
    if (via === 'request') u[`clanReq/${cid}/${uid}`] = null;
    return u;
  },
  /**
   * W10 / W11 / teacher: sale un miembro (con sucesor si era el líder). openRids = sus peticiones de cartas abiertas: se
   * cierran en la misma escritura (nadie dona ya a quien no está en el clan).
   */
  remove({ cid, mid, s, n, uid, actor, targetNick, sc, successor = null, successorNick = null, openRids = [], ts }) {
    const u = {
      [`clanMembers/${cid}/${uid}`]: null,
      [`clanStats/${cid}`]: { n: n - 1, chg: uid },
      [`playerClan/${uid}`]: null,
    };
    for (const rid of openRids) u[`clanDon/${cid}/${rid}/st`] = 'closed';
    let line = sc; let extra = { a: actor.nick, b: targetNick, w: uid };
    if (successor) {
      u[`clanMeta/${cid}/leader`] = successor;
      u[`clanMembers/${cid}/${successor}/r`] = ROLE.LEADER;
      if (sc === 'leave') { line = 'leader'; extra = { a: targetNick, b: successorNick, w: successor }; }
    }
    const stamp = sc === 'kick' ? authorStamp(cid, actor, ts) : {};
    return { ...u, ...stamp, ...sysLine({ cid, mid, s, uid: actor.uid, nick: actor.nick, sc: line, extra, ts }) };
  },
  /** El último miembro sale (o el profe borra el clan): todo lo del clan desaparece. */
  dissolve({ cid, name, memberUids }) {
    const u = {};
    for (const k of ['clanMeta', 'clanStats', 'clanMembers', 'clanSeq', 'clanChat', 'clanDon', 'clanDonLog', 'clanReq']) u[`${k}/${cid}`] = null;
    if (name) u[`clanNames/${foldName(name)}`] = null;
    for (const uid of memberUids) u[`playerClan/${uid}`] = null;
    return u;
  },
  /** W12 ascender / bajar. */
  setRank({ cid, mid, s, uid, r, oldR, actor, targetNick, ts }) {
    return { [`clanMembers/${cid}/${uid}/r`]: r, ...authorStamp(cid, actor, ts),
      ...sysLine({ cid, mid, s, uid: actor.uid, nick: actor.nick, sc: r > oldR ? 'promote' : 'demote', extra: { a: actor.nick, b: targetNick, ro: r, w: uid }, ts }) };
  },
  /** W13 pasar el liderazgo / W14 tomarlo (líder inactivo 7 días). */
  leadership({ cid, mid, s, newLeader, oldLeader, actor, newNick, takeover = false, ts }) {
    return {
      [`clanMeta/${cid}/leader`]: newLeader,
      [`clanMembers/${cid}/${newLeader}/r`]: ROLE.LEADER,
      [`clanMembers/${cid}/${oldLeader}/r`]: ROLE.COLEADER,
      ...authorStamp(cid, actor, ts),
      ...sysLine({ cid, mid, s, uid: actor.uid, nick: actor.nick, sc: takeover ? 'takeover' : 'leader', extra: { a: actor.nick, b: newNick, w: newLeader }, ts }),
    };
  },
  /** W15 ajustes. */
  edit({ cid, mid, s, patch, oldName, actor, ts }) {
    const u = {};
    for (const k of ['name', 'badge', 'type', 'minTr']) if (patch[k] !== undefined) u[`clanMeta/${cid}/${k}`] = patch[k];
    if (patch.desc !== undefined) u[`clanMeta/${cid}/desc`] = patch.desc || null;
    if (patch.name !== undefined && foldName(patch.name) !== foldName(oldName)) {
      u[`clanNames/${foldName(oldName)}`] = null;
      u[`clanNames/${foldName(patch.name)}`] = cid;
    }
    return { ...u, ...authorStamp(cid, actor, ts), ...sysLine({ cid, mid, s, uid: actor.uid, nick: actor.nick, sc: 'settings', extra: { a: actor.nick }, ts }) };
  },
  /** W17 mensaje de un alumno. body = { t } | { q } | { e }. */
  message({ cid, mid, s, uid, nick, body, ts }) {
    const k = body.t != null ? 'txt' : body.q != null ? 'q' : 'e';
    return {
      [`clanChat/${cid}/${mid}`]: { u: uid, n: nick, k, s, at: ts, ...body },
      [`clanSeq/${cid}`]: { s, m: mid },
      [`clanMembers/${cid}/${uid}/lm`]: ts,
      [`clanMembers/${cid}/${uid}/nick`]: nick,
    };
  },
  /** W18 pedir carta (cierra la petición abierta anterior). */
  cardRequest({ cid, rid, mid, s, uid, nick, card, rarity, max, oldOpen = [], ts }) {
    const u = {
      [`clanDon/${cid}/${rid}`]: { uid, n: nick, c: card, y: rarity, mx: max, g: 0, at: ts, st: 'open' },
      [`players/${uid}/lrq`]: ts,
      [`clanChat/${cid}/${mid}`]: { u: uid, n: nick, k: 'req', rid, s, at: ts },
      [`clanSeq/${cid}`]: { s, m: mid },
      [`clanMembers/${cid}/${uid}/nick`]: nick,
    };
    for (const old of oldOpen) u[`clanDon/${cid}/${old}/st`] = 'closed';
    return u;
  },
  /** W19 donar una copia (sección 6.3): petición +1, donante +1, registro, buzón del que pidió y mis contadores. */
  donation({ cid, rid, did, uid, nick, req, member, now, ts }) {
    const cw = weekOf(now); const cd = dayOf(now);
    const sameWk = Number(member.wk) >= cw; const sameDd = Number(member.dd) >= cd;
    return {
      [`clanDon/${cid}/${rid}/g`]: (Number(req.g) || 0) + 1,
      [`clanDon/${cid}/${rid}/d/${uid}`]: (Number(req.d?.[uid]) || 0) + 1,
      [`clanDon/${cid}/${rid}/last`]: did,
      [`clanDonLog/${cid}/${did}`]: { f: uid, fn: nick, to: req.uid, r: rid, c: req.c, y: req.y, at: ts },
      [`clanInbox/${req.uid}/${did}`]: { cid, f: uid, fn: nick, c: req.c, y: req.y, at: ts },
      [`clanMembers/${cid}/${uid}/ld`]: did,
      [`clanMembers/${cid}/${uid}/wk`]: sameWk ? member.wk : cw,
      [`clanMembers/${cid}/${uid}/dw`]: sameWk ? (Number(member.dw) || 0) + 1 : 1,
      [`clanMembers/${cid}/${uid}/dd`]: sameDd ? member.dd : cd,
      [`clanMembers/${cid}/${uid}/dn`]: sameDd ? (Number(member.dn) || 0) + 1 : 1,
    };
  },
};

// ------------------------------------------------------------------ servicio

/**
 * @param fb cliente de createFirebaseClient (conectado).
 * @param {{ content, log?, donateTimeoutMs? }} o
 */
export function createClanService(fb, o = {}) {
  const content = o.content || {};
  const cfg = clanConfig(content);
  const filterCfg = chatFilterConfig(content);
  const log = o.log || (() => {});
  const donateTimeoutMs = o.donateTimeoutMs ?? 10000;
  const S = () => fb.sdk;
  const TS = () => S().serverTimestamp();
  const now = () => fb.serverNow();
  const rootRef = () => S().ref(fb.db);
  const get = (path) => readOnce(fb, path);
  const update = (u) => S().update(rootRef(), u);
  const key = (path) => S().push(fb.ref(path)).key;
  let me = null;
  const sentTimes = [];
  const inflight = new Map();   // did → promesa de la donación todavía en vuelo (misma sesión)

  const uid = () => fb.uid;
  const needMe = () => { if (!me?.nick || !me?.code) fail('not-player'); return me; };
  const actor = () => ({ uid: uid(), nick: me?.nick || 'Profe' });

  /** Ejecuta build(estado) → actualización; si el servidor la rechaza, relee y reintenta (contadores concurrentes). */
  async function cas(read, build, { tries = 4, onDenied = null } = {}) {
    let lastErr = null;
    for (let i = 0; i < tries; i++) {
      const st = await read();
      const u = build(st);
      try { await update(u); return st; } catch (e) {
        if (!isDenied(e)) throw new ClanError('network');
        lastErr = e;
        if (onDenied) await onDenied(st, i);
        await sleep(30 + Math.floor(Math.random() * 60));
      }
    }
    log(`clanes: rechazado ${lastErr?.message || ''}`);
    fail('denied');
    return null;
  }

  const seqOf = async (cid) => (await get(`clanSeq/${cid}`)) || { s: 0 };
  /** Las acciones con línea de sistema respetan los 3 s entre líneas (reglas): si hace falta, se espera un poco. */
  const gapWait = async (cid) => {
    const lm = Number(await get(`clanMembers/${cid}/${uid()}/lm`).catch(() => 0)) || 0;
    const wait = lm + (cfg.chat?.minIntervalSec ?? 3) * 1000 + 150 - now();
    if (lm && wait > 0) await sleep(Math.min(wait, 4000));
  };
  /** Peticiones de cartas abiertas de un miembro (se cierran cuando sale del clan). */
  const openRidsOf = async (cid, who) => Object.entries((await get(`clanDon/${cid}`).catch(() => null)) || {})
    .filter(([, r]) => r?.uid === who && r.st === 'open').map(([k]) => k);

  const service = {
    get uid() { return uid(); },
    get me() { return me; },
    config: cfg,
    filterConfig: filterCfg,
    /** Hora del servidor (ms): para estados de peticiones, «En línea» y cuentas atrás. */
    serverNow() { return now(); },
    /** me = { nick, av, code, tr } (apodo de Online, avatar, código de clase y trofeos del clásico). */
    setMe(m) { me = { nick: String(m.nick || '').slice(0, 12), av: m.av || null, code: m.code || null, tr: Math.max(0, Math.floor(Number(m.tr) || 0)) }; return me; },

    // ---------------------------------------------------------- jugador y búsqueda
    /** W1: ficha del jugador en el servidor (necesaria para ver clanes). Conserva lrq. */
    async publishPlayer() {
      const m = needMe();
      const rec = { nick: m.nick, code: m.code, tr: m.tr, at: TS() };
      if (m.av) rec.av = String(m.av).slice(0, 60);
      try { await S().update(fb.ref(`players/${uid()}`), rec); } catch (e) { throw new ClanError(isDenied(e) ? 'not-player' : 'network'); }
    },
    getPlayer(u = uid()) { return get(`players/${u}`); },
    /** Clan actual según el servidor (o null). */
    myClanId() { return get(`playerClan/${uid()}`); },
    watchMyClan(fn) { return S().onValue(fb.ref(`playerClan/${uid()}`), (s) => fn(s.val() || null), () => fn(null)); },

    /** Lista de clanes: [{ cid, name, badge, desc, type, minTr, leader, n, trophies }], los más grandes primero. */
    async listClans() {
      const [metas, stats, members] = await Promise.all([get('clanMeta'), get('clanStats'), get('clanMembers')]);
      return Object.entries(metas || {}).map(([cid, m]) => ({ cid, ...m, n: Number(stats?.[cid]?.n) || 0, trophies: clanTotals(members?.[cid]).trophies }))
        .sort((a, b) => (b.n - a.n) || (b.trophies - a.trophies) || String(a.name).localeCompare(String(b.name), 'es'));
    },
    async searchClans(q) {
      const f = foldName(q);
      const all = await service.listClans();
      return f ? all.filter((c) => foldName(c.name).includes(f)) : all;
    },
    /** Detalle: { cid, meta, n, members: { uid: {...} } } o null. */
    async getClan(cid) {
      // Primero el meta: si el clan ya no existe no se leen sus miembros (las reglas pueden negarlo y no es un error de red).
      const meta = await get(`clanMeta/${cid}`);
      if (!meta) return null;
      const [stats, members] = await Promise.all([get(`clanStats/${cid}`), get(`clanMembers/${cid}`)]);
      return { cid, meta, n: Number(stats?.n) || 0, members: members || {} };
    },
    watchClan(cid, fn) {
      const offs = [];
      const state = { meta: null, members: {} };
      offs.push(S().onValue(fb.ref(`clanMeta/${cid}`), (s) => { state.meta = s.val(); fn({ ...state }); }, () => {}));
      offs.push(S().onValue(fb.ref(`clanMembers/${cid}`), (s) => { state.members = s.val() || {}; fn({ ...state }); }, () => {}));
      return () => offs.forEach((f) => f());
    },

    // ---------------------------------------------------------- crear y entrar
    /** W2. settings = { name, badge, desc, type, minTr }. → cid */
    async createClan(settings) {
      const m = needMe();
      const name = cleanChat(settings.name); const desc = normalizeChat(settings.desc || '');
      const p = clanNameProblem(name, filterCfg) || clanDescProblem(desc, filterCfg) || clanSettingsProblem({ ...settings }, content);
      if (p) fail('invalid', p);
      const fold = foldName(name);
      if (await get(`playerClan/${uid()}`)) fail('in-clan');
      if (await get(`clanNames/${fold}`)) fail('name-taken');
      const cid = key('clanMeta'); const mid = key(`clanChat/${cid}`);
      try {
        await update(builders.create({ cid, mid, uid: uid(), me: m, settings: { ...settings, name, desc }, fold, now: now(), ts: TS() }));
      } catch (e) {
        if (!isDenied(e)) fail('network');
        if (await get(`clanNames/${fold}`)) fail('name-taken');
        if (await get(`playerClan/${uid()}`)) fail('in-clan');
        if (!(await get(`players/${uid()}`))) fail('not-player');
        fail('invalid', 'Ese nombre no se puede usar. Elige otro.');   // [web] lo que queda es el filtro del servidor
      }
      return cid;
    },

    /** W3: entrar en un clan abierto. */
    async joinClan(cid) {
      const m = needMe();
      await cas(async () => {
        const [meta, stats, seq, mine] = await Promise.all([get(`clanMeta/${cid}`), get(`clanStats/${cid}`), seqOf(cid), get(`playerClan/${uid()}`)]);
        if (!meta) fail('gone');
        if (mine) fail('in-clan');
        if (meta.type === 'closed') fail('closed');
        if (meta.type !== 'open') fail('not-open');
        if ((Number(stats?.n) || 0) >= cfg.maxMembers) fail('full');
        if (m.tr < (Number(meta.minTr) || 0)) fail('trophies');
        return { n: Number(stats.n) || 0, s: (Number(seq.s) || 0) + 1 };
      }, (st) => builders.join({ cid, mid: key(`clanChat/${cid}`), s: st.s, n: st.n, uid: uid(), actor: actor(), me: m, via: 'open', now: now(), ts: TS() }));
      return cid;
    },

    /** W4: pedir entrar (clan «Solo invitación»). */
    async requestJoin(cid) {
      const m = needMe();
      const meta = await get(`clanMeta/${cid}`);
      if (!meta) fail('gone');
      if (meta.type === 'closed') fail('closed');
      if (meta.type !== 'invite') fail('not-invite');
      if (m.tr < (Number(meta.minTr) || 0)) fail('trophies');
      const rec = { nick: m.nick, tr: m.tr, at: TS() };
      if (m.av) rec.av = String(m.av).slice(0, 60);
      try { await S().set(fb.ref(`clanReq/${cid}/${uid()}`), rec); } catch (e) {
        if (!isDenied(e)) fail('network');
        if (await get(`playerClan/${uid()}`)) fail('in-clan');
        fail('denied');
      }
    },
    async cancelRequest(cid) { await S().remove(fb.ref(`clanReq/${cid}/${uid()}`)); },
    /** ¿Sigue pendiente mi solicitud a ese clan? */
    async hasRequest(cid) { return !!(await get(`clanReq/${cid}/${uid()}`)); },
    /** Solicitudes de un clan (Veterano o más): [{ uid, nick, av, tr, at }]. */
    async listRequests(cid) {
      const v = (await get(`clanReq/${cid}`)) || {};
      return Object.entries(v).map(([u, r]) => ({ uid: u, ...r })).sort((a, b) => (a.at || 0) - (b.at || 0));
    },
    /** W5 / W6: aceptar o rechazar una solicitud. */
    async answerRequest(cid, who, accept) {
      if (!accept) { await S().remove(fb.ref(`clanReq/${cid}/${who}`)); return false; }
      needMe();
      await cas(async () => {
        const [req, stats, seq, theirs] = await Promise.all([get(`clanReq/${cid}/${who}`), get(`clanStats/${cid}`), seqOf(cid), get(`playerClan/${who}`)]);
        if (!req) fail('no-request');
        if (theirs) { try { await S().remove(fb.ref(`clanReq/${cid}/${who}`)); } catch { /* nada */ } fail('other-clan'); }
        if ((Number(stats?.n) || 0) >= cfg.maxMembers) fail('full');
        await gapWait(cid);
        return { req, n: Number(stats?.n) || 0, s: (Number((await seqOf(cid)).s) || 0) + 1 };
      }, (st) => builders.join({ cid, mid: key(`clanChat/${cid}`), s: st.s, n: st.n, uid: who, actor: actor(), me: { nick: st.req.nick, av: st.req.av, tr: st.req.tr }, via: 'request', now: now(), ts: TS() }));
      return true;
    },

    /** W7: invitar a un compañero (Veterano o más). */
    async invite(cid, who) {
      const m = needMe();
      const meta = await get(`clanMeta/${cid}`);
      if (!meta) fail('gone');
      if (await get(`playerClan/${who}`)) fail('other-clan');
      try { await S().set(fb.ref(`clanInv/${who}/${cid}`), { by: uid(), byNick: m.nick, name: meta.name, badge: meta.badge, at: TS() }); } catch (e) {
        fail(isDenied(e) ? 'rank' : 'network');
      }
    },
    async withdrawInvitation(cid, who) { await S().remove(fb.ref(`clanInv/${who}/${cid}`)); },
    /** ¿Ya invité a ese compañero? (Veterano o más). */
    async isInvited(cid, who) { try { return !!(await get(`clanInv/${who}/${cid}`)); } catch { return false; } },
    /** Mis invitaciones: [{ cid, by, byNick, name, badge, at }]. */
    async listInvitations() {
      const v = (await get(`clanInv/${uid()}`)) || {};
      return Object.entries(v).map(([cid, i]) => ({ cid, ...i })).sort((a, b) => (b.at || 0) - (a.at || 0));
    },
    /** W8 / W9: aceptar (entra aunque el clan sea cerrado y sin mínimo de trofeos) o rechazar una invitación. */
    async answerInvitation(cid, accept) {
      if (!accept) { await S().remove(fb.ref(`clanInv/${uid()}/${cid}`)); return false; }
      const m = needMe();
      await cas(async () => {
        const [inv, meta, stats, seq, mine] = await Promise.all([get(`clanInv/${uid()}/${cid}`), get(`clanMeta/${cid}`), get(`clanStats/${cid}`), seqOf(cid), get(`playerClan/${uid()}`)]);
        if (!inv) fail('no-invitation');
        if (!meta) { try { await S().remove(fb.ref(`clanInv/${uid()}/${cid}`)); } catch { /* nada */ } fail('gone'); }
        if (mine) fail('in-clan');
        if ((Number(stats?.n) || 0) >= cfg.maxMembers) fail('full');
        return { n: Number(stats?.n) || 0, s: (Number(seq.s) || 0) + 1 };
      }, (st) => builders.join({ cid, mid: key(`clanChat/${cid}`), s: st.s, n: st.n, uid: uid(), actor: actor(), me: m, via: 'invite', now: now(), ts: TS() }));
      return true;
    },
    /** Compañeros del servidor sin clan vistos en los últimos `days` días (para invitar). */
    async listInvitablePlayers({ days = 30 } = {}) {
      const [players, pc] = await Promise.all([get('players'), get('playerClan')]);
      const since = now() - days * 24 * 3600 * 1000;
      return Object.entries(players || {}).filter(([u, p]) => u !== uid() && !pc?.[u] && Number(p?.at) > since)
        .map(([u, p]) => ({ uid: u, nick: p.nick, av: p.av || null, tr: Number(p.tr) || 0, at: p.at }))
        .sort((a, b) => String(a.nick).localeCompare(String(b.nick), 'es'));
    },

    // ---------------------------------------------------------- salir, expulsar, rangos, ajustes
    /** W10: salir. Si era el líder, el liderazgo pasa al de más rango y más antiguo; si era el último, el clan se borra. */
    async leave(cid) {
      needMe();
      let dissolved = false;
      await cas(async () => {
        const [meta, members, stats, seq] = await Promise.all([get(`clanMeta/${cid}`), get(`clanMembers/${cid}`), get(`clanStats/${cid}`), seqOf(cid)]);
        if (!meta || !members?.[uid()]) fail('not-member');
        return { meta, members, n: Number(stats?.n) || 0, s: (Number(seq.s) || 0) + 1, openRids: await openRidsOf(cid, uid()) };
      }, (st) => {
        const others = Object.keys(st.members).filter((u) => u !== uid());
        if (!others.length) { dissolved = true; return builders.dissolve({ cid, name: st.meta.name, memberUids: [uid()] }); }
        dissolved = false;
        const isLeader = st.meta.leader === uid();
        const succ = isLeader ? pickSuccessor(st.members, uid()) : null;
        const myNick = st.members[uid()].nick || me.nick;   // el apodo con el que me ven en el clan
        return builders.remove({ cid, mid: key(`clanChat/${cid}`), s: st.s, n: st.n, uid: uid(), actor: { uid: uid(), nick: myNick }, targetNick: myNick, sc: 'leave',
          successor: succ, successorNick: succ ? st.members[succ].nick : null, openRids: st.openRids, ts: TS() });
      });
      return { dissolved };
    },
    /** El LÍDER elimina el clan entero desde Info: todos los miembros quedan sin clan (sus cartas y progreso no se tocan).
     *  Las denuncias se quedan para que el profe las vea. */
    async disband(cid) {
      needMe();
      const [meta, members] = await Promise.all([get(`clanMeta/${cid}`), get(`clanMembers/${cid}`)]);
      if (!meta || !members?.[uid()]) fail('not-member');
      if (meta.leader !== uid() || Number(members[uid()]?.r) !== ROLE.LEADER) fail('not-leader', 'Solo el líder puede eliminar el clan.');
      try { await update(builders.dissolve({ cid, name: meta.name, memberUids: Object.keys(members) })); }
      catch (e) {
        // Con las reglas antiguas el líder solo puede borrar el clan si es el último miembro.
        if (isDenied(e) && Object.keys(members).length > 1) fail('rules-outdated');
        throw e;
      }
      return { dissolved: true, members: Object.keys(members).length };
    },
    /** W11: expulsar (Colíder o más, a alguien de rango menor). */
    async kick(cid, who) {
      needMe();
      await cas(async () => {
        const [members, stats, seq] = await Promise.all([get(`clanMembers/${cid}`), get(`clanStats/${cid}`), seqOf(cid)]);
        const t = members?.[who]; const a = members?.[uid()];
        if (!t) fail('not-member', 'Ese compañero ya no está en el clan.');
        if (!a || !(a.r >= ROLE.COLEADER && t.r < a.r)) fail('rank');
        await gapWait(cid);
        return { t, n: Number(stats?.n) || 0, s: (Number((await seqOf(cid)).s) || 0) + 1, openRids: await openRidsOf(cid, who) };
      }, (st) => builders.remove({ cid, mid: key(`clanChat/${cid}`), s: st.s, n: st.n, uid: who, actor: actor(), targetNick: st.t.nick, sc: 'kick', openRids: st.openRids, ts: TS() }));
    },
    /** W12: ascender / bajar (r = 1..3). */
    async setRank(cid, who, r) {
      needMe();
      await cas(async () => {
        const [members, seq] = await Promise.all([get(`clanMembers/${cid}`), seqOf(cid)]);
        const t = members?.[who];
        if (!t) fail('not-member', 'Ese compañero ya no está en el clan.');
        await gapWait(cid);
        return { t, s: (Number((await seqOf(cid)).s) || 0) + 1 };
      }, (st) => builders.setRank({ cid, mid: key(`clanChat/${cid}`), s: st.s, uid: who, r, oldR: st.t.r, actor: actor(), targetNick: st.t.nick, ts: TS() }), { tries: 3 });
    },
    /** W13: el líder pasa el liderazgo (y se queda de Colíder). */
    async passLeadership(cid, who) {
      needMe();
      await cas(async () => {
        const [members, seq] = await Promise.all([get(`clanMembers/${cid}`), seqOf(cid)]);
        if (!members?.[who]) fail('not-member', 'Ese compañero ya no está en el clan.');
        await gapWait(cid);
        return { t: members[who], s: (Number((await seqOf(cid)).s) || 0) + 1 };
      }, (st) => builders.leadership({ cid, mid: key(`clanChat/${cid}`), s: st.s, newLeader: who, oldLeader: uid(), actor: actor(), newNick: st.t.nick, ts: TS() }), { tries: 3 });
    },
    /** W14: un Colíder se hace líder si el líder lleva 7 días sin jugar. */
    async takeLeadership(cid) {
      needMe();
      await cas(async () => {
        const [meta, seq] = await Promise.all([get(`clanMeta/${cid}`), seqOf(cid)]);
        if (!meta) fail('gone');
        await gapWait(cid);
        return { leader: meta.leader, s: (Number((await seqOf(cid)).s) || 0) + 1 };
      }, (st) => builders.leadership({ cid, mid: key(`clanChat/${cid}`), s: st.s, newLeader: uid(), oldLeader: st.leader, actor: actor(), newNick: me.nick, takeover: true, ts: TS() }), { tries: 3 });
    },
    /** W15: cambiar nombre, escudo, descripción, tipo o mínimo (Colíder o más). */
    async editClan(cid, patchIn) {
      needMe();
      const patch = { ...patchIn };
      if (patch.name !== undefined) { patch.name = cleanChat(patch.name); const p = clanNameProblem(patch.name, filterCfg); if (p) fail('invalid', p); }
      if (patch.desc !== undefined) { patch.desc = normalizeChat(patch.desc || ''); const p = clanDescProblem(patch.desc, filterCfg); if (p) fail('invalid', p); }
      const meta = await get(`clanMeta/${cid}`);
      if (!meta) fail('gone');
      const p = clanSettingsProblem({ badge: patch.badge ?? meta.badge, type: patch.type ?? meta.type, minTr: patch.minTr ?? meta.minTr }, content);
      if (p) fail('invalid', p);
      if (patch.name !== undefined && foldName(patch.name) !== foldName(meta.name) && await get(`clanNames/${foldName(patch.name)}`)) fail('name-taken');
      try { await cas(async () => { await gapWait(cid); return { meta: await get(`clanMeta/${cid}`), s: (Number((await seqOf(cid)).s) || 0) + 1 }; },
        (st) => builders.edit({ cid, mid: key(`clanChat/${cid}`), s: st.s, patch, oldName: st.meta.name, actor: actor(), ts: TS() }), { tries: 3 }); } catch (e) {
        if (e?.code === 'denied' && patch.name !== undefined) fail('invalid', 'Ese nombre no se puede usar. Elige otro.');   // [web]
        throw e;
      }
    },
    /** W16: latido del miembro (cada heartbeatSec mientras el juego está conectado y en un clan). */
    async heartbeat(cid) {
      const m = needMe();
      const u = { at: TS(), nick: m.nick, tr: m.tr };
      if (m.av) u.av = String(m.av).slice(0, 60);
      await S().update(fb.ref(`clanMembers/${cid}/${uid()}`), u);
    },

    // ---------------------------------------------------------- chat
    /** Modo del chat del servidor: 'free' | 'quick' | 'off'. */
    async chatMode() { return (await get('serverCfg/chat')) || 'free'; },
    /** Vigila el modo del chat (lo cambia el profe) y si estoy silenciado: la barra de escribir cambia al momento. */
    watchChatMode(fn) { return S().onValue(fb.ref('serverCfg/chat'), (s) => fn(s.val() || 'free'), () => fn('free')); },
    watchMuted(fn) { return S().onValue(fb.ref(`mutes/${uid()}`), (s) => fn(s.exists()), () => fn(false)); },
    /** Solicitudes para entrar (Veterano o más): fn([{ uid, nick, av, tr, at }]). */
    watchJoinRequests(cid, fn) {
      return S().onValue(fb.ref(`clanReq/${cid}`), (s) => fn(Object.entries(s.val() || {}).map(([u, r]) => ({ uid: u, ...r })).sort((a, b) => (a.at || 0) - (b.at || 0))), () => fn([]));
    },
    /** Mi registro de miembro (rango, contadores) o null si ya no estoy. */
    watchMyMember(cid, fn) { return S().onValue(fb.ref(`clanMembers/${cid}/${uid()}`), (s) => fn(s.val()), () => fn(null)); },
    /** Mis invitaciones en directo. */
    watchInvitations(fn) {
      return S().onValue(fb.ref(`clanInv/${uid()}`), (s) => fn(Object.entries(s.val() || {}).map(([cid, i]) => ({ cid, ...i })).sort((a, b) => (b.at || 0) - (a.at || 0))), () => fn([]));
    },
    /** Profe: vigila las denuncias (para la pestaña Clanes). */
    watchReports(fn) { return S().onValue(fb.ref('clanReports'), () => { service.listReports().then(fn, () => fn([])); }, () => fn([])); },
    async isMuted() { try { return !!(await get(`mutes/${uid()}`)); } catch { return false; } },
    /**
     * W17: mensaje. body = { text } | { q: 'q1' } | { e: emoteId }. Filtra (chatProblem), respeta el límite local
     * (1 cada 3 s, 15/min), el modo del chat y el silencio. → mid. Lanza ClanError (code 'filter' con el aviso del filtro).
     */
    async sendMessage(cid, body) {
      const m = needMe();
      let payload;
      if (body.text != null) {
        const t = normalizeChat(body.text);
        const pr = chatProblem(t, filterCfg);
        if (pr) fail('filter', pr.msg);
        payload = { t };
      } else if (body.q != null) {
        if (!(content.clans?.chat?.quickPhrases || []).some((x) => x.id === body.q)) fail('invalid', 'Esa frase no existe.');
        payload = { q: body.q };
      } else if (body.e != null) {
        payload = { e: String(body.e) };
      } else fail('invalid', CLAN_MESSAGES.denied);
      const rate = chatRateCheck(sentTimes, Date.now(), content);
      if (!rate.ok) fail('rate');
      const mode = await service.chatMode();
      if (mode === 'off') fail('mode-off');
      if (mode === 'quick' && payload.t != null) fail('mode-quick');
      if (await service.isMuted()) fail('muted');
      let mid = null;
      sentTimes.push(Date.now()); if (sentTimes.length > 30) sentTimes.shift();
      await gapWait(cid);   // justo después de aceptar, ascender… (también cuentan para los 3 s): se espera lo que falte
      await cas(async () => ({ s: (Number((await seqOf(cid)).s) || 0) + 1 }), (st) => {
        mid = key(`clanChat/${cid}`);
        return builders.message({ cid, mid, s: st.s, uid: uid(), nick: m.nick, body: payload, ts: TS() });
      }, { tries: 4, onDenied: async () => { if (!(await get(`clanMembers/${cid}/${uid()}`))) fail('not-member'); } });
      return mid;
    },
    /** Últimos mensajes (los 100 más nuevos), en orden. fn([{ mid, u, n, k, s, at, t|q|e|rid|sc... }]). */
    watchChat(cid, fn, { limit = 100 } = {}) {
      const q = S().query(fb.ref(`clanChat/${cid}`), S().orderByKey(), S().limitToLast(limit));
      return S().onValue(q, (s) => fn(Object.entries(s.val() || {}).map(([mid, x]) => ({ mid, ...x })).sort((a, b) => (a.mid < b.mid ? -1 : 1))), () => fn([]));
    },
    async getChat(cid, { limit = 100 } = {}) {
      const snap = await S().get(S().query(fb.ref(`clanChat/${cid}`), S().orderByKey(), S().limitToLast(limit)));
      return Object.entries(snap.val() || {}).map(([mid, x]) => ({ mid, ...x })).sort((a, b) => (a.mid < b.mid ? -1 : 1));
    },
    watchSeq(cid, fn) { return S().onValue(fb.ref(`clanSeq/${cid}`), (s) => fn(Number(s.val()?.s) || 0), () => fn(0)); },
    /** W21: denunciar un mensaje (lo verá el profe). */
    async report(cid, mid) {
      const msg = await get(`clanChat/${cid}/${mid}`);
      if (!msg) fail('invalid', 'Ese mensaje ya no está.');
      const copy = { u: msg.u, n: msg.n, k: msg.k, at: TS() };
      for (const k of ['t', 'q', 'e']) if (msg[k] != null) copy[k] = msg[k];
      try { await S().set(fb.ref(`clanReports/${cid}/${mid}/${uid()}`), copy); } catch (e) { fail(isDenied(e) ? 'denied' : 'network'); }
    },

    // ---------------------------------------------------------- pedir y donar cartas
    /** Peticiones de cartas del clan: { rid: {...} }. */
    async getRequests(cid) { return (await get(`clanDon/${cid}`)) || {}; },
    watchRequests(cid, fn) { return S().onValue(fb.ref(`clanDon/${cid}`), (s) => fn(s.val() || {}), () => fn({})); },
    /** Milisegundos que faltan para poder pedir (servidor + copia local). */
    async requestWait(bridge = null) {
      const lrq = await get(`players/${uid()}/lrq`);
      return requestCooldownLeft({ lastLocal: bridge?.get().lastRequestAt || 0, lastServer: lrq || 0, now: now(), content });
    },
    /** W18: pedir una carta (Común hasta 10, Especial hasta 3, Épica 1; cada 8 h). → rid */
    async requestCard(cid, cardId, bridge = null) {
      const m = needMe();
      const def = content.cardsById?.[cardId];
      const spec = def ? requestSpec(def.rarity, content) : null;
      if (!spec) fail('not-requestable');
      if (bridge && !bridge.save()?.cards?.[cardId]) fail('not-requestable');
      await bridge?.flush?.();   // [web] el servidor mira que la tenga en su partida
      const wait = await service.requestWait(bridge);
      if (wait > 0) fail('cooldown', `Podrás pedir otra carta dentro de ${formatWait(wait)}.`);
      let rid = null;
      await cas(async () => {
        const [seq, reqs] = await Promise.all([seqOf(cid), get(`clanDon/${cid}`)]);
        const oldOpen = Object.entries(reqs || {}).filter(([, r]) => r?.uid === uid() && r.st === 'open').map(([k]) => k);
        return { s: (Number(seq.s) || 0) + 1, oldOpen };
      }, (st) => {
        rid = key(`clanDon/${cid}`);
        return builders.cardRequest({ cid, rid, mid: key(`clanChat/${cid}`), s: st.s, uid: uid(), nick: m.nick, card: cardId, rarity: def.rarity, max: spec.max, oldOpen: st.oldOpen, ts: TS() });
      }, { tries: 4, onDenied: async () => {
        if (!(await get(`clanMembers/${cid}/${uid()}`))) fail('not-member');
        if ((await service.requestWait(null)) > 0) fail('cooldown');
      } });
      bridge?.markRequest(now());
      return rid;
    },

    /**
     * W19: donar UNA copia, exactamente una vez (§6.3). bridge = createClanSaveBridge(ctx).
     * → { ok: true, reward } | { ok: null, pending: true } (resultado desconocido: se resolverá con resolvePendingDonation).
     * Lanza ClanError con el motivo si no se puede (y no se descuenta nada).
     */
    async donate(cid, rid, bridge) {
      const m = needMe();
      if (bridge.get().pendingDonation) fail('pending', 'Espera, se está enviando tu donación.');
      await bridge?.flush?.();   // [web] la copia sale de la partida guardada en la cuenta
      for (let attempt = 0; attempt < 4; attempt++) {
        const [req, member] = await Promise.all([get(`clanDon/${cid}/${rid}`), get(`clanMembers/${cid}/${uid()}`)]);
        if (!member) fail('not-member');
        if (req?.uid && !(await get(`clanMembers/${cid}/${req.uid}`))) { bridge.clearPending(); fail('donate', 'Ese compañero ya no está en el clan.'); }
        const chk = donationCheck(bridge.save(), req, { uid: uid(), member }, content, now());
        if (!chk.ok) { bridge.clearPending(); fail('donate', chk.reason); }
        // 1) Escritura anticipada en la partida (no se descuenta nada todavía).
        const pending = bridge.get().pendingDonation || { did: key(`clanDonLog/${cid}`), cid, rid, card: req.c, rarity: req.y, to: req.uid, at: Date.now() };
        bridge.setPending(pending);
        // 2) Una sola actualización atómica que las reglas encadenan.
        const p = update(builders.donation({ cid, rid, did: pending.did, uid: uid(), nick: m.nick, req, member, now: now(), ts: TS() }));
        const tracked = p.then(() => 'ok', (e) => (isDenied(e) ? 'denied' : 'error'));
        inflight.set(pending.did, tracked);
        const res = await Promise.race([tracked, sleep(donateTimeoutMs).then(() => 'timeout')]);
        if (res === 'timeout' || res === 'error') {
          // Resultado desconocido: queda pendiente. Si la escritura acaba llegando en esta sesión, se aplica sola.
          tracked.then((r) => { inflight.delete(pending.did); if (r === 'ok') bridge.applyDonation(pending); else if (r === 'denied') bridge.clearPending(pending.did); });
          return { ok: null, pending: true };
        }
        inflight.delete(pending.did);
        if (res === 'ok') return { ok: true, reward: bridge.applyDonation(pending).reward, did: pending.did };
        // 4) Rechazada: nada descontado. Si fue por otro donante a la vez, se relee y se vuelve a intentar.
        bridge.clearPending(pending.did);
        await sleep(30 + Math.floor(Math.random() * 60));
      }
      fail('donate-denied');
      return null;
    },

    /**
     * Resuelve una donación de resultado desconocido (al conectar). → 'none' | 'inflight' | 'applied' | 'dropped'.
     * El registro clanDonLog/$cid/$did existe ⇔ el servidor aceptó la donación.
     */
    async resolvePendingDonation(bridge) {
      const p = bridge.get().pendingDonation;
      if (!p) return 'none';
      if (inflight.has(p.did)) { await inflight.get(p.did); await sleep(0); return bridge.get().pendingDonation ? 'inflight' : (bridge.get().donated[p.did] ? 'applied' : 'dropped'); }
      let logEntry = null;
      try { logEntry = await get(`clanDonLog/${p.cid}/${p.did}`); } catch (e) {
        if (!isDenied(e)) return 'inflight';   // sin red: se intenta más tarde
        logEntry = null;                        // ya no soy miembro (ni se puede leer): no se puede probar → no se descuenta
      }
      if (logEntry && logEntry.f === uid()) { bridge.applyDonation(p); return 'applied'; }
      bridge.clearPending(p.did);
      return 'dropped';
    },

    /** Lee el buzón una vez y mete las copias en la partida (exactamente una vez). → [{ did, c, fn, status }] */
    async claimInbox(bridge, { removeAfter = true } = {}) {
      const snap = await S().get(S().query(fb.ref(`clanInbox/${uid()}`), S().orderByKey(), S().limitToFirst(50)));
      return service._claimItems(snap.val() || {}, bridge, removeAfter);
    },
    async _claimItems(items, bridge, removeAfter = true) {
      const out = [];
      for (const [did, item] of Object.entries(items)) {
        const status = bridge.claim(did, item);
        out.push({ did, c: item.c, fn: item.fn, status });
        if (status !== 'unknown' && removeAfter) { try { await S().remove(fb.ref(`clanInbox/${uid()}/${did}`)); } catch { /* volverá y será «dup» */ } }
      }
      if (Object.keys(items).length < 50) bridge.prune(Object.keys(items));
      return out;
    },
    /** Vigila el buzón (mientras hay conexión). onClaimed([{ did, c, fn, status }]) tras cada lote. */
    watchInbox(bridge, onClaimed = () => {}) {
      let busy = Promise.resolve();
      const q = S().query(fb.ref(`clanInbox/${uid()}`), S().orderByKey(), S().limitToFirst(50));
      return S().onValue(q, (s) => {
        const items = s.val() || {};
        busy = busy.then(() => service._claimItems(items, bridge)).then((r) => { if (r.length) onClaimed(r); }).catch((e) => log(`buzón: ${e?.message || e}`));
      }, () => {});
    },

    // ---------------------------------------------------------- avisos y limpieza
    /** Insignias: fn({ invitations, requests, seq }). rank = mi rango (las solicitudes solo desde Veterano). */
    watchBadges({ cid = null, rank = null } = {}, fn) {
      const st = { invitations: 0, requests: 0, seq: 0 };
      const emit = () => fn({ ...st });
      const offs = [S().onValue(fb.ref(`clanInv/${uid()}`), (s) => { st.invitations = Object.keys(s.val() || {}).length; emit(); }, () => {})];
      if (cid) offs.push(service.watchSeq(cid, (n) => { st.seq = n; emit(); }));
      if (cid && rank >= ROLE.ELDER) offs.push(S().onValue(fb.ref(`clanReq/${cid}`), (s) => { st.requests = Object.keys(s.val() || {}).length; emit(); }, () => {}));
      return () => offs.forEach((f) => f());
    },

    /**
     * Limpieza (§7.5; quien llama decide cada cuánto: como mucho cada 10 min): mensajes de más de 7 días o fuera de los
     * últimos 100, peticiones de cartas de más de 7 días, registros de donación de más de 14 días, solicitudes viejas,
     * mis invitaciones de clanes que ya no existen y fichas de jugadores sin clan de hace más de 180 días. → borrados
     */
    async housekeeping(cid = null, { rank = null } = {}) {
      const t = now(); const D = 24 * 3600 * 1000;
      let removed = 0;
      const rm = async (path) => { try { await S().remove(fb.ref(path)); removed++; } catch { /* sin permiso o ya borrado */ } };
      if (cid) {
        try {
          const seq = await seqOf(cid);
          const snap = await S().get(S().query(fb.ref(`clanChat/${cid}`), S().orderByKey(), S().limitToFirst(30)));
          const minKeep = (cfg.chat?.keepMinHours ?? 24) * 3600 * 1000;   // lo reciente no se borra aunque haya más de 100
          for (const [mid, x] of Object.entries(snap.val() || {})) {
            if (Number(x?.at) < t - (cfg.chat?.maxAgeDays ?? 7) * D || (Number(x?.s) <= (Number(seq.s) || 0) - (cfg.chat?.keep ?? 100) && Number(x?.at) < t - minKeep)) await rm(`clanChat/${cid}/${mid}`);
          }
        } catch { /* nada */ }
        try {
          const reqs = (await get(`clanDon/${cid}`)) || {};
          for (const [rid, r] of Object.entries(reqs)) if (Number(r?.at) < t - DE_CLASE.requestKeepDays * D) await rm(`clanDon/${cid}/${rid}`);
        } catch { /* nada */ }
        try {
          const snap = await S().get(S().query(fb.ref(`clanDonLog/${cid}`), S().orderByKey(), S().limitToFirst(30)));
          for (const [did, l] of Object.entries(snap.val() || {})) if (Number(l?.at) < t - cfg.donations.logKeepDays * D) await rm(`clanDonLog/${cid}/${did}`);
        } catch { /* nada */ }
        if (rank >= ROLE.ELDER) {
          try {
            const reqs = (await get(`clanReq/${cid}`)) || {};
            for (const [u, r] of Object.entries(reqs)) if (Number(r?.at) < t - 7 * D) await rm(`clanReq/${cid}/${u}`);
          } catch { /* nada */ }
        }
      }
      try {
        for (const inv of await service.listInvitations()) if (Number(inv.at) < t - 7 * D || !(await get(`clanMeta/${inv.cid}`))) await rm(`clanInv/${uid()}/${inv.cid}`);
      } catch { /* nada */ }
      try {
        const snap = await S().get(S().query(fb.ref('players'), S().orderByChild('at'), S().endAt(t - (cfg.playerStaleDays || 180) * D), S().limitToFirst(20)));
        for (const u of Object.keys(snap.val() || {})) if (!(await get(`playerClan/${u}`))) await rm(`players/${u}`);
      } catch { /* nada */ }
      return removed;
    },

    // ---------------------------------------------------------- profe (moderación, §8)
    /**
     * Registra este dispositivo como moderador con la CLAVE DEL PROFE (la de las reglas publicadas, §8.1) y pone el candado
     * de códigos la 1.ª vez. code = un código de clase de este dispositivo (solo para reconocerlo en la lista), opcional.
     */
    async registerModerator(teacherKey, code = null) {
      const rec = { k: String(teacherKey || ''), at: TS() };
      if (typeof code === 'string' && /^[A-HJKMNP-Z2-9]{6}$/.test(code)) rec.code = code;
      try { await S().set(fb.ref(`mods/${uid()}`), rec); } catch (e) { fail(isDenied(e) ? 'not-mod' : 'network'); }
      const lock = await get('serverCfg/lockClasses');
      if (lock == null) { try { await S().update(fb.ref('serverCfg'), { lockClasses: true }); } catch { /* nada */ } }
      return true;
    },
    /** ¿Modera este dispositivo? (solo un moderador con la clave actual puede leer la lista mods). */
    async isModerator() { try { await get('mods'); return true; } catch { return false; } },
    async getServerCfg() { const c = (await get('serverCfg')) || {}; return { chat: c.chat || 'free', lockClasses: c.lockClasses === true }; },
    async setChatMode(mode) { if (!['free', 'quick', 'off'].includes(mode)) fail('invalid', 'Modo no válido.'); await S().update(fb.ref('serverCfg'), { chat: mode }); },
    async setLockClasses(on) { await S().update(fb.ref('serverCfg'), { lockClasses: !!on }); },
    async listMods() { return Object.entries((await get('mods')) || {}).map(([u, x]) => ({ uid: u, ...x })); },
    /** Quita un dispositivo con una clave ANTIGUA (las reglas no dejan quitar a quien tiene la clave buena). */
    async removeMod(who) { try { await S().remove(fb.ref(`mods/${who}`)); } catch (e) { fail(isDenied(e) ? 'invalid' : 'network', isDenied(e) ? 'Ese dispositivo tiene la clave actual: para quitarle el permiso, cambia la clave y vuelve a pegar las reglas.' : null); } },
    /** Denuncias agrupadas por mensaje, las más denunciadas primero: [{ cid, mid, count, msg: {u, n, k, t?, q?, e?, at}, reporters, at }]. */
    async listReports() {
      const all = (await get('clanReports')) || {};
      const out = [];
      for (const [cid, byMid] of Object.entries(all)) {
        for (const [mid, reps] of Object.entries(byMid || {})) {
          const list = Object.entries(reps || {});
          if (!list.length) continue;
          const [, first] = list[0];
          out.push({ cid, mid, count: list.length, reporters: list.map(([u]) => u), at: Math.max(...list.map(([, r]) => Number(r.at) || 0)),
            msg: { u: first.u, n: first.n, k: first.k, t: first.t ?? null, q: first.q ?? null, e: first.e ?? null } });
        }
      }
      return out.sort((a, b) => (b.count - a.count) || (b.at - a.at));
    },
    /** Borra un mensaje (y sus denuncias). */
    async deleteMessage(cid, mid) { await update({ [`clanChat/${cid}/${mid}`]: null, [`clanReports/${cid}/${mid}`]: null }); },
    async dismissReports(cid, mid) { await S().remove(fb.ref(`clanReports/${cid}/${mid}`)); },
    async mute(who, nick = '') {
      const rec = { at: TS(), by: uid() };
      if (nick) rec.nick = String(nick).slice(0, 12);
      await S().set(fb.ref(`mutes/${who}`), rec);
    },
    async unmute(who) { await S().remove(fb.ref(`mutes/${who}`)); },
    async listMutes() { return Object.entries((await get('mutes')) || {}).map(([u, x]) => ({ uid: u, ...x })); },
    /** El profe saca a un alumno de un clan (si era el líder, pasa al siguiente; si era el único, se borra el clan). */
    async teacherKick(cid, who) {
      let dissolved = false;
      await cas(async () => {
        const [meta, members, stats, seq] = await Promise.all([get(`clanMeta/${cid}`), get(`clanMembers/${cid}`), get(`clanStats/${cid}`), seqOf(cid)]);
        if (!meta || !members?.[who]) fail('not-member', 'Ese alumno ya no está en el clan.');
        return { meta, members, n: Number(stats?.n) || 0, s: (Number(seq.s) || 0) + 1, openRids: await openRidsOf(cid, who) };
      }, (st) => {
        const others = Object.keys(st.members).filter((u) => u !== who);
        if (!others.length) { dissolved = true; return { ...builders.dissolve({ cid, name: st.meta.name, memberUids: [who] }), [`clanReports/${cid}`]: null }; }
        const succ = st.meta.leader === who ? pickSuccessor(st.members, who) : null;
        return builders.remove({ cid, mid: key(`clanChat/${cid}`), s: st.s, n: st.n, uid: who, actor: { uid: uid(), nick: 'Profe' }, targetNick: st.members[who].nick,
          sc: 'teacher_kick', successor: succ, successorNick: succ ? st.members[succ].nick : null, openRids: st.openRids, ts: TS() });
      }, { tries: 3 });
      return { dissolved };
    },
    /** El profe borra un clan entero (sus miembros quedan sin clan). */
    async deleteClan(cid) {
      const [meta, members] = await Promise.all([get(`clanMeta/${cid}`), get(`clanMembers/${cid}`)]);
      await update({ ...builders.dissolve({ cid, name: meta?.name, memberUids: Object.keys(members || {}) }), [`clanReports/${cid}`]: null });
    },
    /** Housekeeping del profe para todos los clanes. */
    async housekeepingAll() {
      let n = 0;
      for (const cid of Object.keys((await get('clanMeta')) || {})) n += await service.housekeeping(cid, { rank: ROLE.LEADER });
      return n;
    },
  };
  return service;
}
