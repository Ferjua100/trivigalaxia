# Panel del profe: planetas, modos, paquetes en la tienda, premios y contraseñas

Contrato entre servidor y cliente. En código: servicio `control` y rutas `/api/teacher` (servidor); `panel-profe` y
`#/panel` (cliente). En pantalla: «Panel del profe». Decisiones del dueño: los cambios valen para TODO el juego (no por
clase), y si hay varios profes comparten los mismos interruptores.

## 1. Reglas

Solo cuentas de profe (`teacher_required` 403 en todas las rutas de `/api/teacher`, comprobado en cada petición).
El servidor manda: el cliente oculta, pero cada regla se comprueba al empezar partida, comprar, crear sala, etc.

### 1.1 Interruptores de planetas
- El profe apaga y enciende cualquiera de los 36 planetas cuando quiera (los de una temporada que aún no se ha abierto no salen en el panel: docs/TEMPORADAS.md §2). **Al menos un planeta GRATIS tiene que quedar encendido**
  (409 `conflict`, `reason: 'last_free_pack'`): una cuenta nueva siempre tiene algo que jugar y el reto diario sale de ellos.
- **Apagar no quita nada**: quien lo tenía lo conserva con sus estrellas y su progreso, y todo vuelve igual al encenderlo.
- Apagado, para todos (también para el profe): no sale en Partida rápida, Contrarreloj, Supervivencia, Escalera estelar, Campaña, prueba del día,
  salas privadas, batalla rápida, modo clase ni al preparar deberes; no se vende, no es oferta del día, no sale en cofres ni
  otros premios; sus preguntas no salen en Repaso (siguen guardadas y vuelven al encenderlo).
- Desbloqueos automáticos (nivel, estrellas, días que ha venido, logro): no se conceden mientras está apagado; al encenderlo, quien cumpla el
  requisito lo recibe en su siguiente entrada o progreso (la entrada diaria, o al acabar una partida el mismo día en que se enciende).
- El alumno que lo tiene lo ve en gris: «Descansando: tu profe lo ha apagado por ahora». El que no lo tiene no lo ve. Los totales de la
  colección, las estadísticas, los logros y los informes cuentan siempre todos los planetas.
- Una cuenta nueva recibe todos los planetas gratis, también los apagados (los verá en gris hasta que se enciendan).
- **Lo que ya está en marcha se termina**: partidas individuales, salas y clases empezadas acaban con las preguntas que tenían. Los
  deberes ya mandados se pueden hacer enteros (el profe eligió esas preguntas), también si apaga la dificultad.
  Los deberes nuevos (docs/DEBERES.md §19.1), igual: también su crucigrama y sus cuentas con ese juego apagado. Unos programados con un
  planeta apagado no salen: se paran y se lo dicen a quien los programó.
- **Reto diario**: las preguntas de cada día se fijan (persistidas) la primera vez que se piden, para que todos tengan las mismas;
  un cambio del panel se nota en el reto al día siguiente.

### 1.2 Interruptores de modos y dificultades
- Modos que se apagan: `timeattack`, `survival`, `ladder` (Escalera estelar, `docs/ESCALERA.md`), `adventure`, `daily`, `review`, `quick`, `private`, `wheel` (ruleta), `torres` (Operation Royale), `birds` (Multiplica Birds), `crosswords` (el juego de crucigramas entero), `crosswords-online` (solo sus partidas online), `board` (El Gran Viaje), `tournament` (Torneo con amigos), `classics` (los juegos de mesa, todos a la vez), `cards` (solo La Última Carta), `chess` (solo el ajedrez) y `draw` (solo Dibuja y adivina). Partida
  rápida (`classic`), deberes y modo clase no se pueden apagar. Vale para todos, también para el profe.
- Dificultades que se apagan: 2, 3 y 4 (Media, Difícil, Experto). **Fácil siempre está encendida.** Una dificultad apagada no se
  puede elegir en ningún sitio (tampoco clase ni deberes nuevos). Donde la pone el juego (Automática, Supervivencia, niveles y
  jefes de Campaña, batalla rápida, reto diario, completar preguntas, los tres tramos de la Escalera estelar) se usa la **encendida
  más alta que no la supere** (en la Escalera, además, la tabla de premios es la de esa dificultad: `docs/ESCALERA.md` §4.3). Los paquetes de
  profe son la excepción: si uno solo tiene preguntas de dificultades apagadas, se usan esas antes que dejar la partida vacía.
  - Si el alumno tenía guardada en Ajustes una dificultad que se apaga, no se borra: mientras tanto juega la encendida más alta que no la supere.
  - Con una dificultad apagada en medio, la Automática no se la salta gratis: de Media a Experto (con Difícil apagada) hacen falta los
    aciertos de los dos escalones.
  - En **Repaso** tampoco salen los fallos de dificultades apagadas (siguen guardados); en los paquetes propios no se mira la dificultad.
- Apagado: no se puede empezar (403 `locked`, `reason: 'mode_off' | 'difficulty_off' | 'pack_off'`, mensaje para niños:
  «Tu profe ha apagado este modo por ahora.»). Quien esperaba en la cola de batalla rápida sale con un aviso; una sala
  privada en espera se cierra con aviso; la que ya juega termina, sin revancha. Por WebSocket el motivo es `mode_off` (en `queue` y en `room_closed`).
- A una **sala en espera** (privada o de clase) se le quitan los planetas que se apagan (si no queda ninguno, entran los gratuitos encendidos) y
  su dificultad baja a la encendida. Lo mismo al pedir la revancha.
