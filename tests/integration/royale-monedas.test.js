// Las monedas de Operation Royale en el servidor (docs/ROYALE.md §6): paga, cobra y sortea él, cada orden cuenta una vez, y nadie gana de más ni gasta lo que no tiene.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY } from '../../shared/constants.js';
import { startTestServer } from '../helpers.js';
import { W2, jugador } from '../royale-kit.js';

const abre = async (t) => { const srv = await startTestServer(); t.after(() => srv.close()); return srv; };
const batalla = (mas = {}) => [{ modeId: 'classic', result: 'win', crowns: 3, enemyCrowns: 0, durationSec: 100, mathCorrect: 0, mathWrong: 0, arenaId: 'reino_aprendices', difficulty: 'normal', cardsPlayed: [], ...mas }];
const diario = (srv, who) => srv.db.prepare("SELECT delta FROM wallet_log WHERE user_id = ? AND reason LIKE '%royale%' ORDER BY id").pluck().all(who.id);

test('lo que sale en el ordenador es lo que sale en el servidor, y la misma orden dos veces es una', async (t) => {
  const srv = await abre(t), ana = await srv.registerUser(), yo = await jugador(srv, ana), saldo = () => srv.services.wallet.balance(ana.id).coins; srv.services.wallet.addCoins(ana.id, 500, 'test'); yo.estado.saldo += 500;
  const antes = saldo(); let mueve = yo.hace('arranque') + yo.hace('tutorial.finish', [{ gift: true }]);
  for (let i = 0; i < 6; i++) yo.contesta(`mul:${i + 2}x7`, (i + 2) * 7);
  mueve += yo.hace('batalla', batalla({ mathCorrect: 6 })) + yo.hace('shop.buy', ['gift_daily']) + yo.hace('shop.buy', ['chest_gold_gems']);
  const cofre = yo.save.chests.find((c) => c.source.startsWith('shop:')); assert.ok(cofre, 'el cofre comprado'); mueve += yo.hace('chests.open', [cofre.uid, {}]);
  const sobre = yo.sobre(), r = await yo.manda(sobre); assert.equal(r.status, 200); assert.equal(r.body.corrige, undefined, 'sale lo mismo');
  assert.equal(r.body.cuenta.hechas, 6); assert.equal(saldo(), antes + mueve); assert.equal(r.body.cuenta.estado.saldo, saldo());
  const log = diario(srv, ana); assert.equal(log.reduce((a, b) => a + b, 0), mueve); assert.ok(log.some((x) => x < 0) && log.some((x) => x > 0));
  // se repite el envío (no llegó la respuesta), y luego las mismas órdenes en otro envío
  assert.equal((await yo.manda(sobre, { repetida: true })).status, 200); const otra = await yo.manda(sobre); assert.equal(otra.status, 200); assert.equal(otra.body.cuenta.hechas, 6);
  assert.deepEqual(diario(srv, ana), log); assert.equal(saldo(), antes + mueve);
});

test('ni una moneda de menos: con el precio justo se compra, con una menos no, y el juego se queda con lo del servidor', async (t) => {
  const srv = await abre(t), leo = await srv.registerUser(), deja = (n) => srv.db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(n, leo.id), saldo = () => srv.services.wallet.balance(leo.id).coins;
  deja(90); let yo = await jugador(srv, leo); assert.equal(yo.hace('shop.buy', ['chest_gold_gems']), -90); assert.equal((await yo.manda()).body.corrige, undefined); assert.equal(saldo(), 0);
  // en el ordenador cree que tiene 180, pero en otra pestaña las ha gastado
  deja(180); yo = await jugador(srv, leo, { writer: W2 }); assert.equal(yo.hace('shop.buy', ['chest_magic_gems']), -180); const cofres = yo.save.chests.length; deja(179);
  const r = await yo.manda(); assert.equal(r.status, 200); assert.ok(r.body.corrige, 'no estaban'); assert.equal(saldo(), 179); assert.equal(r.body.corrige.chests.length, cofres - 1); assert.equal(r.body.cuenta.estado.saldo, 179);
});

