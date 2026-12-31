// Entrar, el inicio y las ventanas en los portátiles del cole, que con la barra del navegador puesta se quedan en 1366×657, 1366×600 o 1280×585:
// el botón principal de cada pantalla y los de cada ventana se ven sin bajar y nada los tapa. Y el clic de un panel táctil, que se va unos píxeles,
// sigue siendo un clic. Un navegador de verdad: sin Playwright se salta (PLAYWRIGHT_DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ok } from '../clases-kit.js';
import { correctAnswerFor, startTestServer } from '../helpers.js';
import { abrir, OPTS } from '../navegador-kit.js';

const SIZES = [[1366, 657], [1366, 600], [1280, 585], [1366, 768]];      // la última, a pantalla completa (F11)
const nadie = { client: { cookies: new Map() } };
/** ms de sobra: el ordenador que pasa los tests puede ir cargado */
const ESPERA = { timeout: 30_000 };

/** Lo que no se ve de esos selectores: no está, queda fuera de la pantalla o detrás de otra cosa. `[]` = todo a la vista. */
const faltan = (page, wanted) => page.evaluate((list) => list.flatMap((sel) => {
  const els = [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility());
  if (!els.length) return [`${sel}: no está`];
  return els.flatMap((e) => {
    const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.bottom - Math.min(8, r.height / 2)), que = `${sel} «${e.textContent.trim().slice(0, 24)}»`;
    if (r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1) return [`${que}: fuera (${Math.round(r.top)}-${Math.round(r.bottom)} de ${innerHeight})`];
    return at && (e.contains(at) || at.contains(e)) ? [] : [`${que}: tapado por ${at?.className}`];
  });
}), wanted);

/** En cada tamaño, sin bajar nada, `wanted` se ve. `letra`: 'large-text' o 'dyslexia'. */
async function seVe(page, wanted, donde, letra = '') {
  await page.waitForSelector(wanted[0], ESPERA);
  if (letra) await page.evaluate((c) => document.documentElement.classList.add(c), letra);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    let mal = [];
    for (let n = 0; n < 25; n++) {      // hasta que se asiente: la letra, el dibujo o una animación pueden llegar tarde
      await page.evaluate(() => { scrollTo(0, 0); document.querySelector('.modal-backdrop')?.scrollTo(0, 0); });
      await page.waitForTimeout(100);
      mal = await faltan(page, wanted); if (!mal.length) break;
    }
    assert.deepEqual(mal, [], `${donde}${letra && ` (${letra})`} a ${width}×${height}`);
  }
  if (letra) await page.evaluate((c) => document.documentElement.classList.remove(c), letra);
}
const ir = (page, ruta) => page.evaluate((r) => { location.hash = r; }, ruta);

test('una ventana más alta que la pantalla deja sus botones a la vista y lo demás baja por dentro', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/ajustes'); if (!page) return;
  await page.waitForSelector('.ajustes', ESPERA);
  for (const [size, botones] of [['md', 2], ['sm', 4]]) {
    await page.evaluate(async ({ size, botones }) => {
      const { openModal } = await import('/js/ui/modal.js'), { Button } = await import('/js/ui/button.js'), { h } = await import('/js/core/dom.js');
      const alto = Array.from({ length: 14 }, (_, i) => h('p', `Línea ${i + 1}. Un texto largo para que la ventana no quepa en la pantalla de un portátil del colegio.`));
      window.ventana = openModal({ title: 'Ventana alta', size, content: [...alto, h('button.ultimo', { type: 'button' }, 'Lo último')], actions: Array.from({ length: botones }, (_, i) => Button({ label: `Botón ${i + 1}`, variant: i ? 'ghost' : 'primary' })) });
    }, { size, botones });
    await seVe(page, ['.modal__actions .btn', '.modal__close'], `ventana ${size} con ${botones} botones`);
    // con el teclado se llega a lo de abajo sin que el pie lo tape
    await page.evaluate(() => { document.activeElement?.blur(); document.querySelector('.ultimo').focus(); });
    await page.waitForTimeout(200);
    assert.deepEqual(await faltan(page, ['.ultimo', '.modal__actions .btn']), [], 'lo que recibe el foco no queda detrás de los botones');
    await page.evaluate(() => window.ventana.close()); await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 10_000 });
  }
  assert.deepEqual(page.fallos, []);
});

