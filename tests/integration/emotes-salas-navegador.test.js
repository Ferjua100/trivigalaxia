// Los emotes en las cuatro familias de salas, con un navegador de verdad (docs/EMOTES.md §3 a §5 y §7; docs/CLIENT.md §9.4 ter): la rueda, la burbuja, chocar, no ver a
// alguien, los ajustes y el interruptor del profe. La rueda por dentro, en tests/unit/emotes-rueda.test.js; lo que decide el servidor, en emotes-salas y emotes-momentos.
// Hace falta un navegador (PLAYWRIGHT_DIR). El último, además, la versión publicada: TG_PUBLICADA=/su/carpeta
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_WHEEL, findEmote } from '../../shared/emotes.js';
import { give } from '../emotes-kit.js';
import { HERE, familiesOf, heard, say, you } from '../emotes-salas-kit.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { ok } from '../mesas-kit.js';
import { answer, waitPhase, waitRoom } from '../rt-kit.js';
import { correctAnswerFor } from '../helpers.js';
import { C2S } from '../../shared/clasicos/online.js';

const ROUTES = { trivial: 'sala', crucigramas: 'crucigramas/sala', viaje: 'online/viaje', mesas: 'clasicos/mesa' };
const TRAY = '.sala-tray__toggle:visible, .cme__b.is-gesto:visible', WHEEL = '.emote-rueda .emote-b:visible', BUBBLE = '.emote-globo .em-burbuja', CLAP = '.emote-chocala';
const SIZES = [[1366, 768], [1366, 657], [360, 740]];
/** Lo que no puede quedar debajo de una burbuja, en cada familia: botones, la pregunta, el tablero, la mano. */
const NEEDED = { trivial: '.qcard, .answer', crucigramas: '.cru-tablero, .cru-pista, .cru-teclado', viaje: '.tb__stage, .tb-turn__slot button', mesas: '.cme__mano, .cme__pila' };
const families = await familiesOf();

const enter = async (t, srv, who, name, code, opts = {}) => {
  const page = await abrir(t, srv, who, `#/${ROUTES[name]}/${code}`, { serviceWorkers: 'block', ...opts });
  if (page) { page.setDefaultTimeout(15_000); await page.waitForSelector(TRAY); await page.waitForTimeout(400); while (await page.locator('.modal').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); } }
  return page;
};
/** Una sala jugando (o en la espera) con Leo por mensajes y Ana en el navegador. */
async function stage(t, name, { n = 2, how = 'play', opts = {}, start = {} } = {}) {
  const family = families[name], srv = await family.start(start);
  t.after(() => srv.close());
  const people = await family.people(srv, n), code = await family[how](srv, people), [leo, ana] = people, page = await enter(t, srv, ana, name, code, opts);
  return page && { family, srv, people, leo, ana, code, page, her: you(family, ana).id, his: you(family, leo).id, send: (em, more = {}) => say(family, leo, { ...family.old('emote', findEmote(em).viejo), em, ...more }) };
}
const boxes = (page, sel) => page.locator(sel).evaluateAll((all) => all.filter((n) => n.getClientRects().length).map((n) => { const r = n.getBoundingClientRect(); return { w: r.width, h: r.height, x: r.x, y: r.y, r: r.right, b: r.bottom, id: n.className.toString().slice(0, 60) }; }));
const inside = (list, [w, h]) => { for (const x of list) assert.ok(x.x >= -1 && x.y >= -1 && x.r <= w + 1 && x.b <= h + 1, `fuera de la pantalla: ${JSON.stringify(x)}`); };
/** Los emotes que le llegan a Leo, cuando llegue alguno. */
const reach = async ({ family, leo, page }) => { for (let n = 0; n < 80; n += 1) { const news = await heard(family, leo); if (news.length) return news; await page.waitForTimeout(50); } return []; };
const quiet = (page) => page.locator('.toast').count();

