// Torres · el motor copiado y la batalla: hace lo mismo que el de origen, se repite igual, las cartas van al mismo nivel y «Fácil» se gana casi siempre.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CAMPOS, MAZOS, NIVELES, TOPES } from '../../shared/torres/contrato.js';
import { createBattle } from '../../shared/torres/src/battle/battleSetup.js';
import { jugarTodas } from '../../tools/torres/partidas.mjs';
import { contenido } from '../../tools/torres/contenido.mjs';
import { configurar, jugar, preparar } from '../../tools/torres/medir.mjs';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url)), json = (f) => JSON.parse(readFileSync(join(RAIZ, f), 'utf8'));
const datos = preparar();

test('lo copiado no se ha tocado a mano: cada archivo es el que dejó traer.mjs', () => {
  const huellas = json('tools/torres/huellas.json'), estan = readdirSync(join(RAIZ, 'shared/torres/src'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(RAIZ, join(e.parentPath, e.name)));
  assert.deepEqual(estan.sort(), Object.keys(huellas).filter((f) => f.startsWith('shared/torres/src/')).sort());
  for (const [f, h] of Object.entries(huellas)) assert.equal(createHash('sha256').update(readFileSync(join(RAIZ, f))).digest('hex'), h, `${f}: los cambios van en tools/torres/traer.mjs`);
});

test('72 partidas salen exactamente como en el motor de origen', () => {
  const salen = jugarTodas({ createBattle, configurar: (p) => configurar(datos, p) }), de = json('tools/torres/partidas.json');
  assert.equal(Object.keys(de).length, 72);
  assert.deepEqual(salen, de);
});

test('las cartas y las torres de los dos lados van al nivel 1 en los tres campos y los tres niveles', () => {
  for (const m of MAZOS) for (const c of CAMPOS) for (const n of NIVELES) {
    const k = configurar(datos, { mazo: m.id, campo: c.id, nivel: n.id, semilla: 1 });
    assert.deepEqual([k.levels, k.towerLevels, k.names], [[1, 1], [1, 1], ['Tú', 'La máquina']]);
    assert.equal(k.towerTroopIds[0], k.towerTroopIds[1]);
    assert.deepEqual(k.decks.map((d) => d.length), [8, 8]);
    const vida = createBattle(k).state.entities.reduce((a, e) => { a[e.side] += e.maxHp; return a; }, [0, 0]);
    assert.equal(vida[0], vida[1]);
  }
});

test('con la semilla y las órdenes de quien juega, la batalla se repite igual', () => {
  for (const [i, m] of MAZOS.entries()) {
    const elegido = { mazo: m.id, campo: CAMPOS[i % 3].id, nivel: 'normal', semilla: 4_000_000_000 + i }, una = jugar(datos, elegido, 'atento'), motor = createBattle(configurar(datos, elegido));
    const ordenes = JSON.parse(JSON.stringify(una.ordenes.map(({ tick, type, payload }) => ({ tick, type, payload }))));
    for (const o of ordenes) motor.enqueue({ ...o, side: 0 });
    while (!motor.state.ended) motor.stepTick();
    assert.equal(motor.checksum(), una.suma, m.id);
    assert.ok(ordenes.length <= TOPES.ordenes && JSON.stringify(ordenes).length <= TOPES.ordenesKB * 1024);
  }
});

test('«Fácil» es fácil: un niño lento, que echa cartas al azar y falla 4 de cada 10, gana casi siempre; y cada nivel cuesta más', () => {
  const gana = (quien, nivel, veces) => { let g = 0, n = 0; for (const m of MAZOS) for (const c of CAMPOS) for (let i = 0; i < veces; i++) { n++; g += jugar(datos, { mazo: m.id, campo: c.id, nivel, semilla: 1000 * n + i }, quien).gana; } return g / n; };
  const facil = gana('torpe', 'facil', 3), normal = gana('torpe', 'normal', 2), dificil = gana('torpe', 'dificil', 2);
  assert.ok(facil >= 0.85, `fácil: gana ${facil}`);
  assert.ok(facil > normal && normal > dificil, `${facil} ${normal} ${dificil}`);
});

test('la pantalla prepara la batalla igual que el simulador, y un resultado se puede volver a jugar', async () => {
  // «@motor/…» lo resuelve juntar.mjs; aquí, estas líneas
  const g = registerHooks({ resolve: (n, c, sigue) => sigue(n.startsWith('@motor/') ? pathToFileURL(join(RAIZ, 'shared/torres/src', n.slice(7))).href : n, c) });
  const pantalla = await import('../../torres/pantalla/datos.js'); g.deregister();
  const suyos = pantalla.leer(contenido());
  for (const m of MAZOS) for (const c of CAMPOS) for (const n of NIVELES) {
    const elegido = { mazo: m.id, campo: c.id, nivel: n.id, semilla: 77 };
    assert.deepEqual(JSON.parse(JSON.stringify(pantalla.configurar(suyos, elegido))), JSON.parse(JSON.stringify(configurar(datos, elegido))));
  }
  const elegido = { mazo: 'bosque', campo: CAMPOS[1].id, nivel: 'normal', semilla: 9 }, una = jugar(datos, elegido, 'atento'), otra = pantalla.repetir(suyos, { ...elegido, ordenes: una.ordenes });
  assert.equal(otra.resultado === 'gana', Boolean(una.gana));
});
