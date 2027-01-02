// La pestaña «Clan» del profe en un navegador de verdad (docs/CLAN.md §14): preparar, abrir a las 23:00, leer, borrar, silenciar, las quejas y el aviso de Inicio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chatSetup, got, HI, ok, refused, say, spainMs } from '../clan-chat-kit.js';
import { setup } from '../clan-kit.js';
import { NAMES as NAMES_OF_CLAN, SHIELDS } from '../../shared/clan.js';
import { abrir, OPTS } from '../navegador-kit.js';

const PORTATIL = { width: 1366, height: 657 }, NIGHT = '2027-01-11 23:00';
const NAMES = ['Lucía R.', 'Hugo M.', 'Noa P.', 'Leo S.', 'Marina T.'];
const act = (page, name) => page.locator(`[data-act="${name}"]:visible`);
const foto = async (page, name, opts) => { if (process.env.CAPTURAS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.CAPTURAS}/${name}.jpg`, type: 'jpeg', quality: 88, ...opts }); } };
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const alias = async (profe, clase, kids) => { for (const [i, kid] of kids.entries()) await ok(profe.client.patch(`/api/groups/${clase.id}/members/${kid.id}`, { alias: NAMES[i] })); };

test('prepara el clan: nadie entra sin que el profe lo haya mirado, y nace con el horario de fábrica', OPTS, async (t) => {
  const { srv, profe, clase, kids } = await setup(t, { n: 4, clan: false });
  await alias(profe, clase, kids);
  const page = await abrir(t, srv, profe, `#/mis-clases/${clase.id}?ver=clan`, PORTATIL);
  if (!page) return;
  await act(page, 'clan-crear').waitFor(); await foto(page, 'profe-preparar');
  await act(page, 'clan-crear').click({ delay: 10 });
  await act(page, 'conocidos').waitFor();
  await page.locator('.visto__marca', { hasText: 'Leo S.' }).click();
  await foto(page, 'profe-conocidos');
  await act(page, 'conocidos').click();
  await act(page, 'chat-horario').waitFor();
  const view = await ok(profe.client.get(`/api/groups/${clase.id}/clan`));
  assert.equal(view.on, true); assert.deepEqual([view.chat.textMode, view.chat.hours.kind], ['phrases', 'slots']);
  const { students } = await ok(profe.client.get(`/api/groups/${clase.id}/clan/students`));
  assert.deepEqual(students.filter((s) => s.waiting).map((s) => s.userId), [kids[3].id], 'quien no lleva la marca se queda fuera');
  assert.deepEqual(page.fallos, []);
});

