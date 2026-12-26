// El editor de paquetes en un navegador de verdad: tocar el mapa, poner el reloj y pagar se crean HACIÉNDOLOS (docs/CLIENT.md, «/paquetes»). Con los
// mapas del juego. Sin Playwright se salta (PLAYWRIGHT_DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { clock, packOf, pay, questionsOf, rightFor, wrongFor } from '../editor-kit.js';
import { startTestServer } from '../helpers.js';
import { abrir, OPTS } from '../navegador-kit.js';
import { startOnlineServer, waitPhase, waitRoom } from '../rt-kit.js';

const CONTENT_DIR = fileURLToPath(new URL('../../content', import.meta.url)), PHONE = { width: 390, height: 844, hasTouch: true, isMobile: true };
const tapIn = (n, change = {}) => ({ d: 1, t: 'tap', q: `Toca el sitio ${n}`, map: 'espana-comunidades', a: ['aragon', 'galicia', 'andalucia'][n - 1], ...change });

async function editor(t, questions = [], opts = {}) {
  const srv = await startTestServer({ config: { CONTENT_DIR } }); t.after(() => srv.close());
  const profe = await srv.registerUser({ teacher: true }), pack = await packOf(profe, questions);
  await profe.client.post('/api/me/flags', { key: 'customPacksIntroSeen', value: true });
  const page = await abrir(t, srv, profe, `#/paquetes/${pack.id}`, opts); if (!page) return null;
  page.setDefaultTimeout(20_000);
  if (opts.large) await page.evaluate(() => document.documentElement.classList.add('large-text'));
  await page.waitForSelector(questions.length ? '.pqe-row__main' : '.pqe-types');
  const by = (name) => page.locator(`[data-pqe="${name}"]:visible`).first();
  return {
    page, by, saved: () => questionsOf(profe, pack), type: (kind) => page.locator(`.pqe-type[data-t=${kind}]`).click(),
    text: () => page.locator('.pqe-form__q textarea').inputValue(), told: () => page.locator('.pqe-form__x textarea').inputValue(),
    async save(count) { await by('guardar-otra').click(); await page.waitForFunction((n) => document.querySelectorAll('.pqe-row:not(.pqe-row--draft)').length === n, count); },
  };
}
/** El dedo o el ratón encima de una zona, donde de verdad está dibujada. */
async function touch(page, key, { map = 'espana-comunidades', root = '.pqm-board' } = {}) {
  await page.waitForTimeout(450);      // que la página acabe de colocarse
  const at = await page.evaluate(async ([id, zone, box]) => {
    const { maps } = await (await fetch('/api/custom-maps')).json(), { x, y } = maps.find((m) => m.id === id).zones.find((z) => z.key === zone);
    const svg = document.querySelector(`${box} .tmap__svg`), p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y };
  }, [map, key, root]);
  await page.mouse.click(at.x, at.y);
}
const chips = (page) => page.locator('.pqm-chip').allInnerTexts().then((all) => all.map((text) => text.replace(/[^\p{L} ]/gu, '').trim()));

