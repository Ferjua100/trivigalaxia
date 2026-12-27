// Dificultad Experto (d = 4, decisión del dueño) y fusión de las preguntas nuevas: contrato compartido,
// puntos, validador de planetas, herramienta de fusión, contenido oficial y servicios que guardan la dificultad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ADAPTIVE, DIFFICULTIES, DIFFICULTY_AUTO, DIFFICULTY_IDS, ECONOMY, GRADES, MAX_DIFFICULTY, MAX_GRADE_DIFFICULTY,
  SCORING, gradeToDifficulty, pointsForAnswer,
} from '../../shared/constants.js';
import { EXTRA_TEXT, LIMITS, validatePack } from '../../tools/validate-packs.mjs';
import { mergePack, renderPack, formatQuestion } from '../../tools/merge-new-questions.mjs';
import { loadPacks } from '../../server/services/packs.js';
import { isNewFormat } from '../../shared/formats.js';
import { createTestContext, makeQuestions } from '../helpers.js';

const CONTENT = fileURLToPath(new URL('../../content/', import.meta.url));
const silent = { warn() {}, info() {} };

test('Experto en el contrato: d = 4, 20 s, ×2,5, icono propio, y nadie empieza en él por su curso', () => {
  assert.deepEqual(DIFFICULTY_IDS, [1, 2, 3, 4]);
  assert.equal(MAX_DIFFICULTY, 4);
  assert.equal(MAX_GRADE_DIFFICULTY, 3);
  const e = DIFFICULTIES[4];
  assert.deepEqual({ ...e, icon: undefined }, { id: 4, key: 'experto', name: 'Experto', grades: 'Para retarse (más allá de 6.º)', ages: '11+ y adultos', seconds: 20, mult: 2.5, icon: undefined });
  assert.ok(e.icon && !Object.values(DIFFICULTIES).slice(0, 3).some((d) => d.icon === e.icon), 'icono propio');
  assert.ok(e.mult > DIFFICULTIES[3].mult, 'Experto premia más que Difícil');
  assert.deepEqual(GRADES.map(gradeToDifficulty), [1, 1, 2, 2, 3, 3], 'gradeToDifficulty no cambia: nunca 4');
  assert.equal(DIFFICULTY_AUTO, 'auto');
  assert.deepEqual(ADAPTIVE, { upAfterCorrect: 3, downAfterWrong: 2 });
});

test('puntos con el multiplicador de Experto (×2,5)', () => {
  assert.equal(SCORING.base, 100);
  assert.equal(pointsForAnswer({ difficulty: 4, remainingRatio: 0, streak: 1 }), 250);
  assert.equal(pointsForAnswer({ difficulty: 4, remainingRatio: 1, streak: 1 }), 375);
  assert.equal(pointsForAnswer({ difficulty: 4, remainingRatio: 0.5, streak: 1 }), 313); // 250 × 1,25 = 312,5
  assert.equal(pointsForAnswer({ difficulty: 4, remainingRatio: 1, streak: 3 }), 413); // combo +10 %: 375 × 1,1
  assert.equal(pointsForAnswer({ difficulty: 4, remainingRatio: 1, streak: 50 }), 563); // combo máx. +50 %
  assert.equal(pointsForAnswer({ difficulty: 4, remainingRatio: 1, streak: 1, doublePoints: true }), 750);
  // Siempre por encima de Difícil en las mismas condiciones.
  for (const ratio of [0, 0.3, 1]) for (const streak of [1, 4, 9]) {
    assert.ok(pointsForAnswer({ difficulty: 4, remainingRatio: ratio, streak }) > pointsForAnswer({ difficulty: 3, remainingRatio: ratio, streak }));
  }
  // Monedas y XP por acierto (servidor: Math.round(base × mult)).
  assert.deepEqual([Math.round(ECONOMY.coinsPerCorrect * 2.5), Math.round(ECONOMY.xpPerCorrect * 2.5)], [8, 25]);
});

// ───────────────────────── validador ─────────────────────────

