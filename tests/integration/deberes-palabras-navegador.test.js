// Crucigramas con tus palabras en un navegador de verdad (docs/DEBERES.md §4.4 y §13.7): se pega la lista, se arreglan los avisos, se manda, se hace en
// un móvil con el teclado y sin gastar nada, y se abre en la pizarra. Lo que contesta el servidor está en deberes-palabras.test.js.
// Pide Playwright, como guias-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { newClass } from '../deberes-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const LIST = 'Meseta: llanura elevada\nvalle: terreno bajo entre montañas\n1. la isla = tierra rodeada de agua\ncabo - punta de tierra que entra en el mar\nafluente: el afluente da a otro río';
async function setup(t) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  return { srv, klass: await newClass(srv, { people: 1 }) };
}
const paste = (page, text) => page.evaluate((words) => { const data = new DataTransfer(); data.setData('text/plain', words); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); }, text);
const text = (page, css) => page.locator(css).innerText();
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 20_000 });
const readyTo = (page, act) => page.locator(`[data-act=${act}]:not([disabled])`).waitFor({ timeout: 20_000 });

test('se pega, se arregla, se guarda solo y se manda; el alumno lo hace y se abre en la pizarra', OPTS, async (t) => {
  const { srv, klass } = await setup(t), url = `#/mis-clases/${klass.group.id}/deberes/nuevo`, page = await abrir(t, srv, klass.teacher, url); if (!page) return;
  await page.locator('[data-act=crucigrama]').click();
  await page.getByRole('radio', { name: 'Tus palabras' }).click();
  await page.locator('.mnd-palabra__p').first().focus();
  await paste(page, LIST);
  await until(page, () => document.querySelectorAll('.mnd-palabra').length === 6);
  assert.deepEqual(await page.locator('.mnd-palabra__p').evaluateAll((all) => all.map((one) => one.value)), ['MESETA', 'VALLE', 'ISLA', 'CABO', 'AFLUENTE', '']);
  assert.equal(await text(page, '[data-fila="4"] .mnd-palabra__mal'), 'La pista dice la palabra.');
  assert.match(await text(page, '[data-act=listo]'), /Mira la fila 5/);
  // a medias también se guarda: se vuelve y sigue ahí, sin poder mandarse
  await page.keyboard.press('Escape');
  assert.match(await text(page, '.mnd-tarea__det'), /Le falta algo/);
  assert.match(await text(page, '[data-act=mandar]'), /Al crucigrama le falta algo/);
  await until(page, () => performance.getEntriesByType('resource').some((one) => /\/assignments\/plans$/.test(one.name)));
  assert.equal(JSON.parse(srv.db.prepare("SELECT recipe FROM assignment_plans WHERE kind = 'draft'").get().recipe).tasks[0].words.length, 5);
  await page.locator('.mnd-tarea__det').click();
  await page.locator('.mnd-palabra__t').nth(4).fill('río que da a otro');
  await readyTo(page, 'listo');
  assert.equal(await page.locator('.mnd-palabra__mal:not(:empty)').count(), 0);
  assert.equal(await page.locator('.mnd-cruci__tab .cru-fila').count(), 5, 'se ve montado');
  assert.match(await text(page, '.mnd-secreta__va b'), /^[A-ZÁÉÍÓÚÜÑ ]+$/, 'y el juego ha puesto una palabra secreta');
  // la suya, si no sale, dice qué letra falta
  await page.getByRole('radio', { name: 'La mía' }).click();
  await page.locator('[data-k=secreta]').fill('koala');
  await until(page, () => /Falta la K/.test(document.querySelector('.mnd-secreta__mal:not([hidden])')?.textContent ?? ''));
  assert.equal(await page.locator('[data-act=listo][disabled]').count(), 1);
  await page.locator('[data-k=secreta]').fill('salta');
  await readyTo(page, 'listo');
  await page.locator('[data-act=listo]').click();
  assert.match(await text(page, '.mnd-tarea__det'), /MESETA, VALLE y 3 más/);
  await readyTo(page, 'mandar');
  await page.locator('[data-act=mandar]').click();
  await until(page, (hash) => location.hash === hash, `#/mis-clases/${klass.group.id}`);
  const { id } = srv.db.prepare('SELECT id FROM assignments').get(), task = srv.db.prepare('SELECT id, content FROM assignment_tasks').get();
  assert.equal(JSON.parse(task.content).boards.easy.s, 'SALTA');
  srv.db.prepare('UPDATE assignments SET visible_at = 0').run();

  // el alumno, en un móvil pequeño y con teclado
  const phone = await abrir(t, srv, klass.students[0], `#/crucigramas/jugar/h-${task.id}?deberes=${id}`, { width: 360, height: 640, hasTouch: true });
  await phone.locator('.cru-pista__texto').first().waitFor({ timeout: 20_000 });
  assert.deepEqual(await phone.locator('.dbr-ayuda').evaluateAll((all) => all.map((one) => !one.hidden)), [false, true, false], 'ni «Otra pista», que no la hay, ni la palabra aún');
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 360);
  const answers = { 'llanura elevada': 'meseta', 'terreno bajo entre montañas': 'valle', 'tierra rodeada de agua': 'isla', 'punta de tierra que entra en el mar': 'cabo', 'río que da a otro': 'afluente' };
  for (let n = 0; n < 5; n += 1) {
    const clue = (await phone.locator('.cru-pista__texto').first().innerText()).toLowerCase();
    await phone.keyboard.type(answers[clue]);
    await until(phone, (done) => document.querySelectorAll('.cru-fila.es-hecha').length === done || location.hash.includes('fin=1'), n + 1);
    if (n < 4) await until(phone, (old) => { const now = document.querySelector('.cru-pista__texto').textContent.toLowerCase(); return now !== old && !document.querySelector('.cru-pista.es-hecha'); }, clue);
  }
  await until(phone, () => location.hash.includes('fin=1'));
  assert.equal(srv.db.prepare('SELECT COUNT(*) n FROM assignment_work WHERE result IS NOT NULL').get().n, 1);

  // y en la pizarra, desde los resultados
  await page.evaluate(([group, one]) => { location.hash = `#/mis-clases/${group}/deberes/n/${one}`; }, [klass.group.id, id]);
  await page.locator('[data-act=parada]').first().click();
  assert.match(await text(page, '.dp-palabras'), /MESETA/i);
  await page.locator('.dp-det [data-act=crucigrama-pizarra]').click();
  await page.locator('.pzc .cru-tablero').waitFor();
  assert.deepEqual([page.fallos, phone.fallos], [[], []]);
});