test('las tres se crean haciéndolas: el enunciado sale solo, se guardan y la lista las enseña', OPTS, async (t) => {
  const e = await editor(t); if (!e) return; const { page } = e;
  assert.equal(await page.locator('.pqe-type').count(), 8);

  await e.type('tap'); await page.locator('.pqm-all').click();
  await page.locator('.pqm-modal .pqe-search__input').fill('teruel'); await page.waitForFunction(() => document.querySelectorAll('.pqm-item').length === 1);
  assert.match(await page.locator('.pqm-item').innerText(), /Provincias/, 'también se busca por lo que hay dentro del mapa');
  await page.locator('.pqm-modal .pqe-search__input').fill('comunidades'); await page.locator('.pqm-item', { hasText: 'Comunidades' }).first().click();
  await page.waitForSelector('.pqm-board .tmap__svg'); await touch(page, 'aragon'); await page.waitForSelector('.pqm-chip');
  assert.deepEqual(await chips(page), ['Aragón']); assert.equal(await e.text(), 'Toca Aragón.'); assert.match(await e.told(), /Aragón está al norte/);
  await touch(page, 'galicia'); await page.waitForFunction(() => document.querySelectorAll('.pqm-chip').length === 2);
  assert.equal(await e.text(), 'Toca Aragón o Galicia.');
  await touch(page, 'galicia'); await page.waitForFunction(() => document.querySelectorAll('.pqm-chip').length === 1);
  await page.locator('.pqe-form__q textarea').fill('¿Dónde está Zaragoza?');
  await touch(page, 'madrid'); await page.waitForFunction(() => document.querySelectorAll('.pqm-chip').length === 2);
  assert.equal(await e.text(), '¿Dónde está Zaragoza?', 'lo que se escribe a mano no se cambia solo');
  await touch(page, 'madrid'); assert.equal(await page.locator('[data-pqe=imagen]:visible').count(), 0, 'sobre un mapa no cabe otra imagen');
  await e.save(1);
  assert.equal(await page.locator('.pqm-board .tmap__svg').count(), 1, 'la siguiente empieza en el mismo mapa'); assert.deepEqual(await chips(page), []);

  await e.type('clock'); const hour = page.locator('.pqh-hour input'), short = page.locator('.pqh .clk__slider--short'), long = page.locator('.pqh .clk__slider--long');
  await short.focus(); for (let n = 0; n < 4; n++) await page.keyboard.press('ArrowUp');
  await long.focus(); for (let n = 0; n < 7; n++) await page.keyboard.press('ArrowUp');
  assert.equal(await hour.inputValue(), '4:35', 'moviendo las agujas con el teclado'); assert.equal(await e.text(), 'Pon el reloj a las cinco menos veinticinco.');
  await hour.fill('7:15'); assert.equal(await e.text(), 'Pon el reloj a las siete y cuarto.'); assert.equal(/^en el 3/.test(await long.getAttribute('aria-valuetext')), true, 'y al escribir se mueven las agujas');
  await e.save(2);

  await e.type('pay'); const price = page.locator('.pqp-price input').first(); await price.fill('0,87'); await page.locator('.pqp-presets button', { hasText: /^Monedas$/ }).click();
  await page.waitForFunction(() => /no se puede pagar/.test(document.querySelector('.pqp-way')?.textContent)); assert.equal(await e.text(), '', 'lo que no se puede pagar no se propone');
  await price.fill('3,40'); await page.waitForFunction(() => /Se puede/.test(document.querySelector('.pqp-way').textContent));
  assert.match(await e.text(), /3,40 €/); await e.save(3);

  const saved = await e.saved();
  assert.deepEqual(saved.map((q) => [q.t, q.a]), [['tap', ['aragon']], ['clock', ['7:15']], ['pay', 340]]);
  assert.deepEqual(await page.locator('.pqe-row:not(.pqe-row--draft) .pqe-row__kind').evaluateAll((all) => all.map((n) => n.lastChild.textContent)), ['Mapa', 'Reloj', 'Pagar']);
  assert.match((await page.locator('.pqe-row__ans').allInnerTexts()).join('|'), /Aragón\|.*siete y cuarto\|.*3,40 €/is);
  assert.equal(await page.locator('.pqe-row__pic.is-task svg').count() >= 3, true, 'cada una con su dibujito'); assert.deepEqual(page.fallos, []);
});

test('contar minutos, dar el cambio y varias horas: lo que se guarda es lo que se ha puesto', OPTS, async (t) => {
  const e = await editor(t); if (!e) return; const { page } = e;
  await e.type('clock'); await page.getByRole('radio', { name: 'Contar minutos' }).click();
  await page.locator('.pqh-hour input').fill('3:30'); await page.locator('.pqh-shift__n input').fill('25');
  assert.equal(await e.text(), 'Son las tres y media. Pon la hora que será dentro de 25 minutos.');
  await page.locator('.pqh-shift__way [role=radio]', { hasText: 'Antes' }).click(); assert.match(await e.text(), /era hace 25 minutos/); await e.save(1);
  await page.getByRole('radio', { name: 'Poner una hora' }).click(); await page.locator('.pqh-faces [role=radio]', { hasText: '24' }).click();
  await page.locator('.pqh-hour input').fill('16:32'); assert.match(await page.locator('.pqh-steps [aria-checked=true]').innerText(), /^1/, 'para poner las 16:32 hay que ir de minuto en minuto');
  await e.save(2);
  await e.type('pay'); await page.locator('.pqp-mode [role=radio]', { hasText: 'cambio' }).click();
  await page.locator('.pqp-price input').nth(0).fill('2,60'); await page.locator('.pqp-price input').nth(1).fill('5'); assert.match(await e.text(), /cambio/); await e.save(3);
  const [back, digital, change] = await e.saved();
  assert.deepEqual([back.base, back.shift, back.a], ['3:30', -25, ['3:05']]);
  assert.deepEqual([digital.face, digital.step, digital.a], ['digital24', 1, ['16:32']]);
  assert.deepEqual([change.cost, change.paid, change.a], [260, 500, 240]); assert.deepEqual(page.fallos, []);
});

