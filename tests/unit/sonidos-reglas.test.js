// Preguntas con sonido (docs/SONIDO.md): el archivo de los planetas, el WAV de los profes byte a byte, los topes y la migración 490.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { LEAD_EXTRA_MS, knowsSounds, leadFor, soundCap, supportsSounds, textWithSound } from '../../shared/sounds.js';
import { kindOfPack, validateSoundPack } from '../../tools/validate-packs.mjs';
import { AUDIO_LIMITS, cleanSound, wavHeader } from '../../server/lib/audio.js';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { isSpecial, mixFormats, spreadFormats } from '../../server/services/questions.js';
import { validateQuestion } from '../../server/services/custom/validate.js';
import { TEST_IMAGES, TEST_SOUNDS, makeSoundQuestions } from '../fixtures/packs.js';
import { samples, wav } from '../sonidos-kit.js';

const silent = { info() {}, warn() {} };

test('capacidad, tope, margen y texto de los informes', () => {
  assert.deepEqual([1, '1', 2, 0, '0', undefined, null, 'x', true].map(supportsSounds), [true, true, true, false, false, false, false, false, false]);
  assert.deepEqual([1, '1', 0, '0', undefined, null, '', 'x', -1].map(knowsSounds), [true, true, true, true, false, false, false, false, false]);
  assert.deepEqual([5, 10, 15, 20].map(soundCap), [1, 2, 3, 4]);
  assert.deepEqual([leadFor(0), leadFor(2000)], [0, 2000 + LEAD_EXTRA_MS]);
  assert.equal(textWithSound({ q: '¿Qué suena?', say: 'Un gallo' }), '¿Qué suena? (se oye: «Un gallo»)');
  assert.equal(textWithSound({ q: '¿Qué suena?' }), '¿Qué suena?');
});

test('topes: el de formatos y el de sonidos van aparte, y una que es las dos cosas cuenta en los dos', () => {
  const list = [
    ...Array.from({ length: 5 }, (_, i) => ({ id: `d${i}`, t: 'write', snd: 'x' })), ...Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, t: 'multiple', snd: 'x' })),
    ...Array.from({ length: 5 }, (_, i) => ({ id: `f${i}`, t: 'match' })), ...Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, t: 'multiple' })),
  ];
  const picked = mixFormats(list, 10, 3, 2);
  assert.deepEqual([picked.length, picked.filter((q) => q.snd).length, picked.filter((q) => q.t !== 'multiple').length], [10, 2, 3]);
  assert.equal(mixFormats(list.slice(0, 12), 10, 3, 2).length, 10, 'si no hay de otras, se completa con las que sobraban');
  const spread = spreadFormats(picked);
  assert.ok(spread.every((q, i) => i === 0 || !isSpecial(q) || !isSpecial(spread[i - 1])), 'nunca dos especiales seguidas');
});

test('archivo de un planeta: valen las buenas de cualquier formato y se dice qué tienen las demás', () => {
  const hasImage = (ref) => ref in TEST_IMAGES, hasSound = (ref) => ref in TEST_SOUNDS;
  const good = makeSoundQuestions('alfa', { 1: 8 }, ['multiple', 'match', 'order', 'write']);
  assert.deepEqual(validateSoundPack({ id: 'alfa', questions: good }, 'alfa', hasImage, hasSound).errors, []);
  assert.equal(kindOfPack({ questions: good }), 'sounds');
  const [first] = good;
  const broken = [
    [{ snd: undefined }, /falta "snd"/], [{ snd: 'ruido:99' }, /no existe el sonido «ruido:99»/], [{ say: '' }, /falta "say"/], [{ say: 'a' }, /entre 2 y 160/],
    [{ say: 'b'.repeat(161) }, /entre 2 y 160/], [{ id: 'alfa-1-201' }, /empiezan en el 301/], [{ img: 'figura:0' }, /"alt"/], [{ otra: 1 }, /desconocidas otra/], [{ a: 7 }, /índice 0-3/],
  ];
  for (const [change, message] of broken) {
    const { errors, valid } = validateSoundPack({ id: 'alfa', questions: [{ ...first, ...change }, good[1]] }, 'alfa', hasImage, hasSound);
    assert.match(errors.join('\n'), message);
    assert.deepEqual(valid, [good[1]], 'la otra vale igual');
  }
  const twice = validateSoundPack({ id: 'alfa', questions: [first, { ...first, id: 'alfa-1-350' }] }, 'alfa', hasImage, hasSound);
  assert.match(twice.errors[0], /duplicada/);
  const tells = validateSoundPack({ id: 'alfa', questions: [{ ...first, q: '¿Dónde canta un gallo?', say: 'Canta un gallo' }] }, 'alfa', hasImage, hasSound);
  assert.match(tells.warnings[0], /ya dice lo que se oye/);
});

