// Escalera estelar (docs/ESCALERA.md §4.3-§4.5): reglas puras del servidor. La escalera (subir, caer, plantarse), el plan de
// dificultades y los tres comodines, con miles de tiradas: Lumi nunca miente y el público nunca deja fuera a la buena.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_IDS, GRADES, LADDER, ladderCoins, ladderPoints, ladderSafeStep } from '../../shared/constants.js';
import { VIEWS_VERSION } from '../../shared/version.js';
import { createRng } from '../../server/lib/rng.js';
import { applyLifeline, canWalk, crowdVotes, halfRemoves, ladderAnswer, ladderPlan, lumiSays, newLadder, settleLadder, sustainedTable } from '../../server/services/solo/ladder.js';
import { LADDER_RULES, MODE_RULES, SOLO_RULES, inactivityMsOf } from '../../server/services/solo/rules.js';
import { MISSIONS_BY_ID, isEligible } from '../../server/data/missions.js';
import { ACHIEVEMENTS_BY_ID } from '../../server/data/achievements.js';
import { GAME_EVENTS } from '../../server/services/events.js';

const N = 10_000;
const POSITIONS = [0, 1, 2, 3];
const tiers = (plan) => [plan.slice(0, 5), plan.slice(5, 10), plan.slice(10)].map((tier) => { assert.equal(new Set(tier).size, 1); return tier[0]; });
const game = (table = 2) => ({ score: 0, ladder: newLadder(table) });
/** Una pregunta al azar con `standing` respuestas en pie: { d, correct, eliminated, shown }. */
function randomView(rng, d, standing) {
  const correct = rng.int(0, 3);
  return { d, correct, eliminated: rng.sample(POSITIONS.filter((at) => at !== correct), 4 - standing).sort(), shown: [] };
}
const near = (got, expected, margin = 0.02) => assert.ok(Math.abs(got - expected) <= margin, `esperaba ${expected} ± ${margin} y salió ${got.toFixed(4)}`);

// ───────────────────────── el modo ─────────────────────────

test('reglas del modo: 15 preguntas de cuatro opciones, sin reloj, sin vidas, sin comodines de inventario y media hora de espera', () => {
  const rules = MODE_RULES.ladder;
  assert.deepEqual(rules, {
    total: 15, timer: false, clockMs: null, lives: null, choosePacks: true, adaptive: false, powerups: false, earlyFinish: true,
    perfectBonus: false, only: 'multiple', inactivityMs: 30 * 60_000, views: 4,
  });
  assert.ok(MODE_RULES.ladder.views <= Number(VIEWS_VERSION), 'las pantallas de esta versión saben jugarlo');
  assert.equal(inactivityMsOf('ladder'), 30 * 60_000);
  assert.equal(inactivityMsOf('classic'), SOLO_RULES.inactivityMs, 'los demás modos, como siempre');
  assert.ok(GAME_EVENTS.includes('ladder_end'));
  assert.deepEqual(Object.keys(LADDER_RULES.crowd).map(Number), DIFFICULTY_IDS);
});

// ───────────────────────── la escalera ─────────────────────────

test('tabla de premios: cada acierto sube un peldaño con sus puntos, y la cima termina la partida', () => {
  for (const table of DIFFICULTY_IDS) {
    const state = game(table);
    for (let step = 1; step <= LADDER.steps; step++) {
      const before = state.score;
      const points = ladderAnswer(state, true);
      assert.equal(state.ladder.step, step);
      assert.equal(state.score, ladderPoints(table, step));
      assert.equal(points, state.score - before, 'los puntos de la respuesta son lo que sube la puntuación');
      assert.equal(state.ladder.cleanStep, step, 'sin comodines, todos los peldaños son limpios');
      assert.equal(state.ladder.outcome, step === LADDER.steps ? 'top' : null);
      assert.equal(canWalk(state), step < LADDER.steps);
    }
    assert.equal(state.ladder.finalStep, LADDER.steps);
    assert.equal(ladderCoins(table, state.ladder.finalStep), LADDER.coins[table].at(-1));
  }
  assert.equal(ladderPoints(4, 15), SOLO_RULES.maxWeeklyPointsPerGame, 'la cima de Experto es justo el tope semanal por partida');
});

