#!/usr/bin/env node
// Trae Operation Royale de su propio repositorio: SOLO lo que se usa al jugar (docs/ROYALE.md §2). El original no se toca.
//
//   ROYALE_ORIGEN=/ruta/al/juego npm run royale:traer       copia, pone los parches y apunta las huellas
//   … -- --comprobar                                       no escribe: sale con error si algo no corresponde
//   … -- --parches                                         al revés: lo cambiado a mano en royale/src queda escrito en tools/royale/parches/
//
// Qué viene: src (con lo que dice parches.mjs), css y content → royale/. Qué no: su servidor, sus pruebas, sus documentos y sus diseños.
// Los dibujos, la música y las letras van aparte, porque se aligeran: tools/royale/dibujos.mjs. Después: npm run royale:juntar.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARPETA, PARCHES, QUITADOS, SUSTITUIDOS, poner, puerta } from './parches.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), COMPROBAR = process.argv.includes('--comprobar');
const fin = (texto) => { console.error(texto); process.exit(1); };
if (!process.env.ROYALE_ORIGEN) fin('Falta decir dónde está el juego de origen: ROYALE_ORIGEN=/ruta');
const ORIGEN = resolve(process.env.ROYALE_ORIGEN);
if (!existsSync(join(ORIGEN, 'src/main.js'))) fin(`No está el juego en ${ORIGEN}`);

const huella = (b) => createHash('sha256').update(b).digest('hex');
const lista = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(d, join(e.parentPath, e.name))).sort();
const programa = lista(join(ORIGEN, 'src')).filter((f) => f.endsWith('.js'));
for (const f of [...PARCHES, ...Object.keys(QUITADOS), ...Object.keys(SUSTITUIDOS)]) if (!programa.includes(f)) fin(`Se cambia o se quita ${f}, que ya no existe.`);

if (process.argv.includes('--parches')) {
  rmSync(CARPETA, { recursive: true, force: true });
  let n = 0;
  for (const f of programa.filter((f) => !Object.hasOwn(QUITADOS, f) && !Object.hasOwn(SUSTITUIDOS, f))) {
    const r = spawnSync('diff', ['-U1', join(ORIGEN, 'src', f), join(RAIZ, 'royale/src', f)], { encoding: 'utf8', maxBuffer: 1 << 26 });
    if (r.status === 0) continue;
    if (r.status !== 1) fin(`${f}: ${r.stderr}`);
    mkdirSync(dirname(join(CARPETA, f)), { recursive: true }); n++;
    writeFileSync(join(CARPETA, `${f}.diff`), r.stdout.split('\n').slice(2).join('\n'));
  }
  console.log(`Operation Royale: ${n} archivos con parche`);
  process.exit();
}

const salen = new Map(), originales = {};
const trae = (de, a, cambio = (b) => b) => { const b = readFileSync(join(ORIGEN, de)); originales[a] = huella(b); salen.set(a, cambio(b)); };
for (const f of programa.filter((f) => !Object.hasOwn(QUITADOS, f))) trae(`src/${f}`, `royale/src/${f}`, (b) => (Object.hasOwn(SUSTITUIDOS, f) ? Buffer.from(puerta(f)) : PARCHES.includes(f) ? Buffer.from(poner(f, b.toString())) : b));
for (const [d, ext] of [['css', '.css'], ['content', '.json']]) for (const f of lista(join(ORIGEN, d)).filter((f) => f.endsWith(ext))) trae(`${d}/${f}`, `royale/${d}/${f}`);
// Las reglas de su servidor: quién lee y escribe cada cosa. Aquí las sigue el nuestro (docs/ROYALE-EN-LINEA.md §7), y a la imagen solo va server/.
const reglas = readFileSync(join(ORIGEN, 'database.rules.json')); originales['server/royale/reglas.json'] = huella(reglas); salen.set('server/royale/reglas.json', reglas);
salen.set('royale/huellas.json', Buffer.from(`${JSON.stringify(originales, null, 1)}\n`));

const sobran = ['src', 'css', 'content'].map((d) => `royale/${d}`).flatMap((d) => (existsSync(join(RAIZ, d)) ? lista(join(RAIZ, d)).map((f) => join(d, f)) : [])).filter((f) => !salen.has(f));
const distintos = [...salen].filter(([f, b]) => !existsSync(join(RAIZ, f)) || !readFileSync(join(RAIZ, f)).equals(b)).map(([f]) => f);
if (COMPROBAR) { if (sobran.length + distintos.length) fin(`No corresponde con el original: ${[...distintos, ...sobran].slice(0, 10).join(', ')}`); }
else {
  for (const f of sobran) rmSync(join(RAIZ, f));
  for (const f of distintos) { mkdirSync(dirname(join(RAIZ, f)), { recursive: true }); writeFileSync(join(RAIZ, f), salen.get(f)); }
}
console.log(`Operation Royale: ${COMPROBAR ? 'corresponde' : `${distintos.length} archivos escritos, ${sobran.length} quitados`} · ${salen.size - 1} archivos, ${PARCHES.length} con parche, ${Object.keys(SUSTITUIDOS).length} sustituidos, ${Object.keys(QUITADOS).length} quitados`);
