// Las reglas de la Copa Galaxia (docs/TORNEO.md §24): cuándo se juega, quién lleva cada equipo, el reparto, las dos luces, el desempate y las cuentas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import { CUPS, GALAXY, TOURNAMENT_PRIZES } from '../../shared/torneo/online.js';
import { duelRank, galaxyWhy, halfOf, lightsOf, makeTeams, shortsNeeded, summaryOf, tallyOf, teamCount, teamFor, teamLeads, teamLights, teamRank, teamTotal } from '../../shared/torneo/reglas.js';

const ids = (count, from = 1) => Array.from({ length: count }, (_, i) => `t${i + from}`), sizesOf = (teams) => teams.map(({ crew }) => crew.length + 1).sort((a, b) => b - a);
/** Las copas de una clase de `people`: dos hasta 11 y tres desde 12. Quienes las ganan, los sitios `at` del orden interno. */
function group(people, at = [0, 3, 8]) {
  const order = ids(people), cups = people < 12 ? 2 : 3;
  return { order, here: order, leads: at.slice(0, cups).map((place, i) => ({ cup: CUPS.ids[i], lead: order[Math.min(place, people - 1 - i)], instead: null })) };
}

test('cuándo se juega, y si no, por qué: lo primero que falla es lo que ve el profe', () => {
  const fine = { people: 19, teams: 3 };
  assert.equal(galaxyWhy(fine), null); assert.equal(galaxyWhy({ people: 8, teams: 2 }), null, 'con ocho personas y dos copas, sí');
  assert.equal(galaxyWhy({ people: 11, teams: 2 }), null); assert.equal(galaxyWhy({ people: 12, teams: 3 }), null);
  for (const people of [8, 9, 10, 11]) assert.equal(galaxyWhy({ people, teams: 3 }), 'people', `tres copas y ${people} personas: no llega a cuatro por equipo`);
  assert.equal(galaxyWhy({ ...fine, people: 7 }), 'people'); assert.equal(galaxyWhy({ ...fine, teams: 1 }), 'cups'); assert.equal(galaxyWhy({ ...fine, skip: true }), 'skip');
  assert.equal(galaxyWhy({ ...fine, leg: { n: 1, of: 2 } }), 'part'); assert.equal(galaxyWhy({ ...fine, leg: { n: 2, of: 2 } }), null, 'en una Sesión, en la segunda parte');
  assert.equal(galaxyWhy({ ...fine, msLeft: 200_000, needMs: 200_001 }), 'time'); assert.equal(galaxyWhy({ ...fine, msLeft: 200_000, needMs: 200_000 }), null, 'si llega justo, se juega');
  assert.equal(galaxyWhy({ ...fine, needMs: 9e6 }), null, 'sin hora de acabar no hay prisa');
  assert.equal(galaxyWhy({ people: 5, teams: 1, skip: true, leg: { n: 1, of: 2 }, msLeft: 0, needMs: 1 }), 'part');
});

test('cada equipo lo lleva quien ha ganado la copa; si no está, quien mejor iba de su final; y sin nadie, no hay equipo', () => {
  const finals = [{ cup: 'luna', who: ['a', 'b'], won: ['a'] }, { cup: 'cometa', who: ['c', 'd', 'e'], won: ['c'] }, { cup: 'estrella', who: ['f', 'g'], won: ['g'] }], order = ['e', 'a', 'f', 'd', 'b', 'c', 'g'];
  assert.deepEqual(teamLeads(finals, { here: order, order }), [{ cup: 'luna', lead: 'a', instead: null }, { cup: 'cometa', lead: 'c', instead: null }, { cup: 'estrella', lead: 'g', instead: null }]);
  assert.deepEqual(teamLeads(finals, { here: ['a', 'b', 'd', 'e', 'f'], order }), [{ cup: 'luna', lead: 'a', instead: null }, { cup: 'cometa', lead: 'e', instead: 'c' }, { cup: 'estrella', lead: 'f', instead: 'g' }]);
  assert.deepEqual(teamLeads(finals, { here: ['a', 'd'], order }).map(({ cup }) => cup), ['luna', 'cometa'], 'si no queda nadie de su final, esa copa no tiene equipo');
  assert.deepEqual(teamLeads([{ cup: 'luna', who: ['a', 'b'], won: [] }, { cup: 'cometa', who: ['c', 'd'], won: null }], { here: order, order }), [], 'una copa que no ha ganado nadie no lleva equipo');
});

