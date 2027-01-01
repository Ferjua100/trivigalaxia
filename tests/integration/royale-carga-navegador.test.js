// Operation Royale con la red que hay en un colegio (docs/ROYALE.md §5), como Multiplica Birds: peticiones que no contestan, un servidor que se reinicia, dibujos a medias. Nunca «Preparando el reino…» sin salida.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OPTS, abrir as abre } from '../navegador-kit.js';
import { startTestServer } from '../helpers.js';
import { conRed } from '../red-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' }, LARGA = { ...OPTS, timeout: 180_000 }, AVISO = '.royale__parada', FIJO = '/royale/v1/';
async function hasta(fn, que, ms = 30_000) { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await fn()) return; await new Promise((r) => { setTimeout(r, 100); }); } assert.fail(typeof que === 'function' ? await que() : que); }

async function entra(t) {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(ana.id); await ana.client.post('/api/daily/claim');
  const red = await conRed(t, srv), page = await abre(t, { url: red.url }, ana, 'robots.txt', PORTATIL);
  if (!page) return {};
  await page.context().addInitScript(() => { window.__royalePruebas = true; });
  return { srv, page, red, ir: () => page.goto(`${red.url}/#/torres`), limpia: async () => { const cdp = await page.context().newCDPSession(page); await cdp.send('Network.clearBrowserCache'); await cdp.detach(); } };
}
/** El juego abierto y en su menú. */
async function juego(page, ms = 60_000) {
  let f = null;
  await hasta(async () => { f = page.frames().find((x) => x !== page.mainFrame() && !x.isDetached()); return f?.evaluate(() => !!window.__MR?.router?.current).catch(() => false); }, async () => `no se abre. En la página: ${await page.locator('.royale').innerText()}`, ms);
  return f;
}
/** Con el tutorial saltado, en el inicio y sin ventanas. */
async function enCasa(f) { await f.evaluate(async () => { const M = window.__MR; M.tutorial.skip(); await new Promise((r) => { setTimeout(r, 500); }); document.querySelectorAll('.modal-close').forEach((b) => b.click()); document.querySelectorAll('#modal-layer > *').forEach((x) => x.remove()); await M.router.go('home'); }); }
const vistos = (f) => f.evaluate(() => [...document.querySelectorAll('#app img')].filter((i) => i.isConnected && i.naturalWidth).map((i) => new URL(i.src).pathname));

test('al entrar: el programa, los estilos y el contenido colgados, con 502 o cortados: se repiten solos y el juego se abre', LARGA, async (t) => {
  const { page, red, ir } = await entra(t); if (!page) return;
  const mal = { '/royale/royale.js': 'cuelga', '/royale/royale.css': 502, '/royale/contenido.json': 'corta' };
  red.regla = (ruta, vez) => vez === 1 && mal[ruta];
  await ir(); await juego(page, 75_000);
  for (const r of Object.keys(mal)) assert.ok(red.veces[r] >= 2, `${r}: ${red.veces[r]}`);
  assert.equal(await page.locator(AVISO).count(), 0); assert.deepEqual(page.fallos, []);
});

test('el contenido no contesta ya dentro del marco: se dice, con dos botones; al volver, entra solo; y «Volver al mapa» lleva al mapa', LARGA, async (t) => {
  const { page, red, ir, limpia } = await entra(t); if (!page) return;
  let caido = true; red.regla = (ruta, vez) => (caido && ((ruta === '/royale/contenido.json' && vez % 50 !== 1) || ruta === '/healthz') ? 'cuelga' : null);
  await ir(); await page.locator(AVISO).waitFor({ timeout: 60_000 });
  const texto = await page.locator(AVISO).innerText(); assert.match(texto, /Probar otra vez/); assert.match(texto, /Volver al mapa/);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'otra-vez', 'con el teclado, a mano');
  caido = false; await juego(page, 60_000); await page.locator(AVISO).waitFor({ state: 'detached', timeout: 3000 });
  assert.equal(await page.evaluate(() => document.activeElement.className), 'royale__marco');
  await limpia(); caido = true; red.veces['/royale/contenido.json'] = 1; await page.reload(); await page.locator(`${AVISO} [data-act=volver]`).click({ timeout: 60_000 });
  await page.waitForSelector('.royale__marco', { state: 'detached' }); assert.match(page.url(), /#\/juegos/); assert.deepEqual(page.fallos, []);
});

test('el marco pregunta si el programa ha cambiado y no le contestan, o le dan un error: se dice, y «Probar otra vez» lo abre', LARGA, async (t) => {
  const { page, red, ir } = await entra(t); if (!page) return;
  red.regla = (ruta, vez) => (ruta !== '/royale/royale.js' ? null : vez === 2 ? 502 : vez === 4 ? 'cuelga' : null);
  await ir(); await page.locator('.royale__aviso [data-act=otra-vez]').click({ timeout: 30_000 });      // la 3 la pide la página; la 4, el marco
  await page.locator(`${AVISO} [data-act=otra-vez]`).click({ timeout: 60_000 });
  await juego(page); assert.equal(await page.locator('.royale__marco').count(), 1); assert.equal(await page.locator(AVISO).count(), 0); assert.deepEqual(page.fallos, []);
});

