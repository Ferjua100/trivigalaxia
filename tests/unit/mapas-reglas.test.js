// Tocar el mapa (docs/MAPAS.md): lo que comparten servidor, cliente y herramientas (shared/maps.js, shared/formats.js) y la forma de las preguntas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMATS_VERSION, FORMAT_NAMES, NEW_FORMATS, TEACHER_FORMATS, answerText, formatErrors, formatsLevel, isNewFormat, knowsFormat, rightAnswer, savedFormats, supportsFormats, timeFactor } from '../../shared/formats.js';
import {
  DIRECTIONS, distanceTo, layerErrors, linkZones, mapFileErrors, mapPairErrors, mapQuestionErrors, namesOf, parseOutline, pinPlace, placeOf, readingOrder, readyMap, sayZone, tapShare, touchAt, verdictText, wantsTap, zoneKey, zoneNumber,
} from '../../shared/maps.js';
import { kindOfPack, validateFormatPack, validateImagePack, validateMapPack, validateSoundPack } from '../../tools/validate-packs.mjs';
import { checkTap } from '../../server/services/custom/maps.js';
import { validateQuestion } from '../../server/services/custom/validate.js';
import { MAPS, slug } from '../../tools/images/maps/claves.mjs';
import { MAP_ID, makeMapQuestions, mapCatalog, mapFile } from '../fixtures/maps.js';

const entry = mapCatalog[MAP_ID], map = readyMap(mapFile);
const good = () => ({ id: 'mapas-1-401', d: 1, t: 'tap', q: 'Toca el lago del mapa.', map: MAP_ID, a: ['lago'], x: 'El lago queda a la izquierda.' });

test('tocar es un formato nuevo más, y también de los paquetes de profe', () => {
  assert.ok(NEW_FORMATS.includes('tap') && isNewFormat('tap') && FORMAT_NAMES.tap);
  assert.ok(TEACHER_FORMATS.includes('tap'));
  assert.equal(timeFactor('tap'), 1.5);
  assert.deepEqual(rightAnswer(good()), ['lago']);
});

test('capacidad: con formats 1 no se sirve tocar, y un `true` guardado es el 1', () => {
  assert.ok(FORMATS_VERSION >= 2);
  assert.deepEqual([undefined, null, true, false, {}, [2], 'x', '', 0, 0.5, -1, 1, '1', 1.9, 2, '2', 99, NaN].map(formatsLevel), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, FORMATS_VERSION, 0]);
  assert.deepEqual([1, '2', 0, true].map(supportsFormats), [true, true, false, false]);
  assert.deepEqual([true, 1, 2, false, undefined].map(savedFormats), [1, 1, 2, 0, 0]);
  assert.deepEqual([0, 1, 2].map((level) => ['multiple', 'match', 'write', 'tap'].filter((t) => knowsFormat(level, t))), [['multiple'], ['multiple', 'match', 'write'], ['multiple', 'match', 'write', 'tap']]);
});

test('forma de una pregunta de tocar', () => {
  assert.deepEqual(formatErrors(good()), []);
  assert.deepEqual(formatErrors({ ...good(), a: ['lago', 'roca'], pin: 'esquina', look: 'so' }), []);
  const fields = (change) => formatErrors({ ...good(), ...change }).map((e) => e.field);
  assert.deepEqual(fields({ a: 'lago' }), ['a']);
  assert.deepEqual(fields({ a: [] }), ['a']);
  assert.deepEqual(fields({ a: ['lago', 'lago'] }), ['a']);
  assert.deepEqual(fields({ a: ['Lago'] }), ['a']);
  assert.deepEqual(fields({ map: undefined }), ['map']);
  assert.deepEqual(fields({ look: 'n' }), ['look']);
  assert.deepEqual(fields({ pin: 'esquina', look: 'norte' }), ['look']);
  assert.deepEqual(fields({ q: 'x'.repeat(111) }), ['q']);
  assert.deepEqual(mapQuestionErrors(good(), entry), []);
  assert.equal(mapQuestionErrors(good(), null).length, 1);
  assert.equal(mapQuestionErrors({ ...good(), a: ['mar'], pin: 'nada' }, entry).length, 2);
  assert.equal(mapQuestionErrors({ ...good(), a: Object.keys(entry.zones) }, entry).length, 1);
});