for (const name of Object.keys(families)) for (const size of SIZES) {
  test(`${name}, jugando a ${size.join('×')}: se abre, se manda, se ve, y la burbuja no tapa nada que haga falta`, OPTS, async (t) => {
    const s = await stage(t, name, { opts: { width: size[0], height: size[1] } });
    if (!s) return;
    const { family, page, her } = s;
    await heard(family, s.leo);
    await page.locator(TRAY).first().click(); await page.waitForSelector(WHEEL); await page.waitForTimeout(350);
    const eight = await boxes(page, WHEEL);
    assert.equal(eight.length, 8); inside(eight, size);
    for (const b of await boxes(page, `${WHEEL}, .emote-rueda__c:visible`)) assert.ok(b.w >= 43.5 && b.h >= 43.5, `se toca con 44: ${JSON.stringify(b)}`);
    assert.deepEqual(await page.locator(WHEEL).evaluateAll((all) => all.map((b) => b.dataset.em)), [...DEFAULT_WHEEL]);
    await page.waitForFunction(() => [...document.querySelectorAll('.emote-rueda .emote-b')].filter((b) => b.getClientRects().length).every((b) => b.querySelector('img')?.naturalWidth > 0));      // son dibujos

    await page.locator(WHEEL).nth(1).click();                 // el suyo
    const mine = await reach(s);
    assert.deepEqual(mine.map(({ em, ...msg }) => [em, msg[family.from]]), [[DEFAULT_WHEEL[1], her]]);
    await page.waitForSelector(BUBBLE);
    await page.locator(TRAY).first().click(); await page.waitForSelector(WHEEL);
    assert.equal(await page.locator('.emote-b.es-espera:visible').count(), 8, 'el aro de los 3 segundos, en todos');
    await page.locator(WHEEL).nth(2).click({ force: true }); await page.waitForTimeout(200);
    assert.deepEqual(await heard(family, s.leo), [], 'mientras gira el aro no se manda nada');
    await page.waitForTimeout(3000);
    assert.deepEqual(await page.locator('.emote-b.es-espera:visible').evaluateAll((all) => all.map((b) => b.dataset.em)), [DEFAULT_WHEEL[1]], 'a los 3 segundos solo espera el mismo');
    await page.locator('.emote-rueda__c:visible').click(); await page.waitForTimeout(150);
    const phrases = await boxes(page, '.sala-tray__phrase'); assert.equal(phrases.length, 8); inside(phrases, size); for (const b of phrases) assert.ok(b.h >= 43.5);
    await page.locator('.sala-tray__phrase:visible').nth(1).click();
    assert.equal((await reach(s))[0].kind, 'phrase');
    await page.waitForTimeout(3200);

    for (const em of ['hola', 'choca']) {
      assert.equal((await s.send(em)).em, em);
      await page.waitForSelector(BUBBLE); await page.waitForTimeout(500);
      const [bubble] = await boxes(page, '.emote-globo'), needed = await boxes(page, `${NEEDED[name]}, button:not(.emote-quien, ${CLAP}), input`);
      inside([bubble], size);
      for (const x of needed) assert.ok(Math.min(bubble.r, x.r) - Math.max(bubble.x, x.x) <= 2 || Math.min(bubble.b, x.b) - Math.max(bubble.y, x.y) <= 2, `${em} tapa ${JSON.stringify(x)}: ${JSON.stringify(bubble)}`);
      await page.waitForFunction((want) => [...document.querySelectorAll('[role=status].sr-only')].some((x) => x.textContent.endsWith(want)), `manda: ${findEmote(em).name}`);
      if (em === 'hola') { assert.equal(await page.locator('.emote-globo .em-burbuja').evaluate((x) => { const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), false, 'no se queda con el clic'); await page.waitForSelector('.emote-globo', { state: 'detached' }); await page.waitForTimeout(600); }
    }
    const [hand] = await boxes(page, CLAP); assert.ok(hand.h >= 43.5 && hand.w >= 43.5);
    await heard(family, s.leo); await page.locator(CLAP).click();      // y chocar
    const [five] = await reach(s); assert.deepEqual([five.em, five.with, five[family.from]], ['chocados', s.his, her]);
    await page.waitForSelector('.emote-globo__pareja'); inside(await boxes(page, '.emote-globo'), size);
    assert.equal(await page.locator(CLAP).count(), 0);
    assert.equal(await quiet(page), 0); assert.deepEqual(page.fallos, []);
  });
}

for (const name of Object.keys(families)) {
  test(`${name}, solo con el teclado: se abre, se elige con las flechas, se manda con Intro y Escape devuelve el sitio`, OPTS, async (t) => {
    const s = await stage(t, name);
    if (!s) return;
    const { page, family } = s, here = () => page.evaluate(() => [document.activeElement.dataset.em, document.activeElement.getAttribute('aria-label')]), hash = await page.evaluate(() => location.hash);
    await heard(family, s.leo);
    await page.locator(TRAY).first().focus(); await page.keyboard.press('Enter'); await page.waitForFunction(() => document.activeElement.closest('.emote-panel, .sala-tray__body, .cmp'));
    for (let i = 0; i < 12 && !(await here())[0]; i += 1) await page.keyboard.press('Tab');
    assert.deepEqual(await here(), [DEFAULT_WHEEL[0], findEmote(DEFAULT_WHEEL[0]).name]);
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); assert.deepEqual(await here(), [DEFAULT_WHEEL[2], findEmote(DEFAULT_WHEEL[2]).name]);
    await page.waitForFunction((want) => [...document.querySelectorAll('.emote-nombre.se-ve')].some((x) => x.textContent === want), findEmote(DEFAULT_WHEEL[2]).name);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => ![...document.querySelectorAll('.emote-rueda')].some((x) => x.getClientRects().length));
    assert.ok(await page.evaluate((sel) => document.activeElement.matches(sel), '.sala-tray__toggle, .cme__b.is-gesto'), 'vuelve al botón'); assert.equal(await page.evaluate(() => location.hash), hash); assert.equal(await page.locator('.modal').count(), 0, 'y no sale de la partida');
    await page.keyboard.press('Enter'); await page.waitForSelector(WHEEL); await page.waitForTimeout(400); for (let i = 0; i < 12 && !(await here())[0]; i += 1) await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Enter');
    assert.equal((await reach(s))[0].em, DEFAULT_WHEEL[7]); assert.deepEqual(page.fallos, []);
  });
}

