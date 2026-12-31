# Ajedrez: el contrato

El segundo juego de **Clásicos**: el ajedrez de siempre, entre dos ordenadores, sobre la base común de mesas (`docs/CLASICOS.md`, aquí **CL**). Lo que no diga este documento es como en CL. En reglas y números manda el código de `shared/clasicos/ajedrez/`.
Tres ideas mandan: **quien sabe encuentra el de siempre · quien no sabe empieza sin un adulto · perder no quita nada**.
Está hecho. Donde al construirlo se cambió algo, este documento ya dice cómo quedó. `A/` era la carpeta de trabajo de la construcción: no está en el proyecto.

## 1. De dónde se parte

| Qué | Dónde | Cómo está |
|---|---|---|
| Reglas | `shared/clasicos/ajedrez/{reglas,partida,notacion,porque}.js` | hecho; 48 pruebas. Comparado con otro motor, posición a posición (§18) |
| Piezas, tableros y rótulo | `public/js/art/clasicos/ajedrez.{js,css}` | hecho; visto a 36 px y en gris |
| Lecciones y retos | `content/ajedrez/{lecciones,retos}.json` | 12 lecciones (46 pasos) y 60 retos, comprobados con el motor (§13) |
| Quién valora un paso o un reto | `A/plan/listo/shared/clasicos/ajedrez/aprender.js` | hecho y probado |
| Opciones, topes y frases del final | `A/plan/listo/shared/clasicos/ajedrez/opciones.js` | hecho y probado |
| Adaptador | `A/plan/listo/server/realtime/tables-lib/games/chess.js` | hecho; 17 pruebas, y 6 por WebSocket |
| Cambios de la base | `A/plan/listo/base.diff` | probados en una copia |
| Migración | `A/plan/listo/server/db/migrations/570_chess.js` | hecha; medida con 15.000 partidas |
| Cómo se juega y cómo se ve | `A/plan/JUEGO.md`, `A/maquetas/`, `A/capturas/` | maquetas. Si no coinciden con este contrato, manda este |

Falta: servicio y REST, premios y logros, vista del profe, y **todas** las pantallas de verdad.

**En qué cambia este contrato lo que decía `JUEGO.md`**: Solo peones queda para la segunda versión · quien se queda porque el otro se va **gana** · la primera jugada tiene 2 minutos, y sin ella la partida no llega a empezar · se puede seguir otro día · los emoticonos y frases son los de la base, sin añadir.

## 2. La base: qué se añade y qué no

### 2.1 Se añade (`base.diff`; las cartas se comportan igual)

| Archivo | Cambio | Por qué |
|---|---|---|
| `tables-lib/queue.js` | se empieza con `seats.usual` del juego, no con 4 | si no, sienta a 3 o 4 personas en un tablero de dos, y a dos las hace esperar 6 s |
| `tables-lib/engine.js` | «a solas» también con reloj por persona y sin reloj: `aloneSince`, y `tb_finish` a los 45 s | si al rival se le va internet, hoy hay que esperar a que se le acabe el tiempo |
| | esperas con `apart: true`: tiempo propio, que no gasta el reloj de nadie | la primera jugada (§5.2) |
| | al rendirse o acordar tablas se descuenta lo que se llevaba pensado | el reloj del final no cuadraba |
| | la cortesía del reloj es una bolsa por persona y partida; `slow` avisa al juego de que se lleva `slowMs` con la misma jugada; `anytime`, las jugadas que valen también en pausa | §5.1, §5.3 y §6.2 |
| `tables-lib/hub.js` | `rematch(config)` del juego antes de una revancha · `EXTRAS[juego].meet` al crear una sala · un `not_now` de la pausa no se recuerda por `rid` · cambiar opciones con el final a la vista quita los «¡Otra!» de los demás | §6.2, §6.4 y §7.6 |
| `tables-lib/views.js` | `final.bank`: `[ms, ms]`, si hay reloj | enseñarlo en el final |
| `tables-lib/games.js` | `GAMES.chess` y `EXTRAS.chess.quick` | alta |
| `tables-lib/hub.js`, `invites.js`, `queue.js` | `gameOn(juego)` y `assertOn(juego)`; `closeWaiting(cuáles)` | apagar solo el ajedrez (§10) |
| `tables-lib/hub.js` (`voted`) | la espera corta de la revancha mira a quien está **sentado**, no a quien mira | con alguien mirando, eran siempre 10 s |
| `shared/clasicos/online.js` | `CLASSIC_GAMES.chess`; `cards.mode: 'cards'`; errores `illegal` y `promo` | alta |
| `shared/clasicos/version.js` | `TABLES_CLIENT = 2` | §16 |
| `shared/constants.js` | `cards` y `chess` en `switchableModes` | §10 |
| Pruebas de la base | `mesas-kit`, `clasicos-contrato`, `clasicos-portal`, `clasicos-profe` | lo que esperaban de «un solo juego». `clasicos-contrato` lee también este documento: un código de error sin explicar aquí o en CL la hace fallar |

La base se estaba terminando mientras se escribía esto: si algún trozo del `.diff` no entra, se pone **a mano** siguiendo la tabla, y mandan las pruebas de las dos partes.

### 2.2 No se añade

Compensar la red jugada a jugada · emparejar por nivel · tablas en el marcador de la mesa (`wins` solo cuenta victorias) · frases o emoticonos nuevos · mesas que se quedan abiertas de un día para otro · hueco para la clase entera (`batch` y `reserved` siguen sin construir) · bots. No se toca `cards.js`, `cartas.js`, `calculo.js`, `clasicos/opciones.js` ni una pantalla de las cartas, salvo donde §17.3 lo dice con nombre.

## 3. El adaptador (`tables-lib/games/chess.js`)

Cumple CL §5.1. Puro: sin hora, nombres ni azar propio.

### 3.1 Opciones (`opciones.js`)

| Campo | Valores | De salida | |
|---|---|---|---|
| `time` | `'none'` · `'5+0'` · `'10+0'` · `'15+10'` | `'10+0'` | minutos por persona + segundos por jugada |
| `help` | sí · no | sí | «Con ayudas» o «Como en un torneo»: igual para las dos personas |
| `white` | `null` · `0` · `1` | `null` | asiento que lleva blancas; `0` es quien crea la sala; `null`, a suertes |
| `watch` | sí · no | sí | se puede mirar |
| `from` | `null` · texto | `null` | jugadas de una partida guardada, para seguirla (§6.4) |

`merge` rechaza lo que no esté en la tabla, con `{ field, message }`. Buscar rival usa `QUICK`: 10 minutos, con ayudas, sin mirones.
`help` solo cambia lo que **pinta** cada pantalla. Lo ilegal se rechaza siempre.

### 3.2 Estado
`{ config, white, game, acts:[n,n], ask, asks, asked:{ draw:[n,n], later:[n,n] }, last, late, closed }`. `game` es la partida de `partida.js`. `acts`: jugadas hechas **hoy** por cada asiento. `closed`: se ha cerrado sin que la partida acabe (`adjourned`, `nostart`, `long`).
Al guardar va solo la lista de jugadas y `end`; `load` la rehace entera con `replay` y así se comprueba.

### 3.3 Para el final y los premios
`summary(state, seat)` → `{ acts, table: {}, moments: [], counts: { castle, promos, minor, ep, mate }, record: { moves, color, time, help, plies } }`. `counts`, solo lo de hoy. `record` es lo que se guarda en Partidas.

## 4. Mensajes

Los `tb_…` de CL §6. Ninguno nuevo. `tb_create { game: 'chess', config }`, `tb_queue { game: 'chess', variants: ['classic'] }`.

### 4.1 Jugadas (`tb_act.move`)

