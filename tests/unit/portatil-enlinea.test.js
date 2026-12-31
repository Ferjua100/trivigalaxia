// «En línea», las salas, el Modo clase y el torneo en los portátiles del cole, que con la barra del navegador puesta se quedan en 1366×657, 1366×600
// o 1280×585: el botón principal se ve siempre; en la pizarra del docente, con 19 apodos largos, se ven a la vez la pregunta, las cuatro
// respuestas y los mandos, y al corregir, también la explicación. Un navegador de verdad: sin Playwright se salta (PLAYWRIGHT_DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { abrir, OPTS } from '../navegador-kit.js';
import { privateRoom, startOnlineServer, waitPhase, waitRoom } from '../rt-kit.js';
import { cut as unplug, startTournamentServer } from '../torneo-kit.js';
import { minutesOf } from '../../shared/torneo/online.js';
import { plan } from '../../shared/torneo/reglas.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SIZES = [[1366, 657], [1366, 600], [1280, 585]];
const LONG = ['Maximiliano Garc', 'Martina Estrella', 'Sebastian Emilio', 'Wenceslao Gutier', 'Hugo Marciano 77', 'Leo Galactico 10', 'Vera Luna Llena ', 'Iker Saturno 201', 'Alejandra Cometa', 'Estrella Fugaz 8',
  'Carmen Planetari', 'Daniela Marciana', 'Valentina Supern', 'Francisco Javier', 'Guillermo Robot ', 'Ines Del Univers', 'Marcos Astronaut', 'Elena Telescopio', 'Bruno El Rapido '].map((name) => name.trim());
const ELCANO = { q: 'Al acabar la primera vuelta al mundo, navegando siempre hacia el oeste, la tripulación de Elcano había contado un día de menos. ¿Por qué?', a: 0,
  o: ['Iban en el mismo sentido que el Sol', 'Se quedaron dormidos un día entero', 'Olvidaron que era año bisiesto', 'En el mar los días duran la mitad'], x: 'Persiguiendo al Sol, cada día se alarga un poquito. En una vuelta entera, los poquitos suman 24 horas: un día menos en la cuenta.' };

// las de enunciado largo con reloj, monedas y mapamundi: en la pizarra, el enunciado va en una columna estrecha a la izquierda
const HANDS = [{ t: 'pay', d: 1, q: 'Una cometa cuesta 5,63 € y te dan 10 €. Da el cambio con las menos monedas posibles.', a: 437, fewest: true, cost: 563, paid: 1000, purse: '5e+2x2e+2x1e+2x20c+2x10c+5c+2x2c+1c', x: 'Cuenta por saltos: hasta 5,70 €, hasta 6 € y hasta 10 €. Júntalos y paga de mayor a menor.' },
  { t: 'clock', d: 1, q: 'Cada corte de sierra lleva 7 minutos. A las 5:15 empiezan a partir un tronco en 6 trozos. Pon cuándo acaban.', step: 1, from: '5:15', base: '5:15', shift: 35, a: ['5:50'], x: 'Para 6 trozos no hacen falta 6 cortes: con el último salen dos a la vez. Prueba con un tronco en 2 trozos.' },
  { t: 'tap', d: 1, q: 'Un barco sale de Portugal y va siempre hacia el oeste, en línea recta. Toca el país al que llega.', map: 'mundo-paises', a: ['estados-unidos'], x: 'Cruza el océano Atlántico y llega a la costa este de Estados Unidos.' }];
const BOARD = { pay: '.clase-play__answers .pay', clock: '.clase-play__answers .clk', tap: '.clase-play__answers .tmap' };

