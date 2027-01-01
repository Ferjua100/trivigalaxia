// Multiplica Birds de punta a punta, como lo hace un alumno (docs/BIRDS.md §8): del mapa al primer nivel jugado con teclas de verdad, el cofre, la tienda, vestirse, el álbum, un logro y una misión.
// Los ganchos window.__MB solo se usan para saber qué hay en pantalla; en la primera prueba, ni para ganar ni para contestar.
import assert from 'node:assert/strict';
import test from 'node:test';
import { OPTS, abrir } from '../navegador-kit.js';
import { startTestServer } from '../helpers.js';
import { campana, superados } from '../birds-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' }, MOVIL = { width: 844, height: 390, serviceWorkers: 'block', hasTouch: true, isMobile: true };
const marco = async (page) => (await page.waitForSelector('.birds__marco', { timeout: 30_000 })).contentFrame();
async function escena(page, cual) { const f = await marco(page); await f.waitForFunction((e) => window.__MB?.state().scene === e, cual, { timeout: 60_000 }); return f; }
async function hasta(fn, que, ms = 25_000) { for (const fin = Date.now() + ms; Date.now() < fin;) { const x = await fn(); if (x) return x; await new Promise((r) => { setTimeout(r, 150); }); } return assert.fail(que); }
/** Toca un letrero del juego donde se ve, con el ratón. */
async function toca(page, letrero) {
  const f = await marco(page);
  const p = await hasta(() => f.evaluate((quiero) => {
    const sale = [], c = document.querySelector('canvas').getBoundingClientRect();
    for (const s of __MB.game.scene.getScenes(true)) {
      const mira = (o, fx, fy) => {
        if (!o.visible) return;
        if (o.list) { for (const x of o.list) mira(x, fx, fy); return; }
        if (o.text === quiero) { const m = o.getWorldTransformMatrix(), { scrollX, scrollY } = s.cameras.main; sale.push({ x: c.left + (m.tx - scrollX * fx) * c.width / 1600, y: c.top + (m.ty - scrollY * fy) * c.height / 900 }); }
      };
      for (const o of s.children.list) mira(o, o.scrollFactorX ?? 1, o.scrollFactorY ?? 1);
    }
    return sale.at(-1);
  }, letrero), `no se ve «${letrero}»`);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); await page.mouse.click(p.x, p.y);
}
const estado = (f) => f.evaluate(() => { const { scene, gameState: g, question: q } = __MB.state(); return { scene, g, pulsa: q && 1 + q.options.indexOf(q.answer), listo: !!__MB.scene('Game')?.slingshot?.enabled }; });
/** Cuántas flechas hacia arriba pide el tiro, mirando la línea de puntos del propio juego: que pase por un enemigo de los que quedan. */
const flechas = (f) => f.evaluate(() => {
  const t = __MB.scene('Game').slingshot, { angulo, fuerza } = t.mira, mejor = { lejos: Infinity, sube: 0 }, tirante = Math.hypot(t.pull.x, t.pull.y);
  for (let a = 5; a <= 70; a++) {
    const r = a * Math.PI / 180, pull = { x: -Math.cos(r) * tirante, y: Math.sin(r) * tirante }, v = t.velocityFor(pull), puntos = t.predict(v.x, v.y, t.rest.x + pull.x, t.rest.y + pull.y);
    for (const e of __MB.state().enemies) for (const p of puntos) { const lejos = Math.hypot(p.x - e.x, p.y - e.y); if (lejos < mejor.lejos - 2) Object.assign(mejor, { lejos, sube: Math.round(a - angulo) }); }
  }
  return { ...mejor, fuerza };
});
/** Lo que tarda un niño en leer la cuenta y contestar. Contestando en 1 o 2 s, el 1-1 se gana en unos 14 s, y a veces no paga: el mínimo son 10 s y 5 más por cuenta (docs/BIRDS.md §6). */
const PIENSA_MS = 6000;
/** Juega con el teclado: contesta bien, apunta con las flechas y tira con el espacio. Devuelve la pantalla en la que acaba. */
async function juega(page) {
  const f = await marco(page);
  for (const fin = Date.now() + 80_000; Date.now() < fin;) {
    const { scene, g, pulsa, listo } = await estado(f);
    if (scene === 'Victory' || scene === 'Defeat') return scene;
    if (g === 'INTRO') await page.keyboard.press('Space');
    else if (g === 'QUESTION' && pulsa) { await page.waitForTimeout(PIENSA_MS); await page.keyboard.press(String(pulsa)); await page.waitForTimeout(600); }
    else if (g === 'AIM' && listo) {
      await page.keyboard.press('Space'); for (let k = 0; k < 10; k++) await page.keyboard.press('ArrowRight');      // cogerlo, y con más fuerza
      const { sube } = await flechas(f); for (let k = 0; k < Math.abs(sube); k++) await page.keyboard.press(sube > 0 ? 'ArrowUp' : 'ArrowDown');
      await page.keyboard.press('Space'); await page.waitForTimeout(500);
    }
    await page.waitForTimeout(200);
  }
  return 'sin acabar';
}
async function entra(t, srv, who, ruta, opts) {
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.id); await who.client.post('/api/daily/claim');
  const page = await abrir(t, srv, who, 'robots.txt', opts); if (!page) return null;
  await page.context().addInitScript(() => { window.__birdsPruebas = true; });
  await page.goto(`${srv.url}/${ruta}`);
  for (let n = 0; n < 15; n++) { const b = page.locator('#overlay-root button').last(); if (await b.isVisible().catch(() => false)) await b.click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(100); }      // el aviso del día nuevo
  return page;
}
/** Los premios de la web que salgan por medio, uno a uno (y el aviso del día nuevo, si espera). Devuelve lo que decían. */
async function premios(page, ms = 6000) {
  let dicho = '';
  for (const fin = Date.now() + ms; Date.now() < fin;) { const r = page.locator('.rewards'); if (await r.count()) { dicho += ` ${await r.innerText().catch(() => '')}`; await r.locator('button').last().click({ timeout: 800 }).catch(() => {}); } else await page.getByRole('button', { name: '¡A jugar!' }).click({ timeout: 300 }).catch(() => {}); await page.waitForTimeout(250); }
  return dicho;
}
const cuenta = async (who) => (await who.client.get('/api/birds/cuenta')).body.cuenta;
const irA = async (page, hash, espera) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(espera); };