test('el reparto: todas las personas presentes en un equipo y solo en uno, y una persona más como mucho; con 19, 7, 6 y 6', () => {
  for (let people = 8; people <= 40; people++) for (let seed = 1; seed <= 4; seed++) {
    const { order, here, leads } = group(people), teams = makeTeams(createRng(seed), leads, { here, order }), sizes = sizesOf(teams);
    assert.deepEqual(teams.flatMap(({ lead, crew }) => [lead, ...crew]).sort(), [...here].sort(), `${people}: nadie se queda sin equipo ni está en dos`);
    assert.ok(sizes[0] - sizes.at(-1) <= 1, `${people}: ${sizes}`);
    assert.deepEqual(teams.map(({ crew, ...rest }) => rest), leads, 'los equipos salen en el orden de las copas y con quien los lleva');
  }
  const of = (people) => { const { order, here, leads } = group(people); return sizesOf(makeTeams(createRng(5), leads, { here, order })); };
  assert.deepEqual([8, 11, 12, 15, 19, 25, 28, 40].map(of), [[4, 4], [6, 5], [4, 4, 4], [5, 5, 5], [7, 6, 6], [9, 8, 8], [10, 9, 9], [14, 13, 13]]);
  // solo entra quien está: quien se ha ido, no; y quien ha llegado después de repartir las copas, sí
  const { order, leads } = group(19), here = [...order.filter((id) => id !== 't7' && id !== 't12'), 'nueva', 'nuevo'], teams = makeTeams(createRng(9), leads, { here, order });
  assert.deepEqual(teams.flatMap(({ lead, crew }) => [lead, ...crew]).sort(), [...here].sort());
});

test('el reparto: con la misma semilla sale lo mismo y con otra, otro; y el equipo grande y los sitios de la lista no dicen quién va mejor', () => {
  const { order, here, leads } = group(19), made = (seed) => makeTeams(createRng(seed), leads, { here, order });
  assert.deepEqual(made(3), made(3)); assert.notDeepEqual(made(3), made(4));
  const big = [0, 0, 0], first = [];
  for (let seed = 1; seed <= 300; seed++) made(seed).forEach(({ crew }, i) => { if (crew.length === 6) big[i] += 1; first.push(order.indexOf(crew[0])); });
  assert.ok(Math.min(...big) > 60, `el equipo de más gente cae en cualquiera: ${big}`);
  const mean = first.reduce((sum, at) => sum + at, 0) / first.length;
  assert.ok(Math.abs(mean - 9.8) < 1.2, `quien sale el primero de la lista no es ni quien mejor va ni quien peor: ${mean}`); // la media de los 16 que se reparten es 9,75
});

test('el reparto queda igualado: ningún equipo gana mucho más ni mucho menos que otro, lo lleve quien lo lleve', () => {
  const r = createRng(77), { best, worst } = GALAXY.likely, times = 1200;
  /** Cuántas veces gana cada equipo, de cada cien, si cada cual acierta según su sitio en el orden interno. `deal` da los equipos. */
  function share({ order, leads }, deal) {
    const skill = (id) => best - ((best - worst) * order.indexOf(id)) / (order.length - 1), won = leads.map(() => 0);
    let teams;
    for (let n = 0; n < times; n++) {
      if (n % 60 === 0) teams = deal();
      const marks = teams.map(() => ({ lead: [], crew: [] })), ties = [];
      for (let q = 0; q < 5; q++) { const lit = teamLights(teams, Object.fromEntries(order.map((id) => [id, r() < skill(id)]))); teams.forEach(({ cup }, i) => { marks[i].lead.push(Number(lit[cup].lead)); marks[i].crew.push(Number(lit[cup].crew)); }); }
      const played = teams.map(({ lead }, i) => ({ lead, marks: marks[i], ms: r.int(5000, 40_000) }));
      let end = teamRank({ teams: played, questions: 5, r });
      while (end.needsTie) { ties.push(Object.fromEntries(end.needsTie.map((lead) => [lead, { ok: r() < skill(lead), ms: r.int(1000, 9000) }]))); end = teamRank({ teams: played, questions: 5, ties, r }); }
      won[teams.findIndex(({ lead }) => lead === end.won)] += 1;
    }
    return won.map((count) => Math.round((100 * count) / times));
  }
  // Una copa de cada parte del orden, que es como se reparten (§4.6). Es el caso más difícil: en un torneo de verdad, quien gana una copa suele ir mejor de lo que
  // dice su sitio, y sale más igualado (§24.10).
  for (const [people, at] of [[8, [1, 5]], [11, [1, 7]], [12, [1, 5, 9]], [19, [1, 8, 15]], [28, [1, 11, 21]], [40, [2, 15, 29]]]) {
    const made = group(people, at), won = share(made, () => makeTeams(r, made.leads, made)), [least, most] = made.leads.length === 2 ? [40, 60] : [17, 50];
    assert.ok(Math.min(...won) >= least && Math.max(...won) <= most, `${people} personas: ${won} %`);
  }
  // Para comparar: en fila, quienes mejor van con quien mejor va
  const made = group(19, [1, 8, 15]), rest = made.order.filter((id) => !made.leads.some(({ lead }) => lead === id)), won = share(made, () => made.leads.map((one, i) => ({ ...one, crew: rest.slice([0, 6, 11][i], [6, 11, 16][i]) })));
  assert.ok(won[0] > 60 && won[2] < 15, `sin repartir: ${won} %`);
});

