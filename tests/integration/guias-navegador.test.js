// La llegada de un guía, en un navegador de verdad (docs/GUIAS.md §6): sale en el final de una partida en línea y, si la sala pasa a otra cosa
// con ella abierta, se quita sola y vuelve en una pantalla tranquila. Nunca encima de lo siguiente. (La del tablero, en tablero-guias.test.js.)
// Pide Playwright, como tablero-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ask, openRoom, solve, startCruciServer, waitPhase as waitCruci, waitRoom as waitCruciRoom } from '../cruci-kit.js';
import { abrir, guiaNoTapa, OPTS } from '../navegador-kit.js';
import { playMatch, privateRoom, startOnlineServer, waitRoom } from '../rt-kit.js';

const HALLOWEEN = '2027-10-31T12:00:00Z';

test('Trivial: si quien manda pide otra, la ventana del guía nuevo no se queda encima', OPTS, async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const leo = await srv.player(), ana = await srv.registerUser(), code = await privateRoom(leo, [], { questionCount: 5 });
  const page = await abrir(t, srv, ana, `#/sala/${code}`); if (!page) return;
  await waitRoom(leo.ws, (r) => r.players.length === 2, 20_000);
  srv.online.rooms.get(code).players.forEach((p) => { p.ready = true; });
  leo.ws.send({ t: 'room_start' });
  await playMatch([leo]);
  await guiaNoTapa(page, srv, ana, { pasar: () => leo.ws.send({ t: 'room_again' }), llega: '[data-act=listo]' });
});

test('crucigramas: lo mismo', OPTS, async (t) => {
  const srv = await startCruciServer({ timings: { reconnectGraceMs: 5000 } });
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const leo = await srv.player(), ana = await srv.registerUser(), code = await openRoom(leo, [], { mode: 'duo' });
  const page = await abrir(t, srv, ana, `#/crucigramas/sala/${code}`); if (!page) return;
  await waitCruciRoom(leo.ws, (r) => r.players.length === 2, 20_000);
  srv.rooms.rooms.get(code).players.forEach((p) => { p.ready = true; });
  leo.ws.send({ t: 'cw_start' });
  await waitCruci(leo.ws, 'playing');
  const room = srv.rooms.rooms.get(code), solution = srv.solution(code), [first, ...rest] = solution.rows.keys();
  srv.rooms.engine.word(room, [...room.players.values()].find((p) => p.userId === ana.id), first, solution.rows[first]);      // una de Ana y lo demás de Leo
  await solve(leo, solution, rest);
  await guiaNoTapa(page, srv, ana, { pasar: () => ask(leo.ws, 'cw_again'), llega: '[data-act=listo]' });
});

test('la pantalla de guías: lo que apaga el profe se lee en la tarjeta, y cambia sin recargar', OPTS, async (t) => {
  const srv = await startCruciServer();
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true }), ana = await srv.registerUser();
  const crosswords = (on) => teacher.client.patch('/api/teacher/control', { modes: { crosswords: on } });
  await crosswords(false);
  const page = await abrir(t, srv, ana, '#/guias', { width: 390, height: 844 }); if (!page) return;
  const aviso = page.locator('[data-guia=olmo] .guias-carta__ahora');
  await aviso.waitFor({ timeout: 20_000 });
  assert.match(await aviso.innerText(), /tu profe ha apagado los crucigramas/);
  assert.equal(await page.locator('[data-guia=cometa] .guias-carta__ahora').count(), 0);
  await crosswords(true);
  await aviso.waitFor({ state: 'detached', timeout: 5000 });
  assert.match(await page.locator('[data-guia=olmo] .guias-carta__avance').innerText(), /de 40 crucigramas/);
  await crosswords(false);
  await aviso.waitFor({ timeout: 5000 });
  assert.deepEqual(page.fallos, []);
});

test('con el móvil tumbado, los dos botones de la ventana se ven sin bajar, también con letra grande y con los seis', OPTS, async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  for (const ids of [['cometa'], ['cometa', 'tuerca', 'tinta', 'olmo', 'brasa', 'suspiro']]) {
    const who = await srv.registerUser();
    for (const id of ids) srv.services.guides.grant(who.id, id, 'level');
    const page = await abrir(t, srv, who, '#/perfil', { width: 667, height: 375 }); if (!page) return;
    await page.waitForSelector('.guia-nuevo', { timeout: 20_000 });
    for (const grande of [false, true]) {
      await page.evaluate((on) => document.documentElement.classList.toggle('large-text', on), grande);
      await page.waitForTimeout(700);
      await page.waitForSelector('.guia-nuevo .modal__actions .btn', { timeout: 20_000 });      // si la pantalla aún se estaba pintando, la ventana se cierra y vuelve
      const cajas = await page.evaluate(() => [...document.querySelectorAll('.guia-nuevo .modal__actions .btn')].map((b) => { const r = b.getBoundingClientRect(); return [r.top >= 0, r.bottom <= innerHeight, r.height >= 44]; }));
      assert.deepEqual(cajas, [[true, true, true], [true, true, true]], `${ids.length} · ${grande ? 'letra grande' : 'normal'}`);
    }
  }
});
