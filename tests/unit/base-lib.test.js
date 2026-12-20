import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, errors, toErrorResponse } from '../../server/lib/errors.js';
import { v } from '../../server/lib/validate.js';
import { createRng, hashSeed } from '../../server/lib/rng.js';
import { generateRecoveryCode, normalizeRecoveryCode, RECOVERY_CODE_REGEX, RECOVERY_WORDS } from '../../server/lib/recoveryCode.js';
import { moduleKey } from '../../server/lib/loader.js';

const isValidation = (field) => (err) => err instanceof AppError && err.code === 'validation' && err.status === 400 && (field === undefined || err.details?.field === field);

test('errors: fábricas con código, estado y mensaje en español', () => {
  const err = errors.notEnoughCoins();
  assert.ok(err instanceof AppError);
  assert.equal(err.code, 'not_enough_coins');
  assert.equal(err.status, 400);
  assert.match(err.message, /monedas/);
  assert.equal(errors.unauthorized().status, 401);
  assert.equal(errors.forbidden().status, 403);
  assert.equal(errors.notFound().status, 404);
  assert.equal(errors.conflict().status, 409);
  assert.equal(errors.rateLimited().status, 429);
  assert.equal(errors.notFound('Otro texto').message, 'Otro texto');
});

test('errors: toErrorResponse nunca filtra detalles internos', () => {
  const internal = toErrorResponse(new Error('SQLITE_ERROR: tabla secreta'));
  assert.equal(internal.status, 500);
  assert.equal(internal.body.error.code, 'internal');
  assert.doesNotMatch(JSON.stringify(internal.body), /SQLITE|secreta|stack/);
  assert.deepEqual(toErrorResponse(errors.validation('Mal', { field: 'x' })), { status: 400, body: { error: { code: 'validation', message: 'Mal', details: { field: 'x' } } } });
  assert.equal(toErrorResponse({ type: 'entity.too.large' }).status, 413);
  assert.equal(toErrorResponse({ type: 'entity.parse.failed' }).body.error.code, 'validation');
});

test('validate: string', () => {
  assert.equal(v.string('  hola  ', 'texto'), 'hola');
  assert.equal(v.string('  hola  ', 'texto', { trim: false }), '  hola  ');
  assert.equal(v.string(undefined, 'texto', { optional: true }), undefined);
  assert.equal(v.string(null, 'texto', { default: 'x' }), 'x');
  assert.throws(() => v.string(undefined, 'texto'), isValidation('texto'));
  assert.throws(() => v.string(5, 'texto'), isValidation());
  assert.throws(() => v.string('ab', 'texto', { min: 3 }), /al menos 3/);
  assert.throws(() => v.string('abcd', 'texto', { max: 3 }), /más de 3/);
  assert.throws(() => v.string('a b', 'texto', { pattern: /^\w+$/ }), isValidation());
});

test('validate: int, id, number y boolean', () => {
  assert.equal(v.int(3, 'n', { min: 1, max: 6 }), 3);
  assert.throws(() => v.int(7, 'n', { min: 1, max: 6 }), /entre 1 y 6/);
  assert.throws(() => v.int(1.5, 'n'), isValidation());
  assert.throws(() => v.int('3', 'n'), isValidation());
  assert.throws(() => v.int(NaN, 'n'), isValidation());
  assert.equal(v.int('3', 'n', { coerce: true }), 3);
  assert.equal(v.id('42'), 42);
  assert.throws(() => v.id('0'), isValidation());
  assert.throws(() => v.id('1; DROP TABLE users'), isValidation());
  assert.equal(v.number(1.5, 'x'), 1.5);
  assert.throws(() => v.number(Infinity, 'x'), isValidation());
  assert.equal(v.boolean(false, 'b'), false);
  assert.throws(() => v.boolean('true', 'b'), isValidation());
  assert.equal(v.boolean('true', 'b', { coerce: true }), true);
  assert.equal(v.boolean(undefined, 'b', { default: true }), true);
});

