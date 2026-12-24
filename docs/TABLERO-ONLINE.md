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
Por turnos: tirar, elegir casilla, contestar. Mientras uno juega, los demás contestan la misma pregunta por puntos.

- **A una estación se llega con el número justo**: si está a 5, hay que sacar un 5. A la Gran Estrella se llega aunque sobren pasos. Antes de tirar se ve qué número hace falta. En «Más opciones», «Partida rápida: pararse en las estaciones» (`quick`), apagada, deja pararse de paso.
- **Dos preguntas** en una estación que falta, en la Gran Estrella y con la ballena.
- **Una sorpresa por mapa**: ballena, órbita que gira o tren. **Un minijuego** para todos al acabar las rondas 3, 6, 9… **Un objeto** guardado.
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

`shared/version.js` va en `'6'` y su foto está rehecha (al unir los cinco encargos). Si después una pantalla usa algo nuevo de lo común, se rehace la foto. No hay que tocar `core/games.js`: es un modo del Trivial.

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
De cada persona: `id` ('p1'…), `key` ('u7'), `userId`, `name`, `avatar`, `frame`, `level` (el de su insignia), `difficulty`, `conn`, `connected`, `disconnectedAt`, `graceTimer`, `restart`, `left`, `idle` (turnos seguidos sin tocar nada) y `stats` (§9).

`room.game`, solo datos simples (se guarda tal cual, §7):

