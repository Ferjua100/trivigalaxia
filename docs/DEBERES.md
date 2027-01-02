# Los deberes nuevos

**Contrato para construir.** Lo que diga este documento manda sobre los planes y las maquetas de los que sale. Si algo no está aquí, se hace como hoy (`CLASES.md`).
Marcas: **[medido]** = ejecutado con las preguntas o el código de verdad · **[simulado]** = alumnos inventados · **[supuesto]** = sin datos.
Rutas que se citan: `plan/`, `maquetas/`, `capturas/` y `pruebas/` son de la carpeta de trabajo de los deberes, fuera del proyecto. Lo que hay que copiar está aquí; aquello es para mirar o aprovechar código.

Índice: 1 Lo que es · 2 Mandar · 3 A medida · 4 Paradas · 5 Base de datos · 6 La receta y las constantes · 7 API · 8 Hacerlos · 9 Cofre y premios · 10 Repasar los fallos · 11 El globo de la clase · 12 Programados, borradores y «Otra vez» · 13 Seguir y aprovechar · 14 Pantallas y textos del docente · 15 Pantallas y textos del alumno · 16 Avisos · 17 Privacidad · 18 Accesibilidad · 19 Panel, pestañas antiguas, vuelta atrás y los ya mandados · 20 Casos raros · 21 Pruebas exigidas · 22 Reparto · 23 Segunda entrega · 24 Contradicciones resueltas · 25 Medido y supuesto · 26 Para el dueño · 27 Lo que cambió al cerrar el diseño

---

## 1. Lo que es

1. Unos deberes son **de 1 a 5 paradas** y un cofre al final: preguntas, sus fallos, cálculo o un crucigrama.
2. Van a **toda la clase, a grupos o a personas**. Pueden ir **a medida**: mismas paradas, misma cantidad y misma fecha; cambia lo difíciles que son las preguntas. **Solo lo sabe su docente.**
3. Mandar unos corrientes cuesta **3 toques** (hoy 7 **[medido]**). Lo demás está detrás de una puerta y nunca hace falta.
4. Una persona de 6 años ve **un solo botón grande** y con él empieza.
5. **Sin castigos**: tarde vale lo mismo, no se dice «tarde» ni «mal», y no hay medias de clase, puestos ni rachas de deberes.
6. En el código son **`assignments`** (las «misiones» ya son las diarias). **En pantalla, siempre «deberes»**, «parada» y «cofre».
7. **Los ya mandados no cambian** (§19.4). Viven en sus tablas (`homework`), con su servicio, su nota y sus premios.

### Cuenta de toques desde Inicio

| | Hoy | Nuevo |
|---|---|---|
| 10 de Mates para el viernes, a la clase | **7** [medido] | **3**: Mandar deberes · Matemáticas · Mandar a 3.º B |
| Como la última vez, con preguntas nuevas | 7 | 3: Mandar deberes · Otra vez · Mandar |
| A medida | no se puede | 4 la primera vez; después se recuerda: 3 |
| Todos los lunes | 7 cada semana | 6 una vez; después, 0 |
| A un grupo ya hecho | no se puede | 5 |
| Refuerzo, desde los resultados | no se puede | 2 |
| Repasar en la pizarra, desde la clase | no se puede | 1 |
| Más días a una persona, desde la lista de resultados | no se puede | 2 (3 con el de abrir la lista: la primera pantalla no enseña nombres) |
| Alumno: del portal a la primera pregunta | 2 | 2 |
| Alumno: seguir algo a medias | 1 o 2 | 1 |

Quien construya las pantallas de mandar **vuelve a contar estos toques con el navegador** y no da la parte por acabada si salen más.

---

## 2. Mandar

### 2.1 Lo que sale puesto

| Cosa | Valor de partida |
|---|---|
| Clase | la última a la que se mandó; si se entra desde una clase, esa. El botón final la nombra siempre |
| Cantidad | la última usada. La primera vez, 10; 5 en 1.º y 2.º |
| Dificultad | la del curso de la clase, o la última elegida a mano para esa clase |
| A medida | **apagado** hasta que lo encienda; después, como lo dejó la última vez en esa clase |
| Fecha | el mismo día de la semana que los últimos de esa clase. La primera vez, el viernes si faltan 2 días o más; si no, el lunes. No propone hoy ni un día sin clase (§12.3) |
| Título | se escribe solo (§2.4) |
| Se pueden repetir · Repasar los fallos | sí · sí |
| Globo de la clase | sí, si van a toda la clase y hay 8 personas o más. Se recuerda si lo quita |

**Curso de la clase** (vale para todo el documento): el que tiene puesto la clase; si no tiene, el más corriente entre sus alumnos (en empate, el menor); si no hay nadie, 3.º. **Nunca** el que cada alumno puso en su cuenta: lo elige él y puede no ser cierto.

### 2.2 A quién

| Se elige | `audience` | Qué pasa con quien entra después en la clase |
|---|---|---|
| Toda la clase | `class` | le tocan los que sigan en plazo |
| Uno o varios grupos, o personas sueltas | `some` | no le tocan. Se guarda **la lista del momento**: cambiar el grupo no cambia lo mandado |
| «Los demás» de una tanda | `rest` | le tocan los que sigan en plazo |

- **Varias clases a la vez**: solo con «Toda la clase». Salen deberes distintos, uno por clase, con las mismas preguntas.
- **Tanda**: lo que para la clase son «los mismos deberes» con varias versiones. Al mandar a un grupo o a personas sale, debajo del botón: «Los demás no tendrán deberes el viernes.» · **Mandar algo también a los demás**. Abre otra vez la pantalla con el mismo título y fecha **bloqueados** y las mismas paradas. Quien entra en la clase recibe, de cada tanda, solo la versión `class` o `rest`.
- **`rest` no se reutiliza**: depende de una tanda que ya pasó. En «Otra vez», borradores y la estrella pasa a `class`; en un programado o un guardado, `400 rest_not_reusable`. Al programar para un grupo no se ofrece «Mandar algo también a los demás»: se dice «Esto sale solo para Cometa.»
- Si se eligen 1 o 2 personas: «¿Y si va a medida para toda la clase? Así nadie tiene unos aparte.» · **Sí, a toda la clase**.
- **Grupos**: hasta 8 por clase, de 1 persona en adelante; una persona puede estar en varios. Nombre puesto, a elegir: Cometa, Luna, Saturno, Estrella, Satélite, Nebulosa, Cohete, Eclipse (también es su dibujo). El docente puede escribir otro (2-24 letras). Si contiene *flojo, lento, torpe, listo, apoyo, refuerzo, repetidor, adaptación, NEE, NEAE, ACNEE, TDAH, PT* o *AL* (palabra entera, sin tildes): «Mejor un nombre neutro, por si alguien lo ve en la pizarra.» y dos propuestas. Es un aviso: no lo impide.
- Cambiar un grupo no toca lo mandado. Si al meter a alguien hay deberes abiertos de ese grupo: «¿Le mandamos también los 2 abiertos de Cometa?» · **Sí** · **No** (`PATCH …/subgroups/:id` con `alsoOpen: true`).

### 2.3 Fecha

- Se entrega **el día entero**, en hora de España: «para el viernes» vale hasta la noche del viernes. De **hoy** a dentro de 120 días. Hoy vale (aula de informática), pero no se propone: es lo primero de «Otro día», «Hoy, en clase».
- Botones: **3 días y «Otro día»**. Los 3 son los primeros distintos de: mañana si hay clase (o el siguiente día de clase), el de costumbre, el próximo viernes, el próximo lunes, el próximo miércoles; en orden de fecha y con el de costumbre marcado.
- **Más días a una persona**: `assignment_people.due_day`. Manda sobre la general, también para «fuera de plazo»; si ya los había entregado tarde, deja de estarlo. Solo puede ser igual o posterior a la general.
- Pasada la fecha **se pueden seguir haciendo** hasta que el docente los cierre, con el mismo cofre.
- Cambiar la fecha general recalcula `late` de todos con el primer final; las personales no se tocan.

### 2.4 Título

Hasta 50 letras. Vacío = lo pone el servidor: nombres de los temas en orden de parada, sin repetir y como mucho 3 («Matemáticas», «Mates y crucigrama», «Lengua, Inglés y 2 más»; con varios, el nombre corto). Cálculo junto a Matemáticas no se nombra aparte si no es una sola cosa. Sus fallos → «Repaso». Cálculo → «Tabla del 7», «Restas», «Cuentas». Nunca escribe «refuerzo», «a medida», «grupo» ni la palabra secreta. Si alguien tiene abiertos dos con el mismo título, el servidor añade el día con su mes, una sola vez: «Matemáticas (del 8 de enero)». Si el docente escribe la palabra secreta en el título o la nota → `400 secret_in_text`: «El título descubre la palabra secreta.»

### 2.5 El momento de mandar

1. **Mandar** guarda ya. Nadie los ve hasta pasados **10 segundos** (`visible_at`): ni en la agenda, ni en el globo rojo, ni por aviso.
2. Sale «Mandados a 3.º B. Les saldrán al entrar.» con **Deshacer** durante 10 segundos. Al deshacer se borran y vuelve la pantalla tal como estaba: «Hecho. No lo ha visto nadie.» Con el foco del teclado encima, el botón se queda hasta 30 segundos (§18).
3. Después, **Retirar** en sus resultados **mientras nadie haya empezado** (vuelven a Borradores). Con alguien empezado, **Cerrar** (ya no se pueden hacer; lo hecho se queda) o borrar.
4. No hay «¿seguro?». Tocar dos veces no manda dos: el botón lleva un `requestId` y la base no admite dos iguales por clase.
5. **Cambiar lo mandado**: título, nota, fecha, repetir y repasar, siempre. Las paradas, solo si no ha empezado nadie.
6. **Salir sin mandar** no pregunta. Debajo del botón: «Aún sin mandar. Si sales, te espera aquí.», **sin marca verde ni la palabra «guardado»**: parecería que ya está hecho. Hay **un borrador automático por clase** (`auto_group`), que se pisa con el siguiente y caduca a los 14 días. Si solo se ha tocado un planeta, no se guarda nada. Para conservar uno, la estrella.
7. El botón dice **siempre** la fecha y a cuánta gente: «Mandar a 3.º B · Para el viernes 15 · 24 personas».

---

## 3. A medida

Un interruptor para todos los deberes. **Todos hacen las mismas paradas, el mismo número y para el mismo día.** Cambian cuántas son fáciles, medias, difíciles o de experto, y hasta 3 de cada 10 son de las que esa persona tiene falladas.

Con él encendido no se elige dificultad: la línea de cada parada dice «A medida». Lo elegido o escrito a mano va **igual para todos** y resta: «2 elegidas por ti y 8 a medida».

### 3.1 Con qué se sabe

`answer_stats` (respuestas y aciertos por tema, dificultad y día, en cualquier modo), `wrong_answers` (sus fallos), `seen_questions` (no repetir) y, en Cálculo, `calc_track` de Clásicos. **Solo desde que entró en la clase.** Lo contestado sin tiempo de leerlo (§9) no entra en `answer_stats`, ni acertado ni fallado: así correr no baja ni sube lo que le toca.

### 3.2 Cómo se elige (`services/assignments/tailor.js`, funciones puras)

El prototipo es `pruebas/docente/selector.mjs` (más `comunes.mjs` y `fallos.mjs`); se copia con estos valores:

```js
B = [null, 0, 1.4, 2.8, 4.2]                 // lo que cuesta cada dificultad
START = [null, .6, 1.3, 1.9, 2.6, 3.2, 3.9]  // de dónde se parte, por curso
GUESS = .27, HALF_LIFE = 60 /* días */, TARGET = .8
RECIPES = [[10,0,0,0],[7,3,0,0],[4,6,0,0],[2,7,1,0],[1,5,4,0],[0,4,6,0],[0,2,8,0],[0,1,6,3],[0,0,4,6]]   // de cada 10: fáciles, medias, difíciles, experto
BASE  = [null, 0, 0, 2, 2, 5, 6]             // receta del curso
TOP   = curso >= 5 ? 8 : 6
```

1. **Pocas respuestas** (menos de 8 en total): la receta de su curso. No es «la baja».
2. Si no: `theta` = `estimate(otros temas, START[curso], 0.9)`, y con eso de partida `estimate(este tema, theta, 0.6)`. Sin datos de otros temas, una sola vez con desviación 1. Con menos de 20 respuestas en este tema se le resta 0,2 (mejor quedarse corto).
3. Receta = la que más se acerca a 8 aciertos de cada 10, hasta `TOP`; más el ajuste guardado de esa persona (−1, 0 o +1), el de esta vez y el de la parada (`shift`, −2 a +2: lo usan el refuerzo y el reto). Siempre entre 0 y `TOP`. Dificultad apagada en el Panel: su parte pasa a la encendida más cercana, primero hacia abajo.
4. **Comunes**: 2 de 5 · 3 de 10 · 4 de 15 · 5 de 20, iguales para toda la tanda, de la dificultad del curso. Lo elegido a mano ya cuenta como común. Caben dentro de la receta: si la receta no lleva de esa dificultad, se quitan de la más cercana.
5. **Bolsa**: 10 por cada dificultad que alguien necesite (o las que pida la receta más cargada), sin las usadas en la clase en las 10 últimas veces ni las marcadas «No lo hemos dado» (§14.3); si no llega, las más antiguas (las marcadas, nunca). De ahí salen las de todos: el docente las ve enteras y muchas coinciden.
6. Dentro de cada dificultad: primero sus fallos (1 de 5 · 3 de 10 · 4 de 15 · 6 de 20 como mucho), luego las de la bolsa que no ha visto y menos se han repartido. Con la semilla (`seed`) de la receta: la vista previa y lo mandado coinciden.
7. **Orden**: empieza por la más fácil suya, acaba por la segunda más fácil y las demás van en medio, barajadas.
8. Siempre salen N distintas. Un paquete propio con menos de 10 preguntas en dos dificultades no se reparte: «Este paquete tiene pocas preguntas para repartir. Irán las mismas para todos.»

**Cuándo se fija**: al mandar. En los programados, al salir. Quien entra en la clase, al entrar. **No cambia a mitad** (probado: entre −2 y +3 puntos, puro azar, y el docente no sabría qué sale).

**Cálculo a medida**: curso y peldaño de `classics.trackOf(userId)`, si los tiene; si no, los del curso de la clase. Lista fija, como todo lo demás (§4.3).

**Lo que da** [simulado, 600 por casilla, 10 de Mates; «en su sitio» = se espera entre 65 y 90 % de acierto]: en 4.º con 40 respuestas del tema, 83 % en su sitio frente a 52 % con todos igual; en 6.º, 87 % frente a 54 %. Con unas 10 ya compensa. **En 1.º y 2.º no salva a quien va muy justo**: no hay nada por debajo de Fácil. Se dice: «Para Nora no hay preguntas más fáciles de este tema. Quizá le venga mejor una parada de Cálculo.» (receta 0 y menos de la mitad esperada).

### 3.3 Que no se note

**En todos los deberes nuevos, vayan a medida o no**, porque ocultarlo solo en los de a medida ya sería decirlo:

| Rastro de hoy | En los nuevos |
|---|---|
| Etiqueta de dificultad en la tarjeta, en cada pregunta y en resultados | no sale |
| `d`, `difficulty`, `currentDifficulty`, `finalDifficulty`, `score`, `points` en lo que manda el servidor | no viajan |
| Una difícil paga el doble | todas pagan por `assignment_tasks.pay`, igual para toda la tanda |
| Marcador con puntos | no sale. A la clasificación semanal van los de `pay` |
| Aviso a toda la clase | solo a quien los tiene |
| Pedir los de otra persona | el mismo `404` y el mismo texto que un número inventado |
| Logro «25 difíciles» y «aciertos por dificultad» de sus Estadísticas | la de verdad no llega a esos dos sitios (abajo) |

`pay` = la dificultad del curso (1.º-2.º Fácil, 3.º-4.º Media, 5.º-6.º Difícil) o, si la eligió el docente, la media redondeada de las elegidas. La dificultad de verdad (`real`) solo va a `answer_stats` y `wrong_answers`.

**La fuga que hay hoy** [ejecutado con el código de hoy]: con los mismos 25 aciertos, quien lleva fáciles ve «Fácil: 25» en Estadísticas, y quien lleva las de experto ve «Experto: 25» y le salta el logro de las difíciles. Se tapa así:
- `activity.recordAnswer` recibe `difficulty` (la de verdad, para `answer_stats` y `wrong_answers`) y `shownDifficulty` (= `pay`, para el evento `'answer'` del que viven logros y misiones). Sin `shownDifficulty`, todo como hoy.
- Cada respuesta de deberes nuevos suma también en `assignment_levels` (persona, dificultad). `services/stats.js` y `services/adults.js` **restan** esa tabla de `byDifficulty`. Lo demás de Estadísticas (temas, totales, días) sí las cuenta.
- En `assignment_answered` queda qué preguntas ha contestado cada persona en deberes nuevos. No se borra con los deberes: así el **Repaso** de siempre sigue sin decir la dificultad de esas aunque ya no existan (`play.hushed`).
- Todo lo que sale en este modo pasa por **`publicAssignment(state)`**, una sola función con **lista cerrada de campos**. Un campo nuevo no sale hasta apuntarlo ahí.

Bajo el título del camino, **siempre y a todos**, pequeño: «Aquí cada cual va a lo suyo.» Es verdad vayan a medida o no, y no avisa de nada.

Para el docente, en Ayuda y en «Quién lleva qué»: «Si te preguntan: “El juego mezcla las preguntas y a cada cual le tocan las suyas.”»

**Hasta dónde llega** (se le dice al docente en la Ayuda): quien mire la pantalla de al lado verá otra pregunta, y unos deberes que solo tiene una persona se notan si preguntan. Mejor a medida para todos que unos aparte.

---

## 4. Paradas

Hasta **5 paradas**, **40 preguntas y operaciones** en total y **1 crucigrama**. Orden: el del docente. El alumno las hace **en cualquier orden**: una brilla, ninguna lleva candado.

| Parada | `kind` | El docente lee | El alumno lee | Se elige | Cantidad |
|---|---|---|---|---|---|
| Preguntas | `questions` | los temas | los temas («Matemáticas», «Mates y Lengua») · «De tu profe» si todas son elegidas a mano | temas, cantidad, dificultades | 5, 10, 15, 20; con las elegidas a mano, de 1 a 20 |
| Sus fallos | `mistakes` | «Sus fallos» | **«Repaso»** | temas o todos | 5 o 10 |
| Cálculo | `calc` | «Cálculo» | **«Cuentas»**, «Restas», «Tabla del 7» | operaciones, tablas, «solo llevando» | 5, 10, 15, 20 |
| Crucigrama | `crossword` | «Crucigrama» | «Crucigrama» | un mapa y nivel, palabra secreta, o tus palabras; pistas | 1 |

### 4.1 Preguntas
- Varias dificultades a mano: por igual, y se ve: «5 medias y 5 difíciles». Experto se puede elegir.
- **Sin a medida, las mismas preguntas para todos**, en orden barajado para cada cual, como hoy.
- Buscadas o escritas a mano: pueden ser de cualquier tema. Al alumno le salen los temas que llevan de verdad.
- **Con sonido**: no entran solas; hay que encender «Con sonido» o elegirlas.
- **Escribir una mía**: pregunta, respuesta buena y 3 malas (o Verdadero o falso) y una pista al corregir. Entra ya y se guarda en un paquete propio normal, **«Mis preguntas»** (se crea la primera vez; su número, en `user_kv` `assignments:ownPack`; lleno, «Mis preguntas 2»). El formato de hoy pide **4 respuestas**: hay que escribir las 3 malas, o pasar a Verdadero o falso. Foto o sonido: «Hacerla completa en Mis paquetes».

### 4.2 Sus fallos
Siempre personales, esté o no encendido «a medida»: sus `wrong_answers` de esos temas, primero los más recientes, sin sonido y sin lo apagado en el Panel. **Solo de planetas del juego y de paquetes cuyo autor es quien los manda**, y falladas desde que entró en la clase: lo que escribió otro docente no se enseña ni se copia (la misma regla que hoy tiene `groupProgress`). Lo mismo vale para el repaso (§10) y las parecidas. A quien le falten se le completa con las de su receta. **Todos ven el mismo título, el mismo número y el mismo texto**: ni «no tienes fallos» ni «tienes 40».

