// Clásicos · DIBUJA Y ADIVINA: saber si han acertado, qué pistas se dan y qué se enseña a los demás de lo que alguien escribe (docs/DIBUJA.md).
//
// Funciones PURAS y sin un solo import. NI UNA PALABRA DEL BANCO aquí dentro: esta carpeta la puede leer cualquiera, y las palabras (content/dibuja/) solo las lee el
// servidor, que es quien decide. El azar entra como parámetro: `rnd()` da un número de 0 a 1 (sin llegar a 1).
//
//   wordIndex                          el banco, preparado para buscar en él. Una vez, al arrancar
//   judge · REPLIES                    ¿es esa? y qué se le contesta
//   plain · sound · distance           cómo se limpia lo escrito, cómo suena y a cuántas letras está de otra cosa
//   mask · hintOrder · hintLimit       las letras que se destapan, sin regalarla
//   choices                            elegir entre cuatro, para quien todavía no escribe
//   WORD_LIMITS · wordProblem          ¿vale esta palabra para la lista del profe?
//
// UNA ENTRADA DEL BANCO: { w, ok?, casi?, q?, es? }
//   w      lo que se enseña a quien dibuja, bien escrito y sin artículo      ok     otras respuestas que también valen
//   casi   cercanas: no es esa, pero «¡Caliente!»      q: 1   no se enseña a los demás: se usa para meterse con alguien      es     solo en inglés: cómo se dice en español
//
// QUÉ SE PERDONA. Tildes, mayúsculas, signos, espacios y artículos; el plural; que suene igual (b/v, h, g/j, ll/y, c/z/s, qu/k, ñ escrita n); y letras cambiadas, de más, de
// menos o bailadas, según lo larga que sea la palabra. QUÉ NO: que lo escrito sea OTRA palabra de verdad (casa y caza, pata y pato). Para eso están el banco y content/dibuja/otras.json.

/** Lo que se lee de un intento, como mucho. Nadie tarda en adivinar por esto, y así un texto enorme no hace trabajar al servidor. */
const READ = 60, READ_WORDS = 12;
const set = (words) => new Set(words.split(' '));

