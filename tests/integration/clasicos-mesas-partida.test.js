// Clásicos · una partida por el cable: turnos, `rid`, premios al acabar y al irse a mitad, revancha, mirar, caídas, mesas rotas, borrar la cuenta y
// que nadie vea lo que no le toca (docs/CLASICOS.md §5.2 a §5.6, §6 y §9.1). Con el juego de prueba y con La Última Carta entera.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { createRng } from '../../server/lib/rng.js';
import { leakProblems, roomProblems, sizeProblem } from '../clasicos-forma.js';
import { broken } from '../fixtures/juego-raya.js';
import { FAST, SLOW, act, ask, cards, fails, last, nextMove, ok, onTurn, raya, sleep, startTableServer, until } from '../mesas-kit.js';

let srv;
before(async () => { srv = await startTableServer({ timings: { ...SLOW, againMs: 60, awayShownMs: 40 } }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
const put = (who, at, turnSeq) => act(who, { type: 'put', at }, turnSeq);
const settled = () => srv.classics.calls.settle;
/** Gana quien empieza (asiento 0): fila de arriba. */
async function win(a, b) { for (const [who, at] of [[a, 0], [b, 3], [a, 1], [b, 4], [a, 2]]) { const reply = await put(who, at, (await until(who, (m) => m.clock?.seat === m.you.seat)).turnSeq); assert.equal(reply.t, S2C.room, JSON.stringify(reply)); } }

describe('turnos y peticiones', () => {
  it('doble toque, jugada vieja, fuera de turno y casilla ocupada: solo cuenta la primera', async () => {
    const [ana, leo] = await srv.players(2);
    await srv.play(ana, [leo], { starter: 0 });
    const { turnSeq } = last(ana), [first, second] = await Promise.all([put(ana, 0, turnSeq), put(ana, 1, turnSeq)]);
    assert.deepEqual([first.t, second.code], [S2C.room, 'stale']);
    assert.equal((await put(ana, 1, last(ana).turnSeq)).code, 'not_your_turn');
    assert.equal((await put(leo, 0)).code, 'not_playable');
    for (const move of [undefined, null, [], 'put', {}, { type: 3 }]) assert.equal((await act(leo, move)).code, 'validation');
    assert.equal(last(leo).state.board.filter((x) => x !== null).length, 1);
  });
  it('un rid repetido no juega dos veces: contesta con la mesa de ahora, o con el mismo error', async () => {
    const [ana, leo] = await srv.players(2);
    await srv.play(ana, [leo], { starter: 0 });
    const data = { rid: 'tabcdef-1', turnSeq: last(ana).turnSeq, move: { type: 'put', at: 4 } };
    await ok(ana, C2S.act, data);
    await ok(leo, C2S.act, { turnSeq: last(leo).turnSeq, move: { type: 'put', at: 0 } });
    await srv.drop(ana); await srv.connect(ana);                      // no le llegó la respuesta: al volver, la pide otra vez
    const again = await ok(ana, C2S.act, data);
    assert.deepEqual([again.rid, again.state.board.filter((x) => x !== null).length, again.events], ['tabcdef-1', 2, []]);
    const bad = { rid: 'tabcdef-2', turnSeq: 0, move: { type: 'put', at: 8 } };
    await fails(ana, C2S.act, bad, 'stale');
    await fails(ana, C2S.act, { ...bad, turnSeq: last(ana).turnSeq }, 'stale');
    // recargar: el contador vuelve a 1 con otras letras, y es una petición nueva
    assert.equal((await ok(ana, C2S.act, { rid: 'tzzzzzz-1', turnSeq: last(ana).turnSeq, move: { type: 'put', at: 8 } })).state.board[8], 0);
    const offer = await ok(leo, C2S.act, { rid: 'tleoleo-7', move: { type: 'accept' } });
    assert.deepEqual([offer.t, offer.ok, offer.why], [S2C.did, false, 'late']);
    assert.deepEqual(await ok(leo, C2S.act, { rid: 'tleoleo-7', move: { type: 'accept' } }), offer);
    assert.equal(srv.hub.seats.get(`u${ana.id}`).member.rids.length <= 8, true);
  });
  it('las sueltas no miran el turno ni reinician el reloj; llegar tarde no es un error', async () => {
    const [ana, leo] = await srv.players(2);
    await srv.play(ana, [leo], { starter: 0, config: { clock: 'turn' } });
    const { clock, turnSeq } = last(ana);
    assert.equal((await ok(leo, C2S.act, { move: { type: 'offer' } })).ok, true);
    const now = await until(ana, (m) => m.windows.length === 1);
    assert.deepEqual([now.clock, now.turnSeq], [clock, turnSeq]);
    assert.equal((await ok(ana, C2S.act, { move: { type: 'accept' } })).ok, true);
    assert.equal((await until(leo, (m) => m.phase === 'finished')).final.reason, 'agreed');
    assert.equal((await ok(leo, C2S.act, { move: { type: 'accept', window: 'offer:1:0' } })).why, 'late');
    await fails(leo, C2S.act, { turnSeq: 1, move: { type: 'put', at: 1 } }, 'not_now');
    await fails(ana, C2S.finish, {}, 'not_now');
  });
});

describe('al acabar', () => {
  it('se paga a cada cual una vez, y en la revancha se cambian los colores, con otra partida', async () => {
    const [ana, leo] = await srv.players(2), before = settled().length;
    const code = await srv.play(ana, [leo], { starter: 0 });
    assert.deepEqual(srv.services.presence.of?.(ana.id)?.code ?? code, code);
    await win(ana, leo);
    const end = await until(leo, (m) => m.phase === 'finished');
    assert.deepEqual([end.final.winners, end.final.reason, end.people.map((p) => p.wins), end.clock], [[0], 'line', [1, 0], null]);
    assert.deepEqual([last(ana).final.you.rewards.coins, end.final.you.rewards.coins], [3, 2]);
    const [game] = settled().slice(before);
    assert.equal(settled().length, before + 1);
    assert.deepEqual(game.people.map((p) => [p.userId, p.seat, p.acts, p.left]), [[ana.id, 0, 3, false], [leo.id, 1, 2, false]]);
    assert.deepEqual([game.game, game.variant, game.reason, game.winners], ['raya', 'classic', 'line', [0]]);
    assert.equal(srv.hub.tableOf(ana.id), null);
    await ok(ana, C2S.again, { yes: true });
    assert.equal(last(leo).clock, null, 'con una sola no corre');
    assert.equal((await until(leo, (m) => m.people[0].again === true)).phase, 'finished');
    const counting = await ok(leo, C2S.again, { yes: true });
    assert.deepEqual([counting.clock.kind, counting.clock.seat, counting.clock.ms], ['again', null, 60]);
    const next = await until(ana, (m) => m.phase === 'playing');
    assert.deepEqual([next.state.x, next.people.map((p) => [p.wins, p.again]), next.final], [1, [[1, null], [0, null]], null]);
    assert.ok(next.seq > end.seq && next.turnSeq > end.turnSeq, 'siguen subiendo');
    await ok(leo, C2S.act, { move: { type: 'resign' } });
    await until(ana, (m) => m.phase === 'finished');
    assert.notEqual(settled().at(-1).gameId, game.gameId);
    await ok(ana, C2S.again, { yes: true }); await ok(leo, C2S.again, { yes: true }); await ok(leo, C2S.again, { yes: false });
    await sleep(100);
    assert.equal(last(ana).phase, 'finished', 'se ha arrepentido: se para');
    assert.equal((await ok(ana, C2S.config, { patch: { incMs: 5 } })).config.incMs, 5);
  });
  it('irse a mitad: cobra en el acto, con la misma partida; la mesa sigue y al final se paga al resto', async () => {
    const people = await srv.players(3), [ana, leo, eva] = people, before = settled().length;
    await srv.play(ana, [leo, eva], { game: 'cards', config: { calc: false } });
    const code = last(ana).code;
    await ok(leo, C2S.leave);
    const [first] = settled().slice(before);
    assert.deepEqual([first.reason, first.people.map((p) => [p.userId, p.left])], ['left', [[leo.id, true]]]);
    const now = await until(ana, (m) => m.state.gone[1]);
    assert.deepEqual([now.phase, now.people.length, now.people[1].connected], ['playing', 3, false]);
    assert.equal(srv.hub.tableOf(leo.id), null);
    const back = await ok(leo, C2S.join, { code });                   // vuelve: a mirar
    assert.deepEqual([back.you.seat, back.state.you, back.watching.length], [null, null, 1]);
    assert.deepEqual(roomProblems(back), []);
    await ok(eva, C2S.leave);
    const end = await until(ana, (m) => m.phase === 'finished');
    assert.deepEqual([end.final.reason, end.final.winners, settled().length], ['alone', [], before + 3]);
    assert.deepEqual([...new Set(settled().slice(before).map((g) => g.gameId))], [first.gameId]);
    assert.deepEqual(settled().at(-1).people.map((p) => [p.userId, p.left]), [[ana.id, false], [leo.id, true], [eva.id, true]]);
    assert.equal(last(leo).final.you, null);
    // quien miraba tiene sitio en la siguiente
    assert.equal((await ok(ana, C2S.again, { yes: true })).clock.kind, 'again');
    const next = await until(leo, (m) => m.phase === 'playing');
    assert.deepEqual([next.you.seat, next.people.length, next.state.counts.length], [1, 2, 2]);
  });
  it('la revancha: quienes miraban no echan a quienes acaban de jugar; y con todos los síes, corre menos', async () => {
    srv.hub.setTimings({ againMs: 5000, againAllMs: 60 });
    const [ana, leo, vega, hugo] = await srv.players(4), code = await srv.play(ana, [leo], { starter: 0 });
    for (const who of [vega, hugo]) await ok(who, C2S.join, { code });
    await win(ana, leo);
    const end = await until(ana, (m) => m.phase === 'finished');
    assert.deepEqual(end.watching.map((p) => p.again), [true, true], 'han llegado para jugar: su botón sale marcado');
    assert.equal((await ok(vega, C2S.again, { yes: true })).clock, null, 'sin nadie de la partida no corre');
    assert.deepEqual([(await ok(hugo, C2S.again, { yes: false })).watching.map((p) => p.again), last(hugo).clock], [[true, false], null]);
    const counting = await ok(ana, C2S.again, { yes: true });
    assert.deepEqual([counting.clock.kind, counting.clock.ms], ['again', 5000], 'faltan Leo y Hugo por contestar');
    await ok(hugo, C2S.again, { yes: true });
    assert.equal((await ok(leo, C2S.again, { yes: true })).clock.ms, 60, 'ya están todos');
    const next = await until(ana, (m) => m.phase === 'playing');
    assert.deepEqual(next.people.length, 2, 'en este juego caben dos'); assert.deepEqual([last(ana).you.seat !== null, last(leo).you.seat !== null], [true, true]);
    await ok(leo, C2S.act, { move: { type: 'resign' } });
    // si se van quienes jugaban, quienes miraban sí pueden
    await until(ana, (m) => m.phase === 'finished');
    for (const who of [vega, hugo]) assert.equal((await ok(who, C2S.again, { yes: true })).clock, null);
    await ok(ana, C2S.leave); await ok(leo, C2S.leave);
    assert.equal((await until(vega, (m) => m.phase === 'playing')).you.seat !== null, true);
    srv.hub.setTimings({ againMs: 60, againAllMs: 3000 });
  });
  it('un aviso con la ventana mal escrita se rechaza, sin errores por dentro', async () => {
    const [ana, leo] = await srv.players(2);
    await srv.play(ana, [leo], { game: 'cards', config: { calc: false } });
    const list = await Promise.all([{ toString: 1 }, ['call:0'], null, 7, '__proto__', 'constructor'].map((window) => act(leo, { type: 'catch', window })));
    for (const reply of list) assert.deepEqual([reply.t !== 'error', reply.ok, reply.why], [true, false, 'late'], JSON.stringify(reply));
  });
  it('a solas: se para, a su hora se puede terminar, y si vuelve, sigue', async () => {
    const [ana, leo] = await srv.players(2);
    await srv.play(ana, [leo], { game: 'cards', config: { calc: false }, starter: 0 });
    srv.hub.setTimings({ aloneFinishMs: 60 });
    await srv.drop(leo);
    const alone = await until(ana, (m) => m.phase === 'paused');
    assert.deepEqual([alone.people[1].connected, alone.clock.endsAt, alone.alone.canFinishAt - alone.alone.since], [false, null, 60]);
    assert.deepEqual(roomProblems(alone), []);
    await fails(ana, C2S.finish, {}, 'not_now');
    await fails(ana, C2S.act, { turnSeq: alone.turnSeq, move: { type: 'draw' } }, 'not_now');
    await srv.connect(leo);
    assert.equal((await until(ana, (m) => m.phase === 'playing')).alone, null);
    await srv.drop(leo);
    await until(ana, (m) => m.phase === 'paused');
    await sleep(70);
    assert.equal((await ok(ana, C2S.finish)).final.reason, 'alone');
    srv.hub.setTimings({ aloneFinishMs: 45_000 });
  });
});

describe('cosas que pasan', () => {
  it('descansar y volver con tb_here; sin nada que cambiar, contesta igual', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.play(ana, [leo, eva], { game: 'cards', config: { calc: false } });
    const room = srv.room(code);
    srv.hub.run(room, () => room.engine.rest(1));
    assert.equal((await until(ana, (m) => m.people[1].resting)).state.resting[1], true);
    assert.equal((await ok(leo, C2S.here)).people[1].resting, false);
    const { seq } = last(eva);
    if (last(eva).clock.seat !== 2) assert.equal((await ok(eva, C2S.here)).seq, seq);
  });
  it('un juego que falla: a quien ha jugado, un error; los demás ni se enteran, y otra mesa sigue', async () => {
    let bad = true;
    const flaky = { ...raya, act: (...args) => { if (bad) throw new Error('a propósito'); return raya.act(...args); } };
    const other = await startTableServer({ timings: SLOW, games: { flaky, roto: broken('timeout') } });
    try {
      const [ana, leo, eva, gus] = await other.players(4);
      const code = await other.play(ana, [leo], { game: 'flaky', starter: 0 });
      const { seq } = last(ana);
      await fails(ana, C2S.act, { turnSeq: last(ana).turnSeq, move: { type: 'put', at: 0 } }, 'internal');
      assert.deepEqual([other.room(code).seq, last(leo).seq], [seq, last(leo).seq]);
      bad = false;
      assert.equal((await put(ana, 0)).state.board[0], 0);
      other.hub.setTimings({ gameScale: 0.001, bankLagMs: 0 });
      await other.play(eva, [gus], { game: 'roto', config: { clock: 'turn' }, starter: 0 });
      assert.equal((await eva.ws.waitFor(S2C.left)).reason, 'broken');
      const { reason, people } = other.classics.calls.settle.at(-1);
      assert.deepEqual([reason, people.length, other.hub.tableOf(eva.id)], ['broken', 2, null]);
      assert.ok(other.room(code), 'la otra mesa sigue');
      assert.match(other.warnings.find((line) => line.includes('estropeada')), /"type":"/);
      assert.ok(!other.warnings.some((line) => line.includes(eva.user.username)), 'sin nombres en el registro');
    } finally { await other.close(); }
  });
  it('se borra una cuenta a mitad: fuera, y sin nombre', async () => {
    const [ana, leo, eva] = await srv.players(3);
    await srv.play(ana, [leo, eva], { game: 'cards', config: { calc: false } });
    srv.hub.releaseUser(leo.id);
    const now = await until(ana, (m) => m.people[1].name === 'Jugador eliminado');
    assert.equal(now.state.gone[1], true);
    assert.ok(!JSON.stringify(now).includes(leo.user.username));
    await ok(eva, C2S.leave);
    await until(ana, (m) => m.phase === 'finished');
    assert.ok(settled().at(-1).people.every((p) => p.userId !== leo.id));
  });
  it('nadie conectado: se paga lo hecho y se cierra, y ya pueden jugar a otra cosa', async () => {
    const other = await startTableServer({ timings: { ...FAST, emptyMs: 100 } });
    try {
      const [ana, leo] = await other.players(2), code = await other.play(ana, [leo], { game: 'cards', config: { calc: false } });
      await other.drop(ana); await other.drop(leo);
      for (let i = 0; i < 100 && other.room(code); i++) await sleep(5);
      assert.ok(!other.room(code));
      assert.deepEqual([other.classics.calls.settle.length, other.hub.seats.size, other.hub.timers.size], [1, 0, 0]);
      await other.connect(ana);
      assert.equal((await ok(ana, C2S.create, { game: 'cards' })).phase, 'lobby');
    } finally { await other.close(); }
  });
  it('los gestos de una pestaña anterior: mientras alguien calcula, y si falla, la otra persona no se ríe', async () => {
    const [ana, leo] = await srv.players(2), people = [ana, leo], code = await srv.play(ana, [leo], { game: 'cards', config: { calc: true } }), rnd = createRng('gestos');
    for (let i = 0; i < 80 && last(ana).clock?.kind !== 'solve'; i++) { const who = onTurn(people), m = last(who); await ok(who, C2S.act, { turnSeq: m.turnSeq, move: nextMove(srv.room(code).engine.t.state, m.you.seat, rnd) }); await until(who === ana ? leo : ana, (x) => x.seq === last(who).seq); }
    assert.equal(last(ana).clock.kind, 'solve');
    const solver = onTurn(people), other = solver === ana ? leo : ana, { ask: { n } } = last(solver).state, laugh = { kind: 'emote', id: '😄' };
    srv.room(code).hurt = {};                                                                // quien calcula puede venir de saltarle el turno a la otra persona
    await ok(solver, C2S.emote, laugh);
    await fails(other, C2S.emote, laugh, 'emote_wait');
    await ok(other, C2S.emote, { kind: 'phrase', id: '¡Suerte!' });
    await ok(solver, C2S.act, { turnSeq: last(solver).turnSeq, move: { type: 'answer', n, value: 99_999 } });
    await fails(other, C2S.emote, laugh, 'emote_wait');
    await ok(other, C2S.emote, { kind: 'emote', id: '🎉' });
  });
});

describe('La Última Carta entera, por el cable', () => {
  /** Juegan hasta el final. Cada mensaje de cada cual se mira: su forma, su tamaño y que no lleve nada ajeno. */
  async function playOut(people, watcher, code, seed) {
    const rnd = createRng(seed), room = srv.room(code), all = [...people, watcher];
    let checked = 0, biggest = 0, final = 0;
    const views = new Map(all.map((who) => [who, 0]));
    const look = () => {
      const { state } = room.engine.t;
      for (const who of all) {
        const list = who.ws.messages, fresh = list.slice(views.get(who)).filter((m) => m.t === S2C.room && m.code === code && m.phase !== 'lobby');
        views.set(who, list.length);
        for (const msg of fresh) {
          assert.deepEqual(roomProblems(msg), []);
          if (msg === fresh.at(-1) && msg.seq === room.seq) assert.deepEqual(leakProblems(msg, state, msg.you.seat), []);
          const bytes = Buffer.byteLength(JSON.stringify(msg));
          if (msg.phase === 'finished') final = Math.max(final, bytes); else { biggest = Math.max(biggest, bytes); if (!msg.state.you || msg.state.you.hand.length <= 20) assert.equal(sizeProblem(msg), null); }
          checked += 1;
        }
      }
    };
    for (let i = 0; i < 1200 && room.phase === 'playing'; i++) {
      const { clock, state } = room.engine.t;
      if (clock.seat === null) { await until(people[0], (m) => m.phase !== 'playing' || m.clock.seat !== null); continue; }
      const who = people[clock.seat], { turnSeq } = room;
      if (rnd() < 0.05) await ok(people[Math.floor(rnd() * people.length)], C2S.act, { move: { type: 'call' } });
      const reply = await act(who, nextMove(state, clock.seat, rnd), turnSeq);
      if (reply.t === 'error') assert.equal(reply.code, 'stale', JSON.stringify(reply));
      const { seq } = room;
      await Promise.all(all.map((other) => until(other, (m) => m.seq >= seq)));
      look();
    }
    assert.equal(room.phase, 'finished');
    look();
    return { checked, biggest, final };
  }
  for (const [name, n, config] of [['con cálculo, cuatro', 4, { calc: true }], ['sin cálculo, acumulando, ocho', 8, { calc: false, stack: true, sevenZero: true }], ['tres rondas con cálculo, tres', 3, { calc: true, match: 'three' }]]) {
    it(`${name}: cada mensaje bien hecho, en su tamaño y sin nada de otra persona`, async () => {
      srv.hub.setTimings({ ...SLOW, gameScale: config.match ? 0.02 : 1 });
      if (config.match) srv.hub.games.cards = { ...cards, waiting: (state) => { const w = cards.waiting(state); return w.seat === null ? w : { ...w, ms: w.ms * 50 }; } };
      const people = await srv.players(n, { grade: 3 }), watcher = await srv.player(), code = await srv.play(people[0], people.slice(1), { game: 'cards', config });
      await ok(watcher, C2S.watch, { code });
      const got = await playOut(people, watcher, code, name);
      assert.ok(got.checked > 20);
      const end = last(people[0]);
      assert.equal(end.final.you.calc !== null, config.calc);
      if (config.calc) assert.ok(srv.classics.calls.calc.length > 0 && srv.classics.calls.track.length > 0);
      if (config.match) assert.ok(end.final.rounds.length >= 1);
      console.log(`medida: ${name}: ${got.checked} mensajes mirados; el mayor jugando, ${got.biggest} B; el final, ${got.final} B`);
      srv.hub.games.cards = cards;
      srv.hub.setTimings({ gameScale: 1 });
    });
  }
  it('lo que mande quien quiera hacer trampas no rompe nada', async () => {
    const [ana, leo] = await srv.players(2), code = await srv.play(ana, [leo], { game: 'cards', config: { calc: true } });
    const odd = [null, {}, [], 'x', -1, 1.5, 1e9, true, '__proto__', { a: 1 }];
    for (const type of ['play', 'draw', 'keep', 'color', 'answer', 'accept', 'doubt', 'call', 'catch', 'side', 'constructor', '__proto__']) {
      for (const x of odd) {
        if (['draw', 'call'].includes(type)) continue;
        const reply = await act(onTurn([ana, leo]) ?? ana, { type, card: x, color: x, swapWith: x, n: x, value: x, window: x, ms: x });
        assert.notEqual(reply.code, 'internal', `${type} ${JSON.stringify(x)}`);
      }
    }
    assert.equal(srv.room(code).phase, 'playing');
  });
});
