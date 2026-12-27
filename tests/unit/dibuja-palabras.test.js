// «Dibuja y adivina»: el banco de palabras (content/dibuja) y su comprobador (tools/validar-dibuja.mjs). docs/DIBUJA.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPE_IDS } from '../../shared/clasicos/dibuja/opciones.js';
import { WORD_LIMITS, plain, wordIndex } from '../../shared/clasicos/dibuja/adivinar.js';
import { ALLOWED, CHECKS, GOALS, OUT, checkAnswers, checkBank, checkContent, checkRepeats, checkShape, checkSpread, lookalikes, ofSubject, outReason, readBank, shared, typeOf } from '../../tools/validar-dibuja.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), bank = readBank(), { fun, school, english, others } = bank;
const spanish = [...fun.words, ...school.words];
/** Unas pocas del banco con otras de más, para ver si el comprobador lo nota. No toca el de verdad. */
const broken = ({ words = [], class: more = [], english: abroad = [], others: rest = [] }) => ({ fun: { ...fun, words: [...fun.words.slice(0, 40), ...words] }, school: { ...school, words: more }, english: { words: abroad }, others: { words: ['caza', ...rest], english: ['cut'] }, index: bank.index });
const word = (w, more = {}) => ({ w, t: 'casa', d: 1, c: 1, ...more });

test('el banco pasa el comprobador entero, sin errores ni avisos', () => {
  assert.deepEqual(Object.keys(CHECKS), ['checkShape', 'checkRepeats', 'checkContent', 'checkAnswers', 'checkSpread']);
  assert.deepEqual(checkBank(bank), { errors: [], warnings: [] });
});

test('hay las que tiene que haber: entre 1.500 y 2.000, cuarenta de cada materia y 350 en inglés', () => {
  assert.deepEqual(GOALS, { words: { min: 1500, max: 2000 }, perSubject: 40, english: 350, deck: 60, deckEasy: 30, englishFirst: 60 });
  assert.ok(fun.words.length >= 1500 && fun.words.length <= 2000, String(fun.words.length)); assert.ok(english.words.length >= 350);
  assert.deepEqual(school.subjects.map((s) => s.id), ['naturales', 'cuerpo', 'sociales', 'geografia', 'geometria', 'musica', 'oficios', 'deporte', 'frases']);
  for (const s of school.subjects) assert.ok(ofSubject(bank, s.id).length >= 40, s.name);
  for (const t of fun.themes) assert.ok(fun.words.filter((e) => e.t === t.id).length >= 35, t.name);
  for (const d of [1, 2, 3]) assert.ok(fun.words.filter((e) => e.d === d).length > 300, `dificultad ${d}`);
  for (const c of [1, 2, 3, 4, 5, 6]) assert.ok(english.words.filter((e) => e.c === c).length >= 50, `inglés, ${c}.º`);
});

test('en cada curso hay tarjetas de sobra de cada tipo de casilla, y en 1.º se empieza por lo fácil', () => {
  for (const type of TYPE_IDS) for (const grade of [1, 2, 3, 4, 5, 6]) {
    const list = fun.words.filter((e) => e.c <= grade && typeOf(e, fun.themes) === type);
    assert.ok(list.length >= 75, `${type}, ${grade}.º: ${list.length}`); assert.ok(list.filter((e) => e.d === 1).length >= 30, `${type}: fáciles`);
  }
  assert.deepEqual(fun.words.filter((e) => e.c === 1 && e.d === 3).map((e) => e.w), [], 'lo difícil de dibujar no sale en 1.º');
});

test('ninguna repetida, todas caben en la tarjeta, y cada una tiene al menos una letra que tapar', () => {
  for (const list of [spanish, english.words]) assert.equal(new Set(list.map((e) => e.w.toLowerCase())).size, list.length);
  for (const e of [...spanish, ...english.words]) { assert.ok([...e.w].length <= WORD_LIMITS.letters + 2, e.w); assert.ok(e.w.split(' ').length <= 7, e.w); assert.match(e.w, /\p{L}{2}/u); }
  assert.ok(!spanish.some((e) => /\d/.test(e.w)), 'en letra, que «escribir no vale»');
});

test('lo que no debe salir no sale: armas, partes íntimas, dobles sentidos, burlas, marcas y personajes', () => {
  for (const [w, why] of Object.entries({ pistola: 'armas y violencia', 'pistola de agua': 'armas y violencia', guerra: 'armas y violencia', culo: 'cuerpo y baño', Váter: 'cuerpo y baño', chorizo: 'doble sentido', salchicha: 'doble sentido', gordo: 'meterse con alguien', torero: 'personas y pueblos', ángel: 'religión', Pikachu: 'marcas, personajes y gente real' })) assert.equal(outReason(w), why, w);
  for (const w of ['gato', 'perro salchicha', 'pez espada', 'mora', 'regla', 'gallinita ciega', 'iglesia', 'cola de caballo']) assert.equal(outReason(w), null, w);
  for (const e of spanish) assert.equal(outReason(e.w), null, e.w);
  for (const w of Object.keys(ALLOWED)) assert.ok(spanish.some((e) => e.w === w || e.ok?.includes(w)), `«${w}» se ha permitido y ya no está`);
  const out = Object.values(OUT).flatMap(({ any, alone }) => `${any} ${alone}`.split(' ')).filter(Boolean); assert.ok(out.length > 250); assert.equal(new Set(out).size, out.length);
  const quiet = new Set(spanish.filter((e) => e.q).map((e) => e.w)); for (const w of ['cerdo', 'burro', 'vaca', 'foca', 'ballena', 'mono', 'rata', 'gallina', 'payaso', 'bebé', 'monstruo', 'bruja', 'sapo', 'cucaracha', 'gusano', 'cerdo volador']) assert.ok(quiet.has(w), `«${w}» se usa para meterse con alguien: no se enseña a los demás`);
});

