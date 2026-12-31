// Ajedrez · LO QUE ENCONTRÓ EL REPASO FINAL, desde la pantalla y contra el servidor de verdad: fallar una pregunta de una lección, la pista cuando ya no se llega,
// las ventanitas en tableta, lo que se promete al terminar, salir (de una revancha, sin red, en la pausa), y las dos personas dando a «Seguir» a la vez.
// FOTOS=<carpeta> deja capturas (ESCALA=2, al doble); PUERTO=n, en ese puerto.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openStep } from '../../shared/clasicos/ajedrez/aprender.js';
import { answersOf, chessMatch, player } from '../ajedrez-datos-kit.js';
import { OPTS, hasta, monta } from '../ajedrez-tres-kit.js';
import { newGroup, ok } from '../clases-kit.js';

const PHONE = { width: 390, height: 844 }, SMALL = { width: 360, height: 640 }, PORTRAIT = { width: 820, height: 1180 }, LAPTOP = { width: 1366, height: 768 };
const cell = (page, sq) => page.locator(`.aj-casillas [data-c="${sq}"]`);
const shows = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return !!r && r.height > 0 && r.top >= -1 && r.bottom <= innerHeight + 1; }, sel);
/** ¿Quién se lleva el toque en el centro de eso? */
const hit = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s), r = el.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el === top || el.contains(top); }, sel);
const fits = (page) => page.evaluate(() => document.querySelector('.aj-mesa').scrollHeight <= innerHeight + 1 && document.scrollingElement.scrollHeight <= innerHeight + 1);
const bubble = (page) => page.locator('.le-dice').innerText();
/** Una lección empezada por el paso `n`, con los de antes ya hechos. */
async function lesson(s, page, i, id, n) {
  const book = JSON.parse(s.srv.services.chess.content()), all = answersOf(book.lessons.find((x) => x.id === id).steps);
  await page.ir('/ajedrez/aprender', '.ap-lecciones');
  await page.evaluate(([key, kept]) => sessionStorage.setItem(key, JSON.stringify(kept)), [`tg:ajedrez:leccion:${s.who[i].id}:${id}`, all.slice(0, n)]);
  await page.goto(`${s.srv.url}/#/ajedrez/leccion/${id}`); await page.waitForSelector('.le-pasos .es-este');
  return book.lessons.find((x) => x.id === id).steps;
}
async function solve(page, step) {
  const [answers] = answersOf([step]);
  for (const one of answers) { await cell(page, one.from).click(); await cell(page, one.to).click(); if (one.promo) await page.locator(`[data-promo=${one.promo}]`).click(); await page.waitForTimeout(120); }
}

test('fallar una pregunta y luego acertarla: la lección se guarda y se cobra, en las seis que tienen; y «Seguir» queda a la vista', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'], sizes: [SMALL, PORTRAIT] }); if (!s) return;
  const sent = [];
  for (const page of s.pages) page.on('request', (r) => { if (/chess\/learned/.test(r.url())) sent.push(r.postDataJSON()); });
  const lessons = JSON.parse(s.srv.services.chess.content()).lessons, quizzes = lessons.map((x) => [x.id, x.steps.findIndex((y) => y.kind === 'quiz')]).filter(([, n]) => n >= 0);
  assert.equal(quizzes.length, 6);
  for (const [k, [id, n]] of quizzes.entries()) {
    const i = k % 2, page = s.pages[i], steps = await lesson(s, page, i, id, n), quiz = steps[n], marks = () => page.locator('.aj-marca.es-pista').count();
    assert.equal(await marks(), (quiz.marks ?? []).length);
    for (const [wrong] of quiz.options.map((_, x) => [x]).filter(([x]) => x !== quiz.right)) { await page.locator(`[data-opcion="${wrong}"]`).click(); await page.waitForSelector(`[data-opcion="${wrong}"].es-probada`); assert.equal(await marks(), (quiz.marks ?? []).length, `${id}: los marcos de la pregunta siguen al fallar`); }
    if (k < 2) await s.foto(`pregunta-fallada-${id}`);
    await page.locator(`[data-opcion="${quiz.right}"]`).click(); await page.waitForSelector('.le-foot .btn'); await page.waitForTimeout(700);
    assert.equal(await shows(page, '.le-foot .btn'), true, `${id}: «Seguir», a la vista`); if (k < 2) await s.foto(`pregunta-acertada-${id}`);
    for (const step of steps.slice(n + 1)) { await page.locator('[data-act=seguir]').click(); await page.waitForFunction(() => document.querySelector('.le-foot [data-act=pista]')); await solve(page, step); await page.waitForSelector('.le-foot .btn'); }
    await page.waitForSelector('.le-premio').catch(async () => { assert.fail(`${id}: ${await page.locator('.le').innerText()}`); });
    assert.deepEqual(sent.at(-1).answers[n], [quiz.right], 'solo la que acierta'); assert.ok(s.srv.services.chess.mine({ id: s.who[i].id }).learned.includes(id), id);
    await page.waitForTimeout(500); assert.equal(await shows(page, '.le-foot .btn'), true, `${id}: con el premio puesto, también`);
  }
  // si el servidor dice que no vale, no se promete nada
  const [nora] = s.pages; await nora.route('**/api/classics/chess/learned', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":{"code":"validation","message":"No"}}' }));
  const steps = await lesson(s, nora, 0, 'coronar', 2); await solve(nora, steps[2]); await nora.dice(/No se ha podido guardar\. Prueba a hacerlo otra vez/); assert.equal(await nora.locator('[data-act=guardar]').count(), 0);
  s.bien();
});