- **El torneo** (`docs/TORNEO.md` §16): el interruptor solo apaga los torneos **con amigos**; el de clase sigue igual, como el modo clase. Apagado, no se crean ni se repiten, los que esperan se cierran con aviso
  (`mode_off`), los empezados terminan y su tarjeta no sale en «Online». A los que esperan, también a los de clase, se les quitan los planetas y las dificultades que se apagan.
- Los mensajes de §1.1 y §1.2 cambian la palabra: «…este modo…», «…este planeta…», «…esta dificultad…»; al preparar deberes o configurar una clase
  se le habla al profe («Ese planeta está apagado. Enciéndelo en el Panel del profe.»).
- **Las misiones diarias** no piden cosas imposibles: no se reparten las que necesitan un modo, planeta o dificultad apagados, y si una sin
  terminar pasa a ser imposible se cambia por otra (sin perder premios ya ganados). El premio diario no depende de la ruleta.
  Vale también para las semanales. La que está cumpliendo en la partida que tiene abierta no se le quita, y volver a encender no devuelve la cambiada.
- **Los guías** (`docs/GUIAS.md` §5.4): apagar algo no le quita a nadie el que ya tiene, y se puede seguir eligiendo. Con los crucigramas apagados no se
  avanza hacia Olmo ni Tinta; con la Campaña apagada (o con tan pocos planetas encendidos que no salen tres jefes), hacia Brasa. La tarjeta lo
  dice: «Ahora no se puede: tu profe ha apagado los crucigramas.» Quien ya lo tenía ganado lo recibe igual al entrar. Cometa, Suspiro y Tuerca siempre
  se pueden conseguir: la partida rápida, los deberes, la clase y la tienda no se apagan.

- **Preguntas con sonido** (`docs/SONIDO.md`): un solo interruptor, encendido por defecto. Apagado, no salen en ningún modo ni a nadie: planetas, paquetes de
  profe, repaso (siguen guardadas), salas, batalla, clase y deberes nuevos; vuelven al encenderlo. Mismas reglas que los demás: aviso en vivo, lo empezado y los
  deberes mandados se terminan, y el reto diario no cambia (nunca las lleva). Vale también para el profe.
  - Un paquete que sin ellas se queda con menos de 5 preguntas no se puede jugar mientras tanto (403 `locked`, `reason: 'sounds_off'`, con mensaje para alumnos o para
    profes) y sale de las salas en espera. En la tienda no se ve ni se puede comprar, y quien ya lo tiene lo ve en gris, como un paquete apagado.
  - Es aparte del ajuste de cada jugador (Ajustes → «Preguntas con sonido»), que solo le afecta a él.
- **Botón «Esta pregunta está mal»** (`docs/AVISOS.md`): un interruptor, encendido por defecto, por si se abusa de él. Apagado, los alumnos dejan de verlo al momento y el servidor no admite sus
  avisos (403 `locked`, `reason: 'reports_off'`). Los ya recibidos se quedan, y el profe puede seguir avisando, editando y apagando preguntas. No cuenta como «algo apagado» para partidas, misiones ni Repaso.
- **Emotes y frases en las partidas** (`docs/EMOTES.md` §7): un interruptor, encendido por defecto. Apagado, no se mandan en ninguna sala; los que tenga cada cual siguen en su colección y vuelven al encenderlo. No cuenta como «algo apagado» para partidas ni misiones.
- Las preguntas avisadas y las que el juego trae cambiadas después de tocarlas el profe salen con su número en el Panel y en Inicio (`notices.questionReports`).
- **Una pregunta suelta** del juego también se puede apagar o editar, desde los avisos o al verla en una partida (`docs/AVISOS.md` §5 y §6): vale para todo el juego, como lo demás. Lo empezado y los
  deberes mandados siguen con la de antes. La única excepción a «el reto no cambia hasta mañana»: si se apaga una de las del reto de hoy, entra otra en su sitio.

### 1.3 Paquetes del profe en la tienda
- **Solo los profes crean, editan, importan y duplican paquetes** (`teacher_required` en las escrituras). Un alumno que ya tuviera
  paquetes de antes los conserva: puede verlos en la lista, descargarlos y borrarlos, pero no editarlos ni jugarlos (403 `locked`,
  `reason: 'teacher_only'`). Si algún día se hace profe, vuelven a ser suyos del todo.
- **«En la tienda»**: el autor pone precio en monedas (0 = gratis, hasta `CONTROL.packPriceMax`) y lo activa. Necesita al menos
  `CONTROL.storeMinQuestions` preguntas (409 `not_enough_questions`) y que nombre y descripción pasen el filtro de palabras.
- **Encendido** = los alumnos lo ven y lo compran en la tienda, y quien lo tiene lo juega. **Apagado** = ni se ve ni se juega; quien lo
  compró lo recupera al encenderlo. El autor puede usar siempre sus paquetes en clase, deberes y sus propias partidas (desde 5 preguntas,
  aunque nunca los haya puesto en la tienda).
- Otro profe puede apagarlo o encenderlo desde el panel, y usarlo en clase, deberes y salas si está encendido, pero no editarlo,
  ver sus respuestas fuera de una vista previa de deberes, ni cambiar su precio. No hace falta comprarlo si eres profe
  (409 `already_owned`). Ponerlo en la tienda la primera vez es cosa de su autor: hasta entonces los demás profes no lo ven.
