// Modo torneo · EL HUB: los torneos abiertos, el sitio de cada persona, sus conexiones y quién manda (docs/TORNEO.md §5 y §9). Lo demás, en los
// archivos de al lado: flow (fases), views (mensajes), moments, invites, restart (actualizaciones), duels (los duelos), prizes y report.
//
// Lo que piden los demás archivos del juego, que no puede faltar:
//   rooms, seats, releaseOwn(key, { by })       lib/shared-seats.js: una persona, un sitio; un código, una sala
//   roomInfo(code), roomOf(key)                 routes/online.js: «unirse» y «Tu partida sigue en marcha»
//   recover(filas), serving(), close()          index.js y el apagado
//   permissionChanged(userId)                   lib/hub.js, cuando un adulto cambia el permiso o se quita una cuenta de profe
//   forgetUser(userId)                          services/accountData.js, antes de borrar la cuenta
//   questionsInPlay()                           services/images.js y sounds.js: fotos y sonidos que aún hacen falta
//   connected, disconnected, muted, unmuted, controlChanged     realtime/tournament.js
//
// EL TORNEO (`tour`, en hub.rooms). Se guarda al apagar (restart.js): valen datos de JSON, Map y Set; lo que no se guarda está en `blank()`.
//   code, kind ('class'|'friends'), config (mergeConfig), difficulty (1..4, fija desde que empieza), ownLevel (cada cual a su nivel, §5.5)
//   phase, phaseStartedAt, phaseEndsAt (lo que se enseña), dueAt (cuándo acaba de verdad), paused { by, at }, leg { n, of }
//   plan { roundsLeague, roundsCup, cups, questions }     step { kind, n, of, name, special, draw }     round: ronda contando todas
//   duels  [{ id: 'r2d3', who: ['t4', 't9'], cup, passes, light, over, won, how }]: los de la ronda en curso; en la final, uno por copa, todos 'gf'
//   cups   lo de makeCups()/cupRound()      cupRounds  [{ name, duels: [{ id, cup, who, won }] }]: el cuadro
//   sky { lights, possible, shape, order }  used  ids de preguntas ya usadas, en orden      history  lo de newHistory()
//   roundQuestions, bank, extras            de questions.js y extras.js: aquí no se miran
//   people Map 't4' → persona               host   { …, role: 'host' } en clase; con amigos manda hostId
// LA PERSONA: { id, key, userId, name, guestName, guest, grade, equipped, hello, conn, here (conectada y sin estar muda), awayAt, left, idle, late,
//   touchedAt, picked, guess, fan, done, extra, answers, … }
import { TIMINGS, TOURNAMENT_CONFIG, TOURNAMENT_MODE, TOURNAMENT_ERRORS, BUSY_MESSAGE, IDLE, GALAXY, LIMITS, S2C, TITLES_FALLBACK, mergeConfig, PACES } from '../../../shared/torneo/online.js';
import { AVATARS, DEFAULT_EQUIPPED } from '../../../shared/catalog.js';
import { errors } from '../../lib/errors.js';
import { isBadName } from '../../lib/names.js';
import { containsProfanity, normalizeUsername } from '../../lib/profanity.js';
import { createRng, hashSeed } from '../../lib/rng.js';
import { applyConfigPatch, assertTeacher, parseGuestName, rtError, withoutSwitchedOff } from '../lib/config.js';
import { newCode, releaseElsewhere, tournamentPlace } from '../lib/shared-seats.js';
import { createDuels } from './duels.js';
import { createExtras } from './extras.js';
import { createFlow } from './flow.js';
import { createInvites } from './invites.js';
import { createMoments } from './moments.js';
import { createPrizes } from './prizes.js';
import { createQuestions } from './questions.js';
import { createRestart } from './restart.js';
import { createViews } from './views.js';

const FREE_AVATARS = AVATARS.filter((avatar) => avatar.obtain.type === 'free').map((avatar) => avatar.id);
const DELETED_PLAYER_NAME = 'Jugador eliminado';     // el mismo texto que en las otras salas
const SOON_MS = 150;                                 // para juntar en un envío los cambios de toda una clase que vuelve a la vez
/** Las fases en que toda la clase está en la misma sala: quien llega entra en ella, o la mira. */
const IN_ONE_ROOM = Object.freeze(['final', 'galaxy']);
const { class: CLASS, friends: FRIENDS } = { class: 'class', friends: 'friends' };

const MESSAGES = Object.freeze({
  notFound: 'No hay ninguna sala con ese código. Revisa que esté bien escrito.',
  notIn: 'No estás en ningún torneo.',
  banned: 'Quien manda en el torneo te ha sacado.',
  busy: 'Estás en un torneo. Termínalo o sal de él antes de entrar en otra partida.',
  lobbyOnly: 'Eso solo se cambia mientras se espera.',
  oldScreens: 'Alguna pantalla está abierta desde antes de la actualización. Que recarguen la página y podrás ponerla.',
});

/** Multiplica todos los tiempos, también los de dentro (1 ms como mínimo). */
const scaled = (value, factor) => (typeof value === 'number' ? Math.max(1, Math.round(value * factor)) : Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, scaled(inner, factor)])));

