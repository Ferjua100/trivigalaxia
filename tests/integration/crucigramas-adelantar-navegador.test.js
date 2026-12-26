// Ir por delante en los crucigramas (docs/CRUCIGRAMAS.md, «Movimiento y rendimiento»): el dueño vio que los gigantes tardaban segundos en salir. No era
// lo que pesan: eran siete peticiones en fila. Aquí se mira el orden en que se piden las cosas, no cuánto tardan. Pide Playwright; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { range, startSolo } from '../cruci-solo-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const album = async (t, ruta = '#/crucigramas/mapas') => {
  const solo = await startSolo(t, { specials: ['barrio'] }), ana = await solo.registerUser();
  solo.mark(ana, range('barrio', 1, 20));
  return abrir(t, { url: ana.client.baseUrl }, ana, ruta, { width: 390, height: 844 });
};
const despacio = (page) => page.route('**/*', async (route) => { await new Promise((ok) => { setTimeout(ok, 400); }); await route.continue().catch(() => {}); });
/** Lo que se ha pedido desde la última vez que se borró la lista: [nombre corto, cuándo empezó, cuándo acabó]. */
const pedido = (page) => page.evaluate(() => performance.getEntriesByType('resource').map((r) => [new URL(r.name).pathname, r.startTime, r.responseEnd]));
const enCaja = (page, trozo) => page.waitForFunction((x) => performance.getEntriesByType('resource').some((r) => r.name.includes(x) && r.responseEnd > 0), trozo, { timeout: 30_000 });

test('al entrar en un mapa se piden a la vez sus datos, su dibujo y su gigante', OPTS, async (t) => {
  const page = await album(t, '#/amigos'); if (!page) return;      // una pantalla que no baja nada de los mapas
  await page.waitForFunction(() => document.querySelector('main, #view')?.textContent.trim().length > 20);
  await despacio(page);
  await page.evaluate(() => { performance.clearResourceTimings(); location.hash = '#/crucigramas/mapas/barrio'; });
  await page.locator('.cru-gigante .cru-hito path').first().waitFor({ state: 'attached' });
  const mapa = (await pedido(page)).filter(([ruta]) => /crosswords\/maps\/barrio$|(mapas|gigantes)\/barrio\.js$/.test(ruta));
  assert.equal(mapa.length, 3, JSON.stringify(mapa));
  assert.ok(Math.max(...mapa.map(([, empieza]) => empieza)) < Math.min(...mapa.map(([, , acaba]) => acaba)), `unas esperan a otras: ${JSON.stringify(mapa)}`);
  assert.deepEqual(page.fallos, []);
});

test('con el álbum ya puesto se va bajando lo que viene detrás: al abrir el gigante solo falta el tablero', OPTS, async (t) => {
  const page = await album(t); if (!page) return;
  await page.locator('.cru-sello').first().waitFor();
  for (const trozo of ['/js/views/cruci-mapa.js', '/css/views/cruci-mapa.css', '/js/views/cruci-partida/final.js', '/css/views/cruci-partida.css']) await enCaja(page, trozo);
  await page.locator('.cru-sello').first().click();
  await page.locator('.cru-gigante').click();
  await page.locator('.cruc-extra').getByRole('button', { name: '¡A jugar!' }).waitFor();
  await despacio(page);
  await page.evaluate(() => performance.clearResourceTimings());
  await page.locator('.cruc-extra').getByRole('button', { name: '¡A jugar!' }).click();
  await page.locator('.cru-bandeja').waitFor();
  const abrirlo = (await pedido(page)).map(([ruta]) => ruta);
  assert.ok(abrirlo.includes('/api/crosswords/plays'), abrirlo.join(' '));
  assert.deepEqual(abrirlo.filter((ruta) => /\.(js|css)$/.test(ruta)), [], 'la pantalla de jugar ya estaba');
  assert.deepEqual(page.fallos, []);
});

test('si lo adelantado no llega, no se nota: al tocar se vuelve a pedir y se abre', OPTS, async (t) => {
  const page = await album(t); if (!page) return;
  await page.locator('.cru-sello').first().waitFor();
  await page.route('**/js/views/cruci-partida.js*', (route) => route.abort());
  await page.route('**/js/art/crucigramas/gigantes/barrio.js', (route) => route.abort());
  await page.locator('.cru-sello').first().click();
  await page.locator('.cru-gigante').waitFor();
  await page.waitForTimeout(1200);
  await page.unroute('**/js/views/cruci-partida.js*'); await page.unroute('**/js/art/crucigramas/gigantes/barrio.js');
  assert.match(await page.locator('.cru-gigante').getAttribute('aria-label'), /abierto/, 'sin su dibujo, el botón y su chapa siguen');
  await page.evaluate(() => { location.hash = '#/crucigramas/jugar/g-barrio'; });
  await page.locator('.cru-bandeja').waitFor();
});
