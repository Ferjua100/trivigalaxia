// Torres en un navegador de verdad (docs/TORRES.md §4): su mundo en el mapa, el menú, la batalla con un paquete de mentira, el aviso si no llega y el interruptor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { CONTRATO, TORRES_NAME } from '../../shared/torres/contrato.js';

const MENTIRA = (contrato = CONTRATO) => `export const CONTRATO = ${contrato}; window.T = { montadas: 0, sueltas: 0, pausas: [], ajustes: [] };
export async function montar(el, o) { T.montadas++; T.o = o; T.ancho = getComputedStyle(el).backgroundColor; el.append(Object.assign(document.createElement('button'), { className: 'mentira', textContent: 'batalla', onclick: () => o.alSalir() }));
  return { desmontar() { T.sueltas++; el.replaceChildren(); }, pausar(si) { T.pausas.push(si); }, ajustar(a) { T.ajustes.push(a); } }; }`;
const FIN = { resultado: 'gana', estrellas: 2, estrellasRival: 1, preguntas: { bien: 4, mal: 1 } };

async function entrar(t, ruta, size, { paquete = MENTIRA() } = {}) {
  const srv = await startTestServer({ crosswords: true }); t.after(() => srv.close());
  const who = await srv.registerUser();
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.user.id);
  await who.client.post('/api/daily/claim');      // el premio del día sale encima
  const page = await abrir(t, srv, who, '#/juegos', { ...size, serviceWorkers: 'block' }); if (!page) return {};
  const red = { paquete, pedidas: [] };
  await page.route('**/torres/torres.*', (r) => { red.pedidas.push(new URL(r.request().url()).search); if (!red.paquete) return r.abort(); return r.fulfill(r.request().url().includes('.css') ? { contentType: 'text/css', body: '.torres { background: rgb(1, 2, 3); }' } : { contentType: 'text/javascript', body: red.paquete }); });
  await page.waitForSelector('.mj-mundo[data-id=torres] .mj-mundo__ir');
  // el saludo del primer día sale un poco después, encima
  await page.waitForFunction(() => document.getElementById('app').inert, null, { timeout: 4000 }).catch(() => {});
  for (let quieto = 0, n = 0; quieto < 3 && n < 40; n++) {
    quieto = await page.evaluate(() => { const app = document.getElementById('app'); if (app.inert && !app.contains(document.activeElement)) document.activeElement.click(); return app.inert; }) ? 0 : quieto + 1;
    await page.waitForTimeout(250);
  }
  if (ruta) await page.evaluate((r) => { location.hash = r; }, ruta);
  const apagar = () => srv.services.control.update(who.user.id, { modes: { torres: false } });
  return { srv, who, page, red, apagar };
}
const batalla = '#/torres/batalla?mazo=bosque&campo=volcan_dragones&nivel=normal';

test('su mundo sale en el mapa como nuevo, con su nombre entero en los portátiles, y se entra con el teclado', OPTS, async (t) => {
  const { page } = await entrar(t); if (!page) return;
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [1536, 730]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(200);
    const m = await page.evaluate(() => { const li = document.querySelector('.mj-mundo[data-id=torres]'), b = li.querySelector('.mj-rotulo b'); return { n: document.querySelectorAll('.mj-mundo').length, corta: b.scrollWidth > b.clientWidth + 1, sobra: document.documentElement.scrollHeight - innerHeight, fondo: li.getBoundingClientRect().bottom - innerHeight }; });
    assert.deepEqual([m.n, m.corta, m.sobra <= 0, m.fondo < 0], [5, false, true, true], `${width}×${height}: ${JSON.stringify(m)}`);
  }
  assert.match(await page.locator('.mj-mundo[data-id=torres]').innerText(), new RegExp(`Nuevo\\s+${TORRES_NAME}\\s+Cartas, torres y cálculo`));
  await page.locator('.mj-mundo[data-id=torres] .mj-mundo__ir').focus(); await page.keyboard.press('Enter');
  await page.waitForSelector('.torres-menu'); assert.equal(await page.locator('h1').textContent(), TORRES_NAME);
  await page.locator('.segmented__opt', { hasText: 'Bosque vivo' }).click(); await page.locator('.segmented__opt', { hasText: 'Difícil' }).click();
  await page.locator('[data-focus-key=torres-jugar]').focus(); await page.keyboard.press('Enter');
  await page.waitForSelector('.mentira');
  assert.deepEqual(await page.evaluate(() => { const { mazo, campo, nivel, curso, semilla } = T.o; return [mazo, campo, nivel, curso >= 1, Number.isInteger(semilla), T.ancho]; }), ['bosque', 'reino_aprendices', 'dificil', true, true, 'rgb(1, 2, 3)']);
  assert.deepEqual(page.fallos, []);
});

