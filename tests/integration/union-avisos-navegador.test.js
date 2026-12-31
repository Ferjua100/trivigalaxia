// Los avisos de los cinco juegos, juntos en un navegador de verdad: las invitaciones salen de una en una, aceptar una lleva siempre a su sala aunque la
// pantalla tarde en llegar, quien mira un resultado también las ve, y la banda de «sigue en marcha» no tapa el último botón. Pide Playwright; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { abrir, OPTS } from '../navegador-kit.js';
import { TEST_PACKS, configOf } from '../tablero-kit.js';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import { answersOf } from '../ajedrez-datos-kit.js';
import { openWs, startTestServer } from '../helpers.js';
import { restartable } from '../restart-kit.js';

const PACKS = ['uno', 'dos', 'tres'];
const PLACES = {
  sala: { hub: 'online', open: ['room_create', { mode: 'private', config: { packIds: PACKS } }], invite: 'invite_send', hash: '#/sala/' },
  crucigrama: { hub: 'crosswordRooms', open: ['cw_room_create', { mode: 'race', level: 2 }], invite: 'cw_invite', hash: '#/crucigramas/sala/' },
  viaje: { hub: 'boardRooms', open: ['bd_room_create', { config: configOf() }], invite: 'bd_invite', hash: '#/online/viaje/' },
  torneo: { hub: 'tournaments', open: ['to_create', { kind: 'friends', config: { packIds: PACKS } }], invite: 'to_invite', hash: '#/torneo/' },
  mesa: { hub: 'tableRooms', game: 'cards', open: ['tb_create', { game: 'cards', config: { calc: false } }], invite: 'tb_invite', hash: '#/clasicos/mesa/' },
  ajedrez: { hub: 'tableRooms', game: 'chess', open: ['tb_create', { game: 'chess', config: { time: 'none' } }], invite: 'tb_invite', hash: '#/clasicos/mesa/' },
};
let rid = 0;
async function setup(t, ruta, opts) {
  const srv = await startTestServer({ packs: TEST_PACKS, crosswords: true, rateLimits: false });
  t.after(() => srv.close());
  const ana = await srv.registerUser({ username: 'Navegante' }), key = `u${ana.id}`, seen = JSON.stringify({ tutorialDone: true, onlineIntroSeen: true, classicsCardsSeen: true, boardIntroSeen: true });
  srv.db.prepare('UPDATE users SET flags = ? WHERE id = ?').run(seen, ana.id);
  const hosts = {};
  const host = async (place, name = place) => {
    const user = await srv.registerUser({ username: `Amigo${Object.keys(hosts).length + 1}` }), { hub, open } = PLACES[place], [a, b] = [ana.id, user.id].sort((x, y) => x - y);
    srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, 'accepted', ?)").run(a, b, user.id, Date.now());
    const ws = await openWs(srv.wsUrl, { client: user.client, query: { board: '1', mesas: String(TABLES_CLIENT), torneo: '1', formats: '3', sounds: '1' } });
    await ws.waitFor('hello');
    const send = (type, data) => ws.send({ t: type, rid: `tavisos-${++rid}`, ...data });
    send(...open);
    const { room } = await until(() => srv.services[hub].seats.get(`u${user.id}`), `se abre ${place}`);
    hosts[name] = { place, code: room.code, room, send, key: `u${user.id}`, invite: () => send(PLACES[place].invite, { userId: ana.id }) };
    return hosts[name];
  };
  const until = async (what, why, ms = 12_000) => { const end = Date.now() + ms; for (;;) { const got = await what(); if (got) return got; if (Date.now() > end) assert.fail(`no ha pasado: ${why}`); await new Promise((r) => setTimeout(r, 40)); } };
  const page = await abrir(t, srv, ana, ruta, opts);
  const seats = () => Object.keys(PLACES).filter((place) => { const seat = srv.services[PLACES[place].hub].seats.get(key); return seat && (!PLACES[place].game || seat.room.game === PLACES[place].game); });
  const cards = () => page.locator('.onglobal-invite'), press = (act) => page.locator(`.onglobal-invite [data-act=${act}]`).click({ timeout: 5000 });
  const at = (place) => until(() => page.evaluate(() => location.hash).then((hash) => hash.startsWith(PLACES[place].hash)) , `se llega a ${place}`);
  return { srv, ana, key, page, host, until, seats, cards, press, at };
}

