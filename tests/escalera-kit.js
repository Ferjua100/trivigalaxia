// Utilidades de los tests de la Escalera estelar (tests/**/escalera-*.test.js; contrato en docs/ESCALERA.md).
import assert from 'node:assert/strict';
import { LADDER, ladderCoins, ladderSafeStep } from '../shared/constants.js';
import { VIEWS_VERSION } from '../shared/version.js';
import { correctAnswerFor, startTestServer } from './helpers.js';
import { assertNoLeak, installFakeClock, ok, sendAnswer, startGame } from './solo-kit.js';

/**
 * La partida en curso, pedida como la pide una pantalla que conoce el modo (`views` = versión de las pantallas, shared/version.js).
 * Sin `views`, el servidor contesta 'client_outdated': es una pestaña anterior, que pintaría la Escalera como una partida con reloj.
 */
export const CURRENT = `/api/games/current?views=${VIEWS_VERSION}`;

/** Cuerpo de «salir» (abandon) tal como lo manda una pantalla que conoce el modo: sin `views`, 'client_outdated' (pestaña anterior). */
export const LEAVE = Object.freeze({ views: Number(VIEWS_VERSION) });

/** Lo ÚNICO que lleva `game.ladder` (lista blanca de §4.7: `used` y `cleanStep` se quedan dentro). */
export const LADDER_VIEW_KEYS = Object.freeze(['table', 'step', 'question', 'coins', 'nextCoins', 'safeStep', 'safeCoins', 'canWalk', 'lifelines', 'carried', 'plan', 'outcome', 'coinsLeftToday'].sort());
/** Lo único que puede enseñar cada comodín. */
export const LIFELINE_KEYS = Object.freeze({ half: ['id', 'removed'], crowd: ['id', 'votes'], lumi: ['id', 'kind', 'option', 'line'] });

const POSITIONS = [0, 1, 2, 3];
/** Posición de la respuesta buena en las preguntas de prueba (la que empieza por «Correcta»), o -1 si el texto no lo dice. */
const rightOf = (question) => (question.options.some((option) => option.startsWith('Correcta')) ? correctAnswerFor(question) : -1);

/** Servidor con reloj falso y un jugador (de 3.º si no se dice otra cosa). */
export async function ladderSetup(t, { grade = 3, ...options } = {}) {
  const srv = await startTestServer(options);
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  const clock = installFakeClock(srv.ctx);
  const player = await srv.registerUser({ grade });
  return { srv, clock, ...player };
}

/** Posiciones que siguen en pie en una pregunta. */
export const standing = (question) => POSITIONS.filter((at) => !question.eliminated.includes(at));

/**
 * Comprueba que una respuesta de la API de una Escalera no enseña de más: lo de siempre (assertNoLeak), `game.ladder` solo con
 * sus campos, las cuentas de la escalera cuadran, y lo que enseñan los comodines nunca tacha ni contradice la respuesta buena.
 */
export function assertLadderBody(body) {
  assertNoLeak(body);
  const { game, question } = body;
  assert.equal(game.mode, 'ladder');
  assert.deepEqual(Object.keys(game.ladder).sort(), LADDER_VIEW_KEYS);
  const { table, step, coins, nextCoins, safeStep, safeCoins, plan, lifelines } = game.ladder;
  assert.equal(coins, ladderCoins(table, step));
  assert.equal(safeStep, ladderSafeStep(step));
  assert.equal(safeCoins, ladderCoins(table, safeStep));
  assert.equal(nextCoins, game.ladder.question === null ? null : ladderCoins(table, game.ladder.question));
  assert.equal(plan.length, LADDER.steps);
  assert.deepEqual(Object.keys(lifelines), [...LADDER.lifelines]);
  assert.equal(game.total, LADDER.steps);
  assert.equal(game.clock, null);
  assert.equal(game.lives, null);
  assert.equal(game.powerups.allowed, false);
  assert.equal(game.canFinish, game.ladder.canWalk);
  assert.equal(game.ladder.canWalk, step >= 1 && ['question', 'feedback'].includes(game.phase));
  if (!question) return;
  assert.equal(question.t, 'multiple');
  assert.equal(question.number, step + 1);
  // En los planetas siempre hay preguntas de la dificultad del plan; un paquete de profe completa con las que tenga.
  if (!question.packId.startsWith('custom:')) assert.equal(question.d, plan[step], 'la dificultad de la pregunta es la del plan');
  assert.equal(question.timeLimitMs, null);
  assert.equal(question.remainingMs, null);
  assert.equal(question.leadMs, 0);
  assert.equal(question.sound, null);
  assert.equal(question.powerup, null);
  assert.equal(question.options.length, 4);
  assert.ok(standing(question).length >= 2, 'siempre quedan al menos dos respuestas en pie');
  const right = rightOf(question);
  if (right < 0) return; // el texto no dice cuál es (cuatro dibujos sin nombre): lo comprueba quien sepa cuál es
  assert.ok(!question.eliminated.includes(right), 'la respuesta buena nunca se tacha');
  for (const entry of question.lifelines) assertLifelineEntry(entry, question, right);
}

