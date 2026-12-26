// La cuenta de profe con todo abierto, en un navegador de verdad (docs/CONTROL.md §1.6): sin candados ni botones de comprar, tocando cualquier
// parada, y sin que lo abierto pase por hecho ni por suyo. Lo que contesta el servidor está en profe-abierto.test.js.
// Pide Playwright, como guias-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CROSSWORD_MAPS } from '../../shared/crosswords.js';
import { newTeacher } from '../clases-kit.js';
import { FIRST_MAPS } from '../../tools/crosswords/bank.mjs';
import { startSolo } from '../cruci-solo-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const LAST = FIRST_MAPS.at(-1), OPEN = 'Abierto por ser profe';
const start = async (t, { teacher = true, ...opts } = {}) => {
  const solo = await startSolo(t, { specials: [CROSSWORD_MAPS[0].id, LAST] }), who = teacher ? await newTeacher(solo) : await solo.registerUser();
  const page = await abrir(t, { url: who.client.baseUrl }, who, '#/perfil', opts);
  await page?.locator('.perfil').first().waitFor({ timeout: 20_000 });
  return { solo, who, page, go: async (hash, ready) => { await page.evaluate((to) => { location.hash = to; }, hash); await page.locator(ready).first().waitFor({ timeout: 20_000 }); } };
};
const count = (page, css) => page.locator(css).count();
const hash = (page) => page.evaluate(() => location.hash);

test('Trivial: todos los planetas y sus jefes, sin candados, y nada consta como hecho', OPTS, async (t) => {
  const { page, go } = await start(t); if (!page) return;
  await go('#/aventura', '.av-node');
  assert.deepEqual([await count(page, '.av-node'), await count(page, '.av-node.is-owned'), await count(page, '.is-locked'), await count(page, '.av-node.is-done')], [8, 8, 0, 0]);
  await go('#/planeta/delta', '.pl-lvl');
  assert.deepEqual([await count(page, '.pl-lvl.is-open'), await count(page, '.pl-lvl.is-cleared')], [10, 0]);
  assert.equal(await page.locator('.pl-lvl[aria-pressed=true]').getAttribute('data-level'), '1', 'propone empezar por el primero');
  assert.match(await page.locator('.pl-path__hint').innerText(), /Por ser profe puedes entrar en cualquier nivel/);
  await page.locator('.pl-lvl[data-level="10"]').click();
  await page.locator('.pl__launch button').click();
  await page.waitForFunction(() => location.hash.startsWith('#/partida'), null, { timeout: 20_000 });
  assert.deepEqual(page.fallos, []);
});

test('tienda, colección y panel lo dicen, sin nada que comprar por error y contando solo lo suyo', OPTS, async (t) => {
  const { page, go } = await start(t); if (!page) return;
  await go('#/tienda', '.tienda-card');
  assert.deepEqual(await page.locator('.tabs__panel:not([hidden]) .tienda-group').evaluateAll((all) => all.map((g) => [g.getAttribute('aria-label'), g.querySelectorAll('.tienda-card').length])), [[OPEN, 6], ['Ya son tuyos', 2]]);
  assert.equal(await count(page, '.tabs__panel:not([hidden]) .tienda-pill--price, .tabs__panel:not([hidden]) .tienda-pill--short, .tienda-offer__buy'), 0);
  await page.locator('[data-art="pack:delta"]').click();
  await page.locator('.tienda-modal').waitFor();
  assert.match(await page.locator('.tienda-modal').innerText(), /Abierto por ser profe[\s\S]*En la cuenta de un alumno: [\s\S]*Ir al planeta/);
  assert.equal(await count(page, '.tienda-detail__buy, .tienda-detail__earn'), 0);
  await page.keyboard.press('Escape');

  await go('#/coleccion?tipo=frame', '.coleccion-card');
  assert.deepEqual(await page.locator('.tabs__panel:not([hidden]) .tienda-group').evaluateAll((all) => all.map((g) => g.getAttribute('aria-label'))), ['Los tienes', OPEN]);
  assert.match(await page.locator('.coleccion-tabs [aria-selected=true] .coleccion-count').innerText(), /^1\//);
  await page.locator(`[aria-label="${OPEN}"] .coleccion-card`).first().click();
  await page.locator('.coleccion-pending__ok').click();
  await page.locator(`[aria-label="${OPEN}"] .tienda-pill--owned`, { hasText: 'Puesto' }).waitFor();

  await go('#/panel', '.pnl-open');
  assert.match(await page.locator('.pnl-open').innerText(), new RegExp(OPEN));
  assert.deepEqual(page.fallos, []);
});

test('Crucigramas: se entra en cualquier parada, en el gigante y en el experto; ni anuncios de lo abierto ni candados', OPTS, async (t) => {
  const { page, go } = await start(t); if (!page) return;
  await go('#/crucigramas', '.cruc-hero__jugar');
  assert.deepEqual([await count(page, '.cruc-aviso-gig'), await count(page, '.modal, .rewards'), await count(page, '.cruc-tira__mapa.es-cerrado')], [0, 0, 0]);
  await go('#/crucigramas/mapas', '.cru-sello');
  assert.deepEqual([await count(page, '.cru-sello'), await count(page, '.cru-sello.es-cerrado'), await count(page, '.cru-sello.es-completo')], [12, 0, 0]);
  const map = `#/crucigramas/mapas/${LAST}`;
  for (const [css, play] of [['.cru-nivel >> nth=19', `${LAST}-20`], ['.cru-gigante', `g-${LAST}`]]) {
    await go(map, '.cru-nivel');
    assert.deepEqual([await count(page, '.cru-nivel.es-cerrado, .cru-letrero.es-cerrado, .cru-gigante.es-cerrado'), await count(page, '.cru-nivel.es-hecho')], [0, 0]);
    assert.match(await page.locator('.cruc-mapa__jugar').innerText(), /Jugar el 1$/);
    await page.locator(css).click();
    const how = page.locator('.cruc-extra').getByRole('button', { name: '¡A jugar!' });      // la primera vez, un gigante puede explicar antes qué es
    await page.locator('.cru-cabecera').or(how).first().waitFor();
    if (await how.isVisible()) await how.click();
    await page.waitForFunction((to) => location.hash === to, `#/crucigramas/jugar/${play}`, { timeout: 10_000 });
    await page.locator('.cru-cabecera').waitFor();
  }
  await go(`${map}?nivel=experto`, '.es-experto .cru-nivel');
  await page.locator('.cru-nivel').nth(12).click();
  await page.locator('.cru-cabecera').waitFor();
  assert.equal(await hash(page), `#/crucigramas/jugar/x-${LAST}-13`);
  assert.deepEqual(page.fallos, []);
});

test('un alumno sigue viendo sus candados y sus precios, y nada de «por ser profe»', OPTS, async (t) => {
  const { page, go } = await start(t, { teacher: false }); if (!page) return;
  const looks = async (to, ready, locked) => {
    await go(to, ready);
    assert.ok(await count(page, locked) > 0, `${to}: ${locked}`);
    assert.doesNotMatch(await page.locator('#app').innerText(), /ser profe/i, to);
  };
  await looks('#/aventura', '.av-node', '.av-node.is-locked');
  await looks('#/planeta/alfa', '.pl-lvl', '.pl-lvl.is-locked');
  await looks('#/tienda', '.tienda-card', '.tienda-pill--price, .tienda-pill--short');
  await looks('#/coleccion', '.coleccion-card', '.coleccion-card.is-missing');
  await looks('#/crucigramas/mapas', '.cru-sello', '.cru-sello.es-cerrado');
  assert.deepEqual(page.fallos, []);
});
