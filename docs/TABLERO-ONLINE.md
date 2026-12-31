# «El Gran Viaje» en línea: contrato técnico

Cómo se construye el modo de tablero entre varios. **Qué se juega** lo mandan las reglas aprobadas por el dueño (§1) y, del dibujo y los
mapas, docs/TABLERO.md y docs/TABLERO-MAPAS.md. Este documento dice **quién hace cada archivo y cómo se hablan**. Los nombres, los
tiempos y las formas están además en código, y si no coinciden manda el código:

| Qué | Dónde |
|---|---|
| Nombres de mensajes, fases, tiempos, animaciones, minijuegos, premios | `shared/tablero/online.js` |
| Un mensaje de ejemplo de cada clase, con su forma exacta | `public/dev/viaje-ejemplos.js` (`EXAMPLES`, `C2S_EXAMPLES`) |
| Que todo lo anterior cuadre entre sí y con las reglas | `tests/unit/tablero-contrato.test.js` |

**[S]** marca lo que se ha decidido aquí sin estar en las reglas: se construye así y se puede cambiar sin romper nada.

## 1. Lo que se juega, en corto

Salas privadas con código, de **2 a 6 cuentas**, sin invitados y sin bots. Tres mapas (`estelar`, `solar`, `juguete`), 3, 4 o 6 emblemas.
Por turnos: tirar, elegir casilla, contestar. **La pregunta del turno la contesta solo quien juega**; los demás la miran, y al acabar ven la solución. No hay puntos.

- **A una estación se llega con el número justo**: si está a 5, hay que sacar un 5. A la Gran Estrella se llega aunque sobren pasos. Antes de tirar se ve qué número hace falta. En «Más opciones», «Partida rápida: pararse en las estaciones» (`quick`), apagada, deja pararse de paso.
- **Un minuto para cada decisión**, y en cuanto se decide se sigue. El reloj solo se ve en los últimos 15 s. En «Más opciones», «Decidir deprisa» (`hurry`), apagado, pone tiempos cortos con el reloj a la vista.
- **Dos preguntas** en una estación que falta, en la Gran Estrella y con la ballena. La ballena y los minijuegos son de todos a la vez.
- **Una sorpresa por mapa**: ballena, órbita que gira o tren. **Un minijuego** para todos al acabar las rondas 3, 6, 9…: quien lo supera elige un objeto; quien no, no. **Un objeto** guardado como mucho.
- **Fallar no quita nada.** Cada **3 aciertos** en tu turno en casillas que no son una estación que te falta dan un objeto (`RULES.hits`): las tres estrellitas del pasaporte. Con «Solo el tablero» no hay.
- Cuando alguien acierta la pregunta final se **completa la ronda**; si llegan varios, ganan juntos. Reloj opcional.
- Nadie roba ni pierde emblemas, nadie queda señalado, no hay chat (solo los gestos y frases de siempre) ni puestos.
- «Con todo» o «Solo el tablero»; en «Más opciones», cada cosa por separado.

**No se hace todavía**: la clase por mesas a la vez con pizarra y el modo de un solo ordenador. Para no cerrarles la puerta: las
funciones del turno reciben el turno (`now`) como parámetro, `moveTrain()` ya admite otro número de pasos y las piezas de los minijuegos no saben de salas.

## 2. Archivos y quién hace cada uno

**Los cinco encargos**: **A** motor y hub · **B** minijuegos en el servidor · **C** pantallas de sala y partida · **D** pantallas de
minijuegos y objetos, con su arte · **E** las tres sorpresas sobre el tablero. Un archivo tiene **un solo dueño**; los demás lo leen. Todos existen
ya como esqueleto, con sus exportaciones y su interfaz en la cabecera. Si uno necesita algo de otro, lo pide; no lo escribe en su archivo.

| Archivos | De |
|---|---|
| `shared/tablero/online.js` · `version.js` · `public/dev/viaje-ejemplos.js` · `tests/unit/tablero-contrato.test.js` · este documento | contrato: **cambios pequeños y avisando a los demás** |
| `shared/tablero/{reglas,mecanicas,eleccion-reglas}.js` · `shared/tablero/mapas/` | reglas: no se tocan sin avisar (otra rama las está cerrando, §2.2) |
| `server/realtime/board.js` · `server/realtime/board-lib/*.js` · `server/routes/board.js` (por crear) · `server/db/migrations/540_board_rooms.js` | **A** |
| `server/realtime/board-lib/minis/` entera | **B** |
| `public/js/online/{board-client,board-global,room-path}.js` · `public/js/views/viaje.js` · `viaje-sala.js` · `viaje-sala/` · `public/css/views/{viaje,viaje-sala}.css` | **C** |
| `public/js/views/viaje-minis/` · `public/js/art/viaje/` · `public/css/views/viaje-minis.css` | **D** |
| `public/js/art/tablero/sorpresas/` · `public/css/tablero-sorpresas.css` · `public/js/art/tablero/{nucleo,piezas,camara}.js` · `public/js/art/tablero/mapas/*.js` | **E**, lo justo (§2.2) |
| Tests: `tests/{unit,integration}/tablero-motor*.test.js`, `tablero-kit.js` | **A** |
| Tests: `tablero-minis*.test.js` (**B**) · `tablero-pantallas*.test.js` (**C**) · `tablero-minis-pantalla*.test.js` (**D**) · `tablero-sorpresas*.test.js` (**E**) | cada uno |
| Demos sin servidor: `public/dev/viaje-sala.*` (**C**) · `viaje-minis.*` (**D**) · `tablero-sorpresas.*` (**E**) | cada uno |

### 2.1 Archivos compartidos

**Ya hecho** (no hay que tocarlo): todo pregunta por `ctx.services.boardRooms?.`, así que sin hub no cambia nada.

| Archivo | Qué se ha añadido |
|---|---|
| `server/realtime/lib/hub.js` · `server/realtime/crosswords-lib/hub.js` | código único entre los tres hubs (`newCode`), un solo asiento (`releaseSeat`) y, en el primero, `permissionChanged` |
| `server/index.js` · `server/services/accountData.js` | `recover()` y `serving()` al arrancar · `forgetUser()` |
| `server/realtime/gateway.js` | `conn.board` (`?board=1`, §4.1) |
| `server/routes/online.js` | `GET /api/online/rooms/:code?juegos=1&tablero=1`; sin `tablero=1`, una sala de este juego contesta 409 `client_outdated` |
| `server/lib/dbCopy.js` · `server/services/{images,sounds}.js` | las salas guardadas no van en las copias; no se borra una foto o un audio que nombren, ni los de `boardRooms.questionsInPlay()` |
| `shared/constants.js` · `public/js/views/panel-profe.js` | el interruptor `board` y su texto |
| `public/js/core/{routes,ws}.js` · `public/js/online/{global,gifts}.js` | rutas, `board` en la conexión, `board-global.js`, y que nada interrumpa en `viaje-sala` |

**Por hacer**, cada cosa de uno solo:

| De | Archivo | Punto exacto |
|---|---|---|
| A | `server/services/stats.js` | constante `MODES`: añadir `BOARD_MODE` al final |
| A | `server/data/achievements.js` | detrás de `victorias-online-1`, los tres de §9 |
| A | `docs/API.md` | sección nueva al final |
| C | `public/js/views/online.js` | tarjeta «El Gran Viaje» en `modes`, detrás de Sala privada, y su línea en `paintModes()` (`dataset.n`, `RestingLine`); banda «Volver» con `bd_session`; en `createRoom()`, `already_in_room` con `roomTarget()` |
| C | `public/js/views/unirse.js` | `check()`: pedir `?juegos=1&tablero=1`; tras `room.game === 'crosswords'`, lo mismo con `'board'`; en `MODE`, la entrada `board` |
| C | `public/js/views/{sala,cola,cruci-cola,cruci-sala}.js` · `cruci-sala/comun.js` | solo la rama `already_in_room`: `ctx.navigate(...roomTarget(e.details))` |
| C | `public/js/views/{ayuda,logros}.js` | nombre del modo en «hoy descansan» y su apartado · en `apagado.online`, `&& !control.modeOn('board')` |
| C | `public/js/art/tablero/momentos.js` | **solo** `victoryCeremony()`: varios ganadores y menciones, sin clasificación |
| D | `public/js/art/tablero/momentos.js` | **solo** `passportEl()`: el hueco del objeto (`player.item`) y «Descansando» (`player.away`), en `refresh()` |
| D | `public/css/tablero.css` | al final, bajo un título propio, lo de ese hueco |

`shared/version.js`: `'6'` es la de los guías, `'7'` la de este modo y `'8'` la de Planeta Brújula, que es la que va puesta con todo junto. Su foto está rehecha. Si después una pantalla usa algo nuevo de lo común, se rehace la foto. No hay que tocar `core/games.js`: es un modo del Trivial.

### 2.2 La mudanza

Las reglas puras y los datos de los mapas viven en `shared/tablero/`, y en `public/js/art/tablero/` queda un `export *` de cada uno. El arte y
la demo siguen importando de donde siempre. **Para unir la rama donde se cierran** (`$BASE`: el commit común; probado con un cambio de mentira en una copia):

```sh
F="reglas.js eleccion-reglas.js mapas/datos.js mapas/estelar-datos.js mapas/solar-datos.js mapas/juguete-datos.js"
F=$(printf 'public/js/art/tablero/%s ' $F)
git diff $BASE rama -- $F | sed 's#public/js/art/tablero/#shared/tablero/#g' | git apply -3   # sus cambios, en el sitio nuevo
git commit -am "reglas al día" && git merge rama                                               # dará conflicto en esos archivos…
git checkout --ours -- $F && git add $F                                                         # …y se queda el `export *`
```

Si allí aparece un archivo de datos nuevo, se mueve igual a mano. Después: `node --test tests/unit/tablero-*.test.js`.

**El solar a 3 y 4 emblemas** usa el reparto nuevo (`STATIONS_FOR` = `SOLAR_STATIONS`): siempre hay dos estaciones en la órbita que gira. En
apaisado, planetas, rótulos y parajes caben bien. **De pie** (390×844) los planetas también, pero algún paraje de adorno roza un puente
o la casilla de Lumi: lo ajusta E en `landmarkSpot()` de `mapas/solar.js`.

## 3. La partida

### 3.1 Estado de la sala (servidor)

`server/realtime/board-lib/hub.js` guarda por sala: `code`, `phase`, `hostKey`, `config`, `players` (Map por id), `banned`, `map`, `game`, `activityAt`.
De cada persona: `id` ('p1'…), `key` ('u7'), `userId`, `name`, `avatar`, `frame`, `guide` (el que llevaba al sentarse; docs/GUIAS.md §4.3), `level` (el de su insignia), `difficulty`, `conn`, `connected`, `disconnectedAt`, `graceTimer`, `restart`, `left`, `idle` (turnos seguidos sin tocar nada) y `stats` (§9).

`room.game`, solo datos simples (se guarda tal cual, §7):

```js
{ id, seq, mapa, packs,                    // packs: en qué ESTACIÓN cae cada planeta, barajado en cada partida
  trip, agenda, clockEndsAt, lastRound,    // startTrip() · agenda(), que se mira al empezar la ronda y ya no cambia
  phase, ms, endsAt, events, turn,         // turn: índice en players; null si juegan todos
  quick,                                   // partida rápida: destinos con reachable(…, { stops: true })
  players: [{ id, cell, emblems, item, hits, away, gone, brought }],   // en orden de TURNO, barajado al empezar
  now, question, whale, mini, done,        // lo de cada fase; done: índices de quien ha acertado la pregunta final
  asked, miniPlayed, miniSeen, forgiven, final }
```

El mapa no se guarda: `boardSpec(boardLayout({ mapa, planets: packs.length }), packs)` da siempre las mismas casillas en el servidor y en
cada pantalla, de pie o apaisada. En el solar, `reachable()`, `landing()` y `turnStart()` van sobre `specAt(base, trip.orbit.offset)`; `specAt()`, siempre desde el mapa **sin girar**.
A `agenda()`, `moveTrain()`, `spinOrbit()` y `winners()` quien se ha ido (`gone`) les llega con `away: true`. Un movimiento de `gone` se quita antes de mandarlo.

### 3.2 Fases

De la sala: `lobby → map → playing → finished`, y `paused` tras una actualización. `lobby → map` es «¡Despegar!».

**Elegir mapa** (`room.phase === 'map'`, `room.map.stage`): `vote` (solo con votación: 15 s, o 2 s desde que votan todos los conectados; se
puede cambiar el voto) → `draw` (con sorteo, empate o si no vota nadie) → `show` (6 s, o cuando quien creó la sala manda `bd_skip`). Con mapa fijo se va
directo a `show`. El resultado se decide en el servidor con `resolveVote()` y `resolveChoice()`.

De la partida (`game.phase`). «Se acaba» es lo que pasa si nadie hace nada. **min** es un minuto (`BOARD_TIMES.decideMs`), en las fases con `decide`; entre paréntesis, con «Decidir deprisa» (el `ms` de la fase). Lo decide `phaseMs()` en `game.js`:

