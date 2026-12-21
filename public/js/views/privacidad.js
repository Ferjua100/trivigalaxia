// TriviGalaxia — PRIVACIDAD · #/privacidad (con o sin sesión)
//
// Política de privacidad en lenguaje claro para familias, fiel a lo que el juego hace de verdad (docs/SPEC.md §4 y §10):
// sin correo ni datos personales, solo apodo y progreso, una cookie de sesión, sin publicidad ni rastreadores, sin chat
// libre, y cómo descargar o borrar la cuenta desde la Zona de adultos.
// Responsable y contacto salen de la configuración del servidor (GET /healthz → privacy); si faltan, solo la cuenta
// administradora ve una nota que le pide revisarla y configurarlos.

import { h, useCss, fx } from '../core/dom.js';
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
    [['perfil', 'Sin datos personales', 'Ni correo, ni nombre real, ni teléfono. Solo un apodo inventado.'],
      ['escudo', 'Sin anuncios ni rastreadores', 'No hay publicidad, ni analítica de terceros, ni compras con dinero real.'],
      ['online', 'Sin chat libre', 'Entre jugadores solo hay emojis y frases ya preparadas.'],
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
      h('p', 'Esta página describe lo que hace el programa TriviGalaxia tal como se entrega. Antes de abrir el juego a tu alumnado o al público, ',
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
        [b('La contraseña y el código de recuperación, cifrados'), ' de forma que nadie puede leerlos (ni quien aloja el juego).'],
        [b('El progreso'), ': monedas, gemas, experiencia, nivel, trofeos, estrellas, planetas, avatares y demás colección, comodines y cofres.'],
        [b('Lo que pasa en las partidas'), ': puntuaciones, aciertos y fallos por planeta y dificultad, las preguntas falladas (para el Repaso), misiones, logros y racha de días.'],
        [b('La lista de amigos'), ' (sus apodos) y los ', b('paquetes de preguntas propios'), ' que se hayan creado.'],
        [b('Los ajustes'), ' de sonido y accesibilidad, y los de la Zona de adultos (permiso de juego online, aviso de descanso y si es una cuenta de profe).'],
        [b('Las sesiones abiertas'), ': cuándo se entró y cuándo se usó por última vez, para poder cerrarlas.'])),

    bloque('escudo', 'Qué no se guarda ni se pide',
      lista(
        ['Nombre y apellidos, correo electrónico, teléfono, dirección, fecha de nacimiento, fotos o ubicación. ', b('El juego nunca los pide.')],
        [b('Publicidad: ninguna.'), ' Tampoco hay herramientas de analítica ni rastreadores de terceros, ni se carga nada desde otras webs.'],
        [b('Pagos: ninguno.'), ' Las monedas y las gemas son del juego y solo se consiguen jugando.'],
        ['La dirección IP no se guarda en la base de datos: solo se usa un momento, en la memoria del servidor, para frenar intentos abusivos (por ejemplo, probar muchas contraseñas).']),
      p('Recomendamos que el apodo ', b('no sea el nombre real'), ' del niño o la niña. El juego rechaza apodos con palabras malsonantes.')),

    bloque('candado', 'Cookies y datos en el dispositivo',
      lista(
        [b('Una sola cookie'), ', llamada ', h('code', 'tg_session'), ': mantiene la sesión abierta hasta 30 días. Es técnica, no se puede leer desde otras webs y no sirve para rastrear.'],
        [b('Ajustes guardados en el navegador'), ' (volumen, accesibilidad, último modo elegido) para que el juego se vea igual la próxima vez.'],
        [b('Datos temporales de la pestaña'), ', como un código de recuperación recién creado que aún no se ha confirmado como guardado. Se borran al cerrar la pestaña o al confirmarlo.'],
        [b('Copia de los archivos del juego'), ' (imágenes, letras, programa) para que cargue rápido y pueda instalarse como aplicación.']),
      p('No hay cookies de publicidad ni de terceros, así que no hace falta ningún aviso de cookies para aceptarlas.')),

    bloque('online', 'Al jugar con otras personas',
      lista(
        ['Cualquier jugador puede ver el ', b('perfil de juego'), ': apodo, avatar, título, nivel, liga y trofeos, logros, estrellas y planetas. ', b('Solo sus amigos'), ' ven además la racha de días, el número de amigos, el mes en que empezó a jugar, las estadísticas de sus partidas (partidas jugadas, porcentaje de aciertos y récords) y si está conectado. Nunca hay datos personales: el juego no los pide.'],
        [b('No hay chat libre'), ': solo emojis y frases ya preparadas, con límite de frecuencia.'],
        ['Los amigos se añaden por apodo y ', b('hace falta aceptar la solicitud'), '. No pueden enviarse mensajes.'],
        ['En el ', b('Modo clase'), ', los alumnos pueden entrar como invitados con un nombre, sin crear cuenta. El informe final (el nombre con el que jugó cada alumno y sus aciertos) se guarda en la cuenta del profesor que creó la clase.'],
        ['Desde la Zona de adultos se puede limitar el juego online a ', b('solo salas con código'), ' o desactivarlo.'])),

    bloque('compartir', 'Con quién se comparten los datos',
      p(b('Con nadie.'), ' Los datos se quedan en el servidor de quien aloja esta instalación del juego. No se venden, no se ceden y no se envían a otras empresas.')),

    bloque('adultos', 'Ver, descargar o borrar los datos',
      p('Todo se hace desde ', b('Ajustes › Zona de adultos'), ', protegida con la ', b('contraseña de adultos'), ' del juego (una sola para toda esta instalación, que pone y cambia la persona adulta que la gestiona; se guarda cifrada):'),
      lista(
        [b('Descargar todos los datos'), ' de la cuenta en un archivo. Nunca incluye contraseñas ni códigos.'],
        [b('Borrar la cuenta para siempre'), ': se pide la contraseña y se elimina el perfil, el progreso, los amigos, los paquetes propios y las estadísticas. El apodo queda libre, y en las partidas antiguas de otros jugadores aparece como «Jugador eliminado».'],
        ['Cambiar la contraseña, crear un código de recuperación nuevo y ver las estadísticas de aprendizaje.'],
        ['En ', b('Cuentas'), ', la persona adulta que gestiona el juego puede ver todas las cuentas de alumno (apodo, curso, nivel, fecha de alta y última partida) y ', b('borrar las que ya no se usan'), ', con el mismo borrado completo.']),
      p('Los datos se conservan mientras exista la cuenta. Si se ha perdido el acceso (sin contraseña y sin código de recuperación), hay que escribir a la persona responsable de esta instalación.'),
      h('div.privacidad-actions',
        conSesion ? Button({ label: 'Ir a la Zona de adultos', icon: 'adultos', variant: 'secondary', onClick: () => ctx.navigate('/adultos') }) : null,
        Button({ label: 'Ayuda para familias', icon: 'ayuda', variant: 'secondary', onClick: () => ctx.navigate('/ayuda', { query: { seccion: 'familias' } }) }))),

    bloque('corazon', 'Niños y niñas',
      p('TriviGalaxia está pensado para primaria (6 a 12 años). Por eso no pide datos personales y no deja escribir mensajes libres. Aun así, recomendamos que ', b('una persona adulta acompañe la creación del jugador'), ', guarde el código de recuperación y revise la Zona de adultos.')),
  ];

  const cabecera = ScreenHeader({ title: 'Privacidad', icon: 'escudo', subtitle: 'Explicada en claro, para familias y profesorado.', back: volver });
  const el = h('section.privacidad.view--medium', cabecera, resumen, notaHost, ...secciones);
  ctx.keys({ Escape: volver });
  return { el, onShow: () => fx.stagger([...resumen.children], { step: 60 }) };
}
