// Auditoría «paquetes propios, contenido y privacidad de menores», CONT-1: el filtro de palabras de
// los paquetes propios se saltaba con letras tapadas («p*ta») y con palabrotas partidas entre dos
// palabras («mi erda», «su bnormal», «pu.ta»). Sin inventar palabrotas en frases normales.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findProfanity, findSplitProfanity } from '../../server/lib/profanity.js';
import { findBadWord, validateMeta, validateQuestion } from '../../server/services/custom/validate.js';

test('CONT-1: letras disfrazadas, tapadas con «*» y palabras partidas', () => {
  const bad = [
    'ｐｕｔａ', 'Рutа planeta', 'Tu madre es una ｚｏｒｒａ', 'ｉｄｉｏｔａ', 'Eres un ｉｍｂｅｃｉｌ',
    'pu.ta', 'p*ta guay', 'Eres una p*ta', 'm*erda', 'j*der', 'c*lo',
    'mi erda', 'Vete a la mi erda', 'Eres un su bnormal', 'hijo de pu ta', 'Eres un im becil', 'gili pollas',
  ];
  for (const text of bad) assert.ok(findBadWord(text), `debería rechazar «${text}»`);
  assert.equal(findProfanity('Clase de p*tas'), 'puta');
  assert.equal(validateMeta({ name: 'pu.ta' }).ok, false);
  assert.equal(validateQuestion({ d: 1, t: 'truefalse', q: 'Vete a la mi erda', a: true }).ok, false);
});

test('CONT-1: las frases normales siguen pasando', () => {
  const clean = [
    '¿Qué es exótico?', 'La vaca garrapata', 'Busca gardenias en el jardín', '¿Por no estudiar suspendió?', 'Tiene la cara joven',
    'Put on your coat', 'Put it there', 'Who reads books?', 'El oso hormiguero mata termitas', 'Suda cada día', 'Retrasa dos horas',
    '¿Cuánto es 3*4?', '*Nota: lee bien', '2*a + 3*b', 'a, b, c agarra la pelota', 'Un huevo naranja', 'El cómputo de la disputa',
  ];
  for (const text of clean) assert.equal(findBadWord(text), null, `no debería rechazar «${text}»`);
  assert.equal(findSplitProfanity(['53x0', '']), null);
  assert.equal(findSplitProfanity(['mi', '', 'erda']), null, 'una cuenta entre medias corta la palabra');
});

test('CONT-1: ninguna pregunta de los planetas oficiales salta por las reglas nuevas', () => {
  const dir = fileURLToPath(new URL('../../content/packs/', import.meta.url));
  const texts = [];
  const walk = (node) => {
    if (typeof node === 'string') texts.push(node);
    else if (node && typeof node === 'object') Object.values(node).forEach(walk);
  };
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) walk(JSON.parse(readFileSync(`${dir}${file}`, 'utf8')));
  assert.ok(texts.length > 1000);
  // Solo las que ya saltaban antes (palabras de verdad en contexto inocente: «zorra» de la fábula...).
  const hits = texts.filter((text) => findBadWord(text) && !findBadWordPerWord(text));
  assert.deepEqual(hits, []);
});

/** El filtro de antes: palabra a palabra, sin «*» ni palabras partidas (para aislar las reglas nuevas). */
function findBadWordPerWord(text) {
  return String(text).split(/[\s,;.:¿?¡()«»"“”…/\\–—]+/u).some((word) => word && findProfanity(word.replaceAll('*', '')));
}
