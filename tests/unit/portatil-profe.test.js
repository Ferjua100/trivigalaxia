// Mis clases, los deberes y los crucigramas en los portátiles del cole, que con la barra del navegador puesta se quedan en 1366×657, 1366×600 o
// 1280×585: el botón principal de cada pantalla y de cada ventana se ve sin bajar y nada lo tapa; y al acabar un crucigrama, tampoco lo que hay
// que pulsar. Un navegador de verdad: sin Playwright se salta (PLAYWRIGHT_DIR). Las tres primeras pruebas no lo necesitan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ok } from '../clases-kit.js';
import { calcQuestion } from '../../server/services/assignments/play.js';
import { bank, KIND_IDS, LEVELS } from '../../shared/clasicos/calculo.js';
import { finishAll, putAssignment } from '../deberes-kit.js';
import { setup, solve, write } from '../mensajes-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';
import { newPack } from '../paquetes-kit.js';

const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));
const SIZES = [[1366, 657], [1366, 600], [1280, 585]];

/** Lo que no se ve de esos selectores: fuera de la ventana, o detrás de otra cosa. `[]` = todo a la vista. */
const hidden = (page, wanted) => page.evaluate((list) => {
  const bad = [];
  for (const sel of list) {
    const nodes = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length);
    if (!nodes.length) bad.push(`${sel}: no está`);
    for (const e of nodes) {
      const r = e.getBoundingClientRect(), what = `${sel} «${e.textContent.trim().slice(0, 24)}»`, at = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 1, r.bottom - Math.min(8, r.height / 2)));
      if (r.top < 0 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth + 1) bad.push(`${what}: fuera (${Math.round(r.top)}-${Math.round(r.bottom)} de ${innerHeight})`);
      else if (!at || !(e.contains(at) || at.contains(e))) bad.push(`${what}: tapado por ${at?.className}`);
    }
  }
  return bad;
}, wanted);
/** Cada tamaño, sin bajar nada: `wanted` se ve. */
async function seen(page, wanted, where, before = null) {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise((done) => { scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(done)); }));
    await before?.();
    await page.waitForTimeout(120);
    assert.deepEqual(await hidden(page, wanted), [], `${where} a ${width}×${height}`);
  }
}
const go = async (page, route, sel) => { await page.evaluate((r) => { location.hash = r; }, route); await page.waitForSelector(sel); await page.waitForTimeout(300); };

