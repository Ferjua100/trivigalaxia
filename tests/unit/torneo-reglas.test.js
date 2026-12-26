// Las reglas del torneo (docs/TORNEO.md §4 y §17): torneos enteros simulados de 4 a 40 personas, con semilla, y también con caídas, tardanzas y abandonos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import { CUPS, MENTIONS, PACES, minutesOf } from '../../shared/torneo/online.js';
import {
  addToHistory, advance, bracket, bridgeGoal, cupRound, cupsPlan, cutToFinal, drawSpecial, duelRank, haveMet, lightsOf, linesOf, makeCups, mentionsFor, newHistory, orderOf, pairUp,
  passesOf, plan, scoreOf, scoresOf, skyOf, specialsFor, summaryOf, tallyOf,
} from '../../shared/torneo/reglas.js';

const PACKS = ['animales', 'espacio', 'historia'];
const sizes = Array.from({ length: 37 }, (_, i) => i + 4);
const count = (list) => list.reduce((map, one) => map.set(one, (map.get(one) ?? 0) + 1), new Map());

// ───────────────────────── Un torneo de mentira ─────────────────────────
/** Contesta una pregunta: cada cual con su maña. */
const reply = (r, person, long, index) => ({ index, pack: r.pick(PACKS), type: long ? 'order' : 'multiple', long, correct: r() < person.skill, ms: 2000 + r.int(0, 9000), blank: false, difficulty: 2 });
function playDuel(r, by, { id, rule, who, cup = null, passes, special = null }, questions, gone = new Set()) {
  const marks = {}, answers = {}, ms = {};
  for (const one of who) {
    answers[one] = Array.from({ length: questions }, (_, i) => (gone.has(one) ? { index: i, pack: PACKS[0], type: 'multiple', long: false, correct: false, ms: 20000, blank: true, difficulty: 2 } : reply(r, by.get(one), questions === 5 ? i === 2 : i === 1, i)));
    marks[one] = answers[one].map(({ correct }) => Number(correct)); ms[one] = answers[one].reduce((sum, answer) => sum + answer.ms, 0);
  }
  if (special === 'puente') {
    const planks = who.reduce((sum, one) => sum + lightsOf(marks[one], questions), 0), goal = bridgeGoal(who.length, questions);
    return { id, rule, special, cup, passes, questions, who, marks, answers, won: planks >= goal ? [...who] : [], tie: false, tied: [], comeback: [], bridge: { planks, goal } };
  }
  const people = who.map((one) => ({ id: one, marks: marks[one], ms: ms[one], out: gone.has(one) })), ties = [], seed = r.int(1, 1e9);
  let rank = duelRank({ people, questions, passes, ties, r: createRng(seed) });
  while (rank.needsTie) {
    ties.push(Object.fromEntries(who.map((one) => [one, { ok: !gone.has(one) && r() < by.get(one).skill, ms: 1000 + r.int(0, 9000) }])));
    rank = duelRank({ people, questions, passes, ties, r: createRng(seed) });
  }
  return { id, rule, special, cup, passes, questions, who, marks, answers, won: rank.won, tie: ties.length > 0, tied: rank.tied, comeback: rank.comeback, bridge: null };
}

