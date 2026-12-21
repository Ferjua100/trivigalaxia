// Revisión final, VIS-2: la puerta de adultos proponía multiplicaciones que resolvía un niño. Decisión posterior
// del dueño (SPEC §10): la puerta aritmética, el PIN de 4 cifras (por cuenta o maestro) y su restablecimiento con
// el código de recuperación desaparecen; la zona se abre SOLO con la contraseña de adultos de la instalación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADULT_PASSWORD_RULES } from '../../server/auth/adultPassword.js';
import { createTestContext, TEST_ADULT_PASSWORD } from '../helpers.js';

async function context(t, config) {
  const tc = await createTestContext({ config });
  t.after(() => tc.close());
  return tc;
}

test('VIS-2 (superado): ya no hay puerta aritmética ni PIN; solo la contraseña de adultos', async (t) => {
  const { services, ctx } = await context(t);
  for (const name of ['createChallenge', 'answerChallenge', 'createPin', 'resetPin', 'changePin', 'masterMode', 'assertAccountMode']) {
    assert.equal(name in services.adults, false, name);
  }
  for (const name of ['setAdultPin', 'verifyAdultPin']) assert.equal(name in ctx.auth, false, name);
  assert.equal(ctx.auth.adultPassword.configured(), true);
  assert.equal(JSON.parse(ctx.db.prepare("SELECT value FROM app_kv WHERE key = 'adults:password'").get().value).source, 'env');
});

test('la contraseña de adultos: el código de recuperación o la contraseña del niño no la sustituyen', async (t) => {
  const { services, createUser, ctx } = await context(t);
  const user = createUser();
  const session = await services.adults.unlock(user, 's1', TEST_ADULT_PASSWORD);
  assert.match(session.adultToken, /^[A-Za-z0-9_-]{43}$/);
  for (const guess of ['LUNA-COMETA-4821', '0000', 'secreto123']) {
    await assert.rejects(services.adults.unlock(user, 's1', guess), (err) => err.code === 'validation' && err.details.reason === 'wrong_adult_password');
  }
  // El cuarto fallo seguido deja 1 intento y el quinto bloquea la cuenta.
  await assert.rejects(services.adults.unlock(user, 's1', 'otra-mala-1'), (err) => err.details.attemptsLeft === 1);
  await assert.rejects(services.adults.unlock(user, 's1', 'otra-mala-2'), (err) => err.code === 'rate_limited' && err.details.scope === 'account');
  await assert.rejects(services.adults.unlock(user, 's1', TEST_ADULT_PASSWORD), (err) => err.code === 'rate_limited');
  assert.ok(ADULT_PASSWORD_RULES.accountLockMs >= 15 * 60_000);
});

test('sin contraseña de adultos configurada no se puede entrar', async (t) => {
  const { services, createUser, ctx } = await context(t, { ADULT_PASSWORD: '' });
  assert.equal(ctx.auth.adultPassword.configured(), false);
  await assert.rejects(services.adults.unlock(createUser(), 's1', 'cualquier-cosa'), (err) => err.code === 'conflict' && err.details.reason === 'adult_password_missing');
});
