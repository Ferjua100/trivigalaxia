// «El Gran Viaje» en línea: el premio del minijuego es de quien lo supera (docs/TABLERO-ONLINE.md §8.1). El dueño lo vio jugando entre dos: se lo
// dieron a los dos y uno no lo había superado. Servidor y WebSocket de verdad, con un minijuego de mentira en el que cada cual dice si lo hace bien.
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { act, eventsOf, fails, inspectAll, last, ok, reach, rig, sleep, startBoardServer, until } from '../tablero-kit.js';

const BIEN = true, MAL = false, NADA = null;
const idOf = (who) => last(who).you.id;
const itemOf = (msg, who) => msg.game.players.find((p) => p.id === idOf(who)).item;

/**
 * Tantas personas como `moves`: lo que hace cada una en el minijuego. `items`: lo que llevaba guardado. `team`: el resultado es de todas (sale
 * bien si aciertan más de la mitad). `resting`: cuál descansa. Las deja viendo la solución; `sigue()` pulsa «Seguir» en todas.
 */
async function jugado(t, moves, { items = [], team = false, chooseMs = 4000, resting = null } = {}) {
  const srv = await startBoardServer(), people = await srv.players(moves.length);
  t.after(() => srv.close());
  const stage = await reach(srv, people, 'mini-juega'), { code } = stage, { hub } = srv;
  stage.mute = true;                                                              // a partir de aquí, cada jugada la manda la prueba
  assert.equal(last(people[0]).game.phase, 'mini-juega');
  hub.timings = { ...hub.timings, 'mini-solucionMs': 4000, solutionMaxMs: 4000, 'mini-objetoMs': chooseMs };
  const rules = hub.minis.gameOf();
  if (team) rules.judge = (state) => {
    const all = Object.values(state.who), well = all.filter((me) => me.plays.every(Boolean)).length > all.length / 2;
    return { well: Object.fromEntries(Object.keys(state.who).map((id) => [id, well])), touched: Object.keys(state.who).filter((id) => state.who[id].touched) };
  };
  await rig(srv, code, (game) => people.forEach((who, i) => { game.players.find((p) => p.id === idOf(who)).item = items[i] ?? null; }));
  if (resting !== null) await rig(srv, code, ({ mini }) => {      // como si su pestaña no conociera este minijuego
    const id = idOf(people[resting]);
    mini.playing = mini.playing.filter((other) => other !== id); mini.resting = [id]; delete mini.state.who[id];
  });
  for (const part of [0, 1]) {
    await until(people[0], (msg) => msg.game.phase === 'mini-juega' && srv.room(code).game.mini.part === part);
    for (const [i, good] of moves.entries()) if (good !== NADA) await act(people[i], 'bd_play', { n: part + 1, play: { good } });
  }
  await until(people[0], (msg) => msg.game.phase === 'mini-solucion', { timeout: 15_000 });
  const { seq } = last(people[0]).game;
  return {
    people,
    async sigue() { for (const [i, who] of people.entries()) if (i !== resting) await ok(who, 'bd_next', { seq }); return until(people[0], (msg) => msg.game.seq > seq); },
    fin() { inspectAll(people); assert.deepEqual(srv.warnings, []); },
  };
}
const stages = (who) => new Set(who.log.flat().map((msg) => msg.game?.phase));
const prizes = (who) => eventsOf(who).filter((event) => event.t === 'premio').map((event) => event.items);

it('entre dos, una lo supera y otra no: solo elige la primera, no se espera a la segunda y cada cual conserva lo suyo', { timeout: 40_000 }, async (t) => {
  const game = await jugado(t, [BIEN, MAL], { items: ['dados', 'empujon'] }), [ana, leo] = game.people;
  assert.deepEqual([last(ana).you.mini.well, last(leo).you.mini.well], [true, false]);
  await game.sigue();
  await until(leo, (msg) => msg.game.phase === 'mini-objeto');
  const { cards } = last(ana).you.mini;
  assert.deepEqual([cards.length, cards[0], last(leo).you.mini.cards], [3, 'dados', null]);
  assert.doesNotMatch(JSON.stringify([last(leo).game.mini, last(leo).game.events]), /cards|well|premio/, 'no se dice quién elige');
  await fails(leo, 'bd_card', { seq: last(leo).game.seq, id: 'carta' }, 'wrong_phase');
  const from = Date.now();
  await act(ana, 'bd_card', { id: cards[2] });
  const after = await until(leo, (msg) => msg.game.phase === 'turno');
  assert.ok(Date.now() - from < 2000, 'en cuanto elige quien elige, se sigue');
  assert.deepEqual([itemOf(after, ana), itemOf(after, leo)], [cards[2], 'empujon']);
  assert.deepEqual(prizes(leo), [{ [idOf(ana)]: cards[2] }]);
  game.fin();
});

