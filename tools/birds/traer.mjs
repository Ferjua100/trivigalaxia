#!/usr/bin/env node
// Trae Multiplica Birds de su propio repositorio: SOLO lo que se usa al jugar (docs/BIRDS.md §2). El original no se toca.
//
//   BIRDS_ORIGEN=/ruta/a/multiplica-birds npm run birds:traer       copia, pone los parches y apunta las huellas
//   … -- --comprobar                                               no escribe: sale con error si algo no corresponde
//
// Qué viene: public/src (con los parches de parches.mjs) → birds/src · la hoja de estilos → birds/style.css · Phaser → public/birds/phaser.js ·
// las imágenes que nombra su manifest → public/birds/v1/arte, tal cual. Qué no: su servidor, sus herramientas, el estudio de arte, documentos y lo ya montado.
// Después: npm run birds:juntar.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIJO } from '../../shared/birds/contrato.js';
import { PARCHES, poner } from './parches.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), COMPROBAR = process.argv.includes('--comprobar');
const fin = (texto) => { console.error(texto); process.exit(1); };
if (!process.env.BIRDS_ORIGEN) fin('Falta decir dónde está el juego de origen: BIRDS_ORIGEN=/ruta');
const ORIGEN = join(resolve(process.env.BIRDS_ORIGEN), 'public');
if (!existsSync(join(ORIGEN, 'src/main.js'))) fin(`No está el juego en ${ORIGEN}`);

/** Lo que hay en src/ y no se usa al jugar: el cliente del servicio que hizo los dibujos. Nadie lo importa. */
const FUERA = /^integrations\//;
const huella = (b) => createHash('sha256').update(b).digest('hex');
const lista = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(d, join(e.parentPath, e.name))).sort();

/** Ancho y alto de un .webp o un .jpg, leídos de su cabecera. */
function medidas(b, nombre) {
  if (b.toString('latin1', 0, 4) === 'RIFF') {
    const tipo = b.toString('latin1', 12, 16);
    if (tipo === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (tipo === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; }
    if (tipo === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i < b.length - 9; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  return fin(`${nombre}: no sé leer su tamaño`);
}

const salen = new Map(), originales = {};
const trae = (de, a, cambio = (b) => b) => { const b = readFileSync(join(ORIGEN, de)); originales[a] = huella(b); salen.set(a, cambio(b)); };
for (const f of lista(join(ORIGEN, 'src')).filter((f) => f.endsWith('.js') && !FUERA.test(f))) trae(`src/${f}`, `birds/src/${f}`, (b) => (PARCHES[f] ? Buffer.from(poner(f, b.toString())) : b));
for (const f of Object.keys(PARCHES)) if (!salen.has(`birds/src/${f}`)) fin(`Hay un parche para ${f}, que ya no existe.`);
trae('css/style.css', 'birds/style.css');
trae('vendor/phaser.min.js', 'public/birds/phaser.js');
trae('assets/manifest.json', 'birds/manifest.json');
const arte = Object.entries(JSON.parse(salen.get('birds/manifest.json'))), vistos = new Set(), tabla = {};
for (const [clave, de] of arte) {
  const nombre = basename(de);
  if (!/^[a-z0-9_]+\.(webp|jpg|png)$/i.test(nombre) || vistos.has(nombre)) fin(`${clave}: ${de} no se puede servir con ese nombre`);
  vistos.add(nombre); trae(de, `public${FIJO}arte/${nombre}`);
  tabla[clave] = [nombre, ...medidas(salen.get(`public${FIJO}arte/${nombre}`), nombre)];
}
salen.set('birds/arte.json', Buffer.from(`{\n${Object.entries(tabla).map(([c, v]) => `${JSON.stringify(c)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`));      // clave → archivo, ancho y alto
salen.set('birds/huellas.json', Buffer.from(`${JSON.stringify(originales, null, 1)}\n`));

const sobran = ['birds/src', `public${FIJO}arte`].flatMap((d) => (existsSync(join(RAIZ, d)) ? lista(join(RAIZ, d)).map((f) => join(d, f)) : [])).filter((f) => !salen.has(f));
const distintos = [...salen].filter(([f, b]) => !existsSync(join(RAIZ, f)) || !readFileSync(join(RAIZ, f)).equals(b)).map(([f]) => f);
if (COMPROBAR) { if (sobran.length + distintos.length) fin(`No corresponde con el original: ${[...distintos, ...sobran].slice(0, 10).join(', ')}`); }
else {
  for (const f of sobran) rmSync(join(RAIZ, f));
  for (const f of distintos) { mkdirSync(dirname(join(RAIZ, f)), { recursive: true }); writeFileSync(join(RAIZ, f), salen.get(f)); }
}
console.log(`Multiplica Birds: ${COMPROBAR ? 'corresponde' : `${distintos.length} archivos escritos, ${sobran.length} quitados`} · ${salen.size - arte.length - 5} de programa, ${arte.length} imágenes, ${Object.values(PARCHES).flat().length} parches en ${Object.keys(PARCHES).length} archivos`);
