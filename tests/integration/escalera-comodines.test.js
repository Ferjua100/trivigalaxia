// Escalera estelar: los tres comodines por la API (docs/ESCALERA.md §4.5-§4.6). Cada uno por separado, dos veces, los tres en
// la misma pregunta en cualquier orden, sus errores, y que nada de lo que enseñan dice más de lo que el comodín regala.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LADDER } from '../../shared/constants.js';
import { correctAnswerFor } from '../helpers.js';
import { fails, ok, sendAnswer, startGame } from '../solo-kit.js';
import { CURRENT, LEAVE, assertLadderBody, climb, confirm, ladderSetup, lifeline, nextQuestion, standing, startLadder } from '../escalera-kit.js';

const ALL_UNUSED = { half: true, crowd: true, lumi: true };
const ORDERS = [['half', 'crowd', 'lumi'], ['half', 'lumi', 'crowd'], ['crowd', 'half', 'lumi'], ['crowd', 'lumi', 'half'], ['lumi', 'half', 'crowd'], ['lumi', 'crowd', 'half']];
const reasonOf = async (promise, status, code, reason) => {
  const error = await fails(promise, status, code);
  assert.equal(error.details?.reason, reason);
  return error;
};
const use = (client, body) => client.post('/api/games/current/lifeline', body);
const abandon = (client) => ok(client.post('/api/games/current/abandon', LEAVE));

test('Mitad: quita dos incorrectas, que ya no se pueden elegir, y deja la buena y otra', async (t) => {
  const { client } = await ladderSetup(t);
  for (let round = 0; round < 8; round++) {
    const started = await startLadder(client, { difficulty: (round % 4) + 1 });
    const right = correctAnswerFor(started.question);
    const { question, effect, game } = await lifeline(client, started.question, 'half');
    assert.deepEqual(Object.keys(effect), ['id', 'removed']);
    assert.equal(effect.removed.length, 2);
    assert.deepEqual(question.eliminated, effect.removed);
    assert.ok(!effect.removed.includes(right));
    assert.deepEqual(game.ladder.lifelines, { ...ALL_UNUSED, half: false });
    assert.equal(question.seq, started.question.seq, 'la pregunta es la misma');
    assert.deepEqual(question.options, started.question.options);
    // Una tachada no se puede confirmar, y no pasa nada por intentarlo.
    const error = await fails(sendAnswer(client, question, { answer: effect.removed[0] }), 400, 'validation');
    assert.equal(error.details.field, 'answer');
    assert.equal((await ok(client.get(CURRENT))).game.phase, 'question');
    // La otra que queda en pie sí, y es incorrecta de verdad.
    if (round % 2) {
      const fallen = await confirm(client, question, false);
      assert.deepEqual([fallen.result.correct, fallen.result.correctAnswer, fallen.summary.ladder.lifelinesUsed], [false, right, ['half']]);
    } else {
      assert.equal((await confirm(client, question, true)).result.correct, true);
      await abandon(client);
    }
  }
});

test('El público: cuatro porcentajes que suman 100 con la buena entre las dos más votadas; no tacha nada', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  let top = 0;
  const rounds = 24;
  for (let round = 0; round < rounds; round++) {
    const started = await startLadder(client, { difficulty: 1 });
    const { question, effect, game } = await lifeline(client, started.question, 'crowd'); // el kit comprueba la suma y las dos más votadas
    assert.deepEqual(Object.keys(effect), ['id', 'votes']);
    assert.deepEqual(question.eliminated, []);
    assert.ok(effect.votes.every((votes) => votes > 0), 'con las cuatro en pie, todas reciben algún voto');
    assert.deepEqual(game.ladder.lifelines, { ...ALL_UNUSED, crowd: false });
    if (effect.votes.indexOf(Math.max(...effect.votes)) === correctAnswerFor(question)) top += 1;
    await abandon(client);
    srv.services.users.deleteData(id, 'ladder:spent'); // dejarla así no devuelve los comodines (escalera-union.test.js): aquí, a mano
  }
  assert.ok(top >= rounds * 0.7, `en Fácil acierta casi siempre (${top} de ${rounds})`);
});

test('Llamada a Lumi: o dice la buena, o descarta una mala (que queda tachada), y nunca dice nada falso', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const kinds = new Set();
  for (let round = 0; round < 30; round++) {
    const started = await startLadder(client, { difficulty: 4 });
    const right = correctAnswerFor(started.question);
    const { question, effect, game } = await lifeline(client, started.question, 'lumi');
    kinds.add(effect.kind);
    assert.deepEqual(Object.keys(effect), ['id', 'kind', 'option', 'line']);
    assert.deepEqual(game.ladder.lifelines, { ...ALL_UNUSED, lumi: false });
    if (effect.kind === 'sure') {
      assert.equal(effect.option, right);
      assert.deepEqual(question.eliminated, [], 'la resalta la pantalla, pero no tacha las demás');
    } else {
      assert.equal(effect.kind, 'discard', 'con cuatro en pie, si no la sabe descarta una');
      assert.notEqual(effect.option, right);
      assert.deepEqual(question.eliminated, [effect.option]);
      await fails(sendAnswer(client, question, { answer: effect.option }), 400, 'validation');
    }
    await abandon(client);
    srv.services.users.deleteData(id, 'ladder:spent'); // dejarla así no devuelve los comodines (escalera-union.test.js): aquí, a mano
  }
  assert.deepEqual([...kinds].sort(), ['discard', 'sure'], 'en Experto unas veces la sabe y otras no');
});

