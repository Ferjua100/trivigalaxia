// El mapa de juegos en un navegador de verdad (docs/MAPA-JUEGOS.md): cabe en los portátiles de clase con 3, 4 y 14 juegos, teclado, viaje, favoritos,
// «Hoy», lo de todos los juegos y el mando del profe. Con FOTOS=carpeta, deja lo que se ve. Los juegos de más solo existen aquí: se añaden al vuelo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTableServer } from '../mesas-kit.js';
import { newGroup, newTeacher, sendHomework } from '../clases-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const FLAGS = JSON.stringify({ tutorialDone: true, onlineIntroSeen: true, classicsCardsSeen: true }), PC = { width: 1366, height: 657, serviceWorkers: 'block' };
const MORE = Array.from({ length: 10 }, (_, i) => ({ id: `extra${i}`, name: ['Torres de la Galaxia', 'Uno de Muchos', 'Otro Más Largo'][i % 3], art: ['torres', 'trivia', 'crosswords', 'classics'][i % 4], tags: [['solo', 'calculo'], ['amigos', 'palabras']][i % 2] }));

async function monta(t) {
  const srv = await startTableServer({ classics: 'real', crosswords: true, timings: { scale: 1 } }); t.after(() => srv.close());
  const nora = await srv.registerUser({ username: 'Nora' }), profe = await newTeacher(srv), group = await newGroup(profe);
  srv.db.prepare('UPDATE users SET flags = ?, coins = 1240 WHERE id = ?').run(FLAGS, nora.id);
  assert.equal((await nora.client.post('/api/groups/join', { code: group.code })).status, 200);
  await sendHomework(srv, profe, group);
  /** Entra ya con el día nuevo visto, y con `n` juegos. */
  const entra = async (who, ruta = '#/juegos', { n = 5, ...opts } = {}) => {
    const page = await abrir(t, srv, who, '#/privacidad', { ...PC, ...opts }); if (!page) return null;
    page.setDefaultTimeout(20_000);
    await page.addInitScript((id) => { try { localStorage.setItem('tg:inicio:dia', JSON.stringify({ [id]: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date()) })); } catch { /* about:blank */ } }, who.id);
    if (n > 5) await conMas(page.context(), MORE.slice(0, n - 5));
    await page.goto('about:blank'); await page.goto(`${srv.url}/${ruta}`);
    page.mapa = async () => { await page.waitForFunction(() => document.querySelector('.mj-mundo') && !document.querySelector('#view[aria-busy]')); await page.waitForFunction(() => [...document.querySelectorAll('.mj-mundo__arte')].every((a) => a.firstChild)); await page.waitForTimeout(400); };
    page.foco = () => page.evaluate(() => document.activeElement?.dataset.focusKey);
    page.foto = (name) => process.env.FOTOS && page.screenshot({ path: `${process.env.FOTOS}/${name}.png` });
    if (ruta === '#/juegos') await page.mapa();
    return page;
  };
  return { srv, nora, profe, group, entra };
}
async function conMas(context, more) {
  const change = (glob, fn) => context.route(glob, async (route) => { const response = await route.fetch(); await route.fulfill({ response, body: fn(await response.text()) }); });
  await change('**/js/core/games.js', (s) => s.replace('].map(Object.freeze));', `${more.map((g) => `{ id: '${g.id}', name: '${g.name}', home: '/jugar', online: '/online', mode: null, notice: null, nav: NAV_ITEMS }`).join(',')}].map(Object.freeze));`));
  await change('**/shared/games-menu.js', (s) => s.replace('].map(Object.freeze));', `${more.map((g) => JSON.stringify({ ...g, mode: null, base: true, inside: [] })).join(',')}].map(Object.freeze));`));
  await context.route('**/img/mapa/extra*.svg', async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace(/extra\d+/, (id) => more.find((g) => g.id === id).art) }) }));
}
/** Todo lo que se toca se ve entero, nadie lo tapa y mide al menos 44 px de alto. */
const estorbos = (page) => page.evaluate(() => {
  const out = [], hoja = !!document.querySelector('.mj-hoy__cerrar')?.checkVisibility();
  if (document.querySelector('.juegos').scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth) out.push('la pantalla se desplaza');
  const map = document.querySelector('.mj-mapa'), box = map.getBoundingClientRect(), runs = map.classList.contains('corre');
  for (const el of document.querySelectorAll('.juegos :is(button, a)')) {
    if (!el.checkVisibility() || (hoja && el.closest('.mj-hoy'))) continue;
    const r = el.getBoundingClientRect(), name = el.dataset.focusKey ?? el.className, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (r.height < 44) out.push(`${name}: ${Math.round(r.height)} px de alto`);
    if (runs && el.closest('.mj-mundo') && (r.bottom > box.bottom || r.top < box.top)) continue;                   // está más abajo: se llega desplazando
    if (el.closest('.mj-filtros') && innerWidth < 640) continue;                                                     // en el móvil van en una tira
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`${name}: se sale`);
    else if (!el.contains(document.elementFromPoint(cx, cy))) out.push(`${name}: lo tapa ${document.elementFromPoint(cx, cy)?.className}`);
  }
  const [keep, first] = ['.mj-seguir', '.mj-acciones .btn:not([hidden])'].map((q) => document.querySelector(q).getBoundingClientRect());
  if (first.left < keep.right && first.bottom > keep.top) out.push('«Seguir jugando» y los botones se pisan');
  for (const b of document.querySelectorAll('.mj-rotulo b, .mj-cinta span, .mj-comun__uno b, .mj-seguir__texto b')) if (b.checkVisibility() && b.scrollWidth > b.clientWidth + 1 && getComputedStyle(b).display !== 'inline') out.push(`«${b.textContent}» no cabe`);
  return out;
});

