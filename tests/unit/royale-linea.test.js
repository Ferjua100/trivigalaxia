// Las piezas de Operation Royale en línea, sueltas (docs/ROYALE-EN-LINEA.md §3, §5 y §6): el árbol, el lector de reglas, el almacén, los apodos y la migración.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import Database from 'better-sqlite3';
import { claves, consulta, en, fuera, igual, normal, pon } from '../../shared/royale/arbol.js';
import { ABIERTO, codigoDeClase, uidDe, userIdDe } from '../../shared/royale/linea.js';
import { SERVIDOR, creaAlmacen } from '../../server/realtime/royale-lib/almacen.js';
import { aApodo } from '../../server/realtime/royale-lib/identidad.js';
import { deAusentes, deSalas, dePersona } from '../../server/realtime/royale-lib/limpieza.js';
import { creaReglas } from '../../server/realtime/royale-lib/reglas.js';
import { sql as migracion } from '../../server/db/migrations/697_royale_linea.js';

const ana = { uid: 'u1', token: {} }, leo = { uid: 'u2', token: {} };
const con = (rules, now = () => 1000) => creaAlmacen({ reglas: creaReglas({ rules }), now });

test('el árbol: no cambia lo que había, no guarda vacíos y ordena como Firebase', () => {
  const uno = normal({ a: { b: 1, nada: null, vacia: {} }, c: { d: 2 } }, 0), dos = pon(uno, ['a', 'b'], 5);
  assert.deepEqual(fuera(uno), { a: { b: 1 }, c: { d: 2 } }); assert.equal(en(dos, ['a', 'b']), 5); assert.equal(dos.c, uno.c, 'lo que no cambia es lo mismo');
  assert.deepEqual(fuera(pon(uno, ['a', 'b'], null)), { c: { d: 2 } }); assert.ok(igual(uno, normal({ c: { d: 2 }, a: { b: 1 } }, 0))); assert.ok(!igual(uno, dos));
  assert.deepEqual(claves(normal({ b: 1, 10: 1, 2: 1, A: 1 }, 0)), ['2', '10', 'A', 'b']); assert.equal(normal({ '.sv': 'timestamp' }, 77), 77);
  for (const malo of [{ 'a.b': 1 }, { 'a/b': 1 }, { x: NaN }, { x: () => 1 }]) assert.throws(() => normal(malo, 0));
  assert.equal(en(uno, ['toString']), null); pon(null, ['__proto__', 'x'], 1); assert.equal({}.x, undefined, 'nada sale del árbol');
  const gente = normal({ x: { t: 3 }, y: { t: 1 }, z: { t: 2 }, w: {} , v: { s: 1 } }, 0);
  assert.deepEqual(consulta(gente, { o: 'c:t' }), ['v', 'y', 'z', 'x']); assert.deepEqual(consulta(gente, { o: 'c:t', s: 2, f: 1 }), ['z']); assert.deepEqual(consulta(gente, { o: 'c:t', l: 2 }), ['z', 'x']);
});