```js
{ id, seq, mapa, packs,                    // packs: en qué ESTACIÓN cae cada planeta, barajado en cada partida
  trip, agenda, clockEndsAt, lastRound,    // startTrip() · agenda(), que se mira al empezar la ronda y ya no cambia
  phase, ms, endsAt, events, turn,         // turn: índice en players; null si juegan todos
  quick,                                   // partida rápida: destinos con reachable(…, { stops: true })
  players: [{ id, cell, emblems, item, points, hits, away, gone, brought }],   // en orden de TURNO, barajado al empezar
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

De la partida (`game.phase`). «Se acaba» es lo que pasa si nadie hace nada:

| Fase | Dura | Quién | Mensajes | Se acaba |
|---|---|---|---|---|
| `turno` | 15 s | quien juega | `bd_roll` · `bd_retry` · `bd_item` (`dados`, `carta`) | juega el emblema si puede; si no, tira |
| `numero` | 10 s | quien juega | `bd_number` | el número con mejor destino |
| `destino` | 15 s | quien juega | `bd_go` · `bd_item` (`empujon`) | el mejor destino (`bestOption()`) |
| `palanca` | 5 s | quien juega | `bd_lever` | se queda como está |
| `planeta` | 10 s | quien juega | `bd_planet` | el de un emblema que le falte, o uno al azar |
| `pregunta` | `answerMs(dificultad, formato)`: la más larga de las servidas | todos | `bd_answer` | cuenta como no contestada |
| `solucion` | 6 s | quien juega | `bd_next` | sigue |
| `ballena-pregunta` | como `pregunta` | todos | `bd_answer` | |
| `ballena-segunda` | como `pregunta`, 12 s al menos | todos | `bd_answer` quien falló · `bd_station` quien acertó | quien no elige se queda |
| `ballena-elige` | 12 s | quien falte por elegir | `bd_station` | se queda |
| `mini-explica` | 6 s; 9 la primera vez que sale ese juego | | | empieza |
| `mini-juega` | la suma de sus tramos (§8) | todos | `bd_play` | se juzga lo que haya |
| `mini-solucion` | 8 s | | | |
| `mini-objeto` | 5 s | quien pueda elegir | `bd_card` | la primera carta |
| `fin` | | | | la sala pasa a `finished` |

**Un turno.** `turno` → (`numero`) → `destino` → (`palanca`) → `pregunta` → `solucion` → (otra `pregunta` y `solucion`, con `try: 2`) → tren → siguiente.

- En la Gran Estrella el turno empieza ya en `pregunta`. Con un solo destino y sin Empujón que usar, `destino` se salta.
- **Cometa**: el servidor tira solo otra vez, de 2 a 6, y vuelve a `destino` con `now.comet: true`. **Remolino**: salta y se acaba el turno, sin pregunta.
- **Destinos**: `reachable(spec, casilla, n, { emblems, stops: game.quick })`. Sin `stops`, solo los de llegada exacta (y la Gran Estrella, aunque sobren pasos). La pantalla calcula lo mismo con la misma función.
- **Estrellitas** (`lightStar()` y `starGift()` de `mecanicas.js`): se enciende una al acertar la primera pregunta del turno en una casilla que no es una estación que falta, ni la Gran Estrella. Con la tercera, `dealItems({ well: false })` da un objeto; si el hueco está ocupado, las tres se quedan encendidas y el objeto llega al empezar el primer turno con el hueco libre.
- **Lumi**: `planeta` y luego `pregunta`; no da emblema.
- **La palanca** (tren, y `crossesSwitch(path)`) va nada más llegar y antes de la pregunta.
- **Objetos**: uno por turno. `dados` abre `numero`; `carta` (con su `n`) y `empujon` (con su `n`) van en un solo mensaje, porque la pantalla ya
  enseña antes a dónde lleva cada número con `itemNumbers()` y `reachable()`. El Empujón vale también tras un cometa.
- **Nadie sabe si ha acertado** hasta `solucion`. Cuando contesta quien juega, a los demás les quedan 5 s (`closing: true`). Si contestan todos los conectados, se cierra ya. Vale lo que llegue hasta 500 ms después.
- **Segunda pregunta**: del mismo planeta y distinta. No la hay si en todo el turno no se ha tocado nada **[S]**.
- **El tren** sale después de cada turno desde la ronda 2, también en la última; no sale por un turno saltado.

**Fin de la ronda**, en este orden: ¿alguien en `done` o ha sonado el reloj? → `fin` · giro, o `ballena-pregunta` · minijuego si `agenda` es `'mini'` ·
ronda siguiente. Solo si no se acaba. El reloj (`clockEndsAt`) no corta un turno: al sonar pone `lastRound: true` y se acaba la ronda; lo mismo hace la
primera pregunta final acertada. Quien ya la ha acertado no vuelve a jugar en esa ronda: es la última.

**Ballena.** `whaleStops()` a todos los que acierten; quien tiene todos los emblemas contesta por los puntos y no elige. Si no sube nadie, el suceso `ballena` lleva a todos con `moved: false`.

### 3.3 Las preguntas

- `services.questions.pickQuestions()` con la dificultad de **cada persona**: la de su curso (`boardDifficulty()`), que puede cambiar en la espera, pasada
  siempre por `control.effectiveDifficulty()`. Nunca Experto. La dificultad de los demás **no se enseña**.
- **«La misma pregunta»**: una por dificultad y del mismo planeta. Quienes tienen la de quien juega contestan exactamente la suya. En la ballena y los
  minijuegos, a los de la misma dificultad les tocan distintas si hay bastantes.
- Formatos: los cinco (este cliente los sabe todos). Sonidos: solo si los quieren **todos** los de la sala y el profe los tiene encendidos. Nada se repite en una partida mientras queden (`game.asked`).
- **Qué planetas se ofrecen**: los de quien crea la sala, encendidos y con al menos `BOARD_CONFIG.minQuestions` por dificultad (los paquetes propios, en total). Los 23
  de hoy tienen 100 o más en cada una, también sin formatos ni sonidos. Se mira al crear, al cambiar y al despegar: si el profe ha apagado uno, `packs_short` con `details.packIds`.

### 3.4 Desconexión, abandono y quedarse solo

| Qué pasa | Qué se hace |
|---|---|
| Se cae la conexión | Se le guarda el sitio y **se le esperan 45 s** (`reconnectGraceMs`). Si es su turno en `turno`, `numero`, `destino`, `palanca` o `planeta`, el reloj espera hasta entonces; en una pregunta sigue corriendo, pero para darlo por no contestado se esperan 6 s más |
| Pasan los 45 s | `away: true`: su ficha se queda, su turno se salta (suceso `salta`), el tren no sale por él y no cuenta para nada |
| Vuelve | Sigue donde estaba con el tiempo que quede. En un minijuego recupera el suyo |
| Dos turnos seguidos sin tocar nada **[S]** | Como si no estuviera: «Descansando». Vuelve con «¡Ya estoy!» (`bd_here`) o haciendo cualquier cosa. Contestar en el turno de otro también cuenta |
| Se va (`bd_room_leave`) | `gone: true`: se quita su ficha. No puede volver. Cobra lo que ya llevaba (§9) |
| Lo expulsan (`bd_kick`) | Lo mismo, y no puede volver a entrar. Solo quien manda, en la espera, en `finished` y jugando con quien esté desconectado o descansando **[S]** |
| Se va quien manda | Manda el siguiente conectado |
| Queda una sola persona | `fin` con `reason: 'solo'`: no gana nadie |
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
  con su asiento. Cada minijuego dice desde qué versión existe (`since`): quien tenga una menor descansa esa vez (`mini.resting`) y recibe un objeto como los demás.
- Errores: `{ t:'error', rid, code, message, details? }`. Los de las otras salas (`not_in_room`, `not_host`, `wrong_phase`, `room_not_found`, `room_full`, `game_in_progress`, `banned`,
  `already_in_room` con `{ code, game }`, `rate_limited`, `validation`, `locked`, `online_off`…) y los de `BOARD_ERRORS`.
- Topes: `BOARD_RATES`, más el contador por IP de códigos que no existen (`rt-join-miss`), que es común a los tres juegos.

### 4.2 Lo que recibe cada persona: `bd_room`

La instantánea **entera**, con lo suyo. Se manda al entrar, al volver y cada vez que cambia algo de la sala o de la fase. Pesa unos 2,5 KB.

```jsonc
{ "t": "bd_room", "rid": "v24", "now": 1800000000000,
  "room": { "code": "KM7RT", "game": "board", "phase": "playing", "hostId": "p1", "maxPlayers": 6,
    "config": { "map": { "modo": "voto", "mapa": null }, "emblems": 3, "packs": ["espacio","animales","historia"], "quick": false, "surprise": true, "minis": true, "clock": 30 },
    "packs": [{ "id": "espacio", "name": "Planeta Cosmos", "subject": "Espacio", "emoji": "🌌", "colors": ["#7C5CFF","#4B3BC4","#FFD166"], "style": "rings", "custom": false }],
    "players": [{ "id": "p1", "userId": 11, "name": "Nora", "avatar": "michi", "frame": null, "level": 7, "connected": true }],
    "map": null, "restart": null, "closesAt": null },
  "game": { "id": "g1", "seq": 41, "mapa": "juguete", "quick": false, "packs": ["historia","espacio","animales"],
    "trip": { "round": 2, "mechanic": "tren", "minis": true, "train": { "at": 8, "lever": "izquierda" } }, "agenda": null, "clockEndsAt": 1800001500000, "lastRound": false,
    "phase": "destino", "ms": 15000, "endsAt": 1800000015000, "turn": 0,
    "players": [{ "id": "p1", "cell": 28, "emblems": ["espacio"], "item": "empujon", "points": 50, "hits": 2, "away": false, "gone": false, "brought": false }],
    "now": { "roll": 3, "n": 3, "comet": false, "item": null, "options": [{ "id": 0, "path": [29,30,0] }, { "id": 29, "path": [29] }] },
    "question": null, "whale": null, "mini": null, "final": null,
    "events": [{ "t": "dado", "player": 0, "n": 3 }] },
  "you": { "id": "p1", "index": 0, "isHost": true, "difficulty": 2, "difficulties": [1,2,3], "invited": [], "question": null, "whale": null, "mini": null } }