| `move` | Turno | Qué hace | Contesta |
|---|---|---|---|
| `{ type:'move', from:'e2', to:'e4', promo?:'q'\|'r'\|'b'\|'n' }` | sí, con `turnSeq` | mueve. Enrocar: el rey, dos casillas | `tb_room` |
| `{ type:'resign' }` | suelta | rendirse | `tb_did { ok }` |
| `{ type:'ask', kind:'draw'\|'later' }` | suelta | propone tablas, o dejarla para otro día | `tb_did` |
| `{ type:'yes', n }` · `{ type:'no', n }` | suelta | contesta a **esa** propuesta. Una que ya no está: `late` | `tb_did` |
| `{ type:'still' }` | suelta | «Sigo aquí», sin reloj | `tb_did` |
| `{ type:'close' }` | suelta | «Terminar aquí», si a quien le toca no contesta | `tb_did` |

**La jugada la valida el servidor.** El cliente solo dice de dónde a dónde: ni pieza, ni jaque, ni posición. El servidor tiene la suya y la compara con las legales. Lo demás que venga en `move` se tira.

| Error | Cuándo | Qué hace la pantalla |
|---|---|---|
| `illegal` | esa jugada no vale | la pieza vuelve; con ayudas, `whyNot` dice por qué |
| `promo` | falta en qué se convierte el peón | se abre el selector |
| `not_your_turn`, `stale` | no te toca, o ya había otra jugada | nada: se pinta lo que llegue |
| `not_now` | quien mira, o fuera de partida | nada |
| `validation` | mensaje mal hecho | «Esa jugada no vale.» |

`tb_did { ok:false, why:'late'|'not_now' }` no es un fallo: se quita el botón.

### 4.2 La instantánea
`tb_room` entera en cada cambio, igual que en las cartas (`people`, `clock`, `alone`, `you`…). Lo propio va en `state`:

```js
state: {
  white: 0,                                 // asiento que lleva blancas
  moves: 'e2e4e7e5',                        // de aquí sale TODO: replay(moves) da tablero, turno, jaque, comidas, repeticiones y final
  ask: { n: 3, kind: 'draw', seat: 1 },     // propuesta sobre la mesa, o null
  late: null,                               // sin reloj: asiento que no contesta
  can: { draw: false, later: true },        // lo que YO puedo proponer ahora; null si miro o ha acabado
  left: { draw: 3, later: 2 },              // cuántas me quedan; null si miro
}
clock: { seat, kind: 'move'|'first', endsAt, ms, bank: [600000, 594210] }     // bank: null sin reloj, y con 'first' no corre
final: { winners: [0], reason: 'mate', bank: [ms, ms], moments: [], you: { paid, rewards, calc: null } }
```
Las dos personas y quien mira ven lo mismo: no hay nada escondido. Medido: 1,3 KB con 100 medias jugadas, 1,7 con 200, 2,1 con 300 y 2,6 con 380; A las 600 medias jugadas (300 por persona) se para sola en tablas (`long`). Lo peor que cabe imaginar —600 jugadas, siguiendo una guardada de 200 y con diez mirando— son unos 5,8 KB (visto, al acabar) y 4,9 jugando: el tope de `chess` en `tests/clasicos-forma.js` es de 6 KB jugando y 7 al acabar, porque el final lleva los premios, y el de las cartas no se toca.

### 4.3 Sucesos (`events[].t`)
`deal { white }` · `move { seat, from, to, piece, take, promo, castle, ep, check }` · `ask { seat, kind }` · `yes`/`no { seat, kind }` · `resign { seat }` · `flag { seat }` (tiempo) · `late { seat }` · `still { seat }` · `left { seat }` · `end { winners, reason }`.
Sirven para animar, sonar y leer en voz alta. **Nunca** para saber cómo está la partida: eso sale de `moves`.

### 4.4 Motivos del final (`ENDS`)
Con ganador: `mate` `resign` `time` `gone`. Tablas: `stalemate` `repetition` `fifty` `material` `agreed` `long`, y `timeMaterial` `resignMaterial` `leftMaterial`: se acabó el tiempo, se rindió o se fue, pero al rival no le quedaban piezas para dar mate de ninguna manera. Es la regla de la FIDE, y evita que alguien con solo el rey «gane». Sin resultado: `adjourned` (guardada) `alone` (se han ido las dos; guardada) `nostart` `broken`.
Si alguien sale, el motivo es `gone` y no `left`: en `classic_games`, `left` es la fila de quien se fue.

### 4.5 Qué hace el cliente con una jugada propia
1. Comprueba con `play()`. Si no vale, ni la manda.
2. La pinta ya, un poco más clara hasta que conteste el servidor, y suena.
3. Llega `tb_room`: se rehace desde `moves`. Lo mismo: se queda. Distinto o error: vuelve a lo que diga el servidor.
4. Si `moves` trae **una** media jugada más, se anima; con más, o con menos (revancha), se salta a la posición.
Mientras hay una sin contestar no se puede coger otra pieza. No se adelanta jugada en el turno del otro.

## 5. Relojes

### 5.1 Quién manda
**El servidor, siempre.** El cliente enseña `clock.endsAt` corregido con `now` (`tables.left()`); al llegar a cero enseña 0:00 y espera: nunca dice que alguien ha perdido.
- Una jugada llega → se descuenta lo pensado → se suman los segundos → corre el del otro.
- **Cortesía de 500 ms** (`bankLagMs`) al acabarse el tiempo, por la red, y como mucho **1,5 s en toda la partida** por persona: con el reloj a cero, lo que se tarda de más sale de ahí. Si se diera entera cada vez, un programa podría jugar sin tiempo para siempre. Un reinicio no la rellena. Nada más: compensar cada jugada se podría trucar desde el navegador.
- Red lenta: el retraso lo paga quien lo tiene, como mucho lo que tarde el mensaje. Con 300 ms y 40 jugadas son 12 s de 10 minutos: se acepta y se dice en Ayuda («Con mala conexión, mejor sin reloj»).
- Si no hay respuesta en 1,5 s, sale «Enviando…» junto al reloj. Al reconectar, `tables-client.js` manda lo mismo con el mismo `rid`: no se juega dos veces.
- Tiempo agotado: gana la otra persona o, si con sus piezas no podía dar mate de ninguna manera, tablas (`timeMaterial`).

### 5.2 La primera jugada
Cada persona tiene **2 minutos aparte** para la suya (`kind: 'first'`, `LIMITS.firstMs`), que no gasta reloj: con 6 años, leer la pantalla ya lleva uno. Cuando quedan 45 s se avisa, con un sonido: «¿Sigues ahí? Haz tu primera jugada para empezar»; la otra persona lee «Falta que mueva Leo». Si es la otra persona quien no llega a mover y además no está, a los 45 s se puede terminar (§6.1). Si no llega, la partida no ha empezado (`nostart`): nadie gana, pierde ni cobra, y se puede dar a «¡Otra!». Solo en partidas con reloj.

### 5.3 Sin reloj
En ajedrez no se puede pasar, así que no se pierde el turno.

| Desde la última señal | Qué pasa |
|---|---|
| 5 min | solo a quien le toca: «¿Sigues ahí?» · botón «Sí, estoy pensando» (`tb_here`) |
| 6 min | `late`. A la otra persona: «Leo no contesta» · «Esperar» / «Terminar aquí» (`close` → gana, `gone`). A quien le toca: «Sigo aquí» (`still`) |
| 12 min | se guarda y se cierra sin que gane nadie (`adjourned`) |

Y aunque dé señales: a los **15 minutos con la misma jugada** (`slowMs`) la otra persona ve «Leo lleva mucho rato pensando» · «Esperar» / «Guardarla». Guardarla ya no necesita permiso (`ask later` la cierra en el acto, `adjourned`), y no gana nadie. Sin esto, tocar una pieza de vez en cuando dejaría a la otra persona atrapada. En la mesa se nota en que `can.later` es sí y `left.later` es 0.
Lo que se dice antes de «Terminar aquí» es lo que va a pasar (`ifLeaves`, en `voz.js`): ganas tú, tablas, se guarda o no gana nadie.

Mover, tocar una pieza, «Sigo aquí» y proponer o contestar una propuesta son señales: quitan el «no contesta» y se vuelve a contar desde ahí. Coger una pieza manda `tb_here` como mucho **una vez por minuto**.

