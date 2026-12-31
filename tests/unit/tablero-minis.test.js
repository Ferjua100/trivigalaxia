// «El Gran Viaje» en línea: las reglas de los seis minijuegos (server/realtime/board-lib/minis/), con preguntas de mentira.
// El contenido de verdad se mira en tablero-minis-contenido.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MINI, MINIS } from '../../shared/tablero/online.js';
import { dealItems } from '../../shared/tablero/mecanicas.js';
import { createRng } from '../../server/lib/rng.js';
import { fits } from '../../server/realtime/board-lib/minis/filtros.js';
import { GAMES, gameOf, miniOrder, preloadOf } from '../../server/realtime/board-lib/minis/index.js';

const IDS = Object.keys(MINIS);
const range = (n) => Array.from({ length: n }, (_, i) => i);
/** Una pregunta de mentira de cada tipo. La buena no está siempre en el mismo sitio. */
const MAKE = {
  cielo: (id, d, i) => ({ id, d, t: 'truefalse', q: `Frase número ${i}.`, a: i % 2 === 0, x: 'SECRETO de la frase.' }),
  motor: (id, d) => ({ id, d, t: 'write', q: '¿Quién maúlla?', kind: 'text', a: 'gatito', ok: ['gato'], x: 'SECRETO del gatito.' }),
  fila: (id, d) => ({ id, d, t: 'order', q: 'De menor a mayor', o: ['1', '2', '3', '4', '5'].slice(0, d === 1 ? 4 : 5), x: 'SECRETO de la fila.' }),
  luces: (id, d) => ({ id, d, t: 'multiple', q: '¿Quién ladra?', o: ['Perro', 'Gato', 'Pez', 'Pato'], a: 0, x: 'SECRETO de la luz.' }),
  estrellas: (id, d) => ({ id, d, t: 'match', q: 'Une', l: ['A', 'B', 'C', 'Dd'], r: ['a', 'b', 'c', 'dd'], x: 'SECRETO de la estrella.' }),
  caza: (id, d) => ({ id, d, t: 'multiple', q: '¿Quién ladra?', o: ['Perro', 'Gato', 'Pez', 'Pato'], oi: ['p', 'g', 'z', 't'], a: 0, x: 'SECRETO del cometa.' }),
};
/** Material de mentira: `stock` preguntas de cada nivel y clase. */
function fake({ stock = 40, seed = 1, make = MAKE } = {}) {
  const rng = createRng(seed), asked = [];
  return {
    asked, rnd: () => rng(),
    pick: ({ mode, difficulty, count }) => (mode === 'cazaTexto' ? [] : range(stock).map((i) => make[mode](`p-${difficulty}-${i}`, difficulty, i)).filter((q) => !asked.includes(q.id)).slice(0, count)),
    serve(q) {
      asked.push(q.id);
      const base = { id: q.id, packId: 'p', d: q.d, t: q.t, q: q.q, image: null };
      if (q.t === 'truefalse') return { question: base, key: { correct: q.a, order: null } };
      if (q.t === 'write') return { question: { ...base, kind: q.kind }, key: { correct: q.a, order: null } };
      if (q.t === 'match') {
        const left = rng.shuffle(range(q.l.length)), right = rng.shuffle(range(q.r.length));
        return { question: { ...base, left: left.map((i) => ({ text: q.l[i], image: null })), right: right.map((i) => ({ text: q.r[i], image: null })) }, key: { correct: left.map((i) => right.indexOf(i)) } };
      }
      const order = rng.shuffle(range(q.o.length));
      if (q.t === 'order') return { question: { ...base, items: order.map((i) => ({ text: q.o[i], image: { src: `/img/${q.o[i]}.svg` } })) }, key: { correct: range(q.o.length).map((i) => order.indexOf(i)) } };
      return { question: { ...base, options: order.map((i) => q.o[i]), optionImages: q.oi ? order.map((i) => ({ src: `/img/${q.oi[i]}.svg` })) : null }, key: { correct: order.indexOf(q.a) } };
    },
    reveal: (q, key) => ({ correctAnswer: key.correct, explanation: q.x }),
  };
}
const people = (...levels) => levels.map((difficulty, i) => ({ id: `p${i + 1}`, difficulty, forgiven: false }));
/** Empieza un minijuego y da atajos para jugarlo. El estado pasa por JSON en cada paso, como al guardarse. */
function start(id, players, options = {}) {
  const game = GAMES[id], material = options.material ?? fake(options);
  let state = game.create(material, players), part = 0, ms = 0;
  assert.ok(state, `${id}: se puede jugar`);
  const pids = players.map((p) => p.id), at = () => ({ part, ms, active: run.active });
  const save = () => { const copy = JSON.parse(JSON.stringify(state)); assert.deepEqual(copy, state, `${id}: el estado sobrevive a JSON`); state = copy; };
  const run = {
    pids, active: undefined, material, get state() { return state; },
    wait(more) { ms += more; return run; },
    part(i) { part = i; ms = 0; game.enterPart(state, i); save(); return run; },
    play(pid, move) { save(); const result = game.play(state, pid, move, at()); save(); return result.changed; },
    tick() { const result = game.tick(state, at()); save(); return result.changed; },
    see: (pid) => game.view(state, pid, at()), own: (pid) => game.view(state, pid, at()).own,
    done: (pid) => game.finished(state, pid), forget: (pid) => game.forget?.(state, pid),
    judge: (active = pids) => game.judge(state, active), solution: (pid) => game.solution(state, pid),
  };
  game.enterPart(state, 0);
  return run;
}
/** Lo que hay que hacer para bordarlo, mirando el estado por dentro. */
const PERFECT = {
  cielo(run) { for (const pid of run.pids) while (!run.done(pid)) run.play(pid, { card: run.own(pid).card, answer: run.state.who[pid].cards[run.own(pid).card].right }); },
  motor(run) { for (const pid of run.pids) while (!run.done(pid)) run.play(pid, { card: run.own(pid).card, answer: 'gatito' }); },
  fila(run) {
    run.state.groups.forEach((g, i) => { g.right.forEach((card, slot) => assert.equal(run.play(g.owner[card], { do: 'put', card, slot }), 'group', `grupo ${i}`)); for (const pid of g.members) run.play(pid, { do: 'ready' }); });
  },
  luces(run) {
    run.state.parts.forEach((_, i) => { run.part(i); for (const pid of run.pids) for (const light of range(4)) if (!run.done(pid) && light !== run.state.who[pid].rounds[run.own(pid).round].right) run.play(pid, { do: 'off', i: light }); });
  },
  estrellas(run) { run.part(1); for (const pid of run.pids) run.state.who[pid].right.forEach((r, l) => run.play(pid, { l, r })); },
  caza(run) { for (const i of [0, 1]) { run.part(i).wait(14_900); for (const pid of run.pids) run.play(pid, { i: run.state.who[pid].rounds[i].right }); } },
};
/** Jugadas con forma, de todas las clases. */
const MOVES = { cielo: { card: 0, answer: true }, motor: { card: 0, answer: 'gatito' }, fila: { do: 'ask', slot: 0 }, luces: { do: 'stop' }, estrellas: { l: 0, r: 0 }, caza: { i: 0 } };