| Fase | Dura | Quién | Mensajes | Se acaba |
|---|---|---|---|---|
| `turno` | **min** (15 s) | quien juega | `bd_roll` · `bd_retry` · `bd_item` (`dados`, `carta`) | juega el emblema si puede; si no, tira |
| `numero` | **min** (10 s) | quien juega | `bd_number` | el número con mejor destino |
| `destino` | **min** (15 s) | quien juega | `bd_go` · `bd_item` (`empujon`) | el mejor destino (`bestOption()`) |
| `palanca` (al pasar por el cruce o caer en él) | **min** (10 s) | quien juega | `bd_lever` | se queda como está |
| `planeta` | **min** (10 s) | quien juega | `bd_planet` | el de un emblema que le falte, o uno al azar |
| `pregunta` | `answerMs(dificultad, formato)` de quien juega | quien juega | `bd_answer` | cuenta como no contestada |
| `solucion` | 6 s; con alguien mirando, 4 al menos (`readMs`) aunque se pulse «Seguir» antes | quien juega | `bd_next` | sigue |
| `ballena-pregunta` | como `pregunta`: la más larga de las servidas | quien pueda viajar | `bd_answer` | cuenta como no contestada |
| `ballena-segunda` | como `ballena-pregunta`, 12 s al menos | quien pueda viajar | `bd_answer` quien falló · `bd_station` quien acertó | quien no elige se queda |
| `ballena-elige` | **min** (12 s) | quien falte por elegir | `bd_station` | se queda |
| `mini-explica` | 6 s; 11 la primera vez que sale ese juego | | | empieza |
| `mini-juega` | la suma de sus tramos (§8) | todos | `bd_play` | se juzga lo que haya |
| `mini-solucion` | de 8 a 15 s, lo que pida leerlas | todos | `bd_next` | |
| `mini-objeto` | **min** (5 s); si nadie ha superado el minijuego, no la hay | quien lo ha superado | `bd_card` | la primera carta: la suya, si tenía |
| `fin` | | | | la sala pasa a `finished` |

**Un turno.** `turno` → (`numero`) → `destino` → (`palanca`) → `pregunta` → `solucion` → (otra `pregunta` y `solucion`, con `try: 2`) → siguiente.

- En la Gran Estrella el turno empieza ya en `pregunta`. Con un solo destino y sin Empujón que usar, `destino` se salta.
- **Cometa**: el servidor tira solo otra vez, de 2 a 6, y vuelve a `destino` con `now.comet: true`. **Remolino**: salta y se acaba el turno, sin pregunta.
- **Destinos**: `reachable(spec, casilla, n, { emblems, stops: game.quick })`. Sin `stops`, solo los de llegada exacta (y la Gran Estrella, aunque sobren pasos). La pantalla calcula lo mismo con la misma función.
- **Estrellitas** (`lightStar()` y `starGift()` de `mecanicas.js`): se enciende una al acertar la primera pregunta del turno en una casilla que no es una estación que falta, ni la Gran Estrella. Con la tercera, `starGift()` da un objeto; si el hueco está ocupado, las tres se quedan encendidas y el objeto llega al empezar el primer turno con el hueco libre.
- **Lumi**: `planeta` y luego `pregunta`; no da emblema.
- **La palanca** (tren, y `crossesSwitch(path)`) va nada más llegar y antes de la pregunta. Se pregunta siempre, menos en la última ronda, y se dice a quién se llevaría cada vía (`leverSides()`). En una ronda en la que no sale el tren, `sides` va con las dos listas vacías: la pantalla dice en cuál sale y por qué estaciones pasa cada vía.
- **Objetos**: uno por turno. `dados` abre `numero`; `carta` (con su `n`) y `empujon` (con su `n`) van en un solo mensaje, porque la pantalla ya
  enseña antes a dónde lleva cada número con `itemNumbers()` y `reachable()`. El Empujón vale también tras un cometa.
- **En cuanto contesta quien juega, `solucion`**, para todos a la vez: ahí se sabe si ha acertado, qué ha contestado, la buena y la explicación. La ballena se cierra cuando han contestado todos los conectados que pueden viajar. Vale lo que llegue hasta 500 ms después del final.
- **Segunda pregunta**: del mismo planeta y distinta. No la hay si en todo el turno no se ha tocado nada **[S]**.
- **El tren** sale cada dos rondas (`RULES.train.every`; `trainRound(ronda)` dice en cuál), al acabarlas: la 2, la 4, la 6… Va después de «¿se acaba?» y antes del minijuego. En la última ronda ya no sale. La regla y sus bordes, en docs/TABLERO-MAPAS.md, «El tren del circuito».

**Fin de la ronda**, en este orden: ¿alguien en `done` o ha sonado el reloj? → `fin` · giro, o `ballena-pregunta` · minijuego si `agenda` es `'mini'` ·
ronda siguiente. Solo si no se acaba. El reloj (`clockEndsAt`) no corta un turno: al sonar pone `lastRound: true` y se acaba la ronda; lo mismo hace la
primera pregunta final acertada. Quien ya la ha acertado no vuelve a jugar en esa ronda: es la última.

**Ballena.** `whaleStops()` a todos los que acierten; quien tiene todos los emblemas no tiene a dónde ir: mira. Si no sube nadie, el suceso `ballena` lleva a todos con `moved: false`; si ya nadie puede viajar, pasa y saluda, sin preguntar.

### 3.3 Las preguntas

- `services.questions.pickQuestions()` con la dificultad de **cada persona**: la de su curso (`boardDifficulty()`), que puede cambiar en la espera, pasada
  siempre por `control.effectiveDifficulty()`. Nunca Experto. La dificultad de los demás **no se enseña**.
- **En cada turno, una**: con la dificultad y el historial de quien juega. Es la que ven todos, y se marca como vista solo a quien la contesta. En la ballena y los
  minijuegos, a los de la misma dificultad les tocan distintas si hay bastantes.
- Formatos: unir, ordenar y escribir, siempre (este cliente los sabe todos); **tocar el mapa**, **poner el reloj** y **pagar** (docs/HACER.md), solo si las pestañas de todos los que juegan saben enseñarlo (también la ven quienes esperan), y nunca en los minijuegos (§13). Sonidos: solo si los quieren **todos** los de la sala y el profe los tiene encendidos. Nada se repite en una partida mientras queden (`game.asked`).
- **Qué planetas se ofrecen**: los de quien crea la sala, encendidos y con al menos `BOARD_CONFIG.minQuestions` por dificultad (los paquetes propios, en total). Los 30
  de hoy pasan de sobra en cada una, también sin sonidos y sin contar las de tocar (Brújula, el que menos: 70 por dificultad). Se mira al crear, al cambiar y al despegar: si el profe ha apagado uno, `packs_short` con `details.packIds`.

### 3.4 Desconexión, abandono y quedarse solo

| Qué pasa | Qué se hace |
|---|---|
| Se cae la conexión | Se le guarda el sitio y **se le esperan 45 s** (`reconnectGraceMs`). Si es su turno en `turno`, `numero`, `destino`, `palanca` o `planeta`, el reloj espera, 45 s **en todo el turno**, y después sigue con el tiempo corto de la fase, no con el minuto; en una pregunta sigue corriendo y puede volver a tiempo, y para darlo por no contestado se esperan 6 s más. Si es otra persona, no se nota |
| Pasan los 45 s | `away: true`: su ficha se queda, su turno se salta (suceso `salta`) y no cuenta para nada; la órbita y el tren la llevan como a las demás. En una pregunta suya, se cierra y se ve la solución; lo mismo si se va |
| Vuelve | Sigue donde estaba con el tiempo que quede. En un minijuego recupera el suyo |
| Dos turnos seguidos sin tocar nada **[S]** | Como si no estuviera: «Descansando». Vuelve con «¡Ya estoy!» (`bd_here`) o haciendo cualquier cosa |
| Se va (`bd_room_leave`) | `gone: true`: se quita su ficha. No puede volver. Cobra lo que ya llevaba (§9) |
| Lo expulsan (`bd_kick`) | Lo mismo, y no puede volver a entrar. Solo quien manda, en la espera, en `finished` y jugando con quien esté desconectado o descansando **[S]** |
| Se va quien manda | Manda el siguiente conectado |
| Queda una sola persona | `fin`. Si ya había llegado a la Gran Estrella, gana (`'estrella'`); si no, `reason: 'solo'`: no gana nadie |
| No queda nadie conectado | La partida se para (sin gastar reloj) y a los 45 s se cierra la sala |
| Quien manda apaga el permiso, o lo hace un adulto | `leave` con `not_allowed` |

Salas quietas: se cierran a los 30 min en la espera y a los 10 al acabar (`closesAt`).

## 4. Mensajes

### 4.1 Reglas de todos

- WebSocket de siempre, JSON con `t`. Prefijo **`bd_`**. Un manejador por mensaje, sin `guests`: un invitado recibe el error de la pasarela.
- **`rid`**: lo pone el cliente en todos; vuelve en el mensaje que contesta (columna «Contesta») o en el `error`.
- **`game.seq`**: sube uno cada vez que cambia la fase (los tramos de un minijuego no son fases). Los mensajes de partida lo llevan: si es viejo, error `stale` y no pasa nada. Así un doble toque o un reenvío nunca cuentan dos veces. `bd_play` lleva además `n` (§8.1).
- **`now`**: el reloj del servidor. Todo plazo es una hora (`endsAt`), ya con el tiempo de las animaciones sumado.
- **`?board=1`** en la dirección del WebSocket (`BOARD_CLIENT`) → `conn.board`. Con 0, `bd_*` contesta `client_outdated` y la conexión no se enlaza sola
  con su asiento. Cada minijuego dice desde qué versión existe (`since`): quien tenga una menor descansa esa vez (`mini.resting`) y no recibe nada.
- **`?formats=3`**, el de todas las salas (`conn.formats`, docs/MAPAS.md §9): se apunta en el sitio al sentarse y cada vez que alguien vuelve (`member.formats`).
- Errores: `{ t:'error', rid, code, message, details? }`. Los de las otras salas (`not_in_room`, `not_host`, `wrong_phase`, `room_not_found`, `room_full`, `game_in_progress`, `banned`,
  `already_in_room` con `{ code, game }`, `rate_limited`, `validation`, `locked`, `online_off`…) y los de `BOARD_ERRORS`.
- Topes: `BOARD_RATES`, más el contador por IP de códigos que no existen (`rt-join-miss`), que es común a los tres juegos.

### 4.2 Lo que recibe cada persona: `bd_room`

La instantánea **entera**, con lo suyo. Se manda al entrar, al volver y cada vez que cambia algo de la sala o de la fase. Pesa unos 2,5 KB.

```jsonc
{ "t": "bd_room", "rid": "v24", "now": 1800000000000,
  "room": { "code": "KM7RT", "game": "board", "phase": "playing", "hostId": "p1", "maxPlayers": 6,
    "config": { "map": { "modo": "voto", "mapa": null }, "emblems": 3, "packs": ["espacio","animales","historia"], "quick": false, "hurry": false, "surprise": true, "minis": true, "clock": 30 },
    "packs": [{ "id": "espacio", "name": "Planeta Cosmos", "subject": "Espacio", "emoji": "🌌", "colors": ["#7C5CFF","#4B3BC4","#FFD166"], "style": "rings", "custom": false }],
    "players": [{ "id": "p1", "userId": 11, "name": "Nora", "avatar": "michi", "frame": null, "guide": "lumi", "level": 7, "connected": true }],
    "map": null, "restart": null, "closesAt": null },
  "game": { "id": "g1", "seq": 41, "mapa": "juguete", "quick": false, "packs": ["historia","espacio","animales"],
    "trip": { "round": 2, "mechanic": "tren", "minis": true, "train": { "lever": "izquierda" } }, "agenda": null, "clockEndsAt": 1800001500000, "lastRound": false,
    "phase": "destino", "ms": 15000, "endsAt": 1800000015000, "turn": 0,
    "players": [{ "id": "p1", "cell": 28, "emblems": ["espacio"], "item": "empujon", "hits": 2, "away": false, "gone": false, "brought": false }],
    "now": { "roll": 3, "n": 3, "comet": false, "item": null, "options": [{ "id": 0, "path": [29,30,0] }, { "id": 29, "path": [29] }] },
    "question": null, "whale": null, "mini": null, "final": null,
    "events": [{ "t": "dado", "player": 0, "n": 3 }] },
  "you": { "id": "p1", "index": 0, "isHost": true, "difficulty": 2, "difficulties": [1,2,3], "invited": [], "moment": {}, "question": null, "whale": null, "mini": null } }
```

- **`room.players`** va en orden de llegada, solo con quien sigue; **`game.players`**, en orden de turno y con todos. Se casan por `id`. Color y forma de cada ficha: `PLAYER_STYLES[índice en game.players]`; en la espera, por orden de llegada.
  Si alguien se va durante la partida sigue en `room.players`, con `connected: false`, para tener su nombre.