const errorsOf = (questions, id = 'alfa') => validatePack({ id, questions }, id).errors;

test('validador: 4 dificultades, 100 de cada una e ids con [1-4]', () => {
  assert.equal(LIMITS.perDifficulty, 100);
  const good = makeQuestions('alfa');
  assert.equal(good.length, 400);
  assert.deepEqual(errorsOf(good), []);
  assert.deepEqual(validatePack({ id: 'alfa', questions: good }, 'alfa').warnings, []);
  // Falta una de Experto.
  assert.ok(errorsOf(good.filter((q) => q.id !== 'alfa-4-100')).some((e) => /dificultad 4: hay 99 preguntas, deben ser 100/.test(e)));
  // Las de más van desde el 601: del 101 al 600 son de las que llevan imagen, tarjetas, sonido…
  const plus = (n) => [...good, { ...good.find((q) => q.id === 'alfa-4-100'), id: `alfa-4-${n}`, q: '¿Una pregunta de más?' }];
  assert.equal(EXTRA_TEXT.firstNumber, 601);
  assert.deepEqual(errorsOf(plus(601)), []);
  assert.ok(errorsOf(plus(101)).some((e) => /dificultad 4: hay 101 preguntas, deben ser 100/.test(e)));
  // d = 5 no existe; id con -5- tampoco.
  const five = good.map((q) => (q.id === 'alfa-4-100' ? { ...q, d: 5, id: 'alfa-5-100' } : q));
  const errs = errorsOf(five);
  assert.ok(errs.some((e) => /"d" debe ser 1, 2, 3 o 4/.test(e)), errs.join('\n'));
  assert.ok(errs.some((e) => /id debe ser/.test(e)));
  // El id tiene que coincidir con su dificultad.
  assert.ok(errorsOf(good.map((q) => (q.id === 'alfa-4-050' ? { ...q, d: 3 } : q))).some((e) => /no coincide con la dificultad d=3/.test(e)));
});