test('la respuesta en palabras necesita los nombres, y sin ellos no dice nada', () => {
  const names = { 4: 'el centro', 5: 'Roca', 6: 'Oslo', 7: 'Duna', 8: 'Vega' };
  assert.equal(answerText({ t: 'tap', names }, 4), 'El centro');
  assert.equal(answerText({ t: 'tap', names }, [4, 5]), 'El centro o Roca');
  assert.equal(answerText({ t: 'tap', names }, [5, 6]), 'Roca u Oslo');
  assert.equal(answerText({ t: 'tap', names }, [4, 5, 6, 7]), 'El centro, Roca, Oslo o Duna');
  assert.equal(answerText({ t: 'tap', names }, [4, 5, 6, 7, 8]), 'El centro, Roca, Oslo o 2 sitios más');
  assert.equal(answerText({ t: 'tap', names }, null), '');
  assert.equal(answerText({ t: 'tap' }, 4), '');
});

test('claves y números: de ida y vuelta, y los nombres solo de lo que se pide', () => {
  assert.equal(zoneNumber(entry, 'lago'), 4);
  assert.equal(zoneKey(entry, 4), 'lago');
  assert.deepEqual([zoneNumber(entry, 'mar'), zoneNumber(entry, 'constructor'), zoneKey(entry, 99)], [null, null, null]);
  assert.deepEqual(namesOf(entry, [4, 5, 4, 99]), { 4: 'Lago', 5: 'el centro' });
  assert.deepEqual([pinPlace(entry, 'esquina'), pinPlace(entry, 'lago'), pinPlace(entry, 'x')], [[100, 50], [150, 200], null]);
});

test('la frase de la corrección', () => {
  const names = { 1: 'Navarra', 2: 'Aragón', 3: 'los Países Bajos', 4: 'Las Palmas' };
  assert.equal(verdictText(names, [2], 1), 'Has tocado Navarra. Aragón está aquí.');
  assert.equal(verdictText(names, [3], 1), 'Has tocado Navarra. Los Países Bajos están aquí.');
  assert.equal(verdictText(names, [4], null), 'Las Palmas está aquí.');
  assert.equal(verdictText(names, [2], 2), '¡Eso es! Aragón.');
  assert.equal(verdictText(names, [2, 3], 1), 'Has tocado Navarra. Valían: Aragón, los Países Bajos.');
  assert.equal(verdictText({ ...names, 5: 'Goya' }, [2, 3, 4, 5], 1), 'Has tocado Navarra. Valían 4 sitios: están en verde.');
});

test('tocar: dentro, cerca, en el mar, y en un río con anchura de sobra', () => {
  const at = (x, y, scale = 1, o) => touchAt(map, x, y, scale, o).zone;
  assert.equal(at(150, 100), 1);
  assert.equal(at(199, 100), 1, 'junto a la frontera, dentro de una zona grande, manda la que se toca');
  assert.equal(at(85, 100), 1, 'a 15 px, vale por ella');
  assert.equal(at(70, 100), null, 'a 30 px ya es el mar');
  assert.equal(at(480, 60), null);
  assert.equal(at(100, 425), 11, 'cerca de la línea del río');
  assert.equal(at(100, 440), null);
  assert.equal(distanceTo(map.byNumber.get(1), 150, 100), 0);
  assert.equal(distanceTo(map.byNumber.get(1), 90, 100), 10);
  assert.equal(distanceTo(map.byNumber.get(11), 100, 400), 0);
});

test('tocar entre una zona muy pequeña y su vecina: no se adivina, se acerca hasta que cabe el dedo', () => {
  const doubt = touchAt(map, 408, 200, 0.7);
  assert.equal(doubt.zone, null);
  assert.deepEqual(doubt.doubt.toSorted((a, b) => a - b), [6, 10]);
  assert.ok(10 * 0.7 * doubt.zoom >= 44 - 1e-9, 'con ese zoom el islote mide 44 px');
  assert.equal(touchAt(map, 408, 200, 0.7 * doubt.zoom).zone, 10);
  assert.equal(touchAt(map, 380, 200, 0.7 * doubt.zoom).zone, 6);
  assert.equal(touchAt(map, 408, 200, 0.7, { canZoom: false }).zone, 10, 'si ya no se puede acercar, la que mejor le va');
});