test('los seis, de 2 a 6 personas y con niveles mezclados: se pueden ganar, y bordarlo es ganarlo', () => {
  for (const id of IDS) for (const levels of [[1, 1], [2, 2], [1, 3], [1, 2, 3], [1, 1, 2, 3], [1, 1, 2, 2, 3], [3, 3, 3, 3, 3, 3], [1, 1, 1, 2, 3, 3]]) for (const seed of [1, 2, 3]) {
    const run = start(id, people(...levels), { seed });
    PERFECT[id](run);
    for (const pid of run.pids) assert.equal(run.done(pid), true, `${id} ${levels}: ${pid} ha terminado`);
    const { well, touched } = run.judge();
    assert.deepEqual(well, Object.fromEntries(run.pids.map((pid) => [pid, true])), `${id} ${levels}`);
    assert.deepEqual([...touched].sort(), run.pids);
    for (const pid of run.pids) for (const one of run.solution(pid)) { assert.match(one.reveal.explanation, /SECRETO/); assert.ok('mine' in one && one.question.q); }
  }
});

test('sin tocar nada: no gana nadie, `touched` está vacío y la solución se puede enseñar', () => {
  for (const id of IDS) {
    const run = start(id, people(1, 2, 3));
    run.state.parts.forEach((_, i) => run.part(i));
    const { well, touched } = run.judge();
    assert.deepEqual([Object.values(well), touched], [[false, false, false], []], id);
    for (const pid of run.pids) assert.ok(run.solution(pid).every((one) => one.mine === null || (Array.isArray(one.mine) && one.mine.every((x) => x === null))) || id === 'luces', id);
  }
});

test('lo que devuelven encaja con el reparto de objetos: bien, dos para elegir; si no, ninguno', () => {
  const run = start('luces', people(2, 2));
  for (const i of [0, 1]) { run.part(i); for (const light of range(4)) if (light !== run.state.who.p1.rounds[i].right) run.play('p1', { do: 'off', i: light }); }
  run.play('p2', { do: 'stop' });
  const { well } = run.judge(), rnd = createRng(3), given = Object.fromEntries(run.pids.map((pid) => [pid, dealItems({ well: well[pid] }, rnd)]));
  assert.deepEqual(well, { p1: true, p2: false });
  assert.deepEqual([given.p1.length, given.p2.length], [2, 0]);
});