test('estrellas: se dice cuántas jugadas quedan, la pista no engaña, y la estrella se ve con la pieza cogida y sobre lo que hay que comer', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora'], sizes: [PHONE] }); if (!s) return;
  const [nora] = s.pages;
  await lesson(s, nora, 0, 'torre', 1);
  await cell(nora, 'd4').click(); assert.equal(await nora.locator('.aj-marca.es-aro').count(), 1); await s.foto('estrella-aro'); await cell(nora, 'a4').click();
  assert.match(await bubble(nora), /Sigue\s+Te queda una jugada/);
  await nora.locator('[data-act=pista]').click(); assert.match(await bubble(nora), /Mejor empezamos otra vez/); assert.equal(await nora.locator('.aj-marca.es-pista').count(), 2); await s.foto('pista-otra-vez');
  await cell(nora, 'd4').click(); await cell(nora, 'd7').click(); assert.match(await bubble(nora), /Queda una estrella, y tienes una jugada/);
  await nora.locator('[data-act=pista]').click(); await nora.locator('[data-act=pista]').click(); await cell(nora, 'd7').click(); await cell(nora, 'g7').click(); await nora.waitForSelector('[data-act=seguir]');
  // el tablero no baila al cambiar lo que se dice
  const steps = await lesson(s, nora, 0, 'peon', 2); assert.equal(await nora.locator('.es-estrella.es-esquina').count(), 2); assert.equal(openStep(steps[2]).left.length, 2); await s.foto('estrella-peon');
  for (const [id, n] of [['rey', 2], ['enroque', 2], ['al-paso', 0], ['coronar', 2]]) {
    const [one] = (await lesson(s, nora, 0, id, n)).slice(n), top = () => nora.evaluate(() => Math.round(document.querySelector('.le-tab').getBoundingClientRect().top)); await nora.waitForTimeout(1100); const at = await top(), { pos } = openStep(one), from = pos.board.indexOf('K');
    await cell(nora, `${'abcdefgh'[from % 8]}${8 - (from >> 3)}`).click(); await cell(nora, 'h5').click(); await nora.waitForFunction(() => /Ahí no puede ir/.test(document.querySelector('.le-dice').innerText)); assert.ok(Math.abs(await top() - at) <= 1, `${id}: el tablero se mueve ${await top() - at} px`);
  }
  s.bien();
});

