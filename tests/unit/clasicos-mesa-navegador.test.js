// La mesa de «La Última Carta» en un navegador de verdad: los ejemplos en los cinco tamaños, una partida entera solo con el teclado y lo que pasa al
// tocar (docs/CLASICOS.md §10.4, §10.7, §11 y §17.4). Contra la página de muestra y una mesa de mentira con las reglas de verdad. Sin Playwright se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPTS } from '../navegador-kit.js';
import { jugar, mesaDeMentira } from '../clasicos-ejemplos-kit.js';
import { EXAMPLES } from '../../public/dev/clasicos-ejemplos.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), SIZES = [[360, 640], [390, 844], [844, 390], [820, 1180], [1366, 768]];
const O = { ...OPTS, timeout: 110_000 }, sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
let browser = null, web = null, url = '';
before(async () => {
  if (OPTS.skip) return;
  const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, '/') : ROOT)('playwright');
  browser = await chromium.launch().catch(() => null); if (!browser) return;
  const port = await new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
  web = spawn(process.execPath, ['tools/dev-static.mjs', String(port), '--strict-csp'], { cwd: ROOT, stdio: 'ignore' }); url = `http://localhost:${port}/dev/clasicos-mesa.html`;
  for (let n = 0; n < 60; n++) { if (await fetch(url).then((r) => r.ok, () => false)) break; await sleep(100); }
});
after(async () => { await browser?.close(); web?.kill(); });

async function abrir(t, query, { width = 390, height = 844, still = true, ...more } = {}) {
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: still ? 'reduce' : 'no-preference', ...more }), page = await context.newPage();
  t.after(() => context.close());
  page.fallos = []; page.on('pageerror', (e) => page.fallos.push(e.message)); page.on('console', (m) => { if (/Content.Security|Refused/i.test(m.text()) && !/media-src/.test(m.text())) page.fallos.push(m.text()); });
  await page.goto(`${url}?${query}`); await page.waitForFunction(() => window.muestra?.mesa);
  return page;
}
const poner = (page, room) => page.evaluate((r) => window.muestra.enviar(r), room);
const hecho = (page) => page.evaluate(() => window.muestra.hecho.filter(([k]) => k === 'act').map(([, m]) => m));
/** Una mesa en la que Nora juega en el navegador y los demás, solos. */
async function mesaViva(t, page, options, how = {}) {
  const table = mesaDeMentira({ ...options, onChange: (x) => { pending.push(x.room('p1')); } }), pending = [];
  await page.exposeFunction('mesaAct', async (move) => {
    pending.length = 0;
    try { const quiet = table.act(0, move); if (quiet) return { t: 'tb_did', ...quiet }; } catch (e) { how.error?.(e.message, move); throw new Error('stale'); }
    return pending.at(-1);
  });
  await page.evaluate(() => { window.muestra.act = (m) => window.mesaAct(m); });
  table.start(0); await poner(page, table.room('p1')); pending.length = 0;
  return { table, async otros() { let n = 0; while (!table.over() && table.t.phase === 'playing' && table.t.clock.seat !== 0 && n++ < 60) { jugar(table, how); for (const r of pending.splice(0)) await poner(page, r); } return n; } };
}

for (const [name, cls, sizes] of [['', null, SIZES], [' · letra grande', 'large-text', [SIZES[0], SIZES[2]]], [' · letra fácil de leer', 'dyslexia', [SIZES[0], SIZES[2]]]]) test(`los ejemplos, en los cinco tamaños: nada se sale, se toca con 44 y no hay letra de menos de 13${name}`, O, async (t) => {
  const ids = Object.keys(EXAMPLES).filter((id) => EXAMPLES[id].state), page = await abrir(t, 'vacia=1'), wrong = []; if (!page) return;
  if (cls) await page.evaluate((c) => document.documentElement.classList.add(c), cls);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const id of ids) {
      await page.evaluate((x) => window.muestra.ver(x), id); await page.waitForTimeout(40);
      const bad = await page.evaluate(() => {
        const out = [], W = innerWidth, H = innerHeight, seen = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0' && e.getClientRects().length > 0; };
        if (document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H + 1) out.push('la página se desplaza');
        const panel = document.querySelector('.cme__capa:not([hidden])');
        for (const b of document.querySelectorAll('button')) { if (!seen(b)) continue; const r = b.getBoundingClientRect(), name = b.getAttribute('aria-label') ?? b.textContent;
          if (b.matches('.cme__carta')) { if (r.width < 43.5) out.push(`carta de ${r.width}`); if ((r.left < -2 || r.right > W + 2) && !b.closest('.is-slide')) out.push(`carta fuera ${name}`); }
          else { if (r.width < 43.5 || r.height < 43.5) out.push(`${name}: ${Math.round(r.width)}×${Math.round(r.height)}`); if (r.left < -8 || r.right > W + 8 || r.top < -8 || r.bottom > H + 8) out.push(`fuera: ${name} ${JSON.stringify(r)}`); } }
        const walk = document.createTreeWalker(document.querySelector('.cme'), NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode());) { const e = n.parentElement; if (!n.data.trim() || e.closest('svg, .cme__voz') || !seen(e)) continue; const f = parseFloat(getComputedStyle(e).fontSize); if (f < 12.99) out.push(`letra de ${f}: ${n.data}`);
          const box = e.closest('button, .cmp, .cmp-calc'); if (box) { const range = document.createRange(); range.selectNodeContents(n); const a = range.getBoundingClientRect(), b = box.closest('.cme__sitio') ? { left: 0, right: W } : box.getBoundingClientRect(); if (a.width && (a.left < b.left - 1 || a.right > b.right + 1)) out.push(`letra que se sale: ${n.data} (${Math.round(a.left - b.left)}, ${Math.round(b.right - a.right)})`); } }
        for (const e of document.querySelectorAll('.cmp-duda__dibujo > *')) { const a = e.getBoundingClientRect(), b = e.closest('button').getBoundingClientRect(); if (a.width && (a.left < b.left + 2 || a.right > b.right - 2)) out.push('dibujo de la duda fuera de su botón'); }
        if (panel) { const r = panel.firstElementChild.getBoundingClientRect(); if (r.height > H + 1 || r.width > W + 1) out.push('panel más grande que la pantalla'); for (const e of panel.querySelectorAll('.cmp-calc, .cmp')) if (e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflowY !== 'visible') out.push(`panel cortado: ${e.scrollHeight} en ${e.clientHeight}`); }
        return [...new Set(out)];
      });
      wrong.push(...bad.map((x) => `${id} en ${width}×${height}: ${x}`));
    }
  }
  assert.deepEqual(wrong, []); assert.deepEqual(page.fallos, []);
});