/** Un torneo entero. `trouble`: probabilidad de caerse, volver, irse y llegar tarde en cada ronda. */
function tournament(seed, size, { pace = 'normal', trouble = 0, skills = () => 0.7 } = {}) {
  const r = createRng(seed), everyone = [], by = new Map(), there = new Set(), history = newHistory(), rounds = [], lights = [], results = [];
  const add = (late, played) => { const person = { id: `t${everyone.length + 1}`, late, skill: Math.min(0.97, Math.max(0.15, skills(r) + (r() - 0.5) * 0.5)), played: Array(played).fill(null) }; everyone.push(person); by.set(person.id, person); there.add(person.id); return person; };
  for (let i = 0; i < size; i++) add(false, 0);
  const shape = plan({ people: size, pace }), questions = shape.questions;
  const troubles = (closed) => {
    if (!trouble) return;
    for (const { id, left } of everyone) { if (left) continue; if (there.has(id)) { if (r() < trouble) { there.delete(id); if (r() < 0.3) by.get(id).left = true; } } else if (r() < 0.5) there.add(id); }
    if (closed !== null && r() < trouble * 3 && everyone.length < 40) add(true, closed);
  };
  const run = (list, rule, special = null) => {
    const gone = new Set(list.flatMap(({ who }) => who).filter(() => r() < trouble)), round = rounds.length + 1;
    const out = list.map((duel, i) => playDuel(r, by, { ...duel, id: `r${round}d${i + 1}`, rule: duel.rule ?? rule, special }, questions, gone));
    for (const duel of out) for (let i = 0; i < questions; i++) for (const id of duel.who) if (duel.marks[id][i]) lights.push({ id, n: i === questions - 1 ? 2 : 1 });
    rounds.push({ rule, special, who: list.map(({ who }) => who), here: [...there] }); results.push(...out);
    return out;
  };
  /** La Gran Final es un solo duelo con toda la clase: cada copa por su lado y, además, la grada. */
  const grandFinal = (list, crowd) => {
    const finals = list.map((duel) => playDuel(r, by, { ...duel, id: 'gf', rule: 'final' }, questions)), fans = playDuel(r, by, { id: 'gf', who: crowd, passes: crowd.length, rule: 'final' }, questions), all = [...finals, fans];
    results.push({ id: 'gf', rule: 'final', special: null, cup: null, passes: 1, questions, who: all.flatMap(({ who }) => who), marks: Object.assign({}, ...all.map(({ marks }) => marks)), answers: Object.assign({}, ...all.map(({ answers }) => answers)), won: finals.flatMap(({ won }) => won), tie: finals.some(({ tie }) => tie), tied: finals.flatMap(({ tied }) => tied), comeback: finals.flatMap(({ comeback }) => comeback), bridge: null, finals });
    for (let i = 0; i < questions; i++) for (const id of results.at(-1).who) if (results.at(-1).marks[id][i]) lights.push({ id, n: i === questions - 1 ? 2 : 1 });
    return finals;
  };
  const used = [];
  for (let n = 1; n <= shape.roundsLeague; n++) {
    troubles(n - 1);
    const ids = everyone.filter(({ id }) => there.has(id)).map(({ id }) => id);
    if (ids.length < 3) break;
    const special = drawSpecial(r, { round: n, rounds: shape.roundsLeague, used, questions, packs: PACKS, longs: 2 }), score = scoresOf(everyone);
    if (special) used.push(special);
    const groups = pairUp(r, ids, (id) => score.get(id), history);
    groups.forEach((who) => addToHistory(history, who));
    const out = run(groups.map((who) => ({ who, passes: passesOf(who.length) })), 'league', special), lines = new Map(out.flatMap((duel) => Object.entries(linesOf(duel))));
    for (const person of everyone) person.played.push(lines.get(person.id) ?? null);
  }
  troubles(null);
  const order = orderOf(r, everyone), score = scoresOf(everyone), ready = order.filter((id) => there.has(id));
  let cups = makeCups(r, ready), left = ready.length <= 3 ? 1 : cupsPlan({ people: ready.length, pace, planned: shape.roundsCup }).roundsCup;
  const dealt = structuredClone(cups), waited = [];
  let champions = [];
  for (; left >= 1 && there.size; left--) {
    const now = cupRound(r, { cups, left, here: there, order, score: (id) => score.get(id) ?? 0, history });
    waited.push({ left, crowd: now.crowd, duels: now.duels, here: [...there], cups: now.cups });
    now.duels.forEach(({ who }) => addToHistory(history, who));
    const list = now.duels.filter(({ who }) => who.length > 1), out = left === 1 ? grandFinal(list, now.crowd) : run(list.map((duel) => ({ ...duel, rule: duel.cup ? 'cup' : 'light' })), 'cup');
    for (const { who, cup } of now.duels) if (who.length === 1) out.push({ cup, won: who });
    cups = advance(now.cups, out);
    if (left === 1) champions = cups.map(({ id, alive }) => ({ id, alive }));
    else troubles(null);
  }
  return { shape, everyone, rounds, results, lights, waited, champions, dealt, history, order };
}

// ───────────────────────── 1 a 3 ─────────────────────────
test('emparejar: cada persona presente en un solo grupo, de dos o de tres, y un duelo de tres como mucho', () => {
  for (const size of [2, 3, ...sizes]) for (let seed = 1; seed <= 5; seed++) {
    const r = createRng(size * 100 + seed), ids = Array.from({ length: size }, (_, i) => `t${i + 1}`), groups = pairUp(r, ids, () => r.int(0, 6), newHistory());
    assert.deepEqual(groups.flat().sort(), [...ids].sort());
    assert.ok(groups.every(({ length }) => length === 2 || length === 3));
    assert.equal(groups.filter(({ length }) => length === 3).length, size % 2);
  }
  assert.deepEqual(pairUp(createRng(1), ['t1'], () => 0, newHistory()), []);
  assert.deepEqual(pairUp(createRng(1), [], () => 0, newHistory()), []);
});

test('sin bajas, todas las personas juegan los mismos duelos y desde seis nadie repite rival en la clasificación', () => {
  for (const size of sizes) for (let seed = 1; seed <= 6; seed++) {
    const { rounds, waited, shape } = tournament(size * 1000 + seed, size);
    const league = rounds.filter(({ rule }) => rule === 'league'), met = count(league.flatMap(({ who }) => who.flatMap((group) => group.flatMap((a, i) => group.slice(i + 1).map((b) => [a, b].sort().join())))));
    assert.equal(league.length, shape.roundsLeague);
    for (const { who } of league) assert.equal(new Set(who.flat()).size, size);
    if (size >= 6) assert.equal(Math.max(...met.values()), 1, `con ${size} personas, semilla ${seed}`);
    for (const { left, crowd, duels } of waited) if (left > 1) { assert.equal(crowd.length, 0); assert.equal(new Set(duels.flatMap(({ who }) => who)).size, size); }
  }
});

