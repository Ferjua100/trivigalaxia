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

## 3. Los mapas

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
| 13 | `castillo` | El castillo encantado | foso, armaduras, banquetes, juglares, nobles, dragones de cuento |
| 14 | `pasteleria` | La pastelería | hornear, dulces, ingredientes, utensilios, escaparate, encargos |
| 15 | `nieve` | La aldea de la nieve | frío, montaña, deportes de invierno, animales del hielo, refugio |
| 16 | `oeste` | El pueblo del oeste | diligencia, caballos, desierto, tiendas antiguas, mina |
| 17 | `tren` | El tren nocturno | andén, coche cama, vagón comedor, locomotora, la noche |
| 18 | `aeropuerto` | El aeropuerto | volar, embarque, torre de control, países, viento y nubes |
| 19 | `magia` | La escuela de magia | pociones, libros, clases, plantas raras, astros |
| 20 | `granja` | La granja | animales, cosechas, establo, tractor, tareas del campo |

Los ocho últimos son de §14.


- **20 crucigramas por mapa (400)**, en cuatro zonas de 5, de menos a más. Más **un crucigrama diario durante al menos un año**, igual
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
     el diario y su cofre, acabar una zona o un mapa, adivinar la secreta antes de tiempo, misiones, logros, cofres, jugar online,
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
5. **Compartido con el Trivial:** cuenta, monedas, gemas, experiencia, nivel y rango, premio diario, logros (con algunos nuevos de
   crucigramas), misiones, cofres, avatares, tienda, amigos. Las recompensas las paga el servidor una sola vez y a un ritmo parecido
   al del Trivial por minuto jugado.
6. **Diario.** El mismo para todos, cambia con el día de juego (Europe/Madrid), con un cofre cada 7 y un calendario del mes para ver los hechos.
   Los atrasados se pueden jugar, pero no cuentan para el cofre.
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
| 1 | 4-5 | 3-6 (7 máx.) | 99 % z 1. Nunca z 3 |
| 2 | 5-6 | 4-7 (8 máx.) | 64 % z 1, 36 % z 2 |
| 3 | 6-7 | 4-9 | 16 / 67 / 17 % |
| 4 | 7-9 | 5-10 | 15 / 28 / 57 % |

- **Que se note el tema**: en las zonas 1 y 2, al menos **3 palabras de cada crucigrama son del tema del mapa** (`themed` en `ZONES`); salen unas 3,5 en la zona 1 y 4,5 en la 2.
  El banco no dice cuáles lo son, porque necesita también palabras corrientes (GATO, LUZ, QUESO) para todas las letras: están en `tools/crosswords/temas.json`, una lista por mapa
  escogida a mano (las que se ven a la primera que son de allí). Al quitar, añadir o cambiar una palabra del banco se revisa esa lista: `checkBank` avisa si nombra una que ya no está. En las zonas 3 y 4 no hace falta.
- **Diario**: 400 días desde el 2026-12-01 (hasta el 2028-01-04); al acabarse, la lista vuelve a empezar sola. De lunes a domingo, 5·5·6·6·6·7·8 filas (si
  no hay secreta de esa medida, la más parecida). Cada día es de un mapa, por turnos. Ninguna palabra vuelve antes de 60 días ni se repite ninguna secreta. Desde el 1-feb-2027, con los veinte mundos, tarda 130 días o más (§14.1).
- **En línea**: 60 por nivel (1.º-2.º, 3.º-4.º, 5.º-6.º), sin repetir secreta en toda la reserva.
- **No destripan los mapas**: diario y en línea no usan ninguna secreta de los mapas ni ninguna entrada (mapa + palabra) que salga en ellos. Los doce bancos
  comparten 584 palabras, cada uno con su pista: la misma palabra con **la pista de otro banco** sí puede salir. Con «otra palabra» a secas no
  había bastantes (1768 distintas).
- **Un tablero no se destripa solo**: no van juntas dos palabras de la misma familia (PINTOR y PINTURA) ni una cuya pista o curiosidad diga otra del tablero o la secreta (la pista «donde metes
  una carta» no va con CARTA).
- **Qué se comprueba** (`checkBank` y `checkPuzzles`, que no se fían de quien montó): formato de §4, dibujos que existen, letras en su sitio, medidas,
  repetidas, familias, edades y palabras del tema por zona, orden de menos a más, distancia entre diarios, y que el archivo es lo que sale de los bancos. Lo pasan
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
  Una **cuenta de profe** lo tiene todo abierto, también los gigantes y los expertos (docs/CONTROL.md §1.6): en la API, `open: true` con `byTeacher: true` y `missing: 0`.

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
  (terminados sin ninguna ayuda), `cw:daily_best` (los más seguidos que ha hecho en su día; solo lo mira Tinta), `cw:online`, `cw:wins`, `cw:duo`, `cw:sent_done` (enviados que el amigo ha terminado).
  **Un mismo crucigrama cuenta una sola vez**, se termine por donde se termine (en su mapa, de un amigo o como diario), para la barra de ayudas, `cw:secrets`, `cw:clean` y el `cw:sent_done` de quien lo envió.
  `cw:done` son los del mapa: enviado no suma, y hecho antes de un amigo sí suma al hacerlo en su mapa.
- **No se usa** `activity.recordAnswer`, `recordGame`, `game_history`, `answer_stats` ni la clasificación semanal: son del Trivial y del informe del profe.
- **Borrar una cuenta**: todo cae con `ON DELETE CASCADE`; un envío desaparece también para el otro. La descarga de datos lee el esquema sola y ya las incluye.
  `releaseLiveState` (`accountData.js`) tiene que llamar además a `ctx.services.crosswordRooms?.forgetUser(id)`.
- **Copias**: las dos primeras tablas van; `crossword_saved_rooms` se vacía (`emptySavedRooms`, hecho).
- **Volver a la versión publicada**: probado con una base con jugadas, envíos, logro, contador, ajuste e interruptores nuevos. Arranca, entra, sirve misiones y logros, borra
  cuentas sin dejar restos, y al volver aquí sigue todo. Solo se pierde lo que esa versión no conoce al guardar **el panel** (los dos interruptores vuelven a encendidos) y **los ajustes de una
  cuenta** (si allí se cambia cualquiera, «Pistas de los crucigramas» vuelve a lo de fábrica). La copia del panel no sale allí: docs/DEPLOY.md §9.2.

### 6.4 API HTTP (`/api/crosswords`)

Con sesión. Errores con el formato de siempre. Sin contenido en el servidor, todo responde 404 `not_found`.

| Método y ruta | Qué hace |
|---|---|
| `GET /` | resumen: inicio de Crucigramas y mapas |
| `GET /maps/:map` | los 20 niveles de un mapa |
| `GET /daily?month=2027-01` | calendario del mes (sin `month`, el de hoy) y lo que falta para el cofre |
| `POST /plays` | abre una jugada: `{ "play": "pirata-07", "again"?: true }` |
| `GET /plays/:play` | la misma vista, sin crearla (404 si no existe) |
| `POST /plays/:play/word` | `{ "row": 1, "word": "cebra" }` |
| `POST /plays/:play/help` | `{ "kind": "letter", "row": 1, "cell"?: 3, "seen": 2 }` |
| `POST /plays/:play/secret` | `{ "word": "paseo" }` |

`GET /` →
```json
{ "clues": "easy", "done": 23, "stars": 61,
  "daily": { "play": "d-2027-01-15", "day": "2027-01-15", "map": "puerto", "status": "todo", "stars": 0, "total": 11, "nextChestIn": 3, "streak": { "current": 1, "best": 2 } },
  "resume": { "play": "pirata-07", "kind": "map", "map": "pirata", "n": 7, "rowsDone": 3, "rows": 6 },
  "maps": [ { "id": "barrio", "order": 1, "open": true, "missing": 0, "done": 12, "stars": 31, "zones": [ { "zone": 1, "open": true, "done": 5 }, "…4" ] },
            { "id": "hotel", "order": 6, "open": false, "missing": 1, "done": 0, "stars": 0, "zones": [] } ],
  "sends": 2, "online": { "on": true, "canRooms": true, "canQuick": true } }
```
`status`: `todo` | `started` | `done`; `started` solo si hay algo escrito, un fallo o una ayuda gastada: abrirlo y salir no lo deja a medias. `missing`: crucigramas que faltan para abrir ese mapa. `resume`: lo último a medias, o `null`. `sends`: envíos por ver o por jugar.

`GET /maps/pirata` → `{ "map": { …como arriba… }, "levels": [ { "play": "pirata-01", "n": 1, "zone": 1, "rows": 5, "open": true, "stars": 3, "started": false }, …20 ] }`. **Sin** la secreta, ni terminada: los niveles no la llevan.

`GET /daily` → `{ "today": "2027-01-15", "month": "2027-01", "prev": "2026-12", "next": null, "total": 11, "nextChestIn": 3, "streak": { "current": 1, "best": 2 }, "days": [ { "day": "2027-01-01", "play": "d-2027-01-01", "map": "hotel", "stars": 2, "onTime": true, "started": false }, … ] }`.
Solo días desde el primero hasta hoy; uno futuro da 403 `locked` `{ reason: 'not_yet' }`. Los atrasados se juegan y pagan como uno normal, sin contar para el cofre ni las 60 monedas.
`total`: los hechos en su día, seguidos o no. `nextChestIn`: los que faltan para el cofre, contando el de hoy si está por hacer. `streak`: los seguidos; en lo nuevo no se enseña (se queda para las pestañas de la versión 13).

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
`daily`: `{ "onTime": true, "nextChestIn": 7, "streak": 1, "chest": "silver" }` (`nextChestIn`: los que faltan ya para el siguiente cofre; no está en los finales guardados por la versión 13). `sent`: `[{ "id": 123, "from": {…}, "result": { "stars": 2, "helps": 3, "told": 0, "guessed": false } }]` (un diario puede contestar a varios). `next`: el siguiente abierto y sin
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
3) zona y mapa terminados por primera vez, y el cofre del diario, con `grant`; 4) guardar marca, `paid`, `paid_stars`, `result`, `state = NULL`; 5) contadores y ayudas ganadas (§6.12); 6) `events.emit('crossword_done', …)`; 7) avisar a los envíos (§6.7);
8) `mergeRewards` de todo. «Terminado» para abrir zonas y mapas es `stars ≥ 1`, aunque se usara el Susurro.

**`GET /api/me` → `notices.crosswords`** (`registry.addMeNotice`): `null` si no hay contenido; si lo hay, `{ "daily": "todo", "nextChestIn": 3, "streak": 1, "sends": 2 }`. El cliente sabe por él que el juego existe.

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
- Diario en su día: 60 monedas fijas (como el Reto diario) más su XP. Cada 7 hechos en su día, **sean o no días seguidos**, cofre de plata y la ayuda `streak`. Cuántos lleva
  para el siguiente no se guarda: son los `on_time` que tiene menos 7 por cada cofre ya dado (los apunta esa ayuda en `crossword_help_log`).
  Así, quien los cobró cuando pedían días seguidos no los cobra otra vez, y quien iba por el quinto sigue a dos. Si le quedara más de uno por
  cobrar, llegan de uno en uno, con cada diario hecho en su día.
- **Topes**: todo menos las 60 del diario y los premios de zona, mapa y cofre entra en el tope común de 1500 monedas al día por jugar (`gameCoins: true`).
- **Envíos**: quien recibe cobra 10 monedas y 40 XP, solo por los 3 primeros del día y solo si no lo había terminado ya en su mapa; quien envía, nada. **En línea**: §6.6.
- **Días que ha venido**: los del juego cuentan **entrar** (`users.registerLoginDay`), no jugar a algo. Valen para todos los juegos sin tocar nada. Lo del diario es aparte.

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
| `cruci-diario` | Cita diaria | 3 / 7 / 30 crucigramas del día hechos en su día, seguidos o no | 50 / 150 (1) / 500 (6) |
| `cruci-online` | Letras en compañía | 1 / 10 / 50 (`cw:online`) | 30 / 120 (1) / 300 (3) |
| `cruci-duo` | Mano a mano | 5 (`cw:duo`) | 80 |
| `cruci-enviar` | Cartero de palabras | 1 / 10 / 40 (`cw:sent_done`) | 30 / 120 (1) / 300 (3) |

**Y para los generales de online** (pedido del dueño): «Primera batalla» y «Gladiador espacial» miden `online_games` + `cw:online`, y «Campeón online», `online_wins` + `cw:wins`. A dúo cuenta como
jugada, no como victoria. Lo jugado antes de este cambio también suma: se nota al acabar la siguiente partida. Los trofeos y las ligas siguen siendo solo de Trivial.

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
- **Quien ya ha terminado** conserva su puesto, su victoria y su premio aunque se vaya o se quede sin conexión antes de que acaben los demás (`cw_race_over`, §10).
- **Ganar cuenta si algún rival ha sacado al menos 2 filas**, se haya ido o no. Si no, `won` es `false`: ni `onlineWin` ni `cw:wins`; el premio por participar, sí.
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
| `cw_emote` | `{ kind: 'emote'\|'phrase', i, em?, to? }` | `cw_emote` a todos, menos a quien no quiera ver los suyos (docs/API.md §20.2.9) |
| `cw_mute` | `{ playerId, on }`: «No ver sus emotes» | `cw_room`, solo a quien lo pide |

