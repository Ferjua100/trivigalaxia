// Los guías en El Gran Viaje (docs/GUIAS.md §2.2, §4.3 y §5.3): el de cada persona viaja en su ficha, también tras una actualización
// del juego, y Suspiro llega al terminar una partida, no al dejarla.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { DB_FILENAME } from '../../server/db/index.js';
import { abrir, guiaNoTapa, OPTS } from '../navegador-kit.js';
import { configOf, FAST, inspectAll, last, ok, openRoom, robot, SLOW, startBoardServer, startMatch, until } from '../tablero-kit.js';

const HALLOWEEN = '2027-10-31T12:00:00Z';
const wear = (srv, who, id) => { srv.services.guides.grant(who.id, id, 'maps'); srv.services.guides.choose(who.id, id); };
const owns = (srv, who) => srv.services.guides.owns(who.id, 'suspiro');
const guidesOf = (msg) => msg.room.players.map((p) => p.guide);
const memberOf = (srv, code, who) => [...srv.room(code).players.values()].find((p) => p.userId === who.id);

test('cada ficha lleva su guía, y una partida entera, premiada, trae a Suspiro en temporada', { timeout: 60_000 }, async (t) => {
  const srv = await startBoardServer();
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const people = await srv.players(2), [ana, leo] = people;
  wear(srv, leo, 'olmo');
  const code = await startMatch(ana, [leo]);
  assert.deepEqual(guidesOf(last(ana)), ['lumi', 'olmo']);
  for (const who of people) robot(srv, who, { right: 0.9 });
  await until(ana, (msg) => msg.room.phase === 'playing' && msg.game.trip.round >= 2, { timeout: 20_000 });
  srv.room(code).game.playedMs += 10 * 60_000;      // como si se hubiera jugado de verdad
  await until(ana, (msg) => msg.room.phase === 'finished', { timeout: 30_000 });
  const end = await until(leo, (msg) => msg.room.phase === 'finished');
  assert.equal(end.you.paid.game, true);
  for (const who of people) { assert.deepEqual(last(who).you.rewards.guides, ['suspiro']); assert.ok(owns(srv, who)); }
  inspectAll(people);
  assert.deepEqual(srv.warnings, []);
});

test('terminar vale para Suspiro aunque no llegue para premio; irse, que te saquen o no haber jugado, no', async (t) => {
  const srv = await startBoardServer({ timings: SLOW });
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const people = await srv.players(5), [ana, leo, noa, mia, teo] = people, code = await startMatch(ana, people.slice(1)), room = srv.room(code);
  for (const who of people) Object.assign(memberOf(srv, code, who).stats, { asked: 4, answered: who === leo ? 0 : 1 });
  const pawn = (who) => room.game.players.find((p) => p.id === memberOf(srv, code, who).id);
  await ok(noa, 'bd_room_leave');
  pawn(mia).away = true;                                                        // no está al terminar
  pawn(teo).away = true;
  await ok(ana, 'bd_kick', { playerId: memberOf(srv, code, teo).id });
  srv.hub.game.finish(room, []);
  const { you } = await until(ana, (msg) => msg.room.phase === 'finished');
  assert.deepEqual([you.paid.game, you.paid.why, you.rewards.guides], [false, 'corta', ['suspiro']]);
  assert.deepEqual(people.map((who) => owns(srv, who)), [true, false, false, false, false]);
  assert.deepEqual(srv.warnings, []);
});

test('quedarse a solas, o fuera de temporada, no lo trae', async (t) => {
  const srv = await startBoardServer({ timings: SLOW });
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const play = async () => {
    const people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    for (const who of people) Object.assign(memberOf(srv, code, who).stats, { asked: 1, answered: 1 });
    return { people, code };
  };
  const alone = await play();
  await ok(alone.people[1], 'bd_room_leave');
  const { game, you } = await until(alone.people[0], (msg) => msg.room.phase === 'finished');
  assert.deepEqual([game.final.reason, you.rewards.guides], ['solo', undefined]);
  srv.setNow('2027-03-10T12:00:00Z');
  const spring = await play();
  srv.hub.game.finish(srv.room(spring.code), []);
  assert.equal((await until(spring.people[0], (msg) => msg.room.phase === 'finished')).you.rewards.guides, undefined);
  for (const who of [...alone.people, ...spring.people]) assert.equal(owns(srv, who), false);
});

