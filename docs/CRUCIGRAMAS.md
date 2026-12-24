# Crucigramas y elección de juego

Contrato. §1-§5 es el encargo; el diseño rellena §6 en adelante y lo mantiene al día.

## 1. Lo que ha pedido el dueño (un maestro de primaria)

- Tras iniciar sesión se elige juego: **Trivial** (todo lo que hay hoy) o **Crucigramas** (y más adelante otros). Cada uno abre un
  menú completamente distinto, pero comparten cuenta, logros, recompensas y **amigos**.
- Crucigramas «mucho más elaborados»: **varios mapas, por niveles, con temáticas específicas que no tengan que ver con las preguntas
  que ya hay**; muchos crucigramas; **uno diario**; **online**; **enviar un crucigrama a un amigo**.
- Pidió un juego del género de los acrósticos por mapas que ya conocen los niños. Se hace con identidad propia: ver §2.

## 2. Identidad propia (límite)

- Lo que se usa es un pasatiempo clásico, el **acróstico**: todas las palabras van en horizontal, una por pista, y una columna marcada
  forma la **palabra secreta** del tema. También son del género los mapas por temas, las ayudas para destapar letras y el diario.
- No se copia de ningún juego existente: ni nombre, ni personaje, ni nombres o dibujos de sus mundos, ni pistas, ni pantallas, colores,
  música o iconos. El guía es **Lumi**, el estilo es el de TriviGalaxia y los mapas son los de §3.

## 3. Los doce mapas

| # | id | Mapa | De qué van las palabras |
|---|---|---|---|
| 1 | `barrio` | El barrio | calles, tiendas, vecinos, plaza, oficios de cada día |
| 2 | `campamento` | El campamento | tiendas de campaña, fogata, excursiones, orientación, noche al aire libre |
| 3 | `atracciones` | El parque de atracciones | montaña rusa, taquilla, algodón de azúcar, espejos, colas y vértigo |
| 4 | `pirata` | La isla pirata | tesoro, mapa, tripulación, brújula, loro, tormentas |
| 5 | `abuela` | La casa de la abuela | objetos antiguos, costura, recetas, álbumes, muebles, costumbres |
| 6 | `hotel` | El Gran Hotel | recepción, maletas, ascensor, pasillos, botones, desayuno, viajeros |
| 7 | `teatro` | El teatro | telón, ensayo, focos, vestuario, taquilla, público, títeres, magia |
| 8 | `detectives` | La agencia de detectives | pistas, huellas, lupa, disfraces, mensajes en clave, sospechosos |
| 9 | `puerto` | El puerto | faro, redes, grúas, lonja, amarres, gaviotas, marineros |
| 10 | `jardin` | El jardín secreto | verja, semillas, estanque, herramientas, bichos, laberinto |
| 11 | `jugueteria` | La juguetería | peonzas, trenes, peluches, juegos de mesa, cuerda, muñecas, construcciones |
| 12 | `robots` | La ciudad de los robots | tornillos, engranajes, antenas, pilas, trabajos de robots, inventos imaginados |

- **20 crucigramas por mapa (240)**, en cuatro zonas de 5, de menos a más. Más **un crucigrama diario durante al menos un año**, igual
  para todos, y una reserva para jugar online.
- Las pistas son nuevas. No se reutiliza ni se parafrasea ninguna pregunta de `content/`.

## 4. Formato del banco de palabras (cerrado: lo usan a la vez quien escribe y quien programa)

Un archivo por mapa, `content/crosswords/<id>.json`:

```json
{ "id": "pirata", "words": [
  { "w": "BRÚJULA", "z": 2, "e": "Su aguja siempre señala el norte", "h": "Sin ella, en alta mar el capitán no sabría hacia dónde navega", "x": "Se inventó en China.", "img": "dibujo:brujula" }
], "secrets": [
  { "w": "TESORO", "z": 1, "t": "¡El cofre estaba lleno de monedas!" }
] }
```

- `w`: la respuesta, **una sola palabra** (sin espacios ni guiones), 3 a 10 letras, en mayúsculas y con sus tildes. En el tablero se
  juega sin tildes ni diéresis; la **Ñ es letra propia**. Al resolverla se enseña con tilde.
- `z`: a partir de qué edad se conoce la palabra. 1 = 1.º-2.º, 2 = 3.º-4.º, 3 = 5.º-6.º.
- `e`: pista **fácil** (1.º a 3.º): directa, corta (≤ 60 letras). `h`: pista **de reto** (4.º a 6.º): más ingeniosa o indirecta (≤ 80).
  Las dos tienen que llevar a esa palabra **y no a otra con el mismo número de letras**. Ninguna contiene la palabra ni su familia.
- `x` (opcional): curiosidad de una frase que sale al acertar. `img` (opcional): dibujo del catálogo (`tools/images/CATALOGO.md`) como
  pista para los pequeños; solo si se reconoce sin dudas.
- `secrets`: palabras secretas del tema, 4 a 9 letras, con `t`, la frase de Lumi al descubrirla. No están en `words`.
- Por mapa: **220 palabras** (unas 80 / 80 / 60 por `z`) y **30 secretas**. Variedad de letras: la palabra secreta necesita filas que
  contengan cualquier letra, así que al menos 6 palabras con cada una de B, D, F, G, H, J, M, P, T, V, Z y 3 con Ñ, Q, X, Y (K y W si salen solas).
- Español de España, para niños: sin marcas, personas reales, violencia, alcohol, tabaco ni miedo. Sin datos que caduquen.

## 5. Decisiones del encargo

1. **Cómo se juega.** Tablero de filas, una pista por fila, columna secreta iluminada. Se elige fila, se escribe con teclado en
   pantalla o físico y la palabra se comprueba al completarla. Sin reloj ni vidas: equivocarse no castiga, solo borra las letras malas.
   Las letras de la palabra secreta se van llenando solas al acertar filas, y se puede adivinar antes por un premio.
2. **Ayudas: se consiguen jugando, no son gratis** (decisión del dueño del 24-dic, posterior al resto; **manda sobre lo que diga §6**).
   Son objetos que se guardan en la cuenta y se gastan: **Linterna** (destapa una letra), **Llave** (la letra de la columna secreta de
   una fila), **Escoba** (apaga letras del teclado que no están) y **Susurro de Lumi** (dice la palabra entera; la más rara). Ningún
   crucigrama trae ayudas gratis y no se pagan con monedas dentro de la partida.
   - **Formas de conseguirlas**, todas a la vista en una pantalla «Cómo conseguir más»: terminar crucigramas (una barra que se llena),
     el diario y su racha, acabar una zona o un mapa, adivinar la secreta antes de tiempo, misiones, logros, cofres, jugar online,
     que un amigo termine el que le has enviado (los dos ganan), regalo del profe desde «Mis clases», y la tienda con monedas
     (cantidad limitada al día). Lumi da un pequeño lote de bienvenida al acabar el tutorial.
   - **Que nadie se quede atascado:** siempre hay otros crucigramas abiertos (una zona se pasa con 4 de 5), se puede dejar uno a
     medias y volver, las letras buenas se quedan, y pedir la pista fácil no es una ayuda y no cuesta nada.
   - **Ritmo:** con una simulación, un jugador normal gana más o menos las que necesita usándolas con cabeza (una cada dos
     crucigramas), y uno de 1.º que gasta todas nunca pasa más de dos días sin conseguir otra.
   - **Online** no se usan las del inventario: en una partida todos tienen las mismas, contadas, para que no gane quien más guarda.
3. **Estrellas** (1 a 3) por usar pocas ayudas, no por ir rápido. Las zonas y los mapas se abren jugando, sin comprar nada.
4. **Edad.** Un niño de 1.º y otro de 6.º tienen los dos su sitio en el mismo mapa: el curso decide la pista (fácil o de reto) y se puede
   cambiar en Ajustes. Lectura en voz alta de la pista como en el Trivial.
5. **Compartido con el Trivial:** cuenta, monedas, gemas, experiencia, nivel y rango, racha diaria, logros (con algunos nuevos de
   crucigramas), misiones, cofres, avatares, tienda, amigos. Las recompensas las paga el servidor una sola vez y a un ritmo parecido
   al del Trivial por minuto jugado.
6. **Diario.** El mismo para todos, cambia con el día de juego (Europe/Madrid), con su racha y un calendario del mes para ver los hechos.
   Los atrasados se pueden jugar sin racha.
7. **Online.** «Carrera» (2 a 6 jugadores, el mismo crucigrama) y «A dúo» (dos amigos rellenan el mismo tablero a la vez), en salas con
   código; y buscar rival para una carrera de dos. Sin bots ni chat libre. Se respetan los permisos de juego online de cada
   alumno, los cortes por actualización (docs/AULA.md) y los interruptores del profe.
8. **Enviar a un amigo.** Desde cualquier crucigrama terminado o el diario: «Enviar a…» a un amigo de la lista. Juega el mismo cuando
   quiera; al acabar, los dos ven el resultado del otro y pueden responder con un gesto predefinido. Sin texto libre. Con tope de
   envíos al día y caducidad.
9. **La solución no viaja al navegador** hasta que se acierta la palabra o se destapa la letra.
10. **Elección de juego.** Al entrar, «¿A qué jugamos hoy?» con una tarjeta por juego y lo pendiente de cada uno. Se puede cambiar de juego
    en cualquier momento desde el menú. Las invitaciones, códigos de sala o clase y enlaces directos no pasan por ella. **Un solo sitio para escribir códigos:** el código
    dice de qué juego es y lleva directo a su sala, se escriba desde el juego que se escriba. Los de clase llevan al modo clase del
    Trivial, el único que hay; dos salas abiertas de juegos distintos nunca comparten código. Nada de lo
    que hay hoy en el Trivial cambia de sitio ni necesita más toques que ahora, salvo esa pantalla. Queda preparado para más juegos.
11. **Panel del profe.** Interruptor «Crucigramas» para todo el juego y otro para su online, como los que ya hay. Usar los crucigramas en el modo
    clase o en los deberes queda para después: no se promete en pantalla.
12. **Aspecto.** Cada mapa tiene su propia ilustración, paleta y ambiente, y el camino de niveles se recorre dentro de ella. Tiene que verse a la
    altura del resto del juego en móvil (390×844), tableta y ordenador (1366×768), con «menos movimiento», letra grande y alto contraste.

## 6. Diseño

**Ya está hecho y probado** (no lo reescribas; si algo no te sirve, dilo): `shared/crosswords.js` (reglas), `tools/crosswords/bank.mjs` y
`build.mjs` (montaje), `server/lib/crosswordContent.js` y `server/services/crosswordContent.js` (contenido en memoria),
`server/lib/crosswordBoard.js` (tablero), migración `510_crosswords`, los tres eventos en `services/events.js`, los dos interruptores en
`CONTROL.switchableModes` con su fila en el panel, `core/games.js`, las rutas en `core/routes.js` con una pantalla provisional cada una,
`VIEWS_VERSION = '5'`, `lib/dbCopy.js` y `startTestServer({ crosswords: true })`.