test('el borrador aguanta una recarga y los fallos salen junto a su campo', OPTS, async (t) => {
  const e = await editor(t); if (!e) return; const { page } = e;
  await e.type('tap'); await page.locator('.pqm-pick').first().click(); await page.waitForSelector('.pqm-board .tmap__svg'); await touch(page, 'aragon'); await page.waitForSelector('.pqm-chip'); await page.waitForTimeout(900);
  page.on('dialog', (d) => d.accept()); await page.reload(); await page.waitForSelector('.pqm-chip');
  assert.deepEqual([await chips(page), await e.text()], [['Aragón'], 'Toca Aragón.']);
  await page.waitForSelector('.pqm-board .tmap__svg'); await touch(page, 'aragon'); await page.waitForFunction(() => !document.querySelector('.pqm-chip'));
  await page.locator('.pqe-form__q textarea').fill('Toca algo'); await e.by('guardar').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.pqm [role=alert], .pqm .field__error, .pqm .pqe-form__error')].some((n) => n.getClientRects().length && n.textContent.trim()));
  await e.type('clock'); await page.locator('.pqh-hour input').fill('25:80'); await e.by('guardar').click();
  await page.waitForFunction(() => document.querySelector('.pqh-hour input').getAttribute('aria-invalid') === 'true' && document.activeElement.closest('.pqh-hour'));
  await e.type('pay'); await page.locator('.pqp-price input').first().fill('mucho'); await e.by('guardar').click();
  await page.waitForFunction(() => document.querySelector('.pqp-price input').getAttribute('aria-invalid') === 'true');
  assert.equal((await e.saved()).length, 0); assert.deepEqual(page.fallos, []);
});

test('equivocarse: el foco va a lo que falla, el aviso del mapa se ve en el móvil y nada se dice dos veces', OPTS, async (t) => {
  const e = await editor(t, [], PHONE); if (!e) return; const { page } = e;
  const alerts = () => page.locator('.pqe-form .field__error:visible, .pqe-form [role=alert]:visible').allInnerTexts().then((all) => all.map((text) => text.trim()).filter(Boolean));
  await e.type('clock'); await page.locator('.pqh-hour input').fill('25:80'); await e.by('guardar').click();
  await page.waitForFunction(() => document.activeElement.closest('.pqh-hour')); assert.doesNotMatch((await alerts()).join('|'), /pregunta/i, 'el enunciado sale solo al arreglar la hora: no se pide');
  await page.getByRole('radio', { name: 'Contar minutos' }).click(); await page.locator('.pqh-hour input').fill('3:30'); await page.locator('.pqh-shift__n input').fill('7');
  assert.match(await page.locator('.pqh-steps [aria-checked=true]').innerText(), /^1/, 'para llegar a las 3:37 hay que ir de minuto en minuto');
  await page.locator('.pqh-shift__n input').fill('999'); await e.by('guardar').click(); await page.waitForTimeout(500); const said = await alerts(); assert.equal(new Set(said).size, said.length, said.join('|'));
  await page.locator('.pqh-shift__way [role=radio]', { hasText: 'Antes' }).click(); await page.locator('.pqh-shift__n input').fill('-20'); assert.match(await e.text(), /hace 20 minutos/);

  await e.type('pay'); await page.locator('.pqp-price input').first().fill('3,40'); await page.locator('.pqp-presets button', { hasText: 'Vaciar' }).click();
  await page.waitForFunction(() => /vacío/.test(document.querySelector('.pqp').innerText)); assert.doesNotMatch(await page.locator('.pqp').innerText(), /Se puede/);

  await e.type('tap'); await page.locator('.pqm-pick').first().click(); await page.waitForSelector('.pqm-board .tmap__svg'); await page.locator('.pqe-form__q textarea').fill('Toca algo'); await e.by('guardar').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.pqm [role=alert], .pqm .field__error, .pqm .pqe-form__error')].some((n) => { const b = n.getBoundingClientRect(); return n.textContent.trim() && b.height && b.top >= 0 && b.bottom <= innerHeight - 60; }));
  assert.equal((await e.saved()).length, 0); assert.deepEqual(page.fallos, []);
});

