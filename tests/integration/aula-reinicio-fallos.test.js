// Las clases no se cortan al actualizar (docs/AULA.md §4), lo que puede torcerse: apagar dos veces, un arranque que falla, lo
// que ha cambiado entre tanto, lo que no se puede recuperar, la privacidad de lo guardado y la vuelta a la versión anterior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer as createTcpServer } from 'node:net';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { createServer } from '../../server/index.js';
import { makeCleanCopy } from '../../server/lib/dbCopy.js';
import { MAX_AGE_MS, SAVE_VERSION } from '../../server/realtime/lib/restart.js';
import { openWs } from '../helpers.js';
import { answer, waitError, waitPhase, waitRoom } from '../rt-kit.js';
import { assertNotice, finishMatch, openRoom, quickBattle, restartable, sleep } from '../restart-kit.js';

const ROOT = join(import.meta.dirname, '../..');

/** Una clase con una pregunta corregida (Nora y Lucía aciertan) y la segunda abierta. */
async function classMidGame(game, config = {}) {
  const teacher = await game.player({ teacher: true });
  const nora = await game.player();
  const code = await openRoom(game, 'class', teacher, [nora], config);
  const lucia = await game.guest(code, 'Lucía Invitada');
  teacher.ws.send({ t: 'room_start' });
  const q0 = await waitPhase(nora.ws, 'question', 0);
  answer(nora.ws, q0, true);
  answer(lucia.ws, q0, true);
  await waitPhase(nora.ws, 'question', 1);
  return { teacher, nora, lucia, code };
}

/** Toca la base con el juego apagado. */
function offline(game, change) {
  const db = new Database(join(game.dataDir, 'trivigalaxia.db'));
  try { return change(db); } finally { db.close(); }
}
const setState = (db, change) => {
  const { id, state } = db.prepare("SELECT id, state FROM saved_rooms WHERE kind = 'room'").get();
  db.prepare('UPDATE saved_rooms SET state = ? WHERE id = ?').run(JSON.stringify(change(JSON.parse(state))), id);
};

test('apagar otra vez antes de que vuelva nadie conserva la hora del primer apagado; si ha vuelto alguien, no', async (t) => {
  const game = await restartable(t);
  const { teacher, lucia, code } = await classMidGame(game);
  await game.stop();
  const first = offline(game, (db) => db.prepare('SELECT kind, version, saved_at AS savedAt FROM saved_rooms').all());
  assert.deepEqual(first.map((row) => [row.kind, row.version]), [['room', SAVE_VERSION]]);
  for (let i = 0; i < 2; i++) {
    await sleep(20);
    await game.boot();
    await game.stop();
    assert.deepEqual(offline(game, (db) => db.prepare('SELECT kind, version, saved_at AS savedAt FROM saved_rooms').all()), first);
  }
  await game.boot();
  await game.rejoin(lucia);
  await game.stop();
  await assertNotice(lucia, { code, queue: false });
  const [last] = offline(game, (db) => db.prepare('SELECT saved_at AS savedAt FROM saved_rooms').all());
  assert.ok(last.savedAt > first[0].savedAt);
  await game.boot();
  await game.rejoin(teacher);
  assert.equal((await game.rejoin(lucia)).room.restart.back, 1);
  teacher.ws.send({ t: 'host_resume' });
  await finishMatch([lucia]);
  assert.deepEqual([game.count('online_matches'), game.count('class_reports')], [1, 1]);
});

test('un arranque que falla no pierde ni repite las salas: ni antes de escuchar ni con el puerto ocupado', async (t) => {
  const game = await restartable(t);
  const { teacher, code } = await classMidGame(game);
  const { config } = game.srv;
  await game.stop();
  const saved = () => offline(game, (db) => db.prepare('SELECT saved_at AS savedAt, state FROM saved_rooms').all());
  const before = saved();

  const early = await createServer({ ...config }); // se monta y se cierra sin llegar a escuchar
  await early.close();
  assert.deepEqual(saved(), before);

  const busy = createTcpServer().listen(0, '127.0.0.1');
  await once(busy, 'listening');
  const late = await createServer({ ...config });
  await assert.rejects(late.listen(busy.address().port), { code: 'EADDRINUSE' });
  assert.equal(late.services.online.stats().rooms, 1);
  await Promise.all([late.close(), late.close()]);
  busy.close();
  assert.deepEqual(saved().map((row) => row.savedAt), before.map((row) => row.savedAt));

  await game.boot();
  assert.equal((await game.rejoin(teacher)).room.code, code);
  assert.equal(game.count('class_reports'), 0);
});