### 5.4 Cómo se ve
Por debajo de 1 minuto: naranja, un símbolo de reloj de arena y **un** sonido suave. Por debajo de 20 s, décimas. Sin parpadeos, tictac ni voz.

## 6. Irse, volver y dejarla para otro día

### 6.1 Si se cae internet
El sitio es suyo y **su reloj sigue** si le toca: pararlo sería un truco. A los 6 s la otra persona ve «Leo está volviendo…»; a los 45 s de quedarse a solas (`alone.canFinishAt`), «Esperar» / «Terminar aquí» (`tb_finish`). Si termina, gana (`gone`; o tablas, `leftMaterial`). No acaba sola mientras quede alguien: con reloj, acaba el reloj; sin reloj, §5.3. Los 45 s cuentan **desde que se queda a solas**: si se habían ido las dos, quien vuelve primero también espera. Con las dos fuera nadie pierde por tiempo: a los 3 minutos se guarda (`alone`). Si alguien vuelve antes, cuenta lo que haya corrido el reloj, y si ya no quedaba, acaba entonces.
Volver: `tb_resume`, y la pantalla sale tal como está, sin animar lo perdido.

### 6.2 Reinicio del servidor
Como en CL §15: se guarda la mesa con el tiempo de cada reloj, y queda en pausa hasta que vuelven las dos o pasan 30 s. A quien le tocaba tiene al menos 10 s. Se conservan la propuesta sobre la mesa y las cuentas del freno. En la pausa no se mueve, pero **rendirse sí vale**: salir entonces acaba la partida y se cobra. Una jugada que llega en la pausa se contesta con `not_now` y la pantalla la manda sola al seguir. Más de 15 minutos apagado: la mesa se pierde (`lost`), y **la partida también**; se acepta en la primera versión.

### 6.3 Salir a propósito
«Salir» en plena partida pregunta: «Si sales ahora, gana Leo. También puedes dejarla para otro día.» → **Seguir jugando** (grande) · Dejarla para otro día · Salir. Al salir, la pantalla manda `resign`, espera el final y luego `tb_leave`: así quien sale cobra lo de acabar, que saliendo a secas no cobraría. La pregunta dice siempre lo que va a pasar: gana Leo, tablas, se queda guardada (si se acaba de volver a una) o no gana nadie. Si la otra persona no está y ya se puede terminar, sale también «Terminar aquí». Sin conexión se sale al momento: se le dice al servidor en cuanto vuelva. Cerrar la pestaña es como perder internet (§6.1).

### 6.4 Seguir otro día: **sí**
Las mesas viven en memoria y no se quedan abiertas. Lo que se guarda es la partida:
1. Queda «guardada» (`result: 'open'`) al acordarlo (`ask later` → `yes`), a los 12 minutos sin contestar o si se van las dos.
2. En **Partidas** sale con «Seguir». Abre una sala nueva con `config.from` = sus jugadas y `config.white` para que cada cual lleve su color. El tiempo se elige otra vez, entero.
3. La sala enseña el tablero parado y «Seguís una partida guardada»: quien entra lo ve **antes** de «¡Empezar!». Si están en línea, «Invitar a Leo» sale el primero. Puede sentarse otra persona: es una sala con código como las demás.
4. `from` lo valida el servidor rehaciéndola con las reglas: de 2 a 200 medias jugadas y sin acabar. Da igual que alguien se la invente: solo le daría una posición que los dos ven, y se cobra solo por lo jugado hoy (§9).
5. Al guardarse una partida nueva se borra la guardada de la que sale (§8.2). «¡Otra!» después empieza de cero, también para los avisos: la sala ya no lleva `from`.
6. Si las dos personas dan a «Seguir», la segunda va a la sala de la primera (`EXTRAS.chess.meet`), siempre que siga en espera, tenga sitio y sea la misma partida.

## 7. Juntarse, proponer, mirar

### 7.1 Con código e invitando
Como CL §7. Con dos sentados, quien manda ve «¡Empezar!». Una tercera persona con el código: «Mirar», si se puede; si no, `room_full`.

### 7.2 Buscar rival, sin dejar esperando
**Una sola cola**, sin elegir nada. Con dos personas, ya. No se empareja por nivel: hay poca gente, y se diría quién sabe menos.
Mientras se espera sale un reto de «Mate en una», jugable; al encontrar rival, «¡Tienes rival!» y a la mesa. A los 20 s: «Puedes seguir con los retos: te avisamos». Al minuto: «Ahora mismo no hay nadie más» → «Crear sala e invitar» · «Seguir con los retos». Sin bots y sin fingir que se busca. Las rápidas no se pueden mirar.
Si al entrar ya tenía una partida empezada, de ajedrez o de cartas, no se busca ni se dice «¡Tienes rival!»: «Ya tienes una partida en marcha. ¡Te llevo a ella!». La cola de las cartas hace lo mismo.

### 7.3 Tablas y «otro día»

| | Tablas (`draw`) | Otro día (`later`) |
|---|---|---|
| Por persona y partida | 3 | 2 |
| Desde | su 5.ª jugada | su 1.ª |
| Entre una y otra | 10 jugadas suyas | 5 |

Una propuesta a la vez, sea de quien sea. **Mover es decir que no**, y no hay que contestar. Si las dos personas proponen lo mismo, hecho. El freno lo guarda el servidor: recargar no lo salta. La pantalla enciende los botones con `state.can` y dice cuántas quedan con `state.left`.
La propuesta no tapa el tablero ni para el reloj: sale bajo él, con «No, sigo» y «Vale, empate».
**Tablas que llegan solas**: ahogado, la misma posición tres veces, 50 jugadas sin comer ni mover peón, y material con el que nadie puede dar mate. En un torneo, a la tercera y a las 50 se **piden**, y solas llegan a la quinta y a las 75; aquí se paran solas antes porque quien aprende no sabe que se piden. En la segunda repetición se avisa a las dos personas: «Si se repite otra vez, tablas» (`timesSeen(game) === 2`). Se cambia en `REPEAT` y `QUIET_MOVES`.

### 7.4 Rendirse
Dentro de «Acabar antes», lejos del tablero, desde su 2.ª jugada, con segunda pregunta: «¿Seguro? Perder una pieza no es perder la partida». Lo grande es siempre **Seguir jugando**. Los botones tardan 0,6 s en hacer caso. Vale sin ser tu turno. Si con las piezas del rival no hay mate posible, son tablas (`resignMaterial`).

### 7.5 Mirar
Hasta 10, con código y solo si la partida lo permite. Ven lo mismo que quien juega, desde las blancas, y pueden girar el tablero. No proponen, no mandan gestos y no mueven: `not_now`. Quien juega ve cuánta gente mira y quiénes. El maestro entra así a proyectar una mesa.
Soplar desde otro sitio no se puede impedir; por eso ganar está topado y no hay clasificación.

### 7.6 Revancha
«¡Otra!» cambia los colores. En cuanto lo dicen las dos, 3 s. Las que seguían una guardada empiezan de cero. A la quinta, «¿Un descansito?» (base).

## 8. Datos

### 8.1 Migración `570_chess.js`
La base termina en la 565 y la 560 la usa el torneo de otra rama. Solo añade; repetirla no hace nada; la versión anterior del juego arranca igual y no la mira. Si al juntar hay otra 570, se usa el siguiente número libre.
- `chess_games`: una fila **por persona** y partida: `user_id, game_id, ended_at, rival_id, color, result ('won'|'lost'|'draw'|'open'), reason, time, help, plies, moves, reviewed`. Si el rival borra su cuenta, `rival_id` queda a `NULL` y se lee «Alguien que ya no está».
- `chess_learned`: `user_id, item, at`. Un paso de lección no se guarda; la lección entera o el reto, sí.

**Cuánto ocupa** (medido: 300 personas × 50 partidas de 40 a 119 medias jugadas): 7,2 MB, 479 bytes por partida. Lo aprendido, 0,5 MB. Leer las 20 últimas, 0,06 ms.

