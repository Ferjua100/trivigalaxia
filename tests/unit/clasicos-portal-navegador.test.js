// Las pantallas de Clásicos en un navegador de verdad, contra la página de muestra (public/dev/clasicos.html): en los cinco tamaños no se sale nada,
// los botones miden 44 y la letra 13; con letra grande tampoco. Y los cortes, los errores y lo apagado (docs/CLASICOS.md §7, §11 y §17.4).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPTS } from '../navegador-kit.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), SIZES = [[360, 640], [390, 844], [844, 390], [820, 1180], [1366, 768]];
const SCREENS = [['ver=menu&sigue=1', '.cla-amigos__lista li'], ['ver=crear&calculo=1', '.cla-tablas .es-on'], ['ver=rapida', '.cla-cola[data-estado=searching]'], ['ver=sala&ej=espera-calculo', '.cla-espera'],
  ['ver=sala&ej=espera-llena', '.cla-espera'], ['ver=sala&ej=final-calculo', '.cla-final'], ['ver=sala&ej=final-puntos', '.cla-final'], ['ver=mias', '.cla-reversos']];
let browser = null, web = null, url = '';
before(async () => {
  if (OPTS.skip) return;
  const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, '/') : ROOT)('playwright');
  browser = await chromium.launch().catch(() => null); if (!browser) return;
  const port = await new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
  web = spawn(process.execPath, ['tools/dev-static.mjs', String(port), '--strict-csp'], { cwd: ROOT, stdio: 'ignore' }); url = `http://localhost:${port}/dev/clasicos.html`;
  for (let n = 0; n < 60; n++) { if (await fetch(url).then((r) => r.ok, () => false)) break; await new Promise((ok) => { setTimeout(ok, 100); }); }
});
after(async () => { await browser?.close(); web?.kill(); });

