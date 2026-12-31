// Lo que solo se nota en pantalla de los deberes (docs/DEBERES.md §11.1, §13 y §15): los dos interruptores del Panel, «Ver» en lo que se manda solo, y el
// final del alumno sin celebraciones en cadena. Lo que contesta el servidor está en deberes-interruptores y deberes-cierre.
// Pide Playwright, como guias-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { newClass, dayIn } from '../deberes-kit.js';
import { VIEWS_VERSION } from '../../shared/version.js';
import { abrir, OPTS } from '../navegador-kit.js';

async function setup(t, on = false) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  if (on) srv.services.control.update(null, { plans: true, globe: true });
  return { srv, klass: await newClass(srv, { people: 2 }) };
}
const body = (page) => page.locator('body').innerText();
const SELF = /globo|cada semana|se mandan solos/i;

test('apagados no se ven; se encienden en el Panel, aparecen, y «Ver» enseña las preguntas', OPTS, async (t) => {
  const { srv, klass } = await setup(t), home = `#/mis-clases/${klass.group.id}`, page = await abrir(t, srv, klass.teacher, `${home}/deberes/nuevo`); if (!page) return;
  const fresh = async (to) => { await page.goto('about:blank'); await page.goto(to); };
  const options = async () => { await page.locator('.mnd-ficha').first().click(); await page.locator('[data-act=opciones]').click(); await page.locator('.modal').waitFor(); };
  await options();
  assert.doesNotMatch(await body(page), SELF, 'ni en «Más opciones» ni en su resumen');
  await fresh(`${srv.url}/#/panel`);
  for (const name of ['Deberes que salen solos', 'El globo de la clase']) {
    const one = page.getByRole('switch', { name }).first();
    assert.equal(await one.getAttribute('aria-checked') ?? String(await one.isChecked()), 'false', `${name}: apagado de salida`);
    await one.click();
  }
  await page.waitForFunction(async () => { const { state } = await (await fetch('/api/teacher/control')).json().then((all) => ({ state: JSON.stringify(all) })); return /"plans":true/.test(state) && /"globe":true/.test(state); }, null, { timeout: 15_000 });
  const plan = await klass.teacher.client.post('/api/assignments/plans', { kind: 'schedule', repeat: 'week', days: [1], at: '14:00', recipe: { groupIds: [klass.group.id], due: { weekday: 5 }, tasks: [{ kind: 'questions', packIds: ['alfa'], count: 5 }] } });
  assert.ok(plan.status < 300, plan.text);
  await fresh(`${srv.url}/${home}`);
  await page.getByRole('heading', { name: 'Se mandan solos' }).waitFor({ timeout: 20_000 });
  await page.locator('.mnd-solo').getByRole('button', { name: /^Ver/ }).click();
  await page.locator('.modal .mnd-lineas li').first().waitFor();
  assert.equal(await page.locator('.modal .mnd-lineas li').count(), 5);
  assert.doesNotMatch(await page.locator('.modal').innerText(), /\[object/);
  await fresh(`${srv.url}/${home}/deberes/nuevo`);
  await options();
  assert.match(await body(page), SELF);
  assert.deepEqual(page.fallos, []);
});

test('el alumno: sin cuenta atrás, y lo ganado se cuenta una vez, después del cofre', OPTS, async (t) => {
  const { srv, klass } = await setup(t), [ana] = klass.students;
  const sent = await klass.teacher.client.post('/api/assignments', { requestId: 'cierre-navegador-1', recipe: { groupIds: [klass.group.id], due: { day: dayIn(srv, 2) }, tasks: [1, 2].map(() => ({ kind: 'calc', ops: ['suma'], tables: [], count: 5 })) } });
  assert.ok(sent.status < 300, sent.text);
  srv.advanceTime(60_000);                                           // pasa el rato de «Deshacer»
  const page = await abrir(t, srv, ana, `#/deberes/${sent.body.assignments[0].id}`, { width: 390, height: 844 }); if (!page) return;
  const press = (name) => page.getByRole('button', { name }).first().click();
  for (const stop of [1, 2]) {
    await press(/Vamos|Siguiente parada/);
    for (let n = 1; n <= 5; n++) {
      await page.waitForFunction((k) => document.querySelector('.fmt-key:not([disabled])') && new RegExp(`${k}\\s*/\\s*5`).test(document.body.innerText), n, { timeout: 15_000 });
      if (n === 1) assert.equal(await page.locator('.countdown').count(), 0);
      const [, a, b] = /(\d+)\s*\+\s*(\d+)/.exec(await page.locator('.qcard').first().innerText());
      for (const key of String(Number(a) + Number(b))) await page.locator(`.fmt-key[data-tecla="${key}"]`).first().click();
      await press(/Comprobar/);
      await page.getByRole('button', { name: /^(Siguiente|Terminar|Acabar)/ }).first().click({ timeout: 8000 }).catch(() => {});       // si acierta, a veces pasa solo
    }
    await page.locator('.dbr-fin').waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1800);
    assert.equal(await page.locator('.modal, .rewards').count(), 0, `parada ${stop}: nada tapa el final`);
  }
  await press(/Vamos/); await press(/Abrir el cofre/);
  await page.locator('.rewards').waitFor({ timeout: 15_000 });         // el cofre puede traer una hoja (monedas) o dos (y gemas)
  for (let n = 0; n < 40 && await page.locator('.rewards').count(); n++) { await page.locator('.rewards button').last().click({ timeout: 300 }).catch(() => {}); await page.waitForTimeout(200); }
  await page.locator('.dbr-ademas').waitFor({ timeout: 15_000 });
  await page.locator('.dbr-ademas').getByRole('button', { name: /Genial/ }).click();
  // los deberes hechos antes del último día dan un emote: detrás, en su ventana
  await page.locator('.emote-nuevo').getByText('¡Deberes hechos!').waitFor({ timeout: 8000 });
  await page.locator('.emote-nuevo [data-act=luego]').click();
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.modal, .rewards').count(), 0, 'una sola vez');
  assert.deepEqual(page.fallos, []);
});

test('las frases que se parten y se explican en pantalla', OPTS, async (t) => {
  const { srv, klass } = await setup(t), page = await abrir(t, srv, klass.teacher, '#/inicio'); if (!page) return;
  const got = await page.evaluate(async (v) => {
    const { stepParts } = await import(`/js/views/pizarra-deberes.js?v=${v}`), { baseText } = await import('/js/views/mis-clases/nuevos-resultados.js');
    return { board: ['7 × 10 = 70 y 70 : 2 = 35.', 'Ahora sí: 15 − 8 = 7', 'Sin nada que partir'].map(stepParts), base: [{ kind: 'few', id: 'concept:fracciones' }, { kind: 'few', id: 'calc:resta-lleva' }, { kind: 'calc', id: 'x' }].map(baseText) };
  }, VIEWS_VERSION);
  assert.deepEqual(got.board, [['7 × 10 = 70 y 70 : 2 = 35.', ''], ['Ahora sí: ', '15 − 8 = 7'], ['Sin nada que partir', '']], 'dividir no parte la frase');
  assert.match(got.base[0], /respuestas/); assert.match(got.base[1], /cuentas/); assert.match(got.base[2], /cuentas/);
});