test('el orden de los duelos no dice quién va mejor ni quién va último: ni en la lista, ni a la izquierda o a la derecha, ni en las copas', () => {
  const REPS = 400, near = (hits, times, share, what) => assert.ok(Math.abs(hits / times - share) < 0.09, `${what}: ${Math.round((100 * hits) / times)} %, y al azar sería ${Math.round(100 * share)} %`);
  for (const size of [10, 11, 25]) {
    const seen = { times: 0, worstLast: 0, bestFirst: 0, share: 0, pairs: 0, bestLeft: 0, cupTimes: 0, cupWorstLast: 0, cupShare: 0, finals: 0, finalLeft: 0 };
    for (let seed = 1; seed <= REPS; seed++) {
      const r = createRng(size * 10_000 + seed), ids = Array.from({ length: size }, (_, i) => `t${i + 1}`), note = Object.fromEntries(r.shuffle(ids).map((id, i) => [id, size - i])), score = (id) => note[id], order = [...ids].sort((a, b) => note[b] - note[a]);
      const best = order[0], worst = order.at(-1), duels = pairUp(r, ids, score, newHistory());
      seen.times += 1; seen.worstLast += duels.at(-1).includes(worst); seen.bestFirst += duels[0].includes(best); seen.share += 1 / duels.length;
      for (const who of duels.filter(({ length }) => length === 2)) { seen.pairs += 1; seen.bestLeft += note[who[0]] > note[who[1]]; }
      const cups = makeCups(r, order), round = cupRound(r, { cups, left: 2, here: ids, order, score, history: newHistory() });
      for (const { id, who } of cups) {
        const own = round.duels.filter(({ cup }) => cup === id), last = [...who].sort((a, b) => note[a] - note[b])[0];
        if (own.length === 2) { seen.cupTimes += 1; seen.cupWorstLast += own.at(-1).who.includes(last); seen.cupShare += 0.5; }
      }
      for (const { who } of cupRound(r, { cups: cutToFinal(cups, { here: ids, order }), left: 1, here: ids, order, score, history: newHistory() }).duels) if (who.length === 2) { seen.finals += 1; seen.finalLeft += note[who[0]] > note[who[1]]; }
    }
    near(seen.worstLast, seen.times, seen.share / seen.times, `con ${size}, quien va último en el último duelo`);
    near(seen.bestFirst, seen.times, seen.share / seen.times, `con ${size}, quien va primero en el primer duelo`);
    near(seen.bestLeft, seen.pairs, 0.5, `con ${size}, a la izquierda quien va mejor`);
    if (seen.cupTimes) near(seen.cupWorstLast, seen.cupTimes, 0.5, `con ${size}, en el último duelo de la copa quien va último de ella`);
    near(seen.finalLeft, seen.finals, 0.5, `con ${size}, en la final, a la izquierda quien iba mejor`);
  }
});

test('quien repite torneo no empieza con el rival de antes', () => {
  const before = newHistory(), ids = Array.from({ length: 12 }, (_, i) => `t${i + 1}`), first = pairUp(createRng(1), ids, () => 0, before);
  first.forEach((group) => addToHistory(before, group));
  for (let seed = 1; seed <= 20; seed++) assert.ok(pairUp(createRng(seed), ids, () => 0, before).every(([a, b]) => !haveMet(before, a, b)));
});

test('cada copa acaba con un nombre y solo uno, y nadie está en dos sitios: también con caídas, tardanzas y abandonos', () => {
  for (const size of sizes) for (let seed = 1; seed <= 12; seed++) {
    const { waited, champions, everyone } = tournament(size * 7919 + seed, size, { trouble: seed % 3 ? 0.08 * (seed % 3) : 0, pace: seed % 2 ? 'normal' : 'corto' }), where = `${size} personas, semilla ${seed}`;
    for (const { left, crowd, duels, here, cups } of waited) {
      const playing = duels.flatMap(({ who }) => who);
      assert.equal(new Set([...playing, ...crowd]).size, playing.length + crowd.length, where);
      assert.deepEqual([...playing, ...crowd].sort(), [...here].sort(), where);
      assert.ok(duels.every(({ who }) => who.length <= 3 && (who.length > 1 || left === 1)), where);
      if (left > 1) assert.ok(crowd.length <= 1, where);
      assert.ok(duels.every(({ who, cup, passes }) => passes === (cup || who.length === 2 ? 1 : 2)), where);
      const members = cups.flatMap(({ who }) => who);
      assert.equal(new Set(members).size, members.length, where);
      assert.deepEqual(cups.map(({ id }) => id), cups.map(({ id }) => id).sort(), where);
    }
    if (!waited.length) continue; // se ha ido todo el mundo
    assert.ok(champions.length >= 1, where);
    for (const { alive } of champions) assert.equal(alive.length, 1, where);
    assert.equal(new Set(champions.flatMap(({ alive }) => alive)).size, champions.length, where);
    assert.ok(everyone.length >= size);
  }
});

