#!/usr/bin/env node
// Junta Multiplica Birds en tres archivos ya comprimidos: public/birds/{phaser.js, birds.js, birds.css} y sus .br (docs/BIRDS.md §2 y §5).
//
//   npm run birds:juntar                      los hace, y al lado hecho.json con las huellas de todo lo que ha entrado y salido
//   npm run birds:juntar -- --comprobar       no escribe: sale con error si lo que hay no es lo que saldría
//
// Necesita esbuild, que solo es de desarrollo (npm install). Si está en otro sitio: ESBUILD=/ruta/al/binario.
// Sale igual en todas partes: sin fechas, sin rutas de quien lo hace y con el brotli de Node.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { CONTRATO, FIJO, TOPES } from '../../shared/birds/contrato.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), SALIDA = join(RAIZ, 'public/birds'), COMPROBAR = process.argv.includes('--comprobar');
const fin = (texto) => { console.error(texto); process.exit(1); };
const local = join(RAIZ, 'node_modules/.bin/esbuild'), ESBUILD = process.env.ESBUILD || (existsSync(local) ? local : null);
if (!ESBUILD) fin('Falta esbuild. Se instala con «npm install», o se dice dónde está con ESBUILD=/ruta/al/binario.');
const PEDIDA = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')).devDependencies.esbuild, TIENE = spawnSync(ESBUILD, ['--version'], { encoding: 'utf8' }).stdout?.trim();
if (TIENE !== PEDIDA) fin(`Hace falta esbuild ${PEDIDA} y este es ${TIENE || 'ninguno'}: con otro no sale igual.`);

const APARTE = mkdtempSync(join(tmpdir(), 'birds-')); process.on('exit', () => rmSync(APARTE, { recursive: true, force: true }));
const fuentes = new Set(), huella = (b) => createHash('sha256').update(b).digest('hex');
function junta(entrada, mas) {
  const r = spawnSync(ESBUILD, [entrada, '--bundle', '--minify', '--charset=utf8', '--legal-comments=none', '--target=es2022,safari16', '--log-level=warning', `--metafile=${join(APARTE, 'lista.json')}`, `--outfile=${join(APARTE, 'salida')}`, ...mas], { cwd: RAIZ, stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) fin('esbuild no ha podido juntarlo.');
  for (const f of Object.keys(JSON.parse(readFileSync(join(APARTE, 'lista.json'), 'utf8')).inputs)) fuentes.add(relative(RAIZ, resolve(RAIZ, f)));
  return readFileSync(join(APARTE, 'salida'));
}
const archivos = {
  // Phaser va aparte y sin tocar: es la mitad del peso y no cambia aunque cambie el juego
  'phaser.js': readFileSync(join(RAIZ, 'public/birds/phaser.js')),
  // --keep-names: el juego busca sus sistemas por el nombre de la clase (systems/SystemManager.js); encogidos, no los encontraría
  'birds.js': junta('birds/casa/entrada.js', ['--format=iife', '--keep-names']),
  'birds.css': junta('birds/casa/birds.css', ['--external:/fonts/*', '--external:/birds/*']),
};
fuentes.add('public/birds/phaser.js');
for (const n of Object.keys(archivos)) archivos[`${n}.br`] = brotliCompressSync(archivos[n], { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: archivos[n].length } });
if (/\beval\(/.test(archivos['birds.js'].toString())) fin('El programa lleva eval: la CSP no lo deja.');

const fijas = readdirSync(join(RAIZ, 'public', FIJO), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
const huellas = (l) => Object.fromEntries(l.sort(([a], [b]) => (a < b ? -1 : 1)));
archivos['hecho.json'] = Buffer.from(`${JSON.stringify({
  contrato: CONTRATO,
  fuentes: huellas([...fuentes].map((f) => [f, huella(readFileSync(join(RAIZ, f)))])),
  salidas: huellas([...Object.entries(archivos).map(([n, b]) => [n, huella(b)]), ...fijas.map((f) => [relative(SALIDA, f), huella(readFileSync(f))])]),
}, null, 1)}\n`);

const kb = (n) => `${(archivos[n].length / 1024).toFixed(1)} KB`;
const mal = [['phaser.js.br', TOPES.motorBrKB], ['birds.js.br', TOPES.programaBrKB], ['birds.css.br', TOPES.estilosBrKB]].filter(([n, tope]) => archivos[n].length > tope * 1024);
if (mal.length) fin(`Pasa del tope: ${mal.map(([n, tope]) => `${n} ${kb(n)} (tope ${tope} KB)`).join(', ')}`);
const distintos = Object.keys(archivos).filter((n) => !existsSync(join(SALIDA, n)) || !readFileSync(join(SALIDA, n)).equals(archivos[n]));
if (COMPROBAR) { if (distintos.length) fin(`No corresponde: ${distintos.join(', ')}. Falta «npm run birds:juntar».`); }
else { mkdirSync(SALIDA, { recursive: true }); for (const n of distintos) writeFileSync(join(SALIDA, n), archivos[n]); }
console.log(`birds: ${COMPROBAR ? 'corresponde' : `${distintos.length} archivos escritos`} · ${fuentes.size} fuentes · Phaser ${kb('phaser.js.br')} (${kb('phaser.js')} sin comprimir), programa ${kb('birds.js.br')} (${kb('birds.js')}), estilos ${kb('birds.css.br')}`);