// ═════════════════════════ Limpiar lo escrito ═════════════════════════
/** Minúsculas, sin tildes ni signos y con un espacio entre palabras. La ñ se queda: caña y cana no son lo mismo. */
export function plain(text) {
  return String(text ?? '').slice(0, 200).normalize('NFC').toLowerCase().replaceAll('ñ', '\u0001').normalize('NFD').replace(/\p{M}+/gu, '').replaceAll('\u0001', 'ñ')
    .replace(/['’`´]+/g, '').replace(/([a-zñ])\1{2,}/g, '$1$1').replace(/[^a-z0-9ñ]+/g, ' ').trim();
}

/** Cómo suena en español una palabra ya limpia: dos que suenan igual dan lo mismo. N es la ñ, C la ch, R la erre fuerte. */
function soundEs(word) {
  return word
    .replace(/ñ|n[iy](?=[aeou])/g, 'N').replace(/ch|sh/g, 'C').replace(/ph/g, 'f')
    .replace(/^p(?=[st])/, '').replace(/^x|x(?![aeiou])/g, 's').replace(/x/g, 'ks')
    .replace(/(^|[aeiou])h?ue|w(?=[ei])/g, (m, before) => (m === 'w' ? 'G' : `${before}Ge`)).replace(/w/g, 'gu').replace(/gu(?=[ei])/g, 'G').replace(/g(?=[ei])/g, 'j').replace(/G/g, 'g')
    .replace(/^h?i(?=[aeou])|ll/g, 'y').replace(/h/g, '').replace(/[qc]u(?=[ei])|q/g, 'k').replace(/([aeou])i(?=[aeou])/g, '$1y').replace(/y(?![aeiou])/g, 'i')
    .replace(/c(?=[ei])|z/g, 's').replace(/c/g, 'k').replace(/v/g, 'b').replace(/n(?=[bpm])/g, 'm').replace(/m$/, 'n')
    .replace(/^r+|rr+/g, 'R').replace(/([nls])r/g, '$1R').replace(/(.)\1+/g, '$1');
}
/** «Moxila» y «coxe»: con x por ch, como en los mensajes. Y «taxi» sigue siendo taxi, que se miran las dos. */
const likeCh = (word) => (/[aeiou]x[aeiou]/.test(word) ? word.replace(/([aeiou])x(?=[aeiou])/g, '$1ch') : null);
/** Y en inglés: solo lo que más se confunde al escribirlo (ph/f, ck/k, b/v, letras dobles, la e muda, kn-, wh-). */
function soundEn(word) {
  return word
    .replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/^wh/, 'w').replace(/ph/g, 'f').replace(/tch|ch/g, 'C').replace(/sh/g, 'S').replace(/ck/g, 'k').replace(/gh(?=t)/g, '').replace(/mb$/, 'm')
    .replace(/qu/g, 'kw').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/v/g, 'b').replace(/y(?![aeiou])/g, 'i')
    .replace(/(.)\1+/g, '$1').replace(/^(.{2,}[^aeio])e$/, '$1');
}
/** Sin la marca del plural. Se quitan eses y es del final: «tomates» y «tomate», «flores» y «flor», «lápices» y «lápiz» acaban igual. */
const trimEs = (s) => { let out = s; while (out.length > 3 && /[se]$/.test(out)) out = out.slice(0, -1); return out; };
const ODD = Object.freeze({ mice: 'mouse', feet: 'foot', teeth: 'tooth', children: 'child', men: 'man', women: 'woman', geese: 'goose', people: 'person', leaves: 'leaf', knives: 'knife', wolves: 'wolf', scarves: 'scarf', loaves: 'loaf', shelves: 'shelf' });
function singularEn(word) {
  if (Object.prototype.hasOwnProperty.call(ODD, word)) return ODD[word];
  if (word.length <= 3 || !word.endsWith('s') || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  return /(s|x|z|ch|sh|o)es$/.test(word) ? word.slice(0, -2) : word.slice(0, -1);
}

/** De cada forma, su infinitivo: «jugar juego juega» son la misma. */
const verbs = (text) => new Map(text.split('|').flatMap((row) => { const forms = row.split(' '); return forms.map((form) => [form, forms[0]]); }));

const LANGS = {
  es: {
    lead: /^(?:(?:pues|eh+|ah+|oh+|uy|ya se|lo se|creo|puede ser|puede que sea|a lo mejor|quizas?|me parece|parece|sera|seria|sea|es|son|esto|eso|que|hay|yo digo|como|un|una|uno|unos|unas|el|la|los|las|mi) )+/,
    weak: set('a al la el los las lo de del en con y e un una uno unos unas por para su sus se me nos le que mi tu'),
    light: set('hacer hacerse tener estar dar darse ser ir irse poner ponerse jugar tocar montar echar decir pasar llevar forma cosa cosas sin no mas muy como dos tres'),
    loose: set('forma'), of: set('de con'), link: set('de del con en a al el la los las un una unos unas para por sin que'),
    holder: set('plato bol cuenco taza vaso bolsa caja bote lata tarro frasco botella paquete trozo trocito cacho pedazo rodaja raja barra racimo monton cesta rollo par dibujo foto cara'),
    filler: set('grande grandes grandote grandota pequeño pequeña pequeños pequeñas pequeñito pequeñita chico chica chiquito chiquita enorme bonito bonita bonitos bonitas rojo roja azul verde amarillo amarilla negro negra blanco blanca marron morado morada gris normal muy ahi asi dos tres cuatro mucho mucha muchos muchas varios varias todo toda todos todas otro otra'),
    who: set('niño niña niños niñas persona personas alguien gente señor señora hombre mujer chico chica muñeco esta estan estar estoy'),
    helper: verbs('jugar juego juega juegan jugando|tener tengo tiene tienen teniendo|hacer hago hace hacen haciendo|tocar toco toca tocan tocando|estar estoy esta estan|ser soy es son|ir irse voy va van yendo|dar doy da dan dando|llevar lleva llevan'),
    digits: ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'],
    sound: soundEs, root: (word) => trimEs(word.replace(/z$/, 's').replace(/ces$/, 'ses')), soundRoot: (word) => trimEs(soundEs(word)),
  },
  en: {
    lead: /^(?:(?:i think|maybe|its|it is|is it|it|is|this is|thats|that is|this|he is|she is|hes|shes|they are|a|an|the|some|to|my) )+/,
    weak: set('a an the of in on at to with and your my his her its their our some for is it are'),
    light: set('do have make get go play take be'),
    loose: set('shape'), of: set('of with'), link: set('of with in on at to for a an the'),
    holder: set('plate bowl cup glass bag box can jar bottle packet slice piece bar bunch pile pair picture face'),
    filler: set('big small little red blue green yellow black white brown grey gray pink purple nice very'),
    who: set('boy girl man woman person people someone child'),
    helper: verbs('play plays playing|have has having|do does doing|go goes going|make makes making|take takes taking'),
    digits: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
    sound: soundEn, root: singularEn, soundRoot: (word) => soundEn(singularEn(word)),
  },
};
/** Cómo suena una palabra o una expresión. */
export const sound = (text, lang = 'es') => plain(text).split(' ').map((word) => LANGS[lang].sound(word)).join(' ');

/**
 * Cuántos fallos hay de `a` a `b`: letras cambiadas, de más, de menos y dos vecinas bailadas (una sola falta). Si pasa de `max`, da `max + 1` y no sigue contando.
 */
export function distance(a, b, max = 4) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = null, last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let n = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (before && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, before[j - 2] + 1);
      row[j] = n;
      if (n < best) best = n;
    }
    if (best > max) return max + 1;
    before = last; last = row;
  }
  return Math.min(last[b.length], max + 1);
}
/** ¿Son las mismas letras con dos vecinas bailadas? «gaot» por «gato»: en palabras cortas es la única falta que se da por buena. */
const swapped = (a, b) => a.length === b.length && distance(a, b, 1) === 1 && [...a].sort().join('') === [...b].sort().join('');
/** Letras que se perdonan en una de `n`, y con cuántas ya es «¡Casi!». */
const forgiven = (n) => (n <= 4 ? 0 : n <= 7 ? 1 : n <= 11 ? 2 : 3);
const almost = (n) => (n <= 2 ? 0 : n <= 4 ? 1 : n <= 7 ? 2 : n <= 11 ? 3 : 4);

// ═════════════════════════ Una respuesta por dentro ═════════════════════════
/**
 * @typedef {{ core:string, words:string[], strong:string[], empty:boolean, root:string, sounds:string[], whole:string, letters:string }} Form
 *   core: limpia y sin la entradilla («creo que es un…») · strong: las palabras que cuentan · empty: no hay ninguna · root: sin plurales
 *   sounds: cómo suena sin plurales, todo junto (por palabras y de una vez) · whole: cómo suena entera · letters: sus letras, todo junto
 */
