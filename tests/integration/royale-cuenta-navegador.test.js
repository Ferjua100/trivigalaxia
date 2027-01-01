// Operation Royale en línea, en el navegador y a la medida del portátil del cole: qué se lee cuando no se puede entrar, elegir clase, que le saquen con el juego abierto, y la Zona del profesor.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addStudent, newClass } from '../deberes-kit.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { conecta, hasta, servidorEnLinea } from '../royale-linea-kit.js';

const LARGA = { ...OPTS, timeout: 115_000 }, FOTOS = process.env.FOTOS;
/** El juego abierto en la sala en línea. → [página, su marco] */
async function entra(t, srv, quien, { profe = false } = {}) {
  const page = await abrir(t, srv, quien, 'robots.txt', { width: 1366, height: 657, serviceWorkers: 'block' });
  if (!page) return null;
  page.on('console', (m) => { if (m.type() === 'error') page.fallos.push(m.text()); });
  await page.context().addInitScript(() => { window.__royalePruebas = true; });
  await page.goto(`${srv.url}/#/juegos`); await page.waitForSelector('[data-id=torres]');
  for (let n = 0; n < 60 && !await page.locator('.royale__marco').count(); n++) {
    await page.locator('#overlay-root button').last().click({ timeout: 200 }).catch(() => {});
    await page.locator('[data-id=torres] :is(a, button)').first().click({ timeout: 300 }).catch(() => {});
  }
  await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 });
  const marco = page.frames().find((f) => f !== page.mainFrame() && !f.isDetached());
  if (!profe) { await marco.locator('.tuto-skip').first().click(); await marco.locator('.modal').last().locator('button', { hasText: 'Saltar' }).last().click(); await marco.waitForFunction(() => window.__MR.tutorial.isDone()); }
  await marco.waitForFunction(() => !document.querySelector('#boot, #splash, .boot-screen')?.checkVisibility({ opacityProperty: true })); await marco.evaluate(() => window.__MR.router.go('online'));
  return [page, marco];
}
/** Lo que se lee, entero y dentro de la ventana: nada se sale a lo ancho y los botones se alcanzan. */
async function cabe(page, marco, nombre) {
  if (FOTOS) await page.waitForTimeout(700);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/${nombre}.png` });
  const mal = await marco.evaluate(() => [...document.querySelectorAll('#screen button, .mx-screen button, .ol-page button, .ol-page p')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1 || e.scrollWidth > e.clientWidth + 2); }).map((e) => e.textContent.slice(0, 60)));
  assert.deepEqual(mal, [], nombre);
}
const motivo = (marco, cual) => marco.locator(`.ol-acct-class[data-motivo="${cual}"]`).waitFor({ timeout: 20_000 });
const sala = (marco) => marco.locator('.ol-page.is-hub').waitFor({ timeout: 20_000 });
const texto = (marco) => marco.locator('.ol-page').innerText();

test('sin clase, sin permiso, con dos clases, y fuera con el juego abierto: cada cosa se dice y tiene salida', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), ana = await srv.registerUser(), dos = await entra(t, srv, ana); if (!dos) return; const [page, marco] = dos;
  await motivo(marco, 'sin-clase'); assert.match(await texto(marco), /Pide el código a tu profe/); await cabe(page, marco, 'sin-clase');
  // La apuntan a una clase: al probar otra vez, dentro y sin teclear nada
  const A = await newClass(srv, { people: 1 }); await addStudent(srv, A, null, ana);
  await marco.evaluate(() => { window.__MR.router.go('home'); window.__MR.router.go('online'); });
  await sala(marco); await cabe(page, marco, 'sala');
  const visto = await marco.locator('body').innerText(); assert.ok(!visto.includes(srv.services.royaleLinea.aulas.get(A.group.id).codigo), 'el código de dentro no se enseña'); assert.match(visto, /3\.º B/);
  await marco.locator('button.ol-myclass').click(); const ventana = marco.locator('.ol-myclass-modal'); await ventana.waitFor();
  assert.match(await ventana.innerText(), /Te ven como/); assert.equal(await ventana.locator('.ol-change').count(), 0, 'con una clase no hay a cuál cambiar'); await cabe(page, marco, 'mi-clase');
  await ventana.locator('button', { hasText: 'Cerrar' }).first().click();
  // En otra pestaña: aquí se dice, y se puede volver
  const otra = await conecta(srv, ana, { entra: false }); await motivo(marco, 'otro-sitio'); await cabe(page, marco, 'otro-sitio');
  otra.base.cierra(); await marco.locator('button', { hasText: 'Jugar aquí' }).click(); await sala(marco);
  // Un adulto le quita el permiso con la sala abierta
  srv.services.users.setOnlinePermission(ana.id, 'off'); srv.services.online.permissionChanged(ana.id); await motivo(marco, 'permiso'); await cabe(page, marco, 'permiso');
  srv.services.users.setOnlinePermission(ana.id, 'private-only');
  const B = await newClass(srv, { people: 0, name: 'Una clase de nombre larguísimo de 6.º' }); await addStudent(srv, B, null, ana);
  await marco.locator('button', { hasText: 'Probar otra vez' }).click(); await sala(marco); assert.match(await texto(marco), /3\.º B/, 'vuelve a la de la última vez');
  await marco.locator('button.ol-myclass').click(); await marco.locator('.ol-myclass-modal .ol-change').click();
  await motivo(marco, 'elige'); assert.equal(await marco.locator('.ol-elige').count(), 2); await cabe(page, marco, 'elige');
  await marco.locator('.ol-elige', { hasText: 'larguísimo' }).click(); await sala(marco); assert.match(await texto(marco), /Una clase/);
  // Su profe cierra la sala y la abre
  await B.teacher.client.put(`/api/royale/linea/${B.group.id}`, { cerrada: true }); await motivo(marco, 'closed'); await cabe(page, marco, 'cerrada');
  await B.teacher.client.put(`/api/royale/linea/${B.group.id}`, { cerrada: false }); await sala(marco);
  assert.deepEqual(page.fallos, []);
});

test('su profe: mira sin que le vean, juega si quiere, y en su zona ve quién hay, cierra y abre', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 2 }), { id } = A.group, B = await newClass(srv, { people: 0, name: '5.º C', teacher: A.teacher });
  const ana = await conecta(srv, A.students[0]), leo = await conecta(srv, A.students[1]); let ven = []; ana.sesion.watchClassmates((l) => { ven = l.map(({ uid }) => uid); });
  const dos = await entra(t, srv, A.teacher, { profe: true }); if (!dos) return; const [page, marco] = dos;
  await motivo(marco, 'elige'); await marco.locator('.ol-elige', { hasText: '3.º B' }).click(); await sala(marco);
  await marco.locator('.ol-profe[data-mira="true"]').waitFor(); await cabe(page, marco, 'profe-mira');
  await hasta(async () => (await texto(marco)).includes(ana.saludo.apodo), 'que vea a Ana'); const uid = `u${A.teacher.id}`; assert.ok(!ven.includes(uid));
  // Un botón de jugar pregunta antes
  await marco.locator('button', { hasText: 'Buscar rival' }).first().click(); await marco.locator('.modal', { hasText: '¿Jugar con la clase?' }).waitFor(); await cabe(page, marco, 'profe-pregunta');
  await marco.locator('.modal button', { hasText: 'Jugar con la clase' }).click(); await marco.locator('.ol-profe[data-mira="false"]').waitFor(); await hasta(() => ven.includes(uid), 'que ahora le vean');
  await marco.locator('.ol-profe-cambia').click(); await marco.locator('.ol-profe[data-mira="true"]').waitFor(); await hasta(() => !ven.includes(uid), 'que ya no');
  // La Zona del profesor
  await marco.evaluate(() => window.__MR.router.go('teacher')); await marco.locator('.te-tabs [data-tab=online]').click(); await marco.locator('.te-linea-gente .te-online-class').first().waitFor();
  assert.equal(await marco.locator('.te-linea-gente .te-online-class').count(), 2); assert.equal(await marco.locator('.te-linea-clase').count(), 2); await cabe(page, marco, 'zona');
  await marco.locator('.te-linea-cierra').click(); await marco.locator('.te-linea-cierra', { hasText: 'Abrir la sala' }).waitFor(); assert.equal(srv.services.royaleLinea.cuenta.resumen(id).cerrada, true); await cabe(page, marco, 'zona-cerrada');
  await marco.locator('.te-linea-cierra').click(); await marco.locator('.te-linea-cierra', { hasText: 'Cerrar la sala' }).waitFor();
  await marco.locator('.te-linea-liga').click(); await marco.locator('.te-lg-modal').waitFor(); await hasta(async () => !/Cargando/.test(await marco.locator('.te-lg-modal').innerText()), 'la tabla'); await cabe(page, marco, 'zona-liga');
  const tabla = await marco.locator('.te-lg-modal').innerText(); assert.ok(!/Firebase|dispositivo|No se pudo/.test(tabla), tabla); await marco.locator('.te-lg-modal .modal-close, .te-lg-modal [aria-label=Cerrar]').first().click();
  await marco.locator('.te-linea-clase', { hasText: '5.º C' }).click(); await marco.locator('.te-linea-cartel', { hasText: 'no hay nadie' }).waitFor();
  await marco.locator('.te-tabs [data-tab=clans]').click(); await marco.locator('.te-clan-status.ok').waitFor({ timeout: 20_000 }); await cabe(page, marco, 'zona-clanes');
  for (const pestana of ['events', 'ops']) { await marco.locator(`.te-tabs [data-tab=${pestana}]`).click(); await cabe(page, marco, `zona-${pestana}`); }
  assert.deepEqual(page.fallos, []); assert.ok(leo.uid);
});

test('su profe le saca de la clase en plena batalla: a él se le dice, y el otro gana', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 2 }), [ana, leo] = A.students, dos = [await entra(t, srv, ana), await entra(t, srv, leo)]; if (dos.includes(null)) return;
  const [[pagina, deAna], [, deLeo]] = dos; await Promise.all([sala(deAna), sala(deLeo)]);
  await Promise.all([deAna, deLeo].map((marco) => marco.locator('button', { hasText: 'Buscar rival' }).first().click()));
  await Promise.all([deAna, deLeo].map((marco) => marco.waitForFunction(() => window.__MR_BATTLE?.engine.state.tick > 90, null, { timeout: 60_000 })));
  const r = await A.teacher.client.delete(`/api/groups/${A.group.id}/members/${ana.id}`); assert.ok(r.status < 300);
  await motivo(deAna, 'sin-clase'); await cabe(pagina, deAna, 'expulsada');
  await deLeo.waitForFunction(() => /victoria|has ganado|ganas/i.test(document.body.innerText), null, { timeout: 60_000 }); if (FOTOS) await dos[1][0].screenshot({ path: `${FOTOS}/gana.png` });
  assert.deepEqual(dos.map(([page]) => page.fallos), [[], []]);
});
