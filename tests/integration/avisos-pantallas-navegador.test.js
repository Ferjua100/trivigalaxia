// Dónde sale «Avisar» (docs/AVISOS.md §7, «Dónde sí»): Escalera, deberes, salas, Modo clase, torneo, El Gran Viaje y «Repasamos juntos». Y dónde no: a
// quien entra sin cuenta, a quien mira y en las cuentas. Pide Playwright (PLAYWRIGHT_DIR); sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_TEXTS } from '../../shared/question-reports.js';
import { contesta, despeja, empieza, persona, servidor, siguiente } from '../avisos-boton-kit.js';
import { newClass, putAssignment, putWork } from '../deberes-kit.js';
import { OPTS, abrir, muestra } from '../navegador-kit.js';
import { answer, privateRoom, startOnlineServer, waitPhase, waitRoom } from '../rt-kit.js';
import { autoplay } from '../torneo-aula.js';
import { startTournamentServer } from '../torneo-kit.js';

const FLAGS = JSON.stringify({ tutorialDone: true, onlineIntroSeen: true });
const SLOW = { secondMs: 1000, countdownMs: 200, revealMs: 9000, scoreboardMs: 300, reconnectGraceMs: 20_000, disconnectHoldMs: 5000, classHostGraceMs: 20_000 };
const box = (page) => page.locator('.report-box'), inCard = (page) => page.locator('.qcard__explain .report-btn');
const says = (page, text) => page.locator('.toast', { hasText: text }).first().waitFor({ timeout: 5000 });
const rows = (srv) => srv.db.prepare('SELECT user_id, question_id FROM question_reports ORDER BY created_at').all().map((r) => [r.user_id, r.question_id]);
const tell = async (page, button) => { await button.click(); await box(page).getByText('No la entiendo').click(); await says(page, REPORT_TEXTS.thanks); };
/** Lo que se puede tocar y lo de la explicación, igual con el botón que sin él. */
async function moves(page, sel) {
  const at = () => page.evaluate((s) => [...document.querySelectorAll(s)].filter((n) => n.getClientRects().length).map((n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }), sel);
  const withIt = await at(); await page.evaluate(() => document.documentElement.classList.add('reports-off'));
  const without = await at(); await page.evaluate(() => document.documentElement.classList.remove('reports-off'));
  assert.ok(withIt.length); assert.deepEqual(withIt, without, 'el botón no mueve nada');
}

test('Escalera: en la explicación, y no mueve nada', OPTS, async (t) => {
  const srv = await servidor(t, {}), ana = await persona(srv), page = await abrir(t, srv, ana, '#/inicio', { width: 1366, height: 600 }); if (!page) return;
  await empieza(srv, page, [], { mode: 'ladder', packIds: ['alfa'], difficulty: undefined });
  await page.locator('.answers .answer:not(.is-disabled):visible').first().waitFor({ timeout: 15_000 }); await page.waitForTimeout(800);
  await page.locator('.answers .answer:visible').first().click(); await page.keyboard.press('Enter');
  await inCard(page).waitFor({ timeout: 20_000 }); await page.waitForTimeout(900);
  await moves(page, '.qcard__explain, .gplay__bottom .btn');
  await tell(page, inCard(page)); assert.equal(rows(srv).length, 1); assert.deepEqual(page.fallos, []);
});

