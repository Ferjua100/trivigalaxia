// «El Gran Viaje» en línea: partidas enteras por WebSocket, de principio a fin, en los tres mapas y con 2, 4 y 6 personas
// (docs/TABLERO-ONLINE.md §3-§5). Juegan robots; aquí se mira que todo lo que sale cuadre con el contrato y con las reglas.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { SOLAR_STATIONS } from '../../shared/tablero/mecanicas.js';
import { specFor } from '../../server/realtime/board-lib/round.js';
import { eventsOf, fakeMinis, inspectAll, last, robot, sleep, startBoardServer, startMatch, until } from '../tablero-kit.js';

describe('partidas enteras', () => {
  let srv;
  const minis = fakeMinis();
  before(async () => { srv = await startBoardServer({ minis }); });
  after(async () => { await srv.close(); });

  const SETUPS = [['estelar', 2, 3], ['estelar', 4, 4], ['estelar', 6, 6], ['solar', 2, 4], ['solar', 4, 3], ['solar', 6, 6], ['juguete', 2, 3], ['juguete', 4, 6], ['juguete', 6, 4]];
  for (const [mapa, people, emblems] of SETUPS) {
    it(`${mapa}, ${people} personas y ${emblems} emblemas`, { timeout: 60_000 }, async () => {
      const all = await srv.players(people), [host, ...others] = all;
      const code = await startMatch(host, others, { mapa, emblems });
      for (const who of all) robot(srv, who, { right: 0.85 });
      const end = await until(host, (msg) => msg.room.phase === 'finished', { timeout: 50_000, label: 'que acabe' });
      await sleep(30);
      assert.ok(inspectAll(all) > people * 20);
      const { game } = end, events = eventsOf(host);
      assert.equal(game.phase, 'fin');
      assert.equal(game.final.reason, 'estrella');
      assert.ok(game.final.winners.length >= 1);
      for (const id of game.final.winners) assert.equal(game.players.find((p) => p.id === id).emblems.length, emblems, 'quien gana tiene todos los emblemas');
      assert.equal(Object.keys(game.final.mentions).length, people);
      assert.equal(events.at(-1).t, 'fin');
      // La sorpresa del mapa, cuando le toca: y solo ella.
      const rounds = game.trip.round, count = (t) => events.filter((event) => event.t === t).length;
      assert.equal(count('giro'), mapa === 'solar' ? rounds - 1 : 0, 'la órbita gira al acabar cada ronda, menos la última');
      assert.equal(count('ballena'), mapa === 'estelar' ? Math.floor((rounds - 1 + 1) / 3) : 0, 'la ballena, al acabar la 2, la 5, la 8…, menos si es la última');
      if (mapa !== 'juguete') assert.equal(count('tren'), 0);
      else assert.equal(count('tren'), count('turno') - events.slice(0, events.findIndex((event) => event.t === 'ronda' && event.n === 2)).filter((event) => event.t === 'turno').length, 'el tren sale tras cada turno desde la 2.ª ronda');
      assert.ok(count('mini') <= Math.floor((rounds - 1) / 3));
      assert.equal(count('emblema'), game.players.reduce((sum, p) => sum + p.emblems.length, 0));
      // A la estación, con el número justo; y las estrellitas cuadran: un regalo por cada tres, y las que quedan son las encendidas.
      const offers = host.log.flat().filter((msg) => msg.game?.phase === 'destino').flatMap(({ game: g }) => g.now.options.map((o) => ({ n: g.now.n, steps: o.path.length, star: specFor(g).cells[o.id].star })));
      assert.ok(offers.every((o) => o.star || o.steps === o.n), 'sin partida rápida, los pasos justos');
      game.players.forEach((p, i) => { const of = (t) => events.filter((event) => event.t === t && event.player === i).length; assert.equal(of('estrellita') - 3 * of('regalo'), p.hits); });
      // Las fichas acaban donde dice la partida y todos ven lo mismo.
      const spec = specFor(game);
      assert.ok(game.players.every((p) => spec.cells[p.cell]));
      if (mapa === 'solar') assert.equal(spec.stations.length, SOLAR_STATIONS[emblems].length);
      for (const who of others) assert.deepEqual({ ...(await until(who, (msg) => msg.room.phase === 'finished')).game }, game);
      assert.ok(srv.room(code).phase === 'finished');
      assert.deepEqual(srv.warnings, []);
      assert.ok(last(host).you.rewards.coins >= 0);
      for (const who of all) await who.ws.close();
    });
  }
  it('ha habido minijuegos y se han juzgado', () => { assert.ok(minis.log.length > 0); });
});

describe('sin extras y con votación', () => {
  it('«Solo el tablero»: ni sorpresa, ni minijuegos, ni objetos', { timeout: 60_000 }, async (t) => {
    const srv = await startBoardServer({ minis: fakeMinis() });
    t.after(() => srv.close());
    const all = await srv.players(3), [host, ...others] = all;
    await startMatch(host, others, { mapa: 'juguete', surprise: false, minis: false });
    for (const who of all) robot(srv, who);
    const { game } = await until(host, (msg) => msg.room.phase === 'finished', { timeout: 40_000 });
    const kinds = new Set(eventsOf(host).map((event) => event.t));
    for (const t2 of ['tren', 'giro', 'ballena', 'mini', 'premio', 'objeto', 'palanca', 'estrellita', 'regalo']) assert.ok(!kinds.has(t2), t2);
    assert.equal(game.trip.mechanic, null);
    assert.ok(game.players.every((p) => p.hits === 0));
    inspectAll(all);
  });
  it('«Partida rápida»: se puede parar en las estaciones, y no hace falta clavar nada', { timeout: 60_000 }, async (t) => {
    const srv = await startBoardServer({ minis: fakeMinis() });
    t.after(() => srv.close());
    const all = await srv.players(3), [host, ...others] = all;
    await startMatch(host, others, { mapa: 'solar', quick: true });
    for (const who of all) robot(srv, who, { right: 0.9 });
    const end = await until(host, (msg) => msg.room.phase === 'finished', { timeout: 40_000 });
    assert.equal(end.game.quick, true);
    assert.equal(end.game.final.reason, 'estrella');
    assert.ok(!eventsOf(host).some((event) => event.t === 'justo'));
    // En algún momento se le ha ofrecido una estación con menos saltos que puntos tenía el dado.
    const offers = host.log.flat().filter((msg) => msg.game?.phase === 'destino').flatMap(({ game }) => game.now.options.map((o) => ({ n: game.now.n, steps: o.path.length, cell: specFor(game).cells[o.id] })));
    assert.ok(offers.some((o) => o.steps < o.n && o.cell.kind === 'station'));
    inspectAll(all);
  });
});
