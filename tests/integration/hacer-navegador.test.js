// Poner el reloj y pagar en un navegador de verdad, con gestos de verdad (docs/HACER.md §7-§9): ratón, dedo y teclado; que quepan, que nada tape nada y
// que la página no diga la respuesta antes de tiempo. Sin Playwright se salta (PLAYWRIGHT_DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { HAND_MADE } from '../hacer-kit.js';
import { abrir, muestra, OPTS } from '../navegador-kit.js';
import { privateRoom, startOnlineServer, waitPhase, waitRoom } from '../rt-kit.js';

const PACKS = [{ id: 'alfa', handsQuestions: HAND_MADE }, { id: 'beta' }];
const [CLOCK, PAY, DIGITAL, CHANGE, FEWEST, LATER] = HAND_MADE.map((q) => q.id);

/** Una partida en la que salen justo esas preguntas, en ese orden, ya abierta por la primera. */
async function partida(t, ids, opts = {}) {
  const srv = await startTestServer({ packs: PACKS });
  t.after(() => srv.close());
  const ana = await srv.registerUser({ grade: 5 }), { questions, packs } = srv.services, pick = questions.pickQuestions, sent = [];
  if (opts.guide) srv.db.prepare('UPDATE users SET equipped_guide = ? WHERE id = ?').run(opts.guide, ana.id);
  questions.pickQuestions = (o) => { const id = ids.find((one) => !o.excludeIds?.includes(one)); return id ? [packs.get('alfa').questions.find((q) => q.id === id)] : pick(o); };
  const page = await abrir(t, srv, ana, '#/', opts); if (!page) return {};
  page.on('request', (r) => { if (/\/answer$/.test(r.url())) sent.push(r.postDataJSON().answer); });
  await page.waitForFunction(() => document.querySelector('#app')?.children.length);
  if (opts.large) await page.evaluate(() => document.documentElement.classList.add('large-text'));
  await page.evaluate(async () => { const { startGame } = await import('/js/core/launch.js'); await startGame({ path: '/jugar', navigate: (to) => { location.hash = `#${to}`; } }, { mode: 'classic', packIds: ['alfa'], difficulty: 1, count: 10 }); });
  const ready = (sel) => page.waitForFunction((s) => { const n = document.querySelector(s); return n?.getClientRects().length && !document.querySelector('.qcard.is-explained') && document.querySelector('.fmt__check:not([disabled])'); }, sel, { timeout: 20_000 });
  const next = async (sel) => { await page.waitForSelector('.qcard.is-explained', { timeout: 10_000 }); await page.waitForTimeout(700); await page.locator('.gplay__bottom > .btn:visible').last().click(); await ready(sel); };
  return { srv, page, sent, ready, next };
}
/** Un punto de la esfera: `minutes` es dónde (0 = arriba), y `r`, a qué parte del radio. */
const at = (page, minutes, r) => page.evaluate(([m, k]) => { const b = document.querySelector('.clk').getBoundingClientRect(), R = (b.width / 2) * (100 / 114) * k, a = (m / 60) * 2 * Math.PI; return { x: b.x + b.width / 2 + R * Math.sin(a), y: b.y + b.height / 2 - R * Math.cos(a) }; }, [minutes, r]);
const hands = (page) => page.evaluate(() => ({ n: Number(document.querySelector('.clk__slider--short').getAttribute('aria-valuenow')), says: document.querySelector('.clk__slider--long').getAttribute('aria-valuetext'), hand: document.querySelector('.clk').dataset.hand }));
const check = (page) => page.locator('.fmt__check').click();

/** El dedo, de verdad: con el protocolo del navegador, para que la página pueda desplazarse si nadie lo impide. */
async function finger(page) {
  const cdp = await page.context().newCDPSession(page), send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ id: i, ...p })) });
  return {
    send,
    async drag(points, { hold = false } = {}) { await send('touchStart', [points[0]]); for (const p of points.slice(1)) { await send('touchMove', [p]); await page.waitForTimeout(16); } if (!hold) await send('touchEnd', []); },
    async tap(p) { await send('touchStart', [p]); await send('touchEnd', []); },
  };
}
const arc = async (page, from, to, r, step = 2.5) => { const out = [], dir = Math.sign(to - from); for (let m = from; dir * (to - m) > 0; m += dir * step) out.push(await at(page, m, r)); return [...out, await at(page, to, r)]; };

