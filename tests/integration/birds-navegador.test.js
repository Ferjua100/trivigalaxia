// Multiplica Birds en un navegador de verdad (docs/BIRDS.md): se entra desde el mapa, carga por partes, la partida va a la cuenta y nada estorba.
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { FIJO, TOPES } from '../../shared/birds/contrato.js';
import { OPTS, abrir as abre } from '../navegador-kit.js';
import { startTestServer } from '../helpers.js';
import { privateRoom, startOnlineServer } from '../rt-kit.js';
import { W2, manda } from '../birds-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' };
/** Con los ganchos del juego en window.__MB, que publicado no existen: los pide la página antes de abrirse (views/birds.js). */
async function abrir(t, srv, who, ruta, opts) {
  const page = await abre(t, srv, who, 'robots.txt', opts); if (!page) return null;
  await page.context().addInitScript(() => { window.__birdsPruebas = true; });
  await page.goto(`${srv.url}/${ruta}`);
  return page;
}
/** El marco del juego, ya en esa pantalla suya. */
async function juego(page, escena = 'Menu') {
  await page.waitForSelector('.birds__marco', { timeout: 30_000 });
  const f = await (await page.$('.birds__marco')).contentFrame();
  await f.waitForFunction((e) => window.__MB?.state().scene === e, escena, { timeout: 60_000 });
  return f;
}
const guardada = (srv, who) => { const x = srv.db.prepare('SELECT rev, save FROM birds_saves WHERE user_id = ?').get(who.id); return x && { rev: x.rev, ...JSON.parse(x.save) }; };
async function hasta(fn, que, ms = 25_000) { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await fn()) return; await new Promise((r) => { setTimeout(r, 100); }); } assert.fail(que); }
const marca = (f, n) => f.evaluate((c) => { __MB.SaveManager.update((s) => { s.achievements.counters.correct = c; }); }, n);
const quita = async (srv, who) => { srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.id); await who.client.post('/api/daily/claim'); };

test('desde el mapa: con la CSP de siempre, solo lo del menú al abrir, y lo ganado en un nivel va a la cuenta', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); await quita(srv, ana);
  const page = await abrir(t, srv, ana, '#/juegos', PORTATIL); if (!page) return;
  const pedido = [], quejas = [];
  page.on('request', (r) => pedido.push(r.url())); page.on('console', (m) => { if (/Content Security|Refused to/.test(m.text())) quejas.push(m.text()); });
  const mundo = page.locator('[data-game=birds], [data-id=birds]').first(); await mundo.waitFor(); assert.match(await mundo.innerText(), /Multiplica Birds/);
  await page.evaluate(() => { location.hash = '#/birds'; });
  const f = await juego(page); await page.waitForTimeout(800);
  assert.deepEqual(pedido.filter((u) => !u.startsWith(srv.url) && !/^(data|blob|about):/.test(u)), [], 'nada se pide fuera');
  const arte = () => pedido.filter((u) => u.includes(`${FIJO}arte/`)).map((u) => new URL(u).pathname), menu = arte(), kb = (l) => l.reduce((n, u) => n + statSync(fileURLToPath(new URL(`../../public${u}`, import.meta.url))).size, 0) / 1024;
  assert.ok(menu.length < 100 && kb(menu) < TOPES.menuKB, `al abrir: ${menu.length} imágenes, ${kb(menu).toFixed(0)} KB`);
  assert.ok(menu.filter((u) => /\/(enemy|boss|obj|skin4)_/.test(u)).length <= 1, 'ni enemigos ni objetos de los mundos: solo el del botón del menú');
  assert.equal(await f.evaluate(() => __MB.SaveManager.get().player.name), ana.user.username, 'se llama como en su cuenta');
  assert.equal(await page.locator('.birds__mapa').isVisible(), true);

  await f.evaluate(() => __MB.gotoLevel(1, 0)); await juego(page, 'Game'); await page.waitForTimeout(400);
  assert.equal(await page.locator('.birds__mapa').isVisible(), false, 'en un nivel no estorba');
  const nivel = arte().slice(menu.length); assert.ok(nivel.some((u) => /\/enemy_/.test(u))); assert.ok(kb(nivel) < TOPES.nivelKB, `el primer nivel: ${kb(nivel).toFixed(0)} KB`);
  await f.evaluate(() => { __MB.answerCorrect(); __MB.launch(40, 0.8); }); await page.waitForTimeout(500);
  await f.evaluate(() => __MB.killAll()); await juego(page, 'Victory');
  await hasta(() => guardada(srv, ana)?.progress.levels['1-1']?.done, 'el nivel no ha llegado a la cuenta');
  assert.equal(guardada(srv, ana).player, undefined, 'y el dinero del juego, no');
  await page.reload(); const g = await juego(page);
  assert.equal(await g.evaluate(() => __MB.SaveManager.get().progress.levels['1-1'].done), true, 'al volver está');
  await hasta(() => page.evaluate(() => !Object.keys(localStorage).some((k) => /birds/i.test(k))), 'en el ordenador no queda nada');
  assert.deepEqual(quejas, []); assert.deepEqual(page.fallos, []);
});