test('a las 23:00: abre, lee, borra y silencia, y al alumno le llega', OPTS, async (t) => {
  const { srv, profe, clase, kids: [lucia, hugo, noa], ws: [wl, wh, wn], url } = await chatSetup(t, { at: NIGHT, n: 3, own: true, teacher: false });
  await alias(profe, clase, [lucia, hugo, noa]);
  const page = await abrir(t, srv, profe, `#/mis-clases/${clase.id}?ver=clan`, PORTATIL);
  if (!page) return;
  assert.equal((await refused(wl, clase, 'phrase', HI)).code, 'clan_closed');
  await act(page, 'chat-abrir').click({ delay: 10 });
  await foto(page, 'profe-abrir');
  await act(page, 'abrir-60').click({ delay: 10 });
  const state = await wl.waitFor('clan_state', { where: (m) => m.open === true || m.state?.open === true });
  assert.ok(state, 'a Lucía se le abre');
  await page.locator('.clp-estado h2', { hasText: 'abierto' }).waitFor();
  assert.match(await page.locator('.clp-estado').innerText(), /0:00/);

  await act(page, 'clan-leer').click({ delay: 10 });
  await act(page, 'enviar').waitFor();
  const { id } = await say(wl, clase, 'own', 'Mañana traigo el balón al recreo');      // y sale solo, sin recargar
  const row = page.locator(`[data-mensaje="${id}"]`);
  await row.waitFor();
  assert.match(await row.innerText(), /Lucía R\.[\s\S]*balón/);
  await refused(wh, clase, 'own', 'eres tonto');
  await page.locator('.clp-escribe input').fill('¡Qué bien! Nos vemos mañana.'); await page.keyboard.press('Enter');
  await page.locator('.clp-m.profe').waitFor();
  for (let n = 0; n < 40 && !(await got(wn, 'clan_msg')).some((m) => (m.m ?? m.message ?? m).kind === 'teacher'); n++) await page.waitForTimeout(50);
  assert.equal((await got(wn, 'clan_msg')).filter((m) => (m.m ?? m.message ?? m).kind === 'teacher').length, 1, 'lo del profe les llega');
  await page.locator('.clp-m.parado', { hasText: 'No se envió: palabrota' }).waitFor();      // lo parado, solo él

  await row.locator('[data-act="quitar"]').click({ delay: 10 });
  const gone = await wn.waitFor('clan_gone', { where: (m) => m.id === id || m.ids?.includes(id) });
  assert.ok(gone, 'a Noa se le quita de la pantalla');
  await page.locator(`.clp-m.quitado[data-mensaje="${id}"]`).waitFor();
  assert.ok(!(await ok(noa.client.get(url))).messages.some((m) => m.id === id));
  await foto(page, 'leer-noche');

  srv.advanceTime(10_000);
  const { id: second } = await say(wl, clase, 'phrase', { id: 'animo.mucho-animo' });
  await page.locator(`[data-mensaje="${second}"] [data-act="silenciar"]`).click({ delay: 10 });
  await foto(page, 'profe-silenciar');
  await act(page, 'silenciar-tomorrow').click({ delay: 10 });
  await page.locator('.modal').waitFor({ state: 'detached' });
  srv.advanceTime(60_000);
  const no = await refused(wl, clase, 'phrase', HI);
  assert.equal(no.code, 'clan_muted'); assert.ok(no.details.mutedUntil);

  await page.keyboard.press('Escape');                                     // vuelve a «Clan», no sale de la clase
  await act(page, 'clan-gente').click({ delay: 10 });
  const mine = page.locator(`[data-alumno="${lucia.id}"]`);
  await mine.getByRole('radio', { name: 'Nada', checked: true }).waitFor();
  await foto(page, 'profe-gente');
  await page.locator(`[data-alumno="${hugo.id}"]`).getByRole('radio', { name: 'Solo frases' }).click();
  for (let n = 0; n < 40 && (await ok(profe.client.get(`/api/groups/${clase.id}/clan/students`))).students.find((s) => s.userId === hugo.id).own; n++) await page.waitForTimeout(50);
  assert.equal((await ok(profe.client.get(`/api/groups/${clase.id}/clan/students`))).students.find((s) => s.userId === hugo.id).own, false);
  await mine.getByRole('radio', { name: 'Todo' }).click();
  await mine.getByRole('radio', { name: 'Todo', checked: true }).waitFor();
  srv.advanceTime(60_000);
  await say(wl, clase, 'phrase', { id: 'animo.tu-puedes' });

  await act(page, 'volver').click({ delay: 10 });
  await act(page, 'chat-cerrar').click({ delay: 10 });
  await page.locator('.clp-estado h2', { hasText: 'cerrado' }).waitFor();
  srv.advanceTime(60_000);
  assert.equal((await refused(wl, clase, 'phrase', { id: 'animo.enhorabuena' })).code, 'clan_closed');
  await page.getByRole('button', { name: 'Que no se abra' }).click();
  await page.locator('.clp-estado', { hasText: 'Hasta que tú lo abras' }).waitFor();
  assert.deepEqual(page.fallos, []);
});

