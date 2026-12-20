import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestContext } from '../helpers.js';
import { hashToken, SESSION_COOKIE } from '../../server/auth/sessions.js';
import { isOriginAllowed } from '../../server/auth/middleware.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function fakeRes() {
  const cookies = [];
  return { cookies, append: (name, value) => { assert.equal(name, 'Set-Cookie'); cookies.push(value); } };
}

test('crear, resolver y destruir sesiones; en BD solo está el hash', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { sessions } = tc.ctx.auth;
  const user = tc.createUser();
  const token = sessions.create(user.id);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/, '32 bytes en base64url');
  const rows = tc.db.prepare('SELECT * FROM sessions').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].token_hash, hashToken(token));
  assert.ok(!JSON.stringify(rows).includes(token), 'el token en claro no se guarda');
  assert.equal(sessions.resolve(token).userId, user.id);
  assert.equal(sessions.resolve(`${token.slice(0, -1)}_`), null);
  assert.equal(sessions.resolve('corto'), null);
  assert.equal(sessions.resolve(undefined), null);
  assert.equal(sessions.destroy(token), true);
  assert.equal(sessions.resolve(token), null);
  assert.equal(sessions.destroy(token), false);
});

test('caducidad deslizante: se renueva con el uso y caduca sin él', async (t) => {
  const tc = await createTestContext({ config: { SESSION_DAYS: 30 } });
  t.after(() => tc.close());
  const { sessions } = tc.ctx.auth;
  const token = sessions.create(tc.createUser().id);
  const first = sessions.resolve(token);
  assert.equal(first.refreshed, false, 'recién creada no se reescribe');
  tc.advanceDays(20);
  const later = sessions.resolve(token);
  assert.equal(later.refreshed, true);
  assert.ok(later.expiresAt > first.expiresAt + 19 * DAY);
  tc.advanceDays(29);
  assert.ok(sessions.resolve(token), 'día 49: sigue viva porque se usó el día 20');
  tc.advanceDays(31);
  assert.equal(sessions.resolve(token), null, 'más de 30 días sin uso: caducada');
  assert.equal(tc.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0, 'la caducada se borra');
});

test('purgeExpired, destroyAllForUser y destroyOthers', async (t) => {
  const tc = await createTestContext({ config: { SESSION_DAYS: 1 } });
  t.after(() => tc.close());
  const { sessions } = tc.ctx.auth;
  const a = tc.createUser();
  const b = tc.createUser();
  const a1 = sessions.create(a.id);
  const a2 = sessions.create(a.id);
  const b1 = sessions.create(b.id);
  assert.equal(sessions.destroyOthers(a.id, hashToken(a1)), 1);
  assert.ok(sessions.resolve(a1));
  assert.equal(sessions.resolve(a2), null);
  assert.equal(sessions.destroyAllForUser(a.id), 1);
  assert.ok(sessions.resolve(b1));
  tc.advanceTime(DAY + HOUR);
  assert.equal(sessions.purgeExpired(), 1);
});

test('borrar el usuario borra sus sesiones (cascade)', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const user = tc.createUser();
  const token = tc.ctx.auth.sessions.create(user.id);
  assert.equal(tc.services.users.remove(user.id), true);
  assert.equal(tc.ctx.auth.sessions.resolve(token), null);
});

test('cookie: HttpOnly, SameSite=Lax, Path=/, Max-Age y Secure solo si se configura', async (t) => {
  const tc = await createTestContext({ config: { SESSION_DAYS: 30 } });
  const secure = await createTestContext({ config: { COOKIE_SECURE: true } });
  t.after(() => Promise.all([tc.close(), secure.close()]));
  const res = fakeRes();
  tc.ctx.auth.sessions.setCookie(res, 'abc');
  assert.equal(res.cookies[0], `${SESSION_COOKIE}=abc; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax`);
  tc.ctx.auth.sessions.clearCookie(res);
  assert.match(res.cookies[1], /^tg_session=; Max-Age=0; Path=\/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax$/);
  const res2 = fakeRes();
  secure.ctx.auth.sessions.setCookie(res2, 'abc');
  assert.match(res2.cookies[0], /; Secure/);
});

test('tokenFromCookieHeader', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { sessions } = tc.ctx.auth;
  assert.equal(sessions.tokenFromCookieHeader('a=1; tg_session=xyz; b=2'), 'xyz');
  assert.equal(sessions.tokenFromCookieHeader('a=1'), null);
  assert.equal(sessions.tokenFromCookieHeader(''), null);
  assert.equal(sessions.tokenFromCookieHeader(undefined), null);
});

test('isOriginAllowed: mismo host, lista blanca o sin cabecera', () => {
  const config = { ALLOWED_ORIGINS: ['https://juego.example'] };
  assert.equal(isOriginAllowed(undefined, 'localhost:3000', config), true);
  assert.equal(isOriginAllowed('http://localhost:3000', 'localhost:3000', config), true);
  assert.equal(isOriginAllowed('https://LOCALHOST:3000', 'localhost:3000', config), true, 'tras un proxy TLS el esquema difiere');
  assert.equal(isOriginAllowed('http://localhost:3001', 'localhost:3000', config), false);
  assert.equal(isOriginAllowed('https://malo.example', 'localhost:3000', config), false);
  assert.equal(isOriginAllowed('https://juego.example', 'localhost:3000', config), true);
  assert.equal(isOriginAllowed('null', 'localhost:3000', config), false);
  assert.equal(isOriginAllowed('file:///etc/passwd', 'localhost:3000', config), false);
});
