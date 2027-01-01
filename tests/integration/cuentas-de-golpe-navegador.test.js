// «Crear cuentas» en un portátil (1366×657): de la clase recién hecha a las tarjetas, con teclado (docs/CONTROL.md §1.5 bis). Nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, TEST_ADULT_PASSWORD } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { ok } from '../solo-kit.js';

test('pegar, repasar, crear e imprimir', OPTS, async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true });
  const { group } = await ok(teacher.client.post('/api/groups', { name: 'Los Cometas', grade: 3 }));
  const page = await abrir(t, srv, teacher, `#/mis-clases/${group.id}`, { height: 657 });
  if (!page) return;
  await page.click('.mcp-start [data-act=crear-cuentas]');
  await page.fill('input[name=contrasena-adultos]', TEST_ADULT_PASSWORD);
  await page.keyboard.press('Enter');

  const area = page.locator('.adultos-nuevas__lista');
  await area.fill('Lucía\nHugo Sanz\nPuta\nNora\nÍñigo');
  assert.equal(await page.locator('[data-act=clase-nuevas]').inputValue(), String(group.id), 'la clase ya viene elegida');
  const next = page.locator('[data-act=revisar]');
  const box = await next.boundingBox();
  assert.ok(box.y + box.height <= 657, '«Siguiente» se ve sin bajar');
  await next.click();

  const alias = (i) => page.getByLabel(`Nombre en clase, fila ${i}`, { exact: true }), go = page.locator('[data-act=crear-cuentas]');
  await alias(5).waitFor();
  assert.equal(await page.locator('.adultos-nuevas__avisos .is-mal').count(), 1);
  await go.click();
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_teacher = 0').get().n, 0, 'con algo mal no crea ninguna');
  assert.equal(await alias(3).evaluate((el) => el === document.activeElement), true, 'y lleva a lo que hay que corregir');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Vega');
  await page.keyboard.press('Enter');
  assert.equal(await alias(4).evaluate((el) => el === document.activeElement), true, 'Intro baja a la siguiente');
  await page.click('[data-act=quitar-apellidos]');
  await page.waitForFunction(() => !document.querySelector('.adultos-nuevas__avisos:not([hidden])'));
  assert.equal(await alias(2).inputValue(), 'Hugo');
  const user = page.getByLabel('Usuario, fila 3', { exact: true });
  await user.fill('');
  await user.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.adultos-nuevas__in.is-username')[2].value === 'vega');

  await go.dblclick();
  await page.locator('.adultos-cards__preview .acceso').nth(4).waitFor();
  assert.equal(await page.locator('.adultos-cards__preview .acceso').count(), 5, 'las tarjetas, sin ningún paso más');
  const { members } = await ok(teacher.client.get(`/api/groups/${group.id}`));
  assert.deepEqual(members.map((m) => [m.alias, m.username]), [['Hugo', 'hugo'], ['Íñigo', 'iñigo'], ['Lucía', 'lucia'], ['Nora', 'nora'], ['Vega', 'vega']]);
  const card = await page.locator('.adultos-cards__preview .acceso', { hasText: 'Vega' }).innerText();
  assert.match(card, /vega\s[\s\S]*[a-z]+-[a-z]+-[2-9]{2}/);
  await page.locator('.adultos-cards').getByRole('button', { name: 'Cerrar' }).last().click();
  assert.equal(await page.locator('.adultos-cuenta').count(), 5);
  assert.equal(await page.locator('.adultos-cuenta.is-selected').count(), 5, 'quedan marcadas en la lista de su clase');
  assert.equal(await page.locator('.adultos-cuenta [data-act=ver]').count(), 5, 'y sus contraseñas se pueden ver');
  assert.deepEqual(page.fallos, []);
});

