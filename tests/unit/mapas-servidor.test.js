// Tocar el mapa en el servidor (docs/MAPAS.md): cargar el catálogo y las preguntas, pasar de claves a números, corregir y elegir cuántas salen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { answerText, isNewFormat, rightAnswer } from '../../shared/formats.js';
import { cacheControlFor } from '../../server/index.js';
import { distributionCells, distributionOf } from '../../server/lib/answerStats.js';
import { loadMapCatalog } from '../../server/services/maps.js';
import { fiftyRefusal, formatCap, mixFormats } from '../../server/services/questions.js';
import { csvToQuestions } from '../../server/services/custom/csv.js';
import { MAP_NAME, makeMapQuestions, mapCatalog, writeMaps } from '../fixtures/maps.js';
import { createTestContext } from '../helpers.js';
import { MAP_PACKS, assertNoNames, isTap } from '../mapas-kit.js';

async function context(t, opts = {}) {
  const tc = await createTestContext({ packs: MAP_PACKS, ...opts });
  t.after(() => tc.close());
  return tc;
}
const isCards = (q) => isNewFormat(q.t) && !isTap(q);

test('catálogo: se saltan con aviso los mapas mal hechos o sin su archivo; sin maps.json, vacío y sin quejas', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-mapas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [content, pub] = [join(dir, 'content'), join(dir, 'public')], warnings = [];
  mkdirSync(content);
  const load = () => loadMapCatalog(content, pub, { warn: (m) => warnings.push(m) });
  assert.equal(load().size, 0);
  assert.deepEqual(warnings, []);
  writeMaps({ contentDir: content, publicDir: pub });
  const good = mapCatalog.cuadro, other = (patch) => ({ ...good, ...patch });
  writeFileSync(join(content, 'maps.json'), JSON.stringify({
    bueno: good, 'Mal Nombre': good, fuera: other({ f: '../../etc/passwd' }), falta: other({ f: 'aaaaaaaaaaaa.json' }), sinancho: other({ w: 0 }), pocas: other({ zones: { a: { n: 1, name: 'A', x: 1, y: 1 } } }),
    repes: other({ zones: { a: { n: 1, name: 'A', x: 1, y: 1 }, b: { n: 1, name: 'B', x: 1, y: 1 } } }), puntos: other({ points: { p: [1] } }), nada: null,
  }));
  assert.deepEqual([...load().keys()], ['bueno']);
  assert.equal(warnings.length, 8);
  writeFileSync(join(content, 'maps.json'), '{roto');
  assert.equal(load().size, 0);
  assert.match(warnings.at(-1), /no se ha podido leer/);
});

