// Escalera estelar y lo que decide el profe (docs/ESCALERA.md §4.3 y §4.11): el interruptor del modo, las dificultades
// apagadas, el plan según el curso, qué preguntas entran (solo las de cuatro opciones y sin sonido), el planeta o el paquete
// sin bastantes preguntas y la tabla que baja con los paquetes de profe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LADDER } from '../../shared/constants.js';
import { MISSIONS_BY_ID, isEligible } from '../../server/data/missions.js';
import { startTestServer } from '../helpers.js';
import { makeImageQuestions, refOfSrc } from '../fixtures/packs.js';
import { newTeacher } from '../clases-kit.js';
import { startImageServer } from '../imagenes-kit.js';
import { buyPack, customQuestions, newPack, packOnSale, withCoins } from '../paquetes-kit.js';
import { NOW, startSoundServer } from '../sonidos-kit.js';
import { fails, ok, sendAnswer } from '../solo-kit.js';
import { CURRENT, LEAVE, assertLadderBody, climb, coinsLogged, confirm, ladderSetup, lifeline, nextQuestion, standing, startLadder } from '../escalera-kit.js';

const tiers = (plan) => [plan[0], plan[5], plan[10]];
const reasonOf = async (promise, status, code, reason) => {
  const error = await fails(promise, status, code);
  assert.equal(error.details?.reason, reason);
  return error;
};
const create = (who, body) => who.client.post('/api/games', { mode: 'ladder', ...body });
const abandon = (who) => ok(who.client.post('/api/games/current/abandon', LEAVE));

async function classroom(t, options) {
  const srv = await startTestServer(options);
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  const teacher = await newTeacher(srv);
  const pupil = await srv.registerUser({ grade: 3 });
  const set = (patch) => ok(teacher.client.patch('/api/teacher/control', patch));
  return { srv, teacher, pupil, set };
}

// ───────────────────────── el interruptor ─────────────────────────

test('el profe apaga la Escalera estelar: no se puede empezar, lo empezado termina y su misión no se reparte', async (t) => {
  const { srv, teacher, pupil, set } = await classroom(t);
  const panel = await ok(teacher.client.get('/api/teacher/control'));
  assert.deepEqual(panel.modes.find((mode) => mode.id === 'ladder'), { id: 'ladder', on: true });

  const started = await startLadder(pupil.client);
  await set({ modes: { ladder: false } });
  assert.deepEqual((await ok(pupil.client.get('/api/me'))).control.modesOff, ['ladder']);
  const playing = await climb(pupil.client, started, 5);
  const end = await ok(pupil.client.post('/api/games/current/finish'));
  assert.deepEqual([playing.game.ladder.step, end.summary.ladder.outcome, coinsLogged(srv, pupil.id)], [5, 'walked', 25], 'la partida empezada se termina y se cobra');

  const error = await reasonOf(create(pupil, { packIds: ['alfa'] }), 403, 'locked', 'mode_off');
  assert.equal(error.message, 'Tu profe ha apagado este modo por ahora.');
  assert.equal((await ok(pupil.client.get(CURRENT))).game, null);
  await reasonOf(create(teacher, { packIds: ['alfa'] }), 403, 'locked', 'mode_off');
  assert.equal(isEligible(MISSIONS_BY_ID.get('d-escalera-5'), { online: true, packs: 2, wrong: 0, modesOff: srv.services.control.view().modesOff }), false);
  assert.equal((await ok(pupil.client.get('/api/games/records'))).records.modes.ladder.bestCorrect, 5, 'nadie pierde su récord');

  await set({ modes: { ladder: true } });
  await startLadder(pupil.client);
});

// ───────────────────────── dificultad ─────────────────────────

