// Operation Royale en un navegador de verdad, a la medida del portátil del cole (docs/ROYALE.md §3 a §5): se abre, se juega sin arrastrar, se guarda y se sale.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addStudent, newClass } from '../deberes-kit.js';
import { TEST_PASSWORD, startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' }, LARGA = { ...OPTS, timeout: 180_000 };
async function hasta(fn, que, ms = 30_000) { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await fn()) return; await new Promise((r) => { setTimeout(r, 100); }); } assert.fail(que); }
const dentro = (page) => page.frames().find((f) => f !== page.mainFrame() && !f.isDetached());
/** El juego abierto y montado. Devuelve su marco. */
async function juego(page) {
  await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 });
  return dentro(page);
}
/** El tutorial, saltado: lo pregunta antes. */
async function salta(f) {
  await f.locator('.tuto-skip').first().click(); await f.locator('.modal').last().locator('button', { hasText: 'Saltar' }).last().click(); await f.waitForFunction(() => window.__MR.tutorial.isDone());
}
/** Entra por el mapa, como se entra. `saltado`: con el tutorial ya hecho. */
async function entra(t, srv, who, { saltado = false } = {}) {
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.id); await who.client.post('/api/daily/claim');
  const page = await abrir(t, srv, who, 'robots.txt', PORTATIL); if (!page) return null;
  page.red = []; page.quejas = [];
  page.on('response', async (r) => { const u = new URL(r.url()); if (r.status() >= 400 && !/robots|favicon/.test(u.pathname)) page.quejas.push(`${r.status()} ${u.pathname}`); page.red.push([u.hostname, u.pathname]); });
  // lo que de verdad viaja: lo que ya está en el navegador y se vuelve a preguntar (304) no pesa
  page.peso = 0; const cdp = await page.context().newCDPSession(page), suyas = new Set(); await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', (e) => { if (new URL(e.request.url).pathname.startsWith('/royale/')) suyas.add(e.requestId); }); cdp.on('Network.loadingFinished', (e) => { if (suyas.has(e.requestId)) page.peso += e.encodedDataLength; });
  page.on('console', (m) => { if (m.type() === 'error' && !/status of/.test(m.text())) page.quejas.push(m.text().slice(0, 300)); });
  await page.context().addInitScript(() => { window.__royalePruebas = true; });
  await page.goto(`${srv.url}/#/juegos`); await page.waitForSelector('[data-id=torres]');
  for (let n = 0; n < 60 && !await page.locator('.royale__marco').count(); n++) {      // antes, las ventanas del primer día
    await page.locator('#overlay-root button').last().click({ timeout: 200 }).catch(() => {});
    await page.locator('[data-id=torres] :is(a, button)').first().click({ timeout: 300 }).catch(() => {});
  }
  const f = await juego(page);
  if (saltado) { await salta(f); }
  return page;
}
const en = (f) => f.evaluate(() => window.__MR.router.current), va = (f, a, p = {}) => f.evaluate(([x, y]) => { document.querySelectorAll('.modal-close').forEach((b) => b.click()); return window.__MR.router.go(x, y); }, [a, p]);
const guardada = (srv, who) => { const x = srv.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck().get(who.id); return x ? JSON.parse(x) : null; };

