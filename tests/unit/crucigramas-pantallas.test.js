// Pantallas de crucigramas (docs/CRUCIGRAMAS.md §6.9): textos, a qué nivel se sigue y que el tablero no conozca al servidor.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
for (const name of ['sessionStorage', 'localStorage']) Object.defineProperty(globalThis, name, { value: box(), configurable: true, writable: true });

const c = await import('../../public/js/views/cruci-partida/textos.js');
const { CROSSWORDS, HELP_IDS, HELP_SOURCES, writtenLetters } = await import('../../shared/crosswords.js');
const here = (path) => new URL(`../../${path}`, import.meta.url);
beforeEach(() => { sessionStorage.clear(); });

test('el nivel que sigue es el primero abierto y sin hacer, y si no quedan delante, el que se saltó', () => {
  const nivel = (n, open, stars) => ({ n, open, stars, play: `barrio-${n}` });
  const niveles = [nivel(1, true, 3), nivel(2, true, 0), nivel(3, true, 1), nivel(4, true, 0), nivel(5, false, 0)];
  assert.equal(c.siguienteDe(niveles).n, 2);
  assert.equal(c.siguienteDe(niveles, 3).n, 4);
  assert.equal(c.siguienteDe(niveles, 4).n, 2, 'da la vuelta: el cerrado no cuenta');
  assert.equal(c.siguienteDe(niveles.map((l) => ({ ...l, stars: 1 }))), null);
});

test('se sigue por el mapa de lo que quedó a medias; si no, por el primero abierto sin completar', () => {
  const maps = [{ id: 'barrio', open: true, done: CROSSWORDS.perMap }, { id: 'campamento', open: true, done: 4 }, { id: 'pirata', open: false, done: 0 }];
  assert.equal(c.mapaActual({ maps, resume: null }), 'campamento');
  assert.equal(c.mapaActual({ maps, resume: { kind: 'map', map: 'barrio' } }), 'barrio');
  assert.equal(c.mapaActual({ maps, resume: { kind: 'daily', map: 'pirata' } }), 'campamento', 'el diario no cambia de mapa');
  assert.equal(c.mapaActual({ maps: maps.slice(0, 1), resume: null }), 'barrio', 'todo completo');
});

test('el saludo del día espera a que haya terminado su primer crucigrama, sea de donde sea', () => {
  const nada = { done: 0, daily: { status: 'started' }, bar: { at: 0 }, bag: { letter: 0, column: 0, sweep: 0, word: 0 } };
  assert.equal(c.primeraVez(nada), true);
  assert.equal(c.primeraVez({ ...nada, daily: null }), true, 'sin diario ese día');
  for (const algo of [{ done: 1 }, { daily: { status: 'done' } }, { bar: { at: 1 } }, { bag: { ...nada.bag, letter: 2 } }]) assert.equal(c.primeraVez({ ...nada, ...algo }), false, JSON.stringify(algo));
});

test('un tablero terminado siempre tiene final, aunque se perdiera la respuesta que lo traía', () => {
  const finished = { stars: 3 }, last = { stars: 2 };
  assert.equal(c.finalDe({ board: { done: false }, finished: null, last: null }), undefined, 'todavía se juega');
  assert.equal(c.finalDe({ board: { done: true }, finished, last }), finished);
  assert.equal(c.finalDe({ board: { done: true }, finished: null, last }), last, 'respuesta perdida, u otra pestaña');
  assert.equal(c.finalDe({ board: { done: true }, finished: null, last: null }), null, 'hecho, sin saber con qué premio');
  const partida = readFileSync(here('public/js/views/cruci-partida.js'), 'utf8');
  assert.match(partida, /finalDe\(r\)/); assert.doesNotMatch(partida, /if \(r\.finished\)/, 'mirar solo `finished` dejaba el tablero lleno y sin salida');
});