- **`room.packs`** sigue a `config.packs`; en qué estación cae cada uno lo dice **`game.packs`**. Hay que pasarlos por `tripPacks()` en ese orden.
- **`hits`**: las estrellitas encendidas, de 0 a 3. Con «Solo el tablero» se queda en 0 y no se dibujan.
- **`room.map`** solo en la fase `map`: `{ stage, endsAt, votes: { p2: 'solar' }, among, winner, how, hops }`. Hasta que acaba `vote`, `winner`, `how` y `hops` son `null`. `how`: 'sorteo' · 'voto' · 'empate' · 'nadie' · 'fijo' (los de `mapReveal()`).
- **`room.restart`**: `{ back, expected, resumesAt }` en `paused`.
- **`you.moment`**: qué emotes puede mandar ahora (docs/EMOTES.md §8). En `solucion` hay calma para los demás si falla quien juega, que a todos se les enseña. En la ballena y los minijuegos, para quien no ha fallado, haya fallado alguien o no: si dependiera de los demás, su rueda diría que alguien ha fallado.
- **`you.invited`**: `userId` de a quién ha invitado y aún no ha contestado. En `finished`, `you` lleva además `rewards`, `wallet` y `paid: { game, win, why }`, y `game.final`, `{ reason, winners: [id], mentions: { id: mención } }`.

**`game.now`**, según la fase (si no, `null`):

| Fase | `now` |
|---|---|
| `turno` | `{ retry: packId\|null, brought, final: false }`: `brought` cambia «Volver a intentarlo» por «¡A por el emblema!» |
| `numero` | `{ item: 'dados', numbers: [2, 5] }` |
| `destino` | `{ roll, n, comet, item, options: [{ id, path }] }`: `roll`, lo que salió; `n`, con lo que mueve; `item`, el usado en este turno |
| `palanca` · `planeta` | `{ lever, sides }`: qué vía está encendida y a quién se llevaría cada una (§13) · `{ packs: [ids] }`: los que puede elegir |

**La pregunta.** `game.question`, igual para todos: `{ kind: 'turn'|'whale', why: 'casilla'|'lumi'|'emblema'|'final'|'ballena', packId, try, tries, answered: [ids] }`; en `solucion`, además
`right` (si ha acertado quien juega) y `next: 'segunda'|null`. **`you.question`**, la que ve cada uno: en un turno, todos la de quien juega; en la ballena, cada uno la suya (`null` a quien mira):

```jsonc
{ "q": { "id": "animales-2-121", "packId": "animales", "d": 2, "t": "multiple", "q": "¿Qué ave es esta?", "options": ["Un cuervo","Una lechuza","Un águila","Una paloma"], "image": {…}, "optionImages": null, "sound": null },
  "answer": null, "taken": false, "solution": null, "correct": null }
```

`q` es la pregunta pública de siempre (docs/API.md). `solution` (`{ correctAnswer, explanation, texts?, say? }`) y `correct` no llegan hasta `solucion` o, en la ballena, hasta que se cierra esa pregunta. En la ballena, de los demás solo se sabe **si han contestado**, nunca si han acertado.

**Quien mira el turno de otra persona** se reconoce por `game.question.kind === 'turn' && game.turn !== you.index`. Recibe la misma forma, con los mismos dibujos y opciones en el mismo orden, y no puede contestar:

- `pregunta`: `answer: null, taken: false, solution: null, correct: null`, haga lo que haga quien juega.
- `solucion`: `answer` y `correct` son **los de quien juega** (`taken: false` si no ha contestado), y `solution`, la misma que recibe esa persona.
- `q.d` va a `null` y `q.id` es otro ('4-1-2': ronda, turno e intento): el de verdad lleva escrita la dificultad de quien juega. Vale para saber si ha cambiado la pregunta, no para buscarla.

En la segunda pregunta de la ballena, `you.question` lleva además **`before`**: la explicación de la primera (o `null`), que si no se perdería al cambiar de pregunta.

**La ballena.** `game.whale: { can: [ids que pueden viajar], chosen: [ids] }` y `you.whale: { step: 'pregunta'|'elige'|'espera'|'mira', stops: [casillas]|null, choice }`. `'mira'`: ya tiene todos los emblemas; no se le pregunta ni se le espera. **Los minijuegos**, en §8. «Conectado», en todo este documento, es quien no está ni caído, ni `away`, ni `gone`.

Mensajes ligeros, para no repetir la instantánea:

| Mensaje | Cuándo | Forma |
|---|---|---|
| `bd_answered` | alguien contesta en la ballena (en un turno llega ya `bd_room` con la solución) | `{ seq, answered: ['p1','p2'], endsAt }` → se aplica a `game.question` y a `game.endsAt` |
| `bd_taken` | acuse a quien contesta | `{ rid, seq, answer }` |
| `bd_mini` | cambia algo del minijuego | `{ rid?, seq, now, mini, you }` → sustituyen a `game.mini` y se mezcla en `you.mini` |
| `bd_emote` | un gesto o una frase | `{ playerId, kind: 'emote'\|'phrase', i, em?, with? }`: índice de `EMOTES` o `QUICK_PHRASES`; `em`, el emote (docs/API.md §20.2.9) |
| `bd_session` | al conectar, al pedirla y si cambia el permiso | `{ now, on, canRooms, room: { code, phase, here }\|null, invites }` |
| `bd_room_left` | ya no estás | `{ code, reason }`: 'left' · 'kicked' · 'timeout' · 'closed' · 'mode_off' · 'not_allowed' · 'replaced' · 'restart_lost' |

### 4.3 Lo que manda el cliente

| Mensaje | Lleva | Contesta | Vale |
|---|---|---|---|
| `bd_session_get` | | `bd_session` | siempre |
| `bd_room_create` | `config` (parche de `defaultConfig()`) | `bd_room` | con permiso y el modo encendido |
| `bd_room_join` | `code` | `bd_room` | en la espera, o siempre si ya tenía sitio |
| `bd_room_resume` · `bd_room_leave` | | `bd_room` · `bd_room_left` | con asiento, también desde otra pestaña |
| `bd_room_config` | `config` (parche) | `bd_room` | quien manda, en la espera. Al cambiar los emblemas tienen que ir los planetas en el mismo parche |
| `bd_difficulty` | `difficulty`: 1-3 | `bd_room` | cada uno la suya, en la espera; una apagada baja a la permitida |
| `bd_kick` | `playerId` | `bd_room` | quien manda (§3.4) |
| `bd_start` · `bd_again` | | `bd_room` | quien manda; hacen falta dos conectados · desde `finished`, a la espera con lo mismo |
| `bd_vote` · `bd_skip` | `mapa` · nada | `bd_room` | fase `map`: `vote` · quien manda, en `show` |
| `bd_roll` · `bd_retry` | `seq` | `bd_room` | `turno` |
| `bd_item` | `seq`, `id`, `n` (no en `dados`) | `bd_room` | `turno`: `dados`, `carta` (1-6) · `destino`: `empujon` (uno de `itemNumbers()`) |
| `bd_number` · `bd_go` · `bd_lever` · `bd_planet` | `seq` y `n` · `to` (id de casilla) · `lever` ('izquierda' o 'derecha') · `packId` | `bd_room` | su fase |
| `bd_answer` | `seq`, `answer` (como en las demás salas; `null` = «Pasar», solo en las de tocar) | `bd_taken` | en `pregunta`, quien juega (a los demás, `not_your_turn` y no pasa nada); en la ballena, cada uno la suya. Una vez: repetirla devuelve el mismo acuse, o `stale` si ya se ha cerrado |
| `bd_next` | `seq` | `bd_room` | quien juega, en `solucion` · cada uno, en `mini-solucion` |
| `bd_guess` | `n`: 1-6 | `bd_guess` | «¿Qué número saldrá?»: jugando, en cualquier fase (§13) |
| `bd_station` | `seq`, `cell`: casilla, o `null` = «Me quedo» | `bd_room` | con `you.whale.step === 'elige'`; no se puede cambiar |
| `bd_play` · `bd_card` | `seq`, `n`, `play` · `seq`, `id` | `bd_mini` | §8 |
| `bd_here` | `seq` (no se mira) | `bd_room` | «¡Ya estoy!» |
| `bd_emote` | `kind`, `i`, `em?`, `to?` | `bd_emote` | con asiento |
| `bd_mute` | `playerId`, `on`: «No ver sus emotes» | `bd_room`, solo a quien lo pide | con asiento |

Los de partida **solo** los puede mandar quien juega, salvo donde la tabla de fases dice otra cosa; si no, `not_your_turn`.

### 4.4 Invitar

`bd_invite { userId }` → `bd_invite_sent { rid, inviteId, userId, expiresAt }`; al amigo le llega `bd_invite { now, invite: { id, code, game: 'board', mode: 'board', from, expiresAt } }`. `bd_invite_reply { inviteId, accept }` →
`bd_room`, y a quien invitó, `bd_invite_result { inviteId, userId, username, accepted }`. Reglas, topes y errores, los de los crucigramas. A un amigo con `conn.board` 0 en todas sus conexiones no se le invita: `friend_unavailable`.

### 4.5 Qué NO viaja, o no antes de tiempo

- La respuesta buena, la explicación y lo que se oye en una pregunta con sonido: con la solución. Los nombres de dibujo que la darían, tampoco.
- Si alguien ha acertado o fallado, y qué ha contestado. De quien juega se sabe al llegar la solución; en la ballena y los minijuegos, nunca.
- La dificultad de los demás (tampoco dentro de la pregunta que miran) y sus preguntas de la ballena. En los minijuegos, sus jugadas, sus fallos y si lo han hecho bien.
- La siguiente frase de Encender el cielo hasta contestar la anterior; qué cometa ha salido antes de tiempo; qué pareja es buena.
- Lo que ya está calculado y aún no se ha contado: el mapa elegido mientras se vota, o el siguiente minijuego (de `agenda` solo se sabe que habrá uno). Cuánto girará la órbita sí se sabe: es parte del juego.
- En la consola y los registros del servidor, nada de lo anterior con nombres.

## 5. Lo que se anima: `game.events`

El servidor calcula todo hasta la próxima decisión y lo manda junto. `endsAt` = ahora + `animMs(events)` + lo que dure la fase. Cada pantalla lo
reproduce **en ese orden y en ese tiempo** (`eventMs()`), y al acabar pone las fichas donde dice `game.players`. En los sucesos, `player` es el **índice** en `game.players`.

| `t` | Lleva | Qué se ve |
|---|---|---|
| `ronda` | `n`, `agenda` | «Ronda 3» y, si toca, «¡Al acabar esta ronda viene la ballena!» |
| `anuncio` | `what: 'ballena'` | va a empezar algo de todos |
| `turno` · `salta` | `player` | «¡Te toca!» o de quién es · «Leo está descansando» |
| `objeto` · `dado` | `player`, `item` · `player`, `n`, `second?`, `guessed?` | `board.roll(n)`; con `second`, los dos dados. `guessed`: quiénes lo han adivinado (§13) |
| `justo` | `player`, `n`, `cells` | ha salido el número que clava una estación que falta: «¡Justo, un 4!». `cells`: sus casillas. Con la Gran Estrella no sale (se llega aunque sobren pasos) |
| `mueve` | `player`, `path` | `board.move()` |
| `remolino` | `player`, `from`, `to` | `board.warp()` |
| `cometa` · `estrella` · `palanca` | `player` (y `lever`) | `board.comet()` · `board.starArrive()` · la palanca |
| `pregunta` | `player`, `packId`, `why` | `questionIntro()` |
| `emblema` | `player`, `packId` | `emblemCeremony()` con `auto`, sin botón |
| `estrellita` | `player`, `hits` | se enciende una en su pasaporte |
| `regalo` | `player`, `item` | se llenan las tres y el objeto entra en su hueco |
| `tren` | `path` (la vuelta entera, 16 casillas), `moves: [{ player, from, to }]` (puede ir vacío) | `moveTrain()` tal cual |
| `giro` | `spin`, `offset` (después), `next`, `moves: [{ player, from, to, path, moved, station }]` | `spinOrbit()`: `spin` es lo que ha girado; `next`, lo que girará |
| `ballena` | `moves: [{ player, from, to, moved }]` | `whaleRide()` de cada uno |
| `mini` · `premio` | `id` · `items: { [id de jugador]: objeto }` | va a empezar ese minijuego · lo que se lleva cada uno: el objeto con el que se queda |
| `baja` · `fin` | `player` | se ha ido y se quita su ficha · se acaba |

**Cuándo se anima.** Solo si `game.seq` es mayor que el último pintado **de esa partida** (`game.id`). La misma `seq` otra vez (alguien se conecta) no anima nada. Al entrar o volver se coloca todo sin animar.
Si la pantalla se ha quedado atrás (pestaña en segundo plano), se salta a lo último. Con «menos movimiento» se coloca y lo dice un cartel; el reloj no cambia.

## 6. El interruptor, los permisos y los códigos

