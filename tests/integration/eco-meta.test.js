// Inventario, cofres, recompensa diaria, ruleta, misiones, logros y avisos de /api/me, por HTTP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_LOGIN_REWARDS } from '../../shared/constants.js';
import { createRng } from '../../server/lib/rng.js';
import { startTestServer } from '../helpers.js';

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  return srv;
}

const errorOf = (res) => [res.status, res.body?.error?.code];
const meOf = async (client) => (await client.get('/api/me')).body;
const levelUpCoins = (rewards) => rewards.levelUps.reduce((sum, up) => sum + (up.rewards?.coins ?? 0), 0);

/** Simula aciertos como lo haría un motor de partida: por el servicio central de actividad. */
function answerCorrectly(srv, userId, count, { ms = 3000, mode = 'classic', packId = 'alfa', difficulty = 1 } = {}) {
  for (let i = 0; i < count; i++) {
    srv.services.activity.recordAnswer({ userId, questionId: `${packId}-q${i}`, packId, difficulty, correct: true, ms, streak: i + 1, mode });
  }
}

// ───────────────────────── inventario ─────────────────────────

test('inventario: lista cosméticos, comodines y cofres del jugador', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  srv.services.inventory.addChest(id, 'wood', 'test');
  srv.services.inventory.addChest(id, 'silver', 'test');
  const res = await client.get('/api/inventory');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.equipped, { avatar: 'lumi', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' });
  assert.deepEqual(res.body.powerups, { fifty: 2, freeze: 2, double: 0, shield: 1, skip: 0 });
  assert.deepEqual(res.body.chests.map((c) => [c.type, c.name, c.source]), [['wood', 'Cofre de madera', 'test'], ['silver', 'Cofre de plata', 'test']]);
  assert.ok(res.body.chests.every((c) => Number.isInteger(c.id) && c.icon && c.createdAt));
  assert.deepEqual(Object.keys(res.body.items), ['avatar', 'frame', 'theme', 'title']);
  for (const [kind, list] of Object.entries(res.body.items)) {
    assert.deepEqual(res.body.counts[kind], { owned: list.filter((i) => i.owned).length, total: list.length });
    assert.equal(list.filter((i) => i.equipped).length, 1, `${kind}: exactamente uno equipado`);
  }
  assert.ok(res.body.counts.avatar.owned >= 1 && res.body.counts.avatar.owned < res.body.counts.avatar.total);
});