test('cabe entero y sin pisarse en los cuatro portátiles, la tableta y el móvil, con 3, 4, 5 y 14 juegos', { ...OPTS, timeout: 180_000 }, async (t) => {
  const { srv, profe, group, nora, entra } = await monta(t);
  assert.equal((await profe.client.put(`/api/games-menu/featured/${group.id}`, { gameId: 'classics' })).status, 200);
  for (const n of [3, 4, 5, 14]) {
    srv.services.control.update(null, { modes: { torres: n > 3, birds: n > 4 } });
    const page = await entra(nora, '#/juegos', { n }); if (!page) return;
    assert.equal(await page.locator('.mj-mundo').count(), n);
    assert.equal(await page.locator('.mj-filtros').isVisible(), n === 14, 'los filtros, desde seis'); assert.equal(await page.getByRole('button', { name: 'Buscar' }).isVisible(), n === 14, 'la lupa, desde diez');
    for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [1536, 730], [1024, 768], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(350); await page.foto(`${width}x${height}-${n}`);
      assert.deepEqual(await estorbos(page), [], `${n} juegos en ${width}×${height}`);
      assert.equal(await page.locator('.mj-hoy').isVisible(), width >= 640, '«Hoy», siempre a la vista menos en el móvil');
      if (width >= 1024) assert.equal(await page.locator('.mj-mapa.corre').count(), 0, `${n} mundos a la vista sin desplazarse en ${width}×${height}`);
    }
    if (n === 14) {
      await page.setViewportSize({ width: 1366, height: 657 }); await page.locator('[data-filtro=palabras]').click(); assert.ok(await page.locator('.mj-mundo.es-gris').count() > 3);
      await page.keyboard.press('Escape'); assert.equal(await page.locator('.mj-mundo.es-gris').count(), 0);
      await page.getByRole('button', { name: 'Buscar' }).click(); await page.waitForSelector('.mj-busca__campo:focus'); await page.keyboard.type('AJEDRE'); assert.deepEqual(await page.locator('.mj-busca__lista li:visible b').allInnerTexts(), ['Clásicos']);
      await page.keyboard.press('Enter'); await page.waitForFunction(() => location.hash === '#/clasicos');
    }
    assert.deepEqual(page.fallos, []); await page.context().close();
  }
});

