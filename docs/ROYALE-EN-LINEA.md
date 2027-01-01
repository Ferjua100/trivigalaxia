# Operation Royale en línea · contrato

Las pantallas en línea del juego de origen (sala, retos, Clásico, Touchdown, Elección, 2 contra 2, liga, clanes, guerras, desafíos) sobre el servidor de MultiGalaxia, solo entre compañeros de la misma clase de «Mis clases». Lo demás del juego está en `docs/ROYALE.md`.

El juego de origen habla con una base de datos de Firebase: un árbol de claves, unas reglas que dicen quién escribe qué, y avisos cuando algo cambia. Aquí **no hay Firebase**. El servidor de la web tiene su propio árbol por clase, lee **las mismas reglas** y habla con el juego por WebSocket. El código del juego casi no cambia, y lo que decide premios lo decide el servidor.

## 1. Abrir y cerrar

- `ABIERTO` en `shared/royale/linea.js`. Hoy `false`: las pantallas dicen «¡Muy pronto!», nadie conecta y el servidor no carga nada. **Lo cambia solo quien junte las partes.**
- `ROYALE_LINEA=1` (o `0`) en el entorno manda sobre eso. Es para servidores de prueba.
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

`royale/casa/juego/firebase.js` sustituye a `src/vendor/firebase.js`: los mismos nombres que usa el juego, sobre nuestra conexión. Lo que uno escribe se ve al momento en su pantalla; el servidor lo confirma o lo niega. Si se corta la red, vuelve solo y **repite lo que no se confirmó**. Los mensajes están explicados arriba de `royale-lib/red.js`.

- Los «sigo aquí» de una batalla (30 por segundo) se juntan y salen cada 120 ms.
- Un mensaje no pasa de 16 KB. Lo que no cabe va a trozos, hasta 96 KB. Más, se rechaza.
- Además de los mensajes se cuentan las **órdenes**: 1.500 cada 5 s. Quien se pasa, fuera (1008); el juego vuelve a entrar solo.
- No se reintenta si el servidor dice que no (`ry_no`) o si se ha abierto en otro sitio.

## 5. Guardar

Migración **697**: `royale_nodos` (una fila por cada cosa de cada colección de una clase) y `royale_vivo`. La 698 es para «árbitro/premios» y la 699 para «clanes», si las necesitan. La versión 23 no mira estas tablas.

- Cada 2 s se escribe solo lo que ha cambiado.
- **Lo del momento no se guarda** (`MOMENTO` en `guarda.js`): salas, colas, retos, parejas y presencia. Una colección nueva que no valga para nada sin gente dentro, ahí.
- **Apagado limpio** (una actualización): se guarda también lo del momento, lo que cada uno dejó dicho para cuando se fuera y una copia de cada batalla, en `royale_vivo`. Al arrancar se lee y se borra (`recover()`, antes de escuchar; en `server/index.js`, junto a lo de `restart.js`). Quien no vuelve en 30 s, se da por ido. Lo apagado hace más de 15 minutos no se recupera.
- **Si el servidor muere de golpe**, se pierden las batallas abiertas y hasta 2 s de lo demás.
- La copia de seguridad lo lleva todo: son tablas de la misma base.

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
- Caben **24 batallas** a la vez entre todas las clases. De la 25.ª en adelante se juega sin árbitro: **no llega `acaba`, así que no puede dar premio**. Lo mismo si la sala trae un mazo que el motor no admite.

## 9. Limpiar y borrar

- Cada minuto: fuera de colas, retos y presencia quien lleva un minuto sin conexión; fuera las salas acabadas hace 10 minutos y las que llevan una hora sin batalla.
- **Borrar una cuenta, salir de la clase o que te saquen**: se borra todo lo suyo de esa clase, abierta o cerrada. Si estaba en una batalla de dos, la pierde. Su número solo queda en las salas recién acabadas, que no se guardan y se van en unos 10 minutos. Antes se llama a `borra` de cada parte.
- **Borrar la clase**: se va todo con ella.
- La descarga de datos de una cuenta lleva `royale_linea`: solo lo suyo, por clases.

## 10. Reparto entre tres, sin pisarse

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

