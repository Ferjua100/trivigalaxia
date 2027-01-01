// Multiplica Birds: lo que paga una partida, con sus topes, y qué se da por bueno (docs/COFRES-DE-JUEGO.md).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gameDay } from '../../server/lib/dates.js';
import { ADORNOS } from '../../shared/birds/adornos.js';
import { AYUDAS, FRASES_TOPE, HOY, NADA_PAGADO, PRECIOS, TOPES_DIA, TROZOS, hoyDe, pagar, pegaAyuda, tiempoVale } from '../../shared/birds/economia.js';
import { DESAFIOS, MUNDOS, NIVELES, nivelPorId } from '../../shared/birds/niveles.js';
import { DIFICULTADES, corregir, mundosCompletos, nivelAbierto, podiaSalir, preguntasDe, retoAbierto, tablaDominada, totalEstrellas } from '../../shared/birds/progreso.js';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url)), ORIGEN = process.env.BIRDS_ORIGEN ? join(process.env.BIRDS_ORIGEN, 'public/src') : join(RAIZ, 'birds/src');
const sinJuego = !existsSync(join(ORIGEN, 'data/cosmetics.js')) && 'los datos del juego no están aquí';
const cuenta = (xs, de) => xs.reduce((o, x) => ({ ...o, [de(x)]: (o[de(x)] ?? 0) + 1 }), {});
const nivel = (mas) => ({ tipo: 'nivel', gana: true, estrellas: 3, bien: 5, ...mas });

test('un nivel nuevo: estrellas, multiplicaciones, bote y jefe final', () => {
  const r = pagar(nivel({ bote: 4 }));
  assert.deepEqual(r.partes, [{ que: 'estrellas', monedas: 15 }, { que: 'operaciones', monedas: 10 }, { que: 'bote', monedas: 4 }]);
  assert.deepEqual([r.monedas, r.xp, r.nuevo, r.algoNuevo, r.tope], [29, 40, true, true, null]);
  assert.deepEqual(r.pagado, { superado: true, estrellas: 3 });
  const max = pagar(nivel({ bien: 50, bote: 999, final: true }));
  assert.deepEqual([max.monedas, max.xp], [15 + 20 + 10 + 40, 75]);
});

test('ganar de un solo tiro en 20 segundos paga y cuenta; un tiempo imposible no', () => {
  assert.equal(tiempoVale(20_000, 1), true);
  assert.equal(tiempoVale(14_999, 1), false);
  assert.equal(tiempoVale(20_000, 3), false);
  assert.equal(tiempoVale(undefined, 0), false);
  assert.equal(pagar(nivel({ bien: 1 })).monedas, 17);
});

test('mejorar de 1 a 3 estrellas no paga más que sacar 3 a la primera', () => {
  const seguidas = (...estrellas) => { let c = { antes: NADA_PAGADO, hoy: HOY }, m = 0, xp = 0; for (const e of estrellas) { const r = pagar(nivel({ estrellas: e, bien: 8, bote: 10, final: true }), c); m += r.monedas; xp += r.xp; c = { antes: r.pagado, hoy: r.hoy }; } return [m, xp]; };
  assert.deepEqual(seguidas(1, 2, 3), seguidas(3, 3, 3));
  assert.deepEqual(seguidas(1, 3), seguidas(3, 1));
  const peor = pagar(nivel({ estrellas: 1 }), { antes: { superado: true, estrellas: 3 } });
  assert.deepEqual([peor.pagado.estrellas, peor.algoNuevo, peor.monedas], [3, false, 5]);
});

test('perder paga lo acertado y no quita nada', () => {
  const r = pagar({ tipo: 'nivel', gana: false, estrellas: 3, bien: 4, bote: 10, final: true });
  assert.deepEqual([r.monedas, r.xp, r.pagado, r.algoNuevo], [4, 20, NADA_PAGADO, false]);
});

