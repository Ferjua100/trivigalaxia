# El mapa de juegos

Contrato entre servidor y cliente de `#/juegos`: el «Mapa abierto con Hoy», que sustituye a las puertas de «¿A qué jugamos hoy?». Cada juego es un
mundo; se toca, la nave viaja y se entra. En código: `gamesMenu` (servidor, `/api/games-menu`) y `shared/games-menu.js` (reglas comunes, sin DOM).
Cuándo sale `#/juegos`, cuándo no y qué hace un juego apagado no cambia: docs/CRUCIGRAMAS.md §6.8.

## 1. Qué enseña

- **Los mundos**: `availableGames()` (`public/js/core/games.js`). Apagado por el profe o sin contenido, no sale. Con uno solo no hay mapa: se entra en él.
- **«Seguir jugando»**, arriba y en grande: la mesa o el torneo en marcha con otra gente; si no, **el último juego**, por donde lo dejó («Crucigramas · 3 de 8
  palabras»). De Clásicos, el suyo: Ajedrez, La Última Carta o Dibuja y adivina. Lo que esté a medias en otro juego no lo tapa: se ve al entrar en ese
  juego. Sin último (o apagado), lo que esté a medias; y quien no tenga nada, «Empieza por aquí»: el del profe o TriviGalaxia.
- **«Hoy»**, siempre a la vista en el portátil (en el móvil, detrás de un botón): «Hoy jugamos a esto», premio del día, deberes,
  crucigramas de amigos, cofres, misiones, el crucigrama de hoy y el reto diario, por ese orden. Lo que no cabe de alto se quita por abajo.
- **Lo que es de todos los juegos**, abajo y con su texto: Perfil (nivel y logros por ver), Mi colección, Tienda (monedas y cofres por abrir) y Amigos
  (peticiones). No parecen mundos ni compiten con «Seguir jugando». Y «¡Sorpréndeme!», que elige por ti.
- **Estrella de favorito** en cada mundo y marca **«Nuevo»**, que se quita al entrar.
- **Filtros**: desde 6 juegos a la vista, y solo los que dejan alguno y quitan alguno. **Lupa**: desde 10. Con 3 o 4 se ven todos de una vez y sobran.
  Los números, en `MENU`; lo que toca enseñar, `menuFilters(ids)` y `menuSearchOn(ids)`.
- Lo de siempre: «Tengo un código», Ajustes, y para el profe «Mandar deberes», «Mis clases», «Panel del profe» y los avisos de preguntas y dibujos.

Un juego apagado nunca sale en ninguna de esas partes, tampoco en favoritos ni en «Hoy»: el servidor lo manda igual y la pantalla lo quita con
`gameAvailable`. Así, al encenderlo vuelve solo, sin pedir nada.

## 2. De dónde sale cada dato

Todo llega en `GET /api/me`. Lo que ya se sabía no se repite: solo `gamesMenu` es nuevo.

| Qué | De dónde |
|---|---|
| Juegos encendidos | `control.modesOff` y `notices.<juego>` |
| Partida de TriviGalaxia a medias | `notices.soloGame` (también si son deberes) |
| Mesa de Clásicos en marcha | `notices.classics.table` |
| Torneo de ajedrez abierto | `notices.chessTournament` |
| Crucigrama a medias | `notices.gamesMenu.crossword`, lo mismo que `resume` en `GET /api/crosswords` |
| Último juego | `notices.gamesMenu.last`, y de Clásicos cuál, `.inside`; si es `null`, `lastGame()` (el de este ordenador) |
| Favoritos y «Nuevo» | `notices.gamesMenu.favorites` y `.fresh` |
| «Hoy jugamos a esto» | `notices.gamesMenu.featured` |
| Premio del día y deberes | `notices.dailyReward`; `HomeworkStrip` (`views/inicio/deberes.js`) |

```json
{ "favorites": ["classics"], "last": "crosswords", "inside": null, "fresh": [],
  "crossword": { "play": "barrio-01", "kind": "map", "message": false, "map": "barrio", "n": 1, "day": null, "rowsDone": 2, "rows": 6 },
  "featured": [{ "groupId": 1, "groupName": "3.º B", "gameId": "classics", "lastDay": "2027-01-11" }] }
```

