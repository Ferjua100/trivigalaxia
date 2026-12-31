# Dibuja y adivina: el contrato

El tercer juego de **Clásicos**: el de siempre de dibujar y adivinar por equipos, cada cual en su ordenador, sobre la base común de mesas (`docs/CLASICOS.md`, aquí **CL**; el ajedrez, `docs/AJEDREZ.md`, **AJ**). Lo que no diga este documento es como en CL. En reglas, números y frases manda el código de `shared/clasicos/dibuja/`.
Tres ideas mandan: **se juega como en casa · la palabra no sale del servidor antes de tiempo · solo con la gente de tu clase**.
Lo primero que tiene que salir bien: **19 personas de 3.º (8-9 años), cada una en un portátil sin ratón con un hueco de 1366×657, y su profe en otro ordenador**. Lo demás va detrás.
Las reglas, la tinta, las palabras, las piezas de las pantallas y todo el servidor están hechos y probados; falta unir las pantallas (§1). `D/` es la carpeta de trabajo de la construcción: no está en el proyecto.

## 1. De dónde se parte

| Qué | Dónde | Cómo está |
|---|---|---|
| Reglas, opciones y frases | `shared/clasicos/dibuja/{reglas,opciones}.js` | hechas |
| La tinta | `shared/clasicos/dibuja/{tinta,relleno,laminas}.js` | hecha |
| Las palabras, y quién dice si es esa | `content/dibuja/*.json`, `shared/clasicos/dibuja/{adivinar,mazos}.js`, `tools/validar-dibuja.mjs` | hechas: 1.802 de siempre, 387 de clase y 666 en inglés |
| Dibujar y mirar | `public/js/views/dibuja/{lienzo,lamina,pintor,pulso,formas,red}.js`, `css/views/dibuja-lienzo.css`, `art/clasicos/dibuja-utiles.js` | hecho, en Chromium y en el motor de Safari |
| Las piezas de las pantallas | `public/js/views/dibuja/{piezas,opciones,fuera,profe}.js`, `css/views/dibuja{,-arte,-fuera,-profe}.css`, `art/clasicos/dibuja{,-camino,-marcos}.js` | hechas, con datos puestos a mano: sin red |
| Base, adaptador, puerta de clase, profe, tinta en el servidor, listas del profe, premios y migración | `D/pruebas/contrato/base.diff`; para la próxima salida, `base-salida14.diff` | hechos y probados en una copia (§18) |
| Una clase de robots que juega sola, y un mensaje de verdad de cada situación | `tests/dibuja-robots.mjs`, `tests/fixtures/dibuja-ejemplos.js`: en los dos `.diff` | hechos |
| El menú de Clásicos con tres juegos | en los dos `.diff` | hecho |
| Cómo se juega | `D/plan/JUEGO.md` | el diseño. Si no coincide con esto, manda esto |
| Cómo se ve | `D/capturas/`, `D/maquetas/` | **aprobado por el dueño**: aspecto, reparto, tres maneras, cuadrícula del profe, galería y fichas no se rehacen |

**Falta**: unir las pantallas a la red · las pantallas de las capturas 13 a 13f, que tienen pieza y captura pero no red · los sonidos.

**En qué cambia este contrato lo que decía `JUEGO.md`**: «En voz alta» entra en la primera versión · «Lo mejor de la partida» es de toda la mesa y con nombres, como en la lámina aprobada · los equipos se ven y se cambian en la espera · la tarjeta tapada se enseña con un clic o con Espacio, sin mantener nada pulsado · el profe reparte por su canal de mesas (CL §18 lo preveía por REST) · en una mesa repartida solo entra quien ha puesto el profe, y empieza él · las listas del profe las elige solo él · para cobrar hacen falta 3 dibujos, no 4 jugadas · el medio segundo de cortesía por la red vale también en «¡Todos a la vez!».

### 1.1 Qué entra

| | |
|---|---|
| **Primera versión** | Por equipos (4 a 12 personas, 2 a 4 equipos), que es **la** manera · Todos contra todos (3 a 8) · A dúo (2) · escribiendo o en voz alta · palabras de siempre, de clase, en inglés y de una lista del profe · repartir la clase en mesas, verlas todas y mandar en ellas · galería a cámara rápida · avisar |
| **Después** (§19) | toda la clase con la pizarra · elegir entre cuatro · guardar un dibujo · entrar a mitad |
| **Nunca** | desconocidos, partida rápida, bots, chat, votar dibujos, puestos, y una máquina que diga si un dibujo está bien |

## 2. La base: qué se añade y qué no

Las cartas y el ajedrez se comportan igual: sus pruebas pasan sin tocar una (§18). Lo de clase, tinta y profe solo lo usa el juego que lo pide en `EXTRAS`.

### 2.1 Se añade (`base.diff`)

Los números de línea son los de la rama `dibuja`. Si algún trozo no entra, se pone a mano siguiendo la tabla, y mandan las pruebas de las dos partes.

| `server/realtime/` | Cambio | Por qué |
|---|---|---|
| `tables-lib/engine.js:30, :391` | `before` (el estado de la partida anterior) y `given` (lo que el juego prepara fuera) llegan a `create()` | la revancha no repite palabras, y las tarjetas las pone el servidor |
| `:83-88, :236` | `setClock` admite `lag`: los 500 ms de cortesía por la red también cuando no es el turno de nadie | en «¡Todos a la vez!» contesta todo el mundo |
| `:121-133, :220-224` | `stop()` y `go()`: la partida parada por el profe (`t.stopped`). No sigue sola aunque la gente se vaya y vuelva, no cuenta como mesa vacía, y se suelta a los 10 minutos (`stopMaxMs`) | «¡Mirad al profe!» |
| `:170` | la alarma no se olvida si el juego dice `next.alarm` | la última vuelta |
| `:336` | `command(fn)`: una orden sin turno ni pausa | lo que manda el profe |
| `tables-lib/hub.js:184` | `hub.extra(mesa, qué, …)`: lo que cada juego decide (§2.2) | que la base no sepa de clases ni de palabras |
| `:149` | una mesa repartida que espera no se cierra por estar vacía | su gente está llegando |
| `:189-202, :298-308` | la mesa lleva `group` y `sign` (el dibujo que la nombra) si el juego los da | §7 |
| `:324, :345-350, :610-616` | `gate` al entrar, mirar, volver y reconectar; `groupChanged(clase)` al cambiar quién está en ella; `classPlay(clase)` al cambiar cuándo se juega | la puerta no se mira una sola vez |
| `:382-393, :475` | en las mesas que reparte el profe, él empieza, cambia opciones y echa (`tb_class_do`, sin sentarse, o desde la mesa si se sienta); nadie más | §8.4 |
| `:424, :452-456, :535, :553` | `mute`, `given`, lo pillado en secreto y `ended` | §2.2 |
| `:479` | `fits(config, personas)` del adaptador; `not_enough_players` lleva `details { field, patch, button }` | se dice por qué y qué botón lo arregla |
| `:494` | en las mesas que reparte el profe, si quienes quieren otra no caben, se pasa a la manera en que sí | a dos que juegan a dúo les llega una tercera persona tarde |
| `:501-519` | la revancha mira otra vez si se puede jugar, y `rematch(config, personas)`. Con `stay`, la revancha es de toda la mesa (§6.1) | si ya no hay para equipos, se sigue de otra manera; y nadie se queda fuera por estar mirando la galería |
| `:652-654` | `roomInfo(código, quién)`, `openIn(clase)`, `placeOf(quién, clase)`, `byGame(partida)`, `stopRoom(mesa, motivo)` | §7 y §8 |
| `tables-lib/{teacher,ink}.js` | nuevos: el profe y sus mesas (§8), y la tinta (§5.3) | |
| `tables-lib/games/{draw,draw-extras}.js` | nuevos: el adaptador (§3) y los extras (§2.2) | |
| `tables-lib/{games,views,invites,errors}.js` | alta de `draw`; `person` y `room` de los extras en `tb_room`; `called` en `tb_session`; `gate` al invitar; los errores de clase, 403 | §4 |
| `classics.js:49, :58, :75, :82, :121, :140-143` | `tb_create` con `group`; quien prueba códigos de otra clase gasta el mismo tope que quien prueba códigos que no existen; `tb_me`, `tb_tell`, `tb_class`, `tb_class_do`; una jugada pasa antes por `move`; la tinta | §4 |

| Fuera de las mesas | Cambio |
|---|---|
| `shared/clasicos/online.js:26, :36-41, :111-120, :159` | `CLASSIC_GAMES.draw`, mensajes, errores, motivos y `stopMaxMs` |
| `shared/clasicos/{premios,version}.js`, `shared/constants.js:257` | `PRIZES.draw`, `UNPAID.fewDraw` · `TABLES_CLIENT = 3` · `draw` en `switchableModes` |
| `server/services/classics.js:43, :73-137, :202` | «de verdad» son 3 dibujos en este juego; una moneda y un punto por palabra; a dúo, el rival es siempre la otra persona; `noteSecret` (§11) |
| `server/services/groups.js:140, :189, :197, :280`, `accountData.js:217` | cambia quién está en una clase, o se borra: `tableRooms.groupChanged()` |
| `server/services/accountData.js:15, :110`, `server/lib/dbCopy.js:101` | lo avisado no va en la descarga ni en las copias (§9.4) |
| `server/routes/online.js:90` | un código de otra clase no cuenta nada de esa mesa |
| `public/js/online/tables-client.js`, `views/clasicos/comun.js:54`, `views/dibuja/red.js` | `create(…, { group })`, `me`, `tell`, `look`, `teach` y sus avisos · `openRoom` con `game` · `eyeOf`, para mirar varias mesas a la vez |
| `public/js/views/clasicos.js` | el menú con tres juegos |
| `tests/mesas-kit.js:89, :97` | `extras`, para probar un juego sin lo suyo |
| `tests/unit/clasicos-contrato.test.js:21, :34`, `clasicos-portal.test.js:102`, `clasicos-portal-navegador.test.js:117, :124`, `integration/clasicos-profe.test.js:92` | leen también este documento; la versión 3; un juego más en la lista, y uno menos en «Próximamente» |

La rama de los emotes ya está junta: lo de `mute` (§2.2) vale igual para los dibujos animados, los emojis y las frases.

### 2.2 Lo de este juego que no es una regla (`EXTRAS.draw`, en `draw-extras.js`)

Todo es opcional: el juego que no lo tiene sigue como siempre.

| Gancho | Cuándo | Qué hace aquí |
|---|---|---|
| `open(hub, quién, lo pedido)` | al crear | de qué clase es la mesa, y su dibujo |
| `check(hub, mesa, config, { by, before })` | al crear, al cambiar opciones y al repartir | una lista solo la pone el profe de esa clase, y de las suyas |
| `gate(hub, mesa, quién, cómo)` | al entrar, mirar, invitar (`'invite'`), volver y reconectar (`'back'`) | §7 |
| `boss(hub, mesa, quién)` | empezar, echar y cambiar opciones en una mesa repartida | ¿es el profe de esa clase? |
| `start(hub, mesa)` | al empezar, en cada «¡Otra!» y al cambiar el permiso de la clase | si ahora se puede jugar |
| `info(hub, mesa, quién, info)` | al preguntar por un código | a quien no es de la clase, solo `closed: 'other_class'` o `'login'` |
| `seat`, `given` | al empezar | curso, cómo contesta, si dibuja, su equipo; y las tarjetas |
| `move(hub, mesa, persona, jugada)` | antes de cada jugada | juzga el intento: lo decide **el servidor**; uno por segundo |
| `mute(hub, mesa, persona)` → `{ solo, why }` o `null` | antes de cada emote o frase, y en cada `tb_room` (`you.moment.solo`, docs/EMOTES.md §8) | quien dibuja o sabe la palabra (la ha visto, la ha acertado o la ha pillado en secreto), ninguno (`'nada'`); mirando la tarjeta, dibujando, al enseñar, en la galería y en el final, solo los amables (`'animos'`) |
| `me`, `tell` | `tb_me`, `tb_tell` | lo que cada cual elige en la espera; avisar |
| `person`, `room` | en cada `tb_room` | el equipo en la espera; `draw` (§4.4) |
| `ended` | al acabar | la cuenta de palabras de la clase, sin nombres |

### 2.3 No se añade

Ni cola, ni bots, ni partida rápida (`variants: []`: `tb_queue { game: 'draw' }` contesta `validation`). Ni rutas `/clasicos…` nuevas (`clasicos-contrato` las cuenta). Ni una tabla de partidas: valen `classic_games` y `classic_saved_tables`. Ni la tinta dentro de `tb_room` o del estado. Ni más de 10 personas mirando por mesa.

### 2.4 Lo que falta tocar en archivos que ya existen

Líneas de `dibuja` | de la próxima salida (`salida-14`). El ancla es el texto, no el número. La letra es la parte que lo hace (§17).

