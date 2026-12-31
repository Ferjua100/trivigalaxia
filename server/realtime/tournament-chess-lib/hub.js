// Torneo de ajedrez · EL HUB: los torneos ABIERTOS, el sitio de cada persona, sus conexiones y quién lo lleva (docs/TORNEO-AJEDREZ.md §5, §7.2 y §8).
// Lo demás, al lado: flow (momentos), cuadro (semifinales, cortitas y final), mesas (trato con tableRooms), views (lo que recibe cada cual), moments, store
// (la base) y prizes (parte C: lo que se paga al llegar a la ceremonia).
//
// Un torneo solo está aquí mientras está abierto: entre jornadas vive en la base y no ocupa nada. Lo que piden los demás archivos del juego:
//   rooms, seats, releaseOwn(key)                lib/shared-seats.js: una persona, un sitio; un código, una sala. Mientras esté abierto dice siempre
//                                                «estás en un torneo», también entre rondas (§7.2)
//   roomInfo(code), roomOf(key)                  routes/online.js, con ?ajedrez=1
//   recover(), serving(), close()                index.js y el apagado. close() va ANTES de que classics.js cierre las mesas (el nombre del módulo, §10)
//   permissionChanged(userId), controlChanged()  lib/hub.js y el panel del profe
//   forgetUser(userId)                           services/accountData.js, antes de borrar la cuenta
//
// TRES PAPELES: quien juega (`tour.people`, por su cuenta), el docente (`tour.host`, solo en clase: no juega) y la pizarra (`tour.boards`: otra conexión
// del docente, que dice `ct_board`). Con amigos lo lleva quien lo creó, que juega. Lo de `host` no va nunca a una conexión de pizarra.
import { ALREADY_ELSEWHERE, CHESS_TOURNAMENT, ERRORS, LIMITS, PLAYING, RESTING, S2C, TIMINGS, createProblem } from '../../../shared/clasicos/ajedrez/torneo-online.js';
import * as R from '../../../shared/clasicos/ajedrez/torneo.js';
import { DEFAULT_EQUIPPED } from '../../../shared/catalog.js';
import { errors } from '../../lib/errors.js';
import { isBadName } from '../../lib/names.js';
import { containsProfanity } from '../../lib/profanity.js';
import { createRng } from '../../lib/rng.js';
import { assertTeacher, rtError } from '../lib/config.js';
import { codeTaken, newCode, releaseElsewhere } from '../lib/shared-seats.js';
import { createCuadro } from './cuadro.js';
import { createFlow } from './flow.js';
import { createMesas } from './mesas.js';
import { createMoments } from './moments.js';
import { createStore } from './store.js';
import { createViews } from './views.js';

const ME = CHESS_TOURNAMENT.hub, MINUTE = 60_000;
/** Los tiempos del torneo, y tres que solo hacen falta aquí: lo que dura un minuto de clase, cada cuánto se vigila y cuánto parado es «otro día» (§10). */
const BASE = Object.freeze({ ...TIMINGS, minuteMs: MINUTE, tickMs: 1000, staleMs: 15 * MINUTE });
// lo que no es tiempo del torneo, sino de los relojes de las mesas (que llevan su propio paso), no se acelera en los tests
const UNSCALED = new Set(['replayMoves', 'netShare', 'movesDays', 'staleDays', 'savedBankMs', 'moreMs', 'turnMs']);
const scaled = (value, factor, key = '') => (UNSCALED.has(key) || key === 'share' ? value : typeof value === 'number' ? Math.max(1, Math.round(value * factor)) : Object.fromEntries(Object.entries(value).map(([k, inner]) => [k, scaled(inner, factor, k)])));
const MESSAGES = Object.freeze({
  notFound: 'No hay ninguna sala con ese código. Revisa que esté bien escrito.', notIn: 'No estás en ningún torneo.', notHost: 'Eso solo lo puede hacer quien lleva el torneo.',
  busy: 'Estás en un torneo. Termínalo o sal de él antes de entrar en otra partida.', gone: 'Ese torneo ya no existe.', over: 'Ese torneo ya ha terminado.', started: 'Ese torneo ya ha empezado.',
  full: 'El torneo está lleno.', many: 'Tienes muchos torneos sin acabar. Termina o borra alguno.', title: 'Ese título no vale. Prueba con otro.', restarting: 'El juego se está actualizando. Volvemos enseguida.',
});
const DELETED = 'Jugador eliminado';

