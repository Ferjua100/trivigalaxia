// Unión · UNA MISMA CLASE CON EL TORNEO DE AJEDREZ Y «DIBUJA Y ADIVINA»: nadie se queda sentado en dos sitios, cada juego vuelve de un reinicio como estaba y el
// docente sabe quién está en el torneo antes de repartir (docs/TORNEO-AJEDREZ.md §7 y §10, docs/DIBUJA.md §8). Con las mesas, el torneo y los premios de verdad.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { C2S } from '../../shared/clasicos/online.js';
import { TABLE_TIMINGS } from '../../server/realtime/tables-lib/timings.js';
import * as M from '../mesas-kit.js';
import * as R from '../torneo-ajedrez-robot.js';

const OPTS = { timeout: 60_000 }, { sleep } = M;
const boot = (config = {}) => R.startTourServer({ fake: false, prizes: 'real', scale: 1, classics: 'real', config, timings: { pairsMs: { class: 50, friends: 50 }, tickMs: 50, stateMs: 10, lobbyStateMs: 10 },
  beforeListen(c) { c.services.tableRooms.setTimings({ ...TABLE_TIMINGS, animScale: 0, restartWaitMs: 400, batchFinishedMs: 1500 }); } });
/** Cuatro en el torneo, ya en su mesa, y otras tres personas de la misma clase. */
async function clase(kit) {
  const profe = await kit.teacher(), juegan = await kit.people(4), dibujan = await kit.people(3), group = kit.group(profe, [...juegan, ...dibujan]);
  const { id, code } = await R.createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true, title: 'U', groupId: group });
  for (const w of juegan) await R.ok(w, R.C2S.join, { code });
  await R.until(profe, (m) => m.tour.here === juegan.length);
  await R.ok(profe, R.C2S.start);
  const tour = await R.untilTour(kit, id, (x) => x?.phase === 'round');
  for (const x of tour.tables) for (const w of juegan) if ([x.white, x.black].includes(w.id)) await M.ok(w, C2S.resume, { code: x.code });
  return { profe, juegan, dibujan, group, id, tour };
}
const vuelven = async (kit, gente) => { for (const w of gente) { w.client = await kit.login(w.username); await kit.connect(w); } };

test('quien deja el torneo y se sienta a dibujar está solo en su mesa de dibujar', OPTS, async (t) => {
  const kit = await boot(); t.after(() => kit.close());
  const { profe, juegan, dibujan, group, tour } = await clase(kit), x = tour.tables[0], ana = juegan.find((w) => w.id === x.white), leo = juegan.find((w) => w.id === x.black);
  const { codes: [code] } = await M.ok(profe, C2S.classDo, { group, do: 'open', config: { teams: 2, length: 'short' }, tables: [[ana.id, ...dibujan.map((p) => p.id)]] });
  await R.ok(ana, R.C2S.leave, {});
  for (const w of [...dibujan, ana]) await M.ok(w, C2S.join, { code });
  await M.ok(profe, C2S.classDo, { group, code, do: 'start' });
  await M.until(ana, (m) => m.code === code && m.phase === 'playing');
  const sentada = [...kit.services.tableRooms.rooms.values()].filter((r) => [...r.members.values()].some((m) => m.userId === ana.id && !m.left && m.conn)).map((r) => r.code);
  assert.deepEqual(sentada, [code]);
  const n = ana.ws.messages.length;
  await M.ok(leo, C2S.leave, {}); await sleep(1700);                                     // la mesa de ajedrez, ya acabada, se cierra
  assert.deepEqual(ana.ws.messages.slice(n).filter((m) => m.code === x.code), [], 'no le llega nada de la de ajedrez');
  assert.deepEqual(kit.warnings, []);
});

