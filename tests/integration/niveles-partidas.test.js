// Camino de niveles: la experiencia de cualquier partida (individual, batalla online, modo clase y deberes) sube de
// nivel con la tabla nueva, y `level` viaja donde hace falta para dibujar la insignia de rango (docs/NIVELES.md §4.6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFromXp } from '../../shared/constants.js';
import { levelReward } from '../../shared/levels.js';
import { answer, playMatch, privateRoom, readyAndStart, startOnlineServer, waitPhase, waitRoom } from '../rt-kit.js';
import { ok, playToEnd, startGame } from '../solo-kit.js';
import { doHomework, newGroup, newStudent, newTeacher, sendHomework } from '../clases-kit.js';
import { TRACK_PACKS, levelsPaid, xpForLevel } from '../niveles-kit.js';

const LEVEL_2 = { coins: 50, gems: 1, powerups: {}, chests: [], items: [{ kind: 'frame', id: 'fugaz' }], packs: [] };
const start = async (t, opts = {}) => {
  const srv = await startOnlineServer({ packs: TRACK_PACKS, ...opts });
  t.after(() => srv.close());
  return srv;
};
/** Lo que tiene que decir la respuesta de una partida que ha dado `xp` a una cuenta que estaba en `before` de XP. */
function assertLevelUps(srv, rewards, wallet, before) {
  const from = levelFromXp(before).level;
  const to = levelFromXp(before + rewards.xp).level;
  const packs = srv.services.control.activePacks();
  assert.deepEqual(rewards.levelUps, Array.from({ length: to - from }, (_, i) => ({ level: from + 1 + i, rewards: levelReward(from + 1 + i, { packs }) })));
  assert.deepEqual([wallet.xp, wallet.level], [before + rewards.xp, to]);
  return to;
}

test('partida individual: la primera partida ya sube al nivel 2 y da el marco Fugaz', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  const { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  // Un niño que acierta la mitad: con eso ya tiene las 60 de experiencia del primer nivel.
  const { end } = await playToEnd(client, question, (number) => number % 2 === 1);
  assert.equal(end.summary.correct, 5);
  assert.ok(end.rewards.xp >= 60 && end.rewards.xp < 160, `XP de la partida: ${end.rewards.xp}`);
  assert.deepEqual(end.rewards.levelUps, [{ level: 2, rewards: LEVEL_2 }]);
  assert.equal(assertLevelUps(srv, end.rewards, end.wallet, 0), 2);
  assert.ok(srv.services.inventory.ownsItem(id, 'frame', 'fugaz'));
  assert.equal(levelsPaid(srv, id), 2);
  const me = await ok(client.get('/api/me'));
  assert.deepEqual([me.user.level, me.user.xpToNext, me.notices.levelNews], [2, 100, null]);

  // Otra partida, perfecta: sube lo que toque con esa XP, cada nivel con su premio.
  const next = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 2 });
  const second = (await playToEnd(client, next.question)).end;
  const level = assertLevelUps(srv, second.rewards, second.wallet, end.wallet.xp);
  assert.ok(level >= 3);
  assert.equal(levelsPaid(srv, id), level);
});

test('batalla online: cada jugador sube con su experiencia y la clasificación lleva el nivel al acabar', async (t) => {
  const srv = await start(t);
  const [ana, beto] = [await srv.player(), await srv.player()];
  srv.services.rewards.grant(beto.id, { xp: xpForLevel(9) });      // Beto ya es nivel 9: a un paso de Explorador
  const before = { ana: 0, beto: xpForLevel(9) };
  beto.ws.send({ t: 'session_get' });
  await privateRoom(ana, [beto], { questionCount: 10, seconds: 10, powerups: false });
  const lobby = await waitRoom(ana.ws, (room) => room.players.length === 2);
  assert.deepEqual(lobby.room.players.map((p) => p.level), [1, 9], 'en la sala de espera, el nivel con el que entran');
  await readyAndStart(ana, [beto]);
  const finals = await playMatch([ana, beto], () => true);
  const [first, second] = finals.map((final) => final.you.outcome);
  assert.equal(assertLevelUps(srv, first.rewards, first.wallet, before.ana), first.wallet.level);
  assert.equal(assertLevelUps(srv, second.rewards, second.wallet, before.beto), second.wallet.level);
  assert.deepEqual(first.rewards.levelUps[0], { level: 2, rewards: LEVEL_2 });
  assert.ok(first.wallet.level >= 2);

  const { ranking } = finals[0].room.results;
  const levelOf = (who) => ranking.find((line) => line.userId === who.id).level;
  assert.deepEqual([levelOf(ana), levelOf(beto)], [first.wallet.level, second.wallet.level], 'ranking[].level es el nivel al acabar');
  assert.deepEqual(finals[1].room.results.ranking, ranking, 'los dos ven lo mismo');
  const players = Object.fromEntries(finals[0].room.players.map((p) => [p.userId, p.level]));
  assert.deepEqual([players[ana.id], players[beto.id]], [first.wallet.level, second.wallet.level], 'y en la sala, la insignia ya es la nueva');
  assert.deepEqual([levelsPaid(srv, ana.id), levelsPaid(srv, beto.id)], [first.wallet.level, second.wallet.level]);
  // En el historial no se guarda el nivel de nadie.
  const summary = JSON.parse(srv.db.prepare('SELECT summary FROM online_matches ORDER BY id DESC LIMIT 1').pluck().get());
  assert.ok(summary.ranking.length === 2 && summary.ranking.every((line) => !('level' in line)));
});

