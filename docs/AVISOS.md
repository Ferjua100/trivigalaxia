# «Esta pregunta está mal»: avisar, editar y apagar preguntas

Contrato entre SERVIDOR, ALUMNO (el botón y las pantallas de solución) y PROFE (Panel y editor). Lo que no dice se decide como en CONTROL.md, FORMATOS.md y CLIENT.md.
Tres cosas: el alumno **avisa** con un toque; el profe **edita** o **apaga** la pregunta sin publicar; y un **interruptor** quita el botón a los alumnos.
Ya hechos, y no los cambia nadie sin avisar a los otros dos: `server/db/migrations/645_question_reports.js` y `shared/question-reports.js` (motivos, topes, mínimos, qué se
puede cambiar, textos, huella y «Copiar los avisos»). Nadie escribe por su cuenta un texto o un número que ya esté ahí.

## 1. Reglas

- Avisa cualquier cuenta con sesión. Un invitado (sala o clase sin cuenta) no ve el botón, y la API le contesta 401.
- **Un aviso por persona y pregunta.** Repetir no falla ni suma. Se puede avisar otra vez solo si la pregunta ha cambiado desde entonces (otra huella).
- **Quien aún ve la de antes** (deberes ya mandados, partida empezada, pregunta apagada) avisa igual y se le dan las gracias, pero el aviso se guarda ya visto: no vuelve a poner por mirar una pregunta arreglada.
  Lo dice `reportRev`, que viaja con la solución solo si lo enseñado no es la publicada, y vuelve en `rev` (`markOf` de `lib/questionFixes.js`; `'?'`: no se sabe, y cuenta como siempre).
- Tope: `REPORT_LIMITS.perDay` avisos nuevos por alumno y día. La cuenta de profe no tiene tope diario.
- No para la partida ni el reloj, no tapa «Siguiente», no da ni quita nada, y al alumno no se le dice después qué ha pasado con su aviso.
- Editar y apagar vale **para todo el juego** y al momento. Cualquier profe puede hacerlo y ve los avisos de todos (como los demás mandos del Panel).
- El tipo, la dificultad, los dibujos, el sonido y el mapa de una pregunta no se cambian nunca aquí (§6).
- Apagar una pregunta no borra respuestas, puntos, estadísticas ni fallos guardados. Nada se vuelve a corregir hacia atrás.
- **Paquetes de profe** (`custom:12:345`): se avisa igual, pero el aviso lo ve **solo su autor** (la pregunta lleva la respuesta: CONTROL.md §1.3) y se arregla en su editor de siempre. Aquí ni se editan
  ni se apagan. Sin autor, o si ya no es de profe, el aviso se guarda y no lo ve nadie. Solo se apunta el de quien ha podido verla: puede jugar el paquete, la ha contestado o es
  de una clase de su autor. A los demás se les contesta lo mismo, exista o no.
- No llevan botón: las cuentas de los deberes, los crucigramas, los Clásicos, el tutorial, la Ayuda y «Probar paquete».

## 2. Por dónde pasan las preguntas

```
content/*.json → loadPacks() → [CAMBIOS: packs.setFixes] → packs.get/list ─┬→ questions.pickQuestions   casi todo
                                                                          └→ questions.getQuestion     por id
custom_questions → proveedor de customPacks → pickQuestions / getQuestion                              (sin cambios de aquí)
```

**El único punto es `services/packs.js`.** Guarda lo publicado aparte y sirve paquetes ya compuestos: `questions`, `byDifficulty` y `questionCounts` llevan las cambiadas y **no** las apagadas. Nadie más
aplica cambios. Funciones nuevas: `setFixes(filas)` (rehace los paquetes tocados, congelados), `original(id)`, `current(id)` (con su cambio, **también si está apagada**), `isQuestionOff(id)` y
`revision()` (sube en cada cambio; con ella `questions.js` rehace su índice). Al construirse, `packs` lee ya la tabla: ningún servicio ve lo publicado sin cambios.

