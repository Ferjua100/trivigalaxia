// «Avisar» en un navegador de verdad (docs/AVISOS.md §7): no quita sitio a nada, se maneja con el teclado sin estorbar al juego, avisa, y aguanta lo que
// falla. Dónde sale en las demás pantallas, en avisos-pantallas-navegador.test.js. Pide Playwright (PLAYWRIGHT_DIR); sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_TEXTS } from '../../shared/question-reports.js';
import { SCREENS, avisosDeMentira, contesta, despeja, empieza, persona, servidor, siguiente, unaDeCada } from '../avisos-boton-kit.js';
import { OPTS, abrir } from '../navegador-kit.js';

/** Una partida con esas preguntas (o de elegir), ya abierta. `mentira`: los avisos los contesta la prueba, no el servidor. */
async function partida(t, { ids = null, who = {}, mentira = false, large = false, body, ...opts } = {}) {
  const srv = await servidor(t), all = srv.services.packs.get('mates').questions.filter((q) => q.t === 'multiple' && q.d === 2 && !q.img && !q.snd).map((q) => q.id);
  const ana = await persona(srv, who), page = await abrir(t, srv, ana, '#/inicio', { width: 1366, height: 657, ...opts }); if (!page) return {};
  const falso = mentira ? await avisosDeMentira(page) : null;
  await page.waitForFunction(() => document.querySelector('.view'));
  if (large) await page.evaluate(async () => { (await import('/js/core/settings.js')).settings.set('largeText', true); });
  const asked = ids?.(srv) ?? all.slice(0, 10);
  await empieza(srv, page, asked, body);
  return { srv, ana, page, falso, asked, rows: () => srv.db.prepare('SELECT user_id, question_id, reason FROM question_reports').all() };
}
const button = (page) => page.locator('.qcard .report-btn'), box = (page) => page.locator('.report-box');
const focused = (page) => page.evaluate(() => document.activeElement?.innerText.trim());
const says = (page, text) => page.locator('.toast', { hasText: text }).first().waitFor({ timeout: 5000 });
const off = (srv, on) => srv.services.control.update(null, { reports: on });
const explained = async (page) => { await contesta(page, 'multiple'); await button(page).waitFor(); };

const measure = (page) => page.evaluate(() => {
  const at = (sel) => { const n = [...document.querySelectorAll(sel)].find((one) => one.getClientRects().length); if (!n) return null; const r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); };
  return { explica: at('.qcard__explain'), siguiente: at('.gplay__bottom > .btn'), alto: document.documentElement.scrollHeight, bajado: Math.round(scrollY) };
});
/** Cuánto tapa el recuadro (px²) de cada cosa, y si se sale de la pantalla. */
const covers = (page) => page.evaluate(() => {
  const o = document.querySelector('.report-box').getBoundingClientRect();
  const over = (sel) => [...document.querySelectorAll(sel)].map((n) => n.getBoundingClientRect()).reduce((sum, r) => sum + Math.max(0, Math.min(o.right, r.right) - Math.max(o.left, r.left)) * Math.max(0, Math.min(o.bottom, r.bottom) - Math.max(o.top, r.top)), 0);
  const seen = (sel) => { const n = over(sel); return n < 20 ? 0 : n; };        // un roce de medio píxel de alto no se ve
  return { siguiente: seen('.gplay__bottom > .btn'), buena: seen('.answer.is-correct'), fuera: o.left < 0 || o.top < 0 || o.right > innerWidth || o.bottom > innerHeight };
});

