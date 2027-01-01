// La tienda y «Mi colección» de Multiplica Birds en un navegador de verdad: comprar, juntar trozos, ayudas, probarse adornos, de qué juego es cada cosa, profe y apagado.
import assert from 'node:assert/strict';
import test from 'node:test';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { campana, superados } from '../birds-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' }, MOVIL = { width: 390, height: 844, serviceWorkers: 'block', hasTouch: true, isMobile: true };
const quita = async (srv, who) => { srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.id); await who.client.post('/api/daily/claim'); };
const ve = async (who) => (await who.client.get('/api/birds/cuenta')).body.cuenta;
const art = (id) => `.tb-card[data-art="adorno:${id}"]`;
const ir = async (page, ruta, espera) => { await page.evaluate((r) => { location.hash = r; }, ruta); await page.waitForSelector(espera); };
/** «¿Comprar…?»: el botón no hace caso en los primeros 350 ms, para que un doble clic no confirme solo. */
const confirma = async (page) => { await page.waitForSelector('.tienda-confirm__ok'); await page.waitForTimeout(450); await page.locator('.tienda-confirm__ok').click(); };
/** Nada se sale por los lados. */
const cabe = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nada se sale por los lados');
const cuadros = (page) => page.evaluate(() => Promise.all([...document.querySelectorAll('.modal img, .cb-figura img')].map((i) => i.decode().then(() => 0, () => 1))).then((l) => l.reduce((a, b) => a + b, 0)));
async function crea(srv, monedas = 300, mas) {
  const who = await srv.registerUser(mas); await quita(srv, who);
  superados(srv, who.id, campana(2)); srv.db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(monedas, who.id);
  return who;
}

test('comprar un adorno, juntar trozos para otro y una ayuda: lo decide el servidor y se ve al momento', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await crea(srv); await ana.client.post('/api/birds/adornos/comprar', { adorno: 'hat_santa' });        // los logros de la primera compra, fuera de la cuenta
  srv.db.prepare('UPDATE users SET coins = 300 WHERE id = ?').run(ana.id);
  const page = await abrir(t, srv, ana, '#/tienda?juego=birds', PORTATIL); if (!page) return;
  await page.locator(art('acc_sunglasses')).click();
  await page.locator('.tb-modal .bp-quien').nth(2).click();
  assert.match(await page.locator('.tb-modal .bp').getAttribute('aria-label'), /Gafas de sol/);
  assert.equal(await cuadros(page), 0, 'todos los dibujos cargan');
  const boton = await page.locator('.tienda-detail__buy').boundingBox(); assert.ok(boton.y + boton.height <= 657, '«Comprar» se ve sin bajar');
  await page.locator('.tienda-detail__buy').click();
  await confirma(page);
  await page.waitForSelector('.tb-nuevo');
  let c = await ve(ana); assert.ok(c.adornos.includes('acc_sunglasses')); assert.equal(c.monedas, 200);
  await page.locator('.tb-nuevo .btn').first().click();

  // con los trozos que hacen falta, es suyo sin gastar monedas
  srv.db.prepare('UPDATE birds_players SET trozos = 30 WHERE user_id = ?').run(ana.id);
  await page.locator(art('hat_pirate')).click(); await page.locator('.tb-elegir').click();
  await page.waitForSelector('.tb-junta.es-ya, .tb-nuevo');
  if (await page.locator('.tb-junta.es-ya .btn').count() && !await page.locator('.tb-nuevo').count()) await page.locator('.tb-junta.es-ya .btn').click();
  await page.waitForSelector('.tb-nuevo');
  c = await ve(ana); assert.ok(c.adornos.includes('hat_pirate')); assert.equal(c.trozos, 6);
  await page.locator('.tb-nuevo .btn').first().click();

  srv.db.prepare('UPDATE users SET coins = 300 WHERE id = ?').run(ana.id);
  await ir(page, '#/perfil', '.perfil-marks'); await ir(page, '#/tienda?juego=birds&ver=ayudas', '.tb-card[data-art="ayuda:pista"]');
  await page.locator('.tb-card[data-art="ayuda:pista"]').click(); await page.locator('.tienda-detail__buy').click();
  for (let n = 0; n < 40 && !(await ve(ana)).ayudas.pista; n++) await page.waitForTimeout(100);
  c = await ve(ana); assert.equal(c.ayudas.pista, 1); assert.equal(c.monedas, 260);
  await cabe(page); assert.deepEqual(page.fallos, []);
});

