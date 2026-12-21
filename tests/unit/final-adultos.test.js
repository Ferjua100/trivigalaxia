// Revisión final, VIS-2: la puerta de adultos proponía «53 × 3» o «13 × 7», que resuelve cualquier niño
// de 3.º, y con «Otra operación» se podía ir cambiando hasta dar con una fácil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADULT_RULES } from '../../server/services/adults.js';
import { createTestContext } from '../helpers.js';

async function context(t) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  return tc;
}

const digitsOf = (n) => String(n).split('').map(Number);

test('VIS-2: la operación es de tres cifras por dos, sin ceros ni unos que la hagan fácil, y cabe en 5 cifras', async (t) => {
  const { services, createUser } = await context(t);
  const users = Array.from({ length: 120 }, () => createUser());
  for (const user of users) {
    const { a, b, question } = services.adults.createChallenge(user.id);
    assert.ok(a >= 122 && a <= 999, `tres cifras: ${a}`);
    assert.ok(b >= 23 && b <= 98, `dos cifras: ${b}`);
    const [, tens, units] = digitsOf(a);
    for (const digit of [tens, units, ...digitsOf(b)]) assert.ok(digit >= 2, `sin ceros ni unos: ${question}`);
    assert.notEqual(b % 11, 0, `nada de 33 o 77: ${question}`);
    assert.ok(a * b <= 99_999, 'el resultado cabe en el campo de 5 cifras del cliente');
    assert.equal(question, `${a} × ${b}`);
  }
});

test('VIS-2: «Otra operación» tiene tope: la sexta en 10 minutos bloquea la puerta; acertar lo reinicia', async (t) => {
  const { services, createUser, advanceTime } = await context(t);
  const { adults } = services;
  const user = createUser();
  for (let i = 0; i < ADULT_RULES.gateMaxChallenges; i++) adults.createChallenge(user.id);
  assert.throws(() => adults.createChallenge(user.id), (err) => err.code === 'rate_limited' && err.details.reason === 'gate_blocked' && err.details.retryAfterSeconds > 0);
  assert.doesNotThrow(() => adults.createChallenge(createUser().id), 'el tope es por usuario');
  advanceTime(ADULT_RULES.gateFailWindowMs + 1000);

  // Pasada la ventana se puede volver a pedir; y quien acierta empieza de cero.
  for (let i = 0; i < ADULT_RULES.gateMaxChallenges - 1; i++) adults.createChallenge(user.id);
  const last = adults.createChallenge(user.id);
  adults.answerChallenge(services.users.getById(user.id), last.challengeId, last.a * last.b);
  assert.doesNotThrow(() => adults.createChallenge(user.id));
});