test('la calma: con un fallo de otra persona se apagan la risa y los que pican, y vuelven solos', OPTS, async (t) => {
  const s = await stage(t, 'trivial', { n: 3, start: { timings: { secondMs: 700, revealMs: 60_000 } } });
  if (!s) return;
  const { page, srv, ana, leo, people } = s, off = () => page.locator(`${WHEEL}[aria-disabled=true]:not(.es-espera)`).evaluateAll((all) => all.map((b) => b.dataset.em));
  give(srv, ana, 'risa', 'jaque'); srv.services.emotes.setWheel(ana.id, ['choca', 'risa', 'ostras', 'jaque', 'animo', 'uf', 'aplauso', 'encanta']);
  await page.reload(); await page.waitForSelector(TRAY);
  await page.locator(TRAY).first().click(); await page.waitForSelector(`${WHEEL}[data-em=risa]`); assert.deepEqual(await off(), []);
  const shot = await waitPhase(people[2].ws, 'question'), { question } = shot.room.round, yes = correctAnswerFor(question), right = question.t === 'truefalse' ? Number(!yes) : yes;
  answer(leo.ws, shot, false); answer(people[2].ws, shot, true); await page.locator('.sala-answers .answer').nth(right).click();
  await page.waitForFunction(() => document.querySelector('.emote-b[data-em=risa]')?.getAttribute('aria-disabled') === 'true', null, { timeout: 40_000 });
  if (!await page.locator(WHEEL).count()) await page.locator(TRAY).first().click();
  assert.deepEqual(await off(), ['risa', 'jaque']); assert.equal(await quiet(page), 0);
  assert.deepEqual(page.fallos, []);
});

test('un +4: apagados mientras decide y 4 segundos más, y al pasar la hora vuelven sin que llegue nada', OPTS, async (t) => {
  const family = families.mesas, srv = await family.start(); t.after(() => srv.close());
  const people = await family.people(srv, 3), [leo, ana, eva] = people, code = await srv.play(leo, [ana, eva], { game: 'cards', config: { calc: false }, starter: 0 }), room = srv.room(code), { t: table } = room.engine;
  give(srv, eva, 'risa'); srv.services.emotes.setWheel(eva.id, ['risa', ...DEFAULT_WHEEL.slice(1)]);
  const hands = table.state.r.hands.map((own, i) => (i ? own.filter((id) => !['w+4.1', 'g5.1', 'g6.1', 'r7.1'].includes(id)) : ['w+4.1', 'g5.1', 'g6.1']));
  Object.assign(table.state.r, { hands, pile: ['r7.1'], color: 'red', turn: 0, phase: 'play', dir: 1, late: [], drawn: null, debt: null }); Object.assign(table.clock, { seat: 0, kind: 'play' }); room.hurt = {};
  const page = await enter(t, srv, eva, 'mesas', code); if (!page) return;
  const risa = page.locator('.emote-b[data-em=risa]:visible'), off = () => page.waitForFunction(() => document.querySelector('.emote-b[data-em=risa]')?.getAttribute('aria-disabled') === 'true');
  await page.locator(TRAY).first().click(); await risa.waitFor(); assert.equal(await risa.getAttribute('aria-disabled'), null);
  await ok(leo, C2S.act, { turnSeq: room.turnSeq, move: { type: 'play', card: 'w+4.1', color: 'blue' } }); await off();
  await ok(ana, C2S.act, { turnSeq: room.turnSeq, move: { type: 'accept' } }); const at = Date.now(); await page.waitForTimeout(1200);
  if (!await risa.count()) await page.locator(TRAY).first().click(); await off();
  await page.waitForFunction(() => document.querySelector('.emote-b[data-em=risa]')?.getAttribute('aria-disabled') !== 'true', null, { timeout: 8000 });
  assert.ok(Date.now() - at > 3500, 'no antes de los 4 segundos'); assert.deepEqual(page.fallos, []);
});