test('quien llega con los equipos hechos va al que tenga menos gente', () => {
  const teams = [{ cup: 'luna', crew: ids(6) }, { cup: 'cometa', crew: ids(5, 10) }, { cup: 'estrella', crew: ids(5, 20) }], got = new Set();
  for (let seed = 1; seed <= 40; seed++) got.add(teamFor(createRng(seed), teams));
  assert.deepEqual([...got].sort(), ['cometa', 'estrella']);
  assert.equal(teamFor(createRng(1), [{ cup: 'luna', crew: [] }, { cup: 'cometa', crew: ['a'] }]), 'luna');
});

test('la luz del equipo: al menos la mitad de quienes están, sin contar a quien lo lleva, con equipos de 3, 6 y 13', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 12, 13].map(halfOf), [1, 1, 2, 2, 3, 3, 4, 6, 7]);
  for (const size of [3, 5, 6, 13]) for (let right = 0; right <= size; right++) {
    const one = { cup: 'luna', lead: 'a', crew: ids(size) }, two = { cup: 'cometa', lead: 'b', crew: ids(size, 50) };
    const did = { a: true, b: false, ...Object.fromEntries(one.crew.map((id, i) => [id, i < right])), ...Object.fromEntries(two.crew.map((id) => [id, true])) };
    assert.deepEqual(teamLights([one, two], did), { luna: { lead: true, crew: right >= size / 2 }, cometa: { lead: false, crew: true } }, `${right} de ${size}`);
  }
});

test('quién cuenta: quien no contesta la tiene en blanco, se haya ido o no; y desde la siguiente ya no cuenta, hasta que vuelva', () => {
  const who = ['a', 'b', 'c'], here = who, on = (right, here, absent) => teamCount(who, { right, here, absent });
  assert.deepEqual(on({ a: true, b: false }, here), { did: { a: true, b: false, c: false }, absent: [] }, 'está y la deja en blanco');
  assert.deepEqual(on({ a: true, b: false }, ['a', 'b']), { did: { a: true, b: false, c: false }, absent: ['c'] }, 'se desconecta sin contestar: esa le cuenta');
  assert.deepEqual(on({ a: true, b: false }, ['a', 'b'], ['c']), { did: { a: true, b: false }, absent: ['c'] }, 'sigue fuera: ya no');
  assert.deepEqual(on({ a: true, b: false }, here, ['c']), { did: { a: true, b: false }, absent: [] }, 'vuelve sin llegar a contestar: cuenta desde la siguiente');
  assert.deepEqual(on({ a: true, b: false, c: true }, here, ['c']).did.c, true, 'si vuelve a tiempo, esa le vale');
  assert.deepEqual(on({ a: true, b: true, c: true }, ['a', 'b']), { did: { a: true, b: true, c: true }, absent: [] }, 'contestar y cerrar no saca a nadie de la siguiente');
});

test('cerrar la pestaña cuando no se sabe no da la luz del equipo', () => {
  const teams = [{ cup: 'luna', lead: 'a', crew: ids(6) }, { cup: 'cometa', lead: 'b', crew: ids(6, 10) }], who = teams.flatMap(({ lead, crew }) => [lead, ...crew]), right = Object.fromEntries(who.filter((id) => id !== 'a').map((id) => [id, true]));
  const first = teamCount(who, { right, here: who.filter((id) => id !== 'a') });
  assert.deepEqual(teamLights(teams, first.did).luna, { lead: false, crew: true });
  assert.deepEqual(teamLights(teams, teamCount(who, { right, here: Object.keys(right), absent: first.absent }).did).luna, { lead: true, crew: true }, 'si sigue sin estar, va con la de su equipo');
});

