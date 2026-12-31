// «Dibuja y adivina»: dibujar y mirar en un navegador de verdad, con toques de verdad: el dedo, la mano apoyada, dos dedos, girar el móvil, el lápiz, el ratón y el teclado
// (public/js/views/dibuja/lienzo.js y lamina.js). Al lado de quien dibuja hay siempre alguien mirando, y al acabar tienen los mismos píxeles. Sin Playwright se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPTS } from '../navegador-kit.js';
import { ERASER, LIMITS, createWriter } from '../../shared/clasicos/dibuja/tinta.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), O = { ...OPTS, timeout: 110_000 }, sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prueba</title>
<link rel="stylesheet" href="/css/tokens.css"><link rel="stylesheet" href="/css/base.css"><link rel="stylesheet" href="/css/views/dibuja-lienzo.css"></head><body><main id="dibuja"></main><aside id="mira"></aside></body></html>`;
let browser = null, web = null, url = '';
before(async () => {
  if (OPTS.skip) return;
  const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, '/') : ROOT)('playwright');
  browser = await chromium.launch().catch(() => null); if (!browser) return;
  const port = await new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
  web = spawn(process.execPath, ['tools/dev-static.mjs', String(port), '--strict-csp'], { cwd: ROOT, stdio: 'ignore' }); url = `http://localhost:${port}/`;
  for (let n = 0; n < 60; n += 1) { if (await fetch(`${url}css/tokens.css`).then((r) => r.ok, () => false)) break; await sleep(100); }
});
after(async () => { await browser?.close(); web?.kill(); });

