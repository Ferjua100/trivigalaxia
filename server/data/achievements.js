// Definiciones de los logros (SPEC §6). El progreso y la entrega de premios están en
// services/achievements.js; aquí solo se declara QUÉ se mide y cuánto vale.
//
// Cada logro:
//   id, icon (emoji), name, category, desc(n) → texto con el objetivo n,
//   tiers: [{ target, reward: { coins, gems } }]  1 nivel (logro único) o 3 (bronce, plata, oro); los de crucigramas llevan
//           además reward.helps en el último: una ayuda para la partida (docs/CRUCIGRAMAS.md §6.12)
//   events: eventos que pueden hacerlo avanzar (del bus de juego o avisos internos de la economía:
//           'wheel', 'daily_rewards', 'missions', 'mission_sets')
//   secret(m): si da true, no se enseña todavía (salvo que ya lo tenga)
//   metric(m): valor ACTUAL del jugador, calculado desde el estado guardado (contadores, tablas).
//           Medir el estado, en vez de sumar a mano, hace que los logros sean idempotentes y que
//           un logro añadido más tarde reconozca lo que el jugador ya había hecho.
//
// `m` (services/achievements.js → metricsFor): counter(clave), user, level, adventure
// { stars, levelsCleared, perfectLevels, bosses }, perfectPlanets, ownedPacks, extraPacks, items, friends, calcFacts, calcSkills,
// dailies (crucigramas del día hechos en su día), birds (services/birds.js → hechos).
//
// Un logro cuenta como CONSEGUIDO al alcanzar su primer nivel; de eso dependen los planetas y
// cosméticos con desbloqueo 'achievement' (shared/catalog.js y el manifiesto), cuyos ids obligatorios
// son: aciertos-500, rapido-50, combo-15, aventura-5-jefes, aventura-completa, planetas-10, racha-30-dias.
import { BIRDS, BIRDS_NAME } from '../../shared/birds/contrato.js';
import { endgameAbierto } from '../../shared/birds/progreso.js';
import { ADVENTURE, LADDER, LEAGUES } from '../../shared/constants.js';

export { FAST_ANSWER_MS } from './missions.js';

export const ACHIEVEMENT_CATEGORIES = Object.freeze([
  { id: 'aciertos', name: 'Sabiduría', icon: '🧠' },
  { id: 'habilidad', name: 'Habilidad', icon: '⚡' },
  { id: 'campana', name: 'Campaña', icon: '🪐' },
  { id: 'modos', name: 'Modos de juego', icon: '🎲' },
  { id: 'crucigramas', name: 'Crucigramas', icon: '🧩' },
  { id: 'birds', name: BIRDS_NAME, icon: '🐦' },
  { id: 'calculo', name: 'Cálculo', icon: '🧮' },
  { id: 'clasicos', name: 'Clásicos', icon: '🃏' },
  { id: 'ajedrez', name: 'Ajedrez', icon: '♟️' },
  { id: 'dibuja', name: 'Dibuja y adivina', icon: '✏️' },
  { id: 'online', name: 'Batallas online', icon: '⚔️' },
  { id: 'coleccion', name: 'Colección', icon: '🎒' },
  { id: 'constancia', name: 'Constancia', icon: '📆' },
  { id: 'social', name: 'Amigos', icon: '🤝' },
]);

export const TIER_NAMES = Object.freeze(['bronce', 'plata', 'oro']);
/** Nombre del nivel `tier` (1-3) de un logro: 'unico' si solo tiene uno. */
export const tierName = (achievement, tier) => (achievement.tiers.length === 1 ? 'unico' : TIER_NAMES[tier - 1] ?? null);

const tier = (target, coins, gems = 0) => ({ target, reward: { coins, gems } });
const veces = (n) => (n === 1 ? '1 vez' : `${n} veces`);
const dias = (n) => (n === 1 ? '1 día' : `${n} días`);
const counter = (key) => (m) => m.counter(key);
const PLANET_STARS = ADVENTURE.levelsPerPlanet * 3;

const ANSWER = ['answer'];
const GAME = ['game_end'];
const ADVENTURE_EVENTS = ['adventure_level'];

// Logros de jugar en línea: valen las partidas de Trivial (y El Gran Viaje), y las de crucigramas y de clásicos en las que se ha jugado bastante.
// A dúo no se gana a nadie: cuenta como jugada, y tiene su logro, «Mano a mano».
const ONLINE = ['game_end', 'crossword_online', 'classic_end'];
const onlinePlayed = (m) => m.counter('online_games') + m.counter('cw:online') + m.counter('cl:games');
const onlineWon = (m) => m.counter('online_wins') + m.counter('cw:wins') + m.counter('cl:wins');