### 4.3 Cálculo
- Usa `shared/clasicos/calculo.js` (`bank`, `trick`, `check`, `KINDS`, `TABLES`). Opciones: Lo de su curso · Sumas · Restas · Tablas (cuáles) · Divisiones · Dobles y mitades · Retos; en sumas y restas, **Solo llevando** (desde 2.º).
- **`carries(op)` mira todas las cifras**, no solo las unidades: 430 − 170 también lleva. Mirando solo las unidades se escapan 258 restas [ejecutado].
- **`pick()` está escrito y probado** en `pruebas/cierre/calc-pick.mjs` (con su `calc-pick.test.mjs`): se copia. Reglas: la lista se fija al mandar; peldaño de partida, `firstStep(mes)` con el curso de la clase (a medida, el suyo); rampa: el primer 30 %, un peldaño menos; el último 20 %, uno más, siempre entre 1 y 3. Si un peldaño no llega, se busca en el de arriba, luego en el de abajo y después en el curso de al lado. [ejecutado: 984 combinaciones de curso, peldaño, operación, llevando y 5-10-15-20: siempre completas, sin textos repetidos y sin salir del curso]
- `shift` mueve el peldaño (de 1 baja al curso anterior, peldaño 3, sin pasar de `floorOf`).
- **Tablas elegidas**: peldaño fijo, 1 o 2, **sin rampa**: desde 4.º el peldaño 3 de «Tabla del 7» da 70 × 4, que no es la tabla del 7. Una sola tabla tiene 10 cuentas distintas y 19 textos contando darles la vuelta; con 15 o 20 se repite y las iguales van separadas por 3 o más.
- **En 1.º no se ofrecen tablas, divisiones ni «Solo llevando»**. Con tablas o divisiones, a nadie se le baja de 2.º ni de 3.º. El título de la parada es el mismo para todos.
- **Sin reloj.** Sin «a medida», las mismas para todos.
- **El id lleva la posición, no la cuenta**: `calc:<parada>:<n>`. La `key` de Clásicos ordena los factores, así que 7 × 8 y 8 × 7 serían la misma pregunta: el motor sirve una dos veces y pierde la segunda respuesta [ejecutado: de 5 se guardan 3]. En `content.ops` se guarda la operación entera (`kind, skill, a, b, args, text, result, key, level, step, fact`); `key` solo sirve para `noteCalc` y para agrupar en resultados.
- Al servir es una pregunta `write` de número: `{ id: 'calc:71:3', packId: 'calculo', d, t: 'write', kind: 'number', q: '7 × 8', a: '56', x: trick(op), op }` [probado con el motor de hoy]. `op` y `a` no viajan.
- Cada respuesta: `classics.noteCalc(userId, { skill, key, fact, level, op, ok, late: false, ms, quiet: true })`, que apunta en `calc_stats`, `calc_facts` y `calc_resisted` y **no** mueve `calc_track` ni suma contadores `cl:calc:*` (**`quiet` hay que pedírselo a Clásicos**, §22.4). Además se emite el evento `'answer'` de siempre con `packId: 'calculo'` y dificultad `pay`, **sin tocar `answer_stats`**: así cuentan para misiones y temporada [ejecutado: ningún error y `answer_stats` igual].
- **Espera a Clásicos**: mientras falten `shared/clasicos/calculo.js`, la migración 565 o `noteCalc`, `calc.available()` da `false`, la ficha «Cálculo» no se dibuja y una receta que lo lleve contesta `409 calc_unavailable`. No depende del interruptor «Clásicos» del Panel: es contenido de clase, no el juego.

### 4.4 Crucigrama
- **De un mapa**: cualquiera de los 12 y nivel 1-20, aunque el alumno no lo tenga abierto. Hacerlo **no** lo marca en su mapa.
- **Palabra secreta** del docente: 2-24 letras y hasta 6 palabras (`messagePuzzle.js`). Se ve montado antes de mandar; «Cambiar palabras» lo rehace con otra semilla. No pasa por el filtro de los niños (es del docente), pero sí se avisa si contiene una palabrota. No se guarda en ningún sitio que vea otra persona.
- **Tus palabras**: de **4 a 12** filas «palabra · pista» (`shared/ownWords.js`, que usan la pantalla y el servidor). Palabra: una sola, de 2 a 14 letras, solo letras, sin repetir. Pista: hasta 110 letras y sin decir la palabra (ni en singular o plural). Cada fila mal lleva su aviso al lado y «Listo» dice cuál mirar.
  - **Pegar una lista**: «meseta: llanura elevada», una por línea. Entiende también `=`, `-`, `→`, tabulador (hoja de cálculo), paréntesis, numeradas, con viñeta, con artículo («la isla») y «pista: palabra». Se puede pegar en el botón o en cualquier casilla.
  - **La palabra secreta** lleva **una letra de cada palabra**: con 8 palabras, 8 letras; el orden de las filas lo pone el juego (`server/lib/ownWords.js`, emparejamiento). Tres modos: **La pone el juego** (la busca entre las secretas de los bancos y unas largas; «Otra» propone otra), **La mía** (si no sale, dice qué letra falta y qué palabra cambiar: «Falta la Ñ. Cambia GOLFO por una palabra que la lleve.») y **Sin ella**. Si el juego no encuentra ninguna, sale sin ella y lo dice. Sin secreta no hay columna dorada, y las filas empiezan a la izquierda. Con más de 10 palabras (o dos palabras secretas) va en dos hojas.
  - Lo que se ve en «Así queda» **es** lo que se manda: la propuesta queda escrita en la receta. No pasa por el filtro de niños; si algo suena mal se avisa y se puede mandar.
  - Se guarda solo: lo que está a medias, en el borrador (la parada dice «Le falta algo» y no se manda); lo que ya sale, en **Tus crucigramas** (los 30 últimos; van con la cuenta, `user_kv` `assignments:words`). Usar uno lo copia: lo ya mandado no cambia.
  - Solo hay una pista por palabra: no se ofrece «Otra pista», y **Una letra** se puede pedir desde el principio.
- **Pistas**: «Las de cada cual» (las de su juego, `clueLevel(curso, ajuste)`; puesto) · Fáciles · De reto. Se fija la primera vez que lo abre. Se guardan los dos tableros.
- **Nunca se gastan ayudas de la cuenta: la bolsa ni sale.** Lumi da, gratis y por fila: **Otra pista**, siempre · **Una letra**, tras 2 fallos o tras pedir la otra pista · **La palabra entera**, tras 4 fallos o 2 letras regaladas. La palabra enseñada queda como «se te resistió». Siempre se puede acabar.
- El alumno no ve estrellas. El docente sí (las del juego, contando lo regalado como ayuda).
- **Adivinar la palabra secreta antes de acabar** se permite y no da nada extra.

### 4.5 El tiempo
`unos N minutos` = suma de paradas **con el curso de la clase, igual para todos**, redondeada (de 1 en 1 hasta 10; después de 5 en 5 para el alumno). Funciones en `shared/assignments.js`.

- Pregunta: palabras de enunciado y opciones entre las que lee cada curso por minuto (45, 70, 90, 105, 120, 135 de 1.º a 6.º [supuesto]) + pensar (3, 4, 6, 8 s por dificultad) + tocar (5 s; V/F 4; unir, ordenar y dinero 14; escribir y reloj 12; mapa 8) + leer la explicación (12 s como mucho) + 2 s. Sale entre 5 y 7 minutos por cada 10 [medido el texto].
- Operación: 15 s en 1.º, 12 en 2.º, 11 desde 3.º. Palabra de crucigrama: 43 s (1.º-2.º), 33 (3.º-4.º), 23 (5.º-6.º) [supuesto].
- Aviso en ámbar, sin impedir nada, por encima de 15 minutos (1.º-2.º), 20 (3.º-4.º) y 30 (5.º-6.º): «Unos 24 minutos. Para 2.º es bastante.» · **Quitar algo**.

---

## 5. Base de datos: migración `580_assignments.js`

Se copia **tal cual** (también está en `pruebas/cierre/580_assignments.js`; la de `pruebas/contrato/` es anterior y ya no vale). Ejecutada sobre la base de hoy: aplicarla dos veces no hace nada; con datos dentro, las pantallas de hoy salen idénticas; borrar la cuenta docente lo limpia todo [probado].