test('en mitad de un nivel: salir pregunta, una ventana delante lo para, la invitación espera y el sonido general manda', OPTS, async (t) => {
  const srv = await startOnlineServer({ timings: { inviteTtlMs: 60_000 } }); t.after(() => srv.close());
  const ana = await srv.registerUser(), leo = await srv.player(); await quita(srv, ana);
  await leo.client.post('/api/friends/requests', { username: ana.username }); await ana.client.post(`/api/friends/requests/${(await ana.client.get('/api/friends')).body.incoming[0].id}/accept`);
  const page = await abrir(t, srv, ana, '#/juegos', PORTATIL); if (!page) return;
  await page.evaluate(() => { location.hash = '#/birds'; });
  const f = await juego(page); await f.evaluate(() => { const hacer = AudioContext.prototype.createGain; window.__canales = []; AudioContext.prototype.createGain = function () { const g = hacer.call(this); window.__canales.push(g); return g; }; });
  await f.evaluate(() => __MB.gotoLevel(1, 1)); await juego(page, 'Game'); await page.waitForTimeout(500);
  await privateRoom(leo); leo.ws.send({ t: 'invite_send', userId: ana.id }); await page.waitForTimeout(2500);
  assert.equal(await page.locator('.onglobal-invite, .modal').count(), 0, 'nada encima del nivel');

  await page.evaluate(() => { location.hash = '#/perfil'; }); await page.locator('.modal').waitFor();
  assert.match(await page.locator('.modal').innerText(), /¿Salir del nivel\?/); assert.equal(await f.evaluate(() => __MB.game.isPaused), true);
  const reloj = () => f.evaluate(() => __MB.scene('Game').time.now), antes = await reloj(); await page.waitForTimeout(500); assert.equal(await reloj(), antes, 'parado del todo');
  await page.getByRole('button', { name: 'Seguir jugando' }).click(); await page.waitForSelector('.modal', { state: 'detached' });
  await hasta(async () => (await reloj()) > antes, 'no ha seguido');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'birds__marco', 'el teclado vuelve al juego');

  // el sonido general de la web: apagado, no suena nada; encendido, el volumen de dentro
  const canales = () => f.evaluate(() => window.__canales.slice(0, 3).map((g) => g.gain.value));
  await f.locator('canvas').first().click({ position: { x: 600, y: 60 } }); await hasta(async () => (await canales()).some((v) => v > 0), 'no hay sonido');
  const pone = (si) => page.evaluate(async (v) => { const { settings } = await import('/js/core/settings.js'); settings.set('sfxOn', v); settings.set('musicOn', v); }, si);
  await pone(false); await hasta(async () => (await canales()).slice(1).every((v) => v < 0.01), 'apagado y suena'); await pone(true); await hasta(async () => (await canales()).slice(1).some((v) => v > 0.1), 'encendido y no suena');

  await page.evaluate(() => { location.hash = '#/perfil'; }); await page.getByRole('button', { name: 'Salir', exact: true }).click();
  await page.waitForSelector('.birds__marco', { state: 'detached' }); await page.locator('.onglobal-invite').first().waitFor({ timeout: 15_000 });
  assert.deepEqual(page.fallos, []);
});

