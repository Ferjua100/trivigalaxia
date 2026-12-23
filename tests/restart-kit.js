// Utilidades de los tests de «las clases no se cortan al actualizar» (docs/AULA.md §4): el mismo juego apagado y vuelto a
// arrancar sobre su carpeta de datos, con los jugadores conectados cuando se apaga y volviendo solos después.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient, openWs } from './helpers.js';
import { answer, formatsQuery, startOnlineServer, waitRoom } from './rt-kit.js';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Un juego que se puede reiniciar. Los sockets no se cierran al apagarlo: los corta él, como en la realidad.
 * @param {{ after: Function }} t @param {object} [defaults] opciones de startOnlineServer para todos los arranques
 */
export async function restartable(t, defaults = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tg-reinicio-'));
  const dataDir = join(root, 'data');
  const servers = [];
  t.after(async () => {
    for (const srv of servers) await srv.close();
    rmSync(root, { recursive: true, force: true });
  });
  const game = {
    root, dataDir, srv: null,

    async boot(opts = {}) {
      const merged = { ...defaults, ...opts, timings: { ...defaults.timings, ...opts.timings }, config: { ...defaults.config, ...opts.config, DATA_DIR: dataDir } };
      game.srv = await startOnlineServer(merged);
      servers.push(game.srv);
      return game.srv;
    },
    /** Apagado ordenado (lo mismo que SIGTERM). */
    stop: () => game.srv.stop(),
    async restart(opts) {
      await game.stop();
      return game.boot(opts);
    },

    /** Cuenta nueva con su WebSocket. */
    async player({ teacher = false, formats = true, sounds, username } = {}) {
      const account = await game.srv.registerUser({ username });
      if (teacher) game.srv.makeTeacher(account);
      return connect({ id: account.id, username: account.username, client: account.client, formats, sounds });
    },
    /** Invitado de una clase, ya dentro. */
    async guest(code, name, { formats = true, sounds } = {}) {
      const who = await connect({ guest: true, name, formats, sounds });
      who.ws.send({ t: 'room_join', code, name });
      await waitRoom(who.ws, (room) => room.code === code);
      return who;
    },
    /** La pestaña se vuelve a conectar sola al servidor de ahora. No espera a la sala. */
    back: (who) => connect(who),
    /** Se vuelve a conectar y espera a su sala. Deja la instantánea en who.seen. */
    async rejoin(who, where = () => true) {
      await connect(who);
      who.seen = await waitRoom(who.ws, where);
      return who.seen;
    },
    get: (who, path) => createClient(game.srv.url, { headers: { cookie: who.client.cookieHeader() } }).get(path),
    rows: () => game.srv.db.prepare('SELECT * FROM saved_rooms').all(),
    count: (table) => game.srv.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n,
  };

  async function connect(who) {
    who.ws = await openWs(game.srv.wsUrl, { ...(who.guest ? { guest: who.guest } : { client: who.client }), query: { ...formatsQuery(who.formats), ...(who.sounds === undefined ? {} : { sounds: who.sounds }) } });
    const hello = await who.ws.waitFor('hello');
    if (who.guest) who.guest = hello.guest.token;
    return who;
  }

  await game.boot();
  return game;
}

/** Sala de clase o privada con esta gente dentro, en espera. Devuelve el código. */
export async function openRoom(game, mode, leader, others = [], config = {}) {
  leader.ws.drain();
  leader.ws.send({ t: 'room_create', mode, config: { questionCount: 5, seconds: 10, ...config } });
  const { code } = (await waitRoom(leader.ws, (room) => room.phase === 'lobby')).room;
  for (const who of others) {
    who.ws.send({ t: 'room_join', code });
    await waitRoom(who.ws, (room) => room.code === code);
  }
  return code;
}

/** Empareja a estos jugadores en una batalla rápida. Devuelve el código. */
export async function quickBattle(players) {
  for (const who of players) who.ws.send({ t: 'queue_join' });
  const [first] = await Promise.all(players.map((who) => waitRoom(who.ws, (room) => room.mode === 'quick')));
  return first.room.code;
}

/** Lo que hay que ver igual antes y después de reiniciar. Las horas y quién está conectado cambian; lo demás no. */
export function essence({ room }) {
  const { round } = room;
  return {
    code: room.code, mode: room.mode, phase: room.phase, config: room.config, packs: room.packs, locked: room.locked, hostId: room.hostId,
    players: room.players.map(({ connected, ...player }) => player), teams: room.teams, results: room.results,
    round: round && { index: round.index, total: round.total, question: round.question, answeredCount: round.answeredCount, durationMs: round.durationMs, reveal: round.reveal },
  };
}

/** Contesta todo lo que quede hasta el final. `plan(index, i)`: true acierta, false falla, null no contesta. */
export async function finishMatch(players, plan = () => true) {
  return Promise.all(players.map(async (who, i) => {
    const done = new Set();
    who.ws.drain();
    who.ws.send({ t: 'room_resume' }); // por si la de ahora ya se había leído
    for (;;) {
      const snapshot = await waitRoom(who.ws, (room, you) => room.phase === 'finished'
        || (room.phase === 'question' && !room.paused && !done.has(room.round.index) && you.role === 'player' && !you.answered));
      if (snapshot.room.phase === 'finished') return snapshot;
      done.add(snapshot.room.round.index);
      const choice = plan(snapshot.room.round.index, i);
      if (choice !== null) answer(who.ws, snapshot, choice);
    }
  }));
}

/** El aviso con el que se apaga el juego: lo último que recibe cada uno, y nadie sale de su sala. */
export async function assertNotice(who, expected) {
  const { code } = await who.ws.closed;
  assert.equal(code, 1001);
  const { t, now, ...notice } = who.ws.messages.at(-1);
  assert.equal(t, 'server_restarting');
  assert.ok(Number.isInteger(now));
  assert.deepEqual(notice, expected);
  assert.ok(!who.ws.messages.some((msg) => ['room_closed', 'room_left'].includes(msg.t)));
}