test('«¡Última!» y «Pierde turno» se leen enteros en la cara de cualquiera, también tumbado y con ocho', O, async (t) => {
  const page = await abrir(t, 'vacia=1'), wrong = []; if (!page) return;
  const ids = Object.keys(EXAMPLES).filter((id) => EXAMPLES[id].state && ['playing', 'paused'].includes(EXAMPLES[id].phase));
  assert.ok(ids.some((id) => EXAMPLES[id].people.length === 2) && ids.some((id) => EXAMPLES[id].people.length >= 7), 'con dos y con muchos');
  for (const cls of [null, 'large-text']) for (const [width, height] of SIZES) {
    await page.evaluate((c) => document.documentElement.classList.toggle('large-text', !!c), cls); await page.setViewportSize({ width, height });
    for (const id of ids) {
      await page.evaluate((x) => window.muestra.ver(x), id); await page.waitForTimeout(40);
      wrong.push(...(await page.evaluate(() => [...document.querySelectorAll('.cme__grito, .cme__salto')].flatMap((e) => {
        e.hidden = false; const r = e.getBoundingClientRect(); e.hidden = true;
        return r.width && (r.top < 0 || r.left < 0 || r.right > innerWidth) ? [`${e.textContent} arriba ${Math.round(r.top)}, izquierda ${Math.round(r.left)}, derecha ${Math.round(innerWidth - r.right)}`] : [];
      }))).map((x) => `${id} en ${width}×${height}${cls ? ', letra grande' : ''}: ${x}`));
    }
  }
  assert.deepEqual(wrong, []);
});
/* ───── a quién le toca ───── */
const seguido = (room, change = () => {}) => { const r = structuredClone(room); change(r); return r; };
const ajeno = (seat, id = 'turno-ajeno') => seguido(EXAMPLES[id], (r) => { r.events = []; r.state.phase = 'play'; r.state.turn = seat; r.state.next = null; r.state.you.can = []; r.clock = { ...r.clock, seat, kind: 'play' }; });
test('le toca a otra persona: su cara en la franja, su etiqueta y el haz hacia su sitio; la mía, con mis cartas', O, async (t) => {
  const page = await abrir(t, 'vacia=1'), wrong = []; if (!page) return;
  for (const [width, height] of SIZES) for (const [id, seats] of [['turno-ajeno', [1, 2, 3]], ['ocho-veinte', [1, 2, 3, 4, 5, 6, 7]]]) for (const seat of seats) {
    await page.setViewportSize({ width, height }); await page.evaluate(() => window.muestra.ver('mi-turno')); await poner(page, { ...ajeno(seat, id), seq: 9000 + seat, turnSeq: 9000 + seat }); await page.waitForTimeout(40);
    const name = EXAMPLES[id].people.find((p) => p.seat === seat).name, out = await page.evaluate((who) => {
      const bad = [], $ = (s) => [...document.querySelectorAll(s)], shapes = (e) => [...e.querySelector('svg').querySelectorAll('path, circle, ellipse, rect')].map((x) => ['d', 'cx', 'cy', 'fill'].map((k) => x.getAttribute(k)).join()).filter((x) => !/url/.test(x)).join('|');
      const [row] = $('.cme__yo .is-quien:not([hidden])'), [mine] = $('.cme__yo .is-mia'), at = $('.cme__sitio.is-turn'), seen = (e) => e.checkVisibility({ visibilityProperty: true });
      if (at.length !== 1 || !at[0].textContent.includes(who)) return [`marcados: ${at.map((e) => e.textContent)}`];
      if (!row || !seen(row)) return ['no hay cara en la franja'];
      if (shapes(row) !== shapes(at[0].querySelector('.cme__cara'))) bad.push('la cara de la franja no es la de quien juega'); if (shapes(row) === shapes(mine)) bad.push('sale mi cara');
      const a = row.getBoundingClientRect(), b = mine.getBoundingClientRect(), title = $('.cme__estado b')[0]; if (!title.textContent.endsWith(who)) bad.push(title.textContent); if ((b.left < a.right && b.top < a.bottom) || b.width >= a.width) bad.push('mi cara, donde la suya');
      const tag = $('.cme__toca'); if (tag.length !== 1 || !at[0].contains(tag[0]) || tag[0].textContent !== 'Le toca') bad.push('etiqueta');
      const name2 = at[0].querySelector('.cme__placa b'); if (name2.scrollWidth > name2.clientWidth + 1) bad.push(`nombre cortado: ${name2.clientWidth} de ${name2.scrollWidth}`);
      const m = new DOMMatrix(getComputedStyle($('.cme__haz')[0]).transform), f = at[0].querySelector('.cme__cara').getBoundingClientRect(), o = $('.cme')[0].getBoundingClientRect(), dx = f.left + f.width / 2 - o.left - m.e, dy = f.top + f.height / 2 - o.top - m.f, off = Math.abs(Math.atan2(m.a * dy - m.b * dx, m.a * dx + m.b * dy));
      if ($('.cme__haz')[0].hidden || off > 0.35) bad.push(`el haz se desvía ${off.toFixed(2)}`);
      if (f.width < 1.15 * $('.cme__sitio:not(.is-turn) .cme__cara')[0].getBoundingClientRect().width) bad.push('su cara no es más grande');
      if (getComputedStyle($('.cme__carta')[0], '::after').opacity < 0.7) bad.push('mis cartas, sin velo');
      return bad;
    }, name); wrong.push(...out.map((x) => `${name} en ${width}×${height}: ${x}`));
  }
  assert.deepEqual(wrong, []);
  // en pausa y entre rondas no le toca a nadie; mirando, la cara de quien juega y ninguna mía
  for (const id of ['en-pausa', 'a-solas', 'entre-rondas']) { await page.evaluate((x) => window.muestra.ver(x), id); assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('.is-turn, .cme__toca').length, document.querySelector('.cme__haz').hidden, document.querySelector('.is-quien').hidden, document.querySelector('.cme').classList.contains('is-mine')]), [0, true, true, false], id); }
  await page.evaluate(() => window.muestra.ver('mirando')); assert.ok(await page.isVisible('.cme__yo .is-quien')); assert.equal(await page.isVisible('.cme__yo .is-mia'), false);
  assert.deepEqual(page.fallos, []);
});
test('«¡Te toca!» sale grande en mi turno, no tapa ni roba nada y se va al jugar', O, async (t) => {
  const page = await abrir(t, 'vacia=1'), wrong = []; if (!page) return;
  for (const [width, height] of SIZES) for (const cls of [null, 'large-text', 'dyslexia']) for (const id of ['mi-turno', 'nada-que-echar', 'dos-personas', 'ocho-veinte', 'ultima-vuelta']) {
    await page.setViewportSize({ width, height }); await page.evaluate(([c, x]) => { document.documentElement.classList.remove('large-text', 'dyslexia'); if (c) document.documentElement.classList.add(c); window.muestra.ver(x); }, [cls, id]); await page.waitForTimeout(50);
    const out = await page.evaluate(() => {
      const bad = [], sign = document.querySelector('.cme__cartel:not([hidden]) .is-mio'); if (!sign) return ['no sale'];
      const a = sign.getBoundingClientRect(); if (a.left < 0 || a.right > innerWidth) bad.push('se sale');
      for (const e of document.querySelectorAll('.cme__mazo > span, .cme__pila, .cme__robar, .cme__color, .cme__carta, .cme__yo, .cme__placa, .cme__ultima')) { const b = e.getBoundingClientRect(); if (b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(`tapa ${e.className || e.parentElement.className}`); }
      for (const q of ['.cme__cartel', '.cme__cartel .is-mio', '.cme__haz', '.cme__haz b']) if (getComputedStyle(document.querySelector(q)).pointerEvents !== 'none') bad.push(`${q} roba toques`);
      return [...new Set(bad)];
    }); wrong.push(...out.map((x) => `${id} en ${width}×${height}${cls ?? ''}: ${x}`));
  }
  assert.deepEqual(wrong, []);
  await page.evaluate(() => document.documentElement.classList.remove('large-text', 'dyslexia')); await page.setViewportSize({ width: 390, height: 844 });
  const sign = () => page.evaluate(() => document.querySelector('.cme__cartel:not([hidden])')?.textContent ?? null), room = EXAMPLES['mi-turno'], id = room.state.you.can.find((c) => c[0] !== 'w');
  await page.evaluate(() => window.muestra.ver('mi-turno')); assert.equal(await sign(), '¡Te toca!'); assert.ok(await page.evaluate(() => document.querySelector('.cme').classList.contains('is-mine')));
  await page.click(`[data-card="${id}"]`); assert.equal(await sign(), null, 'al echar la carta, se va'); assert.deepEqual(await hecho(page), [{ type: 'play', card: id }]);
  // si deja de tocarme sin jugar (se acaba el tiempo), también
  await page.evaluate(() => window.muestra.ver('mi-turno')); await poner(page, { ...ajeno(1), seq: 9001, turnSeq: 9001 }); assert.equal(await sign(), null);
  // con lo que ha pasado: primero su cartel y luego el mío. Si el suyo ya lo dice, solo ese
  await poner(page, { ...EXAMPLES['descansa-alguien'], seq: 9002, turnSeq: 9002 }); assert.equal(await sign(), '+2 para Leo'); await page.waitForFunction(() => document.querySelector('.cme__cartel').textContent === '¡Te toca!', null, { timeout: 3000 });
  await poner(page, { ...ajeno(1), seq: 9003, turnSeq: 9003 }); await poner(page, { ...EXAMPLES['farol-cazado'], seq: 9004, turnSeq: 9004 }); assert.match(await sign(), /^¡Era un farol!.*Te toca$/); await page.waitForFunction(() => document.querySelector('.cme__cartel').hidden, null, { timeout: 5000 });
  assert.deepEqual(page.fallos, []);
});
test('entre dos, tras un Salta vuelve a tocarme: lo dice otra vez', O, async (t) => {
  const page = await abrir(t, 'ver=dos-personas'); if (!page) return;
  const room = seguido(EXAMPLES['dos-personas'], (r) => { r.seq += 1; r.turnSeq += 1; r.animMs = 0; r.events = [{ t: 'play', seat: 0, card: r.state.top, color: r.state.color }, { t: 'skipped', seat: 1, why: 'skip' }, { t: 'turn', seat: 0 }]; });
  await page.waitForFunction(() => document.querySelector('.cme__cartel').hidden, null, { timeout: 6000 }); await poner(page, room);
  assert.equal(await page.innerText('.cme__cartel'), '¡OTRA VEZ TÚ!'); assert.ok(await page.isVisible('.cme__salto')); assert.deepEqual(page.fallos, []);
});
test('las operaciones más largas que salen, con palabras y con dos signos, caben al calcular, al fallar y al ofrecerlas', O, async (t) => {
  const page = await abrir(t, 'vacia=1'); if (!page) return;
  const wrong = [], cases = [['calcular-yo', '15 : 3', '.cmp-calc .cmp-calc__op', '.cmp-calc'], ['fallo-propio', 'La mitad de 90', '.is-fail .cmp-calc__op', '.cmp-calc'], ['calcula-otra', '8 × 6', '.cme__mira', 'body']];
  for (const more of ['', '&letra=grande', '&letra=facil']) for (const [width, height] of SIZES) for (const [id, was, sel, box] of cases) for (const text of ['La cuarta parte de 16', 'La mitad de 3000', '100 − 9 × 10']) {
    await page.setViewportSize({ width, height }); await page.goto(`${url}?vacia=1${more}`); await page.waitForFunction(() => window.muestra?.mesa);
    await poner(page, JSON.parse(JSON.stringify(EXAMPLES[id]).replaceAll(JSON.stringify(was).slice(1, -1), text)));
    await page.waitForSelector(sel); await page.waitForTimeout(60);
    const out = await page.evaluate(([q, b]) => {
      const el = document.querySelector(q), r = document.createRange(), outer = el.closest(b).getBoundingClientRect(); r.selectNodeContents(el);
      const a = r.getBoundingClientRect(), L = Math.max(0, outer.left), R = Math.min(innerWidth, outer.right);
      return a.left < L - 1 || a.right > R + 1 || outer.height > innerHeight + 1 ? `${Math.round(a.left - L)}, ${Math.round(R - a.right)}` : null;
    }, [sel, box]);
    if (out) wrong.push(`${id} ${width}×${height}${more} «${text}»: ${out}`);
  }
  assert.deepEqual(wrong, []); assert.deepEqual(page.fallos, []);
});

for (const calc of [false, true]) test(`una partida entera ${calc ? 'con cálculo ' : ''}solo con el teclado`, O, async (t) => {
  const page = await abrir(t, 'vacia=1', { width: 1366, height: 768 }); if (!page) return;
  const errors = [], live = await mesaViva(t, page, { seed: calc ? 'teclado-1' : 'teclado-2', n: 3, config: { calc } }, { error: (e, m) => errors.push([e, m]) }), { table } = live;
  await page.evaluate(() => { window.dicho = []; for (const e of document.querySelectorAll('.cme__voz')) new MutationObserver(() => { if (e.textContent) window.dicho.push(e.textContent); }).observe(e, { childList: true, characterData: true, subtree: true }); });
  const press = (k) => page.keyboard.press(k), focus = () => page.evaluate(() => ({ in: Boolean(document.activeElement?.closest('.cme')), label: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '', card: document.activeElement?.dataset?.card ?? null }));
  await press('Tab');
  let turns = 0, fails = 0, calls = 0;
  for (let step = 0; step < 400 && !table.over(); step++) {
    if (table.t.clock.seat !== 0) { await live.otros(); await page.waitForTimeout(30); continue; }
    const { r, ops } = table.t.state, room = table.room('p1');
    await page.waitForFunction((seq) => window.muestra.mesa && document.querySelector('.cme').dataset.phase === seq, room.state.phase, { timeout: 5000 });
    if (r.phase === 'solve') {
      if (room.state.you.canCall) { await press('u'); calls++; await page.waitForFunction(() => !document.querySelector('.cmp-calc__ultima')?.checkVisibility()); }
      const wrong = turns % 5 === 3, n = ops[r.solving.card].result + (wrong ? 1 : 0);
      for (const d of String(n)) await press(d);
      assert.equal(await page.textContent('.cmp-calc__res'), String(n)); await press('Enter');
      if (wrong) { fails++; if (table.t.clock?.seat !== 0) { await page.waitForSelector('.cmp-calc.is-fail'); assert.equal((await focus()).label.trim(), 'Seguir'); await press('Enter'); await page.waitForSelector('.cmp-calc.is-fail', { state: 'detached' }); } }
    } else if (r.phase === 'color' || r.phase === 'doubt') { await page.waitForSelector('[role=dialog]'); assert.ok((await focus()).in); await press('Enter'); }
    else {
      const at = await focus(); if (!at.in || !at.card) { for (let i = 0; i < 12 && !(await focus()).card; i++) await press('Tab'); }
      assert.ok((await focus()).card, `el foco llega a la mano (${at.label})`);
      if (room.state.you.canCall) { await press('u'); calls++; }
      if (!room.state.you.can.length) await press('r');
      else {
        await press('Home'); for (let i = 0; i < 30 && !/, vale$/.test((await focus()).label); i++) await press('ArrowRight');
        const { label, card } = await focus(); assert.match(label, /, vale$/, 'con las flechas se llega a una que vale'); assert.ok(room.state.you.can.includes(card));
        await press('Enter');
        if (card[0] === 'w' && room.state.you.hand.length > 1) { await page.waitForSelector('.cmp-color__b'); assert.ok((await focus()).in); await press('Enter'); }
      }
      turns++;
    }
    await page.waitForTimeout(40);
  }
  assert.ok(table.over(), 'se acaba'); assert.deepEqual(errors, [], 'ninguna jugada que no valiera'); assert.deepEqual(page.fallos, []);
  assert.ok(turns > 3 && (!calc || fails > 0), `turnos ${turns}, fallos ${fails}, avisos ${calls}`);
  const said = await page.evaluate(() => window.dicho);
  assert.ok(said.filter((x) => /Te toca\./.test(x)).length >= 3, 'el lector dice cuándo me toca'); assert.ok(said.every((x) => !/undefined|null/.test(x)));
});

test('la elegida por adelantado sale sola al llegar mi turno; con dos cartas se queda levantada junto a «¡Última!»', O, async (t) => {
  const page = await abrir(t, 'ver=calcula-otra-siguiente'); if (!page) return;
  const room = EXAMPLES['calcula-otra-siguiente'], id = room.state.next.cards.find((c) => c[0] !== 'w'), card = `[data-card="${id}"]`;
  await page.click(card); assert.match(await page.getAttribute(card, 'aria-label'), /, elegida/); assert.deepEqual(await hecho(page), [], 'elegir no manda nada');
  const turn = structuredClone(room); Object.assign(turn, { seq: room.seq + 1, turnSeq: room.turnSeq + 1, events: [], animMs: 0, now: room.now + 3000 }); turn.state.phase = 'play'; turn.state.turn = 0; turn.state.ask = null; turn.state.side = null; turn.state.next = null; turn.state.you.can = [id];
  turn.clock = { ...room.clock, seat: 0, kind: 'play', endsAt: turn.now + 25_000 };
  const two = structuredClone(turn);
  await poner(page, turn); await page.waitForFunction(() => window.muestra.hecho.length); assert.deepEqual(await hecho(page), [{ type: 'play', card: id }]);
  const other = await abrir(t, 'ver=calcula-otra-siguiente'); two.state.you.hand = two.state.you.hand.filter((c) => c.id === id).concat(two.state.you.hand.filter((c) => c.id !== id).slice(0, 1)); two.state.you.canCall = true; two.state.counts[0] = 2;
  await other.click(card); await poner(other, two); await other.waitForTimeout(900);
  assert.deepEqual(await hecho(other), [], 'con dos no sale sola'); assert.ok(await other.isVisible('[data-act=ultima]')); assert.ok(await other.locator(`li.is-chosen ${card}`).count());
  await other.click('[data-act=ultima]'); await other.click(card); assert.deepEqual((await hecho(other)).map((m) => m.type), ['call', 'play']);
  assert.deepEqual([...page.fallos, ...other.fallos], []);
});
test('un comodín elegido por adelantado no sale solo: pregunta el color', O, async (t) => {
  const page = await abrir(t, 'ver=turno-ajeno'); if (!page) return;
  const room = structuredClone(EXAMPLES['turno-ajeno']), id = room.state.you.hand.find((c) => c.id[0] === 'w').id;
  Object.assign(room, { seq: room.seq + 1, events: [], animMs: 0 }); room.state.next = { cards: [id] }; await poner(page, room); await page.click(`[data-card="${id}"]`);
  const turn = structuredClone(room); Object.assign(turn, { seq: room.seq + 1, turnSeq: room.turnSeq + 1 }); turn.state.phase = 'play'; turn.state.turn = 0; turn.state.next = null; turn.state.you.can = [id]; turn.clock = { ...room.clock, seat: 0, kind: 'play', endsAt: turn.now + 25_000 };
  await poner(page, turn); await page.waitForSelector('.cmp-color__b'); assert.deepEqual(await hecho(page), []);
  await page.click('.cmp-color__b >> nth=1'); assert.deepEqual(await hecho(page), [{ type: 'play', card: id, color: 'yellow' }]);
});
test('una jugada que llega tarde: la carta vuelve a la mano, sin cartel', O, async (t) => {
  const page = await abrir(t, 'ver=mi-turno', { still: false }); if (!page) return;
  const room = EXAMPLES['mi-turno'], id = room.state.you.can.find((c) => c[0] !== 'w');
  await page.waitForTimeout(room.animMs + 300);
  await page.evaluate(() => { window.muestra.act = () => new Promise((_, no) => { setTimeout(() => no(Object.assign(new Error('Tu jugada ha llegado tarde'), { code: 'stale' })), 120); }); });
  await page.click(`[data-card="${id}"]`); await page.waitForTimeout(1100);
  assert.equal(await page.locator('.cme__cartas li.is-away').count(), 0); assert.equal(await page.locator('.cme__carta').count(), room.state.you.hand.length); assert.equal(await page.locator('.cme__vuela').count(), 0);
  assert.ok(await page.isVisible(`[data-card="${id}"]`)); assert.equal(await page.isVisible('.cme__cartel'), false); assert.doesNotMatch(await page.innerText('.cme'), /tarde/);
  assert.equal(await page.getAttribute('.cme__pila', 'aria-label'), await page.evaluate(() => document.querySelector('.cme__pila').getAttribute('aria-label')));
  const { deck } = await page.evaluate(() => ({ deck: document.querySelectorAll('.cme__pila > span:not(.is-away)').length })); assert.ok(deck >= 1, 'el montón se ve');
  assert.deepEqual(page.fallos, []);
});
test('el fallo se queda hasta «Seguir»; si me toca, se encoge a una línea arriba, que se va al jugar', O, async (t) => {
  const page = await abrir(t, 'ver=fallo-propio'); if (!page) return;
  const room = EXAMPLES['fallo-propio'], solved = room.events.find((e) => e.t === 'solved'), line = `${solved.text} = ${solved.result}`;
  const next = structuredClone(room); Object.assign(next, { seq: room.seq + 1, events: [], animMs: 0, now: room.now + 6000 }); await poner(page, next);
  assert.ok(await page.isVisible('.cmp-calc.is-fail'), 'lo que hacen los demás no lo quita');
  const mine = structuredClone(next); Object.assign(mine, { seq: next.seq + 1, turnSeq: next.turnSeq + 1 }); mine.state.phase = 'play'; mine.state.turn = 0; mine.state.next = null; mine.state.ask = null; const id = mine.state.you.hand.find((c) => c.id[0] !== 'w').id; mine.state.you.can = [id]; mine.clock = { ...room.clock, seat: 0, kind: 'play', endsAt: mine.now + 25_000 };
  await poner(page, mine); assert.equal(await page.isVisible('.cmp-calc.is-fail'), false); assert.equal(await page.innerText('.cme__recuerda'), line);
  await page.click(`[data-card="${id}"]`); assert.equal(await page.isVisible('.cme__recuerda'), false);
  const other = await abrir(t, 'ver=fallo-propio'); await other.keyboard.press('Enter'); assert.equal(await other.isVisible('.cmp-calc.is-fail'), false); assert.ok(await other.evaluate(() => Boolean(document.activeElement?.closest('.cme'))));
});
test('«¡Última!» está al calcular la penúltima y sigue con el «¡Bien!»', O, async (t) => {
  const page = await abrir(t, 'ver=penultima-calculo'); if (!page) return;
  const room = EXAMPLES['penultima-calculo']; assert.ok(await page.isVisible('.cmp-calc__ultima [data-act=ultima]'));
  await page.keyboard.type('12'); const b = await page.locator('.cmp-calc__ultima [data-act=ultima]').boundingBox(); assert.ok(b.height >= 44);
  const ok = structuredClone(room); Object.assign(ok, { seq: room.seq + 1, turnSeq: room.turnSeq + 1, animMs: 0, events: [{ t: 'solved', seat: 0, ok: true, text: room.state.ask.text, result: 28 }] }); ok.state.phase = 'play'; ok.state.turn = 1; ok.state.ask = null; ok.state.you.can = []; ok.clock = { ...room.clock, seat: 1, kind: 'play', endsAt: ok.now + 25_000 }; ok.windows = [{ key: 'late:0:9', seat: 0, from: ok.now, until: ok.now + 5000 }];
  await poner(page, ok); assert.match(await page.innerText('.cmp-calc.is-good'), /¡Bien!/); await page.click('.is-good [data-act=ultima]');
  assert.deepEqual(await hecho(page), [{ type: 'call', window: 'late:0:9' }]);
  await page.waitForSelector('.cmp-calc.is-good', { state: 'detached' }); assert.ok(await page.isVisible('.cme__ultima'), 'y después, en su sitio');
});
test('«¡Te pillé!» sale a su hora sobre quien toca, con la tecla P y con el dedo', O, async (t) => {
  const page = await abrir(t, 'ver=ventana-pillar'); if (!page) return;
  const w = EXAMPLES['ventana-pillar'].windows[0], seat = EXAMPLES['ventana-pillar'].people.find((p) => p.seat === w.seat);
  assert.equal(await page.locator('.cme__pillar').count(), 0, 'todavía no'); await page.waitForSelector('.cme__pillar');
  assert.ok((await page.getAttribute('.cme__pillar', 'aria-label')).includes(seat.name)); await page.keyboard.press('p');
  assert.deepEqual(await hecho(page), [{ type: 'catch', window: w.key }]); assert.equal(await page.locator('.cme__pillar').count(), 0);
});
test('de otra persona no se ve ninguna operación; la mía sale al lado y se contesta', O, async (t) => {
  const page = await abrir(t, 'ver=calcula-otra'); if (!page) return;
  const room = EXAMPLES['calcula-otra'], text = await page.innerText('.cme'); assert.match(text, /hace el cálculo…/); assert.ok(room.state.ask.text === undefined, 'ni llega');
  await page.evaluate(() => { window.muestra.act = async () => ({ t: 'tb_did', right: true, result: 56, xp: 2 }); }); await page.click('[data-act=ytu]'); await page.keyboard.type('56'); await page.keyboard.press('Enter');
  await page.waitForSelector('.cmp-calc.is-good'); assert.match(await page.innerText('.cmp-calc'), /¡Bien pensado!/); assert.deepEqual(await hecho(page), [{ type: 'side', n: room.state.side.n, value: 56 }]);
  await page.waitForSelector('.cmp-calc', { state: 'detached' });
});
test('varias instantáneas de golpe: se ve la última y no se repite nada', O, async (t) => {
  const page = await abrir(t, 'vacia=1', { still: false }); if (!page) return;
  const { TAPE } = await import('../../public/dev/clasicos-cinta.js'); for (const r of TAPE.slice(0, 40)) await poner(page, r);
  await page.waitForTimeout(4200); const last = TAPE[39], count = await page.locator('.cme__carta').count();
  assert.equal(count, last.state.you.hand.length); assert.equal(await page.locator('.cme__vuela').count(), 0); assert.equal(await page.locator('.cme__cartas li.is-away, .cme__pila .is-away').count(), 0);
  await poner(page, TAPE[10]); assert.equal(await page.locator('.cme__carta').count(), count, 'una vieja no cuenta');
  assert.deepEqual(page.fallos, []);
});
test('al irse no queda nada en marcha', O, async (t) => {
  const page = await abrir(t, 'ver=mi-turno', { still: false }); if (!page) return;
  await page.evaluate(() => { window.muestra.mesa.destroy(); }); await page.waitForTimeout(700);
  assert.equal(await page.locator('.cme').count(), 0); await page.keyboard.press('r'); assert.deepEqual(await hecho(page), []); assert.deepEqual(page.fallos, []);
});
test('descansar, quedarse a solas, duda, gestos y no ver a alguien', O, async (t) => {
  const page = await abrir(t, 'vacia=1'); if (!page) return;
  const did = (kind) => page.evaluate((k) => window.muestra.hecho.filter(([x]) => x === k), kind), ver = (id) => page.evaluate((x) => { window.muestra.hecho.length = 0; window.muestra.ver(x); }, id);
  await ver('turno-ajeno'); const resting = structuredClone(EXAMPLES['turno-ajeno']); resting.seq += 1; resting.people[0].resting = true; await poner(page, resting);
  assert.match(await page.innerText('.cmp-descanso'), /Descansando\s+Toca para volver a jugar/); await page.click('.cmp-descanso'); assert.equal((await did('here')).length, 1);
  await ver('a-solas'); assert.equal(await page.isVisible('.cmp-solos'), false, 'los primeros 45 segundos, no se pregunta');
  const alone = structuredClone(EXAMPLES['a-solas']); alone.seq += 1; alone.now = alone.alone.canFinishAt + 10; await poner(page, alone);
  assert.match(await page.innerText('.cmp-solos'), /no está. ¿Le esperas\?[\s\S]*No se pierde nada/); await page.click('[data-act=esperar]'); assert.equal(await page.isVisible('.cmp-solos'), false);
  await ver('turno-ajeno'); await ver('a-solas'); await poner(page, alone); await page.click('[data-act=terminar]'); assert.equal((await did('finish')).length, 1);
  await ver('me-echan-mas4'); await page.click('[data-act=no]'); assert.deepEqual(await hecho(page), [{ type: 'doubt' }]);
  await ver('turno-ajeno'); await page.click('.is-gesto'); await page.click('.cmp-gestos__f >> nth=0'); assert.deepEqual(await did('emote'), [['emote', 'phrase', '¡Hola!']]); assert.equal(await page.isVisible('.cmp-gestos'), false);
  const leo = EXAMPLES['turno-ajeno'].people[1], show = () => page.evaluate((id) => window.muestra.mesa.emote({ from: id, kind: 'phrase', id: '¡Suerte!' }), leo.id);
  await show(); assert.equal(await page.locator('.cme__gesto').count(), 1); await page.evaluate(() => document.querySelector('.cme__gesto').remove());
  await page.click(`[data-person="${leo.id}"]`); await page.click('[data-act=silenciar]'); assert.deepEqual(await did('mute'), [['mute', leo.id, true]]); await show(); assert.equal(await page.locator('.cme__gesto').count(), 0);
  await ver('calcula-otra'); await page.click('.is-gesto'); assert.equal(await page.isVisible('.cmp-gestos__f'), false); assert.match(await page.innerText('.cmp-gestos'), /Mientras calcula, solo ánimos\./); await page.keyboard.press('Escape'); assert.equal(await page.isVisible('.cmp-gestos'), false);
  assert.deepEqual(page.fallos, []);
});
test('al acabar se ve la última carta, y luego avisa de que ya se puede pasar al final', O, async (t) => {
  const page = await abrir(t, 'ver=turno-ajeno', { still: false }); if (!page) return;
  const r = await page.evaluate(async () => { const { EXAMPLES: E, mesa } = window.muestra, t0 = performance.now(); await mesa.end({ ...E['final-normal'], seq: 1e6 }); return { ms: performance.now() - t0, dead: !document.querySelector('.cme'), title: document.querySelector('.cme__estado b').textContent }; });
  assert.ok(r.ms > 500 && r.ms < 4600, `${r.ms} ms`); assert.equal(r.dead, false); assert.match(r.title, /ganado/); assert.deepEqual(page.fallos, []);
});
test('repasar: la que se falla vuelve al final, y el truco está a mano', O, async (t) => {
  if (!browser) return t.skip('Playwright no tiene navegador');
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, reducedMotion: 'reduce' }); t.after(() => page.close()); await page.goto(`${url}?ver=repasar`); await page.waitForSelector('.cmp-repaso');
  const items = EXAMPLES['final-calculo'].final.you.calc.resisted, of = async () => { const text = await page.innerText('.cmp-calc__op'); return items.find((i) => text.includes(i.text)); }, write = async (n) => { await page.keyboard.type(String(n)); await page.keyboard.press('Enter'); await page.waitForSelector('[data-act=seguir]'); };
  const first = await of(); await page.click('[data-act=truco]'); assert.ok((await page.innerText('.cmp-repaso')).replace(/\u00a0/g, ' ').includes(first.trick)); await write(first.result + 1); assert.match(await page.innerText('.cmp-calc'), /¡Casi!/); await page.keyboard.press('Enter');
  for (let i = 0; i < items.length; i++) { await page.waitForSelector('.is-repaso'); const x = await of(); await write(x.result); await page.keyboard.press('Enter'); }
  assert.match(await page.innerText('.cmp-repaso'), /¡Repasadas!/); await page.keyboard.press('Enter'); await page.waitForSelector('.cmp-repaso', { state: 'detached' });
});
// Con la máquina ocupada, la medida no dice nada de la mesa: se pasa a propósito y con lo demás parado. MEDIR_CINTA=1 PLAYWRIGHT_DIR=… node --test --test-name-pattern=cinta <este archivo>
test('la cinta de 60, con el procesador frenado ×4: mediana de menos de 20 ms y ningún tirón de más de 100', { ...O, skip: O.skip || (!process.env.MEDIR_CINTA && 'solo con MEDIR_CINTA=1') }, async (t) => {
  const page = await abrir(t, 'vacia=1', { still: false }); if (!page) return;
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(`${url}?cinta=1`); await page.waitForFunction(() => window.muestra?.cinta, null, { timeout: 105_000 });
  const frames = await page.evaluate(() => window.muestra.cinta), sorted = [...frames].sort((a, b) => a - b), long = frames.filter((x) => x > 100).length;
  t.diagnostic(`${frames.length} fotogramas · mediana ${sorted[frames.length >> 1].toFixed(1)} · peor ${sorted.at(-1).toFixed(0)} · más de 100: ${long}`);
  assert.ok(sorted[frames.length >> 1] < 20); assert.equal(long, 0);
});
