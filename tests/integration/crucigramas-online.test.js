// Crucigramas en línea (docs/CRUCIGRAMAS.md §6.6) con varios clientes de verdad: carrera, a dúo, buscar rival, invitaciones,
// permisos, interruptores, desconexiones, abandonos, un solo asiento entre los dos juegos y que ninguna solución viaje antes de tiempo.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { CROSSWORD_ONLINE, CROSSWORD_PRIZES } from '../../shared/crosswords.js';
import { ask, openRoom, sleep, solve, startCruciServer, startGame, waitError, waitPhase, waitRoom } from '../cruci-kit.js';

let srv;
const live = [];
const players = async (n, overrides = {}) => { const list = await Promise.all(Array.from({ length: n }, () => srv.player(overrides))); live.push(...list); return list; };
const finished = (who) => waitPhase(who.ws, 'finished');
before(async () => { srv = await startCruciServer(); });
after(async () => { for (const who of live) await who.ws.close(); await srv.stop(); });

const control = (patch) => srv.services.control.update(null, patch);

describe('salas y carrera', () => {
  it('una carrera de tres: se ve por dónde van los demás, sin sus letras, y gana el primero en terminar', async () => {
    const [ana, leo, noa] = await players(3, { grade: 4 });
    const code = await openRoom(ana, [leo, noa]);
    const start = await startGame(ana, [leo, noa]);
    const solution = srv.solution(code), total = solution.rows.length;
    for (const { room, you } of start) {
      assert.equal(room.rows, total);
      assert.ok(you.board.rows.every((row) => row.cells.every((cell) => cell === null) && row.word === null));
      assert.equal(you.helpsLeft, CROSSWORD_ONLINE.helps.race);
      assert.equal(room.result, null);
    }
    assert.equal(start[0].you.isHost, true);
    assert.equal(start[1].you.isHost, false);

    await solve(leo, solution, [0, 1]);
    const progress = await ana.ws.waitFor('cw_progress', { where: (msg) => msg.rows === 2 });
    assert.equal(progress.playerId, 'p2');
    assert.ok(!JSON.stringify(ana.ws.messages).includes(solution.rows[0]), 'la palabra del otro no le llega');

    const before = Date.now();
    const last = await solve(ana, solution);
    assert.ok(last.lastCallAt >= before && last.endsAt <= last.lastCallAt + srv.rooms.timings.lastCallMs);
    assert.equal((await waitError(await dup(ana, 'cw_word', { row: 0, word: 'A' }), 'wrong_phase')).code, 'wrong_phase');
    const { room, you } = await finished(ana);              // a Leo y a Noa se les acaba la última llamada
    assert.equal(room.result.ended, 'time');
    assert.deepEqual(room.result.ranking.map((line) => [line.playerId, line.place, line.rows, line.won]), [['p1', 1, total, true], ['p2', 2, 2, false], ['p3', 3, 0, false]]);
    assert.deepEqual(room.result.words.length, total);
    assert.equal(srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
    assert.ok(you.rewards.coins >= srv.earned(ana));
    assert.ok(you.rewards.xp >= total * CROSSWORD_PRIZES.onlineRowXp + CROSSWORD_PRIZES.xpDone);
    assert.deepEqual(you.wallet, srv.services.users.getWallet(ana.id));
    const second = await finished(leo), third = await finished(noa);
    assert.equal(second.you.rewards.coins, 0, 'menos de la mitad de las filas: solo experiencia');
    assert.equal(second.you.rewards.xp, 2 * CROSSWORD_PRIZES.onlineRowXp);
    assert.equal(third.you.rewards.xp, 0);
    assert.equal(srv.services.activity.getCounter(ana.id, 'cw:wins'), 1);
    assert.equal(srv.services.activity.getCounter(leo.id, 'cw:online'), 0);
    // Cuenta para los logros generales de jugar en línea, no solo para los de crucigramas; a quien no ha jugado bastante, no.
    assert.deepEqual(['primera-batalla', 'victorias-online-1', 'cruci-online'].filter((id) => !you.rewards.achievements.some((one) => one.id === id)), []);
    assert.deepEqual(second.you.rewards.achievements, []);

    // Otra: quien quiere se apunta; al volver a la espera sale ya listo. Y es otro crucigrama.
    leo.ws.drain();
    await ask(leo.ws, 'cw_ready', { ready: true });
    assert.equal((await ask(leo.ws, 'cw_again')).code, 'not_host');
    const again = await ask(ana.ws, 'cw_again');
    assert.equal(again.room.phase, 'lobby');
    assert.deepEqual(again.room.players.map((p) => p.ready), [false, true, false]);
    assert.equal(again.you.board, null);
    assert.equal((await ask(ana.ws, 'cw_start')).code, 'not_ready');
    const puzzle = srv.rooms.rooms.get(code).used[0];
    await startGame(ana, [leo, noa]);
    assert.notEqual(srv.rooms.rooms.get(code).match.puzzle, puzzle);
  });

  /** Manda sin esperar y devuelve el mismo ws, para leer el error con waitError. */
  const dup = async (who, t, data) => { who.ws.send({ t, ...data }); return who.ws; };

  it('gana quien termina antes, y si han terminado todos no se espera', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    const solution = srv.solution(code);
    await solve(leo, solution);
    await solve(ana, solution);
    const { room } = await finished(ana);
    assert.equal(room.result.ended, 'finished');
    assert.deepEqual(room.result.ranking.map((line) => line.playerId), ['p2', 'p1']);
  });

  it('fallar deja las letras buenas; la secreta se adivina; las ayudas son tres, no repiten y no gastan las guardadas', async () => {
    const [ana, leo] = await players(2);
    const bag = srv.services.crosswordHelps?.bag(ana.id);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    const { rows, secret } = srv.solution(code);
    const wrong = await ask(ana.ws, 'cw_word', { row: 0, word: rows[0][0] + (rows[0][1] === 'A' ? 'E' : 'A') + rows[0].slice(2) });
    assert.equal(wrong.outcome.status, 'wrong');
    assert.equal(wrong.board.rows[0].cells[0], rows[0][0]);
    assert.equal(wrong.board.rows[0].cells[1], null);
    assert.equal((await ask(ana.ws, 'cw_word', { row: 0, word: 'A' })).outcome.status, 'length');
    assert.equal((await ask(ana.ws, 'cw_word', { row: 15, word: 'A' })).code, 'validation');

    const used = await ask(ana.ws, 'cw_help', { kind: 'letter', row: 1, cell: 1, seen: 0 });
    assert.deepEqual([used.outcome.status, used.outcome.cell, used.helpsLeft], ['used', 1, 2]);
    assert.equal(used.board.rows[1].cells[1], rows[1][1]);
    assert.equal((await ask(ana.ws, 'cw_help', { kind: 'letter', row: 1, seen: 0 })).outcome.status, 'stale', 'un doble toque no gasta dos');
    assert.equal((await ask(ana.ws, 'cw_help', { kind: 'sweep', row: 1, seen: 1 })).helpsLeft, 1);
    assert.equal((await ask(ana.ws, 'cw_help', { kind: 'sweep', row: 1, seen: 2 })).outcome.status, 'useless');
    assert.equal((await ask(ana.ws, 'cw_help', { kind: 'column', row: 2, seen: 2 })).helpsLeft, 0);
    assert.equal((await ask(ana.ws, 'cw_help', { kind: 'letter', row: 2, seen: 3 })).code, 'no_help');
    assert.equal((await ask(ana.ws, 'cw_help', { kind: 'word', row: 2, seen: 3 })).code, 'validation', 'aquí no hay Susurro');
    if (bag) assert.deepEqual(srv.services.crosswordHelps.bag(ana.id), bag);

    const guess = await ask(ana.ws, 'cw_secret', { word: secret });
    assert.equal(guess.outcome.status, 'right');
    assert.equal(guess.board.secret.word.length, secret.length);
    const seen = await leo.ws.waitFor('cw_progress', { where: (msg) => msg.secret });
    assert.deepEqual(Object.keys(seen).sort(), ['endsAt', 'finishedAt', 'lastCallAt', 'playerId', 'rows', 'secret', 't']);
    assert.ok(!JSON.stringify(leo.ws.messages).includes(secret));
  });

  it('hasta el final, nada de lo que recibe un jugador lleva una solución que no haya destapado', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo], { level: 3 });
    await startGame(ana, [leo]);
    const solution = srv.solution(code);
    await solve(ana, solution, solution.rows.map((_, i) => i).slice(0, -1));
    await sleep(30);
    const heard = JSON.stringify(leo.ws.messages);
    for (const word of [solution.secret, ...solution.rows]) assert.ok(!heard.includes(word), 'a Leo no le llega ninguna palabra');
    assert.ok(!heard.includes('o-3-'), 'ni qué crucigrama es');
    assert.ok(!JSON.stringify(ana.ws.messages).includes(solution.rows.at(-1)));
  });

  it('entrar: códigos que no son, sala llena, partida empezada; y el mando es del anfitrión', async () => {
    const [ana, leo, noa] = await players(3);
    const code = await openRoom(ana, [leo], { mode: 'duo' });
    assert.equal((await ask(noa.ws, 'cw_room_join', { code })).code, 'room_full');
    assert.equal((await ask(noa.ws, 'cw_room_join', { code: 'ZZZZZ' })).code, 'room_not_found');
    assert.equal((await ask(noa.ws, 'cw_room_join', { code: 'no' })).code, 'validation');
    assert.equal((await ask(noa.ws, 'cw_word', { row: 0, word: 'A' })).code, 'not_in_room');
    assert.equal((await ask(leo.ws, 'cw_start')).code, 'not_host');
    assert.equal((await ask(leo.ws, 'cw_room_config', { level: 3 })).code, 'not_host');
    assert.equal((await ask(ana.ws, 'cw_start')).code, 'not_ready');
    assert.equal((await ask(ana.ws, 'cw_room_config', { mode: 'race', level: 3 })).room.level, 3);
    assert.equal((await ask(noa.ws, 'cw_room_join', { code })).t, 'cw_room');
    assert.equal((await ask(ana.ws, 'cw_room_config', { mode: 'duo' })).code, 'room_full', 'tres no caben a dúo');
    const kicked = await ask(ana.ws, 'cw_kick', { playerId: 'p3' });
    assert.equal(kicked.room.players.length, 2);
    assert.equal((await noa.ws.waitFor('cw_room_left')).reason, 'kicked');
    assert.equal((await ask(noa.ws, 'cw_room_join', { code })).code, 'banned', 'no puede volver');
    const [lucas] = await players(1);
    await startGame(ana, [leo]);
    assert.equal((await ask(lucas.ws, 'cw_room_join', { code })).code, 'game_in_progress');
    assert.equal((await ask(ana.ws, 'cw_kick', { playerId: 'p2' })).code, 'wrong_phase', 'en plena partida no se echa a nadie');
  });

  it('hacen falta dos; si el anfitrión se va, manda otro; con la sala vacía, se cierra', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana);
    assert.equal((await ask(ana.ws, 'cw_start')).code, 'need_players');
    await ask(leo.ws, 'cw_room_join', { code });
    assert.equal((await ask(ana.ws, 'cw_room_leave')).reason, 'left');
    const { room, you } = await waitRoom(leo.ws, (r) => r.players.length === 1);
    assert.equal(room.hostId, you.id);
    await ask(leo.ws, 'cw_room_leave');
    assert.equal(srv.rooms.rooms.has(code), false);
    assert.equal((await ask(leo.ws, 'cw_room_leave')).code, 'not_in_room');
  });

  it('gestos: a todos, de la lista y con freno', async () => {
    const [ana, leo] = await players(2);
    await openRoom(ana, [leo]);
    await ask(ana.ws, 'cw_emote', { kind: 'phrase', i: 1 });
    const got = await leo.ws.waitFor('cw_emote');
    assert.deepEqual([got.playerId, got.kind, got.i], ['p1', 'phrase', 1]);
    assert.equal((await ask(ana.ws, 'cw_emote', { kind: 'emote', i: 99 })).code, 'validation');
  });
});