- Un paquete comprado se juega en Partida rápida, Contrarreloj, Supervivencia, Repaso y salas privadas (mezclable con planetas), y en
  la Escalera estelar si entre todo lo elegido hay 15 preguntas de cuatro opciones (`ladderCount` de cada paquete; solo con
  paquetes, la tabla de premios puede bajar: `docs/ESCALERA.md` §4.3). No
  tiene Campaña, ni sale en batalla rápida, reto diario, oferta del día, cofres ni prueba del día. Si no hay bastantes preguntas de
  la dificultad pedida se completa con las otras del paquete; si aun así faltan, la partida es más corta. En una partida solo de paquetes
  cada pregunta sale una vez: Contrarreloj y Supervivencia terminan al acabarse las preguntas.
- **El permiso se mira al empezar.** Una partida individual en marcha guarda una copia de las preguntas antes de que se edite o se borre el paquete.
  Las respuestas que lleguen después de borrarlo no dejan restos, y un fallo de una pregunta que ya no existe no va a Repaso.
- **Salas en espera**: un paquete que se apaga o se borra se quita de la sala. Si cambia quien la dirige, el encendido se queda aunque no lo
  tenga; el que está apagado (o nunca se ha publicado) solo sigue si la dirige su autor.
- **Las respuestas a paquetes de profe cuentan en `answer_stats`, en vistas y en Repaso** (también en deberes y clase), y por tanto salen en
  el Seguimiento de «Mis clases» como un tema más, con el nombre del paquete. Los consumidores que recorren planetas oficiales no
  deben romperse ni contarlos como planetas («36 planetas», logros de planetas, etc.).
  - En **Repaso** salen los de paquetes encendidos y los de paquetes que nunca han estado en la tienda (jugados en clase o en deberes), aunque el
    alumno no tenga el paquete. Los de uno apagado se esconden y vuelven al encenderlo.
  - En la ficha del alumno, «lo que más falla» no enseña preguntas de paquetes de **otro** profe (llevan la respuesta).
- Editar un paquete encendido cambia las partidas nuevas. No se puede bajar del mínimo de preguntas mientras está encendido (409
  `conflict`, `reason: 'store_min_questions'`). Cambiar el precio solo afecta a compras nuevas. Los alumnos reciben `control_changed` al encender,
  apagar, cambiar de nombre, aspecto o precio, y al borrar; no por cada pregunta que se edita.
- **Borrar un paquete vendido** (o borrar la cuenta de su autor) devuelve a cada alumno las monedas que pagó y limpia sus restos
  (repaso, vistas, estadísticas de ese paquete). La confirmación dice a cuántos alumnos afecta. Las partidas en marcha terminan. El historial de
  compras del alumno conserva la compra. No hay un aviso propio de la devolución: las monedas aparecen en su saldo.
- Si el autor deja de ser profe, sus paquetes se comportan como apagados hasta que vuelva a serlo.
- La compra es única por alumno, atómica, y usa la tabla `purchases` y el evento `purchase` como todo lo demás.

### 1.4 Monedas de premio
- Desde «Mis clases», el profe da monedas a uno, varios o todos los alumnos de una clase SUYA. Cantidad 5-`CONTROL.giftMax` y un motivo
  de una lista cerrada (sin texto libre, para no guardar datos personales): `CONTROL.giftReasons`.
- Tope por alumno y día sumando todos los profes: `CONTROL.giftPerStudentPerDay`. Si alguno se pasa, no se da a nadie y se dice a
  cuántos (409 `conflict`, `reason: 'gift_limit'`, `userIds`). Idempotente con `requestId` (doble clic no paga dos veces: devuelve lo del primer envío).
  Un alumno que ya no está en la clase: 400 `validation`, `reason: 'not_in_group'`; clase vacía: 409 `reason: 'no_students'`.
- Fuera del tope diario de monedas por jugar; no da XP, ni puntos, ni mueve misiones o logros.
- El alumno recibe un aviso con celebración: «¡Tu profe te ha dado 50 monedas! Buen trabajo». Si está conectado al momento (WS
  `gift_new`, en partida, en unos deberes o en una lección de ajedrez espera al final); si no, al entrar (`notices.gifts`). Se ve una sola vez, en cualquier dispositivo.
- El profe ve los últimos premios de la clase (quién, cuánto, motivo, día). De quien se ha ido de la clase solo queda el número (`count`).

### 1.4 bis Ayudas de crucigramas como premio
- El mismo cuadro («Dar un premio») deja elegir **Monedas** o **Ayudas de crucigramas** (linterna, llave, escoba o susurro; docs/CRUCIGRAMAS.md §6.12): de
  `CONTROL.helpMin` a `CONTROL.helpMax` por envío, con los mismos motivos, a los mismos alumnos y con el mismo `requestId`.
- Tope propio por alumno y día, sumando todos los profes: `CONTROL.helpPerStudentPerDay`. No gasta el de monedas. Todos o ninguno.
- Con los crucigramas apagados o sin contenido no se ofrecen: el cuadro es el de siempre («Dar monedas»), y la API responde 403 o 404.
- El alumno lo celebra igual (WS `help_gift_new`; al entrar, `notices.helpGifts`), junto con las monedas que tenga pendientes.