| Archivo | Línea | Qué | |
|---|---|---|---|
| `public/js/core/routes.js` | 60 \| 60 | `['/mis-clases/:id/dibuja', 'mis-clases', { title: 'Dibuja y adivina', chrome: 'hub', nav: 'inicio', game: 'trivia' }]`. `trivia`, como todo «Mis clases»: con los Clásicos apagados, el profe tiene que poder mirar los avisos | 0 |
| `public/js/views/clasicos-crear.js` | 19 \| 19 | `draw` abre `./dibuja/crear.js` | C |
| `public/js/views/clasicos-cola.js` | 28 \| 28 | sin cola: `/clasicos/dibuja/rapida` va a crear | C |
| `public/js/views/clasicos-sala.js` | 20, 40, 73, 111, 127, 216 | `GAMES.draw`; `tell`, `me` y `ws` a la mesa; sin música con `quiet`; títulos de `class` y `teacher`; los cinco errores de clase; el aviso de salir (§14.1) | C |
| `public/js/views/clasicos/comun.js` | 45, 54, 105 \| 46, 55, 110 | `enterError`, `openRoom` con `group`, `openInvite` solo con la gente de esa clase | C |
| `public/js/online/clasicos-global.js` | 75, 78 \| 85, 88 | «Te guardamos el sitio y las cartas» es de cartas; la banda «Tu mesa» (§8.2) | C |
| `public/js/views/unirse.js` | 27, 35, 147, 155, 162 | nombre, dibujo y lo que se dice de una mesa de otra clase | C |
| `public/js/views/juegos.js` | 29 | Clásicos ya son tres | C |
| `public/js/views/ayuda.js`, `ayuda/clasicos.js` | 64, 168, 325 \| 64, 168, 332; 7-12 | su apartado, en `ayuda/dibuja.js` | C |
| `public/css/views/clasicos.css`, `ajedrez.css` | 12; 26 | en Safari, caras ovaladas (`min-height: 0; height: auto`); el tablero tapa «Ajedrez» en «¿A qué jugáis?» | C |
| `public/js/views/mis-clases.js` | 12-18 \| 15-24 | la dirección nueva, antes de la de la clase | B |
| `public/js/views/mis-clases/profe-clase.js` | 41 \| 42 | «Dibuja y adivina», junto a «Partida en directo», con los avisos sin mirar (`notes` de `GET /draw/groups/:id`). Con el juego apagado, solo si hay alguno | B |
| `public/js/views/mis-clases/profe-seguimiento.js` | 7, 35, 57 | `DrawSection` | B |
| `public/js/views/panel-profe.js` | 45, 53 \| 47, 55 | el interruptor | B |
| `public/js/views/logros.js` | 44, 48 | la categoría, y ocultarla con el juego apagado | B |
| `public/js/views/privacidad.js`, `perfil/clasicos.js` | 69 \| 88; 7 | §9.4; tres casillas | B |
| `public/js/art/avatars.js` | 1138, 1197 | el marco «A lápiz» | B |
| `public/css/base.css` | 34 | `overscroll-behavior: none` durante la partida: con dos dedos en el panel táctil se volvía a la página anterior | D |
| `public/css/views/dibuja-lienzo.css` | 11 | `.li-marco > .li-hoja`: `height: auto; max-height: 100%; aspect-ratio: 4 / 3` | D |
| `server/services/classics.js` | 240 \| 244 | `records()` da `draw: { games, guessed, understood }` | A |
| `server/data/achievements.js`, `shared/catalog.js` | 31, 112, 214 \| 32, 114, 216; 119, 184 | §11.3 | A |
| `shared/version.js` | 4 | la versión de las vistas (§16) | cierre |


## 3. El juego y su adaptador

### 3.1 Un turno, y lo que se elige

Le toca a un equipo. La casilla dice el tipo de palabra. Una persona, distinta cada vez, mira su tarjeta tapada (10 s) y tiene un minuto para dibujar. Los de su equipo adivinan a la vez y vale el primer acierto. **Si aciertan**, tiran el dado, avanzan y siguen con otra persona. **Si no**, se enseña cuál era y le toca al equipo siguiente. Una de cada tres casillas, la salida y el marco son «¡Todos a la vez!»: dibuja alguien de cada equipo la misma palabra, y avanza el que acierta antes. Gana quien llega al marco y acierta una más.

| Opción (`DrawConfig`) | De salida | Vale |
|---|---|---|
| `mode` | `teams` | `teams` 4-12 · `all` 3-8 · `duo` 2 |
| `teams` | `auto` | `auto` (2; con 9 o más personas, 3) · 2 · 3 · 4 |
| `length` | `normal` | `short` · `normal` · `long`: 12, 27 o 36 casillas con dos equipos |
| `together` | `some` | `some` · `always` («¡Todos a la vez!» en todas) |
| `help` | `auto` | `auto` (fichas y pistas solo en 1.º y 2.º) · `on` · `off` |
| `pace` | `normal` | `normal` (un minuto; «con calma» si hay alguien de 1.º o 2.º, salvo con `help: 'off'`: `paceFor`) · `calm` (90 s) |
| `words`, `topics`, `grade` | `fun`, `[]`, `null` | `fun` · `class`, hasta 6 materias y el curso (`null`: el más bajo de la mesa, sin contar a un profe) |
| `english` | `off` | `off` · `both` (vale contestar en los dos idiomas) · `only` |
| `list` | `null` | una lista del profe: solo la pone él (§10) |
| `minutes` | `null` | última vuelta a los 5, 10, 15, 20 o 25 minutos |
| `answer` | `write` | `write` · `voice` (no en `all`) |
| `watch` | `true` | si la gente de la clase puede mirar |

`mergeConfig` valida y no cambia nada si algo falla; `fits`, `modeFor`, `teamsFor`, `advice` y `describe` dicen qué va con cuánta gente y con qué palabras. Con esto, 19 personas son cuatro mesas de 5, 5, 5 y 4 (`tablesFor`), todas con dos equipos.

### 3.2 El adaptador (`tables-lib/games/draw.js`)

Une las reglas con la base (CL §5.1) y no decide nada: ni reloj, ni palabras, ni clases. `client: 3`, asientos `{ min: 2, usual: 4, max: según la manera }`, `clock: 'turn'`.
- **Todas las jugadas van sueltas** (`LOOSE`): no miran `turnSeq`, porque adivina quien no tiene el turno. Cada una lleva `n`, el número del dibujo; si llega tarde contesta `late` y no pasa nada.
- `anytime`: `draws` y `how` valen también con la mesa en pausa.
- **`guess` e `ink` solo valen con la marca del servidor** (`SERVER`, un `Symbol`: no cabe en un mensaje). La pone `draw-extras.js` tras juzgar, e `ink.js` con la primera raya. Sin ella, `validation`.
- `orders`: `halt`, `pencil` y `bell`, lo que manda el profe. `sheetOf(estado, lámina)`: de qué palabra es una lámina que se avisa.
- `stay: true`: la revancha es de toda la mesa (§6.1).
- `ink`: `draws`, `sees` y `first` (§5.3). Un juego sin `ink` no gasta nada.
- `alarmAt`: cuándo suena la última vuelta. Al sonar se acaba el dibujo que hay y cada equipo juega una vez más; si empatan arriba, un «¡Todos a la vez!» entre ellos. Sin equipos, un dibujo más, y si acaban de empezar, los que falten para tres.
- **Quién cabe al empezar**: si quienes están sentados no caben en la manera elegida, juegan los que están conectados; a quien se le ha ido la conexión se le guarda el sitio, mira y entra en la siguiente (`hub.start`, `waits`).
- `rematch(config, personas)`: si para esa manera no llega, la que va con quienes son. Los equipos salen otra vez a suertes, y la partida empieza por las palabras que no han salido en esa mesa (`before.seen`, 120).

### 3.3 «En voz alta»

El equipo lo dice y **nadie escribe**. Solo por equipos y a dúo, y solo si están juntos: la opción lo dice («Solo si estáis juntos»). Quien dibuja toca **«¡La tienen!»** cuando la oye.
- `claim { n }` pide que haya al menos una raya. El minuto no se para y hay **3 segundos para deshacer** (`undo { n }`): se ven en el botón, que pasa a decir «Deshacer». Pasados, el equipo ha acertado.
- Si se acaba el minuto con una pendiente, vale: la tenían antes. En «¡Todos a la vez!», la primera; si la deshace, la siguiente.
- A dúo no hay que esperar: sale otra palabra al momento, y `undo` quita la anterior durante esos 3 segundos.
- `guess` contesta `not_now`. No hay fichas, pistas ni «lo que han dicho». En el final, «A la primera» no sale: el juego no ha oído cuántas dijeron.
- Aquí decide una persona, no el servidor. Por eso no suma la moneda por palabra ni los logros de palabras (§11).

### 3.4 Las palabras, solo en el servidor

`services/draw/palabras.js` lee el banco una vez, **al arrancar** (medio segundo de procesador y 14 MB), nunca con partidas en marcha. `content/` no se sirve; en `shared/` y en `public/` no hay ni una palabra del banco (`dibuja-palabras.test.js` comprueba parte de ello). Al empezar se preparan hasta 20 tarjetas por tipo, 60 si solo hay uno.

**Adivinar**: `act { type: 'guess', n, text }`, hasta 60 letras. El servidor compara (`judge`, con el filtro de palabrotas del proyecto) y contesta en el mismo mensaje.

| `verdict` | `why` | Lo que lee quien lo dice |
|---|---|---|
| `right` | `same` · `sound` · `typo` | «¡Sí! Era PARAGUAS». Con una falta de ortografía vale, y se enseña bien escrita |
| `near` | `close` · `spelling` · `extra` | «¡Caliente! Estás muy cerca.» · «¡Casi! Mira bien las letras.» · «¡Casi! Sobra algo.» |
| `part` | `part` | «¡Vas bien! Falta algo.» |
| `lang` | `lang` | «¡Casi! Ahora, en inglés.» |
| `no` | `no` | nada: el cuadro se vacía y se sigue |

**Lo que ven los demás**: la palabra **del banco** que ha dicho, nunca lo tecleado (`guess { seat, word }`), doce por persona y dibujo. Si lo escrito no es del banco, si es un insulto de los que callan, si acerca a la buena en «Todos contra todos» o si es la buena en el otro idioma: «LEO lo está intentando» (`try`), una vez. En «¡Todos a la vez!», solo su equipo.

### 3.5 Si alguien falta

| Pasa | Y entonces |
|---|---|
| Quien mira su tarjeta se cae | se le espera 15 s; luego dibuja otra persona, con otra palabra |
| Se cae dibujando | se le espera hasta que acabe el minuto; al volver sigue por donde iba |
| Le quitan el lápiz, o se va | dibuja otra persona de su equipo, en una hoja nueva. **La de antes no se pierde**: se aparta (`aside`, hasta 6). La mesa ya no la ve, pero el profe sí, y se puede avisar de ella hasta que acabe la partida |
| 20 s sin una sola raya | dibuja otra persona de su equipo; la segunda vez, pasa el turno. En «¡Todos a la vez!», sigue la misma palabra otra persona del equipo |
| Dos turnos sin tocar nada | descansa. Vuelve con cualquier gesto. **Dibujar cuenta**: cada lote de tinta lo dice (`engine.here`) |
| Un equipo se queda con una persona | se le espera dos turnos. Luego se pasa alguien del equipo más grande si tiene tres o más; si no, se junta con el que va último |
| Ya no hay gente para dos equipos | siguen todos juntos hasta el marco. No gana nadie: «¡Al marco, y todos juntos!» |
| Se va un equipo entero y queda uno | gana el que queda |
| Alguien toca «Prefiero adivinar» (`draws`) | no se le da el lápiz. Solo lo ve quien lo ha pedido. Si a un equipo no le queda nadie que quiera, le toca a quien haga más que no dibuja; en todos contra todos, si no quiere nadie, les toca igual |

### 3.6 El final

`final` lleva `at` (dónde ha quedado cada equipo), `best` y `moments` (CL §4.5), y `state.log` los dibujos, para la galería.
- **«Lo mejor de la partida»** (`best`): hasta cuatro, cada una de una persona distinta, con su nombre, siempre buena y siempre verdad (`BEST`). Si ninguna es de quien mira, su pantalla cambia la última por la primera de **sus** `moments`: nadie se queda sin la suya.
- Nunca se dice quién ha quedado detrás, ni segundo ni último. En «Todos contra todos» cada cual ve sus puntos.
- **Galería**: cada dibujo se vuelve a hacer a cámara rápida. No dice de quién es; a ti, «El tuyo» (`log[].mine`). El que ha parado el profe no sale; el borrado queda en blanco y no se enseña. Pie, por este orden: «¡Qué difícil!» si no se acertó · «¡Todos a la vez!» · «En 9 segundos», con 10 o menos · «A la primera», «A la segunda»…


## 4. Mensajes

Los de CL §4, y estos. Todos llevan `rid` y se repiten sin hacer dos veces lo mismo, menos los de tinta (§5.3).

### 4.1 Nuevos

| Mensaje | Quién | Qué lleva | Contesta |
|---|---|---|---|
| `tb_create` | una persona | `{ game: 'draw', config, group }`. `group`, obligatorio si está en más de una clase | `tb_room` |
| `tb_me` | en la espera o el final | `{ team: 0-3\|null, draws: sí o no, how: 'tiles'\|'write'\|null }`, lo que cambie | `tb_room` |
| `tb_tell` | en la mesa, sentada o mirando | `{ sheet }`: «Este dibujo no está bien» | `tb_did { ok }`, o `{ ok: false, why: 'enough' }` |
| `tb_class` | el profe | `{ group }` para ver sus mesas; `null`, para dejar de verlas | `tb_class_all`, y luego `tb_class_one` |
| `tb_class_do` | el profe | `{ group, code?, do, … }` (§8.4) | `tb_did` |
| `tb_called` | servidor | `{ now, called: { code, sign } }`: «Tu mesa». Se repite en `tb_session.called` mientras no entre | |
| `tb_class_all`, `tb_class_one` | servidor, solo al profe | §8.3 | |
| `tb_ink`, `tb_inked`, `tb_ink_get` | §5.3 | la tinta | |

`tb_invite`, `tb_join`, `tb_watch`, `tb_resume`, `tb_config`, `tb_kick`, `tb_start`, `tb_again`, `tb_emote`, `tb_mute`, `tb_here`, `tb_finish` y `tb_leave`, los de siempre, con la puerta de §7.