describe('a dúo', () => {
  it('un tablero para los dos: se ve lo que acierta y dónde mira el otro, y ganan juntos', async () => {
    const [ana] = await players(1, { grade: 1 });
    const [leo] = await players(1, { grade: 6 });
    const code = await openRoom(ana, [leo], { mode: 'duo', level: 1 });
    const [mine, his] = await startGame(ana, [leo]);
    assert.notEqual(mine.you.board.rows[0].clue, his.you.board.rows[0].clue, 'cada uno, la pista de su nivel');
    assert.equal(mine.you.helpsLeft, CROSSWORD_ONLINE.helps.duo);
    leo.ws.send({ t: 'cw_focus', row: 2 });
    assert.deepEqual((({ playerId, row }) => ({ playerId, row }))(await ana.ws.waitFor('cw_focus')), { playerId: 'p2', row: 2 });

    const solution = srv.solution(code), total = solution.rows.length;
    await solve(ana, solution, [0]);
    const seen = await leo.ws.waitFor('cw_board');
    assert.deepEqual([seen.by, seen.board.rows[0].by, seen.rid], ['p1', 'p1', undefined]);
    assert.equal(seen.board.rows[1].clue, his.you.board.rows[1].clue, 'le llega con SUS pistas');
    // Los dos a la vez en la misma fila: vale la del primero, y al otro no le cuenta como fallo.
    const [a, b] = await Promise.all([ana, leo].map((who) => ask(who.ws, 'cw_word', { row: 1, word: solution.rows[1] })));
    assert.deepEqual([a.outcome.status, b.outcome.status].sort(), ['done', 'right']);
    await ask(ana.ws, 'cw_help', { kind: 'letter', row: 2, seen: 0 });
    assert.equal((await ask(leo.ws, 'cw_help', { kind: 'letter', row: 2, seen: 0 })).outcome.status, 'stale', 'pedida a la vez, solo se gasta una');
    await solve(leo, solution, solution.rows.map((_, i) => i).slice(2));
    for (const who of [ana, leo]) {
      const { room, you } = await finished(who);
      assert.equal(room.result.ended, 'finished');
      assert.ok(room.result.ranking.every((line) => line.place === 1));
      assert.equal(room.result.ranking.reduce((sum, line) => sum + line.own, 0), total);
      const own = room.result.ranking.find((line) => line.playerId === you.id);
      assert.equal(own.won, own.own >= Math.ceil(total / 4));
      assert.equal(srv.earned(who), own.won ? CROSSWORD_PRIZES.onlinePlay : 0, 'a dúo no hay premio por ganar a nadie');
    }
    assert.equal(srv.services.activity.getCounter(leo.id, 'cw:duo'), 1);
    const has = (id) => srv.services.achievements.list(leo.id).achievements.find((one) => one.id === id);
    assert.equal(has('primera-batalla').completed, true);
    assert.equal(has('victorias-online-1').tier, 0, 'a dúo no se gana a nadie');
    // Suma con lo de Trivial, y lo jugado antes también vale.
    srv.services.activity.incrCounter(leo.id, 'online_games', 6);
    assert.equal(has('batallas-10').progress, 7);
  });

  it('si el otro se va, se puede terminar solo', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo], { mode: 'duo' });
    await startGame(ana, [leo]);
    await ask(leo.ws, 'cw_room_leave');
    const left = await waitRoom(ana.ws, (room) => room.players[1].left);
    assert.equal(left.room.phase, 'playing');
    await solve(ana, srv.solution(code));
    const { room } = await finished(ana);
    assert.deepEqual(room.result.ranking.map((line) => line.won), [true, false]);
  });
});

