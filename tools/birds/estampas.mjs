#!/usr/bin/env node
// Las estampas de los adornos de Multiplica Birds, para la tienda y «Mi colección»: las dibuja el pintor del propio juego, así que son como se verán en él.
//
//   ESBUILD=/ruta/al/binario PLAYWRIGHT_DIR=/carpeta/con/node_modules node tools/birds/estampas.mjs
//
// Escribe public/img/birds/v1/{adorno,cuerpo,pieza}/*.webp y public/js/views/birds/vestir-datos.js (dónde va cada pieza en cada pájaro, con las
// cuentas del juego). Solo hace falta si cambian los adornos de birds/src: si cambian los dibujos, v2. Necesita esbuild y Playwright, que son de desarrollo.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), SALIDA = join(RAIZ, 'public/img/birds/v1'), SOLO_DATOS = process.argv.includes('--solo-datos');
const local = join(RAIZ, 'node_modules/.bin/esbuild'), ESBUILD = process.env.ESBUILD || (existsSync(local) ? local : null);
if (!ESBUILD) { console.error('Falta esbuild: ESBUILD=/ruta/al/binario.'); process.exit(1); }
const { chromium } = createRequire(join(process.env.PLAYWRIGHT_DIR ?? RAIZ, '/'))('playwright');
const aparte = mkdtempSync(join(tmpdir(), 'estampas-')); process.on('exit', () => rmSync(aparte, { recursive: true, force: true }));
function junta(args, input) {
  const r = spawnSync(ESBUILD, ['--bundle', '--charset=utf8', '--legal-comments=none', '--log-level=warning', ...args], { cwd: RAIZ, input, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
  return r.stdout;
}
junta(['tools/birds/estampas/pagina.js', '--format=iife', '--keep-names', `--outfile=${join(aparte, 'pagina.js')}`]);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 560, height: 560 } });
page.on('pageerror', (e) => console.error('página:', e.message));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.error('página:', m.text()); });
await page.route('**/*', (route) => {
  const ruta = new URL(route.request().url()).pathname;
  if (ruta === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body style="margin:0"><script src="/phaser.js"></script><script src="/pagina.js"></script>' });
  const archivo = ruta === '/phaser.js' ? join(RAIZ, 'public/birds/phaser.js') : ruta === '/pagina.js' ? join(aparte, 'pagina.js') : ruta.startsWith('/arte/') ? join(RAIZ, 'public/birds/v1', ruta) : null;
  return archivo && existsSync(archivo) ? route.fulfill({ path: archivo }) : route.fulfill({ status: 404, body: '' });
});
await page.goto('http://estampas.local/');
const { sale, datos } = await page.evaluate(() => window.estampas());
await browser.close();

let peso = 0;
if (!SOLO_DATOS) for (const [nombre, b64] of Object.entries(sale)) { const f = join(SALIDA, `${nombre}.webp`), b = Buffer.from(b64, 'base64'); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, b); peso += b.length; }
const js = junta(['--format=esm', '--loader=js', '--minify-syntax'], `
import { anchorFor, placeItem } from './birds/src/ui/cosmetics/anchors.js';
import { SKIN4 } from './birds/src/ui/cosmetics/skins4.js';
export { anchorFor, placeItem, SKIN4 };
export const DATOS = ${JSON.stringify(datos)};
Object.assign(SKIN4, DATOS.disfraces);
`);
mkdirSync(join(RAIZ, 'public/js/views/birds'), { recursive: true });
writeFileSync(join(RAIZ, 'public/js/views/birds/vestir-datos.js'), `// GENERADO por tools/birds/estampas.mjs con el código y los datos del juego (birds/src). No se escribe a mano.\n${js}`);
console.log(`${Object.keys(sale).length} estampas, ${(peso / 1024).toFixed(0)} KB · datos ${(js.length / 1024).toFixed(0)} KB`);
