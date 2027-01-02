// TriviGalaxia — AYUDA · #/ayuda (con o sin sesión)
//
// Navegable por secciones (`?seccion=como|modos|crucigramas|clasicos|premios|comodines|online|faq|familias`):
// cómo se juega, los modos (con «Campaña»), los crucigramas (si se pueden jugar), monedas y gemas, comodines, juego online seguro, preguntas frecuentes
// y un apartado para familias y profesorado (control parental, «Mis clases» y deberes, modo clase, paquetes de los profes, instalar como
// aplicación).
// Los números salen de shared/constants.js para que la ayuda no se quede vieja si cambian las reglas. Lo que el profe ha
// apagado en su panel (docs/CONTROL.md) no se anuncia: sale una línea que cuenta qué está descansando.

import { h, useCss, fx } from '../core/dom.js';
import { control, onControl } from '/js/core/control.js';
import { GAME_NAME, TRIVIA_NAME, CONTROL, SOLO_MODES, ONLINE_MODES, ADVENTURE, POWERUPS, POWERUP_LIMITS, ECONOMY, SCORING, ROOM, GROUPS, QUICK_PHRASES, DAILY_LOGIN_REWARDS, LADDER, LADDER_LIFELINES } from '/shared/constants.js';
import { ScreenHeader, Panel, Button, Chip, DifficultyChip, RestingLine } from '../ui/index.js';
import { icon, coinEl, gemEl, chestEl, lumiEl } from '../art/index.js';
import { emoteQuieto } from '/js/views/coleccion/dibujo.js';
import { CHEST_EMOTE_CHANCE } from '/shared/emotes.js';
import { PruebaFormatos } from './ayuda/prueba.js';
import { ladderIcon, lifelineIcon } from '/js/art/escalera.js';
import { gameAvailable } from '/js/core/games.js';
import { ROYALE, ROYALE_NAME } from '/shared/royale/contrato.js';
import { ABIERTO } from '/shared/royale/linea.js';
import { BIRDS, BIRDS_NAME } from '/shared/birds/contrato.js';
import { HelpArt } from '/js/ui/help-prize.js';
import { TOURNAMENT_MODE } from '/shared/torneo/online.js';
import { CROSSWORDS, CROSSWORD_MAPS, HELPS, HELP_RULES, HELP_SOURCES } from '/shared/crosswords.js';

const POWERUP_ART = { fifty: '50-50', freeze: 'copo', double: 'x2', shield: 'escudo', skip: 'saltar' };
/** Las fotos de verdad, con su autor y su licencia (las escribe tools/images/build.mjs). Se piden al abrir la lista. */
function Fotos() {
  const link = (text, href) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  const list = h('ul.ayuda-list', h('li', 'Un momento…'));
  const box = h('details.ayuda-fotos', h('summary', 'Autores de las fotos'), h('p.ayuda-p', 'Están recortadas o reducidas, y se comparten con la misma licencia que la original.'), list);
  box.addEventListener('toggle', async () => {
    if (!box.open || box.dataset.ready) return;
    try {
      const res = await fetch('/img/fotos-lista.json');
      if (!res.ok) throw new Error(String(res.status));
      list.replaceChildren(...(await res.json()).map(([title, page, author, license, url, changes]) => h('li', link(title, page), `, de ${author} (`, link(license, url), `). ${changes}.`)));
      box.dataset.ready = '1';
    } catch { list.replaceChildren(h('li', 'Ahora no se puede enseñar la lista. Cierra y abre otra vez.')); }
  });
  return box;
}

const TODAS = [
  { id: 'como', label: 'Cómo se juega', icon: 'jugar' },
  { id: 'modos', label: 'Modos de juego', icon: 'aventura' },
  { id: 'crucigramas', label: 'Crucigramas', icon: 'crucigrama' },
  { id: 'clasicos', label: 'Clásicos', icon: 'juegos' },
  { id: 'premios', label: 'Monedas y gemas', icon: 'moneda' },
  { id: 'comodines', label: 'Comodines', icon: '50-50' },
  { id: 'online', label: 'Online seguro', icon: 'online' },
  { id: 'faq', label: 'Preguntas', icon: 'ayuda' },
  { id: 'familias', label: 'Familias y profes', icon: 'adultos' },
];

/** Lo que sale un emote en un cofre, de cada 100. */
const chance = (chest) => Math.round(CHEST_EMOTE_CHANCE[chest] * 100);

/* ---------- piezas de contenido ---------- */
const p = (...c) => h('p.ayuda-p', ...c);
const b = (t) => h('b', t);
const titulo = (t) => h('h3.ayuda-h3', t);
const tarjeta = (ico, nombre, texto, extra) => h('li.ayuda-card', h('span.ayuda-card__icon', typeof ico === 'string' ? icon(ico, { size: null }) : ico),
  h('div.ayuda-card__text', h('b', nombre), h('span', texto), extra ?? null));
const tarjetas = (...items) => h('ul.ayuda-cards', ...items);
const pasos = (...items) => h('ol.ayuda-steps', items.map((it, i) => h('li', h('span.ayuda-steps__n', { aria: { hidden: 'true' } }, String(i + 1)), h('span', ...[].concat(it)))));
const puntos = (...items) => h('ul.ayuda-list', items.filter(Boolean).map((it) => h('li', ...[].concat(it))));
const pregunta = (q, ...a) => h('details.ayuda-faq', h('summary', h('span', q)), h('div.ayuda-faq__a', ...a));
const aviso = (ico, ...c) => h('p.ayuda-note', icon(ico, { size: 30 }), h('span', ...c));