test('mientras se apaga nadie entra ni se queda sin respuesta: lo que llegue tarde recibe «se está actualizando»', async (t) => {
  const game = await restartable(t);
  const { nora, lucia, code } = await classMidGame(game);
  const { gateway } = game.srv.ctx;
  const { close } = gateway;
  gateway.close = async () => { await sleep(100); return close(); }; // el corte llega enseguida: así da tiempo a mandar algo
  const stopping = game.stop();
  await nora.ws.waitFor('server_restarting');
  nora.ws.send({ t: 'session_get' });
  assert.equal((await waitError(nora.ws, 'server_restarting')).message, 'El juego se está actualizando. Volvemos enseguida.');
  await assert.rejects(openWs(game.srv.wsUrl, { guest: true }));
  await stopping;
  assert.equal((await lucia.ws.closed).code, 1001);
  assert.ok(!nora.ws.messages.some((msg) => msg.t === 'session' && msg.room === null));
  await game.boot();
  assert.equal((await game.rejoin(nora)).room.code, code);
});

test('lo que no se puede recuperar termina: guardado hace mucho, de otra versión o estropeado; la clase conserva informe y premios', async (t) => {
  const cases = {
    'hace más de 15 minutos': (db) => db.prepare('UPDATE saved_rooms SET saved_at = saved_at - ?').run(MAX_AGE_MS + 1000),
    'de otra versión': (db) => db.prepare('UPDATE saved_rooms SET version = ?').run(SAVE_VERSION + 1),
    'sin la pregunta que estaba abierta': (db) => setState(db, (room) => ({ ...room, match: { ...room.match, round: null } })),
    'con una pregunta futura que no se puede jugar': (db) => setState(db, (room) => ({ ...room, match: { ...room.match, questions: room.match.questions.map((q, i) => (i === 3 ? { ...q, d: -5 } : q)) } })),
    'estropeada por dentro': (db) => setState(db, (room) => ({ ...room, players: null })),
    'que no es un JSON': (db) => db.prepare("UPDATE saved_rooms SET state = '{'").run(),
  };
  for (const [name, spoil] of Object.entries(cases)) {
    const game = await restartable(t);
    const { teacher, nora, lucia, code } = await classMidGame(game);
    const wallet = game.srv.services.users.getWallet(nora.id).coins;
    await game.stop();
    const { savedAt } = offline(game, (db) => { spoil(db); return db.prepare('SELECT saved_at AS savedAt FROM saved_rooms').get(); });
    await game.boot();
    assert.deepEqual([game.rows(), game.srv.online.stats().rooms], [[], 0], name);
    const readable = !['que no es un JSON', 'estropeada por dentro'].includes(name);
    assert.deepEqual([game.count('class_reports'), game.count('online_matches')], readable ? [1, 1] : [0, 0], name);
    if (readable) {
      assert.ok(game.srv.services.users.getWallet(nora.id).coins > wallet, name);
      const { finishedAt } = game.srv.db.prepare('SELECT finished_at AS finishedAt FROM online_matches').get();
      assert.equal(finishedAt, savedAt, 'terminó cuando se apagó, no ahora');
      for (const who of [teacher, lucia]) {
        await game.back(who);
        const told = await who.ws.waitFor('room_closed');
        assert.deepEqual([told.code, told.reason], [code, 'server_closing']);
      }
    }
    await game.restart(); // y no vuelve a contar en el siguiente arranque
    assert.equal(game.count('class_reports'), readable ? 1 : 0);
  }
});

test('una sala estropeada no arrastra a las demás', async (t) => {
  const game = await restartable(t);
  const { teacher, code } = await classMidGame(game);
  const [ana, beto] = [await game.player(), await game.player()];
  await openRoom(game, 'private', ana, [beto]);
  await game.stop();
  offline(game, (db) => db.prepare("UPDATE saved_rooms SET state = 'null' WHERE state LIKE '%\"mode\":\"private\"%'").run());
  await game.boot();
  assert.equal(game.srv.online.stats().rooms, 1);
  assert.equal((await game.rejoin(teacher)).room.code, code);
});