**Mensajes del servidor**:
```json
{ "t": "cw_session", "now": 1768471200000, "canRooms": true, "canQuick": true, "on": true, "room": { "code": "K7PQM", "phase": "playing" }, "queue": null, "invites": [] }
{ "t": "cw_queue", "status": "waiting", "since": 1768471200000 }                      status: waiting | matched (code) | left (reason)
{ "t": "cw_room", "now": 1768471200000,
  "room": { "code": "K7PQM", "game": "crosswords", "mode": "race", "quick": false, "level": 2, "phase": "playing", "hostId": "p1", "map": "puerto", "rows": 6,
            "startsAt": 1768471200000, "endsAt": 1768471680000, "lastCallAt": null,
            "players": [ { "id": "p1", "userId": 7, "name": "Noa", "avatar": "lumi", "frame": "basico", "guide": "olmo", "level": 12, "ready": true, "connected": true, "left": false, "rows": 3, "secret": false, "finishedAt": null } ],
            "result": null },
  "you": { "id": "p1", "isHost": true, "clues": "hard", "board": { …board de §6.4… }, "helpsLeft": 2, "moment": {} } }
{ "t": "cw_board", "rid": "c12", "by": "p1", "outcome": { "type": "word", "status": "right", "row": 2, "cell": null }, "board": { … }, "helpsLeft": 2, "endsAt": 1768471680000, "lastCallAt": null, "moment": {} }
{ "t": "cw_progress", "playerId": "p2", "rows": 4, "secret": true, "finishedAt": null, "lastCallAt": null }      a los demás, en carrera
{ "t": "cw_focus", "playerId": "p2", "row": 3 }
{ "t": "cw_emote", "playerId": "p2", "kind": "emote", "i": 1, "em": "risa" }
{ "t": "cw_room_left", "code": "K7PQM", "reason": "left" }          left | kicked | not_allowed | mode_off | idle | timeout | replaced | server_closing
{ "t": "cw_invite", "invite": { "id": "9f…", "code": "K7PQM", "mode": "duo", "from": { … }, "expiresAt": 1768471260000 } }
```
- `board` es `null` hasta `playing`. `by` en las filas es el `id` del jugador (`p1`), así que a dúo se sabe quién acertó cada una. A dúo, `cw_board` llega a los dos, cada uno con **sus** pistas.
- `result` al acabar: `{ "ended": "finished" | "time" | "abandoned", "ranking": [ { "playerId", "place", "rows", "finishedAt", "won", "left" } ], "secret": "TESORO", "words": ["…"] }`; en `you`, `rewards` y `wallet` propios. Solo entonces viajan las soluciones.
- `moment`: qué emotes puede mandar ahora esa persona (docs/EMOTES.md §8). A dúo, 4 s de calma tras una palabra o una secreta que no era, menos para quien la ha puesto. En la carrera, quien ya ha acabado va por delante de quien sigue.
- **Errores** `{ t: 'error', code, message, re, rid }`: `online_off`, `online_private_only`, `locked` (`mode_off`), `room_not_found`, `room_full`, `game_in_progress`, `already_in_room`, `not_in_room`, `not_host`, `wrong_phase`, `need_players`, `not_friends`, `invite_expired`, `validation`, `rate_limited`.
- **Límites**: crear 10/min, entrar 20/min (y 60 códigos fallados/min por IP, el mismo contador `rt-join-miss`), cola 20/min, invitar 12/min, gestos 5/10 s (y los emotes, además, uno cada 3 s), `cw_word` 90/min, `cw_focus` 20/10 s (lo que sobra se descarta callando).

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
- **Limpieza**: al leer la lista, como mucho una vez al día por servidor: fuera lo caducado o terminado hace 14 días, con su `s-…` si quedó a medias. Una terminada se queda: dice que ese crucigrama ya está hecho.
- **Avisos por WebSocket** (`gateway.sendToUser`): `cw_send_new`, `cw_send_done`, `cw_send_gesture`, con `{ id, from }`. Una pestaña anterior los ignora.

**Entre servicios** (`ctx.services.crosswordSends`; si no está cargado, el juego en solitario funciona igual: `?.`):
- `forPlay(userId, sendId)` → `{ id, puzzle, from }` o `null` (no es suyo, caducado, ya no son amigos). Lo pide `crosswords` al abrir `s-…`. Si `puzzle` es un diario, `crosswords` abre su `d-…`.
- `onDone(userId, { play, puzzle, result })` → `[{ id, from, result }]`: lo llama `crosswords` en la transacción de cada final; marca los envíos que contesta (el `s-…`, o todos los pendientes de ese diario) y avisa después de confirmar.
- `countNews(userId)` → número, para `notices.crosswords.sends`.
- Al revés, `ctx.services.crosswords.lastResult(userId, play)` → `{ puzzle, stars, helps, told, guessed }` o `null` si no lo ha terminado nunca, y `isDone(userId, puzzle)`.

### 6.8 Elegir juego

Qué enseña `#/juegos` y de dónde sale: docs/MAPA-JUEGOS.md. Aquí, cuándo sale, el registro y de quién es cada ruta.

- **Registro**: `public/js/core/games.js` (hecho). Otro juego = una entrada, sus rutas con `game`, su interruptor y su `notices.<id>`. La pantalla, el menú y «Cambiar de juego» salen solos de ahí.
- **Ruta** `#/juegos`, a pantalla completa: «¿A qué jugamos hoy?», una tarjeta grande por juego con su dibujo, **lo pendiente** de cada uno (Trivial: recompensa y Reto diarios, deberes; Crucigramas: el del día, si toca cofre, los envíos por ver) y el último marcado. Con teclado, flechas e Intro.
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
2. **Los días que ha venido** ya se contaban por entrar al juego: no se ha tocado (§6.5).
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
| `daily` / `streak` | 1 Linterna / 1 Susurro | el de hoy hecho hoy, el primero de la semana / cada 7 hechos en su día, con el cofre | A |
| `map` | 1 Susurro | mapa entero, la primera vez (la zona da sus 25 monedas, sin ayuda) | A |
| `online` | 1 Escoba | partida que da premio; 1 a la semana | B |
| `sent` | 1 Linterna **a cada uno** | cuando el amigo termina el enviado; 1 a la semana por persona | B |
| `mission` | 1 Llave en `w-cruci-hechos-10`, además de su premio | al cobrarla | A |
| `achievement` | 1 Susurro en el último nivel de cada logro de crucigramas | al cobrarlo | A |
| `chest` | además de lo de siempre: plata 1, oro 2, al azar entre Linterna, Llave y Escoba | solo a quien haya terminado algún crucigrama, en el primer cofre de plata u oro de la semana; ni cambia ni quita lo que ya dan | A |
| `wheel` | 1 del premio que toque: cada día una distinta (Linterna, Escoba o Llave; el Susurro, solo como premio estrella) | ruleta diaria: 9 % (y 6 % el día del Susurro). Con la bolsa llena, su precio en monedas | `services/daily.js` |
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
`textos.js` (sin página: lo prueba `tests/unit/crucigramas-pantallas.test.js`), `ayudas.js` (ventana «Cómo conseguir más» y tiendecita), `tutorial.js`, `final.js` y `mapa-completo.js`.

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

**Final.** «Siguiente», «Volver al mapa» (lleva al mapa aunque se entrara con «¡Jugar!» desde el inicio), «Enviar a un amigo» (siempre a la vista, sin deslizar), «Ver el tablero» y, en uno ya hecho, «Jugar otra vez». Tras el diario, solo «Volver» (decisión del dueño, 24-dic); tras uno enviado por un amigo, «Seguir en <mapa>». Las ayudas ganadas van juntas
en una tarjeta; subir de nivel y los logros se enseñan después, o al pulsar un botón antes de irse.

- **Mapa entero**: «¡A por el sello!» lleva a `verMapaCompleto`: el matasellos cae sobre el sello y el mapa siguiente se enciende. Con «menos movimiento», ya puesto. No se puede uno ir del final sin verlo.
- **Si se pierde la respuesta de la última palabra** o se termina en otra pestaña, el servidor contesta `status: 'done'` con `finished: null` y `last`: `finalDe(r)` (`textos.js`) saca de ahí el final. Un tablero lleno nunca se queda sin él.
- **Foco**: pulsar un botón con el ratón o el dedo no le deja el foco, así Intro y espacio no lo repiten; con el tabulador sí se llega y se pulsa. Escribir una letra devuelve el foco a la casilla.
- **Tildes**: `writtenLetters(word, cells)` (`shared/crosswords.js`). La tilde que es solo de una de las dos palabras que se cruzan sale en otro color.
- **Tutorial**: cada frase tiene altavoz; con la lectura automática se lee antes que la pista (`leadIn` del tablero).
- **Día nuevo**: su ventana espera a que el primer crucigrama esté hecho (`primeraVez`), y su botón cobra allí mismo, sin salir de Crucigramas.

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
- `cw_race_over` `{ code, place, won, coins }`: al acabar la carrera, solo a quien la terminó y se fue antes de ver el resultado. Sale como aviso en cualquier pantalla.
- Errores, además: `not_ready` (`players`), `no_help`, `banned`, `friend_offline`, `friend_unavailable`, `client_outdated`. `already_in_room` lleva `{ code, game }`; sin `game`, es una sala del Trivial.

**Envíos**
- Cada `Send` lleva también `rows` y `at` (el largo de cada fila y la casilla por la que la cruza la columna de la secreta, para la miniatura; ni una letra) y `canGesture`. `GET /` añade `allowed`: `false` si un adulto ha apagado el online.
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
y no llaman a ningún servidor. SVG y CSS propios y, en los ocho últimos mapas, las ilustraciones de `public/img/crucigramas/`: ni fuentes ni imágenes de fuera, ningún filtro, ningún atributo `style` en el texto de un SVG (CSP).

**La idea**: el juego es el **álbum de viajes de Lumi**. Cada mapa es un sello; hacerlo entero le pone el matasellos; un crucigrama se envía como una postal; la palabra secreta llega con la postal del mapa.
Papel crema, verde petróleo y dorado para la palabra secreta, y siempre el dorado solo para ella y para «lo siguiente».

### Hojas de estilo
Se cargan con `useCss()`; además hace falta `/js/art/art.css`, como para cualquier dibujo.

| Constante | De | La necesitan |
|---|---|---|
| `CRU_MAPS_CSS` | `mapas.js` | cualquier escena o sello, y por tanto todas las demás |
| `CRU_ATLAS_CSS` | `atlas.js` | atlas, mapa y el matasellos de las postales |
| `CRU_BOARD_CSS` | `tablero.js` | tablero, pista, ayudas, teclado, palabra secreta, `.cru-chapa` |
| `CRU_DAILY_CSS` | `diario.js` | calendario, pasos hasta el cofre, postal de envío (pide también las tres anteriores) |
| `CRU_PORTAL_CSS` | `portal.js` | el portal (no usa las otras) |

### Mapas (`mapas.js`)
- `MAPS` (los veinte, en orden) y `mapInfo(id)` → `{ id, name, zones: [4 nombres], c: { fondo, fondo2, bandeja, tono, toque }, points: [[x %, y %] × 20] }`. `points[n - 1]` es el centro del nivel `n`. `MAP_SIZE` → `{ w: 2400, h: 1240, levels: 20, zones: 4 }`.
- `applyMapPalette(el, map)`: pone en `el` `--cru-fondo`, `--cru-fondo2` (fondos oscuros), `--cru-bandeja` (madera del tablero), `--cru-tono` (fichas acertadas, con letra blanca) y `--cru-toque` (títulos y fila elegida). **En la partida se llama sobre `.cru-partida`**: sin eso sale la paleta común.
- `await mapSceneEl(id, { animated })`: la escena grande, decorativa. Los dibujos de cada mapa (`mapas/<id>.js`, 14-22 KB) se piden solo al usarlos. `await mapStampEl(id, { size, title })`: la ilustración pequeña (30 × 38) para sellos y tarjetas.
- `putStamp(hueco, id)` (`estampa.js`): la estampa, cuando ese hueco está a punto de verse. Es la que usan el álbum, la portada y los fondos de un mensaje: en una lista larga no se bajan las veinte de golpe.
- Para tocar un dibujo: `kit.js` explica la caja de pintar y `puntos.js` por dónde va el camino.

### Los ocho mapas ilustrados (`castillo` … `granja`)
Su fondo es una imagen, no un dibujo SVG. Todo lo demás (senda, paradas, letreros, lo que se mueve) va encima y es igual que en los doce primeros.

| Archivo en `public/img/crucigramas/` | Medida | Tope | Cuándo se baja |
|---|---|---|---|
| `<id>.webp` y `<id>-1600.webp` | 2400 × 1240 y 1600 × 827 | 200 y 170 KB | al entrar en ese mapa (o si es el de la portada, o el fondo de la partida); el navegador elige una de las dos |
| `s-<id>.webp`, la estampa | 360 × 456 | 30 KB | al ir a verse en una lista |
| `g-<id>.webp`, el gigante, con transparencia | unos 560 px de ancho | 65 KB | al pintar un gigante abierto; cerrado, solo hace falta la silueta |