test('las que valen para dos dibujos son pocas, y a propósito', () => {
  const both = shared(bank); assert.ok(both.length < 65, String(both.length));
  const pairs = both.map(({ text, e, other }) => `${text}: ${e.w} y ${other.w}`); for (const x of ['regadera: ducha y regadera', 'gato: tres en raya y gato']) assert.ok(pairs.includes(x), x);
  const near = lookalikes(['gato', 'pato', 'perro', 'elefante', 'zapato', 'sapo'].map((w) => bank.index.es.find(w)), 'es').map(([a, b]) => [a.text, b.text].sort().join(' ')); assert.ok(near.includes('gato pato') && !near.includes('perro sapo'), near.join(', '));
});

test('el comprobador nota lo que está mal', () => {
  const says = (check, change, text) => { const { errors, warnings } = check(broken(change)); assert.ok([...errors, ...warnings].some((line) => line.includes(text)), `no dice «${text}»: ${[...errors, ...warnings].slice(0, 4).join(' | ')}`); };
  says(checkShape, { words: [word('una zapatilla')] }, 'va sin artículo'); says(checkShape, { words: [word('zapatilla', { t: 'nada' })] }, 'el tema «nada» no existe'); says(checkShape, { words: [word('zapatilla', { d: 4 })] }, 'la dificultad va de 1 a 3');
  says(checkShape, { words: [word('zapatilla', { casi: ['q'] })] }, '¿una marca en mal sitio?'); says(checkShape, { words: [word('zapatilla', { ok: ['bota'], casi: ['Bota'] })] }, 'no puede valer y ser solo cercana'); says(checkShape, { words: [word('zapatilla', { x: 1 })] }, 'no se sabe qué es x');
  says(checkShape, { words: [word('zapatilla', { k: 'trastos' })] }, 'sobra «k»'); says(checkShape, { class: [{ w: 'zapatilla', d: 1, c: 1 }] }, 'le falta la materia'); says(checkShape, { english: [word('slipper')] }, 'le falta cómo se dice en español'); says(checkShape, { words: [word('zapatilla ')] }, 'no es un texto limpio');
  says(checkRepeats, { words: [word('Gato')] }, 'está dos veces'); says(checkRepeats, { words: [word('gatos')] }, 'casi igual que «gato»'); says(checkRepeats, { others: ['perro'] }, 'ya están en el banco, sobran: perro'); says(checkRepeats, { others: ['cáza'] }, 'repetidas: cáza');
  says(checkContent, { words: [word('espada de madera')] }, 'no puede salir (armas y violencia)'); says(checkContent, { words: [word('casa de cerdo')] }, 'le falta «q»'); says(checkContent, { english: [{ ...word('knife'), es: ['cuchillo'] }] }, 'knife (cuchillo): no puede salir');
  says(checkSpread, {}, 'tienen que ser entre 1500 y 2000'); says(checkSpread, {}, 'materia «Geometría y medida»: hay 0'); says(checkSpread, {}, 'tipo «rico»: en 1.º solo hay 0');
});

test('y si dos palabras se confunden, también', () => {
  // Con la búsqueda estropeada (nadie más en el banco), «gata» valdría por «rata»: el comprobador tiene que verlo.
  const few = { fun: { ...fun, words: [word('manzano'), word('manzana'), word('caballo', { ok: ['cabello'], casi: ['mula'] })] }, school: { ...school, words: [] }, english: { words: [] }, others: { words: [], english: [] } };
  const good = wordIndex({ words: few.fun.words }), blind = { ...good, exact: new Map(), roots: new Map(), flats: new Map(), bySize: new Map() };
  assert.deepEqual(checkAnswers({ ...few, index: { es: good, en: good } }).errors, []);
  assert.ok(checkAnswers({ ...few, index: { es: blind, en: good } }).errors.some((line) => line.includes('daría por buena «manzan')));
});

test('las palabras no se sirven a nadie: ni en public ni en shared, y content no es una carpeta pública', () => {
  const files = (dir) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(js|json|html)$/.test(f.name)).map((f) => join(f.parentPath, f.name));
  const has = (raw, words) => { if (!words.some((w) => raw.includes(w))) return null; const code = raw.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''); return words.find((w) => code.includes(w)) ?? null; };
  for (const file of [...files('public/js'), ...files('shared')]) assert.equal(has(readFileSync(file, 'utf8'), ['content/dibuja']), null, file);
  const long = fun.words.filter((e) => e.w.split(' ').length > 2 && typeOf(e, fun.themes) === 'cuento').map((e) => e.w); assert.ok(long.length > 150, String(long.length));
  for (const file of [...files('shared/clasicos/dibuja'), ...files('public/js/views/dibuja')]) assert.equal(has(readFileSync(file, 'utf8'), long), null, file);
  const server = readFileSync(join(root, 'server/index.js'), 'utf8'); assert.ok(!/express\.static\([^)]*CONTENT/i.test(server)); assert.ok(!/static\([^)]*(ROOT|content)/.test(server));
});

test('en otras.json están las que se parecen, sin repetir y sin ninguna del banco', () => {
  assert.ok(others.words.length > 1500 && others.english.length > 300); const seen = new Set(others.words.map(plain)); assert.equal(seen.size, others.words.length);
  for (const w of ['caza', 'elegante', 'cerveza', 'mañana', 'hacha', 'convento']) assert.ok(seen.has(w), w);
  for (const e of spanish) assert.ok(!seen.has(plain(e.w)), e.w);
});