- Interruptor propio **`board`** en el Panel del profe, encendido al publicar **[S]**; no depende del de salas privadas. Apagado: no se crean salas ni se entra, y se cierran las que esperan (`mode_off`); **las empezadas terminan**, sin «Otra».
- `online.assertAllowed(user, 'room')`, como cualquier sala privada: con el juego online en «solo privadas» se puede; en «apagado», no. Un cambio vale desde ya, también jugando.
- Un código no puede estar en dos hubs a la vez. Una cuenta tiene **un** asiento en los tres: entrar en una sala suelta el de la espera de otra; si está jugando, `already_in_room` con `details.game: 'board'`.
- Presencia: `presence.setPlaying(userId, { mode: 'board', code })`.

## 7. Las partidas sobreviven a una actualización

Como docs/AULA.md §4, con tabla propia (`board_saved_rooms`, migración 540) y `SAVE_VERSION` propio. Se guarda la sala entera, con las preguntas en juego y sus claves: por eso no va en las copias y se borra al recuperarla. Más de 15 minutos u otra versión: se tira, y a quien vuelve se le dice (`restart_lost`).

Al volver, `paused` con `room.restart`. Sigue cuando han vuelto todos, o a los 30 s con los que haya (dos como mínimo). Entonces: un movimiento calculado **se da por hecho** (sin sucesos) · cualquier fase con reloj sigue con 10 s al menos, también las
preguntas de la ballena · un minijuego a medias **se anula y empieza otro** desde la explicación (en `mini-solucion` y `mini-objeto`, se sigue) · `clockEndsAt` se corre lo que haya durado la parada.

**Volver a la versión publicada** no rompe nada: no mira esa tabla, ignora un interruptor que no conoce y no enseña las partidas de `mode: 'board'` entre sus modos. Comprobado arrancando la versión publicada con una base que tenía una sala guardada, el interruptor apagado y una partida.

## 8. Minijuegos, objetos y sorpresas

### 8.1 Servidor: el motor (A) y los minijuegos (B)

Interfaz de cada uno, en la cabecera de `board-lib/minis/index.js`: `create · enterPart · view · play · tick? · finished · judge · solution · forget?`. **Puros**: el reloj, la sala y los mensajes son del motor.

1. Al tocar: `miniOrder(game.miniPlayed, rnd)` y se queda el primero cuyo `create(material, players)` no dé `null`. Si no hay ninguno, no hay minijuego esa vez. `players` (`{ id, difficulty, forgiven }`) son los conectados, no descansando y con `conn.board >= since`; si quedan menos de dos, tampoco lo hay.
2. `mini-explica`: `mini.first` si no había salido en esta partida. Las imágenes ya van en `you.mini.preload` (`[src]`), sin decir de qué son.
3. `mini-juega`: `enterPart(state, 0)`, y un reloj por tramo de `state.parts` (todos los tramos son los mismos para todos). Un tramo se cierra antes si `finished()` es cierto para todos los conectados. Se cierra entero si a los `state.quietMs` de empezar a jugar (sumando tramos; de 11 a 29 s) nadie ha tocado nada (§13, B).
4. Cada `bd_play { seq, n, play }`: `n` empieza en 1 y sube de uno en uno por persona. Una `n` ya vista no se aplica: se contesta con la vista de ahora. A quien la manda, su `bd_mini` con `rid`; a los demás, según `changed`. Los de todos (`'all'`) se juntan: uno cada 250 ms como mucho.
5. `judge()` → `mini-solucion` con `solution()` de cada uno → `mini-objeto`: **solo elige quien lo ha superado**, entre dos (y el suyo, si tenía): `dealItems({ well, have }, rnd)`. Quien no lo supera, quien no ha tocado nada y quien descansaba no reciben, y conservan el que tuvieran. En equipo, `well` es el mismo para todos (en «Todos en fila», para los de la misma fila). Si no hay nadie que elija, a la ronda siguiente sin esta fase. A quien lo ha superado y se le ha caído la conexión no se le espera, pero recibe igual: si vuelve a tiempo, elige; si no, su primera carta.
6. `bd_card { id }`: con qué se queda. A quien no tiene cartas (`you.mini.cards: null`), `wrong_phase`, y no se le espera. Después, suceso `premio`, solo con quien ha recibido.

No dan monedas ni experiencia, y no cuentan como respuestas en las estadísticas **[S]**: solo se marcan como vistas.

`game.mini`, igual para todos: `{ id, stage: 'explica'|'juega'|'solucion'|'objeto', together, first?, resting: [ids], part, parts: [{ id, ms }], partEndsAt, done: [ids], shared }`. `done`: quién ha terminado, no cómo.
`you.mini`: `{ n, own, solution, well, cards, card, preload? }`: `n`, la última jugada aplicada; `own`, lo de `view()`; `solution`, `[{ question, reveal, mine }]`; `cards`, entre qué elige; `card`, lo elegido.

### 8.2 Lo que ve y lo que manda cada uno

En todos, `own.done`: ya no puede hacer más en este tramo. Los ejemplos completos, en `viaje-ejemplos.js` (`mini-cielo`…).

| | `own` | `shared` | `play` |
|---|---|---|---|
| `cielo` | `{ card, total, question, last: { card, answer, correct, correctAnswer }\|null, done }` | `{ light: 0-1, goal }` | `{ card, answer: true\|false }` |
| `motor` | `{ card, total, question, near, last, done }`; `near`: «¡Casi!», con una letra mal se puede corregir una vez **[S]** | `{ light, goal, engines, of }` | `{ card, answer: 'texto' }` |
| `fila` | `{ group: [ids], question, mine: [tarjetas], free: [tarjetas], slots: [tarjeta\|null], fixed: [bool], try, ready: [ids], asking: hueco\|null, wrong, right: bool\|null, done }` | `{}` | `{ do: 'put', card, slot }` · `{ do: 'take', card }` · `{ do: 'ready' }` · `{ do: 'ask', slot }` |
| `luces` | `{ round, rounds, question, off: [luces], good: luz\|null, forgiven: luz\|null, stopped, kept: [falsas de las rondas de antes], done }` | `{}` | `{ do: 'off', i }` · `{ do: 'stop' }` |
| `estrellas` | `{ question: 'enunciado', left, right, pairs: [[l, r]], last: { l, r, ok }\|null, misses, maxMisses, done }` | `{}` | `{ l, r }` |
| `caza` | `{ round, rounds, question, firstMs, everyMs, missed: [i], caught: i\|null, tries, done }`; `question.options` y `optionImages`, siempre | `{}` | `{ i }` |

- **`cielo`**: cada uno, de 2 a 5 frases, las que dé tiempo a leer. `light`: la media de los conectados; quien no ha tocado nada cuenta la mitad (en `motor`, cero). Al final se junta: `well` igual para todos.
- **`fila`**: 40 s (45 en Fácil), para que quepa un segundo intento. Un toque que resbala menos de 24 px coge la tarjeta; con más, se arrastra. Grupos de 2 y 3 si son 5, de 3 y 3 si son 6. La pregunta, con más tarjetas que gente. `put` en un hueco ocupado: si las dos son tuyas se cambian; si no, no pasa nada. Listos cuando han pulsado **todos** los del grupo que no están quietos (§13, B); mover algo los quita. `wrong`: «Algo no encaja», las buenas quedan en `fixed`. No se dice quién ha puesto cada tarjeta. `free`: las de quien lleva 8 s sin tocar o se ha caído.
- **`luces`**: dos tramos de 18 s; en Fácil, **una** ronda que dura los dos (si todos están en Fácil, un solo tramo de 28 s). `good`: ha apagado la buena y esa ronda no cuenta. `forgiven`: en Fácil, la primera de la partida (`game.forgiven`) se perdona.
- **`estrellas`**: tramos `mirar` (9-14 s, el que más necesite) y `jugar` (28 s). Las caras viajan siempre: la pantalla las tapa. Al volver de una pausa o de una caída las enseña otros 3 s y quedan 10 al menos.
- **`caza`**: el cometa `i` sale a los `firstMs + i × everyMs`; antes no vale. Al final quedan quietos.

### 8.3 Pantallas de los minijuegos (D)

La partida (C) solo hace tres cosas, en `viaje-sala/juego.js`: `mountMini(host, env)` al entrar en una fase `mini-…`, `update(game, you)` con cada mensaje y `destroy()` al salir. Interfaz: cabecera de `views/viaje-minis/index.js`.

- **`marco.js`** pone la explicación (el guía de quien mira, `MINIS[id].text` y el `demo()` del juego), lo que se gana si se supera, el reloj, quién ha terminado, la solución (igual en los seis) y elegir objeto. Quien no elige ve a su guía y lo que ya tiene: su objeto o sus estrellitas. No se le dice que ha fallado ni quién elige.
- **`<juego>.js`** exporta `id`, `demo(o)` y `mount(stage, env) → { update(mini, own), pause(on), destroy() }`. Manda con `env.send(play)`; el marco numera, y repite con la misma `n` si se cae la red.
- Teclado, tamaños y lector de pantalla de cada uno, en la cabecera de su archivo. Donde se arrastra también vale tocar y tocar.

### 8.4 Objetos

`views/viaje-minis/objetos.js` (D) da las piezas y `viaje-sala/turno.js` (C) las coloca: `ItemButton`, `TwoDice`, `itemShot()` e `ItemPick`. La tarjeta de turno pasa `reach(n)`, que calcula con `reachable()` sobre `surprise.spec()`. `itemShot()` dice si el objeto salva la tirada: `{ id, n?, text }` («Con Empujón llegas justo a Cronos») o `null`. Cuando la salva, sale un botón dorado propio (`via-salva`) que lo usa con ese número de un toque.

### 8.5 Las sorpresas sobre el tablero (E)

`mountSurprise(board, { mechanic, base, trip, players, you, calm })` en `art/tablero/sorpresas/index.js` → `{ spec(), update({ trip, players, agenda }), preview(cell|null), play(event, { ms }), pause(on), destroy() }`. Con `mechanic: null` devuelve una pieza que no hace nada: C no pregunta qué mapa es.

| | `update()` | `preview(cell)` | `play()` |
|---|---|---|---|
| `ballena` | si `agenda === 'ballena'`, asoma | `null` | `ballena` |
| `orbita` | las ocho plataformas en su puesto y la flecha con `trip.orbit.spin` | ficha transparente donde la dejará `orbitCarry()`; `text`: «La órbita te llevará a Vital» | `giro` |
| `tren` | la vía encendida y la apagada, la palanca, el tren en su andén con cuándo sale y, en la ronda en que sale, billete y camino a quien vaya a llevar (`trainRides()`). Opciones suyas: `stage`, `played`, `sides` y `sound` (`sorpresas/index.js`) | `trainStop()`; `text`: «El tren te llevará a Cronos» y, si `sure` es falso, «, si no cambia la vía» | `tren`, `palanca` |

- `play()` se cumple **antes** de `ms`, mueve también las fichas y al acabar llama a `board.place()`. La cámara la lleva C (`camera.follow()`).
- Hace falta en el núcleo, y lo pone E: **`board.setSpec(spec)`** (tras un giro, `setLit()` y los nombres de las casillas usan el mapa girado) y sacar del lienzo fijo las plataformas del solar y la locomotora **solo** con la sorpresa encendida: `boardEl(spec, { surprise: true })`. Apagada, todo como hoy.
- Durante el giro hay que ver casillas y fichas moverse juntas. Capturas de los 8 giros, a 3, 4 y 6 emblemas. `leverEl(side)` en `tren.js`, para los botones de `palanca`.

## 9. Premios, estadísticas y logros

- **Cada respuesta** en tu turno y con la ballena: `activity.recordAnswer({ …, mode: 'board', online: true })`, con su dificultad de verdad. Suma experiencia y monedas por acierto como en las demás salas (`ECONOMY` × `mult`). Mirar el turno de otra persona no da nada ni marca la pregunta como vista. **No hay puntos** (27-dic).
- **Al acabar**, una vez por persona: `rewards.grant(…, { gameCoins: true })`, con el tope diario de partidas. Terminar, `coinsOnlinePlay` y `xpGameCompleted`; ganar, `coinsOnlineWin`. Quien se va cobra solo lo de sus respuestas.
- **Para que no se infle entre dos cuentas** (`BOARD_PRIZES`): ni terminar ni ganar pagan si no se han contestado la mitad de las preguntas propias, con 3 rondas y 5 minutos jugados. Ganar paga **3 veces al día** como mucho, y solo si otra persona ha cumplido también esa parte. Una victoria que no paga tampoco suma en `online_wins`.
  Se dice con calma, sin reñir: «Hoy ya has cobrado tus tres victorias. ¡Seguid jugando por gusto!».