test('validate: oneOf, array y object', () => {
  assert.equal(v.oneOf('auto', 'd', [1, 2, 3, 'auto']), 'auto');
  assert.throws(() => v.oneOf('2', 'd', [1, 2, 3]), isValidation('d'));
  assert.deepEqual(v.array(['a', 'b'], 'lista', { of: (x, n) => v.string(x, n) }), ['a', 'b']);
  assert.throws(() => v.array([], 'lista', { min: 1 }), /al menos un/);
  assert.throws(() => v.array(['a', 'a'], 'lista', { unique: true }), /repetidos/);
  assert.throws(() => v.array(['a', 5], 'lista', { of: (x, n) => v.string(x, n) }), isValidation('lista[1]'));
  assert.throws(() => v.array('no', 'lista'), isValidation());
  assert.throws(() => v.array(new Array(101).fill(1), 'lista'), /más de 100/);
  assert.deepEqual(v.object({ a: 1 }), { a: 1 });
  assert.throws(() => v.object([1]), isValidation());
  assert.throws(() => v.object('x'), isValidation());
  assert.throws(() => v.object(undefined), isValidation());
  assert.throws(() => v.check(false, 'Regla rota'), /Regla rota/);
});

test('rng: misma semilla → misma secuencia; semillas distintas → distinta', () => {
  const a = createRng('2026-12-20');
  const b = createRng('2026-12-20');
  const c = createRng('2026-12-21');
  const seqA = Array.from({ length: 20 }, () => a());
  assert.deepEqual(seqA, Array.from({ length: 20 }, () => b()));
  assert.notDeepEqual(seqA, Array.from({ length: 20 }, () => c()));
  assert.ok(seqA.every((x) => x >= 0 && x < 1));
  assert.equal(hashSeed('abc'), hashSeed('abc'));
  assert.notEqual(hashSeed('abc'), hashSeed('abd'));
});

test('rng: shuffle, pick, sample, int y weighted deterministas', () => {
  const items = Array.from({ length: 30 }, (_, i) => i);
  const shuffled = createRng(7).shuffle(items);
  assert.deepEqual(shuffled, createRng(7).shuffle(items));
  assert.notDeepEqual(shuffled, items);
  assert.deepEqual([...shuffled].sort((x, y) => x - y), items);
  assert.equal(items[0], 0, 'shuffle no modifica el original');
  const sample = createRng('s').sample(items, 5);
  assert.equal(new Set(sample).size, 5);
  assert.deepEqual(sample, createRng('s').sample(items, 5));
  assert.equal(createRng('s').sample(items, 99).length, 30);
  assert.equal(createRng(1).pick([]), undefined);
  assert.ok(items.includes(createRng(1).pick(items)));
  const rng = createRng('ints');
  for (let i = 0; i < 200; i++) { const n = rng.int(3, 5); assert.ok(n >= 3 && n <= 5 && Number.isInteger(n)); }
  const weighted = createRng('w');
  const counts = { a: 0, b: 0 };
  for (let i = 0; i < 2000; i++) counts[weighted.weighted([{ id: 'a', weight: 9 }, { id: 'b', weight: 1 }]).id]++;
  assert.ok(counts.a > counts.b * 4, JSON.stringify(counts));
  assert.equal(createRng(1).weighted([{ weight: 0 }]), undefined);
});

test('rng: sin semilla cada generador es distinto', () => {
  assert.notDeepEqual(Array.from({ length: 5 }, createRng()), Array.from({ length: 5 }, createRng()));
});

test('códigos de recuperación: formato PALABRA-PALABRA-1234 y normalización tolerante', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const code = generateRecoveryCode();
    assert.match(code, RECOVERY_CODE_REGEX);
    const [first, second, digits] = code.split('-');
    assert.ok(RECOVERY_WORDS.includes(first) && RECOVERY_WORDS.includes(second));
    assert.notEqual(first, second);
    assert.equal(digits.length, 4);
    seen.add(code);
  }
  assert.ok(seen.size > 190, 'los códigos deben variar');
  assert.equal(new Set(RECOVERY_WORDS).size, RECOVERY_WORDS.length, 'sin palabras repetidas');
  assert.ok(RECOVERY_WORDS.every((w) => /^[A-Z]{2,12}$/.test(w)));
  assert.equal(normalizeRecoveryCode(' luna cometa-4821 '), 'LUNACOMETA4821');
  assert.equal(normalizeRecoveryCode('LUNA-COMETA-4821'), 'LUNACOMETA4821');
  assert.equal(normalizeRecoveryCode('Lúna_Cometa 4821'), 'LUNACOMETA4821');
  assert.equal(normalizeRecoveryCode(undefined), '');
});

test('loader: nombre de archivo → clave del servicio', () => {
  assert.equal(moduleKey('shop.js'), 'shop');
  assert.equal(moduleKey('daily-rewards.js'), 'dailyRewards');
  assert.equal(moduleKey('custom_packs.js'), 'customPacks');
});