// Crucigramas (docs/CRUCIGRAMAS.md §6.5): se miden con los contadores 'cw:…' (`key`: la clave, o una métrica propia). El último nivel de cada
// uno da un Susurro de Lumi.
const CROSSWORD_EVENTS = ['crossword_done'];
const cruci = (id, icon, name, key, tiers, desc, events = CROSSWORD_EVENTS) => ({
  id: `cruci-${id}`, icon, category: 'crucigramas', name, desc, events, metric: typeof key === 'function' ? key : counter(`cw:${key}`),
  tiers: tiers.map((t, i) => (i === tiers.length - 1 ? { ...t, reward: { ...t.reward, helps: { word: 1 } } } : t)),
});
const crucigramas = (n) => (n === 1 ? '1 crucigrama' : `${n} crucigramas`);
const crosswordAchievements = [
  cruci('primero', '🌱', 'Primera palabra secreta', 'done', [tier(1, 20)], () => 'Termina tu primer crucigrama de un mapa.'),
  cruci('hechos', '🧩', 'Coleccionista de palabras', 'done', [tier(10, 60), tier(60, 200, 2), tier(200, 500, 6)], (n) => `Termina ${crucigramas(n)} de los mapas.`),
  cruci('estrellas', '🌟', 'Cielo de letras', 'stars', [tier(30, 60), tier(180, 200, 2), tier(600, 500, 6)], (n) => `Reúne ${n} estrellas en los mapas de crucigramas.`),
  cruci('mapas', '🗺️', 'Trotamapas', 'maps', [tier(1, 100, 1), tier(4, 250, 3), tier(12, 800, 10)], (n) => `Completa ${n === 1 ? '1 mapa entero' : `${n} mapas enteros`} de crucigramas.`),
  cruci('secretas', '🔮', 'Adivina, adivinanza', 'secrets', [tier(5, 50), tier(25, 150, 1), tier(100, 400, 4)], (n) => `Adivina ${n} palabras secretas antes de tiempo.`),
  cruci('sin-ayuda', '💪', 'Yo solo', 'clean', [tier(5, 50), tier(30, 150, 1), tier(100, 400, 4)], (n) => `Termina ${crucigramas(n)} sin usar ninguna ayuda.`),
  cruci('diario', '📅', 'Cita diaria', (m) => m.dailies, [tier(3, 50), tier(7, 150, 1), tier(30, 500, 6)], (n) => `Haz ${n} crucigramas del día, cada uno en su día.`),
  cruci('online', '⚔️', 'Letras en compañía', 'online', [tier(1, 30), tier(10, 120, 1), tier(50, 300, 3)], (n) => `Juega ${n === 1 ? '1 partida' : `${n} partidas`} de crucigramas online.`, ['crossword_online']),
  cruci('duo', '🤝', 'Mano a mano', 'duo', [tier(5, 80)], (n) => `Completa ${crucigramas(n)} a dúo con un amigo.`, ['crossword_online']),
  cruci('enviar', '✉️', 'Cartero de palabras', 'sent_done', [tier(1, 30), tier(10, 120, 1), tier(40, 300, 3)], (n) => `Consigue que tus amigos terminen ${crucigramas(n)} de los que les envías.`, ['crossword_sent', 'crossword_done']),
  // Los voluntarios de cada mapa completo (docs/CRUCIGRAMAS.md §13): no suman en ninguno de los de arriba que hablan de los mapas
  cruci('gigantes', '🗿', 'Cazagigantes', 'giants', [tier(1, 60), tier(4, 200, 2), tier(12, 500, 6)], (n) => `Termina ${n === 1 ? '1 crucigrama gigante' : `${n} crucigramas gigantes`}.`),
  cruci('coronas', '👑', 'Cabeza coronada', 'crowns', [tier(10, 60), tier(60, 200, 2), tier(240, 600, 8)], (n) => `Gana ${n} coronas en el nivel experto.`),
  // Los veinte mapas (§14). Van aparte, y no como un cuarto nivel de los de arriba: quien ya los tiene en oro los conserva acabados, y a quien le falta poco no se le aleja la meta.
  cruci('album', '📖', 'Álbum completo', 'maps', [tier(20, 1000, 12)], (n) => `Completa los ${n} mapas de crucigramas.`),
  cruci('veinte-gigantes', '🏔️', 'Amistad de gigantes', 'giants', [tier(20, 700, 8)], (n) => `Termina los ${n} crucigramas gigantes.`),
  cruci('todas-coronas', '💎', 'Todas las coronas', 'crowns', [tier(400, 800, 10)], (n) => `Gana las ${n} coronas del nivel experto.`),
];