test('quien gana no se ríe, tampoco después de pedir otra. Y celebra cuando quiere', OPTS, async (t) => {
  const s = await stage(t, 'trivial', { how: 'open', start: { timings: { secondMs: 40, finishedLingerMs: 120_000 } } });
  if (!s) return;
  const { page, srv, leo, ana, code, family } = s, off = () => page.locator('.emote-b[aria-disabled=true]:not(.es-espera):visible').evaluateAll((all) => all.map((b) => b.dataset.em)), wheel = ['choca', 'risa', 'fiesta', 'jaque', 'animo', 'uf', 'aplauso', 'encanta'];
  give(srv, ana, 'risa', 'jaque', 'fiesta'); srv.services.emotes.setWheel(ana.id, wheel);
  await page.reload(); await page.waitForSelector('.emote-b[data-em=risa]:visible'); assert.deepEqual(await off(), []);
  // Ana, a mano: un marcador en el que va la primera
  const room = family.live(srv, code); await page.locator('[data-act=listo]').first().click(); await waitRoom(leo.ws, (r) => r.players.filter((p) => p.ready).length === 1); leo.ws.send({ t: 'room_start' });
  await waitRoom(leo.ws, (r) => r.phase === 'question'); room.players.get(her(srv, room, ana)).score = 5000;
  await waitRoom(leo.ws, (r) => r.phase === 'finished', 60_000);
  await page.waitForSelector('.podium, .sala-final'); await page.waitForSelector('.emote-b[data-em=risa]:visible', { timeout: 20_000 });
  assert.deepEqual(await off(), ['risa', 'jaque']);
  await page.waitForTimeout(2500); while (await page.locator('.rewards').count()) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }      // los premios, si han salido
  for (let n = 0; n < 2; n += 1) { await heard(family, leo); await page.locator('.emote-b[data-em=fiesta]:not([aria-disabled]):visible').click({ timeout: 10_000 }); assert.equal((await reach(s))[0].em, 'fiesta'); }
  leo.ws.send({ t: 'room_again' }); await waitRoom(leo.ws, (r) => r.phase === 'lobby'); await page.waitForSelector('.sala-code'); await page.waitForTimeout(400);
  assert.deepEqual(await off(), ['risa', 'jaque'], 'en la espera de la revancha, todavía');
  await page.locator('[data-act=listo]').first().click(); await waitRoom(leo.ws, (r) => r.players.filter((p) => p.ready).length === 1); leo.ws.send({ t: 'room_start' });
  await page.waitForSelector(`${TRAY}`); await page.waitForFunction(async () => (await import('/js/online/room-client.js')).roomClient.room?.phase === 'question'); await page.locator('.sala-tray--compact .sala-tray__toggle').click(); await page.waitForSelector(`${WHEEL}[data-em=risa]`);
  assert.deepEqual(await off(), [], 'al empezar ya no cuenta');
  assert.equal(await quiet(page), 0); assert.deepEqual(page.fallos, []);
});
const her = (srv, room, who) => [...room.players.values()].find((p) => p.userId === who.id || p.key === who.id)?.id;

test('chocar: a tiempo sí, tarde ya no hay botón, y con dos manos levantadas se elige a quién', OPTS, async (t) => {
  const s = await stage(t, 'crucigramas', { n: 3, how: 'open' });
  if (!s) return;
  const { page, family, leo, people: [,, eva], his } = s, evas = you(family, eva).id;
  await s.send('choca'); await say(family, eva, { ...family.old('emote', 0), em: 'choca' });
  await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 2, CLAP);
  await heard(family, leo); await page.locator(CLAP).nth(1).click(); assert.equal((await reach(s))[0].with, evas);
  await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 1, CLAP);      // la de Leo sigue levantada
  await page.waitForFunction((sel) => !document.querySelector(sel), CLAP, { timeout: 13_000 });
  await page.waitForTimeout(1200); assert.equal((await say(family, eva, { ...family.old('emote', 0), em: 'choca', to: his })).code, 'emote_late', 'el botón se va antes de que sea tarde');
  assert.equal(await page.locator('.emote-globo').count(), 0); assert.equal(await quiet(page), 0); assert.doesNotMatch(await page.locator('body').innerText(), /nadie|tarde/i, 'no se dice que nadie ha contestado');
  await say(family, leo, family.old('emote', 0)); await page.waitForSelector('.sala-emote'); assert.equal(await page.locator(CLAP).count(), 0, 'un 👍 de la versión anterior no levanta la mano');
  assert.deepEqual(page.fallos, []);
});