| Parte | Suyo y de nadie más |
|---|---|
| **Cuenta, clase y profe** | `royale-lib/identidad.js`, `piezas/cuenta.js`, `royale/casa/juego/enlinea.js`, `royale/casa/juego/accountClient.js`. En `royale/src`: `net/{classService,classCode,classMathService,nickname,teacherKey,firebaseClient}.js`, `ui/{onlineClient,classMathClient}.js`, `ui/screens/{online,accountView,teacher,teacherView,teacherMath,teacherMathView,teacherEvents,teacherLeague,settings}.js`. Pruebas `royale-cuenta-*` |
| **Árbitro y premios** | `royale-lib/arbitro.js`, `taller.js`, `piezas/premios.js`, `royale/casa/batallas.js`, migración 698. En `royale/src`: `net/{lockstep,onlineSession,room,matchmaking,protocol,draftService,leagueService,eventChallengeService,rtdbTransport}.js`, `net/duo*.js`, `progression/{onlineStats,onlineRoad,onlineLeague,eventChallenge*,clanWarSystem}.js`, `ui/{onlineHub,onlineLeagueView,draftView,eventsView}.js`, `ui/duo*.js`, `ui/screens/{onlineBattle,onlineLeague,onlineRoad,draft,duoBattle,duoRoad,competitive,events,results}.js`. Pruebas `royale-arbitro-*` y `royale-premios-*` |
| **Clanes** | `piezas/clanes.js`, migración 699. En `royale/src`: `net/clan*.js`, `net/chatFilter.js`, `ui/{clanClient,clanView,clanWarView,clanBadge}.js`, `ui/screens/{clan,clanWarDecks,teacherClans}.js`. Pruebas `royale-clanes-*` |
| **Quien junte, y nadie más** | `shared/royale/`, el resto de `royale-lib/` (`aulas`, `red`, `almacen`, `reglas`, `aduana`, `guarda`, `limpieza`), `server/realtime/{royale,gateway}.js`, `server/{index,config}.js`, `server/services/{accountData,groups}.js`, `royale/casa/{puente,contenido}.js`, `royale/casa/juego/firebase.js`, `royale/src/net/onlineConfig.js`, `royale/src/ui/screens/home.js`, `public/js/views/royale.js`, `tools/royale/`, migración 697, este documento, `tests/royale-*-kit.js`, `tests/**/royale-linea*`, y **todo lo que se genera**: `public/royale/{royale.js,royale.css,contenido.json}*`, `public/royale/hecho.json`, `royale/huellas.json`, `server/royale/`. También `ABIERTO` y `VIEWS_VERSION` |

- El archivo de `royale/src` que no salga aquí es de quien junte: se le pide. El parche va con su archivo (`tools/royale/parches/<carpeta>/<archivo>.diff`).
- Cada parte hace `npm run royale:traer -- --parches` y luego `royale:juntar` en **su** copia para probar. **No sube lo generado**: lo rehace quien junta. En los parches, solo los de sus archivos.
- Una ruta nueva del servidor, en un archivo nuevo: `server/routes/royale-<parte>.js`.
- Entre partes, lo que hace una y usa otra va en `linea` (por ejemplo `linea.premios = { … }`), dicho aquí.

### Lo que le queda a cada una

- **Cuenta, clase y profe.** Hoy quien no tiene clase, tiene varias o no tiene permiso ve «No se pudo conectar con el servidor»: falta decírselo (`ctx.account.motivo` y `.clases` ya llegan) y dejar elegir clase. Quitar de la sala el código de la clase. Que el profe no salga en las colas de sus alumnos si no quiere, y que no gane ni gaste. Las pantallas del profe. `closed`, `season` y `classMath` los cambiaba el profe desde el juego: `classes` está cerrada, así que necesitan su ruta. Un cambio de nombre en la web no cambia el que ya está escrito en clanes y tablas.
- **Árbitro y premios.** Hoy el mazo, los niveles y las copas de la sala son **los que dice el juego**, y las copas, la liga, la guerra y los desafíos los sigue escribiendo cada pantalla en su partida. Nada de eso se puede abrir así. Decidir qué ve quien trae un mazo que no vale.
- **Clanes.** `serverCfg.chat = 'quick'` ya deja solo frases hechas. Faltan los dos filtros del nombre, qué pasa si se va el líder (`borra`), las donaciones hechas por el servidor, lo que ve y cambia el profe, y que las guerras no castiguen a una clase que juega uno o dos días por semana.

## 11. Pruebas

- `tests/unit/royale-linea.test.js`, `tests/integration/royale-linea.test.js` y `royale-linea-navegador.test.js` (dos navegadores; sin Playwright se salta). `tests/royale-linea-kit.js`: `servidorEnLinea`, `conecta`, `juegan`.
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
