// El mapa de juegos (docs/MAPA-JUEGOS.md): qué juegos conoce, cómo se buscan y se filtran, y qué va en «Seguir jugando». Módulo puro: servidor y cliente.
// Para añadir un juego: su entrada aquí, la de public/js/core/games.js (nombre, rutas y menú), en el mismo orden, y su interruptor en CONTROL.switchableModes.

/**
 * Los dados de alta, en el orden del mapa.
 * `mode`: su interruptor del profe (null = siempre encendido). `base`: ya estaba al estrenar el mapa, así que nunca es «Nuevo».
 * `tags`: sus filtros. `inside`: lo que también encuentra la lupa, además del nombre.
 * `parts`: los juegos enteros que lleva dentro, para que «Seguir jugando» diga y abra el suyo. `slug`: su trozo de la dirección.
 */
export const MENU_GAMES = Object.freeze([
  { id: 'trivia', mode: null, base: true, tags: ['solo', 'amigos', 'preguntas'], inside: ['trivial', 'preguntas', 'planetas', 'campaña', 'reto diario', 'contrarreloj', 'supervivencia', 'escalera estelar', 'el gran viaje', 'torneo', 'repaso'] },
  { id: 'crosswords', mode: 'crosswords', base: true, tags: ['solo', 'amigos', 'palabras'], inside: ['palabras', 'mapas', 'crucigrama diario', 'mensajes secretos'] },
  { id: 'classics', mode: 'classics', base: true, tags: ['amigos', 'calculo', 'estrategia'], inside: ['ajedrez', 'la última carta', 'cartas', 'dibuja y adivina', 'pictionary', 'dibujar'],
    parts: [
      { id: 'draw', slug: 'dibuja', name: 'Dibuja y adivina', mode: 'draw', path: '/clasicos/dibuja/crear' },
      { id: 'cards', slug: 'cartas', name: 'La Última Carta', mode: 'cards', path: '/clasicos/cartas/crear' },
      { id: 'chess', slug: 'ajedrez', name: 'Ajedrez', mode: 'chess', path: '/ajedrez' },
    ] },
  { id: 'torres', mode: 'torres', base: false, tags: ['solo', 'calculo', 'estrategia'], inside: ['cartas', 'torres', 'tablas', 'multiplicar', 'cálculo mental', 'touchdown', 'operation royale'] },
  { id: 'birds', mode: 'birds', base: false, tags: ['solo', 'calculo'], inside: ['pájaros', 'tirachinas', 'tablas', 'multiplicar', 'cálculo mental'] },
].map(Object.freeze));

export const menuGame = (id) => MENU_GAMES.find((game) => game.id === id) ?? null;
/** El juego de dentro, por su `id`. null si no lo hay. */
export const menuPart = (gameId, id) => menuGame(gameId)?.parts?.find((part) => part.id === id) ?? null;
/** El juego de dentro del que es esa pantalla: '/clasicos/cartas/crear' → 'cards'. null si es de todos, como una mesa (lo dice ella). */
export const partOfPath = (gameId, path) => menuGame(gameId)?.parts?.find(({ slug }) => path.split('/').includes(slug))?.id ?? null;

export const MENU = Object.freeze({
  searchFrom: 10,              // juegos a la vista para que salga la lupa
  filtersFrom: 6,              // … y para que salgan los filtros: con menos se ven todos de una vez
  freshDays: 60,               // «Nuevo»: como mucho, estos días desde que llegó a este servidor
  featuredDays: Object.freeze([1, 2, 7]),      // «Hoy jugamos a esto»: solo hoy, hasta mañana o una semana. No hay «siempre»
  featuredDefault: 1,
});

/** Los filtros con dibujo, en su orden. */
export const MENU_TAGS = Object.freeze([
  { id: 'solo', label: 'Solo' }, { id: 'amigos', label: 'Con amigos' }, { id: 'preguntas', label: 'Preguntas' },
  { id: 'calculo', label: 'Cálculo' }, { id: 'palabras', label: 'Palabras' }, { id: 'estrategia', label: 'Estrategia' },
].map(Object.freeze));

const known = (ids) => ids.map(menuGame).filter(Boolean);
/** Filtros que aportan con esos juegos a la vista: los que dejan alguno y quitan alguno. Con pocos juegos, ninguno. */
export function menuFilters(ids) {
  const games = known(ids);
  if (games.length < MENU.filtersFrom) return [];
  return MENU_TAGS.filter(({ id }) => { const n = games.filter((game) => game.tags.includes(id)).length; return n > 0 && n < games.length; });
}
export const menuSearchOn = (ids) => known(ids).length >= MENU.searchFrom;

const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** ¿Lo encuentra la lupa? Sin tildes ni mayúsculas, por el principio de cualquier palabra. Sin nada escrito, todos. */
export function menuMatches(id, name, query) {
  const asked = plain(query);
  return !asked || [name, ...(menuGame(id)?.inside ?? [])].some((text) => ` ${plain(text)}`.includes(` ${asked}`));
}

/**
 * Lo que está a medias, de lo que más prisa tiene a lo que menos. Sale de los avisos de GET /api/me, que ya lo saben todo.
 * `available(id)`: si se puede jugar ahora. Una partida empezada se termina aunque el profe apague el juego; un crucigrama a medias espera guardado.
 * @returns {Array<{ gameId: string, kind: 'tournament'|'table'|'solo'|'crossword' }>} y lo propio de cada uno: `code`, `game`, `mode`, `play`, `puzzle`, `rowsDone`…
 */
export function halfDoneOf(notices, available = () => true) {
  const { chessTournament, classics, soloGame, gamesMenu } = notices ?? {}, word = gamesMenu?.crossword;
  return [
    chessTournament && { gameId: 'classics', kind: 'tournament', code: chessTournament.code },
    classics?.table && { gameId: 'classics', kind: 'table', code: classics.table.code, game: classics.table.game },
    soloGame && { ...soloGame, gameId: 'trivia', kind: 'solo' },
    word && available('crosswords') && { ...word, gameId: 'crosswords', kind: 'crossword', puzzle: word.kind },
  ].filter(Boolean);
}
const LIVE = ['tournament', 'table'];
/**
 * El botón grande, «Seguir jugando»: lo que está en marcha con otra gente; si no, el último juego, por donde lo dejó (`kind: 'last'` si no hay nada a medias en él).
 * Lo que está a medias en otro juego no tapa al último: solo sale cuando no hay último (o está apagado). null: aún no ha jugado a nada.
 */
export function keepPlaying(notices, available = () => true, lastHere = null) {
  const half = halfDoneOf(notices, available), menu = notices?.gamesMenu, last = menu?.last ?? lastHere, live = half.find(({ kind }) => LIVE.includes(kind));
  if (live || !menuGame(last) || !available(last)) return live ?? half[0] ?? null;
  return half.find(({ gameId }) => gameId === last) ?? { gameId: last, kind: 'last', inside: menuPart(last, menu?.inside)?.id ?? null };
}
/** Lo que ha puesto su profe y se puede jugar ahora: lo último que puso. null si nada. */
export const featuredNow = (notices, available = () => true) => (notices?.gamesMenu?.featured ?? []).find(({ gameId }) => menuGame(gameId) && available(gameId)) ?? null;