- **Historial**: `activity.recordGame({ mode: 'board', online: true, score: 0, weeklyPoints: 0, place: null, won: pagada, meta: { mapa, emblems, code } })`. Ni trofeos, ni ligas, ni clasificación semanal. No se escribe en `online_matches`.
- **Logros**, tres, en `online`: «El Gran Viaje» (terminar 1, 10 y 40; contador `games:board`), «Buscaemblemas» (10, 50 y 200; `board:emblems`) y «Los tres mapas» (terminar en los tres; `board:maps`, que sube la primera vez en cada uno). Solo con partidas que pagan.
- **Guías**: terminar una partida cuenta para Suspiro en temporada (docs/GUIAS.md §5.3). Con premio lo hace `recordGame()`; sin él, `pay()`, si se ha contestado algo y se está al acabar. Irse, que te saquen o que se cierre por abandono, no. Llega en `you.rewards.guides` y se celebra después de ver quién ha ganado.
- **Misiones**: ninguna nueva **[S]**: no se puede cumplir a solas. Las de contestar preguntas y ganar en línea avanzan jugando.
- **Menciones** (`MENTIONS`): a cada uno, una verdadera y distinta, de la más rara a la más corriente; si no queda ninguna, «Ha hecho el viaje entero». Contadores en `stats`: `whaleRides · trainRides · orbitRides · worms · comets · itemsUsed · guesses · secondRight · steps · answered · asked · right · streak · maxStreak`. Un empate vale para varios, pero solo se le da a uno.

## 10. Pantallas

### 10.1 Rutas y entradas

`#/online/viaje` (crear) y `#/online/viaje/:code` (la sala, en todas sus fases). Se llega desde **Online** (tarjeta «El Gran Viaje», 2-6 jugadores), con **«Tengo un código»** (`game: 'board'` → la sala; sin sesión, a entrar primero), por invitación y con la banda «Volver a tu sala».

### 10.2 Crear sala

`GET /api/board/options` (A; con sesión) → `{ packs: [{ id, name, subject, emoji, colors, style, custom }], difficulty, difficulties, emblems }`: planetas que valen, dificultad de su curso, las encendidas y los emblemas que se proponen. 403 `locked` (`mode_off`) u `online_off`.

De arriba abajo: **mapa** (`mapChoiceEl()`, sorteo de entrada) · **emblemas** 3, 4 o 6 con lo que dura más o menos entre cuatro (`minutesOf(config, emblems)`: 35, 40 y 55 min; con partida rápida, 25, 35 y 45; solo el tablero, 45, 60 y 75; con reloj, no más que el reloj) · **planetas**: la pantalla se abre con tantos como emblemas, sacados al azar; botón «Al azar» y cambio uno a uno; al cambiar los emblemas se quitan o se añaden al azar · **«Con todo» / «Solo el tablero»** ·
«Más opciones»: reloj, partida rápida, y sorpresa y minijuegos por separado · «¡Crear sala!». Se puede empezar sin tocar nada. La valida `mergeConfig()`. Los mismos ajustes, en la espera, para quien manda.

### 10.3 La sala

- **Espera**: código grande, quién hay (2-6), **los planetas elegidos a la vista de todos**, tu dificultad (solo tú la ves), invitar, gestos y «¡Despegar!» (quien manda, con dos o más).
- **Mapa**: `mapVote({ view: 'jugadores' })`, `mapDraw()` y `mapReveal()`, con lo que dice `room.map`.
- **Partida**: `boardEl()`, `boardCamera()`, pasaportes, tarjeta de turno, pregunta encima (el tablero en pausa debajo), minijuego a pantalla completa. Siempre a la vista: de quién es el turno, ronda, reloj si lo hay, aviso de lo que viene, gestos y salir (con confirmación). Al ser tu turno, sonido corto y anuncio.
- **La pregunta de otra persona**: su cara y «Le toca a …», y la misma pregunta con las opciones planas: ni se pulsan ni reciben el foco. Debajo, «¿Qué número sacará luego …?» y los gestos. Con la solución, qué ha contestado (con su cara o puesto en su pieza), la buena y la explicación; si no acierta, «¡Buen intento, …! Mira:», sin sonido de fallo.
- **Final**: quien gane, uno o varios; la mención de cada uno, con su guía al lado; lo que dice el tuyo; tus premios; «Otra» (quien manda) y salir.

Los textos de excepciones (cometa, remolino, primera ballena…) son carteles cortos la primera vez que ocurren en la partida; no hay manual al empezar.

### 10.4 Para todas

De 360×640 a 1920×1080, de pie y apaisado; botones de 44 px o más; todo con teclado y foco visible; un `aria-live` por pantalla que cuenta turno, tirada, destino y resultado; «texto grande», alto contraste y «menos movimiento»; nada solo por color ni por sonido. Frases cortas, en español de España y sin dar por hecho niño o niña.

## 11. Tamaños y carga

- La app al arrancar solo trae de más `shared/tablero/version.js` y `online/board-global.js` (5 KB como mucho). Todo lo demás, al entrar en `#/online/viaje…`.
- El mapa elegido se carga con `loadMap()` en la fase `map`, durante la presentación; para votar se cargan los tres (miniaturas). La sorpresa, al montar el tablero. Cada minijuego, en su explicación.
- Topes por archivo, sin comprimir: un minijuego 14 KB, `marco.js` 16, una sorpresa 20, el total de `viaje-sala/` 147 (§13), cada CSS 24.
- `bd_room`, menos de 6 KB; `bd_mini`, menos de 3. En reposo, no más animaciones que la demo de hoy (unas 30). Solo `transform` y `opacity`; con la pestaña oculta o la pregunta encima, el tablero en pausa.
- Al salir: `surprise.destroy()`, `camera.destroy()`, `board.destroy()` y `releaseSheet()`; ni un oyente ni un temporizador detrás.

## 12. Cómo se prueba cada parte sin esperar a las demás

- **A**: `startTestServer()` y `tests/rt-kit.js`, con `boardRooms.setTimings({ scale: 0.01 })`. Los minijuegos sin hacer dan `create() → null`, así que la partida entera se juega sin ellos. Que lo que manda tenga los campos de `EXAMPLES`.
- **B**: funciones puras con un `material` de mentira; todas las preguntas válidas de `content/`. Jugada perfecta, no jugar, basura y que ninguna vista lleve la solución.
- **C** y **D**: una demo con `EXAMPLES` y un `br` de mentira con las mismas funciones; luego, contra el servidor. **E**: demo con los sucesos de `EXAMPLES` y con partidas de `mecanicas.js`.
- Al unir: varias personas en un navegador en los tres mapas, 2 y 6 jugadores, caída y vuelta en cada fase, actualización en mitad de cada fase, apagar el modo jugando, y red lenta.

**Sin medir ni probar con niños**: todos los tiempos, la regla de «Descansando» y lo que se entiende de las sorpresas.

## 13. Cambios

Lo que se ha cambiado o concretado después de escribir este documento. Lo de aquí manda sobre lo de arriba.

### 24-dic · Minijuegos en el servidor (B)

- **`state.quietMs`** en vez de 10 s fijos para «nadie ha tocado nada»: en Fácil hay preguntas que piden 10 s solo de lectura, en «A todo motor» no se toca nada hasta mandar la respuesta y en «Caza el cometa» el bueno puede salir a los 12 s. **Para A**: se cuenta desde que empieza `mini-juega`, sumando los tramos, no desde el tramo de ahora (en Estrellas dormidas cae siempre en el segundo).
- **`at.active`** (`[pid]`, opcional): quiénes siguen conectados. Con él, la luz en vivo es la media de los que están y en «Todos en fila» las tarjetas de quien se queda sin red se sueltan en un segundo. `at.ms` va en ms de los de siempre, aunque los tests aceleren el reloj.
- **`preloadOf(state, pid)`** (`minis/index.js`) da los `src` de `you.mini.preload`, por orden alfabético.
- `view()` de quien no juega: `own: null`; `shared` sale igual para todos. `material.check()` no existe: juzga cada minijuego. `material.pick()` no gasta; una pregunta queda en `asked` al servirla.
- **`cielo`**: mientras se juega, quien aún no ha contestado enciende cero; la mitad de quien está conectado y no toca nada se suma al juzgar.
- **`motor`**: en Fácil, 1 pregunta; en los demás, 2 (1 si no hay otra con la que dé tiempo a las dos).
- **`fila`**: `mine`, todas las suyas, estén en la mano o puestas; `free`, las de otros que se pueden mover ahora. `wrong` se queda en `true` desde el primer fallo: el aviso va al pasar `try` de 1 a 2. **Quieto**: 8 s sin tocar teniendo algo que hacer (una tarjeta en la mano o, con la fila llena, dar a «¡Listos!»), contados después de lo que se tarda en leer (con un tope de la cuarta parte del tiempo); sin red o fuera, ya. A quien está quieto no se le espera. Al volver a tocar algo, sus tarjetas son solo suyas otra vez. `asking` se borra a los 3 s. Al acabar el tiempo vale lo que haya puesto. Con cuatro personas basta con cuatro tarjetas; si hay preguntas con más, se eligen esas. Mientras se juega, `question` va **sin `id` ni `d`**: dirían el nivel de los demás.
- **`caza`**: `tries`, los intentos que **quedan** (2, 1, 0). Se admite un toque hasta 0,4 s antes de que salga el cometa. `solution.mine` es un solo índice, como en una de elegir (el cazado o el último tocado), no una lista. Fácil: primero solo dibujos; las de palabras cortas, si faltan. Los demás, de las dos.
- **`luces`**: `solution.mine` es la lista de las apagadas, en orden; si ha apagado la buena, va la última. **Para D**: el «Has apagado:» solo vale aquí.
- **`estrellas`**: en Fácil se quita la pareja que más hay que leer. Las preguntas que dicen cuántas parejas son no salen en Fácil.
- **Para A y D**: el dibujo final (`finale({ shared })`) necesita el último `shared`; al pasar a `mini-solucion` conviene pedir una vista **después** de `judge()` y guardarla, porque el estado se borra.
- **Contenido**: 93 preguntas de escribir nuevas en Fácil (ids `<planeta>-1-221` a `225`). «A todo motor» en Fácil tiene ahora 133, y ninguna combinación de tres planetas y nivel se queda sin al menos cinco minijuegos.
- **Nombres** (buscados en la web el 24-dic, uno por uno): *Encender el cielo*, *Todos en fila*, *Luces falsas*, *Estrellas dormidas*, *Caza el cometa* y *Dos dados* no son el título de ningún juego ni marca que se haya encontrado. *A todo motor* es una frase hecha y el título de una colección de libros infantiles sobre vehículos, no de un juego. **A decidir por el dueño**: *Empujón* es también el nombre de un ataque en una saga muy conocida de videojuegos de criaturas (palabra corriente, sin parecido con lo nuestro); propuesta: **«Pasito»**. *Dado a la carta*: no se ha encontrado, pero hay videojuegos de tablero con un dado que deja elegir número y no se ha podido ver cómo se llama en español; propuesta si se quiere ir sobre seguro: **«Tú mandas»**. No se ha cambiado ninguno: están en `mecanicas.js` y aprobados.

### 24-dic · Sala y partida (C)

- **Peso** (§11): `viaje-sala/` se queda en 106 KB sin comprimir (34 comprimido), no en 90. Va en cuatro trozos (espera, mapa, partida y final) y cada uno se carga al llegar a su fase: a la espera le tocan unos 25 KB. Tope nuevo: 115.
- **La tarjeta de turno** tiene un estado más, `between()`: durante el tren, el giro, la ronda, la ballena y el minijuego ya no le toca a nadie, y lo dice sin moverse del sitio.
- **Explicaciones de la primera vez**: con una pregunta delante no salen; esperan a que se cierre. La de la segunda pregunta se dice en la línea de estado de la propia pregunta y la de Lumi, en su pantalla de elegir planeta.
- `victoryCeremony()` admite varios ganadores (`winners`), menciones (`mentions`), título, botones y un hueco (`extra`). Sin puestos: ya no hay 2.º ni 3.º. Con la llamada de antes (`{ winner, players, packs }`) hace lo de siempre.
- `#/unirse` pide `?juegos=1&tablero=1`; «Ya estás en otra partida» lleva a la sala buena en las cinco pantallas que lo dicen (`online/room-path.js`).

- **Imagen ampliada**: si alguien amplía el dibujo de una pregunta (también en un minijuego) y la partida sigue, se cierra sola (`closePicture()` de `ui/picture.js`): el visor deja inerte todo lo de debajo y el turno se perdía entero. La ayuda y los pasaportes también se cierran cuando me toca hacer algo.

- **Suceso saltado** (llega tarde o el ordenador va lento): se apunta su final y las fichas se ponen en su casilla antes del siguiente. Sin eso, un remolino salía de donde no era.
- **Teclado**: si se está usando, los botones de mi turno cogen el foco al salir (menos con un diálogo abierto). «Tú» señala mi pasaporte.
- **Muestra** `/dev/viaje-sala.html`: además `&seis=1` (sala llena) y `&ganan=N` con `ver=fin`.

### 24-dic · Las sorpresas en el tablero (E)

