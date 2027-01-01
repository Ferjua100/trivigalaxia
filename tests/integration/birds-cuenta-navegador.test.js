// Multiplica Birds cobra de la cuenta, en un navegador de verdad (docs/BIRDS.md §6): un nivel, un cofre, sin red, otra cuenta en el mismo ordenador, el profe y las entradas directas.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OPTS, abrir } from '../navegador-kit.js';
import { startTestServer } from '../helpers.js';
import { campana, resultado, superados } from '../birds-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' }, COLA = 'tg:birds:partidas';
async function juego(page, escena = 'Menu') {
  await page.waitForSelector('.birds__marco', { timeout: 30_000 });
  const f = await (await page.$('.birds__marco')).contentFrame();
  await f.waitForFunction((e) => window.__MB?.state().scene === e, escena, { timeout: 60_000 });
  return f;
}
async function entra(t, srv, who, ruta = '#/birds', ganchos = true) {
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.id); await who.client.post('/api/daily/claim');
  const page = await abrir(t, srv, who, 'robots.txt', PORTATIL); if (!page) return null;
  if (ganchos) await page.context().addInitScript(() => { window.__birdsPruebas = true; });
  await page.goto(`${srv.url}/${ruta}`);
  return page;
}
async function hasta(fn, que, ms = 25_000) { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await fn()) return; await new Promise((r) => { setTimeout(r, 100); }); } assert.fail(que); }
const pagos = (srv, who) => srv.db.prepare('SELECT nivel, pago FROM birds_runs WHERE user_id = ? AND pago IS NOT NULL ORDER BY closed_at, nivel').all(who.id).map((x) => ({ nivel: x.nivel, ...JSON.parse(x.pago) }));
const monedas = (srv, who) => srv.db.prepare('SELECT coins FROM users WHERE id = ?').get(who.id).coins, cola = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), COLA);
/** Juega un nivel contestando una cuenta de verdad, y lo gana. */
async function gana(page, srv, mundo, n, { avanza = 60_000 } = {}) {
  const g = await (await page.$('.birds__marco')).contentFrame(); await g.evaluate(([w, i]) => { __MB.gotoLevel(w, i); }, [mundo, n]); await page.waitForTimeout(500);
  const f = await juego(page, 'Game'); await page.waitForTimeout(500); await page.keyboard.press('Space');
  await f.waitForFunction(() => __MB.state().gameState === 'QUESTION', null, { timeout: 30_000 });
  await page.keyboard.press(String(1 + await f.evaluate(() => { const { options, answer } = __MB.state().question; return options.indexOf(answer); })));
  await f.waitForFunction(() => __MB.state().gameState === 'AIM', null, { timeout: 30_000 }); srv.advanceTime(avanza);
  await f.evaluate(() => { __MB.launch(40, 0.8); }); await page.waitForTimeout(500); await f.evaluate(() => __MB.killAll()); await juego(page, 'Victory');
  return f;
}

test('un nivel paga lo que dice el servidor, una vez; el cofre se abre y el adorno se puede poner', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), page = await entra(t, srv, ana); if (!page) return;
  let f = await juego(page); const antes = monedas(srv, ana); assert.equal(await f.evaluate(() => __MB.SaveManager.get().player.coins), antes, 'las de la cuenta');
  f = await gana(page, srv, 1, 0); await hasta(() => pagos(srv, ana).length === 1, 'no ha llegado');
  const [uno] = pagos(srv, ana); assert.deepEqual([uno.nivel, uno.vale, uno.bien], ['1-1', true, 1]); assert.ok(uno.monedas > 0);
  await hasta(async () => (await f.evaluate(() => __MB.SaveManager.get().player.coins)) === monedas(srv, ana), 'el juego enseña lo que hay en la cuenta');
  await gana(page, srv, 1, 0); await hasta(() => pagos(srv, ana).length === 2, 'no ha llegado'); assert.ok(!pagos(srv, ana)[1].partes.some((p) => p.que === 'estrellas'), 'las estrellas, una vez');

  // el cofre de bienvenida
  const cofres = () => srv.db.prepare('SELECT * FROM birds_chests WHERE user_id = ?').all(ana.id), [suyo] = cofres(); assert.ok(suyo, 'hay uno que abrir');
  const sale = await f.evaluate(async () => { const c = frameElement.puente, { cuenta } = await c.cofre(c.cuenta.cofres[0].id); return cuenta.adornos; });
  assert.ok(sale.length, 'ha salido un adorno');
  assert.deepEqual(await cola(page), []); assert.deepEqual(page.fallos, []);
});

test('ganar muy deprisa también paga: se espera ese poco; y apagado a mitad, reiniciar desde la pausa lleva al mapa', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), page = await entra(t, srv, ana); if (!page) return;
  await juego(page); await gana(page, srv, 1, 0, { avanza: 2500 }); await hasta(() => pagos(srv, ana).length === 1, 'no ha llegado');
  assert.deepEqual([pagos(srv, ana)[0].nivel, pagos(srv, ana)[0].motivo], ['1-1', null]);

  const f = await (await page.$('.birds__marco')).contentFrame(); await f.evaluate(() => { __MB.gotoLevel(1, 1); }); await page.waitForTimeout(500); await juego(page, 'Game');
  srv.services.control.update(null, { modes: { birds: false } }); await page.waitForTimeout(1500); assert.equal(await page.locator('.birds__marco').count(), 1, 'el nivel en marcha sigue');
  await f.evaluate(() => { const s = __MB.scene('Game'); s.scene.restart(s.launchData); });
  await page.waitForSelector('.birds__marco', { state: 'detached', timeout: 10_000 }); assert.equal(await page.evaluate(() => location.hash), '#/juegos');
  assert.deepEqual(page.fallos, []);
});