test('una clase de 28: un choque en pantalla y los demás se suman; de los demás emotes, cuatro y «y N más»; sin sonido', { ...OPTS, timeout: 180_000 }, async (t) => {
  const family = families.trivial, srv = await family.start({ rateLimits: false }); t.after(() => srv.close());
  const profe = await srv.player({ teacher: true }), kids = await family.people(srv, 28);
  profe.ws.send({ t: 'room_create', mode: 'class', config: { emotes: true } }); const { room: { code } } = await waitRoom(profe.ws, (r) => r.phase === 'lobby');
  for (const kid of kids) kid.ws.send({ t: 'room_join', code }); await waitRoom(profe.ws, (r) => r.players.length === 28, 10_000);
  const page = await enter(t, srv, kids[0], 'trivial', code).catch(() => null); if (!page) return;
  await page.evaluate(async () => { const { sfx } = await import('/js/audio/sfx.js'), play = sfx.play; window.suena = []; sfx.play = (id, o) => { if (id === 'emote') window.suena.push(id); return play.call(sfx, id, o); }; });
  await Promise.all(kids.slice(1, 21).map((kid) => say(family, kid, { ...family.old('emote', 7), em: 'encanta' }))); await page.waitForTimeout(900);
  assert.equal(await page.locator('.emote-globo').count(), 4); assert.equal(await page.locator('.emote-mas').innerText(), 'y 16 más');
  await page.waitForSelector('.emote-globo', { state: 'detached', timeout: 15_000 }); await page.waitForTimeout(3000);
  await say(family, kids[1], { ...family.old('emote', 0), em: 'choca' }); await page.waitForSelector(CLAP); const to = you(family, kids[1]).id;
  const rest = Promise.all(kids.slice(2, 28).map((kid) => say(family, kid, { ...family.old('emote', 0), em: 'choca', to }))); await page.locator(CLAP).click(); const all = await rest;
  await page.waitForFunction(() => / y 25 más$/.test(document.querySelector('.emote-globo__pareja')?.textContent ?? '')); assert.ok(all.every((m) => m.em === 'chocados'));
  assert.match(await page.locator('.emote-globo__pareja').innerText(), /^Tú y /); assert.equal(await page.locator('.emote-globo').count(), 1, 'un solo choque');
  assert.deepEqual(await page.evaluate(() => window.suena), [], 'en clase no suena'); assert.deepEqual(page.fallos, []);
});

for (const name of ['trivial', 'crucigramas', 'viaje']) {
  test(`${name}: «No ver los emotes de…», tocando a la persona; sigue al volver a entrar, y se puede quitar`, OPTS, async (t) => {
    const s = await stage(t, name, { how: 'open' });
    if (!s) return;
    const { page, leo, family, his } = s, name$ = leo.username, tap = page.locator(`.emote-quien[aria-label^="${name$}"]:visible`).first();
    assert.equal(await tap.getAttribute('aria-label'), `${name$}: sus emotes`); const box = await tap.boundingBox(); assert.ok(box.height >= 43.5 && box.width >= 43.5);
    await tap.click(); const no = page.getByRole('button', { name: `No ver los emotes de ${name$}` }), back = page.getByRole('button', { name: `Volver a ver los emotes de ${name$}` });
    await no.waitFor(); const [face] = await boxes(page, '.modal .emote-cara > *'); assert.ok(face.w <= 100 && face.h <= 100, `la cara, en su sitio: ${JSON.stringify(face)}`);
    await no.click(); await page.waitForSelector('.emote-quien.es-mudo:visible');
    await tap.click(); await back.click(); await page.waitForSelector('.emote-quien.es-mudo', { state: 'detached' });      // y se deshace allí mismo, sin recargar
    await tap.click(); await no.click();
    await page.waitForFunction((want) => [...document.querySelectorAll('.emote-quien')].some((b) => b.getAttribute('aria-label') === want), `${name$}: no ves sus emotes`);
    const unseen = async (say$) => { await s.send('hola'); await page.waitForTimeout(900); assert.equal(await page.locator('.emote-globo, .sala-emote').count(), 0, say$); };
    await unseen('ya no'); await page.waitForTimeout(3100);
    await page.reload(); await page.waitForSelector('.emote-quien.es-mudo:visible'); await page.waitForTimeout(1000); await unseen('tampoco al volver a entrar');
    await tap.click(); await back.click(); await page.waitForSelector('.emote-quien.es-mudo', { state: 'detached' });
    await page.waitForTimeout(3100); await s.send('hola'); await page.waitForSelector(BUBBLE); assert.deepEqual(page.fallos, []); void his; void family;
  });
}