test('inventario: solo se equipa lo que se tiene', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  const ok = await client.post('/api/inventory/equip', { kind: 'avatar', id: 'bolt' });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.equipped, { avatar: 'bolt', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' });
  assert.equal((await meOf(client)).user.equipped.avatar, 'bolt');

  const cheats = [
    [{ kind: 'avatar', id: 'rey' }, [403, 'locked']],        // existe pero no es suyo
    [{ kind: 'frame', id: 'neon' }, [403, 'locked']],
    [{ kind: 'theme', id: 'oceano' }, [403, 'locked']],
    [{ kind: 'title', id: 'leyenda' }, [403, 'locked']],
    [{ kind: 'avatar', id: 'inventado' }, [404, 'not_found']],
    [{ kind: 'frame', id: 'bolt' }, [404, 'not_found']],     // id de otro tipo
    [{ kind: 'powerup', id: 'fifty' }, [400, 'validation']],
    [{ kind: 'pack', id: 'alfa' }, [400, 'validation']],
    [{ id: 'bolt' }, [400, 'validation']],
    [{ kind: 'avatar' }, [400, 'validation']],
    [{ kind: 'avatar', id: 42 }, [400, 'validation']],
    [{ kind: 'avatar', id: ['bolt'] }, [400, 'validation']],
  ];
  for (const [body, expected] of cheats) assert.deepEqual(errorOf(await client.post('/api/inventory/equip', body)), expected, JSON.stringify(body));
  assert.deepEqual((await meOf(client)).user.equipped, { avatar: 'bolt', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' });

  // Lo comprado sí se puede equipar... y solo por quien lo compró.
  srv.services.rewards.grant(id, { gems: 50 });
  assert.equal((await client.post('/api/shop/buy', { kind: 'frame', id: 'neon' })).status, 200);
  assert.equal((await client.post('/api/inventory/equip', { kind: 'frame', id: 'neon' })).body.equipped.frame, 'neon');
  const other = await srv.registerUser();
  assert.deepEqual(errorOf(await other.client.post('/api/inventory/equip', { kind: 'frame', id: 'neon' })), [403, 'locked']);
});

test('cofres: abrir entrega el botín detallado, lo suma al monedero y el cofre desaparece', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  srv.services.inventory.addChest(id, 'gold', 'test');
  const chestId = (await client.get('/api/inventory')).body.chests[0].id;
  assert.equal((await meOf(client)).notices.chests, 1);
  const before = (await meOf(client)).user;

  const res = await client.post(`/api/inventory/chests/${chestId}/open`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.chest, { id: chestId, type: 'gold', name: 'Cofre de oro', icon: '👑' });
  const { contents, rewards, wallet } = res.body;
  const coins = contents.filter((c) => c.type === 'coins');
  assert.equal(coins.length, 1);
  assert.ok(coins[0].amount >= 300 && coins[0].amount <= 600);
  const gems = contents.find((c) => c.type === 'gems');
  assert.ok(gems.amount >= 3 && gems.amount <= 8);
  const powerupQty = contents.filter((c) => c.type === 'powerup').reduce((sum, c) => sum + c.qty, 0);
  assert.ok(powerupQty >= 2 && powerupQty <= 3);
  for (const entry of contents) assert.ok(['coins', 'gems', 'powerup', 'item', 'pack', 'emote'].includes(entry.type), entry.type);
  assert.deepEqual(rewards.emotes ?? [], contents.filter((c) => c.type === 'emote').map((c) => c.id), 'uno de cada cuatro de oro trae además un emote (docs/EMOTES.md §6)');

  // rewards = contenido + el logro «Abrecofres»; el monedero cuadra al céntimo.
  // (Si el cofre trae un planeta, también llega «primer-planeta»: el botín es al azar.)
  const achievementIds = rewards.achievements.map((a) => a.id);
  assert.ok(achievementIds.includes('cofres-1'));
  assert.ok(achievementIds.every((achievementId) => achievementId === 'cofres-1' || (achievementId === 'primer-planeta' && contents.some((c) => c.type === 'pack'))), achievementIds.join());
  const duplicateCoins = contents.filter((c) => c.type === 'item').reduce((sum, c) => sum + c.coins, 0);
  const achievementCoins = rewards.achievements.reduce((sum, a) => sum + a.reward.coins, 0);
  assert.equal(rewards.coins, coins[0].amount + duplicateCoins + achievementCoins);
  assert.equal(rewards.gems, gems.amount);
  assert.equal(wallet.coins, before.coins + rewards.coins);
  assert.equal(wallet.gems, before.gems + rewards.gems);
  const after = (await meOf(client));
  assert.equal(after.user.coins, wallet.coins);
  assert.equal(after.notices.chests, 0);
  for (const [powerup, qty] of Object.entries(rewards.powerups)) assert.equal(after.user.powerups[powerup], before.powerups[powerup] + qty);
  assert.deepEqual((await client.get('/api/inventory')).body.chests, []);

  // Abrirlo otra vez no da nada.
  assert.deepEqual(errorOf(await client.post(`/api/inventory/chests/${chestId}/open`)), [404, 'not_found']);
  assert.equal((await meOf(client)).user.coins, wallet.coins);
});

test('cofres: no se abre el de otro, ni ids raros, ni dos veces a la vez', async (t) => {
  const srv = await start(t);
  const owner = await srv.registerUser();
  const thief = await srv.registerUser();
  srv.services.inventory.addChest(owner.id, 'silver', 'test');
  const chestId = srv.services.inventory.listChests(owner.id)[0].id;

  assert.deepEqual(errorOf(await thief.client.post(`/api/inventory/chests/${chestId}/open`)), [404, 'not_found']);
  assert.equal(srv.services.inventory.countChests(owner.id), 1, 'el cofre sigue siendo de su dueño');
  for (const bad of ['0', '-1', 'abc', '1.5', '999999', '1e3', '%20']) {
    const res = await owner.client.post(`/api/inventory/chests/${bad}/open`);
    assert.ok([400, 404].includes(res.status), `${bad} → ${res.status}`);
  }
  const coinsBefore = (await meOf(owner.client)).user.coins;
  const results = await Promise.all(Array.from({ length: 5 }, () => owner.client.post(`/api/inventory/chests/${chestId}/open`)));
  const opened = results.filter((r) => r.status === 200);
  assert.equal(opened.length, 1);
  assert.equal(results.filter((r) => r.status === 404).length, 4);
  assert.equal((await meOf(owner.client)).user.coins, coinsBefore + opened[0].body.rewards.coins);
  assert.equal((await meOf(thief.client)).user.coins, 150);
});

test('cofres: un cosmético repetido se convierte en monedas', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  // Con todo el catálogo ya en su poder, cualquier objeto que salga es repetido.
  const { CATALOG } = await import('../../shared/catalog.js');
  for (const [kind, list] of Object.entries(CATALOG)) for (const item of list) srv.services.inventory.grantItem(id, kind, item.id, 'test');
  let seenDuplicate = null;
  for (let i = 0; i < 40 && !seenDuplicate; i++) {
    srv.services.inventory.addChest(id, 'gold', 'test');
    const chestId = srv.services.inventory.listChests(id)[0].id;
    const res = await client.post(`/api/inventory/chests/${chestId}/open`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.rewards.items, [], 'nunca se concede dos veces el mismo objeto');
    seenDuplicate = res.body.contents.find((c) => c.type === 'item') ?? null;
  }
  assert.ok(seenDuplicate, 'en 40 cofres de oro debería salir algún objeto');
  assert.equal(seenDuplicate.duplicate, true);
  assert.ok(seenDuplicate.coins > 0);
});