test('la luz del equipo: dejarla en blanco es no acertar, y quien no está ni suma ni resta', () => {
  const teams = [{ cup: 'luna', lead: 'a', crew: ids(6) }, { cup: 'cometa', lead: 'b', crew: ids(6, 10) }], all = (list, on) => Object.fromEntries(list.map((id) => [id, on])), luna = (did) => teamLights(teams, { a: true, b: true, ...all(teams[1].crew, true), ...did }).luna.crew;
  assert.equal(luna({ ...all(ids(3), true), ...all(ids(3, 4), false) }), true, '3 de 6');
  assert.equal(luna({ ...all(ids(2), true), ...all(ids(4, 3), false) }), false, '2 de 6');
  assert.equal(luna({ ...all(ids(2), true), ...all(ids(2, 3), false) }), true, '2 de los 4 que están');
  // Quien lleva el equipo y no está, o no contesta sin estar: su luz va con la de su equipo hasta que vuelva
  assert.deepEqual(teamLights(teams, { b: false, ...all(teams[0].crew, true), ...all(teams[1].crew, false) }), { luna: { lead: true, crew: true }, cometa: { lead: false, crew: false } });
  assert.deepEqual(teamLights(teams, { b: true, ...all(teams[0].crew, false), ...all(teams[1].crew, true) }), { luna: { lead: false, crew: false }, cometa: { lead: true, crew: true } });
});

test('la luz del equipo: con uno o dos contando se sabría quién ha fallado, así que es la misma para todos', () => {
  const teams = [{ cup: 'luna', lead: 'a', crew: ['c', 'd'] }, { cup: 'cometa', lead: 'b', crew: ['e', 'f', 'g'] }], crew = (did) => { const lit = teamLights(teams, { a: true, b: true, ...did }); assert.equal(lit.luna.crew, lit.cometa.crew); return lit.luna.crew; };
  assert.equal(crew({ c: false, d: false, e: true, f: true, g: true }), true, '3 de 5 entre todos: la de Luna no dice que han fallado las dos');
  assert.equal(crew({ c: true, d: true, e: false, f: false, g: false }), false, '2 de 5');
  assert.equal(crew({ c: true, d: false, e: false }), false, '1 de 3, y las demás no están');
  assert.equal(crew({ c: false, d: false }), true, 'con dos personas en total se enciende: no dice nada y no cambia quién gana');
  assert.equal(crew({}), true);
  // y al revés: mientras en todos cuenten GALAXY.minCrew o más, cada equipo tiene la suya
  const full = [{ cup: 'luna', lead: 'a', crew: ids(3) }, { cup: 'cometa', lead: 'b', crew: ids(3, 4) }], lit = teamLights(full, { a: true, b: true, t1: false, t2: false, t3: true, t4: true, t5: true, t6: false });
  assert.equal(GALAXY.minCrew, 3); assert.deepEqual([lit.luna.crew, lit.cometa.crew], [false, true]);
});

test('quién gana: el equipo con más luces, y la última vale doble', () => {
  const luna = { lead: 'a', marks: { lead: [1, 1, 1, 1, 0], crew: [1, 1, 1, 1, 0] }, ms: 20_000 }, cometa = { lead: 'b', marks: { lead: [1, 1, 1, 0, 1], crew: [1, 1, 0, 1, 1] }, ms: 30_000 };
  assert.deepEqual([teamTotal(luna.marks, 5), teamTotal(cometa.marks, 5)], [8, 10]);
  assert.deepEqual(teamRank({ teams: [luna, cometa], questions: 5 }), { won: 'b', needsTie: null, tied: [], coin: false });
  assert.equal(teamTotal({ lead: [1, 1, 1], crew: [1, 1, 1] }, 3), 8, 'con tres preguntas, 8 luces por equipo');
});

