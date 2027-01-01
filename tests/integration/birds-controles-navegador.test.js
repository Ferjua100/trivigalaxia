// Multiplica Birds sin arrastrar (docs/BIRDS.md §6): dos clics y teclado, con la misma fuerza; la pista; y que todo quepa y se pinte a su tamaño.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OPTS, abrir as abre } from '../navegador-kit.js';
import { startTestServer } from '../helpers.js';

const QUIETO = { serviceWorkers: 'block' };
/** Con los ganchos del juego en window.__MB, que publicado no existen: los pide la página antes de abrirse (views/birds.js). */
async function abrir(t, srv, who, ruta, opts) {
  const page = await abre(t, srv, who, 'robots.txt', opts); if (!page) return null;
  await page.context().addInitScript(() => { window.__birdsPruebas = true; });
  await page.goto(`${srv.url}/${ruta}`);
  return page;
}
async function juego(page, escena = 'Menu') {
  await page.waitForSelector('.birds__marco', { timeout: 30_000 });
  const f = await (await page.$('.birds__marco')).contentFrame();
  await f.waitForFunction((e) => window.__MB?.state().scene === e, escena, { timeout: 60_000 });
  return f;
}
const en = (f, cual) => f.waitForFunction((e) => __MB.state().gameState === e, cual, { timeout: 45_000 });
const listo = (f) => f.waitForFunction(() => __MB.state().gameState === 'AIM' && __MB.scene('Game').slingshot.enabled, null, { timeout: 45_000 });
const goma = (f) => f.evaluate(() => { const t = __MB.scene('Game').slingshot; return { largo: Math.hypot(t.pull.x, t.pull.y), cogido: !!t.cogido, teclas: !!t.conTeclas, mira: t.mira }; });
const quita = async (srv, who) => { srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.id); await who.client.post('/api/daily/claim'); };
/** Entra en un nivel, se salta el paseo con el espacio y apunta los tiros que salgan. */
async function nivel(page, mundo, n) {
  let f = await juego(page, await (await (await page.$('.birds__marco')).contentFrame()).evaluate(() => __MB.state().scene));
  await f.evaluate(([w, i]) => { __MB.gotoLevel(w, i); }, [mundo, n]); await page.waitForTimeout(600); f = await juego(page, 'Game'); await page.waitForTimeout(500);
  await f.evaluate(() => { const g = __MB.scene('Game'); delete g.onLaunch; const { onLaunch } = g; window.tiros = []; g.onLaunch = function (b, vx, vy, de) { tiros.push([vx, vy, de.x, de.y].map((x) => +x.toFixed(3))); return onLaunch.call(g, b, vx, vy, de); }; });
  await page.keyboard.press('Space'); await en(f, 'QUESTION');
  return f;
}
async function responde(page, f, bien = true) {
  await en(f, 'QUESTION'); const i = await f.evaluate((si) => { const { options, answer } = __MB.state().question; return options.findIndex((o) => (o === answer) === si); }, bien);
  await page.keyboard.press(String(i + 1));
}