test('las palabras resueltas se leen con sus tildes; el tablero se escribe sin ellas', () => {
  assert.deepEqual(writtenLetters('Jamón', ['J', 'A', 'M', 'O', 'N']), ['J', 'A', 'M', 'Ó', 'N']);
  assert.deepEqual(writtenLetters('PIÑA', [...'PIÑA']), [...'PIÑA'], 'la eñe no es una tilde');
  assert.deepEqual(writtenLetters('Cigu\u0308en\u0303a', [...'CIGUEÑA']), [...'CIGÜEÑA']);
  for (const [word, cells] of [['JAMÓN', [...'JAMAS']], ['JAMÓN', [...'JAMO']], [undefined, [...'JAMON']], [null, []]]) assert.ok(!writtenLetters(word, cells)?.length, String(word));
});

test('las ayudas ganadas salen juntas, sumadas y con todos sus porqués', () => {
  assert.equal(c.ayudasGanadas([]), null);
  assert.deepEqual(c.ayudasGanadas([{ source: 'welcome', lot: { letter: 2 } }]), { lot: { letter: 2 }, why: 'Regalo de Lumi, para cuando te atasques' });
  assert.deepEqual(c.ayudasGanadas([{ source: 'welcome', lot: { letter: 2, word: 1 } }, { source: 'bar', lot: { letter: 1 } }, { source: 'bar', lot: { column: 1 } }, { source: 'achievement', lot: { word: 1 } }]),
    { lot: { letter: 3, column: 1, word: 2 }, why: 'Regalo de Lumi, por terminar 3 y por tu logro' });
  assert.equal(c.ayudasGanadas([{ source: 'algo-nuevo', lot: { sweep: 1 } }]).why, '¡Para ti!');
  for (const s of Object.keys(HELP_SOURCES)) assert.notEqual(c.ayudasGanadas([{ source: s, lot: { letter: 1 } }]).why, '¡Para ti!', `falta decir de dónde sale «${s}»`);
});

test('los lotes de ayudas y los días se leen como frases', () => {
  assert.deepEqual(['El barrio', 'La isla pirata', 'El Gran Hotel'].flatMap((m) => [c.enMapa(m), c.alMapa(m)]), ['en el barrio', 'al barrio', 'en la isla pirata', 'a la isla pirata', 'en el Gran Hotel', 'al Gran Hotel']);
  assert.equal(c.lotText({ letter: 1 }), 'una Linterna');
  assert.equal(c.lotText({ word: 1 }), 'un Susurro');
  assert.equal(c.lotText({ letter: 2, column: 1, word: 3 }), '2 Linternas, una Llave y 3 Susurros');
  for (const k of HELP_IDS) assert.ok(c.helpName(k) && c.helpName(k, 2) !== c.helpName(k), k);
  assert.equal(c.diaTexto('2027-01-05'), '5 de enero');
});

test('el nivel recién terminado se recuerda una sola vez', () => {
  c.marcarHecho('barrio-03');
  assert.equal(c.recienHecho(), 'barrio-03');
  assert.equal(c.recienHecho(), null);
});

