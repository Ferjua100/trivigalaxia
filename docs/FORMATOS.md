# Formatos nuevos: unir, ordenar y escribir

Contrato entre contenido, servidor y cliente. Lo que no dice este documento se decide como en SPEC.md, IMAGENES.md, CLASES.md y CONTROL.md.
Público: primaria (6-12 años), español de España. El dueño aprobó una maqueta: dos columnas de tarjetas blancas con borde de color y líneas del mismo color.

**Tocar el mapa** (`t: "tap"`) es el cuarto formato nuevo y tiene su propio contrato: docs/MAPAS.md. Con él la capacidad pasa a ser `formats: 2`.

**Contestar haciendo** (`t: "clock"`, poner el reloj, y `t: "pay"`, pagar con monedas) son el quinto y el sexto: docs/HACER.md. Con ellos la capacidad pasa a ser `formats: 3`.

## 1. Los tres formatos

| `t` | Nombre visible | Cómo se juega |
|---|---|---|
| `match` | Unir parejas | Se toca una tarjeta de la izquierda y luego la suya de la derecha (o al revés). Sin arrastrar. 3 o 4 parejas |
| `order` | Ordenar | Se tocan las tarjetas en su orden: la primera que se toca recibe el 1, etc. 3 a 5 tarjetas |
| `write` | Escribir | Se escribe un número o una palabra, sin opciones |

```json
{ "id": "animales-1-201", "d": 1, "t": "match", "q": "Une cada animal con lo que nos da",
  "l": ["Gallina", "Vaca", "Abeja", "Oveja"], "r": ["Huevos", "Leche", "Miel", "Lana"],
  "li": ["dibujo:gallina", "dibujo:vaca", "dibujo:abeja", "dibujo:oveja"], "x": "…" }
{ "id": "mates-1-211", "d": 1, "t": "order", "q": "Ordena de menor a mayor", "o": ["12", "21", "35", "53"], "ends": ["Menor", "Mayor"], "x": "…" }
{ "id": "mates-2-221", "d": 2, "t": "write", "q": "¿Cuánto es 7 × 8?", "kind": "number", "a": "56", "x": "…" }
{ "id": "ingles-2-221", "d": 2, "t": "write", "q": "Escribe en inglés el nombre de este animal", "img": "dibujo:perro", "alt": "Un animal con collar", "kind": "text", "a": "dog", "ok": ["a dog"], "x": "…" }
```

- **match**: `l[i]` va con `r[i]`. Textos de hasta 28 caracteres, distintos dentro de cada columna. `li`/`ri` (opcionales): una referencia por tarjeta de esa
  columna (todas o ninguna, y distintas). `l`/`r` son SIEMPRE obligatorios: etiqueta accesible, informes y CSV; con dibujo, el texto se enseña al corregir
  (y si nombrarlo daría la respuesta, describe lo que se ve). Cada tarjeta tiene UNA sola pareja posible: si un segundo emparejamiento es defendible, la pregunta está mal.
- **order**: `o` está en el orden BUENO. Hasta 34 caracteres. `oi` opcional (todas). `ends` opcional: dos rótulos de hasta 14 caracteres para el principio y el final.
  Sin empates ni órdenes discutibles. El enunciado dice siempre en qué sentido («de menor a mayor», «de lo más antiguo a lo más reciente»).
- **write**: `kind` = `number` (con `unit` opcional de hasta 10 caracteres, que se pinta al lado y no se escribe) o `text`. `a` de hasta 24 caracteres.
  `ok`: hasta 8 respuestas igual de buenas. Solo si la respuesta es inequívoca y corta; en Fácil, números o palabras de hasta 6 letras.
- `img` + `alt` valen en los tres, encima de las tarjetas; en `match` y `order`, solo si de verdad hace falta (en el móvil ocupa mucho).
- `q` ≤ 110 caracteres en `match` y `order`, 150 en `write`. `x` ≤ 180 y obligatoria.

**Contenido oficial**: `content/format-questions/<planeta>.json` = `{ "id", "questions": [...] }`, ids `<planeta>-<d>-<NNN>` desde **201**. Los otros ficheros no se tocan.
Como mínimo, por planeta (cuántas hay: docs/SPEC.md §3): **40 de unir** (10 por dificultad) y **40 entre ordenar y escribir** (10 por dificultad; el reparto según el tema, mínimo 8 de cada en total salvo que el tema no dé para ello).
En Fácil, al menos 7 de las 10 de unir llevan dibujos. Que falte el fichero de un planeta no es un error.

