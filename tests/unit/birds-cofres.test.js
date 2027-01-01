// Multiplica Birds: sus cofres, sus trozos y el adorno que busca (docs/COFRES-DE-JUEGO.md).
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import { ADORNOS, adornoPorId } from '../../shared/birds/adornos.js';
import { ALBUM_CON_COFRE, ARMARIO, abrirCofre, adornosLibres, buscar, candadosDe, cofrePorMotivo, darAdorno, dibujoDe, frase, loTieneTodo, pegaAdorno, precioDe, quePuedeSalir } from '../../shared/birds/cofres.js';
import { TROZOS, pagar } from '../../shared/birds/economia.js';
import { DESAFIOS, MUNDOS } from '../../shared/birds/niveles.js';
import { CHESTS } from '../../shared/constants.js';
import { GRAN, NORMAL, SIN_COFRES } from '../../shared/cofres-de-juego.js';

const fijo = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(fijo); Object.freeze(x); } return x; };
const LIBRES = ADORNOS.filter((x) => !x.camino).map((x) => x.id), MUNDOS12 = MUNDOS.map((m) => m.id), llenas = { pista: 20, pajaro: 20, escudo: 20 };
const jugar = (estado, partida, { antes, hoy } = {}, armario) => { const pago = pagar(partida, { antes, hoy }); return { pago, ...candadosDe(estado, { ...partida, acabada: partida.acabada ?? true }, pago, armario) }; };

test('10.000 cofres: ningún adorno repetido, ninguno antes de tiempo y nunca tres seguidos sin uno nuevo', () => {
  let cofres = 0;
  for (let p = 0; cofres < 10_000; p++) {
    const rnd = createRng(`birds-${p}`);
    let armario = ARMARIO, sin = 0, mundos = 0;
    for (let n = 1; adornosLibres(armario).length || mundos < 12; n++) {
      if (n % 5 === 0 && mundos < 12) armario = { ...armario, mundos: [...armario.mundos, ++mundos] };
      if (!adornosLibres(armario).length) continue;
      const antes = fijo(structuredClone(armario)), r = abrirCofre(antes, { clase: n % 3 === 0 ? GRAN : NORMAL }, rnd), { adorno, junto, ayuda } = r.sale;
      cofres++;
      for (const id of [adorno, junto].filter(Boolean)) { assert.ok(!antes.tengo.includes(id), id); assert.equal(pegaAdorno(id, antes), null); }
      assert.ok(adorno === null || adorno !== junto); assert.equal(ayuda, null);
      assert.equal(new Set(r.armario.tengo).size, r.armario.tengo.length);
      sin = adorno || junto ? 0 : sin + 1;
      assert.ok(sin <= 2);
      armario = r.armario;
    }
    assert.deepEqual([...armario.tengo].sort(), [...LIBRES].sort());
    assert.ok(armario.trozos >= 0);
  }
});

test('con el mismo azar sale lo mismo, y no cambia lo que recibe', () => {
  const armario = fijo({ ...ARMARIO, tengo: LIBRES.slice(0, 40), trozos: 14, busca: LIBRES[50] });
  assert.deepEqual(abrirCofre(armario, { clase: GRAN }, createRng('z')), abrirCofre(armario, { clase: GRAN }, createRng('z')));
});

test('lo que dice «¿Qué puede salir?» es lo que sale', () => {
  const casos = [[ARMARIO, { clase: NORMAL }], [ARMARIO, { clase: GRAN }], [{ ...ARMARIO, mundos: [1] }, cofrePorMotivo('mundo:1')], [{ ...ARMARIO, mundos: MUNDOS12 }, cofrePorMotivo('mundo:9')], [{ ...ARMARIO, tengo: LIBRES, mundos: MUNDOS12 }, { clase: GRAN }]];
  for (const [armario, cofre] of casos) {
    const { probabilidad, entre } = quePuedeSalir(armario, cofre), rnd = createRng('frase'), salen = new Set();
    let con = 0;
    for (let i = 0; i < 3000; i++) { const { adorno } = abrirCofre(armario, cofre, rnd).sale; if (adorno) { con++; salen.add(adorno); assert.ok(entre.includes(adorno)); } }
    assert.ok(Math.abs(con / 3000 - probabilidad) < 0.03);
    assert.match(frase(armario, cofre), entre.length === 0 ? /Una ayuda y 4 trozos/ : probabilidad < 1 ? /Uno de cada 10/ : entre.length === 1 ? new RegExp(adornoPorId(entre[0]).nombre) : /seguro/);
    if (probabilidad === 1) assert.equal(salen.size, entre.length);
  }
  assert.match(frase(ARMARIO, { clase: GRAN }, { ...SIN_COFRES, cuenta: 1 }), /dentro de 2 cofres/);
  assert.match(frase(ARMARIO, { clase: GRAN }, { ...SIN_COFRES, cuenta: 2 }), /en el próximo cofre/);
});

