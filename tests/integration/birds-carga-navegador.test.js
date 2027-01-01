// Multiplica Birds con la red que hay en un colegio (docs/BIRDS.md §5): peticiones que no contestan, un servidor que se reinicia, dibujos a medias. Nunca una barra parada sin salida.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OPTS, abrir as abre } from '../navegador-kit.js';
import { startTestServer } from '../helpers.js';
import { conRed } from '../red-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' }, LARGA = { ...OPTS, timeout: 180_000 };
const duerme = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function entra(t) {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser({ username: 'LunaPrueba7' }); srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(ana.id); await ana.client.post('/api/daily/claim');
  const red = await conRed(t, srv), page = await abre(t, { url: red.url }, ana, 'robots.txt', PORTATIL);
  if (!page) return {};
  await page.context().addInitScript(() => { window.__birdsPruebas = true; });
  return { page, red, abre: () => page.goto(`${red.url}/#/birds`) };
}
async function escena(page, nombre, ms = 60_000) {
  const fin = Date.now() + ms; let ve = null;
  while (Date.now() < fin) {
    const f = await (await page.$('.birds__marco'))?.contentFrame();
    ve = await f?.evaluate(() => window.__MB?.state().scene ?? null).catch(() => null);
    if (ve === nombre) return f;
    await duerme(200);
  }
  return assert.fail(`parado: se esperaba ${nombre} y está en ${ve}. En la página: ${JSON.stringify(await page.locator('.birds').innerText())}`);
}
/** ¿Tiene su dibujo de verdad, y no el de respaldo, que es un lienzo? */
const deVerdad = (f, claves) => f.evaluate((l) => l.filter((k) => !(__MB.game.textures.get(k).source[0].image instanceof HTMLImageElement)), claves);
const AVISO = '.birds__parada', arte = (n) => `/birds/v1/arte/${n}.webp`;

test('al entrar: un dibujo que no contesta, otro con 502, otro cortado, otro a medias y el programa colgado: se repiten solos y salen todos', LARGA, async (t) => {
  const { page, red, abre: ir } = await entra(t); if (!page) return;
  const mal = { [arte('bird_red')]: 'cuelga', [arte('bird_black')]: 'corta', [arte('icon_coin')]: 'amedias', '/birds/birds.js': 'cuelga' }, t0 = Date.now();
  red.regla = (ruta, vez) => (ruta === arte('bird_blue') && Date.now() - t0 < 25_000 ? 502 : vez === 1 && mal[ruta]);
  await ir(); const f = await escena(page, 'Menu', 75_000);
  for (const r of Object.keys(mal)) assert.ok(red.veces[r] >= 2, `${r}: ${red.veces[r]}`);
  assert.deepEqual(await deVerdad(f, ['bird_red', 'bird_black', 'icon_coin', 'bird_blue']), [], 'ninguno de respaldo');
  await page.locator(AVISO).waitFor({ state: 'detached', timeout: 3000 });
  // en el navegador ha quedado lo bueno: la siguiente vez no se piden, y siguen siendo los de verdad
  red.pedidas.length = 0; await page.reload(); const g = await escena(page, 'Menu');
  assert.deepEqual(red.pedidas.filter((r) => r.startsWith('/birds/v1/arte/bird_')), []); assert.deepEqual(await deVerdad(g, ['bird_red', 'bird_black', 'icon_coin', 'bird_blue']), []);
  assert.deepEqual(page.fallos, []);
});

test('el servidor deja de contestar con la barra a medias: se dice, con dos botones; al volver, entra solo', LARGA, async (t) => {
  const { page, red, abre: ir } = await entra(t); if (!page) return;
  let caido = true, n = 0; const parte = (ruta) => ruta.startsWith('/birds/v1/arte/');
  red.regla = (ruta) => (caido && ((parte(ruta) && ++n > 20) || ruta === '/healthz') ? 'cuelga' : null);
  await ir(); await page.locator(AVISO).waitFor({ timeout: 60_000 });
  const texto = await page.locator(AVISO).innerText(); assert.match(texto, /Probar otra vez/); assert.match(texto, /Volver al mapa/);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'otra-vez', 'con el teclado, a mano');
  caido = false; await escena(page, 'Menu', 75_000); await page.locator(AVISO).waitFor({ state: 'detached', timeout: 3000 });
  assert.equal(await page.evaluate(() => document.activeElement.className), 'birds__marco');
  // otra vez parado, y ahora se toca «Probar otra vez»; y después, «Volver al mapa»
  const cdp = await page.context().newCDPSession(page); await cdp.send('Network.clearBrowserCache');
  caido = true; n = 20; await page.reload(); await page.locator(AVISO).waitFor({ timeout: 60_000 }); caido = false;
  await page.locator(`${AVISO} [data-act=otra-vez]`).click(); await escena(page, 'Menu'); assert.equal(await page.locator(AVISO).count(), 0);
  await cdp.send('Network.clearBrowserCache'); caido = true; n = 20; await page.reload(); await page.locator(`${AVISO} [data-act=volver]`).click({ timeout: 60_000 });
  await page.waitForSelector('.birds__marco', { state: 'detached' }); assert.match(page.url(), /#\/juegos/);
  assert.deepEqual(page.fallos, []);
});