test('las copas de la tabla de §4.3: cuántas, de cuánta gente y con qué nombres', () => {
  const table = { 4: [4], 7: [7], 8: [4, 4], 11: [6, 5], 12: [4, 4, 4], 14: [5, 5, 4], 22: [8, 7, 7], 25: [9, 8, 8], 28: [10, 9, 9], 40: [14, 13, 13] };
  for (const [size, expected] of Object.entries(table)) {
    const ids = Array.from({ length: Number(size) }, (_, i) => `t${i + 1}`), cups = makeCups(createRng(Number(size)), ids);
    assert.deepEqual(cups.map(({ who }) => who.length).sort((a, b) => b - a), expected);
    assert.deepEqual(cups.flatMap(({ who }) => who).sort(), [...ids].sort());
    assert.ok(cups.every(({ id, who, alive }) => CUPS.ids.includes(id) && alive.length === who.length));
  }
  const names = new Set(Array.from({ length: 40 }, (_, seed) => makeCups(createRng(seed + 1), Array.from({ length: 12 }, (_u, i) => `t${i}`)).find(({ who }) => who.includes('t0')).id));
  assert.equal(names.size, 3, 'el nombre de la copa no dice nada: se sortea');
});

test('el cuadro de una copa, como en la tabla', () => {
  const two = { 2: null, 3: null, 4: [[2, 2], [2]], 5: [[3, 2], [2]], 6: [[2, 2, 2], [3]], 7: [[3, 2, 2], [3]], 8: [[3, 3, 2], [3]], 9: [[3, 3, 3], [3]], 10: null, 14: null };
  const three = { 3: null, 4: [[2, 2], [2]], 5: [[3, 2], [2]], 6: [[2, 2, 2], [3]], 7: [[3, 2, 2], [3]], 8: [[2, 2, 2, 2], [2, 2], [2]], 9: [[3, 2, 2, 2], [2, 2], [2]],
    10: [[2, 2, 2, 2, 2], [3, 2], [2]], 11: [[3, 2, 2, 2, 2], [3, 2], [2]], 12: [Array(6).fill(2), [2, 2, 2], [3]], 13: [[3, 2, 2, 2, 2, 2], [2, 2, 2], [3]], 14: [Array(7).fill(2), [3, 2, 2], [3]] };
  for (const [alive, sizesOf] of Object.entries(two)) assert.deepEqual(bracket(Number(alive), 2), sizesOf, `${alive} vivas, 2 rondas`);
  for (const [alive, sizesOf] of Object.entries(three)) assert.deepEqual(bracket(Number(alive), 3), sizesOf, `${alive} vivas, 3 rondas`);
});

test('cuando falta gente: repesca, subir a la final, unir copas y entrar de tercera', () => {
  const r = createRng(3), cup = (id, who, alive = who, reached = {}) => ({ id, who, alive, reached: Object.fromEntries(who.map((one) => [one, reached[one] ?? 0])) });
  const order = Array.from({ length: 12 }, (_, i) => `t${i + 1}`), go = (cups, left, here) => cupRound(r, { cups, left, here, order, score: () => 0, history: newHistory() }), sorted = ({ duels }) => duels.map((duel) => ({ ...duel, who: [...duel.who].sort() }));      // el orden es al azar
  // Repesca: vuelve quien más lejos llegó y está
  const back = go([cup('luna', ['t1', 't2', 't3', 't4'], ['t1', 't2'], { t1: 1, t2: 1 })], 1, ['t1', 't4', 't3']);
  assert.deepEqual(sorted(back), [{ who: ['t1', 't3'], cup: 'luna', passes: 1 }]);
  assert.deepEqual([back.back, back.crowd], [['t3'], ['t4']]);
  // Una copa con una persona, y nadie más de esa copa: sube la mejor que no juega otra final
  const up = go([cup('estrella', ['t5'], ['t5']), cup('luna', ['t1', 't2', 't3', 't4'], ['t1', 't2'])], 1, ['t1', 't2', 't3', 't4', 't5']);
  assert.deepEqual(sorted(up).map(({ who, cup: id }) => [id, who]), [['estrella', ['t3', 't5']], ['luna', ['t1', 't2']]]);
  // No queda nadie más: esa persona pasa a la otra final
  const joined = go([cup('estrella', ['t5'], ['t5']), cup('luna', ['t1', 't2'], ['t1', 't2'])], 1, ['t1', 't2', 't5']);
  assert.deepEqual(sorted(joined), [{ who: ['t1', 't2', 't5'], cup: 'luna', passes: 1 }]);
  // Todas tienen tres: viene una de ahí
  const lent = go([cup('estrella', ['t5'], ['t5']), cup('luna', ['t1', 't2', 't3'], ['t1', 't2', 't3'])], 1, ['t1', 't2', 't3', 't5']);
  assert.deepEqual(lent.duels.map(({ who }) => who.length), [2, 2]);
  // Una copa sin nadie no se nombra
  assert.deepEqual(go([cup('estrella', ['t5'], []), cup('luna', ['t1', 't2'])], 1, ['t1', 't2']).cups.map(({ id }) => id), ['luna']);
  // Una sola persona sin pareja: de tercera en un duelo de copa
  const third = go([cup('luna', ['t1', 't2', 't3', 't4', 't5'], ['t1', 't2', 't3', 't4'])], 2, ['t1', 't2', 't3', 't4', 't5']);
  assert.deepEqual([third.crowd, third.duels.map(({ who }) => who.length).sort()], [[], [2, 3]]);
  // Una sola persona en todo el torneo
  assert.deepEqual(go([cup('luna', ['t1', 't2'])], 1, ['t1']).duels, [{ who: ['t1'], cup: 'luna', passes: 1 }]);
});

