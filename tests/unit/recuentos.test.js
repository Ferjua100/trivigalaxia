// Los números que se cuentan (planetas, preguntas, mapas) y dónde están escritos. Si falla: `node tools/count-questions.mjs --write` y cambiar lo que diga el mensaje.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { countQuestions, countTable, dots, writtenTable } from '../../tools/count-questions.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const { packs, total } = countQuestions();
/** Los que se ven: los de temporada esperan escondidos (docs/TEMPORADAS.md §2). */
const shown = JSON.parse(read('content/packs.manifest.json')).packs.filter((p) => p.unlock.type !== 'season').length;
const maps = Object.keys(JSON.parse(read('content/maps.json'))).length;

test('la tabla de docs/SPEC.md §3 está al día', () => assert.equal(writtenTable(), countTable()));

test('README y la portada dicen los planetas, las preguntas y los mapas que hay', () => {
  const readme = read('README.md');
  assert.ok(readme.includes(`**${packs.length} planetas** y **${dots(total)} preguntas**`), `README: ${packs.length} planetas y ${dots(total)} preguntas`);
  assert.ok(readme.includes(`(${maps} mapas)`), `README: ${maps} mapas`);
  assert.ok(read('public/js/views/portada.js').includes(`'${shown} planetas'`), `portada: ${shown} planetas`);
});

test('ningún documento lleva por su cuenta el total de preguntas', () => {
  const docs = readdirSync(new URL('../../docs/', import.meta.url)).filter((name) => name.endsWith('.md'));
  for (const name of docs) assert.equal(read(`docs/${name}`).split(dots(total)).length - 1, name === 'SPEC.md' ? 1 : 0, name);
});
