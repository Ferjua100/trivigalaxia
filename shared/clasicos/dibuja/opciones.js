// Clásicos · DIBUJA Y ADIVINA: las opciones de una partida, el camino, los tiempos y las frases que comparten el servidor y las pantallas (docs/DIBUJA.md).
//
// Funciones PURAS: ni DOM, ni reloj, ni un solo import. Un nombre o un número de aquí no se escribe en ningún otro sitio. Las reglas están en ./reglas.js.
//
//   GAME · MODES · TEAMS · TYPES                       el juego, las maneras de jugar, los equipos y los tipos de palabra
//   LENGTHS · HELPS · PACES · WORDS · ENGLISH          lo que se puede elegir, con sus textos
//   TIMES · timesOf · endOf · LIMITS · POINTS · DIE    tiempos, cuándo suena la última vuelta, topes, puntos y dado
//   defaultConfig · mergeConfig · variantOf            la configuración
//   seatsOf · fits · modeFor · teamsFor · split        cuántas personas, qué manera va con cuántas y cómo se reparten los equipos
//   lenOf · squareAt · path                            el camino
//   helped · howFor · paceFor                          quién juega con ayudas, cómo responde y a qué ritmo
//   minutesOf · describe · advice                      lo que dura y lo que se lee en la espera
//   tablesFor · SIGNS                                  una clase repartida en mesas, y cómo se llama cada una
//   LOOSE · EVENTS · VERDICTS · ENDS · MOMENTS         jugadas, sucesos, qué se contesta a un intento, finales y «lo mejor de la partida»
const freezeAll = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freezeAll(v); return Object.freeze(o); };
const SECOND = 1000, MINUTE = 60_000;

// ═════════════════════════ El juego ═════════════════════════
/** Para CLASSIC_GAMES (shared/clasicos/online.js) cuando se monte. `variants` vacío: no hay partida rápida, porque solo se juega con gente de tu clase. */
export const GAME = freezeAll({ id: 'draw', slug: 'dibuja', name: 'Dibuja y adivina', mode: 'draw', client: 3, variants: [] });
/**
 * Las maneras de jugar, en el orden en que se enseñan. La primera es LA manera: por turnos, un minuto por dibujo, quien acierta avanza y sigue, y gana quien
 * llega al final y acierta. `min`, `max`: personas.
 */
export const MODES = freezeAll({
  teams: { min: 4, max: 12, name: 'Por equipos', text: 'Alguien dibuja y su equipo adivina. Si acierta, avanza y sigue' },
  all: { min: 3, max: 8, name: 'Todos contra todos', text: 'Alguien dibuja y los demás adivinan. Se juega a puntos' },
  duo: { min: 2, max: 2, name: 'A dúo', text: 'Dos minutos cada persona: ¿cuántas sacáis entre las dos?' },
});
/** Los equipos se distinguen por el nombre, el dibujo y la forma; el color solo acompaña. Con dos equipos, los dos primeros. */
export const TEAMS = freezeAll([
  { id: 'ceras', name: 'Las Ceras', shape: 'circulo' }, { id: 'rotus', name: 'Los Rotus', shape: 'cuadrado' },
  { id: 'tizas', name: 'Las Tizas', shape: 'triangulo' }, { id: 'pinceles', name: 'Los Pinceles', shape: 'gota' },
]);
/**
 * Los tipos de palabra de la versión normal: los marca la casilla y los ve todo el mundo. `clue`: qué cabe dentro. Cada tema de content/dibuja/palabras.json dice de qué tipo
 * es (`type`), y alguna palabra lleva el suyo (`k`). En la versión de clase, los temas que elige el profe hacen de tipos.
 */
export const TYPES = freezeAll([
  { id: 'vivos', name: 'Bichos y gente', clue: 'Un animal, alguien o una parte del cuerpo' },
  { id: 'rico', name: '¡Ñam!', clue: 'Se come o se bebe' },
  { id: 'trastos', name: 'Trastos', clue: 'Una cosa: se usa, se lleva o se toca' },
  { id: 'fuera', name: 'Ahí fuera', clue: 'Un sitio, la naturaleza o algo para viajar' },
  { id: 'hacer', name: '¿Qué hace?', clue: 'Una acción, un deporte, un oficio o una fiesta' },
  { id: 'cuento', name: 'De cuento', clue: 'De fantasía, o una locura' },
]);
export const TYPE_IDS = Object.freeze(TYPES.map((type) => type.id));

