// Lo que no se puede hacer en una batalla en línea aunque se mande a mano, y lo que pasa cuando alguien se va (docs/ROYALE-EN-LINEA.md §8 y §9): con la web entera y los mensajes escritos uno a uno.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { join } from 'node:path';
import { en, partes } from '../../shared/royale/arbol.js';
import { uidDe } from '../../shared/royale/linea.js';
import { SERVIDOR } from '../../server/realtime/royale-lib/almacen.js';
import { newClass } from '../deberes-kit.js';
import { MAZOS, conPartida, encargosDe } from '../royale-premios-kit.js';
import { arbol, conecta, hasta, servidorEnLinea } from '../royale-linea-kit.js';

const LARGA = { timeout: 90_000 }, HORA = { '.sv': 'timestamp' };

/** Alguien que habla con el servidor a mano. `di(clase, ruta, …)` → el error, o null. */
async function aMano(srv, cuenta) {
  const ws = await srv.connectWs({ client: cuenta.client, query: { canal: 'royale' } }); let n = 0;
  ws.send({ t: 'ry_hola' }); const { uid, codigo, apodo } = await ws.waitFor('ry_hola');
  const pide = async (clase, ...resto) => { const id = ++n; ws.send({ t: 'ry', m: [[clase, id, ...resto]] }); return (await ws.waitFor('ry', { where: (x) => x.m.some((r) => r[0] === 'r' && r[1] === id) })).m.find((r) => r[1] === id); };
  return { ws, uid, codigo, apodo, cuenta, lee: async (ruta) => (await pide('g', ruta))[3] ?? null, di: async (...orden) => (await pide(...orden))[2] };
}
const meta = (a, b, mas = {}) => ({ mode: 'classic', host: a.uid, guest: b.uid, seed: 7, level: 9, status: 'setup', startAt: 0, protocol: 1, v: 'x', ...mas });
/** Dos de la misma clase, a mano, con a de anfitrión, y su sala. `empieza`: ya en marcha. */
async function enSala(t, { empieza = true, people = 2 } = {}) {
  const srv = await servidorEnLinea(t), { group, students, teacher } = await newClass(srv, { people });
  for (const x of students) conPartida(srv, x);
  const [a, b, ...mas] = (await Promise.all(students.map((x) => aMano(srv, x)))).sort((x, y) => (x.uid < y.uid ? -1 : 1)), sala = `rooms/${a.codigo}/s1`;
  const hoy = () => srv.ctx.now(), s = { srv, group, teacher, a, b, mas, sala, hoy, arbitro: srv.services.royaleLinea.aulas.get(group.id).arbitro, hay: (ruta) => en(arbol(srv, group.id), partes(`${sala}/${ruta}`)) };
  assert.equal(await a.di('s', sala, { createdAt: HORA, meta: meta(a, b) }), null);
  for (const [i, x] of [a, b].entries()) assert.equal(await x.di('s', `${sala}/players/${x.uid}`, { side: i, nick: x.apodo, ready: true, deck: MAZOS[i] }), null);
  if (empieza) assert.equal(await a.di('u', `${sala}/meta`, { status: 'playing', startAt: hoy() + 1000 }), null);
  return s;
}
const NO = 'permission_denied';

test('una orden con miles de sitios no para la web: se rechaza, y cada sitio cuenta', LARGA, async (t) => {
  const srv = await servidorEnLinea(t, { rateLimits: true }), { students: [ana, leo] } = await newClass(srv, { people: 2 }), a = await aMano(srv, ana), b = await aMano(srv, leo);
  const muchas = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, 1])), antes = performance.now();
  assert.equal(await a.di('u', 'clanMeta/x', muchas(900)), 'invalid'); assert.ok(performance.now() - antes < 300);
  assert.equal(await b.lee('serverCfg/chat'), 'quick');
  for (let i = 0; i < 2; i++) a.ws.send({ t: 'ry', m: [['u', 90 + i, 'clanMeta/x', muchas(900)]] });
  assert.equal((await a.ws.closed).code, 1008, 'y quien insiste, fuera');
});