/** Un WAV con la cabecera cambiada: `change(buf)` la toca. */
const twisted = (change, ms = 500) => { const buf = Buffer.from(wav(ms)); return change(buf) ?? buf; };
const chunk = (id, data) => { const head = Buffer.alloc(8); head.write(id, 0, 'latin1'); head.writeUInt32LE(data.length, 4); return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]); };
const riff = (...chunks) => { const body = Buffer.concat([Buffer.from('WAVE'), ...chunks]); const head = Buffer.alloc(8); head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body]); };

test('WAV: los buenos se reescriben sin nada más que las muestras', () => {
  const clean = wav(1500);
  assert.deepEqual(cleanSound(clean), { data: clean, ms: 1500 });
  const fmt = wavHeader(0).subarray(20, 36);
  const dirty = riff(chunk('LIST', Buffer.from('INFOIARTProfe Ana García')), chunk('fmt ', fmt), chunk('bext', Buffer.from('<script>1')), chunk('data', samples(1500)), chunk('id3 ', Buffer.from('GPS')));
  assert.deepEqual(cleanSound(dirty), { data: clean, ms: 1500 }, 'ni autor, ni fecha, ni nada pegado');
  assert.equal(cleanSound(wav(200)).ms, 200);
  assert.equal(cleanSound(wav(12_000)).ms, 12_000);
  assert.ok(wav(12_000).length <= AUDIO_LIMITS.maxBytes);
});

test('WAV: lo que no es lo que dice, no entra', () => {
  const cases = {
    sound_format: [
      Buffer.alloc(0), Buffer.from('ID3 esto es un mp3 de verdad, no un wav'), Buffer.from('<html>'), twisted((b) => { b.write('WEBP', 8); }),
      twisted((b) => { b.writeUInt16LE(3, 20); }), twisted((b) => { b.writeUInt16LE(2, 22); }), twisted((b) => { b.writeUInt32LE(44100, 24); }),
      twisted((b) => { b.writeUInt32LE(1, 28); }), twisted((b) => { b.writeUInt16LE(4, 32); }), twisted((b) => { b.writeUInt16LE(8, 34); }), riff(chunk('fmt ', Buffer.alloc(4)), chunk('data', samples(500))),
    ],
    sound_broken: [
      twisted((b) => b.subarray(0, 900)), twisted((b) => Buffer.concat([b, Buffer.from('<script>')])), twisted((b) => { b.writeUInt32LE(0xffffffff, 40); }),
      twisted((b) => { b.writeUInt32LE(0xffffffff, 4); }), twisted((b) => { b.writeUInt32LE(100, 40); }), riff(chunk('data', samples(500))), riff(chunk('fmt ', wavHeader(0).subarray(20, 36))),
      riff(chunk('fmt ', wavHeader(0).subarray(20, 36)), chunk('data', samples(500)), chunk('data', samples(500))), riff(chunk('fmt ', wavHeader(0).subarray(20, 36)), chunk('fmt ', wavHeader(0).subarray(20, 36)), chunk('data', samples(500))),
      riff(chunk('fmt ', wavHeader(0).subarray(20, 36)), chunk('data', Buffer.alloc(8001, 90))),
    ],
    sound_length: [wav(0), wav(199), wav(12_001), wav(30_000)],
    sound_silent: [wav(1000, 0), wav(1000, 100)],
  };
  for (const [reason, list] of Object.entries(cases)) {
    list.forEach((buf, i) => assert.throws(() => cleanSound(buf), (err) => err.code === 'validation' && err.details.reason === reason && err.details.field === 'sound', `${reason} ${i}`));
  }
  // Ningún corte ni byte cambiado de la cabecera tumba el servidor: o vale o da un error de los suyos.
  const good = wav(300);
  for (let at = 0; at < 44; at++) for (const value of [0, 255]) {
    const bad = Buffer.from(good);
    bad[at] = value;
    try { cleanSound(bad); } catch (err) { assert.equal(err.code, 'validation', `byte ${at} = ${value}: ${err.stack}`); }
    assert.throws(() => cleanSound(good.subarray(0, at)), { code: 'validation' });
  }
});