- **En `mapas/<id>.js`**: `k.foto('#…', '#…', '#…')` pone el fondo, con sus colores de arriba abajo, que es lo que se ve mientras llega. En la estampa, `k.sello(id, …colores)`. Luego, la senda con el material del sitio y la vida, con las piezas de `vida.js` (`nubes`, `luz`, `humo`, `destellos`, `mariposa`, `caen`). Todas son `k.figura`: quietas con «menos movimiento».
- **Si una imagen no llega**, se quita sola (`imagen.js`, `fondoEl`): quedan el degradado con el camino y las paradas, o la silueta dorada del gigante con sus casillas. Se juega igual.
- **El suelo libre** va de y = 900 a y = 1130. Las veinte paradas, cinco por zona y a 130 o más de la siguiente. En el móvil el botón de jugar tapa el centro de abajo: una parada muy baja se deja a la izquierda (`center()` en `atlas.js`).
- Los fondos se han avivado un poco al convertirlos (más saturación en lo apagado) para que peguen con los doce primeros, y no llevan ni letras ni nada que cuente una respuesta.
- `tests/unit/crucigramas-ilustraciones.test.js` mira que estén las imágenes, su peso, las paradas y el contraste.

### Dibujos pequeños (`iconos.js`)
`mapIconEl(id, { size, title })` · `helpIconEl(kind, …)` con `letter` (linterna), `column` (llave), `sweep` (escoba), `word` (susurro de Lumi), `secret`, `send` y `clue` (otra pista) · `lumiMapEl(id, opciones de lumiEl)`: Lumi con el gorro de ese mapa.

### Atlas y mapa (`atlas.js`)
- `atlasArt(maps, { current, onOpen(id) })`: `maps` de `GET /`. Va dentro de `div.cru-album`: es una hoja de sellos, la lista tal cual. Hecho = matasellos «COMPLETO»; por el que va = `current`, con Lumi y «Sigue aquí»; cerrado = hueco del sello con `missing`.
- `albumArt(maps, igual)`: el álbum entero, para no perderse con veinte. Arriba, «Vas por aquí» con «Seguir» (cuando hay más de seis abiertos); luego «Tus sellos», pequeños (tres por fila en el móvil), y aparte «Por abrir», en tarjetas bajas con su emblema: la primera, destacada, dice cuántos crucigramas faltan.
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
- `dailyChestArt({ total, left, every, text })`: los pasos hasta el cofre. `left`: los que faltan (0: lo ha ganado hoy); `text`: lo mismo, dicho (`cofreDiario()` de `cruci-partida/textos.js`).
- `sendCardArt({ map, title, friend: { name, avatar }, side, state, mine, theirs, gesture, note, rows, at, actions })`: `side` `from` (de parte de) o `to` (para); `state` como `status` de §6.7; `rows` y `at` son los de cada envío, para el crucigrama en miniatura (sin ellos sale uno de adorno). `miniCrosswordEl(rows, at)` da solo la miniatura; la usa la ventana de enviar.

### Portal (`portal.js`)
`portalArt(games, { title, hello, onOpen(id) })`, con `games`: `{ id, name, line, pending: [{ icon, text }], last, soon, action }`. Con uno o dos, tarjetas grandes; con tres, tres columnas; con cuatro, dos por dos (en el móvil, con el dibujo al lado).
Un juego nuevo = su escena en `ESCENAS`; mientras no la tenga, o con `soon`, sale el paquete de «Muy pronto». `gameArtEl(id)` da solo el dibujo.

### Arte de los gigantes y del nivel experto (25-dic, §13)
- **Marcos** (`art/marcos-gigantes.js` y `art/marcos-ilustrados.js`): los veinte `style` de `shared/catalog.js`; los doce primeros van con `avatars.js` (`GIANT_FRAMES[style]`) y los ocho últimos están en `art/marcos-ilustrados.js`, que se baja al pintar el primero (mientras, un anillo de sus colores): la primera carga no crece. Lo que sobresale va por fuera del círculo de la cara: ninguno tapa a ningún avatar.
- **El gigante de cada mapa** (`gigantes.js`, `CRU_GIANT_CSS`): un hito con las casillas en blanco, nunca con letras: quiosco de música, casa del árbol, carpa, tortuga, casa de muñecas, tarta, piano, caja fuerte, submarino, invernadero, jirafa y robot; en los ilustrados, trono, casa de jengibre, muñeco de nieve, depósito de agua, baúl, globo, caldero y espantapájaros. El dibujo está en `gigantes/<mapa>.js` (`silueta` y `hito(k)`) y se pide al pintarlo. En los ilustrados, `hito` es `foto(id, caja)` (`gigantes/piezas.js`) y la silueta se sacó de la transparencia de la imagen. `enElAire = true` (el globo) quita la sombra del suelo.
  - `giantEl(map, 'cerrado'|'nuevo'|'a-medias'|'hecho', { size, title, animated })`: solo el `<svg>`, que se devuelve al momento y se llena al llegar (`.listo`).
  - `putGiant(mapaEl, { map, open, started, stars, missing, onOpen })`: el botón en su sitio (`GIANT_SPOTS`), con su chapa → `{ el, state, ready, pop(), center(suave) }`. Las paradas quedan siempre por encima. Con poco sitio, la chapa se queda en un renglón y, cerrado, en el candado y el número. `center()` baja hasta el final mientras se vea medio gigante: así caben también las veinte paradas.
- **Corona** (`experto.js`, `CRU_EXPERT_CSS`): `crownEl(true|false)`, ganada o su hueco a trazos; `grandCrownEl(map)`, la de las veinte, con el terciopelo del color del mapa y laurel; `crownWonArt({ map, count, isNew })` → `{ el, play() }`, la que cae sobre el sello con las veinte en fila debajo.
- **La noche** (`experto.js`): `nightEl(map)` son dos láminas quietas entre la escena y el camino: una se multiplica con el dibujo (azul, con claros donde hay luces encendidas) y otra pone luna con corona, estrellas y resplandores. Las luces de cada mapa están en `NOCHE`. En experto las figuras de la escena no se mueven. Con alto contraste, la escena se oscurece más.
- En `/dev/gigantes.html?ver=`: `marcos` (`&todos=1&id=`) · `hitos` · `mapa` (`&id=…&estado=…&hechos=`) · `experto` (`&id=…&coronas=0…20`) · `coronas` · `corona` (`&id=…&n=1…20`), con `&letra=grande`, `&contraste=alto` y `&quieto=1`.

### Movimiento y rendimiento
- Cada escena es **una** lámina fija más unas pocas figuras sueltas; solo se animan `transform` y `opacity` de figuras enteras. Con «menos movimiento» no se mueve nada y los momentos (`rightRow`, `earn`, `play`) saltan al final.
- **Los nombres de las figuras son de todos**: una hoja de estilos cargada ya no se quita, así que la clase o la animación de un mapa sigue mandando en las demás pantallas. No llames a una figura como una pieza del tablero: el matojo del oeste se llamó `cru-rueda`, como la rueda de las dos hojas, y al volver de ese mapa el tablero se iba rodando. Lo vigila `tests/unit/portatil-profe.test.js`.
- Lumi animado por dentro es lo más caro de estas pantallas: **como mucho uno a la vez**. Junto a la pista va quieto y se mece entero.
- Medido el 24-dic en Chromium sin tarjeta gráfica, 1366 × 768, CPU frenada ×4: portal 58 fps; atlas, mapas, tablero y diario 60; descubrir la palabra secreta 47 de media. Primer dibujo, de 0,7 a 1,4 s. Un equipo real del colegio está por probar.
- Contraste calculado: letra blanca sobre `--cru-tono`, 5,0 o más en los veinte; `--cru-toque` sobre los fondos, 5,0 o más; `--cru-tono` sobre papel, 4,6 o más.

- **Ir por delante** (26-dic: «los crucigramas gigantes tardan unos segundos en salir»). Cada archivo se pregunta al servidor aunque esté guardado (`no-cache`), y en la web cada paso cuesta de 0,15 a 0,5 s: lo lento no era el dibujo, era la fila (pantalla → estilos → datos → mapa → gigante → piezas → imagen, siete; y cuatro al abrir). Ahora:
  - `cruci-mapa` y `cruci-partida` piden **los datos al entrar**, a la vez que sus hojas de estilo y los dibujos (`askMap`, `askGiant`, de `art/crucigramas/adelantar.js`; en los ilustrados, también la imagen). Quien añada algo que se vea en estas pantallas, que lo pida ahí, no al pintar.
  - Con una pantalla ya puesta y quieta, `adelantar(ctx, ['jugar', 'mapa'])` (`cruci-partida/comun.js`) baja las que casi seguro vienen detrás (`router.preload`). Si no llega, no se nota: al tocar se pide otra vez.
  - Los datos pueden llegar **antes** de que el router ponga la pantalla: el tablero se monta con ella ya puesta (`puesta()`), o el router le quitaría el foco y no se podría escribir.
  - Medido con 300 ms por paso: el gigante, de 3,0 a 1,4 s; el tablero, de nueve peticiones a una. Lo vigila `tests/integration/crucigramas-adelantar-navegador.test.js`.

### La muestra
`/dev/crucigramas.html?ver=` `portal` (`&n=3`) · `atlas` (`&hechos=0…400`) · `mapa` (`&id=puerto&hechos=14`) · `tablero` (`&id=…&filas=4…9&fila=…&dibujo=1`) · `secreta` · `diario` (`&mes=1…12`) · `postal` · `estampas` · `iconos`. Con `&letra=grande`, `&contraste=alto` o `&quieto=1`.
En el tablero, desde la consola: `muestra.bien()`, `muestra.mal()`, `muestra.ayuda()` y `muestra.secreta()`.

## 12. Mensajes secretos (24-dic, decisión del dueño)

Un niño elige a un amigo, escribe un mensaje (o toca uno preparado) y el servidor monta un crucigrama con ese mensaje en la columna dorada. El amigo recibe «Un mensaje de Nora», lo resuelve y
lo descubre. Es **un envío más** (§6.7): misma bandeja, mismos topes, misma caducidad, mismos gestos y misma forma de jugarlo (`s-<id>`). Enviar un crucigrama ya hecho sigue igual.
Servidor: `services/crosswordMessages.js` (escribir, enviar, quejarse), `services/messageReviews.js` (lo del profe), `routes/crosswordMessages.js`, `lib/messageFilter.js` (qué para y qué no: su cabecera), `lib/helpIdeas.js` y `lib/helpWeights.js` (peticiones de ayuda, §12.2), `lib/messagePuzzle.js`, migración 530.

### 12.1 Quién puede mandar qué

| | Mensaje **preparado** | Con **sus palabras** |
|---|---|---|
| A quién | cualquier amigo aceptado al que ya se le pueda enviar un crucigrama. Los de «Cariño» y «Siempre contigo», solo si además **comparten clase** | solo si, además, **los dos están ahora en una misma clase** de «Mis clases», y **los dos con el visto bueno** de su profe en ella |
| Cuentas de profe | sí, como cualquier amigo (menos los de cariño: un profe no es compañero de nadie) | nunca, ni para escribir ni para recibir |
| Interruptor | `crosswords` | `crosswords` **y** «Mensajes escritos por los alumnos» (`messagesOn`, **apagado de fábrica**) |
| Filtro | no hace falta: el texto es nuestro | `checkMessage(texto, { previous })`, con los 3 últimos que le mandó a ese amigo |
| Si el profe ha parado sus mensajes | no | no |
| Pausa de 15 min (5 parados en una hora) | sí puede | no |
| Con una queja suya sin revisar de esa persona | lo envía como siempre, pero **no le llega** | lo mismo |

- **El visto bueno a los nuevos.** Cualquiera que tenga el código puede entrar en una clase. Por eso quien entra (o vuelve a entrar) no escribe con sus palabras, ni las recibe por esa clase, hasta que su profe dice que lo conoce: `class_group_members.message_ok_at`. Todo lo demás de la clase
  (deberes, clase en directo, jugar, mensajes preparados, también los de cariño) funciona desde el primer momento. Con dos clases en común, basta con que los dos lo tengan en la **misma**. Pedir ayuda no lo necesita: le llega al profe igual.
  **Quien ya estaba en una clase antes de actualizar queda pendiente**: el juego no sabe quién es de verdad alumno, y así nadie que se colara antes hereda el permiso. No molesta, porque los mensajes vienen apagados; al encenderlos se abre la lista de todos y se les da de un toque, quitando la marca a quien no se conozca.
  Se aprueba a los que el profe ha visto en pantalla, uno a uno por su id, y nunca «a todos los que haya»: si alguien entra mientras lo mira, sigue esperando.
- **Una queja lo para todo.** Desde «Esto no me ha gustado» no le llega nada de esa persona: ni mensajes (tampoco preparados), ni crucigramas ya hechos, ni gestos, ni invitaciones a una sala (tampoco del Trivial), ni una solicitud de amistad nueva. Si aun así coinciden en una sala («Buscar rival» junta a cualquiera), no le salen sus gestos ni sus frases (`hub.broadcastFrom`); y si esa persona termina algo que quien se quejó le había mandado antes, el resultado queda en la lista, sin aviso ni novedad. Se lleva también lo que esa persona le hubiera mandado y no hubiera terminado.
  Lo guarda `crossword_message_quiet`, aparte del mensaje, y lo consulta `crosswordMessages.isQuiet(de, a)`. Lo retenido no se entrega nunca.
  - Si hay un profe que la tenga, vale **hasta que la han visto los profes de todas las clases que la tienen** («Ya lo he visto», o borrar el mensaje), aunque dejen de ser amigos y vuelvan a serlo.
  - Si no lo hay (no comparten clase, o la han borrado, o el mensaje ha caducado), vale **hasta que quien se quejó la quite** o dejen de ser amigos. Se le dice en ese momento, con un botón «Quitar de amigos»; luego está en «De tus amigos» («No te llega nada de…»). Si más tarde comparten clase y esa persona le manda otra cosa, la queja pasa a tener profe.
  - **Dejar de ser amigos no le abre otra puerta**: la quite quien la quite (o la bloquee), si había una queja sus solicitudes quedan silenciadas 30 días, como tras un rechazo (`friend_blocks`, `rejected`): a quien molestó le sale pendiente y a quien se quejó no le llega. Se acaba antes si es quien se quejó quien pide la amistad.
