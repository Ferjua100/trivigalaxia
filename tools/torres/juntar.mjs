#!/usr/bin/env node
// Junta el juego de torres en tres archivos ya comprimidos: public/torres/{torres.js, torres.css, contenido.json} y sus .br (docs/TORRES.md §2 y §6).
//
//   npm run torres:juntar                      los hace, y al lado hecho.json con las huellas de todo lo que ha entrado y salido
//   npm run torres:juntar -- --comprobar       no escribe: sale con error si lo que hay no es lo que saldría
//   … --motor=<carpeta>                        otro motor en lugar de shared/torres/src (el src/ del juego de origen tiene el mismo árbol)
//   … --entrada=<archivo> --estilos=<archivo> --salida=<carpeta>     para pruebas
//
// Necesita esbuild, que solo es de desarrollo (npm install). Si está en otro sitio: ESBUILD=/ruta/al/binario.
// Sale igual en todas partes: sin fechas, sin rutas de quien lo hace y con el brotli de Node.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { CONTRATO, TOPES } from '../../shared/torres/contrato.js';
import { PIEZAS, contenido } from './contenido.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const opcion = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? resolve(a.slice(n.length + 3)) : join(RAIZ, d); };
const MOTOR = opcion('motor', 'shared/torres/src'), ENTRADA = opcion('entrada', 'torres/pantalla/entrada.js'), ESTILOS = opcion('estilos', 'torres/pantalla/torres.css'), SALIDA = opcion('salida', 'public/torres');
const COMPROBAR = process.argv.includes('--comprobar');
const fin = (texto) => { console.error(texto); process.exit(1); };
for (const f of [ENTRADA, ESTILOS, MOTOR]) if (!existsSync(f)) fin(`No está ${f}`);

const local = join(RAIZ, 'node_modules/.bin/esbuild'), ESBUILD = process.env.ESBUILD || (existsSync(local) ? local : null);
if (!ESBUILD) fin('Falta esbuild. Se instala con «npm install», o se dice dónde está con ESBUILD=/ruta/al/binario.');
const PEDIDA = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')).devDependencies.esbuild, TIENE = spawnSync(ESBUILD, ['--version'], { encoding: 'utf8' }).stdout?.trim();
if (TIENE !== PEDIDA) fin(`Hace falta esbuild ${PEDIDA} y este es ${TIENE || 'ninguno'}: con otro no sale igual.`);

const APARTE = mkdtempSync(join(tmpdir(), 'torres-')); process.on('exit', () => rmSync(APARTE, { recursive: true, force: true }));
const fuentes = new Set(), huella = (b) => createHash('sha256').update(b).digest('hex');
/** Un archivo juntado y encogido. Apunta en `fuentes` lo que ha entrado, por el informe del propio esbuild. */
function junta(entrada, mas) {
  const r = spawnSync(ESBUILD, [entrada, '--bundle', '--minify', '--charset=utf8', '--legal-comments=none', '--target=es2022,safari16', '--log-level=warning', `--metafile=${join(APARTE, 'lista.json')}`, `--outfile=${join(APARTE, 'salida')}`, ...mas], { cwd: RAIZ, stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) fin('esbuild no ha podido juntarlo.');
  for (const f of Object.keys(JSON.parse(readFileSync(join(APARTE, 'lista.json'), 'utf8')).inputs)) fuentes.add(relative(RAIZ, resolve(RAIZ, f)));
  return readFileSync(join(APARTE, 'salida'));
}
// Lo de fuera de casa (letras de TriviGalaxia, dibujos) se pide por su dirección: no se mete dentro.
const archivos = {
  'torres.js': junta(ENTRADA, ['--format=esm', `--alias:@motor=${MOTOR}`]),
  'torres.css': junta(ESTILOS, ['--external:/*']),
  'contenido.json': Buffer.from(JSON.stringify(contenido())),
};
for (const p of PIEZAS) fuentes.add(`shared/torres/datos/${p}.json`);
for (const n of Object.keys(archivos)) archivos[`${n}.br`] = brotliCompressSync(archivos[n], { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: archivos[n].length } });

const texto = archivos['torres.js'].toString();
if (/\beval\(|new Function\(/.test(texto)) fin('El programa lleva eval: la CSP no lo deja.');
const dibujos = (d) => (existsSync(d) ? readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)) : []);
const huellas = (l) => Object.fromEntries(l.sort(([a], [b]) => (a < b ? -1 : 1)));
const hecho = `${JSON.stringify({
  contrato: CONTRATO,
  fuentes: huellas([...fuentes].map((f) => [f, huella(readFileSync(join(RAIZ, f)))])),
  salidas: huellas([...Object.entries(archivos).map(([n, b]) => [n, huella(b)]), ...['dibujos', 'musica'].flatMap((c) => dibujos(join(RAIZ, 'public/torres', c))).map((f) => [relative(join(RAIZ, 'public/torres'), f), huella(readFileSync(f))])]),
}, null, 1)}\n`;
archivos['hecho.json'] = Buffer.from(hecho);

const kb = (n) => `${(archivos[n].length / 1024).toFixed(1)} KB`;
const mal = [['torres.js.br', TOPES.programaBrKB], ['torres.css.br', TOPES.estilosBrKB], ['contenido.json.br', TOPES.datosBrKB]].filter(([n, tope]) => archivos[n].length > tope * 1024);
if (mal.length) fin(`Pasa del tope: ${mal.map(([n, tope]) => `${n} ${kb(n)} (tope ${tope} KB)`).join(', ')}`);
const distintos = Object.keys(archivos).filter((n) => !existsSync(join(SALIDA, n)) || !readFileSync(join(SALIDA, n)).equals(archivos[n]));
if (COMPROBAR) { if (distintos.length) fin(`No corresponde: ${distintos.join(', ')}. Falta «npm run torres:juntar».`); }
else { mkdirSync(SALIDA, { recursive: true }); for (const n of distintos) writeFileSync(join(SALIDA, n), archivos[n]); }
console.log(`${basename(SALIDA)}: ${COMPROBAR ? 'corresponde' : `${distintos.length} archivos escritos`} · ${fuentes.size} fuentes · programa ${kb('torres.js.br')} (${kb('torres.js')} sin comprimir), estilos ${kb('torres.css.br')}, datos ${kb('contenido.json.br')}`);