`getQuestion(id)` devuelve `current(id)`: una apagada se sigue pudiendo enseñar y corregir (partidas en marcha, resultados, informes). Por eso, **quien elige por id tiene que preguntar además `questions.isOff(id)`**:

| Camino | De dónde saca | Qué hay que hacer |
|---|---|---|
| A solas: rápida, contrarreloj, supervivencia, Escalera, Campaña y jefes, prueba del día | `pickQuestions` | nada |
| Salas, batalla rápida, Modo clase | `realtime/lib/engine.js`: `pickQuestions`, y `reuseOwn` mira `byDifficulty` | nada |
| Torneo · El Gran Viaje y sus minijuegos | `tournament-lib/questions.js` · `board-lib/questions.js` y `minis/material.js` | nada (la cuenta del tablero la vacía `control.applyChange()`) |
| Reto diario | `app_kv daily:questions` = ids fijados | la apagada se cambia por otra (§5) |
| Repaso | `services/review.js`: ids de `wrong_answers` | `isThere()` mira `isOff`; `count()` tiene un atajo que cuenta sin mirar: no usarlo si hay alguna apagada |
| Deberes: al azar, buscar | `assignments/build.js questionsOf`, `search.js`, `homework.js poolOf` | nada |
| Deberes: elegidas a mano, programados | `build.js mayUse` | mira `isOff` |
| Deberes: «Sus fallos» | `build.js mistakesOf` | mira `isOff` |
| Deberes: otra parecida (repaso y pizarra) | `assignments/review.js isServable` | mira `isOff` |
| Deberes ya mandados | copia propia (`homework.questions`, `assignment_texts`, `state.frozen`) | nada (§5) |

Cuentas que se guardan en memoria y hay que rehacer (con `control.version()` en la clave): `build.js secondsOf` y `routes/tournaments.js known`. Las de `tournament-lib/questions.js` caducan solas a los 5 s.

## 3. Datos (migración 645)

- `question_reports (user_id → CASCADE, question_id, pack_id, reason, content_hash, day, created_at, closed_at)`, clave `(user_id, question_id)`. `closed_at` null = por mirar.
- `question_fixes (question_id clave, pack_id, base_hash, off, changes, updated_by → SET NULL, created_at, updated_at)`. `changes`: solo los campos cambiados. Solo de planetas del juego.
- **Huella**: los 32 primeros caracteres del SHA-256 de `contentText(q)`, todos los campos menos `id` y `packId`. `base_hash` es la de la **publicada**; `content_hash`, la de la que salía al avisar.
- `app_kv teacher:control` gana `reportsOff` (sin él, encendido).
- Escribir: primero `games.keepQuestion()` (§5) y la fila, en una transacción; después la memoria (`packs.setFixes`) y `control.applyChange()`. Si falla la base, la memoria no cambia.
- **Exportar**: sale solo (`accountData.js` lee el esquema): el alumno, sus avisos (sin `closed_at`, que diría si el profe los ha mirado: §1); el profe, además, las preguntas que cambió. Las huellas no salen (acaban en `_hash`). **Borrar la cuenta** borra sus avisos;
  los cambios de un profe se quedan, sin decir de quién eran. Al borrar un paquete, o una de sus preguntas, se borran sus avisos (en `customPacks.js`, donde ya se limpian fallos y vistas). Cambiarla en su editor da sus avisos por vistos, como al editar una del juego.

### Volver a la versión anterior del juego
Arranca igual: no mira estas tablas. Las preguntas salen como se publicaron, también las apagadas. Al regresar a esta, los cambios y los avisos siguen. Si en la anterior alguien toca el Panel, se pierde
`reportsOff` y el botón vuelve encendido.

## 4. API

Formas y errores como siempre (`{ error: { code, message, details } }`). Todo en `server/routes/questionReports.js`.

### 4.1 Avisar (con sesión)
`POST /api/question-reports` `{ questionId, reason, rev? }` → 200 `{ ok: true, already: bool }`. Nunca devuelve nada de la pregunta.

