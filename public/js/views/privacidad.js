// TriviGalaxia — PRIVACIDAD · #/privacidad (con o sin sesión)
//
// Política de privacidad en lenguaje claro para familias, fiel a lo que el juego hace de verdad (docs/SPEC.md §4 y §10):
// sin correo ni nombre real al registrarse, solo apodo y progreso, una cookie de sesión, sin publicidad ni rastreadores, chat
// solo con la propia clase (docs/CLAN.md §21; los mensajes secretos, docs/CRUCIGRAMAS.md §12.7), y cómo descargar o borrar la cuenta desde la Zona de adultos. «Clases y deberes» sigue docs/CLASES.md §1 y §3: si
// cambia lo que se guarda o lo que ve el profe, hay que cambiarlo también aquí.
// Responsable y contacto salen de la configuración del servidor (GET /healthz → privacy); si faltan, solo la cuenta
// administradora ve una nota que le pide revisarla y configurarlos.

import { h, useCss, fx } from '../core/dom.js';
import { GAME_NAME, GROUPS } from '/shared/constants.js';
import { ScreenHeader, Panel, Button } from '../ui/index.js';
import { icon } from '../art/index.js';

const b = (t) => h('b', t);
const p = (...c) => h('p.privacidad-p', ...c);
const lista = (...items) => h('ul.privacidad-list', items.map((it) => h('li', ...[].concat(it))));
const bloque = (ico, titulo, ...contenido) => Panel({ variant: 'glass', title: titulo, icon: ico, class: 'privacidad-block' }, ...contenido);