test('fallar: se cae a la última estación pasada (0, 5 o 10) y se puntúa con ella', () => {
  for (const table of DIFFICULTY_IDS) {
    for (let step = 0; step < LADDER.steps; step++) {
      const state = game(table);
      for (let i = 0; i < step; i++) ladderAnswer(state, true);
      assert.equal(ladderAnswer(state, false), 0, 'un fallo no suma puntos');
      const safe = step >= 10 ? 10 : step >= 5 ? 5 : 0;
      assert.equal(ladderSafeStep(step), safe);
      assert.deepEqual([state.ladder.outcome, state.ladder.finalStep, state.ladder.step], ['fell', safe, step], 'guarda hasta dónde llegó y con qué peldaño cobra');
      assert.equal(state.score, ladderPoints(table, safe));
      assert.equal(canWalk(state), false, 'una vez caído ya no se puede plantar');
      assert.ok(ladderCoins(table, safe) <= ladderCoins(table, step), 'caer nunca paga más que plantarse');
    }
  }
});

test('plantarse: cobra el último peldaño superado; sin ninguno no se puede', () => {
  const state = game(3);
  assert.equal(canWalk(state), false);
  for (let i = 0; i < 7; i++) ladderAnswer(state, true);
  assert.equal(canWalk(state), true);
  settleLadder(state, 'walked');
  assert.deepEqual([state.ladder.outcome, state.ladder.finalStep, state.score], ['walked', 7, ladderPoints(3, 7)]);
  assert.equal(canWalk(state), false);
});

test('peldaños limpios: dejan de contar al gastar el primer comodín', () => {
  const state = game(1);
  for (let i = 0; i < 4; i++) ladderAnswer(state, true);
  state.ladder.used.push('crowd');
  for (let i = 0; i < 3; i++) ladderAnswer(state, true);
  assert.deepEqual([state.ladder.step, state.ladder.cleanStep], [7, 4]);
});

// ───────────────────────── el plan de dificultades ─────────────────────────

test('plan por dificultad elegida: 1-5 a la de salida, 6-10 una más y 11-15 dos más, sin pasar de Experto y sea cual sea el curso', () => {
  for (const grade of GRADES) {
    assert.deepEqual(tiers(ladderPlan({ difficulty: 1, grade })), [1, 2, 3]);
    assert.deepEqual(tiers(ladderPlan({ difficulty: 2, grade })), [2, 3, 4]);
    assert.deepEqual(tiers(ladderPlan({ difficulty: 3, grade })), [3, 4, 4]);
    assert.deepEqual(tiers(ladderPlan({ difficulty: 4, grade })), [4, 4, 4]);
  }
});

test('plan con la Automática: sale del nivel del curso y solo 5.º y 6.º llegan a Experto', () => {
  const byGrade = { 1: [1, 2, 3], 2: [1, 2, 3], 3: [2, 3, 3], 4: [2, 3, 3], 5: [3, 4, 4], 6: [3, 4, 4] };
  for (const grade of GRADES) {
    const plan = ladderPlan({ difficulty: 'auto', grade });
    assert.equal(plan.length, LADDER.steps);
    assert.deepEqual(tiers(plan), byGrade[grade], `curso ${grade}`);
  }
});

test('plan con dificultades apagadas por el profe: cada tramo juega la encendida más alta que no supera la suya', () => {
  assert.deepEqual(tiers(ladderPlan({ difficulty: 2, grade: 3, allowed: [1, 2, 3] })), [2, 3, 3], 'sin Experto');
  assert.deepEqual(tiers(ladderPlan({ difficulty: 2, grade: 3, allowed: [1, 2, 4] })), [2, 2, 4], 'sin Difícil: el tramo de en medio se queda abajo');
  assert.deepEqual(tiers(ladderPlan({ difficulty: 1, grade: 6, allowed: [1] })), [1, 1, 1], 'solo Fácil');
  assert.deepEqual(tiers(ladderPlan({ difficulty: 'auto', grade: 5, allowed: [1, 2, 4] })), [2, 4, 4]);
  assert.deepEqual(tiers(ladderPlan({ difficulty: 'auto', grade: 4, allowed: [1, 3, 4] })), [1, 3, 3], 'la Automática de 4.º no ve Experto aunque esté encendida');
});

