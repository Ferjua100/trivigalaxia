# Mis clases: grupos, deberes y seguimiento

Contrato entre servidor y cliente. «Modo clase» = partida en directo con proyector (ya existía). «Mis clases» =
grupos permanentes del profe, con deberes y seguimiento. En código: `groups` (servidor, `/api/groups`) y
`mis-clases` (cliente, `#/mis-clases`). Al niño y al profe se les dice siempre «clase» y «deberes».

> **Los deberes que se mandan ahora son otros**: varias paradas, a medida y con cofre. Su contrato es
> [`docs/DEBERES.md`](DEBERES.md) (`assignments`, `/api/assignments`). Lo de aquí sobre deberes (`homework`) sigue valiendo para los
> **ya mandados**: se hacen, se corrigen y se puntúan igual que siempre. Las clases, el código, los alumnos y el seguimiento son los
> mismos para los dos.

## 1. Reglas

- **Grupos.** Solo una cuenta de profe crea grupos (`teacher_required` 403 si no lo es, en TODAS las rutas de profe,
  comprobado en cada petición). Un grupo de otro profe «no existe» (404). Nombre 2-30 caracteres con filtro de
  palabras, curso opcional 1-6, color de una lista.
- **Código de clase**: 6 caracteres de `ROOM.codeAlphabet` (los de sala en directo tienen 5: así no se confunden),
  único, sin palabrotas. El profe puede cambiarlo (el anterior deja de valer) y cerrar o abrir la entrada.
- **Unirse**: cualquier cuenta de alumno con sesión. Antes de confirmar ve nombre de la clase, apodo del profe y QUÉ
  verá el profe. Las cuentas de profe no se unen. Intentos fallidos limitados por cuenta y por IP (IP con margen de
  sobra para un colegio entero tras la misma conexión: contar solo los fallos).
- **El alumno puede salirse** cuando quiera (con confirmación); el profe puede quitarlo. Al salir, el profe deja de ver
  sus datos. Si vuelve, recupera los intentos de deberes que tuviera; el seguimiento cuenta desde la nueva entrada.
- **«Nombre en clase»** (opcional, máx. 24): lo pone el profe en cada alumno para reconocerlo y solo lo ve el profe.
  La pantalla recomienda nombre de pila o número de lista, sin apellidos. Con el filtro de palabras de nombres.
- Un alumno no ve los resultados de sus compañeros en ninguna parte. En el clan (CLAN.md) ve su apodo y su avatar.
- **Deberes**: título, planetas (los 36, tenga o no el profe; y paquetes de profe: los suyos y los encendidos de otros), dificultad 1-4, nº de
  preguntas, fecha de entrega (día de juego, Europe/Madrid, incluido entero) y «Se pueden repetir» (sí por defecto).
  Las preguntas se FIJAN al crear: son las mismas para toda la clase (orden de preguntas y de opciones distinto para cada
  alumno). El profe las ve antes de mandarlos y puede cambiar una a una. Se guarda copia del contenido para que el
  informe no cambie si luego se edita o se borra un paquete.
- Tras la fecha se pueden seguir haciendo, marcados «fuera de plazo», hasta que el profe los cierre o los borre.
- **Hacer los deberes** = partida individual, modo `homework`: sin tiempo por pregunta, sin comodines, con corrección y
  explicación tras cada pregunta. No hace falta tener los planetas (y no se ganan).
- **Se pueden dejar a medias sin perder nada**: cada respuesta se guarda en el intento en la misma transacción. Salir,
  caducar o reiniciar el servidor deja el intento abierto, y al volver solo salen las preguntas que faltan. Nunca se vuelve
  a contestar una pregunta ya contestada en ese intento (así, dejarlo a medias no sirve para ver la solución y repetir).
- **Repetir** (si se permite) crea un intento nuevo cuando el anterior está terminado. El profe ve la nota del
  primer intento, la mejor y cuántos intentos. **La nota que cuenta es la mejor de los intentos.**