// ═════════════════════════ Lo que se elige ═════════════════════════
/** Casillas del camino según los equipos que juegan. Siempre de tres en tres: así la última también es de «¡Todos a la vez!». Medido con personas de mentira (docs/DIBUJA.md). */
export const LENGTHS = freezeAll({
  short: { name: 'Corta', squares: { 2: 12, 3: 12, 4: 9 } },
  normal: { name: 'Normal', squares: { 2: 27, 3: 24, 4: 21 } },
  long: { name: 'Larga', squares: { 2: 36, 3: 33, 4: 30 } },
});
/** Cuántas veces dibuja cada persona en «Todos contra todos», según la gente que hay. */
const ROUNDS = freezeAll({ short: { 3: 2, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1 }, normal: { 3: 3, 4: 2, 5: 2, 6: 1, 7: 1, 8: 1 }, long: { 3: 4, 4: 3, 5: 3, 6: 2, 7: 2, 8: 2 } });
/** «¡Todos a la vez!»: en una de cada tres casillas, o siempre (mesas grandes: nadie espera). */
export const TOGETHER = freezeAll({ some: 'En una de cada tres casillas', always: 'En todas las casillas' });
/** Las ayudas: fichas de letras y pistas. `auto`: solo quien está en 1.º o en 2.º. */
export const HELPS = freezeAll({ auto: 'Solo en 1.º y 2.º', on: 'Para todos', off: 'Sin ayudas' });
export const HELP_UP_TO = 2;
/** Cómo se contesta. `voice`: su equipo lo dice en alto y quien dibuja toca «¡La tienen!». Solo si están en el mismo sitio, y nunca en «Todos contra todos». */
export const ANSWERS = freezeAll({ write: 'Escribiendo', voice: 'En voz alta' });
export const PACES = freezeAll({ normal: 'Un minuto por dibujo; en 1.º y 2.º, minuto y medio', calm: 'Con calma: minuto y medio' });
export const WORDS = freezeAll({ fun: 'Palabras de siempre', class: 'Palabras de clase' });
/** En inglés sale la palabra en inglés. `both`: vale contestar en inglés o en español · `only`: solo en inglés. */
export const ENGLISH = freezeAll({ off: 'En español', both: 'En inglés: vale contestar en los dos idiomas', only: 'En inglés, y se contesta en inglés' });
/** Minutos a los que se avisa de la última vuelta. null: según el largo (endOf). Lo usa el profe para que todas las mesas acaben a la vez. */
export const ENDINGS = Object.freeze([null, 5, 10, 15, 20, 25]);
export const TOPICS_MAX = 6;

/**
 * @typedef {{ mode:'teams'|'all'|'duo', teams:'auto'|2|3|4, length:'short'|'normal'|'long', together:'some'|'always', help:'auto'|'on'|'off', pace:'normal'|'calm',
 *   words:'fun'|'class', topics:string[], grade:number|null, english:'off'|'both'|'only', list:number|null, minutes:number|null, watch:boolean }} DrawConfig
 *   topics: ids del banco de palabras de clase ([]: los del curso) · grade: de qué curso son las palabras (null: el más bajo de la mesa) · list: una lista del profe
 */
