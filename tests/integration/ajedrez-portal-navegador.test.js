// El ajedrez por fuera de la mesa, en un navegador de verdad contra el servidor de verdad (docs/AJEDREZ.md §18, D): un robot hace las 12 lecciones y los
// 60 retos desde la pantalla, con ratón y con teclado; recargar; fallar; quedarse sin red; crear, invitar, seguir una guardada, buscar rival y salir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { openStep, tryStep } from '../../shared/clasicos/ajedrez/aprender.js';
import { legalMoves } from '../../shared/clasicos/ajedrez/reglas.js';
import { startTableServer } from '../mesas-kit.js';
import { allAnswers, answersOf, chessMatch, player } from '../ajedrez-datos-kit.js';

const ROOT = new URL('../../', import.meta.url).pathname;
let chromium = null;
for (const dir of [process.env.PLAYWRIGHT_DIR && path.join(process.env.PLAYWRIGHT_DIR, '/'), ROOT]) try { chromium ??= dir && createRequire(dir)('playwright').chromium; } catch { /* no está aquí */ }
const OPTS = { skip: !chromium && 'sin Playwright', timeout: 170_000 };

/** Servidor, cuentas amigas y una pestaña por persona. `sabe`: ya se le ha preguntado si sabe mover las piezas. */
async function monta(t, { people = ['Nora'], timings = {}, sizes = [], sabe = true, prepara = () => {} } = {}) {
  const browser = await chromium.launch().catch(() => null);
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  const srv = await startTableServer({ classics: 'real', timings, ...(process.env.PUERTO && { config: { PORT: Number(process.env.PUERTO) } }) });
  t.after(async () => { await browser.close(); await srv.close(); });
  const s = { srv, who: [], pages: [], book: JSON.parse(srv.services.chess.content()) };
  for (const name of people) {
    const who = await srv.registerUser({ username: name, grade: 3 });
    srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true'), '$.onlineIntroSeen', json('true')) WHERE id = ?").run(who.id);
    s.who.push(who);
  }
  for (let i = 0; i < people.length; i++) for (let k = i + 1; k < people.length; k++) srv.befriend(s.who[i], s.who[k]);
  await prepara(s);
  for (const [i, who] of s.who.entries()) {
    const [width, height] = sizes[i] ?? [1366, 768], context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addCookies([...who.client.cookies].map(([name, value]) => ({ name, value, url: srv.url })));
    if (sabe) await context.addInitScript((id) => { try { localStorage.setItem('tg:ajedrez:sabe', JSON.stringify({ [id]: 1 })); } catch { /* about:blank */ } }, who.id);
    const page = await context.newPage(); page.setDefaultTimeout(15_000);
    page.fallos = []; page.on('pageerror', (e) => page.fallos.push(e.message));
    page.ir = async (r, sel) => { await page.goto(`${srv.url}/#${r}`); await page.waitForSelector(sel); };
    page.toca = (sel, text) => page.locator(sel, text ? { hasText: text } : {}).first().click();
    s.pages.push(page);
  }
  s.sanas = () => { for (const page of s.pages) assert.deepEqual(page.fallos, []); };
  return s;
}
const cell = (sq) => `.aj-casillas [data-c="${sq}"]`;
/** Una jugada tocando dos casillas; o, con teclado, con las flechas desde donde esté el foco. */
async function mueve(page, { from, to, promo }, keyboard) {
  if (!keyboard) { await page.locator(cell(from)).click(); await page.locator(cell(to)).click(); } else for (const sq of [from, to]) {
    for (let n = 0; n < 20; n++) {
      const [now, key] = await page.evaluate((want) => {
        const list = [...document.querySelectorAll('.aj-casillas button')].map((b) => b.dataset.c), at = document.activeElement?.dataset?.c, i = list.indexOf(at), k = list.indexOf(want);
        return [at, i < 0 ? 'Tab' : i % 8 < k % 8 ? 'ArrowRight' : i % 8 > k % 8 ? 'ArrowLeft' : i < k ? 'ArrowDown' : 'ArrowUp'];
      }, sq);
      if (now === sq) break;
      await page.keyboard.press(key);
    }
    assert.equal(await page.evaluate(() => document.activeElement?.dataset?.c), sq, `con las flechas no se llega a ${sq}`);
    await page.keyboard.press('Enter');
  }
  if (promo) await (keyboard ? page.locator(`[data-promo=${promo}]`).press('Enter') : page.locator(`[data-promo=${promo}]`).click());
}
/** Un paso entero. Sabe que está puesto porque el tablero enseña su posición. */
async function hazPaso(page, step, keyboard) {
  const state = openStep(step);
  await page.waitForFunction((board) => { const names = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' }, cells = [...document.querySelectorAll('.aj-casillas button')]; if (cells.length !== 64) return false; const by = Object.fromEntries(cells.map((c) => [c.dataset.c, c.getAttribute('aria-label') ?? ''])); return [...board].every((ch, i) => { const sq = 'abcdefgh'[i % 8] + (8 - (i >> 3)); return ch === '.' ? !/, (peón|caballo|alfil|torre|dama|rey)/.test(by[sq]) : by[sq].includes(names[ch.toLowerCase()]); }); }, state.pos.board);
  const [answers] = answersOf([step]);
  for (const one of answers) if (step.kind === 'quiz') await (keyboard ? page.locator(`[data-opcion="${one}"]`).press('Enter') : page.locator(`[data-opcion="${one}"]`).click()); else await mueve(page, one, keyboard);
}
const pulsa = async (page, act, keyboard) => { const b = page.locator(`.le-foot [data-act=${act}]`); await b.waitFor(); const quita = () => page.locator('.rewards button').last().click({ timeout: 300 }).catch(() => {}); if (!keyboard) { await hasta(async () => { if (await b.click({ timeout: 1000 }).then(() => true, () => false)) return true; await quita(); return false; }, `no se puede tocar «${act}»`); return; } await hasta(async () => { if (await page.evaluate((a) => document.activeElement?.dataset?.act === a, act)) return true; await quita(); return false; }, `el foco no llega a «${act}»`); await page.keyboard.press('Enter'); };      // un logro puede llegar justo ahora y ponerse delante
const learned = (s, i = 0) => s.srv.services.chess.mine({ id: s.who[i].id }).learned;
const hasta = async (fn, what, ms = 15_000) => { for (let n = 0; n < ms / 50; n++) { if (await fn()) return; await new Promise((ok) => { setTimeout(ok, 50); }); } assert.fail(what); };

for (const keyboard of [false, true]) {
  const how = keyboard ? 'con teclado' : 'con ratón', sizes = keyboard ? [[1366, 768]] : [[390, 844]];
  test(`un robot hace las 12 lecciones ${how}, una detrás de otra, y sale el diploma`, OPTS, async (t) => {
    const s = await monta(t, { sizes }); if (!s) return;
    const [page] = s.pages;
    await page.ir('/ajedrez/aprender', '.ap-l'); assert.equal(await page.locator('.ap-l').count(), 12);
    await page.toca('[data-act=seguir]');
    for (const [i, lesson] of s.book.lessons.entries()) {
      await page.waitForFunction((title) => document.querySelector('.le-titulo')?.textContent === title, lesson.title);
      for (const [n, step] of lesson.steps.entries()) { await hazPaso(page, step, keyboard).catch(async (e) => { throw new Error(`${lesson.id}, paso ${n + 1}: ${e.message}\n${await page.locator('.le').innerText()}\nfoco: ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 200))}`); }); if (n < lesson.steps.length - 1) await pulsa(page, 'seguir', keyboard); }
      await page.waitForSelector('.le-premio');
      await page.locator('.rewards button').last().click({ timeout: 300 }).catch(() => {});
      await hasta(async () => { if (!await page.locator('.rewards').count()) return true; await page.locator('.rewards button').last().click({ timeout: 300 }).catch(() => {}); return false; }, 'los premios no se cierran');
      if (i < 11) { await pulsa(page, 'siguiente', keyboard); }
    }
    assert.equal(learned(s).length, 12);
    await page.toca('.le-foot [data-act=diploma]'); await page.waitForSelector('.di-hoja'); assert.match(await page.locator('.di-hoja').innerText(), /Nora/);
    await page.reload(); await page.waitForSelector('.di-hoja'); s.sanas();
  });
  for (const [kind, stepKind] of [['mate', 'mate'], ['cometela', 'take']]) test(`un robot hace los 30 retos de «${kind}» ${how}`, OPTS, async (t) => {
    const s = await monta(t, { sizes }); if (!s) return;
    const [page] = s.pages, list = s.book[kind];
    await page.ir(`/ajedrez/retos/${kind}`, '.le .aj-tablero');
    for (const [i, one] of list.entries()) {
      await hazPaso(page, { ...one, kind: stepKind }, keyboard);
      await page.waitForSelector('.le-dice.es-bien');
      await hasta(async () => { if (!await page.locator('.rewards').count()) return true; await page.locator('.rewards button').last().click({ timeout: 300 }).catch(() => {}); return false; }, 'los premios no se cierran');
      if (i < 29) { await pulsa(page, 'siguiente', keyboard); }
    }
    await page.waitForSelector('.le-foot [data-act=fin]');
    await hasta(() => learned(s).length === 30, 'no han llegado los 30 al servidor', 90_000);
    s.sanas();
  });
}

test('fallar no cuenta nada: se dice por qué, se prueba otra vez y a los dos fallos la pista sale sola; al recargar se sigue por el mismo paso', OPTS, async (t) => {
  const s = await monta(t); if (!s) return;
  const [page] = s.pages, step = { ...s.book.mate[0], kind: 'mate' };
  await page.ir('/ajedrez/retos/mate', '.le .aj-tablero');
  const bad = legalMoves(openStep(step).pos).find((m) => tryStep(step, openStep(step), m).status === 'again');
  for (let n = 1; n <= 2; n++) { await mueve(page, bad); await page.waitForSelector('.le-foot [data-act=otra]'); assert.match(await page.locator('.le-dice').innerText(), /Todavía no es mate/); await page.toca('.le-foot [data-act=otra]'); }
  assert.match(await page.locator('.le-dice').innerText(), /Te doy una pista/); assert.equal(await page.locator('.aj-marca.es-pista').count(), 1);
  assert.deepEqual(learned(s), []);
  await page.reload(); await hazPaso(page, step); await page.waitForSelector('.le-premio'); assert.equal(learned(s).length, 1);
  // una lección, a medias
  const [lesson] = s.book.lessons;
  await page.ir(`/ajedrez/leccion/${lesson.id}`, '.le .aj-tablero');
  await hazPaso(page, lesson.steps[0]); await pulsa(page, 'seguir'); await hazPaso(page, lesson.steps[1]);
  await page.reload(); await page.waitForSelector('.le-pasos .es-este'); assert.equal(await page.locator('.le-pasos .es-hecho').count(), 2); await hazPaso(page, lesson.steps[2]);
  // la que no existe, a la lista
  await page.ir('/ajedrez/leccion/no-existe', '.ap-l'); s.sanas();
});

test('sin red: la lección se sigue, se dice que no se ha guardado y no se enseñan monedas; al volver la red se guarda sola', OPTS, async (t) => {
  const s = await monta(t); if (!s) return;
  const [page] = s.pages, [lesson] = s.book.lessons, context = page.context();
  await page.ir(`/ajedrez/leccion/${lesson.id}`, '.le .aj-tablero');
  await page.route('**/api/classics/chess/learned', (route) => route.abort());
  for (const [n, step] of lesson.steps.entries()) { await hazPaso(page, step); if (n < lesson.steps.length - 1) await pulsa(page, 'seguir'); }
  await page.waitForSelector('.le-sinred'); assert.match(await page.locator('.le-sinred').innerText(), /No se ha guardado/); assert.equal(await page.locator('.le-premio').count(), 0); assert.deepEqual(learned(s), []);
  assert.equal(await page.locator('.le-foot [data-act=siguiente]').count(), 1, 'y se puede seguir');
  await page.unroute('**/api/classics/chess/learned');
  await context.setOffline(true); await context.setOffline(false);
  await page.waitForSelector('.le-guardado'); assert.deepEqual(learned(s), [lesson.id]); s.sanas();
});

test('sin permiso para jugar en línea se aprende igual; con el ajedrez apagado, ni menú ni lecciones, y las cartas siguen', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'], prepara: ({ srv, who }) => { srv.db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(who[0].id); } }); if (!s) return;
  const [off, on] = s.pages;
  await off.ir('/ajedrez', '.ma .cla-hero');
  for (const act of ['crear', 'rapida', 'codigo']) assert.equal(await off.locator(`.cla-hero [data-act=${act}]`).isDisabled(), true, act);
  assert.match(await off.locator('.cla-hero__porque').innerText(), /Aprender y los retos sí puedes/);
  await off.ir('/clasicos/ajedrez/crear', '.resting, .cla-aviso, .cr'); assert.match(await off.locator('.cr').innerText(), /no puedes jugar en línea/i);
  const step = { ...s.book.cometela[0], kind: 'take' };
  await off.ir('/ajedrez/retos/cometela', '.le .aj-tablero'); await hazPaso(off, step); await off.waitForSelector('.le-premio');
  await on.ir('/clasicos', '.me-juego.es-ajedrez');
  s.srv.services.control.update(null, { modes: { chess: false } });
  await on.waitForSelector('.me-juego.es-ajedrez', { state: 'detached' }); assert.equal(await on.locator('.me-juego.cla-hero [data-act=crear]').isEnabled(), true);
  await off.waitForFunction(() => /El ajedrez está descansando/.test(document.querySelector('#view').innerText));
  for (const r of ['/ajedrez', '/ajedrez/aprender', '/ajedrez/leccion/torre', '/ajedrez/retos/mate', '/clasicos/ajedrez/crear', '/clasicos/ajedrez/rapida', '/ajedrez/diploma']) { await on.goto('about:blank'); await on.goto(`${s.srv.url}/#${r}`); await on.waitForFunction(() => /descansando/.test(document.querySelector('#view')?.innerText ?? '')); }
  s.sanas();
});

test('en dos toques: del menú a la sala. Con el código entra otra persona, se deja para otro día, se sigue, y salir es rendirse', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'], sizes: [[1366, 768], [390, 844]] }); if (!s) return;
  const [nora, leo] = s.pages;
  await nora.ir('/ajedrez', '.ma .cla-hero'); await nora.toca('.cla-hero [data-act=crear]'); await nora.waitForSelector('.cr-opciones');
  await nora.toca('.cr-colores [data-valor=w]'); await nora.toca('.cla-pie [data-act=crear]'); await nora.waitForSelector('.es-duelo');
  const code = (await nora.locator('.cla-letras').innerText()).replace(/\s/g, ''), room = () => s.srv.room(code);
  await leo.ir(`/unirse/${code}`, '.unirse-room__text'); assert.match(await leo.locator('.unirse-room__text').innerText(), /Ajedrez/); await leo.toca('.btn', 'Sentarme'); await leo.waitForSelector('.es-duelo');
  await nora.reload(); await nora.waitForSelector('.es-duelo'); await hasta(() => [...room().members.values()].filter((m) => m.connected).length === 2, 'no vuelve');
  const manda = async () => { for (const page of s.pages) if (await page.locator('[data-act=empezar]').isVisible()) return page; return null; };
  await hasta(manda, 'nadie puede empezar'); await (await manda()).toca('[data-act=empezar]');
  await Promise.all(s.pages.map((p) => p.waitForSelector('.aj-mesa:not(.es-vacia)')));
  const juega = async (page, from, to) => { const before = room().engine.t.state.game.moves; await mueve(page, { from, to }); const ok = page.locator('.btn', { hasText: '¡Mover!' }); if (await ok.isVisible().catch(() => false)) await ok.click(); await hasta(() => room().engine.t.state.game.moves !== before, `${from}${to} no llega`); };
  for (const [page, from, to] of [[nora, 'e2', 'e4'], [leo, 'e7', 'e5'], [nora, 'g1', 'f3'], [leo, 'b8', 'c6']]) await juega(page, from, to);
  // seguir jugando, dejarla
  await leo.toca('.es-salir'); assert.match(await leo.locator('.modal').innerText(), /Si sales ahora, gana Nora\. También puedes dejarla para otro día\./); await leo.toca('.modal [data-act=seguir]'); await leo.waitForSelector('.modal', { state: 'detached' });
  await leo.toca('.es-salir'); await leo.toca('.modal [data-act=otro-dia]'); await nora.toca('.aj-aviso .btn', 'Vale'); await hasta(() => room().phase === 'finished', 'no se guarda');
  await nora.waitForFunction(() => /Seguimos otro día/.test(document.querySelector('#view').innerText));      // si no, aún está jugando y se le pregunta si quiere salir
  await nora.goto(`${s.srv.url}/#/clasicos/mias`); await nora.waitForSelector('.ma-partidas [data-act=seguir-ajedrez]'); await nora.reload(); await nora.toca('.ma-partidas [data-act=seguir-ajedrez]');
  await nora.waitForSelector('.cr-guardada'); assert.equal(await nora.locator('.cr-colores').count(), 0, 'cada cual sigue con su color'); await nora.toca('.cla-pie [data-act=crear]');
  await nora.waitForSelector('.es-guardada .aj-tablero'); assert.match(await nora.locator('.es-guardada').innerText(), /Seguís una partida guardada[^]*blancas/);
  // «Invitar a Leo», lo primero
  await hasta(async () => /Invitar a Leo/.test(await nora.locator('.es-invitar .btn').first().innerText()), 'no sale su invitación'); await leo.goto(`${s.srv.url}/#/ajedrez`); await leo.waitForSelector('.ma');
  await hasta(async () => /Invitar a Leo/.test(await nora.locator('.es-invitar .btn').first().innerText()), 'no sale su invitación'); await nora.toca('.es-invitar .btn');
  await leo.waitForSelector('.onglobal-invite'); assert.match(await leo.locator('.onglobal-invite').innerText(), /Ajedrez · caduca/); await leo.toca('.onglobal-invite [data-act=unirme]'); await leo.waitForSelector('.es-guardada .aj-tablero');
  const code2 = (await nora.locator('.cla-letras').innerText()).replace(/\s/g, ''), room2 = () => s.srv.room(code2);
  await nora.toca('[data-act=empezar]'); await Promise.all(s.pages.map((p) => p.waitForSelector('.aj-mesa:not(.es-vacia)')));
  assert.equal(room2().engine.t.state.game.moves, 'e2e4e7e5g1f3b8c6');
  const j2 = async (page, from, to) => { const before = room2().engine.t.state.game.moves; await mueve(page, { from, to }); const ok = page.locator('.btn', { hasText: '¡Mover!' }); if (await ok.isVisible().catch(() => false)) await ok.click(); await hasta(() => room2().engine.t.state.game.moves !== before, `${from}${to} no llega`); };
  await j2(nora, 'f1', 'c4'); await j2(leo, 'f8', 'c5');
  await leo.toca('.es-salir'); await leo.toca('.modal [data-act=salir]'); await leo.waitForSelector('.ma');
  assert.equal(room2().engine.t.state.game.end.reason, 'resign'); await nora.waitForFunction(() => /¡Has ganado!/.test(document.querySelector('#view').innerText));
  assert.equal(s.srv.services.chess.mine({ id: s.who[1].id }).games[0].result, 'lost'); s.sanas();
});

