// Dibujos de Planeta Maravilla (tools/images/families/construcciones, arquitectura y alturas): que se dibujen todos, limpios y ligeros,
// que cada monumento tenga su ficha y que el texto alternativo de la ficha no lo delate. No necesita los paquetes de tools/images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as construcciones from '../../tools/images/families/construcciones.mjs';
import * as arquitectura from '../../tools/images/families/arquitectura.mjs';
import * as alturas from '../../tools/images/families/alturas.mjs';
import { ESPANA } from '../../tools/images/families/_monumentos-espana.mjs';
import { MUNDO } from '../../tools/images/families/_monumentos-mundo.mjs';
import { FICHAS } from '../../tools/images/families/_monumentos-fichas.mjs';

const todas = [construcciones, arquitectura, alturas].flatMap((m) => m.familias);
const familias = new Map(todas.map((f) => [f.id, f]));
const llano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

test('todo el catálogo se dibuja: limpio, igual siempre y ligero', () => {
  assert.equal(familias.size, todas.length, 'ninguna familia repetida');
  for (const f of todas) {
    assert.ok(f.help.length > 40, `${f.id} explica su sintaxis`);
    assert.equal(new Set(f.list()).size, f.list().length, `${f.id} no repite`);
    for (const p of f.list()) {
      const ref = `${f.id}:${p}`, a = f.render(p);
      assert.match(ref, /^[a-z][a-z0-9-]*:[a-z0-9:/.,+=x_-]+$/, ref);
      assert.doesNotMatch(a.svg, /NaN|undefined|null|false|<text|<title|<!--|Infinity|#@|\bid="(?![pct]\d)/, ref);
      assert.equal(f.render(p).svg, a.svg, `${ref} es determinista`);
      assert.ok(a.w >= 80 && a.h >= 80 && a.w <= 1200 && a.h <= 720, `${ref} mide ${a.w}×${a.h}`);
      assert.ok(a.svg.length <= 14 * 1024, `${ref} pesa ${a.svg.length} sin optimizar`);
      const ids = new Set([...a.svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
      for (const [, id] of a.svg.matchAll(/(?:href="|url\()#([^")]+)/g)) assert.ok(ids.has(id), `${ref} usa #${id}, que no está`);
      const nombre = f.names(p); assert.ok(typeof nombre === 'string' && nombre.length > 2, `${ref} tiene nombre`);
    }
  }
});

test('cada monumento tiene su ficha, y su texto alternativo no lo delata', () => {
  const m = familias.get('monumento');
  assert.deepEqual([...m.list()].sort(), Object.keys(FICHAS).sort());
  for (const k of [...Object.keys(ESPANA), ...Object.keys(MUNDO)]) assert.ok(FICHAS[k], `${k} tiene ficha`);
  assert.equal(new Set(m.list().map((p) => m.render(p).svg)).size, m.list().length, 'ninguno es igual que otro');
  // Palabras que dicen el tipo de edificio, no cuál es: esas sí pueden salir en la descripción
  const comunes = new Set('arco arcos torre torres castillo castillos palacio puente templo iglesia catedral casa casas blanca ventana campanario molino molinos muralla murallas mezquita museo teatro puerta puertas columna columnas estatua monasterio ciudad cruz piedra piedras madera rueda grande circulo ruinas romano romana romanos griego griega hindu budista dentro sobre agua barco vela forma patio pabellon dorado dorada colgante colgantes cuento barro iglesias guerreros caballo gallinero gallina gallo rascacielos roca rocas mudejar romanica gotica capilla grua dragon arbol drago reloj viento oro'.split(' '));
  for (const [k, [zona, alt, preguntar]] of Object.entries(FICHAS)) {
    assert.ok(alt.length >= 4 && alt.length <= 120, `${k}: alt de ${alt.length}`);
    assert.ok(zona && preguntar.length > 10, `${k}: zona y qué preguntar`);
    const nombre = llano(`${m.names(k)} ${k.replaceAll('-', ' ')}`).match(/[a-z]{4,}/g).filter((x) => !comunes.has(x));
    for (const x of nombre) assert.ok(!new RegExp(`\\b${x}\\b`).test(llano(alt)), `${k}: «${x}» está en «${alt}»`);
  }
});

test('las partes se pueden señalar de una en una o con letras, y lo que no existe da error', () => {
  for (const [ref, letras] of [['castillo', 'torre+foso+almenas'], ['castillo-dentro', 'adarve+aljibe+despensa'], ['catedral', 'arbotante+gargola+roseton'], ['templo', 'fronton+columna'], ['puente', 'arco+tajamar'], ['mezquita', 'minarete+cupula']]) {
    const f = familias.get(ref); assert.ok(f.render(letras).svg.length > f.render('entero').svg.length, `${ref}:${letras}`);
  }
  for (const [f, p] of [['monumento', 'no-existe'], ['castillo-dentro', 'ascensor'], ['alturas', 'giralda+giralda'], ['alturas', 'giralda+luna'], ['alturas', 'giralda+casa+coliseo+piramide+taj-mahal'], ['arco', 'raro']]) assert.throws(() => familias.get(f).render(p), `${f}:${p}`);
});

test('las alturas están a escala: lo que mide cada silueta, comparado con la torre Eiffel, son sus metros', () => {
  // Lo más alto de un trazado; en las curvas Q cuenta el punto de en medio, no el de control
  const cima = (ds) => Math.min(...ds.flatMap((d) => {
    let y = 0;
    return [...d.matchAll(/([MLQ])([^MLQZ]*)/g)].flatMap(([, t, ns]) => { const v = ns.match(/-?[\d.]+/g).map(Number), y0 = y; y = v.at(-1); return t === 'Q' ? [y, (y0 + 2 * v[1] + y) / 4] : [y]; });
  }));
  for (const [k, metros] of Object.entries({ 'sagrada-familia': 172.5, piramide: 139, giralda: 104, 'big-ben': 96, 'estatua-de-la-libertad': 93, 'taj-mahal': 73, 'torre-de-pisa': 56, coliseo: 48, 'cristo-redentor': 38, casa: 11 })) {
    const { svg, h } = familias.get('alturas').render(`${k}+torre-eiffel`), pie = h - 74;
    // Los trazados de color van en orden: la raya de metros (sin relleno), las piezas del primero y, la última, la torre Eiffel
    const piezas = [...svg.matchAll(/<path\b[^>]*>/g)].map((m) => m[0]).filter((t) => /fill="#(?!none)/.test(t)).map((t) => t.match(/ d="([^"]+)"/)[1]).filter((d) => d.endsWith('Z'));
    const mio = pie - cima(piezas.slice(0, -1)), eiffel = pie - cima(piezas.slice(-1));
    assert.ok(Math.abs((mio / eiffel) * 330 - metros) <= metros * 0.03 + 0.5, `${k}: ${((mio / eiffel) * 330).toFixed(1)} m en vez de ${metros}`);
  }
});
