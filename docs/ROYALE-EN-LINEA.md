# Operation Royale en línea · contrato

Las pantallas en línea del juego de origen (sala, retos, Clásico, Touchdown, Elección, 2 contra 2, liga, clanes, guerras, desafíos) sobre el servidor de MultiGalaxia, solo entre compañeros de la misma clase de «Mis clases». Lo demás del juego está en `docs/ROYALE.md`.

El juego de origen habla con una base de datos de Firebase: un árbol de claves, unas reglas que dicen quién escribe qué, y avisos cuando algo cambia. Aquí **no hay Firebase**. El servidor de la web tiene su propio árbol por clase, lee **las mismas reglas** y habla con el juego por WebSocket. El código del juego casi no cambia, y lo que decide premios lo decide el servidor.

## 1. Abrir y cerrar

- `ABIERTO` en `shared/royale/linea.js`, hoy `true`. Con `false`, las pantallas dicen «¡Muy pronto!», nadie conecta y el servidor no carga nada: es la forma de cerrarlo todo de golpe.
- `ROYALE_LINEA=0` (o `1`) en el entorno manda sobre eso, sin tocar el código.
- `GET /api/royale/save` lleva `linea: true|false`. La página se lo da al juego como `puente.linea = { url }` o `null`.

## 2. La conexión y las aulas

`/ws?canal=royale` es **otra conexión**, distinta de la de la página: `gateway.channel(name, { rate, perUser })`. Tiene sus propios mensajes y su propio límite, 150 mensajes cada 5 s (la página: 60). Solo entran cuentas, no invitados. Quien juega no cuenta como conectado en la web por esta conexión. Se corta al cerrar la sesión.

Cada clase es un **aula** (`server/realtime/royale-lib/aulas.js`): su árbol, su gente y su árbitro. Unas no ven a otras.

| `aula.` | |
|---|---|
| `groupId`, `codigo` | el número de la clase, y el código de seis letras que pide el juego. Sale del número (`codigoDeClase`) y no abre nada: sabérselo no sirve |
| `almacen` | su árbol (§3) |
| `gente` | `Map(uid → conexión)`. Una por persona: la segunda echa a la primera (4001) |
| `apodos()` | `Map(uid → apodo)` de toda la clase, con su profe |
| `arbitro`, `guarda` | §8 y §5 |

**No gasta si nadie juega.** El aula se abre con el primero en entrar y se guarda y se suelta a los 2 minutos de irse el último. Las reglas se sueltan con la última aula. El motor se carga con la primera batalla y se suelta a los 2 minutos sin ninguna. Sin aulas no queda ni un reloj en marcha.

## 3. El árbol

`shared/royale/arbol.js` (sin estado, lo usan servidor y juego) y `server/realtime/royale-lib/almacen.js`. Un nodo **nunca se cambia por dentro**: escribir copia el camino. Por eso tener «antes» y «después» no cuesta.

```
almacen.datos                                 el árbol entero (se lee con en(datos, camino)); null si está vacío
almacen.escribe(auth, [[ruta, valor]…])       todo o nada → {} | { error, por }. null borra. { '.sv': 'timestamp' } es la hora
almacen.escribe(SERVIDOR, …)                  manda el servidor: sin reglas ni ganchos de «antes»
almacen.compara(auth, ruta, creía, valor)     solo si no ha cambiado (transacciones)
almacen.lee(auth, ruta) · escucha(auth, ruta, fn, alCortar)
almacen.ganchos.push({ antes?, despues? })
```

Los ganchos reciben `(auth, sets, antes, ahora)`, con `sets = [[camino, valor]…]`. `antes` devuelve un texto para **no dejar** escribir (va al servidor, al niño no se le dice). `despues` corre siempre, ya hecho, y puede volver a escribir.

## 4. La red y el SDK del navegador