### 8.2 Servicio `server/services/chess.js`
```js
record(person, match) → void    // dentro de la transacción de settle, con la fila de classic_games recién puesta
counts(person, match, paid) → { chess: … }     // suma los contadores de §9.3
mine(user) → { games: [todas las guardadas y las 20 últimas acabadas, por fecha], open: n, learned: [ids], stats: { games, lessons, mates, takes } }
game(userId, gameId) → fila | 404
learn(userId, item, answers) → { first, rewards }
review(userId, gameId) → { first }
group(teacherId, groupId, days) → { members: [{ id, name, lessons, mate, cometela, games }] }
```
- `services/classics.js` lo llama desde `payOne` si `game === 'chess'`: un `if`, y las cartas siguen igual.
- `result`: `won`, `lost` o `draw` según `winners`; `open` si `ENDS[reason].again`. `nostart` no se guarda. `broken`, tampoco.
- Al apuntar, y en la misma transacción: `DELETE … WHERE user_id = @user AND result = 'open' AND rival_id IS @rival AND moves = @from`, solo si la partida venía de una guardada, y se dejan **50** (`LIMITS.kept`): hasta 20 guardadas (`LIMITS.open`), que no se borran por jugar otras, y las acabadas más recientes.
- Con `person.left` (ha salido a secas, sin rendirse antes: una pantalla vieja o tocada) llega solo su fila y antes de que acabe la partida: `result: 'lost'`, `reason: 'gone'` (aunque para quien se queda acabe en `leftMaterial`: es rarísimo y solo pasa sin rendirse antes); con menos de 2 medias jugadas no se guarda. El rival sale de `match.table`, no de `match.people`. Quien se queda gana, y cobra la victoria si la otra persona había hecho sus 4 jugadas, como en §9.1 y con los mismos topes.

### 8.3 REST (`server/routes/chess.js`, en `/api/classics/chess`; con sesión)

| | Devuelve |
|---|---|
| `GET /content` | lecciones y retos (23 KB; con `ETag`, y caché de una hora) |
| `GET /me` | `mine(user)`; de cada partida: `{ id, endedAt, rival: { id, name }\|null, color, result, reason, time, help, plies, reviewed }`, sin jugadas |
| `GET /games/:id` | la misma, con `moves`. Solo la suya: de otra persona, 404 |
| `POST /games/:id/reviewed` | `{ first }`. Se manda al llegar al final repasando |
| `POST /learned { id, answers }` | `{ first, rewards }`. `answers`: una lista por paso (reto: un solo paso). El servidor lo rehace con `solves()`; si no sale, 400 y no se apunta. 30 por minuto |
| `GET /api/groups/:id/chess?days=` | §10.2 |

Tope de `answers`: 4 KB. Copias: `chess_games` y `chess_learned` van en las copias y en «Descargar mis datos» (sin nombre ni id del rival), y se borran con la cuenta (`accountData.js`, `OWNER_COLUMN`).

## 9. Premios y logros

### 9.1 Monedas y experiencia

| | Monedas | Experiencia | Condición |
|---|---|---|---|
| Acabar | 10, y 1 más por jugada propia de hoy, hasta 25 | 20, y lo mismo | 2 minutos y 4 jugadas propias |
| Acabar una de 1 a 2 minutos | 4 | 8 | la de la base, sin suma por jugada |
| Ganar | +40 | | que el rival haya hecho 4 jugadas · 5 al día |
| Tablas | lo de acabar | | |
| Lección, la primera vez | 15 | 15 | una vez por lección |
| Reto, la primera vez | 3 | 5 | una vez por reto |

La suma por jugada es porque una partida de ajedrez dura 15 o 20 minutos y una de cartas, 5: con solo 10 monedas saldría peor que cualquier otro juego. Así, perder una de 40 jugadas da 35, y ganarla 75: de 2 a 4 por minuto, como las cartas (3 a 5) y por debajo del Trivial. Calculado, no medido. Todo dentro del tope común de 1500 al día. Lecciones y retos: 360 monedas en total, una vez en la vida.
En `premios.js`: `chess: { perAct: 1, maxActs: 25, lesson: { coins: 15, xp: 15 }, puzzle: { coins: 3, xp: 5 } }`.

### 9.2 Sin trucos entre dos

| Truco | Qué pasa |
|---|---|
| Mate en 2, 3 o 4 jugadas, pactado | el rival no llega a 4 jugadas, o no pasa del minuto: ganar no paga |
| Repetirlo todo el día | con la misma persona, 5 finales y 3 victorias pagadas al día; con todo el mundo, 5 victorias |
| Alargarla moviendo por mover | la suma se para en 25 y cuenta en esos 5 finales |
| Seguir una guardada a un paso del mate | cuentan solo las jugadas de hoy: hacen falta 4 de cada lado |
| Dos cuentas propias | lo mismo. No se mira la conexión: un colegio comparte una |
| Rendiciones pactadas para «¡Victoria!» | la victoria de ajedrez cuenta para el logro en los mismos casos que el mate, la fila de abajo |
| Logros con mates pactados | el mate cuenta solo si la victoria se ha pagado, o si no se paga por ser la sexta del día (`why: 'wins'`) |

Un mate rápido de verdad se celebra igual en pantalla: solo no paga.

### 9.3 Logros (categoría propia, `ajedrez`; ocultos si el ajedrez está apagado)

| id | Nombre | Qué mide | Niveles |
|---|---|---|---|
| `ajedrez-primera` | Peón e4 | terminar una partida | 1 |
| `ajedrez-partidas` | Cabeza fría | partidas terminadas | 10 · 50 · 200 |
| `ajedrez-mate` | ¡Jaque mate! | mates dados | 1 · 15 · 60 |
| `ajedrez-enroque` | Rey a salvo | enroques | 1 · 20 · 100 |
| `ajedrez-coronar` | Del otro lado | peones coronados | 1 · 10 · 50 |
| `ajedrez-caballo` | Mejor un caballo | coronar algo que no sea dama | 1 |
| `ajedrez-paso` | Visto y no visto | comer al paso | 1 · 10 · 30 |
| `ajedrez-lecciones` | Ya sé jugar | lecciones | 4 · 8 · 12 |
| `ajedrez-retos` | Buen ojo | retos | 10 · 30 · 60 |
| `ajedrez-repasar` | Mirar atrás | partidas repasadas hasta el final | 1 · 10 · 30 |

Contadores: `cl:chess:ended` (todas las acabadas, también las cortitas: el «terminadas» de «Mis partidas»; no da nada) y `cl:chess:{games,mates,castle,promos,minor,ep,reviewed}`; los cinco del medio, solo en partidas de verdad y con `counts`. Lecciones y retos se cuentan con SQL de `chess_learned`. Las partidas y victorias de ajedrez suman también en `clasicos-partidas` y `clasicos-ganar`, que son de todos los Clásicos (así que también acercan a los reversos de cartas que salen de esos dos logros); por eso **`clasicos-ganar` cambia su nombre «¡Sin cartas!» por «¡Victoria!»**.
Premios por nivel, los de la base (CL §9.3). Marco «Escaques» con `ajedrez-partidas`; título «Buen ojo» con `ajedrez-retos`. Diploma imprimible al tener las 12 lecciones: es una página, sin guardar nada.
Ninguno por entrar cada día, por ganar seguido ni a alguien concreto.

### 9.4 Que nadie se vea el último
No hay puntuación tipo Elo, clasificación, porcentaje de victorias ni «has perdido n» en ningún sitio: ni en el perfil, ni para amigos, ni para el profe. En Perfil: partidas terminadas, lecciones y retos. En Partidas, cada una dice su resultado, y solo lo ve su dueño. La cuenta de la mesa («Nora 2 · Leo 1») vive en la mesa y se borra al salir. Los trofeos de liga no se tocan.

## 10. El interruptor y lo que ve el profe