describe('buscar rival', () => {
  it('empareja a dos, al nivel del más pequeño, y la revancha empieza cuando quieren los dos', async () => {
    const [ana] = await players(1, { grade: 6 });
    const [leo] = await players(1, { grade: 1 });
    const waiting = await ask(ana.ws, 'cw_queue_join');
    assert.equal(waiting.status, 'waiting');
    const matched = await ask(leo.ws, 'cw_queue_join');
    assert.equal(matched.status, 'matched');
    const { room, you } = await waitPhase(ana.ws, 'playing');
    assert.deepEqual([room.quick, room.mode, room.level, room.hostId, you.isHost], [true, 'race', 1, null, false]);
    assert.equal(srv.rooms.roomInfo(room.code), null, 'una rápida no se enseña por su código');
    await solve(leo, srv.solution(room.code));
    await solve(ana, srv.solution(room.code));
    await finished(ana); await finished(leo);
    await ask(ana.ws, 'cw_ready', { ready: true });
    assert.ok((await waitRoom(leo.ws, (r) => r.phase === 'finished' && r.players[0].ready)));
    ana.ws.drain(); leo.ws.drain();
    leo.ws.send({ t: 'cw_ready', ready: true });
    assert.equal((await waitPhase(ana.ws, 'playing')).room.players.length, 2);
    await ask(ana.ws, 'cw_room_leave');
  });

  it('salir de la cola; y al desconectarse, también', async () => {
    const [ana, leo] = await players(2);
    await ask(ana.ws, 'cw_queue_join');
    assert.equal((await ask(ana.ws, 'cw_queue_leave')).status, 'left');
    assert.equal(srv.rooms.stats().queue, 0);
    await ask(leo.ws, 'cw_queue_join');
    await leo.ws.close();
    await sleep(30);
    assert.equal(srv.rooms.stats().queue, 0);
  });
});

