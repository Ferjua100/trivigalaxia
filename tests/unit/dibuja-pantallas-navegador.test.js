// «Dibuja y adivina»: cómo se ve, en un navegador de verdad y con la CSP estricta (docs/DIBUJA.md). El arte (public/js/art/clasicos/dibuja*.js) y las piezas de la mesa
// (public/js/views/dibuja/piezas.js): que se pintan sin atributo style ni filtros, que el dibujo se ve entero hasta con el teclado de un móvil abierto, y que cada cual
// sabe si dibuja, adivina o espera. Sin Playwright se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPTS } from '../navegador-kit.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), O = { ...OPTS, timeout: 110_000 }, sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const CSS = ['/css/tokens.css', '/css/base.css', '/css/components.css', '/css/views/clasicos-sala.css', '/css/views/dibuja-lienzo.css', '/css/views/dibuja-arte.css', '/css/views/dibuja.css'];
const PAGE = `<!doctype html><html lang="es" class="reduce-motion"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prueba</title>${CSS.map((c) => `<link rel="stylesheet" href="${c}">`).join('')}</head><body><main id="view"></main></body></html>`;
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

async function abrir(t, { width = 1366, height = 657, touch = false } = {}) {
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage(), fallos = [];
  t.after(() => context.close());
  page.on('pageerror', (e) => fallos.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || /Content.Security|Refused/i.test(m.text())) fallos.push(m.text()); });
  await page.route('**/prueba-dibuja', (route) => route.fulfill({ body: PAGE, contentType: 'text/html; charset=utf-8', headers: { 'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:" } }));
  await page.goto(`${url}prueba-dibuja`);
  return { page, fallos };
}
/** Pinta la mesa de quien adivina, con un dibujo cualquiera. `tapa`: lo que tapa el teclado. */
const mesa = (page, o = {}) => page.evaluate(async ({ tapa = 0, fichas = '', papel = 'adivina', carta = 'paraguas' }) => {
  const [P, camino, lamina, lienzo] = await Promise.all(['/js/views/dibuja/piezas.js', '/js/art/clasicos/dibuja-camino.js', '/js/views/dibuja/lamina.js', '/js/views/dibuja/lienzo.js'].map((x) => import(x)));
  const dichas = [], people = [{ name: 'NORA', avatar: 'michi', team: 'ceras' }, { name: 'LEO', avatar: 'rayo', team: 'ceras' }];
  const hoja = P.tapeteEl({ celo: papel !== 'dibuja' }), say = fichas ? P.letrasEl({ boxes: fichas.split(' ').map((x) => x.length), tray: [...fichas.replace(' ', ''), 's', 'm', 'r'].reverse(), onSay: (w) => dichas.push(w) }) : P.decirEl({ onSay: (w) => dichas.push(w) });
  const turno = papel === 'espera' ? P.turnoEl({ que: 'espera', title: 'Le toca a VEGA', cara: P.caraEl({ avatar: 'unicornio', team: 'rotus' }), luego: 'Si fallan, os toca' }) : P.turnoEl({ que: papel, title: papel === 'dibuja' ? '¡Dibuja!' : '¡Te toca adivinar!', line: 'Dibuja NORA, de tu equipo' });
  turno.reloj(34, 60);
  const card = P.tarjetaEl({ card: { w: carta }, type: 'trastos' }), el = P.mesaEl({ papel, cls: fichas ? 'es-fichas' : '', cab: [P.botonEl('Salir de la partida', '<')], turno: turno.el, hoja: hoja.el, tira: papel === 'dibuja' ? null : camino.tiraEl({ len: 27, types: ['vivos', 'rico', 'trastos'], teams: [{ id: 'ceras', at: 12 }, { id: 'rotus', at: 9 }], turn: 0 }),
    medio: [papel === 'dibuja' ? card.el : null, P.dichoEl({ said: [{ seat: 1, w: 'seta' }, { seat: 1, w: null }], people })], pie: papel === 'adivina' ? say.el : null });
  document.getElementById('view').replaceChildren(el); window.fin?.(); window.fin = P.encajar(el, { height: tapa ? innerHeight - tapa : null });
  if (papel === 'dibuja') lienzo.mountLienzo(hoja.host); else lamina.mountLamina(hoja.host, { label: 'El dibujo de NORA' });
  say.input?.focus({ preventScroll: true }); Object.assign(window, { dichas, el });
  await document.fonts.ready; await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); });
  const caja = (sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return b && b.width ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null; };
  return { alto: innerHeight - tapa, ancho: innerWidth, sobra: document.documentElement.scrollWidth - innerWidth, forma: el.dataset.forma, corta: el.classList.contains('es-corta'), hoja: caja('.li-hoja'), turno: caja('.dib-turno'), decir: caja('.dib-decir__i'), fichas: caja('.dib-fichas'), foco: document.activeElement?.className ?? '' };
}, o);
const dentro = (m, b, name) => { assert.ok(b, `${name}: no se ve`); assert.ok(b.x >= -1 && b.y >= -1 && b.x + b.w <= m.ancho + 1 && b.y + b.h <= m.alto + 1, `${name} se sale: ${JSON.stringify(b)} en ${m.ancho}×${m.alto}`); };