test('validador: entre el 12 y el 28 % de verdadero/falso en cada dificultad, mezclando verdaderas y falsas', () => {
  assert.deepEqual([LIMITS.minTrueFalseShare, LIMITS.maxTrueFalseShare], [0.12, 0.28]);
  const base = makeQuestions('alfa'); // 20 de verdadero/falso por dificultad (n = 1..20)
  const asMultiple = (q, n) => ({ id: q.id, d: q.d, t: 'multiple', q: `${q.q} (${n})`, o: [`Correcta ${n}`, `Falsa ${n}a`, `Falsa ${n}b`, `Falsa ${n}c`], a: n % 4 === 0 ? 0 : n % 4, x: q.x });
  const fix = (o) => ({ ...o, o: o.o.map((_, i) => (i === o.a ? o.o[0] : i === 0 ? o.o[o.a] : o.o[i])) });
  // Solo 11 de verdadero/falso en Experto (11 %): no vale. Con 12 (12 %) sí.
  const withTf = (count) => base.map((q) => {
    const n = Number(q.id.slice(-3));
    return q.d === 4 && q.t === 'truefalse' && n > count ? fix(asMultiple(q, n)) : q;
  });
  assert.ok(errorsOf(withTf(11)).some((e) => /dificultad 4: 11 de verdadero\/falso de 100 \(11 %/.test(e)));
  assert.deepEqual(errorsOf(withTf(12)), []);
  // 29 % es demasiado; 28 %, el máximo.
  const withMoreTf = (count) => base.map((q) => {
    const n = Number(q.id.slice(-3));
    return q.d === 2 && q.t === 'multiple' && n <= count ? { id: q.id, d: 2, t: 'truefalse', q: `${q.q} (vf)`, a: n % 2 === 0, x: q.x } : q;
  });
  assert.ok(errorsOf(withMoreTf(29)).some((e) => /dificultad 2: 29 de verdadero\/falso/.test(e)));
  assert.deepEqual(errorsOf(withMoreTf(28)), []);
  // Todas verdaderas: no vale.
  const allTrue = base.map((q) => (q.d === 4 && q.t === 'truefalse' ? { ...q, a: true } : q));
  assert.ok(errorsOf(allTrue).some((e) => /dificultad 4: los verdadero\/falso deben mezclar/.test(e)));
});

// ───────────────────────── herramienta de fusión ─────────────────────────

function smallPack() {
  // Un planeta «de antes»: 3 dificultades de 2 preguntas (la fusión no valida cuotas; eso lo hace validatePack aparte).
  return {
    id: 'zeta',
    questions: [
      { id: 'zeta-1-001', d: 1, t: 'truefalse', q: 'La nieve es fría.', a: true, x: 'Está hecha de hielo.' },
      { id: 'zeta-1-002', d: 1, t: 'multiple', q: '¿Cuántas patas tiene un gato?', o: ['Dos', 'Cuatro', 'Seis', 'Ocho'], a: 1, x: 'Los gatos son cuadrúpedos.' },
      { id: 'zeta-2-001', d: 2, t: 'truefalse', q: 'El Sol es un planeta.', a: false, x: 'Es una estrella.' },
      { id: 'zeta-2-002', d: 2, t: 'multiple', q: '¿Cuál es el río más largo de España?', o: ['Ebro', 'Tajo', 'Duero', 'Miño'], a: 1, x: 'El Tajo, con más de 1000 km.' },
      { id: 'zeta-3-001', d: 3, t: 'truefalse', q: 'El agua hierve a 100 ºC al nivel del mar.', a: true, x: 'A esa presión, sí.' },
    ],
  };
}

test('fusión: continúa la numeración por dificultad, no toca las de antes y añade Experto desde el 001', () => {
  const pack = smallPack();
  const incoming = {
    1: [{ d: 1, t: 'truefalse', q: 'Los peces viven en el agua.', a: true, x: 'Respiran con branquias.' }],
    3: [{ d: 3, t: 'multiple', q: '¿Cuánto es 12 × 12?', o: ['124', '144', '142', '122'], a: 1, x: '12 × 12 = 144.' }],
    4: [
      { d: 4, t: 'multiple', q: '¿Cuánto es (−2) elevado a 3?', o: ['8', '−8', '6', '−6'], a: 1, x: '(−2) × (−2) × (−2) = −8.' },
      { d: 4, t: 'truefalse', q: 'El cuadrado de un número nunca es negativo.', a: true, x: 'Dos factores con el mismo signo dan positivo.' },
    ],
  };
  const { pack: merged, added, skipped } = mergePack(pack, incoming);
  assert.deepEqual(added, { 1: 1, 2: 0, 3: 1, 4: 2 });
  assert.deepEqual(skipped, []);
  assert.deepEqual(merged.questions.map((q) => q.id), ['zeta-1-001', 'zeta-1-002', 'zeta-1-003', 'zeta-2-001', 'zeta-2-002', 'zeta-3-001', 'zeta-3-002', 'zeta-4-001', 'zeta-4-002']);
  for (const old of pack.questions) assert.deepEqual(merged.questions.find((q) => q.id === old.id), old, `${old.id} no cambia`);
  assert.deepEqual(Object.keys(merged.questions.find((q) => q.id === 'zeta-4-001')), ['id', 'd', 't', 'q', 'o', 'a', 'x'], 'el id va primero');

  // Idempotente: lo que ya está no se vuelve a añadir.
  const again = mergePack(merged, incoming);
  assert.deepEqual(again.added, { 1: 0, 2: 0, 3: 0, 4: 0 });
  assert.equal(again.skipped.length, 4);
  assert.deepEqual(again.pack, merged);

  // Errores: dificultad que no cuadra con su archivo, o pregunta nueva que ya trae id.
  assert.throws(() => mergePack(pack, { 4: [{ ...incoming[4][0], d: 3 }] }), /d4\.json dice d=3/);
  assert.throws(() => mergePack(pack, { 4: [{ id: 'zeta-4-009', ...incoming[4][0] }] }), /no llevan id/);
});

test('fusión: el archivo conserva byte a byte las líneas de antes y una pregunta por línea', () => {
  const pack = smallPack();
  // Estilo con línea en blanco entre dificultades, como la mayoría de los planetas.
  const lines = pack.questions.map((q) => `  ${formatQuestion(q)}`);
  const original = `{ "id": "zeta", "questions": [\n${lines.slice(0, 2).join(',\n')},\n\n${lines.slice(2, 4).join(',\n')},\n\n${lines[4]}\n] }\n`;
  assert.equal(renderPack(original, pack), original, 'sin cambios, el texto es idéntico');
  const { pack: merged } = mergePack(pack, { 4: [{ d: 4, t: 'truefalse', q: 'Hay infinitos números primos.', a: true, x: 'Lo demostró Euclides.' }] });
  const text = renderPack(original, merged);
  assert.deepEqual(JSON.parse(text), merged);
  const out = text.split('\n');
  for (const line of lines) assert.ok(out.includes(line) || out.includes(`${line},`), 'cada línea antigua sigue igual');
  assert.match(text, /\n\n {2}\{ "id": "zeta-4-001", "d": 4, "t": "truefalse", "q": "Hay infinitos números primos\.", "a": true, "x": "Lo demostró Euclides\." \}\n\] \}\n$/);
  // Y con el estilo apretado («{"id"») y sin líneas en blanco, las nuevas lo imitan.
  const tight = `{ "id": "zeta", "questions": [\n${pack.questions.map((q) => `  {${formatQuestion(q).slice(2)}`).join(',\n')}\n] }\n`;
  assert.equal(renderPack(tight, pack), tight);
  assert.match(renderPack(tight, merged), /\},\n {2}\{"id": "zeta-4-001"/);
});

