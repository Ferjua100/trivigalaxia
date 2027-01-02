// Qué preguntas se parecen entre sí: genera content/parecidas.json (docs/DEBERES.md §10), que usan el repaso de los deberes y la
// pizarra para enseñar «otra parecida». Solo dentro del mismo planeta y nunca más difícil que la suya.
//
//   node tools/similar-questions.mjs                 escribe content/parecidas.json y dice cuántas hay
//   node tools/similar-questions.mjs --check         no escribe: sale con 1 si el archivo no está al día
//   node tools/similar-questions.mjs --sample 100    enseña parejas al azar, para leerlas (--seed 7 para otras)
//
// Dos preguntas se parecen si son del «mismo tipo» (el mismo enunciado cambiando números, comillas o nombres propios) o de la «misma idea»
// (comparten varias palabras y alguna es rara en ese planeta). Lo dudoso no entra: vale más no ofrecer ninguna que ofrecer una que no viene a cuento.
// Después de añadir o cambiar preguntas se vuelve a lanzar y se leen 100; las que estén mal, a REJECTED.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), CONTENT = join(ROOT, 'content');
export const OUT = join(CONTENT, 'parecidas.json');
const FOLDERS = ['packs', 'image-questions', 'format-questions', 'sound-questions', 'map-questions', 'hands-questions'];
const MAX = 3;
const MATHS = new Set(['mates', 'logica', 'geometria']);
/** Aquí las palabras son el cuento (un helado, una peonza, Candela) y no lo que se practica: solo vale el mismo tipo. Leídas 6 de «misma idea», 5 eran malas. */
const ONLY_TWINS = new Set(['dinero']);

/**
 * Parejas leídas y descartadas: las que comparten palabras y no enseñan lo mismo. En un sentido o en el otro.
 * @type {Array<[string, string]>}
 */