test('«Ir ya a la Gran Final»: dos por copa, o las tres si solo quedan tres', () => {
  const ids = Array.from({ length: 25 }, (_, i) => `t${i + 1}`), cups = cutToFinal(makeCups(createRng(4), ids), { here: ids, order: ids });
  assert.deepEqual(cups.map(({ alive }) => alive.length), [2, 2, 2]);
  assert.ok(cups.some(({ alive }) => alive.join() === 't1,t2'));
  const { duels, crowd } = cupRound(createRng(4), { cups, left: 1, here: ids, order: ids, score: () => 0, history: newHistory() });
  assert.deepEqual([duels.length, crowd.length], [3, 19]);
});

test('las llegadas y las bajas no cambian nada de lo que reciben las reglas', () => {
  const ids = ['t1', 't2', 't3', 't4', 't5'], cups = makeCups(createRng(5), ids), frozen = JSON.stringify(cups);
  const now = cupRound(createRng(6), { cups, left: 2, here: ids, order: ids, score: () => 0, history: newHistory() });
  advance(now.cups, now.duels.map(({ cup, who }) => ({ cup, won: [who[0]] }))); cutToFinal(cups, { here: ids, order: ids });
  assert.equal(JSON.stringify(cups), frozen);
});

// ───────────────────────── 4 · Duelos ─────────────────────────
test('desempates: todos los casos de dos y tres personas, con una y dos plazas', () => {
  const level = (n) => ['a', 'b', 'c'].slice(0, n).map((id, i) => ({ id, marks: [1, 1, 0], ms: 1000 + i, out: false }));
  for (const [n, passes] of [[2, 1], [3, 1], [3, 2]]) for (let mask = 0; mask < 2 ** n; mask++) {
    const people = level(n), ids = people.map(({ id }) => id), tie = Object.fromEntries(ids.map((id, i) => [id, { ok: Boolean(mask & (1 << i)), ms: 5000 - i * 100 }])); // la última letra, la más rápida
    const right = ids.filter((id) => tie[id].ok), first = duelRank({ people, questions: 3, passes }), rank = duelRank({ people, questions: 3, passes, ties: [tie] });
    assert.deepEqual([...first.needsTie].sort(), ids, 'todas empatadas');
    assert.deepEqual(first.won, []);
    if (right.length >= passes) { assert.equal(rank.needsTie, null); assert.deepEqual([...rank.won].sort(), right.slice(-passes).sort(), `${n}/${passes}, aciertan ${right}`); } else {
      assert.deepEqual([...rank.needsTie].sort(), ids.filter((id) => !right.includes(id)), 'sigue empatado el resto');
      assert.deepEqual(rank.won, right);
      const nobody = Object.fromEntries(ids.map((id) => [id, { ok: false, ms: 20000 }])), end = duelRank({ people, questions: 3, passes, ties: [tie, nobody] });
      assert.equal(end.needsTie, null, 'dos desempates como mucho');
      assert.deepEqual(end.won, [...right, ...ids.filter((id) => !right.includes(id))].slice(0, passes), 'después, menos tiempo sumado');
    }
  }
});

