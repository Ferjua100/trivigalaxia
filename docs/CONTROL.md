# Panel del profe: planetas, modos, paquetes en la tienda, premios y contraseñas

Contrato entre servidor y cliente. En código: servicio `control` y rutas `/api/teacher` (servidor); `panel-profe` y
`#/panel` (cliente). En pantalla: «Panel del profe». Decisiones del dueño: los cambios valen para TODO el juego (no por
clase), y si hay varios profes comparten los mismos interruptores.

## 1. Reglas

Solo cuentas de profe (`teacher_required` 403 en todas las rutas de `/api/teacher`, comprobado en cada petición).
El servidor manda: el cliente oculta, pero cada regla se comprueba al empezar partida, comprar, crear sala, etc.

### 1.1 Interruptores de planetas
- El profe apaga y enciende cualquiera de los 22 planetas cuando quiera. **Al menos un planeta GRATIS tiene que quedar encendido**
  (409 `conflict`, `reason: 'last_free_pack'`): una cuenta nueva siempre tiene algo que jugar y el reto diario sale de ellos.
- **Apagar no quita nada**: quien lo tenía lo conserva con sus estrellas y su progreso, y todo vuelve igual al encenderlo.
- Apagado, para todos (también para el profe): no sale en Partida rápida, Contrarreloj, Supervivencia, Campaña, prueba del día,
  salas privadas, batalla rápida, modo clase ni al preparar deberes; no se vende, no es oferta del día, no sale en cofres ni
  otros premios; sus preguntas no salen en Repaso (siguen guardadas y vuelven al encenderlo).
- Desbloqueos automáticos (nivel, estrellas, racha, logro): no se conceden mientras está apagado; al encenderlo, quien cumpla el
  requisito lo recibe en su siguiente entrada o progreso (la entrada diaria, o al acabar una partida el mismo día en que se enciende).
- El alumno que lo tiene lo ve en gris: «Descansando: tu profe lo ha apagado por ahora». El que no lo tiene no lo ve. Los totales de la
  colección, las estadísticas, los logros y los informes cuentan siempre todos los planetas.
- Una cuenta nueva recibe todos los planetas gratis, también los apagados (los verá en gris hasta que se enciendan).
- **Lo que ya está en marcha se termina**: partidas individuales, salas y clases empezadas acaban con las preguntas que tenían. Los
  deberes ya mandados se pueden hacer enteros (el profe eligió esas preguntas), también si apaga la dificultad.
- **Reto diario**: las preguntas de cada día se fijan (persistidas) la primera vez que se piden, para que todos tengan las mismas;
  un cambio del panel se nota en el reto al día siguiente.

### 1.2 Interruptores de modos y dificultades
- Modos que se apagan: `timeattack`, `survival`, `adventure`, `daily`, `review`, `quick`, `private`, `wheel` (ruleta). Partida
  rápida (`classic`), deberes y modo clase no se pueden apagar. Vale para todos, también para el profe.
- Dificultades que se apagan: 2, 3 y 4 (Media, Difícil, Experto). **Fácil siempre está encendida.** Una dificultad apagada no se
  puede elegir en ningún sitio (tampoco clase ni deberes nuevos). Donde la pone el juego (Automática, Supervivencia, niveles y
  jefes de Campaña, batalla rápida, reto diario, completar preguntas) se usa la **encendida más alta que no la supere**. Los paquetes de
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
- Los mensajes de §1.1 y §1.2 cambian la palabra: «…este modo…», «…este planeta…», «…esta dificultad…»; al preparar deberes o configurar una clase
  se le habla al profe («Ese planeta está apagado. Enciéndelo en el Panel del profe.»).