```

- **`room.players`** va en orden de llegada, solo con quien sigue; **`game.players`**, en orden de turno y con todos. Se casan por `id`. Color y forma de cada ficha: `PLAYER_STYLES[índice en game.players]`; en la espera, por orden de llegada.
  Si alguien se va durante la partida sigue en `room.players`, con `connected: false`, para tener su nombre.
- **`room.packs`** sigue a `config.packs`; en qué estación cae cada uno lo dice **`game.packs`**. Hay que pasarlos por `tripPacks()` en ese orden.
- **`hits`**: las estrellitas encendidas, de 0 a 3. Con «Solo el tablero» se queda en 0 y no se dibujan.
- **`room.map`** solo en la fase `map`: `{ stage, endsAt, votes: { p2: 'solar' }, among, winner, how, hops }`. Hasta que acaba `vote`, `winner`, `how` y `hops` son `null`. `how`: 'sorteo' · 'voto' · 'empate' · 'nadie' · 'fijo' (los de `mapReveal()`).
- **`room.restart`**: `{ back, expected, resumesAt }` en `paused`.
- **`you.invited`**: `userId` de a quién ha invitado y aún no ha contestado. En `finished`, `you` lleva además `rewards`, `wallet` y `paid: { game, win }`, y `game.final`, `{ reason, winners: [id], mentions: { id: mención } }`.

**`game.now`**, según la fase (si no, `null`):

| Fase | `now` |
|---|---|
| `turno` | `{ retry: packId\|null, brought, final: false }`: `brought` cambia «Volver a intentarlo» por «¡A por el emblema!» |
| `numero` | `{ item: 'dados', numbers: [2, 5] }` |
| `destino` | `{ roll, n, comet, item, options: [{ id, path }] }`: `roll`, lo que salió; `n`, con lo que mueve; `item`, el usado en este turno |
| `palanca` · `planeta` | `{ lever }`: cómo está ahora · `{ packs: [ids] }`: los que puede elegir |

**La pregunta.** `game.question`, igual para todos: `{ kind: 'turn'|'whale', why: 'casilla'|'lumi'|'emblema'|'final'|'ballena', packId, try, tries, answered: [ids], closing }`; en `solucion`, además
`right` (si ha acertado quien juega) y `next: 'segunda'|null`. **`you.question`**, la de cada uno:

```jsonc
{ "q": { "id": "animales-2-121", "packId": "animales", "d": 2, "t": "multiple", "q": "¿Qué ave es esta?", "options": ["Un cuervo","Una lechuza","Un águila","Una paloma"], "image": {…}, "optionImages": null, "sound": null },
  "answer": null, "taken": false, "solution": null, "correct": null }
