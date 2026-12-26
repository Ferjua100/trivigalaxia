// Los avisos de los cinco juegos, juntos en un navegador de verdad: las invitaciones salen de una en una, aceptar una lleva siempre a su sala aunque la
// pantalla tarde en llegar, quien mira un resultado también las ve, y la banda de «sigue en marcha» no tapa el último botón. Pide Playwright; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { abrir, OPTS } from '../navegador-kit.js';
import { TEST_PACKS, configOf } from '../tablero-kit.js';
import { openWs, startTestServer } from '../helpers.js';
import { restartable } from '../restart-kit.js';

const PACKS = ['uno', 'dos', 'tres'];
const PLACES = {
  sala: { hub: 'online', open: ['room_create', { mode: 'private', config: { packIds: PACKS } }], invite: 'invite_send', hash: '#/sala/' },
  crucigrama: { hub: 'crosswordRooms', open: ['cw_room_create', { mode: 'race', level: 2 }], invite: 'cw_invite', hash: '#/crucigramas/sala/' },
  viaje: { hub: 'boardRooms', open: ['bd_room_create', { config: configOf() }], invite: 'bd_invite', hash: '#/online/viaje/' },
  torneo: { hub: 'tournaments', open: ['to_create', { kind: 'friends', config: { packIds: PACKS } }], invite: 'to_invite', hash: '#/torneo/' },
  mesa: { hub: 'tableRooms', open: ['tb_create', { game: 'cards', config: { calc: false } }], invite: 'tb_invite', hash: '#/clasicos/mesa/' },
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
    const ws = await openWs(srv.wsUrl, { client: user.client, query: { board: '1', mesas: '1', torneo: '1', formats: '3', sounds: '1' } });
    await ws.waitFor('hello');
    const send = (type, data) => ws.send({ t: type, rid: `tavisos-${++rid}`, ...data });
    send(...open);
    const { room } = await until(() => srv.services[hub].seats.get(`u${user.id}`), `se abre ${place}`);
    hosts[name] = { place, code: room.code, room, send, key: `u${user.id}`, invite: () => send(PLACES[place].invite, { userId: ana.id }) };
    return hosts[name];
  };
  const until = async (what, why, ms = 12_000) => { const end = Date.now() + ms; for (;;) { const got = await what(); if (got) return got; if (Date.now() > end) assert.fail(`no ha pasado: ${why}`); await new Promise((r) => setTimeout(r, 40)); } };
  const page = await abrir(t, srv, ana, ruta, opts);
  const seats = () => Object.keys(PLACES).filter((place) => srv.services[PLACES[place].hub].seats.has(key));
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

// así la guardaba una pestaña de la versión anterior: «Volver a tu sala» con el código del torneo
test('una dirección de sala del Trivial con el código de otro juego lleva a donde es', OPTS, async (t) => {
  for (const place of ['torneo', 'mesa', 'crucigrama', 'viaje']) {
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
  const ws = await openWs(srv.wsUrl, { client: ana.client, query: { board: '1', mesas: '1', torneo: '1', formats: '3', sounds: '1' } }); await ws.waitFor('hello');
  ws.send({ t: 'to_create', rid: 'tactualiza1', kind: 'friends', config: { packIds: PACKS } }); await ws.waitFor('to_state');
  const { code } = [...srv.services.tournaments.rooms.values()][0];
  const page = await abrir(t, srv, ana, `#/torneo/${code}`); if (!page) return;
  await page.getByText('Ya estás jugando en otra pantalla').waitFor({ timeout: 10_000 });
  await game.stop(); await page.getByText('Estamos actualizando el juego').waitFor({ timeout: 10_000 });
  const db = new Database(`${game.dataDir}/trivigalaxia.db`); db.prepare('DELETE FROM saved_rooms').run(); db.close();
  await game.boot({ config: { PORT: Number(new URL(srv.url).port) } });
  await page.getByText('Estamos actualizando el juego').waitFor({ state: 'hidden', timeout: 20_000 });
  assert.deepEqual(page.fallos, []);
});
