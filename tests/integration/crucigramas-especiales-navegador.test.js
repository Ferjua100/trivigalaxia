// Las pantallas de los gigantes y del nivel experto, en un navegador de verdad (docs/CRUCIGRAMAS.md §13.9): cómo se ven cerrados y se explican,
// que se sigue por la hoja que toca, que en experto no hay ayudas y que el marco se pone desde el final.
// Pide Playwright, como guias-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boardText } from '../../shared/crosswords.js';
import { range, startSolo } from '../cruci-solo-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const MAPA = '#/crucigramas/mapas/barrio';
/** `web`: para abrir() (en startSolo(), `url` es otra cosa: la dirección de una jugada). */
const start = async (t, hechos = 20) => {
  const solo = await startSolo(t, { specials: ['barrio'] }), ana = await solo.registerUser(), web = { url: ana.client.baseUrl };
  solo.mark(ana, range('barrio', 1, hechos));
  return { solo, ana, web };
};
/** La ventana de los premios («¡Subes de nivel!»…) sale detrás del final: se salta para tocar lo de debajo. */
async function sinPremios(page) {
  for (let quietas = 0, n = 0; quietas < 8 && n < 80; n++) {
    const hay = await page.locator('.rewards, .modal').count(); quietas = hay ? 0 : quietas + 1;
    if (hay) await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
  }
}

test('cerrados se ven y se explican; en el mapa de al lado, que no los tiene, no hay ni hueco', OPTS, async (t) => {
  const { solo, ana, web } = await start(t, 17), page = await abrir(t, web, ana, MAPA, { width: 360, height: 640 }); if (!page) return;
  const grande = page.locator('.cru-gigante');
  await grande.waitFor();
  assert.match(await grande.getAttribute('aria-label'), /cerrado.*Te faltan 3/);
  await grande.click();
  await page.locator('.cruc-extra').waitFor();
  assert.match(await page.locator('.cruc-extra').innerText(), /dos hojas[\s\S]*Ganas este marco[\s\S]*17\/20[\s\S]*te faltan 3/);
  await page.locator('.cruc-extra').getByRole('button', { name: 'Vale' }).click();
  await page.getByRole('button', { name: /^Experto, cerrado: te faltan 3/ }).click();
  assert.match(await page.locator('.cruc-extra').innerText(), /Sin ayudas/);
  assert.equal(await page.evaluate(() => document.querySelector('.cruc-mapa').classList.contains('es-experto')), false);
  await page.keyboard.press('Escape');
  solo.mark(ana, range('campamento', 1, 1));
  await page.goto(`${web.url}/#/crucigramas/mapas/campamento`);
  await page.waitForFunction(() => document.querySelector('.cru-rotulo__nombre')?.textContent === 'El campamento');
  await page.locator('.cru-nivel').first().waitFor();
  assert.deepEqual([await grande.count(), await page.locator('.cruc-niveles').count()], [0, 0]);
  assert.deepEqual(page.fallos, []);
});