test('un comodín no se gasta dos veces: ni en la misma pregunta, ni en otra, ni desde otra pestaña', async (t) => {
  const { srv, client } = await ladderSetup(t);
  const other = srv.client({ headers: { cookie: client.cookieHeader() } }); // la misma sesión en otra pestaña
  const started = await startLadder(client);
  for (const id of LADDER.lifelines) {
    const used = await lifeline(client, started.question, id);
    for (const tab of [client, other]) {
      const error = await reasonOf(use(tab, { lifeline: id, seq: started.question.seq }), 409, 'conflict', 'lifeline_used');
      assert.equal(error.message, 'Ese comodín ya lo has gastado en esta partida.');
    }
    const after = await ok(other.get(CURRENT));
    assert.deepEqual(after.question, used.question, 'el segundo intento no cambia nada de lo enseñado');
  }
  const current = await ok(client.get(CURRENT));
  assert.deepEqual(current.game.ladder.lifelines, { half: false, crowd: false, lumi: false });
  assert.deepEqual(current.question.lifelines.map((entry) => entry.id), [...LADDER.lifelines]);

  // En las preguntas siguientes siguen gastados.
  const later = await climb(client, current, 2, { ask: true });
  assert.deepEqual(later.question.lifelines, []);
  for (const id of LADDER.lifelines) await reasonOf(use(client, { lifeline: id, seq: later.question.seq }), 409, 'conflict', 'lifeline_used');
  const end = await ok(client.post('/api/games/current/finish'));
  assert.deepEqual(end.summary.ladder.lifelinesUsed, [...LADDER.lifelines]);
});

test('los tres en la misma pregunta, en cualquier orden: quedan dos en pie, el público no vota a las tachadas y Lumi no miente', async (t) => {
  const { client } = await ladderSetup(t);
  for (const [index, order] of ORDERS.entries()) {
    for (let round = 0; round < 3; round++) {
      const at = await climb(client, await startLadder(client, { difficulty: (index % 4) + 1 }), round, { ask: true });
      const right = correctAnswerFor(at.question);
      let body = at;
      for (const id of order) {
        const before = body.question.eliminated;
        const lumiSure = body.question.lifelines.some((entry) => entry.id === 'lumi' && entry.kind === 'sure');
        body = await lifeline(client, at.question, id);
        const { effect } = body;
        if (id === 'crowd') {
          assert.ok(before.every((position) => effect.votes[position] === 0), `${order}: el público vota a una tachada`);
          assert.ok(standing({ eliminated: before }).every((position) => effect.votes[position] > 0));
          if (lumiSure) assert.equal(effect.votes.indexOf(Math.max(...effect.votes)), right, `${order}: el público contradice a Lumi`);
        }
        if (id === 'lumi' && before.length === 2) assert.ok(['sure', 'unsure'].includes(effect.kind), 'con dos en pie, Lumi no descarta');
        if (id === 'half') assert.equal(before.length + effect.removed.length, 2, 'Mitad quita las que faltan para dejar dos');
      }
      assert.deepEqual(body.question.lifelines.map((entry) => entry.id), order);
      assert.equal(standing(body.question).length, 2, `${order}: quedan dos en pie`);
      assert.ok(standing(body.question).includes(right));
      assert.deepEqual(body.game.ladder.lifelines, { half: false, crowd: false, lumi: false });
      const reloaded = await ok(client.get(CURRENT));
      assert.deepEqual(reloaded.question, body.question, 'al recargar, lo mismo y en el mismo orden');
      const answered = await confirm(client, body.question, true);
      assert.deepEqual([answered.result.correct, answered.game.ladder.step], [true, round + 1]);
      const end = await ok(client.post('/api/games/current/finish'));
      assert.deepEqual(end.summary.ladder.lifelinesUsed, order);
    }
  }
});