test('quién gana: con empate, una pregunta más solo entre quienes llevan esos equipos, y las reglas del duelo si siguen igual', () => {
  const team = (lead, mine, crew, ms) => ({ lead, marks: { lead: mine, crew }, ms });
  const a = team('a', [1, 1, 1, 1, 1], [1, 1, 1, 0, 0], 30_000), b = team('b', [1, 1, 1, 0, 1], [1, 1, 0, 0, 1], 20_000), c = team('c', [1, 0, 0, 0, 0], [1, 0, 0, 0, 0], 10_000), teams = [a, b, c], rank = (more) => teamRank({ teams, questions: 5, r: createRng(4), ...more });
  assert.deepEqual([teamTotal(a.marks, 5), teamTotal(b.marks, 5)], [9, 9]);
  assert.deepEqual(rank(), { won: null, needsTie: ['a', 'b'], tied: ['a', 'b'], coin: false }, 'quien no empata no juega el desempate');
  assert.equal(rank({ ties: [{ a: { ok: false, ms: 2000 }, b: { ok: true, ms: 9000 } }] }).won, 'b');
  assert.equal(rank({ ties: [{ a: { ok: true, ms: 2000 }, b: { ok: true, ms: 9000 } }] }).won, 'a', 'si aciertan los dos, quien ha tardado menos');
  assert.deepEqual(rank({ ties: [{ a: { ok: false, ms: 2000 }, b: { ok: false, ms: 1000 } }] }).needsTie, ['a', 'b'], 'si no acierta nadie, otra');
  assert.equal(rank({ ties: [{ a: { ok: false, ms: 1 }, b: { ok: false, ms: 1 } }, { a: { ok: false, ms: 1 }, b: { ok: false, ms: 1 } }] }).won, 'a', 'y si siguen igual, quien lleva más luces suyas: 6 contra 5');
  assert.equal(rank({ over: true }).won, 'a', 'si el profe la cierra en el empate, lo mismo, sin más preguntas');
  assert.equal(teamRank({ teams: [a, { ...a, lead: 'b', ms: 20_000 }], questions: 5, over: true }).won, 'b', 'mismas luces suyas: menos tiempo');
  const flip = teamRank({ teams: [a, { ...a, lead: 'b' }], questions: 5, over: true, r: createRng(1) });
  assert.equal(flip.coin, true); assert.ok(['a', 'b'].includes(flip.won));
});

test('el orden de un duelo de siempre no cambia: las luces del equipo solo cuentan si van', () => {
  const people = [{ id: 'a', marks: [1, 0, 1], ms: 9000 }, { id: 'b', marks: [1, 1, 0], ms: 8000 }];
  assert.deepEqual(duelRank({ people, questions: 3, passes: 1, over: true }), duelRank({ people: people.map((one) => ({ ...one, plus: 0 })), questions: 3, passes: 1, over: true }));
  assert.deepEqual(duelRank({ people, questions: 3, passes: 1, over: true }).won, ['a']);
});

test('las preguntas: la Copa Galaxia pide las suyas y las de su desempate, y sin ella se piden las de siempre', () => {
  const one = { roundsLeague: 3, roundsCup: 2, questions: 5 }, without = shortsNeeded(one);
  assert.equal(shortsNeeded({ ...one, galaxy: false }), without);
  assert.ok(shortsNeeded({ ...one, galaxy: true }) > without);
});

test('las cuentas: contestar en la Copa Galaxia da lo de siempre, y no es ni un duelo, ni una ronda, ni una mención', () => {
  const lines = (marks) => marks.map((on, index) => ({ index, pack: 'espacio', type: 'multiple', long: false, correct: Boolean(on), ms: 3000, blank: false, difficulty: 2 }));
  const duel = { id: 'r1d1', rule: 'league', special: null, cup: null, passes: 1, questions: 3, who: ['a', 'b'], marks: { a: [1, 1, 0], b: [0, 1, 0] }, answers: { a: lines([1, 1, 0]), b: lines([0, 1, 0]) }, won: ['a'], tie: false, tied: [], comeback: [], bridge: null };
  const galaxy = { ...duel, id: 'cg', rule: 'galaxy', who: ['a', 'b'], marks: { a: [1, 1, 1], b: [1, 1, 1] }, answers: { a: lines([1, 1, 1]), b: lines([1, 1, 1]) }, won: ['b'], tie: true, tied: ['a', 'b'], comeback: ['b'] };
  const plain = tallyOf('a', [duel]), both = tallyOf('a', [duel, galaxy]);
  assert.deepEqual([both.duels, both.rounds, both.comebacks], [plain.duels, plain.rounds, plain.comebacks], 'no es ni otro duelo ni otra ronda');
  assert.equal(both.lights, plain.lights + lightsOf([1, 1, 1], 3)); assert.deepEqual([both.asked, both.answered], [plain.asked + 3, plain.answered + 3]);
  assert.deepEqual(both.answers.slice(plain.answers.length), Array(3).fill({ correct: true, difficulty: 2, crowd: false }), 'se paga por acertar, y no cuenta como preguntas de la grada');
  const people = [{ id: 'a', late: false, cup: 'luna' }, { id: 'b', late: false, cup: 'luna' }];
  assert.deepEqual(summaryOf({ people, duels: [duel, galaxy], lights: [] }), summaryOf({ people, duels: [duel], lights: [] }), 'las menciones salen de los duelos');
  assert.ok(TOURNAMENT_PRIZES.galaxyCoins <= TOURNAMENT_PRIZES.cupCoins / 2 && TOURNAMENT_PRIZES.galaxyPerDay === 1, 'modestas, y una vez al día');
});
