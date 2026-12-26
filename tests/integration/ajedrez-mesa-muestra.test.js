// Ajedrez · la página de muestra (/dev/ajedrez-mesa.html): todos los ejemplos del servidor en los cinco tamaños de docs/AJEDREZ.md §18 y el móvil tumbado, sin desbordes ni cosas
// encima de otras; lo que pasa si el servidor dice que no, confirmar, coronar, enrocar con la torre, menos movimiento, letra al 200 %, alto contraste y la cinta de 80.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startTestServer } from '../helpers.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
let chromium = null;
for (const dir of [process.env.PLAYWRIGHT_DIR && path.join(process.env.PLAYWRIGHT_DIR, '/'), ROOT]) try { chromium ??= dir && createRequire(dir)('playwright').chromium; } catch { /* no está aquí */ }
const SIZES = [[360, 640], [390, 844], [820, 1180], [1024, 768], [1366, 768], [740, 360]];      // y el móvil tumbado

/** Lo que se sale de la pantalla o se pisa, dentro de la página. */
const problems = () => {
  const zone = (el, r) => { const f = el.querySelector('.btn__face'); return f ? Math.max(r.bottom, box(f).bottom) - Math.min(r.top, box(f).top) : r.height; };      // la cara lleva alrededor 5 puntos más que también valen
  const out = [], show = (el) => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden', box = (el) => el.getBoundingClientRect(), root = document.querySelector('.aj-mesa, .cla-final'), final = root.matches('.cla-final');
  if (document.documentElement.scrollWidth > innerWidth) out.push(`la página se sale de ancho: ${document.documentElement.scrollWidth}`);
  if (!final && root.scrollHeight > root.clientHeight + 1) out.push(`la mesa no cabe de alto: ${root.scrollHeight} en ${root.clientHeight}`);
  const parts = final ? [] : [...root.children].filter((el) => show(el) && !el.matches('.sr-only')).map((el) => (el.matches('.aj-aviso') ? el.querySelector('.aj-aviso__t') : el));
  for (const [i, a] of parts.entries()) for (const b of parts.slice(i + 1)) { const p = box(a), q = box(b), w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 2 && h > 2) out.push(`${a.className} pisa a ${b.className}: ${Math.round(w)}×${Math.round(h)}`); }
  for (const el of root.querySelectorAll('button, .aj-reloj, .aj-comidas, .aj-persona, .aj-aviso__t')) {
    if (!show(el) || el.closest('.aj-jugadas, [inert]')) continue;
    const r = box(el); if (r.left < -1 || r.right > innerWidth + 1) out.push(`se sale de ancho: ${el.className} ${Math.round(r.left)}-${Math.round(r.right)}`);
    if (el.matches('button') && !el.dataset.c && !el.closest('.cla-pie') && Math.min(r.width, zone(el, r)) < (el.dataset.act === 'persona' ? 34 : 43)) out.push(`pequeño para el dedo: ${el.dataset.act ?? el.className} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  for (const who of root.querySelectorAll('.aj-persona')) { const eaten = who.querySelector('.aj-comidas'), clock = who.querySelector('.aj-reloj'); if (!show(eaten) || !show(clock) || !eaten.children.length) continue; const p = box(eaten.lastElementChild), q = box(clock); if (p.right > q.left + 1 && p.top < q.bottom && p.bottom > q.top) out.push('lo comido pisa el reloj'); }
  if (document.querySelector('[style*="{"]')) out.push('un estilo en línea');
  return out;
};

describe('la mesa de ajedrez, en su página de muestra', { skip: !chromium && 'sin Playwright', timeout: 170_000 }, () => {
  let srv, browser;
  before(async () => { srv = await startTestServer({ rateLimits: false }); browser = await chromium.launch(); });
  after(async () => { await browser?.close(); await srv.close(); });
  const abre = async (query, [width, height], opts = {}) => {
    const page = await (await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block', ...opts })).newPage(); page.fallos = [];
    page.on('pageerror', (e) => page.fallos.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') page.fallos.push(m.text()); });
    if (opts.antes) await opts.antes(page);
    await page.goto(`${srv.url}/dev/ajedrez-mesa.html?${query}`); await page.waitForSelector('.aj-mesa, .cla-final, .aj-tablero', { timeout: 20_000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250);
    return page;
  };
  const cierra = (page) => { assert.deepEqual(page.fallos, []); return page.context().close(); };
  const aviso = (page) => page.locator('.aj-aviso').innerText();

  for (const size of SIZES) it(`todos los ejemplos en ${size.join('×')}`, async () => {
    const page = await abre('ver=mi-turno', size), bad = [];
    const ids = await page.evaluate(() => Object.keys(window.muestra.EXAMPLES).filter((id) => ['playing', 'paused', 'finished'].includes(window.muestra.EXAMPLES[id].phase)));
    assert.ok(ids.length > 40);
    for (const id of ids) for (const how of id.startsWith('final') || id.startsWith('otra') ? ['ver', 'fin'] : ['ver']) {
      if (how === 'fin' && id === 'otra-empezada') continue;
      await page.evaluate(([f, k]) => { window.muestra[f](k); return new Promise((ok) => { requestAnimationFrame(() => setTimeout(ok, 30)); }); }, [how, id]);
      for (const x of await page.evaluate(problems)) bad.push(`${how} ${id}: ${x}`);
    }
    assert.deepEqual(bad, []); await cierra(page);
  });

  it('si el servidor dice que no, la pieza vuelve y se puede jugar otra; mientras no contesta no se coge otra', async () => {
    const page = await abre('ver=mi-turno&confirma=0', [1366, 768]), en = (c) => page.locator(`.aj-mesa [data-c="${c}"]`).getAttribute('aria-label');
    await page.evaluate(() => { window.muestra.act = () => new Promise((ok, no) => { window.contesta = { ok, no }; }); });
    await page.locator('[data-c="e3"]').click(); await page.locator('[data-c="f2"]').click();
    assert.match(await en('f2'), /alfil/); assert.doesNotMatch(await en('e3'), /alfil/);
    await page.locator('[data-c="c3"]').click(); assert.doesNotMatch(await aviso(page), /Has cogido/, 'espera a que contesten');
    await page.evaluate(() => window.contesta.no(Object.assign(new Error('Esa jugada no vale'), { code: 'illegal' }))); await page.waitForTimeout(200);
    assert.match(await en('e3'), /alfil/); assert.doesNotMatch(await en('f2'), /alfil/);
    await page.locator('[data-c="c3"]').click(); assert.match(await aviso(page), /Has cogido el caballo/);
    assert.equal(await page.evaluate(() => window.muestra.hecho.filter(([x]) => x === 'act').length), 1);
    await cierra(page);
  });
  it('confirmar: se ve puesta, «Cambiar» la devuelve y «¡Mover!» la manda; coronar con el teclado, con el peón ya arriba; enrocar tocando la torre', async () => {
    let page = await abre('ver=mi-turno&confirma=1&coge=e3&va=f2', [390, 844]); const mandado = () => page.evaluate(() => window.muestra.hecho.filter(([x]) => x === 'act').map(([, m]) => `${m.from}${m.to}${m.promo ?? ''}`));
    assert.match(await aviso(page), /¿El alfil va a f2\?/); await page.locator('[data-act=cambiar]').click(); assert.deepEqual(await mandado(), []);
    await page.locator('[data-c="e3"]').click(); await page.locator('[data-c="f2"]').click(); await page.locator('[data-act=mover]').click(); assert.deepEqual(await mandado(), ['e3f2']); await cierra(page);
    page = await abre('ver=coronar&confirma=0&coge=e7&va=e8', [1366, 768]); assert.match(await page.locator('.aj-mesa [data-c="e8"]').getAttribute('aria-label'), /peón/);
    await page.keyboard.press('Escape'); await page.waitForSelector('.aj-coronar', { state: 'detached' }); assert.match(await page.locator('.aj-mesa [data-c="e7"]').getAttribute('aria-label'), /peón/); assert.deepEqual(await mandado(), []);
    await page.locator('[data-c="e7"]').click(); await page.locator('[data-c="e8"]').click(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
    assert.match((await mandado())[0], /^e7e8n$/i); await cierra(page);
    page = await abre('ver=enrocar&confirma=0', [1366, 768]); await page.locator('[data-c="e1"]').click(); await page.locator('[data-c="a1"]').click(); assert.deepEqual(await mandado(), ['e1c1']); await cierra(page);
  });
  it('letra del navegador al 200 %, letra grande, letra fácil y alto contraste: nada se pisa y el tablero no baja de 320 puntos', async () => {
    const big = async (page) => { await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); }, bad = [];
    for (const [size, query, opts] of [[[390, 844], 'ver=propuesta-ajena', { antes: big }], [[360, 640], 'ver=jaque', { antes: big }], [[1366, 768], 'ver=jaque', { antes: big }], [[360, 640], 'ver=jaque&letra=grande'], [[360, 640], 'ver=propuesta-ajena&letra=facil&contraste=alto'], [[1366, 768], 'ver=coronar&letra=grande'], [[1024, 768], 'ver=propuesta-otro-dia&letra=facil']]) {
      const page = await abre(query, size, opts); for (const x of await page.evaluate(problems)) if (!opts || !/no cabe de alto/.test(x)) bad.push(`${size.join('×')} ${query} ${opts ? '200 %' : ''}: ${x}`);      // al 200 % se puede bajar
      assert.ok(await page.evaluate(() => document.querySelector('.aj-tablero').getBoundingClientRect().width) >= 320); await cierra(page);
    }
    assert.deepEqual(bad, []);
  });
  it('la cinta de 80 jugadas seguidas acaba bien, y con menos movimiento no se anima nada', async () => {
    const page = await abre('cinta=1&prisa=1&quieto=1', [1366, 768]); await page.waitForFunction(() => window.muestra.cinta, null, { timeout: 60_000 });
    assert.ok(Number(await page.locator('.aj-mesa').getAttribute('data-jugadas')) >= 79); assert.equal(await page.evaluate(() => document.querySelector('.aj-mesa').getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity).length), 0);
    assert.equal(await page.locator('.aj-mesa .aj-p').count(), await page.evaluate(() => [...document.querySelectorAll('.aj-mesa [data-c]')].filter((x) => !/vacía|libre/.test(x.getAttribute('aria-label')) && /peón|caballo|alfil|torre|dama|rey/.test(x.getAttribute('aria-label'))).length)); await cierra(page);
  });
});
