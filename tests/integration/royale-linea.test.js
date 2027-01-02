// Operation Royale en línea, con la web entera (docs/ROYALE-EN-LINEA.md): quién entra, qué no puede escribir nadie, el árbitro, el apagado en plena batalla y qué queda al borrar.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { en, partes } from '../../shared/royale/arbol.js';
import { uidDe } from '../../shared/royale/linea.js';
import { addStudent, newClass } from '../deberes-kit.js';
import { startTestServer } from '../helpers.js';
import { arbol, conecta, espera, hasta, juegan, servidorEnLinea } from '../royale-linea-kit.js';

const LARGA = { timeout: 120_000 };
const niega = (promesa, que) => assert.rejects(promesa, (error) => error.code === 'PERMISSION_DENIED' || assert.fail(`${que}: ${error.message}`), que);
const noEntra = async (srv, cuenta, motivo, opciones) => assert.rejects(conecta(srv, cuenta, { ...opciones, entra: false }), (error) => { assert.equal(error.cause?.code, `royale/${motivo}`); return true; });
const filas = (srv, groupId) => srv.db.prepare('SELECT ruta FROM royale_nodos WHERE group_id = ? ORDER BY ruta').pluck().all(groupId);
const nadie = (srv, groupId) => hasta(() => srv.services.royaleLinea.aulas.get(groupId).gente.size === 0, 'que el servidor vea que se han ido');
const pone = ({ fb }, ruta, valor) => fb.sdk.set(fb.ref(ruta), valor);

test('cerrado (ROYALE_LINEA=0): la página lo sabe, nadie entra y no se carga nada', async (t) => {
  const srv = await startTestServer({ config: { ROYALE_LINEA: false } }); t.after(() => srv.close());
  const { students: [ana] } = await newClass(srv, { people: 1 });
  assert.equal((await ana.client.get('/api/royale/save')).body.linea, false);
  await noEntra(srv, ana, 'cerrado');
  assert.deepEqual(srv.services.royaleLinea.estado(), { aulas: 0, batallas: 0, reglas: false, motor: false, relojes: 0 });
});
test('sin decir nada está abierto, y tampoco se carga nada hasta que entra alguien', async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const { students: [ana] } = await newClass(srv, { people: 1 });
  assert.equal((await ana.client.get('/api/royale/save')).body.linea, true);
  assert.deepEqual(srv.services.royaleLinea.estado(), { aulas: 0, batallas: 0, reglas: false, motor: false, relojes: 0 });
});

test('quién es cada uno lo dice su cuenta, y solo se ven los de la misma clase', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 2 }), B = await newClass(srv, { people: 1, name: '4.º A' }), [ana, leo] = A.students;
  assert.equal((await ana.client.get('/api/royale/save')).body.linea, true);
  const jAna = await conecta(srv, ana), jLeo = await conecta(srv, leo), jOtro = await conecta(srv, B.students[0]);
  assert.equal(jAna.uid, uidDe(ana.id)); assert.equal(jAna.saludo.clase.nombre, A.group.name); assert.notEqual(jAna.saludo.codigo, jOtro.saludo.codigo);
  let ve = []; jAna.sesion.watchClassmates((lista) => { ve = lista.map(({ uid }) => uid); });
  await hasta(() => ve.includes(uidDe(leo.id)), 'que se vean'); await espera(100);
  assert.ok(!ve.includes(jOtro.uid)); assert.equal(arbol(srv, A.group.id).presence[jOtro.saludo.codigo], undefined);
  await niega(pone(jOtro, `presence/${jAna.saludo.codigo}/${jOtro.uid}`, { nick: jOtro.saludo.apodo }), 'entrar en otra clase');

  const solo = await srv.registerUser(); await noEntra(srv, solo, 'sin-clase');
  await addStudent(srv, B, null, leo); await noEntra(srv, leo, 'elige');
  assert.equal((await conecta(srv, leo, { clase: B.group.id })).saludo.clase.id, B.group.id);
  srv.services.users.setOnlinePermission(solo.id, 'off'); await noEntra(srv, solo, 'permiso');
  const invitado = await srv.connectWs({ guest: true, query: { canal: 'royale' } }).catch((error) => error); assert.ok(invitado instanceof Error, 'un invitado no entra');
  // Estar en el juego no es estar en la web: ni presencia, ni avisos de la página
  assert.equal(srv.ctx.gateway.connectionsOfUser(ana.id).length, 0); assert.equal(srv.ctx.gateway.connections().length, 0);
});