Palabras de este documento: un **crucigrama** (`puzzle`) es lo montado, igual para todos; una **jugada** (`play`) es el tablero de un
jugador; una **fila** es una palabra; la **secreta**, la de la columna.

### 6.1 Montaje

```bash
cp <bancos>/*.json content/crosswords/           # los doce, ya revisados
node tools/crosswords/build.mjs                  # comprueba los bancos, monta y escribe content/crosswords.puzzles.json (unos 100 KB, 2 s)
node tools/crosswords/build.mjs --comprobar      # no escribe: ¿es lo que sale de los bancos?
node tools/crosswords/build.mjs --ver pirata-07 d-2027-01-15 o-2-031      # los pinta con su solución
node tools/crosswords/build.mjs --bancos <carpeta> --salida <archivo> [--de-prueba]     # con otros bancos; --de-prueba no exige doce ni 220
```

- **Mismo banco, mismo resultado, letra a letra** (azar con semilla). Lo montado solo nombra palabras; pistas, curiosidades y frases se leen del
  banco al arrancar. Por eso **corregir un texto casi nunca mueve un tablero**: solo si la pista nueva nombra otra palabra (`--comprobar` lo dice). Añadir, quitar o cambiar la `z` de una palabra, sí. En ambos casos se monta otra vez.
- **Identificadores**: `pirata-07` (mapa y nivel 1-20) · `d-2027-01-15` (diario) · `o-2-031` (en línea, nivel 2). `parsePuzzleId()`.
- **Tablero**: tantas filas como letras tiene la secreta; 11 columnas como mucho, 5 letras a cada lado de la columna (caben en 390 de ancho).
- **Mapas** (20 por mapa, cada secreta y cada palabra una sola vez en el mapa):

| Zona | Letras de la secreta (= filas) | Letras de las palabras | Edad de las palabras (`z`), con los bancos de verdad |
|---|---|---|---|
| 1 | 4-5 | 3-6 (7 máx.) | 100 % z 1. Nunca z 3 |
| 2 | 5-6 | 4-7 (8 máx.) | 73 % z 1, 27 % z 2 |
| 3 | 6-7 | 4-9 | 16 / 67 / 17 % |
| 4 | 7-9 | 5-10 | 15 / 28 / 57 % |

- **Diario**: 400 días desde el 2026-12-01 (hasta el 2028-01-04); al acabarse, la lista vuelve a empezar sola. De lunes a domingo, 5·5·6·6·6·7·8 filas (si
  no hay secreta de esa medida, la más parecida). Cada día es de un mapa, por turnos. Ninguna palabra vuelve antes de 60 días ni se repite ninguna secreta.
- **En línea**: 60 por nivel (1.º-2.º, 3.º-4.º, 5.º-6.º), sin repetir secreta en toda la reserva.
- **No destripan los mapas**: diario y en línea no usan ninguna secreta de los mapas ni ninguna entrada (mapa + palabra) que salga en ellos. Los doce bancos
  comparten 584 palabras, cada uno con su pista: la misma palabra con **la pista de otro banco** sí puede salir. Con «otra palabra» a secas no
  había bastantes (1768 distintas).
- **Un tablero no se destripa solo**: no van juntas dos palabras de la misma familia (PINTOR y PINTURA) ni una cuya pista o curiosidad diga otra del tablero o la secreta (la pista «donde metes
  una carta» no va con CARTA).
- **Qué se comprueba** (`checkBank` y `checkPuzzles`, que no se fían de quien montó): formato de §4, dibujos que existen, letras en su sitio, medidas,
  repetidas, familias, edades por zona, orden de menos a más, distancia entre diarios, y que el archivo es lo que sale de los bancos. Lo pasan
  `node tools/validate-packs.mjs` (sin ids) y `tests/unit/crucigramas-montaje.test.js`; sin ningún banco en `content/crosswords/`, se lo saltan.
- **Si cambia el banco con el juego publicado**: cada crucigrama lleva una huella (`rev`). Lo terminado sigue terminado; lo que estuviera a medias de uno
  que ha cambiado se empieza de nuevo (`renewed: true`). Se intenta no tocar `w` ni `z` después de publicar.
- **Dónde vive**: `content/`, que nunca se sirve. `public/` y `shared/` no llevan ni una palabra. Entra en la imagen de Docker sin tocar nada.

### 6.2 Reglas (`shared/crosswords.js`)

Las usan servidor y cliente; están todas ahí, con sus números. Resumen:

- **Letras**: `boardText('brújula') = 'BRUJULA'`; la Ñ es letra propia (una N no vale). `onlyLetters` limpia lo tecleado. `KEY_ROWS`: teclado con Ñ.
- **Comprobar**: solo con la fila completa. Bien → fila hecha. Mal → las letras buenas se quedan y las malas se borran. Lo ya destapado no se puede cambiar.
- **Secreta**: se puede adivinar cuando se quiera, 3 intentos por jugada; fallar no enseña nada. Al acertar se destapa su columna y se siguen las filas.
- **Ayudas**: objetos que se ganan y se gastan, **ninguna gratis** (§6.12): `letter` (Linterna: una letra), `column` (Llave: la de la columna secreta), `sweep`
  (Escoba: apaga 8 letras del teclado que no están; una vez por fila) y `word` (Susurro de Lumi: la fila entera).
- **Estrellas**: 3 con 2 ayudas o menos, 2 con hasta 5, 1 con más. Cada Susurro quita una. Nunca por tiempo.
- **Pista**: `clueLevel(curso, ajuste)`: fácil de 1.º a 3.º, de reto de 4.º a 6.º; ajuste `crosswordClues`: `auto` | `easy` | `hard`. El dibujo solo sale con la fácil.
  Con la de reto, la partida ofrece «Otra pista» (cambia el ajuste solo para esa jugada con `?pistas=easy`, §6.4): gratis y sin quitar estrella.
- **Se abre jugando**: 3 mapas abiertos desde el principio (barrio, campamento, atracciones); otro más cada 8 crucigramas de mapa terminados, sean de donde sean (el último,
  con 72). Una zona se abre con 4 de 5 de la anterior. Dentro de una zona abierta, los 5 están abiertos. El diario y los envíos no cuentan para abrir.

### 6.3 Datos

Migración `510_crosswords` (solo añade tablas; comentadas columna a columna en el archivo):

| Tabla | Clave | Qué guarda |
|---|---|---|
| `crossword_plays` | `(user_id, play)` | tablero a medias (`state`), mejor marca, lo ya cobrado (`paid`, `paid_stars`), diario a tiempo, último final (`result`) |
| `crossword_sends` | `id` | quién a quién, qué crucigrama, resultados, gestos, visto, caducidad |
| `crossword_helps` | `(user_id, kind)` | ayudas guardadas |
| `crossword_help_log` | `(user_id, source, ref)` | de dónde ha salido cada una: no paga dos veces y lleva los topes del día |
| `crossword_saved_rooms` | `id` | salas en línea mientras el servidor está apagado |

- `play`: `pirata-07`, `d-2027-01-15` o `s-123` (uno enviado; `puzzle` dice cuál es). **Un diario enviado se juega en su `d-…`**, no en `s-…`.
- **Cuándo se guarda**: en cada comprobación, ayuda o intento de secreta, en la misma transacción que cobra. Lo que se está tecleando no se guarda. Por eso
  **continuar en otro ordenador** es abrir la misma jugada: no hay sesión de partida, ni caducidad, ni «ya tienes una partida en marcha»; caben varias a medias.
- El `state` es el `Board` de `lib/crosswordBoard.js`: solo lo destapado, sin solución. Antes de usarlo, `boardFits(puzzle, board)`.
- **Contadores** (`user_counters`, con `activity.incrCounter/maxCounter`), siempre con prefijo `cw:`: `cw:done` (de mapa, por primera vez), `cw:stars`, `cw:maps`, `cw:secrets`, `cw:clean`
  (terminados sin ninguna ayuda), `cw:daily_best` (mejor racha), `cw:online`, `cw:wins`, `cw:duo`, `cw:sent_done` (enviados que el amigo ha terminado).
- **No se usa** `activity.recordAnswer`, `recordGame`, `game_history`, `answer_stats` ni la clasificación semanal: son del Trivial y del informe del profe.
- **Borrar una cuenta**: todo cae con `ON DELETE CASCADE`; un envío desaparece también para el otro. La descarga de datos lee el esquema sola y ya las incluye.
  `releaseLiveState` (`accountData.js`) tiene que llamar además a `ctx.services.crosswordRooms?.forgetUser(id)`.
- **Copias**: las dos primeras tablas van; `crossword_saved_rooms` se vacía (`emptySavedRooms`, hecho).
- **Volver a la versión publicada**: probado con una base con jugadas, envíos, logro, contador, ajuste e interruptores nuevos. Arranca, entra, sirve misiones y logros, borra
  cuentas sin dejar restos, y al volver aquí sigue todo. Solo se pierde lo que esa versión no conoce al guardar **el panel** (los dos interruptores vuelven a encendidos).

### 6.4 API HTTP (`/api/crosswords`)

Con sesión. Errores con el formato de siempre. Sin contenido en el servidor, todo responde 404 `not_found`.

| Método y ruta | Qué hace |
|---|---|
| `GET /` | resumen: inicio de Crucigramas y mapas |
| `GET /maps/:map` | los 20 niveles de un mapa |
| `GET /daily?month=2027-01` | calendario del mes (sin `month`, el de hoy) y racha |
| `POST /plays` | abre una jugada: `{ "play": "pirata-07", "again"?: true }` |
| `GET /plays/:play` | la misma vista, sin crearla (404 si no existe) |
| `POST /plays/:play/word` | `{ "row": 1, "word": "cebra" }` |
| `POST /plays/:play/help` | `{ "kind": "letter", "row": 1, "cell"?: 3, "seen": 2 }` |
| `POST /plays/:play/secret` | `{ "word": "paseo" }` |

`GET /` →
```json
{ "clues": "easy", "done": 23, "stars": 61,
  "daily": { "play": "d-2027-01-15", "day": "2027-01-15", "map": "puerto", "status": "todo", "stars": 0, "streak": { "current": 4, "best": 9 }, "nextChestIn": 3 },
  "resume": { "play": "pirata-07", "kind": "map", "map": "pirata", "n": 7, "rowsDone": 3, "rows": 6 },
  "maps": [ { "id": "barrio", "order": 1, "open": true, "missing": 0, "done": 12, "stars": 31, "zones": [ { "zone": 1, "open": true, "done": 5 }, "…4" ] },
            { "id": "hotel", "order": 6, "open": false, "missing": 1, "done": 0, "stars": 0, "zones": [] } ],
  "sends": 2, "online": { "on": true, "canRooms": true, "canQuick": true } }
```
`status`: `todo` | `started` | `done`. `missing`: crucigramas que faltan para abrir ese mapa. `resume`: lo último a medias, o `null`. `sends`: envíos por ver o por jugar.

