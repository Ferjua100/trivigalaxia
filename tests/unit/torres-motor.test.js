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
import { ACERTAR } from '../../tools/torres/cartas.mjs';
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

test('acertar da la mitad más de vida y de daño a toda carta con operación, y lo que sale de ella la conserva; fallar no quita nada', () => {
  const premio = datos.content.modesById.classic.rules.mathBonus; assert.deepEqual(premio, ACERTAR); assert.equal(premio.statMult, 1.5);
  /** La primera carta de una batalla, echada con `buff` o sin él: lo que hay en el campo cuando ha salido. */
  const echar = (id, buff) => {
    const c = configurar(datos, { mazo: 'valientes', campo: CAMPOS[0].id, nivel: 'facil', semilla: 1 }), motor = createBattle({ ...c, usesAI: false, decks: [[id], c.decks[1]] }), yo = motor.state.players[0];
    yo.elixir = 10; motor.enqueue({ tick: 1, side: 0, type: 'deploy', payload: { cardId: id, x: 9, y: 24, buff } }); motor.stepTick();
    return { motor, sale: motor.state.entities.filter((e) => e.defId === id), gasta: 10 - yo.elixir };
  };
  for (const d of datos.content.cards.filter((x) => x.mathGate)) {
    assert.equal(d.type === 'spell', false, `${d.id}: con un hechizo no se ve la fuerza`);
    const antes = echar(d.id, null), con = echar(d.id, { statMult: premio.statMult }), sinNada = datos.content.cardsById[d.id].stats;
    assert.equal(con.sale.length, d.count); assert.equal(con.gasta, antes.gasta);
    antes.sale.forEach((u, i) => { assert.ok(u.maxHp === sinNada.hp && u.damage === sinNada.damage && !u.powered, d.id); assert.ok(con.sale[i].powered && con.sale[i].maxHp === Math.round(u.maxHp * 1.5) && con.sale[i].damage === Math.round(u.damage * 1.5), d.id); });
  }
  const roble = (buff) => { const { motor, sale: [b] } = echar('brote_bosque', buff); for (let i = 0; i < 60; i++) motor.stepTick(); b.hp = b.maxHp * 0.4; motor.stepTick(); return motor.state.entities.find((e) => e.defId === 'roble_ancestral'); };
  const normal = roble(null), fuerte = roble({ statMult: 1.5 }); assert.ok(fuerte.powered && !normal.powered); assert.equal(fuerte.maxHp, Math.round(normal.maxHp * 1.5));
});

test('calcular bien ayuda a ganar, y mucho: el mismo niño, con las mismas batallas, acertándolo todo y fallándolo todo', () => {
  const gana = (quien, nivel, acierta, veces) => { let g = 0, n = 0; for (const m of MAZOS) for (const c of CAMPOS) for (let i = 0; i < veces; i++) { n++; g += jugar(datos, { mazo: m.id, campo: c.id, nivel, semilla: 1000 + i * 7919 + n }, quien, acierta).gana; } return g / n; };
  const dificil = [gana('atento', 'dificil', 0, 5), gana('atento', 'dificil', 1, 5)], normal = [gana('torpe', 'normal', 0, 4), gana('torpe', 'normal', 1, 4)], facil = gana('torpe', 'facil', 0, 2);
  assert.ok(dificil[1] - dificil[0] >= 0.2, `difícil: ${dificil}`); assert.ok(dificil[0] <= 0.4 && dificil[1] >= 0.45 && dificil[1] <= 0.85, `difícil: ${dificil}`);
  assert.ok(normal[1] - normal[0] >= 0.15, `normal: ${normal}`);
  assert.ok(facil >= 0.8, `fácil, fallándolo todo: ${facil}`);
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