test('abrir, cambiar, duplicar, ordenar, buscar y borrar las que ya están guardadas', OPTS, async (t) => {
  const e = await editor(t, [tapIn(1), clock(4), pay(3), tapIn(2)]); if (!e) return; const { page } = e, row = (n) => page.locator('.pqe-row:not(.pqe-row--draft)').nth(n);
  for (const [n, sel] of [[1, '.pqh .clk'], [2, '.pqp-tile'], [0, '.pqm-board .tmap__svg']]) { await row(n).locator('.pqe-row__main').click(); await page.waitForSelector(sel); }
  assert.equal(await page.locator('.modal').count(), 0, 'abrirlas sin tocar nada no pregunta si se guarda'); assert.deepEqual(await chips(page), ['Aragón']);
  await touch(page, 'madrid'); await page.waitForFunction(() => document.querySelectorAll('.pqm-chip').length === 2); await e.by('guardar').click();
  for (let n = 0; n < 50 && (await e.saved())[0].a.length < 2; n++) await page.waitForTimeout(100);
  assert.deepEqual((await e.saved())[0].a.sort(), ['aragon', 'madrid']); assert.equal(await e.text(), 'Toca el sitio 1', 'su enunciado se queda');
  await row(1).locator('.pqe-row__main').click(); await page.waitForSelector('.pqh .clk'); await page.locator('.pqe-row.is-selected [data-pqe=bajar]').click();
  for (let n = 0; n < 50 && (await e.saved())[1].t !== 'pay'; n++) await page.waitForTimeout(100);
  assert.deepEqual((await e.saved()).map((q) => q.t), ['tap', 'pay', 'clock', 'tap']);
  await page.locator('.pqe-list .pqe-search__input').fill('galicia'); await page.waitForFunction(() => document.querySelectorAll('.pqe-row:not(.pqe-row--draft)').length === 1);
  await page.locator('.pqe-search__clear').click(); await page.waitForFunction(() => document.querySelectorAll('.pqe-row:not(.pqe-row--draft)').length === 4);
  await row(1).locator('.pqe-row__main').click(); await page.waitForSelector('.pqp-tile'); await page.locator('.pqe-row.is-selected [data-pqe=duplicar]').click();
  await page.waitForFunction(() => /3,40/.test(document.querySelector('.pqp-price input')?.value)); await page.locator('.pqp-price input').first().fill('4,20'); await page.locator('.pqe-form__q textarea').fill('Otra compra'); await e.save(5);
  assert.equal((await e.saved()).filter((q) => q.t === 'pay' && [340, 420].includes(q.a)).length, 2); assert.deepEqual(page.fallos, []);
});

test('«Probar» es la pregunta de verdad: se contesta y se corrige', OPTS, async (t) => {
  const e = await editor(t, [tapIn(1), clock(1, { a: '1:00' }), pay(2, { a: '2', purse: '1x2e+2x1e' }), clock(5), pay(4)]); if (!e) return; const { page } = e, seen = new Set();
  await e.by('probar').click();
  for (let n = 0; n < 5; n++) {
    await page.waitForFunction(() => document.querySelector('.gplay .fmt__check') && !document.querySelector('.gplay .fmt.is-revealed'));
    const kind = /fmt--(\w+)/.exec(await page.locator('.gplay .fmt').last().getAttribute('class'))[1]; seen.add(kind); await page.waitForTimeout(400);
    if (kind === 'tap') await touch(page, 'aragon', { root: '.gplay' });
    if (kind === 'clock') { await page.locator('.gplay .clk__slider--short').focus(); await page.keyboard.press('ArrowUp'); }
    if (kind === 'pay') await page.locator('.gplay .pay__piles button').first().click();
    await page.locator('.gplay .fmt__check').last().click(); await page.waitForSelector('.gplay .fmt.is-revealed');
    if (kind === 'tap') assert.match(await page.locator('.gplay .tmap__verdict').innerText(), /Aragón/);
    await page.waitForTimeout(500); await page.getByRole('button', { name: /Siguiente|Ver|Terminar/ }).last().click(); await page.waitForTimeout(400);
  }
  assert.deepEqual([...seen].sort(), ['clock', 'pay', 'tap']); assert.deepEqual(page.fallos, []);
});

