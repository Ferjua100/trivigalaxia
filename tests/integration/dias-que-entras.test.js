// El premio diario, para quien juega en clase uno o dos días por semana (docs/SPEC.md §6): cuentan los días que ha venido, sean o no
// seguidos, y el calendario avanza una casilla cada vez que se recoge. Por la API, como lo ve la pantalla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_LOGIN_REWARDS } from '../../shared/constants.js';
import { gameDay } from '../../server/lib/dates.js';
import { startTestServer } from '../helpers.js';
import { persistentServer, sameSession } from '../niveles-kit.js';

const THURSDAY = '2027-01-14T10:30:00Z';
const ok = async (request) => { const res = await request; assert.equal(res.status, 200, res.text); return res.body; };

async function start(t, now = THURSDAY, opts = {}) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, [], 'todos los módulos deben cargar');
  srv.setNow(now);
  return srv;
}
/** Entra (como al abrir la página), mira el calendario y, si se dice, recoge. */
async function visit({ client }, { claim = true } = {}) {
  const { newDay, user } = await ok(client.get('/api/me'));
  const { loginReward } = await ok(client.get('/api/daily'));
  assert.equal(loginReward.streak, user.streak.current);
  assert.equal(loginReward.calendar.find((day) => day.state === (loginReward.claimedToday ? 'claimed' : 'available')).day, loginReward.cycleDay);
  if (!claim) return { days: user.streak.current, waiting: loginReward.cycleDay, newDay };
  const got = await ok(client.post('/api/daily/claim'));
  assert.deepEqual([got.cycleDay, got.streak, got.reward.coins], [loginReward.cycleDay, user.streak.current, DAILY_LOGIN_REWARDS[loginReward.cycleDay - 1].coins]);
  return { days: user.streak.current, prize: got.cycleDay, newDay, rewards: got.rewards };
}

test('quien viene todos los jueves: un día más cada vez, y los siete premios, uno detrás de otro', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const seen = [], won = {};
  for (let week = 1; week <= 9; week += 1) {
    if (week > 1) srv.advanceDays(7);
    const { days, prize, newDay, rewards } = await visit(ana);
    seen.push([days, prize]);
    if (newDay) assert.deepEqual([newDay.streak, newDay.previousStreak, newDay.shieldUsed, newDay.streakLost], [week, week - 1, false, false]);
    for (const { id } of newDay?.rewards.achievements ?? []) won[id] = week;
    for (const pack of newDay?.rewards.packs ?? []) won[pack] = week;
    if (prize === 7) assert.ok(rewards.chests.includes('gold'), 'el séptimo jueves, el cofre de oro');
  }
  assert.deepEqual(seen, [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [8, 1], [9, 2]]);
  assert.deepEqual([won.racha, won['racha-3-dias'], won['racha-7-dias']], [2, 3, 7], 'el planeta de los días (aquí, 2) y los logros de constancia');
});

test('dos días por semana, todos los días o después de un mes: cada día que viene suma uno y recoge el siguiente', async (t) => {
  const srv = await start(t, '2027-01-11T10:30:00Z');
  const ana = await srv.registerUser();
  let day = 1;
  assert.deepEqual([(await visit(ana)).days, gameDay(srv.ctx.now())], [1, '2027-01-11']);
  for (const [gap, why] of [[3, 'el jueves'], [4, 'el lunes siguiente'], [3, 'el jueves'], [1, 'el viernes'], [1, 'el sábado'], [1, 'el domingo'], [28, 'cuatro semanas sin venir']]) {
    srv.advanceDays(gap);
    day += 1;
    const { days, prize, newDay } = await visit(ana);
    assert.deepEqual([days, prize, newDay.streak], [day, ((day - 1) % 7) + 1, day], why);
  }
  // Más de un mes sin venir: la sesión ha caducado y el día se cuenta al entrar con su contraseña.
  for (const gap of [31, 100]) {
    srv.advanceDays(gap);
    day += 1;
    assert.equal((await ana.client.get('/api/me')).status, 401);
    const back = { client: srv.client() };
    const { newDay } = await ok(back.client.post('/api/auth/login', { username: ana.username, password: ana.password }));
    const { days, prize } = await visit(back);
    assert.deepEqual([newDay.streak, days, prize], [day, day, ((day - 1) % 7) + 1], `${gap} días después`);
  }
});