- **Las misiones diarias** no piden cosas imposibles: no se reparten las que necesitan un modo, planeta o dificultad apagados, y si una sin
  terminar pasa a ser imposible se cambia por otra (sin perder premios ya ganados). La racha diaria no depende de la ruleta.
  Vale también para las semanales. La que está cumpliendo en la partida que tiene abierta no se le quita, y volver a encender no devuelve la cambiada.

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
- Un paquete comprado se juega en Partida rápida, Contrarreloj, Supervivencia, Repaso y salas privadas (mezclable con planetas). No
  tiene Campaña, ni sale en batalla rápida, reto diario, oferta del día, cofres ni prueba del día. Si no hay bastantes preguntas de
  la dificultad pedida se completa con las otras del paquete; si aun así faltan, la partida es más corta. En una partida solo de paquetes
  cada pregunta sale una vez: Contrarreloj y Supervivencia terminan al acabarse las preguntas.
- **El permiso se mira al empezar.** Una partida individual en marcha guarda una copia de las preguntas antes de que se edite o se borre el paquete.
  Las respuestas que lleguen después de borrarlo no dejan restos, y un fallo de una pregunta que ya no existe no va a Repaso.
- **Salas en espera**: un paquete que se apaga o se borra se quita de la sala. Si cambia quien la dirige, el encendido se queda aunque no lo
  tenga; el que está apagado (o nunca se ha publicado) solo sigue si la dirige su autor.
- **Las respuestas a paquetes de profe cuentan en `answer_stats`, en vistas y en Repaso** (también en deberes y clase), y por tanto salen en
  el Seguimiento de «Mis clases» como un tema más, con el nombre del paquete. Los consumidores que recorren planetas oficiales no
  deben romperse ni contarlos como planetas («22 planetas», logros de planetas, etc.).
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
  `gift_new`, en partida espera al final); si no, al entrar (`notices.gifts`). Se ve una sola vez, en cualquier dispositivo.
- El profe ve los últimos premios de la clase (quién, cuánto, motivo, día). De quien se ha ido de la clase solo queda el número (`count`).

### 1.5 Contraseña nueva para un alumno
- En **Zona de adultos → Cuentas** (exige la contraseña de adultos: así un niño que coja el ordenador del profe no puede hacerlo). Cada alumno
  tiene «Contraseña nueva»: el adulto escribe una o pulsa «Proponer una» (fácil de leer: dos palabras y dos cifras). Mismas reglas que al
  registrarse. Se enseña una vez, con botón de copiar.
- Cierra todas las sesiones de ese alumno (y sus sockets). Su código de recuperación sigue valiendo. Nunca sirve para cuentas de profe,
  de administración ni la propia (403 `locked`, `reason: 'protected_account'`; mismas exclusiones que el borrado).
- Desde la ficha del alumno en «Mis clases», un enlace lleva a Cuentas (`#/adultos?seccion=cuentas&alumno=<apodo>`) con ese alumno ya buscado
  y, puesta la contraseña de adultos, su «Contraseña nueva» abierta.
- Los intentos fallidos con la contraseña olvidada dejan de contar: puede entrar enseguida con la nueva.
- Quien estuviera entrando con la contraseña de antes en ese mismo momento no entra (`invalid_credentials`): no queda ninguna sesión suelta.
- Límite de frecuencia propio (60 cada 10 minutos). La contraseña no se escribe en logs ni se devuelve en ninguna otra ruta.

## 2. Constantes (`shared/constants.js` → `CONTROL`)

`switchableModes [...], switchableDifficulties [2,3,4], packPriceMax 5000, packPriceDefault 500, storeMinQuestions 10, giftMax 500,
giftPerStudentPerDay 1000, giftReasons [{ id, label }] = trabajo «Buen trabajo», esfuerzo «Mucho esfuerzo», mejora «Has mejorado
mucho», comportamiento «Buen comportamiento», ayuda «Ayudar a los demás», fiesta «¡Porque sí!»`

## 3. Datos

- `app_kv` clave `teacher:control` = JSON `{ packsOff: [id], modesOff: [id], difficultiesOff: [d], updatedAt, updatedBy (userId), unlocksDay }`.
  En memoria al arrancar; ids desconocidos se ignoran (los de planetas se conservan guardados, por si el planeta vuelve; si no quedara ningún gratis
  encendido, se encienden todos los gratis). `unlocksDay`: último día en que se encendió un planeta de los que se consiguen jugando. `app_kv` `daily:questions` = `{ day, ids }` del reto (solo el día en curso).