// ───────────────────────── recompensa diaria y ruleta ─────────────────────────

test('recompensa diaria: estado, reclamar una vez al día y los siete premios, uno por día que se recoge', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T09:00:00Z');
  const { client } = await srv.registerUser();
  const state = (await client.get('/api/daily')).body;
  assert.equal(state.day, '2031-05-05');
  assert.ok(state.nextDayInMs > 0 && state.nextDayInMs <= 86_400_000);
  assert.deepEqual({ ...state.loginReward, calendar: null }, { available: true, claimedToday: false, cycleDay: 1, streak: 1, bestStreak: 1, shieldAvailable: true, calendar: null });
  assert.deepEqual(state.loginReward.calendar.map((d) => [d.day, d.coins, d.gems, d.powerup, d.chest]), DAILY_LOGIN_REWARDS.map((d) => [d.day, d.coins, d.gems ?? 0, d.powerup ?? null, d.chest ?? null]));
  assert.deepEqual(state.loginReward.calendar.map((d) => d.state), ['available', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
  assert.equal((await meOf(client)).notices.dailyReward, true);

  const claim = await client.post('/api/daily/claim');
  assert.equal(claim.status, 200);
  assert.deepEqual([claim.body.day, claim.body.cycleDay, claim.body.streak], ['2031-05-05', 1, 1]);
  assert.equal(claim.body.rewards.coins, DAILY_LOGIN_REWARDS[0].coins);
  assert.equal(claim.body.wallet.coins, 150 + DAILY_LOGIN_REWARDS[0].coins);
  assert.equal((await meOf(client)).notices.dailyReward, false);
  const afterState = (await client.get('/api/daily')).body.loginReward;
  assert.deepEqual([afterState.available, afterState.claimedToday, afterState.calendar[0].state], [false, true, 'claimed']);

  // Dos veces el mismo día (también en ráfaga): solo la primera cuenta.
  assert.deepEqual(errorOf(await client.post('/api/daily/claim')), [409, 'conflict']);
  const burst = await Promise.all(Array.from({ length: 5 }, () => client.post('/api/daily/claim')));
  assert.ok(burst.every((r) => r.status === 409));
  assert.equal((await meOf(client)).user.coins, 150 + DAILY_LOGIN_REWARDS[0].coins);

  // Los premios 2 a 7 y, en el octavo día, otra vez el 1.
  for (let day = 2; day <= 8; day++) {
    srv.advanceDays(1);
    const cycleDay = ((day - 1) % 7) + 1;
    const def = DAILY_LOGIN_REWARDS[cycleDay - 1];
    const status = (await client.get('/api/daily')).body.loginReward;
    assert.deepEqual([status.available, status.cycleDay, status.streak], [true, cycleDay, day]);
    assert.equal(status.calendar.filter((d) => d.state === 'past' || d.state === 'claimed').length, cycleDay - 1);
    // La primera petición del día puede traer premios por los días que ha venido (planetas, logros): el saldo se lee después.
    const coins = (await meOf(client)).user.coins;
    const res = await client.post('/api/daily/claim');
    assert.equal(res.status, 200, `día ${day}`);
    assert.deepEqual([res.body.cycleDay, res.body.streak], [cycleDay, day]);
    assert.ok(res.body.rewards.coins >= def.coins);
    if (def.gems) assert.ok(res.body.rewards.gems >= def.gems);
    if (def.powerup) assert.ok(res.body.rewards.powerups[def.powerup] >= 1);
    if (def.chest) assert.ok(res.body.rewards.chests.includes(def.chest));
    assert.equal(res.body.wallet.coins, coins + res.body.rewards.coins + levelUpCoins(res.body.rewards));
    assert.deepEqual(errorOf(await client.post('/api/daily/claim')), [409, 'conflict']);
  }
});

test('recompensa diaria: retrasar el reloj del servidor no permite reclamar dos veces el mismo día', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T15:00:00Z');
  const { client } = await srv.registerUser();
  assert.equal((await client.post('/api/daily/claim')).status, 200);
  srv.advanceTime(-3 * 3_600_000); // misma fecha de juego, antes
  assert.deepEqual(errorOf(await client.post('/api/daily/claim')), [409, 'conflict']);
  // El cuerpo de la petición no pinta nada: no se puede elegir el día ni la cantidad.
  srv.advanceDays(1);
  const res = await client.post('/api/daily/claim', { day: 7, cycleDay: 7, coins: 99999 });
  assert.equal(res.status, 200);
  assert.equal(res.body.cycleDay, 2);
  assert.equal(res.body.reward.coins, DAILY_LOGIN_REWARDS[1].coins);
});