### 4.2 Jugadas (`tb_act { move: { type, n, … } }`)

| `type` | Quién y cuándo | Qué hace | Contesta (`tb_did`) |
|---|---|---|---|
| `ready` | quien dibuja, mirando la tarjeta | «¡A dibujar!». En «¡Todos a la vez!» se espera a que estén | `ok` |
| `change` | lo mismo, una vez por dibujo | otra palabra del mismo tipo, y otra vez el tiempo de mirarla | `ok`; ya cambiada, `not_now` |
| `guess { text }` | quien puede adivinar | §3.4 | `ok, verdict, why` · `ok: false, why: 'fast', wait` si va demasiado seguido |
| `roll` | cualquiera del equipo que ha acertado | tira el dado. Si nadie lo toca en 5 s, se tira solo | `ok` |
| `pass` | a dúo, quien dibuja | «Paso, otra». Sin una raya, ni se apunta; con algo pintado sale en la galería, pero no cuenta en el informe ni quita sitio a los acertados | `ok` |
| `letters` | quien no dibuja | «¡Sin letras!» a quien dibuja, una vez por dibujo. No se dice quién ha sido, y el profe ve la marca «Aa» | `ok` |
| `draws { on }` | cualquiera, cuando sea | «Prefiero adivinar» | `ok, on` |
| `how { how }` | cualquiera, cuando sea | dejar las fichas, siempre; pedirlas, si se juega con ayudas o se las ha puesto el profe. En la espera (`tb_me`), lo mismo: si no, `not_now` | `ok, how` |
| `claim`, `undo` | quien dibuja, en voz alta | §3.3 | `ok` |

`why` de `ok: false`: `late` (ese dibujo ya ha acabado: la pantalla no dice nada), `fast` (guarda lo escrito y lo manda al pasar `wait`), `not_now`.
La pantalla no adelanta ningún resultado: manda, enseña «…» y pinta lo que conteste. Pasan de 50 a 350 ms.

### 4.3 Errores y motivos nuevos

| Error | Cuándo | Qué hace la pantalla |
|---|---|---|
| `no_class` | no está en ninguna clase | «Para jugar necesitas estar en una clase. Pídele el código a tu profe.», y «Tengo un código de clase» |
| `other_class` | la mesa es de una clase que no es la suya | «Esa mesa es de otra clase.» |
| `other_table` | mesa repartida por el profe, y no le ha puesto ahí | lo dice; si tiene la suya, «Ir a mi mesa» |
| `class_wait` | su profe ha puesto «solo cuando yo abra mesas» | «Se juega cuando tu profe abre las mesas.» |
| `class_off` | su profe ha puesto «nunca» | «Así lo ha puesto tu profe por ahora. ¡Hay más juegos!» |
| `validation` con `field: 'group'` | está en varias clases y no ha dicho cuál | las enseña, y toca una |
| `not_enough_players` con `details` | no hay gente para esa manera | el motivo, y el botón que lo arregla (`patch`, `button`): «Jugar a dúo» |
| `not_host` | en una mesa repartida: empezar, echar o cambiar opciones | «Empieza tu profe.» |

Motivos de `tb_left`: `'class'` («Esa mesa es de una clase en la que ya no estás.») y `'teacher'` («Tu profe ha cerrado la mesa. Lo que habías hecho cuenta.»).

### 4.4 La instantánea

`tb_room` es la de CL §4.4 y se escribe campo a campo para cada persona: nunca se copia el estado quitándole cosas. Lo de este juego:

```js
people[i].team            // 0-3, solo en la espera: en qué equipo está
clock: { seat, kind, endsAt, ms, bank: null }      // kind: 'look' ('look2' si hay que mirar otra) · 'draw' · 'roll' · 'show' · 'again'. En pausa, `endsAt: null` y `ms`, lo que quedaba
draw: {
  group: { id, name }, sign: 'cohete', batch: false,        // batch: la ha repartido el profe
  stopped: false,                                           // «¡Mirad al profe!»
  enough: false,                                            // el profe va cerrando: al acabar no hay «¡Otra!» (§6.1)
  you: { team, draws, how, tiles, tells }                   // lo que ha elegido, si puede pedir las fichas, y cuántos avisos le quedan
}
state: {                                                    // null en la espera
  mode: 'teams', n: 7, phase: 'draw',                       // look · draw · roll · show · end
  all: false, turn: 0, drawers: [2],                        // turn: qué equipo; drawers: asientos
  type: 'trastos', types: ['vivos', 'rico', …], len: 27,    // el camino entero sale de path({ len, types, together })
  teams: [{ seats: [0, 2, 4], at: 11, out: false }, …],
  word: null,                                               // { w, es? }: solo quien puede verla (§4.6)
  said: [{ seat: 0, w: 'seta' }, …], also: [], got: [],     // lo dicho · quién la pilló en secreto · quién la tiene
  clue: { boxes: [8], tray: ['P', …], first: null },        // fichas y pistas, o null
  hint: 0, ready: [], claims: [],
  letters: null, halt: null, aside: [],                     // solo para el profe: «Aa» · el n que anula «Este no vale», o null · láminas apartadas
  die: { team: 0, seat: 4, n: 4, from: 7, to: 11 }, run: { team: 0, n: 2 },      // run: null si no viene de acertar el dibujo de antes
  bell: false, tie: null, solo: false, left: 0, hits: null, // última vuelta · desempate · juntos · dibujos que quedan · a dúo, [1.ª persona, 2.ª]
  resting: [false, …], gone: [false, …],
  you: { team, drawing, how, draws, pencil, points, got, secret, knows,
         can: { ready, claim, undo, change, guess, roll, pass } },   // guess: 'play' · 'secret' · null · undo: el n que se puede deshacer, o null
  end: null,                                                // { winners, reason, team }
  log: null                                                 // al final: [{ n, w, type, all, ok, team, said, drawers, tries, secs, mine }]; team: en «¡Todos a la vez!», el equipo que acertó; si no, null
}
final: { winners, reason, at, len, best: [{ id, seat, n, word?, said? }], moments: [{ id, n, seat, text?, said? }], you: { paid, rewards, calc: null } }
```

Los botones salen de `you.can` y de nada más. Quien mira recibe `state.you: null` y `final.you: null`. En «Todos contra todos» y a dúo no hay camino ni turno: `len: 0`, `teams: []`, `turn: null`.
**Un mensaje de verdad de cada situación**, unos sesenta: `tests/fixtures/dibuja-ejemplos.js`. Se rehacen con `tests/dibuja-robots.mjs --ejemplos`, nunca a mano, y no van en `public/`: llevan palabras del banco.
**Tope**: 6 KB jugando y 12 KB al acabar (`DRAW_BYTES`, medido: con 12 personas, 3,9 y 5,3 KB; con las cuatro mesas de 19, 2,7 y 3,8). El estado, 7 KB de los 64.

### 4.5 Sucesos (`events`)

`deal` · `turn { n, team, drawers, all, type }` · `change { seat, type }` · `draw { n }` · `guess { seat, word }` (a quien lo dice, además `verdict` y `why`) · `try { seat }` · `got { seat }` (a quien acierta, `points`) · `letters { to }` (solo a quien dibuja) · `right { seat, team, n, word, all, also }` · `skip { seat, word }` · `show { n, word, ok, also }` · `roll { team, seat, n, from, to }` · `pencil { from, to }` · `halt { n }` · `wait { team }` · `move { seat, team }` · `join { team, to }` · `merge { team }` · `claim { seat, team }` · `undo { seat, team }` · `bell` · `tie { teams }` · `left`, `rest`, `back { seat }` · `end { winners, reason, team }`.
Lo que tardan en verse (`animMs`): el dado, 900 ms más 180 por casilla; juntarse, 1500. El reloj siguiente no empieza hasta entonces. **Quien vuelve a entrar no recibe sucesos**: se pinta desde `state`.

### 4.6 Quién sabe la palabra

| | Mirando la tarjeta y dibujando | Al enseñarla (`roll`, `show`, `end`) |
|---|---|---|
| Quien dibuja | la palabra, y en inglés también en español | todo el mundo |
| Quien ya ha acertado (`got`), o la ha pillado en secreto | la palabra | |
| Quien la vio y ya no dibuja (`knows`) | la palabra; en ese dibujo ni adivina ni hace gestos | |
| Los demás, y quien mira | `word: null`. Con fichas o pistas, cuántas letras tiene (`clue`): ni una letra de más | |
| El profe de esa clase, en su panel | la palabra (§8.3) | |

La prueba `dibuja-forma` busca la palabra **en el texto de cada mensaje** de cada conexión, también dentro de un error, del código consultado y de la tinta. Tiene que seguir pasando siempre.

## 5. Relojes, red lenta y tinta

### 5.1 Lo que corre

Lo cuenta **el servidor** (`TIMES`, en `opciones.js`). El que se ve es `clock.endsAt` con la hora del servidor (`ws.clockOffset`): el lápiz que se gasta y los segundos.

| | Normal | Con calma | Al acabar |
|---|---|---|---|
| Mirar la tarjeta · en «¡Todos a la vez!» | 10 s · 15 | 20 · 25 | empieza el minuto. Antes, con «¡A dibujar!» |
| Dibujar · a dúo, cada persona | 60 s · 120 | 90 · 180 | se enseña cuál era; a dúo, la otra persona |
| Tirar el dado | 5 s | 8 | se tira solo |
| Enseñar cuál era · en «¡Todos a la vez!» | 5 s · 8 | 8 · 12 | el turno siguiente |
| Sin una sola raya | 20 s | 35 | dibuja otra persona |
| Pistas: huecos · primera letra | a la mitad · a los tres cuartos | | solo a quien juega con ayudas |
| Deshacer «¡La tienen!» | 3 s | 3 | ha acertado |
| Última vuelta: corta · normal · larga | 10 min · 15 · 25 | 15 · 22 · 35 | o a la hora que se ponga (`minutes`) |

Los de la mesa (caerse, estar a solas, mesa vacía) son los de CL §5: `TABLE_TIMES`. Nuevo: `stopMaxMs`, 10 minutos parada por el profe.

### 5.2 Con la red lenta

- **El tiempo cuenta desde que sale del servidor, y perdona medio segundo**: lo que llega hasta 500 ms tarde vale, también cuando no es el turno de nadie (`lag`). Quien ve su reloj en 0 y acaba de dar a Intro no pierde la palabra por la wifi.
- **Una jugada tarde no es un error**: `late`, y la pantalla ya ha pasado a otra cosa.
- **Un intento cada segundo** (`GUESS_MS`), contado en el servidor. La pantalla no lo nota: si va más deprisa, lo guarda y lo manda sola a los `wait` ms; solo el último.
- Lo dibujado no se espera a que lo confirme nadie: se ve al momento en la pantalla de quien dibuja, y a los demás les llega con unos 300 ms.
- Medido: letra escrita a letra recibida, 48 ms de media y 169 la peor; con 150 ms más por cada lado, 347 y 430.

### 5.3 La tinta

Va **por fuera de `tb_room`**: ni cambia `seq`, ni gasta sus 6 KB, ni pasa por el estado. El dibujo es un registro de texto que solo crece (`tinta.js`); se numera por letras, así que lo que llega dos veces no se repite y lo que falta se nota.

| Mensaje | Lleva |
|---|---|
| `tb_ink`, de quien dibuja | `{ sheet, v?, at, d }`: lo nuevo, `d`, desde la letra `at` |
| `tb_ink`, a quien mira | lo mismo; al profe, con `code` · `none: true`: esa lámina no la puede ver |
| `tb_inked`, a quien dibuja | `{ sheet, v?, at }`: hasta dónde ha llegado · o `no`: `late` (ya no dibujas) · `wait` (mesa parada) · `gap` (falta algo antes de `at`) · `again` (pide la lámina) · `fast` · `full` (no cabe más) · `bad` |
| `tb_ink_get` | `{ sheet, v, have, code? }`: pide lo que le falta |

- `sheet` es `<dibujo>.<asiento>` (`sheetId`). `v` es cuántas veces la ha borrado el profe: quien tenga otra, la vuelve a pedir.
- **Nunca contesta con un error**: `red.js` sabe qué hacer con cada `no`. A un código de otra mesa, de otro juego o que no existe, no contesta nada: ni para bien ni para mal, que serviría para buscar códigos.
- **Quien mira junta los deshacer** (`lamina.js`, `REDO_MS`): rehace el dibujo una vez cada 400 ms como mucho. Rellenar y deshacer sin parar ya no atasca la pantalla de los demás.
- **Quién la ve** (`sees`): toda la mesa la del dibujo que hay; en «¡Todos a la vez!», mientras se dibuja, cada equipo la suya, y quien mira, todas. Las de antes, solo al final.
- Está en `room.ink`, en JSON. Se guarda con la mesa si el servidor se reinicia, y se borra con ella: **no queda en ningún sitio** al cerrarse.
- Con 32 KB sin salir por una conexión, a esa pantalla no se le manda más tinta; al vaciarse, pide lo que le falta. Nadie frena a los demás.

| Tope (`LIMITS`, en `tinta.js`) | | Una mano de verdad |
|---|---|---|
| Letras de un lote | 6.000 | unas 100 |
| Letras por segundo, con 12.000 de golpe para quien vuelve de un corte | 800 | 250 |
| Un dibujo: letras · órdenes · rellenos · deshacer | 48.000 · 1.200 · 60 · 300 | de 400 a 7.500 letras |
| Toda la mesa | 600.000 letras; las más viejas se olvidan | |
| Pedir tinta | 60 cada 10 s; el profe, 240 | |
| Mensajes de una conexión (los de siempre) | 60 cada 5 s | dibujar gasta unos 40: **la mesa no manda nada más a ese ritmo** |

