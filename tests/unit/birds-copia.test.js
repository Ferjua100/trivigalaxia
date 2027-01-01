// Multiplica Birds es el juego de origen con lo apuntado en tools/birds/parches.mjs y nada más (docs/BIRDS.md §2): quitados los parches, cada archivo es byte a byte el original.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIJO, PARTIDA, SECCIONES, TOPES, problema } from '../../shared/birds/contrato.js';
import { PARCHES, QUITADOS, SUSTITUIDOS, puerta, quitar } from '../../tools/birds/parches.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), leer = (f) => readFileSync(join(ROOT, f)), huella = (b) => createHash('sha256').update(b).digest('hex');
const lista = (d) => readdirSync(join(ROOT, d), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(ROOT, join(e.parentPath, e.name)));
const huellas = JSON.parse(leer('birds/huellas.json'));

test('cada archivo del juego, quitados los parches, es el original; y no hay ninguno de más', () => {
  const src = lista('birds/src'), arte = lista(`public${FIJO}arte`);
  assert.deepEqual([...src, ...arte, 'birds/manifest.json', 'birds/style.css', 'public/birds/phaser.js'].sort(), Object.keys(huellas).sort());
  for (const f of Object.keys(huellas)) {
    const propio = f.replace('birds/src/', ''), parche = f.startsWith('birds/src/') && PARCHES.includes(propio);
    if (f.startsWith('birds/src/') && Object.hasOwn(SUSTITUIDOS, propio)) { assert.equal(leer(f).toString(), puerta(propio), f); assert.ok(existsSync(join(ROOT, 'birds/casa/juego', propio.split('/').at(-1))), propio); continue; }
    assert.equal(huella(parche ? Buffer.from(quitar(propio, leer(f).toString())) : leer(f)), huellas[f], f);
  }
});

test('lo intocable no lleva ni una línea cambiada: pájaros, enemigos, mundos, niveles, física, cuentas y dibujos', () => {
  const INTOCABLE = /^(entities|physics|art|questions|config\/(?!constants))\/|^data\/(levels|enemies|birds|worlds|map|scenery|variants|events|encounters|endgameBosses|challenges)\b/;
  assert.deepEqual([...PARCHES, ...Object.keys(SUSTITUIDOS), ...Object.keys(QUITADOS)].filter((f) => INTOCABLE.test(f)), []);
});