test('la primera vez: su menú y su tutorial, sin pedir nada fuera; cada pantalla se abre entera, y lo que aún no hay lo dice ella', LARGA, async (t) => {
  const srv = await startTestServer({ config: { ROYALE_LINEA: false } }); t.after(() => srv.close());      // con lo en línea cerrado: abierto lo miran royale-cuenta y royale-linea
  const ana = await srv.registerUser({ username: 'AnaPrimera' }), page = await entra(t, srv, ana); if (!page) return;
  let f = dentro(page);
  await f.waitForSelector('.tuto-next'); assert.match(await f.locator('body').innerText(), /¡Bienvenido al reino!/);
  assert.equal(await f.evaluate(() => window.__MR.store.get().profile.name), 'AnaPrimera');
  assert.ok(page.peso > 500_000 && page.peso < 1_500_000, `al abrir: ${page.peso}`); t.diagnostic(`al abrir: ${page.peso}`);
  await salta(f);

  for (const p of ['shop', 'cards', 'customize', 'chests', 'missions', 'achievements', 'profile', 'mathStats', 'arenas', 'trophyRoad', 'towerTroops', 'settings', 'daily', 'events', 'play', 'touchdown', 'training', 'mathChallenge', 'competitive', 'arenaRace', 'draft', 'onlineRoad', 'duoRoad', 'onlineLeague', 'online', 'clan', 'teacher']) {
    await va(f, p); await page.waitForTimeout(150);
    const r = await f.evaluate(() => ({ mal: !!document.querySelector('.error-panel'), ancho: document.documentElement.scrollWidth - innerWidth, rotos: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src).map((i) => i.src), texto: document.getElementById('app').innerText }));
    assert.deepEqual([r.mal, r.ancho, r.rotos], [false, 0, []], p); assert.ok(r.texto.length > 30, p); assert.doesNotMatch(r.texto, /firebase|PIN inicial/i, p);
    if (p === 'online' || p === 'clan') assert.match(r.texto, /¡Muy pronto!/, p);
    if (p === 'teacher') assert.match(r.texto, /Esta zona es para profes/);
  }
  await va(f, 'home'); await f.locator('[aria-label="Volver al mapa de juegos"]').click(); await page.waitForSelector('[data-id=torres]');
  assert.equal(await page.locator('.royale__marco').count(), 0); await hasta(() => guardada(srv, ana)?.flags.tutorialDone, 'no se ha guardado');
  assert.match(await page.locator('#app').innerText(), /Seguir jugando\s+Operation Royale/, 'el mapa sabe que es lo último');
  await page.locator('[data-id=torres] :is(a, button)').first().click(); f = await juego(page); assert.equal(await f.evaluate(() => window.__MR.tutorial.isDone()), true, 'sigue donde estaba');
  assert.deepEqual([...new Set(page.red.map(([h]) => h))], ['127.0.0.1']); assert.deepEqual([page.quejas, page.fallos], [[], []]);
});

test('una batalla sin arrastrar: la tecla elige carta y un clic la pone; «Atrás» pregunta, y el combate se para mientras', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const leo = await srv.registerUser(), page = await entra(t, srv, leo, { saltado: true }); if (!page) return;
  const f = dentro(page); await page.waitForTimeout(500); await va(f, 'battle', { modeId: 'classic', arenaId: 'reino_aprendices', difficulty: 'easy' });
  await f.waitForFunction(() => window.__MR_BATTLE?.engine.state.time > 0.3, null, { timeout: 30_000 });
  const sitio = await f.evaluate(() => window.__MR_BATTLE.renderer.fieldToScreen(3.5, 21)), marco = await page.locator('.royale__marco').boundingBox();
  await page.keyboard.press('1'); await page.waitForTimeout(150); await page.mouse.click(marco.x + sitio.x, marco.y + sitio.y);
  await hasta(async () => (await f.locator('.mp-overlay').count()) || await f.evaluate(() => window.__MR_BATTLE.engine.state.units?.some?.((u) => u.side === 0) || window.__MR_BATTLE.engine.state.players[0].hand.length && window.__MR_BATTLE.engine.state.players[0].elixir < 5), 'la carta no sale');
  await page.goBack(); await page.waitForSelector('[role=alertdialog]'); assert.match(await page.locator('[role=alertdialog]').innerText(), /¿Salir de la batalla\?/);
  const reloj = () => f.evaluate(() => window.__MR_BATTLE.engine.state.time), antes = await reloj(); await page.waitForTimeout(600); assert.equal(await reloj(), antes, 'parado');
  await page.locator('[role=alertdialog] button', { hasText: 'Seguir jugando' }).click(); await hasta(async () => (await reloj()) > antes, 'sigue');
  await f.evaluate(() => { const B = window.__MR_BATTLE; for (let i = 0; i < 60_000 && !B.engine.state.ended; i++) B.engine.step(1 / 30); });
  await f.waitForFunction(() => window.__MR.router.current === 'results', null, { timeout: 30_000 }); await hasta(() => guardada(srv, leo)?.battleHistory?.length === 1, 'la batalla, a la cuenta');
  assert.deepEqual([page.quejas, page.fallos], [[], []]);
});