Medido con el servidor de verdad: 0,4 KB/s de tinta por persona y, con la mesa hablando, de 0,8 a 1,5 KB/s en total (12,6 toda una mesa de 8); ocho mesas de 8, 23 KB/s de tinta, 2 MB más de memoria y menos del 4 % de un núcleo. Un dibujo pesa de 3 a 25 KB.

**Tres clases de 25 a la vez** (`tests/dibuja-carga.mjs`: 18 mesas, 75 personas y sus tres profes mirándolas todas, 85 segundos, a ritmo de persona), en un ordenador con otras cosas en marcha (carga 45 con 4 procesadores):

| | |
|---|---|
| Memoria | 165 MB vacío, 188 con todo el mundo conectado y jugando, 196 al final: unos 30 MB por las tres clases. Toda la tinta de las 18 mesas, 0,2 MB |
| Procesador | 3 % de un núcleo |
| Tinta | 150 lotes por segundo que entran y 366 que salen: 24 KB/s entre todas; 1,3 KB/s por persona contando todo lo demás |
| De la mano a las demás pantallas | 4 ms la mitad, 23 el 95 % y 83 la que más, sin contar la red de cada cual |
| Un intento, hasta su respuesta | 8 ms la mitad, 28 el 95 % y 79 la que más |

Es con los planetas de prueba: los de verdad ocupan más, pero no por esto.

## 6. Irse, volver, llegar tarde y reinicio

| | Qué pasa |
|---|---|
| Se corta la wifi | a los 6 s los demás ven «Volviendo…». El sitio se guarda. Lo que se espera, en §3.5 |
| Vuelve | `tb_session`, `tb_room` y la lámina entera (`tb_ink_get`, unos 150 ms). Quien dibujaba **no pierde nada**: `red.js` manda lo que no le habían confirmado |
| No queda nadie conectado | la partida se para. A los 3 minutos se paga y se cierra. Si la ha parado el profe, no: espera hasta 10 |
| Queda una persona sola | pausa «a solas»; a los 45 s puede acabarla (`tb_finish`), y a los 3 minutos se acaba sola |
| Sale | se paga lo jugado si llega al mínimo (§11). La mesa sigue con quien queda. En una mesa repartida, si se va a mitad o al acabar deja su sitio: el profe le ve «Sin mesa» y le puede volver a poner. Quien se cae no lo pierde |
| **Llega tarde** a una mesa empezada | si se puede mirar, mira; y entra en la siguiente al dar a «¡Otra!». El profe puede decirle su mesa en cualquier momento (`call`). Si era a dúo, la siguiente es todos contra todos, y juegan las tres personas |
| Se actualiza el servidor | `classic_saved_tables` guarda estado, tinta, clase, dibujo de la mesa y a quién esperaba. Al volver, hasta 30 s para que entre todo el mundo; **misma palabra y mismo tiempo**, con 10 s de margen para quien dibuja. Visto: menos de 2 s y ningún dibujo distinto |
| Dejó de ser de la clase mientras no estaba | al volver no entra: `tb_left { reason: 'class' }` |
| Dos pestañas | la última manda; la otra dice «Sigues en otro sitio» |

**Al profe** se le vuelven a mandar sus mesas solas tras un corte: `tables.look()` lo recuerda. Si recarga, la página las pide al abrirse.

### 6.1 «¡Otra!»

Al acabar, cada cual está con la galería y tarda lo suyo. Con dos que digan que sí, **juega toda la mesa**: quien está conectado y no ha dicho que no. Empieza a los 30 s (`againStayMs`), o enseguida si ya ha contestado todo el mundo. La manera solo cambia (a dúo, todos contra todos) si de verdad no queda gente para la que era. Quien no quiera, «Salir». En las demás mesas de Clásicos sigue como estaba.
Hasta que conteste, su pantalla dice «Vamos a por otra» y los segundos que faltan.

**Cuando el profe va cerrando no hay otra** (`room.enough`): tras «Ir acabando», o si puso «Acabar todas a la vez» y al terminar quedan menos de 3 minutos. En el final, en vez de «¡Otra!», «¡Hasta aquí por hoy! Mirad los dibujos.», y si la piden, `not_now`. En su pantalla, esa mesa tiene «Que jueguen otra» (`more`). La hora de «Acabar todas a la vez» es una sola para la mesa (`room.until`, desde la primera partida): la segunda dura lo que queda, no otra vez los minutos enteros.

## 7. Quién juega con quién

**Solo quien comparte una clase de «Mis clases», y su profe.** Cada mesa es de una clase desde que se abre (`room.group`), y eso no cambia. Clase es una fila de `class_groups` cuyo dueño sigue siendo profe (`users.is_teacher = 1`); es de ella quien está en `class_group_members`, o su dueño.

La puerta está **en el servidor**, en `services/draw.js`, y se vuelve a mirar cada vez:

| Al… | Se comprueba | Si no |
|---|---|---|
| crear | que esté en alguna clase, cuál (si está en varias, la que diga), y que esa clase lo tenga abierto ahora | `no_class`, `other_class`, `class_wait`, `class_off` |
| entrar con código, por invitación o a mirar | que sea de **esa** clase. En las repartidas por el profe, que le haya puesto ahí (`reserved`) | `other_class`, `other_table` |
| invitar | que sean amigos **y** que la otra persona sea de esa clase | `not_friends`; «Solo puedes invitar a gente de tu clase.» |
| volver, reconectar, o tras un reinicio | que siga en la clase. Cuándo se juega no se mira: quien ya jugaba, termina | `tb_left { reason: 'class' }` |
| preguntar por un código (`GET /api/online/rooms/:code`) | lo mismo que al entrar | `closed: 'other_class'`, `'other_table'` (repartida, y no le ha puesto ahí) o `'login'`: ni dueño, ni gente, ni opciones |
| empezar y «¡Otra!» | que la clase lo siga teniendo abierto | `class_wait`, `class_off` |
| salir de la clase, que le saquen, que se borre la clase o la cuenta del profe | en ese momento, todas sus mesas | fuera, y se paga lo jugado |

- **El permiso en línea sigue mandando** (CL §2.3): con `off` no se entra, tampoco en la mesa del profe; él lo ve en su lista («sin permiso en línea»). Con `private-only` sí: aquí todo va con código o con la clase.
- **Un alumno no ve en ningún sitio quién está en su clase.** Por eso «Mesas de tu clase» dice «Mesa del cohete, 3 de 4», sin nombres (`openIn`), y para invitar solo salen sus amistades que están en esa clase.
- Bloquear a alguien impide invitar, no coincidir en una mesa de clase, como en el resto de salas.
- **Probar códigos**: el de otra clase gasta el mismo tope por aparato que el que no existe (60 por minuto).
- La cuenta de un profe puede abrir y jugar siempre en las suyas.

### 7.1 Cuándo se juega en cada clase

Lo decide su profe (`draw_groups.play`), además del interruptor general (§12):

| | Quien está en esa clase puede |
|---|---|
| `always` (de salida; §20) | abrir mesas cuando quiera, también en casa |
| `tables`, «solo cuando yo abra mesas» | entrar en las que reparte el profe, y jugar en las que él se sienta |
| `never` | nada |

Al cambiarlo, las salas que esperan y ya no podrían empezar se cierran con `mode_off`; lo empezado termina, también para quien se cae y vuelve.

## 8. El profe

Todo está en **una** página, `/mis-clases/:id/dibuja`. Se entra desde la clase, junto a «Partida en directo». `services/groups.requireOwned` y `isTeacher` se miran en cada mensaje y antes de cada foto; si no, `not_found`.

### 8.1 Una clase de 45 minutos

| Minuto | Con 19 |
|---|---|
| 0-5 | elige, mira quién ha venido y reparte: 5, 5, 5 y 4. A cada cual le sale «Tu mesa» |
| 5-38 | «¡Empezar!» a todas. Unos 10 minutos por partida; «¡Otra!» lo decide cada mesa |
| 38 | «Ir acabando»: última vuelta en todas, y ninguna empieza otra. La última acaba en unos 3 minutos |
| 41-45 | galería |

### 8.2 Repartir

`repartirEl` y `tuMesaEl`, capturas 13, 13-repartir-cambiar y 13b. **El dueño aún no la ha visto**: se le enseña antes de montarla.
1. **A qué**: `Options`, las de crear, y sus listas (§10). «Acabar a la vez: a los 10, 15, 20 min» (`minutes`): abajo, junto a «¡Repartir!».
2. **Quién ha venido**: su gente, con quien está conectado ya marcado. Se toca para poner o quitar. Al lado, las mesas que salen (`tablesFor`; a dúo, de dos en dos, y si sobra alguien una mesa es de tres). El servidor pone a cada mesa la manera en que cabe su gente: a dúo y son tres, todos contra todos. «Mezclar otra vez» las sortea de nuevo; «Como la última vez» (`last`) trae las del otro día sin quien ya no está. Para mover a alguien: se toca su nombre y luego «Aquí» en la mesa. **Nada se arrastra.** Con el nombre tocado se pone también quién contesta con fichas de letras (`how`).
3. **«¡Repartir!»** (`do: 'open'`): las mesas quedan esperando a su gente. A cada cual le sale la banda **«Tu mesa: la del cohete · Entrar»**, esté donde esté. No interrumpe a quien está a mitad de otra partida, y espera a que acabe.
4. En la cuadrícula se ve quién falta («Falta ALBA»). **«¡Empezar!»** las empieza todas; donde no llegue para equipos, se juega de la manera que va con quienes son.

En una mesa repartida **solo entra quien ha puesto el profe, y él empieza, cambia opciones y echa**. Repartir otra vez quita a esa gente de las mesas de antes. A quien echa se le dice «Tu profe te ha sacado de esta mesa. Mira si te ha puesto en otra.» (`tb_left { reason: 'moved' }`). Tope: 20 mesas por clase y 12 personas por mesa. Si a alguien le falta el curso no pasa nada: una cuenta no se crea sin él.

### 8.3 Verlas todas

`tb_class { group }` → `tb_class_all { group, stopped, notes, tables: [foto], people: [{ id, name, allowed, busy?, online, table }] }` (`busy: true`, solo si está en un torneo de ajedrez abierto: en el reparto sale sin marcar, porque no puede venir); después, `tb_class_one { group, code, table }` por mesa que cambia, dos por segundo como mucho (`table: null`: se ha cerrado).

```js
foto = { code, game, sign, batch, phase, stopped, config, clock, notes, missing: [userId],
         watching: [userId], enough,                        // quien mira (si es de esa mesa, entra en la siguiente) · ya no hay «¡Otra!»
         people: [{ id, seat, userId, name, avatar, frame, connected, left, pencil }],
         state }                                            // el mismo de §4.4, con la palabra, `letters` y `you: null`
```

- **No se sienta, no ocupa sitio, no entra en `watching`, y nadie nota que está.** La tinta le llega con el código de cada mesa: una `createRed(eyeOf(ws, código))` por mesa.
- Marcas con texto, no solo color: «1 aviso», «Aa Letras», «Parada». «Sin mesa» son los conectados que ni están, ni miran, ni tienen sitio guardado. Las que tienen algo suben solas, menos con las palabras tapadas: ahí no se mueve nada por un aviso.
- **Las palabras salen siempre tapadas**, cada vez que se abre la página: el profe puede tener la pizarra encendida. «Ver palabra» en una mesa, o **«Enseñar palabras»** arriba, y ese botón pasa a «Tapar palabras». Lo que ha destapado (`shown`) vive en la página y en ningún otro sitio. Tapadas, no están en el DOM, ni en los títulos, ni en lo que lee el lector; y un aviso es solo una banderita gris con su número, sin marcar la mesa. Ya no hace falta `drawClassSeen`.

### 8.4 Lo que manda (`tb_class_do`)

| Botón | `do` | A una mesa | A todas |
|---|---|---|---|
| «Este no vale» | `halt { n }` | se tapa: «Este no vale. ¡Otro!». Sigue el mismo equipo con otra persona y otra palabra. No sale en la galería ni se cuenta. No se dice de quién era. **Vale también si ya lo han acertado**, hasta que empiece el dibujo siguiente: la ficha vuelve a su sitio y se quita lo que sumó. `n` es `state.halt`; con `null` el botón no se puede tocar, y si llega tarde contesta `{ ok: false, why: 'late' }` y no pasa nada. Lo único que no deshace es la partida ya ganada: está pagada | |
| «Borrar» | `wipe { sheet }` | la lámina se queda en blanco en todas las pantallas, y no vuelve ni deshaciendo. El minuto sigue. Vale también en la galería | |
| «Quitar lápiz» · «Devolver» | `pencil { id, on }` | sigue adivinando. Lo ve solo quien se ha quedado sin él: «Tu profe te ha quitado el lápiz por ahora. Puedes adivinar.» | |
| «¡Mirad al profe!» · «¡Seguid!» | `pause` · `resume` | se para el tiempo y no se puede dibujar | sí; vale también para las mesas que empiecen después |
| «Ir acabando» | `bell` | última vuelta y, al acabar, a mirar los dibujos: sin «¡Otra!». A dúo no hay vueltas: solo lo segundo | sí |
| «Que jueguen otra» | `more` | vuelve a haber «¡Otra!» en esa mesa | |
| (en la mesa) «Sacar» | `kick { id }` | fuera de esa mesa, y no vuelve hasta que la llame (`call`) o reparta otra vez | |
| (en la mesa) «Cambiar» | `config { patch }` | solo en la espera, como el de quien la abre. Tienen que caber también los que aún no han entrado | |
| «Cerrar» | `close` | se paga lo jugado y se cierra | sí, con pregunta |
| «¡Empezar!» | `start` | las que esperan | sí |
| (tocar a quien no tiene mesa) | `call { user }` | «Tu mesa», a quien llega tarde. Si ya juegan, mira y entra en la siguiente. Con doce apuntadas, `room_full` | |
| «¡Repartir!» | `open { config, tables }` | | → `{ ok, codes }`. Ni mesas vacías ni nadie dos veces: `validation` |