test('sin red: se juega, se dice que llegará, y al volver se paga todo y en su orden', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), page = await entra(t, srv, ana); if (!page) return;
  await juego(page); await gana(page, srv, 1, 0); await hasta(() => pagos(srv, ana).length === 1, 'con red');
  await page.context().setOffline(true); await gana(page, srv, 1, 1); await gana(page, srv, 1, 2); await page.waitForTimeout(500);
  const espera = (await cola(page)).filter((x) => x.ruta.startsWith('partidas/')); assert.deepEqual(espera.map((x) => [x.uid, x.cuerpo.nivel, x.cuerpo.fin]), [[ana.id, '1-2', 'gana'], [ana.id, '1-3', 'gana']]);
  await page.context().setOffline(false); await hasta(() => pagos(srv, ana).length === 3, 'no se han mandado');
  assert.deepEqual(pagos(srv, ana).map((p) => [p.nivel, p.vale]), [['1-1', true], ['1-2', true], ['1-3', true]], 'el 1-3 paga porque el 1-2 llegó antes');
  await hasta(async () => (await cola(page)).length === 0, 'algo sigue en la cola'); await page.locator('.toast', { hasText: 'Ya están apuntadas' }).first().waitFor();
  assert.deepEqual(page.fallos, []);
});

test('un resultado que quedó por mandar, y se cierra la sesión sin volver al juego: se cobra antes de salir y no queda nada', { ...OPTS, timeout: 60_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), page = await entra(t, srv, ana, '#/ajustes'); if (!page) return;
  const { run } = (await ana.client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '1-1' })).body; srv.advanceTime(60_000);
  await page.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify([x])), [COLA, { uid: ana.id, clave: run, ruta: `partidas/${run}`, cuerpo: resultado('1-1') }]);
  await page.reload(); await page.waitForTimeout(1500); assert.ok((await cola(page)).length > 0);
  await page.evaluate(async () => { await (await import('/js/core/session.js')).session.logout(); });
  assert.deepEqual(pagos(srv, ana).map((p) => [p.nivel, p.vale]), [['1-1', true]]); assert.deepEqual(await cola(page), []);
});

test('lo pendiente de otra cuenta no se manda; sin pedirlo la página, no hay ganchos; a medias se cierra sin pagar', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), leo = await srv.registerUser(), page = await entra(t, srv, leo, '#/juegos', false); if (!page) return;
  const { run } = (await ana.client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '1-1' })).body;
  await page.evaluate(([k, uid, r]) => localStorage.setItem(k, JSON.stringify([{ uid, clave: r, ruta: `partidas/${r}`, cuerpo: {} }])), [COLA, ana.id, run]);
  await page.evaluate(() => { location.hash = '#/birds'; }); await page.waitForSelector('.birds__marco'); const f = await (await page.$('.birds__marco')).contentFrame();
  await page.waitForFunction(() => document.querySelector('.birds__marco')?.contentDocument?.querySelector('canvas'), null, { timeout: 60_000 }); await page.waitForTimeout(2500);
  assert.deepEqual(await cola(page), []); assert.deepEqual([pagos(srv, ana).length, pagos(srv, leo).length], [0, 0]);
  assert.equal(await f.evaluate(() => typeof window.__MB), 'undefined');

  await page.context().addInitScript(() => { window.__birdsPruebas = true; }); await page.reload(); const g = await juego(page);
  await g.evaluate(() => { __MB.gotoLevel(1, 0); }); await juego(page, 'Game'); srv.advanceTime(60_000); await page.waitForTimeout(400);      // el juego dice en qué pantalla está cada 200 ms (casa/arranque.js)
  await page.evaluate(() => { location.hash = '#/juegos'; }); await page.getByRole('button', { name: 'Salir', exact: true }).click(); await page.waitForSelector('.birds__marco', { state: 'detached' });
  await hasta(() => pagos(srv, leo).length === 1, 'no se ha cerrado'); assert.equal(pagos(srv, leo)[0].monedas, 0);
  assert.deepEqual(page.fallos, []);
});

test('se entra directo a vestir, al álbum y a los cofres, y «Tienda» lleva a la de la web', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); superados(srv, ana.id, campana(2));
  const page = await entra(t, srv, ana, '#/birds?abrir=vestir&pajaro=yellow&probar=hat_crown'); if (!page) return;
  let f = await juego(page, 'Wardrobe'); assert.deepEqual(await f.evaluate(() => { const s = __MB.scene('Wardrobe'); return [s.birdId, s.tryOn.hat]; }), ['yellow', 'hat_crown']);
  for (const [cual, escena] of [['album', 'Album'], ['cofres', 'ChestOpen']]) { await page.goto('about:blank'); await page.goto(`${srv.url}/#/birds?abrir=${cual}`); f = await juego(page, escena); }
  await f.evaluate(() => { frameElement.puente.tienda({ articulo: 'hat_crown' }); });
  await hasta(() => page.evaluate(() => location.hash === '#/tienda?juego=birds&articulo=hat_crown'), 'no ha ido a la tienda'); await page.waitForSelector('.birds__marco', { state: 'detached' });
  assert.deepEqual(page.fallos, []);
});