`GET /maps/pirata` → `{ "map": { …como arriba… }, "levels": [ { "play": "pirata-01", "n": 1, "zone": 1, "rows": 5, "open": true, "stars": 3, "started": false }, …20 ] }`. **Sin** la secreta, ni terminada: los niveles no la llevan.

`GET /daily` → `{ "today": "2027-01-15", "month": "2027-01", "prev": "2026-12", "next": null, "streak": { "current": 4, "best": 9 }, "days": [ { "day": "2027-01-01", "play": "d-2027-01-01", "map": "hotel", "stars": 2, "onTime": true, "started": false }, … ] }`.
Solo días desde el primero hasta hoy; uno futuro da 403 `locked` `{ reason: 'not_yet' }`. Los atrasados se juegan y pagan como uno normal, sin racha ni las 60 monedas.

**Vista de una jugada** (`PlayView`; la devuelven las cinco últimas rutas):
```json
{ "play": "barrio-01", "puzzle": "barrio-01", "kind": "map", "map": "barrio", "zone": 1, "n": 1, "day": null, "clues": "easy", "renewed": false,
  "board": { "cols": 9, "col": 4,
    "rows": [
      { "i": 0, "start": 4, "len": 5, "clue": "Pasea con correa y levanta la pata en los árboles", "image": { "src": "/img/q/0a1b2c3d4e5f.svg", "alt": "Dibujo de la pista", "w": 400, "h": 400 },
        "cells": ["P","E","R","R","O"], "done": true, "by": "me", "tries": 0, "removed": [], "word": "PERRO", "fact": "El dibujo de la nariz de cada perro es único, como tu huella del dedo." },
      { "i": 1, "start": 0, "len": 5, "clue": "Animal a rayas: el paso de peatones se llama como él", "image": null,
        "cells": ["C",null,"B","R","A"], "done": false, "by": null, "tries": 1, "removed": ["H","I","J","L","M","X","Y","Z"], "word": null, "fact": null } ],
    "secret": { "len": 5, "letters": ["P","A",null,null,null], "known": false, "guessed": false, "by": null, "triesLeft": 3, "hidden": 3, "word": null, "phrase": null },
    "helps": 1, "told": 0, "stars": 3, "done": false },
  "bag": { "letter": 2, "column": 0, "sweep": 1, "word": 0 }, "secretPrize": 6, "coins": 340,
  "best": { "stars": 0, "timesDone": 0 }, "sent": null, "last": null }
```
- `start`: columna donde empieza la fila. `by`: `me`, `lumi` o `help`; `null` sin terminar. `stars`: las que saldrían si terminara así. `bag`: las ayudas que le quedan guardadas (`board.helps` son las gastadas en este).
- `sent`: si es de un amigo, `{ "id": 123, "from": { …público… } }`. `last`: el último `finished` (sin volver a pagar), si `board.done`.
- `?pistas=easy|hard` en cualquiera de las cinco cambia la pista de esa respuesta sin tocar Ajustes.

**Respuesta de `word`, `help` y `secret`**: la vista más `"outcome": { "type": "word", "status": "right", "row": 1, "cell": null }` y `"finished": null`. `status`:

| `type` | `status` |
|---|---|
| `word` | `right` · `wrong` · `done` (ya estaba) · `length` (faltan o sobran letras: no cuenta) |
| `help` | `used` (con `cell`) · `done` · `useless` · `stale` (ver abajo): ninguna de estas tres gasta |
| `secret` | `right` · `wrong` · `known` · `spent` (sin intentos) · `length` |

**Repetir sin querer**: todas valen para reintentar si se pierde la respuesta. `word` y `secret` sobre algo hecho devuelven `done`/`known` con la vista al día. `help` lleva
`seen` = `board.helps + board.told` que veía el cliente; si no es el de ahora, no hace nada y responde `stale`: nunca gasta dos. Si la respuesta perdida era la última,
la vista trae `last`, con los premios que se dieron.

**Al terminar** (última fila), `finished`:
```json
{ "stars": 3, "newStars": 3, "rows": 5, "own": 5, "helps": 1, "told": 0, "guessed": true, "first": true,
  "parts": { "rows": 10, "stars": 30, "secret": 6, "daily": 0, "sent": 0 }, "coinsCapped": false,
  "helpsWon": [ { "source": "bar", "lot": { "letter": 1 } } ], "bar": { "at": 0, "every": 3, "next": "sweep" },
  "zoneDone": false, "mapDone": false, "openedZone": null, "openedMaps": ["pirata"], "daily": null, "sent": null, "next": "barrio-02",
  "rewards": { …Rewards… }, "wallet": { …Wallet… } }
```
`daily`: `{ "onTime": true, "streak": 7, "chest": "silver" }`. `sent`: `[{ "id": 123, "from": {…}, "result": { "stars": 2, "helps": 3, "told": 0, "guessed": false } }]` (un diario puede contestar a varios). `next`: el siguiente abierto y sin
terminar del mapa. `Rewards` y `Wallet`, los de docs/API.md: con ellos funciona `showRewards`.

**`POST /plays`**: crea la jugada o devuelve la que hay. Terminada, devuelve el final; con `again: true`, tablero nuevo conservando la marca. `again` con una a medias se ignora: no hay
«empezar de cero» para volver con lo ya destapado.

| Error | Cuándo |
|---|---|
| 403 `locked` `{ reason: 'mode_off', mode: 'crosswords' }` | el profe lo ha apagado. **Solo** en `POST /plays` y en los `GET` de resumen; lo ya abierto se puede terminar, como en el Trivial |
| 403 `locked` `{ reason: 'map' \| 'zone' \| 'not_yet', missing }` | aún no está abierto |
| 404 `not_found` | no existe ese crucigrama, jugada o envío (o ha caducado) |
| 400 `no_help` | no le queda ninguna de esa clase. La pantalla enseña «Cómo conseguir más» |
| 400 `not_enough_coins` | al comprar una ayuda en la tienda |
| 400 `validation` | `row`, `cell`, `kind` o `word` que no valen (`word`: texto de 1 a 24) |
| 429 `rate_limited` | por minuto y jugador: 90 `word`, 40 `help`, 10 `secret`, 60 `POST /plays` |

**La solución no viaja**: todo sale por `boardView()`. Fuera de ahí, nada de `key`, `w` ni la referencia `dibujo:…` (dice la palabra); la imagen va por `images.fields({ img, alt: 'Dibujo de la pista' }).image`, cuyo
archivo no lleva el nombre. El registro del servidor tampoco escribe soluciones. Un test recorre los 240 + diarios y busca cada palabra en su vista sin empezar.

**Terminar, paso a paso** (una `ctx.tx`): 1) `crosswordPrize(...)` con lo que diga la fila; 2) `rewards.grant({ coins: gameCoins, xp }, { reason: 'crossword', gameCoins: true })` y, si hay, `grant({ coins: bonusCoins }, { reason: 'crossword_daily' })`;
3) zona y mapa terminados por primera vez, y el cofre de la racha, con `grant`; 4) guardar marca, `paid`, `paid_stars`, `result`, `state = NULL`; 5) contadores y ayudas ganadas (§6.12); 6) `events.emit('crossword_done', …)`; 7) avisar a los envíos (§6.7);
8) `mergeRewards` de todo. «Terminado» para abrir zonas y mapas es `stars ≥ 1`, aunque se usara el Susurro.

**`GET /api/me` → `notices.crosswords`** (`registry.addMeNotice`): `null` si no hay contenido; si lo hay, `{ "daily": "todo", "streak": 4, "sends": 2 }`. El cliente sabe por él que el juego existe.

### 6.5 Economía

Medido con las constantes del código y tiempos **supuestos** (leer, pensar, teclear, animaciones, un 22-30 % de filas falladas; simulación aparte, con los tableros montados con los bancos de verdad). Monedas/min · XP/min, primera vez:

| | 1.º-2.º | 3.º-4.º | 5.º-6.º |
|---|---|---|---|
| Trivial · Partida rápida (se puede repetir siempre) | 10,8 · 42 | 17,7 · 60 | 22,3 · 83 |
| Trivial · Campaña, primera vez | 19,3 · 43 | 25,5 · 61 | 29,8 · 83 |
| Crucigramas · zona 1 | 21,3 · 48 | 24,3 · 54 | 26,4 · 59 |
| Crucigramas · zona 2 | 20,4 · 52 | 23,6 · 60 | 26,1 · 66 |
| Crucigramas · zona 3 | 16,9 · 49 | 24,1 · 68 | 26,9 · 76 |
| Crucigramas · zona 4 | 17,3 · 55 | 25,0 · 77 | 28,2 · 86 |
| Crucigrama del día | 24,4 · 50 | 28,3 · 58 | 31,5 · 64 |

- **Cada crucigrama paga una vez.** Filas propias 2/3/4/5 monedas y 14/17/21/25 XP por zona; terminar, 20 XP; cada estrella nueva, 10 monedas; adivinar la secreta, 2 por letra tapada (12 máx.).
  Repetir solo paga estrellas nuevas. Con menos de la mitad de filas propias no paga nada, y queda por cobrar para cuando se repita.
- Zona terminada, 25 monedas; mapa terminado, 100 monedas, 3 gemas y cofre de plata (como el jefe de un planeta). Un mapa entero con todo: 1257 monedas y 2866 XP.
- Diario en su día: 60 monedas fijas (como el Reto diario) más su XP. Cada 7 días seguidos, cofre de plata.
- **Topes**: todo menos las 60 del diario y los premios de zona, mapa y cofre entra en el tope común de 1500 monedas al día por jugar (`gameCoins: true`).
- **Envíos**: quien recibe cobra 10 monedas y 40 XP, solo por los 3 primeros del día y solo si no lo había terminado ya en su mapa; quien envía, nada. **En línea**: §6.6.
- **Racha diaria común**: la del juego cuenta **entrar** (`users.registerLoginDay`), no jugar a algo. Vale para los dos juegos sin tocar nada. La del diario es aparte.

**Misiones** (`server/data/missions.js`; premios como las que hay). `requires: { crosswords: true }`:

| id | grupo | misión | premio | evento |
|---|---|---|---|---|
| `d-cruci-hechos-2` | `cruci-hacer` | Termina 2 crucigramas | 50 · 40 xp | `crossword_done`, `first` |
| `d-cruci-estrellas-5` | `cruci-hacer` | Gana 5 estrellas en crucigramas | 50 · 40 | `newStars` |
| `d-cruci-filas-12` | `cruci-palabras` | Acierta 12 palabras de crucigrama | 40 · 30 | `own` si `first` |
| `d-cruci-diario` | `cruci-reto` | Completa el crucigrama del día | 50 · 30 | `onTime` |
| `d-cruci-secreta-1` | `cruci-reto` | Adivina una palabra secreta antes de tiempo | 50 · 40 | `guessed` y `first` |
| `w-cruci-hechos-10` | `cruci-hacer` | Termina 10 crucigramas | 200 · 100 · 2 gemas | `first` |
| `w-cruci-filas-60` | `cruci-palabras` | Acierta 60 palabras de crucigrama | 200 · 100 · 2 | `own` si `first` |
| `w-cruci-diario-4` | `cruci-reto` | Completa el crucigrama del día 4 días | 250 · 120 · 3 | distintos días, `days: 4` |