/** Lo que no se ve de esos selectores: fuera de la ventana, o detrás de otra cosa. `[]` = todo a la vista. */
const hidden = (page, wanted) => page.evaluate((list) => {
  const bad = [];
  for (const sel of list) {
    const nodes = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length);
    if (!nodes.length) bad.push(`${sel}: no está`);
    for (const e of nodes) {
      const r = e.getBoundingClientRect(), what = `${sel} «${e.textContent.trim().slice(0, 24)}»`, at = document.elementsFromPoint(r.left + r.width / 2, Math.min(innerHeight - 1, r.bottom - Math.min(8, r.height / 2))).find((n) => !n.matches('.emote-quien'));      // el botón de «No ver los emotes de…» va encima, pero no se ve
      if (r.top < 0 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth + 1) bad.push(`${what}: fuera (${Math.round(r.top)}-${Math.round(r.bottom)} de ${innerHeight})`);
      else if (!at || !(e.contains(at) || at.contains(e))) bad.push(`${what}: tapado por ${at?.className}`);
    }
  }
  return bad;
}, wanted);
/** Cada tamaño, sin bajar nada: `wanted` se ve. Devuelve lo que no. */
async function look(page, wanted, where) {
  const bad = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise((done) => { scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(done)); }));
    await page.waitForTimeout(150);
    const out = await hidden(page, wanted);
    if (out.length) bad.push(`${where} a ${width}×${height}: ${[...new Set(out)].join(' · ')}`);
  }
  return bad;
}
/** Lo que acaba en «…» teniendo ese nombre dentro. */
const cut = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetWidth && getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), sel);

test('la pizarra del docente con 19: el código y «Empezar»; la pregunta, las respuestas y los mandos; y al corregir, por qué', OPTS, async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 5000, countdownMs: 300, revealMs: 60_000, reconnectGraceMs: 20_000, classHostGraceMs: 20_000 } }), bad = [];
  t.after(() => srv.close());
  srv.services.questions.pickQuestions = ({ count = 5 }) => srv.services.packs.get('alfa').questions.filter((q) => q.t === 'multiple').slice(0, count).map((q) => ({ ...q, ...ELCANO, packId: 'alfa' }));
  const profe = await srv.player({ teacher: true, formats: 3 });
  profe.ws.send({ t: 'room_create', mode: 'class', config: { packIds: ['alfa'], questionCount: 5, seconds: 30, difficulty: 1 } });
  const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby'), kids = [];
  for (const name of LONG) { const kid = await srv.guest(true, { formats: 3 }); kid.ws.send({ t: 'room_join', code, name }); await waitRoom(kid.ws); kids.push(kid); }
  const page = await abrir(t, srv, profe, `#/clase/${code}`, { width: 1366, height: 657 }); if (!page) return;
  await page.waitForFunction(() => document.querySelectorAll('.clase-kid').length === 19); await page.waitForTimeout(700);
  bad.push(...await look(page, ['.clase-lobby__foot .btn'], 'la espera'), ...await cut(page, '.clase-kid__name'));
  await page.locator('.clase-lobby__foot .btn').last().click();
  await page.waitForSelector('.clase-play__answers .answer', { timeout: 20_000 }); await page.waitForTimeout(500);
  bad.push(...await look(page, ['.qcard__text', '.clase-play__answers .answer', '.clase-controls .btn'], 'la pregunta'));
  for (const [i, kid] of kids.entries()) kid.ws.send({ t: 'answer', index: 0, answer: i % 4 });
  await waitPhase(kids[0].ws, 'reveal', 0); await page.waitForSelector('.qcard__explain:not([hidden])'); await page.waitForTimeout(700);
  bad.push(...await look(page, ['.clase-play__answers .answer', '.qcard__explain', '.clase-controls .btn'], 'la corrección'));
  assert.deepEqual(bad, []); assert.deepEqual(page.fallos, []);
});