function read(text, lang) {
  const L = LANGS[lang], cut = plain(text);
  if (!cut || cut.length > READ) return null;
  const core = cut.replace(/\b(?:\d|10)\b/g, (n) => L.digits[Number(n)]).replace(L.lead, ''), words = core.split(' ');
  if (words.length > READ_WORDS) return null;
  const strong = words.filter((w) => !L.weak.has(w)), roots = words.map(L.soundRoot);
  const letters = words.join(''), chat = lang === 'es' && words.length === 1 ? likeCh(core) : null;
  return { core, words, strong: strong.length ? strong : words, empty: !strong.length, root: words.map(L.root).join(' '), sounds: [...new Set([roots.join(''), L.soundRoot(letters), ...(chat ? [L.soundRoot(chat)] : [])])], whole: L.sound(letters), letters };
}
const compiled = { es: new WeakMap(), en: new WeakMap() };
function formsOf(entry, lang) {
  let forms = compiled[lang].get(entry);
  if (!forms) {
    const seen = new Set();
    forms = [entry.w, ...(entry.ok ?? [])].map((text) => read(text, lang)).filter((f) => f && !seen.has(f.core) && seen.add(f.core));
    if (lang === 'es') for (const form of forms) form.heard = new Map(form.strong.filter((w) => INFINITIVE.test(w)).map((w) => [w, turns(w).map(soundEs)]));
    compiled[lang].set(entry, forms);
  }
  return forms;
}
const flat = (s) => s.replace(/N/g, 'n');
/** Por dónde se la reconoce como cercana: tal cual, en plural y por cómo suena. */
const keysOf = (form) => [form.core, form.root, ...form.sounds.map((s) => `~${s}`)];

// ═════════════════════════ El banco, preparado ═════════════════════════
const put = (map, key, value) => { const list = map.get(key); if (!list) map.set(key, [value]); else if (!list.includes(value)) list.push(value); };
/** Una palabra que existe y no está en el banco. Sirve para no confundirla con otra; no se enseña ni se da por buena. */
const OTHER = Object.freeze({ w: '', other: true });
/**
 * @param {{ words:object[], others?:string[], lang?:'es'|'en', spanish?:object|null }} bank  `words`: todas las entradas (las normales y las de clase, juntas)
 *   `spanish`: con `lang: 'en'`, el índice en español: así se nota que han dicho la palabra en español
 * @returns {{ lang:string, spanish:object|null, find:(text:string) => object|null }}  y lo que usa judge()
 */
export function wordIndex({ words, others = [], lang = 'es', spanish = null }) {
  const exact = new Map(), roots = new Map(), sounds = new Map(), flats = new Map(), main = new Map(), near = new Map(), bySize = new Map(), single = new Map(), bones = new Map(), doing = new Map();
  const add = (form, entry) => {
    put(exact, form.core, entry);
    put(roots, form.root, entry);
    for (const s of form.sounds) { put(sounds, s, entry); put(flats, flat(s), entry); if (!bySize.has(s.length)) bySize.set(s.length, new Set()); bySize.get(s.length).add(s); }
    if (form.words.length > 1) { put(bones, form.strong.join(' '), entry); return; }
    put(single, LANGS[lang].root(form.core), entry);
    if (lang === 'es') for (const turn of turns(form.core)) put(doing, soundEs(turn).toLowerCase(), entry);
  };
  for (const entry of words) { const forms = formsOf(entry, lang); if (forms.length) put(main, forms[0].core, entry); for (const form of forms) add(form, entry); }
  // Las cercanas que no son una entrada también son palabras de verdad.
  for (const word of [...words.flatMap((entry) => entry.casi ?? []), ...others]) { const form = read(word, lang); if (form && !exact.has(form.core)) add(form, OTHER); }
  const nearOf = (entry, form) => { let s = near.get(entry); if (!s) near.set(entry, (s = new Set())); for (const key of keysOf(form)) s.add(key); };
  for (const entry of words) for (const text of entry.casi ?? []) {
    const form = read(text, lang);
    if (!form) continue;
    nearOf(entry, form);
    // Se escribe una vez y vale en los dos sentidos: si el tigre está cerca del león, el león lo está del tigre.
    for (const other of main.get(form.core) ?? []) { for (const f of formsOf(other, lang)) nearOf(entry, f); for (const f of formsOf(entry, lang)) nearOf(other, f); }
  }
  // «sábana» y «sabana» se escriben igual sin tilde: si están las dos, primero la que es idéntica.
  const find = (text) => { const form = read(text, lang), list = form ? (main.get(form.core) ?? exact.get(form.core) ?? []).filter((e) => e !== OTHER) : []; return list.find((e) => e.w === text) ?? list[0] ?? null; };
  return { lang, spanish, exact, roots, sounds, flats, bySize, single, near, bones, doing, find };
}
/** ¿Hay otra palabra conocida a menos de `max` letras de lo que han escrito? */
function closer(index, s, max, mine) {
  for (let n = s.length - max; n <= s.length + max; n++) for (const other of index.bySize.get(n) ?? []) if (!mine.has(other) && distance(s, other, max) <= max) return true;
  return false;
}