`royale/casa/juego/firebase.js` sustituye a `src/vendor/firebase.js`: los mismos nombres que usa el juego, sobre nuestra conexión. Lo que uno escribe se ve al momento en su pantalla; el servidor lo confirma o lo niega. Si se corta la red, vuelve solo, cada vez más despacio aunque la batalla siga pidiendo cosas, y **repite lo que no se confirmó**. Los mensajes están explicados arriba de `royale-lib/red.js`.

- Los «sigo aquí» de una batalla (30 por segundo) se juntan y salen cada 120 ms.
- Un mensaje no pasa de 16 KB. Lo que no cabe va a trozos, hasta 96 KB. Más, se rechaza.
- Además de los mensajes se cuentan las **órdenes**: 1.500 cada 5 s. Quien se pasa, fuera (1008); el juego vuelve a entrar solo.
- Poner varios sitios de una vez cuenta como una orden por sitio, y no pueden ser más de 100.
- **Una conexión muda** (un router que deja de pasar datos sin cerrar) se nota sola: si algo lleva unos 5 s sin respuesta en plena batalla, o unos 20 s sin jugar, se cierra y se abre otra (`CALLADO` en `firebase.js`).
- **El juego abierto en dos sitios**: manda el último. «Jugar aquí» vuelve a la batalla que estuviera en marcha.
- No se reintenta si el servidor dice que no (`ry_no`) o si se ha abierto en otro sitio.

## 5. Guardar

Migración **697**: `royale_nodos` (una fila por cada cosa de cada colección de una clase) y `royale_vivo`. La **698** es `royale_encargos` (§10). La 699 no ha hecho falta. La versión 23 no mira estas tablas.

- Cada 2 s se escribe solo lo que ha cambiado.
- **Lo del momento no se guarda** (`MOMENTO` en `guarda.js`): salas, colas, retos, parejas y presencia. Una colección nueva que no valga para nada sin gente dentro, ahí.
- **Apagado limpio** (una actualización): se guarda también lo del momento, lo que cada uno dejó dicho para cuando se fuera y una copia de cada batalla, en `royale_vivo`. Al arrancar se lee y se borra (`recover()`, antes de escuchar; en `server/index.js`, junto a lo de `restart.js`). Quien no vuelve en 30 s, se da por ido. Lo apagado hace más de 15 minutos no se recupera.
- **Si el servidor muere de golpe**, se pierden las batallas abiertas y hasta 2 s de lo demás. Cada pantalla mira al volver si su sala sigue ahí; si no, dice «La partida se ha perdido por un fallo nuestro. No cuenta.» y vuelve a la sala, también si había recargado. Nadie gana ni pierde, y una batalla de guerra no gasta la del día si la clase vuelve a entrar antes de 9 minutos.
- La copia de seguridad lleva `royale_nodos` y `royale_encargos`. `royale_vivo` **no**: tiene nombres de niños y batallas a medias, y una copia no debe revivirlas (`server/lib/dbCopy.js`).
- Una copia hecha con esta versión no se puede restaurar en la 23: la rechaza y lo dice. Antes de subir de versión, guarda una copia.

## 6. Quién es cada uno

El `uid` es `u<número de la cuenta>` y sale de la **cookie** con la que se abre la conexión. Lo que diga el juego da igual. `identidad.quien(userId, clasePedida)` devuelve la clase, o un motivo:

| motivo | |
|---|---|
| `cerrado` | §1 |
| `apagado` | el profe ha apagado el juego |
| `permiso` | `onlinePermission` es `off`. Con `private-only` sí se juega: son sus compañeros, como en el torneo de ajedrez |
| `sin-clase` | no está en ninguna |
| `elige` | está en varias: `clases: [{ id, nombre }]`. Se pone `conexion.clase = id` y se vuelve a conectar |

El apodo sale del nombre de la web: letras, números y espacios, 12 como mucho. Dos iguales llevan número. Si le cambian el permiso, le sacan de la clase o apagan el juego, se le corta. Con el juego **apagado**, quien está en una batalla la acaba.

