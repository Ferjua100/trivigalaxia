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
  await page.locator('.rewards, .modal').first().waitFor();      // el saludo del día sale siempre; con el equipo cargado, más tarde de lo que espera sinPremios()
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
  // si se recarga antes de tocarlo, el marco se sigue ofreciendo; con el teclado, el foco no se pierde y se anuncia
  await page.reload();
  await page.getByRole('button', { name: 'Ponérmelo' }).focus();
  await page.keyboard.press('Enter');
  await page.locator('.cruc-con-final [role="status"]', { hasText: '¡Puesto!' }).waitFor({ state: 'attached' });
  assert.equal(await page.evaluate(() => document.activeElement.innerText), '¡Puesto!');
  assert.equal((await solo.ok(ana.client.get('/api/me'))).user.equipped.frame, 'gigante-barrio');
  assert.equal(await page.getByRole('button', { name: /Enviar a un amigo/ }).count(), 0);
  // se vuelve al mapa, a verlo hecho
  await sinPremios(page);
  await page.getByRole('button', { name: 'Volver al mapa' }).click();
  await page.locator('.cruc-mapa .cru-gigante').waitFor();
  assert.match(page.url(), /mapas\/barrio$/);
  assert.deepEqual(page.fallos, []);
});

test('al completar un mapa se cuentan el gigante y el experto, y los dos se abren desde ahí', OPTS, async (t) => {
  const { solo, ana, web } = await start(t, 19), { rows } = (await solo.open(ana, 'barrio-20')).board;
  for (let i = 0; i < rows.length - 1; i++) await solo.word(ana, 'barrio-20', i);
  const ultima = boardText(solo.solution('barrio-20').rows.at(-1));
  const page = await abrir(t, web, ana, '#/crucigramas/jugar/barrio-20', { width: 360, height: 640 }); if (!page) return;
  await page.locator('.cru-bandeja').waitFor();
  await sinPremios(page);
  for (const c of ultima) { if (c === 'Ñ') await page.locator('.cru-teclado').getByRole('button', { name: 'Eñe' }).click(); else await page.keyboard.press(c); }
  const sello = page.getByRole('button', { name: '¡A por el sello!' });
  await sello.waitFor({ timeout: 20_000 });
  await sello.click();
  for (let n = 0; n < 40 && !await page.locator('.cruc-abren').count(); n++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); }
  await sinPremios(page);
  assert.equal(await page.locator('.cruc-abre .btn').count(), 2);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.cruc-abre')].every((n) => n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().right <= innerWidth)), 'caben en un móvil pequeño');
  await page.getByRole('button', { name: 'Ver el nivel experto' }).click();
  await page.locator('.cruc-mapa.es-experto .cru-nivel').first().waitFor();
  assert.match(page.url(), /mapas\/barrio\?nivel=experto$/);
  assert.deepEqual(page.fallos, []);
});

test('letra grande en un móvil pequeño: el primer gigante enseña el marco, y ni el globo ni la frase tapan lo que se escribe', OPTS, async (t) => {
  const { solo, ana, web } = await start(t);
  await solo.ok(ana.client.patch('/api/me/settings', { largeText: true, reduceMotion: true }));
  const page = await abrir(t, web, ana, MAPA, { width: 360, height: 640 }); if (!page) return;
  await sinPremios(page);
  await page.locator('.cru-gigante').click();
  assert.match(await page.locator('.cruc-extra').innerText(), /Ganas este marco/);
  await page.getByRole('button', { name: '¡A jugar!' }).click();
  await page.locator('.cruc-guia--una').waitFor();
  await page.waitForTimeout(500);
  const tapadas = (cual) => page.evaluate((re) => [...document.querySelectorAll('.cru-fila button')].filter((e) => new RegExp(re).test(e.getAttribute('aria-label'))).filter((e) => {
    const r = e.getBoundingClientRect(), encima = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(encima === e || e.contains(encima));
  }).length, cual);
  assert.equal(await tapadas('^Fila 1,'), 0, 'la fila 1, a la vista con el globo');
  await page.getByRole('button', { name: /Ya la sé/ }).click();
  const letras = boardText(solo.solution('g-barrio').secret).replace(/ /g, '').length;
  for (let i = 0; i < letras - 1; i++) await page.keyboard.press('A');
  await page.waitForTimeout(400);
  assert.equal(await tapadas(`^Fila ${letras},.*secreta`), 0, 'la casilla de la frase que toca, a la vista');
  assert.equal((await page.locator('.cru-adivina__va').innerText()).replace(/\s/g, ''), 'A'.repeat(letras - 1), 'la frase entera, con lo de las dos hojas');
  assert.ok(await page.evaluate(() => document.querySelector('.cru-teclado').getBoundingClientRect().bottom <= innerHeight), 'caben las teclas');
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
  // el que está a medias es el que propone el mapa
  await solo.open(ana, 'x-barrio-07'); await solo.word(ana, 'x-barrio-07', 0);
  await page.reload(); await page.getByRole('button', { name: 'Seguir el 7' }).waitFor();
  await solo.finish(ana, 'x-barrio-01');
  await page.reload(); await page.locator('.cruc-mapa.es-experto').waitFor();
  await page.getByRole('button', { name: 'Nivel 1 en experto, corona ganada' }).waitFor();
  assert.match(await page.locator('.cru-rotulo').innerText(), /1 de 20 coronas/);
  await page.getByRole('button', { name: 'Normal' }).click();
  await page.locator('.cruc-mapa:not(.es-experto)').waitFor();
  assert.deepEqual(page.fallos, []);
});