export function createHub(ctx) {
  const envScale = ctx.config?.isProduction ? NaN : Number(process.env.ONLINE_TIME_SCALE);
  const hub = { ctx, closed: false, rng: createRng(), scale: 1, timings: BASE, rooms: new Map(), seats: new Map(), byId: new Map(), timers: new Set(), invites: new Map(), prizes: null };
  const { control, users } = ctx.services, online = () => ctx.services.online;
  let ticker = null;

  // ───────── temporizadores y envío ─────────
  /** Programa `fn`. Un fallo dentro se registra y no tumba el servidor; con `tour`, se cancela solo al cerrarlo. */
  hub.later = (ms, fn, tour = null) => {
    let timer = null;
    const handle = { cancel() { clearTimeout(timer); hub.timers.delete(handle); tour?.timers.delete(handle); } };
    if (hub.closed || tour?.dead) return handle;
    timer = setTimeout(() => {
      hub.timers.delete(handle); tour?.timers.delete(handle);
      if (hub.closed || tour?.dead) return;
      try { fn(); } catch (err) { ctx.log.error('torneo de ajedrez: fallo en un temporizador:', err); }
    }, Math.max(0, ms));
    timer.unref();
    hub.timers.add(handle); tour?.timers.add(handle);
    return handle;
  };
  hub.guard = (tour, what, fn) => { try { return fn(); } catch (err) { ctx.log.error(`torneo de ajedrez ${tour?.code ?? ''}: fallo al ver que ${what}:`, err); return undefined; } };
  /** `{ scale }` multiplica todos los tiempos; lo demás son cambios sueltos. Para los tests. */
  hub.setTimings = ({ scale, ...patch } = {}) => {
    if (scale !== undefined) Object.assign(hub, { scale, timings: scaled(BASE, scale) });
    const next = { ...hub.timings };
    for (const [key, value] of Object.entries(patch)) { if (!(key in BASE)) throw new TypeError(`timings: «${key}» no existe`); next[key] = value !== null && typeof value === 'object' ? { ...next[key], ...value } : value; }
    hub.timings = next;
    watch();
    return hub.timings;
  };
  function watch() {
    clearInterval(ticker);
    if (hub.closed) return;
    ticker = setInterval(() => { for (const tour of [...hub.rooms.values()]) hub.guard(tour, 'pasa el tiempo', () => hub.flow.tick(tour)); sweepInvites(); }, Math.max(20, hub.timings.tickMs));
    ticker.unref();
  }

  /** Lo que se está atendiendo: el primer mensaje de tipo `reply` a esa conexión lleva su `rid` de vuelta. */
  let asking = null;
  hub.attend = (conn, msg, reply, fn) => {
    if (hub.closed) throw rtError('server_restarting', MESSAGES.restarting, 503);
    if (!conn.chessTournament) throw errors.clientOutdated();
    asking = { conn, rid: typeof msg.rid === 'string' || typeof msg.rid === 'number' ? msg.rid : null, reply };
    try {
      fn(conn, msg);
      if (asking && asking.rid !== null && reply === S2C.state) { const target = targetOf(conn); if (target) sendState(target.tour, target.to); }      // quien pregunta con `rid` espera su respuesta, aunque nada haya cambiado
    } finally { asking = null; }
  };
  hub.send = (conn, msg) => {
    if (!conn?.open) return;
    // si lo que pidió le deja fuera (acabar por hoy, terminar sin final), su respuesta es ese `ct_left`
    if (asking?.conn !== conn || (asking.reply !== msg.t && !(msg.t === S2C.left && asking.reply === S2C.state))) { conn.send(msg); return; }
    const { rid } = asking;
    asking = null;
    conn.send(rid === null ? msg : { ...msg, rid });
  };

  // ───────── quién está ─────────
  hub.peopleHere = (tour) => [...tour.people.values()].filter((p) => p.here && !p.gone);
  hub.boardsOf = (tour) => [...tour.boards.values()].filter((b) => b.conn.open);
  /** Todos los destinos con conexión: quien juega, el docente y las pizarras. */
  const targets = (tour) => [...[...tour.people.values()].filter((p) => p.conn?.open), ...(tour.host?.conn?.open ? [tour.host] : []), ...hub.boardsOf(tour)];
  hub.connsOf = (tour) => targets(tour).map((to) => to.conn);
  /** El destino que lleva ESTA conexión: su sitio, o una pizarra. */
  function targetOf(conn) {
    const seat = hub.seats.get(conn.key);
    if (seat?.member.conn === conn) return { tour: seat.room, to: seat.member };
    for (const tour of hub.rooms.values()) { const board = tour.boards.get(conn); if (board) return { tour, to: board }; }
    return null;
  }
  /** Quiénes reciben tableros en pequeño, y cuáles (`looks`: null, todos). Quien juega, solo los que ha pedido; en las semifinales y la final, si no juega, esas mesas vienen ya elegidas. */
  hub.watchers = (tour) => {
    const out = [...hub.boardsOf(tour), ...(tour.host?.conn?.open ? [tour.host] : [])].map((to) => ({ conn: to.conn, looks: to.looks ?? null }));
    const cup = ['semis', 'final'].includes(tour.phase) ? new Set(tour.tables.filter((x) => x.cup).map((x) => x.n)) : null;
    for (const p of tour.people.values()) {
      if (!p.conn?.open) continue;
      const mine = tour.tables.find((x) => x.state === 'playing' && (x.white === p.id || x.black === p.id)), looks = p.looks ?? (cup && !mine ? cup : null);
      if (looks?.size) out.push({ conn: p.conn, looks });
    }
    return out;
  };

  function sendState(tour, to, shared) {
    const people = to.peopleSeq !== tour.peopleSeq && (tour.people.size > 0 || (to.role === 'host' && hub.views.absentOf(tour).length > 0));      // recién abierto no hay nadie, pero el docente ya ve quién falta
    if (people) to.peopleSeq = tour.peopleSeq;
    hub.send(to.conn, hub.views.stateFor(tour, { role: to.role, person: to.role === 'player' ? to : null, people }, shared));
  }
  /** `ct_state` a todo el mundo (o solo a esos), a cada cual lo suyo. */
  hub.tell = (tour, only = null) => {
    if (tour.dead) return;
    if (!only) { tour.soon?.cancel(); tour.soon = null; }
    const shared = hub.views.shared(tour);
    for (const to of only ?? targets(tour)) if (to.conn?.open) sendState(tour, to, shared);
  };
  /** … dentro de un momento: los cambios se juntan (§8.6). En la sala de espera, más: al entrar 40 a la vez no van 40 listas a 40 personas. */
  hub.tellSoon = (tour) => { if (!tour.dead) tour.soon ??= hub.later(tour.phase === 'lobby' ? hub.timings.lobbyStateMs : hub.timings.stateMs, () => { tour.soon = null; hub.tell(tour); }, tour); };

  // ───────── permisos ─────────
  const switchesOn = (kind) => CHESS_TOURNAMENT.switches[kind].every((id) => control.isModeOn(id));
  const assertOn = (kind) => { if (!switchesOn(kind)) throw rtError('mode_off', `${RESTING}.`, 403); };
  const fresh = (conn) => { const user = online().freshUser(conn); if (!user) throw errors.unauthorized(); online().assertAllowed(user, 'room'); return user; };
  const faceOf = (user) => ({ avatar: user.equipped?.avatar || DEFAULT_EQUIPPED.avatar, frame: user.equipped?.frame || DEFAULT_EQUIPPED.frame, title: user.equipped?.title || DEFAULT_EQUIPPED.title, guide: user.equipped?.guide || 'lumi' });
  const leads = (tour, key) => (tour.kind === 'class' ? tour.host?.key === key : key === `u${tour.hostUserId}`);
  /** El torneo que lleva esa conexión (desde los mandos, o desde la pizarra con una sola pantalla). Lanza si no lleva ninguno. */
  hub.bossOf = (conn) => {
    const tour = hub.seats.get(conn.key)?.room;
    if (!tour) throw rtError('not_in_room', MESSAGES.notIn, 409);
    if (!leads(tour, conn.key)) throw rtError('not_host', MESSAGES.notHost, 403);
    if (tour.kind === 'class') assertTeacher(ctx, conn.userId);
    return tour;
  };
  /** Solo el docente: poner resultados, parar un reloj, elegir si falta alguien. Con amigos no lo hace nadie (§6.4). */
  hub.teacherOf = (conn) => { const tour = hub.bossOf(conn); if (tour.kind !== 'class') throw rtError('not_host', 'Eso solo se puede en un torneo de clase.', 403); return tour; };

  // ───────── crear y abrir ─────────
  /** `ct_create`: el torneo existe, aún cerrado. @returns {number} su id */
  hub.create = (conn, data) => {
    const user = fresh(conn), problem = createProblem(data, ctx.now());
    if (problem) throw errors.validation(problem.message, { field: problem.field });
    const { kind } = data, title = (data.title ?? '').trim();
    if (kind === 'class') assertTeacher(ctx, user.id);
    assertOn(kind);
    if (title && (containsProfanity(title) || isBadName(title))) throw errors.validation(MESSAGES.title, { field: 'title' });
    const groupId = kind === 'class' ? data.groupId ?? null : null;
    if (groupId !== null && !hub.store.ownsGroup(groupId, user.id)) throw errors.notFound('No encontramos esa clase.');
    if (groupId !== null && hub.store.unfinishedOfGroup(groupId) >= LIMITS.groupUnfinished) throw rtError('ct_two', ERRORS.ct_two);
    if (hub.store.unfinishedOfHost(user.id) >= LIMITS.hostUnfinished) throw rtError('ct_many', MESSAGES.many);
    const days = data.mode === 'days', lesson = kind === 'class' && days ? data.lesson ?? R.LESSON.usual : R.LESSON.usual;
    if (kind === 'class' && days && data.perDay === undefined && data.lesson !== undefined && !R.fits(R.dayMinutes(1, data.minutes), lesson)) throw errors.validation(`Con encender, ${R.SETUP + R.dayMinutes(1, data.minutes)} min: no cabe.`, { field: 'minutes' });
    const perDay = days ? data.perDay ?? (kind === 'class' ? R.fitDay(lesson).perDay : 2) : 1;
    if (kind === 'class' && days && !R.fits(R.dayMinutes(perDay, data.minutes), lesson)) throw errors.validation(`Con encender, ${R.SETUP + R.dayMinutes(perDay, data.minutes)} min: no cabe.`, { field: 'minutes' });
    return hub.store.create({ kind, hostUserId: user.id, groupId, title, mode: data.mode, days: days ? [...data.days].sort().join('') : '', perDay, rounds: data.rounds ?? null, lesson, minutes: data.minutes, help: data.help });
  };

  const personOf = (row, user) => ({ id: row.id, key: `u${row.id}`, role: 'player', luck: row.luck, gone: Boolean(row.gone), username: user?.username ?? DELETED, equipped: user ? faceOf(user) : faceOf({}), conn: null, here: false, awayAt: null, peopleSeq: 0, looks: null, deleted: !user });
  /** El torneo, tal como está en la base, listo para abrirse. Las faltas no tienen línea: las rehace views con fromBase(). */
  function build({ row, cup, players, lines }) {
    const started = row.round >= 1, first = new Set(lines.filter((l) => l.round === 1).flatMap((l) => [l.white, l.black, l.rest]).filter((id) => id !== undefined && id !== null)), cupRounds = new Set(lines.filter((l) => l.cup === 'semi' || l.cup === 'final').map((l) => l.round));
    const tour = {
      id: row.id, code: null, kind: row.kind, mode: row.mode, title: row.title, groupId: row.group_id, hostUserId: row.host_user_id, days: [...row.days].map(Number), perDay: row.per_day, lesson: row.lesson, minutes: row.minutes, help: Boolean(row.help),
      state: row.state, round: row.round, closed: row.round, rounds: started ? row.rounds : null, want: started ? null : row.rounds, semis: null, extra: 0, finishedAt: row.finished_at ?? null,
      people: new Map(players.map((p) => [p.id, personOf(p, users.getById(p.id))])), host: null, boards: new Map(), log: lines.filter((l) => l.round <= row.round), tables: [], lastTables: null, resting: null, cup: hub.cuadro.fromJson(cup), plan: null,
      mates: lines.filter((l) => l.reason === 'mate').length, moments: [], shown: new Set(), finale: null, champion: null, medals: null, prizes: null, inRound: new Set(), lateWaiting: null, kindNow: null, roundAt: null, roundMins: row.minutes,
      phase: 'lobby', stage: 'rounds', phaseEndsAt: null, timer: null, leftMs: null, paused: null, reveal: false, undo: null, missing: null, wait: null, today: null, ending: null, off: false, over: null, dayPeople: new Set(),
      timers: new Set(), soon: null, dead: false, peopleSeq: 1, emptyAt: null, dirty: new Set(), boardsTimer: null,
    };
    if (started) { tour.semis = tour.cup ? Boolean(tour.cup.semis) : R.hasCup(first.size); tour.extra = new Set(lines.filter((l) => l.round > (row.rounds ?? Infinity) && !cupRounds.has(l.round)).map((l) => l.round)).size; tour.plan = hub.flow.planOf(tour); }
    return tour;
  }
  function register(tour, code) {
    tour.code = code;
    hub.rooms.set(code, tour); hub.byId.set(tour.id, tour);
    if (tour.kind === 'class' && tour.hostUserId !== null) tour.host = { key: `u${tour.hostUserId}`, role: 'host', userId: tour.hostUserId, conn: null, here: false, awayAt: null, peopleSeq: 0, looks: null };
    hub.mesas.attach(tour);
  }
  function enroll(tour, user) {
    const luck = Math.floor(hub.rng() * 1_000_000_000);
    hub.store.addPlayer(tour.id, user.id, luck);
    const person = personOf({ id: user.id, luck, gone: 0 }, user);
    tour.people.set(user.id, person);
    tour.peopleSeq += 1;
    if (tour.code) hub.mesas.reserve(tour, hub.mesas.need(hub.views.activeIds(tour).length));
    return person;
  }

  /** `ct_open`: quien lo creó abre el día. Da un código nuevo. A la clase conectada le sale «¡Empieza la ronda 3!», con «Entrar». */
  hub.open = (conn, id) => {
    const user = fresh(conn), live = hub.byId.get(id);
    if (live) { if (!leads(live, conn.key)) throw rtError('not_host', MESSAGES.notHost, 403); sit(live, live.kind === 'class' ? live.host : live.people.get(user.id), conn); return live; }
    const data = hub.store.load(id);
    if (!data) throw errors.notFound(MESSAGES.gone);
    if (data.row.host_user_id !== user.id) throw rtError('not_host', MESSAGES.notHost, 403);
    if (data.row.state === 'done' || data.row.state === 'stopped') throw rtError('wrong_phase', MESSAGES.over);
    if (data.row.kind === 'class') assertTeacher(ctx, user.id);
    assertOn(data.row.kind);
    // un torneo suyo ya acabado, que solo seguía a la vista (la Copa en la pizarra), no cuenta como abierto: se cierra al abrir otro
    for (const old of [...hub.rooms.values()]) if (old.over && old.hostUserId === user.id) { old.boards.delete(conn); for (const m of [old.host, ...old.people.values()]) if (m?.conn === conn) m.conn = null; hub.closeTour(old, 'finished'); }      // a esta conexión no hay que avisarle: es la que abre el otro
    const size = data.row.group_id === null ? 0 : hub.store.groupIds(data.row.group_id).length, need = hub.mesas.need(Math.max(size, data.players.filter((p) => !p.gone).length));
    if (hub.rooms.size >= LIMITS.open || !hub.mesas.fits(need)) throw rtError('ct_full', ERRORS.ct_full, 503);      // reserva sitio para sus mesas: si no hay, no se abre
    if (data.row.group_id !== null && [...hub.rooms.values()].filter((t) => t.groupId === data.row.group_id).length >= LIMITS.groupOpen) throw rtError('ct_has_open', ERRORS.ct_has_open);
    releaseSeat(conn.key);
    // si quedó algo «en juego» de una vez que no se pudo recuperar, es una partida a medias como otra cualquiera
    for (const line of data.lines.filter((l) => l.state === 'playing')) { Object.assign(line, { state: 'saved' }); hub.store.putGame(id, line); }
    const tour = build(data);
    register(tour, newCode(ctx));
    tour.groupSize = size;
    tour.classmates = tour.groupId === null || tour.round > 0 ? [] : hub.store.groupIds(tour.groupId).map((uid) => users.getById(uid)).filter((u) => u && u.onlinePermission !== 'off').map((u) => ({ id: u.id, username: u.username, equipped: faceOf(u) }));
    hub.mesas.reserve(tour, need);
    const member = tour.kind === 'class' ? tour.host : tour.people.get(user.id) ?? enroll(tour, user);
    hub.flow.openDay(tour);
    sit(tour, member, conn);
    announce(tour);
    return tour;
  };
  /** A la clase conectada, al abrir el día. No interrumpe nada: es un aviso, y solo a quien sabe lo que es (?ajedrez=1). */
  function announce(tour) {
    if (tour.groupId === null) return;
    const msg = { t: S2C.opened, id: tour.id, code: tour.code, kind: tour.kind, title: tour.title, round: tour.round + 1, stage: tour.stage };
    for (const id of hub.store.groupIds(tour.groupId)) for (const c of ctx.gateway.connectionsOfUser(id)) if (c.chessTournament && !hub.seats.has(c.key)) c.send(msg);
  }

  // ───────── sitios ─────────
  const releaseSeat = (key, except = null) => { releaseElsewhere(ctx, key, ME); hub.releaseOwn(key, { except }); };
  /** Suelta lo que tenga AQUÍ esa identidad… que no se puede: mientras el torneo esté abierto, «estás en un torneo» (§7.2). */
  hub.releaseOwn = (key, { except = null } = {}) => {
    const seat = hub.seats.get(key);
    if (!seat || seat.room === except) return;
    const knows = ctx.gateway.connectionsOfKey(key).every((conn) => conn.chessTournament);
    throw rtError('already_in_room', knows ? MESSAGES.busy : ALREADY_ELSEWHERE, 409, knows ? { code: seat.room.code, game: CHESS_TOURNAMENT.game } : undefined);
  };
  /** Sienta a alguien con esa conexión. Aquí acaban todas las entradas y vueltas; la otra pantalla que lo tuviera abierto se entera. */
  function sit(tour, member, conn) {
    const previous = member.conn;
    if (previous && previous !== conn && previous.open) previous.send({ t: S2C.left, code: tour.code, reason: 'elsewhere' });
    tour.boards.delete(conn);
    Object.assign(member, { conn, here: true, awayAt: null, peopleSeq: 0, looks: null });
    hub.seats.set(member.key, { room: tour, member });
    if (member.role === 'player') hub.flow.returned(tour, member);
    if (tour.dead) return;
    hub.tell(tour, [member]);
    hub.tellSoon(tour);
  }
  /** `ct_join`: por su número (la clase, o quien ya está apuntado) o con el código. */
  hub.join = (conn, { id = null, code = null }) => {
    const user = fresh(conn), tour = code !== null ? hub.rooms.get(code) : hub.byId.get(id);
    if (!tour) {
      const data = id !== null ? hub.store.load(id) : null;
      if (data && ['waiting', 'playing'].includes(data.row.state) && (hub.store.isPlayer(id, user.id) || (data.row.group_id !== null && hub.store.inGroup(data.row.group_id, user.id)))) throw rtError('ct_closed', ERRORS.ct_closed);
      throw rtError('room_not_found', code !== null ? MESSAGES.notFound : MESSAGES.gone, 404);
    }
    if (tour.over) throw rtError('wrong_phase', MESSAGES.over);
    if (tour.host?.key === conn.key) { releaseSeat(conn.key, tour); sit(tour, tour.host, conn); return tour; }
    let person = tour.people.get(user.id) ?? null;
    if (!person) {
      if (tour.kind === 'class' && tour.groupId !== null && !hub.store.inGroup(tour.groupId, user.id)) throw rtError('ct_class_only', ERRORS.ct_class_only, 403);
      if (code === null && tour.groupId === null) throw rtError('room_not_found', MESSAGES.gone, 404);      // sin clase, solo con el código
      if (tour.kind === 'friends' && tour.round > 0) throw rtError('game_in_progress', MESSAGES.started);
      if (tour.phase === 'ceremony') throw rtError('wrong_phase', MESSAGES.over);
      if (hub.views.activeIds(tour).length >= CHESS_TOURNAMENT.max[tour.kind] || tour.people.size > CHESS_TOURNAMENT.max.class) throw rtError('room_full', MESSAGES.full);
      if (!hub.mesas.fits(hub.mesas.need(hub.views.activeIds(tour).length + 1) - (tour.reserved ?? 0))) throw rtError('ct_full', ERRORS.ct_full, 503);
      releaseSeat(conn.key, tour);
      person = enroll(tour, user);
    } else {
      releaseSeat(conn.key, tour);
      if (person.gone) { person.gone = false; hub.store.setGone(tour.id, user.id, false); }
    }
    hub.invites.delete(`${tour.id}:${user.id}`);
    sit(tour, person, conn);
    return tour;
  };
  /** `ct_resume`: tras recargar o reconectar. */
  hub.resume = (conn, code) => {
    const seat = hub.seats.get(conn.key);
    if (seat && (code === null || seat.room.code === code)) { sit(seat.room, seat.member, conn); return seat.room; }
    if (code !== null && hub.rooms.has(code)) return hub.join(conn, { code });
    throw rtError('not_in_room', MESSAGES.notIn, 409);
  };
  /** `ct_board`: esta conexión es la pizarra. Solo quien lleva un torneo de clase. Recibe todo menos `you` y `host`. */
  hub.board = (conn, code) => {
    const tour = hub.rooms.get(code);
    if (!tour) throw rtError('room_not_found', MESSAGES.notFound, 404);
    if (tour.kind !== 'class' || tour.host?.key !== conn.key) throw rtError('not_host', MESSAGES.notHost, 403);
    assertTeacher(ctx, conn.userId);
    releaseSeat(conn.key, tour);
    hub.seats.set(conn.key, { room: tour, member: tour.host });
    if (tour.host.conn === conn) Object.assign(tour.host, { conn: null, here: false, awayAt: ctx.now() });
    const board = { conn, role: 'board', peopleSeq: 0, looks: null };
    tour.boards.set(conn, board);
    tour.emptyAt = null;
    hub.tell(tour, [board]);
    conn.send(hub.mesas.boards(tour));
    return tour;
  };
  /** `ct_leave`. Quien juega deja su sitio (si estaba en una partida, gana la otra persona); con `forGood`, ya no se le cuenta más. El torneo sigue sin el docente. */
  hub.leave = (conn, forGood = false) => {
    for (const tour of hub.rooms.values()) {
      if (!tour.boards.delete(conn)) continue;
      hub.send(conn, { t: S2C.left, code: tour.code, reason: 'left' });
      if (!tour.host.conn && !boardsOfKey(tour, conn.key) && hub.seats.get(conn.key)?.member === tour.host) hub.seats.delete(conn.key);
      return;
    }
    const seat = hub.seats.get(conn.key);
    if (!seat) throw rtError('not_in_room', MESSAGES.notIn, 409);
    const { room: tour, member } = seat;
    if (member.conn !== conn) hub.send(conn, { t: S2C.left, code: tour.code, reason: 'left' });
    drop(tour, member, 'left', forGood);
  };
  const boardsOfKey = (tour, key) => [...tour.boards.keys()].filter((c) => c.key === key && c.open).length;
  function drop(tour, member, reason, forGood = false) {
    hub.send(member.conn, { t: S2C.left, code: tour.code, reason });
    Object.assign(member, { conn: null, here: false, awayAt: ctx.now() });
    if (hub.seats.get(member.key)?.member === member && !(member.role === 'host' && boardsOfKey(tour, member.key))) hub.seats.delete(member.key);      // con la pizarra abierta, el docente sigue teniendo su sitio
    if (member.role !== 'player') { hub.tellSoon(tour); return; }
    tour.dayPeople?.delete(member.id);
    if (forGood) { member.gone = true; hub.store.setGone(tour.id, member.id, true); }
    hub.guard(tour, 'alguien se va', () => hub.flow.left(tour, member));
    if (tour.missing) hub.guard(tour, 'alguien se va', () => hub.flow.returned(tour, member));
    hub.tellSoon(tour);
  }
  /** Quien juega queda libre (el torneo ha acabado); el docente y la pizarra siguen viendo la Copa. */
  hub.release = (tour, reason) => {
    for (const person of tour.people.values()) {
      hub.send(person.conn, { t: S2C.left, code: tour.code, reason });
      if (hub.seats.get(person.key)?.member === person) hub.seats.delete(person.key);
      Object.assign(person, { conn: null, here: false });
    }
  };
  /** Cierra un torneo abierto: avisa, suelta los sitios y las mesas y cancela sus temporizadores. Lo que haya que guardar ya está guardado. */
  hub.closeTour = (tour, reason) => {
    if (tour.dead) return;
    const all = targets(tour);
    tour.dead = true;
    for (const handle of [...tour.timers]) handle.cancel();
    for (const to of all) hub.send(to.conn, { t: S2C.left, code: tour.code, reason });
    for (const member of [...tour.people.values(), ...(tour.host ? [tour.host] : [])]) if (hub.seats.get(member.key)?.room === tour) hub.seats.delete(member.key);
    hub.mesas.detach(tour);
    hub.rooms.delete(tour.code); hub.byId.delete(tour.id);
    for (const key of [...hub.invites.keys()]) if (key.startsWith(`${tour.id}:`)) hub.invites.delete(key);
  };

  // ───────── la base ─────────
  /** Lo del torneo, con `live`: abierto ahora. Se escribe al empezar y acabar cada mesa y cada momento (§10). */
  hub.persist = (tour) => { if (!tour.dead) hub.store.save(tour, { live: tour.over ? null : hub.flow.snapshot(tour), cup: hub.cuadro.toJson(tour.cup), finishedAt: tour.finishedAt ?? null }); };
  /** … y sin `live`: cerrado hasta otro día (o para siempre). */
  hub.shelve = (tour) => hub.store.save(tour, { live: null, cup: hub.cuadro.toJson(tour.cup), finishedAt: tour.finishedAt ?? null });
  /** Lo que cobra cada cual, una vez: lo decide y lo apunta la parte C (`prizes.pay(tournamentId)`). @returns {Map<number, object>|null} */
  hub.pay = (tour) => {
    const podium = tour.champion ? { champion: tour.champion, silver: tour.medals.silver, bronze: tour.medals.bronze } : { champion: null, silver: null, bronze: [] };
    const paid = hub.guard(tour, 'se pagan los premios', () => hub.prizes?.pay(tour.id, podium)) ?? null;
    if (!paid) return null;
    const list = paid instanceof Map ? [...paid] : Array.isArray(paid) ? paid.map((p) => [p.userId ?? p.id, p]) : Object.entries(paid).map(([id, p]) => [Number(id), p]);
    return new Map(list.map(([id, p]) => [id, { coins: p.coins ?? 0, xp: p.xp ?? 0, finish: Boolean(p.finish), cup: Boolean(p.cup), place: p.place ?? null, why: p.why ?? null }]));
  };

  // ───────── mirar, invitar ─────────
  /** `ct_look`: qué mesas quiere ver en pequeño (5 como mucho). Al empezar a mirar llegan enteras. */
  hub.look = (conn, ns) => {
    const target = targetOf(conn);
    if (!target) throw rtError('not_in_room', MESSAGES.notIn, 409);
    const { tour, to } = target, all = to.role !== 'player';
    to.looks = ns.length ? new Set(ns) : null;
    hub.send(conn, hub.mesas.boards(tour, to.looks ?? (all ? null : new Set())));
  };
  /** `ct_invite`: con amigos, mientras se espera el primer día. Se acepta con `ct_join { code }`. */
  hub.invite = (conn, userId) => {
    const seat = hub.seats.get(conn.key), tour = seat?.room;
    if (!tour || seat.member.conn !== conn) throw rtError('not_in_room', MESSAGES.notIn, 409);
    if (tour.kind !== 'friends' || tour.phase !== 'lobby' || tour.round > 0) throw rtError('wrong_phase', 'Ahora no se puede invitar.');
    const from = fresh(conn), other = users.getById(userId);
    if (!other || !ctx.services.friends?.areFriends(from.id, userId)) throw errors.forbidden('Solo puedes invitar a tus amigos.');
    if (other.onlinePermission === 'off') throw errors.forbidden('Ahora no puede jugar en línea.');
    if ([...hub.invites.keys()].filter((key) => key.startsWith(`${tour.id}:`)).length >= LIMITS.invites) throw errors.rateLimited('Has invitado a mucha gente. Espera un poquito.');
    const expiresAt = ctx.now() + hub.timings.inviteMs;
    hub.invites.set(`${tour.id}:${userId}`, expiresAt);
    for (const c of ctx.gateway.connectionsOfUser(userId)) if (c.chessTournament) c.send({ t: S2C.invite, id: tour.id, code: tour.code, from: { id: from.id, username: from.username, equipped: faceOf(from) }, expiresAt });
    hub.send(conn, { t: S2C.inviteSent, id: tour.id, userId, expiresAt });
  };
  function sweepInvites() { const at = ctx.now(); for (const [key, until] of hub.invites) if (until < at) hub.invites.delete(key); }

  // ───────── conexiones ─────────
  hub.disconnected = (conn) => {
    if (hub.closed) return;
    for (const tour of hub.rooms.values()) tour.boards.delete(conn);
    const seat = hub.seats.get(conn.key);
    if (seat?.member.conn !== conn) return;
    const { room: tour, member } = seat;
    Object.assign(member, { conn: null, here: false, awayAt: ctx.now() });
    if (member.role === 'player') hub.guard(tour, 'se va una conexión', () => hub.flow.dropped(tour, member));
    hub.tellSoon(tour);
  };

  // ───────── cambios desde fuera ─────────
  /** El profe ha encendido o apagado algo: sin los interruptores que mandan, la ronda empezada termina y el torneo se guarda (§5). */
  hub.controlChanged = () => {
    if (hub.closed) return;
    for (const tour of [...hub.rooms.values()]) {
      tour.off = !switchesOn(tour.kind);
      if (tour.off && !tour.over && tour.phase !== 'pairs' && tour.phase !== 'ceremony' && !PLAYING.includes(tour.phase)) hub.guard(tour, 'se apaga el ajedrez', () => hub.flow.closeDay(tour, 'mode_off'));
    }
  };
  /** Ha cambiado el permiso en línea de esa cuenta: con «nada», sale del torneo como de las demás salas. */
  hub.permissionChanged = (userId) => {
    if (hub.closed) return;
    const seat = hub.seats.get(`u${userId}`);
    if (seat && users.getById(userId)?.onlinePermission === 'off') drop(seat.room, seat.member, 'not_allowed');
  };
  /** Se va a borrar una cuenta: sale de su mesa y del torneo, y sus partidas quedan sin nombre. Si lo llevaba y estaba abierto, se cierra y paga (§9.2). */
  hub.forgetUser = (userId) => {
    for (const key of [...hub.invites.keys()]) if (key.endsWith(`:${userId}`)) hub.invites.delete(key);
    for (const tour of [...hub.rooms.values()]) {
      if (tour.hostUserId === userId) { tour.title = ''; hub.store.clearTitle(tour.id); hub.guard(tour, 'se borra la cuenta de quien lo lleva', () => hub.flow.stop(tour, 'deleted')); continue; }
      const person = tour.people.get(userId);
      if (!person) continue;
      drop(tour, person, 'left', true);
      Object.assign(person, { username: DELETED, equipped: faceOf({}), deleted: true });
      tour.peopleSeq += 1;
      hub.tellSoon(tour);
    }
  };

  // ───────── consultas ─────────
  /** Para «unirse» (GET /api/online/rooms/:code, con ?ajedrez=1), o null. */
  hub.roomInfo = (code) => {
    const tour = hub.rooms.get(code);
    if (!tour) return null;
    const players = hub.views.activeIds(tour).length, max = CHESS_TOURNAMENT.max[tour.kind], reason = tour.over || tour.phase === 'ceremony' ? 'finished' : tour.kind === 'friends' && tour.round > 0 ? 'in_progress' : players >= max ? 'full' : null;
    return { game: CHESS_TOURNAMENT.game, code, mode: CHESS_TOURNAMENT.game, kind: tour.kind, phase: tour.phase, title: tour.title || CHESS_TOURNAMENT.name, hostName: tour.hostUserId === null ? null : users.getById(tour.hostUserId)?.username ?? null, players, maxPlayers: max, guestsAllowed: false, joinable: reason === null, reason };
  };
  /** El torneo abierto de esa identidad, para «Tu partida sigue en marcha» (GET /api/online, con ?ajedrez=1), o null. */
  hub.roomOf = (key) => {
    const seat = hub.seats.get(key);
    return seat ? { code: seat.room.code, mode: CHESS_TOURNAMENT.game, game: CHESS_TOURNAMENT.game, kind: seat.room.kind, phase: seat.room.phase, role: seat.member.role } : null;
  };
  hub.isOpen = (id) => hub.byId.has(id);
  /** Quien lo creó ha cambiado algo por REST (título, días, rondas al día, lo que dura la clase, minutos): el torneo abierto lo relee. Los minutos valen desde la ronda siguiente. */
  hub.refresh = (id) => {
    const tour = hub.byId.get(id), row = tour ? hub.store.load(id)?.row : null;
    if (!row) return;
    Object.assign(tour, { title: row.title, days: [...row.days].map(Number), perDay: row.per_day, lesson: row.lesson, minutes: row.minutes });
    if (tour.today && tour.phase === 'lobby') tour.today.allow = tour.perDay;
    hub.tellSoon(tour);
  };
  hub.stats = () => ({ rooms: hub.rooms.size, seats: hub.seats.size, timers: hub.timers.size, tables: hub.mesas.size(), invites: hub.invites.size });

  // ───────── las piezas ─────────
  hub.store = createStore(hub);
  hub.views = createViews(hub);
  hub.cuadro = createCuadro(hub);
  hub.mesas = createMesas(hub);
  hub.moments = createMoments(hub);
  hub.flow = createFlow(hub);
  if (envScale > 0 && Number.isFinite(envScale)) hub.setTimings({ scale: envScale });
  watch();

  // ───────── arranque y apagado (§10) ─────────
  /** Al arrancar, DESPUÉS de tableRooms.recover(): cada torneo que estaba abierto vuelve con sus mesas rehechas. Más de 15 minutos parado: queda guardado para otro día. */
  hub.recover = () => {
    for (const id of hub.store.liveIds()) {
      hub.guard(null, `vuelve el torneo ${id}`, () => {
        const data = hub.store.load(id), { live } = data, tour = build(data);
        if (!live?.phase || ctx.now() - (live.at ?? 0) > hub.timings.staleMs || live.phase === 'lobby') {
          // no se pierde nada: lo que estaba en juego queda guardado, y se abre cuando se quiera
          for (const line of data.lines.filter((l) => l.state === 'playing')) hub.store.putGame(id, { ...line, state: 'saved', bank: line.cup || tour.kind === 'friends' || !line.bank ? line.bank : line.bank.map((ms) => Math.min(ms, TIMINGS.savedBankMs)) });
          if (live?.resting !== null && live?.resting !== undefined && live.closed < tour.round) hub.store.putGame(id, { round: tour.round, rest: live.resting });
          hub.shelve(tour);
          return;
        }
        register(tour, live.code && !codeTaken(ctx, live.code) ? live.code : newCode(ctx));
        // quien estaba dentro sigue teniendo su sitio: vuelve con `ct_resume`, y mientras no puede sentarse en otra sala
        for (const pid of new Set([...(live.here ?? []), ...(live.dayPeople ?? [])])) { const person = tour.people.get(pid); if (person) hub.seats.set(person.key, { room: tour, member: person }); }
        if (tour.host && live.hostIn !== false) hub.seats.set(tour.host.key, { room: tour, member: tour.host });      // si el docente había salido, no se le vuelve a sentar
        hub.flow.thaw(tour, live, data.lines);
      });
    }
  };
  hub.serving = () => {};
  /** Al apagar: se escribe todo, con las mesas aún vivas. */
  hub.close = () => {
    if (hub.closed) return;
    for (const tour of [...hub.rooms.values()]) hub.guard(tour, 'se apaga el servidor', () => hub.flow.freeze(tour));
    hub.closed = true;
    clearInterval(ticker);
    for (const handle of [...hub.timers]) handle.cancel();
    hub.rooms.clear(); hub.seats.clear(); hub.byId.clear(); hub.invites.clear();
  };
  return hub;
}
