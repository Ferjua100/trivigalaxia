// Viaje completo de un jugador, paso a paso, SOLO con peticiones reales (HTTP + WebSocket).
// Lo usan los tests de integración (tests/integration/journey-*.test.js, con el contenido de
// prueba) y el script de comprobación contra un servidor de verdad con el contenido real.
//
// El kit no sabe nada del servidor por dentro: recibe un «entorno» con lo mínimo
//   { newClient(), openWs(opts), oracle(question) }
// donde `oracle` devuelve la respuesta correcta de una pregunta pública (en los tests,
// correctAnswerFor; contra el contenido real, una búsqueda en content/packs).
import assert from 'node:assert/strict';
import { TEST_ADULT_PASSWORD } from './helpers.js';

export const REWARD_KEYS = ['achievements', 'chests', 'coins', 'gems', 'items', 'levelUps', 'missions', 'packs', 'powerups', 'xp'];
export const WALLET_KEYS = ['coins', 'gems', 'level', 'trophies', 'xp', 'xpInLevel', 'xpToNext'];
export const SOLO_QUESTION_KEYS = ['canSkipSound', 'd', 'double', 'eliminated', 'id', 'image', 'leadMs', 'map', 'number', 'optionImages', 'options', 'packId', 'powerup', 'q', 'remainingMs', 'secondChance', 'seq', 'shield', 'sound', 't', 'timeLimitMs'];
export const ONLINE_QUESTION_KEYS = ['d', 'id', 'image', 'map', 'optionImages', 'options', 'packId', 'q', 'sound', 't'];
export const NOTICE_KEYS = ['achievements', 'birds', 'chessTournament', 'chests', 'clans', 'classics', 'crosswords', 'dailyChallenge', 'dailyReward', 'drawReports', 'emotes', 'friendRequests', 'gamesMenu', 'gifts', 'guides', 'helpGifts', 'homeworkPending', 'levelNews', 'messageAlerts', 'missions', 'questionReports', 'review', 'soloGame', 'torres', 'wheel'];
export const PUBLIC_PROFILE_KEYS = ['equipped', 'id', 'league', 'level', 'trophies', 'username'];

const keysOf = (object) => Object.keys(object).sort();
const WS_TIMEOUT = 20_000;

/**
 * Tiempos del juego online para los tests del viaje (se suman a FAST_TIMINGS de tests/rt-kit.js).
 * En el viaje todos los jugadores contestan siempre, así que cada pregunta se cierra en cuanto
 * llega la última respuesta: una ventana amplia no hace el test más lento, pero evita que una
 * máquina cargada deje a alguien sin contestar a tiempo (y cambie los aciertos esperados).
 */
export const JOURNEY_TIMINGS = Object.freeze({ secondMs: 400, answerGraceMs: 100, inviteTtlMs: 15_000, reconnectGraceMs: 5_000 });

/** Comprueba el formato uniforme de error de la API y devuelve el objeto `error`. */
export function expectError(res, status, code) {
  assert.equal(res.status, status, `se esperaba ${status} ${code} y llegó ${res.status}: ${res.text}`);
  assert.equal(res.body?.error?.code, code, res.text);
  assert.equal(typeof res.body.error.message, 'string');
  assert.ok(res.body.error.message.length > 0);
  assert.deepEqual(keysOf(res.body).sort(), ['error']);
  assert.ok(keysOf(res.body.error).every((key) => ['code', 'details', 'message'].includes(key)), res.text);
  return res.body.error;
}

export function expectOk(res, what = 'la petición') {
  assert.equal(res.status, 200, `${what} debería responder 200 y respondió ${res.status}: ${res.text}`);
  return res.body;
}

/** El objeto `rewards` lleva siempre todas sus claves (SPEC §7); coinsCapped, guides y emotes, solo si toca. */
export function expectRewards(rewards) {
  assert.ok(rewards && typeof rewards === 'object', 'falta rewards');
  assert.deepEqual(keysOf(rewards).filter((key) => !['coinsCapped', 'guides', 'emotes'].includes(key)), REWARD_KEYS);
  for (const key of ['coins', 'gems', 'xp']) assert.ok(Number.isInteger(rewards[key]) && rewards[key] >= 0, `rewards.${key}`);
  for (const key of ['levelUps', 'chests', 'items', 'packs', 'achievements', 'missions']) assert.ok(Array.isArray(rewards[key]), `rewards.${key}`);
  for (const a of rewards.achievements) assert.ok(a.id && a.name && a.icon && a.tier >= 1, 'logro con id, name, icon y tier');
  for (const m of rewards.missions) assert.ok(m.id && m.name && m.claimable === true, 'misión completada con id y nombre');
  return rewards;
}

export function expectWallet(wallet) {
  assert.deepEqual(keysOf(wallet), WALLET_KEYS);
  return wallet;
}

/** Una pregunta en juego nunca lleva la solución. */
function expectSoloQuestion(question) {
  assert.deepEqual(keysOf(question), SOLO_QUESTION_KEYS);
  if (question.t === 'multiple') assert.equal(question.options.length, 4); else assert.equal(question.options, null);
}

/** Respuesta incorrecta (y no eliminada) para una pregunta pública. */
export function wrongAnswer(question, oracle, eliminated = []) {
  const right = oracle(question);
  if (question.t === 'truefalse') return !right;
  return [0, 1, 2, 3].find((i) => i !== right && !eliminated.includes(i));
}

/**
 * @param {{ newClient: () => object, openWs: (opts?: object) => Promise<object>, oracle: (q: object) => number|boolean, log?: Function, onStep?: (name: string) => void, adultPassword?: string }} env
 *        `onStep` solo lo usa runFullJourney: avisa antes de cada paso (los tests cambian ahí los tiempos del online)
 *        `adultPassword`: la contraseña de adultos del servidor (por defecto, la de los tests)
 */