test('tras una actualización la sala vuelve con sus guías; una guardada sin ellos, sin fallar', { timeout: 60_000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-tablero-guias-')), servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const boot = async () => { const srv = await startBoardServer({ timings: { ...FAST, restartWaitMs: 5000, reconnectGraceMs: 5000 }, config: { DATA_DIR: join(root, 'data') } }); servers.push(srv); return srv; };
  let srv = await boot();
  const people = await srv.players(2), [ana, leo] = people;
  wear(srv, ana, 'brasa');
  wear(srv, leo, 'olmo');
  const code = await openRoom(ana, [leo]);
  await srv.stop();
  srv = await boot();
  await srv.connect(ana);
  assert.deepEqual(guidesOf(await until(ana, (msg) => msg.room.code === code)), ['brasa', 'olmo']);
  await srv.connect(leo);
  await until(leo, (msg) => msg.room.code === code);
  await srv.stop();
  const db = new Database(join(root, 'data', DB_FILENAME));
  assert.equal(db.prepare(`UPDATE board_saved_rooms SET state = replace(replace(state, ',"guide":"olmo"', ''), ',"guide":"brasa"', '') WHERE state LIKE '%"guide":"olmo"%"guide":%' OR state LIKE '%"guide":"brasa"%"guide":%'`).run().changes, 1);
  db.close();
  srv = await boot();
  for (const who of people) await srv.connect(who);
  assert.deepEqual(guidesOf(await until(ana, (msg) => msg.room.code === code)), [null, null]);
  await until(leo, (msg) => msg.room.code === code);
  await ok(ana, 'bd_start');
  assert.deepEqual(srv.warnings, []);
});

test('si quien manda empieza otra, la ventana del guía nuevo no se queda encima del tablero', OPTS, async (t) => {
  const srv = await startBoardServer({ timings: SLOW });
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const leo = await srv.player(), ana = await srv.registerUser(), code = await openRoom(leo, [], configOf(3, { map: { modo: 'fijo', mapa: 'juguete' } }));
  const page = await abrir(t, srv, ana, `#/online/viaje/${code}`); if (!page) return;
  const despega = async () => { await ok(leo, 'bd_start'); await ok(leo, 'bd_skip'); await until(leo, (msg) => msg.room.phase === 'playing'); };
  await until(leo, (msg) => msg.room.players.length === 2, { timeout: 20_000 });
  await despega();
  Object.assign(memberOf(srv, code, ana).stats, { asked: 1, answered: 1 });
  srv.hub.game.finish(srv.room(code), []);
  await guiaNoTapa(page, srv, ana, { pasar: async () => { await ok(leo, 'bd_again'); await despega(); }, llega: '.via-juego .tb-board' });
});

test('si dar a Suspiro falla, lo ganado contestando se cobra igual', async (t) => {
  const srv = await startBoardServer({ timings: SLOW });
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const people = await srv.players(2), [ana] = people, code = await startMatch(ana, [people[1]]), member = memberOf(srv, code, ana);
  srv.db.exec("CREATE TRIGGER falla BEFORE INSERT ON owned_guides BEGIN SELECT RAISE(ABORT, 'de prueba'); END");
  Object.assign(member.stats, { asked: 4, answered: 3, right: 3 });
  Object.assign(member.earned, { coins: 30, xp: 30 });
  srv.hub.game.finish(srv.room(code), []);
  const { you } = await until(ana, (msg) => msg.room.phase === 'finished');
  assert.deepEqual([you.rewards.coins, you.rewards.xp, you.rewards.guides, owns(srv, ana)], [30, 30, undefined, false]);
  assert.match(srv.warnings.join(), /Suspiro|guía/);
});

test('quien cambia de guía sale con el nuevo al volver a la espera', async (t) => {
  const srv = await startBoardServer({ timings: SLOW });
  t.after(() => srv.close());
  const people = await srv.players(2), [ana, leo] = people, code = await startMatch(ana, [leo]);
  wear(srv, leo, 'olmo');
  srv.hub.game.finish(srv.room(code), []);
  assert.deepEqual(guidesOf(await until(ana, (msg) => msg.room.phase === 'finished')), ['lumi', 'lumi'], 'el resultado, con el que se ha jugado');
  assert.deepEqual(guidesOf(await ok(ana, 'bd_again')), ['lumi', 'olmo']);
});

test('«Llevarlo ahora» en el final: cambia el dibujo y también lo que dice; en la lista, con quien se ha jugado', OPTS, async (t) => {
  const { default: frases } = await import('../../public/js/art/guias/frases/suspiro.js');
  const srv = await startBoardServer({ timings: SLOW });
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const leo = await srv.player(), ana = await srv.registerUser();
  wear(srv, ana, 'brasa');
  const code = await openRoom(leo, [], configOf(3, { map: { modo: 'fijo', mapa: 'juguete' } }));
  const page = await abrir(t, srv, ana, `#/online/viaje/${code}`); if (!page) return;
  await until(leo, (msg) => msg.room.players.length === 2, { timeout: 20_000 });
  await ok(leo, 'bd_start'); await ok(leo, 'bd_skip'); await until(leo, (msg) => msg.room.phase === 'playing');
  Object.assign(memberOf(srv, code, ana).stats, { asked: 1, answered: 1 });
  srv.hub.game.finish(srv.room(code), []);
  await page.locator('.guia-nuevo [data-act=llevar]').click({ timeout: 30_000 });
  await page.waitForSelector('.via-final__guia .tg-guia--suspiro', { state: 'attached', timeout: 10_000 });
  await page.waitForTimeout(300);
  assert.ok([...frases.end, ...frases.win].includes(await page.locator('.via-final__guia .gu-dice').innerText()));
  assert.equal(await page.locator('.tb-vic__row .tg-guia--brasa').count(), 1);
  assert.deepEqual(page.fallos, []);
});