test('buscar rival: un reto mientras; a los 20 s y al minuto se dice; al llegar alguien, a la mesa', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'], sizes: [[390, 844], [1366, 768]], sabe: false }); if (!s) return;
  const [nora, leo] = s.pages, step = { ...s.book.mate[0], kind: 'mate' };
  await nora.addInitScript(() => { const now = Date.now; window.__mas = 0; Date.now = () => now() + window.__mas; });
  await nora.ir('/clasicos/ajedrez/rapida', '.ap-sabes'); await nora.toca('[data-act=sabe]'); await nora.waitForSelector('.co-barra[data-estado=searching]');
  await hazPaso(nora, step); await nora.waitForSelector('.le-foot [data-act=siguiente]'); await hasta(() => learned(s).length === 1, 'el reto no se guarda');
  await nora.evaluate(() => { window.__mas += 21_000; }); await nora.waitForFunction(() => /te avisamos/.test(document.querySelector('.co-barra').innerText));
  await nora.waitForFunction(() => { if (document.querySelector('.co-oferta [data-act=sala]')) return true; window.__mas += 30_000; return false; }, null, { polling: 600 });      // cada latido vuelve a poner la hora en su sitio assert.match(await nora.locator('.co-barra').innerText(), /Ahora mismo no hay nadie más/); await nora.toca('[data-act=seguir-retos]');
  await nora.toca('.le-foot [data-act=siguiente]');
  // Leo dice que no sabe: a aprender. La segunda vez ya no se le pregunta
  await leo.ir('/clasicos/ajedrez/rapida', '.ap-sabes'); await leo.toca('[data-act=ensename]'); await leo.waitForSelector('.ap-l');
  await leo.ir('/clasicos/ajedrez/rapida', '.le, .aj-mesa');
  await Promise.all(s.pages.map((p) => p.waitForSelector('.aj-mesa:not(.es-vacia)'))); s.sanas();
});