test('en tableta de pie la ventanita lo tapa todo y sale centrada; tocar una pieza cuando no toca lo explica; la última jugada, entera en la lista', OPTS, async (t) => {
  const s = await monta(t, { people: ['Alejandra_Mar', 'Leo'], sizes: [PORTRAIT, LAPTOP] }); if (!s) return;
  const [ana, leo] = s.pages;
  await s.abre(); await s.sigue('e2e4 e7e5');
  for (const act of ['acabar', 'ajustes']) {
    await ana.toca(`.aj-mesa [data-act=${act}]`); await ana.waitForSelector('.aj-panel');
    const [veil, panel, wide] = await ana.evaluate(() => [...['.aj-velo.es-panel', '.aj-panel'].map((c) => { const r = document.querySelector(c).getBoundingClientRect(); return [r.left, r.right, r.width]; }), innerWidth]);
    assert.deepEqual([Math.round(veil[0]), Math.round(veil[1])], [0, wide], act); assert.ok(Math.abs((panel[0] + panel[1]) / 2 - wide / 2) <= 1, `${act}: centrada`); await s.foto(`ventana-${act}`); await ana.keyboard.press('Escape'); await ana.waitForSelector('.aj-panel', { state: 'detached' });
  }
  await cell(leo, 'd7').click(); await leo.waitForFunction(() => /Ahora le toca a Alejandra_Mar/.test(document.querySelector('.aj-aviso').innerText)); await s.foto('no-te-toca');
  await cell(leo, 'd2').click(); assert.equal(await leo.locator('.aj-marca.es-elegida').count(), 0);
  const cut = await leo.evaluate(() => { const b = document.querySelector('.aj-arriba .aj-nombre > b'); return [b.textContent, b.scrollWidth > b.clientWidth + 1]; }); assert.deepEqual(cut, ['Alejandra_Mar', false], 'el nombre, entero');
  await s.sigue('g1f3 b8c6 f1c4 f8c5 e1g1 g8f6 d2d3 d7d6 a2a3 a7a6 h2h3 h7h6 b2b3 b7b6 c2c3 e8g8 b1d2 c8d7 f1e1 f8e8 d2f1 d7e6 c1e3 e6c4 b3c4 c5e3 f1e3 c6a5');
  const list = await leo.evaluate(() => { const ol = document.querySelector('.aj-lista'), row = ol.firstElementChild.offsetHeight, on = ol.querySelector('.es-on').getBoundingClientRect(), box = ol.getBoundingClientRect(); return { scrolls: ol.scrollHeight > ol.clientHeight, part: Math.min(ol.scrollTop % row, row - (ol.scrollTop % row)), seen: on.bottom <= box.bottom + 1 && on.top >= box.top - 1 }; });
  assert.deepEqual([list.scrolls, list.seen], [true, true]); assert.ok(list.part <= 1, `la fila de arriba sale cortada ${list.part} px`); await s.foto('lista'); s.bien();
});

test('sin reloj, quien espera sabe qué pasa si termina; un cuarto de hora con la misma jugada, y la guarda sin pedir permiso', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'], sizes: [PHONE, SMALL], timings: { askHereMs: 2500, giveUpMs: 4000, slowMs: 12_000 } }); if (!s) return;
  const [nora, leo] = s.pages;
  await s.abre({ time: 'none' }); await s.sigue('e2e4 e7e5 g1f3 b8c6');
  await leo.dice(/Nora no contesta\s+Si terminas aquí, ganas tú/); assert.equal(await fits(leo), true); await s.foto('no-contesta');
  await nora.toca('.aj-aviso [data-act=sigo]');
  const alive = setInterval(() => { nora.locator('.aj-aviso :is([data-act=pensando], [data-act=sigo])').first().click({ timeout: 300 }).catch(() => {}); }, 900); t.after(() => clearInterval(alive));
  await leo.dice(/Nora lleva mucho rato pensando/); assert.equal(await fits(leo), true); await s.foto('tarda'); await leo.toca('.aj-aviso [data-act=guardar]'); clearInterval(alive); await s.final();
  for (const p of [nora, leo]) await p.dice(/Seguimos otro día/); assert.deepEqual([0, 1].map((i) => s.guardadas(i).map((g) => g.result)), [['open'], ['open']]); s.bien();
});

test('la primera jugada: se avisa antes de cerrarla, a las dos personas, y al acabar no se dice «¡Vaya partida!»', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'], sizes: [SMALL, LAPTOP], timings: { gameScale: 0.1 } }); if (!s) return;
  const [nora, leo] = s.pages;
  await s.abre(); assert.doesNotMatch(await nora.locator('.aj-aviso').innerText(), /Sin prisa|Sigues ahí/); await nora.dice(/¿Sigues ahí\?\s+Haz tu primera jugada para empezar/); await leo.dice(/Falta que mueva Nora/); assert.equal(await fits(nora), true); await s.foto('primera-aviso');
  await s.final(); for (const p of [nora, leo]) await p.dice(/No ha llegado a empezar[^]*¿Lo intentáis otra vez\?/); await s.foto('no-empezo'); s.bien();
});