```

`q` es la pregunta pública de siempre (docs/API.md). `solution` (`{ correctAnswer, explanation, texts?, say? }`) y `correct` no llegan hasta `solucion` o, en la ballena, hasta que se cierra esa pregunta. De los demás solo se sabe **si han contestado**, nunca si han acertado.

En la segunda pregunta de la ballena, `you.question` lleva además **`before`**: la explicación de la primera (o `null`), que si no se perdería al cambiar de pregunta.

**La ballena.** `game.whale: { can: [ids que pueden viajar], chosen: [ids] }` y `you.whale: { step: 'pregunta'|'elige'|'espera'|'puntos', stops: [casillas]|null, choice }`. **Los minijuegos**, en §8. «Conectado», en todo este documento, es quien no está ni caído, ni `away`, ni `gone`.

Mensajes ligeros, para no repetir la instantánea:

| Mensaje | Cuándo | Forma |
|---|---|---|
| `bd_answered` | alguien contesta | `{ seq, answered: ['p1','p2'], closing, endsAt }` → se aplica a `game.question` y a `game.endsAt` |
| `bd_taken` | acuse a quien contesta | `{ rid, seq, answer }` |
| `bd_mini` | cambia algo del minijuego | `{ rid?, seq, now, mini, you }` → sustituyen a `game.mini` y se mezcla en `you.mini` |
| `bd_emote` | un gesto o una frase | `{ playerId, kind: 'emote'\|'phrase', i }`: índice de `EMOTES` o `QUICK_PHRASES` |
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
| `bd_answer` | `seq`, `answer` (como en las demás salas) | `bd_taken` | una vez; repetirla devuelve el mismo acuse |
| `bd_next` | `seq` | `bd_room` | quien juega, en `solucion` |
| `bd_station` | `seq`, `cell`: casilla, o `null` = «Me quedo» | `bd_room` | con `you.whale.step === 'elige'`; no se puede cambiar |
| `bd_play` · `bd_card` | `seq`, `n`, `play` · `seq`, `id` | `bd_mini` | §8 |
| `bd_here` | `seq` (no se mira) | `bd_room` | «¡Ya estoy!» |
| `bd_emote` | `kind`, `i` | `bd_emote` | con asiento |

Los de partida **solo** los puede mandar quien juega, salvo donde la tabla de fases dice «todos»; si no, `not_your_turn`.

### 4.4 Invitar

`bd_invite { userId }` → `bd_invite_sent { rid, inviteId, userId, expiresAt }`; al amigo le llega `bd_invite { now, invite: { id, code, game: 'board', mode: 'board', from, expiresAt } }`. `bd_invite_reply { inviteId, accept }` →
`bd_room`, y a quien invitó, `bd_invite_result { inviteId, userId, username, accepted }`. Reglas, topes y errores, los de los crucigramas. A un amigo con `conn.board` 0 en todas sus conexiones no se le invita: `friend_unavailable`.

### 4.5 Qué NO viaja, o no antes de tiempo

- La respuesta buena, la explicación y lo que se oye en una pregunta con sonido: con la solución. Los nombres de dibujo que la darían, tampoco.
- Si alguien ha acertado o fallado. De quien juega se sabe al llegar la solución; de los demás, nunca.
- La dificultad de los demás y sus preguntas. En los minijuegos, sus jugadas, sus fallos y si lo han hecho bien.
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
| `objeto` · `dado` | `player`, `item` · `player`, `n`, `second?` | `board.roll(n)`; con `second`, los dos dados |
| `justo` | `player`, `n`, `star` | ha salido un número que lleva a una estación que falta (o a la Gran Estrella): «¡Justo, un 4!» |
| `mueve` | `player`, `path` | `board.move()` |
| `remolino` | `player`, `from`, `to` | `board.warp()` |
| `cometa` · `estrella` · `palanca` | `player` (y `lever`) | `board.comet()` · `board.starArrive()` · la palanca |
| `pregunta` | `player`, `packId`, `why` | `questionIntro()` |
| `emblema` | `player`, `packId` | `emblemCeremony()` con `auto`, sin botón |
| `estrellita` | `player`, `hits` | se enciende una en su pasaporte |
| `regalo` | `player`, `item` | se llenan las tres y el objeto entra en su hueco |
| `tren` | `path`, `moves: [{ player, from, to }]`, `passed: [índices]`, `train` | `moveTrain()` tal cual |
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
5. `judge()` → `mini-solucion` con `solution()` de cada uno → `mini-objeto`: `dealItems({ well, have }, rnd)`. Quien no ha tocado nada o no está conectado no recibe; quien descansaba por versión antigua, uno.
6. `bd_card { id }`: con qué se queda. Después, suceso `premio`.

No dan monedas, experiencia ni puntos, y no cuentan como respuestas en las estadísticas **[S]**: solo se marcan como vistas.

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
| `caza` | `{ round, rounds, question, firstMs, everyMs, missed: [i], caught: i\|null, tries, points, done }`; `question.options` y `optionImages`, siempre | `{}` | `{ i }` |

- **`cielo`**: cada uno, de 2 a 5 frases, las que dé tiempo a leer. `light`: la media de los conectados; quien no ha tocado nada cuenta la mitad (en `motor`, cero). Al final se junta: `well` igual para todos.
- **`fila`**: grupos de 2 y 3 si son 5, de 3 y 3 si son 6. La pregunta, con más tarjetas que gente. `put` en un hueco ocupado: si las dos son tuyas se cambian; si no, no pasa nada. Listos cuando han pulsado **todos** los del grupo que no están quietos (§13, B); mover algo los quita. `wrong`: «Algo no encaja», las buenas quedan en `fixed`. No se dice quién ha puesto cada tarjeta. `free`: las de quien lleva 8 s sin tocar o se ha caído.
- **`luces`**: dos tramos de 14 s; en Fácil, **una** ronda que dura los dos (si todos están en Fácil, un solo tramo de 28 s). `good`: ha apagado la buena y esa ronda no cuenta. `forgiven`: en Fácil, la primera de la partida (`game.forgiven`) se perdona.
- **`estrellas`**: tramos `mirar` (6-10 s, el que más necesite) y `jugar`. Las caras viajan siempre: la pantalla las tapa. Al volver de una pausa o de una caída las enseña otros 3 s y quedan 10 al menos.
- **`caza`**: el cometa `i` sale a los `firstMs + i × everyMs`; antes no vale. Al final quedan quietos.

### 8.3 Pantallas de los minijuegos (D)

La partida (C) solo hace tres cosas, en `viaje-sala/juego.js`: `mountMini(host, env)` al entrar en una fase `mini-…`, `update(game, you)` con cada mensaje y `destroy()` al salir. Interfaz: cabecera de `views/viaje-minis/index.js`.

- **`marco.js`** pone la explicación (Lumi, `MINIS[id].text` y el `demo()` del juego), el reloj, quién ha terminado, la solución (igual en los seis) y elegir objeto.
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
| `tren` | tren, tres marcas (`trainAhead()`), palanca y billete a quien vaya a recoger | `trainForecast()`; `text`: «El tren te llevará a Cronos» y, si `sure` es falso, «si nadie la mueve» | `tren`, `palanca` |

- `play()` se cumple **antes** de `ms`, mueve también las fichas y al acabar llama a `board.place()`. La cámara la lleva C (`camera.follow()`).
- Hace falta en el núcleo, y lo pone E: **`board.setSpec(spec)`** (tras un giro, `setLit()` y los nombres de las casillas usan el mapa girado) y sacar del lienzo fijo las plataformas del solar y la locomotora **solo** con la sorpresa encendida: `boardEl(spec, { surprise: true })`. Apagada, todo como hoy.
- Durante el giro hay que ver casillas y fichas moverse juntas. Capturas de los 8 giros, a 3, 4 y 6 emblemas. `leverEl(side)` en `tren.js`, para los botones de `palanca`.

## 9. Premios, estadísticas y logros

- **Cada respuesta** del tablero y de la ballena: `activity.recordAnswer({ …, mode: 'board', online: true })`, con su dificultad de verdad. Suma experiencia y monedas por acierto como en las demás salas (`ECONOMY` × `mult`). Puntos: `BOARD_POINTS`; se ven y no deciden nada.
- **Al acabar**, una vez por persona: `rewards.grant(…, { gameCoins: true })`, con el tope diario de partidas. Terminar, `coinsOnlinePlay` y `xpGameCompleted`; ganar, `coinsOnlineWin`. Quien se va cobra solo lo de sus respuestas.
- **Para que no se infle entre dos cuentas** (`BOARD_PRIZES`): ni terminar ni ganar pagan si no se han contestado la mitad de las preguntas propias, con 3 rondas y 5 minutos jugados. Ganar paga **3 veces al día** como mucho, y solo si otra persona ha cumplido también esa parte. Una victoria que no paga tampoco suma en `online_wins`.
  Se dice con calma, sin reñir: «Hoy ya has cobrado tus tres victorias. ¡Seguid jugando por gusto!».
- **Historial**: `activity.recordGame({ mode: 'board', online: true, weeklyPoints: 0, place: null, won: pagada, meta: { mapa, emblems, code } })`. Ni trofeos, ni ligas, ni clasificación semanal. No se escribe en `online_matches`.
- **Logros**, tres, en `online`: «El Gran Viaje» (terminar 1, 10 y 40; contador `games:board`), «Buscaemblemas» (10, 50 y 200; `board:emblems`) y «Los tres mapas» (terminar en los tres; `board:maps`, que sube la primera vez en cada uno). Solo con partidas que pagan.
- **Misiones**: ninguna nueva **[S]**: no se puede cumplir a solas. Las de contestar preguntas y ganar en línea avanzan jugando.
- **Menciones** (`MENTIONS`): a cada uno, una verdadera y distinta, de la más rara a la más corriente; si no queda ninguna, «Ha hecho el viaje entero». Contadores en `stats`: `whaleRides · trainRides · orbitRides · worms · comets · itemsUsed · secondRight · othersRight · steps · answered · asked · right · streak · maxStreak`. Un empate vale para varios, pero solo se le da a uno.

## 10. Pantallas

### 10.1 Rutas y entradas

`#/online/viaje` (crear) y `#/online/viaje/:code` (la sala, en todas sus fases). Se llega desde **Online** (tarjeta «El Gran Viaje», 2-6 jugadores), con **«Tengo un código»** (`game: 'board'` → la sala; sin sesión, a entrar primero), por invitación y con la banda «Volver a tu sala».