// ═════════════════════════ Palabra por palabra ═════════════════════════
/** «perrito» → perro, «ratoncito» → ratón, «florecita» → flor: de qué palabras puede ser diminutivo. */
function bases(word) {
  const m = /^(.{2,}?)(ec|c)?it([oa])s?$/.exec(word);
  if (!m) return [];
  const [, stem, link = '', end] = m, all = [];
  for (const s of link === 'ec' ? [stem, `${stem}ec`, `${stem}e`] : link ? [stem, `${stem}c`] : [stem.replace(/qu$/, 'c').replace(/gu$/, 'g')]) all.push(s, s + end, s + (end === 'o' ? 'a' : 'o'));
  return all.map((s) => trimEs(s.replace(/z$/, 's')));
}
/** De qué verbo puede ser: «corriendo», «corre» y «correr» dan lo mismo; también con cambio de vocal (duerme, durmiendo, dormir). */
const INFINITIVE = /^(.+)([aei])r(?:se)?$/, GERUND = /^(.+?)(?:ando|iendo|yendo)(?:se|lo|la|los|las)?$/;
function stems(word) {
  const list = new Set(), push = (s) => { if (s) { list.add(s); for (const [from, to] of [['ue', 'o'], ['ue', 'u'], ['ie', 'e'], ['i', 'e'], ['u', 'o']]) { const at = s.lastIndexOf(from); if (at >= 0) list.add(s.slice(0, at) + to + s.slice(at + from.length)); } } };
  const inf = INFINITIVE.exec(word), ger = GERUND.exec(word);
  if (inf) return new Set([inf[1]]);
  if (ger) { push(ger[1]); push(`${ger[1]}i`); return list; }
  if (/[aeo]$|[ae]n$/.test(word)) push(word.replace(/n$/, '').slice(0, -1));
  return list;
}
/** Y si lo cuentan en pasado: «metió la pata», «metía», «ha metido», «está dormida». */
const past = (word) => { const m = /^(.{2,})(?:aban?|aron|ad[oa]s?|io|ian?|ieron|id[oa]s?)$/.exec(word); return m ? stems(`${m[1]}iendo`) : []; };
/** Cómo se dice que alguien lo está haciendo: «llorar» da llorando y llora. Con los cambios de vocal (durmiendo, juega), aunque alguna no exista. */
function turns(word) {
  const m = INFINITIVE.exec(word);
  if (!m) return [];
  const [, stem, vowel] = m, swap = (from, to) => stem.replace(new RegExp(`${from}([^aeiou]*)$`), `${to}$1`);
  const now = [stem, swap('e', 'ie'), swap('o', 'ue'), swap('u', 'ue'), swap('e', 'i')], doing = vowel === 'a' ? [`${stem}ando`] : [stem, swap('e', 'i'), swap('o', 'u')].map((s) => (/[aeou]$/.test(s) ? `${s}yendo` : `${s}iendo`));
  return [...new Set([...doing, ...now.map((s) => s + (vowel === 'a' ? 'a' : 'e'))])];
}
/** «peinándose», sin el «se». */
const alone = (heard) => heard.replace(/([ae]ndo)(?:se|l[oa]s?|me|te)$/, '$1');
const noSelf = (word) => word.replace(/([aei]r)se$/, '$1');
/** «voladora» y «nadador»: de volar y de nadar. */
const agent = (word) => { const m = /^(.{2,}[aei])dor(?:a|es|as)?$/.exec(word); return m ? `${m[1]}r` : null; };
/** ¿Es quien hace eso? «nadadora» es de nadar y «pianista», de piano: no es la respuesta, pero está muy cerca. */
function doer(word, person) {
  const verb = agent(person), noun = /^(.{3,})istas?$/.exec(person);
  return Boolean(verb && noSelf(word) === verb) || Boolean(noun && word.replace(/[aeio]+s?$/, '') === noun[1]);
}
const isVerb = (word) => INFINITIVE.test(word) || GERUND.test(word);
/** «gatito» es de gato y «salta», de saltar: las palabras conocidas de las que esta es una forma. Con eso basta para saber que no es otra mal escrita. */
function kin(word, index) {
  if (index.lang !== 'es') return undefined;
  for (const base of bases(word)) { const list = index.single.get(base); if (list) return list; }
  for (const stem of stems(word)) for (const end of ['ar', 'er', 'ir', 'arse', 'erse', 'irse']) { const list = index.exact.get(stem + end); if (list) return list; }
  return undefined;
}
/** «Calla» es de callar; «calle», aunque también, casi nunca: es la calle. */
const usual = (verb, form) => { const vowel = INFINITIVE.exec(verb)?.[2]; return !vowel || isVerb(form) || !/[ae]n?$/.test(form) || /an?$/.test(form) === (vowel === 'a'); };
const sameVerb = (a, b) => {
  if (!isVerb(a) && !isVerb(b)) return false;
  const own = stems(a);
  for (const s of past(b)) if (own.has(s)) return true;
  if (usual(a, b) && usual(b, a)) for (const s of stems(b)) if (own.has(s)) return true;
  return false;
};
/** «Escondido» y «nada» también son palabras sueltas, pero si se dibuja esconderse o nadar, son eso. Si es otra que también puede salir, solo dentro de una expresión. */
const saysVerb = (mine, typed, known, index, many) => index.lang === 'es' && isVerb(mine) && (many || !(known.some((entry) => entry !== OTHER) || /^.{2,}[ai]das?$/.test(typed))) && sameVerb(mine, typed);
/** De qué palabras puede ser esta, estén o no en el banco: «caballito», de caballo; «llorando», de llorar. */
const origins = (word) => [...bases(word), ...[...stems(word)].flatMap((s) => ['ar', 'er', 'ir', 'arse', 'erse', 'irse'].map((end) => s + end))];
/** ¿De quién es esta forma de un verbo, si está mal escrita? «yorando» y «lloranndo» son de llorar. Con letras cambiadas, solo los gerundios, que son largos. Si hay varios igual de cerca, todos. */
function whoseVerb(typed, index) {
  const heard = alone(typed.whole).toLowerCase(), same = index.doing.get(heard);
  if (same || heard.length < 6 || !/[ae]n?n?d/.test(heard)) return same ?? [];
  let best = forgiven(heard.length), list = [];
  for (const [turn, entries] of index.doing) {
    if (turn.length < 6 || !turn.endsWith('ndo')) continue;
    const n = distance(turn, heard, best);
    if (n > best) continue;
    if (n < best) { best = n; list = []; }
    list.push(...entries.filter((e) => !list.includes(e)));
  }
  return list;
}

/**
 * ¿Es la misma palabra? `mine`, una de la respuesta; `typed`, una de lo escrito. Con el banco delante: «lentes» es «gafas», y «pato» no es «pata» mal escrita.
 * `many`: la respuesta tiene varias palabras. Ahí se perdona más, que ya hay otras para saber de qué se habla: «toma el sol» es tomar el sol
 * `heard`: si `mine` es un verbo, cómo suena cuando alguien lo está haciendo (turns)
 */