test('una sala nueva empieza vacía, por el principio y a su hora', LARGA, async (t) => {
  const { srv, group, a, b, sala, hoy } = await enSala(t, { empieza: false }), nueva = `rooms/${a.codigo}/s2`, duo = `duoRooms/${a.codigo}/d1`;
  const rendido = { createdAt: HORA, meta: meta(a, b), cmds: { [b.uid]: { '000000': { t: 1, k: 's' } } }, ack: { [b.uid]: { t: 9, n: 1, at: 1 } } };
  assert.equal(await a.di('s', nueva, rendido), NO, 'con la rendición del otro ya escrita');
  assert.equal(await a.di('s', nueva, { createdAt: HORA, meta: meta(a, b, { status: 'playing', startAt: hoy() }) }), NO);
  assert.equal(await a.di('s', nueva, { createdAt: hoy() - 3 * 3_600_000, meta: meta(a, b) }), NO, 'una sala vieja se podría borrar en plena batalla');
  const cuatro = { p0: a.uid, p1: 'u901', p2: b.uid, p3: 'u902', seed: 1, level: 9, k: 1, status: 'setup', startAt: 0, protocol: 1, v: 'x' };
  srv.services.royaleLinea.aulas.get(group.id).almacen.escribe(SERVIDOR, [[`duoTeams/${a.codigo}/${a.uid}`, { uid: a.uid, mate: 'u901', match: { room: 'd1', guest: b.uid, gm: 'u902' } }], [`duoTeams/${a.codigo}/${b.uid}`, { uid: b.uid, mate: 'u902', match: { room: 'd1', guest: b.uid } }], [`duoMates/${a.codigo}/u901`, { cap: a.uid }], [`duoMates/${a.codigo}/u902`, { cap: b.uid }]]);
  const deCuatro = (mas) => srv.services.royaleLinea.aulas.get(group.id).almacen.escribe({ uid: a.uid }, [[duo, { createdAt: HORA, meta: cuatro, ...mas }]]).por;
  assert.match(deCuatro({ cmds: rendido.cmds }), /empieza vacía/); assert.equal(deCuatro(), undefined);
  for (const startAt of [1, hoy() - 60_000, hoy() + 3_600_000]) assert.equal(await a.di('u', `${sala}/meta`, { status: 'playing', startAt }), NO, `empezar en ${startAt}`);
  assert.equal(await b.di('s', `${sala}/ack/${b.uid}`, { t: 5, n: 0, at: HORA }), NO, 'aún no ha empezado');
});

test('nadie gana al instante diciendo que el otro se ha ido', LARGA, async (t) => {
  const { srv, a, b, sala, arbitro, hay } = await enSala(t), dice = { by: a.uid, loser: b.uid, at: HORA };
  assert.equal(await a.di('s', `${sala}/forfeit`, dice), NO); assert.equal(hay('forfeit'), null);
  srv.advanceTime(16_000); assert.equal(await a.di('s', `${sala}/forfeit`, dice), null, 'si de verdad no ha dado señales, sí');
  await hasta(() => arbitro.batalla(sala).fin, 'el final'); assert.equal(encargosDe(srv, a.cuenta)[0].que.resultado, 'win');
});

test('quien va perdiendo no puede dejar la batalla sin acabar', LARGA, async (t) => {
  const { srv, a, b, sala, arbitro, hay } = await enSala(t), orden = (n) => `${sala}/cmds/${a.uid}/${String(n).padStart(6, '0')}`, sigo = (x, tick, n = 0) => x.di('s', `${sala}/ack/${x.uid}`, { t: tick, n, at: HORA });
  assert.equal(await sigo(a, 30, 999), NO, 'dice que ha mandado órdenes que no están'); assert.equal(await sigo(a, 30.5), NO);
  assert.equal(await a.di('s', orden(0), { t: 40.5, k: 'd' }), NO, 'un momento que no es entero'); assert.equal(await a.di('s', orden(3), { t: 40, k: 'd' }), NO, 'se salta tres');
  assert.equal(await a.di('s', `${sala}/meta/status`, 'setup'), NO); assert.equal(await a.di('s', `${sala}/meta/status`, 'ended'), NO); assert.equal(await a.di('s', `${sala}/meta/startAt`, srv.ctx.now() + 9000), NO);
  assert.equal(await a.di('s', orden(0), { t: 40, k: 'b', p: { a: 1 } }), null); assert.equal(await a.di('s', `${sala}/cmds/${a.uid}`, null), NO, 'lo jugado no se borra');
  // Sigue ahí, pero no deja avanzar; el otro, sí
  await sigo(a, 30, 1); await sigo(b, 90);
  await hasta(() => arbitro.batalla(sala).motor?.state.tick === 30, 'que llegue hasta donde deja');
  for (let i = 0; i < 5; i++) { srv.advanceTime(10_000); await sigo(a, 30, 1); await sigo(b, 90); }
  await hasta(() => arbitro.batalla(sala).fin, 'que alguien pierda'); assert.equal(hay('forfeit/loser'), a.uid);
  assert.deepEqual([a, b].map((x) => encargosDe(srv, x.cuenta)[0].que.resultado), ['lose', 'win']);
});

