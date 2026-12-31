// Torres · los datos y las operaciones: ninguna carta sin dibujo ni fuera de las 30, ninguna palabra prohibida, y cuatro respuestas con una sola buena.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { CAMPOS, MAZOS, PAQUETE, TOPES } from '../../shared/torres/contrato.js';
import { crearPreguntas } from '../../shared/torres/pregunta.js';
import { contenido } from '../../tools/torres/contenido.mjs';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url)), { raw, mazos, frases } = contenido();
const cartas = raw.cards.cards, criaturas = raw.tokens.tokens, por = new Map([...cartas, ...criaturas].map((c) => [c.id, c]));
/** Todos los textos de un objeto. */
const textos = (o) => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(textos) : []);
const enDisco = (src) => join(RAIZ, 'public', src), kb = (src) => statSync(enDisco(src)).size / 1024;
const PROHIBIDAS = /royale|clash|\bIA\b|torre del rey|(?<![\p{L}])(?:coronas?|el[ií]xir|gemas?|oro|cofres?|copas?|trofeos?|clan(?:es)?)(?![\p{L}])|muerte súbita|asesino del vacío/iu;
// las flechas (↔) y ▲ de los comentarios no son iconos
const EMOJI = /(?![↔↕▶◀©®™])\p{Extended_Pictographic}/u;

test('30 cartas, las criaturas que sacan, tres campos y cuatro mazos de ocho con 3 operaciones o más', () => {
  assert.equal(cartas.length, 30); assert.equal(por.size, 34);
  assert.deepEqual(raw.arenas.arenas.map((a) => [a.id, a.name]), CAMPOS.map((c) => [c.id, c.name]));
  assert.deepEqual(Object.keys(mazos), MAZOS.map((m) => m.id));
  for (const [id, { cartas: suyas, rival }] of Object.entries(mazos)) {
    for (const l of [suyas, rival]) { assert.equal(new Set(l).size, 8, id); for (const c of l) assert.ok(cartas.some((x) => x.id === c), `${id}: ${c} no está entre las 30`); }
    assert.ok(suyas.filter((c) => por.get(c).mathGate).length >= 3, `${id}: menos de 3 cartas con operación`);
  }
  // de cada carta que se puede llevar se dice qué hace, corto: al elegirla sale en el consejo
  assert.deepEqual(Object.keys(frases).sort(), [...new Set(Object.values(mazos).flatMap((m) => m.cartas))].sort()); for (const [id, f] of Object.entries(frases)) assert.ok(f.length <= 50 && f.endsWith('.'), `${id}: ${f}`);
  // todo lo que una carta saca al campo está
  for (const c of por.values()) for (const [, otra] of JSON.stringify([c.abilities, c.stats]).matchAll(/"(?:unit|into|spawn|summon|token)":"([a-z_]+)"/g)) assert.ok(por.has(otra), `${c.id} saca ${otra}`);
});