test('el css del juego no usa nada que no entienda un Safari de iOS 15', () => {
  for (const f of readdirSync(path.join(ROOT, 'public/css/views')).filter((x) => x.startsWith('dibuja'))) {
    const css = readFileSync(path.join(ROOT, 'public/css/views', f), 'utf8');
    for (const no of [/:has\(/, /@container/, /color-mix\(/, /subgrid/, /@layer/, /\boklch\(/]) assert.doesNotMatch(css, no, f);
    for (const [, prop] of css.matchAll(/([a-z-]*height): 100dvh/g)) assert.ok(css.includes(`${prop}: 100vh; ${prop}: 100dvh`), `${f}: ${prop} sin 100vh antes`);
  }
});

test('el arte: sin atributo style, sin filtros, sin identificadores repetidos y sin saltarse la CSP', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const r = await p.page.evaluate(async () => {
    const [A, C, M] = await Promise.all(['/js/art/clasicos/dibuja.js', '/js/art/clasicos/dibuja-camino.js', '/js/art/clasicos/dibuja-marcos.js'].map((x) => import(x))), teams = Object.keys(A.EQUIPOS).map((id, i) => ({ id, at: i * 5, name: id })), types = ['vivos', 'rico', 'trastos', 'fuera', 'hacer', 'cuento'];
    const all = [A.rotuloDibujaEl(), A.rotuloDibujaEl({ lines: 1 }), A.tallerEl(), A.tallerEl(), ...Object.keys(A.BORRONES).map((id) => A.borronEl(id)), ...Object.keys(A.EQUIPOS).flatMap((id) => [A.equipoEl(id), A.equipoEl(id, { solo: true })]), ...[1, 2, 3, 4, 5, 6].map((n) => A.dadoEl(n)), A.estucheEl(), A.marcoEl(), A.marcoEl({ lleno: true }), A.dorsoEl(), A.dorsoEl(),
      ...['voz', 'gestos', 'letras'].map((id) => A.reglaEl(id)), ...['dibuja', 'adivina', 'espera', 'todos'].map((id) => A.queEl(id)), A.puntaEl(), A.cabezaEl(), A.celoEl(0), A.confetiEl(3), C.caminoEl({ len: 27, types, teams, turn: 0 }), C.caminoEl({ len: 21, types, teams, turn: 'all', alto: true }), C.tiraEl({ len: 27, types, teams, turn: 1 }), ...M.MARCOS.map((_, i) => M.cuadroEl(i, document.createElement('canvas'), { word: 'GATO', note: 'A la primera' }))];
    document.getElementById('view').replaceChildren(...all);
    const svgs = [...document.querySelectorAll('svg')], ids = [...document.querySelectorAll('[id]')].map((x) => x.id), used = [...document.querySelectorAll('svg *')].flatMap((x) => [...x.attributes].flatMap((a) => [...a.value.matchAll(/url\(#([^)]+)\)/g)].map((y) => y[1])));
    return { svgs: svgs.length, vacios: svgs.filter((s) => !s.childElementCount).length, style: document.querySelectorAll('svg[style], svg [style]').length, filtros: document.querySelectorAll('filter, [filter]').length, repes: ids.filter((id, i) => ids.indexOf(id) !== i), rotos: used.filter((id) => !document.getElementById(id)) };
  });
  assert.ok(r.svgs > 40); assert.equal(r.vacios, 0); assert.equal(r.style, 0, 'atributo style en un dibujo'); assert.equal(r.filtros, 0); assert.deepEqual(r.repes, []); assert.deepEqual(r.rotos, []); assert.deepEqual(p.fallos, []);
});

test('en un portátil: la lámina se lleva todo el alto, el hueco de escribir tiene el foco, Intro manda y se vacía', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const m = await mesa(p.page);
  assert.equal(m.forma, 'ancha'); assert.ok(m.sobra <= 0); for (const k of ['hoja', 'turno', 'decir']) dentro(m, m[k], k);
  assert.ok(m.hoja.h >= m.alto * 0.9, `la lámina mide ${m.hoja.h} de ${m.alto}`); assert.match(m.foco, /dib-decir__i/);
  await p.page.keyboard.type('paraguas'); await p.page.keyboard.press('Enter');
  assert.deepEqual(await p.page.evaluate(() => [window.dichas, document.activeElement.value, document.activeElement.className]), [['paraguas'], '', 'dib-decir__i']);
  const d = await mesa(p.page, { papel: 'dibuja' }); dentro(d, d.hoja, 'la hoja de dibujar'); assert.ok(d.hoja.w >= 700, `la hoja de dibujar mide ${d.hoja.w}`);
  assert.deepEqual(p.fallos, []);
});

test('en un móvil con el teclado abierto se ve el dibujo entero, y dónde se escribe', O, async (t) => {
  for (const [width, height, tapa, min] of [[390, 747, 336, 200], [375, 560, 260, 130]]) {
    const p = await abrir(t, { width, height, touch: true }); if (!p) return;
    const m = await mesa(p.page, { tapa });
    assert.equal(m.corta, true); assert.ok(m.sobra <= 0); for (const k of ['hoja', 'turno', 'decir']) dentro(m, m[k], `${width}: ${k}`);
    assert.ok(Math.abs(m.hoja.w / m.hoja.h - 4 / 3) < 0.05, 'la lámina no cambia de forma'); assert.ok(m.hoja.h >= min, `la lámina mide ${m.hoja.h}`); assert.deepEqual(p.fallos, []);
  }
});

test('con fichas de letras: se tocan, se comprueba al llenar el último hueco y se vacía', O, async (t) => {
  const p = await abrir(t, { width: 390, height: 664, touch: true }); if (!p) return;
  const m = await mesa(p.page, { fichas: 'gato' }); for (const k of ['hoja', 'turno', 'fichas']) dentro(m, m[k], k);
  for (const ch of 'gato') await p.page.locator(`.dib-letra[aria-label="Letra ${ch}"]:not([disabled])`).first().tap();
  assert.deepEqual(await p.page.evaluate(() => [window.dichas, document.querySelectorAll('.dib-huecos .es-puesta').length]), [['gato'], 4]);
  assert.ok(await p.page.evaluate(() => [...document.querySelectorAll('.dib-letra, .dib-b')].every((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })), 'todo lo que se toca mide 44 o más');
});

test('con fichas, también caben las palabras más largas que salen en 1.º y 2.º', O, async (t) => {
  const p = await abrir(t, { width: 375, height: 553, touch: true }); if (!p) return;
  for (const [width, height] of [[375, 553], [390, 664], [390, 844], [820, 1180], [1024, 768], [1280, 720], [1366, 657]]) for (const fichas of ['supermercado', 'caja de zapatos']) {
    await p.page.setViewportSize({ width, height }); const m = await mesa(p.page, { fichas }), quien = `${fichas}, ${width}×${height}`; for (const k of ['hoja', 'turno', 'fichas']) dentro(m, m[k], `${quien}: ${k}`);
    assert.ok(m.hoja.h >= 130, `${quien}: la lámina mide ${m.hoja.h}`); assert.ok(m.sobra <= 0);
    assert.deepEqual(await p.page.evaluate(() => [...document.querySelectorAll('.dib-letra')].filter((b) => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44 || r.right > innerWidth; }).length + [...document.querySelectorAll('.dib-huecos i')].filter((b) => b.getBoundingClientRect().right > innerWidth || b.getBoundingClientRect().left < 0).length), 0, quien);
  }
});

test('en un móvil bajito queda sitio para dibujar, y la palabra se lee entera al destaparla', O, async (t) => {
  const p = await abrir(t, { width: 375, height: 553, touch: true }); if (!p) return;
  for (const [width, height, ancho] of [[320, 568, 230], [375, 553, 300], [390, 664, 320], [390, 844, 340]]) for (const carta of ['pez', 'espantapájaros', 'nadar contracorriente', 'avestruz con la cabeza en el suelo']) {
    await p.page.setViewportSize({ width, height }); const m = await mesa(p.page, { papel: 'dibuja', carta }), quien = `${carta}, ${width}×${height}`; dentro(m, m.hoja, quien); assert.ok(m.hoja.w >= ancho, `${quien}: la hoja mide ${m.hoja.w}`);
    await p.page.locator('.dib-tarjeta').click();
    assert.deepEqual(await p.page.evaluate(() => {
      const b = document.querySelector('.dib-tarjeta__cara b'), k = b.closest('.dib-tarjeta').getBoundingClientRect(), r = b.getBoundingClientRect(), node = b.firstChild; let at = 0; const partidas = [];
      for (const w of node.data.split(' ')) { const g = document.createRange(); g.setStart(node, at); g.setEnd(node, at + w.length); if (new Set([...g.getClientRects()].map((x) => Math.round(x.top))).size > 1) partidas.push(w); at += w.length + 1; }
      return [partidas, r.top >= k.top - 1 && r.bottom <= k.bottom + 1 && r.left >= k.left - 1 && r.right <= k.right + 1];
    }), [[], true], quien);
  }
});

test('con nombres de dieciséis letras, los equipos no se montan encima de lo que ha salido en el dado', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  for (const [width, height] of [[1366, 657], [1280, 585], [1024, 768], [820, 1180]]) for (const name of ['LEO', 'IKER_PIRATA_2016']) {
    await p.page.setViewportSize({ width, height });
    assert.deepEqual(await p.page.evaluate(async (name) => {
      const [P, camino, arte] = await Promise.all(['/js/views/dibuja/piezas.js', '/js/art/clasicos/dibuja-camino.js', '/js/art/clasicos/dibuja.js'].map((x) => import(x))), teams = [{ id: 'ceras', name: 'Las Ceras', at: 16 }, { id: 'rotus', name: 'Los Rotus', at: 9 }];
      const people = teams.flatMap((x) => [1, 2, 3].map((n) => ({ name: name.slice(0, -1) + n, avatar: 'michi', team: x.id }))), pie = document.createElement('section'), hoja = document.createElement('div'), dice = document.createElement('p'); pie.className = 'dib-salio'; dice.innerHTML = '<b>¡Un 4!</b><span>Las Ceras van a la casilla 16</span>'; pie.append(arte.dadoEl(4), dice, P.tipoEl('hacer')); hoja.className = 'dib-tapete es-camino';
      hoja.append(camino.caminoEl({ len: 27, types: ['vivos', 'rico', 'trastos'], teams, turn: 0 }));
      const el = P.mesaEl({ papel: 'camino', cab: [P.botonEl('Salir de la partida', '<')], turno: P.turnoEl({ que: 'adivina', title: '¡Te toca adivinar!', line: `Ahora dibuja ${name}` }).el, hoja, medio: [P.equiposEl({ teams, people, turn: 0, drawer: people[0].name, len: 27 })], pie });
      document.getElementById('view').replaceChildren(el); window.fin?.(); window.fin = P.encajar(el); await document.fonts.ready; await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); });
      const top = pie.getBoundingClientRect().top, mal = []; for (const li of el.querySelectorAll('.dib-equipos li')) { const r = li.getBoundingClientRect(); if (r.bottom > top + 1) mal.push('encima'); for (const x of li.querySelectorAll('.dib-equipos__g > span')) if (x.getBoundingClientRect().right > r.right + 1) mal.push('fuera'); }
      return mal;
    }, name), [], `${name}, ${width}×${height}`);
  }
});

test('sin equipos: la espera, los demás finales y la mesa del profe se pintan, y nada se sale ni se corta', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  for (const [width, height] of [[1366, 657], [1024, 768], [820, 1180], [390, 844], [360, 640]]) {
    await p.page.setViewportSize({ width, height });
    assert.deepEqual(await p.page.evaluate(async () => {
      const [F, R, dom] = await Promise.all(['/js/views/dibuja/fuera.js', '/js/views/dibuja/profe.js', '/js/core/dom.js'].map((x) => import(x))); await Promise.all(['clasicos', 'dibuja-fuera', 'dibuja-profe'].map((x) => dom.useCss(`/css/views/${x}.css`)));
      const people = Array.from({ length: 8 }, (_, i) => ({ name: i % 2 ? `LEO${i}` : `IKER_PIRATA_201${i}`, avatar: ['michi', 'lumi', 'toby'][i % 3] })), view = document.getElementById('view'), mal = [], view1 = (cls, ...x) => { const s = document.createElement('section'); s.className = cls; s.append(...x); return s; };
      const mira = async (name, node) => {
        view.replaceChildren(node); await document.fonts.ready; await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); });
        if (document.documentElement.scrollWidth > innerWidth) mal.push(`${name}: la página mide ${document.documentElement.scrollWidth}`);
        for (const e of view.querySelectorAll('h1, h2, h3, b, small, p, button, .dib-cara')) { const r = e.getBoundingClientRect(); if (!r.width || e.closest('.sr-only, [aria-hidden]')) continue; if (r.right > innerWidth + 1 || r.left < -1) mal.push(`${name}: se sale «${e.textContent.slice(0, 20)}»`); if (e.matches('b, small, h1') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') mal.push(`${name}: cortado «${e.textContent.slice(0, 20)}»`); }
      };
      for (const [n, size] of [[1, 2], [3, 4], [6, 8]]) await mira(`corro de ${n}`, view1('cla-panel dib-gente', F.bandosEl({ people: people.slice(0, n), me: people[0], host: people[0], size, onKick() {} })));
      for (const mode of ['teams', 'all', 'duo']) await mira(`así se juega, ${mode}`, F.asiEl({ mode, voice: mode !== 'all' }));
      for (const [name, o] of Object.entries({ empate: { team: ['ceras', 'rotus', 'tizas', 'pinceles'] }, puntos: { who: [people[0]] }, iguales: { who: people.slice(0, 2) }, duo: { count: 12, people: people.slice(0, 2) }, solo: {} })) await mira(`final ${name}`, F.finalEl({ title: '¡IKER_PIRATA_2010 y LEO1 tienen más puntos!', line: 'Tú, 8. ¡Bien jugado!', best: [{ who: people[0], title: 'Te han adivinado 3 dibujos' }], ...o }));
      await mira('profe', R.mesasEl({ clase: '4.º B', people: 8, tables: [{ id: 'a', icon: 'robot', name: 'del robot', word: 'paraguas', type: 'trastos', drawer: people[0], left: 20, line: 'Quedan 4 dibujos' }] }).el);
      await mira('repartir', R.repartirEl({ clase: '4.º B', people: people.map((x, i) => ({ ...x, id: i, here: i !== 2, online: true })), tables: [{ icon: 'robot', name: 'del robot', ids: [0, 1, 3] }, { icon: 'corona', name: 'de la corona', ids: [4, 5, 6, 7] }], game: ['Por equipos'], pick: 4, hasLast: true }));
      await mira('tu mesa', F.tuMesaEl({ icon: 'estrella', name: 'de la estrella' }));
      return mal;
    }), [], `${width}×${height}`);
  }
  assert.deepEqual(p.fallos, []);
});

