// Emotes: los dibujos animados que se mandan en las partidas (docs/EMOTES.md). Aquí, lo que saben servidor y cliente: cuáles hay, cómo se
// consiguen, cuándo se pueden mandar y cada cuánto. Los dibujos están en public/js/art/emotes/. Ninguno da ventaja.
// No van en CATALOG (shared/catalog.js): entrarían en los cofres de siempre, en la oferta del día y en el logro «Con mucho estilo».
//
//   EMOTES, DRAWN_EMOTES, findEmote(id)      los 50; los que ya tienen dibujo; uno por su id
//   DEFAULT_WHEEL                            los 8 de entrada, cada uno en el hueco del emoji al que sustituye
//   valeAhora(emote, momento, now)           ¿se puede mandar ahora? Lo decide el servidor; la rueda apaga los que no (§8)
//   fraseVale(momento)                       ¿y una frase? Siempre, menos donde solo valen ánimos o nada (Dibuja y adivina)
//   hayCalma(momento, now)                   ¿a otra persona le acaba de ir mal?
//   EMOTE_TIMES, CHEST_EMOTE_CHANCE          frenos, calma y plazo para chocar (§4, §5 y §8); lo que sale en cada cofre (§6)
//   MUTE_MESSAGES                            «No ver sus emotes» en cada sala (§4)
//   comoSeConsigue(emote), GRUPO             la frase de la ficha y el apartado de la mochila
//   levelEmote(n)                            el que da un nivel del Camino, o null
//   EMOTE_VIEWS                              ajuste «Emotes de los demás»: moviéndose, quietos o no verlos (§7)