test('el reloj, con el ratón: las agujas van engranadas, se cuentan las vueltas y se corrige lo que se ve', OPTS, async (t) => {
  const { page, sent, ready, next } = await partida(t, [CLOCK, LATER]); if (!page) return;
  await ready('.clk');
  assert.equal(await page.locator('.fmt__check').getAttribute('aria-disabled'), 'true', 'sin mover nada no se comprueba');
  const drag = async (points) => { await page.mouse.move(points[0].x, points[0].y); await page.mouse.down(); for (const p of points.slice(1)) await page.mouse.move(p.x, p.y); await page.mouse.up(); await page.waitForTimeout(200); };
  await drag(await arc(page, 0, 120, 0.84));
  assert.deepEqual(await hands(page), { n: 120, says: 'en el 12. Ahora, larga en el 12, corta en el 2', hand: 'long' }, 'dos vueltas de la larga son dos horas');
  await drag(await arc(page, 0, -20, 0.84));
  assert.equal((await hands(page)).n, 100, 'y hacia atrás también cruza las 12');
  await drag([await at(page, (100 / 720) * 60, 0.5), await at(page, 20, 0.5), await at(page, 26.5, 0.5)]);
  assert.equal((await hands(page)).n, 340, 'la corta cambia la hora y no los minutos');
  const face = await at(page, 20, 0.66);      // un toque en la esfera lleva la aguja elegida
  await page.locator('.clk__pick--long').click(); await page.mouse.click(face.x, face.y);
  assert.equal((await hands(page)).n, 320);
  assert.doesNotMatch(await page.evaluate(() => document.querySelector('.partida').innerHTML), /cinco y veinte(?!\.<)/i, 'la hora solo está en el enunciado');
  await check(page); await page.waitForSelector('.hnd-say.is-ok');
  assert.match(await page.locator('.hnd-say').innerText(), /¡Eso es! Las cinco y veinte/);
  await next('.clk');
  assert.equal((await hands(page)).says, 'las doce en punto', 'si hay que echar cuentas, se dice la hora');
  for (let i = 0; i < 3; i++) await page.locator('.clk__sign').last().click();
  await check(page); await page.waitForSelector('.hnd-say.is-bad');
  assert.match(await page.locator('.hnd-say').innerText(), /Has puesto las tres.*cuatro y media/s);
  assert.deepEqual(sent, [320, 180]); assert.deepEqual(page.fallos, []);
});

test('el reloj, con el dedo en un móvil pequeño: a las 12 se coge cada aguja, la página no se mueve y el segundo dedo no estorba', OPTS, async (t) => {
  const { page, ready } = await partida(t, [CLOCK], { width: 360, height: 640, hasTouch: true, isMobile: true }); if (!page) return;
  await ready('.clk');
  await page.evaluate(() => { document.body.style.minHeight = '1600px'; });      // aunque la página sea más larga que la pantalla
  const dedo = await finger(page), top = () => page.evaluate(() => scrollY);
  const box = await page.locator('.clk').boundingBox(); assert.ok(box.width >= 225, `el reloj es grande: ${box.width}`);
  await dedo.drag(await arc(page, 0, 20, 0.84));
  assert.equal((await hands(page)).n, 20, 'arriba del todo se coge la larga');
  await page.locator('.fmt__reset').click(); await page.waitForTimeout(100);
  await dedo.drag(await arc(page, 0, 25, 0.5));
  assert.equal((await hands(page)).n, 300, 'y un poco más abajo, la corta');
  await dedo.drag([...await arc(page, 0, 15, 0.84), { x: 350, y: 630 }]);
  assert.ok([315, 320, 325].includes((await hands(page)).n), 'soltar fuera vale lo que marca'); assert.equal(await top(), 0, 'sin mover la página');
  const before = (await hands(page)).n, a = await at(page, before % 60, 0.84), b = await at(page, (before % 60) + 10, 0.84), other = await at(page, 45, 0.3);
  await dedo.send('touchStart', [a]); await dedo.send('touchMove', [b]); await dedo.send('touchStart', [b, other]); await dedo.send('touchMove', [b, { x: other.x + 20, y: other.y + 30 }]); await dedo.send('touchEnd', []);
  assert.equal((await hands(page)).n, before + 10, 'el segundo dedo no hace nada');
  await dedo.drag([{ x: 180, y: 160 }, { x: 180, y: 120 }, { x: 180, y: 60 }]); await page.waitForTimeout(300);
  assert.ok(await top() > 0, 'fuera del reloj, la página sí se desplaza'); assert.deepEqual(page.fallos, []);
});