test('en el menú de Clásicos, «Invitar» pregunta a cuál; en el del ajedrez, no', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'] }); if (!s) return;
  const [nora, leo] = s.pages;
  await leo.ir('/perfil', '.perfil-card'); await nora.ir('/clasicos', '.cla-amigos__lista .btn'); await nora.toca('.cla-amigos__lista .btn');
  await nora.waitForSelector('.me-cuales'); assert.match(await nora.locator('.me-cuales').innerText(), /La Última Carta[^]*Ajedrez/); await nora.toca('.me-cual[data-juego=cards]');
  await nora.waitForSelector('.cla-espera:not(.es)'); await leo.waitForSelector('.onglobal-invite'); assert.match(await leo.locator('.onglobal-invite').innerText(), /La Última Carta · caduca/); await leo.toca('[data-act=ahora-no]');
  await nora.ir('/ajedrez', '.cla-amigos__lista .btn'); await nora.locator('.modal [data-act], .modal .btn', { hasText: 'Salir' }).first().click({ timeout: 1500 }).catch(() => {}); await nora.waitForSelector('.ma .cla-amigos__lista .btn');
  await nora.toca('.cla-amigos__lista .btn'); await nora.waitForSelector('.cla-espera.es'); await leo.waitForSelector('.onglobal-invite'); assert.match(await leo.locator('.onglobal-invite').innerText(), /Ajedrez · caduca/); s.sanas();
});