test('el reparto sabe quién está en el torneo, y si no caben todas las mesas no se crea ninguna', OPTS, async (t) => {
  const kit = await boot(); t.after(() => kit.close());
  const { profe, juegan, dibujan, group } = await clase(kit), hub = kit.services.tableRooms;
  const { people } = await M.ok(profe, C2S.class, { group });
  for (const w of juegan) assert.deepEqual([people.find((p) => p.id === w.id).busy, people.find((p) => p.id === w.id).online], [true, true]);
  for (const w of dibujan) assert.equal('busy' in people.find((p) => p.id === w.id), false);
  const antes = hub.rooms.size; hub.batches.set('x', { tables: 117 });
  await M.fails(profe, C2S.classDo, { group, do: 'open', config: { length: 'short' }, tables: [[dibujan[0].id], [dibujan[1].id], [dibujan[2].id]] }, 'tables_full');
  assert.equal(hub.rooms.size, antes); assert.ok(dibujan.every((w) => !M.last(w, 'tb_called')), 'y a nadie se le avisa');
  hub.batches.delete('x');
});

test('una pestaña que no sabe lo que es el torneo no recibe su mesa al conectarse', OPTS, async (t) => {
  const kit = await boot(); t.after(() => kit.close());
  const { juegan: [ana] } = await clase(kit);
  await kit.drop(ana); await kit.connect(ana, { ajedrez: '' }); await sleep(150);
  assert.deepEqual(ana.ws.messages.filter((m) => m.t === 'tb_room'), []);
});

test('el servidor se reinicia: lo que el docente tenía parado sigue parado, en los dos juegos', OPTS, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-union-')); let kit = await boot({ DATA_DIR: dir });
  t.after(async () => { await kit.close(); rmSync(dir, { recursive: true, force: true }); });
  const { profe, juegan, dibujan, group, id } = await clase(kit);
  const { codes: [code] } = await M.ok(profe, C2S.classDo, { group, do: 'open', config: { length: 'short' }, tables: [dibujan.map((p) => p.id)] });
  for (const w of dibujan) await M.ok(w, C2S.join, { code });
  await M.ok(profe, C2S.classDo, { group, code, do: 'start' });
  await M.ok(profe, C2S.classDo, { group, do: 'pause' }); await R.ok(profe, R.C2S.do, { do: 'pause' });
  await kit.close(); kit = await boot({ DATA_DIR: dir });
  await vuelven(kit, [profe, ...juegan, ...dibujan]);
  for (const w of [profe, ...juegan]) await R.ok(w, R.C2S.resume, {});
  await sleep(700);
  assert.equal(kit.hubTour(id).paused?.by, 'host');
  assert.deepEqual([...new Set([...kit.services.tableRooms.rooms.values()].map((r) => r.engine.phase()))], ['paused']);
  await R.ok(profe, R.C2S.do, { do: 'resume' });
  assert.equal(kit.hubTour(id).paused, null, 'y sigue cuando él lo suelta');
});

test('el servidor se reinicia: al docente que había salido del torneo no se le vuelve a sentar', OPTS, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-union-')); let kit = await boot({ DATA_DIR: dir });
  t.after(async () => { await kit.close(); rmSync(dir, { recursive: true, force: true }); });
  const { profe, dibujan, group } = await clase(kit);
  await R.ok(profe, R.C2S.leave, {});
  const { code } = await M.ok(profe, C2S.create, { game: 'draw', group, config: { length: 'short' } });
  for (const w of dibujan) await M.ok(w, C2S.join, { code });
  await M.ok(profe, C2S.start, {});
  await kit.close(); kit = await boot({ DATA_DIR: dir });
  assert.deepEqual([kit.tour.seats.has(`u${profe.id}`), kit.services.tableRooms.seats.get(`u${profe.id}`)?.room.game], [false, 'draw']);
  await vuelven(kit, [profe, ...dibujan]);
  await M.until(profe, (m) => m.game === 'draw'); await M.ok(profe, C2S.leave, {});
  await M.ok(profe, C2S.create, { game: 'draw', group });
});