test('flechas: a la vecina de cada lado, y se llega a todas', () => {
  assert.equal(DIRECTIONS.length, 4);
  assert.deepEqual(map.byNumber.get(5).to.slice(0, 1), [2]);
  assert.equal(map.byNumber.get(5).to[1], 6);
  assert.equal(map.byNumber.get(5).to[3], 4);
  assert.deepEqual(mapFileErrors(mapFile), []);
  const loose = [{ n: 1, x: 0, y: 0 }, { n: 2, x: 10, y: 0 }, { n: 3, x: 300, y: 295 }, { n: 4, x: 310, y: 10 }];
  const links = linkZones(loose), seen = new Set([1]);
  for (const from of seen) links.get(from).forEach((to) => to && seen.add(to));
  assert.equal(seen.size, 4);
  assert.deepEqual(readingOrder([{ n: 1, x: 90, y: 10 }, { n: 2, x: 10, y: 14 }, { n: 3, x: 5, y: 90 }], 100).map((z) => z.n), [2, 1, 3]);
});

test('la posición se dice con el norte solo si el mapa lo tiene arriba', () => {
  const box = { w: 300, h: 300 };
  assert.equal(placeOf({ ...box, compass: true }, 290, 10), 'al noreste');
  assert.equal(placeOf({ ...box, compass: true }, 150, 150), 'en el centro');
  assert.equal(placeOf({ ...box, compass: false }, 290, 10), 'arriba a la derecha');
  assert.equal(placeOf({ ...box, compass: false }, 150, 150), 'en el centro');
  assert.equal(sayZone(mapFile, 4), 'Zona 4 de 11: casilla 4 de nueve');
  assert.equal(sayZone(mapFile, 99), '');
});

test('un archivo que diga un nombre, enlace a algo o no se pueda recorrer no vale', () => {
  const change = (fn) => { const copy = structuredClone(mapFile); fn(copy); return copy; };
  assert.deepEqual(mapPairErrors(mapFile, entry), []);
  assert.equal(mapPairErrors(change((f) => { f.zones[3].say = 'junto al lago'; }), entry).length, 1);
  assert.equal(mapPairErrors(change((f) => { f.alt = 'Un mapa con Los Picos arriba'; }), entry).length, 1);
  assert.deepEqual(mapPairErrors(change((f) => { f.alt = 'Un mapa con Los Picos arriba'; }), { ...entry, told: true }), []);
  assert.equal(mapPairErrors(change((f) => { f.zones.pop(); }), entry).length, 1);
  for (const bad of [(f) => { f.zones[0].name = 'Roca'; }, (f) => { f.zones[0].d = 'M0,0c1,1Z'; }, (f) => { f.zones[0].to = [1, 2]; }, (f) => { f.zones[1].n = 1; }, (f) => { for (const z of f.zones) z.to = [0, 0, 0, 0]; }, (f) => { f.under = '<text>Roca</text>'; }]) assert.ok(mapFileErrors(change(bad)).length);
  assert.ok(mapFileErrors(null).length && mapFileErrors({}).length);
  assert.deepEqual(layerErrors('<g fill="none"><path d="M0 0h5"/></g>'), []);
  for (const bad of ['<script>1</script>', '<path onclick="x()"/>', '<!-- Aragón -->', '<path id="aragon"/>', '<use href="https://x.es/a.svg#b1"/>', '<path fill="url(https://x.es)"/>', '<g class="lago"/>', '<path d="M0 0"/>Aragón', '<title>x</title>', undefined]) assert.ok(layerErrors(bad).length, String(bad));
  assert.throws(() => parseOutline('M0,0L5,x'));
});

test('cuántas de tocar: la mitad en una partida solo de mapas', () => {
  assert.deepEqual([1, 5, 10, 20].map(tapShare), [1, 3, 5, 10]);
  assert.equal(wantsTap([]), true);
  const served = [];
  for (let i = 0; i < 40; i += 1) served.push(wantsTap(served.slice(-9)) ? 'tap' : 'multiple');
  assert.ok(Math.abs(served.filter((t) => t === 'tap').length - 20) <= 2, served.join());
});