test('paquetes de profe: la tabla baja a la que sus preguntas sostienen, y el plan sale de ahí', () => {
  const pack = (counts) => Object.entries(counts).flatMap(([d, n]) => Array.from({ length: n }, () => ({ d: Number(d) })));
  assert.equal(sustainedTable(4, pack({ 1: 20 })), 1, 'nadie cobra la tabla de Experto con preguntas fáciles');
  assert.equal(sustainedTable(3, pack({ 1: 5, 2: 5, 3: 5 })), 1);
  assert.equal(sustainedTable(3, pack({ 1: 5, 2: 5, 3: 10 })), 2, '15 de Media o más');
  assert.equal(sustainedTable(3, pack({ 1: 2, 3: 15 })), 3);
  assert.equal(sustainedTable(2, pack({ 3: 30 })), 2, 'nunca sube por encima de la elegida');
  assert.equal(sustainedTable(1, pack({ 1: 15 })), 1);
  assert.deepEqual(tiers(ladderPlan({ difficulty: 4, grade: 3, table: 1 })), [1, 2, 3], 'el plan se rehace desde la tabla nueva');
  assert.deepEqual(tiers(ladderPlan({ difficulty: 'auto', grade: 3, table: 1 })), [1, 2, 3]);
  assert.deepEqual(tiers(ladderPlan({ difficulty: 'auto', grade: 5, table: 2, allowed: [1, 2, 3] })), [2, 3, 3]);
});

// ───────────────────────── Mitad ─────────────────────────

test('Mitad: deja siempre dos respuestas en pie, la buena y una mala, y nunca quita la buena', () => {
  const rng = createRng('mitad');
  const kept = [0, 0, 0, 0];
  for (let n = 0; n < N; n++) {
    for (const standing of [4, 3]) {
      const view = randomView(rng, rng.int(1, 4), standing);
      const removed = halfRemoves(view, rng);
      assert.equal(removed.length, standing - 2, 'quita dos, o una si Lumi ya había descartado otra');
      assert.ok(!removed.includes(view.correct));
      assert.ok(removed.every((at) => !view.eliminated.includes(at)), 'no vuelve a quitar una ya tachada');
      assert.deepEqual(removed, [...removed].sort());
      const left = POSITIONS.filter((at) => !view.eliminated.includes(at) && !removed.includes(at));
      assert.equal(left.length, 2);
      assert.ok(left.includes(view.correct));
      if (standing === 4) kept[(left.find((at) => at !== view.correct) - view.correct + 4) % 4] += 1;
    }
  }
  for (const offset of [1, 2, 3]) near(kept[offset] / N, 1 / 3, 0.03); // la mala que se queda es cualquiera: su sitio no da pistas
  assert.deepEqual(halfRemoves({ d: 1, correct: 2, eliminated: [0, 3], shown: [] }, rng), [], 'con dos en pie no hay nada que quitar');
});

// ───────────────────────── El público ─────────────────────────