describe('caídas y abandonos', () => {
  it('se cae y vuelve a tiempo: su tablero sigue; la carrera no se ha parado', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    const solution = srv.solution(code);
    await solve(leo, solution, [0, 1]);
    await leo.ws.close();
    await waitRoom(ana.ws, (room) => room.phase === 'playing' && !room.players[1].connected);
    await solve(ana, solution, [0]);
    await srv.connect(leo);
    const { you } = await waitPhase(leo.ws, 'playing');
    assert.equal(you.board.rows.filter((row) => row.done).length, 2);
    await solve(leo, solution, solution.rows.map((_, i) => i).slice(2));
  });

  it('no vuelve: sale; con dos filas suyas, quien queda puede terminar y gana', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    const solution = srv.solution(code);
    await solve(leo, solution, [0, 1]);
    await leo.ws.close();
    const alone = await waitRoom(ana.ws, (room) => room.players[1].left);
    assert.equal(alone.room.phase, 'playing');
    await solve(ana, solution);
    const { room } = await finished(ana);
    assert.equal(room.result.ranking[0].won, true);
    assert.equal(srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
  });

  it('el rival se va sin haber jugado: se acaba y no hay premio por ganar, solo la experiencia de las filas', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    await solve(ana, srv.solution(code), [0, 1, 2]);
    await solve(leo, srv.solution(code), [0]);
    await ask(leo.ws, 'cw_room_leave');
    const { room, you } = await finished(ana);
    assert.equal(room.result.ended, 'abandoned');
    assert.equal(room.result.ranking[0].won, false);
    assert.deepEqual([you.rewards.coins, you.rewards.xp], [0, 3 * CROSSWORD_PRIZES.onlineRowXp]);
    assert.equal(srv.services.activity.getCounter(ana.id, 'cw:online'), 0);
  });

  it('quien se va puede entrar en otra; al acabar la primera cobra lo suyo y no le toca la marca de «jugando»', async () => {
    const [ana, leo, noa] = await players(3);
    const code = await openRoom(ana, [leo, noa]);
    await startGame(ana, [leo, noa]);
    const solution = srv.solution(code);
    await solve(leo, solution, solution.rows.map((_, i) => i).slice(0, -1));
    await ask(leo.ws, 'cw_room_leave');
    const [eva] = await players(1);
    await openRoom(leo, [eva]);
    await startGame(leo, [eva]);
    await solve(ana, solution); await solve(noa, solution);
    const { room } = await finished(ana);
    assert.deepEqual(room.result.ranking.at(-1), { ...room.result.ranking.at(-1), playerId: 'p2', left: true, won: false });
    assert.equal(srv.earned(leo), CROSSWORD_PRIZES.onlinePlay);
    assert.equal(srv.services.presence.statusOf(leo.id), 'playing');
  });

  it('quien termina el primero y se va conserva el puesto, la victoria y el premio, y se entera', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    const solution = srv.solution(code), total = solution.rows.length;
    await solve(leo, solution, [0, 1]);
    await solve(ana, solution);
    await ask(ana.ws, 'cw_room_leave');
    assert.equal((await waitRoom(leo.ws, (room) => room.players[0].left)).room.phase, 'playing', 'los demás siguen');
    await solve(leo, solution, [2]);
    const { room } = await finished(leo);                      // se le acaba la última llamada
    assert.deepEqual(room.result.ranking.map((line) => [line.playerId, line.place, line.rows, line.won, line.left]), [['p1', 1, total, true, true], ['p2', 2, 3, false, false]]);
    assert.equal(srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
    assert.equal(srv.services.activity.getCounter(ana.id, 'cw:wins'), 1);
    assert.equal(srv.services.activity.getCounter(leo.id, 'cw:wins'), 0);
    const told = await ana.ws.waitFor('cw_race_over');
    assert.deepEqual([told.code, told.place, told.won], [code, 1, true]);
    assert.ok(told.coins >= srv.earned(ana));
    assert.ok(!leo.ws.messages.some((msg) => msg.t === 'cw_race_over'), 'quien está en la sala ya ve el resultado');
  });

  it('y si a quien ha terminado se le corta la conexión, también; quien se va a medias queda el último, aunque lleve más filas', async () => {
    const [ana, leo, noa] = await players(3);
    const code = await openRoom(ana, [leo, noa]);
    await startGame(ana, [leo, noa]);
    const solution = srv.solution(code);
    await solve(noa, solution, [0, 1, 2]);
    await ask(noa.ws, 'cw_room_leave');
    const { reconnectGraceMs } = srv.rooms.timings;
    try {
      srv.rooms.setTimings({ reconnectGraceMs: 60 });
      await solve(ana, solution);
      await ana.ws.close();
      await waitRoom(leo.ws, (room) => room.players[0].left);  // ha pasado el margen y ha perdido el sitio
      await solve(leo, solution, [0]);
      const { room } = await finished(leo);
      assert.deepEqual(room.result.ranking.map((line) => [line.playerId, line.won, line.left]), [['p1', true, true], ['p2', false, false], ['p3', false, true]]);
      assert.equal(srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
    } finally { srv.rooms.setTimings({ reconnectGraceMs }); }
  });

  it('en una rápida, igual: el segundo termina después y queda segundo', async () => {
    const [ana, leo] = await players(2, { grade: 4 });
    await ask(ana.ws, 'cw_queue_join'); await ask(leo.ws, 'cw_queue_join');
    const { room: { code } } = await waitPhase(ana.ws, 'playing');
    const solution = srv.solution(code);
    await solve(ana, solution);
    await ask(ana.ws, 'cw_room_leave');
    await solve(leo, solution);
    const { room } = await finished(leo);
    assert.deepEqual([room.result.ended, ...room.result.ranking.map((line) => line.won)], ['finished', true, false]);
    assert.equal(srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
    assert.equal(srv.earned(leo), CROSSWORD_PRIZES.onlinePlay);
  });

  it('contra alguien que no juega no hay victoria: ni se paga ni se cuenta, solo la participación', async () => {
    for (const rows of [[], [0]]) {
      const [ana, leo] = await players(2);
      const code = await openRoom(ana, [leo]);
      await startGame(ana, [leo]);
      await solve(leo, srv.solution(code), rows);
      await solve(ana, srv.solution(code));
      const { room } = await finished(ana);
      assert.deepEqual(room.result.ranking.map((line) => [line.playerId, line.place, line.won]), [['p1', 1, false], ['p2', 2, false]]);
      assert.equal(srv.earned(ana), CROSSWORD_PRIZES.onlinePlay);
      assert.equal(srv.services.activity.getCounter(ana.id, 'cw:wins'), 0);
      assert.equal(srv.services.activity.getCounter(ana.id, 'cw:online'), 1);
    }
  });

  it('en una sala con código, quien se fue sin querer puede volver a su tablero mientras se juega', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    await solve(leo, srv.solution(code), [0, 1]);
    await ask(leo.ws, 'cw_room_leave');
    const back = await ask(leo.ws, 'cw_room_join', { code });
    assert.equal(back.you.board.rows.filter((row) => row.done).length, 2);
    assert.equal(back.room.players[1].left, false);
  });

  it('otra pestaña se queda con el sitio y la primera se entera', async () => {
    const [ana] = await players(1);
    const code = await openRoom(ana);
    const old = ana.ws;
    await srv.connect(ana); live.push({ ws: old });
    const session = await ana.ws.waitFor('cw_session');
    assert.deepEqual([session.room.code, session.room.here], [code, false]);
    assert.equal((await ask(ana.ws, 'cw_room_resume')).room.code, code);
    assert.equal((await old.waitFor('cw_room_left')).reason, 'replaced');
    assert.equal((await ask(old, 'cw_start')).code, 'not_in_room');
  });

  it('se van los dos: la partida acaba y la sala se cierra, sin temporizadores sueltos', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    await solve(leo, srv.solution(code), [0, 1]);
    await solve(ana, srv.solution(code));
    await Promise.all([ana.ws.close(), leo.ws.close()]);
    await sleep(700);
    assert.equal(srv.rooms.rooms.has(code), false);
    assert.equal(srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
  });
});