test('«Desafíos del día»: «¡Jugar!» abre cada clase de desafío, como en el original: los de cuentas, su ventana encima; los demás, su pantalla', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const page = await entra(t, srv, await srv.registerUser(), { saltado: true }); if (!page) return;
  const f = dentro(page); await page.waitForTimeout(500);
  for (const [id, donde] of [['dc_table_7', 'daily'], ['dc_weak_10', 'daily'], ['dc_challenge_stars', 'mathChallenge'], ['dc_train_4', 'training'], ['dc_battle_win', 'battle'], ['dc_boss_reino_aprendices', 'battle']]) {
    await f.evaluate((x) => { document.querySelectorAll('.modal-close').forEach((b) => b.click()); window.__MR.store.update((s) => { s.profile.level = 30; s.daily = { ...s.daily, list: [x, 'dc_table_8', 'dc_table_9'], completed: [] }; }); return window.__MR.router.go('daily'); }, id);
    await f.locator(`[data-challenge-id="${id}"] button`, { hasText: '¡Jugar!' }).click();
    if (donde === 'daily') { await f.locator('.mp-overlay').waitFor(); await f.locator('.mp-overlay button[aria-label]').first().click(); await f.locator('.mp-overlay').waitFor({ state: 'detached' }); }
    await hasta(async () => await en(f) === donde, id);
  }
  assert.deepEqual(page.fallos, []);
});

test('dos alumnos en el mismo portátil: al salir se manda lo que quedaba, y quien entra empieza con lo suyo', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), leo = await srv.registerUser(), page = await entra(t, srv, ana, { saltado: true }); if (!page) return;
  await dentro(page).evaluate(() => window.__MR.store.update((s) => { s.stats.marca = 4321; })); await page.waitForTimeout(700);
  await page.evaluate(async () => { const { session } = await import('/js/core/session.js'); await session.logout(); }); await hasta(() => guardada(srv, ana)?.stats.marca === 4321, 'lo último de Ana');
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((k) => /royale/.test(k))), [], 'en el ordenador no queda nada suyo');
  await page.evaluate(([u, p]) => fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-trivigalaxia': '1' }, body: JSON.stringify({ username: u, password: p }) }).then((r) => r.status), [leo.username, leo.password ?? TEST_PASSWORD]);
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(leo.id);
  await page.goto(`${srv.url}/?otra#/torres`); const f = await juego(page), suyo = await f.evaluate(() => ({ n: window.__MR.store.get().profile.name, g: window.__MR.store.get().stats.marca, t: window.__MR.tutorial.isDone() }));
  assert.equal(suyo.n, leo.username); assert.notEqual(suyo.g, 4321); assert.equal(suyo.t, false);
});

test('el profe: su zona se abre sin PIN y llega a su clase; y con el juego apagado no se entra, pero la batalla en marcha acaba', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const profe = await srv.registerUser({ teacher: true }), ana = await srv.registerUser(); await addStudent(srv, await newClass(srv, { people: 0, teacher: profe }), null, ana);
  const suya = await entra(t, srv, profe); if (!suya) return;
  let f = dentro(suya); await va(f, 'teacher'); await f.locator('[role=tab], .tz-tab, button', { hasText: /Cofres/ }).first().click(); assert.match(await f.locator('#app').innerText(), /Zona del profesor/);
  await f.evaluate(() => window.__MR.store.update((s) => { s.settings.chestTimers = 'off'; })); await hasta(() => srv.db.prepare('SELECT ajustes FROM royale_clases').pluck().get()?.includes('"off"'), 'lo que pone el profe');

  const page = await entra(t, srv, ana, { saltado: true }); f = dentro(page); assert.equal(await f.evaluate(() => window.__MR.store.get().settings.chestTimers), 'off');
  await va(f, 'battle', { modeId: 'classic', arenaId: 'reino_aprendices', difficulty: 'easy' }); await f.waitForFunction(() => window.__MR_BATTLE?.engine.state.time > 0.2, null, { timeout: 30_000 });
  srv.services.control.update(null, { modes: { torres: false } }); await page.waitForTimeout(1500); assert.equal(await en(f), 'battle', 'la batalla en marcha sigue');
  await f.evaluate(() => { const B = window.__MR_BATTLE; for (let i = 0; i < 60_000 && !B.engine.state.ended; i++) B.engine.step(1 / 30); }); await f.waitForFunction(() => window.__MR.router.current === 'results', null, { timeout: 30_000 });
  await va(f, 'home'); await page.waitForSelector('.royale__marco', { state: 'detached' }); assert.match(page.url(), /#\/juegos$/);
  await page.goto(`${srv.url}/?otra#/torres`); await page.waitForTimeout(1500); assert.equal(await page.locator('.royale__marco').count(), 0);
  assert.deepEqual([...page.fallos, ...suya.fallos], []);
});