test('los topes del día: 60 por repetir, 150 de experiencia repitiendo, 400 y 800 en total', () => {
  let hoy = HOY, m = 0, xp = 0, dicho = null;
  for (let i = 0; i < 40; i++) { const r = pagar(nivel({ bien: 7 }), { antes: { superado: true, estrellas: 3 }, hoy }); m += r.monedas; xp += r.xp; hoy = r.hoy; dicho ||= r.tope; }
  assert.deepEqual([m, xp, dicho], [TOPES_DIA.repetir, TOPES_DIA.xpRepetir, 'repetir']);
  m = 0; xp = 0; hoy = HOY;
  for (let i = 0; i < 40; i++) { const r = pagar(nivel({ bien: 12, bote: 10 }), { hoy }); assert.equal(r.monedas, r.partes.reduce((n, p) => n + p.monedas, 0)); assert.equal(r.pagado.estrellas, 3); m += r.monedas; xp += r.xp; hoy = r.hoy; }
  assert.deepEqual([m, xp], [TOPES_DIA.monedas, TOPES_DIA.xp]);
  assert.deepEqual(hoy, { ...HOY, monedas: 400, xp: 800 });
  assert.equal(pagar(nivel({ bien: 7 }), { hoy }).tope, 'dia');
  assert.equal(pagar(nivel(), { hoy: { ...HOY, monedas: 60, repetir: 60 } }).tope, null, 'con el de repetir lleno, un nivel nuevo paga entero');
  assert.deepEqual(Object.keys(FRASES_TOPE), ['dia', 'repetir']);
});

test('ganar un nivel da siempre una estrella: pagado y superado no pueden decir cosas distintas', () => {
  const r = pagar(nivel({ estrellas: 0, bien: 1 }));
  assert.deepEqual([r.pagado, r.monedas], [{ superado: true, estrellas: 1 }, 7]);
  assert.equal(nivelAbierto('1-2', { '1-1': r.pagado.estrellas }), true);
});

test('los contadores vuelven a cero a medianoche de Madrid, en invierno, en verano y el día del cambio de hora', () => {
  for (const [antes, despues] of [['2026-12-31T22:59:59Z', '2026-12-31T23:00:00Z'], ['2027-06-30T21:59:59Z', '2027-06-30T22:00:00Z'], ['2027-03-28T21:59:59Z', '2027-03-28T22:00:00Z']].map((par) => par.map((t) => gameDay(Date.parse(t))))) {
    const { hoy } = pagar(nivel({ bien: 60 }), { antes: { superado: true, estrellas: 3 }, hoy: hoyDe(null, antes) });
    assert.equal(pagar(nivel({ bien: 5 }), { antes: { superado: true, estrellas: 3 }, hoy: hoyDe(hoy, antes) }).monedas, 0);
    assert.deepEqual(hoyDe(hoy, despues), { ...HOY, dia: despues });
  }
});

test('un tramposo perfecto saca 10.875 de los niveles, y se le acaban el día 28', () => {
  let total = 0, dia = 1, hoy = HOY;
  for (const l of NIVELES) {
    const p = nivel({ bien: 99, bote: 99, final: l.final === true });
    if (hoy.monedas + pagar(p).monedas > TOPES_DIA.monedas) { dia++; hoy = HOY; }
    const r = pagar(p, { hoy }); total += r.monedas; hoy = r.hoy;
  }
  assert.equal(total, 10_875);
  assert.ok(dia >= 28 && dia <= 31, `día ${dia}`);
});

test('retos, Torre y Entrenamiento', () => {
  const oro = pagar({ tipo: 'reto', gana: true, estrellas: 3, bien: 6 }, { antes: { superado: true, estrellas: 1 } });
  assert.deepEqual([oro.partes, oro.algoNuevo], [[{ que: 'estrellas', monedas: 10 }, { que: 'repetir', monedas: 6 }], true]);
  assert.equal(pagar({ tipo: 'reto', gana: true, bien: 0 }).algoNuevo, true);             // guaridas y legendarios: sin medallas
  assert.deepEqual([pagar({ tipo: 'sinfin', gana: true, estrellas: 3, bien: 200 })].map((r) => [r.monedas, r.xp, r.algoNuevo]), [[60, 150, false]]);
  assert.deepEqual([pagar({ tipo: 'entrenar', gana: true, estrellas: 3, bien: 200 })].map((r) => [r.monedas, r.xp, r.algoNuevo]), [[0, 0, false]]);
  assert.throws(() => pagar({ tipo: 'otra' }));
});