test('crear la cuenta: el botón de seguir y lo que hay que rellenar se ven en cada paso', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const page = await abrir(t, srv, nadie, '#/registro'); if (!page) return;
  const SIGUE = '.registro-footer .btn--lg:not(.btn--ghost)', sigue = () => page.locator(SIGUE).locator('visible=true').click(), campo = page.locator('.registro-step input').locator('visible=true').first();
  await seVe(page, [SIGUE], 'quién eres'); await sigue(); await campo.waitFor(ESPERA);
  await seVe(page, [SIGUE, '.registro-step input', '.registro-tip', '.registro-idea'], 'el apodo');
  await seVe(page, [SIGUE, '.registro-step input', '.registro-tip'], 'el apodo', 'large-text');
  await campo.fill('PortatilDelCole'); await page.waitForTimeout(700); await sigue();
  await page.waitForSelector('.registro-checks', ESPERA);
  await seVe(page, [SIGUE, '.registro-step input'], 'la contraseña');
  await campo.fill('clave-larga-9'); await sigue();
  await page.waitForSelector('.registro-gradebtn', ESPERA); await seVe(page, [SIGUE, '.registro-gradebtn'], 'el curso');
  await page.locator('.registro-gradebtn').nth(2).click(); await sigue();
  await page.waitForSelector('.registro-avatar', ESPERA); await seVe(page, [SIGUE, '.registro-avatar'], 'el avatar');
  await page.locator('.registro-avatar').nth(1).click(); await sigue();
  await seVe(page, ['.registro-code__value', '.registro-check', SIGUE], 'el código secreto');
  assert.deepEqual(page.fallos, []);
});

test('inicio, preparar la partida, el planeta y el reto diario: el botón de jugar se ve sin bajar', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/jugar/classic'); if (!page) return;
  for (const letra of ['', 'large-text']) await seVe(page, ['.prep__launch .btn'], 'preparar la partida', letra);
  await ir(page, '#/inicio');
  await seVe(page, ['.inicio-nd .modal__actions .btn', '.inicio-nd .modal__title'], 'la ventana del día');
  await page.keyboard.press('Escape'); await page.waitForSelector('.modal-backdrop', { state: 'detached', ...ESPERA });
  for (const letra of ['', 'large-text', 'dyslexia']) await seVe(page, ['[data-focus-key="inicio-jugar"]'], 'el inicio', letra);
  await ir(page, '#/planeta/alfa'); for (const letra of ['', 'large-text']) await seVe(page, ['.pl__launch .btn'], 'el planeta', letra);
  await ir(page, '#/reto-diario'); for (const letra of ['', 'large-text']) await seVe(page, ['.rd-hero__go .btn'], 'el reto diario', letra);
  assert.deepEqual(page.fallos, []);
});

test('los resultados: «Jugar otra vez» y sus dos hermanos se ven sin bajar, también con una misión por recoger', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), { client } = ana;
  let q = (await ok(client.post('/api/games', { mode: 'classic', packIds: ['alfa'], difficulty: 1 }))).question;
  for (let fin = false; !fin;) {
    fin = (await ok(client.post('/api/games/current/answer', { answer: correctAnswerFor(q), seq: q.seq }))).finished;
    if (!fin) q = (await ok(client.post('/api/games/current/next', {}))).question;
  }
  const page = await abrir(t, srv, ana, '#/ajustes'); if (!page) return;
  await page.route('**/api/games/last*', async (r) => {
    const res = await r.fetch(), body = await res.json();
    body.result.rewards = { ...body.result.rewards, missions: [{ id: 'd1', name: 'Juega 2 partidas', target: 2, reward: { coins: 40, xp: 30 } }] };
    await r.fulfill({ json: body });
  });
  await page.waitForSelector('.ajustes', ESPERA); await ir(page, '#/resultados'); await page.waitForSelector('.resultados__actions', ESPERA);
  for (let n = 0; n < 60 && (n < 8 || await page.locator('.rewards').count()); n++) { await page.locator('.rewards button').last().click({ timeout: 100 }).catch(() => {}); await page.waitForTimeout(100); }
  for (const letra of ['', 'large-text']) await seVe(page, ['.resultados__actions .btn'], 'los resultados', letra);
  assert.deepEqual(page.fallos, []);
});

test('en la campaña y en el camino de niveles, un clic que se va 12 px sigue siendo un clic; arrastrar, no', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/aventura', { width: 1366, height: 657 }); if (!page) return;
  /** Aprieta en el medio de lo primero que esté a la vista y suelta `px` más allá. */
  const pulsa = async (sel, px) => {
    await page.waitForSelector(sel, ESPERA); await page.waitForTimeout(700);
    // con el ordenador cargado, a los 700 ms aún puede no haber ninguno en su sitio: se espera al primero que se pueda tocar
    const [x, y] = await (await page.waitForFunction((s) => {
      const e = [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, e]; }).find(([a, b, e]) => a > 200 && a < 1100 && e.contains(document.elementFromPoint(a, b)));
      return e && e.slice(0, 2);
    }, sel, ESPERA)).jsonValue();
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + px / 2, y); await page.mouse.move(x + px, y); await page.mouse.up(); await page.waitForTimeout(400);
  };
  await pulsa('.av-node', 60); assert.equal(await page.evaluate(() => location.hash), '#/aventura', 'arrastrar no abre nada');
  await pulsa('.av-node', 12); assert.match(await page.evaluate(() => location.hash), /^#\/planeta\//, 'el planeta se abre');
  await ir(page, '#/niveles'); await pulsa('.niv-road .niv-node__btn', 12); assert.equal(await page.locator('.niv-detail-modal').count(), 1, 'el premio se abre');
  assert.deepEqual(page.fallos, []);
});