// Las 50 filas, en el orden de la mochila.
// [id, nombre, qué hace, rareza, cómo se consigue, emoji de siempre (0-7, shared/constants.js), extra]
//   cómo: ['entrada'] · ['logro', id, nivel] · ['cuenta', contador, n] · ['deberes', n] · ['repaso', n] · ['globo'] · ['ayudar'] · ['clan'] · ['planeta', zonas]
//         · ['nivel', n] · ['tienda', monedas] · ['cofre']
//   extra: dibujo (YA está dibujado: los que no, ni se enseñan ni se consiguen; al dibujarlo, se le pone y quien ya cumpla lo recibe) · combo (lo que sale al contestarlo)
//         · pica (a quien le acaba de ir mal le suena a burla: §8) · clase (de la clase o del clan: apartado propio y fuera del recuento)
const F = [
  // ── De entrada (9): uno por cada emoji de antes, y «Con calma»
  ['choca', '¡Choca esos cinco!', 'Lumi levanta la mano y espera. Si alguien toca, chocan de un salto', 'comun', ['entrada'], 0, { dibujo: 1, combo: 'chocados' }],
  ['hola', '¡Hola, hola!', 'Cometa saca la cabeza por un agujero de la pantalla y saluda con las dos patas', 'comun', ['entrada'], 1, { dibujo: 1 }],
  ['ostras', '¡Ostras!', 'A Tuerca se le salen los ojos con muelles y vuelven a su sitio, «boing»', 'comun', ['entrada'], 2, { dibujo: 1 }],
  ['uf', '¡Uf, por los pelos!', 'Suspiro se seca la frente y se desinfla como un globo', 'comun', ['entrada'], 3, { dibujo: 1 }],
  ['pienso', 'Déjame pensar…', 'A Olmo le salen engranajes de la cabeza y mastica una pluma', 'comun', ['entrada'], 4, { dibujo: 1 }],
  ['aplauso', '¡Plas, plas!', 'Olmo aplaude con las alas y se le caen hojas de la emoción', 'comun', ['entrada'], 5, { dibujo: 1 }],
  ['animo', '¡Tú puedes!', 'Lumi anima con dos pompones y rayos de luz detrás', 'comun', ['entrada'], 6, { dibujo: 1 }],
  ['encanta', '¡Me encanta!', 'Brasa sopla un corazón de fuego que se hace enorme y estalla en corazoncitos', 'comun', ['entrada'], 7, { dibujo: 1 }],
  ['calma', 'Con calma', 'Lumi respira hondo dentro de una burbuja: se hincha, se deshincha y sonríe', 'comun', ['entrada'], 0, { dibujo: 1 }],
  // ── Trivial (5)
  ['risa', '¡Me parto!', 'Lumi rueda por el suelo de la risa, de un lado a otro, con lagrimones', 'raro', ['logro', 'partidas-10', 1], 1, { dibujo: 1, pica: 1 }],
  ['bombilla', '¡Ya lo tengo!', 'Tuerca tira de una cuerda y se enciende una bombilla más grande que él', 'raro', ['logro', 'aciertos-100', 1], 4],
  ['esponja', 'Cabeza de esponja', 'Una esponja con gafas absorbe letras y números y se pone gorda y feliz', 'epico', ['logro', 'respuestas-250', 1], 4],
  ['piedra', 'Me quedo de piedra', 'Cometa se convierte en estatua, se le posa un pájaro en la cabeza y revienta la piedra', 'legendario', ['logro', 'aciertos-500', 1], 2, { dibujo: 1 }],
  ['equilibrio', '¡Redondo!', 'Brasa hace equilibrios sobre una pelota con tres estrellas girando en la cola', 'epico', ['logro', 'perfecta-1', 1], 5],
  // ── Los modos del Trivial (4)
  ['escalera', 'Paso a paso', 'Cometa sube a saltos una escalera que se enciende a su paso, y el último salto es doble y con voltereta', 'raro', ['logro', 'escalera-peldanos', 1], 6, { dibujo: 1 }],
  ['ultimo', 'Me queda un corazón', 'Un corazoncito con tirita hace flexiones y le tiemblan los brazos', 'raro', ['logro', 'supervivencia-10', 1], 3],
  ['prisas', '¡Qué carreras!', 'Un despertador con zapatillas llega corriendo, frena derrapando y se sienta a beber agua', 'raro', ['logro', 'contrarreloj-10', 1], 3, { pica: 1 }],
  ['llanto', 'Lloro a mares', 'A Suspiro le salen dos chorros de lágrimas, se hace un charco y pasa un barquito', 'epico', ['logro', 'repaso-limpio-10', 1], 3, { dibujo: 1, pica: 1 }],
  // ── Campaña (3)
  ['despegue', '¡Despegamos!', 'La nave tiembla, despega entre nubes de humo y vuelve con paracaídas', 'raro', ['logro', 'primer-nivel', 1], 5, { dibujo: 1 }],
  ['fiesta', '¡Achís… confeti!', 'A Brasa le pica la nariz, coge aire, «¡chís!», y estornuda una lluvia de confeti', 'epico', ['logro', 'primer-jefe', 1], 5, { dibujo: 1 }],
  ['constelacion', 'Constelación', 'Salen estrellas sueltas, Lumi las une con el dedo y aparece un dragón que se estira y se duerme', 'legendario', ['logro', 'estrellas-30', 2], 5],
  // ── Crucigramas (5)
  ['goma', 'Borrón y a otra cosa', 'Una goma de borrar hace surf por una raya de lápiz y la va borrando', 'comun', ['logro', 'cruci-primero', 1], 3],
  ['lapiz', '¡Echo humo!', 'El lápiz escribe tan deprisa que se pone rojo, suda y echa humo', 'raro', ['logro', 'cruci-hechos', 1], 3, { dibujo: 1 }],
  ['lupa', '¡Lo sospechaba!', 'Olmo sigue unas huellas con la lupa y se encuentra a sí mismo', 'raro', ['logro', 'cruci-secretas', 1], 4],
  ['paloma', '¡Correo volando!', 'Una paloma con casco aterriza de barriga y saca un sobre con un corazón', 'raro', ['logro', 'cruci-enviar', 1], 7],
  ['duo', 'A cuatro manos', 'Dos lápices, uno grande y uno mordido, bailan agarrados y dibujan una espiral', 'epico', ['logro', 'cruci-duo', 1], 7],
  // ── La Última Carta (3)
  ['abanico', 'Barajo a ocho manos', 'Tinta baraja a toda velocidad con sus ocho brazos y una carta le cae en la cabeza', 'comun', ['cuenta', 'cl:cards:games', 1], 1],
  ['mascuatro', '¡Me cayó el +4!', 'Le cae encima a Tinta un abanico de cartas enorme, se queda plana y saca una banderita blanca', 'epico', ['cuenta', 'cl:cards:games', 10], 3, { dibujo: 1, pica: 1 }],
  ['domador', 'A la segunda, sí', 'Un número con melena de león salta por el aro y se tumba a que le rasquen', 'epico', ['logro', 'clasicos-domar', 1], 6],
  // ── Ajedrez (3)
  ['torre', 'Torre de gelatina', 'La torre salta y se queda temblando como un flan', 'comun', ['logro', 'ajedrez-primera', 1], 2],
  ['tiovivo', 'Caballo de tiovivo', 'El caballo sube y baja en su barra, con luces y musiquilla', 'raro', ['logro', 'ajedrez-lecciones', 1], 1],
  ['jaque', '¡Ay, mi rey!', 'El rey se marea y se tambalea; dos peones lo empujan para que no se caiga y la corona salta', 'epico', ['logro', 'ajedrez-partidas', 1], 3, { dibujo: 1, pica: 1 }],
  // ── En línea y El Gran Viaje (3)
  ['reverencia', '¡Buena partida!', 'Dos naves se inclinan una delante de la otra y se quitan el sombrero', 'raro', ['logro', 'primera-batalla', 1], 0],
  ['hula', 'Hula-planeta', 'Un planeta baila el hula-hoop con su propio anillo y la luna se lo pasa pipa', 'epico', ['logro', 'gran-viaje', 1], 1, { dibujo: 1 }],
  // ── Torneo (1)
  ['tentetieso', 'Me caigo y me levanto', 'Un tentetieso con cara de Lumi cae a un lado, al otro, y siempre acaba de pie', 'epico', ['logro', 'torneo-duelos', 1], 6],
  // ── Mis deberes y la clase (4)
  ['globo', '¡Deberes hechos!', 'Olmo sube en globo mientras se marcan solas las casillas de su libreta', 'raro', ['deberes', 1], 5, { dibujo: 1, clase: 1 }],
  ['libro', 'Me ha atrapado', 'Un libro abraza a Cometa, se cierra con él dentro y asoma la cola', 'epico', ['repaso', 1], 7, { clase: 1 }],
  ['todos', '¡Entre todos!', 'Los siete guías van apretados en la cesta de un globo y saludan', 'epico', ['globo'], 5, { clase: 1 }],
  ['mano', 'Te echo una mano', 'Tinta sujeta con cada brazo a alguien que se resbalaba', 'epico', ['ayudar'], 7, { clase: 1 }],
  // ── El clan (2)
  ['pina', '¡Equipo!', 'Muchas manos de colores se juntan en el centro y suben a la vez', 'raro', ['clan'], 7, { clase: 1 }],
  ['bandera', '¡Nuestro clan!', 'Lumi y Brasa izan una bandera con el escudo del clan de quien lo manda y le saludan', 'raro', ['planeta', 5], 5, { clase: 1 }],
  // ── El Camino de niveles (3)
  ['burbuja', 'Paseo en burbuja', 'Cometa flota dentro de una pompa, da vueltas y se le escapa un pez', 'raro', ['nivel', 10], 1],
  ['baile', 'El bip-bop', 'Tuerca baila en una pista de luces, con ecualizador en la barriga', 'epico', ['nivel', 20], 1, { dibujo: 1 }],
  ['supernova', 'Supernova', 'Una estrella se encoge, se encoge… y estalla en anillos de todos los colores', 'legendario', ['nivel', 50], 5],
  // ── Constancia (1)
  ['plantita', 'Un poquito cada día', 'Olmo riega una semilla: brote, tallo y una flor que le da un beso', 'raro', ['logro', 'recompensas-7', 1], 6],
  // ── Tienda (4)
  ['pompas', 'Pompas', 'Lumi sopla pompas y dentro de cada una hay un planeta', 'comun', ['tienda', 150], 1],
  ['sueno', 'Qué sueñito', 'Cometa duerme hecho un ovillo, con gorro, y le sale una pompa por la nariz', 'raro', ['tienda', 350], 4, { dibujo: 1, pica: 1 }],
  ['pinguino', 'Pingüino patinador', 'Un pingüino con bufanda patina, resbala y convierte el resbalón en pirueta', 'raro', ['tienda', 350], 3],
  ['cactus', 'Cactus mimoso', 'Un cactus pide un abrazo, se pone corchos en los pinchos y vuelve a pedirlo', 'epico', ['tienda', 700], 7],
  // ── Solo en cofres (1)
  ['papel', 'Dragón de papel', 'Una hoja se dobla sola y se vuelve un dragón de papel que echa a volar', 'legendario', ['cofre'], 5],
];
export const EMOTES = Object.freeze(F.map(([id, name, hace, rarity, obtain, viejo, extra = {}]) => Object.freeze({ id, name, hace, rarity, obtain: Object.freeze(obtain), viejo, ...extra })));
export const DRAWN_EMOTES = Object.freeze(EMOTES.filter((emote) => emote.dibujo));
export const findEmote = (id) => EMOTES.find((emote) => emote.id === id) ?? null;

