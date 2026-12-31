// Las preguntas avisadas en un navegador de verdad (docs/AVISOS.md §8), con el contenido del juego: el profe las edita, las apaga y las vuelve a encender, y a los
// alumnos les sale lo nuevo. Sin Playwright se salta (PLAYWRIGHT_DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { rightAnswer } from '../../shared/formats.js';
import { REPORT_LIMITS } from '../../shared/question-reports.js';
import { report, teacherApi } from '../avisos-kit.js';
import { startTestServer } from '../helpers.js';
import { abrir, OPTS } from '../navegador-kit.js';
import { newPack } from '../paquetes-kit.js';
import { ok } from '../solo-kit.js';

const CONTENT_DIR = fileURLToPath(new URL('../../content', import.meta.url)), LIST = '#/panel/preguntas';
const SIZES = [[1366, 657], [1366, 600], [1280, 585], [820, 1180], [390, 844]];
const plain = (q) => !q.img && !q.snd && !q.li && !q.ri && !q.oi && q.d === 1;

async function start(t) {
  const srv = await startTestServer({ packs: [], config: { CONTENT_DIR } });
  t.after(() => srv.close());
  const profe = await srv.registerUser({ teacher: true }), ana = await srv.registerUser({ grade: 3 }), leo = await srv.registerUser({ grade: 3 });
  for (const who of [profe, ana, leo]) srv.db.prepare('UPDATE users SET flags = ? WHERE id = ?').run(JSON.stringify({ tutorialDone: true, onlineIntroSeen: true, customPacksIntroSeen: true }), who.id);
  const all = srv.services.packs.published().flatMap(({ id, questions }) => questions.map((q) => ({ ...q, packId: id })));
  return { srv, profe, ana, leo, api: teacherApi(profe), find: (t2, test2 = () => true) => all.find((q) => q.t === t2 && plain(q) && test2(q)), now: (id) => srv.services.packs.current(id) };
}
async function open(t, { srv, profe }, route = LIST, opts = { width: 1366, height: 657 }) {
  const page = await abrir(t, srv, profe, route, opts);
  if (!page) return null;
  page.setDefaultTimeout(15_000);
  const row = (id) => page.locator(`.tabs__panel:not([hidden]) [data-id="${id}"]`);
  return {
    page, row, act: (name) => page.locator(`.modal [data-act=${name}]`), q: page.locator('.modal .pqe-form__q textarea'), x: page.locator('.modal .pqe-form__x textarea'),
    async edit(id) { await row(id).locator('[data-act=editar]').click(); await page.waitForSelector('.avp-ed__form'); },
    async save() { await page.locator('.modal [data-act=guardar]').click(); await page.waitForSelector('.modal', { state: 'detached' }); },
    confirm: (label) => page.locator('.modal[role=alertdialog] .btn', { hasText: label }).click(),
    go: (route2, ready) => page.evaluate((to) => { location.hash = to; }, route2).then(() => page.waitForSelector(ready)),
  };
}
/** La respuesta buena de la pregunta `q` (interna), en las posiciones en que se ha servido. */
function answerFor(srv, q, served) {
  const at = (list, text) => list.findIndex((card) => (card.text ?? card) === text);
  switch (q.t) {
    case 'multiple': return at(served.options, q.o[q.a]);
    case 'match': return served.left.map((card) => at(served.right, q.r[q.l.indexOf(card.text)]));
    case 'order': return q.o.map((text) => at(served.items, text));
    case 'tap': return srv.services.maps.correct(q)[0];
    case 'clock': return rightAnswer(q)[0];
    default: return rightAnswer(q);
  }
}

