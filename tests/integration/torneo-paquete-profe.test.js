// Un torneo de clase con un paquete del profe hecho en el editor: las de tocar el mapa, poner el reloj y pagar salen en medio de los duelos, se
// contestan y se corrigen, y nadie recibe antes la respuesta. Lo del editor, en editor-tipos*.test.js; lo del torneo, en torneo-entero.test.js.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_PACKS, TYPES, assertClosed, packOf, questionsOf, rightFor, sources } from '../editor-kit.js';
import { makeQuestions } from '../helpers.js';
import { ask, classroom, fails, last } from '../torneo-aula.js';
import { C2S } from '../../shared/torneo/online.js';

const isOwn = ({ packId }) => packId.startsWith('custom:');

test('las preguntas del editor se juegan en un torneo; un paquete que solo tenga de esas no da para uno', async (t) => {
  let saved = [];
  const seen = new Map(), room = await classroom(t, { people: 6, start: false, server: { packs: [...MAP_PACKS, { id: 'gamma', questions: makeQuestions('gamma') }] }, config: { packIds: ['gamma'] }, play: null });
  const { host, kids } = room, pack = await packOf(host, sources(18)), id = `custom:${pack.id}`;
  saved = await questionsOf(host, pack);
  await ask(host, C2S.config, { config: { packIds: [id], difficulty: 1 } });
  await fails(host, C2S.start, {}, 'not_enough_questions');
  await ask(host, C2S.config, { config: { packIds: ['gamma', id], difficulty: 1, surprises: true } });
  assert.deepEqual(room.tour().config.packIds, ['gamma', id]);
  for (const kid of kids) {
    const done = new Set();
    kid.ws.ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.t !== 'room' || msg.room.mode !== 'duel' || !msg.room.round?.question) return;
      const { room: duel, you } = msg, { question, index } = duel.round, at = `${duel.code}:${index}`;
      if (duel.phase === 'question' && !done.has(at)) {
        done.add(at);
        if (isOwn(question)) assertClosed(question);
        kid.ws.send({ t: C2S.here });
        kid.ws.send({ t: 'answer', index, answer: isOwn(question) ? rightFor(question, saved) : 0 });
      }
      if (duel.phase === 'reveal') {
        if (isOwn(question)) seen.set(question.t, duel.results?.find((line) => line.id === you.id)?.correct ?? duel.round.reveal);
        if (!you.ready) kid.ws.send({ t: C2S.ready, index });
      }
    });
  }
  await room.start();
  await room.phase('finished', null, 60_000);
  assert.ok(seen.size >= 2 && [...seen.keys()].every((type) => TYPES.includes(type)), `han salido: ${[...seen.keys()]}`);
  assert.ok([...seen.values()].every((correct) => correct === true), JSON.stringify([...seen]).slice(0, 400));
  assert.equal(last(host).tour.phase, 'finished');
});