test('pagar: tocar, arrastrar, soltar fuera y quedarse sin monedas; y al corregir, qué sumaba y una forma buena', OPTS, async (t) => {
  const { page, sent, ready, next } = await partida(t, [PAY, FEWEST, CHANGE], { width: 390, height: 844, hasTouch: true }); if (!page) return;
  await ready('.pay-pile');
  const pile = (v) => page.locator(`.pay-pile[data-value="${v}"]`), group = (v) => page.locator(`.pay-group[data-value="${v}"]`), center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const have = () => page.locator('.pay__sum').innerText(), dedo = await finger(page), tray = await center(page.locator('.pay__tray'));
  await pile(200).click(); await dedo.tap(await center(pile(100)));
  assert.equal(await have(), 'Llevas 3 €');
  const slide = async (from, to) => dedo.drag([from, { x: from.x, y: from.y - 12 }, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, to]);
  await slide(await center(pile(20)), tray); assert.equal(await have(), 'Llevas 3,20 €', 'arrastrar a la bandeja la pone');
  await slide(await center(pile(20)), { x: 380, y: 30 }); assert.equal(await have(), 'Llevas 3,20 €', 'y soltarla en otro sitio, no');
  await slide(await center(group(200)), await center(pile(50))); assert.equal(await have(), 'Llevas 1,20 €', 'sacarla de la bandeja la quita');
  await page.waitForTimeout(100); await group(20).click(); await group(100).click(); assert.equal(await have(), 'Llevas 0 €');
  for (let i = 0; i < 4; i++) await pile(200).click({ force: true });
  assert.equal(await have(), 'Llevas 4 €', 'no salen más de las que hay'); assert.equal(await pile(200).getAttribute('aria-disabled'), 'true');
  await page.locator('.fmt__reset').click(); assert.equal(await have(), 'Llevas 0 €');
  for (const v of [200, 100, 20]) await pile(v).click();
  await check(page); await page.waitForSelector('.pay__way .piece');
  assert.match(await page.locator('.hnd-say').innerText(), /Has puesto 3,20 €\. Faltan 20 céntimos/);
  await next('.pay-pile');
  for (const v of [200, 20, 20, 20, 10, 10]) await pile(v).click();
  await check(page); await page.waitForSelector('.hnd-say.is-bad');
  await next('.pay-pile');
  for (const v of [100, 100, 20, 20]) await pile(v).click();
  await check(page); await page.waitForSelector('.register'); assert.match(await page.locator('.hnd-say').innerText(), /¡Eso es! 2,40 €, justo/);
  assert.deepEqual([sent[0], sent[2]], [[200, 100, 20], [100, 100, 20, 20]]); assert.deepEqual(page.fallos, []);
});