test('cambio de alumno, sin red, y dos ordenadores', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), leo = await srv.registerUser(); for (const x of [ana, leo]) await quita(srv, x);
  const page = await abrir(t, srv, ana, '#/birds', PORTATIL); if (!page) return;
  const ctx = page.context(), pendiente = () => page.evaluate(() => JSON.parse(localStorage.getItem('tg:birds:pendiente')));
  let f = await juego(page); await marca(f, 111);
  // se va la red: se sigue jugando, se sale, y lo ganado espera aquí a que vuelva
  await ctx.setOffline(true); await marca(f, 222);
  await page.evaluate(() => { location.hash = '#/juegos'; }); await page.waitForSelector('.birds__marco', { state: 'detached' });
  await hasta(async () => (await pendiente())?.uid === ana.id, 'no ha quedado apuntado');
  await ctx.setOffline(false); await page.evaluate(() => { location.hash = '#/birds'; }); f = await juego(page);
  assert.equal(await f.evaluate(() => __MB.SaveManager.get().achievements.counters.correct), 222); assert.equal(guardada(srv, ana).achievements.counters.correct, 222); assert.equal(await pendiente(), null);

  // en casa ha jugado después: al guardar aquí, se para y lo dice. No se abre solo: al abrirse guarda, y los dos ordenadores se echarían por turnos
  const aqui = guardada(srv, ana), { rev, ...otra } = aqui; otra.achievements.counters.correct = 999;
  assert.equal((await manda(ana.client, otra, { rev, writer: W2 })).status, 200);
  await marca(f, 300); await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.locator('.birds__aviso', { hasText: 'Has seguido en otro ordenador' }).waitFor({ timeout: 30_000 }); assert.equal(await page.locator('.birds__marco').count(), 0);
  await page.waitForTimeout(1500); assert.equal(guardada(srv, ana).rev, rev + 1, 'y este ya no guarda nada');
  await page.getByRole('button', { name: 'Jugar aquí' }).click(); f = await juego(page);
  assert.equal(await f.evaluate(() => __MB.SaveManager.get().achievements.counters.correct), 999); assert.equal(guardada(srv, ana).achievements.counters.correct, 999, 'no se ha pisado');

  // cierra la sesión con algo por mandar: llega, y en el ordenador no queda nada; el siguiente empieza de cero
  await marca(f, 1234); await page.evaluate(async () => { const { session } = await import('/js/core/session.js'); await session.logout(); });
  assert.equal(guardada(srv, ana).achievements.counters.correct, 1234); assert.equal(await pendiente(), null);
  await page.evaluate((uid) => localStorage.setItem('tg:birds:pendiente', JSON.stringify({ uid, rev: 0, writer: '00000000000000ff', seq: 1, texto: '{}' })), ana.id);      // como si se hubiera cerrado de golpe
  await ctx.addCookies([...leo.client.cookies].map(([name, value]) => ({ name, value, url: srv.url }))); await page.goto('about:blank'); await page.goto(`${srv.url}/#/birds`); f = await juego(page);
  assert.deepEqual(await f.evaluate(() => { const { player, achievements } = __MB.SaveManager.get(); return [player.name, achievements.counters.correct ?? 0]; }), [leo.user.username, 0]); assert.equal(await pendiente(), null);
  assert.equal(guardada(srv, ana).achievements.counters.correct, 1234);

  // con el juego de Leo abierto, en otra pestaña entra Ana: lo de Leo no le cae encima
  await marca(f, 7); await ctx.addCookies([...ana.client.cookies].map(([name, value]) => ({ name, value, url: srv.url })));
  await page.waitForSelector('.birds__marco', { state: 'detached', timeout: 30_000 }); assert.equal(guardada(srv, ana).achievements.counters.correct, 1234);
  assert.deepEqual(page.fallos, []);
});