### 1.5 Contraseña nueva para un alumno
- **Qué se puede ver y qué no** (decisión del dueño: «que el profe pueda ver el usuario y la contraseña de cada alumno por si se le olvida»):
  - La que pone un adulto desde Cuentas (escrita, propuesta o creada en bloque) se puede **volver a ver**.
  - La que elige el alumno (al registrarse, en Ajustes o con su código) **no se guarda legible en ningún sitio**: puede ser la misma que usa
    fuera. Tampoco la que se cambia en Zona de adultos → Cuenta ni la de `tools/reset-password.mjs`. Las puestas antes de esta versión salen
    como «La eligió el alumno»: no hay copia.
  - En cuanto la contraseña cambia por cualquier otra vía, la copia se borra: nunca se enseña una que ya no abre.
- En **Zona de adultos → Cuentas** (exige la contraseña de adultos: así un niño que coja el ordenador del profe no puede hacerlo). Cada alumno
  tiene «Usuario», «Contraseña» (puntos y «Ver», que se oculta sola a los 30 segundos o al salir; o «La eligió el alumno») y «Poner nueva»: el adulto escribe una o pulsa «Proponer una» (fácil de leer: dos palabras y dos cifras). Mismas reglas que al
  registrarse, y sin espacios en las puntas (no se verían en la tarjeta). Al terminar se enseña, con botón de copiar.
- Cierra todas las sesiones de ese alumno (y sus sockets). Su código de recuperación sigue valiendo. Nunca sirve para cuentas de profe,
  de administración ni la propia (403 `locked`, `reason: 'protected_account'`; mismas exclusiones que el borrado).
- Desde la ficha del alumno en «Mis clases», un enlace lleva a Cuentas (`#/adultos?seccion=cuentas&alumno=<apodo>`) con ese alumno ya buscado
  y, puesta la contraseña de adultos, su contraseña a la vista o, si no se puede ver, «Contraseña nueva» abierta. Desde la pestaña Alumnos de la
  clase, «Usuarios y contraseñas» lleva a Cuentas con esa clase elegida (`&clase=<id>`).
- **Filtro por clase** (solo cuentas de profe, y solo sus clases): sale también el «nombre en clase» que puso él. El buscador mira el usuario y ese nombre.
- **Tarjetas de acceso** (con alumnos marcados, 60 como mucho): antes explica a quién se le va a cambiar la contraseña (a quien no tiene una
  visible) y a quién no, y que se cerrarán sus sesiones. Al confirmar, las crea al azar y sin repetir, y enseña una hoja A4 para recortar (8 o 10
  por página) con la dirección del juego, el usuario, la contraseña y el nombre en clase si lo hay. Repetirlo no cambia a quien ya tiene una visible.
- Las ve cualquiera que sepa la contraseña de adultos de la instalación, desde cualquier cuenta.
- Los intentos fallidos con la contraseña olvidada dejan de contar: puede entrar enseguida con la nueva.
- Quien estuviera entrando con la contraseña de antes en ese mismo momento no entra (`invalid_credentials`): no queda ninguna sesión suelta. Un
  cambio en Ajustes que ya estuviera en marcha con la de antes tampoco la pisa.
- Verlas deja una línea en el registro del servidor con cuántas, sin decir de quién. No hay un historial de quién las ha visto.
- Límites de frecuencia propios cada 10 minutos: 60 para poner una, 120 para verlas y 20 para crearlas en bloque. La contraseña no se escribe en
  logs, errores, direcciones ni eventos, y solo la devuelven la ruta de verla y la de repasar cuentas nuevas (§1.5 bis), con `no-store`.
- **Última partida**: cuenta cualquier juego (`server/lib/lastPlayed.js`): Trivial, también a medias o en clase, crucigramas, Clásicos, lecciones de
  ajedrez, Multiplica Birds, Operation Royale y cuentas de cálculo. «Última vez» en Mis clases sale de lo mismo, desde que entró en la clase. De los crucigramas
  online solo consta el que dio monedas.

### 1.5 bis Crear las cuentas de una clase
- **«Crear cuentas»** en Zona de adultos → Cuentas, y desde Mis clases («Crear sus cuentas» con la clase vacía; «Crear cuentas» en la pestaña
  Alumnos): `#/adultos?seccion=cuentas&clase=<id>&crear=1`. Solo cuentas de profe, en una clase suya y con la contraseña de adultos puesta.
- **Dos pasos**: pegar la lista (un nombre por línea, o columnas de una hoja de cálculo: se coge la de los nombres, con cabecera o
  sin ella) y repasarla. Al volver atrás no se pierde lo retocado. En el repaso se cambia el nombre, el usuario
  o la contraseña, y se quitan filas. Después se abren las tarjetas de acceso, y las cuentas quedan marcadas en la lista de su clase.
- **Nombre en clase**: lo pegado (como mucho 24 letras). **Usuario**: el nombre de pila, corto, en minúsculas y sin tildes, único en todo el juego (`lucia`,
  `lucia2`…). **Contraseña**: dos palabras cortas y dos cifras, hasta 15 letras, al azar en el servidor y distinta en cada una.
- **Avisos**: en rojo, lo que no deja seguir (nombre vacío, largo o no permitido, usuario cogido o repetido, contraseña que no vale o repetida); en
  ámbar, lo que conviene mirar (parece que lleva apellidos, nombre repetido, ya hay alguien con ese nombre en la clase). «Quitar los apellidos» lo hace
  de una vez; a dos iguales les deja la inicial. A quien ya está en la clase con ese mismo nombre no se le crea otra, y se dice.