function sameWord(mine, typed, index, many, heard = []) {
  if (mine === typed) return true;
  const L = LANGS[index.lang], a = L.root(mine), b = L.root(typed), sa = L.soundRoot(mine), sb = L.soundRoot(typed);
  if (a === b) return true;
  if (index.lang === 'es' && INFINITIVE.test(mine) && noSelf(mine) === noSelf(typed)) return true;
  // «Caza del árbol» y «votar la pelota»: ya se sabe de qué se habla, aunque sola sea otra palabra.
  if (many && index.lang === 'es' && flat(sa).toLowerCase() === flat(sb).toLowerCase()) return true;
  const known = index.single.get(b), own = index.single.get(a) ?? [];
  if (index.lang === 'es' && bases(typed).includes(a) && !known?.some((entry) => entry !== OTHER)) return true;
  if (many && index.lang === 'es' && bases(mine).includes(b)) return true;
  if (known) return saysVerb(mine, typed, known, index, many) || (many && known.some((entry) => entry !== OTHER && own.includes(entry)));
  if (sa === sb || flat(sa) === sb) return true;
  if (index.lang === 'es') {
    const chat = likeCh(typed);
    if ((chat && L.soundRoot(chat) === sa) || bases(typed).some((base) => L.soundRoot(base) === sa)) return true;
    if (many && a.length >= 4 && a.length === b.length && /[oa]$/.test(a) && /[oa]$/.test(b) && a.slice(0, -1) === b.slice(0, -1)) return true;
    if (bases(mine).includes(b) || sameVerb(mine, typed) || (many && [[mine, typed], [typed, mine]].some(([who, verb]) => agent(who) && sameVerb(agent(who), verb)))) return true;
    const family = kin(typed, index);
    if (family && !family.some((entry) => own.includes(entry))) return false;
    if (heard.length) { const said = alone(soundEs(typed)); if (heard.some((s) => s === said || (s.length > 5 && s.endsWith('ndo') && distance(s, said, 2) <= forgiven(Math.min(s.length, said.length))))) return true; }
  }
  const slips = Math.min(2, forgiven(sa.length));
  return distance(sa, sb, 2) <= slips || (sa.length === 4 && swapped(sa, sb)) || (many && typed.length > 3 && distance(mine, typed, 2) <= Math.min(2, forgiven(mine.length)));
}
/** Cuántas de las palabras que cuentan han dicho, en cualquier orden. @returns {{ hit:number, weight:number, of:number, extra:string[] }} */
function overlap(form, typed, index) {
  const { light, loose, helper } = LANGS[index.lang], left = [...typed.strong];
  let hit = 0, weight = 0, spare = 0, of = form.strong.length;
  for (const word of form.strong) {
    const at = left.findIndex((other) => sameWord(word, other, index, form.strong.length > 1, form.heard?.get(word)));
    if (at < 0) { if (loose.has(word) && form.strong.length > 1) of--; else if (helper.has(word)) spare++; continue; }
    left.splice(at, 1);
    hit++;
    if (!light.has(word)) weight++;
  }
  // «Entre algodones» es estar entre algodones. Con dos palabras no, que se quedaría en una: «nubes» no es estar en las nubes.
  if (hit > 1 && hit + spare === of) of = hit;
  return { hit, weight, of, extra: left };
}

// ═════════════════════════ ¿Es esa? ═════════════════════════
/** Lo que se le contesta, según el motivo. Corto, y nunca feo. 'no' se queda sin frase: la pantalla ya enseña que hay que probar otra. */
export const REPLIES = Object.freeze({
  close: '¡Caliente! Estás muy cerca.', spelling: '¡Casi! Mira bien las letras.', extra: '¡Casi! Sobra algo.', part: '¡Vas bien! Falta algo.', lang: '¡Casi! Ahora, en inglés.', no: null,
});
const answer = (verdict, why) => ({ verdict, why });
const NO = answer('no', 'no');

/** Lo que han dicho, sin adornos ni quién lo hace: «niño tocando la guitarra» es «tocar guitarra». */
function bonesOf(typed, L) {
  const words = typed.strong.map((w) => L.helper.get(w) ?? w), less = words.filter((w) => !L.filler.has(w) && !L.who.has(w));
  return less.length ? less : words;
}
/** ¿Han dicho la palabra y luego solo la explican? «Hoja de árbol», «luna llena» y «aparcar el coche», sí: a voces valdría. «Perro gato» y «perro y gato» son dos intentos en uno. */
function explains(word, typed, index) {
  const L = LANGS[index.lang], [head] = typed.strong, rest = typed.words.slice(typed.words.indexOf(head) + 1).filter((w) => !L.filler.has(w));
  if (!sameWord(word, head, index, false)) return false;
  return L.link.has(rest[0]) || (index.lang === 'es' && GERUND.test(rest[0])) || !rest.some((w) => index.single.get(L.root(w))?.some((e) => e !== OTHER)) || (isVerb(head) && index.lang === 'es' && !rest.some(isVerb));
}
/**
 * La palabra es una sola y lo que coincide es un trozo de otra manera de decirla: «construcción», de «edificio en construcción». Si además dicen otra cosa, tiene que ser por
 * donde empieza: «guitarra eléctrica» no se acerca a una «tormenta eléctrica».
 */
