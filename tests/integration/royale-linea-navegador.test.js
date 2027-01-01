// Operation Royale en línea en dos navegadores de verdad, a la medida del portátil del cole (docs/ROYALE-EN-LINEA.md): entran sin teclear código ni apodo, se ven, se buscan y juegan la misma batalla.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newClass } from '../deberes-kit.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { hasta, servidorEnLinea } from '../royale-linea-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' };
/** El juego abierto desde el mapa y con el tutorial saltado. → [página, su marco] */
async function entra(t, srv, quien) {
  const page = await abrir(t, srv, quien, 'robots.txt', PORTATIL);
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
  await marco.locator('.tuto-skip').first().click(); await marco.locator('.modal').last().locator('button', { hasText: 'Saltar' }).last().click(); await marco.waitForFunction(() => window.__MR.tutorial.isDone());
  await marco.evaluate(() => window.__MR.router.go('online'));
  return [page, marco];
}

test('dos de la misma clase entran, se ven, se encuentran y juegan; el servidor lleva la misma batalla', { ...OPTS, timeout: 110_000 }, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), linea = srv.services.royaleLinea;
  const dos = [await entra(t, srv, students[0]), await entra(t, srv, students[1])]; if (dos.includes(null)) return;
  const marcos = dos.map(([, marco]) => marco), apodos = () => linea.aulas.get(group.id).apodos();
  await hasta(async () => (await marcos[0].locator('body').innerText()).includes(apodos().get(`u${students[1].id}`)), 'que la primera vea a la segunda');
  await Promise.all(marcos.map((marco) => marco.locator('button', { hasText: 'Buscar rival' }).first().click()));
  await Promise.all(marcos.map((marco) => marco.waitForFunction(() => window.__MR_BATTLE?.engine.state.tick > 190, null, { timeout: 60_000 })));
  const { arbitro } = linea.aulas.get(group.id), [{ ruta }] = arbitro.fotos(), B = arbitro.batalla(ruta);
  assert.ok(B.motor.state.tick > 100, `el servidor va por ${B.motor.state.tick}`); assert.ok(B.huellas.size >= 1); assert.deepEqual(B.raras, {}, 'las dos pantallas van como el servidor');
  assert.deepEqual(dos.map(([page]) => page.fallos), [[], []]);
});