test('lo que hace ahora la web no está ni lo nombra nadie, y el juego no suma monedas ni niveles por su cuenta', () => {
  const fuera = new Set(Object.keys(QUITADOS));
  for (const f of [...lista('birds/src'), ...lista('birds/casa')].filter((x) => x.endsWith('.js'))) {
    assert.ok(!fuera.has(f.replace('birds/src/', '')), f);
    const t = leer(f).toString().replace(/^\s*(\/\/|\*).*$/gm, '');
    for (const [, de] of t.matchAll(/from '(\.[^']+)'/g)) assert.ok(!fuera.has(relative('birds/src', join(dirname(f), de))), `${f} pide ${de}`);
    assert.doesNotMatch(t, /player\.(coins|gems|xp|level)\s*(\+=|-=|\+\+|=[^=])/, `${f}: dinero o nivel`);
    assert.doesNotMatch(t, /Transitions\.go\([^)]*'(Shop|Profile|Stats|Achievements)'|scene\.start\('(Shop|Profile|Stats|Achievements)'/, `${f}: una pantalla que ya no está`);
  }
});

test('contra el original, si está a mano (BIRDS_ORIGEN)', { skip: !process.env.BIRDS_ORIGEN && 'sin BIRDS_ORIGEN' }, () => {
  const r = spawnSync(process.execPath, ['tools/birds/traer.mjs', '--comprobar'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('no viene nada que no se use al jugar ni que no deba estar en un sitio público', () => {
  const todo = lista('birds').concat(lista('public/birds'));
  assert.deepEqual(todo.filter((f) => /studio|art-source|server|integrations|\.(md|html|zip|psd|env)$/i.test(f)), []);
  for (const f of todo.filter((f) => /\.(js|json|css)$/.test(f) && !f.endsWith('phaser.js'))) {
    const t = leer(f).toString();
    assert.doesNotMatch(t, /[\w.+-]+@[\w-]+\.(com|es|org|net)\b/i, `${f}: un correo`);
    assert.doesNotMatch(t, /\b(sk-[\w-]{20,}|api[_-]?key\s*[:=]\s*['"]\w{8,}|BEGIN [A-Z ]*PRIVATE KEY)/i, `${f}: una clave`);
    assert.doesNotMatch(t, /\/(home|Users|tmp)\/\w/, `${f}: una carpeta de alguien`);
    if (!f.startsWith('birds/src')) assert.doesNotMatch(t, /fonts\.(googleapis|gstatic)/, `${f}: letras de fuera`);
  }
});

test('nada se pide fuera, ni se toca el almacén del navegador', () => {
  for (const f of lista('birds/src')) assert.doesNotMatch(leer(f).toString().replace(/^\s*(\/\/|\*).*$/gm, ''), /window\.localStorage|sessionStorage|XMLHttpRequest|new WebSocket|sendBeacon|fetch\(['"`]https?:/, f);
});

test('las tablas de casa salen de lo copiado: tamaños, lo que el juego ya cargaba bajo demanda y su versión de guardado', () => {
  const arte = JSON.parse(leer('birds/arte.json')), manifest = JSON.parse(leer('birds/manifest.json'));
  assert.deepEqual(Object.keys(arte), Object.keys(manifest));
  for (const [clave, [archivo, w, h]] of Object.entries(arte)) assert.ok(manifest[clave].endsWith(`/${archivo}`) && w > 0 && h > 0, clave);
  const cargador = leer('birds/src/core/AssetLoader.js').toString(), casa = leer('birds/casa/arte.js').toString();
  const re = (texto, nombre) => { const [, cuerpo] = new RegExp(`${nombre} = /(.+)/;`).exec(texto); return new RegExp(cuerpo); };
  const [a, b, mia] = [re(cargador, 'LAZY_RE'), re(cargador, 'LAZY_SPRITE_RE'), re(casa, 'DEL_JUEGO')];
  for (const clave of Object.keys(arte)) assert.equal(mia.test(clave), a.test(clave) || b.test(clave), clave);
  const guardado = leer('birds/src/core/SaveManager.js').toString();
  assert.equal(Number(/SAVE_VERSION = (\d+)/.exec(guardado)[1]), PARTIDA.version);
  const peso = lista(`public${FIJO}arte`).reduce((n, f) => n + statSync(join(ROOT, f)).size, 0);
  assert.ok(peso < TOPES.arteMB * 1024 * 1024);
});

test('la partida: se admite la de verdad y se rechaza lo que no lo es', () => {
  const buena = () => ({ version: PARTIDA.version, ...Object.fromEntries(Object.keys(SECCIONES).map((s) => [s, {}])) });
  assert.equal(problema(buena()), null);
  assert.equal(problema({ ...buena(), deOtraVersion: { a: [1, 'dos', null, true] } }), null, 'lo que no conoce se guarda igual');
  const hondo = (n) => (n ? { a: hondo(n - 1) } : 1);
  for (const [que, mala] of Object.entries({
    nada: null, lista: [], texto: 'x', sinVersion: { ...buena(), version: undefined }, futura: { ...buena(), version: PARTIDA.version + 1 }, sinPajaros: { ...buena(), birds: [] },
    hondo: { ...buena(), x: hondo(PARTIDA.profundidad + 1) }, textoLargo: { ...buena(), x: 'x'.repeat(PARTIDA.texto + 1) }, claveLarga: { ...buena(), ['x'.repeat(PARTIDA.clave + 1)]: 1 },
    muchas: { ...buena(), x: Array(PARTIDA.nodos + 1).fill(0) }, proto: { ...buena(), x: JSON.parse('{"__proto__":{"a":1}}') }, infinito: { ...buena(), x: Infinity },
  })) assert.equal(typeof problema(mala), 'string', que);
});