- Migración `440_teacher_control.js` (solo añade): `custom_packs.store_price INTEGER`, `custom_packs.store_on INTEGER NOT NULL DEFAULT 0`,
  `custom_packs.store_since INTEGER`; tabla `owned_custom_packs (user_id → users CASCADE, pack_id → custom_packs CASCADE,
  price_paid, acquired_at, PK (user_id, pack_id))` con índice por pack_id; tabla `teacher_gifts (id, teacher_id → users SET NULL,
  user_id → users CASCADE, group_id → class_groups SET NULL, coins, reason, request_id, day, seen, created_at)` con los índices que hagan
  falta. Exportación y borrado de cuenta al día (la devolución de monedas va ANTES de la cascada).

## 4. API

Errores con la forma habitual. Todo `/api/teacher` exige sesión y cuenta de profe.

- `GET /api/teacher/control` → `{ packs: [{ id, name, subject, emoji, colors, style, unlock, free, on, owners }], modes: [{ id, on }],
  difficulties: [{ d, on, locked }], storePacks: [StorePack], updatedAt, updatedBy (apodo|null) }`
- `PATCH /api/teacher/control` `{ packs?: { [id]: bool }, modes?: { [id]: bool }, difficulties?: { [d]: bool } }` → lo mismo que GET. Solo toca las
  claves enviadas (dos profes a la vez no se pisan). Sin cambios = 200 sin aviso.
- `PATCH /api/teacher/store-packs/:id` `{ on }` → `{ pack: StorePack }` (cualquier profe; 404 si nunca se ha publicado).
- `PUT /api/custom-packs/:id/store` `{ on, price }` → `{ pack }` (solo el autor). Los resúmenes de `/api/custom-packs` llevan
  `store: { on, price, owners, since, canPublish, missing }`. `GET /api/custom-packs` lleva `canEdit` (false para alumnos). `DELETE /api/custom-packs/:id` → `{ ok, refunded }` (alumnos que recuperan monedas).
- `StorePack { id, packId: 'custom:N', name, description, emoji, colors, style, questionCount, questionCounts, price, on, owners, author, mine }`
- `POST /api/teacher/gifts` `{ groupId, userIds: [..] | 'all', coins, reason, requestId }` → `{ given: n, coins, total }`
- `GET /api/teacher/gifts?groupId=` → `{ gifts: [{ id, coins, reason, day, createdAt, count, students: [{ userId, username, alias }] }] }` (últimos 30, agrupados por envío)
- `POST /api/me/gifts/seen` `{ ids }` → `{ ok }` (del alumno)
- `POST /api/adults/accounts/:id/password` `{ newPassword }` (con `X-Adult-Token`) → `{ ok: true, username }`. `GET /api/adults/accounts` marca con
  `protected: true` las que no lo admiten (la propia y las de administración; las de profe no salen).
- `game` y `summary` de las partidas individuales llevan `teacherPacks: [{ id, name, emoji, colors, style }]`: el alumno puede jugar uno que no sale en su lista.
- **Para todos**: `GET /api/me` lleva `control: { packsOff, modesOff, difficultiesOff }` y `notices.gifts: [{ id, coins, reason }]`. `GET /api/packs`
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
  (interruptores con una frase de qué cambia) y Paquetes en la tienda (los de todos los profes). Sin accesos a otras pantallas (lo pidió el dueño):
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
- **Mis clases**: «Dar monedas» en la clase y en la ficha; «Últimos premios» en la pestaña Alumnos. Si se corta la conexión al dar monedas, la
  elección se queda quieta y «Reintentar» manda el mismo `requestId`. El alumno ve juntos los premios que tenga pendientes, y nunca encima de una
  partida, una sala o los resultados. **Cuentas**: «Contraseña nueva».
- Ayuda, Privacidad y textos de adultos al día (qué controla el profe, premios, paquetes del profe).
- Regla de entrada de docs/CLIENT.md §3.2: nada visible se vuelve a ocultar para animarlo.
