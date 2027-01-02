// Las tarjetas de partida del chat del clan (docs/CLAN.md §11): «Leo_10 busca gente». Son de las salas con código de siempre: aquí solo se mira cómo están.
// El código no se enseña: la tarjeta lleva la dirección para entrar. Operation Royale y Multiplica Birds no usan estas salas.
import { AppError, errors } from '../lib/errors.js';
import { CLAN } from '../../shared/clan.js';
import { TRIVIA_NAME } from '../../shared/constants.js';
import { parseRoomCode } from '../realtime/lib/config.js';

const NAMES = { private: TRIVIA_NAME, crosswords: 'Crucigramas', board: 'El Gran Viaje', cards: 'La Última Carta', chess: 'Ajedrez', draw: 'Dibuja y adivina', tournament: 'Torneo', 'chess-tournament': 'Torneo de ajedrez' };
const HUBS = ['online', 'crosswordRooms', 'boardRooms', 'tableRooms', 'tournaments', 'chessTournaments'];
const TICK_MS = 5_000;
/** Por qué se fue una tarjeta que no se puede borrar: nadie llegó a ir. Solo lo lee el profe. */
export const ALONE = 'alone';

/** @param {{ db: import('better-sqlite3').Database, now: () => number, log: any, registry: any, services: any }} ctx */
export default function createClanCardsService(ctx) {
  const { db } = ctx;
  const sql = {
    recent: db.prepare("SELECT id, group_id AS groupId, user_id AS userId, body, created_at AS at FROM clan_messages WHERE kind = 'game' AND status = 'sent' AND created_at > ?"),
    drop: db.prepare(`DELETE FROM clan_messages WHERE id = ? AND NOT EXISTS (SELECT 1 FROM clan_reports WHERE message_id = clan_messages.id)`),
    // con una queja no se borra, pero se va igual para toda la clase: si siguiera ahí, quien la puso sabría que alguien se ha quejado
    putAway: db.prepare(`UPDATE clan_messages SET status = 'self_removed', reason = '${ALONE}', removed_at = @now WHERE id = @id AND status IN ('sent', 'hidden')`),
  };
  /** Las que pueden cambiar todavía: id del mensaje → { id, groupId, userId, code, ask, at, last, joined } */
  const live = new Map();

  /** Cómo está esa sala: { game, state, missing, people }, o null si ya no existe. */
  function roomOf(code) {
    for (const name of HUBS) {
      const info = ctx.services[name]?.roomInfo?.(code);
      if (!info) continue;
      const people = info.hub === 'tables' ? info.max - info.seats : info.players, missing = Math.max(0, (info.hub === 'tables' ? info.max : info.maxPlayers) - people);
      const game = name === 'chessTournaments' ? 'chess-tournament' : name === 'tournaments' ? 'tournament' : name === 'online' ? info.mode : info.game;
      const started = info.hub === 'tables' ? info.phase !== 'lobby' : info.reason === 'in_progress', over = info.reason === 'finished' || info.phase === 'finished';
      return { game, people, missing, state: over ? 'gone' : started ? 'started' : missing === 0 || info.reason === 'full' || info.reason === 'locked' ? 'full' : 'open', ofClass: info.mode === 'class' || info.kind === 'class' };
    }
    return null;
  }
  /** ¿Está sentada en esa sala? Solo se avisa de la propia: el código de otra persona no es de nadie más. */
  const isIn = (userId, code) => HUBS.some((name) => (ctx.services[name]?.seatOfKey?.(`u${userId}`)?.room.code ?? ctx.services[name]?.roomOf?.(`u${userId}`)?.code) === code);

  /** «Avisar a mi clan»: lo que se guarda. Lanza si no se puede. `ask`: la pregunta que lo trajo («¿Alguien para un ajedrez?»). */
  function parse(userId, body) {
    const code = parseRoomCode(body?.code), room = isIn(userId, code) ? roomOf(code) : null;
    if (!room || room.ofClass || room.state !== 'open') throw errors.conflict('Esa sala no está esperando gente.', { reason: 'room' });
    if ([...live.values()].some((one) => one.userId === userId && ['open', 'full'].includes(one.last))) throw new AppError('message_format', 'Ya tienes una partida puesta en el chat.', 400, { reason: 'card' });
    return { game: room.game, code, ask: Number.isSafeInteger(body.ask) ? body.ask : null };
  }
  /** Lo que ve la clase. */
  function view({ game, code }) {
    const room = roomOf(code), state = room?.state ?? 'gone';
    return { game, name: NAMES[game] ?? 'Partida', href: state === 'open' ? `#/unirse/${code}` : null, state, missing: room?.missing ?? 0 };
  }

  const track = (row, body) => { live.set(row.id, { ...row, code: body.code, ask: body.ask ?? null, last: roomOf(body.code)?.state ?? 'gone', missing: null, joined: false }); };

  /** Cada 5 s: solo lo que ha cambiado, y solo a quien tiene el chat abierto. Sin tarjetas no hace nada. */
  function tick() {
    const { clanLive } = ctx.services;
    for (const card of [...live.values()]) {
      const room = roomOf(card.code), state = room?.state ?? 'gone', missing = room?.missing ?? 0;
      if (room && room.people > 1) card.joined = true;
      if (!card.joined && ctx.now() - card.at >= CLAN.chat.card.aloneMs && state !== 'started') {      // nadie se queda esperando delante de todos: se va sin decir nada
        live.delete(card.id);
        const ids = [card.id, ...(card.ask ? [card.ask] : [])];
        for (const id of ids) if (!sql.drop.run(id).changes) sql.putAway.run({ id, now: ctx.now() });
        clanLive?.send(card.groupId, { t: 'clan_gone', ids }, { except: [card.userId] });
        clanLive?.toUser(card.groupId, card.userId, { t: 'clan_game', id: card.id, state: 'gone', missing: 0, alone: true });
        continue;
      }
      if (state !== card.last || missing !== card.missing) {
        if (card.missing !== null || state !== card.last) clanLive?.send(card.groupId, { t: 'clan_game', id: card.id, state, missing }, { authorId: card.userId });
        Object.assign(card, { last: state, missing });
      }
      if (state === 'gone' || state === 'started') live.delete(card.id);
    }
  }

  function init() {
    for (const { body, ...row } of sql.recent.all(ctx.now() - CLAN.chat.card.ms)) track(row, JSON.parse(body));
    const timer = setInterval(() => { if (live.size) try { tick(); } catch (err) { ctx.log.error('clan: fallo al mirar las tarjetas de partida:', err); } }, TICK_MS);
    timer.unref();
    ctx.registry.onClose(() => { clearInterval(timer); live.clear(); });
  }
  return { init, parse, view, track, tick, roomOf, forget: (id) => { live.delete(id); } };
}
