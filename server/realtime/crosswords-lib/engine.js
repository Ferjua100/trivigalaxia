// La partida de crucigramas en línea (docs/CRUCIGRAMAS.md §6.6): empezar, jugar en el tablero, cuándo se acaba, quién gana y qué se paga.
//   lobby → countdown → playing → finished            paused: tras una actualización, hasta que vuelven (restart.js)
// Carrera (race): cada uno en su tablero. A dúo (duo): un tablero para los dos (room.match.board).
import { CROSSWORD_ONLINE, CROSSWORD_PRIZES, clueLevel } from '../../../shared/crosswords.js';
import { EMOTE_TIMES } from '../../../shared/emotes.js';
import { boardDone, helpBlocked, newBoard, ownRows, tryWord, trySecret, useHelp } from '../../lib/crosswordBoard.js';
import { errors } from '../../lib/errors.js';
import { rtError } from '../lib/config.js';
import { rankEnded } from '../lib/emotes.js';
import { emptyRewards, mergeRewards } from '../../services/rewards.js';
import { activePlayers, boardFor, boardOf, doneRows, emoteMoment, helpsLeft, isOpen, isPlaying } from './views.js';

const RECENT = 20;             // crucigramas que no se repiten, por sala y por jugador
const RECENT_KEY = 'cw:recent';
/** Filas que tiene que llevar algún rival para que ganarle cuente, se haya ido o no (si no, dos cuentas compinchadas ganarían sin jugar). */
const RIVAL_ROWS = 2;
/** Parte de las filas que hay que acertar para cobrar la participación. */
const SHARE = Object.freeze({ race: 1 / 2, duo: 1 / 4 });