test('salir pregunta con la batalla en pausa; al acabar, el resultado y «Otra vez»; y al irse no queda nada', OPTS, async (t) => {
  const { page, apagar } = await entrar(t, batalla); if (!page) return;
  await page.waitForSelector('.mentira'); await page.locator('.mentira').click();
  await page.locator('.modal .btn', { hasText: 'Seguir jugando' }).click(); await page.waitForFunction(() => T.pausas.length === 2);
  assert.deepEqual(await page.evaluate(() => T.pausas), [true, false]); assert.equal(await page.locator('.mentira').count(), 1);
  assert.equal(await page.evaluate(async () => (await import('/js/online/global.js')).busyPlaying()), true, 'jugando no salen invitaciones');
  await page.evaluate((r) => T.o.alAcabar(r), FIN); await page.waitForSelector('.torres-fin');
  assert.equal(await page.evaluate(async () => (await import('/js/online/global.js')).busyPlaying()), false, 'con el resultado puesto, sí');
  assert.match(await page.locator('.torres-fin').innerText(), /¡Has ganado![\s\S]*tú 2, la máquina 1[\s\S]*4 de 5/);
  await page.keyboard.press('Enter'); await page.waitForSelector('.mentira'); assert.deepEqual(await page.evaluate(() => [T.montadas, T.sueltas]), [2, 1]); assert.equal(await page.evaluate(async () => (await import('/js/online/global.js')).busyPlaying()), true);
  // el profe lo apaga: esta se acaba, y no hay otra
  await apagar(); await page.waitForTimeout(400); assert.equal(await page.locator('.mentira').count(), 1);
  await page.evaluate((r) => T.o.alAcabar({ ...r, motivo: 'towerHp', estrellas: 1, estrellasRival: 1 }), FIN); await page.waitForSelector('.torres-fin');
  assert.match(await page.locator('.torres-fin').innerText(), /Mismas estrellas, pero a tus torres les quedaba más vida/);
  assert.equal(await page.locator('[data-act=otra]').count(), 0);
  await page.locator('[data-act=volver]').click(); await page.waitForFunction(() => !location.hash.includes('torres'));
  await page.evaluate((r) => { location.hash = r; }, batalla); await page.waitForTimeout(1200);
  assert.ok(!page.url().includes('torres'), 'apagado, tampoco con la dirección escrita'); assert.deepEqual(await page.evaluate(() => [T.montadas, T.sueltas]), [2, 2]);
  assert.deepEqual(page.fallos, []);
});

test('si el paquete no llega, se dice claro: probar otra vez lo arregla y «Volver» vuelve; y si es de otra versión, se recarga', OPTS, async (t) => {
  const { page, red } = await entrar(t, batalla, {}, { paquete: null }); if (!page) return;
  await page.waitForSelector('.torres-aviso [data-act=volver]'); assert.match(await page.locator('.torres-aviso').innerText(), /no se ha podido abrir/);
  red.paquete = MENTIRA(); await page.locator('[data-act=otra-vez]').click(); await page.waitForSelector('.mentira');
  assert.ok(red.pedidas.some((q) => q.includes('intento=1')));
  await page.locator('.mentira').click(); await page.locator('.modal .btn', { hasText: 'Salir' }).click(); await page.waitForSelector('.torres-menu');
  assert.equal(await page.evaluate(() => T.sueltas), 1);
  await page.reload(); await page.waitForSelector('.torres-menu'); red.paquete = null; await page.locator('[data-focus-key=torres-jugar]').click();
  await page.locator('.torres-aviso [data-act=volver]').click(); await page.waitForSelector('.torres-menu');
  await page.reload(); await page.waitForSelector('.torres-menu'); red.paquete = MENTIRA(CONTRATO + 1); await page.locator('[data-focus-key=torres-jugar]').click();
  await page.waitForSelector('.newversion'); assert.deepEqual(page.fallos, []);
});