- `favorites`: en el orden en que los marcó. `last`: el último al que entró, desde cualquier ordenador. `inside`: cuál de los que lleva
  dentro (`parts` en `MENU_GAMES`): `chess`, `cards` o `draw`; `null` si no se sabe o no lleva ninguno.
- `fresh`: juegos que llegaron a este servidor después de estrenar el mapa y en los que esta cuenta no ha entrado. A los 60 días (`MENU.freshDays`) se
  quita para todos. TriviGalaxia, Crucigramas y Clásicos nunca son nuevos; Multiplication Royale y Multiplica Birds, sí. El día de llegada lo apunta el servidor al arrancar: no hay que escribir fechas.
- `featured`: lo que está en vigor en sus clases, lo último que se puso primero. A quien da clase le vienen sus propias clases.
- Puede faltar `gamesMenu` (servidor anterior) o valer `null` (fallo suelto): vale como «nada». Las funciones de abajo ya lo admiten.

**Reglas comunes** (`shared/games-menu.js`; `available` es `gameAvailable`):

- `keepPlaying(notices, available, lastGame())` → el botón grande, o `null`. Primero torneo y mesa; luego el último juego, con lo suyo a medias; y sin
  último, lo que haya a medias en cualquiera. `halfDoneOf(…)`, la lista entera de lo que está a medias. `kind` dice adónde lleva:

| `kind` | Adónde |
|---|---|
| `tournament` | `/ajedrez/torneo/:code` |
| `table` | `/clasicos/mesa/:code` |
| `solo` | `resumeGame(ctx, { from: '/inicio' })`. El texto, `halfDone(mode)`. Si `mode` es de deberes y el recuadro habla de esos mismos (`HomeworkStrip.tells(notices.soloGame)`), no se repite |
| `crossword` | `/crucigramas/jugar/:play` |
| `last` | `openPath(gameId, me)`; con `inside`, y encendido, el `path` de ese juego |

- Lo empezado se termina aunque el profe apague el juego, menos el crucigrama: espera guardado y no sale hasta que se encienda. El mundo ya no está en el
  mapa, pero el botón grande entra igual, sin viaje.
- `featuredNow(notices, available)` → lo del profe que se enseña, o `null`. Con varias clases, lo último que se puso.
- `menuMatches(id, name, texto)`: la lupa. Encuentra también dentro («ajedrez» → Clásicos), sin tildes.

## 3. Datos

- `user_kv` `games:menu` = `{ favs: [id], seen: [id], last, inside }`. Va en la descarga de datos y se borra con la cuenta. Un id que este servidor no conoce se
  guarda y no se enseña.
- `app_kv` `games:arrived` = `{ [id]: día }`, solo los que llegan después de estrenar el mapa.
- Migración `680_games_menu`: `class_featured_games (group_id PK → class_groups CASCADE, game_id, last_day, set_at)`. Uno por clase.
- **Caducidad**: se elige al ponerlo: `days` 1 (solo hoy, lo normal), 2 (hasta mañana, para dejarlo listo la víspera) o 7 (una semana). Va por día de
  juego, último día incluido. No hay «siempre».
- **Volver a la versión anterior**: no mira nada de esto y no le estorba; borrar clases y cuentas funciona igual. Al regresar sigue todo, menos el
  último juego de esos días.

## 4. API

Con sesión. 120 cambios por minuto y cuenta. Solo valen los juegos de `MENU_GAMES`: otro, `404 not_found`; un dato raro, `400 validation`.

| Ruta | Quién | |
|---|---|---|
| `PUT /api/games-menu/favorites` `{ gameId, on }` | todos | `{ gamesMenu }`. Dice cómo queda: repetirla no lo deshace |
| `POST /api/games-menu/visit` `{ gameId, inside? }` | todos | `{ gamesMenu }`. Ha entrado: es el último y deja de ser nuevo. Sin `inside` (una pestaña anterior, el menú de Clásicos) o si no existe, sigue el que hubiera de ese juego |
| `GET /api/games-menu/featured` | profe | `{ classes: [{ groupId, name, color, memberCount, featured: { gameId, lastDay } \| null }] }` |
| `PUT /api/games-menu/featured/:groupId` `{ gameId, days? }` | profe | `{ classes }`. Sustituye al que hubiera |
| `DELETE /api/games-menu/featured/:groupId` | profe | `{ classes }`. Repetirla no falla |