test('una batalla a la vez cada uno, y las acabadas no ocupan sitio', LARGA, async (t) => {
  const { srv, a, b, mas: [c], sala, arbitro } = await enSala(t, { people: 3 }), linea = srv.services.royaleLinea, otra = `rooms/${a.codigo}/s9`, [x, y] = [a, c].sort((p, q) => (p.uid < q.uid ? -1 : 1));
  assert.equal(linea.batallas(), 1);
  await x.di('s', otra, { createdAt: HORA, meta: meta(x, y) }); for (const [i, p] of [x, y].entries()) await p.di('s', `${otra}/players/${p.uid}`, { side: i, nick: p.apodo, ready: true, deck: MAZOS[i] });
  assert.equal(await x.di('u', `${otra}/meta`, { status: 'playing', startAt: srv.ctx.now() }), null);
  await hasta(() => arbitro.batalla(sala).fin, 'que pierda la que ha dejado'); assert.equal(linea.batallas(), 1); assert.equal(arbitro.size(), 2);
  assert.equal(encargosDe(srv, b.cuenta)[0].que.resultado, 'win'); assert.equal(encargosDe(srv, a.cuenta)[0].que.resultado, 'lose');
});

test('copas de mentira y retos sin parar', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), [a, b] = await Promise.all(students.map((x) => aMano(srv, x)));
  conPartida(srv, a.cuenta, (save) => { save.trophies = 120; });
  await a.di('s', `players/${a.uid}`, { nick: a.apodo, code: a.codigo, tr: 99_999, at: HORA }); assert.equal(en(arbol(srv, group.id), ['players', a.uid, 'tr']), 120);
  await a.di('s', `players/${a.uid}/tr`, 50_000); assert.equal(en(arbol(srv, group.id), ['players', a.uid, 'tr']), 120);
  const reta = (uid) => a.di('s', `challenges/${a.codigo}/${uid}/${a.uid}`, { nick: a.apodo, mode: 'classic', state: 'pending', at: HORA, v: 'x' });
  assert.equal(await reta('u999999'), NO, 'a quien no es de la clase');
  let van = 0; for (let i = 0; i < 12; i++) { if (await reta(b.uid) === null) van++; await a.di('s', `challenges/${a.codigo}/${b.uid}/${a.uid}`, null); }
  assert.equal(van, 6); srv.advanceTime(21_000); assert.equal(await reta(b.uid), null, 'un rato después, otra vez');
});

