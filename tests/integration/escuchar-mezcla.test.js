// En una partida solo de Planeta Compás y con el sonido encendido, 4 de cada 10 son de escuchar (docs/SONIDO.md §3). Con otro planeta, con el sonido
// apagado, en el jefe, en Contrarreloj y en el reto diario, como siempre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewFormat } from '../../shared/formats.js';
import { soundCardCap, soundShare } from '../../shared/sounds.js';
import { loadPacks } from '../../server/services/packs.js';
import { newGroup, newTeacher } from '../clases-kit.js';
import { longestRun } from '../hacer-kit.js';
import { startTestServer } from '../helpers.js';
import { playMatch, privateRoom, readyAndStart, startOnlineServer } from '../rt-kit.js';
import { ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const PACKS = [{ id: 'compas', sounds: true, formatQuestions: true, soundQuestions: true }, { id: 'beta', formatQuestions: true, soundQuestions: true }];
const NOW = { formats: 3, sounds: 1 };
const isHeard = (q) => Boolean(q.sound ?? q.snd), isSpecial = (q) => isHeard(q) || isNewFormat(q.t);
const heard = (list) => list.filter(isHeard).length, cards = (list) => list.filter((q) => isNewFormat(q.t) && !isHeard(q)).length;
const shape = (list) => list.map((q) => (isHeard(q) ? 's' : isNewFormat(q.t) ? 'c' : '-')).join('');
const play = async (client, body) => (await playToEnd(client, (await startGame(client, body)).question)).questions;
async function start(t) {
  const srv = await startTestServer({ packs: PACKS });
  t.after(() => srv.close());
  return srv;
}
function assertListening(list, label) {
  assert.equal(heard(list), soundShare(list.length), `${label}: ${shape(list)}`);
  assert.equal(longestRun(list, isHeard), 1, `${label}: ${shape(list)}`);
  assert.ok(cards(list) <= Math.max(1, soundCardCap(list.length)), `${label}: ${shape(list)}`);
}

test('las partes: 4 de cada 10 de escuchar, 1 de tarjetas y la mitad de las de siempre', () => {
  assert.deepEqual([1, 5, 10, 15, 20].map(soundShare), [0, 2, 4, 6, 8]);
  assert.deepEqual([1, 5, 10, 15, 20].map(soundCardCap), [0, 0, 1, 1, 2]);
});

test('el planeta lo dice el manifiesto: Compás, y ninguno más; con 15 de escuchar o más en cada dificultad', () => {
  const { packs } = loadPacks(new URL('../../content/', import.meta.url).pathname, { info() {}, warn() {}, error() {} });
  assert.deepEqual(packs.filter((p) => p.listening).map((p) => p.id), ['musica']);
  for (const d of [1, 2, 3, 4]) assert.ok(heard(packs.find((p) => p.id === 'musica').byDifficulty[d]) >= 15, String(d));
});

test('partida y Campaña: 4 de 10; mezclado o sin sonido, el tope de siempre; en el jefe y en Contrarreloj, ninguna', async (t) => {
  const srv = await start(t), { client } = await srv.registerUser({ grade: 6 });
  for (const difficulty of [1, 2, 3, 4, 'auto']) for (let i = 0; i < 3; i++) assertListening(await play(client, { mode: 'classic', packIds: ['compas'], difficulty, ...NOW }), String(difficulty));
  for (let i = 0; i < 6; i++) assert.ok(heard(await play(client, { mode: 'classic', packIds: ['compas', 'beta'], difficulty: 1, ...NOW })) <= 2);
  for (let i = 0; i < 3; i++) assert.equal(heard(await play(client, { mode: 'classic', packIds: ['compas'], difficulty: 1, ...NOW, sounds: 0 })), 0);
  for (let level = 1; level <= 9; level++) assertListening(await play(client, { mode: 'adventure', packId: 'compas', level, ...NOW }), `nivel ${level}`);
  assert.equal(heard(await play(client, { mode: 'adventure', packId: 'compas', level: 10, ...NOW })), 0);
  let { question } = await startGame(client, { mode: 'timeattack', packIds: ['compas'], difficulty: 1, ...NOW });
  for (let i = 0; i < 10; i++) { assert.ok(!isHeard(question)); ({ question } = await ok(sendAnswer(client, question, true, { advance: true }))); }
});

test('supervivencia: 4 en cada tramo de 10, y cuando se acaban las de escuchar sigue con las demás', async (t) => {
  const srv = await start(t), { client } = await srv.registerUser(), seen = [];
  let { question } = await startGame(client, { mode: 'survival', packIds: ['compas'], difficulty: 1, ...NOW });
  while (seen.length < 60) { seen.push(question); ({ question } = await ok(sendAnswer(client, question, true, { advance: true }))); }
  for (const from of [0, 10]) assert.equal(heard(seen.slice(from, from + 10)), 4, shape(seen));
  assert.equal(new Set(seen.map((q) => q.id)).size, 60);
});

test('repaso, deberes con la casilla de sonido y sala: 4 de 10', async (t) => {
  const srv = await start(t), { id: userId } = await srv.registerUser(), { packs, activity, review } = srv.services;
  for (const want of [isHeard, (q) => !isSpecial(q)]) for (const q of packs.get('compas').questions.filter((x) => x.d === 1 && want(x)).slice(0, 10)) activity.recordAnswer({ userId, questionId: q.id, packId: 'compas', difficulty: 1, correct: false, ms: 10, mode: 'classic' });
  assertListening(review.pick(userId, { formats: 3, sounds: true, count: 10 }), 'repaso');
  assert.equal(heard(review.pick(userId, { formats: 3, count: 10 })), 0);

  const profe = await newTeacher(srv);
  await newGroup(profe);
  const preview = async (extra) => (await ok(profe.client.post('/api/groups/homework/preview', { packIds: ['compas'], difficulty: 1, ...NOW, ...extra }))).questions;
  for (const count of [5, 10, 20]) {
    assert.equal(heard(await preview({ count, withSounds: true })), soundShare(count));
    assert.equal(heard(await preview({ count })), 0);
  }

  const online = await startOnlineServer({ packs: PACKS });
  t.after(() => online.close());
  const [ana, beto] = [await online.player({ formats: 3, sounds: 1 }), await online.player({ formats: 3, sounds: 1 })];
  await privateRoom(ana, [beto], { questionCount: 10, seconds: 10, packIds: ['compas'] });
  await readyAndStart(ana, [beto]);
  await playMatch([ana, beto]);
  assertListening([...new Map(beto.ws.messages.filter((m) => m.t === 'room' && m.room.phase === 'question').map((m) => [m.room.round.index, m.room.round.question])).values()], 'sala');
});