for (const [width, height] of [[1366, 657], [1280, 585]]) {
  test(`cuatro en el Trivial a ${width}×${height}: cada burbuja dice de quién es, y no se tapan entre ellas, ni la clasificación ni los puntos`, OPTS, async (t) => {
    const s = await stage(t, 'trivial', { n: 4, opts: { width, height } }); if (!s) return;
    const { page, people, family, ana } = s, others = people.filter((p) => p !== ana), clean = async (when, sel) => {
      const all = await boxes(page, '.emote-globo'), rest = await boxes(page, sel); inside(all, [width, height]);
      all.forEach((a, i) => { for (const b of [...all.slice(i + 1), ...rest]) assert.ok(Math.min(a.r, b.r) - Math.max(a.x, b.x) <= 2 || Math.min(a.b, b.b) - Math.max(a.y, b.y) <= 2, `${when}: ${JSON.stringify([a, b])}`); });
      return all.length;
    };
    await Promise.all(others.map((who, i) => say(family, who, { ...family.old('emote', 1), em: ['hola', 'ostras', 'uf'][i] })));
    await page.waitForFunction(() => document.querySelectorAll('.emote-globo').length === 3); await page.waitForTimeout(400);
    assert.equal(await clean('jugando', '.sala-rank__row, .ghud__right > *, .qcard, .answer'), 3);
    assert.deepEqual((await page.locator('.emote-globo__quien:visible').allInnerTexts()).sort(), others.map((p) => p.username).sort());
    await page.waitForSelector('.emote-globo', { state: 'detached' });
    await s.send('choca'); await page.waitForSelector(CLAP); await page.waitForTimeout(400); assert.equal(await clean('con la mano levantada', '.sala-rank__row, .ghud__right > *, .qcard, .answer'), 1);
    assert.deepEqual(page.fallos, []);
  });
}

test('en las cartas, si llega mi turno con la rueda abierta, se quita de encima de la mesa', OPTS, async (t) => {
  const family = families.mesas, srv = await family.start(), [leo, ana] = await family.people(srv, 2); t.after(() => srv.close());
  const code = await srv.play(leo, [ana], { game: 'cards', config: { calc: false } }), room = srv.room(code), seat = room.engine.t.state.r.turn, mine = (who) => [...room.members.values()].find((m) => m.userId === who.id).seat === seat;
  const [first, second] = mine(leo) ? [leo, ana] : [ana, leo], page = await enter(t, srv, second, 'mesas', code); if (!page) return;      // empieza cualquiera
  await page.locator(TRAY).first().click(); await page.waitForSelector(WHEEL);
  const act = (type) => ok(first, C2S.act, { turnSeq: room.turnSeq, move: { type } });
  await act('draw'); if (room.engine.t.state.r.phase === 'drawn') await act('keep');
  await page.waitForFunction(() => ![...document.querySelectorAll('.emote-rueda')].some((x) => x.getClientRects().length));
  await page.waitForTimeout(400); await page.locator(TRAY).first().click(); await page.waitForSelector(WHEEL); await page.waitForTimeout(600); assert.equal(await page.locator(WHEEL).count(), 8, 'en mi turno se puede abrir');
  assert.deepEqual(page.fallos, []);
});

const settings = (page, more) => page.evaluate(async (m) => { const { store } = await import('/js/core/store.js'); store.set('me', { ...store.get('me'), settings: { ...store.get('me').settings, ...m } }); }, more);
const hears = (page) => page.evaluate(async () => { const { sfx } = await import('/js/audio/sfx.js'), play = sfx.play; window.suena = []; sfx.play = (id, o) => { if (id === 'emote') window.suena.push([o.em, o.volume]); return play.call(sfx, id, o); }; });