async function page(t, [width, height] = [390, 844]) {
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await context.newPage();
  t.after(() => context.close());
  p.fallos = []; p.on('pageerror', (e) => p.fallos.push(e.message));
  p.go = async (query, sel) => { await p.goto(`${url}?quieto=1&${query}`); await p.waitForSelector(sel, { timeout: 20_000 }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250); };
  return p;
}
/** Lo que está mal en la pantalla: lo que se sale, los botones de menos de 44, la letra de menos de 13 y lo cortado. */
const wrong = (p) => p.evaluate(() => {
  const out = new Set(), W = innerWidth, root = document.querySelector('#view'), name = (e) => `${e.className || e.tagName} «${e.textContent.trim().slice(0, 24)}»`;
  const shown = (e) => { const c = e.getBoundingClientRect(); return c.width && c.height && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only'); };
  if (document.documentElement.scrollWidth > W) out.add(`la página mide ${document.documentElement.scrollWidth}`);
  for (const e of root.querySelectorAll('button, a, summary, [role=radio], [role=switch]')) if (shown(e) && (e.offsetHeight < 44 || e.offsetWidth < 44) && !e.matches('.cla-tablas button')) out.add(`${e.offsetWidth}×${e.offsetHeight} ${name(e)}`);
  for (const e of root.querySelectorAll('*')) {
    if (e.closest('svg') || !shown(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const c = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (parseFloat(s.fontSize) < 13) out.add(`letra de ${s.fontSize} en ${name(e)}`);
    if (c.right > W + 1 || c.left < -1) out.add(`se sale ${name(e)}`);
    if (s.overflow === 'hidden' && e.scrollWidth > e.clientWidth + 1) out.add(`cortado ${name(e)}`);
  }
  return [...out];
});

for (const size of SIZES) test(`${size.join('×')}: nada se sale, todo se puede tocar y se lee`, OPTS, async (t) => {
  const p = await page(t, size); if (!p) return;
  for (const [query, sel] of SCREENS) { await p.go(query, sel); assert.deepEqual(await wrong(p), [], query); }
  assert.deepEqual(p.fallos, []);
});

test('con letra grande y con letra para dislexia, en el móvil pequeño, tampoco', OPTS, async (t) => {
  const p = await page(t, [360, 640]); if (!p) return;
  for (const [query, sel] of SCREENS) for (const kind of ['grande', 'facil']) { await p.go(`${query}&letra=${kind}`, sel); assert.deepEqual(await wrong(p), [], `${query} ${kind}`); }
});

test('el «?»: los cuatro dibujos y, debajo, lo que hace cada carta especial; nada se sale', OPTS, async (t) => {
  for (const size of [[360, 640], [390, 844], [844, 390], [1366, 768]]) {
    const p = await page(t, size); if (!p) return;
    await p.go('ver=menu', '[data-act=como]'); await p.locator('[data-act=como]').click(); await p.waitForSelector('.cmp-especiales');
    assert.equal(await p.locator('.cmp-especiales li').count(), 5); assert.match(await p.locator('.cmp-especiales').innerText(), /Salta al siguiente[^]*Cambia el sentido[^]*roba 2[^]*Eliges color[^]*roba 4[^]*¡Te pillé!/);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cmp-ventana *')].filter((e) => { const r = e.getBoundingClientRect(); return !e.closest('.sr-only') && r.width && (r.left < 0 || r.right > innerWidth); }).map((e) => e.className)), [], size.join('×'));
    if (process.env.FOTOS) { await p.locator('.cmp-especiales').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.FOTOS}/como-${size.join('x')}.png` }); }
    assert.deepEqual(p.fallos, []);
  }
});
test('los premios con el móvil tumbado: nada se corta por arriba y el botón no tapa nada', OPTS, async (t) => {
  for (const size of [[844, 390], [667, 375]]) {
    const p = await page(t, size); if (!p) return;
    await p.go('ver=menu', '[data-act=como]');
    for (const more of [{ levelUps: [{ level: 2, rewards: { coins: 50, gems: 1 } }] }, { levelUps: [{ level: 10, rewards: { coins: 100, gems: 5, chests: ['silver'] } }] }, { achievements: [{ id: 'clasicos-primera', tier: 1, gems: 2, name: 'Primera carta' }] }, { coins: 120 }]) {
      await p.evaluate(async (r) => { const { showRewards } = await import('/js/ui/rewards.js'); document.querySelectorAll('.rewards').forEach((e) => e.remove()); showRewards({ coins: 0, xp: 0, gems: 0, levelUps: [], achievements: [], items: [], chests: [], packs: [], ...r }, { before: { coins: 150, gems: 5 } }); }, more);
      await p.waitForFunction(() => document.querySelector('.rewards__foot .btn')?.style.visibility === '' && document.querySelector('.rewards__stage').children.length); await p.waitForTimeout(300);
      const bad = await p.evaluate(() => { const foot = document.querySelector('.rewards__foot').getBoundingClientRect(), out = [...document.querySelectorAll('.rewards__stage > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.top < 0 || r.bottom > foot.top + 1); }).map((e) => e.className); if (foot.bottom > innerHeight) out.push('el pie'); return out; });
      assert.deepEqual(bad, [], `${size.join('×')} ${JSON.stringify(more)}`);
    }
    assert.deepEqual(p.fallos, []);
  }
});
test('«Mis partidas»: a puntos se cuentan los puntos, no las cartas de la última ronda', OPTS, async (t) => {
  const p = await page(t); if (!p) return;
  await p.go('ver=mias', '.cla-reversos');
  const rows = await p.evaluate(() => [...document.querySelectorAll('.cla-ultimas li')].map((e) => e.innerText.replace(/\s+/g, ' '))).then((all) => all.filter((x) => /punto/.test(x)));
  assert.ok(rows.some((x) => /48 puntos/.test(x) && /A puntos/.test(x) && !/Te quedaba/.test(x)), rows.join(' / '));
});

test('la espera: se manda, se corta y vuelve, se actualiza el juego, y a quien sacan se le dice', OPTS, async (t) => {
  const p = await page(t); if (!p) return;
  await p.go('ver=sala&ej=espera-calculo', '.cla-espera');
  const last = (type) => p.evaluate((x) => muestra.pedido.filter((m) => m.t === x).at(-1), type), said = (re) => p.waitForFunction((r) => new RegExp(r).test(document.querySelector('.sala-banner')?.textContent ?? ''), re.source, { timeout: 15_000 });
  await p.click('.cla-consejo .btn'); assert.equal((await last('tb_config')).patch.hand, 5); await p.waitForFunction(() => document.querySelector('.cla-consejo').hidden);
  assert.equal(await p.locator('.cla-nivel').count(), 1);
  await p.evaluate(() => muestra.caer()); await said(/Volviendo a conectar/); await said(/¡Conectado otra vez!/); assert.equal(await p.locator('.cla-espera').count(), 1);
  await p.evaluate(() => muestra.reiniciar()); await said(/actualiz/i); await said(/¡Ya estamos otra vez!/);
  await p.evaluate(() => muestra.enviar({ t: 'tb_left', code: muestra.sala.code, reason: 'kicked' }));
  await p.waitForSelector('.cla-aviso'); assert.equal(await p.locator('.cla-aviso h1').textContent(), 'Has salido de la sala');
  assert.ok(await p.locator('.cla-aviso .btn').count(), 'con salida');
  await p.go('ver=sala&ej=espera-calculo&mando=0', '.cla-espera');
  assert.deepEqual([await p.locator('.cla-consejo:visible').count(), await p.locator('.cla-silla__x').count(), await p.locator('.btn', { hasText: '¡Repartir!' }).locator('visible=true').count()], [0, 0, 0], 'quien no manda ni recibe el consejo ni saca a nadie ni reparte');
  assert.deepEqual(p.fallos, []);
});

test('sin permiso, con el modo apagado y sin Clásicos en el servidor', OPTS, async (t) => {
  const p = await page(t); if (!p) return;
  await p.go('ver=menu&permiso=off', '.cla-hero'); assert.equal(await p.locator('.cla-hero__b .btn:disabled, .cla-hero__b .btn[aria-disabled=true]').count(), 3); assert.match(await p.locator('.cla-hero').innerText(), /Pídele a tu profe/);
  await p.go('ver=menu&permiso=private-only', '.cla-hero'); assert.equal(await p.locator('.cla-hero__b .btn:disabled, .cla-hero__b .btn[aria-disabled=true]').count(), 1, 'solo la rápida');
  await p.go('ver=menu&apagado=1', '#view > *'); await p.waitForFunction(() => location.hash === '#/inicio', null, { timeout: 15_000 });
  await p.go('ver=portal&sin=1', '#view > *'); await p.waitForTimeout(800); assert.equal(await p.getByText('Clásicos').count(), 0);
  await p.go('ver=menu', '.cla-pronto'); assert.equal(await p.locator('.cla-pronto :is(button, a, [tabindex])').count(), 0, '«Próximamente» no se puede tocar ni enfocar');
});

test('los juegos que vendrán: en filas parejas, con el texto dentro de su tarjeta y sin nada que tocar', OPTS, async (t) => {
  for (const [size, letra, perRow] of [[[360, 640], 'grande', 2], [[390, 844], '', 2], [[430, 932], '', 2], [[844, 390], '', 4], [[820, 1180], '', 4], [[1366, 768], '', 4]]) {
    const p = await page(t, size); if (!p) return;
    await p.go(`ver=menu${letra ? `&letra=${letra}` : ''}`, '.cla-pronto');
    const cards = await p.locator('.cla-pronto li').evaluateAll((list) => list.map((li) => {
      const c = li.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(li); const t = range.getBoundingClientRect();
      return { name: li.querySelector('b').textContent, soon: li.querySelector('small').textContent, top: Math.round(c.top), inside: t.left >= c.left && t.right <= c.right && t.top >= c.top && t.bottom <= c.bottom };
    }));
    assert.deepEqual(cards.map((c) => c.name), ['Dibuja y adivina', 'Letras cruzadas', 'Parchís', 'Dominó']);
    for (const c of cards) { assert.equal(c.soon, 'Próximamente'); assert.ok(c.inside, `${c.name} se sale de su tarjeta a ${size.join('×')}`); }
    assert.equal(cards.filter((c) => c.top === cards[0].top).length, perRow, `${size.join('×')}: ${perRow} por fila`);
    assert.equal(await p.locator('.cla-pronto :is(button, a, [tabindex])').count(), 0);
    assert.deepEqual(p.fallos, []);
  }
});