test('los topes: 400 al día por repetir, lo de una sola vez aparte, y lo que no cabe en el de la web se cobra otro día', async (t) => {
  const srv = await abre(t), eva = await srv.registerUser(); let yo = await jugador(srv, eva), cuando = srv.ctx.now(), total = 0; srv.setNow(cuando + 80 * 60_000);
  for (let i = 0; i < 80; i++) { cuando += 60_000; for (let k = 0; k < 10; k++) yo.contesta('mul:3x4', 12); total += yo.hace('batalla', batalla({ mathCorrect: 10 }), cuando); if (i % 20 === 19) { const r = await yo.manda(); assert.equal(r.status, 200); } }
  assert.equal(yo.estado.hoy, 400); assert.ok(total >= 400);
  // sin sitio en el tope de la web: un premio único no se pierde
  srv.services.wallet.addGameCoins(eva.id, ECONOMY.dailyGameCoinCap, 'test'); yo = await jugador(srv, eva, { writer: W2 }); assert.equal(yo.estado.web, 0);
  const antes = srv.services.wallet.balance(eva.id).coins; assert.equal(yo.hace('tutorial.finish', [{ gift: true }]), 0); await yo.manda(); assert.equal(srv.services.wallet.balance(eva.id).coins, antes); const debe = yo.estado.debe; assert.ok(debe >= 30);
  srv.setNow(srv.ctx.now() + 86_400_000); yo = await jugador(srv, eva, { writer: '0000000000000003' }); assert.equal(yo.hace('arranque'), debe); await yo.manda(); assert.equal(diario(srv, eva).at(-1), debe); assert.equal(yo.estado.debe, 0);
  assert.equal(yo.hace('tutorial.finish', [{ gift: true }]), 0, 'y solo una vez');
});

test('empezar de cero no vuelve a pagar lo de una sola vez, y las batallas seguidas de mentira no pagan', async (t) => {
  const srv = await abre(t), noa = await srv.registerUser(), yo = await jugador(srv, noa); assert.ok(yo.hace('tutorial.finish', [{ gift: true }]) >= 30);
  yo.hace('deCero', [{}]); assert.equal(yo.save.tutorial?.done ?? false, false); assert.equal(yo.hace('tutorial.finish', [{ gift: true }]), 0);
  const t0 = srv.ctx.now(), primera = yo.hace('batalla', batalla(), t0); assert.ok(primera >= 6); assert.equal(yo.hace('batalla', batalla(), t0 + 5000), 0, 'dos en cinco segundos');
  const r = await yo.manda(); assert.equal(r.status, 200); assert.equal(r.body.corrige, undefined);
});

test('lo inventado no entra: cartas, trofeos y cofres puestos a mano, aciertos que no lo son, órdenes que no existen o saltadas', async (t) => {
  const srv = await abre(t), pau = await srv.registerUser(), yo = await jugador(srv, pau), saldo = () => srv.services.wallet.balance(pau.id).coins;
  yo.hace('arranque'); yo.save.trophies = 9999; Object.values(yo.save.cards)[0].level = 12; yo.save.chests.push({ uid: 'x', chestId: 'mythic', source: 'yo', obtainedAt: 1, state: 'ready', unlockSeconds: 0 });
  const r = await yo.manda(); assert.ok(r.body.corrige); assert.equal(r.body.corrige.trophies, 0); assert.ok(!r.body.corrige.chests.some((c) => c.uid === 'x'));
  const antes = saldo(); for (let i = 0; i < 10; i++) yo.contesta('mul:7x8', 55); const cree = yo.hace('batalla', batalla({ mathCorrect: 10 })); assert.equal((await yo.manda()).status, 200);
  assert.ok(saldo() - antes < cree, 'las mal contestadas no se pagan');
  for (const mala of [{ nombre: 'noExiste' }, { nombre: 'wallet.add' }, { n: 99 }, { args: 'x' }, { antes: null }, { args: [{ a: { b: 1e400 } }], t: -1 }]) {
    const s = yo.sobre(); s.ordenes = [{ n: yo.estado ? r.body.cuenta.hechas + 2 : 0, nombre: 'arranque', args: [], t: srv.ctx.now(), antes: {}, sobran: [], ...mala }];
    assert.equal((await yo.manda(s)).status, 400, JSON.stringify(mala));
  }
  assert.equal((await yo.manda({ ...yo.sobre(), ordenes: Array(500).fill({}) })).status, 400);
});