test('entre tanto: alumno con la cuenta borrada, otro sin permiso para jugar online y un profe que ya no lo es', async (t) => {
  const game = await restartable(t);
  const teacher = await game.player({ teacher: true });
  const [nora, beto, carla] = [await game.player({ username: 'NoraBorrada' }), await game.player(), await game.player()];
  const code = await openRoom(game, 'class', teacher, [nora, beto, carla]);
  teacher.ws.send({ t: 'room_start' });
  const q0 = await waitPhase(nora.ws, 'question', 0);
  for (const who of [nora, beto, carla]) answer(who.ws, q0, true);
  await waitPhase(nora.ws, 'question', 1);
  await game.stop();
  offline(game, (db) => {
    db.pragma('foreign_keys = ON');
    db.prepare('DELETE FROM users WHERE id = ?').run(nora.id);
    db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(beto.id);
    db.prepare('UPDATE users SET is_teacher = 0 WHERE id = ?').run(teacher.id);
  });
  await game.boot();
  const seen = await game.rejoin(teacher);
  assert.deepEqual(seen.room.players.map((p) => [p.name, p.left]), [['Jugador eliminado', true], [beto.username, true], [carla.username, false]]);
  assert.deepEqual([seen.room.restart.expected, seen.room.restart.back], [1, 0], 'a los que ya no están no se les espera');
  await game.back(beto);
  beto.ws.send({ t: 'session_get' });
  assert.equal((await beto.ws.waitFor('session')).room, null);
  await game.rejoin(carla);
  teacher.ws.send({ t: 'host_resume' }); // lo empezado se termina, como si se lo hubieran quitado con el juego encendido
  const [final] = await finishMatch([carla]);
  assert.equal(final.room.results.questionsPlayed, 5);
  const ranking = JSON.stringify(final.room.results.ranking);
  assert.ok(!ranking.includes('NoraBorrada'));
  assert.equal(game.count('class_reports'), 1);
  teacher.ws.send({ t: 'room_again' });
  await waitError(teacher.ws, 'teacher_required');
  assert.equal(game.srv.online.rooms.get(code).phase, 'finished');
});

test('entre tanto: cuenta del profe borrada, a mitad de partida y en espera', async (t) => {
  const game = await restartable(t);
  const { teacher, nora } = await classMidGame(game);
  const other = await game.player({ teacher: true });
  const lobby = await openRoom(game, 'class', other);
  const lucia = await game.guest(lobby, 'Lucía');
  await game.stop();
  offline(game, (db) => {
    db.pragma('foreign_keys = ON');
    for (const who of [teacher, other]) db.prepare('DELETE FROM users WHERE id = ?').run(who.id);
  });
  await game.boot();
  assert.deepEqual([game.count('class_reports'), game.count('online_matches')], [0, 1]);
  assert.equal((await game.rejoin(nora)).room.phase, 'finished', 'los alumnos ven el final con sus premios');
  assert.ok(nora.seen.you.outcome.rewards.coins > 0);
  await game.back(lucia);
  assert.deepEqual((({ code, reason }) => [code, reason])(await lucia.ws.waitFor('room_closed')), [lobby, 'host_left']);
});

test('entre tanto: planeta y dificultad apagados, paquete propio borrado y salas privadas apagadas', async (t) => {
  const game = await restartable(t);
  const teacher = await game.player({ teacher: true });
  const [ana, beto] = [await game.player(), await game.player()];
  const code = await openRoom(game, 'class', teacher, [], { packIds: ['alfa', 'beta'] });
  const closed = await openRoom(game, 'private', ana, [beto]);
  await game.stop();
  await game.boot({ beforeListen: (srv) => {
    srv.services.control.isPackOn = (id) => id !== 'beta';
    srv.services.control.isModeOn = (mode) => mode !== 'private';
  } });
  assert.deepEqual((await game.rejoin(teacher)).room.config.packIds, ['alfa']);
  assert.ok(game.srv.online.rooms.has(code) && !game.srv.online.rooms.has(closed));
  await game.back(ana);
  assert.equal((await ana.ws.waitFor('room_closed')).reason, 'mode_off');

  // En juego, las preguntas van enteras: da igual lo que haya pasado con el planeta.
  await game.guest(code, 'Lucía');
  teacher.ws.send({ t: 'room_start' });
  await waitPhase(teacher.ws, 'question', 0);
  const asked = game.srv.online.rooms.get(code).match.questions.map((q) => q.q);
  await game.restart({ packs: [{ id: 'gamma' }, { id: 'delta' }] });
  await game.rejoin(teacher);
  assert.deepEqual(game.srv.online.rooms.get(code).match.questions.map((q) => q.q), asked);
  teacher.ws.send({ t: 'host_resume' });
  await waitRoom(teacher.ws, (room) => !room.paused);
});

