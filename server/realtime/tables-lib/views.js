// Clásicos · LO QUE VE CADA CUAL (docs/CLASICOS.md §6.2 y §7). A cada persona, la mesa entera tal como ella la ve; lo de la partida lo da view(),
// del adaptador, y aquí se pone la raíz: quién hay, los relojes y el final. Se escribe campo a campo, nunca copiando una mesa y quitándole cosas.
//   roomFor(room, member, shared?)   su `tb_room`       sharedOf(room, news?)   lo que es igual para todos, para no repetirlo por cada uno
//   sessionFor(conn)                 su `tb_session`    infoOf(room, { space, spaceToWatch })   GET /api/online/rooms/:code
// Una mesa de torneo (`room.batch`, docs/TORNEO-AJEDREZ.md §7.1) es la de siempre con `batch: true` en su `tb_room` y en `tb_session.table`; nadie manda en
// ella (`host: null`) y, si la ha parado quien lleva el torneo, `pausedBy: 'host'`. Sin `batch`, ninguno de esos campos va.
import { S2C } from '../../../shared/clasicos/online.js';
import { emptyRewards } from '../../services/rewards.js';

/** Quienes juegan (o han jugado esta partida y se han ido), por asiento. */
export const seated = (room) => [...room.members.values()].filter((m) => m.seat !== null).sort((a, b) => a.seat - b.seat);
const people = (room) => [...room.members.values()].filter((m) => !m.left);
export const watching = (room) => [...room.members.values()].filter((m) => m.seat === null && !m.left);
const NOTHING_NEW = Object.freeze({ events: Object.freeze([]), animMs: 0 });

export function createViews(hub) {
  const { ctx } = hub;

  function personOf(room, m) {
    const { engine } = room;
    return {
      id: m.id, seat: m.seat, name: m.name, avatar: m.avatar, frame: m.frame, guide: m.guide, back: m.back, level: m.level,
      connected: !m.left && (room.phase === 'playing' ? !engine.isAway(m.seat) : m.connected),       // en la partida, a los demás no se les dice hasta los 6 s
      resting: room.phase === 'playing' && engine.isResting(m.seat), again: m.again, wins: m.wins, ...hub.extra(room, 'person', m),
    };
  }
  const summaryOf = (room, seat) => { try { return hub.gameOf(room).summary(room.engine.t.state, seat); } catch (err) { ctx.log.error('Clásicos: fallo al resumir la partida:', err); return { acts: 0 }; } };

  function sharedOf(room, news = NOTHING_NEW) {
    const people = seated(room), host = people.find((m) => m.key !== null && m.key === room.hostKey) ?? people[0];
    return {
      news, host: room.batch ? null : host?.id ?? null, people: people.map((m) => personOf(room, m)), watching: watching(room).map((m) => ({ id: m.id, name: m.name, again: m.wants })),
    };
  }
  function finalOf(room, member) {
    const { winners, reason } = room.engine.over(), { table, moments, calc } = summaryOf(room, member.seat);
    return {
      winners, reason, ...(room.engine.t.bank && { bank: room.engine.t.bank.map(Math.round) }), ...table, moments: moments ?? [],
      you: member.seat === null ? null : { paid: member.prize?.paid ?? { play: false, win: false, why: null }, rewards: member.prize?.rewards ?? emptyRewards(), calc: calc ?? null },
    };
  }
  function roomFor(room, member, shared = sharedOf(room)) {
    const { engine, phase } = room, now = engine && phase !== 'lobby' ? engine.view(member.seat) : null, show = hub.gameOf(room).showEvent;
    return {
      t: S2C.room, now: ctx.now(), code: room.code, game: room.game, phase: phase === 'playing' ? engine.phase() : phase, seq: room.seq, turnSeq: room.turnSeq, quick: room.quick,
      config: room.config, host: shared.host, people: shared.people, watching: shared.watching,
      clock: room.again ? { seat: null, kind: 'again', endsAt: room.again.endsAt, ms: room.again.ms, bank: null } : now?.clock ?? null,
      windows: now?.windows ?? [], alarmAt: now?.alarmAt ?? null, alone: now?.alone ?? null,
      events: shared.news.events.map((event) => show(event, member.seat)).filter(Boolean), animMs: shared.news.animMs,
      you: { id: member.id, seat: member.seat, host: member.id === shared.host, calcLevel: member.seat !== null && hub.levelsFor(room, member.grade) ? member.base : null, muted: people(room).filter((m) => member.muted.includes(m.key)).map((m) => m.id), ...(member.seat !== null && { moment: hub.emoteMoment(room, member) }) },
      state: now?.state ?? null, final: phase === 'finished' ? finalOf(room, member) : null,
      ...(room.batch && { batch: true, pausedBy: phase === 'playing' ? engine.t.paused?.why ?? null : null }),
      ...hub.extra(room, 'room', member),
    };
  }
  /** `mine`: el sitio lo lleva esta conexión, y no otra pestaña. */
  function sessionFor(conn) {
    const own = hub.seats.get(conn.key), seat = own?.room.batch && !conn.chessTournament ? null : own, phase = seat?.room.phase;      // una pestaña anterior no sabe qué es una mesa de torneo: no se le enseña (§11)
    return {
      t: S2C.session, now: ctx.now(),
      table: seat ? { code: seat.room.code, game: seat.room.game, phase: phase === 'playing' ? seat.room.engine.phase() : phase, mine: seat.member.conn === conn && seat.member.seat !== null, ...(seat.room.batch && { batch: true }) } : null,
      queue: hub.queue.statusOf(conn.key), invites: hub.invites.pendingFor(conn.userId, conn.tables), ...hub.teacher.callFor(conn),
    };
  }
  /** Lo que ve quien escribe el código, antes de entrar. `watch`: ahora mismo se puede mirar. */
  function infoOf(room, { space, spaceToWatch }) {
    const people = seated(room).filter((m) => !m.left), max = hub.gameOf(room).seats.max(room.config);
    return {
      code: room.code, game: room.game, hub: 'tables', phase: room.phase === 'playing' ? room.engine.phase() : room.phase, seats: Math.min(max, max - space), max,
      watch: room.config.watch !== false && spaceToWatch > 0, name: people.find((m) => m.key === room.hostKey)?.name ?? people[0]?.name ?? '',
    };
  }
  return { sharedOf, roomFor, sessionFor, infoOf, summaryOf };
}
