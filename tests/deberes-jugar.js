// Hacer los deberes nuevos de verdad, por la API, en los tests (tests/integration/deberes-{hacer,cofre,crucigrama}*.test.js).
// Lo que entra y lo que sale pasa siempre por check(): nada fuera de la lista cerrada y ninguna solución antes de contestar.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { correctAnswerFor, startTestServer, wrongAnswerFor } from './helpers.js';
import { msUntilNextGameDay } from '../server/lib/dates.js';
import { dayIn, hiddenKeys, unlisted } from './deberes-kit.js';
import { ok } from './solo-kit.js';

export const NEW = { formats: 9, sounds: 1, views: '99' };
const SIGNS = { '+': (a, b) => a + b, '−': (a, b) => a - b, '-': (a, b) => a - b, '×': (a, b) => a * b, ':': (a, b) => a / b, '÷': (a, b) => a / b };
/** Lo que da una cuenta leyendo su texto, como quien la hace. */
export function resultOf(text) {
  const [, a, sign, b] = /(\d+)\s*([+−\-×:÷])\s*(\d+)/.exec(text) ?? [];
  if (!sign) throw new Error(`no sé hacer «${text}»`);
  return SIGNS[sign](Number(a), Number(b));
}
const isCalc = (question) => question.packId === 'calculo';
const rightFor = (question) => (isCalc(question) ? String(resultOf(question.q)) : correctAnswerFor(question));
const wrongFor = (question) => (isCalc(question) ? String(resultOf(question.q) + 1) : wrongAnswerFor(question));

/** Un cuerpo de respuesta de este modo: solo campos de la lista y, en lo que aún no se ha contestado, ni la solución ni su explicación. */
export function check(body) {
  assert.deepEqual([unlisted(body), hiddenKeys(body)], [[], []], 'lleva algo que no puede salir');
  const { question } = body;
  if (question) {
    for (const key of ['a', 'answer', 'correctAnswer', 'explanation', 'steps', 'say', 'texts']) assert.ok(!Object.hasOwn(question, key), `la pregunta lleva «${key}» antes de contestar`);
    const n = /-(\d)-0*(\d+)$/.exec(question.id);
    if (n) assert.ok(!JSON.stringify(body).includes(`Explicación de la pregunta ${n[1]}-${n[2]} del paquete ${question.packId}.`), 'la explicación de la que tiene delante ya ha viajado');
  }
  return body;
}

export const startTask = async (student, task) => check(await ok(student.client.post('/api/games', { mode: 'assignment', taskId: task.id, ...NEW })));
export const startReview = async (student, homework) => check(await ok(student.client.post('/api/games', { mode: 'assignment', review: true, assignmentId: homework.id, ...NEW })));
/**
 * Contesta desde la que hay. `right(n, question)`: si acierta la n-ésima · `ms`: lo que tarda en cada una · `count`: cuántas (todas).
 * @returns {Promise<{ body: object, results: object[] }>} la última respuesta y cada corrección
 */
export async function answerAll(srv, student, game, { right = () => true, ms = 6000, count = Infinity } = {}) {
  let body = game;
  const results = [];
  while (body.question && results.length < count) {
    const { question } = body;
    srv.advanceTime(ms);
    body = check(await ok(student.client.post('/api/games/current/answer', { seq: question.seq, answer: right(results.length + 1, question) ? rightFor(question) : wrongFor(question), advance: true })));
    results.push(body.result);
  }
  return { body, results };
}
export const play = async (srv, student, task, how) => (await answerAll(srv, student, await startTask(student, task), how)).body;
export const leave = (student) => ok(student.client.post('/api/games/current/abandon', { views: '99' }));
export const path = async (student, homework) => check(await ok(student.client.get(`/api/assignments/mine/${homework.id}`))).card;
export const agenda = async (student) => check(await ok(student.client.get('/api/assignments/mine')));
/** Los cofres que tiene sin abrir. */
export const chestsOf = (srv, student) => srv.services.inventory.listChests(student.id).map(({ type }) => type);

/** Mañana a esa hora de España: los avisos solo salen de 8:00 a 21:00, y las pruebas se pasan a cualquiera. */
export function atHour(srv, hour, days = 1) {
  const day = dayIn(srv, days), noon = Date.parse(`${day}T12:00:00Z`);
  srv.setNow(noon + msUntilNextGameDay(noon) - (24 - hour) * 3_600_000);
}

/** Un servidor que se puede apagar y volver a arrancar con los mismos datos. */
export async function rebootable(t, options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tg-deberes-')), config = { ...options.config, DATA_DIR: join(root, 'data') };
  const game = { srv: await startTestServer({ ...options, config }) };
  t.after(async () => { await game.srv.close(); rmSync(root, { recursive: true, force: true }); });
  game.reboot = async (...students) => {
    await game.srv.close();
    game.srv = await startTestServer({ ...options, config });
    return Promise.all(students.map(async (who) => ({ ...who, client: await game.srv.login(who.username) })));
  };
  return game;
}