describe('invitar a un amigo', () => {
  it('llega, se acepta y se entra; solo a amigos conectados y con permiso', async () => {
    const [ana, leo, noa] = await players(3);
    const code = await openRoom(ana, [], { mode: 'duo' });
    assert.equal((await ask(ana.ws, 'cw_invite', { userId: leo.id })).code, 'not_friends');
    srv.befriend(ana, leo); srv.befriend(ana, noa);
    assert.equal((await ask(ana.ws, 'cw_invite', { userId: leo.id })).t, 'cw_invite_sent');
    const { invite } = await leo.ws.waitFor('cw_invite');
    assert.deepEqual([invite.code, invite.mode, invite.from.username], [code, 'duo', ana.username]);
    leo.ws.send({ t: 'cw_session_get' });
    assert.equal((await leo.ws.waitFor('cw_session', { where: (msg) => msg.invites.length })).invites[0].id, invite.id);
    assert.equal((await ask(leo.ws, 'cw_invite_reply', { inviteId: invite.id, accept: true })).room.code, code);
    assert.equal((await ana.ws.waitFor('cw_invite_result')).accepted, true);
    assert.equal((await ask(ana.ws, 'cw_invite', { userId: noa.id })).code, 'room_full');
    assert.equal((await ask(ana.ws, 'cw_invite', { userId: leo.id })).code, 'already_in_room');
    await ask(leo.ws, 'cw_room_leave');
    srv.services.users.setOnlinePermission?.(leo.id, 'off') ?? srv.db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(leo.id);
    assert.equal((await ask(ana.ws, 'cw_invite', { userId: leo.id })).code, 'friend_unavailable');
    await noa.ws.close();
    await sleep(30);
    assert.equal((await ask(ana.ws, 'cw_invite', { userId: noa.id })).code, 'friend_offline');
  });

  it('caduca, y se puede decir que no', async () => {
    const [ana, leo] = await players(2);
    srv.befriend(ana, leo);
    await openRoom(ana);
    await ask(ana.ws, 'cw_invite', { userId: leo.id });
    const first = (await leo.ws.waitFor('cw_invite')).invite;
    leo.ws.send({ t: 'cw_invite_reply', inviteId: first.id, accept: false });
    assert.equal((await ana.ws.waitFor('cw_invite_result')).accepted, false);
    await ask(ana.ws, 'cw_invite', { userId: leo.id });
    const second = (await leo.ws.waitFor('cw_invite')).invite;
    await sleep(srv.rooms.timings.inviteTtlMs + 50);
    assert.equal((await ask(leo.ws, 'cw_invite_reply', { inviteId: second.id, accept: true })).code, 'invite_expired');
  });
});