- **La queja no se nota.** A quien molestó no le cambia nada: sigue viendo la casilla, monta, envía, gasta sus envíos del día y su lista dice «enviado». Lo que escribe se guarda retenido (`held: 'report'`), sin avisar a quien se quejó, y lo lee el profe. Si se le
  cerrase la casilla solo con esa persona, sabría quién ha sido. Por lo mismo, «ya se lo has enviado» y «tiene muchos esperando» cuentan lo suyo aunque no haya llegado, su gesto le sale como dado y su invitación, como sin contestar. Lo retenido de otros no cuenta para nadie más.
- **Cariño, solo entre compañeros.** `soloClase` en `content/crosswords/mensajes.json`: `true` en el grupo «Cariño», y `["Siempre contigo"]` en «Amistad». Con un profe que responde de los dos; no hace falta el visto bueno. A los demás amigos no se les enseñan, y el servidor los rechaza (`class_only`), al montar y al enviar.
- **Si dejan de compartir clase** (alguno sale, lo quitan, se borra la clase o el profe deja de serlo), lo enviado y **sin terminar** que solo valía entre compañeros se retira de la bandeja de quien lo recibió (`held: 'class'`): los de cariño y también los escritos con sus palabras. Quien lo mandó lo sigue viendo enviado, y no vuelve
  aunque vuelvan a ser compañeros. Se mira otra vez al arrancar, por si alguien salió mientras corría la versión publicada.
- **La parada vale aunque el alumno se salga de la clase**, y retiene lo que tuviera sin abrir en las bandejas, preparados incluidos (`held: 'stop'`). Solo la quita el profe de esa clase (o el borrado de la clase).
- Un **apodo** tampoco sirve de mensaje: al registrarse y al entrar como invitado, `lib/names.js` lo parte por mayúsculas y cifras y lo pasa por `checkMessage` («MandameFotosYa», «TeOdioVera»), y no admite seis cifras seguidas que puedan ser un teléfono: las fechas («Leo241214»), dos años juntos («Eva20142016») y los números redondos («Max100000») sí. Una sola palabra que también es un nombre («Socorro», «Cabezon») vale. Las cuentas que ya existían no se tocan.
  Que suene a pedir ayuda solo cuenta si lo dice una regla (`ideas: false`, §12.2): «NuncaLloro» vale. Todo en minúsculas y pegado («vensolaalparque») se le escapa.

- **Todo se comprueba al montar y otra vez al enviar.** El cliente no decide nada: manda un texto. Si es (sin mirar tildes, signos ni mayúsculas, y con N o Ñ) uno de los preparados, es preparado; si no, son sus palabras.
- 6 palabras y 24 letras como mucho. Hojas de hasta 10 filas. Pistas del nivel de quien lo recibe.
- **Topes**: los de los envíos y **compartidos** con ellos (10 al día, 3 al mismo amigo, 20 esperando en su bandeja, caduca a los 7 días).
- Al amigo no se le dice nada del mensaje antes de tiempo: ni el texto en la bandeja, ni en el aviso, ni en la partida. Un mensaje **no se puede reenviar** a otra persona.
- **Premios**: los de un envío (los 3 primeros del día). Solo esos 3, y solo si tienen 4 filas o más, cuentan para la barra de ayudas, las misiones y los logros: si no, dos cuentas podrían fabricarse crucigramas sin fin.

### 12.2 API para quien juega (`/api/crosswords/messages`)

**`GET /`** → todo lo que necesita la pantalla de escribir:
```json
{ "allowed": true, "canSend": true, "stopped": false, "leftToday": 8, "pausedUntil": null,
  "limits": { "letters": 24, "words": 6, "wordLetters": 14, "minLetters": 2 },
  "note": "Tu profe puede leer los mensajes.",
  "maps": ["barrio", "campamento", "atracciones"],
  "groups": [ { "id": "cumple", "name": "Cumpleaños", "messages": ["Feliz cumpleaños", "Que cumplas muchos más"] } ],
  "friends": [ { "friend": { …público… }, "own": true, "why": null, "classmate": true, "leftToday": 3 },
               { "friend": { …público… }, "own": false, "why": "friend", "classmate": false, "leftToday": 3 } ],
  "classOnly": ["Te quiero", "Siempre contigo"] }
```
- `classOnly`: los de `groups` que solo valen para quien tiene `classmate: true`; a los demás **no se les enseñan**. Sin ningún compañero entre sus amigos, `classOnly` va vacío y esos mensajes no vienen ni en `groups`.
- `own`: si a esa persona se le puede escribir con sus palabras. `why` cuando no: `off` (no está encendido) · `friend` («A esta persona solo le puedes mandar mensajes preparados.») · `waiting` («Cuando tu profe te dé el visto bueno podrás escribir con tus palabras.») · `waiting_friend`
  (él lo tiene, pero no los dos en la misma clase: «Cuando tu profe os dé el visto bueno a los dos, podréis escribiros con vuestras palabras.») · `paused`.
  `friend`: no comparten clase o alguno es una cuenta de profe. **Que esa persona se haya quejado no cambia nada aquí**: ni `own`, ni `why`, ni `leftToday`.
- `friends` trae solo a quien se le puede enviar algo. `allowed: false` = tiene el juego online apagado (lista vacía). `canSend: false` = no le queda ninguno hoy, o `stopped`.
- `stopped: true` = su profe ha parado sus mensajes: «Tu profe ha parado tus mensajes por ahora. Habla con tu profe.» Los crucigramas ya hechos sí los puede enviar.
- **`note` se enseña siempre junto a donde se escribe, antes de escribir.** Regla general, para poner debajo: «Con tus palabras solo puedes escribir a quien está en tu clase.»
- La pantalla **no corta** el texto a 24 letras, y **lo que no cabe también se manda a `/preview`** (el botón solo se apaga con menos de dos letras): «mi padre me pega todos los días» no cabe, y tiene que llegar. Contesta `message_help` o `message_format`. (El servidor admite hasta 400 caracteres: busca en todos una petición de ayuda, y lo demás, en los 120 primeros. Una petición de ayuda se guarda entera.)
- **Qué cuenta como petición de ayuda** (casos en `tests/unit/mensajes-ayuda.test.js`): le pegan o le hacen daño; le obligan, le amenazan o le piden secretos o fotos; alguien está en peligro («mamá no se despierta», un fuego, «no puedo respirar»);
  está solo o perdido, tiene miedo de volver o no ha comido; se quiere hacer daño o desaparecer; le dejan solo o se ríen de él; pide ayuda sin decir de qué («necesito ayuda de verdad»); y **contarlo de otro** («a mi amiga le pegan»). Se mira en tres pasos, y cada uno solo si el anterior no ha saltado:
  1. **Reglas** (`HELP`, en `lib/messageFilter.js`): una persona y lo que pasa. Dicen el nivel: `alta` (se quiere hacer daño, se lo hacen o hay un peligro) o `media`. Lo que se parece y no lo es («me han pegado una paliza a cartas») se quita antes, solo ese trozo (`INNOCENT_HELP`).
  2. **Ideas** (`lib/helpIdeas.js`): dos que no suelen ir juntas en un mensaje de juego, en cualquier orden: alguien de casa y miedo, un desconocido y una foto. Se calla si habla de un juego, de una peli o en broma. Avisa con `media`, salvo que haya un peligro ahora mismo.
  3. **Pesos** (`lib/helpWeights.js`): cada palabra y cada idea suma o resta. Se aprenden de los ejemplos de `tests/fixtures/mensajes-ayuda.txt` y `mensajes-corrientes.txt` con `node tools/learn-help.mjs`. Avisa siempre con `media`.
- **Si se escapa algo o salta sin motivo**: se añade una regla en `HELP` (o en `INNOCENT_HELP`), se apunta el mensaje en los ejemplos y se vuelve a lanzar la herramienta (unos segundos). `helpWeights.js` no se toca a mano.
- **Con faltas y con prisa**: «me pegsn», «la yaya sea caido», «mequieromorir». Y **repartida en varios mensajes** («me quiero» + «morir»): `previous` trae los 3 últimos suyos, se juntan si no pasan de 120 letras, y `pieces` dice cuántos hacen falta. Al profe se le guarda entera: «ME QUIERO / morir».
- **No lo ve todo.** Con 60 peticiones y 60 mensajes corrientes nuevos, escritos cuando las reglas ya estaban cerradas y pasados una sola vez, avisó en **45 de 60** (75 %; lo publicado antes, en 12) y no saltó sin motivo en ninguno. En las cuatro tandas hechas así, 178 de 240 y 3 de 240.
  Después se añadieron reglas por lo que se escapó en la última: en los ejemplos (2.486 peticiones y 11.713 mensajes corrientes) no se pierde ningún aviso y sale uno de más.
  Lo que más se le escapa es lo dicho a medias («cuando llega papá apago la tele y me hago la dormida»). **Ninguna frase de estas es de un niño**: las inventó quien hizo las reglas. El profe tiene que leer.
- **Siguen pasando a propósito**: «me siento solo», «estoy triste» y «tengo mucho miedo» a secas; que se ha muerto un abuelo o una mascota; hacerse daño jugando; «mi madre me va a matar».
- **Quien use este filtro en otro sitio** (un chat de clase): en `previous`, los 3 últimos mensajes **de ese mismo niño** en esa conversación, del más antiguo al más nuevo; mirar `reason === 'help'` antes que ningún permiso; guardar para el profe el mensaje con sus `pieces`, y decirle con palabras cuándo es `alta`.

**`POST /preview`** `{ "to": 42, "text": "Feliz cumpleaños", "map"?: "pirata" }` → monta uno y lo guarda para enviarlo:
```json
{ "token": "3f0c…", "expiresAt": "2027-01-15T16:32:00.000Z", "to": { …público… }, "text": "FELIZ CUMPLEAÑOS", "own": false, "map": "pirata", "leftToday": 8,
  "board": { …board de §6.4, entero y resuelto…, "sheets": [ … ] } }
```
- `board` es la solución: quien lo manda ya la sabe. Se pinta con el mismo tablero, en `readOnly`. `board.rows[i].clue` es la pista que leerá su amigo.
- **«Cambiar palabras»** = la misma petición otra vez: salen otras. La vista previa anterior deja de valer (**una por jugador**). La ficha dura 30 minutos y se pierde si el servidor se reinicia.
- `map`: el fondo, uno de `maps`; sin él, el de la vista previa anterior o el primero. Las palabras se buscan antes en ese mapa.

**`POST /`** `{ "token": "3f0c…", "map"?: "puerto" }` → `{ "send": Send, "leftToday": 7 }`. Envía **ese** tablero, no uno que mande el cliente. `map` cambia solo el fondo, sin tocar las palabras: así se puede elegir al
final. Repetirla con la misma ficha (se perdió la respuesta) no envía dos veces: devuelve el mismo `send`.

**`POST /:id/report`** (`id`, el del envío; «Esto no me ha gustado») → `{ "reported": true, "toTeacher": true, "friend": { "id": 7, "username": "Nora" }, "message": "…" }`. `friend`, para ofrecer «Quitar de amigos» (`DELETE /api/friends/:id`) ahí mismo; `null` si ya no lo son. Solo quien lo ha recibido, terminado o sin terminar, y aunque esté todo apagado. Desaparece de su bandeja y
no se puede volver a abrir. Quien lo mandó **no se entera**: su lista sigue igual. `message` es lo que hay que enseñar:
- `toTeacher: true` → «Lo hemos quitado y se lo hemos dicho a tu profe. A quien lo mandó no le diremos nada. Hasta que tu profe lo mire, no te llegará nada más de esa persona. Si la quitas de tus amigos, tampoco te llegarán sus solicitudes en un mes.»
- `toTeacher: false` (no comparten clase) → «Lo hemos quitado. Si te ha hecho sentir mal, cuéntaselo a una persona mayor. Desde ahora no te llegará nada de esa persona, hasta que lo cambies en «De tus amigos» o dejéis de ser amigos. No lo sabrá. Si la quitas de tus amigos, tampoco te llegarán sus solicitudes en un mes.»

**`DELETE /quiet/:userId`** → `{ "quiet": [ … ] }`. Quien se quejó vuelve a querer recibir lo de esa persona; solo si no lo tiene que mirar un profe (si no, 409 `teacher_looks`).

**Errores**. `message` es siempre el texto para el niño, ya listo:

| HTTP · `code` | `details` | Qué hacer |
|---|---|---|
| 400 `message_format` | `{ reason: 'empty' \| 'short' \| 'long' \| 'words' \| 'word_long' \| 'characters' \| 'rare' \| 'build' }` | se arregla cambiando el texto: aviso junto al campo |
| 400 `message_stopped` | `{ pausedUntil: null \| fecha }` | el filtro no lo deja pasar. No se dice qué ha saltado |
| 400 `message_help` | `{ toTeacher: true \| false }` | **parece que pide ayuda**. Ventana tranquila, sin color ni sonido de error, que **no se cierra sola**. Botón: «Vale» |
| 409 `conflict` | `{ reason: 'own_off' }` | «Ahora no se puede escribir con tus palabras. Elige un mensaje preparado.» |
| 409 `conflict` | `{ reason: 'own_friend' }` | «A esta persona solo le puedes mandar mensajes preparados.» |
| 409 `conflict` | `{ reason: 'own_waiting' }` | falta el visto bueno del profe: «Cuando tu profe te dé el visto bueno podrás escribir con tus palabras. Mientras, elige un mensaje preparado.» |
| 409 `conflict` | `{ reason: 'class_only' }` | «Ese mensaje es solo para gente de tu clase. Elige otro.» |
| 429 `rate_limited` | `{ reason: 'paused', pausedUntil, retryAfterSeconds }` | «Vamos a parar un poco. Podrás escribir con tus palabras dentro de 15 minutos.» |
| 403 `locked` | `{ reason: 'messages_stopped' }` | «Tu profe ha parado tus mensajes por ahora. Habla con tu profe.» |
| 403 `locked` | `{ reason: 'map' }` | ese fondo no lo tiene abierto |
| 409 `conflict` | `{ reason: 'preview_gone' }` | la vista previa ha caducado o hay otra más nueva: volver a montarla |
| los de §6.7 | `not_friends`, `friend_unavailable`, `inbox_full`, `sends_day`, `sends_friend`, `online_off`, `mode_off` | igual que en los envíos |

El texto de `message_help` (`helpMessage`): «Gracias por contarlo. *¿Hay peligro ahora? Llama al 112.* No has hecho nada malo. Tu mensaje no se ha enviado. **Tu profe lo leerá, pero puede tardar. No esperes:** cuéntaselo hoy a una persona mayor que te cuide bien, en casa, en el cole o donde sea.
Si no te ayuda, díselo a otra. Si no pasa nada, escribe otro mensaje.» La cursiva, solo si es urgente. En la ventana, el 112 va en negrita y en su propio párrafo, y «Vale» se ve siempre, también en un portátil con la barra del navegador puesta; sin la parte en negrita de aquí si `toTeacher` es `false`. No cuenta para la pausa.
`toTeacher` es verdad si quien escribe está en alguna clase, aunque el amigo no sea de ella (entonces al profe no se le dice para quién era). Pasadas 20 peticiones en un día ya no se guardan más, y es `false`.

### 12.3 Lo que cambia en lo que ya había

- **`GET /api/crosswords/sends`** lleva `"quiet": [{ "id": 7, "username": "Nora", "byTeacher": true }]`: de qué amigos no le llega nada a quien pregunta, porque se quejó. `byTeacher`: lo está mirando su profe y no se puede quitar. De quién se ha quejado cada cual lo sabe solo esa persona.
- **`Send`** (§6.7): en un mensaje, `"kind": "message"`, `n` y `day` a `null`, `puzzle` `m-<n>`, y `"message": { "text": null }`. `text` es el mensaje si `mine`, o si `status` es `done`; antes, **siempre `null`**. `results.from` es siempre `null`: quien lo manda no lo ha jugado. En los demás envíos, `message` es `null`.
- **`PlayView`** (§6.4): `kind` sigue siendo `sent`; llega además `"message": { "text": null, "canReply": true, "canReport": true }` (`null` en lo que no es un mensaje). `text`, cuando `board.secret.known`. «Contestar» abre la pantalla de escribir con `sent.from` elegido.
  `finished.sent[0].result` es `null`.
- **`board.sheets`** (solo en mensajes): `[{ "from": 0, "to": 5, "cut": false, "words": [ { "from": 0, "len": 5 } ] }]`. Todas las filas van seguidas en `board.rows`; cada hoja dice cuáles se enseñan a la vez (`to` no entra). Entre las palabras de una
  hoja se deja un hueco. `cut: true`: la hoja empieza a mitad de palabra (sigue la última de la hoja anterior, sin espacio). `board.secret.letters` va fila a fila, de todas las hojas.
- **Adivinar el mensaje**: `POST /plays/:play/secret` admite hasta 40 caracteres. Vale con espacios y tildes o sin ellos.
- **`GET /` → `resume`** y las notas de siempre no cambian; `resume.message` es `true` si lo que está a medias es un mensaje.

### 12.4 API para el profe

En «Mis clases» → la clase → «Mensajes». Todo con cuenta de profe y clase **suya** (si no, 404).

| Método y ruta | Qué hace |
|---|---|
| `GET /api/groups/:id/messages` | avisos y parejas de la clase |
| `GET /api/groups/:id/messages/:a/:b?before=<id>` | la conversación de dos alumnos, de 50 en 50 desde lo último |
| `POST /api/groups/:id/messages/:messageId/reviewed` | «Ya lo he visto»: quita el aviso en las clases de **ese** profe (otro profe que también lo tenga lo sigue viendo) y, si era una queja y ya lo han visto todos, vuelven a llegar los mensajes |
| `DELETE /api/groups/:id/messages/:messageId` | lo borra del todo, también de la bandeja de los dos. Si es un aviso que otro profe tiene sin ver (`others`), solo sale de las clases de **ese** profe: el otro lo sigue teniendo y la queja sigue en pie |
| `POST /api/groups/:id/approvals` `{ "userIds": [7, 9] }` | el visto bueno a esos alumnos → `{ "approved": [7, 9], "waiting": 0 }` (`approved`, los nuevos; quien ya no esté se pasa por alto) |
| `GET /api/groups/waiting` | quién lo espera en todas sus clases, también con los mensajes apagados → `{ "groups": [{ id, name, color, grade, joinOpen, students: [{ userId, username, alias, avatar, level, joinedAt }] }] }` |
| `PUT /api/groups/:id/members/:userId/messages` `{ "stopped": true }` | para (o deja otra vez) **todos** los mensajes de ese alumno, también los preparados. Vale para quien está en la clase, para quien ya salió y escribió en ella y para quien ya estuviera parado |

```json
{ "on": true, "keepDays": 60, "pending": 2,
  "people": [ { "userId": 7, "username": "NoaCometa", "alias": "Noa G.", "avatar": "lumi", "frame": "basico", "inClass": true, "joinedAt": "…", "stopped": false } ],
  "alerts": [ { …Mensaje… } ],
  "pairs": [ { "a": 7, "b": 9, "sent": 5, "stopped": 2, "reports": 1, "pending": 1, "lastAt": "2027-01-15T16:02:00.000Z" } ] }
```
```json
{ "people": [ … ], "more": false, "messages": [
  { "id": 31, "from": 7, "to": 9, "status": "sent", "own": true, "text": "ERES GENIAL", "kind": null, "label": null, "urgent": false, "reported": false, "pending": false, "solved": true, "held": null, "others": false, "createdAt": "…" },
  { "id": 32, "from": 7, "to": 9, "status": "stopped", "own": true, "text": "eres feo", "kind": "hurtful", "label": "Puede hacer daño", "urgent": false, "reported": false, "pending": false, "solved": false, "held": null, "createdAt": "…" } ] }
```
- Los cambios contestan `{ "message": Mensaje, "pending": n }` (visto), `{ "deleted": true, "others": false, "pending": n }` (`others`: sigue ahí para otro profe) y `{ "userId": 7, "stopped": true }`; `pending`, los avisos que le quedan a esa clase. Una conversación sin
  ningún mensaje es un 404: al borrar el último, vuelve a la lista.
- `alerts`: lo que está sin ver (quejas y posibles peticiones de ayuda), primero lo urgente, luego las otras peticiones de ayuda y al final las quejas. `messages`, de lo más antiguo a lo más nuevo; `more` = hay anteriores (`before` = el `id` del primero).
- `others`: es una queja o una petición de ayuda que el profe de otra clase todavía no ha visto. Se dice antes de borrarlo. No dice quién es.
- `held`: enviado pero no entregado, por una queja (`report`), porque el profe paró a ese alumno (`stop`) o porque dejaron de compartir clase (`class`); `null` en lo demás. `to: null`: una petición de ayuda que iba para alguien que no es de esta clase; sale en `alerts`, no en ninguna conversación.
- `people` trae también a los parados que ya no están en la clase, para poder quitarles la parada. Quién espera el visto bueno sale de `Member.approved` (`GET /api/groups/:id`).
- `kind` de lo parado y su `label`: `help` «Puede que pida ayuda» (`urgent: true` si dice que se quiere hacer daño, que se lo hacen o que hay un peligro; si lo dijo en varios mensajes, `text` los trae separados con « / ») · `rude` «Palabrota» · `hurtful` «Puede hacer daño» · `comfort` «Repite un insulto para consolar o pedir perdón» · `threat` «Amenaza» ·
  `unsafe` «Cita, foto, secreto u otra cosa peligrosa» · `personal` «Datos personales».
- **Qué ve**: los mensajes que se escribieron cuando los dos estaban en esa clase, preparados incluidos, mientras quede en ella alguno de los dos o el aviso siga sin ver (`inClass: false` marca a quien ya no está). Así nadie borra el rastro saliéndose. Lo de otras clases o de amigos de fuera, nunca.
- **Avisos**: `GET /api/groups` lleva `"messageAlerts": { "12": { "n": 2, "help": 1, "waiting": 3 } }` (por clase; solo las que tienen; `help`, cuántos parecen pedir ayuda; `waiting`, alumnos que esperan el visto bueno, que no cuentan en `n` y es siempre 0 con los mensajes apagados), `GET /api/me` → `notices.messageAlerts` `{ n, help, waiting }` (el total; ceros si no es profe) y, en vivo, `cw_message_alert`. Con `help` se dice primero
  «Puede que alguien pida ayuda» (`mis-clases/avisos.js`).
- **Recomendado en pantalla**, al encenderlo y en la pestaña: «El filtro no entiende lo que lee: se le escapan muchos mensajes que hacen daño. Lee las conversaciones de vez en cuando.» Y con una petición de ayuda: «Puede ser una broma o puede ser de verdad. Habla con
  tranquilidad con quien lo ha escrito y sigue el protocolo de tu centro.» Si es urgente, delante y en negrita: «No lo dejes para mañana.» Si lo escribió en varios mensajes, al final: «La barra / separa mensajes que escribió seguidos.»
- **Panel del profe**: `GET /api/teacher/control` lleva `"messages": false`; `PATCH` `{ "messages": true }`. En `control` (`/api/me` y `control_changed`), `messagesOn`. Va al revés que los demás: nace **apagado** y solo lo enciende un `true` guardado. La versión publicada no
  conoce esa clave: si alguien toca su panel allí, al volver está apagado. Texto: «Mensajes escritos por los alumnos» · «Deja que dos alumnos de la misma clase, si son amigos, se escriban mensajes cortos con sus palabras dentro de un crucigrama. Tú puedes leerlos en Mis clases. Los mensajes preparados funcionan siempre.» Al encenderlo, si alguien espera el visto bueno, se abre la lista; mientras quede alguien, sale una línea debajo del interruptor.

### 12.5 Avisos en vivo

| `t` | A quién | Datos |
|---|---|---|
| `cw_send_new` | quien lo recibe | `{ id, from, kind: 'message' }` («Un mensaje de Nora»). Sin texto. En los demás envíos no lleva `kind` |
| `cw_send_done`, `cw_send_gesture` | como en §6.7 | tras una queja, a quien se quejó no le llega ninguno de los dos de esa persona |
| `class_waiting` | el profe de la clase | `{ groupId }`. Ha entrado alguien y espera el visto bueno. Solo con los mensajes encendidos; no enseña ningún aviso encima, solo pone los números al día |
| `class_approved` | el alumno | `{ groupId, groupName }`. Su profe le ha dado el visto bueno. Solo con los mensajes encendidos |
| `class_friend_approved` | sus amigos de esa clase que ya lo tenían | `{ groupId }`. No enseña nada: quien tenga abierta la pantalla de escribirle la pone al día sin perder lo escrito |
| `cw_message_alert` | cada profe de una clase compartida | `{ groupId, kind: 'report' \| 'help', urgent }`. Sin nombres ni texto. Con `help`: «Puede que un alumno de una de tus clases pida ayuda.», y si es urgente, «Míralo hoy.» |

### 12.6 Datos (migración 530)

| Tabla | Qué guarda |
|---|---|
| `crossword_messages` | cada mensaje enviado o parado: de quién, a quién, texto, motivo, tablero con sus pistas, queja, si lo han visto todos sus profes, si solo vale entre compañeros (`classmates`) y si se ha retenido (`held`) |
| `crossword_message_groups` | en qué clases estaban al escribirlo: lo que decide qué profe lo ve. `both = 0`: solo quien lo escribió (petición de ayuda a alguien de fuera). `reviewed_at`: el «visto» de esa clase |
| `crossword_message_stops` | alumnos a los que un profe ha parado los mensajes, por clase. Salir de la clase no lo quita |
| `crossword_message_quiet` | quién se ha quejado de quién y cuándo. No se borra con el mensaje, sino cuando lo ve el profe, la quita quien se quejó, dejan de ser amigos o se borra una de las dos cuentas |
| `class_group_members.message_ok_at` | cuándo le dio su profe el visto bueno; `NULL`, lo espera. Se va con la fila al salir de la clase |
| `crossword_sends.gesture_held` | gestos que no se le enseñan a quien iban, por una queja: 1, el de quien lo mandó; 2, el de quien lo recibió |
| `crossword_sends.to_hidden` | no sale en la bandeja de quien lo recibe: se quejó o está retenido |