test('en la colección se prueban varios a la vez, lo que falta dice cómo se consigue y Torres lleva a sus cartas', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await crea(srv, 500); for (const adorno of ['hat_santa', 'acc_sunglasses']) assert.equal((await ana.client.post('/api/birds/adornos/comprar', { adorno })).status, 200);
  const page = await abrir(t, srv, ana, '#/coleccion?juego=birds', MOVIL); if (!page) return;
  await page.waitForSelector('.cb-figura');
  const tipos = page.locator('.cb-tipos .segmented__opt');
  await tipos.nth(0).click(); await page.locator(art('hat_santa')).click(); await tipos.nth(1).click(); await page.locator(art('acc_sunglasses')).click();
  assert.match(await page.locator('.cb-figura').getAttribute('aria-label') ?? await page.locator('.cb-figura .bp').getAttribute('aria-label'), /Gorro de Navidad, Gafas de sol/);
  assert.equal(await cuadros(page), 0); await cabe(page);
  await page.locator('.coleccion-card.tb-card.is-missing').first().click(); await page.waitForSelector('.tienda-detail__lock');
  await page.keyboard.press('Escape'); await page.waitForSelector('.tienda-detail__lock', { state: 'detached' });
  await page.locator('.tj-juegos [role=tab]').last().click(); await page.waitForSelector('a[href="#/torres"]');
  await ir(page, '#/perfil', '.perfil-marks'); assert.match(await page.locator('.perfil-marks').innerText(), /Multiplica Birds/);
  await cabe(page); assert.deepEqual(page.fallos, []);
});

test('un avatar de Birds en «Para todo» dice de qué juego es y lleva a jugar', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await crea(srv), page = await abrir(t, srv, ana, '#/coleccion?tipo=avatar&articulo=birds-dragon', PORTATIL); if (!page) return;
  await page.waitForSelector('.tienda-detail__tags');
  assert.match(await page.locator('.tienda-detail').innerText(), /Multiplica Birds/);
  await page.locator('.modal .btn').last().click(); await page.waitForFunction(() => location.hash.startsWith('#/birds'));
});

test('el profe lo tiene todo abierto y no compra; apagado, la tienda no lo enseña y la colección sí a quien tiene algo', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const profe = await srv.registerUser({ teacher: true }), ana = await crea(srv, 500); await quita(srv, profe);
  await ana.client.post('/api/birds/adornos/comprar', { adorno: 'hat_santa' });
  const page = await abrir(t, srv, profe, '#/tienda?juego=birds', PORTATIL); if (!page) return;
  await page.waitForSelector(art('hat_crown')); assert.equal(await page.locator('.tb-card .tienda-pill--price').count(), 0);
  await page.context().close();
  srv.services.control.update(null, { modes: { birds: false } });
  const otra = await abrir(t, srv, ana, '#/tienda?juego=birds', PORTATIL);
  await otra.waitForSelector('.tienda-card'); assert.equal(await otra.locator('.tb-card').count(), 0);
  await ir(otra, '#/coleccion?juego=birds', '.cb-figura'); await otra.locator('.cb-tipos .segmented__opt').first().click(); await otra.waitForSelector(art('hat_santa'));
  assert.equal(await otra.locator('.cb-vestir').count(), 0, 'sin botón de ir al juego'); assert.deepEqual(otra.fallos, []);
});