test('desempates: solo entre quienes empatan por la plaza, la persona caída falla y decide la moneda si van clavadas', () => {
  const one = (id, marks, ms = 1000, out = false) => ({ id, marks, ms, out });
  assert.deepEqual(duelRank({ people: [one('a', [1, 1, 1]), one('b', [1, 0, 0]), one('c', [0, 1, 0])], questions: 3, passes: 2 }).needsTie.sort(), ['b', 'c']);
  assert.deepEqual(duelRank({ people: [one('a', [1, 1, 1]), one('b', [1, 1, 1]), one('c', [0, 1, 0])], questions: 3, passes: 2 }).won.sort(), ['a', 'b'], 'el empate de arriba no se juega');
  // la persona caída puede ganar con las luces que tenía
  assert.deepEqual(duelRank({ people: [one('a', [1, 1, 1], 9000, true), one('b', [1, 1, 0])], questions: 3, passes: 1 }).won, ['a']);
  // si se han caído todas, no hay desempate
  const alone = duelRank({ people: [one('a', [1, 0, 0], 9000, true), one('b', [1, 0, 0], 8000, true)], questions: 3, passes: 1 });
  assert.deepEqual([alone.needsTie, alone.won], [null, ['b']]);
  // más aciertos antes que menos tiempo: 1+1 contra la última, que vale dos
  const hits = duelRank({ people: [one('a', [1, 1, 0], 9000), one('b', [0, 0, 1], 10)], questions: 3, passes: 1, ties: [{ a: { ok: false, ms: 1 }, b: { ok: false, ms: 1 } }, { a: { ok: false, ms: 1 }, b: { ok: false, ms: 1 } }] });
  assert.deepEqual(hits.won, ['a']);
  const same = [one('a', [1, 0, 0]), one('b', [1, 0, 0])], exact = { a: { ok: true, ms: 1500 }, b: { ok: true, ms: 1500 } }, winners = new Set();
  for (let seed = 1; seed <= 20; seed++) { const rank = duelRank({ people: same, questions: 3, passes: 1, ties: [exact], r: createRng(seed) }); assert.equal(rank.coin, true); assert.equal(rank.won.length, 1); winners.add(rank.won[0]); }
  assert.equal(winners.size, 2);
  assert.equal(duelRank({ people: same, questions: 3, passes: 1, ties: [{ a: { ok: true, ms: 1 }, b: { ok: true, ms: 2 } }] }).coin, false);
});

test('remontadas y metas del Puente', () => {
  const rank = (a, b, passes = 1, more = []) => duelRank({ people: [{ id: 'a', marks: a, ms: 1 }, { id: 'b', marks: b, ms: 2 }, ...more], questions: 5, passes });
  assert.deepEqual(rank([1, 1, 0, 0, 0], [0, 1, 0, 0, 1]).comeback, ['b']);
  assert.deepEqual(rank([1, 1, 0, 0, 1], [0, 1, 0, 0, 1]).comeback, []);
  assert.deepEqual(rank([1, 0, 0, 0, 0], [1, 0, 0, 0, 1]).comeback, [], 'iba empatada: no es remontada');
  assert.deepEqual(rank([1, 1, 0, 0, 0], [1, 1, 1, 0, 0], 2, [{ id: 'c', marks: [0, 0, 0, 1, 1], ms: 3 }]).comeback, ['c'], 'de tres, contra la segunda plaza');
  assert.deepEqual([bridgeGoal(2, 5), bridgeGoal(3, 5), bridgeGoal(2, 3), bridgeGoal(3, 3)], [6, 9, 4, 6]);
  assert.deepEqual([lightsOf([1, 1, 1, 1, 1], 5), lightsOf([1, 1, 1], 3), lightsOf([0, 0, 0, 0, 1], 5)], [6, 4, 2]);
  assert.deepEqual(linesOf({ who: ['a', 'b'], marks: { a: [1, 0, 1], b: [0, 0, 0] }, won: [], questions: 3, special: 'puente' }), { a: { points: 1, hits: 2, lights: 3 }, b: { points: 1, hits: 0, lights: 0 } });
});

// ───────────────────────── 5 · Menciones ─────────────────────────
const truth = {
  puente: (person, other, own) => own.some((duel) => duel.special === 'puente' && duel.won.includes(person) && duel.who.includes(other)),
  duelo: (person, other, own) => own.some((duel) => duel.who.includes(other)),
  planeta: (person, pack, own) => own.some((duel) => duel.answers[person].some((answer) => answer.correct && answer.pack === pack)),
  todas: (person, arg, own) => own.some((duel) => duel.marks[person].every(Boolean)),
  desempate: (person, arg, own) => own.some((duel) => duel.tie && duel.won.includes(person)),
  remontada: (person, arg, own) => own.some((duel) => duel.comeback.includes(person)),
  igualado: (person, other, own) => own.some((duel) => duel.who.includes(other) && duel.special !== 'puente'),
  siempre: (person, arg, own) => own.filter(({ rule, finals }) => rule !== 'final' || finals.some(({ who }) => who.includes(person))).every((duel) => lightsOf(duel.marks[person], duel.questions) > 0),
};
test('menciones: una por persona, todas verdad y ninguna repetida, en Normal y en Corto', () => {
  const ids = new Set(MENTIONS.map(({ id }) => id));
  for (const size of [4, 5, 12, 25, 40]) for (const pace of ['normal', 'corto']) for (let seed = 1; seed <= 25; seed++) {
    const { everyone, results, lights, champions } = tournament(size * 31 + seed, size, { pace, trouble: seed % 5 ? 0 : 0.1 }), cups = new Map(champions.flatMap(({ id, alive }) => alive.map((one) => [one, id])));
    const resumen = summaryOf({ people: everyone.map(({ id, late }) => ({ id, late, cup: cups.get(id) ?? null })), duels: results, lights }), given = mentionsFor(createRng(seed), resumen), where = `${size} ${pace} ${seed}`;
    assert.deepEqual([...given.keys()].sort(), everyone.map(({ id }) => id).sort(), where);
    const texts = [...given.values()].filter(({ id }) => id !== 'sumado').map(({ id, arg }) => `${id}:${arg}`);
    assert.equal(new Set(texts).size, texts.length, where);
    for (const [person, { id, arg }] of given) {
      assert.ok(ids.has(id), id);
      const own = results.filter(({ who }) => who.includes(person));
      if (id === 'sumado') assert.ok(everyone.find((one) => one.id === person).late || !own.length, `${where}: sumado, solo a quien llega tarde`);
      if (truth[id]) assert.ok(truth[id](person, arg, own), `${where}: ${person} ${id} ${arg}`);
    }
    assert.deepEqual([...mentionsFor(createRng(seed), resumen)], [...given], 'misma semilla, misma mención');
  }
});