```js
// Deberes nuevos (docs/DEBERES.md §5). Solo añade: `homework` y `homework_attempts` no se tocan, y repetirla no hace nada.
export const sql = `
-- Grupos pequeños de una clase. Solo los ve su docente.
CREATE TABLE IF NOT EXISTS class_subgroups (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  name        TEXT    NOT NULL,
  icon        TEXT    NOT NULL DEFAULT 'cometa',
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_class_subgroups_group ON class_subgroups (group_id, id);
CREATE TABLE IF NOT EXISTS class_subgroup_members (
  subgroup_id INTEGER NOT NULL REFERENCES class_subgroups(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (subgroup_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_class_subgroup_members_user ON class_subgroup_members (user_id);
-- El «siempre un poco más fácil / difícil» que guarda el docente.
CREATE TABLE IF NOT EXISTS class_member_prefs (
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shift       INTEGER NOT NULL DEFAULT 0 CHECK (shift BETWEEN -1 AND 1),
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_class_member_prefs_user ON class_member_prefs (user_id);

-- Borradores, guardados con estrella y programados: recetas sin mandar. Ninguna consulta del alumno la lee.
CREATE TABLE IF NOT EXISTS assignment_plans (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT    NOT NULL CHECK (kind IN ('draft', 'kept', 'schedule')),
  title       TEXT    NOT NULL DEFAULT '',
  recipe      TEXT    NOT NULL,                        -- JSON (§6)
  repeat      TEXT    NOT NULL DEFAULT 'once' CHECK (repeat IN ('once', 'week')),
  days        TEXT    NOT NULL DEFAULT '',             -- '1,3' = lunes y miércoles (1-5)
  at_time     TEXT    NOT NULL DEFAULT '14:00',
  next_at     TEXT,                                    -- 'AAAA-MM-DD HH:MM', hora de España; NULL = no sale
  until_day   TEXT,
  runs        INTEGER NOT NULL DEFAULT 0,              -- cuántas tandas han salido (para «por turnos»)
  prepared    TEXT,                                    -- JSON: la próxima tanda, ya elegida
  state       TEXT    NOT NULL DEFAULT 'on' CHECK (state IN ('on', 'paused', 'stuck', 'done')),
  problem     TEXT,
  auto_group  INTEGER REFERENCES class_groups(id) ON DELETE CASCADE,   -- el borrador que se guarda solo: uno por clase; NULL en los demás
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_assignment_plans_auto ON assignment_plans (teacher_id, auto_group) WHERE auto_group IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assignment_plans_group ON assignment_plans (auto_group) WHERE auto_group IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assignment_plans_teacher ON assignment_plans (teacher_id, kind, id);
CREATE INDEX IF NOT EXISTS idx_assignment_plans_next ON assignment_plans (next_at) WHERE next_at IS NOT NULL AND state = 'on';

-- Cada pregunta mandada, UNA vez aunque la tengan mil personas: la clave es la huella de su contenido.
CREATE TABLE IF NOT EXISTS assignment_texts (
  key         TEXT    PRIMARY KEY,
  owner_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,       -- docente, si es de un paquete propio; NULL = del juego
  media       INTEGER NOT NULL DEFAULT 0 CHECK (media IN (0, 1)),   -- 1 = nombra una foto o un audio de docente
  body        TEXT    NOT NULL                         -- JSON con la solución: solo servidor
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_assignment_texts_owner ON assignment_texts (owner_id, media) WHERE owner_id IS NOT NULL;

-- Una tanda: lo que para la clase son «los mismos deberes», aunque lleve varias versiones. Guarda también el globo.
CREATE TABLE IF NOT EXISTS assignment_batches (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  goal        INTEGER NOT NULL DEFAULT 0 CHECK (goal IN (0, 1)),
  goal_need   INTEGER,                                 -- cuántos hacen falta; nunca sube
  goal_stage  INTEGER NOT NULL DEFAULT 0 CHECK (goal_stage BETWEEN 0 AND 4),
  goal_day    TEXT,                                    -- último día en que se miró
  goal_at     INTEGER,                                 -- cuándo voló
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assignment_batches_group ON assignment_batches (group_id, id);

CREATE TABLE IF NOT EXISTS assignments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id    INTEGER NOT NULL REFERENCES assignment_batches(id) ON DELETE CASCADE,
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  title       TEXT    NOT NULL,
  note        TEXT    NOT NULL DEFAULT '',
  audience    TEXT    NOT NULL CHECK (audience IN ('class', 'some', 'rest')),
  tailored    INTEGER NOT NULL DEFAULT 0 CHECK (tailored IN (0, 1)),
  due_day     TEXT    NOT NULL,
  minutes     INTEGER NOT NULL DEFAULT 5,
  repeatable  INTEGER NOT NULL DEFAULT 1 CHECK (repeatable IN (0, 1)),
  fixes       INTEGER NOT NULL DEFAULT 1 CHECK (fixes IN (0, 1)),   -- se ofrece repasar los fallos
  visible_at  INTEGER NOT NULL,                        -- creado + 10 s: hasta entonces se puede deshacer y nadie los ve
  closed_at   INTEGER,
  created_at  INTEGER NOT NULL,
  request_key TEXT,                                    -- del botón «Mandar»: el mismo toque dos veces no manda dos
  plan_id     INTEGER,                                 -- sin clave ajena: el programado se puede borrar
  plan_day    TEXT,                                    -- el día que le TOCABA a la tanda, no el de salida (una fiesta la mueve)
  recipe      TEXT    NOT NULL,
  UNIQUE (request_key, group_id),
  UNIQUE (plan_id, plan_day, group_id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_group ON assignments (group_id, id);
CREATE INDEX IF NOT EXISTS idx_assignments_batch ON assignments (batch_id);

CREATE TABLE IF NOT EXISTS assignment_tasks (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  pos           INTEGER NOT NULL,
  kind          TEXT    NOT NULL CHECK (kind IN ('questions', 'mistakes', 'calc', 'crossword')),
  total         INTEGER NOT NULL CHECK (total > 0),
  pay           INTEGER NOT NULL DEFAULT 1 CHECK (pay BETWEEN 1 AND 4),   -- con qué dificultad se paga, igual para todos
  config        TEXT    NOT NULL,                      -- JSON: lo que se puede enseñar
  content       TEXT    NOT NULL,                      -- JSON: bolsa, comunes o tableros. Solo servidor
  UNIQUE (assignment_id, pos)
);

-- Una fila por persona que los tiene mandados. Sin fila, para esa persona no existen.
CREATE TABLE IF NOT EXISTS assignment_people (
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  due_day       TEXT,                                  -- NULL = la de los deberes
  finished_at   INTEGER,                               -- cuándo acabó la última parada que le faltaba
  late          INTEGER NOT NULL DEFAULT 0 CHECK (late IN (0, 1)),
  chest         TEXT    NOT NULL DEFAULT '' CHECK (chest IN ('', 'look', 'wood', 'coins', 'none')),
  goal_at       INTEGER,                               -- cuándo se le dio lo del globo
  feedback      TEXT,
  feedback_at   INTEGER,
  seen_at       INTEGER,                               -- cuándo leyó el mensaje
  picks         TEXT,                                  -- JSON { idParada: { keys, r, own } | { board } }; NULL = lo común
  fixes         TEXT,                                  -- JSON: el repaso, [{ task, id, by, same, ok, at }]
  excused_at    INTEGER,                               -- «No hace falta que los haga»: ni le salen ni cuentan. Se puede deshacer
  UNIQUE (assignment_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_assignment_people_user ON assignment_people (user_id, finished_at, assignment_id, due_day);

CREATE TABLE IF NOT EXISTS assignment_work (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id        INTEGER NOT NULL REFERENCES assignment_tasks(id) ON DELETE CASCADE,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  number         INTEGER NOT NULL CHECK (number > 0),  -- «a la primera» = el menor con void = 0
  correct        INTEGER NOT NULL DEFAULT 0,
  total          INTEGER NOT NULL,
  score          INTEGER NOT NULL DEFAULT 0,
  blind          INTEGER NOT NULL DEFAULT 0,           -- falladas sin tiempo de leerlas
  late           INTEGER NOT NULL DEFAULT 0 CHECK (late IN (0, 1)),
  void           INTEGER NOT NULL DEFAULT 0 CHECK (void IN (0, 1)),   -- «Que los haga otra vez»: se guarda y no cuenta para nada
  started_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  finished_at    INTEGER,
  question_order TEXT    NOT NULL DEFAULT '[]',
  answers        TEXT    NOT NULL DEFAULT '[]',        -- [{ id, answer, correct, ms }], con índices originales
  result         TEXT,                                 -- JSON del crucigrama
  UNIQUE (task_id, user_id, number)
);
CREATE INDEX IF NOT EXISTS idx_assignment_work_summary ON assignment_work (task_id, user_id, void, number, finished_at, correct, total, late, blind);
CREATE INDEX IF NOT EXISTS idx_assignment_work_user ON assignment_work (user_id, task_id, void, number, finished_at, correct, total);
CREATE UNIQUE INDEX IF NOT EXISTS idx_assignment_work_open ON assignment_work (task_id, user_id) WHERE finished_at IS NULL;

-- Respuestas de los deberes nuevos por dificultad de verdad: se RESTAN de «por dificultad» en las estadísticas que ve quien juega (§3.3).
CREATE TABLE IF NOT EXISTS assignment_levels (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  difficulty  INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 4),
  answers     INTEGER NOT NULL DEFAULT 0,
  correct     INTEGER NOT NULL DEFAULT 0,
  total_ms    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, difficulty)
) WITHOUT ROWID;

-- La versión anterior no sabe que estas fotos y audios se usan y los borraría: la base no la deja mientras viva su docente.
CREATE TRIGGER IF NOT EXISTS keep_assignment_photos BEFORE DELETE ON custom_images
WHEN EXISTS (SELECT 1 FROM users WHERE id = OLD.user_id)
 AND EXISTS (SELECT 1 FROM assignment_texts WHERE owner_id = OLD.user_id AND media = 1 AND instr(body, 'foto:' || OLD.id) > 0)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS keep_assignment_audios BEFORE DELETE ON custom_sounds
WHEN EXISTS (SELECT 1 FROM users WHERE id = OLD.user_id)
 AND EXISTS (SELECT 1 FROM assignment_texts WHERE owner_id = OLD.user_id AND media = 1 AND instr(body, 'audio:' || OLD.id) > 0)
BEGIN SELECT RAISE(IGNORE); END;

-- Con unos deberes (o su clase, o la cuenta de su docente) se van también los crucigramas a medias.
CREATE TRIGGER IF NOT EXISTS drop_assignment_plays BEFORE DELETE ON assignments BEGIN
  DELETE FROM crossword_plays WHERE user_id IN (SELECT user_id FROM assignment_people WHERE assignment_id = OLD.id)
    AND play IN (SELECT 'h-' || id FROM assignment_tasks WHERE assignment_id = OLD.id);
END;
`;
export function up(db) { db.exec(sql); }
```

**Qué lleva cada JSON**

| Columna | Forma | ¿Sale al alumno? |
|---|---|---|
| `tasks.config` | `{ label, packs: [{ id, name, emoji, colors, style }], withSounds }` · calc: `{ label }` · crucigrama: `{ label, map, secret: bool, words: 8 }` (`secret: false` si va sin palabra secreta) | Sí, con lista cerrada de campos |
| `tasks.content` | `questions`/`mistakes`: `{ fixed: [clave], common: [clave], bag: { '1': [clave]… } }`; sin a medida, todo en `fixed` · calc: `{ ops: [operación entera], level, step }` · crucigrama: `{ boards: { easy, hard } }` (con tus palabras, solo `easy`) o `{ puzzle: 'pirata-07' }` | **Nunca** |
| `people.picks` | `{ '<parada>': { keys: [clave], r: 3, own: 2, s: -1 } }` (receta, cuántas de sus fallos, ajuste de esta vez) · crucigrama `{ board: 'easy' }` | **Nunca** |
| `people.fixes` | `[{ task, id, by, same, ok, at }]`: qué falló, con cuál se repasó, si se arregló | solo «Arregladas: 3» |
| `work.answers` | como hoy: `[{ id, answer, correct, ms }]` | solo las suyas ya contestadas |
| `work.result` | crucigrama: `{ stars, rows: [{ row, word, tries, letters, told, other }] }` | palabras propias; nunca estrellas |
| `recipe`, `prepared` | §6 | **Nunca** |

**Reglas**
- `assignment_texts.key` = 16 primeras letras de `sha256((owner_id ?? '') + '|' + body)` en base64url. El `body` es la copia que hoy hace `chosenQuestions` más `real` = su dificultad de verdad; `d` se pone al servir (`pay`). Las de paquetes propios llevan `owner_id`: se van con la cuenta docente. Limpieza de las que ya no usa nadie: una vez al día, solo las que tienen dueño, por trozos.
- **Entrar en la clase**: `groups.join` → `assignments.enroll(groupId, userId)`: una fila por tanda en plazo con versión `class` o `rest`, y sus `picks`. Al arrancar se repasa a quien entró con una versión anterior puesta.
- **Salir**: las filas se quedan, pero **toda consulta une con `class_group_members`**. Si vuelve, recupera todo. Se le quita de los grupos y de `class_member_prefs`.
- Fecha que vale: `COALESCE(p.due_day, a.due_day)`.
- **«No hace falta que los haga»** = `people.excused_at`. Toda lista, cuenta, globo rojo, «18 de 20», frase y meta lleva `excused_at IS NULL`. Se quita y vuelve todo. Si los tenía abiertos, al seguir le sale lo mismo que si se hubieran borrado: «Estos deberes ya no están. Lo que has ganado es tuyo.»
- **«Que los haga otra vez»** = `work.void = 1` en todos sus intentos (y `finished_at` en el que estuviera abierto, porque solo puede haber uno), `people.finished_at`, `late` y `fixes` vacíos y fuera su fila `h-<parada>` de `crossword_plays`. `chest` **no** se vacía: no hay segundo cofre. **«A la primera» es siempre el `number` más bajo con `void = 0`.** Las respuestas anuladas salen de la frase, la ficha y el informe; de `answer_stats` no se pueden sacar (son sumas) y no importa: lo reciente pesa más.
- **`plan_day` es el día que le TOCABA**, no el de salida.
- `assignment_levels` y `assignment_answered`: §3.3.
- `people.finished_at` = todas las paradas que se pueden hacer, terminadas una vez. Una parada imposible (mapa o sonido que ya no existe) es `gone` y no cuenta; si lo son todas, los deberes no salen como pendientes.
- Las listas **no leen** `content`, `answers` ni `picks`. Las consultas de `plan/TECNICA.md` §12 están medidas: con 60 personas × 200 deberes × 3 paradas, 13 + 23 ms la del docente y 1 ms la del alumno.
- **Tamaño** [medido]: 200 deberes para 30 personas a medida, 6 MB la primera clase y 1,2 MB las siguientes; copiando por persona serían 24,7 MB.
- `user_kv`: `assignments:last` (lo último puesto, por clase), `assignments:holidays` (las quitadas y las añadidas; las de costumbre se calculan), `assignments:ownPack`, `assignments:notYet` (por clase, hasta 500 ids; lleno, sale la más antigua), `assignments:notices` y `assignments:aloud` (alumno).

---

## 6. La receta y las constantes

**Una sola receta** sirve para mandar, borradores, guardados, programados, «Otra vez», refuerzo y reto.

```js
Recipe = {
  v: 1,
  title: '', note: '',                       // '' = lo pone el servidor · nota hasta 200 letras
  groupIds: [4],                             // más de una solo con audience 'class'
  audience: { kind: 'class' } | { kind: 'some', userIds: [12], subgroupIds: [3] } | { kind: 'rest', batchId: 88 },
  due: { day: '2027-01-15' } | { weekday: 5 },   // weekday (1-5): solo en programados
  tailored: false, repeatable: true, fixes: true, goal: true,
  turns: false,                              // solo en programados: un tema cada vez
  tasks: [                                   // de 1 a 5
    { kind: 'questions', packIds: ['mates'], concept: null, difficulty: null, count: 10, shift: 0, sounds: false, fixed: [], pool: null },   // concept: 'fracciones' (§23.1), solo con un planeta de CONCEPTS.packs
    { kind: 'mistakes', packIds: [], count: 5, pool: null },
    { kind: 'calc', ops: ['resta'], tables: [], carry: true, count: 10, shift: 0, pool: null },
    { kind: 'crossword', secret: 'INVIERNO', map: 'pirata', clues: 'auto', seed: 3 },
    // o { kind: 'crossword', puzzle: 'pirata-07', clues: 'auto' }
    // o { kind: 'crossword', words: [{ word: 'MESETA', clue: 'llanura elevada' }, …], secret: 'LIBÉLULA' | '', auto: true, map: 'pirata', clues: 'auto', seed: 3 }   // auto: la propone el juego y queda escrita en secret
  ],
  people: { '12': { shift: -1 } },           // ajuste solo de esta vez
  seed: 81234
}
```

- `difficulty`: `null` (la del curso) o de 1 a 3 valores de 1-4. Con `tailored` se ignora y vuelve a `null`.
- `fixed`: ids elegidos a mano, en orden. `pool`: lo que eligió el servidor en la vista previa (ids; en cálculo, claves). `null` = elige al mandar. **Mandar sin vista previa es lo normal.**
- `ops`: `suma`, `resta`, `tablas`, `division`, `dobles`, `retos`; vacío = lo del curso.
- Un borrador admite una receta incompleta; se comprueba entera al mandar.

### `shared/assignments.js` (archivo nuevo)

En `shared/constants.js` solo entra la línea `assignment` de `SOLO_MODES` (paso 0).

```js
export const ASSIGNMENTS = Object.freeze({
  stops: 5, items: 40, crosswords: 1, counts: [5, 10, 15, 20], mistakeCounts: [5, 10], maxDays: 120,
  perGroup: 200,                      // contando los de antes
  drafts: 20, autoDraftDays: 14, notYetMax: 500, kept: 30, schedules: 10, subgroups: 8, subgroupNameMax: 24,
  titleMax: 50, noteMax: 200, feedbackMax: 140, undoMs: 10_000, undoGraceMs: 30_000,
  tailorMinAnswers: 8, common: { 5: 2, 10: 3, 15: 4, 20: 5 }, own: { 5: 1, 10: 3, 15: 4, 20: 6 }, bagPerDifficulty: 10, bagTimes: 10,
  stopXp: 20, chest: 'wood', chestsPerDay: 1, bonusCoins: 30, bonusPerDay: 3,       // bonusPerDay: cofre incluido y compartido con los de antes
  calcCoins: 1, calcXp: 4,            // × el multiplicador de `pay`
  fixXp: 5, fixMax: { 1: 3, 2: 3, 3: 5, 4: 5, 5: 5, 6: 5 },
  blindMs: 1500, blindMsPerChar: 12, blindCalcMs: 1000, blindMin: 4, blindShare: 0.5, lookCount: 3, lookFromGrade: 3, aloudToGrade: 2, resumeAskMs: 1_800_000,
  goalShare: 0.75, goalFloor: 0.5, goalStep: 0.1, goalMin: 8, goalActiveDays: 21, goalCoins: 40, idleRun: 3, goalCoinsPerWeek: 2, goalLookDays: 14,
  badgeLateDays: 7, noticesPerDay: 2, noticeHours: [8, 21],
  scheduleHour: '14:00', scheduleHours: ['07:00', '21:00'],
  weakCalcMin: 5, weakCalcBelow: 1 / 3, weakPackMin: 12, weakPackShare: 0.4, weakPeople: 3, weakClassShare: 0.2, weakDays: 30, soonPeople: 5,
  goodMin: 12, goodShare: 0.8, changeMin: 30, changePoints: 20, trendMin: 20, trendPoints: 3,
  boardItems: 8, boardAnswers: 5, boardMisses: 3,
  longMinutes: { 1: 15, 2: 15, 3: 20, 4: 20, 5: 30, 6: 30 },
  readWpm: [null, 45, 70, 90, 105, 120, 135], calcSeconds: [null, 15, 12, 11, 11, 11, 11], wordSeconds: [null, 43, 43, 33, 33, 23, 23],
});
// Puras, usadas a los dos lados: whenOf(dueDay, today) · minutesOf(stops) · titleOf(tasks, names) · stageOf(done, need) · goalOf(active, lastShares) · isFast(entry, chars) · isBlind(entry, chars) = isFast && fallada · stopBlind(entries) · stopLabel(task, names) · publicAssignment(state)
```

---

## 7. API

Todo bajo `/api`, con los errores de hoy (`{ error: { code, message, details } }`). Días `AAAA-MM-DD` de España; momentos, ISO. Escrituras: el límite `groups-write` de hoy (120 por minuto), puesto **ruta a ruta**: con tres archivos montados en `/assignments`, un `router.use` en cada uno contaría cada petición tres veces. Búsqueda: 60 por minuto. Cuerpo: 100 KB.

**Permisos**: las rutas de docente exigen `assertTeacher` **y** ser dueño de la clase. Lo ajeno contesta `404`, nunca `403`. Un alumno llega solo por su fila en `assignment_people`, estando en la clase, con docente activo pasado `visible_at` y sin `excused_at`.

**Aviso al construir**: hay tres archivos de rutas montados en `/assignments` (§22). Los permisos de docente y el límite de escrituras van **ruta a ruta**, no con `router.use`, o cortarían `/mine` a los alumnos. Los `:id` solo casan con números.

**Las rutas de hoy no cambian**: `/groups/mine`, `/groups/:id`, `/groups/homework…` contestan lo mismo, con **dos campos más** para que las pantallas de la clase no digan «0 deberes»: `assignmentsOpen` en cada clase del docente (parte 1, `groups.js`) y `assignments: { done, total }` en cada alumno del seguimiento, la ficha y el CSV (parte 3, `groupProgress.js`). Los de hoy (`homeworkOpen`, `homework`) no cambian; las pantallas suman los dos (parte 4).

### 7.1 Docente · mandar (`routes/assignments-teacher.js`)

| Petición | Cuerpo | Respuesta |
|---|---|---|
| `GET /assignments/start?groupId=4` | | `Start`: todo lo que hace falta para la pantalla vacía. Sin `groupId`, la última clase usada |
| `POST /assignments/preview` | `{ recipe, exclude?: [ids] }` | `Preview`: elige (o respeta `pool`) y devuelve la receta completada |
| `GET /assignments/questions?q=volcan&packIds=&difficulty=1,2&types=write,img,snd&fresh=1&groupId=4&after=30` | | `{ questions: [TeacherQuestion], total, next: 60 \| null }`, de 30 en 30 |
| `POST /assignments/own-question` | `{ question }`, como en el editor de paquetes | `{ question: TeacherQuestion }` |
| `POST /assignments` | `{ recipe, requestId, planId? }` | `201 { assignments: [Item], undoUntil }`. El mismo `requestId` devuelve lo ya mandado. `planId`: el borrador que se gasta |
| `POST /assignments/withdraw` | `{ ids: [31, 32] }` | `{ plan }`: vuelve a borrador. `409 started` si alguien ha empezado; `400` si no salieron del mismo envío |
| `GET /assignments?groupId=4&before=120` | | `{ today, now: [Item], past: [Item], more, plans: [Plan], subgroups: [Subgroup], globe }`. 40 como mucho; mezcla los de antes (`kind: 'classic'`) |
| `PATCH /assignments/:id` | `{ title?, note?, dueDay?, repeatable?, fixes?, closed? }` | `{ assignment: Item }` |
| `PUT /assignments/:id/tasks` | `{ recipe }` | `{ assignment }`. `409 started` si alguien ha empezado |
| `DELETE /assignments/:id` | | `{ ok: true }`. Lo ganado se conserva |
| `DELETE /assignments?groupId=4` | | `{ removed: 12 }`: todos los de esa clase, también los de antes, de una vez o ninguno («Borrar los deberes de este curso»). Programados y guardados se quedan |
| `PUT /assignments/not-yet` · `GET …?groupId=4` | `{ groupId, ids, on }` | `{ ids, total }`; el `GET`, además, `questions: [TeacherQuestion]`: «No lo hemos dado». Vale para mandar, bolsas y programados de esa clase |
| `GET /assignments/:id/recipe` · `?classic=1` | | `{ recipe, sentTo: { groupId, day } }`: para «Otra vez» (sin fecha, sin `people`, `rest` → `class`, `pool: null` a la misma clase y con las mismas a otra) |
| `GET·POST·PATCH·DELETE /assignments/plans[/:id]` | `{ kind, recipe, title?, repeat?, days?, at?, untilDay? }` · `PATCH` además `{ paused }`, `{ skipNext: true }`, `{ prepared: Recipe }` | `{ plan }` |
| `GET·PUT /assignments/holidays` | `{ days: [{ from, to, name }], off: ['Navidad'] }`, hasta 40 añadidas | `{ days: [{ from, to, name, own }], off }`: las de costumbre vienen **puestas** |
| `POST /assignments/subgroups` · `PATCH·DELETE /assignments/subgroups/:id` | `{ groupId, name, icon, userIds, alsoOpen? }` | `{ subgroups }` |
| `POST /assignments/words/preview` | `{ words, secret, auto, map, seed }` | `{ task, board: ClassBoard, warnings }`: comprueba y monta; no guarda nada |
| `GET·POST /assignments/words` · `DELETE …/words/:id` | `POST`: lo mismo, con `id?` | «Tus crucigramas»: `{ list: [{ id, words, secret, auto, map, seed, at }], max: 30 }` · `{ crossword }` · `{ ok }`. Con las mismas palabras no se repite: se cambia el que había |
| `GET /assignments/words/:id/board` | | `{ groupId: null, board: ClassBoard }`: para la pizarra (§13.7) |
| `PUT /assignments/prefs` | `{ groupId, userId, shift: -1\|0\|1 }` | `{ ok: true }` |

```js
Start = { today: '2027-01-10', group: { id: 4, name: '3.º B', color, grade: 3, people: 24 }, groups: [{ id, name, people }],
  recipe: Recipe,                                      // vacía de paradas y con todo lo demás puesto
  dueChoices: [{ day: '2027-01-11', label: 'Mañana' }, { day: '2027-01-13', label: 'Miércoles' }, { day: '2027-01-15', label: 'Viernes' }], usualDay: '2027-01-15',
  packs: [{ id: 'mates', name: 'Matemáticas', emoji, colors, style, seconds: [null, 34, 31, 36, 40], hard: true,   // los suyos primero; hard = «Les está costando»; seconds = por pregunta y dificultad
    concepts?: [{ id: 'fracciones', label: 'Fracciones', short: 'las fracciones', plural: true, available: [null, 12, 30, 9, 4] }] }],   // solo Mates y Lengua (§23.1), sin «otras»; las que quedan por dificultad: conceptCounts() dice si se ofrece y con cuántas
  usual: { count: 10, difficulty: null },              // count: siempre una de ASSIGNMENTS.counts, aunque lo último fueran 8 elegidas una a una
  ownPacks: [{ …como packs, total, available: [null, 8, 0, 0, 0], withSounds: [null, 8, 0, 0, 0] }],   // cuántas hay de cada dificultad: el «+» no pasa de ahí y se dice la que saldrá de verdad
  others: [{ id, name, emoji, colors, style, off: true }],   // no se ofrecen, pero pueden venir en unos deberes de otro día: planetas apagados y paquetes de otros docentes
  subgroups: [Subgroup], people: [{ userId, alias, avatar }],
  draft: null | { id, title }, again: [{ id, kind: 'path'|'classic', title, count, day }], kept: [{ id, title }],   // again: los 3 últimos DISTINTOS (recetas iguales, una vez)
  can: { calc: true, crossword: true, sounds: true, experto: true, levels: [1, 2, 3, 4] }, noSchool: [{ day: '2027-01-15', name: 'Fiesta' }] }

Preview = { recipe, minutes: 6, warnings: [{ code: 'repeated'|'long'|'few'|'sent_before'|'no_school', text }],
  tasks: [{ kind: 'questions', questions: [TeacherQuestion], bag: [TeacherQuestion], available: 143 }        // questions = iguales para todos; bag = de donde salen las demás
        | { kind: 'calc', ops: [{ key: '42-17', text: '42 − 17', result: 25 }] }
        | { kind: 'crossword', rows: [{ cells: 7, at: 0, word, clue }], letters: 8, map }],
  people: null | [{ userId, alias, avatar, side: 'easier'|'same'|'harder', counts: [7,3,0,0], right: 31, total: 52, shift: 0, noEasier: false, questionIds: [..] }] }   // solo a medida

Item = { id, kind: 'path'|'classic', title, note, dueDay, when: 'now'|'late'|'past', closed, createdAt, audience: 'class'|'some'|'rest', tailored, minutes, repeatable, fixes,
  people: 24, started: 16, done: 14, canWithdraw: false, kept: false, keptId: null,   // keptId: el número de lo guardado, para quitar la estrella · people: sin los que no hace falta que los hagan
  stops: [{ id, kind, label, packs, concept: null | 'Fracciones', total, gone }] }   // concept: solo para el docente; al alumno nunca (publicAssignment lo quita)
Subgroup = { id, name, icon, userIds: [..] }
Plan = { id, kind, title, recipe, groupNames, repeat, days: [1], at: '14:00', nextAt: '2027-01-11 14:00', nextDue: '2027-01-15', untilDay, state, problem: null | { code, text }, prepared: null | Preview, updatedAt }
```

`TeacherQuestion` es la de hoy (`teacherQuestion` en `homework.js`), con la solución: solo sale en rutas de docente.

Ejemplo, los tres toques:

```
GET  /api/assignments/start?groupId=4
POST /api/assignments  { "requestId": "k3f9…", "recipe": { "v":1, "title":"", "note":"", "groupIds":[4], "audience":{"kind":"class"}, "due":{"day":"2027-01-15"},
     "tailored":false, "repeatable":true, "fixes":true, "goal":true, "tasks":[{"kind":"questions","packIds":["mates"],"difficulty":null,"count":10}], "people":{}, "seed":81234 } }
→ 201 { "assignments":[{ "id":31, "title":"Matemáticas", "dueDay":"2027-01-15", "people":24, "done":0, "minutes":6, … }], "undoUntil":"2027-01-10T17:42:10.000Z" }
```

**Errores** (`409` con `details.reason` salvo los `400`): `not_enough_questions` (con `available`), `stale_question` (`400`, con `ids`), `secret_not_possible` (con `letter`; con tus palabras, además `letters` y `missing`), `words` (`400`, con `row` y `rows`: el aviso de cada fila o `null`), `secret_in_text` (`400`), `not_member` (`400`, sin decir quién), `too_much` (`400`: paradas, preguntas o crucigramas de más), `max_assignments`, `max_plans`, `max_subgroups`, `calc_unavailable`, `started`, `closed`, `batch_gone`, `rest_not_reusable` (`400`). `max_plans` es solo para guardar a mano: Retirar y Deshacer no cuentan para ese tope.

```js
ClassBoard = { map, cols: 13, col: 4 | null, secret: 'LIBÉLULA' | '', sheets?: [{ from, to }],      // CON las soluciones: solo en rutas de docente, y de lo suyo
  rows: [{ start: 2, at: 2, key: 'VOLCAN', word: 'VOLCÁN', clue, other: null | 'la otra pista', image: null | { src, alt }, fact: null | '…' }] }
```

### 7.2 Docente · seguir (`routes/assignments-report.js`)

| Petición | Cuerpo | Respuesta |
|---|---|---|
| `GET /assignments/:id` | | `{ assignment: Item, group, says: Say, more: [Say], stops: [StopReport] }`. **Sin un solo nombre, alias, avatar ni `userId`** |
| `GET /assignments/:id/people` | | `{ people: [Person], who: { 'calc:resta-llevando': [12, 15] } }`: se pide al tocar «Ver quiénes» o «Ver la lista» |
| `GET /assignments/:id/next?say=calc:resta-llevando&kind=reinforce\|challenge&to=those\|class` | | `{ recipe, people: 9 }`. `class`: a toda la clase, a medida, con `shift: -1` para esas 9. **No manda nada**: abre la pantalla de mandar |
| `GET /assignments/:id/board?say=…` | | `{ items: [BoardItem] }`, hasta 8 |
| `GET /assignments/:id/crossword` | | `{ groupId, board: ClassBoard }`: el crucigrama de esos deberes, para hacerlo juntos (§13.7). `404` si no llevan |
| `POST /assignments/board/similar` | `{ groupId, id }` o `{ op }` | `{ item: BoardItem \| null }` |
| `PATCH /assignments/:id/people/:userId` | `{ dueDay }` (`null` = la de todos) · `{ excused: true\|false }` | `{ person }` |
| `POST /assignments/:id/people/:userId/again` | | `{ person }`: anula lo hecho y empieza de cero |
| `POST /assignments/excuse` | `{ groupId, userId }` | `{ changed: 3 }`: todos los que tenga abiertos |
| `GET /assignments/idle?groupId=4` | | `{ count: 2, people: [{ userId, alias, avatar }] }`: sus 3 últimos con la fecha pasada, sin empezar |
| `POST /assignments/away` | `{ groupId, userId, dueDay }` | `{ changed: 3 }`: todos los que tenga abiertos |
| `POST /assignments/:id/feedback` | `{ userIds: [..] \| 'done', text }`; `''` lo quita | `{ sent: 20, kept: 2, undoUntil }`. `'done'` **no pisa** a quien ya tiene mensaje ni va a quien lo hizo a ciegas |
| `POST /assignments/:id/feedback/undo` | | `{ ok: true }`: 10 segundos. Hasta entonces nadie lo ve (`feedback_at` en el futuro) |
| `GET /assignments/:id/csv` | | CSV con la protección de fórmulas de hoy |
| `GET /assignments/people/:groupId/:userId?from=&to=` | | `Report`: ficha e informe |

```js
Say = { id: 'calc:resta-llevando', kind: 'soon'|'calc'|'question'|'pack'|'word'|'few'|'fine', text: 'A 9 les cuesta restar llevando', count: 9, action: 'reinforce'|'board'|'challenge'|null,
        why: null | 'Casi siempre olvidan quitar la decena que abrieron.', sample: null | { text: '42 − 17', put: '35', is: '25' } }
Person = { userId, alias /* su «nombre en clase» o, si no lo tiene, su apodo: nunca null; también en la hoja de cálculo y en los avisos */, username, avatar, status: 'todo'|'half'|'done', late, dueDay, extended, tailored: false, feedback: '', feedbackSeen, excused: false, fast: false /* «muy deprisa» */, blind: null | [6, 10],
        first: null | { right: 12, total: 15 }, best: null | { right, total, times: 2 }, fixed: null | [3, 5],
        stops: { '71': { status, right, total, stars: null, helps: null, told: null, counts: null | [7,3,0,0] } } }
StopReport = { id, kind, label, finished: 22,
        questions?: [{ …TeacherQuestion, answers, correct, distribution }],            // más falladas primero; en cálculo, igual con { text, result, wrong: [{ answer, n }] }
        words?: [{ word, clue, resisted: 5, people }], stars?: [n0, n1, n2, n3], helps?: { mean: 1.2 } }
BoardItem = { type: 'question'|'calc'|'word', question?: TeacherQuestion, op?: { text, result }, word?: { clue, answer }, trick: '…', steps: null | Steps, hasSimilar: true }
Report = { person: { alias, avatar }, group, since, from, to, done: [18, 20], fixed: 12,
        trend: null | { difficulty: 2, points: [{ day, pct, answers }] },               // null = «Aún no se ve»
        packs: [{ id, name, change: 'up'|'same'|'down'|null, now: [18, 30], before: [25, 30] }], good: [Line], learning: [Line], home: ['…', '…'], calc: null | { good: [..], learning: [..] },
        tell: ['En Ciencias casi todo han sido preguntas fáciles. La hoja no lo dice: cuéntalo tú si hace falta.'],   // solo pantalla
        easy: { shift: 0, byPack: [{ name, text: 'Fácil y media' }] },                 // solo ficha; nunca en el informe
        assignments: [Item + su Person] }
Steps = { kind: 'resta'|'suma', lines: ['A 2 no le puedes quitar 7. Abre una decena.', 'Ahora sí: 12 − 7 = 5', 'Te quedaban 3 decenas: 3 − 1 = 2'], tens: [4, 1], ones: [2, 7], opened: true }
```

### 7.3 Alumno (`routes/assignments-student.js`)

| Petición | Respuesta |
|---|---|
| `GET /assignments/mine` | `{ today, cards: [Card], messages: 1, globes: [{ groupId, groupName, stage: 0-4, flown: 3 }], notice: null \| Notice }` |
| `GET /assignments/mine/:id` | `{ today, card: Card + { noteText, messageText, fixed, chestSaved? } }` |
| `POST /assignments/mine/:id/message` | `{ ok: true }`: lo ha leído |
| `POST /assignments/mine/notice` `{ id }` | `{ ok: true }`: ya lo ha visto |
| `POST /assignments/mine/voice` `{ on }` | `{ ok: true }`: la voz, solo dentro de los deberes (§18) |
| `POST /games` `{ mode: 'assignment', taskId, formats, sounds, knowsSounds, views }` | como toda partida, con `assignment: Playing` |
| `POST /games` `{ mode: 'assignment', assignmentId, review: true, … }` | el repaso (§10) |
| `POST /crosswords/plays` `{ play: 'h-71' }` y el resto de `/crosswords/plays/h-71…` | las de hoy, sin rutas nuevas (§8.3) |

```js
Card = { id, kind: 'path'|'classic', title, groupName, aloud /* 1.º y 2.º: true de salida */, lastAt, again: true? /* se los han vuelto a poner */, dueDay, when: 'today'|'tomorrow'|'soon'|'later'|'past', extended: true?, minutes: 10,
  status: 'todo'|'half'|'done', closed, stops: [Stop], next: 71 | null, note: true, message: null | { isNew: true }, withSounds, chest: 'locked'|'look'|'given'|null, canFix: 2, canRepeat, chestSaved?: true /* solo en `/mine/:id`: el cofre está guardado y sin abrir */,
  homework?: {…}  /* solo 'classic': el objeto de hoy, para su tarjeta y su partida de siempre */ }
Stop = { id, kind: 'questions'|'mistakes'|'calc'|'crossword', label, packs?, map?, total: 10, answered: 4, status, right?: 8 /* solo terminada */, gone? }
Playing = { id, taskId, title, label, kind, pos: 1, stops: 3, answered, total, review?: { index: 1, total: 3, same: false, about: null | { q, yours, right, x, steps } } }
// Playing viaja en `game.assignment` (preguntas y cálculo) o en `assignment` (crucigrama); Finish, en `summary.assignment` o en `finished.assignment`.
Finish = { id, right: 8, total: 10, xp, coins, left: 1, next: { taskId, kind, label } | null, done: false, chest: null|'wood'|'coins'|'look'|'none', bonus: 0|30, canFix: 3, secret?: 'INVIERNO' }   // en el final de la partida y del crucigrama, como `assignment`
Notice = { id: 'new:31'|'tomorrow:31'|'globe:88', kind, title?, count?, dueDay?, minutes?, assignmentId?, coins? }
```

**El alumno nunca recibe**: que van a medida o para algunos, recetas, `d`, puntos, `pay`, cuántos los han hecho o faltan, la meta en número, que hay un globo para unos sí y para otros no (el globo sale solo en `globes`, uno por clase), la fecha de los demás, ni nada programado, en borrador o sin salir.

### 7.4 WebSocket

`{ t: 'assignment_new', assignmentId, title, groupName }`, pasados los 10 segundos y solo a quien tiene fila. Lo manda `plans.tick()`; si el servidor se reinicia justo ahí, el aviso se pierde y no pasa nada: `/mine` ya los enseña. `{ t: 'assignment_feedback', assignmentId }`, solo a esa persona. Una pestaña antigua no los conoce y no hace nada. Al recibirlos, la pantalla espera de 0 a 5 segundos al azar antes de pedir datos.
El globo rojo sigue siendo `homeworkPending`: los de antes, como hoy, **más** los nuevos pendientes (sin los de más de 7 días tarde).

---

## 8. Hacerlos por dentro

### 8.1 Preguntas y cuentas
- `assignments.play.gameSetup(userId, taskId)` devuelve lo mismo que hoy `homework.gameSetup`. `groups/attempts.js` pasa a `createAttempts(ctx, { table, key, load })` y sirve a las dos tablas.
- `MODE_RULES.assignment = { ...MODE_RULES.homework, views: <la versión nueva> }`; se excluye de `CHOSEN_MODE_IDS`. Tocar en `games.js`: `SETUPS`, elegir servicio, `settleHomework`, `baseEarnings`, `homeworkIdOf`, `knownGame`.
- `state.homework` lleva `kind: 'assignment'`, `workId`, `assignmentId`, `taskId` y **ningún `attemptId`**: así una versión anterior no puede escribir en el intento de otra persona.
- En `game_history` y presencia se guarda `mode: 'homework'` con `meta: { gameId, assignmentId, taskId }`: perfil, rachas y versión anterior lo entienden.
- `d` = `pay` en todo lo que paga o puntúa; `real` va a `activity.recordAnswer` con `shownDifficulty: pay` (§3.3), y no se llama si la respuesta es de las rápidas (§9). `questionView`, `lastQuestionView`, `answersView` y `gameView` **omiten** `d`, `difficulty`, `currentDifficulty`, `finalDifficulty`, `score` y `points` en este modo.
- Sin reloj, comodines ni marcador. Se guarda respuesta a respuesta; se sigue en otro ordenador, en la misma pregunta. Dejar una parada a medias no impide empezar otra.
- Cálculo y palabras de crucigrama llevan `noStats`: no llaman a `recordAnswer` de tema. Cálculo emite `'answer'` (§4.3); el crucigrama no, como hoy.

### 8.2 «A la primera»
El primer intento sin anular (el `number` más bajo con `void = 0`) se cierra al terminar cada parada y **no cambia**, salvo que el docente toque «Que los haga otra vez» (§13.4). Es la nota que ve el docente. Repetir (si se deja) crea otros intentos, sin premios, y se ve al lado. En los de antes sigue mandando la mejor.

### 8.3 Crucigrama
- `crosswords.locate` aprende `h-<parada>`: pide `assignments.play.crosswordOf(userId, taskId)`, que comprueba la fila y abre el tablero guardado o el nivel del mapa. `puzzle = 't-<parada>'`: la versión anterior se la salta y contesta 404 [probado].
- **La fila de `assignment_work` nace al ABRIR**, en la misma transacción que la partida. Desde ahí cuenta como empezado y ya no se puede Retirar ni cambiar las paradas.
- `finish()` se va por **una rama propia** para `kind: 'task'` **antes** de `first`: ni ayuda de bienvenida, ni barra de ayudas, ni contadores `cw:*`, ni mapa.
- La vista y el final en este modo **no llevan** `stars`, `best`, `bag` ni `secretPrize`. La acción `secret` vale y no paga.
- `open({ again: true })` solo si los deberes son `repeatable`; crea otro intento y no paga.
- No pasa por `assertOn()` del Panel (§19.1). No gasta el cupo de envíos entre amigos ni la bolsa de ayudas.
- Ayudas de Lumi: `POST /crosswords/plays/h-71/help { kind: 'clue'|'letter'|'word', row, seen }`; si aún no toca, `409 not_yet`. Cada fila del tablero lleva `gift: { letter: false, word: false }`. `clue` devuelve la otra pista y no cuenta como fallo. Con tus palabras, `gift.clue: false`: no hay otra.
- Sin palabra secreta, `board.secret` y `board.col` son `null`: el tablero (`ui/cruci-board.js`) no pinta la columna, no deja adivinar nada y acaba con la última palabra.
- **`right` y «a la primera»**, como en las demás paradas: las palabras sin ningún fallo y sin que Lumi las enseñara (`firstTrySql` en `common.js`), en el final, en el camino y en la lista del docente. Lo que se **paga** (`correct`) y lo que se **repasa** (`canFix`) no cambia: todas las que no enseñó Lumi, aunque se fallaran antes.
- Premio nuevo `kind: 'task'` en `finish`: por palabra no enseñada entera, `ROW_COINS[tier]` y `ROW_XP[tier]` con el tier del curso de la clase (1.º-2.º → 0, 3.º-4.º → 1, 5.º-6.º → 2). Sin estrellas ni mapa. Después, en la misma transacción, `finishTask`.

### 8.4 Acabar
`finishTask(userId, taskId, { correct, total, result, blind })` cierra el trabajo; si no queda ninguna parada, pone `people.finished_at` y `late`, y decide el cofre (§9). Todo en una transacción: dos pestañas o dos toques dan un solo cofre.

---

## 9. Cofre y premios

| Qué | Cuánto | Tope |
|---|---|---|
| Pregunta a la primera | como hoy: 3 · 5 · 6 · 8 monedas y 10 · 15 · 20 · 25 XP, **según `pay`** | el diario de siempre (1.500 monedas por jugar) |
| Cuenta a la primera | 1 · 1,5 · 2 · 2,5 monedas y 4 · 6 · 8 · 10 XP; se redondea el total de la parada | el mismo |
| Palabra de crucigrama sacada | 2 · 3 · 4 monedas y 14 · 17 · 21 XP | el mismo |
| Parada terminada | 20 XP | |
| **Deberes terminados** | **un cofre de madera**, en su cuenta al momento | **cofre si hoy no se ha dado ninguno de deberes**; si ya se dio, 30 monedas; al cuarto del día, nada. El tope de 3 se comparte con los de antes (`homework:bonus`, que guarda además `chest: true`: así, uno de los de antes hecho hoy no se lleva el cofre) |
| Arreglada al repasar | 5 XP | 3 en 1.º-2.º, 5 desde 3.º |
| Globo de la clase | 40 monedas para cada persona | 2 por semana, contados en los datos de cada alumno: borrar los deberes no los devuelve |
| Repetir | nada | |

- **Preguntas puestas una a una**: pagan por su propia dificultad (la media), no por la que diga la receta, y las escritas por un docente, como Media como mucho.
- **Tope de experiencia de deberes**: 2.000 al día (`xpPerDay`). Pasado, se sigue igual y no se dice nada.
- El cofre del día no se repite si el reloj del servidor vuelve atrás: vale el último día guardado.
- El cofre es **por terminar**: ni aciertos, ni fecha, ni repaso. Igual en hora que tarde.
- El servidor lo guarda en Cofres **al terminar**, antes de la fiesta: si se va la luz, está. «Abrir el cofre» usa `chests.open('wood')`.
- **Sin premiar la prisa. Una sola regla para todo** (cofre, frase, ficha, informe y a medida), en `shared/assignments.js`:
  - *Rápida* (`isFast`): menos de `máx(1500 ms, 12 ms × letras de enunciado y opciones)`; en cuentas, 1000 ms. No entra en `answer_stats`, acertada o fallada.
  - *A ciegas* (`isBlind`): rápida **y fallada**. Las acertadas nunca cuentan en contra.
  - *Parada a ciegas* (`stopBlind`): 4 o más a ciegas y la mitad o más de lo contestado. **Entera fuera** de «le cuesta», de la ficha, del informe y de «a medida».
- **Desde 3.º**, una parada a ciegas en el primer intento deja `chest = 'look'`: el cofre espera a mirar 3 con calma (§10) y se da, acierte o no. Una vez por deberes. **En 1.º y 2.º no espera nunca**: ahí contestar deprisa suele ser no saber leerlo; el cofre se da y Lumi lee en voz alta una de las falladas.
- **El cofre nunca se queda cerrado**: «mirar 3» funciona aunque el docente haya quitado el repaso y aunque los haya cerrado; si quedan menos de 3 que enseñar, se miran las que haya; con ninguna, el cofre se da. Al cerrar unos deberes, los que estaban en espera se entregan.
- El docente lo ve en la lista, en gris, **«muy deprisa»**, con **Otra vez** al lado, y en la ficha: «Contestó 6 de 10 sin tiempo de leerlas».
- Los de antes siguen dando sus 30 monedas.

---

## 10. Repasar los fallos

**Voluntario**, al acabar o desde «Hechos» mientras no los cierren. El docente puede quitarlo (Más opciones). Se ofrece una vez; si dice que no, no se insiste.

**Cuántos**: 3 en 1.º-2.º, 5 desde 3.º, repartidos entre paradas y primero los que tienen otra parecida. **Un intento** por cada uno. Lo que quede sigue en el «Repaso» de siempre.

**Con qué, por este orden:**

| Fallo | Se repasa con | Cómo |
|---|---|---|
| Una cuenta | otra del generador: mismo concepto y peldaño | **primero se mira la suya** (qué puso, cuál es, el truco) y luego «Probar con otra» |
| Una pregunta con parecida | la de `content/parecidas.json`, igual o más fácil | igual: primero se mira y luego la otra |
| Una pregunta sin parecida | **la misma, con las respuestas en otro orden** | al final de todas y **sin enseñarla antes**; se dice que es la misma |
| Palabra de crucigrama | la palabra, para escribir, con **la otra pista** (en 1.º-2.º, la fácil y la primera letra puesta) | sin enseñarla antes |

- **No se promete «otra parecida»**: solo la tiene el 17 % de las preguntas [medido; lo dice `node tools/similar-questions.mjs --check`]. Mates 36 %, Inglés 27 %, Lengua 18 %, Historia 10 %.
- `content/parecidas.json` = `{ v: 1, similar: { 'mates-1-018': ['mates-1-044', …] } }`, hasta 3 por pregunta, unos 215 KB. Lo genera `tools/similar-questions.mjs` con el criterio de `plan/parecidas/buscar.mjs` (solo «mismo tipo» y «misma idea», quitando «Completa: …» y «Adivina…», y solo dificultad igual o menor). Se publica la lista automática limpia; juzgada a mano sobre 50, sirve el 84 %. **Quien la genere lee 100 al azar y quita las malas.** La pizarra usa la misma lista. En paquetes propios se busca al vuelo dentro del paquete.
- Las parecidas de paquetes propios, solo de paquetes de quien los manda.
- Se excluye lo que esté en cualquier parada de estos deberes o de otros pendientes suyos, y lo apagado en el Panel.
- Se guarda en `people.fixes`. **No toca la nota a la primera.** Los fallos arreglados salen del «Repaso» de siempre. En estadísticas cuentan como cualquier respuesta (cuentas, por `noteCalc`).
- El modo «mirar 3» del cofre es el mismo repaso con `lookCount` fallos a ciegas, primero las cuentas y las que tienen parecida.

**El truco de las cuentas** (`calc.stepsOf(op)`, pura, en el servidor): siempre la línea de `trick(op)`. En sumas y restas **llevando de dos cifras**, además, tres pasos y bloques de decenas y unidades (`Steps`, §7.2). Nadie los escribe a mano: salen de las cifras.

---

## 11. El globo de la clase

«Se llena con lo que hace toda la clase.» Cada tanda lleva el suyo por dentro, pero se ve **uno**: el más antiguo que aún no ha volado. Al volar, sale el siguiente. **No es la meta de las Temporadas**: aquella suma aciertos de todo el juego durante semanas y sale en Inicio; este cuenta deberes terminados y sale **solo en la agenda y en «Mis clases», uno por clase**. Ni en el camino, ni en el final, ni en la tarjeta de unos deberes: quien recibe unos solo para algunos vería que ahí falta. Nunca los dos en el mismo recuadro. Su nombre es siempre «El globo de {clase}».

1. **Cuenta terminar**, tarde o a tiempo. Ni aciertos.
2. Solo si la tanda cubre a toda la clase (`class`, o `some` + `rest`; en `some`, `goal` se guarda y se enciende al mandar a los demás) y hay **8 personas o más** activas (entraron al juego en los últimos 21 días, `users.last_seen_at`). Con menos no hay globo: se sabría quién falta.
3. **Hace falta** = 3 de cada 4 de las activas, hacia arriba. Si la clase suele terminar poco, media de las 3 últimas tandas + 10 puntos, entre la mitad y 3 de cada 4. Se fija al mandar (`goal_need`); solo puede bajar si alguien se va.
4. **Se mira una vez al día**, en el primer repaso del reloj pasada la medianoche, con lo terminado hasta esa noche. Si cambiara al momento se vería quién acaba de terminar.
5. **Cinco aspectos, ningún número**: 0 plegado · 1 desde 1 de cada 4 de lo que hace falta y al menos 2 personas · 2 la mitad · 3 tres de cada 4 · 4 vuela. El servidor manda solo 0-4 y **nunca baja**. A quien «no le hace falta» no se le cuenta ni para hacer ni para faltar, y recibe el premio igual.
6. Al volar: **40 monedas para cada persona de la tanda**, los haya hecho o no, con las mismas palabras. Las reparte el servidor esa noche (`people.goal_at`; `0` si ya llevaba 2 esa semana). No cuentan para el tope diario.
7. **No hay fracaso**: a los 14 días de la fecha se deja de mirar y no se dice nada.
8. En «Mis clases», cuántos han volado: «Ya han volado 3 globos».
9. El docente sí ve el número en su lista («14 de 24 han acabado»), nunca junto al globo.

Por qué 3 de cada 4 [calculado]: si cada persona cumple el 90 % de las veces, una clase de 25 lo logra el 99 %; si hicieran falta todos, el 7 %, y se señalaría a alguien.

---

En el clan de la clase (`docs/CLAN.md` §6) el globo será la tercera tarjeta de «Misiones», con estas mismas reglas y sin números. **Aún no está hecho**: hoy sale donde siempre.

### 11.1 Los dos interruptores (`docs/CONTROL.md` §1.2)

Aprobado por el dueño para publicar en dos veces. En el Panel del profe, apartado «Deberes»: **«Deberes que salen solos»** (`plansOn`) y **«El globo de la clase»** (`globeOn`). Los dos nacen **apagados**, también al actualizar.

| | Apagado | Al encender |
|---|---|---|
| Deberes que salen solos | no hay «¿Cuándo salen?», ni «Se mandan solos», ni aviso en Inicio, ni línea en la Ayuda. Programar contesta `403 plans_off`. El reloj no manda ninguno. Los borradores, «Otra vez» y la estrella siguen | aparece todo. Los que ya había siguen donde estaban, con sus días y sus paradas |
| El globo de la clase | no se dibuja en ningún sitio, no viaja en ninguna respuesta, no avisa, no se mira por la noche y no paga | aparece, y los que estaban a medias siguen |

- **Nada atrasado de golpe**: se guarda cuándo se encendió (`plansSince`). Lo que tocaba antes no sale: los de cada semana pasan a su próximo día; los de un solo día quedan parados y lo dicen: «a su hora estaban apagados en el Panel del profe» (`switched_off`) y **Arreglar**. Se mira al encender y en cada repaso del reloj, por si el servidor se cayó justo entonces.
- Lo que un globo ya pagó se queda. Un globo que vence mientras está apagado no se paga después.
- Lo ya mandado por un programado es como cualquier otro deber: se hace y se corrige igual con el interruptor apagado.
- El servidor pone `goal` a falso al mandar con el globo apagado: encenderlo después no lo añade a esos deberes.

---

## 12. Programados, borradores y «Otra vez»

### 12.1 Programados
- En Más opciones → **¿Cuándo salen?** Ahora (puesto) · Otro día (una vez) · Cada semana (uno o varios días, L-V). Hora de 7:00 a 21:00, en punto o y media; **puesta, 14:00**: que no salgan en mitad de clase y estén al llegar a casa. «Son para el viernes» (`weekday`): el primero después de salir.
- **La siguiente tanda está siempre preparada y a la vista**: «Próximos: lunes 11, Mates y Lengua» · **Ver** · **Cambiar** (solo esa) · **Saltar esta** · **Pausar**. A medida se reparte al salir.
- Temas: todos cada vez, o **por turnos** (uno cada semana).
- **Crucigrama con palabra secreta**: cada semana cambian las palabras y las pistas; la secreta es la misma y se dice al programar. Con «Tus palabras» o de un mapa es el mismo, y también se dice.
- Hasta el 20 de junio si no se dice otra cosa.
- **Preguntas nuevas cada vez**: se excluyen las de las 10 últimas veces. Si no quedan, vuelven las más antiguas, nunca antes de 8 semanas, y se dice: «Ya han salido todas las de Banderas de dificultad Media. Vuelven las de octubre.» · **Cambiar de tema**. Un tema solo, a medida, empieza a repetir hacia la semana 15 [medido].
- **Si algo falta, se paran solos** (`stuck`) y se dice en Inicio y en la clase: «Los deberes de los lunes están parados: el paquete «Sierra» ya no está.» · **Arreglar**. Nunca salen a medias ni con otra cosa. Motivos: `pack_gone`, `pack_off`, `not_enough`, `crossword_off`, `calc_unavailable`, `group_gone`, `max_assignments`, `missed`, `nobody`, `error`. Si alguien de la lista ya no está en la clase, se le quita sin decir nada; si no queda nadie, `nobody`.
- Si dos tandas seguidas no las hace nadie: «Hace dos semanas que nadie hace los de los lunes. ¿Los pausamos?» · **Pausar** · **Seguir**.
- Los grupos se resuelven al salir: entra quien esté ese día.

### 12.2 El reloj
`plans.tick()` cada 30 s (`setInterval().unref()`, primer repaso a los 3 s de arrancar, se para en `registry.onClose`). Compara texto `'AAAA-MM-DD HH:MM'` en hora de España con `next_at`. Salir es **una transacción** que coge la base antes de volver a leer el programado: con dos servidores encendidos a la vez (al actualizar), el segundo ve que ya no toca y no lo para. Entre un programado y otro se suelta el proceso para no frenar una partida. Dentro: crear, calcular `next_at`, sumar `runs`, preparar la siguiente. `UNIQUE (plan_id, plan_day, group_id)` hace imposible que salga dos veces: `plan_day` es **el día que le tocaba**, no el de salida. Avisos, después de guardar.
**Reanudar, o cambiar días u hora, recalcula `next_at`** al primer hueco que aún no ha pasado: uno pausado un lunes y reanudado el miércoles sale el lunes siguiente, no en ese momento.
**Un programado que falla no para a los demás**: cada uno va en su `try`; el que da error queda `stuck` con motivo `error` y se sigue con el siguiente.
**Servidor parado**: al arrancar sale, como mucho, la última que tocaba, y solo si su fecha no ha pasado; si ha pasado, `missed` en una vez, y en las semanales se salta sin ruido. [probado: 16 días parado → una, no tres; los dos cambios de hora, bien]

### 12.3 Días sin clase
En Ajustes de la clase, «Vacaciones y fiestas», iguales para todas las clases del docente. **Vienen puestas** y se quitan con un toque: Navidad (22 dic a 7 ene), Semana Santa (se calcula: del viernes anterior al Lunes de Pascua), verano (20 jun a 10 sep), 12 oct, 1 nov, 6 y 8 dic y 1 may. Al programar, una línea: «No salen en Navidad, Semana Santa ni fiestas. **Añade las de tu cole**.» Valen también para la fecha que se propone al mandar. Un programado que caiga en fiesta sale **el siguiente día de clase de esa semana**; si no queda, esa semana no hay. Si ya hay otra tanda ese día o antes, esa se salta: nunca salen dos el mismo día. Una fecha de entrega en fiesta pasa al día de clase anterior **si sigue siendo después del día en que salen**; si no, al siguiente: «El viernes 9 no hay clase. Los hemos puesto para el jueves 8.»
`services/assignments/calendar.js` se copia de `pruebas/cierre/calendario.mjs` (`defaultHolidays`, `isSchool`, `outDay`, `dueOf`, `nextRun`) con sus pruebas. [ejecutado: 2.887 salidas de un curso entero con las 31 combinaciones de días: ninguna repetida, ninguna en fiesta y ninguna para antes de salir]

### 12.4 Borradores, «Otra vez» y la estrella
- **Borradores**: uno automático por clase (§2.5) y los que vuelvan al Retirar. Hasta 20, solo suyos; al llegar, se va el automático más antiguo. Retirar funciona siempre. Si una pregunta ya no vale se cambia y se dice.
- **Otra vez**, en cualquiera ya mandado (también los de antes): abre la pantalla con todo puesto. A la misma clase, preguntas nuevas; a otra, las mismas; se cambia con un toque: «Preguntas: nuevas / las mismas». Las recetas iguales salen una sola vez, con la fecha de la última: «Matemáticas · del 8 de enero».
- **La estrella** guarda una copia de la receta en «Los que guardas». No hay «plantillas»: nada más que aprender.

---

## 13. Seguir y aprovechar

### 13.1 Cuándo se puede decir «le cuesta»
A **una persona**, con lo contestado a la primera, en los últimos 30 días y en deberes de esa clase:
- **de una clase de cuentas**: 5 respuestas o más y acierta **menos de 1 de cada 3**;
- **de un planeta entero**: 12 respuestas o más y acierta **el 40 % o menos**.

De **la clase**: 3 personas o más que además sean el 20 % de quienes tienen datos (con el 15 % de la primera versión, en clases de 16 a 20 la frase salía por azar entre el 5 y el 9,7 % de las veces; con el 20 %, 4,7 % como mucho en cualquier tamaño de clase [calculado exacto]). No cuentan las rápidas ni las paradas a ciegas (§9), los intentos anulados, quien «no hace falta que los haga» ni las preguntas marcadas «No lo hemos dado».

[ejecutado, `pruebas/cierre/umbral.mjs`] Con cuentas: a quien acierta 65 de cada 100 se le señala por azar el 5,6 % de las veces como mucho; la frase de la clase (3 de 24 iguales) sale por azar el 4,2 %, y el 0,6 % si aciertan 70. Encuentra al 74-88 % de quienes de verdad no saben. Con un planeta entero, la frase sale por azar menos del 2 %. La regla anterior (4 respuestas y 40 %) señalaba al 12,6 % y sacaba la frase el 60 % de las veces.

**«Restar llevando» solo se dice con una parada de Cálculo.** Ninguna pregunta lleva etiqueta de contenido [medido]. `calc.conceptOf(op)` → `{ id, label }`: `suma-llevando` «sumar llevando», `resta-llevando` «restar llevando» (en 1.º, «sumar / restar pasando por el 10»), `suma` «sumar», `resta` «restar», `tabla-7` «la tabla del 7», `division-7` «dividir entre 7», `dobles` «dobles y mitades», `retos` «las cuentas de reto». Se deduce de las cifras.

### 13.2 La frase (`services/assignments/insight.js`, pura): la primera que se cumpla

| Cuándo | Texto | Botones |
|---|---|---|
| Han acabado menos de 5 y menos de la mitad | «Aún es pronto: lo han acabado 3 de 24.» | — |
| Un concepto de Cálculo le cuesta a 3 o más | «A 9 les cuesta **restar llevando**.» + ejemplo «42 − 17 · Ponen 35 · Es 25» | **Mandar un refuerzo** · **Repasar en la pizarra** |
| Una pregunta la falla la mitad, con 5 respuestas o más | «14 de 22 han fallado **¿Cuánto es 7 × 8?**» y, si 4 o más y un tercio coinciden, «9 han puesto 54.» | **Repasar en la pizarra** |
| Un planeta entero les cuesta a 3 o más (§13.1) | «A 6 les está costando **Dinero y compras**.» | **Ver qué han fallado** · y detrás, **Mandar un refuerzo** |
| Una palabra que la mitad ha necesitado que se la enseñen | «**Brújula** es la palabra que más se ha resistido.» | **Repasar en la pizarra** |
| 1 o 2 personas | «A 2 les cuesta **restar llevando**.» Sin nombres | **Ver quiénes** · **Mandar un refuerzo** |
| Nada de lo anterior | «Va bien: 19 de 22 han acertado 8 de cada 10 o más.» · a medida: «Va bien: casi todos han hecho lo que se esperaba.» | **Mandar un reto**, si 3 o más aciertan 9 de 10 |

- **Ningún nombre, alias ni cara de entrada**: el ordenador del aula suele estar puesto en la pizarra. Salen al tocar **Ver quiénes**, y no se recuerda para la próxima vez.
- Debajo, pequeño: «Con 5 cuentas o más de cada persona, en los 30 días antes.» (con preguntas, «8 respuestas o más»). Los 30 días se cuentan **hasta la fecha de esos deberes**: el resultado de unos ya acabados no cambia con los meses. Las demás frases, en «También:».
- **El porqué** («Casi siempre se olvidan de la que se llevan.») solo si ese error explica 3 fallos o más y al menos la mitad. `calc.mistakeOf(op, answer)` reconoce: no quitar la decena (resta), no sumar la que se lleva (suma), restar al revés cada cifra, y la tabla de al lado (7 × 8 = 49 o 63).
- A medida no se enseña cuántas acierta la clase de media en ningún sitio.

### 13.3 Refuerzo y reto
Abren un panel al lado con todo puesto: **Mandar** (dos toques en total) o **Cambiar algo antes**, que va a la pantalla de mandar **rellena**. En el refuerzo se elige con un toque, y la primera viene puesta (aprobado por el dueño, §26.1):
- **A toda la clase, a medida.** «A estas 9, más sencillas; al resto, las suyas.» Es una receta `class`, a medida, con `shift: -1` para esas 9. No señala a nadie.
- **Solo a estas 9.** Al lado: «No pone «refuerzo», pero si se preguntan entre ellos verán que no los tienen todos.»

Van esas personas, la parada, la fecha de costumbre y un título neutro: «Restas» o «Más restas» si ya hubo unos «Restas». Nada se manda hasta tocar **Mandar**. Refuerzo: 10 del mismo concepto, `shift: -1`, o 10 del tema, a medida, `shift: -1`. Reto: `shift: +2`. La palabra «refuerzo» no pasa de ese botón. Si ya tienen abiertos unos iguales, se dice.

### 13.4 Resultados
- Arriba la frase. Debajo, una tarjeta por parada: «Matemáticas · Aciertan 4 de 5» (solo sin a medida; con ella, «22 han acabado»), «Crucigrama · Se resiste CANOA», «Cálculo · Se resiste 42 − 17».
- **La lista entra plegada**: «Han acabado 22 de 24» · **Ver la lista**. No se recuerda abierta.
- **La lista va por orden alfabético** y no se ordena por aciertos. Sin medias. Filtro: Todos · Los que faltan. Columnas: a la primera («12 de 15»; a medida, debajo «7 fáciles y 3 medias»), «luego, 10 de 10» si repitió, «arregló 3 de 5», en gris «muy deprisa» si alguna parada fue a ciegas (§9), y un botón: **¡Bien!** o, si no ha acabado, **Más días**. «Fuera de plazo», en gris y sin contar para nada.
- Crucigrama: terminados, estrellas, ayudas y palabras que se resisten. Solo aquí.
- **¡Bien hecho!**: a una persona o a todas las que han acabado, de un toque. Sellos: «¡Bien hecho!» · «¡Cuánto te has esforzado!» · «¡Has mejorado mucho!» · «Repasa esto con calma» · «Ven a verme y lo miramos» · para quien no ha empezado, «¡Ánimo, empieza por una parada!»; o escribir (140, con el filtro de los títulos). A todos solo se ofrecen los dos primeros, y **no pisa** lo que ya se escribió a alguien: «Dicho a 20. Aya y Hugo ya tenían el suyo.» · **Deshacer**, 10 segundos. No va a quien lo hizo a ciegas.
- **Más días**: 2 más · Hasta el lunes · Otro día. En la ficha, **Ha estado fuera**: lo mismo para todos los que tenga abiertos.
- **No hace falta que los haga** (sin ordenador en casa, de viaje…): dejan de salirle y no cuentan en ningún sitio, ni en el globo ni en el informe. Al alumno no se le dice nada. Se quita con otro toque: **Que los haga**. En la ficha, para todos los abiertos.
- **Que los haga otra vez** (contestó su hermano, los hizo a lo loco): pregunta una vez, «Se borra lo que sacó y empieza de cero. Lo que ganó es suyo.» · **Que los haga otra vez** · **Dejarlo**. Lo nuevo pasa a ser «a la primera». En su camino: «Tu profe te los ha vuelto a poner.» Sin segundo cofre.
- **Quién no los hace.** En la pestaña Alumnos, nunca en Deberes, que es la que se proyecta: «Llevan 3 seguidos sin hacer: 2 personas. Puede que no tengan dónde.» · **Ver quiénes**, con «¡Ánimo, empieza por una parada!», Más días y No hace falta que los haga. Por orden alfabético.

### 13.5 La pizarra: «Repasamos juntos»
Pantalla propia, **sin sala y sin alumnos conectados**; no guarda nada. **Se abre desde la clase con un toque**: botón «Repasar en la pizarra» en cada tarjeta de «Ahora» y «Anteriores» que hayan acabado 5 personas (o todas, si son menos), sin pasar por los resultados. **Escape y Salir llevan a la clase**, nunca a los resultados. Hasta 8, de más a menos falladas, solo las que tienen 5 respuestas o más y 3 fallos o más; si se llega desde una frase, las suyas primero. Preguntas, cuentas y palabras (con su pista).
La pregunta en grande (las cuentas con palabras, «La mitad de 62», parten de línea; las de números encogen hasta caber, también con la lupa) → **Ver la respuesta** → la explicación o los pasos con bloques → **Otra parecida** (si no hay, el botón no sale; en cuentas siempre hay) → **La siguiente**. **Sin nombres, sin cuántos la fallaron, sin porcentajes, sin el título de los deberes.** Flechas y Espacio avanzan; Escape sale; botón de lupa para el tamaño. Si no hay ninguna que cumpla: «Todavía no hay preguntas que repasar juntos.»

### 13.6 Evolución e informe para tutoría
- Títulos: «Cómo va cambiando» · «De cada 100 preguntas parecidas, cuántas acierta.» · «¿Va a mejor en cada tema?» (sin datos, una sola línea: «Aún no hay bastantes para comparar.»). La gráfica va **siempre de 0 a 100**. En el informe, «Cómo ha cambiado» sale sin marcar si baja más de 10.
- **La gráfica solo sale con preguntas igual de difíciles**: la dificultad en la que más respuestas tiene, tramos de 2 semanas (se juntan hasta llegar) con 20 respuestas o más y 3 tramos como mínimo. Si no: «Aún no se ve. Hacen falta unas semanas más.» Sin eso, quien pasa de fáciles a medias parecería ir a peor. De una sola persona; nunca con la clase.
- **Por temas, en palabras**: «Va mejor» · «Igual» · «Le cuesta más»: **30 respuestas** en cada mitad del periodo y **20 puntos** de diferencia, en la misma dificultad. Si no, «Aún no se ve». Con 10 y 15 puntos, a quien no ha cambiado nada le salía «Le cuesta más» el 20-25 % de las veces; así, menos del 8 % [ejecutado]. «Le cuesta más» sale **solo en la ficha** y con el dato: «18 de 30, antes 25 de 30». En la hoja impresa, solo «Va mejor» e «Igual».
- **Ahora mismo**: «Le sale: …» (80 % o más con 12 respuestas **de la dificultad de su curso o más**; en cálculo, 5 de su peldaño o más). Si llega al 80 % solo con más fáciles, no va ahí, sino en «Está aprendiendo»: «Matemáticas: le salen las primeras, vamos a por las de su curso». Sin esto, «a medida» haría decir «le sale bien» de casi todo. Arriba, en amarillo y **solo en pantalla**: «Para la tutoría: en Ciencias casi todo han sido preguntas fáciles. La hoja no lo dice; cuéntalo tú si hace falta.» Y «Le cuesta: …» (§13.1). Botón **Mandarle un repaso**.
- **A su medida**: por temas, «Fácil y media», y **Cambiar** (siempre un poco más fácil · como salga · siempre un poco más difícil).

**Informe**, desde la ficha → vista previa de una hoja A4 → Imprimir. Se elige el periodo (este trimestre), se quitan apartados y se escribe el nombre. **Nada de eso se guarda ni se envía**; se monta en el navegador. Título del documento: «Informe de tutoría», sin el nombre (los navegadores lo usan para el archivo).

| Lleva | No lleva |
|---|---|
| Nombre en clase, clase, fechas y «desde que está en la clase»; una línea para el nombre a mano | apellidos ni apodo si no los escribe el docente |
| «Ha hecho 18 de 20 deberes»: se puede quitar, y sale quitada si ha hecho menos de la mitad | cuántos tarde, horas o días de conexión |
| Le sale bien · Está aprendiendo: 3 y 3 como mucho | medias de la clase, puestos, comparaciones |
| Cómo ha cambiado (gráfica solo si cumple lo de arriba) | recetas, «a medida», grupos, «sin tiempo de leerlas» |
| Dos ideas para casa, 2 líneas (de una lista por concepto y tema, `shared/home-ideas.js`) | mensajes, amistades, monedas, compras, partidas en línea |
| Hueco para el comentario a mano o escrito (4 líneas) | *dificultad, retraso, déficit, necesidades* |

Pie: «Sale de un juego de preguntas: es una pista más, no una nota.» · «Hay preguntas más fáciles y más difíciles, y cada cual hace las suyas.» y «Datos de un menor: entregar solo a su familia o al equipo docente.» Con pocos datos: «Aún hay pocos datos para contar mucho.»

### 13.7 Un crucigrama para toda la clase
`#/pizarra/deberes/:aid/crucigrama` (el de unos deberes, sea de un mapa, de palabra secreta o con tus palabras) y `#/pizarra/crucigrama/:cid?clase=4` (uno de «Tus crucigramas»). El tablero de siempre, en grande: se toca una fila y se escribe, con el teclado del ordenador o tocando las letras en la pizarra; las que van bien se quedan. **Otra pista** (si la hay), **Enseñar una letra** y **Ver la palabra**, sin límite. Lupa y Salir; Escape vuelve a la clase. Al acabar sale la palabra secreta, y **Otra vez** lo vacía.
**No guarda nada**: el tablero llega entero, con las soluciones, solo a su docente, y lo corrige la pantalla (`views/pizarra-crucigrama/juntos.js`, puro). Sin nombres, sin sala y sin nadie conectado.
Se llega desde los resultados (⋯ **El crucigrama, en la pizarra**, y **Hacerlo en la pizarra** al abrir la parada) y desde Mis clases, **Un crucigrama en la pizarra** (`#/mis-clases/:id/crucigrama`): se escribe como en §4.4 y **Abrir en la pizarra**. No son deberes: al alumno no le llega nada.

---

## 14. Pantallas y textos del docente

Mirar `capturas/01` a `06` y `11`, y copiar de `maquetas/`. **Lo que diga este documento manda sobre la maqueta**; las diferencias, en §14.9.

| Dirección | Pantalla | Captura |
|---|---|---|
| `#/mis-clases/:id` | la clase: Deberes · Alumnos · Mensajes · Ajustes | 04 |
| `#/mis-clases/:id/deberes/nuevo` (`?borrador=`, `?otra=`, `?clasico=`, `?refuerzo=31&de=…`, `?cambiar=31`) | mandar | 01, 02, 03, 12, 13 |
| `#/mis-clases/:id/deberes/n/:aid` | resultados de unos nuevos | 05 |
| `#/mis-clases/:id/deberes/:hid` | resultados de unos de antes, **como hoy** | |
| `#/mis-clases/:id/alumno/:uid` | ficha e informe | 06 |
| `#/pizarra/deberes/:aid` | «Repasamos juntos», sin menú | 11 |

### 14.1 Inicio
En la tarjeta de su clase, botón amarillo **Mandar deberes**. Con varias clases, en la última usada. Si hay borrador: «Sigue donde lo dejaste: Lengua». Si hay un programado parado, una línea en ámbar con **Arreglar**.

### 14.2 Mandar
Título: «Deberes para 3.º B» con ▾ si tiene más clases (casillas: «Mandar también a…»). Dos columnas en ordenador y tableta apaisada; una en tableta de pie y móvil. **El botón de mandar va pegado abajo y no se pierde nunca de vista.**

| Sitio | Texto |
|---|---|
| Móvil | una columna: qué mandas · para cuándo · para quién · «Así lo verán», al final. Por debajo de 480 px, cada parada en dos filas |
| El planeta | siempre junto a su asignatura, en pequeño: «Matemáticas» Númerix. En la parada, en la cabecera de «Elegir contenido» y en «De qué, en …» de los que se añaden (`planetsOf`, `TaskName`). Con más de dos temas, o elegidas una a una, no sale |
| Vacía | «Toca algo y queda puesto. Puedes poner varias cosas.» |
| Planetas | los 5 que más usa o más le cuestan a la clase · «Todos los temas» · «Y tus paquetes». El que cuesta: «Les está costando» |
| Fichas | **Crucigrama** «Con tus palabras o de un mapa» · **Cálculo** «Lo de 3.º o lo que elijas» · **Sus fallos** «Cada cual, los suyos» · **Una a una** «Busca, mezcla o escribe» |
| Otra vez | «Otra vez» + los 3 últimos y los que guarda |
| Tras poner algo | «Qué mandas» · la parada con − 10 + y × · **«De todo» ▾** (de qué contenido) y **«Media · la de 3.º» ▾**, dos botones · «Poner otra» |
| Preguntas | bajo la parada, **3 de las 10 en pequeño, sin ningún toque**, y el enlace «Ver las 10 o cambiar alguna» |
| Lado derecho | «Así lo verán» (el camino en pequeño; en ordenador, con más de 800 px de alto y sin la oferta de «A medida» delante) · «Para»: Toda la clase · Un grupo · Una persona · «Para cuándo» |
| A medida | «A medida» · «Cada cual, preguntas de su nivel. Solo lo sabes tú.» Encendida: «6 con más fáciles · 13 como su curso · 5 con más difíciles» · **Ver quién lleva qué** |
| La primera vez | «¿Pruebas «A medida»? Cada cual recibe lo que le viene bien. No se nota.» · **Encender** · **Ahora no** (una vez) |
| Más opciones | «Una nota tuya» (la ve toda la clase) · «Título» · «¿Cuándo salen?» · «El globo de la clase: Se llena con lo que hace toda la clase. Premio para cada persona al llenarlo.» · «Repasar los fallos al acabar: Otra pregunta parecida, si la hay. No cambia lo que sacaron a la primera.» · «Se pueden repetir: Cuenta la primera vez; las demás las ves al lado.» |
| Botón | «Mandar a 3.º B» / «Mandar al grupo» / «Mandar a Vega» / «Programar todos los lunes» + **siempre la fecha**: «Para el viernes 15 · 24 personas». Los minutos van arriba: «Qué mandas · unos 6 minutos». Sin paradas, apagado: «Pon algo primero» |
| Portátil con la barra del navegador (hasta 736 px de alto) | todo más junto, para que se vea sin bajar, y sin «Así lo verán»: el botón, en un renglón si cabe. En «Tus palabras», el botón va bajo «Así queda» y las «Pistas», con lo que se elige |
| Sin mandar | «Aún sin mandar. Si sales, te espera aquí.» Sin marca verde (§2.5) |
| Otro día | «Hoy, en clase», lo primero · el calendario, con las fiestas en gris |
| Al programar | «No salen en Navidad, Semana Santa ni fiestas. **Añade las de tu cole**.» · para un grupo: «Esto sale solo para Cometa.» |
| Mandados | «Mandados a 3.º B. Les saldrán al entrar.» · **Deshacer** |
| Deshecho · Retirar | «Hecho. No lo ha visto nadie.» · «¿Retirar estos deberes? Todavía no ha empezado nadie.» · **Retirar** · **Dejarlos** |
| Repetidos | «Ya mandaste esto el 2 de marzo. Las preguntas serán otras.» Solo si fue hace 3 días o menos o es para la misma fecha: mandar lo mismo cada semana es lo normal |
| Sus fallos | «22 tienen fallos que repasar. A 3 les saldrán preguntas nuevas.» Ahí no sale «A medida» |
| Nombre del título | a grupo o persona: «El título lo ve quien los recibe. Mejor «Restas» que «Refuerzo de restas».» |
| Sin alumnos | «En esta clase aún no hay nadie. Dales el código y podrás mandar deberes.» · **Ver el código** |
| Algo apagado en el Panel | en su parada: «Matemáticas está apagado en el Panel.» (o los crucigramas, o «Experto») · **Quitar** · **Ir al Panel** · el botón de mandar, apagado: «Hay algo que ahora no se puede mandar» |
| Un paquete propio corto | con 8 preguntas, se queda en 5 y el «+» no sube; la dificultad que se lee es la que saldrá: «5 fáciles» |
| Error | si el servidor sabe qué pasa, con sus palabras; si no: «No se han podido mandar. Sigue todo aquí.» · **Probar otra vez**. Se quita al cambiar las paradas |

Los avisos (largo, fiesta, repetidos, pocas preguntas) son **una línea en ámbar** encima del botón, uno cada vez. Nunca una ventana.

### 14.3 Ver y elegir preguntas
- **Ver las 10**: lista con la respuesta buena; en cada una **Cambiar**, **Verla como la verán** (el componente de la partida, contestable) y **Quitar** (entra otra) y **No lo hemos dado**: la cambia y deja de salir en esa clase, también en bolsas y programados. «Cambiar todas». Las marcadas se ven y se recuperan en Ajustes: «Lo que no habéis dado: 14» · **Quitar de la lista**. Marcada **después** de mandar, sale de la frase y del informe de esa clase; en la estimación se queda, porque sirve igual para saber qué ponerle.
- **Una a una**: buscador «Escribe una palabra: volcán, adjetivo, 7 × 8…», chapas de tema, dificultad (varias), Con dibujo, Con sonido, De escribir, De unir, De ordenar, Mapa, Reloj, Dinero y **No ha salido en esta clase** (puesta). A la derecha «Tus elegidas», con cuántas de cada dificultad, **Completar hasta 10** («Del mismo tema») y **Escribir una mía**. Botón fijo **Listo**. En tableta de pie las elegidas son una barra de una línea.
- **Escribir una mía**: «Respuestas. Toca la buena.» · «Pista al corregir (si quieres)» · «Se guarda en «Mis preguntas» para otro día.» · **Añadir a los deberes**.
- **Quién lleva qué** (a medida): orden **alfabético**, nunca por nivel. «Nora · Más fáciles · 7 fáciles y 3 medias · Mates: 31 de 52» · − · + · 👁. Tras tocar − o +: «¿Lo dejamos así para Nora a partir de ahora?» · **Sí, siempre un poco más fácil** · **Solo esta vez**. Sin datos: «Sin datos todavía». Clase nueva: «Aún sabemos poco de 21. Irá afinando solo.» Solo se dice «más fáciles», «como su curso», «más difíciles». Arriba: «Si te preguntan: “El juego mezcla las preguntas y a cada cual le tocan las suyas.”»

### 14.4 Crucigrama
Casilla «Palabra secreta» · «De 2 a 24 letras. Sale al terminarlo.» · mapa de las palabras · el tablero montado, con sus pistas · **Cambiar palabras** · «Pistas»: Las de cada cual · Fáciles · De reto · **Listo**. Letra imposible: «Con la W no hay bastantes palabras. Prueba con otra.» Otra pestaña, **De un mapa**: los 12 sellos y los 20 niveles.
Y **Tus palabras** (§4.4): **Pegar una lista** · **Tus crucigramas** · las filas, y siempre una vacía al final (Intro pasa a la siguiente) · «Palabra secreta»: La pone el juego · La mía · Sin ella · «El fondo» · a la derecha, fijo, «Así queda», con el tablero resuelto.

### 14.5 La clase
«Ahora» (título, «Para el miércoles 13», «14 de 24 han acabado», barra, **Repasar en la pizarra**); al lado del título, el globo de la clase, uno: «El globo va por la mitad» · los pasados de fecha hace 14 días o menos: «Eran para el viernes 8. Aún pueden hacerlos» (después van a «Anteriores», aunque se puedan seguir haciendo; primero lo más reciente, y con el mes si no es el actual) · «Se mandan solos» · «Sin terminar» (el borrador de esa clase y los retirados: «Lo dejaste ayer» · **Seguir**) · «Anteriores» con la fecha, **Otra vez**, **Repasar en la pizarra** y ★ · «Ver todos». Vacía: «Todavía no has mandado deberes. Son tres toques.» · **Mandar deberes**.
En Alumnos, «Grupos» con **Nuevo grupo** y la línea de quién lleva 3 sin hacer (§13.4). En Ajustes, «Vacaciones y fiestas» y «Borrar los deberes de este curso» (con su descarga antes; pide escribir el nombre de la clase).

### 14.6 Resultados · 14.7 Ficha e informe · 14.8 Pizarra
Los textos, en §13. Cabecera: «Repaso de enero · Era para el miércoles 13 · han acabado 22 de 24» · **¡Bien hecho! a la clase** · ⋯ (Cambiar, Otra vez, Descargar, Cerrar, Retirar o Borrar). Nadie ha empezado: «Todavía no los ha abierto nadie.»

### 14.9 La maqueta y lo que falta por dibujar
Las capturas ya llevan lo decidido aquí. **Sin dibujar**, y se hacen con las mismas piezas: el calendario de «Otro día» con «Hoy, en clase», «Sus fallos» abierto, «De un mapa», elegir personas sueltas, «Lo que no habéis dado» en Ajustes. Los números y nombres de las capturas son inventados.

---

## 15. Pantallas y textos del alumno

Mirar `capturas/07` a `10` y `11-mensaje`. Direcciones: `#/deberes` (la agenda) y `#/deberes/:id` (el camino, el fin de parada, el repaso y el cofre). `#/mis-clases` sigue valiendo: agenda y, debajo, la clase.

**Palabras.** Se dice: deberes, parada, cofre, tu profe, «Te faltan 4», «¡Aún puedes hacerlos!», «Se te resistieron 2», «A la primera». **Nunca**: misión, tarea, tarde, retraso, mal, nota, porcentaje, nivel, dificultad, a medida, refuerzo, grupo.

### 15.1 El recuadro de deberes
El que ya hay (`HomeworkStrip`), en el portal, el inicio del Trivial, el de **Crucigramas** el de **Clásicos** y el del **ajedrez** (hoy en estos no sale). Sus dos hojas de estilo las pide la vista con `homeworkCss()`. En un móvil bajo (360×640), aunque esté también «¡Tu partida sigue en marcha!», «Jugar» o «Crear partida» asoman al llegar. Por este orden: a medias para hoy o mañana → hoy → mañana → mensaje → el resto.

| Cuándo | Línea 1 · línea 2 | Botón → va a |
|---|---|---|
| Uno por hacer | «Deberes: {título}» · «Para mañana · unos 10 minutos» | **Empezar** → camino |
| A medias | «Nora, sigue con «{título}»» · «Te faltan 4 preguntas» / «Te faltan 2 paradas» | **Seguir** → **directo a donde se quedó**; si hace más de 30 minutos de la última respuesta, al camino |
| 2 o 3 | «Tienes 2 deberes» · «El primero, para mañana» | **Ver** → agenda |
| 4 o más | «Tienes varios deberes» · «Empieza por uno: unos 5 minutos» | **Ver** → agenda |
| Solo de fecha pasada | «¿Te animas con uno?» · «{título} · ¡aún puedes hacerlo!» | **Ver** → agenda |
| Mensaje | «Tu profe te ha escrito» · «Sobre «{título}»» | **Leer** → el mensaje |
| Nada | «Deberes al día» · «No te queda nada por hacer» | agenda |

**El recuadro lleva siempre la cara y el nombre**: en casa la tableta es de varios. Tras 30 minutos, el camino enseña además «¿No eres Nora?» antes de contestar nada (`lastAt`).
Dos abiertos con el mismo título: cada uno con su día, «Matemáticas (del 8 de enero)».
**En 1.º y 2.º, en Inicio, es una tarjeta grande** con la isla y el cofre. Si se ve, no sale además el aviso de deberes nuevos.
Con deberes a medias no sale además «Tienes una partida a medias».

### 15.2 La agenda
Una sola tarjeta grande (la primera), con el camino en pequeño y **Empezar** o **Seguir**; las demás, en una línea. Apartados que tengan algo: Para hoy · Para mañana · Esta semana (de viernes a domingo, Los próximos días) · Más adelante · **Aún puedes hacerlos** (2 y «Ver más»; a los 30 días, «Más antiguos», plegado) · Ya hechos. **Lo pasado va siempre detrás** de hoy y mañana. Sin calendario: un día sin deberes no es un hueco. Los de antes salen aquí con su tarjeta de siempre.

| Dónde | Texto |
|---|---|
| Título · quién es | «Tus deberes» · su cara y nombre · «¿No eres Nora? Cambiar de persona» |
| Lumi | hoy: «Hoy toca «{título}». Aquí no hay reloj: ¡piensa con calma!» · a medias: «¡Ya casi! Te faltan 4 preguntas de «{título}».» · sin prisa: «Vas con tiempo. ¿Hacemos una parada hoy?» · solo pasados: «No pasa nada. Si haces una parada, ya has empezado.» |
| Vacía | «No te queda nada por hacer» · «Cuando haya deberes nuevos, saldrán aquí.» · **¡A jugar!** |
| Fechas | «Para hoy» · «Para mañana» · «Para el viernes» · «Para el lunes 12 de enero» · «¡Aún puedes hacerlos!» |
| Duración | «unos 5 minutos» · 10 · 15 · 20 · «más de 20 minutos: puedes hacerlos en dos ratos» |
| Hechos | «{título} · ¡Hechos!» y, si quedan, **Repasar 2** |
| El globo | «El globo de 3.º B» · 0 «Un globo nuevo espera.» · 1 «¡Empieza a hincharse!» · 2 «Ya va por la mitad.» · 3 «¡Ya casi vuela!» · 4 «¡Ha volado entre todos!» · «El globo cambia cada noche.» |
| Qué ve el profe | «Tu profe ve qué paradas haces, qué día y qué preguntas se te resisten. Nadie más de la clase lo ve.» |
| Error | «No hemos podido cargar tus deberes.» · **Probar otra vez** |

### 15.3 El camino
Islas flotantes con piedras de luz y un cofre arriba (`escenaEl` de `maquetas/arte-mision.js`): en zigzag de pie, en onda apaisado. Caben 5 paradas en 390×844 sin bajar [medido]. Abajo, pegado, **un botón grande** que lleva a la que toca. Tocar otra isla abre esa. Las lucecitas se encienden al **contestar**, no al acertar. De 5.º en adelante, el mismo con menos adorno.

| Dónde | Texto |
|---|---|
| Arriba | título · «Para mañana» · en pequeño, **«Aquí cada cual va a lo suyo.»** |
| Nota | «Tu profe os dice:» + nota + **Escuchar** |
| Bajo la isla | «5 preguntas» · «6 palabras» · «10 cuentas» · «Te toca» · «A medias» · «¡Hecha!» · Repaso: «Preguntas para afianzar» |
| Con poco alto (hasta 704 px) | las paradas en lista, en dos columnas si hay ancho; la nota, plegada en «Tu profe os dice…» |
| Botón | «¡Vamos!» · «Seguir» · «Siguiente parada» · «Abrir el cofre» |
| La primera vez | Lumi, con voz: «Cada isla es una parada. ¡Toca el botón grande!» · debajo: «Hazlas en el orden que quieras. Todo se guarda.» |
| Tras 14 días o más sin deberes | «¡Qué bien verte! Empezamos por una cortita.» Brilla la más corta |
| Se los han vuelto a poner | «Tu profe te los ha vuelto a poner.» |
| Cofre sin abrir | «Tu cofre te espera» · **Abrir el cofre**, también desde otra pantalla |
| Más días | la fecha suya y «Tu profe te ha dado hasta el lunes.» Nada más |
| Cerrados a medias | «Tu profe ya ha cerrado estos deberes. Lo que hiciste está guardado.» |
| Borrados | «Estos deberes ya no están. Lo que has ganado es tuyo.» |
| Para quien acompaña (plegado) | «¿Le ayudas en casa? Puedes leerle las preguntas y animar, pero deja que conteste. Si se equivoca no pasa nada: así su profe sabe qué explicar otra vez. Se puede parar cuando haga falta.» |

### 15.4 Dentro de una parada
Las pantallas de hoy, con «Parada 1 de 3 · Matemáticas» arriba y **sin puntos ni dificultad**. Tras fallar una cuenta, el truco. A mitad de una de 10 o más, una vez: «Vas por la mitad. Puedes parar aquí si quieres: está guardado.»
Pausa: «Deberes en pausa» · «Tus respuestas están guardadas. Sigue cuando quieras, hoy u otro día.» · **Seguir** · **Dejarlo para luego**. Al salir: «¡Guardado! Te esperan en «Deberes».» Al volver: «¡Seguimos! Te faltan 4 preguntas.» En otro sitio: «Has seguido estos deberes en otra pantalla. Aquí ya no hace falta.» · **Ver mis deberes**. Sin conexión: «No hay conexión. Lo que has contestado está guardado; en cuanto vuelva, seguimos.» · **Probar otra vez**.
Crucigrama: «Otra pista» · «Enséñame una letra» · «¿Vemos esta palabra? Luego la repasamos.» · al acabar con palabra secreta: «¡Has descubierto la palabra secreta: **INVIERNO**!»

**Sin cuenta atrás** («3, 2, 1») y sin etiqueta de planeta: arriba ya pone la asignatura. La palabra de ánimo sale **encima** de la tarjeta, nunca sobre el texto (como aquí no hay fila de etiquetas, el globo del guía sube más que en una partida), y al fallar varía («¡Casi!», «Mira cómo es»…). Con pasos, no sale además «La respuesta es». En las sumas, el teclado no lleva «−» ni «,».

### 15.5 Fin de parada
«8 de 10 a la primera», en luces con forma además de color. **Nunca porcentajes.** Botones: **Siguiente parada** (grande) · Ver las que se me resistieron · Seguir otro día.

| Aciertos | Título | Lumi |
|---|---|---|
| todos | «¡Parada perfecta!» | «¡Todas! Da gusto verte.» |
| 70 % o más | «¡Parada hecha!» | «¡Muy bien!» |
| 40-69 % | «¡Parada hecha!» | «¡Bien hecho! Las que se te resistieron están explicadas.» |
| menos | «¡Parada hecha!» | «Has llegado hasta el final. Eso cuenta.» Y en grande «Has hecho las 10», no «1 de 10» |
| Crucigrama | «¡Crucigrama completo!» | «{Palabra} se te resistió. ¡Ya la sabes!» · con fallos y sin palabras enseñadas: «¡Al final las has sacado todas tú!» |

Y después: «Queda una parada.» · «Quedan 2 paradas.» · «¡Solo falta el cofre!»

### 15.6 El cofre y el final
«¡Deberes terminados!» (todo a la primera: «¡Deberes perfectos!») · **Abrir el cofre** y **Repasar 3 que se me resistieron**, igual de grandes. Con la fecha pasada, el mismo título y el mismo cofre; Lumi: «¡Los has hecho! Eso es lo que cuenta.» · «Guardarlo para luego» · segundos del día: «¡Otra vez! Hoy ya abriste tu cofre: aquí van 30 monedas.» · desde el cuarto: «¡Otra vez! Hoy ya tienes todos los premios de deberes.» · «A la primera: 19 de 25» y «Arregladas: 3» · **Volver a mis deberes** · **¡A jugar!** · «Dejar la tableta a otra persona» · repetir: «Practicar otra vez» · «Practicar no da premios, pero cada vez te sale mejor.»
Espera de los clics al azar (desde 3.º; en 1.º y 2.º no hay, §9): «¡Uy, qué deprisa! Mira estas tres con calma y el cofre es tuyo.» · **Vale, a mirarlas** · al acabar: «¡Ahora sí! Aquí está tu cofre.»

**Celebraciones, una sola vez.** Subir en el Camino, logros, marcos, títulos y misiones conseguidos dentro de unos deberes no saltan entre paradas: se juntan (`views/deberes/premios.js`) y salen en una ventana, **«¡Y además!»**, después del cofre o al irse, con un solo botón. En 1.º y 2.º se lee en voz alta.

### 15.7 Repasar
Entrada: «Vamos a por las que se te resistieron. Son 3.» · mirar la suya: «Pusiste 35 · Es 25», el truco o la explicación, **Probar con otra** · parecida: «Una parecida. ¡Sin prisa!» · la misma: «¡Esta otra vez! Ahora ya sabes el truco.» · palabra: «Esta palabra se te resistió. Te doy otra pista.» · bien: «¡Arreglada!» · mal: «Todavía se resiste. Mira por qué:» · final: «¡3 de 3 arregladas!» / «¡1 arreglada! Las otras te esperan en Repaso, sin prisa.» (sin Repaso: «…Pídele a tu profe que te las explique.») / «Son difíciles de verdad. Pregúntaselas a tu profe: seguro que le gusta.»

### 15.8 El mensaje
«Tu profe te dice:» + texto · **Escuchar** (56 px, siempre, `tts.speak(texto, { force: true })`; si no hay voz, no sale) · **Vale**. Con la voz encendida, o en clases de 1.º y 2.º, se lee solo, una vez. No caduca. En Ya hechos, un sobre: «Mensaje de tu profe».

---

## 16. Avisos

Todos dentro del juego. **Uno por visita, dos al día**, de 8:00 a 21:00 y nunca en mitad de una partida, una sala, unos deberes o una lección o un reto de ajedrez (`busyPlaying`): el que ya estuviera puesto se quita (`onBusy`). Los premios del profe y los guías nuevos esperan igual. Los decide el servidor (`notice`), en este orden:

| Aviso | Cuándo | Texto |
|---|---|---|
| Globo | al entrar | «¡El globo de 3.º B ha volado! 40 monedas para cada persona de la clase.» · sin monedas: «¡El globo de 3.º B ha volado otra vez!» |
| Nuevos | al entrar o al salir de la partida | «Tienes deberes nuevos: «{título}». Para el viernes.» · **Verlos** · varios: «Tienes 3 deberes nuevos.» |
| Mañana | la tarde anterior, una vez, si no ha empezado | «Mañana es el día de «{título}». Son unos 10 minutos.» · **Empezar** · **Luego** |

El mensaje del profe no salta: espera en el recuadro. **Pasada la fecha no hay ningún aviso.** Nada de cuentas atrás, «última oportunidad» ni «todos menos tú». Con una partida de Clásicos o un torneo a medias, el camino, el final, el repaso, el mensaje y los pies de «Mandar» acaban encima de la banda «¡Tu partida sigue en marcha!» (`--sobre-vuelta`): no tapa ningún botón. En un móvil bajo la banda va en una sola línea y la agenda encoge su dibujo, para que «Seguir» se vea al llegar.

El globo rojo del menú: los de antes como hoy, más los nuevos en fecha o pasados de 7 días como mucho; más de 9, «9+».

---

## 17. Privacidad

| Dato | Su docente | Esa persona | El resto de la clase | Pizarra | Informe impreso | Exportación de su cuenta |
|---|---|---|---|---|---|---|
| Que van a medida; más fáciles o más difíciles | sí | no | no | no | no | **no** (oculto) |
| Grupos y en cuál está | sí | no | no | no | no | **no** |
| Que solo los tienen algunos | sí | no se le dice | no se dice | no | no | no |
| Aciertos a la primera, repetidos y arreglados | sí | sí | no | no | resumen | sí |
| Más días | sí | solo su fecha | no | no | no | sí (su fecha) |
| Mensaje | sí | sí | no | no | no | sí |
| Que no hace falta que los haga · que se anuló un intento | sí | lo primero no; lo segundo, «te los ha vuelto a poner» | no | no | no | **no** (oculto) |
| Quién ha terminado y quién no | sí | lo suyo | **no** | no | «18 de 20» | lo suyo |
| Cuántos faltan para el globo | sí | no | no | no | no | no |
| «Sin tiempo de leerlas» | sí, en la ficha | no | no | no | no | sí (`blind`) |
| Palabra secreta antes de acabar | sí | no | no | no | — | no |

- `accountData.js`: `HIDDEN_COLUMNS.assignment_people = ['picks', 'excused_at']`; `class_subgroup_members`, `class_member_prefs`, `assignment_levels` y `assignment_answered` **no se exportan** al alumno (lista nueva `NOT_EXPORTED`). Sin eso salen [probado: hoy se exporta sola cualquier tabla con `user_id`]. Al docente sí le salen sus grupos, planes y deberes.
- `answer_stats` y `wrong_answers`, que ya se exportan hoy, llevan la dificultad de verdad: quien descargue los datos de su cuenta y sepa leerlos puede verla. Se acepta: son sus datos y es una descarga que piden las familias, no una pantalla. En el juego no sale en ninguna (§3.3).
- El id de la pregunta (`mates-1-018`) deja adivinar la dificultad a quien abra las herramientas de programar: se acepta. **No se enseña en ninguna pantalla.**
- **La solución no viaja antes de contestar**: ni `a`, `ok`, `op`, `real`, `keys`, `secret`, `boards`, ni el nombre de la palabra secreta (solo cuántas letras tiene).
- Nada nuevo se recoge de nadie: todo sale de lo que ya se guarda, salvo grupos, ajuste, mensajes y repaso, que escribe el docente o sale de los propios deberes. Sin correos ni nada fuera del juego.
- `privacidad.js`, para las familias: «El profe puede preparar preguntas distintas para cada alumno, dar más días y escribirle un mensaje. Solo lo ven el profe y ese alumno.»
- Borrar la cuenta del alumno borra sus filas y quita su número y su ajuste de las recetas mandadas, guardadas y programadas; la del docente, todo lo suyo y sus textos.

---

## 18. Accesibilidad

- **La voz, en clases de 1.º y 2.º, viene puesta dentro de los deberes** (`aloud: true`): lee la nota, el enunciado, las respuestas y a Lumi. Hoy la voz del juego viene apagada para todos [visto en el código]. El botón grande **repite**; al lado, uno más pequeño con el altavoz tachado la calla; si se quita, se recuerda. Las respuestas se leen con la forma de su botón («Triángulo: 306»), no con un número. **No cambia** el ajuste general de su cuenta. Desde 3.º, manda el ajuste general. Si el aparato no tiene voz, el botón no sale.
- **Tamaños**: botón principal, islas y Escuchar, 56 px; lo demás, 44 (en px, no en rem: la raíz del móvil es 15 px). Entre dianas, 8 px. Se comprueba en 360×640, 390×844, 820×1180, 1024×768, 1366×768 y, con la barra del navegador puesta, 1366×657, 1366×600 y 1280×585, sin desbordes a lo ancho.
- **Letra grande**: el camino pasa a lista vertical si no cabe; los botones pierden el icono, nunca la palabra, y parten en dos líneas.
- **Los nombres de las islas son botones de verdad encima del dibujo**, no texto dentro del SVG.
- **Teclado**: el foco cae en el botón grande; flechas entre paradas, Intro abre, Escape vuelve; al cerrar una parada, a «Siguiente parada». 1-4 siguen siendo respuestas. Ordenar paradas del docente: además de arrastrar, botones Subir y Bajar.
- **Lector**: el camino es una lista ordenada: «Parada 2 de 3, Crucigrama, 6 palabras, a medias». «Cofre. Se abre al terminar las paradas». Un solo anuncio al acabar. Los dibujos, ocultos. «Deshacer» recibe el foco, se anuncia y se queda 30 segundos en pantalla, aunque a los alumnos les sale a los 10. Vale mientras nadie haya empezado, igual que Retirar (es la misma ruta). Pasados los 10 dice «Hecho. No había empezado nadie.»
- **Color**: hecho = lleno con marca; te toca = anillo grueso y palabra; pendiente = anillo fino. Se entiende en gris. Contraste 4,5:1 también en ámbar y verde.
- **Menos movimiento**: sin paseo ni confeti; el cofre, con fundido; el globo, quieto.
- **Pizarra**: todo en `--p: min(100vh/54, 100vw/96)`; se lee a 8 metros en 1920×1080.

---

## 19. Panel del profe, pestañas antiguas, vuelta atrás y los ya mandados

### 19.1 Panel del profe
Dos interruptores, los de §11.1; mandar deberes no se apaga. Lo **ya mandado se termina entero** aunque se apague algo después (misma regla de hoy): planetas, dificultades, Crucigramas o Clásicos. En unos deberes, `h-…` no pasa por `assertOn()`, y no se ve nada más del juego apagado. Sonidos apagados: la regla de hoy (esa pregunta ni sale ni cuenta). **Lo que no ha salido** (borrador, programado, «Otra vez») sí se comprueba y, si falta algo, se para y lo dice: al abrirlo, en la parada que sea (`troubleOf`, con `others` y `can` de `Start`); si se apaga con la pantalla abierta, al mandar (`403 locked`, `details.reason` `pack_off`, `mode_off` o `difficulty_off`). Un planeta de otro docente que deja la tienda queda apagado, y quien lo use puede encenderlo en su Panel. Con Crucigramas apagado, la ficha no se dibuja.

### 19.2 Pestañas antiguas
- `VIEWS_VERSION` salió con `'14'` (12: torneo, Clásicos y editor; 13: ajedrez) y `MODE_RULES.assignment.views` lleva ese número. `FORMATS_VERSION` no cambia.
- Una pestaña vieja ve los de antes, puede seguir mandando de los de antes y, al abrir otra pantalla, le sale «Hay una versión nueva del juego». Con una partida nueva a medias, `client_outdated`. El aviso de versión nueva sale al volver al camino, nunca a mitad de una parada.

### 19.3 Vuelta atrás a la versión anterior
Los deberes nuevos **no se ven** y al volver a actualizar están donde estaban. No se pierde nada: las fotos y audios los guarda un disparador de la base [probado]. Los programados no salen mientras tanto. Una partida a medias espera apartada y no estorba [probado]. **Límite**: si el servidor se cae sin apagarse *y además* se pone la versión anterior, quien tuviera una parada a medias no puede empezar otra partida suelta durante un cuarto de hora, ni dejar esa. Después se arregla solo y no pierde nada [probado]. Volver atrás, siempre con un apagado ordenado.

**Pasos para volver atrás**: 1) parar la versión nueva con normalidad y esperar a que acabe. 2) Si se cayó de golpe, **arrancarla otra vez y volver a pararla bien** antes de nada: eso aparta las partidas a medias. 3) Poner la versión anterior. 4) Al volver a la nueva, todo sigue donde estaba. La copia de seguridad de antes de publicar, siempre.

### 19.4 Los deberes ya mandados
Se hacen, puntúan, pagan y se corrigen **igual que hoy**: mismas preguntas, dificultad a la vista, la mejor nota, 30 monedas, su pantalla de resultados y su «Nota más baja». Cambia solo que salen en la agenda nueva y que tienen **Otra vez**. No se convierten: no hay ninguna migración de datos. Desde esta versión la pantalla solo manda de los nuevos.

---

## 20. Casos raros

| Caso | Qué pasa |
|---|---|
| Entra en la clase con los deberes vencidos | no le salen |
| Sale de la clase a mitad | acaba la parada que tiene abierta; al volver, recupera todo |
| Está en dos clases | una agenda con el nombre de la clase; un globo por clase |
| Medianoche a mitad | manda el momento de terminar, para la fecha y para el tope del cofre |
| Dos pestañas contestan lo mismo | vale la primera; la otra se pone al día |
| El docente cierra a mitad de una parada | esa parada se acaba y se guarda; no se empiezan más; no hay cofre |
| Cierra con el repaso a medias | se acaba el repaso |
| Cierra con el cofre en espera (§9) | el cofre se entrega |
| Le ponen «No hace falta» a mitad de una parada | como si se hubieran borrado: «Lo que has ganado es tuyo» |
| Le ponen «Que los haga otra vez» con una parada abierta | esa partida se cierra sin contar; al entrar, empieza de cero |
| Paquete propio cambiado o borrado | lo mandado lleva su copia |
| Deja de ser docente | sus deberes no se ven y sus programados se paran |
| Clase llena de 60 y a medida | elegir cuesta milisegundos [medido] y se hace una vez |
| Reloj del aparato mal puesto | «hoy» lo dice el servidor (`today`) |
| Un hermano contesta sus deberes | «Que los haga otra vez»; en la estimación, lo reciente pesa más y se corrige |
| Alguien se une a la clase entre Mandar y los 10 segundos | le toca, como a todos |

---

## 21. Pruebas exigidas

**Unitarias** (`tests/unit/deberes-*.test.js`)
1. `tailor`: con 5, 10, 15 y 20, todos los cursos y bolsas justas: siempre N distintas, nunca una dificultad apagada, comunes y propias dentro de su tope, misma semilla = mismo reparto; con menos de 8 respuestas, la receta del curso.
2. Nombres que asustan, `titleOf`, `minutesOf`, `whenOf`, `goalOf`, `stageOf`, `isFast`, `isBlind`, `stopBlind`.
3. `calendar`: `pruebas/cierre/calendario.test.mjs`, más los dos cambios de hora, 16 días parado y por turnos. Uno por caso: lunes fiesta con lunes y martes; entrega que cae en la fiesta del día siguiente; reanudar en miércoles; alguien que ya no está; un plan que da error y otro detrás que sale igual.
4. `conceptOf`, `carries`, `mistakeOf`, `stepsOf`: **todas** las sumas y restas de dos cifras, comprobadas contra la cuenta hecha, y las de tres cifras de `carries` (430 − 170 lleva). `pick`: `pruebas/cierre/calc-pick.test.mjs`.
5. `insight`: una por fila de §13.2 y sus bordes (4 respuestas no bastan; 2 personas no son «la clase»). Con alumnos iguales simulados: la frase sale por azar menos del 5 % al 65 % de aciertos, y «Le cuesta más», menos del 8 %.
6. `parecidas.json`: ids que existen, distinta de sí misma, misma dificultad o menor.
7. Migración: dos veces; sobre base con datos.

**De integración** (`tests/integration/deberes-*.test.js`)
1. **No se nota**: dos personas de la misma tanda, una con receta 0 y otra con la 6. **Todas** sus respuestas del servidor (lista, camino, partida, corrección, final, reanudar, `409 game_in_progress`, crucigrama, exportación) son iguales campo a campo salvo las preguntas y sus textos; con los mismos aciertos, mismas monedas, XP y puntos. Y a medida frente a sin medida, y de grupo frente a de toda la clase: mismos nombres de campo y los mismos con `null`. **Entran también `/api/stats`, los logros y las misiones.** De la exportación de la cuenta se comparan todas las tablas menos `answer_stats` y `wrong_answers`, que sí llevan la dificultad de verdad (§17).
2. La tercera, sin fila: `404` en todo, igual que un número inventado; sin aviso ni globo rojo.
3. Ninguna solución en ninguna respuesta de alumno antes de contestar (recorrido en profundidad).
4. Los 10 segundos: no sale en `/mine` ni en `/me`; Deshacer no deja nada; el mismo `requestId` no manda dos.
5. Un cofre con dos toques, con dos pestañas y con el servidor reiniciado a mitad; el tope de 3, compartido con los de antes.
6. La nota a la primera, idéntica tras repasar y tras repetir. «Que los haga otra vez»: la nueva es la primera y no hay segundo cofre. «No hace falta»: fuera de la lista, el número rojo, las cuentas, el globo y el informe, y vuelve entera al quitarlo.
7. Clic al azar en 10: espera; tras 3, cofre. Alguien rápido que acierta: nunca. En 2.º: nunca. Con el repaso quitado, con los deberes cerrados y sin nada que enseñar: siempre acaba en cofre.
8. Globo: clase de 12 con 9, 10, 11 y 12 terminados → misma respuesta; no cambia hasta el día siguiente; con 7 personas, no hay; se paga una vez; borrar una cuenta no lo rompe.
9. Fechas: la de uno recalcula solo lo suyo.
10. Programado: sale una vez aunque `tick()` se llame dos; planeta apagado → parado y dicho.
11. Crucigrama `h-…`: se acaba sin ayudas de la cuenta y su bolsa no cambia; el mapa, tampoco; con Crucigramas apagado, se termina.
12. **Ida y vuelta** (`pruebas/cierre/ida.mjs`, tal cual, como prueba).
13. Docente ajeno: `404` en todas las rutas de docente. `userIds` de otra clase: `400`. **«Sus fallos», el repaso y las parecidas no enseñan ni copian nada de los paquetes de otro docente.**
15. **En la primera pintura de resultados no hay ningún alias, avatar ni `userId`**, ni en la pantalla ni en la respuesta de `GET /assignments/:id`.
16. Cálculo: tabla del 7 con 20, dejarla a la mitad, reiniciar y acabar: 20 respuestas guardadas y ninguna perdida.
17. `publicAssignment`: recorre todas las respuestas de alumno y falla si aparece un campo que no está en su lista.
18. Los contadores de la clase (`assignmentsOpen`, `assignments`) cuadran con lo que hay en las tablas.
19. **Con tus palabras** (`deberes-palabras.test.js`): se manda, se hace sin tocar la bolsa, los resultados dicen qué palabra se resiste, la pizarra no escribe ni una fila y el crucigrama de otra persona es `404`. Con navegador, `deberes-palabras-navegador.test.js`.
14. **Los de antes**: `clases-*.test.js` pasan **sin tocar ni una línea**.
20. **Interruptores** (`deberes-interruptores.test.js`): apagados de salida, nada se ve ni corre; apagar no pierde nada, encender no manda lo atrasado; el globo cobrado se queda.
21. **El cierre** (`deberes-cierre.test.js` y, con navegador, `deberes-cierre-navegador.test.js`): una por fallo de §22.7.
22. **Lo que salió al usarlo con todo lo demás** (`deberes-arreglos.test.js` y, con navegador, `deberes-arreglos-navegador.test.js`).

**Con navegador** (una vez, al final de cada parte de pantalla): los 3 toques contados; capturas de las cinco medidas; teclado de principio a fin; dos cuentas comparadas (solo cambia el texto de las preguntas); informe en una hoja; 0 errores de consola.

---

## 22. Reparto

Los encargos, listos para copiar, en `plan/PARTES.md`.

### 22.1 Paso 0 (una persona, antes que nadie)
**Se empieza desde la rama que ya tenga unidos el torneo y Clásicos.** Si Clásicos se retrasa, desde el torneo, y Cálculo se queda en `available() = false` hasta que llegue. No desde la publicada: los tres tocan los mismos archivos (§22.4).
`server/db/migrations/580_assignments.js` · `shared/assignments.js` (constantes y puras, con sus pruebas) · `public/js/art/deberes.js` (de `maquetas/arte-mision.js`: `escenaEl`, `paradaEl`, `globoEl`, y `bloquesEl(steps)`) · `public/js/ui/nota.js` (`Nota`, `Escuchar`) · `tests/deberes-kit.js` (mete deberes nuevos **directamente en las tablas**: clase, tanda, paradas de cada tipo, personas, trabajos) · `tests/fixtures/deberes-api.json` (**una respuesta de ejemplo por ruta**, con las formas de §7) · `server/services/assignments.js` (junta las piezas de `services/assignments/` y las expone en `ctx.services.assignments`) y los tres archivos de rutas, que contestan `501` · **todos** los archivos de `services/assignments/`, creados ya con sus funciones y la firma de abajo, lanzando `501` (si `assignments.js` importa uno que falta, el cargador se salta el servicio entero) · la línea `assignment` de `SOLO_MODES` en `shared/constants.js` · la prueba «no se nota» (§21, 1) y la de la lista cerrada (17) escritas contra el ejemplo de la API, para que las partes 2, 3 y 5 las tengan desde el primer día · `tools/comprobar-deberes.mjs`, que lee una base y dice si algo no cuadra (todo hecho y sin cofre, programados con la hora pasada, trabajos abiertos de deberes cerrados).
**Listo cuando** la migración pasa la ida y vuelta y las pantallas pueden arrancar con el ejemplo.

### 22.2 Cinco partes a la vez

En la tabla, `services/`, `routes/` y `lib/` están en `server/`; `views/`, `core/` y `online/`, en `public/js/`; `css/`, en `public/`.

| Parte | Archivos suyos (nuevos) | Compartidos que **solo** toca ella |
|---|---|---|
| **1 · Mandar (servidor)** | `services/assignments/{recipe,build,tailor,texts,manage,plans,calendar,search,start,subgroups}.js`, `routes/assignments-teacher.js` | `services/homework.js` (exponer `tools`; sumar al globo rojo), `services/groups.js` (entrar y salir; `assignmentsOpen`), `services/customPacks.js` («Mis preguntas»), `services/{images,sounds,accountData}.js` |
| **2 · Hacer (servidor)** | `services/assignments/{play,finish,student,review,goal,notices,calc}.js`, `routes/assignments-student.js`, `tools/similar-questions.mjs`, `content/parecidas.json` | `services/groups/attempts.js`, `services/games.js`, `services/solo/{rules,views}.js`, `services/soloEngine.js`, `services/{activity,stats,achievements,adults,powerups}.js`, `services/crosswords.js`, `shared/crosswords.js`, `lib/crosswordBoard.js`, `routes/{games,crosswords}.js` |
| **3 · Seguir y pizarra (los dos lados)** | `services/assignments/{report,insight,people,board,csv}.js`, `routes/assignments-report.js`; `views/mis-clases/nuevos-{resultados,ficha,informe}.js`, `views/pizarra-deberes.js`, `shared/home-ideas.js`; `css/views/{deberes-profe,pizarra-deberes}.css` | `services/{groupProgress,classReports}.js`, `views/mis-clases/profe-ficha.js` |
| **4 · Pantallas de mandar** | `views/mis-clases/mandar.js`, `views/mis-clases/mandar/{estado,paradas,quien,cuando,opciones,ver,elegir,propia,crucigrama,cuentas,medida}.js`, `views/mis-clases/{nuevos-lista,grupos,vacaciones}.js`; `css/views/mandar.css` | `views/mis-clases.js`, `views/mis-clases/{profe-clase,profe-lista,profe-alumnos,profe-ajustes,profe-deberes}.js`, `views/inicio/clases-profe.js` |
| **5 · Pantallas del alumno** | `views/deberes.js`, `views/deberes/{agenda,camino,fin,cofre,repaso,mensaje,globo,textos}.js`; `css/views/deberes.css` | `views/mis-clases/{alumno,alumno-comun,avisos}.js`, `views/inicio/{deberes,comun}.js`, `views/{inicio,modos,juegos,cruci-inicio}.js`, `views/juegos/pendiente.js`, `online/global.js`, `core/{launch,routes}.js`, `views/partida.js` y `partida/`, `views/resultados.js` y `resultados/`, `views/cruci-partida.js` y `cruci-partida/` |

- **Una mano por archivo compartido.** Quien necesite un cambio en uno que no es suyo lo pide a su dueño. Las rutas de todas las partes (también `#/pizarra/…`) las da de alta la 5 en `core/routes.js`, en su primer rato.
- `games.js`, `crosswords.js` y `solo/views.js` son los delicados: cambios pequeños y las pruebas de hoy sin tocar.
- La 3, 4 y 5 trabajan con `deberes-api.json` servido por Playwright (`page.route`); no esperan a la 1 ni a la 2. La 2 y la 3 trabajan con el kit; no esperan a la 1.
- Quien descubra que una forma de §7 no le sirve **avisa a quien coordina y se cambia aquí y en el ejemplo**, no en su código.

**Interfaces entre partes** (fijas desde el paso 0):
```js
assignments.recipe.check(user, recipe, { draft }) → recipe            // 1
assignments.build(user, recipe, { groupId, rnd }) → { tasks, people, minutes, warnings }                 // 1: función única para mandar, programar y vista previa
assignments.enroll(groupId, userId) · assignments.leave(groupId, userId)                                  // 1
assignments.pendingCount(userId) · assignments.forStudent(userId)                                         // 2
assignments.play.gameSetup(userId, taskId) · play.reviewSetup(userId, assignmentId) · play.crosswordOf(userId, taskId) · finishTask(userId, taskId, result)   // 2
assignments.goal.tick(day)                                                                                 // 2; la llama plans.tick() (1)
assignments.similar(id, { exclude }) → id | null                                                           // 2; la usa la 3
assignments.calc = { available(), pick({ ops, tables, carry, grade, step, count, avoid, seed }), again(op, avoid), stepsOf(op), trackOf(userId, grade), conceptOf(op), carries(op), mistakeOf(op, answer), note(userId, op, entry), levelOf(userId) }   // pieza de cálculo
```

### 22.3 La pieza de cálculo
`services/assignments/calc.js` (parte 2). `conceptOf`, `carries`, `mistakeOf` y `stepsOf` no dependen de nadie y se hacen ya. `pick`, `again`, `note` y `levelOf` esperan a que Clásicos esté en la rama: su copia ya tiene la migración 565, `shared/clasicos/calculo.js` y `services/classics.js` con `noteCalc(userId, …)` y `trackOf(userId, grade)` [visto]; le falta `quiet`. Mientras, `available()` es `false`. **Todo lo demás se puede publicar sin ella**, pero la frase de «restar llevando» y su refuerzo salen con ella: conviene esperarla.

### 22.4 Lo que se pide a otros equipos
- **Clásicos** (hecho al juntar): `noteCalc(…, { quiet: true })` guarda las cuentas pero no sube sus contadores ni sus logros (§4.3); el recuadro de deberes sale en su Inicio y cuenta en su globo rojo.
- **Temporadas**: su meta se llama «Meta de la temporada» y no se pinta en el mismo recuadro que el globo. Los aciertos de preguntas y de Cálculo les llegan por el evento de siempre; los del crucigrama no, como hoy.
- **Torneo**: no se le pide nada, pero toca los mismos archivos. Por eso el orden es torneo, Clásicos y después esto. [comparado con los cambios de las dos copias]
  - Torneo ya cambia: `services/{images,sounds,accountData,stats,classReports,profile,achievements}`, `shared/{constants,catalog,version}.js`, `core/{routes,ws}.js`, `online/global.js`, `views/{ayuda,estadisticas,perfil,unirse,panel-profe}.js`, `views/partida/textos.js`, `tests/fixtures/vistas-version.json`.
  - Clásicos ya cambia: `services/{accountData,achievements,events,stats,users,guides,profile}.js`, `routes/groups.js`, `shared/{constants,catalog}.js`, `core/{games,routes,ws}.js`, `online/global.js`, `views/{juegos,ayuda,privacidad,panel-profe,unirse}.js`, `views/juegos/pendiente.js`, `views/inicio/comun.js`, `views/mis-clases/{profe-ficha,profe-seguimiento}.js`.

### 22.5 Orden al juntar
0 → 1 → 2 → 3 → 4 → 5 → cálculo. **Quien junta** toca `shared/version.js`, `tests/fixtures/vistas-version.json`, `views/ayuda.js` (cómo se manda, a medida, hasta dónde llega que no se note), `views/privacidad.js`, `docs/{CLASES,API,CLIENT,CONTROL}.md` (un enlace a este) y pasa la revisión de textos: *a medida, refuerzo, nivel, tarde, dificultad* no salen en ningún archivo de la parte 5. Antes de publicar: el dueño ve las pantallas y da permiso. **Consejo**: publicar en dos veces. Primero mandar, hacer, resultados y cofre; una semana después, los programados y el globo, que son lo que corre solo de noche.

### 22.6 Lo que cambió al juntar
- **El «Repaso» de siempre** enseñaba la etiqueta de dificultad de verdad de lo fallado en unos deberes: quien iba a medida la veía. Ahora esas preguntas (las contestadas en deberes de §5 o arregladas en su repaso) salen **sin etiqueta** y pagan y puntúan como las de su curso (`play.hushed`); por dentro se apunta la de verdad. Lo fallado jugando sigue igual. Lo prueba `tests/integration/deberes-peticiones.test.js`.
- **La frase**: hacen falta 3 personas y el **20 %** (era el 15 %) (§13.1). Los contenidos de Mates y Lengua piden **8 respuestas** por persona, no 5: con 5 salía por azar hasta el 11,5 % de las veces [simulado].
- **El error de «ya tienes una partida»** es `game_in_progress`, el de hoy, no `active_game`.
- **Palabra secreta de varias palabras**: `sheets` va en la lista cerrada (solo longitudes), para saber por dónde se parte.
- **Inicio de quien da clase**: la ventana del día nuevo no sale sola (sumaba un toque a los 3 de §1). Los premios por los días que ha venido y el del día siguen donde estaban.
- **Archivos que no estaban en §22.2**: `services/assignments/facts.js`; `views/deberes/{datos,comun,avisos,premios}.js`, `views/mis-clases/de-antes.js`, `views/cruci-partida/deberes.js`; `views/mis-clases/mandar/{comun,curso}.js`, `views/mis-clases/nuevos-piezas.js`; `css/nota.css`; en `tests/`, `deberes-jugar.js`, `integration/deberes-resultados-kit.js` e `integration/deberes-peticiones.test.js`. `mandar/cuentas.js` se llama así, y no `calculo.js`, porque una prueba vigila que `shared/clasicos/calculo.js` no llegue al navegador.
- **Cambiar las paradas de unos ya mandados** cambia también el título, si lo había puesto el juego. El escrito a mano se queda.
- **La Ayuda** cuenta lo de «a medida» y hasta dónde llega que no se note (§3.3) **solo a las cuentas docentes**: esa pantalla también la abren los alumnos.
- **Las cuentas se leen en grande** («93 − 6») y, en el pie del camino, el nombre de la parada no se parte: si no cabe, el botón va en dos líneas.
- **Publicar en dos veces**: dos interruptores en el Panel, apagados de salida (§11.1).
- **Crucigramas con tus palabras** (`words`, §4.4 y §13.7): construido después, con lo aprobado en §26. Sin migración: la parada usa `content.boards` y la lista de cada docente, `user_kv`.

### 22.7 Lo que cambió en el cierre
Tras usarlos como un cole durante un curso simulado y buscarles las vueltas. Cada fallo tiene su prueba en `deberes-cierre*.test.js`, `deberes-interruptores.test.js` o en la suya.
- **Nombres.** Docente: siempre la asignatura, corta («Matemáticas», «Lengua», «Ciencias»); el planeta, en pequeño debajo, solo al elegir tema. Alumno, en los deberes: solo la asignatura. El resto del juego, como estaba. Las cuentas son «Cálculo» o lo que sean («Restas»).
- **El buscador** entiende contenidos y asignaturas («fracciones», «restas llevando», «tildes») y empieza por lo del curso de la clase.
- **En 1.º** no entran en Matemáticas preguntas con números de más de 99, salvo que se elijan una a una.
- **Mandar a varias clases** lee el historial una sola vez y no repite lo que sale igual en todas (`D.memo` en `build.js`). A medida, a 8 clases de 23, con cinco paradas distintas (Mates, Lengua, sus fallos, cálculo y crucigrama): unos 150 ms de procesador; sin `D.memo`, 256. A una clase, 32 ms; con una sola parada, 17 [medido con contenido real y la máquina ocupada; en un servidor con medio procesador será el doble o más, supuesto]. Los 33 ms que ponía aquí antes eran de una sola parada.
- **Retirar** dos envíos distintos a la vez se rechaza: juntarlos perdía uno.
- **Textos**: se quitan los caracteres que no se ven y los que giran el texto; si no queda nada, cuenta como vacío.
- **Al usarlo junto a todo lo demás** (`deberes-arreglos*.test.js`): tras mandar 8 «Una a una», lo siguiente no se podía mandar; los de antes decían «undefined»; la respuesta buena de Reloj y Dinero salía mal al docente; con algo apagado en el Panel no se decía qué; «La mitad de 62» se cortaba en la pizarra; el crucigrama contaba como «a la primera» lo fallado; y el camino, sin hueco, se dibujaba con tamaños negativos.
- **La página de la clase** deja el código en una línea que se abre al tocarla, si ya hay gente.

---

## 23. Segunda entrega

Las tres partes aprobadas entran enteras en la primera. Esto queda para después, en este orden:

1. **Etiquetar por contenidos** 4.134 preguntas (Mates, Lengua, Inglés, Geometría, Relojes, Dinero): permite elegir «Mates › Fracciones» y decir la frase también con preguntas. Es trabajo de contenido con repaso humano y no bloquea nada. **Conviene empezarlo ya, a la vez y aparte, por Mates y Lengua** (§26.2): hasta entonces «10 de Matemáticas» es de todo un poco. Hueco: `content/conceptos/<tema>.json`.
2. **Ampliar las parecidas** a mano, del 17 % a un 40-45 % (cálculo sobre muestras pequeñas).
3. **Afinar con datos reales**, a los dos meses: los valores de §3.2 con las sumas de `answer_stats` y los minutos con lo que tardan de verdad. Hoy son supuestos.
4. **Repasar en la pizarra con aparatos** (Modo clase con esas preguntas). Toca salas y tiempo real, que cambia el torneo.
5. **Parada «del cuaderno»** («Página 34») que el alumno marca como hecha. No se ha pedido y no se puede comprobar.
6. **Contestar al profe con un toque** («Tengo una duda»). Le da trabajo; mejor ver antes si se echa en falta.
7. **Constelaciones o adornos** con los globos que han volado.
8. **Hoja para imprimir** con las mismas preguntas, y la solución aparte, para quien no tiene ordenador en casa.
9. **Los lunes, en Inicio**, una línea sin nombres: «Restar llevando se resiste. Repasar en la pizarra · 5 minutos».
10. **Curso propio por grupo**, para aulas con varios cursos.

### 23.1 Contenidos de Mates y Lengua: hecho y enchufado

**Archivos**: `content/conceptos/mates.json` (1.128) y `lengua.json` (1.189). Son 2.317 de las 5.193; faltan Inglés, Geometría, Relojes y Dinero. Los vigila `tests/unit/conceptos.test.js`: una pregunta nueva sin contenido hace fallar las pruebas y el aviso dice cuál es. Ningún docente las ha repasado aún.

```js
{ concepts: [{ id: 'fracciones', label: 'Fracciones', short: 'las fracciones', from: 3 }, …],   // from: desde qué curso
  questions: { 'mates-2-006': ['fracciones'], … } }   // el primero es el principal; el segundo, si lo hay, solo orienta
```

**Cuántas hay** [contado] de la dificultad del curso, sin sonido y por el contenido principal. Con 10 o más se ofrecen 5 o 10; **de 5 a 9, solo 5**; con menos, o antes de su `from`, no se ofrece («no»). «Otras» no se ofrece nunca.

| Mates | 1.º-2.º | 3.º-4.º | 5.º-6.º |
|---|---|---|---|
| Leer y escribir números | 44 | 33 | 16 |
| Comparar, ordenar y seguir series | 44 | 24 | 16 |
| Sumas y restas | 75 | 34 | 14 |
| Multiplicaciones y tablas | 20, desde 2.º | 52 | 19 |
| Divisiones y repartos | no (15) | 41 | 21 |
| Problemas | 34 | 40 | 21 |
| Fracciones | no (9) | 35 | 31 |
| Decimales | no (0) | 21, desde 4.º | 32 |
| Porcentajes y proporciones | no (0) | no (12, para «a medida») | 27 |
| Múltiplos, divisores y primos | no (0) | no (12, para «a medida») | 30 |
| Potencias y raíces | no (0) | no (11, para «a medida») | 18 |
| Negativos y operaciones combinadas | no (0) | no (0) | 29 |
| Gráficos, medias y probabilidad | 24 | 23 | 19 |

| Lengua | 1.º-2.º | 3.º-4.º | 5.º-6.º |
|---|---|---|---|
| Letras, sonidos y rimas | 69 | 18 | no (4) |
| Sílabas, diptongos e hiatos | 25 | 19 | 17 |
| Sílaba tónica y tildes | no (1) | 22 | 23 |
| Ortografía y puntuación | 31 | 52 | 27 |
| Masculino y femenino, singular y plural | 28 | 23 | 19 |
| Sustantivos, adjetivos y otras clases | 20, desde 2.º | 24 | 25 |
| Verbos | no (3) | 27 | 27 |
| La oración | 20 | 24 | 23 |
| Sinónimos y contrarios | 22 | 23 | 17 |
| Familias, prefijos y sufijos | 18, desde 2.º | 30 | 23 |
| Vocabulario, refranes y frases hechas | 19, desde 2.º | 33 | 28 |
| Comprensión: leer y escuchar | 22 | 21 | 19 |
| Textos, poesía y libros | 18 | 20 | 30 |

- **Los huecos** se han llenado con 259 preguntas nuevas: 190 de texto (desde el 601, en `content/packs/`), 60 de unir, ordenar y escribir y 9 con un gráfico. Todo lo que se da en un curso llega a 10 sin contar las de sonido. Lo que sigue en «no» es lo que no se da en ese curso.
- Con menos de 20, unos segundos deberes de 10 repiten preguntas.
- **A medida**, las recetas de §3.2 piden más fáciles que aquí no hay: en 5.º, 4 medias, y Negativos no tiene ninguna. Lo que falte sale de la dificultad más cercana del mismo contenido. Lo mismo en el refuerzo (`shift: -1`).

**Falta por enchufar**
1. **Elegir el contenido al mandar**: «Mates › Fracciones» en la parada de preguntas, con un campo nuevo en la receta (§6), solo lo que se ofrece en el curso y contando de verdad las que quedan (Panel, «No lo hemos dado», dificultad elegida a mano). La tabla es la foto de hoy: se cuenta en el momento, no se copia.
2. **Usarlo en la frase** (§13.2): «A 9 les cuestan **las fracciones**.», con `short` y el umbral de §13.1 para una clase de cuentas (5 respuestas o más y menos de 1 de cada 3; 3 personas y el 20 %). Solo cuenta el contenido principal y nunca «otras». Ese umbral está medido con cuentas: antes de usarlo hay que medirlo con preguntas, porque con cuatro respuestas se acierta 1 de cada 4 por azar, y en Verdadero o falso, la mitad.
3. «Les cuesta» o «les cuestan»: `short` no lo dice («la ortografía», «las tildes», «leer y escribir números»). Hace falta un dato más o una regla.
4. «Restar llevando» sigue siendo solo de Cálculo: aquí el contenido es «las sumas y las restas».

---

## 24. Contradicciones entre los planes, resueltas

| Asunto | Se decide | Por qué |
|---|---|---|
| Cuándo se fija lo «a medida»: al mandar o al empezar | **al mandar** | el docente ve qué lleva cada cual antes de tocar el botón |
| Cálculo a medida: ajuste en vivo o lista fija | **lista fija con rampa** | el motor cierra la partida al empezar y el docente puede verla |
| Límite de una dificultad arriba o abajo | **sin límite** | con él, en 5.º se hundiría el 17 % en vez del 2 % [simulado] |
| Selector de 9 recetas o regla de porcentajes | **recetas** | la regla a mano se queda de 5 a 22 puntos por debajo [simulado] |
| Interruptor general u opción en cada parada | **interruptor** | es lo que pidió el dueño y es un toque |
| Los programados, 8:00 o 14:00 | **14:00**, elegible | a las 8:00 saldrían en mitad de clase |
| La nota: la mejor o la primera | **la primera** en los nuevos | se repasan y repiten viendo las soluciones |
| Cielo, cofre de la clase o globo | **globo** | con «cofre» habría dos en la misma pantalla; el globo ya está dibujado |
| Meta: 80 % y 5 personas, o 3 de 4 y 8 | **3 de 4 y 8** | con 5 personas se sabe quién falta; el 80 % lo logran menos clases |
| El globo, dentro o fuera de los deberes | **fuera**: agenda y «Mis clases» | dentro, quien recibe unos solo para algunos vería que ahí no hay |
| Repasar: explicación primero o pregunta primero | **explicación si es otra; pregunta si es la misma** | enseñar la solución de la misma sería copiarla |
| Cofre del camino: dibujo con 30 monedas o cofre de verdad | **de verdad**, uno al día | es lo aprobado («al final hay un cofre») y el tope evita que se abuse |
| Crucigramas por deberes: 1 o 2 | **1** | dos pasan de 10 minutos en 1.º y 2.º |
| La pizarra: Modo clase o pantalla propia | **propia** | admite cuentas y palabras, no toca lo que cambia el torneo y se abre de un toque |
| Ayudas del crucigrama: letra a los 3 fallos, o escalera | **escalera** (2 fallos, letra; 4, palabra) | así siempre se puede acabar |
| `GET /groups/mine` ampliada o ruta nueva | **ruta nueva** | lo de hoy queda idéntico para pestañas viejas y para la vuelta atrás |
| Plantillas o estrella | **estrella** | lo mismo sin una palabra más que aprender |
| La nota se firma con el nombre del docente o «tu profe» | **«tu profe»** | el apodo de su cuenta puede no ser el que usa en clase |

---

## 25. Medido y supuesto

**Ejecutado** (planes, con guiones en `pruebas/` y `plan/parecidas/`): los 7 toques de hoy; reparto, repeticiones y coincidencias con las 15.873 preguntas y alumnos simulados; 0 etiquetas de contenido; 22 % con parecida y su calidad en 50 parejas; tamaño y consultas; una cuenta jugada como pregunta en el motor de hoy; el reloj con los dos cambios de hora; tableros con palabra secreta (1-2 KB, 2-48 ms); los 2 últimos de los 3 toques, pulsados en la maqueta; informe en una hoja A4.
**Ejecutado para este contrato** (guiones en `pruebas/cierre/`): los 3 toques, pulsados los tres en la maqueta; la elección de cuentas, 984 combinaciones; el calendario de los programados, un curso entero; los umbrales de «le cuesta» y «va mejor»; la fuga de la dificultad por logros y Estadísticas, en el código de hoy; la migración de §5 sobre un servidor de pruebas con el código de hoy: dos veces seguidas; el mismo toque no manda dos; pantallas de alumno y docente idénticas; los de antes se hacen; las fotos se conservan; borrar la cuenta docente vacía las tablas; claves e integridad bien.
**Supuesto**: la velocidad de lectura y los minutos; los valores de partida del selector (alumnos inventados: si las dificultades reales se parecen más, en 4.º se queda en 71 % en su sitio en vez de 83); el umbral de «a ciegas»; que 3 de cada 4 se alcance en clases de verdad; que 30 minutos separen a dos hermanos.
**Sin hacer**: nada probado con niños ni con docentes, ni en tabletas, pizarras o Safari de verdad.

---

## 26. Para el dueño (se construye con lo propuesto si no dice otra cosa)

1. **El refuerzo, ¿solo a quienes han fallado o a toda la clase a medida?** Se construyen las dos, a un toque. **Aprobado: viene puesta «A toda la clase, a medida»**: quien falla no tiene más deberes que el resto y nadie nota nada.
2. **¿Etiquetar ya Mates y Lengua por contenidos** (Fracciones, Restar llevando, Adjetivos…)? Se recomienda que sí, a la vez y aparte: sin eso, 10 de Mates pueden traer cosas no dadas. Mientras, se ven 3 de las 10 antes de mandar y existe «No lo hemos dado».
3. «A medida» sale **apagado** y cada docente lo enciende la primera vez.
4. En los nuevos cuenta **lo que sacan a la primera**; ya no se puede ordenar por «Nota más baja».
5. El globo: 3 de cada 4 y **40 monedas para toda la clase, también para quien no los ha hecho**. Es lo único que no señala a nadie. Sale puesto.
6. Los programados, a las **14:00**; la fecha de costumbre, el **viernes**.

Se deja como hoy, salvo que diga otra cosa: los deberes **de antes** cuentan en el número rojo hasta que se cierran.

---

## 27. Lo que cambió al cerrar el diseño

Dos revisiones, una de aula (A) y otra técnica (T): 33 hallazgos, comprobados uno a uno: con el código de hoy, con cuentas o releyendo este contrato.

**Aceptados** (dónde queda): A1 nombres en la pizarra (§13.2, §13.4, §13.5) · A2 «le sale bien» con fáciles (§13.6) · A3 «va peor» por azar (§13.6) · A5 lo no dado (§14.2, §14.3) · A6 voz en 1.º y 2.º (§9, §18) · A7 a ciegas, una regla (§9) · A8 no hace falta y otra vez (§13.4) · A10 el globo delataba (§11) · A11 fiestas puestas (§12.3) · A12 borrador sin marca verde (§2.5) · A13 móvil (§14.2) · A14 hermanos (§15.1) · A15 para hoy (§2.3) · A16 «¡Bien hecho!» sin pisar (§13.4) · A17 quién no los hace (§13.4) · A19 títulos repetidos (§12.4, §15.1) · T1 la fuga (§3.3) · T2 cuentas repetidas (§4.3) · T3 programados (§12) · T4 paquetes ajenos (§4.2) · T5 crucigrama (§8.3) · T6 «los demás» (§2.2) · T7 contadores (§7) · T9 cofre en espera (§9) · T10 archivos sin dueño (§22) · T11 orden de ramas (§22.1, §22.4) · T12 deshacer y premios (§2.5, §9) · T13 límite por ruta (§7) · T14 misiones (§4.3).

**Aceptados con otro arreglo**

| Hallazgo | Se pedía | Se hace | Por qué |
|---|---|---|---|
| A4 «les cuesta» por azar | en cuentas, 5 respuestas y 2 aciertos como mucho | 5 o más y menos de 1 de cada 3 | la regla pedida señala por azar a **más** gente que la que critica: 23,5 % frente a 12,6 % [ejecutado]. La adoptada, 5,6 % |
| A5 lo no dado | sacarlo también de la estimación | solo de la frase y del informe | haber fallado algo no dado también dice qué ponerle; y `answer_stats` son sumas, no se pueden deshacer |
| A9 el refuerzo se nota | «A toda la clase» puesta de salida | las dos, y de salida «Solo a estas 9» | lo aprobado dice «para quienes han fallado eso». Lo decide el dueño (§26.1) |
| T8 cuentas que faltan | buscar también en el curso de al lado | el orden de búsqueda lo incluye, pero nunca hace falta | con las opciones que se ofrecen, 984 combinaciones se llenan sin salir del curso [ejecutado]. En 1.º no se ofrece «Solo llevando» |

**No aceptados**

| Hallazgo | Se pedía | Por qué no |
|---|---|---|
| A18, el texto | «A cada persona le salen preguntas para practicar lo suyo.» | sin «a medida» no es verdad. Queda «Aquí cada cual va a lo suyo», que lo es siempre. La respuesta para el docente sí se añade (§3.3) |
| A5, etiquetar antes de publicar | Mates y Lengua dentro de la primera entrega | es trabajo de contenido que alguien tiene que repasar a mano, y bloquearía todo lo demás. Se propone a la vez y aparte (§26.2) |
| Ideas: hoja imprimible, línea de los lunes, curso por grupo | en esta entrega | no se han pedido; apuntadas en §23 |

La idea de sentar media hora a dos niños de 1.º delante de la maqueta del camino, antes de construir la parte 5, **se recomienda**: es lo único que ninguna prueba puede decir.