// ───────────────────────── contenido oficial ─────────────────────────

test('contenido oficial: 26 planetas de texto × 400 preguntas de texto, 100 por dificultad numeradas del 001 al 100 (y las de más, desde el 601), sin errores', () => {
  const manifest = JSON.parse(readFileSync(`${CONTENT}packs.manifest.json`, 'utf8'));
  const { packs, skipped } = loadPacks(CONTENT, silent);
  assert.deepEqual(skipped, []);
  assert.equal(packs.length, manifest.packs.length);
  // Los planetas de solo imágenes (Banderas) no tienen archivo en content/packs.
  const imageOnly = new Set(manifest.packs.filter((p) => p.imageOnly).map((p) => p.id));
  const textPacks = packs.filter((pack) => !imageOnly.has(pack.id));
  assert.equal(textPacks.length, 26);
  let total = 0, extra = 0;
  for (const pack of textPacks) {
    const raw = JSON.parse(readFileSync(`${CONTENT}packs/${pack.id}.json`, 'utf8'));
    const { errors, warnings } = validatePack(raw, pack.id);
    assert.deepEqual([errors, warnings], [[], []], pack.id);
    const isText = (q) => !q.img && !q.oi && !q.snd && !isNewFormat(q.t); // las de imagen, las de unir, ordenar y escribir y las que llevan sonido van aparte: del 101 en adelante y detrás de las de texto
    for (const d of DIFFICULTY_IDS) {
      const numbers = pack.byDifficulty[d].filter(isText).map((q) => Number(q.id.slice(-3))), more = numbers.slice(100);
      assert.deepEqual(numbers.slice(0, 100), Array.from({ length: 100 }, (_, i) => i + 1), `${pack.id} d${d}: del 001 al 100, en orden`);
      assert.deepEqual(more, more.map((_, i) => EXTRA_TEXT.firstNumber + i), `${pack.id} d${d}: las de más, desde el ${EXTRA_TEXT.firstNumber}, en orden`);
      assert.ok(!more.length || ['mates', 'lengua'].includes(pack.id), `${pack.id}: las de más son para los contenidos de Mates y Lengua`);
      extra += more.length;
      assert.ok(pack.byDifficulty[d].slice(numbers.length).every((q) => !isText(q) && Number(q.id.slice(-3)) > 100), pack.id);
      assert.equal(pack.questionCounts[d], pack.byDifficulty[d].length);
    }
    // Las dificultades van en orden en el archivo (1, 2, 3, 4).
    assert.deepEqual(raw.questions.map((q) => q.d), [...raw.questions.map((q) => q.d)].sort((a, b) => a - b), pack.id);
    total += pack.questions.filter(isText).length;
  }
  assert.equal(total - extra, 10400);
  assert.equal(extra, 190);
});