| Caso | Respuesta |
|---|---|
| motivo o id con mala forma (id: texto de 1 a 80) | 400 `validation`, `field` |
| sin sesión | 401 |
| interruptor apagado y no es de profe | 403 `locked`, `reason: 'reports_off'`, `REPORT_TEXTS.off` |
| la pregunta del juego no existe | 404 `not_found` |
| pasa del tope del día | 429 `rate_limited`, `reason: 'daily_limit'`, `REPORT_TEXTS.limit` |
| más de `perMinute` peticiones | 429 `rate_limited` |

Se mira en ese orden, y **«ya había avisado» va antes que el tope**. No se exige haberla contestado: hay respuestas que a propósito no se apuntan (deberes sin tiempo de leer) y daría un error sin motivo.

### 4.2 Profe (`/api/teacher/questions…`; sin cuenta de profe, 403 `teacher_required` en cada petición; escrituras, con el límite `teacher-write`)

| Ruta | Qué hace |
|---|---|
| `GET /api/teacher/questions?list=open\|fixed&after=0` | `{ on, counts: { open, fixed }, items: [Item], next }`. `open`: primero las `stale` (con avisos o sin ellos) y luego las que tienen avisos por mirar, de más a menos y la más reciente. `fixed`: cambiadas, apagadas y `stale`, por fecha |
| `GET /api/teacher/questions/:id` | `{ item }` de cualquier pregunta, aunque nadie haya avisado |
| `PUT /api/teacher/questions/:id` `{ version, change }` | guarda lo editado, **la enciende** si estaba apagada y da los avisos por vistos. `change`: los campos de `editableKeys`; los que falten se quedan como están ahora |
| `PUT /api/teacher/questions/:id/off` `{ version, off: bool }` | apagar (da los avisos por vistos) o volver a encender. Conserva los cambios |
| `DELETE /api/teacher/questions/:id/fix` `{ version }` | vuelve a la original, encendida |
| `POST /api/teacher/questions/:id/ok` | «Está bien»: da los avisos por vistos. Vale también para las del paquete propio |

Todas las de una pregunta contestan `{ item }`. Repetir lo mismo es 200 y no cambia nada. Guardar justo lo publicado borra el cambio.

```
Item {
  id, packId, packName, emoji, colors, style, t, d, custom: bool,
  editPath: null | '#/paquetes/12?pregunta=345',     // solo las de paquete propio; entonces no hay editar ni apagar
  state: 'original' | 'changed' | 'off',             // apagada y además cambiada: 'off'
  stale: bool,                                       // había un cambio y la versión publicada trae otra: ya sale la nueva
  version,                                           // huella de lo que sale ahora y de si está apagada; se devuelve al escribir
  question, original: null | question,               // como en GET /api/custom-packs/:id (la entiende toDraft de paquetes/borrador.js). original: solo si hay cambio en vigor
  mine: null | question,                             // solo con `stale`: lo que habías puesto
  editable: ['q', 'o', …], notes: ['…'],             // editableKeys y fixedNotes
  zones: null | [{ key, n, name }],                  // solo 'tap': todas las del mapa
  text, options: null | ['…'], answer: '…', explanation,     // en palabras, para la lista y para copiar
  reports: { open, before, reasons: { 'respuesta-mal': 3 }, people: [{ username, alias: null | '…', reason, at }] },   // before: ya vistos. people y reasons: solo los por mirar
  lastAt, changedAt, changedBy: null | apodo
}
```
`alias` (el «nombre en clase») solo si es alumno de una clase de quien mira. Nunca va el id de nadie.

| Error al escribir | |
|---|---|
| 400 `validation` | `details: { field, errors: [{ field, index?, message }] }`: todos a la vez, para pintarlos en su sitio |
| 404 `not_found` | no existe, o es de un paquete de otro profe |
| 409 `conflict`, `reason: 'changed_meanwhile'` | otro profe la ha tocado; `details.item` trae la de ahora. «Otro profe acaba de cambiar esta pregunta. Mira cómo ha quedado.» |
| 409 `conflict`, `reason: 'too_few'` | al apagar (§5). «No se puede apagar: a este planeta le quedarían muy pocas preguntas de esta dificultad. Puedes editarla.» |
| 409 `conflict`, `reason: 'use_editor'` | es de un paquete propio; `details.editPath` |

