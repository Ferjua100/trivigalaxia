// Operation Royale, lo del profe, en un navegador de verdad a la medida del portátil del cole (docs/ROYALE.md §4): todo abierto, el tutorial cuando quiera, y «Empezar de cero» desde la ficha de su alumno.
// Con CAPTURAS=<carpeta>, deja las dos fotos.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addStudent, newClass } from '../deberes-kit.js';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { jugador } from '../royale-kit.js';

const LARGA = { ...OPTS, timeout: 110_000 }, CAPTURAS = process.env.CAPTURAS;
const foto = async (page, nombre) => { if (CAPTURAS) { await page.waitForTimeout(2500); await page.screenshot({ path: `${CAPTURAS}/${nombre}.jpg`, type: 'jpeg', quality: 92 }); } };
const listo = (srv) => srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true'))").run();
async function entra(t, srv, who) {
  await who.client.post('/api/daily/claim');
  const page = await abrir(t, srv, who, 'robots.txt', { width: 1366, height: 657, serviceWorkers: 'block', ...(CAPTURAS && { deviceScaleFactor: 2 }) }); if (!page) return null;
  await page.context().addInitScript(() => { window.__royalePruebas = true; }); await page.goto(`${srv.url}/#/torres`); return page;
}
async function juego(page) { await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 }); return page.frames().find((f) => f !== page.mainFrame() && !f.isDetached()); }
/** Todo lo que se lee en Ajustes, con la partida abierta. */
const ajustes = async (f) => { await f.evaluate(() => window.__MR.router.go('settings')); await f.waitForSelector('.set-tuto-btn'); return f.locator('#app').innerText(); };

test('el profe entra sin tutorial y con todo abierto; lo ve cuando quiere, vuelve a tenerlo todo, y no queda nada apuntado', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close()); const profe = await srv.registerUser({ teacher: true, username: 'ProfeEstrella' }); listo(srv);
  const page = await entra(t, srv, profe); if (!page) return; let f = await juego(page); const manda = []; page.on('request', (r) => { if (r.method() === 'PUT' && /royale/.test(r.url())) manda.push(r.url()); });
  await page.waitForTimeout(1500); assert.equal(await f.locator('.tuto-next').count(), 0); assert.equal(await f.locator('.modal').count(), 0, 'ni celebraciones de golpe');
  await foto(page, '6-profe');
  const cerrados = await f.evaluate(() => { const M = window.__MR, s = M.store.get(); return [M.content.cards.filter((c) => !s.cards[c.id]).length, M.content.arenas.filter((a) => !s.arenas.unlocked.includes(a.id)).length]; }); assert.deepEqual(cerrados, [0, 0]);
  await f.evaluate(() => window.__MR.router.go('play')); await page.waitForTimeout(400); assert.equal(await f.locator('#app').getByText('🔒').count(), 0, 'ningún modo con candado');
  await f.evaluate(() => window.__MR.router.go('arenaRace')); await f.waitForSelector('.pg-stage-btn'); assert.equal(await f.getByText('Supera la anterior').count(), 0, 'ni etapas');
  const puede = await f.evaluate(() => { const M = window.__MR, id = M.decks.getActive()[0]; return [!!M.cards.canUpgrade(id), M.towerTroops.canUpgrade().ok]; }); assert.deepEqual(puede, [true, true], 'las mejoras se pueden enseñar aunque en su cuenta tenga pocas monedas');
  await f.evaluate(() => window.__MR.router.go('towerTroops')); await page.waitForTimeout(900); assert.equal(await f.getByText('Siguiente').count(), 0, 'ni lecciones sueltas');
  assert.match(await ajustes(f), /Cuenta de profe: está todo abierto/); await f.evaluate(() => window.__MR.store.update((s) => { s.stats.marca = 1; })); await f.evaluate(() => window.__MR.store.saveNow());
  // el tutorial, desde el inicio; y al acabar, otra vez todo
  await f.evaluate(() => window.__MR.router.go('home')); await f.getByText('Ver el tutorial').click(); await f.waitForEvent?.('detached').catch(() => {}); await page.waitForFunction(() => { const M = document.querySelector('.royale__marco')?.contentWindow?.__MR; return M?.router?.current && !M.tutorial.isDone(); }, null, { timeout: 60_000 });
  f = await juego(page); await f.waitForSelector('.tuto-next'); assert.match(await f.locator('body').innerText(), /¡Bienvenido al reino!/);
  await f.locator('.tuto-skip').first().click(); await f.locator('.modal').last().locator('button', { hasText: 'Saltar' }).last().click();
  for (let i = 0; i < 40; i++) { if (await page.evaluate(() => (document.querySelector('.royale__marco')?.contentWindow?.__MR?.store?.get()?.trophies ?? 0) > 5000)) break; await page.evaluate(() => { const d = document.querySelector('.royale__marco')?.contentDocument; d?.querySelector('.modal-close, .modal .btn-primary, .modal button')?.click(); }); await page.waitForTimeout(500); }
  f = await juego(page); assert.ok(await f.evaluate(() => window.__MR.store.get().trophies) > 5000, 'vuelve a tenerlo todo abierto');
  await page.waitForTimeout(1000); assert.deepEqual(manda, []); assert.equal(srv.db.prepare('SELECT (SELECT COUNT(*) FROM royale_saves) + (SELECT COUNT(*) FROM royale_cuentas)').pluck().get(), 0); assert.deepEqual(page.fallos, []);
});