- Un alumno en las del profe: `403 teacher_required`. Una clase ajena: `404`. Un juego apagado: `403 locked`, `reason: 'mode_off'`, con el mensaje de profe.
- WebSocket, a los alumnos conectados de esa clase al ponerlo o quitarlo, y a quien entra en una clase, sale, le sacan o se la borran: `{ t: 'games_featured', featured: [...] }`, con todo lo suyo. Se cambia en
  `notices.gamesMenu.featured` y se repinta, sin quitar el foco ni sacar a nadie de una partida. Una pestaña anterior lo ignora.
- Tras cambiarlo, el profe pone al día su propio `featured` con `classes`: a él no le llega el aviso.

## 5. Lo que tiene que hacer el cliente

- **Al abrir el mapa** se pinta con lo que hay y se pide `GET /api/me`: al volver de una partida, «a medias» ha cambiado.
- **Al entrar en un juego** (`enterGame`, `app.js`): `noteVisit(juego, cuál de dentro)` (`core/visits.js`). Se ve ya en la pantalla y se guarda con `visit`, sin esperar,
  también si aún no han llegado los avisos. Van de una en una, para que la última sea la última. Un `GET /api/me` pedido antes de guardarse no lo pisa
  (`keepVisit`, en `session.load`) y, si no se pudo guardar, el siguiente lo repite. `lastGame()`, para cuando `last` sea `null`.
  Al venir de otra pantalla se manda aunque aquí ya conste como el último: pudo jugar a otro en otro ordenador con esta pestaña abierta.
- **Qué es jugar** (`playedAt`): abrir una pantalla del juego. No lo es Mis clases, la pizarra, los planetas del profe, las clasificaciones ni los mandos de un
  torneo. Al inicio de TriviGalaxia se llega de rebote (volver, entrar, un juego apagado): solo cuenta si se elige en el mapa.
- **Cuál de Clásicos**: lo dice la dirección (`partOfPath`: `/ajedrez…`, `/clasicos/cartas/…`) y, en una mesa, la propia mesa (`clasicos-sala.js`).
- **Favorito**: se pinta al momento; si falla, vuelve atrás y lo dice. Lo que ha marcado manda sobre un `GET /api/me` pedido antes, y dos toques seguidos se
  guardan de uno en uno: vale el último.
- **Profe**: «Hoy jugamos a esto» → juego (los encendidos), clase (si solo hay una, ya elegida) y hasta cuándo: «Solo hoy», «Hasta mañana», «Una semana».
  Puesto, se ve cuál y «Quitar», también si el juego está apagado («Ahora está apagado: no lo ven»): al encenderlo volvería solo.
- **Los dos registros**, `MENU_GAMES` y `GAMES`, van en el mismo orden y con el mismo interruptor: lo compara una prueba. Un mundo sale por
  `availableGames()`, nunca por tener dibujo.

## 6. La pantalla

### Añadir un juego

1. **El dibujo**: `public/img/mapa/<id>.svg`, de 260 × 240, con el juego centrado y el suelo hacia el 90 % del alto. Contorno `#3A1D14` de unos 4 px, sin
   letras pequeñas (con 14 juegos se ve a unos 110 px), sin `style` ni `<style>` (la CSP los quita) y por debajo de 16 KB. Lo que lleve la clase
   `mj-late`, `mj-mece` o `mj-flota` se mueve al mirar ese mundo.
2. **Su línea** en `public/js/art/mapa/mundos.js`: `id: { line, edge, fill, lip }`. La frase, de 32 letras como mucho; `fill`, oscuro, porque la letra es blanca.
3. **El alta**: `MENU_GAMES` (`shared/games-menu.js`) con sus etiquetas (`tags`) y lo que tiene dentro (`inside`; si son juegos enteros con su dirección, también `parts`), y `GAMES` (`public/js/core/games.js`), en el mismo orden.

«Seguir jugando», el sitio en el mapa, el tamaño, los filtros, la lupa y el mando del profe salen solos. `tests/unit/mapa-pantalla.test.js` falla si falta algo.

### Cómo se porta

- **Sitios**: `placeWorlds()` (`views/juegos/sitios.js`), una cuenta sin DOM. Prueba todas las filas posibles y se queda con los mundos más grandes; con 3
  o 4 los sube y los baja. Solo si no caben a un tamaño que se lea, se desplaza el mapa (nunca la página). En los portátiles caben 14 con la letra normal.