for (const [width, height, large] of [...SCREENS, [1366, 600, true], [390, 844, true]]) test(`${width}×${height}${large ? ' con letra grande' : ''}: en los ocho tipos, todo está donde estaba sin el botón, y el recuadro no tapa ni «Siguiente» ni la buena`, OPTS, async (t) => {
  let list; const { page } = await partida(t, { ids: (srv) => (list = unaDeCada(srv)).map((q) => q.id), mentira: true, width, height, large, ...(width < 1000 && { hasTouch: true }) }); if (!page) return;
  assert.equal(new Set(list.map((q) => q.t)).size, 8);
  for (const q of list) {
    await contesta(page, q.t); const name = `${q.t} ${q.id}`;
    const withIt = await measure(page), touch = await button(page).evaluate((n) => {
      const r = n.getBoundingClientRect(), y = r.top + r.height / 2, x = r.left + r.width / 2, hit = (dy) => n.contains(document.elementFromPoint(x, y + dy));
      let up = 0, down = 0; while (up < 60 && hit(-up - 1)) up++; while (down < 60 && hit(down + 1)) down++;
      return { tall: up + down + 1 >= 43, text: n.innerText.trim() };
    });
    await page.evaluate(() => document.documentElement.classList.add('reports-off')); const without = await measure(page);
    await page.evaluate(() => document.documentElement.classList.remove('reports-off'));
    assert.deepEqual(withIt, without, name);
    assert.deepEqual(touch, { tall: true, text: REPORT_TEXTS.button }, `${name}: 44 px al tocar, y con su nombre`);
    if (!large) assert.ok(withIt.explica[1] >= 0 && withIt.siguiente[1] + withIt.siguiente[3] <= height && withIt.bajado === 0, `${name}: se ve sin bajar`);
    await button(page).click(); await box(page).waitFor();
    assert.deepEqual(await covers(page), { siguiente: 0, buena: 0, fuera: false }, name);
    await page.keyboard.press('Escape'); await siguiente(page);
  }
  assert.deepEqual(page.fallos, []);
});

test('con el teclado: Intro sigue pasando de pregunta; se llega con Tab, se elige con flechas o números y se vuelve a «Siguiente»', OPTS, async (t) => {
  const { page, ana, asked, rows } = await partida(t); if (!page) return;
  await explained(page);
  assert.match(await focused(page), /Siguiente/, 'al aparecer no le quita el foco');
  await page.keyboard.press('Enter');
  await explained(page); assert.equal(await box(page).count(), 0, 'Intro no lo ha abierto');
  await button(page).focus(); await page.keyboard.press('Enter'); await box(page).waitFor();
  assert.equal(await focused(page), 'No la entiendo');
  await page.keyboard.press('ArrowDown'); assert.equal(await focused(page), 'La respuesta está mal');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); assert.equal(await focused(page), 'Otra cosa', 'da la vuelta');
  await page.keyboard.press('Tab'); assert.equal(await focused(page), 'No la entiendo', 'Tab no se sale');
  await page.keyboard.press('Escape'); assert.equal(await box(page).count(), 0);
  assert.equal(await page.locator('.modal').count(), 0, 'Escape no ha abierto la pausa');
  assert.equal(await focused(page), REPORT_TEXTS.button, 'el foco vuelve al botón');
  await page.keyboard.press('Enter'); await box(page).waitFor(); await page.keyboard.press('2');
  await says(page, REPORT_TEXTS.thanks);
  assert.deepEqual(rows(), [{ user_id: ana.id, question_id: asked[1], reason: 'respuesta-mal' }]);
  assert.equal(await button(page).innerText(), 'Avisada'); assert.equal(await button(page).getAttribute('aria-disabled'), 'true');
  assert.match(await focused(page), /Siguiente/); assert.ok(await page.locator('.is-explained').count(), 'sigue en la misma pregunta');
  await page.keyboard.press('Enter'); await page.waitForSelector('.gplay .qcard:not(.is-explained)');
  assert.deepEqual(page.fallos, []);
});

test('con el ratón: se cierra tocando fuera o el botón; con Intro apretado no se manda nada', OPTS, async (t) => {
  const { page, rows } = await partida(t); if (!page) return;
  await explained(page);
  await button(page).click(); await box(page).waitFor(); await button(page).click(); assert.equal(await box(page).count(), 0);
  await button(page).click(); await box(page).waitFor(); await page.mouse.click(30, 400); assert.equal(await box(page).count(), 0);
  await button(page).focus(); await page.keyboard.down('Enter'); await page.keyboard.down('Enter'); await page.keyboard.down('Enter'); await page.keyboard.up('Enter');
  assert.equal(await box(page).count(), 1); await page.waitForTimeout(300); assert.deepEqual(rows(), []);
  await box(page).getByText('Otra cosa').click(); await says(page, REPORT_TEXTS.thanks); assert.equal(rows()[0].reason, 'otra');
  assert.deepEqual(page.fallos, []);
});