test('ruleta: 8 sectores públicos, una tirada al día y el premio lo decide el servidor', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T09:00:00Z');
  const { client } = await srv.registerUser();
  const wheel = (await client.get('/api/daily')).body.wheel;
  assert.deepEqual([wheel.available, wheel.spinsLeft, wheel.spinsPerDay, wheel.lastResult], [true, 1, 1, null]);
  assert.equal(wheel.sectors.length, 8);
  assert.deepEqual(wheel.sectors.map((s) => s.index), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (const sector of wheel.sectors) {
    assert.ok(['coins', 'gems', 'powerup', 'chest', 'help'].includes(sector.kind) && sector.label && sector.icon && sector.amount > 0);
    assert.equal(sector.weight, undefined, 'las probabilidades no se envían al cliente');
  }
  assert.equal((await meOf(client)).notices.wheel, true);

  const before = (await meOf(client)).user;
  // Intentar elegir el sector desde el cliente no sirve de nada.
  const spin = await client.post('/api/daily/wheel/spin', { index: 7, sector: 7 });
  assert.equal(spin.status, 200);
  const { index, sector, rewards, wallet } = spin.body;
  assert.deepEqual(sector, wheel.sectors[index]);
  const prize = { coins: 0, gems: 0 };
  if (sector.kind === 'coins') prize.coins = sector.amount;
  if (sector.kind === 'gems') prize.gems = sector.amount;
  if (sector.kind === 'powerup') assert.equal(rewards.powerups[sector.powerup], sector.amount);
  assert.deepEqual(rewards.helps, sector.kind === 'help' ? { [sector.help]: 1 } : undefined);
  if (sector.kind === 'chest') assert.deepEqual(rewards.chests, [sector.chest]);
  assert.deepEqual(rewards.achievements.map((a) => a.id), ['ruleta-1']);
  assert.equal(rewards.coins, prize.coins + rewards.achievements[0].reward.coins);
  assert.equal(wallet.coins, before.coins + rewards.coins);
  assert.equal(wallet.gems, before.gems + prize.gems);

  const after = (await client.get('/api/daily')).body.wheel;
  assert.deepEqual([after.available, after.spinsLeft, after.lastResult.index], [false, 0, index]);
  assert.equal((await meOf(client)).notices.wheel, false);
  assert.deepEqual(errorOf(await client.post('/api/daily/wheel/spin')), [409, 'conflict']);
  const burst = await Promise.all(Array.from({ length: 5 }, () => client.post('/api/daily/wheel/spin')));
  assert.ok(burst.every((r) => r.status === 409));
  assert.equal((await meOf(client)).user.coins, wallet.coins);

  srv.advanceDays(1);
  assert.equal((await client.get('/api/daily')).body.wheel.available, true);
  assert.equal((await client.post('/api/daily/wheel/spin')).status, 200);
  assert.deepEqual(errorOf(await client.post('/api/daily/wheel/spin')), [409, 'conflict']);
});