- **Premios**: el primer intento da monedas y XP por acierto como una partida rápida, más `GROUPS.homeworkCoins` al
  terminarlo (una vez por deber). Repetir no da monedas, XP ni puntos semanales: las preguntas ya se conocen. Las
  respuestas cuentan en estadísticas y en el repaso de fallos siempre. Un profe no puede fabricar monedas a nadie:
  todo entra en el tope diario de monedas de partidas, y la bonificación se cobra como máximo en
  `GROUPS.homeworkBonusPerDay` deberes al día. **En detalle**: las monedas y la XP de los aciertos se cobran al cerrar cada
  tramo, también si se deja a medias o caduca (cada respuesta pertenece a un solo tramo: ni se pierden ni se pagan dos
  veces). La bonificación, los puntos semanales, las misiones de «partidas» y el historial, una sola vez: al terminar el
  primer intento, con los datos del intento completo. Sin extra de partida perfecta ni XP de «partida terminada». Repetir
  tampoco mueve misiones, logros ni los contadores del jugador, ni entra en el historial.
- **A quién le tocan**: a los alumnos que estaban en la clase dentro del plazo. A quien entra cuando ya habían vencido no le
  salen ni le cuentan como pendientes (salvo que ya los tuviera empezados de una vez anterior); `memberCount`, `total` y
  `results` cuentan solo a quienes les tocan.
- **Partidas de deberes en marcha** cuando el profe los cierra o borra, o el alumno sale de la clase: se terminan sin error y
  con sus premios; lo que ya no se puede es empezar otra.
- **Seguimiento**: sale de `answer_stats` (todo lo que juega el alumno, en cualquier modo) solo desde el día en que
  entró en el grupo (ese día entero incluido). Los paquetes de profe cuentan como un tema más,
  con su nombre, también si se han jugado en clase o en deberes. Al borrar un paquete, su tema desaparece (los informes de deberes lo conservan).
- Quitar la cuenta de profe no borra sus grupos: quedan inaccesibles para él y vuelven si se le devuelve. Mientras, los
  alumnos no ven esos grupos ni sus deberes. Borrar la cuenta del profe borra grupos, deberes e intentos.

## 2. Constantes (`shared/constants.js` → `GROUPS`)

`maxPerTeacher 12, maxMembers 60, maxPerStudent 6, nameMin 2, nameMax 30, aliasMax 24, codeLength 6, colors [8 hex],
homeworkCounts [5,10,15,20], maxHomeworkPerGroup 200, homeworkTitleMax 50, homeworkMaxDays 120, homeworkCoins 30,
homeworkBonusPerDay 3, minAnswersForTopic 5`

`SOLO_MODES.homework = { id: 'homework', name: 'Deberes', icon: '📚', desc }`. No aparece en la pantalla «Jugar» ni en
récords, y `POST /api/games` con ese modo solo funciona con `homeworkId`.

## 3. Datos (migración `430_groups.js`; segura sobre bases con datos)

- `class_groups` (id, teacher_id → users CASCADE, name, grade NULL, color, code UNIQUE, join_open, created_at, updated_at)
- `class_group_members` (group_id CASCADE, user_id CASCADE, alias, joined_at, joined_day; PK group_id+user_id)
- `homework` (id, group_id CASCADE, title, pack_ids, packs JSON copia (nombre y aspecto), difficulty, question_ids JSON, questions JSON copia, question_count,
  due_day, repeatable, closed_at NULL, created_at)
- `homework_attempts` (id, homework_id CASCADE, user_id CASCADE, number, question_order JSON, answers JSON
  `[{ id, answer (índice ORIGINAL de la opción | booleano | null), correct, ms }]`, correct, total, score, late, started_at,
  updated_at, finished_at NULL; UNIQUE homework_id+user_id+number). Como mucho un intento abierto por alumno y deber.

Índices para cada clave foránea. La exportación y el borrado de cuenta leen el esquema solos: comprobar que funcionan.

## 4. API (todo con sesión; errores habituales `{ error: { code, message, details } }`)

