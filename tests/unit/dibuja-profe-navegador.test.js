// «Dibuja y adivina» · la página del profe (docs/DIBUJA.md §8), en un navegador de verdad contra el servidor de verdad: repartir a la clase de 19, ver las mesas con las palabras
// tapadas de verdad, mandar en ellas, sus listas y qué queda con el juego apagado. Antes, las cuentas de repartir y de ordenar, sin navegador. Sin Playwright, lo del navegador se salta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createWriter } from '../../shared/clasicos/dibuja/tinta.js';
import { C2S } from '../../shared/clasicos/online.js';
import { openClass } from '../dibuja-robots.mjs';
import { abrir, OPTS } from '../navegador-kit.js';
import { last, ok, sleep } from '../mesas-kit.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const { byNeed, chips, deal, place, sayOf, sizesFor } = await import('../../public/js/views/mis-clases/profe-dibuja/datos.js');
const O = { ...OPTS, timeout: 110_000 }, sum = (list) => list.reduce((a, b) => a + b, 0);

test('repartir: nadie se queda fuera ni a solas, de cualquier manera y con cualquier gente', () => {
  for (const config of [{ mode: 'teams', teams: 2 }, { mode: 'teams', teams: 3 }, { mode: 'teams', teams: 4 }, { mode: 'all' }, { mode: 'duo' }]) {
    for (let n = 2; n <= 40; n++) {
      const sizes = sizesFor(n, config);
      assert.equal(sum(sizes), n, `${JSON.stringify(config)}, ${n}`);
      assert.ok(sizes.every((x) => x > 1 && x <= 12), `${JSON.stringify(config)}, ${n}: ${sizes}`);
    }
    assert.deepEqual(sizesFor(0, config), []);
  }
  assert.deepEqual(sizesFor(19, { mode: 'duo' }), [3, 2, 2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(deal([1, 2, 3, 4, 5], { mode: 'duo' }), [[1, 2, 3], [4, 5]]);
});

test('«Como la última vez»: quien no ha venido se quita, quien no estaba va a la mesa con menos gente, y una persona sola se junta', () => {
  assert.deepEqual(place([[1, 2, 3, 4], [5, 6, 7]], [1, 2, 3, 5, 6, 7, 9]), [[1, 2, 3, 9], [5, 6, 7]]);
  assert.deepEqual(place([[1, 2, 3], [4, 5]], [1, 2, 3, 5]), [[1, 2, 3, 5]]);
  assert.deepEqual(place([], [1, 2]).flat(), [1, 2]);
});

test('antes de repartir se dice qué mesa no puede, y cuál jugará de otra manera', () => {
  const names = ['del cohete', 'del planeta'];
  assert.deepEqual(sayOf([[1, 2, 3, 4], [5]], { mode: 'teams', teams: 2 }, names), { ready: false, say: 'En la mesa del planeta hay una sola persona.' });
  assert.deepEqual(sayOf([[1, 2, 3], [4, 5]], { mode: 'duo' }, names), { ready: true, say: 'La mesa del cohete es de 3: jugará todos contra todos.' });
  assert.equal(sayOf([], { mode: 'teams', teams: 2 }, names).ready, false);
});

test('las que piden atención suben, menos con todo tapado: en la pizarra se notaría', () => {
  const cards = [{ id: 'a', flags: {} }, { id: 'b', flags: { note: true } }];
  assert.deepEqual(byNeed(cards, new Set()).map((c) => c.id), ['a', 'b']);
  assert.deepEqual(byNeed(cards, new Set(['a'])).map((c) => c.id), ['b', 'a']);
});

test('a qué se juega, con el nombre de la lista', () => {
  assert.deepEqual(chips({ mode: 'teams', words: 'class', topics: [], list: 3, answer: 'write', english: 'off' }, { lists: [{ id: 3, name: 'El relieve' }] }), ['Por equipos', 'El relieve', 'Escribiendo']);
});

/** La clase con el profe en su página. Los de la clase, por el cable: `kid.ws`. */
async function clase(t, { ruta = '/dibuja', connect = 19, size = {}, before = () => {} } = {}) {
  const { srv, teacher, people, group } = await openClass({ speed: 1 });
  t.after(() => srv.close());
  for (const kid of people.slice(0, connect)) await srv.connect(kid);
  await before({ srv, teacher, people, group });
  const page = await abrir(t, srv, teacher, `#/mis-clases/${group}${ruta}`, { width: 1366, height: 657, ...size });
  if (page) page.setDefaultTimeout(20_000);
  return { srv, teacher, people, group, page };
}
const inside = (page, sel) => page.locator(sel).evaluateAll((all) => all.map((el) => { const b = el.getBoundingClientRect(); return { say: el.textContent.trim(), ok: b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1, h: Math.round(b.height) }; }).filter((x) => x.h && (!x.ok || x.h < 44)));
const until = async (get, why, ms = 15_000) => { for (let n = 0; n < ms / 100; n++) { const x = await get(); if (x) return x; await sleep(100); } assert.fail(why); };

test('repartir a 19 con dos que faltan, solo con el teclado; entran, empieza, y las palabras tapadas no están en ningún sitio de la página', O, async (t) => {
  const { srv, people, group, page } = await clase(t, { connect: 17 }); if (!page) return;
  await page.waitForSelector('.dib-reparto');
  assert.equal(await page.locator('.dib-reparto__q [aria-checked=true]').count(), 17, 'los que están conectados, marcados');
  assert.deepEqual(await inside(page, '.dib-reparto button'), [], 'todo se ve sin bajar y se puede tocar');
  // cambiar a alguien de mesa: su nombre, y «Aquí»
  const first = page.locator('.dib-reparto__t li button').first(), who = await first.evaluate((b) => b.firstChild.textContent);
  await first.focus(); await page.keyboard.press('Enter');
  const here = page.locator('.dib-reparto__t').nth(1).locator('button', { hasText: 'Aquí' });
  await here.focus(); await page.keyboard.press('Enter');
  assert.equal(await page.locator('.dib-reparto__t').nth(1).locator('li button', { hasText: who }).count(), 1);
  assert.match(await page.evaluate(() => document.activeElement.textContent), new RegExp(who), 'el foco sigue con quien se ha movido');
  await page.locator('[data-k=repartir]').focus(); await page.keyboard.press('Enter');
  await page.waitForSelector('.dib-profe');
  const codes = [...new Set(people.slice(0, 17).map((p) => srv.hub.placeOf(p.id, group)?.code))];
  assert.equal(codes.length, 4); assert.equal(await page.locator('.dib-vista').count(), 4);

  for (const kid of people.slice(0, 17)) { await ok(kid, C2S.join, { code: srv.hub.placeOf(kid.id, group).code }); }
  await page.locator('[data-k=empezar]').click();
  const words = await until(() => { const all = codes.map((c) => srv.room(c).engine.t.state).filter((s) => s?.card).map((s) => s.card.w); return all.length === 4 && all; }, 'empiezan las cuatro');
  await page.waitForFunction(() => document.querySelectorAll('.dib-vista canvas').length >= 4);
  const leaks = async () => { const html = (await page.content()).toLowerCase(); return words.filter((w) => new RegExp(`(?<!\\p{L})${w.toLowerCase()}(?!\\p{L})`, 'u').test(html)); };      // enteras: «diente» está dentro de «pendiente»
  assert.deepEqual(await leaks(), [], 'ni en el texto, ni en title, ni en aria-label');
  assert.deepEqual(await inside(page, '.dib-profe button'), []);
  await page.locator('.dib-profe__v').click();
  assert.deepEqual((await until(async () => { const l = await leaks(); return l.length === 4 && l; }, 'al enseñarlas, las cuatro')).sort(), [...words].sort());
  await page.locator('.dib-profe__v').click();
  assert.deepEqual(await leaks(), [], 'y al volver a taparlas, fuera');

  // al irse no queda nada mirando
  await page.evaluate((id) => { location.hash = `#/mis-clases/${id}`; }, group);
  await page.waitForSelector('[data-act=dibuja]');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dib-llena')), false);
  assert.deepEqual(page.fallos, []);
});

test('mandar en una mesa: «¿Seguro?», quitar el lápiz, «Este no vale», parar y la última vuelta', O, async (t) => {
  let code;
  const { srv, people, page } = await clase(t, { connect: 4, before: async ({ srv: s, teacher, people: all, group }) => {
    await s.connect(teacher);
    code = (await ok(teacher, C2S.classDo, { group, do: 'open', config: { mode: 'all', length: 'short' }, tables: [all.slice(0, 4).map((p) => p.id)] })).codes[0];
    for (const kid of all.slice(0, 4)) await ok(kid, C2S.join, { code });
    await ok(teacher, C2S.classDo, { group, do: 'start', code });
  } }); if (!page) return;
  const state = () => srv.room(code).engine.t.state, button = (say) => page.locator('.dib-vista .dib-orden', { hasText: say }), twice = async (say) => { await button(say).click(); await page.locator('.dib-orden.es-seguro').click(); };
  await page.waitForSelector('.dib-vista');
  const drawing = async () => { const s = await until(() => state()?.phase === 'draw' && state(), 'dibujando'); return s.n; };
  const now = await drawing();
  await button('Quitar').click(); assert.equal(await page.locator('.dib-orden.es-seguro').count(), 1, 'un toque solo pregunta'); assert.equal(state().n, now);
  await sleep(3400); assert.equal(await page.locator('.dib-orden.es-seguro').count(), 0, 'y a los 3 segundos se le pasa');
  await twice('Quitar'); await until(() => state().n > now, 'pasa el turno');
  const then = await drawing();
  await twice('Este no vale'); await until(() => state().n > then, 'ese dibujo no vale');
  await page.locator('[data-k=pausa]').click(); await until(() => last(people[0]).draw.stopped, 'se para'); await until(async () => /En pausa/.test(await page.locator('.dib-vista').innerText()), 'y se dice con palabras, no solo con color');
  await page.locator('[data-k=pausa]').click(); await until(() => !last(people[0]).draw.stopped, 'y sigue');
  await page.locator('[data-k=acabando]').click(); await until(() => state().ringing, 'última vuelta'); await until(() => page.locator('[data-k=acabando]').isDisabled(), 'solo se puede una vez');
  assert.deepEqual(page.fallos, []);
});

test('un aviso: tapado y sin nombres hasta que se pide', O, async (t) => {
  const words = ['paraguas'];
  const { page } = await clase(t, { connect: 0, before: ({ srv, people: [ana, leo], group }) => {
    words.push(ana.username, leo.username);
    srv.services.draw.report({ group, user: ana.id, by: leo.id, game: 'una', sheet: '1.0', sign: 'cohete', word: 'paraguas', log: createWriter().begin(0, 0, 100, 100) });
  } }); if (!page) return;
  await page.waitForSelector('.dib-reparto'); await page.locator('[data-k=avisos]').click(); await page.waitForSelector('.dib-avisos');
  const said = () => page.locator('.dib-avisos').evaluate((el) => el.outerHTML);
  for (const w of words) assert.ok(!(await said()).includes(w), `${w}, aún no`);
  await page.getByText('Ver el dibujo').click(); let html = await said();
  assert.ok(html.includes(words[0]) && html.includes(words[1]) && !html.includes(words[2]), 'quién ha avisado, solo si se pide');
  await page.getByText('Ver quién ha sido').click(); html = await said(); assert.ok(html.includes(words[2]));
  assert.deepEqual(page.fallos, []);
});

test('el aviso, desde el inicio: sin nombres ni palabra, y lleva a la ventana', O, async (t) => {
  let names;
  const { page, group } = await clase(t, { ruta: '', connect: 0, before: ({ srv, people: [ana, leo], group: g }) => {
    names = ['paraguas', ana.username, leo.username];
    srv.services.draw.report({ group: g, user: ana.id, by: leo.id, game: 'una', sheet: '1.0', sign: 'cohete', word: 'paraguas', log: createWriter().begin(0, 0, 100, 100) });
  } }); if (!page) return;
  for (const home of ['#/inicio', '#/juegos']) {
    await page.evaluate((x) => { location.hash = x; }, home);
    const box = page.locator('.inicio-dibujos:visible'); await box.waitFor();
    const text = await box.innerText(); assert.match(text, /Han avisado de 1 dibujo/); for (const w of names) assert.ok(!text.includes(w));
  }
  await page.locator('.inicio-dibujos:visible a').click(); await page.waitForSelector('.dib-avisos');
  assert.match(page.url(), new RegExp(`mis-clases/${group}/dibuja`));
  await page.getByText('Ver el dibujo').click(); await page.keyboard.press('Escape'); await page.waitForSelector('.modal', { state: 'detached' });
  assert.match(await page.locator('.dib-reparto [data-k=avisos]').innerText(), /1 dibujo avisado/);
  assert.match(await page.locator('.dib-reparto h1').innerText(), /^Pictionary/);
  assert.deepEqual(page.fallos, []);
});

test('mis listas: 40 palabras con tres que no valen, y traer las de un crucigrama solo si tiene', O, async (t) => {
  const { srv, teacher, page } = await clase(t, { connect: 0 }); if (!page) return;
  const good = 'volcán río montaña valle isla playa bosque desierto lago cabo golfo península cordillera delta meseta llanura glaciar cascada acantilado cueva océano mar nube lluvia nieve viento trueno relámpago arcoíris niebla hielo granizo sol luna estrella planeta cometa'.split(' ');
  await page.waitForSelector('.dib-reparto'); await page.locator('[data-k=mas]').click(); await page.locator('[data-act=lista-nueva]').click();
  assert.equal(await page.locator('[data-act=traer]').count(), 0, 'sin crucigramas, ni se nombran');
  await page.locator('.dib-lista input').fill('El relieve'); await page.locator('.dib-lista__t').fill([...good, good[0], 'una frase que no cabe en ninguna tarjeta del juego', '3x4=12'].join('\n'));
  await until(async () => /37 palabras/.test(await page.locator('.dib-lista__n').innerText()), 'las que valen'); assert.equal(await page.locator('.dib-lista__d li').count(), 3, 'y las que no, con el motivo');
  await page.locator('[data-act=guardar-lista]').click(); await until(() => srv.services.draw.lists.list(teacher.id).length, 'se guarda');
  assert.equal(srv.services.draw.lists.list(teacher.id)[0].words.length, 37);

  const made = await teacher.client.post('/api/assignments/words', { words: ['mapa', 'norte', 'sur', 'este', 'oeste', 'escala'].map((word) => ({ word, clue: 'una pista cualquiera' })), secret: '', auto: false, seed: 1 });
  assert.equal(made.status, 200);
  await page.keyboard.press('Escape'); await page.waitForSelector('.modal', { state: 'detached' });
  await page.locator('[data-k=mas]').click(); await page.locator('.dib-mas__l li button').first().click();
  await page.locator('[data-act=traer]').click(); await page.locator('.dib-traer button').first().click();
  assert.match(await page.locator('.dib-lista__t').inputValue(), /mapa\nnorte/);
  assert.deepEqual(page.fallos, []);
});

test('mis listas: si la lista se abre antes de que lleguen los crucigramas, «Traer» sale al llegar, sin perder lo escrito', O, async (t) => {
  const { page } = await clase(t, { connect: 0, before: async ({ teacher }) => { const made = await teacher.client.post('/api/assignments/words', { words: ['mapa', 'norte', 'sur', 'este', 'oeste', 'escala'].map((word) => ({ word, clue: 'una pista cualquiera' })), secret: '', auto: false, seed: 1 }); assert.equal(made.status, 200); } }); if (!page) return;
  let llegan = null; const held = new Promise((done) => { llegan = done; });
  await page.route('**/api/assignments/words', async (route) => { await held; await route.continue(); });
  await page.waitForSelector('.dib-reparto'); await page.locator('[data-k=mas]').click(); await page.locator('[data-act=lista-nueva]').click();
  await page.locator('.dib-lista__t').click(); await page.keyboard.type('nube');
  assert.equal(await page.locator('[data-act=traer]').count(), 0, 'aún no han llegado');
  llegan(); await page.waitForSelector('[data-act=traer]');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'dib-lista__t', 'el cursor sigue donde se escribía');
  await page.locator('[data-act=traer]').click(); await page.locator('.dib-traer button').first().click();
  assert.match(await page.locator('.dib-lista__t').inputValue(), /^nube\n[\s\S]*norte/);
  assert.deepEqual(page.fallos, []);
});

test('apagado en el panel: ni se reparte ni sale en la clase, pero quedan los avisos y las listas', O, async (t) => {
  const { page, group } = await clase(t, { connect: 0, before: ({ srv, teacher }) => { srv.services.control.update(teacher.id, { modes: { draw: false } }); } }); if (!page) return;
  await page.waitForSelector('.dib-fuera');
  assert.equal(await page.locator('.dib-reparto, [data-k=repartir]').count(), 0); assert.equal(await page.locator('[data-act=lista-nueva]').count(), 1);
  await page.evaluate((id) => { location.hash = `#/mis-clases/${id}`; }, group); await page.waitForSelector('[data-act=directo], .mcp'); await sleep(800);
  assert.equal(await page.locator('[data-act=dibuja]:visible').count(), 0);
  assert.deepEqual(page.fallos, []);
});