test('deberes: en la explicación y en las que se resistieron; en las cuentas, no', OPTS, async (t) => {
  const srv = await servidor(t, {}), klass = await newClass(srv, { people: 1 }), [ana] = klass.students;
  srv.db.prepare('UPDATE users SET flags = ?').run(FLAGS);
  const homework = putAssignment(srv, klass, { fixes: false, tasks: [{ kind: 'questions', packIds: ['alfa'], count: 5 }, { kind: 'calc', ops: ['resta'], tables: [], count: 5 }] });
  const page = await abrir(t, srv, ana, `#/deberes/${homework.id}`); if (!page) return;
  await page.getByRole('button', { name: /Vamos|Empezar/ }).first().click();
  for (let n = 0; n < 5; n += 1) {
    await page.locator('.answer:not(.is-disabled):visible').first().waitFor({ timeout: 15_000 });
    await contesta(page, await page.locator('.answer--true:visible').count() ? 'truefalse' : 'multiple');
    await inCard(page).waitFor(); if (!n) { await moves(page, '.qcard__explain, .gplay__bottom .btn'); await tell(page, inCard(page)); }
    await siguiente(page);
  }
  await page.locator('.dbr-fin').waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: /se me resisti/ }).click(); await page.locator('.dbr-resist li').first().waitFor();
  assert.equal(await page.locator('.dbr-resist .report-btn').count(), await page.locator('.dbr-resist li').count());
  // dentro de una ventana: Escape cierra el recuadro, y la ventana sigue
  const free = page.locator('.dbr-resist .report-btn:not([aria-disabled])').first(); await free.click(); await box(page).waitFor(); await page.keyboard.press('Escape');
  assert.deepEqual([await box(page).count(), await page.locator('.dbr-resist').count()], [0, 1]);
  await tell(page, free); await page.getByRole('button', { name: 'Vale' }).click();
  await page.locator('.dbr-resist').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: /Siguiente parada/ }).click();
  await contesta(page, 'write'); assert.equal(await page.locator('.report-btn').count(), 0, 'una cuenta no es de ningún planeta');
  assert.equal(rows(srv).length, 2); assert.deepEqual(page.fallos, []);
});

test('sala privada: en la explicación, se cierra solo si llega otra pregunta, y al final con cada una', OPTS, async (t) => {
  const srv = await startOnlineServer({ timings: { ...SLOW, revealMs: 3500 } }); t.after(() => srv.close());
  const leo = await srv.player(), ana = await persona(srv), code = await privateRoom(leo, [], { packIds: ['alfa'], questionCount: 5, seconds: 10 });
  const page = await abrir(t, srv, ana, `#/sala/${code}`, { width: 1366, height: 657 }); if (!page) return;
  await waitRoom(leo.ws, (room) => room.players.length === 2, 15_000); await page.locator('[data-act=listo]').click();
  await waitRoom(leo.ws, (room) => room.players.some((p) => p.ready), 15_000); leo.ws.send({ t: 'room_start' });
  const asked = [];
  for (let n = 0; n < 5; n += 1) {
    const s = await waitPhase(leo.ws, 'question', n, 20_000); asked.push(s.room.round.question.id); answer(leo.ws, s, true);
    await page.waitForFunction((q) => document.querySelector('.qcard__text')?.textContent.trim() === q.replace(/\u00a0/g, ' ') && document.querySelector('.answer:not(.is-disabled)'), s.room.round.question.q, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(400); await page.locator('.answer:visible').first().click();
    if (n > 1) continue;
    await inCard(page).waitFor({ timeout: 8000 });
    if (!n) { await page.waitForTimeout(500); await moves(page, '.qcard__explain, .answer'); await tell(page, inCard(page)); } else { await inCard(page).click(); await box(page).waitFor(); await box(page).waitFor({ state: 'detached', timeout: 8000 }); }
  }
  assert.deepEqual(rows(srv), [[ana.id, asked[0]]], 'la que se cerró sola no se ha mandado');
  await page.locator('.sala-review__item').first().waitFor({ state: 'attached', timeout: 20_000 }); await despeja(page);
  assert.equal(await page.locator('.sala-review__item .report-btn').count(), 5);
  await page.locator('.sala-review__item summary').nth(0).click(); assert.equal(await page.locator('.sala-review__item .report-btn').first().innerText(), 'Avisada');
  await page.locator('.sala-review__item summary').nth(2).click(); await tell(page, page.locator('.sala-review__item .report-btn').nth(2));
  assert.equal(rows(srv)[1][1], asked[2]); assert.deepEqual(page.fallos, []);
});

test('Modo clase: en la pantalla que se proyecta, solo el dibujo, sin nombres ni cuántos; quien entra sin cuenta no lo ve', OPTS, async (t) => {
  const srv = await startOnlineServer({ timings: SLOW }); t.after(() => srv.close());
  const profe = await srv.player({ teacher: true }), kid = await srv.player({ username: 'nora_v' }); srv.db.prepare('UPDATE users SET flags = ?').run(FLAGS);
  profe.ws.send({ t: 'room_create', mode: 'class', config: { packIds: ['alfa'], questionCount: 5, seconds: 30 } });
  const { room } = await waitRoom(profe.ws, (r) => r.phase === 'lobby'); kid.ws.send({ t: 'room_join', code: room.code }); await waitRoom(kid.ws, (r) => r.code === room.code);
  const page = await abrir(t, srv, profe, `#/clase/${room.code}`, { width: 1366, height: 657 }); if (!page) return;
  const guest = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), her = await guest.newPage();
  await guest.addInitScript(() => sessionStorage.setItem('tg:online:guest-name', 'Lucía')); await her.goto(`${srv.url}/#/sala/${room.code}`);
  await waitRoom(kid.ws, (r) => r.players.length === 2, 15_000);
  const here = page.getByRole('button', { name: 'Proyectar aquí' }); if (await here.isVisible().catch(() => false)) await here.click();
  await page.getByRole('button', { name: /Empezar/ }).first().click();
  const s = await waitPhase(kid.ws, 'question', 0, 20_000), id = s.room.round.question.id;
  await kid.client.post('/api/question-reports', { questionId: id, reason: 'respuesta-mal' }); answer(kid.ws, s, false);
  await her.locator('.answer:not(.is-disabled):visible').first().waitFor({ timeout: 10_000 }); await her.waitForTimeout(400); await her.locator('.answer:visible').first().click();
  await inCard(page).waitFor({ timeout: 15_000 }); await page.waitForTimeout(600);
  await her.locator('.is-explained').waitFor(); assert.equal(await her.locator('.report-btn').count(), 0, 'sin cuenta no hay botón');
  assert.ok(await inCard(page).evaluate((n) => n.classList.contains('is-compact') && n.offsetWidth < 45)); await moves(page, '.qcard__explain, .clase-controls .btn');
  await inCard(page).click(); await box(page).locator('[data-act=apagar]').waitFor(); await page.waitForTimeout(400);
  assert.doesNotMatch(await box(page).innerText(), /nora|\d/i);
  await page.keyboard.press('Escape'); assert.deepEqual(page.fallos, []);
});

