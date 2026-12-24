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
const { MOMENTS } = await import('../../public/js/art/guias/frases/index.js');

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
