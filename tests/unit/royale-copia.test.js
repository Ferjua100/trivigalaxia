// Operation Royale es el juego de origen con lo apuntado en tools/royale/parches.mjs y nada más (docs/ROYALE.md §2): quitados los parches, cada archivo es byte a byte el original.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIJO, PARTIDA, SECCIONES, TOPES, problema, problemaDeClase } from '../../shared/royale/contrato.js';
import { PARCHES, QUITADOS, SUSTITUIDOS, puerta, quitar } from '../../tools/royale/parches.mjs';
import { completa, partida } from '../royale-kit.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), leer = (f) => readFileSync(join(ROOT, f)), huella = (b) => createHash('sha256').update(b).digest('hex');
const lista = (d) => readdirSync(join(ROOT, d), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(ROOT, join(e.parentPath, e.name)));
const huellas = JSON.parse(leer('royale/huellas.json')), sinNotas = (t) => t.replace(/^\s*(\/\/|\/?\*).*$/gm, '');

test('cada archivo del juego, quitados los parches, es el original; y no hay ninguno de más', () => {
  assert.equal(huella(leer('server/royale/reglas.json')), huellas['server/royale/reglas.json'], 'las reglas de su servidor');
  delete huellas['server/royale/reglas.json'];
  assert.deepEqual([...lista('royale/src'), ...lista('royale/css'), ...lista('royale/content')].sort(), Object.keys(huellas).sort());
  for (const f of Object.keys(huellas)) {
    const propio = f.replace('royale/src/', ''), parche = f.startsWith('royale/src/') && PARCHES.includes(propio);
    if (f.startsWith('royale/src/') && Object.hasOwn(SUSTITUIDOS, propio)) { assert.equal(leer(f).toString(), puerta(propio), f); assert.ok(existsSync(join(ROOT, 'royale/casa/juego', propio.split('/').at(-1))), propio); continue; }
    assert.equal(huella(parche ? Buffer.from(quitar(propio, leer(f).toString())) : leer(f)), huellas[f], f);
  }
});

test('lo intocable no lleva ni una línea cambiada: las batallas, las cuentas, las cartas, los trofeos, las arenas, las misiones y los logros', () => {
  // Lo que se cambia de ahí es solo por las monedas (docs/ROYALE.md §6): quién paga, y cuánto lo dice el contenido ya convertido.
  // onlineStats y clanWarSystem: lo de las batallas en línea lo apunta el servidor (docs/ROYALE-EN-LINEA.md §10).
  const INTOCABLE = /^battle\/(?!battleResults)|^math\/(?!mathEngine)|^economy\/(?!(shop|chests|wallet|rewards)\.js)|^progression\/(?!(daily|eventChallenge|onlineStats|clanWarSystem|touchdown|competitive|tutorial|eventsSystem))/;
  assert.deepEqual([...PARCHES, ...Object.keys(SUSTITUIDOS), ...Object.keys(QUITADOS)].filter((f) => INTOCABLE.test(f)), []);
});

test('lo que hace ahora la web no lo pide nadie', () => {
  for (const f of [...lista('royale/src'), ...lista('royale/casa')].filter((x) => x.endsWith('.js'))) {
    assert.ok(!Object.hasOwn(QUITADOS, f.replace('royale/src/', '')), f);
    for (const [, de] of sinNotas(leer(f).toString()).matchAll(/(?:from|import) '(\.[^']+)'/g)) assert.ok(existsSync(join(ROOT, dirname(f), de)), `${f} pide ${de}`);
  }
});