// Clásicos (docs/CLASICOS.md §9.3). Los contadores 'cl:…' los lleva services/classics.js: los de cálculo cuentan cada operación al responderla; los
// demás, solo partidas de verdad. `modes`: los interruptores que hacen falta; con alguno apagado, no se enseñan (services/achievements.js). `orModes`: con
// estos encendidos también se puede conseguir, aunque falten los de `modes`.
const TABLE = ['classic_end'], SUMS = ['calc_answer'];
const EVERY_GAME = ['primera', 'partidas', 'ganar'];      // suman todos los juegos; los demás solo se consiguen con las cartas
const clasico = (id, icon, name, metric, tiers, desc, events = TABLE) => ({ id: `clasicos-${id}`, icon, category: 'clasicos', modes: EVERY_GAME.includes(id) ? ['classics'] : ['classics', 'cards'], name, desc, events, metric: typeof metric === 'string' ? counter(`cl:${metric}`) : metric, tiers });
const partidas = (n) => (n === 1 ? '1 partida' : `${n} partidas`);
// Los de cálculo suman lo de las cartas y lo de Multiplica Birds (docs/BIRDS.md §6), en su propia categoría. «De todo un poco» pide tipos que solo salen en las cartas.
const calculo = (...one) => ({ ...clasico(...one, SUMS), category: 'calculo', orModes: [BIRDS] });
const classicAchievements = [
  clasico('primera', '🃏', 'A la mesa', 'games', [tier(1, 20)], () => 'Termina una partida de Clásicos.'),
  clasico('partidas', '🔀', 'Barajar y repartir', 'games', [tier(10, 60), tier(50, 200, 2), tier(200, 500, 6)], (n) => `Termina ${n} partidas de Clásicos.`),
  clasico('ganar', '🏆', '¡Victoria!', 'wins', [tier(3, 60), tier(20, 200, 2), tier(75, 500, 6)], (n) => `Gana ${n} partidas de Clásicos.`),
  clasico('avisar', '📣', 'Bien dicho', 'cards:calls', [tier(10, 40), tier(50, 150, 1), tier(200, 400, 4)], (n) => `Avisa a tiempo ${veces(n)} de que te queda una carta.`),
  clasico('pillar', '👀', 'Vista de lince', 'cards:caught', [tier(5, 50), tier(25, 150, 1), tier(80, 400, 4)], (n) => `Pilla ${veces(n)} a quien no avisa de su última carta.`),
  clasico('farol', '🎭', 'A mí no me la cuelas', 'cards:doubts', [tier(3, 50), tier(15, 200, 2), tier(50, 500, 6)], (n) => `Caza ${n} faroles con «¡Eso es un farol!».`),
  clasico('comodin', '🌈', 'Final de colores', 'cards:wildwins', [tier(1, 40), tier(5, 150, 1), tier(20, 400, 4)], (n) => `Gana ${partidas(n)} echando un comodín al final.`),
  clasico('mesa-llena', '🪑', 'Mesa llena', 'cards:big', [tier(3, 60)], (n) => `Termina ${partidas(n)} de 6 personas o más.`),
  calculo('calculo', '🧮', 'Cuentas claras', 'calc:right', [tier(25, 60), tier(250, 200, 2), tier(1000, 500, 6)], (n) => `Resuelve bien ${n} operaciones en tus partidas.`),
  calculo('seguidas', '🔥', 'De carrerilla', 'calc:streak', [tier(10, 50), tier(25, 150, 1), tier(50, 400, 4)], (n) => `Resuelve bien ${n} operaciones seguidas, aunque sea en varias partidas.`),
  clasico('sin-fallo', '✨', 'Ni un borrón', 'calc:clean', [tier(1, 50), tier(10, 200, 2), tier(40, 500, 6)], (n) => `Termina ${partidas(n)} con 6 operaciones o más, todas bien.`),
  calculo('tablas', '✖️', 'La tabla entera', (m) => m.calcFacts, [tier(10, 50), tier(25, 150, 1), tier(40, 500, 6)], (n) => `Acierta ${n} casillas distintas de las tablas, como 7 × 8.`),
  clasico('y-tu', '💡', 'Yo también pienso', 'calc:side', [tier(10, 40), tier(60, 150, 1), tier(250, 400, 4)], (n) => `Acierta ${n} cálculos de «¿Y tú?» mientras juega otra persona.`, SUMS),
  calculo('domar', '💪', 'A la segunda, sí', 'calc:tamed', [tier(3, 50), tier(15, 200, 2), tier(50, 500, 6)], (n) => `Acierta dos veces seguidas ${n} operaciones que se te resistían.`),
  { ...calculo('variado', '🎨', 'De todo un poco', (m) => m.calcSkills, [tier(3, 40), tier(5, 150, 1), tier(8, 400, 4)], (n) => `Resuelve bien 5 operaciones o más de ${n} tipos distintos.`), orModes: undefined },
];

// Ajedrez (docs/AJEDREZ.md §9.3). Van en su propia categoría: los de «Clásicos» son los de las cartas y los que suman todos los juegos. Los contadores
// 'cl:chess:…' los llevan services/classics.js y services/chess.js: solo partidas de verdad y acabadas, y un mate pactado no cuenta. Ninguno va de ganar
// seguido ni de ganar a alguien concreto. Los de aprender y repasar los comprueba services/chess.js.
const chessGame = (id, icon, name, key, tiers, desc) => ({ id: `ajedrez-${id}`, icon, category: 'ajedrez', modes: ['classics', 'chess'], name, desc, events: TABLE, metric: counter(`cl:chess:${key}`), tiers });
const chessAchievements = [
  chessGame('primera', '♟️', 'Peón e4', 'games', [tier(1, 20)], () => 'Termina una partida de ajedrez.'),
  chessGame('partidas', '🧊', 'Cabeza fría', 'games', [tier(10, 60), tier(50, 200, 2), tier(200, 500, 6)], (n) => `Termina ${n} partidas de ajedrez.`),
  chessGame('mate', '👑', '¡Jaque mate!', 'mates', [tier(1, 50), tier(15, 200, 2), tier(60, 500, 6)], (n) => `Da jaque mate en ${partidas(n)}.`),
  chessGame('enroque', '🏰', 'Rey a salvo', 'castle', [tier(1, 30), tier(20, 150, 1), tier(100, 400, 4)], (n) => `Enroca en ${partidas(n)}.`),
  chessGame('coronar', '🚩', 'Del otro lado', 'promos', [tier(1, 40), tier(10, 200, 2), tier(50, 500, 6)], (n) => (n === 1 ? 'Lleva un peón hasta el final y corónalo.' : `Corona ${n} peones.`)),
  chessGame('caballo', '🐴', 'Mejor un caballo', 'minor', [tier(1, 60)], () => 'Corona un peón y elige algo que no sea la dama.'),
  chessGame('paso', '💨', 'Visto y no visto', 'ep', [tier(1, 40), tier(10, 200, 2), tier(30, 400, 4)], (n) => `Come al paso ${veces(n)}.`),
  chessGame('lecciones', '🎓', 'Ya sé jugar', 'lessons', [tier(4, 40), tier(8, 150, 1), tier(12, 400, 4)], (n) => `Termina ${n} lecciones de ajedrez.`),
  chessGame('retos', '🎯', 'Buen ojo', 'puzzles', [tier(10, 50), tier(30, 150, 1), tier(60, 400, 4)], (n) => `Resuelve ${n} retos de ajedrez.`),
  chessGame('repasar', '⏪', 'Mirar atrás', 'reviewed', [tier(1, 30), tier(10, 150, 1), tier(30, 400, 4)], (n) => `Repasa ${partidas(n)} de ajedrez hasta el final.`),
  // El torneo (docs/TORNEO-AJEDREZ.md §12; sus ids, en ACHIEVEMENTS de shared/clasicos/ajedrez/torneo-online.js). Los contadores los suma
  // realtime/tournament-chess-lib/prizes.js al pagar: `tours`, cada torneo terminado y cobrado; `cups`, cada Copa ganada en un torneo de verdad.
  chessGame('torneo', '🎪', 'De torneo en torneo', 'tours', [tier(1, 60), tier(3, 150, 1), tier(10, 400, 4)], (n) => (n === 1 ? 'Termina un torneo de ajedrez.' : `Termina ${n} torneos de ajedrez.`)),
  chessGame('copa', '🏆', 'Copa de Ajedrez', 'cups', [tier(1, 100, 1)], () => 'Gana la Copa de un torneo de ajedrez.'),
];

