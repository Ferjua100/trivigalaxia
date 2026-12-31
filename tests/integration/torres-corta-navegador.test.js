// Torres · la prueba corta: del mapa a la batalla de verdad, con el servidor en producción y el paquete publicado (public/torres). Para saber en
// unos segundos si el juego abre y se puede jugar; las batallas enteras están en torres-batalla-navegador.
import assert from 'node:assert/strict';
import test from 'node:test';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';

test('del mapa a la batalla: se abre, sale una carta, se contesta, y se sale sin fallos ni peticiones de fuera', OPTS, async (t) => {
  const srv = await startTestServer({ crosswords: true, config: { NODE_ENV: 'production' } }); t.after(() => srv.close());
  const who = await srv.registerUser();
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.user.id);
  await who.client.post('/api/daily/claim');      // el premio del día sale encima
  const page = await abrir(t, srv, who, '#/juegos', { width: 1366, height: 657, serviceWorkers: 'block' }); if (!page) return;
  const mal = [], paquete = new Map();
  page.on('request', (r) => { if (!r.url().startsWith(srv.url) && !/^(data|blob):/.test(r.url())) mal.push(`fuera: ${r.url()}`); });
  page.on('response', (r) => { const u = new URL(r.url()); if (r.status() >= 400) mal.push(`${r.status()} ${u.pathname}`); if (/^\/torres\/[^/]+$/.test(u.pathname)) paquete.set(u.pathname, r.headers()['content-encoding']); });
  page.on('console', (m) => { if (m.type() === 'error') mal.push(m.text()); });

  // el saludo del primer día puede salir encima: se cierra lo que tape hasta llegar al menú
  for (let n = 0; n < 60 && !await page.locator('.torres-menu').count(); n++) {
    await page.evaluate(() => { const app = document.getElementById('app'); if (app.inert) { if (!app.contains(document.activeElement)) document.activeElement.click(); } else document.querySelector('.mj-mundo[data-id=torres] .mj-mundo__ir')?.click(); });
    await page.waitForTimeout(250);
  }
  await page.waitForFunction(() => !document.getElementById('app').inert);
  await page.evaluate(() => { crypto.getRandomValues = (a) => a.fill(20261); });      // la semilla de la batalla
  await page.locator('[data-focus-key=torres-jugar]').click();
  await page.locator('.tp-guia:not([hidden])').waitFor();
  assert.deepEqual([...paquete].sort(), [['/torres/contenido.json', 'br'], ['/torres/torres.css', 'br'], ['/torres/torres.js', 'br']], 'el paquete llega comprimido');

  // con la semilla puesta arriba la primera mano es siempre la misma: una carta con operación, y se contesta
  const hueco = await page.locator('.tp-carta').evaluateAll((l) => l.findIndex((b) => b.querySelector('.tp-carta__op') && !b.classList.contains('es-cara')));
  assert.ok(hueco >= 0, 'en esta mano hay una carta con operación que se puede pagar');
  const carta = page.locator('.tp-carta').nth(hueco), antes = await carta.getAttribute('aria-label');
  await page.keyboard.press(String(hueco + 1)); await page.keyboard.press('Enter');
  await page.locator('.tp-op__opcion').first().click();
  await page.waitForFunction(([i, a]) => { document.querySelector('.tp-op .tp-boton')?.click(); return document.querySelectorAll('.tp-carta')[i].getAttribute('aria-label') !== a; }, [hueco, antes], { timeout: 10_000 });

  await page.locator('.tp-salir').click(); await page.getByRole('button', { name: 'Salir', exact: true }).last().click();
  await page.locator('.torres-menu').waitFor();
  assert.equal(await page.locator('.torres').count(), 0);
  assert.deepEqual([page.fallos, mal], [[], []]);
});