/** Una entrada de `question.lifelines` (o el `effect` de la jugada): solo sus campos, y nada falso sobre la pregunta. */
export function assertLifelineEntry(entry, question, right = rightOf(question)) {
  assert.deepEqual(Object.keys(entry).sort(), [...LIFELINE_KEYS[entry.id]].sort());
  if (entry.id === 'half') {
    assert.ok(entry.removed.length >= 1 && entry.removed.length <= 2);
    assert.ok(!entry.removed.includes(right), '«Mitad» no quita la buena');
    assert.ok(entry.removed.every((at) => question.eliminated.includes(at)));
  }
  if (entry.id === 'crowd') {
    assert.equal(entry.votes.length, 4);
    assert.ok(entry.votes.every((n) => Number.isInteger(n) && n >= 0));
    assert.equal(entry.votes.reduce((sum, n) => sum + n, 0), 100);
    const order = POSITIONS.filter((at) => entry.votes[at] > 0).sort((a, b) => entry.votes[b] - entry.votes[a]);
    assert.ok(order.slice(0, 2).includes(right), 'la buena está entre las dos más votadas');
    assert.notEqual(entry.votes[order[0]], entry.votes[order[1]], 'sin empate arriba');
  }
  if (entry.id === 'lumi') {
    assert.ok(Number.isInteger(entry.line) && entry.line >= 0 && entry.line <= 3);
    if (entry.kind === 'sure') assert.equal(entry.option, right, 'Lumi no dice una falsa');
    else if (entry.kind === 'discard') {
      assert.notEqual(entry.option, right, 'Lumi no descarta la buena');
      assert.ok(question.eliminated.includes(entry.option));
    } else assert.deepEqual([entry.kind, entry.option], ['unsure', null]);
  }
}

/** Empieza una Escalera (con la primera pregunta ya servida) y comprueba la respuesta. */
export async function startLadder(client, body = {}) {
  const started = await startGame(client, { mode: 'ladder', packIds: ['alfa'], ...body });
  assertLadderBody(started);
  return started;
}

/** Gasta un comodín en la pregunta dada (debe salir bien). */
export async function lifeline(client, question, id) {
  const body = await ok(client.post('/api/games/current/lifeline', { lifeline: id, seq: question.seq }));
  assertLadderBody(body);
  assert.equal(body.lifeline, id);
  assert.deepEqual(body.effect, body.question.lifelines.at(-1));
  assert.equal(body.game.ladder.lifelines[id], false);
  return body;
}

/** Confirma una respuesta: `how` true (la buena), false (una mala en pie) o { answer }. */
export async function confirm(client, question, how = true) {
  const answer = typeof how === 'object' ? how.answer : how ? correctAnswerFor(question) : standing(question).find((at) => at !== correctAnswerFor(question));
  const body = await ok(sendAnswer(client, question, { answer }));
  assertLadderBody(body);
  return body;
}

/** Pide la siguiente pregunta. */
export async function nextQuestion(client) {
  const body = await ok(client.post('/api/games/current/next'));
  assertLadderBody(body);
  return body;
}

/**
 * Sube peldaños acertando desde la pregunta que hay a la vista hasta llevar `steps` superados.
 * @param {object} started respuesta con `question` (la de crear o la de pedir la siguiente)
 * @param {{ ask?: boolean }} [o] ask: dejar a la vista la pregunta siguiente (fase 'question'); si no, se queda en 'feedback'
 * @returns {Promise<object>} la última respuesta de la API
 */
export async function climb(client, started, steps, { ask = false } = {}) {
  let body = started;
  while (body.game.ladder.step < steps) {
    if (!body.question) body = await nextQuestion(client);
    body = await confirm(client, body.question, true);
    if (body.finished) return body;
  }
  return ask && !body.question ? nextQuestion(client) : body;
}

/** Suma de monedas apuntadas en el libro con ese motivo. */
export const coinsLogged = (srv, userId, reason = 'game:ladder') => srv.db.prepare("SELECT COALESCE(SUM(delta), 0) AS n FROM wallet_log WHERE user_id = ? AND currency = 'coins' AND reason = ?").get(userId, reason).n;
