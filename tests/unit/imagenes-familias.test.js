// Familias de imágenes de matemáticas y diagramas (tools/images/families): que lo dibujado sea lo que dice la referencia.
// Solo las que no necesitan los paquetes de tools/images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LETRAS } from '../../tools/images/families/_letras.mjs';
import * as cosas from '../../tools/images/families/cosas.mjs';
import * as construcciones from '../../tools/images/families/construcciones.mjs';
import * as cuadricula from '../../tools/images/families/cuadricula.mjs';
import * as cuerpo from '../../tools/images/families/cuerpo.mjs';
import * as datos from '../../tools/images/families/datos.mjs';
import * as espacio from '../../tools/images/families/espacio.mjs';
import * as figura from '../../tools/images/families/figura.mjs';
import fraccion, { reparto } from '../../tools/images/families/fraccion.mjs';
import * as medida from '../../tools/images/families/medida.mjs';
import * as naturaleza from '../../tools/images/families/naturaleza.mjs';
import * as reloj from '../../tools/images/families/reloj.mjs';
import * as senales from '../../tools/images/families/senales.mjs';
import simetria, { esEje, mitad, otraMitad } from '../../tools/images/families/simetria.mjs';
import * as solido from '../../tools/images/families/solido.mjs';
import * as tierra from '../../tools/images/families/tierra.mjs';

const familias = new Map([cosas, construcciones, cuadricula, cuerpo, datos, espacio, figura, medida, naturaleza, reloj, senales, solido, tierra]
  .flatMap((m) => m.familias).concat(fraccion, simetria).map((f) => [f.id, f]));
const pinta = (ref) => { const i = ref.indexOf(':'); return familias.get(ref.slice(0, i)).render(ref.slice(i + 1)); };

test('todo el catálogo se dibuja, limpio y siempre igual', () => {
  for (const f of familias.values()) {
    assert.ok(f.help.length > 20, `${f.id} explica su sintaxis`);
    const lista = f.list();
    assert.equal(new Set(lista).size, lista.length, `${f.id} no repite`);
    for (const p of lista) {
      const { svg, w, h } = f.render(p); const ref = `${f.id}:${p}`;
      assert.match(ref, /^[a-z0-9][a-z0-9:/.,+=x_-]*$/, ref);
      assert.ok(Number.isInteger(w) && Number.isInteger(h) && w >= 80 && h >= 80 && w <= 1200 && h <= 1200, `${ref} mide ${w}×${h}`);
      assert.doesNotMatch(svg, /NaN|undefined|<text|<title|<!--|Infinity/, ref);
      assert.equal(f.render(p).svg, svg, `${ref} es determinista`);
    }
  }
});

test('los parámetros que no valen dan un error que nombra la referencia', () => {
  for (const ref of ['reloj:13:00', 'reloj:0:30', 'reloj:3:60', 'reloj:3:5', 'reloj:3', 'reloj:3:30:raro', 'reloj-digital:24:00', 'fraccion:1/0', 'fraccion:3/2:conjunto', 'fraccion:a/b', 'fraccion:1/2:rara',
    'figura:', 'figura:trebol', 'figura:cuadrado:gris', 'figura:constructor', 'angulo:0', 'angulo:361', 'angulo:200:transportador', 'solido:esfera:arista', 'desarrollo:esfera', 'simetria:corazon', 'simetria:mal-1', 'simetria:mitad-21',
    'cuadricula:0x3', 'cuadricula:13x2', 'cuadricula:000', 'cuadricula:11/1', 'coordenadas:7,1', 'coordenadas:1,1+1,1', 'coordenadas:tablero:g1', 'cubos:6', 'cubos:0', 'cubos:10/02', 'laberinto:d:1', 'laberinto:a:0',
    'recta:0..10:3:4', 'recta:0..10:1:11', 'recta:5..5:1:5', 'regla:lapiz:16', 'regla:lapiz:9-2', 'termometro:51', 'balanza:5:igual:3', 'balanza:5:mas:9', 'balanza:oro:igual:3', 'dinero:3e', 'dinero:13x1e', 'dinero:0x1e', 'bloques:0', 'bloques:1000',
    'dados:7', 'dados:1-1-1-1-1', 'domino:3', 'abaco:10000', 'calendario:32:l', 'calendario:30:k', 'calendario:30:l:31', 'grafico:sectores:a=50,b=40', 'grafico:barras:a=101,b=2', 'grafico:barras:a=1,a=2', 'grafico:tarta:a=1,b=2', 'serie:_,_,arriba', 'serie:gato,perro,_',
    'planta:nada', 'planta:raiz+raiz', 'cuerpo:toString', 'luna:', 'brujula:arriba', 'estado:solido-solido', 'senal:stop ', 'nota:do+do+do+do+do+do']) {
    assert.throws(() => pinta(ref), (e) => e.message.includes(ref.slice(0, ref.indexOf(':'))), ref);
  }
});