export const defaultConfig = () => ({
  mode: 'teams', teams: 'auto', length: 'normal', together: 'some', help: 'auto', pace: 'normal', words: 'fun', topics: [], grade: null, english: 'off', list: null, minutes: null, watch: true, answer: 'write',
});
const has = (table) => (x) => typeof x === 'string' && Object.hasOwn(table, x);
const CHECKS = {
  mode: has(MODES), teams: (x) => x === 'auto' || x === 2 || x === 3 || x === 4, length: has(LENGTHS), together: has(TOGETHER), help: has(HELPS), pace: has(PACES), words: has(WORDS),
  topics: (x) => Array.isArray(x) && x.length <= TOPICS_MAX && new Set(x).size === x.length && x.every((id) => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id)),
  grade: (x) => x === null || (Number.isInteger(x) && x >= 1 && x <= 6), english: has(ENGLISH), list: (x) => x === null || (Number.isInteger(x) && x > 0),
  minutes: (x) => ENDINGS.includes(x), watch: (x) => typeof x === 'boolean', answer: has(ANSWERS),
};
/**
 * Aplica un parche y dice qué falla. Si falla algo, no cambia nada. Las claves que no conoce no cuentan. Que un tema o una lista existan, y que esa lista sea del
 * profe de esa clase, lo mira el servidor: aquí no se sabe.
 * @returns {{ config: DrawConfig, problem: { field:string, message:string }|null }}
 */
export function mergeConfig(config, patch = {}) {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return { config, problem: { field: 'config', message: 'La configuración no es válida.' } };
  const next = { ...config };
  for (const [key, ok] of Object.entries(CHECKS)) {
    if (patch[key] === undefined) continue;
    if (!ok(patch[key])) return { config, problem: { field: key, message: key === 'topics' ? `Puedes elegir hasta ${TOPICS_MAX} temas.` : 'Elige una de las opciones.' } };
    next[key] = Array.isArray(patch[key]) ? [...patch[key]] : patch[key];
  }
  if (next.words === 'fun') { next.topics = []; next.list = null; }
  if (next.mode === 'all') next.answer = 'write';
  return { config: next, problem: null };
}
/** Para las estadísticas. No hay cola: nadie juega con desconocidos. */
export const variantOf = ({ words }) => (words === 'class' ? 'class' : 'classic');

// ═════════════════════════ Tiempos, topes y puntos ═════════════════════════
/**
 * En milisegundos. `look`: mirar la palabra antes de que corra el minuto (acaba antes con «¡Lista!») · `draw`: el dibujo · `duo`: los dos minutos de «A dúo» · `roll`: si
 * nadie toca el dado, se tira solo · `show`: cuál era · `idle`: sin una sola raya, el lápiz pasa a otra persona · `end`: suena la última vuelta, según el largo.
 * Las ayudas salen a mitad del dibujo (`half`) y a tres cuartos (`late`).
 */
export const TIMES = freezeAll({
  normal: { look: 10 * SECOND, lookAll: 15 * SECOND, draw: 60 * SECOND, half: 30 * SECOND, late: 45 * SECOND, duo: 120 * SECOND, roll: 5 * SECOND, show: 5 * SECOND, showAll: 8 * SECOND, idle: 20 * SECOND, undo: 3 * SECOND, end: { short: 10 * MINUTE, normal: 15 * MINUTE, long: 25 * MINUTE } },
  calm: { look: 20 * SECOND, lookAll: 25 * SECOND, draw: 90 * SECOND, half: 45 * SECOND, late: 68 * SECOND, duo: 180 * SECOND, roll: 8 * SECOND, show: 8 * SECOND, showAll: 12 * SECOND, idle: 35 * SECOND, undo: 3 * SECOND, end: { short: 15 * MINUTE, normal: 22 * MINUTE, long: 35 * MINUTE } },
});
export const timesOf = (config) => TIMES[config.pace === 'calm' ? 'calm' : 'normal'];
/** Cuándo suena la última vuelta, en milisegundos desde que se empieza: a la hora que se haya puesto o, si no, según el largo. A dúo no hay: null. */
export const endOf = (config) => (config.mode === 'duo' ? null : config.minutes ? config.minutes * MINUTE : timesOf(config).end[config.length]);
/** Lo que tarda en verse cada suceso: el dado y la ficha que avanza. El reloj siguiente no empieza hasta entonces. */
export const eventMs = ({ t, from = 0, to = 0 }) => (t === 'roll' ? 900 + 180 * (to - from) : t === 'merge' || t === 'join' ? 1500 : 0);
export const LIMITS = Object.freeze({
  deck: 20,               // tarjetas de cada tipo que se preparan al empezar (con un solo tema, el triple): el estado cabe de sobra en 64 KB
  said: 8,                // lo último que ha dicho la gente, para quien vuelve a entrar
  saidEach: 12,           // palabras de una persona que ven los demás en un dibujo; a partir de ahí, solo las ve quien las escribe
  loud: 12,               // en mesas de más gente, los intentos no se enseñan a nadie
  log: 40,                // dibujos que se recuerdan para el final
  aside: 6,               // dibujos con tinta que ya no cuentan y se guardan un rato, para el profe
  seen: 120,              // palabras que se recuerdan en la mesa, para que la revancha empiece por las que no han salido
  waits: 2,               // turnos que se espera a un equipo que se ha quedado con una sola persona porque la otra no contesta
  drawings: 150,          // tope técnico
  quick: 15,              // segundos: acertar antes puede salir en «Lo mejor de la partida»
  stubborn: 8,            // palabras probadas: desde aquí, «no se rinde»
  extraTiles: 3,          // letras de más en las fichas (2 en palabras cortas)
});
/**
 * Todos contra todos. Quien adivina: 3 en la primera mitad del tiempo y 2 en la segunda, así que correr da un punto y nada más. Quien dibuja: 1 si lo pilla alguien, 2 si lo
 * pilla la mitad y 4 si lo pilla todo el mundo: la última persona que lo entiende es la que más le da. Comparado con otras tres maneras (docs/DIBUJA.md).
 */