test('las invitaciones salen de una en una y, desde una sala, aceptar otra lleva a la suya aunque tarde', OPTS, async (t) => {
  const { page, host, until, seats, cards, press, at } = await setup(t, '#/tienda', { serviceWorkers: 'block' }); if (!page) return;
  await page.locator('.tienda-card').first().waitFor({ timeout: 20_000 });
  const torneo = await host('torneo'), sala = await host('sala'), mesa = await host('mesa');
  torneo.invite(); await cards().first().waitFor();
  sala.invite(); await page.waitForTimeout(1200);
  assert.deepEqual((await cards().allInnerTexts()).map((text) => text.replace(/\s+/g, ' ')).filter((text) => !text.includes('Torneo')), [], 'la del Trivial espera su turno');
  // la pantalla de cada sala tarda en llegar, como con el wifi del colegio
  await page.route(/views\/(clasicos-sala|cruci-sala|viaje-sala|sala|torneo-sala)\.js/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  await press('ahora-no'); await cards().first().waitFor(); await press('unirme');
  await at('sala'); await page.locator('.sala-lobby, [data-screen]').first().waitFor({ timeout: 10_000 });
  assert.deepEqual(seats(), ['sala']);
  mesa.invite(); await cards().first().waitFor(); await press('unirme');
  await until(() => seats().join() === 'mesa', 'sentada en la mesa');
  await page.waitForTimeout(3500);
  await at('mesa');
  assert.deepEqual(seats(), ['mesa']);
  assert.equal(await page.locator('#view > [data-route=clasicos-sala]').count(), 1);
  assert.deepEqual(page.fallos, []);
});

test('mirando el resultado de una partida acabada también se ven, y la banda deja llegar al último botón', OPTS, async (t) => {
  const { srv, key, page, host, until, seats, cards, press, at } = await setup(t, '#/inicio', { width: 360, height: 640, hasTouch: true, isMobile: true }); if (!page) return;
  const mesa = await host('mesa'), torneo = await host('torneo');
  await page.evaluate((code) => { location.hash = `#/clasicos/mesa/${code}`; }, mesa.code);
  await until(() => seats()[0] === 'mesa', 'sentada en la mesa');
  mesa.send('tb_start'); await until(() => mesa.room.phase === 'playing', 'empieza');
  torneo.invite(); await page.waitForTimeout(2500);
  assert.equal(await cards().count(), 0, 'en plena partida, no');
  // fuera de la partida, la banda: debajo queda sitio para el último botón
  await page.goto('about:blank'); await page.goto(`${srv.url}/#/torneo`);
  await page.locator('.onglobal-mesa').waitFor({ timeout: 10_000 });
  await page.locator('[data-act=crear]').waitFor();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(400);
  const [button, band] = await Promise.all(['[data-act=crear]', '.onglobal-mesa'].map((s) => page.locator(s).boundingBox()));
  assert.ok(button.y + button.height <= band.y, `el botón acaba en ${button.y + button.height} y la banda empieza en ${band.y}`);
  await page.locator('[data-act=volver-partida]').click(); await at('mesa'); await page.waitForTimeout(800);
  // se va el otro: se acaba y se ve el resultado
  const { tableRooms } = srv.services; tableRooms.leave(mesa.room, tableRooms.seats.get(mesa.key).member, 'left');
  await until(() => mesa.room.phase === 'finished', 'se acaba');
  await cards().first().waitFor({ timeout: 10_000 }); await press('unirme');
  await at('torneo'); await until(() => seats().join() === 'torneo', 'sentada en el torneo');
  await page.waitForTimeout(1500); await at('torneo');
  assert.equal(srv.services.tournaments.seats.get(key).room.code, torneo.code);
  assert.deepEqual(page.fallos, []);
});

test('del resultado de una partida de cartas a una mesa de ajedrez, que es la misma pantalla; y en plena partida de ajedrez no sale nada hasta que acaba', OPTS, async (t) => {
  const { srv, page, host, until, seats, cards, press, at } = await setup(t, '#/inicio'); if (!page) return;
  const { tableRooms } = srv.services, mesa = await host('mesa'), ajedrez = await host('ajedrez'), viaje = await host('viaje');
  const seLeVa = (place) => tableRooms.leave(place.room, tableRooms.seats.get(place.key).member, 'left');
  await page.evaluate((code) => { location.hash = `#/clasicos/mesa/${code}`; }, mesa.code); await until(() => seats()[0] === 'mesa', 'sentada en la mesa');
  mesa.send('tb_start'); await until(() => mesa.room.phase === 'playing', 'empieza'); seLeVa(mesa); await until(() => mesa.room.phase === 'finished', 'se acaba');
  ajedrez.invite(); await cards().first().waitFor({ timeout: 10_000 }); assert.match(await cards().first().innerText(), /Ajedrez/); await press('unirme');
  await until(() => seats().join() === 'ajedrez', 'sentada en la de ajedrez'); await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => location.hash), `#/clasicos/mesa/${ajedrez.code}`);
  ajedrez.send('tb_start'); await page.locator('.aj-mesa').waitFor({ timeout: 10_000 });
  viaje.invite(); await page.waitForTimeout(2500); assert.equal(await cards().count(), 0, 'en plena partida, no');
  seLeVa(ajedrez); await cards().first().waitFor({ timeout: 15_000 }); await press('unirme');
  await at('viaje'); await until(() => seats().join() === 'viaje', 'sentada en El Gran Viaje'); await page.waitForTimeout(1200); await at('viaje');
  assert.deepEqual(page.fallos, []);
});