test('reloj: la aguja de las horas avanza con los minutos', () => {
  assert.deepEqual(reloj.angulos(3, 0), { horas: 90, minutos: 0 });
  assert.deepEqual(reloj.angulos(3, 30), { horas: 105, minutos: 180 });
  assert.deepEqual(reloj.angulos(12, 45), { horas: 22.5, minutos: 270 });
  assert.match(pinta('reloj:9:20').svg, /rotate\(280\)/);
});

test('fracciones: tantos trozos como el denominador y tantos pintados como el numerador', () => {
  const cuenta = (ref) => { const s = pinta(ref).svg; const blancos = (s.match(/<(path|rect|circle)[^>]*fill="#fff"/g) ?? []).length; const todos = (s.match(/<(path|rect|circle)[^>]*fill="#[^>]*/g) ?? []).length; return [todos - blancos, todos]; };
  for (const [ref, pintados, total] of [['3/4', 3, 4], ['5/4', 5, 8], ['1/1', 1, 1], ['0/3', 0, 3], ['5/8:barra', 5, 8], ['9/6:barra', 9, 12], ['4/10:conjunto', 4, 10], ['35/100:cuadricula', 35, 100], ['2/5:mal-partida', 2, 5]]) assert.deepEqual(cuenta(`fraccion:${ref}`), [pintados, total], ref);
  assert.deepEqual(reparto(12), [3, 4]); assert.deepEqual(reparto(7), [1, 7]);
});

test('figuras: lados iguales y ángulos según su nombre', () => {
  const lados = (k) => { const p = figura.POLIGONOS[k][1]; return p.map((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }); };
  const angulos = (k) => { const p = figura.POLIGONOS[k][1]; return p.map((b, i) => { const a = p.at(i - 1); const c = p[(i + 1) % p.length]; const u = [a[0] - b[0], a[1] - b[1]]; const v = [c[0] - b[0], c[1] - b[1]]; return Math.acos((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))) * 180 / Math.PI; }); };
  const distintos = (l) => new Set(l.map((x) => Math.round(x * 10))).size;
  const n = { pentagono: 5, hexagono: 6, heptagono: 7, octogono: 8, eneagono: 9, decagono: 10, dodecagono: 12, cuadrado: 4, 'triangulo-equilatero': 3 };
  for (const [k, v] of Object.entries(n)) { assert.equal(lados(k).length, v, k); assert.equal(distintos(lados(k)), 1, k); assert.equal(distintos(angulos(k)), 1, k); }
  for (const [k, v] of Object.entries({ 'pentagono-irregular': 5, 'pentagono-casa': 5, 'hexagono-irregular': 6, 'heptagono-irregular': 7, 'octogono-irregular': 8 })) { assert.equal(lados(k).length, v, k); assert.ok(distintos(lados(k)) > 1, k); }
  assert.equal(distintos(lados('triangulo-isosceles')), 2); assert.equal(distintos(lados('triangulo-escaleno')), 3); assert.equal(distintos(lados('rombo')), 1); assert.equal(distintos(lados('trapezoide')), 4);
  assert.ok(angulos('triangulo-rectangulo').some((a) => Math.abs(a - 90) < 0.01)); assert.ok(Math.max(...angulos('triangulo-acutangulo')) < 85); assert.ok(Math.max(...angulos('triangulo-obtusangulo')) > 100);
  assert.deepEqual([30, 90, 120, 180, 270, 360].map(figura.tipoAngulo), ['agudo', 'recto', 'obtuso', 'llano', 'cóncavo', 'completo']);
});

test('cuerpos: caras, aristas y vértices, y desarrollos que se cierran (o no) en un cubo', () => {
  assert.deepEqual(solido.cuenta('cubo'), { caras: 6, vertices: 8, aristas: 12 }); assert.deepEqual(solido.cuenta('piramide-cuadrada'), { caras: 5, vertices: 5, aristas: 8 });
  for (const k of Object.keys(solido.POLIEDROS)) { const c = solido.cuenta(k); assert.equal(c.caras + c.vertices - c.aristas, 2, `Euler en ${k}`); }
  for (const [k, v] of Object.entries(solido.CUBOS)) assert.ok(solido.esCubo(v.split('/')), k);
  for (const [k, v] of Object.entries(solido.FALSOS)) { assert.equal(v.replace(/[^1]/g, '').length, 6, k); assert.ok(!solido.esCubo(v.split('/')), k); }
});

test('simetría: ejes verdaderos y las cuatro mitades distintas', () => {
  assert.ok(esEje('mariposa', 'vertical')); assert.ok(!esEje('mariposa', 'horizontal')); assert.ok(!esEje('rectangulo', 'diagonal')); assert.ok(!esEje('romboide', 'vertical')); assert.ok(esEje('cuadrado', 'diagonal'));
  for (let k = 1; k <= 20; k++) {
    const m = mitad(k); assert.deepEqual(otraMitad(m), m.map((f) => [...f].reverse()));
    assert.equal(new Set([0, 1, 2, 3].map((e) => JSON.stringify(otraMitad(m, e)))).size, 4, `patrón ${k}`);
  }
});

test('cuadrícula, cubos y laberinto', () => {
  assert.deepEqual(cuadricula.mide(['1111', '1111', '1111']), { area: 12, perimetro: 14 }); assert.deepEqual(cuadricula.mide(['100', '111']), { area: 4, perimetro: 10 }); assert.deepEqual(cuadricula.mide(['111', '101', '111']), { area: 8, perimetro: 16 });
  assert.equal(cuadricula.tapada([[3, 2, 1], [2, 1, 1], [1, 0, 0]]), null); assert.deepEqual(cuadricula.tapada([[1, 0], [0, 2]]), [1, 1]);
  for (const buena of 'abc') for (let k = 1; k <= 50; k++) {
    const { puertas, meta, pasos } = cuadricula.laberinto(buena, k);
    const llega = puertas.map(([x, y]) => { const vistos = new Set([`${x},${y}`]); for (const c of vistos) for (const p of pasos) { const [a, b] = p.split('>'); if (a === c) vistos.add(b); } return vistos.has(meta.join()); });
    assert.deepEqual(llega, [...'abc'].map((c) => c === buena), `laberinto ${buena}:${k}`);
  }
});

test('dinero, sectores y fases de la Luna', () => {
  const total = (p) => medida.dineroDe(p).reduce((s, x) => s + x[1], 0);
  assert.equal(total('2e+50c+3x10c'), 280); assert.equal(total('20e+5e+1c'), 2501);
  assert.equal(familias.get('dinero').names('1c'), 'Moneda de 1 céntimo'); assert.equal(familias.get('dinero').names('20e'), 'Billete de 20 euros');
  // En España, la Luna que crece tiene la luz a la derecha.
  assert.match(pinta('luna:cuarto-creciente').svg, /scale\(1 1\)/); assert.match(pinta('luna:cuarto-menguante').svg, /scale\(-1 1\)/);
});

test('diagramas: una flecha, varias con letra o ninguna', () => {
  const letras = (ref) => (pinta(ref).svg.match(/r="27"/g) ?? []).length; const flechas = (ref) => (pinta(ref).svg.match(/M0 0L21 -30/g) ?? []).length / 2;
  assert.deepEqual([flechas('organos:entero'), letras('organos:entero')], [0, 0]); assert.deepEqual([flechas('organos:pulmon'), letras('organos:pulmon')], [1, 0]);
  assert.deepEqual([flechas('organos:corazon+pulmon+higado'), letras('organos:corazon+pulmon+higado')], [3, 3]);
  // Dos partes cualesquiera del mismo diagrama se pueden señalar a la vez sin que se pisen las letras.
  for (const id of ['cara', 'cuerpo', 'esqueleto', 'planta', 'flor', 'relieve', 'tierra', 'diente']) { const l = familias.get(id).list().filter((p) => p !== 'entero'); for (const a of l) for (const b of l) if (a !== b) assert.doesNotThrow(() => pinta(`${id}:${a}+${b}`)); }
});

test('hay contorno para todo lo que se puede escribir', () => {
  for (const c of 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZáéíóúüñabcdefghijklmnopqrstuvwxyz0123456789+−=%€°,.¿?¡!') assert.ok(LETRAS[c], c);
  assert.equal(datos.rotulo('platano'), 'Plátano'); assert.equal(datos.rotulo('pan_de_ajo'), 'Pan de ajo');
});