test('las reglas: lo que no se dice es que no, se hereda hacia abajo y lo que no se entiende no abre nada', () => {
  const almacen = con({
    abierto: { '.read': true, $quien: { '.write': '$quien === auth.uid', '.validate': "newData.hasChildren(['n'])", n: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() < 10' }, $otra: { '.validate': false } } },
    una: { '.read': 'auth != null', '.write': '!data.exists() && newData.val() === now' },
    roto: { '.write': 'data.val().length() > 2 || auth.uid.matches(/^u/) && data.child(3).exists()' },
  });
  const bien = (auth, ruta, valor) => almacen.escribe(auth, [[ruta, valor]]).error === undefined;
  assert.ok(bien(ana, 'abierto/u1', { n: 3 })); assert.ok(!bien(leo, 'abierto/u1', { n: 3 })); assert.ok(!bien(ana, 'abierto/u1', { n: 30 })); assert.ok(!bien(ana, 'abierto/u1', { n: 3, m: 1 }));
  assert.ok(bien(ana, 'abierto/u1', null)); assert.ok(!bien(ana, 'abierto', { u1: { n: 1 } })); assert.ok(!bien(ana, 'nada', 1));
  assert.ok(bien(ana, 'una', { '.sv': 'timestamp' })); assert.ok(!bien(ana, 'una', { '.sv': 'timestamp' })); assert.ok(!bien(ana, 'roto', 1));
  assert.ok(almacen.lee(null, 'una').error); assert.equal(almacen.lee(ana, 'una').valor, 1000); assert.ok(almacen.lee(ana, 'nada').error);
});

test('las reglas del juego de origen se entienden enteras', () => {
  const json = JSON.parse(readFileSync(new URL('../../server/royale/reglas.json', import.meta.url), 'utf8'));
  const almacen = creaAlmacen({ reglas: creaReglas(json), now: () => 1000 });
  for (const ruta of Object.keys(json.rules).filter((clave) => !clave.startsWith('.'))) assert.ok(almacen.escribe({ uid: 'u9', token: { firebase: { sign_in_provider: 'anonymous' } } }, [[ruta, { x: 1 }]]).error, ruta);
});

test('el almacén: todo o nada, avisa solo de lo que cambia y corta a quien ya no puede mirar', () => {
  const almacen = con({ '.write': true, s: { '.read': "root.child('puerta').val() === true" }, puerta: { '.read': true }, prohibido: { '.validate': false } }), llega = []; let cortado = false;
  almacen.escribe(SERVIDOR, [['puerta', true], ['s/a', 1]]);
  almacen.escucha(ana, 's', (cambios, todo) => llega.push(cambios ?? fuera(todo)), () => { cortado = true; });
  assert.ok(almacen.escribe(ana, [['s/b', 2], ['prohibido', 1]]).error); assert.equal(en(almacen.datos, ['s', 'b']), null);
  almacen.escribe(ana, [['s/b', 2]]); almacen.escribe(ana, [['s/b', 2]]); almacen.escribe(ana, [['otra', 2]]);
  assert.deepEqual(llega, [{ a: 1 }, [['b', 2]]]);
  assert.equal(almacen.compara(ana, 's/a', 7, 8).error, 'datastale'); assert.equal(almacen.compara(ana, 's/a', 1, 8).error, undefined);
  almacen.escribe(ana, [['puerta', false]]); almacen.escribe(ana, [['s/b', 3]]); assert.ok(cortado); assert.equal(llega.length, 3);
  assert.equal(almacen.escucha(ana, 's', () => {}), null);
});

test('limpiar: lo de quien se fue, las salas viejas y todo lo de una persona, sin confundir u1 con u11', () => {
  const datos = normal({ presence: { C: { u1: { nick: 'A' }, u11: { nick: 'B' } } }, challenges: { C: { u11: { u1: { at: 1 } } } }, clans: { k: { members: { u1: 1, u11: 1 }, chat: { m1: { uid: 'u1', p: 3 }, m2: { uid: 'u11', p: 3 } } } }, rooms: { C: { r: { createdAt: 0, meta: { status: 'ended' } }, s: { createdAt: 0, meta: { status: 'playing' } } } } }, 0);
  assert.deepEqual(deAusentes(datos, { codigo: 'C', seHaIdo: (uid) => uid === 'u1' }).map(([ruta]) => ruta).sort(), ['challenges/C/u11/u1', 'presence/C/u1']);
  assert.deepEqual(dePersona(datos, 'u1').map(([ruta]) => ruta).sort(), ['challenges/C/u11/u1', 'clans/k/chat/m1', 'clans/k/members/u1', 'presence/C/u1']);
  const salas = (now, enJuego = () => false) => deSalas(datos, { codigo: 'C', now, enJuego }).map(([ruta]) => ruta).filter((ruta) => ruta.startsWith('rooms/'));
  assert.deepEqual(salas(60_000), []); assert.deepEqual(salas(11 * 60_000), ['rooms/C/r']); assert.deepEqual(salas(61 * 60_000), ['rooms/C/r', 'rooms/C/s']); assert.deepEqual(salas(61 * 60_000, (ruta) => ruta === 'rooms/C/s'), ['rooms/C/r']);
});

test('los nombres y los códigos', () => {
  assert.equal(userIdDe(uidDe(42)), 42); for (const malo of ['u', 'u0x1', 'x1', 'u-1', 42]) assert.equal(userIdDe(malo), null);
  for (const nombre of ['Ana', 'Leo_99', 'ñandú feliz volador', '--', 'a', '😀😀']) assert.match(aApodo(nombre), /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ]{0,10}[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]$/);
  assert.equal(new Set(Array.from({ length: 5000 }, (_, i) => codigoDeClase(i + 1))).size, 5000); assert.match(codigoDeClase(1), /^[A-Z0-9]{6}$/);
  assert.equal(ABIERTO, false, 'se abre al final, cuando estén todas las partes');
});

test('la migración se puede repetir, y borrar la clase se lleva lo suyo', () => {
  const db = new Database(':memory:'); db.pragma('foreign_keys = ON'); db.exec('CREATE TABLE class_groups (id INTEGER PRIMARY KEY); INSERT INTO class_groups VALUES (1)');
  db.exec(migracion); db.exec(migracion);
  db.exec("INSERT INTO royale_nodos VALUES (1, 'a', '1', 1); INSERT INTO royale_vivo VALUES (1, '{}', 1); DELETE FROM class_groups");
  assert.equal(db.prepare('SELECT (SELECT COUNT(*) FROM royale_nodos) + (SELECT COUNT(*) FROM royale_vivo)').pluck().get(), 0); db.close();
});

test('lo que se sube a producción no mira en royale/, que no va en la imagen', () => {
  const carpeta = new URL('../../server/realtime/royale-lib/', import.meta.url);
  for (const archivo of readdirSync(carpeta, { recursive: true }).filter((f) => f.endsWith('.js'))) assert.doesNotMatch(readFileSync(new URL(archivo, carpeta), 'utf8'), /from '[^']*\/royale\/(casa|src)/, archivo);
  assert.ok(existsSync(new URL('../../server/royale/batallas.cjs', import.meta.url)));
});
