// Guías (docs/GUIAS.md): lo que cada uno declara, sus estilos y sus frases. El dibujo se mira en /dev/guias.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { CROSSWORD_MAPS } from '../../shared/crosswords.js';

// El arte importa core/dom.js, que mira el documento al cargarse. Aquí no se dibuja nada: basta con que haya algo que mirar.
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const nada = () => new Proxy(function nada() {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : nada()), apply: () => nada(), set: () => true });
for (const k of ['document', 'window', 'matchMedia']) globalThis[k] ??= nada();
const { GUIDES } = await import('../../public/js/art/guias/index.js');
const { line, loadLines, MOMENTS } = await import('../../public/js/art/guias/frases/index.js');

const DIR = new URL('../../public/js/art/guias/', import.meta.url);
const ruta = (f) => new URL(f, DIR), lee = (f) => readFileSync(ruta(f), 'utf8');
const guias = GUIDES.map((x) => x.id).filter((id) => id !== 'lumi');

test('no sobra ningún archivo: solo los guías conocidos y las piezas comunes', () => {
  const comunes = ['base', 'index', 'gorros', 'comun'];
  for (const f of readdirSync(DIR).filter((x) => x.includes('.'))) assert.ok([...comunes, ...guias].includes(f.split('.')[0]), f);
  for (const f of readdirSync(ruta('frases'))) assert.ok(['index', ...guias].includes(f.split('.')[0]), `frases/${f}`);
});

for (const id of guias) {
  test(`${id}: dibujo, gorro y estilos`, async () => {
    const { gorro, build } = (await import(ruta(`${id}.js`))).default;
    assert.equal(typeof build, 'function');
    assert.ok(Number.isFinite(gorro.x) && Number.isFinite(gorro.y), 'gorro: x, y');
    for (const map of Object.keys(gorro.mapas ?? {})) assert.ok(CROSSWORD_MAPS.some((m) => m.id === map), `gorro de un mapa que no existe: ${map}`);
    for (const p of ['gafas', 'panuelo', 'correa']) assert.ok(gorro.piezas && p in gorro.piezas, `gorro.piezas.${p}: su sitio, o null`);
    const js = lee(`${id}.js`);
    for (const p of ['sitioGorro()', 'sitioCuello()', 'sombra(', 'efectos(']) assert.ok(js.includes(p), `falta ${p}`);
    assert.doesNotMatch(js, /\bstyle:/, 'estilos en el dibujo: la CSP los rechaza');
    // Todo selector lleva la clase del guía: su hoja no puede tocar a Lumi ni a los demás.
    const css = lee(`${id}.css`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@media[^{]+\{/g, '');
    for (const [, sel] of css.matchAll(/([^{}]+)\{/g)) for (const s of sel.trim().split(/,(?![^(]*\))/)) assert.ok(s.includes(`.tg-guia--${id}`), `selector sin .tg-guia--${id}: ${s.trim()}`);
  });

  test(`${id}: frases`, async () => {
    const frases = (await import(ruta(`frases/${id}.js`))).default;
    assert.deepEqual(Object.keys(frases).sort(), [...MOMENTS].sort());
    for (const [k, lista] of Object.entries(frases)) {
      assert.ok(Array.isArray(lista) && lista.length > 0, k);
      assert.equal(new Set(lista).size, lista.length, `${k}: repetida`);
      for (const t of lista) {
        assert.ok(t.length <= 40, `${k}: larga (${t.length}): ${t}`);
        assert.equal(t, t.trim());
        assert.doesNotMatch(t, /\p{Extended_Pictographic}/u, t);
        assert.doesNotMatch(t, /\b(campe[oó]na?|campeones|bienvenid[oa]s?|atent[oa]s?|list[oa]s?|cansad[oa]s?|segur[oa]s?|amig[oa]s?|chic[oa]s?|niñ[oa]s?)\b/i, `da por hecho el género: ${t}`);
      }
    }
  });
}

test('las frases salen como de una baraja: ninguna se repite hasta que han salido todas, ni al volver a empezar', async () => {
  for (const [guide, deLumi] of [['olmo', ''], ['lumi', ['a', 'b', 'c', 'd']]]) {
    const n = guide === 'lumi' ? deLumi.length : (await loadLines(guide)).correct.length;
    const todas = Array.from({ length: n * 30 }, () => line('correct', deLumi, { guide }));
    for (let i = 0; i < todas.length; i++) assert.notEqual(todas[i], todas[i + 1], guide);
    assert.equal(new Set(todas.slice(0, n)).size, n, guide);
    // tras cada vuelta entera, la siguiente vuelve a traerlas casi todas: la última que salió se queda fuera una vez
    assert.ok(todas.slice(n, 2 * n - 1).every((t, i, vuelta) => vuelta.indexOf(t) === i), guide);
  }
  assert.equal(line('correct', 'una sola', { guide: 'lumi' }), 'una sola');
});

test('en los crucigramas nadie promete lo que no hay: las filas no se cruzan, y las ayudas tienen su nombre', async () => {
  for (const id of guias) {
    const { clue, stuck } = (await import(ruta(`frases/${id}.js`))).default;
    for (const t of [...clue, ...stuck]) assert.doesNotMatch(t, /cruza|vecina|otras letras|\b(llave|linterna|escoba|susurro)\b/i, `${id}: ${t}`);
  }
});

test('los premios que esperan no siempre son una caja', async () => {      // también salen en el premio de cada día, que son monedas
  for (const id of guias) for (const t of (await import(ruta(`frases/${id}.js`))).default.reward) assert.doesNotMatch(t, /\b(caja\? |una caja|ábrelo|lo abro)\b/i, `${id}: ${t}`);
});

test('cada guía que se consigue dice por qué, y sin dar por hecho quién lo lee', () => {
  for (const { id, won } of GUIDES) if (id !== 'lumi') assert.match(won, /^(Por|De) .{8,40}[^.]$/, id);
});