- **Todas o ninguna**, en una sola transacción. Pulsar dos veces o repetir la petición devuelve las mismas cuentas; también si se cortó la
  conexión justo al crearlas. Cerrar la ventana a mitad no lo para: al acabar salen las tarjetas. Máximo 60 de una vez.
- Nacen con el curso de la clase (si no tiene, se pregunta), dentro de ella y con su contraseña visible como en §1.5. El alumno entra directo. Sin código de
  recuperación apuntado: se saca en Zona de adultos → Cuenta. El visto bueno para escribir mensajes lo sigue dando el profe.
- En el registro del servidor solo queda cuántas se han creado.

- **Crucigramas** (docs/CRUCIGRAMAS.md §6.8): en el panel van en su propio apartado. Apagado el juego, el interruptor de su online queda en gris y sin efecto. Al alumno que esté dentro
  se le avisa y va al inicio del Trivial (lo que tenga en marcha lo termina), y deja de salir la pantalla de elegir juego: con un solo juego se entra directo a él.

- **Operation Royale** (docs/ROYALE.md §3): `torres`. Apagado, desaparece su mundo del mapa y no se entra; la batalla que está en marcha se deja acabar. Para quitar **solo** lo de jugar en línea, y en una clase, su profe cierra la sala desde el propio juego: Zona del profesor, «En línea». Las batallas en marcha acaban, no se puede buscar rival y los clanes siguen a la vista. Para quitarlo en toda la web, `ROYALE_LINEA=0` en el servidor.
- **Multiplica Birds** (docs/BIRDS.md §3): `birds`. Apagado, desaparece su mundo del mapa y no se entra; el nivel en marcha se deja acabar y las partidas se quedan guardadas.
- **Clásicos** (docs/CLASICOS.md §2.4): un interruptor para todos, `classics`, y uno por juego, `cards`, `chess` y `draw`, también en su apartado. Un juego vale si están encendidos el suyo y el de todos. Al apagarlo, las mesas que esperan y las colas se cierran con un aviso, la que ya juega termina sin «¡Otra!», desaparece del portal y se
  esconden los logros que ya no se pueden conseguir (nadie pierde los que tiene; con solo uno de los dos apagado se quedan los de jugar o ganar a cualquier juego). La Ayuda y el portal nombran solo los encendidos. Es un juego en línea: quien tenga apagado jugar en línea no puede entrar en ninguna mesa.
  Al apagar el **ajedrez** se apagan también sus lecciones y sus retos; las partidas guardadas se quedan en la cuenta. Las lecciones y los retos no necesitan permiso para jugar en línea (docs/AJEDREZ.md §10).
  Con **«Dibuja y adivina»** apagado no se crea ni se reparte ninguna mesa. La página del profe (`#/mis-clases/:id/dibuja`) se abre igual para lo avisado y para sus listas, y los logros ya ganados se siguen viendo (docs/DIBUJA.md §12). Además, cada profe decide en su clase cuándo se juega: siempre, solo cuando abra mesas o nunca.

### 1.6 La cuenta de profe lo tiene todo abierto
Decisión del dueño: «que la cuenta de profe tenga todo desbloqueado para enseñarlo».

- **Qué se abre**: los 36 planetas y los que se añadan (los de la tienda y los que se ganan; los de temporada, desde que se abre la suya), todos los niveles y jefes de la Campaña, todos los mapas,
  zonas, crucigramas, gigantes y el nivel experto de Crucigramas (y sus fondos en los crucigramas para amigos), los guías (también Suspiro, fuera de
  temporada), los avatares, marcos, temas y títulos (también los de liga, logro, cofre y gigante). Los paquetes de otros profes en la tienda ya lo estaban (§1.3).
- **Es un permiso que se calcula, no un regalo que se guarda.** No entra nada en su inventario ni se gastan monedas, y no suben el nivel, los logros, las
  misiones, las estrellas, las coronas ni ningún contador. Vale también para las cuentas de profe que ya existían, sin migración.
- **Abierto no es hecho ni es suyo.** Su progreso se ve como es. «Planetas conseguidos», la colección («6 / 28»), el perfil público, las estadísticas, los informes, la
  exportación de datos, los cofres y las clasificaciones cuentan solo lo que ha ganado o comprado. Lo que se gane jugando (también en algo que solo tenía abierto) es
  suyo de verdad, como para cualquiera: si con las estrellas de un planeta abierto llega a las que pide otro, ese otro se lo queda.
- **No se le cobra lo que ya puede usar**: comprar un planeta, un cosmético o un guía da 409 `already_owned`, `reason: 'by_teacher'`, sin tocar las monedas. Los
  cofres, los comodines, la ruleta y las ayudas de crucigramas siguen igual: son cosas que se gastan. La prueba del día no la necesita (409 `already_owned`) y no se la gasta.
- **Apagado no es bloqueado**: lo que se apaga en el panel (§1.1 y §1.2) sigue apagado también para él. En la tienda, un planeta apagado que no es suyo de verdad no sale.
- **El calendario no cambia**: el crucigrama del día de mañana sigue siendo mañana, para todos.
- **Al activarla** (Zona de adultos) se abre todo en el momento. **Al desactivarla** vuelve a tener solo lo suyo: lo que llevara puesto sin ser suyo pasa a ser lo de
  siempre (Lumi, marco básico, tema Galaxia, título de novato) y lo cerrado da 403 otra vez, también un crucigrama que hubiera empezado como profe. La partida o el
  crucigrama que tenga en ese momento en pantalla se puede terminar (como en §1.1), y lo que hizo mientras tanto sigue hecho. Si vuelve a ser profe, encuentra a medias lo que dejó a medias.
  Una sala que ya tuviera en espera se juega con los planetas que tenía puestos, pero no admite otros que no sean suyos. (Solo se le cambia lo puesto al mover el interruptor con esta
  versión: si se vuelve a una anterior, se le quita allí y se actualiza de nuevo, basta con ponerlo y quitarlo otra vez.)