test('sin conexión se dice y se puede repetir; el tope y el repetido, con sus palabras; la partida ni se entera', OPTS, async (t) => {
  const { page, falso } = await partida(t, { mentira: true }); if (!page) return;
  const tell = async () => { await button(page).click(); await box(page).getByText('No la entiendo').click(); };
  await explained(page);
  falso.responde = () => ({ abort: true });
  await tell(); await says(page, REPORT_TEXTS.failed); assert.equal(await button(page).innerText(), REPORT_TEXTS.button);
  falso.responde = () => ({ status: 429, body: { error: { code: 'rate_limited', message: REPORT_TEXTS.limit, details: { reason: 'daily_limit' } } } });
  await tell(); await says(page, REPORT_TEXTS.limit);
  falso.responde = () => ({ status: 200, body: { ok: true, already: true } });
  await tell(); await says(page, REPORT_TEXTS.already); assert.equal(await button(page).innerText(), 'Avisada');
  assert.equal(falso.avisos.length, 3);
  await siguiente(page); await explained(page);
  falso.responde = () => ({ status: 403, body: { error: { code: 'locked', message: REPORT_TEXTS.off, details: { reason: 'reports_off' } } } });
  await tell(); await says(page, REPORT_TEXTS.off); await button(page).waitFor({ state: 'hidden' });
  await siguiente(page); await page.waitForSelector('.gplay .qcard:not(.is-explained)');
  assert.deepEqual(page.fallos, []);
});

test('el interruptor del profe lo quita y lo pone al momento, también con el recuadro abierto', OPTS, async (t) => {
  const { page, srv, rows } = await partida(t); if (!page) return;
  await explained(page); await button(page).click(); await box(page).waitFor();
  off(srv, false);
  await box(page).waitFor({ state: 'detached', timeout: 5000 }); await button(page).waitFor({ state: 'hidden' });
  await siguiente(page); await contesta(page, 'multiple'); assert.equal(await button(page).isVisible(), false);
  off(srv, true); await button(page).waitFor({ timeout: 5000 });
  assert.deepEqual(rows(), []); assert.deepEqual(page.fallos, []);
});

