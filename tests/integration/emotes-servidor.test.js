// Emotes en el servidor (docs/EMOTES.md §2, §6 y §12): conseguirlos jugando y al entrar, celebrarlos una vez, la rueda, la tienda, los de la clase,
// lo que apaga el profe, y los datos de la cuenta. Mandarlos en las salas está en emotes-salas.test.js; los cofres, en unit/emotes-cofres.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS_BY_ID } from '../../server/data/achievements.js';
import { CONTROL } from '../../shared/constants.js';
import { DEFAULT_WHEEL, DRAWN_EMOTES, EMOTES, findEmote } from '../../shared/emotes.js';
import { answersOf } from '../ajedrez-datos-kit.js';
import { doHomework, newGroup, newStudent, newTeacher, sendHomework } from '../clases-kit.js';
import { MONDAY, startSolo } from '../cruci-solo-kit.js';
import { answerAll, play, startReview } from '../deberes-jugar.js';
import { newClass, putAssignment } from '../deberes-kit.js';
import { cardOf, count, drawAll, emotesOf, give, notice, rowsOf, stars } from '../emotes-kit.js';
import { fails, ok, playToEnd, startGame } from '../solo-kit.js';
import { xpForLevel } from '../niveles-kit.js';

const INITIAL = [...DEFAULT_WHEEL, 'calma'];
const PRICE = 350;
const SUMS = [{ kind: 'calc', ops: ['resta'], tables: [], count: 5 }];
const byId = (list) => Object.fromEntries(list.map((one) => [one.id, one]));
const classic = async (who, decide) => (await playToEnd(who.client, (await startGame(who.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, questionCount: 5 })).question, decide)).end;
const setCoins = (srv, who, coins) => srv.db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(coins, who.id);
const moneyOf = (srv, who) => { const { coins, gems } = srv.services.users.getWallet(who.id); return [coins, gems]; };
const buy = (who, id = 'sueno', extra = {}) => who.client.post('/api/shop/buy', { kind: 'emote', id, ...extra });
const reached = (srv, who, level) => srv.db.prepare('UPDATE users SET xp = ?, levels_paid = ? WHERE id = ?').run(xpForLevel(level), level, who.id);

test('al empezar: los nueve de entrada, la rueda de siempre y lo que le falta para los demás', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  const { emotes, wheel, count: n, nearest, pending } = await emotesOf(ana), by = byId(emotes);
  assert.deepEqual(emotes.filter(({ owned }) => owned).map(({ id }) => id), INITIAL);
  assert.deepEqual([wheel, n, pending], [[...DEFAULT_WHEEL], { owned: 9, total: 21 }, null]);
  assert.deepEqual(emotes.map(({ id }) => id), DRAWN_EMOTES.filter(({ clase }) => !clase).map(({ id }) => id), 'solo los dibujados, en el orden de la mochila; los de la clase, no');
  assert.deepEqual(by.risa.progress, { current: 0, target: 10, text: '0 de 10' });
  assert.deepEqual(by.baile.progress, { current: 1, target: 20, text: 'Nivel 1 de 20' });
  assert.deepEqual(by.mascuatro.progress, { current: 0, target: 10, text: '0 de 10' });
  assert.deepEqual([by.sueno.price, by.sueno.canAfford, by.sueno.progress], [{ currency: 'coins', amount: PRICE }, false, undefined]);
  assert.ok(emotes.every((emote) => !emote.blocked && !emote.byTeacher));
  assert.equal(nearest, 'despegue', 'el que pide menos, si no lleva nada de ninguno');
  assert.equal(await notice(ana), null);
  assert.equal((await srv.client().get('/api/emotes')).status, 401);
  assert.equal((await ok(srv.client().get('/api/me?optional=1'))).user, null);
});

