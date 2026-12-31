// Ajedrez · lo que ve el profe (docs/AJEDREZ.md §10) y los logros, en un navegador de verdad. Pide Playwright, como clasicos-profe-navegador.test.js; sin él
// se salta. Con CAPTURAS=/carpeta/ guarda de paso cómo se ve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { startSolo } from '../cruci-solo-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';
import { allAnswers, chessMatch, player } from '../ajedrez-datos-kit.js';

const shot = async (target, name) => { if (process.env.CAPTURAS) await target.screenshot({ path: `${process.env.CAPTURAS}/${name}.png` }); };
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);

test('Seguimiento: nada si no hay ajedrez; con él, la lección que falta, y cada cual con sus barras y sin resultados', OPTS, async (t) => {
  const srv = await startSolo(t), teacher = await newTeacher(srv), group = await newGroup(teacher), kids = [];
  for (let i = 0; i < 4; i++) kids.push(await newStudent(srv, group));
  const page = await abrir(t, { url: teacher.client.baseUrl }, teacher, `#/mis-clases/${group.id}?ver=seguimiento`);
  if (!page) return;
  await page.locator('.mcp-progress .empty, .mcp-progress > *').first().waitFor({ timeout: 20_000 });
  await page.waitForFunction(() => !document.querySelector('.mcp-progress[aria-busy]') && document.querySelector('.mcj'));
  await page.waitForLoadState('networkidle');
  assert.equal(await page.locator('.mcj').isVisible(), false);

  const { chess, classics } = srv.services, answers = allAnswers(JSON.parse(chess.content())), ids = [...answers.keys()], lessons = ids.slice(0, 12);
  const learn = (who, list) => list.forEach((id) => chess.learn(who.id, id, answers.get(id)));
  learn(kids[0], [...lessons, ...ids.slice(12, 20), ...ids.slice(42, 50)]); learn(kids[1], [...lessons.slice(0, 5), 'm01']); learn(kids[2], ['torre']);
  for (let i = 0; i < 3; i++) classics.settle(chessMatch([player(kids[0], 'w'), player(kids[1], 'b')], { reason: 'mate', winners: [0], endedAt: srv.ctx.now() }));
  await page.reload();
  await page.locator('.mcj-people').waitFor({ timeout: 20_000 });
  const text = await page.locator('.mcj').innerText();
  assert.match(text, /Ajedrez[\s\S]*la lección que menos gente ha hecho: «El peón»[\s\S]*1 de 4/);
  assert.match(text, /3 partidas[\s\S]*Lecciones\s+12 de 12\s+Mate en una\s+8 de 30\s+Cómetela\s+8 de 30/);
  assert.match(text, /1 persona aún no ha empezado con el ajedrez\.[\s\S]*Aquí no salen los resultados: el ajedrez se aprende perdiendo/);
  assert.doesNotMatch(text, /victoria|derrota|ganad|perdid|racha|reina|error/i);
  assert.equal(await page.locator('.mcj [role=progressbar]').count(), 1 + 3 * 3, 'número y barra');
  assert.equal(await page.locator('.mcj [style]').evaluateAll((all) => all.filter((el) => el.getAttribute('style').includes('background')).length), 0);
  await shot(page.locator('.mcj'), 'profe-ajedrez');
  for (const [width, big] of [[820, false], [390, false], [360, true]]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate((on) => document.documentElement.classList.toggle('large-text', on), big);
    await page.waitForTimeout(120);
    assert.equal(await wide(page), false, `${width}${big ? ' con letra grande' : ''}`);
    assert.equal(await page.locator('.mcj').evaluate((el) => [...el.querySelectorAll('*')].filter((one) => one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).display !== 'inline').length), 0, `nada cortado a ${width}`);
    await shot(page.locator('.mcj'), `profe-ajedrez-${width}`);
  }
  assert.deepEqual(page.fallos, []);
});