## 2. `shared/formats.js` (servidor y cliente)

Módulo puro, la ÚNICA fuente de estas reglas: `NEW_FORMATS`, `FORMAT_NAMES`, límites, `timeFactor(t)`, `normalizeWritten(kind, texto)`, `isWrittenRight(q, texto)`,
`answerText(q, respuestaOriginal)` («Gallina → Huevos · Vaca → Leche», «12 → 21 → 35», «56»; también para los dos tipos de siempre), `formatErrors(q)` (lo comparten el validador y los paquetes de profe).

- **Normalizar texto**: minúsculas, sin tildes (la ñ se conserva), sin puntuación al principio y al final, espacios seguidos como uno y sin artículo inicial (el, la, los, las, un, una, unos, unas, the, a, an) si queda algo detrás.
  Tampoco cuenta la preposición de la propia pregunta: a «¿En qué ciudad está…?» se puede contestar «en París», y a «¿De qué país es…?», «de Suecia».
  Solo se juzga lo escrito tras normalizarlo igual que `a` y `ok`. Si la pregunta va de tildes, no es de escribir.
- **Número**: admite espacios, punto de millar, coma o punto decimal, ceros de más, un punto al final, signo menos de cualquier tipo, y la unidad escrita detrás. «1.000» es mil; «1.5» es uno y medio. Un número con coma y con puntos se lee a la española.
- **¡Casi!**: en `text`, si falla por una sola letra y la palabra tiene 5 o más, es fallo, pero el resultado lleva `near: true` y el juego dice «¡Casi! Fíjate en cómo se escribe».

## 3. Lo que viaja

**Pregunta pública** (además de `id, packId, d, t, q, image…`; `options: null`):
- `match`: `left: [{ text, image|null }]`, `right: [...]`. Las dos columnas barajadas por separado, con una pareja enfrente como mucho.
- `order`: `items: [{ text, image|null }]` barajados, nunca servidos ya en orden; `ends`.
- Las dos reglas están en `shared/card-order.js` (`cardOrder`), igual para el servidor, «Probar paquete» y la vista previa del editor.
- `write`: `kind`, `unit`, `maxLength` (fijo: 12 o 30; no delata la longitud).
Con imagen, `text` de la tarjeta sale antes de corregir solo si no delata la respuesta: si el nombre de un dibujo la da, va «Dibujo 1», «Dibujo 2»… y los
de verdad llegan con la corrección, en `texts` (§7, «Nombres de los dibujos»).

**Respuesta** (`answer`), en posiciones SERVIDAS:
- `match`: array con un hueco por tarjeta izquierda: posición de la derecha, o `null` si quedó sin unir. Sin repetir.
- `order`: array con un hueco por puesto: posición de la tarjeta, o `null` al final si no se terminó. Sin repetir.
- `write`: cadena de 1 a 40 caracteres.
- `null` = sin contestar. Un array todo a `null` equivale a `null`. Al agotarse el tiempo, el cliente manda lo que haya hecho (dentro de la tolerancia de red); lo escrito a medias también.
- Cualquier otra cosa → 400 `validation`. Nunca 500, tampoco con arrays enormes, objetos, NaN o cadenas raras.

**Corrección**: `correctAnswer` con la misma forma (en `write`, el texto `a` tal como está escrito), más `share` (0-1, parte acertada) y `near`.

## 4. Reglas

- **Acierto = todo bien.** Si no, es fallo a todos los efectos: racha, vidas, repaso, misiones, deberes, monedas y XP.
- **Puntos por lo que está bien**: con `share` > 0 en `match`/`order` sin acertarlo todo, `round(base × mult × share)`, sin bono de rapidez ni de racha (el comodín Doble sí). Se enseña: «2 de 4 parejas: +50». `write` no da parte.
- **Tiempo**: `match` ×2,5, `order` ×2 y `write` ×1,5 sobre el normal de la dificultad (o los segundos de la sala). Las de siempre, igual. Unir lleva más porque cuatro parejas y «Comprobar» son nueve pulsaciones, y con el panel táctil de un portátil solo apuntar se lleva unos 18 segundos.
- **Contrarreloj**: no salen (el reloj es corto y son lentas). En todos los demás modos sí, también en paquetes de profe, reto diario, jefes, batalla rápida, salas, clase, deberes y repaso.
- **Mezcla**: que en una partida de 10 no salgan más de 3 de formato nuevo ni dos seguidas si se puede evitar. En una partida de un paquete de profe no hay tope: manda lo que haya.
- **Comodines**: el 50/50 no vale (como en verdadero o falso, con su explicación). Escudo: segunda oportunidad empezando de cero, sin decir qué estaba bien. Los demás, igual.
- **Contenido**: cada respuesta cuenta en estadísticas y Seguimiento como las demás.