test('dos clics y arrastrar dan el mismo tiro; un clic para la pausa no lanza; con teclas, ángulo, fuerza, lanzar y poder', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); await quita(srv, ana);
  // pequeña, para que la máquina de las pruebas vaya fluida
  const [W, H] = [800, 450], K = W / 1600, page = await abrir(t, srv, ana, '#/birds', { ...QUIETO, width: W, height: H }); if (!page) return;
  await juego(page); let f = await nivel(page, 1, 0);
  const a = (x, y) => page.mouse.move(x * K, y * K, { steps: 4 }), clic = async () => { await page.mouse.down(); await page.mouse.up(); };
  const pistas = () => f.evaluate(() => Object.keys(__MB.SaveManager.get().web?.pistas ?? {}).sort().join());
  assert.equal(await pistas(), 'responder');

  // un fallo: la explicación también se pasa con el espacio
  await responde(page, f, false); await en(f, 'EXPLAIN'); await page.waitForTimeout(500); await page.keyboard.press('Space'); await f.waitForFunction(() => __MB.scene('Game').explanation?.btn.input?.enabled); await page.keyboard.press('Space');
  await responde(page, f); await listo(f); assert.equal(await pistas(), 'apuntar,responder');

  await a(262, 640); await clic(); assert.equal((await goma(f)).cogido, true, 'el primer clic lo coge');
  await clic(); assert.equal((await goma(f)).cogido, true, 'un doble clic no lo suelta');
  await a(160, 700); await page.waitForTimeout(300); assert.ok((await goma(f)).largo > 100, 'sigue al ratón sin apretar');
  const avisos = () => f.evaluate(() => __MB.scene('Game').children.list.filter((o) => o.visible && o.list?.some((t) => /Arrastra y suelta|Puedes responder/.test(t.text ?? ''))).length);
  await page.keyboard.press('Escape'); await en(f, 'PAUSED'); assert.deepEqual([(await goma(f)).cogido, (await goma(f)).largo], [false, 0], 'en la pausa se deja en la goma');
  await page.waitForTimeout(900); assert.equal(await avisos(), 0, 'la pista no tapa la pausa');
  await page.keyboard.down('Escape'); await page.keyboard.down('Escape'); await page.keyboard.up('Escape'); await listo(f); assert.equal(await f.evaluate(() => !!__MB.scene('Game').pauseRoot), false, 'el menú de la pausa se quita');
  // y con sus botones: el de la pausa se quedaba con una animación a medias que rompía «Continuar»
  await a(1530, 60); await page.waitForTimeout(200); await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up(); await en(f, 'PAUSED'); await page.waitForTimeout(600);
  await a(800, 340); await page.waitForTimeout(200); await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up(); await listo(f); assert.equal(await f.evaluate(() => !!__MB.scene('Game').pauseRoot), false, '«Continuar» quita el menú');
  await a(262, 640); await clic(); await a(160, 700); await page.waitForTimeout(600); await clic(); await en(f, 'FLIGHT');
  await responde(page, f); await listo(f); await a(262, 640); await page.mouse.down(); await a(160, 700); await page.waitForTimeout(450); await page.mouse.up(); await en(f, 'FLIGHT');
  const [uno, dos] = await f.evaluate(() => tiros); assert.deepEqual(uno, dos, 'la misma salida y la misma velocidad');

  // teclado, en un nivel con un pájaro que tiene poder
  f = await nivel(page, 1, 5); await f.evaluate(() => { __MB.scene('Game').waitingBirds[0].ability = 'none'; }); await responde(page, f); await listo(f);
  await page.keyboard.press('Space'); assert.deepEqual([(await goma(f)).teclas, await f.evaluate(() => tiros.length)], [true, 0], 'el primer espacio solo coge el pájaro');
  const { mira } = await goma(f); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
  const ahora = (await goma(f)).mira; assert.ok(Math.abs(ahora.angulo - mira.angulo - 2) < 0.01 && Math.abs(ahora.fuerza - mira.fuerza - 0.02) < 0.001, 'un toque, un paso');
  await page.keyboard.down('ArrowDown'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowDown'); const bajo = (await goma(f)).mira; assert.ok(bajo.angulo < ahora.angulo - 6, 'apretada, sigue');
  await f.evaluate(() => { const g = __MB.scene('Game'); window.poder = 0; g.slingshot.bird.ability = 'speed'; g.slingshot.bird.activateAbility = () => { window.poder++; return true; }; });
  await page.keyboard.down('Space'); for (let i = 0; i < 4; i++) { await page.waitForTimeout(40); await page.keyboard.down('Space'); } await page.keyboard.up('Space'); await en(f, 'FLIGHT');
  const [tiro] = await f.evaluate(() => tiros), esperado = await f.evaluate(({ angulo, fuerza }) => { const t = __MB.scene('Game').slingshot, r = angulo * Math.PI / 180, v = t.velocityFor({ x: -Math.cos(r) * fuerza * 140, y: Math.sin(r) * fuerza * 140 }); return [v.x, v.y]; }, bajo);
  assert.ok(Math.hypot(tiro[0] - esperado[0], tiro[1] - esperado[1]) < 0.01, 'sale como arrastrando hasta ahí');
  assert.equal(await f.evaluate(() => poder), 0, 'el espacio apretado que lanza no gasta el poder'); await page.keyboard.press('Space'); await page.waitForTimeout(150); assert.equal(await f.evaluate(() => poder), 1);
  assert.deepEqual(page.fallos, []);
});

test('en todos los tamaños cabe entero, el botón del mapa no tapa nada y se pintan solo los puntos que se ven', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); await quita(srv, ana);
  const page = await abrir(t, srv, ana, '#/birds', { ...QUIETO, width: 1366, height: 657 }); if (!page) return;
  const f = await juego(page); await page.waitForTimeout(500);
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [1536, 730], [1024, 768], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(900);
    const r = await f.evaluate(() => {
      const c = __MB.game.canvas, { x, y, right, bottom, width: w } = c.getBoundingClientRect(), k = w / 1600, m = parent.document.querySelector('.birds__mapa').getBoundingClientRect();
      const botones = __MB.scene('Menu').input._list.filter((o) => o.input?.enabled).map((o) => { const t = o.getWorldTransformMatrix(), h = o.input.hitArea; return { x: x + (t.tx - h.width / 2) * k, y: y + (t.ty - h.height / 2) * k, w: h.width * k, h: h.height * k }; });
      return { lienzo: [x, y, right, bottom], puntos: [c.width, c.height], k, gota: [__MB.game.scale.gameSize.width, __MB.game.scale.gameSize.height], mapa: m.x >= 0 && m.y >= 0 && m.bottom <= parent.innerHeight, tapados: botones.filter((b) => b.x < m.right && b.x + b.w > m.x && b.y < m.bottom && b.y + b.h > m.y).length, corto: Math.min(...botones.map((b) => Math.min(b.w, b.h))) };
    }), donde = `${width}×${height}`;
    assert.ok(r.lienzo[0] >= 0 && r.lienzo[1] >= 0 && r.lienzo[2] <= width + 0.5 && r.lienzo[3] <= height + 0.5, `${donde}: se corta`);
    assert.deepEqual([r.tapados, r.mapa], [0, true], `${donde}: el botón del mapa`); assert.deepEqual(r.gota, [1600, 900], 'el juego sigue midiendo lo suyo');
    assert.ok(Math.abs(r.puntos[0] - Math.max(640, 1600 * r.k)) <= 1, `${donde}: pinta ${r.puntos}`);
    if (width >= 1000) assert.ok(r.corto >= 32, `${donde}: un botón de ${r.corto.toFixed(0)}`);
  }
  // y el clic cae donde se ve
  await page.setViewportSize({ width: 1366, height: 657 }); await page.waitForTimeout(600);
  const [x, y] = await f.evaluate(() => { const m = __MB.scene('Menu').gearBtn.getWorldTransformMatrix(), c = __MB.game.canvas.getBoundingClientRect(), k = c.width / 1600; return [c.x + m.tx * k, c.y + m.ty * k]; });
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up(); await juego(page, 'Settings');
  assert.deepEqual(page.fallos, []);
});