test('los que aún no están dibujados no existen: ni en la mochila, ni en la tienda, ni se compran, ni se ganan; al dibujarlos, quien ya cumple los recibe', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  count(srv, ana, { correct: 100, answers: 250 });
  const end = await classic(ana);
  assert.equal(end.rewards.emotes, undefined);
  const hidden = EMOTES.filter((emote) => !DRAWN_EMOTES.includes(emote)).map(({ id }) => id);
  assert.equal(hidden.length, 28);
  const seen = [...(await emotesOf(ana)).emotes, ...(await ok(ana.client.get('/api/shop'))).emotes].map(({ id }) => id);
  assert.deepEqual(hidden.filter((id) => seen.includes(id)), []);
  setCoins(srv, ana, 5000);
  await fails(buy(ana, 'pompas'), 404, 'not_found');
  await fails(ana.client.put('/api/emotes/wheel', { ids: ['bombilla', ...DEFAULT_WHEEL.slice(1)] }), 404, 'not_found');
  assert.deepEqual([srv.services.emotes.has(ana.id, 'bombilla'), srv.services.emotes.find('bombilla'), rowsOf(srv, ana)], [false, null, []]);
  drawAll(srv);
  assert.deepEqual((await notice(ana)), { ids: ['bombilla', 'equilibrio', 'esponja'], before: true });
  assert.deepEqual(rowsOf(srv, ana), ['bombilla/logro:antes', 'equilibrio/logro:antes', 'esponja/logro:antes']);
  const ids = (await emotesOf(ana)).emotes.map(({ id }) => id);
  assert.ok(!ids.includes('pina') && !ids.includes('bandera'), 'los del clan, aunque se dibujen, no salen hasta que haya clan');
  assert.equal(ids.length, 44);
});

test('jugando: el emote llega con los premios de esa partida, una vez', async (t) => {
  const srv = await startSolo(t);
  drawAll(srv);
  const ana = await srv.registerUser();
  count(srv, ana, { games: 9, correct: 95, answers: 245 });
  const { rewards } = await classic(ana);
  assert.deepEqual(rewards.emotes.toSorted(), ['bombilla', 'equilibrio', 'esponja', 'risa'], 'los de contestar, dados a mitad de la partida, y los de acabarla');
  assert.equal((await classic(ana)).rewards.emotes, undefined);
  assert.deepEqual(rowsOf(srv, ana), ['bombilla/logro', 'equilibrio/logro', 'esponja/logro', 'risa/logro']);
  assert.deepEqual((await notice(ana)).before, false, 'se los ha ganado ahora');
  const adventure = await startGame(ana.client, { mode: 'adventure', packId: 'alfa', level: 1 });
  assert.deepEqual((await playToEnd(ana.client, adventure.question)).end.rewards.emotes, ['despegue']);
  stars(srv, ana, { beta: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], gamma: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], delta: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], epsilon: [3, 1] });      // 94 y las 3 de antes
  const second = await startGame(ana.client, { mode: 'adventure', packId: 'alfa', level: 2 });
  assert.deepEqual((await playToEnd(ana.client, second.question)).end.rewards.emotes, ['fiesta', 'constelacion'], 'cien estrellas; y el jefe, que ya estaba vencido');
  assert.deepEqual((await srv.finish(ana, 'barrio-01')).finished.rewards.emotes, ['goma']);
});