test('el profe lo apaga: el nivel en marcha termina y después se sale; una imagen que no llega no rompe nada', OPTS, async (t) => {
  const srv = await startOnlineServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); await quita(srv, ana);
  const page = await abrir(t, srv, ana, '#/juegos', PORTATIL); if (!page) return;
  await page.route('**/arte/enemy_basic.webp*', (r) => r.abort());
  await page.evaluate(() => { location.hash = '#/birds'; });
  const f = await juego(page); await f.evaluate(() => __MB.gotoLevel(1, 0)); await juego(page, 'Game');
  assert.equal(await f.evaluate(() => { const t = __MB.game.textures.get('enemy_basic').source[0]; return !t.isGLTexture && t.image.width > 0; }), true, 'con el dibujo de respaldo del propio juego');
  srv.services.control.update(null, { modes: { birds: false } }); await page.waitForTimeout(1200);
  assert.equal(await page.locator('.birds__marco').count(), 1, 'el nivel sigue');
  await f.evaluate(() => { __MB.answerCorrect(); __MB.launch(40, 0.8); }); await page.waitForTimeout(400); await f.evaluate(() => __MB.killAll()); await juego(page, 'Victory'); await page.waitForTimeout(500);
  assert.equal(await page.locator('.birds__marco').count(), 1, 'y se ve cómo ha quedado');
  await f.evaluate(() => { __MB.goto('WorldMap'); }); await page.waitForSelector('.birds__marco', { state: 'detached' });
  await page.locator('.toast', { hasText: 'Tu profe ha apagado Multiplica Birds' }).waitFor();
  await page.evaluate(() => { location.hash = '#/birds'; }); await page.waitForTimeout(800); assert.equal(await page.locator('.birds__marco').count(), 0);
  assert.equal(guardada(srv, ana).progress.levels['1-1'].done, true);
  assert.deepEqual(page.fallos, []);
});

test('la sesión caduca en mitad de un nivel: a la portada sin preguntas, y al volver a entrar está todo; con un servidor de antes se espera', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); await quita(srv, ana);
  const page = await abrir(t, srv, ana, '#/birds', PORTATIL); if (!page) return;
  let f = await juego(page); await f.evaluate(() => __MB.gotoLevel(1, 0)); await juego(page, 'Game');
  // el servidor vuelve a la versión anterior un rato: no conoce esa dirección
  let viejo = 0; await page.route('**/api/birds/save*', (r) => { viejo++; return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":{"code":"not_found"}}' }); });
  await marca(f, 41); await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; });
  await hasta(() => viejo > 0, 'no lo ha intentado'); await page.unroute('**/api/birds/save*');
  await hasta(() => guardada(srv, ana)?.achievements.counters.correct === 41, 'no lo ha vuelto a intentar');

  const suya = srv.db.prepare('SELECT * FROM sessions WHERE user_id = ?').get(ana.id); srv.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(ana.id);
  await marca(f, 42); await page.waitForSelector('.birds__marco', { state: 'detached', timeout: 30_000 });
  assert.equal(await page.locator('.modal').count(), 0, 'sin «¿Salir del nivel?»: ya no hay dónde quedarse'); await page.locator('.toast', { hasText: 'Tu sesión se ha cerrado' }).waitFor();
  srv.db.prepare(`INSERT INTO sessions (${Object.keys(suya)}) VALUES (${Object.keys(suya).map(() => '?')})`).run(...Object.values(suya));
  await page.context().addCookies([...ana.client.cookies].map(([name, value]) => ({ name, value, url: srv.url }))); await page.goto('about:blank'); await page.goto(`${srv.url}/#/birds`); f = await juego(page);
  assert.equal(await f.evaluate(() => __MB.SaveManager.get().achievements.counters.correct), 42); assert.equal(guardada(srv, ana).achievements.counters.correct, 42);
  assert.deepEqual(page.fallos, []);
});
