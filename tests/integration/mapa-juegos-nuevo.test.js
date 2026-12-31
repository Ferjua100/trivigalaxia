// «Nuevo» en el mapa de juegos (docs/MAPA-JUEGOS.md §2): el día en que llega un juego. Se da de alta Torres como lo hará su rama: con su interruptor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTROL } from '../../shared/constants.js';

if (!CONTROL.switchableModes.includes('torres')) CONTROL.switchableModes.push('torres');      // antes de cargar nada que lo lea
const { startTestServer } = await import('../helpers.js');
const { MENU, MENU_GAMES } = await import('../../shared/games-menu.js');
const menu = async (client, visit) => {
  const { status, body } = await (visit ? client.post('/api/games-menu/visit', { gameId: visit }) : client.get('/api/me'));
  assert.equal(status, 200);
  return (visit ? body : body.notices).gamesMenu;
};

test('con su interruptor, Torres queda dado de alta; «Nuevo» se quita al entrar, para esa cuenta, y a los 60 días para todas', async (t) => {
  assert.deepEqual(MENU_GAMES.map(({ id }) => id), ['trivia', 'crosswords', 'classics', 'torres']);
  const dir = mkdtempSync(join(tmpdir(), 'tg-mapa-')), config = { DATA_DIR: dir };
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let srv = await startTestServer({ config });
  const ana = await srv.registerUser(), leo = await srv.registerUser();
  assert.deepEqual((await menu(ana.client)).fresh, ['torres'], 'los tres de siempre nunca son nuevos');
  assert.deepEqual((await menu(ana.client, 'trivia')).fresh, ['torres'], 'entrar en otro no lo quita');
  assert.deepEqual((await menu(ana.client, 'torres')).fresh, []);
  await srv.close();

  srv = await startTestServer({ config });                     // otra publicación, semanas después, no lo vuelve a estrenar
  try {
    const ana2 = await srv.login(ana.username), leo2 = await srv.login(leo.username), start = Date.now();
    assert.deepEqual([(await menu(ana2)).fresh, (await menu(leo2)).fresh], [[], ['torres']]);
    const day = 86_400_000, noon = new Date(start).setUTCHours(12);
    // las sesiones caducan antes: se pregunta al servicio
    const freshOn = (days) => { srv.setNow(noon + days * day); return srv.services.gamesMenu.view({ id: leo.id }).fresh; };
    assert.deepEqual([freshOn(MENU.freshDays - 2), freshOn(MENU.freshDays + 1)], [['torres'], []]);
  } finally { await srv.close(); }
});
