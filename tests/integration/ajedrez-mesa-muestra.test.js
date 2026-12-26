// Ajedrez · la página de muestra (/dev/ajedrez-mesa.html): todos los ejemplos del servidor en los cinco tamaños de docs/AJEDREZ.md §18 y el móvil tumbado, sin desbordes ni cosas
// encima de otras; a quién le toca y quién soy yo, y «¡Te toca!»; lo que pasa si el servidor dice que no, confirmar, coronar, enrocar con la torre, menos movimiento, letra al 200 %, alto contraste y la cinta de 80.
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
  const parts = final ? [] : [...root.children].filter((el) => show(el) && !el.matches('.sr-only, .aj-letrero')).map((el) => (el.matches('.aj-aviso') ? el.querySelector('.aj-aviso__t') : el));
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

describe('la mesa de ajedrez, en su página de muestra', { skip: !chromium && 'sin Playwright', timeout: 360_000 }, () => {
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
    for (const [size, query, opts] of [[[390, 844], 'ver=propuesta-ajena', { antes: big }], [[390, 844], 'ver=turno-ajeno', { antes: big }], [[360, 640], 'ver=jaque', { antes: big }], [[1366, 768], 'ver=jaque', { antes: big }], [[360, 640], 'ver=jaque&letra=grande'], [[360, 640], 'ver=propuesta-ajena&letra=facil&contraste=alto'], [[740, 360], 'ver=jaque&letra=grande'], [[740, 360], 'ver=turno-ajeno&letra=facil'], [[360, 640], 'ver=turno-ajeno&letra=facil'], [[1366, 768], 'ver=coronar&letra=grande'], [[1024, 768], 'ver=propuesta-otro-dia&letra=facil'], [[320, 568], 'ver=mi-turno&letra=facil']]) {
      const page = await abre(query, size, opts); for (const x of await page.evaluate(problems)) if (!opts || !/no cabe de alto/.test(x)) bad.push(`${size.join('×')} ${query} ${opts ? '200 %' : ''}: ${x}`);      // al 200 % se puede bajar
      if (!opts) assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.aj-persona')].filter((el) => { const [box, color] = ['.aj-nombre', '.aj-nombre small'].map((c) => el.querySelector(c).getBoundingClientRect()); return (color.top + color.bottom) / 2 > box.bottom - 5 || color.right > box.right + 1; }).length), 0, `${query}: se lee con qué color juega cada cual`);
      bad.push(...(await page.evaluate(() => [...document.querySelectorAll('.aj-persona')].flatMap((el) => { const [name, sign, clock] = ['.aj-nombre > b', '.aj-toca', '.aj-reloj'].map((c) => el.querySelector(c)), seen = sign.getClientRects().length && getComputedStyle(sign).visibility !== 'hidden'; return [!name.clientWidth || name.scrollWidth > name.clientWidth + 1 ? `no se lee «${name.textContent}»` : '', seen && sign.getBoundingClientRect().right > clock.getBoundingClientRect().left + 3 && clock.getClientRects().length ? `«${sign.textContent}» se mete debajo del reloj` : '', seen && parseFloat(getComputedStyle(sign).paddingLeft) < 4 ? `«${sign.textContent}» toca sus bordes` : ''].filter(Boolean); }))).map((x) => `${size.join('×')} ${query} ${opts ? '200 %' : ''}: ${x}`));
      assert.ok(await page.evaluate(() => document.querySelector('.aj-tablero').getBoundingClientRect().width) >= 320); await cierra(page);
    }
    assert.deepEqual(bad, []);
  });
  /** Las fichas, de arriba abajo: nombre, color, letrero que se ve, si está encendida, si está apagada y qué pone el reloj. */
  const fichas = (page) => page.evaluate(() => [...document.querySelectorAll('.aj-persona')].map((el) => { const see = (x) => (x && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden' ? x.textContent : ''), q = (c) => el.querySelector(c); return [q('.aj-nombre b').textContent, q('.aj-nombre small').textContent, see(q('.aj-toca')), el.classList.contains('es-turno') ? 'encendida' : el.classList.contains('es-espera') ? 'apagada' : '', see(q('.aj-reloj b'))]; }));
  const manda = (page, id, over = {}) => page.evaluate(([k, o]) => { window.sube = (window.sube ?? 1000) + 1; const r = window.muestra.EXAMPLES[k]; window.muestra.enviar({ ...r, ...o, seq: window.sube, config: { ...r.config, ...o.config }, state: { ...r.state, ...o.state } }); }, [id, over]);
  const cartel = (page) => page.evaluate(() => { const x = document.querySelector('.aj-letrero'); return x.hidden ? null : x.textContent; }), sale = (page) => page.waitForSelector('.aj-letrero > b', { timeout: 5000 }), se_va = (page) => page.waitForSelector('.aj-letrero', { state: 'hidden', timeout: 5000 });

  it('quién soy y a quién le toca, con letras y en una sola ficha: con reloj y sin él, con negras, en pausa, mirando y sin ayudas; el tablero y las fichas no se mueven', async () => {
    for (const size of [[360, 640], [1366, 768]]) {
      const page = await abre('ver=turno-ajeno', size), son = async (id, want) => { await page.evaluate((k) => window.muestra.ver(k), id); assert.deepEqual((await fichas(page)).map((x) => x.slice(0, 4)), want, `${id} en ${size}`); };
      const suyo = [['Leo', 'negras', 'Le toca', 'encendida'], ['Tú', 'blancas', '', 'apagada']], mio = [['Leo', 'negras', '', 'apagada'], ['Tú', 'blancas', 'Te toca', 'encendida']];
      await son('turno-ajeno', suyo); await son('a-solas', suyo); await son('mi-turno', mio);
      for (const id of ['jaque', 'coronar', 'primera-jugada', 'propuesta-ajena', 'propuesta-otro-dia', 'poco-tiempo', 'late-mio', 'sigues-ahi', 'seguir-empezada']) await son(id, mio);
      await son('mi-turno-negras', [['Leo', 'blancas', '', 'apagada'], ['Tú', 'negras', 'Te toca', 'encendida']]);
      for (const id of ['late-ajeno', 'primera-ajena', 'otra-empezada']) await son(id, [['Leo', 'blancas', 'Le toca', 'encendida'], ['Tú', 'negras', '', 'apagada']]);
      await son('en-pausa', [['Leo', 'negras', '', ''], ['Tú', 'blancas', '', '']]);
      await son('mirando', [['Leo', 'negras', '', 'apagada'], ['Nora', 'blancas', 'Le toca', 'encendida']]); assert.match(await aviso(page), /^Le toca a Nora/);
      await page.evaluate(() => window.muestra.ver('turno-ajeno')); assert.match(await aviso(page), /^Le toca a Leo/);
      const sitios = () => page.evaluate(() => ['.aj-tablero', '.aj-arriba .aj-persona', '.aj-abajo .aj-persona', '.aj-lado'].map((c) => { const r = document.querySelector(c).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); })), before = await sitios();
      await manda(page, 'mi-turno', { config: { help: false } }); assert.deepEqual((await fichas(page)).map((x) => x.slice(0, 4)), mio, 'sin ayudas, igual'); assert.deepEqual(await sitios(), before, 'nada se mueve al cambiar el turno'); await cierra(page);
    }
  });
  it('«¡Te toca!»: al empezar mi turno, un momento; no se toca, se quita en cuanto toco, con jaque lo dice junto y no sale si no me toca ni con prisa', async () => {
    const page = await abre('ver=mirando&confirma=0', [390, 844]);
    await page.evaluate(() => window.muestra.ver('mi-turno')); await sale(page); assert.match(await cartel(page), /¡Te toca!\s*Juegas con blancas/); assert.equal(await page.locator('.aj-letrero').getAttribute('aria-hidden'), 'true');
    assert.equal(await page.evaluate(() => { const r = document.querySelector('.aj-letrero > b').getBoundingClientRect(), row = document.querySelector('[data-c="e1"]').getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= row.bottom - row.height / 3 && !hit.closest('.aj-letrero'); }), true, 'ni tapa las piezas ni se lleva el toque');
    await se_va(page);
    await manda(page, 'mi-turno', { events: [] }); await page.waitForTimeout(500); assert.equal(await cartel(page), null, 'el mismo turno no lo repite');
    for (const id of ['turno-ajeno', 'mirando']) { await page.evaluate((k) => window.muestra.ver(k), id); await page.waitForTimeout(450); assert.equal(await cartel(page), null, id); }
    await page.evaluate(() => window.muestra.ver('turno-ajeno')); await manda(page, 'mi-turno'); await sale(page); assert.equal(await cartel(page), '¡Te toca!'); await page.locator('[data-c="c3"]').click(); assert.equal(await cartel(page), null, 'en cuanto toco'); assert.match(await aviso(page), /Has cogido el caballo/);
    await page.evaluate(() => window.muestra.ver('jaque')); await sale(page); assert.equal(await cartel(page), '¡Jaque! Te toca');
    // con la pestaña tapada, al volver
    const tapa = (yes) => page.evaluate((v) => { Object.defineProperty(document, 'hidden', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, yes);
    await page.evaluate(() => window.muestra.ver('turno-ajeno')); await tapa(true); await manda(page, 'mi-turno'); await page.waitForTimeout(500); assert.equal(await cartel(page), null); await tapa(false); await sale(page);
    await page.evaluate(() => { const { muestra } = window, r = muestra.EXAMPLES['mi-turno']; muestra.ver('turno-ajeno'); muestra.enviar({ ...r, seq: 5000 }); Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); }); await page.waitForTimeout(500); assert.equal(await cartel(page), null, 'me he ido nada más empezar'); await tapa(false); await sale(page);
    // con un panel abierto, al cerrarlo; y si ya no me toca, no
    for (const mine of [true, false]) { await page.evaluate(() => window.muestra.ver('turno-ajeno')); await page.locator('[data-act=ajustes]').click(); await manda(page, 'mi-turno'); await page.waitForTimeout(500); assert.equal(await cartel(page), null, 'detrás de un panel no se vería'); if (!mine) await manda(page, 'turno-ajeno'); await page.locator('.aj-panel [data-act=listo]').click(); if (mine) await sale(page); else { await page.waitForTimeout(450); assert.equal(await cartel(page), null, 'ya no me toca'); } }
    // 5 minutos, y me contestan enseguida: basta con la ficha
    await page.evaluate(() => { window.muestra.ver('mi-turno'); window.muestra.act = () => new Promise((ok) => { window.contesta = ok; }); }); await page.locator('[data-c="e3"]').click(); await page.locator('[data-c="f2"]').click();
    const { moves } = await page.evaluate(() => window.muestra.EXAMPLES['mi-turno'].state);
    await page.evaluate(() => window.contesta({ ok: true })); await manda(page, 'turno-ajeno', { config: { time: '5+0' }, state: { moves: `${moves}e3f2` } }); await manda(page, 'mi-turno', { config: { time: '5+0' }, state: { moves: `${moves}e3f2a5a4` } });
    assert.equal((await fichas(page))[1][2], 'Te toca'); await page.waitForTimeout(500); assert.equal(await cartel(page), null, 'con prisa no agobia'); await cierra(page);
  });
  it('mi jugada mandada: enseguida le toca a la otra persona; si tarda, «Enviando…»; y si no vale, me vuelve a tocar', async () => {
    const page = await abre('ver=mi-turno&confirma=0', [1366, 768]); await page.evaluate(() => { window.muestra.act = () => new Promise((ok, no) => { window.contesta = { ok, no }; }); });
    await page.locator('[data-c="e3"]').click(); await page.locator('[data-c="f2"]').click(); assert.deepEqual((await fichas(page)).map((x) => x[2]), ['Le toca', '']); assert.match(await aviso(page), /^Le toca a Leo/);
    await page.waitForFunction(() => /Enviando…/.test(document.querySelector('.aj-abajo .aj-reloj').textContent), null, { timeout: 8000 }); assert.deepEqual((await fichas(page)).map((x) => x[2]), ['', ''], 'mientras no llega, a nadie'); assert.match(await aviso(page), /^Enviando tu jugada/);
    await page.evaluate(() => window.contesta.no(Object.assign(new Error('Esa jugada no vale'), { code: 'illegal' }))); await page.waitForFunction(() => document.querySelector('.aj-abajo .aj-persona').matches('.es-turno')); assert.deepEqual((await fichas(page)).map((x) => x[2]), ['', 'Te toca']);
    // el servidor se reinicia con mi jugada en camino: al volver, mi reloj es otra vez un reloj
    await page.locator('[data-c="e3"]').click(); await page.locator('[data-c="f2"]').click(); await page.waitForFunction(() => /Enviando…/.test(document.querySelector('.aj-abajo .aj-reloj').textContent), null, { timeout: 8000 });
    await manda(page, 'mi-turno', { phase: 'paused' }); await manda(page, 'mi-turno'); const mia = (await fichas(page))[1]; assert.equal(mia[2], 'Te toca'); assert.match(mia[4], /^\d+:\d\d$/, 'sin «Enviando…» pegado'); await cierra(page);
  });
  it('el cartel cabe en todas partes: no se sale, no tapa mi reloj y casi no toca mis casillas, tampoco en portátiles bajitos ni con otras letras', async () => {
    const page = await abre('ver=turno-ajeno', [390, 844]), bad = [], letters = ['', 'large-text', 'dyslexia'];
    for (const [width, height] of [[320, 568], [360, 640], [390, 844], [740, 360], [820, 1180], [1024, 768], [1093, 500], [1366, 625]]) { await page.setViewportSize({ width, height }); for (const letter of letters) for (const id of ['primera-jugada', 'jaque']) {      // al entrar es más grande: dice además con qué juego
      const x = await page.evaluate(([k, cls, all]) => { document.documentElement.classList.remove(...all.filter(Boolean)); if (cls) document.documentElement.classList.add(cls); window.muestra.ver(k); return new Promise((ok) => { const look = () => { const b = document.querySelector('.aj-letrero > b'); if (!b) { requestAnimationFrame(look); return; } const s = b.getBoundingClientRect(), over = (el) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(r.right, s.right) - Math.max(r.left, s.left)) * Math.max(0, Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top)) / (r.width * r.height); }; ok({ text: b.textContent, out: s.left < 0 || s.right > innerWidth || s.bottom > innerHeight, clock: over(document.querySelector('.aj-abajo .aj-reloj')), cell: Math.max(...[...document.querySelectorAll('.aj-mesa [data-c]')].map(over)) }); }; look(); }); }, [id, letter, letters]);
      if (x.out || x.clock > 0.01 || x.cell > 0.15) bad.push(`${width}×${height} ${letter} «${x.text}» ${x.out ? 'se sale' : ''} reloj ${Math.round(100 * x.clock)} % casilla ${Math.round(100 * x.cell)} %`);
    } }
    assert.deepEqual(bad, []); await cierra(page);
  });
  it('a quien espera le cabe un nombre largo con su color, y la hoja de la mesa solo habla de lo suyo: puesta en otra pantalla no cambia nada', async () => {
    const page = await abre('ver=mi-turno', [360, 640]);
    await page.evaluate(() => { const r = structuredClone(window.muestra.EXAMPLES['mi-turno']); r.people.find((x) => x.seat === 1).name = 'Maximiliano'; window.muestra.enviar({ ...r, seq: 5000 }); window.muestra.EXAMPLES.largo = r; window.muestra.ver('largo'); });
    assert.deepEqual(await page.evaluate(() => { const q = (c) => document.querySelector(`.aj-arriba ${c}`), [box, name, color] = [q('.aj-nombre'), q('.aj-nombre > b'), q('.aj-nombre > small')], r = color.getBoundingClientRect(), b = box.getBoundingClientRect(); return [name.textContent, name.scrollWidth <= name.clientWidth + 1, r.right <= b.right + 1 && (r.top + r.bottom) / 2 < b.bottom - 2]; }), ['Maximiliano', true, true]);
    assert.deepEqual(await page.evaluate(() => { const out = [], walk = (rules) => { for (const r of rules) { if (r.selectorText) out.push(...r.selectorText.split(/,(?![^(]*\))/).filter((x) => !/\.(aj|re|fi)(?![a-z0-9])/i.test(x))); else if (r.cssRules && !r.name) walk(r.cssRules); } }; walk([...document.styleSheets].find((x) => x.href?.endsWith('/ajedrez-mesa.css')).cssRules); return out; }), []); await cierra(page);
  });
  it('una pestaña abierta desde antes de los letreros (con la ficha y la hoja de entonces, y la mesa de ahora): la partida se abre, se ve a quién le toca como antes y se juega', async () => {
    const changed = [], old = async (page) => { for (const [file, ...how] of [['js/views/ajedrez/piezas.js', ['turn(yes) {', 'nada(yes) {'], ["set({ captured = '',", "set({ turn = false, captured = '',"], ["el.classList.toggle('es-fuera', !!state);", "el.classList.toggle('es-fuera', !!state); el.classList.toggle('es-turno', turn);"]], ['css/views/ajedrez-mesa.css', ['.aj-letrero', '.aj-nada']]]) await page.route(`**/${file}`, async (r) => { const res = await r.fetch(); let body = await res.text(); for (const [a, b] of how) { changed.push(body.includes(a)); body = body.replaceAll(a, b); } await r.fulfill({ response: res, body }); }); };
    const page = await abre('ver=mi-turno&confirma=0', [390, 844], { antes: old }); await page.waitForTimeout(400); assert.deepEqual(changed, [true, true, true, true]);
    assert.match(await aviso(page), /^¡Te toca!/); assert.equal(await cartel(page), null, 'sin su hoja, el cartel no sale: descolocaría la mesa'); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.aj-persona')].map((x) => x.matches('.es-turno'))), [false, true]);
    await page.locator('[data-c="e3"]').click(); await page.locator('[data-c="f2"]').click(); assert.equal(await page.evaluate(() => window.muestra.hecho.filter(([x]) => x === 'act').length), 1); await manda(page, 'turno-ajeno'); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.aj-persona')].map((x) => x.matches('.es-turno'))), [true, false]); await cierra(page);
  });
  it('la cinta de 80 jugadas seguidas acaba bien, y con menos movimiento no se anima nada', async () => {
    const page = await abre('cinta=1&prisa=1&quieto=1', [1366, 768]); await page.waitForFunction(() => window.muestra.cinta, null, { timeout: 60_000 });
    assert.ok(Number(await page.locator('.aj-mesa').getAttribute('data-jugadas')) >= 79); assert.equal(await page.evaluate(() => document.querySelector('.aj-mesa').getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity).length), 0);
    assert.equal(await page.locator('.aj-mesa .aj-p').count(), await page.evaluate(() => [...document.querySelectorAll('.aj-mesa [data-c]')].filter((x) => !/vacía|libre/.test(x.getAttribute('aria-label')) && /peón|caballo|alfil|torre|dama|rey/.test(x.getAttribute('aria-label'))).length)); await cierra(page);
  });
});