test('si un día entra y no lo recoge, no lo pierde: la próxima vez le espera el mismo', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  assert.equal((await visit(ana)).prize, 1);
  for (const days of [2, 3, 4]) {
    srv.advanceDays(days);
    const seen = await visit(ana, { claim: false });
    assert.deepEqual([seen.days, seen.waiting], [days, 2]);
    assert.equal((await ok(ana.client.get('/api/me'))).notices.dailyReward, true);
  }
  srv.advanceDays(7);
  assert.deepEqual([(await visit(ana)).prize, (await ok(ana.client.get('/api/me'))).user.streak.current], [2, 5]);
  const again = await ana.client.post('/api/daily/claim');
  assert.deepEqual([again.status, again.body.error.code], [409, 'conflict'], 'uno por día, como mucho');
  assert.ok(!/mañana/i.test(again.body.error.message), again.body.error.message);
});

test('el día cuenta venga al juego que venga, y el premio le espera hasta que lo recoja', async (t) => {
  const srv = await start(t, THURSDAY, { crosswords: true });
  const { client } = await srv.registerUser();
  for (const game of ['/api/classics/chess/me', '/api/classics/me', '/api/crosswords']) { srv.advanceDays(7); await ok(client.get(game)); }
  const { user, newDay } = await ok(client.get('/api/me')), { loginReward } = await ok(client.get('/api/daily'));
  assert.deepEqual([user.streak.current, newDay, loginReward.cycleDay, loginReward.available], [4, null, 1, true]);
});

test('dos pestañas a la vez: el día cuenta una vez y el premio se cobra una vez', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  await visit(ana);
  srv.advanceDays(7);
  const opened = await Promise.all(Array.from({ length: 6 }, () => ok(ana.client.get('/api/me'))));
  assert.equal(opened.filter(({ newDay }) => newDay).length, 1, 'el día nuevo se dice una vez');
  assert.ok(opened.every(({ user }) => user.streak.current === 2));
  const claims = await Promise.all(Array.from({ length: 6 }, () => ana.client.post('/api/daily/claim')));
  assert.deepEqual(claims.map(({ status }) => status).sort(), [200, 409, 409, 409, 409, 409]);
  assert.equal(srv.db.prepare("SELECT SUM(delta) FROM wallet_log WHERE user_id = ? AND reason = 'daily_reward' AND currency = 'coins'").pluck().get(ana.id), DAILY_LOGIN_REWARDS[0].coins + DAILY_LOGIN_REWARDS[1].coins);
  assert.equal((await ok(ana.client.get('/api/daily'))).loginReward.cycleDay, 2);
});

for (const [season, before, today, tomorrow] of [['invierno', '2027-01-14T22:59:30Z', '2027-01-14', '2027-01-15'], ['verano', '2027-06-10T21:59:30Z', '2027-06-10', '2027-06-11']]) {
  test(`a medianoche de España, en ${season}, empieza otro día: suma uno y espera el siguiente premio`, async (t) => {
    const srv = await start(t, before);
    const ana = await srv.registerUser();
    assert.deepEqual([gameDay(srv.ctx.now()), (await visit(ana)).prize], [today, 1]);
    assert.ok((await ok(ana.client.get('/api/daily'))).nextDayInMs <= 30_000);
    srv.advanceTime(60_000);
    const { days, prize } = await visit(ana);
    assert.deepEqual([gameDay(srv.ctx.now()), days, prize], [tomorrow, 2, 2]);
    // El reloj del servidor se retrasa y vuelve a ser ayer: ni suma, ni resta, ni se cobra otra vez
    srv.advanceTime(-60_000);
    assert.equal((await ok(ana.client.get('/api/me'))).user.streak.current, 2);
    assert.equal((await ana.client.post('/api/daily/claim')).status, 409);
  });
}