Fechas ISO; días `AAAA-MM-DD`. `accuracy` y los `…Pct` son enteros 0-100, o null si no hay datos. En los errores con motivo,
`details.reason` lleva SIEMPRE el nombre que aparece aquí. Son además el propio `code`: `teacher_required` (403),
`not_enough_questions`, `homework_closed`, `homework_done` y `homework_gone` (409). Los demás motivos 409 (`already_member`, `group_full`,
`too_many_groups`, `teacher_account`, `max_groups`, `max_homework`) van con `code: "conflict"`.

### Profe

| Ruta | Cuerpo / respuesta |
|---|---|
| `GET /api/groups` | `{ groups: [Group], limits: GROUPS, messageAlerts: { [groupId]: { n, help, waiting } } }` (avisos de mensajes sin ver, cuántos parecen pedir ayuda y cuántos alumnos esperan el visto bueno; las rutas de «Mensajes», en `docs/CRUCIGRAMAS.md` §12.4) |
| `POST /api/groups` | `{ name, grade?, color? }` → `{ group: Group }` |
| `GET /api/groups/:id` | `{ group: Group, members: [Member], homework: [HomeworkRow] }` |
| `PATCH /api/groups/:id` | `{ name?, grade?, color?, joinOpen? }` → `{ group }` |
| `POST /api/groups/:id/code` | código nuevo → `{ group }` |
| `DELETE /api/groups/:id` | `{ ok: true }` |
| `PATCH /api/groups/:id/members/:userId` | `{ alias }` → `{ member }` |
| `DELETE /api/groups/:id/members/:userId` | `{ ok: true }` |
| `DELETE /api/groups/:id/members/:userId/royale` | `{ hecho }`: su partida de Operation Royale, a cero (docs/ROYALE.md §4) |
| `POST /api/groups/:id/approvals` | `{ userIds }` → `{ approved: [userId], waiting }`: el visto bueno para escribir mensajes con sus palabras (`docs/CRUCIGRAMAS.md` §12.1). Nada más de la clase lo necesita |
| `GET /api/groups/waiting` | `{ groups: [{ id, name, color, grade, joinOpen, students }] }`: quién lo espera en cada clase |
| `GET /api/groups/:id/progress?days=7\|30\|all` | `Progress` |
| `GET /api/groups/:id/progress/csv?days=` | CSV (mismo formato y defensas que classReports: «;», BOM, sin fórmulas) |
| `GET /api/groups/:id/members/:userId?days=` | `StudentDetail` |
| `POST /api/groups/homework/preview` | `{ packIds, difficulty, count, keepIds?, excludeIds? }` → `{ questions: [PreviewQuestion], available }`: conserva `keepIds` en su posición y completa hasta `count` con otras que no estén en `excludeIds`. Para cambiar UNA, manda la lista entera con `null` en su hueco: `["a", null, "c"]` (las que ya no valgan —otro planeta u otra dificultad— también se cambian; sin huecos, las nuevas van al final). `available` = preguntas que hay para elegir, sin las excluidas. 409 `not_enough_questions` (con `available`) si no llegan |
| `POST /api/groups/homework` | `{ groupIds: [..], title, packIds, difficulty, questionIds, dueDay, repeatable? }` → `{ homework: [HomeworkRow] }` (uno por grupo; o todos o ninguno). Si una pregunta ya no vale (paquete editado): 400 `validation` con `field: "questionIds"`, `reason: "stale_questions"` e `ids` |
| `GET /api/groups/homework/:id` | `{ homework: HomeworkRow, group: { id, name, color }, results: [HomeworkResult], questions: [HomeworkQuestion] }` |
| `PATCH /api/groups/homework/:id` | `{ title?, dueDay?, repeatable?, closed? }` → `{ homework }` |
| `DELETE /api/groups/homework/:id` | `{ ok: true }` (borra intentos; lo ganado por los alumnos se conserva) |
| `GET /api/groups/homework/:id/csv` | CSV de resultados |