test('ninguna carta sin su dibujo, y todos dentro de los topes', () => {
  const vistos = new Set(textos(raw).filter((t) => t.startsWith('/')));
  for (const c of cartas) assert.ok(c.art && c.sprite, `${c.id} sin dibujo`);
  for (const c of criaturas) assert.ok(c.sprite, `${c.id} sin dibujo`);
  for (const src of vistos) { assert.ok(src.startsWith(PAQUETE.dibujos), src); assert.ok(existsSync(enDisco(src)), `no está ${src}`); assert.ok(kb(src) <= TOPES.dibujoKB, `${src}: ${kb(src)} KB`); }
  const hay = readdirSync(enDisco(PAQUETE.dibujos), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  assert.equal(hay.length, vistos.size, 'sobra algún dibujo');
  assert.ok([...vistos].reduce((a, s) => a + kb(s), 0) <= TOPES.dibujosMB * 1024);
  const torres = Object.fromEntries(raw.torres.map((t) => [t.id, Object.values(t.images)])), arquera = raw.tower_troops.troops[0];
  for (const m of Object.values(mazos)) for (const a of raw.arenas.arenas) {
    const suyos = new Set([a.field, ...torres[a.towerSkin], ...torres.tower_aprendices, arquera.artFront, arquera.artBack, ...m.cartas.flatMap((id) => [por.get(id).art, por.get(id).sprite, por.get(id).spriteBack]), ...m.rival.flatMap((id) => [por.get(id).sprite, por.get(id).spriteBack]), ...criaturas.flatMap((t) => [t.sprite, t.spriteBack])].filter(Boolean));
    assert.ok([...suyos].reduce((s, x) => s + kb(x), 0) <= TOPES.dibujosPorBatallaKB);
  }
  const musica = readdirSync(enDisco(PAQUETE.musica));
  assert.deepEqual(musica.sort(), ['batalla_epica.ogg', 'batalla_final.ogg']);
  assert.ok(musica.reduce((a, f) => a + kb(PAQUETE.musica + f), 0) <= TOPES.musicaMB * 1024);
});

test('ninguna palabra prohibida, ningún emoji, ninguna dirección de fuera y nada de otro juego', () => {
  for (const t of textos({ raw, mazos, frases })) assert.ok(!PROHIBIDAS.test(t) && !EMOJI.test(t) && !/https?:|@/.test(t), t);
  const claves = JSON.stringify(raw);
  for (const k of ['artPrompt', 'emoji', 'upgradeGold', 'chestPool', 'Trophies', 'unlock', 'boss']) assert.ok(!claves.includes(k), `sobra ${k}`);
  for (const f of readdirSync(join(RAIZ, 'shared/torres/src'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile())) {
    const codigo = readFileSync(join(f.parentPath, f.name), 'utf8');
    assert.ok(!EMOJI.test(codigo), `${f.name} lleva un emoji`);
    assert.ok(!/https?:|royale|clash|assets\//i.test(codigo), f.name);
    // Lo que puede salir en pantalla: los textos entre comillas que empiezan por mayúscula, ¡ o ¿, o llevan espacios.
    for (const [, t] of codigo.replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '').matchAll(/'((?:[¡¿A-ZÁÉÍÓÚ]|[a-záéíóúñ]+ )[^'\\\n]*)'/g)) assert.ok(!PROHIBIDAS.test(t), `${f.name}: ${t}`);
  }
});

test('operaciones: 1.000 de cada curso, con cuatro respuestas distintas y creíbles, una sola buena, y sin decir cuál', async () => {
  const cuenta = (t) => {
    const m = /^(\d+) (.) (\d+)$/.exec(t);
    if (m) { const [a, b] = [Number(m[1]), Number(m[3])]; return { '+': a + b, '−': a - b, '×': a * b, ':': a / b }[m[2]]; }
    const d = /^(El doble|La mitad) de (\d+)$/.exec(t);
    return d ? (d[1] === 'El doble' ? d[2] * 2 : d[2] / 2) : null;
  };
  for (let curso = 1; curso <= 6; curso++) {
    const p = crearPreguntas({ curso, semilla: curso * 97 }), sitio = [0, 0, 0, 0], puesto = [0, 0, 0, 0], ids = new Set();
    for (let i = 0; i < 1000; i++) {
      const q = await p.pedir({ motivo: 'carta', carta: 'petardito' });
      assert.deepEqual(Object.keys(q).sort(), ['id', 'opciones', 'segundos', 'texto']);
      assert.equal(new Set(q.opciones).size, 4, q.texto); assert.ok(q.opciones.every((n) => Number.isInteger(n) && n >= 0), `${q.texto} ${q.opciones}`);
      assert.ok(q.segundos >= 20); ids.add(q.id);
      const mia = cuenta(q.texto), r = await p.contestar(q.id, mia ?? q.opciones[0]);
      assert.ok(q.opciones.includes(r.resultado), q.texto); if (mia != null) assert.ok(r.bien && r.resultado === mia && r.truco === null, q.texto);
      assert.ok(q.opciones.every((n) => Math.abs(n - r.resultado) <= Math.max(30, r.resultado)), `${q.texto}: ${q.opciones}`);
      sitio[q.opciones.indexOf(r.resultado)]++; puesto[q.opciones.filter((n) => n < r.resultado).length]++;
    }
    assert.equal(ids.size, 1000);
    for (const n of [...sitio, ...puesto]) assert.ok(n > 170 && n < 340, `curso ${curso}: por el sitio se adivina, ${sitio} / ${puesto}`);
  }
});

test('operaciones: la misma semilla da las mismas, contestar dos veces no cambia nada, y sin tiempo cuenta como fallo', async () => {
  const a = crearPreguntas({ curso: 3, semilla: 7 }), b = crearPreguntas({ curso: 3, semilla: 7 });
  for (let i = 0; i < 20; i++) {
    const [x, y] = [await a.pedir({}), await b.pedir({})]; assert.deepEqual(x, y);
    const mal = await a.contestar(x.id, null); await b.contestar(y.id, null);
    assert.equal(mal.bien, false); assert.ok(mal.truco);
    assert.deepEqual(await a.contestar(x.id, mal.resultado), mal, 'ya estaba contestada');
  }
  await assert.rejects(a.contestar('otra', 3));
});

test('operaciones: son las de su curso; en 1.º no hay tablas y en 3.º sí', async () => {
  const de = async (curso) => { const p = crearPreguntas({ curso, semilla: 3 }); let t = ''; for (let i = 0; i < 60; i++) t += (await p.pedir({})).texto + '\n'; return t; };
  assert.doesNotMatch(await de(1), /[×:]/); assert.match(await de(3), /×/); assert.match(await de(3), / : /);
});