test('editar los ocho tipos, y a otra cuenta le sale y se le corrige lo nuevo', OPTS, async (t) => {
  const S = await start(t), { srv, ana, leo, find, now } = S;
  const type = {
    multiple: find('multiple'), truefalse: find('truefalse'), match: find('match'), order: find('order', (q) => !q.o.some((text) => /\d/.test(text))), write: find('write', (q) => q.kind === 'text'),
    tap: find('tap', (q) => q.map === 'espana-comunidades' && !q.a.includes('aragon')), clock: find('clock', (q) => q.base === undefined && !q.face), pay: find('pay', (q) => q.cost === undefined && q.a === 600),
  };
  for (const q of Object.values(type)) { assert.ok(q); await ok(report(ana, q.id)); }
  const v = await open(t, S); if (!v) return;
  const { page } = v;
  await page.waitForSelector('.avp-item'); assert.equal(await page.locator('.avp-item').count(), 8);
  const change = {
    multiple: async () => { await page.locator('.modal .pqe-opt .field__input').nth((type.multiple.a + 1) % 4).fill('La nueva buena'); await page.locator('.modal .pqe-opt__ok').nth((type.multiple.a + 1) % 4).click(); },
    truefalse: () => page.locator('.modal .pqe-tf__opt').nth(type.truefalse.a ? 1 : 0).click(),
    match: () => page.locator('.modal .pqe-cards__up').nth(1).click(),
    order: () => page.locator('.modal .pqe-cards__up').nth(1).click(),
    write: () => page.locator('.modal .pqe-write__answer input').fill('mesa'),
    tap: async () => {
      await page.locator('.modal .pqm-list summary').click(); await page.locator('.modal .pqm-list input').fill('arag'); await page.locator('.modal .pqm-zone').first().click();
      for (const key of type.tap.a) assert.ok(key), await page.locator('.modal .pqm-chip').first().click();
    },
    clock: () => page.locator('.modal .pqh-hour input').fill('8:30'),
    pay: () => page.locator('.modal .pqp-price input').first().fill('7'),
  };
  for (const [kind, q] of Object.entries(type)) await t.test(kind, async () => {
    await v.edit(q.id);
    const text = `Pregunta cambiada de ${kind}.`, told = `Explicación cambiada de ${kind}.`;
    await v.q.fill(text); await v.x.fill(told); await change[kind](); await v.save();
    await v.row(q.id).waitFor({ state: 'detached' });
    const saved = now(q.id);
    assert.deepEqual([saved.q, saved.x], [text, told]); assert.notDeepEqual(kind === 'match' ? saved.r : kind === 'order' ? saved.o : saved.a, kind === 'match' ? q.r : kind === 'order' ? q.o : q.a);
    if (kind === 'match') assert.deepEqual(saved.r, [q.r[1], q.r[0], ...q.r.slice(2)]);
    if (kind === 'multiple') assert.equal(saved.o[saved.a], 'La nueva buena');
    if (kind === 'tap') assert.deepEqual(saved.a, ['aragon']);
    if (kind === 'clock') assert.deepEqual(saved.a, ['8:30']);
    if (kind === 'pay') assert.equal(saved.a, 700);

    const { questions } = srv.services, pick = questions.pickQuestions;      // que esa sea la primera de la partida de otro alumno
    questions.pickQuestions = (o) => (o.excludeIds?.includes(q.id) ? pick(o) : [questions.getQuestion(q.id)]);
    try {
      const { question } = await ok(leo.client.post('/api/games', { mode: 'classic', packIds: ['mates'], difficulty: 1, formats: 9 }));
      assert.equal(question.q, text);
      const { result } = await ok(leo.client.post('/api/games/current/answer', { seq: question.seq, answer: answerFor(srv, saved, question) }));
      assert.deepEqual([result.correct, result.explanation], [true, told]);
      await ok(leo.client.post('/api/games/current/abandon'));
    } finally { questions.pickQuestions = pick; }
  });
  await page.getByText('Nadie ha avisado de ninguna pregunta.').waitFor();
  await page.locator('[role=tab]').nth(1).click(); await page.waitForFunction(() => document.querySelectorAll('.tabs__panel:not([hidden]) .avp-item').length === 8);
  assert.deepEqual(page.fallos, []);
});