test('las dos dan a «Seguir» en la misma guardada: acaban en la misma sala; invitar se cierra solo; y salir de su revancha dice la verdad', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'], friends: false }); if (!s) return;
  const [nora, leo] = s.pages, moves = 'e2e4e7e5g1f3b8c6f1c4f8c5';
  s.srv.services.classics.settle(chessMatch([player(s.who[0], 'w', { moves, plies: 6, acts: 3 }), player(s.who[1], 'b', { moves, plies: 6, acts: 3 })], { reason: 'adjourned', winners: [] }));
  for (const p of [nora, leo]) { await p.ir('/clasicos/mias', '.ma-partidas'); await p.toca('.ma-partidas [data-act=seguir], .ma-guardadas [data-act=seguir], .ma-partidas .btn', 'Seguir'); await p.waitForSelector('.cr-opciones, .es-duelo'); }
  await nora.toca('.cla-pie [data-act=crear]'); await nora.waitForSelector('.es-duelo'); await nora.dice(/Pásale el código a Leo/); assert.doesNotMatch(await nora.locator('#view').innerText(), /no está en línea/);
  await nora.toca('[data-act=invitar]'); await nora.waitForSelector('.cla-invitar'); await s.foto('seguir-sola');
  await leo.toca('.cla-pie [data-act=crear]'); await leo.waitForSelector('.es-duelo'); await nora.waitForSelector('.cla-invitar', { state: 'detached' }); assert.equal(s.srv.hub.rooms.size, 1);
  [s.code] = s.srv.hub.rooms.keys(); await nora.toca('[data-act=empezar]'); await s.mesa(); assert.equal(await nora.locator('.aj-mesa').getAttribute('data-jugadas'), '6');
  // al volver, salir la deja guardada: aquí sí
  await nora.toca('.aj-b.es-salir'); assert.match(await nora.locator('.modal').innerText(), /se queda guardada para otro día/); await nora.toca('.modal [data-act=seguir]');
  await s.sigue('d2d3 d7d6');
  s.srv.hub.run(s.room(), () => s.room().engine.act(1, { type: 'resign' })); await s.final();
  for (const p of [nora, leo]) await p.toca('[data-act=otra]'); await Promise.all(s.pages.map((p) => p.waitForSelector('.aj-mesa[data-jugadas="0"]')));
  for (const [p, move] of [[leo, 'd2d4'], [nora, 'd7d5'], [leo, 'c2c4'], [nora, 'e7e6'], [leo, 'b1c3'], [nora, 'g8f6']]) await s.juega(p, move);
  await nora.toca('.aj-b.es-salir'); assert.match(await nora.locator('.modal').innerText(), /Si sales ahora, gana Leo/); await s.foto('salir-revancha'); await nora.toca('.modal [data-act=salir]');
  await leo.dice(/¡Has ganado!/); assert.deepEqual(s.guardadas(0).map((g) => g.result), ['lost', 'lost'].map((x, i) => (i ? x : 'won')), 'y así queda'); s.bien();
});

