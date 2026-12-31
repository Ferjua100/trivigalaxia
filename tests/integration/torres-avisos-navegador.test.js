// Torres · en mitad de una batalla no sale nada encima, y si algo se abre, se para (docs/TORRES.md §4): la invitación de un amigo y el guía nuevo esperan.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OPTS, abrir } from '../navegador-kit.js';
import { privateRoom, startOnlineServer } from '../rt-kit.js';

test('la invitación y el guía nuevo esperan a que se salga; con una ventana delante se para; «Ver las cartas» dice qué hace cada una', OPTS, async (t) => {
  const srv = await startOnlineServer({ timings: { inviteTtlMs: 60_000 } }); t.after(() => srv.close());
  const ana = await srv.registerUser(), leo = await srv.player();
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(ana.id); await ana.client.post('/api/daily/claim');
  await leo.client.post('/api/friends/requests', { username: ana.username }); await ana.client.post(`/api/friends/requests/${(await ana.client.get('/api/friends')).body.incoming[0].id}/accept`);
  const page = await abrir(t, srv, ana, '#/torres', { width: 1366, height: 600, serviceWorkers: 'block' }); if (!page) return;
  await page.waitForSelector('.torres-menu'); await page.waitForFunction(() => document.getElementById('app').inert, null, { timeout: 4000 }).catch(() => {});
  for (let quieto = 0, n = 0; quieto < 3 && n < 40; n++) {
    quieto = await page.evaluate(() => { const app = document.getElementById('app'); if (app.inert && !app.contains(document.activeElement)) document.activeElement.click(); return app.inert; }) ? 0 : quieto + 1;
    await page.waitForTimeout(250);
  }
  await page.locator('[data-act=cartas]').click(); await page.waitForSelector('.torres-cartas li');
  assert.equal(await page.locator('.torres-cartas li').count(), 8); assert.match(await page.locator('.torres-cartas').innerText(), /Gigante Bonachón[\s\S]*solo va a por las torres/);
  await page.keyboard.press('Escape'); await page.waitForSelector('.torres-cartas', { state: 'detached' });
  await page.evaluate(async () => { const g = await import('/js/views/torres/guardado.js'), { session } = await import('/js/core/session.js'); g.aprende(session.me.id); });
  await page.locator('[data-focus-key=torres-jugar]').click();
  const hora = () => page.locator('.tp-reloj b').innerText(); await page.waitForFunction(() => /^2:2/.test(document.querySelector('.tp-reloj b')?.textContent));

  await privateRoom(leo); leo.ws.send({ t: 'invite_send', userId: ana.id });
  srv.services.guides.grant(ana.id, 'suspiro', 'level'); await page.evaluate(async () => { const { session } = await import('/js/core/session.js'); await session.refresh(); });
  await page.waitForTimeout(3500);
  assert.equal(await page.locator('.onglobal-invite, .guia-nuevo, .modal').count(), 0, 'nada encima de la batalla');

  // una ventana cualquiera delante: la batalla se para, y las teclas son de la ventana
  await page.evaluate(async () => { const { alertDialog } = await import('/js/ui/index.js'); alertDialog({ title: 'Prueba', message: 'Una ventana.' }); });
  await page.locator('.modal').waitFor(); const antes = await hora(); await page.keyboard.press('1'); await page.waitForTimeout(2500);
  assert.equal(await hora(), antes); assert.equal(await page.locator('.tp-carta.es-elegida').count(), 0);
  await page.keyboard.press('Enter'); await page.waitForSelector('.modal', { state: 'detached' }); await page.waitForFunction((h) => document.querySelector('.tp-reloj b').textContent !== h, antes);
  await page.locator('.tp-salir').click(); await page.getByRole('button', { name: 'Salir', exact: true }).last().click();
  await page.waitForSelector('.torres-menu'); await page.locator('.onglobal-invite, .guia-nuevo').first().waitFor({ timeout: 15_000 });
  assert.deepEqual(page.fallos, []);
});
