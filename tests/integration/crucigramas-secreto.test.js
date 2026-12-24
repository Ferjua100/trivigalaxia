// La solución de un crucigrama no sale del servidor (docs/CRUCIGRAMAS.md §6.4), y adivinar la palabra secreta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { range, startSolo } from '../cruci-solo-kit.js';

const wrong = (word) => (word[0] === 'A' ? 'E' : 'A') + word.slice(1);

test('ninguna vista sin empezar dice una respuesta: los 240 de mapa y todos los diarios', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  for (const map of solo.services.crosswordContent.maps) solo.mark(ana, range(map, 1, 20));
  const user = solo.services.users.getById(ana.id);
  const plays = [...solo.services.crosswordContent.maps.flatMap((map) => range(map, 1, 20)), ...Array.from({ length: 12 }, (_, i) => `d-2026-01-${String(i + 1).padStart(2, '0')}`)];
  assert.equal(plays.length, 252);
  for (const play of plays) {
    const text = JSON.stringify(solo.services.crosswords.open(user, play, { again: true })).toUpperCase();
    const { secret, rows } = solo.solution(play);
    for (const word of [secret, ...rows]) assert.equal(text.includes(`"${word}"`), false, `${play} dice ${word}`);
    assert.equal(/"(KEY|REV|REF|AT|SOLUTION)":|DIBUJO:|FIGURA:/.test(text), false, `${play} lleva datos de dentro`);
  }
});

test('la palabra secreta: tres intentos, y al acertarla se destapa su letra en todas las filas', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser(), leo = await solo.registerUser();
  const { secret } = solo.solution('barrio-01');
  await solo.open(ana, 'barrio-01');
  assert.equal((await solo.secret(ana, 'barrio-01', 'A')).outcome.status, 'length');
  const right = await solo.secret(ana, 'barrio-01');
  assert.deepEqual([right.outcome.status, right.board.secret.known, right.board.secret.word?.length, right.secretPrize], ['right', true, secret.length, 0]);
  assert.ok(right.board.rows.every((r) => r.cells.some(Boolean)));
  assert.equal((await solo.secret(ana, 'barrio-01', wrong(secret))).outcome.status, 'known');
  await solo.open(leo, 'barrio-01');
  const tries = [];
  for (let i = 0; i < 4; i += 1) tries.push((await solo.secret(leo, 'barrio-01', wrong(secret))).outcome.status);
  assert.deepEqual(tries, ['wrong', 'wrong', 'wrong', 'spent']);
  assert.equal((await solo.secret(leo, 'barrio-01')).outcome.status, 'spent', 'ni acertándola');
});

test('las respuestas de un tablero a medias solo dicen lo ya acertado, también en los errores', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const { secret, rows } = solo.solution('barrio-01');
  await solo.open(ana, 'barrio-01');
  const answers = [
    await solo.word(ana, 'barrio-01', 0),
    await solo.word(ana, 'barrio-01', 1, 'A'.repeat(rows[1].length)),
    await solo.see(ana, 'barrio-01'),
    (await ana.client.post(solo.url('barrio-01', 'word'), { row: 77, word: 'A' })).body,
    await solo.ok(ana.client.get('/api/crosswords')),
    await solo.ok(ana.client.get('/api/crosswords/maps/barrio')),
  ];
  for (const answer of answers) for (const word of [secret, ...rows.slice(1)]) assert.equal(JSON.stringify(answer).includes(`"${word}"`), false);
  assert.equal(answers[0].board.rows[0].word.length, rows[0].length, 'lo acertado sí se ve, con sus tildes');
});