test('sin preguntas bastantes para alguien, null, y no se ha gastado ninguna; a la siguiente se puede jugar otro', () => {
  const only = (level) => { const material = fake(), { pick } = material; material.pick = (o) => (o.difficulty === level ? [] : pick(o)); return material; };
  for (const id of IDS) for (const levels of [[1, 1], [2, 3], [1, 2, 3]]) {
    const material = only(levels[0]);
    assert.equal(GAMES[id].create(material, people(...levels)), null, `${id} ${levels}`);
    if (id !== 'motor') assert.deepEqual(material.asked, [], id); // en motor se reparte primero Fácil y luego los demás
  }
  assert.equal(GAMES.fila.create(fake({ make: { fila: (qid, d) => ({ ...MAKE.fila(qid, d), o: ['1', '2', '3'] }) } }), people(2, 2, 2, 2)), null, 'cuatro personas y tres tarjetas');
});

test('pocas preguntas: se repiten entre personas, nunca a la misma', () => {
  for (const id of ['cielo', 'motor', 'luces', 'caza']) {
    const run = start(id, people(2, 2, 2, 2), { stock: 2 });
    for (const pid of run.pids) { const ids = run.solution(pid).map((one) => one.question.id); assert.equal(ids.length, 2, id); assert.equal(new Set(ids).size, 2, id); }
  }
  const run = start('luces', people(2, 2, 2));
  const ids = run.pids.flatMap((pid) => run.solution(pid).map((one) => one.question.id));
  assert.equal(new Set(ids).size, 6, 'habiendo bastantes, todas distintas');
});

test('jugadas sin forma: error, y el estado no cambia; de quien no juega o fuera de sitio: nada', () => {
  const bad = [undefined, null, 7, 'x', [], {}, { card: 0 }, { card: '0', answer: true }, { card: 0, answer: 1 }, { card: -0.5, answer: 'a' }, { do: 'off' }, { do: 'off', i: 4 }, { do: 'off', i: '1' }, { do: 'put', card: 9, slot: 0 }, { do: 'put', card: 0 },
    { do: 'take', card: -1 }, { do: 'ask', slot: 5.5 }, { do: '__proto__' }, { l: 0 }, { l: 0, r: 9 }, { l: '0', r: 0 }, { i: 4 }, { i: null }, { i: NaN }];
  for (const id of IDS) {
    const run = start(id, people(2, 2));
    run.part(id === 'estrellas' ? 1 : 0).wait(14_000);
    const before = JSON.stringify(run.state);
    let refused = 0;
    for (const move of bad) {
      try { run.play('p1', move); } catch (error) { assert.equal(error.code, 'validation', `${id} ${JSON.stringify(move)}: ${error.stack}`); refused += 1; assert.equal(JSON.stringify(run.state), before); }
    }
    assert.ok(refused >= 15, `${id}: ${refused}`);
    assert.equal(run.play('p9', MOVES[id]), null, `${id}: quien no juega`);
  }
  assert.throws(() => start('motor', people(2, 2)).play('p1', { card: 0, answer: 'a'.repeat(41) }), { code: 'validation' });
});

test('quien descansa ve lo de todos y nada más', () => {
  for (const id of IDS) { const run = start(id, people(2, 2)), { own, shared } = run.see('p9'); assert.equal(own, null); assert.deepEqual(shared, run.see('p1').shared); }
  assert.deepEqual(preloadOf(start('caza', people(2, 2)).state, 'p9'), []);
});

// ───────────────────────── no filtrar soluciones ─────────────────────────

