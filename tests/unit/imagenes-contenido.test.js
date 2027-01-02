// Preguntas con imagen del contenido (docs/IMAGENES.md §2): validador, carga junto a las de texto, servicio de imágenes y migración 450.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { loadPacks } from '../../server/services/packs.js';
import { IMAGE_LIMITS, REAL_PHOTOS, validateImagePack } from '../../tools/validate-packs.mjs';
import { createTestContext, writeContentDir } from '../helpers.js';
import { TEST_IMAGES, makeImageQuestions } from '../fixtures/packs.js';
import { assertPictures, publicDir } from '../imagenes-kit.js';

const silent = { info() {}, warn() {}, error() {}, debug() {} };
const hasImage = (ref) => ref in TEST_IMAGES;
const clone = (value) => JSON.parse(JSON.stringify(value));
/** Errores al cambiar una pregunta (la 101 lleva `img`; la 102, `oi`) de un paquete que estaba bien. */
function problemsWith(change, n = 0) {
  const questions = clone(makeImageQuestions('alfa'));
  change(questions[n], questions);
  return validateImagePack({ id: 'alfa', questions }, 'alfa', hasImage).errors.map((e) => e.replace(/^\[\d+\] [\w-]+: /, ''));
}

test('validador de imágenes: un paquete correcto, y cada cosa que puede estar mal', () => {
  assert.deepEqual(problemsWith(() => {}), []);
  assert.match(problemsWith((q) => { q.img = 'figura:999'; })[0], /no existe la imagen «figura:999»/);
  assert.match(problemsWith((q) => { delete q.alt; })[0], /hace falta "alt"/);
  assert.match(problemsWith((q) => { q.alt = 'ay'; })[0], /entre 4 y 120/);
  assert.match(problemsWith((q) => { delete q.img; delete q.alt; })[0], /ninguna imagen/);
  assert.match(problemsWith((q) => { q.id = 'alfa-1-099'; })[0], /empiezan en el 101/);
  assert.match(problemsWith((q) => { q.pista = 'es la B'; })[0], /claves desconocidas pista/);
  assert.match(problemsWith((q) => { q.oi = q.oi.slice(1); }, 1)[0], /exactamente 4 imágenes/);
  assert.match(problemsWith((q) => { q.oi[1] = q.oi[0]; }, 1)[0], /repetidas/);
  assert.match(problemsWith((q) => { delete q.o; }, 1)[0], /4 opciones/);
  assert.match(problemsWith((q) => { q.t = 'truefalse'; q.a = true; delete q.o; }, 1)[0], /solo vale en "multiple"/);
  assert.match(problemsWith((q, all) => { all.splice(0, 5); })[0], /hay 25 preguntas con imagen, el mínimo es 30/);
  assert.match(problemsWith((q, all) => { for (const other of all.slice(0, 10)) { other.t = 'truefalse'; other.a = true; delete other.o; delete other.oi; other.img = 'figura:1'; other.alt = 'Una figura'; } })[0], /10 de verdadero\/falso de 30/);
  // El mismo enunciado vale con otra imagen, pero no con la misma.
  const same = (img) => (q, all) => { all[2].q = q.q; all[2].img = img ?? q.img; };
  assert.deepEqual(problemsWith(same('figura:7')), []);
  assert.match(problemsWith(same())[0], /duplicada de alfa-1-101/);
  // Fotos de verdad: no se mezclan con dibujos en las respuestas, y del 701 en adelante solo van ellas.
  const withPhotos = (change) => {
    const questions = clone(makeImageQuestions('alfa'));
    change(questions);
    return validateImagePack({ id: 'alfa', questions }, 'alfa', () => true).errors.join();
  };
  assert.match(withPhotos((all) => { all[1].oi[0] = 'real:0a1b2c3d'; }), /mezcla fotos de verdad con dibujos/);
  assert.equal(withPhotos((all) => { all[1].oi = [1, 2, 3, 4].map((n) => `real:0a1b2c3${n}`); all[0].id = 'alfa-1-701'; all[0].img = 'real:0a1b2c3d'; }), '');
  assert.match(withPhotos((all) => { all[0].id = 'alfa-1-701'; }), /solo van las de fotos de verdad/);
  // Las banderas, solo en su planeta.
  const flags = clone(makeImageQuestions('alfa'));
  flags[0].img = 'bandera:it';
  assert.match(validateImagePack({ id: 'alfa', questions: flags }, 'alfa', () => true).errors.join(), /solo van en el planeta Banderas: alfa-1-101/);
  // Un `alt` que da la respuesta es un aviso para quien revisa.
  const told = clone(makeImageQuestions('alfa'));
  told[0].alt = `Se ve ${told[0].o[told[0].a]}`;
  assert.match(validateImagePack({ id: 'alfa', questions: told }, 'alfa', hasImage).warnings.join(), /el "alt" dice la respuesta/);
});