test('los dibujos: lo colgado, lo cortado, lo que da 502 y lo que llega a medias sale al final; en el navegador queda lo bueno', LARGA, async (t) => {
  const { page, red, ir, limpia } = await entra(t); if (!page) return;
  await ir(); let f = await juego(page); await enCasa(f);
  const suyos = await f.evaluate(() => window.__MR.decks.getActive().map((id) => window.__MR.content.cardsById[id].art)), rutas = suyos.slice(0, 4).map((s) => `${FIJO}${s}`);
  // desde cero, con cuatro dibujos del mazo mal y el servidor que se reinicia 15 s en cuanto se abre la pantalla
  await limpia(); red.veces = {};
  const mal = { [rutas[0]]: 'cuelga', [rutas[1]]: 'corta', [rutas[2]]: 'amedias' }; let t0 = 0;
  red.regla = (ruta, vez) => (ruta === rutas[3] && Date.now() - t0 < 15_000 ? 502 : vez === 1 && mal[ruta]);
  await page.reload(); f = await juego(page); t0 = Date.now(); await enCasa(f); await f.evaluate(() => window.__MR.router.go('cards', { tab: 'decks' }));
  await hasta(async () => { const v = await vistos(f); return rutas.every((r) => v.includes(r)); }, async () => `faltan de ${rutas}: solo hay ${await vistos(f)}`, 60_000);
  for (const r of rutas) assert.ok(red.veces[r] >= 2, `${r}: ${red.veces[r]}`);
  // la siguiente vez ya no se piden
  red.pedidas.length = 0; red.regla = () => null; await page.reload(); f = await juego(page); await enCasa(f); await f.evaluate(() => window.__MR.router.go('cards', { tab: 'decks' }));
  await hasta(async () => { const v = await vistos(f); return rutas.every((r) => v.includes(r)); }, 'otra vez'); assert.deepEqual(red.pedidas.filter((r) => rutas.includes(r)), []);
  assert.deepEqual(page.fallos, []);
});

test('una batalla con sus dibujos colgados empieza a los 5 s y los pone al llegar; lo que va despacio no se corta', LARGA, async (t) => {
  const { page, red, ir, limpia } = await entra(t); if (!page) return;
  await ir(); const f = await juego(page); await enCasa(f); await page.waitForTimeout(300);
  const campo = `${FIJO}${await f.evaluate(() => window.__MR.content.arenasById.reino_aprendices.field)}`, carta = `${FIJO}${await f.evaluate(() => window.__MR.content.cardsById[window.__MR.decks.getActive()[0]].art)}`;
  red.veces = {}; red.regla = (ruta, vez) => (ruta === campo ? 'gotea' : ruta === carta && vez === 1 ? 'cuelga' : null);
  await limpia(); await page.reload(); const g = await juego(page), t0 = Date.now(); await enCasa(g); await g.evaluate(() => window.__MR.router.go('battle', { modeId: 'classic', arenaId: 'reino_aprendices', difficulty: 'easy' }));
  await g.waitForFunction(() => window.__MR_BATTLE?.engine.state.time > 0.1, null, { timeout: 30_000 }); assert.ok(Date.now() - t0 < 20_000);
  await hasta(async () => g.evaluate(([a, b]) => [a, b].every((r) => [...window.__red.llegados].some((u) => u.endsWith(r))), [campo, carta]), async () => `no llegan: ${JSON.stringify([campo, carta, red.veces[campo], red.veces[carta]])}`, 60_000);
  assert.equal(red.veces[carta] >= 2, true); assert.ok(red.veces[campo] <= 2, 'despacio, pero llegaba');      // la segunda es la del propio dibujo, ya en el navegador
  assert.deepEqual(page.fallos, []);
});

test('entrar y salir varias veces: el juego no se queda en la memoria', LARGA, async (t) => {
  const { page, ir } = await entra(t); if (!page) return;
  const cdp = await page.context().newCDPSession(page);
  const mide = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); return { ...await cdp.send('Memory.getDOMCounters'), mb: (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6 }; };
  // todo desde la propia página: lo que Playwright busca dentro de un marco lo sujeta él en la memoria
  const vez = () => page.evaluate(async () => {
    const espera = (ms) => new Promise((r) => { setTimeout(r, ms); }), hasta = async (fn) => { for (let i = 0; i < 300; i++) { const x = fn(); if (x) return x; await espera(100); } throw new Error(`no llega: ${fn}`); };
    location.hash = '#/torres';
    await (async () => {
      const M = await hasta(() => { const m = document.querySelector('.royale__marco')?.contentWindow.__MR; return m?.router?.current && m; });
      M.tutorial.skip(); await espera(500); await M.router.go('cards'); await espera(500); await M.router.go('battle', { modeId: 'classic', arenaId: 'reino_aprendices', difficulty: 'easy' }); await espera(1000); await M.router.go('home');
      (await hasta(() => document.querySelector('.royale__marco').contentDocument.querySelector('[aria-label="Volver al mapa de juegos"]'))).click();
    })();
    await hasta(() => !document.querySelector('.royale__marco') && document.querySelector('.mj-filtros')); await espera(1500);
  });
  await ir(); await vez(); const antes = await mide();
  for (let i = 0; i < 4; i++) await vez();
  const ahora = await mide(); t.diagnostic(JSON.stringify([antes, ahora]));
  assert.ok(ahora.documents - antes.documents <= 1, `documentos: ${antes.documents} → ${ahora.documents}`); assert.ok(ahora.nodes - antes.nodes < 1000, `nodos: ${antes.nodes} → ${ahora.nodes}`); assert.ok(ahora.mb - antes.mb < 5, `MB: ${antes.mb} → ${ahora.mb}`);
  assert.deepEqual(page.fallos, []);
});

test('el servidor se reinicia justo al pedir la partida (502): no es un fallo del juego, y se abre solo', LARGA, async (t) => {
  const { page, red, ir } = await entra(t); if (!page) return;
  red.regla = (ruta, vez) => (ruta === '/api/royale/save' && vez <= 3 ? 502 : null);
  await ir(); await juego(page, 40_000); assert.ok(red.veces['/api/royale/save'] >= 4); assert.equal(await page.locator('.royale__aviso').count(), 0); assert.deepEqual(page.fallos, []);
});
