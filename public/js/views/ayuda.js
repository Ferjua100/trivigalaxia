// TriviGalaxia — AYUDA · #/ayuda (con o sin sesión)
//
// Navegable por secciones (`?seccion=como|modos|premios|comodines|online|faq|familias`):
// cómo se juega, los modos (con «Campaña»), monedas y gemas, comodines, juego online seguro, preguntas frecuentes
// y un apartado para familias y profesorado (control parental, «Mis clases» y deberes, modo clase, paquetes propios, instalar como
// aplicación).
// Los números salen de shared/constants.js para que la ayuda no se quede vieja si cambian las reglas.

import { h, useCss, fx } from '../core/dom.js';
import { SOLO_MODES, ONLINE_MODES, ADVENTURE, POWERUPS, POWERUP_LIMITS, ECONOMY, SCORING, ROOM, GROUPS, QUICK_PHRASES, DAILY_LOGIN_REWARDS } from '/shared/constants.js';
import { ScreenHeader, Panel, Button, Chip, DifficultyChip } from '../ui/index.js';
import { icon, coinEl, gemEl, chestEl, lumiEl } from '../art/index.js';

const POWERUP_ART = { fifty: '50-50', freeze: 'copo', double: 'x2', shield: 'escudo', skip: 'saltar' };
const SECCIONES = [
  { id: 'como', label: 'Cómo se juega', icon: 'jugar' },
  { id: 'modos', label: 'Modos de juego', icon: 'aventura' },
  { id: 'premios', label: 'Monedas y gemas', icon: 'moneda' },
  { id: 'comodines', label: 'Comodines', icon: '50-50' },
  { id: 'online', label: 'Online seguro', icon: 'online' },
  { id: 'faq', label: 'Preguntas', icon: 'ayuda' },
  { id: 'familias', label: 'Familias y profes', icon: 'adultos' },
];

/* ---------- piezas de contenido ---------- */
const p = (...c) => h('p.ayuda-p', ...c);
const b = (t) => h('b', t);
const titulo = (t) => h('h3.ayuda-h3', t);
const tarjeta = (ico, nombre, texto, extra) => h('li.ayuda-card', h('span.ayuda-card__icon', typeof ico === 'string' ? icon(ico, { size: null }) : ico),
  h('div.ayuda-card__text', h('b', nombre), h('span', texto), extra ?? null));
const tarjetas = (...items) => h('ul.ayuda-cards', ...items);
const pasos = (...items) => h('ol.ayuda-steps', items.map((it, i) => h('li', h('span.ayuda-steps__n', { aria: { hidden: 'true' } }, String(i + 1)), h('span', ...[].concat(it)))));
const puntos = (...items) => h('ul.ayuda-list', items.map((it) => h('li', ...[].concat(it))));
const pregunta = (q, ...a) => h('details.ayuda-faq', h('summary', h('span', q)), h('div.ayuda-faq__a', ...a));
const aviso = (ico, ...c) => h('p.ayuda-note', icon(ico, { size: 30 }), h('span', ...c));