test('el truco de una cuenta de los deberes no se parte entre dos líneas', () => {
  const said = KIND_IDS.flatMap((kind) => LEVELS.flatMap((level) => bank({ n: 8, level, kind, tables: null }).flat())).map((op) => calcQuestion('c', op, 1).x);
  assert.ok(said.some((x) => x.includes('\u00a0=\u00a0'))); assert.deepEqual(said.filter((x) => / [+−×:=] /.test(x)), []);
});
test('ninguna animación tiene dos significados: las hojas no se quitan nunca y la última que llega cambiaría la otra', () => {
  const all = new Map(), bodies = /@keyframes\s+([\w-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g;
  for (const dir of ['css/', 'js/art/']) for (const file of readdirSync(PUBLIC + dir, { recursive: true })) {
    if (!file.endsWith('.css')) continue;
    for (const [, name, body] of readFileSync(PUBLIC + dir + file, 'utf8').matchAll(bodies)) all.set(name, (all.get(name) ?? new Map()).set(body.replace(/\s+/g, ''), dir + file));
  }
  assert.ok(all.size > 100, 'se leen de verdad');
  assert.deepEqual([...all].filter(([, defs]) => defs.size > 1).map(([name, defs]) => `${name}: ${[...defs.values()].join(' y ')}`), []);
  // y las figuras de los mapas no se llaman como una pieza del tablero (la rueda del oeste hacía rodar el tablero de dos hojas fuera de la pantalla)
  const classes = (file) => new Set([...readFileSync(`${PUBLIC}js/art/crucigramas/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(cru-[\w-]+)/g)].map((m) => m[1]));
  const board = classes('tablero.css'), moving = [...readFileSync(`${PUBLIC}js/art/crucigramas/mapas.css`, 'utf8').matchAll(/(?:^|\})\s*(\.cru-[\w-]+)[^{}]*\{[^}]*animation:/gm)].map((m) => m[1].slice(1));
  assert.deepEqual(moving.filter((name) => board.has(name)), []);
});

test('deberes, mensajes y crucigramas: lo que hay que pulsar se ve en los portátiles del cole', OPTS, async (t) => {
  const { srv, profe, clase, ana, leo } = await setup(t);
  const klass = { teacher: profe, group: { ...clase, grade: 3 }, students: [ana, leo] };
  const homework = putAssignment(srv, klass, { title: 'Repaso de Matemáticas, Lengua y Ciencias de enero', note: 'Leed con calma cada pregunta. Si algo no sale, usad la pista y lo miramos juntos el lunes en clase.' });
  finishAll(srv, homework, leo, { right: 6 });

  await t.test('sin «nombre en clase», sale su apodo: en la lista y en la hoja de cálculo', async () => {
    const { people } = await ok(profe.client.get(`/api/assignments/${homework.id}/people`));
    assert.deepEqual(people.map((one) => one.alias).sort(), [ana.username, leo.username].sort());
    const csv = await profe.client.get(`/api/assignments/${homework.id}/csv`);
    assert.ok(csv.text.includes(ana.username) && csv.text.includes(leo.username) && !/null|undefined/.test(csv.text), csv.text.slice(0, 300));
  });

  await t.test('docente: resultados, mandar y el editor de planetas', async (t2) => {
    const page = await abrir(t2, srv, profe, `#/mis-clases/${clase.id}/deberes/n/${homework.id}`, { width: 1366, height: 657 });
    if (!page) return;
    await page.click('[data-act=ver-lista]'); await page.locator('[data-act=persona]').last().click(); await page.waitForSelector('.modal.dp-hoja');
    await page.waitForTimeout(600);
    for (const [width, height] of SIZES) {      // la hoja mide lo que la ventana, y es su cuerpo lo que se desliza
      await page.setViewportSize({ width, height });
      assert.ok(await page.evaluate(() => { const r = document.querySelector('.modal.dp-hoja').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }), `la hoja de una persona cabe a ${width}×${height}`);
    }
    await seen(page, ['.modal.dp-hoja .modal__close'], 'cerrar la hoja');
    await page.keyboard.press('Escape');

    await go(page, `#/mis-clases/${clase.id}/deberes/nuevo`, '.mnd-ficha');
    await page.locator('.mnd-ficha').first().click(); await page.waitForTimeout(700);
    await seen(page, ['.mnd-manda .btn', '.mnd-medida [role=switch]', '.mnd-quien .segmented'], 'mandar');
    await go(page, `#/mis-clases/${clase.id}/crucigrama`, '.mnd-cruci__fin .btn');
    await seen(page, ['.mnd-cruci__fin .btn', '[aria-label="Palabra secreta"].segmented'], 'tus palabras');

    const pack = await newPack(profe);
    await go(page, `#/paquetes/${pack.id}`, '.pqe-row__main');
    await page.getByRole('button', { name: 'Entendido' }).click({ timeout: 800 }).catch(() => { /* no ha salido */ });
    await page.locator('.pqe-row__main').first().click(); await page.waitForTimeout(400);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      assert.ok(await page.evaluate(() => document.querySelector('.pqe-list__scroll').clientHeight) > 200, `la lista de preguntas enseña al menos dos a ${width}×${height}`);
      await page.evaluate(() => document.querySelector('.pqe-col--form .pqe-type[tabindex="0"]').focus());
      for (let n = 0; n < 40; n += 1) {      // con el tabulador, el campo en el que se escribe nunca queda detrás de «Guardar»
        await page.keyboard.press('Tab');
        const at = await page.evaluate(() => { const e = document.activeElement, foot = document.querySelector('.pqe-form__foot'); if (!document.querySelector('.pqe-col--form').contains(e) || foot.contains(e)) return null; return { is: `${e.tagName} ${(e.value ?? e.innerText).slice(0, 20)}`, over: Math.round(e.getBoundingClientRect().bottom - foot.getBoundingClientRect().top) }; });
        if (!at) break;
        assert.ok(at.over <= 1, `«${at.is}» queda ${at.over} px detrás de «Guardar» a ${width}×${height}`);
      }
    }
    assert.deepEqual(page.fallos, []);
  });

  await t.test('la niña: su agenda con la letra grande, el camino, un mensaje y su final', async (t2) => {
    const received = await write(leo, ana, 'Nos vemos en el recreo');
    await solve(srv, ana, received);
    const page = await abrir(t2, srv, ana, '#/deberes', { width: 1366, height: 657 });
    if (!page) return;
    const calm = async () => { for (let n = 0; n < 12; n += 1) { const b = page.locator('.rewards button, .modal [data-act=seguir], .modal .modal__actions .btn').last(); if (!await b.count()) { await page.waitForTimeout(150); if (n > 3) return; } else await b.click({ timeout: 300 }).catch(() => {}); } };
    await page.waitForSelector('.dbr-hoy__abajo > .btn'); await calm();
    await page.evaluate(() => document.documentElement.classList.add('large-text'));
    await seen(page, ['.dbr-hoy__abajo > .btn'], 'la agenda con letra grande');
    await go(page, `#/deberes/${homework.id}`, '.dbr-pie .btn'); await calm();
    await seen(page, ['.dbr-pie .btn'], 'el camino con letra grande', () => page.evaluate(() => dispatchEvent(new Event('resize'))));
    assert.ok(await page.evaluate(() => { const top = document.querySelector('.dbr-pie').getBoundingClientRect().top; return [...document.querySelectorAll('.dbr-isla')].filter((e) => e.getBoundingClientRect().bottom <= top + 4).length; }) >= 2, 'se ven al menos dos paradas');
    await page.evaluate(() => document.documentElement.classList.remove('large-text'));

    await go(page, `#/crucigramas/jugar/s-${received.id}`, '.cruc-con-final'); await calm();
    await seen(page, ['.cruc-con-final .cru-secreta__acciones .btn', '.cruc-gesto', '.cruc-final__queja'], 'el final de un mensaje', () => page.evaluate(() => document.querySelector('.cruc-con-final').scrollTo(0, 0)));

    await go(page, '#/crucigramas/mensaje', '.cruc-mensaje__amigo'); await page.click('.cruc-mensaje__amigo'); await page.waitForSelector('#cruc-mensaje-texto');
    await page.fill('#cruc-mensaje-texto', 'Nos vemos en el recreo junto a la fuente'); await page.press('#cruc-mensaje-texto', 'Enter');
    await page.waitForSelector('.cruc-mensaje__nota:not([hidden])'); await page.waitForTimeout(150); await page.keyboard.press('Backspace');
    assert.equal(await page.inputValue('#cruc-mensaje-texto'), 'Nos vemos en el recreo junto a la fuent', 'tras decirle que es largo, se sigue escribiendo sin volver a pulsar');
    await page.fill('#cruc-mensaje-texto', 'Nos vemos en el recreo'); await page.press('#cruc-mensaje-texto', 'Enter'); await page.waitForSelector('.cruc-mensaje__enviar');
    await page.waitForTimeout(400);
    await seen(page, ['.cruc-mensaje__enviar'], 'enviar el mensaje');

    await go(page, '#/crucigramas/jugar/barrio-01', '.cru-ayuda'); await calm();
    await seen(page, ['.cru-ayuda__nombre', '.cru-teclado'], 'un nivel');
    assert.deepEqual(page.fallos, []);
  });
});