const pieceOf = (form, typed, index, more, known) => !(more && known) && (more ? form.strong.slice(0, 1) : form.strong).some((word) => sameWord(word, typed.strong[0], index, false, form.heard?.get(word)));
/** Por palabras: están todas, falta alguna o sobra algo. null: no hay ninguna que cuente. */
function byWords(entry, forms, typed, index, known) {
  const L = LANGS[index.lang], said = index.bones.get(bonesOf(typed, L).join(' ')), other = known || (said && !said.includes(entry)), help = typed.strong.some((w) => L.helper.has(w));
  // «Trozo de queso» y «vaso con zumo» también son queso y zumo.
  const held = new Set(typed.words.filter((w, i, all) => L.holder.has(w) && L.of.has(all[i + 1])));
  let found = null;
  const action = isVerb(forms[0].strong[0]);
  for (const form of forms) {
    const { hit, weight, of, extra } = overlap(form, typed, index);
    if (!weight) continue;
    // «Jugar al fútbol» es fútbol y «tengo frío», frío. «Tocar la guitarra» no es la guitarra, porque también puede salir.
    const more = extra.filter((w) => !L.filler.has(w) && !L.helper.has(w) && !held.has(w) && !((action || help || isVerb(form.strong[0])) && L.who.has(w)));
    if (hit === of && !other && (of > 1 ? more.length <= 2 : !more.length || (more.length <= 2 && explains(form.strong[0], typed, index)))) return answer('right', 'same');
    // «Camión mariposa sandía» son tres intentos en uno: ni que sí ni que casi.
    if (hit === of && more.length <= 2 && !(of === 1 && more.length === 2 && more.every((w) => index.single.get(L.root(w))?.some((e) => e !== OTHER)))) found = answer('near', 'extra');
    else if (of > 1 && !found && (forms[0].strong.length > 1 || pieceOf(form, typed, index, extra.length, known))) found = answer('part', 'part');
  }
  return found;
}
function compare(entry, typed, index) {
  const { lang } = index, L = LANGS[lang], forms = formsOf(entry, lang), one = typed.words.length === 1;
  // 1. Tal cual. O en plural o en pequeño, si así no es otra cosa del banco: «patatas» vale por patata y «caballito», por caballo; «manguitos» no vale por mango.
  if (forms.some((f) => f.core === typed.core)) return answer('right', 'same');
  if (typed.empty) return NO;
  const known = index.exact.get(typed.core), taken = known?.some((e) => e !== OTHER && formsOf(e, lang)[0].core === typed.core);
  if (!taken && forms.some((f) => f.root === typed.root || (lang === 'es' && one && f.words.length === 1 && bases(typed.core).includes(f.root)))) return answer('right', 'same');
  // 2. Cercana. Si es un trozo de la respuesta o la lleva dentro, mejor decirle que falta o que sobra algo.
  const cousins = index.near.get(entry), close = () => {
    const main = byWords(entry, forms.slice(0, 1), typed, index, true) ?? byWords(entry, forms, typed, index, true);
    return main && (main.why === 'extra' ? typed.strong.length > 1 : forms[0].strong.length > 1) ? main : answer('near', 'close');
  };
  if (cousins?.has(typed.core) || cousins?.has(typed.root) || (entry.casi ?? []).some((text) => plain(text) === typed.core) || (lang === 'es' && one && (doer(typed.core, forms[0].core) || forms.some((f) => f.words.length === 1 && doer(f.core, typed.core))))) return close();
  // 3. Otra palabra de verdad. Si suena igual, hay que mirar las letras.
  const other = known ?? index.roots.get(typed.root);
  if (other && one && forms.some((f) => f.words.length === 1 && saysVerb(f.core, typed.core, other, index, false))) return answer('right', 'same');
  if (other && forms.some((f) => f.sounds.some((s) => typed.sounds.some((t) => flat(s) === flat(t) || s.toLowerCase() === t.toLowerCase())))) return answer('near', 'spelling');
  // 4. No es ninguna otra y suena como esta: una falta de ortografía. También si no encuentra la ñ en el teclado.
  if (!other && forms.some((f) => f.sounds.some((s) => typed.sounds.includes(s) || typed.sounds.includes(flat(s))))) return answer('right', 'sound');
  // En pequeño y con faltas: «obejita». Si suena como una del banco, es esa: «moskito» no es una mosca.
  const small = lang === 'es' && one && !taken ? bases(typed.core).map(L.soundRoot) : [];
  if (small.length && !typed.sounds.some((s) => index.sounds.get(s)?.some((e) => e !== OTHER && formsOf(e, lang)[0].sounds.includes(s))) && forms.some((f) => f.words.length === 1 && small.some((s) => f.sounds.includes(s)))) return answer('right', 'sound');
  if (cousins && keysOf(typed).some((key) => cousins.has(key))) return close();
  // 5. Letras cambiadas. Si suena como otra que sí existe, o es una forma de otra, no es una falta: es la otra.
  const family = one && !other ? kin(typed.core, index) : undefined, free = !other && !typed.sounds.some((s) => index.flats.has(s)), whose = lang === 'es' && one && free && !family ? whoseVerb(typed, index) : [];
  // Una forma de una cercana también lo está: si «llorar» está cerca de estar triste, «llorando» y «yorando», también.
  if (cousins && lang === 'es' && one && !other && !family?.includes(entry) && !whose.includes(entry) && (origins(typed.core).some((w) => cousins.has(w)) || whose.some((e) => e !== OTHER && formsOf(e, lang).some((f) => cousins.has(f.core))))) return close();
  // «Cociendo» es de cocer, pero suena como cosiendo.
  let near = forms.some((f) => f.sounds.some((s) => typed.sounds.includes(s.toLowerCase()))) || Boolean(family && index.doing.get(alone(typed.whole).toLowerCase())?.includes(entry));
  // «Cuelo» es de colar, pero le falta una letra para ser cuello: ni sí ni no.
  if (free && family?.every((e) => e === OTHER) && typed.letters.length > 4 && forms.some((f) => f.words.length === 1 && distance(f.letters, typed.letters, 2) <= Math.min(2, forgiven(f.letters.length)))) near = true;
  if (free && !(family && !family.includes(entry))) {
    for (const form of forms) {
      if (!one && (form.strong.length > 1 || typed.strong.some((w) => index.single.has(L.root(w))))) continue;
      const max = Math.max(forgiven(form.whole.length), forgiven(form.letters.length)), byEar = distance(form.whole, typed.whole), byEye = distance(form.letters, typed.letters, max);
      if (byEar <= forgiven(form.whole.length) || byEye <= forgiven(form.letters.length) || (form.whole.length === 4 && swapped(form.whole, typed.whole)) || (form.letters.length === 4 && swapped(form.letters, typed.letters))) {
        const n = Math.min(byEar, byEye);
        if (n < 2 || !typed.sounds.some((s) => closer(index, s, n - 1, new Set(forms.flatMap((f) => f.sounds))))) return answer('right', 'typo');
        near = true;
      } else if (byEar <= almost(form.whole.length) && typed.whole.length > 1) near = true;
    }
    if (lang === 'es' && one && forms.some((f) => f.words.length === 1 && sameVerb(f.core, typed.core))) return answer('right', 'same');
    if (whose.includes(entry)) { if (whose.length === 1) return answer('right', 'typo'); near = true; }
  }
  // 6. Por palabras. «Falta algo» solo se dice si es verdad: que la palabra que se dibuja tenga varias.
  const found = byWords(entry, forms, typed, index, other);
  if (found?.verdict === 'part' && forms[0].strong.length === 1) return answer('near', near ? 'spelling' : 'close');
  return found ?? (near ? answer('near', 'spelling') : NO);
}
/** Y si así no es nada, sin los adornos: «una leona pequeña» está tan cerca del tigre como «leona», y «está llorando», de estar triste como «llorar». */
function ask(entry, typed, index) {
  const first = compare(entry, typed, index);
  if (first.verdict !== 'no') return first;
  const L = LANGS[index.lang], left = typed.strong.filter((w) => !L.filler.has(w) && !L.helper.has(w) && !L.who.has(w)), less = left.length && left.length < typed.strong.length ? read(left.join(' '), index.lang) : null;
  const second = less && !index.exact.has(typed.core) ? compare(entry, less, index) : first;
  if (second.verdict !== 'no' || left.length < 2 || index.exact.has(typed.core)) return second;
  // Y si lo primero que dice está cerca, también: «vaca con cuernos», para un buey.
  const head = compare(entry, read(left.find((w) => !L.light.has(w)) ?? left[0], index.lang), index);
  return head.why === 'close' ? head : NO;
}