test('privacidad: ni la copia descargable, ni la de la herramienta, ni restaurar, ni los restos del archivo llevan las salas', async (t) => {
  const game = await restartable(t);
  const { teacher } = await classMidGame(game);
  const { config } = game.srv;
  await game.stop();
  const db = join(game.dataDir, 'trivigalaxia.db');
  const names = (file) => readFileSync(file).includes('Lucía Invitada');
  assert.ok(names(db), 'con el juego apagado, ahí están');

  const run = async (tool, ...args) => {
    const child = spawn(process.execPath, [join(ROOT, 'tools', tool), ...args], { env: { ...process.env, DATA_DIR: game.dataDir }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (data) => { out += data; });
    const [code] = await once(child, 'exit');
    assert.equal(code, 0, out);
  };
  const raw = join(game.root, 'a-mano.db');
  copyFileSync(db, raw); // alguien copió el archivo con el juego apagado
  await run('backup-db.mjs');
  const backups = readdirSync(join(game.dataDir, 'backups')).filter((name) => name.endsWith('.db')).map((name) => join(game.dataDir, 'backups', name));
  assert.equal(backups.length, 1);
  assert.equal(names(backups[0]), false);
  assert.ok(names(db), 'hacer la copia no toca las salas guardadas');

  const clean = join(game.root, 'limpia.db');
  makeCleanCopy({ source: raw, target: clean, dir: game.root });
  assert.equal(names(clean), false);

  // Restaurar la copia hecha a mano: ni vuelven sus salas ni las que había en la base que se aparta.
  await run('restore-db.mjs', raw);
  await game.boot();
  assert.deepEqual([game.rows(), game.srv.online.stats().rooms], [[], 0]);
  await game.back(teacher).catch(() => null);
  await game.stop();
  for (const name of readdirSync(game.dataDir).filter((file) => file.includes('.db'))) assert.equal(names(join(game.dataDir, name)), false, name);

  // Lo mismo dejando el archivo a mano como restaurar.db.
  copyFileSync(raw, join(game.dataDir, 'restaurar.db'));
  const srv = await createServer({ ...config });
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM saved_rooms').get().n, 0);
  await srv.close();
  assert.equal(existsSync(join(game.dataDir, 'restaurar.db')), false);
  assert.equal(names(db), false);
});

test('al recuperar, los nombres se borran del archivo de la base y no viajan en la copia que se descarga', async (t) => {
  const game = await restartable(t);
  const { lucia } = await classMidGame(game);
  await game.restart();
  await game.rejoin(lucia);
  const copy = join(game.root, 'copia.db');
  makeCleanCopy({ source: join(game.dataDir, 'trivigalaxia.db'), target: copy, dir: game.root });
  for (const file of [copy, join(game.dataDir, 'trivigalaxia.db'), join(game.dataDir, 'trivigalaxia.db-wal')]) {
    assert.equal(existsSync(file) && readFileSync(file).includes('Lucía Invitada'), false, file);
  }
});

test('la foto de una pregunta en juego no se borra en la limpieza del arranque', async (t) => {
  const game = await restartable(t);
  const { teacher, code } = await classMidGame(game);
  const [used, unused] = ['a'.repeat(32), 'b'.repeat(32)];
  for (const id of [used, unused]) {
    game.srv.db.prepare("INSERT INTO custom_images (id, user_id, type, w, h, bytes, created_at, data) VALUES (?, ?, 'image/webp', 8, 8, 4, 0, x'00')").run(id, teacher.id);
  }
  // La pregunta que viene lleva foto, y mientras tanto el profe la ha quitado de su paquete.
  const { questions } = game.srv.online.rooms.get(code).match;
  questions[2] = { ...questions[2], img: `foto:${used}`, alt: 'Un dibujo' };
  await game.restart();
  assert.deepEqual(game.srv.db.prepare('SELECT id FROM custom_images').pluck().all(), [used]);
  await game.rejoin(teacher);
  teacher.ws.send({ t: 'host_resume' });
  assert.equal((await waitPhase(teacher.ws, 'question', 2)).room.round.question.image.src, `/img/foto/${used}`);
});

test('el juego de verdad (node server): dos SIGTERM seguidos guardan una vez, y con el puerto ocupado las salas siguen ahí', async (t) => {
  const game = await restartable(t);
  const { teacher, lucia, code } = await classMidGame(game);
  const { config } = game.srv;
  await game.stop();
  const children = [];
  t.after(() => children.forEach((child) => child.exitCode ?? child.kill('SIGKILL')));
  /** Arranca un proceso; `exit` es { code, out } cuando termina. */
  const start = (port) => {
    const child = spawn(process.execPath, ['server/index.js'], {
      cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: game.dataDir, CONTENT_DIR: config.CONTENT_DIR, ONLINE_TIME_SCALE: '0.1' },
    });
    children.push(child);
    let out = '';
    const ready = new Promise((resolve, reject) => {
      for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (data) => {
        out += data;
        if (out.includes('escuchando en')) resolve();
      });
      child.once('exit', () => reject(new Error(out)));
    });
    ready.catch(() => {});
    return { child, ready, exit: once(child, 'exit').then(([exitCode]) => ({ code: exitCode, out })) };
  };
  const busy = createTcpServer().listen(0, '127.0.0.1');
  await once(busy, 'listening');
  const { port } = busy.address();
  const failed = await start(port).exit;
  assert.equal(failed.code, 1, failed.out);
  assert.equal(offline(game, (db) => db.prepare('SELECT COUNT(*) AS n FROM saved_rooms').get().n), 1);
  busy.close();
  await once(busy, 'close');

  const real = start(port);
  await real.ready;
  const at = game.srv;
  game.srv = { ...at, url: `http://127.0.0.1:${port}`, wsUrl: `ws://127.0.0.1:${port}/ws` };
  await game.rejoin(teacher);
  assert.equal((await game.rejoin(lucia)).room.code, code);
  const startedAt = Date.now();
  real.child.kill('SIGTERM');
  await sleep(30);
  real.child.kill('SIGTERM');
  const { code: exitCode, out } = await real.exit;
  assert.equal(exitCode, 0, out);
  assert.ok(Date.now() - startedAt < 5000);
  await assertNotice(lucia, { code, queue: false });
  assert.equal(offline(game, (db) => db.prepare('SELECT COUNT(*) AS n FROM saved_rooms').get().n), 1);
  await game.boot();
  assert.equal((await game.rejoin(teacher)).room.restart.expected, 2);
});

test('si no se puede guardar una sala (o ninguna), se cierra como siempre: informe, premios y aviso', async (t) => {
  for (const broken of ['una', 'todas']) {
    const game = await restartable(t);
    const { teacher, nora, code } = await classMidGame(game);
    const [ana, beto] = [await game.player(), await game.player()];
    const other = await quickBattle([ana, beto]);
    if (broken === 'una') game.srv.online.rooms.get(code).novedad = new Map(); // algo que nadie enseñó a guardar
    else game.srv.db.exec("CREATE TEMP TRIGGER no_cabe BEFORE INSERT ON saved_rooms BEGIN SELECT RAISE(ABORT, 'disco lleno'); END");
    await game.stop();
    await nora.ws.closed;
    assert.deepEqual(nora.ws.messages.slice(-2).map((msg) => [msg.t, msg.code, msg.reason]), [['room_closed', code, 'server_closing'], ['server_restarting', null, undefined]]);
    await game.boot();
    assert.deepEqual([...game.srv.online.rooms.keys()], broken === 'una' ? [other] : []);
    assert.equal(game.count('class_reports'), 1);
    await game.back(teacher);
  }
});
