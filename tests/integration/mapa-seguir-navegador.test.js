// «Seguir jugando» recuerda el último juego (docs/MAPA-JUEGOS.md §2), en un navegador de verdad: lo que está a medias en otro juego no lo tapa, vale en
// otro ordenador, entrando con la contraseña, con la red lenta y con el botón de volver, y en Clásicos dice cuál de ellos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTableServer } from '../mesas-kit.js';
import { newTeacher } from '../clases-kit.js';
import { solutionOf } from '../fixtures/crosswords.js';
import { abrir, OPTS } from '../navegador-kit.js';

const FLAGS = JSON.stringify({ tutorialDone: true, onlineIntroSeen: true, classicsCardsSeen: true });

async function monta(t) {
  const srv = await startTableServer({ classics: 'real', crosswords: true, timings: { scale: 1 } }); t.after(() => srv.close());
  const nora = await srv.registerUser({ username: 'Nora' }), profe = await newTeacher(srv);
  srv.db.prepare('UPDATE users SET flags = ?').run(FLAGS);
  const ultimo = (who) => srv.services.gamesMenu.view(srv.services.users.requireById(who.id));
  const entra = async (who, ruta = '#/juegos', { sesion = true } = {}) => {
    const page = await abrir(t, srv, sesion ? who : { client: { cookies: [] } }, '#/privacidad', { width: 1366, height: 657, serviceWorkers: 'block' }); if (!page) return null;
    page.setDefaultTimeout(20_000);
    await page.addInitScript((id) => { try { localStorage.setItem('tg:inicio:dia', JSON.stringify({ [id]: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date()) })); } catch { /* about:blank */ } }, who.id);
    await page.goto('about:blank'); await page.goto(`${srv.url}/${ruta}`);
    page.lista = (ruta2) => page.waitForFunction((r) => location.hash.startsWith(r) && !document.querySelector('.juegos') && !document.querySelector('#view[aria-busy]'), ruta2);
    page.ve = async (ruta2) => { await page.evaluate((r) => { location.hash = r; }, ruta2); await page.lista(ruta2); };
    page.mapa = async () => { await page.waitForFunction(() => document.querySelector('.mj-mundo') && !document.querySelector('#view[aria-busy]')); await page.waitForTimeout(500); };
    page.vuelve = async () => { await page.evaluate(() => { location.hash = '#/juegos'; }); await page.mapa(); };
    page.boton = async () => (await page.locator('.mj-seguir__texto').innerText()).replace(/\s*\n\s*/g, ' | ');
    return page;
  };
  /** Un crucigrama con una palabra puesta. */
  const crucigrama = async (who, play = 'barrio-01') => {
    assert.equal((await who.client.post('/api/crosswords/plays', { play })).status, 200);
    assert.equal((await who.client.post(`/api/crosswords/plays/${play}/word`, { row: 0, word: solutionOf(srv.services.crosswordContent.get(play)).rows[0] })).status, 200);
  };
  return { srv, nora, profe, entra, ultimo, crucigrama };
}

test('un crucigrama y una partida a medias no tapan el último juego; al volver al suyo, se continúan', OPTS, async (t) => {
  const { nora, entra, crucigrama } = await monta(t);
  await crucigrama(nora); assert.equal((await nora.client.post('/api/games', { mode: 'classic', packIds: ['alfa'], difficulty: 1, count: 10 })).status, 200);
  const page = await entra(nora); if (!page) return;
  await page.locator('[data-focus-key=juego-torres]').click(); await page.lista('#/torres'); await page.vuelve();
  assert.equal(await page.boton(), 'Seguir jugando | Torres de la Galaxia');
  await page.locator('[data-focus-key=juego-crosswords]').click(); await page.lista('#/crucigramas');
  assert.match(await page.locator('.cruc-hero').innerText(), /1 de \d/, 'dentro de su juego se ve lo primero'); await page.vuelve();
  assert.match(await page.boton(), /Crucigramas · 1 de \d+ palabras/);
  await page.locator('[data-focus-key=juego-trivia]').click(); await page.lista('#/inicio'); await page.vuelve();
  assert.match(await page.boton(), /TriviGalaxia · partida rápida a medias/);
  await page.locator('[data-focus-key=juego-birds]').click(); await page.lista('#/birds'); await page.vuelve();
  assert.equal(await page.boton(), 'Seguir jugando | Multiplica Birds');
  assert.deepEqual(page.fallos, []);
});

