// Pantallas de crucigramas (docs/CRUCIGRAMAS.md §6.9): textos, a qué nivel se sigue y que el tablero no conozca al servidor.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
for (const name of ['sessionStorage', 'localStorage']) Object.defineProperty(globalThis, name, { value: box(), configurable: true, writable: true });

const c = await import('../../public/js/views/cruci-partida/textos.js');
const { CROSSWORDS, HELP_IDS } = await import('../../shared/crosswords.js');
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

test('los lotes de ayudas y los días se leen como frases', () => {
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
