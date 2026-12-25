// Contenidos de las preguntas (content/conceptos/<tema>.json, docs/DEBERES.md §23.1): «Mates › Fracciones».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const contenido = fileURLToPath(new URL('../../content/', import.meta.url));
const leer = (...ruta) => readFileSync(join(contenido, ...ruta), 'utf8');
const TEMAS = ['mates', 'lengua'];
const MAX_OTRAS = 0.08;

/** Todas las preguntas de un tema, estén en la carpeta que estén (texto, imagen, formatos, sonido y las que vengan). */
function preguntasDe(tema) {
  const carpetas = readdirSync(contenido).filter((c) => c === 'packs' || c.endsWith('-questions'));
  return carpetas.filter((c) => existsSync(join(contenido, c, `${tema}.json`))).flatMap((c) => JSON.parse(leer(c, `${tema}.json`)).questions);
}

/** Lo que está mal entre las preguntas y sus contenidos, dicho para quien tenga que arreglarlo. Vacío si todo va bien. */
function fallosDe(tema, preguntas, { concepts, questions }) {
  const archivo = `content/conceptos/${tema}.json`;
  const ids = new Set(preguntas.map((p) => p.id));
  const contenidos = new Set(concepts.map((c) => c.id));
  const fallos = preguntas.filter((p) => !Object.hasOwn(questions, p.id))
    .map((p) => `${p.id} no tiene contenido («${p.q}»). Añade en ${archivo}: "${p.id}": ["<contenido>"]. Valen: ${[...contenidos].join(', ')}`);
  for (const [id, suyos] of Object.entries(questions)) {
    if (!ids.has(id)) fallos.push(`${id} está en ${archivo}, pero esa pregunta ya no existe: quítala de ahí`);
    if (!Array.isArray(suyos) || suyos.length < 1 || suyos.length > 2 || new Set(suyos).size !== suyos.length) {
      fallos.push(`${id} lleva ${JSON.stringify(suyos)} en ${archivo}: tiene que ser una lista con uno o dos contenidos distintos`);
      continue;
    }
    for (const c of suyos) if (!contenidos.has(c)) fallos.push(`${id} lleva el contenido «${c}», que no existe en ${archivo}. Valen: ${[...contenidos].join(', ')}`);
  }
  return fallos;
}

for (const tema of TEMAS) {
  const texto = leer('conceptos', `${tema}.json`);
  const datos = JSON.parse(texto);
  const preguntas = preguntasDe(tema);

  test(`${tema}: todas las preguntas tienen su contenido, y no sobra ninguna`, () => {
    assert.ok(preguntas.length >= 400, `solo se han encontrado ${preguntas.length} preguntas de ${tema}`);
    const fallos = fallosDe(tema, preguntas, datos);
    assert.equal(fallos.length, 0, `\n${fallos.join('\n')}`);
  });

  test(`${tema}: ninguna pregunta está apuntada dos veces`, () => {
    // JSON.parse se queda con la última y no avisa: hay que mirar el texto.
    const vistas = new Set();
    for (const [, id] of texto.matchAll(/"([a-z-]+-\d-\d{3})"\s*:/g)) {
      assert.ok(!vistas.has(id), `${id} está dos veces en content/conceptos/${tema}.json`);
      vistas.add(id);
    }
    assert.equal(vistas.size, Object.keys(datos.questions).length);
  });

  test(`${tema}: de 10 a 14 contenidos más «otras», completos y sin textos repetidos`, () => {
    assert.deepEqual(Object.keys(datos), ['concepts', 'questions']);
    const ids = datos.concepts.map((c) => c.id);
    const sin = ids.filter((id) => id !== 'otras').length;
    assert.ok(sin >= 10 && sin <= 14, `hay ${sin} contenidos sin contar «otras»`);
    assert.ok(ids.includes('otras'), 'falta «otras»');
    for (const c of datos.concepts) {
      assert.deepEqual(Object.keys(c), ['id', 'label', 'short', 'from'], c.id);
      assert.match(c.id, /^[a-z]+(?:-[a-z]+)*$/);
      assert.ok(c.label.trim() && c.short.trim(), `${c.id}: le falta un texto`);
      assert.ok(Number.isInteger(c.from) && c.from >= 1 && c.from <= 6, `${c.id}: «from» es el curso en que empieza, de 1 a 6`);
    }
    for (const campo of ['id', 'label', 'short']) {
      const valores = datos.concepts.map((c) => c[campo].trim().toLowerCase());
      assert.deepEqual(valores.filter((v, i) => valores.indexOf(v) !== i), [], `«${campo}» repetido`);
    }
  });

  test(`${tema}: ningún contenido se queda vacío y «otras» no pasa del 8 %`, () => {
    const principales = Object.values(datos.questions).map(([principal]) => principal);
    for (const { id } of datos.concepts) assert.ok(principales.includes(id), `ninguna pregunta tiene «${id}» como contenido principal`);
    const otras = principales.filter((c) => c === 'otras').length;
    assert.ok(otras <= principales.length * MAX_OTRAS, `«otras» tiene ${otras} de ${principales.length} (${(100 * otras / principales.length).toFixed(1)} %): reparte esas preguntas`);
  });
}

test('si alguien añade una pregunta y se olvida del contenido, el aviso dice cuál es y dónde se pone', () => {
  const datos = { concepts: [{ id: 'fracciones' }], questions: { 'mates-1-001': ['fracciones'], 'mates-1-002': ['fraciones'], 'mates-1-009': ['fracciones'] } };
  const preguntas = [{ id: 'mates-1-001', q: 'a' }, { id: 'mates-1-002', q: 'b' }, { id: 'mates-1-003', q: '¿Cuánto es 1/2 + 1/2?' }];
  const [falta, malEscrito, sobra, ...nada] = fallosDe('mates', preguntas, datos);
  assert.match(falta, /^mates-1-003 no tiene contenido \(«¿Cuánto es 1\/2 \+ 1\/2\?»\)\. Añade en content\/conceptos\/mates\.json: "mates-1-003"/);
  assert.match(malEscrito, /^mates-1-002 lleva el contenido «fraciones», que no existe/);
  assert.match(sobra, /^mates-1-009 está en .*ya no existe/);
  assert.deepEqual(nada, []);
});