export const WHEEL_SIZE = 8;
export const DEFAULT_WHEEL = Object.freeze(EMOTES.slice(0, WHEEL_SIZE).map((emote) => emote.id));

/**
 * everyMs: uno cada tanto · sameMs: el mismo · highFiveMs: lo que se espera a que alguien choque. Además del tope de siempre de cada sala, que cuenta las frases.
 * calmMs: lo que dura la calma cuando no la marca una fase de la partida (una palabra fallada a dúo; en Clásicos, TABLE_TIMES.calmMs).
 */
export const EMOTE_TIMES = Object.freeze({ everyMs: 3_000, sameMs: 6_000, highFiveMs: 12_000, calmMs: 4_000 });
export const EMOTE_VIEWS = Object.freeze(['move', 'still', 'off']);
/** Los mensajes de «No ver sus emotes», { playerId, on }: contestan con la instantánea de quien lo pide, y en ella `you.muted` (si no hay nadie, no va). En Clásicos es `tb_mute`. */
export const MUTE_MESSAGES = Object.freeze({ online: 'room_mute', crosswords: 'cw_mute', board: 'bd_mute' });
/** Los errores que la pantalla no enseña: ahora no toca, no es suyo, ya no se puede chocar. */
export const SILENT_ERRORS = Object.freeze(['emote_wait', 'emote_locked', 'emote_late']);
/** Probabilidad de que en un cofre salga, además de lo de siempre, uno que le falte. */
export const CHEST_EMOTE_CHANCE = Object.freeze({ wood: 0.04, silver: 0.10, gold: 0.25 });

