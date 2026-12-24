// Camino de niveles y «las clases no se cortan al actualizar» (docs/NIVELES.md §4.10, docs/AULA.md §4): la sala que se guarda
// al apagar lleva el nivel de cada jugador tal como lo calculó la versión que se apaga. Al actualizar a la versión del Camino la
// curva cambia, así que al recuperar la sala hay que volver a mirarlo: si no, la insignia de rango sale con el nivel de antes
// hasta que acaba la partida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFromXp } from '../../shared/constants.js';
import { legacyLevelFromXp } from '../../shared/levels.js';
import { waitPhase } from '../rt-kit.js';
import { finishMatch, openRoom, restartable } from '../restart-kit.js';

/** XP con la que la curva de antes da el nivel 9 (Cadete) y la de ahora el 10 (Explorador). */
const XP = 2300;

test('una clase recuperada tras actualizar enseña el nivel de ahora de cada alumno, no el que se guardó con la sala', async (t) => {
  assert.equal(legacyLevelFromXp(XP).level, 9);
  assert.equal(levelFromXp(XP).level, 10);
  const game = await restartable(t, { timings: { secondMs: 200 } });
  const profe = await game.player({ teacher: true });
  const alumna = await game.player();
  const code = await openRoom(game, 'class', profe, [alumna]);
  const invitada = await game.guest(code, 'Lucía');
  profe.ws.send({ t: 'room_start', force: true });
  await Promise.all([alumna, invitada].map((who) => waitPhase(who.ws, 'question', 0)));

  // Lo que deja guardado la versión anterior: la XP de la alumna y, en la sala, su nivel con la curva de antes.
  game.srv.db.prepare('UPDATE users SET xp = ? WHERE id = ?').run(XP, alumna.id);
  const room = game.srv.services.online.rooms.get(code);
  const seat = [...room.players.values()].find((player) => player.userId === alumna.id);
  seat.level = legacyLevelFromXp(XP).level;

  await game.restart();
  const seen = await game.rejoin(profe, (snapshot) => snapshot.code === code);
  const levels = Object.fromEntries(seen.room.players.map((player) => [player.name, player.level]));
  assert.deepEqual(levels, { [alumna.username]: 10, Lucía: null }, 'la alumna con su nivel de ahora; la invitada sigue sin nivel');
  assert.equal(seen.room.paused, true);

  // Y la clase termina con ese mismo nivel en la clasificación (o el que tenga si ha subido jugando).
  await Promise.all([alumna, invitada].map((who) => game.rejoin(who, (snapshot) => snapshot.code === code)));
  profe.ws.send({ t: 'host_resume' });
  const [end] = await finishMatch([alumna, invitada]);
  const line = end.room.results.ranking.find((entry) => entry.userId === alumna.id);
  assert.equal(line.level, levelFromXp(game.srv.services.users.getById(alumna.id).xp).level);
  assert.ok(line.level >= 10);
});