test('cada uno de los de logros sale con cualquiera de sus eventos, y no antes de tiempo', async (t) => {
  const srv = await startSolo(t);
  drawAll(srv);
  // Lo que hay que tener guardado para cada logro, y uno menos.
  const STATE = {
    'partidas-10': 'games', 'aciertos-100': 'correct', 'respuestas-250': 'answers', 'aciertos-500': 'correct', 'perfecta-1': 'perfect_games', 'escalera-peldanos': 'ach:ladder_best', 'supervivencia-10': 'ach:survival_best',
    'contrarreloj-10': 'ach:timeattack_best', 'repaso-limpio-10': 'ach:review_cleared', 'cruci-primero': 'cw:done', 'cruci-hechos': 'cw:done', 'cruci-secretas': 'cw:secrets', 'cruci-enviar': 'cw:sent_done', 'cruci-duo': 'cw:duo',
    'primera-batalla': 'cl:games', 'gran-viaje': 'games:board', 'torneo-duelos': 'torneo:duelos', 'clasicos-domar': 'cl:calc:tamed', 'ajedrez-primera': 'cl:chess:games', 'ajedrez-partidas': 'cl:chess:games', 'ajedrez-lecciones': 'cl:chess:lessons',
  };
  const emit = (who, type) => srv.services.events.emit(type, who.id, { mode: 'classic', correct: 0 }).emotes ?? [];
  for (const { id, obtain: [type, logro, tier] } of EMOTES.filter((emote) => emote.obtain[0] === 'logro' && STATE[emote.obtain[1]])) {
    const def = ACHIEVEMENTS_BY_ID.get(logro), { target } = def.tiers[tier - 1], events = def.events.filter((event) => srv.services.events.GAME_EVENTS.includes(event));
    for (const event of events) {
      const who = await srv.registerUser();
      if (target > 1) count(srv, who, { [STATE[logro]]: target - 1 });
      assert.ok(!emit(who, event).includes(id), `${id}: con ${target - 1}, todavía no`);
      count(srv, who, { [STATE[logro]]: target });
      assert.ok(emit(who, event).includes(id), `${id}: ${event}`);
      assert.ok(!emit(who, event).includes(id), `${id}: una sola vez`);
      assert.ok(rowsOf(srv, who).includes(`${id}/${type}`));
    }
    if (!events.length) assert.ok(['ajedrez-lecciones', 'recompensas-7'].includes(logro), `${logro} no pasa por el bus: que lo dé quien lo apunta`);
  }
  // Los de las cartas y los del nivel
  const leo = await srv.registerUser();
  count(srv, leo, { 'cl:cards:games': 1 });
  assert.deepEqual(emit(leo, 'classic_end'), ['abanico']);
  count(srv, leo, { 'cl:cards:games': 10 });
  assert.deepEqual(emit(leo, 'classic_end'), ['mascuatro']);
  const grant = (xp) => srv.services.rewards.grant(leo.id, { xp }).emotes;
  assert.equal(grant(xpForLevel(10) - 1), undefined);
  assert.deepEqual(grant(1), ['burbuja']);
  assert.deepEqual(grant(xpForLevel(50) - xpForLevel(10)), ['baile', 'supernova'], 'de un salto, los dos');
});

test('lo que no pasa por el bus de eventos: la recompensa diaria y las lecciones de ajedrez', async (t) => {
  const srv = await startSolo(t);
  drawAll(srv);
  const ana = await srv.registerUser();
  count(srv, ana, { 'ach:daily_rewards': 6 });
  assert.deepEqual((await ok(ana.client.post('/api/daily/claim'))).rewards.emotes, ['plantita']);
  const { lessons } = await ok(ana.client.get('/api/classics/chess/content')), got = [];
  for (const { id, steps } of lessons.slice(0, 5)) got.push((await ok(ana.client.post('/api/classics/chess/learned', { id, answers: answersOf(steps) }))).rewards.emotes ?? null);
  assert.deepEqual(got, [null, null, null, ['tiovivo'], null]);
  assert.deepEqual(rowsOf(srv, ana), ['plantita/logro', 'tiovivo/logro']);
});

test('settle: a partir de lo guardado, y repetirlo no hace nada', async (t) => {
  const srv = await startSolo(t);
  const [ana, leo] = [await srv.registerUser(), await srv.registerUser()], { emotes } = srv.services;
  assert.deepEqual(emotes.settle(ana.id), []);
  count(srv, ana, { games: 40, correct: 900, 'ach:ladder_best': 5, 'cw:done': 10, 'cl:cards:games': 10, 'cl:chess:games': 10, 'games:board': 1, 'ach:review_cleared': 10 });
  stars(srv, ana, { alfa: [1, 0, 0, 0, 0, 0, 0, 0, 0, 1] });
  reached(srv, ana, 20);
  const all = ['risa', 'piedra', 'escalera', 'llanto', 'despegue', 'fiesta', 'lapiz', 'mascuatro', 'jaque', 'hula', 'baile'];
  assert.deepEqual(emotes.settle(ana.id), all);
  const rows = srv.db.prepare('SELECT * FROM owned_emotes ORDER BY emote_id').all();
  srv.advanceTime(60_000);
  assert.deepEqual([emotes.settle(ana.id), emotes.settle(ana.id, { before: true }), emotes.settle(ana.id, { trigger: 'game_end' })], [[], [], []]);
  assert.deepEqual(srv.db.prepare('SELECT * FROM owned_emotes ORDER BY emote_id').all(), rows, 'ni una fecha cambia');
  assert.deepEqual([emotes.settle(leo.id), emotes.settle(999_999)], [[], []], 'ni quien no ha hecho nada, ni una cuenta que no existe');
  assert.deepEqual(emotes.settle(ana.id, { trigger: 'no-existe' }), []);
});