/**
 * El momento en que está una sala PARA UNA PERSONA. Lo calcula el servidor y se lo manda en su `you.moment`, sin lo que sea falso:
 *   calma      a otra persona le acaba de ir mal. Con `hasta` (la hora del servidor), se acaba sola; si no, con la instantánea siguiente
 *   delante    ha acabado y alguien que sigue ahí ha quedado (o va) por detrás
 *   solo       en «Dibuja y adivina», para que un emote no chive la palabra ni se burle de un dibujo: 'animos', solo los que dan ánimos y ninguna frase;
 *              'nada', a quien dibuja o ya sabe la palabra
 * @typedef {{ calma?: boolean, hasta?: number, delante?: boolean, solo?: 'animos'|'nada' }} Momento
 */
/** Los que dan ánimos: los que sustituyen a 👍, 💪 y ❤️ (CALM_EMOTES de shared/clasicos/online.js). */
const ANIMOS = Object.freeze([0, 6, 7]);
/** ¿A otra persona le acaba de ir mal? @param {Momento} momento @param {number} [now] la hora del servidor */
export const hayCalma = ({ calma = false, hasta = Infinity }, now = 0) => calma && now < hasta;
/** Los que pican, ni en la calma ni quien va por delante; los demás, siempre, menos donde solo valen ánimos o nada. @param {{ pica?: number, viejo: number }} emote @param {Momento} [momento] @param {number} [now] la hora del servidor */
export const valeAhora = ({ pica, viejo }, momento = {}, now) => (!momento.solo || (momento.solo === 'animos' && ANIMOS.includes(viejo))) && (!pica || !(momento.delante || hayCalma(momento, now)));
/** ¿Se puede mandar ahora una frase? @param {Momento} [momento] */
export const fraseVale = ({ solo } = {}) => !solo;