test('un dedo que tiembla o que aprieta despacio: cada toque cuenta una vez, ni cero ni dos', OPTS, async (t) => {
  const { page, ready, next } = await partida(t, [PAY, CLOCK], { width: 360, height: 640, hasTouch: true, isMobile: true }); if (!page) return;
  await ready('.pay-pile');
  const dedo = await finger(page), center = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  /** Pone el dedo, lo mueve `off` píxeles, vuelve y lo levanta a los `ms`. */
  const press = async (sel, off, ms) => { const p = await center(sel); await dedo.send('touchStart', [p]); for (const k of [off, -off * 0.7, off * 0.9]) await dedo.send('touchMove', [{ x: p.x + k, y: p.y + k * 0.5 }]); await page.waitForTimeout(ms); await dedo.send('touchEnd', []); await page.waitForTimeout(60); };
  const have = () => page.locator('.pay__sum').innerText(), pile = (v) => `.pay-pile[data-value="${v}"]`;
  await press(pile(20), 4, 30); assert.equal(await have(), 'Llevas 20 céntimos');
  await press(pile(20), 10, 60); assert.equal(await have(), 'Llevas 40 céntimos', 'si tiembla, también se pone');
  await press(pile(20), 2, 900); assert.equal(await have(), 'Llevas 60 céntimos', 'y si aprieta despacio');
  await press('.pay-group[data-value="20"]', 10, 700); assert.equal(await have(), 'Llevas 40 céntimos', 'y al quitarla');
  await page.waitForTimeout(450); await page.locator(pile(100)).evaluate((node) => node.click()); assert.equal(await have(), 'Llevas 1,40 €', 'el clic de un lector de pantalla');
  await dedo.tap(await center(pile(200))); await dedo.tap(await center(pile(200))); assert.equal(await have(), 'Llevas 5,40 €', 'dos toques seguidos, dos monedas');
  await check(page); await next('.clk');
  const hours = async () => (await hands(page)).n / 60, last = page.locator('.clk__sign').last();
  await last.evaluate((node) => node.setAttribute('data-mas', ''));
  await press('[data-mas]', 8, 60); assert.equal(await hours(), 1);
  await press('[data-mas]', 3, 380); assert.equal(await hours(), 2, 'despacio, pero una');
  await last.click(); assert.equal(await hours(), 3); await page.waitForTimeout(450); await last.evaluate((node) => node.click()); assert.equal(await hours(), 4);
  await last.focus(); await page.keyboard.press('Enter'); assert.equal(await hours(), 5, 'con el teclado');
  await press('[data-mas]', 2, 1000); assert.ok(await hours() >= 7, `si se deja apretado, sigue: ${await hours()}`); const stopped = await hours(); await page.waitForTimeout(400); assert.equal(await hours(), stopped, 'y al soltar se para');
  assert.deepEqual(page.fallos, []);
});

test('solo con el teclado: se pone el reloj de agujas, el digital y se paga', OPTS, async (t) => {
  const { page, sent, ready, next } = await partida(t, [CLOCK, DIGITAL, PAY]); if (!page) return;
  await ready('.clk');
  const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); }, focus = () => page.evaluate(() => document.activeElement.className);
  await page.locator('.clk__slider--short').focus(); await press(...Array(5).fill('ArrowUp'), 'Tab');
  assert.match(await focus(), /slider--long/); await press(...Array(4).fill('ArrowRight'));
  const now = await hands(page); assert.equal(now.n, 320); assert.match(now.says, /larga en el 4, corta entre el 5 y el 6/, 'dice cómo están las agujas, no la hora'); assert.doesNotMatch(now.says, /veinte|5:20/);
  await press('Enter'); await page.waitForSelector('.qcard.is-explained'); await next('.dig');
  await page.locator('.dig__spin--hour').focus(); await press('1', '7', 'ArrowRight', '3', '5');
  assert.equal(await page.locator('.dig__spin--hour').getAttribute('aria-valuetext'), '17'); assert.equal(await page.locator('.dig__spin--minute').getAttribute('aria-valuetext'), '35');
  await press('Enter'); await page.waitForSelector('.qcard.is-explained'); await next('.pay-pile');
  await page.locator('.pay-pile').first().focus(); await press('Enter', 'ArrowRight', '+', 'ArrowRight', 'ArrowRight', '+', '+', '+', '-');
  assert.equal(await page.locator('.pay__sum').innerText(), 'Llevas 3,40 €'); assert.match(await page.locator('.pay-group').first().getAttribute('aria-label'), /2 euros?.*Quitar/i);
  await check(page); await page.waitForSelector('.hnd-say.is-ok');
  assert.deepEqual(sent, [320, 1055, [200, 100, 20, 20]]); assert.deepEqual(page.fallos, []);
});