test('quien cierra de golpe sale de la cola en el momento, y su sala a medias se cierra', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 3 }), [ana, leo] = await Promise.all(students.slice(0, 2).map((x) => conecta(srv, x)));
  const cola = () => Object.keys(en(arbol(srv, group.id), ['queue', ana.saludo.codigo, 'classic']) ?? {});
  ana.sesion.findMatch('classic').catch(() => {}); await hasta(() => cola().includes(ana.uid), 'que busque');
  ana.base.quiere = false; ana.corta(); await hasta(() => !cola().includes(ana.uid), 'que salga de la cola', 2000);
  // Otros dos se encuentran y uno se va antes de empezar
  const nora = await conecta(srv, students[2]), [uno, dos] = await Promise.all([leo, nora].map(async (x) => ({ x, encuentro: await x.sesion.findMatch('classic') })));
  const salas = await Promise.all([uno, dos].map(({ x, encuentro }) => x.sesion.prepareRoom(encuentro, 'classic')));
  nora.base.quiere = false; nora.corta();
  const antes = Date.now(), sale = leo.sesion.publishMe(salas[0], { nick: leo.saludo.apodo, ready: true, deck: MAZOS[0] }).then(() => leo.sesion.startMatch(salas[0])).then(() => 'empieza', (error) => error.code);
  await hasta(() => !srv.services.royaleLinea.aulas.get(group.id).gente.has(nora.uid), 'que se note'); srv.advanceTime(9000);
  assert.equal(await sale, 'not-ready'); assert.ok(Date.now() - antes < 8000, 'y no a los 45 segundos');
});

test('quien se borró con la web en la versión de antes no vuelve a salir; y una copia no lleva batallas en marcha', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students: [ana, leo] } = await newClass(srv, { people: 2 }), linea = srv.services.royaleLinea, a = await aMano(srv, ana);
  await a.di('s', `players/${a.uid}`, { nick: a.apodo, code: a.codigo, tr: 0, at: HORA }); linea.aulas.get(group.id).guarda.vacia();
  const pon = srv.db.prepare('INSERT INTO royale_nodos (group_id, ruta, json, updated_at) VALUES (?, ?, ?, 1)'), fila = (ruta) => srv.db.prepare('SELECT json FROM royale_nodos WHERE ruta = ?').pluck().get(ruta);
  a.ws.close(); await hasta(() => linea.aulas.get(group.id).gente.size === 0, 'que se vaya'); srv.advanceTime(5 * 60_000); linea.limpia(); assert.equal(linea.estado().aulas, 0);
  const yo = uidDe(leo.id), miembro = (nick, r, jt) => ({ nick, r, tr: 0, jt, at: jt, dw: 0, wk: 1, dn: 0, dd: 1 });
  pon.run(group.id, 'clanMeta/c1', JSON.stringify({ name: 'Los Cometas', badge: 'b', type: 'open', minTr: 0, leader: 'u777777', by: 'u777777', createdAt: 1 }));
  pon.run(group.id, 'clanMembers/c1', JSON.stringify({ u777777: miembro('Zoe', 4, 1), [yo]: miembro('Leo', 1, 2) })); pon.run(group.id, 'playerClan/u777777', '"c1"'); pon.run(group.id, `playerClan/${yo}`, '"c1"');
  pon.run(group.id, 'players/u777777', JSON.stringify({ nick: 'Zoe', code: a.codigo, tr: 0, at: 1 })); pon.run(group.id, 'clanStats/c1', JSON.stringify({ n: 2, chg: yo }));
  pon.run(group.id, 'clanChat/c1', JSON.stringify({ m1: { u: yo, n: 'Leo', k: 'sys', sc: 'join', a: 'Zoe', s: 1, at: 1 }, m2: { u: 'u777777', n: 'Zoe', k: 'q', s: 2, at: 1 } }));
  linea.recover(); assert.equal(linea.estado().aulas, 0);
  const queda = JSON.stringify(srv.db.prepare('SELECT ruta, json FROM royale_nodos').all()); assert.ok(!/u777777|Zoe/.test(queda), queda);
  assert.equal(JSON.parse(fila('clanMembers/c1'))[yo].r, 4, 'y el clan es de quien queda'); assert.ok(fila(`players/${a.uid}`), 'lo de los demás sigue');

  srv.db.prepare('INSERT INTO royale_vivo (group_id, estado, saved_at) VALUES (?, ?, 1)').run(group.id, '{"momento":{"nick":"Zoe"}}');
  const { makeCleanCopy } = await import('../../server/lib/dbCopy.js'), target = join(srv.root, 'copia.db'); makeCleanCopy({ source: srv.db.name, target, dir: srv.root });
  const copia = new Database(target, { readonly: true }); t.after(() => copia.close()); assert.equal(copia.prepare('SELECT COUNT(*) FROM royale_vivo').pluck().get(), 0);
});
