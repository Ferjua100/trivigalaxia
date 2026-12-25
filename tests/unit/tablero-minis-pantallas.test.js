// Las pantallas de los seis minijuegos y de los objetos (docs/TABLERO-ONLINE.md §8.2 a §8.4 y §11), sin navegador: que cada uno cumpla la
// interfaz, que nada pese de más ni anime lo que no debe, y que los textos sean los nuestros. Se miran con public/dev/viaje-minis.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { MINIS } from '../../shared/tablero/online.js';
import { ITEMS } from '../../shared/tablero/mecanicas.js';

const at = (path) => new URL(`../../${path}`, import.meta.url), read = (path) => readFileSync(at(path), 'utf8'), size = (path) => statSync(at(path)).size;
const list = (dir) => readdirSync(at(dir)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`);
const VISTAS = list('public/js/views/viaje-minis'), DIBUJOS = list('public/js/art/viaje'), CSS = ['viaje-minis', 'viaje-minis-juegos', 'viaje-minis-teatro', 'viaje-minis-tallas'].map((n) => `public/css/views/${n}.css`);
const sinNotas = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

test('hay una pantalla por minijuego y todas tienen la misma interfaz', () => {
  const index = read('public/js/views/viaje-minis/index.js');
  for (const id of Object.keys(MINIS)) {
    assert.match(index, new RegExp(`${id}: \\(\\) => import\\('\\./${id}\\.js'\\)`));
    const code = read(`public/js/views/viaje-minis/${id}.js`);
    assert.match(code, new RegExp(`export const id = '${id}'`));
    for (const name of ['demo', 'finale', 'mount']) assert.match(code, new RegExp(`export (const|function) ${name}\\b`), `${id}: ${name}`);
    for (const name of ['update', 'pause', 'destroy']) assert.match(code, new RegExp(`\\b${name}\\(`), `${id}: ${name}()`);
  }
});

test('cada objeto y cada minijuego tiene su dibujo y sus textos, que salen de un solo sitio', () => {
  const objetos = read('public/js/art/viaje/objetos.js'), minis = read('public/js/art/viaje/minis.js');
  for (const id of Object.keys(ITEMS)) assert.match(objetos, new RegExp(`\\b${id}\\b`), id);
  for (const id of Object.keys(MINIS)) assert.match(minis, new RegExp(`\\b${id}\\b`), id);
  for (const path of VISTAS) for (const { name } of Object.values(MINIS)) assert.ok(!sinNotas(read(path)).includes(`'${name}'`), `${path}: «${name}» se escribe en online.js`);
});

test('ni pesan de más ni animan otra cosa que transform y opacity', () => {
  for (const path of VISTAS) assert.ok(size(path) <= (path.endsWith('marco.js') ? 16 : 14) * 1024, `${path}: ${size(path)}`);
  for (const path of CSS) {
    assert.ok(size(path) <= 24 * 1024, `${path}: ${size(path)}`);
    for (const [, name, body] of read(path).matchAll(/@keyframes ([\w-]+) \{((?:[^{}]|\{[^{}]*\})*)\}/g)) for (const [, prop] of body.matchAll(/[{;]\s*([a-z-]+)\s*:/g)) assert.ok(['transform', 'opacity', 'animation-timing-function', 'transform-origin'].includes(prop), `${path} @${name}: ${prop}`);
  }
});

test('la solución solo se lee cuando llega: ninguna pantalla de juego la busca antes', () => {
  for (const id of Object.keys(MINIS)) assert.doesNotMatch(sinNotas(read(`public/js/views/viaje-minis/${id}.js`)), /\.(solution|explanation|correctOrder)\b|\.reveal\b(?!\()/, id);
});

test('nada de estilos dentro del dibujo, ni de textos que den por hecho o señalen', () => {
  for (const path of DIBUJOS) assert.doesNotMatch(sinNotas(read(path)), /setAttribute\('style'|createElementNS\([^)]*'style'/, path);
  for (const path of [...VISTAS, ...DIBUJOS]) for (const [, text] of sinNotas(read(path)).matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
    if (!/[a-záéíóúñ]{3,} [a-záéíóúñ]/i.test(text)) continue;
    assert.doesNotMatch(text, /\b(fallaste|has fallado|perdiste|has perdido|has suspendido|culpa|incorrecto|listo\b(?!s)|preparado\b|un campeón|game over|combo|bonus|loading|online)\b/i, `${path}: ${text}`);
  }
});
