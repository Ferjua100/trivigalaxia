// Lo común al juntar un juego copiado (Multiplica Birds, Multiplication Royale): esbuild, los .br, hecho.json con las huellas y --comprobar.
// Sale igual en todas partes: sin fechas, sin rutas de quien lo hace y con el brotli de Node.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

/** @param {string} juego su carpeta: lo de <juego>/ se junta en public/<juego>/ */
export function taller(juego) {
  const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..'), SALIDA = join(RAIZ, 'public', juego), COMPROBAR = process.argv.includes('--comprobar');
  const fin = (texto) => { console.error(texto); process.exit(1); };
  const local = join(RAIZ, 'node_modules/.bin/esbuild'), ESBUILD = process.env.ESBUILD || (existsSync(local) ? local : null);
  if (!ESBUILD) fin('Falta esbuild. Se instala con «npm install», o se dice dónde está con ESBUILD=/ruta/al/binario.');
  const PEDIDA = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')).devDependencies.esbuild, TIENE = spawnSync(ESBUILD, ['--version'], { encoding: 'utf8' }).stdout?.trim();
  if (TIENE !== PEDIDA) fin(`Hace falta esbuild ${PEDIDA} y este es ${TIENE || 'ninguno'}: con otro no sale igual.`);

  const APARTE = mkdtempSync(join(tmpdir(), `${juego}-`)); process.on('exit', () => rmSync(APARTE, { recursive: true, force: true }));
  const fuentes = new Set(), huella = (b) => createHash('sha256').update(b).digest('hex');
  /** Un archivo que entra tal cual. */
  const lee = (f) => { fuentes.add(f); return readFileSync(join(RAIZ, f)); };
  function junta(entrada, mas) {
    const r = spawnSync(ESBUILD, [entrada, '--bundle', '--minify', '--charset=utf8', '--legal-comments=none', '--target=es2022,safari16', '--log-level=warning', `--metafile=${join(APARTE, 'lista.json')}`, `--outfile=${join(APARTE, 'salida')}`, ...mas], { cwd: RAIZ, stdio: ['ignore', 'inherit', 'inherit'] });
    if (r.status !== 0) fin('esbuild no ha podido juntarlo.');
    for (const f of Object.keys(JSON.parse(readFileSync(join(APARTE, 'lista.json'), 'utf8')).inputs)) fuentes.add(relative(RAIZ, resolve(RAIZ, f)));
    return readFileSync(join(APARTE, 'salida'));
  }
  /** @param {object} o { archivos: {nombre: Buffer}, contrato, fijo: la carpeta que no cambia, topes: {nombre: KB de su .br}, otros: { ruta desde la raíz: Buffer }, lo que no va en public/ } */
  function escribe({ archivos, contrato, fijo, topes, otros = {} }) {
    for (const n of Object.keys(archivos)) {
      if (n.endsWith('.js') && /\beval\(/.test(archivos[n].toString())) fin(`${n} lleva eval: la CSP no lo deja.`);
      archivos[`${n}.br`] = brotliCompressSync(archivos[n], { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: archivos[n].length } });
    }
    const fijas = readdirSync(fijo, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
    const huellas = (l) => Object.fromEntries(l.sort(([a], [b]) => (a < b ? -1 : 1)));
    archivos['hecho.json'] = Buffer.from(`${JSON.stringify({
      contrato,
      fuentes: huellas([...fuentes].map((f) => [f, huella(readFileSync(join(RAIZ, f)))])),
      salidas: huellas([...Object.entries(archivos).map(([n, b]) => [n, huella(b)]), ...fijas.map((f) => [relative(SALIDA, f), huella(readFileSync(f))])]),
      ...(Object.keys(otros).length && { otros: huellas(Object.entries(otros).map(([f, b]) => [f, huella(b)])) }),
    }, null, 1)}\n`);

    const kb = (n) => `${(archivos[n].length / 1024).toFixed(1)} KB`, tope = Object.entries(topes);
    const mal = tope.filter(([n, t]) => archivos[`${n}.br`].length > t * 1024);
    if (mal.length) fin(`Pasa del tope: ${mal.map(([n, t]) => `${n}.br ${kb(`${n}.br`)} (tope ${t} KB)`).join(', ')}`);
    const distintos = Object.keys(archivos).filter((n) => !existsSync(join(SALIDA, n)) || !readFileSync(join(SALIDA, n)).equals(archivos[n]));
    for (const f of Object.keys(otros)) if (!existsSync(join(RAIZ, f)) || !readFileSync(join(RAIZ, f)).equals(otros[f])) distintos.push(f);
    if (COMPROBAR) { if (distintos.length) fin(`No corresponde: ${distintos.join(', ')}. Falta «npm run ${juego}:juntar».`); }
    else { mkdirSync(SALIDA, { recursive: true }); for (const n of distintos) { const [donde, que] = n in otros ? [join(RAIZ, n), otros[n]] : [join(SALIDA, n), archivos[n]]; mkdirSync(dirname(donde), { recursive: true }); writeFileSync(donde, que); } }
    console.log(`${juego}: ${COMPROBAR ? 'corresponde' : `${distintos.length} archivos escritos`} · ${fuentes.size} fuentes · ${tope.map(([n]) => `${n} ${kb(`${n}.br`)} (${kb(n)} sin comprimir)`).join(', ')}`);
  }
  return { RAIZ, junta, lee, escribe, fin };
}