test('lo ya hecho cuenta: al entrar los recibe todos en una sola tanda, y se celebran una vez', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  count(srv, ana, { games: 40, correct: 900, 'cw:done': 10 });
  reached(srv, ana, 20);
  const money = moneyOf(srv, ana), got = await notice(ana);
  assert.deepEqual([got.ids.toSorted(), got.before], [['baile', 'lapiz', 'piedra', 'risa'], true]);
  assert.deepEqual(moneyOf(srv, ana), money, 'los emotes no dan ni monedas ni gemas');
  assert.ok(rowsOf(srv, ana).every((row) => row.endsWith(':antes')));
  assert.deepEqual([await notice(ana), (await emotesOf(ana)).pending], [got, got], 'sigue pendiente hasta que se enseña');
  const [one, two] = await Promise.all([1, 2].map(() => ok(ana.client.post('/api/emotes/seen', { ids: got.ids }))));      // dos pestañas a la vez
  assert.deepEqual([one, two, await notice(ana)], [{ pending: null }, { pending: null }, null]);
  assert.deepEqual((await emotesOf(ana)).wheel, [...DEFAULT_WHEEL], 'la rueda no se cambia sola');
  give(srv, ana, 'jaque');
  assert.deepEqual((await ok(ana.client.post('/api/emotes/seen', { ids: ['hula', 'nadie'] }))).pending, { ids: ['jaque'], before: false }, 'decir uno que no tiene no hace nada');
  for (const bad of [{}, { ids: 'risa' }, { ids: [3] }, { ids: ['risa', 'risa'] }]) assert.equal((await ana.client.post('/api/emotes/seen', bad)).status, 400);
});

test('los deberes de antes: al terminarlos, y los que ya estaban hechos', async (t) => {
  const srv = await startSolo(t);
  const teacher = await newTeacher(srv), group = await newGroup(teacher), [ana, leo] = [await newStudent(srv, group), await newStudent(srv, group)];
  const homework = await sendHomework(srv, teacher, group);
  const { body } = await doHomework(ana, homework);
  assert.deepEqual([body.rewards.emotes, rowsOf(srv, ana)], [['globo'], ['globo/deberes']]);
  assert.equal((await doHomework(ana, homework)).body.rewards.emotes, undefined, 'repetirlos no da otro');
  assert.equal((await cardOf(leo, 'globo')).progress.text, '0 de 1');
  // Leo los hizo antes de que hubiera emotes, y tarde.
  srv.advanceDays(9);
  srv.db.prepare("INSERT INTO homework_attempts (homework_id, user_id, number, correct, total, late, started_at, updated_at, finished_at, question_order) VALUES (?, ?, 1, 2, 5, 1, 1, 1, 1, '[]')").run(homework.id, leo.id);
  leo.client = await srv.login(leo.username);
  assert.deepEqual([await notice(leo), rowsOf(srv, leo)], [{ ids: ['globo'], before: true }, ['globo/deberes:antes']]);
});