export function createJourney(env) {
  const { oracle } = env;
  const adultPassword = env.adultPassword ?? TEST_ADULT_PASSWORD;
  const log = env.log ?? (() => {});
  /** Respuestas reales guardadas por nombre (para contrastar la documentación). */
  const trace = {};
  const keep = (name, body) => { trace[name] ??= body; return body; };
  let nameCounter = 0;

  // ───────────────────────── cuentas ─────────────────────────

  /** Apodo único hecho solo de letras (los dígitos confunden al filtro de palabras). */
  function uniqueName(prefix) {
    const letters = 'bcdfghjklmnpqrtvwz';
    let n = (Date.now() % 100000) * 20 + nameCounter++;
    let out = '';
    for (let i = 0; i < 6; i++) { out += letters[n % letters.length]; n = Math.floor(n / letters.length); }
    return `${prefix}${out}`.slice(0, 16);
  }

  async function register(prefix, { grade = 3, avatar = 'michi' } = {}) {
    const client = env.newClient();
    const username = uniqueName(prefix);
    const password = 'secreto-123';
    const availability = expectOk(await client.get(`/api/auth/available?username=${encodeURIComponent(username)}`));
    assert.equal(availability.available, true);
    const body = keep('register', expectOk(await client.post('/api/auth/register', { username, password, grade, avatar }), 'el registro'));
    assert.equal(body.user.username, username);
    assert.equal(body.user.equipped.avatar, avatar);
    assert.match(body.recoveryCode, /^[A-ZÑ]+-[A-ZÑ]+-\d{4}$/);
    assert.equal(body.newDay.streak, 1);
    expectRewards(body.newDay.rewards);
    const taken = expectOk(await client.get(`/api/auth/available?username=${encodeURIComponent(username.toUpperCase())}`));
    assert.deepEqual([taken.available, taken.reason], [false, 'taken']);
    log(`registrado ${username}`);
    return { client, username, password, id: body.user.id, recoveryCode: body.recoveryCode, grade, ws: null };
  }

  async function me(player) {
    const body = keep('me', expectOk(await player.client.get('/api/me')));
    assert.deepEqual(keysOf(body), ['control', 'day', 'newDay', 'nextDayInMs', 'notices', 'serverTime', 'user', 'week']);
    assert.deepEqual(keysOf(body.notices), NOTICE_KEYS, 'todas las áreas aportan sus avisos');
    for (const [key, value] of Object.entries(body.notices)) assert.notEqual(value, undefined, `aviso ${key}`);
    return body;
  }

  /** Sesión: sin cookie no se entra; salir y volver a entrar conserva la cuenta. */
  async function sessionRoundTrip(player) {
    expectError(await env.newClient().get('/api/me'), 401, 'unauthorized');
    expectOk(await player.client.post('/api/auth/logout'));
    expectError(await player.client.get('/api/me'), 401, 'unauthorized');
    expectError(await player.client.post('/api/auth/login', { username: player.username, password: 'no-es-esta' }), 401, 'invalid_credentials');
    const body = keep('login', expectOk(await player.client.post('/api/auth/login', { username: player.username.toLowerCase(), password: player.password })));
    assert.equal(body.user.id, player.id);
    assert.equal(body.newDay, null, 'el día ya se contó al registrarse');
  }

  // ───────────────────────── planetas ─────────────────────────

  async function packs(player) {
    const body = keep('packs', expectOk(await player.client.get('/api/packs')));
    const owned = body.packs.filter((pack) => pack.owned).map((pack) => pack.id);
    const free = body.packs.filter((pack) => pack.unlock.type === 'free').map((pack) => pack.id);
    assert.ok(free.length >= 2, 'hay planetas gratuitos');
    assert.ok(free.every((id) => owned.includes(id)));
    assert.equal(body.totals.owned, owned.length);
    for (const pack of body.packs) {
      assert.equal(pack.questions, undefined, 'las preguntas no se sirven con los planetas');
      assert.deepEqual(keysOf(pack.unlockProgress).filter((key) => !['price', 'value'].includes(key)), ['current', 'done', 'owned', 'target', 'type']);
    }
    return { body, owned, free, byId: new Map(body.packs.map((pack) => [pack.id, pack])) };
  }

  // ───────────────────────── partidas individuales ─────────────────────────

  /**
   * Juega una partida individual entera. `plan(i, question)` → true (acierta), false (falla) o null
   * (deja pasar el tiempo). `stopAfter` termina con `finish` tras ese número de respuestas.
   */
  async function playSolo(player, create, { plan = () => true, stopAfter = Infinity, name = create.mode } = {}) {
    let body = expectOk(await player.client.post('/api/games', create), `crear partida ${create.mode}`);
    keep(`game:create:${name}`, body);
    assert.equal(body.game.mode, create.mode);
    let answered = 0;
    while (!body.finished) {
      if (answered >= stopAfter) {
        body = expectOk(await player.client.post('/api/games/current/finish'), 'terminar la partida');
        break;
      }
      const { question } = body;
      expectSoloQuestion(question);
      assert.ok(!JSON.stringify(body.game).includes('correctAnswer'), 'el estado no lleva soluciones');
      const choice = plan(answered, question);
      const answer = choice === null ? null : choice ? oracle(question) : wrongAnswer(question, oracle, question.eliminated);
      body = expectOk(await player.client.post('/api/games/current/answer', { seq: question.seq, answer, advance: true }), 'responder');
      if (body.result) {
        assert.equal(body.result.correct, choice === true, `corrección de ${question.id}`);
        assert.equal(typeof body.result.explanation, 'string');
        keep(`game:answer:${name}`, body);
      }
      answered++;
    }
    keep(`game:end:${name}`, body);
    assert.equal(body.game.phase, 'finished');
    expectRewards(body.rewards);
    expectWallet(body.wallet);
    const current = expectOk(await player.client.get('/api/games/current'));
    assert.equal(current.game, null, 'al terminar ya no hay partida en curso');
    return body;
  }

  /** Partida rápida perfecta y lo que debe mover: premios, monedero, misiones, logros y avisos. */
  async function classicGame(player, packIds) {
    const before = (await me(player)).user;
    const end = await playSolo(player, { mode: 'classic', packIds, difficulty: 1 });
    const { summary, rewards, wallet } = end;
    assert.deepEqual([summary.answered, summary.correct, summary.perfect, summary.counted], [10, 10, true, true]);
    assert.equal(summary.answers.length, 10);
    assert.ok(summary.earnings.answerCoins > 0 && summary.earnings.perfectCoins > 0 && summary.earnings.answerXp > 0);
    const ids = rewards.achievements.map((a) => a.id);
    for (const id of ['primer-acierto', 'combo-5', 'combo-10', 'perfecta-1']) assert.ok(ids.includes(id), `la primera partida perfecta da el logro ${id}`);
    const fromLevels = rewards.levelUps.reduce((sum, up) => sum + up.rewards.coins, 0);
    assert.equal(wallet.coins, before.coins + rewards.coins + fromLevels, 'wallet = saldo anterior + rewards + premios de nivel');
    assert.equal(wallet.xp, before.xp + rewards.xp);
    const after = await me(player);
    assert.equal(after.user.coins, wallet.coins);
    assert.equal(after.notices.soloGame, null);
    assert.ok(after.notices.achievements >= 4, 'los logros nuevos se avisan en /api/me');
    assert.deepEqual(after.user.settings.lastPacks, packIds);
    assert.equal(after.user.settings.lastMode, 'classic');
    const last = keep('game:last', expectOk(await player.client.get('/api/games/last')));
    assert.equal(last.result.summary.gameId, summary.gameId);
    return end;
  }

  async function missionsAndAchievements(player) {
    const missions = keep('missions', expectOk(await player.client.get('/api/missions')));
    assert.equal(missions.daily.missions.length, 3);
    assert.equal(missions.weekly.missions.length, 3);
    const all = [...missions.daily.missions, ...missions.weekly.missions];
    assert.ok(all.some((m) => m.progress > 0), `alguna misión avanza con una partida: ${all.map((m) => `${m.id}=${m.progress}`).join(', ')}`);
    assert.equal(missions.claimable, all.filter((m) => m.claimable).length);
    const achievements = keep('achievements', expectOk(await player.client.get('/api/achievements')));
    assert.ok(achievements.achievements.length >= 40);
    assert.ok(achievements.summary.unlocked >= 4);
    assert.equal((await me(player)).notices.achievements, achievements.summary.new);
    const seen = keep('achievements:seen', expectOk(await player.client.post('/api/achievements/seen')));
    assert.equal(seen.seen, achievements.summary.new);
    assert.equal((await me(player)).notices.achievements, 0);
    return { missions, achievements };
  }

  /** Reclama las misiones completadas (si hay) y comprueba el aviso. */
  async function claimMissions(player) {
    const before = (await me(player)).notices.missions;
    const body = keep('missions:claim-all', expectOk(await player.client.post('/api/missions/claim-all')));
    assert.equal(body.claimed.length, before);
    expectRewards(body.rewards);
    assert.equal((await me(player)).notices.missions, 0);
    return body;
  }

  /** Juega partidas rápidas perfectas hasta tener al menos `coins` monedas. */
  async function earnCoins(player, coins, packIds) {
    for (let i = 0; i < 30; i++) {
      const { user } = await me(player);
      if (user.coins >= coins) return user.coins;
      await playSolo(player, { mode: 'classic', packIds, difficulty: 3 }, { name: 'classic-extra' });
    }
    throw new Error(`no se han podido reunir ${coins} monedas jugando`);
  }

  // ───────────────────────── tienda, cofres, diaria ─────────────────────────

  async function shop(player, freePacks) {
    const catalog = keep('shop', expectOk(await player.client.get('/api/shop')));
    assert.equal(catalog.powerups.length, 5);
    const pack = catalog.packs.filter((p) => p.state === 'buyable' && p.price.currency === 'coins').sort((a, b) => a.price.amount - b.price.amount)[0];
    assert.ok(pack, 'hay algún planeta a la venta por monedas');
    const locked = catalog.packs.find((p) => p.state === 'locked');

    // comodín
    const powerupsBefore = (await me(player)).user.powerups;
    const boughtPowerup = keep('shop:buy:powerup', expectOk(await player.client.post('/api/shop/buy', { kind: 'powerup', id: 'skip', qty: 2 })));
    assert.deepEqual(boughtPowerup.rewards.powerups, { skip: 2 });
    assert.ok(boughtPowerup.rewards.achievements.some((a) => a.id === 'primera-compra'));
    assert.equal((await me(player)).user.powerups.skip, powerupsBefore.skip + 2);

    // planeta
    await earnCoins(player, pack.price.amount, freePacks);
    const { coins: coinsBefore, ownedPacks: owned } = (await me(player)).user;
    const bought = keep('shop:buy:pack', expectOk(await player.client.post('/api/shop/buy', { kind: 'pack', id: pack.id })));
    assert.deepEqual(bought.rewards.packs, [pack.id]);
    // «Nuevo mundo» llega con la compra, salvo que un desbloqueo automático (nivel) ya lo hubiera dado antes.
    const newWorld = expectOk(await player.client.get('/api/achievements')).achievements.find((a) => a.id === 'primer-planeta');
    assert.ok(newWorld.tier >= 1);
    if (owned.length === freePacks.length) assert.ok(bought.rewards.achievements.some((a) => a.id === 'primer-planeta'));
    assert.equal(bought.wallet.coins, coinsBefore - bought.purchase.price + bought.rewards.coins);
    const after = await me(player);
    assert.ok(after.user.ownedPacks.includes(pack.id));
    expectError(await player.client.post('/api/shop/buy', { kind: 'pack', id: pack.id }), 409, 'already_owned');
    if (locked) expectError(await player.client.post('/api/shop/buy', { kind: 'pack', id: locked.id }), 403, 'locked');
    expectError(await player.client.post('/api/shop/buy', { kind: 'pack', id: 'no-existe' }), 404, 'not_found');
    expectError(await player.client.post('/api/shop/buy', { kind: 'powerup', id: 'fifty', qty: 0 }), 400, 'validation');
    expectError(await player.client.post('/api/shop/buy', { kind: 'chest', id: 'gold', qty: 5 }), 400, 'not_enough_gems');
    return { packId: pack.id };
  }

  async function chest(player, freePacks) {
    await earnCoins(player, 300, freePacks);
    const bought = keep('shop:buy:chest', expectOk(await player.client.post('/api/shop/buy', { kind: 'chest', id: 'silver' })));
    assert.deepEqual(bought.rewards.chests, ['silver']);
    const inventory = keep('inventory', expectOk(await player.client.get('/api/inventory')));
    const pending = inventory.chests.filter((c) => c.type === 'silver');
    assert.ok(pending.length >= 1);
    assert.equal((await me(player)).notices.chests, inventory.chests.length);
    const coinsBefore = (await me(player)).user.coins;
    const opened = keep('chest:open', expectOk(await player.client.post(`/api/inventory/chests/${pending[0].id}/open`)));
    assert.ok(opened.contents.some((c) => c.type === 'coins' && c.amount >= 120 && c.amount <= 300));
    assert.ok(opened.rewards.achievements.some((a) => a.id === 'cofres-1'));
    assert.equal(opened.wallet.coins, coinsBefore + opened.rewards.coins + opened.rewards.levelUps.reduce((sum, up) => sum + up.rewards.coins, 0));
    assert.equal((await me(player)).notices.chests, inventory.chests.length - 1);
    expectError(await player.client.post(`/api/inventory/chests/${pending[0].id}/open`), 404, 'not_found');

    // equipar algo que ya es suyo y algo que no
    const frame = inventory.items.frame.find((item) => item.owned);
    const equipped = keep('inventory:equip', expectOk(await player.client.post('/api/inventory/equip', { kind: 'frame', id: frame.id })));
    assert.equal(equipped.equipped.frame, frame.id);
    // Se mira el inventario DESPUÉS de abrir el cofre: puede haber dado justo ese avatar.
    const notMine = expectOk(await player.client.get('/api/inventory')).items.avatar.find((item) => !item.owned);
    expectError(await player.client.post('/api/inventory/equip', { kind: 'avatar', id: notMine.id }), 403, 'locked');
    return opened;
  }

  async function dailyRewardAndWheel(player) {
    assert.deepEqual([(await me(player)).notices.dailyReward, (await me(player)).notices.wheel], [true, true]);
    const state = keep('daily', expectOk(await player.client.get('/api/daily')));
    assert.equal(state.loginReward.available, true);
    assert.equal(state.loginReward.calendar.length, 7);
    assert.equal(state.wheel.sectors.length, 8);
    assert.ok(state.wheel.sectors.every((sector) => sector.weight === undefined), 'los pesos de la ruleta no viajan');
    const claimed = keep('daily:claim', expectOk(await player.client.post('/api/daily/claim')));
    assert.equal(claimed.cycleDay, 1);
    assert.ok(claimed.rewards.coins >= claimed.reward.coins);
    expectError(await player.client.post('/api/daily/claim'), 409, 'conflict');
    const spin = keep('daily:spin', expectOk(await player.client.post('/api/daily/wheel/spin')));
    assert.deepEqual(spin.sector, state.wheel.sectors[spin.index]);
    assert.ok(spin.rewards.achievements.some((a) => a.id === 'ruleta-1'));
    expectError(await player.client.post('/api/daily/wheel/spin'), 409, 'conflict');
    const after = await me(player);
    assert.deepEqual([after.notices.dailyReward, after.notices.wheel], [false, false]);
    const again = expectOk(await player.client.get('/api/daily'));
    assert.equal(again.loginReward.claimedToday, true);
    assert.equal(again.wheel.lastResult.index, spin.index);
    return { claimed, spin };
  }

  // ───────────────────────── campaña, reto diario, repaso ─────────────────────────

  async function adventureLevelOne(player, packId) {
    const map = keep('adventure', expectOk(await player.client.get('/api/adventure')));
    const planet = map.planets.find((p) => p.packId === packId);
    assert.deepEqual([planet.owned, planet.nextLevel, planet.levels[0].unlocked, planet.levels[1].unlocked], [true, 1, true, false]);
    expectError(await player.client.post('/api/games', { mode: 'adventure', packId, level: 2 }), 403, 'locked');
    const starsBefore = (await me(player)).user.stars;
    const end = await playSolo(player, { mode: 'adventure', packId, level: 1, difficulty: 1 });
    assert.equal(end.summary.stars, 3);
    assert.deepEqual([end.summary.adventure.passed, end.summary.adventure.firstClear, end.summary.adventure.nextLevel, end.summary.adventure.nextLevelUnlocked], [true, true, 2, true]);
    assert.equal(end.summary.earnings.starCoins, 30);
    assert.ok(end.rewards.achievements.some((a) => a.id === 'primer-nivel'));
    const one = keep('adventure:planet', expectOk(await player.client.get(`/api/adventure/${packId}`)));
    assert.deepEqual([one.planet.stars, one.planet.levelsCleared, one.planet.levels[1].unlocked], [3, 1, true]);
    assert.equal((await me(player)).user.stars, starsBefore + 3);
    const inPacks = expectOk(await player.client.get(`/api/packs/${packId}`));
    assert.deepEqual([inPacks.pack.adventure.stars, inPacks.pack.adventure.levelsCleared], [3, 1]);
    return end;
  }

  async function dailyChallenge(player) {
    assert.equal((await me(player)).notices.dailyChallenge, true);
    const status = keep('daily-challenge', expectOk(await player.client.get('/api/daily-challenge')));
    assert.deepEqual([status.status, status.canPlay], ['available', true]);
    const end = await playSolo(player, { mode: 'daily' }, { plan: (i) => i !== 9 });
    assert.equal(end.game.powerups.allowed, false);
    assert.deepEqual([end.summary.correct, end.summary.daily.rank >= 1, end.summary.earnings.dailyCoins > 0], [9, true, true]);
    const error = expectError(await player.client.post('/api/games', { mode: 'daily' }), 409, 'conflict');
    assert.equal(error.details.reason, 'daily_played');
    const done = keep('daily-challenge:done', expectOk(await player.client.get('/api/daily-challenge')));
    assert.deepEqual([done.status, done.canPlay, done.myScore.score], ['done', false, end.summary.score]);
    assert.equal((await me(player)).notices.dailyChallenge, false);
    const board = keep('leaderboard:daily', expectOk(await player.client.get('/api/leaderboards/daily')));
    assert.equal(board.me.value, end.summary.score);
    assert.ok(board.entries.some((entry) => entry.isMe));
    return end;
  }

  /** El fallo del reto diario (y otro a propósito) quedan en la lista; el repaso los trabaja. */
  async function review(player, packIds) {
    await playSolo(player, { mode: 'classic', packIds, difficulty: 1 }, { plan: (i) => i > 2, name: 'classic-fallos' });
    const state = keep('review', expectOk(await player.client.get('/api/review')));
    assert.ok(state.pending >= 4, `hay fallos que repasar (${state.pending})`);
    assert.equal((await me(player)).notices.review, state.pending);
    const first = await playSolo(player, { mode: 'review' });
    assert.equal(first.summary.total, Math.min(10, state.pending));
    assert.deepEqual(first.summary.review, { cleared: 0, remaining: state.pending }, 'con un acierto aún no salen de la lista');
    assert.ok(first.rewards.achievements.some((a) => a.id === 'repaso-1'));
    const second = await playSolo(player, { mode: 'review' });
    assert.equal(second.summary.review.cleared, first.summary.total, 'al segundo acierto seguido salen de la lista');
    assert.ok(second.game.answered === second.summary.review.cleared && second.result.clearedFromReview === true);
    assert.equal((await me(player)).notices.review, state.pending - second.summary.review.cleared);
    return second;
  }

  /** Contrarreloj y supervivencia cortas, terminadas con `finish` (cobrando). */
  async function endlessModes(player, packIds) {
    const timeattack = await playSolo(player, { mode: 'timeattack', packIds, difficulty: 1 }, { stopAfter: 6 });
    assert.deepEqual([timeattack.summary.correct, timeattack.summary.counted, timeattack.game.clock.running], [6, true, false]);
    const survival = await playSolo(player, { mode: 'survival', packIds, difficulty: 1 }, { plan: (i) => i < 6 });
    assert.deepEqual([survival.summary.correct, survival.summary.wrong, survival.summary.lives], [6, 3, 0]);
    const records = keep('game:records', expectOk(await player.client.get('/api/games/records')));
    assert.deepEqual([records.records.modes.timeattack.bestCorrect, records.records.modes.survival.bestCorrect], [6, 6]);
    keep('game:overview', expectOk(await player.client.get('/api/games/overview')));
    return { timeattack, survival };
  }

  /**
   * Escalera estelar (docs/ESCALERA.md) hasta la cima: sin reloj, confirmando cada respuesta y pidiendo la siguiente. Los diez
   * primeros peldaños, sin comodines; después gasta los tres, uno por pregunta.
   */
  async function ladderGame(player, packIds, { difficulty = 1 } = {}) {
    let body = expectOk(await player.client.post('/api/games', { mode: 'ladder', packIds, difficulty }), 'crear la escalera');
    keep('game:create:ladder', body);
    assert.deepEqual([body.game.mode, body.game.total, body.game.ladder.step, body.game.ladder.canWalk, body.game.powerups.allowed], ['ladder', 15, 0, false, false]);
    const lifelines = { 11: 'half', 12: 'crowd', 13: 'lumi' };
    for (let step = 1; step <= 15; step++) {
      let { question } = body;
      assert.deepEqual(keysOf(question), [...SOLO_QUESTION_KEYS, 'lifelines'].sort());
      assert.deepEqual([question.t, question.options.length, question.timeLimitMs, question.remainingMs, question.sound], ['multiple', 4, null, null, null]);
      const right = oracle(question);
      if (lifelines[step]) {
        const used = expectOk(await player.client.post('/api/games/current/lifeline', { lifeline: lifelines[step], seq: question.seq }), `usar el comodín ${lifelines[step]}`);
        keep(`game:lifeline:${lifelines[step]}`, used);
        const { effect } = used;
        assert.deepEqual([used.lifeline, used.game.ladder.lifelines[effect.id], used.question.lifelines], [lifelines[step], false, [effect]]);
        if (effect.id === 'half') assert.ok(effect.removed.length === 2 && !effect.removed.includes(right), '«Mitad» quita dos que no son');
        if (effect.id === 'crowd') assert.ok(effect.votes.reduce((sum, n) => sum + n, 0) === 100 && [...effect.votes].sort((a, b) => b - a).slice(0, 2).includes(effect.votes[right]), 'la buena, entre las dos más votadas');
        if (effect.id === 'lumi') assert.ok(effect.kind === 'sure' ? effect.option === right : effect.option !== right, 'Lumi no dice nada falso');
        question = used.question;
        assert.ok(!question.eliminated.includes(right));
      }
      assert.ok(!JSON.stringify(body.game).includes('correctAnswer'), 'el estado no lleva soluciones');
      body = expectOk(await player.client.post('/api/games/current/answer', { seq: question.seq, answer: right }), 'confirmar la respuesta');
      keep('game:answer:ladder', body);
      assert.deepEqual([body.result.correct, body.game.ladder.step, body.question], [true, step, null]);
      if (step < 15) {
        assert.deepEqual([body.finished, body.game.phase, body.game.ladder.canWalk], [false, 'feedback', true]);
        body = expectOk(await player.client.post('/api/games/current/next'), 'pedir la siguiente pregunta');
      }
    }
    keep('game:end:ladder', body);
    const { summary } = body;
    assert.deepEqual([body.finished, summary.ladder.outcome, summary.ladder.finalStep, summary.correct, summary.total], [true, 'top', 15, 15, 15]);
    assert.deepEqual(summary.ladder.lifelinesUsed, ['half', 'crowd', 'lumi']);
    assert.deepEqual([summary.earnings.ladderCoins, summary.earnings.answerCoins, summary.earnings.perfectCoins], [summary.ladder.coins, 0, 0]);
    expectRewards(body.rewards);
    expectWallet(body.wallet);
    const ids = body.rewards.achievements.map((a) => a.id);
    for (const id of ['escalera-peldanos', 'escalera-sin-comodines']) assert.ok(ids.includes(id), `la primera cima da el logro ${id}`);
    assert.equal(expectOk(await player.client.get('/api/games/current')).game, null, 'al terminar ya no hay partida en curso');
    const records = expectOk(await player.client.get('/api/games/records'));
    assert.equal(records.records.modes.ladder.bestCorrect, 15);
    return body;
  }

  // ───────────────────────── WebSocket ─────────────────────────

  async function connect(player) {
    const ws = await env.openWs({ client: player.client, timeout: WS_TIMEOUT });
    const hello = keep('ws:hello', await ws.waitFor('hello'));
    assert.equal(hello.user.id, player.id);
    ws.send({ t: 'session_get' });
    const session = keep('ws:session', await ws.waitFor('session'));
    assert.equal(session.room, null);
    ws.send({ t: 'ping', c: 7 });
    const pong = await ws.waitFor('pong');
    assert.equal(pong.c, 7);
    player.ws = ws;
    return ws;
  }

  async function connectGuest(name) {
    const ws = await env.openWs({ guest: true, timeout: WS_TIMEOUT });
    const hello = keep('ws:hello:guest', await ws.waitFor('hello'));
    assert.equal(hello.user, null);
    assert.match(hello.guest.token, /^[0-9a-f]{32}$/);
    return { ws, name, token: hello.guest.token, isGuest: true };
  }

  const waitRoom = (ws, where) => ws.waitFor('room', { timeout: WS_TIMEOUT, where: (msg) => where(msg.room, msg.you, msg) });
  const wsError = (ws, code) => ws.waitFor('error', { timeout: WS_TIMEOUT, where: (msg) => msg.code === code });

  /** Mientras la pregunta está abierta no viaja nada que permita saber la solución. */
  function assertNoOnlineLeak(msg) {
    const { room, you } = msg;
    if (room.phase !== 'question') return;
    assert.equal(room.round.reveal, undefined);
    assert.deepEqual(keysOf(room.round.question), ONLINE_QUESTION_KEYS);
    assert.ok(!/"(correctAnswer|explanation|key|order|a|x)":/.test(JSON.stringify(msg)), 'la instantánea de pregunta no lleva la solución');
    if (you.role === 'player' && !you.answered) assert.equal(you.answer, null);
  }

  /**
   * Juega la partida de la sala `code` hasta el final (el código descarta instantáneas atrasadas
   * de una sala anterior). `seats` = [{ ws, plan(index) → true|false|null }];
   * los que no juegan (el profesor) pasan `plan: null`. Devuelve la instantánea final de cada uno.
   */
  async function playOnline(code, seats, { onQuestion } = {}) {
    const finals = new Array(seats.length).fill(null);
    for (let index = 0; finals.some((final) => final === null); index++) {
      const snapshots = await Promise.all(seats.map((seat, i) => finals[i] ?? waitRoom(seat.ws, (room, you) => room.code === code && (room.phase === 'finished'
        || (room.phase === 'question' && room.round.index === index && !room.paused && (you.role !== 'player' || !you.answered))))));
      for (const [i, snapshot] of snapshots.entries()) {
        if (snapshot.room.phase === 'finished') { finals[i] = snapshot; continue; }
        assertNoOnlineLeak(snapshot);
        keep('ws:room:question', snapshot);
        const seat = seats[i];
        const choice = seat.plan ? seat.plan(index) : null;
        if (choice === null || snapshot.you.role !== 'player') continue;
        const { question } = snapshot.room.round;
        seat.ws.send({ t: 'answer', index, answer: choice ? oracle(question) : wrongAnswer(question, oracle) });
      }
      if (onQuestion) await onQuestion(index, snapshots);
      if (index > 40) throw new Error('la partida online no termina');
    }
    return finals;
  }

  // ───────────────────────── amigos y clasificaciones ─────────────────────────

  async function friends(a, b) {
    const search = keep('friends:search', expectOk(await a.client.get(`/api/friends/search?q=${encodeURIComponent(b.username.slice(0, 4))}`)));
    assert.ok(search.results.some((r) => r.id === b.id && r.relation === 'none'));
    const request = keep('friends:request', expectOk(await a.client.post('/api/friends/requests', { username: b.username })));
    assert.equal(request.status, 'pending');
    const update = keep('ws:friends_update', await b.ws.waitFor('friends_update', { timeout: WS_TIMEOUT }));
    assert.deepEqual([update.reason, update.user.id], ['request', a.id]);
    assert.equal((await me(b)).notices.friendRequests, 1);
    expectError(await a.client.post('/api/friends/requests', { username: b.username }), 409, 'conflict');
    expectError(await a.client.post('/api/friends/requests', { username: a.username }), 400, 'validation');
    const accepted = keep('friends:accept', expectOk(await b.client.post(`/api/friends/requests/${a.id}/accept`)));
    assert.equal(accepted.status, 'accepted');
    assert.ok(expectRewards(accepted.rewards).achievements.some((x) => x.id === 'primer-amigo'));
    const told = await a.ws.waitFor('friends_update', { timeout: WS_TIMEOUT });
    assert.deepEqual([told.reason, told.user.id], ['accepted', b.id]);
    assert.equal((await me(b)).notices.friendRequests, 0);
    const list = keep('friends', expectOk(await a.client.get('/api/friends')));
    assert.deepEqual(list.friends.map((f) => [f.id, f.online]), [[b.id, true]], 'el amigo sale conectado (presencia del tiempo real)');
    assert.deepEqual(keysOf(list.friends[0]), [...PUBLIC_PROFILE_KEYS, 'online', 'since'].sort());
    // quien envió la solicitud también recibe su logro (lo verá como nuevo)
    const mine = expectOk(await a.client.get('/api/achievements'));
    assert.ok(mine.achievements.find((x) => x.id === 'primer-amigo').tier >= 1);
    const profile = keep('profile', expectOk(await a.client.get(`/api/profile/${encodeURIComponent(b.username)}`)));
    assert.deepEqual([profile.profile.relation, profile.profile.online, profile.profile.friends], ['friend', true, 1]);
    assert.ok(!('coins' in profile.profile) && !('grade' in profile.profile), 'el perfil público no enseña nada privado');
    a.ws.send({ t: 'presence_get' });
    const presence = keep('ws:presence_list', await a.ws.waitFor('presence_list'));
    assert.deepEqual(presence.friends, [{ id: b.id, status: 'online' }]);
    return list;
  }

  async function leaderboards(a, b) {
    const overview = keep('leaderboards', expectOk(await a.client.get('/api/leaderboards')));
    assert.deepEqual(overview.boards.map((board) => board.type), ['xp', 'weekly', 'trophies', 'daily']);
    const meNow = (await me(a)).user;
    for (const type of ['xp', 'weekly', 'trophies', 'daily']) {
      for (const scope of ['global', 'friends']) {
        const board = expectOk(await a.client.get(`/api/leaderboards/${type}?scope=${scope}`));
        keep(`leaderboard:${type}:${scope}`, board);
        assert.ok(board.entries.length <= 50);
        assert.equal(board.me.id, a.id);
        assert.equal(board.me.isMe, true);
        if (scope === 'friends') assert.ok(board.entries.every((entry) => [a.id, b.id].includes(entry.id)), 'en «amigos» solo salimos mis amigos y yo');
        assert.deepEqual(board.entries.map((entry) => entry.rank), board.entries.map((_, i) => i + 1));
      }
    }
    const xp = expectOk(await a.client.get('/api/leaderboards/xp?scope=friends'));
    assert.equal(xp.me.value, meNow.xp);
    assert.deepEqual(xp.entries.map((entry) => entry.id).sort(), [a.id, b.id].sort());
    const weekly = expectOk(await a.client.get('/api/leaderboards/weekly'));
    assert.ok(weekly.me.value > 0, 'las partidas suman a la clasificación semanal');
    expectError(await a.client.get('/api/leaderboards/nada'), 400, 'validation');
    return overview;
  }

  // ───────────────────────── salas ─────────────────────────

  /**
   * Sala privada con invitación a un amigo, un tercero que entra con el código, emotes, comodín
   * y partida completa. `host` acierta todo y gana.
   */
  async function privateRoom(host, friend, third, { packIds, questionCount = 5, name = 'private' } = {}) {
    const online = keep('online', expectOk(await host.client.get('/api/online')));
    assert.deepEqual([online.available, online.canQuick, online.canRooms], [true, true, true]);
    const config = { questionCount, seconds: 10, difficulty: 1, powerups: true, ...(packIds ? { packIds } : {}) };
    host.ws.drain(); // fuera las instantáneas atrasadas de salas anteriores
    host.ws.send({ t: 'room_create', mode: 'private', config });
    const lobby = keep('ws:room:lobby', await waitRoom(host.ws, (room) => room.phase === 'lobby'));
    const { code } = lobby.room;
    assert.match(code, /^[A-Z2-9]{5}$/);
    assert.deepEqual([lobby.room.mode, lobby.you.isHost, lobby.room.config.questionCount], ['private', true, questionCount]);

    const info = keep('online:room', expectOk(await env.newClient().get(`/api/online/rooms/${code}`)));
    assert.deepEqual([info.room.joinable, info.room.guestsAllowed], [true, false]);

    host.ws.send({ t: 'invite_send', userId: friend.id });
    const sent = keep('ws:invite_sent', await host.ws.waitFor('invite_sent', { timeout: WS_TIMEOUT }));
    const invite = keep('ws:invite', await friend.ws.waitFor('invite', { timeout: WS_TIMEOUT }));
    assert.deepEqual([invite.invite.id, invite.invite.code, invite.invite.from.id], [sent.inviteId, code, host.id]);
    friend.ws.send({ t: 'invite_reply', inviteId: invite.invite.id, accept: true });
    await waitRoom(friend.ws, (room) => room.code === code);
    const result = await host.ws.waitFor('invite_result', { timeout: WS_TIMEOUT });
    assert.equal(result.accepted, true);

    const seats = [host, friend];
    if (third) {
      third.ws.send({ t: 'room_join', code: code.toLowerCase() });
      await waitRoom(third.ws, (room) => room.code === code);
      seats.push(third);
    }
    host.ws.send({ t: 'room_start' });
    const notReady = await wsError(host.ws, 'not_ready');
    assert.equal(notReady.details.players.length, seats.length - 1);
    for (const guest of seats.slice(1)) guest.ws.send({ t: 'room_ready', ready: true });
    await waitRoom(host.ws, (room) => room.players.filter((p) => p.ready).length === seats.length - 1);
    friend.ws.send({ t: 'emote', i: 1 });
    const emote = await host.ws.waitFor('emote', { timeout: WS_TIMEOUT });
    assert.deepEqual([emote.kind, emote.i], ['emote', 1]);
    host.ws.send({ t: 'room_start' });

    let usedPowerup = false;
    const finals = await playOnline(code, seats.map((seat, i) => ({ ws: seat.ws, plan: (index) => (i === 0 ? true : index === 0) })), {
      async onQuestion(index, snapshots) {
        const mine = snapshots[0];
        if (mine.room.phase !== 'question') return;
        if (packIds) assert.ok(packIds.includes(mine.room.round.question.packId), 'las preguntas salen de los planetas elegidos');
        // El anfitrión ya ha contestado: el comodín llega tarde y el servidor lo dice.
        if (index === 1 && !usedPowerup) {
          usedPowerup = true;
          host.ws.send({ t: 'powerup', index, id: 'double' });
          await host.ws.waitFor('error', { timeout: WS_TIMEOUT, where: (msg) => msg.re === 'powerup' });
        }
      },
    });
    const [mine] = finals;
    keep(`ws:room:finished:${name}`, mine);
    const { results } = mine.room;
    assert.deepEqual([results.ended, results.questionsPlayed, results.ranking.length], ['completed', questionCount, seats.length]);
    assert.deepEqual([results.ranking[0].userId, mine.you.outcome.place, mine.you.outcome.won], [host.id, 1, true]);
    assert.equal(mine.you.outcome.trophies, null);
    expectRewards(mine.you.outcome.rewards);
    expectWallet(mine.you.outcome.wallet);
    assert.ok(mine.you.outcome.rewards.coins > 0 && mine.you.outcome.rewards.xp > 0);
    assert.equal((await me(host)).user.coins, mine.you.outcome.wallet.coins, 'el monedero del final coincide con /api/me');
    for (const [i, final] of finals.entries()) {
      if (i > 0) assert.deepEqual([final.you.outcome.won, final.you.outcome.place > 1], [false, true]);
    }
    for (const seat of seats) {
      seat.ws.send({ t: 'room_leave' });
      const left = await seat.ws.waitFor('room_left', { timeout: WS_TIMEOUT });
      assert.deepEqual([left.code, left.reason], [code, 'left']);
    }
    const history = keep('online:history', expectOk(await host.client.get('/api/online/history')));
    assert.deepEqual([history.matches[0].roomCode, history.matches[0].mode, history.matches[0].won, history.matches[0].place], [code, 'private', true, 1]);
    return { code, finals };
  }

  /**
   * Batalla rápida entre dos personas (decisión del dueño: nunca hay bots). `player` entra primero y espera
   * solo, sin hora de inicio; al llegar `rival` hay cuenta atrás corta y empiezan. `player` lo acierta todo
   * y `rival` lo falla todo.
   */
  async function quickBattle(player, rival) {
    const before = (await me(player)).user;
    for (const p of [player, rival]) p.ws.drain();
    player.ws.send({ t: 'queue_join' });
    const waiting = keep('ws:queue', await player.ws.waitFor('queue', { timeout: WS_TIMEOUT, where: (msg) => msg.status === 'waiting' }));
    assert.deepEqual([waiting.waiting, waiting.startsAt], [1, null], 'quien busca solo espera sin hora de inicio');
    rival.ws.send({ t: 'queue_join' });
    const together = keep('ws:queue:two', await player.ws.waitFor('queue', { timeout: WS_TIMEOUT, where: (msg) => msg.status === 'waiting' && msg.waiting === 2 }));
    assert.ok(Number.isInteger(together.startsAt) && together.startsAt >= together.since, 'con dos, empieza enseguida');
    const [matched, rivalMatched] = await Promise.all([player, rival].map((p) => p.ws.waitFor('queue', { timeout: WS_TIMEOUT, where: (msg) => msg.status === 'matched' })));
    assert.equal(rivalMatched.code, matched.code);
    const start = await waitRoom(player.ws, (room) => room.code === matched.code);
    assert.equal(start.room.mode, 'quick');
    assert.deepEqual(start.room.players.map((p) => p.userId), [player.id, rival.id], 'solo personas: sin bots');
    assert.equal(start.you.powerups, null, 'en batalla rápida no hay comodines');
    const [final] = await playOnline(matched.code, [{ ws: player.ws, plan: () => true }, { ws: rival.ws, plan: () => false }]);
    keep('ws:room:finished:quick', final);
    const { outcome } = final.you;
    assert.equal(final.room.results.questionsPlayed, 7);
    assert.equal(final.room.results.ranking.length, 2);
    assert.equal(outcome.place, 1);
    assert.ok(Number.isInteger(outcome.trophies.delta));
    assert.equal(outcome.trophies.total, Math.max(0, before.trophies + outcome.trophies.delta));
    assert.equal(final.room.results.ranking.find((line) => line.userId === player.id).trophiesDelta, outcome.trophies.delta);
    expectRewards(outcome.rewards);
    assert.ok(outcome.rewards.coins > 0 && outcome.rewards.xp > 0);
    const after = (await me(player)).user;
    assert.deepEqual([after.trophies, after.league], [outcome.trophies.total, outcome.trophies.league.id]);
    const board = expectOk(await player.client.get('/api/leaderboards/trophies'));
    assert.equal(board.me.value, after.trophies);
    for (const p of [player, rival]) {
      p.ws.send({ t: 'room_leave' });
      await p.ws.waitFor('room_left', { timeout: WS_TIMEOUT });
    }
    return final;
  }

  /**
   * Modo clase: el profesor no juega; entran dos invitados y un alumno con cuenta; informe y CSV.
   * `teacher` tiene que ser ya cuenta de profe (se activa en la zona de adultos: ver adults()).
   */
  async function classRoom(teacher, student, { packIds } = {}) {
    assert.equal(expectOk(await teacher.client.get('/api/online')).canClass, true, 'solo una cuenta de profe crea clases');
    student.ws.send({ t: 'room_create', mode: 'class', config: {} });
    await wsError(student.ws, 'teacher_required');
    const config = { questionCount: 5, seconds: 10, difficulty: 1, pace: 'auto', title: 'Repaso del viaje', ...(packIds ? { packIds } : {}) };
    teacher.ws.drain();
    teacher.ws.send({ t: 'room_create', mode: 'class', config });
    const lobby = keep('ws:room:class:lobby', await waitRoom(teacher.ws, (room) => room.phase === 'lobby' && room.mode === 'class'));
    const { code } = lobby.room;
    assert.deepEqual([lobby.you.role, lobby.room.hostId, lobby.room.players.length, lobby.room.config.powerups], ['host', 'host', 0, false]);
    const info = expectOk(await env.newClient().get(`/api/online/rooms/${code}`));
    assert.deepEqual([info.room.mode, info.room.guestsAllowed, info.room.joinable, info.room.title], ['class', true, true, 'Repaso del viaje']);

    const lucia = await connectGuest('Lucía');
    const marcos = await connectGuest('Marcos');
    lucia.ws.send({ t: 'room_join', code, name: lucia.name });
    await waitRoom(lucia.ws, (room) => room.code === code);
    marcos.ws.send({ t: 'room_join', code, name: 'lucia' });
    await wsError(marcos.ws, 'name_taken');
    marcos.ws.send({ t: 'room_join', code, name: marcos.name });
    await waitRoom(marcos.ws, (room) => room.code === code);
    student.ws.send({ t: 'room_join', code });
    await waitRoom(student.ws, (room) => room.code === code);
    lucia.ws.send({ t: 'room_create', mode: 'private' });
    await wsError(lucia.ws, 'unauthorized');
    teacher.ws.send({ t: 'answer', index: 0, answer: 0 });
    await wsError(teacher.ws, 'not_player');

    const coinsBefore = (await me(student)).user.coins;
    teacher.ws.send({ t: 'room_start' });
    const seats = [{ ws: teacher.ws, plan: null }, { ws: lucia.ws, plan: () => true }, { ws: marcos.ws, plan: (i) => i === 0 || i === 2 }, { ws: student.ws, plan: (i) => i < 4 }];
    const finals = await playOnline(code, seats);
    const [forTeacher, forLucia, , forStudent] = finals;
    keep('ws:room:finished:class', forTeacher);
    const { results } = forTeacher.room;
    assert.deepEqual([results.ended, results.questionsPlayed], ['completed', 5]);
    assert.deepEqual(results.ranking.map((line) => line.name), ['Lucía', student.username, 'Marcos']);
    assert.deepEqual(results.ranking.map((line) => [line.isGuest, line.correctCount]), [[true, 5], [false, 4], [true, 2]]);
    assert.equal(forLucia.you.outcome, null, 'los invitados no ganan recompensas');
    assert.equal(forStudent.you.outcome.won, false, 'en clase no hay ganador');
    expectRewards(forStudent.you.outcome.rewards);
    assert.equal((await me(student)).user.coins, coinsBefore + forStudent.you.outcome.rewards.coins + forStudent.you.outcome.rewards.levelUps.reduce((sum, up) => sum + up.rewards.coins, 0));

    const reportId = forTeacher.you.reportId;
    assert.ok(Number.isInteger(reportId));
    const list = keep('class-reports', expectOk(await teacher.client.get('/api/class-reports')));
    assert.deepEqual([list.reports[0].id, list.reports[0].roomCode, list.reports[0].playerCount], [reportId, code, 3]);
    const report = keep('class-report', expectOk(await teacher.client.get(`/api/class-reports/${reportId}`))).report;
    assert.deepEqual([report.title, report.players.length, report.questions.length, report.summary.questions], ['Repaso del viaje', 3, 5, 5]);
    assert.deepEqual(report.players.map((p) => [p.name, p.correct]), [['Lucía', 5], [student.username, 4], ['Marcos', 2]]);
    assert.ok(report.questions.every((q) => q.answers === 3 && q.correctAnswer !== undefined));
    const csv = await teacher.client.get(`/api/class-reports/${reportId}/csv`);
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(csv.headers.get('content-disposition'), /attachment; filename="informe-clase-/);
    assert.ok(csv.text.includes('Lucía;Invitado') && csv.text.includes(`${student.username};Cuenta`), 'el CSV trae a los alumnos');
    keep('class-report:csv', csv.text);
    expectError(await student.client.get(`/api/class-reports/${reportId}`), 404, 'not_found');
    expectError(await env.newClient().get(`/api/class-reports/${reportId}`), 401, 'unauthorized');

    teacher.ws.send({ t: 'room_leave' });
    for (const seat of [lucia, marcos, student]) {
      const closed = await seat.ws.waitFor('room_closed', { timeout: WS_TIMEOUT });
      assert.equal(closed.code, code);
    }
    await Promise.all([lucia.ws.close(), marcos.ws.close()]);
    return { code, reportId, report };
  }

  // ───────────────────────── paquetes propios ─────────────────────────

  /** Crea un paquete propio jugable (tiene que ser cuenta de profe). Sus respuestas correctas empiezan por «Correcta» (o son verdaderas). */
  async function customPack(player) {
    const empty = keep('custom-packs', expectOk(await player.client.get('/api/custom-packs')));
    assert.equal(empty.limits.minQuestionsToPlay, 5);
    const created = keep('custom-pack:create', expectOk(await player.client.post('/api/custom-packs', { name: 'Los ríos del viaje', description: 'Paquete del viaje completo.', emoji: '🌊' })));
    const { id, packId } = created.pack;
    assert.deepEqual([packId, created.pack.playable], [`custom:${id}`, false]);
    let last = null;
    for (let n = 1; n <= 5; n++) {
      const options = ['Falsa uno', 'Falsa dos', 'Falsa tres', 'Falsa cuatro'].map((text) => `${text} ${n}`);
      options[n % 4] = `Correcta ${n}`;
      last = expectOk(await player.client.post(`/api/custom-packs/${id}/questions`, { d: 1, t: 'multiple', q: `Pregunta propia número ${n}: ¿cuál es?`, o: options, a: n % 4, x: `Porque sí, la ${n}.` }));
    }
    last = keep('custom-pack:question', expectOk(await player.client.post(`/api/custom-packs/${id}/questions`, { d: 2, t: 'truefalse', q: 'Esta afirmación del paquete propio es verdadera.', a: true })));
    assert.deepEqual([last.pack.questionCount, last.pack.playable], [6, true]);
    const error = expectError(await player.client.post(`/api/custom-packs/${id}/questions`, { d: 9, t: 'multiple', q: 'x' }), 400, 'validation');
    assert.equal(error.details.field, 'd');
    const exported = await player.client.get(`/api/custom-packs/${id}/export?format=csv`);
    assert.equal(exported.status, 200);
    assert.ok(exported.text.includes('dificultad;tipo;pregunta'));
    const online = expectOk(await player.client.get('/api/online'));
    assert.ok(online.customPacks.some((pack) => pack.id === packId), 'el paquete propio se ofrece al crear sala');
    // Su autor también lo juega en solitario: con 6 preguntas, la partida es más corta.
    const solo = expectOk(await player.client.post('/api/games', { mode: 'classic', packIds: [packId] }));
    assert.equal(solo.game.total, 6);
    expectOk(await player.client.post('/api/games/current/abandon', {}));
    return { id, packId };
  }

  /** Oráculo de los paquetes propios creados por customPack(). */
  const customOracle = (question) => (question.t === 'truefalse' ? /es verdadera\.$/.test(question.q) : question.options.findIndex((o) => o.startsWith('Correcta')));

  // ───────────────────────── zona de adultos ─────────────────────────

  async function adults(player) {
    const status = keep('adults:status', expectOk(await player.client.get('/api/adults/status')));
    assert.deepEqual([status.configured, status.unlocked], [true, false]);
    expectError(await player.client.get('/api/adults/overview'), 403, 'adult_required');
    const wrong = expectError(await player.client.post('/api/adults/unlock', { password: `${adultPassword}-no` }), 400, 'validation');
    assert.equal(wrong.details.reason, 'wrong_adult_password');
    const opened = keep('adults:unlock', expectOk(await player.client.post('/api/adults/unlock', { password: adultPassword })));
    const headers = { 'x-adult-token': opened.adultToken };

    const overview = keep('adults:overview', expectOk(await player.client.get('/api/adults/overview', { headers })));
    assert.equal(overview.settings.onlinePermission, 'all');
    assert.deepEqual(overview.teacher, { enabled: false });

    // cuenta de profe: solo desde la zona de adultos (el niño no puede activarla desde sus ajustes)
    expectError(await player.client.patch('/api/me/settings', { isTeacher: true }), 400, 'validation');
    expectError(await player.client.patch('/api/adults/teacher', { enabled: true }), 403, 'adult_required');
    assert.equal((await me(player)).user.isTeacher, false);
    const teacher = keep('adults:teacher', expectOk(await player.client.patch('/api/adults/teacher', { enabled: true }, { headers })));
    assert.deepEqual(teacher, { teacher: { enabled: true } });
    assert.equal((await me(player)).user.isTeacher, true);
    if (player.ws) assert.equal((await player.ws.waitFor('session', { timeout: WS_TIMEOUT })).canClass, true, 'el WebSocket se entera al momento');
    const asTeacher = expectOk(await player.client.get('/api/online'));
    assert.deepEqual([asTeacher.isTeacher, asTeacher.canClass], [true, true]);
    assert.equal(asTeacher.classPacks.length, expectOk(await player.client.get('/api/packs')).packs.length, 'en clase, todos los planetas del juego');
    const learning = keep('adults:learning', expectOk(await player.client.get('/api/adults/learning', { headers })));
    assert.deepEqual([learning.source, learning.username], ['stats', player.username], 'el resumen de aprendizaje usa el servicio de estadísticas');
    assert.ok(learning.totals.games > 0 && learning.byPack.length > 0);
    const stats = keep('stats', expectOk(await player.client.get('/api/stats')));
    assert.deepEqual(learning.totals, stats.totals);

    // control parental del juego online: se nota en el WebSocket y en /api/me
    const changed = keep('adults:settings', expectOk(await player.client.patch('/api/adults/settings', { onlinePermission: 'private-only', breakMinutes: 30 }, { headers })));
    assert.deepEqual(changed.settings, { onlinePermission: 'private-only', breakMinutes: 30 });
    assert.deepEqual((await me(player)).user.permissions, { online: 'private-only', breakMinutes: 30 });
    if (player.ws) {
      player.ws.send({ t: 'queue_join' });
      await wsError(player.ws, 'online_private_only');
      player.ws.send({ t: 'session_get' });
      const session = await player.ws.waitFor('session', { timeout: WS_TIMEOUT });
      assert.deepEqual([session.onlinePermission, session.canQuick, session.canRooms], ['private-only', false, true]);
    }
    expectOk(await player.client.patch('/api/adults/settings', { onlinePermission: 'off' }, { headers }));
    if (player.ws) {
      player.ws.send({ t: 'room_create', mode: 'private' });
      await wsError(player.ws, 'online_off');
    }
    assert.equal(expectOk(await player.client.get('/api/online')).canRooms, false);
    expectOk(await player.client.patch('/api/adults/settings', { onlinePermission: 'all' }, { headers }));

    const exported = await player.client.get('/api/adults/export', { headers });
    assert.equal(exported.status, 200);
    assert.match(exported.headers.get('content-disposition'), /attachment/);
    assert.equal(exported.body.user.username, player.username);
    assert.ok(!/password|recovery_hash|adult_pin|token_hash/.test(exported.text), 'la exportación no lleva secretos');
    assert.ok(exported.body.tables.game_history.length > 0);
    keep('adults:export', exported.body);

    const code = keep('adults:recovery-code', expectOk(await player.client.post('/api/adults/recovery-code', {}, { headers })));
    assert.notEqual(code.recoveryCode, player.recoveryCode);
    player.recoveryCode = code.recoveryCode;
    expectOk(await player.client.post('/api/adults/lock', {}, { headers }));
    const locked = expectError(await player.client.get('/api/adults/overview', { headers }), 403, 'adult_required');
    assert.equal(locked.details.reason, 'invalid');
    const unlocked = expectOk(await player.client.post('/api/adults/unlock', { password: adultPassword }));
    assert.ok(unlocked.adultToken);
    return { adultToken: unlocked.adultToken };
  }

  /** Borrar la cuenta desde la zona de adultos: sesión, WebSocket y apodo quedan libres. */
  async function deleteAccount(player, adultToken) {
    const headers = { 'x-adult-token': adultToken };
    expectError(await player.client.post('/api/adults/delete-account', { password: 'otra-cosa' }, { headers }), 400, 'validation');
    const gone = keep('adults:delete', expectOk(await player.client.post('/api/adults/delete-account', { password: player.password }, { headers })));
    assert.equal(gone.deleted, true);
    if (player.ws) {
      const closed = await player.ws.closed;
      assert.equal(closed.code, 4002);
    }
    expectError(await player.client.get('/api/me'), 401, 'unauthorized');
    expectError(await env.newClient().post('/api/auth/login', { username: player.username, password: player.password }), 401, 'invalid_credentials');
    const free = expectOk(await env.newClient().get(`/api/auth/available?username=${encodeURIComponent(player.username)}`));
    assert.equal(free.available, true);
  }

  return {
    trace, register, me, sessionRoundTrip, packs, playSolo, classicGame, missionsAndAchievements, claimMissions, earnCoins,
    shop, chest, dailyRewardAndWheel, adventureLevelOne, dailyChallenge, review, endlessModes, ladderGame,
    connect, connectGuest, playOnline, friends, leaderboards, privateRoom, quickBattle, classRoom,
    customPack, customOracle, adults, deleteAccount,
  };
}

/**
 * El viaje entero, en el orden en que lo viviría un jugador. Devuelve los tres jugadores y la traza.
 * @param {Parameters<typeof createJourney>[0]} env
 */
export async function runFullJourney(env) {
  const journey = createJourney({ ...env, oracle: (question) => (question.packId?.startsWith('custom:') ? journey.customOracle(question) : env.oracle(question)) });
  const step = async (name, fn) => {
    env.log?.(`▶ ${name}`);
    await env.onStep?.(name);
    try {
      return await fn();
    } catch (err) {
      err.message = `[${name}] ${err.message}`;
      throw err;
    }
  };

  const ana = await step('registro', () => journey.register('Ana'));
  await step('/api/me', async () => {
    const body = await journey.me(ana);
    assert.deepEqual([body.user.coins, body.user.gems, body.user.level], [150, 5, 1]);
    assert.deepEqual(body.user.powerups, { fifty: 2, freeze: 2, double: 0, shield: 1, skip: 0 });
  });
  await step('sesión', () => journey.sessionRoundTrip(ana));
  const { free } = await step('planetas', () => journey.packs(ana));
  await step('partida clásica', () => journey.classicGame(ana, free.slice(0, 2)));
  await step('misiones y logros', () => journey.missionsAndAchievements(ana));
  const bought = await step('tienda', () => journey.shop(ana, free));
  await step('cofre', () => journey.chest(ana, free));
  await step('recompensa diaria y ruleta', () => journey.dailyRewardAndWheel(ana));
  await step('campaña nivel 1', () => journey.adventureLevelOne(ana, bought.packId));
  await step('reto diario', () => journey.dailyChallenge(ana));
  await step('repaso', () => journey.review(ana, free.slice(0, 1)));
  await step('contrarreloj y supervivencia', () => journey.endlessModes(ana, free));
  await step('escalera estelar', () => journey.ladderGame(ana, free));
  await step('reclamar misiones', () => journey.claimMissions(ana));

  const beto = await step('segunda cuenta', () => journey.register('Beto', { grade: 4, avatar: 'bolt' }));
  const caro = await step('tercera cuenta', () => journey.register('Caro', { grade: 2, avatar: 'coco' }));
  await step('WebSocket', async () => { await journey.connect(ana); await journey.connect(beto); await journey.connect(caro); });
  await step('amigos', () => journey.friends(ana, beto));
  await step('clasificaciones', () => journey.leaderboards(ana, beto));
  await step('sala privada', () => journey.privateRoom(ana, beto, caro, { packIds: [...free.slice(0, 2), bought.packId] }));
  await step('batalla rápida', () => journey.quickBattle(ana, beto));
  const adult = await step('zona de adultos', () => journey.adults(ana));
  const custom = await step('paquete propio', () => journey.customPack(ana)); // ana ya es cuenta de profe (zona de adultos)
  await step('paquete propio en sala privada', () => journey.privateRoom(ana, beto, null, { packIds: [custom.packId], name: 'custom' }));
  await step('modo clase', () => journey.classRoom(ana, beto));
  const adultCaro = await step('zona de adultos (tercera cuenta)', () => journey.adults(caro));
  await step('borrar cuenta', () => journey.deleteAccount(caro, adultCaro.adultToken));
  return { journey, trace: journey.trace, ana, beto, caro, bought, custom, adult };
}