Reparto (`profileOf` añade `crosswords`): `0` si no ha terminado ninguno en 7 días o están apagados → no le tocan; `1` si juega a los dos → **una** de las tres de cada periodo; `3` si en 7 días no tiene partidas en
`game_history` → las tres. Quien solo juega al Trivial no nota nada. Los ids nuevos van al final de las listas y el reparto de siempre no cambia de semilla. `isPlayingFor` no hace falta: una jugada no caduca.
Si se apagan, `replaceImpossible` las cambia como a las demás.

**Logros** (`server/data/achievements.js`, categoría nueva `{ id: 'crucigramas', name: 'Crucigramas', icon: '🧩' }`, tras `modos`); `metric` = contador, salvo donde se dice:

| id | nombre | objetivos | monedas (gemas) |
|---|---|---|---|
| `cruci-primero` | Primera palabra secreta | 1 (`cw:done`) | 20 |
| `cruci-hechos` | Coleccionista de palabras | 10 / 60 / 200 (`cw:done`) | 60 / 200 (2) / 500 (6) |
| `cruci-estrellas` | Cielo de letras | 30 / 180 / 600 (`cw:stars`) | 60 / 200 (2) / 500 (6) |
| `cruci-mapas` | Trotamapas | 1 / 4 / 12 (`cw:maps`) | 100 (1) / 250 (3) / 800 (10) |
| `cruci-secretas` | Adivina, adivinanza | 5 / 25 / 100 (`cw:secrets`) | 50 / 150 (1) / 400 (4) |
| `cruci-sin-ayuda` | Yo solo | 5 / 30 / 100 (`cw:clean`) | 50 / 150 (1) / 400 (4) |
| `cruci-diario` | Cita diaria | 3 / 7 / 30 (`cw:daily_best`) | 50 / 150 (1) / 500 (6) |
| `cruci-online` | Letras en compañía | 1 / 10 / 50 (`cw:online`) | 30 / 120 (1) / 300 (3) |
| `cruci-duo` | Mano a mano | 5 (`cw:duo`) | 80 |
| `cruci-enviar` | Cartero de palabras | 1 / 10 / 40 (`cw:sent_done`) | 30 / 120 (1) / 300 (3) |

### 6.6 En línea

**Un motor nuevo al lado del de preguntas**, no dentro: el de ahora (`realtime/lib/engine.js`) va por preguntas, rondas y revelaciones, y es el que usan las clases. Se comparten la pasarela, la identidad (`u<id>`), los
permisos, el formato de los códigos, los tiempos, la presencia y los gestos (`EMOTES`, `QUICK_PHRASES`). **Solo cuentas**: aquí no hay invitados.

`server/realtime/crosswords.js` (registra los mensajes y deja el servicio en `ctx.services.crosswordRooms`) y `server/realtime/crosswords-lib/{hub,engine,views,restart,queue,invites}.js`. Ojo: se carga **antes** que `online.js` (orden alfabético); `ctx.services.online` se mira al usarlo.

**Modos**. *Carrera* (`race`, 2-6): el mismo crucigrama, cada uno en su tablero; se ve cuántas filas lleva cada uno, no sus letras. *A dúo* (`duo`, 2): un tablero para los dos; lo que uno acierta lo ven ambos, y se ve qué fila mira el otro
(no lo que teclea). Cada uno lee la pista de **su** nivel. *Buscar rival*: carrera de 2, sin sala previa. Ayudas contadas e iguales para todos: 3 por jugador en carrera, 4 entre los dos a dúo; no gastan las guardadas y no hay Susurro.

**Fases**: `lobby` → `countdown` (3 s) → `playing` → `finished` (10 min para «Otra»; 90 s en la rápida) y `paused` tras una actualización. Empieza el anfitrión con 2 o más conectados y listos.

- **Fin de la carrera**: han terminado todos los conectados, o pasan 60 s desde el primero en terminar (`lastCallAt`), o 8 min. A dúo: tablero completo o 15 min. **Orden**: terminados, por hora; después, por filas; a igualdad, quien llegó antes a ellas.
- **Crucigrama**: al azar del nivel de la sala, sin repetir los últimos 20 de la sala ni los últimos 20 de cada jugador (`users.getData(id, 'cw:recent')`). Nivel de la rápida: el menor de los dos cursos.
- **Desconexión**: 45 s (`reconnectGraceMs`) con el sitio y el tablero guardados; la carrera no se para. Después, `left`. Si solo queda uno, puede terminar.
- **Abandono**: salir a media carrera cuenta como participar solo si llegaba al mínimo; no gana. Si el rival se va, quien queda gana **si** el rival llegó a 2 filas; si no, la partida acaba como `abandoned` y paga la XP de sus filas.
- **Premio** (al acabar, una vez por jugador, en `ctx.tx`): XP `onlineRowXp` por fila propia; con al menos la mitad de las filas (a dúo, un cuarto), además `onlinePlay` monedas y 20 XP; ganar la carrera, `onlineWin`.
  Todo con `gameCoins: true`. Sin trofeos ni ligas. Emite `crossword_online` y suma `cw:online`, `cw:wins`, `cw:duo`.
- **Permisos**: `off` → nada; `private-only` → salas sí, buscar rival no. Usa `services.online.freshUser(conn)` y `assertAllowed(user, 'room' | 'quick')`. Al cambiar en caliente, como en el Trivial (`permissionChanged`).
- **Profe**: hacen falta `crosswords` **y** `crosswords-online` (`control.assertMode`). Al apagarse se vacía la cola y se cierran las salas en espera (`mode_off`); lo que se está jugando termina.
- **Un solo asiento por jugador** entre los dos juegos: antes de sentar, cada hub pide al otro que suelte el suyo; si está jugando, `already_in_room`.
- **Actualización** (docs/AULA.md): al apagar, `server_restarting` (ya lo manda la pasarela) y cada sala a `crossword_saved_rooms`: id del crucigrama, tableros, asientos, lo que quedaba. Al arrancar, `recover()` antes de escuchar, en `paused`; sigue con todos dentro o a los
  30 s con los que haya, alargando `endsAt`. Se borran en la misma transacción; con más de 15 min o el crucigrama cambiado, se dan por perdidas.

**Códigos: un solo sitio** (§5.10). Mismo formato de 5 (`ROOM`), generados sin chocar: cada hub mira también las salas del otro. `GET /api/online/rooms/:code?juegos=1` encuentra las dos y añade
`"game": "trivia" | "crosswords"`; en `#/unirse`, `crosswords` lleva a `#/crucigramas/sala/:code`. **Sin** `?juegos=1` (una pestaña anterior), una de crucigramas da 409 `client_outdated`: la pantalla vieja enseña ese mensaje, que pide recargar. Para una de crucigramas:
los mismos campos de `hub.roomInfo`:
`{ "code": "K7PQM", "game": "crosswords", "mode": "race", "phase": "lobby", "title": null, "hostName": "Noa", "players": 3, "maxPlayers": 6, "guestsAllowed": false, "joinable": true, "reason": null }`.
Los de 6 siguen yendo a `#/mis-clases/unirse`. `room_join` con un código de crucigramas da `room_not_found`.

**Mensajes del cliente** (todos con `rid` opcional, que vuelve en la respuesta o en `error`):

| `t` | datos | respuesta |
|---|---|---|
| `cw_session_get` | | `cw_session` |
| `cw_queue_join` / `cw_queue_leave` | | `cw_queue` |
| `cw_room_create` | `{ mode: 'race'\|'duo', level: 1-3 }` | `cw_room` |
| `cw_room_join` | `{ code }` | `cw_room` |
| `cw_room_resume` | | `cw_room` |
| `cw_room_leave` | | `cw_room_left` |
| `cw_room_config` | `{ mode?, level? }` (anfitrión, en espera) | `cw_room` a todos |
| `cw_ready` | `{ ready }` | `cw_room` |
| `cw_start` / `cw_again` | (anfitrión) | `cw_room` |
| `cw_kick` | `{ playerId }` | `cw_room` |
| `cw_invite` | `{ userId }` | `cw_invite_sent` |
| `cw_invite_reply` | `{ inviteId, accept }` | `cw_room` si acepta |
| `cw_word` | `{ row, word }` | `cw_board` |
| `cw_help` | `{ kind: 'letter'\|'column'\|'sweep', row, cell?, seen }` | `cw_board` |
| `cw_secret` | `{ word }` | `cw_board` |
| `cw_focus` | `{ row }` (solo a dúo, sin respuesta) | `cw_focus` al otro |
| `cw_emote` | `{ kind: 'emote'\|'phrase', i }` | `cw_emote` a todos |

**Mensajes del servidor**:
```json
{ "t": "cw_session", "now": 1768471200000, "canRooms": true, "canQuick": true, "on": true, "room": { "code": "K7PQM", "phase": "playing" }, "queue": null, "invites": [] }
{ "t": "cw_queue", "status": "waiting", "since": 1768471200000 }                      status: waiting | matched (code) | left (reason)
{ "t": "cw_room", "now": 1768471200000,
  "room": { "code": "K7PQM", "game": "crosswords", "mode": "race", "quick": false, "level": 2, "phase": "playing", "hostId": "p1", "map": "puerto", "rows": 6,
            "startsAt": 1768471200000, "endsAt": 1768471680000, "lastCallAt": null,
            "players": [ { "id": "p1", "userId": 7, "name": "Noa", "avatar": "lumi", "frame": "basico", "level": 12, "ready": true, "connected": true, "left": false, "rows": 3, "secret": false, "finishedAt": null } ],
            "result": null },
  "you": { "id": "p1", "isHost": true, "clues": "hard", "board": { …board de §6.4… }, "helpsLeft": 2 } }
{ "t": "cw_board", "rid": "c12", "by": "p1", "outcome": { "type": "word", "status": "right", "row": 2, "cell": null }, "board": { … }, "helpsLeft": 2 }
{ "t": "cw_progress", "playerId": "p2", "rows": 4, "secret": true, "finishedAt": null, "lastCallAt": null }      a los demás, en carrera
{ "t": "cw_focus", "playerId": "p2", "row": 3 }
{ "t": "cw_emote", "playerId": "p2", "kind": "emote", "i": 0 }
{ "t": "cw_room_left", "code": "K7PQM", "reason": "left" }          left | kicked | not_allowed | mode_off | idle | timeout | replaced | server_closing
{ "t": "cw_invite", "invite": { "id": "9f…", "code": "K7PQM", "mode": "duo", "from": { … }, "expiresAt": 1768471260000 } }
```
- `board` es `null` hasta `playing`. `by` en las filas es el `id` del jugador (`p1`), así que a dúo se sabe quién acertó cada una. A dúo, `cw_board` llega a los dos, cada uno con **sus** pistas.
- `result` al acabar: `{ "ended": "finished" | "time" | "abandoned", "ranking": [ { "playerId", "place", "rows", "finishedAt", "won", "left" } ], "secret": "TESORO", "words": ["…"] }`; en `you`, `rewards` y `wallet` propios. Solo entonces viajan las soluciones.
- **Errores** `{ t: 'error', code, message, re, rid }`: `online_off`, `online_private_only`, `locked` (`mode_off`), `room_not_found`, `room_full`, `game_in_progress`, `already_in_room`, `not_in_room`, `not_host`, `wrong_phase`, `need_players`, `not_friends`, `invite_expired`, `validation`, `rate_limited`.
- **Límites**: crear 10/min, entrar 20/min (y 60 códigos fallados/min por IP, el mismo contador `rt-join-miss`), cola 20/min, invitar 12/min, gestos 5/10 s, `cw_word` 90/min, `cw_focus` 20/10 s (lo que sobra se descarta callando).