test('en Clásicos dice y abre el juego concreto, también desde otro ordenador y al llegar con un código', OPTS, async (t) => {
  const { srv, nora, entra, ultimo } = await monta(t), page = await entra(nora); if (!page) return;
  for (const [ruta, name, abre] of [['#/ajedrez', 'Ajedrez', '#/ajedrez'], ['#/clasicos/cartas/crear', 'La Última Carta', '#/clasicos/cartas/crear'], ['#/clasicos/dibuja/crear', 'Dibuja y adivina', '#/clasicos/dibuja/crear']]) {
    await page.ve('#/clasicos'); await page.ve(ruta); await page.vuelve();
    assert.equal(await page.boton(), `Seguir jugando | ${name}`);
    await page.locator('.mj-seguir').click(); await page.lista(abre);
  }
  // la mesa a la que se entra con un código no dice en la dirección de qué juego es
  const leo = await srv.player({ username: 'Leo' }), code = await srv.open(leo, [], { game: 'chess' });
  await page.ve(`#/clasicos/mesa/${code}`); await page.waitForSelector('.cla-sala[data-juego=chess][data-ver=lobby]');
  for (let i = 0; i < 40 && ultimo(nora).inside !== 'chess'; i++) await page.waitForTimeout(50);
  assert.deepEqual([ultimo(nora).last, ultimo(nora).inside], ['classics', 'chess']);
  await page.context().close();
  const other = await entra(nora); await srv.hub.forgetUser?.(nora.id); await other.reload(); await other.mapa();
  assert.match(await other.boton(), /Ajedrez/);
  // con el ajedrez apagado, el menú de Clásicos
  srv.services.control.update(null, { modes: { chess: false } }); await other.reload(); await other.mapa();
  assert.doesNotMatch(await other.boton(), /\| Ajedrez/);
  assert.deepEqual([...page.fallos, ...other.fallos], []);
});

test('al entrar con la contraseña directo a un juego, y al recargar dentro, queda apuntado en la cuenta', OPTS, async (t) => {
  const { nora, entra, ultimo } = await monta(t);
  assert.equal((await nora.client.post('/api/games-menu/visit', { gameId: 'torres' })).status, 200);
  const page = await entra(nora, '#/entrar?volver=/jugar', { sesion: false }); if (!page) return;
  await page.locator('input').nth(0).fill('Nora'); await page.locator('input[type=password]').fill(nora.password); await page.keyboard.press('Enter');
  await page.lista('#/jugar'); await page.waitForTimeout(500);
  assert.equal(ultimo(nora).last, 'trivia', 'aunque los avisos no hubieran llegado');
  await page.vuelve(); assert.equal(await page.boton(), 'Seguir jugando | TriviGalaxia');
  await page.ve('#/crucigramas'); await page.vuelve(); assert.equal(await page.boton(), 'Seguir jugando | Crucigramas');
  await page.ve('#/torres'); await page.reload(); await page.lista('#/torres'); await page.vuelve();
  assert.equal(await page.boton(), 'Seguir jugando | Torres de la Galaxia'); assert.equal(ultimo(nora).last, 'torres');
  assert.deepEqual(page.fallos, []);
});

