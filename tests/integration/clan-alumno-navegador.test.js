// Las pantallas del alumno de Mi clan en un navegador de verdad (docs/CLAN.md §18): portada, misiones, gente, votar y subir de nivel. El chat, en clan-chat-navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ok, setup } from '../clan-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const SIZES = [[1366, 657], [1366, 600], [1280, 585], [1536, 730], [390, 844], [820, 1180]];
/** Lo que no se ve entero sin bajar, de lo que se puede pulsar. Los temas del chat van en fila y las frases tienen su propia lista. */
const hidden = (page) => page.evaluate(() => [...document.querySelectorAll('.clan button, .clan a')].filter((b) => b.offsetParent && !b.closest('.clan-temas, .clan-frases, .clan-chat__lista')).map((b) => [b.textContent.trim() || b.ariaLabel, b.getBoundingClientRect()]).filter(([, r]) => r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1 || r.top < -1).map(([name]) => name));
const click = (page, act) => page.locator(`.clan [data-act="${act}"]`).click({ delay: 10 });

test('la portada cabe entera en los portátiles, con votación abierta y todo, y no se sale de ancho en ningún sitio', OPTS, async (t) => {
  const { srv, profe, clase, kids: [ana] } = await setup(t, { n: 6 });
  await ok(profe.client.post(`/api/groups/${clase.id}/clan/open`, { minutes: null }));
  await ok(profe.client.post(`/api/groups/${clase.id}/clan/vote`, { open: 'hand' }));
  const page = await abrir(t, srv, ana, '#/clan');
  if (!page) return;
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const path of ['', '/misiones', '/gente', '/voto', '/chat']) {
      await page.goto(`${srv.url}/#/clan${path}`);
      await page.locator({ '': '.clan-sede', '/misiones': '.clan-mision', '/gente': '.clan-gente li', '/voto': '.clan-lote button', '/chat': '.clan-pie' }[path]).first().waitFor();
      await page.waitForTimeout(150);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} ${width}x${height} se sale de ancho`);
      if (width >= 1024) assert.deepEqual(await hidden(page), [], `${path} ${width}x${height}`);
      if (width >= 1024 && path !== '/gente') assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), `${path} ${width}x${height}: hay que bajar`);
    }
  }
  assert.deepEqual(page.fallos, []);
});

test('votar: tres escudos y tres nombres, con el teclado; se guarda, se recuerda y se puede cambiar', OPTS, async (t) => {
  const { srv, profe, clase, kids: [ana] } = await setup(t, { n: 2 });
  await ok(profe.client.post(`/api/groups/${clase.id}/clan/vote`, { open: 'hand' }));
  const page = await abrir(t, srv, ana, '#/clan', { width: 1366, height: 657 });
  if (!page) return;
  await click(page, 'votar');
  const cards = page.locator('.clan-lote [data-elegir]');
  await cards.first().waitFor();
  for (const i of [0, 4, 9]) { await cards.nth(i).focus(); await page.keyboard.press('Space'); }
  assert.equal(await page.locator('.clan-lote .es-este').count(), 3);
  await cards.nth(5).click({ delay: 10 });
  assert.equal(await page.locator('.clan-lote .es-este').count(), 3, 'la cuarta no entra');
  await click(page, 'siguiente');
  const names = page.locator('.clan-nombres [data-elegir]');
  for (const i of [1, 2, 3]) await names.nth(i).click({ delay: 10 });
  await click(page, 'votar');
  await page.locator('.clan-votar__fin').waitFor();
  const { mine } = (await ok(ana.client.get(`/api/clan/${clase.id}/vote`)));
  assert.equal(mine.shields.length, 3); assert.equal(mine.names.length, 3);
  await click(page, 'cambiar');
  await page.locator('.clan-lote .es-este').first().waitFor();
  assert.equal(await page.locator('.clan-lote .es-este').count(), 3);
  assert.deepEqual(page.fallos, []);
});

test('recoger lo de una misión y ver UNA vez que el clan ha subido de nivel', OPTS, async (t) => {
  const { srv, clase, kids: [ana] } = await setup(t, { n: 2 });
  const { lastInsertRowid: id } = srv.db.prepare("INSERT INTO clan_missions (group_id, slot, mission, goal, progress, share, started_day, done_at) VALUES (?, 'big', 'triatlon', '{\"trivial\":1}', '{\"trivial\":1}', '{\"trivial\":1}', '2027-01-01', ?)").run(clase.id, srv.ctx.now());
  srv.db.prepare("INSERT INTO clan_rewards (mission_id, user_id, week, coins) VALUES (?, ?, '2026-12-28', 40)").run(id, ana.id);
  srv.db.prepare('UPDATE clans SET step = 7 WHERE group_id = ?').run(clase.id);
  const coins = () => srv.db.prepare('SELECT coins FROM users WHERE id = ?').pluck().get(ana.id), before = coins();
  const page = await abrir(t, srv, ana, '#/clan', { width: 1366, height: 657 });
  if (!page) return;
  await page.locator('.modal--clan button', { hasText: '¡Genial!' }).click({ delay: 10 });
  await page.locator('.modal--clan').waitFor({ state: 'detached' });
  await click(page, 'recoger');
  await page.locator('.rewards').waitFor();
  for (let n = 0; n < 40 && await page.locator('.rewards').count(); n++) { await page.keyboard.press('Enter'); await page.waitForTimeout(200); }
  await page.locator('[data-act="recoger"]').waitFor({ state: 'detached' });
  assert.equal(coins(), before + 40);
  await page.reload(); await page.locator('.clan-sede').waitFor(); await page.waitForTimeout(400);
  assert.equal(await page.locator('.modal--clan').count(), 0, 'la fiesta no se repite');
  assert.equal(await page.locator('.clan').getByText(/conectad|quién aporta|ranking/i).count(), 0);
  assert.deepEqual(page.fallos, []);
});

test('con la portada abierta salen solos la votación y el nombre nuevo, sin perder lo que se escribe; y cada subida de nivel tiene su fiesta, al entrar', OPTS, async (t) => {
  const { srv, profe, clase, kids: [ana] } = await setup(t, { n: 2 }), desk = `/api/groups/${clase.id}/clan`;
  await ok(profe.client.patch(desk, { textMode: 'own' })); await ok(profe.client.post(`${desk}/open`, { minutes: null }));
  const page = await abrir(t, srv, ana, '#/clan', { width: 1366, height: 657 });
  if (!page) return;
  await page.locator('.clan-escribir input').fill('hola a tod');      // cada aviso, como mucho uno cada diez segundos
  await ok(profe.client.post(`${desk}/vote`, { open: 'five' }));
  await page.locator('.clan-tira', { hasText: /Vota hasta las? \d+:\d\d\./ }).locator('[data-act="votar"]').waitFor({ timeout: 15_000 });
  await ok(profe.client.post(`${desk}/vote`, { close: true }));
  await page.locator('.clan-tira', { hasText: 'La votación ha terminado' }).waitFor({ timeout: 15_000 });
  await ok(profe.client.patch(desk, { name: 'zorro-estelar' }));
  await page.locator('.clan-izq h1', { hasText: 'Zorro Estelar' }).waitFor({ timeout: 15_000 });
  assert.equal(await page.locator('.clan-escribir input').inputValue(), 'hola a tod');
  const party = page.locator('.modal--clan');
  for (const step of [7, 9]) {
    srv.db.prepare('UPDATE clans SET step = ? WHERE group_id = ?').run(step, clase.id);
    await page.evaluate(() => { location.hash = '#/perfil'; }); await page.locator('.clan').waitFor({ state: 'detached' });
    await page.evaluate(() => { location.hash = '#/clan'; }); await party.waitFor({ timeout: 5000 }); await page.waitForTimeout(700);
    assert.equal(await party.count(), 1, `paso ${step}: se abre y se queda`);
    await party.getByRole('button', { name: '¡Genial!' }).click({ delay: 10 }); await party.waitFor({ state: 'detached' });
  }
  assert.deepEqual(page.fallos, []);
});