test('duelo de torneo: a quien juega, en la explicación', OPTS, async (t) => {
  const srv = await startTournamentServer({ timings: SLOW }); t.after(() => srv.close());
  srv.services.tournaments.setTimings({ scale: 0.6 });
  const profe = await srv.person({ teacher: true }), kids = [await persona(srv), await srv.person()]; srv.db.prepare('UPDATE users SET flags = ?').run(FLAGS);
  const { C2S, S2C } = await import('../../shared/torneo/online.js'), state = (who) => who.ws.waitFor(S2C.state, { timeout: 15_000 });
  profe.ws.send({ t: C2S.create, kind: 'class', config: { packIds: ['alfa', 'beta', 'gamma'] } }); const { tour } = await state(profe);
  const page = await abrir(t, srv, kids[0], `#/torneo/${tour.code}`, { width: 1366, height: 657 }); if (!page) return;
  for (const who of [kids[1], await srv.person(), await srv.person()]) { autoplay(who); who.ws.send({ t: C2S.join, code: tour.code, name: who.username }); }
  for (let n = 0; n < 100 && (srv.services.tournaments.rooms.get(tour.code)?.people?.size ?? 0) < 4; n += 1) await page.waitForTimeout(100);
  profe.ws.send({ t: C2S.start }); await page.waitForTimeout(300); profe.ws.send({ t: C2S.host, do: 'next' });
  for (let n = 0; n < 120 && !await page.locator('.tor-duelo .answer:not(.is-disabled):visible').count(); n += 1) { await page.locator('button', { hasText: /listo|jugar/i }).last().click({ timeout: 200 }).catch(() => {}); if (n % 20 === 19) profe.ws.send({ t: C2S.host, do: 'next' }); await page.waitForTimeout(250); }
  await page.waitForTimeout(400); await page.locator('.tor-duelo .answer:visible').first().click();
  await inCard(page).waitFor({ timeout: 40_000 }); await page.waitForTimeout(500);
  await moves(page, '.tor-duelo .qcard__explain, .tor-duelo .answer'); await tell(page, inCard(page));
  assert.equal(rows(srv).length, 1); assert.deepEqual(page.fallos, []);
});