test('en clase: uno guardado se hace juntos, sin guardar nada, y Escape vuelve a la clase', OPTS, async (t) => {
  const { srv, klass } = await setup(t), client = klass.teacher.client;
  const words = [['sol', 'da luz'], ['mar', 'agua salada'], ['pez', 'nada'], ['luna', 'sale de noche']].map(([word, clue]) => ({ word, clue }));
  assert.equal((await client.post('/api/assignments/words', { kind: 'crossword', words, secret: '', auto: false, map: 'barrio', seed: 1 })).status < 300, true);
  const page = await abrir(t, srv, klass.teacher, `#/mis-clases/${klass.group.id}`); if (!page) return;
  await page.locator('[data-act=crucigrama-clase]').click();
  await page.locator('[data-act=tus-crucigramas]').click();
  await page.locator('[data-act=usar]').click();
  await readyTo(page, 'a-la-pizarra');
  const before = srv.db.prepare('SELECT (SELECT COUNT(*) FROM assignments) a, (SELECT COUNT(*) FROM assignment_work) w').get();
  await page.locator('[data-act=a-la-pizarra]').click();
  await page.locator('.pzc .cru-tablero').waitFor({ timeout: 20_000 });
  assert.equal(await text(page, '.pzc__van'), '0 de 4');
  assert.equal(await page.locator('.cru-columna').count(), 0, 'sin palabra secreta, sin columna');
  await page.keyboard.type('sal');                                    // casi: las que valen se quedan
  await until(page, () => document.querySelectorAll('.cru-fila:first-child .cru-ficha').length === 2);
  await page.keyboard.type('o');
  await until(page, () => document.querySelector('.pzc__van').textContent === '1 de 4');
  await page.locator('.cru-fila').nth(3).locator('.cru-celda').first().click();
  await page.locator('[data-act=letra]').click();
  assert.match(await text(page, '.cru-fila:nth-child(4)'), /L/);
  await page.locator('[data-act=palabra]').click();
  for (let n = 2; n < 4; n += 1) {
    await until(page, (done) => document.querySelector('.pzc__van').textContent === `${done} de 4` && !document.querySelector('[data-act=palabra]').disabled, n);
    await page.locator('[data-act=palabra]').click();
  }
  await page.locator('.pzc__fin').waitFor({ timeout: 20_000 });
  assert.match(await text(page, '.pzc__fin'), /¡Crucigrama terminado!/);
  assert.deepEqual(srv.db.prepare('SELECT (SELECT COUNT(*) FROM assignments) a, (SELECT COUNT(*) FROM assignment_work) w').get(), { a: before.a, w: before.w });
  await page.locator('[data-act=otra-vez]').click();
  await until(page, () => document.querySelector('.pzc__van').textContent === '0 de 4');
  await page.keyboard.press('Escape');
  await until(page, (hash) => location.hash === hash, `#/mis-clases/${klass.group.id}`);
  assert.deepEqual(page.fallos, []);
});