test('errores de los comodines: ninguno gasta nada', async (t) => {
  const { client } = await ladderSetup(t);
  await reasonOf(use(client, { lifeline: 'half', seq: 1 }), 404, 'not_found', 'no_game');

  // En otro modo no existen.
  const quick = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const notAllowed = await reasonOf(use(client, { lifeline: 'half', seq: quick.question.seq }), 409, 'conflict', 'not_allowed');
  assert.equal(notAllowed.message, 'Ese comodín solo vale en la Escalera estelar.');
  assert.equal((await ok(client.get(CURRENT))).question.eliminated.length, 0);
  await abandon(client);

  // Antes de la primera pregunta no hay dónde gastarlo.
  await startGame(client, { mode: 'ladder', packIds: ['alfa'], hold: true });
  await reasonOf(use(client, { lifeline: 'crowd', seq: 1 }), 409, 'conflict', 'no_question');
  const first = await nextQuestion(client);
  const { seq } = first.question;

  for (const [body, field] of [
    [{ lifeline: 'fifty', seq }, 'lifeline'], [{ lifeline: 'HALF', seq }, 'lifeline'], [{ seq }, 'lifeline'], [{ lifeline: ['half'], seq }, 'lifeline'],
    [{ lifeline: 'half' }, 'seq'], [{ lifeline: 'half', seq: '1' }, 'seq'], [{ lifeline: 'half', seq: 0 }, 'seq'], [{ lifeline: 'half', seq, gameId: 7 }, 'gameId'],
  ]) {
    const error = await fails(use(client, body), 400, 'validation');
    assert.equal(error.details.field, field, JSON.stringify(body));
  }
  await fails(client.post('/api/games/current/lifeline', '[]', { headers: { 'content-type': 'application/json' } }), 400, 'validation');

  const stale = await reasonOf(use(client, { lifeline: 'half', seq: seq + 5 }), 409, 'conflict', 'not_current');
  assert.equal(stale.details.seq, seq);
  const otherGame = await reasonOf(use(client, { lifeline: 'half', seq, gameId: 'g_otra' }), 409, 'conflict', 'not_current');
  assert.equal(otherGame.details.gameId, first.game.id);

  // Con la pregunta ya confirmada tampoco.
  await confirm(client, first.question, true);
  await reasonOf(use(client, { lifeline: 'half', seq }), 409, 'conflict', 'no_question');

  const now = await nextQuestion(client);
  assert.deepEqual(now.game.ladder.lifelines, ALL_UNUSED, 'después de todo eso siguen los tres sin gastar');
  assert.deepEqual([now.question.eliminated, now.question.lifelines], [[], []]);
  await reasonOf(use(client, { lifeline: 'lumi', seq }), 409, 'conflict', 'not_current'); // el seq de la pregunta anterior
  await lifeline(client, now.question, 'lumi');
});

test('los comodines de inventario no valen aquí ni se gastan, y no hay pregunta que cambiar por otra', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  for (const powerup of ['fifty', 'freeze', 'double', 'shield', 'skip']) srv.services.inventory.addPowerup(id, powerup, 2);
  const owned = srv.services.inventory.getPowerups(id);
  const started = await startLadder(client);
  assert.deepEqual([started.game.powerups.allowed, started.game.powerups.remainingInGame], [false, 0]);
  for (const powerup of ['fifty', 'freeze', 'double', 'shield', 'skip']) {
    const error = await reasonOf(client.post('/api/games/current/powerup', { powerup, seq: started.question.seq }), 409, 'conflict', 'not_allowed');
    assert.equal(error.message, 'En la Escalera estelar se juega con sus tres comodines.');
  }
  await reasonOf(client.post('/api/games/current/no-sound', { seq: started.question.seq }), 409, 'conflict', 'no_sound');
  assert.deepEqual(srv.services.inventory.getPowerups(id), owned);
  const same = await ok(client.get(CURRENT));
  assert.deepEqual(same.question, started.question, 'la pregunta sigue siendo la misma, sin tachar nada');

  // Los comodines de la escalera son gratis: no tocan el inventario.
  let shown = started;
  for (const lifelineId of LADDER.lifelines) shown = await lifeline(client, started.question, lifelineId);
  assert.deepEqual(srv.services.inventory.getPowerups(id), owned);
  const end = await confirm(client, shown.question, false); // una incorrecta de las que siguen en pie
  assert.deepEqual(end.summary.powerupsUsed, []);
});

test('nada de lo que viaja antes de confirmar dice cuál es la respuesta', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const SECRET = /"(key|shown|cleanStep|finalStep|correctAnswer|explanation)":(?!null)/;
  const started = await startLadder(client, { difficulty: 2 });
  let body = started;
  for (let step = 0; step < 6; step++) {
    const question = body.question;
    const texts = [JSON.stringify(body)];
    if (step < 3) texts.push(JSON.stringify(await lifeline(client, question, LADDER.lifelines[step])));
    texts.push(JSON.stringify(await ok(client.get(CURRENT))));
    for (const text of texts) assert.doesNotMatch(text, SECRET);
    // El estado guardado sí la tiene: es lo que no sale.
    const saved = JSON.parse(srv.db.prepare('SELECT state FROM solo_games WHERE user_id = ?').get(id).state);
    assert.equal(saved.current.key.correct, correctAnswerFor(question));
    assert.deepEqual(saved.current.shown, (await ok(client.get(CURRENT))).question.lifelines);
    const answered = await confirm(client, question, true);
    assert.equal(answered.result.correctAnswer, saved.current.key.correct);
    body = await nextQuestion(client);
    assertLadderBody(body);
  }
});