/** En las muestras no hay sesión: se pone una a mano. */
const enter = (page, me = { id: 7, username: 'Nora' }) => page.evaluate(async (who) => { (await import('/js/core/store.js')).store.set('me', who); }, me);
for (const [width, height] of [[1366, 657], [1280, 585], [390, 844], [820, 1180]]) test(`El Gran Viaje a ${width}×${height}: a quien contesta sí, a quien mira no; no mueve «Seguir»`, OPTS, async (t) => {
  for (const soy of ['', '&soy=p2']) {
    const m = await muestra(t, { width, height, extra: soy }); if (!m) return;
    const { page, pon, fallos } = m, sent = []; await enter(page);
    await page.route('**/api/question-reports', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"already":false}' }); });
    await pon('pregunta', 100); await page.locator('.via-q .qcard__text').waitFor(); await page.waitForTimeout(400); await pon('solucion', 101);
    await page.locator('.via-q .qcard.is-explained').waitFor({ timeout: 10_000 }); await page.waitForTimeout(900);
    if (soy) { assert.equal(await page.locator('.report-btn').count(), 0); continue; }
    await moves(page, '.via-q .qcard__explain, .via-seguir .btn, .via-q .answer');
    await inCard(page).click(); await box(page).waitFor();
    assert.equal(await page.evaluate(() => { const a = document.querySelector('.report-box').getBoundingClientRect(), b = document.querySelector('.via-seguir .btn').getBoundingClientRect(); return a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top; }), false, 'no tapa «Seguir»');
    await box(page).getByText('Otra cosa').click(); await says(page, REPORT_TEXTS.thanks); assert.equal(sent[0].reason, 'otra'); assert.deepEqual(fallos, []);
  }
});

test('minijuegos de El Gran Viaje: en cada solución, solo el dibujo', OPTS, async (t) => {
  const m = await muestra(t, { width: 390, height: 844 }); if (!m) return;
  const { page } = m, fallos = []; page.on('pageerror', (e) => fallos.push(e.message));
  await page.addInitScript(() => { window.sesion = import('/js/core/store.js').then(({ store }) => store.set('me', { id: 7, username: 'Nora' })); });
  for (const game of ['cielo', 'luces', 'fila']) {
    await page.goto(`${new URL(page.url()).origin}/dev/viaje-minis.html?juego=${game}&fase=solucion&quieto=1&calma=1`);
    const items = page.locator('.vm-sol__item'); await items.first().waitFor({ timeout: 20_000 });
    assert.equal(await items.locator('.report-btn.is-compact').count(), await items.count(), game);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.vm-sol__item')].every((n) => n.scrollWidth <= n.clientWidth + 1)), game);
  }
  assert.deepEqual(fallos, []);
});

test('«Repasamos juntos»: al ver la respuesta, solo a quien enseña y sin nombres', OPTS, async (t) => {
  const srv = await servidor(t, {}), klass = await newClass(srv, { people: 6 }), homework = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['alfa'], count: 5 }] });
  for (const who of klass.students) putWork(srv, homework, 'questions', who, { right: 0 });
  const page = await abrir(t, srv, klass.teacher, `#/pizarra/deberes/${homework.id}`); if (!page) return;
  await page.locator('[data-act=respuesta]').waitFor(); assert.equal(await page.locator('.report-btn').count(), 0, 'antes de la respuesta, no');
  await page.keyboard.press('ArrowRight'); const button = page.locator('.dbz .report-btn'); await button.waitFor(); await page.waitForTimeout(400);
  await moves(page, '.dbz__centro > *, .dbz footer .btn');
  await button.click(); await box(page).locator('[data-act=editar]').waitFor(); await page.keyboard.press('ArrowRight');
  assert.ok(await page.locator('[data-act=siguiente]').count(), 'con el recuadro abierto, las flechas son suyas');
  assert.doesNotMatch(await box(page).innerText(), /Ana|Leo|Nora|\d/); await page.keyboard.press('Escape');
  assert.match(page.url(), /pizarra/, 'Escape no ha salido de la pizarra');
  await page.keyboard.press('ArrowRight'); assert.equal(await page.locator('.report-btn').count(), 0); assert.deepEqual(page.fallos, []);
});