test('pregunta de profe: `say` obligatorio, propuesto con los de la biblioteca, y sin sonido se ignora', () => {
  const base = { d: 1, t: 'multiple', q: '¿Qué animal se oye?', o: ['Gallo', 'Gato', 'Perro', 'Vaca'], a: 0 };
  const check = (ref) => ({ 'voz:hola': { name: 'Hola' }, 'audio:mio': { name: '' } })[ref] ?? { error: 'Ese sonido no vale.' };
  const run = (extra) => { const { value: question, errors } = validateQuestion({ ...base, ...extra }, undefined, check); return { question, errors }; };
  assert.deepEqual([run({ snd: 'voz:hola' }).question.say, run({ snd: 'voz:hola', say: 'Dice hola' }).question.say], ['Hola', 'Dice hola']);
  assert.deepEqual(run({ snd: 'audio:mio', say: '  Un   gallo ' }).question.say, 'Un gallo');
  assert.deepEqual(run({ snd: 'audio:mio' }).errors.map((e) => e.field), ['say']);
  assert.deepEqual(run({ snd: 'audio:mio', say: 'u' }).errors.map((e) => e.field), ['say']);
  assert.deepEqual(run({ snd: 'audio:otro', say: 'Un gallo' }).errors, [{ field: 'snd', message: 'Ese sonido no vale.' }]);
  assert.equal(run({ snd: 7, say: 'Un gallo' }).errors.length, 1);
  for (const empty of [{}, { snd: null }, { snd: '', say: 'Un gallo' }]) assert.deepEqual(Object.keys(run(empty).question).filter((k) => ['snd', 'say'].includes(k)), []);
  const dictation = validateQuestion({ d: 1, t: 'write', q: 'Escribe lo que oigas', kind: 'text', a: 'casa', snd: 'audio:mio', say: 'casa' }, undefined, check);
  assert.deepEqual([dictation.value.snd, dictation.value.say, dictation.value.a], ['audio:mio', 'casa', 'casa']);
});

test('migración 490: no toca lo que había y repetirla no hace nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  const name = '490_question_sounds';
  await runMigrations(db, { migrations: all.filter((m) => m.name < name), log: silent });
  const user = Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES ('Profe', 'profe', 'x', 'x', 3, 'lumi', 'basico', 'galaxia', 'novato', 0, 0, 0)`).run().lastInsertRowid);
  const pack = Number(db.prepare("INSERT INTO custom_packs (user_id, name, created_at, updated_at) VALUES (?, 'Ríos', 5, 6)").run(user).lastInsertRowid);
  db.prepare("INSERT INTO custom_questions (pack_id, d, t, q, a, extra, created_at, updated_at) VALUES (?, 1, 'write', 'q', 'null', '{\"a\":\"casa\"}', 0, 0)").run(pack);
  const before = db.prepare('SELECT * FROM custom_questions').all();
  assert.deepEqual((await runMigrations(db, { migrations: all, log: silent })).filter((m) => m === name), [name]);
  assert.deepEqual(db.prepare('SELECT * FROM custom_questions').all(), before.map((row) => ({ ...row, snd: null, say: null })));
  all.find((m) => m.name === name).up(db);
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), []);
  db.prepare("INSERT INTO custom_sounds (id, user_id, ms, bytes, created_at, data) VALUES ('a', ?, 1, 1, 0, x'00')").run(user);
  db.prepare('DELETE FROM users WHERE id = ?').run(user);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM custom_sounds').get().n, 0, 'los sonidos se van con la cuenta');
  db.close();
});
