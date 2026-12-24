// Los crucigramas en línea sobreviven a una actualización (docs/CRUCIGRAMAS.md §6.6): el mismo juego, apagado y vuelto a arrancar
// sobre su carpeta de datos, con los jugadores dentro y volviendo solos.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { CROSSWORD_PRIZES } from '../../shared/crosswords.js';
import { openWs } from '../helpers.js';
import { ask, openRoom, sleep, solve, startCruciServer, startGame, waitPhase, waitRoom } from '../cruci-kit.js';

/** Un juego que se puede reiniciar. Los sockets no se cierran al apagarlo: los corta él, como en la realidad. */
async function restartable(t) {
  const root = mkdtempSync(join(tmpdir(), 'tg-cruci-')), servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const game = {
    root, srv: null,
    async boot(opts = {}) { game.srv = await startCruciServer({ ...opts, config: { DATA_DIR: join(root, 'data') } }); servers.push(game.srv); return game.srv; },
    async restart(opts) { await game.srv.stop(); return game.boot(opts); },
    async player(overrides) { return game.back(await game.srv.registerUser(overrides)); },
    async players(n) { return Promise.all(Array.from({ length: n }, () => game.player())); },
    /** La pestaña se vuelve a conectar sola al servidor de ahora. */
    async back(who) {
      who.ws = await openWs(game.srv.wsUrl, { client: who.client });
      await who.ws.waitFor('hello');
      return who;
    },
    saved: () => game.srv.db.prepare('SELECT * FROM crossword_saved_rooms').all().length,
  };
  await game.boot();
  return game;
}
const doneRows = (you) => you.board.rows.filter((row) => row.done).length;
const rest = (solution, from) => solution.rows.map((_, i) => i).slice(from);