**Deberes e informes de clase**: guardan la respuesta en índices ORIGINALES (`match`: para cada `l`, el `r` elegido; `order`: el original puesto en cada puesto; `write`: el texto).
Reparto por pregunta: `match` → aciertos por pareja; `order` → aciertos por puesto; `write` → las 6 respuestas equivocadas más repetidas con su número. En CSV, con `answerText` y sin fórmulas inyectables.

**Privacidad en grupo**: lo que ESCRIBE un alumno no se manda nunca a sus compañeros ni se pinta en la pizarra (podría ser una grosería). En salas y clase, los demás ven solo si acertó; el informe del profe sí
enseña las equivocadas más repetidas, pasadas por un filtro de groserías pensado para respuestas (la que no pase sale como «(texto oculto)»).

**Pestañas abiertas con la versión anterior**: el cliente nuevo declara `formats: 1` (al crear partida, seguir una, empezar deberes o repaso, y al conectar el WebSocket). Sin eso, el servidor no sirve formatos nuevos:
en partidas y salas elige solo de las de siempre (en una sala basta con que uno no los admita), y en deberes o partidas a medias que ya los llevan responde un error claro que pide recargar. El cliente nuevo, ante un `t`
que no conoce, enseña «Hay una versión nueva del juego» con un botón para recargar, sin gastar la pregunta.

**Partidas y salas en curso, copias `frozen`, repaso e informes guardados con la versión anterior siguen valiendo.**

## 5. Paquetes de profe

- Se pueden poner los ocho tipos: elegir, verdadero o falso, estos tres, tocar el mapa (`docs/MAPAS.md` §9), poner el reloj y pagar (`docs/HACER.md` §11). Unir: 3 o 4 parejas, con texto o con dibujo/foto por tarjeta. Ordenar: 3 a 5 tarjetas, escritas ya en orden. Escribir: número (con unidad) o palabra, y «También vale…» para las alternativas.
- Avisos al escribir: tarjetas repetidas, respuesta larga, alternativas que ya valen solas. Vista previa y «Probar» funcionan con todos.
- Importar y exportar JSON y CSV (en CSV, tipos `unir`, `ordenar` y `escribir`; cada celda de opción, `gallina=huevos` o la tarjeta; el formato antiguo sigue valiendo). Tocar, reloj y pagar: en sus columnas o con el nombre delante, «hora: 16:35» (`docs/API.md` §16).
- Migración 460: segura sobre una base con datos, conserva ids y orden, y repetirla no hace nada. Cambiar o borrar un paquete con partidas en marcha sigue funcionando como hoy.
- **Tocar, poner el reloj y pagar no llevan migración.** La tabla (460) no admite esos tipos en su columna `t`, así que la fila lleva `write` y el tipo de verdad va en `extra.t`, con lo demás suyo. `contentOf()` (`services/customPacks.js`) lo lee; una consulta que mire `t` a mano, no: ha de usar `extra`.
- **Volver a la versión anterior** con estas preguntas guardadas (probado con 723ba9f): arranca, se ven en la lista, se juegan y se corrigen igual, y se pueden borrar y descargar en JSON. Lo que no hace: guardar cambios en una de ellas («todavía no se pueden poner»), copiar un paquete que lleve alguna (da error y no copia nada) ni
  sacarlas bien en CSV. Las demás preguntas del paquete se editan como siempre. Al volver a la nueva están todas.

## 6. Pantallas

- **Unir**: dos columnas de 4 tarjetas. La elegida se levanta; al unir, línea animada, borde y **un número o forma** además del color (nunca solo color). Tocar una tarjeta ya unida la suelta. Botón grande **«Comprobar»**, activo cuando
  están todas. Al corregir: ✓/✗ por pareja y las líneas buenas dibujadas; los nombres de los dibujos, visibles.
