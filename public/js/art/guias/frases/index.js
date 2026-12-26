// TriviGalaxia · Arte — lo que dice cada guía al animar y al celebrar (docs/GUIAS.md, «Frases»).
//   await loadLines('olmo')                  → { correct: ['…'], … } · {} si no hay o no ha llegado. Nunca falla
//   line('correct', CHEERS.correct)          → una frase del guía elegido o, si no la tiene (o es Lumi), una de las de Lumi
// Aquí solo hay ánimos. Lo que explica algo (reglas, premios, botones) es un texto del juego y dice lo mismo con cualquier guía.
import { currentGuide, guideInfo } from '../index.js';

/** Momentos: qué son y cuándo suenan, en docs/GUIAS.md. Los que terminan en Lumi (CHEERS) llevan su mismo nombre. */
export const MOMENTS = Object.freeze([
  'start', 'correct', 'streak', 'wrong', 'timeout', 'shield', 'lastLife', 'suspense', // en una partida o en la Escalera
  'clue', 'stuck', 'word', 'secret',                                                  // en un crucigrama
  'win', 'end', 'reward', 'rest',                                                     // al terminar y en las pantallas de alrededor
  'duel', 'lost', 'rally', 'crowd',                                                   // en un torneo: al empezar un duelo, uno sin ganar, dos o más seguidos, y en la grada
  'hello', 'unlocked', 'chosen',                                                      // en la pantalla de guías
]);

const ready = new Map(), asked = new Map(), decks = new Map();

export function loadLines(id = currentGuide()) {
  if (id === 'lumi' || guideInfo(id).id !== id) return Promise.resolve({});
  if (!asked.has(id)) {
    asked.set(id, import(`./${id}.js`).then((m) => { ready.set(id, m.default); return m.default; }, (e) => { console.warn('[guías] frases', id, e); asked.delete(id); return {}; }));
  }
  return asked.get(id);
}

/** Una frase al azar, como de una baraja: hasta que no han salido todas no se repite ninguna. `deLumi`: texto o lista de textos, lo de siempre. */
export function line(moment, deLumi = '', { guide = currentGuide() } = {}) {
  const suyas = ready.get(guide)?.[moment];
  if (!suyas) loadLines(guide);                      // por si nadie las había pedido: servirán la próxima vez
  const lista = suyas?.length ? suyas : [].concat(deLumi);
  if (lista.length < 2) return lista[0] ?? '';
  const key = lista.join('|'), deck = decks.get(key) ?? { left: [], last: null };
  if (!deck.left.length) deck.left = lista.filter((t) => t !== deck.last);      // se baraja otra vez, sin empezar por la que acaba de salir
  [deck.last] = deck.left.splice(Math.floor(Math.random() * deck.left.length), 1);
  decks.set(key, deck);
  return deck.last;
}