test('una pestaña que se quedó abierta: si mientras jugó a otro en otro ordenador, al volver a entrar en el de antes vuelve a ser el último', OPTS, async (t) => {
  const { nora, entra, ultimo } = await monta(t), page = await entra(nora); if (!page) return;
  await page.locator('[data-focus-key=juego-torres]').click(); await page.lista('#/torres'); await page.vuelve();
  assert.equal((await nora.client.post('/api/games-menu/visit', { gameId: 'crosswords' })).status, 200);       // en casa
  await page.waitForTimeout(700);       // un segundo clic en el mismo sitio, antes, no cuenta
  await page.locator('[data-focus-key=juego-torres]').click(); await page.lista('#/torres'); await page.vuelve();
  assert.equal(await page.boton(), 'Seguir jugando | Torres de la Galaxia'); assert.equal(ultimo(nora).last, 'torres');
  assert.deepEqual(page.fallos, []);
});

test('con la red lenta: un GET /api/me pedido antes no pisa lo nuevo, dos juegos seguidos se apuntan en orden y un corte se arregla solo', OPTS, async (t) => {
  const { nora, entra, ultimo } = await monta(t);
  await nora.client.post('/api/games-menu/visit', { gameId: 'torres' });
  const page = await entra(nora); if (!page) return;
  let llegan = 0;
  await page.route('**/api/me?*', async (route) => { const response = await route.fetch(); await new Promise((done) => setTimeout(done, 1500)); await route.fulfill({ response }); llegan++; });
  await page.evaluate(() => { window.TG.session.refresh(); }); await page.waitForTimeout(300);
  await page.ve('#/crucigramas'); await page.vuelve(); while (!llegan) await page.waitForTimeout(100); await page.waitForTimeout(300);
  assert.equal(await page.boton(), 'Seguir jugando | Crucigramas'); await page.unrouteAll({ behavior: 'wait' });
  // la primera visita tarda más que la segunda
  let n = 0; await page.route('**/games-menu/visit', async (route) => { if (!n++) await new Promise((done) => setTimeout(done, 1200)); await route.continue(); });
  await page.ve('#/torres'); await page.ve('#/clasicos'); await page.waitForTimeout(2000);
  assert.equal(ultimo(nora).last, 'classics'); await page.unroute('**/games-menu/visit');
  // sin red no se ha podido apuntar: se ve bien aquí, y en cuanto vuelve se guarda
  await page.route('**/games-menu/visit', (route) => route.abort()); await page.ve('#/crucigramas'); await page.waitForTimeout(300); await page.unroute('**/games-menu/visit');
  assert.equal(ultimo(nora).last, 'classics');
  await page.evaluate(() => window.TG.session.refresh()); await page.vuelve(); assert.equal(await page.boton(), 'Seguir jugando | Crucigramas'); await page.waitForTimeout(300);
  assert.equal(ultimo(nora).last, 'crosswords');
  assert.deepEqual(page.fallos, []);
});

test('pasar por el inicio de TriviGalaxia sin elegirlo no es jugar: el profe que vuelve de Mis clases y el botón de volver', OPTS, async (t) => {
  const { profe, entra, ultimo } = await monta(t);
  await profe.client.post('/api/games-menu/visit', { gameId: 'crosswords' });
  const page = await entra(profe, '#/mis-clases'); if (!page) return;
  await page.lista('#/mis-clases'); await page.locator('.screen-head button').first().click(); await page.lista('#/inicio'); await page.vuelve();
  assert.equal(await page.boton(), 'Seguir jugando | Crucigramas'); assert.equal(ultimo(profe).last, 'crosswords');
  await page.goBack(); await page.lista('#/inicio'); await page.vuelve(); assert.equal(await page.boton(), 'Seguir jugando | Crucigramas', 'con el botón de volver del navegador');
  for (const ruta of ['#/paquetes', '#/clasificaciones', '#/clase']) { await page.ve(ruta); await page.vuelve(); assert.equal(await page.boton(), 'Seguir jugando | Crucigramas', ruta); }
  // elegirlo en el mapa, o jugar, sí
  await page.locator('[data-focus-key=juego-trivia]').click(); await page.lista('#/inicio'); await page.vuelve(); assert.equal(await page.boton(), 'Seguir jugando | TriviGalaxia');
  assert.equal(ultimo(profe).last, 'trivia');
  assert.deepEqual(page.fallos, []);
});