test('lo que no escribe nadie más que el servidor', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students: [ana, leo], teacher } = await newClass(srv, { people: 2 }), jAna = await conecta(srv, ana), { codigo } = jAna.saludo, yo = jAna.uid;
  await pone(jAna, `presence/${codigo}/${yo}/status`, 'lobby');
  await niega(pone(jAna, `presence/${codigo}/${yo}/nick`, 'El Jefe'), 'un nombre que no es de nadie');
  const deLeo = srv.services.royaleLinea.aulas.get(group.id).apodos().get(uidDe(leo.id));
  await niega(pone(jAna, `presence/${codigo}/${yo}/nick`, deLeo), 'el nombre de otro');
  await niega(pone(jAna, 'serverCfg/chat', 'free'), 'el chat');
  await niega(pone(jAna, `mods/${yo}`, { k: '__CLAVE_DEL_PROFE__', at: 1 }), 'hacerse profe');
  await niega(pone(jAna, `classes/${codigo}/meta/owner`, yo), 'la clase');
  await niega(pone(jAna, `presence/${codigo}/${uidDe(leo.id)}`, { nick: jAna.saludo.apodo }), 'lo de otro');
  const profe = await conecta(srv, teacher); assert.equal(profe.saludo.profe, true);
  assert.equal(await profe.sesion.clans.isModerator(), true); assert.equal(await jAna.sesion.clans.isModerator(), false);
  assert.equal(JSON.stringify(arbol(srv, group.id)).includes('__CLAVE_DEL_PROFE__'), false);
});

test('una batalla: el servidor va a la par, no admite otro final y lo cuenta una sola vez', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), jugadores = await Promise.all(students.map((x) => conecta(srv, x)));
  const batalla = await juegan(srv, ...jugadores), { arbitro } = srv.services.royaleLinea.aulas.get(group.id), B = arbitro.batalla(batalla.sala);
  await batalla.hasta(260);
  const yo = jugadores[0].uid, lado = batalla.lados[0].sala.mySide;
  await niega(pone(jugadores[0], `${batalla.sala}/result/${yo}`, { w: lado, r: 'king', t: 100, h: 'x' }), 'decir que ha ganado');
  await niega(pone(jugadores[0], `${batalla.sala}/snap`, { id: 9, t: 1, h: 'x', d: '{}' }), 'cambiar la partida de los dos');
  await niega(pone(jugadores[0], `${batalla.sala}/cmds/${yo}/${String(B.asientos[B.uids.indexOf(yo)].ordenes.length).padStart(6, '0')}`, { t: 5, k: 'd', p: {} }), 'una orden para el pasado');
  batalla.lados[0].red.driver.issue('surrender', {});
  const [suyo, otro] = await batalla.acaba();
  assert.equal(suyo.winner, 1 - lado); assert.equal(otro.winner, 1 - lado); assert.ok(suyo.agreed && otro.agreed);
  assert.equal(B.fin.w, 1 - lado); assert.equal(B.fin.h, batalla.lados[1].motor.checksum(), 'la misma partida, hasta el último bit'); assert.deepEqual(B.raras, {});
  assert.equal(B.motor, null, 'acabada, el motor se suelta');
});

test('una pantalla que se separa recibe la partida buena', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), jugadores = await Promise.all(students.map((x) => conecta(srv, x)));
  const batalla = await juegan(srv, ...jugadores);
  await batalla.hasta(90);
  batalla.lados[0].motor.state.players[0].elixir += 3;      // trampa, o un fallo
  await hasta(() => batalla.lados.every(({ red }) => red.driver.stats().resyncs > 0), 'la copia del servidor', 15_000);
  const tick = Math.max(...batalla.ticks()); await batalla.hasta(tick + 130); await espera(400);
  const B = srv.services.royaleLinea.aulas.get(group.id).arbitro.batalla(batalla.sala);
  assert.ok(Object.values(B.raras).some((n) => n > 0)); assert.equal(B.fin, null);
  assert.ok(batalla.lados.every(({ red }) => red.driver.stats().resyncs <= 2), 'y ya no se separan más');
});

