// Los cofres que se ganan jugando (docs/COFRES-DE-JUEGO.md): las piezas comunes, probadas con los dos juegos que las usan. Torres, con cartas inventadas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import { CANDADOS, COFRES, GRAN, NORMAL, SIN_COFRES, apuntarPartida, faltanParaGran, queNuevo, sortearNuevo, unoDe } from '../../shared/cofres-de-juego.js';

const todo = { acabar: true, ganar: true, bien: 3 };

test('tres candados son un cofre, los que sobran se guardan y nunca salen dos cofres de una partida', () => {
  let r = apuntarPartida(SIN_COFRES, { acabar: true, bien: 1 });
  assert.deepEqual(r, { estado: { candados: 1, calculo: 0, cuenta: 0 }, abiertos: ['acabar'], cofre: null });
  r = apuntarPartida(r.estado, { acabar: true });
  assert.equal(r.estado.candados, 2);
  r = apuntarPartida(r.estado, todo);
  assert.deepEqual(r, { estado: { candados: 2, calculo: 0, cuenta: 1 }, abiertos: [...CANDADOS], cofre: NORMAL });
  assert.equal(apuntarPartida(SIN_COFRES, {}).estado.candados, 0);
});

test('calcular: en Birds lo que falta sigue contando en la siguiente; sin «sigueContando» tienen que ser tres en la misma', () => {
  let birds = SIN_COFRES, suelto = SIN_COFRES;
  for (const [bien, abreBirds] of [[1, false], [1, false], [1, true], [2, false], [5, true], [2, false]]) {
    const b = apuntarPartida(birds, { bien }, { sigueContando: true }), t = apuntarPartida(suelto, { bien });
    assert.equal(b.abiertos.includes('calcular'), abreBirds);
    assert.equal(t.abiertos.includes('calcular'), bien >= 3);
    birds = b.estado; suelto = t.estado;
    assert.equal(suelto.calculo, 0);
  }
  assert.equal(birds.calculo, 2);
});

test('uno de cada tres es Gran cofre, y lo que se dice que falta es lo que falta', () => {
  let estado = SIN_COFRES;
  for (let i = 1; i <= 30; i++) {
    const falta = faltanParaGran(estado), r = apuntarPartida(estado, todo);
    assert.equal(r.cofre, i % 3 === 0 ? GRAN : NORMAL);
    assert.equal(r.cofre === GRAN, falta === 1);
    estado = r.estado;
  }
  assert.equal(faltanParaGran(undefined), 3);
});

test('10.000 cofres: nada repetido, nunca tres seguidos sin algo nuevo mientras quede, y uno de cada diez trae regalo', () => {
  let cofres = 0, normales = 0, regalos = 0;
  for (let persona = 0; cofres < 10_000; persona++) {
    const rnd = createRng(`cartas-${persona}`), cartas = Array.from({ length: 65 }, (_, i) => `carta-${i}`), tengo = new Set();
    let estado = SIN_COFRES, sinNueva = 0;
    while (tengo.size < cartas.length) {
      const r = apuntarPartida(estado, todo), faltan = cartas.filter((c) => !tengo.has(c)), sale = sortearNuevo(r.cofre, { faltan }, rnd);
      estado = r.estado; cofres++;
      if (r.cofre === NORMAL) { normales++; regalos += Number(sale !== null); } else assert.ok(sale);
      if (sale) { assert.ok(faltan.includes(sale)); tengo.add(sale); }
      sinNueva = sale ? 0 : sinNueva + 1;
      assert.ok(sinNueva <= 2, 'tres seguidos sin nada nuevo');
    }
  }
  assert.ok(Math.abs(regalos / normales - 1 / COFRES.sueltoCada) < 0.015, `${regalos} de ${normales}`);
});

test('con el mismo azar sale lo mismo, todas son igual de probables y lo que se enseña es lo que se sortea', () => {
  const faltan = ['a', 'b', 'c', 'd'], cuenta = { a: 0, b: 0, c: 0, d: 0 }, uno = createRng('x'), dos = createRng('x');
  for (let i = 0; i < 4000; i++) { const id = sortearNuevo(GRAN, { faltan }, uno); assert.equal(id, sortearNuevo(GRAN, { faltan }, dos)); cuenta[id]++; }
  for (const n of Object.values(cuenta)) assert.ok(Math.abs(n - 1000) < 120, JSON.stringify(cuenta));
  assert.deepEqual(queNuevo(GRAN, { faltan, seguro: 'c' }), { probabilidad: 1, entre: ['c'] });
  assert.deepEqual(queNuevo(GRAN, { faltan, seguro: 'ya-la-tiene' }), { probabilidad: 1, entre: faltan });
  assert.deepEqual(queNuevo(GRAN, { faltan, antes: ['d', 'z'] }), { probabilidad: 1, entre: ['d'] });
  assert.deepEqual(queNuevo(NORMAL, { faltan, seguro: 'c' }), { probabilidad: 0.1, entre: faltan });
  assert.deepEqual(queNuevo(GRAN, { faltan: [] }), { probabilidad: 0, entre: [] });
  assert.equal(sortearNuevo(GRAN, { faltan: [] }, uno), null);
  assert.equal(unoDe(['a', 'b'], () => 0.999999), 'b');
});

test('el módulo común no sabe nada de ningún juego ni trae otros archivos', () => {
  const texto = readFileSync(new URL('../../shared/cofres-de-juego.js', import.meta.url), 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '');
  assert.doesNotMatch(texto, /\bimport\b|Math\.random|Date|adorno|carta|torres|birds/i);
});