export default async function privacidad(ctx) {
  await useCss('/css/views/privacidad.css');
  const conSesion = ctx.session.authed;
  const volver = () => ctx.back(conSesion ? '/inicio' : '/');

  const resumen = h('ul.privacidad-summary', { aria: { label: 'Resumen' } },
    [['perfil', 'Solo un apodo', 'Para jugar no se pide correo, nombre real ni teléfono. Basta un apodo inventado.'],
      ['escudo', 'Sin anuncios ni rastreadores', 'No hay publicidad, ni analítica de terceros, ni compras con dinero real.'],
      ['online', 'Chat solo con tu clase', 'Entre jugadores, emotes y frases preparadas. En el clan de la clase se puede chatear si el profe lo enciende: con frases, o con sus palabras si también lo permite.'],
      ['adultos', 'La familia decide', 'Desde la Zona de adultos se pueden descargar o borrar todos los datos.']]
      .map(([ico, t, d]) => h('li.privacidad-summary__item', h('span.privacidad-summary__icon', icon(ico, { size: null })), h('b', t), h('span', d))));

  // Responsable y contacto: los pone quien aloja el juego en la configuración del servidor y llegan en GET /healthz
  // (`privacy: { controller, contact }`). Mientras no estén, las familias ven una frase neutra (nunca un «pendiente
  // de rellenar») y solo la cuenta administradora ve la nota con lo que tiene que hacer.
  const esAdmin = conSesion && !!ctx.session.me?.isAdmin;
  const responsable = h('span', 'quien aloja esta instalación del juego (normalmente, el centro educativo o la persona que lo ha instalado). Para cualquier duda sobre los datos, pregúntale directamente.');
  const notaHost = h('aside.privacidad-host', { role: 'note', hidden: !esAdmin, aria: { label: 'Nota para quien administra este juego' } },
    icon('info', { size: 34 }),
    h('div',
      h('b', 'Nota para quien administra este juego (solo la ves tú)'),
      h('p', `Esta página describe lo que hace el programa ${GAME_NAME} tal como se entrega. Antes de abrir el juego a tu alumnado o al público, `,
        b('revísala, adáptala a tu caso y configura tus datos de contacto'), ' en el servidor (variables PRIVACY_CONTROLLER y PRIVACY_CONTACT), además de lo que exija la normativa que te corresponda (por ejemplo, RGPD y LOPDGDD).')));
  fetch('/healthz', { signal: ctx.signal, headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((info) => {
      const controller = typeof info?.privacy?.controller === 'string' ? info.privacy.controller.trim() : '';
      const contact = typeof info?.privacy?.contact === 'string' ? info.privacy.contact.trim() : '';
      if (!controller && !contact) return;
      responsable.replaceChildren(...[controller ? `${controller}.` : null, contact ? [' Contacto: ', b(contact), '.'] : null].flat().filter(Boolean));
      notaHost.hidden = true;
    })
    .catch(() => {});   // sin conexión o fuera de servicio: se queda la frase neutra

  const secciones = [
    bloque('info', 'Quién es responsable',
      p(b('Responsable de los datos: '), responsable)),

    bloque('mochila', 'Qué se guarda',
      p('Para que el juego recuerde a cada jugador, el servidor guarda ', b('solo lo necesario para jugar'), ':'),
      lista(
        [b('El apodo'), ' que se inventa al crear el jugador y el ', b('curso'), ' (1.º a 6.º), para ajustar la dificultad.'],
        [b('La contraseña que elige el jugador y el código de recuperación'), ', guardados de forma que el juego puede comprobarlos, pero nadie puede volver a leerlos (tampoco quien aloja el juego).'],
        [b('La contraseña que pone un profe u otra persona adulta desde «Cuentas»'), ', además, cifrada de forma que ', b('sí se puede volver a ver'), ' en la Zona de adultos, por si al alumno se le olvida. En cuanto el jugador la cambia por una suya, esa copia se borra.'],
        [b('El progreso'), ': monedas, gemas, experiencia, nivel, trofeos, estrellas, planetas, avatares, guías, emotes (y cuáles lleva en su rueda) y demás colección, comodines, cofres y ayudas de los crucigramas.'],
        [b('La partida de Multiplica Birds'), ': por dónde va, lo que ha ganado en ese juego y las operaciones que ha contestado en él.'],
        [b('Lo que pasa en las partidas'), ': puntuaciones, aciertos y fallos por planeta y dificultad, las preguntas falladas (para el Repaso), misiones, logros y los días que ha venido. De «El Gran Viaje», además, el mapa y los emblemas conseguidos.'],
        [b('Las partidas online a medias'), ', solo si el juego se actualiza mientras se juega: la sala se guarda unos minutos, con los apodos y por dónde iba cada uno, para poder seguirla al volver. Después se borra, y no va en las copias de seguridad.'],
        [b('Los crucigramas'), ': cuáles ha hecho y cómo le han salido, las letras que lleva en los que tiene a medias, y los que ha enviado o recibido de un amigo. Los enviados se borran solos unos días después de terminar o caducar.'],
        [b('Los clásicos'), ' (los juegos de mesa): las partidas que ha acabado y, si juega con cálculo, cuántas operaciones acierta y cuáles se le resisten. Sirve para darle las de su nivel, para repasar y para que su profe pueda ayudarle. Se borra con la cuenta. Las mesas a medias solo se guardan mientras el servidor está apagado, para seguirlas al volver, y no van en las copias de seguridad.'],
        [b('Las partidas de ajedrez'), ': las jugadas, con quién y cuándo, para volver a verlas o seguirlas otro día. Se guardan las 50 últimas de cada persona. También qué lecciones y retos ha hecho. Se borran con la cuenta, y nada sale fuera.'],
        [b('Los torneos de ajedrez'), ': en cuáles ha jugado, contra quién le ha tocado en cada ronda y cómo ha quedado cada partida, y la Copa o la medalla si la gana. Los puntos no se guardan: se cuentan de las partidas. Las jugadas se borran a los 60 días de acabar el torneo. Al borrar la cuenta, sus partidas quedan sin nombre.'],
        [b('Los mensajes secretos'), ' (un crucigrama que esconde un mensaje corto): quién lo manda, a quién, qué dice y cuándo. También los que el juego no ha dejado enviar, si a alguien no le ha gustado alguno y a qué alumnos les ha parado los mensajes su profe. ', b('Se borran solos a los 60 días'), ', o antes si se borra la cuenta de cualquiera de los dos. De quién no quiere recibir nada, tras «Esto no me ha gustado», se guarda hasta que lo revisa su profe, lo cambia quien se quejó o dejan de ser amigos; entonces, durante un mes, tampoco le llegan sus solicitudes.'],
        [b('El clan de la clase'), ', si su profe lo enciende: los mensajes del chat, ', b('30 días'), ' (60 si el juego los ha parado o alguien los ha marcado; si el profe aún no los ha mirado, hasta que lo haga, 180 como mucho). Los alumnos ven los últimos 7. También qué días ha jugado en las últimas cinco semanas, para el nivel del clan, su parte en las misiones, lo que vota y, si su profe le ha parado el chat, hasta cuándo.'],
        [b('La lista de amigos'), ' (sus apodos), que vale para todos los juegos.'],
        [b('Los paquetes de los profes'), ': las preguntas que escribe cada profe y, de cada alumno, cuáles ha comprado, cuándo y por cuántas monedas. Quien compra un paquete ve el apodo del profe que lo hizo; el profe solo ve cuántos alumnos lo tienen.'],
        [b('Las fotos que un profe sube a sus preguntas'), ': solo la imagen, en pequeño. Antes de guardarla se le quitan los datos que añade el móvil, como el lugar y la fecha. La ven quienes juegan el paquete y cualquiera que tenga el enlace de la imagen; por eso se pide a los profes ', b('no subir fotos en las que se reconozca a alumnos'), '. Se borra sola cuando ya no se usa en ninguna pregunta, deber ni informe.'],
        [b('Los sonidos que un profe graba o sube'), ': solo el sonido, de hasta 12 segundos, sin el nombre del archivo ni los demás datos que lleve. Lo oyen quienes juegan el paquete y cualquiera que tenga su enlace; por eso se pide a los profes ', b('no grabar la voz de los alumnos'), '. Se borra solo, igual que las fotos.'],
        [b('Los premios'), ' que da un profe (monedas o ayudas de crucigramas): a quién, qué, cuántas, por qué motivo (de una lista cerrada, sin texto libre), de qué clase y qué día.'],
        [b('En el mapa de juegos'), ': tus juegos favoritos, en cuáles has entrado y cuál fue el último, para encontrarlos igual desde otro ordenador. Se borran con la cuenta.'],
        [b('Los avisos de preguntas'), ': si avisas de una pregunta que está mal, tu profe ve quién ha avisado y por qué. Se guarda qué pregunta es, el motivo (de una lista de tres) y el día, y se borra con la cuenta.'],
        [b('Las clases y los deberes'), ', solo si entra en la clase de un profe: en qué clases está, desde cuándo y lo que contesta en los deberes. Se explica en el apartado «Clases y deberes».'],
        [b('Los ajustes'), ' de sonido y accesibilidad, y los de la Zona de adultos (permiso de juego online, aviso de descanso y si es una cuenta de profe).'],
        [b('Las sesiones abiertas'), ': cuándo se entró y cuándo se usó por última vez, para poder cerrarlas.'])),

    bloque('clase', 'Clases y deberes',
      p('Un profe puede crear una clase y repartir un código. ', b('Nadie entra sin quererlo'), ': el alumno escribe el código, ve qué verá su profe y confirma.'),
      p(b('Qué ve el profe'), ' de cada alumno de su clase:'),
      lista(
        ['Su apodo, avatar, curso y nivel, el día que entró en la clase y el ', b('último día que ha jugado'), ' desde entonces.'],
        [b('Cómo le va'), ': cuántas preguntas contesta y acierta por tema, dificultad y semana, y las preguntas que más falla. Sale de todas sus partidas de preguntas, no solo de los deberes (los crucigramas que hace por su cuenta no se le enseñan), y cuenta ', b('desde el día en que entra en la clase'), ' (ese día entero incluido). Lo de antes no se le enseña, con una excepción: si vuelve a fallar una pregunta que ya había fallado, el número de fallos de esa pregunta es el total.'],
        [b('Sus deberes'), ': si los ha hecho, está a medias o no ha empezado, qué contestó, sus notas, cuántas veces los ha intentado, si contestó sin tiempo de leer, cuándo los terminó y si fue fuera de plazo. En los crucigramas de los deberes, cuántas palabras sacó y con cuánta ayuda.'],
        ['El profe puede preparar preguntas distintas para cada alumno, dar más días y escribirle un mensaje. ', b('Solo lo ven el profe y ese alumno.')],
        [b('De los Clásicos'), ': cómo le van las cuentas de La Última Carta y, del ajedrez, las lecciones y los retos hechos y cuántas partidas ha terminado. No ve si gana o pierde, ni con quién juega.'],
        [b('De los torneos de ajedrez que monta para su clase'), ', y solo de esos: con quién juega cada cual, los resultados y los puntos, mientras dura y después. Es la única excepción a lo anterior, porque lo ha montado y está delante. En el torneo, cada alumno ve sus puntos y los de quienes van delante; nunca una clasificación ni quién va último.'],
        [b('En «Dibuja y adivina»'), ' solo juegas con gente de tu clase. Los dibujos no se guardan: se borran al cerrar la mesa. Tu profe puede ver los dibujos mientras jugáis. Si alguien avisa de uno, se guarda para tu profe 15 días como mucho y no sale al descargar tus datos. De las palabras de clase apuntamos cuántas se aciertan, sin nombres.'],
        [b('Los premios'), ' que ha dado en esa clase.'],
        [b('Los mensajes secretos'), ' entre alumnos de su clase: los enviados, los que el juego ha parado y los que alguien ha marcado con «Esto no me ha gustado». Puede borrarlos y parar los mensajes de un alumno; eso sigue valiendo aunque el alumno se salga de la clase. Si un mensaje parece pedir ayuda, no se envía y le sale un aviso, aunque fuera para alguien de otra clase (en ese caso no se le dice para quién).'],
        [b('El chat del clan'), ': todo lo que se escribe, también lo que el juego ha parado, lo que alguien ha marcado y lo que un alumno ha borrado. Puede quitar mensajes y decidir quién escribe, y a qué horas está abierto.']),
      p(b('Qué no ve'), ': la contraseña que haya elegido el alumno (la que le ponga el propio profe desde la Zona de adultos sí), el código de recuperación, la lista de amigos ni los ajustes. Con el clan encendido, los compañeros con el visto bueno ven el ', b('apodo y el avatar'), ' de quien está en él, y lo que escribe; sin clan, no ven quién más está en la clase. ', b('Nunca ven los resultados'), ' ni el «nombre en clase» de nadie, ni cuánto ayuda cada uno.'),
      p(b('Qué se guarda'), ' por estar en una clase:'),
      lista(
        ['La clase, la fecha de entrada y cuándo le dio su profe el visto bueno para escribir mensajes y entrar en el clan.'],
        ['De cada intento de los deberes: el orden de las preguntas, la respuesta a cada una, si acertó y cuánto tardó, la nota, y cuándo empezó y terminó. También lo que arregla al repasar y si ha visto los avisos.'],
        ['Lo que apunta el profe para preparar los deberes: los grupos que hace dentro de la clase, si alguien necesita preguntas más fáciles o más difíciles, los días de más y los mensajes que le escribe.'],
        [b('El «nombre en clase»'), `, si el profe lo escribe: un texto de hasta ${GROUPS.aliasMax} letras para reconocer a su alumno. `, b('Puede ser un dato personal'), ', por ejemplo el nombre de pila. No se le pide al niño o la niña, dentro del juego solo lo ve ese profe, y al escribirlo se le recomienda no poner apellidos.'],
        ['De los profes: sus clases (nombre, curso, color y código) y los deberes que mandan, con sus preguntas. Del Panel del profe, qué está apagado en el juego y qué profe hizo el último cambio (solo lo ven los profes). Y qué preguntas del juego ha editado o apagado: si borra su cuenta, el cambio se queda, sin decir de quién era.']),
      p(b('Al salir de la clase'), ', o si el profe quita al alumno, el profe deja de ver sus datos en el juego en ese momento, y se borran la fecha de entrada, el visto bueno, el «nombre en clase» y los grupos y ajustes que tuviera para los deberes. Las respuestas de los deberes se conservan, sin que el profe las vea, por si el alumno vuelve a entrar. Se borran cuando el profe borra esos deberes o la clase, o cuando se borra la cuenta del alumno o la del profe. Los mensajes que ya se habían escrito con compañeros de esa clase los sigue viendo mientras quede en ella uno de los dos o haya algún aviso sin revisar, hasta que se borran a los 60 días. Si borra la clase, deja de verlos.'),
      p(b('En el clan'), ', al salir de la clase deja de ver el chat al momento. Lo que escribió se queda hasta que caduque. Al borrar la cuenta, se borra ya; al borrar la clase, también su clan y su chat.'),
      p(b('Si juegas tú: '), 'tu profe lee todo lo que se escribe en el clan. No pongas tu apellido, tu dirección, tu teléfono ni fotos de nadie.'),
      p('El profe puede ', b('descargar los resultados'), ' en un archivo (CSV). Esa copia queda en su ordenador, fuera del juego, y es responsabilidad suya cuidarla y borrarla. También puede imprimir una hoja para la familia: el nombre y el comentario que escriba en ella no se guardan ni se envían.')),

    bloque('escudo', 'Qué no se guarda ni se pide',
      lista(
        ['Nombre y apellidos, correo electrónico, teléfono, dirección, fecha de nacimiento, fotos o ubicación. ', b('El juego nunca se los pide a quien juega.'), ' Solo los profes pueden subir fotos y sonidos, y son para sus preguntas. Hay dos sitios pensados para escribir un nombre: el «nombre en clase» que pone el profe y el nombre con el que se entra como invitado al Modo clase.'],
        [b('El micrófono de quien juega: nunca se usa.'), ' Solo lo usa un profe cuando pulsa «Grabar» para una de sus preguntas, y se apaga al terminar.'],
        [b('Publicidad: ninguna.'), ' Tampoco hay herramientas de analítica ni rastreadores de terceros, ni se carga nada desde otras webs.'],
        [b('Pagos: ninguno.'), ' Las monedas y las gemas son del juego y solo se consiguen jugando.'],
        ['La dirección IP no se guarda en la base de datos: solo se usa un momento, en la memoria del servidor, para frenar intentos abusivos (por ejemplo, probar muchas contraseñas).']),
      p('Recomendamos que el apodo ', b('no sea el nombre real'), ' del niño o la niña. El juego rechaza apodos con palabras malsonantes.')),

    bloque('candado', 'Cookies y datos en el dispositivo',
      lista(
        [b('Una sola cookie'), ', llamada ', h('code', 'tg_session'), ': mantiene la sesión abierta hasta 30 días. Es técnica, no se puede leer desde otras webs y no sirve para rastrear.'],
        [b('Ajustes guardados en el navegador'), ' (volumen, accesibilidad, último juego y modo elegidos) para que el juego se vea igual la próxima vez.'],
        [b('Datos temporales de la pestaña'), ', como un código de recuperación recién creado que aún no se ha confirmado como guardado. Se borran al cerrar la pestaña o al confirmarlo.'],
        [b('Copia de los archivos del juego'), ' (imágenes, letras, programa) para que cargue rápido y pueda instalarse como aplicación.']),
      p('No hay cookies de publicidad ni de terceros, así que no hace falta ningún aviso de cookies para aceptarlas.')),

    bloque('online', 'Al jugar con otras personas',
      lista(
        ['Cualquier jugador puede ver el ', b('perfil de juego'), ': apodo, avatar, guía, título, nivel, liga y trofeos, logros, estrellas y planetas. ', b('Solo sus amigos'), ' ven además los días que ha venido, el número de amigos, el mes en que empezó a jugar, las estadísticas de sus partidas (partidas jugadas, porcentaje de aciertos, récords, crucigramas hechos y clásicos jugados) y si está conectado. Nadie ve ahí un nombre real, salvo que se haya usado como apodo.'],
        [b('En las partidas no se chatea'), ': solo emotes (dibujos animados) y frases ya preparadas, con límite de frecuencia. Los que manda cada cual no se guardan. En Ajustes se pueden ver quietos o no verlos.'],
        [b('El clan de la clase'), ' tiene un chat solo para esa clase. Viene apagado: lo enciende su profe, que decide a qué horas se abre y si se escribe con frases preparadas o también con sus palabras, y lo lee todo. El filtro para muchos mensajes que hacen daño o dan datos personales, ', b('pero no todos'), '. Con «Esto no me ha gustado» deja de verse todo lo de esa persona, también sus mensajes secretos, y lo mira el profe.'],
        ['Los amigos se añaden por apodo y ', b('hace falta aceptar la solicitud'), '.'],
        [b('Mensajes secretos'), ': a un amigo se le puede mandar un mensaje preparado. Escribir con sus propias palabras (24 letras como mucho) solo se puede ', b('entre amigos que están en la misma clase, con el visto bueno de su profe a los dos y si lo ha encendido'), '; viene apagado. Los mensajes de cariño, solo entre compañeros de clase. Un filtro frena muchos mensajes que hacen daño o dan datos personales, ', b('pero no todos'), ': por eso el profe puede leerlos, y quien recibe uno puede pulsar «Esto no me ha gustado»: deja de llegarle todo lo de esa persona.'],
        ['Entre amigos se pueden mandar ', b('crucigramas ya hechos'), ', sin ningún texto: el otro ve quién se lo envía y, cuando los dos lo han terminado, cómo le ha salido a cada uno (estrellas y ayudas) y un gesto ya preparado, si lo hay.'],
        ['En el ', b('Modo clase'), ', los alumnos pueden entrar como invitados con un nombre, sin crear cuenta. El informe final (el nombre con el que jugó cada alumno y sus aciertos) se guarda en la cuenta del profesor que creó la clase.'],
        ['Desde la Zona de adultos se puede limitar el juego online a ', b('solo salas con código'), ' o desactivarlo.'])),

    bloque('compartir', 'Con quién se comparten los datos',
      p(b('Con nadie de fuera.'), ' Dentro del juego, un profe ve de sus alumnos lo que se cuenta en «Clases y deberes». Los datos se quedan en el servidor de quien aloja esta instalación del juego. No se venden, no se ceden y no se envían a otras empresas.')),

    bloque('adultos', 'Ver, descargar o borrar los datos',
      p('Todo se hace desde ', b('Ajustes › Zona de adultos'), ', protegida con la ', b('contraseña de adultos'), ' del juego (una sola para toda esta instalación, que pone y cambia la persona adulta que la gestiona; se guarda cifrada):'),
      lista(
        [b('Descargar todos los datos'), ' de la cuenta en un archivo, también las clases, las respuestas de los deberes y el «nombre en clase» que le haya puesto su profe. Nunca incluye contraseñas ni códigos de recuperación.'],
        [b('Borrar la cuenta para siempre'), ': se pide la contraseña y se elimina el perfil, el progreso, los amigos, los paquetes de los profes que tenga, los premios recibidos, las estadísticas y sus respuestas de los deberes. Si es una cuenta de profe, también sus clases, con los deberes y los resultados de sus alumnos, y los paquetes que haya creado, con sus fotos y sus sonidos (quien los compró recupera sus monedas). El apodo queda libre, y en las partidas antiguas de otros jugadores aparece como «Jugador eliminado».'],
        ['Cambiar la contraseña, crear un código de recuperación nuevo y ver las estadísticas de aprendizaje.'],
        ['En ', b('Cuentas'), ', la persona adulta que gestiona el juego puede ver todas las cuentas de alumno (apodo, curso, nivel, fecha de alta y última partida), ', b('poner una contraseña nueva'), ', ver las que se hayan puesto desde ahí, imprimir tarjetas con el usuario y la contraseña, y ', b('borrar las que ya no se usan'), ', con el mismo borrado completo.']),
      p('Un profe también puede descargar una ', b('copia de seguridad de todo el juego'), ', con los datos de todas las cuentas, por si el servidor se estropea. Lleva las contraseñas cifradas y no lleva las sesiones abiertas. Ese archivo queda en su ordenador, fuera del juego: es responsabilidad suya guardarlo en un sitio privado y borrarlo cuando ya no haga falta. ', b('Si se borra una cuenta o un mensaje, sigue estando en las copias que se hicieron antes'), '.'),
      p('Los datos se conservan mientras exista la cuenta. Si se ha perdido el acceso (sin contraseña y sin código de recuperación), un profe o la persona responsable de esta instalación puede poner una contraseña nueva.'),
      h('div.privacidad-actions',
        conSesion ? Button({ label: 'Ir a la Zona de adultos', icon: 'adultos', variant: 'secondary', onClick: () => ctx.navigate('/adultos') }) : null,
        Button({ label: 'Ayuda para familias', icon: 'ayuda', variant: 'secondary', onClick: () => ctx.navigate('/ayuda', { query: { seccion: 'familias' } }) }))),

    bloque('corazon', 'Niños y niñas',
      p(`${GAME_NAME} está pensado para primaria (6 a 12 años). Por eso al niño o la niña solo se le pide un apodo y el curso, y los mensajes escritos por los alumnos y el chat de la clase vienen apagados. Aun así, recomendamos que `, b('una persona adulta acompañe la creación del jugador'), ', guarde el código de recuperación y revise la Zona de adultos.')),
  ];

  const cabecera = ScreenHeader({ title: 'Privacidad', icon: 'escudo', subtitle: 'Explicada en claro, para familias y profesorado.', back: volver });
  const el = h('section.privacidad.view--medium', cabecera, resumen, notaHost, ...secciones);
  ctx.keys({ Escape: volver });
  fx.stagger([...resumen.children], { step: 60 });
  return { el };
}
