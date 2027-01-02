// Operation Royale en línea · el final de una batalla en dos navegadores de verdad (docs/ROYALE-EN-LINEA.md §10): lo que dice el servidor es lo que se ve y lo que queda en la cuenta.
import assert from 'node:assert/strict';
import test from 'node:test';
import { COPAS_PARA_LA_LIGA } from '../../shared/royale/linea.js';
import { newClass } from '../deberes-kit.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { hasta, servidorEnLinea } from '../royale-linea-kit.js';
import { MAZOS, conPartida, encargosDe, guardada } from '../royale-premios-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' };
/** El juego abierto, con su partida ya guardada y el tutorial hecho. → [página, su marco] */
async function entra(t, srv, quien) {
  const page = await abrir(t, srv, quien, 'robots.txt', PORTATIL);
  if (!page) return null;
  page.on('console', (m) => { if (m.type() === 'error') page.fallos.push(m.text()); else if (m.type() === 'warning') page.avisos.push(m.text()); }); page.avisos = [];
  await page.context().addInitScript(() => { window.__royalePruebas = true; });
  await page.goto(`${srv.url}/#/juegos`); await page.waitForSelector('[data-id=torres]');
  for (let n = 0; n < 60 && !await page.locator('.royale__marco').count(); n++) {
    await page.locator('#overlay-root button').last().click({ timeout: 200 }).catch(() => {});
    await page.locator('[data-id=torres] :is(a, button)').first().click({ timeout: 300 }).catch(() => {});
  }
  await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 });
  const marco = page.frames().find((f) => f !== page.mainFrame() && !f.isDetached());
  await marco.evaluate(() => window.__MR.router.go('online'));
  return [page, marco];
}

test('acaba la batalla: cada pantalla enseña lo suyo, las copas y las monedas son las de su cuenta, y volver a abrir no las da otra vez', { ...OPTS, timeout: 115_000 }, async (t) => {
  const srv = await servidorEnLinea(t), { students } = await newClass(srv, { people: 2 });
  students.forEach((x, i) => conPartida(srv, x, (save) => { save.flags = { ...save.flags, tutorialDone: true, tutorial: { step: 'done', done: true, gifted: true } }; save.decks = { active: 0, list: [[...MAZOS[i]]] }; save.online = { roads: { classic: { trophies: 800, best: 800 } } }; save.onlineLeague = { unlocked: true, unlockedAt: 1, celebrated: true }; }));
  const dos = [await entra(t, srv, students[0]), await entra(t, srv, students[1])]; if (dos.includes(null)) return;
  const marcos = dos.map(([, marco]) => marco), antes = students.map((x) => srv.services.wallet.balance(x.id).coins);
  await Promise.all(marcos.map((marco) => marco.locator('button', { hasText: 'Buscar rival' }).first().click()));
  await Promise.all(marcos.map((marco) => marco.waitForFunction(() => window.__MR_BATTLE?.engine.state.tick > 640, null, { timeout: 60_000 })));
  await marcos[1].evaluate(() => window.__MR_BATTLE.driver.issue('surrender', {}));
  await Promise.all(marcos.map((marco) => marco.waitForFunction(() => window.__MR.router.current === 'results', null, { timeout: 25_000 })));
  const textos = await Promise.all(marcos.map((marco) => marco.locator('body').innerText())), copas = () => students.map((x) => guardada(srv, x).online.roads.classic.trophies);
  await hasta(() => students.every((x) => encargosDe(srv, x)[0]?.aplicado), 'que llegue a las cuentas');
  assert.ok(copas()[0] > 800 && copas()[1] < 800, `${copas()}`); assert.ok(srv.services.wallet.balance(students[0].id).coins > antes[0]);
  const ve = await Promise.all(marcos.map((marco) => marco.evaluate(() => ({ copas: window.__MR.onlineRoad.trophies('classic'), monedas: window.__MR.wallet.get().gold, corregido: window.__MR.store.corregido ?? 0 }))));
  ve.forEach((x, i) => assert.deepEqual(x, { copas: copas()[i], monedas: srv.services.wallet.balance(students[i].id).coins, corregido: 0 }));
  assert.ok(textos[0].includes(String(copas()[0])), textos[0].slice(0, 600)); assert.match(textos[1], /derrota/i);
  if (process.env.FOTOS) for (const [i, [page]] of dos.entries()) await page.screenshot({ path: `${process.env.FOTOS}/final-${i}.png` });
  const fijo = copas(); await dos[0][0].reload(); await dos[0][0].waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 40_000 }); await new Promise((bien) => { setTimeout(bien, 2500); });
  assert.deepEqual(copas(), fijo); assert.deepEqual(dos.map(([page]) => page.fallos), [[], []]);
});