test('con el teclado: de «Seguir jugando» al mundo de debajo, F guarda en favoritos e Intro entra; el viaje se salta', OPTS, async (t) => {
  const { srv, nora, entra } = await monta(t), page = await entra(nora, '#/juegos', { reducedMotion: 'no-preference' }); if (!page) return;
  assert.equal(await page.foco(), 'juegos-seguir', 'Intro sigue jugando');
  await page.keyboard.press('ArrowDown'); assert.match(await page.foco(), /^juego-(crosswords|classics)$/);
  await page.locator('[data-focus-key=juego-trivia]').focus(); await page.keyboard.press('ArrowRight'); assert.equal(await page.foco(), 'juego-crosswords');
  await page.keyboard.press('f'); await page.waitForFunction(() => document.querySelector('[data-id=crosswords] .mj-estrella').getAttribute('aria-pressed') === 'true');
  for (let i = 0; i < 40 && !srv.services.gamesMenu.view(srv.services.users.requireById(nora.id)).favorites.length; i++) await page.waitForTimeout(50);
  assert.deepEqual(srv.services.gamesMenu.view(srv.services.users.requireById(nora.id)).favorites, ['crosswords'], 'guardado en su cuenta');
  assert.equal(await page.locator('.mj-mundos [tabindex="0"]').count(), 2, 'con el tabulador, un mundo y su estrella: no hay que pasar por todos');
  // el viaje: un clic en cualquier sitio lo acaba, y ese clic no abre lo que hubiera debajo
  await page.locator('[data-focus-key=juego-classics]').click(); await page.waitForSelector('.mj-nave.vuela');
  const shop = await page.locator('[data-comun=tienda]').boundingBox(); await page.mouse.click(shop.x + 60, shop.y + 20);
  await page.waitForFunction(() => location.hash === '#/clasicos'); await page.waitForTimeout(600); assert.equal(await page.evaluate(() => location.hash), '#/clasicos');
  await page.goBack(); await page.mapa(); assert.match(await page.locator('.mj-seguir').innerText(), /Seguir jugando\s+Clásicos/, 'el último al que se ha entrado');
  assert.deepEqual(page.fallos, []);
});

test('la tienda y la colección, antes de elegir juego: menú de todos y volver al mapa; desde un juego, a ese juego', OPTS, async (t) => {
  const { srv, nora, entra } = await monta(t), page = await entra(nora); if (!page) return;
  assert.match(await page.locator('.mj-comun').innerText(), /Nora\s+Nivel \d+\s+Mi colección\s+Tienda\s+1\.240\s+Amigos/);
  const back = () => page.locator('.screen-head button').first().click();
  for (const id of ['tienda', 'coleccion', 'perfil', 'amigos']) {
    await page.locator(`[data-comun=${id}]`).click(); await page.waitForFunction((h) => location.hash === `#/${h}` && !document.querySelector('.juegos') && !document.querySelector('#view[aria-busy]'), id); await page.waitForTimeout(300);
    assert.deepEqual(await page.locator('.mainnav a[href^="#/"]:visible').evaluateAll((all) => [...new Set(all.map((a) => a.getAttribute('href')))]), ['#/juegos', '#/coleccion', '#/tienda', '#/amigos', '#/perfil'], id);
    if (['tienda', 'coleccion'].includes(id)) await back(); else await page.locator('.mainnav a[href="#/juegos"]:visible').first().click();
    await page.mapa();
  }
  await page.locator('[data-focus-key=juego-crosswords]').click(); await page.waitForFunction(() => location.hash === '#/crucigramas' && !document.querySelector('.juegos'));
  await page.evaluate(() => { location.hash = '#/tienda'; }); await page.waitForSelector('.tienda-card');
  assert.equal(await page.locator('.mainnav [data-id=inicio][href="#/crucigramas"]').isVisible(), true, 'desde un juego, el menú es el de ese juego');
  await page.goto('about:blank'); await page.goto(`${srv.url}/#/coleccion`); await page.waitForSelector('.screen-head'); await page.waitForTimeout(500); await back(); await page.waitForFunction(() => location.hash === '#/perfil');
  assert.deepEqual(page.fallos, []);
});