test('contra el original, si está a mano (ROYALE_ORIGEN)', { skip: !process.env.ROYALE_ORIGEN && 'sin ROYALE_ORIGEN' }, () => {
  const r = spawnSync(process.execPath, ['tools/royale/traer.mjs', '--comprobar'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('no viene nada que no deba estar en un sitio público', () => {
  const todo = [...lista('royale'), ...lista('public/royale')];
  assert.deepEqual(todo.filter((f) => /server|\.(md|html|zip|psd|env|pem)$/i.test(f)), []);
  for (const f of todo.filter((f) => /\.(js|json|css)$/.test(f))) {
    const t = leer(f).toString();
    assert.deepEqual([...t.matchAll(/[\w.+-]+@[\w-]+\.(com|es|org|net)\b/gi)].map(([x]) => x), [], `${f}: un correo`);
    assert.doesNotMatch(t, /\b(sk-[\w-]{20,}|AIza[\w-]{20,}|BEGIN [A-Z ]*PRIVATE KEY)/, `${f}: una clave`);
    assert.doesNotMatch(t, /(^|["'`\s(])\/(home|Users|tmp)\/\w/, `${f}: una carpeta de alguien`);
  }
  const js = leer('public/royale/royale.js').toString();
  assert.doesNotMatch(js, /teacherPin:\s*"?\d/, 'ningún PIN de fábrica');
  assert.doesNotMatch(js, /console\.firebase|googleapis|gstatic/, 'ni el servidor de antes');
});

test('nada se pide fuera, ni hay código dentro del texto de una página (la CSP no lo deja)', () => {
  for (const f of [...lista('royale/src'), ...lista('royale/casa')].filter((x) => x.endsWith('.js') && !['royale/src/net/transport.js', 'royale/casa/juego/firebase.js'].includes(x))) {      // la conexión del juego en línea: a este mismo servidor, si está abierto
    const t = sinNotas(leer(f).toString());
    assert.doesNotMatch(t, /sessionStorage|XMLHttpRequest|new WebSocket|sendBeacon|fetch\(['"`]https?:|window\.localStorage/, f);
    assert.doesNotMatch(t, /<[^>]*\son(error|load|click|input|change)\s*=/, `${f}: código en el texto`);
  }
});

test('están todos los dibujos que nombra el juego, cada uno con su huella, y no pesan más de lo dicho', () => {
  const estan = new Set(lista(`public${FIJO}assets`).map((f) => f.replace(`public${FIJO}`, ''))), apuntados = JSON.parse(leer('royale/dibujos.json'));
  assert.deepEqual([...estan].map((f) => f.replace('assets/', '')).sort(), Object.keys(apuntados).sort());
  const nombrados = new Set();
  for (const f of [...lista('royale/src'), ...lista('royale/content').filter((f) => !f.includes('example_season')), ...lista('royale/css')]) for (const [x] of sinNotas(leer(f).toString()).matchAll(/assets\/[\w/.-]+\.(webp|ogg|png|svg|mp3)/g)) nombrados.add(x);
  assert.ok(nombrados.size > 1000, `${nombrados.size}`);
  assert.deepEqual([...nombrados].filter((x) => !estan.has(x)), []);
  assert.ok([...estan].reduce((n, f) => n + statSync(join(ROOT, `public${FIJO}`, f)).size, 0) < TOPES.fijoMB * 1024 * 1024);
});

test('la partida: la versión es la del juego, la más llena cabe con holgura y lo que no lo es se rechaza', () => {
  const [, archivo] = /export const CURRENT_SCHEMA = (\d+)/.exec(lista('royale/src/persistence').map((f) => leer(f).toString()).join('\n')); assert.equal(Number(archivo), PARTIDA.version);
  assert.equal(problema(partida()), null); assert.equal(problema(completa()), null);
  const llena = JSON.stringify(completa()).length; assert.ok(llena > 100_000 && llena < PARTIDA.maxBytes / 2, `${llena}`);
  assert.equal(problema({ ...partida(), deOtraVersion: { a: [1, 'dos', null, true] } }), null, 'lo que no conoce se guarda igual');
  const hondo = (n) => (n ? { a: hondo(n - 1) } : 1);
  for (const [que, mala] of Object.entries({
    nada: null, lista: [], texto: 'x', sinVersion: { ...partida(), schemaVersion: undefined }, futura: { ...partida(), schemaVersion: PARTIDA.version + 1 }, sinCartas: { ...partida(), cards: [] },
    hondo: { ...partida(), x: hondo(PARTIDA.profundidad + 1) }, textoLargo: { ...partida(), x: 'x'.repeat(PARTIDA.texto + 1) }, muchas: { ...partida(), x: Array(PARTIDA.nodos + 1).fill(0) }, proto: { ...partida(), x: JSON.parse('{"__proto__":{"a":1}}') },
  })) assert.equal(typeof problema(mala), 'string', que);
});

test('lo que un profe pone para su clase', () => {
  assert.equal(problemaDeClase({ settings: { chestTimers: 'fast' }, math: { difficulty: 'hard' } }), null);
  for (const mala of [null, [], { settings: {} }, { settings: {}, math: {}, wallet: { gold: 9 } }, { settings: {}, math: { x: 'x'.repeat(201) } }, { settings: {}, math: { x: Array(4001).fill(1) } }]) assert.equal(typeof problemaDeClase(mala), 'string');
});

test('el nombre de antes no se ve en ningún sitio: ni en la web, ni en el juego juntado, ni en lo que contesta el servidor', () => {
  const ROOT = fileURLToPath(new URL('../../', import.meta.url)), quedan = [];
  for (const d of ['public', 'shared', 'server', 'docs']) for (const f of readdirSync(join(ROOT, d), { recursive: true })) {
    if (!/\.(js|mjs|json|css|html|md|svg|webmanifest|txt)$/.test(f)) continue;
    const texto = readFileSync(join(ROOT, d, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    if (/multiplication\W{0,12}royale|torres de la galaxia/i.test(texto.replace(/<[^>]+>/g, ' ').replaceAll('multiplication-royale', '')) && `${d}/${f}` !== 'docs/ROYALE.md') quedan.push(`${d}/${f}`);
  }
  assert.deepEqual(quedan, []);
});