### 10.2 Crear sala

`GET /api/board/options` (A; con sesión) → `{ packs: [{ id, name, subject, emoji, colors, style, custom }], difficulty, difficulties, emblems }`: planetas que valen, dificultad de su curso, las encendidas y los emblemas que se proponen. 403 `locked` (`mode_off`) u `online_off`.

De arriba abajo: **mapa** (`mapChoiceEl()`, sorteo de entrada) · **emblemas** 3, 4 o 6 con lo que dura más o menos entre cuatro (`minutesOf(config, emblems)`: 27, 33 y 42 min; con partida rápida, 23, 27 y 35; solo el tablero, 43, 53 y 66) · **planetas**: la pantalla se abre con tantos como emblemas, sacados al azar; botón «Al azar» y cambio uno a uno; al cambiar los emblemas se quitan o se añaden al azar · **«Con todo» / «Solo el tablero»** ·
«Más opciones»: reloj, partida rápida, y sorpresa y minijuegos por separado · «¡Crear sala!». Se puede empezar sin tocar nada. La valida `mergeConfig()`. Los mismos ajustes, en la espera, para quien manda.

### 10.3 La sala

- **Espera**: código grande, quién hay (2-6), **los planetas elegidos a la vista de todos**, tu dificultad (solo tú la ves), invitar, gestos y «¡Despegar!» (quien manda, con dos o más).
- **Mapa**: `mapVote({ view: 'jugadores' })`, `mapDraw()` y `mapReveal()`, con lo que dice `room.map`.
- **Partida**: `boardEl()`, `boardCamera()`, pasaportes, tarjeta de turno, pregunta encima (el tablero en pausa debajo), minijuego a pantalla completa. Siempre a la vista: de quién es el turno, ronda, reloj si lo hay, aviso de lo que viene, gestos y salir (con confirmación). Al ser tu turno, sonido corto y anuncio.
- **Final**: quien gane, uno o varios; la mención de cada uno; tus premios; «Otra» (quien manda) y salir.