- Un envío de mensaje es una fila de `crossword_sends` con `puzzle` `m-<id>` y su jugada es `s-<id>`. `crosswordContent.get('m-…')` abre el tablero guardado, así que **sobrevive a cambios de los bancos**.
- **Se borra** a los **60 días**, lo enviado y lo parado (al arrancar y cada 6 horas), y al borrar la cuenta de cualquiera de los dos. Un disparador de la base borra con cada mensaje su envío y la jugada, que lleva el texto: funciona aunque la cuenta se borre desde la versión publicada.
- La vista previa vive en memoria: lo que no se envía no se guarda. Lo parado por no caber, tampoco.
- **Volver a la versión publicada**: probado con una base con mensajes resueltos, sin resolver y un alumno parado. Arranca, entra, y borrar allí la cuenta de quien mandó uno se lleva el mensaje, el envío y la jugada
  del otro. Allí nadie ve el visto bueno ni las quejas: quien entra en una clase queda pendiente (la columna nueva admite `NULL`) y quien sale lo pierde, igual que aquí. Una queja no frena nada mientras corre la publicada, que tampoco tiene mensajes ni crucigramas que frenar.
  Al volver aquí siguen los demás, el alumno sigue parado y el interruptor está apagado si allí alguien ha tocado su panel. Allí, mientras tanto, la descarga de datos (zona de adultos) trae también los mensajes recibidos y, en la de quien molestó, **quién se ha quejado de esa persona y cuándo**: mientras corra la publicada no se entregan descargas.
- La descarga de datos de una cuenta lleva lo que ha escrito, el visto bueno de sus clases y de quién se ha quejado, no quién se ha quejado de ella, ni lo que no ha llegado, ni lo que otros le han escrito.

### 12.7 Privacidad (lo que dice `views/privacidad.js`)

- **Resumen**, tercera tarjeta: «Sin chat libre» → «Entre jugadores, emojis, frases y mensajes preparados. Escribir con sus palabras, solo en la misma clase, con el visto bueno del profe y si lo enciende.»
- **Qué se guarda**, punto nuevo tras «Los crucigramas»: «**Los mensajes secretos** (un crucigrama que esconde un mensaje corto): quién lo manda, a quién, qué dice y cuándo. También los que el juego no ha dejado enviar, si a alguien no le ha gustado alguno y a qué alumnos les ha parado los mensajes su profe. **Se borran solos a los 60 días**, o antes si se
  borra la cuenta de cualquiera de los dos. De quién no quiere recibir nada, tras «Esto no me ha gustado», se guarda hasta que lo revisa su profe, lo cambia quien se quejó o dejan de ser amigos; entonces, durante un mes, tampoco le llegan sus solicitudes.»
- **Clases y deberes**, en «Qué ve el profe»: «**Los mensajes secretos** entre alumnos de su clase: los enviados, los que el juego ha parado y los que alguien ha marcado con «Esto no me ha gustado». Puede borrarlos y parar los mensajes de un alumno; eso sigue valiendo aunque el alumno se salga de la clase. Si un mensaje parece pedir ayuda, no se envía y le sale un aviso, aunque fuera para alguien de otra clase (en ese caso no se le dice para quién).» En «Al salir de la clase», añadir: «Los mensajes que ya se habían escrito
  con compañeros de esa clase los sigue viendo mientras quede en ella uno de los dos o haya algún aviso sin revisar, hasta que se borran a los 60 días. Si borra la clase, deja de verlos.» En «Qué no ve», «los amigos» pasa a «la lista de amigos».
- **Al jugar con otras personas**: «No pueden enviarse mensajes» → «**Mensajes secretos**: a un amigo se le puede mandar un mensaje preparado. Escribir con sus propias palabras (24 letras como mucho) solo se puede **entre amigos que están en la misma clase, con el visto bueno de su profe a los dos y si lo ha encendido**; viene apagado. Los mensajes de cariño, solo entre compañeros de clase. Un filtro frena muchos mensajes que hacen daño o dan datos personales, **pero no todos**: por eso
  el profe puede leerlos, y quien recibe uno puede pulsar «Esto no me ha gustado»: deja de llegarle todo lo de esa persona.» El punto de crucigramas entre amigos, «sin ningún texto», vale solo para los ya hechos.
- **Copias de seguridad**: «Si se borra una cuenta o un mensaje, sigue estando en las copias que se hicieron antes.»
- **Niños y niñas**: «y no hay mensajes libres» → «y los mensajes escritos por los alumnos vienen apagados».

### 12.8 Pantallas: cómo han quedado

**Escribir**, `#/crucigramas/mensaje` (`?para=<id>` salta la elección): `views/cruci-mensaje.js`, en tres pasos (a quién · qué le dices · míralo y envíalo).
- Se llega desde «Enviar a un amigo» («Mejor, un mensaje secreto»), desde Amigos («Mensaje»), desde la bandeja («Escribir un mensaje» y «Contestar») y desde el final de un mensaje.
- `cruci-mensaje/cuentas.js` cuenta palabras y letras mientras se escribe: lo que sobra sale en morado y se dice cuánto; nunca se corta lo escrito, y lo que sobra no apaga el botón (`sends`). Decide el servidor.
- Si con ese amigo no se puede escribir, no hay casilla ni botón: una frase (`why` → texto) y los preparados. Si el profe lo enciende, lo apaga o le da el visto bueno con la pantalla abierta, se vuelve a preguntar.
- Quien espera el visto bueno lo lee también en `#/mis-clases`, bajo el nombre de su clase, y al dárselo le sale un aviso. Con los mensajes apagados no se le dice nada: no hay qué esperar.
- Un rechazo sale arriba, en una nota verde con el texto del servidor, y lo escrito se queda. El de ayuda (`reason: 'help'`) abre una ventana propia (`online/cruci-message.js`, `openCare`) que solo se cierra con «Vale» y se puede escuchar.

**Jugar**: el tablero reparte las filas en hojas (`art/crucigramas/hojas.js` y `tablero.js`), con pestañas debajo que llevan ✓ al completarse.
- Se cambia de hoja tocando la pestaña o con RePág y AvPág. Sola, al acertar la última fila que faltaba, al bajar con el teclado, al destapar con la Llave una casilla de otra hoja y al escribir en «¡Ya la sé!».
- Entre palabras del mensaje queda media casilla y cada una tiene su columna dorada. Si una palabra sigue en la otra hoja, acaba en «…».
- Final: `messageLines` elige los renglones con los que las letras salen más grandes, sin partir palabras. «Contestar» es el botón principal; «Esto no me ha gustado» está bajo la postal, también al adivinarlo antes de tiempo y en la bandeja.
  Mientras alguien se queja no salta ninguna celebración encima.

**Visto bueno**: `mis-clases/profe-visto-bueno.js`. El mismo recuadro en «Alumnos» y en «Mensajes»: uno a uno, «A todos» (lista con los apodos, todos marcados) y «Quitar de la clase». Con los mensajes apagados queda plegado y sin número, diciendo que no corre prisa. La misma lista, con todas las clases, se abre al encender el interruptor en el Panel.
«Ver quiénes son», en el Panel, la abre de otra manera (`marked: false`): **nadie marcado**, «Marcar a todos» y «Quitar de la clase» en cada fila, porque quien queda puede ser justo a quien el profe acaba de quitarle la marca. Quien espera en una clase y ya puede escribir por otra lee con quién le falta, no que no puede.

**Algo retirado a medias** (dejaron de compartir clase, lo borró un profe, ya no son amigos): el 404 de una partida recibida abre una ventana tranquila («Este mensaje ya no está. No has hecho nada malo.») y vuelve a la bandeja.

**Profe**: `mis-clases/profe-mensajes.js`, pestaña «Mensajes» de la clase (`?ver=mensajes`). Avisos sin ver: franja en la clase, cinta en su tarjeta de Mis clases, texto en Inicio, número en el menú y aviso en vivo; si alguno parece pedir ayuda, lo dice delante. Al borrar una clase con avisos sin ver, la confirmación lo recuerda.
En una conversación, «Ver anteriores», «Ya lo he visto» y «Borrar» no mueven lo que se está leyendo ni pierden las páginas ya cargadas, y el foco pasa al mensaje de al lado. «Verlo» baja hasta lo que está sin ver. Al parar a un alumno con la entrada de la clase abierta, se recuerda cerrarla: con el código podría volver con otra cuenta.
El interruptor está en el Panel del profe → Crucigramas y no cuenta en «Todo está encendido».

**El id de un mensaje** se mira antes que el de un mapa en `parsePuzzleId`: 'm-10' tiene la misma forma que 'pirata-10', y del 10 al 99 no se podían abrir.

## 13. Gigantes y nivel experto (25-dic, decisión del dueño)

Contrato de esta tanda. Dos cosas **voluntarias** que se abren al completar los 20 de un mapa: su **gigante** (una frase, en dos hojas) y su **nivel experto** (los mismos 20, con una tercera pista y sin ayudas). Nada de lo que ya había depende de ellas: ni abrir mapas o zonas, ni el 100 % del mapa, ni ningún logro anterior. No se compran, no se juegan en línea, no se envían y no salen en el diario.

Los 240, los diarios y la reserva en línea **no cambian**: ni palabras, ni posiciones, ni `rev`. `node tools/crosswords/build.mjs --comprobar` lo mira.

### 13.1 Identificadores y datos (sin migración)

| | Gigante | Experto |
|---|---|---|
| Id (`giantPuzzleId`, `expertPuzzleId`) | `g-pirata` | `x-pirata-07` |
| `parsePuzzleId` | `{ kind: 'giant', map }` | `{ kind: 'expert', map, n, zone, base: 'pirata-07' }` |
| `crossword_plays.play` **y** `.puzzle` | `g-pirata` | `x-pirata-07` (nunca `pirata-07`) |
| `stars` | 1 a 3 | 1 = corona |
| `paid_stars` | estrellas cobradas | 1 = corona cobrada |
| `rev` | el suyo | el de su `base` |

- Usan la tabla de siempre: **no hay migración**. Copia de seguridad, borrar la cuenta (`ON DELETE CASCADE`) y sacar sus datos ya incluyen esa tabla.
- `puzzle` tiene que ser el mismo id que `play`. Con `pirata-07` en `puzzle`, la versión anterior ofrecería «Seguir» con una jugada que no sabe abrir, y `doneElsewhere` y `donePuzzle` lo tomarían por el normal.
- `progressOf` busca con `GLOB '[a-z][a-z]*-[0-9][0-9]'`, que **no** ve ninguno de los dos (el segundo carácter es un guion): así no suman en mapas, zonas ni estrellas. Lo suyo se lee en otra consulta (`play GLOB 'g-*' OR play GLOB 'x-*'`).
- El `Puzzle` de experto (`lib/crosswordContent.js`) es el de su base con `e` y `h` cambiadas por `n` y sin dibujos: no puede escaparse una pista más fácil. El del gigante lleva `sheets` (§12.3).

**Vuelta atrás, comprobada** con la versión publicada arrancada sobre una base de datos con gigantes y expertos a medias y terminados, sus contadores, sus logros y el marco `gigante-barrio` puesto: el progreso sale igual, no ofrece «Seguir» con ellos, abrirlos da 404 y todas las pantallas se pintan sin errores. El avatar sale sin marco. Al volver a la versión nueva, lo que estaba a medias sigue donde estaba.

### 13.2 Contenido

- **Experto**: campo `n` (≤ 90) en cada entrada de `content/crosswords/<mapa>.json` que sale en uno de los 20 de ese mapa, y en ninguna otra. En los doce primeros mapas son 1.575.
- **Gigante**: clave `giant` del mismo archivo, a mano: `{ s, t, words: [{ w, z, e, h, x? }] }`, una palabra por letra de la frase y en su orden. `t` es lo que dice tu guía al descubrirla.
- **Montado aparte**: `build.mjs` escribe `content/crosswords.giants.json` (`{ version, maps: { pirata: { m, s, h: [{ g, r: [[palabra, letra que cae en la columna]] }] } } }`, la forma de los mensajes) y no toca `crosswords.puzzles.json`. El montador (`tools/crosswords/especiales.mjs`) elige la letra: el tablero más estrecho, con la columna lo más centrada que se pueda y sin que en otra columna se lea algo feo. No hay azar.
- Una vez publicado un gigante, cambiar una palabra, su orden o la frase cambia su `rev`: quien lo tenga a medias empieza de nuevo. Corregir pistas, curiosidades o `t` no cambia nada.
- **Mapa sin acabar**: el juego arranca igual y ese mapa no ofrece lo que falte. `crosswordContent.hasGiant(map)` y `hasExpert(map)` (este, solo con las 20 completas).

Herramientas: `node tools/crosswords/revisar.mjs pirata` (errores, lo que mirar, lo que falta y el gigante pintado), `--todo` (todos los que tengan banco), `build.mjs --ver g-pirata`. `validate-packs.mjs` y `tests/unit/crucigramas-especiales.test.js` comprueban lo que haya escrito.

### 13.3 Medidas del tablero (medido en pantalla)

Lado de la casilla, en px, con 13 columnas (12 letras de palabra como mucho) y la pista a tres renglones. «G» = letra grande de Ajustes.

| Filas por hoja | 360×640 | 390×844 | 844×390 | 820×1180 | 1366×768 | 360×640 G | 390×844 G | 844×390 G | 820×1180 G | 1366×768 G |
|---|---|---|---|---|---|---|---|---|---|---|
| 8 | 25,4 | 27,6 | 28,7 | 59,3 | 57,5 | 17,0 | 27,4 | 26,3 | 51,1 | 51,0 |
| **9** | **23,3** | **27,6** | **25,7** | **56,6** | **57,5** | **15,2** | **27,4** | **23,5** | **45,7** | **51,0** |
| 10 | 21,0 | 27,6 | 23,2 | 51,2 | 53,6 | 13,8 | 27,4 | 21,3 | 41,4 | 51,0 |