test('el horario: se guarda al tocar, vale cualquier hora y solo avisa si es de noche', OPTS, async (t) => {
  const { srv, profe, clase } = await chatSetup(t, { n: 1, teacher: false });
  const page = await abrir(t, srv, profe, `#/mis-clases/${clase.id}?ver=clan`, PORTATIL);
  if (!page) return;
  const hours = async () => (await ok(profe.client.get(`/api/groups/${clase.id}/clan`))).chat.hours, until = async (fn) => { for (let n = 0; n < 60; n++) { if (fn(await hours())) return; await page.waitForTimeout(50); } assert.fail(JSON.stringify(await hours())); };
  await act(page, 'chat-horario').click({ delay: 10 });
  const plan = (id) => page.locator(`[data-plan="${id}"]`), night = page.locator('.modal', { hasText: 'puede que no mires hasta el día siguiente' });
  assert.equal(await plan('tardes').getAttribute('aria-checked'), 'true'); assert.equal(await night.count(), 0);
  await plan('siempre').click(); await until((x) => x.kind === 'always'); await night.waitFor();
  await plan('mano').click(); await until((x) => x.kind === 'manual'); assert.equal(await night.count(), 0);
  await plan('mio').focus(); await page.keyboard.press('Enter');
  await page.locator('[data-k="from-0"]').selectOption('21:30'); await page.locator('[data-k="to-0"]').selectOption('01:00');
  await until((x) => x.slots[0]?.from === '21:30' && x.slots[0]?.to === '01:00');
  await page.locator('.clp-rato', { hasText: 'del día siguiente' }).waitFor(); await night.waitFor();
  await page.locator('[data-k="dia-0-5"]').click(); await until((x) => x.slots[0].days.includes(6));
  await page.getByRole('switch', { name: /vacaciones/ }).click(); await until((x) => x.holidays === true);
  await foto(page, 'horario-mio');
  await act(page, 'otro-rato').click(); await until((x) => x.slots.length === 2);
  await act(page, 'horario-listo').click();
  await page.locator('.clp-estado', { hasText: '21:30' }).waitFor();
  assert.deepEqual(page.fallos, []);
});

test('lo que hay que mirar: ayuda, amenaza, queja y «Échale un ojo», con su aviso en Inicio; y cabe en todas las pantallas', OPTS, async (t) => {
  const { srv, profe, clase, kids, ws, url } = await chatSetup(t, { n: 5, own: true, teacher: false });
  await alias(profe, clase, kids);
  const [lucia, , noa] = kids, step = () => srv.advanceTime(70_000);
  await say(ws[0], clase, 'phrase', HI); step();
  const { id } = await say(ws[1], clase, 'own', 'Contigo no jugamos hoy'); step();
  await ok(noa.client.post(`${url}/report`, { id }));
  await ok(lucia.client.post(`${url}/help`)); step();
  await refused(ws[3], clase, 'own', 'te voy a pegar en el recreo'); step();
  const page = await abrir(t, srv, profe, '#/inicio', { ...PORTATIL, deviceScaleFactor: 1 });
  if (!page) return;
  await act(page, 'clan-mirar').waitFor({ timeout: 15_000 });
  const line = await page.locator('.inicio-profe').innerText();
  assert.match(line, /Hay 3 cosas que mirar en el clan de 3\.º B/); assert.ok(!/Lucía|Hugo|Noa|Leo/.test(line), 'sin nombres: puede estar en la pizarra');
  await foto(page, 'profe-inicio');
  await page.goto(`${srv.url}/#/mis-clases`); await act(page, 'chat-cerrar').waitFor(); await foto(page, 'profe-lista');
  await page.goto(`${srv.url}/#/inicio`); await act(page, 'clan-mirar').click({ delay: 10 });
  await page.locator('[data-asunto]').first().waitFor();
  assert.deepEqual(await page.locator('[data-asunto]').evaluateAll((list) => list.map((x) => x.dataset.asunto)), ['help', 'threat', 'report']);
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [1536, 730], [820, 1180], [390, 844]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(150);
    assert.ok(await wide(page) <= 0, `${width}x${height}: no se sale por los lados`);
    await foto(page, `avisos-${width}x${height}`, { fullPage: width < 1000 });
  }
  await page.setViewportSize(PORTATIL);
  await page.locator('[data-asunto="report"] [data-act="quitar"]').click({ delay: 10 });
  await page.locator('[data-asunto="report"]').waitFor({ state: 'detached' });
  for (const kind of ['threat', 'help']) { await page.locator(`[data-asunto="${kind}"] [data-act="visto"]`).click({ delay: 10 }); await page.locator(`[data-asunto="${kind}"]`).waitFor({ state: 'detached' }); }
  await page.locator('.clp-ok').waitFor();
  await page.goto(`${srv.url}/#/inicio`); await page.waitForSelector('.inicio-manda');
  assert.equal(await act(page, 'clan-mirar').count(), 0);
  assert.deepEqual(page.fallos, []);
});

