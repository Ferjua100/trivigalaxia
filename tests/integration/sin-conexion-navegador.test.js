// Una pantalla cuyos archivos no llegan. Safari no vuelve a pedir un archivo de JavaScript que ha fallado una vez, así que reintentar no
// basta: a la segunda, con el servidor contestando, se recarga la página (core/fallback.js). Aquí, con Chromium, «Safari» es que el
// archivo falle también la segunda vez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPTS, abrir } from '../navegador-kit.js';
import { startTableServer } from '../mesas-kit.js';

const FILE = '**/js/online/tables-client.js';
async function escena(t, fails) {
  const srv = await startTableServer({ classics: 'real', timings: {} }); t.after(() => srv.close());
  const who = await srv.registerUser({ username: 'safari_t' });
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.user.id);
  const page = await abrir(t, srv, who, '#/juegos', { serviceWorkers: 'block' });
  if (!page) return null;
  await page.waitForFunction(() => /Cl[aá]sicos/.test(document.querySelector('main')?.innerText ?? ''));
  const s = { page, asked: 0, loads: 0 };
  page.on('load', () => { s.loads++; });
  await page.route(FILE, (route) => (s.asked++ < fails ? route.fulfill({ status: 502, contentType: 'text/html', body: '502' }) : route.continue()));
  await page.evaluate(() => { location.hash = '#/clasicos'; });
  await page.waitForSelector('.fallback');
  assert.match(await page.textContent('.fallback'), /No llegamos a la nave nodriza/);
  return s;
}

test('si falla una vez, se recupera sin recargar', OPTS, async (t) => {
  const s = await escena(t, 1); if (!s) return;
  await s.page.waitForSelector('.cla-menu', { timeout: 15_000 });
  assert.equal(s.loads, 0);
});
test('si el navegador no lo vuelve a conseguir, se recarga sola y sigue en la misma pantalla', OPTS, async (t) => {
  const s = await escena(t, 2); if (!s) return;
  await s.page.waitForSelector('.cla-menu', { timeout: 20_000 });
  assert.equal(s.loads, 1); assert.match(s.page.url(), /#\/clasicos$/);
});
test('si no llega nunca, se recarga sola una vez y no más; el botón, siempre', OPTS, async (t) => {
  const s = await escena(t, Infinity); if (!s) return;
  for (let k = 0; k < 100 && !s.loads; k++) await s.page.waitForTimeout(100);
  await s.page.waitForTimeout(14_000);
  assert.equal(s.loads, 1, 'no se queda recargando sin parar');
  await s.page.locator('.fallback .btn', { hasText: 'Reintentar' }).click();
  for (let k = 0; k < 50 && s.loads < 2; k++) await s.page.waitForTimeout(100);
  assert.equal(s.loads, 2);
});