test('ruleta: dos tiradas a la vez el primer día solo conceden un premio', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  const results = await Promise.all(Array.from({ length: 6 }, () => client.post('/api/daily/wheel/spin')));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(srv.db.prepare('SELECT wheel_spins AS n FROM daily_state WHERE user_id = ?').get(id).n, 1);
});

// ───────────────────────── misiones ─────────────────────────

test('misiones: 3 diarias y 3 semanales, estables durante el periodo y distintas al cambiar de día', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T09:00:00Z'); // lunes
  const { client } = await srv.registerUser();
  const first = (await client.get('/api/missions')).body;
  assert.deepEqual([first.day, first.week, first.claimable], ['2031-05-05', '2031-W19', 0]);
  assert.equal(first.daily.missions.length, 3);
  assert.equal(first.weekly.missions.length, 3);
  assert.deepEqual(first.daily.bonus, { chest: 'wood', claimed: 0, total: 3, granted: false });
  for (const m of [...first.daily.missions, ...first.weekly.missions]) {
    assert.deepEqual([m.progress, m.completed, m.claimed, m.claimable, m.completedAt], [0, false, false, false, null]);
    assert.ok(m.name && m.icon && m.target > 0 && m.reward.coins > 0);
  }
  assert.equal(new Set(first.daily.missions.map((m) => m.id)).size, 3);
  srv.advanceTime(6 * 3_600_000);
  const sameDay = (await client.get('/api/missions')).body;
  assert.deepEqual(sameDay.daily.missions.map((m) => m.id), first.daily.missions.map((m) => m.id));

  const dailySets = new Set([first.daily.missions.map((m) => m.id).join()]);
  for (let i = 0; i < 5; i++) {
    srv.advanceDays(1);
    const next = (await client.get('/api/missions')).body;
    dailySets.add(next.daily.missions.map((m) => m.id).join());
    assert.deepEqual(next.weekly.missions.map((m) => m.id), first.weekly.missions.map((m) => m.id), 'las semanales duran toda la semana');
  }
  assert.ok(dailySets.size >= 4, 'las diarias cambian de un día a otro');
  srv.advanceDays(7);
  assert.equal((await client.get('/api/missions')).body.week, '2031-W20');
});

