// Lo que salió al probar juntas las novedades, en un navegador de verdad: Inicio con la respuesta de las clases cortada a medias, y quien se queda
// al mando de una sala o de un viaje con planetas que no son suyos (los del profe). Pide Playwright, como guias-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, OPTS } from '../navegador-kit.js';
import { privateRoom, startOnlineServer, waitRoom } from '../rt-kit.js';
import { configOf, ok, openRoom, startBoardServer, until } from '../tablero-kit.js';

const HOT = { width: 390, height: 844 };
const go = (page, hash) => page.evaluate((to) => { location.hash = to; }, hash);

test('salir de Inicio mientras llegan las clases no lo deja roto al volver', OPTS, async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/tienda'); if (!page) return;
  await page.locator('.tienda-card').first().waitFor({ timeout: 20_000 });
  // las cabeceras de GET /groups/mine llegan enseguida y el cuerpo, 700 ms después (o nunca, si se cancela)
  await page.evaluate(() => {
    const real = window.fetch;
    window.fetch = async (url, init) => {
      const res = await real(url, init);
      if (!String(url).includes('/api/groups/mine')) return res;
      const text = await res.text();
      window.pedidas = (window.pedidas ?? 0) + 1;
      return new Response(new ReadableStream({ start(c) {
        const timer = setTimeout(() => { c.enqueue(new TextEncoder().encode(text)); c.close(); }, 700);
        init?.signal?.addEventListener('abort', () => { clearTimeout(timer); c.error(init.signal.reason); });
      } }), { status: res.status, headers: res.headers });
    };
  });
  for (let n = 1; n <= 2; n++) {
    await go(page, '#/inicio');
    await page.waitForFunction((min) => window.pedidas >= min, n, { timeout: 15_000 });
    await go(page, '#/tienda');
    await page.locator('.tienda-card').first().waitFor({ timeout: 15_000 });
  }
  await go(page, '#/inicio');
  await page.locator('.inicio').first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  assert.doesNotMatch(await page.locator('#app').innerText(), /mareado|Cannot read/i);
  assert.deepEqual(page.fallos, []);
});

test('sala privada: quien se queda al mando pone y quita planetas suyos; los que no lo son, prestados, y si los quita no vuelven', OPTS, async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true }), ana = await srv.registerUser();
  const code = await privateRoom(teacher, [], { packIds: ['gamma', 'delta'], questionCount: 5 }), room = () => srv.online.rooms.get(code).config.packIds;
  const page = await abrir(t, srv, ana, `#/sala/${code}`, HOT); if (!page) return;
  const pack = (id) => page.locator(`.sala-pack[data-pack=${id}]`);
  const chosen = async (...ids) => { await page.waitForFunction((want) => [...document.querySelectorAll('.sala-pack[aria-pressed=true]')].map((b) => b.dataset.pack).sort().join() === want, ids.sort().join(), { timeout: 8000 }); for (let n = 0; n < 100 && room().length !== ids.length; n++) await page.waitForTimeout(50); assert.deepEqual([...room()].sort(), ids); };      // el botón se pinta al pulsar: el servidor puede ir un poco detrás
  const seated = await waitRoom(teacher.ws, (r) => r.players.length === 2, 20_000);
  teacher.ws.send({ t: 'room_host', playerId: seated.room.players.find((p) => p.name === ana.username).id });
  await pack('alfa').waitFor({ timeout: 10_000 });
  assert.deepEqual(await page.locator('.sala-pack__own').allInnerTexts(), ['PRESTADO', 'PRESTADO']);
  await pack('alfa').click();
  await chosen('alfa', 'gamma', 'delta');
  await pack('delta').click();
  const ask = page.locator('.modal[role=alertdialog]');
  assert.match(await ask.innerText(), /no es tuyo[\s\S]*no podrás volver a ponerlo/);
  await ask.locator('.btn', { hasText: 'Dejarlo' }).click();
  await ask.waitFor({ state: 'detached' });
  await chosen('alfa', 'gamma', 'delta');
  await pack('delta').click();
  await ask.locator('.btn', { hasText: 'Quitar' }).click();
  await chosen('alfa', 'gamma');
  await pack('delta').waitFor({ state: 'detached' });
  assert.deepEqual(srv.services.packs.ownedIds(ana.id), ['alfa', 'beta'], 'y nadie se queda planetas');
  assert.deepEqual(page.fallos, []);
});