test('planetas: las de imagen se juntan con las 400 de texto; que falte algo no rompe el arranque', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-img-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const images = makeImageQuestions('alfa');
  images[0].img = 'figura:perdida';
  const dir = writeContentDir(join(root, 'a'), [{ id: 'alfa', imageQuestions: images }, { id: 'beta' }, { id: 'dibujos', imageOnly: true }]);
  const load = () => Object.fromEntries(loadPacks(dir, silent).packs.map((p) => [p.id, p.questionCounts]));
  assert.deepEqual(load(), { alfa: { 1: 129, 2: 120, 3: 115, 4: 108 }, beta: { 1: 100, 2: 100, 3: 100, 4: 100 }, dibujos: { 1: 100, 2: 100, 3: 100, 4: 100 } }, 'solo se cae la que no tiene dibujo');

  writeFileSync(join(dir, 'image-questions', 'alfa.json'), '{roto');
  assert.deepEqual(load().alfa, { 1: 100, 2: 100, 3: 100, 4: 100 });
  // Sin images.json todavía: se juega con las de texto, y el planeta de solo imágenes no sale.
  for (const text of ['{roto', '[]', 'null']) {
    writeFileSync(join(dir, 'images.json'), text);
    assert.deepEqual(Object.keys(load()), ['alfa', 'beta'], text);
  }
  rmSync(join(dir, 'images.json'));
  assert.deepEqual(Object.keys(load()), ['alfa', 'beta']);
});

test('servicio de imágenes: opciones y dibujos se barajan juntos, y nada delata la referencia', async (t) => {
  const tc = await createTestContext({ packs: [{ id: 'dibujos', imageOnly: true }], config: { PUBLIC_DIR: publicDir(t) } });
  t.after(() => tc.close());
  const { images, questions, packs } = tc.services;
  let moved = 0;
  for (const q of packs.get('dibujos').questions) {
    const { question, key } = questions.toPublicQuestion(q);
    assertPictures(tc, question, q);
    if (q.oi && key.order.some((from, i) => from !== i)) moved += 1;
    assert.doesNotMatch(JSON.stringify(question), /figura:|"oi"|"img"/);
    // La copia guardada da lo mismo que se enseñó, y la precarga no dice cuál es cada una.
    const { image, optionImages } = question;
    assert.deepEqual(images.present({ id: 1, ...images.copyOf(q, key.order) }), { id: 1, image, optionImages, map: null });
    assert.deepEqual(images.preload(q), [image, ...(optionImages ?? [])].filter(Boolean).map((p) => p.src).sort());
  }
  assert.ok(moved > 100);
  assert.deepEqual(images.present({ q: 'De antes' }), { q: 'De antes', image: null, optionImages: null, map: null });
  assert.deepEqual(images.preload(undefined), []);
  // Una imagen que ya no existe no rompe nada.
  assert.deepEqual(images.fields({ img: 'figura:borrada', alt: 'Un gato', oi: ['x:1', 'foto:no', `foto:${'a'.repeat(32)}`, 'figura:1'] }), {
    image: { src: null, alt: 'Un gato', w: null, h: null },
    optionImages: [...Array(3).fill({ src: null, w: null, h: null }), { src: `/img/q/${TEST_IMAGES['figura:1'].f}`, w: 400, h: 301 }],
    map: null,
  });
});