test('misiones: progresan con el juego, se reclaman una sola vez y las 3 diarias dan un cofre de madera', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T09:00:00Z');
  const { client, id } = await srv.registerUser();
  const { missions: assigned } = (await client.get('/api/missions')).body.daily;

  // Sin completar no se reclama.
  assert.deepEqual(errorOf(await client.post(`/api/missions/${assigned[0].id}/claim`)), [409, 'conflict']);
  assert.deepEqual(errorOf(await client.post('/api/missions/no-existe/claim')), [404, 'not_found']);
  assert.deepEqual(errorOf(await client.post(`/api/missions/${'x'.repeat(80)}/claim`)), [400, 'validation']);
  const empty = await client.post('/api/missions/claim-all');
  assert.deepEqual([empty.status, empty.body.claimed, empty.body.bonus, empty.body.rewards.coins], [200, [], false, 0]);

  // Se completan por la vía legítima: el progreso que guarda el servidor.
  const complete = srv.db.prepare("UPDATE missions_state SET progress = target, completed_at = ? WHERE user_id = ? AND period = 'daily' AND mission_id = ?");
  complete.run(srv.ctx.now(), id, assigned[0].id);
  const afterOne = (await client.get('/api/missions')).body;
  assert.equal(afterOne.claimable, 1);
  assert.equal((await meOf(client)).notices.missions, 1);
  assert.deepEqual(afterOne.daily.missions.find((m) => m.id === assigned[0].id).claimable, true);

  const coinsBefore = (await meOf(client)).user.coins;
  const claim = await client.post(`/api/missions/${assigned[0].id}/claim`);
  assert.equal(claim.status, 200);
  assert.equal(claim.body.mission.id, assigned[0].id);
  assert.deepEqual([claim.body.mission.claimed, claim.body.mission.claimable, claim.body.bonus], [true, false, false]);
  assert.ok(claim.body.rewards.coins >= assigned[0].reward.coins);
  assert.equal(claim.body.wallet.coins, coinsBefore + claim.body.rewards.coins + levelUpCoins(claim.body.rewards));
  assert.deepEqual(claim.body.rewards.chests, []);

  // Reclamar dos veces (y en ráfaga): nada.
  assert.deepEqual(errorOf(await client.post(`/api/missions/${assigned[0].id}/claim`)), [409, 'conflict']);
  assert.equal((await meOf(client)).user.coins, claim.body.wallet.coins);

  complete.run(srv.ctx.now(), id, assigned[1].id);
  complete.run(srv.ctx.now(), id, assigned[2].id);
  const burst = await Promise.all(Array.from({ length: 4 }, () => client.post(`/api/missions/${assigned[1].id}/claim`)));
  assert.equal(burst.filter((r) => r.status === 200).length, 1);
  assert.equal(burst.filter((r) => r.status === 409).length, 3);

  const last = await client.post('/api/missions/claim-all');
  assert.equal(last.status, 200);
  assert.deepEqual(last.body.claimed.map((m) => m.id), [assigned[2].id]);
  assert.equal(last.body.bonus, true);
  assert.deepEqual(last.body.rewards.chests, ['wood']);
  const state = (await client.get('/api/missions')).body;
  assert.deepEqual(state.daily.bonus, { chest: 'wood', claimed: 3, total: 3, granted: true });
  assert.equal(state.claimable, 0);
  const me = await meOf(client);
  assert.deepEqual([me.notices.missions, me.notices.chests], [0, 1]);
  assert.equal(srv.services.inventory.countChests(id), 1, 'un único cofre de madera');
  assert.equal((await client.post('/api/missions/claim-all')).body.bonus, false);
  assert.equal(srv.services.inventory.countChests(id), 1);

  // No se reclama la misión de otro jugador ni una que no te ha tocado.
  const other = await srv.registerUser();
  const otherIds = (await other.client.get('/api/missions')).body.daily.missions.map((m) => m.id);
  complete.run(srv.ctx.now(), other.id, otherIds[0]);
  if (!assigned.some((m) => m.id === otherIds[0])) assert.deepEqual(errorOf(await client.post(`/api/missions/${otherIds[0]}/claim`)), [404, 'not_found']);
  assert.equal((await meOf(other.client)).notices.missions, 1);
});