**Puentes en lo que ya hay** (lo único que se toca del juego de preguntas, siempre con `ctx.services.crosswordRooms?.`): `hub.js` → `newCode` (códigos del otro), `releaseSeat` partido en `releaseOwn(key)` (lo de ahora, sin el otro) y `releaseSeat` (los dos), `permissionChanged`;
`online.js` nada; `routes/online.js` → `?juegos=1`; `accountData.js` → `forgetUser`; `index.js` → `recover()` antes de escuchar y `serving()` después.

### 6.7 Enviar a un amigo

`/api/crosswords/sends` (router aparte; se monta antes que el otro). Interruptor: `crosswords`. Con el online del alumno en `off`, ni envía ni recibe.

| Método y ruta | Qué hace |
|---|---|
| `GET /` | `{ received: [Send], sent: [Send], leftToday: 8 }` |
| `POST /` | `{ "play": "pirata-07", "to": 42 }` → `{ send: Send, leftToday }` |
| `POST /:id/gesture` | `{ "i": 0 }` (`SEND_GESTURES`): uno por persona y envío, cuando ya ha terminado quien lo recibió |
| `POST /seen` | marca todo como visto |
| `DELETE /:id` | quien lo recibe lo descarta: se borra la fila, sin aviso |

```json
{ "id": 123, "play": "s-123", "puzzle": "pirata-07", "map": "pirata", "kind": "map", "n": 7, "day": null, "status": "pending", "mine": false,
  "friend": { …público… }, "results": { "from": null, "to": null }, "gestures": { "from": null, "to": null },
  "news": true, "createdAt": "2027-01-15T16:02:00.000Z", "expiresAt": "2027-01-22T16:02:00.000Z" }
```
- **Estados**: `pending` → `started` (tiene jugada) → `done`; o `expired` a los 7 días sin terminarlo (uno empezado, también). El resultado de quien envía **no se ve hasta terminarlo** (`results.from: null` para quien recibe): así no presiona. Con `done`, `{ "stars": 3, "helps": 1, "told": 0, "guessed": true }` en los dos.
- **Se puede enviar** cualquier jugada propia terminada (de mapa, diario, o una recibida: se reenvía el crucigrama). Quien lo recibe lo juega aunque no tenga abierto ese mapa; no cuenta para abrir nada ni da estrellas del mapa.
- **Topes**: 10 al día y 3 al mismo amigo (429 `rate_limited`, `reason: 'sends_day' | 'sends_friend'`); 20 sin terminar en su bandeja (`inbox_full`); el mismo otra vez al mismo, pendiente (`already_sent`); un diario que ya ha hecho (`already_played`). Estos tres y los siguientes van con el
  `code` `conflict` (409) y el motivo en `details.reason`:
  `not_friends`, `not_finished`, `friend_unavailable` y, con 403 `online_off`, si el que no puede es quien envía. En `friend_unavailable` su online está en `off`, y el mensaje no dice por qué.
- **Amigo borrado**: el envío desaparece (CASCADE). **Amigo quitado o bloqueado**: cada lectura mira `friends.areFriends`: lo pendiente deja de salir y no se puede abrir; lo terminado se ve sin gestos. No hace falta avisar a nadie ni saber cuál de las dos cosas pasó.
- **Limpieza**: al leer la lista, como mucho una vez al día por servidor: fuera lo caducado o terminado hace 14 días, con su `s-…`.
- **Avisos por WebSocket** (`gateway.sendToUser`): `cw_send_new`, `cw_send_done`, `cw_send_gesture`, con `{ id, from }`. Una pestaña anterior los ignora.

**Entre servicios** (`ctx.services.crosswordSends`; si no está cargado, el juego en solitario funciona igual: `?.`):
- `forPlay(userId, sendId)` → `{ id, puzzle, from }` o `null` (no es suyo, caducado, ya no son amigos). Lo pide `crosswords` al abrir `s-…`. Si `puzzle` es un diario, `crosswords` abre su `d-…`.
- `onDone(userId, { play, puzzle, result })` → `[{ id, from, result }]`: lo llama `crosswords` en la transacción de cada final; marca los envíos que contesta (el `s-…`, o todos los pendientes de ese diario) y avisa después de confirmar.
- `countNews(userId)` → número, para `notices.crosswords.sends`.
- Al revés, `ctx.services.crosswords.lastResult(userId, play)` → `{ puzzle, stars, helps, told, guessed }` o `null` si no lo ha terminado nunca, y `isDone(userId, puzzle)`.

### 6.8 Elegir juego

- **Registro**: `public/js/core/games.js` (hecho). Otro juego = una entrada, sus rutas con `game`, su interruptor y su `notices.<id>`. La pantalla, el menú y «Cambiar de juego» salen solos de ahí.
- **Ruta** `#/juegos`, a pantalla completa: «¿A qué jugamos hoy?», una tarjeta grande por juego con su dibujo, **lo pendiente** de cada uno (Trivial: recompensa y Reto diarios, deberes; Crucigramas: el del día, la racha, los envíos por ver) y el último marcado. Con teclado, flechas e Intro.
- **Cuándo sale** (`entryPath()`): al entrar con la contraseña, al registrarse (tras el código secreto) o recuperarla, y al abrir la aplicación con la sesión puesta y sin dirección (`#/`). `userHome` del router pasa a ser una función.
- **Cuándo no**: con `volver`, un código pendiente, una invitación o cualquier dirección concreta (también `#/inicio`: **sigue siendo el Inicio del Trivial**), al recargar, y si solo hay un juego (apagado por el profe, sin contenido): directo a su inicio. Los invitados con código no la ven nunca.
- **Tutorial**: el de ahora es del Trivial. Tras registrarse se va a `#/juegos`; la tarjeta del Trivial lleva a `#/tutorial` si no lo ha hecho, y de ahí a `#/inicio`. La primera vez en Crucigramas, tres pasos de Lumi sobre `barrio-01` (los pone la partida).
- **Cambiar de juego**: siempre a la vista en las pantallas con menú: en ordenador, un botón con ese texto al pie del menú lateral; en móvil, un icono en la barra de arriba (`aria-label` «Cambiar de juego»). Lleva a `#/juegos`. Con un solo juego, no sale. En partida no está: antes se sale.
- **Menú de cada juego**: `chrome` monta el de `currentGame().nav` y lo cambia al pasar de uno a otro. Trivial, el de siempre. Crucigramas: Inicio, Mapas, Diario, Online, Tienda, Perfil. El logo lleva a `gameHome()`. Los ids comunes (`inicio`, `online`, `tienda`, `perfil`) son iguales: las rutas compartidas marcan bien en los dos.
- **De quién es cada ruta**: `app.js` llama a `setGame(route.game)`. Llevan `game: 'trivia'`: inicio, jugar, jugar/:mode, aventura, planeta, online, online/cola, clasificaciones, paquetes, repaso, reto-diario, partida, resultados, sala, clase, tutorial y mis-clases. **Compartidas** (sin `game`): tienda, colección, cofres,
  ruleta, recompensa diaria, misiones, logros, niveles, amigos, perfil, estadísticas, ajustes, ayuda, privacidad, adultos, panel, unirse. `setGame` no deja entrar en uno apagado: `currentGame()` cae en el Trivial.
- **«Atrás» en lo compartido**: `router.back('/inicio')` usa `gameHome()` cuando no hay historial. Es una línea en `router.js` y vale para todas; no se tocan las pantallas.
- **Globos del menú** (`installNavBadges`): en Crucigramas, `inicio` = misiones + cofres + recompensa diaria; `diario` = 1 si está por hacer; `online` = envíos + solicitudes de amistad; `perfil` = logros. En el Trivial, igual que ahora.
- **Si el profe lo apaga** con alguien dentro: aviso «Tu profe ha apagado los crucigramas» y a `#/inicio`; lo que está en juego se termina.
- **Pestañas con la versión anterior**: `VIEWS_VERSION = '5'` (hecho). Al pedir cualquier pantalla ven «Hay una versión nueva del juego». Nunca llegan a estas rutas: su tabla no las tiene. Los mensajes `cw_…` los reenvían sin hacer nada. La foto (`vistas-version.json`) **la rehace el dueño del portal al final**: hasta entonces, el test
  «si una pantalla usa algo nuevo…» puede fallar en tu copia y no es cosa tuya. No importes nada nuevo desde `views/inicio/descanso.js` ni las demás piezas de docs/CLIENT.md §4.10 quater.

### 6.9 Pantallas de Crucigramas

El arte (doce mapas, estampas, paletas, por dónde va el camino) está en `public/js/art/crucigramas/`; lo documenta su autor. `applyMapPalette(el, map)` pone las variables `--cru-*`; el camino usa `mapInfo(map).points[n - 1]`.

**La pieza común es el tablero**, `public/js/ui/cruci-board.js` + `public/css/cruci-board.css`. La usan la partida y la sala:
```js
import { CrosswordBoard } from '/js/ui/cruci-board.js';
const b = CrosswordBoard(ctx, {
  view,                                   // el `board` de §6.4
  onWord: (row, word) => promesa,         // fila completa: quien la usa manda y luego llama a b.update(). Mientras, el tablero espera
  onSelect: (row) => {},                  // ha cambiado de fila
  players: { p1: { name, color } },       // en línea: de quién es cada fila (opcional)
  readOnly: false,
});
b.el                                      // tablero + pista (con «escuchar») + teclado, ya colocados para móvil y ordenador
b.update(view, outcome)                   // anima lo que ha cambiado y repinta. outcome: el de la respuesta, o null
b.selected                                // { row, cell } elegidos: para las ayudas
b.select(row)      b.setFocus('p2', row)  // elegir fila · marcar la del compañero (null la quita)
b.setBusy(true)    b.reveal(words)        // sin entrada · enseñar todo (al acabar una carrera)
```
Teclado en pantalla (nunca se abre el del móvil) y físico: letras, Ñ, borrar, flechas, tabulador entre filas, Intro. Lo tecleado vive en el componente: salir y volver lo pierde; lo comprobado, no. Tocar la secreta abre su intento. Cada casilla se anuncia («Fila 2, letra 3 de 5, vacía»); el estado no se dice solo con color.
Barra de ayudas, secreta y final son de cada pantalla.

