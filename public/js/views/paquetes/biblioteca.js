// TriviGalaxia — «Dibujos del juego» y «Sonidos del juego»: lo que los profes pueden poner en sus preguntas.
//
//   const items = await loadLibrary()             dibujos: [{ ref, src, name, tags, cat }] (una sola petición por visita)
//   const items = await loadSounds()              sonidos: [{ ref, src, ms, name, tags?, cat }]
//   searchLibrary(items, 'leon', 'Animales')      los que coinciden, los mejores primero (sin tildes, plural o singular)
//   libraryName('dibujo:gato')                    'Gato' (null si aún no se ha cargado); vale para dibujos y sonidos
//   libraryCategories(items)                      [{ name, count }] en el orden del archivo
//
// Los datos salen de GET /api/custom-images/library y /api/custom-sounds/library, solo para profes (docs/IMAGENES.md §3): no son
// ficheros públicos porque el nombre de cada dibujo daría la respuesta de muchas preguntas.

export const fold = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const wordsOf = (t) => fold(t).split(/[^a-z0-9]+/).filter(Boolean);
const FILLERS = new Set(['a', 'al', 'con', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'un', 'una', 'y']);

/** «leones» → leones, leone, leon; «peces» → pez. Basta con que una empiece alguna palabra del dibujo. */
function variants(word) {
  const list = [word];
  if (word.length > 3 && word.endsWith('s')) list.push(word.slice(0, -1));
  if (word.length > 4 && word.endsWith('es')) list.push(word.slice(0, -2));
  if (word.length > 4 && word.endsWith('ces')) list.push(`${word.slice(0, -3)}z`);
  return list;
}

const indexes = new WeakMap();
/** Palabras ya preparadas de cada dibujo: se calculan una vez, no a cada letra que se teclea. */
function indexOf(item) {
  let index = indexes.get(item);
  if (!index) { index = { name: wordsOf(item.name), rest: [...(item.tags ?? []), item.cat].flatMap(wordsOf) }; indexes.set(item, index); }
  return index;
}

/** Cuánto se parece una palabra buscada a un dibujo (menos es mejor; Infinity = nada). */
function rank(word, { name, rest }) {
  const forms = variants(word);
  if (forms.some((f) => name[0] === f)) return name.length > 1 ? 1 : 0;
  if (forms.some((f) => name.includes(f))) return 2;
  if (forms.some((f) => name.some((w) => w.startsWith(f)))) return 3;
  if (forms.some((f) => rest.includes(f))) return 4;
  if (forms.some((f) => rest.some((w) => w.startsWith(f)))) return 5;
  return Infinity;
}

export function searchLibrary(items, text = '', cat = null) {
  const list = cat ? items.filter((item) => item.cat === cat) : items;
  const all = wordsOf(text);
  const words = all.some((w) => !FILLERS.has(w)) ? all.filter((w) => !FILLERS.has(w)) : all;
  if (!words.length) return list;
  return list
    .map((item) => ({ item, score: words.reduce((sum, word) => sum + rank(word, indexOf(item)), 0) }))
    .filter(({ score }) => score < Infinity)
    .sort((a, b) => a.score - b.score)
    .map(({ item }) => item);
}

export function libraryCategories(items) {
  const counts = new Map();
  for (const { cat } of items) counts.set(cat, (counts.get(cat) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }));
}

const names = new Map();
/** Pide una biblioteca una vez por visita. Si falla no se guarda el fallo: la próxima vez se vuelve a pedir. */
function library(url) {
  let promise = null;
  // Con fetch y no con core/api.js, que nunca usa la caché: aquí el navegador pregunta si ha cambiado y se ahorra la descarga.
  return () => {
    promise ??= fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then((r) => { if (!r.ok) throw new Error(`biblioteca ${r.status}`); return r.json(); })
      .then(({ library: items }) => {
        if (!Array.isArray(items) || !items.length) throw new Error('biblioteca vacía');
        for (const item of items) names.set(item.ref, item.name);
        return items;
      })
      .catch((e) => { promise = null; throw e; });
    return promise;
  };
}
export const loadLibrary = library('/api/custom-images/library');
export const loadSounds = library('/api/custom-sounds/library');
/** Nombre de un dibujo o de un sonido por su referencia, si la biblioteca ya está cargada. */
export const libraryName = (ref) => names.get(ref) ?? null;