- **`play()` no llama a `board.place()`** al acabar, sino a `board.land(casillas)`, con las del suceso: así da igual si la partida ha cambiado ya `player.cell` o no. Un `place()` después no mueve nada.
- La pieza tiene además **`finish()`** (corta y deja el resultado; `play()` se cumple) y **`tell(event)`** (lo que ha pasado en una frase con nombres, para el cartel de «menos movimiento» y el lector de pantalla). `update()` y `destroy()` a media animación hacen lo mismo que `finish()`. `update()` admite `last: true` en la última ronda: quita la flecha del giro y los billetes del tren, que ya no se cumplirán. **Para C**: cortar una sorpresa no deja fichas en el aire, así que no obliga a rehacer el tablero.
- **`tell()` de la palanca** dice «Se enciende la vía de arriba / de abajo» con el mapa de pie, que es donde están. **Para C**: la frase fija «irá a la izquierda» no vale en el móvil; y `leverEl(side, { size, title, vertical: base.vertical })` dibuja el ocho de pie.
- `play()` avisa a los 0,985 de `ms` como muy tarde: en un ordenador lento se salta al final en vez de retrasar a nadie. Con «menos movimiento» se queda 1,4 s con un aro en las casillas a las que ha ido alguien.
- **Núcleo**: `boardEl(spec, { surprise })`, `board.loose`, `board.paints`, `setSpec()`, `tokenAt(i)`, `spotsAt(cells)`, `lift(i, host)`, `land(cells)` y tres capas en el lienzo de juego: `marks` (suelo), `ride` (debajo de las fichas) y `air` (encima).
- **Billetes**: desde la primera ronda, a quien ya ha jugado y está en la vía encendida. La flecha del giro lleva tantos galones como puestos va a girar.
- **Solar de pie con 3 y 4 emblemas**: los parajes de adorno ya no rozan los puentes ni la casilla de Lumi (`landmarkSpot()` de `mapas/solar.js`). Apaisado no cambia. Al unir la rama de las reglas, conservarlo.

### 24-dic · Pantallas de los minijuegos y objetos (D)

- **Archivos de más**: `views/viaje-minis/piezas.js` (tarjeta de la pregunta, avisos, vuelos), `css/views/viaje-minis-juegos.css` y `viaje-minis-teatro.css` (para no pasar de 24 KB por hoja) y un archivo de dibujo por minijuego en `art/viaje/`, además de `escenas.js`, el fondo de cada mapa. Todo se trae al empezar el primer minijuego.
- **Cada `<juego>.js`** exporta además `finale({ mapa, well, crew, calm, shared })`: el dibujo de cómo ha acabado, junto a la solución. Usa el último `mini.shared`.
- **`mountMini()`** devuelve también `pause(on)`: C lo llama si la partida se para. Del mensaje `bd_mini` solo hace falta lo que trae; el mapa, los avatares y `left()` salen de `br`.
- **`env` de cada juego**: `{ …el de mountMini, send(play), layer, left() }`. No sabe de salas: con otro `br` valdrá igual para las mesas y para un solo ordenador.
- **`itemUsed(host, { id, player, me, ms })`** (`objetos.js`), para el suceso `objeto`: sale en grande, hace su gracia y se cumple a los `ms`. `ItemPick` tiene `taken(id)` y `untake()` (la elección no ha llegado).
- **Pasaporte**: `passportEl()` enseña el objeto solo si el jugador trae `item` (id o `null`); si no hay sitio para la página de sellos, va en una chapa sobre la foto. Con `away: true`, «Descansando» y la foto apagada. Se pone al día con `refresh()`. En `juego.js`, `itemOf()` lo deja sin definir en «Solo el tablero»: allí no hay objetos.
- **Solución**: «Has dicho» en las de responder y «Has apagado» en Luces falsas; en las de ordenar y unir no se compara con lo que ha hecho nadie.
- **Teclado**: 1 a 4 las respuestas; V y F en Encender el cielo; en Todos en fila, una letra coge la tarjeta y un número la pone; en Estrellas dormidas, números arriba y letras abajo.
- **Verlo sin servidor**: `/dev/viaje-minis.html?juego=…&mapa=…&fase=explica|juega|solucion|objeto`, y `ver=turno|objetos|pasaportes|extras`.

### 24-dic · El motor (A)

- **`bd_room_create` sin `config.packs`**: el servidor sortea los planetas entre los que puede usar quien crea la sala. Con `packs`, como estaba.
- **Reloj parado sin pausa**: `game.endsAt` es `null` también con `room.phase: 'playing'` cuando se espera a quien juega y se le ha caído la conexión (45 s como mucho), y cuando descansan todos. En los dos casos se sigue solo: al volver o al tocar algo. **Para C**: sin reloj no es un error.
- **Descansan todos**: la fase es `turno`, sin reloj. Con cualquier `bd_here` (o jugada) sigue por quien haya vuelto. A los 30 minutos así, se cierra (`timeout`) y cobran sus respuestas.
- **Quien se ha ido** sigue en `room.players` con `connected: false` (y `gone: true` en `game.players`), para poder decir su nombre hasta el final. En «Otra» ya no está.
- **«Queda uno solo»** es que los demás se han **ido**. Si solo se les ha caído la conexión, sus fichas descansan y quien está sigue jugando (REGLAS §3).
- **Se va quien ya había acertado la pregunta final** y no ha llegado nadie más: `lastRound` vuelve a `false` y la partida sigue.
- **`bd_card`** se contesta con `bd_mini` (con `cards` y `card` en `you`), y si era el último, con la instantánea de la ronda siguiente detrás.
- **`mini.shared`** en `mini-solucion` y `mini-objeto` es el último, ya juzgado.
- **`mini-juega`**: al pasar de tramo no hay instantánea, sino `bd_mini` para todos (`mini.part`, `partEndsAt`).
- **Tras una actualización** se sigue con dos como mínimo mientras pueda volver alguien más; cuando ya no, con quien esté.
- **Si algo falla por dentro** al acabar una fase, se apunta en el registro y se pasa al turno (o a la ronda) siguiente: una partida nunca se queda colgada.
- **Seis jugadores y seis emblemas**: `bd_room` se queda por debajo de 6 KB mientras se juega (la del final, que lleva los premios y los logros nuevos, ha llegado a 6,8) y `bd_mini`, de 3, en las partidas enteras de los tests (con preguntas de prueba) y en los seis minijuegos con el contenido de verdad y tres personas.

### 24-dic · El número justo, las estrellitas y la unión

- **El número justo** (REGLAS §1 ter): `quick` en la configuración (apagado) y en `game`. Suceso nuevo `justo`, que va detrás del `dado` que lo clava. `quick: true` es la regla de antes, pararse al pasar.
- **Los números que hacen falta**: `goalsFrom(spec, player, { quick })` (`viaje-sala/aviso.js`) da las estaciones que faltan y están a 6 o menos, con sus números y con el que valdría gastando el objeto. Salen a la vez en la tarjeta de turno («Con un 4, ¡Cronos!») y sobre el mapa, en una chapa junto a cada estación: `board.setWish(lista)`; al caer el dado, `board.hitWish(n)` enciende la que se ha clavado. `board.avoid` son las cajas que las chapas no pueden pisar (la palanca del tren). Se ven también en el turno de los demás.
- **Estrellitas** (REGLAS §1 quáter): `players[].hits`, sucesos `estrellita` y `regalo`, `passportEl()` las dibuja si el jugador trae `hits` y `flyStar()` lleva la última hasta su hueco. Se guardan con la sala. Que no se encienda no se anuncia ni se dibuja: así nadie dice quién ha fallado.
- **Avisos cortos**: arriba dice «Luego: ballena» o «Luego: minijuego», según `agenda`.
- **Al contestar** pone «Enviando tu respuesta…» hasta el acuse (`bd_taken`), y después «¡Respuesta enviada!».
- **Peso**: `viaje-sala/` llega a 125 KB sin comprimir; lo nuevo de estilos va en `css/views/viaje-metas.css`.
- **`ONLINE_TIME_SCALE`** (acelerar los relojes en un servidor de pruebas) no se mira con `NODE_ENV=production`, y nunca lo puede pedir un cliente.
- **Medido con el servidor** (robots a ritmo supuesto de niño, 4 personas, 24 partidas por caso; minijuegos simulados), a 3, 4 y 6 emblemas: con todo, 30, 37 y 53 min; «Solo el tablero», 43, 52 y 67. Son supuestos, no niños. Vuelto a medir el 25-dic (abajo): lo que se anuncia sale de ahí.
- **Al tirar**, la tarjeta deja encendido el número que se ha clavado también mientras se elige destino.

### 25-dic · Servidor y reglas, después de las dos pruebas (A)

Lo que cambia en los mensajes, para las pantallas. Los ejemplos de `viaje-ejemplos.js` y el inspector de los tests ya lo llevan.

| Mensaje | Qué cambia | Para qué |
|---|---|---|
| `now` en `palanca` | `{ lever, sides: { izquierda: [{ player, from, to }], derecha: [...] } }`; vacías si el tren no sale en esta ronda | a quién se llevaría el tren por cada vía y a qué estación, de quienes ya han jugado esta ronda. En el botón, las caras y la estación, o «Por ahora no sube nadie»; leído, «¡Te llevaría a Vital!» |
| fase `palanca` | **siempre que se pasa por el cruce o se cae en él**, menos en la última ronda | la vía encendida vale hasta que salga el tren, también para quien aún no ha jugado |
| sucesos `anuncio`, `tren`, `giro`, `remolino`, `cometa` | `first: true` la primera vez que salen en la partida, y entonces duran más: `eventMs()` ya suma `ANIM.first` | que dé tiempo a verlo y a leer el cartel. Con `first`, el tren y el giro vacíos duran 3 s o más: esperar a que se vaya la pregunta, enseñar el cartel y después moverlo |
| suceso `dado` | `guessed: [índices]`, solo si alguien ha adivinado el número | «¡Leo lo ha adivinado!». Quien no acierta no se dice |
| `bd_guess { n }` → `bd_guess { rid, n }` | **nuevo**, sin `seq`. `you.guess`: el que tiene puesto, o `null` | «¿Qué número saldrá?», para quien espera (abajo) |
| fase `mini-solucion` | `bd_next` de **todos** (no solo de quien juega). `mini.done` dice quién ha pulsado ya. Dura de 8 a 15 s, según lo que haya que leer | un botón «Seguir»: cuando lo han pulsado todos los que juegan, se sigue |
| `you.paid` | `{ game, win, why }`: `why` es `null` o una clave de `UNPAID` (`shared/tablero/online.js`), que trae ya la frase | no decir «ya has cobrado tus tres victorias» cuando no es eso |
| `you.whale.step` | `'mira'` (hasta el 27-dic, `'puntos'`) solo con todos los emblemas de verdad. Quien descansaba y vuelve entra en `whale.can` | «¡Ya tienes todos los emblemas!» ya no sale a quien no los tiene |
| `room.clockAuto` | `true` si el reloj lo ha puesto el servidor porque sois cinco o seis | «Sois 5: ponemos un reloj de 40 min para que no se haga largo. Lo puedes quitar» |
| `minutesOf(config, emblemas, personas = 4)` | tercer dato, cuántos sois; con reloj, lo que dura con él. Redondeado a 5 | en la espera, «unos 35 min» con los que hay |

