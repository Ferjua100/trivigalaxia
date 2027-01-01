// Multiplica Birds y los demás juegos: el Trivial, los crucigramas y los clásicos pagan lo mismo a quien juega a Birds que a quien no (docs/BIRDS.md §6).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ok, playToEnd, startGame } from '../solo-kit.js';
import { startSolo } from '../cruci-solo-kit.js';
import { campana, juega } from '../birds-kit.js';

test('el Trivial, un crucigrama y una partida de cartas pagan lo mismo a quien ya ha jugado a Birds', async (t) => {
  const srv = await startSolo(t), ana = await srv.registerUser(), leo = await srv.registerUser(), eva = await srv.registerUser();
  for (const who of [ana, leo]) srv.db.prepare('UPDATE users SET xp = 90000000 WHERE id = ?').run(who.id);      // sin niveles que subir, que también dan monedas
  for (const nivel of campana(1)) assert.equal((await juega(srv, ana.client, nivel)).pago.vale, true);
  const log = (who) => srv.db.prepare("SELECT reason, currency, SUM(delta) AS delta FROM wallet_log WHERE user_id = ? GROUP BY reason, currency ORDER BY reason, currency").all(who.id);
  assert.ok(log(ana).some((x) => /birds/.test(x.reason)), 'Birds ha pagado');

  // lo que paga cada partida, por su motivo: los logros generales de la web van aparte, porque se cobran una vez y Birds también los abre
  const coins = (who, reason) => log(who).find((x) => x.reason === reason && x.currency === 'coins')?.delta ?? 0, logros = (who) => srv.db.prepare('SELECT achievement_id FROM achievements_state WHERE user_id = ? AND tier > 0').pluck().all(who.id);
  const paga = {};
  for (const who of [ana, leo]) {
    const { question } = await startGame(who.client, { mode: 'classic', packIds: ['alfa', 'beta'], difficulty: 2 });
    const { end } = await playToEnd(who.client, question), { finished } = await srv.finish(who, 'barrio-01');
    const juego = { gameId: `vecinos-${who.id}`, game: 'cards', variant: 'classic', endedAt: srv.ctx.now(), durationMs: 300_000, reason: 'won', winners: [who.id], people: [{ userId: who.id, seat: 0, acts: 12, leftCards: 0 }, { userId: eva.id, seat: 1, acts: 12, leftCards: 4 }] };
    const cartas = srv.services.classics.settle({ ...juego, table: juego.people }).get(who.id);
    paga[who.id] = { trivial: [coins(who, 'game:classic'), end.rewards.xp], crucigrama: [finished.parts, srv.log(who, 'crossword')], cartas: [cartas.paid, cartas.rewards.xp, srv.log(who, 'classics')], logros: logros(who) };
  }
  const suyos = new Set(paga[ana.id].logros); assert.deepEqual(paga[leo.id].logros.filter((id) => !suyos.has(id)), [], 'jugar a Birds no quita ningún logro');
  for (const juego of ['trivial', 'crucigrama', 'cartas']) assert.deepEqual(paga[ana.id][juego], paga[leo.id][juego], juego);
  assert.ok(paga[leo.id].trivial[0] > 0 && paga[leo.id].crucigrama[1] > 0 && paga[leo.id].cartas[1] > 0);
  assert.equal(await ok(leo.client.get('/api/birds/cuenta')).then((r) => r.cuenta.adornos.length), 0, 'y a quien no juega a Birds no le cae nada suyo');
  assert.ok(!log(leo).some((x) => /birds/.test(x.reason)));
});
