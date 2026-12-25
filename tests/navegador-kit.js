// Un navegador de verdad para los tests, contra un servidor de los de siempre (helpers.js). Playwright no es una dependencia del juego: si no
// está, `OPTS.skip` salta la prueba. Para usar uno de otra carpeta: PLAYWRIGHT_DIR=/carpeta/con/node_modules/ node --test …
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
let chromium = null;
for (const dir of [process.env.PLAYWRIGHT_DIR && path.join(process.env.PLAYWRIGHT_DIR, '/'), ROOT]) try { chromium ??= dir && createRequire(dir)('playwright').chromium; } catch { /* no está aquí */ }
export const OPTS = { skip: !chromium && 'sin Playwright', timeout: 120_000 };

/** El juego abierto con la sesión de `who` en esa ruta ('#/…'). null si Playwright no tiene navegador. Lo que falle en la página, en `page.fallos`. */
export async function abrir(t, srv, who, ruta, { width = 1366, height = 768, ...opts } = {}) {
  const browser = await chromium.launch().catch(() => null);
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...opts });
  await context.addCookies([...who.client.cookies].map(([name, value]) => ({ name, value, url: srv.url })));
  const page = await context.newPage();
  page.fallos = [];
  page.on('pageerror', (e) => page.fallos.push(e.message));
  await page.goto(`${srv.url}/${ruta}`);
  return page;
}

/**
 * En el final de una partida que le ha traído a Suspiro: espera su ventana, `pasar()` lleva la sala a otra cosa (`llega`: en qué se nota) y
 * comprueba que se quita sola, que no vuelve en la sala y que sale en la siguiente pantalla tranquila (docs/GUIAS.md §6).
 */
export async function guiaNoTapa(page, srv, who, { pasar, llega }) {
  const pending = () => srv.services.guides.pending(who.id)?.ids;
  for (let n = 0; n < 150 && !await page.locator('.guia-nuevo').count(); n++) {
    await page.locator('.rewards button').last().click({ timeout: 100 }).catch(() => {});      // antes, los premios de siempre
    await page.waitForTimeout(150);
  }
  await page.waitForSelector('.guia-nuevo');
  await pasar();
  await page.waitForSelector(llega, { state: 'attached', timeout: 15_000 });
  await page.waitForSelector('.guia-nuevo', { state: 'detached', timeout: 3000 });
  assert.equal(await page.evaluate(() => document.getElementById('app').inert), false, 'y se puede tocar lo de debajo');
  assert.deepEqual(pending(), ['suspiro'], 'sigue por celebrar');
  await page.waitForTimeout(2500);
  assert.equal(await page.locator('.guia-nuevo').count(), 0, 'en la sala no vuelve');
  await page.evaluate(() => { location.hash = '#/perfil'; });
  for (let n = 0; n < 100 && !await page.locator('.guia-nuevo').count(); n++) {
    await page.locator('.modal[role=alertdialog] .btn').last().click({ timeout: 100 }).catch(() => {});      // «¿Salir de la partida?»
    await page.waitForTimeout(150);
  }
  await page.locator('.guia-nuevo [data-act=seguir]').click();
  for (let n = 0; n < 60 && pending(); n++) await page.waitForTimeout(50);
  assert.equal(pending(), undefined, 'y al cerrarla queda celebrado');
  assert.deepEqual(page.fallos, []);
}

const libre = () => new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });

/** La página de muestra de «El Gran Viaje» (/dev/viaje-sala.html), sin servidor, abierta en un ejemplo (`ver`). `pon(id, seq, cambio)`: pone una fase, con su número de orden y sin nada que animar. */
export async function muestra(t, { width = 1366, height = 768, touch = false, before = null, extra = '', ver = 'turno', espera = '[data-act=tirar], .via-turno .tb-choice, .via-turno .tb-now' } = {}) {
  const browser = await chromium.launch().catch(() => null); if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  t.after(() => browser.close());
  const port = await libre(), web = spawn(process.execPath, ['tools/dev-static.mjs', String(port)], { cwd: ROOT, stdio: 'ignore' });
  t.after(() => web.kill());
  const url = `http://localhost:${port}/dev/viaje-sala.html?ver=${ver}${extra}`;
  for (let n = 0; n < 60; n++) { if (await fetch(url).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 100)); }
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), fallos = [];
  page.on('pageerror', (e) => fallos.push(e.message));
  await before?.(page);
  await page.goto(url); await page.waitForSelector(espera, { timeout: 30_000 });

  const pon = (id, seq) => page.evaluate(({ id, seq }) => { const { E, enviar } = window.muestra, m = structuredClone(E[id]); m.game.seq = seq; m.game.events = []; m.game.ms = 60_000; m.game.endsAt += 60_000; enviar(m); }, { id, seq });
  return { page, fallos, pon, url };
}
