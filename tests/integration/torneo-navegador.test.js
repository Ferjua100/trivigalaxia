// Un duelo del torneo que se cruza con las pantallas de siempre, en un navegador de verdad (docs/TORNEO.md §5.2): ni la cola de Batalla rápida ni
// la sala lo pintan como una partida normal, que saldrían puestos y puntos; llevan a su torneo. Y el informe de una clase, que no cambia (§10.2).
// Pide Playwright, como guias-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, OPTS } from '../navegador-kit.js';
import { fakeTournament, sleep, startTournamentServer } from '../torneo-kit.js';

const TOUR = '#/torneo/TORNE';

/** El juego abierto en la ayuda con la sesión de Ana, y su duelo contra Leo, que lleva el navegador. `paso` apunta por qué direcciones se pasa. */
async function duelo(t) {
  const srv = await startTournamentServer(), tour = fakeTournament(srv);
  t.after(() => srv.close());
  const ana = await srv.registerUser(), leo = await srv.person(), key = `u${ana.id}`;
  const page = await abrir(t, srv, ana, '#/ayuda'); if (!page) return {};
  await page.evaluate(() => {
    window.paso = [];
    for (const name of ['pushState', 'replaceState']) { const real = history[name].bind(history); history[name] = (...args) => { real(...args); window.paso.push(location.hash); }; }
    addEventListener('hashchange', () => window.paso.push(location.hash));
  });
  const conn = async () => { for (let n = 0; n < 200; n++) { const found = srv.ctx.gateway.connections().find((c) => c.key === key && c.open); if (found) return found; await sleep(50); } throw new Error('el navegador no se ha conectado'); };
  const open = async () => tour.open([{ key, user: srv.services.users.getById(ana.id), guestName: null, conn: await conn() }, leo], { seconds: 5000 });
  /** Espera a que haya pasado por el torneo, y que por el camino no se haya pintado la sala de siempre. */
  const llega = async () => {
    await page.waitForFunction((to) => window.paso.includes(to), TOUR, { timeout: 15_000 });
    assert.ok(!(await page.evaluate(() => window.paso)).some((hash) => hash.startsWith('#/sala/') && !hash.endsWith('ZZZZZ')), 'no pasa por la sala del duelo');
    assert.equal(await page.locator('.sala-notice, .sala-game').count(), 0);
  };
  const ir = async (hash) => { await page.evaluate((to) => { window.paso.length = 0; location.hash = to; }, hash); };
  return { srv, page, conn, open, llega, ir };
}

test('con un duelo en juego, ni la cola ni la sala lo pintan: llevan a su torneo', OPTS, async (t) => {
  const { srv, page, open, llega, ir } = await duelo(t); if (!page) return;
  const room = await open();
  await page.waitForFunction(async () => (await import('/js/online/room-client.js')).roomClient.room?.tournament === 'TORNE');
  for (const hash of ['#/online/cola', '#/sala/ZZZZZ']) { await ir(hash); await llega(); await ir('#/ayuda'); await sleep(300); }
  // el código interno del duelo, a mano, tampoco enseña nada
  await ir('#/online'); await sleep(300);
  await page.evaluate((code) => { window.paso.length = 0; location.hash = `#/sala/${code}`; }, room.code);
  await page.waitForFunction((to) => window.paso.includes(to), TOUR, { timeout: 15_000 });
  assert.equal(room.phase, 'question');
  assert.equal(srv.online.seatOfKey([...room.players.values()][0].key).room, room, 'no pierde el sitio');
  assert.deepEqual(page.fallos, []);
});

test('sin el duelo en memoria, lo dice la sesión; y si empieza mientras se busca rival, lo dice la instantánea', OPTS, async (t) => {
  const { srv, page, conn, open, llega, ir } = await duelo(t); if (!page) return;
  await ir('#/online/cola');
  await page.locator('.cola[data-state=waiting]').waitFor({ timeout: 15_000 });
  await conn();
  const room = await open();
  await llega();
  // en otra pestaña, donde aún no ha llegado nada del duelo: solo se sabe por `session`
  for (const hash of ['#/online/cola', '#/sala/ZZZZZ', `#/sala/${room.code}`]) {
    const other = await page.context().newPage();
    other.on('pageerror', (e) => page.fallos.push(e.message));
    await other.goto(`${srv.url}/${hash}`);
    await other.waitForFunction((to) => location.hash === to || document.querySelector('.tor-sala'), TOUR, { timeout: 15_000 });
    assert.equal(await other.locator('.sala-notice').count(), 0, hash);
    await other.close();
  }
  assert.equal(room.phase, 'question');
  assert.deepEqual(page.fallos, []);
});

test('el informe de una clase, como siempre: con su tiempo medio aunque no lo haya. El de un torneo, sin tiempos ni puestos', OPTS, async (t) => {
  const srv = await startTournamentServer();
  t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/ayuda'); if (!page) return;
  const filas = (report) => page.evaluate(async (r) => {
    const { ReportBody } = await import('/js/views/clase/informe.js');
    return [...ReportBody(r, { tab: 'alumnos' }).querySelectorAll('.clase-rep__p')].map((li) => [li.querySelector('.clase-rep__p-place')?.textContent ?? null, li.querySelector('.clase-rep__p-meta').textContent]);
  }, report);
  const base = { title: '4.º B', createdAt: '2027-01-08T10:00:00Z', durationMs: 600_000, seconds: 20, difficulty: 1, pace: 'manual', ended: 'completed', packs: [], questions: [], teams: null, summary: { players: 2, questions: 5 } };
  const kid = { isGuest: false, userId: null, team: null, left: false, total: 5, score: 0, avgMs: null };
  const players = [{ ...kid, place: 1, name: 'Ana', correct: 4, answered: 5, correctPct: 80, avgMs: 4200 }, { ...kid, place: 2, name: 'Leo', correct: 0, answered: 0, correctPct: 0 }];
  assert.deepEqual(await filas({ ...base, players }), [['1', '4/5 aciertos · 5 respondidas · 4,2 s'], ['2', '0/5 aciertos · 0 respondidas · –']]);
  assert.deepEqual(await filas({ ...base, kind: 'tournament', pace: 'normal', players: players.map((p) => ({ ...p, place: null, avgMs: null, lights: p.correct })) }), [[null, '4/5 aciertos · 5 respondidas'], [null, '0/5 aciertos · 0 respondidas']]);
  assert.deepEqual(page.fallos, []);
});