test('una niña recarga la página en plena batalla: vuelve a ella y las tres siguen iguales', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), jugadores = await Promise.all(students.map((x) => conecta(srv, x)));
  const batalla = await juegan(srv, ...jugadores); await batalla.hasta(200);
  const nueva = await conecta(srv, students[0]), tick = Math.max(...batalla.ticks());      // entrar otra vez echa a la de antes
  await batalla.recarga(0, nueva); await batalla.hasta(tick + 200); await espera(500);
  const B = srv.services.royaleLinea.aulas.get(group.id).arbitro.batalla(batalla.sala);
  assert.equal(B.fin, null); assert.deepEqual(B.raras, {}); assert.ok(batalla.lados.every(({ red, cosas }) => red.driver.stats().desyncs === 0 && !cosas.length));
});

for (const otroMotor of [false, true]) {
  test(`el servidor se apaga en plena batalla y la batalla sigue${otroMotor ? ', también si al volver trae otra versión del motor' : ''}`, LARGA, async (t) => {
    const raiz = mkdtempSync(join(tmpdir(), 'tg-royale-')), DATA_DIR = join(raiz, 'data');
    const srv = await servidorEnLinea(t, { config: { DATA_DIR } });
    const { group, students } = await newClass(srv, { people: 2 }), jugadores = await Promise.all(students.map((x) => conecta(srv, x)));
    const batalla = await juegan(srv, ...jugadores); await batalla.hasta(200);
    await srv.stop();
    if (otroMotor) { const db = new Database(join(DATA_DIR, 'trivigalaxia.db')); db.exec("UPDATE royale_vivo SET estado = json_set(estado, '$.batallas[0].version', 'otra')"); db.close(); }
    const srv2 = await servidorEnLinea(null, { config: { DATA_DIR } }); srv.antesDeCerrar.unshift(() => srv2.close(), async () => rmSync(raiz, { recursive: true, force: true }));
    for (const jugador of jugadores) jugador.muda(srv2);
    const antes = Math.max(...batalla.ticks());
    await batalla.hasta(antes + 150, 40_000); await espera(500);
    const { arbitro } = srv2.services.royaleLinea.aulas.get(group.id), B = arbitro.batalla(batalla.sala);
    assert.ok(B && !B.fin); assert.ok(B.motor.state.tick > antes + 100, `va por ${B.motor.state.tick}`); assert.deepEqual(B.raras, {});
    assert.deepEqual(batalla.lados.flatMap(({ cosas }) => cosas), [], 'nadie se queda sin rival'); assert.ok(batalla.lados.every(({ red }) => red.driver.stats().desyncs === 0));
    assert.equal(srv2.db.prepare('SELECT COUNT(*) FROM royale_vivo').pluck().get(), 0, 'se recupera una sola vez');
    batalla.lados[1].red.driver.issue('surrender', {}); const [uno] = await batalla.acaba(); assert.equal(uno.winner, batalla.lados[0].sala.mySide);
  });
}

test('se corta el wifi un momento: lo que dejó dicho se hace, vuelve solo y nada se pierde', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), jugadores = await Promise.all(students.map((x) => conecta(srv, x)));
  const batalla = await juegan(srv, ...jugadores); await batalla.hasta(120);
  const { db } = jugadores[0].sesion.fb, abre = globalThis.WebSocket; let intentos = 0;
  globalThis.WebSocket = class extends abre { constructor(...x) { super(...x); intentos++; } }; t.after(() => { globalThis.WebSocket = abre; });
  db.intentos = 2; jugadores[0].corta();      // como si ya hubiera fallado dos veces: toca esperar casi un segundo como poco
  await espera(600); assert.equal(intentos, 0, 'la batalla sigue pidiendo cosas, y aun así espera lo que toca');
  await hasta(() => en(arbol(srv, group.id), partes(`${batalla.sala}/conn/${jugadores[0].uid}/online`)) === false, 'que se note');
  const tick = Math.max(...batalla.ticks()); await batalla.hasta(tick + 120);
  assert.equal(en(arbol(srv, group.id), partes(`${batalla.sala}/conn/${jugadores[0].uid}/online`)), true);
  assert.deepEqual(batalla.lados.flatMap(({ cosas }) => cosas), []);
});