«Este no vale», «Borrar» y «Quitar lápiz» piden **otro toque en el mismo botón** («¿Seguro?», 3 segundos): con seis mesas y prisa, el primero puede ser sin querer. Todas las órdenes, 40 cada 10 s.
**Una orden no se hace dos veces**: el servidor recuerda las 8 últimas de cada profe por su `rid` y, si llega repetida tras un corte, contesta lo mismo. **«¡Mirad al profe!» a toda la clase aguanta un reinicio**: va apuntado en cada mesa (`classStop`).
«Este no vale» mientras alguien mira su tarjeta, a dúo o todos contra todos, le da otra palabra a la misma persona: no pierde la vez.

### 8.5 Avisar

Cualquiera de la mesa menos quien dibuja: **«Avisar»** → «¿Qué pasa?».
- **«Hay letras o números»** → `letters`: a quien dibuja le sale «¡Sin letras!», una vez por dibujo; el profe ve la marca. No anula nada: decide él.
- **«Este dibujo no está bien. Lo verá tu profe, y nadie más»** → `tb_tell { sheet }`: se guarda **ese** dibujo con su palabra, a quien avisa se le tapa, con «¡Gracias por avisar! Tu profe lo va a mirar. No lo sabe nadie más.» y **«Volver a verlo»**. Nada más cambia en su pantalla: sigue el reloj, sigue el cuadro y sigue adivinando. Quien avisa no pierde nada y no se le nota. Vale también con el dibujo ya acabado y en la galería (`abiertoEl`), menos del tuyo.

Topes: 3 por persona y partida (avisar otra vez del mismo no gasta), y 10 sin mirar por persona y clase (`enough`: «Ya has avisado varias veces. Díselo a tu profe.»). Si lo avisan dos, se guarda una vez.
**Al profe** (`avisosEl`): sale **tapado y sin nombres**, con la mesa y la hora. «Ver el dibujo» enseña el dibujo, la palabra y quién lo ha hecho; quién ha avisado, solo con «Ver quién ha sido». Botones: «Visto. Borrar el aviso» (cinco segundos con «Deshacer», y entonces se borra; si se cierra antes, no se borra), «Lo miro luego», «Borrar la lámina» y «Quitar el lápiz», estos dos si esa partida sigue (`now`). Ninguno lleva el foco de salida. El número de avisos sale en la clase y en la página, también si llega de casa; y en las dos pantallas de inicio del profe, «Han avisado de 1 dibujo del Pictionary · 3.º A», con «Verlo», que abre esta ventana (`#/mis-clases/:id/dibuja?avisos=1`, la clase del más nuevo; `notices.drawReports`).

### 8.6 Lo que no ve

Ni quién acierta más, ni puntos, ni puestos, ni quién falla una palabra. El informe (§9.5) es de la clase, y de cada cual solo si ha jugado.

## 9. Datos

### 9.1 Migración `630_draw.js`

**Solo añade**: tres tablas y sus índices. `main` llega a la 570; 580 deberes, 585 días de entrada, 590 chat, 600 gestos, 610 clan y 620 planeta están reservadas. La 630 es de este juego; el torneo de ajedrez ya cuenta con ello y usa la 640.

| Tabla | Columnas | Qué es |
|---|---|---|
| `draw_groups` | `group_id` PK (con la clase se borra), `play` `'always'\|'tables'\|'never'`, `config`, `updated_at` | cuándo se juega en esa clase, y el último reparto: `{ config, tables: [[id…]] }`. Sin fila, `always` |
| `draw_words` | `group_id`, `day`, `type`, `word` (los cuatro, PK), `times`, `hits` | cuántas veces ha salido cada palabra **de clase** y cuántas se ha acertado. Ni de quién era, ni quién no la sabía |
| `draw_reports` | `id`, `group_id`, `user_id` (quien lo ha hecho), `by_id` (quien avisa; `NULL` si se borra su cuenta), `game_id` + `sheet` únicos, `sign`, `word`, `log`, `created_at` | los dibujos avisados |

`type` de `draw_words`: la materia, `en` o `lista`. Las palabras de siempre en español no se apuntan: no dicen nada de lo que se da en clase.
En `user_kv`: `draw:lists`, las listas del profe (§10), y `draw:how`, `'tiles'` o `'write'` si su profe se lo ha puesto a alguien.
**Las partidas van donde las de todos los clásicos**: `classic_games` (`game = 'draw'`) y, mientras el servidor se reinicia, `classic_saved_tables`.

### 9.2 El servicio (`server/services/draw.js` y `services/draw/`)

Hecho: la puerta (`groupsOf, belongs, playOf, groupFor, assertStart, assertIn, checkConfig`), `membersOf` (con el nombre que el profe le ha puesto a cada cual), `howOf`, `deck`, `judge`, `subjects`, `noteWords`, `counts`, `remember`, `lastOf`, y las listas (`lists.list, save, remove, wordsOf`, en `draw/listas.js`).
- `setPlay(clase, play)`, que llama a `tableRooms.classPlay(clase)`, y `setHow(alumno, how)`.
- Los avisos, en `draw/avisos.js`: `report`, `notes(clase)`, `seeNote(clase, id)` y `notesOf(clase, partida?)`.
- El informe, en `draw/informe.js`: `noteWords` y `wordsOf(clase, días)`.
- **La limpieza**, `purge()`: al arrancar y cada 6 horas, avisos de más de 15 días y palabras de más de 366.

### 9.3 REST (`server/routes/draw.js`, `/api/draw`)

Con sesión. Las del profe, con `requireTeacher` y `groups.requireOwned` (si no es suya, 404). Leer, 60 por minuto y persona; escribir, 30. Con el juego apagado se niegan las mesas, no esto: el profe puede ir preparando sus listas.

| Ruta | Contesta |
|---|---|
| `GET /draw` | `{ groups: [{ id, name, color, teacher, play, open: [{ code, sign, people, max, config }], mine: { code, sign }\|null, friends: [id] }], subjects: [{ id, name, words: [n de 1.º a 6.º] }], lists: [{ id, name, count }] }`. `teacher`: es **su** clase · `mine`: donde le ha puesto su profe · `friends`: amistades suyas que están en ella · `lists`: solo si es profe; si no, `[]`. Sin clase, `groups: []`. La pantalla de crear lo repite cada 8 s mientras se ve |
| `GET /draw/groups/:id` | `{ group: { id, name, color, grade }, play, last: { config, tables }\|null, notes, members: [{ id, name, avatar, frame, how, allowed }] }` |
| `PATCH /draw/groups/:id` `{ play }` | `{ play }` |
| `PATCH /draw/groups/:id/members/:user` `{ how }` | `{ id, how }`. `how`: `'tiles'`, `'write'` o `null` |
| `GET /draw/groups/:id/notes` | `{ total, notes: [{ id, at, word, sign, log, author: { id, name, avatar, frame }, by: { id, name }\|null, now: { code, sheet, member }\|null }] }`: los 20 más nuevos. `now`: si esa mesa sigue abierta (`hub.byGame`), qué lámina borrar (`sheet`) y a quién quitarle el lápiz (`member`, su id en la mesa: `'p2'`). `member: null` si la partida ya ha acabado o esa persona se ha ido: queda la galería, y la lámina se puede borrar |
| `DELETE /draw/groups/:id/notes/:note` | `{ notes: n }`: «Visto. Borrar el aviso», al pasar los cinco segundos. Si ya no estaba (otra pestaña), lo mismo: no es un error |
| `GET /draw/groups/:id/words?days=7\|30\|all` | §9.5 |
| `GET /draw/lists` | `{ lists: [{ id, name, words, at }] }` |
| `POST /draw/lists` `{ name, text }` · `PUT /draw/lists/:id` | `{ list, dropped: [{ word, why }] }` |
| `DELETE /draw/lists/:id` | `{ ok: true }` |

### 9.4 Lo que se guarda, y hasta cuándo

| Qué | Dónde | Hasta |
|---|---|---|
| **Los dibujos** | en la mesa | se cierra la mesa: como mucho, 10 minutos después de acabar. No hay álbum ni copia |
| Lo que se escribe para adivinar | en ningún sitio | se compara y se olvida |
| Un dibujo avisado | `draw_reports` | «Visto. Borrar el aviso», o **15 días** |
| Palabras de la clase, sin nombres | `draw_words` | un año |
| Partidas | `classic_games` | como las demás de Clásicos |
| Listas y cómo contesta cada cual | `user_kv` | se borran, o se borra la cuenta |

- **Borrar una cuenta**: se van sus dibujos avisados, sus listas y lo suyo de `classic_games`; donde avisó, queda sin nombre. Si es un profe, sus clases, con todo lo de arriba, y se cierran sus mesas. Lo hacen las claves ajenas: no hay que escribir nada.
- **Descargar los datos**: sale todo lo suyo menos los dibujos avisados (`NOT_EXPORTED`): ni quien lo hizo tiene que enterarse por ahí de que alguien avisó, ni quién. Lo dice la página de Privacidad.
- **Copias**: `draw_reports` se vacía en cada copia (`fullRoomTables`), también en la copia en frío de una sala guardada. En la base viva no se toca.
- **Privacidad** (`views/privacidad.js`): «En "Dibuja y adivina" solo juegas con gente de tu clase. Los dibujos no se guardan: se borran al cerrar la mesa. Tu profe puede ver los dibujos mientras jugáis. Si alguien avisa de uno, se guarda para tu profe 15 días como mucho y no sale al descargar tus datos. De las palabras de clase apuntamos cuántas se aciertan, sin nombres.»

### 9.5 El informe (Seguimiento)

`{ from, played: { n, of }, missing: [{ id, name }], words: [{ type, name, word, times, hits }] }`
- «Han jugado 18 de 19. Falta ALBA.» Cuenta las partidas de `classic_games` acabadas desde que cada cual entró en la clase (`day >= joined_day`). Ni cuántas, ni cuántas ha ganado.
- Por palabra: «Raíz, 5 de 5», «Fotosíntesis, 1 de 4», de la que menos se acierta a la que más. Debajo, siempre: «Una palabra que no sale puede ser difícil de dibujar, no de saber.»
- `name`: el de la materia; «En inglés» y «De tus listas» para las que no son de una. `words` va de la que menos se acierta a la que más; a igual, primero la que más ha salido.
- Nunca quién la falló ni de quién era el dibujo: no está guardado.

## 10. La lista del profe

Un profe escribe o pega sus palabras y su clase juega con ellas. **Solo la ve y la elige él**: al repartir, o al crear él una mesa. A los alumnos no les sale ninguna lista; en la espera pone «Una lista de tu profe».

- **Leer lo pegado** (hecho): `shared/clasicos/dibuja/lista.js`, puro, el mismo en la pantalla y en el servidor. `readList(texto) → { words, dropped: [{ word, why }] }`. Una por línea, o separadas por comas, punto y coma o tabulador; quita números y viñetas delante, y el artículo si va con una sola palabra («el volcán»); de «meseta: llanura elevada» se queda con «meseta». `why` (`empty`, `long`, `words`, `signs`, `twice`, `many`, y `rude`, que lo pone el servidor) se dice con `WHY`.
- **Cuántas** (`LIST`): de 10 a 60, de 32 letras y 6 palabras como mucho; se aconseja 20 o más («Con pocas, se repetirán»). Treinta listas. Si una palabra no vale, se dice cuál y por qué, y las demás sí. Al guardar, menos de 10 buenas es `validation` con `field: 'text'` y `dropped`.
- **Dónde** (hecho): `services/draw/listas.js`, en `user_kv` `draw:lists`: `{ next, list: [{ id, name, words, at }] }`. El `id` va en `config.list` y no se repite nunca, aunque se borre.
- **«Traer de Tus crucigramas»**: los que ya guardó con sus palabras (`GET /api/assignments/words`, deberes: `docs/DEBERES.md` §4.4). Toma `word` y deja la pista. Si contesta 404, el botón no sale. No se copia nada solo.
- **Al jugar**: salen todas antes de repetir, también de una partida a la siguiente. Con fichas de letras, solo las de 12 letras o menos, si quedan 8; si no, todas. Si ha borrado la lista antes de empezar, salen las materias del curso.
- **Quien adivina**: una palabra que está en el banco vale con sus otras maneras de decirla; una que no, con su plural y sus faltas. No da «¡Caliente!» con las parecidas: se le dice al profe al guardarla.

## 11. Premios y logros

Como en todos los clásicos: **paga el servidor, una vez por persona y partida, y perder no quita nada** (CL §9). Los números, en `PRIZES`.

### 11.1 Lo que se paga

| | Monedas | Experiencia |
|---|---|---|
| Acabar una de verdad: 2 minutos o más y **3 dibujos** en los que has hecho algo (dibujar, o intentarlo). A dúo y hasta el final, bastan 2 (`duoActs`): si no se acierta ninguna, no hay más | 10 | 20 |
| Acabar una cortita: de 1 a 2 minutos | 4 | 8 |
| Cada palabra que aciertas o que te aciertan, hasta 15 por partida | 1 | 1 |
| Cada una que pillas en secreto, hasta 20 | 0 | 5 |
| Ganar, por equipos o a puntos. Cinco al día, contando los demás clásicos | 40 | 0 |

