// Multiplica Birds a toda la pantalla en el móvil (docs/CLIENT.md §6.19), con toques de verdad en Chromium. Simulado: el iPhone es este mismo navegador sin pantalla completa
// y con `navigator.standalone`, y la muesca la pone el navegador. Lo que haga un aparato de verdad se mira en él.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OPTS, abrir } from '../navegador-kit.js';
import { startTestServer } from '../helpers.js';

const MOVIL = { width: 390, height: 844, hasTouch: true, isMobile: true, serviceWorkers: 'block' }, LARGA = { ...OPTS, timeout: 180_000 };
const IPHONE = (abiertaDesdeInicio) => { delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen; navigator.standalone = abiertaDesdeInicio; };
const ANDROID = () => { window.__tumba = []; screen.orientation.lock = async (como) => { window.__tumba.push(como, !!document.fullscreenElement); }; };
const hasta = async (fn, que, ms = 25_000) => { for (const fin = Date.now() + ms; Date.now() < fin;) { const x = await fn(); if (x) return x; await new Promise((r) => { setTimeout(r, 100); }); } return assert.fail(que); };

async function entra(t, srv, { aparato, con, opts } = {}) {
  const ana = await srv.registerUser(); srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(ana.id); await ana.client.post('/api/daily/claim');
  const page = await abrir(t, srv, ana, 'robots.txt', { ...MOVIL, ...opts }); if (!page) return null;
  await page.context().addInitScript(() => { window.__birdsPruebas = true; }); if (aparato) await page.context().addInitScript(aparato, con);
  await page.goto(`${srv.url}/#/birds`);
  const f = await (await page.waitForSelector('.birds__marco', { timeout: 30_000 })).contentFrame(); await escena(f, 'Menu');
  return { page, f, cdp: await page.context().newCDPSession(page), boton: page.locator('[data-act=pantalla]') };
}
const escena = (f, cual) => f.waitForFunction((e) => window.__MB?.state().scene === e, cual, { timeout: 60_000 });
const girada = (page) => page.evaluate(() => getComputedStyle(document.body).transform !== 'none');
/** Lo que mide el juego en la pantalla y si la barra lo pisa. */
async function mide(page, f) {
  const c = await f.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { ancho: r.width, alto: r.height }; });
  return { ...c, ...await page.evaluate(() => { const b = document.querySelector('.pc__barra').getBoundingClientRect(), m = document.querySelector('.birds__marco').getBoundingClientRect(); return { pisa: b.left < m.right - 1 && b.right > m.left + 1 && b.top < m.bottom - 1 && b.bottom > m.top + 1, sobra: document.documentElement.scrollHeight - innerHeight, marco: { x: m.left, y: m.top, r: m.right, b: m.bottom } }; }) };
}
/** De un punto del juego (1600×900) a dónde se ve en la pantalla. */
async function donde(page, f, { x, y }) {
  const c = await f.evaluate((p) => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left + p.x * r.width / 1600, y: r.top + p.y * r.height / 900 }; }, { x, y }), { marco } = await mide(page, f);
  return await girada(page) ? { x: marco.r - c.y, y: marco.y + c.x } : { x: marco.x + c.x, y: marco.y + c.y };
}
async function arrastra({ page, f, cdp }, ...puntos) {
  const pon = async (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [await donde(page, f, p)] : [] });
  await pon('touchStart', puntos[0]); for (const p of puntos.slice(1)) { await pon('touchMove', p); await page.waitForTimeout(60); } await page.waitForTimeout(80); await pon('touchEnd');
}
const letrero = (f, cual) => f.evaluate((quiero) => {
  for (const s of __MB.game.scene.getScenes(true).reverse()) { let sale; const mira = (o) => { if (!o.visible) return; if (o.list) o.list.forEach(mira); else if (o.text === quiero) { const m = o.getWorldTransformMatrix(); sale = { x: m.tx, y: m.ty }; } }; s.children.list.forEach(mira); if (sale) return sale; }
  return null;
}, cual);
const estado = (f) => f.evaluate(() => { const { gameState: g, question: q } = __MB.state(); return { g, bien: q && String(q.answer), listo: !!__MB.scene('Game').slingshot?.enabled }; });
/** Hasta tener un pájaro en la goma, contestando con el dedo. */
async function contesta(x) {
  const { page, f } = x; await hasta(async () => { const { g } = await estado(f); if (g === 'INTRO') await page.keyboard.press('Space'); return g === 'QUESTION'; }, 'no sale la cuenta'); await page.waitForTimeout(700);
  await arrastra(x, await hasta(async () => letrero(f, (await estado(f)).bien), 'no se ve la respuesta')); await hasta(async () => { const e = await estado(f); return e.g === 'AIM' && e.listo; }, 'tocar la respuesta no ha contestado');
}
const goma = (f) => f.evaluate(() => { const s = __MB.scene('Game'), { rest } = s.slingshot, v = s.cameras.main.worldView, z = s.cameras.main.zoom; return { x: (rest.x - v.x) * z, y: (rest.y - v.y) * z }; });