export const REJECTED = [
  ['laboratorio-2-127', 'laboratorio-1-098'], ['geo-mundo-4-021', 'geo-mundo-4-218'], ['mapas-3-217', 'mapas-3-209'], ['naturaleza-1-038', 'naturaleza-1-138'], ['ecologia-2-212', 'ecologia-1-201'], ['banderas-4-043', 'banderas-2-038'],
  ['mapas-3-037', 'mapas-1-213'], ['alimentacion-1-015', 'alimentacion-1-081'], ['arte-musica-1-060', 'arte-musica-1-310'], ['mitologia-2-061', 'mitologia-2-116'], ['relojes-4-145', 'relojes-3-088'],
  ['ingles-2-107', 'ingles-1-131'], ['geo-mundo-1-304', 'geo-mundo-1-041'], ['arte-musica-1-036', 'arte-musica-1-101'], ['geometria-1-063', 'geometria-1-064'], ['geo-mundo-2-005', 'geo-mundo-2-098'],
  ['deportes-4-059', 'deportes-2-215'], ['geo-espana-4-058', 'geo-espana-3-057'],
  ['lengua-1-604', 'lengua-1-088'], ['lengua-1-613', 'lengua-1-606'], ['lengua-1-628', 'lengua-1-213'], ['lengua-2-223', 'lengua-1-037'], ['lengua-4-008', 'lengua-1-623'], ['mates-3-039', 'mates-2-225'],
  ['mates-3-602', 'mates-3-085'], ['mates-3-601', 'mates-2-203'], ['mates-3-615', 'mates-1-033'], ['mates-3-616', 'mates-1-093'], ['mates-4-060', 'mates-2-604'], ['mates-4-066', 'mates-2-632'],
  ['mates-4-088', 'mates-3-606'], ['mates-3-228', 'mates-3-215'],
  ['arte-musica-2-317', 'arte-musica-1-224'], ['arte-musica-2-311', 'arte-musica-2-002'], ['lengua-3-679', 'lengua-2-671'], ['geo-espana-4-650', 'geo-espana-3-220'], ['espacio-4-039', 'espacio-1-016'],
  ['geo-mundo-4-021', 'geo-mundo-2-063'], ['geo-mundo-4-218', 'geo-mundo-2-063'], ['geo-espana-3-112', 'geo-espana-1-127'], ['geo-espana-2-228', 'geo-espana-1-127'], ['geo-espana-4-060', 'geo-espana-3-105'], ['mates-2-139', 'mates-2-207'],
  ['banderas-3-087', 'banderas-1-009'],
  ['geometria-2-234', 'geometria-1-648'], ['records-2-236', 'records-2-673'], ['logica-2-103', 'logica-2-154'], ['cultura-1-301', 'cultura-1-034'], ['deportes-4-647', 'deportes-2-680'],
  ['mates-4-620', 'mates-1-085'], ['deportes-4-005', 'deportes-4-012'], ['geo-mundo-3-619', 'geo-mundo-2-008'], ['records-2-021', 'records-1-169'], ['geo-espana-3-114', 'geo-espana-1-127'],
  ['records-3-238', 'records-1-162'], ['lengua-4-228', 'lengua-3-624'], ['logica-3-239', 'logica-1-098'], ['cultura-2-236', 'cultura-1-628'], ['deportes-2-224', 'deportes-1-018'],
  ['lengua-3-639', 'lengua-1-604'], ['mates-4-058', 'mates-4-623'], ['alimentacion-1-212', 'alimentacion-1-162'], ['geometria-3-629', 'geometria-2-039'], ['geo-espana-3-136', 'geo-espana-1-124'],
  ['geo-mundo-3-105', 'geo-mundo-1-114'], ['geo-mundo-2-633', 'geo-mundo-1-085'], ['espacio-2-220', 'espacio-2-237'], ['animales-3-639', 'animales-3-640'], ['mapas-4-468', 'mapas-3-203'],
  ['mates-3-127', 'mates-2-129'],
  ['animales-1-645', 'animales-1-745'], ['animales-1-164', 'animales-1-724'], ['animales-4-080', 'animales-2-003'], ['animales-3-717', 'animales-2-217'], ['animales-4-754', 'animales-1-004'],
  ['magia-2-079', 'magia-2-081'], ['magia-3-216', 'magia-1-214'], ['magia-3-004', 'magia-1-015'], ['magia-2-106', 'magia-1-006'],
  ['superheroes-2-007', 'superheroes-1-021'], ['superheroes-2-082', 'superheroes-1-219'], ['superheroes-3-039', 'superheroes-2-037'], ['superheroes-4-207', 'superheroes-2-021'], ['superheroes-4-118', 'superheroes-2-111'],
  ['geometria-4-126', 'geometria-1-126'], ['geometria-4-126', 'geometria-1-146'], ['geometria-4-126', 'geometria-2-081'], ['geometria-4-126', 'geometria-1-149'], ['superheroes-4-104', 'superheroes-2-103'], ['superheroes-3-119', 'superheroes-2-109'], ['animales-3-146', 'animales-2-043'],
  ['cine-2-046', 'cine-1-052'], ['cine-4-070', 'cine-2-116'], ['cine-2-106', 'cine-1-114'], ['cine-3-212', 'cine-2-211'], ['cine-3-215', 'cine-1-086'], ['cine-2-304', 'cine-1-097'], ['cine-1-301', 'cine-1-040'], ['cine-2-217', 'cine-1-052'], ['cine-4-216', 'cine-1-019'], ['cine-1-044', 'cine-1-045'], ['cine-3-030', 'cine-1-045'], ['cine-4-027', 'cine-1-045'],
  ['geometria-4-127', 'geometria-2-236'], ['logica-4-127', 'logica-1-127'], ['geometria-3-654', 'geometria-1-648'], ['geometria-3-656', 'geometria-3-214'], ['logica-1-113', 'logica-1-204'],
  ['videojuegos-2-009', 'videojuegos-1-011'], ['videojuegos-2-055', 'videojuegos-1-055'], ['videojuegos-2-058', 'videojuegos-1-059'], ['videojuegos-3-088', 'videojuegos-1-085'], ['videojuegos-4-091', 'videojuegos-1-079'], ['videojuegos-3-212', 'videojuegos-1-098'], ['videojuegos-1-103', 'videojuegos-1-215'],
  // Los cuatro últimos: se parecen en las palabras, pero practican otra cosa.
  ['futbol-1-038', 'futbol-1-128'], ['futbol-3-048', 'futbol-3-062'], ['futbol-3-063', 'futbol-2-068'], ['futbol-3-070', 'futbol-2-005'], ['futbol-4-058', 'futbol-4-207'], ['futbol-4-220', 'futbol-2-210'],
  ['futbol-2-210', 'futbol-2-215'], ['futbol-4-130', 'futbol-1-114'], ['futbol-1-002', 'futbol-1-203'], ['libros-3-109', 'libros-1-122'], ['libros-4-120', 'libros-2-112'], ['libros-4-120', 'libros-2-122'],
  ['libros-2-112', 'libros-2-122'], ['libros-2-076', 'libros-2-084'], ['libros-4-023', 'libros-1-033'],
  ['fiesta-1-045', 'fiesta-1-114'], ['fiesta-2-090', 'fiesta-1-041'], ['fiesta-3-044', 'fiesta-2-128'], ['fiesta-3-044', 'fiesta-2-050'], ['fiesta-3-077', 'fiesta-1-064'], ['fiesta-4-013', 'fiesta-4-074'], ['fiesta-4-071', 'fiesta-1-055'],
  ['fiesta-4-089', 'fiesta-2-094'], ['fiesta-1-136', 'fiesta-1-217'], ['fiesta-2-105', 'fiesta-2-114'], ['fiesta-3-107', 'fiesta-1-129'], ['fiesta-3-107', 'fiesta-3-204'], ['fiesta-3-115', 'fiesta-2-123'], ['fiesta-4-107', 'fiesta-3-113'],
  ['fiesta-1-208', 'fiesta-1-216'], ['fiesta-2-212', 'fiesta-1-031'], ['fiesta-3-207', 'fiesta-2-069'], ['fiesta-1-071', 'fiesta-1-126'], ['fiesta-1-085', 'fiesta-1-140'], ['fiesta-4-091', 'fiesta-3-001'],
];