/** Una página con la hoja de dibujar y, al lado (o debajo), la de mirar, unidas como por la red pero sin red. */
async function abrir(t, { width = 390, height = 664, touch = true, dpr = 1, log = '', clases = '', opciones = {} } = {}) {
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch }), page = await context.newPage(), fallos = [];
  t.after(() => context.close());
  page.on('pageerror', (e) => fallos.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || /Content.Security|Refused/i.test(m.text())) fallos.push(m.text()); });
  await page.route('**/prueba-dibuja', (route) => route.fulfill({ body: PAGE, contentType: 'text/html; charset=utf-8', headers: { 'content-security-policy': "default-src 'self'; img-src 'self' data: blob:" } }));
  await page.goto(`${url}prueba-dibuja`);
  await page.evaluate(async ({ log: start, clases: cls, opciones: more }) => {
    document.documentElement.className = cls;
    const [{ mountLienzo }, lamina, tinta] = await Promise.all([import('/js/views/dibuja/lienzo.js'), import('/js/views/dibuja/lamina.js'), import('/shared/clasicos/dibuja/tinta.js')]), wide = innerWidth > innerHeight;
    document.documentElement.style.height = '100%'; Object.assign(document.body.style, { margin: '0', display: 'grid', height: '100%', minHeight: '0', overflow: 'hidden' });
    document.body.style[wide ? 'gridTemplateColumns' : 'gridTemplateRows'] = '7fr 3fr'; document.body.style[wide ? 'gridTemplateRows' : 'gridTemplateColumns'] = '100%';
    const lotes = [], mira = lamina.mountLamina(document.querySelector('#mira'), { log: start, label: 'Dibujo' });
    const lienzo = mountLienzo(document.querySelector('#dibuja'), { log: start, send: (d, at) => { lotes.push([at, d]); if (!mira.feed(at, d)) throw new Error(`falta algo antes de ${at}`); }, ...more });
    Object.assign(window, { lienzo, mira, lamina, tinta, lotes });
    await document.fonts.ready; await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  }, { log, clases, opciones });
  const cdp = await context.newCDPSession(page), p = {
    page, fallos, cdp,
    hoja: async () => { const b = await page.locator('.li-lienzo .li-hoja').boundingBox(); return (x, y) => ({ x: b.x + (x * b.width) / 800, y: b.y + (y * b.width) / 800 }); },
    /** Toques: `dedos`, los que siguen puestos después: [[id, x, y, radio]…] en medidas de la lámina. */
    async toca(type, dedos = []) { const at = await p.hoja(); await cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: dedos.map(([id, x, y, r = 11]) => ({ ...at(x, y), id, radiusX: r, radiusY: r, force: 0.5 })) }); },
    /** Un trazo con un dedo por estos puntos, sin levantarlo si `sigue`. */
    async raya(puntos, { sigue = false, id = 1 } = {}) { await p.toca('Start', [[id, ...puntos[0]]]); for (const q of pasos(puntos)) await p.toca('Move', [[id, ...q]]); if (!sigue) await p.toca('End'); },
    pulsa: (sel) => page.locator(sel).tap(),
    ops: () => page.evaluate(() => structuredClone(window.lienzo.drawing.ops.map(({ k, c, g, pts, x, y, done }) => ({ k, c, g, pts, x, y, done })))),
    /** Lo que dibuja una persona y lo que ve la otra, cuando acaba de enseñarse: el mismo registro y los mismos píxeles. */
    async igual() {
      await page.evaluate(() => { window.lienzo.flush(); window.mira.finish(); });
      const [a, b, off] = await page.evaluate(() => {
        // en un lienzo del mismo tamaño, desde el registro que tiene cada cual
        const shot = (log) => window.lamina.thumbEl(log, { width: 400 }).getContext('2d').getImageData(0, 0, 400, 300).data, x = shot(window.lienzo.drawing.log), y = shot(window.mira.drawing.log);
        return [window.lienzo.drawing.log, window.mira.drawing.log, x.reduce((n, v, i) => n + (v !== y[i]), 0)];
      });
      assert.equal(b, a); assert.equal(off, 0);
      assert.deepEqual(fallos, []);
    },
    /** El color de un punto de la hoja, tal y como se ve: en `lienzo` o en `mira`. */
    color: (which, x, y) => page.evaluate(([w, px, py]) => { const el = window[w].el, hoja = el.querySelector('.li-hoja') ?? el, [base] = hoja.querySelectorAll('canvas'), k = base.width / 800, [r, g, b, a] = base.getContext('2d').getImageData(Math.round(px * k), Math.round(py * k), 1, 1).data; return a < 8 ? 'papel' : `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase(); }, [which, x, y]),
  };
  return p;
}
const pasos = (puntos) => { const out = []; for (let i = 1; i < puntos.length; i += 1) { const [a, b] = [puntos[i - 1], puntos[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 25)); for (let j = 1; j <= n; j += 1) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); } return out; };
/** Hasta que la hoja se coloca en su hueco nuevo. */
const colocada = (p) => p.page.evaluate(async () => { for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame); });
const cerca = (a, b, d, why) => assert.ok(Math.abs(a - b) <= d, `${why ?? ''} ${a} ≈ ${b}`);
const ROJO = 3;

test('con el dedo: la raya va por donde va el dedo, y quien mira tiene los mismos píxeles', O, async (t) => {
  const p = await abrir(t, { dpr: 2 }); if (!p) return;
  await p.pulsa('[data-v="3"][title=Rojo]');
  await p.raya([[100, 120], [500, 130], [520, 400], [180, 420]]);
  const [op, ...more] = await p.ops();
  assert.deepEqual([more.length, op.k, op.c, op.g, op.done], [0, 'stroke', ROJO, 1, true]);
  cerca(op.pts[0], 100, 3); cerca(op.pts[1], 120, 3); cerca(op.pts.at(-2), 180, 3, 'llega hasta donde se levanta'); cerca(op.pts.at(-1), 420, 3);
  assert.ok(op.pts.length / 2 < 50, `${op.pts.length / 2} puntos`);
  await p.igual();
  assert.equal(await p.color('lienzo', 300, 125), '#E3263B'); assert.equal(await p.color('mira', 300, 125), '#E3263B');
});

test('un punto es un punto', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  await p.toca('Start', [[1, 400, 300]]); await p.toca('End');
  const [op, ...more] = await p.ops();
  assert.equal(more.length, 0); assert.equal(op.pts.length, 2); assert.ok(op.done); cerca(op.pts[0], 400, 3); cerca(op.pts[1], 300, 3);
  await p.igual();
  assert.equal(await p.color('mira', 400, 300), '#241F33');
});

test('la mano apoyada no pinta: ni la grande, ni la que parece un dedo', O, async (t) => {
  const p = await abrir(t, { width: 820, height: 1100 }); if (!p) return;
  await p.toca('Start', [[7, 600, 500, 45]]);                                  // la palma
  await p.toca('Start', [[7, 600, 500, 45], [1, 100, 100]]);
  for (const x of [130, 170, 220, 300]) await p.toca('Move', [[7, 602, 503, 45], [1, x, 110]]);
  await p.toca('End', [[7, 602, 503, 45]]); await p.toca('End');
  assert.deepEqual((await p.ops()).map((op) => Math.round(op.pts[0] / 100)), [1]);
  const have = () => p.page.evaluate(() => window.mira.have); await p.page.evaluate(() => window.lienzo.flush()); const before = await have();
  await p.toca('Start', [[8, 640, 520]]); await sleep(300);                    // un nudillo: pequeño y quieto
  assert.equal(await have(), before, 'mientras no se mueva, no se le enseña a nadie');
  await p.toca('Start', [[8, 640, 520], [2, 100, 300]]);
  for (const x of [130, 170, 220, 300]) await p.toca('Move', [[8, 640, 520], [2, x, 310]]);
  await p.toca('End', [[8, 640, 520]]); await p.toca('End');
  const ops = await p.ops();
  assert.deepEqual(ops.map((op) => [Math.round(op.pts[0] / 100), Math.round(op.pts[1] / 100)]), [[1, 1], [1, 3]], 'el nudillo se ha quitado');
  await p.igual(); assert.equal(await p.color('mira', 640, 520), 'papel');
});

test('dos dedos a la vez: dibuja uno solo, sin rayas de un lado a otro', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  await p.toca('Start', [[1, 100, 100]]);
  for (const x of [130, 170, 220]) await p.toca('Move', [[1, x, 100]]);
  await p.toca('Start', [[1, 220, 100], [2, 600, 500]]);
  for (const x of [260, 300, 340]) await p.toca('Move', [[1, x, 100], [2, 900 - x, 500]]);
  await p.toca('End', [[2, 560, 500]]);                                        // se levanta el primero: el otro sigue sin pintar
  for (const x of [520, 460]) await p.toca('Move', [[2, x, 480]]);
  await p.toca('End');
  const ops = await p.ops();
  assert.equal(ops.length, 1); for (let i = 1; i < ops[0].pts.length; i += 2) cerca(ops[0].pts[i], 100, 6, 'una raya recta');
  await p.raya([[600, 500], [700, 400]]);
  assert.equal((await p.ops()).length, 2, 'y después se sigue dibujando');
  await p.igual();
});

test('girar el móvil a mitad de un trazo, y que el sistema se quede con el dedo', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  await p.raya([[100, 100], [400, 300]], { sigue: true });
  await p.page.setViewportSize({ width: 844, height: 330 }); await colocada(p);
  await p.toca('End').catch(() => {});
  let ops = await p.ops();
  assert.equal(ops.length, 1); assert.ok(ops[0].done); cerca(ops[0].pts.at(-2), 400, 4);
  await p.raya([[600, 100], [700, 500]]);
  ops = await p.ops(); assert.equal(ops.length, 2); cerca(ops[1].pts[0], 600, 5, 'en su sitio, ya girado'); cerca(ops[1].pts.at(-1), 500, 5);
  await p.raya([[100, 500], [300, 500]], { sigue: true }); await p.toca('Cancel');
  assert.equal((await p.ops()).length, 3, 'lo que ya se veía se queda');
  await p.toca('Start', [[1, 700, 300]]); await p.toca('Cancel');
  assert.equal((await p.ops()).length, 3, 'un toque que no llegó a nada, no');
  await p.igual();
});

test('si algo de la pantalla empuja la hoja mientras se dibuja, se sigue dibujando y no sale ninguna raya de más', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const hueco = (alto) => p.page.evaluate((px) => { document.querySelector('#dibuja').style.paddingTop = `${px}px`; }, alto);
  await p.raya([[100, 100], [300, 100]], { sigue: true }); const antes = await p.hoja(); await hueco(24); await colocada(p); const ya = await p.hoja();
  assert.ok(Math.abs(ya(0, 0).y - antes(0, 0).y) > 5, 'la hoja se ha movido');
  // el dedo sigue por el mismo sitio de la pantalla
  const pon = (x) => p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...antes(x, 100), id: 1, radiusX: 11, radiusY: 11 }] }); for (const x of [320, 380, 450, 520]) await pon(x); await p.toca('End');
  const ops = await p.ops(); assert.equal(ops.length, 2); assert.ok(ops[0].done); cerca(ops[0].pts.at(-1), 100, 2, 'la de antes, como estaba'); assert.ok(ops[1].pts.length > 4, 'y sigue');
  for (const op of ops) for (let i = 3; i < op.pts.length; i += 2) cerca(op.pts[i], op.pts[1], 3, 'las dos, rectas');
  await p.igual();
});

test('con lápiz de tableta, los dedos no pintan; arrastrando, el ratón dibuja con cualquiera de sus dos botones', O, async (t) => {
  const p = await abrir(t, { width: 1024, height: 700 }); if (!p) return;
  const at = await p.hoja(), pen = (type, x, y, more = {}) => p.cdp.send('Input.dispatchMouseEvent', { type, ...at(x, y), button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, pointerType: 'pen', force: 0.5, ...more });
  await pen('mousePressed', 100, 100, { clickCount: 1 }); for (const x of [150, 220, 300]) await pen('mouseMoved', x, 120);
  await p.toca('Start', [[5, 600, 500]]); await p.toca('Move', [[5, 500, 400]]); await p.toca('End');
  await pen('mouseReleased', 300, 120, { clickCount: 1 });
  await p.toca('Start', [[6, 600, 500]]); await p.toca('Move', [[6, 500, 400]]); await p.toca('End');
  assert.equal((await p.ops()).length, 1, 'la mano que sujeta el lápiz');
  await sleep(1000);
  await p.raya([[600, 500], [500, 400]]); assert.equal((await p.ops()).length, 2, 'al dejar el lápiz, el dedo vuelve');
  const { mouse } = p.page, go = async (x, y) => { const q = at(x, y); await mouse.move(q.x, q.y, { steps: 4 }); };
  await go(100, 300); await mouse.down(); await go(300, 350); await mouse.up();
  await go(100, 400); await mouse.down({ button: 'right' }); await go(300, 450); await mouse.up({ button: 'right' });
  await go(100, 500); await mouse.down({ button: 'middle' }); await go(300, 550); await mouse.up({ button: 'middle' });
  const ops = await p.ops(); assert.equal(ops.length, 4); cerca(ops[2].pts.at(-1), 350, 3); cerca(ops[3].pts.at(-1), 450, 3);
  await p.igual();
});

test('con el teclado: se mueve con las flechas, se apoya con el espacio, y todo lo demás con el tabulador', O, async (t) => {
  const p = await abrir(t, { width: 1100, height: 650, touch: false }); if (!p) return;
  const { keyboard } = p.page;
  await p.page.locator('.li-campo').focus();
  await keyboard.press('Space'); await keyboard.down('ArrowRight'); await sleep(500); await keyboard.up('ArrowRight'); await keyboard.press('Space');
  let ops = await p.ops();
  assert.equal(ops.length, 1); assert.ok(ops[0].done); assert.ok(ops[0].pts.at(-2) > 430, `${ops[0].pts}`); cerca(ops[0].pts.at(-1), 300, 1);
  await keyboard.down('ArrowDown'); await sleep(300); await keyboard.up('ArrowDown');
  assert.equal((await p.ops()).length, 1, 'con el lápiz levantado solo se mueve');
  await keyboard.press('Control+z'); assert.equal((await p.ops()).length, 0);
  await keyboard.press('Tab'); for (let k = 0; k < 4; k += 1) await keyboard.press('ArrowRight');
  assert.equal(await p.page.evaluate(() => document.activeElement.dataset.v), 'goma');
  await keyboard.press('Tab'); await keyboard.press('ArrowRight'); assert.equal(await p.page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Gordo');
  await p.page.locator('.li-campo').focus(); await keyboard.press('Space'); await keyboard.press('Space');
  ops = await p.ops(); assert.deepEqual([ops[0].c, ops[0].g, ops[0].pts.length], [ERASER, 2, 2]);
  // las letras, por si alguien las quiere: están en el rótulo de cada botón
  for (const [key, id] of [['r', 'recta'], ['c', 'redondel'], ['b', 'cubo'], ['g', 'goma'], ['L', 'lapiz']]) { await keyboard.press(key); assert.equal(await p.page.locator('.es-utiles [aria-checked=true]').getAttribute('data-v'), id, key); }
  await keyboard.press('1'); assert.equal(await p.page.locator('.es-grosores [aria-checked=true]').getAttribute('data-v'), '0');
  await keyboard.press('z'); assert.equal((await p.ops()).length, 0);
  // una línea: se apoya en una punta, se va a la otra y se levanta
  await keyboard.press('r'); await keyboard.press('Enter'); await keyboard.down('ArrowLeft'); await sleep(400); await keyboard.up('ArrowLeft'); await keyboard.press('Enter');
  ops = await p.ops(); assert.equal(ops.length, 1); assert.equal(ops[0].pts.length, 4); assert.equal(ops[0].pts[1], ops[0].pts[3]);
  await p.igual();
});

test('línea recta y círculo: se ven mientras se colocan, y llegan de una vez al soltar', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  await p.pulsa('[data-v=recta]'); await p.raya([[100, 100], [250, 200], [400, 112]], { sigue: true });
  assert.equal((await p.ops()).length, 0, 'hasta que no se suelta no es nada'); assert.ok(await p.page.evaluate(() => { const c = document.querySelectorAll('.li-lienzo .li-hoja canvas')[1]; return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v); }), 'pero se ve');
  await p.toca('End');
  let ops = await p.ops(); assert.equal(ops.length, 1); assert.equal(ops[0].pts.length, 4, 'dos puntos'); cerca(ops[0].pts[0], 100, 3); cerca(ops[0].pts[2], 400, 3); assert.equal(ops[0].pts[1], ops[0].pts[3], 'casi tumbada es tumbada');
  await p.raya([[100, 300], [200, 500]]); ops = await p.ops(); cerca(ops[1].pts[2], 200, 3); cerca(ops[1].pts[3], 500, 3);
  await p.pulsa('[data-v=redondel]'); await p.raya([[500, 350], [500, 230]]);
  ops = await p.ops(); const { pts } = ops[2]; for (let i = 0; i < pts.length; i += 2) cerca(Math.hypot(pts[i] - 500, pts[i + 1] - 350), 120, 4.5); assert.deepEqual(pts.slice(0, 2), pts.slice(-2), 'cierra');
  await p.toca('Start', [[1, 700, 100]]); await p.toca('End'); assert.equal((await p.ops()).length, 3, 'un toque, sin tamaño, no es nada');
  await p.pulsa('[title=Amarillo]'); assert.equal(await p.page.locator('.es-utiles [aria-checked=true]').getAttribute('data-v'), 'redondel', 'cambiar de color no cambia de útil');
  await p.pulsa('[data-v=cubo]'); await p.toca('Start', [[1, 500, 350]]); await p.toca('End'); await p.igual();
  assert.equal(await p.color('mira', 450, 350), '#FFD21A'); assert.equal(await p.color('mira', 650, 350), 'papel', 'el círculo no tiene rendijas');
  await p.pulsa('[data-act=deshacer]'); await p.pulsa('[data-act=deshacer]'); assert.equal((await p.ops()).length, 2, 'se deshace entero'); await p.igual();
});

/** El ratón, en medidas de la lámina. */
async function raton(p) { const at = await p.hoja(), { mouse } = p.page; return { mouse, ir: async (x, y, steps = 6) => { const q = at(x, y); await mouse.move(q.x, q.y, { steps }); }, clic: async () => { await mouse.down(); await mouse.up(); } }; }

/**
 * Un gesto en el panel táctil con la hora de cada paso apuntada, para que no dependa de lo que tarde en mandarlo un ordenador cargado:
 * panel(p).en(x, y).clic().va(x, y).espera(300).pulsa().va(x, y).suelta().sale(x, y).ya()
 */
function panel(p) {
  const list = []; let ms = 0, at = [0, 0];
  const add = (type, pass, x = at[0], y = at[1]) => { ms += pass; at = [x, y]; list.push([ms, type, x, y]); return g; }, g = {
    en: (x, y) => add('pointermove', 16, x, y), pulsa: () => add('pointerdown', 40), suelta: (pass = 80) => add('pointerup', pass), clic: () => g.pulsa().suelta(), sale: (x, y) => add('pointerleave', 16, x, y), espera(pass) { ms += pass; return g; },
    va(x, y, steps = 12) { const [x0, y0] = at; for (let i = 1; i <= steps; i += 1) add('pointermove', 16, x0 + ((x - x0) * i) / steps, y0 + ((y - y0) * i) / steps); return g; },
    ya: () => p.page.evaluate(async (steps) => {
      const campo = document.querySelector('.li-campo'), b = campo.querySelector('.li-hoja').getBoundingClientRect(), k = b.width / 800, from = performance.now();
      for (const [when, type, x, y] of steps) {
        const e = new PointerEvent(type, { bubbles: type !== 'pointerleave', cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointerdown' || type === 'pointerup' ? 0 : -1, clientX: b.left + x * k, clientY: b.top + y * k });
        Object.defineProperty(e, 'timeStamp', { value: from + when }); campo.dispatchEvent(e);
      }
      return document.querySelector('.li-cursor').classList.contains('es-suelto');      // ¿se ha quedado el lápiz apoyado?
    }, list),
  };
  return g;
}

test('con el panel de un portátil: un clic apoya el lápiz, se dibuja sin pulsar nada y otro clic lo levanta', O, async (t) => {
  const p = await abrir(t, { width: 1366, height: 657, touch: false }); if (!p) return;
  const { mouse, ir, clic } = await raton(p), nota = () => p.page.evaluate(() => { const n = document.querySelector('.li-nota'); return n.hidden ? '' : n.textContent; }), suelto = () => p.page.evaluate(() => document.querySelector('.li-cursor').classList.contains('es-suelto'));
  await ir(100, 300); assert.match(await nota(), /Un clic/, 'se dice al llegar'); await ir(120, 320); assert.equal((await p.ops()).length, 0, 'levantado no pinta');
  await ir(100, 300); await clic(); assert.ok(await suelto()); await ir(400, 320); assert.match(await nota(), /Otro clic/, 'mientras esté apoyado, se sabe cómo levantarlo'); await ir(500, 200); await clic(); assert.equal(await suelto(), false); assert.equal(await nota(), ''); await ir(700, 500);
  let ops = await p.ops(); assert.equal(ops.length, 1); assert.ok(ops[0].done); cerca(ops[0].pts[0], 100, 3); cerca(ops[0].pts.at(-2), 500, 3); cerca(ops[0].pts.at(-1), 200, 3);
  await ir(100, 400); await mouse.down(); await ir(300, 450); await mouse.up(); assert.equal(await suelto(), false); await ir(600, 500); ops = await p.ops(); assert.equal(ops.length, 2, 'arrastrar es un trazo de los de siempre'); cerca(ops[1].pts.at(-2), 300, 4);
  await ir(600, 100); await clic(); await clic(); ops = await p.ops(); assert.deepEqual([ops.length, ops[2].pts.length, ops[2].done], [3, 2, true], 'dos clics, un punto');
  await ir(600, 300); await clic(); await ir(700, 300); await p.page.hover('.es-utiles [data-v=goma]'); ops = await p.ops(); assert.equal(ops.length, 4); assert.ok(ops[3].done, 'al salir de la hoja se levanta');
  await ir(100, 500); await clic(); await ir(300, 500); await p.page.keyboard.press('Escape'); await ir(500, 550); ops = await p.ops(); assert.ok(ops[4].done); cerca(ops[4].pts.at(-2), 300, 4);
  await ir(100, 550); await clic(); await ir(300, 550); await p.page.keyboard.press('z'); await ir(500, 580); assert.equal((await p.ops()).length, 5, 'deshacer a medias lo quita entero, y ya no pinta');
  // dos dedos en el panel: ni agrandan ni mueven la página, y su toque vale por un clic
  assert.equal(await p.page.evaluate(() => document.querySelector('.li-hoja').dispatchEvent(new WheelEvent('wheel', { deltaX: -80, bubbles: true, cancelable: true }))), false);
  await ir(700, 100); await mouse.down({ button: 'right' }); await mouse.up({ button: 'right' }); await ir(700, 250); await clic(); ops = await p.ops(); assert.equal(ops.length, 6); cerca(ops[5].pts.at(-1), 250, 3);
  await p.igual();
});

test('con el panel: un botón duro sigue siendo un clic, y el «toque y arrastre» del sistema no levanta el lápiz', O, async (t) => {
  const p = await abrir(t, { width: 1366, height: 657, touch: false }); if (!p) return;
  assert.ok(await panel(p).en(100, 100).pulsa().en(103, 101).suelta(600).ya(), 'ni lo que tarda ni un pelo de movimiento cambian nada');
  assert.equal(await panel(p).va(400, 100).espera(600).pulsa().en(402, 102).suelta(400).ya(), false);
  let ops = await p.ops(); assert.equal(ops.length, 1); cerca(ops[0].pts.at(-2), 400, 3, 'el temblor del clic no mancha');
  // un toque y, enseguida, el dedo otra vez en el panel, moviéndose: el sistema lo cuenta como un segundo clic que arrastra
  assert.ok(await panel(p).en(100, 300).clic().pulsa().va(300, 300).suelta().ya(), 'sigue apoyado'); assert.equal(await panel(p).en(300, 300).va(500, 350).espera(550).clic().va(600, 500).ya(), false);
  ops = await p.ops(); assert.equal(ops.length, 2, 'un solo trazo'); assert.ok(ops[1].done); cerca(ops[1].pts.at(-2), 500, 3); assert.ok(ops[1].pts.some((v, i) => i % 2 === 0 && v > 150 && v < 280), 'y lo del medio también está');
  // y si acaba arrastrando, al soltar se levanta
  assert.equal(await panel(p).en(100, 450).clic().va(200, 450).espera(550).pulsa().va(400, 480).suelta().ya(), false); ops = await p.ops(); assert.equal(ops.length, 3); cerca(ops[2].pts.at(-2), 400, 4);
  await p.igual();
});

test('con el panel: si se cuela una raya al ir a por un color, Deshacer quita solo esa; y a la siguiente, el trazo', O, async (t) => {
  const p = await abrir(t, { width: 1366, height: 657, touch: false }); if (!p) return;
  const deshacer = () => p.page.click('[data-act=deshacer]'), fin = async () => (await p.ops()).at(-1).pts.slice(-2), aviso = () => p.page.evaluate(() => { const nota = document.querySelector('.li-nota'); return nota.hidden ? '' : nota.textContent; });
  await panel(p).en(300, 100).clic().va(600, 100).va(600, 400).espera(300).va(300, 420).espera(300).va(20, 380).sale(-20, 375).ya();
  const [entero] = await p.ops(); assert.ok(entero.done); assert.ok(entero.pts.at(-2) < 0, 'llega hasta el borde');
  assert.match(await aviso(), /Deshacer/); await p.page.click('.es-colores [data-v="3"]'); assert.match(await aviso(), /Deshacer/, 'que dé tiempo a leerlo'); await p.igual();
  assert.equal(await p.page.evaluate(() => window.mira.drawing.ops.length), 1);
  // a quien mira se le quita solo ese trozo: lo demás no se borra ni un momento
  await p.page.evaluate(() => { const [base] = window.mira.el.querySelectorAll('canvas'), k = base.width / 800, out = window.vistos = []; (function look() { out.push(base.getContext('2d').getImageData(Math.round(450 * k), Math.round(100 * k), 1, 1).data[3]); if (out.length < 40) requestAnimationFrame(look); })(); });
  await deshacer(); assert.equal(await aviso(), '', 'ya está hecho: que no lo pulse otra vez'); let [x, y] = await fin(); cerca(x, 300, 2); cerca(y, 420, 2); assert.equal((await p.ops()).length, 1);
  await p.page.waitForFunction(() => window.vistos.length === 40); assert.deepEqual(await p.page.evaluate(() => [...new Set(window.vistos)]), [255]);
  await p.igual(); assert.equal(await p.color('mira', 200, 405), 'papel'); assert.equal(await p.color('mira', 450, 100), '#241F33');
  await deshacer(); [x, y] = await fin(); cerca(x, 600, 2); cerca(y, 400, 2); await p.igual();
  await deshacer(); assert.equal((await p.ops()).length, 0, 'y a la tercera, entero'); await p.igual();
  // si no se paró, si se ha hecho con el botón pulsado o si solo se paró al final, se quita de una vez: deshacer siempre quita algo que se ve
  const una = async (gesto, why) => { assert.equal(await gesto.ya(), false); assert.equal((await p.ops()).length, 1); await deshacer(); assert.equal((await p.ops()).length, 0, why); };
  await una(panel(p).en(100, 300).clic().va(500, 300).clic(), 'sin pararse');
  await una(panel(p).en(100, 300).pulsa().va(300, 300).espera(300).va(500, 300).suelta(), 'con el botón pulsado');
  await una(panel(p).en(100, 300).clic().va(500, 300).espera(300).en(505, 303).clic(), 'parándose al final');
  await p.igual();
});

test('«Tengo ratón»: se dibuja con el botón pulsado y un clic es un punto; y ese ordenador lo recuerda', O, async (t) => {
  const p = await abrir(t, { width: 1366, height: 657, touch: false }); if (!p) return;
  const { mouse, ir, clic } = await raton(p), button = p.page.locator('[data-act=raton]');
  assert.equal(await button.isVisible(), true); assert.equal(await button.getAttribute('aria-pressed'), 'false');
  await button.click(); assert.equal(await button.getAttribute('aria-pressed'), 'true');
  await ir(100, 100); await clic(); await ir(300, 100); let ops = await p.ops(); assert.deepEqual([ops.length, ops[0].pts.length, ops[0].done], [1, 2, true]);
  await ir(100, 200); await mouse.down(); await ir(300, 200); await mouse.up(); await ir(500, 200); ops = await p.ops(); assert.equal(ops.length, 2); cerca(ops[1].pts.at(-2), 300, 4);
  const again = await p.page.evaluate(async () => { const { mountLienzo, hasMouse } = await import('/js/views/dibuja/lienzo.js'), box = document.createElement('div'); box.style.cssText = 'width:900px;height:500px'; document.body.append(box); const other = mountLienzo(box), on = box.querySelector('[data-act=raton]').getAttribute('aria-pressed'); other.destroy(); box.remove(); return [on, hasMouse()]; }); assert.deepEqual(again, ['true', true]);
  // la línea y el círculo, siempre de las dos maneras
  await p.page.click('[data-v=recta]'); await ir(100, 560); await clic(); await ir(700, 580); await clic(); await ir(400, 400); ops = await p.ops(); assert.equal(ops.length, 3); assert.equal(ops[2].pts.length, 4); cerca(ops[2].pts[2], 700, 3);
  await ir(100, 50); await mouse.down(); await ir(300, 200); await mouse.up(); assert.equal((await p.ops()).length, 4);
  await button.click(); assert.equal(await p.page.evaluate(() => localStorage.getItem('tg:clasicos:dibuja:raton')), '0');
  // el cubo: dos toques seguidos no rellenan dos veces
  await p.page.click('[data-v=cubo]'); await ir(700, 400); await clic(); await clic(); assert.equal((await p.ops()).filter(({ k }) => k === 'fill').length, 1);
  await p.igual();
});

test('con el puntero: el útil va en la punta, y el espacio y el intro se dejan pasar', O, async (t) => {
  const p = await abrir(t, { width: 1366, height: 657, touch: false }); if (!p) return;
  const { mouse, ir } = await raton(p), punta = () => p.page.evaluate(() => { const c = document.querySelector('.li-cursor'), b = c.getBoundingClientRect(), a = c.querySelector('.li-aro').getBoundingClientRect(); return { hidden: c.hidden, x: b.x, y: b.y, ancho: a.width, util: !c.querySelector('.li-util').hidden }; });
  await p.page.evaluate(() => { window.pasan = []; document.addEventListener('keydown', (e) => { if (!e.defaultPrevented) window.pasan.push(e.key); }); });
  await ir(400, 300); const at = (await p.hoja())(400, 300), k = (await p.page.locator('.li-lienzo .li-hoja').boundingBox()).width / 800; let c = await punta();
  assert.equal(c.hidden, false); assert.ok(c.util); cerca(c.x, at.x, 1); cerca(c.y, at.y, 1); cerca(c.ancho, 18 * k, 1, 'el grosor de verdad');
  await p.page.keyboard.press('3'); await p.page.click('[data-v=goma]'); await ir(300, 300); c = await punta(); cerca(c.ancho, 54 * k, 1);
  await p.page.click('.es-grosores [data-v="2"]'); await ir(310, 300); cerca((await punta()).ancho, 100 * k, 1);
  await p.page.click('[title=Rojo]'); await ir(300, 200); await mouse.down(); await ir(500, 200); await mouse.up();
  await p.page.keyboard.press('Space'); await p.page.keyboard.press('Enter'); assert.equal((await p.ops()).length, 1, 'el espacio no dibuja'); assert.deepEqual(await p.page.evaluate(() => window.pasan.filter((key) => key === ' ' || key === 'Enter')), [' ', 'Enter']);
  await p.page.keyboard.press('ArrowRight'); await p.page.keyboard.press('Space'); await p.page.keyboard.press('Space'); assert.equal((await p.ops()).length, 2, 'con las flechas, sí');
  await p.page.hover('[data-act=deshacer]'); assert.equal(await p.page.evaluate(() => document.querySelector('.li-cursor').hidden), true);
  await p.igual();
});

test('en un ordenador, útiles y colores van juntos a un lado, y la hoja ocupa todo el alto', O, async (t) => {
  const p = await abrir(t, { width: 1366, height: 657, touch: false }); if (!p) return;
  for (const [width, height, w, h] of [[1366, 657, 1050, 590], [1366, 657, 960, 560], [1920, 969, 1560, 880], [1280, 600, 900, 520]]) {
    await p.page.setViewportSize({ width, height });
    await p.page.evaluate(([a, b]) => { document.querySelector('#mira').hidden = true; Object.assign(document.body.style, { gridTemplateColumns: `${a}px`, gridTemplateRows: `${b}px`, placeContent: 'center' }); }, [w, h]); await colocada(p);
    const got = await p.page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect(), hueco = box(document.querySelector('.li-lienzo')), hoja = box(document.querySelector('.li-lienzo .li-hoja')), all = [...document.querySelectorAll('.li-lienzo button')].filter((b) => !b.closest('[hidden]')).map((b) => [b.title, box(b)]);
      return { cls: document.querySelector('.li-mesa').className, hoja: hoja.height, hueco: hueco.height, fuera: all.filter(([, r]) => r.right > hoja.left || r.left < hueco.left - 5 || r.top < hueco.top - 5 || r.bottom > hueco.bottom + 5 || Math.min(r.width, r.height) < 43.5).map(([title]) => title), n: all.length };
    });
    assert.match(got.cls, /es-lado\b/, `${w}×${h}: ${got.cls}`); assert.deepEqual(got.fuera, []); assert.equal(got.n, 23); assert.ok(got.hoja > got.hueco * 0.97, `${w}×${h}: la hoja, ${got.hoja} de ${got.hueco}`);
  }
  assert.deepEqual(p.fallos, []);
});

test('el cubo rellena el hueco que se toca; en la hoja vacía, la hoja', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  await p.pulsa('[data-v=lapiz]'); await p.raya([[200, 150], [600, 150], [600, 450], [200, 450], [200, 160]]);
  await p.pulsa('[data-v="6"][title=Verde]'); await p.pulsa('[data-v=cubo]');
  await p.toca('Start', [[1, 400, 300]]); assert.equal((await p.ops()).length, 1, 'al tocar aún no'); await p.toca('End');
  assert.deepEqual((await p.ops()).map((op) => op.k), ['stroke', 'fill']);
  await p.igual();
  for (const who of ['lienzo', 'mira']) { assert.equal(await p.color(who, 300, 400), '#27A648'); assert.equal(await p.color(who, 100, 100), 'papel'); }
  await p.pulsa('[data-act=deshacer]'); assert.equal(await p.color('lienzo', 300, 400), 'papel'); await p.igual(); assert.equal(await p.color('mira', 300, 400), 'papel');
  await p.pulsa('[data-act=deshacer]'); await p.pulsa('[data-v=cubo]'); await p.toca('Start', [[1, 400, 300]]); await p.toca('End');
  assert.deepEqual((await p.ops()).map((op) => op.k), ['paper']);
  await p.pulsa('[data-v=goma]'); await p.raya([[100, 100], [700, 100]]); assert.equal(await p.color('lienzo', 400, 100), 'papel', 'la goma no deja rastro blanco');
  await p.igual();
});

test('si el color se sale por un hueco se avisa, y Deshacer lo arregla; y si el lápiz se queda apoyado sin moverse, también se dice', O, async (t) => {
  const p = await abrir(t, { width: 1366, height: 657, touch: false }); if (!p) return;
  const aviso = () => p.page.evaluate(() => { const nota = document.querySelector('.li-nota'); return nota.hidden ? '' : nota.textContent; }), clic = async (x, y) => { const at = await p.hoja(), q = at(x, y); await p.page.mouse.click(q.x, q.y); };
  await panel(p).en(300, 200).pulsa().va(300, 450).va(550, 450).va(550, 150).va(380, 150).suelta().ya();
  await p.page.click('[data-v=cubo]'); await clic(420, 300); assert.match(await aviso(), /hueco/); await p.page.click('[data-act=deshacer]'); assert.equal(await aviso(), ''); assert.equal((await p.ops()).length, 1);
  await p.page.click('[data-v=lapiz]');
  for (let k = 0; k < 3; k += 1) await panel(p).en(620, 200 + 60 * k).clic().va(740, 200 + 60 * k).clic().ya();
  await panel(p).en(620, 500).clic().va(700, 500).ya(); assert.equal(await aviso(), '', 'ya lo sabe'); await p.page.waitForFunction(() => /Otro clic/.test(document.querySelector('.li-nota:not([hidden])')?.textContent ?? ''));
  await panel(p).en(700, 500).clic().ya(); assert.equal(await aviso(), '');
  await p.igual(); assert.deepEqual(p.fallos, []);
});

test('rellenar y deshacer sin parar no atasca a quien mira: se junta, y acaba igual', O, async (t) => {
  const p = await abrir(t, { width: 1366, height: 657, touch: false }); if (!p) return;
  const got = await p.page.evaluate(async () => {
    const { mira, tinta } = window, w = tinta.createWriter(), base = mira.el.querySelector('canvas').getContext('2d'), wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
    let log = '', wiped = 0; const clear = base.clearRect.bind(base); base.clearRect = (...a) => { wiped += 1; clear(...a); };
    const put = (d) => { if (!mira.feed(log.length, d)) throw new Error('falta algo'); log += d; };
    put(w.begin(0, 1, 100, 100) + w.point(700, 100) + w.lift());
    for (let k = 0; k < 16; k += 1) { put(w.fill(3 + (k % 5), 400, 300) + w.undo()); await wait(60); }
    const had = mira.have === log.length; put(w.fill(6, 400, 300)); mira.finish();
    return { had, same: mira.drawing.log === log, wiped, ops: mira.drawing.ops.map((op) => op.k) };
  });
  assert.deepEqual([got.had, got.same, got.ops], [true, true, ['stroke', 'fill']]); assert.ok(got.wiped <= 8, `${got.wiped} veces de cero`); assert.deepEqual(p.fallos, []);
});

test('el borde de un relleno va liso: ni escalones ni un filo claro junto a la raya', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { claros, salto } = await p.page.evaluate(() => {
    const { tinta, lamina } = window, w = tinta.createWriter(), puntos = [[60, 200], [420, 170], [400, 60], [70, 75], [60, 200]];
    let log = w.begin(3, 0, ...puntos[0]);
    for (let i = 1; i < puntos.length; i += 1) for (let j = 1; j <= 12; j += 1) log += w.point(...[0, 1].map((n) => puntos[i - 1][n] + ((puntos[i][n] - puntos[i - 1][n]) * j) / 12));
    const c = lamina.thumbEl(`${log}${w.lift()}${w.fill(9, 200, 120)}${w.fill(7, 700, 500)}`, { width: 1600 }), { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height), borde = [];
    let light = 0; for (let i = 0; i < data.length; i += 4) light += data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 230;
    for (let x = 240; x < 800; x += 1) { let y = 440; while (data[(y * c.width + x) * 4] < 160) y -= 1; borde.push(y); }      // por debajo de la raya inclinada
    return { claros: light, salto: Math.max(...borde.slice(4).map((y, i) => Math.abs(y - borde[i]))) };
  });
  assert.equal(claros, 0); assert.ok(salto <= 1, `en cuatro puntos, salta ${salto}`);
});

test('hoja nueva: se pregunta, y si ha sido sin querer se deshace', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  assert.equal(await p.page.locator('[data-act=hoja]').isDisabled(), true, 'en blanco no hay nada que quitar'); assert.equal(await p.page.locator('[data-act=deshacer]').isDisabled(), true);
  await p.raya([[100, 100], [600, 500]]);
  await p.pulsa('[data-act=hoja]'); assert.equal(await p.page.locator('.li-pregunta').isVisible(), true); assert.equal((await p.ops()).length, 1);
  await p.pulsa('[data-act=hoja-no]'); assert.equal(await p.page.locator('.li-pregunta').isVisible(), false); assert.equal((await p.ops()).length, 1);
  await p.pulsa('[data-act=hoja]'); await p.pulsa('[data-act=hoja-si]');
  assert.equal(await p.page.evaluate(() => window.tinta.isBlank(window.lienzo.drawing.ops)), true); await p.igual(); assert.equal(await p.color('mira', 350, 300), 'papel');
  await p.pulsa('[data-act=deshacer]'); assert.notEqual(await p.color('lienzo', 350, 300), 'papel');
  await p.pulsa('[data-act=hoja]'); await p.raya([[100, 500], [300, 500]]); assert.equal(await p.page.locator('.li-pregunta').isVisible(), false, 'si se sigue dibujando, era que no');
  await p.igual();
});

test('quieto no se dibuja, y al volver a montar con lo que había se sigue', O, async (t) => {
  const w = createWriter(), half = w.begin(4, 2, 100, 100) + w.point(300, 200), p = await abrir(t, { log: half }); if (!p) return;
  assert.deepEqual((await p.ops()).map((op) => op.done), [true], 'el trazo que se cortó a medias se queda como iba');
  await p.raya([[400, 100], [600, 300]], { sigue: true });
  await p.page.evaluate(() => window.lienzo.set({ locked: true })); await p.toca('Move', [[1, 700, 500]]); await p.toca('End');
  await p.raya([[100, 500], [300, 500]]);
  let ops = await p.ops(); assert.equal(ops.length, 2); assert.ok(ops[1].done); cerca(ops[1].pts.at(-1), 300, 4);
  assert.equal(await p.page.locator('.li-lienzo .li-boton:enabled').count(), 0);
  await p.page.evaluate(() => window.lienzo.set({ locked: false })); await p.raya([[100, 500], [300, 500]]); assert.equal((await p.ops()).length, 3);
  await p.igual();
  await p.page.evaluate(() => { window.lienzo.load(''); }); ops = await p.ops(); assert.equal(ops.length, 0, 'la ha borrado el profe');
  assert.deepEqual(p.fallos, []);
});

test('la tinta se acaba: se avisa, no se rompe nada, y se puede deshacer', O, async (t) => {
  const w = createWriter(), few = LIMITS.orders - 101; let log = ''; for (let k = 0; k < few; k += 1) log += w.begin(k % 11, k % 3, 20 + (k * 37) % 760, 20 + (k * 53) % 560) + w.lift();
  const p = await abrir(t, { log }); if (!p) return;
  assert.equal((await p.ops()).length, few);
  for (let n = 0; n < 4; n += 1) await p.raya([[100, 550], [300, 550]]);
  const { length } = await p.ops(); assert.equal(length, few + 2, 'dos más, y ya');
  assert.match(await p.page.locator('.li-nota').textContent(), /acabado la tinta/);
  await p.pulsa('[data-act=deshacer]'); assert.equal((await p.ops()).length, length - 1);
  await p.igual();
});

test('se repite a cámara rápida, y la miniatura', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  await p.raya([[100, 100], [400, 100], [400, 400]]); await p.raya([[600, 200], [650, 500]]); await p.igual();
  const got = await p.page.evaluate(async () => {
    const { mira, lamina, lienzo } = window, [base] = mira.el.querySelectorAll('canvas'), read = () => base.getContext('2d').getImageData(0, 0, base.width, base.height).data, ink = (data) => { let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i] > 0; return n; };
    const whole = read(), t0 = performance.now(), end = mira.replay({ ms: 900 }), half = await new Promise((ok) => { setTimeout(() => ok(ink(read())), 450); }), done = await end, took = performance.now() - t0, again = read();
    const cut = mira.replay({ ms: 5000 }); await new Promise((ok) => { setTimeout(ok, 60); }); mira.finish(); const stopped = await cut;
    const mini = lamina.thumbEl(lienzo.drawing.log, { width: 120 });
    // pintar una raya a trozos o de una vez solo cambia, y apenas, el suavizado del borde
    return { all: ink(whole), half, done, took, off: whole.reduce((n, v, i) => n + (Math.abs(v - again[i]) > 60), 0), stopped, mini: ink(mini.getContext('2d').getImageData(0, 0, mini.width, mini.height).data) === mini.width * mini.height };
  });
  assert.equal(got.done, true); assert.equal(got.stopped, false); assert.ok(got.off < got.all * 0.03, `acaba igual que estaba: ${got.off} de ${got.all}`); assert.ok(got.half > 0 && got.half < got.all, `${got.half} de ${got.all}`); assert.ok(got.took > 800, `${got.took}`); assert.ok(got.mini);
  assert.deepEqual(p.fallos, []);
});

for (const [name, clases] of [['', ''], [' · letra grande', 'large-text'], [' · letra fácil de leer', 'dyslexia'], [' · contraste alto', 'high-contrast']]) test(`en todos los tamaños cabe entero y se toca bien${name}`, O, async (t) => {
  const p = await abrir(t, { clases }); if (!p) return;
  for (const [width, height] of [[304, 420], [320, 480], [360, 560], [390, 664], [844, 330], [820, 1100], [1366, 640]]) {
    await p.page.setViewportSize({ width, height });
    await p.page.evaluate(() => { document.querySelector('#mira').hidden = true; Object.assign(document.body.style, { gridTemplateColumns: '100%', gridTemplateRows: '100%' }); }); await colocada(p);
    const bad = await p.page.evaluate(() => {
      const out = [], box = (e) => e.getBoundingClientRect(), all = [...document.querySelectorAll('.li-lienzo button')].filter((b) => !b.closest('[hidden]')), hoja = box(document.querySelector('.li-lienzo .li-hoja'));
      for (const b of [...all, document.querySelector('.li-lienzo .li-hoja')]) { const r = box(b); if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`${b.title || 'la hoja'} se sale`); }
      for (const b of all) { const r = box(b); if (Math.min(r.width, r.height) < 43.5) out.push(`${b.title} mide ${r.width.toFixed(0)}×${r.height.toFixed(0)}`); if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`${b.title} está tapado`); if (r.bottom > hoja.top + 1 && r.top < hoja.bottom - 1 && r.right > hoja.left + 1 && r.left < hoja.right - 1) out.push(`${b.title} pisa la hoja`); }
      if (hoja.width < Math.min(innerWidth * 0.45, 260)) out.push(`la hoja mide ${hoja.width}`);
      return out;
    });
    assert.deepEqual(bad, [], `${width}×${height}`);
  }
  await p.raya([[100, 100], [600, 500]]); await p.pulsa('[data-act=hoja]');
  assert.ok(await p.page.evaluate(() => { const q = document.querySelector('.li-pregunta').getBoundingClientRect(), s = document.querySelector('.li-campo').getBoundingClientRect(); return q.left >= s.left - 1 && q.right <= s.right + 1 && q.top >= s.top - 1 && q.bottom <= s.bottom + 1; }), 'la pregunta cabe en la hoja');
  assert.deepEqual(p.fallos, []);
});