test('la tienda de la web lleva a la del juego y se vuelve; con el juego apagado no sale', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const eva = await srv.registerUser(), page = await entra(t, srv, eva, { saltado: true }); if (!page) return;
  const aTienda = async () => { await page.goto(`${srv.url}/?otra#/tienda`); await page.locator('[data-juego=torres]').click(); await page.locator('a', { hasText: 'Entrar en su tienda' }).click(); return juego(page); };
  let f = await aTienda(); await hasta(async () => await en(f) === 'shop', 'su tienda'); const volver = page.locator('[data-act=tienda]'); assert.ok(await volver.isVisible());
  await va(f, 'home'); await hasta(async () => !await volver.isVisible(), 'solo en la tienda'); await va(f, 'shop'); await volver.click();
  await page.locator('[data-juego=torres][aria-selected=true]').waitFor(); assert.match(page.url(), /#\/tienda\?juego=torres$/); assert.equal(await page.locator('.royale__marco').count(), 0);
  f = await aTienda(); await hasta(async () => await en(f) === 'shop', 'otra vez'); await page.goBack(); await page.locator('[data-juego=torres]').waitFor();      // y con el «Atrás» del navegador
  srv.services.control.update(null, { modes: { torres: false } }); await page.goto(`${srv.url}/?mas#/tienda?juego=torres`); await page.locator('[data-juego=trivia]').waitFor(); assert.equal(await page.locator('[data-juego=torres]').count(), 0);
  assert.deepEqual([page.quejas, page.fallos], [[], []]);
});

test('«Volver al mapa»: a la vista en todas sus pantallas en el portátil, sin tapar nada; en un combate y donde no cabe, no está', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser({ username: 'AnaVuelve' }), page = await entra(t, srv, ana, { saltado: true }); if (!page) return;
  const f = dentro(page), boton = page.locator('.royale__mapa[data-act=mapa]');
  for (const cual of ['home', 'shop', 'cards', 'chests', 'missions', 'play', 'settings', 'trophyRoad', 'events', 'profile']) {
    await va(f, cual); await hasta(async () => await en(f) === cual && await boton.isVisible(), `${cual}: no se ve por dónde volver`);
    const b = await boton.boundingBox();
    const tapa = await f.evaluate((r) => [...document.querySelectorAll('#app :is(button, a, input, h1, h2, p)')].filter((e) => { const x = e.getBoundingClientRect(); return x.width && x.height && x.left < r.x + r.width && x.right > r.x && x.top < r.y + r.height && x.bottom > r.y; }).map((e) => e.innerText.slice(0, 40)), b);
    assert.deepEqual(tapa, [], `${cual}: tapa algo`);
  }
  await page.evaluate(() => document.querySelector('.royale__marco').puente.escena('battle')); assert.equal(await boton.isVisible(), false, 'en un combate no está');
  await page.evaluate(() => document.querySelector('.royale__marco').puente.escena('results')); assert.equal(await boton.isVisible(), true, 'al acabar vuelve');
  await page.setViewportSize({ width: 390, height: 844 }); await va(f, 'home'); assert.equal(await boton.isVisible(), false); assert.ok(await f.locator('[data-nav=mapa]').isVisible(), 'en un móvil, el del inicio');
  await page.setViewportSize(PORTATIL); await va(f, 'shop'); await boton.click(); await page.waitForSelector('[data-id=torres]'); assert.match(page.url(), /#\/juegos/);
});