/** Cuánto se escucha del ratón y de los dedos en la ventana de la web. */
async function oyentes(page) {
  const cdp = await page.context().newCDPSession(page), { result } = await cdp.send('Runtime.evaluate', { expression: 'window' }), { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
  await cdp.detach(); return listeners.filter((l) => /^(mouse|touch)/.test(l.type)).length;
}

test('el marco pregunta si el programa ha cambiado y no le contestan: se dice, y «Probar otra vez» lo abre; al salir no se queda nada', LARGA, async (t) => {
  const { page, red, abre: ir } = await entra(t); if (!page) return;
  red.regla = (ruta, vez) => (ruta === '/birds/birds.js' && vez === 2 ? 'cuelga' : null);
  await ir(); await page.locator(`${AVISO} [data-act=otra-vez]`).click({ timeout: 60_000 });
  await escena(page, 'Menu'); assert.equal(await page.locator('.birds__marco').count(), 1); assert.equal(await page.locator(AVISO).count(), 0);
  // Phaser escucha también en la ventana de la web: si no lo suelta, cada juego abierto se queda entero en la memoria
  const dentro = await oyentes(page), sale = async () => { await page.locator('.birds__mapa').click(); await page.waitForSelector('.mj-filtros', { state: 'attached' }); await duerme(1000); return oyentes(page); }, fuera = await sale();
  await page.evaluate(() => { location.hash = '#/birds'; }); await escena(page, 'Menu'); assert.equal(await oyentes(page), dentro); assert.equal(await sale(), fuera);
  assert.deepEqual(page.fallos, []);
});

test('antes de un nivel: lo que no contesta se repite, lo que tarda pero avanza no se corta, y lo que no hay manera de bajar sale con su respaldo', { ...LARGA, timeout: 240_000 }, async (t) => {
  const { page, red, abre: ir } = await entra(t); if (!page) return;
  await ir(); let f = await escena(page, 'Menu');
  red.regla = (ruta, vez) => (ruta === arte('fx_star2') ? 'gotea' : ruta === arte('enemy_basic') && vez <= 2 ? 'cuelga' : null);
  await f.evaluate(() => __MB.gotoLevel(1, 0)); f = await escena(page, 'Game', 75_000);
  assert.deepEqual(await deVerdad(f, ['enemy_basic']), []); assert.equal(red.veces[arte('enemy_basic')], 3);
  assert.equal(red.veces[arte('fx_star2')], 1, 'despacio, pero llegaba');
  // un fondo de nivel (los baja Phaser) que no contesta nunca: se dice, y al final se juega sin él
  red.regla = (ruta) => (/\/(bg_v|bg_world5|enemy_|boss_)/.test(ruta) && !/basic/.test(ruta) ? 'cuelga' : null);
  await f.evaluate(() => __MB.gotoLevel(5, 3)); await page.locator(AVISO).waitFor({ timeout: 45_000 });
  await escena(page, 'Game', 100_000); await page.locator(AVISO).waitFor({ state: 'detached', timeout: 3000 });
  assert.deepEqual(page.fallos, []);
});

test('el servidor se reinicia justo al pedir la partida y las monedas (502): se abre solo', LARGA, async (t) => {
  const { page, red, abre: ir } = await entra(t); if (!page) return;
  red.regla = (ruta, vez) => (['/api/birds/save', '/api/birds/entrar'].includes(ruta) && vez <= 2 ? 502 : null);
  await ir(); await escena(page, 'Menu', 60_000); for (const r of ['/api/birds/save', '/api/birds/entrar']) assert.ok(red.veces[r] >= 3, `${r}: ${red.veces[r]}`); assert.deepEqual(page.fallos, []);
});