const SIZES = [[360, 640], [390, 844], [844, 390], [820, 1180], [1366, 768], [1920, 1080]];
/** Lo que se sale de la pantalla, lo que se queda pequeño y lo que el guía pisa. */
const look = (page) => page.evaluate(() => {
  const see = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && +getComputedStyle(e).opacity > 0.05), rect = (e) => e.getBoundingClientRect(), over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  const guide = see('.gu-posado > svg, .gu-posado .tg-lumi > svg, .gu-posado .tg-lumi-say').map(rect), parts = see('.clk, .dig__case, .clk__tools button, .dig__key, .pay__tray, .pay__purse, .hnd-say, .fmt__check, .pay__way, .register');
  const touch = see('.clk__sign, .clk__pick, .dig__key, .pay-pile, .fmt__check').map(rect), bottom = see('.gplay__bottom')[0], boxes = [see('.clk, .dig__case, .pay__purse')[0], see('.fmt__check, .gplay__bottom > .btn')[0]].filter(Boolean).map(rect);
  return { out: parts.filter((e) => { const r = rect(e); return r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1 || r.top < 0; }).map((e) => e.className?.baseVal ?? e.className), covered: parts.filter((e) => guide.some((g) => over(rect(e), g))).map((e) => e.className),
    small: touch.length ? Math.round(Math.min(...touch.map((r) => Math.min(r.width, r.height)))) : 44, scroll: document.documentElement.scrollHeight - innerHeight, clash: boxes.length === 2 && over(...boxes), big: Math.round(Math.max(0, ...see('.clk, .dig__case, .pay__purse').map((e) => rect(e).width))), bottom: !!bottom };
});
for (const [name, large] of [['', false], [' (letra grande)', true]]) test(`caben a la vista, grandes y sin que nada tape nada${name}`, { ...OPTS, timeout: 240_000 }, async (t) => {
  const { page, ready, next } = await partida(t, [CLOCK, PAY, DIGITAL], { hasTouch: true, large, guide: 'tinta' }); if (!page) return;
  for (const [sel, put, following] of [['.clk', () => page.locator('.clk__sign').last().click(), '.pay-pile'], ['.pay-pile', async () => { for (const v of [200, 100, 20]) await page.locator(`.pay-pile[data-value="${v}"]`).click(); }, '.dig'], ['.dig', () => page.locator('.dig__key').first().click(), null]]) {
    await page.setViewportSize({ width: 390, height: 844 }); await ready(sel);
    for (const when of ['por contestar', 'corregida']) {
      if (when === 'corregida') { await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); await put(); await check(page); await page.waitForSelector('.qcard.is-explained', { timeout: 10_000 }); await page.waitForTimeout(1200); }
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(350);
        const v = await look(page), what = `${sel} ${when}, ${width}×${height}: ${JSON.stringify(v)}`;
        assert.deepEqual([v.out, v.covered, v.clash], [[], [], false], what); assert.ok(v.small >= 43.5, what); assert.ok(v.scroll <= 1, what);
        if (when !== 'corregida') assert.ok(v.big >= Math.min(width, height) * (sel === '.pay-pile' ? 0.8 : 0.55), what);
      }
    }
    if (following) { await page.setViewportSize({ width: 390, height: 844 }); await next(following); }
  }
  assert.deepEqual(page.fallos, []);
});

test('con animaciones: la moneda salta y llega, y al corregir las agujas acaban en la hora buena', OPTS, async (t) => {
  const { page, ready, next } = await partida(t, [CLOCK, PAY], { reducedMotion: 'no-preference' }); if (!page) return;
  await ready('.clk');
  await page.locator('.clk__sign').last().click(); await page.waitForTimeout(500); await check(page);
  await page.waitForFunction(() => document.querySelectorAll('.clk__mark:not(.is-bad)').length === 2 && [...document.querySelectorAll('.clk__mark')].every((e) => +getComputedStyle(e).opacity === 1), null, { timeout: 8000 });
  assert.equal(await page.locator('.clk__mark.is-bad').count(), 2, 'y se ven también las que ha puesto');
  await next('.pay-pile');
  await page.locator('.pay-pile[data-value="200"]').click(); await page.locator('.pay-pile[data-value="100"]').click(); await page.waitForTimeout(900);
  assert.equal(await page.locator('.pay-group .piece').count(), 2); assert.equal(await page.locator('.pay-ghost').count(), 0, 'no queda ninguna por el aire');
  assert.deepEqual(page.fallos, []);
});