test('los fallos, en su campo; con algo escrito no se cierra sin preguntar; y si otro profe se adelanta no se pierde nada', OPTS, async (t) => {
  const S = await start(t), q = S.find('multiple'), other = teacherApi(await S.srv.registerUser({ teacher: true }));
  await ok(report(S.ana, q.id));
  const v = await open(t, S, '#/panel'); if (!v) return;
  const { page } = v;
  await page.locator('[data-act=avisadas]').click(); await v.row(q.id).waitFor();
  await v.edit(q.id);
  const field = page.locator('.modal .pqe-opt .field__input'), was = await field.nth(2).inputValue();
  await v.act('guardar').click(); await page.getByText('No has cambiado nada todavía.').waitFor();
  await field.nth(2).fill(''); await v.act('guardar').click();
  await page.waitForFunction(() => document.querySelectorAll('.modal .pqe-opt .field__input')[2].getAttribute('aria-invalid') === 'true' && document.activeElement === document.querySelectorAll('.modal .pqe-opt .field__input')[2]);
  assert.equal(S.now(q.id).q, q.q, 'no se ha guardado nada');
  await field.nth(2).fill(was); await v.q.fill('Una pregunta escrita por mí');

  await page.keyboard.press('Escape'); await page.getByText('¿Cerrar sin guardar?').waitFor(); await v.confirm('Seguir editando'); await page.waitForSelector('.modal[role=alertdialog]', { state: 'detached' });
  await page.goBack(); await page.getByText('¿Cerrar sin guardar?').waitFor(); await v.confirm('Seguir editando'); await page.waitForSelector('.modal[role=alertdialog]', { state: 'detached' });
  assert.equal(await v.q.inputValue(), 'Una pregunta escrita por mí'); assert.equal(await page.evaluate(() => location.hash), LIST);

  await ok(other.edit(q.id, { x: 'La explicación de otro profe.' }));
  await v.act('guardar').click(); await page.getByText('Otro profe acaba de cambiar esta pregunta.').waitFor();
  assert.deepEqual([await v.q.inputValue(), await v.x.inputValue()], ['Una pregunta escrita por mí', 'La explicación de otro profe.']);
  await v.save();
  assert.deepEqual([S.now(q.id).q, S.now(q.id).x], ['Una pregunta escrita por mí', 'La explicación de otro profe.']);
  assert.deepEqual(page.fallos, []);
});