test('se vuelve atrás, se corta la conexión al crearlas y se cierra a mitad: nada se pierde ni se repite', OPTS, async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true });
  const { group } = await ok(teacher.client.post('/api/groups', { name: 'Los Cometas', grade: 3 }));
  const page = await abrir(t, srv, teacher, `#/adultos?seccion=cuentas&clase=${group.id}&crear=1`, { height: 657 });
  if (!page) return;
  await page.fill('input[name=contrasena-adultos]', TEST_ADULT_PASSWORD);
  await page.keyboard.press('Enter');
  const students = () => srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_teacher = 0').get().n;
  const area = page.locator('.adultos-nuevas__lista'), go = page.locator('[data-act=crear-cuentas]'), cards = page.locator('.adultos-cards__preview .acceso');
  const password = (i) => page.getByLabel(`Contraseña, fila ${i}`, { exact: true });

  await area.fill('Lucía\nHugo');
  await page.click('[data-act=revisar]');
  await password(2).fill('mi-clave-33');
  await page.click('[data-act=volver-lista]');
  await area.fill(`${await area.inputValue()}\nVega`);
  await page.click('[data-act=revisar]');
  await password(3).waitFor();
  assert.equal(await password(2).inputValue(), 'mi-clave-33', 'al volver sigue lo que se había cambiado');

  // la petición llega, pero la respuesta no
  await page.route('**/accounts/new', async (route) => { await route.fetch(); await route.abort('connectionreset'); }, { times: 1 });
  await go.click();
  await page.locator('.adultos-nuevas [role=alert]:not([hidden])').waitFor();
  assert.equal(students(), 3);
  await go.click();
  await cards.nth(2).waitFor();
  assert.equal(students(), 3, 'volver a pulsar enseña las que ya estaban');
  await page.locator('.adultos-cards').getByRole('button', { name: 'Cerrar' }).last().click();

  // se cierra la ventana mientras se crean
  await page.click('[data-act=crear-de-golpe]');
  await area.fill('Leo\nNora');
  await page.click('[data-act=revisar]');
  let arrived, release;
  const sent = new Promise((resolve) => { arrived = resolve; }), held = new Promise((resolve) => { release = resolve; });
  await page.route('**/accounts/new', async (route) => { arrived(); await held; await route.continue(); }, { times: 1 });
  await go.click();
  await sent;
  await page.locator('.adultos-nuevas').getByRole('button', { name: 'Cerrar' }).click();
  release();
  await cards.nth(1).waitFor();
  assert.equal(await cards.count(), 2, 'se crean igual y salen sus tarjetas');
  assert.equal(students(), 5);
  assert.deepEqual(page.fallos, []);
});

test('en papel, ninguna tarjeta sale cortada aunque la dirección ocupe dos líneas', OPTS, async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true });
  const page = await abrir(t, srv, teacher, '#/inicio', { width: 703, height: 1032 });      // A4 con 12 mm de margen
  if (!page) return;
  await page.addStyleTag({ url: '/css/views/adultos.css' });
  await page.emulateMedia({ media: 'print' });
  const cut = await page.evaluate(() => {
    const row = (label, value, kind = '') => `<div class="acceso__row"><span class="acceso__lbl">${label}</span><b class="acceso__val ${kind}">${value}</b></div>`;
    const card = `<article class="acceso"><div class="acceso__head"><span>MultiGalaxia</span><b>Maximiliano Alejandro</b></div>${row('Entra en', 'multigalaxia-del-colegio-nuevo.onrender.com', 'acceso__val--web is-long')}${row('Usuario', 'maximilianol')}${row('Contraseña', 'pelota-especial-47', 'acceso__val--pass')}<p class="acceso__foot">Guárdala bien y no se la enseñes a nadie.</p></article>`;
    document.documentElement.classList.add('adultos-printing');
    document.body.insertAdjacentHTML('beforeend', `<div class="adultos-print">${[8, 10].map((n) => `<div class="acceso-page acceso-page--${n}">${card.repeat(n)}</div>`).join('')}</div>`);
    return [...document.querySelectorAll('.acceso')].filter((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth).length;
  });
  assert.equal(cut, 0);
  assert.equal((await page.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type \/Page\b/g).length, 2, 'una hoja de 8 y otra de 10');
});

test('una cuenta creada de golpe entra con su tarjeta y abre Operation Royale y Multiplica Birds desde el mapa', { ...OPTS, timeout: 180_000 }, async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true });
  const { group } = await ok(teacher.client.post('/api/groups', { name: 'Los Cometas', grade: 3 }));
  const headers = await srv.adultHeaders(teacher.client);
  const { accounts } = await ok(teacher.client.post('/api/adults/accounts/new/check', { groupId: group.id, text: 'Vega' }, headers));
  const [{ alias, username, password }] = accounts;
  await ok(teacher.client.post('/api/adults/accounts/new', { groupId: group.id, accounts: [{ alias, username, password }] }, headers));

  const page = await abrir(t, srv, { client: { cookies: new Map() } }, '#/entrar?volver=/juegos', { height: 657, serviceWorkers: 'block' });
  if (!page) return;
  await page.fill('input[name=username]', username);
  await page.fill('input[name=password]', password);
  await page.keyboard.press('Enter');
  for (const [id, frame, started] of [['torres', '.royale__marco', /¡Bienvenido al reino!/], ['birds', '.birds__marco', null]]) {
    for (let n = 0; n < 150 && !await page.locator(frame).count(); n++) {      // por delante, las ventanas del primer día
      await page.locator('#overlay-root button').last().click({ timeout: 200 }).catch(() => {});
      await page.locator(`[data-id=${id}] :is(a, button)`).first().click({ timeout: 300 }).catch(() => {});
    }
    const inside = page.frameLocator(frame);
    if (started) await inside.locator('body', { hasText: started }).waitFor({ timeout: 60_000 });
    else await inside.locator('#splash').waitFor({ state: 'hidden', timeout: 60_000 });
    assert.equal(await page.locator('[role=alert]').count(), 0, id);
    await page.goto(`${srv.url}/?${id}#/juegos`);
  }
  assert.deepEqual(page.fallos, []);
});
