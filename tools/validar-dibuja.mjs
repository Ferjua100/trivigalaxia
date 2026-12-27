#!/usr/bin/env node
// Valida las palabras de «Dibuja y adivina» (content/dibuja, docs/DIBUJA.md) y enseña cómo están repartidas.
//   node tools/validar-dibuja.mjs             errores, avisos y el reparto por tema, tipo de casilla, curso, dificultad y materia
//   node tools/validar-dibuja.mjs --short     solo los errores y los avisos
//   node tools/validar-dibuja.mjs --near      además, las parejas que se parecen mucho y qué se contesta a cada una: para decidir si merecen un «¡Casi!»
//   node tools/validar-dibuja.mjs --try gato gaot [--english | --both]   qué se contesta si se dibuja un gato y alguien escribe «gaot»
//   --strict   sale con código 1 también si hay avisos (sin él, solo si hay errores)
//
// LOS ARCHIVOS. Una palabra por línea. Las lee solo el servidor: no se sirven a nadie, porque son las respuestas.
//   palabras.json   { themes: [{ id, name, clue, type }], words }   las de siempre. `type`: el tipo de casilla del tema (TYPES, en shared/clasicos/dibuja/opciones.js)
//   clase.json      { subjects: [{ id, name, clue }], words }       las que solo salen en la versión de clase. Una materia es todo lo que lleva su `m`, de los dos archivos
//   ingles.json     { words }                                       { w: en inglés, es: [en español, la primera se enseña], … }
//   otras.json      { words, english }                              palabras de verdad que se parecen a una del banco: para no confundirlas. No salen nunca
//
// UNA PALABRA. w: bien escrita y sin artículo · t: tema · k: tipo de casilla, si no es el de su tema · d: dificultad para dibujarla y adivinarla (1 fácil, 2 normal, 3 difícil) ·
// c: desde qué curso se conoce · ok: otras respuestas que valen (sinónimos y palabras de América) · casi: cercanas, «¡Caliente!» (se escribe una vez y vale en los dos sentidos) ·
// m: materias · q: 1, no se enseña a los demás si alguien la escribe, porque se usa para meterse con alguien.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { TYPE_IDS } from '../shared/clasicos/dibuja/opciones.js';
import { WORD_LIMITS, distance, judge, plain, sound, wordIndex, wordProblem } from '../shared/clasicos/dibuja/adivinar.js';
import { findAnswerProfanity, findBadWord, findProfanity } from '../server/lib/profanity.js';

const HOME = join(dirname(fileURLToPath(import.meta.url)), '../content/dibuja');
/** Cuántas tiene que haber. `deck`: tarjetas de cada tipo que ya se conocen en 1.º (se reparten 20 en una partida, y tiene que haber para la revancha). */
export const GOALS = Object.freeze({ words: { min: 1500, max: 2000 }, perSubject: 40, english: 350, deck: 60, deckEasy: 30, englishFirst: 60 });
const DIFFICULTY = { 1: 'fácil', 2: 'normal', 3: 'difícil' }, GRADES = [1, 2, 3, 4, 5, 6];

