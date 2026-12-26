// Ajedrez · la partida entera (shared/clasicos/ajedrez/partida.js): cómo acaba, lo que se ha comido, y que sale siempre de su lista de jugadas.
//   AJEDREZ_PARTIDAS=5000 node --test tests/unit/ajedrez-partida.test.js      más partidas al azar (aquí, 60, para no tardar)
import test from 'node:test';
import assert from 'node:assert/strict';
import { REPEAT, agree, captured, flag, leave, movesOf, newGame, play, replay, resign, timesSeen, undo } from '../../shared/clasicos/ajedrez/partida.js';
import { START_FEN, applyMove, findMove, hasMoves, inCheck, legalFrom, legalMoves, material, parseFen, repetitionKey, SQUARES, toFen } from '../../shared/clasicos/ajedrez/reglas.js';
import { deepFreeze, go, pick, randomGame } from '../ajedrez-kit.js';
import { createRng } from '../../server/lib/rng.js';

const GAMES = Number(process.env.AJEDREZ_PARTIDAS) || 60;
const DANCE = 'g1f3 g8f6 f3g1 f6g8';                    // los caballos salen y vuelven

test('mates de verdad', () => {
  assert.deepEqual(go('f2f3 e7e5 g2g4 d8h4').end, { winner: 'b', reason: 'mate' }, 'el más corto que hay');
  assert.deepEqual(go('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7').end, { winner: 'w', reason: 'mate' }, 'el pastor');
  assert.deepEqual(go('a7a8q', '6k1/P4ppp/8/8/8/8/8/4K3 w - - 0 1').end, { winner: 'w', reason: 'mate' }, 'coronando');
  assert.deepEqual(go('e1c1', '8/8/8/8/8/8/2Q1Q3/R3K2k w Q - 0 1').end, { winner: 'w', reason: 'mate' }, 'enrocando');
});
test('ahogado: el más corto que se conoce, de 19 jugadas, y uno de peón', () => {
  const game = go('e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6');
  assert.deepEqual(game.end, { winner: null, reason: 'stalemate' });
  assert.deepEqual(go('b5b6', 'k7/8/K7/1P6/8/8/8/8 w - - 0 1').end, null);
  assert.deepEqual(go('b6b7 a8b8 a6b6', 'k7/8/KP6/8/8/8/8/8 w - - 0 1').end, { winner: null, reason: 'stalemate' });
});
test('la misma posición tres veces', () => {
  assert.equal(REPEAT, 3);
  const twice = go(DANCE);
  assert.equal(twice.end, null);
  assert.equal(timesSeen(twice), 2, 'la del principio también cuenta');
  assert.deepEqual(go(`${DANCE} ${DANCE}`).end, { winner: null, reason: 'repetition' });
  assert.equal(go(`${DANCE} g1f3 g8f6 f3g1`).end, null);
  assert.deepEqual(go(`${DANCE} b1c3 b8c6 c3b1 c6b8`).end, { winner: null, reason: 'repetition' }, 'no hace falta que sean seguidas ni por el mismo camino');
});
test('la misma posición: si ha cambiado un enroque o se podía comer al paso, no es la misma', () => {
  const rook = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', back = 'h1g1 h8g8 g1h1 g8h8';
  assert.equal(timesSeen(go(back, rook)), 1, 'ya no se puede enrocar por ahí');
  assert.equal(go(`${back} ${back}`, rook).end, null);
  assert.equal(go(`${back} ${back} h1g1`, rook).end, null, 'las negras aún conservaban el suyo la primera vez que la torre estuvo en g1');
  assert.deepEqual(go(`${back} ${back} h1g1 h8g8`, rook).end, { winner: null, reason: 'repetition' }, 'y esta sí ha salido tres veces igual');
});
test('comer al paso y repetir', () => {
  const moves = 'e2e4 e8d8 e1d1 d8e8 d1e1 e8d8 e1d1 d8e8 d1e1';
  const real = '4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1', none = '4k3/8/8/8/p7/8/4P3/4K3 w - - 0 1';
  assert.equal(go(moves, real).end, null, 'la primera vez se podía comer al paso: no cuenta');
  assert.deepEqual(go(moves, none).end, { winner: null, reason: 'repetition' }, 'aquí nadie podía');
});
test('50 jugadas de cada lado sin comer ni mover peón; el mate va antes', () => {
  const start = (half) => `7k/8/5K2/8/8/8/8/R7 w - - ${half} 80`;
  assert.equal(go('a1b1', start(98)).end, null);
  assert.deepEqual(go('a1b1', start(99)).end, { winner: null, reason: 'fifty' });
  assert.equal(go('e2e4', '7k/8/5K2/8/8/8/4P3/R7 w - - 99 80').end, null, 'mover un peón vuelve a empezar');
  assert.deepEqual(go('b1b8', '7k/8/6K1/8/8/8/8/1R6 w - - 99 80').end, { winner: 'w', reason: 'mate' });
});
test('sin piezas para dar mate, tablas en el acto', () => {
  assert.deepEqual(go('e1d2', '4k3/8/8/8/8/8/3r4/4K3 w - - 0 1').end, { winner: null, reason: 'material' });
  assert.equal(go('e1f2', '4k3/8/8/8/8/8/4nr2/4K3 w - - 0 1').end?.reason, 'material', 'comerse la torre deja un caballo solo');
  assert.equal(newGame({ start: '4k3/8/8/8/8/8/8/4K3 w - - 0 1' }).end.reason, 'material');
});
test('se acaba el tiempo: se pierde, salvo que el rival no pueda dar mate', () => {
  assert.deepEqual(flag(newGame(), 'w').end, { winner: 'b', reason: 'time' });
  const alone = newGame({ start: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1' });
  assert.deepEqual(flag(alone, 'b').end, { winner: 'w', reason: 'time' });
  assert.deepEqual(flag(alone, 'w').end, { winner: null, reason: 'timeMaterial' });
  const knight = (rest) => flag(newGame({ start: `4k1n1/8/8/8/8/8/${rest}/4K3 w - - 0 1` }), 'w').end;
  assert.deepEqual(knight('Q7'), { winner: null, reason: 'timeMaterial' }, 'caballo contra dama');
  assert.deepEqual(knight('R7'), { winner: 'b', reason: 'time' }, 'contra torre, sí hay mates posibles');
});
test('rendirse o irse cuando el rival no puede dar mate de ninguna manera son tablas, como al acabarse el tiempo', () => {
  const alone = newGame({ start: '4k3/8/8/8/8/8/3QP3/4K3 w - - 0 1' });
  assert.deepEqual(resign(alone, 'w').end, { winner: null, reason: 'resignMaterial' });
  assert.deepEqual(leave(alone, 'w').end, { winner: null, reason: 'leftMaterial' });
  assert.deepEqual(resign(alone, 'b').end, { winner: 'w', reason: 'resign' });
  assert.deepEqual(resign(newGame({ start: '4k2b/8/8/8/8/8/4P3/4K3 w - - 0 1' }), 'w').end, { winner: 'b', reason: 'resign' }, 'con un peón que tape, el alfil sí podría');
});
test('rendirse, irse y tablas de acuerdo; una partida acabada ya no cambia', () => {
  const game = go('e2e4');
  assert.deepEqual(resign(game, 'b').end, { winner: 'w', reason: 'resign' });
  assert.deepEqual(leave(game, 'w').end, { winner: 'b', reason: 'left' });
  const over = deepFreeze(agree(game));
  assert.deepEqual(over.end, { winner: null, reason: 'agreed' });
  for (const again of [resign(over, 'w'), leave(over, 'b'), flag(over, 'w'), agree(over)]) assert.equal(again, over);
  assert.deepEqual(play(over, { from: 'e7', to: 'e5' }), { game: over, move: null, error: 'over' });
  assert.equal(over.pos, game.pos);
});

test('piezas comidas y ventaja', () => {
  assert.deepEqual(captured(newGame()), { w: [], b: [], lead: 0 });
  const game = go('e2e4 d7d5 e4d5 d8d5 b1c3 d5g2 f1g2 g8f6 g2b7');
  assert.deepEqual(captured(game), { w: ['q', 'p', 'p'], b: ['P', 'P'], lead: 9 });
  const crowned = go('a7a8q', '6k1/P7/8/8/8/8/8/4K3 w - - 0 1');
  assert.deepEqual(captured(crowned), { w: [], b: [], lead: 9 }, 'coronar también es ir por delante');
});

test('lo que llega de fuera: o es una jugada legal o no pasa nada', () => {
  const game = deepFreeze(newGame());
  for (const bad of [undefined, null, 0, '', 'e2e4', [], {}, { from: 'e2' }, { to: 'e4' }, { from: 'e2', to: 'e5' }, { from: 'e7', to: 'e5' }, { from: { toString: () => 'e2' }, to: 'e4' }, { from: 'e2', to: 'e4', promo: 'q' }, { from: 'e1', to: 'e1' }, { from: 'constructor', to: 'e4' }, { from: 'e2', to: 'e4', promo: {} }]) {
    assert.deepEqual(play(game, bad), { game, move: null, error: 'illegal' }, JSON.stringify(bad));
  }
  const crown = newGame({ start: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1' });
  assert.equal(play(crown, { from: 'a7', to: 'a8' }).error, 'promo');
  assert.equal(play(crown, { from: 'a7', to: 'a8', promo: 'k' }).error, 'illegal');
  assert.equal(play(crown, { from: 'a7', to: 'b8' }).error, 'illegal');
  for (const bad of ['e2e5', 'e2e4e2e4', 'e2e4x', 'e2', 'hola', 'e2e4q', 'E2E4']) assert.throws(() => replay(bad), TypeError, bad);
  assert.throws(() => newGame({ start: 'nada' }), TypeError);
  assert.throws(() => replay('f2f3e7e5g2g4d8h4a2a3'), /over/, 'después del mate no hay nada');
});
test('la lista de jugadas: leerla, volver atrás y seguir', () => {
  assert.deepEqual(movesOf('e2e4b7a8Bb8c6'), [{ from: 'e2', to: 'e4', promo: null }, { from: 'b7', to: 'a8', promo: 'b' }, { from: 'b8', to: 'c6', promo: null }]);
  const game = go('e2e4 e7e5 g1f3');
  assert.deepEqual(undo(game), go('e2e4 e7e5'));
  assert.deepEqual(undo(game, 3), newGame());
  assert.deepEqual(undo(game, 99), newGame());
  assert.deepEqual(undo(resign(game, 'w'), 0), game, 'también si se había rendido');
  assert.deepEqual(undo(go('a7a8q', '6k1/P4ppp/8/8/8/8/8/4K3 w - - 0 1')), newGame({ start: '6k1/P4ppp/8/8/8/8/8/4K3 w - - 0 1' }));
});

test(`${GAMES} partidas al azar hasta el final: nunca se rompe nada de lo que tiene que cumplirse`, () => {
  const ends = {}, specials = { castle: 0, ep: 0, promo: 0, check: 0 };
  let plies = 0, longest = 0;
  for (let n = 0; n < GAMES; n++) {
    const all = [];                     // todas las posiciones de la partida: la cuenta de repeticiones, hecha a lo bruto
    const game = randomGame(`partida-${n}`, {
      each(before, move, now) {
        plies += 1;
        if (!all.length) all.push(repetitionKey(before.pos));
        all.push(repetitionKey(now.pos));
        const { pos } = now, count = (c) => pos.board.split(c).length - 1;
        assert.deepEqual(parseFen(toFen(pos)), { pos, problem: null }, 'cada posición es válida, y de su FEN sale ella misma');      // los dos reyes, el de quien ha movido sin jaque, enroques y al paso con sentido
        assert.equal(pos.board.length, 64);
        assert.equal(pos.turn, before.pos.turn === 'w' ? 'b' : 'w');
        assert.equal([...pos.board].filter((c) => c === '.').length, [...before.pos.board].filter((c) => c === '.').length + (move.take ? 1 : 0));
        const mine = move.promo ? material(pos)[before.pos.turn] - material(before.pos)[before.pos.turn] : 0;
        assert.equal(mine > 0, Boolean(move.promo));
        assert.equal(timesSeen(now), all.filter((key) => key === all.at(-1)).length, 'olvidar las posiciones de antes de comer o mover peón no cambia la cuenta');
        assert.ok(count('P') <= 8 && count('p') <= 8);
        if (now.end) assert.ok(['mate', 'stalemate', 'repetition', 'fifty', 'material'].includes(now.end.reason));
        else assert.ok(hasMoves(pos));
        for (const key of ['castle', 'ep', 'promo']) if (move[key]) specials[key] += 1;
        if (inCheck(pos)) specials.check += 1;
      },
    });
    ends[game.end.reason] = (ends[game.end.reason] ?? 0) + 1;
    longest = Math.max(longest, movesOf(game.moves).length);
    assert.equal(game.end.reason === 'mate', inCheck(game.pos) && !hasMoves(game.pos));
    assert.deepEqual(replay(game.moves), game, 'rehacerla entera da lo mismo');
    assert.deepEqual(JSON.parse(JSON.stringify(game)), game);
  }
  for (const [name, times] of Object.entries(specials)) assert.ok(times > 0, `ninguna partida ha tenido ${name}`);
  if (process.env.AJEDREZ_PARTIDAS) console.log({ plies, longest, ends, specials });
});
test('volver atrás desde cualquier sitio y seguir: igual que si no se hubiera vuelto', () => {
  for (let n = 0; n < 12; n++) {
    const steps = [newGame()], rnd = createRng(`atras-${n}`);
    const game = randomGame(`atras-${n}`, { max: 90, each: (_, __, now) => steps.push(now) });
    for (let k = 0; k < 8; k++) {
      const ply = Math.floor(rnd() * steps.length);
      let again = undo(game, steps.length - 1 - ply);
      assert.deepEqual(again, steps[ply]);
      for (const wanted of movesOf(game.moves).slice(ply)) again = play(again, wanted).game;
      assert.deepEqual(again, game);
    }
  }
});
test('jugadas tramposas al azar: solo entran las legales, y nada se modifica', () => {
  const rnd = createRng('trampas'), junk = [null, undefined, 'k', 'Q', 'q', '', 7];
  for (let n = 0; n < 12; n++) {
    const game = deepFreeze(randomGame(`trampas-${n}`, { max: 60 }));
    if (game.end) continue;
    const legal = new Set(legalMoves(game.pos).map((m) => `${m.from}${m.to}${m.promo}`));
    assert.equal(SQUARES.reduce((sum, square) => sum + legalFrom(game.pos, square).length, 0), legal.size);
    for (let k = 0; k < 400; k++) {
      const wanted = { from: pick(rnd, SQUARES), to: pick(rnd, SQUARES), promo: pick(rnd, junk) }, good = legal.has(`${wanted.from}${wanted.to}${wanted.promo ?? null}`), { error, game: next } = play(game, wanted);
      assert.equal(error === null, good, JSON.stringify(wanted));
      if (error) assert.equal(next, game);
    }
    for (const move of legalMoves(game.pos)) assert.deepEqual(applyMove(game.pos, move), play(game, move).game.pos);
  }
  assert.equal(findMove(parseFen(START_FEN).pos, { from: 'a1', to: 'a1' }), null);
});
