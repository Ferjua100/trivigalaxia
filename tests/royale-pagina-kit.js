// Operation Royale en un navegador de verdad, a la medida del portátil del cole: abrirlo como lo abre un niño y llegar a la sala en línea.
import { abrir } from './navegador-kit.js';

export const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' };
/** El juego abierto desde el mapa y con el tutorial saltado. → [página, su marco] */
export async function entra(t, srv, quien, medidas = PORTATIL) {
  const page = await abrir(t, srv, quien, 'robots.txt', medidas);
  if (!page) return null;
  page.on('console', (m) => { if (m.type() === 'error') page.fallos.push(m.text()); });
  await page.context().addInitScript(() => { window.__royalePruebas = true; });
  await page.goto(`${srv.url}/#/juegos`); await page.waitForSelector('[data-id=torres]');
  for (let n = 0; n < 60 && !await page.locator('.royale__marco').count(); n++) {
    await page.locator('#overlay-root button').last().click({ timeout: 200 }).catch(() => {});
    await page.locator('[data-id=torres] :is(a, button)').first().click({ timeout: 300 }).catch(() => {});
  }
  await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 });
  const marco = page.frames().find((f) => f !== page.mainFrame() && !f.isDetached());
  if (!await marco.evaluate(() => window.__MR.tutorial.isDone())) { await marco.locator('.tuto-skip').first().click(); await marco.locator('.modal').last().locator('button', { hasText: 'Saltar' }).last().click(); await marco.waitForFunction(() => window.__MR.tutorial.isDone()); }
  await marco.evaluate(() => window.__MR.router.go('online'));
  return [page, marco];
}