test('modo clase: los alumnos con cuenta suben de nivel; los invitados no tienen nivel; el informe guarda el nivel al acabar', async (t) => {
  const srv = await start(t);
  const teacher = await srv.player({ teacher: true });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 10, seconds: 10 } });
  const { room } = await waitRoom(teacher.ws, (r) => r.phase === 'lobby');
  const nora = await srv.player();
  nora.ws.send({ t: 'room_join', code: room.code });
  await waitRoom(nora.ws, (r) => r.players.length === 1);
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code: room.code, name: 'Lucía' });
  const joined = await waitRoom(guest.ws, (r) => r.players.length === 2);
  assert.deepEqual(joined.room.players.map((p) => [p.isGuest, p.level]), [[false, 1], [true, null]]);

  teacher.ws.send({ t: 'room_start' });
  const everyone = [teacher, nora, guest];
  let finals;
  for (let index = 0; ; index++) {
    const shots = await Promise.all(everyone.map((p) => waitRoom(p.ws, (r) => r.phase === 'finished' || (r.phase === 'question' && r.round.index === index))));
    if (shots[0].room.phase === 'finished') { finals = shots; break; }
    answer(nora.ws, shots[1], true);
    answer(guest.ws, shots[2], index % 2 === 0);
  }
  const outcome = finals[1].you.outcome;
  assert.equal(outcome.rewards.xp, 10 * 10 + 20, '10 de experiencia por acierto, como en cualquier partida, y 20 por terminar');
  assert.deepEqual(outcome.rewards.levelUps, [{ level: 2, rewards: LEVEL_2 }]);
  assert.equal(assertLevelUps(srv, outcome.rewards, outcome.wallet, 0), 2);
  assert.equal(finals[2].you.outcome, null, 'los invitados no ganan nada');
  const { ranking } = finals[0].room.results;
  assert.deepEqual(ranking.map((line) => [line.isGuest, line.level]), [[false, 2], [true, null]]);

  const reportId = finals[0].you.reportId;
  const { report } = await ok(teacher.client.get(`/api/class-reports/${reportId}`));
  assert.deepEqual(report.players.map((p) => [p.name, p.isGuest, p.level]), [[nora.username, false, 2], ['Lucía', true, null]]);
  assert.equal(levelsPaid(srv, nora.id), 2);
});

test('deberes: su experiencia también sube de nivel, y «Mis clases» y el seguimiento llevan el nivel de cada alumno', async (t) => {
  const srv = await start(t);
  const teacher = await newTeacher(srv);
  const group = await newGroup(teacher);
  const student = await newStudent(srv, group);
  const other = await newStudent(srv, group);
  srv.services.rewards.grant(other.id, { xp: xpForLevel(20) });
  const homework = await sendHomework(srv, teacher, group, { count: 10 });
  const { body } = await doHomework(student, homework);
  assert.equal(body.finished, true);
  assert.ok(body.rewards.xp >= 60, `XP de los deberes: ${body.rewards.xp}`);
  const level = assertLevelUps(srv, body.rewards, body.wallet, 0);
  assert.deepEqual(body.rewards.levelUps[0], { level: 2, rewards: LEVEL_2 });
  assert.equal(levelsPaid(srv, student.id), level);

  const levels = (list) => Object.fromEntries(list.map((entry) => [entry.userId, entry.level]));
  const detail = await ok(teacher.client.get(`/api/groups/${group.id}`));
  assert.deepEqual(levels(detail.members), { [student.id]: level, [other.id]: 20 });
  const progress = await ok(teacher.client.get(`/api/groups/${group.id}/progress`));
  assert.deepEqual(levels(progress.students), { [student.id]: level, [other.id]: 20 });
});

test('`level` de los demás: clasificaciones, amigos, búsqueda y perfil público lo llevan (y nada más nuevo)', async (t) => {
  const srv = await start(t);
  const [ana, beto] = [await srv.registerUser(), await srv.registerUser()];
  srv.services.rewards.grant(beto.id, { xp: xpForLevel(31) });
  srv.befriend(ana, beto);
  const PUBLIC = ['equipped', 'id', 'league', 'level', 'trophies', 'username'];
  const board = await ok(ana.client.get('/api/leaderboards/xp'));
  const line = board.entries.find((entry) => entry.id === beto.id);
  assert.equal(line.level, 31);
  assert.equal(board.entries.find((entry) => entry.id === ana.id).level, 1);
  const friends = await ok(ana.client.get('/api/friends'));
  assert.equal(friends.friends.find((friend) => friend.id === beto.id).level, 31);
  const found = await ok(ana.client.get(`/api/friends/search?q=${beto.username}`));
  assert.equal(found.results.find((user) => user.id === beto.id).level, 31);
  const profile = await ok(ana.client.get(`/api/profile/${beto.username}`));
  assert.equal(profile.profile.level, 31);
  // Nada más del Camino viaja de otra persona: ni hasta dónde está pagada, ni su novedad, ni su experiencia exacta en el perfil.
  for (const text of [JSON.stringify(board), JSON.stringify(friends), JSON.stringify(found), JSON.stringify(profile)]) assert.doesNotMatch(text, /levels_?paid|level_?news|xpInLevel/i);
  assert.deepEqual(Object.keys(srv.services.users.toPublic(srv.services.users.getById(beto.id))).sort(), PUBLIC);
});
