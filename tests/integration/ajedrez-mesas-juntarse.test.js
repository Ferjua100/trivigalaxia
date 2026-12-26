// El ajedrez junto a las cartas (docs/AJEDREZ.md §7, §10 y §16): misma cola, mismos códigos, pestañas que no lo conocen, la revancha con quien miraba y los frenos.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { C2S, RATES, S2C } from '../../shared/clasicos/online.js';
import { createRng } from '../../server/lib/rng.js';
import { newGame, play as play1 } from '../../shared/clasicos/ajedrez/partida.js';
import { legalMoves } from '../../shared/clasicos/ajedrez/reglas.js';
import { roomProblems, sizeProblem } from '../clasicos-forma.js';
import { SLOW, act, ask, fails, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';

const mv = (text) => ({ type: 'move', from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null });
let srv;
before(async () => { srv = await startTableServer({ timings: { ...SLOW, againMs: 300, againAllMs: 100, queueMs: 300, lobbySeatMs: 5000 } }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
const bye = async (...all) => { for (const who of all) await ask(who, C2S.leave); };
const play = async (all, text) => { for (const one of text.split(' ')) { const who = all.find((x) => last(x).you.seat === last(x).clock.seat), { seq } = await ok(who, C2S.act, { turnSeq: last(who).turnSeq, move: mv(one) }); for (const x of all) await until(x, (m) => m.seq >= seq); } };
const find = (who, game) => ask(who, C2S.queue, { game });

describe('con las cartas al lado', () => {
  it('cada juego junta a los suyos; quien cambia de juego deja su puesto en el otro', async () => {
    const [ana, leo, eva, nil, zoe] = await srv.players(5);
    assert.deepEqual((await find(ana, 'cards')).waiting, { classic: 0, calc: 0 }); assert.deepEqual((await find(leo, 'chess')).waiting, { classic: 0 }); await sleep(400);
    assert.equal(last(ana), undefined, 'uno de cada no son dos'); assert.equal(last(leo), undefined);
    await find(ana, 'chess'); for (const who of [ana, leo]) assert.deepEqual((({ game, people }) => [game, people.length])(await until(who, (m) => m.phase === 'playing')), ['chess', 2]);
    await find(eva, 'chess'); await find(nil, 'cards'); await find(zoe, 'cards'); await find(eva, 'cards');
    for (const who of [eva, nil, zoe]) assert.deepEqual((({ game, people }) => [game, people.length])(await until(who, (m) => m.phase === 'playing')), ['cards', 3]);
    assert.equal(srv.hub.queue.size(), 0); assert.equal((await fails(ana, C2S.queue, { game: 'cards' }, 'already_in_room')).details.code, last(ana).code); await bye(ana, leo, eva, nil, zoe);
  });
  it('muchas personas a la vez en las dos colas: nadie se queda fuera, ni en dos sitios, ni tres en un tablero', async () => {
    const all = await srv.players(16); await Promise.all(all.map((who, i) => find(who, i % 2 ? 'chess' : 'cards')));
    for (const [i, who] of all.entries()) { const m = await until(who, (x) => x.phase === 'playing'); assert.deepEqual([m.game, m.people.length], i % 2 ? ['chess', 2] : ['cards', 4]); }
    assert.equal(srv.hub.rooms.size, 4 + 2); await bye(...all); assert.equal(srv.hub.rooms.size, 0);
  });
  it('el código lleva a la suya, sea del juego que sea; y con el tablero lleno, se mira', async () => {
    const [ana, leo, eva, nil] = await srv.players(4), chess = await srv.open(ana, [leo], { game: 'chess' }), cards = await srv.open(eva, [], { game: 'cards' });
    const info = async (code) => (await nil.client.get(`/api/online/rooms/${code}?juegos=1&tablero=1&mesas=1`)).body.room; assert.deepEqual([(await info(chess)).game, (await info(chess)).max, (await info(cards)).game], ['chess', 2, 'cards']);
    await fails(nil, C2S.join, { code: chess }, 'room_full'); assert.equal((await ok(nil, C2S.watch, { code: chess })).you.seat, null);
    assert.equal((await ok(nil, C2S.join, { code: cards })).game, 'cards', 'de mirar un ajedrez a sentarse en las cartas'); assert.equal(srv.room(chess).members.size, 2);
    await ok(ana, C2S.config, { patch: { watch: false } }); await bye(nil); await fails(nil, C2S.watch, { code: chess }, 'game_in_progress'); await ok(ana, C2S.start); await fails(nil, C2S.join, { code: chess }, 'game_in_progress'); await bye(ana, leo, eva);
  });
});

describe('una pestaña que no conoce el ajedrez', () => {
  it('juega a las cartas, pero al ajedrez no: ni crear, ni entrar, ni buscar, ni invitaciones, ni recuperar el sitio de otra pestaña', async () => {
    const [ana, leo, old] = await srv.players(3); srv.befriend(ana, old); await old.ws.close(); await srv.connect(old, { mesas: '1' }); const code = await srv.open(ana, [], { game: 'chess' });
    await fails(old, C2S.create, { game: 'chess' }, 'client_outdated'); for (const t of [C2S.join, C2S.watch]) await fails(old, t, { code }, 'client_outdated'); await fails(old, C2S.queue, { game: 'chess' }, 'client_outdated');
    await fails(ana, C2S.invite, { userId: old.id }, 'friend_unavailable');
    // con otra pestaña nueva abierta sí le llega la invitación, pero solo a esa: tampoco al volver a preguntar
    const fresh = await srv.connect({ client: old.client, id: old.id }); await ok(ana, C2S.invite, { userId: old.id }); await until(fresh, (m) => m.invite.game === 'chess', { t: S2C.invite });
    assert.equal(last(old, S2C.invite), undefined); assert.deepEqual((await ok(old, C2S.session)).invites, []); assert.equal((await ok(fresh, C2S.session)).invites.length, 1);
    await ok(fresh, C2S.join, { code }); await ok(ana, C2S.start); await fresh.ws.close(); const again = await srv.connect({ client: old.client, id: old.id }, { mesas: '1' }); await sleep(30);
    assert.equal(last(again), undefined, 'no se le manda una mesa que no sabe pintar'); assert.equal((await ok(again, C2S.session)).table.code, code); await fails(again, C2S.resume, { code }, 'client_outdated'); assert.equal(srv.room(code).members.get('p2').connected, false);
    await srv.connect(fresh); assert.equal((await until(fresh, (m) => m.phase === 'playing')).you.id, 'p2', 'la nueva sí vuelve sola'); await bye(ana, fresh);
    assert.equal((await ok(old, C2S.create, { game: 'cards' })).phase, 'lobby'); await bye(old); await bye(leo);
  });
});

describe('la revancha', () => {
  it('con quien miraba en el sitio de quien no sigue: quien se queda cambia de color', async () => {
    for (const white of [0, 1]) {
      const [ana, leo, eva] = await srv.players(3), code = await srv.play(ana, [leo], { game: 'chess', config: { white, time: 'none' } }); await ok(eva, C2S.join, { code }); await play([ana, leo], 'e2e4 e7e5');
      await ask(leo, C2S.act, { move: { type: 'resign' } }); await ok(leo, C2S.leave); await ok(ana, C2S.again, { yes: true });
      const next = await until(ana, (m) => m.phase === 'playing' && m.state.moves === ''); assert.deepEqual([next.people.map((p) => p.name), next.state.white === next.you.seat], [[ana.user.username, eva.user.username], white === 1]); await bye(ana, eva);
    }
  });
  it('de una guardada: la sala enseña de dónde parte; la revancha empieza de cero, también si solo quedan quienes miraban', async () => {
    const from = 'e2e4e7e5g1f3', people = await srv.players(4), [ana, leo, eva, nil] = people, code = await srv.open(ana, [leo], { game: 'chess', config: { from, white: 1, time: 'none' } });
    assert.equal(last(leo).config.from, from); await ok(ana, C2S.start); assert.deepEqual((({ state, clock }) => [state.moves, state.white, clock.seat])(await until(leo, (m) => m.phase === 'playing')), [from, 1, 0]);
    for (const who of [eva, nil]) await ok(who, C2S.join, { code }); await play([ana, leo], 'b8c6 f1c4'); await ask(ana, C2S.act, { move: { type: 'resign' } });
    assert.deepEqual(srv.classics.calls.settle.at(-1).people.map((p) => [p.acts, p.record.plies]), [[1, 5], [1, 5]], 'cuenta lo de hoy; se guarda entera'); await bye(ana, leo);
    const next = await until(eva, (m) => m.phase === 'playing' && m.people.length === 2 && m.people[0].name === eva.user.username); assert.equal(next.state.moves, ''); await bye(eva, nil);
  });
});

describe('seguir una guardada y lo que viene después', () => {
  it('la revancha ya no es de la guardada: se ve en la sala, y salir de ella es perder', async () => {
    const from = 'e2e4e7e5g1f3b8c6f1c4f8c5', all = await srv.players(2), [ana, leo] = all; await srv.play(ana, [leo], { game: 'chess', config: { from, white: 0, time: 'none' } }); await play(all, 'd2d3 d7d6');
    await ask(leo, C2S.act, { move: { type: 'resign' } }); assert.equal((await until(ana, (m) => m.phase === 'finished')).config.from, from); for (const who of all) await ok(who, C2S.again, { yes: true });
    const next = await until(leo, (m) => m.phase === 'playing' && m.state.moves === ''); assert.deepEqual([next.config.from, roomProblems(next)], [null, []]); await until(ana, (m) => m.phase === 'playing' && m.state.moves === '');
    await play(all, 'e2e4 e7e5 g1f3 b8c6'); await ask(ana, C2S.leave); const end = await until(leo, (m) => m.phase === 'finished'); assert.deepEqual([end.final.reason, end.final.winners], ['gone', [end.you.seat]]);
    assert.ok(srv.classics.calls.settle.at(-1).people.every((p) => p.record?.from == null), 'y no se toca ninguna guardada'); await bye(leo);
  });
  it('las dos dan a «Seguir» en la misma: la segunda entra en la sala de la primera; si es otra partida, u otra persona, no', async () => {
    const real = await startTableServer({ timings: SLOW, classics: 'real' });
    try {
      const all = await real.players(3), [ana, leo, eva] = all, moves = 'e2e4e7e5g1f3b8c6', base = { game: 'chess', variant: 'classic', durationMs: 600_000, reason: 'adjourned', winners: [] };
      const save = (a, b, id, text = moves) => { const people = [a, b].map((who, i) => ({ userId: who.id, seat: i, left: false, acts: 4, table: {}, moments: [], counts: {}, record: { moves: text, color: 'wb'[i], time: 'none', help: true, plies: text.length / 4, from: null } })); real.classics.settle({ ...base, gameId: id, endedAt: Date.now(), people, table: people }); };
      save(ana, leo, 'una'); save(ana, leo, 'otra', 'd2d4d7d5'); save(ana, eva, 'con-eva', 'c2c4c7c5');
      const open = (who, from, white) => ok(who, C2S.create, { game: 'chess', config: { from, white, time: 'none' } }), first = await open(ana, moves, 0), second = await open(leo, moves, 1);
      assert.deepEqual([second.code, second.people.length, second.config.white, second.you.host], [first.code, 2, 0, false]); assert.equal(real.hub.rooms.size, 1); assert.equal((await until(ana, (m) => m.people.length === 2)).code, first.code);
      await ok(ana, C2S.start); const going = await until(leo, (m) => m.phase === 'playing'); assert.deepEqual([going.state.moves, going.state.white], [moves, 0]); await bye(ana, leo);
      const third = await open(ana, moves, 0); for (const [who, from] of [[leo, 'd2d4d7d5'], [eva, moves], [eva, 'c2c4c7c5']]) { const mine = await open(who, from, 1); assert.notEqual(mine.code, third.code, from); await bye(who); }
      assert.notEqual((await ok(leo, C2S.create, { game: 'chess' })).code, third.code, 'una nueva es una nueva'); await bye(leo);
      await real.drop(ana); assert.notEqual((await open(leo, moves, 1)).code, third.code, 'si se ha ido, no se le lleva a una sala vacía'); await bye(leo); assert.deepEqual(real.warnings, []);
    } finally { await real.close(); }
  });
  it('con el final a la vista, cambiar algo quita el «¡Otra!» de la otra persona: dijo que sí a lo de antes', async () => {
    const all = await srv.players(2), [ana, leo] = all; await srv.play(ana, [leo], { game: 'chess', config: { white: 0, time: 'none' } }); await play(all, 'e2e4 e7e5'); await ask(ana, C2S.act, { move: { type: 'resign' } }); await until(leo, (m) => m.phase === 'finished');
    await ok(leo, C2S.again, { yes: true }); await ok(ana, C2S.config, { patch: { time: 'none' } }); await sleep(20); assert.equal(last(leo).people.find((p) => p.id === last(leo).you.id).again, true, 'sin cambiar nada, sigue');
    await ok(ana, C2S.config, { patch: { time: '5+0', help: false } }); await until(leo, (m) => m.config.time === '5+0'); assert.notEqual(last(leo).people.find((p) => p.id === last(leo).you.id).again, true);
    await ok(ana, C2S.again, { yes: true }); await sleep(500); assert.equal(last(ana).phase, 'finished', 'no empieza sin su sí'); await ok(leo, C2S.again, { yes: true }); assert.equal((await until(leo, (m) => m.phase === 'playing')).config.time, '5+0'); await bye(...all);
  });
});

describe('los frenos', () => {
  it('40 jugadas cada 10 s, contando las sueltas; y las opciones, aparte', async () => {
    const strict = await startTableServer({ timings: SLOW, rateLimits: true });
    try {
      const [ana, leo] = await strict.players(2); await strict.play(ana, [leo], { game: 'chess' }); const { seq } = strict.room(last(ana).code);
      for (let i = 0; i < RATES.act.max; i++) assert.equal((await ask(ana, C2S.act, { move: { type: 'still' } })).ok, false);
      for (const move of [{ type: 'resign' }, mv('e2e4')]) assert.equal((await act(ana, move)).code, 'rate_limited'); assert.equal(strict.room(last(ana).code).seq, seq); assert.equal(strict.room(last(ana).code).phase, 'playing');
      await bye(ana, leo); const from = 'g1f3g8f6b1c3b8c6', code = await strict.open(leo, [], { game: 'chess', config: {} }); let reply = null;
      for (let i = 0; i <= RATES.config.max; i++) reply = await ask(leo, C2S.config, { patch: { from: i % 2 ? from : 'x'.repeat(900) } }); assert.equal(reply.code, 'rate_limited'); assert.ok(strict.room(code)); assert.deepEqual(strict.warnings, []);
    } finally { await strict.close(); }
  });
});

/** Una partida que no se acaba: casi sin comer, y moviendo un peón cuando hace falta. */
function long(game, plies, rnd) {
  while (game.moves.length < plies * 4) {
    const all = legalMoves(game.pos).filter((x) => !x.promo), calm = all.filter((x) => !x.take), pawn = (x) => x.piece.toLowerCase() === 'p', pawns = calm.filter(pawn), quiet = calm.filter((x) => !pawn(x));
    const pool = game.pos.half > 40 && pawns.length ? pawns : quiet.length ? quiet : all;
    let next = null;
    for (let i = 0; i < 60 && (!next || next.end); i++) next = play1(game, pool[Math.floor(rnd() * pool.length)]).game;
    if (next.end) return null;
    game = next;
  }
  return game;
}
it('el mensaje más grande: 600 medias jugadas, siguiendo una de 200, con diez mirando y los premios de verdad', async () => {
  const real = await startTableServer({ timings: SLOW, classics: 'real' }), rnd = createRng('grande'), NAME = 'ÑÑÑÑÑÑÑÑÑÑÑÑÑÑÑÑ';
  try {
    let from = null, whole = null;
    while (!whole) { from = long(newGame(), 200, rnd); whole = from && long(from, 599, rnd); }
    const all = await real.players(12), [ana, leo] = all, code = await real.open(ana, [leo], { game: 'chess', config: { from: from.moves, white: 0, time: '15+10' } });
    await ok(ana, C2S.start); for (const who of all.slice(2)) await ok(who, C2S.watch, { code });
    const room = real.room(code), { engine } = room, sizes = { jugando: 0, final: 0 };
    for (const m of room.members.values()) m.name = NAME;
    engine.t.state = { ...engine.t.state, game: whole, acts: [199, 200] }; Object.assign(engine.t.clock, { seat: 1, apart: false }); real.advanceTime(20 * 60_000); engine.t.clock.endsAt += 20 * 60_000;
    const look = (key, msg) => { sizes[key] = Math.max(sizes[key], Buffer.byteLength(JSON.stringify(msg))); assert.deepEqual(roomProblems(msg), []); assert.equal(sizeProblem(msg), null); };
    await ok(ana, C2S.act, { move: { type: 'ask', kind: 'later' } }); look('jugando', await until(leo, (m) => m.state.moves.length >= 2396));
    const one = legalMoves(whole.pos).find((x) => !x.promo && !play1(whole, x).game.end); await ok(leo, C2S.act, { turnSeq: room.turnSeq, move: { type: 'move', from: one.from, to: one.to } });
    for (const who of all) look('final', await until(who, (m) => m.phase === 'finished')); assert.equal(last(ana).final.reason, 'long'); assert.equal(last(ana).final.you.paid.play, true);
    for (const who of [ana, leo]) await ok(who, C2S.again, { yes: false });
    console.log(`medida: el tb_room más grande, ${sizes.jugando} bytes jugando y ${sizes.final} al acabar (premios: ${JSON.stringify(last(ana).final.you.rewards).length})`); assert.deepEqual(real.warnings, []);
  } finally { await real.close(); }
});
