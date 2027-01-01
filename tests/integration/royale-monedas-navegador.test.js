// Las monedas de Multiplication Royale en un navegador de verdad (docs/ROYALE.md §6): lo que se ve en el juego es lo que hay en la cuenta, y el servidor, al repetir cada
// cosa, llega a lo mismo que el ordenador sin tener que corregirlo.
import assert from 'node:assert/strict';
import test from 'node:test';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';

const LARGA = { ...OPTS, timeout: 180_000 };
async function hasta(fn, que, ms = 20_000) { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await fn()) return; await new Promise((r) => { setTimeout(r, 100); }); } assert.fail(que); }

test('jugar, abrir, comprar, mejorar y cobrar: las monedas de la cuenta, sin una sola corrección', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); srv.services.wallet.addCoins(ana.id, 2000, 'test');
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(ana.id); await ana.client.post('/api/daily/claim');
  const page = await abrir(t, srv, ana, 'robots.txt', { width: 1366, height: 657, serviceWorkers: 'block' }); if (!page) return;
  const quejas = []; page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && /royale|\[|Error/i.test(m.text())) quejas.push(m.text().slice(0, 300)); });
  await page.context().addInitScript(() => { window.__royalePruebas = true; });
  await page.goto(`${srv.url}/#/torres`);
  await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 });
  const f = page.frames().find((x) => x !== page.mainFrame()), mr = (fn, a) => f.evaluate(fn, a);
  const saldo = () => srv.services.wallet.balance(ana.id).coins, fila = () => srv.db.prepare('SELECT * FROM royale_cuentas WHERE user_id = ?').get(ana.id);
  /** El servidor ya lo ha repetido todo, y a los dos les sale lo mismo. */
  async function cuadra(que) {
    await hasta(async () => { await page.waitForTimeout(1300); return await mr(() => window.__MR.pedidos.faltan()) === 0; }, `${que}: no llega`);
    assert.deepEqual([await mr(() => window.__MR.store.get().wallet.gold), await mr(() => window.__MR.store.corregido ?? 0)], [saldo(), 0], que);
  }
  await mr(() => { window.__MR.tutorial.finish({ gift: true }); }); await cuadra('el final del tutorial');
  const conTutorial = saldo();
  await mr(() => window.__MR.tutorial.finish({ gift: true })); await cuadra('otra vez el tutorial'); assert.equal(saldo(), conTutorial);

  const compras = await mr(() => { const M = window.__MR, out = []; for (const o of M.shop.getOffers()) { const r = M.shop.buy(o.id); out.push([o.id, o.price?.gold ?? 0, r.ok, r.reason ?? null]); } return out; });
  assert.ok(compras.filter(([, , ok]) => ok).length >= 4, JSON.stringify(compras)); await cuadra('la tienda');
  assert.ok(saldo() < conTutorial);
  await mr(() => { const M = window.__MR; for (const c of M.chests.list()) if (c.status === 'ready') M.chests.open(c.uid); else M.chests.speedUp(c.uid); for (const c of M.chests.list()) if (c.status === 'ready') M.chests.open(c.uid); }); await cuadra('los cofres');
  await mr(() => { const M = window.__MR; for (const id of Object.keys(M.store.get().cards)) while (M.cards.canUpgrade(id)) M.cards.upgrade(id); }); await cuadra('mejorar cartas');

  for (const [modeId, result] of [['classic', 'win'], ['classic', 'loss'], ['trophies', 'win']]) {
    await mr(() => { for (let i = 0; i < 12; i++) { const q = window.__MR.math.next?.({ context: 'battle' }) ?? window.__MR.math.generate?.(); window.__MR.bus.emit('math:answered', { question: { factKey: `mul:${2 + i % 8}x7` }, answer: (2 + i % 8) * 7, correct: true, ms: 2000, context: 'battle', q: !!q }); } });
    await mr(([m, r]) => window.__MR.ordenes.batalla({ modeId: m, result: r, crowns: r === 'win' ? 3 : 0, enemyCrowns: r === 'win' ? 0 : 2, durationSec: 120, mathCorrect: 12, mathWrong: 1, arenaId: 'reino_aprendices', difficulty: 'normal', cardsPlayed: ['soldado'], trophyEligible: m === 'trophies' }), [modeId, result]);
    await cuadra(`batalla ${modeId} ${result}`); srv.db.prepare("UPDATE royale_cuentas SET estado = json_set(estado, '$.ultima', 0)").run(); await mr(() => { window.__MR.caja.estado.ultima = 0; });
  }
  await mr(() => { const M = window.__MR; for (const l of Object.values(M.missions.getActive())) for (const m of [].concat(l)) if (m?.claimable || m?.done || (m?.progress >= m?.goal)) M.missions.claim(m.id); M.ordenes.entreno({ correct: 10 }); }); await cuadra('misiones y entrenamiento');
  await mr(() => window.__MR.bus.emit('math:answered', { question: { factKey: 'mul:6x7' }, answer: 41, correct: false, ms: 3000 })); await mr(() => window.__MR.store.saveNow());

  await page.reload(); await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 });
  const g = page.frames().find((x) => x !== page.mainFrame());
  assert.deepEqual(await g.evaluate(() => [window.__MR.store.get().wallet.gold, window.__MR.store.corregido ?? 0]), [saldo(), 0]);
  assert.ok(fila().hechas > 8); assert.deepEqual([quejas, page.fallos], [[], []]);
  const me = (await ana.client.get('/api/me')).body.user; assert.equal(me.coins, saldo());
});