- **Los alumnos no ganan nada.** En una sala privada, un tablero o la batalla rápida valen los planetas que puede jugar quien los pone, como siempre: los que lleve
  un profe se juegan allí, y nadie se los queda. Si pasa a mandar un alumno, los que ya estaban puestos siguen («Prestado»): puede poner y quitar de los suyos y,
  si quita uno prestado, no lo puede volver a poner. Ninguna respuesta de la API ni del socket cambia para ellos.

**En el código** lo decide un solo sitio, `server/services/access.js`. Quien pregunte si algo se puede **usar** pregunta a `access` (`canPlay`, `playableIds`, `canWear`,
`opensAll`); quien **cuente** lo que tiene alguien pregunta a `packs.owns`, `inventory.ownsItem`, `guides.owns` o a las estrellas, que no saben nada de esto. Algo nuevo que se
desbloquee tiene que hacer lo mismo. Pruebas: `tests/integration/profe-abierto.test.js` y, en el navegador, `profe-abierto-navegador.test.js`.

**En la API**, lo que solo está abierto por ser profe sale con el campo de siempre en `true` (`owned`, `open`, `unlocked`), para que lo abra también una pestaña de la versión
anterior, y además con **`byTeacher: true`**. Ese campo no aparece si es suyo de verdad, ni nunca en la cuenta de un alumno. `GET /api/me` añade `openPacks` (los
planetas que puede jugar) solo a los profes; `ownedPacks` sigue siendo lo suyo.

**En las pantallas** se dice en pocos sitios, con las mismas palabras («Abierto por ser profe», `public/js/core/access.js`):
- **Panel del profe**: una línea bajo el título. **Zona de adultos → Cuenta de profe**: qué abre el interruptor y qué pasa al quitarlo. **Ayuda**: un punto en la parte de profes.
- **Tienda y colección**: un grupo propio, aparte de «Ya son tuyos» y «Los tienes», que cuentan solo lo suyo. En la tienda, pastilla «Abierto» en vez del precio, y en la ficha cómo lo
  consigue un alumno. Sin botón de comprar, tampoco en la oferta del día. **Campaña**: bajo el camino de niveles, que puede entrar en cualquiera y cómo los abren sus alumnos.
- En lo demás no hay carteles: ni candados ni «Te faltan…». Lo no hecho sigue con sus estrellas vacías y sus 0/20, y el botón de jugar propone lo primero sin hacer.
- **No se celebra que se abra**: ni al entrar por primera vez, ni al activar la cuenta, ni al terminar un crucigrama. Lo que se gana de verdad (nivel, logros, estrellas, marcos) se celebra como siempre.

- **Deberes** (`docs/DEBERES.md` §11.1): dos interruptores, los dos **apagados de salida**: **«Deberes que salen solos»** (`plans`) y **«El globo de la clase»** (`globe`). Apagados no se ven en ninguna pantalla ni en la
  Ayuda y no corre nada: programar contesta 403 `locked`, `reason: 'plans_off'`. Al apagar, los programados se quedan parados sin perderse; al encender, ninguno sale atrasado: los de cada semana esperan a su
  próximo día y los de un solo día piden otra fecha. Lo que un globo ya ha dado se queda. Mandar deberes no se puede apagar.

## 2. Constantes (`shared/constants.js` → `CONTROL`)

`switchableModes [...], switchableDifficulties [2,3,4], packPriceMax 5000, packPriceDefault 500, storeMinQuestions 10, giftMax 500,
giftPerStudentPerDay 1000, giftReasons [{ id, label }] = trabajo «Buen trabajo», esfuerzo «Mucho esfuerzo», mejora «Has mejorado
mucho», comportamiento «Buen comportamiento», ayuda «Ayudar a los demás», fiesta «¡Porque sí!»`

## 3. Datos

- `app_kv` clave `teacher:control` = JSON `{ packsOff: [id], modesOff: [id], difficultiesOff: [d], soundsOff: bool, messagesOn: bool, plansOn: bool, globeOn: bool, reportsOff: bool, emotesOff: bool, clansOff: bool, plansSince, updatedAt, updatedBy (userId), unlocksDay }`.
  `plansOn` y `globeOn` (§1.2, Deberes) nacen apagados; `plansSince` es cuándo se encendieron los programados por última vez: lo que tocaba antes no sale.
  `messagesOn` («Mensajes escritos por los alumnos», `docs/CRUCIGRAMAS.md` §12) también nace **apagado**: solo lo enciende un `true` guardado. Encenderlo no basta para escribir: cada alumno necesita además el visto bueno de su profe
  en la clase. Al encenderlo se abre la lista de quienes lo esperan.
  `clansOff` («Clanes de clase», `docs/CLAN.md` §2) cierra todos los clanes de clase a la vez. Nace sin poner: lo que nace apagado es el clan de cada clase, que crea su profe en Mis clases. No toca los de Operation Royale.
  En memoria al arrancar (sin `soundsOff`, de una versión anterior, están encendidas); ids desconocidos se ignoran (los de planetas se conservan guardados, por si el planeta vuelve; si no quedara ningún gratis
  encendido, se encienden todos los gratis). `unlocksDay`: último día en que se encendió un planeta de los que se consiguen jugando. `app_kv` `daily:questions` = `{ day, ids }` del reto (solo el día en curso).