describe('actualizar el juego con salas abiertas', () => {
  it('una carrera a medias: vuelven los dos y sigue sola, con sus letras y el tiempo que quedaba; se paga una vez', async (t) => {
    const game = await restartable(t);
    const [ana, leo] = await game.players(2);
    const code = await openRoom(ana, [leo]);
    const [first] = await startGame(ana, [leo]);
    const solution = game.srv.solution(code);
    await solve(ana, solution, [0, 1]);
    await ask(leo.ws, 'cw_help', { kind: 'letter', row: 0, seen: 0 });
    await game.srv.stop();
    await ana.ws.closed;
    assert.ok(ana.ws.messages.some((msg) => msg.t === 'server_restarting'));
    assert.ok(!ana.ws.messages.some((msg) => msg.t === 'cw_room_left'), 'nadie sale de su sala');

    await game.boot();
    assert.equal(game.saved(), 0, 'se borra al recuperarla');
    assert.equal(game.srv.rooms.rooms.get(code).phase, 'paused');
    await game.back(ana);
    const alone = await waitRoom(ana.ws, (room) => room.phase === 'paused');
    assert.deepEqual([alone.room.restart.back, alone.room.restart.expected, alone.you.board], [1, 2, null]);
    assert.ok(alone.room.restart.resumesAt > Date.now());
    assert.equal((await ask(ana.ws, 'cw_word', { row: 2, word: solution.rows[2] })).code, 'wrong_phase');
    await game.back(leo);
    const [mine, his] = await Promise.all([ana, leo].map((who) => waitPhase(who.ws, 'playing')));
    assert.deepEqual([mine.room.code, doneRows(mine.you), his.you.helpsLeft], [code, 2, 2]);
    assert.ok(mine.room.endsAt - Date.now() <= first.room.endsAt - first.room.startsAt);
    await solve(ana, solution, rest(solution, 2)); await solve(leo, solution);
    await waitPhase(ana.ws, 'finished');
    assert.equal(game.srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);

    await game.restart();                                       // con la sala ya acabada: vuelve el resultado, sin pagar otra vez
    await game.back(ana);
    const again = await waitPhase(ana.ws, 'finished');
    assert.equal(again.room.result.words.length, solution.rows.length);
    assert.equal(again.you.rewards.coins >= game.srv.earned(ana), true);
    assert.equal(game.srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
  });

  it('a dúo: vuelve el tablero de los dos; si uno no vuelve, el otro sigue al rato', async (t) => {
    const game = await restartable(t);
    const [ana, leo] = await game.players(2);
    const code = await openRoom(ana, [leo], { mode: 'duo' });
    await startGame(ana, [leo]);
    const solution = game.srv.solution(code);
    await solve(ana, solution, [0]); await solve(leo, solution, [1]);
    await game.restart({ timings: { restartWaitMs: 200, reconnectGraceMs: 400 } });
    await game.back(ana);
    const { room, you } = await waitPhase(ana.ws, 'playing');
    assert.deepEqual(you.board.rows.slice(0, 2).map((row) => row.by), ['p1', 'p2']);
    assert.equal(room.players[1].connected, false);
    await waitRoom(ana.ws, (r) => r.players[1].left);
    await solve(ana, solution, rest(solution, 2));
    assert.equal((await waitPhase(ana.ws, 'finished')).room.result.ended, 'finished');
  });

  it('la espera, la cuenta atrás y la cola también vuelven', async (t) => {
    const game = await restartable(t);
    const [ana, leo, noa, eva, lia] = await game.players(5);
    const lobby = await openRoom(ana, [leo], { level: 3 });
    await ask(leo.ws, 'cw_ready', { ready: true });
    game.srv.rooms.setTimings({ countdownMs: 5000 });
    const counting = await openRoom(noa, [eva]);
    await ask(eva.ws, 'cw_ready', { ready: true });
    noa.ws.send({ t: 'cw_start' });
    await waitPhase(noa.ws, 'countdown');
    await ask(lia.ws, 'cw_queue_join');
    await game.restart();
    await Promise.all([ana, leo, noa, eva, lia].map(game.back));
    const { room, you } = await waitRoom(ana.ws, (r) => r.phase === 'lobby' && r.players.every((p) => p.connected));
    assert.deepEqual([room.code, room.level, you.isHost, room.players[1].ready, room.restart], [lobby, 3, true, true, null]);
    assert.equal((await waitPhase(noa.ws, 'playing')).room.code, counting);
    assert.equal((await lia.ws.waitFor('cw_queue')).status, 'waiting');
  });

  it('no vuelve nadie: cada uno cobra lo que llevaba y la sala se cierra', async (t) => {
    const game = await restartable(t);
    const [ana, leo] = await game.players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    await solve(leo, game.srv.solution(code), [0, 1]);
    await solve(ana, game.srv.solution(code), rest(game.srv.solution(code), 1));
    await game.restart({ timings: { restartWaitMs: 60, reconnectGraceMs: 150 } });
    await sleep(400);
    assert.equal(game.srv.rooms.rooms.size, 0);
    assert.equal(game.srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
    assert.equal(game.srv.earned(leo), 0);
  });

  it('quien ya había terminado y no vuelve conserva la victoria', async (t) => {
    const game = await restartable(t);
    const [ana, leo] = await game.players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    const solution = game.srv.solution(code);
    await solve(leo, solution, [0, 1]);
    await solve(ana, solution);
    await game.restart({ timings: { restartWaitMs: 60, reconnectGraceMs: 100 } });
    await game.back(leo);
    const { room } = await waitPhase(leo.ws, 'finished');
    assert.deepEqual(room.result.ranking.map((line) => [line.playerId, line.won]), [['p1', true], ['p2', false]]);
    assert.equal(game.srv.earned(ana), CROSSWORD_PRIZES.onlinePlay + CROSSWORD_PRIZES.onlineWin);
  });

  it('dos reinicios seguidos sin que vuelva nadie: no se pierde ni se paga', async (t) => {
    const game = await restartable(t);
    const [ana, leo] = await game.players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    await solve(ana, game.srv.solution(code), [0, 1]);
    await game.restart(); await game.restart();
    await Promise.all([ana, leo].map(game.back));
    assert.equal(doneRows((await waitPhase(ana.ws, 'playing')).you), 2);
  });

  it('si es de hace demasiado o el crucigrama ha cambiado, se da por perdida y se dice', async (t) => {
    for (const spoil of [
      (db) => db.prepare('UPDATE crossword_saved_rooms SET saved_at = saved_at - 16 * 60000').run(),
      (db) => db.prepare(`UPDATE crossword_saved_rooms SET state = replace(state, '"rev":"', '"rev":"x')`).run(),
    ]) {
      const game = await restartable(t);
      const [ana, leo] = await game.players(2);
      const code = await openRoom(ana, [leo]);
      await startGame(ana, [leo]);
      await game.srv.stop();
      const { default: Database } = await import('better-sqlite3');
      const file = readdirSync(join(game.root, 'data')).find((name) => name.endsWith('.db') || name.endsWith('.sqlite'));
      const db = new Database(join(game.root, 'data', file));
      assert.equal(spoil(db).changes, 1);
      db.close();
      await game.boot();
      await game.back(ana);
      const left = await ana.ws.waitFor('cw_room_left');
      assert.deepEqual([left.code, left.reason], [code, 'server_closing']);
      assert.equal((await ask(ana.ws, 'cw_room_create', { mode: 'race', level: 1 })).t, 'cw_room', 'y puede entrar en otra');
    }
  });

  it('lo guardado no lleva soluciones, y al recuperarlo no quedan nombres en los huecos de la base', async (t) => {
    const game = await restartable(t);
    const [ana, leo] = await game.players(2);
    const code = await openRoom(ana, [leo]);
    await startGame(ana, [leo]);
    const solution = game.srv.solution(code);
    await solve(ana, solution, [0]);
    await game.srv.stop();
    const files = () => readdirSync(join(game.root, 'data')).filter((name) => /\.(db|sqlite)(-wal)?$/.test(name)).map((name) => readFileSync(join(game.root, 'data', name)).toString('latin1')).join('');
    const kept = files();
    assert.ok(kept.includes(`"code":"${code}"`), 'está guardada');
    for (const word of [solution.secret, ...solution.rows.slice(1)]) assert.ok(!kept.includes(Buffer.from(word).toString('latin1')));
    await game.boot();
    assert.ok(!files().includes(`"code":"${code}"`));
  });

  it('mientras no estaba: cuenta borrada, online apagado o interruptor apagado', async (t) => {
    const game = await restartable(t);
    const [ana, leo, noa, eva] = await game.players(4);
    const code = await openRoom(ana, [leo, noa, eva]);
    await startGame(ana, [leo, noa, eva]);
    await game.srv.stop();
    await game.boot({ beforeListen({ db, services }) {
      db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(leo.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(noa.id);
      services.control.update(null, { modes: { 'crosswords-online': false } });
    } });
    await Promise.all([ana, eva].map(game.back));
    const { room } = await waitPhase(ana.ws, 'playing');
    assert.equal(room.code, code, 'lo que se estaba jugando, termina');
    assert.deepEqual(room.players.map((p) => [p.left, p.name === 'Jugador eliminado']), [[false, false], [true, false], [true, true], [false, false]]);
  });
});