## 7. Qué no escribe nadie más que el servidor

1. **Las reglas del juego**: `server/royale/reglas.json`, copia exacta de las de origen (huella en `royale/huellas.json`; la trae `npm run royale:traer`). No se editan a mano. Una parte las ajusta al cargarlas con `reglas(json)` (§10).
2. **La aduana** (`aduana.js`): cerradas del todo `accounts`, `nicks`, `accountPins`, `sessions`, `saves`, `students`, `mods`, `serverCfg` y `classes`. Un nombre (`nick`, `byNick`, `n`) tiene que ser de alguien de la clase, y el que uno pone como suyo, el suyo.
3. **El árbitro** (§8): copias de la batalla, órdenes para el pasado, otro final.

La clave con la que las reglas reconocen al profe es nueva en cada arranque y no sale del servidor: `mods` lo escribe él.

## 8. El árbitro

`arbitro.js`. Por cada sala que empieza, el servidor juega la misma batalla, con el mismo motor (`server/royale/batallas.cjs`, que hace `npm run royale:juntar`) y las mismas órdenes. Si una pantalla se separa, les manda a los dos la copia buena. Nadie puede escribir otro final. Con eso llama **una sola vez por batalla** a `acaba` de cada parte.

```
final = { sala, duo, meta, uids, w, r, t, h, raras }
  sala   'rooms/<código>/<id>' o 'duoRooms/…'      meta   la de la sala: mode, league, draft, war, event…
  w      qué lado gana: 0 | 1 · -1 empate · null no ha acabado (abandonada): no cuenta ni da nada
  r      por qué: 'king', 'time', 'surrender', 'rivalLeft'…      raras  { uid: veces que su pantalla no iba como el servidor }
```

- Trabaja 12 ms de cada 100 (30 si va atrasado) y reparte entre aulas. Tras un reinicio sigue desde la copia. Si el motor ha cambiado, rehace la batalla desde las órdenes, **a trozos**; mientras, los niños siguen jugando y quien escribe su final espera a que llegue.
- Dos parches y un ajuste: nadie es anfitrión (`isHost: false`, y en 2 contra 2 `authority() → -1`), y 12 ticks fijos entre soltar la carta y que salga, 0,4 s (`juntar.mjs`).
- **Nadie gana por mandar mensajes a mano.** Una sala nueva viene vacía y con la hora de ahora; su estado solo va hacia delante; empieza en unos segundos, no en otra fecha; las órdenes van de una en una y sin huecos, y nadie dice que ha mandado más de las que hay. «Se ha ido» solo vale pasados 15 s desde que el servidor abrió la batalla.
- **Quien la para, la pierde**: si en 45 s la batalla no avanza por culpa de uno solo y los demás siguen ahí, pierde él. Si no hay nadie a quien culpar, a los 3 minutos queda sin acabar.
- **Una batalla por persona.** Quien empieza otra dejando una a medias, pierde la primera.
- Caben **24 batallas** a la vez entre todas las clases, contando solo las que se están jugando. De la 25.ª en adelante se juega sin árbitro: **no llega `acaba`, así que no puede dar premio**. Lo mismo si la sala trae un mazo que el motor no admite.

## 9. Limpiar y borrar

- Quien cierra o pierde la red sale **en el momento** de colas y retos (si era un corte, su juego vuelve a ponerlo). Una sala que no ha empezado y a la que le falta alguien se cierra a los 8 s, y el otro vuelve a la sala.
- Cada minuto: fuera de la presencia y los equipos quien lleva un minuto sin conexión; fuera las salas acabadas hace 10 minutos y las que llevan una hora sin batalla.
- **Borrar una cuenta, salir de la clase o que te saquen**: se borra todo lo suyo de esa clase, abierta o cerrada. Si estaba en una batalla de dos, la pierde. Su número solo queda en las salas recién acabadas, que no se guardan y se van en unos 10 minutos. Antes se llama a `borra` de cada parte.
- **Borrar la clase**: se va todo con ella.
- Al arrancar y al abrir cada clase se quita a quien ya no es de ella: pudo irse con la web en una versión sin esto.
- La descarga de datos de una cuenta lleva `royale_linea`: solo lo suyo, por clases.