const STOP = new Set(`el la los las un una unos unas de del al a en y o u que quien quienes cual cuales como cuando donde cuanto cuanta cuantos cuantas por para con sin sobre
  entre se su sus es son esta estan este estos estas ese esa eso lo le les nos no si mas menos muy tambien pero porque asi hay ser fue era eran tiene tienen puede pueden hace hacen
  palabra palabras animal animales pregunta siguiente siguientes verdadero falso correcta correcto frase nombre llama llaman llamamos todo toda todos todas otro otra otros otras
  cada mismo misma solo siempre nunca ha han he desde hasta ya algo antes despues dos tres vez veces mucho mucha muchos muchas bien mejor parte tipo`.split(/\s+/));

const plain = (text) => String(text ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tidy = (text) => plain(text).replace(/[^a-z0-9ñ]+/g, ' ').trim();
const stem = (word) => (word.length > 4 ? word.replace(/(ciones|cion)$/, 'c').replace(/(es|s)$/, '').replace(/[aeo]$/, '') : word);
const wordsOf = (text) => plain(text).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem);
/** La respuesta buena, en texto. */
export function rightText(q) {
  if (q.t === 'multiple') return String(q.o?.[q.a] ?? q.oi?.[q.a] ?? '');
  if (q.t === 'match') return `${q.l.join(' ')} ${q.r.join(' ')}`;
  if (q.t === 'order') return (q.o ?? []).join(' ');
  return typeof q.a === 'string' || typeof q.a === 'number' ? String(q.a) : '';
}
/** El molde del enunciado: comillas (§), números (#) y nombres propios (@) fuera. */
const moldOf = (q) => String(q.q).replace(/«[^»]*»/g, '§').replace(/\d[\d.,:]*/g, '#')
  .replace(/(?<=[a-záéíóúñü,§#] )(?:[A-ZÁÉÍÓÚÑ][\p{L}]+)(?: (?:de |del |la |las |los )*[A-ZÁÉÍÓÚÑ][\p{L}]+)*/gu, '@').toLowerCase().replace(/[^\p{L}#§@+×:−÷%=]+/gu, ' ').trim();
const kindOf = (value) => (typeof value === 'string' ? value.split(':')[0] : Array.isArray(value) ? kindOf(value[0]) : value && typeof value === 'object' ? Object.keys(value)[0] : '');
const pictureOf = (q) => kindOf(q.img) || kindOf(q.oi) || kindOf(q.li) || (q.map ? 'map' : '') || (q.snd ? 'snd' : '');
/** Cómo de grandes son los números (9 − 5 no se parece a 504 − 187) y qué se hace con ellos. */
const sizesOf = (q) => (String(q.q).match(/\d+/g) ?? []).map((n) => Math.min(4, n.length)).join('');
const signsOf = (q) => (String(q.q).match(/[+−×:=/]| por ciento|%|°/g) ?? []).join('');
/** Una con sonido no puede ser la parecida de otra (`snd`): quizá no se pueda oír. «Completa: …», «Adivina…» y «Escucha: …» tienen siempre el mismo molde y cada una es de una cosa. */
const isLoose = (q) => /^(completa|adivina|escucha)/i.test(tidy(q.q));

export function readQuestions(content = CONTENT) {
  return FOLDERS.flatMap((folder) => (existsSync(join(content, folder)) ? readdirSync(join(content, folder)) : []).filter((file) => file.endsWith('.json')).sort().flatMap((file) => {
    const { id = file.replace('.json', ''), questions } = JSON.parse(readFileSync(join(content, folder, file), 'utf8'));
    return questions.map((q) => ({ ...q, pack: id }));
  }));
}

/** @param {object[]} all readQuestions() @returns {(q: object) => Array<{ q: object, tier: number, score: number }>} las parecidas de una, de más a menos */
export function createFinder(all) {
  const packs = new Map();
  for (const q of all) (packs.get(q.pack) ?? packs.set(q.pack, { questions: [], seen: new Map(), found: new Map() }).get(q.pack)).questions.push(q);
  const info = new Map(), count = (map, keys) => { for (const key of keys) map.set(key, (map.get(key) ?? 0) + 1); };
  for (const { questions, seen, found } of packs.values()) {
    for (const q of questions) {
      const weights = new Map(), add = (text, n) => { for (const w of wordsOf(text)) weights.set(w, (weights.get(w) ?? 0) + n); };
      add(q.q, 1); add(rightText(q), 1.5); add(q.x, 0.35);
      const core = new Set([...wordsOf(q.q), ...wordsOf(rightText(q))]);
      info.set(q, { weights, core, mold: moldOf(q), picture: pictureOf(q), asked: tidy(q.q), right: tidy(rightText(q)), sizes: sizesOf(q), signs: signsOf(q) });
      count(seen, weights.keys()); count(found, core);
    }
    for (const q of questions) {
      const { weights } = info.get(q);
      let norm = 0;
      for (const [w, n] of weights) { const value = n * Math.log(questions.length / seen.get(w)); weights.set(w, value); norm += value * value; }
      info.get(q).norm = Math.sqrt(norm) || 1;
    }
  }
  const closeness = (a, b) => { let sum = 0; const [few, many] = a.weights.size < b.weights.size ? [a, b] : [b, a]; for (const [w, n] of few.weights) sum += n * (many.weights.get(w) ?? 0); return sum / (a.norm * b.norm); };
  const no = new Set(REJECTED.flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`]));

  return function similar(q) {
    const { questions, found } = packs.get(q.pack), a = info.get(q), out = [];
    if (isLoose(q)) return out;
    for (const other of questions) {
      if (other === q || other.d > q.d || other.snd || isLoose(other) || no.has(`${q.id} ${other.id}`)) continue;
      const b = info.get(other);
      if (a.asked === b.asked && a.right === b.right) continue;                       // es la misma, con otro dibujo o en otro formato
      const slots = (a.mold.match(/[#§@]/g) ?? []).length, letters = a.mold.replace(/[#§@ ]/g, '').length;
      const twin = a.mold === b.mold && a.picture === b.picture && letters >= 6 && (slots > 0 || (a.picture && b.picture)) && a.signs === b.signs;
      let tier = twin ? (a.sizes === b.sizes ? 3 : 2.5) : 0;
      if (!tier && !ONLY_TWINS.has(q.pack)) {
        const shared = [...a.core].filter((w) => b.core.has(w));
        if (shared.length >= 2 && shared.some((w) => found.get(w) <= questions.length * 0.02) && !(MATHS.has(q.pack) && a.signs !== b.signs) && closeness(a, b) >= 0.45) tier = 2;
      }
      if (tier) out.push({ q: other, tier, score: tier + closeness(a, b) - (other.d !== q.d ? 0.15 : 0) });
    }
    return out.sort((x, y) => y.score - x.score || (x.q.id < y.q.id ? -1 : 1));
  };
}

/** @returns {{ v: 1, similar: Record<string, string[]> }} */
export function buildSimilar(all = readQuestions()) {
  const find = createFinder(all), similar = {};
  for (const q of all) {
    const ids = find(q).slice(0, MAX).map((one) => one.q.id);
    if (ids.length) similar[q.id] = ids;
  }
  return { v: 1, similar };
}
const toText = ({ v, similar }) => `{"v":${v},"similar":{\n${Object.entries(similar).map(([id, ids]) => `${JSON.stringify(id)}:${JSON.stringify(ids)}`).join(',\n')}\n}}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), after = (name, usual) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) || usual : usual);
  const all = readQuestions(), built = buildSimilar(all), text = toText(built), ids = Object.keys(built.similar);
  if (args.includes('--sample')) {
    const byId = new Map(all.map((q) => [q.id, q])), show = (q) => `[${q.id} d${q.d} ${q.t}${pictureOf(q) ? ` ${pictureOf(q)}` : ''}] ${q.q} => ${rightText(q).slice(0, 60)}`;
    let seed = after('--seed', 11);
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 1; i <= after('--sample', 100); i += 1) {
      const id = ids[Math.floor(random() * ids.length)], other = built.similar[id][Math.floor(random() * built.similar[id].length)];
      console.log(`${i}. ${show(byId.get(id))}\n   ${show(byId.get(other))}`);
    }
  } else if (args.includes('--check')) {
    const same = existsSync(OUT) && readFileSync(OUT, 'utf8') === text;
    console.log(same ? 'content/parecidas.json está al día.' : 'content/parecidas.json NO está al día: node tools/similar-questions.mjs');
    process.exitCode = same ? 0 : 1;
  } else {
    writeFileSync(OUT, text);
    console.log(`${ids.length} de ${all.length} preguntas tienen parecida (${Math.round((100 * ids.length) / all.length)} %). ${Math.round(text.length / 1024)} KB.`);
  }
}