test('los deberes nuevos: terminarlos, repasar lo que se resistió, volar el globo y ayudar a los demás', async (t) => {
  const srv = await startSolo(t);
  drawAll(srv);
  const klass = await newClass(srv, { people: 4 }), [ana, leo, mar] = klass.students, { emotes } = srv.services;
  const homework = putAssignment(srv, klass, { tasks: SUMS });
  const end = await play(srv, ana, homework.tasks.calc, { right: (n) => n > 2 });
  assert.deepEqual([end.rewards.emotes.toSorted(), rowsOf(srv, ana)], [['globo'], ['globo/deberes']]);
  const { body: review } = await answerAll(srv, ana, await startReview(ana, homework));
  assert.deepEqual(review.rewards.emotes, ['libro']);
  // El globo vuela cuando nadie está jugando: se lo encuentra al entrar, ganado ese día y no «de antes». También quien ya no podía cobrar más esa semana.
  srv.db.prepare('UPDATE assignment_people SET goal_at = CASE user_id WHEN ? THEN 0 ELSE 5 END WHERE assignment_id = ? AND user_id IN (?, ?)').run(leo.id, homework.id, leo.id, ana.id);
  assert.deepEqual([emotes.earned(ana.id, 'globo'), emotes.earned(leo.id, 'globo'), emotes.earned(mar.id, 'globo')], [{ emotes: ['todos'] }, { emotes: ['todos'] }, null]);
  // El premio del profe: solo con ese motivo, en monedas o en ayudas.
  const gift = (who, reason) => ok(klass.teacher.client.post('/api/teacher/gifts', { groupId: klass.group.id, userIds: [who.id], coins: 10, reason, requestId: `pedido-${reason}-${who.id}` }));
  for (const { id } of CONTROL.giftReasons.filter((reason) => reason.id !== 'ayuda')) await gift(mar, id);
  assert.deepEqual(rowsOf(srv, mar), []);
  await gift(mar, 'ayuda');
  assert.deepEqual(rowsOf(srv, mar), ['mano/ayudar']);
  srv.advanceTime(1000);
  await ok(klass.teacher.client.post('/api/teacher/gifts', { groupId: klass.group.id, userIds: [leo.id], help: 'letter', amount: 1, reason: 'ayuda', requestId: 'pedido-de-ayudas' }));
  assert.deepEqual(rowsOf(srv, leo), ['mano/ayudar', 'todos/globo']);
  assert.deepEqual(await notice(leo), { ids: ['todos', 'mano'], before: false }, 'en el orden en que los ha conseguido');
});

test('los de la clase: en su apartado, que quien no está en ninguna no ve; no cuentan, y si sale los conserva', async (t) => {
  const srv = await startSolo(t);
  drawAll(srv);
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, leo = await srv.registerUser();
  const CLASS = ['globo', 'libro', 'todos', 'mano', 'pina'], classOf = async (who) => (await emotesOf(who)).emotes.filter(({ id }) => findEmote(id).clase).map(({ id }) => id);
  assert.deepEqual([await classOf(ana), await classOf(leo), await classOf(klass.teacher)], [CLASS, [], CLASS]);
  assert.deepEqual([(await emotesOf(ana)).count, (await emotesOf(leo)).count], [{ owned: 9, total: 44 }, { owned: 9, total: 44 }]);
  srv.services.emotes.grant(ana.id, 'globo', 'deberes');
  assert.deepEqual((await emotesOf(ana)).count, { owned: 9, total: 44 }, 'tenerlo no cambia su «Tienes 9 de 44»');
  srv.db.prepare('DELETE FROM class_group_members WHERE user_id = ?').run(ana.id);
  assert.deepEqual([await classOf(ana), (await cardOf(ana, 'globo')).owned], [['globo'], true]);
  assert.deepEqual((await ok(ana.client.put('/api/emotes/wheel', { ids: ['globo', ...DEFAULT_WHEEL.slice(1)] }))).wheel[0], 'globo');
});

