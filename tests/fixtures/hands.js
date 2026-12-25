// Para probar «contestar haciendo» (docs/HACER.md §12): preguntas de mentira de poner el reloj y de pagar, y una carpeta de contenido con los planetas
// Tictac y Hucha para cuando aún no están en content/. Se puede usar a mano:
//   node tests/fixtures/hands.js /ruta/nueva      → escribe /ruta/nueva y dice con qué CONTENT_DIR se arranca el juego
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CONTENT = fileURLToPath(new URL('../../content/', import.meta.url));
/** De mentira: los de verdad los pone quien da de alta los planetas. Están abiertos para poder entrar sin monedas. */
export const HANDS_PLANETS = Object.freeze([
  { id: 'relojes', order: 25, name: 'Planeta Tictac', subject: 'Relojes y horas', description: 'Relojes de agujas y digitales. ¡Se contesta moviendo las agujas!', emoji: '⏰', colors: ['#FFC93C', '#5B4BDB', '#FF5D5D'], style: 'rings', unlock: { type: 'free' }, hands: true },
  { id: 'dinero', order: 26, name: 'Planeta Hucha', subject: 'Monedas y billetes', description: 'Monedas, billetes y cambio. ¡Se contesta pagando!', emoji: '🐷', colors: ['#FF9EBB', '#C77D2E', '#FFD166'], style: 'spots', unlock: { type: 'free' }, hands: true },
]);
const STEPS = { 1: 30, 2: 5, 3: 5, 4: 1 };
const X = 'Explicación de prueba, para aprender.';

/** Poner el reloj a una hora distinta en cada una; cada cuatro, digital de 24 horas, y cada cinco, «dentro de…». */
function clockQuestion(planet, d, i) {
  const step = STEPS[d], base = 60 + ((i * 95) % 600), minutes = Math.ceil(base / step) * step, digits = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const more = i % 4 === 3 ? { face: 'digital24', a: [digits(minutes + 720)] } : i % 5 === 4 ? { base: digits(minutes - 60), shift: 60, a: [digits(minutes)] } : { a: [digits(minutes)] };
  if (more.base?.startsWith('0:')) more.base = `12${more.base.slice(1)}`;
  return { t: 'clock', q: `Pon el reloj de la prueba ${d}, número ${i + 1}.`, step, ...more };
}

/** Pagar: normal, con las menos piezas, con piezas iguales y el cambio, por turno. */
function payQuestion(planet, d, i) {
  const euros = 3 + (i % 4), a = euros * 100 + 40, purse = '5e+3x2e+2x1e+50c+3x20c+4x10c';
  const kinds = [{ a, purse }, { a, purse, fewest: true }, { a: 100, purse: '2x50c+6x20c+6x10c', pieces: 5, same: true }, { a, purse, cost: 1000 - a, paid: 1000 }];
  return { t: 'pay', q: `Paga lo de la prueba ${d}, número ${i + 1}.`, ...kinds[i % 4] };
}

/**
 * `count` por dificultad, desde la 501: una de reloj y otra de pagar, por turno. @param {string} planet
 * @param {Record<number, number>} [count] @param {Array<'clock'|'pay'>} [types] solo de esos tipos
 */
export const makeHandsQuestions = (planet, count = { 1: 10, 2: 10, 3: 10, 4: 10 }, types = ['clock', 'pay']) => Object.entries(count).flatMap(([d, many]) => Array.from({ length: many }, (_, i) => {
  const t = types[i % types.length], nth = Math.floor(i / types.length);
  return { id: `${planet}-${d}-${501 + i}`, d: Number(d), ...(t === 'clock' ? clockQuestion : payQuestion)(planet, Number(d), nth), x: X };
}));

/**
 * Copia de content/ (con enlaces: lo que se cambie allí se ve al volver a arrancar) con los dos planetas. Mientras no estén en el manifiesto, sus 400
 * preguntas de texto son prestadas de Mates; las de contestar haciendo son las de content/hands-questions. @param {string} root carpeta nueva
 * @returns {{ CONTENT_DIR: string }} configuración para startTestServer
 */
export function contentWithHands(root) {
  const manifest = JSON.parse(readFileSync(join(CONTENT, 'packs.manifest.json'), 'utf8')), missing = HANDS_PLANETS.filter(({ id }) => !manifest.packs.some((pack) => pack.id === id));
  mkdirSync(join(root, 'packs'), { recursive: true });
  for (const name of readdirSync(CONTENT)) if (!['packs', 'packs.manifest.json'].includes(name)) symlinkSync(join(CONTENT, name), join(root, name));
  for (const name of readdirSync(join(CONTENT, 'packs'))) symlinkSync(join(CONTENT, 'packs', name), join(root, 'packs', name));
  writeFileSync(join(root, 'packs.manifest.json'), JSON.stringify({ ...manifest, packs: [...manifest.packs, ...missing] }, null, 1));
  const lent = JSON.parse(readFileSync(join(CONTENT, 'packs', 'mates.json'), 'utf8')).questions;
  for (const { id } of missing) if (!existsSync(join(root, 'packs', `${id}.json`))) writeFileSync(join(root, 'packs', `${id}.json`), JSON.stringify({ id, questions: lent.map((q) => ({ ...q, id: q.id.replace('mates', id) })) }));
  return { CONTENT_DIR: root };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(process.argv[2] ?? '');
  if (!process.argv[2] || existsSync(root)) { console.error('Hace falta una carpeta que no exista: node tests/fixtures/hands.js /ruta/nueva'); process.exit(1); }
  console.log(`CONTENT_DIR=${contentWithHands(root).CONTENT_DIR}`);
}