for (const [name, opts] of [['en el móvil', PHONE], ['en el móvil con letra grande', { ...PHONE, large: true }], ['en una pantalla estrecha de ordenador con letra grande', { width: 1024, height: 700, large: true }]]) {
  test(`${name}: todo cabe a lo ancho y los botones se aciertan`, OPTS, async (t) => {
    const e = await editor(t, [], opts); if (!e) return; const { page } = e, bad = [];
    const fits = async (what) => {
      await page.waitForTimeout(350);
      bad.push(...await page.evaluate((label) => {
        const form = document.querySelector('.pqe-form'), box = form.getBoundingClientRect(), out = [];
        for (const n of form.querySelectorAll('button, input, textarea, select, [role=radio], .pqe-form__label, .pqh-words, .pqp-way')) {
          const b = n.getBoundingClientRect(); if (!b.width || n.closest('.sr-only, [inert]') || getComputedStyle(n).opacity === '0' || n.matches('.sr-only, input[type=radio], input[type=checkbox]')) continue;
          if (b.left < box.left - 3 || b.right > box.right + 3) out.push(`${label}: se sale ${n.className || n.tagName} (${Math.round(b.left)}-${Math.round(b.right)} de ${Math.round(box.left)}-${Math.round(box.right)})`);
          if (n.tagName === 'BUTTON' && !n.disabled && Math.min(b.width, b.height) < 24) out.push(`${label}: pequeño ${n.className} ${Math.round(b.width)}×${Math.round(b.height)}`);
        }
        for (const n of form.querySelectorAll('summary, button, .pqe-form__switch')) {
          const b = n.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; if (!b.width || n.closest('.sr-only, [inert], .tmap-box') || n.disabled) continue;
          const hit = document.elementsFromPoint(x, y)[0]; if (hit && !hit.closest('.pqe-form__foot, .pqe-bar') && form.contains(hit) && !n.contains(hit) && !hit.contains(n)) out.push(`${label}: ${n.className || n.tagName} tapado por ${hit.className?.baseVal ?? hit.className}`);
        }
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`${label}: la página se desplaza de lado`);
        return out;
      }, what));
    };
    await fits('tipos'); await e.type('tap'); await page.waitForSelector('.pqm-pick .tmap__svg'); await fits('mapas');
    await page.locator('.pqm-pick').first().click(); await page.waitForSelector('.pqm-board .tmap__svg'); await page.locator('.pqm .pqm-list summary').first().click(); await page.locator('.pqm-zone').first().click(); await fits('mapa');
    await e.type('clock'); await page.locator('.pqh-hour input').fill('16:35'); await fits('reloj');
    for (const face of ['Romanos', 'Digital', '24']) { await page.locator('.pqh-faces [role=radio]', { hasText: face }).first().click(); await fits(`reloj ${face}`); }
    await page.getByRole('radio', { name: 'Contar minutos' }).click(); await fits('contar');
    await e.type('pay'); await page.locator('.pqp-price input').first().fill('13,40'); await page.locator('.pqp-presets button', { hasText: 'Billetes y monedas' }).click(); await fits('pagar');
    await page.locator('.pqp-mode [role=radio]', { hasText: 'cambio' }).click(); await fits('cambio');
    assert.deepEqual([...new Set(bad)], []); assert.deepEqual(page.fallos, []);
  });
}

test('importar: la plantilla que se descarga trae los ocho tipos y entra entera', OPTS, async (t) => {
  const e = await editor(t); if (!e) return; const { page } = e;
  const csv = await page.evaluate(async () => (await import('/js/views/paquetes/importar.js')).csvTemplate());
  await e.by('importar').click(); await page.locator('.pq-imp__area').fill(csv); await page.getByRole('button', { name: 'Comprobar' }).last().click();
  await page.waitForSelector('.pq-imp__row'); const rows = (await page.locator('.pq-imp__row').allInnerTexts()).join('\n');
  for (const line of [/Tocar el mapa · Correcta: Aragón/, /Poner el reloj · Correcta: Las cuatro y media/, /Pagar · Correcta: 3,40 €/]) assert.match(rows, line);
  await page.getByRole('button', { name: /^Importar las/ }).click(); await page.waitForFunction(() => document.querySelectorAll('.pqe-row:not(.pqe-row--draft)').length === 10);
  assert.equal(new Set((await e.saved()).map((q) => q.t)).size, 8);
  const body = await page.evaluate(async () => (await import('/js/views/paquetes/importar.js')).JSON_EXAMPLE); assert.equal(new Set((body.questions ?? body).map((q) => q.t)).size, 8); assert.deepEqual(page.fallos, []);
});