for (const [tipo, sel, put] of [['reloj', '.clk', '.clk__sign'], ['digital', '.dig__case', '.dig__key'], ['pagar', '.pay__purse', '.pay-pile']]) test(`en el tablero, ${tipo}: cabe en cada tamaño, se contesta y se corrige`, OPTS, async (t) => {
  const m = await muestra(t, { ver: 'pregunta', espera: sel, extra: `&tipo=${tipo}&quieto=1` }); if (!m) return;
  for (const letra of ['', '&letra=grande']) for (const [width, height] of SIZES) {
    const what = `${tipo} ${width}×${height}${letra}`, inside = async (loc) => { const c = await m.page.locator(loc).first().boundingBox(); assert.ok(c && c.x >= -1 && c.y >= -1 && c.x + c.width <= width + 1 && c.y + c.height <= height + 1, `${what}: ${loc} ${JSON.stringify(c)}`); return c; };
    const over = () => m.page.evaluate(() => { const c = document.querySelector('.via-q__cuerpo'); return c.scrollHeight - c.clientHeight; });
    await m.page.setViewportSize({ width, height }); await m.page.goto(m.url + letra); await m.page.waitForSelector(sel); await m.page.waitForTimeout(500);
    const big = await inside(`.via-q ${sel}`); assert.ok(big.width >= Math.min(width, height) * 0.4, `${what}: es pequeño, ${big.width}`); await inside('.via-q .fmt__check'); assert.ok(await over() <= 2, what);
    await m.page.locator(`.via-q ${put}`).first().click(); await m.page.locator('.via-q .fmt__check').click(); await m.page.waitForTimeout(150);
    assert.equal(await m.page.evaluate(() => window.muestra.log.filter(([k]) => k === 'answer').length), 1, what);
    await m.page.goto(`${m.url.replace('ver=pregunta', 'ver=solucion')}${letra}&pon=${tipo === 'pagar' ? '200,100,20' : 265}`); await m.page.waitForSelector('.via-q .hnd-say.is-bad'); await m.page.waitForTimeout(700);
    await inside('.via-q .via-seguir .btn'); await inside('.via-q .hnd-say'); assert.ok(await over() <= 2, `${what}, corregida: ${await over()}`);
  }
  assert.deepEqual(m.fallos, []);
});