test('sin internet se sale al momento, y el botón de salir se ve y se puede tocar; en la pausa del reinicio, también, y se cobra', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'] }); if (!s) return;
  const [nora, leo] = s.pages;
  await s.abre(); await s.sigue('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3 d7d6');
  // la otra persona se va: qué pasa si se termina, también en la ventana de salir
  s.srv.hub.setTimings({ awayShownMs: 100, aloneFinishMs: 6000 }); await s.corta(0); await leo.dice(/Volviendo…/); await leo.toca('.aj-b.es-salir'); assert.match(await leo.locator('.modal').innerText(), /Si esperas un poco y Nora no vuelve, podrás terminar tú/); await leo.toca('.modal [data-act=seguir]');
  await nora.dice(/Volviendo a conectar/); await s.foto('corte'); assert.equal(await hit(nora, '.aj-b.es-salir'), true, 'el toque llega al botón'); assert.equal(await nora.evaluate(() => { const [a, b] = ['.aj-b.es-salir', '.sala-banner'].map((c) => document.querySelector(c).getBoundingClientRect()); return a.right <= b.left; }), true, 'y se ve');
  await leo.dice(/Si terminas aquí, ganas tú/); await leo.toca('.aj-b.es-salir'); assert.match(await leo.locator('.modal').innerText(), /Nora no está\. Si terminas aquí, ganas tú/); assert.equal(await leo.locator('.modal [data-act=terminar]').count(), 1); await s.foto('salir-sola'); await leo.toca('.modal [data-act=seguir]');
  await nora.toca('.aj-b.es-salir'); const at = Date.now(); await nora.toca('.modal [data-act=salir]'); await nora.waitForSelector('.aj-mesa', { state: 'detached' }); assert.ok(Date.now() - at < 2500, `ha tardado ${Date.now() - at} ms`);
  await nora.waitForSelector('.ma .cla-hero'); assert.doesNotMatch(await nora.locator('#view').innerText(), /sigue en marcha/, 'ha salido: no se le ofrece volver');
  await s.vuelve(0); await leo.dice(/¡Has ganado!/);
  // reinicio: con la otra persona sin volver, salir es rendirse y se cobra
  await leo.toca('[data-act=salir]'); await nora.ir('/ajedrez', '.ma .cla-hero'); await s.abre(); await s.sigue('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3 d7d6'); s.srv.advanceTime?.(180_000);
  await leo.close(); await s.reinicia(); await nora.dice(/La mesa está en pausa/); const then = Date.now(); await nora.toca('.aj-b.es-salir'); await nora.toca('.modal [data-act=salir]'); await nora.waitForSelector('.aj-mesa', { state: 'detached' }); assert.ok(Date.now() - then < 3500, `ha tardado ${Date.now() - then} ms`);
  await hasta(() => s.guardadas(0).length === 2, 'no queda apuntada'); assert.deepEqual(s.guardadas(0).at(-1).reason, 'resign'); assert.deepEqual(nora.fallos, []);
});

test('una jugada hecha mientras el servidor se reinicia no se pierde: al volver la otra persona, entra sola', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo'] }); if (!s) return;
  const [nora, leo] = s.pages;
  await s.abre(); await s.sigue('e2e4 e7e5'); await leo.context().setOffline(true);
  await s.corta(0); await s.juega(nora, 'g1f3', { sent: false }); await s.reinicia(); await s.vuelve(0);      // la jugada sale en cuanto vuelve la red, y se encuentra la mesa en pausa
  await nora.dice(/La mesa está en pausa|Le toca a Leo|Enviando/); await hasta(() => s.srv.room(s.code)?.engine.phase() === 'paused', 'no está en pausa'); await nora.waitForTimeout(1200);
  assert.equal(s.game().moves, 'e2e4e7e5', 'en la pausa no se mueve'); await leo.context().setOffline(false);
  await hasta(() => s.game().moves === 'e2e4e7e5g1f3', 'la jugada se ha perdido', 40_000); await leo.waitForSelector('.aj-mesa[data-jugadas="3"]'); await s.juega(leo, 'b8c6'); s.bien();
});