test('El público: suma 100, no vota a las tachadas, la buena está siempre entre las dos más votadas y no hay empates arriba', () => {
  const rng = createRng('publico');
  for (const d of DIFFICULTY_IDS) {
    const rules = LADDER_RULES.crowd[d];
    const close = LADDER_RULES.crowdCloseLead;
    for (const standing of [4, 3, 2]) {
      let top = 0, tightRight = 0, tightWrong = 0;
      const byLead = {};
      for (let n = 0; n < N; n++) {
        const view = randomView(rng, d, standing);
        const votes = crowdVotes(view, rng);
        assert.equal(votes.length, 4);
        assert.ok(votes.every((v) => Number.isInteger(v) && v >= 0), `votos raros: ${votes}`);
        assert.equal(votes.reduce((sum, v) => sum + v, 0), 100, `no suman 100: ${votes}`);
        assert.ok(view.eliminated.every((at) => votes[at] === 0), `vota a una tachada: ${votes}`);
        const order = POSITIONS.filter((at) => !view.eliminated.includes(at)).sort((a, b) => votes[b] - votes[a]);
        assert.ok(order.every((at) => votes[at] > 0), 'todas las que siguen en pie reciben algún voto');
        assert.ok(order.slice(0, 2).includes(view.correct), `la buena no está entre las dos más votadas: ${votes} (${view.correct})`);
        assert.ok(votes[order[0]] > votes[order[1]], `empate arriba: ${votes}`);
        if (order.length > 2) assert.ok(votes[order[1]] > votes[order[2]], `la tercera alcanza a la segunda: ${votes}`);
        const lead = votes[order[0]] - votes[order[1]];
        const tight = lead <= close[1];
        if (order[0] === view.correct) {
          top += 1;
          if (tight) { tightRight += 1; assert.ok(lead >= close[0], `ventaja al acertar por poco fuera de lo previsto: ${lead}`); }
          else assert.ok(lead >= rules.lead[0] && lead <= rules.lead[1], `ventaja al acertar fuera de lo previsto: ${lead}`);
        } else {
          tightWrong += 1;
          assert.ok(lead >= close[0] && lead <= close[1], `cuando se equivoca gana por poco: ${lead}`);
        }
        byLead[lead] ??= [0, 0];
        byLead[lead][order[0] === view.correct ? 0 : 1] += 1;
      }
      near(top / N, rules.right);
      // Una votación igualada no delata nada: la más votada sigue siendo la buena más de la mitad de las veces (y lo mismo
      // con cada ventaja), así que «si van igualadas, es la segunda» acierta MENOS que seguir a la más votada.
      const tight = tightRight + tightWrong;
      assert.ok(tightRight / tight > 0.53 && tightRight / tight < 0.67, `con el público igualado, la más votada acierta ${(100 * tightRight / tight).toFixed(1)} %`);
      for (const [lead, [right, wrong]] of Object.entries(byLead)) assert.ok(right > wrong * 0.9, `la ventaja ${lead} delata a la segunda: ${right} aciertos, ${wrong} fallos`);
      const trick = (top - tightRight + tightWrong) / N;
      assert.ok(trick < rules.right - 0.01, `«si van igualadas, la segunda» acierta ${(100 * trick).toFixed(1)} %: más que seguir a la más votada`);
    }
  }
  for (const d of DIFFICULTY_IDS) {
    const { right, close: p, lead } = LADDER_RULES.crowd[d];
    assert.ok(right * p > 1 - right, 'acertando gana por poco más veces de las que se equivoca');
    assert.ok(lead[0] > LADDER_RULES.crowdCloseLead[1], 'ganar con holgura no se confunde con ganar por poco');
  }
  const rights = DIFFICULTY_IDS.map((d) => LADDER_RULES.crowd[d].right);
  assert.deepEqual(rights, [...rights].sort((a, b) => b - a), 'acierta más en Fácil que en Experto');
  assert.ok(rights.every((p) => p > 0.5 && p < 1));
});

test('El público no contradice a Lumi cuando ya ha dicho cuál es', () => {
  const rng = createRng('publico-lumi');
  for (let n = 0; n < N; n++) {
    const view = randomView(rng, 4, rng.pick([4, 2]));
    view.shown = [{ id: 'lumi', kind: 'sure', option: view.correct, line: 0 }];
    const votes = crowdVotes(view, rng);
    assert.equal(votes.indexOf(Math.max(...votes)), view.correct);
  }
});

// ───────────────────────── Llamada a Lumi ─────────────────────────