- **«¿Qué número saldrá?»** (`bd_guess`, de 1 a 6): se puede poner y cambiar en cualquier momento de la partida, también mientras otra persona elige, contesta o lee la solución. Se mira en **la próxima tirada de otra persona** (con «Dos dados» vale cualquiera de los dos) y se borra. No da premios ni cambia nada: solo la mención «Quien más números ha adivinado». Lo que ha puesto cada cual no lo ve nadie. Cuenta como «estoy aquí» y despierta a quien descansaba.
- **Se va quien ha acertado la pregunta final mientras se ve la solución**: su acierto ya no cuenta y la partida sigue con el turno siguiente.
- **Se van los demás**: quien ya había llegado a la Gran Estrella gana (`reason: 'estrella'`), también si se van mientras se ve la solución de la pregunta que acaba de acertar o cuando ya la ha contestado bien. Cobra la victoria si alguno de los que se han ido había jugado de verdad (`BOARD_PRIZES`). `reason: 'solo'` queda para cuando no había llegado nadie.
- **Modo apagado mientras se elegía el mapa**: si se queda una sola persona, la sala se cierra con `mode_off` en vez de volver a una espera de la que no se puede despegar. En una sala recuperada tras una actualización a la que aún le faltaba el mapa, salir ya no falla.
- **Los 45 s de espera a quien juega son para todo el turno** (`room.waitedMs`), no para cada caída: gastados, el reloj sigue aunque no esté. En una pregunta, los 6 s de más se dan una vez.
- **Lo que se elige solo** cuando se acaba el tiempo acerca siempre: con todos los emblemas, a la Gran Estrella (también dentro del tramo final, donde a veces iba hacia atrás).
- **El suceso `justo`** es `{ player, n, cells }`: las casillas de las estaciones que se han clavado. No sale para la Gran Estrella, a la que se llega aunque sobren pasos, ni en la partida rápida.
- **«Estrellas dormidas»**: para mirar, 3 s por pareja (9 s con tres, 12 con cuatro) y hasta 14 si hay mucho que leer.
- **Se proponen 3 emblemas** a todo el mundo (antes, 4 de Media en adelante).
- **Un reloj cuando sois cinco o seis** (`CROWD`): al llegar la quinta persona a la espera se pone solo el de 40 min (`room.clockAuto: true`, y `config.clock` cambia de verdad) y se quita si volvéis a ser menos. También se quita al encender la partida rápida, que ya acorta, y vuelve si se apaga. En cuanto quien manda toca el reloj, manda lo suyo y no se vuelve a proponer. La partida rápida viene apagada: el número justo es la regla.
- **Lo que dura** (`MINUTES`, lo que redondea `minutesOf()`): el servidor de verdad con el reloj adelantado y jugadores de mentira a un ritmo **supuesto**, que tardan de 6 a 12 s en cada decisión y nunca agotan el minuto; 90 partidas por casilla, los tres mapas por igual. **Vuelto a medir el 27-dic**, con el minuto para decidir y el tren cada dos rondas. Minutos de media a 3 · 4 · 6 emblemas:

  | Jugadores | Con todo | Con todo, partida rápida | Solo el tablero |
  |---|---|---|---|
  | 2 | 28 · 36 · 48 | 23 · 25 · 34 | 38 · 48 · 61 |
  | 3 | 34 · 45 · 58 | 30 · 33 · 44 | 52 · 61 · 78 |
  | 4 | 43 · 53 · 73 | 36 · 42 · 55 | 65 · 79 · 98 |
  | 5 | 54 · 63 · 83 | 44 · 52 · 66 | 73 · 92 · 115 |
  | 6 | 60 · 74 · 104 | 49 · 62 · 77 | 82 · 106 · 139 |

  Una de cada diez pasa en un tercio de la media. Con 3 emblemas y cinco o seis personas, según lo que se ponga de serie (entre paréntesis, cuántas acaban en la Gran Estrella; las demás, por emblemas):

  | | 5 jugadores | 6 jugadores |
  |---|---|---|
  | Sin nada | 54 min (todas) | 60 min (todas) |
  | «Decidir deprisa» | 51 min (todas) | 61 min (todas) |
  | **Reloj de 40** (lo que se pone solo) | 41 min (23 %) | 42 min (12 %) |
  | Partida rápida | 44 min (todas) | 49 min (todas) |
  | Partida rápida y reloj de 40 | 39 min (60 %) | 42 min (31 %) |
  | Alguien deja pasar siempre el minuto | 72 min (todas) | 79 min (todas) |

  «Decidir deprisa» no cambia lo que se anuncia: si se decide en 6-12 s, da igual tener quince segundos o un minuto. Si alguien contesta sus preguntas pero deja pasar **siempre** el minuto, la partida se alarga de 18 a 24 minutos (con 2 y 4 personas, 51 y 65 min en vez de 28 y 43) y los demás llegan a
  esperar casi cuatro minutos seguidos. A quien no toca **nada** se le esperan dos turnos y pasa a «Descansando»: con cinco o seis dura casi lo mismo.
- **Volver a la versión publicada**: si allí se toca cualquier interruptor del Panel, el del tablero se olvida y al avanzar otra vez aparece encendido. Hay que mirarlo después de avanzar.

### 25-dic · Sala, turno, tablero y pregunta, después de las dos pruebas (C)

- **El panel de la pregunta se quedaba invisible** desde la segunda: se despedía con `animate()`, que deja puesto el último estilo (`fill: 'both'`), y el elemento se vuelve a usar. **Regla**: en la partida, lo que se reutiliza se va con una clase (`is-out`) que `show()` quita. La vigilan `tests/unit/tablero-pantallas.test.js` (código) y `tests/integration/tablero-navegador.test.js` (cuatro preguntas seguidas en un navegador; sin Playwright se salta).
- **La tarjeta**: antes de tirar, las metas son texto y el botón grande es «Tirar el dado»; después de tirar ya no salen. Una casilla corriente es «Pregunta de Fauna» y una estación «Estación Fauna». Dos dados, en fila. La palanca enseña las caras de quienes suben y a qué estación van, y el lado que se mira se enciende en el mapa (`surprise.aim(lado)`).
- **Sorpresas**: esperan a que se vaya la pregunta, dicen en una frase con dibujo a quién llevan y a dónde (`dibujos.js`) y en el móvil la cámara va con ellas (con el tren, encuadra su lazo entero). La primera vez, el tren se explica solo, con un dibujo. El cartel va arriba del mapa y el consejo del guía, abajo.
- **La sala** dice lo que dura con los que sois, que hay un reloj puesto solo (`room.clockAuto`) y por qué no se pueden elegir 6 emblemas.
- **Dos hojas nuevas**, las últimas en cargar: `viaje-pregunta.css` y `viaje-tallas.css` (letra mínima de 13 px, cinco o seis en el móvil, tableta de pie, móvil tumbado).
- **Ritmo** (`ritmo.js`): con la pregunta encima no se mueve nada del mapa (`pauseBoard()`). Si el aparato va lento en tres miradas seguidas (un segundo de cada cinco; menos de 27 fotogramas, o uno de cada seis con más de 50 ms), el tablero lleva `.is-tranquilo`: se paran los adornos y sigue moviéndose lo que dice algo (a quién le toca, el dado, los números, la puerta, las sorpresas).
- `viaje-sala/` pasa de 125 a 140 KB como máximo en la prueba de tamaño (hoy, 142: los planetas prestados y los que descansan).

### 25-dic · Cierre, después de la segunda ronda de pruebas (D)

- **Los minijuegos se cargan sobre la marcha, y la red puede fallar justo ahí.** `juego.js` los pide al anunciarse («Luego: minijuego»); si aun así no llegan, sale «¡Minijuego en marcha!» y se vuelve a probar a los 1,5 s y en cada fase, siempre en la misma capa. Antes quedaba una capa vieja tapando el tablero.
- **Girar el móvil**: mientras se rehace el tablero, `v.surprise` es una pieza que no hace nada, nunca `null`.
- **Los botones de destino entran creciendo, sin bajar** (`tb-lift`): si el navegador se queda en el primer fotograma, no pisan la barra del tiempo.
- **«¡Ya voy!»** (ballena) va por debajo de los números y de los destinos, y los números le buscan otro sitio (`board.avoid`). Al elegir destino no se ve.
- **Quien espera** puede decir el número también mientras otra persona elige destino, palanca o planeta (se mira en la próxima tirada; no sale a quien tira después) y ve a dónde puede ir quien elige.
- **El truco que salva la tirada** se dice en dos líneas cortas («Con Empujón / ¡Justo a Cronos!»); la frase entera va en su `aria-label`. `itemShot()` está en `aviso.js`. En los números para elegir, «Estación Cronos» no es lo mismo que «Cronos», y con todos los emblemas se dice lo que falta: «A 3 de la Gran Estrella».
- **Final por el reloj**: `whyOver()` añade «¡Se acabó el tiempo! Ganan quienes tienen más emblemas.». En el móvil, el premio va antes de la lista.
- **Con cinco o seis**, el truco va en su hueco junto a los emblemas (en el móvil, junto a la cuenta) y no encima de la cara. En tableta de pie, cuatro pasaportes van uno debajo de otro, al lado de la tarjeta.
- **Pregunta larga o con letra grande**: si queda algo por debajo, sale «↓ Hay más» (`.hay-mas`).
- **Volver a la versión publicada y avanzar otra vez** en menos de 15 minutos: quien tenía partida de tablero y ha empezado otra cosa sigue en la nueva, y su sitio del tablero queda libre (`hub.sitsElsewhere()`).
- **Pruebas**: `tests/integration/tablero-navegador.test.js` tiene ahora cuatro (pregunta visible, red cortada en el minijuego, giro del móvil, barra del tiempo). Piden Playwright con `PLAYWRIGHT_DIR`; sin él se saltan.

### 25-dic · Los guías en el tablero

Los guías (docs/GUIAS.md) y este modo se hicieron por separado; aquí se juntan.

- **Acompaña el guía de quien mira**: espera, consejos, pausa, anuncio y explicación de los minijuegos, emblema y final. Con Lumi, todo igual que antes, salvo que ahora también sale en el final. **Siguen siendo de Lumi** su casilla y los avisos a pantalla completa (sala cerrada, llena, sin conexión).
- **Los de los demás**, en la espera y en el final, nunca en el pasaporte: `players[].guide`. No hay que subir `SAVE_VERSION`: una sala guardada sin ese dato vuelve con `null` y no se dibuja ninguno.
- `emblemCeremony({ say })`: lo que dice el guía. `victoryCeremony({ beside })`: lo que va junto a cada cara. En un móvil tumbado con cinco o seis, el guía propio no sale en el final: antes van los premios.
- La llegada de un guía nuevo no puede tapar una partida del tablero en marcha (`NOT_HERE` de `online/guide-news.js`). Si sigue abierta cuando quien manda despega otra vez, se quita sola y sale más tarde (`guideNews(…, { signal })`).
- El paraje del robot de juguete pasa a llamarse **«El Robot de Cuerda»**: Tuerca es ahora el nombre de un guía.
- Si dar a Suspiro fallara, se cobra igual lo contestado (`guides.finished()`). Quien cambia de guía en el final sale con el nuevo al volver a la espera.
- En «A todo motor» pilota siempre Lumi: es parte de la nave.
- `takes()`: si más gente va al mismo sitio, «¡Te lleva a Curiosix, con Bruno y Carla!».
- **Medidas**: entre 1001 y 1365 px de ancho, «Ayuda» es solo el dibujo (pisaba «Luego: minijuego»). En un portátil bajo, tu guía y tus premios comparten línea en el final. En un móvil tumbado, el título va debajo de las caras de quienes ganan.
- **Pruebas**: las de navegador que usan el servidor de verdad comparten `tests/navegador-kit.js`.
- Muestras: `/dev/viaje-sala.html?ver=fin&guia=olmo&guias=1` y `/dev/viaje-minis.html?…&guia=brasa`.

### 25-dic · Tocar el mapa y Planeta Brújula

Las preguntas de tocar (docs/MAPAS.md) y este modo se hicieron por separado; aquí se juntan.

- **Dónde salen**: en todas las del panel de siempre (casilla, estación, ballena y Gran Estrella). En los seis minijuegos, nunca: `material.js` pide lo suyo y no las conoce.
- **Cuándo**: con la pestaña más antigua de quienes siguen jugando (`formatsOf()` en `board-lib/questions.js`, sobre `member.formats`). Si alguien vuelve con una de antes, dejan de salir desde la siguiente. Si vuelve a mitad de una, conserva su sitio
  y su pantalla le pide recargar la página. Contar si un planeta da para jugar se hace sin ellas.
- **Cuántas**: en un planeta de mapas, una de cada dos, contadas por dificultad (`game.mapTypes`, `wantsTap()`); así quien juega en Fácil y quien juega en Difícil tienen las dos cosas.
- **Tiempo**: `answerMs(dificultad, 'tap')`, ×1,5 como en las demás salas. En la ballena, si a uno le toca mapa y a otro no, vale la más larga.
- **Lo que se sabe antes de tiempo**: el mapa y su chincheta, si la lleva. Ni nombres, ni cuántas zonas valen, ni qué ha tocado nadie. Con la solución, `texts` lleva la buena y **la que ha tocado quien la contesta**.
- **Si el mapa no baja**: «Probar otra vez» y luego «Pasar», que manda `answer: null`. No cuenta como fallo ni como contestada, no hay que esperar al reloj y, si tocaba segunda pregunta, sale. En las demás preguntas `null` sigue siendo `validation`, y también un mensaje sin `answer`, que no gasta el intento.
- **Partida guardada**: al recuperarla se rehace la parte pública (`questions.refresh()`), porque la versión nueva puede traer el mapa con otro nombre de archivo. `SAVE_VERSION` no cambia: una guardada antes no tiene `mapTypes` ni `formats`, y vale igual.
- **El panel** (`viaje-pregunta.css`, `.via-q[data-format='tap']`): el mapa se queda con todo el sitio que sobra. Desde 52rem de panel, y en un móvil tumbado, el enunciado va a la izquierda y el mapa a la derecha. En el móvil, al corregir, sobran los botones de acercar y la frase
  «Has tocado…» se queda para el lector de pantalla: los nombres están en el mapa.
- **Lo que se amplía se cierra solo**, también la lupa de las tarjetas (`openPictures()`): todo visor nuevo se abre con `openViewer()` de `ui/viewer.js`, que es lo que `closePicture()` sabe cerrar.
- **Pruebas**: `tests/integration/tablero-mapas.test.js` (servidor) y `tablero-mapas-navegador.test.js` (pide Playwright). Muestra: `/dev/viaje-sala.html?ver=pregunta&tipo=mapa` (`&mapa=`, `&tocada=`, `&buena=`, `&texto=`, `&explica=`).

**El panel con dibujos y con teclado** (`viaje-pregunta.css`; lo vigila la misma prueba de navegador):