### 10.1 Interruptores (panel)
Hoy hay uno, `classics`. Se añaden dos, encendidos de salida: `cards` «La Última Carta» y `chess` «Ajedrez». Un juego vale si están encendidos **el suyo y el de todos**.
Al apagar `chess`: fuera de la cola y de las salas en espera (`mode_off`); **lo empezado termina**, sin revancha; el menú no enseña su tarjeta; las lecciones y los retos también se apagan; las partidas guardadas y lo ganado siguen en la cuenta.
Quien espera en una sala lee «El ajedrez está descansando», nunca que se han apagado los clásicos si las cartas siguen. La Ayuda y el portal no hablan de él, y al revés con `cards`.
Quien no tiene permiso para jugar en línea sí puede hacer lecciones y retos: no hay nadie al otro lado.
Texto del panel: «Ajedrez — encendido: partidas de dos con código, lecciones y retos. Apagado: no se pueden crear partidas; las empezadas terminan.»

### 10.2 Seguimiento
**Única excepción, el torneo de clase** (`docs/TORNEO-AJEDREZ.md` §9.2): el docente que lo monta ve las mesas, los resultados y los puntos de **ese** torneo, durante y después, en Mis clases › Torneos. Se dice al alumnado en el aviso de Mis clases. Seguimiento sigue igual.
Un apartado «Ajedrez», solo si hay datos. Por alumno, **por orden alfabético**: lecciones (de 12), retos de mate (de 30), de cómetela (de 30) y partidas terminadas en esos días. Encima, para la clase: qué lección tiene menos gente hecha, para la pizarra. Con número además de barra.
**No** se enseñan victorias, derrotas, con quién juega ni las partidas. Se dice al pie: «Aquí no salen los resultados: el ajedrez se aprende perdiendo». Permisos y fechas, los del seguimiento que ya hay; nada de antes de entrar en la clase.

## 11. Seguridad y privacidad

| Intento | Qué ocurre |
|---|---|
| Jugada ilegal, inventada, con campos raros o `__proto__` | `illegal` o `validation`; la mesa no cambia. Probado |
| Mover fuera de turno, o la pieza de otro | `not_your_turn`, `illegal` |
| Mandar dos seguidas, o repetir | mismo `rid`: el mismo resultado, una vez. Otro: `stale` |
| Decir que al otro se le ha acabado el tiempo | no existe ese mensaje |
| Mirar y mover | `not_now` |
| Inundar | 40 jugadas cada 10 s por persona, contando las sueltas; `config`, 20 cada 10 s; y el tope general de la pasarela |
| Ofrecer tablas sin parar | §7.3; `not_now` sin avisar al otro |
| Aceptar tarde una propuesta que ya es otra | va con su número `n`: `late` |
| `from` enorme o falso | tope de 1000 letras y 200 medias jugadas antes de rehacer; rehacer 200 cuesta unos pocos milisegundos |
| Premios de lecciones sin hacerlas | el servidor rehace las respuestas; una vez cada uno |
| Ver la partida de otra persona | 404 |
| Un programa que juegue por ti | no se puede impedir ni probar; ganar está topado, no hay clasificación y no se acusa a nadie |
| Molestar | sin chat; gestos de la base con su freno, nadie se ríe en los 4 s siguientes a una captura o un jaque (docs/EMOTES.md §8), silenciar, y las rápidas sin mirones |

Privacidad: se guardan las jugadas, con quién y cuándo, 50 por persona; se borran con la cuenta. Nada sale fuera. Un párrafo en su página.

## 12. Textos

Del final y de lo que no se cobra: `ENDS` y `UNPAID` de `opciones.js`. De por qué no vale: `porque.js`. De lecciones y retos: `content/ajedrez/`. No se escriben en otro sitio. En `UNPAID` se usan los de ajedrez cuando `room.game === 'chess'`: los de la base hablan de cartas.

| Dónde | Texto |
|---|---|
| Menú de Clásicos, su tarjeta | «El de siempre. Y si no sabes, te enseña» · Jugar |
| Menú del ajedrez, arriba | El recuadro de deberes de los otros menús, si está en una clase (docs/DEBERES.md §15.1) |
| Menú del ajedrez | Arriba, «Juegos clásicos», para volver · «Atrapa al rey y ganas. ¡Piensa antes de mover!» · **Crear partida** · Buscar rival · Tengo un código · «¿No sabes? ¡Te enseño!»: Aprender · Retos |
| «Invitar a un amigo» | En crear partida, al lado de «¡Crear sala!»; en la espera, en grande bajo las sillas, y en la silla libre (docs/CLASICOS.md §7). El botón y el código se ven sin bajar: con el móvil tumbado o con letra grande, las sillas van en tira, sin los reyes. En el menú del ajedrez, invita a una de ajedrez con lo de salida. En el de Clásicos, que ya tiene dos juegos, antes pregunta «¿A qué jugáis?»: La Última Carta · Ajedrez |
| Primera vez, al crear o buscar | «¿Sabes mover las piezas?» → Sí, a jugar · Enséñame |
| Crear | «Cómo jugáis»: Con ayudas / Como en un torneo · «Cuánto tiempo»: los nombres de `TIMES` · «Con qué juegas»: A suertes / Blancas / Negras · «Se puede mirar» |
| Turno | En las fichas: «Tú» y «Leo», «blancas» o «negras», y el letrero «Te toca» o «Le toca». Un momento, en grande: «¡Te toca!» (al entrar, con «Juegas con blancas»; con jaque, «¡Jaque! Te toca»). La guía: «¡Te toca!» · «Le toca a Leo» · al empezar sin ser mi turno, «Juegas con negras: empiezan las blancas» · si mi jugada tarda, «Enviando tu jugada…». Si toco una pieza mía cuando no me toca: «Ahora le toca a Leo. En cuanto mueva, vas tú» |
| Jaque | «¡Jaque! Protege a tu rey.» En torneo: nada |
| Repetición | «Si se repite otra vez, tablas» |
| Poco tiempo | «Hay tiempo: mira si tu rey está bien y mueve» |
| «Acabar antes» | «Ofrecer tablas»: Es acabar en empate. Leo tiene que decir que sí · «Dejarla para otro día»: Se guarda como está. Leo tiene que decir que sí · «Rendirme»: Gana Leo. Antes te preguntamos otra vez · **Seguir jugando** |
| Propuesta | «Nora ofrece tablas. Es acabar en empate. Si mueves, es que no» → No, sigo · Vale, empate. «Nora propone seguir otro día. La partida se guarda como está» → No, sigo · Vale, otro día. A quien propone: «Se lo hemos dicho a Leo» · «Leo prefiere seguir» |
| Agotadas | «Ya lo has propuesto 3 veces» |
| Guardada | «Guardada. Podéis seguirla otro día desde Partidas» |
| Fin, quien gana | «¡Has ganado!» y el motivo · dos o tres cosas ciertas de su partida · Ver la partida · ¡Otra! |
| Fin, quien pierde | «Ha ganado Leo» y el motivo · dos o tres cosas ciertas de su partida · **Haz tú el mate** (si fue mate) · ¡Otra! |
| Fin sin haber empezado | «No ha llegado a empezar» · «¿Lo intentáis otra vez?» |
| Lección que el servidor no da por buena | «No se ha podido guardar. Prueba a hacerlo otra vez.» Sin red: que se guardará sola |
| Fin, tablas | «Tablas: habéis empatado» y el motivo. La palabra «tablas» no se da por sabida: va siempre con «empate» cerca |
| Partidas vacías | «Aquí saldrán tus partidas, para volver a verlas» |

Se dice «dama», «casilla», «comer», «blancas» y «negras». Nunca «error», «jugada mala», «has perdido» en grande, «bullet», «blitz», «incremento» ni «reina». Sin dar por hecho niño o niña: «tu rival», «alguien», «la otra persona».

## 13. Lecciones y retos

### 13.1 Formato
`lecciones.json`: `{ version: 1, groups: [{ id, title }], lessons: [{ id, group, piece, title, phrase, steps: [paso × 3-4] }] }`.
`retos.json`: `{ version: 1, batch: 10, mate: [reto × 30], cometela: [reto × 30] }`; un reto es un paso sin `kind` (lo pone su lista: `mate`, o `take` para `cometela`): `{ id, title, fen, done, before? }`. La frase de arriba la escribe la pantalla: «Juegan blancas. Mate en una.» · «Come algo sin que te coman.»

**Paso**: `{ id, kind, fen, title, text, done, … }`