test('por fuera: la banda no tapa «¡Crear sala!» ni sale al encontrar rival; perder con «Haz tú el mate» a la vista; el diploma, centrado; y personas, no jugadores', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo', 'Sara', 'Profe'], sizes: [PHONE, SMALL, PORTRAIT, LAPTOP], teacher: 'Profe' }); if (!s) return;
  const [nora, leo, sara, profe] = s.pages, trio = s.pages.splice(0, 4, nora, leo); void trio;
  await nora.ir('/juegos', '.cru-juego'); assert.match(await nora.locator('#view').textContent(), /Dibuja y adivina, cartas y ajedrez/);      // con tres juegos o más, en el móvil la frase no se ve
  await s.abre();
  // con la partida en marcha, crear otra
  for (const [page, i] of [[nora, 0]]) { await page.evaluate(() => { location.hash = '#/juegos'; }); await page.toca('.modal [data-act=seguir]').catch(() => {}); assert.equal(i, 0); }
  const tab = await nora.context().newPage(); await tab.goto(`${s.srv.url}/#/clasicos/ajedrez/crear`); await tab.waitForSelector('.cr-opciones'); await tab.waitForSelector('.onglobal-mesa');
  assert.equal(await hit(tab, '.cla-pie [data-act=crear]'), true, 'la banda no tapa el botón'); if (process.env.FOTOS) await tab.screenshot({ path: `${process.env.FOTOS}/banda-crear.png` }); await tab.close();
  await sara.ir('/unirse', '#view'); await sara.goto(`${s.srv.url}/#/unirse/${s.code}`); await sara.waitForSelector('.unirse-room__text'); assert.match(await sara.locator('.unirse-room__text').innerText(), /2 personas dentro/);
  // quien pierde ve la pregunta y el botón, sin bajar
  await nora.reload(); await nora.waitForSelector('.aj-mesa:not(.es-vacia)'); await s.sigue('f2f3 e7e5 g2g4 d8h4'); await s.final(); await nora.waitForTimeout(600);
  assert.equal(await shows(nora, '[data-act=mate]'), true); await s.foto('perder'); await nora.toca('[data-act=mate]'); await nora.waitForSelector('.fi-mate'); await nora.keyboard.press('Escape');
  for (const p of [nora, leo]) { await p.toca('[data-act=salir]'); await p.waitForSelector('.ma, .me'); }
  // buscar rival: quien llega y encuentra en el acto no ve ni la banda ni un bocadillo vacío
  s.srv.hub.setTimings({ queueMs: 300 }); await nora.ir('/clasicos/ajedrez/rapida', '.co-barra');
  await leo.evaluate(() => { window.__mal = []; new MutationObserver(() => { if (document.querySelector('.onglobal-mesa')) window.__mal.push('banda'); const b = document.querySelector('.le-dice'); if (b && !b.innerText.trim() && getComputedStyle(b).visibility === 'visible') window.__mal.push('vacío'); }).observe(document.body, { childList: true, subtree: true }); location.hash = '#/clasicos/ajedrez/rapida'; });
  await Promise.all([nora, leo].map((p) => p.waitForSelector('.aj-mesa:not(.es-vacia)', { timeout: 40_000 }))); assert.deepEqual(await leo.evaluate(() => window.__mal), []);
  // el diploma
  const all = JSON.parse(s.srv.services.chess.content()).lessons.map((x) => x.id), put = s.srv.db.prepare('INSERT OR IGNORE INTO chess_learned (user_id, item, at) VALUES (?, ?, ?)');
  try { for (const id of all) put.run(s.who[2].id, id, Date.now()); } catch (e) { assert.fail(e.message); }
  await sara.setViewportSize(PHONE); await sara.goto(`${s.srv.url}/#/ajedrez/diploma`); await sara.waitForSelector('.di-pie');
  assert.ok(await sara.evaluate(() => { const box = document.querySelector('.di-pie').getBoundingClientRect(), mid = (box.left + box.right) / 2; return [...document.querySelector('.di-pie').children].every((x) => { const r = x.getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - mid) < 2; }); }), 'fecha y logotipo, centrados'); if (process.env.FOTOS) await sara.screenshot({ path: `${process.env.FOTOS}/diploma.png` });
  // el profe: una clase que solo ha jugado al ajedrez
  const g = await newGroup(s.who[3]); await ok(s.who[2].client.post('/api/groups/join', { code: g.code }));
  s.srv.db.prepare('UPDATE chess_learned SET at = ? WHERE user_id = ?').run(Date.now() + 1000, s.who[2].id);
  await profe.ir(`/mis-clases/${g.id}?ver=seguimiento`, '#view'); await profe.toca('[role=tab], .seg button, button', 'Seguimiento'); await profe.waitForSelector('.mcj:not([hidden])'); await profe.dice(/Nadie ha contestado preguntas en este periodo\./);
  if (process.env.FOTOS) await profe.screenshot({ path: `${process.env.FOTOS}/seguimiento.png` });
  assert.equal(await shows(profe, '.mcj-board'), true, 'el ajedrez, a la vista');
  await profe.goto(`${s.srv.url}/#/mis-clases/${g.id}/alumno/${s.who[2].id}?ver=juego&alumno=${s.who[2].id}`); await profe.dice(/No ha contestado preguntas en los últimos 30 días/); s.bien();
});