// Dibuja y adivina (docs/DIBUJA.md §11.3): la otra categoría de un solo juego. Los contadores 'cl:draw:…' los llevan services/classics.js y services/draw/logros.js: solo partidas de verdad y acabadas, y los de
// palabras, además, si la partida se paga y hasta quince de cada. En voz alta los aciertos no cuentan. Ninguno va de ganar a alguien concreto ni de jugar cada día.
const drawGame = (id, icon, name, key, tiers, desc) => ({ id: `dibuja-${id}`, icon, category: 'dibuja', modes: ['classics', 'draw'], keep: true, name, desc, events: TABLE, metric: counter(`cl:draw:${key}`), tiers });
const drawAchievements = [
  drawGame('primera', '✏️', 'Primer trazo', 'games', [tier(1, 20)], () => 'Termina una partida de dibujar.'),
  drawGame('aciertos', '💡', '¡Esa es!', 'guessed', [tier(10, 40), tier(60, 150, 1), tier(250, 400, 4)], (n) => `Adivina ${n} dibujos.`),
  drawGame('claros', '💧', 'Más claro, agua', 'understood', [tier(10, 50), tier(50, 200, 2), tier(150, 500, 6)], (n) => `Que te adivinen ${n} dibujos.`),
  drawGame('todos', '⚡', 'Todos a una', 'together', [tier(5, 40), tier(30, 150, 1), tier(100, 400, 4)], (n) => `Gana con tu equipo ${n} «¡Todos a la vez!».`),
  drawGame('marco', '🖼️', 'Para enmarcar', 'wins', [tier(3, 50), tier(15, 200, 2), tier(50, 500, 6)], (n) => `Gana ${partidas(n)} de dibujar.`),
  drawGame('racha', '🔥', 'De un tirón', 'run', [tier(3, 40), tier(6, 150, 1), tier(10, 400, 4)], (n) => `Que tu equipo acierte ${n} seguidas.`),
  drawGame('secreto', '🤫', 'Chitón', 'secret', [tier(10, 40), tier(50, 150, 1), tier(150, 400, 4)], (n) => `Pilla ${n} en secreto, mientras juega otro equipo.`),
  drawGame('ingles', '🌍', 'Of course!', 'english', [tier(10, 50), tier(40, 200, 2), tier(120, 500, 6)], (n) => `Dibuja o adivina ${n} palabras en inglés.`),
  drawGame('clase', '🎒', 'La lección, dibujada', 'class', [tier(10, 50), tier(60, 200, 2), tier(200, 500, 6)], (n) => `Dibuja o adivina ${n} palabras de clase.`),
  drawGame('duo', '🤝', 'Telepatía', 'duo', [tier(5, 40), tier(7, 150, 1), tier(9, 400, 4)], (n) => `Sacad ${n} en una partida a dúo.`),
  drawGame('tipos', '🧰', 'Para un roto y un descosido', 'types', [tier(6, 60)], () => 'Que te adivinen un dibujo de cada tipo.'),
  drawGame('vuelta', '🐢', 'Nunca es tarde', 'comeback', [tier(1, 60)], () => 'Gana después de ir una tirada entera por detrás.'),
];

// Multiplica Birds (docs/BIRDS.md §6). Miden lo que el servidor tiene apuntado de cada cuenta; lo que da el juego, sus adornos y cofres, va aparte.
const deBirds = (id, icon, name, metric, tiers, desc, mas) => ({ id: `birds-${id}`, icon, category: 'birds', modes: [BIRDS], name, desc, events: ['birds_run', 'birds_progress'], metric: (m) => metric(m.birds), tiers, ...mas });
const birdsAchievements = [
  deBirds('niveles', '🐦', 'Buen vuelo', (b) => b.niveles, [tier(1, 20), tier(30, 150, 1), tier(88, 400, 4)], (n) => `Supera ${n === 1 ? '1 nivel' : `${n} niveles`}.`),
  deBirds('estrellas', '⭐', 'Cielo de estrellas', (b) => b.estrellas, [tier(15, 50), tier(100, 150, 1), tier(240, 400, 4)], (n) => `Reúne ${n} estrellas.`),
  deBirds('mundos', '🌍', 'Trotamundos', (b) => b.mundos.length, [tier(1, 60), tier(4, 200, 2), tier(8, 500, 6)], (n) => `Completa ${n === 1 ? '1 mundo' : `${n} mundos`}.`),
  deBirds('jefes', '💥', 'Rompejefes', (b) => b.jefes.length, [tier(1, 50), tier(5, 150, 1), tier(8, 400, 4)], (n) => `Vence a ${n === 1 ? '1 jefe' : `${n} jefes distintos`}.`),
  deBirds('perfectos', '✨', 'Ni un fallo', (b) => b.perfectos, [tier(3, 50), tier(15, 150, 1), tier(40, 400, 4)], (n) => `Supera ${n} niveles sin fallar ninguna multiplicación.`),
  deBirds('bestiario', '📓', 'Cuaderno de campo', (b) => b.dichos.enemigos, [tier(10, 40), tier(30, 150, 1), tier(60, 400, 4)], (n) => `Descubre ${n} enemigos.`),
  deBirds('explorador', '🧭', 'Buscatesoros', (b) => b.dichos.descubrimientos, [tier(5, 30), tier(15, 150, 1), tier(30, 400, 4)], (n) => `Haz ${n} descubrimientos: llaves, reliquias, cofres escondidos…`),
  deBirds('desafios', '🏅', 'A por la medalla', (b) => b.medallas, [tier(1, 40), tier(10, 150, 1), tier(30, 400, 4)], (n) => (n === 1 ? 'Gana una medalla en los Desafíos.' : `Suma ${n} en los Desafíos. Bronce vale 1, plata 2 y oro 3.`)),
  deBirds('adornos', '🎩', 'Bien vestidos', (b) => b.adornos, [tier(5, 40), tier(25, 150, 1), tier(60, 400, 4)], (n) => `Reúne ${n} adornos para tus pájaros.`),
  // No se enseña hasta abrir ENDGAME: en el juego también es una sorpresa
  deBirds('multiverso', '🪽', 'Las ocho alas', (b) => b.dichos.alas, [tier(2, 60), tier(5, 200, 2), tier(8, 500, 6)], (n) => `Consigue ${n} alas en ENDGAME.`, { secret: (m) => !endgameAbierto(m.birds.porNivel) }),
];