test('la rueda: ocho suyos; lo retirado deja su hueco a uno de entrada', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser(), put = (ids) => ana.client.put('/api/emotes/wheel', { ids }), saved = () => srv.db.prepare('SELECT emote_wheel FROM users WHERE id = ?').pluck().get(ana.id);
  const others = DEFAULT_WHEEL.slice(1);
  assert.match((await fails(put(['risa', ...others]), 403, 'locked')).message, /«¡Me parto!» todavía no es tuyo\. Juega 10 partidas de preguntas\./);
  await fails(put(['del-futuro', ...others]), 404, 'not_found');
  for (const ids of [[], others, INITIAL, ['hola', ...others], 'choca', [1, ...others], undefined]) await fails(put(ids), 400, 'validation');
  assert.equal(saved(), null);
  give(srv, ana, 'risa', 'jaque', 'hula');
  const mine = ['jaque', 'hola', 'risa', 'uf', 'calma', 'hula', 'animo', 'choca'];
  assert.deepEqual((await ok(put(mine))).wheel, mine, 'en el orden que quiera');
  assert.deepEqual([(await emotesOf(ana)).wheel, JSON.parse(saved())], [mine, mine]);
  // Uno que se ha retirado (o que llega de una versión posterior), y uno repetido: sus huecos los llenan los de entrada que no estén.
  srv.db.prepare('UPDATE users SET emote_wheel = ? WHERE id = ?').run(JSON.stringify(['jaque', 'retirado', 'risa', 'risa', 'calma', 'hula', 'animo', 'choca']), ana.id);
  assert.deepEqual((await emotesOf(ana)).wheel, ['jaque', 'hola', 'risa', 'ostras', 'calma', 'hula', 'animo', 'choca']);
  for (const broken of ['nada', '{}', '[]', '[1,2]', '"risa"']) {
    srv.db.prepare('UPDATE users SET emote_wheel = ? WHERE id = ?').run(broken, ana.id);
    assert.deepEqual((await emotesOf(ana)).wheel, [...DEFAULT_WHEEL], broken);
  }
  await ok(put([...DEFAULT_WHEEL]));
  assert.equal(saved(), null, 'la de entrada no se guarda');
});

test('una cuenta de profe los tiene todos abiertos, sin que sean suyos; al dejar de serlo, su rueda vuelve a lo suyo', async (t) => {
  const srv = await startSolo(t);
  const teacher = await newTeacher(srv), { emotes, count: n } = await emotesOf(teacher);
  assert.equal(emotes.length, 22);
  assert.ok(emotes.every(({ owned }) => owned));
  assert.deepEqual([byId(emotes).risa.byTeacher, byId(emotes).choca.byTeacher, n], [true, undefined, { owned: 9, total: 21 }]);
  assert.deepEqual([srv.services.emotes.has(teacher.id, 'jaque'), srv.services.emotes.owns(teacher.id, 'jaque'), rowsOf(srv, teacher)], [true, false, []]);
  setCoins(srv, teacher, 1000);
  await fails(buy(teacher), 409, 'already_owned');
  assert.equal(moneyOf(srv, teacher)[0], 1000);
  const wheel = ['jaque', ...DEFAULT_WHEEL.slice(1)];
  assert.deepEqual((await ok(teacher.client.put('/api/emotes/wheel', { ids: wheel }))).wheel, wheel);
  srv.services.users.setTeacher(teacher.id, false);
  assert.deepEqual((await emotesOf(teacher)).wheel, [...DEFAULT_WHEEL]);
  assert.deepEqual([srv.services.emotes.has(null, 'choca'), srv.services.emotes.has(null, 'risa')], [true, false], 'sin cuenta, los de entrada');
});

test('la tienda: una vez, solo con monedas, y dos pestañas a la vez no pagan dos veces', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  setCoins(srv, ana, PRICE - 1);
  await fails(buy(ana), 400, 'not_enough_coins');
  assert.deepEqual([moneyOf(srv, ana)[0], rowsOf(srv, ana)], [PRICE - 1, []]);
  setCoins(srv, ana, 2 * PRICE);
  assert.deepEqual((await ok(ana.client.get('/api/shop'))).emotes, [{ name: 'Qué sueñito', rarity: 'raro', id: 'sueno', owned: false, price: { currency: 'coins', amount: PRICE }, canAfford: true }]);
  await fails(buy(ana, 'sueno', { qty: 2 }), 400, 'validation');
  const results = await Promise.all([buy(ana), buy(ana), buy(ana)]);
  assert.deepEqual(results.map((res) => res.status).toSorted(), [200, 409, 409]);
  const { body } = results.find((res) => res.status === 200);
  assert.deepEqual([body.purchase.kind, body.purchase.itemId, body.purchase.price, body.purchase.offer, body.rewards.emotes], ['emote', 'sueno', PRICE, false, ['sueno']]);
  assert.equal(srv.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND reason = 'shop:emote:sueno'").pluck().get(ana.id), -PRICE);
  assert.deepEqual([rowsOf(srv, ana), await notice(ana), (await ok(ana.client.get('/api/shop'))).emotes[0].owned], [['sueno/tienda'], { ids: ['sueno'], before: false }, true]);
  setCoins(srv, ana, 5000);
  for (const id of ['risa', 'baile']) await fails(buy(ana, id), 403, 'locked');
  await fails(buy(ana, 'choca'), 409, 'already_owned');
  await fails(buy(ana, 'nadie'), 404, 'not_found');
  drawAll(srv);
  await fails(buy(ana, 'papel'), 403, 'locked');
  assert.equal(moneyOf(srv, ana)[0], 5000);
  assert.deepEqual((await ok(ana.client.get('/api/shop'))).emotes.map(({ id, price }) => [id, price.amount]), [['pompas', 150], ['sueno', 350], ['pinguino', 350], ['cactus', 700]]);
});

