// Dibujos de Planeta Hechizo (tools/images/families/magia-*.mjs y _magia.mjs): que se dibujen todos, limpios, ligeros y legibles;
// que en las ilusiones el dibujo mida justo lo que dice la respuesta; que los trucos salgan como se cuenta, resueltos aquí por otro camino,
// y que la respuesta de cada pregunta de imagen sea la que sale de su dibujo. No necesita los paquetes de tools/images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as ilusiones from '../../tools/images/families/magia-ilusiones.mjs';
import * as trucos from '../../tools/images/families/magia-trucos.mjs';
import { COMPARAR, CUERDAS, cordon, cruces, determinante, mayor, vasos } from '../../tools/images/families/_magia.mjs';

const familias = new Map([ilusiones, trucos].flatMap((m) => m.familias).map((f) => [f.id, f]));
const pinta = (ref) => { const i = ref.indexOf(':'); return familias.get(ref.slice(0, i)).render(ref.slice(i + 1)).svg; };
const preguntas = JSON.parse(readFileSync(new URL('../../content/image-questions/magia.json', import.meta.url), 'utf8')).questions;
const buena = (id) => { const p = preguntas.find((x) => x.id === id); assert.ok(p, id); return p.oi ? p.oi[p.a] : p.o ? p.o[p.a] : p.a; };
const de = (ref) => preguntas.filter((p) => p.img === ref).map((p) => p.id);

/** Las piezas medidas del dibujo (llevan data-m): su letra, sus atributos y los números de su trazo. */
const piezas = (svg) => [...svg.matchAll(/<(\w+) ([^>]*data-m="([^"]+)"[^>]*)>/g)].map(([, tag, a, m]) => ({ tag, m, a: Object.fromEntries([...a.matchAll(/([\w-]+)="([^"]*)"/g)].map((x) => [x[1], x[2]])) }));
const nums = (s) => (s.match(/-?\d*\.?\d+/g) ?? []).map(Number);
function punta(d) { // principio y fin de una raya: M x y L x y, H x o V y
  const [x, y, ...r] = nums(d); return /H/.test(d) ? [x, y, r[0], y] : /V/.test(d) ? [x, y, x, r[0]] : [x, y, r[0], r[1]];
}
const largo = ([x, y, u, v]) => Math.hypot(u - x, v - y);
const mide = ({ tag, a }) => (tag === 'circle' ? Number(a.r) : tag === 'rect' ? Number(a.width) : /A/.test(a.d) ? nums(a.d)[7] - nums(a.d)[0] : largo(punta(a.d)));