test('misiones: los aciertos de una partida hacen avanzar las misiones de aciertos', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T09:00:00Z');
  const { client, id } = await srv.registerUser();
  await client.get('/api/missions');
  // Se fuerza una misión conocida en el primer hueco para no depender del sorteo del día.
  srv.db.prepare("UPDATE missions_state SET mission_id = 'd-aciertos-20', target = 20, progress = 0 WHERE user_id = ? AND period = 'daily' AND slot = 0").run(id);
  answerCorrectly(srv, id, 12);
  let mission = (await client.get('/api/missions')).body.daily.missions[0];
  assert.deepEqual([mission.id, mission.progress, mission.completed], ['d-aciertos-20', 12, false]);
  srv.services.activity.recordAnswer({ userId: id, questionId: 'alfa-x', packId: 'alfa', difficulty: 1, correct: false, ms: 2000, streak: 0, mode: 'classic' });
  assert.equal((await client.get('/api/missions')).body.daily.missions[0].progress, 12, 'los fallos no suman');
  answerCorrectly(srv, id, 30);
  mission = (await client.get('/api/missions')).body.daily.missions[0];
  assert.deepEqual([mission.progress, mission.completed, mission.claimable], [20, true, true], 'el progreso no pasa del objetivo');
  assert.ok(mission.completedAt);
  assert.equal((await client.post('/api/missions/d-aciertos-20/claim')).status, 200);

  // Al día siguiente la misión de ayer ya no se puede reclamar.
  srv.db.prepare("UPDATE missions_state SET claimed_at = NULL WHERE user_id = ? AND mission_id = 'd-aciertos-20'").run(id);
  srv.advanceDays(1);
  const today = (await client.get('/api/missions')).body.daily.missions.map((m) => m.id);
  if (!today.includes('d-aciertos-20')) assert.deepEqual(errorOf(await client.post('/api/missions/d-aciertos-20/claim')), [404, 'not_found']);
});

// ───────────────────────── logros ─────────────────────────

test('logros: lista completa con niveles, progreso y lo que desbloquean', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const res = await client.get('/api/achievements');
  assert.equal(res.status, 200);
  const { achievements, categories, summary } = res.body;
  assert.ok(achievements.length >= 45);
  assert.equal(summary.total, achievements.length);
  assert.deepEqual([summary.unlocked, summary.completed, summary.new], [0, 0, 0]);
  const categoryIds = categories.map((c) => c.id);
  for (const a of achievements) {
    assert.ok(a.id && a.icon && a.name && a.description && categoryIds.includes(a.category), a.id);
    assert.ok([1, 3].includes(a.tiers.length) && a.maxTier === a.tiers.length);
    assert.deepEqual([a.tier, a.completed, a.unlockedAt, a.isNew, a.tierName], [0, false, null, false, null], a.id);
    assert.equal(a.target, a.tiers[0].target);
    assert.ok(a.progress >= 0 && a.progress < a.target, `${a.id}: ${a.progress}/${a.target}`);
  }
  for (const id of ['aciertos-500', 'rapido-50', 'combo-15', 'aventura-5-jefes', 'aventura-completa', 'planetas-10', 'racha-30-dias']) {
    assert.ok(achievements.some((a) => a.id === id), id);
  }
  const brainy = achievements.find((a) => a.id === 'aciertos-500');
  assert.deepEqual(brainy.tiers.map((tier) => [tier.tier, tier.name, tier.target]), [[1, 'bronce', 500], [2, 'plata', 1500], [3, 'oro', 4000]]);
  assert.ok(brainy.unlocks.some((u) => u.kind === 'pack' && u.id === 'logro'), 'desbloquea el planeta de prueba «logro»');
  assert.ok(brainy.unlocks.some((u) => u.kind === 'title' && u.id === 'cerebrito'));
});