**Enviar**: `openSendDialog(ctx, { play })` de `/js/online/cruci-send.js` (lo hace quien lleva los envíos). La partida lo pide con `import()` al pulsar.

### 6.10 Reparto entre los cuatro

| | **A · Servidor** | **B · Online y envíos** | **C · Partida y mapas** | **D · Portal, panel y común** |
|---|---|---|---|---|
| Hace | §6.4, §6.5 | §6.6, §6.7 | §6.9 | §6.8, ajustes, panel, textos |
| Archivos nuevos | `server/services/crosswords.js`, `server/routes/crosswords.js`, `tests/integration/crucigramas-{jugar,premios,secreto}.test.js` | `server/realtime/crosswords.js`, `server/realtime/crosswords-lib/`, `server/services/crosswordSends.js`, `server/routes/crosswordSends.js`, `public/js/online/cruci-{client,global,send}.js`, vistas `cruci-{online,cola,sala,envios}.js` con su carpeta y su CSS, `tests/integration/crucigramas-{online,envios,reinicio}.test.js` | `public/js/ui/cruci-board.js`, `public/css/cruci-board.css`, vistas `cruci-{inicio,mapas,mapa,diario,partida}.js` con su carpeta y su CSS, `public/js/audio/crucigramas.js` si hacen falta sonidos propios | `public/js/views/juegos.js`, `public/css/views/juegos.css`, `tests/unit/crucigramas-portal.test.js` |
| Toca de lo que hay | `server/data/{missions,achievements}.js`, `server/services/{missions,achievements}.js`, `users.js` (`crosswordClues` en `SETTINGS_SCHEMA`), `docs/API.md` (§23, también lo de B, que se lo deja escrito en `docs/CRUCIGRAMAS.md`) | los puentes de §6.6, `public/js/views/unirse.js` | nada | `core/{routes,router,games,settings}.js`, `app.js`, `ui/chrome.js`, `index.html`, `online/global.js`, `views/inicio/comun.js`, `entrar`, `recuperar`, `registro-codigo`, `tutorial`, `ajustes`, `ayuda`, `privacidad`, `logros`, `misiones`, `panel-profe`, `docs/{CLIENT,CONTROL,SPEC}.md`, la foto de versión |

- **`global.js` es de D**: añade **una** línea que carga `cruci-global.js` (de B: tarjeta de invitación, avisos `cw_send_…`); `busyPlaying()` cuenta también `cruci-partida` y `cruci-sala` en juego.
- **`shared/crosswords.js`, `lib/crossword*.js`, `tools/crosswords/`, migración y tests de `unit/crucigramas-{reglas,montaje,datos}`**: de nadie. Un fallo ahí se arregla con su test y se dice; un número de la economía no se cambia sin decirlo.
- **Para no esperarse**: A y B prueban con `startTestServer({ crosswords: true })` y `solutionOf(loadCrosswords(srv.config.CONTENT_DIR).get('pirata-01'))` (`tests/fixtures/crosswords.js`). C y B hacen sus pantallas con respuestas de mentira iguales a los ejemplos de aquí hasta que el servidor conteste: **los ejemplos mandan**.
  B usa el tablero de C por el contrato de §6.9; mientras no esté, uno mínimo suyo en su carpeta de pruebas. Para jugar con palabras de verdad: los bancos copiados y montados (§6.1).
- **Cada uno deja**: sus tests en verde, sus textos revisados y, en §7 de este documento, lo que haya cambiado respecto a esto.

### 6.11 Decisiones que no eran literales en el encargo

1. **«Otra palabra o la otra pista»** en los diarios se cumple con la entrada de otro banco, no dando a un niño la pista de la otra edad (a uno de 1.º le tocaría la difícil).
2. **La racha común** ya era por entrar al juego: no se ha tocado (§6.5).
3. **Susurro de Lumi** da la palabra entera; se gana como las demás (el dueño no quiere ayudas gratis). Esa fila no paga y quita una estrella.
4. **Fallar deja las letras buenas**, así que probando se puede sacar una palabra sin ayudas. Se acepta, y es la salida para quien no tiene ayudas: hay un límite por minuto y cada crucigrama paga una vez.
5. **Los envíos siguen con el online de crucigramas apagado por el profe** (no hay partida en directo ni texto); se apagan con «Crucigramas». Sí obedecen al permiso del alumno.
6. **Las palabras secretas de un mapa** se repiten entre mapas en unos pocos casos (AMISTAD, CANCIÓN…): son de bancos distintos y con su propia frase.
7. **Clasificación semanal**: no suma. Mezclaría puntos de dos juegos; si se quiere, será una propia.

### 6.12 Ayudas que se ganan (24-dic, decisión del dueño; **manda sobre cualquier resto que hable de ayudas gratis o a monedas en la partida**)

Reglas y números en `shared/crosswords.js`: `HELPS`, `HELP_RULES`, `HELP_SOURCES`, `barHelp`. Tablas `crossword_helps` y `crossword_help_log`.

| Fuente | Qué da | Cuándo | Quién lo hace |
|---|---|---|---|
| `welcome` | 2 Linternas, 1 Llave, 2 Escobas, 1 Susurro | al terminar el primer crucigrama, sea cual sea, una vez por cuenta | A |
| `bar` | la siguiente de la rueda | cada 3 crucigramas terminados por primera vez (mapa, diario o recibido); la barra se ve en el final y en el Inicio | A, C |
| `secret` | 1 Escoba | adivinarla con 2 letras o más sin destapar; 1 a la semana | A |
| `daily` / `streak` | 1 Linterna / 1 Susurro | el de hoy hecho hoy, el primero de la semana / cada 7 días seguidos | A |
| `map` | 1 Susurro | mapa entero, la primera vez (la zona da sus 25 monedas, sin ayuda) | A |
| `online` | 1 Escoba | partida que da premio; 1 a la semana | B |
| `sent` | 1 Linterna **a cada uno** | cuando el amigo termina el enviado; 1 a la semana por persona | B |
| `mission` | 1 Llave en `w-cruci-hechos-10`, además de su premio | al cobrarla | A |
| `achievement` | 1 Susurro en el último nivel de cada logro de crucigramas | al cobrarlo | A |
| `chest` | además de lo de siempre: plata 1, oro 2, al azar entre Linterna, Llave y Escoba | solo a quien haya terminado algún crucigrama, en el primer cofre de plata u oro de la semana; ni cambia ni quita lo que ya dan | A |
| `teacher` | de 1 a 5 de una clase, a uno o a toda la clase | «Mis clases», junto a las monedas, con los mismos motivos, aviso y tope diario propio (5 por alumno) | D |
| `shop` | 1, por `HELPS[k].price` monedas | 5 al día en total | A (ruta), C (ventana) |

- **Servicio** `ctx.services.crosswordHelps` (`server/services/crosswordHelps.js`, de A, **lo primero que hace**): `bag(userId)`, `spend(userId, kind)` (dentro de la `tx` de quien llama; lanza `no_help`),
  `grant(userId, source, ref, lot?)` → lote dado o `null` (ya pagado, o tope del día). Idempotente por `(user_id, source, ref)`. B y D lo llaman con `?.` hasta que esté.
- **Rutas**: `GET /api/crosswords/helps` → `{ "bag": {…}, "bar": { "at": 1, "every": 3, "next": "column" }, "buyLeft": 5, "ways": [ { "source": "daily", "lot": { "letter": 1 }, "done": false } ] }` ·
  `POST /api/crosswords/helps/buy` `{ "kind": "letter", "requestId": "…" }` → `{ "bag", "buyLeft", "wallet" }`. `GET /` y `PlayView` llevan `bag`.
- **Pantalla**: cada botón enseña **cuántas quedan**, no un precio. Con 0 no se apaga: abre «Cómo conseguir más», con las formas ordenadas de la más cercana a la más lejana («Termina 1 más y ganas una Escoba») y, al final, la tienda.
  Al ganar una, se ve volar al botón. `helpsArt` del tablero recibe hoy `prices`: C lo cambia a `counts`. Iconos propios de linterna, llave, escoba y Lumi.
- **Nadie atascado**: 4 de 5 abren la zona, siempre hay varios abiertos, se puede dejar a medias, «Otra pista» no cuesta ni quita estrella y al fallar quedan las letras buenas. A la tercera vez que falla una fila sin tener ayudas, Lumi propone «Otra pista» o dejarlo para luego.
- **Simulación (A)**: tres perfiles (1.º que gasta todas, medio, 6.º que apenas usa), con y sin online, tienda y amigos, 30 días. Tiene que salir de 0,4 a 0,7 ayudas ganadas por crucigrama en el jugador medio y nunca más de 2 días jugados sin ganar ninguna. Si no sale, se ajustan
  `HELP_SOURCES` y esta tabla, y se dice. **Hecha y ajustada**: ver §7.1.
- **Trampas a probar**: doble clic en la última ayuda, dos pestañas, repetir un crucigrama, enviarse cruzado entre dos cuentas, cambio de día, comprar dos veces con el mismo `requestId`.

## 7. Servidor en solitario: cómo ha quedado

`server/services/crosswords.js`, `crosswordHelps.js` y `server/routes/crosswords.js`. La referencia de la API está en docs/API.md §23. Aquí, lo que cambia o concreta §6.

### 7.1 Simulación de ayudas

Con los servicios de verdad y los tableros de prueba: 20 niños por perfil, 30 días, juegan 7 de cada 10. Los hábitos son **supuestos**. Con los números del diseño, el jugador medio ganaba 1,3 ayudas por crucigrama, así que se han recortado. Quedan:

| Perfil | Crucigramas al mes | Ganadas por crucigrama, solo | con online y amigos | Querría usar | Más días jugados sin ganar |
|---|---|---|---|---|---|
| 1.º, las gasta todas | 42-55 | 0,80 | 0,77 | 3,1 | 2 |
| Medio | 73-84 | 0,69 | 0,70 | 1,1 | 1 |
| 6.º, casi no usa | 111-118 | 0,60 | 0,61 | 0,2 | 0 |