test('escudo y nombre: vota la clase y el profe da el visto bueno', OPTS, async (t) => {
  const { srv, profe, clase, kids } = await chatSetup(t, { n: 4, teacher: false });
  const page = await abrir(t, srv, profe, `#/mis-clases/${clase.id}?ver=clan`, PORTATIL);
  if (!page) return;
  await act(page, 'clan-ajustes').click({ delay: 10 }); await act(page, 'votar').click({ delay: 10 }); await act(page, 'votar-tomorrow').click({ delay: 10 });
  await act(page, 'voto-cerrar').waitFor();
  const shield = SHIELDS[1].id, name = NAMES_OF_CLAN[2].id;
  for (const kid of kids) await ok(kid.client.post(`/api/clan/${clase.id}/vote`, { shields: [shield], names: [name] }));
  await act(page, 'voto-cerrar').click({ delay: 10 });
  await act(page, 'voto-bueno').waitFor(); await foto(page, 'profe-voto');
  await act(page, 'voto-bueno').click({ delay: 10 }); await foto(page, 'profe-elegir'); await act(page, 'poner').click({ delay: 10 });
  await act(page, 'votar').waitFor();
  const { clan } = await ok(profe.client.get(`/api/groups/${clase.id}/clan`));
  assert.deepEqual([clan.shield, clan.named], [shield, true]);
  await act(page, 'elegir').click({ delay: 10 }); await foto(page, 'profe-escudos');
  assert.deepEqual(page.fallos, []);
});

test('la votación que se cierra sola se ve en la pestaña, sin recargar, y lleva a dar el visto bueno', OPTS, async (t) => {
  const { srv, profe, clase, kids } = await setup(t, { n: 4 }), desk = `/api/groups/${clase.id}/clan`;
  await ok(profe.client.post(`${desk}/vote`, { open: 'five' }));
  for (const kid of kids) await ok(kid.client.post(`/api/clan/${clase.id}/vote`, { shields: [SHIELDS[1].id], names: [NAMES_OF_CLAN[2].id] }));
  srv.db.prepare('UPDATE clans SET vote_until = ? WHERE group_id = ?').run(srv.ctx.now() + 6000, clase.id);
  const page = await abrir(t, srv, profe, `#/mis-clases/${clase.id}?ver=clan`, PORTATIL);
  if (!page) return;
  await act(page, 'clan-ajustes').waitFor();
  await act(page, 'clan-votado').waitFor({ timeout: 12_000 }); await foto(page, 'profe-votado');
  await act(page, 'clan-votado').click({ delay: 10 });
  await act(page, 'voto-bueno').waitFor();
  assert.deepEqual(page.fallos, []);
});