// ═════════════════════════ Lo que no sale ═════════════════════════
/** `any`: ni sola ni dentro de una expresión · `alone`: sola, no; dentro de otra cosa puede valer («perro salchicha», «pico picapinos»). */
export const OUT = Object.freeze({
  'armas y violencia': {
    any: 'pistola escopeta rifle ametralladora revolver bala espada sable puñal navaja cuchillo hacha lanza ballesta cañon bomba granada misil dinamita petardo latigo tirachinas guerra batalla soldado tanque militar boxeo boxeador esgrima pelea pegar matar morir muerto muerte sangre herida ataud tumba lapida cementerio calavera zombi horca ahorcado guillotina veneno carcel preso presa ladron ladrona esposas incendio inundacion naufrago',
    alone: 'arco flechas',
  },
  'cuerpo y baño': { any: 'culo trasero pene pito teta tetas pecho pechos vulva vater retrete inodoro orinal caca pis pipi pedo eructo moco mocos sujetador bragas calzoncillos tanga bikini biquini bañador desnudo desnuda beso besar novio novia condon regla', alone: '' },
  'doble sentido': {
    any: 'chorizo morcilla pepino calabacin berenjena esparrago nabo higo almeja mejillon papaya paja rabo capullo polvo raja chupar coger correrse cojin bicho chocho polla porra mariquita perra zorra cachucha callampa choclo cuca concha bollo tortillera',
    alone: 'salchicha cola pico cuerno cuernos bolas huevos goma pelotas tirarse montar',
  },
  'meterse con alguien': { any: 'gordo gorda flaco flaca feo fea calvo calva enano enana tonto tonta loco loca chivato chivata gafotas pecas piojo piojos cojo coja sordo sorda jorobado viejo vieja pobre mendigo vago vaga cerdita muletas', alone: 'ciego ciega aparato silla-de-ruedas' },
  'personas y pueblos': { any: 'indio india indios esquimal chino gitano gitana moro mora negrito africano africana torero torera corrida', alone: 'china negro negra mexicano' },
  'religión': { any: 'dios jesus virgen angel demonio diablo infierno cura monja pontifice obispo cruz rezar biblia coran buda misa santo santa', alone: '' },
  'marcas, personajes y gente real': {
    any: 'lego playmobil barbie nintendo mario sonic disney mickey minnie elsa pikachu pokemon superman batman spiderman hulk potter peppa doraemon simpson nocilla nutella oreo cocacola fanta iphone ipad google youtube whatsapp tiktok messi cristiano ferrari vespa ikea nike adidas fortnite minecraft roblox caperucita pinocho blancanieves cenicienta rapunzel aladdin peter-pan shrek dracula frankenstein',
    alone: '',
  },
});
/** Se han mirado y se quedan. Con su porqué: si alguien se lo vuelve a preguntar, aquí está la respuesta. */
export const ALLOWED = Object.freeze({
  mora: 'la fruta', regla: 'la de medir', 'pez espada': 'el pez', 'Gran Muralla china': 'el monumento', 'caja china': 'el instrumento', 'gallinita ciega': 'el juego de siempre',
  'sudar la gota gorda': 'la frase hecha', capullo: 'solo para acertar «crisálida»: nunca se enseña',
  puerco: 'solo para acertar «cerdo»: nunca se enseña',
});
const listOf = (text) => text.split(' ').filter(Boolean).map((w) => w.replaceAll('-', ' '));
const OUT_ANY = new Map(Object.entries(OUT).flatMap(([why, { any }]) => listOf(any).map((w) => [w, why])));
const OUT_ALONE = new Map(Object.entries(OUT).flatMap(([why, { alone }]) => listOf(alone).map((w) => [w, why])));
/** ¿Por qué no puede salir? null: puede. @param {string} w */
export function outReason(w) {
  if (ALLOWED[w]) return null;
  const text = plain(w);
  return OUT_ANY.get(text) ?? OUT_ALONE.get(text) ?? text.split(' ').map((part) => OUT_ANY.get(part)).find(Boolean) ?? null;
}