test('la pizarra con monedas, reloj y mapa: el enunciado entero, las piezas y los mandos, sin bajar; y al corregir, por qué', OPTS, async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 5000, countdownMs: 300, revealMs: 60_000, scoreboardMs: 60_000, reconnectGraceMs: 20_000, classHostGraceMs: 20_000 } }), bad = [];
  t.after(() => srv.close());
  srv.services.questions.pickQuestions = ({ count = 5 }) => Array.from({ length: count }, (_, i) => ({ id: `alfa-1-90${i}`, packId: 'alfa', ...HANDS[i % HANDS.length] }));
  const profe = await srv.player({ teacher: true, formats: 3 });
  profe.ws.send({ t: 'room_create', mode: 'class', config: { packIds: ['alfa'], questionCount: 5, seconds: 30, difficulty: 1 } });
  const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby');
  for (const name of LONG) { const kid = await srv.guest(true, { formats: 3 }); kid.ws.send({ t: 'room_join', code, name }); await waitRoom(kid.ws); }
  const page = await abrir(t, srv, profe, `#/clase/${code}`, { width: 1366, height: 657 }); if (!page) return;
  await page.waitForFunction(() => document.querySelectorAll('.clase-kid').length === 19); await page.waitForTimeout(500);
  const next = () => page.locator('.clase-controls .btn, .clase-lobby__foot .btn').locator('visible=true').last().click();
  await next();
  const left = new Set(Object.keys(BOARD));      // el servidor las baraja
  for (let n = 0; left.size; n += 1) {
    const kind = await page.waitForFunction((boards) => { const game = document.querySelector('.clase-game:not(.is-reveal, .is-board)'), one = game?.dataset.format; return boards[one] && document.querySelector(boards[one]) && one; }, BOARD, { timeout: 20_000 }).then((r) => r.jsonValue());
    await page.waitForTimeout(500); left.delete(kind); assert.ok(n < 5, `faltan: ${[...left]}`);
    bad.push(...await look(page, ['.qcard__text', BOARD[kind], '.clase-controls .btn'], kind));
    // las monedas caben en el monedero también después de encoger la ventana
    if (kind === 'pay') bad.push(...await page.evaluate(() => { const purse = document.querySelector('.clase-play .pay__purse').getBoundingClientRect(); return [...document.querySelectorAll('.clase-play .pay-pile')].filter((e) => e.getBoundingClientRect().bottom > purse.bottom).map((e) => `la de ${e.dataset.value} se sale del monedero`); }));
    await next(); await page.waitForSelector('.clase-game.is-reveal .qcard__explain:not([hidden])'); await page.waitForTimeout(500);
    bad.push(...await look(page, ['.qcard__text', '.qcard__explain', '.clase-controls .btn'], `${kind}, la corrección`));
    if (!left.size) break;
    await next(); await page.waitForSelector('.clase-game.is-board'); await next();
  }
  assert.deepEqual(bad, []); assert.deepEqual(page.fallos, []);
});

test('«En línea»: «Tengo un código» se ve al entrar; y en la sala, quién está listo y «Empezar»', OPTS, async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 5000, reconnectGraceMs: 20_000 } }), bad = [];
  t.after(() => srv.close());
  const all = []; for (let i = 0; i < 4; i += 1) all.push(await srv.player({ formats: 3 }));
  const [ana, ...others] = all, page = await abrir(t, srv, ana, '#/online', { width: 1366, height: 657 }); if (!page) return;
  await page.waitForSelector('.online-join .btn'); await page.waitForTimeout(900);
  bad.push(...await look(page, ['.online-join .btn', '.online-mode:nth-child(-n+2) > .modecard'], 'la portada'));
  const code = await privateRoom(ana, others, { questionCount: 5 });
  for (const one of others) one.ws.send({ t: 'room_ready', ready: true });
  await waitRoom(ana.ws, (room) => room.players.filter((p) => p.ready).length >= 3);
  await page.evaluate((to) => { location.hash = `#/sala/${to}`; }, code);
  await page.waitForFunction(() => document.querySelectorAll('.sala-seat__tags .chip--ok').length >= 3); await page.waitForTimeout(900);
  bad.push(...await look(page, ['.sala-code', '.sala-seat:not(.sala-seat--free) .sala-seat__name', '.sala-seat__tags .chip--ok', '.sala-foot__main'], 'la sala'));
  assert.deepEqual(bad, []); assert.deepEqual(page.fallos, []);
});