test('cuando se van todos no queda nada en memoria, y lo suyo está guardado', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), linea = srv.services.royaleLinea, jugadores = await Promise.all(students.map((x) => conecta(srv, x)));
  const batalla = await juegan(srv, ...jugadores); await batalla.hasta(60);
  assert.deepEqual({ ...linea.estado(), relojes: 0 }, { aulas: 1, batallas: 1, reglas: true, motor: true, relojes: 0 });
  await pone(jugadores[0], `players/${jugadores[0].uid}`, { nick: jugadores[0].saludo.apodo, code: jugadores[0].saludo.codigo, tr: 7, at: { '.sv': 'timestamp' } });
  batalla.para(); for (const { sesion } of jugadores) await sesion.close();
  await nadie(srv, group.id);
  srv.advanceTime(4 * 60_000); linea.turno(); linea.turno(); srv.advanceTime(2 * 60_000); linea.turno(); srv.advanceTime(3 * 60_000); linea.limpia(); srv.advanceTime(3 * 60_000); linea.limpia();
  assert.deepEqual(linea.estado(), { aulas: 0, batallas: 0, reglas: false, motor: false, relojes: 0 });
  assert.ok(filas(srv, group.id).includes(`players/${jugadores[0].uid}`)); assert.ok(!filas(srv, group.id).some((ruta) => /^(rooms|presence|queue)/.test(ruta)), 'lo del momento no se guarda');
  const vuelve = await conecta(srv, students[0]); assert.equal((await vuelve.fb.sdk.get(vuelve.fb.ref(`players/${vuelve.uid}/tr`))).val(), 7);
});

test('borrar la cuenta, salir de la clase y borrar la clase se llevan lo suyo; la descarga solo trae lo de uno', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students: [ana, leo, nora], teacher } = await newClass(srv, { people: 3 }), linea = srv.services.royaleLinea;
  const jugadores = await Promise.all([ana, leo, nora].map((x) => conecta(srv, x)));
  for (const j of jugadores) await pone(j, `players/${j.uid}`, { nick: j.saludo.apodo, code: j.saludo.codigo, tr: 7, at: { '.sv': 'timestamp' } });
  const descarga = srv.services.accountData.exportUser(ana.id).tables;
  assert.equal(descarga.royale_linea[group.name][`players/${uidDe(ana.id)}`].tr, 7); assert.ok(!JSON.stringify(descarga).includes(`"${uidDe(leo.id)}"`)); assert.equal(descarga.royale_nodos, undefined);
  assert.equal(srv.services.accountData.exportUser(teacher.id).tables.royale_nodos, undefined, 'ni su profe se lleva lo de toda la clase');

  const quedaDe = ({ id }) => JSON.stringify([arbol(srv, group.id), srv.db.prepare('SELECT ruta, json FROM royale_nodos').all()]).match(new RegExp(`${uidDe(id)}(?!\\d)`));
  assert.ok(quedaDe(ana)); srv.services.accountData.deleteUser(ana.id); assert.equal(quedaDe(ana), null);
  await hasta(() => jugadores[0].base.ws === null, 'que se corte su conexión');
  srv.services.groups.leave(leo.id, group.id); assert.equal(quedaDe(leo), null); assert.ok(quedaDe(nora));
  // Con el aula cerrada, igual
  await jugadores[2].sesion.close(); await nadie(srv, group.id); srv.advanceTime(5 * 60_000); linea.limpia(); assert.equal(linea.estado().aulas, 0); assert.ok(quedaDe(nora));
  srv.services.accountData.deleteUser(nora.id); assert.equal(quedaDe(nora), null); assert.equal(linea.estado().aulas, 0);
  const profe = await conecta(srv, teacher); assert.ok(filas(srv, group.id).length || linea.estado().aulas);
  srv.services.groups.remove(teacher.id, group.id); assert.equal(linea.estado().aulas, 0); await espera(50); assert.deepEqual(filas(srv, group.id), []);
  await hasta(() => profe.base.ws === null || profe.base.quiere === false, 'fuera');
});