test('contenido oficial: las preguntas publicadas antes de Experto conservan su id y su dificultad (partidas guardadas, repaso, estadísticas)', () => {
  const { packs } = loadPacks(CONTENT, silent);
  const byId = new Map(packs.flatMap((pack) => pack.questions.map((q) => [q.id, q])));
  let checked = 0;
  for (const pack of packs) {
    if (!existsSync(`${CONTENT}packs/${pack.id}.json`)) continue; // planetas nuevos de solo imágenes
    for (const d of [1, 2, 3]) for (let n = 1; n <= 30; n++) {
      const id = `${pack.id}-${d}-${String(n).padStart(3, '0')}`;
      const q = byId.get(id);
      assert.ok(q, `${id} sigue existiendo`);
      assert.equal(q.d, d, id);
      checked++;
    }
  }
  assert.equal(checked, 2340);
  // Algunas, tal cual estaban publicadas.
  assert.equal(byId.get('mates-1-001').q, '¿Cuánto es 3 + 4?');
  assert.equal(byId.get('mates-2-001').q, '¿Cuánto es 7 × 8?');
  assert.deepEqual([byId.get('mates-2-001').o, byId.get('mates-2-001').a], [['54', '56', '63', '48'], 1]);
});

// ───────────────────────── servicios que guardan la dificultad ─────────────────────────

test('actividad, estadísticas, zona de adultos y logro «Sin miedo a lo difícil» con respuestas de Experto', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { activity, stats, users } = tc.services;
  const user = tc.createUser();
  const answer = (difficulty, correct, n) => activity.recordAnswer({ userId: user.id, questionId: `alfa-${difficulty}-${String(n).padStart(3, '0')}`, packId: 'alfa', difficulty, correct, ms: 4000, streak: correct ? 1 : 0, mode: 'classic' });
  for (let n = 1; n <= 10; n++) answer(4, n <= 7, n);
  for (let n = 1; n <= 4; n++) answer(3, true, n);
  assert.throws(() => answer(5, true, 1), /pregunta no válida/);
  assert.throws(() => answer(0, true, 1), /pregunta no válida/);

  const st = stats.forUser(users.getById(user.id));
  assert.deepEqual(st.byDifficulty.map((d) => [d.difficulty, d.name, d.answers, d.correct, d.accuracy]),
    [[1, 'Fácil', 0, 0, 0], [2, 'Media', 0, 0, 0], [3, 'Difícil', 4, 4, 100], [4, 'Experto', 10, 7, 70]]);
  assert.equal(st.byDifficulty[3].icon, DIFFICULTIES[4].icon);
  // Los fallos de Experto van al repaso con su dificultad.
  const wrong = tc.db.prepare("SELECT question_id AS id, difficulty FROM wrong_answers WHERE user_id = ? ORDER BY question_id").all(user.id);
  assert.deepEqual(wrong, [{ id: 'alfa-4-008', difficulty: 4 }, { id: 'alfa-4-009', difficulty: 4 }, { id: 'alfa-4-010', difficulty: 4 }]);
  // Aciertos de Difícil + Experto para el logro (7 + 4).
  assert.equal(activity.getCounter(user.id, 'ach:hard'), 11);
});

test('ajustes: Experto como dificultad preferida', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const user = tc.createUser();
  assert.equal(tc.services.users.updateSettings(user.id, { difficulty: 4 }).difficulty, 4);
  assert.equal(tc.services.users.updateSettings(user.id, { difficulty: 'auto' }).difficulty, 'auto');
  assert.throws(() => tc.services.users.updateSettings(user.id, { difficulty: 5 }), (err) => err.code === 'validation');
});
