// TriviGalaxia — reglas compartidas entre servidor y cliente.
// Este archivo es el CONTRATO del juego: el servidor es la autoridad, el cliente
// lo usa solo para mostrar (previsualizar puntos, barras de nivel, textos...).
// Se sirve estáticamente en /shared/constants.js. Sin dependencias, ESM puro.

// Los dos nombres, solo aquí (lo vigila tests/unit/nombre.test.js). Lo de dentro (base de datos, cachés, formatos…) sigue siendo «trivigalaxia».
export const GAME_NAME = 'MultiGalaxia';        // la web entera
export const TRIVIA_NAME = 'TriviGalaxia';      // uno de sus juegos: el de preguntas
export const MASCOT_NAME = 'Lumi';

// ---------- Dificultad ----------
// d = 1 (1.º-2.º), 2 (3.º-4.º), 3 (5.º-6.º), 4 (Experto: para retarse, más allá de 6.º). 'auto' = adaptativa.
// Experto (decisión del dueño): nadie empieza en él por su curso (gradeToDifficulty no llega a 4); se elige
// o se alcanza acertando con la Automática. La dificultad está en la pregunta, no en leer deprisa: por eso ninguna
// baja de 20 s. Difícil tenía 15 y, con el panel táctil de un portátil, casi todo se iba en leer (decisión del dueño).
// El bonus de velocidad (fracción del tiempo que queda) sigue topado en +50 %.
export const DIFFICULTIES = {
  1: { id: 1, key: 'facil', name: 'Fácil', grades: '1.º y 2.º', ages: '6-8 años', seconds: 25, mult: 1, icon: '🌱' },
  2: { id: 2, key: 'media', name: 'Media', grades: '3.º y 4.º', ages: '8-10 años', seconds: 20, mult: 1.5, icon: '🚀' },
  3: { id: 3, key: 'dificil', name: 'Difícil', grades: '5.º y 6.º', ages: '10-12 años', seconds: 20, mult: 2, icon: '🔥' },
  4: { id: 4, key: 'experto', name: 'Experto', grades: 'Para retarse (más allá de 6.º)', ages: '11+ y adultos', seconds: 20, mult: 2.5, icon: '🎓' },
};
/** Ids de dificultad numéricos en orden: [1, 2, 3, 4]. Úsalo en vez de escribir la lista a mano. */
export const DIFFICULTY_IDS = Object.freeze(Object.values(DIFFICULTIES).map((d) => d.id));
export const MAX_DIFFICULTY = DIFFICULTY_IDS[DIFFICULTY_IDS.length - 1];
/** La dificultad más alta a la que se llega por el curso (Experto nunca se asigna por curso). */
export const MAX_GRADE_DIFFICULTY = 3;
export const DIFFICULTY_AUTO = 'auto'; // empieza en la del curso del jugador y se adapta (de 1 a autoMaxDifficulty(curso))
export const GRADES = [1, 2, 3, 4, 5, 6]; // curso de primaria
export const gradeToDifficulty = (grade) => (grade <= 2 ? 1 : grade <= 4 ? 2 : 3);
/** Primer curso en el que el juego puede subir solo hasta Experto (decisión del dueño: 5.º y 6.º). */
export const EXPERT_AUTO_MIN_GRADE = 5;
/** Tope al que la dificultad sube sola (Automática y Supervivencia) según el curso. Elegir Experto a mano no tiene tope. */
export const autoMaxDifficulty = (grade) => (grade >= EXPERT_AUTO_MIN_GRADE ? MAX_DIFFICULTY : MAX_GRADE_DIFFICULTY);

// Adaptativa: sube tras 3 aciertos seguidos (hasta autoMaxDifficulty: Experto solo en 5.º-6.º), baja tras 2 fallos seguidos.
export const ADAPTIVE = { upAfterCorrect: 3, downAfterWrong: 2 };