const leagueAchievements = LEAGUES.filter((league) => league.min > 0).map((league, i) => ({
  id: `liga-${league.id}`,
  icon: league.icon,
  category: 'online',
  name: `Liga ${league.name}`,
  desc: () => `Llega a la liga ${league.name} (${league.min} trofeos).`,
  events: ['trophies'],
  metric: (m) => m.user.bestTrophies,
  tiers: [tier(league.min, [100, 200, 300, 500, 1000][i] ?? 500, [1, 2, 4, 6, 12][i] ?? 5)],
}));

export const ACHIEVEMENTS = Object.freeze([
  // ── Sabiduría ──
  { id: 'primer-acierto', icon: '🌱', category: 'aciertos', name: 'Primer acierto', desc: () => 'Acierta tu primera pregunta.',
    events: ANSWER, metric: counter('correct'), tiers: [tier(1, 20)] },
  { id: 'aciertos-100', icon: '🎯', category: 'aciertos', name: 'Buena puntería', desc: (n) => `Acierta ${n} preguntas.`,
    events: ANSWER, metric: counter('correct'), tiers: [tier(100, 100)] },
  { id: 'aciertos-500', icon: '🧠', category: 'aciertos', name: 'Cerebrito', desc: (n) => `Acierta ${n} preguntas.`,
    events: ANSWER, metric: counter('correct'), tiers: [tier(500, 200, 2), tier(1500, 400, 4), tier(4000, 800, 8)] },
  { id: 'respuestas-250', icon: '📝', category: 'aciertos', name: 'Incansable', desc: (n) => `Responde ${n} preguntas. ¡De los fallos también se aprende!`,
    events: ANSWER, metric: counter('answers'), tiers: [tier(250, 80), tier(1000, 200, 2), tier(3000, 500, 5)] },
  { id: 'dificiles-25', icon: '🔥', category: 'aciertos', name: 'Sin miedo a lo difícil', desc: (n) => `Acierta ${n} preguntas de dificultad difícil o experto.`,
    events: ANSWER, metric: counter('ach:hard'), tiers: [tier(25, 80), tier(100, 200, 2), tier(300, 500, 5)] },

  // ── Habilidad ──
  { id: 'combo-5', icon: '⚡', category: 'habilidad', name: 'En racha', desc: (n) => `Acierta ${n} preguntas seguidas.`,
    events: ANSWER, metric: counter('best_streak'), tiers: [tier(5, 40)] },
  { id: 'combo-10', icon: '🌩️', category: 'habilidad', name: 'Tormenta de aciertos', desc: (n) => `Acierta ${n} preguntas seguidas.`,
    events: ANSWER, metric: counter('best_streak'), tiers: [tier(10, 100, 1)] },
  { id: 'combo-15', icon: '🚀', category: 'habilidad', name: 'Imparable', desc: (n) => `Acierta ${n} preguntas seguidas.`,
    events: ANSWER, metric: counter('best_streak'), tiers: [tier(15, 200, 2), tier(20, 350, 4), tier(30, 600, 8)] },
  { id: 'rapido-10', icon: '💨', category: 'habilidad', name: 'Rápido como el viento', desc: (n) => `Acierta ${n} preguntas en menos de 5 segundos.`,
    events: ANSWER, metric: counter('ach:fast'), tiers: [tier(10, 50)] },
  { id: 'rapido-50', icon: '☄️', category: 'habilidad', name: 'Más rápido que la luz', desc: (n) => `Acierta ${n} preguntas en menos de 5 segundos.`,
    events: ANSWER, metric: counter('ach:fast'), tiers: [tier(50, 150, 2), tier(200, 300, 4), tier(600, 600, 8)] },
  { id: 'perfecta-1', icon: '💯', category: 'habilidad', name: 'Partida perfecta', desc: () => 'Termina una partida sin ningún fallo.',
    events: GAME, metric: counter('perfect_games'), tiers: [tier(1, 60)] },
  { id: 'perfectas-5', icon: '✨', category: 'habilidad', name: 'Perfeccionista', desc: (n) => `Termina ${n} partidas sin ningún fallo.`,
    events: GAME, metric: counter('perfect_games'), tiers: [tier(5, 150, 1), tier(20, 300, 3), tier(50, 600, 6)] },
  { id: 'partidas-10', icon: '🎮', category: 'habilidad', name: 'Jugón', desc: (n) => `Juega ${n} partidas.`,
    events: GAME, metric: counter('games'), tiers: [tier(10, 60), tier(50, 200, 2), tier(200, 500, 5)] },

  // ── Campaña ──
  { id: 'primer-nivel', icon: '🚩', category: 'campana', name: '¡Despegamos!', desc: () => 'Supera tu primer nivel de la Campaña.',
    events: ADVENTURE_EVENTS, metric: (m) => m.adventure.levelsCleared, tiers: [tier(1, 40)] },
  { id: 'niveles-20', icon: '🗺️', category: 'campana', name: 'Explorador de la galaxia', desc: (n) => `Supera ${n} niveles de la Campaña.`,
    events: ADVENTURE_EVENTS, metric: (m) => m.adventure.levelsCleared, tiers: [tier(20, 150, 1), tier(60, 300, 3), tier(150, 600, 6)] },
  { id: 'estrellas-30', icon: '⭐', category: 'campana', name: 'Cazaestrellas', desc: (n) => `Reúne ${n} estrellas en la Campaña.`,
    events: ADVENTURE_EVENTS, metric: (m) => m.adventure.stars, tiers: [tier(30, 150, 1), tier(100, 300, 3), tier(300, 700, 8)] },
  { id: 'niveles-perfectos-5', icon: '🌟', category: 'campana', name: 'Tres estrellas', desc: (n) => `Consigue 3 estrellas en ${n} niveles de la Campaña.`,
    events: ADVENTURE_EVENTS, metric: (m) => m.adventure.perfectLevels, tiers: [tier(5, 100, 1), tier(25, 250, 3), tier(80, 600, 6)] },
  { id: 'primer-jefe', icon: '👾', category: 'campana', name: 'Vencejefes', desc: () => 'Vence a tu primer jefe de planeta.',
    events: ADVENTURE_EVENTS, metric: (m) => m.adventure.bosses, tiers: [tier(1, 150, 2)] },
  { id: 'aventura-5-jefes', icon: '🐲', category: 'campana', name: 'Cazajefes', desc: (n) => `Vence a los jefes de ${n} planetas.`,
    events: ADVENTURE_EVENTS, metric: (m) => m.adventure.bosses, tiers: [tier(5, 300, 3), tier(10, 500, 6), tier(20, 1000, 12)] },
  { id: 'aventura-completa', icon: '👑', category: 'campana', name: 'Planeta perfecto',
    desc: (n) => (n === 1 ? `Consigue las ${PLANET_STARS} estrellas de un planeta.` : `Consigue las ${PLANET_STARS} estrellas de ${n} planetas.`),
    events: ADVENTURE_EVENTS, metric: (m) => m.perfectPlanets, tiers: [tier(1, 500, 5), tier(3, 800, 10), tier(8, 1500, 20)] },

  // ── Modos de juego ──
  { id: 'supervivencia-10', icon: '❤️', category: 'modos', name: 'Superviviente', desc: (n) => `Acierta ${n} preguntas en una sola partida de Supervivencia.`,
    events: ['survival_end', 'game_end'], metric: (m) => Math.max(m.counter('best_correct:survival'), m.counter('ach:survival_best')),
    tiers: [tier(10, 80), tier(25, 200, 2), tier(50, 500, 5)] },
  { id: 'contrarreloj-10', icon: '⏱️', category: 'modos', name: 'Contra el reloj', desc: (n) => `Acierta ${n} preguntas en un solo Contrarreloj.`,
    events: ['timeattack_end', 'game_end'], metric: (m) => Math.max(m.counter('best_correct:timeattack'), m.counter('ach:timeattack_best')),
    tiers: [tier(10, 80), tier(18, 200, 2), tier(25, 500, 5)] },
  // Escalera estelar (docs/ESCALERA.md §4.10)
  { id: 'escalera-peldanos', icon: '🪜', category: 'modos', name: 'Rumbo a las estrellas',
    desc: (n) => (n >= LADDER.steps ? 'Llega a la cima de la Escalera estelar.' : `Sube ${n} peldaños en una partida de Escalera estelar.`),
    events: ['ladder_end', 'game_end'], metric: (m) => Math.max(m.counter('best_correct:ladder'), m.counter('ach:ladder_best')),
    tiers: [tier(5, 60), tier(10, 150, 1), tier(15, 400, 4)] },
  { id: 'escalera-sin-comodines', icon: '⭐', category: 'modos', name: 'Por mis propios medios',
    desc: () => 'Sube 10 peldaños de la Escalera estelar sin gastar ningún comodín.',
    events: ['ladder_end'], metric: counter('ach:ladder_clean'), tiers: [tier(1, 200, 2)] },
  { id: 'escalera-cimas', icon: '👑', category: 'modos', name: 'Vecino de la cima', desc: (n) => `Llega a la cima de la Escalera estelar ${veces(n)}.`,
    events: ['ladder_end'], metric: counter('ach:ladder_tops'), tiers: [tier(2, 200, 2), tier(5, 400, 4), tier(15, 1000, 10)] },
  { id: 'reto-diario-1', icon: '📅', category: 'modos', name: 'Reto del día', desc: (n) => `Completa el reto diario ${veces(n)}.`,
    events: ['daily_done'], metric: counter('ach:daily_done'), tiers: [tier(1, 50), tier(7, 200, 2), tier(30, 600, 6)] },
  { id: 'reto-perfecto', icon: '🌞', category: 'modos', name: 'Día redondo', desc: () => 'Acierta todas las preguntas de un reto diario.',
    events: ['daily_done'], metric: counter('ach:daily_perfect'), tiers: [tier(1, 200, 2)] },
  { id: 'repaso-1', icon: '🔁', category: 'modos', name: 'Aprendo de mis fallos', desc: (n) => `Completa ${n === 1 ? '1 partida' : `${n} partidas`} de Repaso.`,
    events: ['review_done'], metric: counter('ach:reviews'), tiers: [tier(1, 40), tier(10, 150, 1), tier(30, 400, 4)] },
  { id: 'repaso-limpio-10', icon: '🧹', category: 'modos', name: 'Fallos superados', desc: (n) => `Supera en el Repaso ${n} preguntas que habías fallado.`,
    events: ['review_done'], metric: counter('ach:review_cleared'), tiers: [tier(10, 80), tier(50, 200, 2), tier(150, 500, 5)] },

  // ── Crucigramas ──
  ...crosswordAchievements,
  ...birdsAchievements,
  ...classicAchievements,
  ...chessAchievements,
  ...drawAchievements,

  // ── Online ── (los tres primeros suman Trivial, El Gran Viaje, crucigramas y clásicos: ONLINE, onlinePlayed y onlineWon)
  { id: 'primera-batalla', icon: '⚔️', category: 'online', name: 'Primera batalla', desc: () => 'Juega tu primera partida online, de cualquiera de los juegos.',
    events: ONLINE, metric: onlinePlayed, tiers: [tier(1, 50)] },
  { id: 'batallas-10', icon: '🛡️', category: 'online', name: 'Gladiador espacial', desc: (n) => `Juega ${n} partidas online, de cualquiera de los juegos.`,
    events: ONLINE, metric: onlinePlayed, tiers: [tier(10, 100, 1), tier(40, 250, 3), tier(120, 600, 6)] },
  { id: 'victorias-online-1', icon: '🏅', category: 'online', name: 'Campeón online', desc: (n) => `Gana ${n === 1 ? '1 partida' : `${n} partidas`} online, de cualquiera de los juegos.`,
    events: ONLINE, metric: onlineWon, tiers: [tier(1, 60), tier(10, 250, 3), tier(50, 700, 8)] },
  { id: 'gran-viaje', icon: '🪐', category: 'online', name: 'El Gran Viaje', desc: (n) => `Termina ${n === 1 ? 'un Gran Viaje' : `${n} Grandes Viajes`}.`,
    events: GAME, metric: counter('games:board'), tiers: [tier(1, 60), tier(10, 200, 2), tier(40, 500, 5)] },
  { id: 'buscaemblemas', icon: '🏵️', category: 'online', name: 'Buscaemblemas', desc: (n) => `Gana ${n} emblemas en El Gran Viaje.`,
    events: GAME, metric: counter('board:emblems'), tiers: [tier(10, 80), tier(50, 250, 3), tier(200, 600, 6)] },
  { id: 'tres-mapas', icon: '🗺️', category: 'online', name: 'Los tres mapas', desc: () => 'Termina un Gran Viaje en cada uno de los tres mapas.',
    events: GAME, metric: counter('board:maps'), tiers: [tier(3, 150, 2)] },
  // Modo torneo (docs/TORNEO.md §11.2): los contadores 'torneo:…' los suma realtime/tournament-lib/prizes.js al pagar un torneo.
  { id: 'torneo-1', icon: '🎪', category: 'online', name: 'De torneo', desc: () => 'Termina un torneo.',
    events: GAME, metric: counter('torneo:terminados'), tiers: [tier(1, 60)] },
  { id: 'torneo-dias', icon: '💜', category: 'online', name: 'Alma de torneo', desc: (n) => `Termina un torneo en ${dias(n)} distintos.`,
    events: GAME, metric: counter('torneo:dias'), tiers: [tier(5, 100, 1), tier(15, 250, 3), tier(40, 600, 6)] },
  { id: 'torneo-duelos', icon: '🪢', category: 'online', name: 'A duelo limpio', desc: (n) => `Juega ${n} duelos de torneo. Se gane o no, cuentan todos.`,
    events: GAME, metric: counter('torneo:duelos'), tiers: [tier(30, 120, 1), tier(100, 250, 3), tier(300, 600, 6)] },
  { id: 'torneo-cielos', icon: '🎆', category: 'online', name: 'Pintacielos', desc: (n) => `Pinta ${n} cielos a todo color, entre todos.`,
    events: GAME, metric: counter('torneo:cielos'), tiers: [tier(10, 200, 2), tier(30, 400, 4), tier(60, 700, 8)] },
  { id: 'torneo-remontada', icon: '🧗', category: 'online', name: '¡Remontada!', desc: (n) => `Consigue ${n === 1 ? 'una remontada' : `${n} remontadas`} en un duelo de torneo.`,
    events: GAME, metric: counter('torneo:remontadas'), tiers: [tier(1, 60), tier(5, 200, 2), tier(20, 500, 5)] },
  { id: 'torneo-no-me-rindo', icon: '🌈', category: 'online', name: 'Nunca me rindo', desc: () => 'Gana un duelo después de dos seguidos sin ganar.',
    events: GAME, metric: counter('torneo:no-me-rindo'), tiers: [tier(1, 80)] },
  { id: 'torneo-grada', icon: '📣', category: 'online', name: 'La voz de la grada', desc: (n) => `Acierta ${n} preguntas de la Gran Final desde la grada.`,
    events: GAME, metric: counter('torneo:grada'), tiers: [tier(25, 100, 1), tier(75, 250, 3), tier(200, 600, 6)] },
  { id: 'torneo-copa', icon: '🏆', category: 'online', name: 'Con la copa en alto', desc: (n) => `Gana ${n === 1 ? 'una copa' : `${n} copas`} de torneo.`,
    events: GAME, metric: counter('torneo:copas'), tiers: [tier(1, 100, 1), tier(3, 250, 3), tier(10, 700, 8)] },
  ...leagueAchievements,

  // ── Colección ──
  { id: 'primer-planeta', icon: '🪐', category: 'coleccion', name: 'Nuevo mundo', desc: () => 'Consigue un planeta nuevo.',
    events: ['pack_owned'], metric: (m) => m.extraPacks, tiers: [tier(1, 60)] },
  { id: 'planetas-10', icon: '🌌', category: 'coleccion', name: 'Coleccionista', desc: (n) => `Reúne ${n} planetas.`,
    events: ['pack_owned'], metric: (m) => m.ownedPacks, tiers: [tier(10, 300, 3), tier(15, 500, 6), tier(20, 1000, 12)] },
  { id: 'coleccion-15', icon: '🎨', category: 'coleccion', name: 'Con mucho estilo', desc: (n) => `Reúne ${n} objetos entre avatares, marcos, temas y títulos.`,
    events: ['purchase', 'chest_opened', 'level_up', 'birds_run', 'birds_progress'], metric: (m) => m.items, tiers: [tier(15, 100, 1), tier(30, 300, 3), tier(50, 700, 8)] },
  { id: 'cofres-1', icon: '📦', category: 'coleccion', name: 'Abrecofres', desc: (n) => `Abre ${n === 1 ? '1 cofre' : `${n} cofres`}.`,
    events: ['chest_opened'], metric: counter('ach:chests'), tiers: [tier(1, 30), tier(10, 150, 1), tier(40, 400, 4)] },
  { id: 'primera-compra', icon: '🛒', category: 'coleccion', name: 'De compras', desc: () => 'Compra algo en la tienda.',
    events: ['purchase'], metric: counter('ach:purchases'), tiers: [tier(1, 30)] },
  { id: 'ruleta-1', icon: '🎡', category: 'coleccion', name: 'Girando, girando', desc: (n) => `Gira la ruleta diaria ${veces(n)}.`,
    events: ['wheel'], metric: counter('ach:wheel'), tiers: [tier(1, 20), tier(7, 100, 1), tier(30, 300, 3)] },

  // ── Constancia ──
  // Días que ha venido, seguidos o no (los ids son de cuando tenían que ser seguidos)
  { id: 'racha-3-dias', icon: '📅', category: 'constancia', name: 'Tres de tres', desc: (n) => `Ven a jugar ${dias(n)}.`,
    events: ['login_day'], metric: (m) => m.user.loginDays, tiers: [tier(3, 60)] },
  { id: 'racha-7-dias', icon: '📆', category: 'constancia', name: 'Siete de siete', desc: (n) => `Ven a jugar ${dias(n)}.`,
    events: ['login_day'], metric: (m) => m.user.loginDays, tiers: [tier(7, 150, 2)] },
  { id: 'racha-30-dias', icon: '☀️', category: 'constancia', name: 'Constante como el Sol', desc: (n) => `Ven a jugar ${dias(n)}.`,
    events: ['login_day'], metric: (m) => m.user.loginDays, tiers: [tier(30, 500, 5), tier(60, 800, 10), tier(100, 1500, 20)] },
  { id: 'nivel-5', icon: '🆙', category: 'constancia', name: 'Subiendo como un cohete', desc: (n) => `Llega al nivel ${n}.`,
    events: ['level_up'], metric: (m) => m.level, tiers: [tier(5, 100, 1), tier(15, 250, 3), tier(30, 600, 6)] },
  { id: 'nivel-50', icon: '🌠', category: 'constancia', name: 'Medio Camino', desc: (n) => `Llega al nivel ${n}.`,
    events: ['level_up'], metric: (m) => m.level, tiers: [tier(50, 1500, 15)] },
  { id: 'misiones-5', icon: '✅', category: 'constancia', name: 'Misión cumplida', desc: (n) => `Completa y recoge ${n} misiones.`,
    events: ['missions'], metric: counter('ach:missions'), tiers: [tier(5, 60), tier(30, 200, 2), tier(100, 500, 5)] },
  { id: 'dia-completo-1', icon: '🗓️', category: 'constancia', name: 'Día completo', desc: (n) => `Completa las 3 misiones diarias ${n === 1 ? 'en un día' : `en ${n} días`}.`,
    events: ['mission_sets'], metric: counter('ach:mission_sets'), tiers: [tier(1, 50), tier(7, 200, 2), tier(30, 600, 6)] },
  { id: 'recompensas-7', icon: '🎁', category: 'constancia', name: 'Siempre puntual', desc: (n) => `Recoge ${n} recompensas diarias.`,
    events: ['daily_rewards'], metric: counter('ach:daily_rewards'), tiers: [tier(7, 80), tier(30, 250, 3), tier(100, 700, 8)] },

  // ── Amigos ──
  { id: 'primer-amigo', icon: '🤝', category: 'social', name: 'Primer amigo', desc: () => 'Añade a tu primer amigo.',
    events: ['friend_added'], metric: (m) => m.friends, tiers: [tier(1, 50)] },
  { id: 'amigos-5', icon: '👥', category: 'social', name: 'Pandilla espacial', desc: (n) => `Ten ${n} amigos.`,
    events: ['friend_added'], metric: (m) => m.friends, tiers: [tier(5, 100, 1), tier(15, 250, 3), tier(30, 500, 5)] },
].map((achievement) => Object.freeze(achievement)));

export const ACHIEVEMENTS_BY_ID = new Map(ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]));

/** Ids que el catálogo y el manifiesto dan por existentes (SPEC §6). */
export const REQUIRED_ACHIEVEMENT_IDS = Object.freeze(['aciertos-500', 'rapido-50', 'combo-15', 'aventura-5-jefes', 'aventura-completa', 'planetas-10', 'racha-30-dias']);
