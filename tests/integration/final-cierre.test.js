// Revisión final, MUL-4: al reiniciarse el servidor, los jugadores de una sala tienen que recibir el aviso
// ANTES del corte 1001. Desde docs/AULA.md §4 es `server_restarting` y no se les saca de la sala (tests/integration/aula-reinicio*).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openWs } from '../helpers.js';
import { startOnlineServer, waitPhase, waitRoom } from '../rt-kit.js';

test('MUL-4: cierre ordenado con sala privada en juego y clase con invitado: el aviso llega antes del 1001', async (t) => {
  // Preguntas largas para que el cierre llegue en plena partida.
  const srv = await startOnlineServer({ timings: { secondMs: 1000 } });
  let closed = false;
  t.after(() => (closed ? null : srv.close()));

  // Sockets fuera del registro del helper: los tiene que cerrar el propio servidor.
  const open = async (opts) => {
    const ws = await openWs(srv.wsUrl, opts);
    await ws.waitFor('hello');
    return ws;
  };
  const ana = await srv.registerUser();
  const beto = await srv.registerUser();
  const profe = await srv.registerUser();
  srv.services.users.setTeacher(profe.id, true); // solo una cuenta de profe crea clases (zona de adultos)
  const [wsAna, wsBeto, wsProfe] = [await open({ client: ana.client }), await open({ client: beto.client }), await open({ client: profe.client })];
  const wsGuest = await open({ guest: true });

  wsAna.send({ t: 'room_create', mode: 'private', config: { questionCount: 5, seconds: 10 } });
  const { room } = await waitRoom(wsAna, (r) => r.phase === 'lobby');
  wsBeto.send({ t: 'room_join', code: room.code });
  await waitRoom(wsBeto, (r) => r.code === room.code);
  wsBeto.send({ t: 'room_ready', ready: true });
  await waitRoom(wsAna, (r) => r.players.filter((p) => p.ready).length === 1);
  wsAna.send({ t: 'room_start' });
  await waitPhase(wsBeto, 'question', 0);

  wsProfe.send({ t: 'room_create', mode: 'class' });
  const classRoom = (await waitRoom(wsProfe, (r) => r.phase === 'lobby')).room;
  wsGuest.send({ t: 'room_join', code: classRoom.code, name: 'Lucía' });
  await waitRoom(wsGuest, (r) => r.code === classRoom.code);

  const sockets = { ana: wsAna, beto: wsBeto, profe: wsProfe, invitada: wsGuest };
  const codes = [room.code, room.code, classRoom.code, classRoom.code];
  const closing = srv.close();
  const results = await Promise.all(Object.values(sockets).map((ws) => ws.closed));
  await closing;
  closed = true;

  Object.keys(sockets).forEach((who, i) => {
    const ws = sockets[who];
    assert.equal(results[i].code, 1001, `${who}: corte con 1001`);
    assert.equal(results[i].reason, 'server_closing', `${who}: motivo del corte`);
    const notice = ws.messages.at(-1);
    assert.deepEqual({ ...notice, now: 0 }, { t: 'server_restarting', now: 0, code: codes[i], queue: false }, `${who}: lo último que recibe`);
    assert.ok(!ws.messages.some((msg) => ['room_closed', 'room_left'].includes(msg.t)), `${who}: sigue en su sala`);
  });
});
