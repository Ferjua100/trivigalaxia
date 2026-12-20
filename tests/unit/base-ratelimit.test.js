import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../../server/lib/rateLimit.js';
import { AppError } from '../../server/lib/errors.js';

function setup(opts = {}) {
  let t = 1_000_000;
  const limiter = createRateLimiter({ now: () => t, ...opts });
  return { limiter, advance: (ms) => { t += ms; } };
}
const rule = { windowMs: 1000, max: 3 };

test('permite hasta max por ventana y luego bloquea', (t) => {
  const { limiter } = setup();
  t.after(() => limiter.stop());
  assert.deepEqual(limiter.hit('login', 'ip1', rule), { allowed: true, remaining: 2, retryAfterMs: 0 });
  limiter.hit('login', 'ip1', rule);
  assert.equal(limiter.hit('login', 'ip1', rule).allowed, true);
  const blocked = limiter.hit('login', 'ip1', rule);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterMs, 1000);
});

test('claves y cubos independientes; la ventana se reinicia', (t) => {
  const { limiter, advance } = setup();
  t.after(() => limiter.stop());
  for (let i = 0; i < 4; i++) limiter.hit('login', 'ip1', rule);
  assert.equal(limiter.hit('login', 'ip2', rule).allowed, true, 'otra IP');
  assert.equal(limiter.hit('register', 'ip1', rule).allowed, true, 'otro cubo');
  assert.equal(limiter.hit('login', 'ip1', rule).allowed, false);
  advance(1001);
  assert.equal(limiter.hit('login', 'ip1', rule).allowed, true);
});

test('consume lanza rate_limited; peek no cuenta; reset olvida', (t) => {
  const { limiter } = setup();
  t.after(() => limiter.stop());
  for (let i = 0; i < 3; i++) limiter.consume('x', 7, rule);
  assert.throws(() => limiter.consume('x', 7, rule), (err) => err instanceof AppError && err.code === 'rate_limited' && err.status === 429 && err.details.retryAfterSeconds === 1);
  assert.equal(limiter.peek('x', 7, rule).allowed, false);
  assert.equal(limiter.peek('x', 8, rule).allowed, true);
  assert.equal(limiter.peek('x', 8, rule).remaining, 3, 'peek no gasta');
  limiter.reset('x', 7);
  assert.equal(limiter.peek('x', 7, rule).allowed, true);
});

test('sweep limpia las ventanas caducadas', (t) => {
  const { limiter, advance } = setup();
  t.after(() => limiter.stop());
  limiter.hit('a', 1, rule);
  limiter.hit('a', 2, rule);
  assert.equal(limiter.size(), 2);
  advance(2000);
  limiter.sweep();
  assert.equal(limiter.size(), 0);
});

test('desactivado: nunca bloquea', (t) => {
  const { limiter } = setup({ enabled: false });
  t.after(() => limiter.stop());
  for (let i = 0; i < 50; i++) assert.equal(limiter.hit('a', 1, rule).allowed, true);
});

test('middleware: por IP y por usuario, con Retry-After', (t) => {
  const { limiter } = setup();
  t.after(() => limiter.stop());
  const run = (mw, req) => {
    const headers = {};
    let error = null;
    mw(req, { set: (k, val) => { headers[k] = val; } }, (err) => { error = err ?? null; });
    return { error, headers };
  };
  const byIp = limiter.middleware({ name: 'm', by: 'ip', windowMs: 1000, max: 1 });
  assert.equal(run(byIp, { ip: '1.1.1.1' }).error, null);
  const blocked = run(byIp, { ip: '1.1.1.1' });
  assert.equal(blocked.error.code, 'rate_limited');
  assert.equal(blocked.headers['Retry-After'], '1');
  assert.equal(run(byIp, { ip: '2.2.2.2' }).error, null);

  const byUser = limiter.middleware({ name: 'u', by: 'user', windowMs: 1000, max: 1 });
  assert.equal(run(byUser, { ip: '1.1.1.1', user: { id: 1 } }).error, null);
  assert.equal(run(byUser, { ip: '1.1.1.1', user: { id: 2 } }).error, null, 'misma IP, otro usuario');
  assert.equal(run(byUser, { ip: '9.9.9.9', user: { id: 1 } }).error.code, 'rate_limited');
});
