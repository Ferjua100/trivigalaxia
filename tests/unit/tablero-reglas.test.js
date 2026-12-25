// Las reglas del tablero de «El Gran Viaje» (shared/tablero/): las mismas para el servidor y para las pantallas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as R from '../../shared/tablero/reglas.js';
import * as D from '../../shared/tablero/mapas/datos.js';
import * as E from '../../shared/tablero/eleccion-reglas.js';
import { SOLAR_STATIONS, whaleStops, orbitCarry, moveTrain } from '../../shared/tablero/mecanicas.js';
import { STATIONS_FOR } from '../../shared/tablero/mapas/solar-datos.js';

const root = new URL('../../', import.meta.url), SIZES = [3, 4, 6], MAPAS = D.MAPS.map((m) => m.id);
const packs = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Planeta P${i}` }));
const specOf = (mapa, n, vertical = false) => D.boardSpec(D.boardLayout({ mapa, planets: n, vertical }), packs(n));
const each = (fn) => { for (const mapa of MAPAS) for (const n of SIZES) for (const vertical of [false, true]) fn(specOf(mapa, n, vertical), { mapa, n, vertical }); };

test('la mudanza: lo que reexporta el arte es exactamente lo de shared/', async () => {
  for (const file of ['reglas', 'eleccion-reglas', 'mapas/datos', 'mapas/estelar-datos', 'mapas/solar-datos', 'mapas/juguete-datos']) {
    const here = await import(new URL(`shared/tablero/${file}.js`, root)), old = await import(new URL(`public/js/art/tablero/${file}.js`, root));
    assert.deepEqual(Object.keys(old), Object.keys(here), file);
    for (const key of Object.keys(here)) assert.equal(old[key], here[key], `${file}: ${key}`);
  }
});
test('las reglas son puras: solo importan otras de shared/tablero', () => {
  for (const dir of ['shared/tablero/', 'shared/tablero/mapas/']) for (const name of readdirSync(new URL(dir, root)).filter((x) => x.endsWith('.js'))) {
    const src = readFileSync(new URL(dir + name, root), 'utf8');
    for (const [, from] of src.matchAll(/^(?:import|export)\b[^;]*?\bfrom '([^']+)'/gm)) {
      const url = new URL(from, new URL(dir + name, root));
      assert.ok(url.pathname.startsWith(new URL('shared/', root).pathname), `${name} importa ${from}`);
    }
    assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), /\b(document|window|localStorage|process)\b/, name);
  }
});
test('los tres mapas cumplen el contrato con 3, 4 y 6 planetas, apaisados y de pie', () => {
  each((spec, o) => assert.deepEqual(R.checkSpec(spec), [], JSON.stringify(o)));
});
test('de pie y apaisado son las MISMAS casillas: cada pantalla dibuja la suya y el servidor solo manda números', () => {
  const what = (s) => s.cells.map((c) => [c.id, c.kind, c.pack?.id, c.next, c.through, c.mate, c.pair, c.arm]);
  for (const mapa of MAPAS) for (const n of SIZES) assert.deepEqual(what(specOf(mapa, n, true)), what(specOf(mapa, n)), `${mapa} ${n}`);
});
test('solar: siempre dos estaciones en la órbita que gira, y cada emblema una sola vez', () => {
  assert.deepEqual(STATIONS_FOR, { ...SOLAR_STATIONS });
  const at = { 3: [13, 22, 27], 4: [3, 13, 22, 27], 6: [3, 7, 13, 17, 22, 27] };
  for (const n of SIZES) for (const vertical of [false, true]) {
    const s = specOf('solar', n, vertical), ids = s.stations.map((x) => x.id);
    assert.deepEqual([...ids].sort((a, b) => a - b), at[n]);
    assert.equal(ids.filter((id) => id >= 20 && id <= 29).length, 2);
    assert.equal(new Set(s.stations.map((x) => x.pack.id)).size, n);
  }
});

test('mover: los destinos son casillas de verdad, sin volver atrás, y a la rampa solo se entra con todos los emblemas', () => {
  each((spec, { n }) => {
    const all = spec.packs.map((p) => p.id);
    for (const emblems of [[], all.slice(0, 1), all.slice(1), all]) for (const c of spec.cells) if (!c.star) for (let roll = 1; roll <= 6; roll++) {
      const opts = D.reachable(spec, c.id, roll, { emblems, stops: true });
      assert.deepEqual(D.reachable(spec, c.id, roll, { emblems }), opts.filter((o) => !o.stop), 'sin pedirlas no hay paradas: a la estación, con el número justo');
      assert.ok(opts.length >= 1 && opts.length <= R.MAX_OPTIONS, `${spec.mapa} ${n}: ${opts.length} destinos desde ${c.id} con un ${roll}`);
      assert.equal(new Set(opts.map((o) => o.id)).size, opts.length);
      for (const o of opts) {
        let prev = c.id;
        for (const id of o.path) { assert.ok(spec.cells[prev].next.includes(id)); prev = id; }
        assert.equal(prev, o.id);
        if (!o.stop && !spec.cells[o.id].star) assert.equal(o.path.length, roll);
        if (o.stop) { assert.ok(o.path.length < roll); assert.equal(spec.cells[o.id].kind, 'station'); }
        if (o.emblem) assert.ok(!emblems.includes(o.emblem) && spec.cells[o.id].pack.id === o.emblem);
        if (emblems.length < n && c.arm == null) assert.ok(o.path.every((id) => spec.cells[id].arm == null && !spec.cells[id].star));
      }
    }
  });
});
test('los números que clavan una estación: uno por estación que falta, con todos los que valen, y son los de verdad', () => {
  each((spec) => {
    for (const emblems of [[], ['p0'], spec.packs.map((p) => p.id)]) for (const c of spec.cells) if (!c.star && c.arm == null) {
      const lucky = R.luckyNumbers(spec, c.id, emblems), real = [1, 2, 3, 4, 5, 6].flatMap((n) => D.reachable(spec, c.id, n, { emblems }).filter((o) => o.emblem && o.id !== c.id).map((o) => `${n}:${o.id}`));
      assert.deepEqual(lucky.flatMap((x) => x.all.map((n) => `${n}:${x.id}`)).sort(), real.sort());
      for (const [i, x] of lucky.entries()) { assert.equal(x.n, x.all[0]); assert.ok(!emblems.includes(x.pack.id)); if (i) assert.ok(x.n >= lucky[i - 1].n); }
    }
  });
});
test('empezar el turno en una estación que falta: juega el emblema o tira, la fallara o le trajera la sorpresa', () => {
  for (const mapa of MAPAS) {
    const spec = specOf(mapa, 4);
    for (const c of spec.cells) {
      const me = { emblems: ['p0'] }, t = R.turnStart(spec, c.id, me);
      if (c.star) assert.deepEqual(t, { roll: false, retry: null, final: true });
      else { assert.equal(t.roll, true); assert.equal(t.final, false); assert.equal(t.retry?.id ?? null, c.kind === 'station' && c.pack.id !== 'p0' ? c.pack.id : null); }
    }
    assert.equal(R.turnStart(spec, spec.start, { emblems: [] }).retry, null, 'nadie empieza la partida con un emblema por jugar');
  }
  // las tres sorpresas pueden dejar a alguien en una estación que le falta sin haberla fallado
  const e = specOf('estelar', 3), s = specOf('solar', 3), j = specOf('juguete', 3), p = (cell) => ({ cell, emblems: [] });
  assert.ok(R.turnStart(e, whaleStops(e, p(0))[0], p(0)).retry);
  assert.ok(R.turnStart(s, orbitCarry(s, p(20), 3).to, p(20)).retry);
  assert.ok(R.turnStart(j, moveTrain(j, { at: 8, lever: 'izquierda' }, [p(9)]).moves[0].to, p(9)).retry);
});
test('caer: qué toca en cada clase de casilla', () => {
  each((spec) => {
    for (const c of spec.cells) {
      const none = R.landing(spec, c.id, { emblems: [] }), all = R.landing(spec, c.id, { emblems: spec.packs.map((p) => p.id) });
      assert.equal(all.emblem, null);
      if (c.star) assert.equal(none.ask, 'final');
      else if (c.kind === 'comet') assert.deepEqual([none.ask, none.again], [null, true]);
      else if (c.kind === 'worm') { assert.deepEqual([none.ask, none.jump], [null, c.mate]); assert.equal(spec.cells[c.mate].mate, c.id); }
      else if (c.kind === 'lumi') assert.equal(none.ask, 'choose');
      else { assert.equal(none.ask, 'pack'); assert.equal(none.pack.id, c.pack.id); assert.equal(none.emblem, c.kind === 'station' ? c.pack.id : null); }
    }
  });
});
test('la partida viaja y se guarda como números: con el mapa, los planetas y el JSON se rehace el mismo tablero', () => {
  for (const mapa of MAPAS) for (const n of SIZES) {
    const sent = JSON.parse(JSON.stringify({ mapa, packs: packs(n) }));
    assert.equal(JSON.stringify(D.boardSpec(D.boardLayout({ mapa: sent.mapa, planets: sent.packs.length }), sent.packs)), JSON.stringify(specOf(mapa, n)));
  }
});

test('elegir mapa: recuento, empates y sorteo', () => {
  const ids = MAPAS;
  assert.equal(E.resolveVote(ids, ['solar', 'solar', 'estelar'], () => 0).winner, 'solar');
  const tie = E.resolveVote(ids, ['solar', 'juguete'], () => 0.99);
  assert.equal(tie.drawn, true); assert.equal(tie.winner, 'juguete');
  assert.ok(ids.includes(E.resolveVote(ids, [], () => 0.5).winner));
  assert.equal(E.resolveChoice({ modo: 'fijo', mapa: 'solar' }, ids, () => 0).winner, 'solar');
  assert.ok(ids.includes(E.resolveChoice({ modo: 'sorteo' }, ids, () => 0.4).winner));
});