test('el panel: La Última Carta y el Ajedrez con su interruptor; con los Clásicos apagados, se ven y no se tocan', OPTS, async (t) => {
  const srv = await startSolo(t), teacher = await newTeacher(srv), page = await abrir(t, { url: teacher.client.baseUrl }, teacher, '#/panel');
  if (!page) return;
  const row = (name) => page.getByRole('switch', { name: new RegExp(`^${name}`) }), on = (mode) => srv.services.control.isModeOn(mode);
  await row('Ajedrez').waitFor({ timeout: 20_000 });
  assert.match(await row('Ajedrez').innerText(), /Partidas de dos con código, lecciones y retos\./);
  await row('Ajedrez').click();
  await page.waitForFunction(() => /No se pueden crear partidas; las empezadas terminan\./.test(document.body.innerText));
  for (let i = 0; i < 60 && on('chess'); i++) await page.waitForTimeout(50);
  assert.deepEqual([on('chess'), on('cards'), on('classics')], [false, true, true]);
  await row('Ajedrez').scrollIntoViewIfNeeded(); await shot(page, 'panel-ajedrez');
  await row('Clásicos').click();
  await page.waitForFunction(() => /Con los Clásicos apagados/.test(document.body.innerText));
  assert.deepEqual([await row('Ajedrez').isDisabled(), await row('La Última Carta').isDisabled(), await row('Ajedrez').getAttribute('aria-checked'), await row('La Última Carta').getAttribute('aria-checked')], [true, true, 'false', 'true'], 'conservan su posición');
  await shot(page, 'panel-clasicos-apagado');
  await page.reload(); await row('Ajedrez').waitFor({ timeout: 20_000 });
  assert.equal(await row('Ajedrez').isDisabled(), true, 'también al entrar');
  await row('Clásicos').click(); await row('Ajedrez').click();
  for (let i = 0; i < 60 && !on('chess'); i++) await page.waitForTimeout(50);
  assert.deepEqual([on('chess'), on('classics')], [true, true]);
  assert.deepEqual(page.fallos, []);
});

test('Logros: los del ajedrez, en su pestaña y con su botón; apagado, ni salen ni cuentan', OPTS, async (t) => {
  const srv = await startSolo(t), ana = await srv.registerUser(), leo = await srv.registerUser(), { classics, control, achievements } = srv.services;
  classics.settle(chessMatch([player(ana, 'w', { counts: { mate: 1, castle: 1 } }), player(leo, 'b')], { reason: 'mate', winners: [0], endedAt: srv.ctx.now() }));
  const page = await abrir(t, { url: ana.client.baseUrl }, ana, '#/logros?categoria=ajedrez');
  if (!page) return;
  const cards = page.locator('[role=tabpanel]:not([hidden]) .logros-card');
  await cards.first().waitFor({ timeout: 20_000 });
  assert.equal(await cards.count(), 12);      // los 10 de siempre y los dos del torneo de ajedrez (docs/TORNEO-AJEDREZ.md §12)
  await page.waitForTimeout(500);
  await shot(page, 'logros-ajedrez');
  const total = achievements.list(ana.id).summary.total, shown = () => page.locator('.logros-hero__of').innerText();
  assert.equal((await shown()).trim(), `de ${total}`);
  control.update(ana.id, { modes: { chess: false } });
  await page.goto('about:blank'); await page.goto(`${ana.client.baseUrl}/#/logros?categoria=ajedrez`);
  await page.locator('.logros-hero__of').waitFor({ timeout: 20_000 });
  assert.equal((await shown()).trim(), `de ${achievements.list(ana.id).achievements.filter((a) => a.category !== 'ajedrez').length}`);
  assert.equal(await page.locator('.logros-card[data-logro^=ajedrez]').count(), 0);
  assert.equal(await page.getByRole('tab', { name: /^Ajedrez/ }).count(), 0);
  assert.deepEqual(page.fallos, []);
});
