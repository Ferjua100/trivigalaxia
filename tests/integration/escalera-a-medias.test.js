// Escalera estelar: lo que necesita una pantalla para tratar bien una partida A MEDIAS (docs/ESCALERA.md §4.6): por dónde va
// (para decir con qué se queda quien la deja) y la pregunta ya corregida con sus tachadas (para repintarla en otro dispositivo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ladderCoins } from '../../shared/constants.js';
import { fails, ok } from '../solo-kit.js';
import { CURRENT, LEAVE, assertLadderBody, climb, coinsLogged, confirm, ladderSetup, lifeline, startLadder } from '../escalera-kit.js';

test('la partida a medias de «Jugar» dice el peldaño y su premio, que es justo lo que se cobra al dejarla', async (t) => {
  const { client } = await ladderSetup(t);
  const overview = () => ok(client.get('/api/games/overview'));
  assert.equal((await overview()).current, null);

  const started = await startLadder(client, { difficulty: 2 });
  assert.deepEqual((await overview()).current, { id: started.game.id, mode: 'ladder', phase: 'question', ladder: { step: 0, coins: 0 } });

  await climb(client, started, 6);
  const { current } = await overview();
  assert.deepEqual(current.ladder, { step: 6, coins: ladderCoins(2, 6) });
  assert.deepEqual(Object.keys(current).sort(), ['id', 'ladder', 'mode', 'phase'], 'nada más: ni comodines gastados ni el plan');

  const left = await ok(client.post('/api/games/current/abandon', LEAVE));
  assert.deepEqual([left.abandoned, left.summary.ladder.outcome, left.summary.ladder.finalStep, left.summary.ladder.coins], [false, 'left', current.ladder.step, current.ladder.coins]);
  assert.equal((await overview()).current, null);
});

test('las demás partidas a medias no llevan nada de la escalera', async (t) => {
  const { client } = await ladderSetup(t);
  const started = await ok(client.post('/api/games', { mode: 'classic', packIds: ['alfa'], difficulty: 1 }));
  assert.deepEqual((await ok(client.get('/api/games/overview'))).current, { id: started.game.id, mode: 'classic', phase: 'question' });
});

test('al reanudar tras confirmar, la pregunta ya corregida lleva las que tacharon los comodines', async (t) => {
  const { client } = await ladderSetup(t);
  const started = await startLadder(client);
  const halved = await lifeline(client, started.question, 'half');
  await confirm(client, halved.question, true);
  const resumed = await ok(client.get(CURRENT));
  assertLadderBody(resumed);
  assert.equal(resumed.game.phase, 'feedback');
  assert.deepEqual(resumed.lastQuestion.eliminated, halved.effect.removed);
  assert.ok(!resumed.lastQuestion.eliminated.includes(resumed.result.correctAnswer));
  assert.equal('lifelines' in resumed.lastQuestion, false, 'lo que enseñaron los comodines ya no hace falta: está corregida');

  // sin comodines, la lista va vacía
  const second = await ok(client.post('/api/games/current/next'));
  await confirm(client, second.question, true);
  assert.deepEqual((await ok(client.get(CURRENT))).lastQuestion.eliminated, []);
});

test('una pestaña anterior (no dice la versión de sus pantallas) no recibe una Escalera a medias ni puede dejarla: se le pide recargar', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const coinsOf = () => coinsLogged(srv, id);
  const started = await startLadder(client);
  await climb(client, started, 2);
  for (const path of ['/api/games/current', '/api/games/current?formats=1&sounds=1', '/api/games/current?views=2', '/api/games/current?views=3', '/api/games/current?views=nueva']) {
    const error = await fails(client.get(path), 409, 'client_outdated');
    assert.equal(error.message, 'Hay una versión nueva del juego. Recarga la página para seguir jugando.');
  }
  // no le ha costado nada: la partida sigue igual para quien sí la sabe jugar (y para versiones posteriores)
  const resumed = await ok(client.get(CURRENT));
  assertLadderBody(resumed);
  assert.deepEqual([resumed.game.ladder.step, resumed.game.phase], [2, 'feedback']);
  assert.equal((await ok(client.get('/api/games/current?views=99'))).game.id, started.game.id);
  // lo demás que ve esa pestaña sigue funcionando: sabe que hay una partida a medias…
  assert.equal((await ok(client.get('/api/games/overview'))).current.mode, 'ladder');
  assert.equal((await ok(client.get('/api/me'))).notices.soloGame.mode, 'ladder');
  // …pero no puede dejarla: su aviso dice «se pierde lo que llevabas» y aquí salir es plantarse y cobrar. Se le pide recargar.
  for (const body of [undefined, {}, { gameId: started.game.id }, { views: 3 }, { views: 'cuatro' }]) {
    const refused = await client.post('/api/games/current/abandon', body);
    assert.deepEqual([refused.status, refused.body.error.code, refused.body.error.message], [409, 'client_outdated', 'Hay una versión nueva del juego. Recarga la página para seguir jugando.']);
  }
  assert.deepEqual([(await ok(client.get(CURRENT))).game.ladder.step, coinsOf()], [2, 0], 'la partida sigue igual y no se ha cobrado nada');
  const left = await ok(client.post('/api/games/current/abandon', LEAVE));
  assert.deepEqual([left.abandoned, left.summary.ladder.outcome, left.summary.ladder.finalStep], [false, 'left', 2]);
});

test('los demás modos no piden versión: su partida en curso se entrega como siempre', async (t) => {
  const { client } = await ladderSetup(t);
  const started = await ok(client.post('/api/games', { mode: 'classic', packIds: ['alfa'], difficulty: 1 }));
  assert.equal((await ok(client.get('/api/games/current'))).game.id, started.game.id);
  assert.equal((await ok(client.get('/api/games/current?views=2'))).game.id, started.game.id);
  assert.equal((await ok(client.post('/api/games/current/abandon'))).abandoned, true, 'y se dejan como siempre, sin decir la versión');
});