test('con dibujo también caben: el dibujo se ve, y el monedero, los botones y «Comprobar» enteros, con letra normal y grande', { ...OPTS, timeout: 240_000 }, async (t) => {
  const m = await muestra(t); if (!m) return;
  const { page } = m, bad = [];
  for (const [id, put] of [['dinero-2-515', '10,10'], ['relojes-1-503', '240']]) for (const large of ['', '&grande=1']) for (const fixed of ['', `&corrige=1&pon=${put}`]) for (const [width, height] of [...SIZES, [1024, 768]]) {
    await page.setViewportSize({ width, height }); await page.goto(new URL(`/dev/hacer.html?q=${id}&nav=0&calma=1${large}${fixed}`, m.url).href); await page.waitForFunction(() => window.demo?.ready); await page.waitForTimeout(120);
    const v = await look(page), pic = await page.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect(), f = r('.qcard__frame'), card = r('.qcard'), text = r('.qcard__text');
      return { tiny: f.width < 44 || f.height < 36, off: f.right > card.right || f.bottom > card.bottom, over: !(f.top >= text.bottom - 4 || f.left >= text.right - 2),
        cut: [...document.querySelectorAll('.gplay__bottom .btn__label')].filter((e) => e.getClientRects().length).some((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > e.closest('.btn').getBoundingClientRect().right - 6) };
    });
    if (v.out.length || v.clash || v.scroll > 1 || Object.values(pic).some(Boolean)) bad.push(`${id} ${width}×${height}${large}${fixed}: ${JSON.stringify([v.out, v.clash, v.scroll, pic])}`);
  }
  assert.deepEqual(bad, []); assert.deepEqual(m.fallos, []);
});
test('en una sala también caben: «Comprobar» y «Empezar otra vez» no asoman por la izquierda ni pisan el monedero', OPTS, async (t) => {
  const srv = await startOnlineServer({ packs: PACKS, timings: { secondMs: 5000, revealMs: 30_000 } }); t.after(() => srv.close());
  const long = 'Un libro de chistes cuesta 2,50 €. Ya has dado 1,60 €. Pon justo lo que falta.';
  srv.services.questions.pickQuestions = () => [PAY, CLOCK].map((id) => ({ ...HAND_MADE.find((q) => q.id === id), packId: 'alfa', q: long })); srv.online.rng.shuffle = (list) => [...list];
  const [ana, leo] = [await srv.player({ formats: 3 }), await srv.player({ formats: 3 })], code = await privateRoom(ana, [leo], { questionCount: 5 });
  leo.ws.send({ t: 'room_ready', ready: true }); await waitRoom(ana.ws, (r) => r.players.some((p) => p.ready));
  const page = await abrir(t, srv, leo, `#/sala/${code}`); if (!page) return;
  await page.waitForTimeout(1200); ana.ws.send({ t: 'room_start' }); await page.waitForSelector('.pay__purse', { timeout: 20_000 }); await page.waitForTimeout(900);
  for (const [width, height] of SIZES.concat([[1024, 768]])) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(400); const v = await look(page), what = `${width}×${height}: ${JSON.stringify(v)}`;
    const side = await page.evaluate(() => { const purse = document.querySelector('.pay__purse').getBoundingClientRect(); return [...document.querySelectorAll('.gplay__bottom .btn, .gplay__bottom button')].filter((e) => e.getClientRects().length).filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || (r.right > purse.left + 1 && r.left < purse.right && r.bottom > purse.top && r.top < purse.bottom); }).map((e) => e.className); });
    assert.deepEqual([v.out, v.clash, side], [[], false, []], what); assert.ok(v.scroll <= 1, what);
  }
  assert.deepEqual(page.fallos, []);
});
test('la pizarra: en grande, sin decir nada antes; al corregir, cuántos han puesto cada cosa y nunca quién', OPTS, async (t) => {
  const srv = await startOnlineServer({ packs: PACKS, timings: { secondMs: 3000, revealMs: 30_000 } }); t.after(() => srv.close());
  srv.services.questions.pickQuestions = () => [CLOCK, PAY].map((id) => ({ ...HAND_MADE.find((q) => q.id === id), packId: 'alfa' })); srv.online.rng.shuffle = (list) => [...list];
  const teacher = await srv.player({ teacher: true, formats: 3 }), kids = [];
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10 } });
  const code = (await waitRoom(teacher.ws, (r) => r.phase === 'lobby')).room.code;
  for (const name of ['Lucía', 'Marcos', 'Nora']) { const kid = await srv.guest(true, { formats: 3 }); kid.ws.send({ t: 'room_join', code, name }); await waitRoom(kid.ws, (r) => r.code === code); kids.push(kid); }
  const page = await abrir(t, srv, teacher, `#/clase/${code}`); if (!page) return;
  await page.getByRole('button', { name: /Empezar|Comenzar/ }).first().click();
  for (const [i, sel, answers, rows] of [[0, '.clk', [320, 265, 265], ['2 Las cuatro y veinticinco', '1 Las cinco y veinte Correcta']], [1, '.pay__purse', [[200, 100, 20, 20], [200, 100, 20, 10, 10], [200]], ['2 3,40 € Correcta', '1 2 €']]]) {
    await waitPhase(kids[0].ws, 'question', i, 30_000); await page.waitForSelector(`.clase-play ${sel}`); await page.waitForTimeout(500);
    const box = await page.locator(`.clase-play ${sel}`).boundingBox(); assert.ok(box.height >= 380, `se ve desde el fondo: ${box.height}`);
    assert.equal(await page.locator('.hnd-tally, .clase-play .clk__mark, .clase-play .pay__way').count(), 0);
    if (i === 1) {      // con billetes el monedero ocupa más: ninguna pieza se sale ni tapa el nombre
      const out = await page.evaluate(async () => {
        const board = document.querySelector('.clase-play .fmt-host'), box = (e) => e.getBoundingClientRect(), bad = [];
        for (const purse of [[[2000, 1], [1000, 1], [500, 2], [200, 2], [100, 2]], [[1000, 1], [500, 2], [200, 2], [100, 2], [50, 2], [20, 2], [10, 3]], [[200, 1], [100, 2], [50, 2], [20, 3], [10, 2], [2, 2]]]) {
          board.setQuestion({ id: 'x', t: 'pay', q: '', hands: { purse, total: true } }, { animate: false }); await new Promise((r) => setTimeout(r, 120));
          const all = box(board.querySelector('.pay__purse')), name = box(board.querySelector('.pay__purse .pay__name'));
          for (const one of board.querySelectorAll('.pay-pile .piece')) { const b = box(one); if (b.top < name.bottom - 2 || b.bottom > all.bottom + 2 || b.left < all.left || b.right > all.right) bad.push(`${purse[0][0]}: ${one.closest('.pay-pile').dataset.value}`); }
        }
        return bad;
      });
      assert.deepEqual(out, []);
    }
    kids.forEach((kid, n) => kid.ws.send({ t: 'answer', index: i, answer: answers[n] }));
    await page.waitForSelector('.hnd-tally__row', { timeout: 15_000 }); await page.waitForTimeout(600);
    const seen = (await page.locator('.hnd-tally__row').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim()); assert.deepEqual(seen.sort(), rows.sort());
    assert.doesNotMatch(await page.locator('.clase-play').innerText(), /Lucía|Marcos|Nora/); assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
    await page.locator('[data-act=siguiente]').click();
  }
  assert.deepEqual(page.fallos, []);
});

