// Las formas redondas de Multiplica Birds con los puntos justos (birds/casa/trazos.js): la misma figura, con muchos menos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aligera } from '../../birds/casa/trazos.js';

const puntos = (o) => { const p = []; for (let i = 0; i < o.length; i += 3) { assert.equal(o[i], 4); p.push([o[i + 1], o[i + 2]]); } return p; };
const arco = (...a) => puntos(aligera([0, ...a]));
/** Los mismos puntos que saca Phaser 3.80.1 (GraphicsWebGLRenderer, case ARC). */
function phaser(x, y, r, desde, hasta, alReves, pasado) {
  const V = 2 * Math.PI, p = []; let g = hasta - desde;
  if (alReves) { if (g < -V) g = -V; else if (g > 0) g = g % V - V; } else if (g > V) g = V; else if (g < 0) g = V + g % V;
  for (let t = 0; t < 1 + pasado; t += 0.01) p.push([x + Math.cos(g * t + desde) * r, y + Math.sin(g * t + desde) * r]);
  return [...p, [x + Math.cos(g + desde) * r, y + Math.sin(g + desde) * r]];
}
const aRecta = ([x, y], [a, b], [c, d]) => { const l = Math.hypot(c - a, d - b) || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l / l)); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };

test('cada punto de Phaser queda a menos de 1/20 de punto de la figura nueva, que lleva muchos menos', () => {
  for (const a of [[10, 20, 30, 0, Math.PI / 2, false, 0], [0, 0, 8, Math.PI, 1.5 * Math.PI, false, 0], [0, 0, 400, 0, 2 * Math.PI, false, 0], [5, 5, 60, 1, -2, true, 0], [5, 5, 60, 1, 4, true, 0], [5, 5, 60, 3, 1, false, 0], [0, 0, 50, 0, 9, false, 0], [0, 0, 0, 0, 1, false, 0], [0, 0, 40, 0, 1, false, 0.01]]) {
    const de = phaser(...a), son = arco(...a);
    for (const p of de) assert.ok(Math.min(...son.slice(1).map((q, i) => aRecta(p, son[i], q))) < 0.05, `${a}: ${p}`);
    for (const i of [0, -1]) assert.ok(Math.hypot(de.at(i)[0] - son.at(i)[0], de.at(i)[1] - son.at(i)[1]) < 1e-6, 'empieza y acaba en el mismo sitio');
    assert.ok(son.length <= de.length);
  }
  assert.ok(arco(0, 0, 30, 0, Math.PI / 2, false, 0).length < 20, 'la esquina de un botón: 102 puntos en Phaser');
});

test('lo demás pasa tal cual, y una orden que no se conoce deja la figura como estaba', () => {
  const o = [7, 0xff0000, 1, 1, 5, 1, 2, 4, 3, 4, 2, 8, 3, 0, 0, 9, 9];
  assert.deepEqual(aligera(o), o);
  const rara = [1, 0, 0, 0, 30, 0, 1, false, 0, 99, 3]; assert.equal(aligera(rara), rara);
});
