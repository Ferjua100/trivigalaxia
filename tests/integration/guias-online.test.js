// Guías en línea (docs/GUIAS.md §2.2 y §4.3): el de cada cual en las salas de los dos juegos y en clase, los invitados sin guía, tras una
// actualización del juego, y Suspiro al terminar una partida con más gente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { DB_FILENAME } from '../../server/db/index.js';
import { ask, openRoom, solve, startCruciServer, startGame, waitPhase as waitCruci } from '../cruci-kit.js';
import { restartable } from '../restart-kit.js';
import { playMatch, privateRoom, readyAndStart, startOnlineServer, waitRoom } from '../rt-kit.js';

const HALLOWEEN = '2027-10-31T12:00:00Z';
const wear = (srv, who, id) => { srv.services.guides.grant(who.id, id, 'maps'); srv.services.guides.choose(who.id, id); };

test('Trivial, sala privada: cada ficha lleva su guía, y en temporada Suspiro llega con los premios', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const [ana, leo] = [await srv.player(), await srv.player()];
  wear(srv, ana, 'olmo');
  const code = await privateRoom(ana, [leo], { questionCount: 5 });
  leo.ws.send({ t: 'session_get' });
  const { room } = await waitRoom(ana.ws, (r) => r.code === code && r.players.length === 2);
  assert.deepEqual(room.players.map((p) => p.equipped.guide), ['olmo', 'lumi']);
  assert.deepEqual(room.players.map((p) => Object.keys(p.equipped)), [['avatar', 'frame', 'title', 'guide'], ['avatar', 'frame', 'title', 'guide']], 'y de lo demás, lo de siempre');
  await readyAndStart(ana, [leo]);
  const [end] = await playMatch([ana, leo], (i, who) => who === 0);
  assert.deepEqual(end.you.outcome.rewards.guides, ['suspiro']);
  for (const who of [ana, leo]) assert.deepEqual(srv.services.guides.pending(who.id).ids.includes('suspiro'), true);
});

test('clase: quien tiene cuenta lleva su guía, el invitado no, y terminarla vale para Suspiro', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 60 } });
  t.after(() => srv.close());
  srv.setNow(HALLOWEEN);
  const teacher = await srv.player({ teacher: true });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10 } });
  const { room: { code } } = await waitRoom(teacher.ws, (r) => r.phase === 'lobby');
  const nora = await srv.player();
  wear(srv, nora, 'brasa');
  nora.ws.send({ t: 'room_join', code });
  await waitRoom(nora.ws, (r) => r.code === code);
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name: 'Marcos' });
  const { room } = await waitRoom(guest.ws, (r) => r.players.length === 2);
  assert.deepEqual(room.players.map((p) => [p.isGuest, p.equipped.guide ?? null]), [[false, 'brasa'], [true, null]]);
  teacher.ws.send({ t: 'room_start' });
  await playMatch([nora, guest]);
  assert.ok(srv.services.guides.owns(nora.id, 'suspiro'));
  assert.equal(srv.services.guides.owns(teacher.id, 'suspiro'), false, 'quien la dirige no la juega');
});

test('crucigramas en línea: cada ficha lleva su guía; terminar vale para Suspiro aunque no llegue para premio, irse no', async (t) => {
  const srv = await startCruciServer();
  const live = [];
  t.after(async () => { for (const who of live) await who.ws.close(); await srv.stop(); });
  srv.setNow(HALLOWEEN);
  const [ana, leo, noa] = [await srv.player(), await srv.player(), await srv.player()];
  live.push(ana, leo, noa);
  wear(srv, leo, 'tinta');
  const code = await openRoom(ana, [leo, noa]);
  const start = await startGame(ana, [leo, noa]);
  assert.deepEqual(start[0].room.players.map((p) => p.guide), ['lumi', 'tinta', 'lumi']);
  const solution = srv.solution(code);
  await solve(leo, solution, [0]);
  await ask(noa.ws, 'cw_room_leave');
  await solve(ana, solution);
  const [first, second] = await Promise.all([ana, leo].map((who) => waitCruci(who.ws, 'finished')));
  assert.deepEqual([first.you.rewards.guides, second.you.rewards.guides, second.you.rewards.coins], [['suspiro'], ['suspiro'], 0]);
  assert.equal(srv.services.guides.owns(noa.id, 'suspiro'), false);
});

test('tras una actualización del juego la sala vuelve con sus guías; una guardada por la versión anterior, sin ellos y sin fallar', async (t) => {
  const game = await restartable(t);
  const [ana, leo] = [await game.player(), await game.player()];
  wear(game.srv, ana, 'olmo');
  const code = await privateRoom(ana, [leo], { questionCount: 5 });
  await readyAndStart(ana, [leo]);
  await waitRoom(ana.ws, (r) => r.phase === 'question');
  await game.restart();
  const seen = await game.rejoin(ana, (r) => r.code === code);
  assert.equal(seen.room.players[0].equipped.guide, 'olmo');
  await game.rejoin(leo, (r) => r.code === code);
  await game.stop();
  // La versión anterior no apuntaba el guía de nadie.
  const db = new Database(join(game.dataDir, DB_FILENAME));
  assert.equal(db.prepare(`UPDATE saved_rooms SET state = replace(state, ',"guide":"olmo"', '') WHERE state LIKE '%"guide":"olmo"%'`).run().changes, 1);
  db.close();
  await game.boot();
  const old = await game.rejoin(ana, (r) => r.code === code);
  assert.equal(old.room.players[0].equipped.guide, undefined);
});