Los textos de excepciones (cometa, remolino, primera ballena…) son carteles cortos la primera vez que ocurren en la partida; no hay manual al empezar.

### 10.4 Para todas

De 360×640 a 1920×1080, de pie y apaisado; botones de 44 px o más; todo con teclado y foco visible; un `aria-live` por pantalla que cuenta turno, tirada, destino y resultado; «texto grande», alto contraste y «menos movimiento»; nada solo por color ni por sonido. Frases cortas, en español de España y sin dar por hecho niño o niña.

## 11. Tamaños y carga

- La app al arrancar solo trae de más `shared/tablero/version.js` y `online/board-global.js` (5 KB como mucho). Todo lo demás, al entrar en `#/online/viaje…`.
- El mapa elegido se carga con `loadMap()` en la fase `map`, durante la presentación; para votar se cargan los tres (miniaturas). La sorpresa, al montar el tablero. Cada minijuego, en su explicación.
- Topes por archivo, sin comprimir: un minijuego 14 KB, `marco.js` 16, una sorpresa 20, el total de `viaje-sala/` 125 (§13), cada CSS 24.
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
- La pieza tiene además **`finish()`** (corta y deja el resultado; `play()` se cumple) y **`tell(event)`** (lo que ha pasado en una frase con nombres, para el cartel de «menos movimiento» y el lector de pantalla). `update()` y `destroy()` a media animación hacen lo mismo que `finish()`. `update()` admite `last: true` en la última ronda: quita la flecha del giro, que ya no se cumplirá (el tren sigue igual hasta el final). Hoy la partida no lo pasa. **Para C**: cortar una sorpresa no deja fichas en el aire, así que no obliga a rehacer el tablero.
- **`tell()` de la palanca** dice «el lazo de arriba / de abajo» con el mapa de pie, que es donde están. **Para C**: la frase fija «irá a la izquierda» no vale en el móvil; y `leverEl(side, { size, title, vertical: base.vertical })` dibuja el ocho de pie.
- `play()` avisa a los 0,985 de `ms` como muy tarde: en un ordenador lento se salta al final en vez de retrasar a nadie. Con «menos movimiento» se queda 1,4 s con un aro en las casillas a las que ha ido alguien.
- **Núcleo**: `boardEl(spec, { surprise })`, `board.loose`, `board.paints`, `setSpec()`, `tokenAt(i)`, `spotsAt(cells)`, `lift(i, host)`, `land(cells)` y tres capas en el lienzo de juego: `marks` (suelo), `ride` (debajo de las fichas) y `air` (encima).
- **Billetes**: no salen en la ronda 1, porque el tren no arranca hasta la 2.ª; las marcas, sí. La flecha del giro lleva tantos galones como puestos va a girar.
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
- **`bd_card`** se contesta con `bd_mini` (con `cards` y `card` en `you`), y si era el último, con la instantánea de la ronda siguiente detrás. Si a nadie le toca elegir (a todos les ha tocado uno solo), `mini-objeto` dura lo suyo para que se vea.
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
- **Medido con el servidor** (robots a ritmo supuesto de niño, 4 personas, 24 partidas por caso; minijuegos simulados), a 3, 4 y 6 emblemas: con todo, 30, 37 y 53 min (se anuncian 27, 33 y 42); «Solo el tablero», 43, 52 y 67 (se anuncian 43, 53 y 66). Son supuestos, no niños.
- **Al tirar**, la tarjeta deja encendido el número que se ha clavado también mientras se elige destino.