test('en la espera, quien manda puede sacar a alguien: el botón de sus emotes no tapa el otro', OPTS, async (t) => {
  for (const name of Object.keys(families)) {
    const family = families[name], srv = await family.start(), people = await family.people(srv, 3), [leo] = people; t.after(() => srv.close());
    const code = await family.open(srv, people), page = await enter(t, srv, leo, name, code); if (!page) return;
    await page.waitForSelector('.emote-quien:visible');
    const under = await page.evaluate(() => [...document.querySelectorAll(':has(> .emote-quien) :is(button, a[href])')].filter((b) => !b.matches('.emote-quien') && b.getClientRects().length)
      .map((b) => { const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [b.getAttribute('aria-label'), b.contains(at)]; }));
    assert.equal(under.length, 2, `${name}: ${JSON.stringify(under)}`); assert.ok(under.every(([, ok]) => ok), `${name}: ${JSON.stringify(under)}`);
    await page.context().close(); await srv.close();
  }
});

test('los ajustes: Quietos, No verlos y sin sonido. Lo mío se ve siempre', OPTS, async (t) => {
  const s = await stage(t, 'trivial', { how: 'open', opts: { reducedMotion: 'no-preference' } });
  if (!s) return;
  const { page } = s, moves = () => page.locator('.emote-globo .em').evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length > 0), gone = () => page.waitForSelector('.emote-globo', { state: 'detached' }), suena = () => page.evaluate(() => window.suena.splice(0));
  await hears(page);
  await settings(page, { emotes: 'move', emoteSounds: true }); await s.send('hola'); await page.waitForSelector(BUBBLE); await page.waitForTimeout(500); assert.equal(await moves(), true); assert.deepEqual(await suena(), [['hola', 0.5]], 'el de los demás, a la mitad'); await gone(); await page.waitForTimeout(1500);
  await settings(page, { emotes: 'still' }); await s.send('encanta'); await page.waitForSelector(BUBBLE); await page.waitForTimeout(500); assert.equal(await moves(), false, 'quietos'); await gone(); await page.waitForTimeout(1500);
  await suena(); await settings(page, { emotes: 'off' }); await s.send('aplauso'); await page.waitForTimeout(1200); assert.equal(await page.locator('.emote-globo, .sala-emote').count(), 0, 'no verlos'); assert.deepEqual(await suena(), [], 'ni oírlos');
  await page.locator('.emote-b[data-em=encanta]:visible').click(); await page.waitForSelector(BUBBLE); assert.deepEqual(await suena(), [['encanta', 1]]); await gone(); await page.waitForTimeout(1500);
  await settings(page, { emotes: 'move', emoteSounds: false }); await s.send('hola'); await page.waitForSelector(BUBBLE); assert.deepEqual(await suena(), [], 'sin sonido'); assert.deepEqual(page.fallos, []);
});

for (const letters of ['large-text', 'dyslexia', 'high-contrast']) test(`con ${letters}, en las cuatro familias: la rueda y las frases caben, y nada se corta`, { ...OPTS, timeout: 240_000 }, async (t) => {
  for (const name of Object.keys(families)) for (const size of [[1280, 585], [360, 740]]) {
    const s = await stage(t, name, { opts: { width: size[0], height: size[1] } });
    if (!s) return;
    const { page } = s;
    await page.evaluate((c) => document.documentElement.classList.add(c), letters); await page.waitForTimeout(300);
    await page.locator(TRAY).first().click(); await page.waitForSelector(WHEEL); await page.waitForTimeout(400); const eight = await boxes(page, WHEEL); assert.equal(eight.length, 8, name); inside(eight, size);
    await page.locator('.emote-rueda__c:visible').click(); await page.waitForTimeout(200); inside(await boxes(page, '.sala-tray__phrase, .emote-volver:visible'), size);
    assert.deepEqual(await page.locator('.sala-tray__phrase:visible').evaluateAll((all) => all.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)), [], name);
    await page.keyboard.press('Escape'); await s.send('choca'); await page.waitForSelector(CLAP); await page.waitForTimeout(500); inside(await boxes(page, `.emote-globo, ${CLAP}`), size); assert.deepEqual(page.fallos, []);
    await page.context().close(); await s.srv.close();
  }
});