### 4.3 Lo que ya existe
- `GET` y `PATCH /api/teacher/control`: además `reports: bool`. `control` de `GET /api/me` y de `control_changed`: además `reportsOff: bool`.
- `GET /api/me` → `notices.questionReports`: cuántas **preguntas** tiene por mirar quien es de profe (las avisadas del juego y de sus paquetes, y las `stale`); a los alumnos, `null`. No hay mensaje en vivo.

## 5. Qué pasa con lo que está en marcha

- **Partida a solas empezada**: las que ya han salido y las que ya estaban decididas (reto, repaso) se quedan como estaban. Nuevo `games.keepQuestion(q)`: antes de cada cambio, guarda la que había en
  `state.frozen[id]` de las partidas con esa id en `plan`, `usedIds` o `answers` que no la tengan ya. (`pools` no sirve: es el paquete entero.) Las que se sacan al azar más adelante son ya las nuevas.
- **Salas, clase, torneo y El Gran Viaje**: llevan dentro el objeto de la pregunta, también al reiniciar. Nada que hacer: lo repartido se queda y lo que aún no se ha elegido es lo nuevo.
- **Reto de hoy**: si una de las fijadas se apaga, `dailyChallenge.js` pone en su sitio otra de la misma dificultad, con semilla (igual para todos), y la guarda. Quien ya lo empezó sigue con la suya. No vuelve al encenderla.
- **Deberes ya mandados**: siguen con su copia, con la pregunta como estaba. Se dice en pantalla (§8).
- **Repaso**: un fallo de una apagada se esconde y vuelve al encenderla. De una cambiada sale la nueva.
- **Planetas con pocas**: `floorProblem()` mira lo que quedaría de esa dificultad: 80 en total, 30 de elegir y, en los planetas de mapas, 25 de tocar, o en Tictac y Hucha, 12 de hacer. Sin contar las de sonido.
  Medido con el contenido de hoy: todos cumplen; el más justo es Mapas, que admite apagar 11 de elegir por dificultad.
- **Al arrancar** se compara cada fila con lo publicado, **sin escribir nada**: misma huella → se aplica (las apagadas, de la más antigua a la más nueva mientras se cumplan los mínimos); otra huella, o un cambio
  que ya no pasa las reglas (sin volver a mirar el filtro de palabras) → `stale`: manda la publicada y se avisa; la pregunta no está (planeta retirado o que no ha cargado) → la fila se queda y no se enseña. Una apagada que
  ya no cabe por los mínimos sigue encendida: sale en «Editadas y apagadas» con `state: 'original'` o `'changed'` y `stale: false`; `off: false` le quita la marca.
- **Partidas sin fin** (Supervivencia): si vuelven a sacar una pregunta de la que ya guardan copia, sale esa copia.

## 6. Qué se puede cambiar

Manda `editableKeys(q)`. Enunciado (`q`) y explicación (`x`), en todos. Con dibujo en la pregunta, también lo que se lee de él (`alt`).

| Tipo | Además | No |
|---|---|---|
| Elegir | las cuatro opciones y cuál es la buena | |
| Verdadero o falso | cuál es la buena | |
| Unir | los textos de las tarjetas y qué va con qué | cuántas parejas |
| Ordenar | los textos, su orden y los rótulos | cuántas tarjetas |
| Escribir | la respuesta, las que también valen y la unidad | número o palabra |
| Tocar el mapa | qué zonas valen, de una lista | el mapa y la chincheta |
| Poner el reloj, Pagar | la hora o la cantidad, si no sale de una cuenta (`base`, `cost`) | reloj, monedero, condiciones |

