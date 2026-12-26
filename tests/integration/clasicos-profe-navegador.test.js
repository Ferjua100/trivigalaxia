// Clásicos · «Cálculo mental» en Seguimiento y en la ficha (docs/CLASICOS.md §13), en un navegador de verdad: sale solo si hay datos, y la tabla de
// multiplicar se lee con el teclado, con un lector y sin fijarse en el color. Pide Playwright, como guias-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { startSolo } from '../cruci-solo-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const op = (a, b) => ({ kind: 'tablas', skill: 'tablas', a, b, text: `${a} × ${b}`, result: a * b, key: `${a}x${b}`, fact: `${a}x${b}`, n: (a * b) % 10, level: 3, step: 2 });

test('el profe: nada si no hay cálculo; con él, la tabla casilla a casilla sin ratón, y la ficha de cada cual', OPTS, async (t) => {
  const srv = await startSolo(t), teacher = await newTeacher(srv), group = await newGroup(teacher), kid = await newStudent(srv, group);
  const page = await abrir(t, { url: teacher.client.baseUrl }, teacher, `#/mis-clases/${group.id}?ver=seguimiento`);
  if (!page) return;
  await page.locator('.mcp-progress .empty, .mcp-progress > *').first().waitFor({ timeout: 20_000 });
  await page.waitForFunction(() => !document.querySelector('.mcp-progress[aria-busy]'));
  assert.equal(await page.locator('.mcc').isVisible(), false);

  const note = (o, ok) => srv.services.classics.noteCalc(kid.id, { skill: o.skill, key: o.key, fact: o.fact, level: o.level, op: o, ok, late: false, ms: 900 });
  for (let i = 0; i < 8; i++) note(op(7, 8), i < 2);
  note(op(2, 3), true);
  srv.services.classics.saveTrack(kid.id, { base: 3, level: 2, step: 1 });
  await page.reload();
  await page.locator('.mcc-grid').waitFor({ timeout: 20_000 });
  assert.match(await page.locator('.mcc').innerText(), /Cálculo mental[\s\S]*Tablas de multiplicar[\s\S]*3 bien de 9 · 6 equivocadas[\s\S]*Curso 3\.º · ha elegido 3\.º · le salen de 2\.º/);
  const cell = page.locator('.mcc-fact[data-fact="7x8"]');
  assert.deepEqual([await cell.locator('b').innerText(), await page.locator('.mcc-fact[data-fact="8x7"] b').innerText(), await cell.getAttribute('class')], ['25', '25', 'mcc-fact is-low'], 'número y color');
  assert.match(await page.locator('.mcc-fact[data-fact="2x3"]').getAttribute('class'), /is-few/);

  // una sola parada del tabulador; dentro, con las flechas
  await page.locator('.mcc-fact[tabindex="0"]').focus();
  for (const key of ['ArrowUp', ...Array(5).fill('ArrowDown'), ...Array(6).fill('ArrowRight')]) await page.keyboard.press(key);
  const seen = await page.evaluate(() => [document.activeElement.dataset.fact, document.activeElement.getAttribute('aria-label'), document.querySelector('.mcc-detail').textContent, document.querySelectorAll('.mcc-fact[tabindex="0"]').length]);
  assert.deepEqual(seen, ['7x8', '7 por 8, 56: 2 bien de 8 recientes, 25 %. En total, 2 de 8', '7 por 8, 56: 2 bien de 8 recientes, 25 %. En total, 2 de 8.', 1]);
  assert.equal(await page.getByRole('grid', { name: /La tabla de multiplicar/ }).getByRole('gridcell').count(), 81);
  assert.equal(await page.getByRole('columnheader', { name: '7', exact: true }).count(), 1);

  await page.locator('.mcc-people a').click();
  await page.locator('.mcc-hard--one').waitFor({ timeout: 20_000 });
  assert.match(await page.locator('.mcc').innerText(), /Curso 3\.º · ha elegido 3\.º · le salen de 2\.º[\s\S]*Las que se le resisten[\s\S]*7 × 8 = 56/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.deepEqual(page.fallos, []);
});