export function createHub(ctx) {
  const envScale = ctx.config?.isProduction ? NaN : Number(process.env.ONLINE_TIME_SCALE);      // acelerar es para los tests
  const hub = {
    ctx, closed: false, rng: createRng(), scale: 1, timings: TIMINGS,
    /** Código → torneo. */
    rooms: new Map(),
    /** Identidad ('u7', 'g_ab…') → { room, member }: el sitio de cada persona en su torneo. */
    seats: new Map(),
    timers: new Set(),
  };
  const { control, users } = ctx.services;
  const online = () => ctx.services.online;
  let watchTimer = null;

  // ───────── temporizadores y envío ─────────

  /** Programa `fn`. Un fallo dentro se registra y no tumba el servidor; con `tour`, se cancela solo al cerrarlo. */
  hub.later = (ms, fn, tour = null) => {
    let timer = null;
    const handle = { dueAt: ctx.now() + ms, cancel() { clearTimeout(timer); hub.timers.delete(handle); tour?.timers.delete(handle); } };
    if (hub.closed || tour?.closed) return handle;
    timer = setTimeout(() => {
      hub.timers.delete(handle);
      tour?.timers.delete(handle);
      if (hub.closed || tour?.closed) return;
      try { fn(); } catch (err) { ctx.log.error('torneo: fallo en un temporizador:', err); }
    }, Math.max(0, ms));
    timer.unref();
    hub.timers.add(handle);
    tour?.timers.add(handle);
    return handle;
  };
  /** `{ scale }` parte de TIMINGS; lo demás son cambios sueltos de primer nivel (o de `duel` y `ceremony`, que se mezclan). */
  hub.setTimings = ({ scale, ...patch } = {}) => {
    if (scale !== undefined) Object.assign(hub, { scale, timings: scaled(TIMINGS, scale) });
    const next = { ...hub.timings };
    for (const [key, value] of Object.entries(patch)) {
      if (!(key in TIMINGS)) throw new TypeError(`timings: «${key}» no existe`);
      next[key] = typeof value === 'object' ? { ...next[key], ...value } : value;
    }
    hub.timings = next;
    watch();
    return hub.timings;
  };
  function watch() {
    clearInterval(watchTimer);
    if (hub.closed) return;
    watchTimer = setInterval(() => {
      for (const tour of [...hub.rooms.values()]) {
        try { hub.flow.tick(tour); } catch (err) { ctx.log.error(`torneo ${tour.code}: fallo al vigilar:`, err); }
      }
    }, Math.max(20, Math.round(IDLE.watchdogMs * hub.scale)));
    watchTimer.unref();
  }

  /** Lo que se está atendiendo ahora: { conn, rid, reply }. El primer mensaje de tipo `reply` a esa conexión lleva su `rid` de vuelta. */
  let asking = null;
  hub.attend = (conn, msg, reply, fn) => {
    if (hub.closed) throw rtError('server_restarting', 'El juego se está actualizando. Volvemos enseguida.', 503);
    if (!conn.tournament) throw errors.clientOutdated();
    asking = { conn, rid: typeof msg.rid === 'string' || typeof msg.rid === 'number' ? msg.rid : null, reply };
    try {
      fn(conn, msg);
      // quien pregunta con `rid` espera su respuesta, aunque nada haya cambiado
      const seat = asking && asking.rid !== null && reply === S2C.state ? hub.seats.get(conn.key) : null;
      if (seat?.member.conn === conn) hub.tell(seat.room, [seat.member]);
    } finally { asking = null; }
  };
  /** ¿Sigue sin respuesta lo que se está atendiendo? */
  hub.unanswered = () => asking !== null;
  hub.send = (conn, msg) => {
    if (!conn?.open) return;
    if (asking?.conn !== conn || asking.reply !== msg.t) { conn.send(msg); return; }
    const { rid } = asking;
    asking = null;
    conn.send(rid === null ? msg : { ...msg, rid });
  };

  /** Todos los sitios: la gente que sigue dentro y, en clase, el profe. */
  hub.membersOf = (tour) => [...hub.peopleOf(tour), ...(tour.host && !tour.host.left ? [tour.host] : [])];
  hub.peopleOf = (tour) => [...tour.people.values()].filter((person) => !person.left);
  const wired = (tour) => hub.membersOf(tour).filter((member) => member.conn?.open);
  hub.nextSeq = (tour) => { tour.seq += 1; return tour.seq; };

  /** `to_state` a todos (o solo a esa gente), cada cual con su `you`. */
  hub.tell = (tour, members = null) => {
    if (tour.closed) return;
    if (!members) { tour.soon?.cancel(); tour.soon = null; }
    const shared = hub.views.tourOf(tour), seq = hub.nextSeq(tour);
    for (const member of members ?? wired(tour)) hub.send(member.conn, hub.views.stateFor(tour, member, shared, seq));
  };
  hub.tellSoon = (tour) => { tour.soon ??= hub.later(SOON_MS * Math.min(1, hub.scale * 4), () => { tour.soon = null; hub.tell(tour); }, tour); };
  /** `to_people` a todos, dentro de un momento: con 40 personas entrando a la vez serían 40 × 40 listas. */
  hub.tellPeople = (tour) => {
    tour.peopleSoon ??= hub.later(SOON_MS * Math.min(1, hub.scale * 4), () => {
      tour.peopleSoon = null;
      const msg = hub.views.peopleOf(tour, hub.nextSeq(tour));
      ctx.gateway.broadcast(wired(tour).map((member) => member.conn), msg);
    }, tour);
  };
  const tellPeopleTo = (tour, member) => hub.send(member.conn, hub.views.peopleOf(tour, hub.nextSeq(tour)));

  // ───────── permisos y configuración ─────────

  hub.userOf = (person) => (person.userId === null ? null : users.getById(person.userId));
  hub.isOn = () => control.isModeOn(TOURNAMENT_MODE.id);
  hub.assertOn = (kind) => { if (kind === FRIENDS) control.assertMode(TOURNAMENT_MODE.id); };
  /** ¿Sabe esa pantalla pintar un torneo así? El que lleva la Copa Galaxia pide una más nueva (§24.9). */
  const knows = (conn, config) => !config.galaxy || conn.tournament >= GALAXY.client;
  const assertKnows = (conn, config) => { if (!knows(conn, config)) throw errors.clientOutdated(); };
  hub.assertAllowed = (user) => online().assertAllowed(user, 'room');
  /** De quién son los permisos sobre los planetas: de quien lo ha creado. */
  hub.ownerOf = (tour) => (tour.kind === CLASS ? tour.host?.userId : tour.people.get(tour.hostId)?.userId) ?? null;
  /** En clase manda una cuenta de profe, también al empezar, al mandar y al repetir. */
  hub.assertTeacher = (tour) => { if (tour.kind === CLASS) assertTeacher(ctx, tour.host?.userId ?? null); };

  /** Valida un cambio de la configuración: la forma, en mergeConfig; que los planetas y la dificultad se puedan usar, como en las salas. */
  hub.configFrom = (kind, userId, base, patch) => {
    let next;
    try { next = mergeConfig(kind, base, patch ?? {}, ctx.now()); } catch (err) {
      if (err.field === undefined) throw err;
      throw errors.validation(err.message, { field: err.field });
    }
    if (next.title && (containsProfanity(next.title) || isBadName(next.title))) throw errors.validation('Ese título no vale. Prueba con otro.', { field: 'title' });
    if (!next.packIds.length) next.packIds = control.activeFreeIds().slice(0, TOURNAMENT_CONFIG.maxPacks);
    applyConfigPatch(ctx, {
      mode: kind === CLASS ? 'class' : 'private', hostUserId: userId, current: { packIds: base?.packIds ?? [] },      // los que ya estaban puestos se quedan, como en las salas
      patch: { ...(patch?.packIds !== undefined && { packIds: next.packIds }), ...(patch?.difficulty !== undefined && { difficulty: next.difficulty }) },
    });
    return next;
  };
  /** Quita de un torneo en espera lo que se haya apagado o borrado. @returns {boolean} si ha cambiado algo */
  hub.dropSwitchedOff = (tour) => {
    const config = withoutSwitchedOff(ctx, tour.config, hub.ownerOf(tour));
    if (config === tour.config) return false;
    tour.config = { ...config, packIds: config.packIds.slice(0, TOURNAMENT_CONFIG.maxPacks) };
    return true;
  };

  // ───────── torneos y sitios ─────────

  /** Un torneo en espera, sin meterlo en el hub. Lo que no se guarda al apagar está al final (restart.js lo quita). */
  hub.blank = ({ code, kind, config }) => ({
    code, mode: TOURNAMENT_MODE.id, kind, config, host: null, hostId: null, people: new Map(), nextNumber: 1, banned: new Set(), bannedNames: new Set(), locked: false,
    seq: 0, activityAt: ctx.now(), emptyAt: null, leg: { n: 1, of: PACES[config.pace].legs ?? 1 }, used: new Set(), before: null, lastShapes: [], paused: null, restart: null, savedAt: null,
    ...hub.flow.fresh(),
    timers: new Set(), timer: null, soon: null, peopleSoon: null, pulse: null, moment: null, closed: false,
  });

  const nameKey = (name) => normalizeUsername(name);
  const nameTaken = (tour, name, except = null) => [...hub.peopleOf(tour)].some((person) => person !== except && nameKey(person.name) === nameKey(name));
  /** Como suena de lejos: «Invi 0» e «InviO» se leen igual que «Invi0». Solo para quien entra sin cuenta: en la pizarra se confundirían. */
  const lookKey = (name) => nameKey(name).replace(/[^\p{L}\p{N}]+/gu, '').replaceAll('0', 'o');
  const TEACHERS = /^(?:tu|el|la|mi|soy|soyel|soyla)?profe/;
  /** El nombre de quien enseña no lo puede llevar nadie de la clase. */
  function assertNotTeacher(tour, name) {
    if (TEACHERS.test(lookKey(name)) || (tour.host && lookKey(name) === lookKey(tour.host.name))) throw rtError('bad_name', 'Ese nombre es para el profe. Pon el tuyo.', 400, { field: 'name' });
  }
  /** El sitio libre de un invitado con ese mismo nombre; con uno parecido no, que puede ser otra Ana. */
  const ghostOf = (tour, name) => [...tour.people.values()].find((one) => one.guest && !one.here && nameKey(one.name) === nameKey(name)) ?? null;
  const freeName = (tour, name, except = null) => {
    for (let n = 2, free = name; ; n++) { if (!nameTaken(tour, free, except)) return free; free = `${name} (${n})`; }
  };
  const faceOf = (user) => ({ avatar: user.equipped.avatar, frame: user.equipped.frame, title: user.equipped.title ?? null, guide: user.equipped.guide ?? null });
  const guestFace = (name) => ({ avatar: FREE_AVATARS[hashSeed(nameKey(name)) % FREE_AVATARS.length], frame: DEFAULT_EQUIPPED.frame, title: null, guide: DEFAULT_EQUIPPED.guide ?? 'lumi' });
  const newMember = (key, more) => ({ key, conn: null, here: false, awayAt: null, left: false, away: false, ...more });

  function addPerson(tour, { key, user, guestName }) {
    // La cuenta conserva su apodo; el invitado que se lo puso pasa a ser «Lucía (2)».
    if (user) for (const guest of hub.peopleOf(tour)) if (guest.guest && nameKey(guest.name) === nameKey(user.username)) guest.name = freeName(tour, guest.name);
    const id = `t${tour.nextNumber++}`, started = tour.phase !== 'lobby';
    const person = newMember(key, {
      id, role: 'player', userId: user?.id ?? null, name: freeName(tour, user?.username ?? guestName), guestName: user ? null : guestName, guest: !user, grade: user?.grade ?? null,
      equipped: user ? faceOf(user) : guestFace(guestName), hello: null, ownerKey: null, ownerUntil: 0, formats: 0, sounds: false, ...hub.flow.freshPerson(), late: started,
    });
    tour.people.set(id, person);
    hub.seats.set(key, { room: tour, member: person });
    if (started && person.userId) ctx.services.presence?.setPlaying(person.userId, { mode: TOURNAMENT_MODE.id, code: tour.code });
    return person;
  }

  hub.seatOfKey = (key) => hub.seats.get(key) ?? null;
  /** El sitio que lleva ESTA conexión. Lanza si no tiene. */
  hub.seatOf = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) throw rtError('not_in_room', MESSAGES.notIn, 409);
    return { tour: seat.room, member: seat.member };
  };
  hub.playerOf = (conn) => {
    const seat = hub.seatOf(conn);
    if (seat.member.role !== 'player') throw rtError('wrong_phase', 'Eso es de quien juega.', 409);
    return { tour: seat.tour, person: seat.member };
  };
  const rules = (tour, member) => (tour.kind === CLASS ? member.role === 'host' : member.id === tour.hostId);
  hub.bossOf = (conn) => {
    const seat = hub.seatOf(conn);
    if (!rules(seat.tour, seat.member)) throw rtError('not_host', 'Eso solo lo puede hacer quien manda en el torneo.', 403);
    return seat;
  };
  hub.inLobby = (tour) => { if (tour.phase !== 'lobby') throw rtError('wrong_phase', MESSAGES.lobbyOnly); };
  /** ¿Se está jugando? De un torneo en espera o terminado se sale sin más. */
  hub.isPlaying = (tour) => !['lobby', 'finished'].includes(tour.phase) || (tour.phase === 'finished' && tour.leg.n < tour.leg.of);

  /**
   * Sienta a alguien con esa conexión: enlaza su sitio y su duelo, si lo tiene, y le manda `to_people`, `to_state` y `room`. Aquí acaban todas las
   * vueltas. La otra pantalla que lo tuviera abierto se entera.
   */
  function sit(tour, member, conn) {
    const previous = member.conn, wasHere = member.here;
    if (previous && previous !== conn) previous.send({ t: S2C.left, code: tour.code, reason: 'replaced' });
    Object.assign(member, { conn, left: false, formats: conn.formats, sounds: conn.sounds });
    setHere(tour, member, !conn.muted);
    Object.assign(tour, { activityAt: ctx.now(), savedAt: null });
    member.away = false;
    tellPeopleTo(tour, member);
    hub.flow.returned(tour, member);
    hub.tell(tour, [member]);
    if (member.role === 'player') {
      if (IN_ONE_ROOM.includes(tour.phase) && !hub.flow.duelOf(tour, member.id)) hub.flow.joinFinal(tour, member);
      else hub.flow.guard(tour, 'rebind', () => hub.duels.rebind(tour, member, conn));
      hub.flow.heirs(tour);
      if (IN_ONE_ROOM.includes(tour.phase)) hub.flow.watchFinal(tour, [member]);
    } else if (IN_ONE_ROOM.includes(tour.phase)) hub.flow.watchFinal(tour, [member]);
    if (!wasHere || previous === null) hub.tellPeople(tour);
    if (member.role === 'host' || tour.phase === 'lobby') hub.tellSoon(tour);
  }
  function setHere(tour, member, here) {
    if (member.here === here && (here || member.awayAt !== null)) return;
    Object.assign(member, { here, awayAt: here ? null : ctx.now() });
    if (here) tour.emptyAt = null;
  }

  /** Suelta lo que tenga AQUÍ esa identidad. Lanza si está jugando. Lo llaman los demás juegos (lib/shared-seats.js). */
  hub.releaseOwn = (key, { except = null } = {}) => {
    const seat = hub.seats.get(key);
    if (!seat || seat.room === except) return;
    if (hub.isPlaying(seat.room)) throw rtError('already_in_room', MESSAGES.busy, 409, tournamentPlace(ctx, key, seat.room.code));
    hub.leave(seat.room, seat.member, 'left');
  };
  const releaseSeat = (key, except = null) => { releaseElsewhere(ctx, key, 'tournaments'); hub.releaseOwn(key, { except }); };

  /** Crea un torneo. En clase, quien lo crea es la pizarra; con amigos, juega. */
  hub.create = (conn, kind, patch) => {
    const user = online().freshUser(conn);
    hub.assertAllowed(user);
    if (kind === CLASS) assertTeacher(ctx, user.id);
    hub.assertOn(kind);
    if (hub.rooms.size >= LIMITS.tournaments) throw rtError(TOURNAMENT_ERRORS.busy, BUSY_MESSAGE, 503);
    const config = hub.configFrom(kind, user.id, null, patch);
    assertKnows(conn, config);
    releaseSeat(conn.key);
    const tour = hub.blank({ code: newCode(ctx), kind, config });
    hub.rooms.set(tour.code, tour);
    let member;
    if (kind === CLASS) {
      member = tour.host = newMember(conn.key, { id: null, role: 'host', userId: user.id, name: user.username });
      hub.seats.set(conn.key, { room: tour, member });
    } else {
      member = addPerson(tour, { key: conn.key, user });
      tour.hostId = member.id;
    }
    hub.flow.remember(tour);
    sit(tour, member, conn);
    return tour;
  };

  /** Un invitado que vuelve sin su identidad (otra tableta, datos borrados) recupera su sitio por el nombre, si nadie lo está usando. */
  function reclaim(tour, conn, person) {
    // Durante el margen de vuelta manda el testigo del navegador: si llega su dueño de verdad, el sitio es suyo. Después ya no (puede ser la misma
    // persona, en otra tableta), pero se recuerda para decirle qué ha pasado.
    const until = tour.restart ? Infinity : (person.awayAt ?? 0) + hub.timings.awayMs;
    if (!person.left) Object.assign(person, { ownerKey: person.ownerKey ?? person.key, ownerUntil: person.ownerKey ? person.ownerUntil : until });
    rekey(tour, person, conn);
    return person;
  }
  function rekey(tour, person, conn) {
    const old = person.key;
    if (hub.seats.get(old)?.member === person) hub.seats.delete(old);
    const previous = person.conn;
    if (previous && previous !== conn) previous.send({ t: S2C.left, code: tour.code, reason: 'replaced' });
    person.conn = null;
    person.key = conn.key;
    hub.seats.set(conn.key, { room: tour, member: person });
    if (old !== conn.key) hub.flow.guard(tour, 'rekey', () => hub.duels.rekey(tour, person, conn.key, conn, old));
  }
  /** ¿Ha llegado el dueño de un sitio en el que se sentó otro invitado con su nombre? */
  function takeSeatBack(conn) {
    if (!conn.isGuest || hub.seats.has(conn.key)) return;
    for (const tour of hub.rooms.values()) for (const person of tour.people.values()) {
      if (person.ownerKey !== conn.key || !(ctx.now() < person.ownerUntil || (tour.restart && person.ownerUntil === null))) continue;
      person.ownerKey = null;
      if (!person.left) rekey(tour, person, conn);
      return;
    }
  }

  const whyNot = (tour) => {
    const { phase } = tour, waits = phase === 'lobby', moreToCome = tour.leg.n < tour.leg.of;
    if (tour.kind === FRIENDS && !waits) return phase === 'finished' ? 'finished' : 'in_progress';
    if (phase === 'finished' && !moreToCome) return 'finished';
    if (phase === 'ceremony' && !moreToCome) return 'in_progress';
    if (tour.locked) return 'locked';
    return hub.peopleOf(tour).length >= maxOf(tour) ? 'full' : null;
  };
  const maxOf = (tour) => (tour.kind === CLASS ? TOURNAMENT_MODE.classMaxPlayers : TOURNAMENT_MODE.maxPlayers);
  const REFUSALS = Object.freeze({
    finished: ['game_in_progress', 'Ese torneo ya ha terminado.'], in_progress: ['game_in_progress', 'Ese torneo ya ha empezado.'],
    locked: ['room_locked', 'La sala está cerrada: ya no puede entrar nadie más.'], full: ['room_full', 'La sala está llena.'],
  });

  /** Entra por el código. Quien ya tenía sitio lo recupera, haya pasado lo que haya pasado; menos a quien han sacado. */
  hub.join = (conn, code, name) => {
    const tour = hub.rooms.get(code);
    if (!tour) throw rtError('room_not_found', MESSAGES.notFound, 404);
    const user = online().freshUser(conn);
    hub.assertAllowed(user);
    if (tour.banned.has(conn.key)) throw rtError('banned', MESSAGES.banned, 403);
    assertKnows(conn, tour.config);
    if (conn.isGuest && tour.kind !== CLASS) throw rtError('guests_not_allowed', 'Para entrar en este torneo necesitas tu cuenta.', 403);
    let member = tour.host?.key === conn.key ? tour.host : [...tour.people.values()].find((person) => person.key === conn.key) ?? null;
    const guestName = !member && conn.isGuest ? parseGuestName(name) : null;
    if (guestName) assertNotTeacher(tour, guestName);
    if (guestName && tour.bannedNames.has(lookKey(guestName))) throw rtError('banned', MESSAGES.banned, 403);
    const ghost = guestName ? ghostOf(tour, guestName) : null;
    if (!member && !ghost) {
      const refusal = REFUSALS[whyNot(tour)];
      if (refusal) throw rtError(...refusal, refusal[0] === 'room_locked' ? 403 : 409);
      const same = guestName && hub.peopleOf(tour).find((person) => lookKey(person.name) === lookKey(guestName));
      if (same) throw rtError('name_taken', same.ownerKey === conn.key ? 'Alguien ha entrado con tu nombre y tiene tu sitio. Avisa a tu profe o entra con otro nombre.' : 'Ya hay alguien con ese nombre en la sala. Añade una inicial o un número.', 409, { field: 'name' });
    }
    releaseSeat(conn.key, tour);
    member ??= ghost ? reclaim(tour, conn, ghost) : addPerson(tour, { key: conn.key, user, guestName });
    if (member.left) {
      hub.seats.set(conn.key, { room: tour, member });
      if (hub.isPlaying(tour)) presence(tour, member, true);
    }
    count(tour);
    sit(tour, member, conn);
    return tour;
  };
  /** Con la Copa Galaxia, la espera se vuelve a contar con cada persona: desde cuántas se juega lo dice la barra (§24.2). */
  const count = (tour) => { if (tour.phase === 'lobby' && tour.config.galaxy) hub.flow.remember(tour); };

  /** Vuelve a su sitio con esta conexión; también es el botón «Seguir aquí». */
  hub.resume = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat) throw rtError('not_in_room', MESSAGES.notIn, 409);
    assertKnows(conn, seat.room.config);
    sit(seat.room, seat.member, conn);
  };

  hub.configure = (tour, patch) => {
    hub.inLobby(tour);
    hub.assertTeacher(tour);
    const pace = tour.config.pace, config = hub.configFrom(tour.kind, hub.ownerOf(tour), tour.config, patch);
    if (wired(tour).some(({ conn }) => !knows(conn, config))) throw errors.validation(MESSAGES.oldScreens, { field: 'galaxy' });
    tour.config = config;
    if (pace !== tour.config.pace) tour.leg = { n: 1, of: PACES[tour.config.pace].legs ?? 1 };
    tour.activityAt = ctx.now();
    hub.flow.remember(tour);
    hub.tell(tour);
  };

  const presence = (tour, member, playing) => { if (playing) ctx.services.presence?.setPlaying(member.userId, { mode: TOURNAMENT_MODE.id, code: tour.code }); else ctx.services.presence?.donePlaying(member.userId, tour.code); };
  /** Toda la gente, «jugando» de principio a fin del torneo: entre duelo y duelo también. */
  hub.setPresence = (tour, playing) => { for (const member of hub.membersOf(tour)) presence(tour, member, playing); };

  /** Suelta el sitio, sin más. */
  function detach(tour, member) {
    member.conn = null;
    setHere(tour, member, false);
    if (hub.seats.get(member.key)?.member === member) hub.seats.delete(member.key);
    presence(tour, member, false);
  }

  /**
   * Alguien se va. En la espera se borra su ficha; empezado, se queda marcada: su duelo acaba con las luces que tenga y no se la vuelve a emparejar.
   * @param {'left'|'kicked'|'not_allowed'} reason
   */
  hub.leave = (tour, member, reason = 'left') => {
    if (tour.closed || member.left) return;
    const { conn } = member, waits = tour.phase === 'lobby';
    hub.send(conn, reason === 'kicked' ? { t: S2C.kicked, code: tour.code } : { t: S2C.left, code: tour.code, reason });
    Object.assign(member, { left: true, kicked: reason === 'kicked' });
    if (member.role !== 'host' && hub.isPlaying(tour)) hub.flow.outOfDuel(tour, member);   // antes de soltar el sitio: la sala la busca por su clave
    detach(tour, member);
    if (member.role === 'host') {
      if (waits || tour.phase === 'finished') hub.closeTour(tour, 'host_left'); // jugando, sigue solo (§9)
      else hub.tell(tour);
      return;
    }
    if (tour.closed) return;
    if (waits) { tour.people.delete(member.id); count(tour); }
    if (tour.hostId === member.id) hub.passOn(tour);
    if (!hub.peopleOf(tour).length && (tour.kind === FRIENDS || !hub.membersOf(tour).length)) { hub.flow.abandon(tour); return; }
    hub.tellPeople(tour);
    if (tour.phase !== 'duels' && tour.phase !== 'final') hub.tellSoon(tour);
  };
  /** Con amigos, pasa a mandar quien más tiempo lleva. */
  hub.passOn = (tour) => {
    if (tour.kind !== FRIENDS) return;
    const others = hub.peopleOf(tour).filter((person) => person.id !== tour.hostId), next = others.find((person) => person.here) ?? others[0];
    if (!next) return;
    tour.hostId = next.id;
    if (tour.phase === 'lobby') { hub.dropSwitchedOff(tour); hub.flow.remember(tour); }
    hub.tellSoon(tour);
  };

  hub.kick = (tour, id) => {
    const person = tour.people.get(id);
    if (!person || (person.left && tour.banned.has(person.key))) throw errors.notFound('Esa persona ya no está en el torneo.');
    if (person.id === tour.hostId) throw errors.validation('No puedes sacarte a ti.', { field: 'who' });
    tour.banned.add(person.key);
    if (person.guest) for (const name of [person.name, person.guestName]) tour.bannedNames.add(lookKey(name));
    if (!person.left) hub.leave(tour, person, 'kicked');
    else if (['teams', 'galaxy'].includes(tour.phase)) { person.kicked = true; hub.flow.outOfDuel(tour, person); hub.tellSoon(tour); }     // ya se había ido, y puede llevar un equipo: su cara no sigue en la pizarra
  };

  /** Cierra un torneo: avisa, suelta los sitios y los duelos y cancela sus temporizadores. Lo jugado ya se ha tenido que pagar (flow.abandon). */
  hub.closeTour = (tour, reason, more = {}) => {
    if (tour.closed) return;
    tour.closing = true;                             // lo que digan los duelos al cerrarse ya no cuenta
    for (const room of [...online().rooms.values()]) if (room.duel?.t === tour.code) online().closeRoom(room, 'duel_over');
    tour.closed = true;
    for (const handle of [...tour.timers]) handle.cancel();
    for (const member of hub.membersOf(tour)) {
      hub.send(member.conn, { t: S2C.closed, code: tour.code, reason, ...more });
      detach(tour, member);
    }
    hub.invites.closeFor(tour.code);
    hub.rooms.delete(tour.code);
  };

  /** «Jugad ya en una sala privada»: con 2 o 3 amigos, los mismos planetas en una sala de siempre. */
  hub.toPrivate = (conn, tour) => {
    hub.inLobby(tour);
    const { length } = hub.peopleOf(tour);
    if (tour.kind !== FRIENDS || length < 2 || length >= TOURNAMENT_MODE.minPlayers) throw rtError('wrong_phase', 'Eso es para cuando sois dos o tres.');
    const seat = hub.seats.get(conn.key);
    hub.seats.delete(conn.key);                      // si no, al sentarse en la otra se cerraría esta antes de avisar
    let room;
    try { room = online().createHostedRoom(conn, 'private', { packIds: tour.config.packIds, difficulty: tour.config.difficulty }); } catch (err) { hub.seats.set(conn.key, seat); throw err; }
    hub.closeTour(tour, 'private', { next: { code: room.code } });
  };

  // ───────── conexiones ─────────

  /** Conexión nueva: si su sitio no lo tiene nadie, lo recupera sola. Si está abierto en otra pantalla, solo se le dice. */
  hub.connected = (conn) => {
    if (hub.closed || !conn.tournament) return;
    takeSeatBack(conn);
    const seat = hub.seats.get(conn.key);
    if (seat && knows(conn, seat.room.config) && !(seat.member.conn?.open && !seat.member.conn.muted && seat.member.conn !== conn)) {
      sit(seat.room, seat.member, conn);
      return;
    }
    const session = hub.sessionFor(conn);
    if (session.room || session.invites.length) conn.send({ t: S2C.session, ...session });
  };
  const seatOn = (conn) => { const seat = hub.closed ? null : hub.seats.get(conn.key); return seat?.member.conn === conn ? seat : null; };
  /** Ya no está. Su sitio se le guarda hasta el final. */
  function dropped(tour, member) {
    setHere(tour, member, false);
    hub.tellPeople(tour);
    if (member.role === 'host' || tour.phase === 'lobby') hub.tellSoon(tour);
  }
  hub.disconnected = (conn) => {
    const seat = seatOn(conn);
    if (!seat) return;
    seat.member.conn = null;
    dropped(seat.room, seat.member);
  };
  hub.muted = (conn) => { const seat = seatOn(conn); if (seat) dropped(seat.room, seat.member); };
  hub.unmuted = (conn) => {
    const seat = seatOn(conn);
    if (!seat || seat.member.here) return;
    const { room: tour, member } = seat;
    setHere(tour, member, true);
    hub.flow.returned(tour, member);
    hub.tell(tour, [member]);                        // pudo perderse un cambio de fase
    if (member.role === 'player' && IN_ONE_ROOM.includes(tour.phase) && !hub.flow.duelOf(tour, member.id)) hub.flow.joinFinal(tour, member);
    hub.flow.heirs(tour);
    hub.tellPeople(tour);
    if (member.role === 'host' || tour.phase === 'lobby') hub.tellSoon(tour);
  };

  // ───────── cambios desde fuera ─────────

  hub.controlChanged = () => {
    if (hub.closed) return;
    const on = hub.isOn();
    for (const tour of [...hub.rooms.values()]) {
      if (tour.phase !== 'lobby') continue;
      if (tour.kind === FRIENDS && !on) hub.closeTour(tour, 'mode_off');
      else { hub.dropSwitchedOff(tour); hub.flow.remember(tour); hub.tell(tour); }
    }
  };
  /** El control parental ha cambiado: vale desde ya. */
  hub.permissionChanged = (userId) => {
    if (hub.closed) return;
    const user = users.getById(userId), seat = hub.seats.get(`u${userId}`);
    if (seat && user?.onlinePermission === 'off') hub.leave(seat.room, seat.member, 'not_allowed');
    for (const conn of ctx.gateway.connectionsOfUser(userId)) if (conn.tournament) conn.send({ t: S2C.session, ...hub.sessionFor(conn) });
  };
  /** Sin cuenta que premiar ni nombre que enseñar. */
  hub.anonymize = (person) => Object.assign(person, { userId: null, forgotten: true, name: DELETED_PLAYER_NAME, equipped: guestFace(DELETED_PLAYER_NAME), grade: null });
  /** Se va a borrar una cuenta: fuera de su sitio y sin nombre en lo que quede. Si era quien dirigía la clase, su torneo se cierra y paga. */
  hub.forgetUser = (userId) => {
    hub.invites.forgetUser(userId);
    for (const tour of [...hub.rooms.values()]) {
      if (tour.host?.userId === userId) {
        tour.host.forgotten = true;                   // ni título ni informe: se van con su cuenta
        tour.config = { ...tour.config, title: '' };
        hub.flow.abandon(tour, 'host_left');
        continue;
      }
      for (const person of [...tour.people.values()].filter((one) => one.userId === userId)) {
        hub.leave(tour, person, 'left');
        hub.anonymize(person);
        if (!tour.closed) hub.tellPeople(tour);
      }
    }
  };

  // ───────── consultas ─────────

  /** Para «unirse»: la ficha de §8.6, o null. @param {string} code */
  hub.roomInfo = (code) => {
    const tour = hub.rooms.get(code);
    if (!tour) return null;
    const reason = whyNot(tour);
    return {
      game: TOURNAMENT_MODE.id, code, mode: TOURNAMENT_MODE.id, kind: tour.kind, phase: tour.phase, title: tour.config.title || TITLES_FALLBACK[tour.kind],
      hostName: tour.host?.name ?? tour.people.get(tour.hostId)?.name ?? null, players: hub.peopleOf(tour).length, maxPlayers: maxOf(tour), guestsAllowed: tour.kind === CLASS, joinable: reason === null, reason,
    };
  };
  /** El torneo de esa identidad para GET /api/online: { code, mode: 'tournament', kind, phase, role }, o null. @param {string} key */
  hub.roomOf = (key) => {
    const seat = hub.seats.get(key);
    return seat ? { code: seat.room.code, mode: TOURNAMENT_MODE.id, kind: seat.room.kind, phase: seat.room.phase, role: seat.member.role } : null;
  };
  /** `to_session` (§8.1): si hay torneos, qué puede crear esta cuenta, su sitio y sus invitaciones. */
  hub.sessionFor = (conn) => {
    const user = conn.userId ? users.getById(conn.userId) : null, on = hub.isOn(), allowed = Boolean(user) && user.onlinePermission !== 'off', seat = hub.seats.get(conn.key);
    return {
      on, canCreate: on && allowed, canClass: allowed && Boolean(user.isTeacher),
      room: seat ? { code: seat.room.code, kind: seat.room.kind, phase: seat.room.phase, role: seat.member.role, here: seat.member.conn === conn } : null,
      invites: user ? hub.invites.pendingFor(user.id) : [],
    };
  };
  /** Preguntas internas que aún pueden salir en algún torneo. */
  hub.questionsInPlay = () => [...hub.rooms.values()].flatMap((tour) => [tour.roundQuestions, tour.bank, tour.extras, ...[...tour.people.values()].map(({ extra }) => extra)].filter(Boolean)
    .map((part) => (part instanceof Map ? [...part.values()] : part)));
  hub.stats = () => ({ rooms: hub.rooms.size, seats: hub.seats.size, invites: hub.invites.size(), timers: hub.timers.size });

  // ───────── las piezas ─────────
  hub.questions = createQuestions(hub);
  hub.extras = createExtras(hub);
  hub.views = createViews(hub);
  hub.moments = createMoments(hub);
  hub.invites = createInvites(hub);
  hub.flow = createFlow(hub);
  hub.prizes = createPrizes(hub);
  hub.duels = createDuels(hub);
  hub.restart = createRestart(hub);
  Object.assign(hub, { onScored: hub.flow.onScored, onTie: hub.flow.onTie, onOver: hub.flow.onOver, onWatch: hub.flow.onWatch });
  if (envScale > 0 && Number.isFinite(envScale)) hub.setTimings({ scale: envScale });
  watch();

  // ───────── arranque y apagado ─────────
  hub.recover = hub.restart.recover;
  hub.serving = hub.restart.serving;
  /** Apagado: guarda los torneos, antes que sus duelos (los guarda el hub del Trivial, que se cierra después). El aviso lo manda él. */
  hub.close = () => {
    if (hub.closed) return;
    const kept = hub.restart.save([...hub.rooms.values()]);
    for (const tour of [...hub.rooms.values()]) if (!kept.has(tour)) hub.flow.abandon(tour, 'server_closing');      // que al menos cobren
    hub.closed = true;
    clearInterval(watchTimer);
    for (const handle of [...hub.timers]) handle.cancel();
    hub.invites.clear();
    hub.rooms.clear();
    hub.seats.clear();
  };
  return hub;
}