- `Group { id, name, grade, color, code, joinOpen, memberCount, homeworkOpen, createdAt }`
- `Member { userId, username, alias, avatar, frame, grade, level, joinedAt, approved, lastPlayedDay, week: { answers, correct, accuracy }, homework: { done, total } }`
- `lastPlayedDay`: último día que jugó a cualquier juego desde que entró en la clase, o `null` (docs/CONTROL.md §1.5). Crear las cuentas de toda la clase: docs/CONTROL.md §1.5 bis.
- `homeworkOpen` = deberes sin cerrar y dentro de plazo. `week` = los últimos 7 días (hoy incluido).
- `HomeworkRow { id, groupId, title, packIds, packs: [{ id, name, emoji?, colors?, style?, custom }], difficulty, questionCount, dueDay, repeatable, closed, overdue, createdAt, memberCount, doneCount, openCount, avgBestPct }`
- `PreviewQuestion { id, packId, packName, d, t, q, o|null, a, x }` (solo para el profe; en múltiple la correcta es `o[a]`)
- `HomeworkResult { userId, username, alias, avatar, status: 'pending'|'started'|'done', attempts, firstPct, bestPct, correct, total, answered, late, finishedAt }` (datos del mejor intento terminado, el primero si empatan; en 'started', los del abierto, con los porcentajes a null; con un intento terminado y otro abierto es 'done'). `late` y `finishedAt` son los de la entrega, o sea, del PRIMER intento terminado: repetir después de la fecha no la convierte en tarde. `attempts` = intentos empezados
- `HomeworkQuestion { id, packId, packName, d, t, q, o, a, x, answers, correct, correctPct, distribution }` del PRIMER intento de cada alumno, terminado o no; `distribution` = votos por opción original, o `{ true, false }`
- `days` es 7, 30 (por defecto) o `"all"`; `from` es null con `"all"`. `homeworkDone/Total` y `weeks` no dependen de `days`.
- `Progress { days, from, totals: { answers, correct, accuracy, activeStudents, memberCount }, topics: [Topic], students: [{ userId, username, alias, avatar, answers, correct, accuracy, homeworkDone, homeworkTotal, topics: { [packId]: { answers, correct, accuracy } } }] }`
- `Topic { packId, name, subject, custom, answers, correct, accuracy, students }` (paquete de profe: `custom: true`, `subject: ''` y además `emoji`, `colors` y `style`) del peor al mejor; con menos de `minAnswersForTopic` respuestas van al final con `enough: false`
- `StudentDetail { member: Member, days, topics: [Topic], byDifficulty: [{ d, answers, correct, accuracy }], weeks: [{ week, from, answers, correct, accuracy }] (últimas 8), homework: [{ id, title, dueDay, status, bestPct, firstPct, attempts, late }], hardest: [{ id, packId, packName, q, answer (texto correcto), wrongCount }] (máx. 10, de planetas y de los paquetes de quien la mira, no de los de otro profe; fallos posteriores a su entrada) }`. `wrongCount` es el total de esa pregunta (solo se guarda el total)

### Alumno

| Ruta | |
|---|---|
| `GET /api/groups/mine` | `{ groups: [{ id, name, color, teacher, joinedAt, waiting }], homework: [StudentHomework], pending }` (`waiting`: espera el visto bueno, y los mensajes escritos están encendidos) |
| `GET /api/groups/join/:code` | vista previa `{ group: { name, color, teacher, grade }, alreadyMember }` |
| `POST /api/groups/join` | `{ code }` → `{ group }` |
| `DELETE /api/groups/mine/:id` | salirse → `{ ok: true }` |

- `StudentHomework { id, groupId, groupName, title, packs, difficulty, questionCount, dueDay, overdue, closed, repeatable, status: 'pending'|'started'|'done', answered, attempts, bestCorrect, bestPct, total, canPlay, firstRewardPending }`,
  primero lo que falta (por fecha), después lo hecho (los últimos 20). Los cerrados sin hacer no salen. `answered` = contestadas
  del intento abierto (con uno terminado y otro a medias, `status` es 'done' y `answered` < `total`); sin intento abierto, `total`
  si está hecho y 0 si no. `pending` = los que faltan por hacer.