describe('permisos e interruptores', () => {
  const permission = (who, value) => { srv.db.prepare('UPDATE users SET online_permission = ? WHERE id = ?').run(value, who.id); srv.services.online.permissionChanged(who.id); };

  it('solo salas con código: no busca rival. Apagado: nada, y sale de donde esté', async () => {
    const [ana, leo] = await players(2);
    permission(ana, 'private-only');
    assert.equal((await ask(ana.ws, 'cw_queue_join')).code, 'online_private_only');
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    permission(leo, 'off');
    assert.equal((await leo.ws.waitFor('cw_room_left')).reason, 'not_allowed');
    assert.equal((await leo.ws.waitFor('cw_session', { where: (msg) => !msg.canRooms })).room, null);
    for (const [t, data] of [['cw_room_create', { mode: 'duo', level: 1 }], ['cw_room_join', { code }], ['cw_queue_join', {}]]) assert.equal((await ask(leo.ws, t, data)).code, 'online_off');
  });

  it('el profe lo apaga: fuera la cola y las salas en espera; lo que se juega termina, sin «otra»', async () => {
    const [ana, leo, noa, eva] = await players(4);
    const playing = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    await openRoom(noa);
    await ask(eva.ws, 'cw_queue_join');
    try {
      control({ modes: { 'crosswords-online': false } });
      assert.equal((await noa.ws.waitFor('cw_room_left')).reason, 'mode_off');
      assert.equal((await eva.ws.waitFor('cw_queue', { where: (msg) => msg.status === 'left' })).reason, 'mode_off');
      const refused = await ask(noa.ws, 'cw_room_create', { mode: 'race', level: 1 });
      assert.deepEqual([refused.code, refused.details.reason, refused.details.mode], ['locked', 'mode_off', 'crosswords-online']);
      await solve(ana, srv.solution(playing)); await solve(leo, srv.solution(playing));
      await finished(ana);
      assert.equal((await ask(ana.ws, 'cw_again')).code, 'locked');
      noa.ws.send({ t: 'cw_session_get' });
      assert.equal((await noa.ws.waitFor('cw_session')).on, false);
    } finally {
      control({ modes: { 'crosswords-online': true } });
    }
  });

  it('sin el interruptor general tampoco hay salas; y un invitado no entra nunca', async () => {
    const [ana] = await players(1);
    try {
      control({ modes: { crosswords: false } });
      assert.equal((await ask(ana.ws, 'cw_room_create', { mode: 'race', level: 1 })).details.mode, 'crosswords');
    } finally {
      control({ modes: { crosswords: true } });
    }
    const guest = await srv.connectWs({ guest: true });
    live.push({ ws: guest });
    await guest.waitFor('hello');
    assert.equal((await ask(guest, 'cw_room_create', { mode: 'race', level: 1 })).t, 'error');
  });
});

