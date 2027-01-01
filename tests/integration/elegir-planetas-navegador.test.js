// Con todos los planetas del juego, en un portátil: «¡Despegar!» no se pierde al bajar, ningún texto sale cortado y la Ayuda dice cuántos juegos hay.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';

test('elegir planetas con todos: el botón, siempre a la vista', OPTS, async (t) => {
  const srv = await startTestServer({ config: { CONTENT_DIR: fileURLToPath(new URL('../../content', import.meta.url)) } }); t.after(() => srv.close());
  const ana = await srv.registerUser(), all = srv.services.packs.list();
  for (const { id } of all) srv.services.packs.addOwned(ana.id, id);
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(ana.id); await ana.client.post('/api/daily/claim');
  const page = await abrir(t, srv, ana, '#/jugar/classic', { width: 1366, height: 657, serviceWorkers: 'block' });
  if (!page) return;
  for (const [width, height] of [[1366, 657], [1280, 585]]) {
    await page.setViewportSize({ width, height }); await page.locator('.prep-planet').nth(all.length - 1).waitFor();
    for (const which of [0, Math.floor(all.length / 2), all.length - 1]) {
      await page.locator('.prep-planet').nth(which).scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      const box = await page.locator('.prep__launch .btn--play').boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= height, `${width}×${height}, planeta ${which}: ${JSON.stringify(box)}`);
    }
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.prep-planet__name, .prep-planet__sub')].filter((e) => e.scrollHeight > e.clientHeight + 2).map((e) => e.textContent)), [], 'nada cortado');
  }
  await page.goto(`${srv.url}/#/ayuda`); await page.getByText('cinco juegos').first().waitFor();
  assert.ok(!(await page.locator('body').innerText()).includes('undefined')); assert.deepEqual(page.fallos, []);
});