test('apagar, encender, volver a la original, «Está bien», copiar y quién ha avisado', OPTS, async (t) => {
  const S = await start(t), { ana, leo, now, srv } = S, [a, b, c] = [S.find('multiple'), S.find('truefalse'), S.find('write')];
  for (const [who, q, reason] of [[ana, a, 'no-entiendo'], [leo, a, 'respuesta-mal'], [ana, b, 'otra'], [leo, c, 'no-entiendo']]) await ok(report(who, q.id, reason));
  const pack = await newPack(S.profe), mine = (await ok(S.profe.client.get(`/api/custom-packs/${pack.id}`))).pack.questions.at(-1), own = { id: `custom:${pack.id}:${mine.id}`, q: mine.q };
  srv.services.questions.markSeen(ana.id, [own.id]); await ok(report(ana, own.id));      // solo se apunta si la ha visto
  const v = await open(t, S, LIST, { width: 1366, height: 657, permissions: ['clipboard-read', 'clipboard-write'] }); if (!v) return;
  const { page, row } = v, off = (id) => srv.services.packs.isQuestionOff(id), badge = () => page.locator('[role=tab] .badge').allInnerTexts();
  await row(a.id).waitFor();
  assert.equal(await page.locator('.avp-item').first().getAttribute('data-id'), a.id, 'la más avisada, la primera');
  assert.match(await row(a.id).innerText(), /2 avisos\s*No la entiendo\s*1\s*La respuesta está mal\s*1/); assert.equal(await row(a.id).locator('.avp-op.is-right').innerText().then((s) => s.startsWith(a.o[a.a])), true);
  assert.equal(await page.getByText(ana.username).first().isVisible(), false, 'los nombres, plegados');
  await row(a.id).locator('summary').click(); assert.equal(await row(a.id).getByText(ana.username).isVisible(), true);
  assert.deepEqual(await row(a.id).locator('.avp-item__acts .btn').allInnerTexts(), ['Editar', 'Apagarla', 'Está bien']);

  await page.locator('[data-act=copiar]').click(); await page.getByText('Copiado. Pégalo donde quieras.').waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  for (const q of [a, b, c]) assert.ok(copied.includes(q.id) && copied.includes(q.q)); assert.equal(copied.includes(ana.username) || copied.includes(leo.username), false, 'sin nombres');

  await row(a.id).locator('[data-act=apagar]').click(); await v.confirm('Cancelar'); assert.equal(off(a.id), false);
  await row(a.id).locator('[data-act=apagar]').click(); await v.confirm('Apagarla'); await row(a.id).waitFor({ state: 'detached' }); assert.equal(off(a.id), true);
  await page.waitForFunction((id) => document.activeElement.closest('.avp-item') && document.activeElement.closest('.avp-item').dataset.id !== id, a.id);
  await row(b.id).locator('[data-act=bien]').click(); await row(b.id).waitFor({ state: 'detached' }); assert.equal((await S.api.item(b.id)).reports.before, 1);
  await v.edit(c.id); await v.x.fill('Otra explicación bien larga.'); await v.save(); await row(c.id).waitFor({ state: 'detached' });

  await page.locator('[role=tab]').nth(1).click(); await row(a.id).waitFor(); await page.waitForFunction(() => document.querySelectorAll('[role=tab] .badge')[1].textContent === '2');
  assert.deepEqual((await badge())[1], '2');
  await row(a.id).locator('[data-act=encender]').click(); await row(a.id).waitFor({ state: 'detached' }); assert.equal(off(a.id), false);
  await row(c.id).locator('[data-act=original]').click(); await v.confirm('Volver a la original'); await row(c.id).waitFor({ state: 'detached' }); assert.equal(now(c.id).x, c.x);
  await page.getByText('No has editado ni apagado ninguna pregunta.').waitFor();

  await page.locator('[role=tab]').nth(0).click(); assert.deepEqual(await row(own.id).locator('.avp-item__acts .btn').allInnerTexts(), ['Editarla en tu paquete', 'Está bien']);
  await row(own.id).locator('[data-act=editar]').click(); await page.waitForSelector('.pqe-form'); await page.waitForFunction((text) => document.querySelector('.pqe-form__q textarea')?.value === text, own.q);
  assert.equal(await page.locator('.pqe-row.is-selected').getAttribute('data-id'), own.id.split(':')[2]); assert.deepEqual(page.fallos, []);
});

test('el interruptor, y el número en el Panel y en Inicio', OPTS, async (t) => {
  const S = await start(t), q = S.find('multiple'); await ok(report(S.ana, q.id));
  const v = await open(t, S, '#/inicio'); if (!v) return;
  const { page } = v, tile = page.locator('[data-focus-key=inicio-panel]');
  await tile.waitFor(); assert.match(await tile.innerText(), /1 pregunta por mirar[\s\S]*1/);
  await v.go('#/panel', '.pnl-avisos'); const box = page.locator('.pnl-avisos'), knob = box.locator('[role=switch]');
  assert.equal(await box.locator('.badge').innerText(), '1'); assert.equal(await knob.getAttribute('aria-checked'), 'true');
  await knob.click(); await page.getByText('Apagado: avisos de preguntas').waitFor(); await page.locator('.pnl-status[data-state=saved]').waitFor();
  assert.match(await box.innerText(), /Los alumnos no ven el botón/); assert.equal((await report(S.leo, q.id)).body.error.details.reason, 'reports_off');
  await v.go(LIST, '.avp-item'); assert.match(await page.locator('.avp-panel').first().innerText(), /está apagado: los alumnos no lo ven/);
  await v.edit(q.id); await v.x.fill('Con el botón apagado se sigue editando.'); await v.save(); assert.equal(S.now(q.id).x, 'Con el botón apagado se sigue editando.');
  await v.go('#/panel', '.pnl-avisos'); await page.getByText('No hay ninguna por mirar.').waitFor(); assert.equal(await box.locator('.badge').isVisible(), false);
  assert.deepEqual(page.fallos, []);
});