// ---------- Puntuación ----------
export const SCORING = {
  base: 100,           // puntos base por acierto (× mult de dificultad)
  speedBonusMax: 0.5,  // hasta +50 % si respondes al instante (lineal con el tiempo restante)
  comboStart: 3,       // a partir de 3 aciertos seguidos hay combo
  comboStep: 0.1,      // +10 % por cada acierto de combo
  comboMax: 0.5,       // tope +50 %
};

/** Puntos de UNA respuesta correcta. remainingRatio ∈ [0,1], streak = aciertos seguidos INCLUYENDO este. */
export function pointsForAnswer({ difficulty, remainingRatio, streak, doublePoints = false }) {
  const mult = DIFFICULTIES[difficulty]?.mult ?? 1;
  const speed = 1 + SCORING.speedBonusMax * Math.max(0, Math.min(1, remainingRatio));
  const comboSteps = Math.max(0, streak - SCORING.comboStart + 1);
  const combo = 1 + Math.min(SCORING.comboMax, comboSteps * SCORING.comboStep);
  const pts = Math.round(SCORING.base * mult * speed * combo);
  return doublePoints ? pts * 2 : pts;
}
/** Puntos de una pregunta de unir u ordenar a medias (docs/FORMATOS.md §4). share ∈ [0,1]: parte acertada. Sin bono de rapidez ni de racha. */
export function partialPoints({ difficulty, share, doublePoints = false }) {
  const mult = DIFFICULTIES[difficulty]?.mult ?? 1;
  const pts = Math.round(SCORING.base * mult * Math.max(0, Math.min(1, share)));
  return doublePoints ? pts * 2 : pts;
}

// ---------- Modos ----------
export const SOLO_MODES = {
  classic:  { id: 'classic',  name: 'Partida rápida', icon: '⚡', questions: 10, desc: '10 preguntas de los planetas que elijas.' },
  timeattack: { id: 'timeattack', name: 'Contrarreloj', icon: '⏱️', seconds: 60, maxSeconds: 180, desc: '60 segundos. ¡Acierta todas las que puedas!' },
  survival: { id: 'survival', name: 'Supervivencia', icon: '❤️', lives: 3, desc: '3 vidas. Cada vez más difícil. ¿Hasta dónde llegas?' },
  ladder:   { id: 'ladder',   name: 'Escalera estelar', icon: '🪜', questions: 15, desc: '15 preguntas, cada una con más premio. ¿Te plantas o sigues subiendo?' },
  adventure: { id: 'adventure', name: 'Campaña', icon: '🪐', desc: 'Conquista los 10 niveles de cada planeta y vence al jefe.' },
  daily:    { id: 'daily',    name: 'Reto diario', icon: '📅', questions: 10, desc: 'Las mismas 10 preguntas para todos. Una vez al día.' },
  review:   { id: 'review',   name: 'Repaso', icon: '🧠', questions: 10, desc: 'Vuelve a intentar las preguntas que fallaste.' },
  homework: { id: 'homework', name: 'Deberes', icon: '📚', desc: 'Los deberes que manda tu profe, sin prisas.' },
  assignment: { id: 'assignment', name: 'Deberes', icon: '📚', desc: 'Los deberes que manda tu profe, parada a parada.' },
};
export const ONLINE_MODES = {
  quick:   { id: 'quick',   name: 'Batalla rápida', icon: '⚔️', minPlayers: 2, maxPlayers: 4, questions: 7, ranked: true },
  private: { id: 'private', name: 'Sala privada', icon: '🔑', minPlayers: 2, maxPlayers: 8 },
  class:   { id: 'class',   name: 'Modo clase', icon: '🏫', minPlayers: 1, maxPlayers: 40 },
};