export function createEngine(hub) {
  const { ctx } = hub;
  const { crosswordContent: content, users } = ctx.services;
  const wrongPhase = (message = 'Eso ahora no se puede hacer.') => rtError('wrong_phase', message, 409);
  const puzzleOf = (room) => content.get(room.match.puzzle);

  /** Pista fácil o de reto, según su curso y sus ajustes. */
  const cluesOf = (user) => clueLevel(user.grade, user.settings.crosswordClues);

  // ───────── empezar ─────────

  /** Uno que no hayan jugado hace poco ni la sala ni nadie de los que están; si no queda ninguno, el que menos recuerdan. */
  function pickPuzzle(room, players) {
    const total = content.onlineCount(room.level);
    if (!total) throw errors.internal('Ahora no hay crucigramas para jugar en línea.');
    const lists = [room.used, ...players.map((player) => users.getData(player.userId, RECENT_KEY, []))];
    const seenAt = (id) => Math.max(...lists.map((list) => list.lastIndexOf(id) + RECENT - list.length));   // alto = reciente
    const ids = Array.from({ length: total }, (_, i) => `o-${room.level}-${String(i + 1).padStart(3, '0')}`);
    const rank = new Map(ids.map((id) => [id, lists.some((list) => list.includes(id)) ? seenAt(id) : -1]));
    const best = Math.min(...rank.values());
    return content.get(hub.rng.pick(ids.filter((id) => rank.get(id) === best)));
  }

  /** Arranca la cuenta atrás. Quien llama ya ha mirado que se puede. */
  function begin(room) {
    const players = activePlayers(room);
    for (const player of [...room.players.values()]) if (player.left) room.players.delete(player.id);   // los que se fueron de la anterior
    const puzzle = pickPuzzle(room, players);
    room.used = [...room.used, puzzle.id].slice(-RECENT);
    for (const player of players) users.setData(player.userId, RECENT_KEY, [...users.getData(player.userId, RECENT_KEY, []).filter((id) => id !== puzzle.id), puzzle.id].slice(-RECENT));
    room.match = { puzzle: puzzle.id, rev: puzzle.rev, rows: puzzle.rows.length, board: room.mode === 'duo' ? newBoard(puzzle) : null, startsAt: 0, endsAt: 0, lastCallAt: null, result: null };
    Object.assign(room, { ended: null, hurt: {} });
    for (const player of players) {
      Object.assign(player, { board: room.mode === 'race' ? newBoard(puzzle) : null, finishedAt: null, rowAt: null, focus: 0, ready: false, prize: null });
      const user = users.getById(player.userId);
      if (user) player.clues = cluesOf(user);
      ctx.services.presence?.setPlaying(player.userId, { mode: 'crosswords', code: room.code });
    }
    countdown(room);
  }

  const fullMs = (room) => hub.timings[room.mode === 'duo' ? 'duoMs' : 'raceMs'];
  /** Tres, dos, uno… y a jugar `ms`. Sirve igual para empezar que para seguir tras una actualización. */
  function countdown(room, ms = fullMs(room)) {
    const { countdownMs } = hub.timings;
    room.phase = 'countdown';
    room.leftMs = ms;
    room.match.startsAt = ctx.now() + countdownMs;
    setTimer(room, countdownMs, () => play(room));
    hub.broadcastRoom(room);
  }
  function play(room) {
    room.phase = 'playing';
    room.activityAt = ctx.now();
    endAt(room, ctx.now() + room.leftMs);
    room.leftMs = null;
    hub.broadcastRoom(room);
    checkOver(room);                                           // quizá alguno se cayó en la cuenta atrás
  }
  function endAt(room, at) {
    room.match.endsAt = at;
    setTimer(room, at - ctx.now(), () => finish(room, 'time'));
  }
  function setTimer(room, ms, fn) {
    room.timer?.cancel();
    room.timer = hub.later(ms, fn, room);
  }

  /** El anfitrión empieza: hacen falta dos o más conectados, y todos listos. */
  function start(room) {
    if (room.phase !== 'lobby') throw wrongPhase('La partida ya ha empezado.');
    hub.assertOn();
    const here = activePlayers(room).filter((player) => player.connected);
    const { min } = CROSSWORD_ONLINE.modes[room.mode];
    if (here.length < min) throw rtError('need_players', 'Hacen falta dos jugadores para empezar.', 409, { min });
    const waiting = here.filter((player) => player.key !== room.hostKey && !player.ready);
    if (waiting.length) throw rtError('not_ready', 'Aún no están todos listos.', 409, { players: waiting.map((player) => player.id) });
    begin(room);
  }

  /** Otra: la sala vuelve a la espera, con quien ya haya dicho que quiere otra marcado como listo. */
  function again(room) {
    if (room.phase !== 'finished') throw wrongPhase('La partida todavía no ha terminado.');
    hub.assertOn();
    room.timer?.cancel();
    for (const player of [...room.players.values()]) if (player.left) room.players.delete(player.id); else player.guide = ctx.services.guides?.worn(player.userId) ?? player.guide;
    Object.assign(room, { phase: 'lobby', match: null, timer: null, activityAt: ctx.now() });
    hub.broadcastRoom(room);
  }

  /** «¡Listo!» en la espera; con la partida acabada, «quiero otra». En la rápida no manda nadie: empieza cuando los dos quieren. */
  function setReady(room, player, ready) {
    if (room.phase !== 'lobby' && room.phase !== 'finished') throw wrongPhase();
    if (room.phase === 'finished' && ready) hub.assertOn();
    player.ready = ready;
    room.activityAt = ctx.now();
    const all = activePlayers(room);
    if (room.quick && room.phase === 'finished' && all.length === 2 && all.every((other) => other.ready && other.connected)) return begin(room);
    return hub.broadcastRoom(room);
  }

  // ───────── jugar ─────────

  function assertPlaying(room, player) {
    if (!isOpen(room)) throw wrongPhase(room.phase === 'paused' ? 'Un momento: estamos esperando a que vuelvan todos.' : 'Ahora mismo no se está jugando.');
    if (player.finishedAt !== null) throw wrongPhase('¡Ya has terminado el tuyo!');
  }
  const rowOf = (room, row) => { if (row >= room.match.rows) throw errors.validation('Esa fila no existe.', { field: 'row' }); return row; };

  function word(room, player, row, text) {
    assertPlaying(room, player);
    const board = boardOf(room, player), before = doneRows(board);
    const { status } = tryWord(puzzleOf(room), board, rowOf(room, row), text, player.id);
    return played(room, player, before, { type: 'word', status, row, cell: null });
  }

  /** Las ayudas de la partida: contadas e iguales para todos. `seen` = las gastadas que veía el cliente: así nunca gasta dos sin querer. */
  function help(room, player, { kind, row, cell, seen }) {
    assertPlaying(room, player);
    const board = boardOf(room, player), puzzle = puzzleOf(room), before = doneRows(board);
    rowOf(room, row);
    if (cell !== undefined && cell >= puzzle.rows[row].key.length) throw errors.validation('Esa casilla no existe.', { field: 'cell' });
    if (seen !== board.helps) return played(room, player, before, { type: 'help', status: 'stale', row, cell: null });
    const blocked = helpBlocked(puzzle, board, kind, row);
    if (blocked) return played(room, player, before, { type: 'help', status: blocked, row, cell: null });
    if (!helpsLeft(room, player)) throw rtError('no_help', 'Ya habéis usado todas las ayudas de esta partida.', 409);
    const used = useHelp(puzzle, board, kind, row, { cell, rng: hub.rng });
    return played(room, player, before, { type: 'help', status: 'used', kind, row, cell: used.cell });
  }

  function secret(room, player, text) {
    assertPlaying(room, player);
    const board = boardOf(room, player), before = doneRows(board);
    const { status } = trySecret(puzzleOf(room), board, text, player.id);
    return played(room, player, before, { type: 'secret', status, row: null, cell: null });
  }

  /** Después de cualquier jugada: la contesta, se la cuenta a los demás y mira si se acaba la partida. `before` = filas hechas antes de ella. */
  function played(room, player, before, outcome) {
    const now = ctx.now(), board = boardOf(room, player), { match } = room;
    const changed = ['right', 'used', 'wrong'].includes(outcome.status);
    if (changed) room.activityAt = now;
    if (doneRows(board) > before) player.rowAt = now;
    if (outcome.status === 'wrong' && room.mode === 'duo') room.hurt = { [player.id]: now + EMOTE_TIMES.calmMs };      // solo lo último: si fallan los dos seguidos, quien falló antes también anima
    const done = boardDone(board) && player.finishedAt === null;
    if (done && room.mode === 'race') {
      player.finishedAt = now;
      if (match.lastCallAt === null) {                          // el primero en terminar: a los demás les queda un minuto
        match.lastCallAt = now;
        endAt(room, Math.min(match.endsAt, now + hub.timings.lastCallMs));
      }
      rankEnded(room, activePlayers(room).map((other) => [other, other.finishedAt === null ? 2 : 1]));      // ya va por delante de quien sigue corriendo
    } else if (done) for (const other of activePlayers(room)) other.finishedAt = now;
    const answer = (who) => hub.send(who.conn, { t: 'cw_board', by: player.id, outcome, board: boardFor(ctx, room, who), helpsLeft: helpsLeft(room, who), endsAt: match.endsAt, lastCallAt: match.lastCallAt, moment: emoteMoment(ctx, room, who) });
    answer(player);
    if (changed && room.mode === 'duo') for (const other of activePlayers(room)) if (other !== player) answer(other);
    if (changed && room.mode === 'race') sendProgress(room, player);
    if (done && room.mode === 'duo') finish(room, 'finished');
    else if (done) checkOver(room);
  }

  /** A los demás, por dónde va: nunca sus letras. */
  function sendProgress(room, player) {
    const board = boardOf(room, player);
    const msg = { t: 'cw_progress', playerId: player.id, rows: doneRows(board), secret: board.secret.known, finishedAt: player.finishedAt, lastCallAt: room.match.lastCallAt, endsAt: room.match.endsAt };
    for (const other of activePlayers(room)) if (other !== player) hub.send(other.conn, msg);
  }

  function focus(room, player, row) {
    if (room.mode !== 'duo' || !isOpen(room) || row >= room.match.rows || player.focus === row) return;
    player.focus = row;
    for (const other of activePlayers(room)) if (other !== player) hub.send(other.conn, { t: 'cw_focus', playerId: player.id, row });
  }

  // ───────── acabar ─────────

  /** ¿Se le espera? Quien se acaba de caer tiene un momento; después, la carrera puede acabar sin él. */
  const counts = (player) => player.connected || (player.disconnectedAt !== null && ctx.now() - player.disconnectedAt < hub.timings.disconnectHoldMs);

  /** Tras terminar, irse o caerse alguien. */
  function checkOver(room) {
    if (!isPlaying(room) || room.closed) return false;
    const active = activePlayers(room);
    if (!active.length) { finish(room, 'time'); return true; }      // se han ido todos: cada uno cobra lo que llevara
    if (room.mode === 'race') {
      const all = [...room.players.values()], gone = all.filter((player) => player.left);
      // Se ha quedado solo: si alguno de los que se fueron había jugado de verdad, puede terminar y gana; si no, no hubo carrera.
      if (active.length === 1 && active[0].finishedAt === null && !gone.some((player) => doneRows(player.board) >= RIVAL_ROWS)) { finish(room, 'abandoned'); return true; }
      if (room.phase === 'playing' && active.every((player) => player.finishedAt !== null || !counts(player)) && all.some((player) => player.finishedAt !== null)) { finish(room, 'finished'); return true; }
    }
    return false;
  }

  /** ¿Se ha ido a medias? Quien ya había terminado conserva su puesto y su premio aunque se vaya o se le corte la conexión. */
  const quit = (player) => player.left && player.finishedAt === null;

  /** Orden: los que han terminado, por hora; después, por filas y, a igualdad, quien llegó antes a ellas; al final, los que se fueron a medias. */
  function ranking(room) {
    return [...room.players.values()].map((player) => ({ player, rows: doneRows(boardOf(room, player)) })).sort((a, b) => Number(quit(a.player)) - Number(quit(b.player))
      || (a.player.finishedAt ?? Infinity) - (b.player.finishedAt ?? Infinity) || b.rows - a.rows
      || (a.player.rowAt ?? Infinity) - (b.player.rowAt ?? Infinity) || a.player.number - b.player.number);
  }

  /** @param {'finished'|'time'|'abandoned'} ended */
  function finish(room, ended) {
    if (!room.match || room.match.result) return;
    room.timer?.cancel();
    const total = room.match.rows, order = ranking(room);
    // `took` = ha jugado bastante para cobrar la participación; sin eso, tampoco se gana
    const lines = order.map(({ player, rows }, i) => {
      const own = ownRows(boardOf(room, player), player.id);
      const took = ended !== 'abandoned' && own >= Math.ceil(total * SHARE[room.mode]);
      // a dúo se gana juntos al completar el tablero; en la carrera, el primero, si algún rival ha jugado de verdad
      const wins = room.mode === 'duo' ? ended === 'finished' : i === 0 && order.some((other) => other.player !== player && other.rows >= RIVAL_ROWS);
      return { player, own, took, line: { playerId: player.id, place: room.mode === 'duo' ? 1 : i + 1, rows, own, finishedAt: player.finishedAt, won: !quit(player) && took && wins, left: player.left } };
    });
    room.match.result = { ended, ranking: lines.map(({ line }) => line) };
    rankEnded(room, lines.map(({ player, line }) => [player, line.place]));
    room.phase = 'finished';
    room.restart = null;
    room.activityAt = ctx.now();
    for (const { player, own, took, line } of lines) {
      player.ready = false;
      if (!player.left) ctx.services.presence?.donePlaying(player.userId, room.code);     // quien se fue puede estar ya en otra
      if (player.userId === null) continue;
      player.prize = safeSettle(room, player, { own, took, ...line });
      // terminó y se fue sin esperar a los demás: ya no ve el resultado, así que se le dice
      if (player.left && line.finishedAt !== null) ctx.gateway.sendToUser(player.userId, { t: 'cw_race_over', code: room.code, place: line.place, won: line.won, coins: player.prize?.rewards.coins ?? 0 });
    }
    hub.broadcastRoom(room);
    linger(room, hub.timings[room.quick ? 'quickLingerMs' : 'finishedLingerMs']);
  }
  function linger(room, ms) { setTimer(room, ms, () => hub.closeRoom(room, 'idle')); }

  /** Premios de UN jugador, una sola vez y en una transacción: experiencia por fila y, si ha jugado bastante, monedas. */
  function settle(room, player, { own, took, won, place, rows }) {
    const { rewards: rewardsService, activity, events, crosswordHelps } = ctx.services;
    const race = room.mode === 'race';
    return ctx.tx(() => {
      let rewards = own ? rewardsService.grant(player.userId, {
        xp: own * CROSSWORD_PRIZES.onlineRowXp + (took ? CROSSWORD_PRIZES.xpDone : 0),
        coins: took ? CROSSWORD_PRIZES.onlinePlay + (won && race ? CROSSWORD_PRIZES.onlineWin : 0) : 0,
      }, { reason: 'crossword_online', gameCoins: true }) : emptyRewards();
      const helpsWon = [];
      if (took) {
        activity.incrCounter(player.userId, 'cw:online');
        if (won && race) activity.incrCounter(player.userId, 'cw:wins');
        if (won && !race) activity.incrCounter(player.userId, 'cw:duo');
        const lot = crosswordHelps?.grant(player.userId, 'online', `${room.code}:${room.match.startsAt}`);
        if (lot) helpsWon.push({ source: 'online', lot });
        rewards = mergeRewards(rewards, events.emit('crossword_online', player.userId, { mode: room.mode, quick: room.quick, won: won && race, place, players: room.players.size, rows, own }));
      } else if (own && !player.left && room.match.result.ended !== 'abandoned') {      // la ha terminado, aunque no llegue para premio: vale para Suspiro
        rewards = mergeRewards(rewards, { guides: ctx.services.guides?.finished(player.userId) });
      }
      return { rewards, wallet: users.getWallet(player.userId), helpsWon };
    });
  }
  function safeSettle(room, player, info) {
    try {
      return settle(room, player, info);
    } catch (err) {
      ctx.log.error(`crucigramas en línea: no se han podido dar los premios al jugador ${player.userId}:`, err);
      return users.getById(player.userId) ? { rewards: emptyRewards(), wallet: users.getWallet(player.userId), helpsWon: [] } : null;
    }
  }

  return { cluesOf, start, again, setReady, begin, countdown, word, help, secret, focus, checkOver, finish, linger };
}