test('las ayudas: precio, cinco al día y veinte guardadas', () => {
  assert.equal(pegaAyuda('pista', { monedas: 40 }), null);
  assert.equal(pegaAyuda('pista', { monedas: 39 }), 'faltan-monedas');
  assert.equal(pegaAyuda('pajaro', { monedas: 999, compradasHoy: 5 }), 'tope-del-dia');
  assert.equal(pegaAyuda('escudo', { monedas: 999, guardadas: 20 }), 'llena');
  for (const id of ['doubleCoins', 'constructor']) assert.equal(pegaAyuda(id, { monedas: 999 }), 'no-existe');
  assert.deepEqual(Object.values(AYUDAS).map((a) => a.precio), [40, 80, 60]);
});

test('los 167 adornos: 109 de cofre o tienda y 58 de jugar, cada uno con su camino', () => {
  const libres = ADORNOS.filter((x) => !x.camino), suyos = ADORNOS.filter((x) => x.camino);
  assert.deepEqual([ADORNOS.length, new Set(ADORNOS.map((x) => x.id)).size, libres.length, suyos.length], [167, 167, 109, 58]);
  assert.equal(libres.filter((x) => x.espera).length, 27);
  assert.equal(libres.reduce((n, x) => n + PRECIOS[x.rareza], 0), 28_550);
  assert.ok(ADORNOS.every((x) => PRECIOS[x.rareza] && TROZOS[x.rareza] && x.nombre));
  const de = cuenta(suyos, (x) => x.camino.tipo);
  assert.deepEqual([de.album, de.alas, de.jefes, de.estrellas], [18, 2, 1, 1]);
  assert.deepEqual(suyos.find((x) => x.id === 'skin4_darkphoenix').camino, { tipo: 'mundo', mundo: 12 });
  for (const x of suyos) { assert.ok(x.como, x.id); assert.doesNotMatch(x.como, /rango|insignia|moneda|gema|artefacto|cofres legendarios|Logro/i, x.id); }
});

test('231 niveles, y la campaña entera se abre en orden, sin monedas', () => {
  assert.deepEqual([NIVELES.length, cuenta(NIVELES, (l) => l.clase)], [231, { campana: 147, secreto: 25, ascendido: 59 }]);
  assert.deepEqual(MUNDOS.map((m) => nivelPorId(m.final).mundo), MUNDOS.map((m) => m.id));
  const estrellas = {};
  assert.equal(nivelAbierto('1-2', estrellas), false);
  for (const l of NIVELES.filter((x) => x.clase === 'campana' && !x.opcional)) { assert.ok(nivelAbierto(l.id, estrellas), l.id); estrellas[l.id] = 1; }
  assert.deepEqual(mundosCompletos(estrellas), MUNDOS.map((m) => m.id));
  for (const l of NIVELES.filter((x) => x.clase !== 'campana')) { assert.ok(nivelAbierto(l.id, estrellas), l.id); estrellas[l.id] = 1; }
});