- **Ordenar**: se tocan en orden y reciben 1, 2, 3…; tocar una numerada la quita y renumera. «Empezar otra vez». Al corregir, se recolocan en su orden.
- **Escribir**: campo grande. En número, **teclado numérico propio en pantalla** (pizarra y tableta) además del físico: cifras, coma, borrar, y signo menos. Con el teclado del móvil abierto se siguen viendo la pregunta, el campo y «Comprobar».
  Sin autocorrección, autocompletado ni mayúscula automática. Intro comprueba. Los atajos del juego no actúan mientras se escribe.
- Todo con teclado y lector de pantalla (anuncia «Gallina unida con Huevos»), con texto grande, movimiento reducido y tacto (≥ 44 px). Caben sin desplazarse en 390×844, 768×1024, 1366×768 y 1920×1080; en 1366×650 no se tapa «Comprobar».
- La primera vez que sale cada formato, una ayuda de una línea bajo el enunciado.
- «Leer en voz alta» lee el enunciado y las tarjetas (sin decir las que tienen dibujo si el nombre da la respuesta).
- **Clase proyectada**: la pizarra enseña las tarjetas con letras y números, sin poder tocarlas; al corregir, las líneas buenas y cuántos acertaron.
- Resultados, repaso, deberes, informes, fichas y Seguimiento enseñan estas preguntas con `answerText` o una versión pequeña del dibujo. Ayuda explica los tres.

## 7. Decisiones

- **`pickQuestions` no da formatos nuevos si no se le pide** (`formats: true`): así ningún modo los sirve por descuido a quien no sabe enseñarlos.
- **Tope de mezcla**: `formatCap(n)` = el 30 % de las preguntas, al menos una. En partidas sin total fijo (Supervivencia, `auto`, Campaña) se mira cada tramo de 10. El
  reto diario respeta su orden de fácil a difícil: como mucho una por tramo de dificultad. Si no hay bastantes de las de siempre, se completa con las nuevas.
  Tienen su propia regla las partidas solo de planetas de mapas (docs/MAPAS.md §7) y las de solo Tictac y Hucha (docs/HACER.md §6).
- **Error de pestaña antigua**: `409 client_outdated`. Una partida normal empezada con `formats` lo da siempre al reanudarla sin él, aunque la pregunta en curso sea de las de siempre: la siguiente podría no serlo.
- **Nombres de los dibujos** (`images.tellsAnswer`): solo en paquetes de profe, y solo los que pone el juego, nunca lo que ha escrito el profe (en las preguntas
  del juego, los textos ya se escriben para no dar la respuesta y son lo único que tiene quien no ve el dibujo). Se esconden todos los de la pregunta
  si alguno es una bandera o una silueta, si al unir repite una palabra de su pareja («Bandera de Italia» con «Italia») o, en las demás, si el enunciado
  nombra a alguno. Vale también para las de elegir con dibujos. En resúmenes, informes y repaso ya corregido salen los de verdad.
- **Filtro de lo escrito** (`findAnswerProfanity`): mira palabras enteras. El de los apodos, que lee cifras como letras, escondía números como 455 y
  palabras corrientes como «cono» o «cerdo», y el profe no veía el fallo de verdad.
- **`answerText`** acepta la pregunta interna (índices originales) y la pública (posiciones servidas), y añade la unidad: «56 cm».
- **Números**: «1,000» es uno (la coma es decimal) y «1.000» es mil. Con coma y puntos se lee a la española; «1,234.5» no es un número y es fallo.
- **Repetidas**: la clave mira los signos y las tildes («3 + 4» y «3 × 4» son dos preguntas).
- **Lo escrito mal** se agrupa sin mirar mayúsculas ni tildes, y se enseña como lo escribió el primero.
- **Online**: la capacidad va en la dirección del WebSocket (`/ws?formats=1`), así vale desde la primera línea, para invitados y al reconectar.
  Cuenta también la pestaña del profe. Con un paquete solo de formatos nuevos y alguien sin recargar, al empezar sale `players_outdated` con los nombres.
  Si el paquete tiene pocas de las de siempre, la partida empieza con esas, y quien manda en la sala recibe un aviso de por qué sale tan corta.
