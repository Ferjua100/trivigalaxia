// Lo que ven los jugadores de una sala de crucigramas (docs/CRUCIGRAMAS.md §6.6). En carrera nunca viaja el tablero de otro, y las
// soluciones salen solo al acabar: por eso el `result` guarda la clasificación, y las palabras se ponen aquí, al enviarlo.
import { CROSSWORD_ONLINE } from '../../../shared/crosswords.js';
import { boardView } from '../../lib/crosswordBoard.js';
import { calmUntil, momentOf, mutedView } from '../lib/emotes.js';

/** Fases en las que hay partida empezada y sin acabar. */
export const isPlaying = (room) => room.phase === 'countdown' || room.phase === 'playing' || room.phase === 'paused';
/** ¿Se puede escribir en el tablero? */
export const isOpen = (room) => room.phase === 'playing';
export const activePlayers = (room) => [...room.players.values()].filter((player) => !player.left);
export const boardOf = (room, player) => (room.mode === 'duo' ? room.match?.board : player.board) ?? null;
export const doneRows = (board) => (board ? board.rows.filter((row) => row.by !== null).length : 0);
export const helpsLeft = (room, player) => Math.max(0, CROSSWORD_ONLINE.helps[room.mode] - (boardOf(room, player)?.helps ?? 0));

function playerView(room, player) {
  const board = boardOf(room, player);
  return {
    id: player.id, userId: player.userId, name: player.name, avatar: player.avatar, frame: player.frame, guide: player.guide ?? null, level: player.level,
    ready: player.ready, connected: player.connected, left: player.left,
    rows: doneRows(board), secret: Boolean(board?.secret.known), finishedAt: player.finishedAt,
    focus: room.mode === 'duo' && room.phase === 'playing' && player.connected ? player.focus : null,
  };
}

/** Lo que ven todos igual. */
export function roomView(ctx, room) {
  const { match } = room;
  const puzzle = match && ctx.services.crosswordContent.get(match.puzzle);
  const result = room.phase === 'finished' && match?.result
    ? { ...match.result, secret: puzzle?.secret.w ?? null, phrase: puzzle?.secret.t ?? null, words: puzzle?.rows.map((row) => row.w) ?? [] } : null;
  return {
    code: room.code, game: 'crosswords', mode: room.mode, quick: room.quick, level: room.level, phase: room.phase,
    hostId: room.quick ? null : hostOf(room)?.id ?? null, maxPlayers: CROSSWORD_ONLINE.modes[room.mode].max,
    map: puzzle?.map ?? null, rows: match?.rows ?? null,
    startsAt: match?.startsAt ?? null, endsAt: room.phase === 'playing' ? match.endsAt : null, lastCallAt: match?.lastCallAt ?? null,
    players: [...room.players.values()].map((player) => playerView(room, player)), result,
    // tras una actualización del juego: cuántos han vuelto y cuándo se sigue con los que haya
    restart: room.restart ? { ...countBack(room), resumesAt: room.restart.resumesAt } : null,
  };
}
const hostOf = (room) => [...room.players.values()].find((player) => player.key === room.hostKey) ?? null;
function countBack(room) {
  const expected = activePlayers(room).filter((player) => player.restart !== null);
  return { back: expected.filter((player) => player.restart === 'back').length, expected: expected.length };
}

/** El tablero tal como lo ve este jugador (con SUS pistas), o null si aún no se juega. */
export function boardFor(ctx, room, player) {
  const board = room.phase === 'playing' || room.phase === 'finished' ? boardOf(room, player) : null;
  const puzzle = board && ctx.services.crosswordContent.get(room.match.puzzle);
  if (!puzzle) return null;
  return boardView(puzzle, board, { clues: player.clues, image: (ref) => ctx.services.images.fields({ img: ref, alt: 'Dibujo de la pista' }).image });
}

/** El momento de esa persona, para los emotes (lib/emotes.js). A dúo, tras una palabra que no era, quien no la ha puesto solo manda ánimos un ratito; al completarlo, lo celebran los dos. */
export function emoteMoment(ctx, room, player) {
  const hasta = room.phase === 'playing' ? calmUntil(room.hurt, player.id, ctx.now()) : 0;
  return momentOf(room, player, activePlayers(room), { calma: hasta > 0, hasta });
}

export function snapshotFor(ctx, room, player, shared = roomView(ctx, room)) {
  const { prize } = player;
  return {
    t: 'cw_room', now: ctx.now(), room: shared,
    you: {
      id: player.id, isHost: !room.quick && room.hostKey === player.key, clues: player.clues, board: boardFor(ctx, room, player), helpsLeft: helpsLeft(room, player),
      moment: emoteMoment(ctx, room, player),
      ...(room.phase === 'finished' && { rewards: prize?.rewards ?? null, wallet: prize?.wallet ?? null, helpsWon: prize?.helpsWon ?? [] }),
      ...mutedView(player, activePlayers(room)),
    },
  };
}