test('lo que ve cada uno no depende de la solución: cambiándola por dentro, la vista es la misma', () => {
  const swap = { cielo: (c) => { c.right = !c.right; }, luces: (r) => { r.right = (r.right + 1) % 4; }, caza: (r) => { r.right = (r.right + 1) % 4; } };
  for (const id of IDS) {
    const run = start(id, people(1, 2, 3)), { state } = run;
    const all = () => JSON.stringify([...run.pids.map((pid) => [run.see(pid), preloadOf(run.state, pid)])]);
    for (const part of range(state.parts.length)) {
      run.part(part);
      const before = all();
      assert.doesNotMatch(before, /SECRETO|correctAnswer":[^n]|"right":(?:\d|\[\d)|reveal|owner/, id);
      for (const me of Object.values(run.state.who)) {
        for (const one of me.cards ?? me.rounds ?? []) { swap[id]?.(one); if (one.asks) Object.assign(one.asks, { a: 'otra', ok: [] }); one.reveal = null; }
        if (id === 'estrellas') { me.right.reverse(); me.reveal = null; }
      }
      for (const g of run.state.groups ?? []) { g.right.reverse(); g.reveal = null; }
      assert.equal(all(), before, `${id}, tramo ${part}`);
    }
  }
});

test('la pregunta siguiente no viaja hasta que toca, ni lo de otra persona', () => {
  for (const id of ['cielo', 'motor', 'luces', 'caza']) {
    const run = start(id, people(2, 2)), ids = (pid) => run.solution(pid).map((one) => one.question.id);
    const seen = JSON.stringify(run.see('p1'));
    assert.ok(seen.includes(`"${ids('p1')[0]}"`), id);
    for (const other of [ids('p1')[1], ...ids('p2')]) assert.ok(!seen.includes(`"${other}"`), `${id}: ${other}`);
  }
});

test('«Todos en fila» no dice el nivel de nadie: ni la dificultad ni el id de la pregunta', () => {
  const run = start('fila', people(1, 3));
  assert.doesNotMatch(JSON.stringify(run.see('p2')), /"d":|"id":|qid/);
  assert.doesNotMatch(JSON.stringify(run.solution('p2')), /"d":/);
  assert.ok(run.solution('p2')[0].question.id, 'el motor lo necesita para marcarla como vista');
});

test('los dibujos de antes van por orden alfabético y sin repetir', () => {
  const run = start('caza', people(2, 2));
  assert.deepEqual(preloadOf(run.state, 'p1'), ['/img/g.svg', '/img/p.svg', '/img/t.svg', '/img/z.svg']);
});

// ───────────────────────── uno por uno ─────────────────────────

test('Encender el cielo: de 2 a 5 frases que caben en el tiempo; la luz es la media y quien no toca cuenta la mitad', () => {
  const long = { cielo: (id, d, i) => ({ ...MAKE.cielo(id, d, i), q: 'x'.repeat(33) }) }; // 9,4 s en Fácil
  assert.equal(start('cielo', people(1, 1), { make: long }).own('p1').total, 2);
  assert.equal(start('cielo', people(3, 3)).own('p1').total, 5);
  const run = start('cielo', people(3, 3, 3)), good = (pid) => run.state.who[pid].cards[run.own(pid).card].right;
  assert.equal(run.play('p1', { card: 0, answer: good('p1') }), 'all');
  assert.equal(run.play('p1', { card: 0, answer: true }), null, 'la misma otra vez');
  assert.equal(run.play('p1', { card: 3, answer: true }), null, 'una que no toca');
  assert.deepEqual(run.own('p1').last, { card: 0, answer: run.solution('p1')[0].mine, correct: true, correctAnswer: run.solution('p1')[0].mine });
  assert.equal(run.see('p2').shared.light, 0.067, 'un acierto de cinco, entre tres');
  assert.equal(run.see('p2').own.last, null);
  while (!run.done('p1')) run.play('p1', { card: run.own('p1').card, answer: good('p1') });
  while (!run.done('p2')) run.play('p2', { card: run.own('p2').card, answer: good('p2') });
  assert.equal(run.see('p3').shared.light, 0.667);
  assert.deepEqual(run.judge(['p1', 'p2', 'p3']).well, { p1: true, p2: true, p3: true }, '(1 + 1 + 0,5) / 3 = 0,83');
  assert.equal(run.see('p3').shared.light, 0.833);
  // Dos personas: una lo borda y la otra falla todo → 0,5: no llega. Si la otra no está, no cuenta.
  const two = start('cielo', people(3, 3));
  while (!two.done('p1')) two.play('p1', { card: two.own('p1').card, answer: two.state.who.p1.cards[two.own('p1').card].right });
  while (!two.done('p2')) two.play('p2', { card: two.own('p2').card, answer: !two.state.who.p2.cards[two.own('p2').card].right });
  assert.equal(GAMES.cielo.judge(JSON.parse(JSON.stringify(two.state)), ['p1', 'p2']).well.p1, false);
  assert.equal(GAMES.cielo.judge(JSON.parse(JSON.stringify(two.state)), ['p1']).well.p1, true);
  two.active = ['p1'];
  assert.equal(two.see('p1').shared.light, 1);
});

test('A todo motor: con una letra mal se corrige una vez; se admiten las otras respuestas; en blanco no gasta', () => {
  const run = start('motor', people(2, 2, 1));
  assert.deepEqual([run.own('p1').total, run.own('p3').total], [2, 1]);
  assert.deepEqual(run.see('p1').shared, { light: 0, goal: 0.6, engines: 0, of: 5 });
  assert.equal(run.play('p1', { card: 0, answer: '   ' }), null);
  assert.equal(run.play('p1', { card: 0, answer: 'gatibo' }), 'own');
  assert.deepEqual([run.own('p1').near, run.own('p1').card, run.own('p1').last], [true, 0, null]);
  assert.equal(run.play('p1', { card: 0, answer: 'gatibo' }), 'own', 'la segunda vez ya cuenta');
  assert.deepEqual([run.own('p1').near, run.own('p1').last], [false, { card: 0, answer: 'gatibo', correct: false, correctAnswer: 'gatito' }]);
  assert.equal(run.play('p1', { card: 1, answer: ' El  GATO ' }), 'all', 'sin mayúsculas, con artículo y la otra forma');
  assert.equal(run.play('p3', { card: 0, answer: 'gatíto' }), 'all');
  assert.deepEqual(run.see('p2').shared, { light: 0.5, goal: 0.6, engines: 2, of: 5 });
  assert.equal(run.judge().well.p1, false, 'quien no toca cuenta cero');
  assert.equal(run.judge(['p1', 'p3']).well.p1, true, '(0,5 + 1) / 2');
  assert.deepEqual(run.solution('p1').map((one) => one.mine), ['gatibo', 'El GATO']);
});

test('Luces falsas: apagar la buena anula esa ronda; plantarse la guarda; 3 de 6', () => {
  const run = start('luces', people(2, 2, 2)), right = (pid, i) => run.state.who[pid].rounds[i].right, wrong = (pid, i) => range(4).filter((x) => x !== right(pid, i));
  assert.deepEqual(run.state.parts.map((p) => p.ms), [18_000, 18_000]);
  const [a, b, c] = wrong('p1', 0);
  assert.equal(run.play('p1', { do: 'off', i: a }), 'own');
  assert.equal(run.play('p1', { do: 'off', i: a }), null, 'ya apagada');
  run.play('p1', { do: 'off', i: b }); run.play('p1', { do: 'off', i: c });
  assert.equal(run.done('p1'), true, 'con las tres apagadas no queda nada que hacer');
  run.play('p2', { do: 'off', i: wrong('p2', 0)[0] }); run.play('p2', { do: 'off', i: right('p2', 0) });
  assert.deepEqual([run.own('p2').good, run.own('p2').done], [right('p2', 0), true]);
  run.play('p3', { do: 'off', i: wrong('p3', 0)[0] }); run.play('p3', { do: 'stop' });
  assert.equal(run.play('p3', { do: 'off', i: wrong('p3', 0)[1] }), null, 'ya se ha plantado');
  run.part(1);
  assert.deepEqual([run.own('p1').kept, run.own('p2').kept, run.own('p3').kept], [[3], [0], [1]]);
  run.play('p1', { do: 'off', i: right('p1', 1) });
  for (const light of wrong('p2', 1).slice(0, 2)) run.play('p2', { do: 'off', i: light });
  for (const light of wrong('p3', 1).slice(0, 2)) run.play('p3', { do: 'off', i: light });
  assert.deepEqual(run.judge().well, { p1: true, p2: false, p3: true }, '3+0, 0+2 y 1+2');
  assert.deepEqual(run.solution('p2')[0].mine, [wrong('p2', 0)[0], right('p2', 0)]);
});

test('Luces falsas en Fácil: una ronda larga, 2 de 3, y se perdona la buena una vez en la partida', () => {
  const run = start('luces', people(1, 1).map((p, i) => ({ ...p, forgiven: i === 1 }))), right = (pid) => run.state.who[pid].rounds[0].right;
  assert.deepEqual(run.state.parts, [{ id: 'jugar', ms: MINIS.luces.easyMs }], 'todos en Fácil: un solo reloj');
  run.play('p1', { do: 'off', i: right('p1') });
  assert.deepEqual([run.own('p1').forgiven, run.own('p1').good, run.own('p1').done], [right('p1'), null, false]);
  assert.equal(run.play('p1', { do: 'off', i: right('p1') }), null, 'esa ya se sabe que es la buena');
  run.play('p2', { do: 'off', i: right('p2') });
  assert.deepEqual([run.own('p2').forgiven, run.own('p2').done], [null, true], 'ya había gastado su perdón');
  for (const light of range(4).filter((x) => x !== right('p1')).slice(0, 2)) run.play('p1', { do: 'off', i: light });
  assert.deepEqual(run.judge(), { well: { p1: true, p2: false }, touched: ['p1', 'p2'], forgiven: ['p1'] });
  // Con mayores en la mesa, la ronda de Fácil sigue siendo una y dura los dos tramos.
  const mixed = start('luces', people(1, 3));
  mixed.play('p1', { do: 'off', i: range(4).find((x) => x !== mixed.state.who.p1.rounds[0].right) });
  const before = mixed.own('p1');
  mixed.part(1);
  assert.deepEqual(mixed.own('p1'), before);
  assert.deepEqual([mixed.own('p1').rounds, mixed.own('p3')?.rounds ?? mixed.own('p2').rounds], [1, 2]);
});

test('Estrellas dormidas: mirando no se puede tocar; 3 parejas en Fácil; un fallo como mucho; a los cinco, se acaba', () => {
  const run = start('estrellas', people(1, 2)), wrongFor = (pid, l) => range(run.state.who[pid].right.length).find((r) => r !== run.state.who[pid].right[l] && !run.own(pid).pairs.some((pair) => pair[1] === r));
  assert.deepEqual(run.state.parts.map((p) => p.id), ['mirar', 'jugar']);
  assert.ok(run.state.parts[0].ms >= 12_000 && run.state.parts[0].ms <= 14_000, 'tres segundos por pareja: manda quien tiene cuatro');
  assert.equal(run.play('p1', { l: 0, r: 0 }), null);
  assert.deepEqual([run.own('p1').left.length, run.own('p2').left.length, run.own('p1').done], [3, 4, false]);
  assert.ok(!run.own('p1').left.some((card) => card.text === 'Dd'), 'se quita la pareja que más hay que leer');
  run.part(1);
  run.play('p1', { l: 0, r: wrongFor('p1', 0) });
  assert.deepEqual([run.own('p1').misses, run.own('p1').last.ok], [1, false]);
  run.state.who.p1.right.forEach((r, l) => run.play('p1', { l, r }));
  assert.equal(run.play('p1', { l: 0, r: 0 }), null);
  for (let i = 0; i < 6; i++) run.play('p2', { l: 0, r: wrongFor('p2', 0) });
  assert.deepEqual([run.own('p2').misses, run.own('p2').done, run.play('p2', { l: 0, r: run.state.who.p2.right[0] })], [5, true, null]);
  assert.deepEqual(run.judge().well, { p1: true, p2: false });
  assert.deepEqual(run.solution('p2')[0].mine, [null, null, null, null]);
});

test('Caza el cometa: nada antes de que salga; 2 puntos, 1 o ninguno; 3 de 4', () => {
  const run = start('caza', people(2, 2, 2)), round = (pid, i = run.state.part) => run.state.who[pid].rounds[i], wrong = (pid) => range(4).filter((x) => x !== round(pid).right);
  assert.equal(run.play('p1', { i: 0 }), null, 'aún no ha salido ninguno');
  run.wait(round('p1').firstMs);
  assert.equal(run.play('p1', { i: 3 }), null, 'el cuarto aún no ha salido');
  assert.equal(run.play('p1', { i: 0 }), 'own');
  run.wait(3 * round('p1').everyMs);
  if (round('p1').caught === null) run.play('p1', { i: round('p1').right });
  const [a, b, c] = wrong('p2');
  run.play('p2', { i: a });
  assert.deepEqual([run.own('p2').tries, run.own('p2').missed, run.play('p2', { i: a })], [1, [a], null]);
  run.play('p2', { i: b });
  assert.deepEqual([run.own('p2').tries, run.own('p2').done, run.play('p2', { i: c })], [0, true, null]);
  run.play('p3', { i: wrong('p3')[0] }); run.play('p3', { i: round('p3').right });
  assert.equal(run.own('p3').points, 1);
  run.part(1).wait(14_000);
  for (const pid of run.pids) run.play(pid, { i: round(pid).right });
  assert.deepEqual([run.own('p2').points, run.own('p3').points], [2, 3]);
  assert.deepEqual([run.judge().well.p2, run.judge().well.p3], [false, true]);
  assert.equal(run.solution('p2')[0].mine, b, 'el último que ha tocado');
  assert.equal(run.solution('p3')[0].mine, run.solution('p3')[0].reveal.correctAnswer);
  for (const difficulty of [1, 2, 3]) for (const letters of [8, 40, 150]) {
    const { firstMs, everyMs } = start('caza', people(difficulty, difficulty), { make: { caza: (id, d) => ({ ...MAKE.caza(id, d), q: 'x'.repeat(letters) }) } }).own('p1');
    assert.ok(firstMs + 3 * everyMs <= MINIS.caza.playMs - 2_500, 'el último sale con tiempo de tocarlo');
  }
});

// ───────────────────────── Todos en fila ─────────────────────────

const group = (run, i = 0) => run.state.groups[i];
const cardsOf = (run, pid) => { const g = group(run, run.state.who[pid].group); return range(g.right.length).filter((card) => g.owner[card] === pid); };
/** Coloca cada tarjeta en `slots` (hueco → tarjeta) por su dueño. */
const arrange = (run, slots, i = 0) => slots.forEach((card, slot) => run.play(group(run, i).owner[card], { do: 'put', card, slot }));

test('Todos en fila: grupos de 2 a 4 por niveles, más tarjetas que gente y los extremos para los pequeños', () => {
  for (const [levels, sizes] of [[[1, 1], [2]], [[1, 2, 3], [3]], [[2, 2, 2, 2], [4]], [[3, 1, 3, 1, 2], [3, 2]], [[1, 2, 3, 1, 2, 3], [3, 3]]]) {
    const run = start('fila', people(...levels)), level = Object.fromEntries(people(...levels).map((p) => [p.id, p.difficulty]));
    assert.deepEqual(run.state.groups.map((g) => g.members.length), sizes);
    const line = run.state.groups.flatMap((g) => g.members.map((pid) => level[pid]));
    assert.ok(run.state.groups.length < 2 || Math.max(...line.slice(0, 3)) <= Math.min(...line.slice(3)), 'los de nivel parecido, juntos');
    for (const g of run.state.groups) assert.deepEqual(g.members, [...g.members].sort(), 'el orden no dice el nivel de nadie');
    for (const g of run.state.groups) {
      assert.ok(g.owner.every(Boolean) && g.members.every((pid) => g.owner.includes(pid)), 'todos tienen alguna');
      assert.equal(new Set(g.right).size, g.right.length);
    }
    assert.equal(run.state.parts[0].ms, levels.includes(1) ? 45_000 : 40_000);
  }
  const run = start('fila', people(1, 3)), g = group(run); // 4 tarjetas: el pequeño, las dos de los extremos
  assert.deepEqual(cardsOf(run, 'p1').sort(), [g.right[0], g.right[3]].sort());
  assert.ok(start('fila', people(2, 2, 2, 2), { make: { fila: (id, d, i) => ({ ...MAKE.fila(id, d), o: ['1', '2', '3', '4', '5'].slice(0, i === 20 ? 5 : 4) }) } }).state.groups[0].right.length === 5, 'si hay una con más tarjetas que gente, esa');
});

test('Todos en fila: cada uno mueve solo las suyas', () => {
  const run = start('fila', people(2, 2)), [mine, second] = cardsOf(run, 'p1'), [other] = cardsOf(run, 'p2');
  assert.equal(run.play('p1', { do: 'put', card: other, slot: 0 }), null);
  assert.equal(run.play('p1', { do: 'put', card: mine, slot: 0 }), 'group');
  assert.equal(run.play('p2', { do: 'put', card: other, slot: 0 }), null, 'el hueco es de otro: hay que esperar');
  assert.equal(run.play('p2', { do: 'take', card: mine }), null);
  run.play('p1', { do: 'put', card: second, slot: 1 });
  run.play('p1', { do: 'put', card: second, slot: 0 });
  assert.deepEqual(run.own('p2').slots.slice(0, 2), [second, mine], 'las dos son suyas: se cambian');
  run.play('p1', { do: 'take', card: mine });
  run.play('p1', { do: 'put', card: mine, slot: 0 });
  assert.deepEqual(run.own('p2').slots.slice(0, 2), [mine, null], 'desde la mano, la que estaba vuelve a la mano');
  assert.equal(run.play('p1', { do: 'take', card: second }), null, 'ya está en la mano');
  assert.equal(run.play('p1', { do: 'ready' }), null, 'faltan tarjetas');
  assert.deepEqual([run.own('p1').mine, run.own('p1').free], [cardsOf(run, 'p1'), []]);
});

test('Todos en fila: «¡Listos!» de todos, un segundo intento con las buenas fijas, y se acabó', () => {
  const run = start('fila', people(1, 1)), { right } = group(run), wrong = [right[1], right[0], right[2], right[3]];
  arrange(run, wrong);
  assert.equal(run.play('p1', { do: 'ready' }), 'group');
  assert.deepEqual([run.own('p2').ready, run.own('p2').wrong], [['p1'], false]);
  assert.equal(run.play('p1', { do: 'ready' }), null);
  const card = cardsOf(run, 'p2')[0], at = run.own('p2').slots.indexOf(card);
  run.play('p2', { do: 'take', card });
  assert.deepEqual(run.own('p1').ready, [], 'mover algo quita los listos');
  run.play('p2', { do: 'put', card, slot: at });
  for (const pid of run.pids) run.play(pid, { do: 'ready' });
  assert.deepEqual(run.own('p1').fixed, [false, false, true, true]);
  assert.deepEqual(run.own('p1').slots, [null, null, right[2], right[3]]);
  assert.deepEqual([run.own('p1').try, run.own('p1').wrong, run.own('p1').right, run.own('p1').done], [2, true, null, false]);
  assert.equal(run.play(group(run).owner[right[2]], { do: 'take', card: right[2] }), null, 'las fijas no se mueven');
  run.play(group(run).owner[right[0]], { do: 'put', card: right[0], slot: 0 });
  run.play(group(run).owner[right[1]], { do: 'put', card: right[1], slot: 1 });
  for (const pid of run.pids) run.play(pid, { do: 'ready' });
  assert.deepEqual([run.own('p1').right, run.done('p1'), run.judge().well], [true, true, { p1: true, p2: true }], 'a la segunda también vale');
  const twice = start('fila', people(1, 1)), other = group(twice).right;
  for (let i = 0; i < 2; i++) { arrange(twice, [other[1], other[0], other[2], other[3]]); for (const pid of twice.pids) twice.play(pid, { do: 'ready' }); }
  assert.deepEqual([twice.own('p1').right, twice.play('p1', { do: 'ask', slot: 0 }), twice.judge().well.p1], [false, null, false]);
});

test('Todos en fila: si se acaba el tiempo vale lo que haya puesto', () => {
  const run = start('fila', people(2, 2));
  arrange(run, group(run).right);
  assert.equal(run.own('p1').right, null);
  assert.equal(run.judge().well.p1, true);
});

test('Todos en fila: quien se queda quieto no para al grupo, y al volver sus tarjetas son suyas otra vez', () => {
  const run = start('fila', people(2, 2)), { right, owner } = group(run), theirs = cardsOf(run, 'p2');
  run.wait(7_000);
  for (const card of cardsOf(run, 'p1')) run.play('p1', { do: 'put', card, slot: right.indexOf(card) });
  assert.equal(run.tick(), null);
  run.wait(9_000);
  assert.equal(run.tick(), 'group');
  assert.deepEqual(run.own('p1').free, theirs);
  assert.deepEqual(run.own('p2').free, [], 'p1 ya ha puesto las suyas: esperar no es estar quieto');
  run.play('p1', { do: 'put', card: theirs[0], slot: right.indexOf(theirs[0]) });
  run.play('p2', { do: 'ask', slot: right.indexOf(theirs[1]) });
  assert.equal(run.own('p1').asking, right.indexOf(theirs[1]));
  assert.deepEqual(run.own('p1').free, [], 'ha vuelto');
  assert.equal(run.play('p1', { do: 'take', card: theirs[0] }), null);
  run.wait(3_000);
  assert.deepEqual([run.tick(), run.own('p1').asking], ['group', null], 'el hueco deja de latir');
  run.wait(5_000); run.tick();
  for (const card of theirs.slice(1)) run.play('p1', { do: 'put', card, slot: right.indexOf(card) });
  assert.equal(owner.length, right.length);
  run.play('p1', { do: 'ready' });
  assert.equal(run.own('p1').right, true, 'a quien está quieto no se le espera');
  assert.deepEqual([run.judge().well, run.judge().touched.sort()], [{ p1: true, p2: true }, ['p1', 'p2']]);
});

test('Todos en fila: sin red o si se va, sus tarjetas quedan libres en un segundo y su «listo» no cuenta', () => {
  for (const how of ['red', 'fuera']) {
    const run = start('fila', people(2, 2, 2)), { right } = group(run);
    if (how === 'red') run.active = ['p1', 'p2']; else run.forget('p3');
    run.wait(1_000);
    assert.equal(run.tick(), 'group');
    assert.deepEqual(run.own('p1').free, cardsOf(run, 'p3'));
    right.forEach((card, slot) => run.play(group(run).owner[card] === 'p2' ? 'p2' : 'p1', { do: 'put', card, slot }));
    run.play('p1', { do: 'ready' }); run.play('p2', { do: 'ready' });
    assert.equal(run.own('p1').right, true, how);
  }
  // Todos listos menos uno, y ese uno pierde la red: se mira en el siguiente segundo.
  const run = start('fila', people(2, 2));
  arrange(run, group(run).right);
  run.play('p1', { do: 'ready' });
  run.active = ['p1'];
  assert.deepEqual([run.tick(), run.own('p1').right], ['group', true]);
});

// ───────────────────────── cuál sale ─────────────────────────

test('cuál sale: no se repite hasta que han salido todos y se alternan de juntos y de cada uno', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rnd = createRng(seed), played = [];
    for (let i = 0; i < 18; i++) played.push(miniOrder(played, rnd)[0]);
    for (const bag of [0, 6, 12]) assert.equal(new Set(played.slice(bag, bag + 6)).size, 6);
    played.forEach((id, i) => { if (i) assert.notEqual(MINIS[id].together, MINIS[played[i - 1]].together, `${seed}: ${played}`); });
  }
  const order = miniOrder(['cielo'], () => 0.5);
  assert.deepEqual([...order].sort(), [...IDS].sort(), 'si uno no tiene preguntas, vienen los demás detrás');
  assert.equal(order.at(-1), 'cielo');
  assert.equal(gameOf('nada'), null);
});