it('si no lo supera nadie, no hay nada que elegir: de la solución, a la ronda siguiente', { timeout: 40_000 }, async (t) => {
  const game = await jugado(t, [MAL, MAL], { items: ['carta', null] }), [ana, leo] = game.people, { round } = last(ana).game.trip;
  const after = await game.sigue();
  assert.deepEqual([after.game.phase, after.game.trip.round], ['turno', round + 1]);
  assert.deepEqual([itemOf(after, ana), itemOf(after, leo)], ['carta', null], 'nadie pierde nada');
  assert.ok(!stages(ana).has('mini-objeto'));
  assert.deepEqual(prizes(ana), []);
  game.fin();
});

it('en equipo: si se consigue eligen todas, también quien falló lo suyo; si no, nadie', { timeout: 60_000 }, async (t) => {
  const yes = await jugado(t, [BIEN, MAL, BIEN], { team: true });
  await yes.sigue();
  for (const who of yes.people) assert.equal((await until(who, (msg) => msg.game.phase === 'mini-objeto')).you.mini.cards.length, 2);
  for (const who of yes.people) await ok(who, 'bd_card', { seq: last(who).game.seq, id: last(who).you.mini.cards[1] });
  const after = await until(yes.people[0], (msg) => msg.game.phase === 'turno');
  assert.ok(after.game.players.every((p) => p.item));
  yes.fin();
  const no = await jugado(t, [MAL, MAL, BIEN], { team: true });
  assert.equal((await no.sigue()).game.phase, 'turno');
  assert.ok(last(no.people[0]).game.players.every((p) => p.item === null));
  no.fin();
});

it('quien no ha tocado nada y quien descansaba, tampoco; quien no elige a tiempo se queda con el suyo', { timeout: 60_000 }, async (t) => {
  const game = await jugado(t, [BIEN, NADA, NADA], { items: ['empujon', null, 'dados'], chooseMs: 300, resting: 2 }), [ana, leo, mia] = game.people;
  await game.sigue();
  await until(ana, (msg) => msg.game.phase === 'turno');
  const chosen = ana.log.flat().filter((msg) => msg.game?.phase === 'mini-objeto');
  assert.ok(chosen.length && chosen[0].you.mini.cards.length === 3);
  for (const who of [leo, mia]) assert.ok(who.log.flat().every((msg) => !msg.you?.mini?.cards));
  assert.deepEqual(prizes(ana), [{ [idOf(ana)]: 'empujon' }]);
  assert.deepEqual(game.people.map((who) => itemOf(last(ana), who)), ['empujon', null, 'dados']);
  game.fin();
});

it('se va o se cae quien iba a elegir: los demás no se quedan esperando', { timeout: 60_000 }, async (t) => {
  for (const how of ['se va', 'se cae']) {
    const game = await jugado(t, [BIEN, MAL, MAL], { items: ['carta', null, 'dados'] }), [ana, leo, mia] = game.people, me = idOf(ana);
    await game.sigue();
    await until(leo, (msg) => msg.game.phase === 'mini-objeto');
    const from = Date.now();
    if (how === 'se va') await ok(ana, 'bd_room_leave'); else await ana.ws.close();
    const after = await until(leo, (msg) => msg.game.phase === 'turno');
    assert.ok(Date.now() - from < 2000, how);
    assert.deepEqual([itemOf(after, leo), itemOf(after, mia)], [null, 'dados'], how);
    assert.deepEqual(prizes(leo), how === 'se va' ? [] : [{ [me]: 'carta' }], how);
    await sleep(20);
    game.fin();
  }
});

it('a quien lo supera y se le cae la conexión viendo la solución no se le espera, pero recibe su truco', { timeout: 60_000 }, async (t) => {
  for (const [item, moves] of [['carta', [BIEN, MAL, MAL]], [null, [BIEN, BIEN, MAL]]]) {
    const game = await jugado(t, moves, { items: [item] }), [ana, leo, mia] = game.people, me = idOf(ana), alone = !moves[1];
    await ana.ws.close();
    await sleep(150);                                                             // más de lo que se espera a quien se le acaba de caer
    const { seq } = last(leo).game;
    for (const who of [leo, mia]) await ok(who, 'bd_next', { seq });
    if (!alone) await act(leo, 'bd_card', { id: (await until(leo, (msg) => msg.game.phase === 'mini-objeto')).you.mini.cards[0] });
    const after = await until(leo, (msg) => msg.game.phase === 'turno');
    assert.equal(stages(mia).has('mini-objeto'), !alone, 'si solo podía elegir quien no está, nadie se queda mirando');
    assert.ok(item ? itemOf(after, ana) === item : itemOf(after, ana));
    assert.deepEqual(Object.keys(prizes(mia)[0]).sort(), (alone ? [me] : [me, idOf(leo)]).sort());
    assert.equal(itemOf(after, mia), null);
  }
});