A dúo y «todos juntos» no gana nadie. Mirar no paga. Si el profe cierra la mesa, se paga lo jugado; si te vas a mitad, lo que ya habías hecho no se pierde pero acabar no se cobra (CL §9). Sale de 2,5 a 4 monedas por minuto, como las cartas; la corta, algo más, y la frena el tope de cinco victorias.

### 11.2 Sin trucos entre dos

| Truco | Por qué no compensa |
|---|---|
| A dúo, escribir la palabra en la lámina para que la otra persona la copie | 15 monedas por partida, como mucho, y cinco partidas al día con la misma persona: a dúo el rival es siempre la otra persona (`deserves`). Y es justo lo que «¡Sin letras!» y el profe miran |
| Cuatro en la mesa y solo dos jugando | quien no ha hecho algo en 3 dibujos no cuenta como rival: vuelve a ser «la misma persona» |
| Tocar «¡La tienen!» sin parar | en voz alta los aciertos no pagan ni suman en los logros. Hace falta una raya, y son 3 segundos cada vez |
| Tocar «Paso, otra» sin parar | no paga ni cuenta |
| Partidas de un minuto | 4 monedas, y por debajo de uno, nada |
| Escribir palabras al azar | un intento por segundo; acertar por azar no pasa, y fallar no da nada |

### 11.3 Logros

Categoría nueva, `dibuja` («Dibuja y adivina»), con `modes: ['classics', 'draw']`: con el juego apagado no se ven los que faltan, y los ganados sí (`keep`; en las cartas y el ajedrez se esconden todos). Mismo molde que `chessGame`: `drawGame(id, icon, name, key, tiers, desc)`, métrica `counter('cl:draw:' + key)`.

| `id` | Nombre | Contador `cl:draw:` | Escalones → monedas (cofres) | Se consigue |
|---|---|---|---|---|
| `dibuja-primera` | ✏️ Primer trazo | `games` | 1 → 20 | Termina una partida de dibujar |
| `dibuja-aciertos` | 💡 ¡Esa es! | `guessed` | 10 → 40 · 60 → 150 (1) · 250 → 400 (4) | Adivina {n} dibujos |
| `dibuja-claros` | 💧 Más claro, agua | `understood` | 10 → 50 · 50 → 200 (2) · 150 → 500 (6) | Que te adivinen {n} dibujos |
| `dibuja-todos` | ⚡ Todos a una | `together` | 5 → 40 · 30 → 150 (1) · 100 → 400 (4) | Gana con tu equipo {n} «¡Todos a la vez!» |
| `dibuja-marco` | 🖼️ Para enmarcar | `wins` | 3 → 50 · 15 → 200 (2) · 50 → 500 (6) | Gana {n} partidas de dibujar |
| `dibuja-racha` | 🔥 De un tirón | `run` (el mayor) | 3 → 40 · 6 → 150 (1) · 10 → 400 (4) | Que tu equipo acierte {n} seguidas |
| `dibuja-secreto` | 🤫 Chitón | `secret` | 10 → 40 · 50 → 150 (1) · 150 → 400 (4) | Pilla {n} en secreto, mientras juega otro equipo |
| `dibuja-ingles` | 🌍 Of course! | `english` | 10 → 50 · 40 → 200 (2) · 120 → 500 (6) | Dibuja o adivina {n} palabras en inglés |
| `dibuja-clase` | 🎒 La lección, dibujada | `class` | 10 → 50 · 60 → 200 (2) · 200 → 500 (6) | Dibuja o adivina {n} palabras de clase |
| `dibuja-duo` | 🤝 Telepatía | `duo` (el mayor) | 5 → 40 · 7 → 150 (1) · 9 → 400 (4) | Sacad {n} en una partida a dúo |
| `dibuja-tipos` | 🧰 Para un roto y un descosido | `types` | 6 → 60 | Que te adivinen un dibujo de cada tipo |
| `dibuja-vuelta` | 🐢 Nunca es tarde | `comeback` | 1 → 60 | Gana después de ir una tirada entera por detrás |

- **Lo que suma** está en `services/draw/logros.js`: solo partidas de verdad y acabadas; las de palabras, además, si la partida se paga y hasta 15 de cada. `types` son los seis tipos de la versión normal y en inglés: las materias de la de clase no cuentan como un tipo.
- **Un marco**: «A lápiz» (`a-lapiz`, estilo nuevo `pencil`), con el primer escalón de «Más claro, agua». Trazo de lápiz de colores que da la vuelta a la cara. Se dibuja en `avatars.js`. Ni títulos ni nada en la tienda.
- Ninguno va de ganar a alguien concreto, ni de jugar cada día. Los demás de Clásicos («juega 10 partidas») suman también aquí.
- **Perfil**: `classicTiles` añade «Partidas de dibujar», «Palabras adivinadas» y «Dibujos que te han adivinado». Ni ganadas ni perdidas.

## 12. Interruptores

| Cuál | Quién | Apagado |
|---|---|---|
| Clásicos entero (`classics`) | el profe, en su panel | como hoy |
| **«Dibuja y adivina»** (`draw`) | el profe, en su panel, junto a las cartas y el ajedrez | no se crea, no se reparte y no hay «¡Otra!»; las salas que esperan se cierran (`mode_off`); **lo empezado termina**. Los logros que faltan no se ven, los ganados sí. Desaparece del menú |
| Por clase (§7.1) | el profe de esa clase | «solo cuando yo abra mesas» o «nunca» |
| Permiso en línea de cada persona | su familia | con `off`, no entra. `private-only` sí |

`hub.gameOn('draw')` lo mira la base (AJ §10); `control-interruptores` lo comprueba entero.
Con cualquiera de los dos apagado, la página del profe se abre igual: listas y avisos, sí; repartir, no.

## 13. Seguridad y privacidad

| Intento | Qué ocurre |
|---|---|
| **Sacar la palabra del tráfico** | no viaja a quien no le toca: ni en `state`, ni en sucesos, ni en `clue` (solo cuántas letras), ni en un error, ni en la tinta. Se busca en el texto de cada mensaje (`dibuja-forma`) |
| Decir «he acertado» (`verdict: 'right'` en la jugada) | `validation`. Lo pone el servidor tras comparar, con una marca que no cabe en un mensaje |
| Mil palabras por segundo | una por segundo (`fast`), y además `act` 40 cada 10 s y 60 mensajes cada 5 s por conexión: quien insiste, fuera (1008) |
| Probar el diccionario entero en un minuto | 60 intentos: el banco tiene 2.800 palabras |
| Mandar tinta sin turno, en la lámina de otra persona o en pausa | `no: 'late'` o `'wait'`; no llega a nadie |
| Tinta rara: gigante, a medias, números imposibles | se rechaza entera (`bad`, `full`): el servidor lee cada lote antes de pasarlo (`check`) |
| Un relleno que cuelgue los demás aparatos | 60 por dibujo; cada uno recorre como mucho la lámina, 800 × 600 |
| Pedir láminas sin parar | 60 cada 10 s; de otra mesa o de otro equipo, `none` |
| Entrar, mirar o preguntar por una mesa de otra clase | §7: ni la gente ni las opciones |
| Hacerse pasar por el profe (`tb_class`, `tb_class_do`) | se mira en cada mensaje que sea profe **y** que la clase sea suya; si no, `not_found`, como si no existiera |
| Una lista de otro profe | `validation`: «Esa lista ya no está.» |
| Llenar los avisos | 3 por partida y 10 sin mirar por persona y clase |
| Escribir insultos para que los lean los demás | lo tecleado no se enseña nunca: solo palabras del banco, y las que se usan para meterse con alguien se callan |
| Dibujar algo que no toca | no hay desconocidos; el profe lo ve en directo, lo borra o quita el lápiz; quien sea avisa. **Ninguna máquina decide si un dibujo está bien** |
| Escribir la palabra en el dibujo | «¡Sin letras!» se lo recuerda, y el profe ve la marca. No se anula solo: lo anula él con «Este no vale», también si ya lo han acertado. En casa, solo el recordatorio (§20) |
| Buscar códigos con `tb_ink_get` | el tope se gasta antes de mirar nada, y no contesta |
| Rellenar y deshacer sin parar para atascar a los demás | quien mira rehace el dibujo como mucho una vez cada 400 ms |
| Dejar algo escrito para la clase siguiente en un ordenador compartido | en `localStorage` solo va «Tengo ratón» y el altavoz, que son del ordenador. Ni nombres, ni palabras, ni dibujos, ni opciones |

- **Nombres en la mesa**: el de usuario, como en cualquier sala. El nombre que el profe le pone a cada cual en su clase solo sale en su panel.
- Con el dibujo de quién va el asiento (`log[].drawers`), porque la galería lo necesita para pedir la lámina. La pantalla no lo enseña nunca; quien mire el tráfico podría saberlo, y ya estaba delante cuando se dibujó.
- Registros del servidor: ni palabras, ni intentos, ni dibujos.

## 14. Pantallas, textos y sonido

El aspecto está aprobado: `D/capturas/` (el número de cada captura, abajo) y `D/maquetas/js/`, que enseña cómo se monta cada una con las piezas de verdad. **Se une, no se rehace.** Lo que cambie lo que se ve se apunta en `D/RESUMEN.md`.

### 14.1 Dónde va cada cosa

| Dirección | Archivo | Captura |
|---|---|---|
| `/clasicos` | `clasicos.js` (hecho, en el parche) | 01 |
| `/clasicos/dibuja/crear` | `dibuja/crear.js`; `clasicos-crear.js` lo abre, como al del ajedrez | 02 |
| `/clasicos/mesa/:code` | la sala común, `clasicos-sala.js`: `dibuja/espera.js`, `dibuja/mesa.js`, `dibuja/final.js` | 02b, 03 a 08b, 10 |
| `/unirse`, `/unirse/:code` | `unirse.js` | |
| `/mis-clases/:id/dibuja` | `mis-clases/profe-dibuja.js` | 11, 12, 13 |
| cualquiera | «Tu mesa» | 13b |

En `GAMES` de `clasicos-sala.js`:
```js
draw: { home: '/clasicos', dealing: 'Afilando los lápices…', kept: 'Te guardamos el sitio y el dibujo.', off: 'Dibuja y adivina está descansando', quiet: true,
  css: ['/css/views/dibuja-arte.css', '/css/views/dibuja.css', '/css/views/dibuja-fuera.css'],
  screens: { lobby: LobbyScreen, table: tableScreen(mountDibuja, 'div.dib-sala'), final: DrawFinal } }      // con import(), como los otros dos
```
- `espera.js` da `LobbyScreen(env)`; `final.js`, `DrawFinal(env, { live })`; `crear.js`, la vista por defecto. Las firmas, las del ajedrez.
- `quiet`: sin música en ninguna de sus pantallas. `tableScreen` da a la mesa lo de siempre (`act, emote, settings, leave, here, finish, mute`) y además `tell`, `me` y `ws`.
- **Lo que se dan C y D**: `mountDibuja(host, live) → { update(room), end(room) → Promise, emote(m), destroy() }`. `update` llega con cada `tb_room`; `end`, con la partida acabada, y su promesa espera a que se vea el último dibujo antes de pasar al final.
- **Salir** a mitad: «¿Salir de la partida?» · «Tu equipo seguirá sin ti y no podrás volver a esta partida.» · «Seguir jugando». A dúo: «Sois dos: si sales, la partida se acaba.» En una mesa repartida, además: «Tu profe puede volver a meterte.»

### 14.2 La mesa, momento a momento (D)

Todo sale de `state.phase`, `state.all` y `you.can`. `mesaEl({ papel, … })` y `encajar()` ponen el reparto a cualquier tamaño.

| Momento | Quién | `papel` · título | Qué hay | Captura |
|---|---|---|---|---|
| `look` | quien dibuja | `espera`, `es-antes` · «¡Te toca dibujar!» | `tarjetaEl({ big })`, las reglas («Sin letras ni números» siempre; «Sin hablar» y «Sin gestos», solo en voz alta y en las mesas que reparte el profe: en casa no van con nadie), «¡A dibujar!» (`ready`; se enciende al ver la tarjeta) y «Cambiar palabra» (`change`) | 03 |
| `look` | los demás | `camino` · siempre en azul y con su reloj: «Ahora dibuja ALMA», «¡Prepárate para adivinar!» si es de mi equipo. «¡Te toca adivinar!», cuando ya se ve la hoja | `caminoEl`, `equiposEl`, y lo que ha salido en el dado | 08 |
| `draw` | quien dibuja | `dibuja` · «¡Dibuja!» | `mountLienzo`; la tarjeta, tapada; lo que dicen. En voz alta, `latienenEl`. A dúo, «Paso, otra» | 04, 05e |
| `draw` | quien adivina (`can.guess: 'play'`) | `adivina` · «¡Te toca adivinar!» | `mountLamina`; `tiraEl`; `dichoEl`; `decirEl` o, con `how: 'tiles'`, `letrasEl`; `respuestaEl` | 05, 05b, 06 |
| `draw` | quien espera (`'secret'`) | `espera` · «Le toca a VEGA» y «Si fallan, os toca». Con más de dos equipos, solo si el siguiente es el mío; si no, «Si fallan, les toca a Las Tizas» | la lámina, el tipo, «¿Ya sabes qué es?» y `decirEl({ secret })` | 05c |
| `draw`, todos a la vez | quien no dibuja | `adivina` · «¡Todos a la vez!» | la lámina de **su** equipo | 08b |
| `draw`, todos contra todos · a dúo | | `adivina` | en vez de camino, `corroEl` · `duoEl` | 05d · 05e |
| `roll` | todos | `ensena` · «¡Sigue tu equipo!» o quién sigue | `cartelEl` con la palabra, y «Avisar»; «Tirar el dado», al equipo que tira. `confetiEl` por los bordes y solo a ese equipo | 06 |
| `show` | todos | `ensena`, o `todos` con `laminasEl` · a quién le toca | `cartelEl`, y «Avisar»; en secreto, «¡Tú la sabías!» | 07, 08b |
| `paused` | todos | encima de lo que hubiera, con el lienzo quieto (`set({ locked: true })`) | por el profe: `cortinaEl`, «¡Mirad al profe!»; a solas o reinicio: lo de las otras mesas (CL §6) | 13c |
| un aviso | a quien le toca | lápiz quitado, en el hueco del centro · «Este no vale», `cortinaEl` sobre la hoja · «¡Sin letras!», donde el turno (`turnoEl({ art })`): la hoja no se mueve | 13d, 13e, 13f |
| mirando (`you: null`) | quien mira | como quien espera, sin cuadro | «Estás mirando» | |