- **Dibujos**: se piden al abrir y la pantalla los espera 150 ms como mucho; lo que tarde más aparece después en su hueco. Sin red, el rótulo y el clic valen igual.
  El fondo de estrellas animado se para aquí (`starfield.hold`): el cielo del mapa es CSS y no gasta.
- **Viaje**: unas seis décimas. Mientras, la pantalla del juego ya se está bajando. Cualquier clic o tecla lo acaba, y ese clic no abre lo que hubiera debajo.
  Con menos movimiento, no hay viaje. Tras entrar, durante 0,7 s un segundo clic en el mismo punto no hace nada, ni Intro mantenido: caerían en la pantalla nueva.
- **Teclado**: el foco empieza en «Seguir jugando». Las flechas van a lo que se ve en esa dirección (`nextFrom`): abajo, el mundo de debajo; a la derecha del
  mapa, «Hoy»; más abajo, la barra. `Intro` entra, `F` marca favorito, `Escape` quita el filtro o cierra «Hoy» en el móvil. Con el tabulador, un mundo y su estrella.
- **La banda «¡Tu partida sigue en marcha!»** no sale si lo dice «Seguir jugando» (`yaDicho()`, `online/vuelta.js`). Si es de otra cosa (una sala de TriviGalaxia), la
  pantalla le deja sitio abajo y no tapa nada.
- **Letra grande**: hasta 74 rem de ancho, lo de abajo lleva el dibujo encima del nombre. Con letra grande y para dislexia a la vez, los rótulos van sin frase.
- **Lo de todos los juegos**: al abrir el mapa, el menú de arriba pasa a ser `MAP` (`core/games.js`): Mapa, Colección, Tienda, Amigos y Perfil, y volver lleva al
  mapa. Desde un juego, el menú y el volver siguen siendo los de ese juego. Desde logros, estadísticas o guías se vuelve al perfil. El último juego no cambia por mirar el mapa ni Mis clases. En la Tienda, lo que solo sirve en
  TriviGalaxia lo dice.
- **Mando del profe**: en Mis clases, el botón «Destacar un juego» de cada clase (`views/mis-clases/juego-hoy.js`), también dentro de la clase. Se abre, se toca el
  juego y ya está, «Solo hoy». «Hasta mañana» y «Una semana» se eligen antes de tocar el juego. Para quitarlo, el mismo botón y «Quitar».

### Medidas

Chromium a 1366×657 con el procesador ×4 más lento, medias de 9 entradas alternadas con las puertas de antes, en una máquina con más cosas en marcha:

| | Puertas | Mapa |
|---|---|---|
| De abrir la página a poder tocar | 2595 ms | 2356 ms |
| … y con los dibujos puestos | 3046 ms | 2464 ms |
| Fotogramas por segundo, quieto | 53 | 60 |
| … moviéndose con las flechas | 47 | 54 |
| … al entrar en un juego | 25 | 19-27 |

## 7. Archivos

- **Servidor y contrato**: `shared/games-menu.js`, `server/services/gamesMenu.js`, `server/routes/gamesMenu.js`, `server/db/migrations/680_games_menu.js` y
  `halfDone` en `server/services/crosswords.js`.
- **Pantalla**: `public/js/views/juegos.js`, con `views/juegos/{mapa,sitios,hoy,buscar,pendiente,dia-nuevo}.js`; `css/views/juegos.css`; `art/mapa/mundos.js` e
  `img/mapa/`; el registro y el menú del mapa, `core/games.js`; el último juego, `core/visits.js`; el mando del profe, `views/mis-clases/juego-hoy.js` y `css/views/juego-hoy.css`.
- **Pruebas**: `tests/unit/mapa-juegos.test.js`, `tests/integration/mapa-juegos.test.js` (con `TG_PUBLICADA`, ida y vuelta a la publicada),
  `tests/integration/mapa-seguir-navegador.test.js` («Seguir jugando»), `tests/integration/mapa-juegos-nuevo.test.js`, `tests/unit/mapa-pantalla.test.js` y `tests/integration/mapa-pantalla-navegador.test.js` (los 14 juegos, solo ahí).