test('un gigante se sigue otro día por su hoja, y al terminarlo se ve la frase y se pone el marco', OPTS, async (t) => {
  const { solo, ana, web } = await start(t);
  const { sheets, rows } = (await solo.open(ana, 'g-barrio')).board, corte = sheets[1].from, frase = solo.solution('g-barrio').secret;
  for (let i = 0; i <= corte; i++) await solo.word(ana, 'g-barrio', i);      // la primera hoja y una fila de la otra
  const page = await abrir(t, web, ana, '#/crucigramas', { width: 390, height: 844 }); if (!page) return;
  await sinPremios(page);
  await page.getByRole('heading', { name: 'El gigante del barrio' }).waitFor();
  await page.getByRole('button', { name: '¡Seguir!' }).click();
  await page.locator('.cru-bandeja').waitFor();
  const hojas = page.locator('.cru-hojas button');
  assert.deepEqual([await hojas.count(), await hojas.nth(1).getAttribute('aria-current'), await hojas.nth(0).getAttribute('aria-label')], [2, 'true', 'Hoja 1 de 2, hecha']);
  assert.match(await page.locator('.cru-pista__fila').first().innerText(), new RegExp(`Fila ${corte + 2}\\b`));
  await page.keyboard.press('PageUp'); assert.equal(await hojas.nth(0).getAttribute('aria-current'), 'true', 'la otra hoja, con el teclado');
  await page.keyboard.press('PageDown');
  // la frase no está en la página hasta que se descubre
  assert.equal(await page.evaluate((s) => document.documentElement.innerHTML.includes(s), frase), false);
  const { rows: palabras } = solo.solution('g-barrio');
  for (let i = corte + 1; i < rows.length; i++) {
    // tras una fila con su «¿sabías que…?» se pasa a la siguiente con Intro
    for (let n = 0; n < 20 && !await page.evaluate((x) => new RegExp(`Fila ${x}\\b`).test(document.querySelector('.cru-pista__fila')?.textContent), i + 1); n++) { await page.waitForTimeout(250); if (n % 4 === 3) await page.keyboard.press('Enter'); }
    // el teclado de Playwright no tiene Ñ: esa, en el de la pantalla
    for (const c of boardText(palabras[i])) { if (c === 'Ñ') await page.locator('.cru-teclado').getByRole('button', { name: 'Eñe' }).click(); else await page.keyboard.press(c); }
    await page.waitForFunction((n) => document.querySelectorAll('.cru-fila.es-hecha').length >= n || document.querySelector('.cruc-con-final'), i - corte + 1);
  }
  await page.getByText('¡Gigante terminado!').waitFor();
  await sinPremios(page);
  await page.getByRole('button', { name: 'Ponérmelo' }).click();
  await page.getByText('¡Puesto!').waitFor();
  assert.equal((await solo.ok(ana.client.get('/api/me'))).user.equipped.frame, 'gigante-barrio');
  assert.equal(await page.getByRole('button', { name: /Enviar a un amigo/ }).count(), 0);
  assert.deepEqual(page.fallos, []);
});

test('experto: se entra desde el mapa, sin ayudas ni con las teclas 1 a 5, y se vuelve al mapa en experto', OPTS, async (t) => {
  const { solo, ana, web } = await start(t), page = await abrir(t, web, ana, MAPA); if (!page) return;
  await page.getByRole('button', { name: 'Experto', exact: true }).click();
  await page.locator('.cruc-extra').getByRole('button', { name: 'Vale' }).click();
  assert.match(page.url(), /nivel=experto$/);
  assert.match(await page.locator('.cru-rotulo').innerText(), /0 de 20 coronas/);
  await page.getByRole('button', { name: 'Nivel 1 en experto, por hacer' }).click();
  await page.locator('.cru-partida.es-experto .cru-bandeja').waitFor();
  assert.deepEqual(await page.evaluate(() => ['.cru-ayudas', '.cru-ayuda'].map((s) => document.querySelectorAll(s).length)), [0, 0]);
  let pedidas = 0; page.on('request', (r) => { if (/\/(help|secret)$/.test(r.url())) pedidas++; });
  for (const k of '12345') await page.keyboard.press(k);
  await page.waitForTimeout(300);
  assert.deepEqual([pedidas, await page.locator('.modal').count()], [0, 0]);
  assert.match(await page.locator('.cruc-guia').innerText(), /no hay ayudas/);
  await page.keyboard.press('Escape');
  await page.locator('.cruc-mapa.es-experto').waitFor();
  await solo.finish(ana, 'x-barrio-01');
  await page.reload(); await page.locator('.cruc-mapa.es-experto').waitFor();
  await page.getByRole('button', { name: 'Nivel 1 en experto, corona ganada' }).waitFor();
  assert.match(await page.locator('.cru-rotulo').innerText(), /1 de 20 coronas/);
  await page.getByRole('button', { name: 'Normal' }).click();
  await page.locator('.cruc-mapa:not(.es-experto)').waitFor();
  assert.deepEqual(page.fallos, []);
});