## 10. Las piezas

Cada parte tiene su **pieza** en `server/realtime/royale-lib/piezas/`. Es `(ctx, linea) → { … }`, todo opcional:

| | cuándo |
|---|---|
| `reglas(json)` | al cargar las reglas, para ajustarlas. `json` se puede cambiar |
| `abre(aula)` · `cierra(aula)` · `limpia(aula, now)` | al abrir, al cerrar y cada minuto |
| `entra(aula, uid, yo)` · `sale(aula, uid)` | alguien llega o se va |
| `antes(aula, auth, sets, antes, ahora)` · `despues(…)` | como en §3, tras la aduana y el árbitro |
| `acaba(aula, final)` | §8 |
| `borra(aula, uid)` | antes de quitar lo de esa persona |

Para entrar desde fuera del juego (una ruta del profe): `ctx.services.royaleLinea.conAula(groupId, (aula) => …)`. Sirve con el aula abierta o cerrada, y guarda al acabar.

- Lo que hace una y usa otra va en `linea`: `linea.cuenta`, `linea.premios`, `linea.clanes`.
- Lo que se cambia del juego de origen va como siempre: se edita `royale/src`, y luego `royale:traer -- --parches` y `royale:juntar`. Los premios solo los apunta el servidor: una pantalla nueva no puede escribirlos.

### Cuenta, clase y profe (`piezas/cuenta.js`, `identidad.js`, `royale/casa/juego/{enlinea,profe}.js`)

- Quien no puede entrar ve por qué y qué hacer. Con dos clases se elige, y la próxima vez se vuelve a la última. Quien entra en otra a mitad de una batalla la acaba en la suya.
- **Retar e invitar**: solo a alguien de la clase y 6 veces cada 20 s, como mucho.
- **Un profe entra mirando**: no sale en la sala, ni en las colas, ni en los retos, hasta que pulsa «Jugar con la clase» (`profeJuega/<código>/<uid>`). Nunca sale en la tabla de la liga.
- En su Zona del profesor: «En línea» (quién está y contra quién juega, cerrar y abrir la sala, curso nuevo) y «Clanes». Cerrar la sala (`classes/<código>/meta/closed`) saca de las colas y deja acabar las batallas. Sigue cerrada aunque la clase se vacíe.
- Un cambio de nombre en la web se nota cuando se cierra el aula, unos 2 minutos después de irse el último.

### Premios (`piezas/premios.js`, `server/services/royale/encargos.js`, `royale/casa/enlinea-premios.js`)

- El mazo, los niveles, las copas y los adornos salen de la **partida guardada**. Con un mazo que no vale no se entra, y se dice qué carta es.
- El árbitro acaba → una fila por jugador y batalla en `royale_encargos` (`UNIQUE (user_id, clave)`) → la pantalla la pide y la aplica como la orden `encargo` → el servidor la repite con **su** fila. Si nadie la cobra en 10 minutos, la aplica el servidor la próxima vez que se guarde la partida: cerrar el juego no quita una derrota. Un cofre de guerra no se aplica solo.
- **Un profe** juega con todas las cartas y ve sus premios, pero no se le apunta ni se le gasta nada. El alumno que juega contra él sí cobra lo normal, con los topes del día.

### Cuándo se abre la Liga (Competitivo Online)

Con **200 copas Online**, en Clásico o en Touchdown: vale la mayor de las dos, no se suman. Las de 2 contra 2 no cuentan. En origen, 5.000.