test('la Liga: el candado dice lo que falta, se abre al ganar y los dos juegan por liga', { ...OPTS, timeout: 118_000 }, async (t) => {
  const srv = await servidorEnLinea(t), { students } = await newClass(srv, { people: 2 }), N = COPAS_PARA_LA_LIGA;
  // A Ana le falta una victoria. Leo ya había llegado con la cifra de antes: la tiene al abrir el juego
  students.forEach((x, i) => conPartida(srv, x, (save) => { save.flags = { ...save.flags, tutorialDone: true, tutorial: { step: 'done', done: true, gifted: true } }; save.decks = { active: 0, list: [[...MAZOS[i]]] }; save.online = { roads: { classic: { trophies: i ? N : N - 30, best: i ? N : N - 30 } } }; }));
  const dos = [await entra(t, srv, students[0]), await entra(t, srv, students[1])]; if (dos.includes(null)) return;
  const [[pagina, ana], [, leo]] = dos, foto = async (n) => { if (process.env.FOTOS) await pagina.screenshot({ path: `${process.env.FOTOS}/liga-${n}.png` }); };
  const celebra = async (marco) => { const v = marco.locator('.olg-cel-modal'); await v.waitFor({ timeout: 20_000 }); assert.match(await v.innerText(), new RegExp(`Has llegado a ${N} copas Online`)); await foto(marco === ana ? 'celebra' : 'celebra-leo'); await marco.locator('.olg-cel-go').click(); await v.waitFor({ state: 'detached' }); };
  await celebra(leo); await ana.evaluate(() => window.__MR.router.go('online'));
  await ana.locator('button', { hasText: 'Competitivo' }).first().click(); const candado = ana.locator('.olg-lock-modal'); await candado.waitFor();
  const dice = await candado.innerText(); assert.ok(dice.includes(`${N - 30} / ${N} copas Online`) && dice.includes('Te faltan 30 copas Online.') && !/5\.000/.test(dice), dice); await foto('candado');
  await ana.locator('.olg-lock-modal button', { hasText: 'Entendido' }).click(); await candado.waitFor({ state: 'detached' });
  await leo.locator('button', { hasText: 'Clásico' }).first().click();
  const juegan = async (boton) => {
    await Promise.all([ana, leo].map((marco) => marco.locator('button', { hasText: boton }).first().click()));
    await Promise.all([ana, leo].map((marco) => marco.waitForFunction(() => window.__MR_BATTLE?.engine.state.tick > 60 && !window.__MR_BATTLE.engine.state.ended, null, { timeout: 40_000 })));
    await leo.evaluate(() => window.__MR_BATTLE.driver.issue('surrender', {}));
    await Promise.all([ana, leo].map((marco) => marco.waitForFunction(() => window.__MR.router.current === 'results', null, { timeout: 25_000 })));
  };
  await juegan('Buscar rival'); await hasta(() => guardada(srv, students[0]).onlineLeague?.unlocked, 'que se abra en su cuenta'); await foto('final');
  for (const marco of [ana, leo]) await marco.evaluate(() => window.__MR.router.go('online'));
  await celebra(ana); await leo.locator('button', { hasText: 'Competitivo' }).first().click(); await foto('sala');
  await juegan('Buscar rival de liga'); await hasta(() => guardada(srv, students[0]).onlineLeague.season?.battles === 1, 'que cuente'); await foto('final-liga');
  assert.equal(guardada(srv, students[0]).onlineLeague.points, 30); assert.equal(guardada(srv, students[1]).onlineLeague.points, 0); assert.equal(guardada(srv, students[0]).online.roads.classic.best, N);
  assert.deepEqual(dos.map(([page]) => page.fallos), [[], []]);
});