test('fuera de la oferta del día, y sin contar para «Con mucho estilo»', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser(), day = (i) => new Date(MONDAY + i * 86_400_000).toISOString().slice(0, 10);
  const offers = () => Array.from({ length: 400 }, (_, i) => srv.services.shop.dailyOffer(day(i))), before = offers();
  drawAll(srv);
  assert.deepEqual(offers(), before, 'la oferta de cada día es la misma, con emotes o sin ellos');
  assert.ok(before.every(({ kind }) => kind !== 'emote'));
  const collector = () => srv.services.achievements.list(ana.id).achievements.find((a) => a.id === 'coleccion-15').progress, had = collector();
  give(srv, ana, ...EMOTES.map(({ id }) => id));
  assert.equal(collector(), had);
});

test('lo que apaga el profe: la tarjeta lo dice, y lo ya ganado se recibe aunque su logro no se enseñe', async (t) => {
  const srv = await startSolo(t);
  drawAll(srv);
  const teacher = await newTeacher(srv), [ana, leo] = [await srv.registerUser(), await srv.registerUser()];
  const set = (patch) => ok(teacher.client.patch('/api/teacher/control', patch)), blocked = async (who) => Object.fromEntries((await emotesOf(who)).emotes.filter((e) => e.blocked).map((e) => [e.id, e.blocked.reason]));
  assert.deepEqual(await blocked(leo), {});
  count(srv, ana, { 'cl:chess:games': 10, 'cl:games': 10, 'cl:cards:games': 10 });
  await set({ modes: { chess: false, cards: false } });
  const sinCartas = { torre: 'chess_off', tiovivo: 'chess_off', jaque: 'chess_off', abanico: 'cards_off', mascuatro: 'cards_off' };
  assert.deepEqual(await blocked(leo), sinCartas, '«A la segunda, sí» también se gana en Multiplica Birds');
  await set({ modes: { birds: false } }); assert.deepEqual(await blocked(leo), { ...sinCartas, domador: 'cards_off' });
  assert.equal((await cardOf(leo, 'jaque')).blocked.message, 'Ahora no se puede: tu profe ha apagado el ajedrez.');
  assert.ok(!(await ok(ana.client.get('/api/achievements'))).achievements.some(({ id }) => id.startsWith('ajedrez-')), 'el logro no se enseña…');
  assert.deepEqual((await emotesOf(ana)).pending.ids.toSorted(), ['abanico', 'jaque', 'mascuatro', 'reverencia', 'torre'], '…y sus emotes los tiene igual');
  await set({ modes: { chess: true, cards: true, classics: false, ladder: false, survival: false, timeattack: false, review: false, adventure: false, crosswords: false, board: false, tournament: false } });
  assert.deepEqual(await blocked(leo), {
    escalera: 'ladder_off', ultimo: 'survival_off', prisas: 'timeattack_off', llanto: 'review_off', despegue: 'adventure_off', fiesta: 'adventure_off', constelacion: 'adventure_off', goma: 'crosswords_off', lapiz: 'crosswords_off',
    lupa: 'crosswords_off', paloma: 'crosswords_off', duo: 'crosswords_off', abanico: 'classics_off', mascuatro: 'classics_off', domador: 'classics_off', torre: 'classics_off', tiovivo: 'classics_off', jaque: 'classics_off', hula: 'board_off', tentetieso: 'tournament_off',
  });
  const { nearest } = await emotesOf(leo);
  assert.ok(nearest && !(await blocked(leo))[nearest], 'el más cercano, de los que se pueden');
});

