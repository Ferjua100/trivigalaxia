// Ajedrez · la mesa en dos navegadores de verdad contra el servidor de verdad (docs/AJEDREZ.md §14.3, §15 y §18): una partida entera solo con el teclado,
// otra solo con el dedo, lo que dice el lector, recargar, quedarse sin red, el final, «Haz tú el mate», repasar y la revancha. FOTOS=<carpeta> deja capturas.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startTableServer } from '../mesas-kit.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
let chromium = null;
for (const dir of [process.env.PLAYWRIGHT_DIR && path.join(process.env.PLAYWRIGHT_DIR, '/'), ROOT]) try { chromium ??= dir && createRequire(dir)('playwright').chromium; } catch { /* no está aquí */ }
const OPTS = { skip: !chromium && 'sin Playwright', timeout: 150_000 };
/** Al paso, los dos enroques, una coronación que come y mate de caballo. */
const GAME = 'e2e4 e7e6 e4e5 d7d5 e5d6 g8f6 d6c7 f8e7 g1f3 e8g8 c7d8Q f8d8 f1d3 b8c6 e1g1 g8h8 f3g5 f6g8 g5f7'.split(' ');

async function mesa(t, { sizes = [{ width: 1366, height: 768 }, { width: 1024, height: 768 }], touch = false, config = {}, timings = {} } = {}) {
  const srv = await startTableServer({ timings: { againMs: 6000, againAllMs: 1200, ...timings }, classics: 'real' }), browser = await chromium.launch().catch(() => null);
  t.after(async () => { await browser?.close(); await srv.close(); });
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  const people = [];
  for (const username of ['Nora', 'Leo']) {
    const who = await srv.registerUser({ username, grade: 4 }); people.push(who);
    srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true'), '$.onlineIntroSeen', json('true')) WHERE id = ?").run(who.id);
    await srv.connect(who);
  }
  srv.befriend(...people);
  const code = await srv.play(people[0], [people[1]], { game: 'chess', config: { white: 0, time: '10+0', ...config } }), pages = [];
  for (const [i, who] of people.entries()) {
    const context = await browser.newContext({ viewport: sizes[i], hasTouch: touch, isMobile: touch, reducedMotion: 'no-preference', serviceWorkers: 'block', deviceScaleFactor: Number(process.env.ESCALA ?? 1) });
    await context.addCookies([...who.client.cookies].map(([name, value]) => ({ name, value, url: srv.url })));
    const page = await context.newPage(); pages.push(page); page.fallos = [];
    page.on('pageerror', (e) => page.fallos.push(e.message)); page.on('console', (m) => { if (/Content Security Policy|\[ajedrez\]|\[Clásicos\]/i.test(m.text())) page.fallos.push(m.text()); });
    await page.goto(`${srv.url}/#/clasicos/mesa/${code}`); await page.waitForSelector('.aj-mesa [data-c="e4"]', { timeout: 20_000 });
  }
  const s = { srv, people, pages, code, room: () => srv.room(code) };
  s.foto = async (name) => { if (process.env.FOTOS) for (const [i, p] of pages.entries()) await p.screenshot({ path: path.join(process.env.FOTOS, `${name}-${i ? 'leo' : 'nora'}.png`) }); };
  /** Las piezas que se ven, como en un FEN sin turno. */
  s.board = (page) => page.evaluate(() => [...document.querySelectorAll('.aj-mesa [data-c]')].map((b) => [b.dataset.c, b.getAttribute('aria-label')]).sort((a, b) => a[0].localeCompare(b[0])).map(([, x]) => x).join('|'));
  s.arrives = async (n) => { for (const p of pages) await p.waitForFunction((k) => document.querySelector('.aj-mesa')?.dataset.jugadas === String(k), n, { timeout: 15_000 }).catch(async () => { await s.foto('atasco'); assert.fail(`no llega la jugada ${n}: ${await p.evaluate(() => document.querySelector('.aj-aviso')?.innerText)}`); }); };
  return s;
}
/** Apunta lo que se dice en la región viva, cada vez que cambia. */
const listen = (page) => page.evaluate(() => { window.dicho = []; const lives = [...document.querySelectorAll('.aj-mesa [aria-live], .aj-mesa [role=status]')].filter((x) => !x.closest('[aria-hidden=true]')), live = lives[0]; new MutationObserver(() => { const x = live.textContent.trim(); if (x) window.dicho.push(x); }).observe(live, { childList: true, characterData: true, subtree: true }); return lives.length; });

