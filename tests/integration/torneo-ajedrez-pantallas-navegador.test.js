// Torneo de ajedrez · LO QUE SE VE EN UN TORNEO DE VERDAD (docs/TORNEO-AJEDREZ.md §13): el aviso de salir no sobrevive a la partida, los mandos se leen en un
// móvil y los días caben en la pizarra. Servidor, mesas y torneo de verdad; Ana y el docente, con navegador; los demás, robots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as R from '../torneo-ajedrez-robot.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
let chromium = null;
for (const dir of [process.env.PLAYWRIGHT_DIR && path.join(process.env.PLAYWRIGHT_DIR, '/'), ROOT]) try { chromium ??= dir && createRequire(dir)('playwright').chromium; } catch { /* no está aquí */ }

test('el aviso de salir se cierra solo, los mandos caben en un móvil y los días en la pizarra', { skip: !chromium && 'sin Playwright', timeout: 120_000 }, async (t) => {
  const kit = await R.startTourServer({ fake: false, prizes: 'real', scale: 1, classics: 'real', timings: { pairsMs: { class: 300, friends: 300 }, tickMs: 50, stateMs: 20, lobbyStateMs: 20 } }); t.after(() => kit.close());
  const profe = await kit.teacher(), kids = await kit.people(10), group = kit.group(profe, kids), [ana, ...robots] = kids;
  const browser = await chromium.launch().catch(() => null); if (!browser) { t.skip('Playwright no tiene navegador'); return; } t.after(() => browser.close());
  const fallos = [], { id, code } = await R.createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true, title: '', groupId: group });
  const abre = async (who, ruta, width, height) => {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addCookies([...who.client.cookies].map(([name, value]) => ({ name, value, url: kit.url })));
    const page = await context.newPage(); page.on('pageerror', (e) => fallos.push(e.message)); await page.goto(`${kit.url}/#/ajedrez/torneo/${code}${ruta}`); return page;
  };
  for (const w of robots) await R.ok(w, R.C2S.join, { code });
  await kit.drop(ana);
  const page = await abre(ana, '', 1366, 657), mandos = await abre(profe, '/mandos', 390, 844);
  await R.untilTour(kit, id, (x) => x.people.size === 10, { timeout: 20_000 });
  await mandos.locator('.btn', { hasText: 'Empezar con 10' }).click({ timeout: 20_000 });
  const tour = await R.untilTour(kit, id, (x) => x.phase === 'round', { timeout: 20_000 });

  // con cinco tableros, de dos en dos y ninguno se sale
  await mandos.waitForFunction(() => document.querySelectorAll('.ta-mm > .ta-mini').length === 5, null, { timeout: 20_000 });
  const tableros = await mandos.evaluate(() => [...document.querySelectorAll('.ta-mm')].map((el) => { const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right), Math.round(el.querySelector('.ta-mini').getBoundingClientRect().width)]; }));
  assert.equal(new Set(tableros.map(([left]) => left)).size, 2, JSON.stringify(tableros));
  assert.ok(tableros.every(([left, right, ancho]) => left >= 0 && right <= 390 && ancho > 100), JSON.stringify(tableros));

  // Ana duda si salir; en esto, el docente pone el resultado
  const mesa = tour.tables.find((x) => [x.white, x.black].includes(ana.id));
  await page.locator('.aj-b.es-salir').click({ timeout: 20_000 });
  await page.locator('.modal', { hasText: '¿Salir de la partida?' }).waitFor();
  await R.ok(profe, R.C2S.board, { code });                                              // los mandos estaban en el navegador: los coge quien pregunta
  await R.ok(profe, R.C2S.table, { n: mesa.n, do: 'result', result: mesa.white === ana.id ? 'w' : 'b' });
  await page.locator('.modal').waitFor({ state: 'detached', timeout: 15_000 });
  await page.getByText('¡Has ganado!').first().waitFor({ timeout: 10_000 });
  assert.equal(await page.evaluate(() => /#\/ajedrez\/torneo\//.test(location.hash)), true, 'y sigue en el torneo');

  // «Los días del torneo», de uno a ocho: ninguno se sale de su caja ni pisa a otro
  await page.setViewportSize({ width: 1920, height: 1080 });
  const mal = await page.evaluate(async () => {
    const { Dias } = await import('/js/ui/torneo-ajedrez/piezas.js');
    for (const n of ['piezas', 'pizarra']) await new Promise((done) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = done; l.href = `/css/views/torneo-ajedrez-${n}.css`; document.head.append(l); });
    const out = [];
    for (let n = 1; n <= 8; n++) {
      const pizarra = document.createElement('div'); pizarra.className = 'tor-pizarra'; pizarra.style.cssText = 'position:fixed;inset:0';
      pizarra.innerHTML = '<div class="ta-entre__m tap-sola" style="width:1840px;height:800px"><section class="ta-meta tap-dias"><h2>Los días del torneo</h2></section></div>';
      const caja = pizarra.querySelector('section'); caja.append(Dias(Array.from({ length: n }, (_, i) => ({ que: i === n - 1 ? 'Gran Final' : 'Ronda 3 y semifinales', dia: 'miércoles', n: 20 + i, final: i === n - 1 })), { hechas: 1 }));
      document.body.append(pizarra); await new Promise(requestAnimationFrame);
      const b = caja.getBoundingClientRect(), dias = [...caja.querySelectorAll('li')], sitios = dias.map((d) => d.getBoundingClientRect());
      if (sitios.some((r) => r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom)) out.push(`${n}: fuera de la caja`);
      if (dias.some((d, i) => [...d.children].some((c) => c.getBoundingClientRect().right > sitios[i].right + 1 || c.getBoundingClientRect().left < sitios[i].left - 1))) out.push(`${n}: algo se sale de su día`);
      if (sitios.some((r, i) => sitios.some((s, j) => j > i && r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1))) out.push(`${n}: se pisan`);
      pizarra.remove();
    }
    return out;
  });
  assert.deepEqual(mal, []); assert.deepEqual(fallos, []); assert.deepEqual(kit.warnings, []);
});