test('un día de un alumno: nivel 1-1 con el teclado, cofre, tienda, vestirse, álbum, logro y misión', { ...OPTS, timeout: 300_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), page = await entra(t, srv, ana, '#/juegos', PORTATIL); if (!page) return;
  const monedas = () => srv.db.prepare('SELECT coins FROM users WHERE id = ?').get(ana.id).coins, antes = monedas();
  await page.locator('[data-id=birds] a, [data-id=birds] button').first().click();
  await escena(page, 'Menu'); await page.waitForTimeout(1200);
  await toca(page, 'JUGAR'); await escena(page, 'WorldMap'); await page.waitForTimeout(1200);
  await toca(page, 'Bosque de las Tablas'); await escena(page, 'LevelSelect'); await page.waitForTimeout(800);
  await toca(page, 'JUGAR'); await escena(page, 'Game');
  // la física no sale clavada en cada máquina: si se acaban los pájaros, se repite, como haría cualquiera
  let fin = ''; for (let n = 0; n < 4 && (fin = await juega(page)) === 'Defeat'; n++) { await page.waitForTimeout(1200); await toca(page, 'Reintentar'); await escena(page, 'Game'); }
  assert.equal(fin, 'Victory');
  const { pago, nivel } = await hasta(() => srv.db.prepare('SELECT nivel, pago FROM birds_runs WHERE user_id = ? AND pago IS NOT NULL ORDER BY closed_at DESC').get(ana.id), 'no se ha pagado'), p = JSON.parse(pago);
  assert.deepEqual([nivel, p.vale], ['1-1', true], 'jugando a su ritmo, el tiempo mínimo se cumple'); assert.ok(p.monedas >= 7);
  await hasta(async () => (await cuenta(ana)).dichos.enemigos === 1, 'el enemigo nuevo no ha llegado');
  const tras = monedas(); assert.ok(tras >= antes + p.monedas);

  // el Gran cofre de bienvenida, en su pantalla: trae algo que se puede poner ya
  await page.evaluate(() => { location.hash = '#/juegos'; }); await page.waitForSelector('.birds__marco', { state: 'detached' });
  const visto = await premios(page); assert.match(visto, /Buen vuelo/i, 'el logro del primer nivel se celebra al salir');
  assert.match(await page.locator('.mj-pie, nav, main, #app').first().innerText(), new RegExp(String(monedas())), 'el mapa dice las monedas de la cuenta');
  await page.evaluate(() => { location.hash = '#/birds?abrir=cofres'; }); await escena(page, 'ChestOpen'); await page.waitForTimeout(1000);
  await toca(page, 'Abrir'); await hasta(async () => (await cuenta(ana)).adornos.length === 1, 'el cofre no se ha abierto');
  await toca(page, 'Ponérmelo'); let f = await escena(page, 'Wardrobe'); await page.waitForTimeout(1200); await toca(page, 'Poner');
  const puesto = () => f.evaluate(() => Object.values(__MB.SaveManager.get().cosmetics.equipped.red ?? {}).filter(Boolean)), [suyo] = (await cuenta(ana)).adornos;
  await hasta(async () => (await puesto()).includes(suyo), 'no se lo ha puesto');

  // la tienda: las mismas monedas, se compra uno y se pone
  srv.db.prepare('UPDATE users SET coins = 300 WHERE id = ?').run(ana.id);
  const quiere = suyo === 'acc_sunglasses' ? 'hat_santa' : 'acc_sunglasses';
  await page.goto('about:blank'); await page.goto(`${srv.url}/#/tienda?juego=birds&articulo=${quiere}`);
  await page.locator('.tienda-detail__buy').click(); await page.waitForSelector('.tienda-confirm__ok'); await page.waitForTimeout(450); await page.locator('.tienda-confirm__ok').click();
  await page.locator('.tb-nuevo .btn', { hasText: 'Vestir en el juego' }).click(); await premios(page, 3000);
  f = await escena(page, 'Wardrobe'); await page.waitForTimeout(1200); await toca(page, 'Poner'); await hasta(async () => (await puesto()).includes(quiere), 'el comprado no se lo ha puesto');

  // álbum, misiones, logros, perfil y colección dicen lo mismo
  await page.goto('about:blank'); await page.goto(`${srv.url}/#/birds?abrir=album`); await escena(page, 'Album');
  await irA(page, '#/misiones', '.mis-play'); await premios(page, 1500);
  const { daily, weekly } = (await ana.client.get('/api/missions')).body, birds = [...daily.missions, ...weekly.missions].filter((m) => /birds/.test(m.id)); assert.ok(birds.some((m) => m.progress > 0), 'una misión ha avanzado');
  assert.match(await page.locator('#app').innerText(), /en Multiplica Birds/);
  await irA(page, '#/logros', '.view'); await hasta(async () => /Buen vuelo/.test(await page.locator('#app').innerText()), 'el logro no está');
  await irA(page, '#/perfil', '.perfil-marks'); assert.match(await page.locator('.perfil-marks').innerText(), /Multiplica Birds/);
  await irA(page, '#/coleccion?juego=birds', '.cb-figura'); await hasta(async () => /2 de 167/.test(await page.locator('#app').innerText()), 'los dos adornos no están');
  assert.deepEqual(page.fallos, []);
});