test('el tablero no habla con el servidor: lo comparten la partida y la sala en línea', () => {
  const code = readFileSync(here('public/js/ui/cruci-board.js'), 'utf8');
  assert.doesNotMatch(code, /core\/(api|ws)\.js|ctx\.api|fetch\(/);
});

test('las hojas de estilo que piden las pantallas existen', () => {
  const files = ['public/js/ui/cruci-board.js', ...readdirSync(here('public/js/views')).filter((f) => f.startsWith('cruci-') && f.endsWith('.js')).map((f) => `public/js/views/${f}`)];
  for (const file of files) {
    const code = readFileSync(here(file), 'utf8');
    for (const [, css] of code.matchAll(/['"](\/css\/[\w/-]+\.css)['"]/g)) assert.ok(existsSync(here(`public${css}`)), `${file}: ${css}`);
    for (const [, names] of code.matchAll(/cruCss\(([^)]*)\)/g)) for (const [, n] of names.matchAll(/'([\w-]+)'/g)) assert.ok(existsSync(here(`public/css/views/cruci-${n}.css`)), `${file}: cruci-${n}.css`);
  }
});

/* ───────── mensajes secretos (docs/CRUCIGRAMAS.md §12) ───────── */

test('al escribir un mensaje se dice cuánto queda o cuánto sobra, sin cortar nada', async () => {
  const { contar, dentroDe } = await import('../../public/js/views/cruci-mensaje/cuentas.js');
  const limits = { letters: 24, words: 6, wordLetters: 10, minLetters: 2 };
  const casos = [
    ['', 0, false, 'Te quedan 6 palabras y 24 letras'], ['¿Vienes a mi fiesta?', 15, true, 'Te quedan 2 palabras y 9 letras'], ['y', 1, false, 'Te quedan 5 palabras y 23 letras'],
    ['te espero en el patio luego', 22, true, 'Te quedan 2 letras'], ['te quiero mucho mucho muchísimo', 27, false, 'Te sobran 3 letras'], ['uno dos tres si no ya va', 18, false, 'Te sobra 1 palabra'],
    ['a b c d e f g h', 8, false, 'Te sobran 2 palabras'], ['supercalifragil', 15, false, 'Hay una palabra muy larga: como mucho, 10 letras'],
  ];
  for (const [text, letters, ok, says] of casos) { const r = contar(text, limits); assert.deepEqual([r.letters, r.ok, r.says], [letters, ok, says], text); }
  // lo que no cabe también se le pregunta al servidor: quien pide ayuda no cuenta las letras. Lo vacío o de una letra, no
  for (const [text, sends] of [['mi padre me pega todos los días', true], ['me pegan en casa y tengo miedo', true], ['yo', true], ['a', false], ['', false]]) assert.equal(contar(text, limits).sends, sends, text);
  assert.deepEqual(contar('  ¡Año   nuevo! ', limits).words.map((w) => w.length), [3, 5], 'los signos y los espacios de más no cuentan');
  const now = Date.parse('2027-03-01T10:00:00Z');
  assert.equal(dentroDe('2027-03-01T10:12:20Z', now), 'dentro de 13 minutos');
  assert.equal(dentroDe('2027-03-01T10:00:05Z', now), 'dentro de 1 minuto');
  assert.equal(dentroDe('2027-03-01T09:59:00Z', now), 'dentro de 1 minuto', 'nunca «0 minutos»');
});

test('el mensaje descubierto se parte en renglones sin partir palabras, y tumbado usa menos', async () => {
  const { messageLines, sheetsOf, wordCount } = await import('../../public/js/art/crucigramas/hojas.js');
  const frases = ['HOLA', 'VIENES A MI FIESTA', 'TE ESPERO EN EL PATIO LUEGO', 'A B C D E F'].map((t) => t.split(' '));
  for (const words of frases) {
    for (const hueco of [{ width: 330, height: 230 }, { width: 400, height: 140 }, { width: 900, height: 200 }]) {
      const { lines, letters } = messageLines(words, hueco);
      assert.equal(lines.reduce((n, x) => n + x, 0), words.length, words.join(' ')); assert.ok(lines.every((n) => n > 0));
      assert.ok(letters >= Math.max(...words.map((w) => w.length)));
    }
  }
  assert.ok(messageLines(frases[2], { width: 330, height: 230 }).lines.length > messageLines(frases[2], { width: 400, height: 90 }).lines.length);
  const normal = { rows: [1, 2, 3, 4] };
  assert.deepEqual(sheetsOf(normal), [{ from: 0, to: 4, cut: false, words: [{ from: 0, len: 4 }] }]); assert.equal(wordCount(normal), 1);
  assert.equal(wordCount({ rows: [], sheets: [{ words: [{}, {}], cut: true }, { words: [{}, {}], cut: false }] }), 3, 'la palabra que sigue en la otra hoja cuenta una vez');
});