test('logros: se consiguen jugando, pagan una sola vez, avisan en /api/me y desbloquean planeta y título', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  const before = (await meOf(client)).user;
  assert.equal(before.ownedPacks.includes('logro'), false);

  answerCorrectly(srv, id, 499, { ms: 9000 });
  let list = (await client.get('/api/achievements')).body.achievements;
  assert.deepEqual([list.find((a) => a.id === 'aciertos-500').tier, list.find((a) => a.id === 'aciertos-500').progress], [0, 499]);
  assert.equal(srv.services.inventory.ownsItem(id, 'title', 'cerebrito'), false);

  const coinsBefore = (await meOf(client)).user.coins;
  const { rewards: result } = srv.services.activity.recordAnswer({ userId: id, questionId: 'alfa-z', packId: 'alfa', difficulty: 1, correct: true, ms: 9000, streak: 1, mode: 'classic' });
  const unlocked = result.achievements.find((a) => a.id === 'aciertos-500');
  assert.deepEqual([unlocked.tier, unlocked.tierName, unlocked.name], [1, 'bronce', 'Cerebrito']);
  assert.ok(unlocked.reward.coins > 0);
  assert.ok(result.packs.includes('logro'), 'el planeta ligado al logro llega en las mismas recompensas');
  assert.ok(result.items.some((i) => i.kind === 'title' && i.id === 'cerebrito'));

  const me = await meOf(client);
  assert.ok(me.user.ownedPacks.includes('logro'));
  assert.equal(me.user.coins, coinsBefore + result.coins + levelUpCoins(result));
  assert.ok(me.notices.achievements >= 1);
  list = (await client.get('/api/achievements')).body.achievements;
  const brainy = list.find((a) => a.id === 'aciertos-500');
  assert.deepEqual([brainy.tier, brainy.tierName, brainy.isNew, brainy.completed, brainy.progress, brainy.target], [1, 'bronce', true, false, 500, 1500]);
  assert.ok(brainy.unlockedAt);
  assert.equal((await client.post('/api/inventory/equip', { kind: 'title', id: 'cerebrito' })).status, 200);

  // Más aciertos no vuelven a pagar el mismo nivel; consultar la lista tampoco.
  const coins = (await meOf(client)).user.coins;
  const { rewards: more } = srv.services.activity.recordAnswer({ userId: id, questionId: 'alfa-z2', packId: 'alfa', difficulty: 1, correct: true, ms: 9000, streak: 2, mode: 'classic' });
  assert.equal(more.achievements.some((a) => a.id === 'aciertos-500'), false);
  await client.get('/api/achievements');
  await client.get('/api/achievements');
  assert.equal((await meOf(client)).user.coins, coins + more.coins);

  // Marcar como vistos apaga el aviso; hacerlo dos veces no molesta.
  const seen = await client.post('/api/achievements/seen');
  assert.equal(seen.status, 200);
  assert.ok(seen.body.seen >= 1);
  assert.equal((await meOf(client)).notices.achievements, 0);
  assert.deepEqual((await client.post('/api/achievements/seen')).body, { seen: 0 });
  assert.equal((await client.get('/api/achievements')).body.achievements.find((a) => a.id === 'aciertos-500').isNew, false);
  assert.equal((await client.get('/api/achievements')).body.summary.new, 0);
});

test('logros: no hay ninguna ruta para concederse un logro o su recompensa a mano', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  for (const [method, path] of [['post', '/api/achievements/aciertos-500/claim'], ['post', '/api/achievements'], ['put', '/api/achievements/aciertos-500'], ['post', '/api/achievements/unlock']]) {
    const res = await client[method](path, { id: 'aciertos-500', tier: 3 });
    assert.equal(res.status, 404, `${method} ${path}`);
  }
  assert.equal((await client.get('/api/achievements')).body.summary.unlocked, 0);
  assert.equal((await meOf(client)).user.coins, 150);
});

// ───────────────────────── avisos de /api/me ─────────────────────────

test('/api/me: los avisos de economía reflejan lo pendiente', async (t) => {
  const srv = await start(t);
  const a = await srv.registerUser();
  const b = await srv.registerUser();
  const notices = (await meOf(a.client)).notices;
  for (const key of ['dailyReward', 'wheel', 'chests', 'missions', 'achievements', 'friendRequests']) assert.ok(key in notices, key);
  assert.deepEqual([notices.dailyReward, notices.wheel, notices.chests, notices.missions, notices.achievements, notices.friendRequests], [true, true, 0, 0, 0, 0]);

  await b.client.post('/api/friends/requests', { username: a.username });
  srv.services.inventory.addChest(a.id, 'wood', 'test');
  srv.services.inventory.addChest(a.id, 'wood', 'test');
  await a.client.post('/api/daily/claim');
  await a.client.post('/api/daily/wheel/spin', {}, {});
  const after = (await meOf(a.client)).notices;
  assert.equal(after.dailyReward, false);
  assert.equal(after.wheel, false);
  assert.ok(after.chests >= 2);
  assert.equal(after.friendRequests, 1);
  assert.equal(after.achievements, 1, 'el logro de la primera tirada de ruleta');
  assert.equal((await meOf(b.client)).notices.friendRequests, 0);
  assert.equal(createRng('x').int(1, 1), 1); // el RNG con semilla sigue disponible para los tests de botín
});