export const POINTS = freezeAll({ guess: { early: 3, late: 2 }, draw: { some: 1, half: 2, every: 4 } });
export const DIE = 6;

// ═════════════════════════ Cuántas personas ═════════════════════════
/** @returns {{ min:number, max:number }} las que caben con esa configuración */
export function seatsOf({ mode, teams }) {
  const { min, max } = MODES[mode];
  return { min: mode === 'teams' && teams !== 'auto' ? teams * 2 : min, max };
}
/** La manera que va mejor con esa gente: es lo que propone la espera. */
export const modeFor = (people) => (people <= 2 ? 'duo' : people === 3 ? 'all' : 'teams');
/**
 * ¿Se puede empezar así? null: sí. Si no, qué se dice y qué se propone (`patch`).
 * @returns {null | { field:'mode'|'teams', message:string, patch:object|null, button:string|null }}
 */
export function fits(config, people) {
  const { min, max } = seatsOf(config);
  if (people < 2) return { field: 'mode', message: 'Hace falta otra persona para empezar.', patch: null, button: null };
  if (people >= min && people <= max) return null;
  if (config.mode === 'teams' && people >= MODES.teams.min) return { field: 'teams', message: `Para ${config.teams} equipos hacen falta ${min} personas.`, patch: { teams: 'auto' }, button: 'Con dos equipos' };
  const mode = modeFor(people), name = MODES[config.mode].name;
  return { field: 'mode', message: people < min ? `${name}: hacen falta ${min} personas y sois ${people}.` : `${name}: como mucho, ${max} personas, y sois ${people}.`, patch: mode === 'teams' ? { mode, teams: 'auto' } : { mode }, button: `Jugar ${MODES[mode].name.toLowerCase()}` };
}
/** Cuántos equipos salen. `auto`: dos, que es como menos se espera; con 9 o más personas, tres. Nunca un equipo de una persona. */
export const teamsFor = ({ teams }, people) => Math.max(2, Math.min(teams === 'auto' ? (people >= 9 ? 3 : 2) : teams, Math.floor(people / 2)));
/**
 * Los equipos, a suertes y parejos: nadie elige capitanes ni se queda para el final. Se igualan primero en gente y luego en cursos.
 * @param {Array<{ base?:number, team?:number|null }>} seats  `team`: el que ha elegido en la espera; se respeta mientras no queden desparejados
 * @returns {number[][]} asientos de cada equipo
 */