/** Lo que está mal en la pantalla: lo que se sale, los botones de menos de 44, la letra de menos de 13, lo cortado y un tablero de menos de 320. */
const wrong = (p) => p.evaluate(() => {
  const out = new Set(), W = innerWidth, name = (e) => `${String(e.className || e.tagName).slice(0, 60)} «${e.textContent.trim().slice(0, 24)}»`;
  const shown = (e) => { const c = e.getBoundingClientRect(); return c.width && c.height && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only, [hidden]'); };
  if (document.documentElement.scrollWidth > W) out.add(`la página mide ${document.documentElement.scrollWidth}`);
  const root = document.querySelector('.modal') ?? document.querySelector('#view'), board = document.querySelector('.le .aj-tablero, .aj-mesa .aj-tablero');
  if (board && board.offsetWidth < 319) out.add(`el tablero mide ${board.offsetWidth}`);
  if (board && root.contains(board) && (board.getBoundingClientRect().right > W + 1 || board.getBoundingClientRect().left < -1)) out.add('el tablero se sale');
  for (const e of root.querySelectorAll('button, a, summary, [role=radio], [role=switch]')) if (shown(e) && !e.closest('.aj-casillas, .ayuda-tab') && (e.offsetHeight < 44 || e.offsetWidth < 44)) out.add(`${e.offsetWidth}×${e.offsetHeight} ${name(e)}`);
  for (const e of root.querySelectorAll('*')) {
    if (e.closest('svg, .ayuda-tab') || !shown(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const c = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (parseFloat(s.fontSize) < 13) out.add(`letra de ${s.fontSize} en ${name(e)}`);
    if (c.right > W + 1 || c.left < -1) out.add(`se sale ${name(e)}`);
    if (s.overflow !== 'visible' && s.overflow !== 'auto' && e.scrollWidth > e.clientWidth + 1) out.add(`cortado ${name(e)}`);
    const line = document.createRange(); line.selectNodeContents(e); const w = line.getBoundingClientRect();
    const box = e.closest('.btn, .ap-l, .ap-reto, .me-cual, .le-op, .cla-op, .cla-version, .es-silla, .le-dice'), b = box?.getBoundingClientRect();
    if (b && (w.right > b.right + 1 || w.left < b.left - 1) && !e.matches('em, i')) out.add(`se sale de su caja ${name(e)}`);
  }
  if (document.querySelector('#view [style*="font"]')) out.add('letra en línea');
  return [...out];
});
const SIZES = [[360, 640], [390, 844], [844, 390], [820, 1180], [1024, 768], [1366, 768]];
/** De qué manera se mira: la letra grande del juego, la de dislexia, más contraste, y la letra del navegador al doble. */
const LOOKS = { normal: '', grande: 'large-text', dislexia: 'dyslexia', contraste: 'high-contrast', doble: null };
async function repasa(t, sizes, looks) {
  const s = await monta(t, { people: ['Nora', 'Leo'], prepara: ({ srv, who, book }) => {
    const people = [player(who[0], 'w'), player(who[1], 'b')], add = (reason, winners) => srv.services.classics.settle(chessMatch(people, { reason, winners }));
    add('resign', [0]); add('agreed', []); add('adjourned', []);
    const all = allAnswers(book); for (const { id } of book.lessons) srv.services.chess.learn(who[1].id, id, all.get(id));
    for (const x of book.lessons.slice(0, 3)) srv.services.chess.learn(who[0].id, x.id, all.get(x.id));
  } }); if (!s) return;
  const [nora, leo] = s.pages, quiz = s.book.lessons.find((l) => l.steps[0].kind === 'quiz' || l.steps.some((x) => x.kind === 'quiz')), bad = [];
  const at = quiz.steps.findIndex((x) => x.kind === 'quiz'), game = s.srv.services.chess.mine({ id: s.who[0].id }).games.find((g) => g.result === 'open');
  await leo.ir('/ajedrez', '.ma');
  const SCREENS = [['menu-clasicos', '/clasicos', '.me-juego.es-ajedrez'], ['menu-ajedrez', '/ajedrez', '.ma .cla-amigos__lista li'], ['aprender', '/ajedrez/aprender', '.ap-l.es-ahora'], ['leccion', '/ajedrez/leccion/torre', '.le .aj-tablero'], ['leccion-pregunta', `/ajedrez/leccion/${quiz.id}`, '.le-op'], ['retos', '/ajedrez/retos/mate', '.le .aj-tablero'], ['retos-elegir', '/ajedrez/retos/mate', '.le .aj-tablero'],
    ['diploma', '/ajedrez/diploma', '.di .cla-aviso'], ['crear', '/clasicos/ajedrez/crear', '.cr-opciones'], ['seguir', `/clasicos/ajedrez/crear?seguir=${game.id}`, '.cr-guardada'], ['partidas', '/clasicos/mias', '.ma-partidas li'], ['cola', '/clasicos/ajedrez/rapida', '.co-barra[data-estado=searching]'], ['espera', null, '.es-duelo'], ['ayuda', '/ayuda?seccion=clasicos', '.ayuda-section']];
  for (const size of sizes) for (const look of looks) {
    await nora.setViewportSize({ width: size[0], height: size[1] });
    for (const [name, route, sel] of SCREENS) {
      if (name === 'ayuda' && look === 'doble') continue;      // la Ayuda entera es de todos los juegos
      if (route) {
        await nora.goto('about:blank'); await nora.goto(`${s.srv.url}/#/perfil`); await nora.evaluate(([k, v]) => sessionStorage.setItem(k, v), [`tg:ajedrez:leccion:${s.who[0].id}:${quiz.id}`, JSON.stringify(answersOf(quiz.steps.slice(0, at)))]);
        await nora.goto(`${s.srv.url}/#${route}`);
      } else { await nora.goto(`${s.srv.url}/#/clasicos/ajedrez/crear?seguir=${game.id}`); await nora.toca('.cla-pie [data-act=crear]'); }
      await nora.waitForSelector(sel); await nora.evaluate(([cls, big]) => { if (cls) document.documentElement.classList.add(cls); if (big) document.documentElement.style.fontSize = '200%'; return document.fonts.ready; }, [LOOKS[look], look === 'doble']);
      if (name === 'retos-elegir') { await nora.toca('[data-act=elegir]'); await nora.waitForSelector('.le-lista'); }
      await nora.waitForTimeout(350);
      for (const x of await wrong(nora)) bad.push(`${size.join('×')} ${look} ${name}: ${x}`);
      if (process.env.FOTOS) await nora.screenshot({ path: path.join(process.env.FOTOS, `${name}--${size.join('x')}${look === 'normal' ? '' : `-${look}`}.png`), fullPage: name !== 'retos-elegir' });
      if (name === 'espera') { await nora.evaluate(() => { location.hash = '#/ajedrez'; }); await nora.waitForSelector('.ma'); }
    }
  }
  if (process.env.FOTOS) console.log(bad.join('\n')); assert.deepEqual(bad, []); s.sanas();
}
for (const size of SIZES) test(`${size.join('×')}: nada se sale, todo se puede tocar y se lee`, OPTS, (t) => repasa(t, [size], ['normal']));
for (const look of ['grande', 'dislexia', 'contraste', 'doble']) test(`móvil pequeño, ${look}: tampoco`, OPTS, (t) => repasa(t, [[360, 640]], [look]));