test('las cuentas de antes: no pierden nada, siguen por el premio que les tocaba y, si vuelve un tiempo la versión anterior, tampoco', async (t) => {
  const place = persistentServer(t, { config: {} });
  let srv = await place.boot();
  srv.setNow(THURSDAY);
  const today = '2027-01-14';
  // Lo que deja la versión 13: la racha, la mejor racha, lo recogido y los días en los que contestó algo.
  const past = async ({ streak, best, claimed = {}, answered = [] }) => {
    const who = await srv.registerUser();
    srv.db.prepare('UPDATE users SET login_streak = ?, best_login_streak = ?, last_login_day = ? WHERE id = ?').run(streak, best, today, who.id);
    srv.db.prepare('DELETE FROM daily_state WHERE user_id = ?').run(who.id);
    for (const [day, prize] of Object.entries(claimed)) srv.db.prepare('INSERT INTO daily_state (user_id, day, login_reward_day) VALUES (?, ?, ?)').run(who.id, day, prize);
    for (const day of answered) srv.db.prepare("INSERT INTO answer_stats (user_id, pack_id, difficulty, day, answers) VALUES (?, 'alfa', 1, ?, 3)").run(who.id, day);
    return who;
  };
  const people = {
    bestFive: await past({ streak: 1, best: 5, claimed: { '2027-01-07': 1 } }),                                              // hoy no lo ha recogido
    collected: await past({ streak: 3, best: 3, claimed: { '2027-01-12': 1, '2027-01-13': 2, '2027-01-14': 3 } }),             // hoy ya lo ha recogido
    loose: await past({ streak: 1, best: 2, claimed: { '2027-01-07': 1 }, answered: Array.from({ length: 10 }, (_, i) => `2026-11-${String(i * 3 + 1).padStart(2, '0')}`) }),
    never: await past({ streak: 6, best: 6 }),                                                                                // nunca ha recogido ninguno
  };
  srv.db.prepare("DELETE FROM schema_migrations WHERE name = '585_login_days'").run();
  srv = await place.boot();
  const back = (who) => ({ ...who, client: sameSession(srv, who.client) });
  const see = async (who, claim = false) => { const { days, waiting, prize } = await visit(back(who), { claim }); return [days, waiting ?? prize]; };

  srv.setNow(THURSDAY);
  assert.deepEqual(await see(people.bestFive), [5, 2], 'la mejor racha, y el premio que sigue al último que recogió');
  assert.deepEqual(await see(people.collected), [3, 3]);
  assert.equal((await back(people.collected).client.post('/api/daily/claim')).status, 409, 'el de hoy ya lo tiene: no se cobra dos veces');
  assert.deepEqual(await see(people.loose), [12, 2], 'diez días contestando, uno recogiendo y hoy');
  assert.deepEqual(await see(people.never), [6, 1]);

  srv.advanceDays(7);
  assert.deepEqual([await see(people.bestFive, true), await see(people.collected, true), await see(people.loose, true), await see(people.never, true)], [[6, 2], [4, 4], [13, 2], [7, 1]]);
  assert.ok((await ok(back(people.loose).client.get('/api/achievements'))).achievements.find(({ id }) => id === 'racha-7-dias').completed);

  // Una semana con la versión 13: como hay hueco, para ella la racha vuelve a 1; la mejor no baja nunca.
  srv.db.prepare("UPDATE users SET login_streak = 1, best_login_streak = MAX(best_login_streak, 1), last_login_day = '2027-01-28', streak_shield_month = '2027-01' WHERE id = ?").run(people.loose.id);
  srv = await place.boot();
  srv.setNow('2027-02-04T10:30:00Z');
  assert.deepEqual(await see(people.loose, true), [14, 3]);
});

test('el día de la publicación: quien ya había entrado y ya cumple recibe lo suyo al volver a abrir, sin esperar a otro día, y una vez', async (t) => {
  const place = persistentServer(t, { config: {} });
  let srv = await place.boot();
  srv.setNow(THURSDAY);
  const [eight, one] = [await srv.registerUser(), await srv.registerUser()];
  // Lo que deja la migración en quien entró esta mañana con la versión 13: ocho días, y nada de lo que dan
  srv.db.prepare('UPDATE users SET login_streak = 8, best_login_streak = 8 WHERE id = ?').run(eight.id);
  srv = await place.boot();
  srv.setNow(THURSDAY);
  const [ana, leo] = [eight, one].map(({ client }) => sameSession(srv, client));
  const { newDay, user } = await ok(ana.get('/api/me'));
  assert.deepEqual([user.streak.current, newDay.streak, newDay.previousStreak], [8, 8, 7], 'el día no se cuenta otra vez');
  assert.ok(newDay.rewards.packs.includes('racha'), 'el planeta de los días');
  assert.deepEqual(newDay.rewards.achievements.filter(({ id }) => id.startsWith('racha-')).map(({ id }) => id).sort(), ['racha-3-dias', 'racha-7-dias']);
  const coins = user.coins;
  assert.ok((await ok(ana.get('/api/packs'))).packs.find(({ id }) => id === 'racha').owned);
  for (let boot = 0; boot < 2; boot += 1) {
    const again = await ok(sameSession(srv, ana).get('/api/me'));
    assert.deepEqual([again.newDay, again.user.coins, again.user.streak.current], [null, coins, 8], 'ni la segunda vez ni tras otro reinicio');
    srv = await place.boot();
    srv.setNow(THURSDAY);
  }
  assert.equal((await ok(sameSession(srv, leo).get('/api/me'))).newDay, null, 'a quien no tiene nada pendiente no se le dice nada');
});