test('en la pizarra del modo clase y en su informe se ven como las del juego', OPTS, async (t) => {
  const srv = await startOnlineServer({ config: { CONTENT_DIR }, timings: { secondMs: 3000, revealMs: 30_000 } }); t.after(() => srv.close());
  const profe = await srv.player({ teacher: true, formats: 3 }), pack = await packOf(profe, [1, 2].flatMap((n) => [tapIn(n, { x: 'Explicación del sitio.' }), clock(n), pay(n)])), saved = await questionsOf(profe, pack), seen = new Set(), DRAWN = { tap: '.tmap__svg', clock: '.clk', pay: '.pay__purse' };
  profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 30, packIds: [`custom:${pack.id}`] } });
  const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby'), pupils = [];
  for (const name of ['Lucía', 'Marcos']) { const { ws } = await srv.guest(true, { formats: 3 }); ws.send({ t: 'room_join', code, name }); await waitRoom(ws, (room) => room.code === code); pupils.push(ws); }
  const page = await abrir(t, srv, profe, `#/clase/${code}`); if (!page) return; page.setDefaultTimeout(20_000);
  await page.getByRole('button', { name: /Empezar|Comenzar/ }).first().click();
  for (let index = 0; index < 5; index++) {
    const { room: { round: { question } } } = await waitPhase(pupils[0], 'question', index, 30_000); seen.add(question.t);
    await page.waitForFunction(([q, sel]) => document.querySelector('.clase-play')?.closest('body').innerText.includes(q) && document.querySelector(`.clase-play ${sel}`)?.getClientRects().length, [question.q, DRAWN[question.t]]);
    assert.equal(await page.getByText('Explicación').filter({ visible: true }).count(), 0, 'antes de corregir no se dice nada');
    pupils[0].send({ t: 'answer', index, answer: rightFor(question, saved) }); pupils[1].send({ t: 'answer', index, answer: wrongFor(question, saved) });
    await waitPhase(pupils[0], 'reveal', index); await page.waitForFunction(() => document.body.innerText.includes('Explicación'));
    const passed = () => page.waitForFunction((k) => document.body.innerText.match(/Pregunta\s+(\d)/)?.[1] === String(k), index + 2, { timeout: 1500 }).then(() => true, () => false);
    for (let n = 0; index < 4 && n < 4 && !await passed(); n++) await page.keyboard.press('Space');
  }
  assert.ok(seen.size >= 2);
  await page.locator('body').press('Space'); await waitPhase(pupils[0], 'finished', undefined, 30_000); const reportId = (await profe.client.get('/api/class-reports')).body.reports[0].id;
  await page.goto('about:blank'); await page.goto(`${srv.url}/#/clase?informe=${reportId}`); await page.getByText(/(Toca el sitio|Pon el reloj número|Paga la compra número) \d/).first().waitFor();
  assert.ok(await page.locator('.clk-thumb, .hnd-thumb, .tmap-thumb, .tmap__svg, .clk, .piece').count(), 'en el informe, con su dibujo'); assert.deepEqual(page.fallos, []);
});

test('un paquete de antes, en solo lectura, enseña las tres con su dibujo y su respuesta', OPTS, async (t) => {
  const srv = await startTestServer({ config: { CONTENT_DIR } }); t.after(() => srv.close());
  const ana = await srv.registerUser({ teacher: true }); await packOf(ana, [tapIn(1), clock(4), pay(3)]); srv.services.users.setTeacher(ana.id, false);
  const page = await abrir(t, srv, ana, '#/paquetes'); if (!page) return;
  await page.getByRole('button', { name: /^Ver las preguntas/ }).click(); await page.waitForSelector('.pq-read li .tmap__svg');
  const lines = await page.locator('.pq-read li').allInnerTexts();
  assert.match(lines[0], /Aragón/); assert.match(lines[1], /cinco menos veinticinco/); assert.match(lines[2], /3,40 €/); assert.deepEqual(page.fallos, []);
});