test('iPhone de pie: gira la página, el toque cae donde se ve y al tumbarlo se endereza', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const x = await entra(t, srv, { aparato: IPHONE, con: true }); if (!x) return; const { page, f, cdp, boton } = x;
  const muesca = (insets) => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets }); await muesca({ top: 59, bottom: 34, left: 0, right: 0 });
  await f.evaluate(() => __MB.gotoLevel(1, 0)); await escena(f, 'Game'); await page.waitForTimeout(500);
  const antes = await mide(page, f); assert.equal(antes.sobra, 0); assert.equal(antes.pisa, false);
  await boton.tap(); await page.waitForTimeout(700);      // a media partida
  const ya = await mide(page, f); assert.equal(await girada(page), true); assert.ok(ya.ancho > antes.ancho * 1.7, `de ${antes.ancho} a ${ya.ancho}`);
  assert.equal(ya.pisa, false); assert.ok(ya.marco.y >= 59 && ya.marco.b <= 844 - 34 + 0.5, 'ni bajo la muesca ni bajo la barra del iPhone'); assert.equal(ya.sobra, 0);

  await contesta(x);
  const g = await goma(f), tira = { x: g.x - 150, y: g.y + 70 };
  await f.evaluate(() => { const s = __MB.scene('Game').slingshot, pon = s.updatePull; s.updatePull = function (...a) { const r = pon.apply(this, a); window.__tira = { ...this.pull }; return r; }; });
  await arrastra(x, g, { x: g.x - 60, y: g.y + 30 }, tira); await hasta(async () => (await estado(f)).g !== 'AIM', 'soltar la goma no ha lanzado');
  const { x: px, y: py } = await f.evaluate(() => window.__tira); assert.ok(px < -40 && py > 15 && Math.abs(Math.atan2(py, -px) - Math.atan2(70, 150)) < 0.12, `se tira hacia donde va el dedo: ${px}, ${py}`);

  // las ventanas de la web giran con el juego y caben, y tocarlas no le llega al juego de debajo
  await f.evaluate(() => { const { game } = __MB, pon = game.input.onTouchStart; window.__llega = 0; game.input.onTouchStart = function (e) { window.__llega++; return pon.call(this, e); }; });
  await page.locator('.birds__mapa').tap(); const ventana = page.locator('.modal'); await ventana.waitFor(); await page.waitForTimeout(500);
  const v = await ventana.boundingBox(); assert.ok(v.x >= 0 && v.y >= 0 && v.x + v.width <= 390 && v.y + v.height <= 844); assert.equal(await girada(page), true);
  await page.getByRole('button', { name: 'Seguir jugando' }).tap(); await ventana.waitFor({ state: 'detached' });
  assert.equal(await f.evaluate(() => window.__llega), 0, 'lo que se toca fuera del juego no es para él');

  await page.setViewportSize({ width: 844, height: 390 }); await muesca({ top: 0, bottom: 21, left: 59, right: 59 }); await page.waitForTimeout(700);
  const tumbado = await mide(page, f); assert.equal(await girada(page), false); assert.equal(tumbado.pisa, false); assert.ok(tumbado.marco.b <= 369.5 && tumbado.ancho > 640); assert.equal(tumbado.sobra, 0);
  assert.equal(await boton.isVisible(), false, 'ya está lleno: no hay botón que no haga nada'); assert.equal(await page.locator('.birds__mapa').isVisible(), true);
  await page.setViewportSize({ width: 390, height: 844 }); await boton.tap(); await page.waitForTimeout(400); assert.equal(await girada(page), false);
  assert.equal(await page.locator('.pc__consejo').count(), 0, 'abierta desde la pantalla de inicio, no hay nada que enseñar'); assert.deepEqual(page.fallos, []);
});