/** La palabra que se dibuja, con todo lo que el banco sabe de ella. */
const whole = (card, index) => { const own = index.find(card.w); return own && plain(own.w) === plain(card.w) ? own : card; };
/**
 * ¿Es esa?
 * @param {{ w:string }} card  la palabra que se dibuja. Con { w } basta: lo demás se busca en el banco. Si es de la lista del profe y no está, se compara solo con ella
 * @param {string} text  lo que han escrito
 * @param {object} index  wordIndex()
 * @param {{ both?:boolean, rude?:(text:string) => boolean }} [how]  both: en inglés, ¿vale contestar en español? · rude: ¿es una palabrota? (server/lib/profanity.js). Una
 *   palabrota nunca es «¡Casi!» ni una falta de ortografía de otra cosa, y tampoco vale detrás de la buena; pero hay animales que también lo son, y si es justo la respuesta, vale
 * @returns {{ verdict:'right'|'near'|'part'|'lang'|'no', why:string, word:string|null }}
 *   why    por qué: 'same' · 'sound' y 'typo' (bien, con faltas) · 'close' · 'spelling' · 'extra' · 'part' · 'lang' · 'no'. Con él se elige la frase en REPLIES
 *   word   LO ÚNICO que pueden ver los demás: la palabra del banco que ha dicho, bien escrita. null: «lo está intentando». Nunca es lo tecleado, ni la buena, ni una que se use
 *          para meterse con alguien. También la da si está cerca o le falta algo: por equipos, los suyos la oyen, como a voces. En todos contra todos sería una pista, y la callan las reglas
 */
export function judge(card, text, index, { both = false, rude = null } = {}) {
  const entry = whole(card, index), typed = read(text, index.lang), inSpanish = index.spanish ? read(text, 'es') : null;
  const english = Boolean(inSpanish && typed && index.exact.has(typed.core)), foreign = Boolean(typed && !english && inSpanish && index.spanish.exact.has(inSpanish.core));
  // «Elefante» no es «elephant» con faltas: es la palabra española, y con esa se compara.
  let result = typed && !foreign ? ask(entry, typed, index) : NO;
  if (inSpanish && result.verdict !== 'right') {
    const found = ask(spanishOf(entry, index.spanish), inSpanish, index.spanish);
    // Si lo escrito ya es una palabra inglesa conocida, no es una española con faltas: «planet» no es «planeta».
    if (english && !(found.why === 'same' && index.spanish.exact.has(inSpanish.core))) { /* se queda lo que ha salido en inglés */ }
    else if (found.verdict === 'right') result = both ? found : answer('lang', 'lang');
    else if (result.verdict === 'no') result = found;
    // «Babi» es una bata, pero para «baby» es una falta: suena igual, y en español no tiene nada que ver.
    if (foreign && result.verdict === 'no') { const heard = compare(entry, typed, index); if (heard.why === 'sound') result = heard; }
  }
  if (rude && rude(besides(text, entry, index))) return { ...NO, word: null };
  const told = result.verdict === 'right' || result.verdict === 'lang' ? null : publicWord(typed, index, entry) ?? (inSpanish ? publicWord(inSpanish, index.spanish, entry) : null);
  return { ...result, word: told };
}
/** Lo escrito, sin las palabras de la respuesta: así una palabra que también es un insulto vale en su dibujo, y no en los demás ni con otra detrás. */
function besides(text, entry, index) {
  const own = new Set([[entry, index.lang], ...(index.spanish ? [[spanishOf(entry, index.spanish), 'es']] : [])].flatMap(([e, lang]) => formsOf(e, lang).flatMap((f) => f.root.split(' ')))), { root } = LANGS[index.lang];
  return String(text ?? '').slice(0, 200).split(/\s+/).filter((w) => { const word = plain(w); return !own.has(root(word)) && !own.has(LANGS.es.root(word)); }).join(' ');
}
/** Una palabra en inglés, vista desde el español: con lo que ya se sabe de ella en el banco. */
const doubles = new WeakMap();
function spanishOf(entry, index) {
  let twin = doubles.get(entry);
  if (!twin) {
    const [w, ...more] = entry.es ?? [entry.w], own = index.find(w), same = own && plain(own.w) === plain(w) ? own : null;
    doubles.set(entry, (twin = { w, ok: [...more, ...(same?.ok ?? [])], casi: same?.casi ?? [] }));
  }
  return twin;
}
/** Solo si es una palabra del banco, sin contar letras: con faltas que suenan igual o conjugada, sí; a medias, no. Y nunca la buena, ni una de las que se usan para meterse con alguien. */
function publicWord(typed, index, card) {
  if (!typed) return null;
  const list = index.exact.get(typed.core) ?? index.roots.get(typed.root) ?? typed.sounds.map((s) => index.sounds.get(s) ?? index.flats.get(s)).find(Boolean) ?? (typed.words.length === 1 ? kin(typed.core, index) : null);
  if (!list || list.includes(OTHER) || list.includes(card) || list.some((entry) => entry.q)) return null;
  return plain(list[0].w) === plain(card.w) ? null : list[0].w;
}