export function split(seats, count, rnd) {
  const teams = Array.from({ length: count }, () => []), grade = (i) => seats[i].base ?? 3, sum = (list) => list.reduce((n, i) => n + grade(i), 0);
  const order = seats.map((_, i) => ({ i, r: rnd() })), chose = (i) => Number.isInteger(seats[i].team) && seats[i].team >= 0 && seats[i].team < count;
  for (const { i } of order) if (chose(i)) teams[seats[i].team].push(i);
  for (const { i } of order.filter((x) => !chose(x.i)).sort((a, b) => grade(b.i) - grade(a.i) || a.r - b.r)) {
    const mark = new Map(teams.map((team) => [team, rnd()]));
    [...teams].sort((a, b) => a.length - b.length || sum(a) - sum(b) || mark.get(a) - mark.get(b))[0].push(i);
  }
  for (;;) {
    const bySize = [...teams].sort((a, b) => b.length - a.length), big = bySize[0], small = bySize.at(-1);
    if (big.length - small.length <= 1) return teams;
    const at = big.findLastIndex((i) => !chose(i));
    small.push(...big.splice(at < 0 ? big.length - 1 : at, 1));
  }
}

// ═════════════════════════ El camino ═════════════════════════
/** Casillas hasta el marco. La 0 es el estuche, de donde salen todos. */
export const lenOf = ({ length }, teams) => LENGTHS[length].squares[teams];
/** Dibujos por persona en «Todos contra todos». */
export const roundsOf = ({ length }, people) => ROUNDS[length][Math.min(8, Math.max(3, people))];
/**
 * Qué hay en una casilla. En la salida, en la meta y en una de cada tres: «¡Todos a la vez!», con palabra sorpresa. En las demás, los tipos se van turnando.
 * @param {number} at @param {{ len:number, types:string[], together:'some'|'always' }} way
 * @returns {{ all:boolean, type:string|null }} type null: sorpresa, puede tocar cualquiera
 */
export function squareAt(at, { len, types, together }) {
  if (at <= 0 || at >= len) return { all: true, type: types.length === 1 ? types[0] : null };
  if (together === 'always') return { all: true, type: types[(at - 1) % types.length] };
  return at % 3 === 0 ? { all: true, type: types.length === 1 ? types[0] : null } : { all: false, type: types[(at - Math.floor(at / 3) - 1) % types.length] };
}
/** El camino entero, para pintarlo: de la 0 a la meta. */
export const path = (way) => Array.from({ length: way.len + 1 }, (_, at) => squareAt(at, way));

// ═════════════════════════ Ayudas ═════════════════════════
/** ¿Juega con ayudas? `grade`: su curso; sin curso puesto, no. */
export const helped = ({ help }, grade) => help === 'on' || (help === 'auto' && Number.isInteger(grade) && grade <= HELP_UP_TO);
/** Cómo responde: 'write', con el teclado · 'tiles', con fichas de letras. `wants`: lo que haya elegido en sus Ajustes o le haya puesto el profe; va por delante de todo. */
export const howFor = (config, grade, wants = null) => (wants === 'tiles' || wants === 'write' ? wants : helped(config, grade) && Number.isInteger(grade) && grade <= HELP_UP_TO ? 'tiles' : 'write');

/** El ritmo de esa mesa: si juega alguien de 1.º o de 2.º, «Con calma» sin que nadie lo pida, menos con «Sin ayudas»: leer la tarjeta ya les lleva los diez segundos. `grades`: el curso de cada cual, o null. */
export const paceFor = ({ pace, help }, grades) => (pace === 'calm' || (help !== 'off' && grades.some((g) => Number.isInteger(g) && g <= HELP_UP_TO)) ? 'calm' : 'normal');