test('si nadie toca nada se cierra, pero dando tiempo a leer', () => {
  for (const id of IDS) for (const levels of [[1, 1], [3, 3]]) {
    const { quietMs, parts } = start(id, people(...levels)).state, total = parts.reduce((n, p) => n + p.ms, 0);
    assert.ok(Number.isInteger(quietMs) && quietMs >= MINI.quietMs && quietMs < total, `${id}: ${quietMs} de ${total}`);
  }
});

test('filtros: fuera las que preguntan al revés, las de «todas» y las largas', () => {
  const luz = (q, o = ['Uno', 'Dos', 'Tres', 'Diez']) => fits('luces', { t: 'multiple', q, o, a: 0 }, 2);
  assert.equal(luz('¿Cuál es un pez?'), true);
  for (const q of ['¿Cuál NO es un pez?', '¿Qué frase es falsa?', '¿Cuál es el intruso?', '¿Quién nunca duerme?']) assert.equal(luz(q), false, q);
  assert.equal(luz('¿Cuál es un pez?', ['Uno', 'Dos', 'Tres', 'Todas son buenas']), false);
  assert.equal(luz('¿Cuál es un pez? '.repeat(6)), false);
  assert.equal(luz('¿Qué nota hace sonar?'), true, '«no» dentro de otra palabra no cuenta');
  assert.equal(fits('caza', { t: 'multiple', q: '¿Cuál es más grande?', o: ['a', 'b', 'c', 'd'], oi: ['a', 'b', 'c', 'd'], a: 0 }, 2), false, 'hay que compararlos');
  for (const mode of IDS) assert.equal(fits(mode, { ...MAKE[mode]('x', 2, 0), snd: 'algo' }, 2), false, `${mode}: sin sonidos`);
});