- **Grados y exponentes al escribir números**: «55º» (la tecla del teclado español) vale como «55°», y «2⁵» no se lee como 25: no es un número.
- **Colores**: cuando la respuesta es el color, la tarjeta lleva su nombre escrito y no un cuadrado de color, para que la pueda resolver quien no los
  distingue. Se quedan con dibujo los corazones de colores de inglés y los contenedores de reciclaje, que en la calle también se reconocen por el color.
- **Ideas parecidas entre planetas**: no se repiten las mismas parejas ni las mismas tarjetas. Una idea que ya estaba en una de elegir puede volver si aquí
  hay que saberla de otra manera (escribirla sin opciones, o relacionarla con otras).
- **Online, sin contestar**: mandar `null` o una lista vacía no gasta la respuesta ni avisa a nadie; vale para el final del tiempo.
- **Online, escribir**: en la revelación, `answer` va a `null` para todos y el reparto es `{ right, wrong }`; cada uno ve lo suyo y el «¡Casi!» en su
  `you`. Las equivocadas más repetidas solo están en el informe: no se pintan en la pantalla proyectada, tampoco al terminar la clase.
- **Paquetes de profe, repetidas**: en unir y ordenar cuentan el enunciado y las tarjetas («Ordena de menor a mayor» vale con otros números); en escribir,
  el enunciado y su imagen.
- **CSV**: en `escribir`, las celdas de opción son lo que «también vale», y número o palabra se deduce (o se dice: `escribir número`, `escribir palabra`).
  La quinta tarjeta, la unidad y los rótulos van en columnas aparte que pueden faltar. Un `=` que sea del texto se escribe `\=`.
- **Fotos en las tarjetas**: al descargar en JSON, una columna con alguna foto se queda sin las imágenes de todas (como las respuestas).
- **Mínimos** (5 para jugar, 10 para la tienda): cuentan todas las preguntas, del tipo que sean.
- **Pantalla de juego**: «Comprobar» va en la fila de los comodines en pantallas anchas y encima de ellos en móvil, siempre a la vista. En pantallas muy
  bajas (1366×650) y con imagen en la pregunta, el enunciado va a la izquierda y las tarjetas a la derecha.
- **Cuando no cabe** (barras del navegador, letra grande, jefe): `GameLayout` mide y recoge la pantalla (`is-snug`: sin etiquetas, menos aire, teclado
  en tres filas o al lado; y si no basta, `is-tight`: letra y teclas al mínimo). Lo que mide cada cosa, en `css/hub.css`, «Pantallas bajas». Si ni así cabe, el pie se vuelve opaco (`is-cut`): se ve que hay algo debajo y nunca se pulsa «Comprobar» a través de una tecla.
- **Móvil tumbado**: el enunciado y «Comprobar» a la izquierda, y las tarjetas o el teclado a la derecha. Sin etiquetas ni barra del jefe.
- **Letra de las tarjetas**: baja sola hasta que quepa entera la palabra más larga (`--long`).
- **«Comprobar» sin terminar** no manda nada: se menean las tarjetas que faltan. Lo que está a medias solo se manda al agotarse el tiempo.
- **Tocar una unida** la suelta y la deja elegida, para ponerla en otro sitio con un solo toque más; tocar una ya unida desde la otra columna cambia la pareja.
- **Corrección al unir**: la línea buena, seguida si se acertó y a trazos si no. Las líneas equivocadas no se quedan, para que lo último que se vea sea lo correcto.
- **Lo hecho se recuerda** al recargar la página (en ese aparato y esa pregunta), también en salas y en clase. Tras el escudo se empieza de cero.
- **Palabra en móvil**: el teclado no se abre solo; primero se lee la pregunta y se toca el campo. El de números está siempre en pantalla.
- **«¡Casi!» al escribir** solo sale si de verdad ha faltado poco (`near`); en los demás fallos el juego anima con otras palabras.
- **Pizarra del modo clase**: en ordenar (y en unir, si la pantalla es baja) el enunciado y su explicación van a la izquierda y las tarjetas a la derecha, para
  que quepa todo. Al corregir, cada pareja y cada puesto llevan cuántos lo tienen bien; de lo escrito solo se ve cuántos han acertado.
- **Puntos de los compañeros**: en la clasificación de la sala, los formatos nuevos solo enseñan ✓ o ✗ junto al nombre, nunca qué puso cada uno.