- Migración `440_teacher_control.js` (solo añade): `custom_packs.store_price INTEGER`, `custom_packs.store_on INTEGER NOT NULL DEFAULT 0`,
  `custom_packs.store_since INTEGER`; tabla `owned_custom_packs (user_id → users CASCADE, pack_id → custom_packs CASCADE,
  price_paid, acquired_at, PK (user_id, pack_id))` con índice por pack_id; tabla `teacher_gifts (id, teacher_id → users SET NULL,
  user_id → users CASCADE, group_id → class_groups SET NULL, coins, reason, request_id, day, seen, created_at)` con los índices que hagan
  falta. Exportación y borrado de cuenta al día (la devolución de monedas va ANTES de la cascada).

- Migración `470_adult_set_passwords.js` (solo añade): tabla `adult_set_passwords (user_id PK → users CASCADE, sealed, key_id, created_at)`. `sealed` =
  AES-256-GCM (iv de 12 + etiqueta de 16 + texto cifrado), con el id de la cuenta como dato autenticado: la copia de una cuenta no vale en otra.
  Dos disparadores la borran al cambiar `users.password_hash` y al pasar a `is_teacher = 1`, sea cual sea el código que lo haga.
- Clave: `DATA_DIR/clave-contrasenas.key` (32 bytes al azar, permisos 600), se crea al arrancar si falta. **No** va en las copias de
  `tools/backup-db.mjs`. Con la clave perdida o cambiada, el estado es `unreadable` («No se puede ver»): el alumno sigue entrando igual y basta con
  ponerle otra. Protege la base copiada por separado, no a quien tenga la carpeta de datos entera; y las propuestas
  tienen pocas combinaciones (unas 138.000): quien tenga la base puede sacarlas probando contra el hash. Todo en `server/auth/visiblePasswords.js`.

- Migración `520_teacher_helps.js` (solo añade): tabla `teacher_help_gifts`, gemela de `teacher_gifts` con `help` y `amount` en vez de `coins`.

## 4. API

Errores con la forma habitual. Todo `/api/teacher` exige sesión y cuenta de profe.

- `GET /api/teacher/control` → `{ packs: [{ id, name, subject, emoji, colors, style, unlock, free, on, owners }], modes: [{ id, on }],
  difficulties: [{ d, on, locked }], sounds: bool, messages: bool, plans: bool, globe: bool, reports: bool, emotes: bool, clans: bool, storePacks: [StorePack], updatedAt, updatedBy (apodo|null) }`
- `PATCH /api/teacher/control` `{ packs?: { [id]: bool }, modes?: { [id]: bool }, difficulties?: { [d]: bool }, sounds?: bool, messages?: bool, plans?: bool, globe?: bool, reports?: bool, emotes?: bool, clans?: bool }` → lo mismo que GET. Solo toca las
  claves enviadas (dos profes a la vez no se pisan). Sin cambios = 200 sin aviso.
- `PATCH /api/teacher/store-packs/:id` `{ on }` → `{ pack: StorePack }` (cualquier profe; 404 si nunca se ha publicado).
- `PUT /api/custom-packs/:id/store` `{ on, price }` → `{ pack }` (solo el autor). Los resúmenes de `/api/custom-packs` llevan
  `store: { on, price, owners, since, canPublish, missing }`. `GET /api/custom-packs` lleva `canEdit` (false para alumnos). `DELETE /api/custom-packs/:id` → `{ ok, refunded }` (alumnos que recuperan monedas).
- `StorePack { id, packId: 'custom:N', name, description, emoji, colors, style, questionCount, questionCounts, price, on, owners, author, mine }`
- `POST /api/teacher/gifts` `{ groupId, userIds: [..] | 'all', coins, reason, requestId }` → `{ given: n, coins, total }`
- `GET /api/teacher/gifts?groupId=` → `{ gifts: [{ id, coins, reason, day, createdAt, count, students: [{ userId, username, alias }] }] }` (últimos 30, agrupados por envío)
- Con ayudas: el mismo `POST` con `{ help, amount }` en vez de `coins` → `{ given, help, amount, total }`; `GET` lleva además `helps: [{ id, help, amount, … }]`, en otra lista para que las pestañas anteriores sigan pintando las monedas
- `POST /api/me/gifts/seen` `{ ids?, helpIds? }` → `{ ok }` (del alumno)
- `POST /api/adults/accounts/:id/password` `{ newPassword }` (con `X-Adult-Token`) → `{ ok: true, username, visible }`. `GET /api/adults/accounts` marca con
  `protected: true` las que no lo admiten (la propia y las de administración; las de profe no salen) y lleva `password: 'visible' | 'own' | 'unreadable' | null` y `alias`; filtro `groupId`.
