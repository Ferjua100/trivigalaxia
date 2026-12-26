// Los deberes nuevos y el ajedrez, juntos en pantalla (docs/DEBERES.md §16, docs/AJEDREZ.md §12): el recuadro de deberes en los menús de Clásicos
// y del ajedrez, la banda «Tu partida sigue en marcha» sin tapar los botones de los deberes, y los avisos (deberes, premio del profe y guía nuevo),
// que esperan a que acabe una lección de ajedrez y salen de uno en uno. Y lo del profe: los interruptores de los dos, Seguimiento y el planeta al mandar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import { openWs, startTestServer } from '../helpers.js';
import { finishAll, newClass, putAssignment } from '../deberes-kit.js';
import { OPTS, abrir } from '../navegador-kit.js';

const FLAGS = JSON.stringify({ tutorialDone: true, onlineIntroSeen: true, classicsCardsSeen: true, chessIntroSeen: true }), MOVIL = { width: 360, height: 640, hasTouch: true, isMobile: true };
const go = (page, hash) => page.evaluate((to) => { location.hash = to; }, hash);
async function setup(t, { grade = 3, people = 2 } = {}) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const klass = await newClass(srv, { people, grade });
  srv.db.prepare('UPDATE users SET flags = ?').run(FLAGS);
  return { srv, klass, ana: klass.students[0], leo: klass.students[1] };
}
/** Sienta a las dos en una partida de ajedrez, empezada, y las deja fuera de la pantalla: la banda se queda. */
async function startMatch(t, srv, ana, leo) {
  const open = async (who) => { const ws = await openWs(srv.wsUrl, { client: who.client, query: { board: '1', mesas: String(TABLES_CLIENT), torneo: '1', formats: '3', sounds: '1' } }); t.after(() => ws.close()); await ws.waitFor('hello'); return ws; };
  const [a, l] = [await open(ana), await open(leo)];
  l.send({ t: 'tb_create', rid: 'union-0001', game: 'chess', config: { time: 'none' } });
  const until = async (ok) => { for (let n = 0; n < 60 && !ok(); n++) await new Promise((r) => setTimeout(r, 50)); assert.ok(ok()); }, seat = (who) => srv.services.tableRooms.seats.get(`u${who.id}`);
  await until(() => seat(leo));
  const { room } = seat(leo);
  a.send({ t: 'tb_join', rid: 'union-0002', code: room.code });
  await until(() => seat(ana));
  l.send({ t: 'tb_start', rid: 'union-0003' });
  await until(() => room.phase === 'playing');
  a.close();
}
/** Dónde está algo y si se puede tocar: lo que hay en su centro es suyo. */
const look = (page, selector) => page.locator(selector).first().evaluate((e) => {
  const { x, y, width, height, top, bottom } = e.getBoundingClientRect(), at = document.elementFromPoint(x + width / 2, y + height / 2);
  return { top, bottom, free: e === at || e.contains(at) };
});

for (const grade of [1, 3]) test(`el recuadro de deberes en Clásicos y en Ajedrez, en un móvil bajo y con una partida a medias (${grade}.º)`, OPTS, async (t) => {
  const { srv, klass, ana, leo } = await setup(t, { grade });
  putAssignment(srv, klass, { title: 'Repaso de sumas' });
  await startMatch(t, srv, ana, leo);
  const page = await abrir(t, srv, ana, '#/ajedrez', MOVIL);
  if (!page) return;
  for (const [hash, play] of [['#/ajedrez', '.cla-hero__b .btn'], ['#/clasicos', '.me-juego .btn']]) {
    await go(page, hash);
    await page.locator('.cla-menu > .dbr-recuadro:not([hidden])').waitFor();
    await page.locator('.cla-sigue:not([hidden])').waitFor();
    await page.locator(play).first().waitFor();
    await page.waitForTimeout(700);
    const [band, strip, button] = [await look(page, '.cla-sigue'), await look(page, '.cla-menu > .dbr-recuadro'), await look(page, play)], where = `${hash}, ${grade}.º: ${JSON.stringify([band, strip, button])}`;
    assert.ok(band.free && strip.free, where);
    assert.ok(band.bottom <= strip.top && strip.bottom <= button.top, `ni se pisan ni se tapan · ${where}`);
    assert.ok(button.top < 571, `«Jugar» asoma nada más llegar · ${where}`);
    assert.ok((await page.locator('.cla-menu > .dbr-recuadro').innerText()).includes('Repaso de sumas'));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360, where);
  }
  // Y se toca de verdad: el recuadro lleva a los deberes; «Volver», a la partida.
  await page.locator('.cla-sigue .btn').click();
  await page.waitForFunction(() => location.hash.startsWith('#/clasicos/mesa/'));
  assert.deepEqual(page.fallos, []);
});