test('con una partida de ajedrez a medias, la banda no tapa el botón de ninguna pantalla de crear, ni al llegar ni abajo del todo; y al salir sin conexión, desaparece', OPTS, async (t) => {
  const { srv, ana, page, host, until, seats, at } = await setup(t, '#/inicio', { width: 360, height: 640, hasTouch: true, isMobile: true }); if (!page) return;
  const { code, room, send } = await host('ajedrez'), go = (hash) => page.evaluate((to) => { location.hash = to; }, hash), band = page.locator('.onglobal-mesa');
  await go(`#/clasicos/mesa/${code}`); await until(() => seats()[0] === 'ajedrez', 'sentada');
  send('tb_start'); await until(() => room.phase === 'playing', 'empieza');
  /** ¿El toque en el centro del botón le llega a él? */
  const hit = (sel) => page.evaluate((s) => { const el = document.querySelector(s), r = el.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el.contains(top); }, sel);
  for (const [hash, button] of [['#/clasicos/ajedrez/crear', '[data-act=crear]'], ['#/clasicos/cartas/crear', '[data-act=crear]'], ['#/online/viaje', '.via-crear__pie .btn'], ['#/ajedrez/aprender', null], ['#/ajedrez/retos/mate', null], ['#/ajedrez/leccion/peon', null], ['#/tienda', null]]) {
    await page.goto('about:blank'); await page.goto(`${srv.url}/${hash}`);
    if (hash === '#/clasicos/ajedrez/crear') {      // sale antes «¿Sabes mover las piezas?»: con una ventana abierta, la banda espera debajo
      const yes = page.locator('.modal').getByRole('button', { name: 'Sí, a jugar' });
      await yes.waitFor(); await band.waitFor({ state: 'attached' }); assert.equal(await band.isVisible(), false); await yes.click();
    }
    await band.waitFor({ timeout: 10_000 }); assert.match(await band.innerText(), /sigue en marcha[\s\S]*Te guardamos el sitio\./);
    if (process.env.FOTOS) await page.waitForTimeout(700).then(() => page.screenshot({ path: `${process.env.FOTOS}/arriba${hash.replace(/\W+/g, '-')}.png` }));
    if (button) { await page.locator(button).first().waitFor(); await page.waitForTimeout(500); assert.equal(await hit(button), true, `${hash}: al llegar`); }
    // abajo del todo, con la pantalla ya pintada: con el ordenador cargado puede seguir creciendo tras salir la banda
    await page.locator('#view button, #view a').first().waitFor();
    for (let alto = -1, ahora; ;) { ahora = await page.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight); return document.documentElement.scrollHeight; }); await page.waitForTimeout(600); if (ahora === alto) break; alto = ahora; }
    if (button) assert.equal(await hit(button), true, `${hash}: abajo del todo`);
    if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/banda${hash.replace(/\W+/g, '-')}.png` });
    // de lo último que se puede tocar, nada queda debajo de la banda
    const under = await page.evaluate(() => { const top = document.querySelector('.onglobal-mesa').getBoundingClientRect().top; return [...document.querySelectorAll('#view button, #view a')].filter((x) => { const r = x.getBoundingClientRect(); return x.checkVisibility() && r.width && r.bottom > top + 1; }).map((x) => x.innerText || x.ariaLabel); });
    assert.deepEqual(under, [], `${hash}: debajo de la banda`);
  }
  for (const there of ['#/ajedrez', '#/clasicos']) { await go(there); await page.locator('.cla-sigue:visible').waitFor({ timeout: 10_000 }); assert.equal(await band.count(), 0, `${there} ya lo cuenta`); }
  // se va la red, sale de la mesa y va a otra pantalla que ya tenía
  await page.locator('.cla-sigue .btn').click(); await at('ajedrez'); await page.locator('.aj-mesa').waitFor({ timeout: 10_000 });
  await page.context().setOffline(true); srv.ctx.gateway.connectionsOfUser(ana.id).forEach((conn) => conn.ws.terminate()); await page.getByText('Volviendo a conectar').waitFor({ timeout: 20_000 });
  await page.locator('.aj-b.es-salir').click(); await page.locator('.modal [data-act=salir]').click();
  await page.waitForFunction(() => location.hash === '#/ajedrez'); await go('#/tienda'); await page.waitForTimeout(1500);
  assert.equal(await band.count(), 0, 'ha salido: no se le ofrece volver');
  await page.evaluate(() => { window.__mal = 0; new MutationObserver(() => { if (document.querySelector('.onglobal-mesa')) window.__mal++; }).observe(document.body, { childList: true }); });
  await page.context().setOffline(false); await until(() => !seats().length, 'el servidor se entera', 40_000); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__mal), 0, 'ni al volver la red');
});

// una invitación que ya estaba puesta no se queda encima del tablero: de los cinco archivos de avisos, cada uno guarda la suya, y al acabar vuelve
for (const [game, table] of [['ajedrez', '.aj-mesa'], ['mesa', '.cla-mesa, .mes, [data-act=mazo]'], ['sala', null]]) test(`una invitación a la vista se guarda al empezar otra partida (${game}), y al acabar vuelve si aún vale`, OPTS, async (t) => {
  const { srv, page, host, until, seats, cards, press, at } = await setup(t, '#/tienda', { width: 390, height: 844, hasTouch: true, isMobile: true }); if (!page) return;
  const others = ['sala', 'crucigrama', 'viaje', 'torneo', 'mesa'].filter((x) => x !== game), place = await host(game), [first, ...rest] = game === 'ajedrez' ? others : others.slice(0, 1);
  for (const from of [first, ...rest]) {
    const other = await host(from, `otra-${from}`);
    await page.evaluate(() => { location.hash = '#/tienda'; }); await page.locator('.tienda-card').first().waitFor({ timeout: 20_000 });
    other.invite(); await cards().first().waitFor({ timeout: 10_000 });
    await page.evaluate((hash) => { location.hash = hash; }, `${PLACES[game].hash}${place.code}`);
    await until(() => seats().join() === game, 'sentada');
    if (game === 'sala') { await page.locator('.sala-lobby, [data-screen]').first().waitFor(); assert.equal(await cards().count(), 1, 'en la espera del Trivial aún se puede cambiar de idea'); place.send('room_start', { force: true }); }
    await cards().first().waitFor({ state: 'detached', timeout: 8000 });
    if (from !== others.at(-1) && game === 'ajedrez') {      // sale antes de empezar: vuelve, y dice que no
      await page.evaluate(() => { location.hash = '#/tienda'; }); await page.locator('.modal').getByRole('button', { name: 'Salir' }).click();
      await cards().first().waitFor({ timeout: 10_000 }); await press('ahora-no'); await cards().first().waitFor({ state: 'detached' }); await until(() => !seats().length, 'ha salido');
      continue;
    }
    if (game === 'sala') { await page.waitForTimeout(3000); assert.equal(await cards().count(), 0); continue; }
    place.send('tb_start'); await until(() => place.room.phase === 'playing', 'empieza'); if (game === 'ajedrez') await page.locator(table).waitFor({ timeout: 10_000 });
    await page.waitForTimeout(2500); assert.equal(await cards().count(), 0, 'nada encima de la mesa');
    const { tableRooms } = srv.services; tableRooms.leave(place.room, tableRooms.seats.get(place.key).member, 'left');
    await cards().first().waitFor({ timeout: 15_000 }); await press('unirme'); await at(from); await until(() => seats().join() === from, 'y aún vale');
  }
  assert.deepEqual(page.fallos, []);
});

test('en una lección y en un reto de ajedrez las invitaciones esperan a que se termine; la que ya estaba, se guarda', OPTS, async (t) => {
  const { srv, page, host, cards, press } = await setup(t, '#/ajedrez/aprender', { width: 390, height: 844, hasTouch: true, isMobile: true }); if (!page) return;
  const book = JSON.parse(srv.services.chess.content()), lesson = book.lessons.find((x) => x.id === 'torre'), [puzzle] = book.mate, mesa = await host('mesa'), sala = await host('sala');
  const solve = async (step) => {
    await page.locator('.le-foot').waitFor(); await page.waitForTimeout(1100);      // si el rival mueve antes, se ve su jugada
    for (const one of answersOf([step])[0]) if (step.kind === 'quiz') await page.locator(`[data-opcion="${one}"]`).click(); else { for (const sq of [one.from, one.to]) await page.locator(`.aj-casillas [data-c="${sq}"]`).click(); if (one.promo) await page.locator(`[data-promo=${one.promo}]`).click(); }
    await page.locator('.le-dice.es-bien').waitFor();
  };
  await page.locator('.ap-l').first().waitFor(); mesa.invite(); await cards().first().waitFor({ timeout: 10_000 });
  await page.evaluate(() => { location.hash = '#/ajedrez/leccion/torre'; }); await page.locator('.le .aj-tablero').waitFor();
  await cards().first().waitFor({ state: 'detached', timeout: 5000 });
  for (const [n, step] of lesson.steps.entries()) { await solve(step); if (n < lesson.steps.length - 1) { await page.waitForTimeout(1700); assert.equal(await cards().count(), 0, `paso ${n + 1}`); await page.locator('.le-foot [data-act=seguir]').click(); } }
  await cards().first().waitFor({ timeout: 5000 }); await press('ahora-no'); await cards().first().waitFor({ state: 'detached' });
  // los retos: entre uno y otro sí se puede avisar
  await page.goto('about:blank'); await page.goto(`${srv.url}/#/ajedrez/retos/mate`); await page.locator('.le .aj-tablero').waitFor();
  sala.invite(); await page.waitForTimeout(2500); assert.equal(await cards().count(), 0, 'pensando un reto, no');
  await solve({ ...puzzle, kind: 'mate' }); await cards().first().waitFor({ timeout: 5000 });
  await page.locator('.le-foot [data-act=siguiente]').click(); await cards().first().waitFor({ state: 'detached', timeout: 5000 });
  await page.evaluate(() => { location.hash = '#/ajedrez'; }); await cards().first().waitFor({ timeout: 5000 });      // y al salir a medias, también
  assert.deepEqual(page.fallos, []);
});

