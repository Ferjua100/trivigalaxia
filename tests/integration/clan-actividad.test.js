// Qué es haber terminado una partida para el clan de la clase (docs/CLAN.md §5.1): gameOf(), y que los avisos nuevos salen cuando deben.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_ENDS, gameOf } from '../../shared/clan.js';
import { GAME_EVENTS } from '../../server/services/events.js';
import { newClass, putAssignment } from '../deberes-kit.js';
import { startTestServer } from '../helpers.js';
import { answersOf } from '../ajedrez-datos-kit.js';
import { jugador } from '../royale-kit.js';
import { ok } from '../solo-kit.js';

const listen = (srv, type) => { const heard = []; srv.services.events.on(type, (userId, data) => { heard.push({ userId, ...data }); }, { name: `test:${type}` }); return heard; };

test('gameOf: cada juego de hoy, y lo que no cuenta', () => {
  const yes = [['game_end', { total: 5 }, 'trivial'], ['crossword_done', { first: true, own: 0, rows: 8 }, 'crosswords'], ['crossword_done', { first: false, own: 4, rows: 8 }, 'crosswords'], ['crossword_task', { first: true, own: 1, rows: 8 }, 'crosswords'],
    ['crossword_online', {}, 'crosswords'], ['classic_end', { game: 'cartas' }, 'classics'], ['classic_end', { game: 'dibuja' }, 'classics'], ['chess_learn', { kind: 'lesson', n: 1 }, 'classics'], ['chess_learn', { kind: 'mate', n: 5 }, 'classics'],
    ['birds_run', { acabada: true, gana: true, bien: 1, mal: 0 }, 'birds'], ['birds_run', { acabada: true, gana: false, bien: 1, mal: 2 }, 'birds'], ['royale_end', { rendida: false, gana: false }, 'royale']];
  for (const [type, data, game] of yes) { assert.equal(gameOf(type, data), game, type); assert.ok(GAME_ENDS.includes(type)); }
  const no = [['game_end', { total: 4 }], ['game_end', { total: 9, expired: true }], ['crossword_done', { first: false, own: 3, rows: 8 }], ['chess_learn', { kind: 'mate', n: 4 }], ['birds_run', { acabada: false, gana: false, bien: 5, mal: 0 }], ['birds_run', { acabada: true, gana: false, bien: 0, mal: 0 }], ['birds_run', { acabada: true, gana: false, bien: 2, mal: 0 }], ['birds_run', { acabada: true, gana: true, bien: 0, mal: 0 }], ['royale_end', { rendida: true }], ['answer', {}], ['calc_answer', {}]];
  for (const [type, data] of no) assert.equal(gameOf(type, data), null, `${type} ${JSON.stringify(data)}`);
  assert.deepEqual(GAME_ENDS.filter((type) => !GAME_EVENTS.includes(type)), []);
});

test('royale_end: uno por batalla guardada, aunque la mande dos veces; rendirse se dice', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const ana = await srv.registerUser(), heard = listen(srv, 'royale_end'), yo = await jugador(srv, ana);
  const batalla = (more) => ({ modeId: 'classic', result: 'lose', crowns: 0, enemyCrowns: 3, durationSec: 100, mathCorrect: 3, mathWrong: 0, arenaId: 'reino_aprendices', difficulty: 'normal', cardsPlayed: [], ...more });
  yo.hace('batalla', [batalla()]);
  const first = yo.sobre();
  assert.equal((await yo.manda(first)).status, 200);
  await yo.manda(first, { repetida: true });
  assert.deepEqual(heard, [{ userId: ana.id, tipo: 'batalla', linea: false, gana: false, rendida: false }]);
  yo.hace('batalla', [batalla({ reason: 'surrender' })], srv.ctx.now() + 200_000);
  await yo.manda();
  assert.equal(heard.length, 2); assert.equal(heard[1].rendida, true);
});

test('chess_learn: solo la primera vez que hace cada lección', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const ana = await srv.registerUser(), heard = listen(srv, 'chess_learn');
  const { lessons: [{ id, steps }] } = await ok(ana.client.get('/api/classics/chess/content')), learn = () => ok(ana.client.post('/api/classics/chess/learned', { id, answers: answersOf(steps) }));
  await learn(); await learn();
  assert.deepEqual(heard, [{ userId: ana.id, kind: 'lesson', item: id, n: 1 }]);
});

test('crossword_task: el crucigrama de unos deberes, al acabarlo', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, heard = listen(srv, 'crossword_task'), others = listen(srv, 'crossword_done');
  const { tasks: { crossword: task } } = putAssignment(srv, klass, { tasks: [{ kind: 'crossword', puzzle: 'pirata-20', clues: 'auto' }] }), { rows } = srv.services.crosswordContent.get('pirata-20');
  await ok(ana.client.post('/api/crosswords/plays', { play: `h-${task.id}` }));
  for (const [row, { w }] of rows.entries()) { assert.equal(heard.length, 0); await ok(ana.client.post(`/api/crosswords/plays/h-${task.id}/word`, { row, word: w })); }
  assert.deepEqual(heard, [{ userId: ana.id, rows: rows.length, own: rows.length, first: true }]);
  assert.equal(others.length, 0, 'para lo demás sigue sin contar');
});