// ---------- Escalera estelar (id interno: ladder; contrato en docs/ESCALERA.md) ----------
// 15 preguntas de cuatro opciones, sin reloj. Cada acierto sube un peldaño; un fallo termina la partida y deja el premio de la
// última estación pasada; plantarse deja el del último peldaño superado. Tres comodines propios, uno de cada por partida.
// La «tabla» de una partida es su dificultad de salida (1-4): la elegida, o la del curso con la Automática.
export const LADDER = Object.freeze({
  steps: 15,                // peldaños = preguntas
  safeSteps: Object.freeze([5, 10]),   // «estaciones espaciales»: al fallar se cae a la última que se pasó
  tierSize: 5,              // preguntas de cada tramo; con la Automática, cada tramo es un nivel más difícil (ladderDifficulties)
  minQuestions: 15,         // preguntas de cuatro opciones y sin sonido que hacen falta entre lo elegido
  lifelines: Object.freeze(['half', 'crowd', 'lumi']),
  // Espera entre confirmar y ver si es correcta, según el tramo (preguntas 1-5, 6-10 y 11-15). Con «menos movimiento», ninguna.
  suspenseMs: Object.freeze([1800, 2400, 3200]),
  // Monedas de cada peldaño, por tabla. Estación 1 = lo que dan 5 aciertos de una Partida rápida de esa dificultad;
  // estación 2 = una Partida rápida perfecta (10 aciertos + bonus); la cima = tres veces eso, que es el tope (decisión del dueño).
  coins: Object.freeze({
    1: Object.freeze([2, 4, 7, 10, 15, 20, 26, 34, 44, 55, 70, 88, 110, 135, 165]),
    2: Object.freeze([3, 7, 12, 18, 25, 32, 40, 50, 62, 75, 95, 120, 150, 185, 225]),
    3: Object.freeze([4, 9, 15, 22, 30, 38, 47, 58, 70, 85, 108, 136, 170, 210, 255]),
    4: Object.freeze([5, 12, 20, 29, 40, 51, 63, 76, 90, 105, 133, 168, 210, 260, 315]),
  }),
  // Puntos de cada peldaño (× mult de la tabla): los del peldaño con el que se termina son la puntuación de la partida.
  // La cima de Experto son 10 000: justo lo más que una partida suma a la clasificación semanal.
  points: Object.freeze([100, 200, 300, 400, 500, 650, 800, 1000, 1250, 1500, 1800, 2200, 2700, 3300, 4000]),
});
/** Los tres comodines de la Escalera estelar (no son los de POWERUPS: no se compran ni se guardan). */
export const LADDER_LIFELINES = Object.freeze({
  half:  Object.freeze({ id: 'half',  name: 'Mitad', desc: 'Quita dos respuestas que no son.' }),
  crowd: Object.freeze({ id: 'crowd', name: 'El público', desc: 'Votan los habitantes de la galaxia. ¡A veces se equivocan!' }),
  lumi:  Object.freeze({ id: 'lumi',  name: 'Llamada a Lumi', desc: 'Lumi te cuenta lo que sabe. Nunca te engaña.' }),
});
/** Tramo (0, 1 o 2) de la pregunta n.º `question` (1-15). */
export const ladderTier = (question) => Math.max(0, Math.min(2, Math.floor((question - 1) / LADDER.tierSize)));
/** Monedas del peldaño `step` (0-15) en la tabla `table` (1-4). Con 0 peldaños, nada. */
export const ladderCoins = (table, step) => (step > 0 ? LADDER.coins[table]?.[Math.min(step, LADDER.steps) - 1] ?? 0 : 0);
/** Puntos del peldaño `step` (0-15) en la tabla `table` (1-4). */
export const ladderPoints = (table, step) => (step > 0 ? Math.round(LADDER.points[Math.min(step, LADDER.steps) - 1] * (DIFFICULTIES[table]?.mult ?? 1)) : 0);
/** Última estación pasada con `step` peldaños superados: 0, 5 o 10 (con los 15, la cima no hace falta: ya no se puede caer). */
export const ladderSafeStep = (step) => LADDER.safeSteps.filter((safe) => safe <= step).at(-1) ?? 0;
/**
 * Dificultad de cada una de las 15 preguntas. Elegida a mano, las 15 son de ese nivel (decisión del dueño, 25-dic). Solo sube con la
 * Automática: 1-5 a la del curso, 6-10 un nivel más y 11-15 dos más, sin pasar de su tope (Experto solo en 5.º y 6.º). El servidor
 * pasa después cada una por las dificultades que el profe tenga encendidas (la encendida más alta que no la supere).
 * @param {1|2|3|4|'auto'} difficulty  @param {number} grade curso (1-6)
 * @param {number|null} [start] nivel de salida, si no es el elegido o el del curso (tabla que baja, nivel apagado por el profe)
 * @returns {number[]}
 */