- Cuentan la bienvenida (sin ella, el medio baja a 0,61-0,63) y las partidas online como crucigramas jugados. No cuentan las compradas.
- La tienda no cambia lo que se gana. El de 1.º compraría 66-70 al mes, unas 2 o 3 por día jugado: ahí van sus monedas.
- La barra se queda en 3 a propósito: con 4, 2 de 24 niños de 1.º pasaban tres días jugados sin ganar ninguna. Lo fija un test.
- `HELP_SOURCES` tiene ahora `perWeek` (de lunes a domingo). `grant` devuelve `null` al llegar al tope: quien llama no cambia nada.

### 7.2 Concreciones

- **`welcome`** llega con el primer final, no con el tutorial: así no hace falta otra petición ni se queda sin ella quien se lo salta. Marca `crosswordsIntroSeen` en `POST /api/me/flags`, para que el tutorial salga una vez.
- **Con el modo apagado**, `POST /plays` y los resúmenes dan 403, y comprar ayudas también. Lo empezado se sigue por `GET /plays/:play` y las acciones; `GET /helps` responde.
- **`parts`** lleva además `zone` y `map` (monedas). **`resume`** lleva `day`, y `GET /`, `bag` y `bar`.
- **`helpsWon`** reúne todas las ayudas de ese final, también las de logros y envíos. Por eso `finished.rewards` no lleva `helps`; en misiones y cofres, `rewards.helps` sí.
- **Tablero cambiado** (`renewed: true`): si lo que llega era para el tablero de antes, no se aplica y responde `length` (o `stale`, en una ayuda).
- **Zona y mapa** pagan la primera vez que se completan, aunque algún nivel se hiciera con Susurros.
- **Enviados**: no pagan ni mueven la barra si ese crucigrama ya estaba hecho en otra jugada.
- **Cofres**: `contents` puede traer `{ type: 'help', id, qty, name }`.
- **`cruci-enviar`** tiene tres niveles, como todos los logros con más de uno.
- **Para otros servicios**: `crosswordHelps.givenSince(userId, source, day?)` → `{ times, helps }`; `crosswords.records(userId)`, lo que sale en estadísticas y perfil.

## 8. Elegir juego y lo compartido: cómo ha quedado

La guía para quien programa está en docs/CLIENT.md §4.10 quinquies. Aquí, lo que cambia o concreta §6.8.

- **`#/juegos` lleva más que las tarjetas**: la partida a medias, los deberes y los accesos del profe van encima, y se abren con un toque. Lo que sale ahí no se repite en la tarjeta. «Tengo un código» y Ajustes (por donde se llega a la Zona de adultos), arriba.
- **Con un solo juego** no hay portal, ni «Cambiar de juego», ni menciones a crucigramas en ajustes, ayuda, panel ni premios.
- **Tutorial del Trivial**: solo a quien lo estrena. Quien ya jugaba y se lo saltó no lo encuentra en medio.
- **Globos del menú de Crucigramas**: `inicio` = misiones + cofres + premio de hoy + envíos por ver (los cuatro tienen su sitio en esa pantalla); `diario` = 1 si está por hacer; `perfil` = logros + solicitudes de amistad.
- **«Tus premios»** en el inicio de Crucigramas: premio de hoy, misiones, cofres y logros, a un toque, como en el del Trivial.
- **Estadísticas y perfil** enseñan las marcas de los dos juegos. Las de crucigramas, solo si ha jugado; en el perfil de otro, solo si es amigo (lo decide el servidor).
- **Ajustes**: «Pistas de los crucigramas» (las de mi curso, fáciles, de reto) = `crosswordClues`.
- **Ayudas que da el profe** (§6.12): docs/CONTROL.md §1.4 bis. Servicio `teacherHelps.js`, migración 520.
- **Los crucigramas no salen en el seguimiento del profe ni en los deberes**: ahí solo cuentan las preguntas.

## 9. Partida y mapas en el cliente: cómo ha quedado

Lo de aquí concreta §6.9; donde no se dice nada, vale §6.9.

**Archivos.** `ui/cruci-board.js` + `css/cruci-board.css` (el tablero, para la partida y la sala), `audio/crucigramas.js` (sonidos sintetizados),
`views/cruci-{inicio,mapas,mapa,diario,partida}.js` con sus hojas, y `views/cruci-partida/`: `comun.js` (hojas, datos recordados, títulos),
`textos.js` (sin página: lo prueba `tests/unit/crucigramas-pantallas.test.js`), `ayudas.js` (ventana «Cómo conseguir más» y tiendecita), `tutorial.js`, `final.js`.

**`CrosswordBoard(ctx, o)`**, además de lo de §6.9:
- Antes de crearlo, `await useBoardCss()`. `b.el` es `.cru-partida` y necesita un contenedor con alto.
- `header` y `helps` son nodos de quien lo usa; `b.setHelps(nodo)` cambia el hueco de las ayudas (al repasar uno hecho lleva «Ver el final»).
- `onWord` y `onSecret` devuelven una promesa y llaman a `b.update(board, outcome)`. Si `onWord` falla con `isNetwork`, `rate_limited` o un 5xx, la palabra se queda
  puesta y se reenvía sola (1,5 s, y el doble cada vez hasta 15 s; o al llegar `tg:online`). Lo tecleado mientras se comprueba una fila pasa a la siguiente si estaba bien.
- `drafts` y `onDraft(drafts)`: lo tecleado sin comprobar. La partida lo guarda en `sessionStorage` (`tg:cruci:b:<cuenta>:<jugada>`): recargar no lo pierde.
- `onOtherClue(fila)`: con `setClues('hard')`, o tras `b.offer(fila)`, sale «Otra pista». Cambia **solo esa fila** (texto y dibujo), con `GET …?pistas=`; el ajuste no se toca.
- `note(texto, { tono, ms })`, `reveal()`, `setBusy()`, `setPlayers()`, `setFocus(jugador, fila)`, `askSecret()`, `closeSecret()`, `refresh(view)` y `destroy()`.
- `keyRow(view, fila)`: a qué fila va la Llave. La de la fila elegida o, si su letra dorada ya se ve, la siguiente que falte. Sin esto, la segunda Llave respondía `useless`.

**Teclas.** Letras, Ñ y vocales con tilde o diéresis (valen como sin ella) · flechas · Borrar · Intro (comprobar, seguir) · Tab (siguiente fila; desde la última, a la pista y los
botones) · Inicio y Fin · espacio (escuchar la pista) · 1-4 ayudas · 5 «¡Ya la sé!» · Escape (cierra la secreta; si no, sale). En pantalla se escribe al apoyar el dedo. Ningún campo de
texto: el teclado del móvil no se abre.

**Ritmos.** Fila acertada: 0,9 s, o lo que cuesta leer la curiosidad (2,2 s + 85 ms por letra, 11 s como mucho; con la voz encendida, hasta que acaba), siempre con «Seguir». Escribir o Intro lo salta.

**Ayudas.** Se descuentan a la vista al tocarlas y vuelven si no salen. Las peticiones de una partida van de una en una y en orden.

**Final.** «Siguiente» (o «Otro mapa» al completar uno), «Volver al mapa», «Enviar a un amigo», «Ver el tablero» y, en uno ya hecho, «Jugar otra vez».

**Apagado por el profe.** El que estaba empezado se puede terminar; uno hecho se puede ver. Al acabar solo quedan «Volver» (al Trivial) y «Ver el tablero».

## 10. En línea y envíos: cómo ha quedado

Lo de aquí concreta §6.6 y §6.7; donde no se dice nada, valen ellos.

**Servidor.** `server/realtime/crosswords.js` (mensajes) y `server/realtime/crosswords-lib/`: `hub` (salas y asientos), `engine` (la partida), `queue`, `invites`, `restart`
(actualizaciones), `views` (lo que ve cada uno) y `timings`. Envíos: `server/services/crosswordSends.js` y `server/routes/crosswordSends.js`. Los tests aceleran con
`srv.services.crosswordRooms.setTimings(…)`; `tests/cruci-kit.js` pone los clientes de verdad.

**Salas**
- Quien **sale a media partida de una sala con código puede volver** con él mientras sigan jugando: su tablero se guarda. En la rápida, no. A dúo, si uno se va, el otro termina solo.
- Un corte no hace esperar a los demás los 45 s: pasados `disconnectHoldMs`, la carrera deja de contar con quien falta para acabar; su sitio sigue guardado hasta el final de los 45 s.
- **Sacar a alguien** (`cw_kick`), solo en la espera o tras el resultado. Quien ha sido sacado no vuelve a esa sala (`banned`).
- **Otra partida.** Rápida: revancha en cuanto los dos mandan `cw_ready` en `finished`. Con código: `cw_ready` en `finished` es «quiero otra», se ve en el resultado y sigue puesto cuando el anfitrión manda `cw_again`.
- **Actualización**: `cw_room.restart` = `{ back, expected, resumesAt }` mientras se espera a los demás; después, cuenta atrás y se sigue. Queda un mínimo de tiempo aunque estuviera a punto de acabar.

**Mensajes, además de §6.6**
- `cw_session`: `room` lleva `mode` y `here` (si es esta conexión la que ocupa el sitio).
- `cw_room`: en cada jugador, `focus` (a dúo); `restart`; `result.phrase` y, por jugador, `own` (las filas que ha sacado él); en `you`, `helpsWon`. En `paused`, `board` es `null`.
- `cw_board` y `cw_progress` llevan `endsAt` y `lastCallAt`: el primero que acaba acorta el reloj de todos.
- `cw_invite_result` `{ inviteId, userId, username, accepted }` a quien invitó. `cw_queue` con `left`: `left`, `replaced`, `not_allowed` o `mode_off`.
- `cw_room_left`, además: `timeout` y `replaced` (el sitio se ha abierto en otra pestaña). No hay `host_left`: el mando pasa a otro.
- Errores, además: `not_ready` (`players`), `no_help`, `banned`, `friend_offline`, `friend_unavailable`, `client_outdated`. `already_in_room` lleva `{ code, game }`; sin `game`, es una sala del Trivial.

**Envíos**
- Cada `Send` lleva también `rows` (el largo de las filas, para la miniatura) y `canGesture`. `GET /` añade `allowed`: `false` si un adulto ha apagado el online.
- `POST /seen` → `{ news }`; `DELETE /:id` → `{ deleted: true }`. `gesture_sent` si ya se había contestado. El tope diario se cuenta en `users.getData(id, 'cw:sends')`: borrar un envío no devuelve el hueco.
- `cw_send_done` lleva `helps` si quien envió gana una ayuda por ello.

**Pantallas.** `online/cruci-client.js` (`cruciRooms`: el estado de la sala, del que se cuelgan las pantallas), `online/cruci-global.js` (invitaciones y avisos en cualquier pantalla; esperan si hay una partida
delante), `online/cruci-send.js` (`openSendDialog`), `views/cruci-{online,cola,sala,envios}.js` y `views/cruci-sala/` (`espera`, `juego`, `final`, `comun`).
- **El reloj de la partida** se cambia con `setClock` (solo el texto, y solo si es otro): repintar un nodo del tablero varias veces por segundo obligaba a recalcular toda la hoja y bajaba la partida de unas 55 a unas 10 imágenes por segundo.
- **A dúo** se ven al momento las filas que saca el otro, con su color, y en cuál está (`focus`). Lo que aún está tecleando, no: si los dos resuelven la misma a la vez, vale la primera que llega y la otra se da por hecha.
- **`#/unirse`** encuentra las salas de los dos juegos. Quien no tiene cuenta ve que la necesita y vuelve con el código puesto.
- `FinalScreen.start()` se llama con la pantalla ya puesta: las letras de la palabra secreta miden hasta dónde vuelan.