// ═════════════════════════ Lo que se lee en la espera ═════════════════════════
/** Minutos, medidos con personas de mentira sobre estas mismas reglas (docs/DIBUJA.md): por equipos, según cuántos equipos haya; todos contra todos, de 3 a 8 personas. */
const MINUTES = freezeAll({
  teams: { short: { 2: 5, 3: 6, 4: 5 }, normal: { 2: 10, 3: 11, 4: 11 }, long: { 2: 15, 3: 17, 4: 16 } },
  all: { short: [5, 4, 5, 6, 7, 8], normal: [8, 7, 10, 6, 7, 8], long: [11, 11, 15, 12, 14, 16] },
  duo: 5,
});
export function minutesOf(config, people = 4) {
  if (config.mode === 'duo') return MINUTES.duo;
  const usual = config.mode === 'teams' ? MINUTES.teams[config.length][teamsFor(config, people)] : MINUTES.all[config.length][Math.min(8, Math.max(3, people)) - 3];
  return config.minutes ? Math.min(config.minutes + 2, usual) : usual;
}
/** Lo que se juega, en líneas cortas. Solo se dice lo que cambia de lo de siempre. */
export function describe(config, people = 4) {
  const duo = config.mode === 'duo', teams = config.mode === 'teams';
  return [
    { id: 'mode', text: teams ? `${teamsFor(config, people)} equipos` : MODES[config.mode].name },
    { id: 'length', text: duo ? 'Dos minutos cada persona' : `${LENGTHS[config.length].name}, unos ${minutesOf(config, people)} min` },
    { id: 'words', text: WORDS[config.words] },
    config.english !== 'off' && { id: 'english', text: ENGLISH[config.english] },
    teams && config.together === 'always' && { id: 'together', text: '¡Todos a la vez! siempre' },
    config.answer === 'voice' && { id: 'answer', text: 'En voz alta' },
    config.pace === 'calm' && { id: 'pace', text: 'Con calma' },
    config.help !== 'auto' && { id: 'help', text: config.help === 'on' ? 'Con pistas y fichas' : 'Sin ayudas' },
    config.minutes && !duo && { id: 'minutes', text: `Última vuelta a los ${config.minutes} min` },
    !config.watch && { id: 'watch', text: 'Sin mirar' },
  ].filter(Boolean);
}
/** El consejo de la espera. Con mucha gente en dos equipos se dibuja poco: mejor que nadie espere. @returns {null | { patch:object, text:string, button:string }} */
export function advice(config, people) {
  if (config.mode !== 'teams' || people < 9 || config.together === 'always') return null;
  return { patch: { together: 'always' }, text: `Sois ${people}. Si siempre es «¡Todos a la vez!», nadie espera.`, button: 'Que sea siempre' };
}

// ═════════════════════════ Una clase en mesas ═════════════════════════
/**
 * Cuánta gente va en cada mesa: de cuatro, que es como más se dibuja y se adivina, y de cinco donde haga falta. Nunca queda nadie fuera ni una mesa de menos de cuatro.
 * @returns {number[]} de mayor a menor. Con menos de 4, una sola mesa
 */
export function tablesFor(people) {
  if (people < 4) return people > 0 ? [people] : [];
  const tables = Math.floor(people / 4), more = people - tables * 4;
  return Array.from({ length: tables }, (_, i) => 4 + Math.floor(more / tables) + (i < more % tables ? 1 : 0));
}

/** Cada mesa de una clase tiene su dibujo (el icono que se llama igual) y su nombre: «Mesa del cohete». Son tantos como mesas caben; el servidor da el primero que esté libre. */
export const SIGNS = freezeAll({
  cohete: 'del cohete', planeta: 'del planeta', robot: 'del robot', corona: 'de la corona', rayo: 'del rayo', estrella: 'de la estrella', corazon: 'del corazón', regalo: 'del regalo', mochila: 'de la mochila', mapa: 'del mapa',
  camara: 'de la cámara', reloj: 'del reloj', escudo: 'del escudo', copo: 'del copo', gema: 'de la gema', moneda: 'de la moneda', bandera: 'de la bandera', candado: 'del candado', fuego: 'del fuego', casa: 'de la casa',
});

// ═════════════════════════ Jugadas, sucesos y frases ═════════════════════════
/**
 * Todas van sueltas (no miran `turnSeq`): adivina quien no tiene el turno. Cada una lleva `n`, el número del dibujo, para que lo que llega tarde no conteste al siguiente.
 *   ready · change            quien dibuja: ¡Lista! · otra palabra (una vez por dibujo, antes de empezar)
 *   guess { verdict, why, word }   un intento. Los tres los pone el servidor (judge, en ./adivinar.js), nunca el cliente: ver VERDICTS
 *   roll                      el equipo que ha acertado tira el dado          pass   a dúo: esta no, otra
 *   ink                       la primera raya. La manda el servidor al recibir tinta, nunca el cliente
 *   letters                   quien no dibuja: «¡Sin letras!»
 *   draws { on }              «Prefiero adivinar»: no me des el lápiz      how { how }   responder con el teclado o con fichas
 */
