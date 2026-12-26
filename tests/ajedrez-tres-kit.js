// Tres personas, cada una en su navegador, contra el servidor de verdad: lo que comparten las pruebas de ajedrez que lo necesitan (ajedrez-tres y ajedrez-repaso).
// Nora (blancas) y Leo juegan y Sara mira. FOTOS=<carpeta> deja capturas (ESCALA=2, al doble); PUERTO=n, en ese puerto.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startTableServer } from './mesas-kit.js';

const ROOT = new URL('../', import.meta.url).pathname;
let chromium = null;
for (const dir of [process.env.PLAYWRIGHT_DIR && path.join(process.env.PLAYWRIGHT_DIR, '/'), ROOT]) try { chromium ??= dir && createRequire(dir)('playwright').chromium; } catch { /* no está aquí */ }
export const OPTS = { skip: !chromium && 'sin Playwright', timeout: 170_000 };
const SIZES = [{ width: 390, height: 844 }, { width: 1366, height: 768 }, { width: 820, height: 1180 }, { width: 1024, height: 768 }];
export const hasta = async (fn, what, ms = 20_000) => { for (let n = 0; n < ms / 50; n++) { if (await fn()) return; await new Promise((ok) => { setTimeout(ok, 50); }); } assert.fail(what); };

/** Servidor con su base en disco (para apagarlo y encenderlo), y una pestaña por persona. */
export async function monta(t, { people = ['Nora', 'Leo', 'Sara'], timings = {}, teacher = null, sizes = SIZES, friends = true } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'tg-ajedrez-')), servers = [], browser = await chromium.launch().catch(() => null), s = { srv: null, who: [], pages: [], code: null };
  const start = async (at) => { s.srv = await startTableServer({ classics: 'real', timings, config: { DATA_DIR: dir, PORT: at } }); servers.push(s.srv); };
  t.after(async () => { await browser?.close(); for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); });
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  await start(Number(process.env.PUERTO ?? 0)); const at = Number(new URL(s.srv.url).port);
  for (const [i, username] of people.entries()) {
    const who = await s.srv.registerUser({ username, grade: 3 + (i % 3), avatar: ['michi', 'lumi', 'pompa', 'bolt'][i] }); s.who.push(who); if (username === teacher) s.srv.services.users.setTeacher(who.id, true);
    s.srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true'), '$.onlineIntroSeen', json('true')) WHERE id = ?").run(who.id);
    const context = await browser.newContext({ viewport: sizes[i], serviceWorkers: 'block', deviceScaleFactor: Number(process.env.ESCALA ?? 1) });
    await context.addCookies([...who.client.cookies].map(([name, value]) => ({ name, value, url: s.srv.url })));
    await context.addInitScript((id) => { try { localStorage.setItem('tg:ajedrez:sabe', JSON.stringify({ [id]: 1 })); } catch { /* about:blank */ } }, who.id);
    const page = await context.newPage(); page.setDefaultTimeout(20_000); s.pages.push(page);
    Object.assign(page, { quien: username, fallos: [] });
    page.on('pageerror', (e) => page.fallos.push(e.message)); page.on('console', (m) => { if (/Content Security Policy|\[ajedrez\]|\[Clásicos\]/i.test(m.text())) page.fallos.push(m.text()); });
    // «¡Y además…!» sale a los 2,6 s del final y, con la máquina cargada, tapaba «¡Otra!» antes de que la prueba la tocara: si está en medio, se pasa a toques, como haría cualquiera
    await page.addLocatorHandler(page.locator('.rewards'), async () => { for (let n = 0; n < 60 && await page.evaluate(() => { const el = document.querySelector('.rewards'); el?.click(); return !!el; }); n++) await page.waitForTimeout(150); });
    page.ir = async (r, sel) => { await page.goto(`${s.srv.url}/#${r}`); if (sel) await page.waitForSelector(sel); };
    page.toca = (sel, text) => page.locator(sel, text ? { hasText: text } : {}).first().click();
    page.dice = (re) => page.waitForFunction(([src, flags]) => new RegExp(src, flags).test(document.querySelector('#view')?.innerText ?? ''), [re.source, re.flags]).catch(async () => { await s.foto('atasco'); assert.fail(`${username} no ve ${re}. Ve: ${(await page.locator('#view').innerText()).slice(0, 600)}`); });
  }
  if (friends) for (let i = 0; i < people.length; i++) for (let k = i + 1; k < people.length; k++) s.srv.befriend(s.who[i], s.who[k]);
  s.foto = async (name) => { if (process.env.FOTOS) for (const p of s.pages) await p.screenshot({ path: path.join(process.env.FOTOS, `${name}-${p.quien.toLowerCase()}.png`) }).catch(() => {}); };
  s.room = () => s.srv.room(s.code);
  s.game = () => s.room().engine.t.state.game;
  s.mesa = (pages = s.pages) => Promise.all(pages.map((p) => p.waitForSelector('.aj-mesa:not(.es-vacia)')));
  s.reinicia = async (between) => { await s.srv.stop(); assert.deepEqual(s.srv.warnings, []); await between?.(); await start(at); };
  /** Nora crea, Leo se sienta con el código, Sara mira. Cada cual, desde su pantalla. */
  s.abre = async ({ time = '10+0', color = 'w', help = true } = {}) => {
    const [nora, leo, sara] = s.pages;
    await nora.ir('/ajedrez', '.ma .cla-hero'); await nora.toca('.cla-hero [data-act=crear]'); await nora.waitForSelector('.cr-opciones');
    await nora.toca(`.cr-tiempos [data-valor="${time}"]`); await nora.toca(`.cr-colores [data-valor=${color}]`); await nora.toca(`.cr-modos [data-valor=${help}]`); await nora.toca('.cla-pie [data-act=crear]'); await nora.waitForSelector('.es-duelo');
    s.code = (await nora.locator('.cla-letras').innerText()).replace(/\s/g, '');
    await leo.ir(`/unirse/${s.code}`, '.unirse-room__text'); await leo.toca('.btn', 'Sentarme'); await leo.waitForSelector('.es-duelo');
    if (sara) { await sara.ir(`/unirse/${s.code}`, '.unirse-room__text'); await sara.toca('.btn', 'Mirar'); await sara.waitForSelector('.es-duelo'); }
    await nora.toca('[data-act=empezar]'); await s.mesa();
  };
  /** Una jugada tocando dos casillas; en el móvil, además, «¡Mover!». Después, la ven las tres personas. */
  s.juega = async (page, move, { all = s.pages, sent = true } = {}) => {
    const from = move.slice(0, 2), to = move.slice(2, 4), promo = move[4], n = Number(await page.locator('.aj-mesa').getAttribute('data-jugadas'));
    await page.locator(`.aj-mesa [data-c="${from}"]`).click(); await page.locator(`.aj-mesa [data-c="${to}"]`).click();
    if (promo) await page.locator(`[data-promo=${promo}]`).click();
    const yes = page.locator('.aj-aviso [data-act=mover]'); if (!promo && await yes.isVisible().catch(() => false)) await yes.click();
    if (!sent) return;
    for (const p of all) await p.waitForFunction((k) => Number(document.querySelector('.aj-mesa')?.dataset.jugadas) >= k || document.querySelector('.cla-final'), n + 1).catch(async () => { await s.foto('atasco'); assert.fail(`${p.quien} no ve ${move}: ${await p.locator('#view').innerText()}`); });
  };
  s.sigue = async (moves, opts) => { for (const move of moves.split(' ')) await s.juega(s.pages[(s.game().moves.length / 4) % 2], move, opts); };
  s.acaba = async (page, act) => { await page.toca('.aj-mesa [data-act=acabar]'); await page.waitForTimeout(700); await page.toca(`.aj-panel [data-act=${act}], .aj-opcion[data-act=${act}]`); };
  s.tablero = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.aj-mesa [data-c]')].map((b) => [b.dataset.c, (b.getAttribute('aria-label') ?? '').match(/(peón|caballo|alfil|torre|dama|rey) \S+/)?.[0] ?? ''])));
  s.corta = async (i) => { await s.pages[i].context().setOffline(true); for (const c of s.srv.ctx.gateway.connectionsOfUser(s.who[i].id)) c.ws.terminate(); };
  s.vuelve = (i) => s.pages[i].context().setOffline(false);
  s.final = (pages = s.pages) => Promise.all(pages.map((p) => p.waitForSelector('.cla-final')));
  s.bien = () => { for (const p of s.pages) assert.deepEqual(p.fallos, [], p.quien); assert.deepEqual(s.srv.warnings, []); };
  s.guardadas = (i) => s.srv.db.prepare('SELECT result, reason, plies FROM chess_games WHERE user_id = ? ORDER BY ended_at').all(s.who[i].id);
  return s;
}