- **Un solo sitio**: `COPAS_PARA_LA_LIGA`, en `shared/royale/linea.js`. `royale:juntar` lo pone en `contenido.json`, y de ahí salen el candado, su ventana, la celebración, el aviso al retar a quien no la tiene y lo que mira el servidor. Para cambiarlo: esa línea y `royale:juntar`. En `royale/content/` sigue el 5.000 de origen, que no viaja.
- **Quien la tiene no la pierde**: abrirla queda apuntado en su partida (`onlineLeague.unlocked`), aunque baje de copas, empiece un curso nuevo o un día se pida más. Solo se va si su profe pone la partida a cero.
- **La abre el servidor** con las copas que él ha apuntado (`ligaAbierta`, en el motor). Decirlo en la presencia, en la partida o con una orden no sirve, y quien no la tiene no entra en una sala por liga (`meta.lg` 1); su pantalla le dice por qué. La amistosa con esas reglas (`lg` 2) la puede jugar cualquiera. A la cola no se le pone esa puerta: quien se cuele a mano deja al que le toque esperando hasta un minuto, y no gana nada.
- **Un profe** la tiene abierta desde el principio (`muestra.js`), y no suma puntos.

**Por qué 200.** Ganar da 30 y perder no quita nada hasta las 300: son **7 victorias**, pierda las que pierda. Una batalla dura unos 2 minutos y medio (3 y medio como mucho) y, con buscar rival y ver los premios, unos 4. Simulado con las reglas de copas del juego, jugando 1,5 días por semana (la mitad de las veces se tarda menos, y la mitad, más):

| Gana | Batallas | Semanas, con 3 batallas por día | con 2 | con 5 | Si reparte 70/30 con Touchdown (3 por día) |
|---|---|---|---|---|---|
| 3 de cada 10 | 23 | 5,1 | 7,7 | 3,1 | 7,3 |
| la mitad | 14 | 3,1 | 4,7 | 1,9 | 4,4 |
| 7 de cada 10 | 10 | 2,2 | 3,3 | 1,3 | 3,1 |

El primer día no llega nadie con esas batallas: harían falta 7 ganadas, media hora seguida sin perder. **Salvo que dos se pongan de acuerdo**: rendirse da las 30 copas al otro aunque la batalla dure un segundo, como en origen, y por debajo de 300 al que se rinde no le cuesta nada. Con siete rendiciones se abre en unos minutos. Las monedas sí piden 20 s de batalla; las copas, no. Ponerles un límite sería una regla nueva del juego, y la decide el dueño.

Con 300, quien gana 3 de cada 10 tardaría de 8 a 11 semanas; con 500, unos dos años, porque desde las 300 cada derrota quita 20. Con 5.000, ganando la mitad, unas 980 batallas: más de cuatro años. Las batallas por día son una suposición: no hay datos de uso.

### Clanes (`piezas/clanes.js`, `shared/royale/{clanes,filtro}.js`)

Son equipos **dentro de la clase**, hechos por los alumnos. No son el clan de la clase (docs/CLAN.md), y la pantalla lo explica.

- 8 por clan. Solo frases preparadas: nada que escribir, ni descripción. El nombre pasa por el filtro del juego y por el de la web.
- El profe elige a dónde va un alumno y pulsa «Mover»; si el alumno lo tiene delante, se le dice. Se puede invitar a quien haya entrado alguna vez en la sala.
- Los trofeos de la ficha y del clan, como mucho los de su partida: con otros no se entra en un clan que los pide.
- **Donar**: la carta sale de una partida y entra en la otra en una sola operación. El servidor mira si al que dona le sobra.
- Para una clase que juega uno o dos días por semana: un pedido de cartas dura 8 días (en origen, 1), y al líder que no viene se le releva a las 3 semanas (en origen, 1).
- **Guerra**, de lunes a viernes (UTC): 4 batallas al día con cualquier mazo completo (en origen, una por mazo). Los puntos del clan son los de todos **repartidos entre los que han entrado esa semana**, como poco entre 3: un clan grande no gana por serlo. Hacen falta dos clanes. Los empatados en todo comparten puesto, y una guerra sin batallas no saca ventana de resultado. Con un solo mazo completo no se pregunta cuál, y «Usar mi mazo» copia el de siempre.