test('el profe, con la pizarra encendida: ni palabras, ni dibujo avisado, ni nombres hasta que los pide', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const r = await p.page.evaluate(async () => {
    const [R, dom] = await Promise.all(['/js/views/dibuja/profe.js', '/js/core/dom.js'].map((x) => import(x))); await dom.useCss('/css/views/dibuja-profe.css');
    const NORA = { name: 'NORA', avatar: 'michi', team: 'ceras' }, ELSA = { name: 'ELSA', avatar: 'kira', team: 'ceras' }, view = document.getElementById('view'), hechas = [], shown = new Set(), lee = () => view.innerText + [...view.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')).join(' '), pulsa = (text) => [...view.querySelectorAll('button')].find((b) => b.textContent.includes(text)).click();
    const mesa = (id, word, o = {}) => ({ id, icon: 'robot', name: id, word, type: 'trastos', drawer: NORA, left: 20, line: '', ...o }), monta = () => view.replaceChildren(R.mesasEl({ clase: '3.º A', people: 8, notes: 1, shown, tables: [mesa('uno', 'paraguas', { flags: { note: 1 } }), mesa('dos', 'volcán', { halt: null })], onStop: (x) => hechas.push(x.id) }).el), out = {};
    monta(); out.tapado = lee(); out.rojo = getComputedStyle(view.querySelector('.es-aviso')).boxShadow; out.quietos = [...view.querySelectorAll('.es-no')].map((b) => b.disabled);
    pulsa('Ver palabra'); out.una = lee(); monta(); out.sigue = lee(); pulsa('Enseñar palabras'); out.todas = lee(); pulsa('Tapar palabras'); out.otraVez = lee();
    pulsa('Este no vale'); out.uno = hechas.length; pulsa('¿Seguro?'); out.dos = hechas.length;
    const vistos = []; view.replaceChildren(R.avisosEl({ notes: [{ log: '', word: 'sol', type: 'fuera', by: NORA, from: ELSA, table: 'Mesa uno', when: 'ahora' }], onSeen: (n) => vistos.push(n), onLater() {} }));
    out.aviso = lee(); pulsa('Ver el dibujo'); out.abierto = lee(); pulsa('Ver quién'); out.quien = lee(); pulsa('Visto'); out.antes = vistos.length; pulsa('Deshacer'); out.vuelve = lee(); await new Promise((ok) => { setTimeout(ok, 5300); }); out.salvado = vistos.length; pulsa('Visto'); await new Promise((ok) => { setTimeout(ok, 5300); }); out.borrado = vistos.length;
    return out;
  });
  assert.doesNotMatch(r.tapado, /paraguas|volcán/i); assert.equal(r.rojo, 'none', 'tapado, la mesa avisada no se marca'); assert.deepEqual(r.quietos, [false, true], '«Este no vale» solo se puede pulsar si hay qué anular');
  assert.match(r.una, /paraguas/i); assert.doesNotMatch(r.una, /volcán/i); assert.match(r.sigue, /paraguas/i, 'una foto nueva no vuelve a taparla'); assert.match(r.todas, /volcán/i); assert.doesNotMatch(r.otraVez, /paraguas|volcán/i); assert.deepEqual([r.uno, r.dos], [0, 1]);
  assert.doesNotMatch(r.aviso, /\bsol\b|NORA|ELSA/i); assert.match(r.abierto, /SOL[\s\S]*NORA/); assert.doesNotMatch(r.abierto, /ELSA/); assert.match(r.quien, /ELSA/); assert.deepEqual([r.antes, r.salvado, r.borrado], [0, 0, 1]); assert.match(r.vuelve, /SOL/); assert.deepEqual(p.fallos, []);
});

