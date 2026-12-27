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
const LOOPS = { izquierda: Array.from({ length: 15 }, (_, i) => 16 + i), derecha: Array.from({ length: 15 }, (_, i) => 1 + i) };
test('tren: da una vuelta entera a la vía encendida, por casillas unidas, y acaba en la estación de la que salió', () => {
  for (const lever of M.LEVERS) {
    const path = M.trainPath(lever), home = M.TRAIN_HOME[lever];
    assert.equal(path.at(-1), home);
    assert.deepEqual([...path].sort((a, b) => a - b), [0, ...LOOPS[lever]], 'pasa una vez por cada casilla de su lazo y por el cruce, y por ninguna más');
    for (const n of SIZES) {
      const { cells } = specOf('juguete', n);
      assert.equal(cells[home].kind, 'station', `con ${n} emblemas espera en una estación`);
      path.forEach((id, i) => assert.ok(cells[i ? path[i - 1] : home].next.includes(id)));
    }
  }
});
test('tren: lleva a la parada que cada uno tiene delante, y siempre le da tiempo dentro de la vuelta', () => {
  for (const n of SIZES) {
    const spec = specOf('juguete', n);
    for (const emblems of subsets(spec)) for (const lever of M.LEVERS) for (const c of spec.cells) {
      const all = emblems.length === n, isStop = (id) => spec.cells[id].kind === 'station' || (all && id === 23), to = M.trainStop(spec, P(c.id, emblems), lever), path = M.trainPath(lever);
      if (!path.includes(c.id) || isStop(c.id)) { assert.equal(to, null, `${n} emblemas, casilla ${c.id}: ahí se queda`); continue; }
      // en orden de paso, contando que sale de su estación: la primera parada después de su casilla
      assert.equal(to, path.slice(path.indexOf(c.id) + 1).find(isStop), `${n} emblemas, casilla ${c.id}`);
    }
  }
});
test('tren: los bordes, uno a uno', () => {
  const six = specOf('juguete', 6), four = specOf('juguete', 4), three = specOf('juguete', 3), all = six.packs.map((p) => p.id), to = (spec, cell, lever, emblems = []) => M.trainStop(spec, P(cell, emblems), lever);
  assert.deepEqual([to(six, 0, 'derecha'), to(six, 0, 'izquierda')], [2, 21], 'el cruce es de las dos vías');
  assert.equal(to(four, 7, 'derecha'), 10, 'justo detrás de una estación: a la siguiente');
  assert.equal(to(four, 15, 'derecha'), 6, 'pasada la última, por el cruce, a la primera de su mismo lazo');
  assert.equal(to(three, 7, 'derecha'), 6, 'con una sola estación en el lazo, casi una vuelta entera');
  assert.equal(to(six, 9, 'derecha', [stationOf(six, 10)]), 10, 'también si ya tiene ese emblema: no hay excepciones');
  for (const cell of [2, 6, 10]) assert.equal(to(six, cell, 'derecha'), null, 'quien ya está en una estación se queda');
  assert.equal(to(six, 9, 'izquierda'), null, 'la otra vía está apagada');
  assert.deepEqual([22, 23, 24, 31, 33, 34].map((cell) => to(six, cell, 'izquierda', all)), [23, null, 25, null, null, null], 'con todos, la puerta dorada es una parada; en la rampa y en la Gran Estrella no hay tren');
  assert.equal(to(six, 22, 'izquierda', all.slice(1)), 25, 'si aún le falta uno, la puerta no es una parada');
});
test('tren: el viaje no toca nada más, lleva juntos a los de la misma casilla y también a quien descansa', () => {
  const spec = specOf('juguete', 4), ps = frozen([P(8), P(8, ['p0'], { item: 'dados' }), P(20), P(10), P(9, [], { away: true }), P(9, [], { away: true, gone: true })]), r = M.moveTrain(spec, frozen({ lever: 'derecha' }), ps);
  assert.deepEqual(r, { path: M.trainPath('derecha'), moves: [{ player: 0, from: 8, to: 10 }, { player: 1, from: 8, to: 10 }, { player: 4, from: 9, to: 10 }] });
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
  assert.deepEqual(M.moveTrain(spec, { lever: 'derecha' }, [P(6), P(20)]).moves, [], 'puede no subir nadie');
});
test('tren: tiene billete solo quien ya ha jugado esta ronda o descansa; los demás aún se moverán', () => {
  const spec = specOf('juguete', 4), ps = [P(1), P(2), P(3), P(4, [], { away: true })], who = (played) => M.trainRides(spec, ps, 'derecha', played).map((m) => m.player);
  assert.deepEqual([0, 1, 2, 3].map(who), [[3], [0, 3], [0, 1, 3], [0, 1, 2, 3]]);
  assert.deepEqual(who(), [0, 1, 2, 3]);
});
test('palanca: la mueve quien pasa por el cruce o cae en él, y a cada lado dice a quién se llevaría de verdad', () => {
  assert.equal(M.setLever({ lever: 'derecha' }, 'arriba').lever, 'derecha');
  assert.equal(M.setLever({ lever: 'derecha' }, 'izquierda').lever, 'izquierda');
  const rnd = seeded(9);
  for (const n of SIZES) {
    const spec = specOf('juguete', n), sets = subsets(spec);
    assert.ok(R.reachable(spec, 14, 3, { emblems: [] }).some((o) => M.crossesSwitch(o.path))); assert.ok(!M.crossesSwitch([1, 2]));
    for (let k = 0; k < 400; k++) {
      const players = frozen(Array.from({ length: 2 + k % 5 }, () => P(Math.floor(rnd() * 31), sets[Math.floor(rnd() * sets.length)]))), turn = Math.floor(rnd() * players.length), cell = M.restsAt(spec, players[turn].cell);
      const sides = M.leverSides(spec, players, turn);
      assert.deepEqual(Object.keys(sides), [...M.LEVERS]);
      for (const lever of M.LEVERS) {
        const real = M.moveTrain(spec, { lever }, players.map((p, i) => (i === turn && cell !== null ? { ...p, cell } : p))).moves;      // si la ronda se acabara ahora
        assert.deepEqual(sides[lever], real.filter((m) => m.player <= turn && (m.player !== turn || cell !== null)));
      }
    }
  }
});
test('palanca: quien cae en un remolino cuenta desde su pareja, y con un cometa no se sabe dónde acabará', () => {
  const spec = specOf('juguete', 6), sides = (cell) => M.leverSides(spec, [P(cell)], 0);
  assert.deepEqual([8, 12, 9].map((cell) => M.restsAt(spec, cell)), [22, null, 9]);
  assert.deepEqual(sides(14), { izquierda: [{ player: 0, from: 24, to: 25 }], derecha: [] });
  assert.deepEqual(sides(12), { izquierda: [], derecha: [] });
});
test('a la ballena no sube quien descansa', () => assert.deepEqual(M.whaleStops(specOf('estelar', 3), P(0, [], { away: true })), []));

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