// así la guardaba una pestaña de la versión anterior: «Volver a tu sala» con el código del torneo
test('una dirección de sala del Trivial con el código de otro juego lleva a donde es', OPTS, async (t) => {
  for (const place of ['torneo', 'mesa', 'ajedrez', 'crucigrama', 'viaje']) {
    const { srv, page, host, until, seats, at } = await setup(t, '#/tienda'); if (!page) return;
    const { code } = await host(place);
    await page.goto('about:blank'); await page.goto(`${srv.url}/#/sala/${code}`);
    await at(place); await until(() => seats().join() === place, `sentada: ${place}`);
    assert.deepEqual(page.fallos, []);
  }
});

test('si el juego se actualiza y el torneo no vuelve, «Estamos actualizando el juego» no se queda puesto en la pestaña que ya no jugaba', OPTS, async (t) => {
  const game = await restartable(t, { packs: TEST_PACKS }), { srv } = game;
  const ana = await srv.registerUser({ username: 'Navegante' }); srv.db.prepare('UPDATE users SET flags = ? WHERE id = ?').run(JSON.stringify({ tutorialDone: true, onlineIntroSeen: true }), ana.id);
  const ws = await openWs(srv.wsUrl, { client: ana.client, query: { board: '1', mesas: String(TABLES_CLIENT), torneo: '1', formats: '3', sounds: '1' } }); await ws.waitFor('hello');
  ws.send({ t: 'to_create', rid: 'tactualiza1', kind: 'friends', config: { packIds: PACKS } }); await ws.waitFor('to_state');
  const { code } = [...srv.services.tournaments.rooms.values()][0];
  const page = await abrir(t, srv, ana, `#/torneo/${code}`); if (!page) return;
  await page.getByRole('heading', { name: 'Ya estás jugando en otra pantalla' }).first().waitFor({ timeout: 10_000 });
  await game.stop(); await page.getByText('Estamos actualizando el juego').waitFor({ timeout: 10_000 });
  const db = new Database(`${game.dataDir}/trivigalaxia.db`); db.prepare('DELETE FROM saved_rooms').run(); db.close();
  await game.boot({ config: { PORT: Number(new URL(srv.url).port) } });
  await page.getByText('Estamos actualizando el juego').waitFor({ state: 'hidden', timeout: 20_000 });
  assert.deepEqual(page.fallos, []);
});