describe('la mesa de ajedrez, en el navegador', OPTS, () => {
  it('una partida entera solo con el teclado: al paso, enroques, coronar y mate; un aviso por jugada; el final y la revancha con los colores cambiados', async (t) => {
    const s = await mesa(t); if (!s) return;
    const [nora, leo] = s.pages;
    for (const p of s.pages) assert.equal(await listen(p), 1, 'una sola región que habla');
    const go = async (page, to) => {
      for (let i = 0; i < 20; i++) {
        const at = await page.evaluate(() => { const c = document.activeElement?.dataset?.c; const cells = [...document.querySelectorAll('.aj-mesa [data-c]')]; return c ? { c, flip: cells[0].dataset.c !== 'a8' } : null; });
        assert.ok(at, 'el foco está en el tablero'); if (at.c === to) return;
        const dx = (to.charCodeAt(0) - at.c.charCodeAt(0)) * (at.flip ? -1 : 1), dy = (Number(at.c[1]) - Number(to[1])) * (at.flip ? -1 : 1);
        await page.keyboard.press(dx > 0 ? 'ArrowRight' : dx < 0 ? 'ArrowLeft' : dy > 0 ? 'ArrowDown' : 'ArrowUp');
      }
      assert.fail(`no se llega a ${to}`);
    };
    for (const p of s.pages) { for (let i = 0; i < 25 && !await p.evaluate(() => document.activeElement?.dataset?.c); i++) await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => document.activeElement?.dataset?.c), 'con el tabulador se llega al tablero'); }
    for (const [i, move] of GAME.entries()) {
      const page = i % 2 ? leo : nora;
      await go(page, move.slice(0, 2)); await page.keyboard.press(i % 3 ? 'Enter' : 'Space'); await go(page, move.slice(2, 4)); await page.keyboard.press('Enter');
      if (move[4]) { await page.waitForSelector('.aj-coronar'); await page.keyboard.press('Enter'); }
      if (i < GAME.length - 1) await s.arrives(i + 1);
      if (i === 9) { assert.equal(await s.board(nora), await s.board(leo)); await s.foto('teclado'); }
    }
    for (const p of s.pages) await p.waitForFunction(() => /jaque mate/i.test(window.dicho.at(-1) ?? ''), null, { timeout: 15_000 }).catch(() => {});      // con la máquina cargada, el último aviso tarda
    await nora.waitForTimeout(500);
    const said = await Promise.all(s.pages.map((p) => p.evaluate(() => window.dicho)));
    for (const list of said) {      // aquí se juega más deprisa que nadie: dos jugadas seguidas pueden decirse juntas, pero no se pierde ninguna ni se dice dos veces
      const told = list.join(' ').match(/(?:a [a-h][1-8]|enroque[^,.]*)/gi) ?? [];
      assert.ok(list.length <= GAME.length + 1 && told.length >= GAME.length - 1 && told.length <= GAME.length + 1 && /jaque mate/i.test(list.at(-1)), `un aviso por jugada: ${told.length} en ${GAME.length}\n${list.join('\n')}`);
    }
    await Promise.all(s.pages.map((p) => p.waitForSelector('.cla-final', { timeout: 20_000 })));
    assert.equal(await nora.locator('h1').innerText(), '¡Has ganado!'); assert.equal(await leo.locator('h1').innerText(), 'Ha ganado Nora');
    assert.equal(await nora.locator('[data-act=mate]').count(), 0); await s.foto('final');

    // «Haz tú el mate»: vale con el teclado, no cobra y se vuelve
    await leo.waitForTimeout(400); await leo.locator('.fi [data-act=mate]').click(); await leo.waitForSelector('.fi-mate [data-c="g5"]');
    await leo.locator('.fi-mate [data-c="g5"]').click(); await leo.locator('.fi-mate [data-c="f3"]').click(); await leo.waitForFunction(() => /Todavía no es mate/.test(document.querySelector('.fi-mate .aj-aviso')?.textContent)); await s.foto('casi');
    await leo.locator('.fi-mate [data-act=repetir]').click(); await leo.locator('.fi-mate [data-c="g5"]').click(); await leo.locator('.fi-mate [data-c="f7"]').click();
    await leo.waitForFunction(() => /¡Jaque mate!/.test(document.querySelector('.fi-mate .aj-aviso')?.textContent)); await s.foto('mate'); await leo.keyboard.press('Escape'); await leo.waitForSelector('.fi-mate', { state: 'detached' });
    // repasar
    await nora.locator('.fi [data-act=ver]').click(); await nora.waitForSelector('.re'); await nora.keyboard.press('Home'); for (let i = 0; i < 5; i++) await nora.keyboard.press('ArrowRight');
    assert.match(await nora.locator('.re .aj-aviso').innerText(), /al paso|come peón/i); await nora.keyboard.press('End'); assert.match(await nora.locator('.re .aj-aviso').innerText(), /mate/i); await nora.keyboard.press('Escape'); await nora.waitForSelector('.re', { state: 'detached' });
    // ¡Otra!
    for (const p of s.pages) await p.locator('[data-act=otra]').click();
    await Promise.all(s.pages.map((p) => p.waitForSelector('.aj-mesa[data-jugadas="0"]', { timeout: 20_000 })));
    assert.equal(await leo.evaluate(() => document.querySelector('.aj-mesa [data-c]').dataset.c), 'a8', 'ahora Leo juega con blancas');
    for (const p of s.pages) assert.deepEqual(p.fallos, []);
  });

  it('una partida entera solo con el dedo, en móvil: tocar y arrastrar, sin mover la página; un segundo dedo no hace nada; recargar y quedarse sin red', async (t) => {
    const s = await mesa(t, { touch: true, sizes: [{ width: 360, height: 640 }, { width: 390, height: 844 }] }); if (!s) return;
    const cdp = await Promise.all(s.pages.map((p) => p.context().newCDPSession(p)));
    const at = (page, c) => page.evaluate((sq) => { const b = document.querySelector(`.aj-mesa [data-c="${sq}"]`).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, c);
    const send = (i, type, points) => cdp[i].send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
    const tap = async (i, c) => { const p = await at(s.pages[i], c); await send(i, 'touchStart', [p]); await send(i, 'touchEnd', []); };
    const drag = async (i, from, to, second = null) => {
      const a = await at(s.pages[i], from), b = await at(s.pages[i], to); await send(i, 'touchStart', [a]);
      for (let k = 1; k <= 6; k++) { const p = { x: a.x + ((b.x - a.x) * k) / 6, y: a.y + ((b.y - a.y) * k) / 6 }; if (second && k === 3) await send(i, 'touchStart', [p, second]); else await send(i, 'touchMove', second && k > 3 ? [p, second] : [p]); }
      if (second) await send(i, 'touchEnd', [b]);      // se levanta el segundo
      await send(i, 'touchEnd', []);
    };
    for (const [i, move] of GAME.entries()) {
      const who = i % 2, page = s.pages[who], from = move.slice(0, 2), to = move.slice(2, 4);
      if (i % 4 < 2) await drag(who, from, to, i === 4 ? await at(page, 'a4') : null); else { await tap(who, from); await tap(who, to); }
      if (move[4]) { await page.waitForSelector('.aj-coronar'); await page.waitForTimeout(250); const b = await page.locator('.aj-coronar [data-promo]').first().boundingBox(); await send(who, 'touchStart', [{ x: b.x + 20, y: b.y + 20 }]); await send(who, 'touchEnd', []); }
      else { await page.waitForSelector('.aj-aviso [data-act=mover]', { timeout: 15_000 }).catch(async () => { await s.foto('atasco'); assert.fail(`${move}: ${await page.evaluate(() => document.querySelector('.aj-aviso')?.innerText)}`); }); await page.waitForTimeout(60); if (i === 1) await s.foto('confirmar'); const b = await page.locator('.aj-aviso [data-act=mover]').boundingBox(); await send(who, 'touchStart', [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]); await send(who, 'touchEnd', []); }      // en el móvil se confirma
      if (i < GAME.length - 1) await s.arrives(i + 1);
      assert.deepEqual(await page.evaluate(() => [scrollX, scrollY, document.querySelector('.aj-mesa')?.scrollTop ?? 0]), [0, 0, 0], 'la página no se mueve');
      if (i === 5) { await s.pages[0].reload(); await s.pages[0].waitForSelector('.aj-mesa[data-jugadas="6"]', { timeout: 20_000 }); assert.equal(await s.board(s.pages[0]), await s.board(s.pages[1]), 'al recargar, lo mismo'); }
      if (i === 7) {
        const [nora, leo] = s.pages; await leo.context().setOffline(true); for (const c of s.srv.ctx.gateway.connectionsOfUser(s.people[1].id)) c.ws.terminate();
        await nora.waitForFunction(() => /Volviendo/.test(document.querySelector('.aj-arriba')?.textContent), null, { timeout: 15_000 }); await s.foto('sin-red');
        await leo.context().setOffline(false); await nora.waitForFunction(() => !/Volviendo/.test(document.querySelector('.aj-arriba').textContent), null, { timeout: 30_000 });
      }
      if (i === 9) await s.foto('dedo');
    }
    await Promise.all(s.pages.map((p) => p.waitForSelector('.cla-final', { timeout: 20_000 }))); await s.foto('dedo-final');
    // la partida guardada, en su dirección: se recarga, se llega al final, y queda apuntado una vez
    const [, leo] = s.pages, row = () => s.srv.db.prepare('SELECT game_id AS id, reviewed FROM chess_games WHERE user_id = ?').get(s.people[1].id), { id } = row();
    await leo.goto(`${s.srv.url}/#/ajedrez/repasar/${id}`); await leo.waitForSelector('.re [data-c]', { timeout: 20_000 }); await leo.reload(); await leo.waitForSelector('.re [data-c]', { timeout: 20_000 });
    assert.match(await leo.locator('.re .aj-cab').innerText(), /Ganó Nora · 10 jugadas/); assert.equal(row().reviewed, 0);
    await leo.locator('.re [data-act=adelante]').tap(); assert.match(await leo.locator('.re .aj-aviso').innerText(), /Peón a e4/); await s.foto('repasar');
    await leo.locator('.re input[type=range]').fill(String(GAME.length)); assert.match(await leo.locator('.re .aj-aviso').innerText(), /Jaque mate con el caballo/);
    for (let n = 0; n < 40 && !row().reviewed; n++) await leo.waitForTimeout(50); assert.equal(row().reviewed, 1);
    const [nora] = s.pages, suya = s.srv.db.prepare('SELECT game_id AS id FROM chess_games WHERE user_id = ?').get(s.people[0].id).id;      // a quien ha ganado se le llama por su nombre
    await nora.goto(`${s.srv.url}/#/ajedrez/repasar/${suya}`); await nora.waitForSelector('.re [data-c]', { timeout: 20_000 }); assert.match(await nora.locator('.re .aj-cab').innerText(), /Ganó Nora · 10 jugadas/);
    await nora.locator('.re [data-act=adelante]').tap(); assert.match(await nora.locator('.re .aj-aviso').innerText(), /Jugada 1, de Nora/);
    await leo.goto(`${s.srv.url}/#/ajedrez/repasar/no-existe`); await leo.waitForSelector('text=Esa partida ya no está');
    for (const p of s.pages) { assert.deepEqual(p.fallos, []); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  });
});