const veces = (n, uno, varios) => (n === 1 ? uno : varios.replace('#', n));
const LOGRO = {
  'partidas-10': 'Juega 10 partidas de preguntas', 'aciertos-100': 'Acierta 100 preguntas', 'respuestas-250': 'Responde 250 preguntas, aciertes o no', 'aciertos-500': 'Acierta 500 preguntas',
  'perfecta-1': 'Termina una partida sin fallos', 'escalera-peldanos': 'Sube 5 peldaños de la Escalera en una partida', 'supervivencia-10': 'Acierta 10 en una partida de Supervivencia', 'contrarreloj-10': 'Acierta 10 en un Contrarreloj',
  'repaso-limpio-10': 'Supera en el Repaso 10 preguntas que habías fallado', 'primer-nivel': 'Supera tu primer nivel de la Campaña', 'primer-jefe': 'Vence a tu primer jefe de planeta', 'estrellas-30': 'Reúne 100 estrellas en la Campaña',
  'cruci-primero': 'Termina tu primer crucigrama de un mapa', 'cruci-hechos': 'Termina 10 crucigramas de los mapas', 'cruci-secretas': 'Adivina 5 palabras secretas antes de tiempo',
  'cruci-enviar': 'Un amigo termina un crucigrama que le has enviado', 'cruci-duo': 'Completa 5 crucigramas a dúo', 'clasicos-domar': 'Acierta 3 operaciones que se te resistían',
  'ajedrez-primera': 'Termina una partida de ajedrez', 'ajedrez-lecciones': 'Termina 4 lecciones de ajedrez', 'ajedrez-partidas': 'Termina 10 partidas de ajedrez', 'primera-batalla': 'Juega una partida en línea, de lo que sea',
  'gran-viaje': 'Termina un Gran Viaje', 'torneo-duelos': 'Juega 30 duelos de torneo, ganes o no', 'recompensas-7': 'Recoge 7 recompensas diarias, sin que sean seguidas',
};
/** La frase que ve el niño en la ficha. */
export function comoSeConsigue({ obtain: [tipo, a], obtain }) {
  switch (tipo) {
    case 'entrada': return 'Lo tienes desde el principio';
    case 'logro': return LOGRO[a];
    case 'cuenta': return veces(obtain[2], 'Termina una partida de La Última Carta', 'Termina # partidas de La Última Carta');
    case 'deberes': return 'Termina unos deberes';
    case 'repaso': return 'Repasa lo que se te resistió en unos deberes';
    case 'globo': return 'Vuela el globo de tu clase';
    case 'ayudar': return 'Tu profe te da un premio por «Ayudar a los demás»';
    case 'clan': return 'Tu clan completa su primera misión';
    case 'planeta': return `El planeta de tu clan llega a ${a} zonas`;
    case 'nivel': return `Llega al nivel ${a}`;
    case 'tienda': return `En la tienda, por ${a} monedas`;
    case 'cofre': return 'Sale en los cofres';
    default: return '';
  }
}
export const GRUPO = Object.freeze({ entrada: 'De entrada', deberes: 'Mi clase', repaso: 'Mi clase', globo: 'Mi clase', ayudar: 'Mi clase', clan: 'Mi clan', planeta: 'Mi clan', nivel: 'Camino de niveles', tienda: 'Tienda', cofre: 'Cofres' });

/** El que llega con ese nivel, además de su premio de siempre (shared/levels.js, que no cambia). Solo si ya está dibujado. */
export const levelEmote = (level) => DRAWN_EMOTES.find(({ obtain: [tipo, n] }) => tipo === 'nivel' && n === level) ?? null;
