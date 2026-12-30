// «El Gran Viaje» en línea · las cuentas del motor, sin reloj ni conexiones (server/realtime/board-lib/{turn,round}.js): cada caso raro
// de REGLAS §3 y §8, y miles de turnos al azar en los tres mapas. Y que los mensajes de ejemplo y el inspector de los tests digan lo mismo.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EXAMPLES } from '../../public/dev/viaje-ejemplos.js';
import * as R from '../../server/realtime/board-lib/round.js';
import * as T from '../../server/realtime/board-lib/turn.js';
import { BOARD_TIMINGS, mergeTimings } from '../../server/realtime/board-lib/timings.js';
import { RULES, trainPath } from '../../shared/tablero/mecanicas.js';
import { MAPS } from '../../shared/tablero/mapas/datos.js';
import { MENTIONS } from '../../shared/tablero/online.js';
import { luckyNumbers, reachable } from '../../shared/tablero/reglas.js';
import { createRng } from '../../server/lib/rng.js';
import { inspect } from '../tablero-kit.js';

const PACKS = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];
const newGame = ({ mapa = 'solar', people = 3, emblems = 3, surprise = true, minis = true, quick = false, seed = 1 } = {}) => {
  const rnd = createRng(seed);
  const game = R.newGame({ id: 'g1', config: { surprise, minis, quick }, mapa, packs: PACKS.slice(0, emblems), players: Array.from({ length: people }, (_, i) => ({ id: `p${i + 1}` })) }, rnd);
  return { rnd, game: { ...game, turn: 0 } };
};
const ctxOf = (game) => ({ game, spec: R.specFor(game) });
const put = (game, i, patch) => ({ ...game, players: game.players.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
const outRound = (game) => ({ ...game, trip: { ...game.trip, round: RULES.train.every } });      // en una ronda en la que sale el tren
const cellOf = (game, kind) => R.specFor(game).cells.find((c) => c.kind === kind);

describe('el inspector de los tests', () => {
  for (const [name, msg] of Object.entries(EXAMPLES)) it(`el ejemplo «${name}» tiene justo los campos que manda el servidor`, () => inspect(msg));
  it('pilla lo que no debe viajar', () => {
    const leak = structuredClone(EXAMPLES.pregunta);
    leak.you.question.solution = { correctAnswer: 1, explanation: 'Porque sí.' };
    assert.throws(() => inspect(leak));
    const more = structuredClone(EXAMPLES.turno);
    more.game.secret = 1;
    assert.throws(() => inspect(more));
  });
});

describe('el turno', () => {
  it('empezar en una estación que falta: se puede reintentar; en una que ya se tiene, no', () => {
    const { game, rnd } = newGame(), station = cellOf(game, 'station');
    const miss = T.beginTurn(ctxOf(put(game, 0, { cell: station.id })), rnd);
    assert.deepEqual([miss.phase, miss.now.retry], ['turno', station.pack.id]);
    const again = T.retry(ctxOf(put(game, 0, { cell: station.id })), miss.now);
    assert.deepEqual([again.phase, again.now.ask.why, again.now.ask.tries], ['pregunta', 'emblema', 2]);
    assert.equal(T.beginTurn(ctxOf(put(game, 0, { cell: station.id, emblems: [station.pack.id] })), rnd).now.retry, null);
    assert.throws(() => T.retry(ctxOf(game), T.beginTurn(ctxOf(game), rnd).now));
  });
  it('en la Gran Estrella empieza ya con la pregunta final, que también son dos', () => {
    const { game, rnd } = newGame(), { star } = R.specFor(game);
    const begun = T.beginTurn(ctxOf(put(game, 0, { cell: star, emblems: PACKS.slice(0, 3) })), rnd);
    assert.deepEqual([begun.phase, begun.now.ask.why, begun.now.ask.tries], ['pregunta', 'final', 2]);
    const second = T.afterAnswer(ctxOf(begun.game), begun.now, false);
    assert.deepEqual([second.phase, second.now.ask.try], ['pregunta', 2]);
    assert.deepEqual([T.afterAnswer(ctxOf(begun.game), second.now, false).phase, T.afterAnswer(ctxOf(begun.game), second.now, false).game.done], [null, []]);
    const won = T.afterAnswer(ctxOf(begun.game), second.now, true);
    assert.deepEqual([won.phase, won.game.done, won.game.lastRound], [null, [0], true]);
  });
  it('quien no ha tocado nada no tiene segunda pregunta', () => {
    const { game, rnd } = newGame(), station = cellOf(game, 'station'), at = put(game, 0, { cell: station.id }), { now } = T.retry(ctxOf(at), T.beginTurn(ctxOf(at), rnd).now);
    assert.equal(T.afterAnswer(ctxOf(at), now, false, { touched: false }).phase, null);
  });
  it('un remolino salta y acaba el turno; un cometa vuelve a tirar, con 2 o más', () => {
    for (const { id: mapa } of MAPS) {
      const { game, rnd } = newGame({ mapa }), spec = R.specFor(game);
      const into = (kind) => { const c = spec.cells.find((x) => x.kind === kind); return c && { c, now: { retry: null, options: [{ id: c.id, path: [c.id] }], used: null, comet: false } }; };
      const worm = into('worm'), comet = into('comet');
      if (worm) { const after = T.go(ctxOf({ ...game, trip: { ...game.trip, train: null } }), worm.now, worm.c.id, rnd); assert.deepEqual([after.phase, after.game.players[0].cell, after.events.at(-1).t], [null, worm.c.mate, 'remolino']); }
      if (comet) for (let i = 0; i < 40; i++) {
        const after = T.go(ctxOf({ ...game, trip: { ...game.trip, train: null } }), comet.now, comet.c.id, rnd), throws = after.events.filter((e) => e.t === 'dado');
        assert.ok(throws.length >= 1 && throws[0].n >= 2, mapa);
      }
    }
  });
  it('la palanca se pregunta siempre que se pasa por el cruce o se cae en él, menos en la última ronda', () => {
    const { game: first, rnd } = newGame({ mapa: 'juguete' }), at = put(outRound(first), 0, { cell: 30 }), game = at, cross = (g, path) => T.go(ctxOf(g), { retry: null, used: null, options: [{ id: path.at(-1), path }] }, path.at(-1), rnd);
    for (const path of [[0], [0, 1]]) {
      const after = cross(at, path);
      assert.equal(after.phase, 'palanca');
      assert.notEqual(T.lever(ctxOf(after.game), after.now, null, rnd).phase, 'palanca');
      assert.notEqual(cross({ ...at, lastRound: true }, path).phase, 'palanca');
    }
    assert.notEqual(cross(put(game, 0, { cell: 1 }), [2]).phase, 'palanca');
    assert.equal(cross({ ...at, trip: first.trip }, [0]).phase, 'palanca', 'también si el tren no sale en esta ronda');
  });
  it('lo que se elige solo no aleja nunca de la Gran Estrella con todos los emblemas', () => {
    for (const [mapa, cell, want] of [['juguete', 32, 33], ['estelar', 40, 41]]) {          // los dos casos que salieron en las pruebas
      const { game } = newGame({ mapa }), at = put(game, 0, { cell, emblems: PACKS.slice(0, 3) });
      assert.equal(T.bestOption(ctxOf(at), { n: 1 }), want, mapa);
    }
    for (const { id: mapa } of MAPS) for (const emblems of [3, 4, 6]) {
      const { game } = newGame({ mapa, emblems }), spec = R.specFor(game), all = PACKS.slice(0, emblems);
      for (const { id: cell, kind, star } of spec.cells) for (let n = 1; n <= 6; n++) {
        if (star || kind === 'worm') continue;
        const ctxGame = ctxOf(put(game, 0, { cell, emblems: all })), found = T.options(ctxGame, { n }), best = T.bestOption(ctxGame, { n });
        const left = (id) => T.stepsLeft(spec, spec.cells[id].kind === 'worm' ? spec.cells[id].mate : id, { emblems: all });
        assert.ok(found.every((option) => left(best) <= left(option.id)), `${mapa}, ${emblems}: desde ${cell} con un ${n} va a ${best}`);
        if (spec.cells[cell].arm != null) assert.ok(left(best) < left(cell), 'en el tramo final, siempre hacia la estrella');
      }
    }
  });
  it('«justo» lleva las casillas de las estaciones que se clavan, y no sale con la Gran Estrella ni en la partida rápida', () => {
    for (const quick of [false, true]) {
      const { game } = newGame({ mapa: 'estelar', quick }), spec = R.specFor(game);
      const from = spec.cells.find((c) => c.kind !== 'station' && c.arm == null && reachable(spec, c.id, 1, { emblems: [] }).some((o) => o.emblem)), lucky = T.roll(ctxOf(put(game, 0, { cell: from.id })), { retry: null, used: null }, () => 0);
      const nailed = reachable(spec, from.id, 1, { emblems: [] }).filter((o) => o.emblem).map((o) => o.id);
      assert.deepEqual(lucky.events.filter((e) => e.t === 'justo'), quick ? [] : [{ t: 'justo', player: 0, n: 1, cells: nailed }]);
      const last = spec.cells.find((c) => !c.star && c.arm != null && reachable(spec, c.id, 1, { emblems: PACKS.slice(0, 3) }).some((o) => o.id === spec.star));
      assert.ok(!T.roll(ctxOf(put(game, 0, { cell: last.id, emblems: PACKS.slice(0, 3) })), { retry: null, used: null }, () => 0).events.some((e) => e.t === 'justo'));
    }
  });
  it('nada de lo que recibe cambia: devuelve copias', () => {
    const { game, rnd } = newGame({ mapa: 'juguete' }), frozen = JSON.stringify(game), begun = T.beginTurn(ctxOf(game), rnd);
    const rolled = T.roll(ctxOf(game), begun.now, rnd);
    if (rolled.phase === 'destino') T.go(ctxOf(rolled.game), rolled.now, rolled.now.options[0].id, rnd);
    assert.equal(JSON.stringify(game), frozen);
  });
  it('miles de turnos al azar en cada mapa: siempre se puede seguir, cada casilla existe y todo cabe en JSON', () => {
    for (const { id: mapa } of MAPS) for (let seed = 1; seed <= 25; seed++) {
      let { game, rnd } = newGame({ mapa, people: 2 + seed % 5, emblems: [3, 4, 6][seed % 3], seed });
      game.turn = null;
      let turns = 0;
      for (let round = 1; round <= 40 && !game.done.length; round++) {
        for (;;) {
          const next = R.nextTurn(ctxOf(game));
          if (next.roundOver) break;
          game = { ...game, turn: next.turn };
          let step = T.beginTurn(ctxOf(game), rnd), guard = 0;
          while (step.phase) {
            assert.ok(++guard < 60, 'un turno acaba');
            game = { ...step.game };
            const c = ctxOf(game), { now } = step;
            if (step.phase === 'turno') step = now.retry && rnd() < 0.7 ? T.retry(c, now) : T.roll(c, now, rnd);
            else if (step.phase === 'numero') step = T.takeNumber(c, now, T.bestNumber(c, now), rnd);
            else if (step.phase === 'destino') { const to = rnd() < 0.7 ? T.bestOption(c, now) : now.options[Math.floor(rnd() * now.options.length)].id; assert.ok(now.options.some((o) => o.id === to)); step = T.go(c, now, to, rnd); }
            else if (step.phase === 'palanca') step = T.lever(c, now, [null, 'izquierda', 'derecha'][Math.floor(rnd() * 3)], rnd);
            else if (step.phase === 'planeta') step = T.planet(c, now, T.bestPlanet(c, now, rnd));
            else step = T.afterAnswer(c, now, rnd() < 0.7, { rnd });
            assert.deepEqual(JSON.parse(JSON.stringify(step.now)), JSON.parse(JSON.stringify(step.now)));
          }
          game = step.game;
          turns += 1;
          assert.ok(game.players.every((p) => R.specFor(game).cells[p.cell] && p.emblems.length <= game.packs.length && new Set(p.emblems).size === p.emblems.length));
        }
        const over = R.endRound(ctxOf(game), rnd);
        game = over.game;
        if (over.next === 'fin') break;
        if (over.next === 'ballena') game = R.whaleTrip(ctxOf(game), {}).game;
        game = R.beginRound(ctxOf(game)).game;
      }
      assert.ok(turns > 5, `${mapa} ${seed}`);
      assert.deepEqual(JSON.parse(JSON.stringify(game)), game, 'todo sobrevive a JSON');
    }
  });
});

describe('el número justo y la partida rápida', () => {
  /** Una casilla y un número que pasan de largo por una estación sin caer en ninguna. */
  const passing = (game) => { const spec = R.specFor(game); for (const c of spec.cells) if (c.kind === 'planet' && c.arm == null) for (let n = 2; n <= 6; n++) { const all = reachable(spec, c.id, n, { emblems: [], stops: true }); if (all.some((o) => o.stop) && all.every((o) => o.stop || !o.emblem)) return { cell: c.id, n }; } return null; };
  it('pasar de largo por una estación no deja pararse; en la partida rápida, sí', () => {
    for (const { id: mapa } of MAPS) {
      const plain = newGame({ mapa }).game, quick = newGame({ mapa, quick: true }).game, { cell, n } = passing(plain);
      const ids = (game) => T.options(ctxOf(put(game, 0, { cell })), { n }).map((o) => o.id), stations = R.specFor(plain).stations.map((s) => s.id);
      assert.ok(!ids(plain).some((id) => stations.includes(id)), mapa);
      assert.ok(ids(quick).some((id) => stations.includes(id)), mapa);
    }
  });
  it('clavar el número se dice (con el dado, con un truco y tras un cometa), y solo entonces', () => {
    for (const { id: mapa } of MAPS) for (let seed = 1; seed < 6; seed++) {
      const { game, rnd } = newGame({ mapa, seed, surprise: false }), spec = R.specFor(game);
      for (const c of spec.cells.filter((x) => x.kind === 'planet' && x.arm == null)) {
        const at = put(game, 0, { cell: c.id }), lucky = luckyNumbers(spec, c.id, []);
        for (let i = 0; i < 6; i++) {
          const { events } = T.roll(ctxOf(at), T.beginTurn(ctxOf(at), rnd).now, rnd), rolled = events[0].n, just = events[1]?.t === 'justo' ? events[1] : null;
          assert.deepEqual(just ? [just.n, ...just.cells].sort() : [], lucky.some((x) => x.all.includes(rolled)) ? [rolled, ...lucky.filter((x) => x.all.includes(rolled)).map((x) => x.id)].sort() : [], `${mapa} ${c.id} ${rolled}`);
        }
        const [first] = lucky;
        if (first) { const card = put(at, 0, { item: 'carta' }), used = T.roll(ctxOf(card), T.beginTurn(ctxOf(card), rnd).now, rnd, { item: 'carta', n: first.n }); assert.ok(used.events.some((e) => e.t === 'justo' && e.cells.includes(first.id))); }
      }
    }
    const { game, rnd } = newGame({ quick: true }), [near] = luckyNumbers(R.specFor(game), game.players[0].cell, []);
    const card = put(game, 0, { item: 'carta' });
    if (near) assert.ok(!T.roll(ctxOf(card), T.beginTurn(ctxOf(card), rnd).now, rnd, { item: 'carta', n: near.n }).events.some((e) => e.t === 'justo'), 'en la rápida no hace falta clavarlo');
  });
});

describe('las estrellitas: tres aciertos en casillas normales, un objeto', () => {
  const answered = (game, rnd, right, ask = {}) => T.afterAnswer(ctxOf(game), { ask: { packId: 'uno', why: 'casilla', emblem: null, try: 1, tries: 1, ...ask } }, right, { rnd });
  const mine = ({ game }) => game.players[0];
  it('se encienden al acertar en su turno, no hace falta que sean seguidas y fallar no apaga ninguna', () => {
    let { game, rnd } = newGame();
    for (const [right, hits] of [[true, 1], [false, 1], [true, 2], [false, 2]]) {
      const after = answered(game, rnd, right);
      assert.deepEqual([mine(after).hits, mine(after).item, after.events.map((e) => e.t)], [hits, null, right ? ['estrellita'] : []]);
      ({ game } = after);
    }
    const full = answered(game, rnd, true, { why: 'lumi' });
    assert.deepEqual([mine(full).hits, full.events.map((e) => e.t), full.events[1].item], [0, ['estrellita', 'regalo'], mine(full).item]);
    assert.ok(mine(full).item);
    assert.equal(full.game.players[1].hits, 0, 'las de los demás no se tocan');
  });
  it('no cuentan las de emblema ni la final', () => {
    const { game, rnd } = newGame();
    for (const ask of [{ why: 'emblema', emblem: 'uno', tries: 2 }, { why: 'final', tries: 2 }]) assert.equal(mine(answered(game, rnd, true, ask)).hits, 0, ask.why);
  });
  it('con el hueco ocupado se quedan las tres, sin acumular, y el objeto llega al empezar el primer turno con el hueco libre', () => {
    const { game, rnd } = newGame(), busy = put(game, 0, { hits: 2, item: 'carta' });
    const third = answered(busy, rnd, true);
    assert.deepEqual([mine(third).hits, mine(third).item, third.events.map((e) => e.t)], [3, 'carta', ['estrellita']]);
    const fourth = answered(third.game, rnd, true);
    assert.deepEqual([mine(fourth).hits, fourth.events], [3, []]);
    assert.deepEqual(T.beginTurn(ctxOf(fourth.game), rnd).events, [], 'aún guarda otro');
    const free = T.beginTurn(ctxOf(put(fourth.game, 0, { item: null })), rnd);
    assert.deepEqual([mine(free).hits, free.events.map((e) => e.t), free.phase], [0, ['regalo'], 'turno']);
    assert.equal(mine(free).item, free.events[0].item);
  });
  it('sin objetos no hay estrellitas', () => {
    const { game, rnd } = newGame({ minis: false }), after = answered(game, rnd, true);
    assert.deepEqual([mine(after).hits, after.events], [0, []]);
  });
});

describe('la ronda', () => {
  it('se salta a quien descansa (y se dice), a quien se ha ido y a quien ya ha llegado', () => {
    const { game } = newGame({ people: 5 });
    const g = put(put({ ...game, turn: null, done: [2] }, 0, { away: true }), 1, { gone: true });
    assert.deepEqual(R.nextTurn(ctxOf(g)), { turn: 3, events: [{ t: 'salta', player: 0 }] });
    assert.equal(R.nextTurn(ctxOf({ ...g, turn: 4 })).roundOver, true);
    assert.equal(R.nextTurn(ctxOf({ ...g, players: g.players.map((p) => ({ ...p, away: true })) })).nobody, true);
  });
  it('el tren sale al acabar la ronda que le toca, y lleva a quien descansa pero no a quien se ha ido', () => {
    const { game } = newGame({ mapa: 'juguete' }), at = put(put(put(outRound(game), 0, { cell: 17, away: true }), 1, { cell: 18 }), 2, { cell: 19, away: true, gone: true });
    const { game: after, events } = R.endRound(ctxOf(at), () => 0);
    assert.deepEqual(events, [{ t: 'tren', path: trainPath('izquierda'), moves: [{ player: 0, from: 17, to: 21 }, { player: 1, from: 18, to: 21 }] }]);
    assert.deepEqual(after.players.slice(0, 3).map((p) => [p.cell, p.brought]), [[21, true], [21, true], [19, false]]);
    for (let round = 1; round < 9; round++) {
      const end = R.endRound(ctxOf({ ...at, trip: { ...at.trip, round, minis: false } }), () => 0);
      assert.equal(end.events.some((e) => e.t === 'tren'), round % RULES.train.every === 0, `ronda ${round}`);
    }
  });
  it('en la última ronda no hay ni giro, ni ballena, ni minijuego', () => {
    for (const { id: mapa } of MAPS) for (const over of [{ done: [0] }, {}]) {
      const { game, rnd } = newGame({ mapa }), end = R.endRound(ctxOf({ ...game, ...over }), rnd, { timeUp: !over.done });
      assert.deepEqual([end.next, end.events], ['fin', []]);
    }
  });
  it('la órbita no mueve a quien se ha ido, y nadie sale de una estación que le falta', () => {
    for (let seed = 1; seed < 40; seed++) {
      const { game, rnd } = newGame({ seed, emblems: 4 }), spec = R.specFor(game), ring = spec.cells.filter((c) => c.id >= 20 && c.id <= 29);
      let g = { ...game, players: game.players.map((p, i) => ({ ...p, cell: ring[(seed + i * 3) % ring.length].id })) };
      g = put(g, 2, { gone: true });
      const spun = R.endRound(ctxOf(g), rnd);
      assert.ok(!spun.events[0].moves.some((m) => m.player === 2));
      assert.equal(spun.game.players[2].cell, g.players[2].cell);
      for (const i of [0, 1]) { const c = R.liveSpec(ctxOf(g)).cells[g.players[i].cell]; if (c.kind === 'station') assert.equal(spun.game.players[i].cell, g.players[i].cell); }
    }
  });
  it('la ballena: solo sube quien ha acertado y ha elegido; quien se ha ido no sale', () => {
    const { game } = newGame({ mapa: 'estelar' }), stations = R.specFor(game).cells.filter((c) => c.kind === 'station'), g = put(game, 2, { gone: true });
    const { game: after, events: [{ moves }] } = R.whaleTrip(ctxOf(g), { p1: { right: true, choice: stations[1].id }, p2: { right: false, choice: stations[1].id } });
    const at = (id) => after.players.find((p) => p.id === id);
    assert.equal(at(game.players[2].id).cell, game.players[2].cell);
    assert.equal(moves.length, 2);
    for (const p of g.players.filter((x) => !x.gone)) assert.equal(at(p.id).cell, p.id === 'p1' ? stations[1].id : p.cell);
    assert.equal(at('p1').brought || game.players[2].id === 'p1', true);
  });
  it('los turnos y los planetas se barajan', () => {
    const orders = new Set(), firsts = new Set();
    for (let seed = 1; seed <= 60; seed++) { const { game } = newGame({ seed, emblems: 6 }); orders.add(game.packs.join()); firsts.add(game.players[0].id); }
    assert.ok(orders.size > 40);
    assert.equal(firsts.size, 3);
  });
  it('final: estrella (varios a la vez), reloj (quien más emblemas) y a solas (nadie)', () => {
    const { game } = newGame({ people: 4 }), with3 = { ...game, players: game.players.map((p, i) => ({ ...p, emblems: PACKS.slice(0, [2, 1, 2, 3][i]), away: i === 3 })) };
    assert.deepEqual(R.finalOf({ ...with3, done: [1, 2] }), { reason: 'estrella', winners: [game.players[1].id, game.players[2].id] });
    assert.deepEqual(R.finalOf(with3, { timeUp: true }), { reason: 'reloj', winners: [game.players[0].id, game.players[2].id] });
    assert.deepEqual(R.finalOf(with3, { solo: true }), { reason: 'solo', winners: [] });
  });
  it('menciones: una para cada uno, verdadera y sin repetir mientras las haya', () => {
    const rnd = createRng(7), known = new Map(MENTIONS.map((m) => [m.id, m.stat]));
    for (let i = 0; i < 200; i++) {
      const { game } = newGame({ people: 2 + i % 5 }), stats = Object.fromEntries(game.players.map((p) => [p.id, Object.fromEntries(MENTIONS.filter((m) => m.stat).map((m) => [m.stat, Math.floor(rnd() * 4)]))]));
      const given = R.mentions(game, stats), ids = Object.values(given);
      assert.equal(Object.keys(given).length, game.players.length);
      for (const [id, mention] of Object.entries(given)) {
        const stat = known.get(mention);
        if (stat) { assert.ok(stats[id][stat] > 0); assert.ok(game.players.every((p) => stats[p.id][stat] <= stats[id][stat]), 'es verdad'); }
      }
      const special = ids.filter((m) => known.get(m));
      assert.equal(new Set(special).size, special.length);
    }
    const { game } = newGame();
    assert.ok(Object.values(R.mentions(game, {})).every((m) => m === MENTIONS.at(-1).id));
  });
});

describe('los tiempos', () => {
  it('se aceleran todos a la vez y no se tragan lo que no conocen', () => {
    const fast = mergeTimings(BOARD_TIMINGS, { scale: 0.01 });
    assert.equal(fast.secondMs, 10);
    assert.throws(() => mergeTimings(BOARD_TIMINGS, { nada: 1 }));
    assert.throws(() => mergeTimings(BOARD_TIMINGS, { secondMs: -1 }));
  });
});