test('«Hoy»: el premio se recoge sin salir del mapa, y en el móvil es una hoja que se abre y se cierra', OPTS, async (t) => {
  const { srv, nora, entra } = await monta(t), page = await entra(nora, '#/juegos', { width: 390, height: 844, hasTouch: true }); if (!page) return;
  assert.equal(await page.locator('.mj-hoy').isVisible(), false); await page.locator('.mj-comun__hoy').click(); assert.equal(await page.locator('.mj-hoy').isVisible(), true); await page.foto('hoy-390');
  await page.keyboard.press('Escape'); assert.equal(await page.locator('.mj-hoy').isVisible(), false); assert.equal(await page.foco(), 'juegos-hoy');
  await page.setViewportSize({ width: 1366, height: 657 }); await page.waitForTimeout(300);
  assert.match(await page.locator('.mj-hoy .dbr-recuadro').innerText(), /Deberes/);
  await page.locator('[data-fila=prize] button').click(); await page.waitForSelector('.rewards');
  for (let i = 0; i < 10 && await page.locator('.rewards').count(); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
  await page.waitForSelector('[data-fila=prize] .esta-hecha, [data-fila=prize].esta-hecha'); assert.equal(new URL(page.url()).hash, '#/juegos');
  assert.equal(srv.services.daily.state(srv.services.users.requireById(nora.id)).loginReward.claimedToday, true);
  assert.deepEqual(page.fallos, []);
});

test('el profe destaca un juego en dos clics y su clase lo ve al momento; quitarlo, también', OPTS, async (t) => {
  const { nora, profe, entra } = await monta(t), child = await entra(nora); if (!child) return;
  const page = await entra(profe, '#/mis-clases');
  await page.locator('[data-act=juego-hoy]').click(); await page.foto('profe-elige'); await page.locator('[data-juego=crosswords]').click();
  await child.waitForSelector('[data-id=crosswords].es-hoy'); assert.match(await child.locator('.mj-hoy').innerText(), /Hoy jugamos a\s+Crucigramas/);
  assert.match(await page.locator('[data-act=juego-hoy]').innerText(), /Destacado: Crucigramas\s+Solo hoy/);
  await page.locator('.mcp-group').first().click(); await page.waitForSelector('.mcp-class [data-act=juego-hoy].esta-puesto');       // y en la página de la clase, igual
  await page.locator('[data-act=juego-hoy]').click(); await page.locator('[data-act=quitar-juego]').click();
  await child.waitForFunction(() => !document.querySelector('.es-hoy')); assert.doesNotMatch(await child.locator('.mj-hoy').innerText(), /Hoy jugamos a/);
  assert.deepEqual([...child.fallos, ...page.fallos], []);
});

test('lo que va mal en clase: juego apagado con la partida en marcha, deberes que no son los primeros, red lenta y doble clic pausado', OPTS, async (t) => {
  const { srv, nora, profe, group, entra } = await monta(t), leo = await srv.registerUser({ username: 'Leo' });
  const page = await entra(nora); if (!page) return;
  // doble clic pausado sobre el mundo en el que está aparcada la nave: se entra una vez y el segundo clic no cae en la pantalla nueva
  const world = await page.locator('[data-focus-key=juego-trivia]').boundingBox(), spot = [world.x + world.width / 2, world.y + world.height / 2];
  await page.mouse.click(...spot); await page.waitForTimeout(300); await page.mouse.click(...spot); await page.waitForTimeout(900);
  assert.equal(await page.evaluate(() => location.hash), '#/inicio');
  // la estrella que se marca mientras llega un GET /api/me de antes no se apaga
  await page.evaluate(() => { location.hash = '#/tienda'; }); await page.waitForSelector('.tienda-card');
  await page.waitForFunction(() => performance.now() > 10_500);
  let old = 0; await page.route('**/api/me?*', async (route) => { const response = await route.fetch(); await new Promise((done) => setTimeout(done, 1500)); await route.fulfill({ response }); old++; });
  await page.evaluate(() => { location.hash = '#/juegos'; }); await page.mapa();
  const star = page.locator('[data-id=crosswords] .mj-estrella'); await star.click();
  for (let i = 0; i < 60 && !old; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(300); assert.ok(old); assert.equal(await star.getAttribute('aria-pressed'), 'true'); await page.unroute('**/api/me?*');
  // dos toques seguidos con la primera petición atascada: se guarda lo que se ve
  let n = 0; await page.route('**/games-menu/favorites', async (route) => { if (!n++) await new Promise((done) => setTimeout(done, 700)); await route.continue(); });
  await star.click(); await page.waitForTimeout(150); await star.click(); await page.waitForTimeout(1300);
  assert.equal(await star.getAttribute('aria-pressed'), 'true'); assert.deepEqual(srv.services.gamesMenu.view(srv.services.users.requireById(nora.id)).favorites, ['crosswords']);
  // los deberes de mañana mandan en su recuadro: los que tiene a medias, para más tarde, los dice «Seguir jugando»
  const later = await sendHomework(srv, profe, group, { title: 'Para luego', dueIn: 6 }); await sendHomework(srv, profe, group, { title: 'Para mañana', dueIn: 1 });
  assert.equal((await nora.client.post('/api/games', { mode: 'homework', homeworkId: later.id })).status, 200);
  await page.reload(); await page.mapa(); assert.match(await page.locator('.mj-seguir').innerText(), /Seguir jugando\s+TriviGalaxia · deberes a medias/);
  // una mesa en marcha y el profe apaga los Clásicos: el botón grande entra igual, y la banda no tapa la tienda
  await srv.connect(nora); await srv.connect(leo); const code = await srv.play(nora, [leo], { game: 'raya' });
  srv.services.control.update(null, { modes: { classics: false } });
  await page.reload(); await page.mapa(); assert.match(await page.locator('.mj-seguir').innerText(), /Tu mesa/); assert.equal(await page.locator('[data-id=classics]').count(), 0);
  await page.waitForTimeout(500); assert.equal(await page.locator('.onglobal-mesa').count(), 0); assert.deepEqual(await estorbos(page), []);
  await page.locator('.mj-seguir').click(); await page.waitForFunction((path) => location.hash === path, `#/clasicos/mesa/${code}`);
  assert.deepEqual(page.fallos, []);
});

test('el profe ve y quita lo destacado aunque el juego esté apagado, y mirar sus clases no cuenta como jugar', OPTS, async (t) => {
  const { srv, profe, group, entra } = await monta(t), page = await entra(profe, '#/mis-clases'); if (!page) return;
  assert.equal((await profe.client.put(`/api/games-menu/featured/${group.id}`, { gameId: 'classics', days: 7 })).status, 200); srv.services.control.update(null, { modes: { classics: false } });
  await page.reload(); await page.waitForSelector('[data-act=juego-hoy].esta-puesto'); assert.match(await page.locator('[data-act=juego-hoy]').innerText(), /Destacado: Clásicos\s+Ahora está apagado/);
  await page.locator('[data-act=juego-hoy]').click(); await page.locator('[data-act=quitar-juego]').click(); await page.waitForSelector('[data-act=juego-hoy]:not(.esta-puesto)');
  await page.evaluate(() => { location.hash = '#/juegos'; }); await page.mapa(); assert.match(await page.locator('.mj-seguir').innerText(), /Empieza por aquí/);
  assert.deepEqual(page.fallos, []);
});