test('migración 450: solo añade, no toca los datos que había, y repetirla no hace nada', async () => {
  const NAME = '450_question_images';
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = (await loadMigrations()).filter((m) => m.name <= `${NAME}.js`);
  const mine = all.find((m) => m.name.startsWith(NAME));
  await runMigrations(db, { migrations: all.filter((m) => m !== mine), log: silent });
  const user = Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES ('Profe', 'profe', 'x', 'x', 3, 'lumi', 'basico', 'galaxia', 'novato', 0, 0, 0)`).run().lastInsertRowid);
  const pack = Number(db.prepare("INSERT INTO custom_packs (user_id, name, created_at, updated_at) VALUES (?, 'Ríos', 5, 6)").run(user).lastInsertRowid);
  db.prepare("INSERT INTO custom_questions (pack_id, d, t, q, a, created_at, updated_at) VALUES (?, 1, 'truefalse', '¿El Ebro es un río?', 'true', 0, 0)").run(pack);
  const before = db.prepare('SELECT * FROM custom_questions').get();

  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [mine.name]);
  assert.deepEqual(db.prepare('SELECT * FROM custom_questions').get(), { ...before, img: null, alt: null, oi: null });
  assert.doesNotThrow(() => mine.up(db), 'se puede repetir');
  const add = db.prepare("INSERT INTO custom_images (id, user_id, type, w, h, bytes, created_at, data) VALUES (?, ?, ?, 40, 40, 1, 0, x'00')");
  add.run('a', user, 'image/webp');
  assert.throws(() => add.run('b', user, 'image/svg+xml'), /CHECK/);
  db.prepare('DELETE FROM users WHERE id = ?').run(user);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM custom_images').get().n, 0, 'las fotos se van con la cuenta');
  db.close();
});

test('contenido oficial con imagen: los 35 planetas con preguntas de texto, sin errores, numeradas desde el 101 y sin banderas fuera de su planeta', () => {
  const content = fileURLToPath(new URL('../../content/', import.meta.url));
  const images = JSON.parse(readFileSync(join(content, 'images.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(join(content, 'packs.manifest.json'), 'utf8'));
  const files = readdirSync(join(content, 'image-questions'));
  for (const { id } of manifest.packs.filter((p) => !p.imageOnly)) {
    assert.ok(files.includes(`${id}.json`), id);
    const pack = JSON.parse(readFileSync(join(content, 'image-questions', `${id}.json`), 'utf8'));
    assert.deepEqual(validateImagePack(pack, id, (ref) => ref in images).errors, [], id);
    for (const d of [1, 2, 3, 4]) {
      const all = pack.questions.filter((q) => q.d === d).map((q) => Number(q.id.slice(-3)));
      const numbers = all.filter((n) => n < REAL_PHOTOS.firstNumber), photos = all.slice(numbers.length);
      assert.deepEqual(photos, [...new Set(photos)].filter((n) => n >= REAL_PHOTOS.firstNumber).sort((a, b) => a - b), `${id} d${d}: las de fotos, al final y en orden`);
      assert.ok(numbers.length >= (IMAGE_LIMITS.goalIn[id] ?? IMAGE_LIMITS.goal[d]), `${id} d${d}`);
      assert.deepEqual(numbers, numbers.map((_, i) => 101 + i), `${id} d${d}`);
    }
    assert.ok(!pack.questions.some((q) => [q.img, ...(q.oi ?? [])].some((ref) => ref?.startsWith('bandera:'))), id);
  }
});

test('Planeta Banderas: 100 preguntas o más por dificultad, seguidas desde la 001, y ningún otro pregunta por la bandera de un país', () => {
  const content = fileURLToPath(new URL('../../content/', import.meta.url));
  const read = (...path) => JSON.parse(readFileSync(join(content, ...path), 'utf8'));
  const images = read('images.json');
  const { packs } = read('packs.manifest.json');
  assert.deepEqual(packs.filter((p) => p.imageOnly && !p.maps).map((p) => [p.id, p.order, p.unlock]), [['banderas', 23, { type: 'coins', price: 600 }]]);
  assert.ok(!readdirSync(join(content, 'packs')).includes('banderas.json'));
  const pack = read('image-questions', 'banderas.json');
  assert.deepEqual(validateImagePack(pack, 'banderas', (ref) => ref in images, { imageOnly: true }).errors, []);
  for (const d of [1, 2, 3, 4]) {
    const numbers = pack.questions.filter((q) => q.d === d).map((q) => Number(q.id.slice(-3)));
    assert.ok(numbers.length >= 100 && numbers.length <= 200, `d${d}`);
    assert.deepEqual(numbers, numbers.map((_, i) => i + 1), `d${d}`);
  }

  // Las banderas que no son de un país sí pueden estar en otros planetas.
  const others = ['packs', 'image-questions'].flatMap((dir) => readdirSync(join(content, dir)).filter((f) => f !== 'banderas.json').flatMap((f) => read(dir, f).questions));
  const flags = others.filter((q) => /\bbanderas?\b/i.test(q.q));
  const allowed = /playa|bandera azul|cuadros|pirata|calavera|especie bandera|la Luna|banderas diferentes|castillo|a media altura|atletismo|humo|barco parado|sin costa|no tiene costa|Antonio Banderas/i;
  assert.deepEqual(flags.filter((q) => !allowed.test(`${q.q} ${(q.o ?? []).join(' ')} ${q.x}`)).map((q) => `${q.id}: ${q.q}`), []);
});

test('validador: «a y b» es una respuesta trampa, pero no dentro de otras palabras', () => {
  const errorsWith = (option) => problemsWith((q) => { q.o = [option, 'Uno', 'Dos', 'Tres']; });
  for (const option of ['Roja y blanca', 'Antigua y Barbuda', 'Azul, blanca y blanca', 'Está y bien']) assert.deepEqual(errorsWith(option), [], option);
  for (const option of ['a y b', 'La A y B', 'Solo a y b.', 'Todas las anteriores']) assert.notDeepEqual(errorsWith(option), [], option);
});

test('validador: «−5 °C» y «5 °C» son respuestas distintas', () => {
  assert.deepEqual(problemsWith((q) => { q.o = ['5 °C', '−5 °C', '0 °C', '10 °C']; }), []);
});

test('dibujos que se ven grandes y del mismo estilo: grupos de uno o dos y fases de la Luna', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const index = JSON.parse(readFileSync(join(root, 'content/images.json'), 'utf8'));
  for (const [ref, { w }] of Object.entries(index)) {
    if (!ref.startsWith('contar:') || !ref.includes('+')) continue;
    const groups = ref.slice(7).split('+').map((g) => Number(g.split(':')[0]));
    // cada dibujo mide 100: con pocos por grupo, casi todo el ancho es dibujo y no recuadro vacío
    if (groups.every((n) => n <= 2)) assert.ok(groups.reduce((a, b) => a + b) * 100 / w > 0.55, `${ref}: demasiado hueco (${w} de ancho)`);
  }
  const dir = join(root, 'content/image-questions');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    for (const q of JSON.parse(readFileSync(join(dir, f), 'utf8')).questions) {
      if (q.oi?.filter((r) => r.startsWith('luna:')).length > 0) assert.ok(!q.oi.some((r) => /^dibujo:(luna|cuarto|gibosa)/.test(r)), `${q.id} mezcla dos estilos de Luna y así se adivina`);
    }
  }
});