test('tras una semana sin mirar, una línea en Inicio con el nombre de la clase', OPTS, async (t) => {
  const { srv, profe, clase, ws } = await chatSetup(t, { n: 1, teacher: false });
  await say(ws[0], clase, 'phrase', HI);
  srv.setNow(spainMs('2027-01-22 18:00'));
  const page = await abrir(t, srv, profe, '#/inicio', PORTATIL);
  if (!page) return;
  await act(page, 'clan-mirar').waitFor({ timeout: 15_000 });
  assert.match(await page.locator('.inicio-profe').innerText(), /Hace días que no miras el chat de 3\.º B/);
  assert.deepEqual(page.fallos, []);
});

test('desde la lista de clases se abre y se cierra; «Échale un ojo», frases hechas, fijar y borrar del todo', OPTS, async (t) => {
  const { srv, profe, clase, kids, ws } = await chatSetup(t, { n: 4, own: true, teacher: false, at: NIGHT });
  await alias(profe, clase, kids);
  const page = await abrir(t, srv, profe, '#/mis-clases', PORTATIL), desk = `/api/groups/${clase.id}/clan`;
  if (!page) return;
  await act(page, 'chat-abrir').click({ delay: 10 }); await act(page, 'abrir-mano').click({ delay: 10 });
  await act(page, 'chat-cerrar').waitFor();
  assert.equal((await ok(profe.client.get(desk))).chat.state.open, true);
  const { id } = await say(ws[0], clase, 'own', 'Contigo no jugamos hoy');
  srv.db.prepare('UPDATE clan_messages SET look = 1 WHERE id = ?').run(id);
  const report = (kid, what) => ok(kid.client.post(`/api/clan/${clase.id}/chat/report`, { id: what }));
  await report(kids[1], id); await report(kids[2], id);                    // con dos quejas se esconde: la tercera es de otro mensaje
  srv.advanceTime(60_000);
  await report(kids[3], (await say(ws[0], clase, 'own', 'Pues jugamos sin ti')).id);
  await page.goto(`${srv.url}/#/mis-clases/${clase.id}?ver=clan`);
  await page.locator('[data-asunto="quits"]').waitFor();
  assert.match(await page.locator('[data-asunto="quits"]').innerText(), /Lucía R\.[\s\S]*Puede que haya hecho daño/);
  await page.locator('[data-asunto="quits"] [data-act="visto"]').click({ delay: 10 }); await page.locator('[data-asunto="quits"]').waitFor({ state: 'detached' });
  for (let left = await page.locator('[data-asunto="report"]').count(); left > 0; left--) {
    await page.locator('[data-asunto="report"] [data-act="dejar"]').first().click({ delay: 10 });
    for (let n = 0; n < 60 && await page.locator('[data-asunto="report"]').count() === left; n++) await page.waitForTimeout(50);
  }
  srv.advanceTime(60_000);
  const { id: other } = await say(ws[1], clase, 'own', 'Hola a todo el mundo');
  srv.db.prepare('UPDATE clan_messages SET look = 1 WHERE id = ?').run(other);
  await page.reload(); await act(page, 'todo-bien').click({ delay: 10 }); await act(page, 'todo-bien').waitFor({ state: 'detached' });
  await act(page, 'clan-leer').click({ delay: 10 }); await act(page, 'frases').waitFor();
  await page.getByRole('switch', { name: /Fijarlo/ }).click(); await act(page, 'frases').click({ delay: 10 });
  await page.getByRole('button', { name: '¡Muy bien, clan!' }).click({ delay: 10 });
  await page.locator('.clp-m.profe', { hasText: 'Fijado hasta mañana' }).waitFor();
  const row = page.locator(`[data-mensaje="${other}"]`);
  await row.locator('[data-act="quitar"]').click({ delay: 10 }); await row.locator('[data-act="borrar-todo"]').click({ delay: 10 });
  await page.getByRole('button', { name: 'Borrarlo' }).click({ delay: 10 }); await row.waitFor({ state: 'detached' });
  assert.deepEqual(page.fallos, []);
});