test('todo se dibuja: limpio, igual siempre, ligero y legible en un móvil', () => {
  assert.equal(familias.size, [ilusiones, trucos].flatMap((m) => m.familias).length, 'ninguna familia repetida');
  for (const f of familias.values()) {
    assert.ok(f.help.length > 40, `${f.id} explica su sintaxis`); assert.equal(new Set(f.list()).size, f.list().length, `${f.id} no repite`);
    for (const p of f.list()) {
      const ref = `${f.id}:${p}`, a = f.render(p);
      assert.match(ref, /^[a-z][a-z0-9-]*:[a-z0-9:/.,+=x_-]+$/, ref);
      assert.doesNotMatch(a.svg, /NaN|undefined|null|false|\[object|<text|<title|<!--|Infinity|#@|\bid="(?!p\d)/, ref);
      assert.equal(f.render(p).svg, a.svg, `${ref} es determinista`);
      assert.ok(a.w >= 80 && a.h >= 80 && a.w <= 1200 && a.h <= 720, `${ref} mide ${a.w}×${a.h}`);
      assert.ok(a.svg.length <= 24 * 1024, `${ref} pesa ${a.svg.length} sin optimizar`);
      assert.ok((a.letra ?? Infinity) >= 10, `${ref}: la letra más pequeña queda en ${a.letra?.toFixed(1)} px`);
      assert.ok(typeof f.names(p) === 'string' && f.names(p).length > 2, `${ref} tiene nombre`);
    }
    assert.throws(() => f.render('esto-no-existe'), `${f.id} avisa si la referencia está mal`);
  }
});

test('ilusiones: lo dibujado mide justo lo que dice la respuesta', () => {
  for (const [ref, dicho] of Object.entries(COMPARAR)) {
    const ps = piezas(pinta(`ilusion:${ref}`)); assert.deepEqual(ps.map((p) => p.m), ['A', 'B', 'C'].slice(0, dicho.length), ref);
    const m = ps.map(mide), max = Math.max(...m), iguales = m.map((v) => Math.abs(v - max) < 0.11);
    assert.equal(iguales.every(Boolean) ? 'igual' : iguales.flatMap((x, i) => (x ? ['ABC'[i]] : [])).join('='), mayor(dicho), `${ref} mide ${m}`);
    if (!iguales.every(Boolean)) assert.ok(max / Math.min(...m) >= 1.18, `${ref}: la diferencia se ve`);
  }
  const gana = { igual: /iguales|lo mismo/, A: /^La A/, B: /^La B/, 'A=C': /La A y la C/ };
  let vistas = 0;
  for (const p of preguntas) { const k = p.img?.replace('ilusion:', ''); if (p.img?.startsWith('ilusion:') && COMPARAR[k] && p.id !== 'magia-3-112') { assert.match(p.o[p.a], gana[mayor(COMPARAR[k])], p.id); vistas++; } }
  assert.ok(vistas >= 13, `${vistas} preguntas de comparar`);
  for (const p of preguntas.filter((x) => x.oi?.every((r) => COMPARAR[r.replace('ilusion:', '')]))) assert.deepEqual(p.oi.map((r) => mayor(COMPARAR[r.replace('ilusion:', '')]) !== 'igual'), p.oi.map((_, i) => i === p.a), p.id);
});

test('ilusiones: las rayas que son rectas y paralelas lo son, y la que sigue es la que sigue', () => {
  for (const [ref, n] of [['hering', 2], ['zollner', 4], ['pared', 9]]) {
    const rs = piezas(pinta(`ilusion:${ref}`)).map((p) => punta(p.a.d)); assert.equal(rs.length, n, ref);
    const giro = ([x, y, u, v]) => (Math.atan2(v - y, u - x) * 180) / Math.PI; for (const r of rs) assert.ok(Math.abs(giro(r) - giro(rs[0])) < 0.01, `${ref}: ${giro(r)}`);
  }
  assert.equal(buena('magia-1-117'), false); assert.equal(buena('magia-2-127'), true); assert.match(buena('magia-2-117'), /Rectas/);
  for (const k of ['a', 'b']) {
    const [e, ...xs] = piezas(pinta(`ilusion:poggendorff:${k}`)), [x, y, u, v] = punta(e.a.d), m = (v - y) / (u - x);
    const sigue = xs.filter((p) => { const [a, b, c, d] = punta(p.a.d); return Math.abs(y + m * (a - x) - b) < 0.5 && Math.abs((d - b) / (c - a) - m) < 1e-3; }); assert.deepEqual(sigue.map((p) => p.m), [k.toUpperCase()]);
  }
  assert.equal(buena('magia-3-110'), 'Con la B');
  const medio = pinta('ilusion:muller-lyer:medio'), [a, , b] = punta(piezas(medio)[0].a.d), punto = Number(/<circle cx="([\d.]+)"[^>]*#E0263C/.exec(medio)?.[1]); assert.equal(punto, (a + b) / 2); assert.equal(buena('magia-3-109'), true);
  const [A, B] = piezas(pinta('ilusion:muller-lyer:regla:2-9+1-8')).map(mide); assert.equal(A, B); assert.match(buena('magia-4-102'), /lo mismo/);
});

test('vasos: la bola acaba donde dice la respuesta, moviendo los vasos de verdad', () => {
  for (const p of preguntas.filter((x) => x.img?.startsWith('cubiletes:'))) {
    const v = vasos(p.img.slice(10)), sitio = Number(/\d/.exec(p.o[p.a])[0]);
    const mueve = (desde) => { const fila = Array.from({ length: v.N }, (_, i) => i + 1 === desde); for (const [a, b] of v.cambios) [fila[a - 1], fila[b - 1]] = [fila[b - 1], fila[a - 1]]; return fila.indexOf(true) + 1; };
    if (v.tapado) assert.deepEqual([1, 2, 3].filter((s) => mueve(s) === v.acaba), [sitio], p.id); else assert.equal(mueve(v.sale), sitio, p.id);
  }
  for (const mal of ['3:4:1-2', '3:1:1-1', '3:1:1-4', '3:x:1-2', '3:1:1-2:fin=2']) assert.throws(() => vasos(mal), mal);
});

test('cartas, tarjetas, monedas y vasos: la respuesta sale de lo que se ve', () => {
  // «naipes:rombo-8,…/…»: la única carta que, al pasarla, iguala los montones.
  const [a, b] = 'rombo-8,pica-5,corazon-3/trebol-4,pica-6'.split('/').map((m) => m.split(',').map((c) => Number(c.slice(-1)))), S = (xs) => xs.reduce((x, y) => x + y, 0);
  assert.deepEqual([...a.filter((c) => S(a) - c === S(b) + c), ...b.filter((c) => S(b) - c === S(a) + c)], [Number(/\d/.exec(buena('magia-3-101'))[0])]);
  // dorsos: todas las filas posibles con 2, 4, 6 y 8
  const perm = (xs) => (xs.length ? xs.flatMap((x, i) => perm(xs.filter((_, j) => j !== i)).map((r) => [x, ...r])) : [[]]);
  const filas = perm([2, 4, 6, 8]).filter((f) => { const i = f.indexOf(8), j = f.indexOf(2), k = f.indexOf(4); return (i === 0 || i === 3) && j === i - 1 && Math.abs(j - k) !== 1; });
  assert.equal(filas.length, 1); assert.equal(buena('magia-4-107'), `El ${filas[0][1]}`);
  const tres = []; for (let x = 0; x < 18; x++) for (let y = 0; y < 18; y++) if (x + y === 11 && y + (17 - x - y) === 12) tres.push(y); assert.deepEqual(tres, [Number(buena('magia-4-118'))]);
  const T = '1+3+5+7/2+3+6+7/4+5+6+7'.split('/').map((t) => t.split('+').map(Number)); assert.deepEqual(T[0].filter((n) => T[2].includes(n) && !T[1].includes(n)), [Number(/\d/.exec(buena('magia-3-106'))[0])]);
  // cinco monedas de dos en dos: todos los estados a los que se llega
  const vistos = new Set([0b00011]), cola = [0b00011]; while (cola.length) { const e = cola.pop(); for (let i = 0; i < 5; i++) for (let j = 0; j < i; j++) { const n = e ^ (1 << i) ^ (1 << j); if (!vistos.has(n)) { vistos.add(n); cola.push(n); } } } assert.equal(vistos.has(0b11111), buena('magia-4-114'));
  // dar la vuelta a un triángulo: monedas que NO coinciden con la mejor colocación del triángulo invertido
  const mover = (n) => { const arriba = [], abajo = []; for (let f = 0; f < n; f++) for (let i = 0; i <= f; i++) { arriba.push([2 * i - f, f]); abajo.push([2 * i - f, -f]); } let mejor = 0; for (let dx = -12; dx <= 12; dx++) for (let dy = -2; dy <= 12; dy++) { const s = new Set(abajo.map(([x, y]) => `${x + dx},${y + dy}`)); mejor = Math.max(mejor, arriba.filter((p) => s.has(p.join())).length); } return arriba.length - mejor; };
  assert.equal(mover(4), Number(buena('magia-4-123'))); assert.equal(mover(3), 2); assert.match(buena('magia-3-118'), /^Dos/);
  assert.equal(S(Array.from({ length: 11 }, (_, i) => i + 1)), Number(buena('magia-4-109')));
});

test('cuerdas: solo una se deshace al tirar', () => {
  for (const [k, { cruces: n }] of Object.entries(CUERDAS)) { assert.equal(cruces(cordon(k)).length, n, k); assert.equal(determinante(k) === 1, k === 'lazada-falsa', `${k}: ${determinante(k)}`); }
  assert.equal(buena('magia-3-108'), 'cuerda:lazada-falsa');
});

test('toda pregunta de imagen usa un dibujo que existe, y de los nuestros se usan casi todos', () => {
  const indice = new Set(preguntas.flatMap((p) => [p.img, ...(p.oi ?? [])]).filter((r) => r && familias.has(r.split(':')[0])));
  for (const r of indice) assert.doesNotThrow(() => pinta(r), r); assert.ok(indice.size >= 85, `${indice.size}`); assert.ok(de('ilusion:hering').length);
});