test('Automática: sale del nivel del curso y solo 5.º y 6.º llegan a Experto; elegida a mano no sube', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  for (const [grade, table, plan] of [[1, 1, [1, 2, 3]], [2, 1, [1, 2, 3]], [3, 2, [2, 3, 3]], [4, 2, [2, 3, 3]], [5, 3, [3, 4, 4]], [6, 3, [3, 4, 4]]]) {
    const { client } = await srv.registerUser({ grade });
    const auto = await startLadder(client, { difficulty: 'auto' });
    assert.deepEqual([auto.game.ladder.table, tiers(auto.game.ladder.plan), auto.game.difficulty], [table, plan, 'auto'], `curso ${grade}`);
    assert.equal(auto.game.ladder.nextCoins, LADDER.coins[table][0], 'la tabla de premios es la del curso');
    await ok(client.post('/api/games/current/abandon', LEAVE));
    const hard = await startLadder(client, { difficulty: 3 });
    assert.deepEqual([hard.game.ladder.table, tiers(hard.game.ladder.plan)], [3, [3, 3, 3]]);
    await ok(client.post('/api/games/current/abandon', LEAVE));
    // Sin decir nada se juega con la que recuerda de otras veces.
    const remembered = await startLadder(client);
    assert.equal(remembered.game.ladder.table, 3);
    await ok(client.post('/api/games/current/abandon', LEAVE));
  }
});

test('elegida a mano, las 15 que salen son de ese nivel, también al repetir con un solo planeta', async (t) => {
  const { client } = await ladderSetup(t, { grade: 6 });
  for (const difficulty of [1, 2, 3, 4]) {
    for (let time = 0; time < 2; time++) {   // la segunda vez ya no quedan bastantes sin ver: se repiten antes que cambiar de nivel
      const top = await climb(client, await startLadder(client, { packIds: ['alfa'], difficulty }), 15);
      assert.deepEqual([top.summary.ladder.outcome, top.summary.answers.map((a) => a.d).join('')], ['top', String(difficulty).repeat(15)]);
    }
  }
});