test('planetas: cada uno con sus preguntas de tocar; sin el archivo del mapa se juega con las demás', async (t) => {
  const { services } = await context(t);
  const count = (id, want) => services.packs.get(id).questions.filter(want).length;
  assert.deepEqual([count('alfa', isTap), count('beta', isTap), count('rumbo', isTap)], [40, 0, 40]);
  assert.deepEqual(['alfa', 'rumbo'].map((id) => services.packs.get(id).maps), [false, true]);
  assert.ok(!('maps' in services.packs.toPublic(services.packs.get('rumbo'))));

  const root = mkdtempSync(join(tmpdir(), 'tg-mapas-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { writeContentDir } = await import('../fixtures/packs.js');
  const { loadPacks } = await import('../../server/services/packs.js');
  const dir = writeContentDir(join(root, 'content'), [{ id: 'alfa', mapQuestions: [...makeMapQuestions('alfa'), { ...makeMapQuestions('alfa')[0], id: 'alfa-1-450', q: 'Toca una que no está.', a: ['atlantida'] }] }]);
  const warnings = [], log = { warn: (m) => warnings.push(m) };
  assert.equal(loadPacks(dir, log, join(root, 'public')).packs[0].questions.length, 440);
  assert.match(warnings.join(), /40 de 41 preguntas de tocar el mapa valen.*atlantida/);
  unlinkSync(join(root, 'public', 'maps', MAP_NAME));
  assert.equal(loadPacks(dir, log, join(root, 'public')).packs[0].questions.length, 400);
});

test('lo que viaja: el mapa con números, sin claves, sin nombres y sin cuántas valen; las demás preguntas, map: null', async (t) => {
  const { services: { questions, packs } } = await context(t);
  const all = packs.get('alfa').questions;
  const tap = all.find((q) => isTap(q) && q.a.length === 2), pinned = all.find((q) => isTap(q) && q.pin);
  const { question, key } = questions.toPublicQuestion(tap);
  assert.deepEqual(Object.keys(question).sort(), ['d', 'id', 'image', 'map', 'optionImages', 'options', 'packId', 'q', 'sound', 't']);
  assert.deepEqual([question.options, question.image, question.optionImages, question.map], [null, null, null, { src: `/maps/${MAP_NAME}`, w: 500, h: 450, pin: null }]);
  assert.deepEqual(key, { id: tap.id, t: 'tap', order: null, correct: [1, 7] });
  assert.deepEqual(questions.toPublicQuestion(pinned).question.map.pin, { x: 100, y: 50, look: 'e' });
  for (const q of all.filter(isTap)) assertNoNames(questions.toPublicQuestion(q).question, q.id);
  assert.equal(questions.toPublicQuestion(all[0]).question.map, null);

  // Corregir: vale cualquiera de las dos, y solo se nombran las que valían y la tocada.
  assert.deepEqual([7, 1, 2, null].map((n) => { const r = questions.checkAnswer(tap, key, n); return [r.correct, r.share, r.near, r.answered, r.answer]; }), [[true, 1, false, true, 7], [true, 1, false, true, 1], [false, 0, false, true, 2], [false, 0, false, false, null]]);
  assert.deepEqual(questions.reveal(tap, key, { answers: [2, 2, null] }), { correctAnswer: [1, 7], explanation: tap.x, texts: { 1: 'Roca', 2: 'Prado', 7: 'Duna' } });
  for (const bad of [0, 12, 1.5, -1, '1', 'roca', true, [1], {}, NaN, 1e30]) assert.throws(() => questions.checkAnswer(tap, key, bad), { code: 'validation' }, String(bad));
  assert.deepEqual([questions.originalAnswer(null, 2, tap), questions.originalAnswer(null, null, tap), questions.originalAnswer(null, 2)], ['prado', null, 2]);
  assert.throws(() => questions.fiftyFifty(tap, key), /unir, ordenar, escribir o tocar/);
  assert.match(fiftyRefusal('truefalse'), /verdadero o falso/);
});

test('un mapa que ya no está: se enseña la pregunta sin él y no se puede contestar', async (t) => {
  const { services: { questions, maps } } = await context(t);
  const gone = { id: 'x', t: 'tap', q: 'Toca.', map: 'retirado', a: ['roca'], pin: 'esquina', packId: 'alfa', d: 1, x: '' };
  const { question, key } = questions.toPublicQuestion(gone);
  assert.deepEqual([question.map, key.correct, maps.isGone(gone)], [{ src: null, w: null, h: null, pin: null }, [], true]);
  assert.throws(() => questions.checkAnswer(gone, key, 1), { code: 'validation' });
  assert.equal(questions.checkAnswer(gone, key, null).correct, false);
  assert.deepEqual([maps.isGone({ ...gone, map: 'cuadro' }), maps.isGone({ ...gone, map: 'cuadro', a: ['atlantida'] }), maps.isGone({ t: 'multiple' })], [false, true, false]);
  for (const map of ['__proto__', 'constructor', null, 5]) assert.equal(maps.isGone({ ...gone, map }), true);
  assert.equal(maps.isGone({ ...gone, map: 'cuadro', a: ['constructor'] }), true);
});

test('guardar y volver a enseñar: con claves en la base y números en la pantalla', async (t) => {
  const { services: { questions, images, packs } } = await context(t);
  const q = packs.get('alfa').questions.find((x) => isTap(x) && x.pin);
  const { question } = questions.toPublicQuestion(q);
  const saved = JSON.parse(JSON.stringify(images.stored(question, q)));
  assert.deepEqual([saved.map, saved.pin, saved.look, saved.image], ['cuadro', 'esquina', 'e', undefined]);
  assert.deepEqual({ ...images.present(saved) }, { ...question });
  assert.equal(images.present({ t: 'multiple', q: 'De antes.' }).map, null);
  assert.deepEqual(images.preload(q), [`/maps/${MAP_NAME}`]);
});

test('reparto para el profe y para el CSV', async (t) => {
  const { services: { maps, packs } } = await context(t);
  const q = packs.get('alfa').questions.find((x) => isTap(x) && x.a.length === 2);
  const distribution = distributionOf(q, ['prado', 'duna', null, 'prado', 'borrada', 'roca', null], maps);
  assert.deepEqual(distribution, { kind: 'zones', none: 2, zones: [
    { n: 2, name: 'Prado', count: 2, right: false }, { n: 7, name: 'Duna', count: 1, right: true },
    { n: 1, name: 'Roca', count: 1, right: true }, { n: null, name: 'Un sitio que ya no está', count: 1, right: false },
  ] });
  assert.deepEqual(distributionCells(q, distribution)[0], ['Fallo: Prado', 2]);
  assert.equal(answerText(maps.named(q), rightAnswer(q)), 'Roca o Duna');
  assert.deepEqual(distributionOf(q, ['prado', null]), { zones: [['prado', 1]], none: 1 });
});

test('cuántas salen: mitad y mitad en un planeta de mapas; en los demás, dentro del tope de los formatos; según el nivel', async (t) => {
  const { services: { questions } } = await context(t);
  const pick = (opts) => questions.pickQuestions({ packIds: ['rumbo'], difficulty: 1, count: 10, formats: 2, ...opts });
  const count = (list, want) => list.filter(want).length;
  for (let i = 0; i < 25; i++) {
    const own = pick();
    assert.deepEqual([own.length, count(own, isTap)], [10, 5]);
    assert.ok(count(own, isCards) <= formatCap(10) && own.every((q, n) => !n || !isCards(q) || !isCards(own[n - 1])));
    const mixed = pick({ packIds: ['alfa', 'rumbo'] });
    assert.ok(mixed.length === 10 && count(mixed, (q) => isNewFormat(q.t)) <= 3);
    for (const formats of [1, true]) { const old = pick({ formats }); assert.ok(old.length === 10 && !old.some(isTap) && count(old, isCards) <= 3); }
    assert.ok(!pick({ formats: 0 }).some((q) => isNewFormat(q.t)));
    assert.ok(!pick({ cards: false }).some(isCards));
    assert.deepEqual([isTap(pick({ count: 1, own: 1 })[0]), isTap(pick({ count: 1, own: 0 })[0])], [true, false]);
  }
  const few = pick({ count: 130 }); // hay 10 de tocar, 10 de tarjetas (las que llevan dibujo) y 100 de elegir
  assert.deepEqual([few.length, count(few, isTap), new Set(few.map((q) => q.id)).size], [120, 10, 120]);
  assert.deepEqual(pick({ seed: 'x' }), pick({ seed: 'x' }));
});

test('mixFormats: si faltan de un tipo se completa con las otras, sin pasarse de tarjetas mientras se pueda', () => {
  const list = (t, n) => Array.from({ length: n }, (_, i) => ({ id: `${t}${i}`, t }));
  const types = (picked) => picked.reduce((all, { t }) => ({ ...all, [t]: (all[t] ?? 0) + 1 }), {});
  assert.deepEqual(types(mixFormats([...list('tap', 20), ...list('multiple', 20)], 10, 3, 2, 5)), { tap: 5, multiple: 5 });
  assert.deepEqual(types(mixFormats([...list('match', 9), ...list('multiple', 20), ...list('tap', 1)], 10, 3, 2, 5)), { match: 3, multiple: 6, tap: 1 });
  assert.deepEqual(types(mixFormats([...list('tap', 20), ...list('multiple', 1)], 10, 3, 2, 5)), { tap: 9, multiple: 1 });
});

test('CSV de paquete: «tocar» y «mapa» son de tocar el mapa', () => {
  const head = 'dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion\n';
  const rows = csvToQuestions(`${head}1;tocar;Toca Aragón;mapa: espana-comunidades;;;;aragon;x\n1;Mapa;b;mapa: m;zona: z;;;;\n1;tocar el mapa;c;;;;;;\n1;vf;El sol sale.;;;;;verdadero;x\n`);
  assert.deepEqual(rows.map((row) => [row.error, row.question.t]), [[undefined, 'tap'], [undefined, 'tap'], [undefined, 'tap'], [undefined, 'truefalse']]);
  assert.deepEqual([rows[0].question.map, rows[0].question.a], ['espana-comunidades', ['aragon']]);
});

test('caché: el nombre del mapa es un hash, así que no cambia nunca; en desarrollo se revalida', () => {
  assert.match(cacheControlFor('/x/public/maps/0123456789ab.json', true), /immutable/);
  assert.equal(cacheControlFor('/x/public/maps/0123456789ab.json', false), 'no-cache');
  assert.equal(cacheControlFor('/x/public/maps/otro.json', true), 'no-cache');
});