| `kind` | Se resuelve | Campos |
|---|---|---|
| `stars` | cogiendo todas las estrellas | `stars`, `max` (jugadas), `only?: 'R'` |
| `move` | con una de esas jugadas | `valen: ['e1g1']` |
| `check` · `mate` | dando jaque · mate, con la que sea | |
| `take` | comiendo algo sin que te puedan comer ahí | |
| `safe` | con una tras la que no te puedan comer nada | |
| `quiz` | eligiendo | `options`, `right`, `marks?` |

`before: 'd7d5'`: lo que juega antes el rival, a la vista. `oops: { g2g6: texto }` y `else`: qué decir en una jugada concreta o en otra cualquiera. En las lecciones pueden faltar los reyes (`parseFen(fen, { kings: false })`); en una partida, nunca.

### 13.2 Cómo se llevan (`aprender.js`)
**No se interrumpen**: a mitad de una lección o de un reto, las invitaciones y los avisos de deberes esperan, como en una partida (`quiet` de `Exercise`, `studying` de `online/global.js`). Salen al terminar la lección, entre un reto y otro o al dejarlo, si aún valen. La banda «Tu partida sigue en marcha» sí se ve.
`openStep(paso)` → `tryStep(paso, estado, jugada)` → `{ status, state, why, end }`:
`done` resuelto · `go` va bien, sigue · `no` no se puede jugar: la pieza vuelve · `again` se puede, pero no es: se ve en el tablero, se dice por qué (`why.text`, señalando `why.squares`) y se vuelve a empezar.
`hintsOf` da `{ from, to }`: la primera pista enciende la pieza; la segunda, la casilla. Gratis; a los dos fallos, la primera sale sola. Con estrellas cuenta las jugadas que quedan: si ya no se llega, no señala nada, el paso vuelve al principio y se dice «Mejor empezamos otra vez». En una pregunta solo se manda la respuesta que acierta. En «mate en una» falla con su razón: no es jaque, se escapa por aquí, se la comen, se tapa.
Todo abierto desde el principio, sin tiempo, sin vidas y sin contar fallos.

### 13.3 Lo que hay
12 lecciones: torre, alfil, dama, rey, caballo, peón · comer, jaque, mate · enroque, al paso, coronar. 46 pasos.
30 «mate en una» y 30 «cómetela sin peligro», de menos a más. Escritos para el juego; el m18 es el final de una partida muy conocida (París, 1858), que es de todos.
**Comprobado con el motor, y es la prueba `ajedrez-contenido`**: cada mate se da con una sola jugada, salvo m08 y m09, en los que el peón corona dando mate con dama o con torre, y valen las dos. `mate` acepta **cualquiera** que dé mate, así que nunca se dice «no» a uno bueno. Cada «cómetela» tiene una sola captura segura, y hay más de una pieza a tiro. Cada paso de estrellas sale en `max` jugadas y no en menos. Ninguna posición empieza con un jaque imposible.
Para añadir uno: se escribe en el `.json` y se pasa la prueba.

## 14. Pantallas

Capturas de referencia en `A/capturas/`. Direcciones, todas con `game: 'classics'`:

| Dirección | Vista | Captura |
|---|---|---|
| `/clasicos` | la de siempre, con dos juegos en grande | `11-menu-clasicos` |
| `/ajedrez` | menú del ajedrez | `11-menu-ajedrez` |
| `/clasicos/ajedrez/crear` · `/clasicos/ajedrez/rapida` | las de hoy, que eligen por el nombre del juego | `02-crear` |
| `/clasicos/mesa/:code` | la de hoy; espera, mesa y final por `room.game` | `02-crear-sala`, `03`, `04`, `05`, `06`, `07` |
| `/ajedrez/aprender` · `/ajedrez/leccion/:id` | camino y lección | `08-…` |
| `/ajedrez/retos/:kind` | `mate` o `cometela` | `09-…` |
| `/ajedrez/repasar/:id` | repasar | `10-…` |
| `/ajedrez/diploma` | para imprimir | — |
| `/clasicos/mias` | «Partidas», con las de ajedrez en su apartado, y «Seguir» | — |

En `public/js/views/` solo hay un archivo de una línea por dirección (`ajedrez.js`, `ajedrez-leccion.js`…), que abre el suyo de `views/ajedrez/`: el servidor avisa a una pestaña anterior con los que cuelgan directamente de `views/`, y ningún otro módulo puede importarlos.
Las propias cuelgan de `/ajedrez` porque la prueba de contrato de la base compara, una por una, las que empiezan por `/clasicos`.

En un portátil con la barra del navegador puesta (desde 64rem de ancho y hasta 47rem de alto) aprender, el diploma, crear y la espera se recogen para verse enteros: el bloque está en `ajedrez.css`, en «lo que cabe en cada pantalla». Al repasar, cada nombre tiene media columna y pasa a dos renglones si hace falta.

### 14.1 El tablero (`public/js/views/ajedrez/tablero.js`), de todos
```js
mountBoard(host, {
  flip: false, theme: 'madera', coords: 'fuera'|'dentro', help: true, confirm: false, readOnly: false, sfx,
  legal(square) → [jugadas],                  // a qué casillas: legalFrom, o la del paso
  onMove(move) → void | Promise,              // ya elegida la pieza al coronar y confirmada
  onRefuse(from, to) → void,                  // no vale: quien lo monta dice por qué
  onIdle(square) → void,                      // se toca una pieza y no le toca a nadie de aquí
}) → { el, set({ pos, last, marks, stars, attackers, turn }, { animate }), back(), focus(square), destroy() }
```
No sabe de mesas, relojes ni lecciones. Lo usan la mesa, repasar, lecciones, retos, la cola y «Haz tú el mate». Arte: `piezaEl`, `fondoEl`, `casillaEn`, `TEMAS`.

### 14.2 Mover
- Tocar y tocar, arrastrar o teclado. Tocar otra pieza propia la cambia; tocar la misma, la suelta. No existe «pieza tocada, pieza movida».
- **Confirmar jugada** (ajuste del aparato, en `localStorage`): encendido de salida si el puntero es un dedo y el ancho es menor de 600 px. La pieza se pone y salen «Cambiar» y «¡Mover!». El reloj sigue.
- **Enrocar**: el rey dos casillas, o el rey y luego la torre.
- **Coronar**: siempre se elige, en grande, con la dama primera. Tocar fuera lo deshace.
- Con ayudas: a dónde puede ir, qué puede comer, quién da jaque, qué piezas pueden ayudar y por qué no vale. En torneo: última jugada, y nada más.
- Se dibuja sin librerías; una jugada, 250 ms.

### 14.3 La mesa
Rival arriba y yo abajo, cada cual con cara, color («blancas» o «negras»), reloj, comidas y «+3». Yo me llamo «Tú»; quien mira ve los dos nombres. Lista de jugadas con el dibujo de la pieza y la casilla (♞ f3); en Ajustes, «Con letras». `history()` se calcula una vez por jugada, no en cada pintado. Botones: gestos, ajustes, «Acabar antes». Desde 360×640 cabe todo sin desplazarse; la lista, en móvil, es una línea.

**A quién le toca** (`pointed()` en `mesa.js`), siempre con letras, tamaño y sitio, no solo con el color:
- La ficha de quien juega lleva el letrero «Te toca» o «Le toca» y la cara más grande; si soy yo, se enciende entera. La otra, más apagada. Al cambiar el turno no se mueve ninguna ficha, y menos el tablero. La cara y el letrero cambian de golpe, sin animarse: a la vez se está deslizando la pieza, y en un ordenador viejo se notaba. En móvil, a quien espera su letrero le deja el sitio para el nombre y el color.
- Mi jugada ya se ve puesta, así que en cuanto la mando le toca a la otra persona. Si tarda más de 1,5 s no se señala a nadie, y en mi reloj pone «Enviando…». Si no vale, me vuelve a tocar. En pausa y al final, a nadie.
- Al empezar mi turno sale «¡Te toca!» (`.aj-letrero`) en el borde de mi lado del tablero, 1,4 s. No tapa mi reloj ni más de un 15 % de una casilla: en ordenador va sobre el marco, tan alto como él, y en móvil debajo, y encoge si no cabe. No recibe toques, se quita en cuanto toco algo y sale un poco después de la jugada, para que antes se vea qué ha movido la otra persona. Si me han contestado en menos de 3 s dura la mitad; en partidas de 5 minutos, o si me queda menos de uno, dura 0,85 s y, si me contestan enseguida, no sale. Con jaque sale siempre, junto: «¡Jaque! Te toca» (sin ayudas, solo «¡Te toca!»). Con la pestaña tapada sale al volver, y con un panel abierto, al cerrarlo.
- El lector de pantalla no lee el cartel: ya lo dice el aviso de cada jugada.