En los móviles pequeños manda el alto, no el ancho: con 11, 12 o 13 columnas la casilla de 360×640 mide lo mismo (23,3). Por eso se queda en `GIANT` (`shared/crosswords.js`):

- **13 columnas, 6 letras a cada lado, palabras de 5 a 12 letras.**
- **2 hojas de 9 filas como mucho.** La frase se parte siempre entre dos palabras.
- 14 a 18 letras, dos palabras o más.

**Obligatorio en la pantalla**: con letra grande, a 360×640 la casilla sale de 15 px, y eso no se lee ni se toca (con 10 filas, 14: a los mensajes ya les pasa). En los tableros con hojas la casilla no puede bajar de **22 px**: si no cabe, el tablero se desliza, la fila elegida se ve siempre y las pestañas quedan fuera de lo que se desliza. Probado con CSS añadido (`max(1.5rem, …)`): sale de 25,5 px y solo se pierden de vista las dos últimas filas.

### 13.4 Cuándo se abre cada cosa

- Los dos a la vez, con **los 20 del mapa terminados** en el camino normal (`missingForExtras(done) === 0`), con las estrellas que sean. A quien ya los tenga se le abren al actualizar: se calcula, no se guarda.
- Los 20 de experto se abren todos juntos, sin zonas ni orden.
- **Cuentas de profe: abiertos desde el principio**, como todo lo demás (docs/CONTROL.md §1.6). No se le anuncian: ni la cinta «¡Gigante abierto!» de Inicio, que a un profe solo le recuerda los que ha dejado a medias,
  ni `openedZone`, `openedMaps`, `openedGiant` y `openedExpert` al terminar un crucigrama. `zoneDone` y `mapDone` sí llegan: eso lo ha hecho él.
- Si se retira el contenido de un mapa, sus jugadas a medias se guardan pero dan 404, como cualquier crucigrama que ya no está; vuelven si vuelve el contenido.

### 13.5 Reglas

| | Gigante | Experto |
|---|---|---|
| Pistas | fácil o de reto, según curso y Ajustes; se puede pedir la otra | la de experto; `?pistas=` no cambia nada |
| Ayudas | las cuatro, de las guardadas | **ninguna** |
| Adivinar antes de tiempo | sí, la frase entera, 3 intentos | no: esa secreta ya se sabe del normal y destaparía una letra de cada fila |
| Al fallar | se borran solo las letras malas | igual: nadie se queda atascado |
| Marca | 3★: ≤ 5 ayudas y ningún Susurro · 2★: ≤ 10 y ≤ 2 Susurros · si no, 1★ | corona, al terminarlo |
| Repetir | sí; paga solo las estrellas nuevas | sí; no paga |

`allowsHelps(kind)`, `allowsSending(kind)` y `crosswordStars(board, kind)` lo dicen para servidor y cliente. `boardStars(board, kind)` necesita el `kind` del crucigrama.

### 13.6 Premios

`GIANT_PRIZES`, `EXPERT_PRIZES` y `crosswordPrize({ kind: 'giant' | 'expert', … })`. Todo una sola vez por cuenta, dentro de la transacción que cierra la jugada.

**Gigante** (16 filas, el caso medio):

| | |
|---|---|
| Fila propia | 6 monedas y 30 XP |
| Estrella nueva | 20 monedas |
| Adivinar la frase | 2 monedas por letra tapada, hasta 30 |
| Terminarlo | 40 XP |
| La primera vez, fuera del tope diario | 2 gemas, cofre de plata y marco `gigante-<mapa>` |

**Experto**: por corona, 5 monedas por fila y 15 más, y 25 XP por fila y 20 más. Las 20 coronas de un mapa: 150 monedas, 3 gemas y cofre de plata (fuera del tope, como completar el mapa).

Cuentas (tiempos **estimados**, no medidos con niños). Lo de hoy da entre 17 y 28 monedas y entre 42 y 86 XP por minuto (§6.5):

| | Minutos | Monedas | XP | Por minuto |
|---|---|---|---|---|
| Gigante, 5.º y 6.º | 7 | 156 a 186 | 520 | 22 a 27 · 74 |
| Gigante, 1.º y 2.º | 13 | 136 a 156 | 520 | 10 a 12 · 40 |
| Corona (6,6 filas de media) | 2,2 | 48 | 185 | 22 · 84 |

- `coins` y `xp` van con `gameCoins: true` (tope diario de monedas por jugar). Gemas, cofre, marco y las 150 del mapa, aparte: `reason: 'crossword_giant'` y `'crossword_crowns'`.
- Con menos de la mitad de las filas propias (`earnsPrize`) el gigante cuenta como hecho, pero no da nada: ni monedas, ni gemas, ni cofre, ni marco. Se cobran la primera vez que lo termine llegando a la mitad, que es cuando `paid` pasa de 0 a 1.

### 13.7 Contadores, logros, misiones y perfil

| | Gigante, primera vez | Experto, primera vez |
|---|---|---|
| `cw:giants` / `cw:crowns` / `cw:crown_maps` (nuevos) | +1 | +1 · +1 al completar las 20 |
| `cw:done`, `cw:stars`, `cw:maps` | no | no |
| `cw:secrets`, `cw:clean` | sí, como cualquiera | **no** |
| Barra de ayudas y misiones (`first`) | sí, uno | **no** (`first: false`, `newStars: 0`) |

Logros nuevos, en «crucigramas», con el ayudante `cruci()`:

- `cruci-gigantes`, «Cazagigantes», `cw:giants`: 1 (60 monedas), 4 (200 y 2 gemas), 12 (500 y 6 gemas).
- `cruci-coronas`, «Cabeza coronada», `cw:crowns`: 10 (60), 60 (200 y 2 gemas), 240 (600 y 8 gemas).

`crosswords.records()` añade `giants` y `crowns`; el perfil y las estadísticas enseñan su casilla solo si no es cero.

### 13.8 API (campos nuevos; ninguna ruta nueva)

- `GET /crosswords`: cada mapa añade
  - `giant: { play: 'g-pirata', open, started, stars, missing } | null` · `expert: { open, crowns, missing } | null`. `null` = ese mapa todavía no lo tiene: no se enseña nada. `missing` = crucigramas que faltan para abrirlo.
  - `resume.kind` puede ser `'giant'` o `'expert'` (con `n`).
- `GET /crosswords/maps/:map`: lo mismo en `map`, y en cada nivel `expert: { play: 'x-pirata-07', crown, started } | null` (`null` si no está abierto o no lo hay).
- `POST /crosswords/plays { play }`: acepta los dos. Cerrado: 403 `locked`, `{ reason: 'giant' | 'expert', missing }`, «Te faltan 3 crucigramas para abrir el gigante.» Sin contenido: 404.
- PlayView: `kind: 'giant' | 'expert'`; en experto `clues: 'expert'` y `secretPrize: 0` (`bag` llega igual, pero no se usa). En el gigante, `board.sheets` y, al saberse, `board.secret.word` («LA PLAZA DEL BARRIO», con espacios) y `phrase`.
- `POST …/help` y `POST …/secret` en experto: 409 `conflict`, `{ reason: 'expert' }`, «En experto se juega sin ayudas.» No gasta nada.
- `finished` añade:
  - En el nivel que completa el mapa: `openedGiant: 'g-pirata' | null`, `openedExpert: 'x-pirata-01' | null`.
  - En experto: `crown: { new, count, total: 20, mapDone }`, y `next` = la siguiente sin corona, o `null`.
  - En el gigante: `frame: 'gigante-pirata' | null` (el que acaba de ganar). También va en `rewards.items`.
  - `parts.map` lleva las 150 de las 20 coronas; `parts.stars`, lo de la corona.
- Enviar (`crosswordSends.send`): 409 `conflict`, `{ reason: 'not_sendable' }`, si es un gigante o un experto. Ojo: ahí los mensajes tienen su propio motivo (`not_forwardable`), que sigue igual.
- La frase, la solución y las pistas del normal no salen nunca antes de tiempo: todo pasa por `boardView()`. Nada de esto va a `public/` ni a `shared/`.

Lo que se ha concretado al programar el servidor:
- `openedGiant`, `openedExpert`, `crown` y `frame` van en todos los `finished`, `null` cuando no tocan (los dos primeros, siempre `null` en una cuenta de profe: ya los tenía abiertos). Un `last` guardado de antes no los trae.
- El 409 `not_sendable` sale también con uno sin terminar, y el 409 `expert`, también con uno ya terminado.
- El marco de un gigante que no está en el servidor no sale en la tienda ni en la colección, salvo a quien ya lo tenga: no se puede ganar.
- El evento `crossword_done` de un experto lleva `first: false` y `newStars: 0`, así que ninguna misión lo cuenta.

**Pestañas con la versión anterior**: `VIEWS_VERSION = '9'` (hecho). Una pestaña de antes no usa los campos nuevos; al pedir otra pantalla ve «Hay una versión nueva del juego».

### 13.9 Pantallas y estados

**Mapa** (`#/crucigramas/mapas/:map`)
- *El gigante*, al final del camino, tras el nivel 20. Cerrado: su silueta con candado y «El gigante de La isla pirata. Completa los 20 y se abre: te faltan 3». Abierto: destaca y lleva a jugar (la primera vez en ese aparato, pasando por la ventana que enseña el marco). A medias: «Seguir». Hecho: sus estrellas, y se puede repetir.
- *Experto*: un conmutador «Normal · Experto». Cerrado, con candado; al tocarlo lo explica: «Los mismos 20 con pistas más difíciles y sin ayudas. Se abre al completar el mapa.» En experto cada nivel enseña corona o hueco de corona, y el título, «7 de 20 coronas».
- El botón de abajo propone lo que toca: el nivel a medias, o si no el siguiente normal; con el mapa hecho, el gigante si falta; después, «Ganar coronas», que pasa al mapa en experto y no entra a jugar sin avisar.
- Al volver de un experto se vuelve al mapa en experto. Si el servidor manda `null`, no hay ni hueco ni candado.

**Álbum de mapas**: el sello añade el gigante que espera (su dibujo) o la marca del hecho, y las coronas; con las veinte, papel dorado y matasellos «CORONADO». **Inicio**: «Seguir» con «El gigante de La isla pirata» o «Experto · Nivel 7».

**Partida**
- *Gigante*: cabecera con su nombre y las estrellas que quedan (`crosswordStars(v.board, v.kind)`). Dos hojas, con lo de §12.8; ayudas de siempre; «frase» en vez de «palabra secreta» o «mensaje».
- *Experto*: en la cabecera, una corona en lugar de las tres estrellas. **Sin barra de ayudas** (tampoco «¡Ya la sé!», ni las teclas 1 a 5) y sin «Otra pista»; el sitio que dejan es para el tablero. La primera vez, tu guía dice: «Aquí no hay ayudas, pero las letras buenas se quedan.»
- Sin «Enviar a un amigo» en ninguno de los dos, tampoco al final.

**Final**
- *Gigante*: la frase en renglones (`messageLines`), lo que dice tu guía, estrellas y premios, y el marco con «Ponérmelo». Al repetir, sin marco ni cofre.
- *Experto*: una corona grande y «7 de 20», y «Siguiente»; al llegar a 20, la celebración del mapa coronado.
- *Mapa completo*: anuncia los dos que se abren, con un botón para el gigante. No empuja: «Volver al mapa» sigue estando.

**Colección y tienda**: los doce marcos salen cerrados con «Completa el gigante de la isla pirata». Sin precio. A diferencia de los demás, se ven con algo de color, y la chapa dice cuál es: «Gigante del barrio».

### 13.10 Qué archivos toca cada parte

| Parte | Archivos |
|---|---|
| **Contrato** (hecho) | `shared/{crosswords,catalog,version}.js`, `server/lib/{crosswordBoard,crosswordContent,messagePuzzle}.js`, `server/services/crosswordContent.js`, `tools/crosswords/*`, `tools/validate-packs.mjs`, `tests/unit/crucigramas-especiales.test.js`, `tests/fixtures/crosswordSpecials.js`, este § |
| **Escribir** (un archivo por mapa) | `content/crosswords/<mapa>.json`, y nada más |
| **Servidor** | `server/services/{crosswords,crosswordSends,shop}.js`, `server/data/achievements.js`, `server/routes/crosswords.js`, `tests/integration/crucigramas-especiales*.test.js`, `docs/API.md` |
| **Mapa e inicio** | `public/js/views/cruci-{mapa,mapas,inicio}.js` y sus hojas, `cruci-partida/textos.js`, `art/crucigramas/{atlas,mapas,iconos}.js` |
| **Partida y final** | `public/js/views/cruci-partida.js`, `cruci-partida/{comun,final,mapa-completo,ayudas}.js`, `ui/cruci-board.js`, `art/crucigramas/{tablero,hojas}.js`, `tablero.css`, `css/views/cruci-partida.css` |
| **Marcos** | `public/js/art/avatars.js` (los doce `style` de `shared/catalog.js`; mientras no estén, sale un anillo) |
| **Perfil y colección** | `public/js/views/perfil/crucigramas.js`, `logros/iconos.js`, `tienda/piezas.js`, `coleccion.js` |