for (const name of Object.keys(families)) {
  test(`${name}: el profe los apaga a mitad y se quitan la rueda, las burbujas y las frases; al encenderlos vuelven`, OPTS, async (t) => {
    const s = await stage(t, name);
    if (!s) return;
    const { page, srv, family, leo } = s, boss = await srv.registerUser(); srv.services.users.setTeacher(boss.id, true);
    const set = async (emotes) => assert.equal((await boss.client.patch('/api/teacher/control', { emotes })).status, 200);
    await s.send('choca'); await page.waitForSelector(BUBBLE); await page.locator(TRAY).first().click(); await page.waitForSelector(WHEEL);
    await set(false); await page.waitForFunction((sel) => ![...document.querySelectorAll(sel)].some((x) => x.getClientRects().length), '.emote-rueda, .sala-tray__toggle, .is-gesto, .emote-globo, .sala-tray__phrase', { timeout: 10_000 });
    assert.equal((await say(family, leo, family.old('phrase', 0))).code, 'emotes_off'); assert.equal(await quiet(page), 0);
    await set(true); await page.locator(TRAY).first().click(); await page.waitForSelector(WHEEL); assert.deepEqual(page.fallos, []);
  });
}

test('si los dibujos no llegan, el emoji de siempre: en la rueda y en la burbuja, y sin avisos', OPTS, async (t) => {
  for (const name of Object.keys(families)) {
    const family = families[name], srv = await family.start(); t.after(() => srv.close());
    const people = await family.people(srv, 2), [leo, ana] = people, code = await family.open(srv, people), page = await enter(t, srv, ana, name, code);
    if (!page) return;
    await page.route(/\/js\/art\/emotes\/(?!index\.js)/, (route) => route.abort()); await page.reload(); await page.waitForSelector(TRAY); await page.waitForTimeout(1000); while (await page.locator('.modal').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
    if (!await page.locator('.emote-b:visible').count()) await page.locator(TRAY).first().click();
    await page.waitForFunction(() => { const all = [...document.querySelectorAll('.emote-b')].filter((b) => b.getClientRects().length); return all.length === 8 && all.every((b) => b.querySelector('.emoji')?.getClientRects().length); }, null, { timeout: 8000 });
    await say(family, leo, { ...family.old('emote', 2), em: 'ostras' });
    await page.locator('.sala-emote, .cme__gesto, .aj-gesto', { hasText: '😮' }).first().waitFor(); assert.equal(await page.locator('.emote-globo').count(), 0); assert.equal(await quiet(page), 0); assert.deepEqual(page.fallos, []);
    await page.context().close(); await srv.close();
  }
});

const { TG_PUBLICADA } = process.env;
test('una pestaña de ahora con el servidor publicado, que no sabe de emotes: se manda, se ve el emoji de siempre y no hay avisos', { ...OPTS, skip: OPTS.skip || (!TG_PUBLICADA && 'sin TG_PUBLICADA') }, async (t) => {
  const here = (dir) => path.join(fileURLToPath(HERE), dir);
  // el caso de verdad es una pestaña que ya tenía sus pantallas al volver atrás el servidor: con la versión de ahora, no se las daría
  const shared = mkdtempSync(path.join(tmpdir(), 'tg-test-shared-')); t.after(() => rmSync(shared, { recursive: true, force: true }));
  cpSync(here('shared'), shared, { recursive: true }); copyFileSync(path.join(TG_PUBLICADA, 'shared/version.js'), path.join(shared, 'version.js'));
  for (const [name, family] of Object.entries(await familiesOf(new URL(`file://${path.resolve(TG_PUBLICADA)}/`)))) {
    const srv = await family.start({ config: { PUBLIC_DIR: here('public'), SHARED_DIR: shared } }); t.after(() => srv.close());
    const people = await family.people(srv, 2), [leo, ana] = people, code = await family.play(srv, people), page = await enter(t, srv, ana, name, code);
    if (!page) return;
    const news = async () => { for (let n = 0; n < 80; n += 1) { const all = await heard(family, leo); if (all.length) return all; await page.waitForTimeout(50); } return []; };
    await heard(family, leo); await page.locator(TRAY).first().click(); await page.waitForSelector(WHEEL); assert.equal(await page.locator('.emote-b[aria-disabled=true]:visible').count(), 0, 'nada apagado');
    await page.locator(WHEEL).nth(2).click(); const [got] = await news(); assert.deepEqual([got.kind, 'em' in got], ['emote', false], name);
    const emoji = '.sala-emote, .cme__gesto'; await page.locator(emoji).first().waitFor(); await page.waitForTimeout(3000);
    await say(family, leo, family.old('emote', 0)); await page.locator(emoji, { hasText: '👍' }).first().waitFor(); assert.equal(await page.locator(CLAP).count(), 0);
    assert.equal(await page.locator('.emote-quien:visible').count(), 0, 'no se ofrece lo que ese servidor no sabe'); assert.equal(await quiet(page), 0); assert.deepEqual(page.fallos, []);
    await page.context().close(); await srv.close();
  }
});
