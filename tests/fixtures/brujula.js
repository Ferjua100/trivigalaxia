// El Planeta Brújula, el 24, sobre una copia del contenido de verdad. Si el planeta ya está en content/, se usa tal cual; si no, se monta con
// preguntas prestadas de otros planetas y el mapa de prueba. Sirve para comprobar qué pasa al añadir un planeta a un juego que ya está en marcha.
import { cpSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeMapQuestions, writeMaps } from './maps.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const BRUJULA = Object.freeze({
  id: 'mapas', order: 24, name: 'Planeta Brújula', subject: 'Mapas y orientación', description: 'Mapas, planos, rumbos, escalas y tesoros. ¡Se contesta tocando el mapa!',
  emoji: '🧭', colors: ['#2EC4B6', '#1B4965', '#FFD166'], style: 'continents', unlock: { type: 'coins', price: 600 }, imageOnly: true, maps: true,
});
const read = (...path) => JSON.parse(readFileSync(join(...path), 'utf8'));
/** Preguntas con dibujo de otros planetas (menos las banderas, que solo valen en el suyo), como si fueran de Brújula: `count` por dificultad. */
function borrow(dir, count, first) {
  const all = readdirSync(dir).filter((file) => !['banderas.json', 'mapas.json'].includes(file)).flatMap((file) => read(dir, file).questions);
  const pictured = all.filter((q) => (q.img || q.oi || q.li || q.ri) && !JSON.stringify(q).includes('bandera:'));
  return [1, 2, 3, 4].flatMap((d) => pictured.filter((q) => q.d === d).slice(0, count).map((q, i) => ({ ...q, id: `mapas-${d}-${first + i}` })));
}

/** @param {string} root carpeta nueva @returns {{ before: object, after: object }} configuración { CONTENT_DIR, PUBLIC_DIR } del juego sin el planeta y con él */
export function contentWithBrujula(root) {
  const [before, after, pub] = ['antes', 'despues', 'public'].map((name) => join(root, name));
  for (const dir of [before, after]) cpSync(join(ROOT, 'content'), dir, { recursive: true });
  const manifest = read(after, 'packs.manifest.json');
  manifest.packs = manifest.packs.filter((p) => p.order <= BRUJULA.order);     // los que vinieron después no cuentan aquí
  writeFileSync(join(after, 'packs.manifest.json'), JSON.stringify(manifest));
  writeFileSync(join(before, 'packs.manifest.json'), JSON.stringify({ ...manifest, packs: manifest.packs.filter((p) => p.id !== BRUJULA.id) }));
  if (manifest.packs.some((p) => p.id === BRUJULA.id)) return { before: { CONTENT_DIR: before }, after: { CONTENT_DIR: after } };

  mkdirSync(pub);
  for (const name of readdirSync(join(ROOT, 'public')).filter((x) => x !== 'maps')) symlinkSync(join(ROOT, 'public', name), join(pub, name));
  writeFileSync(join(after, 'packs.manifest.json'), JSON.stringify({ ...manifest, packs: [...manifest.packs, BRUJULA] }));
  for (const [dir, count, first] of [['image-questions', 50, 101], ['format-questions', 20, 201]]) writeFileSync(join(after, dir, 'mapas.json'), JSON.stringify({ id: 'mapas', questions: borrow(join(after, dir), count, first) }));
  writeMaps({ contentDir: after, publicDir: pub, packs: { mapas: makeMapQuestions('mapas', { 1: 50, 2: 50, 3: 50, 4: 50 }) } });
  return { before: { CONTENT_DIR: before, PUBLIC_DIR: pub }, after: { CONTENT_DIR: after, PUBLIC_DIR: pub } };
}