- **Dorado y con lo que hay que hacer, me toca; azul y con la cara de otra persona, espero.** Quien mire la pantalla tres segundos tiene que saber cuál de las dos.
- **El cuadro de escribir**: con el foco desde que empieza el dibujo y siempre que vuelva a poder; Intro lo manda y lo vacía; 60 letras; sin corrector, ni sugerencias, ni mayúsculas automáticas. Si el servidor dice `fast`, se guarda y se manda solo. No se borra nada a medio escribir porque llegue un `tb_room`.
- **La hoja no se mueve mientras se dibuja**: ni un mensaje, ni un aviso, ni el teclado cambian su sitio. Los avisos van en huecos que ya están.
- El último dibujo se ve entero antes del camino, del final o del turno siguiente (`animMs`).
- **Quien dibuja y no ha mirado su palabra la tiene delante**: sobre la hoja, «Primero, mira tu palabra» y «Ver mi palabra». Pasa si se le va el rato de mirarla, si le llega el lápiz a mitad y, a dúo, con cada palabra nueva («¡Sí! Era PARAGUAS. Ahora, mira tu palabra nueva.»).
- «Avisar», arriba, lo tiene todo el mundo menos quien dibuja: `avisarEl()` en una ventana. Después, `tapadaEl({ onShow })` sobre esa lámina, solo en su pantalla y hasta que toque «Volver a verlo» o empiece el dibujo siguiente. Lo demás no cambia.
- **En 1.º y 2.º, menos botones**: `mountLienzo` con `shapes: []` y seis colores, y «Más» para los demás.

### 14.3 Entrar, esperar y acabar (C)

- **Crear** (02): `Options` y «¡Crear sala!». «De 4 a 12 personas, de tu clase». Si está en más de una clase, «¿Con qué clase?», una fila de botones. Las materias con menos de 8 palabras en ese curso no salen. No se recuerda nada en el aparato: siempre se abre con lo de salida.
- **«Mesas de tu clase»**, arriba y solo si hay alguna: «Mesa del cohete · 3 de 4 · Entrar». Con `class_wait`, en vez de las opciones: «Se juega cuando tu profe abre las mesas.» y esa tira. Al profe, ahí mismo: «¿Toda la clase? Repártela en mesas», que va a §8.
- **Espera** (02b): los equipos como están (`people[i].team`), «Cambiarme aquí» (`tb_me { team }`), el código, en grande y lo primero («Dilo en clase»), y debajo, más pequeño, invitar (solo amistades de esa clase), «La partida» con «Cambiar», y «Así se juega» en tres dibujos. Debajo, lo de cada cual: «Prefiero adivinar» y, si puede, «Contestar con fichas». En una mesa repartida no hay código, ni invitar, ni «Cambiar»: «Empieza tu profe.»
- Los equipos se llevan una persona de diferencia como mucho: si alguien se cambia y se descuadran, el servidor mueve a quien no había elegido (`place`). De cada uno se enseñan tres sitios como poco, y uno libre si aún cabe alguien. `advice` y `fits` ponen la frase y su botón.
- **Final** (10): `finalEl` con el equipo (o las personas, o cuántas a dúo). En dorado, solo si ha ganado mi equipo o yo (`mine`); si no, en azul, con quién ha llegado y **lo nuestro, que es verdad**: «Habéis acertado 7. ¿La revancha?», con las caras de los míos (10-final-otro-equipo). Con 0 o 1 aciertos, «¡Vaya dibujos! ¿La revancha?». Después, «Lo mejor de la partida» (§3.6) y la galería. **Los premios no tapan nada**: los logros y subir de nivel se dicen en una línea, y la fiesta sale al irse de la mesa, en una pantalla tranquila (`premios.js`). De cada frase de `BEST`, hasta el primer «!» o punto es el título, y lo demás el texto; la palabra, en mayúsculas; los números, en letra hasta diez. Las láminas se piden de una en una (`red.fetch`). Al tocar una, `abiertoEl`: se repite en grande, con «Avisar». «¡Otra!» y «Salir», como en los demás.
- **Escape** no saca del final ni de una mesa repartida: con esa tecla se cierran los dibujos de la galería.
- **«Tu mesa: la del cohete · Entrar»** (`tb_called`, `tb_session.called`): una banda arriba, en cualquier pantalla, con su propia hoja (`dibuja-tumesa.css`). Con `busyPlaying()` espera. Se quita al entrar o si esa mesa se cierra.
- **Unirse con código**: si es de otra clase, «Esa mesa es de otra clase.» y nada más de ella.
- **Ayuda** (`ayuda/dibuja.js`): cómo se juega en seis frases con sus dibujos, las tres maneras, con teclado, «En voz alta manda la confianza: dice la verdad quien dibuja» y «Si algo no está bien, toca "Avisar"».

### 14.4 Textos nuevos

Los de reglas, opciones, finales y respuestas están en `opciones.js`, `adivinar.js` y `online.js`: no se escriben dos veces. Los de las pantallas, en las capturas. **Estos no los ha visto el dueño** (a `D/RESUMEN.md`):

| Dónde | Texto |
|---|---|
| `¡Mirad al profe!` | «¡Mirad al profe! La partida os espera.» |
| Lápiz quitado | «Tu profe te ha quitado el lápiz por ahora. Puedes adivinar.» |
| `letters`, a quien dibuja | «¡Sin letras! Solo dibujos.» |
| `halt` | «Este no vale. ¡Otro!» |
| `pencil` | «Ahora dibuja LEO.» |
| `wait` · `move` · `join` y `merge` | «Esperamos un turno a Los Rotus.» · «VEGA pasa a Las Ceras: así sois más.» · «Los Rotus y Las Tizas se juntan.» |
| `bell` · `tie` | «¡Última vuelta!» · «¡Empate! La última, todos a la vez.» |
| `left` · `rest` | «LEO se ha ido.» · «LEO descansa un rato.», como en las cartas |
| «¡La tienen!», 3 segundos | «Deshacer» |
| Espera | «Prefiero adivinar» · «No te tocará dibujar. Solo lo ves tú.» · «Contestar con fichas de letras» · «Una lista de tu profe» |
| Crear | «Mesas de tu clase» · «¿Con qué clase?» · «¿Toda la clase? Repártela en mesas» |
| Repartir | «¿A qué jugáis?» · «¿Quién ha venido?» · «Mezclar otra vez» · «Como la última vez» · «¿A qué mesa va LEO?» · «Aquí» · «Déjalo» · «Que conteste con fichas» · «Acabar todas a la vez» · «¡Repartir!» · «Falta ALBA» · «Repartir otra vez» · «sin permiso en línea» |
| Cuadrícula | «Ver palabra» · «Enseñar palabras» · «Tapar palabras» · «¿Seguro?» |
| Avisos | «Han avisado de un dibujo» · «Si la pizarra está encendida, apágala antes de mirarlo.» · «Ver quién ha sido» · «Visto. Borrar el aviso» · «Lo miro luego» · «Volver a verlo» |
| Turnos | «Si fallan, os toca» · «¡Prepárate para adivinar!» · «Solo lo ves tú y no mueve la ficha.» · «Se ha salido el color: hay un hueco abierto. Pulsa Deshacer» · «Vamos a por otra» |
| `moved` | «Tu profe te ha sacado de esta mesa. Mira si te ha puesto en otra.» |
| Cuándo se juega | «Tu clase puede jugar: siempre · solo cuando yo abra mesas · nunca» |
| Quien va cerrando | «¡Hasta aquí por hoy! Mirad los dibujos.» · «Que jueguen otra» · «Última vuelta en todas las mesas. Al acabar, verán sus dibujos.» |
| Mirar la palabra | «Primero, mira tu palabra» · «Ver mi palabra» · «Ahora, mira tu palabra nueva.» |
| Llegar tarde | «Estás mirando. En la siguiente juegas.» · «NORA mira y entra en la siguiente» |
| Premios en el final | «Logro nuevo: Primer trazo. Lo celebras al salir.» |
| Mis listas | «Mis listas» · «Pega aquí tus palabras, una por línea.» · «Traer de Tus crucigramas» · «Con pocas, se repetirán.» |

Español de España, frases cortas, sin dar por hecho niño o niña ni reñir a nadie. El profe es «tu profe».

### 14.5 Sonido

`views/dibuja/sonido.js`, propio, con WebAudio, como `ajedrez/sonido.js`: `dibSfx.play(nombre)`. **De salida, apagado**: hay 19 portátiles en la misma clase. Se enciende con el altavoz de la mesa, y eso se recuerda en ese ordenador. Respeta el volumen de efectos.
Suenan: que te toca, un acierto, se acabó el tiempo, el dado, la ficha, el marco, «¡Sin letras!» y «¡Mirad al profe!». Los útiles, casi nada. El lápiz al pintar, no. Las letras que escribe otra persona, no. **Todo lo que suena se ve.**

### 14.6 En un portátil sin ratón

Vale para todas las pantallas, también las del profe: nada se arrastra · nada pide mantener una tecla ni un botón · nada sale solo al pasar por encima · botones de 44 píxeles o más · Intro acepta, Escape cierra · en 1366×657 lo que hay que tocar se ve sin bajar. La tarjeta tapada se enseña y se tapa con un clic o con Espacio, y se tapa sola a los pocos segundos.

## 15. Accesibilidad

- **Todo con teclado**: elegir, ver la tarjeta, dibujar (flechas y Espacio; `lienzo.js`), contestar, fichas (se escriben), avisar, y las del profe. El foco va al cuadro al empezar a adivinar y al título al cambiar de pantalla; nunca salta a mitad de una palabra.
- **Nada solo por el color**: los equipos llevan forma y nombre; el turno, texto; las marcas del profe, texto; los 12 colores de dibujar, su nombre.
- **Letra grande, letra para dislexia y alto contraste**: caben en 1366×657 y en 390×844 sin tapar la hoja.
- **Menos movimiento** (el ajuste o el del sistema): la ficha llega sin recorrer el camino, sin confeti, la galería sale hecha.
- **Lector de pantalla**: dice de quién es el turno, lo que va diciendo el equipo, si has acertado, cuál era y quién sigue, por `role="status"`, de uno en uno; el reloj, a los 30 y a los 10 segundos. **Lo que hay en el dibujo no lo dice nadie**: es un juego de mirar, y la ayuda lo cuenta claro. Sirve en voz alta, con alguien del equipo al lado que lo describa.
- **Quien no puede o no quiere dibujar**: «Prefiero adivinar», y solo lo sabe esa persona. **A quien le cuesta escribir**: fichas a cualquier edad, si se las pone su profe. **Quien necesita tiempo**: «Con calma».
- Recta y círculo, para quien tiene menos pulso.

## 16. Versiones

- **`TABLES_CLIENT` = 3** (`version.js`) y `CLASSIC_GAMES.draw.client` = 3: quien tenga la página vieja abierta sigue jugando a las cartas y al ajedrez; al ir a dibujar, «Hay una versión nueva» (`client_outdated`). La página vieja no hace caso de un `tb_…` que no conoce.
- **`VIEWS_VERSION`** (`shared/version.js`): cambian vistas que ya estaban. Sube **una** vez, al cierre, a la siguiente de la que haya en ese momento, y se rehace la foto de `aula-version-vistas`.
- La tinta no lleva versión: un dibujo vive lo que su mesa. Solo los avisados pueden ser de días antes: si el formato cambia alguna vez, esa migración vacía `draw_reports`.
- Una mesa guardada antes de un reinicio que no se entienda después se cierra con `broken` y se paga lo jugado (CL §7).
- **Si hay que volver a la versión 14, antes se borran los dibujos avisados**: `DELETE FROM draw_reports;`. Aquella versión no sabe que existen: los pondría en «Descargar los datos» de quien dibujó y de quien avisó, con el número de cuenta de quien avisó, los llevaría en las copias y no los borraría a los 15 días. Está en los pasos de docs/DEPLOY.md §9.2.

## 17. Reparto

Los encargos, listos para copiar, están en `D/plan/PARTES.md`.

### 17.1 Paso 0: una persona, antes que nadie

1. Poner en la rama de la próxima salida los archivos nuevos del juego y este documento, y aplicar `base-salida14.diff` (en la rama `dibuja`, `base.diff`). Pasan todas las pruebas de «Ya hechas» (§18), las de Clásicos y las del ajedrez.
2. La dirección nueva en `core/routes.js` y `GAMES.draw` en `clasicos-sala.js`, con las vistas de §14.1 vacías y **su firma definitiva**.
3. `server/routes/draw.js` con todas las rutas de §9.3 y la forma exacta de cada respuesta; lo que aún no exista en el servicio, con datos de mentira marcados `// PASO 0`.
4. Comprobar que arrancan los robots, que ya vienen en el parche, y que se entra con un navegador: `node tests/dibuja-robots.mjs --libres 1` pone una clase de 19 que juega sola y deja un sitio; con `--profe`, la clase la da quien entra. Es con lo que B, C y D miran sus pantallas.