test('un profe lo tiene todo abierto: ni gana ni gasta, y sus cuentas no van a ningún seguimiento', async (t) => {
  const srv = await abre(t), profe = await srv.registerUser({ teacher: true }), yo = await jugador(srv, profe), saldo = () => srv.services.wallet.balance(profe.id).coins, antes = saldo();
  yo.contesta('mul:7x8', 56); assert.equal(yo.hace('tutorial.finish', [{ gift: true }]) + yo.hace('batalla', batalla({ mathCorrect: 1 })), 0); const cofres = yo.save.chests.length; yo.hace('shop.buy', ['chest_magic_gems']); assert.equal(yo.save.chests.length, cofres + 1);
  const r = await yo.manda(); assert.equal(r.body.corrige, undefined); assert.equal(saldo(), antes); assert.equal(srv.db.prepare('SELECT COUNT(*) FROM calc_stats WHERE user_id = ?').pluck().get(profe.id), 0);
});

test('cada cuenta contestada va al Seguimiento del profe una vez, con lo que se ha contestado de verdad', async (t) => {
  const srv = await abre(t), ana = await srv.registerUser({ grade: 3 }), yo = await jugador(srv, ana);
  yo.contesta('mul:7x8', 56); yo.contesta('mul:8x7', 54, true); yo.contesta('div:56:7', 8); yo.contesta('add:34+21', 55); yo.contesta('men:double:12', 24); yo.contesta('mul:6x9', null, false); yo.contesta('seq:2:10', 12);
  const sobre = yo.sobre(); assert.equal((await yo.manda(sobre)).status, 200); await yo.manda(sobre);
  const filas = srv.db.prepare('SELECT skill, SUM(answers) AS veces, SUM(correct) AS bien FROM calc_stats WHERE user_id = ? GROUP BY skill ORDER BY skill').all(ana.id);
  assert.deepEqual(filas.map((x) => [x.skill, x.veces, x.bien]), [['division', 1, 1], ['dobles', 1, 1], ['suma', 1, 1], ['tablas', 3, 1]]);
});

test('sin red un rato largo: se manda todo junto y se hace por tandas, sin perder ni repetir ninguna', async (t) => {
  const srv = await abre(t), sol = await srv.registerUser(), yo = await jugador(srv, sol), t0 = srv.ctx.now(), antes = srv.services.wallet.balance(sol.id).coins; let gana = 0; srv.setNow(t0 + 100 * 60_000);
  for (let i = 0; i < 50; i++) gana += yo.hace('batalla', batalla(), t0 + i * 60_000);
  const todas = yo.sobre(), uno = await yo.manda(); assert.equal(uno.body.cuenta.hechas, 40); assert.equal(uno.body.quedan, true); assert.equal(uno.body.corrige, undefined); assert.equal(yo.ordenes.length, 10);
  const dos = await yo.manda(todas); assert.equal(dos.body.cuenta.hechas, 50);      // las mismas 50: las 40 hechas no ocupan sitio
  assert.equal(dos.body.quedan, undefined); assert.equal(dos.body.corrige, undefined); assert.equal(srv.services.wallet.balance(sol.id).coins, antes + gana);
});

test('los dos caminos son del servidor: ni el récord, ni los estadios, ni lo ya cobrado valen puestos a mano', async (t) => {
  const srv = await abre(t), ivo = await srv.registerUser(), yo = await jugador(srv, ivo), saldo = () => srv.services.wallet.balance(ivo.id).coins; yo.hace('arranque'); assert.equal((await yo.manda()).status, 200);
  const antes = saldo(), cofres = yo.save.chests.length;
  Object.assign(yo.save.arenas, { bestTrophies: 99_999, unlocked: ['reino_aprendices', 'trono_campeones'] }); yo.save.stats.highestTrophies = 99_999; Object.assign(yo.save.touchdown, { trophies: 99_999, bestTrophies: 99_999 });
  yo.save.competitive = { ...yo.save.competitive, unlocked: true, points: 9999, pendingSeasonReward: { seasonIndex: 3, gold: 1_000_000, chest: 'legendary', extra: [] } };
  let cree = 0; for (let i = 0; i < 10; i++) cree += yo.hace('arenas.claimRoad', [i]); cree += yo.hace('touchdown.claimAllRoad') + yo.hace('competitive.claimSeasonReward'); assert.ok(cree > 1000, 'en su ordenador sí lo ve');
  const r = await yo.manda(); assert.equal(r.status, 200); assert.ok(r.body.corrige); assert.equal(saldo(), antes); assert.equal(r.body.cuenta.estado.debe, 0); assert.equal(r.body.corrige.chests.length, cofres);
  for (const x of [r.body.corrige, JSON.parse(srv.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck().get(ivo.id))]) assert.deepEqual([x.arenas.bestTrophies ?? 0, x.stats.highestTrophies, x.touchdown.bestTrophies, x.touchdown.roadClaimed, x.competitive?.points ?? 0, x.competitive?.pendingSeasonReward ?? null], [0, 0, 0, ['r0'], 0, null], 'del camino, solo su salida, que es de todos');
  assert.equal(yo.save.arenas.bestTrophies, undefined, 'y en el ordenador se quita lo puesto');
});

