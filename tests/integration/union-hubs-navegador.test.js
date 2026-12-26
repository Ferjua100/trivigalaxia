// Los juegos con salas, uno detrás de otro en un navegador de verdad: con el código se llega a la pantalla de cada uno y, si se cierra con la
// partida empezada, el juego ofrece volver a esa. Lo del servidor, en union-hubs.test.js. Pide Playwright; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, OPTS } from '../navegador-kit.js';
import { TEST_PACKS, configOf } from '../tablero-kit.js';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import { openWs, startTestServer } from '../helpers.js';

const PACKS = ['uno', 'dos', 'tres'];
const PLACES = {
  sala: { open: ['room_create', { mode: 'private', config: { packIds: PACKS } }], hash: '#/sala/', start: 'room_start', ready: true, back: '#/online' },
  crucigrama: { open: ['cw_room_create', { mode: 'race', level: 2 }], hash: '#/crucigramas/sala/', start: 'cw_start', ready: true, back: '#/crucigramas/online' },
  viaje: { open: ['bd_room_create', { config: configOf() }], hash: '#/online/viaje/', start: 'bd_start', back: '#/online' },
  torneo: { open: ['to_create', { kind: 'friends', config: { packIds: PACKS } }], hash: '#/torneo/', start: 'to_start', join: 'to_join', more: 2, back: '#/online' },
  mesa: { open: ['tb_create', { game: 'cards', config: { calc: false } }], hash: '#/clasicos/mesa/', start: 'tb_start', back: '#/tienda' },
  ajedrez: { open: ['tb_create', { game: 'chess', config: { time: 'none' } }], hash: '#/clasicos/mesa/', start: 'tb_start', back: '#/tienda' },
};
const HUBS = { sala: 'online', crucigrama: 'crosswordRooms', viaje: 'boardRooms', torneo: 'tournaments', mesa: 'tableRooms', ajedrez: 'tableRooms' };

test('con el código se entra en los seis, uno detrás de otro, y al salir jugando se ofrece volver', OPTS, async (t) => {
  const srv = await startTestServer({ packs: TEST_PACKS, crosswords: true, rateLimits: false });
  t.after(() => srv.close());
  let n = 0, rid = 0;
  const person = async () => {
    const user = await srv.registerUser({ username: `Cometa${++n}` });
    const ws = await openWs(srv.wsUrl, { client: user.client, query: { board: '1', mesas: String(TABLES_CLIENT), torneo: '1', formats: '3', sounds: '1' } });
    await ws.waitFor('hello');
    return { client: user.client, key: `u${user.id}`, send: (type, data) => ws.send({ t: type, rid: `tnavega-${++rid}`, ...data }) };
  };
  const ana = await srv.registerUser({ username: 'Navegante' }), key = `u${ana.id}`, page = await abrir(t, srv, ana, '#/tienda'); if (!page) return;
  await page.locator('.tienda-card').first().waitFor({ timeout: 20_000 });
  const until = async (what, why) => { for (let i = 0; i < 300; i++) { const got = what(); if (got) return got; await page.waitForTimeout(40); } return assert.fail(`no ha pasado: ${why}`); };
  for (const [place, { open, hash, start, ready, back, join, more = 0 }] of Object.entries(PLACES)) {
    const hub = srv.services[HUBS[place]], host = await person();
    host.send(...open);
    const { room } = await until(() => hub.seats.get(host.key), `se abre ${place}`), { code } = room;
    for (let i = 0; i < more; i++) { const other = await person(); other.send(join, { code }); await until(() => hub.seats.has(other.key), `entra otro en ${place}`); }
    await page.goto('about:blank');
    await page.goto(`${srv.url}/#/unirse/${code}`);
    if (HUBS[place] === 'tableRooms') await page.locator('button:visible', { hasText: 'Sentarme' }).click({ timeout: 10_000 });
    await page.waitForFunction((to) => location.hash.startsWith(to), `${hash}${code}`, { timeout: 10_000 }).catch((err) => assert.fail(`${place}: ${page.url()} · ${err.message}`));
    const mine = await until(() => hub.seats.get(key)?.room.code === code && hub.seats.get(key), `sentada en ${place}`);
    assert.deepEqual([...new Set(Object.values(HUBS))].filter((name) => srv.services[name].seats.has(key)), [HUBS[place]]);
    // empieza la partida; se cierra la pestaña y se vuelve a abrir en otra pantalla
    if (ready) hub.engine.setReady(room, mine.member, true);
    host.send(start);
    await until(() => room.phase !== 'lobby', `empieza ${place}`);
    await page.goto('about:blank');
    await page.goto(`${srv.url}/${back}`);
    await page.getByText(/sigue en marcha/).first().waitFor({ timeout: 10_000 });
    await page.locator('button:visible', { hasText: /^Volver/ }).first().click();
    await page.waitForFunction((to) => location.hash.startsWith(to), `${hash}${code}`, { timeout: 10_000 });
    await page.goto('about:blank');      // antes de soltar el sitio: si la pantalla aún está llegando, se vuelve a sentar
    hub.leave(room, mine.member, 'left');
  }
  assert.deepEqual(page.fallos, []);
});