### 17.2 Las cuatro partes

| Parte | Suyo | Se prueba sola |
|---|---|---|
| **A · Servidor** | `server/**` de este juego: `realtime/tables-lib/*`, `services/draw.js`, `services/draw/*`, `routes/draw.js` · `shared/clasicos/**` · `content/dibuja/`, `tools/validar-dibuja.mjs` · en archivos comunes: `services/{classics,users,accountData,groups}.js`, `lib/dbCopy.js`, `data/achievements.js`, `shared/catalog.js`, `routes/online.js` · `docs/API.md` · `tests/**/dibuja-{rest,avisos,informe,logros}*`, y las de servidor que ya hay; `tests/dibuja-{robots,carga}.mjs` | robots por WebSocket y peticiones |
| **B · El profe** | `views/mis-clases/profe-dibuja.js` y lo que cuelgue de él (`profe-dibuja/*.js`) · `views/dibuja/profe.js`, `css/views/dibuja-profe.css` · en comunes: `mis-clases.js`, `mis-clases/{profe-clase,profe-seguimiento}.js`, `panel-profe.js`, `logros.js`, `privacidad.js`, `perfil/clasicos.js`, `art/avatars.js` · `docs/{CONTROL,CLASES}.md` · `tests/unit/dibuja-profe-navegador*` | robots, y los alumnos de verdad en otra pestaña |
| **C · Entrar, esperar y acabar** | `views/dibuja/{crear,espera,final,fuera,opciones}.js`, `views/ayuda/dibuja.js`, `css/views/dibuja-fuera.css` · en comunes: `clasicos.js`, `clasicos-{crear,cola,sala}.js`, `clasicos/comun.js`, `unirse.js`, `juegos.js`, `ayuda.js`, `ayuda/clasicos.js`, `online/{tables-client,clasicos-global}.js`, `css/views/{clasicos,ajedrez}.css` · `tests/unit/dibuja-entrar-navegador*` | robots con un sitio libre |
| **D · La mesa** | `views/dibuja/{mesa,avisos,sonido,teclado}.js` y `views/dibuja/{piezas,lienzo,lamina,pintor,pulso,formas,red}.js` · `css/views/dibuja{,-arte,-lienzo}.css` · `art/clasicos/dibuja*.js` · en comunes: `css/base.css` · `tests/unit/dibuja-{mesa,lienzo,pantallas}-navegador*` | robots, dibujando y adivinando |

**Lo que se dan unos a otros**: A → todos: §4, §5.3, §8 y §9.3, que ya funcionan o ya contestan con su forma · C → D: la sala monta `mountDibuja` (§14.1) · C → B y D: `tables.look`, `teach`, `tell`, `me` · D → B y C: `mountLamina`, `thumbEl`, `createRed`, `eyeOf`, `caraEl` · B → D: `avisarEl`, `tapadaEl` · C → B: `Options`.
**Una mano por archivo.** Un cambio en un archivo ajeno se pide a su dueño; no se hace. Si hay que cambiar un mensaje o una respuesta, lo cambia A, lo escribe aquí y avisa a los demás.
Nadie toca `shared/version.js`, la foto de vistas, `docs/{SPEC,CLIENT,CLASICOS}.md` ni `core/routes.js`: paso 0 y cierre.

### 17.3 Orden y cierre

Paso 0 → A, B, C y D a la vez → **cierre**, una persona:
1. A con B, y A con C y D, contra el servidor de verdad. Quitar todo lo que diga `// PASO 0`.
2. La clase entera en navegador (§18, «Cierre»).
3. Repaso de lo escrito: sin nada que sobre, sin nada dos veces, y lo que cambió, en este documento.
4. `VIEWS_VERSION` y su foto, una vez.
5. Todas las pruebas del proyecto, por archivos.
6. SPEC, CLIENT, CLASICOS: que hay tres clásicos.
7. `D/RESUMEN.md`: lo que se ve distinto de lo aprobado, y lo que el dueño no ha visto (§14.4 y las capturas 13).
8. **Capturas al dueño, y su permiso, antes de publicar.** Mejor no publicarlo un día de clase por la mañana.

## 18. Pruebas exigidas

### 18.1 Ya hechas

| | Archivos `dibuja-*` | |
|---|---|---|
| Reglas, opciones, voz y motor de mesas | `reglas`, `opciones`, `voz`, `motor` | 108 |
| Palabras | `adivinar`, `palabras`, `mazos`, `lista` | 47 |
| Tinta | `tinta`, `relleno`, `laminas`, `formas`, `pulso`, `red` | 54 |
| Navegador | `lienzo-navegador`, `pantallas-navegador` | 39 |
| Servidor | `partida`, `clase`, `clase-19`, `datos`, `forma`, `premios`, `reinicio`, `tinta-mesas`, `profe-motor`, `profe-red`, `profe-cliente`, `ejemplos` | 69 |
| REST, avisos, informe y logros | `rest`, `avisos`, `informe`, `logros` | 24 |
| Lo que salió al intentar romperlo | `cierre` | 11 |
| Las pantallas, por partes | `mesa-navegador`, `entrar-navegador`, `-sala`, `-final`, `profe-navegador` | 54 |
| La clase entera, con navegador | `clase-navegador` | 2 |

Y a mano, porque tardan:
- **Mil partidas al azar**, `node tests/dibuja-robots.mjs --partidas 100 --semilla k`: de las tres maneras y en voz alta, con gente que se cae, se va, vuelve y avisa, y un profe que para, borra, quita lápices, pausa y cierra. Mira la forma de cada mensaje y que la palabra no salga. 1.139 partidas (semillas 2 a 12) sin un fallo.
- **La carga**, `node tests/dibuja-carga.mjs` (§5.3).
- **La versión anterior** (`salida-14`) con esta base de datos: arranca, dice que la mesa de dibujar no se recupera, recupera las de cartas y a quien estaba dibujando le dice que se ha perdido.

Las que no se pueden romper: **`forma`** (la palabra no sale de donde debe, buscada en el texto de cada mensaje; y cada `tb_room` tiene justo los campos de §4.4) · **`clase`** (la puerta, al crear, entrar, mirar, invitar, volver y empezar) · **`clase-19`** (cuatro mesas a la vez, con tinta, quien llega tarde y «Ir acabando») · **`reinicio`** · `clasicos-contrato`, que lee este documento.

### 18.2 Por partes

**A**
- REST: cada ruta con nadie, con un alumno, con otro profe y con el suyo; y la forma exacta de lo que sale.
- Avisos: 15 días, «Visto. Borrar el aviso», borrar la cuenta de quien dibujó y la de quien avisó, `now` con la partida viva y con la partida acabada. Un alumno no puede leer ninguno.
- Informe: solo lo de §9.5. Se busca en el **texto** que no salga quién falló ni de quién era.
- Listas por REST: 9, 10, 60 y 61 palabras; con palabrotas; la de otro profe; borrada con la mesa esperando.
- Logros: cada uno se puede conseguir; en voz alta, los de palabras no; a dúo siempre con la misma persona, hasta su tope; con el juego apagado no salen los que faltan.
- Limpieza: a los 15 días y al año, y no deja vivo el proceso al cerrar.
- **Mil partidas al azar** con los robots, que dibujan, aciertan, se van, vuelven, avisan y un profe que para, borra, quita lápices y pausa: todas acaban, sin un error y sin que la palabra salga de donde debe.
- Carga: tres clases de 25 a la vez, con tinta: memoria, procesador y retraso, apuntados aquí.
- La versión anterior arranca con esta base de datos, y una mesa de dibujar guardada se cierra sin impedirlo.

**B**
- Repartir a 19 con dos que faltan y una que llega tarde; mover a alguien; «Mezclar otra vez»; «Como la última vez» con alguien que ya no está; repartir otra vez con mesas abiertas. En 1366×657 y 1920×969, solo con clics y solo con teclado.
- Cinco mesas con tinta en directo durante cinco minutos: sin tirones y sin que suba la memoria. Cortar la wifi y volver.
- Cada botón de §8.4, visto en la pantalla de quien juega.
- Palabras tapadas: no están en el DOM, ni en `title`, ni en `aria-label`.
- Pegar 40 palabras con tres que no valen; traer de los crucigramas, y que sin ellos no salga el botón.
- «Mis clases», logros, perfil y panel, como estaban para quien no juegue a esto.

**C**
- Crear: sin clase, con una, con tres, con «solo cuando yo abra mesas», con «nunca», con el permiso en línea en `off` y con el juego apagado. El profe.
- Espera con 2, 3, 4, 5, 9 y 12; cambiarse de equipo en dos pantallas a la vez; en una mesa repartida no se puede empezar ni invitar.
- «Tu mesa» a mitad de otra partida: no interrumpe, y sale al acabar.
- Los seis finales; la galería con 40 dibujos, y con uno borrado y otro parado.
- El código de una mesa de otra clase; un enlace viejo; el «atrás» del navegador en cada paso.
- Las cartas y el ajedrez, de punta a punta, como antes.

**D**
- Una partida entera de cinco, mirando las cinco pantallas a la vez, en cada momento de §14.2. A dúo, todos contra todos, con fichas y en voz alta.
- **La hoja no se mueve** (0 píxeles) mientras se dibuja, con mensajes llegando, en los cinco tamaños.
- Escribir cien palabras seguidas con mensajes llegando sin perder una letra ni el foco.
- La tarjeta con Espacio y con clic mientras se dibuja con el panel táctil. Con teclado solo, una partida entera.
- Cortar la wifi dibujando, 12 segundos, y que en todas las pantallas acabe el mismo dibujo.
- Procesador frenado ×4: mover el lápiz, 40 ms como mucho en 95 de cada 100; el turno siguiente pinta en menos de medio segundo.
- Pausa del profe a mitad de un trazo; lápiz quitado a mitad de un trazo; dibujo parado.
- Lector: un aviso por cosa que pasa. Menos movimiento, letra al 200 %, alto contraste.
- Todo, en Chromium y en el motor de Safari.

Tamaños: **1366×657 y 1920×969** primero; después 1024×768, 820×1180 y 390×844 (también con teclado).

### 18.3 Cierre

`tests/integration/dibuja-clase-navegador.test.js`: 19 personas y su profe contra el servidor de verdad, dos y el profe con navegador (uno dibuja con clics de panel táctil, otra adivina) y los demás, robots. Reparte, empieza, juegan una partida corta entera, para un dibujo, «¡Mirad al profe!», alguien se cae y vuelve, «Ir acabando», final y «¡Otra!».

**Se da por hecho cuando** el profe reparte a 19 en menos de dos minutos sin leer instrucciones, las cuatro mesas juegan dos partidas en media hora en portátiles sin ratón, a alguien se le cierra la tapa y vuelve, todas acaban a la vez, y nadie ha tenido que preguntar qué hacer ni a quién le toca.

## 19. Después, y lo que no se sabe

**Segunda versión, por este orden**
1. **Toda la clase con la pizarra**: dos equipos grandes, dibuja una persona y se ve proyectado. No entra ahora: pide sus pantallas, y en la mesa caben 12 personas y 10 mirando. Mientras, para las 19 a la vez están las mesas y «Ir acabando».
2. Elegir entre cuatro, para quien aún no escribe (`choices()` ya está).
3. Entrar a mitad de una partida. 4. Guardar un dibujo propio. 5. Letras pista por letras (`hintOrder()` ya está).

**Decidido aquí y fácil de cambiar**: con una falta de ortografía vale y se enseña bien escrita · escribir letras no anula solo: decide el profe · lo avisado se borra a los 15 días · equipos a suertes, y se pueden cambiar en la espera · «Dibuja y adivina» va primero en el menú, con «¡Nuevo!» (se quita a mano en `clasicos.js`) · tiempos (`TIMES`), largos (`LENGTHS`), premios (`PRIZES.draw`), 12 letras con fichas (`DECK.tiles`) · sonido apagado · sin sorteos trucados: ni el dado ni las palabras ayudan a nadie.

**No se sabe**, y solo se verá en clase:
- Si se entiende a la primera a quién le toca, y si un minuto basta con el panel táctil. Las duraciones (10-12 minutos la normal con cuatro o cinco personas) son de una simulación.
- Si la dificultad y el curso de cada palabra son los buenos; en 1.º, si leen su tarjeta y ordenan las fichas.
- La wifi del colegio con 19 a la vez, y un portátil, un iPad y un iPhone de verdad: todo lo medido es en un ordenador de trabajo, con retrasos imitados.
- Si quien espera se aburre. Con 19 en mesas de cinco le toca algo el 72 % del tiempo.
- Si la moneda por palabra es la justa.

## 20. Lo que decide el dueño

1. **¿Pueden jugar también en casa, o solo cuando tú abras mesas?** Recomendado: **siempre, con la gente de su clase**, y que lo cambies en cada clase cuando quieras. En casa no hay un profe mirando, pero sí «Avisar», y te llega.
2. **Si alguien escribe la palabra en vez de dibujarla.** Recomendado: el juego se lo recuerda («¡Sin letras!») y **lo anulas tú** con «Este no vale», aunque ya la hayan acertado. En casa, solo el recordatorio: anularlo entre alumnos se usaría para fastidiar.
3. **Tres ayudas que no están en el juego de siempre**: la línea recta y el círculo, adivinar en secreto mientras juega el otro equipo, y cambiar de palabra una vez. Recomendado: **dejarlas**. No cambian quién gana.
4. **«Lo mejor de la partida», ¿con nombres?** Recomendado: **sí**, como en la lámina que aprobaste, y que a cada cual le salga siempre una suya.

Y si quiere, la lista de palabras con duda: `D/plan/PARTES.md`, anexo. Se dejan, y se quitan las que él diga.
