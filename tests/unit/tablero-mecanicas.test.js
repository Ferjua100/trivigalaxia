// Las reglas de las sorpresas y los objetos (shared/tablero/mecanicas.js), comprobadas sobre los datos de verdad de los tres mapas.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../shared/tablero/mecanicas.js';
import * as R from '../../shared/tablero/reglas.js';
import * as D from '../../shared/tablero/mapas/datos.js';

const SIZES = [3, 4, 6];
const packs = (n) => R.tripPacks(Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Planeta P${i}` })));
const specOf = (mapa, n, vertical = false) => D.boardSpec(D.boardLayout({ mapa, planets: n, vertical }), packs(n));
const seeded = (a) => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const subsets = (spec) => Array.from({ length: 2 ** spec.packs.length }, (_, m) => spec.packs.filter((_, i) => m >> i & 1).map((p) => p.id));
const P = (cell, emblems = [], more) => ({ cell, emblems, ...more });
const frozen = (x) => { if (x && typeof x === 'object') { Object.freeze(x); Object.values(x).forEach(frozen); } return x; };
const stationOf = (spec, id) => spec.cells[id].kind === 'station' ? spec.cells[id].pack.id : null;

// ───── la partida ─────
test('la ballena y el minijuego no caen nunca en la misma ronda', () => {
  const spec = specOf('estelar', 3); let trip = M.startTrip({ mapa: 'estelar' }, seeded(1)); const seen = [];
  for (let round = 1; round <= 11; round++) seen.push(M.agenda(spec, { ...trip, round }, [P(0)]));
  assert.deepEqual(seen, [null, 'ballena', 'mini', null, 'ballena', 'mini', null, 'ballena', 'mini', null, 'ballena']);
});
test('«Solo el tablero» lo apaga todo; cada cosa se puede apagar por separado', () => {
  for (const mapa of ['estelar', 'solar', 'juguete']) {
    const spec = specOf(mapa, 3), off = M.startTrip({ mapa, extras: false }, seeded(1));
    assert.deepEqual(off, { round: 1, mechanic: null, minis: false });
    for (let round = 1; round < 20; round++) assert.equal(M.agenda(spec, { ...off, round }, [P(0)]), null);
  }
  assert.equal(M.startTrip({ mapa: 'juguete', minis: false }, seeded(1)).mechanic, 'tren');
  assert.equal(M.startTrip({ mapa: 'juguete', surprise: false }, seeded(1)).minis, true);
  assert.equal(M.startTrip({ mapa: 'otro' }, seeded(1)).mechanic, null);
});
test('no hay minijuego con alguien en el tramo final, salvo que se haya ido', () => {
  const spec = specOf('juguete', 3), trip = { ...M.startTrip({ mapa: 'juguete' }, seeded(1)), round: 6 };
  assert.equal(M.agenda(spec, trip, [P(5), P(32)]), null);
  assert.equal(M.agenda(spec, trip, [P(5), P(spec.star)]), null);
  assert.equal(M.agenda(spec, trip, [P(5), P(32, [], { away: true })]), 'mini');
});
test('ganan juntos todos los que llegan en la ronda; con el reloj, quienes más emblemas llevan', () => {
  const ps = [P(0, ['a', 'b']), P(0, ['a']), P(0, ['b', 'c']), P(0, ['a', 'b', 'c'], { away: true })];
  assert.deepEqual(M.winners(ps, []), []);
  assert.deepEqual(M.winners(ps, [2, 1]), [1, 2]);
  assert.deepEqual(M.winners(ps, [1], true), [1]);
  assert.deepEqual(M.winners(ps, [], true), [0, 2]);
  assert.deepEqual(M.winners([P(0, [], { away: true })], [], true), []);
});
test('dos preguntas por turno como mucho', () => assert.deepEqual([0, 1, 2, 3].map(M.triesLeft), [2, 1, 0, 0]));
test('la mesa acierta por mayoría y elige lo más votado; si empatan, acierta y gana lo propuesto antes', () => {
  assert.equal(M.tableRight([true, false, null]), true);
  assert.equal(M.tableRight([true, false, false]), false);
  assert.equal(M.tableRight([null, null]), false);
  assert.equal(M.tableChoice([7, 3, 3, 7]), 7);
  assert.equal(M.tableChoice([7, 3, null, 3]), 3);
  assert.equal(M.tableChoice([null]), null);
});

// ───── la ballena ─────
test('ballena: solo a estaciones que faltan; quien falla, no elige o elige mal se queda', () => {
  for (const n of SIZES) {
    const spec = specOf('estelar', n);
    for (const emblems of subsets(spec)) for (const c of spec.cells) {
      const p = P(c.id, emblems), stops = M.whaleStops(spec, p);
      assert.equal(stops.length, n - emblems.length);
      for (const to of stops) { assert.ok(!emblems.includes(stationOf(spec, to))); assert.equal(M.whaleRide(spec, p, true, to).to, to); assert.equal(M.whaleRide(spec, p, false, to).moved, false); }
      for (const bad of [null, undefined, -1, 999, spec.star, spec.start]) assert.equal(M.whaleRide(spec, p, true, bad).to, c.id);
    }
  }
});

// ───── la órbita ─────
test('órbita: los ocho giros cumplen el contrato del mapa, apaisado y de pie, y no se toca el original', () => {
  for (const n of SIZES) for (const vertical of [false, true]) {
    const base = specOf('solar', n, vertical), before = JSON.stringify(base);
    for (let g = 0; g < 8; g++) {
      const s = M.specAt(base, g);
      assert.deepEqual(R.checkSpec(s), [], `solar ${n} giro ${g}`);
      s.cells.forEach((c, i) => assert.deepEqual([c.x, c.y, c.r, c.next, c.through], [base.cells[i].x, base.cells[i].y, base.cells[i].r, base.cells[i].next, base.cells[i].through]));
    }
    assert.equal(JSON.stringify(base), before);
    assert.equal(JSON.stringify(M.specAt(base, 8)), before);
    assert.notEqual(JSON.stringify(M.specAt(base, 3).cells), JSON.stringify(base.cells));
  }
});
test('órbita: cada ficha sigue sobre su plataforma, se baja en lo que le falta y nada más se mueve', () => {
  for (const n of SIZES) {
    const base = specOf('solar', n);
    for (let g = 0; g < 8; g++) for (const spin of M.RULES.orbit.spins) {
      const now = M.specAt(base, g), next = M.specAt(base, g + spin);
      for (const emblems of subsets(base)) for (const c of now.cells) {
        const m = M.orbitCarry(now, P(c.id, emblems), spin), all = emblems.length === n;
        assert.equal(m.moved, m.to !== m.from); assert.equal(m.path.at(-1) ?? c.id, m.to);
        if (c.id < 20 || c.id > 29 || c.id === 22 || c.id === 27) { assert.equal(m.moved, false); continue; }
        if (all && c.id === 25) { assert.equal(m.to, 25); continue; }
        if (m.station) { assert.ok(!emblems.includes(stationOf(now, m.to))); continue; }
        if (all && m.to === 25) continue;                      // se ha bajado en la puerta
        const paint = ({ kind, pack, pair }) => [kind, pack?.id, pair];
        assert.deepEqual(paint(next.cells[m.to]), paint(now.cells[c.id]));
        for (const id of m.path) assert.ok(!stationOf(now, id) || emblems.includes(stationOf(now, id)), 'pasa de largo por una que le falta');
      }
    }
  }
});
test('órbita: siempre hay dos estaciones en el camino del giro; con el azar entra como parámetro', () => {
  for (const n of SIZES) assert.equal(specOf('solar', n).stations.filter((s) => s.id === 22 || s.id === 27).length, 2, 'falta el reparto nuevo (SOLAR_STATIONS)');
  const spec = specOf('solar', 4), t0 = frozen(M.startTrip({ mapa: 'solar' }, () => 0)), ps = frozen([P(20), P(5), P(24, ['p1'])]);
  const r = M.spinOrbit(spec, t0, ps, () => 0.999);
  assert.deepEqual(t0.orbit, { offset: 0, spin: 2 }); assert.deepEqual(r.trip.orbit, { offset: 2, spin: 4 });
  assert.deepEqual(r.moves.map((m) => m.to), [22, 5, 26]); assert.equal(r.moves[0].station, true);
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
});

// ───── el tren ─────
test('tren: va siempre por la vía, tres casillas o hasta la estación, y no deja a nadie donde ya tiene el emblema', () => {
  const rnd = seeded(7);
  for (const n of SIZES) {
    const spec = specOf('juguete', n), sets = subsets(spec), road = spec.cells.filter((c) => !c.star).map((c) => c.id);
    for (let k = 0; k < 20000; k++) {
      const train = { at: Math.floor(rnd() * 31), lever: M.LEVERS[Math.floor(rnd() * 2)] }, ps = Array.from({ length: 4 }, () => P(road[Math.floor(rnd() * road.length)], sets[Math.floor(rnd() * sets.length)]));
      const r = M.moveTrain(spec, frozen(train), frozen(ps));
      let prev = train.at; for (const id of r.path) { assert.ok(spec.cells[prev].next.includes(id) && id <= 30); prev = id; }
      assert.equal(r.train.at, prev);
      if (!r.moves.length) assert.equal(r.path.length, 3); else assert.equal(spec.cells[r.train.at].kind, 'station');
      for (const m of r.moves) { assert.equal(m.to, r.train.at); assert.ok(!ps[m.player].emblems.includes(stationOf(spec, m.to))); assert.notEqual(stationOf(spec, m.from) !== null, true); }
      for (const i of r.passed) assert.ok(!r.moves.some((m) => m.player === i));
      // nadie a quien le falte la próxima estación se queda en la vía por la que ha pasado
      ps.forEach((p, i) => { if ([train.at, ...r.path].includes(p.cell) && !stationOf(spec, p.cell) && !r.moves.some((m) => m.player === i)) { let q = p.cell, t = { at: q, lever: train.lever }; do { q = M.trainAhead(t, 1)[0]; t = { ...t, at: q }; } while (!stationOf(spec, q)); assert.ok(p.emblems.includes(stationOf(spec, q))); } });
    }
  }
});
test('tren: la palanca manda en el cruce y la mueve quien pasa por él', () => {
  assert.deepEqual(M.trainAhead({ at: 14, lever: 'izquierda' }), [15, 0, 16]);
  assert.deepEqual(M.trainAhead({ at: 14, lever: 'derecha' }), [15, 0, 1]);
  assert.deepEqual(M.trainAhead({ at: 30, lever: 'derecha' }), [0, 1, 2]);
  assert.equal(M.setLever({ at: 3, lever: 'derecha' }, 'arriba').lever, 'derecha');
  assert.equal(M.setLever({ at: 3, lever: 'derecha' }, 'izquierda').lever, 'izquierda');
  const spec = specOf('juguete', 4), opts = R.reachable(spec, 14, 3, { emblems: [] });
  assert.ok(opts.some((o) => M.crossesSwitch(o.path))); assert.ok(!M.crossesSwitch([1, 2]));
});
test('tren: la previsión acierta si nadie toca la palanca, y también si la tocan cuando dice que es segura', () => {
  const rnd = seeded(3);
  for (const n of SIZES) {
    const spec = specOf('juguete', n), sets = subsets(spec);
    for (let k = 0; k < 4000; k++) {
      const start = { at: Math.floor(rnd() * 31), lever: M.LEVERS[Math.floor(rnd() * 2)] }, p = P(Math.floor(rnd() * 31), sets[Math.floor(rnd() * sets.length)]), f = M.trainForecast(spec, start, p, 4);
      for (const touch of [false, true]) {
        let t = start, got = null;
        for (let i = 0; i < 4 && got == null; i++) { if (i === 1 && touch) t = M.setLever(t, M.LEVERS[Math.floor(rnd() * 2)]); const r = M.moveTrain(spec, t, [p]); t = r.train; got = r.moves[0]?.to ?? null; }
        if (!touch || f.sure) assert.equal(got, f.station);
      }
    }
  }
});
test('palanca: a cada lado dice a quién se lleva de verdad el tren si nadie la mueve ni nadie se mueve', () => {
  const rnd = seeded(9);
  let different = 0;
  for (const n of SIZES) {
    const spec = specOf('juguete', n), sets = subsets(spec);
    for (let k = 0; k < 400; k++) {
      const players = frozen(Array.from({ length: 2 + k % 5 }, () => P(Math.floor(rnd() * 31), sets[Math.floor(rnd() * sets.length)]))), turn = Math.floor(rnd() * players.length);
      const trip = frozen({ round: 2, train: { at: Math.floor(rnd() * 31), lever: M.LEVERS[k % 2] } }), sides = M.leverSides(spec, trip, players, turn);
      assert.deepEqual(Object.keys(sides).sort(), [...M.LEVERS].sort());
      for (const lever of M.LEVERS) {
        // a mano: tras el turno `turn` y los que faltan hasta que vuelva a jugar; a quien ya le ha tocado no se le cuenta, porque se habrá movido
        let train = { ...trip.train, lever }, now = players.map((p) => ({ ...p }));
        const taken = [];
        for (let k2 = 0; k2 < players.length; k2++) {
          if (k2) now[(turn + k2) % players.length] = { ...now[(turn + k2) % players.length], away: true };
          const ride = M.moveTrain(spec, train, now);
          train = ride.train;
          for (const { player, to } of ride.moves) { taken.push({ player, to }); now[player] = { ...now[player], cell: to }; }
        }
        assert.deepEqual(sides[lever], taken);
        for (const { player, to } of taken) assert.ok(!players[player].emblems.includes(stationOf(spec, to)), 'solo a estaciones que le faltan');
      }
      if (JSON.stringify(sides.izquierda) !== JSON.stringify(sides.derecha)) different += 1;
    }
    const alone = [P(5), P(20)], trip = { round: 1, train: { at: 0, lever: 'derecha' } };
    assert.deepEqual(M.leverSides(spec, trip, alone, 1, { last: true }), { izquierda: [], derecha: [] }, 'en la primera ronda no sale, y si es la última no hay más');
  }
  assert.ok(different > 100 && different < 1100, 'a veces cambia y a veces da igual');
});
test('quien se ha ido no sube ni a la ballena ni al tren', () => {
  const e = specOf('estelar', 3), j = specOf('juguete', 3);
  assert.deepEqual(M.whaleStops(e, P(0, [], { away: true })), []);
  assert.deepEqual(M.moveTrain(j, { at: 8, lever: 'izquierda' }, [P(9, [], { away: true })]).moves, []);
  assert.equal(M.moveTrain(j, { at: 8, lever: 'izquierda' }, [P(9)]).moves.length, 1);
});

// ───── los objetos ─────
test('objetos: quien supera el minijuego elige entre dos, sin repetir y con el que ya tenía delante; quien no, ninguno', () => {
  const rnd = seeded(5), ids = Object.keys(M.ITEMS), count = {};
  for (let k = 0; k < 24000; k++) {
    for (const have of [null, ...ids]) {
      const L = M.dealItems({ well: true, have }, rnd);
      assert.equal(L.length, have ? 3 : 2); assert.equal(new Set(L).size, L.length); assert.ok(L.every((x) => ids.includes(x)));
      if (have) assert.equal(L[0], have); else count[L[0]] = (count[L[0]] ?? 0) + 1;
    }
  }
  for (const have of [null, ...ids]) for (const well of [false, undefined]) assert.deepEqual(M.dealItems({ well, have }, rnd), [], `${well}, con ${have}`);
  for (const id of ids) assert.ok(Math.abs(count[id] / 24000 - M.ITEMS[id].weight / 12) < 0.02);
  for (const r of [0, 0.999999]) assert.equal(M.dealItems({ well: true }, () => r).length, 2);
});
test('objetos: con cualquier número salen de 1 a 6 destinos, y nunca hay un 0 ni un 7', () => {
  assert.deepEqual(M.itemNumbers('dados', 4, 2), [4, 2]); assert.deepEqual(M.itemNumbers('dados', 4, 4), [4]);
  assert.deepEqual(M.itemNumbers('empujon', 6), [5]); assert.deepEqual(M.itemNumbers('empujon', 1), [2]); assert.deepEqual(M.itemNumbers('empujon', 3), [2, 4]);
  assert.deepEqual(M.itemNumbers('carta'), [1, 2, 3, 4, 5, 6]); assert.deepEqual(M.itemNumbers('nada', 3), []);
  for (const mapa of ['estelar', 'solar', 'juguete']) { const spec = specOf(mapa, 6); for (const c of spec.cells) if (!c.star && c.arm == null) for (const n of M.itemNumbers('carta')) { const L = R.reachable(spec, c.id, n, { emblems: [] }); assert.ok(L.length >= 1 && L.length <= R.MAX_OPTIONS); } }
});