test('iPhone en el navegador: enseña una sola vez a añadirla a la pantalla de inicio, sin tapar el juego', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const x = await entra(t, srv, { aparato: IPHONE, con: false, opts: { height: 664 } }); if (!x) return; const { page } = x;
  const aviso = page.locator('.pc__consejo'); await aviso.waitFor(); assert.match(await aviso.innerText(), /Compartir.*Añadir a pantalla de inicio/s);
  const a = await aviso.boundingBox(), c = await donde(page, x.f, { x: 0, y: 0 }); assert.ok(a.y + a.height <= c.y, 'no tapa el juego');
  await x.boton.tap(); await page.waitForTimeout(400); const g = await aviso.boundingBox(), jugar = await donde(page, x.f, { x: 800, y: 345 }); assert.ok(g.x >= jugar.x, 'agrandado, tapa el título y ningún botón'); await x.boton.tap();
  await aviso.getByRole('button').tap(); await aviso.waitFor({ state: 'detached' });
  await page.reload(); await escena(await (await page.waitForSelector('.birds__marco')).contentFrame(), 'Menu'); await page.waitForTimeout(800); assert.equal(await aviso.count(), 0);
});

test('donde se puede: pantalla completa de verdad y tumbada, y se sale con el botón, con atrás y al irse', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const x = await entra(t, srv, { aparato: ANDROID }); if (!x) return; const { page, f, boton } = x;
  const llena = () => page.evaluate(() => !!document.fullscreenElement), dice = (texto) => hasta(async () => (await boton.innerText()).replace(/\s+/g, ' ') === texto, `el botón no dice «${texto}»`);
  assert.equal(await page.locator('.pc__consejo').count(), 0);
  await boton.tap(); await dice('Hacer pequeño'); assert.equal(await llena(), true); assert.deepEqual(await page.evaluate(() => window.__tumba), ['landscape', true]);
  await boton.tap(); await dice('Pantalla completa'); await hasta(async () => !(await llena()), 'no ha salido');
  await boton.tap(); await dice('Hacer pequeño'); await page.evaluate(() => document.exitFullscreen()); await dice('Pantalla completa'); assert.equal(await girada(page), false); assert.equal(await f.evaluate(() => __MB.state().scene), 'Menu', 'el botón atrás solo quita la pantalla completa');
  await boton.tap(); await dice('Hacer pequeño'); await page.locator('.birds__mapa').tap(); await page.waitForSelector('.birds__marco', { state: 'detached' });
  await hasta(async () => !(await llena()) && !(await girada(page)), 'el mapa se ha quedado a pantalla completa');
  // iPad de antes de 16.4: no da una promesa, y la pantalla completa llega después
  await page.evaluate(() => { const { requestFullscreen: pide } = Element.prototype; window.__pide = pide; Element.prototype.requestFullscreen = function () { setTimeout(() => pide.call(this), 400); }; location.hash = '#/birds'; }); await page.waitForSelector('.birds__marco');
  await boton.tap(); await dice('Hacer pequeño'); assert.equal(await llena(), true); await boton.tap(); await hasta(async () => !(await llena()), 'no ha salido'); await page.locator('.birds__mapa').tap(); await page.waitForSelector('.birds__marco', { state: 'detached' });
  // el navegador dice que puede y luego no deja: se gira, como en el iPhone
  await page.evaluate(() => { Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('no')); location.hash = '#/birds'; }); await page.waitForSelector('.birds__marco'); await boton.tap(); await dice('Hacer pequeño'); assert.equal(await girada(page), true);
  // los premios, en la página girada: enteros
  await page.evaluate(() => { import('/js/ui/index.js').then((u) => u.showRewards({ levelUps: [{ level: 5, rewards: { coins: 50, chests: ['common'] } }] }, { before: { xp: 0, coins: 0, gems: 0 } })); });
  const r = page.locator('.rewards button').last(); await page.locator('.levelup').waitFor(); await page.waitForTimeout(1200);
  for (const b of [await r.boundingBox(), await page.locator('.levelup').boundingBox()]) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 390 && b.y + b.height <= 844, JSON.stringify(b));
  assert.deepEqual(page.fallos, []);
});

test('con ratón no cambia nada: ni barra ni botón', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const x = await entra(t, srv, { opts: { width: 1366, height: 657, hasTouch: false, isMobile: false } }); if (!x) return;
  assert.equal(await x.page.locator('.pc__barra').count(), 0); assert.equal(await x.boton.count(), 0);
  assert.deepEqual(await x.page.evaluate(() => { const m = document.querySelector('.birds__marco').getBoundingClientRect(); return [m.x, m.y, m.width, m.height]; }), [0, 0, 1366, 657]);
});