describe('los dos juegos a la vez', () => {
  it('un solo asiento por jugador: jugando en uno no se entra en el otro; esperando, se suelta solo', async () => {
    const [ana, leo] = await players(2);
    ana.ws.send({ t: 'room_create', mode: 'private', config: {} });
    const { room: trivia } = await ana.ws.waitFor('room');
    const code = await openRoom(ana, [leo]);
    assert.equal((await ana.ws.waitFor('room_left')).code, trivia.code, 'deja la sala del Trivial');
    await startGame(ana, [leo]);
    ana.ws.send({ t: 'room_create', mode: 'private', config: {} });
    const refused = await waitError(ana.ws, 'already_in_room');
    assert.deepEqual(refused.details, { code, game: 'crosswords' });
    ana.ws.send({ t: 'queue_join' });
    await waitError(ana.ws, 'already_in_room');
    await ask(ana.ws, 'cw_room_leave'); await ask(leo.ws, 'cw_room_leave');

    await ask(ana.ws, 'cw_queue_join');
    ana.ws.send({ t: 'queue_join' });
    await ana.ws.waitFor('queue');
    assert.equal(srv.rooms.stats().queue, 0, 'no se busca rival en los dos');
    await ask(ana.ws, 'cw_queue_join');
    assert.equal(srv.services.online.stats().queue, 0);
    await ask(ana.ws, 'cw_queue_leave');
  });

  it('GET /online/rooms/:code: con ?juegos=1 dice de qué juego es; sin él, una pestaña anterior tiene que recargar', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [], { mode: 'duo' });
    const info = await leo.client.get(`/api/online/rooms/${code}?juegos=1`);
    assert.deepEqual(info.body.room, { code, game: 'crosswords', mode: 'duo', phase: 'lobby', title: null, hostName: ana.username, players: 1, maxPlayers: 2, guestsAllowed: false, joinable: true, reason: null });
    const old = await leo.client.get(`/api/online/rooms/${code}`);
    assert.deepEqual([old.status, old.body.error.code], [409, 'client_outdated']);
    leo.ws.send({ t: 'room_join', code });
    await waitError(leo.ws, 'room_not_found');
    leo.ws.send({ t: 'room_create', mode: 'private', config: {} });
    const { room } = await leo.ws.waitFor('room');
    assert.equal((await ana.client.get(`/api/online/rooms/${room.code}?juegos=1`)).body.room.game, 'trivia');
    assert.equal((await ana.client.get(`/api/online/rooms/${room.code}`)).body.room.game, undefined, 'como siempre');
  });

  it('borrar la cuenta en plena partida: el otro sigue, sin su nombre', async () => {
    const [ana, leo] = await players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    await solve(leo, srv.solution(code), [0, 1]);
    ana.ws.drain();
    srv.services.accountData.deleteUser(leo.id);
    const { room } = await waitRoom(ana.ws, (r) => r.players[1].left && r.players[1].userId === null);
    assert.equal(room.players[1].name, 'Jugador eliminado');
    await solve(ana, srv.solution(code));
    assert.equal((await finished(ana)).room.result.ranking[0].won, true);
  });
});