### 14.4 El final y repasar
El tablero final se ve siempre. «Haz tú el mate»: la posición de antes, como un reto que acepta cualquier mate y no paga. Las cosas ciertas salen de las jugadas («Has comido 6 piezas», «Has enrocado en la jugada 12», «Has coronado un peón», «Has hecho 16 jugadas»), nunca de una nota ni de una opinión sobre una jugada.
Repasar: atrás, adelante, verla sola, girar, flechas; la barra marca comidas y jaques; cada jugada con palabras (`words`). «Copiar jugadas». Sin motor que juzgue.

## 15. Accesibilidad

- **Teclado**: el tablero es **una** parada del tabulador (`role="grid"`, casillas con foco móvil). Flechas, según se ve; Intro o espacio, coger y soltar; Escape, soltar; Inicio y Fin, a los lados. Coronar y confirmar, con el foco dentro y vuelta a la casilla. Partida entera sin ratón: prueba exigida.
- **Lector de pantalla**: cada casilla dice «b5, peón negro» y, con una pieza cogida, «la puedes comer» o «puedes ir» (en torneo, no). Una región `polite` dice la jugada ajena con palabras y, si toca, «Te toca» o «Jaque»: **un** aviso por jugada. Los relojes no se leen solos; hay un botón «¿Cuánto tiempo queda?» (tecla T).
- **Sin depender del color**: punto = puedes ir · aro = puedes comer · casilla con marco = última jugada · «!» = jaque · puntos = quién ataca · estrella = estrella. Las piezas blancas y negras se distinguen en gris.
- **Menos movimiento**: la pieza aparece en su sitio; nada tiembla ni late.
- **Letra grande** (200 %): el tablero no encoge por debajo de 320 px de ancho; lo demás baja y se desplaza. Dianas de 44 px, salvo casillas en 360 px, que miden lo que quepa (unos 44 con las letras `dentro`).
- **Alto contraste**: tablero Papel de salida.
- **Voz** (`core/tts.js`): enunciados de lecciones y retos, **también las respuestas de las preguntas** y lo que dice la guía en la mesa, con el botón de siempre: en 1.º aún se lee despacio. Las casillas, con `words(…, { spell: true })`: «efe tres».

## 16. Versiones y pestañas antiguas

- `VIEWS_VERSION`: la base deja `'12'`; con el ajedrez, `'13'`. La foto `tests/fixtures/vistas-version.json` se rehace **una** vez, en el cierre.
- `TABLES_CLIENT = 2` y el adaptador, `client: 2`. Una pestaña con 1 sigue con las cartas; en ajedrez recibe `client_outdated` («Hay una versión nueva del juego. Recarga la página») y no le llegan invitaciones de ajedrez.
- Sin migración destructiva: volver a la versión anterior deja las tablas quietas. Una mesa de ajedrez guardada en un reinicio hacia atrás se pierde (`lost`) sin impedir arrancar: **prueba exigida**.
- Un marco o título nuevos puestos y la versión anterior: se ve el de salida (como CL §9.4).
- Al arrancar la app no carga nada del ajedrez. Reglas, arte y contenido, al entrar en su pantalla. El marco «Escaques» está en `art/marcos-ilustrados.js`, que se pide al pintar el primero, y el nombre del juego de una invitación, al llegar una.
- Medido al cerrar, con cuenta y sin comprimir de más: arrancar, 141 archivos y 790 KB, los mismos que antes del ajedrez; entrar en su menú, 24 archivos y 154 KB, y de ahí a la mesa, 95 KB más; una lección, 155 KB; un reto, 159 KB.

- **Con los demás juegos** (`online`, crucigramas, El Gran Viaje, torneo): el ajedrez es una mesa más de `tableRooms`, así que el sitio único, los códigos, las invitaciones y «vuelve a tu partida» son los de todos. La banda es `online/vuelta.js`; no sale en `#/ajedrez` ni mientras se busca rival. Pruebas: `tests/integration/union-*.test.js`, con «ajedrez» como un sitio más.

## 17. Reparto

### 17.1 Paso 0: una persona, antes que nadie
1. Traer la base terminada a la copia de trabajo (lo hace quien coordina) y copiar `A/plan/listo/` encima. Aplicar `base.diff`; lo que no entre, a mano (§2.1). Las posiciones sin rey de las lecciones ya están en `reglas.js`. Pasan las pruebas de ajedrez y las de Clásicos.
2. `core/routes.js` y `core/games.js`: las direcciones de §14, con vistas vacías que dicen «Muy pronto». No hace falta esconder nada: hasta el cierre no se publica.
3. `premios.js`: `PRIZES.chess` (§9.1). Nada más.
4. `public/dev/ajedrez-ejemplos.js`: `tb_room` de verdad, sacados del servidor, uno por situación: espera sola · espera con dos · seguir una guardada · primera jugada · mi turno · turno ajeno · jaque · coronar · al paso · propuesta mía · propuesta ajena · sin propuestas que quedan · poco tiempo · «¿Sigues ahí?» · `late` por los dos lados · a solas · pausa por reinicio · mirando · y un final por cada motivo de §4.4, ganando y perdiendo.
5. `tests/clasicos-forma.js`: la forma de `state` y sucesos de `chess`, junto a la de cartas. `tests/unit/ajedrez-contrato.test.js`: ejemplos contra lo que manda el servidor.
6. `public/js/views/ajedrez/tablero.js`, vacío, con la firma de §14.1 y un tablero que pinta `pos` sin dejar mover: D puede empezar.

### 17.2 Las cuatro partes

| Parte | Archivos suyos (nuevos, salvo donde se dice) | Se prueba sola |
|---|---|---|
| **A · Mesas** (servidor) | `tables-lib/games/chess.js`; los de §2.1 de `tables-lib/`; `opciones.js`; `tests/unit/ajedrez-adaptador.test.js`, `tests/integration/ajedrez-mesas*.test.js`; `tests/ajedrez-carga.mjs` | robots por WebSocket |
| **B · Datos, premios y profe** | `570_chess.js`, `services/chess.js`, `routes/chess.js`, `aprender.js`, `content/ajedrez/`; `services/classics.js`, `routes/groups.js`, `data/achievements.js`, `shared/catalog.js` y su dibujo en `art/avatars.js`, `accountData.js`, `dbCopy.js`; vistas `panel-profe.js`, `logros.js`, `mis-clases/profe-ajedrez.js` y su enganche; `tests/**/ajedrez-datos*`, `ajedrez-premios*`, `ajedrez-contenido*` | `settle` con partidas inventadas |
| **C · Tablero, mesa y final** (cliente) | `views/ajedrez/{tablero,mesa,final,repasar,voz,sonido,teclado,piezas}.js`; `css/views/ajedrez-{tablero,mesa}.css`; `art/clasicos/ajedrez.{js,css}`; `public/dev/ajedrez-mesa.html` | los ejemplos, y una cinta de 80 jugadas |
| **D · Portal, sala y aprender** (cliente) | `views/ajedrez/{menu,crear,espera,cola,aprender,leccion,retos,diploma,partidas}.js` y lo común, `{portal,escuela,amigos}.js`; `css/views/ajedrez.css`; `ayuda/ajedrez.js`; los de §17.3 | los ejemplos y un `/api/classics/chess` de mentira |