test('la banda «Tu partida sigue en marcha» no tapa los botones de los deberes', OPTS, async (t) => {
  const { srv, klass, ana, leo } = await setup(t), homework = putAssignment(srv, klass, { title: 'Repaso de sumas' });
  await startMatch(t, srv, ana, leo);
  const page = await abrir(t, srv, ana, `#/deberes/${homework.id}`, MOVIL);
  if (!page) return;
  for (const [width, height] of [[360, 640], [768, 1024], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    await page.locator('.dbr-pie .btn').first().waitFor();
    await page.locator('.onglobal-mesa').waitFor();
    await page.waitForTimeout(500);
    const [foot, band] = [await look(page, '.dbr-pie .btn'), await look(page, '.onglobal-mesa')];
    assert.ok(foot.free && foot.bottom <= band.top, `${width}×${height}: ${JSON.stringify([foot, band])}`);
    for (const stop of await page.locator('.dbr-isla').all()) assert.ok((await stop.boundingBox()).y + 20 < band.top, 'las paradas, por encima');
  }
  assert.deepEqual(page.fallos, []);
});

test('en una lección de ajedrez no sale ningún aviso; al acabarla salen, de uno en uno', OPTS, async (t) => {
  const { srv, klass, ana } = await setup(t), { gateway } = srv.ctx;
  const page = await abrir(t, srv, ana, '#/ajedrez/leccion/torre', { width: 1366, height: 768 });
  if (!page) return;
  await page.locator('.le .le-tab').waitFor();
  await page.waitForTimeout(1200);
  const told = () => page.evaluate(() => ({ toast: document.querySelectorAll('.toast').length, gift: document.querySelectorAll('.onglobal-gift').length, guide: document.querySelectorAll('.guia-nuevo').length }));
  assert.deepEqual(await told(), { toast: 0, gift: 0, guide: 0 });
  // Llega todo a la vez: unos deberes, unas monedas del profe y un guía nuevo.
  srv.services.guides.grant(ana.id, 'cometa', 'level');
  const sent = await klass.teacher.client.post('/api/teacher/gifts', { groupId: klass.group.id, userIds: [ana.id], coins: 50, reason: 'trabajo', requestId: 'envio-union-1' });
  assert.equal(sent.status, 200, sent.text);
  const homework = putAssignment(srv, klass, { title: 'Repaso de sumas' });
  gateway.sendToUser(ana.id, { t: 'assignment_new', assignmentId: homework.id, title: 'Repaso de sumas', groupName: klass.group.name });
  gateway.sendToUser(ana.id, { t: 'homework_new', groupName: klass.group.name, title: 'De los de antes' });
  for (let n = 0; n < 16; n++) { await page.waitForTimeout(500); assert.deepEqual(await told(), { toast: 0, gift: 0, guide: 0 }, 'en mitad de la lección, nada'); }
  await go(page, '#/perfil');
  const seen = new Set();
  for (let n = 0; n < 160 && !(seen.has('gift') && seen.has('guide') && seen.has('toast')); n++) {
    let now = await told();
    if (now.gift + now.guide > 1) { await page.waitForTimeout(500); now = await told(); }      // la que se cierra tarda un poco en irse
    assert.ok(now.gift + now.guide <= 1, 'las ventanas, de una en una'); assert.ok(now.toast <= 1, 'un aviso cada vez');
    for (const [what, count] of Object.entries(now)) if (count) seen.add(what);
    if (now.gift) await page.locator('.onglobal-gift .btn').last().click({ timeout: 500 }).catch(() => {});
    if (now.guide) await page.locator('.guia-nuevo [data-act=seguir]').click({ timeout: 500 }).catch(() => {});
    await page.waitForTimeout(150);
  }
  assert.deepEqual([...seen].sort(), ['gift', 'guide', 'toast']);
  assert.deepEqual(page.fallos, []);
});

test('un aviso de deberes que ya estaba puesto se quita al empezar una lección', OPTS, async (t) => {
  const { srv, klass, ana } = await setup(t);
  const page = await abrir(t, srv, ana, '#/ajedrez/aprender', MOVIL);
  if (!page) return;
  await page.locator('[data-act=seguir]').first().waitFor();
  await page.waitForTimeout(1200);
  srv.ctx.gateway.sendToUser(ana.id, { t: 'homework_new', groupName: klass.group.name, title: 'De los de antes' });
  await page.locator('.toast').waitFor();
  await page.evaluate(() => document.querySelector('[data-act=seguir]').click());
  await page.locator('.le .le-tab').waitFor();
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.toast').count(), 0);
  assert.deepEqual(page.fallos, []);
});

test('con la partida a medias, el final de unos deberes se puede cerrar', OPTS, async (t) => {
  const { srv, klass, ana, leo } = await setup(t), homework = putAssignment(srv, klass, { title: 'Repaso de sumas' });
  finishAll(srv, homework, ana);
  await startMatch(t, srv, ana, leo);
  const page = await abrir(t, srv, ana, `#/deberes/${homework.id}`, MOVIL);
  if (!page) return;
  await page.locator('.onglobal-mesa').waitFor();
  await page.waitForTimeout(1500);
  const band = await look(page, '.onglobal-mesa'), buttons = await page.locator('.dbr .btn, .dbr-fin .btn, .dbr-camino .btn').all();
  assert.ok(buttons.length);
  for (const button of buttons) { const box = await button.boundingBox(); if (box) assert.ok(box.y + box.height <= band.top + 1, `${await button.innerText()}: ${JSON.stringify([box, band])}`); }
  assert.deepEqual(page.fallos, []);
});

test('mandar: el planeta va, en pequeño, junto a su asignatura', OPTS, async (t) => {
  const { srv, klass } = await setup(t);
  const page = await abrir(t, srv, klass.teacher, `#/mis-clases/${klass.group.id}/deberes/nuevo?planeta=alfa`, MOVIL);
  if (!page) return;
  const card = page.locator('.mnd-tarea__txt > b').first(), sheet = page.locator('.modal__title');
  await card.waitFor();
  assert.equal((await card.textContent()).trim(), 'Asignatura alfa alfa');
  assert.equal(await card.locator('small').textContent(), 'alfa');
  await page.locator('[data-act=detalle]').click();
  await sheet.waitFor();
  assert.equal(await sheet.locator('small').textContent(), 'alfa');
  assert.match((await sheet.textContent()).trim(), /^Asignatura alfa/);
  await page.locator('.mnd-hoja [data-act=tema-beta]').click();
  await page.locator('[data-act=listo]').click();
  await sheet.waitFor({ state: 'detached' });
  assert.equal(await card.locator('small').textContent(), 'alfa y beta');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  assert.deepEqual(page.fallos, []);
});

test('el Panel del profe lleva los interruptores de los dos, y uno no mueve el otro; en Seguimiento sale el ajedrez', OPTS, async (t) => {
  const { srv, klass, ana } = await setup(t), { teacher, group } = klass;
  srv.db.prepare('INSERT INTO chess_learned VALUES (?, ?, ?)').run(ana.id, 'torre', srv.ctx.now());
  finishAll(srv, putAssignment(srv, klass, { title: 'Repaso de sumas' }), ana);
  const page = await abrir(t, srv, teacher, '#/panel');
  if (!page) return;
  const state = async () => { const { modes, plans, globe } = (await teacher.client.get('/api/teacher/control')).body, on = (id) => modes.find((mode) => mode.id === id).on; return { classics: on('classics'), cards: on('cards'), chess: on('chess'), plans, globe }; };
  assert.deepEqual(await state(), { classics: true, cards: true, chess: true, plans: false, globe: false });
  const flip = async (name, want) => {
    await page.getByRole('switch', { name }).first().click();
    for (let n = 0; n < 20 && !await page.locator('.modal .btn').count() && JSON.stringify(await state()) !== JSON.stringify(want); n++) await page.waitForTimeout(100);
    if (await page.locator('.modal .btn').count()) await page.locator('.modal .btn').last().click();      // «¿Apagar…?»
    for (let n = 0; n < 40 && JSON.stringify(await state()) !== JSON.stringify(want); n++) await page.waitForTimeout(100);
    assert.deepEqual(await state(), want);
  };
  await page.getByRole('switch', { name: /^Ajedrez/ }).first().waitFor();
  await flip(/Deberes que salen solos/, { classics: true, cards: true, chess: true, plans: true, globe: false });
  await flip(/^Ajedrez/, { classics: true, cards: true, chess: false, plans: true, globe: false });
  await flip(/El globo de la clase/, { classics: true, cards: true, chess: false, plans: true, globe: true });
  await go(page, `#/mis-clases/${group.id}?ver=seguimiento`);
  await page.locator('.mcj:not([hidden])').waitFor();
  assert.match(await page.locator('.mcj').innerText(), /Lecciones\s+1 de 12/);
  assert.deepEqual(page.fallos, []);
});