test('un adulto le quita el permiso, o el profe apaga el juego: fuera; con una batalla en marcha, al acabarla', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { students, teacher } = await newClass(srv, { people: 3 }), jugadores = await Promise.all(students.map((x) => conecta(srv, x)));
  let porque = null; jugadores[2].fb.onAuthLost((motivo) => { porque = motivo; });
  srv.services.users.setOnlinePermission(students[2].id, 'off'); srv.services.online.permissionChanged(students[2].id);
  await hasta(() => porque, 'que se entere'); assert.equal(jugadores[2].base.quiere, false, 'y no insiste');
  const batalla = await juegan(srv, jugadores[0], jugadores[1]); await batalla.hasta(60);
  srv.services.control.update(teacher.id, { modes: { torres: false } });
  const tick = Math.max(...batalla.ticks()); await batalla.hasta(tick + 60);
  batalla.lados[0].red.driver.issue('surrender', {}); await batalla.acaba();
  srv.services.royaleLinea.limpia(); await hasta(() => jugadores.slice(0, 2).every(({ base }) => !base.quiere), 'los otros dos, después');
});

test('su límite de mensajes es suyo: quien se pasa vuelve a entrar sin perder nada, y la página no lo nota', LARGA, async (t) => {
  const srv = await servidorEnLinea(t, { rateLimits: true }), { students: [ana] } = await newClass(srv, { people: 1 }), j = await conecta(srv, ana), pagina = await srv.connectWs({ client: ana.client });
  const ruta = `presence/${j.saludo.codigo}/${j.uid}/at`; let cortes = 0; j.fb.onConnected((si) => { if (!si) cortes++; });
  for (let i = 0; i < 600; i++) { pone(j, ruta, { '.sv': 'timestamp' }).catch(() => {}); await Promise.resolve(); await Promise.resolve(); if (i % 20 === 0) await espera(0); }
  await hasta(() => j.base.pedidas.size === 0 && j.base.listo, 'que se confirme todo', 20_000);
  assert.ok(cortes > 0, 'se ha pasado'); await pone(j, `presence/${j.saludo.codigo}/${j.uid}/status`, 'lobby');
  const loco = await srv.connectWs({ client: ana.client, query: { canal: 'royale' } }); loco.send({ t: 'ry_hola' }); await loco.waitFor('ry_hola');
  for (let i = 0; i < 5; i++) loco.send({ t: 'ry', m: Array.from({ length: 400 }, (_, n) => ['g', i * 400 + n, 'serverCfg']) });
  assert.equal((await loco.closed).code, 1008, 'tampoco con muchas órdenes en pocos mensajes');
  pagina.send({ t: 'ping', c: 1 }); assert.equal((await pagina.waitFor('pong')).c, 1);
});

test('la copia de seguridad lo lleva', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students: [ana] } = await newClass(srv, { people: 1 }), j = await conecta(srv, ana);
  await pone(j, `players/${j.uid}`, { nick: j.saludo.apodo, code: j.saludo.codigo, tr: 7, at: { '.sv': 'timestamp' } }); srv.services.royaleLinea.aulas.get(group.id).guarda.vacia();
  const { makeCleanCopy } = await import('../../server/lib/dbCopy.js'), target = join(srv.root, 'copia.db');
  makeCleanCopy({ source: srv.db.name, target, dir: srv.root });
  const copia = new Database(target, { readonly: true }); t.after(() => copia.close());
  assert.equal(JSON.parse(copia.prepare('SELECT json FROM royale_nodos WHERE ruta = ?').pluck().get(`players/${j.uid}`)).tr, 7);
});