- `POST /api/adults/accounts/passwords/view` `{ userIds }` → `{ accounts: [{ id, username, alias, password }], unavailable: [{ id, reason }] }`
- `POST /api/adults/accounts/passwords` `{ userIds }` → `{ created: [id], kept: [id], failed: [{ id, reason }] }` (detalle en docs/API.md §17.2).
- `game` y `summary` de las partidas individuales llevan `teacherPacks: [{ id, name, emoji, colors, style }]`: el alumno puede jugar uno que no sale en su lista.
- **Para todos**: `GET /api/me` lleva `control: { packsOff, modesOff, difficultiesOff, soundsOff, messagesOn, plansOn, globeOn, reportsOff, emotesOff, clansOff }` y `notices.gifts: [{ id, coins, reason }]`. `GET /api/packs`
  marca cada planeta con `off: bool` (los apagados que no son tuyos no salen, salvo al profe; sin sesión no salen los apagados) y añade
  `teacherPacks: [{ ...StorePack sin owners, owned, off }]`. `GET /api/shop` añade `teacherPacks` (los encendidos + los tuyos) con `price` (número de monedas), `canAfford`,
  `state` (`owned` | `buyable`). Se compra con `POST /api/shop/buy` `{ kind: 'pack', id: 'custom:N' }`. `GET /api/online` ya devuelve solo lo usable y `options.modes.<id>` con `on`
  (`canQuick` y `canRooms` siguen siendo el permiso parental). También llevan `off`: los planetas de `GET /api/adventure`, `wheel` de `GET /api/daily`,
  `GET /api/daily-challenge`, `GET /api/review` y `review` de `GET /api/games/overview`. `GET /api/me?optional=1` sin sesión también lleva `control`.
- WebSocket: `control_changed { control }` a todos los conectados cuando cambia algo (también al encender o apagar un paquete); el cliente refresca
  sus datos. `gift_new { id, coins, reason }` al alumno.

## 5. Cliente

- **`#/panel` Panel del profe** (solo profe; un alumno que entra ve la pantalla normal de «no es para ti» y va a Inicio). A un clic desde Inicio.
  Reúne: Planetas (rejilla con interruptores, buscador, «Encender todos», aviso de que apagar no quita nada), Modos y dificultades
  (interruptores con una frase de qué cambia), Deberes (los dos de §1.2) y Paquetes en la tienda (los de todos los profes). Sin accesos a otras pantallas (lo pidió el dueño):
  Mis clases está en Inicio, Modo clase en Online, Mis paquetes en Jugar y Cuentas en la Zona de adultos. Los cambios se guardan al pulsar, con confirmación visible y vuelta atrás si falla.
- **Resto del juego**: lo apagado desaparece o sale en gris según §1.1; ninguna tarjeta, enlace, banda de «Continuar», misión o texto de ayuda
  lleva a algo apagado; una pantalla abierta cuando el profe apaga algo se actualiza sola sin romper lo que se está haciendo.
  - Los **modos** apagados no se quedan en gris: desaparecen de las listas, y debajo una línea discreta dice cuáles descansan («Descansando por
    ahora: Supervivencia y Repaso»). Quien llega por la dirección o un enlace antiguo ve «… está descansando» y a dónde ir.
  - Los **planetas** que el alumno tiene salen en gris con «Descansando»; se pueden mirar en la Campaña, no jugar.
  - Sin Batalla rápida ni Salas privadas, el alumno no ve la tarjeta «Modo clase» de Online (es para profes); el campo del código sigue.
  - Si el cambio llega durante un corte de red, la pantalla se pone al día al volver la conexión.
  - Si estaba buscando rival y el profe vuelve a encender la Batalla rápida, la cola lo dice y ofrece «Buscar rivales».
  - Los cofres no nombran la ruleta apagada ni prometen un planeta si no queda ninguno encendido por conseguir.
- **Tienda**: sección «De tu profe» con los paquetes encendidos; comprar, «¡Es tuyo!», y jugar. En Jugar se eligen junto a los planetas. Los que el
  alumno tiene y están apagados salen «Descansando». Un profe la ve como un escaparate: no compra, porque ya los tiene todos.
  Si el precio cambia mientras el alumno está comprando, se le enseña el nuevo antes de cobrar.
  En Contrarreloj y Supervivencia solo con paquetes, al acabarse las preguntas los resultados dicen «¡Las has contestado todas!».
- **Mis paquetes** (profe): precio, interruptor «En la tienda», cuántos alumnos lo tienen y qué falta para poder ponerlo. Para alumnos sin paquetes
  antiguos, todos los accesos a «Mis paquetes» desaparecen.
- **Mis clases**: «Dar un premio» («Dar monedas» si no hay crucigramas) en la clase y en la ficha; «Últimos premios» en la pestaña Alumnos. Si se corta la conexión al dar monedas, la
  elección se queda quieta y «Reintentar» manda el mismo `requestId`. El alumno ve juntos los premios que tenga pendientes, y nunca encima de una
  partida, una sala o los resultados. **Cuentas**: ver y poner contraseñas, filtro por clase, tarjetas de acceso y crear las de una clase (§1.5 y §1.5 bis; `adultos/cuentas.js`, `clave.js`, `tarjetas.js` y `nuevas.js`).
  La hoja se imprime desde una copia colgada de `<body>` que se quita al cerrarla; en la página no queda ninguna contraseña.
- Ayuda, Privacidad y textos de adultos al día (qué controla el profe, premios, paquetes del profe).
- Regla de entrada de docs/CLIENT.md §3.2: nada visible se vuelve a ocultar para animarlo.

## 6. Torneo de ajedrez

Sin interruptor propio (`docs/TORNEO-AJEDREZ.md` §5): un torneo de clase necesita `classics` y `chess`; uno con amigos, además `tournament`. Al apagar uno de ellos no se crean ni se abren torneos, la ronda empezada termina y el torneo se guarda; se lee «El ajedrez está descansando».
