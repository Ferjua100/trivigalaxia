// El paquete juntado de Multiplica Birds (docs/BIRDS.md §2 y §5): corresponde a sus fuentes, pesa lo que tiene que pesar y no necesita nada que la CSP no deje.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { CONTRATO, FIJO, TOPES } from '../../shared/birds/contrato.js';
import { cacheControlFor } from '../../server/index.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), DIR = join(ROOT, 'public/birds'), huella = (b) => createHash('sha256').update(b).digest('hex');
const hecho = JSON.parse(readFileSync(join(DIR, 'hecho.json'), 'utf8'));

test('corresponde a sus fuentes: si falla, «npm run birds:juntar»', () => {
  assert.equal(hecho.contrato, CONTRATO);
  for (const [f, h] of Object.entries(hecho.fuentes)) assert.equal(huella(readFileSync(join(ROOT, f))), h, f);
  for (const f of ['birds/casa/entrada.js', 'birds/casa/puente.js', 'birds/casa/arte.js', 'birds/casa/partes.js', 'birds/casa/pantalla.js', 'birds/casa/trazos.js', 'birds/casa/cuenta.js', 'birds/casa/juego/Progression.js', 'birds/casa/punteria.js', 'birds/arte.json', 'birds/src/main.js', 'birds/style.css', 'shared/birds/contrato.js']) assert.ok(hecho.fuentes[f], `${f} no ha entrado`);
  for (const [f, h] of Object.entries(hecho.salidas)) assert.equal(huella(readFileSync(join(DIR, f))), h, f);
  const hay = readdirSync(DIR, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(DIR.length + 1)).filter((f) => f !== 'hecho.json');
  assert.deepEqual(hay.sort(), Object.keys(hecho.salidas).sort(), 'ni falta ni sobra ninguno');
});

test('peso y copias comprimidas', () => {
  for (const [f, tope] of [['phaser.js', TOPES.motorBrKB], ['birds.js', TOPES.programaBrKB], ['birds.css', TOPES.estilosBrKB]]) {
    assert.ok(brotliDecompressSync(readFileSync(join(DIR, `${f}.br`))).equals(readFileSync(join(DIR, f))), f);
    assert.ok(statSync(join(DIR, `${f}.br`)).size <= tope * 1024, f);
  }
});

test('las clases conservan su nombre: el juego busca así sus sistemas', () => {
  const js = readFileSync(join(DIR, 'birds.js'), 'utf8');
  for (const n of ['MechanicsSystem', 'EventsSystem', 'PickupsSystem', 'ScenerySystem', 'ExplorationSystem', 'MechanismsSystem']) assert.match(js, new RegExp(`\\w+\\(\\w+,"${n}"\\)|static\\{\\w+\\(this,"${n}"\\)\\}`), n);
  assert.doesNotMatch(js, /\beval\(/);
});

test('ni la tienda de antes ni los ganchos de prueba: window.__MB solo sale si la página lo pide', () => {
  const js = readFileSync(join(DIR, 'birds.js'), 'utf8');
  for (const n of ['ShopScene', 'ProfileScene', 'StatsScene', 'AchievementsScene', 'DailyMissions', 'ShopOffers']) assert.doesNotMatch(js, new RegExp(`\\b${n}\\b`), n);
  // ni sumar dinero a mano, ni sus gemas: las monedas son de la cuenta. Las «gemas de colección» son otra cosa, piedras que se encuentran en los niveles
  assert.doesNotMatch(js, /player\.(coins|gems|xp)\s*(\+=|-=|\+\+|--)/, 'player.coins +=');
  const gemas = [...js.matchAll(/.{0,60}\bgemas\b.{0,20}/gi)].map(([x]) => x).filter((x) => !/gemas de (colección|cada color)|juego de gemas|candado y gemas|"Cofre de (madera|oro)"|además de monedas/i.test(x));
  assert.deepEqual(gemas, [], 'solo quedan en los niveles y en dos fichas de cofres que ya no se enseñan');
  const pone = [...js.matchAll(/.{0,30}window\.__MB\s*=[^=].{0,10}/g)].map(([x]) => x);
  assert.equal(pone.length, 1, pone.join()); assert.match(pone[0], /pruebas&&\(window\.__MB=/);
  const vista = readFileSync(join(ROOT, 'public/js/views/birds.js'), 'utf8');
  assert.match(vista, /pruebas: !!window\.__birdsPruebas && \['localhost', '127\.0\.0\.1'\]\.includes\(location\.hostname\)/);
});

test('las letras son de aquí, y lo que no cambia se queda en el navegador un mes', () => {
  const css = readFileSync(join(DIR, 'birds.css'), 'utf8');
  for (const [, url] of css.matchAll(/url\(["']?([^"')]+)/g)) assert.ok(url.startsWith('/') && existsSync(join(ROOT, 'public', url)), url);
  assert.match(css, /Baloo 2/); assert.match(css, /Fredoka/);
  const cache = (f) => cacheControlFor(join(ROOT, 'public', f), true);
  assert.equal(cache(`${FIJO}arte/bird_red.webp`), 'public, max-age=2592000');
  assert.equal(cache('birds/birds.js'), cache('js/app.js'), 'el programa se vuelve a preguntar siempre');
  assert.match(readFileSync(join(ROOT, 'public/sw.js'), 'utf8'), /\|birds\|royale\)\\\//, 'el service worker no guarda nada de /birds');
});

test('cada pantalla pide lo suyo: el jefe que no se llama como su dibujo, el jefe tocado detrás, y del mapa solo los fondos que se ven', async () => {
  const { necesita } = await import('../../birds/casa/partes.js'), claves = Object.keys(JSON.parse(readFileSync(new URL('../../birds/arte.json', import.meta.url))));
  const nivel = (worldId, levelIndex) => necesita('Game', { sys: { settings: {} }, worldId, levelIndex }, claves), fondos = (l) => l.filter((c) => c.startsWith('bg_world')).map((c) => +c.slice(8)).sort();
  const rey = nivel(4, 9); assert.ok(rey.antes.includes('boss_armoredking')); assert.ok(rey.luego.includes('boss_armoredking_hurt'));
  const astrion = nivel(12, 14); assert.ok(astrion.antes.includes('boss_astrion')); for (const c of ['boss_astrion_hurt', 'boss_astrion2', 'boss_astrion2_hurt']) assert.ok(astrion.luego.includes(c), c);
  assert.ok(nivel(10, 1).antes.includes('obj_firevent'), 'lo que nombra una mecánica dentro de otra palabra');
  const mapa = (focusWorld, niveles) => { const r = necesita('WorldMap', { focusWorld }, claves, niveles); assert.deepEqual(fondos([...r.antes, ...r.luego]), [1, 2, 3, 4, 5, 6, 7, 8]); return fondos(r.antes); };
  assert.deepEqual(mapa(null, {}), [1, 2]); assert.deepEqual(mapa(5, {}), [4, 5, 6]);
  assert.deepEqual(mapa(null, { '1-10': { done: true }, '2-10': { done: true } }), [2, 3, 4], 'con el jefe final vencido, el mundo siguiente');
});
