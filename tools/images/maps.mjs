// Construye los mapas de «tocar el mapa» (docs/MAPAS.md): public/maps/<huella>.json, que baja el navegador y no dice ningún nombre, y
// content/maps.json, con los nombres, que solo lee el servidor.
//   node tools/images/maps.mjs [--out carpeta]                        → todos los dibujados (tools/images/maps/<id>.mjs)
//   node tools/images/maps.mjs --png carpeta [mapa …]                 → vista previa: solo, con nombres y con los blancos de toque
// Los números de las zonas se conservan de una vez a otra: hay partidas y deberes guardados que los usan.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MAPS, build, picture } from './maps/_base.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');

/** Mapas ya dibujados, en el orden de la lista cerrada. */
export const drawn = () => Object.keys(MAPS).filter((id) => existsSync(path.join(HERE, 'maps', `${id}.mjs`)));
export const readCatalog = (root = ROOT) => {
  const f = path.join(root, 'content/maps.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
};
/** @returns {Promise<{ file: object, entry: object, json: string }>} */
export async function load(id, before = null) {
  const { default: draw } = await import(pathToFileURL(path.join(HERE, 'maps', `${id}.mjs`)));
  try { return build(id, draw(), before); } catch (err) { throw new Error(`${id}: ${err.message}`, { cause: err }); }
}

async function main(argv) {
  const value = (flag) => { const i = argv.indexOf(flag); return i < 0 ? null : argv.splice(i, 2)[1]; };
  const png = value('--png'), out = path.resolve(value('--out') ?? ROOT);
  const before = readCatalog(out), ids = argv.length ? argv : drawn(), catalog = {}, live = new Set();
  if (argv.length && !png) throw new Error('para construir se hacen todos: los nombres de mapa solo valen con --png');
  if (!png) mkdirSync(path.join(out, 'public/maps'), { recursive: true });
  for (const id of ids) {
    const made = await load(id, before[id]);
    console.log(`${id}: ${made.file.zones.length} zonas, ${Math.round(made.json.length / 1024)} KB`);
    if (png) {
      const { aPng } = await import('./build.mjs');
      mkdirSync(png, { recursive: true });
      for (const [kind, options] of [['', {}], ['-nombres', { names: true }], ['-dedos', { fingers: true }]]) writeFileSync(path.join(png, `${id}${kind}.png`), await aPng(picture(made, options).svg, { ancho: 900 }));
      continue;
    }
    catalog[id] = made.entry;
    live.add(made.entry.f);
    const f = path.join(out, 'public/maps', made.entry.f);
    if (!existsSync(f)) writeFileSync(f, made.json);
  }
  if (png) return;
  for (const f of readdirSync(path.join(out, 'public/maps'))) if (/^[0-9a-f]{12}\.json$/.test(f) && !live.has(f)) rmSync(path.join(out, 'public/maps', f));
  mkdirSync(path.join(out, 'content'), { recursive: true });
  writeFileSync(path.join(out, 'content/maps.json'), `${JSON.stringify(catalog, null, 1)}\n`);
  console.log(`${ids.length} mapas de ${Object.keys(MAPS).length}. Faltan por dibujar: ${Object.keys(MAPS).filter((id) => !catalog[id]).join(', ') || 'ninguno'}.`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2)).catch((err) => { console.error(`Error: ${err.message}`); process.exitCode = 1; });