export default async function ayuda(ctx) {
  await useCss('/css/views/ayuda.css');
  const conSesion = ctx.session.authed;
  const ir = (ruta, query) => () => ctx.navigate(ruta, query ? { query } : undefined);
  const enlace = (label, ruta, ico, variant = 'secondary', query) => Button({ label, icon: ico, variant, onClick: ir(ruta, query) });

  /* ================================================================ */
  /* Contenido de cada sección (perezoso)                              */
  /* ================================================================ */
  const CONTENIDO = {
    como: () => [
      p('Jugar es muy fácil. En cada partida te salen preguntas y tú eliges la respuesta:'),
      pasos(
        [b('Lee la pregunta.'), ' Si quieres que Lumi te la lea, pulsa el altavoz.'],
        [b('Toca la respuesta'), ' que creas correcta antes de que se acabe el tiempo. Con teclado, pulsa ', b('1, 2, 3 o 4'), '.'],
        [b('Mira la explicación.'), ' Aciertes o falles, siempre aprendes algo nuevo.'],
        [b('Suma puntos.'), ` Si respondes rápido ganas más, y con ${SCORING.comboStart} aciertos seguidos se enciende la racha.`],
        [b('Recoge tus premios'), ' al terminar: estrellas, monedas y experiencia.']),
      titulo('La dificultad'),
      h('div.ayuda-chips', DifficultyChip(1), h('span', '1.º y 2.º'), DifficultyChip(2), h('span', '3.º y 4.º'), DifficultyChip(3), h('span', '5.º y 6.º'), DifficultyChip(4), h('span', 'para retarse')),
      p('¿Te sabes todo lo de primaria? Prueba ', b('Experto'), ': preguntas de pensar que van más allá de 6.º, con más tiempo para darle vueltas y más puntos por acierto.'),
      p('También hay dificultad ', b('automática'), ': empieza con el nivel de tu curso y se adapta según vas acertando (en 5.º y 6.º, si aciertas mucho, ¡llega hasta Experto!). Puedes cambiarla en Ajustes.'),
      aviso('corazon', b('Fallar no pasa nada.'), ' Las preguntas que fallas se guardan en ', b('Repaso'), ' para que las vuelvas a intentar.'),
      h('div.ayuda-actions', conSesion
        ? enlace('Ver el tutorial', '/tutorial', 'jugar', 'primary', { volver: 'ayuda' })
        : enlace('Crear jugador', '/registro', 'aventura', 'primary')),
    ],

    modos: () => [
      titulo('Para jugar a tu aire'),
      tarjetas(
        tarjeta('aventura', SOLO_MODES.adventure.name, `Viaja por el mapa de la galaxia. Cada planeta tiene ${ADVENTURE.levelsPerPlanet} niveles, con un jefe al final. ¡Consigue hasta 3 estrellas en cada nivel!`),
        tarjeta('rayo', SOLO_MODES.classic.name, `${SOLO_MODES.classic.questions} preguntas de los planetas que tú elijas.`),
        tarjeta('cronometro', SOLO_MODES.timeattack.name, `${SOLO_MODES.timeattack.seconds} segundos para acertar todas las que puedas. Cada acierto te da tiempo extra.`),
        tarjeta('corazon', SOLO_MODES.survival.name, `Tienes ${SOLO_MODES.survival.lives} vidas y las preguntas son cada vez más difíciles. ¿Hasta dónde llegas?`),
        tarjeta('calendario', SOLO_MODES.daily.name, `Las mismas ${SOLO_MODES.daily.questions} preguntas para todo el mundo, una vez al día. Sin comodines.`),
        tarjeta('cerebro', SOLO_MODES.review.name, 'Vuelve a intentar las preguntas que fallaste. Si las aciertas dos veces, ¡superadas!')),
      titulo('Con tu profe'),
      tarjetas(
        tarjeta('mochila', SOLO_MODES.homework.name, 'Preguntas que manda tu profe a la clase. Van sin reloj, así que piensa con calma. Si paras, se guardan y otro día sigues donde lo dejaste. Están en «Mis clases».')),
      titulo('Para jugar con más gente'),
      tarjetas(
        tarjeta('online', ONLINE_MODES.quick.name, `Jugáis de ${ONLINE_MODES.quick.minPlayers} a ${ONLINE_MODES.quick.maxPlayers} jugadores (tú incluido) a ${ONLINE_MODES.quick.questions} preguntas. Si ganas, consigues trofeos y subes de liga.`),
        tarjeta('sala', ONLINE_MODES.private.name, `Crea una sala y comparte su código de ${ROOM.codeLength} letras con tu familia o tus amigos (hasta ${ONLINE_MODES.private.maxPlayers} jugadores).`),
        tarjeta('clase', ONLINE_MODES.class.name, `Para jugar toda la clase a la vez (hasta ${ONLINE_MODES.class.maxPlayers}) con la pantalla del profe. Lo crea tu profe; tú entras con «Tengo un código de sala».`)),
    ],

    premios: () => [
      tarjetas(
        tarjeta(coinEl({ size: null }), 'Monedas', 'Las ganas en cada partida, con las misiones, con el regalo diario y en la ruleta. Con ellas compras en la Tienda: planetas, avatares, marcos, temas, comodines y cofres.'),
        tarjeta(gemEl({ size: null }), 'Gemas', `Son más difíciles de conseguir: te dan ${ECONOMY.levelUpGems} cada vez que subes de nivel, y también salen en logros y cofres. Sirven para planetas especiales y para el cofre de oro.`),
        tarjeta('estrella', 'Experiencia y niveles', `Cada partida te da experiencia (XP). Al subir de nivel recibes monedas y una gema, ¡y cada ${ECONOMY.chestEveryLevels} niveles, un cofre!`),
        tarjeta(chestEl('gold', { size: null }), 'Cofres', 'Hay cofres de madera, de plata y de oro. Dentro puede haber monedas, comodines, gemas y cosas para tu colección.'),
        tarjeta('fuego', 'Racha de días', `Entra a jugar cada día y recoge tu regalo: son ${DAILY_LOGIN_REWARDS.length} días seguidos de premios, cada vez mejores. Una vez al mes, si faltas un día, tu racha se salva sola.`),
        tarjeta('misiones', 'Misiones y logros', 'Cada día tienes misiones nuevas («Acierta 20 preguntas», «Juega en 3 planetas»…). Y los logros premian tus grandes hazañas.')),
      aviso('escudo', b('Aquí no hay dinero de verdad.'), ' Todo se consigue jugando: no se puede comprar nada con dinero real y no hay anuncios.'),
    ],

    comodines: () => [
      p('Los comodines son ayudas para las preguntas difíciles. Los ves debajo de las respuestas durante la partida.'),
      tarjetas(...Object.values(POWERUPS).map((c) => tarjeta(POWERUP_ART[c.id] ?? 'regalo', c.name, c.desc))),
      puntos(
        [`Puedes usar como máximo `, b(`${POWERUP_LIMITS.perGame} por partida`), ` y ${POWERUP_LIMITS.perQuestion} por pregunta.`],
        ['Empiezas con algunos de regalo. Consigue más en la ', b('Tienda'), ', en los ', b('cofres'), ' y en la ', b('ruleta diaria'), '.'],
        ['En el Reto diario, en los deberes y en el Modo clase no hay comodines: ¡ahí todos juegan igual!']),
    ],

    online: () => [
      p('En TriviGalaxia puedes jugar con otras personas ', b('sin riesgos'), '. Así lo cuidamos:'),
      tarjetas(
        tarjeta('escudo', 'Sin chat libre', `Nadie puede escribirte mensajes. Solo hay emojis y frases ya preparadas, como «${QUICK_PHRASES[1]}» o «${QUICK_PHRASES[2]}».`),
        tarjeta('perfil', 'Apodos, no nombres', 'Nadie sabe quién eres de verdad: los demás ven tu apodo, tu avatar y cómo vas en el juego (nivel, liga, logros…); tu racha y tus aciertos, solo tus amigos. Nunca tu nombre ni dónde vives. Los apodos feos no se pueden usar.'),
        tarjeta('sala', 'Salas con código', `A una sala privada solo entra quien tiene su código de ${ROOM.codeLength} letras. Quien crea la sala puede echar a quien se porte mal.`),
        tarjeta('online', 'Siempre personas', 'En la Batalla rápida juegas contra otros jugadores de verdad, de 2 a 4. Nunca hay robots.'),
        tarjeta('amigos', 'Amigos con permiso', 'Para ser amigos hay que pedirlo por apodo y que la otra persona acepte. Los amigos no se pueden mandar mensajes.'),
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
        h('div.ayuda-actions', conSesion ? null : enlace('Recuperar mi cuenta', '/recuperar', 'sala'))),
      pregunta('¿Y si también he perdido el código?', p('Si tu jugador sigue abierto en algún ordenador o tableta, una persona adulta puede crear un código nuevo en ', b('Ajustes › Zona de adultos'), '. Si no, pide a una persona adulta que hable con quien se encarga de esta instalación del juego (en el cole, la persona responsable de informática): puede ayudaros a recuperarla. Mientras tanto, también puedes crear un jugador nuevo.')),
      pregunta('¿Cómo consigo más planetas?', p('Empiezas con 4 planetas gratis. Los demás se consiguen en la ', b('Tienda'), ' con monedas o gemas, o se abren solos al subir de nivel, ganar estrellas en la Campaña, mantener tu racha o conseguir logros.')),
      pregunta('¿Por qué tarda en empezar la Batalla rápida?', p('Solo se juega contra personas, así que hay que esperar a que alguien más busque batalla. Cuando ya sois dos, se esperan unos segundos por si llega alguien más y ¡empieza! Mientras esperas, puedes crear una ', b('sala privada'), ' e invitar a un amigo.')),
      pregunta('¿Por qué hoy ya no gano más monedas?', p(`Hay un tope de monedas al día por jugar partidas (${ECONOMY.dailyGameCoinCap.toLocaleString('es-ES')}). Mañana vuelves a ganar. Las misiones y los regalos siguen dando premios.`)),
      pregunta('¿Por qué me dice que descanse?', p('Después de un buen rato jugando, Lumi te recuerda que descanses: estirar las piernas y beber agua también es de exploradores. Las personas adultas pueden cambiar ese aviso en la Zona de adultos.')),
      pregunta('¿Puedo jugar con el teclado?', p('Sí. Las respuestas se eligen con ', b('1, 2, 3 y 4'), ' (o ', b('V'), ' y ', b('F'), ' en verdadero o falso), ', b('Enter'), ' sirve para continuar y ', b('Escape'), ' para pausar o volver.')),
      pregunta('No se oye nada', p('Mira en ', b('Ajustes › Sonido'), ' que los efectos y la música no estén en silencio, y sube el volumen de tu ordenador o tableta. El sonido empieza cuando tocas la pantalla por primera vez.'),
        h('div.ayuda-actions', enlace('Abrir Ajustes', '/ajustes', 'ajustes'))),
      pregunta('¿Cómo juego una partida con toda la clase?', p(`Tu profe te dará un código de sala de ${ROOM.codeLength} letras. En la portada pulsa `, b('«Tengo un código de sala»'), ', escríbelo ¡y a jugar! No hace falta tener cuenta.'),
        h('div.ayuda-actions', enlace('Tengo un código de sala', '/unirse', 'sala'))),
      pregunta('¿Cómo entro en la clase de mi profe?', p('Tu profe te dará un enlace o un ', b(`código de ${GROUPS.codeLength} letras y números`), '. Entra con tu jugador, abre ', b('«Mis clases»'), ' y escribe el código. Solo hace falta una vez.'),
        p(`¿Tu código tiene ${ROOM.codeLength}? Entonces es de una `, b('sala'), ' para jugar ahora mismo.'),
        h('div.ayuda-actions', conSesion ? enlace('Mis clases', '/mis-clases', 'clase') : null)),
      pregunta('¿Dónde están mis deberes?', p('En ', b('«Mis clases»'), ' y también en la pantalla de Inicio, si te queda alguno por hacer. No hace falta que tengas esos planetas.'),
        p(`La primera vez que los terminas ganas ${GROUPS.homeworkCoins} monedas de regalo (hasta en ${GROUPS.homeworkBonusPerDay} deberes al día), además de las de tus aciertos.`)),
      pregunta('¿Y si no termino los deberes?', p('No pasa nada: cada respuesta se guarda. Cuando vuelvas, solo te saldrán las preguntas que faltan. Si se ha pasado la fecha, casi siempre puedes hacerlos igual: tu profe verá que llegaron más tarde.'),
        p('Si tu profe deja repetirlos, puedes intentarlo otra vez para mejorar: ', b('cuenta tu mejor nota'), '. Al repetir ya no se ganan monedas.')),
      pregunta('¿Qué ve mi profe de mí?', p('Desde el día que entras en su clase, tu profe ve qué temas se te dan mejor o peor, las preguntas que más te cuestan, tus deberes y el último día que jugaste. Así sabe en qué ayudarte.'),
        p(b('No ve'), ' tu contraseña ni tus amigos, y tus compañeros no ven tus notas. Puedes salir de la clase cuando quieras y entonces tu profe ', b('deja de verlo'), '.')),
      pregunta('¿Cuesta dinero?', p('No. En TriviGalaxia no se puede pagar con dinero real y no hay anuncios. Todo se consigue jugando.')),
    ],

    familias: () => [
      p(b('TriviGalaxia es un trivial educativo para primaria'), ' (6-12 años): preguntas por planetas temáticos (matemáticas, lengua, ciencias, inglés, geografía…) con tres niveles de dificultad ligados al curso y un cuarto, «Experto», para quien quiera retarse más allá de primaria. Sin correo electrónico, sin pedir el nombre real, sin publicidad y sin compras con dinero real.'),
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
            ['En ', b('Cuentas'), ', ver todas las cuentas de alumno del juego y ', b('borrar varias a la vez'), ' (por ejemplo, al acabar el curso).']),
          aviso('candado', b('¿Se ha olvidado la contraseña de adultos? '), 'Quien gestiona el servidor puede volver a poner la inicial de la configuración (ADULT_PASSWORD) con una herramienta de rescate; la guía de instalación (docs/DEPLOY.md) explica cómo. El código de recuperación del jugador no sirve para esto: el niño o la niña también lo vio al registrarse.'),
          aviso('ajustes', b('¿La zona dice «Falta configurar la contraseña de adultos»? '), 'Quien gestiona el servidor tiene que añadir la variable ADULT_PASSWORD (de 8 a 64 caracteres) en su configuración; en Render, en Environment › Add Environment Variable.'),
          h('div.ayuda-actions', conSesion ? enlace('Zona de adultos', '/adultos', 'adultos') : null, enlace('Privacidad', '/privacidad', 'escudo'))),
        h('article.ayuda-adult__card', h('h3', icon('mochila', { size: 30 }), 'Mis clases y deberes'),
          p('Para seguir a un grupo durante todo el curso. Hace falta una ', b('cuenta de profe'), ' (en «Modo clase» se explica cómo activarla):'),
          puntos(
            [`El profe crea la clase en `, b('Mis clases'), ` y reparte su código de ${GROUPS.codeLength} letras y números, un enlace o un QR. Caben hasta ${GROUPS.maxMembers} alumnos, `, b('cada uno con su cuenta'), '. Puede cambiar el código o cerrar la entrada.'],
            [b('Deberes'), ': elige planetas (los del juego o sus paquetes propios), dificultad, número de preguntas y fecha. Ve las preguntas antes de mandarlas. Los alumnos los hacen sin reloj ni comodines, y pueden dejarlos a medias.'],
            [b('Resultados'), ': quién los ha hecho, su primera nota y la mejor, y qué ha contestado la clase en cada pregunta. Se descargan en CSV.'],
            [b('Seguimiento'), ': aciertos por tema, dificultad y semana, y las preguntas que más falla cada alumno. Cuenta todo lo que juega en TriviGalaxia ', b('desde el día en que entra en la clase'), ', nunca lo de antes.'],
            [b('«Nombre en clase»'), ': el profe puede apuntar uno para reconocer a cada alumno. Solo lo ve él. Mejor el nombre de pila o el número de lista, ', b('sin apellidos'), '.']),
          aviso('ojo', b('Para las familias: '), 'antes de entrar en una clase, el juego explica qué verá el profe. El profe no ve la contraseña ni los amigos, y ningún alumno ve los resultados de otro. Se puede salir cuando se quiera desde ', b('Mis clases'), ', y el profe deja de ver sus datos.'),
          h('div.ayuda-actions', conSesion ? enlace('Mis clases', '/mis-clases', 'clase') : null, enlace('Privacidad', '/privacidad', 'escudo'))),
        h('article.ayuda-adult__card', h('h3', icon('clase', { size: 30 }), 'Modo clase'),
          p('Pensado para el aula con pizarra digital o proyector. ', b('Solo lo usan los profes'), ':'),
          puntos(
            [b('Primero, una cuenta de profe'), ': al crear la cuenta, elige ', b('«Profe»'), ' y escribe la contraseña de adultos del juego. Una cuenta que ya existe se convierte en ', b('Zona de adultos › Juego online › Cuenta de profe'), '. Sin ella, el Modo clase solo muestra cómo activarlo.'],
            ['El profe crea la clase en ', b('Online › Modo clase'), ' y ', b('no juega'), ': su pantalla muestra la pregunta en grande, cuántos han respondido, el gráfico de respuestas y la clasificación.'],
            ['Puede elegir ', b('todos los planetas del juego'), ' (aunque su cuenta no los tenga) y sus paquetes propios. Los alumnos los juegan en la clase, pero ', b('no los ganan'), ' para su cuenta.'],
            [`Hasta ${ONLINE_MODES.class.maxPlayers} alumnos se unen desde «Tengo un código de sala» con el código de ${ROOM.codeLength} letras, `, b('con su cuenta o como invitados'), ' con un nombre (sin registro). Los alumnos no necesitan cuenta de profe.'],
            ['Ritmo automático o manual, con opción de jugar por equipos.'],
            ['Al terminar hay un ', b('informe por alumno y por pregunta'), ', descargable en CSV.']),
          h('div.ayuda-actions', conSesion ? enlace('Crear una clase', '/clase', 'clase') : null, conSesion ? enlace('Zona de adultos', '/adultos', 'adultos') : null)),
        h('article.ayuda-adult__card', h('h3', icon('editar', { size: 30 }), 'Paquetes de preguntas propios'),
          p('Cualquier cuenta puede crear sus propios paquetes para repasar justo lo que toca:'),
          puntos(
            ['Hasta ', b('20 paquetes'), ' con hasta ', b('200 preguntas'), ' cada uno, de cuatro respuestas o de verdadero/falso.'],
            ['Editor dentro del juego, con importación y exportación en ', b('JSON y CSV'), '.'],
            ['Solo se usan en las ', b('salas privadas, clases y deberes de su autor'), ': no son públicos.']),
          h('div.ayuda-actions', conSesion ? enlace('Mis paquetes', '/paquetes', 'editar') : null)),
        h('article.ayuda-adult__card', h('h3', icon('descargar', { size: 30 }), 'Instalar como aplicación'),
          p('TriviGalaxia funciona en el navegador sin instalar nada, pero también se puede añadir como aplicación (a pantalla completa y con su icono):'),
          puntos(
            [b('Ordenador (Chrome o Edge):'), ' icono «Instalar» en la barra de direcciones, o menú ⋮ › «Instalar TriviGalaxia».'],
            [b('iPad y iPhone (Safari):'), ' botón Compartir › «Añadir a pantalla de inicio».'],
            [b('Android (Chrome):'), ' menú ⋮ › «Instalar aplicación» o «Añadir a pantalla de inicio».']),
          p('Para jugar sigue haciendo falta conexión: las partidas y el progreso se guardan en el servidor.')),
        h('article.ayuda-adult__card', h('h3', icon('ojo', { size: 30 }), 'Accesibilidad'),
          puntos(
            ['Lectura en voz alta de preguntas y respuestas.'],
            ['Letra para dislexia, alto contraste, texto grande y reducción de movimiento.'],
            ['Todo el juego se puede manejar con teclado, y las respuestas se distinguen por ', b('color y forma'), '.']),
          h('div.ayuda-actions', enlace('Abrir Ajustes', '/ajustes', 'ajustes')))),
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
  ctx.keys({ Escape: () => ctx.back(conSesion ? '/inicio' : '/') });

  fx.stagger(tabs, { step: 35 });
  return {
    el,
    onShow() {
      tabs.find((t) => t.tabIndex === 0)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    },
  };
}