En unir y ordenar, los dibujos (`li`, `ri`, `oi`) viajan con su tarjeta: el servidor solo admite los mismos en otro orden (`sameSet`), y el mismo número de tarjetas.

**Comprobar** (servidor, `server/lib/questionFixes.js`): 1) `changesOf` tira lo que no se puede tocar y lo que no cambia; 2) se limpian espacios **solo en lo cambiado**; 3) `validateQuestion`
(`custom/validate.js`) da los mensajes por campo (con `d` como mucho 3: no conoce Experto; si lo que no cuadra es algo fijo, como el monedero, el fallo va en `a`); 4) las reglas oficiales, con una función nueva por pregunta que exporta `tools/validate-packs.mjs` (la explicación es
obligatoria); si solo falla esta, el mensaje es llano y nunca el técnico (sin campo claro, `field: 'question'`). El filtro de palabras se mira **solo en los campos cambiados**: hoy salta 40 veces en textos ya publicados que están bien, y sin esto no se
podrían arreglar. Un campo que no se toca se guarda tal como estaba, letra por letra.

## 7. El botón (ALUMNO)

`public/js/ui/question-report.js`: `ReportButton({ ctx, questionId, packId, rev, compact, onlyTeacher })` → nodo, o `null` si no toca (invitado, o una cuenta de los deberes). `ctx`, para abrir el editor;
`onlyTeacher`, en lo que se proyecta. Con el interruptor apagado el nodo existe y lo esconde `.reports-off` en `<html>`: así vuelve en vivo. Se importa de su archivo, no de `ui/index.js`.
En `QuestionCard`, `showExplanation(texto, { report: nodo })` lo pone en la línea del título de la explicación, a la derecha: **no añade alto**. Lo piden las pantallas; `trivia.js` no sabe de avisos.

- Al tocarlo se abre un recuadro pequeño pegado al botón, con los tres motivos. Un toque manda y cierra; queda «Avisada», desactivado. Se cierra con Escape, con otro toque o tocando fuera, y el foco vuelve.
- Nunca tapa «Siguiente» ni la respuesta buena, ni le quita el foco a «Siguiente» al aparecer. Con el recuadro abierto, las teclas son suyas (flechas, 1-3, Intro) y no llegan al juego; cerrado, todo como antes.
- Si la pantalla cambia con él abierto (salas, clase), se cierra sin mandar. La pregunta es la de cuando se abrió. Si falla el envío, se dice y se puede repetir; la partida ni se entera.
- `control_changed` lo quita o lo pone en vivo, también con el recuadro abierto. Si el servidor contesta `reports_off`, se dice con sus palabras y se quita.
- Botón de al menos 44 px de alto al tacto, con texto: «Avisar», y no «¿Está mal?», que junto a «¡Casi! Mira:» se lee como si hablara de lo que ha contestado el niño. `compact`: solo el dibujo, con su nombre para el lector
  de pantalla. Donde el título no deja sitio va abajo, sobre el borde del recuadro. Ya avisada, un visto.
- **Cuenta de profe**: el mismo botón, siempre visible. Arriba, «Editar esta pregunta» y «Apagarla» (o «Encenderla»); debajo, los motivos si el interruptor está encendido. «Editar» abre
  `openQuestionEditor` (§8) encima, sin salir de la partida. En contra del reloj no se abre: solo al ver la solución. «Apagarla» pide confirmar en el mismo recuadro. De un paquete propio, «Editarla en tu
  paquete», en otra pestaña; de otro profe, solo los motivos.

| Dónde sí | Cómo |
|---|---|
| `partida.js`: todos los modos, deberes, reto, Campaña, repaso (menos Contrarreloj, que pasa sola) | en la explicación |
| `escalera/juego.js` | en la explicación |
| `resultados.js` (incluye Contrarreloj) · `sala/final.js` · `deberes/fin.js` | al final de cada pregunta, `compact` |
| `sala/juego.js` · `torneo-sala/duelo.js` | en la explicación |
| `viaje-sala/pregunta.js` (solo quien contesta) · `viaje-minis/cierre.js` | en la explicación · `compact` en cada una |
| `clase/proy-juego.js` y `pizarra-deberes.js` | `compact`; solo profe y **sin nombres ni número de avisos**: se está proyectando |