test('validador: las de tocar van en su archivo y con su mapa', () => {
  const mapOf = (id) => mapCatalog[id] ?? null;
  const pack = { id: 'alfa', questions: makeMapQuestions('alfa') };
  const ok = validateMapPack(pack, 'alfa', mapOf);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.valid.length, 40);
  assert.match(validateMapPack(pack, 'alfa', mapOf, { maps: true }).errors[0], /hay 10 de tocar, el mínimo es 50/);
  const amount = (n) => validateMapPack({ id: 'alfa', questions: makeMapQuestions('alfa', { 1: n, 2: n, 3: n, 4: n }) }, 'alfa', mapOf, { maps: true }).errors.filter((error) => error.includes('mínimo')).length;
  assert.deepEqual([49, 50, 51, 99].map(amount), [4, 0, 0, 0], 'en un planeta de mapas, 50 por dificultad es el mínimo, no el tope');
  const bad = (change) => validateMapPack({ id: 'alfa', questions: [{ ...makeMapQuestions('alfa', { 1: 1 })[0], ...change }] }, 'alfa', mapOf);
  for (const change of [{ map: 'otro' }, { a: ['mar'] }, { id: 'alfa-1-301' }, { t: 'multiple' }, { img: 'dibujo:gato' }, { x: '' }, { d: 2 }]) {
    const { errors, valid } = bad(change);
    assert.ok(errors.length, JSON.stringify(change));
    assert.equal(valid.length, 0);
  }
  assert.equal(kindOfPack(pack), 'maps');
  assert.ok(validateFormatPack(pack, 'alfa', () => true).valid.length === 0 && validateSoundPack(pack, 'alfa', () => true, () => true).valid.length === 0);
});

test('validador: en un planeta de mapas las de elegir también son 50 como mínimo; en Banderas siguen siendo 100 justas', () => {
  const pack = (n) => ({ id: 'alfa', questions: [1, 2, 3, 4].flatMap((d) => Array.from({ length: n }, (_, i) => ({ id: `alfa-${d}-${String(i + 1).padStart(3, '0')}`, d, t: 'multiple', q: `¿Qué se ve en el plano número ${i + 1}?`, img: `plano:${d}-${i}`, alt: 'Un plano con cuatro letras.', o: ['La A', 'La B', 'La C', 'La D'], a: i % 4, x: 'Hay que mirar el plano despacio.' }))) });
  const errors = (n, options) => validateImagePack(pack(n), 'alfa', () => true, options).errors.length;
  assert.deepEqual([49, 50, 100].map((n) => errors(n, { imageOnly: true, maps: true })), [4, 0, 0]);
  assert.deepEqual([50, 99, 100].map((n) => errors(n, { imageOnly: true })), [4, 4, 0]);
});

test('un paquete de profe con una de tocar se valida con los mapas que hay; sin mapas, lo dice', () => {
  const catalog = new Map([[MAP_ID, { ...entry, src: 'x' }]]);
  const result = validateQuestion({ ...good(), o: null }, undefined, undefined, (raw, errors) => checkTap(raw, catalog, errors));
  assert.deepEqual([result.ok, result.value.map, result.value.a, result.value.o], [true, MAP_ID, ['lago'], undefined]);
  assert.deepEqual(validateQuestion(good()).errors.map((error) => error.field), ['map']);
});

test('lista cerrada de mapas: claves limpias, nombres y dificultades', () => {
  assert.ok(Object.keys(MAPS).length >= 81);
  for (const [id, m] of Object.entries(MAPS)) {
    assert.equal(id, slug(id));
    const keys = Object.keys(m.zones);
    assert.ok(keys.length >= 2 && keys.length <= 60, `${id}: ${keys.length} zonas`);
    assert.equal(new Set(Object.values(m.zones)).size, keys.length, `${id}: nombres repetidos`);
    for (const key of [...keys, ...(m.points ?? [])]) assert.match(key, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${id}: ${key}`);
    assert.ok(m.name && m.what && m.d.length && m.d.every((d) => [1, 2, 3, 4].includes(d)) && typeof m.compass === 'boolean', id);
  }
});