- **`va-al-lado`** (escribir un número, o cualquier pregunta de siempre con dibujo): desde 38rem de ancho si es bajo, y siempre desde 52rem, el enunciado y el dibujo van a la izquierda, y el teclado o las respuestas a la derecha. El dibujo se queda con el alto que sobra: el teclado se ve entero en todos los tamaños.
- **`has-cortas`** (dibujo y respuestas cortas): en el móvil, las respuestas de dos en dos, y el dibujo pasa de unos 95 a unos 220 px a 360×640. Con letra grande siguen de una en una.
- **Unir con planos**: las tarjetas con dibujo se reparten el alto libre. En pantallas pequeñas sigue haciendo falta la lupa.
- El enunciado reserva sitio al altavoz, el velo del móvil es opaco y el aviso «Hay una versión nueva del juego» va en una tarjeta con fondo.
- **Estrellas dormidas en Fácil** se juega con tres parejas: si la explicación nombra la que se ha quitado, no se enseña.
- Muestra: `&tipo=numero`, `corta`, `caminos` o `nueva`, con `&dibujo=<archivo de /img/q>,<ancho>,<alto>` o, en `caminos`, `&dibujos=` y cuatro archivos.

### 27-dic · En los portátiles del cole

Con la barra del navegador puesta quedan 1366×657, 1366×600, 1280×585 o 1536×730, sin ratón. Lo vigila `tests/unit/portatil-viaje.test.js`.

- **La pregunta** no pide bajar en ninguno de los cuatro. Ordenar con dibujos va en columnas, y las respuestas con dibujo se quedan con el alto que sobra. Con la solución se van la cabecera y lo que ya no hace falta. «Hay más» sale solo si queda tapado algo de verdad (`below()` en `pregunta.js`): con letra grande todavía pasa en Unir.
- **Los pasaportes** van uno por renglón, con el nombre entero. Un nombre de más de ocho letras (`es-largo`) ensancha la columna del nombre en todos.
- **La espera** cabe entera. Quien descansa ve el aviso sobre el mapa, sin tapar la flecha de volver. Al final, «Si Nora quiere, ¡otra!» va en el pie, junto a «Salir».
- **Minijuegos**: más tiempo en tres (§8.2), las soluciones se ven a la vez, y en «Todos en fila» un clic que resbala hasta 24 px sigue siendo un clic (`SLIP`).
- **Los rótulos de los mapas** (fichas, «Salida», parajes, constelaciones) miden 24 o 25 unidades del mapa: 11 px o más a 1280×585.

### 27-dic · El premio del minijuego, solo para quien lo supera

Antes, quien no lo superaba recibía un objeto y quien lo superaba elegía entre dos. Jugando entre dos parecía un fallo: se lo daban a los dos.

- **La regla** está en un solo sitio, `dealItems()`: sin `well`, ninguna carta. Quien no recibe conserva el objeto que tuviera. Las tres estrellitas siguen igual (`starGift()`): son la otra manera de conseguir uno.
- **Si no lo supera nadie**, se pasa de `mini-solucion` a la ronda siguiente: no hay `mini-objeto` ni suceso `premio`.
- **A quien lo supera y se le cae la conexión** antes de elegir ya no se le deja sin objeto: recibe su primera carta, y si vuelve a tiempo, elige. Si solo podía elegir quien no está, nadie se queda esperando.
- **Se dice antes de jugar**, en la explicación: «Si lo consigues, eliges un truco para el dado»; en equipo, «Si lo conseguís, elegís…». Por eso la primera vez dura 11 s y no 9: es lo que necesita la voz.
- **Al acabar** (`closing()`): «Ahora, ¡a elegir tu truco!» o «El truco, ¡a la próxima!». Con el ajuste «voz», también se oyen la solución y la fase de elegir.
- **Mientras los demás eligen**, quien no elige ve a su guía y algo suyo: su truco, las estrellitas que lleva o que con tres también se consigue.
- **Lo que cambia la partida**, simulado con niños supuestos (los tres mapas; 2, 4 y 6 personas; 3 y 4 emblemas): dura de 0,1 a 0,7 min más. Quien acierta la mitad usa 0,2 objetos menos por partida y gana 0,7 partidas menos de cada 100 (en el peor caso, 2). Si no superase
  ningún minijuego, de 3 a 11 menos de cada 100, según el mapa y cuántos sean. `MINUTES` no cambia.
- **Muestras**: `/dev/viaje-minis.html?fase=objeto&bien=0` (`&tengo=`, `&estrellitas=`) y `/dev/viaje-sala.html?ver=mini-espera`. **Pruebas**: `tests/integration/tablero-minis-premio.test.js` y la última de `tablero-navegador.test.js`.

### 27-dic · Sin puntos, y en cada turno contesta solo quien juega

El dueño, después de jugar: **«quitar los puntos y que solo conteste el que le toque»**. Manda sobre lo de antes y sobre REGLAS. Lo que recibe cada pantalla está en §4.2; esto es lo que cambia.

| Qué | Antes | Ahora |
|---|---|---|
| `game.players[].points`, `BOARD_POINTS`, mención «Quien más ha acertado en los turnos de los demás» (`vecinos`, `othersRight`) | estaban | no están |
| `pregunta` (también la segunda de una estación y las de la Gran Estrella) | contestaban todos, cada uno la de su dificultad | contesta quien juega; los demás miran **la suya**, con su dibujo y sus opciones |
| Al contestar quien juega | a los demás les quedaban 5, 9 o 15 s (`othersMs`, `othersHandsMs`, `othersDoingMs`, `closing`) | llega ya `solucion` |
| `you.question` de quien mira | la suya | la de quien juega, sin solución ni nada de lo que haga hasta `solucion`; entonces, `answer` y `correct` son los de quien juega |
| `bd_answer` de quien mira | contaba | `not_your_turn`, sin más |
| `bd_answered` | en cualquier pregunta, con `closing` | solo en la ballena, sin `closing` |
| Ballena, quien ya tiene todos los emblemas | contestaba por los puntos (`step: 'puntos'`) | mira (`step: 'mira'`, `you.question: null`). Si no puede viajar nadie, no se pregunta |
| Se le cae la conexión a quien juega, en su pregunta | a los demás se les acortaba el tiempo | el reloj sigue y puede volver y contestar; si no vuelve, se cierra al acabarse, y se ve la solución |

- **Lo que no cambia**: la ballena y los minijuegos, de todos a la vez; terminar y ganar pagan lo mismo; un formato nuevo o un sonido solo sale si lo saben enseñar (o lo quieren) **todos**, porque todos lo ven.
- **Una pestaña de antes de actualizar** que intente contestar en el turno de otra persona recibe `not_your_turn` («Ahora juega otra persona.») y la partida sigue. En su turno contesta como siempre.
- **Una sala guardada por la versión anterior**, también a media pregunta, sigue (`SAVE_VERSION` no cambia): se ve la de quien juega, y lo que los demás ya hubieran contestado se les paga. Si quien juega ya había contestado, se cierra al volver.
- **Historial**: `score: 0`. No se enseña.
- **Las pantallas** (`viaje-sala/pregunta.js`, `watching`): quien mira ve elegir y verdadero o falso bloqueados, y los demás tipos en la pizarra de siempre (`FormatBoard({ readOnly: true })`); con la solución se pone la pieza normal con lo contestado. `reveal({ who })`, en ordenar, tocar, reloj y pagar, lo dice con su nombre («Leo ha puesto las tres y veinte.») y sin la pista de «has cambiado las agujas», que habla de tú. Los últimos segundos solo le suenan a quien contesta. `viaje-sala/` sube de 142 a 145 KB (con el minuto para decidir, 146).
- **Lo que se nota al jugar** (robots a ritmo supuesto, no niños; 3 emblemas, «Con todo», 180 partidas por casilla; media por persona, sin contar el tope diario de monedas):

  | | 2 jugadores | 4 jugadores | 6 jugadores |
  |---|---|---|---|
  | Duración, antes → ahora | 23 → 22 min | 36 → 34 min | 49 → 46 min |
  | Preguntas que contesta cada persona | 32 → 16 | 45 → 13 | 59 → 11 |
  | Monedas por acertar | 58 → 30 | 131 → 38 | 195 → 36 |
  | Monedas en total, con terminar y ganar | 89 → 61 | 152 → 59 | 213 → 54 |
  | Experiencia en total | 212 → 119 | 428 → 138 | 644 → 136 |
  | Tiempo en el que hay algo que hacer o una solución que leer, sin contar gestos ni «¿Qué número saldrá?» | 83 → 62 % | 75 → 39 % | 73 → 31 % |
  | La espera más larga de la partida | 31 → 67 s | 45 → 74 s | 49 → 78 s |

  Se acorta poco: lo que ocupa un turno es tirar, elegir, leer y ver la solución. Con seis, 3 de cada 100 no cobran por terminar: con menos preguntas propias es más fácil quedarse por debajo de la mitad contestadas (`BOARD_PRIZES`).

### 27-dic · Un minuto para decidir y el tren cada dos rondas

El dueño: **«que no haya tiempo para elegir a donde ir o qué hacer; si se quiere jugar con tiempo, que se seleccione al comienzo»** y, al proponerle quitarlo del todo, **«déjale 1 minuto para que decida»**.

- **El minuto** (`BOARD_TIMES.decideMs`) es de cada decisión, no del turno: `turno`, `numero`, `destino`, `palanca`, `planeta`, `ballena-elige` y `mini-objeto`, las fases con `decide` en `GAME_PHASES`. En cuanto se decide, se sigue. Preguntas, minijuegos y soluciones, con lo suyo.
- **«Decidir deprisa»** (`config.hurry`, apagado; una sala guardada sin ese dato, también): vale el `ms` corto de cada fase. Se enciende en «Más opciones» y, en la espera, lo ven todos.
- **El reloj** (`Clock` de `comun.js`; en los minijuegos, `marco.js`) no se ve hasta que quedan `lastMs` (15 s). Guarda su sitio: al salir no se mueve nada. A quien decide le suena un aviso suave y el lector de pantalla lo dice. Los tiempos cortos caben en esos 15 s: con «Decidir deprisa» se ve desde el principio.
- **Quien no está**: gastados los 45 s de `reconnectGraceMs`, sigue el tiempo corto de la fase, no el minuto (`goOn()`); igual en la ballena, si a quien falta por elegir se le ha caído la conexión. Dos turnos seguidos sin tocar nada, «Descansando», como antes.
- **«Seguir»** (`carryOn()`): con alguien conectado mirando, la solución dura al menos `readMs` (4 s), porque es lo único que tiene en ese turno. El botón se queda pulsado, «¡Seguimos!», y se sigue al cumplirse.
- **La voz y los sonidos de la pregunta** suenan solos solo donde se contesta: en clase hay 19 portátiles juntos. Quien mira tiene el altavoz. En la ballena y los minijuegos, todos.
- **«Están eligiendo truco…»** añade «Seguimos en cuanto elijan.»; quien ya ha elegido lee «¡Tuyo! Esperamos a los demás…».
- **El tren, cada dos rondas** (`RULES.train.every`): de ese número salen el motor, el cartel («Sale en la ronda 4»; en esa ronda, los turnos que faltan), los billetes, la palanca y las frases (`TRAIN_RULE`). Con 1 sale cada ronda, con sus frases, sin tocar nada más. En una ronda en la que no sale, la palanca se elige igual, `sides` va vacío y
  los botones dicen por qué estaciones pasa cada vía (`leverWait()`).
- **Billete enseñado, viaje hecho.** En un minuto puede irse alguien, volver, despertarse o sonar el reloj de la partida, y nada de eso cambia la fase: `sides` se cuenta en cada mensaje (`nowView()`, no se guarda) y el cartel, los billetes y los botones se repintan
  aunque `seq` sea el mismo (`foresees()` en `juego.js`). Entre ronda y ronda (minijuego) el cartel ya anuncia el próximo.
- **Una pestaña con la versión publicada** sigue jugando con una sala nueva: el tiempo de cada fase viaja en `game.ms`, así que ve correr el minuto entero. Su tren se rompía en cada viaje sin `train.at` ni `passed`, que ya no existen: `views.js` se los manda (`parked()`), y se podrá quitar en la versión 15.
- **Si a quien elige se le corta la conexión a media fase**, la fase no cambia (`seq` es la misma) y el reloj se para: la tarjeta de turno de los demás dice «Se le ha cortado la conexión. ¡Le esperamos!» (el estado va en la clave de `update()`, en `turno.js`), y vuelve a lo de antes cuando regresa. Antes solo lo decía si la fase empezaba ya sin conexión.
- **Muestras**: `/dev/viaje-sala.html?ver=destino&queda=14`, `&deprisa=1`, `?ver=palanca&ronda=3`; `/dev/viaje-minis.html?fase=objeto&ms=14900`; `/dev/tablero-sorpresas.html?mapa=juguete&ronda=3`. **Pruebas**: `tests/integration/tablero-minuto.test.js` y la última de `tablero-navegador.test.js`.