test('Lumi: jamás descarta la buena ni afirma una mala, y sabe más en Fácil que en Experto', () => {
  const rng = createRng('lumi');
  for (const d of DIFFICULTY_IDS) {
    for (const standing of [4, 3, 2]) {
      const count = { sure: 0, discard: 0, unsure: 0 };
      const lines = new Set();
      for (let n = 0; n < N; n++) {
        const view = randomView(rng, d, standing);
        const said = lumiSays(view, rng);
        count[said.kind] += 1;
        lines.add(said.line);
        assert.ok(Number.isInteger(said.line) && said.line >= 0 && said.line < LADDER_RULES.lumiLines);
        if (said.kind === 'sure') assert.equal(said.option, view.correct, 'Lumi afirma una mala');
        else if (said.kind === 'discard') {
          assert.notEqual(said.option, view.correct, 'Lumi descarta la buena');
          assert.ok(POSITIONS.includes(said.option) && !view.eliminated.includes(said.option), 'descarta una que ya no estaba en pie');
          assert.ok(standing > 2, 'con dos en pie, descartar la otra sería decir la respuesta');
        } else {
          assert.equal(said.option, null);
          assert.equal(standing, 2, 'solo duda sin dar pista cuando quedan dos');
        }
      }
      near(count.sure / N, (standing === 2 ? LADDER_RULES.lumiKnowsOfTwo : LADDER_RULES.lumiKnows)[d]);
      assert.equal(count.sure + count.discard + count.unsure, N);
      assert.equal(lines.size, LADDER_RULES.lumiLines);
    }
  }
  for (const table of [LADDER_RULES.lumiKnows, LADDER_RULES.lumiKnowsOfTwo]) {
    const odds = DIFFICULTY_IDS.map((d) => table[d]);
    assert.deepEqual(odds, [...odds].sort((a, b) => b - a));
  }
});

// ───────────────────────── los tres juntos ─────────────────────────

/** Estado mínimo con una pregunta en curso, como el que maneja el motor. */
function playing(rng, d = rng.int(1, 4)) {
  const correct = rng.int(0, 3);
  return { state: { ladder: newLadder(2), current: { key: { t: 'multiple', correct, order: [0, 1, 2, 3] }, eliminated: [], shown: [] } }, q: { d }, correct };
}
const ORDERS = [['half', 'crowd', 'lumi'], ['half', 'lumi', 'crowd'], ['crowd', 'half', 'lumi'], ['crowd', 'lumi', 'half'], ['lumi', 'half', 'crowd'], ['lumi', 'crowd', 'half']];

test('los tres comodines en la misma pregunta, en cualquier orden, se respetan entre sí', () => {
  const rng = createRng('juntos');
  for (const order of ORDERS) {
    for (let n = 0; n < 2000; n++) {
      const { state, q, correct } = playing(rng);
      const cur = state.current;
      for (const id of order) {
        const before = [...cur.eliminated];
        const lumiSure = cur.shown.some((entry) => entry.id === 'lumi' && entry.kind === 'sure');
        const effect = applyLifeline(state, id, q, rng);
        assert.equal(effect.id, id);
        assert.equal(cur.shown.at(-1), effect, 'lo enseñado se guarda para repintarlo');
        assert.ok(!cur.eliminated.includes(correct), `${order}: se ha tachado la buena`);
        assert.deepEqual(cur.eliminated, [...new Set(cur.eliminated)].sort(), 'tachadas sin repetir y en orden');
        assert.ok(before.every((at) => cur.eliminated.includes(at)), 'lo tachado no vuelve');
        if (id === 'crowd') {
          assert.ok(before.every((at) => effect.votes[at] === 0), `${order}: el público vota a una tachada`);
          assert.equal(effect.votes.reduce((sum, v) => sum + v, 0), 100);
          if (lumiSure) assert.equal(effect.votes.indexOf(Math.max(...effect.votes)), correct, `${order}: el público contradice a Lumi`);
        }
        if (id === 'lumi' && effect.kind === 'sure') assert.equal(effect.option, correct);
        if (id === 'lumi' && effect.kind === 'discard') assert.ok(!before.includes(effect.option) && effect.option !== correct);
        if (id === 'half') assert.ok(effect.removed.every((at) => !before.includes(at) && at !== correct));
      }
      assert.deepEqual(state.ladder.used, order);
      assert.deepEqual(cur.shown.map((entry) => entry.id), order);
      assert.equal(cur.eliminated.length, 2, `${order}: al final quedan dos en pie`);
      // Lo que el público enseñó sigue valiendo para lo que queda en pie: sus dos más votadas no se tachan después.
      const { votes } = cur.shown.find((entry) => entry.id === 'crowd');
      const top = POSITIONS.filter((at) => votes[at] > 0).sort((a, b) => votes[b] - votes[a]).slice(0, 2);
      assert.ok(top.includes(correct) && top.every((at) => !cur.eliminated.includes(at)), `${order}: se ha tachado una de las dos más votadas`);
    }
  }
});