test('misma semilla, mismo torneo', () => {
  for (const size of [5, 25]) assert.deepEqual(tournament(77, size, { trouble: 0.05 }), tournament(77, size, { trouble: 0.05 }));
  assert.notDeepEqual(tournament(77, 25).rounds, tournament(78, 25).rounds);
});

test('las cuentas de cada persona para cobrar', () => {
  const league = (id, won, marks) => ({ id, rule: 'league', special: null, passes: 1, questions: 3, who: ['a', 'b'], marks, won, comeback: [], answers: { a: marks.a.map((on, index) => ({ index, correct: Boolean(on), blank: !on, difficulty: 2 })), b: [] } });
  const duels = [league('r1d1', ['b'], { a: [1, 0, 0], b: [1, 1, 1] }), league('r2d1', ['b'], { a: [0, 0, 0], b: [1, 1, 1] }), league('r3d1', ['a'], { a: [1, 1, 1], b: [0, 0, 0] })];
  const out = tallyOf('a', duels);
  assert.deepEqual([out.lights, out.duels, out.rounds, out.asked, out.answered, out.blank, out.notGivingUp], [5, 3, 3, 9, 4, 5, true]);
  const final = { id: 'gf', rule: 'final', special: null, questions: 3, who: ['a', 'b', 'c'], marks: { a: [1, 1, 1] }, won: ['b'], comeback: [], finals: [{ cup: 'luna', who: ['b', 'c'], won: ['b'], passes: 1, comeback: [] }], answers: { a: [{ index: 0, correct: true, blank: false, difficulty: 1 }] } };
  assert.deepEqual(tallyOf('a', [final]).answers, [{ correct: true, difficulty: 1, crowd: true }]);
  assert.equal(tallyOf('a', [final]).duels, 0);
});

// ───────────────────────── 6 y 7 · Planes ─────────────────────────
const NORMAL = [13.4, 13.6, 13.8, 14.1, 14.4, 14.7, 14.8, 15.0, 15.4, 15.6, 15.7, 15.8, 15.7, 16.0, 15.9, 16.2, 16.0, 16.2, 16.4, 16.4, 19.1, 19.2, 19.2, 19.3, 19.4, 19.4, 19.5, 19.5, 19.5, 19.8, 19.9, 19.8, 19.9, 20.2, 20.0, 20.2, 20.3];
const SHORT = [7.6, 7.8, 7.8, 8.0, 8.3, 8.5, 8.4, 8.5, 8.8, 8.9, 8.9, 9.0, 9.0, 9.2, 9.1, 9.2, 9.3, 9.4, 9.4, 9.4, 9.4, 9.4, 9.5, 9.6, 11.6, 11.7, 11.6, 11.8, 11.7, 11.8, 11.8, 11.8, 11.8, 11.9, 12.0, 12.1, 12.0];
test('los planes de la tabla de §4.3 y sus minutos', () => {
  for (const [i, people] of sizes.entries()) for (const [pace, minutes] of [['normal', NORMAL[i]], ['corto', SHORT[i]]]) {
    const shape = plan({ people, pace, difficulty: 2 });
    assert.deepEqual(shape, { roundsLeague: pace === 'normal' ? 3 : 2, roundsCup: people >= (pace === 'normal' ? 24 : 28) ? 3 : 2, cups: people >= 12 ? 3 : people >= 8 ? 2 : 1, questions: PACES[pace].questions, fits: true });
    assert.ok(Math.abs(minutesOf({ ...shape, people, difficulty: 2, short: pace === 'corto' }) - minutes) < 1.5, `${people} ${pace}: ${minutesOf({ ...shape, people, difficulty: 2, short: pace === 'corto' })} y ${minutes}`);
  }
  assert.equal(plan({ people: 24, difficulty: 1 }).roundsLeague, 2); assert.equal(plan({ people: 23, difficulty: 1 }).roundsLeague, 3);
  assert.equal(plan({ people: 25, rounds: 4 }).roundsLeague, 4);
  assert.deepEqual(plan({ people: 25, pace: 'sesion', leg: { n: 2, of: 2 } }), { roundsLeague: 2, roundsCup: 2, cups: 3, questions: 5, fits: true });
});