test('el Gran cofre de un mundo: el suyo del 1 al 6; épico o legendario desde el 7', () => {
  const rnd = createRng('mundos');
  for (const m of MUNDOS) {
    const cofre = cofrePorMotivo(`mundo:${m.id}`), armario = { ...ARMARIO, mundos: MUNDOS12.slice(0, m.id) };
    assert.equal(cofre.clase, GRAN);
    for (let i = 0; i < 50; i++) { const { adorno } = abrirCofre(armario, cofre, rnd).sale; if (m.id <= 6) assert.equal(adorno, m.adorno); else assert.match(adornoPorId(adorno).rareza, /epic|legendary/); }
    if (m.id <= 6) assert.notEqual(abrirCofre({ ...armario, tengo: [m.adorno] }, cofre, rnd).sale.adorno, m.adorno);
  }
  const comunes = LIBRES.filter((id) => ['epic', 'legendary'].includes(adornoPorId(id).rareza));
  assert.match(adornoPorId(abrirCofre({ ...ARMARIO, tengo: comunes, mundos: MUNDOS12 }, cofrePorMotivo('mundo:12'), rnd).sale.adorno).rareza, /common|rare/, 'si no queda ninguno bueno, sale otro');
});

test('el Fénix oscuro no depende de la suerte: no está en ningún cofre y se gana al completar el mundo 12', () => {
  const todo = { ...ARMARIO, mundos: MUNDOS12 };
  assert.ok(!adornosLibres(todo).some((x) => x.id === 'skin4_darkphoenix'));
  assert.equal(pegaAdorno('skin4_darkphoenix', todo), 'solo-jugando');
  assert.equal(precioDe('skin4_darkphoenix'), null);
});

test('un aspecto de un pájaro que aún no tiene no sale mientras quede algo que ponerse; después, sí', () => {
  const rnd = createRng('aspectos'), deOtro = (id) => { const p = adornoPorId(id).pajaro; return !!p && p !== 'red'; };
  let armario = { ...ARMARIO, pajaros: ['red'] };
  for (let i = 0; i < 300; i++) for (const clase of [NORMAL, GRAN]) { const { sale, armario: queda } = abrirCofre(armario, { clase }, rnd); for (const id of [sale.adorno, queda.busca]) assert.ok(!id || !deOtro(id), id); }
  armario = { ...armario, mundos: MUNDOS12, tengo: LIBRES.filter((id) => !deOtro(id)) };
  assert.ok(deOtro(abrirCofre(armario, { clase: GRAN }, rnd).sale.adorno), 'solo quedan esos: no se da un cofre vacío');
  assert.equal(quePuedeSalir({ ...armario, pajaros: ['red', 'blue'] }, { clase: GRAN }).entre.length, 3, 'primero, los del que tiene');
});

test('trozos: se juntan para el que busca, cambiar no los pierde y los que sobran se guardan', () => {
  const comun = LIBRES.find((id) => adornoPorId(id).rareza === 'common' && !adornoPorId(id).espera), otro = LIBRES.find((id) => id !== comun && adornoPorId(id).rareza === 'common' && !adornoPorId(id).espera), nunca = () => 0.5;
  let a = buscar(ARMARIO, comun).armario;
  for (let i = 1; i <= 3; i++) { const r = abrirCofre(a, { clase: NORMAL }, nunca); assert.equal(r.sale.junto, null); a = r.armario; assert.equal(a.trozos, i * 4); }
  a = buscar(a, otro).armario; assert.equal(a.trozos, 12);
  const r = abrirCofre(a, { clase: NORMAL }, nunca);
  assert.deepEqual([r.sale.junto, r.armario.trozos, r.armario.busca, r.armario.tengo], [otro, 0, null, [otro]]);
  assert.deepEqual(buscar({ ...ARMARIO, trozos: TROZOS.common + 5 }, comun), { armario: { ...ARMARIO, tengo: [comun], trozos: 5, busca: null }, junto: comun });
  assert.equal(buscar(ARMARIO, 'skin4_dragon'), null, 'espera a su mundo');
  assert.deepEqual(darAdorno({ ...ARMARIO, busca: comun, trozos: 9 }, comun), { ...ARMARIO, tengo: [comun], trozos: 9, busca: null });
  assert.notEqual(abrirCofre(ARMARIO, { clase: NORMAL }, nunca).armario.busca, null, 'si no elige, se elige solo');
});

test('los trozos no se gastan en un adorno que se acaba de elegir solo', () => {
  for (let i = 0; i < 200; i++) for (const busca of [null, 'red_sunset']) {
    // en el segundo caso el que busca sale en el propio cofre
    const { sale, armario } = abrirCofre({ ...ARMARIO, trozos: 60, busca, tengo: busca ? [] : ['red_sunset'] }, busca ? { clase: GRAN, seguro: busca } : { clase: GRAN }, createRng(`solo-${i}`));
    assert.deepEqual([sale.junto, armario.trozos], [null, 64]);
    assert.ok(armario.busca && !armario.tengo.includes(armario.busca));
    assert.equal(abrirCofre(armario, { clase: NORMAL }, () => 0.5).sale.junto, armario.busca, 'en el siguiente, sí');
  }
});