test('con la Automática, la dificultad de cada pregunta es la de su tramo, de la primera a la última', async (t) => {
  const { client } = await ladderSetup(t, { grade: 5 });
  const started = await startLadder(client, { difficulty: 'auto', packIds: ['alfa', 'beta'] });
  let body = started;
  const served = [];
  while (!body.finished) {
    if (!body.question) body = await nextQuestion(client);
    served.push(body.question.d);
    assert.equal(body.game.currentDifficulty, body.question.d);
    body = await confirm(client, body.question, true);
  }
  assert.deepEqual(served, [3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
  assert.equal(body.summary.ladder.coins, 255, 'la cima de la tabla de Difícil');
  assert.equal(body.summary.earnings.answerXp, 5 * 20 + 10 * 25);
});

test('dificultades apagadas: la elegida tiene que estar encendida y cada tramo juega la encendida más alta que no supera la suya', async (t) => {
  const { pupil, set } = await classroom(t);
  const planOf = async (body) => {
    const started = await startLadder(pupil.client, body);
    await abandon(pupil);
    return [started.game.ladder.table, tiers(started.game.ladder.plan)];
  };
  await set({ difficulties: { 4: false } });
  assert.deepEqual(await planOf({ difficulty: 2 }), [2, [2, 2, 2]], 'elegida a mano, siempre la misma');
  const error = await reasonOf(create(pupil, { packIds: ['alfa'], difficulty: 4 }), 403, 'locked', 'difficulty_off');
  assert.equal(error.details.difficulty, 4);

  await set({ difficulties: { 3: false, 4: true } });
  assert.deepEqual(await planOf({ difficulty: 2 }), [2, [2, 2, 2]]);
  assert.deepEqual(await planOf({ difficulty: 'auto' }), [2, [2, 2, 2]], 'la Automática de 3.º no ve Experto');
  await reasonOf(create(pupil, { packIds: ['alfa'], difficulty: 3 }), 403, 'locked', 'difficulty_off');

  // Recordaba Difícil y el profe la apaga: sin decir nada, juega la tabla de Media.
  await set({ difficulties: { 3: true } });
  assert.deepEqual(await planOf({ difficulty: 3 }), [3, [3, 3, 3]]);
  await set({ difficulties: { 3: false } });
  assert.deepEqual(await planOf({}), [2, [2, 2, 2]]);

  await set({ difficulties: { 2: false, 3: false, 4: false } });
  assert.deepEqual(await planOf({ difficulty: 1 }), [1, [1, 1, 1]], 'solo Fácil');
  assert.deepEqual(await planOf({ difficulty: 'auto' }), [1, [1, 1, 1]]);
  const started = await startLadder(pupil.client, { difficulty: 1 });
  const end = await climb(pupil.client, started, 15);
  assert.deepEqual([end.summary.ladder.table, end.summary.ladder.coins, end.summary.answers.every((a) => a.d === 1)], [1, 165, true]);
});

// ───────────────────────── qué preguntas entran ─────────────────────────

test('solo entran las de cuatro opciones y sin sonido, aunque el planeta tenga de todo y la pestaña sepa enseñarlo', async (t) => {
  // «alfa» lleva además preguntas con sonido, de unir, ordenar y escribir, y con imagen; «dibujos» solo tiene preguntas con imagen.
  const srv = await startSoundServer(t, { packs: [{ id: 'alfa', soundQuestions: true, formatQuestions: true, imageQuestions: makeImageQuestions('alfa') }, { id: 'dibujos', imageOnly: true }] });
  assert.deepEqual(srv.ctx.loader.errors, []);
  assert.deepEqual(srv.services.packs.list().map((pack) => pack.id), ['alfa', 'dibujos']);
  const { client, id } = await srv.registerUser();
  const kinds = { image: 0, optionImages: 0 };
  for (const [round, packIds] of [['alfa'], ['alfa'], ['alfa', 'dibujos'], ['dibujos']].entries()) {
    const started = await startLadder(client, { packIds, difficulty: (round % 4) + 1, ...NOW });
    let body = started;
    while (!body.finished) {
      if (!body.question) body = await nextQuestion(client);
      const { question } = body;
      assert.deepEqual([question.t, question.sound, question.options.length], ['multiple', null, 4]);
      assert.ok(!srv.services.questions.getQuestion(question.id).snd);
      if (packIds.length === 1 && packIds[0] === 'dibujos') {
        assert.ok(question.image || question.optionImages);
        if (question.image) kinds.image += 1;
        if (question.optionImages) kinds.optionImages += 1;
      }
      body = await confirm(client, question, true);
    }
    assert.equal(body.summary.ladder.outcome, 'top');
    assert.ok(body.summary.answers.every((a) => a.t === 'multiple' && a.sound === null));
  }
  assert.ok(kinds.image > 0 && kinds.optionImages > 0, 'las que llevan imagen en el enunciado o en las cuatro respuestas entran igual');
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM game_history WHERE user_id = ? AND mode = 'ladder'").get(id).n, 4);
});

test('planeta sin bastantes preguntas de cuatro opciones: no se empieza, no se guarda nada y se dice cuántas hay', async (t) => {
  // Un planeta de solo imágenes pequeño: por dificultad, 20 de verdadero o falso y 10 de cuatro opciones.
  const srv = await startImageServer(t, { packs: [{ id: 'alfa' }, { id: 'dibujos', imageOnly: true, imageQuestions: makeImageQuestions('dibujos', { 1: 30, 2: 30, 3: 30, 4: 30 }, 1) }] });
  assert.deepEqual(srv.services.packs.list().map((pack) => pack.id), ['alfa', 'dibujos']);
  const teacher = await newTeacher(srv);
  const pupil = await srv.registerUser({ grade: 3 });
  const settings = () => srv.services.users.getById(pupil.id).settings;

  // Con todas las dificultades hay de sobra entre las cuatro.
  const whole = await startLadder(pupil.client, { packIds: ['dibujos'], difficulty: 1 });
  assert.ok(whole.question.image || whole.question.optionImages);
  await abandon(pupil);
  srv.services.users.updateSettings(pupil.id, { lastMode: 'classic', lastPacks: ['alfa'] });

  // Si el profe deja solo Fácil, de ese planeta quedan 10 que valgan.
  await ok(teacher.client.patch('/api/teacher/control', { difficulties: { 2: false, 3: false, 4: false } }));
  const few = await reasonOf(create(pupil, { packIds: ['dibujos'], difficulty: 1 }), 409, 'conflict', 'ladder_few_questions');
  assert.deepEqual([few.details.needed, few.details.available], [15, 10]);
  assert.equal(few.message, 'Para la Escalera estelar hacen falta 15 preguntas de cuatro respuestas, y aquí solo hay 10. Añade otro planeta.');
  await reasonOf(create(pupil, { packIds: ['dibujos'], hold: true, formats: 1, sounds: 1 }), 409, 'conflict', 'ladder_few_questions');
  assert.equal((await ok(pupil.client.get(CURRENT))).game, null);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM solo_games').get().n, 0);
  assert.deepEqual([settings().lastMode, settings().lastPacks], ['classic', ['alfa']], 'ni se recuerda lo elegido');
  assert.equal((await ok(pupil.client.get('/api/games/overview'))).current, null);

  // Añadiendo otro planeta, sí.
  const mixed = await startLadder(pupil.client, { packIds: ['dibujos', 'alfa'], difficulty: 1 });
  assert.deepEqual(mixed.game.packIds, ['dibujos', 'alfa']);
  const end = await climb(pupil.client, mixed, 15);
  assert.equal(new Set(end.summary.answers.map((a) => a.id)).size, 15);
  assert.deepEqual([settings().lastMode, settings().lastPacks], ['ladder', ['dibujos', 'alfa']]);
});

test('paquete de profe sin ninguna pregunta de cuatro opciones, y con las 15 justas', async (t) => {
  const { teacher } = await classroom(t);
  const statements = Array.from({ length: 12 }, (_, i) => ({ d: 1, t: 'truefalse', q: `La frase ${i + 1} del pueblo es verdadera.`, a: true, x: '' }));
  const sayings = await newPack(teacher, { name: 'Frases', questions: statements });
  const none = await reasonOf(create(teacher, { packIds: [sayings.packId] }), 409, 'conflict', 'ladder_few_questions');
  assert.deepEqual([none.details.needed, none.details.available], [15, 0]);
  assert.equal(none.message, 'Para la Escalera estelar hacen falta 15 preguntas de cuatro respuestas, y aquí no hay ninguna. Añade otro planeta.');

  const exact = await newPack(teacher, { name: 'Justo', questions: [...customQuestions(15), ...statements] });
  assert.equal((await ok(teacher.client.get('/api/packs'))).teacherPacks.find((pack) => pack.name === 'Justo').ladderCount, 15);
  const end = await climb(teacher.client, await startLadder(teacher.client, { packIds: [exact.packId], difficulty: 1 }), 15);
  assert.deepEqual([end.summary.ladder.outcome, new Set(end.summary.answers.map((a) => a.id)).size, end.summary.outOfQuestions], ['top', 15, false]);
  assert.ok(end.summary.answers.every((a) => a.t === 'multiple'));
});

test('lo demás de crear es como en una Partida rápida: planetas propios y encendidos, sin prueba del día', async (t) => {
  const { pupil, set } = await classroom(t);
  const field = async (body, name) => assert.equal((await fails(create(pupil, body), 400, 'validation')).details.field, name);
  await field({}, 'packIds');
  await field({ packIds: [] }, 'packIds');
  await field({ packIds: ['alfa'], difficulty: 5 }, 'difficulty');
  await field({ packIds: ['gamma'], trial: true }, 'trial');
  await fails(create(pupil, { packIds: ['gamma'] }), 403, 'locked');
  await fails(create(pupil, { packIds: ['nada'] }), 404, 'not_found');
  await set({ packs: { beta: false } });
  await reasonOf(create(pupil, { packIds: ['alfa', 'beta'] }), 403, 'locked', 'pack_off');
  assert.equal((await ok(pupil.client.get(CURRENT))).game, null);
});

// ───────────────────────── paquetes de profe ─────────────────────────

test('paquetes de profe: cuántas preguntas valen, el mínimo de 15 y la tabla que baja a la que el paquete sostiene', async (t) => {
  const { srv, teacher, pupil } = await classroom(t);
  withCoins(srv, pupil, 5000);
  const statements = Array.from({ length: 6 }, (_, i) => ({ d: 1, t: 'truefalse', q: `La frase ${i + 1} del pueblo es verdadera.`, a: true, x: '' }));
  const short = await packOnSale(teacher, { name: 'Corto', questions: [...customQuestions(12), ...statements] });
  const easy = await packOnSale(teacher, { name: 'Facilito', questions: [...customQuestions(20, { label: 'río' }), ...statements] });
  const medium = await packOnSale(teacher, { name: 'Mediano', questions: [...customQuestions(5, { label: 'monte' }), ...customQuestions(16, { d: 2, label: 'monte', from: 6 }), ...customQuestions(4, { d: 3, label: 'monte', from: 22 })] });
  for (const pack of [short, easy, medium]) await ok(buyPack(pupil, pack));

  const listed = Object.fromEntries((await ok(pupil.client.get('/api/packs'))).teacherPacks.map((pack) => [pack.name, [pack.questionCount, pack.ladderCount]]));
  assert.deepEqual(listed, { Corto: [18, 12], Facilito: [26, 20], Mediano: [25, 25] }, 'ladderCount: las de cuatro opciones y sin sonido');
  assert.ok((await ok(teacher.client.get('/api/packs'))).teacherPacks.every((pack) => Number.isInteger(pack.ladderCount)));

  // Menos de 15: no se empieza. Con un planeta al lado, sí, y sin bajar nada.
  const few = await reasonOf(create(pupil, { packIds: [short.packId], difficulty: 1 }), 409, 'conflict', 'ladder_few_questions');
  assert.deepEqual([few.details.needed, few.details.available], [15, 12]);
  const withPlanet = await startLadder(pupil.client, { packIds: [short.packId, 'alfa'], difficulty: 3 });
  assert.deepEqual([withPlanet.notice, withPlanet.game.ladder.table, tiers(withPlanet.game.ladder.plan)], [undefined, 3, [3, 3, 3]]);
  assert.deepEqual(withPlanet.game.teacherPacks.map((look) => look.name), ['Corto']);
  await abandon(pupil);

  // Solo preguntas fáciles: se elija lo que se elija, la tabla es la de Fácil y se avisa.
  for (const difficulty of [4, 3, 2]) {
    const lowered = await startLadder(pupil.client, { packIds: [easy.packId], difficulty });
    assert.deepEqual(lowered.notice, { code: 'ladder_lowered', message: 'Con este paquete la escalera es de nivel Fácil: no tiene bastantes preguntas más difíciles.' });
    assert.deepEqual([lowered.game.ladder.table, tiers(lowered.game.ladder.plan), lowered.game.ladder.nextCoins, lowered.game.difficulty], [1, [1, 1, 1], 2, difficulty]);
    assert.equal((await ok(pupil.client.get(CURRENT))).game.ladder.table, 1, 'y así queda guardada');
    await abandon(pupil);
  }
  const plain = await startLadder(pupil.client, { packIds: [easy.packId], difficulty: 1 });
  assert.deepEqual([plain.notice, plain.game.ladder.table], [undefined, 1], 'si ya era la suya no hay nada que avisar');
  const top = await climb(pupil.client, plain, 15);
  assert.deepEqual([top.summary.ladder.outcome, top.summary.ladder.coins, new Set(top.summary.answers.map((a) => a.id)).size], ['top', 165, 15]);
  assert.ok(top.summary.answers.every((a) => a.t === 'multiple' && a.packId === easy.packId));
  assert.equal(coinsLogged(srv, pupil.id), 165, 'nadie cobra la tabla de Experto con preguntas fáciles');

  // 20 de Media o más: sostiene la tabla de Media, no la de Difícil.
  const hard = await startLadder(pupil.client, { packIds: [medium.packId], difficulty: 3 });
  assert.equal(hard.notice.message, 'Con este paquete la escalera es de nivel Media: no tiene bastantes preguntas más difíciles.');
  assert.deepEqual([hard.game.ladder.table, tiers(hard.game.ladder.plan)], [2, [2, 2, 2]]);
  await abandon(pupil);
  const own = await startLadder(pupil.client, { packIds: [medium.packId], difficulty: 'auto' });
  assert.deepEqual([own.notice, own.game.ladder.table, tiers(own.game.ladder.plan)], [undefined, 2, [2, 3, 3]]);
  await abandon(pupil);
  const two = await startLadder(pupil.client, { packIds: [easy.packId, medium.packId], difficulty: 4 });
  assert.equal(two.notice.message, 'Con estos paquetes la escalera es de nivel Media: no tienen bastantes preguntas más difíciles.');
  assert.equal(two.game.ladder.table, 2);
});

test('si el profe borra el paquete con la partida en marcha, la escalera se termina con las preguntas que tenía', async (t) => {
  const { srv, teacher, pupil } = await classroom(t);
  withCoins(srv, pupil, 5000);
  const pack = await packOnSale(teacher, { questions: customQuestions(16) });
  await ok(buyPack(pupil, pack));
  const at = await climb(pupil.client, await startLadder(pupil.client, { packIds: [pack.packId], difficulty: 1 }), 3, { ask: true });
  await lifeline(pupil.client, at.question, 'half');
  await ok(teacher.client.delete(`/api/custom-packs/${pack.id}`));
  const same = await ok(pupil.client.get(CURRENT));
  assert.deepEqual([same.question.id, same.question.eliminated.length, same.game.ladder.step], [at.question.id, 2, 3]);
  const end = await climb(pupil.client, same, 15);
  assert.deepEqual([end.summary.ladder.outcome, end.summary.correct, new Set(end.summary.answers.map((a) => a.id)).size], ['top', 15, 15]);
  assert.equal(coinsLogged(srv, pupil.id), 165);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM seen_questions WHERE question_id GLOB ?').get(`${pack.packId}:*`).n, 0, 'del paquete borrado no queda rastro');
});

// ───────────────────────── cuatro imágenes ─────────────────────────

test('cuatro dibujos por respuesta: los comodines hablan de posiciones y el nombre del dibujo no viaja hasta corregir', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  // «¿Cuál es la Figura N?» con cuatro dibujos sin texto: el nombre que les pone el juego («Figura N») daría la respuesta.
  const questions = Array.from({ length: 15 }, (_, i) => {
    const first = i * 4;
    return { d: 1, t: 'multiple', q: `¿Cuál es la Figura ${first + (i % 4)}?`, a: i % 4, oi: [0, 1, 2, 3].map((k) => `figura:${first + k}`), x: '' };
  });
  const pack = await newPack(profe, { name: 'Figuras', questions });
  let body = await ok(profe.client.post('/api/games', { mode: 'ladder', packIds: [pack.packId], difficulty: 1 }));
  for (let step = 0; step < 15; step++) {
    assertLadderBody(body);
    const { question } = body;
    const wanted = `figura:${question.q.match(/Figura (\d+)/)[1]}`;
    const right = question.optionImages.findIndex((image) => refOfSrc(image.src) === wanted);
    assert.deepEqual(question.options, ['Dibujo 1', 'Dibujo 2', 'Dibujo 3', 'Dibujo 4'], 'sin el nombre que daría la respuesta');
    if (step < 3) {
      const id = LADDER.lifelines[step];
      body = await ok(profe.client.post('/api/games/current/lifeline', { lifeline: id, seq: question.seq }));
      assertLadderBody(body);
      const { effect } = body;
      assert.doesNotMatch(JSON.stringify(body).replace(question.q, ''), /Figura \d/, 'el comodín tampoco dice el nombre');
      assert.ok(!body.question.eliminated.includes(right));
      if (id === 'half') assert.deepEqual([effect.removed.length, standing(body.question).includes(right)], [2, true]);
      if (id === 'crowd') assert.ok([...effect.votes].sort((a, b) => b - a).slice(0, 2).includes(effect.votes[right]));
      if (id === 'lumi') assert.ok(effect.kind === 'sure' ? effect.option === right : effect.option !== right);
    }
    const answered = await ok(sendAnswer(profe.client, question, { answer: right }));
    assert.deepEqual([answered.result.correct, answered.result.correctAnswer], [true, right]);
    assert.equal(answered.result.texts[right], `Figura ${wanted.split(':')[1]}`, 'al corregir sí se dice');
    body = answered.finished ? answered : await ok(profe.client.post('/api/games/current/next'));
  }
  assert.deepEqual([body.finished, body.summary.ladder.outcome, body.summary.ladder.lifelinesUsed], [true, 'top', [...LADDER.lifelines]]);
});
