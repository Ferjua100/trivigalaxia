// «Nuevo» en el mapa de juegos (docs/MAPA-JUEGOS.md §2): el día en que llega un juego. Así han llegado Torres y Multiplica Birds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startTestServer } from '../helpers.js';
import { MENU, MENU_GAMES } from '../../shared/games-menu.js';

const menu = async (client, visit) => {
  const { status, body } = await (visit ? client.post('/api/games-menu/visit', { gameId: visit }) : client.get('/api/me'));
  assert.equal(status, 200);
  return (visit ? body : body.notices).gamesMenu;
};

test('Torres llega como «Nuevo»; la marca se quita al entrar, para esa cuenta, y a los 60 días para todas', async (t) => {
  assert.deepEqual(MENU_GAMES.map(({ id }) => id), ['trivia', 'crosswords', 'classics', 'torres', 'birds']);
  const dir = mkdtempSync(join(tmpdir(), 'tg-mapa-')), config = { DATA_DIR: dir };
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let srv = await startTestServer({ config });
  const ana = await srv.registerUser(), leo = await srv.registerUser();
  assert.deepEqual((await menu(ana.client)).fresh, ['torres', 'birds'], 'los tres de siempre nunca son nuevos');
  assert.deepEqual((await menu(ana.client, 'trivia')).fresh, ['torres', 'birds'], 'entrar en otro no lo quita');
  assert.deepEqual((await menu(ana.client, 'torres')).fresh, ['birds']);
  await srv.close();

  srv = await startTestServer({ config });                     // otra publicación, semanas después, no lo vuelve a estrenar
  try {
    const ana2 = await srv.login(ana.username), leo2 = await srv.login(leo.username), start = Date.now();
    assert.deepEqual([(await menu(ana2)).fresh, (await menu(leo2)).fresh], [['birds'], ['torres', 'birds']]);
    const day = 86_400_000, noon = new Date(start).setUTCHours(12);
    // las sesiones caducan antes: se pregunta al servicio
    const freshOn = (days) => { srv.setNow(noon + days * day); return srv.services.gamesMenu.view({ id: leo.id }).fresh; };
    assert.deepEqual([freshOn(MENU.freshDays - 2), freshOn(MENU.freshDays + 1)], [['torres', 'birds'], []]);
  } finally { await srv.close(); }
});