export function ladderDifficulties(difficulty, grade, start = null) {
  if (difficulty !== DIFFICULTY_AUTO) return Array(LADDER.steps).fill(start ?? difficulty);
  const base = start ?? gradeToDifficulty(grade), top = autoMaxDifficulty(grade);
  return Array.from({ length: LADDER.steps }, (_, i) => Math.min(top, base + Math.floor(i / LADDER.tierSize)));
}

// ---------- Campaña (id interno: adventure) ----------
export const ADVENTURE = {
  levelsPerPlanet: 10,      // el nivel 10 es el jefe
  questionsPerLevel: 8,
  bossQuestions: 12,
  bossLives: 3,
  // estrellas por aciertos en un nivel normal (de 8): 5→1★, 7→2★, 8→3★. Menos de 5 = no superado.
  starThresholds: [5, 7, 8],
  // jefe (de 12, con 3 vidas): sobrevivir = 1★, ≤1 fallo = 2★, 0 fallos = 3★
};
export function starsForLevel(correct, total = ADVENTURE.questionsPerLevel) {
  const r = correct / total;
  if (r >= 1) return 3;
  if (r >= 7 / 8) return 2;
  if (r >= 5 / 8) return 1;
  return 0;
}

// ---------- Economía ----------
export const ECONOMY = {
  startCoins: 150,
  startGems: 5,
  coinsPerCorrect: 3,       // × mult de dificultad (redondeado)
  xpPerCorrect: 10,         // × mult de dificultad
  xpGameCompleted: 20,
  coinsPerfectGame: 25,     // bonus por partida sin fallos (≥ 8 preguntas)
  coinsOnlineWin: 40,
  coinsOnlinePlay: 10,
  coinsPerStar: 10,         // primera vez que se consigue cada estrella de campaña
  coinsBossFirstWin: 100,
  gemsBossFirstWin: 3,
  dailyChallengeCoins: 60,
  levelUpCoins: 50,         // lo mínimo que acompaña a CADA nivel; el premio de cada uno está en shared/levels.js
  levelUpGems: 1,
  chestEveryLevels: 5,      // cofre de madera cada 5 niveles (en los de rango, cada 10, uno mejor: shared/levels.js)
  dailyGameCoinCap: 1500,   // tope diario de monedas por partidas (anti-farmeo)
};
export const MAX_LEVEL = 100;
// Curva de niveles (docs/NIVELES.md §5): el primero cuesta 60 XP (una partida terminada), cada uno 40 más que el
// anterior y ninguno pasa de 1500 (unas 11 partidas). Antes era 100 + 50·(nivel − 1), sin tope: cada nivel cuesta
// ahora menos que antes, así que con la misma XP nadie queda en un nivel más bajo (la curva de antes sigue en
// shared/levels.js → legacyXpToNext, para pagar a quien sube por el cambio).
export const LEVEL_XP = Object.freeze({ first: 60, step: 40, cap: 1500 });
/** XP necesaria para pasar DEL nivel `level` al siguiente. */
export const xpToNext = (level) => Math.min(LEVEL_XP.cap, LEVEL_XP.first + LEVEL_XP.step * (level - 1));
/** Devuelve { level, xpInLevel, xpToNext } a partir de la XP total. */
export function levelFromXp(totalXp) {
  let level = 1, rest = totalXp;
  while (level < MAX_LEVEL && rest >= xpToNext(level)) { rest -= xpToNext(level); level++; }
  return { level, xpInLevel: rest, xpToNext: level >= MAX_LEVEL ? 0 : xpToNext(level) };
}