- `cruci-partida/textos.js` es de «Mapa e inicio»: «Partida y final» pone sus textos en `comun.js`.
- `node tools/crosswords/build.mjs` (que escribe `crosswords.giants.json`) lo ejecuta **quien une**, con los doce acabados. Quien escribe usa solo `revisar.mjs`.
- `shop.js`: `howToGet` necesita `case 'giant'` («Completa el gigante de la isla pirata.»). El marco se entrega en la misma transacción que cobra, así que `progression.js` no tiene que reponerlo.
- **Foto de los módulos comunes**: `tests/fixtures/vistas-version.json` está hecha con la versión 9 y lo compartido de aquí. Si una pantalla pide después algo nuevo a `ui/`, `art/`, `core/` o `shared/`, `tests/unit/aula-version-vistas.test.js` lo dice: la versión ya no se sube más, y la foto la rehace **quien une**, al final. Lo que una pantalla reparte con `import()` sigue teniendo que enlazar en una pestaña con la versión publicada (docs/CLIENT.md §4.10 quater): lo nuevo, a un archivo nuevo o con `import * as`.
- Para probar ya, sin esperar a los textos: `writeSpecials()` de `tests/fixtures/crosswordSpecials.js` en los tests, y una carpeta de contenido de muestra con `CONTENT_DIR` al arrancar.

### 13.11 Pantallas: cómo ha quedado (25-dic)

**Dónde está cada cosa**
- `views/cruci-partida/especiales.js` y `css/views/cruci-especiales.css`: lo que comparten todas. `openExtra(ctx, { que: 'gigante'|'experto', map, info })` es la ventana que explica (tres dibujos con su frase, la barra «17/20» si está cerrado y «Escuchar»); `frameCard()`, el marco con «Ponérmelo»; `expertLook(el, map)`, el aire de noche; `guideBubble()`, lo que dice tu guía la primera vez en ese aparato (`firstTime()`, en `localStorage` `tg:cruci:visto`).
- `views/cruci-partida/textos.js`: las cuentas, sin nada de página. `loQueToca()` decide el botón del mapa; `estadoGigante()`, `gigantesPorHacer()`, `siguienteCorona()` y `rutaMapa()`. Las prueba `tests/unit/crucigramas-pantallas.test.js`.
- `mapArt({ giant, crown })` (`atlas.js`): `giant` es el de la API más `onOpen`; con `crown`, el mapa sale de noche y cada parada lleva su corona. `mapTitleArt({ crowns })`, «7 de 20 coronas». `atlasArt(maps, { extra })`, lo de más de cada sello.

**Mapa**
- El modo va en la dirección: `#/crucigramas/mapas/pirata?nivel=experto`. Se cambia sin recargar la pantalla, y por eso volver de una partida, o recargar, deja en el mismo sitio. Con «Volver» se sale a los mapas, no al otro modo.
- La explicación del experto sale sola la primera vez que se entra; cerrado, cada vez que se toca. La del gigante, mientras está cerrado y la primera vez que se va a jugar uno en ese aparato, con «¡A jugar!»: si no, quien ya tenga el mapa hecho no sabría que gana un marco. Van por ahí el mapa y el inicio: `goToGiant(ctx, { map, giant, go })`.
- En experto, el que está a medias va antes que los demás: ahí espera el guía, ahí se coloca el mapa y el botón dice «Seguir el 7» (`siguienteCorona()`).
- Con el móvil tumbado (menos de 30rem de alto) la cabecera va en un renglón, con nombres cortos en los botones («Gigante», «Coronas»); el nombre completo sigue en `aria-label`.
- Al terminar un gigante se vuelve a su mapa con él a la vista, y da un bote.

**Partida**
- Se abre por la primera fila que falta, y con ella su hoja: «¡A seguir! Te faltan 5 filas». Al acabar una hoja, «¡Hoja 1 terminada! Ya solo queda la otra». Las pestañas llevan la cuenta («Hoja 2 2/7»); con teclado, Re Pág y Av Pág. Los mensajes secretos de dos hojas también llevan la cuenta.
- Casilla mínima de 22 px (`max(22px, 1.35rem)`): si no cabe, se desliza el tablero (`.cru-rueda.se-desliza`), con las pestañas fuera y la fila elegida siempre a la vista. Solo pasa con letra grande a 360 × 640 y 844 × 390.
- `.cru-rueda` tiene que ser `position: relative`: `ajustar()` mide desde ella dónde está cada fila. Sin eso, con el globo de la primera vez puesto, la fila 1 quedaba tapada (letra grande, 360 × 640).
- Al adivinar la frase, la tarjeta la enseña entera, con lo de las dos hojas y el hueco que toca (`.cru-adivina__va`); el tablero sigue a la casilla (`look` en `update()`), y en pantallas bajitas las ayudas se esconden mientras tanto para que quepan las teclas.
- Con pestañas, los avisos bajan hacia la tarjeta de la pista, y tu guía no comenta mientras está el globo de la primera vez, que con el móvil tumbado va sobre la cabecera.
- El Susurro avisa de que se pierde una estrella solo si de verdad se pierde con ese.
- En experto no se montan la barra de ayudas ni «¡Ya la sé!», y las teclas 1 a 5 no hacen nada. Al tercer fallo se ofrece «Para luego», sin otra pista.

**Final**: el marco nuevo sale en su tarjeta y no se repite en los premios; los demás premios esperan a que lo toque (o 20 segundos más). Si se recarga la página antes, se vuelve a ofrecer. El botón grande de un gigante es siempre «Volver al mapa»: no propone otro. Las veinte coronas tienen su celebración (`verMapaCoronado`), con la corona grande de `experto.js`. Al completar un mapa se cuentan los dos que se abren, cada uno en su tarjeta, y «Volver al mapa» sigue estando. En un portátil con la barra del navegador puesta (960 px o más de ancho y hasta 736 de alto), si hay premios, puestos o gestos, van a la derecha de la palabra: el botón se ve sin bajar.

**Pestañas de la versión anterior**: lo que piden las piezas que se reparten con `import()` (el saludo del inicio llega hasta `comun.js`) va con `import * as textos`, como manda docs/CLIENT.md §4.10 quater.

**Pruebas**: `tests/integration/crucigramas-especiales-navegador.test.js` (con Playwright): cerrados y su explicación, seguir por la segunda hoja hasta ponerse el marco (también tras recargar) y volver al mapa, el primer gigante con letra grande en un móvil pequeño, y el experto sin ayudas, con el que está a medias y de vuelta a su mapa.

## 14. Ocho mapas más (25-dic, decisión del dueño)

De 12 a 20 (la lista, en §3). Cada uno lleva lo mismo que los de siempre: banco de 220 palabras y 30 secretas, 20 crucigramas, gigante, pista de experto, marco, gorro y dibujos.
**Norma del dueño: que no se repitan palabras** (§14.2).

### 14.1 Lo publicado no se mueve
- Los 240, los 12 gigantes, los diarios hasta el 31-ene-2027 y la reserva en línea salen igual, letra a letra. Lo vigila `tests/unit/crucigramas-nuevos.test.js` con sus huellas: si falla, no se cambian las huellas, se arregla lo montado.
- `CROSSWORD_MAPS` crece **solo por detrás**: el orden decide cuándo se abre cada mapa. En `tools/crosswords/bank.mjs`, `FIRST_MAPS` son los doce y `NEW_MAPS`, los demás.
- **Un mapa existe para el juego cuando tiene su banco y sus 20 montados** en `crosswords.puzzles.json`. Hasta entonces no sale en la lista, ni su marco en la tienda, ni como fondo de un mensaje, y un banco a medio escribir no estorba. No hay que encender nada.
- **Diario**: con los veinte montados, desde el 1-feb-2027 (`BUILD.dailyAgain`) se hace con todos los bancos, y una palabra tarda en volver el máximo que se pueda (`WIDE` en `build.mjs`: de 170 días para abajo). Montado: 130 días como poco y 164 de media (con los doce eran 60 y 89), 1.470 palabras distintas en vez de 809, cada mundo sale entre 14 y 19 veces y nunca dos días seguidos. Con más espera habría que tirar de palabras de 5.º y 6.º, y el diario lo juegan todos: ahora son el 24 %, y con los doce el 26 %. Quien vuelva a la versión anterior con un diario de esos a medias lo empieza de nuevo; los terminados siguen terminados. Hay que publicarlo **antes de ese día**; si se retrasa, se pasa la fecha a una que nadie haya visto.
- **Reserva en línea**: la de los doce, igual. **Mensajes**: con el fondo de uno de los doce, igual; con uno nuevo, además, las palabras de ese mapa.

### 14.2 Palabras sin repetir
- Ninguna palabra de un banco nuevo (filas, secretas y gigante) está en otro banco nuevo ni sale en los 240 o en los 12 gigantes. Tampoco una variante: plural, femenino, diminutivo o derivada evidente. Las de un banco publicado que no salen en sus mapas sí valen, con pista nueva.
- Lo comprueban `tools/crosswords/repetidas.mjs`, `revisar.mjs`, `validate-packs.mjs` y los tests. Al escribir, `reservas.mjs` reparte las palabras (`libre`, `reservar`, `soltar`, `banco`, `ver`, `buscar`); vale con varios a la vez.
- `excepciones.json` guarda lo que se deja pasar y su motivo: `parecida` (CASO no es de la familia de CASA) y `repetida` (la misma de verdad: **3 por mapa como mucho**, con pista muy distinta).
- Una secreta nueva no puede salir en la reserva en línea ni en un diario de antes del 1-feb-2027: la destriparía.
- **Cifras** (filas, secretas y gigantes de los mapas): los ocho nuevos sacan 1.270 palabras, todas distintas y ninguna de las 1.651 que ya salían en los doce. En los veinte hay 2.921 distintas; las 325 que salen en más de un mundo son todas de los doce primeros, que no se tocan.
- De Ñ, Q, X e Y bastan 2 palabras de cada (en los doce, 3): casi no quedan libres.

### 14.3 Cuándo se abren
Jugando, como los otros: uno cada 8 terminados. El 13, con 80; el 20, con 136. Quien ya lleve muchos encuentra varios abiertos. A la cuenta de profe le salen todos. Gigante y experto, como en §13.4.

### 14.4 Logros
Los de siempre **se quedan donde estaban**: `cruci-mapas` en 12 mapas, `cruci-gigantes` en 12 y `cruci-coronas` en 240. Nadie pierde uno ni se le aleja la meta. Tenerlo todo son tres nuevos, de un solo escalón:

| Logro | Pide | Premio |
|---|---|---|
| `cruci-album`, «Álbum completo» | los 20 mapas | 1.000 monedas y 12 gemas |
| `cruci-veinte-gigantes`, «Amistad de gigantes» | los 20 gigantes | 700 y 8 |
| `cruci-todas-coronas`, «Todas las coronas» | las 400 coronas | 800 y 10 |

Se publican con los veinte mapas a la vez: con menos, estos tres no se podrían conseguir.

### 14.5 Montar
```
node tools/crosswords/build.mjs --mapa castillo [--salida <carpeta>]   # solo ese; no toca content/
node tools/crosswords/revisar.mjs castillo                             # errores, repetidas, «n» que faltan y gigante
node tools/crosswords/build.mjs                                        # quien une, con todos: escribe crosswords.puzzles.json y crosswords.giants.json
```
Cada mapa nuevo tiene su propio azar: montado suelto o con los demás, sale lo mismo. No hay nada que juntar a mano.

### 14.6 Si se vuelve a la versión anterior
Probado con una copia de la 723ba9f y una base con mapas, gigante, corona, marco, envío, mensajes y logros de los nuevos: arranca, y se abren el inicio, los mapas, los envíos, el perfil, los logros, la tienda y los amigos. No borra nada de los mapas nuevos: deja de enseñarlos.
Lo único que falla es abrir un **mensaje secreto con fondo de un mapa nuevo**: la partida sale en blanco hasta que se actualice otra vez.

### 14.7 Pestañas abiertas
`VIEWS_VERSION = '11'`: una pestaña de antes no tiene los dibujos de los mapas nuevos y, al pedir otra pantalla, se recarga. Quien una rehace la foto al final:
`node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --foto > tests/fixtures/vistas-version.json`.

### 14.8 Qué archivos toca cada parte

| Parte | Archivos |
|---|---|
| **Contrato** (hecho) | `shared/{crosswords,catalog,version}.js`, `server/{data/achievements,lib/crosswordContent,lib/messagePuzzle,services/crosswordMessages}.js`, `tools/crosswords/*`, `tools/validate-packs.mjs`, los textos de `views/`, los tests y este § |
| **Escribir** (cuatro, dos mapas cada uno) | `content/crosswords/<mapa>.json` y `tools/crosswords/temas/<mapa>.json` de los suyos. `excepciones.json`, solo con `reservas.mjs` |
| **Dibujos** | `public/js/art/crucigramas/{mapas,puntos,gigantes,experto,iconos,atlas,portal}.js`, `{estampa,imagen,vida}.js`, `mapas/<mapa>.js`, `gigantes/<mapa>.js`, `public/img/crucigramas/`, `art/marcos-{gigantes,ilustrados}.js`, `art/guias/{gorros,<guía>}.js`, `public/dev/*` y el apartado «Arte» |
| **Quien une** | `content/crosswords.{puzzles,giants}.json` (con `build.mjs`), la foto de vistas y todos los tests |

Un mapa montado sin sus dibujos rompe la pantalla de mapas: `tests/unit/crucigramas-pantallas.test.js` lo dice.