test('lo cerrado está cerrado', () => {
  for (const id of ['2-1', '9-1', 'A9-1', '2-S1', '99-1', '__proto__', 'constructor']) assert.equal(nivelAbierto(id, {}), false, id);
  assert.equal(nivelAbierto('1-S1', {}), true);
  const cinco = Object.fromEntries(['1-1', '1-2', '1-3', '1-4', '1-5'].map((id) => [id, 3]));
  assert.equal(totalEstrellas(cinco), 15);
  assert.equal(nivelAbierto('2-1', cinco), true, 'con 15 estrellas se abre el mundo 2');
  assert.equal(nivelAbierto('2-2', cinco), false);
  assert.equal(nivelAbierto('9-1', Object.fromEntries(NIVELES.filter((l) => l.mundo < 8 && l.clase === 'campana').map((l) => [l.id, 3]))), false, 'el 9 no se abre con estrellas');
  assert.deepEqual(['A9-1', 'A9-2'].map((id) => nivelAbierto(id, { '9-14': 1 })), [true, false]);
  assert.deepEqual([retoAbierto('c-tab-6', {}), retoAbierto('c-tab-7', {}), retoAbierto('c-tab-7', {}, { 'c-tab-6': 1 }), retoAbierto('kraken', {}), retoAbierto('kraken', { '9-14': 1 }), retoAbierto('kraken', { '10-15': 1 }), retoAbierto('two_shots', {}), retoAbierto('two_shots', { '8-14': 1 }), retoAbierto('nada', { '8-14': 1 })], [true, false, true, false, false, true, false, true, false]);
  assert.equal(DESAFIOS.filter((d) => d.adorno).length, 5);
});

test('corrige el servidor: las cuentas, el número que falta y lo que no puede ser', () => {
  const l = nivelPorId('2-1'), t = l.tablas[0];
  const r = corregir([{ a: t, b: 7, dicho: t * 7 }, { a: 7, b: t, dicho: 1 }, { a: t, b: 6, dicho: 6, falta: 'b' }, { a: t, b: 6, dicho: t * 6, falta: 'a' }, { a: t, b: 3, dicho: t * 3, candado: true }], l);
  assert.deepEqual([r.vale, r.bien, r.mal, r.lista.map((x) => x.ok)], [true, 2, 2, [true, false, true, false, true]]);
  for (const mala of [{ a: 12, b: 12, dicho: 144 }, { a: t, b: 0, dicho: 0 }, { a: 2.5, b: t, dicho: 2.5 * t }, { a: `${t}`, b: 7, dicho: t * 7 }, null, { a: t, b: 7, dicho: 7, falta: 'dicho' }]) assert.equal(corregir([mala], l).vale, false, JSON.stringify(mala));
  assert.equal(corregir(Array(l.pajaros + 7).fill({ a: t, b: 7, dicho: t * 7 }), l).vale, false, 'más aciertos que pájaros');
  assert.equal(corregir(Array(l.pajaros + 7).fill({ a: t, b: 7, dicho: 1 }), l).vale, true, 'fallar no tiene límite');
  assert.equal(corregir('x', l).vale, false);
  assert.equal(corregir([], l, { dificultad: 'imposible' }).vale, false);
});

test('tabla dominada: 18 bien de las últimas 20, aunque empezara mal', () => {
  const v = (n, x) => Array(n).fill(x);
  assert.equal(tablaDominada([...v(30, false), ...v(18, true), ...v(2, false)]), true);
  assert.equal(tablaDominada([...v(30, true), ...v(3, false)]), false);
  assert.equal(tablaDominada(v(19, true)), false);
});

test('los datos corresponden a los del juego', { skip: sinJuego }, () => {
  const r = spawnSync(process.execPath, ['--no-warnings', join(RAIZ, 'tools/birds/sacar-datos.mjs'), '--comprobar'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('toda pregunta que hace el juego se da por buena', { skip: sinJuego }, async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.window ??= {};                            // el puente con la página mira si está en un marco
  const { QuestionGenerator } = await import(pathToFileURL(join(ORIGEN, 'questions/QuestionGenerator.js')).href);
  for (const l of NIVELES) for (const dificultad of DIFICULTADES) for (const tabla of [10, 12]) {
    const [factorMin, factorMax] = l.factor ?? [null, null], sale = new QuestionGenerator({ difficulty: dificultad, tables: l.tablas, maxTable: tabla, mode: 'campaign', hidden: 0.3, factorMin, factorMax }), preguntas = preguntasDe(l, { dificultad, tabla });
    for (let i = 0; i < 25; i++) { const q = sale.next(); assert.ok(podiaSalir(q.a, q.b, preguntas), `${l.id} ${dificultad} ${tabla}: ${q.a} × ${q.b}`); }
  }
});