No sale antes de corregir, al mirar el turno de otro, en la grada del torneo ni en su pizarra. Las respuestas del servidor y las soluciones de los minijuegos ya llevan `id` y `packId`; el `memo.items`
de `sala/juego.js` **no guarda el `id`**: hay que añadirlo para `sala/final.js` (sin él, de una partida de antes, no se pinta el botón).

## 8. Panel (PROFE)

- **Interruptor** en `#/panel`, recuadro «Avisos de preguntas»: «Botón “Esta pregunta está mal”», con «Los alumnos pueden avisar al ver la solución.» / «Los alumnos no ven el botón. Tú puedes seguir editando y apagando
  preguntas.» Se guarda como los demás (`save('reports', { on })`) y apagado cuenta en «Apagado: …» como «avisos de preguntas». Debajo, el botón «Ver las preguntas avisadas» con su número.
- **`#/panel/preguntas`** (`avisos-profe.js`): pestañas «Por mirar» y «Editadas y apagadas». Cada pregunta: planeta y dificultad, la pregunta con la buena marcada, la explicación, los motivos con su número,
  «Quién ha avisado» **plegado**, y los botones, en este orden: **«Editar»** (el principal), «Apagarla», «Está bien». En la otra pestaña: «Editar», «Encenderla» o «Apagarla», «Volver a la original».
  De un paquete propio: «Editarla en tu paquete» y «Está bien».
- «Copiar los avisos»: `reportsText()` con todas las de «Por mirar» (pide las páginas que falten), sin nombres.
- **Editor** (`avisos-profe/editar.js`): `openQuestionEditor(ctx, { id, onDone(item) })` → ventana con lo editable a la izquierda y vista previa a la derecha (`paquetes/previa.js`, con «Pregunta» y «Corrección»), las
  frases de `notes`, «Guardar», «Cancelar» y, si está cambiada, «Volver a la original». Reutiliza `borrador.js` y las piezas de `paquetes/`, no el formulario entero (deja cambiar tipo y dificultad). Carga él solo su
  CSS: ALUMNO lo trae con `import()`. Errores en su campo; con cambios sin guardar, pregunta antes de cerrar. Si llega `changed_meanwhile`, enseña la nueva y no pierde lo escrito.
- `paquete-editor.js` admite `?pregunta=345`: abre esa.
- Número por mirar (`notices.questionReports`) en la tarjeta «Panel del profe» de Inicio y en el botón del Panel; se refresca tras cada cosa que hace el profe.

## 9. Textos

Los del alumno, en `REPORT_TEXTS`. Los del profe:
- Al guardar: «Guardada. Ya sale así en todo el juego.» Al apagar: «Apagada. Ya no saldrá más.» Y debajo de las dos: «Las partidas empezadas y los deberes ya mandados siguen con la de antes.»
- Confirmar apagar: «¿Apagar esta pregunta? No le saldrá a nadie. Puedes encenderla cuando quieras.» Volver: «¿Volver a la original? Se perderá lo que has cambiado.» Está bien: «Visto. Si alguien nuevo avisa, volverá a salir.»
- `stale`: «El juego se ha actualizado y trae esta pregunta cambiada: ahora sale la nueva.» Botones «Vale» (`DELETE …/fix`) y «Editar».
- Una apagada que al arrancar ya no cabía: «Se apagó, pero sigue saliendo: el juego se ha actualizado y a su planeta le quedarían muy pocas preguntas. Puedes editarla.», con los mismos botones.
- Vacías: «Nadie ha avisado de ninguna pregunta.» · «No has editado ni apagado ninguna pregunta.» Con `before`: «Tuvo 3 avisos.», o «Ya miraste otros 3 avisos de esta.» si hay nuevos.
- En el recuadro del botón: «Encendida. Ya puede volver a salir.» · «O avisa de lo que le pasa:» · «Es del paquete de otro profe.» · «Avisada. La tienes en el Panel, en las preguntas avisadas.» · «Avisada. La verá quien hizo el paquete.»
- Copiar: «Copiado. Pégalo donde quieras.»
- Ayuda (alumno): «¿Una pregunta está mal? Al ver la solución, toca “Avisar” y se lo decimos a tu profe. No pierdes ni ganas nada.» Privacidad: «Si avisas de una pregunta, tu profe ve quién ha avisado y por qué.»