// Los siete premios del calendario: avanza uno cada vez que se recoge, y después del 7 vuelve al 1.
export const DAILY_LOGIN_REWARDS = [
  { day: 1, coins: 50 },
  { day: 2, coins: 75 },
  { day: 3, coins: 100, powerup: 'fifty' },
  { day: 4, coins: 125 },
  { day: 5, coins: 150, gems: 2 },
  { day: 6, coins: 200, powerup: 'shield' },
  { day: 7, coins: 300, gems: 5, chest: 'gold' },
];

// ---------- Comodines ----------
export const POWERUPS = {
  fifty:  { id: 'fifty',  name: '50/50', icon: '✂️', price: 60, desc: 'Elimina dos respuestas incorrectas.' },
  freeze: { id: 'freeze', name: 'Congelar', icon: '❄️', price: 50, desc: 'Para el reloj 10 segundos.' },
  double: { id: 'double', name: 'Doble', icon: '✖️2', price: 80, desc: 'Esta pregunta vale el doble.' },
  shield: { id: 'shield', name: 'Escudo', icon: '🛡️', price: 90, desc: 'Si fallas, tienes otra oportunidad.' },
  skip:   { id: 'skip',   name: 'Saltar', icon: '⏭️', price: 40, desc: 'Cambia la pregunta por otra.' },
};
export const POWERUP_LIMITS = { perGame: 3, perQuestion: 1, startInventory: { fifty: 2, freeze: 2, shield: 1 } };
// En verdadero/falso el 50/50 no está disponible. En modo clase y reto diario no hay comodines.

// ---------- Cofres ----------
export const CHESTS = {
  wood:   { id: 'wood',   name: 'Cofre de madera', icon: '📦', price: null },
  silver: { id: 'silver', name: 'Cofre de plata',  icon: '🎁', price: { coins: 300 } },
  gold:   { id: 'gold',   name: 'Cofre de oro',    icon: '👑', price: { gems: 15 } },
};
// Tabla de botín orientativa (el servidor la aplica): ver docs/SPEC.md §Economía.

// ---------- Ligas (trofeos de Batalla rápida) ----------
export const LEAGUES = [
  { id: 'bronce',   name: 'Bronce',   min: 0,    icon: '🥉', color: '#cd7f32' },
  { id: 'plata',    name: 'Plata',    min: 200,  icon: '🥈', color: '#c0c7d1' },
  { id: 'oro',      name: 'Oro',      min: 500,  icon: '🥇', color: '#ffd166' },
  { id: 'platino',  name: 'Platino',  min: 900,  icon: '💠', color: '#7bdff2' },
  { id: 'diamante', name: 'Diamante', min: 1400, icon: '💎', color: '#a29bfe' },
  { id: 'leyenda',  name: 'Leyenda',  min: 2000, icon: '🌟', color: '#ff7eb6' },
];
export const leagueFor = (trophies) => [...LEAGUES].reverse().find((l) => trophies >= l.min) ?? LEAGUES[0];
// Cambio de trofeos según el puesto final en Batalla rápida (2, 3 o 4 jugadores).
export const TROPHY_DELTAS = { 2: [25, -12], 3: [25, 5, -12], 4: [28, 12, -5, -15] };

// ---------- Comunicación segura (sin chat libre) ----------
export const EMOTES = ['👍', '😄', '😮', '😅', '🤔', '🎉', '💪', '❤️'];
export const QUICK_PHRASES = ['¡Hola!', '¡Suerte!', '¡Bien jugado!', '¡Qué difícil!', '¡Otra más!', '¡Gracias!', '¡Uy, casi!', '¡Eres un crack!'];