// ═════════════════════════ Leer ═════════════════════════
const read = (dir, file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
/** Los cuatro archivos y los dos índices. Es lo mismo que hace el servidor al arrancar. */
export function readBank(dir = HOME) {
  const fun = read(dir, 'palabras.json'), school = read(dir, 'clase.json'), english = read(dir, 'ingles.json'), others = read(dir, 'otras.json');
  const spanish = wordIndex({ words: [...fun.words, ...school.words], others: others.words });
  return { fun, school, english, others, index: { es: spanish, en: wordIndex({ words: english.words, others: others.english, lang: 'en', spanish }) } };
}
/** El tipo de casilla de una palabra. */
export const typeOf = (word, themes) => word.k ?? themes.find((t) => t.id === word.t)?.type ?? null;
/** Las palabras de una materia, de los dos archivos. */
export const ofSubject = ({ fun, school }, id) => [...fun.words, ...school.words].filter((e) => e.m?.includes(id));

// ═════════════════════════ La forma ═════════════════════════
const ARTICLE = { es: /^(el|la|los|las|un|una|unos|unas) /i, en: /^(a|an|the) /i };
/** Qué puede llevar una palabra en cada archivo. */
const KEYS = { fun: ['w', 't', 'k', 'd', 'c', 'ok', 'casi', 'm', 'q'], school: ['w', 'd', 'c', 'ok', 'casi', 'm', 'q'], english: ['w', 'es', 't', 'k', 'd', 'c', 'ok', 'casi', 'q'] };
const isList = (x) => Array.isArray(x) && x.length > 0 && x.every((s) => typeof s === 'string' && s !== '' && s === s.trim() && !/\s{2}/.test(s) && s === s.normalize('NFC'));
export function checkShape({ fun, school, english, others }) {
  const errors = [], warnings = [], themes = new Set(fun.themes.map((t) => t.id)), subjects = new Set(school.subjects.map((s) => s.id));
  for (const list of [fun.themes, school.subjects]) if (new Set(list.map((t) => t.id)).size !== list.length) errors.push('hay dos temas con el mismo id');
  for (const { id, name, clue } of [...fun.themes, ...school.subjects]) if (!/^[a-z0-9-]{1,40}$/.test(id) || !name || !clue) errors.push(`tema «${id}»: le falta algo`);
  for (const { id, type } of fun.themes) if (!TYPE_IDS.includes(type)) errors.push(`tema «${id}»: «${type}» no es un tipo de casilla`);
  for (const [from, words] of Object.entries({ fun: fun.words, school: school.words, english: english.words })) for (const e of words) {
    const bad = (text) => errors.push(`${e.w}: ${text}`), lang = from === 'english' ? 'en' : 'es';
    if (!isList([e.w])) { errors.push(`${JSON.stringify(e.w)}: no es un texto limpio`); continue; }
    const extra = Object.keys(e).filter((k) => !KEYS[from].includes(k));
    if (extra.length) bad(`no se sabe qué es ${extra.join(', ')}`);
    if (![1, 2, 3].includes(e.d)) bad('la dificultad va de 1 a 3');
    if (!GRADES.includes(e.c)) bad('el curso va de 1 a 6');
    if (from !== 'school' && !themes.has(e.t)) bad(`el tema «${e.t}» no existe`);
    if (e.k !== undefined && !TYPE_IDS.includes(e.k)) bad(`«${e.k}» no es un tipo de casilla`);
    if (e.k !== undefined && fun.themes.find((t) => t.id === e.t)?.type === e.k) warnings.push(`${e.w}: sobra «k», ya es el tipo de su tema`);
    if (e.q !== undefined && e.q !== 1) bad('«q» solo puede ser 1');
    for (const key of ['ok', 'casi', 'm', 'es']) if (e[key] !== undefined && !isList(e[key])) bad(`«${key}» no es una lista de textos limpios`);
    if (from === 'school' && !e.m) bad('le falta la materia');
    if (from === 'english' && !e.es) bad('le falta cómo se dice en español');
    for (const m of e.m ?? []) if (!subjects.has(m)) bad(`la materia «${m}» no existe`);
    if (ARTICLE[lang].test(e.w)) bad('va sin artículo');
    if (/\.$|[«»"¡!¿?]/.test(e.w)) bad('va sin signos');
    if ([...e.w].length > WORD_LIMITS.letters + 2) bad(`es muy larga para la tarjeta (${[...e.w].length} letras)`);
    if (lang === 'es' && wordProblem(e.w) === 'signs') bad('lleva un signo que no se puede escribir');
    for (const key of ['ok', 'casi']) for (const text of e[key] ?? []) if ([...text].length < 2) bad(`«${text}» en «${key}» no es una palabra: ¿una marca en mal sitio?`);
    const mine = [e.w, ...(e.ok ?? [])].map(plain);
    if (new Set(mine).size !== mine.length) warnings.push(`${e.w}: «${mine.find((s, i) => mine.indexOf(s) !== i)}» está dos veces en lo que vale`);
    for (const near of e.casi ?? []) if (mine.includes(plain(near))) bad(`«${near}» no puede valer y ser solo cercana`);
    for (const text of [e.w, ...(e.ok ?? []), ...(e.casi ?? []), ...(e.es ?? [])]) if (plain(text).length > 60) bad(`«${text}» es más largo de lo que se lee de un intento`);
  }
  for (const [name, list] of Object.entries({ words: others.words, english: others.english })) if (!isList(list)) errors.push(`otras.json: «${name}» no es una lista de palabras`);
  return { errors, warnings };
}

// ═════════════════════════ Repetidas ═════════════════════════
export function checkRepeats({ fun, school, english, others, index }) {
  const errors = [], warnings = [];
  for (const list of [[...fun.words, ...school.words], english.words]) {
    const seen = new Map();
    // «sábana» y «sabana» son dos palabras: solo cambia la tilde, y cada una vale por la otra.
    for (const e of list) { const key = e.w.toLowerCase(); if (seen.has(key)) errors.push(`${e.w}: está dos veces`); else seen.set(key, e); }
    // En singular y en plural: la misma palabra con otra ropa.
    const loose = new Map();
    for (const e of list) { const key = plain(e.w).split(' ').map((w) => w.replace(/(es|s)$/, '')).join(' '); if (loose.has(key) && plain(loose.get(key).w) !== plain(e.w)) warnings.push(`${e.w}: casi igual que «${loose.get(key).w}»`); else loose.set(key, e); }
  }
  for (const [lang, words] of [['es', others.words], ['en', others.english]]) {
    const seen = new Set(), again = words.filter((w) => seen.size === seen.add(plain(w)).size), inside = words.filter((w) => index[lang].find(w));
    if (again.length) warnings.push(`otras.json: repetidas: ${again.join(', ')}`);
    if (inside.length) warnings.push(`otras.json: ya están en el banco, sobran: ${inside.join(', ')}`);
  }
  return { errors, warnings };
}

// ═════════════════════════ Lo que no puede salir ═════════════════════════
export function checkContent({ fun, school, english }) {
  const errors = [], warnings = [], swear = (text) => findProfanity(text) || findAnswerProfanity(text) || findBadWord(text);
  for (const e of [...fun.words, ...school.words]) { const why = outReason(e.w); if (why) errors.push(`${e.w}: no puede salir (${why})`); }
  for (const e of english.words) for (const text of e.es) { const why = outReason(text); if (why) errors.push(`${e.w} (${text}): no puede salir (${why})`); }
  for (const e of [...fun.words, ...school.words, ...english.words]) {
    for (const text of [e.w, ...(e.es ?? [])]) if (swear(text)) errors.push(`${e.w}: el filtro del juego no deja escribir «${text}»`);
    for (const text of e.ok ?? []) if (swear(text) && !ALLOWED[text]) warnings.push(`${e.w}: el filtro del juego no deja escribir «${text}»`);
  }
  // Lo que se usa para meterse con alguien tampoco se enseña dentro de otra cosa.
  const quiet = new Set(fun.words.filter((e) => e.q).flatMap((e) => [e.w, ...(e.ok ?? [])]).filter((w) => !w.includes(' ')).map(plain));
  for (const e of fun.words) if (!e.q && e.w.includes(' ') && plain(e.w).split(' ').some((x) => quiet.has(x))) errors.push(`${e.w}: le falta «q», porque lleva una palabra que lo tiene`);
  return { errors, warnings };
}

// ═════════════════════════ Que acierte quien acierta, y solo quien acierta ═════════════════════════
const oneWord = (words, lang) => words.flatMap((e) => [e.w, ...(e.ok ?? [])].filter((text) => !plain(text).includes(' ')).map((text) => ({ e, text, core: plain(text), heard: sound(text, lang) })));
const bits = (s) => { let m = 0; for (const c of s) { const i = c === 'ñ' || c === 'N' ? 26 : c.toLowerCase().charCodeAt(0) - 97; if (i >= 0 && i < 27) m |= 1 << i; } return m; };
const count = (x) => { let n = 0; for (let y = x; y; y &= y - 1) n++; return n; };
/** Las parejas de palabras sueltas de entradas distintas que están a una o dos letras, tal como se escriben o tal como suenan. */
export function lookalikes(words, lang, max = 2) {
  const all = oneWord(words, lang).map((x) => ({ ...x, a: bits(x.core), b: bits(x.heard) })).sort((x, y) => x.core.length - y.core.length), out = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && all[j].core.length - all[i].core.length <= max + 1; j++) {
    const x = all[i], y = all[j], limit = Math.min(x.core.length, y.core.length) <= 7 ? 1 : max;
    if (x.e === y.e || Math.min(count(x.a ^ y.a), count(x.b ^ y.b)) > 2 * limit) continue;
    const n = Math.min(distance(x.core, y.core, limit), distance(x.heard, y.heard, limit));
    if (n <= limit) out.push([x, y, n]);
  }
  return out;
}
/** Respuestas que valen para dos dibujos distintos, y a propósito: «regadera» riega y, en América, también es la ducha. */
export function shared({ fun, school, english, index }) {
  const out = [];
  for (const [lang, words] of [['es', [...fun.words, ...school.words]], ['en', english.words]]) {
    const main = new Map(words.map((e) => [plain(e.w), e]));
    for (const e of words) for (const text of e.ok ?? []) { const other = main.get(plain(text)); if (other && other !== e) out.push({ lang, e, text, other, back: judge(other, e.w, index[lang]).verdict }); }
  }
  return out;
}
export function checkAnswers({ fun, school, english, index }) {
  const errors = [], warnings = [], all = [...fun.words, ...school.words];
  for (const [lang, words] of [['es', all], ['en', english.words]]) {
    for (const e of words) {
      const ask = (text) => judge(e, text, index[lang]);
      for (const text of [e.w, ...(e.ok ?? [])]) if (ask(text).verdict !== 'right') errors.push(`${e.w}: no da por buena «${text}»`);
      for (const text of e.casi ?? []) { const { verdict } = ask(text); if (verdict !== 'near' && verdict !== 'part') errors.push(`${e.w}: «${text}» tendría que ser «¡Casi!» y da ${verdict}`); }
      if (lang === 'es' && ask(plain(e.w).toUpperCase()).verdict !== 'right') errors.push(`${e.w}: sin tildes y en mayúsculas no vale`);
    }
    // Dos palabras distintas que se parecen: ninguna puede valer por la otra como si fuera una falta. Sí, si lo dice su `ok` o es su plural ('same').
    for (const [x, y] of lookalikes(words, lang)) for (const [mine, typed] of [[x, y], [y, x]]) {
      const { verdict, why } = judge(mine.e, typed.text, index[lang]);
      if (verdict === 'right' && why !== 'same') errors.push(`${mine.e.w}: daría por buena «${typed.text}», que es otra (${typed.e.w})`);
    }
  }
  // En inglés, la palabra en español se nota: «lang» si hay que decirla en inglés, y vale si se puede contestar en los dos idiomas.
  for (const e of english.words) for (const text of e.es) {
    const only = judge(e, text, index.en).verdict, both = judge(e, text, index.en, { both: true }).verdict;
    if (both !== 'right') errors.push(`${e.w}: en los dos idiomas, no da por buena «${text}»`);
    if (only !== 'lang' && only !== 'right') errors.push(`${e.w}: «${text}» tendría que decir «Ahora, en inglés» y da ${only}`);
  }
  return { errors, warnings };
}

// ═════════════════════════ El reparto ═════════════════════════
const tally = (list, keys, of) => keys.map((key) => list.filter((e) => of(e) === key).length);
export function checkSpread({ fun, school, english }) {
  const errors = [], warnings = [], total = fun.words.length;
  if (total < GOALS.words.min || total > GOALS.words.max) errors.push(`hay ${total} palabras: tienen que ser entre ${GOALS.words.min} y ${GOALS.words.max}`);
  for (const type of TYPE_IDS) {
    const first = fun.words.filter((e) => e.c === 1 && typeOf(e, fun.themes) === type), easy = first.filter((e) => e.d === 1).length;
    if (first.length < GOALS.deck) errors.push(`tipo «${type}»: en 1.º solo hay ${first.length} tarjetas`);
    if (easy < GOALS.deckEasy) warnings.push(`tipo «${type}»: en 1.º solo hay ${easy} fáciles`);
  }
  for (const s of school.subjects) { const n = ofSubject({ fun, school }, s.id).length; if (n < GOALS.perSubject) errors.push(`materia «${s.name}»: hay ${n} y tienen que ser ${GOALS.perSubject}`); }
  if (english.words.length < GOALS.english) errors.push(`en inglés hay ${english.words.length}: tienen que ser ${GOALS.english}`);
  if (english.words.filter((e) => e.c === 1).length < GOALS.englishFirst) warnings.push('en inglés hay muy pocas para 1.º');
  return { errors, warnings };
}
function table(title, head, rows) {
  const wide = Math.max(title.length, ...rows.map(([name]) => [...name].length)) + 2, cell = (x) => String(x || '·').padStart(8);
  const line = (name, cells) => `  ${name}${' '.repeat(wide - [...name].length)}${cells.map(cell).join('')}`;
  return [line(title, [...head, 'total']), ...rows.map(([name, cells]) => line(name, [...cells, cells.reduce((a, b) => a + b, 0)]))].join('\n');
}
export function spread({ fun, school, english }) {
  const d = Object.values(DIFFICULTY), c = GRADES.map((g) => `${g}.º`), byD = (list) => tally(list, [1, 2, 3], (e) => e.d), byC = (list) => tally(list, GRADES, (e) => e.c);
  const type = (id) => fun.words.filter((e) => typeOf(e, fun.themes) === id), subject = (id) => ofSubject({ fun, school }, id);
  return [
    table('Por tema', [...d, ...c], [...fun.themes.map((t) => { const list = fun.words.filter((e) => e.t === t.id); return [t.name, [...byD(list), ...byC(list)]]; })]).replace(/\d+$/gm, (n) => (n === 'total' ? n : String(n / 2).padStart(n.length))),
    table('Por tipo de casilla', d, TYPE_IDS.map((id) => [id, byD(type(id))])),
    table('Ya se conocen en…', c, TYPE_IDS.map((id) => [id, GRADES.map((g) => type(id).filter((e) => e.c <= g).length)])).split('\n').map((l) => l.slice(0, -8)).join('\n'),
    table('Por materia', c, school.subjects.map((s) => [s.name, byC(subject(s.id))])),
    table('En inglés', c, [['nuevas en cada curso', byC(english.words)], ['fáciles', byC(english.words.filter((e) => e.d === 1))]]),
  ].join('\n\n');
}

// ═════════════════════════ Todo junto ═════════════════════════
export const CHECKS = Object.freeze({ checkShape, checkRepeats, checkContent, checkAnswers, checkSpread });
export function checkBank(bank) {
  const out = { errors: [], warnings: [] };
  for (const check of Object.values(CHECKS)) { const { errors, warnings } = check(bank); out.errors.push(...errors); out.warnings.push(...warnings); if (check === checkShape && errors.length) break; }
  return out;
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { short: { type: 'boolean' }, near: { type: 'boolean' }, strict: { type: 'boolean' }, try: { type: 'boolean' }, english: { type: 'boolean' }, both: { type: 'boolean' } } });
  const bank = readBank();
  if (values.try) {
    const [w, text = ''] = positionals, index = bank.index[values.english || values.both ? 'en' : 'es'], entry = index.find(w ?? ''), swear = (x) => Boolean(findProfanity(x));
    const { verdict, why, word } = judge(entry ?? { w: w ?? '' }, text, index, { both: values.both, rude: swear });
    console.log(`${entry ? JSON.stringify(entry) : `«${w}» no está en el banco: se compara solo con lo escrito`}\n«${text}» → ${verdict} (${why}) · los demás ven: ${word ?? '«lo está intentando»'}`);
    return;
  }
  const { errors, warnings } = checkBank(bank), both = shared(bank);
  if (!values.short) console.log(`${spread(bank)}\n`);
  if (values.near) {
    for (const lang of ['es', 'en']) {
      const words = lang === 'es' ? [...bank.fun.words, ...bank.school.words] : bank.english.words, pairs = lookalikes(words, lang), verdict = (a, b) => judge(a.e, b.text, bank.index[lang]).verdict;
      console.log(`Se parecen (${lang}): ${pairs.length}\n${pairs.map(([a, b]) => `  ${a.text}${a.text === a.e.w ? '' : ` (${a.e.w})`} · ${b.text}${b.text === b.e.w ? '' : ` (${b.e.w})`} → ${verdict(a, b)} / ${verdict(b, a)}`).join('\n')}\n`);
    }
    console.log(`Valen para dos dibujos: ${both.length}\n${both.map(({ e, text, other, back }) => `  «${text}» vale por «${e.w}» y también es «${other.w}» (al revés: ${back})`).join('\n')}\n`);
  }
  for (const text of errors) console.log(`ERROR  ${text}`);
  for (const text of warnings) console.log(`aviso  ${text}`);
  const { fun, school, english, others } = bank;
  console.log(`${fun.words.length} palabras, ${school.words.length} más de clase y ${english.words.length} en inglés · ${others.words.length + others.english.length} que no hay que confundir · ${both.length} respuestas valen para dos · ${errors.length} errores, ${warnings.length} avisos`);
  if (errors.length || (values.strict && warnings.length)) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