export default async function ayuda(ctx) {
  await useCss('/css/views/ayuda.css');
  const conSesion = ctx.session.authed;
  // Sin sesión no se sabe si este servidor tiene crucigramas: se cuentan igual, que es lo normal.
  const crucigramas = conSesion ? gameAvailable('crosswords') : control.modeOn('crosswords');
  const clasicos = conSesion ? gameAvailable('classics') : control.modeOn('classics');
  const royale = conSesion ? gameAvailable(ROYALE) : control.modeOn(ROYALE);
  const birds = conSesion ? gameAvailable(BIRDS) : control.modeOn(BIRDS);
  /** Los juegos encendidos además del de preguntas, y una lista con comas y una «y» al final. */
  const otros = [crucigramas && 'los Crucigramas', clasicos && 'los Clásicos', royale && ROYALE_NAME, birds && BIRDS_NAME].filter(Boolean);
  const lista = (nombres) => nombres.map((nombre, i) => [i === 0 ? '' : i === nombres.length - 1 ? ' y ' : ', ', b(nombre)]);
  const SECCIONES = TODAS.filter((s) => (s.id !== 'crucigramas' || crucigramas) && (s.id !== 'clasicos' || clasicos));
  // Los rangos del Camino de niveles (docs/NIVELES.md) salen de su tabla. Se carga aparte y con red de seguridad: una pestaña
  // que se quedó abierta con la versión anterior del juego no puede leerla, y allí la ayuda sigue como estaba.
  const RANGOS = (await import('/shared/levels.js').catch(() => null))?.RANKS ?? null;
  const ir = (ruta, query) => () => ctx.navigate(ruta, query ? { query } : undefined);
  const enlace = (label, ruta, ico, variant = 'secondary', query) => Button({ label, icon: ico, variant, onClick: ir(ruta, query) });

  const on = (modo) => control.modeOn(modo);
  /** Tarjetas de modos: solo los encendidos. `items` = [id, icono, nombre, texto]. */
  const modos = (...items) => { const list = items.filter(([id]) => on(id)); return list.length ? tarjetas(...list.map(([, ...t]) => tarjeta(...t))) : null; };
  const apagados = () => ['adventure', 'timeattack', 'survival', 'ladder', 'daily', 'review'].filter((id) => !on(id)).map((id) => SOLO_MODES[id].name)
    .concat(on('quick') ? [] : ONLINE_MODES.quick.name, on('private') ? [] : 'Salas privadas', on('board') ? [] : 'El Gran Viaje', on('tournament') ? [] : 'Torneo', on('wheel') ? [] : 'Ruleta diaria', on('crosswords') ? [] : 'Crucigramas', on(ROYALE) ? [] : ROYALE_NAME, on(BIRDS) ? [] : BIRDS_NAME, on('classics') ? [on('draw') ? [] : 'Dibuja y adivina', on('cards') ? [] : 'La Última Carta', on('chess') ? [] : 'Ajedrez'].flat() : 'Clásicos');

  /* ================================================================ */
  /* Contenido de cada sección (perezoso)                              */
  /* ================================================================ */
  const CONTENIDO = {
    como: () => [
      otros.length ? aviso('juegos', 'Aquí hay ', b(`${['dos', 'tres', 'cuatro', 'cinco'][otros.length - 1]} juegos`), ': ', lista([TRIVIA_NAME, ...otros]),
        '. Se elige al entrar y se cambia cuando quieras con ', b('«Cambiar de juego»'), '. Tus monedas, tu nivel, tus amigos y tus misiones son los mismos en todos.') : null,
      p(`Jugar a ${TRIVIA_NAME} es muy fácil. En cada partida te salen preguntas y tú eliges la respuesta:`),
      pasos(
        [b('Lee la pregunta.'), ' Si quieres que Lumi te la lea, pulsa el altavoz. Si lleva un dibujo, tócalo para verlo más grande.'],
        [b('Toca la respuesta'), ' que creas correcta antes de que se acabe el tiempo. Con teclado, pulsa ', b('1, 2, 3 o 4'), '.'],
        [b('Mira la explicación.'), ' Aciertes o falles, siempre aprendes algo nuevo.'],
        [b('Suma puntos.'), ` Si respondes rápido ganas más, y con ${SCORING.comboStart} aciertos seguidos se enciende la racha.`],
        [b('Recoge tus premios'), ' al terminar: estrellas, monedas y experiencia.']),
      titulo('Otras maneras de contestar'),
      p('A veces no hay que elegir entre cuatro respuestas: hay que ', b('unir parejas'), ', ', b('poner en orden'), ', ', b('escribir'), ' la respuesta, ', b('tocarla en un mapa'), ', ', b('mover las agujas'), ' de un reloj o ', b('pagar con monedas'), '. Tienes más tiempo y, cuando acabes, pulsa ', b('Comprobar'), '. Al unir y al ordenar, lo que tengas bien ya te da puntos. ¡Pruébalo!'),
      PruebaFormatos(),
      titulo('La dificultad'),
      h('div.ayuda-chips', control.difficulties().flatMap((d) => [DifficultyChip(d), h('span', { 1: '1.º y 2.º', 2: '3.º y 4.º', 3: '5.º y 6.º', 4: 'para retarse' }[d])])),
      !control.difficultyOn(4) ? null : p('¿Te sabes todo lo de primaria? Prueba ', b('Experto'), ': preguntas de pensar que van más allá de 6.º, con más tiempo para darle vueltas y más puntos por acierto.'),
      p('También hay dificultad ', b('automática'), ': empieza con el nivel de tu curso y se adapta según vas acertando', control.difficultyOn(4) ? ' (en 5.º y 6.º, si aciertas mucho, ¡llega hasta Experto!)' : '', '. Puedes cambiarla en Ajustes.'),
      aviso('corazon', b('Fallar no pasa nada.'), ' Las preguntas que fallas se guardan en ', b('Repaso'), ' para que las vuelvas a intentar.'),
      h('div.ayuda-actions', conSesion
        ? enlace('Ver el tutorial', '/tutorial', 'jugar', 'primary', { volver: 'ayuda' })
        : enlace('Crear jugador', '/registro', 'aventura', 'primary')),
    ],

    modos: () => [
      RestingLine(ctx, apagados()),
      titulo('Para jugar a tu aire'),
      modos(
        ['adventure', 'aventura', SOLO_MODES.adventure.name, `Viaja por el mapa de la galaxia. Cada planeta tiene ${ADVENTURE.levelsPerPlanet} niveles, con un jefe al final. ¡Consigue hasta 3 estrellas en cada nivel!`],
        ['classic', 'rayo', SOLO_MODES.classic.name, `${SOLO_MODES.classic.questions} preguntas de los planetas que tú elijas.`],
        ['timeattack', 'cronometro', SOLO_MODES.timeattack.name, `${SOLO_MODES.timeattack.seconds} segundos para acertar todas las que puedas. Cada acierto te da tiempo extra. La partida dura, como mucho, ${SOLO_MODES.timeattack.maxSeconds / 60} minutos.`],
        ['survival', 'corazon', SOLO_MODES.survival.name, `Tienes ${SOLO_MODES.survival.lives} vidas y las preguntas son cada vez más difíciles. ¿Hasta dónde llegas?`],
        ['ladder', ladderIcon({ size: null }), SOLO_MODES.ladder.name, `${LADDER.steps} preguntas sin reloj. Cada acierto sube un peldaño y el premio crece. Puedes plantarte y llevarte lo ganado, o seguir subiendo.`],
        ['daily', 'calendario', SOLO_MODES.daily.name, `Las mismas ${SOLO_MODES.daily.questions} preguntas para todo el mundo, una vez al día. Sin comodines.`],
        ['review', 'cerebro', SOLO_MODES.review.name, 'Vuelve a intentar las preguntas que fallaste. Si las aciertas dos veces, ¡superadas!']),
      ...(on('ladder') ? [
        titulo(`Cómo se sube la ${SOLO_MODES.ladder.name}`),
        pasos(
          [b('Lee con calma.'), ' Aquí no hay reloj. Las preguntas son de cuatro respuestas y, según subes, se van poniendo más difíciles.'],
          [b('Marca y confirma.'), ' Toca una respuesta para marcarla (puedes cambiarla) y pulsa ', b('¡Confirmo!'), '. Con teclado: ', b('1, 2, 3 o 4'), ' y luego ', b('Intro'), '.'],
          [b('Sube peldaños.'), ' Cada acierto vale más monedas que el anterior. El premio de cada peldaño está escrito en la escalera.'],
          [b('Estaciones espaciales.'), ` Están en los peldaños ${LADDER.safeSteps.join(' y ')}. Si fallas, la partida termina: bajas a la última estación que pasaste y te llevas su premio.`],
          [b('Plántate cuando quieras.'), ' Con ', b('Me planto'), ' terminas y te llevas el premio del último peldaño que has subido. Salir de la partida es lo mismo que plantarse.']),
        p('Tienes ', b('tres comodines'), ', uno de cada en cada partida. Son gratis y solo valen aquí:'),
        tarjetas(...LADDER.lifelines.map((id) => tarjeta(lifelineIcon(id, { size: null }), LADDER_LIFELINES[id].name, {
          half: 'Quita dos respuestas que no son. Quedan dos en pie.',
          crowd: 'Votan los habitantes de la galaxia y ves cuántos eligen cada respuesta. Son personajes del juego y a veces se equivocan, sobre todo en las difíciles.',
          lumi: 'Lumi te cuenta lo que sabe. Si lo sabe, te dice cuál es. Si duda, te dice una que seguro que no es. Nunca te engaña.',
        }[id]))),
      ] : []),
      titulo('Con tu profe'),
      tarjetas(
        tarjeta('mochila', SOLO_MODES.homework.name, 'Preguntas que manda tu profe a la clase. Van sin reloj, así que piensa con calma. Si paras, se guardan y otro día sigues donde lo dejaste. Están en «Mis clases».')),
      titulo('Para jugar con más gente'),
      modos(
        ['quick', 'online', ONLINE_MODES.quick.name, `Jugáis de ${ONLINE_MODES.quick.minPlayers} a ${ONLINE_MODES.quick.maxPlayers} jugadores (tú incluido) a ${ONLINE_MODES.quick.questions} preguntas. Si ganas, consigues trofeos y subes de liga.`],
        ['private', 'sala', ONLINE_MODES.private.name, `Crea una sala y comparte su código de ${ROOM.codeLength} letras con tu familia o tus amigos (hasta ${ONLINE_MODES.private.maxPlayers} jugadores).`],
        ['board', 'ruleta', 'El Gran Viaje', 'Un tablero con dado para 2 a 6 personas. A la estación de cada planeta se llega con el número justo del dado: allí se gana su emblema. Con todos, ¡a por la Gran Estrella! En cada turno contesta quien tira y los demás miran; con la ballena y en los minijuegos jugáis todos a la vez. Fallar nunca te quita nada, y cada tres aciertos en las demás casillas dan un truco para el dado. Quien supera un minijuego elige otro truco. Si sois cinco o seis, hay un reloj de 40 minutos: al acabarse, ganan quienes tienen más emblemas. Quien crea la sala puede quitarlo.'],
        ['tournament', 'bandera', TOURNAMENT_MODE.name, `Para ${TOURNAMENT_MODE.minPlayers} a ${TOURNAMENT_MODE.maxPlayers} amigos, con código. Duelos a la vez, copas y una gran final. Se juega hasta el final: cada acierto enciende una luz en el cielo de todos.`],
        ['class', 'clase', ONLINE_MODES.class.name, `Para jugar toda la clase a la vez (hasta ${ONLINE_MODES.class.maxPlayers}) con la pantalla del profe. Lo crea tu profe; tú entras con «Tengo un código de sala».`]),
    ],

    crucigramas: () => [
      p('Un crucigrama es un tablero de palabras. Lee la pista, escribe la palabra y, cuando las tengas todas, en la columna dorada aparecerá una ', b('palabra secreta'), '.'),
      pasos(
        [b('Toca una fila'), ' y lee su pista. Con el altavoz, Lumi te la lee.'],
        [b('Escribe la palabra'), ' con las teclas de la pantalla o con el teclado. No hacen falta tildes, pero la ', b('ñ'), ' sí cuenta.'],
        [b('Si no es, no pasa nada.'), ' Las letras que estén en su sitio se quedan y solo se borran las otras.'],
        [b('¿Ya la sabes?'), ` Puedes adivinar la palabra secreta antes de terminar, para ganar más monedas. Tienes ${CROSSWORDS.secretTries} intentos.`],
        [b('Puedes salir cuando quieras:'), ' lo que lleves se guarda y otro día sigues.']),
      titulo('Qué hay'),
      tarjetas(
        tarjeta('aventura', 'Mapas', `${CROSSWORD_MAPS.length} lugares con ${CROSSWORDS.perMap} crucigramas cada uno: ${CROSSWORD_MAPS[0].name.toLowerCase()}, ${CROSSWORD_MAPS[3].name.toLowerCase()}, ${CROSSWORD_MAPS[7].name.toLowerCase()}… Empiezas con ${CROSSWORDS.mapsOpen} abiertos y los demás se abren jugando.`),
        tarjeta('escudo', 'Gigantes', `Hay uno al final de cada mapa y se abre al hacer sus ${CROSSWORDS.perMap} crucigramas. Es enorme: va en dos hojas y en la columna dorada se esconde una frase entera. El premio es un marco para tu avatar, distinto en cada mapa.`),
        tarjeta('corona', 'Nivel experto', `También se abre al completar un mapa: sus ${CROSSWORDS.perMap} crucigramas otra vez, con pistas más difíciles y sin ayudas. Por cada uno ganas una corona.`),
        tarjeta('calendario', 'El crucigrama del día', `El mismo para todo el mundo. Cada ${CROSSWORDS.dailyStreakEvery} que haces en su día, ganas un cofre. ¿Te has saltado uno? Está en el calendario.`),
        tarjeta('compartir', 'Enviar a un amigo', `Al terminar un crucigrama se lo puedes mandar a un amigo. Tiene ${CROSSWORDS.sendDays} días para hacerlo y luego veis cómo os ha salido a los dos.`),
        tarjeta('editar', 'Mensajes secretos', 'Elige un mensaje para un amigo y viaja escondido en la columna dorada de un crucigrama. No lo ve hasta que lo resuelve. Con gente de tu clase, si tu profe lo enciende y os da el visto bueno, también puedes escribir el tuyo: tu profe puede leerlo. ¿Te llega uno que no te gusta? Pulsa «Esto no me ha gustado» y no te llegará nada más de esa persona, tampoco en el clan de la clase. Si te paramos varios mensajes seguidos, hay un descanso de 15 minutos para escribir.'),
        on('crosswords-online') ? tarjeta('online', 'Online', 'Carreras, a ver quién lo termina antes, y crucigramas a dúo, entre dos y en el mismo tablero. Cada uno, desde su ordenador o su tableta.') : null),
      titulo('Las ayudas'),
      p('No son gratis ni se pagan durante la partida: ', b('se ganan jugando'), ' y se guardan hasta que las necesites. Hay cuatro:'),
      tarjetas(...Object.values(HELPS).map((a) => tarjeta(HelpArt(a.id, { size: '100%' }), a.name, {
        letter: 'Destapa la casilla que elijas.', column: 'Destapa una letra de la palabra secreta.',
        sweep: `Quita del teclado ${HELP_RULES.sweepLetters} letras que no están en la palabra.`, word: 'Lumi te dice la palabra entera. Es la más difícil de conseguir.',
      }[a.id]))),
      puntos(
        [`Cada `, b(`${HELP_SOURCES.bar.every} crucigramas`), ' que terminas ganas una.'],
        ['También las dan el crucigrama del día, completar un mapa, alguna misión, los cofres y los amigos que terminan lo que les envías.'],
        ['Tu profe te puede regalar alguna. Y cada día puedes comprar unas pocas con tus monedas, en «Cómo conseguir más».'],
        ['¿No te queda ninguna? ', b('«Otra pista»'), ' no cuesta nada: te la explica de otra manera.'],
        [`Con ${HELP_RULES.stars3} ayudas o menos, y sin Susurro, consigues las 3 estrellas.`]),
      h('div.ayuda-actions', conSesion ? enlace('Ir a Crucigramas', '/crucigramas', 'crucigrama', 'primary') : enlace('Crear jugador', '/registro', 'aventura', 'primary')),
    ],

    // en su archivo: solo se trae al abrirlo
    clasicos: () => {
      const box = h('div.ayuda-section');
      import('./ayuda/clasicos.js').then((m) => box.append(...m.classicsChapter({ p, b, titulo, pasos, puntos, tarjetas, tarjeta, aviso }, {
        link: conSesion ? enlace('Ir a Clásicos', '/clasicos', 'juegos', 'primary') : enlace('Crear jugador', '/registro', 'aventura', 'primary'),
        cards: on('cards'), chess: on('chess'), draw: on('draw'),
        tutorial: conSesion ? () => import('./clasicos-sala/tutorial.js').then((t) => t.openTutorial('all', { specials: true })) : null,
      }).filter(Boolean))).catch(() => box.append(p('No se ha podido cargar. Comprueba la conexión y vuelve a abrir este apartado.')));
      const draw = h('div.ayuda-section');
      if (on('draw')) import('./ayuda/dibuja.js').then((m) => draw.append(...m.drawChapter({ p, b, titulo, pasos, puntos, tarjetas, tarjeta, aviso }, {
        link: conSesion ? enlace('Ir a Dibuja y adivina', '/clasicos/dibuja/crear', 'juegos', 'primary') : null,
      }).filter(Boolean))).catch(() => {});
      // el ajedrez, debajo y solo si está encendido
      const chess = h('div.ayuda-section');
      if (on('chess')) import('./ayuda/ajedrez.js').then((m) => chess.append(...m.chessChapter({ p, b, titulo, pasos, puntos, tarjetas, tarjeta, aviso }, {
        link: conSesion ? enlace('Ir al ajedrez', '/ajedrez', 'juegos', 'primary') : null, learn: conSesion ? enlace('Aprender ajedrez', '/ajedrez/aprender', 'cerebro', 'secondary') : null,
      }).filter(Boolean))).catch(() => {});
      return [box, draw, chess];
    },

    premios: () => [
      tarjetas(
        tarjeta(coinEl({ size: null }), 'Monedas', 'Las ganas en cada partida, con las misiones y con el regalo diario' + (on('wheel') ? ', y en la ruleta' : '') + '. Tu profe también puede darte de premio. Son las mismas en todos los juegos. Con ellas compras en la Tienda: planetas, paquetes de tu profe, avatares, emotes, marcos, temas, comodines y cofres.'),
        tarjeta(gemEl({ size: null }), 'Gemas', 'Son más difíciles de conseguir: te dan alguna cada vez que subes de nivel, y también salen en logros y cofres. Sirven para planetas especiales y para el cofre de oro.'),
        RANGOS
          ? tarjeta('estrella', 'Niveles y rangos', `Cada partida${crucigramas ? ' y cada crucigrama' : ''} te da experiencia (XP) y con ella subes de nivel. Cada nivel trae su premio: un avatar, un marco, comodines, un cofre… ¡Están todos en el Camino de niveles! Y cada 10 niveles subes de rango y estrenas insignia: empiezas de ${RANGOS[0].name} y puedes llegar a ${RANGOS[RANGOS.length - 1].name}.`)
          : tarjeta('estrella', 'Experiencia y niveles', 'Cada partida te da experiencia (XP). Al subir de nivel recibes premios: monedas, gemas, cofres…'),
        tarjeta(chestEl('gold', { size: null }), 'Cofres', `Hay cofres de madera, de plata y de oro. Dentro puede haber monedas, comodines, gemas y cosas para tu colección. Y a veces sale además un emote que no tienes: en ${chance('wood')} de cada 100 cofres de madera, en ${chance('silver')} de plata y en ${chance('gold')} de oro.`),
        tarjeta(emoteQuieto('risa', { size: null }), 'Emotes', 'Son dibujos que se mueven, para mandarlos en las partidas con otras personas. Empiezas con unos cuantos y los demás se ganan jugando, en los cofres o en la Tienda. En «Mi colección», en «Mis emotes», ves cómo se gana cada uno y eliges los ocho de tu rueda.', conSesion ? enlace('Ver mis emotes', '/coleccion', emoteQuieto('risa', { size: null }), 'secondary', { tipo: 'emotes' }) : null),
        tarjeta('calendario', 'Un premio cada día que entras', `Son ${DAILY_LOGIN_REWARDS.length} regalos, cada vez mejores, y luego empiezan otra vez. ¿Un día no entras? No pasa nada: el que te toca te espera. Y al venir más días se abren un planeta y varios logros.`),
        tarjeta('misiones', 'Misiones y logros', 'Cada día tienes misiones nuevas («Acierta 20 preguntas», «Juega en 3 planetas»…). Y los logros premian tus grandes hazañas.')),
      aviso('escudo', b('Aquí no hay dinero de verdad.'), ' Todo se consigue jugando: no se puede comprar nada con dinero real y no hay anuncios.'),
    ],

    comodines: () => [
      p('Los comodines son ayudas para las preguntas difíciles. Los ves debajo de las respuestas durante la partida.'),
      tarjetas(...Object.values(POWERUPS).map((c) => tarjeta(POWERUP_ART[c.id] ?? 'regalo', c.name, c.desc))),
      puntos(
        [`Puedes usar como máximo `, b(`${POWERUP_LIMITS.perGame} por partida`), ` y ${POWERUP_LIMITS.perQuestion} por pregunta.`],
        ['Empiezas con algunos de regalo. Consigue más en la ', b('Tienda'), ', en los ', b('cofres'), ...(on('wheel') ? [' y en la ', b('ruleta diaria')] : []), '.'],
        ['El ', b('50/50'), ' solo vale cuando hay cuatro respuestas para elegir.'],
        ['En el Reto diario, en los deberes y en el Modo clase no hay comodines: ¡ahí todos juegan igual!'],
        ...(on('ladder') ? [[`En la ${SOLO_MODES.ladder.name} no se usan estos: tiene los suyos (Mitad, El público y Llamada a Lumi), que son gratis.`]] : [])),
    ],

    online: () => [
      p(`En ${GAME_NAME} puedes jugar con otras personas `, b('sin riesgos'), '. Así lo cuidamos:'),
      tarjetas(
        tarjeta('escudo', 'En las partidas no hay chat', `Nadie puede escribirte mientras juegas. Solo hay emotes (dibujos que se mueven) y frases ya preparadas, como «${QUICK_PHRASES[1]}» o «${QUICK_PHRASES[2]}».`),
        !control.clansOn() ? null : tarjeta('amigos', 'El clan de tu clase', 'Si tu profe lo enciende, tu clase tiene un clan con su chat. Solo entráis vosotros, y tu profe lee todo lo que se escribe. No pongas tu apellido, tu dirección, tu teléfono ni fotos de nadie. ¿Algo no te gusta? Pulsa «Esto no me ha gustado».'),
        tarjeta('perfil', 'Apodos, no nombres', 'Nadie sabe quién eres de verdad: los demás ven tu apodo, tu avatar y cómo vas en el juego (nivel, liga, logros…); los días que has venido y tus aciertos, solo tus amigos. Nunca tu nombre ni dónde vives. Los apodos feos no se pueden usar.'),
        tarjeta('sala', 'Salas con código', `A una sala privada solo entra quien tiene su código de ${ROOM.codeLength} letras. Quien crea la sala puede echar a quien se porte mal.`),
        tarjeta('online', 'Siempre personas', 'En la Batalla rápida juegas contra otros jugadores de verdad, de 2 a 4. Nunca hay robots.'),
        tarjeta('amigos', 'Amigos con permiso', 'Para ser amigos hay que pedirlo por apodo y que la otra persona acepte. Quien no es tu amigo no te puede mandar nada.'),
        tarjeta('adultos', 'Tu familia decide', 'En la Zona de adultos se puede dejar solo las salas con código o apagar el juego online del todo.')),
      titulo('Tres consejos de explorador'),
      puntos(
        [b('No uses tu nombre real'), ' como apodo.'],
        [b('No le digas tu contraseña a nadie'), ' (solo a tu familia).'],
        ['Si algo te hace sentir mal, ', b('cuéntaselo a una persona adulta'), '.']),
    ],

    faq: () => [
      pregunta('¿Qué pasa si fallo una pregunta?', p('¡Nada malo! Ves la respuesta correcta con una explicación, y la pregunta se guarda en ', b('Repaso'), ' para que la intentes otro día.')),
      pregunta('He olvidado mi contraseña. ¿Qué hago?', p('En la portada pulsa ', b('«Ya tengo cuenta»'), ' y luego ', b('«He olvidado mi contraseña»'), '. Necesitas tu apodo y el código de recuperación que guardaste al crear tu jugador.'),
        p('¿No encuentras el código? Díselo a tu ', b('profe'), ' o a tu familia: desde la Zona de adultos pueden mirar la que te dieron o ponerte una nueva. La que elegiste tú no la puede ver nadie.'),
        h('div.ayuda-actions', conSesion ? null : enlace('Recuperar mi cuenta', '/recuperar', 'sala'))),
      pregunta('¿Y si también he perdido el código?', p('Si tu jugador sigue abierto en algún ordenador o tableta, una persona adulta puede crear un código nuevo en ', b('Ajustes › Zona de adultos'), '. Si no, pide a una persona adulta que hable con quien se encarga de esta instalación del juego (en el cole, la persona responsable de informática): puede ayudaros a recuperarla. Mientras tanto, también puedes crear un jugador nuevo.')),
      !RANGOS ? null : pregunta('¿Qué es el Camino de niveles?', p('Es el viaje del nivel 1 al 100. En cada nivel te espera un premio distinto y allí puedes verlos todos, también los que aún no tienes. Se abre desde ', b('Inicio'), ', en «Siguiente premio», o tocando la insignia que hay junto a tu nombre.'),
        p('Cada 10 niveles subes de ', b('rango'), `: ${RANGOS.map((r) => r.name).join(', ')}. Tu insignia sale junto a tu nombre.`),
        p('Todas las partidas cuentan igual para subir: las que juegas por tu cuenta, las batallas y las de clase con tu profe. Si un premio es un avatar, un marco, un tema o un título, te lo pones tocando su nivel en el Camino.'),
        h('div.ayuda-actions', conSesion ? enlace('Ver mi Camino', '/niveles', 'bandera', 'secondary', { volver: '/ayuda' }) : null)),
      pregunta('¿Puede acompañarme alguien que no sea Lumi?', p('¡Sí! Hay seis guías más: una dragona, un búho, un pulpo… Uno está en la ', b('Tienda'), ' y los demás se consiguen jugando. Se juega igual con todos: cambian el dibujo y lo que te dicen.'),
        h('div.ayuda-actions', conSesion ? enlace('Ver los guías', '/guias', 'amigos', 'secondary') : null)),
      pregunta('¿Cómo consigo más planetas?', p('Empiezas con 4 planetas gratis. Los demás se consiguen en la ', b('Tienda'), ' con monedas o gemas, o se abren solos al subir de nivel, ganar estrellas en la Campaña, venir más días o conseguir logros.')),
      !otros.length ? null : pregunta('¿Cómo cambio de juego?', p('Pulsa ', b('«Cambiar de juego»'), ': en el ordenador está al final del menú; en el móvil y la tableta, arriba, en el botón de los cuatro cuadrados de colores. Se abre el mapa de juegos: arriba está «Seguir jugando», y con la estrella guardas tus favoritos. Lo que tengas a medias se queda guardado.')),
      !crucigramas ? null : pregunta('¿Por qué se me ha abierto otro mapa de crucigramas?', p(`Cada ${CROSSWORDS.donePerMap} crucigramas de los mapas que terminas se abre un mapa nuevo. Y dentro de un mapa, con ${CROSSWORDS.donePerZone} hechos de una zona ya puedes pasar a la siguiente. Se abren jugando: no se compran.`)),
      !crucigramas ? null : pregunta('¿Tengo que hacer los gigantes y el nivel experto?', p('No, son ', b('para quien quiere más'), '. Los mapas se abren igual sin ellos, y puedes dejar uno a medias y seguir otro día. En experto no hay ayudas, pero si fallas, las letras buenas se quedan en su sitio.')),
      !crucigramas ? null : pregunta('No me sale una palabra. ¿Qué hago?', p('Déjala para luego y prueba con otra: cada palabra acertada destapa una letra de la secreta. También puedes pulsar ', b('«Otra pista»'), ', que es gratis, o gastar una ayuda.')),
      pregunta('¿Qué son los paquetes «De tu profe»?', p('Son preguntas que ha escrito un profe del juego. Si hay alguno, sale en la ', b('Tienda'), ', en «De tu profe», y se compra con monedas (¡algunos son gratis!). Cuando es tuyo, lo eliges al jugar, junto a tus planetas.'),
        p('Si pone ', b('«Descansando»'), ', tu profe lo ha apagado un tiempo. Sigue siendo tuyo.')),
      pregunta('¿Por qué hay un planeta o un modo «descansando»?', p('Porque tu profe lo ha apagado por ahora para todo el mundo, por ejemplo para trabajar otros temas. ', b('No has perdido nada'), ': tus planetas, tus estrellas y tus preguntas de Repaso están guardados y volverán igual cuando lo encienda.')),
      pregunta('¿Qué copa es mejor?', p('Ninguna: el nombre se sortea y las tres valen lo mismo. Os juntamos por cómo han ido los duelos, para que estén igualados.')),
      pregunta('¿Qué es la Copa Galaxia?', p('Una final por equipos, después de la Gran Final, si tu profe la pone. Quien ha ganado cada copa lleva un equipo, y el resto de la clase se reparte. En cada pregunta hay dos luces: una si acierta quien lleva el equipo y otra si acierta al menos la mitad del equipo. La última vale doble. El juego hace los equipos para que estén igualados.')),
      !on('quick') ? null : pregunta('¿Por qué tarda en empezar la Batalla rápida?', p('Solo se juega contra personas, así que hay que esperar a que alguien más busque batalla. Cuando ya sois dos, se esperan unos segundos por si llega alguien más y ¡empieza! ', ...(on('private') ? ['Mientras esperas, puedes crear una ', b('sala privada'), ' e invitar a un amigo.'] : []))),
      pregunta('¿Por qué hoy ya no gano más monedas?', p(`Hay un tope de monedas al día por jugar partidas (${ECONOMY.dailyGameCoinCap.toLocaleString('es-ES')}). Mañana vuelves a ganar. Las misiones y los regalos siguen dando premios.`)),
      pregunta('¿Por qué me dice que descanse?', p('Después de un buen rato jugando, Lumi te recuerda que descanses: estirar las piernas y beber agua también es de exploradores. Las personas adultas pueden cambiar ese aviso en la Zona de adultos.')),
      pregunta('¿Puedo jugar con el teclado?', p('Sí. Las respuestas se eligen con ', b('1, 2, 3 y 4'), ' (o ', b('V'), ' y ', b('F'), ' en verdadero o falso), ', b('Enter'), ' sirve para continuar y ', b('Escape'), ' para pausar o volver.'),
        p('Para unir parejas, pulsa el número de la tarjeta de la izquierda y la letra de su pareja. Para ordenar, pulsa las letras en su orden. Y para escribir, ¡escribe! Con ', b('Enter'), ' lo compruebas.')),
      pregunta('¿Qué pasa si se acaba el tiempo al unir u ordenar?', p('Cuenta lo que hayas hecho hasta ese momento, así que no dejes de intentarlo. En ', b('Contrarreloj'), ' no salen preguntas de unir, ordenar, escribir, tocar el mapa, poner el reloj ni pagar.')),
      pregunta('¿Y si una pregunta está mal?', control.reportsOn()
        ? p('Al ver la solución, toca ', b('«Avisar»'), ' y se lo decimos a tu profe. No pierdes ni ganas nada.')
        : p('Díselo a tu profe: puede arreglarla.')),
      pregunta('¿Cómo se contesta en un mapa?', p('Toca el sitio que creas y se levantará. Puedes cambiar las veces que quieras: solo cuenta cuando pulsas ', b('«Comprobar»'), '.'),
        p('Si el sitio es muy pequeño, el mapa ', b('se acerca solo'), ' para que apuntes mejor. También puedes acercarlo con dos dedos o con la lupa, y volver con ', b('«Ver todo»'), '. Con el teclado, muévete con las flechas y pulsa ', b('Enter'), '.')),
      pregunta('¿Cómo se pone el reloj?', p('Arrastra las agujas por el círculo que llevan. La ', b('corta'), ' es la de las horas y la ', b('larga'), ', la de los minutos: al mover la larga, la corta también avanza, como en un reloj de verdad. Si te cuesta arrastrar, elige una aguja y toca el sitio, o usa los botones ', b('−'), ' y ', b('+'), '.'),
        p('En los relojes digitales se usan las flechas de arriba y abajo. Con el teclado, muévete con las flechas y pulsa ', b('Enter'), ' para comprobar.')),
      pregunta('¿Cómo se paga con monedas?', p('Toca las monedas y los billetes del monedero y saltan a la bandeja. Si te equivocas, toca uno de la bandeja y vuelve. También puedes arrastrarlos. ', b('Vale cualquier forma'), ' de pagar que cumpla lo que pide la pregunta.'),
        p('En las preguntas difíciles no se ve cuánto llevas: ¡hay que contarlo!')),
      pregunta('¿Y si una pregunta lleva dibujos?', p('A veces hay que mirar un dibujo para contestar, y otras veces las respuestas son cuatro dibujos: toca el que creas correcto. Al contestar verás el nombre de cada uno. Cada dibujo tiene también su color, su forma y su número, como las demás respuestas.'),
        p('¿No se ve el dibujo de la pregunta? En su sitio sale escrito lo que se vería, y puedes contestar igual.')),
      pregunta('¿Y si una pregunta lleva sonido?', p('Suena sola: escucha con atención, que ', b('el tiempo no empieza hasta que acaba'), '. Puedes oírla más veces con el botón ', b('«Escuchar otra vez»'), ' o con la tecla ', b('O'), '. Al contestar verás escrito lo que se oía.'),
        p('¿No puedes oír ahora? En tus partidas, pulsa ', b('«Ahora no puedo oír»'), ' y te cambiamos la pregunta. Y si no quieres que salgan, apágalas en ', b('Ajustes › Sonido › Preguntas con sonido'), '.')),
      !birds && !royale ? null : pregunta(`¿Cómo agrando ${[birds && BIRDS_NAME, royale && ROYALE_NAME].filter(Boolean).join(' u ')} en el móvil?`, p('Pulsa ', b('«Pantalla completa»'), '. Para volver, pulsa ', b('«Hacer pequeño»'), '.'),
        !birds ? null : p(`En ${BIRDS_NAME} el botón está al lado del juego: pon el móvil tumbado.`), !royale ? null : p(`En ${ROYALE_NAME} está arriba, en su inicio: es el dibujo de las cuatro esquinas. Se juega mejor con el móvil de pie.`),
        p('En un iPhone las barras del navegador no se quitan. Para jugar sin ellas, pulsa ', b('Compartir'), ', elige ', b('«Añadir a pantalla de inicio»'), ` y abre ${GAME_NAME} desde ahí. La primera vez quizá tengas que volver a entrar con tu usuario y tu contraseña.`)),
      !royale || !ABIERTO ? null : pregunta(`¿Cómo juego a ${ROYALE_NAME} con mi clase?`, p('En su inicio, pulsa ', b('«Online»'), ' y luego ', b('«Buscar rival»'), ', o ', b('«Retar»'), ' al lado de un compañero. Solo juegas con gente de tu clase, y tenéis que estar los dos a la vez. En ', b('«Clan»'), ' podéis hacer equipos, donaros cartas y jugar guerras.'),
        p('¿Se corta el wifi? Vuelve enseguida y sigues donde estabas. Si pone que la sala está cerrada, la ha cerrado tu profe.')),
      pregunta('No se oye nada', p('Mira en ', b('Ajustes › Sonido'), ' que los efectos y la música no estén en silencio, y sube el volumen de tu ordenador o tableta. El sonido empieza cuando tocas la pantalla por primera vez.'),
        h('div.ayuda-actions', enlace('Abrir Ajustes', '/ajustes', 'ajustes'))),
      pregunta('¿Cómo juego una partida con toda la clase?', p(`Tu profe te dará un código de sala de ${ROOM.codeLength} letras. En la portada pulsa `, b('«Tengo un código de sala»'), ', escríbelo ¡y a jugar! No hace falta tener cuenta.'),
        h('div.ayuda-actions', enlace('Tengo un código de sala', '/unirse', 'sala'))),
      pregunta('¿Y si pone «Estamos actualizando el juego»?', p('Es que estamos poniendo una mejora. ', b('No cierres la página'), ': en un momento vuelve sola y sigues donde estabas, con tus puntos y lo que tuvieras a medias. En una clase, tu profe dirá cuándo se sigue. Después, al abrir otra pantalla, puede que salga «Hay una versión nueva del juego»: pulsa ', b('«Recargar»'), ' y sigues con el juego nuevo, sin perder nada.')),
      pregunta('¿Cómo entro en la clase de mi profe?', p('Tu profe te dará un enlace o un ', b(`código de ${GROUPS.codeLength} letras y números`), '. Entra con tu jugador, abre ', b('«Mis clases»'), ' y escribe el código. Solo hace falta una vez.'),
        p(`¿Tu código tiene ${ROOM.codeLength}? Entonces es de una `, b('sala'), ' para jugar ahora mismo.'),
        h('div.ayuda-actions', conSesion ? enlace('Mis clases', '/mis-clases', 'clase') : null)),
      pregunta('¿Dónde están mis deberes?', p('En ', b('«Mis clases»'), ' y también en la pantalla de Inicio, si te queda alguno por hacer. No hace falta que tengas esos planetas.'),
        p('Son un camino de paradas: hazlas en el orden que quieras. Al terminarlas todas se abre un ', b('cofre'), `. Si ese día ya te has llevado uno, ganas ${GROUPS.homeworkCoins} monedas (premio en hasta ${GROUPS.homeworkBonusPerDay} deberes al día), además de las de tus aciertos.`)),
      control.globeOn() ? pregunta('¿Qué es el globo de la clase?', p('Un globo que se hincha entre todos con los deberes. Cambia cada noche y, cuando vuela, hay monedas para cada persona de la clase, haya hecho lo que haya hecho.')) : null,
      pregunta('¿Y si no termino los deberes?', p('No pasa nada: cada respuesta se guarda. Cuando vuelvas, solo te saldrán las preguntas que faltan. Si se ha pasado la fecha, casi siempre puedes hacerlos igual: tu profe verá que llegaron más tarde.'),
        p('Si tu profe deja repetirlos, puedes hacerlos otra vez para practicar. Al repetir ya no se ganan monedas. Y las que se te resistan se pueden ', b('repasar'), ' al acabar, si quieres.')),
      pregunta('¿Qué ve mi profe de mí?', p('Desde el día que entras en su clase, tu profe ve qué temas se te dan mejor o peor, las preguntas que más te cuestan, tus deberes y el último día que jugaste. Así sabe en qué ayudarte.'),
        p(b('No ve'), ' tus amigos ni la contraseña que hayas elegido tú (si te la dio tu profe, esa sí la puede ver: cámbiala en ', b('Ajustes'), ' si quieres una solo tuya). Tus compañeros nunca ven tus notas ni tu nombre en clase; en el clan, si lo hay, ven tu apodo, tu avatar y lo que escribes. Puedes salir de la clase cuando quieras y entonces tu profe ', b('deja de ver cómo vas'), '.')),
      pregunta('¿Cuesta dinero?', p(`No. En ${GAME_NAME} no se puede pagar con dinero real y no hay anuncios. Todo se consigue jugando.`)),
    ],

    familias: () => [
      p(b(`${GAME_NAME} es una web de juegos educativos para primaria`), ' (6-12 años), con una sola cuenta para todos. Sin correo electrónico, sin pedir el nombre real, sin publicidad y sin compras con dinero real.'),
      p('El juego de preguntas es ', b(TRIVIA_NAME), ': planetas temáticos (matemáticas, lengua, ciencias, inglés, geografía…) con tres niveles de dificultad ligados al curso y un cuarto, «Experto», para quien quiera retarse más allá de primaria.', otros.length ? [' Además, ', lista(otros), '.'] : null),
      h('div.ayuda-adult',
        h('article.ayuda-adult__card', h('h3', icon('adultos', { size: 30 }), 'Control parental'),
          p('Está en ', b('Ajustes › Zona de adultos'), ' y se entra con la ', b('contraseña de adultos'), ' del juego. Es ', b('la misma para todas las cuentas'), ' de esta instalación: la pone quien gestiona el servidor y se cambia desde la propia zona (', b('Cuenta › Cambiar la contraseña de adultos'), '). Desde la zona se puede:'),
          puntos(
            ['Elegir el juego online: todo permitido, ', b('solo salas con código'), ' o desactivado.'],
            ['Activar la ', b('cuenta de profe'), ' (Juego online › Cuenta de profe), que es la que puede crear clases, mandar deberes y usar el Modo clase.'],
            ['Poner un ', b('aviso de descanso'), ' (cada 15 a 120 minutos) o quitarlo.'],
            ['Ver las ', b('estadísticas de aprendizaje'), ': aciertos por planeta y dificultad, evolución de los últimos días.'],
            ['Crear un código de recuperación nuevo o cambiar la contraseña del jugador.'],
            [b('Descargar todos los datos'), ' de la cuenta o ', b('borrarla'), ' para siempre.'],
            ['En ', b('Cuentas'), ', ver todas las cuentas de alumno del juego con su ', b('usuario'), ' y la ', b('contraseña que les hayas puesto'), ' (la que eligen ellos no se puede ver, pero puedes ponerles una nueva), imprimir ', b('tarjetas de acceso'), ' para recortar, ', b('crear las cuentas de toda una clase'), ' pegando la lista de nombres (con una cuenta de profe) y ', b('borrar varias a la vez'), ' (por ejemplo, al acabar el curso).'],
            ['Con una cuenta de profe, descargar en tu ordenador una ', b('copia de seguridad'), ' de todo el juego. Hazlo de vez en cuando y guárdala en un sitio privado: lleva los datos de todos los alumnos. Para recuperarla, quien gestiona el servidor tiene los pasos en la guía de instalación (docs/DEPLOY.md, apartado 9.1).']),
          aviso('candado', b('¿Se ha olvidado la contraseña de adultos? '), 'Quien gestiona el servidor puede volver a poner la inicial de la configuración (ADULT_PASSWORD) con una herramienta de rescate; la guía de instalación (docs/DEPLOY.md) explica cómo. El código de recuperación del jugador no sirve para esto: el niño o la niña también lo vio al registrarse.'),
          aviso('reloj', b('¿La zona dice que la entrada está en pausa? '), 'Alguien ha escrito muchas contraseñas equivocadas. Con una ', b('cuenta de profe'), ' se puede entrar sin esperar: a ella solo la paran sus propios fallos (5 seguidos, 15 minutos de espera; más si se repite). Con las demás cuentas hay que esperar a que acabe la cuenta atrás.'),
          aviso('ajustes', b('¿La zona dice «Falta configurar la contraseña de adultos»? '), 'Quien gestiona el servidor tiene que añadir la variable ADULT_PASSWORD (de 8 a 64 caracteres) en su configuración; en Render, en Environment › Add Environment Variable.'),
          h('div.ayuda-actions', conSesion ? enlace('Zona de adultos', '/adultos', 'adultos') : null, enlace('Privacidad', '/privacidad', 'escudo'))),
        h('article.ayuda-adult__card', h('h3', icon('mochila', { size: 30 }), 'Mis clases y deberes'),
          p('Para seguir a un grupo durante todo el curso. Hace falta una ', b('cuenta de profe'), ' (en «Modo clase» se explica cómo activarla):'),
          puntos(
            [`El profe crea la clase en `, b('Mis clases'), ` y reparte su código de ${GROUPS.codeLength} letras y números, un enlace o un QR. Caben hasta ${GROUPS.maxMembers} alumnos, `, b('cada uno con su cuenta'), '. Puede cambiar el código o cerrar la entrada.'],
            !otros.length ? null : [b('Destacar un juego'), ': en Mis clases, para que la clase lo vea en su mapa de juegos como «Hoy jugamos a». Vale solo ese día, hasta mañana o una semana, y se quita cuando quieras.'],
            [b('Deberes'), ': en ', b('Mandar deberes'), ' se elige qué (preguntas de un tema, cuentas o un crucigrama, hasta cinco paradas), a quién y para cuándo. Se ven algunas preguntas antes de mandar y hay un rato para deshacer. También se pueden repetir o guardar para otro día', control.plansOn() ? [' y, en «Más opciones», ', b('dejar puestos para cada semana'), ' o para un día: salen solos y se saltan las vacaciones'] : null, '. Se hacen sin reloj ni comodines, y se pueden dejar a medias.'],
            crucigramas ? [b('Crucigramas con tus palabras'), ': en «Crucigrama», elige ', b('Tus palabras'), ' y escribe de 4 a 12 con su pista, o pega una lista («meseta: llanura elevada»). El juego lo monta y, si se puede, esconde una palabra secreta. Se guarda en «Tus crucigramas» para otro día. En Mis clases, ', b('Un crucigrama en la pizarra'), ' lo abre para hacerlo juntos: ahí no se guarda nada.'] : null,
            [b('Resultados'), ': primero, qué le cuesta a la clase, sin nombres, para poder abrirlo delante de todos; dentro, cómo le ha ido a cada cual. ', b('Cuenta lo de la primera vez.'), ' Desde ahí se manda un refuerzo, se repasa en la pizarra o se dan más días. Se descargan en CSV, y de cada alumno se puede imprimir un informe para la familia.'],
            // «A medida» solo se cuenta a quien tiene cuenta docente: esta pantalla también la abren los alumnos.
            ctx.session.me?.isTeacher ? [b('A medida'), ' (solo lo lees tú, con tu cuenta): el juego da a cada persona preguntas más fáciles o más difíciles según lo que ha ido contestando. En «Quién lleva qué» lo ves y lo cambias. A los alumnos no se les dice, y monedas, puntos y pantallas son iguales. Si te preguntan: «El juego mezcla las preguntas y a cada cual le tocan las suyas».'] : null,
            ctx.session.me?.isTeacher ? [b('Hasta dónde llega que no se note'), ': quien mire la pantalla de al lado verá otra pregunta, y unos deberes que solo tiene una persona se notan si preguntan. Mejor a medida para toda la clase que unos aparte.'] : null,
            [b('Seguimiento'), ': aciertos por tema, dificultad y semana, y las preguntas que más falla cada alumno. Cuenta todo lo que juega en ', TRIVIA_NAME, ' ', b('desde el día en que entra en la clase'), ', nunca lo de antes. Los crucigramas no salen aquí.'],
            [b('«Nombre en clase»'), ': el profe puede apuntar uno para reconocer a cada alumno. Solo lo ve él. Mejor el nombre de pila o el número de lista, ', b('sin apellidos'), '.'],
            crucigramas ? [b('Ayudas de crucigramas'), `: también puede dar de ${CONTROL.helpMin} a ${CONTROL.helpMax} ayudas para los crucigramas, con un tope de ${CONTROL.helpPerStudentPerDay} al día por alumno.`] : null,
            [b('Monedas de premio'), `: el profe puede dar de ${CONTROL.giftMin} a ${CONTROL.giftMax} monedas a uno, a varios o a toda la clase, con su motivo. Cada alumno puede recibir hasta ${CONTROL.giftPerStudentPerDay.toLocaleString('es-ES', { useGrouping: 'always' })} al día.`]),
          aviso('ojo', b('Para las familias: '), 'antes de entrar en una clase, el juego explica qué verá el profe. El profe no ve la lista de amigos ni la contraseña que haya elegido el alumno (la que le ponga él, sí), y ningún alumno ve los resultados de otro. Si el profe enciende el clan, los compañeros ven su apodo, su avatar y lo que escribe, y el profe lee todo el chat. Se puede salir cuando se quiera desde ', b('Mis clases'), ', y el profe deja de ver sus datos.'),
          h('div.ayuda-actions', conSesion ? enlace('Mis clases', '/mis-clases', 'clase') : null, enlace('Privacidad', '/privacidad', 'escudo'))),
        !control.clansOn() ? null : h('article.ayuda-adult__card', h('h3', icon('escudo', { size: 30 }), 'El clan de la clase'),
          p('Toda la clase sube de nivel junta, jugando a cualquier juego, y puede tener un chat. Viene apagado: lo crea el profe en ', b('Mis clases › Clan'), '.'),
          puntos(
            [b('El horario'), ': por las tardes, todos los días, siempre, las horas que elija el profe o solo cuando él lo abra. ', b('«Abrir ahora»'), ' y ', b('«Cerrar»'), ' valen a cualquier hora.'],
            [b('Cómo escriben'), ': con frases preparadas y emotes. Si lo enciende, también con sus palabras; se puede quitar a una sola persona.'],
            [b('Lo lee todo'), ', y la clase lo sabe: también lo que el filtro ha parado, lo marcado y lo borrado. Lo que haya que mirar sale arriba, primero si alguien pide ayuda.'],
            [b('Silenciar'), ' a alguien una hora, hasta mañana o hasta que lo cambie. Lee y juega igual, y la clase no se entera.'],
            ['Entra quien tiene ', b('el visto bueno del profe'), '. El chat se borra solo a los 30 días, o a los 60 si se ha marcado o parado.']),
          aviso('ojo', b('El filtro no lo para todo: '), 'una frase como «contigo no jugamos» sí le llega a la clase. Por eso conviene que el profe lo lea de vez en cuando.')),
        h('article.ayuda-adult__card', h('h3', icon('ajustes', { size: 30 }), 'Panel del profe'),
          p('Para decidir qué se usa en el juego en cada momento. Se abre desde Inicio o desde Mis clases con una ', b('cuenta de profe'), ':'),
          puntos(
            [b('Planetas'), ': se apagan los que no interesen y se vuelven a encender cuando se quiera. Siempre queda encendido al menos uno de los gratuitos.'],
            [b('Modos de juego'), ': Contrarreloj, Supervivencia, Escalera estelar, Campaña, Reto diario, Repaso, Batalla rápida, Salas privadas y la ruleta. La Partida rápida, los deberes y el Modo clase están siempre.'],
            [b('Crucigramas'), ': se puede apagar el juego entero, y entonces deja de salir al elegir juego, o solo sus partidas online.'],
            [b('Clanes de clase'), ': para apagarlos todos de una vez. Cada clase tiene además el suyo apagado hasta que su profe lo crea. No son los clanes de ', ROYALE_NAME, ', que solo existen en ese juego.'],
            crucigramas ? [b('Mensajes escritos por los alumnos'), ': viene apagado. Al encenderlo, los amigos de una misma clase pueden mandarse mensajes cortos con sus palabras, y sus profes pueden leerlos. Cada alumno necesita antes ', b('el visto bueno de su profe'), ': se da en Mis clases, uno a uno o a todos, y quien entra después también lo espera. Todo lo demás de la clase funciona sin él.'] : null,
            [b('Dificultades'), ': se pueden quitar Media, Difícil y Experto. Fácil está siempre.'],
            [b('Preguntas con sonido'), ': algunas preguntas llevan una voz, un animal o un instrumento. Si en el aula no hay altavoces ni auriculares, se apagan aquí y no sale ninguna, tampoco en la clase, los deberes nuevos ni los paquetes.'],
            control.plansOn() ? [b('Deberes que salen solos'), ': los que se programan al mandarlos. Si se apaga, se paran sin perderse; al volver a encenderlo sale el siguiente que toque, nunca los atrasados.'] : null,
            control.globeOn() ? [b('El globo de la clase'), ': se hincha con lo que hace toda la clase y da monedas a cada persona al volar. Nunca dice quién falta.'] : null,
            [b('Paquetes en la tienda'), ': los que han puesto a la venta los profes, para apagarlos o encenderlos.']),
          aviso('info', b('Vale para todo el juego: '), 'afecta a todos los alumnos y también a los profes, y lo comparten todas las cuentas de profe. ', b('Apagar no borra nada'), ': cada alumno conserva sus planetas, sus estrellas y su progreso. Las partidas y los deberes ya empezados se pueden terminar.'),
          h('div.ayuda-actions', ctx.session.me?.isTeacher ? enlace('Panel del profe', '/panel', 'ajustes') : null)),
        !crucigramas ? null : h('article.ayuda-adult__card', h('h3', icon('crucigrama', { size: 30 }), 'Crucigramas'),
          p('Un segundo juego, con la misma cuenta, para trabajar ', b('vocabulario y ortografía'), '. Se elige al entrar.'),
          puntos(
            ['Cada palabra tiene ', b('dos pistas'), ': una fácil y otra de reto. Sale la del curso del alumno y se puede cambiar en ', b('Ajustes › Juego'), '.'],
            [`Las palabras no son preguntas de ${TRIVIA_NAME} y no necesitan tener ningún planeta.`],
            [b('Mensajes secretos'), ': un amigo puede mandar a otro un mensaje preparado, escondido en un crucigrama. Con sus propias palabras (24 letras como mucho) solo pueden escribirse ', b('amigos de la misma clase, con el visto bueno del profe a los dos y si lo enciende'), ' en el Panel del profe; viene apagado. Los preparados de cariño, solo entre compañeros de clase. El filtro frena lo más directo, pero no todo: el profe puede leerlos en Mis clases. Si alguien pulsa «Esto no me ha gustado», no le llega nada más de esa persona, ni aquí ni en el clan de la clase, hasta que el profe lo revise, y quien lo mandó no lo sabe. A quien se le paran cinco mensajes en una hora descansa 15 minutos de escribir, en los dos sitios.'],
            ['Los crucigramas ya hechos que se envían los amigos no llevan texto: solo el crucigrama, cómo le ha salido a cada uno y un gesto ya preparado. Quien tiene el juego online desactivado no envía ni recibe.'],
            ['Los deberes se ven en cuanto se entra, también antes de elegir juego.']),
          h('div.ayuda-actions', conSesion ? enlace('Ver los crucigramas', '/crucigramas', 'crucigrama') : null)),
        !clasicos ? null : h('article.ayuda-adult__card', h('h3', icon('juegos', { size: 30 }), 'Clásicos'),
          p('Juegos de mesa para jugar con amigos, con la misma cuenta', ...[on('draw') ? [b('Dibuja y adivina')] : null, on('cards') ? [b('La Última Carta'), ', de cartas'] : null, on('chess') ? ['el ', b('Ajedrez')] : null].filter(Boolean).flatMap((one, i, all) => [i === 0 ? ': ' : i === all.length - 1 ? ', y ' : ', ', ...one]), '. Se elige al entrar.'),
          puntos(
            !on('draw') ? null : [b('Dibuja y adivina'), ': solo se juega con gente de la misma clase. En ', b('Mis clases'), ', el profe reparte la clase en mesas y las ve todas; puede anular un dibujo, pausar, o decidir que solo se juegue cuando él abra las mesas. Los dibujos no se guardan: solo se queda, para que lo mire el profe, el que alguien avisa.'],
            !on('cards') ? null : [b('Con cálculo'), ': cada número trae una operación y hay que resolverla para echar la carta. A cada alumno le salen las de su curso, y el juego las adapta según acierta o falla. Los demás no ven su nivel.'],
            !on('chess') ? null : [b('Ajedrez'), ': el de siempre, de dos en dos, con reloj o sin él. Para quien no sabe hay 12 lecciones de un minuto y 60 retos, que se hacen sin nadie más y sin permiso de juego online. Una partida se puede guardar y seguir otro día.'],
            !on('chess') ? null : [b('Torneo de ajedrez'), ': un profe lo monta para su clase desde el menú del Ajedrez, y lleva la cuenta en ', b('Mis clases › Torneos'), '. Unas rondas en las que juega toda la clase, cada cual con quien va parecido; después, semifinales con las cuatro personas que más puntos tengan (con 8 o más) y la Gran Final. ', b('Nadie queda eliminado'), ' y hay una sola Copa. Se puede jugar un poco cada día de clase: quien falta un día sigue al otro. Con amigos también se puede, con un código, si los torneos están encendidos.'],
            ['En la mesa no hay chat: solo emotes y frases ya preparadas, y a cualquiera se le puede silenciar en la mesa.'],
            ['Se juega siempre con personas, nunca con jugadores de mentira. Vale el mismo permiso de juego online que en lo demás.']),
          h('div.ayuda-actions', conSesion ? enlace('Ver los clásicos', '/clasicos', 'juegos') : null)),
        h('article.ayuda-adult__card', h('h3', icon('clase', { size: 30 }), 'Modo clase'),
          p('Pensado para el aula con pizarra digital o proyector. ', b('Solo lo usan los profes'), ':'),
          puntos(
            [b('Primero, una cuenta de profe'), ': al crear la cuenta, elige ', b('«Profe»'), ' y escribe la contraseña de adultos del juego. Una cuenta que ya existe se convierte en ', b('Zona de adultos › Juego online › Cuenta de profe'), '. Sin ella, el Modo clase solo muestra cómo activarlo.'],
            ['Una cuenta de profe tiene ', b('todo el juego abierto'), ' para enseñarlo: planetas, niveles, mapas, crucigramas, guías, avatares y marcos. No gasta monedas, no cuenta como conseguido y a los alumnos no les abre nada.'],
            ['El profe crea la clase en ', b('Online › Modo clase'), ' y ', b('no juega'), ': su pantalla muestra la pregunta en grande, cuántos han respondido, el gráfico de respuestas y la clasificación.'],
            ['Puede elegir ', b('todos los planetas del juego'), ' y los paquetes de los profes. Los alumnos los juegan en la clase, pero ', b('no los ganan'), ' para su cuenta.'],
            [`Hasta ${ONLINE_MODES.class.maxPlayers} alumnos se unen desde «Tengo un código de sala» con el código de ${ROOM.codeLength} letras, `, b('con su cuenta o como invitados'), ' con un nombre (sin registro). Los alumnos no necesitan cuenta de profe.'],
            ['Ritmo automático o manual, con opción de jugar por equipos.'],
            ['Los alumnos con cuenta ganan ', b('la misma experiencia que en cualquier partida'), ' (así suben de nivel y de rango también en clase) y unas pocas monedas. Junto a su avatar sale su insignia de rango; si prefieres que no se vea en la pizarra, quítala en ', b('«Qué se proyecta»'), ' (el botón del ojo).'],
            ['Al terminar hay un ', b('informe por alumno y por pregunta'), ', descargable en CSV.'],
            [b('Si el juego se actualiza a media clase'), ', no se pierde: todos se quedan en su pantalla y vuelven solos, sin recargar. La partida os espera en pausa y la pizarra dice cuántos alumnos han vuelto; sigue cuando el profe pulsa ', b('«Seguir»'), '.']),
          h('div.ayuda-actions', conSesion ? enlace('Crear una clase', '/clase', 'clase') : null, conSesion ? enlace('Zona de adultos', '/adultos', 'adultos') : null)),
        h('article.ayuda-adult__card', h('h3', icon('editar', { size: 30 }), 'Paquetes de los profes'),
          p(b('Solo los profes'), ' pueden crear paquetes con sus propias preguntas, para repasar justo lo que toca:'),
          puntos(
            ['Hasta ', b('20 paquetes'), ' con hasta ', b('200 preguntas'), ' cada uno: de cuatro respuestas, verdadero o falso, unir, ordenar, escribir, tocar un mapa, poner el reloj o pagar con monedas.'],
            ['Editor dentro del juego, con importación y exportación en ', b('JSON y CSV'), '.'],
            ['Las preguntas y las respuestas pueden llevar ', b('imagen'), ': un dibujo del juego (con buscador) o una foto tuya, que se elige, se arrastra, se pega o se hace con el móvil. ', b('No subas fotos en las que se reconozca a alumnos.')],
            ['También pueden llevar ', b('sonido'), ': tu voz grabada en el momento, un archivo tuyo o un sonido del juego, de hasta 12 segundos. ', b('No grabes la voz de tus alumnos.')],
            ['Al descargar un paquete, los dibujos y los sonidos del juego van en el JSON, pero tus fotos y tus grabaciones no. En el CSV solo va el texto.'],
            [`Con ${CONTROL.storeMinQuestions} preguntas o más, el profe puede `, b('ponerlo en la tienda'), ' con un precio en monedas del juego, o gratis. Lo ven todos los alumnos y, si lo compran, lo juegan en Partida rápida, Contrarreloj, Supervivencia y salas.'],
            ['Se puede quitar de la tienda cuando se quiera: quien lo tenga lo verá «Descansando». Si se borra, los alumnos recuperan las monedas que pagaron.'],
            ['Los que no están en la tienda se usan igual en el Modo clase y en los deberes.'],
            ['Quien creó paquetes con una cuenta de alumno antes de este cambio los conserva: puede verlos, descargarlos y borrarlos.']),
          h('div.ayuda-actions', ctx.session.me?.isTeacher ? enlace('Mis paquetes', '/paquetes', 'editar') : null)),
        h('article.ayuda-adult__card', h('h3', icon('descargar', { size: 30 }), 'Instalar como aplicación'),
          p(`${GAME_NAME} funciona en el navegador sin instalar nada, pero también se puede añadir como aplicación (a pantalla completa y con su icono):`),
          puntos(
            [b('Ordenador (Chrome o Edge):'), ` icono «Instalar» en la barra de direcciones, o menú ⋮ › «Instalar ${GAME_NAME}».`],
            [b('iPad y iPhone (Safari):'), ' botón Compartir › «Añadir a pantalla de inicio».'],
            [b('Android (Chrome):'), ' menú ⋮ › «Instalar aplicación» o «Añadir a pantalla de inicio».']),
          p('Para jugar sigue haciendo falta conexión: las partidas y el progreso se guardan en el servidor.')),
        h('article.ayuda-adult__card', h('h3', icon('ojo', { size: 30 }), 'Accesibilidad'),
          puntos(
            ['Lectura en voz alta de preguntas y respuestas.'],
            ['Las preguntas con sonido se pueden ', b('quitar'), ' en Ajustes, y al contestar siempre se lee lo que se oía.'],
            ['Los dibujos de las preguntas se pueden ', b('ampliar'), ' y llevan una descripción para los lectores de pantalla.'],
            ['Letra para dislexia, alto contraste, texto grande y reducción de movimiento.'],
            ['Todo el juego se puede manejar con teclado, y las respuestas se distinguen por ', b('color y forma'), '.']),
          h('div.ayuda-actions', enlace('Abrir Ajustes', '/ajustes', 'ajustes'))),
        h('article.ayuda-adult__card', h('h3', icon('estrella', { size: 30 }), 'De dónde salen los dibujos y los sonidos'),
          p('Las imágenes y los sonidos de las preguntas del juego se han hecho con colecciones libres. ¡Gracias a quienes las comparten!'),
          puntos(
            [b('Dibujos a color: '), 'Fluent Emoji, de Microsoft (licencia MIT).'],
            [b('Fotos de animales: '), 'de iNaturalist, recortadas y reducidas. Al contestar se ve de quién es cada una, y abajo están todas.'],
            [b('Banderas: '), 'Wikimedia Commons, reunidas por John Morris en «hata» (licencia MIT). Castilla y León: Rastrojo (CC BY 3.0). La Rioja: jynus (CC BY 2.5).'],
            [b('Mapas del mundo: '), 'Natural Earth, en el «world-atlas» de Mike Bostock.'],
            [b('Mapas de España: '), '© Instituto Geográfico Nacional (CC BY 4.0), en el «es-atlas» de Martín González. Límites simplificados.'],
            [b('Siluetas: '), 'game-icons.net, de Lorc, Delapouite y colaboradores (CC BY 3.0), con otros colores y tamaños.'],
            ['Los relojes, las figuras, los planos inventados y los demás esquemas son del propio juego.'],
            [b('Voces: '), 'hechas por ordenador con Kokoro, de hexgrad (licencia Apache 2.0). La francesa aprendió de la base de datos SIWIS, de Honnet, Lazaridis, Garner y Yamagishi (CC BY 4.0).'],
            [b('Instrumentos: '), 'FluidR3 GM, de Frank Wen (CC BY 3.0), y Versilian Community Sample Library, de Versilian Studios (dominio público). Las melodías son de dominio público.'],
            [b('Grabaciones: '), '«Oculus Audio Pack 01», de Oculus VR, LLC (CC BY 4.0), y el búho de Mike Koenig (CC BY 3.0), recortadas e igualadas de volumen. Las demás las han cedido sus autores al dominio público (CC0).']),
          Fotos())),
    ],
  };

  /* ================================================================ */
  /* Navegación por secciones                                          */
  /* ================================================================ */
  const inicial = SECCIONES.some((s) => s.id === ctx.query.seccion) ? ctx.query.seccion : 'como';
  let actual = null;
  const cache = new Map();
  const tabs = SECCIONES.map((s) => h('button.ayuda-tab', {
    type: 'button', role: 'tab', id: `ayuda-tab-${s.id}`, aria: { selected: 'false', controls: 'ayuda-panel' }, tabindex: '-1',
    'on:click': () => elegir(s.id, { sonido: true }),
  }, h('span.ayuda-tab__icon', icon(s.icon, { size: null })), h('span', s.label)));
  const nav = h('div.ayuda-nav', { role: 'tablist', aria: { label: 'Secciones de la ayuda', orientation: 'vertical' } }, tabs);
  const tituloEl = h('h2.ayuda-title', { tabindex: '-1' });
  const cuerpo = h('div.ayuda-body');
  const panel = Panel({ variant: 'glass', pad: 'lg', class: 'ayuda-panel', tag: 'div' }, h('div.ayuda-head', h('span.ayuda-head__icon'), tituloEl), cuerpo);
  panel.id = 'ayuda-panel'; panel.setAttribute('role', 'tabpanel'); panel.tabIndex = 0;

  function elegir(id, { sonido = false, foco = false } = {}) {
    if (id === actual) return;
    const s = SECCIONES.find((x) => x.id === id) ?? SECCIONES[0];
    actual = s.id;
    tabs.forEach((t, i) => { const on = SECCIONES[i].id === s.id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && foco) t.focus(); });
    if (!cache.has(s.id)) cache.set(s.id, h('div.ayuda-section', CONTENIDO[s.id]()));
    tituloEl.textContent = s.id === 'faq' ? 'Preguntas frecuentes' : s.id === 'familias' ? 'Para familias y profesorado' : s.id === 'online' ? 'Jugar online con seguridad' : s.label;
    panel.querySelector('.ayuda-head__icon').replaceChildren(icon(s.icon, { size: null }));
    panel.setAttribute('aria-labelledby', `ayuda-tab-${s.id}`);
    cuerpo.replaceChildren(cache.get(s.id));
    if (sonido) {
      ctx.sfx.play('select');
      fx.settle(cuerpo);
      tabs[SECCIONES.indexOf(s)].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      if (window.matchMedia('(max-width: 63.99rem)').matches) window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    // la dirección refleja la sección (para compartir el enlace o recargar) sin crear historial
    try { history.replaceState(history.state, '', `${location.pathname}${location.search}#/ayuda?seccion=${s.id}`); } catch { /* */ }
  }
  nav.addEventListener('keydown', (e) => {
    const i = SECCIONES.findIndex((s) => s.id === actual);
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: SECCIONES.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    elegir(SECCIONES[(to + SECCIONES.length) % SECCIONES.length].id, { sonido: true, foco: true });
  });

  const lumi = h('div.ayuda-lumi', { aria: { hidden: 'true' } }, lumiEl({ size: null, mood: 'point', animated: true }));
  const cabecera = ScreenHeader({ title: 'Ayuda', icon: 'ayuda', subtitle: '¿Tienes dudas? Aquí está todo explicado.', back: () => ctx.back(conSesion ? '/inicio' : '/') });
  const el = h('section.ayuda.view--wide', cabecera, h('div.ayuda-layout', h('aside.ayuda-side', nav, lumi), panel));
  elegir(inicial);
  onControl(ctx, () => { const id = actual; cache.clear(); actual = null; elegir(id); });
  ctx.keys({ Escape: () => ctx.back(conSesion ? '/inicio' : '/') });

  fx.stagger(tabs, { step: 35 });
  return {
    el,
    onShow() {
      tabs.find((t) => t.tabIndex === 0)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    },
  };
}
