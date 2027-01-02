// La puerta y las pantallas del clan de la clase en un navegador de verdad (docs/CLAN.md §18). Sin clan no se nota; con él, el escudo está en el mapa y en el menú.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClan, setup } from '../clan-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const PORTATIL = { width: 1366, height: 657 };
const door = (page, kind) => page.locator(`.clan-puerta--${kind}:visible`);

test('alumno: nada sin clan; con él, la puerta, la bienvenida, las cinco pantallas y se cierra sola al apagarlo', OPTS, async (t) => {
  const { srv, profe, clase, kids: [ana] } = await setup(t, { n: 1, clan: false });
  const page = await abrir(t, srv, ana, '#/perfil', PORTATIL);
  if (!page) return;
  const pedidos = []; page.on('request', (r) => { if (r.url().includes('/clan')) pedidos.push(r.url()); });
  await page.waitForSelector('.mainnav__foot', { state: 'attached' });
  assert.equal(await page.locator('.clan-puerta:visible').count(), 0);
  await createClan(profe, clase, [ana]);
  await door(page, 'lateral').waitFor();      // sin recargar
  await door(page, 'lateral').locator('svg').first().waitFor();
  assert.match(await door(page, 'lateral').getAttribute('aria-label'), /Clan de 3\.º B.*algo nuevo/);
  const bar = await page.evaluate(() => { const nav = document.querySelector('.mainnav'); return { fits: nav.scrollHeight <= nav.clientHeight + 1, h: nav.clientHeight, s: nav.scrollHeight }; });
  assert.ok(bar.fits, `el menú lateral cabe entero: ${JSON.stringify(bar)}`);
  await door(page, 'lateral').focus(); await page.keyboard.press('Enter');
  await page.locator('.clan-falta button').click({ delay: 10 });
  await page.waitForSelector('.clan-falta', { state: 'detached' });
  assert.equal(await page.locator('.clan h1', { hasText: 'Clan de 3.º B' }).count(), 1);
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/portada.png` });
  for (const path of ['chat', 'misiones', 'gente', 'voto']) { await page.goto(`${srv.url}/#/clan/${path}`); await page.waitForSelector('.clan-pie, .clan-mision, .clan-gente, .clan-votar, .clan .empty'); }
  await page.goto(`${srv.url}/#/clan`); await page.waitForSelector('.clan-cabecera');
  srv.services.clan.update(profe.id, clase.id, { enabled: false });
  await page.waitForSelector('.clan', { state: 'detached' });
  assert.equal(await page.locator('.clan-puerta:visible').count(), 0);
  assert.deepEqual(page.fallos, []);
});

test('en el mapa de juegos y en el móvil, el escudo también está, y cabe', OPTS, async (t) => {
  const { srv, kids: [ana] } = await setup(t, { n: 1 });
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [390, 844], [1024, 768]]) {
    const page = await abrir(t, srv, ana, '#/juegos', { width, height });
    if (!page) return;
    await page.waitForSelector('.mj-comun');
    await door(page, 'mapa').waitFor();
    await page.waitForTimeout(500);
    const box = await door(page, 'mapa').boundingBox(), over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/mapa-${width}x${height}.png` });
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${width}x${height}: ${JSON.stringify(box)}`);
    assert.ok(over <= 0);
    if (width < 1024) { await page.goto(`${srv.url}/#/perfil`); await door(page, 'barra').waitFor(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/barra-${width}.png` }); }
    await page.context().browser().close();
  }
});

test('profe: crea el clan en la pestaña de su clase, lo apaga y lo enciende', OPTS, async (t) => {
  const { srv, profe, clase } = await setup(t, { n: 2, clan: false });
  const page = await abrir(t, srv, profe, `#/mis-clases/${clase.id}?ver=clan`, PORTATIL);
  if (!page) return;
  const settings = () => page.locator('[data-act="clan-ajustes"]:visible').click({ delay: 10 });
  await page.locator('[data-act="clan-crear"]').click({ delay: 10 });
  await page.locator('[data-act="conocidos"]').click({ delay: 10 });
  await settings();
  await page.locator('[data-act="clan-apagar"]').waitFor();
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/profe.png` });
  assert.equal(srv.services.clanAccess.isOn(clase.id), true);
  await page.locator('[data-act="clan-apagar"]').click(); await page.getByRole('button', { name: 'Apagar', exact: true }).click();
  await page.locator('[data-act="clan-encender"]').click();
  await page.locator('[data-act="clan-ajustes"]:visible').waitFor();
  // el general, en el Panel del profe: los cierra todos de una vez
  await page.goto(`${srv.url}/#/panel`);
  const all = page.locator('.pnl-clanes [role="switch"]');
  await all.click();
  for (let i = 0; i < 50 && srv.services.control.isClansOn(); i++) await page.waitForTimeout(100);
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/panel.png`, fullPage: true });
  assert.equal(srv.services.clanAccess.isOn(clase.id), false);
  assert.deepEqual(page.fallos, []);
});