test('El Gran Viaje: quien se queda al mando ve los planetas prestados, y «Al azar» no se los lleva; uno apagado se ve y se dice cuál es', OPTS, async (t) => {
  const srv = await startBoardServer();
  t.after(() => srv.close());
  const [teacher] = await srv.players(1), ana = await srv.registerUser();
  srv.services.adults.setTeacher(teacher.id, true);
  const code = await openRoom(teacher, [], configOf(3, { packs: ['caro', 'uno', 'dos'] })), room = () => srv.services.boardRooms.rooms.get(code).config.packs;
  const page = await abrir(t, srv, ana, `#/online/viaje/${code}`, HOT); if (!page) return;
  await until(teacher, (m) => m.room.players.length === 2, { timeout: 20_000 });
  await teacher.ws.send({ t: 'bd_room_leave' });
  await page.locator('[data-act=ajustes]').click();
  const chosen = () => page.locator('.via-planeta').evaluateAll((all) => all.map((b) => b.dataset.pack));
  await page.locator('.via-planeta').first().waitFor();
  assert.deepEqual(await chosen(), ['caro', 'uno', 'dos']);
  assert.match(await page.locator('.via-planeta[data-pack=caro]').innerText(), /Prestado/);
  for (let n = 0; n < 4; n++) { await page.locator('[data-act=al-azar]').click(); await page.waitForTimeout(150); assert.ok((await chosen()).includes('caro')); }
  await page.locator('.via-planeta[data-pack=caro]').click();
  assert.match(await page.locator('.via-otros').innerText(), /no podrás volver a ponerlo/);
  await page.locator('.via-otro').first().click();
  await page.waitForFunction(() => !document.querySelector('.via-planeta[data-pack=caro]'));
  await page.waitForTimeout(300);
  assert.ok(!room().includes('caro') && room().length === 3);
  await page.locator('[data-act=hecho]').click();

  // el profe apaga uno de los que hay puestos: en gris y con su nombre al ir a despegar; al encenderlo, como estaba
  const off = room()[1], mark = page.locator('.via-lista-planetas .esta-apagado'), seat = await srv.player();
  await ok(seat, 'bd_room_join', { code });
  const { name } = srv.services.packs.get(off);
  srv.services.control.update(null, { packs: { [off]: false } });
  await mark.waitFor({ timeout: 5000 });
  assert.match(await mark.innerText(), new RegExp(`${name}\\s+Descansando`));
  await page.locator('[data-act=despegar]').click();
  await page.locator('.toast', { hasText: `«${name}» no se puede usar ahora. Elige otro.` }).waitFor({ timeout: 5000 });
  srv.services.control.update(null, { packs: { [off]: true } });
  await mark.waitFor({ state: 'detached', timeout: 5000 });
  assert.deepEqual(page.fallos, []);
});

test('la ayuda del reloj se aprende por separado: saber poner uno digital no quita la de mover las agujas', OPTS, async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/ayuda'); if (!page) return;
  await page.waitForFunction(() => document.querySelector('#app')?.children.length);
  const seen = await page.evaluate(async () => {
    const { ClockBoard } = await import('/js/ui/index.js'), board = ClockBoard({ animateIn: false }), help = () => { const p = board.querySelector('.fmt__hint'); return p.hidden ? null : p.innerText.trim(); };
    document.body.append(board);
    const ask = (face) => board.setQuestion({ t: 'clock', q: '¿?', hands: { face, step: 5, from: 0, say: 'place' } }), did = () => { board.setValue(60); board.check(); };
    const out = [];
    ask('digital'); out.push(help()); did(); ask('digital24'); out.push(help());
    ask('numeros'); out.push(help()); did(); ask('rayas'); out.push(help());
    board.remove();
    return out;
  });
  assert.deepEqual(seen, ['Pon la hora con los botones y pulsa Comprobar.', null, 'Mueve las agujas y pulsa Comprobar.', null]);
  assert.deepEqual(page.fallos, []);
});