test('la pizarra, con prisa: si el profe pasa de pregunta nada más corregirse, la solución de la de antes no se pinta en la nueva', OPTS, async (t) => {
  const srv = await startOnlineServer({ packs: PACKS, timings: { secondMs: 3000, revealMs: 30_000, scoreboardMs: 30_000 } }); t.after(() => srv.close());
  srv.services.questions.pickQuestions = () => [CLOCK, PAY, DIGITAL].map((id) => ({ ...HAND_MADE.find((q) => q.id === id), packId: 'alfa' })); srv.online.rng.shuffle = (list) => [...list];
  const teacher = await srv.player({ teacher: true, formats: 3 }); teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10 } });
  const code = (await waitRoom(teacher.ws, (r) => r.phase === 'lobby')).room.code, kid = await srv.guest(true, { formats: 3 }); kid.ws.send({ t: 'room_join', code, name: 'Lucía' }); await waitRoom(kid.ws, (r) => r.code === code);
  const page = await abrir(t, srv, teacher, `#/clase/${code}`); if (!page) return;
  await page.getByRole('button', { name: /Empezar|Comenzar/ }).first().click();
  for (const [i, sel, answer, after] of [[0, '.clk', 320, '.pay__purse'], [1, '.pay__purse', [200], '.dig__case']]) {
    await waitPhase(kid.ws, 'question', i, 30_000); await page.waitForSelector(`.clase-play ${sel}`); await page.waitForTimeout(400);
    kid.ws.send({ t: 'answer', index: i, answer }); await waitPhase(kid.ws, 'reveal', i);
    const pass = () => page.evaluate(() => { document.querySelector('[data-act=siguiente]').click(); });      // «Ver clasificación» y «Siguiente», seguidos
    await page.waitForFunction(() => document.querySelector('.clase-game.is-reveal')); await pass(); await waitPhase(kid.ws, 'scoreboard', i); await page.waitForTimeout(20); await pass();
    // con el ordenador muy cargado, el segundo toque puede llegar antes que la clasificación y no contar: se repite, como haría el profe
    for (let n = 0; n < 12 && !await page.locator(`.clase-play ${after}`).count(); n++) { await page.waitForTimeout(400); if (await page.locator('.clase-game.is-board').count()) await pass(); }
    await page.waitForSelector(`.clase-play ${after}`, { timeout: 5000 }); await page.waitForTimeout(900);
    assert.equal(await page.locator('.clase-play .is-revealed, .hnd-tally, .clase-play .is-explained').count(), 0, `la ${i + 2} sigue sin corregir`);
  }
  assert.deepEqual(page.fallos, []);
});