test('el torneo de clase sale «Con calma», con los minutos que dura, y «Crear» a la vista', OPTS, async (t) => {
  const srv = await startTournamentServer(); t.after(() => srv.close());
  const profe = await srv.person({ teacher: true }), page = await abrir(t, srv, profe, '#/clase?tab=torneo', { width: 1366, height: 657 }); if (!page) return;
  // lo que se guardó con la versión de antes llevaba «calm: false» sin que nadie lo eligiera
  await page.evaluate(() => localStorage.setItem('tg:clase:torneo:v1', JSON.stringify({ pace: 'corto', calm: false, title: '3.º A' }))); await page.reload();
  await page.waitForSelector('.tor-crear-clase .switch'); await page.waitForTimeout(500);
  assert.deepEqual(await look(page, ['[data-act=crear-torneo]'], 'crear'), []);
  const read = () => page.locator('.clase-new__summary').textContent();
  const shape = plan({ people: 25, pace: 'corto', difficulty: 2, calm: true }), foot = await read(), slow = minutesOf({ ...shape, people: 25, calm: true, short: true });
  assert.match(foot, /^Corto, con calma · .*Unos \d+ minutos/); assert.equal(Number(/Unos (\d+)/.exec(foot)[1]), slow);
  await page.locator('.tor-crear-clase .clase-field', { hasText: 'Con calma' }).last().locator('button, label').first().click();
  assert.doesNotMatch(await read(), /con calma/);
  assert.deepEqual(page.fallos, []);
});

test('con calma y panel táctil, los minutos se acercan a lo simulado en 3.º', () => {
  for (const [people, minutes] of [[4, 17.5], [8, 19.3], [12, 20.8], [19, 21.7], [25, 25.9], [28, 26.4]]) {
    const shown = minutesOf({ ...plan({ people, calm: true }), people, calm: true });
    assert.ok(Math.abs(shown - minutes) <= 1.5, `${people}: ${shown} y ${minutes}`);
  }
});

const free = () => new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
test('el torneo por dentro: el botón de cada pantalla y con quién se comparte la copa, sin bajar', OPTS, async (t) => {
  const port = await free(), web = spawn(process.execPath, ['tools/dev-static.mjs', String(port)], { cwd: ROOT, stdio: 'ignore' }), bad = [];
  t.after(() => web.kill());
  const url = (step) => `http://localhost:${port}/dev/torneo.html?paso=${step}&quieto=1&nombres=largos`;
  for (let n = 0; n < 60; n += 1) { if (await fetch(url('fin')).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 100)); }
  const page = await abrir(t, { url: `http://localhost:${port}` }, { client: { cookies: new Map() } }, 'dev/torneo.html?paso=nada', { width: 1366, height: 657 }); if (!page) return;
  for (const [step, wanted] of [['espera-amigos', '.tor-pie .btn'], ['tocopa', '.tor-toca__con'], ['fin-amigos', '.tor-pie--res .btn']]) {
    await page.goto('about:blank'); await page.goto(url(step)); await page.waitForSelector(wanted, { timeout: 20_000 }); await page.waitForTimeout(600);
    bad.push(...await look(page, [wanted], step));
  }
  assert.deepEqual(bad, []); assert.deepEqual(page.fallos, []);
});

test('si al recargar la lista de la gente llega antes que el módulo, se vuelve a pedir y salen los nombres', OPTS, async (t) => {
  const srv = await startTournamentServer(); t.after(() => srv.close());
  const ana = await srv.person(), leo = await srv.person();
  ana.ws.send({ t: 'to_create', rid: 'a', kind: 'friends', config: { packIds: ['alfa', 'beta'] } });
  const { tour: { code } } = await ana.ws.waitFor('to_state'); leo.ws.send({ t: 'to_join', rid: 'b', code }); await leo.ws.waitFor('to_state'); await unplug(ana);
  const page = await abrir(t, srv, ana, '#/', { width: 1366, height: 657 }); if (!page) return;
  await page.addInitScript(() => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(...a) { super(...a); let lost = false; this.addEventListener('message', (e) => { if (!lost && String(e.data).includes('"to_people"')) { lost = true; window.__perdida = true; e.stopImmediatePropagation(); } }); } }; });
  await page.goto('about:blank'); await page.goto(`${srv.url}/#/torneo/${code}`);
  await page.waitForFunction((name) => window.__perdida && document.querySelector('#app')?.innerText.includes(name), leo.username, { timeout: 20_000 });
  assert.deepEqual(page.fallos, []);
});