/* ---------- Operation Royale: lo mismo, sin girar. De pie ya llena la pantalla ---------- */
async function royale(t, aparato, con) {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(ana.id); await ana.client.post('/api/daily/claim');
  const page = await abrir(t, srv, ana, 'robots.txt', MOVIL); if (!page) return null;
  await page.context().addInitScript(() => { window.__royalePruebas = true; }); await page.context().addInitScript(aparato, con);
  const entra = async () => { await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 }); return (await page.$('.royale__marco')).contentFrame(); };
  await page.goto(`${srv.url}/#/torres`); let f = await entra();
  await f.evaluate(async () => { const M = window.__MR; M.tutorial.skip(); await new Promise((r) => { setTimeout(r, 500); }); document.querySelectorAll('#modal-layer > *').forEach((x) => x.remove()); await M.router.go('home'); M.store.saveNow?.(); });
  await f.evaluate(() => window.__MR.router.go('cards')); await hasta(() => srv.db.prepare('SELECT 1 FROM royale_saves').get(), 'no se ha guardado', 40_000);
  await page.reload(); f = await entra(); await f.evaluate(() => { document.querySelectorAll('#modal-layer > *').forEach((x) => x.remove()); });
  return { page, f, boton: page.locator('[data-act=pantalla]'), marco: () => page.locator('.royale__marco').boundingBox() };
}
test('Operation Royale: pantalla completa de verdad, sin tumbar ni girar; se pone una carta con el dedo y «Seguir» quita el aviso de rendirse', LARGA, async (t) => {
  const x = await royale(t, ANDROID); if (!x) return; const { page, f, boton } = x, llena = () => page.evaluate(() => !!document.fullscreenElement);
  await boton.tap(); await hasta(llena, 'no se pone'); await hasta(async () => (await boton.getAttribute('data-act')) && /Hacer pequeño/.test(await boton.textContent()), 'no dice cómo volver');
  assert.deepEqual([await page.evaluate(() => window.__tumba), await girada(page)], [[], false]); const m = await x.marco(), alto = await page.evaluate(() => [innerWidth, innerHeight]); assert.deepEqual([m.x, m.y, m.width, m.height], [0, 0, ...alto], 'todo el hueco');
  await f.evaluate(() => window.__MR.router.go('battle', { modeId: 'classic', arenaId: 'reino_aprendices', difficulty: 'easy' })); await f.waitForFunction(() => window.__MR_BATTLE?.engine.state.time > 2, null, { timeout: 30_000 });
  assert.equal(await boton.isVisible(), false, 'en el combate no tapa nada');
  const sitio = await f.evaluate(() => window.__MR_BATTLE.renderer.fieldToScreen(3.5, 21)), elixir = () => f.evaluate(() => window.__MR_BATTLE.engine.state.players[0].elixir);
  await hasta(async () => (await elixir()) >= 6, 'sin energía'); const cartas = f.locator('.bt-card:not(.bt-card-mini)'); await cartas.nth(await f.evaluate(() => { const { hand } = window.__MR_BATTLE.engine.state.players[0]; return Math.max(0, hand.findIndex((id) => !window.__MR.content.cardsById[id]?.mathGate)); })).tap(); await page.waitForTimeout(200); await page.touchscreen.tap(sitio.x, sitio.y);
  await hasta(async () => (await elixir()) < 5.5, 'la carta no sale'); assert.equal(await f.locator('.mp-overlay').count(), 0, 'sin cuenta: se ha elegido una carta que no la lleva');
  const reloj = () => f.evaluate(() => window.__MR_BATTLE.engine.state.time);
  await f.locator('.bt-flag-btn').tap(); const ventana = f.locator('#modal-layer .modal'); await ventana.waitFor(); await page.waitForTimeout(400); const antes = await reloj(); await page.waitForTimeout(500); assert.equal(await reloj(), antes, 'parado');
  await ventana.locator('button', { hasText: /seguir|cancelar|no/i }).first().tap(); await ventana.waitFor({ state: 'detached' }); await hasta(async () => (await reloj()) > antes, 'el combate no sigue');
  await f.evaluate(() => window.__MR.router.go('home')); await boton.tap(); await hasta(async () => !(await llena()), 'no ha salido'); assert.deepEqual(page.fallos, []);
});
test('Operation Royale en el iPhone: llena el hueco, sin botón que no haga nada, y el consejo sale una vez', LARGA, async (t) => {
  const x = await royale(t, IPHONE, false); if (!x) return; const { page } = x;
  assert.equal(await x.boton.isVisible(), false); const aviso = page.locator('.pc__consejo'); await aviso.waitFor(); assert.match(await aviso.innerText(), /Añadir a pantalla de inicio/); await aviso.getByRole('button').tap(); await aviso.waitFor({ state: 'detached' });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34, left: 0, right: 0 } }); await page.waitForTimeout(400);
  const m = await x.marco(); assert.ok(Math.abs(m.y - 59) < 1 && Math.abs(m.y + m.height - 810) < 1, JSON.stringify(m)); assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0); assert.deepEqual(page.fallos, []);
});