test('con hora de acabar, el plan elegido cabe', () => {
  for (const people of sizes) for (const difficulty of [1, 2, 3]) for (const pace of ['normal', 'corto']) {
    let last = Infinity;
    for (let left = 40; left >= 2; left -= 1) {
      const { fits, ...shape } = plan({ people, pace, difficulty, msLeft: left * 60_000 }), minutes = minutesOf({ ...shape, people, difficulty, short: pace === 'corto' });
      if (fits) assert.ok(minutes <= left); else assert.ok(minutes > left);
      assert.ok(shape.roundsLeague >= 1 && (shape.roundsCup === 3 || Math.ceil(people / shape.cups) <= CUPS.maxForSemis));
      assert.ok(minutes <= last + 3); last = minutes;
    }
  }
  assert.equal(plan({ people: 25, msLeft: 60_000 }).fits, false);
  // La primera parte de una Sesión deja sitio a la segunda
  const alone = plan({ people: 25, pace: 'normal', msLeft: 21 * 60_000 }), first = plan({ people: 25, pace: 'sesion', leg: { n: 1, of: 2 }, msLeft: 21 * 60_000 });
  assert.equal(alone.fits, true); assert.ok(!first.fits || minutesOf({ ...first, people: 25 }) < minutesOf({ ...alone, people: 25 }));
});

test('quien llega tarde no añade cuartos si con eso se pasa de la hora', () => {
  assert.equal(cupsPlan({ people: 25 }).roundsCup, 3); assert.equal(cupsPlan({ people: 25, planned: 2 }).roundsCup, 3, 'sin hora, sí');
  assert.equal(cupsPlan({ people: 25, planned: 2, msLeft: 9e6 }).roundsCup, 2);
  assert.equal(cupsPlan({ people: 25, planned: 3, msLeft: 60_000 }).roundsCup, 2);
  assert.equal(cupsPlan({ people: 30, planned: 2, msLeft: 60_000 }).roundsCup, 3, 'con copas de diez hacen falta');
  assert.deepEqual(cupsPlan({ people: 11 }), { roundsCup: 2, cups: 2 });
});

test('quien falta no sube ni baja por faltar', () => {
  const line = (points, hits) => ({ points, hits, lights: hits }), good = { id: 'a', played: [line(2, 5), null] }, both = { id: 'b', played: [line(2, 5), line(2, 5)] }, low = { id: 'c', played: [line(0, 1), line(0, 1)] }, late = { id: 'd', played: [null, null] }, all = [good, both, low, late];
  assert.equal(scoreOf(good, all), scoreOf(both, all), 'vale su media');
  assert.ok(scoreOf(late, all) < scoreOf(both, all) && scoreOf(late, all) > scoreOf(low, all), 'la media del grupo');
  for (let seed = 1; seed <= 10; seed++) assert.deepEqual(orderOf(createRng(seed), all).slice(2), ['d', 'c']);
  assert.equal(new Set(Array.from({ length: 30 }, (_, seed) => orderOf(createRng(seed + 1), all)[0])).size, 2, 'a igualdad, sorteo');
  assert.deepEqual(orderOf(createRng(1), [{ id: 'x' }]), ['x']);
});

test('rondas sorpresa: ni en la primera ni repetidas, y Puente cierra la clasificación', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const r = createRng(seed), used = [], round = (n, rounds, more = {}) => drawSpecial(r, { round: n, rounds, used, questions: 5, packs: 2, longs: 2, ...more });
    assert.equal(round(1, 3), null); assert.equal(round(1, 1), null); assert.equal(round(2, 2), 'puente'); assert.equal(round(4, 4), 'puente');
    const a = round(2, 4); used.push(a); const b = round(3, 4); seen.add(a); seen.add(b);
    assert.ok(a !== b && !['puente', null].includes(a) && !['puente', null].includes(b));
    assert.equal(drawSpecial(r, { round: 2, rounds: 3, used: [], questions: 3, packs: 5, longs: 5 }), 'eclipse');
    assert.equal(drawSpecial(r, { round: 2, rounds: 3, used: [], questions: 5, packs: 1, longs: 1 }), 'eclipse');
  }
  assert.deepEqual([...seen].sort(), ['dos-rumbos', 'eclipse', 'manos']);
  assert.deepEqual(specialsFor({ used: ['eclipse'], questions: 5, packs: ['a', 'b'], longs: 0 }), ['dos-rumbos']);
});

test('el cielo: 60 % a todo color, 78 % estrella fugaz, y dibujo siempre', () => {
  assert.deepEqual([[0, 0], [0, 10], [59, 100], [60, 100], [77, 100], [78, 100], [100, 100]].map(([lights, possible]) => skyOf({ lights, possible })), [1, 1, 1, 2, 2, 3, 3]);
});