test('ayudas y candado con cuentas dentro de un nivel: se gastan en la cuenta, y la partida vale', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(); superados(srv, ana.id, [...campana(3), ...campana(4).filter((id) => /^4-[1-8]$/.test(id))]); srv.db.prepare('UPDATE users SET coins = 500 WHERE id = ?').run(ana.id);
  for (const [i, ayuda] of ['pista', 'pajaro'].entries()) assert.equal((await ana.client.post('/api/birds/ayudas/comprar', { ayuda, clave: `000000000000000${i}` })).status, 200);
  const page = await entra(t, srv, ana, '#/birds', MOVIL); if (!page) return;
  let f = await escena(page, 'Menu'); await f.evaluate(() => __MB.gotoLevel(4, 8)); await page.waitForTimeout(600); f = await escena(page, 'Game'); await page.waitForTimeout(500); await page.keyboard.press('Space');
  await f.waitForFunction(() => __MB.state().gameState === 'QUESTION', null, { timeout: 30_000 }); await page.waitForTimeout(600);
  await hasta(async () => (await cuenta(ana)).ayudas.pajaro === 0, 'el pájaro extra se gasta al empezar');
  await toca(page, await f.evaluate(() => { const r = []; const m = (o) => { if (o.list) o.list.forEach(m); else if (/Pista/.test(o.text ?? '')) r.push(o.text); }; __MB.scene('Game').children.list.forEach(m); return r[0]; }));
  await hasta(async () => (await cuenta(ana)).ayudas.pista === 0, 'la pista se gasta al tocarla');
  await page.keyboard.press(String((await estado(f)).pulsa)); await f.waitForFunction(() => __MB.state().gameState === 'AIM', null, { timeout: 30_000 });
  // el candado: tres cuentas más, que no salen de un pájaro
  await f.evaluate(() => { __MB.scene('Game').systems.get('PickupsSystem').openLock('4-9:fragmento'); });
  for (let n = 0; n < 60 && await f.evaluate(() => !!__MB.scene('Game').systems.get('PickupsSystem').lockUi); n++) { await f.evaluate(() => { __MB.scene('Game').systems.get('PickupsSystem').lockUi?.answer(true); }); await page.waitForTimeout(300); }
  srv.advanceTime(90_000); await f.waitForFunction(() => __MB.state().gameState === 'AIM'); await f.evaluate(() => __MB.launch(40, 0.8)); await page.waitForTimeout(500); await f.evaluate(() => __MB.killAll()); await escena(page, 'Victory');
  const p = JSON.parse((await hasta(() => srv.db.prepare('SELECT pago FROM birds_runs WHERE user_id = ? AND pago IS NOT NULL').get(ana.id), 'no se ha cerrado')).pago);
  assert.deepEqual([p.vale, p.motivo ?? null, p.bien], [true, null, 1], 'paga la del pájaro; las del candado no tienen uno detrás');
  assert.equal(srv.db.prepare('SELECT SUM(correct) FROM calc_stats WHERE user_id = ?').pluck().get(ana.id), 3, 'el acierto del pájaro ya abre una de las tres del candado, y el profe ve también las otras dos');
  assert.deepEqual(page.fallos, []);
});