- `GET /join/:code` da los mismos errores que unirse, salvo `already_member`. Código sin 6 caracteres: 400 `validation`
  (`field: "code"`); se admite en minúsculas y con espacios o guiones. Demasiados fallos: 429 `rate_limited`.
- Errores al unirse: 404 `not_found` (no existe), 403 `locked` reason `join_closed`, 409 reasons `already_member`, `group_full`, `too_many_groups`, `teacher_account`.
- `GET /api/me` lleva `notices.homeworkPending` (número, igual que `pending`) para el aviso del menú.
- WebSocket, solo a los alumnos conectados del grupo: `{ t: 'homework_new', homeworkId, title, groupName }`.

### Partida

`POST /api/games { mode: 'homework', homeworkId, hold? }` → respuesta normal de partida. `game.homework = { id, title, groupName, attempt, answeredBefore, totalQuestions, rewarded, packs }`
(`packs` como en `HomeworkRow`: al alumno pueden no salirle los paquetes del profe en `/api/packs`);
`game.total` = preguntas que faltan en este tramo. Errores: 404 si no es de un grupo suyo; 409 `homework_closed`, `homework_done` (no repetible), `homework_gone` (solo quedan preguntas cuyo sonido ya no existe).
`summary.homework = { id, title, attempt, finished, rewarded, answered, correct, total, pct, bestPct, late, bonusCoins, repeatable }`
con los datos del intento COMPLETO (`pct` null si no se ha terminado; `repeatable` = se puede repetir ahora mismo). `summary.answers`
trae solo las de este tramo. Para dejarlos a medias se llama a `POST /api/games/current/abandon`: `summary.abandoned` y
`homework.finished: false`, y `rewards` trae lo acertado en el tramo. `summary.records` es null y `earnings` lleva además
`homeworkCoins` (solo en este modo). En los demás modos `game.homework` y `summary.homework` son null. Una respuesta `null` cuenta como «no lo sé» (fallo). Con una partida en marcha, el 409 `game_in_progress` lleva
`details.homeworkId` si es de deberes.

## 5. Cliente

- `#/mis-clases` (hub): profe → sus grupos y «Nueva clase»; alumno → sus deberes, sus clases y «Unirme con código».
- `#/mis-clases/unirse` y `#/mis-clases/unirse/:code` (alumno; con enlace y QR que comparte el profe; sin sesión pasa por entrar o registrarse y vuelve).
- `#/mis-clases/:id` (profe): pestañas Deberes · Alumnos · Seguimiento · Ajustes (`?ver=alumnos|seguimiento|ajustes`). `?alumno=<id>` abre la ficha.
- `#/mis-clases/:id/deberes/nuevo` (`?planeta=<id>` lo deja elegido) y `#/mis-clases/:id/deberes/:hid` (`?ver=preguntas`) (profe).
- «Partida en directo» abre `#/clase?nombre=<clase>`: el panel del modo clase sale con el nombre puesto.
- «Dibuja y adivina» abre `#/mis-clases/:id/dibuja` (profe; docs/DIBUJA.md §8): reparte la clase en mesas, las ve todas a la vez y manda en ellas, mira lo avisado y guarda sus listas de palabras. El número del botón son los avisos sin mirar; con el juego apagado solo sale si queda alguno. En Seguimiento, debajo del ajedrez: cuántos han jugado y qué palabras de clase salen menos, sin decir quién las falla.
- Entradas: Inicio (tarjeta «Deberes» para el alumno si pertenece a una clase; tarjeta «Mis clases» para el profe), «Modo
  clase» del profe, «Online» y «Unirse a una sala» (aviso para quien tenga un código de 6), y un punto con número en
  Inicio del menú si hay deberes sin hacer.