// ---------- Cuentas ----------
export const ACCOUNT = {
  usernameMin: 3,
  usernameMax: 16,
  usernameRegex: /^[A-Za-z0-9_ñÑáéíóúÁÉÍÓÚüÜ]{3,16}$/,
  passwordMin: 6,
  passwordMax: 64,
};
export const ONLINE_PERMISSIONS = ['all', 'private-only', 'off']; // control parental del juego online

// ---------- Salas ----------
export const ROOM = {
  codeLength: 5,
  codeAlphabet: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // sin 0/O/1/I
  questionCounts: [5, 7, 10, 15, 20],
  secondsOptions: [10, 15, 20, 25, 30],
  reconnectGraceMs: 45000,
  matchmakingWaitMs: 6000, // Batalla rápida: con 2-3 personas en la cola, espera por si llegan más (hasta 4). Nunca hay bots.
};

// ---------- Panel del profe (docs/CONTROL.md) ----------
export const CONTROL = {
  switchableModes: ['timeattack', 'survival', 'ladder', 'adventure', 'daily', 'review', 'quick', 'private', 'wheel',
    'crosswords', 'crosswords-online',   // el juego entero de crucigramas, y solo sus partidas en línea (docs/CRUCIGRAMAS.md §6.7)
    'board',                             // «El Gran Viaje», el tablero en línea del Trivial (docs/TABLERO-ONLINE.md §6)
    'classics',                          // el juego entero de Clásicos (docs/CLASICOS.md §2.4)
    'tournament',                        // el torneo con amigos; el de clase no se apaga (docs/TORNEO.md §16)
    'cards', 'chess', 'draw',            // … y cada uno de sus juegos (docs/AJEDREZ.md §10)
    'torres',                            // el juego de cartas y torres (docs/TORRES.md)
    'birds'],                            // Multiplica Birds (docs/BIRDS.md)
  switchableDifficulties: [2, 3, 4],   // Fácil siempre está encendida
  packPriceMax: 5000,
  packPriceDefault: 500,
  storeMinQuestions: 10,
  giftMin: 5,
  giftMax: 500,
  giftPerStudentPerDay: 1000,
  helpMin: 1,                          // ayudas de crucigramas de premio: de una sola clase, y con su propio tope
  helpMax: 5,
  helpPerStudentPerDay: 5,
  giftReasons: [
    { id: 'trabajo', label: 'Buen trabajo' },
    { id: 'esfuerzo', label: 'Mucho esfuerzo' },
    { id: 'mejora', label: 'Has mejorado mucho' },
    { id: 'comportamiento', label: 'Buen comportamiento' },
    { id: 'ayuda', label: 'Ayudar a los demás' },
    { id: 'fiesta', label: '¡Porque sí!' },
  ],
};

// ---------- Mis clases: grupos del profe, deberes y seguimiento (docs/CLASES.md) ----------
export const GROUPS = {
  maxPerTeacher: 12,
  maxMembers: 60,
  maxPerStudent: 6,
  nameMin: 2,
  nameMax: 30,
  aliasMax: 24,
  codeLength: 6,            // los códigos de sala en directo tienen 5: así no se confunden
  colors: ['#4F8CFF', '#22B573', '#FF9F1C', '#E84A8A', '#8B5CF6', '#14B8C4', '#F2555A', '#7A8BA8'],
  homeworkCounts: [5, 10, 15, 20],
  maxHomeworkPerGroup: 200,
  homeworkTitleMax: 50,
  homeworkMaxDays: 120,     // fecha de entrega, como mucho a estos días
  homeworkCoins: 30,        // al terminar unos deberes por primera vez
  homeworkBonusPerDay: 3,   // deberes al día que pagan esa bonificación
  minAnswersForTopic: 5,    // con menos respuestas, un tema no se valora
};