test('en Contrarreloj no sale con el reloj corriendo; al final, en cada pregunta, y la avisada lo dice en las dos pestañas', OPTS, async (t) => {
  const { page, srv, rows } = await partida(t, { body: { mode: 'timeattack' }, width: 390, height: 844 }); if (!page) return;
  for (let n = 0; n < 3; n += 1) {
    await page.locator('.answers .answer:not(.is-disabled):visible').first().waitFor(); await page.waitForTimeout(700);
    if (n === 2) srv.advanceTime(600_000);
    await page.locator('.answers .answer:visible').first().click(); await page.waitForTimeout(400);
    assert.equal(await page.locator('.gplay .report-btn').count(), 0); await page.waitForTimeout(1100);
  }
  await page.locator('.resultados__q').first().waitFor({ timeout: 20_000 });
  await despeja(page);
  const all = page.locator('.resultados__q:visible'), n = await all.count();
  assert.ok(n >= 1); assert.equal(await all.locator('.report-btn.is-compact').count(), n);
  await all.first().locator('.report-btn').click(); await box(page).getByText('No la entiendo').click(); await says(page, REPORT_TEXTS.thanks);
  assert.equal(rows().length, 1);
  await page.getByRole('tab', { name: /^Todas/ }).click();
  assert.equal(await page.locator('.resultados__q:visible .report-btn[aria-disabled]').count(), 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(page.fallos, []);
});

// ───────── con cuenta de profe ─────────
const teacher = { who: { teacher: true } }, act = (page, id) => page.locator(`.report-box [data-act=${id}]`);

test('profe: edita sin salir de la partida, y apaga y enciende con confirmación; con el interruptor apagado, igual', OPTS, async (t) => {
  const { page, srv, asked } = await partida(t, teacher); if (!page) return;
  off(srv, false);
  await explained(page); await button(page).click(); await act(page, 'editar').waitFor();
  assert.equal(await box(page).getByText('La respuesta está mal').isVisible(), false, 'con el interruptor apagado no hay motivos');
  off(srv, true); await box(page).getByText('La respuesta está mal').waitFor();
  await act(page, 'apagar').click(); assert.equal(await focused(page), 'Cancelar', 'un Intro de más no apaga nada');
  await act(page, 'no').click(); assert.equal(srv.services.questions.isOff(asked[0]), false);
  await act(page, 'apagar').click(); await act(page, 'si').click(); await says(page, 'Apagada. Ya no saldrá más.');
  assert.equal(srv.services.questions.isOff(asked[0]), true);
  await button(page).click(); await act(page, 'apagar').filter({ hasText: 'Encenderla' }).click(); await says(page, 'Encendida.');
  assert.equal(srv.services.questions.isOff(asked[0]), false);
  await button(page).click(); await act(page, 'editar').click();
  await page.locator('.avp-ed-modal').waitFor({ timeout: 10_000 }); assert.match(page.url(), /#\/partida/);
  await page.locator('.avp-ed-modal [data-act=cancelar]').click(); await page.locator('.avp-ed-modal').waitFor({ state: 'detached' });
  await siguiente(page); await page.waitForSelector('.gplay .qcard:not(.is-explained)');
  assert.deepEqual(page.fallos, []);
});

test('profe: si no se puede apagar, se dice en el recuadro; si otro la ha tocado, se sigue con la de ahora; y el aviso, si quiere', OPTS, async (t) => {
  const { page, falso } = await partida(t, { ...teacher, mentira: true }); if (!page) return;
  const normal = falso.item; let answer = { status: 409, body: { error: { code: 'conflict', message: 'No se puede apagar: a este planeta le quedarían muy pocas.', details: { reason: 'too_few' } } } };
  falso.item = (id, what, sent) => (what === 'off' ? answer : normal(id, what, sent));
  await explained(page); await button(page).click(); await act(page, 'apagar').click(); await act(page, 'si').click();
  await page.locator('.report-box__error', { hasText: 'muy pocas' }).waitFor();
  answer = { status: 409, body: { error: { code: 'conflict', message: 'Otro profe acaba de cambiar esta pregunta.', details: { reason: 'changed_meanwhile', item: { id: 'x', state: 'changed', version: 'v2' } } } } };
  await act(page, 'si').click(); await page.locator('.report-box__error', { hasText: 'Otro profe' }).waitFor();
  answer = { status: 200, body: { item: { id: 'x', state: 'off', version: 'v3' } } };
  await act(page, 'si').click(); await says(page, 'Apagada.');
  assert.deepEqual(falso.profe.filter(([, , what]) => what === 'off').map(([, , , sent]) => sent), [{ version: 'v1', off: true }, { version: 'v1', off: true }, { version: 'v2', off: true }]);
  await button(page).click(); await box(page).getByText('No la entiendo').click(); await says(page, 'Avisada.');
  assert.equal(await button(page).innerText(), REPORT_TEXTS.button, 'para el profe sigue sirviendo');
  assert.deepEqual(page.fallos, []);
});

test('de un paquete de profe: el suyo se edita en su editor, el de otro solo se avisa; y lo que no es de un planeta no lleva botón', OPTS, async (t) => {
  const srv = await servidor(t, {}), profe = await persona(srv, { teacher: true }), page = await abrir(t, srv, profe, '#/ayuda'); if (!page) return;
  const falso = await avisosDeMentira(page); await page.waitForFunction(() => document.querySelector('.view'));
  falso.item = (id) => (id === 'custom:12:345' ? { status: 200, body: { item: { id, custom: true, state: 'original', version: 'v', editPath: '#/paquetes/12?pregunta=345' } } } : { status: 404, body: { error: { code: 'not_found', message: 'No existe.' } } });
  const nulls = await page.evaluate(async () => {
    const { ReportButton } = await import('/js/ui/question-report.js'), host = document.createElement('div'); host.id = 'prueba'; host.style.cssText = 'position:fixed;left:40%;top:60%;z-index:9';
    for (const questionId of ['custom:12:345', 'custom:99:1']) host.append(ReportButton({ questionId, packId: 'custom:12' })); document.querySelector('.view').append(host);
    return [ReportButton({ questionId: 'calc:3:1', packId: 'calculo' }), ReportButton({ questionId: 'fix:3:1', packId: 'mates' }), ReportButton({}), ReportButton({ questionId: undefined, compact: true })];
  });
  assert.deepEqual(nulls, [null, null, null, null]);
  await page.locator('#prueba .report-btn').first().click(); await act(page, 'paquete').waitFor();
  assert.deepEqual(await act(page, 'paquete').evaluate((n) => [n.getAttribute('href'), n.target]), ['#/paquetes/12?pregunta=345', '_blank']); assert.equal(await act(page, 'apagar').count(), 0);
  await page.keyboard.press('Escape'); await page.locator('#prueba .report-btn').last().click(); await box(page).getByText('Es del paquete de otro profe.').waitFor();
  assert.equal(await act(page, 'editar').count(), 0); await box(page).getByText('Otra cosa').click(); await says(page, 'Avisada.');
  assert.deepEqual(falso.avisos, [{ questionId: 'custom:99:1', reason: 'otra' }]); assert.deepEqual(page.fallos, []);
});