## 10. Pruebas exigidas

- **SERVIDOR** (`tests/unit/avisos-*.test.js`, `tests/integration/avisos-*.test.js`): cada fila de §2 con una apagada y una cambiada; cada fila de errores de §4; dos profes a la vez; tope, repetido y avisar de nuevo tras un
  cambio; nada de la respuesta en lo que recibe un alumno; un alumno contra todas las rutas del profe; paquete ajeno invisible; mínimos; partida empezada antes del cambio, también tras reiniciar; reto de hoy;
  deberes mandados; reinicio con la misma huella, con otra y sin la pregunta; cada tipo editado, servido y corregido con la respuesta nueva; una publicada que salta en el filtro se puede arreglar; exportar y borrar
  la cuenta de un alumno y la de un profe; base de la versión anterior → esta → anterior → esta; lista de 500 avisos en menos de 100 ms.
- **ALUMNO** (`avisos-boton-navegador.test.js`): cada fila de «Dónde sí»; con 1366×657, 1366×600 y 1280×585, «Siguiente» y la explicación se ven sin bajar, igual que sin el botón; todo con teclado; Intro sigue
  pasando a la siguiente sin abrir nada; móvil 390×844 y tableta; letra grande; apagar en vivo; sin conexión; invitado sin botón; en la pizarra, sin nombres.
- **PROFE** (`avisos-panel-navegador.test.js`): editar los ocho tipos y verlo en una partida de otra cuenta; errores en su campo; apagar, encender y volver a la original; las dos pestañas; copiar; interruptor; mismos tamaños.
- Siguen pasando: `control-*`, `base-packs*`, `base-questions`, `solo-*`, `deberes-*`, `aula-reinicio*`, `tablero-motor-reinicio`, `torneo-reinicio`, `audit-privacidad-datos`, `portatil-*`.

## 11. Reparto de archivos

Cada archivo es de una sola persona. Lo que haga falta en el de otra se le pide.

- **SERVIDOR**: todo `server/`, `tools/validate-packs.mjs`, `docs/API.md`, `docs/CONTROL.md`, `docs/ARCHITECTURE.md` (rango 600-699), y es quien cambia este documento, la migración y `shared/question-reports.js` si hace falta.
  Nuevos: `services/questionReports.js` (avisos, `Item`, escribir), `lib/questionFixes.js` (puro: huella, componer, comprobar, mínimos), `routes/questionReports.js`.
- **ALUMNO**: `public/js/ui/question-report.js`, `public/css/question-report.css` (y su línea en `public/index.html`), `ui/trivia.js`, `core/control.js` (`reportsOn()`, `signature`, `reports_off` en `REASONS`), las pantallas de la tabla de §7 y su CSS, `views/ayuda.js`,
  `docs/CLIENT.md`. En `control.js`, sin `reportsOff` = encendido.
- **PROFE**: `views/panel-profe.js`, `views/avisos-profe.js`, `views/avisos-profe/*`, `views/inicio/clases-profe.js`, `views/paquete-editor.js`, `views/paquetes/*`, `views/privacidad.js`, `core/routes.js` y el CSS de esas pantallas. Lo que
  haya que contar en `docs/CLIENT.md` o en la Ayuda se lo pasa a ALUMNO.
- **Cierre** (quien coordina): `shared/version.js` a `'15'`, una vez. Mientras tanto, ALUMNO puede probar «Editar» con un `editar.js` de mentira fuera del proyecto, y PROFE, con respuestas inventadas de la forma `Item`.