test('un premio de una vez, una vez: borrar lo cobrado no vuelve a dar monedas, cofres ni cartas; al empezar de cero, sí', async (t) => {
  const srv = await abre(t), gil = await srv.registerUser(), yo = await jugador(srv, gil); yo.hace('arranque'); yo.hace('tutorial.grantGift');
  const estado = () => JSON.stringify([yo.save.cards, yo.save.chests, yo.save.profile.xp, yo.save.profile.level]), logro = (id) => { yo.save.achievements = { [id]: { progress: 1, unlockedAt: 1, claimed: false } }; return yo.hace('achievements.claim', [id]); };
  logro('first_win'); const foto = estado(); for (let i = 0; i < 5; i++) assert.equal(logro('first_win'), 0); delete yo.save.flags.tutorial; yo.save.flags.tutorial = { step: 'upgrade', done: false, gifted: false }; assert.equal(yo.hace('tutorial.grantGift'), 0); assert.equal(estado(), foto);
  yo.hace('deCero', [{}]); const limpia = estado(); yo.hace('tutorial.grantGift'); assert.notEqual(estado(), limpia, 'hace falta para la lección');
  const r = await yo.manda(); assert.equal(r.status, 200); assert.equal(r.body.corrige, undefined);
});

test('ganar una y otra vez en el mismo momento no da trofeos, nivel ni cofres; tampoco en Touchdown', async (t) => {
  const srv = await abre(t), ada = await srv.registerUser(), yo = await jugador(srv, ada), t0 = srv.ctx.now(); yo.hace('arranque');
  yo.hace('batalla', batalla({ modeId: 'ladder', opponentTrophies: 0 }), t0); const una = yo.save.trophies, foto = JSON.stringify([yo.save.chests, yo.save.profile.xp, yo.save.profile.level]); assert.ok(una > 0);
  for (let i = 0; i < 50; i++) yo.hace('batalla', batalla({ modeId: 'ladder', opponentTrophies: 0 }), t0 + i); for (let i = 0; i < 10; i++) yo.hace('touchdown.finishMatch', [{ result: 'win', score: 3, enemyScore: 0, key: `k${i}` }], t0 + 60 + i);
  assert.equal(yo.save.trophies, una); assert.equal(yo.save.touchdown.trophies, 0); assert.equal(JSON.stringify([yo.save.chests, yo.save.profile.xp, yo.save.profile.level]), foto);
  srv.setNow(t0 + 120_000); yo.hace('batalla', batalla({ modeId: 'ladder', opponentTrophies: 0 })); assert.ok(yo.save.trophies > una, 'a su ritmo, sí');
  for (const r of [await yo.manda(), await yo.manda()]) { assert.equal(r.status, 200); assert.equal(r.body.corrige, undefined); }
});

test('ni órdenes de antes de tener la cuenta, ni cofres sin espera que no haya puesto el profe', async (t) => {
  const srv = await abre(t), teo = await srv.registerUser(), yo = await jugador(srv, teo), ahora = srv.ctx.now(), antes = srv.services.wallet.balance(teo.id).coins; yo.hace('arranque');
  for (let i = 30; i > 0; i--) yo.hace('shop.buy', ['gift_daily'], ahora - i * 12 * 86_400_000);
  assert.equal((await yo.manda()).status, 200);
  assert.ok(srv.services.wallet.balance(teo.id).coins - antes <= 10, 'un regalo, el de hoy');
  // «sin esperas» es del profe
  const espera = yo.save.chests.find((c) => c.state === 'unlocking'); assert.ok(espera); yo.hace('chests.setTimersMode', ['off']); yo.hace('chests.open', [espera.uid, {}]); assert.ok(!yo.save.chests.some((c) => c.uid === espera.uid), 'en su ordenador se abre');
  const r = await yo.manda(); assert.ok(r.body.corrige.chests.some((c) => c.uid === espera.uid && c.state === 'unlocking'), 'en la cuenta, no');
});
