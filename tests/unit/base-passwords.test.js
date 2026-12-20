import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPasswords, hashSecret, verifySecret } from '../../server/auth/passwords.js';

const COST = 1024;

test('hash scrypt con sal: formato, verificación y sal distinta cada vez', async () => {
  const a = await hashSecret('secreto123', COST);
  const b = await hashSecret('secreto123', COST);
  assert.match(a, /^scrypt\$1024\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
  assert.notEqual(a, b, 'misma contraseña, hashes distintos');
  assert.doesNotMatch(a, /secreto/);
  assert.equal(await verifySecret('secreto123', a), true);
  assert.equal(await verifySecret('secreto123', b), true);
  assert.equal(await verifySecret('secreto124', a), false);
  assert.equal(await verifySecret('', a), false);
});

test('verifica hashes con otro coste (se puede subir sin invalidar los antiguos)', async () => {
  const old = await hashSecret('abc12345', 2048);
  assert.equal(await createPasswords({ SCRYPT_COST: COST }).verify('abc12345', old), true);
});

test('hashes mal formados → false, nunca excepción', async () => {
  for (const bad of ['', null, undefined, 'x', 'scrypt$a$b$c$d$e', 'scrypt$1024$8$1$$', 'bcrypt$1024$8$1$aaaa$bbbb', 'scrypt$3$8$1$aaaa$bbbb', 'scrypt$99999999999$8$1$aaaa$bbbb']) {
    assert.equal(await verifySecret('lo que sea', bad), false, String(bad));
  }
});

test('unicode equivalente da el mismo hash (NFKC)', async () => {
  const hash = await hashSecret('contrase\u00f1a', COST);
  assert.equal(await verifySecret('contrasen\u0303a', hash), true);
});

test('fakeVerify siempre devuelve false', async () => {
  const passwords = createPasswords({ SCRYPT_COST: COST });
  assert.equal(await passwords.fakeVerify('cualquiera'), false);
  assert.equal(await passwords.fakeVerify('contraseña-que-no-existe'), false);
  assert.equal(await passwords.verify('hola1234', await passwords.hash('hola1234')), true);
});
