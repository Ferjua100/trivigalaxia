#!/usr/bin/env node
// Trae los dibujos, la música y las letras de Multiplication Royale y los aligera (docs/ROYALE.md §5): el mismo dibujo y el mismo formato, al tamaño al que de verdad se ve.
//
//   ROYALE_ORIGEN=/ruta/al/juego npm run royale:dibujos       escribe public/royale/v1/assets y royale/dibujos.json (las huellas de los originales)
//
// Necesita `convert` (ImageMagick). Un dibujo que no gane un 10 % se copia tal cual. Si cambia alguno ya publicado, carpeta nueva: shared/royale/contrato.js, FIJO.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIJO } from '../../shared/royale/contrato.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), fin = (t) => { console.error(t); process.exit(1); };
if (!process.env.ROYALE_ORIGEN) fin('Falta decir dónde está el juego de origen: ROYALE_ORIGEN=/ruta');
const DE = join(resolve(process.env.ROYALE_ORIGEN), 'assets'), A = join(RAIZ, 'public', FIJO, 'assets');

/** [qué dibujos, ancho máximo, calidad]. Manda la primera que encaje. El ancho es, como poco, el mayor con que se ve en un portátil a 1,25 puntos por píxel. */
const REGLAS = [
  [/^cards\//, 480, 80],
  [/^(sprites|towers)\//, 256, 82],
  [/^tower_troops\//, 256, 86],
  [/^cosmetics\/(emotes|frames)\//, 256, 84],
  [/^cosmetics\/card_frames\//, 480, 82],
  [/^cosmetics\/backgrounds\//, 800, 78],
  [/^cosmetics\/(celebrations|victory_effects)\//, 384, 80],
  [/^(competitive|clanwar\/leagues|touchdown\/(score_fx|chests))\//, 320, 84],
  [/^touchdown\/keyart\//, 1080, 78],
  [/^arenas\//, 960, 80],
  [/./, 1280, 82],
];
/** No los pide nadie: ni el programa, ni los estilos, ni el contenido. */
const SOBRAN = new Set(['icons/gold.webp', 'icons/gems.webp', 'icons/logo_big.webp', 'ui/home/icon_collection.webp', 'ui/home/icon_tower.webp']);

const lista = readdirSync(DE, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(DE, join(e.parentPath, e.name))).filter((f) => /\.(webp|ogg)$/.test(f) && !SOBRAN.has(f)).sort();
rmSync(A, { recursive: true, force: true });
const huellas = {}; let antes = 0, ahora = 0, tal = 0;
async function uno(f) {
  const de = join(DE, f), a = join(A, f), b = readFileSync(de);
  huellas[f] = createHash('sha256').update(b).digest('hex');
  mkdirSync(dirname(a), { recursive: true }); antes += b.length;
  if (f.endsWith('.webp')) {
    const [, ancho, calidad] = REGLAS.find(([re]) => re.test(f));
    await new Promise((ok) => { spawn('convert', [de, '-resize', `${ancho}x>`, '-quality', String(calidad), '-define', 'webp:method=6', '-define', 'webp:alpha-quality=90', '-strip', a], { stdio: ['ignore', 'ignore', 'inherit'] }).on('close', ok); });
  }
  if (!existsSync(a) || statSync(a).size > b.length * 0.9) { copyFileSync(de, a); tal++; }
  ahora += statSync(a).size;
}
const cola = [...lista]; await Promise.all(cpus().slice(0, 3).map(async () => { while (cola.length) await uno(cola.shift()); }));
// Lo dibujado en casa: la moneda de MultiGalaxia, en vez del oro y las gemas (docs/ROYALE.md §6)
const CASA = join(RAIZ, 'royale/casa/dibujos');
for (const e of readdirSync(CASA, { recursive: true, withFileTypes: true })) if (e.isFile()) {
  const de = join(e.parentPath, e.name), f = relative(CASA, de); huellas[f] = createHash('sha256').update(readFileSync(de)).digest('hex');
  mkdirSync(dirname(join(A, f)), { recursive: true }); copyFileSync(de, join(A, f));
}
writeFileSync(join(RAIZ, 'royale/dibujos.json'), `${JSON.stringify(Object.fromEntries(Object.entries(huellas).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`);
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
console.log(`Multiplication Royale: ${lista.length} archivos, de ${mb(antes)} a ${mb(ahora)} (${tal} tal cual)`);