test('un fallo al darlos no estropea ni la partida, ni los deberes, ni la entrada; y se dan la próxima vez', async (t) => {
  const srv = await startSolo(t);
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, homework = putAssignment(srv, klass, { tasks: SUMS });
  srv.db.exec("CREATE TRIGGER roto BEFORE INSERT ON owned_emotes BEGIN SELECT RAISE(ABORT, 'roto'); END");
  count(srv, ana, { games: 9 });
  const end = await play(srv, ana, homework.tasks.calc);
  assert.deepEqual([end.summary.assignment.done, end.rewards.emotes], [true, undefined]);
  const { rewards } = await classic(ana);
  assert.ok(rewards.coins > 0);
  assert.deepEqual([rewards.emotes, await notice(ana)], [undefined, null]);
  srv.db.exec('DROP TRIGGER roto');
  assert.deepEqual((await notice(ana)).ids.toSorted(), ['globo', 'risa']);
});

test('los dos ajustes nuevos, y «Emotes y frases en las partidas» en el Panel', async (t) => {
  const srv = await startSolo(t);
  const teacher = await newTeacher(srv), ana = await srv.registerUser();
  const { settings } = await ok(ana.client.patch('/api/me/settings', { emotes: 'still', emoteSounds: false }));
  assert.deepEqual([settings.emotes, settings.emoteSounds], ['still', false]);
  for (const bad of [{ emotes: 'nunca' }, { emotes: true }, { emoteSounds: 'no' }]) assert.equal((await ana.client.patch('/api/me/settings', bad)).status, 400);
  assert.equal((await ok(teacher.client.get('/api/teacher/control'))).emotes, true, 'encendido de fábrica');
  assert.equal((await ok(ana.client.get('/api/me'))).control.emotesOff, false);
  assert.equal((await ok(teacher.client.patch('/api/teacher/control', { emotes: false }))).emotes, false);
  assert.deepEqual([(await ok(ana.client.get('/api/me'))).control.emotesOff, srv.services.control.isEmotesOn()], [true, false]);
  await fails(teacher.client.patch('/api/teacher/control', { emotes: 'no' }), 400, 'validation');
  assert.equal((await ok(teacher.client.patch('/api/teacher/control', { sounds: true }))).emotes, false, 'tocar otra cosa no lo enciende');
});

test('«Descargar mis datos» los lleva, y borrar la cuenta se los lleva', async (t) => {
  const srv = await startSolo(t);
  const [ana, leo] = [await srv.registerUser(), await srv.registerUser()], wheel = ['risa', ...DEFAULT_WHEEL.slice(1)];
  for (const who of [ana, leo]) give(srv, who, 'risa');
  await ok(ana.client.put('/api/emotes/wheel', { ids: wheel }));
  const { user, tables } = srv.services.accountData.exportUser(ana.id);
  assert.ok(JSON.stringify(user.emote_wheel).includes('risa'));
  assert.deepEqual(tables.owned_emotes.map(({ emote_id, source, acquired_at }) => [emote_id, source, typeof acquired_at]), [['risa', 'logro', 'string']]);
  const { hide, hiddenFrom } = srv.services.emotes, [a, l] = [`u${ana.id}`, `u${leo.id}`];                  // «No ver sus emotes»: solo en la memoria, no en su cuenta
  hide(a, l, true); hide(l, a, true); hide(l, 'u999', true);
  assert.ok(srv.services.accountData.deleteUser(ana.id).deleted);
  assert.deepEqual([hiddenFrom(a), hiddenFrom(l)], [[], ['u999']]);
  assert.deepEqual(srv.services.accountData.remainingRows(ana.id), {});
  assert.deepEqual(srv.db.prepare('SELECT user_id FROM owned_emotes').pluck().all(), [leo.id]);
  assert.deepEqual([srv.services.emotes.settle(ana.id), srv.services.emotes.earned(ana.id, 'game_end')], [[], null], 'una partida que acaba después no la resucita');
});