**Lo que se dan unos a otros**: C → D `mountBoard` · D → C `clasicos-sala.js` monta `mountChess(el, api)` y `ChessFinal(env, opts)`, con la forma de `mountTable` y `FinalScreen` · A → B `person.record`, `person.counts` · B → C y D, REST §8.3 · B → todos `aprender.js`.

### 17.3 Archivos de la base en el cliente: una mano por archivo (todos de D)
`clasicos.js` (la tarjeta «Muy pronto» pasa a ser el ajedrez) · `clasicos-crear.js`, `clasicos-cola.js` (mandan a las de ajedrez por el nombre) · `clasicos-sala.js` (pantallas y título por `room.game`; «Salir» de §6.3) · `clasicos-mias.js` (apartado) · `online/clasicos-global.js` («La Última Carta · caduca» y «Te guardamos el sitio y las cartas» están escritos a mano: el nombre sale de `CLASSIC_GAMES`, y en ajedrez, «Te guardamos el sitio») · `unirse.js` (nombre e icono) · `views/juegos.js`, `privacidad.js`, `ayuda.js`, `perfil/clasicos.js`.
`core/{games,routes}.js`, `shared/version.js` y la foto de vistas: paso 0 y cierre. Un cambio en un archivo ajeno se pide a su dueño; no se hace.

### 17.4 Orden y cierre
Paso 0 → A, B, C y D a la vez → cierre: 1) A + B: mil partidas de robots, con premios. 2) + C y D contra el servidor de verdad. 3) Dos navegadores, y un tercero mirando: partida con mate, tablas, rendirse, tiempo, irse, volver, reinicio, seguir otro día. 4) `VIEWS_VERSION` 13 y la foto. 5) Base publicada: ida y vuelta de versión. 6) Todas las pruebas del proyecto. 7) SPEC, API, CLIENT, CONTROL. 8) **Capturas al dueño y su permiso** antes de publicar.

## 18. Pruebas exigidas

Están en `tests/unit/ajedrez-*`, `tests/integration/ajedrez-*` y, para lanzar a mano, `tests/ajedrez-carga.mjs`. La del cierre, con cada persona en su navegador y alguien mirando, es `tests/integration/ajedrez-tres-navegador.test.js`; lo que encontró el repaso final, `ajedrez-repaso-navegador` (las dos comparten `tests/ajedrez-tres-kit.js`). Los ejemplos de `public/dev/ajedrez-ejemplos.js` se rehacen con `node tests/ajedrez-ejemplos-kit.js --escribir`.

**Ya hechas**: motor (48), contenido (6), adaptador (17), mesas (6). Además, una vez y sin dejarlo como prueba del proyecto: 89.843 posiciones de 800 partidas al azar comparadas con otro motor muy conocido (jugadas, escritura, repeticiones, material y finales), sin una diferencia; y 250 mesas a lo loco, con 393 reinicios, sin fallos.
**A**: las hechas, y además: 1000 partidas al azar con caídas, propuestas y reinicios sin que la mesa y el motor discrepen · red de 300 y 1500 ms con el reloj al límite · la primera jugada que no llega · `late` y sus cuatro salidas · propuestas cruzadas y «sí» tardío · 120 mesas de ajedrez a la vez: memoria y retraso · mezcladas con cartas en la misma cola y el mismo código · arrancar la versión anterior con una mesa de ajedrez guardada.
**B**: pagar una vez, también con un corte entre medias · cada fila de §9.2 · cada logro se puede conseguir y no cuenta si no debe · seguir una guardada borra la vieja a las dos personas · tope de 50 · borrar una cuenta: la suya se va, la del rival se queda sin nombre · `learned` con respuestas falsas, vacías y enormes · el profe no ve victorias ni partidas (se busca en el **texto** que sale) · un alumno no ve el de la clase.
**C y D**: los ejemplos en 360×640, 390×844, 820×1180, 1024×768 y 1366×768, sin desbordes · partida entera solo con teclado y con el dedo · un aviso por jugada para el lector · menos movimiento, letra al 200 %, alto contraste · con el procesador frenado ×4, coger y soltar por debajo de 50 ms · jugada rechazada: la pieza vuelve · recargar en cada pantalla · las 12 lecciones y los 60 retos resueltos por un robot desde la pantalla · «Haz tú el mate» · ningún `style` en línea (CSP).
**Se da por hecho cuando** dos personas, cada una en su aparato, entran con un código, juegan hasta el mate, a una se le va internet y vuelve, dan a «¡Otra!» con los colores cambiados, dejan otra para mañana, la siguen, y nadie ha tenido que preguntar qué hacer; y cuando alguien que no sabe acaba la primera lección sin un adulto.

## 19. Después, y lo que no se sabe

**Segunda versión, por este orden**: Solo peones · emparejar a la clase con un botón · torneo sin eliminados · dos en la misma tableta · mate en dos · ventaja (sin la dama) · frases «¡Buena jugada!» y «Estoy pensando…».
**Decidido aquí y fácil de cambiar**: tablas solas a la tercera repetición y a las 50 (`REPEAT`, `QUIET_MOVES`) · topes de propuestas (`ASKS`) · monedas (`PRIZES.chess`) · 50 partidas guardadas (`LIMITS.kept`).
**No se sabe**: si con 6 años se siguen las lecciones sin ayuda · si hay gente bastante para «Buscar rival» · si las monedas por minuto son las justas (calculadas) · cómo suena «efe tres» con cada voz · Safari, Firefox y tabletas del colegio.
**Contrastado con las Leyes de la FIDE de 2023**: rendirse (5.1.2, que son tablas si el rival no puede dar mate) y que la tercera repetición y las 50 jugadas se piden. **Sin ver el texto oficial entero**: el artículo del tiempo agotado (6.9); se aplica la misma regla.
**No se detecta** una posición cerrada en la que nadie puede avanzar: acaba por repetición o por las 50 jugadas; con reloj, puede perderse por tiempo.

## 20. Lo que decide el dueño

1. **¿Quién elige si hay ayudas?** Recomendado: **quien crea la sala, igual para las dos personas**, y se ve antes de empezar. Buscar rival, siempre con ayudas.
2. **¿Confirmar cada jugada?** Recomendado: **sí en el móvil, no en tableta ni ordenador**. Es un toque más, a cambio de no mover sin querer. Cada cual lo cambia en Ajustes.
3. **¿Qué tiempos se ofrecen?** Recomendado: **sin reloj, 5, 10 y 15 minutos; 10 de salida**, porque una partida cabe en media sesión de clase.
4. **Si alguien se va o se le corta internet, ¿gana quien se queda?** Recomendado: **sí**, tras 45 segundos y si quien se queda quiere; también puede esperar o dejarla para otro día. Si no, bastaría irse para no perder.
5. **¿Sale ya «Solo peones»**, la versión para empezar con 6 años? Recomendado: **en la segunda**. Las 12 lecciones ya enseñan los peones, y así la primera sale antes.

## 21. El torneo de ajedrez (resumen; manda `docs/TORNEO-AJEDREZ.md`)

- **§8, datos**: tres tablas nuevas (`chess_tournaments`, `chess_tournament_players`, `chess_tournament_games`, migración 640). Cada partida del torneo es además una partida normal en `chess_games` y `classic_games`, con tiempos `3+0` y `7+0` (`TIMES`, con `tour: true`: «Crear partida» los salta) y motivos `host` («El resultado lo ha puesto tu profe») y `hostDraw` (`ENDS`). Una partida guardada del torneo no sale en «Partidas» con «Seguir». Si el docente cambia un resultado, `ctx.services.chess.correct({ gameId, white, black, won })` corrige «ganada» o «perdida» de las dos personas; las monedas no se tocan.
- **§9.3, logros**: dos más, hasta 12: `ajedrez-torneo` «De torneo en torneo» (terminar 1 · 3 · 10) y `ajedrez-copa` «Copa de Ajedrez» (ganar 1).
- **§10.2**: la excepción de arriba.
- **§19**: ya no es «después»: el torneo está construido. Lo que sigue sin saberse está en `TORNEO-AJEDREZ.md` §17.