test('un alumno no entra, y con muchas se ven por páginas', OPTS, async (t) => {
  const S = await start(t), many = REPORT_LIMITS.listed + 10, { questions } = S.srv.services;
  const ids = questions.pickQuestions({ packIds: ['mates'], difficulty: 1, count: many }).map(({ id }) => id); assert.equal(ids.length, many);
  for (const id of ids) await ok(report(S.profe, id));
  const v = await open(t, S); if (!v) return;
  const { page } = v, count = () => page.locator('.avp-item').count();
  await page.waitForSelector('.avp-item'); assert.equal(await count(), REPORT_LIMITS.listed);
  for (let n = 0; n < 3; n += 1) { const first = page.locator('.avp-item').first(), id = await first.getAttribute('data-id'); await first.locator('[data-act=bien]').click(); await v.row(id).waitFor({ state: 'detached' }); }
  await page.locator('[data-act=mas]').click(); await page.waitForFunction((n) => document.querySelectorAll('.avp-item').length === n, many - 3);      // ninguna se salta, aunque se hayan atendido tres
  assert.equal(await page.locator('[data-act=mas]').count(), 0); assert.deepEqual(page.fallos, []);

  const child = await abrir(t, S.srv, S.ana, LIST);
  await child.getByText('Esta pantalla es para profes').waitFor(); assert.equal(await child.locator('.avp-item').count(), 0);
});

test('en los portátiles del cole, en tableta y en móvil: «Editar» y «Guardar» a la vista, y todo con el teclado', OPTS, async (t) => {
  const S = await start(t), q = S.find('multiple'); await ok(report(S.ana, q.id));
  const v = await open(t, S); if (!v) return;
  const { page } = v; await v.row(q.id).waitFor();
  const seen = (css) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.height >= 44 && e.contains(at); }), css);
  const wide = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('.modal-backdrop')?.scrollWidth ?? 0) - innerWidth);
  for (const large of [false, true]) for (const [width, height] of SIZES) {
    const where = `${width}×${height}${large ? ', letra grande' : ''}`;
    await page.setViewportSize({ width, height }); await page.evaluate((on) => { document.documentElement.classList.toggle('large-text', on); scrollTo(0, 0); }, large); await page.waitForTimeout(250);
    if (!large) assert.deepEqual(await seen('.avp-item [data-act=editar]'), [true], `«Editar» a ${where}`);
    assert.ok(await wide() <= 0, `sin barra de lado a ${where}`);
    await v.row(q.id).locator('[data-act=editar]').focus(); await page.keyboard.press('Enter'); await page.waitForSelector('.avp-ed__form'); await page.waitForTimeout(500);
    assert.deepEqual(await seen('.modal [data-act=guardar]'), [true], `«Guardar» a ${where}`); assert.ok(await wide() <= 0, `la ventana cabe a ${where}`);
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'TEXTAREA', 'se empieza a escribir sin buscar el campo');
    const under = await page.evaluate(async () => { const bad = [], form = document.querySelector('.avp-ed__form'), foot = document.querySelector('.modal__actions'); for (const e of form.querySelectorAll('textarea, input:not([type=radio])')) { e.focus(); await new Promise(requestAnimationFrame); if (e.getBoundingClientRect().bottom > foot.getBoundingClientRect().top + 1) bad.push(e.value); } return bad; });
    assert.deepEqual(under, [], `lo que se escribe no queda detrás de «Guardar» a ${where}`);
    await page.keyboard.press('Escape'); await page.waitForSelector('.modal', { state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'editar', 'el foco vuelve');
  }
  await page.evaluate(() => document.documentElement.classList.remove('large-text')); await page.keyboard.press('Enter'); await page.waitForSelector('.avp-ed__form'); await page.waitForTimeout(300);
  await page.keyboard.press('Control+A'); await page.keyboard.type('Escrita solo con el teclado'); await page.keyboard.press('Control+s'); await page.waitForSelector('.modal', { state: 'detached' });
  assert.equal(S.now(q.id).q, 'Escrita solo con el teclado'); assert.deepEqual(page.fallos, []);
});