test('«Empezar de cero»: el alumno no lo tiene; su profe, en su ficha y con dos avisos; y al que está jugando se le dice y empieza de nuevo', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close()); const profe = await srv.registerUser({ teacher: true, username: 'ProfeEstrella' }), ana = await srv.registerUser({ username: 'LunaVeloz' }), suya = await newClass(srv, { people: 0, teacher: profe }); await addStudent(srv, suya, 'Luna', ana); listo(srv);
  const yo = await jugador(srv, ana); yo.hace('tutorial.finish', [{ gift: true }]); yo.save.stats.playTimeSec = 60; assert.equal((await yo.manda()).status, 200);
  const jugando = await entra(t, srv, ana); if (!jugando) return; let f = await juego(jugando); assert.doesNotMatch(await ajustes(f), /de cero|borrar/i); assert.equal(await f.evaluate(() => 'deCero' in window.__MR.ordenes), false);
  await f.evaluate(() => { window.__MR.store.update((s) => { s.stats.playTimeSec = 9999; }); }); const tenia = srv.services.wallet.balance(ana.id).coins;      // y algo sin mandar todavía

  const page = await entra(t, srv, profe); await page.goto(`${srv.url}/?otra#/mis-clases/${suya.group.id}/alumno/${ana.id}?ver=juego&alumno=${ana.id}`); const boton = page.locator('[data-act=royale-cero]'); await boton.waitFor(); await boton.scrollIntoViewIfNeeded(); await foto(page, '7-empezar-de-cero');
  const aviso = page.locator('[role=alertdialog]'), guardada = () => JSON.parse(srv.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck().get(ana.id)).flags?.tutorialDone ?? false;
  await boton.click(); assert.match(await aviso.innerText(), /¿Poner a cero la partida de Luna\?[\s\S]*Conserva sus monedas/); await aviso.locator('button', { hasText: 'Seguir' }).click();
  await aviso.getByText('¿Seguro del todo?').waitFor(); await aviso.locator('button', { hasText: 'Cancelar' }).click(); await page.waitForTimeout(400); assert.equal(guardada(), true, 'con un solo sí, no');
  await boton.click(); await aviso.locator('button', { hasText: 'Seguir' }).click(); await aviso.locator('button', { hasText: 'Sí, borrar su partida' }).click(); await page.getByText('La partida de Luna está a cero.').waitFor();

  await jugando.getByText('¡Empiezas de nuevo!').waitFor({ timeout: 10_000 }); assert.equal(await jugando.locator('.royale__marco').count(), 0); await jugando.waitForTimeout(800); assert.equal(guardada(), false, 'lo que tenía sin mandar no la resucita');
  await jugando.locator('[data-act=otra-vez]').click(); f = await juego(jugando); await f.waitForSelector('.tuto-next'); assert.ok(await f.evaluate(() => window.__MR.store.get().stats.playTimeSec) < 60); assert.equal(srv.services.wallet.balance(ana.id).coins, tenia);
  // acaba el tutorial otra vez: no le promete las monedas que ya cobró
  while (await f.locator('.tuto-next, .tuto-start').count()) { await f.locator('.tuto-next, .tuto-start').first().click(); await jugando.waitForTimeout(400); }
  await f.evaluate(() => window.__MR.tutorial.setStep('tour')); for (let i = 0; i < 40 && !await f.locator('.tut-final-ok').count(); i++) { await f.locator('.coach-layer.show .coach-next').click({ timeout: 500 }).catch(() => {}); await jugando.waitForTimeout(250); }
  assert.match(await f.locator('.tut-final').innerText(), /¡Tutorial completado!/); assert.doesNotMatch(await f.locator('.tut-final').innerText(), /regalo|\d/); assert.equal(srv.services.wallet.balance(ana.id).coins, tenia);
  assert.deepEqual([jugando.fallos, page.fallos], [[], []]);
});