test('sin adornos por salir da una ayuda; con todo, no hay cofre vacío', () => {
  const sinSalir = { ...ARMARIO, tengo: LIBRES.filter((id) => !adornoPorId(id).espera), trozos: 6, ayudas: { pista: 20, pajaro: 19, escudo: 20 } };
  const r = abrirCofre(sinSalir, { clase: GRAN }, createRng('a'));
  assert.deepEqual([r.sale, r.armario.trozos, r.armario.ayudas], [{ adorno: null, trozos: 4, junto: null, ayuda: 'pajaro' }, 10, llenas]);
  assert.equal(loTieneTodo(r.armario), false, 'aún esperan los de los mundos');
  const todo = { ...ARMARIO, tengo: LIBRES, mundos: MUNDOS12, ayudas: llenas };
  assert.equal(abrirCofre(todo, { clase: GRAN }, createRng('a')), null);
  assert.equal(jugar(SIN_COFRES, { tipo: 'nivel', gana: true, estrellas: 3, bien: 5 }, {}, todo).parado, 'todo');
});

test('candados: un solo tiro cuenta, y las que faltan se arrastran', () => {
  const uno = { tipo: 'nivel', gana: true, estrellas: 1, bien: 1 };
  let r = jugar(SIN_COFRES, uno);
  assert.deepEqual([r.abiertos, r.estado], [['acabar', 'ganar'], { candados: 2, calculo: 1, cuenta: 0 }]);
  r = jugar(r.estado, uno);
  assert.deepEqual([r.cofre, r.estado], [NORMAL, { candados: 1, calculo: 2, cuenta: 1 }]);
  assert.deepEqual(jugar(SIN_COFRES, { ...uno, gana: false, acabada: false }).estado, SIN_COFRES, 'salirse no cuenta');
  for (const tipo of ['sinfin', 'entrenar']) assert.deepEqual(jugar(SIN_COFRES, { tipo, gana: true, bien: 30 }).abiertos, []);
});

test('repitiendo o perdiendo a propósito, tres cofres al día; lo nuevo sigue dando', () => {
  for (const partida of [{ tipo: 'nivel', gana: false, bien: 6 }, { tipo: 'nivel', gana: true, estrellas: 3, bien: 6 }]) {
    let estado = SIN_COFRES, hoy, cofres = 0, r;
    for (let i = 0; i < 50; i++) { r = jugar(estado, partida, { antes: { superado: true, estrellas: 3 }, hoy }); estado = r.estado; hoy = r.hoy; cofres += Number(r.cofre !== null); }
    assert.deepEqual([cofres, r.parado, hoy.repetir], [3, 'hoy', 60]);
    const nuevo = jugar(estado, { tipo: 'nivel', gana: true, estrellas: 1, bien: 3 }, { hoy });
    assert.ok(nuevo.cofre); assert.equal(nuevo.hoy.cofresRepitiendo, 3);
  }
});

test('cofres por otra cosa: solo los motivos que existen', () => {
  for (const m of ['bienvenida', 'multiverso', 'mundo:12', 'oro:c-tab-6', 'legendario:two_shots', 'guarida:kraken', 'secreto:2-S3', 'llaves:3', 'sello:6', 'torre:50', 'oleada:30']) assert.equal(cofrePorMotivo(m)?.clase, GRAN, m);
  for (const id of ALBUM_CON_COFRE) assert.equal(cofrePorMotivo(`album:${id}`).clase, NORMAL);
  assert.equal(ALBUM_CON_COFRE.length, 11);
  for (const m of ['', undefined, 'mundo', 'mundo:0', 'mundo:13', 'mundo:01', 'mundo:1:2', 'oro:c-tab-5', 'secreto:1-S1', 'llaves:4', 'sello:8', 'torre:5', 'oleada:3', 'album:alb_bosses_1', 'constructor:1', '__proto__:1']) assert.equal(cofrePorMotivo(m), null, String(m));
  for (const d of DESAFIOS.filter((x) => x.adorno)) assert.equal(abrirCofre(ARMARIO, cofrePorMotivo(`oro:${d.id}`), createRng(d.id)).sale.adorno, d.adorno);
});

test('no se confunden con los cofres de la web: otro nombre, y nada de monedas ni gemas', () => {
  assert.ok(!Object.keys(CHESTS).some((id) => id === NORMAL || id === GRAN));
  assert.deepEqual(Object.keys(abrirCofre(ARMARIO, { clase: GRAN }, createRng('n')).sale), ['adorno', 'trozos', 'junto', 'ayuda']);
  assert.deepEqual([dibujoDe({ clase: NORMAL }, 1), dibujoDe({ clase: NORMAL }, 12), dibujoDe({ clase: GRAN }), dibujoDe({ clase: GRAN, mundo: 2 })], ['madera', 'oro', 'epico', 'legendario']);
});