### El calentamiento de Touchdown

Hay 20 s para decidir si se calienta y 40 s en total; con la cuenta a la vista, y al acabar el partido empieza sin él. Si el otro se va, la ventana se cierra.

### Buscar rival y no encontrarlo

Con 19 en clase sobra uno. Se sigue buscando, y a los 30 s (al minuto en origen; `tools/royale/juntar.mjs`) sale «🤖 Jugar contra la máquina», que deja la cola y lo dice. **Nunca** se pone a la máquina en el sitio de un compañero. En 2 contra 2, guerra y desafíos solo se avisa.

## 11. Pruebas

- `tests/unit/royale-linea.test.js`, `tests/integration/royale-linea.test.js` y `royale-linea-navegador.test.js` (dos navegadores; sin Playwright se salta). `tests/royale-linea-kit.js`: `servidorEnLinea`, `conecta`, `juegan` (pone las cartas del mazo en la partida de cada uno). Cada pieza tiene las suyas: `royale-cuenta*`, `royale-premios*`, `royale-clanes*`. Mandar mensajes a mano, `royale-trampas`; la red o el servidor que fallan, `royale-cortes` y `royale-cortes-navegador` (`muere()` del kit: el servidor parado de golpe).
- Las de red **del juego de origen**, sin cambiarlas, contra nuestro almacén: `ROYALE_ORIGEN=/ruta node tools/royale/pruebas-de-red.mjs [nombres]`. Con `ARBITRO=1`, también con árbitro. Van **sin aduana ni piezas**: dicen que el almacén y las reglas son fieles, no que la web esté bien. Son unos 10 minutos.
- No valen las que empiezan creando cuentas con PIN: `accounts_*`, `mathclass_rules`, `mathclass_old_rules` y «ranking con CUENTA» de `league`. Con árbitro tampoco «reincorporación» de `match`: obliga a un alumno a escribir la copia, y aquí no puede.

### Lo que gasta

Medido el 1-ene-2027 con la web entera en un proceso aparte y jugadores sin pantalla, en una máquina más rápida que la de producción.

| | memoria de JS | proceso | procesador |
|---|---|---|---|
| Nadie en línea | 39 MB | 157-165 MB | — |
| 20 en la sala | 43 MB | 159-165 MB | — |
| 10 batallas a la vez (20 niños) | 51 MB | 175-178 MB | 11-13 % de un núcleo |
| Ya se han ido todos | 42 MB | 178 MB (el sistema no lo recoge enseguida) | — |

Cada jugador baja unos 50 KB por minuto de batalla. Con 10 batallas a medias, reiniciar **rehaciéndolas desde las órdenes**: todas seguían a los 3 s, sin que nadie viera irse a su rival, y el parón más largo del servidor fue de 59 ms.

Repetido el 2-ene-2027 con todo junto y un límite de verdad: 512 MB y medio núcleo para la web entera, en modo producción.

- **19 a la vez, 30 s**: 9 batallas y uno sin pareja. 9 % de un núcleo, el parón más largo de una batalla 42 ms, y otra petición cualquiera contesta en 14 ms como mucho.
- **19 entrando de cero a la vez** (520 archivos, 5,9 MB cada uno, 30 conexiones por alumno): unos 15 s. Siete entradas seguidas: se queda en unos 365 MB, con un pico de 436. Antes moría en la segunda.
- Hacen falta las **dos** cosas: `MALLOC_ARENA_MAX=2` (en el `Dockerfile`; no es algo que el servidor pueda ponerse solo) y la ventana pequeña al comprimir (`server/index.js`). Solo con la primera, pico de 512; solo con la segunda, moría en la tercera.