test('con el público delante, ni Mitad ni Lumi tachan a la otra más votada: sería decir la respuesta', () => {
  const rng = createRng('rival');
  for (let n = 0; n < N; n++) {
    const { state, q, correct } = playing(rng);
    const { votes } = applyLifeline(state, 'crowd', q, rng);
    const rival = POSITIONS.filter((at) => at !== correct).sort((a, b) => votes[b] - votes[a])[0];
    const second = applyLifeline(state, n % 2 ? 'half' : 'lumi', q, rng);
    assert.ok(!state.current.eliminated.includes(rival));
    if (second.id === 'half') assert.deepEqual(POSITIONS.filter((at) => !state.current.eliminated.includes(at)).sort(), [correct, rival].sort());
  }
});

test('un comodín que no existe no gasta nada', () => {
  const { state, q } = playing(createRng('raro'));
  assert.throws(() => applyLifeline(state, 'fifty', q), (err) => err.code === 'validation' && err.details.field === 'lifeline');
  assert.deepEqual([state.ladder.used, state.current.shown, state.current.eliminated], [[], [], []]);
});

// ───────────────────────── misión y logros ─────────────────────────

test('misión y logros del modo: existen, miden lo que dicen y la misión no se reparte con el modo apagado', () => {
  const mission = MISSIONS_BY_ID.get('d-escalera-5');
  assert.deepEqual([mission.period, mission.group, mission.kind, mission.target, mission.reward], ['daily', 'modos', 'max', 5, { coins: 50, xp: 40 }]);
  assert.equal(mission.name, 'Sube 5 peldaños en una partida de Escalera estelar');
  assert.equal(mission.events.ladder_end({ step: 7 }), 7);
  const profile = { online: true, packs: 5, wrong: 20 };
  assert.equal(isEligible(mission, { ...profile, modesOff: [] }), true);
  assert.equal(isEligible(mission, { ...profile, modesOff: ['ladder'] }), false);

  const steps = ACHIEVEMENTS_BY_ID.get('escalera-peldanos');
  assert.deepEqual(steps.tiers, [{ target: 5, reward: { coins: 60, gems: 0 } }, { target: 10, reward: { coins: 150, gems: 1 } }, { target: 15, reward: { coins: 400, gems: 4 } }]);
  assert.equal(steps.desc(5), 'Sube 5 peldaños en una partida de Escalera estelar.');
  assert.equal(steps.desc(15), 'Llega a la cima de la Escalera estelar.');
  assert.equal(steps.metric({ counter: (key) => ({ 'best_correct:ladder': 9, 'ach:ladder_best': 12 })[key] ?? 0 }), 12);
  assert.deepEqual(ACHIEVEMENTS_BY_ID.get('escalera-sin-comodines').tiers, [{ target: 1, reward: { coins: 200, gems: 2 } }]);
  assert.deepEqual(ACHIEVEMENTS_BY_ID.get('escalera-cimas').tiers.map((tier) => [tier.target, tier.reward.coins, tier.reward.gems]), [[2, 200, 2], [5, 400, 4], [15, 1000, 10]]);
  for (const id of ['escalera-peldanos', 'escalera-sin-comodines', 'escalera-cimas']) {
    const achievement = ACHIEVEMENTS_BY_ID.get(id);
    assert.equal(achievement.category, 'modos');
    assert.ok(achievement.events.includes('ladder_end'));
    assert.doesNotMatch(`${achievement.name} ${achievement.desc(1)} ${achievement.desc(15)}`, /mill[oó]n|definitiva|50:50/i);
  }
});