test('la tarjeta va tapada: un clic la enseña, otro la tapa, y la palabra no se lee mientras tanto', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  await mesa(p.page, { papel: 'dibuja' }); const card = p.page.locator('.dib-tarjeta');
  assert.equal(await card.getAttribute('aria-label'), 'Ver tu palabra'); assert.equal(await p.page.locator('.dib-tarjeta__cara').evaluate((x) => getComputedStyle(x).opacity), '0');
  await card.click(); assert.match(await card.getAttribute('aria-label'), /paraguas/); await card.click(); assert.equal(await card.getAttribute('aria-label'), 'Ver tu palabra');
});

test('de un vistazo: lo mío es dorado y dice qué hago; lo de los demás, con su cara y sin hueco para escribir', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const see = () => p.page.evaluate(() => { const el = document.querySelector('.dib-turno'); return [el.classList.contains('es-mio'), el.querySelector('.dib-turno__t b').textContent, Boolean(el.querySelector('.dib-cara')), document.querySelectorAll('.dib-decir').length]; });
  await mesa(p.page); assert.deepEqual(await see(), [true, '¡Te toca adivinar!', false, 1]);
  await mesa(p.page, { papel: 'dibuja' }); assert.deepEqual(await see(), [true, '¡Dibuja!', false, 0]);
  await mesa(p.page, { papel: 'espera' }); assert.deepEqual(await see(), [false, 'Le toca a VEGA', true, 0]);
});