## 11. Todo unido: cómo ha quedado

**Contenido.** Los doce bancos están en `content/crosswords/` y lo montado, en `content/crosswords.puzzles.json`: 240 crucigramas de mapa, 400 del día
(del 2026-12-01 al 2028-01-04) y 180 para jugar en línea. Tras cambiar un banco:

```bash
node tools/crosswords/build.mjs                # montar
node tools/crosswords/build.mjs --comprobar    # ¿lo montado es lo que sale de los bancos?
node tools/validate-packs.mjs                  # planetas y crucigramas
```

Un crucigrama a medias que cambie de palabras se empieza de nuevo. Antes de enero de 2028 hay que montar más días.

**Lo que se ha ajustado al jugarlo entero:**
- Si se adivina la secreta desde una fila ya hecha, el tablero pasa a la primera que falte (antes se quedaba en una donde no había nada que escribir).
- El final tapa del todo el tablero, y sus detalles van uno debajo de otro.
- **Avisos breves**: durante una partida nunca capturan un toque, salvo en su botón. En la sala salen arriba (jugando, bajo los corredores): abajo están los botones y el teclado.
- Si la secreta no trae frase propia, la postal enseña su pista fácil, con su punto final.
- En la carrera, los textos valen para niños y niñas: «¡Nadie ha acabado antes que tú!», «¡Has quedado en el puesto 3!».

## Arte

Todo está en `public/js/art/crucigramas/` y se ve en `/dev/crucigramas.html` (con datos inventados). Son piezas **sin estado del juego**: reciben los datos de §6.4 y §6.7 tal cual, avisan de los toques
y no llaman a ningún servidor. Solo SVG y CSS propios: ni fuentes ni imágenes de fuera, ningún filtro, ningún atributo `style` en el texto de un SVG (CSP).

**La idea**: el juego es el **álbum de viajes de Lumi**. Cada mapa es un sello; hacerlo entero le pone el matasellos; un crucigrama se envía como una postal; la palabra secreta llega con la postal del mapa.
Papel crema, verde petróleo y dorado para la palabra secreta, y siempre el dorado solo para ella y para «lo siguiente».

### Hojas de estilo
Se cargan con `useCss()`; además hace falta `/js/art/art.css`, como para cualquier dibujo.

| Constante | De | La necesitan |
|---|---|---|
| `CRU_MAPS_CSS` | `mapas.js` | cualquier escena o sello, y por tanto todas las demás |
| `CRU_ATLAS_CSS` | `atlas.js` | atlas, mapa y el matasellos de las postales |
| `CRU_BOARD_CSS` | `tablero.js` | tablero, pista, ayudas, teclado, palabra secreta, `.cru-chapa` |
| `CRU_DAILY_CSS` | `diario.js` | calendario, racha, postal de envío (pide también las tres anteriores) |
| `CRU_PORTAL_CSS` | `portal.js` | el portal (no usa las otras) |

### Mapas (`mapas.js`)
- `MAPS` (los doce, en orden) y `mapInfo(id)` → `{ id, name, zones: [4 nombres], c: { fondo, fondo2, bandeja, tono, toque }, points: [[x %, y %] × 20] }`. `points[n - 1]` es el centro del nivel `n`. `MAP_SIZE` → `{ w: 2400, h: 1240, levels: 20, zones: 4 }`.
- `applyMapPalette(el, map)`: pone en `el` `--cru-fondo`, `--cru-fondo2` (fondos oscuros), `--cru-bandeja` (madera del tablero), `--cru-tono` (fichas acertadas, con letra blanca) y `--cru-toque` (títulos y fila elegida). **En la partida se llama sobre `.cru-partida`**: sin eso sale la paleta común.
- `await mapSceneEl(id, { animated })`: la escena grande, decorativa. Los dibujos de cada mapa (`mapas/<id>.js`, 14-22 KB) se piden solo al usarlos. `await mapStampEl(id, { size, title })`: la ilustración pequeña (30 × 38) para sellos y tarjetas.
- Para tocar un dibujo: `kit.js` explica la caja de pintar y `puntos.js` por dónde va el camino.

### Dibujos pequeños (`iconos.js`)
`mapIconEl(id, { size, title })` · `helpIconEl(kind, …)` con `letter` (linterna), `column` (llave), `sweep` (escoba), `word` (susurro de Lumi), `secret`, `send` y `clue` (otra pista) · `lumiMapEl(id, opciones de lumiEl)`: Lumi con el gorro de ese mapa.

### Atlas y mapa (`atlas.js`)
- `atlasArt(maps, { current, onOpen(id) })`: `maps` de `GET /`. Va dentro de `div.cru-album`. Hecho = matasellos «COMPLETO»; por el que va = `current`, con Lumi y «Sigue aquí»; cerrado = hueco del sello con `missing`.
- `mapArt({ map, levels, zones, onOpen(n), animated })` → `{ el, current, center(n?, suave?), pop(n) }`: `levels` y `zones` de `GET /maps/:map`. Donde no cabe entero se desliza; se llama a `center()` al montarlo. `pop(n)` da un bote al nivel. Botones de 44 px o más.
- `mapTitleArt({ map, done, stars })` para la cabecera · `postmarkEl(texto, { size, color })`.

### Partida (`tablero.js`)
Colocación propuesta, ya hecha para móvil, móvil tumbado, tableta y ordenador (basta con este orden; `.cru-partida` ocupa el alto de su contenedor):
```html
<div class="cru-partida">  <!-- applyMapPalette(aquí, map) -->
  stageEl  <header class="cru-cabecera"> botón · <div class="cru-cabecera__titulo"> · .cru-chapa </header>  boardArt.el  clueArt.el  helpsArt.el  keyboardArt.el
</div>
```
- `stageEl(map, { zone })`: la escena quieta y velada, centrada en su zona.
- `boardArt(board, { row, cell, drafts, onPick(row, cell), players })` → `{ el, tray, update(board | null, { row, cell, drafts }), cellEl(row, cell), rightRow(row), wrongRow(row, cells), secretRects() }`. `board` es el de `PlayView`; `drafts[row]` es lo tecleado, con `null` en lo vacío. `rightRow` y `wrongRow` devuelven una promesa.
  Primero `update()` con la vista nueva y luego `rightRow()`. `CrosswordBoard` (§6.9) puede ser una capa encima de esto, `clueArt` y `keyboardArt`: el teclado físico, el foco y los avisos hablados son suyos.
- `tileEl(letra, estado, { size })`: `puesta`, `pista` (esquina doblada), `bien`, `lumi`, `mal` (letra tachada) y `secreta`. Ningún estado se distingue solo por el color.
- `clueArt({ row, len, clue, image, done, word, fact, map, onListen })` → `{ el, update }`. Sin `image`, el texto ocupa todo.
- `helpsArt({ counts, off, onHelp(kind) })` → `{ el, update, earn(kind, count, fromRect) }`: **ya cambiado a §6.12**: cada botón enseña cuántas quedan; con 0 pone «+» y sigue avisando, para abrir «Cómo conseguir más». `kind` puede ser `secret` («¡Ya la sé!»). `earn` hace volar la ayuda ganada a su botón.
- `helpBarArt({ at, every, next })`: la barra de §6.12, con `bar` de `GET /helps`.
- `keyboardArt({ removed, onKey })` → `{ el, update(removed), press(letra) }`. `onKey` recibe la letra, `'Backspace'` o `'Tab'` (fila siguiente).
- `secretRevealArt({ word, phrase, map, stars, title, from, actions })` → `{ el, play() }`: cubre a su contenedor, que debe tener `position`. `from: tablero.secretRects()` hace que las letras salgan de la columna. Se añade a la página y luego se llama a `play()`. `stars: null` no enseña estrellas (al adivinarla antes de terminar).

### Diario y postales (`diario.js`)
- `calendarArt(data, { onOpen(day), onMonth(month) })`: la respuesta de `GET /daily`. Un dibujo por estación y mes (`monthArtEl`). Dorado = hecho en su día; verde = hecho más tarde; punto naranja = a medias.
- `streakArt({ current, best, nextChestIn, every })`.
- `sendCardArt({ map, title, friend: { name, avatar }, side, state, mine, theirs, gesture, note, rows, actions })`: `side` `from` (de parte de) o `to` (para); `state` como `status` de §6.7; `rows` son los largos de las filas, para el crucigrama en miniatura (**la API de envíos no los da**: sin ellos sale uno de adorno).

### Portal (`portal.js`)
`portalArt(games, { title, hello, onOpen(id) })`, con `games`: `{ id, name, line, pending: [{ icon, text }], last, soon, action }`. Con uno o dos, tarjetas grandes; con tres, tres columnas; con cuatro, dos por dos (en el móvil, con el dibujo al lado).
Un juego nuevo = su escena en `ESCENAS`; mientras no la tenga, o con `soon`, sale el paquete de «Muy pronto». `gameArtEl(id)` da solo el dibujo.

### Movimiento y rendimiento
- Cada escena es **una** lámina fija más unas pocas figuras sueltas; solo se animan `transform` y `opacity` de figuras enteras. Con «menos movimiento» no se mueve nada y los momentos (`rightRow`, `earn`, `play`) saltan al final.
- Lumi animado por dentro es lo más caro de estas pantallas: **como mucho uno a la vez**. Junto a la pista va quieto y se mece entero.
- Medido el 24-dic en Chromium sin tarjeta gráfica, 1366 × 768, CPU frenada ×4: portal 58 fps; atlas, mapas, tablero y diario 60; descubrir la palabra secreta 47 de media. Primer dibujo, de 0,7 a 1,4 s. Un equipo real del colegio está por probar.
- Contraste calculado: letra blanca sobre `--cru-tono`, 5,0 o más en los doce; `--cru-toque` sobre los fondos, 5,0 o más; `--cru-tono` sobre papel, 4,6 o más.

### La muestra
`/dev/crucigramas.html?ver=` `portal` (`&n=3`) · `atlas` · `mapa` (`&id=puerto&hechos=14`) · `tablero` (`&id=…&filas=4…9&fila=…&dibujo=1`) · `secreta` · `diario` (`&mes=1…12`) · `postal` · `estampas` · `iconos`. Con `&letra=grande`, `&contraste=alto` o `&quieto=1`.
En el tablero, desde la consola: `muestra.bien()`, `muestra.mal()`, `muestra.ayuda()` y `muestra.secreta()`.