// ═════════════════════════ Pistas ═════════════════════════
const isLetter = (c) => /\p{L}/u.test(c);
/** Las letras que cuentan, por su sitio en la palabra. En una expresión, «a la» o «de» se ven desde el principio: no son ninguna pista. */
function hidden(word, lang) {
  const out = [], all = [...word], { weak } = LANGS[lang];
  const parts = word.split(/(\s+)/), many = parts.filter((p) => p.trim() && !weak.has(plain(p))).length > 1;
  let at = 0;
  for (const part of parts) { const size = [...part].length; if (!(many && weak.has(plain(part)))) for (let i = at; i < at + size; i++) if (isLetter(all[i])) out.push(i); at += size; }
  return out;
}
/** Cuántas letras se pueden destapar: menos de la mitad, y nunca más de cinco. En una de tres letras, una. */
export const hintLimit = (word, lang = 'es') => { const n = hidden(word, lang).length; return n < 3 ? 0 : Math.max(1, Math.min(5, Math.floor(n * 0.4))); };
const RARE = set('ñ x k w z j q h');
/**
 * Qué letras se destapan, y en qué orden. Ni la primera, ni dos seguidas, ni las raras (una ñ o una z casi dicen la palabra), mientras se pueda.
 * @returns {number[]} sitios en la palabra, tantos como hintLimit()
 */
export function hintOrder(word, rnd, lang = 'es') {
  const all = [...word], spots = hidden(word, lang), many = hintLimit(word, lang), beside = (i, j) => Math.abs(i - j) === 1;
  const cost = (i) => (RARE.has(plain(all[i])) ? 4 : 0) + (i === 0 ? 5 : !isLetter(all[i - 1]) ? 3 : 0);
  let best = [], least = Infinity;
  for (let time = 0; time < 30 && least > 0; time++) {
    const order = spots.map((i) => ({ i, by: cost(i) + rnd() })).sort((a, b) => a.by - b.by).map((x) => x.i), out = [];
    while (out.length < many) out.push(order.find((i) => !out.includes(i) && !out.some((j) => beside(i, j))) ?? order.find((i) => !out.includes(i)));
    const price = out.reduce((n, i) => n + cost(i) + 2 * out.filter((j) => j === i + 1).length, 0);
    if (price < least) { best = out; least = price; }
  }
  return best;
}
/** La palabra tapada: «______ a la _____», con las letras de `shown` destapadas y sin tilde (una tilde también es una pista). */
export function mask(word, shown = [], lang = 'es') {
  const spots = new Set(hidden(word, lang));
  return [...word].map((c, i) => (!spots.has(i) ? c : shown.includes(i) ? plain(c) : '_')).join('');
}

// ═════════════════════════ Elegir entre cuatro ═════════════════════════
/**
 * La buena y otras `n - 1` que no se confunden con ella, barajadas. Primero, del mismo tema y de la misma dificultad: así hay que mirar el dibujo.
 * @param {object[]} pool  de dónde salen las otras: ya filtradas por curso
 */
export function choices(entry, pool, index, rnd, n = 4) {
  const far = (other) => other.w !== entry.w && judge(entry, other.w, index).verdict === 'no' && judge(other, entry.w, index).verdict === 'no';
  const order = pool.map((other) => ({ other, by: (other.t === entry.t ? 0 : 4) + Math.abs((other.d ?? 2) - (entry.d ?? 2)) + rnd() })).sort((a, b) => a.by - b.by), out = [];
  for (const { other } of order) { if (out.length === n - 1) break; if (far(other) && out.every((o) => judge(o, other.w, index).verdict === 'no')) out.push(other); }
  const all = [entry, ...out].map((x) => ({ w: x.w, by: rnd() })).sort((a, b) => a.by - b.by);
  return all.map((x) => x.w);
}

// ═════════════════════════ La lista del profe ═════════════════════════
export const WORD_LIMITS = Object.freeze({ letters: 32, words: 6 });
/**
 * ¿Vale esta palabra para dibujar? null: sí. Las palabrotas las mira el servidor (server/lib/profanity.js), y que no se repita, quien junta la lista.
 * @returns {null|'empty'|'long'|'words'|'signs'}
 */
export function wordProblem(text) {
  const word = String(text ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if ((word.match(/\p{L}/gu) ?? []).length < 2) return 'empty';
  if ([...word].length > WORD_LIMITS.letters) return 'long';
  if (word.split(' ').length > WORD_LIMITS.words) return 'words';
  return /^[\p{L}\p{M}' -]+$/u.test(word) ? null : 'signs';
}