export const LOOSE = Object.freeze(['ready', 'change', 'guess', 'roll', 'pass', 'ink', 'letters', 'draws', 'how', 'claim', 'undo']);
/** Qué se contesta a quien lo intenta: 'right' es esa · 'near' por una letra · 'part' una parte sí · 'lang' es esa, pero en el otro idioma · 'no'. */
export const VERDICTS = Object.freeze(['right', 'near', 'part', 'lang', 'no']);
export const EVENTS = Object.freeze(['deal', 'turn', 'change', 'draw', 'guess', 'try', 'got', 'letters', 'right', 'skip', 'show', 'roll', 'pencil', 'halt', 'wait', 'move', 'join', 'merge', 'bell', 'tie', 'left', 'rest', 'back', 'end', 'claim', 'undo']);
/** Por qué ha acabado. {team}, {name}, {n}. Nunca se dice quién ha quedado detrás. */
export const ENDS = freezeAll({
  goal: '¡{team} han llegado al marco!',
  lap: 'Se acabó el tiempo. ¡{team} iban por delante!',
  tie: '¡Empate! Habéis llegado igual de lejos.',
  together: '¡Al marco, y todos juntos!',
  points: '¡{name} tiene más puntos!',
  duo: 'Entre las dos personas habéis sacado {n}.',
  gone: 'Los demás se han ido. ¡{team} se quedan con la partida!',
  teacher: 'Tu profe ha cerrado la mesa. Lo que habíais hecho cuenta.',
  alone: 'No queda nadie más en la mesa.',
  broken: 'La mesa se ha estropeado. ¡Lo sentimos!',
});
/** «Lo mejor de la partida», para toda la mesa y con nombres (`final.best`). `{n}` va en letra hasta diez. La palabra, sin artículo: el banco no sabe si es «el» o «la». */
export const BEST = freezeAll({
  fast: '{name}: ¡qué vista! Adivinó {word} en {n} segundos.',
  clear: '{name}: ¡se entiende todo! Adivinaron sus {n} dibujos.',
  mix: 'La más liosa: {word}. Dijisteis {said}.',
  tries: '{name}: no se rinde. Probó {n} palabras.',
  secret: '{name}: ¡buen ojo! Pilló {n} en secreto.',
  together: '{name}: ¡qué reflejos! Ganó «¡Todos a la vez!».',
  guessed: '{name}: ¡qué puntería! Acertó {n} palabras.',
  drawn: '{name}: ¡qué arte! Hizo {n} dibujos.',
});
/** Lo de cada cual (`final.you.moments`), de lo más raro a lo más corriente: siempre bueno y siempre verdad. `own`: es de quien lo recibe. */
export const MOMENTS = freezeAll({
  last: { own: true, one: 'La última la has sacado tú', text: 'La última la has sacado tú' },
  run: { own: true, text: 'Racha de {n} seguidas con tu equipo' },
  every: { own: true, one: 'Un dibujo tuyo lo ha pillado todo el mundo', text: '{n} dibujos tuyos los ha pillado todo el mundo' },
  together: { own: true, one: 'Has ganado un «¡Todos a la vez!»', text: 'Has ganado {n} veces «¡Todos a la vez!»' },
  understood: { own: true, one: 'Te han adivinado un dibujo', text: 'Te han adivinado {n} dibujos' },
  guessed: { own: true, one: 'Has acertado una palabra', text: 'Has acertado {n} palabras' },
  secret: { own: true, one: 'Has pillado una en secreto', text: 'Has pillado {n} en secreto' },
  drawn: { own: true, one: 'Has hecho un dibujo', text: 'Has hecho {n} dibujos' },
  mix: { own: false, text: 'Con {word} dijisteis: {said}' },
});
