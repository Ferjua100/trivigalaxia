# TriviGalaxia — API del servidor

Referencia exacta de lo que el servidor ofrece al cliente: REST bajo `/api` y WebSocket en `/ws`.
Los ejemplos JSON están copiados de respuestas reales de un servidor arrancado con el contenido
real (36 planetas) y se han vuelto a contrastar con un recorrido completo de principio a fin
(`tests/journey-kit.js`, el mismo que ejecutan los tests `tests/integration/journey-*.test.js`).

**Empieza por la [Guía rápida para el cliente](#guía-rápida-para-el-cliente)**: dice qué llamar y
en qué orden en cada pantalla. El resto del documento es la referencia de cada ruta y mensaje.

## Índice

| § | Sección | Rutas / mensajes |
|---|---|---|
| — | [Guía rápida para el cliente](#guía-rápida-para-el-cliente) | flujo de cada pantalla |
| 0 | [Convenciones](#0-convenciones) | formato, errores, objetos `rewards` y `wallet` |
| 1 | [Salud](#1-salud) | `GET /healthz` |
| 2 | [Cuentas](#2-cuentas-apiauth) | `/api/auth`: `available`, `register-options`, `register` (alumno o profe), `login`, `logout`, `recover` |
| 3 | [Jugador](#3-jugador-apime) | `/api/me` (+ avisos `notices`), `settings`, `grade`, `flags`, `password` |
| 4 | [Planetas](#4-planetas-apipacks) | `GET /api/packs`, `GET /api/packs/:id` |
| 5 | [Tienda](#5-tienda-apishop) | `GET /api/shop`, `POST /api/shop/buy` |
| 6 | [Inventario y cofres](#6-inventario-y-cofres-apiinventory) | `GET /api/inventory`, `equip`, `chests/:id/open` |
| 7 | [Recompensa diaria y ruleta](#7-recompensa-diaria-y-ruleta-apidaily) | `GET /api/daily`, `claim`, `wheel/spin` |
| 8 | [Misiones](#8-misiones-apimissions) | `GET /api/missions`, `:id/claim`, `claim-all` |
| 9 | [Logros](#9-logros-apiachievements) | `GET /api/achievements`, `seen` |
| 10 | [Partidas individuales](#10-partidas-individuales-apigames) | `/api/games`: crear, `current`, `next`, `answer`, `powerup`, `no-sound`, `finish`, `abandon`, `last`, `records`, `overview` |
| 11 | [Campaña (modo `adventure`)](#11-campaña-apiadventure) | `GET /api/adventure`, `GET /api/adventure/:packId` |
| 12 | [Repaso, reto diario y estadísticas](#12-repaso-reto-diario-y-estadísticas-apireview-apidaily-challenge-apistats) | `GET /api/review`, `GET /api/daily-challenge`, `GET /api/stats` |
| 13 | [Clasificaciones](#13-clasificaciones-apileaderboards) | `GET /api/leaderboards`, `GET /api/leaderboards/:type` |
| 14 | [Amigos](#14-amigos-apifriends) | `/api/friends`: lista, `search`, `requests` (enviar, aceptar, rechazar, cancelar), eliminar, bloquear (`/:userId/block`, `blocked`); aviso WS `friends_update` |
| 15 | [Perfil público](#15-perfil-público-apiprofileusername) | `GET /api/profile/:username` |
| 16 | [Paquetes de profe](#16-paquetes-de-profe-apicustom-packs) | `/api/custom-packs`: CRUD, preguntas, importar, exportar, duplicar y ponerlos en la tienda; `/api/custom-images` y `/img/foto/<id>`: fotos; `/api/custom-sounds` y `/snd/audio/<id>`: sonidos |
| 17 | [Zona de adultos](#17-zona-de-adultos-apiadults) | `/api/adults`: `status`, `unlock`, `lock`, `overview`, `settings`, `teacher`, `adult-password`, `accounts`, `accounts/new`, `accounts/delete`, `learning`, `export`, `recovery-code`, `password`, `delete-account`, `backup` (retiradas: `gate`, `pin`…, 410) |
| 18 | [Administración](#18-administración-apiadmin) | `GET /api/admin/stats` |
| 19 | [Juego online por REST](#19-juego-online-por-rest-apionline-apiclass-reports) | `GET /api/online`, `rooms/:code`, `history`, `presence`; `/api/class-reports` |
| 20 | [WebSocket](#20-websocket-ws) | `/ws` |
| 20.1 | [Protocolo base](#201-protocolo-base) | conexión, `hello`, `ping`/`pong`, `error`, cierres |
| 20.2 | [Juego online](#202-presencia-salas-emparejamiento-y-partida-online) | 20.2.1 ideas clave · 20.2.2 `session` · 20.2.3 instantánea `room` · 20.2.4 estados · 20.2.5 final de partida · 20.2.6 Batalla rápida · 20.2.7 sala privada · 20.2.8 modo clase · 20.2.9 contestar y emotes · 20.2.10 presencia · 20.2.11 salir y reconectar · 20.2.12 **referencia de todos los mensajes** · 20.2.13 errores · 20.2.14 REST `/api/online` · 20.2.15 REST `/api/class-reports` · 20.2.16 tiempos · 20.2.17 guía del cliente online |
| 21 | [Mis clases](#21-mis-clases-apigroups) | `/api/groups`: clases del profe, código y alumnos, deberes (`homework`), seguimiento (`progress`), y `mine` / `join` del alumno; aviso WS `homework_new` |
| 22 | [Panel del profe](#22-panel-del-profe-apiteacher) | `/api/teacher/control`: encender y apagar planetas, modos, dificultades y preguntas con sonido en todo el juego; `store-packs` (paquetes en la tienda) y `gifts` (monedas de premio); `control` en `/api/me`; avisos WS `control_changed` y `gift_new` |
| 23 | [Crucigramas](#23-crucigramas-apicrosswords) | `/api/crosswords`: resumen, mapas, `daily`, jugadas (`plays`: `word`, `help`, `secret`) y ayudas (`helps`, `helps/buy`) |
| 24 | [Guías](#24-guías-apiguides) | `GET /api/guides`, `choose`, `seen`; se compran por `/api/shop/buy` |
| 25 | [«El Gran Viaje»](#25-el-gran-viaje-apiboard-y-websocket) | `GET /api/board/options`; mensajes `bd_…` |
| 26 | [Modo torneo](#26-modo-torneo-apitournaments-y-websocket) | `GET /api/tournaments/options`, `mine`; mensajes `to_…` |
| 27 | [Clásicos](#27-clásicos-apiclassics-y-websocket) | `/api/classics`: `me`, `review`, `back`, `chess/…` (ajedrez); `GET /api/groups/:id/calc` y `/chess`; `/api/draw` («Dibuja y adivina»); mensajes `tb_…` |
| 28 | [Avisos de preguntas](#28-avisos-de-preguntas-apiquestion-reports-y-apiteacherquestions) | `POST /api/question-reports`; `/api/teacher/questions`: lista, editar, apagar, volver a la original y «Está bien» |
| 29 | [Torneo de ajedrez](#29-torneo-de-ajedrez-apichess-tournaments-y-websocket) | `/api/chess-tournaments`: `mine`, `group/:id`, ver, cambiar y borrar; mensajes `ct_…` |
| 30 | [Emotes](#30-emotes-apiemotes) | `GET /api/emotes`, `wheel`, `seen`; se compran por `/api/shop/buy`; mandarlos en una sala, §20.2.9 |
| 31 | [Mapa de juegos](#31-mapa-de-juegos-apigames-menu) | `/api/games-menu`: `favorites`, `visit` y `featured` («Hoy jugamos a esto», profe); aviso WS `games_featured` |
| 32 | [Multiplica Birds](#32-multiplica-birds-apibirds) | `/api/birds`: la partida guardada, las partidas que pagan, cofres, adornos y ayudas |

Nombres que cambian entre la interfaz y la API: el modo de mapa se llama **«Campaña»** de cara al
jugador y `adventure` en la API; la **«Partida rápida»** es el modo `classic`; la **«Batalla
rápida»** es el modo online `quick`.

---

## Guía rápida para el cliente

Lo mínimo para montar cada pantalla. Todas las llamadas son `fetch` al mismo origen con
`credentials: 'same-origin'` y cuerpo JSON; los detalles de cada ruta están en su sección.

### Reglas generales

- **El servidor manda.** El cliente nunca calcula premios, puntos ni si una respuesta es correcta:
  pinta lo que llega. La respuesta correcta solo viaja **después** de contestar.
- **Errores**: siempre `{ "error": { "code", "message", "details"? } }` (§0). `message` se puede
  enseñar tal cual. Reacciones globales: `401 unauthorized` → pantalla de entrada;
  `429 rate_limited` → esperar `details.retryAfterSeconds`; `403 adult_required` → pedir la contraseña de adultos.
- **Premios**: toda acción que da algo devuelve `rewards` (§0.2) y `wallet` (§0.3). Con `wallet` se
  refresca el marcador de monedas/gemas/nivel **sin otra petición**. Orden recomendado para animar
  `rewards`: monedas/XP → `levelUps` (cada uno con **su propio** premio dentro: monedas, gemas, comodines,
  cofres, objetos y planetas que **no** están sumados en los totales de arriba) → `achievements` →
  `missions` → `packs` / `items` / `chests` / `powerups`.
- **Identificadores**: en REST un jugador es `{ id, username, level, equipped, trophies, league }`
  (forma pública, la misma en amigos, clasificaciones y perfil). En las salas online cada asiento
  es un «jugador de sala» con `id` de asiento (`"p1"`), `name` y `userId` (`null` en invitados
  y cuentas borradas): no mezcles `id` de asiento con `id` de usuario.
- **Día de juego**: lo calcula el servidor (horario de Madrid). Usa `day`, `nextDayInMs` y
  `serverTime` de `GET /api/me` para cuentas atrás; no uses el reloj del dispositivo.

### A. Arranque

1. `GET /api/me` (o `GET /api/me?optional=1`). Si responde `401` (o `200` con `user: null`) →
   pantalla de entrada. Si responde `200` con `user` → pantalla principal.
2. Si `newDay` no es `null` (solo la primera petición de cada día), saluda con los días que ha venido
   (`newDay.streak`) y enseña lo que traiga `newDay.rewards`.
3. Con sesión, abre **un** WebSocket a `/ws` y déjalo abierto toda la visita: por él llegan las
   solicitudes de amistad (`friends_update`), las invitaciones a salas (`invite`) y la presencia.
   Tras `hello`, envía `session_get` por si hay una partida online a medias (§20.2.2).
4. Si `notices.soloGame` no es `null`, ofrece «Continuar partida» (`GET /api/games/current`).

### B. Entrar, registrarse, recuperar la cuenta (§2)

- Registro: `GET /api/auth/register-options` (¿se pueden crear cuentas de profe?) → `GET /api/auth/available?username=`
  mientras escribe (con retardo) → `POST /api/auth/register` `{ username, password, grade, avatar }` (cuenta de profe:
  además `teacher: true` y `adultPassword`, la contraseña de adultos de la instalación). La respuesta trae `user`,
  `newDay` y **`recoveryCode`**: enséñalo una sola vez y pide que lo apunten (no se puede volver a ver).
- Entrar: `POST /api/auth/login` `{ username, password }` → `user`, `newDay`.
- Recuperar: `POST /api/auth/recover` `{ username, recoveryCode, newPassword }` → sesión iniciada
  y un `recoveryCode` **nuevo** (el anterior deja de valer).
- Salir: `POST /api/auth/logout`. El servidor cierra también el WebSocket de esa sesión
  (cierre `4002 session_closed`).

### C. Pantalla principal

`GET /api/me` da todo: `user` (saldos, nivel, días que ha venido, lo equipado, planetas, comodines, ajustes) y
`notices`, los globos de aviso (§3):

| `notices.` | Globo en… | Pantalla |
|---|---|---|
| `dailyReward`, `wheel` | Recompensa diaria / ruleta | §7 |
| `chests` | Colección → cofres | §6 |
| `missions` | Misiones | §8 |
| `achievements` | Logros | §9 |
| `friendRequests` | Amigos | §14 |
| `dailyChallenge` | Reto diario | §12.2 |
| `review` | Repaso | §12.1 |
| `soloGame` | «Continuar partida» | §10 |
| `homeworkPending` | Deberes sin hacer | §21 |
| `messageAlerts` | Mis clases, para el profe: `{ n, help, waiting }`, quejas y peticiones de ayuda sin ver, cuántas son de ayuda y cuántos alumnos esperan el visto bueno (`docs/CRUCIGRAMAS.md` §12.4) | §21 |
| `levelNews` | «¡Novedad! El Camino de niveles» (no es un globo: se enseña una vez) | §3 |

Vuelve a pedir `GET /api/me` al regresar a la pantalla principal (es barata). `user.permissions`
`control` dice lo que el profe tiene apagado (§22): no lo enseñes como disponible. `user.permissions`
dice si puede jugar online (`online`: `all` / `private-only` / `off`) y cada cuántos minutos avisar
del descanso (`breakMinutes`; 0 = nunca; el aviso lo pinta el cliente).

### D. Jugar en solitario (§10)

1. Pantalla «Jugar»: `GET /api/games/overview` (partida a medias, reto diario, repaso pendiente,
   prueba del día, récords, comodines, últimas preferencias) y `GET /api/packs` (planetas, cuáles
   son suyos y cómo se consiguen los demás).
2. Crear: `POST /api/games` `{ mode, packIds, difficulty }` con `mode` = `classic` | `timeattack`
   | `survival` (y `adventure`, `daily`, `review`, abajo). Devuelve `game` y la primera `question`.
   Si ya hay una partida: `409 game_in_progress` → ofrecer continuarla o `POST /current/abandon`.
   `difficulty`: `1` Fácil, `2` Media, `3` Difícil, `4` **Experto** (decisión del dueño: preguntas para
   retarse más allá de 6.º, 20 s y ×2,5) o `"auto"`. Los valores salen de `DIFFICULTIES` / `DIFFICULTY_IDS`
   de `shared/constants.js`: no escribas la lista a mano.
3. Bucle: pinta `question` (cuenta atrás desde `question.remainingMs`) → el niño contesta →
   `POST /api/games/current/answer` `{ seq: question.seq, answer, advance: true, gameId: game.id }`
   (`answer` = índice 0–3, `true`/`false`, o `null` si se acabó el tiempo; `gameId` es opcional
   pero recomendado: protege de que una petición rezagada de otra partida se aplique a esta). La respuesta trae `result`
   (`correct`, `correctAnswer`, `explanation`, `points`) y, con `advance: true`, ya la siguiente
   `question`. Sin `advance`, pide la siguiente con `POST /current/next` cuando acabe la animación.
4. Comodines: `POST /api/games/current/powerup` `{ seq, powerup }` (§10.6).
5. Fin: cuando la respuesta trae `finished: true` llegan `summary`, `rewards` y `wallet`.
   Contrarreloj y Supervivencia se pueden cerrar antes con `POST /current/finish` (cobrando).
   La **Escalera estelar** (`mode: "ladder"`) se juega distinto (sin reloj, confirmar, plantarse, comodines propios): §10.9.
6. Al recargar la página: `GET /api/games/current`; si `game` no es `null`, reanuda según `game.phase`.

### E. Campaña (§11)

`GET /api/adventure` (mapa: planetas, estrellas, `nextLevel`) → `GET /api/adventure/:packId`
(los 10 niveles) → `POST /api/games` `{ mode: "adventure", packId, level }` y el mismo bucle del
apartado D. El resumen trae `summary.stars` y `summary.adventure` (`passed`, `newStars`,
`nextLevelUnlocked`…). El nivel 10 es el jefe (12 preguntas, 3 vidas).

### F. Reto diario y repaso (§12)

- Reto diario: `GET /api/daily-challenge` (`canPlay`, mi puntuación, cuándo cambia) →
  `POST /api/games` `{ mode: "daily" }` (una vez al día; sin comodines) → clasificación en
  `GET /api/leaderboards/daily`.
- Repaso: `GET /api/review` (`pending`, `canPlay`) → `POST /api/games` `{ mode: "review" }`. Una
  pregunta sale de la lista al acertarla **dos veces seguidas** en repaso.

### G. Tienda, colección y cofres (§5, §6)

- Tienda: `GET /api/shop` (todo el catálogo con `state`, `price`, `canAfford`, `howTo`, y la
  oferta del día) → `POST /api/shop/buy` `{ kind: "pack"|"avatar"|"frame"|"theme"|"title"|"powerup"|"chest"|"guide"|"emote", id, qty? }`
  → `purchase`, `rewards`, `wallet`.
- Colección: `GET /api/inventory` → `POST /api/inventory/equip` `{ kind, id }`.
- Cofres: `inventory.chests[]` → `POST /api/inventory/chests/:id/open` → `contents` (para la
  animación, en orden), `rewards` y `wallet`.

### H. Recompensa diaria, ruleta, misiones y logros (§7–§9)

- `GET /api/daily` (calendario de 7 días y los 8 sectores de la ruleta) → `POST /api/daily/claim`
  → `POST /api/daily/wheel/spin` (devuelve `index` del sector donde debe pararse la animación).
- `GET /api/missions` (3 diarias + 3 semanales con `progress`/`target`/`claimable`) →
  `POST /api/missions/:id/claim` o `POST /api/missions/claim-all`. Al reclamar las 3 diarias llega
  un cofre de madera (`bonus: true`). Las misiones que se completan jugando llegan además en
  `rewards.missions` de la partida, para avisar en el momento.
- `GET /api/achievements` (68 logros con niveles y progreso; `isNew` en los recién conseguidos)
  → `POST /api/achievements/seen` al cerrar la pantalla. Los logros se **pagan solos** al
  conseguirlos: llegan en `rewards.achievements` de la acción que los provoca.

### I. Amigos, perfil y clasificaciones (§13–§15)

- `GET /api/friends` (amigos con `online`, solicitudes recibidas y enviadas) ·
  `GET /api/friends/search?q=` · `POST /api/friends/requests` `{ username }` ·
  `POST /api/friends/requests/:userId/accept` | `/reject` · `DELETE /api/friends/requests/:userId`
  (cancelar la mía) · `DELETE /api/friends/:userId` · bloquear: `POST`/`DELETE /api/friends/:userId/block`,
  `GET /api/friends/blocked`.
- Por el WebSocket llega `friends_update` cuando alguien me envía o me acepta una solicitud:
  vuelve a pedir `GET /api/friends` y `GET /api/me` (el de `"request"`, como mucho uno al día por jugador).
- `GET /api/profile/:username` (perfil público, con `relation` para pintar el botón adecuado).
- `GET /api/leaderboards` (resumen de las cuatro) · `GET /api/leaderboards/:type?scope=global|friends`
  con `type` = `xp` | `weekly` | `trophies` | `daily`: top 50 en `entries` y siempre `me`.

### J. Online (§19, §20)

1. `GET /api/online`: permisos (`canQuick`, `canRooms`, `canClass`), trofeos y liga, opciones para configurar
   una sala y los planetas y paquetes propios que puede usar (`classPacks`: los del modo clase, solo cuenta de profe).
2. **Batalla rápida** (solo personas, sin bots): WS `queue_join` → `queue` (`waiting`; `startsAt: null` mientras
   buscas solo, sin límite) → `queue` (`matched`) → instantáneas `room`.
3. **Sala privada**: WS `room_create` `{ mode: "private", config }` → compartir `room.code` o
   `invite_send` a un amigo conectado → los demás `room_join` + `room_ready` → `room_start`.
4. **Modo clase** (profesor, **solo con cuenta de profe**: `user.isTeacher`, se activa en la zona de adultos con
   `PATCH /api/adults/teacher`; si no, `403 teacher_required`): WS `room_create` `{ mode: "class", config }`; los alumnos entran con
   el código, con cuenta o como **invitados** (`GET /api/online/rooms/:code` para validar el código
   sin sesión, WebSocket a `/ws?guest=1`, `room_join` con `code` y `name`). Al terminar,
   `you.reportId` → `GET /api/class-reports/:id` (y `/csv`).
5. Durante la partida solo hay que pintar la última instantánea `room` y enviar `answer`
   (§20.2.17 lo explica paso a paso, con relojes y reconexión).

### K. Paquetes de profe (§16)

`GET /api/custom-packs` → `POST /api/custom-packs` `{ name, description?, emoji? }` →
`POST /api/custom-packs/:id/questions` (o importar un JSON/CSV) hasta tener 5 o más (`playable`).
Solo los crean los profes (`canEdit`). Con 10 preguntas o más se ponen en la tienda: `PUT /api/custom-packs/:id/store` `{ on, price }`.
Los alumnos los ven en `GET /api/shop` → `teacherPacks`, los compran con `POST /api/shop/buy` `{ kind: "pack", id: "custom:<n>" }` y los
juegan con ese mismo id en `packIds`: Partida rápida, Contrarreloj, Supervivencia y Repaso (§10), y salas privadas
(`GET /api/online` → `customPacks`). `GET /api/packs` → `teacherPacks` dice cuáles tiene y cuáles están apagados.

### L. Zona de adultos (§17)

`GET /api/adults/status` → si `configured` es `false`, enseñar «Falta configurar la contraseña de adultos en el
servidor» (la pone quien gestiona el servidor en `ADULT_PASSWORD`); si hay `lockedUntil`, la cuenta atrás; si no,
pedir la **contraseña de adultos de la instalación** → `POST /api/adults/unlock` `{ password }` → `adultToken`
(10 minutos; guárdalo **solo en memoria**) que se envía en la cabecera `X-Adult-Token` a `overview`, `settings`,
`teacher` (cuenta de profe), `adult-password` (cambiarla para todos), `accounts`, `accounts/:id/password`, `accounts/new` y
`accounts/delete` (pestaña «Cuentas»), `learning`, `export`, `recovery-code`, `password` y `delete-account`.
Cambiar `onlinePermission` se aplica al instante también a lo que el jugador tenga abierto (sale de
la cola o de la sala y recibe un `session` nuevo por el WebSocket).

### M. Ajustes (§3)

`PATCH /api/me/settings` (sonido, accesibilidad, preferencias), `PATCH /api/me/grade`,
`POST /api/me/flags` (tutoriales vistos), `POST /api/me/password` (cierra las demás sesiones y
sus WebSockets).

---

## 0. Convenciones

<!-- área: base -->

- **Base**: mismo origen que la página. Todo va en JSON (`Content-Type: application/json`), UTF-8.
  Cuerpo máximo 100 kB.
- **Sesión**: cookie `tg_session` (`HttpOnly`, `SameSite=Lax`, 30 días deslizantes). El cliente no
  la lee ni la envía a mano: basta con `fetch(url, { credentials: 'same-origin' })`.
- **Éxito**: `200` con un objeto JSON. **Error**: `4xx/5xx` con

  ```json
  {"error":{"code":"validation","message":"«curso» debe ser entre 1 y 6.","details":{"field":"grade"}}}
  ```

  `message` está en español y se puede enseñar tal cual a un niño. `details` es opcional
  (`field` = dato que falla; `retryAfterSeconds` en `rate_limited`).
- **Fechas**: ISO 8601 UTC (`"2026-12-20T15:30:12.362Z"`). **Día de juego**: `"YYYY-MM-DD"` en
  horario de Madrid, calculado por el servidor. **Semana**: `"YYYY-Www"` (lunes a domingo).
- Las respuestas de `/api` llevan `Cache-Control: no-store`.
- Las peticiones que modifican (POST/PUT/PATCH/DELETE) deben venir del mismo origen (cabecera
  `Origin`); si no, `403 forbidden`.

### 0.1 Códigos de error comunes

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | dato que falta o no es válido (`details.field`), JSON mal formado, URL mal codificada o cuerpo comprimido roto |
| 400 | `not_enough_coins` / `not_enough_gems` | saldo insuficiente |
| 401 | `unauthorized` | hace falta sesión (o ha caducado) → ir a la pantalla de entrada |
| 401 | `invalid_credentials` / `invalid_recovery` | apodo/contraseña o apodo/código incorrectos |
| 403 | `forbidden` | no permitido (otro origen, zona de administradores...) |
| 403 | `teacher_required` | es cosa de profes: hace falta una cuenta de profe (§16, §21, §22) |
| 403 | `locked` | todavía no desbloqueado; o apagado por el profe, con `details.reason` `mode_off`, `difficulty_off` o `pack_off` (§22) |
| 404 | `not_found` | no existe (también rutas de `/api` desconocidas y rutas de archivos no permitidas, como `..` en `/shared`) |
| 409 | `conflict` | choca con el estado actual (apodo ocupado, ya no se puede...) |
| 409 | `already_owned` | ya lo tienes |
| 409 | `client_outdated` | la pestaña es de una versión anterior y no sabe enseñar esas preguntas (`details.reason` igual): pedir que recargue (§0.5 a §0.8) |
| 410 | `gone` | ruta retirada (las del antiguo PIN de la zona de adultos, §17: `details.reason: "adult_pin_removed"`) |
| 413 | `payload_too_large` | cuerpo mayor de 100 kB |
| 429 | `rate_limited` | demasiadas peticiones; cabecera `Retry-After` (segundos) y `details.retryAfterSeconds` |
| 500 | `internal` | fallo inesperado (nunca incluye detalles técnicos) |

Ejemplos reales:

```json
{"error":{"code":"unauthorized","message":"Tienes que entrar con tu cuenta."}}
{"error":{"code":"not_found","message":"Esa dirección de la API no existe."}}
{"error":{"code":"forbidden","message":"Esta petición viene de otro sitio y no está permitida."}}
{"error":{"code":"validation","message":"No hemos entendido los datos enviados."}}
{"error":{"code":"rate_limited","message":"Demasiados intentos. Espera unos minutos y vuelve a probar.","details":{"retryAfterSeconds":600}}}
```

Límites de frecuencia generales: 300 peticiones/min por usuario para las peticiones con sesión, y
3000/min por IP para las que llegan sin sesión (las de un jugador con sesión no gastan el cupo de su
IP: un colegio entero puede jugar detrás de una sola IP). Los específicos se indican en cada ruta.

### 0.2 El objeto `rewards`

Toda acción que da premios devuelve un objeto `rewards` con **siempre** estas claves:

```json
{"coins":10,"gems":0,"xp":260,
 "levelUps":[{"level":2,"rewards":{"coins":50,"gems":1,"powerups":{},"chests":[],"items":[{"kind":"frame","id":"fugaz"}],"packs":[]}},
             {"level":3,"rewards":{"coins":50,"gems":1,"powerups":{},"chests":[],"items":[{"kind":"title","id":"curioso"}],"packs":[]}}],
 "powerups":{"fifty":1},
 "chests":["wood"],
 "items":[],
 "packs":[],
 "achievements":[],
 "missions":[]}
```

| Clave | Significado |
|---|---|
| `coins`, `gems`, `xp` | cantidades ganadas directamente |
| `levelUps` | una entrada por nivel subido, con el premio **de ese nivel** (`coins`, `gems`, `powerups`, `chests`, `items`, `packs`: siempre las seis claves). Es justo lo que dice la tabla del Camino de niveles (`levelReward(level, { packs })` de `shared/levels.js`, `docs/NIVELES.md` §4.9), menos los objetos y planetas que ya tuviera. No está sumado en los totales de arriba: se anima aparte. Lo que salte de rebote (el logro «Nuevo mundo» por el planeta del nivel, con sus monedas) va en los totales y en `achievements`, no aquí. El rango no viaja: es `rankUpAt(level)` |
| `powerups` | comodines ganados `{ id: cantidad }` (ids de `POWERUPS`) |
| `chests` | **tipos** de cofre ganados (`wood`/`silver`/`gold`), uno por cofre; quedan pendientes de abrir |
| `items` | cosméticos nuevos `{ kind: 'avatar'\|'frame'\|'theme'\|'title', id }` |
| `packs` | ids de planetas recién conseguidos |
| `achievements` | logros conseguidos `{ id, name, icon, tier }` (ver §9) |
| `missions` | misiones completadas `{ id, ... }` (ver §8) |
| `guides` | solo aparece si ha conseguido alguno: `["olmo"]` (§24). Una respuesta guardada puede repetirlo: lo que falta por celebrar lo dice `notices.guides` |
| `emotes` | igual, con los emotes: `["risa"]` (§30). Lo que falta por celebrar lo dice `notices.emotes` |
| `coinsCapped` | solo aparece (`true`) si el tope diario de monedas por partidas recortó el premio |

### 0.3 El objeto `wallet`

Las respuestas con `rewards` van acompañadas de `wallet`, los saldos y el nivel **ya
actualizados** (incluye lo de `levelUps`), para refrescar el marcador sin otra petición:

```json
{"coins":260,"gems":7,"xp":260,"level":3,"xpInLevel":100,"xpToNext":140,"trophies":0}
```

### 0.4 Imágenes de una pregunta

Donde haya una pregunta (partida individual, sala, resumen, informe, deberes, «lo que más falla», editor de paquetes) van siempre
dos campos más junto a `q` y las opciones (contrato: [`docs/IMAGENES.md`](IMAGENES.md)). Los ejemplos JSON de este documento no los repiten.

```json
"image": {"src":"/img/q/0f3a9c1b2d4e.svg","alt":"Tres franjas verticales: verde, blanca y roja","w":640,"h":427},
"optionImages": [{"src":"/img/q/7be1….svg","w":640,"h":640}, …4, en el mismo orden que las opciones]
```

- `null` si la pregunta no lleva imagen o sus opciones son de texto. Lo guardado antes de que hubiera imágenes también da `null`.
- Si el dibujo o la foto ya no existe, `src`, `w` y `h` son `null`: enseña el `alt` o el texto de la opción. Se contesta igual.
- `src` no lleva el nombre de lo que se ve: es un código. La referencia (`bandera:it`) solo la recibe el profe en su editor (§16).

### 0.5 Unir, ordenar y escribir

Contrato: [`docs/FORMATOS.md`](FORMATOS.md). Son tres valores más de `t`: `match`, `order` y `write`. Llevan `options: null` y `optionImages: null`,
y además estos campos (los tipos de siempre no los llevan). Reglas, textos y límites, en `shared/formats.js` (`answerText`, `timeFactor`, `FORMAT_NAMES`…).

| `t` | Campos propios | `answer` y `correctAnswer` (posiciones tal como se han servido) |
|---|---|---|
| `match` | `left`, `right`: `[{ text, image }]`, 3 o 4 por columna, cada una barajada aparte | un hueco por tarjeta de `left`: la posición de su pareja en `right`, o `null` sin unir. Sin repetir |
| `order` | `items`: `[{ text, image }]`, de 3 a 5, nunca ya en orden; `ends`: `["Menor","Mayor"]` o `null` | un hueco por puesto: la posición en `items` de la que va ahí. Los `null`, solo al final. Sin repetir |
| `write` | `kind`: `number` o `text`; `unit` (se pinta al lado) o `null`; `maxLength`: 12 o 30 | texto de 1 a 40 caracteres; `correctAnswer`, la respuesta escrita bien y sin la unidad |

`image` de una tarjeta es `{ src, w, h }` o `null`; si el dibujo ya no existe, `src` es `null` y se enseña `text`. `null`, una lista entera de `null` o
solo espacios = sin contestar (`timedOut: true`, `answer: null`). Al agotarse el tiempo, manda lo que haya hecho.

**Solo se sirven a quien los pide**: `formats: 1` en `POST /api/games` y en la vista previa de deberes, y `?formats=1` en `GET /api/games/current`.
Sin eso, las preguntas son de las de siempre, y si la partida ya lleva alguna (deberes, reto diario, a medias, repaso donde solo queden de estas):

```json
{"error":{"code":"client_outdated","message":"Hay una versión nueva del juego. Recarga la página para seguir jugando.","details":{"reason":"client_outdated"}}}
```

Ejemplos reales de una partida (`question` → cuerpo de `POST /api/games/current/answer` → `result`):

```json
// Unir: dos de las cuatro parejas bien
{"seq":1,"number":1,"id":"animales-1-201","packId":"animales","d":1,"t":"match","q":"Une cada animal con lo que nos da","options":null,"image":null,"optionImages":null,
 "left":[{"text":"Oveja","image":{"src":"/img/q/4c69797f09e8.svg","w":320,"h":320}},{"text":"Gallina","image":{"src":"/img/q/f4c1bfe78fa1.svg","w":320,"h":320}},{"text":"Abeja","image":{"src":"/img/q/3840d9bee07a.svg","w":320,"h":320}},{"text":"Vaca","image":{"src":"/img/q/5e5932ba62c7.svg","w":320,"h":320}}],
 "right":[{"text":"Leche","image":null},{"text":"Miel","image":null},{"text":"Huevos","image":null},{"text":"Lana","image":null}],
 "timeLimitMs":50000,"remainingMs":49999,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false}
{"seq":1,"answer":[1,2,3,0]}
{"seq":1,"number":1,"questionId":"animales-1-201","answer":[1,2,3,0],"correct":false,"share":0.5,"near":false,"timedOut":false,"retry":false,"correctAnswer":[3,2,1,0],"explanation":"La gallina pone huevos, la vaca da leche, la abeja hace miel y la oveja nos da su lana.","points":50,"ms":8,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false}

// Ordenar
{"seq":1,"number":1,"id":"mates-1-211","packId":"mates","d":1,"t":"order","q":"Ordena de menor a mayor","options":null,"image":null,"optionImages":null,
 "items":[{"text":"53","image":null},{"text":"35","image":null},{"text":"21","image":null},{"text":"12","image":null}],"ends":["Menor","Mayor"],
 "timeLimitMs":50000,"remainingMs":50000,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false}
{"seq":1,"answer":[3,2,1,0]}
{"seq":1,"number":1,"questionId":"mates-1-211","answer":[3,2,1,0],"correct":true,"share":1,"near":false,"timedOut":false,"retry":false,"correctAnswer":[3,2,1,0],"explanation":"Mira primero las decenas: 1, 2, 3 y 5. Así, 12, 21, 35 y 53.","points":150,"ms":3,"streak":1,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false}

// Escribir (con 5 letras o más, fallar por una sola daría "near": true: «¡Casi!»)
{"seq":1,"number":1,"id":"ingles-2-221","packId":"ingles","d":2,"t":"write","q":"Escribe en inglés el nombre de este animal","options":null,"image":{"src":"/img/q/cfcf41d6edc9.svg","alt":"Un animal con collar","w":320,"h":320},"optionImages":null,
 "kind":"text","unit":null,"maxLength":30,"timeLimitMs":30000,"remainingMs":30000,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false}
{"seq":1,"answer":"dogg"}
{"seq":1,"number":1,"questionId":"ingles-2-221","answer":"dogg","correct":false,"share":0,"near":false,"timedOut":false,"retry":false,"correctAnswer":"dog","explanation":"Perro se dice «dog». Un cachorro es «puppy».","points":0,"ms":3,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false}
```

- **Solo es acierto si está todo bien.** Con parte bien al unir u ordenar, `points` = base × dificultad × `share` (el doble con «Doble»), sin rapidez ni racha.
- **Tiempo**: ×2,5 al unir, ×2 al ordenar y ×1,5 al escribir; ya viene en `timeLimitMs`. En Contrarreloj no salen.
- **Escudo**: el primer fallo llega con `retry: true`, `share: null` y `near: false`: no se dice qué estaba bien.
- `lastQuestion` y `summary.answers` llevan los mismos campos, en el mismo orden en que se sirvieron: `answerText(respuesta, respuesta.answer)` da el texto.

### 0.6 Preguntas con sonido

Contrato: [`docs/SONIDO.md`](SONIDO.md); reglas y límites, en `/shared/sounds.js`. Cualquier pregunta, del tipo que sea, puede llevar un sonido.
Donde va `image` (§0.4) va también **`sound`**, y qué se oye (**`say`**) llega solo cuando ya se ha corregido:

```json
"sound": {"src":"/snd/q/30fd204f64b836debd41.mp3","ms":4000}      // antes y después de contestar
"say": "Una vaca que muge"                                         // solo ya corregida, y solo si lleva sonido
```

- `sound` es `null` si no lleva (lo guardado de antes, también). Si el sonido ya no existe, `{"src":null,"ms":0}`: se contesta igual.
- `src` es un código: no dice qué suena. La referencia (`grabacion:vaca`) solo la recibe el profe en su editor (§16).
- `ms` es lo que dura. El servidor espera `ms` + 1500 antes de poner en marcha el reloj: es **`leadMs`** (en solitario, §10.2; online, §20.2.3).
  Contestar antes de que acabe vale: cuenta como la máxima rapidez (`ms: 0`).

**Quién las recibe.** El cliente declara `sounds` en los mismos sitios que `formats`: `POST /api/games`, `GET /api/games/current?formats=1&sounds=1` y
`/ws?formats=1&sounds=1`.

| Valor | Qué dice | Qué pasa |
|---|---|---|
| `1` | sabe reproducirlas y el jugador las quiere | pueden salir |
| `0` | sabe, pero no las quiere (`settings.questionSounds: false`) | no salen; en clase y en deberes, sí |
| sin mandar | pestaña de una versión anterior | no salen; si la partida ya lleva alguna, `409 client_outdated` (§0.5) |

El ajuste `questionSounds` (§3) lo mira también el servidor: con `false` no salen aunque llegue `sounds: 1`. Con el interruptor del profe apagado (§22)
no salen para nadie. **Nunca** salen en Contrarreloj, Reto diario ni jefes de Campaña. Como mucho 2 de cada 10 (sin tope en los paquetes de profe).

**Direcciones** (fuera de `/api`, sin sesión): `/snd/q/<código>.mp3`, sonidos del juego, con `Cache-Control: public, max-age=31536000, immutable`; y
`/snd/audio/<id>`, sonidos de los profes (§16), WAV con `private, max-age=2592000, immutable`. Los dos admiten `Range`, que Safari exige.

### 0.7 Tocar el mapa

Contrato: [`docs/MAPAS.md`](MAPAS.md); reglas, en `shared/formats.js` y `shared/maps.js`. Es otro valor de `t`: **`tap`**. Lleva `options`, `image` y
`optionImages` a `null`, y donde va `image` (§0.4) va también **`map`** (`null` en las demás preguntas y en lo guardado de antes):

```json
"map": {"src":"/maps/e744c6643338.json","w":640,"h":520,"pin":null}      // pin: {"x":44,"y":160,"look":"e"} si lleva chincheta
```

- `src` es el archivo del mapa: el dibujo y sus zonas **numeradas, sin nombres**. Está fuera de `/api`; se pide sin sesión y va con
  `Cache-Control: public, max-age=31536000, immutable`. `src: null` = ese mapa ya no existe: la pregunta se puede dejar pasar.
- `answer` es el **número de una zona** de ese mapa, o `null` sin contestar. Cualquier otra cosa (un texto, un decimal, una lista, un número que no está): `400 validation`.
- `correctAnswer` es **siempre una lista** (puede valer más de una zona). `share` es 0 o 1; `near`, siempre `false`.
- Los nombres llegan solo al corregir, en **`texts`**: las que valían y la que se ha tocado. `answerText({ ...pregunta, names: texts }, respuesta)` da el texto.
  Con el escudo y otra oportunidad (`retry: true`) no viajan.
- Tiempo ×1,5. El 50/50 da `400 validation` y no se gasta. No salen en Contrarreloj ni en la Escalera estelar.
- En una partida solo de planetas de mapas, la mitad son de tocar; en las demás entran en el tope de los formatos nuevos (3 de cada 10).

**Solo se sirven con `formats: 2`** (en los mismos sitios que `formats: 1`, §0.5). Con `1` salen unir, ordenar y escribir, pero no estas; si la partida ya
lleva alguna, `409 client_outdated`. En los paquetes de profe se pueden poner (§16); en una partida solo con paquetes de profe no hay tope: sale lo que haya.

Ejemplo real (`question` → cuerpo de `answer` → `result`):

```json
{"seq":1,"number":1,"id":"mapas-1-401","packId":"mapas","d":1,"t":"tap","q":"Toca Galicia.","options":null,"image":null,"optionImages":null,"map":{"src":"/maps/e744c6643338.json","w":640,"h":520,"pin":null},"sound":null,"leadMs":0,"timeLimitMs":37500,"remainingMs":37499,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false,"canSkipSound":false}
{"seq":1,"answer":3}
{"seq":1,"number":1,"questionId":"mapas-1-401","answer":3,"correct":false,"share":0,"near":false,"timedOut":false,"retry":false,"correctAnswer":[1],"explanation":"Galicia está en la esquina de arriba a la izquierda: al noroeste.","texts":{"1":"Galicia","3":"Cantabria"},"points":0,"ms":71,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false}
```

### 0.8 Poner el reloj y pagar

Contrato: [`docs/HACER.md`](HACER.md); reglas, en `shared/hands.js`. Son dos valores más de `t`: **`clock`** (mover las agujas o las cifras) y **`pay`** (pagar o dar el
cambio con monedas y billetes). Llevan `options`, `optionImages` y `map` a `null`, y el campo **`hands`**, que las demás preguntas no llevan:

```json
"hands": {"face":"numeros","step":5,"from":0,"say":"place"}                      // clock: esfera, salto, posición de salida y qué se dice a quien no lo ve
"hands": {"purse":[[200,2],[100,2],[50,1],[20,3],[10,2]],"total":true}           // pay: [céntimos, cuántas hay], y si se enseña la suma
```

| | `clock` | `pay` |
|---|---|---|
| `answer` | un entero: minutos desde las 12, múltiplo de `step`; de 0 a 719, o a 1439 si `face` es `digital24` | las piezas puestas, en céntimos y en cualquier orden: `[200,100,20,20]` |
| sin contestar | `null` | `null` o `[]` |
| `correctAnswer` | **siempre una lista** de posiciones (puede valer más de una) | **un ejemplo**: vale cualquier combinación que cumpla lo pedido. No lo compares con la respuesta: mira `correct` |
| tiempo | ×2,5 | ×3 |

- Cualquier otra cosa (texto, decimal, una hora entre dos marcas, una pieza que no está o no queda en el monedero, más de 24): `400 validation`, sin gastar la respuesta.
- `share` es 0 o 1; `near`, siempre `false`. La respuesta de `pay` vuelve ordenada de mayor a menor.
- Lo que hace falta para explicar el fallo llega solo al corregir, en **`texts`** (un objeto con `t`): `handsVerdict(texts, respuesta)` da las frases. Con el escudo y otra
  oportunidad (`retry: true`) no viaja. En lo que ve el profe (vista previa, deberes, informe, ficha) lo mismo se llama **`solution`**. `answerText(pregunta, respuesta)` da el texto.
- El 50/50 da `400 validation` y no se gasta. No salen en Contrarreloj, en la Escalera estelar ni en los minijuegos de El Gran Viaje. En una partida solo de `relojes` y `dinero`, 4 de cada
  10 son de estas; en las demás entran en el tope de los formatos nuevos (3 de cada 10).

**Solo se sirven con `formats: 3`** (en los mismos sitios que `formats: 1`, §0.5). Con `2` salen todas las demás, pero no estas; si la partida ya lleva alguna,
`409 client_outdated`. En los paquetes de profe se pueden poner (§16), escritas de forma más cómoda («16:35», «3,40»).

Ejemplos reales (`question` → cuerpo de `answer` → `result`), con las preguntas de muestra de Planeta Tictac y Planeta Hucha:

```json
{"seq":2,"number":2,"id":"relojes-2-502","packId":"relojes","d":2,"t":"clock","q":"Son las 3:40. Pon la hora que será dentro de 50 minutos.","options":null,"image":null,"optionImages":null,"map":null,"hands":{"face":"numeros","step":5,"from":220,"say":"time"},"sound":null,"leadMs":0,"timeLimitMs":50000,"remainingMs":50000,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false,"canSkipSound":false}
{"seq":2,"answer":265}
{"seq":2,"number":2,"questionId":"relojes-2-502","answer":265,"correct":false,"share":0,"near":false,"timedOut":false,"retry":false,"correctAnswer":[270],"explanation":"Con 20 minutos llegas a las 4:00. De los 50, todavía te quedan 30.","texts":{"t":"clock","face":"numeros","right":[270],"base":220,"shift":50},"points":0,"ms":10,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false}
{"seq":4,"number":4,"id":"dinero-2-502","packId":"dinero","d":2,"t":"pay","q":"Paga 1 € con cinco monedas iguales.","options":null,"image":null,"optionImages":null,"map":null,"hands":{"purse":[[50,2],[20,6],[10,6]],"total":true},"sound":null,"leadMs":0,"timeLimitMs":60000,"remainingMs":59999,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false,"canSkipSound":false}
{"seq":4,"answer":[50]}
{"seq":4,"number":4,"questionId":"dinero-2-502","answer":[50],"correct":false,"share":0,"near":false,"timedOut":false,"retry":false,"correctAnswer":[20,20,20,20,20],"explanation":"1 € son 100 céntimos. Repártelos entre cinco y sabrás cuánto vale cada moneda.","texts":{"t":"pay","amount":100,"way":[20,20,20,20,20],"pieces":5,"same":true},"points":0,"ms":3,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false}
```

---

## 1. Salud

<!-- área: base -->

### `GET /healthz`

Sin autenticación. Para el balanceador o el contenedor.

```json
{"ok":true,"name":"trivigalaxia","uptimeSeconds":1,"packs":22,"time":"2026-12-20T15:30:12.286Z",
 "privacy":{"controller":"CEIP Las Acacias","contact":"privacidad@acacias.example"}}
```

`packs` = planetas cargados correctamente.

`privacy`: responsable de los datos y contacto de privacidad, tal como los configura quien aloja el
juego (variables `PRIVACY_CONTROLLER` y `PRIVACY_CONTACT`). Texto en una línea de hasta 200
caracteres; cada uno vale `null` si no está configurado. La página de privacidad del cliente los
enseña («Responsable de los datos: … Contacto: …»); si faltan, enseña una frase neutra.

---

## 2. Cuentas (`/api/auth`)

<!-- área: base -->

Apodo: 3–16 caracteres, letras (con tildes y ñ), números y `_`; sin palabras malsonantes ni burlas
(el filtro de nombres es más estricto que el de los textos: lee disfraces como «Kbron» o «Kulo» y veta
insultos de patio como «gordo», «asqueroso» o «pringado», también pegados a un nombre) y sin frases que harían daño, darían un susto o darían un teléfono, como «TeOdioVera» o
«MandameFotosYa» (`server/lib/names.js`; solo al crear la cuenta, no en las que ya existen); único sin
distinguir mayúsculas ni tildes. Contraseña: 6–64 caracteres. Sin correo electrónico. Los apodos de
`ADMIN_USERS` (§18) que todavía no tienen cuenta están reservados: salen como `taken` y el registro da `409`.

### `GET /api/auth/available?username=<apodo>`

¿Se puede usar este apodo? Siempre `200`. Límite: 600/min por IP (una clase entera creando su cuenta sale por la misma, y se pregunta mientras se escribe).

```json
{"available":true}
{"available":false,"reason":"invalid","message":"El apodo debe tener entre 3 y 16 letras o números, sin espacios."}
{"available":false,"reason":"bad_word","message":"Ese apodo no vale. ¡Elige otro más simpático!"}
{"available":false,"reason":"taken","message":"Ese apodo ya lo tiene otro jugador. ¡Prueba con otro!"}
```

Errores: `400 validation` si falta `username`.

### `GET /api/auth/register-options`

Lo que el asistente de registro necesita saber del servidor. Sin sesión. Siempre `200`.

```json
{"teacher":{"available":true}}
{"teacher":{"available":false}}
```

`teacher.available`: si se pueden crear **cuentas de profe** al registrarse, es decir, si el servidor tiene
contraseña de adultos (`ADULT_PASSWORD` o una ya guardada, §17). Con `false`, el cliente explica que falta
configurarla y solo deja crear cuentas de alumno.

### `POST /api/auth/register`

Crea la cuenta e inicia sesión (envía la cookie). Límite: 60/h por IP.

Cuerpo (alumno):

```json
{"username":"Luna_7","password":"secreto123","grade":3,"avatar":"michi"}
```

Cuerpo (**cuenta de profe**, decisión del dueño):

```json
{"username":"ProfeLuna","password":"secreto123","grade":3,"avatar":"michi","teacher":true,"adultPassword":"<contraseña de adultos del juego>"}
```

| Campo | Tipo | Notas |
|---|---|---|
| `username` | texto | ver reglas arriba |
| `password` | texto | 6–64 caracteres |
| `grade` | entero 1–6 | curso de primaria |
| `avatar` | texto, opcional | uno de los avatares iniciales (los de `obtain: free` en `shared/catalog.js`: `lumi`, `bolt`, `michi`, `pompa`, `coco`, `zip`); por defecto `lumi` |
| `teacher` | booleano, opcional | `true` = «Es una cuenta de profe». Tiene que ser el booleano `true` (`"true"` o `1` dan `400`, `details.field: "teacher"`). Sin él (o `false`), cuenta de alumno |
| `adultPassword` | texto | **obligatorio con `teacher: true`** (y se ignora sin él): la contraseña de adultos de la instalación (§17). Los espacios de los extremos no cuentan |

Con `teacher: true` el servidor comprueba, por este orden: que haya contraseña de adultos en el servidor
(`409 conflict`, `adult_password_missing`, `details.field: "teacher"`), el resto de campos y que el apodo
esté libre (sin gastar intentos) y, por último, la contraseña de adultos. Cada intento se cuenta **antes** de
comprobarla en los **mismos límites** que la entrada a la zona de adultos desde una cuenta que no es de profe
(10 fallos por hora desde una IP, 30 en total; §17), aunque quien se registre tenga abierta la sesión de un profe, así que el registro no sirve para adivinarla. Si es correcta, la cuenta nace con
`user.isTeacher: true` (`users.is_teacher = 1`); si no, **no se crea nada** (ni sesión).

Respuesta `200`:

```json
{"user":{"id":1,"username":"Luna_7","grade":3,"coins":150,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0,"bestTrophies":0,"league":"bronce","equipped":{"avatar":"michi","frame":"basico","theme":"galaxia","title":"novato"},"streak":{"current":1,"best":1,"lastDay":"2026-12-20","shieldAvailable":true},"stars":0,"ownedPacks":["mates","lengua","naturaleza","cultura"],"powerups":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0},"settings":{"sound":true,"music":true,"sfxVolume":80,"musicVolume":50,"voice":false,"reduceMotion":false,"dyslexiaFont":false,"highContrast":false,"largeText":false,"difficulty":"auto","lastMode":null,"lastPacks":[]},"flags":{},"permissions":{"online":"all","breakMinutes":45},"isAdmin":false,"createdAt":"2026-12-20T15:30:12.362Z"},
 "newDay":{"streak":1,"previousStreak":0,"shieldUsed":false,"streakLost":false,"rewards":{"coins":0,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]}},
 "recoveryCode":"PERLA-MAR-4653"}
```

- `user`: igual que en `GET /api/me` (§3).
- `newDay`: ver §3 (en el registro siempre viene, con `streak: 1`).
- `recoveryCode`: **solo se enseña esta vez**. Hay que pedir al niño que lo apunte en papel; es la
  única forma de recuperar la cuenta. Formato `PALABRA-PALABRA-1234`.

Errores:

```json
{"error":{"code":"conflict","message":"Ese apodo ya lo tiene otro jugador. ¡Prueba con otro!","details":{"field":"username"}}}
{"error":{"code":"validation","message":"La contraseña debe tener al menos 6 caracteres.","details":{"field":"password"}}}
{"error":{"code":"validation","message":"«curso» debe ser entre 1 y 6.","details":{"field":"grade"}}}
{"error":{"code":"validation","message":"Elige uno de los avatares iniciales.","details":{"field":"avatar"}}}
```

Errores de la cuenta de profe (reales):

```json
{"error":{"code":"validation","message":"Escribe la contraseña de adultos.","details":{"field":"adultPassword"}}}
{"error":{"code":"validation","message":"Esa no es la contraseña de adultos.","details":{"field":"adultPassword","reason":"wrong_adult_password","attemptsLeft":9}}}
{"error":{"code":"validation","message":"«cuenta de profe» debe ser verdadero o falso.","details":{"field":"teacher"}}}
{"error":{"code":"conflict","message":"Falta configurar la contraseña de adultos en el servidor. Quien lo gestiona tiene que poner la variable ADULT_PASSWORD.","details":{"field":"teacher","reason":"adult_password_missing"}}}
{"error":{"code":"rate_limited","message":"Se han escrito demasiadas contraseñas de adultos equivocadas desde esta conexión. Inténtalo más tarde. Con una cuenta de profe se puede entrar sin esperar.","details":{"field":"adultPassword","reason":"adult_password_locked","scope":"ip","lockedUntil":"2026-12-21T17:31:53.384Z","retryAfterSeconds":3600}}}
```

`400 validation` (apodo con formato incorrecto o malsonante, `details.field = "username"`),
`409 conflict` (apodo ocupado), `429 rate_limited`.

### `POST /api/auth/login`

Cuerpo: `{"username":"luna_7","password":"nueva12345"}` (el apodo no distingue mayúsculas ni tildes).

Respuesta `200`: `{ "user": {...}, "newDay": {...} | null }` — igual que el registro pero sin
`recoveryCode`. `newDay` no es `null` si es la primera vez que entra hoy.

Errores:

```json
{"error":{"code":"invalid_credentials","message":"El apodo o la contraseña no son correctos."}}
```

`401 invalid_credentials` (no se distingue si falla el apodo o la contraseña), `400 validation`,
`429 rate_limited`: 8 intentos con el mismo apodo **desde la misma IP** la bloquean 10 minutos para
ese apodo (entrar bien pone la cuenta a cero; mientras dura, ni la contraseña buena entra desde esa IP);
50 intentos con el mismo apodo desde todas las IP juntas lo bloquean 10 minutos; 100 intentos fallidos
/ 5 min por IP (entrar bien no gasta cupo: un aula entera puede entrar desde la misma IP). Los intentos
cuentan al llegar, así que mandarlos a la vez no sirve para probar más.

### `POST /api/auth/logout`

Sin cuerpo. Cierra la sesión de este dispositivo y borra la cookie. Funciona aunque no haya sesión.
Los WebSockets abiertos con esa sesión se cierran con el código `4002` y motivo `session_closed`
(§20.1); los de otros dispositivos del mismo jugador siguen abiertos.

```json
{"ok":true}
```

### `POST /api/auth/recover`

Pone una contraseña nueva usando el código de recuperación. El código usado deja de valer: la
respuesta trae uno **nuevo** que hay que volver a apuntar. Se cierran todas las sesiones
anteriores (y sus WebSockets, con `4002 session_closed`) y se inicia una nueva.

Cuerpo:

```json
{"username":"Luna_7","recoveryCode":"PERLA-MAR-4653","newPassword":"otra123456"}
```

El código se acepta en minúsculas y con espacios en vez de guiones (`"perla mar 4653"`).

Respuesta `200`: `{ "user": {...}, "newDay": {...} | null, "recoveryCode": "NUEVA-PALABRA-0000" }`.

Errores:

```json
{"error":{"code":"invalid_recovery","message":"El apodo o el código de recuperación no son correctos."}}
```

`401 invalid_recovery`, `400 validation` (`details.field`: `username`, `recoveryCode` o
`newPassword`), `429 rate_limited` (5 intentos por apodo y hora desde la misma IP; 25 por apodo y hora
desde todas las IP juntas; 30 intentos/h por IP; acertar pone a cero los de esa IP y desbloquea el login).

---

## 3. Jugador (`/api/me`)

<!-- área: base -->

Todas requieren sesión (`401 unauthorized` si no), salvo `GET /api/me?optional=1`.

### `GET /api/me`

Todo lo que necesita la pantalla principal, en una llamada.

**`?optional=1`** (o `?optional=true`): sesión opcional, para que un invitado no deje un 401 en la
consola al arrancar. Con sesión válida la respuesta es exactamente la de abajo. Sin cookie de sesión
(o con una caducada o no válida) responde `200` con
`{"user":null,"notices":{},"control":{…},"newDay":null,"day":"…","week":"…","nextDayInMs":…,"serverTime":"…"}`.
Sin el parámetro (o con otro valor) todo sigue igual: `401 unauthorized`. Solo afecta a este
`GET`; el resto de `/api/me/*` exige sesión siempre.

```json
{"user":{"id":1,"username":"Luna_7","grade":3,"coins":150,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0,"bestTrophies":0,"league":"bronce","equipped":{"avatar":"michi","frame":"basico","theme":"galaxia","title":"novato"},"streak":{"current":1,"best":1,"lastDay":"2026-12-20","shieldAvailable":true},"stars":0,"ownedPacks":["mates","lengua","naturaleza","cultura"],"powerups":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0},"settings":{"sound":true,"music":true,"sfxVolume":80,"musicVolume":50,"voice":false,"reduceMotion":false,"dyslexiaFont":false,"highContrast":false,"largeText":false,"difficulty":"auto","lastMode":null,"lastPacks":[]},"flags":{},"permissions":{"online":"all","breakMinutes":45},"isAdmin":false,"isTeacher":false,"createdAt":"2026-12-20T17:27:34.245Z"},
 "notices":{"achievements":0,"dailyReward":true,"wheel":true,"friendRequests":0,"missions":0,"soloGame":null,"dailyChallenge":true,"review":0,"chests":0,"homeworkPending":0,"gifts":[],"levelNews":null},
 "control":{"packsOff":[],"modesOff":[],"difficultiesOff":[],"soundsOff":false,"emotesOff":false,"messagesOn":false,"clansOff":false},
 "newDay":null,
 "day":"2026-12-20","week":"2026-W51","nextDayInMs":19945722,"serverTime":"2026-12-20T17:27:34.278Z"}
```

`user`:

| Campo | Significado |
|---|---|
| `id`, `username`, `grade` | identidad y curso (1–6) |
| `coins`, `gems` | saldos |
| `xp`, `level`, `xpInLevel`, `xpToNext` | XP total, nivel, XP dentro del nivel actual y XP que pide el nivel actual para pasar al siguiente (barra = `xpInLevel / xpToNext`; en el nivel máximo `xpToNext` es 0). La curva es la del Camino de niveles: `xpToNext(n) = min(1500, 60 + 40·(n − 1))` (`shared/constants.js`); lo que falta para el siguiente premio es `xpToNext − xpInLevel`. El **rango** no se envía en ninguna respuesta: es `rankFor(level)` de `shared/levels.js` |
| `trophies`, `bestTrophies`, `league` | trofeos online, máximo histórico e id de liga (`LEAGUES` en `shared/constants.js`) |
| `equipped` | `{ avatar, frame, theme, title, guide }` (ids de `shared/catalog.js`; `guide`, de `shared/guides.js`, §24). Una pestaña de antes de los guías ignora `guide` |
| `streak` | los días que ha venido: `current` (cuántos; no baja ni vuelve a empezar) y `lastDay` (el último). `best` (siempre igual que `current`) y `shieldAvailable` (siempre `true`) solo siguen aquí para las pestañas abiertas con la versión 13: en lo nuevo no se usan |
| `stars` | estrellas de Campaña totales |
| `ownedPacks` | ids de los planetas que tiene (incluye los gratuitos). En una cuenta de profe, también solo los suyos de verdad |
| `openPacks` | **solo con cuenta de profe**: ids de los planetas que puede jugar, que son todos (docs/CONTROL.md §1.6). Un alumno no recibe este campo: los que puede jugar son `ownedPacks` |
| `powerups` | comodines en inventario, siempre con todas las claves |
| `settings` | ajustes (ver `PATCH /api/me/settings`) |
| `flags` | marcas de «ya visto» (ver `POST /api/me/flags`) |
| `permissions` | control parental: `online` (`all` / `private-only` / `off`) y `breakMinutes` (aviso de descanso; 0 = desactivado). (El antiguo `hasAdultPin` ya no viene: no hay PIN por cuenta, §17) |
| `isAdmin` | puede ver la zona de administración |
| `isTeacher` | **cuenta de profe** (decisión del dueño, SPEC §5 y §10): solo ella crea clases del modo clase y en ellas puede elegir cualquier planeta del juego. Se activa y desactiva **solo** en la zona de adultos (`PATCH /api/adults/teacher`, §17.2); `PATCH /api/me/settings` no la cambia (`{"isTeacher":true}` → `400 validation` «El ajuste «isTeacher» no existe.», como cualquier ajuste que no existe). Cuentas nuevas: `false` |
| `createdAt` | fecha de alta |

`notices`: avisos/contadores para los globos de la pantalla principal. Vienen **siempre las mismas
claves**:

| Clave | Tipo | Significado | Se apaga con |
|---|---|---|---|
| `dailyReward` | booleano | la recompensa diaria de hoy está sin reclamar | `POST /api/daily/claim` (§7) |
| `wheel` | booleano | queda tirada de ruleta hoy | `POST /api/daily/wheel/spin` (§7) |
| `chests` | número | cofres sin abrir | `POST /api/inventory/chests/:id/open` (§6) |
| `missions` | número | misiones completadas sin reclamar | `POST /api/missions/:id/claim` o `claim-all` (§8) |
| `achievements` | número | logros conseguidos que aún no ha visto | `POST /api/achievements/seen` (§9) |
| `friendRequests` | número | solicitudes de amistad recibidas pendientes | aceptar o rechazar (§14) |
| `soloGame` | `null` u objeto | `{ "id": "g_…", "mode": "classic" }` si hay una partida individual a medias (con `homeworkId` si es de deberes) | terminarla o abandonarla (§10) |
| `dailyChallenge` | booleano | el reto diario de hoy está por jugar | jugarlo (§12.2) |
| `review` | número | preguntas falladas pendientes de repaso | acertarlas dos veces seguidas en Repaso (§12.1) |
| `homeworkPending` | número | deberes de sus clases que aún no ha terminado (sin contar los cerrados ni los que vencieron antes de entrar) | terminarlos (§21.3) |
| `gifts` | lista | monedas de premio de su profe que aún no ha visto, de la más antigua a la más nueva (hasta 50): `[{ "id": 1, "coins": 50, "reason": "trabajo" }]`; `reason` es un id de `CONTROL.giftReasons` | `POST /api/me/gifts/seen` |
| `helpGifts` | lista | lo mismo con ayudas de crucigramas: `[{ "id": 4, "help": "column", "amount": 3, "reason": "trabajo" }]` | `POST /api/me/gifts/seen` con `helpIds` |
| `levelNews` | `null` u objeto | la novedad del Camino de niveles que aún no ha visto: lo que recibió su cuenta al llegar el Camino (ver abajo) | `POST /api/me/level-news/seen` |
| `crosswords` | `null` u objeto | `null` si el servidor no tiene crucigramas; si los tiene, `{ "daily": "todo", "nextChestIn": 3, "streak": 1, "sends": 2 }` (`daily`: `todo`, `started`, `done` o `null`; `nextChestIn`: los del día que faltan para su cofre, §23; `streak`: los seguidos, para las pestañas de la versión 13) | jugar el del día y mirar los envíos (§23) |
| `classics` | `null` u objeto | `null` si el servidor no tiene Clásicos; si los tiene, `{ "games": ["cards", "chess", "draw"], "table": null }`; `table`: `{ "code": "7QKMP", "game": "cards" }` si tiene sitio en una mesa viva | salir de la mesa o terminarla (§27) |
| `guides` | `null` u objeto | guías conseguidos que aún no se le han celebrado, todos juntos: `{ "ids": ["cometa", "olmo"], "before": true }` (§24) | `POST /api/guides/seen` |
| `drawReports` | `null` u objeto | dibujos avisados sin mirar en las clases de quien es de profe: `{ "total": 2, "group": { "id": 1, "name": "3.º A" } }`, con la clase del más nuevo; `null` si no hay ninguno y a los alumnos (docs/DIBUJA.md §8.5) | «Visto. Borrar el aviso», o a los 15 días |
| `questionReports` | `null` o número | preguntas que tiene por mirar quien es de profe (avisadas, o que el juego trae cambiadas después de que las tocara); a los alumnos, siempre `null` (§28) | editarla, apagarla, «Está bien» o «Vale» |
| `emotes` | `null` u objeto | lo mismo con los emotes: `{ "ids": ["risa", "globo"], "before": true }` (§30). Si al publicarlos ya tenía veinte ganados, vienen juntos: **una** ventana | `POST /api/emotes/seen` |
| `gamesMenu` | objeto | lo suyo del mapa de juegos: favoritos, último juego, los nuevos, el crucigrama a medias y lo que destaca su profe (§31) | — |
| `birds` | `true` | este servidor tiene Multiplica Birds (§32) | — |

Si el cálculo de un aviso fallara en el servidor, esa clave valdría `null` (trátalo como «sin aviso»).

`newDay`: no es `null` **solo en la primera petición autenticada de cada día de juego** (puede
llegar aquí o en la respuesta de login/registro/recuperación). Sirve para saludar:

```json
{"streak":7,"previousStreak":6,"shieldUsed":false,"streakLost":false,
 "rewards":{"coins":0,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":["racha"],"achievements":[],"missions":[]}}
```

- `streak` / `previousStreak`: los días que ha venido, contando hoy y sin contarlo. Cada día de juego suma 1, venga
  cuando venga y a cualquier juego.
- `shieldUsed` y `streakLost`: siempre `false`. Los lee la versión 13, que aún puede estar abierta en una pestaña.
- `rewards`: lo desbloqueado al contar el día (planetas por los días que ha venido, logros...). No incluye la
  recompensa diaria, que se reclama aparte (§7).
- Tras reiniciar el servidor (una publicación) puede venir otra vez el mismo día, solo si había algo ganado sin entregar:
  los mismos días que ha venido y, en `rewards`, eso.

`control`: planetas, modos y dificultades que el profe tiene apagados para todos (§22); listas vacías si no hay
nada apagado. Los avisos ya lo tienen en cuenta (`wheel`, `dailyChallenge` y `review` no se encienden por algo apagado).

`day`, `week`: día y semana de juego actuales. `nextDayInMs`: milisegundos hasta que cambie el día
(para cuentas atrás). `serverTime`: hora del servidor.

### `PATCH /api/me/settings`

Cambia uno o varios ajustes (mezcla parcial). Devuelve los ajustes completos.

Cuerpo (todas las claves opcionales):

| Clave | Tipo | Por defecto |
|---|---|---|
| `sound` | booleano | `true` (efectos) |
| `music` | booleano | `true` |
| `sfxVolume`, `musicVolume` | entero 0–100 | `80`, `50` |
| `voice` | booleano | `false` (leer preguntas en voz alta) |
| `questionSounds` | booleano | `true` (que le salgan preguntas con sonido, §0.6) |
| `emotes` | `"move"`, `"still"` o `"off"` | `"move"` («Emotes de los demás»: moviéndose, quietos o no verlos. Lo aplica la pantalla; el servidor los manda igual) |
| `emoteSounds` | booleano | `true` («Sonido de los emotes») |
| `reduceMotion` | booleano | `false` |
| `dyslexiaFont` | booleano | `false` |
| `highContrast` | booleano | `false` |
| `largeText` | booleano | `false` |
| `difficulty` | `1`, `2`, `3`, `4` (Experto) o `"auto"` | `"auto"` (dificultad preferida) |
| `lastMode` | id de modo individual (`classic`, `timeattack`, `survival`, `adventure`, `daily`, `review`) o `null` | `null` |
| `lastPacks` | array de ids de planeta (máx. 60, sin repetir) | `[]` |
| `crosswordClues` | `"auto"` (según el curso), `"easy"` o `"hard"` | `"auto"` (pistas de los crucigramas, §23) |

```json
// PATCH /api/me/settings  {"music":false,"sfxVolume":60,"difficulty":2,"lastPacks":["mates","lengua"]}
{"settings":{"sound":true,"music":false,"sfxVolume":60,"musicVolume":50,"voice":false,"reduceMotion":false,"dyslexiaFont":false,"highContrast":false,"largeText":false,"difficulty":2,"lastMode":null,"lastPacks":["mates","lengua"]}}
```

Elegir una `difficulty` apagada por el profe da `403 locked` (`reason: "difficulty_off"`, §22). La que ya estaba guardada se
conserva: mientras esté apagada se juega con la encendida más alta que no la supere.

Errores (`400 validation`; si alguna clave falla no se guarda ninguna; un cuerpo vacío `{}` también es `validation`):

```json
{"error":{"code":"validation","message":"«sfxVolume» debe ser entre 0 y 100.","details":{"field":"sfxVolume"}}}
{"error":{"code":"validation","message":"El ajuste «volumen» no existe.","details":{"field":"volumen"}}}
```

### `PATCH /api/me/grade`

Cuerpo: `{"grade":4}` (entero 1–6). Respuesta: `{"grade":4}`. Error: `400 validation` (`field: "grade"`).

### `POST /api/me/flags`

Guarda una marca booleana de «ya visto». Claves admitidas: `tutorialDone`, `adventureIntroSeen`,
`onlineIntroSeen`, `shopIntroSeen`, `classIntroSeen`, `reviewIntroSeen`, `customPacksIntroSeen`, `crosswordsIntroSeen`.

```json
// POST /api/me/flags  {"key":"tutorialDone","value":true}
{"flags":{"tutorialDone":true}}
```

Error: `400 validation` (`field: "key"` si la clave no está en la lista; `field: "value"` si no es booleano).

### `POST /api/me/password`

Cambia la contraseña. Cierra las sesiones de los demás dispositivos (y sus WebSockets, con
`4002 session_closed`); esta sigue abierta.
Límite: 10/h por usuario.

Cuerpo: `{"currentPassword":"secreto123","newPassword":"nueva12345"}` → `{"ok":true}`

Errores:

```json
{"error":{"code":"validation","message":"La contraseña actual no es correcta.","details":{"field":"currentPassword"}}}
```

`400 validation` (`field`: `currentPassword` o `newPassword`), `429 rate_limited`.

### El Camino de niveles y las cuentas que ya jugaban: `notices.levelNews`

Cada nivel se paga con la tabla de `shared/levels.js` (`docs/NIVELES.md` §4). Una cuenta de **antes** del Camino recibe, **una sola
vez**, lo que la tabla nueva da de más por los niveles que ya tiene: la diferencia (`levelCatchUp(n)`) por cada nivel que le pagó la
versión anterior, y el premio entero (con sus logros de nivel) por los niveles que gana con la curva nueva. Lo que ya posee no se
repite. Se hace solo, en el servidor, en su **primera petición con sesión** (también al entrar con `POST /api/auth/login`, y antes
de sumar la experiencia de una partida si aún no había pasado por aquí), en una transacción: la respuesta de esa misma petición
ya trae los saldos nuevos. No hay que pedir nada.

`notices.levelNews` lo cuenta hasta que el jugador lo ve (caso real de una cuenta con 4000 XP):

```json
{"fromLevel":12,"toLevel":14,"rewards":{"coins":350,"gems":5,"powerups":{"double":1,"skip":1,"fifty":2},"chests":["silver"],"items":[{"kind":"frame","id":"fugaz"},{"kind":"title","id":"trotaplanetas"}],"packs":[]},"at":"2026-12-23T10:00:00.000Z"}
```

| Campo | Significado |
|---|---|
| `fromLevel` | el nivel que tenía con la curva de antes |
| `toLevel` | el de ahora (igual o mayor) |
| `rewards` | lo que recibió **de verdad** en el ajuste, siempre con las seis claves (`coins`, `gems`, `powerups`, `chests` como tipos, `items`, `packs`). Los objetos que ya tenía no salen. No incluye lo que den los logros que salten por los niveles nuevos (esos se ven en Logros, `notices.achievements`) |
| `at` | cuándo se hizo |

- Una cuenta de antes que no tenía nada que cobrar (nivel 1) recibe la novedad igual, con `rewards` vacío: sirve para presentarle el Camino.
- Las cuentas creadas con esta versión nunca la tienen (`null`).
- Si el juego vuelve una temporada a la versión anterior y regresa (`docs/DEPLOY.md` §9.2), lo que el jugador cobre al regresar llega
  también aquí; entonces `fromLevel` es el nivel hasta el que ya estaba pagado. Si aún no había visto la anterior, se juntan en una.
- Los movimientos del monedero de este ajuste llevan el motivo `level_<n>:camino` (los de subir un nivel jugando, `level_<n>`).

### `POST /api/me/level-news/seen`

El jugador ya ha visto la novedad del Camino: se borra y `notices.levelNews` pasa a `null` en todos sus dispositivos. Sin cuerpo →
`{"ok":true}`. Repetirlo no falla. Lo recibido ya era suyo: esto solo apaga el aviso. `401 unauthorized` sin sesión.

### `POST /api/me/gifts/seen`

El alumno ya ha visto esos premios de su profe (`notices.gifts` y `notices.helpGifts`, o los avisos `gift_new` y `help_gift_new` del WebSocket): no vuelven a salir en ningún
dispositivo. Las monedas las tiene desde que se las dieron; esto solo apaga el aviso.

Cuerpo: `{"ids":[1,2]}` (hasta 100, sin repetir) → `{"ok":true}`. Las ayudas de crucigramas van en `helpIds`, con las mismas
reglas: `{"ids":[1],"helpIds":[4]}`, o solo `helpIds`. Los que no son suyos o no existen se ignoran. `400 validation` (`field: "ids"` o `"helpIds"`).

---

## 4. Planetas (`/api/packs`)

<!-- área: base -->

Los planetas son los del manifiesto `content/packs.manifest.json` que se han cargado bien.

### `GET /api/packs`

Con sesión: todos los planetas con el estado del jugador.

```json
{"packs":[ {...}, {...} ],
 "teacherPacks":[{"id":2,"packId":"custom:2","name":"Nuestro pueblo","description":"","emoji":"⭐","colors":["#6C4DF6","#3A1C71","#FFD166"],"style":"spots","questionCount":12,"questionCounts":{"1":12,"2":0,"3":0},"price":100,"on":true,"author":"ProfeLuna","mine":false,"owned":false,"off":false}],
 "totals":{"total":36,"owned":4,"stars":0,"maxStars":1080},
 "trial":{"available":true,"usedPackId":null}}
```

Cada planeta (ejemplos reales de varios tipos de desbloqueo):

```json
{"id":"mates","order":1,"name":"Planeta Númerix","subject":"Matemáticas","description":"Números, sumas, restas, multiplicaciones, divisiones, fracciones y problemas.","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","unlock":{"type":"free"},"questionCounts":{"1":30,"2":30,"3":30},"owned":true,"off":false,"unlockProgress":{"type":"free","owned":true,"current":1,"target":1,"done":true},"adventure":{"stars":0,"maxStars":30,"levelsCleared":0,"levels":10,"bossBeaten":false}}

{"id":"animales","order":5,"name":"Planeta Fauna","subject":"Mundo animal","description":"Mamíferos, aves, reptiles, insectos... ¿Qué comen? ¿Dónde viven?","emoji":"🦁","colors":["#FFB86B","#E07A1F","#7CF5C4"],"style":"spots","unlock":{"type":"coins","price":500},"questionCounts":{"1":30,"2":30,"3":30},"owned":false,"off":false,"unlockProgress":{"type":"coins","owned":false,"current":150,"target":500,"done":false,"price":500},"adventure":{"stars":0,"maxStars":30,"levelsCleared":0,"levels":10,"bossBeaten":false}}

{"id":"oceanos", "...":"...", "unlock":{"type":"level","value":8},"owned":false,"off":false,"unlockProgress":{"type":"level","owned":false,"current":1,"target":8,"done":false,"value":8}, "...":"..."}

{"id":"logica", "...":"...", "unlock":{"type":"stars","value":60},"owned":false,"off":false,"unlockProgress":{"type":"stars","owned":false,"current":0,"target":60,"done":false,"value":60}, "...":"..."}

{"id":"records", "...":"...", "unlock":{"type":"achievement","value":"aciertos-500"},"owned":false,"off":false,"unlockProgress":{"type":"achievement","owned":false,"current":0,"target":1,"done":false,"value":"aciertos-500"}, "...":"..."}
```

| Campo | Significado |
|---|---|
| `id`, `order`, `name`, `subject`, `description`, `emoji`, `colors` (3), `style` | metadatos del manifiesto |
| `unlock` | cómo se consigue: `{type:"free"}`, `{type:"coins",price}`, `{type:"gems",price}`, `{type:"level",value}`, `{type:"stars",value}`, `{type:"streak",value}`, `{type:"achievement",value:"<id de logro>"}` |
| `questionCounts` | nº de preguntas por dificultad `{"1":n,"2":n,"3":n,"4":n}` (planetas oficiales: entre 130 y 200 de cada una con las de imagen, las de sonido y las de unir, ordenar y escribir; 4 = Experto) |
| `owned` | el jugador lo tiene (los gratuitos, siempre) |
| `byTeacher` | **solo si** `owned` es `true` porque es cuenta de profe y no porque lo haya conseguido (docs/CONTROL.md §1.6); entonces `true`. En los demás casos no viene. Lo suyo de verdad es `owned && !byTeacher` |
| `off` | el profe lo ha apagado (§22): enséñalo en gris; no se puede jugar ni comprar |
| `unlockProgress` | progreso hacia el desbloqueo, con la misma forma para todos los tipos: `current` / `target` (en level/stars/streak `current` nunca pasa de `target`), `done` (cumple el requisito), y `price` o `value` copiados de `unlock`. En `coins`/`gems`, `current` es el saldo del jugador y `done` significa «le llega para comprarlo» (la compra es en la tienda, §5). En `streak`, `current` son los días que ha venido. Los de tipo level/stars/streak/achievement se conceden solos al cumplirse |
| `adventure` | campaña en ese planeta: `stars` (0–30), `maxStars`, `levelsCleared`, `levels` (10) y `bossBeaten` |

Un planeta apagado que el jugador **no tiene** no sale en la lista (a los profes sí); sin sesión no sale ninguno apagado.

`totals`: planetas totales y propios (sin contar los que solo están abiertos por ser profe), estrellas conseguidas y máximas (cuentan todos los del juego, también los
apagados). `trial`: «prueba del día»
(una partida al día con un planeta bloqueado): `available` si aún no se ha usado hoy y
`usedPackId` con el planeta probado.

`teacherPacks`: paquetes de profe (§16). No son planetas: no cuentan en `totals` ni tienen Campaña. A un alumno le salen los encendidos y
los que ya compró; `owned` = lo puede usar sin comprarlo, `off` = lo tiene pero está apagado (enséñalo en gris). Con las preguntas con sonido apagadas (§22), el que sin ellas no llega a 5
preguntas se trata igual: `off` para quien lo tiene y fuera de la lista y de la tienda para los demás (comprarlo da `403 locked`, `sounds_off`). A un profe le salen los suyos
que ya se pueden jugar y los de todos los profes que están o han estado en la tienda, siempre con `owned: true`. `mine` = lo ha hecho él.
Cada uno lleva además **`ladderCount`**: cuántas de sus preguntas valen para la Escalera estelar (de cuatro opciones, sin sonido y de
una dificultad que el profe tenga encendida; hacen falta 15 entre todo lo elegido, §10.9).

**Sin sesión** devuelve solo metadatos: en cada planeta `owned: false`, `unlockProgress: null`,
`adventure: null`; y `teacherPacks: []`, `totals: null`, `trial: null`.

### `GET /api/packs/:id`

Un planeta, con la misma forma: `{"pack":{...}}`. Error: `404 not_found`
(`{"error":{"code":"not_found","message":"Ese planeta no existe."}}`); también si está apagado y no es suyo.

Las preguntas nunca se sirven por aquí: llegan una a una dentro de una partida (§10), sin la
respuesta correcta.

---

## 5. Tienda (`/api/shop`)

<!-- área: economía/meta -->

Todas requieren sesión (`401 unauthorized` si no). La tienda nunca regala nada: el servidor
comprueba el precio, el saldo y que el artículo se venda; el cliente solo dice **qué** quiere.

### `GET /api/shop`

Catálogo completo para el jugador, con el estado de cada artículo.

```json
{"day":"2026-12-20",
 "offer":{"kind":"theme","id":"caramelo","name":"Caramelo","basePrice":600,"currency":"coins","price":420,"discountPercent":30,"owned":false,"canAfford":false,"endsInMs":24370440},
 "packs":[
  {"id":"mates","order":1,"name":"Planeta Númerix","subject":"Matemáticas","description":"Números, sumas, restas, multiplicaciones, divisiones, fracciones y problemas.","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","unlock":{"type":"free"},"questionCounts":{"1":30,"2":30,"3":30},"owned":true,"off":false,"unlockProgress":{"type":"free","owned":true,"current":1,"target":1,"done":true},"state":"owned","price":null,"canAfford":false,"howTo":"Es gratis: lo tienes desde el principio."},
  {"id":"animales","order":5,"name":"Planeta Fauna","subject":"Mundo animal","description":"Mamíferos, aves, reptiles, insectos... ¿Qué comen? ¿Dónde viven?","emoji":"🦁","colors":["#FFB86B","#E07A1F","#7CF5C4"],"style":"spots","unlock":{"type":"coins","price":500},"questionCounts":{"1":30,"2":30,"3":30},"owned":false,"off":false,"unlockProgress":{"type":"coins","owned":false,"current":150,"target":500,"done":false,"price":500},"state":"buyable","price":{"currency":"coins","amount":500,"base":500,"onOffer":false},"canAfford":false,"howTo":"Se compra en la tienda por 500 monedas."},
  {"id":"oceanos","order":19,"name":"Planeta Abisal","subject":"Océanos y mares","description":"Ballenas, tiburones, arrecifes, mareas y los secretos del fondo marino.","emoji":"🐋","colors":["#00B4D8","#03045E","#90E0EF"],"style":"ice","unlock":{"type":"level","value":8},"questionCounts":{"1":30,"2":30,"3":30},"owned":false,"off":false,"unlockProgress":{"type":"level","owned":false,"current":1,"target":8,"done":false,"value":8},"state":"locked","price":null,"canAfford":false,"howTo":"Se consigue al llegar al nivel 8."}],
 "items":{
  "avatar":[
   {"kind":"avatar","id":"lumi","name":"Lumi","rarity":"comun","obtain":{"type":"free"},"owned":true,"equipped":true,"state":"owned","price":null,"canAfford":false,"howTo":"Es gratis: lo tienes desde el principio."},
   {"kind":"avatar","id":"rayo","name":"Rayo","rarity":"comun","obtain":{"type":"coins","price":200},"owned":false,"equipped":false,"state":"buyable","price":{"currency":"coins","amount":200,"base":200,"onOffer":false},"canAfford":false,"howTo":"Se compra en la tienda por 200 monedas."},
   {"kind":"avatar","id":"dino","name":"Dino","rarity":"raro","obtain":{"type":"level","value":5},"owned":false,"equipped":false,"state":"locked","price":null,"canAfford":false,"howTo":"Se consigue al llegar al nivel 5.","progress":{"current":1,"target":5}}],
  "frame":[],"theme":[],"title":[]},
 "powerups":[{"id":"fifty","name":"50/50","icon":"✂️","desc":"Elimina dos respuestas incorrectas.","price":{"currency":"coins","amount":60},"owned":2,"maxQty":10,"canAfford":true}],
 "chests":[
  {"id":"wood","name":"Cofre de madera","icon":"📦","loot":["40-120 monedas","1 comodín (30 %)"],"state":"locked","price":null,"maxQty":0,"canAfford":false,"howTo":"Se gana con las misiones diarias, al subir de nivel y en la ruleta."},
  {"id":"silver","name":"Cofre de plata","icon":"🎁","loot":["120-300 monedas","1-2 comodines","1-3 gemas (20 %)","Objeto común o raro (15 %)"],"state":"buyable","price":{"currency":"coins","amount":300},"maxQty":5,"canAfford":false,"howTo":"Se compra por 300 monedas."},
  {"id":"gold","name":"Cofre de oro","icon":"👑","loot":["300-600 monedas","2-3 comodines","3-8 gemas","Objeto legendario (8 %)","Objeto raro o épico (40 %)","¡Un planeta nuevo! (4 %)"],"state":"buyable","price":{"currency":"gems","amount":15},"maxQty":5,"canAfford":false,"howTo":"Se compra por 15 gemas."}],
 "wallet":{"coins":150,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0}}
```

(El ejemplo está recortado: `packs` trae **todos** los planetas, `items.frame|theme|title` todos
los cosméticos de `shared/catalog.js` en su orden, y `powerups` los cinco comodines.)

| Campo | Significado |
|---|---|
| `packs[]` | misma forma que `GET /api/packs` (§4) más `state`, `price`, `canAfford`, `howTo`. Los apagados por el profe (§22) solo salen si ya son suyos, con `off: true`; nunca son la oferta del día ni salen en cofres |
| `teacherPacks[]` | paquetes de profe: la misma forma que en `GET /api/packs` (§4) más `state` (`owned` o `buyable`) y `canAfford`. **Aquí `price` es un número** de monedas (0 = gratis). Un alumno ve los encendidos y los suyos. Nunca son la oferta del día ni salen en cofres |
| `items.<kind>[]` | entrada del catálogo (`kind`, `id`, `name`, `rarity`, `obtain`) más `owned`, `equipped`, `state`, `price`, `canAfford`, `howTo`; los de nivel llevan además `progress: { current, target }`. Los cosméticos del Camino de niveles (`obtain: { type: "level", value: N }`, 55 con los nuevos) salen como los demás de nivel: `state: "locked"` hasta que se consiguen, `price: null`, `howTo` «Se consigue al llegar al nivel N.» y `progress` con el nivel del jugador; `obtain.value` es el nivel al que lleva el Camino (`#/niveles?nivel=N`). No se venden, no son la oferta del día y no salen en cofres. Los doce marcos de los gigantes (`obtain: { type: "giant", value: "pirata" }`, `howTo` «Completa el gigante de la isla pirata.»), igual, y sin `progress`; el de un mapa cuyo gigante no está todavía en el servidor no sale, salvo a quien ya lo tenga. Los de Multiplica Birds (`obtain: { type: "birds", camino, como }`, `howTo` «Vence a Kronos, el Titán de Piedra en Multiplica Birds.»), igual, con `progress` |
| `guides[]` | los guías que se venden (Tuerca), con la forma de `GET /api/guides` (§24). Nunca en la oferta del día ni en cofres |
| `emotes[]` | los emotes que se venden: `{ name, rarity, id, owned, price: { currency: "coins", amount }, canAfford }`, y `byTeacher` si procede (§30). Los que aún no están dibujados no salen. Nunca en la oferta del día |
| `byTeacher` | en `packs[]`, `items.<kind>[]`, `guides[]`, `emotes[]` y `offer`: igual que en §4. Va con `owned: true`, `state: "owned"` y `canAfford: false`: en lugar del botón de comprar, «Abierto por ser profe» |
| `state` | `"owned"` (ya es suyo, o abierto por ser profe) · `"buyable"` (se vende por monedas o gemas) · `"locked"` (no se vende: se consigue como dice `howTo`) |
| `price` | `null` si no es comprable. En planetas y cosméticos: `{ currency: "coins"\|"gems", amount, base, onOffer }` (`amount` = lo que cuesta **hoy**, `base` = precio normal, `onOffer` = es la oferta del día). En comodines y cofres: `{ currency, amount }` por unidad |
| `canAfford` | es comprable y el saldo actual llega para una unidad |
| `howTo` | frase lista para enseñar: cómo se consigue |
| `powerups[].owned` / `maxQty` | cuántos tiene y cuántos puede comprar de una vez (1–10; menos si está cerca del tope de 99 por tipo; 0 = no caben más) |
| `chests[].loot` | líneas de texto con lo que puede salir; `maxQty` máximo por compra (5; 0 = no se vende) |
| `offer` | **oferta del día**: un planeta o cosmético de monedas al −30 % (`price` = `basePrice` × 0,7 redondeado). Es la misma para todos los jugadores y cambia con el día de juego (`endsInMs` = milisegundos que le quedan). `owned`: este jugador ya lo tiene. `null` si no hubiera nada que ofertar |

### `POST /api/shop/buy`

Cuerpo: `{ "kind": "pack"|"avatar"|"frame"|"theme"|"title"|"powerup"|"chest"|"guide"|"emote", "id": "<id>", "qty": 1 }`.
`qty` es opcional (por defecto 1): entero 1–10 para comodines, 1–5 para cofres (`silver`, `gold`) y
solo 1 para planetas, cosméticos, guías y emotes. El precio lo pone el servidor (con la oferta del día si toca).

```json
{"kind":"powerup","id":"fifty","qty":2}
```

```json
{"purchase":{"id":6,"kind":"powerup","itemId":"fifty","qty":2,"currency":"coins","price":120,"basePrice":120,"offer":false},
 "rewards":{"coins":30,"gems":0,"xp":0,"levelUps":[],"powerups":{"fifty":2},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primera-compra","name":"De compras","icon":"🛒","tier":1,"tierName":"unico","description":"Compra algo en la tienda.","reward":{"coins":30,"gems":0}}],"missions":[]},
 "wallet":{"coins":60,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0}}
```

Comprar un planeta (`{"kind":"pack","id":"animales"}`):

```json
{"purchase":{"id":7,"kind":"pack","itemId":"animales","qty":1,"currency":"coins","price":500,"basePrice":500,"offer":false},
 "rewards":{"coins":60,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":["animales"],"achievements":[{"id":"primer-planeta","name":"Nuevo mundo","icon":"🪐","tier":1,"tierName":"unico","description":"Consigue un planeta nuevo.","reward":{"coins":60,"gems":0}}],"missions":[]},
 "wallet":{"coins":2730,"gems":45,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0}}
```

Comprar un paquete de profe (`{"kind":"pack","id":"custom:2"}`): `purchase` tiene la misma forma, con `itemId: "custom:2"`. No sale en
`rewards.packs` (no es un planeta ni mueve los logros de planetas); vuelve a pedir `teacherPacks`. A los profes no les hace falta comprarlos.

- `purchase.price` es el total cobrado (unidad × `qty`); `basePrice` el total sin oferta; `offer`
  indica si se aplicó la oferta del día.
- `rewards` trae lo comprado (`packs`, `items`, `powerups` o `chests`) y, si la compra ha
  conseguido algún logro, el logro y sus monedas/gemas. Los cofres comprados quedan en el
  inventario sin abrir (§6). `wallet` ya descuenta el precio y suma los premios.

Errores (reales):

```json
{"error":{"code":"not_enough_coins","message":"No tienes suficientes monedas."}}
{"error":{"code":"validation","message":"«cantidad» debe ser entre 1 y 10.","details":{"field":"qty"}}}
{"error":{"code":"already_owned","message":"¡Ese planeta ya es tuyo!"}}
{"error":{"code":"locked","message":"Ese planeta no se vende. Se consigue al llegar al nivel 8."}}
{"error":{"code":"locked","message":"Eso no se vende. Se consigue al llegar al nivel 15."}}
{"error":{"code":"not_found","message":"Ese planeta no existe."}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `kind`/`id`/`qty` ausentes o no válidos (`details.field`); `qty` distinto de 1 en planetas y cosméticos; más de 5 cofres |
| 400 | `not_enough_coins` / `not_enough_gems` | no llega el saldo (no se cobra nada) |
| 403 | `locked` | existe pero no se vende (se consigue por nivel, estrellas, días que ha venido, logro, liga o cofre; el cofre de madera); o planeta o paquete de profe apagado (`reason: "pack_off"`, §22) |
| 404 | `not_found` | ese planeta, objeto, comodín o cofre no existe; o ese paquete de profe nunca se ha puesto en la tienda |
| 409 | `already_owned` | ya tiene ese planeta, paquete o cosmético; o quien compra es profe y no le hace falta (planetas, cosméticos, guías y emotes: `reason: "by_teacher"`, «Ya lo tienes abierto por ser profe: no te hace falta comprarlo.»). No se cobra |
| 409 | `conflict` | no caben más comodines de ese tipo (tope 99) |

## 6. Inventario y cofres (`/api/inventory`)

<!-- área: economía/meta -->

Todas requieren sesión.

### `GET /api/inventory`

La colección del jugador: lo equipado, todos los cosméticos (los que tiene y los que no), comodines
y cofres sin abrir.

```json
{"equipped":{"avatar":"lumi","frame":"basico","theme":"galaxia","title":"novato"},
 "items":{"avatar":[{"kind":"avatar","id":"lumi","name":"Lumi","rarity":"comun","obtain":{"type":"free"},"owned":true,"equipped":true,"state":"owned","price":null,"canAfford":false,"howTo":"Es gratis: lo tienes desde el principio."}],"frame":[],"theme":[],"title":[]},
 "counts":{"avatar":{"owned":6,"total":28},"frame":{"owned":2,"total":12},"theme":{"owned":1,"total":9},"title":{"owned":1,"total":15}},
 "powerups":{"fifty":4,"freeze":2,"double":0,"shield":1,"skip":0},
 "chests":[{"id":4,"type":"silver","name":"Cofre de plata","icon":"🎁","source":"purchase","createdAt":"2026-12-20T16:13:49.614Z"},
           {"id":5,"type":"silver","name":"Cofre de plata","icon":"🎁","source":"purchase","createdAt":"2026-12-20T16:13:49.614Z"},
           {"id":6,"type":"gold","name":"Cofre de oro","icon":"👑","source":"purchase","createdAt":"2026-12-20T16:13:49.617Z"}]}
```

- `items.<kind>[]`: exactamente las mismas entradas que en `GET /api/shop` (ejemplo recortado: vienen
  todos los del catálogo, con `owned`/`equipped`/`state`/`howTo`).
- `counts`: cuántos tiene de cada tipo, para «6 / 28». No cuenta los que llevan `byTeacher` (docs/CONTROL.md §1.6): se los puede poner, pero no son suyos.
- `chests[]`: cofres pendientes, del más antiguo al más nuevo. `id` es el número que se usa para
  abrirlo; `source` es una etiqueta interna de dónde salió (`purchase`, `daily_reward`, `wheel`,
  `missions_daily_bonus`...); no es para enseñarla.

### `POST /api/inventory/equip`

Cuerpo: `{ "kind": "avatar"|"frame"|"theme"|"title", "id": "<id>" }`. Solo se puede equipar algo
que ya se tiene.

```json
{"equipped":{"avatar":"lumi","frame":"cielo","theme":"galaxia","title":"novato"}}
```

Errores: `400 validation` (`kind` o `id` no válidos), `404 not_found` (no existe en el catálogo) y
`403 locked` (existe pero no es suyo):

```json
{"error":{"code":"locked","message":"Todavía no tienes ese objeto."}}
{"error":{"code":"not_found","message":"Ese objeto no existe."}}
```

### `POST /api/inventory/chests/:id/open`

Abre un cofre del jugador (`:id` = `chests[].id`). Sin cuerpo. El contenido lo sortea el servidor.

```json
{"chest":{"id":4,"type":"silver","name":"Cofre de plata","icon":"🎁"},
 "contents":[{"type":"coins","amount":264},
             {"type":"powerup","id":"double","qty":2},
             {"type":"item","kind":"theme","id":"atardecer","name":"Atardecer","rarity":"comun","duplicate":false,"coins":0}],
 "rewards":{"coins":294,"gems":0,"xp":0,"levelUps":[],"powerups":{"double":2},"chests":[],"items":[{"kind":"theme","id":"atardecer"}],"packs":[],"achievements":[{"id":"cofres-1","name":"Abrecofres","icon":"📦","tier":1,"tierName":"bronce","description":"Abre 1 cofre.","reward":{"coins":30,"gems":0}}],"missions":[]},
 "wallet":{"coins":2274,"gems":30,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0}}
```

Un cofre de oro en el que el objeto ha salido **repetido** (se convierte en monedas):

```json
{"chest":{"id":9,"type":"gold","name":"Cofre de oro","icon":"👑"},
 "contents":[{"type":"coins","amount":537},{"type":"powerup","id":"double","qty":2},{"type":"powerup","id":"skip","qty":1},{"type":"gems","amount":5},
             {"type":"item","kind":"avatar","id":"galaxia","name":"Galaxia","rarity":"legendario","duplicate":true,"coins":600}],
 "rewards":{"coins":1137,"gems":5,"xp":0,"levelUps":[],"powerups":{"double":2,"skip":1},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":3128,"gems":597,"xp":110,"level":2,"xpInLevel":50,"xpToNext":100,"trophies":0}}
```

`contents` es la lista para **animar la apertura**, en el orden en que debe aparecer:

| `type` | Campos | Significado |
|---|---|---|
| `coins` | `amount` | monedas |
| `gems` | `amount` | gemas |
| `powerup` | `id`, `qty` | comodines (`id` de `POWERUPS`) |
| `item` | `kind`, `id`, `name`, `rarity`, `duplicate`, `coins` | cosmético. Si `duplicate` es `true` ya lo tenía y recibe `coins` a cambio (común 60, raro 150, épico 300, legendario 600); si es `false`, `coins` vale 0 y el objeto es nuevo |
| `pack` | `id`, `name`, `emoji` | ¡un planeta nuevo! (solo cofre de oro, de entre los de pago que aún no tiene) |
| `emote` | `id`, `name`, `rarity` | un emote que le faltaba (§30), siempre el último de la lista. Una pestaña anterior pinta un regalo que pone «Sorpresa»; al recargar lo ve en `notices.emotes` |

`rewards` es la suma de todo lo anterior (más los logros que haya provocado abrirlo) y `wallet` el
saldo resultante.

Qué puede salir:

| Cofre | Contenido |
|---|---|
| `wood` | 40–120 monedas; 30 % de 1 comodín |
| `silver` | 120–300 monedas; 1–2 comodines; 20 % de 1–3 gemas; 15 % de un objeto común o raro |
| `gold` | 300–600 monedas; 2–3 comodines; 3–8 gemas; un objeto legendario (8 %) o raro/épico (40 %); 4 % de un planeta de pago nuevo |

Además, en un sorteo **aparte y al final**, que no cambia nada de lo de arriba: un emote de los que le falten, con un 4 % en el de madera, un 10 % en el de plata y un 25 % en el de oro
(`CHEST_EMOTE_CHANCE`, `shared/emotes.js`). Nunca sale uno repetido; cuando los tiene todos, no se sortea. No está en `loot`: se dice en la ayuda.

Errores: `400 validation` (`:id` no es un número entero positivo) y `404 not_found` si el cofre no
existe, es de otro jugador o ya se abrió:

```json
{"error":{"code":"not_found","message":"Ese cofre no está en tu colección."}}
```

## 7. Recompensa diaria y ruleta (`/api/daily`)

<!-- área: economía/meta -->

Todas requieren sesión. Los **días que ha venido** los cuenta la base en la primera petición del día
(`newDay` en §3); aquí se **reclama** el premio de hoy y se gira la ruleta.

### `GET /api/daily`

```json
{"day":"2026-12-20","nextDayInMs":24370416,
 "loginReward":{"available":true,"claimedToday":false,"cycleDay":1,"streak":1,"bestStreak":1,"shieldAvailable":true,
  "calendar":[{"day":1,"coins":50,"gems":0,"powerup":null,"chest":null,"state":"available"},
              {"day":2,"coins":75,"gems":0,"powerup":null,"chest":null,"state":"upcoming"},
              {"day":3,"coins":100,"gems":0,"powerup":"fifty","chest":null,"state":"upcoming"},
              {"day":4,"coins":125,"gems":0,"powerup":null,"chest":null,"state":"upcoming"},
              {"day":5,"coins":150,"gems":2,"powerup":null,"chest":null,"state":"upcoming"},
              {"day":6,"coins":200,"gems":0,"powerup":"shield","chest":null,"state":"upcoming"},
              {"day":7,"coins":300,"gems":5,"powerup":null,"chest":"gold","state":"upcoming"}]},
 "wheel":{"available":true,"off":false,"spinsLeft":1,"spinsPerDay":1,
  "sectors":[{"index":0,"kind":"coins","amount":40,"label":"40 monedas","icon":"🪙"},
             {"index":1,"kind":"powerup","amount":1,"label":"Comodín Saltar","icon":"⏭️","powerup":"skip"},
             {"index":2,"kind":"coins","amount":80,"label":"80 monedas","icon":"🪙"},
             {"index":3,"kind":"gems","amount":2,"label":"2 gemas","icon":"💎"},
             {"index":4,"kind":"coins","amount":150,"label":"150 monedas","icon":"🪙"},
             {"index":5,"kind":"powerup","amount":1,"label":"Comodín 50/50","icon":"✂️","powerup":"fifty"},
             {"index":6,"kind":"chest","amount":1,"label":"Cofre de madera","icon":"📦","chest":"wood"},
             {"index":7,"kind":"coins","amount":300,"label":"¡300 monedas!","icon":"🪙"}],
  "lastResult":null}}
```

`loginReward`:

| Campo | Significado |
|---|---|
| `available` | hoy todavía no la ha reclamado (lo mismo que el aviso `dailyReward` de `/api/me`) |
| `claimedToday` | ya reclamada hoy |
| `cycleDay` | casilla 1–7 que toca hoy: la siguiente a la última **recogida**, y después de la 7, la 1. Da igual cuántos días pasen entre una y otra. Si un día entra y no la recoge, le espera la misma. Con la de hoy ya recogida, es esa |
| `streak` | los días que ha venido |
| `bestStreak`, `shieldAvailable` | lo mismo que `streak`, y siempre `true`: los lee la versión 13, que aún puede estar abierta en una pestaña |
| `calendar[]` | los 7 premios (`DAILY_LOGIN_REWARDS`): `coins`, `gems`, `powerup` (id o `null`), `chest` (tipo o `null`) y `state`: `"past"` (los anteriores de esta vuelta), `"available"` (hoy, sin reclamar), `"claimed"` (hoy, reclamado) o `"upcoming"` |

`wheel`:

| Campo | Significado |
|---|---|
| `available`, `spinsLeft`, `spinsPerDay` | queda tirada hoy (1 gratis al día; aviso `wheel` de `/api/me`) |
| `off` | el profe ha apagado la ruleta (§22): `available` es `false` aunque quede tirada. La recompensa diaria sigue igual |
| `sectors[]` | los 8 sectores **de hoy** (cambian cada día y son los mismos para todos: `wheelSectors` en `server/data/loot.js`) **en el orden en que hay que dibujarlos** (sentido horario desde arriba, todos del mismo tamaño). `kind`: `coins`/`gems` (`amount`), `powerup` (campo `powerup` con el id), `chest` (campo `chest` con el tipo) o `help` (ayuda de crucigramas; campo `help`: `letter`, `column`, `sweep` o `word`; llega en `rewards.helps`). `star: true` solo en el premio estrella. `label` e `icon` listos para pintar |
| `lastResult` | `null` o el sector que ha tocado hoy, entero: `{"index":4,"kind":"coins","amount":150,"label":"150 monedas","icon":"🪙"}`. `sectors[index]` es siempre ese mismo |

### `POST /api/daily/claim`

Reclama la recompensa de hoy. Sin cuerpo (cualquier cuerpo se ignora: el día lo decide el servidor).

```json
{"day":"2026-12-20","cycleDay":1,"streak":1,
 "reward":{"day":1,"coins":50,"gems":0,"powerup":null,"chest":null},
 "rewards":{"coins":50,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":110,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0}}
```

`reward` es la casilla del calendario reclamada; `rewards` lo realmente entregado (puede traer
además logros). Un cofre (día 7) queda en el inventario para abrirlo (§6).

Error si ya se reclamó hoy:

```json
{"error":{"code":"conflict","message":"Ya has recogido la recompensa de hoy. ¡El próximo día que entres te espera otra!"}}
```

### `POST /api/daily/wheel/spin`

Gira la ruleta. Sin cuerpo. El servidor decide el sector; el cliente anima hasta `index`.

```json
{"day":"2026-12-20","index":0,
 "sector":{"index":0,"kind":"coins","amount":40,"label":"40 monedas","icon":"🪙"},
 "rewards":{"coins":60,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"ruleta-1","name":"Girando, girando","icon":"🎡","tier":1,"tierName":"bronce","description":"Gira la ruleta diaria 1 vez.","reward":{"coins":20,"gems":0}}],"missions":[]},
 "wallet":{"coins":170,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0}}
```

(En el ejemplo `rewards.coins` es 60: 40 del sector + 20 del logro de la primera tirada.)

Error si hoy ya ha girado:

```json
{"error":{"code":"conflict","message":"Hoy ya has girado la ruleta. ¡Mañana tienes otra tirada!"}}
```

Con la ruleta apagada por el profe: `403 locked`, `reason: "mode_off"` (§22).

## 8. Misiones (`/api/missions`)

<!-- área: economía/meta -->

Todas requieren sesión. Cada jugador tiene **3 misiones diarias** (cambian con el día de juego) y
**3 semanales** (de lunes a domingo). El servidor las elige (las mismas durante todo el periodo) y
las hace avanzar solo, con lo que pasa en las partidas. Una misión completada hay que
**reclamarla** para cobrar; las no reclamadas se pierden al cambiar el periodo. Al reclamar las 3
diarias cae de regalo un **cofre de madera**.

Si el profe apaga algo (§22), no se reparten misiones que lo necesiten, y las que estén sin terminar y ya no se puedan hacer se
**cambian por otras** en el mismo hueco (`slot`), con el progreso a cero. Las completadas no se tocan. Por eso conviene volver a pedir
`GET /api/missions` al recibir `control_changed`.

### `GET /api/missions`

```json
{"day":"2026-12-20","week":"2026-W51",
 "daily":{"missions":[
   {"id":"d-planetas-3","period":"daily","slot":0,"icon":"🪐","name":"Juega en 3 planetas distintos","progress":1,"target":3,"completed":false,"claimed":false,"claimable":false,"reward":{"coins":50,"xp":30,"gems":0},"completedAt":null},
   {"id":"d-supervivencia-10","period":"daily","slot":1,"icon":"❤️","name":"Acierta 10 preguntas en una partida de Supervivencia","progress":0,"target":10,"completed":false,"claimed":false,"claimable":false,"reward":{"coins":50,"xp":40,"gems":0},"completedAt":null},
   {"id":"d-partidas-3","period":"daily","slot":2,"icon":"🎮","name":"Juega 3 partidas","progress":3,"target":3,"completed":true,"claimed":false,"claimable":true,"reward":{"coins":40,"xp":30,"gems":0},"completedAt":"2026-12-20T16:13:49.762Z"}],
  "bonus":{"chest":"wood","claimed":0,"total":3,"granted":false},
  "resetsInMs":24370234},
 "weekly":{"missions":[
   {"id":"w-online-3","period":"weekly","slot":0,"icon":"🏅","name":"Gana 3 batallas online","progress":0,"target":3,"completed":false,"claimed":false,"claimable":false,"reward":{"coins":250,"xp":120,"gems":3},"completedAt":null},
   {"id":"w-dias-4","period":"weekly","slot":1,"icon":"🗓️","name":"Juega al menos una partida 4 días distintos","progress":1,"target":4,"completed":false,"claimed":false,"claimable":false,"reward":{"coins":250,"xp":120,"gems":3},"completedAt":null},
   {"id":"w-perfectas-3","period":"weekly","slot":2,"icon":"💯","name":"Termina 3 partidas sin ningún fallo","progress":2,"target":3,"completed":false,"claimed":false,"claimable":false,"reward":{"coins":250,"xp":120,"gems":3},"completedAt":null}],
  "resetsInMs":24370234},
 "claimable":1}
```

| Campo | Significado |
|---|---|
| `missions[]` | `id`, `period` (`daily`/`weekly`), `slot` (0–2, orden fijo), `icon`, `name` (texto listo), `progress`/`target` (barra; `progress` nunca pasa de `target`), `completed`, `claimed`, `claimable` (= completada y sin reclamar), `reward` (`coins`, `xp`, `gems`), `completedAt` |
| `daily.bonus` | cofre de regalo por reclamar las 3 diarias: `claimed`/`total` (cuántas lleva reclamadas) y `granted` (ya entregado hoy) |
| `resetsInMs` | milisegundos hasta que cambian (fin del día / fin de la semana) |
| `claimable` | total de misiones por reclamar (lo mismo que el aviso `missions` de `/api/me`) |

Cuando una misión se completa durante una partida, aparece en `rewards.missions[]` de esa
respuesta (misma forma que arriba, con `claimable: true`), para avisar con un globo. Completarla
**no** da el premio: hay que reclamarla.

### `POST /api/missions/:id/claim`

Reclama una misión completada (`:id` = `missions[].id`). Sin cuerpo.

```json
{"mission":{"id":"d-partidas-3","period":"daily","slot":2,"icon":"🎮","name":"Juega 3 partidas","progress":3,"target":3,"completed":true,"claimed":true,"claimable":false,"reward":{"coins":40,"xp":30,"gems":0},"completedAt":"2026-12-20T16:13:49.762Z"},
 "bonus":false,
 "rewards":{"coins":40,"gems":0,"xp":30,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":3393,"gems":40,"xp":380,"level":4,"xpInLevel":80,"xpToNext":180,"trophies":0}}
```

`bonus` es `true` cuando con esta reclamación se han completado las 3 diarias: entonces
`rewards.chests` trae `"wood"` (queda en el inventario, §6).

Errores (reales):

```json
{"error":{"code":"conflict","message":"Todavía no has completado esa misión. ¡Ya casi la tienes!"}}
{"error":{"code":"conflict","message":"Ya has recogido ese premio."}}
{"error":{"code":"not_found","message":"Esa misión no está entre tus misiones de ahora."}}
```

`400 validation` si `:id` no tiene forma de id (minúsculas, cifras y guiones, máx. 40).

### `POST /api/missions/claim-all`

Reclama de una vez todas las que estén completadas (diarias y semanales). Sin cuerpo. Si no hay
ninguna responde `200` con `claimed: []` y `rewards` a cero.

```json
{"claimed":[
   {"id":"d-partidas-3","period":"daily","slot":0,"icon":"🎮","name":"Juega 3 partidas","progress":3,"target":3,"completed":true,"claimed":true,"claimable":false,"reward":{"coins":40,"xp":30,"gems":0},"completedAt":"2026-12-20T16:17:12.056Z"},
   {"id":"d-combo-8","period":"daily","slot":1,"icon":"🌩️","name":"Consigue un combo de 8 aciertos seguidos","progress":8,"target":8,"completed":true,"claimed":true,"claimable":false,"reward":{"coins":60,"xp":40,"gems":0},"completedAt":"2026-12-20T16:17:12.056Z"},
   {"id":"d-contrarreloj-8","period":"daily","slot":2,"icon":"⏱️","name":"Acierta 8 preguntas en un Contrarreloj","progress":8,"target":8,"completed":true,"claimed":true,"claimable":false,"reward":{"coins":50,"xp":40,"gems":0},"completedAt":"2026-12-20T16:17:12.056Z"}],
 "bonus":true,
 "rewards":{"coins":200,"gems":0,"xp":110,"levelUps":[{"level":2,"rewards":{"coins":50,"gems":1,"powerups":{},"chests":[],"items":[{"kind":"frame","id":"fugaz"}],"packs":[]}}],"powerups":{},"chests":["wood"],"items":[],"packs":[],"achievements":[{"id":"dia-completo-1","name":"Día completo","icon":"🗓️","tier":1,"tierName":"bronce","description":"Completa las 3 misiones diarias en un día.","reward":{"coins":50,"gems":0}}],"missions":[]},
 "wallet":{"coins":400,"gems":6,"xp":110,"level":2,"xpInLevel":50,"xpToNext":100,"trophies":0}}
```

(En el ejemplo: 150 monedas de las tres misiones + 50 del logro «Día completo» = `rewards.coins`
200; las 50 de subir al nivel 2 van aparte en `levelUps`, y `wallet` ya lo incluye todo.)

## 9. Logros (`/api/achievements`)

<!-- área: economía/meta -->

Todas requieren sesión. Hay 68 logros en 9 categorías; muchos tienen tres niveles (bronce, plata,
oro). El servidor los concede **solo y al momento** (jugando, comprando, entrando cada día...) y
**paga su recompensa automáticamente**: no hay que reclamar nada. Cada logro conseguido llega en
`rewards.achievements[]` de la respuesta que lo provocó:

```json
{"id":"primer-acierto","name":"Primer acierto","icon":"🌱","tier":1,"tierName":"unico","description":"Acierta tu primera pregunta.","reward":{"coins":20,"gems":0}}
```

- `tier` (1–3) y `tierName`: `"bronce"`, `"plata"`, `"oro"`, o `"unico"` en los logros de un solo
  nivel. Si de golpe se consiguen varios niveles del mismo logro, llega una entrada por nivel.
- `reward` es informativo: esas monedas y gemas **ya están sumadas** en `rewards.coins` /
  `rewards.gems` (también si el logro saltó dentro de una subida de nivel: `levelUps[].rewards` lleva solo
  el premio del nivel) y en `wallet`.
- Lo que el logro desbloquee (títulos, marcos, planetas...) llega en `rewards.items` /
  `rewards.packs` de la misma respuesta.

### `GET /api/achievements`

```json
{"achievements":[
  {"id":"primer-acierto","icon":"🌱","name":"Primer acierto","category":"aciertos","description":"Acierta tu primera pregunta.","tier":1,"maxTier":1,"tierName":"unico","completed":true,"progress":1,"target":1,"unlockedAt":"2026-12-20T16:13:49.645Z","isNew":true,
   "tiers":[{"tier":1,"name":"unico","target":1,"reward":{"coins":20,"gems":0},"achieved":true}],"unlocks":[]},
  {"id":"aciertos-500","icon":"🧠","name":"Cerebrito","category":"aciertos","description":"Acierta 500 preguntas.","tier":0,"maxTier":3,"tierName":null,"completed":false,"progress":29,"target":500,"unlockedAt":null,"isNew":false,
   "tiers":[{"tier":1,"name":"bronce","target":500,"reward":{"coins":200,"gems":2},"achieved":false},{"tier":2,"name":"plata","target":1500,"reward":{"coins":400,"gems":4},"achieved":false},{"tier":3,"name":"oro","target":4000,"reward":{"coins":800,"gems":8},"achieved":false}],
   "unlocks":[{"kind":"title","id":"cerebrito","name":"Cerebrito"},{"kind":"pack","id":"records","name":"Planeta Récord"}]},
  {"id":"combo-15","icon":"🚀","name":"Imparable","category":"habilidad","description":"Acierta 15 preguntas seguidas.","tier":0,"maxTier":3,"tierName":null,"completed":false,"progress":10,"target":15,"unlockedAt":null,"isNew":false,
   "tiers":[{"tier":1,"name":"bronce","target":15,"reward":{"coins":200,"gems":2},"achieved":false},{"tier":2,"name":"plata","target":20,"reward":{"coins":350,"gems":4},"achieved":false},{"tier":3,"name":"oro","target":30,"reward":{"coins":600,"gems":8},"achieved":false}],
   "unlocks":[{"kind":"title","id":"imparable","name":"Imparable"}]}],
 "categories":[{"id":"aciertos","name":"Sabiduría","icon":"🧠"},{"id":"habilidad","name":"Habilidad","icon":"⚡"},{"id":"campana","name":"Campaña","icon":"🪐"},{"id":"modos","name":"Modos de juego","icon":"🎲"},{"id":"online","name":"Batallas online","icon":"⚔️"},{"id":"coleccion","name":"Colección","icon":"🎒"},{"id":"constancia","name":"Constancia","icon":"🔥"},{"id":"social","name":"Amigos","icon":"🤝"}],
 "summary":{"total":50,"unlocked":9,"completed":7,"tiersTotal":108,"tiersUnlocked":9,"new":9}}
```

(Ejemplo recortado: `achievements` trae los 50, agrupables por `category` en el orden de
`categories`.)

| Campo | Significado |
|---|---|
| `tier` / `maxTier` | nivel conseguido (0 = ninguno) y cuántos tiene (1 o 3) |
| `tierName` | nombre del nivel conseguido (`null` si ninguno) |
| `completed` | tiene el último nivel |
| `progress` / `target` | avance hacia el **siguiente** nivel (o el último si ya está completo); `progress` nunca pasa de `target` |
| `description` | texto del nivel que está persiguiendo (o del último conseguido si ya está completo) |
| `unlockedAt` | cuándo consiguió su primer nivel (`null` si ninguno) |
| `isNew` | conseguido (o subido de nivel) y todavía no marcado como visto |
| `tiers[]` | todos los niveles: `tier`, `name`, `target`, `reward` (`coins`, `gems`) y `achieved` |
| `unlocks[]` | qué regala el logro al conseguir su primer nivel: cosméticos (`kind` = `avatar`/`frame`/`theme`/`title`) y planetas (`kind: "pack"`) |
| `summary` | `total` de logros, `unlocked` (con algún nivel), `completed` (con todos), niveles totales y conseguidos, y `new` (lo mismo que el aviso `achievements` de `/api/me`) |

### `POST /api/achievements/seen`

Marca como vistos todos los logros nuevos (llámalo al abrir la pantalla de logros). Sin cuerpo.
Devuelve cuántos ha marcado; después el aviso `achievements` de `/api/me` vale 0.

```json
{"seen":9}
```

No existe ninguna ruta para reclamar o concederse un logro.

## 10. Partidas individuales (`/api/games`)

<!-- área: partidas individuales -->

Motor de partidas individuales (SPEC §5). El servidor guarda la partida, lleva el tiempo y corrige;
el cliente solo pinta lo que recibe. Todas las rutas necesitan sesión (`401 unauthorized` si no).
Código: `server/services/games.js` (+ `soloEngine.js`, `powerups.js`, `adaptive.js`, `solo/`).

**Resumen de rutas**

| Método y ruta | Para qué |
|---|---|
| `POST /api/games` | crear partida (cualquier modo) |
| `GET /api/games/current` | partida en curso (reanudar tras recargar) |
| `POST /api/games/current/next` | pedir la siguiente pregunta (arranca su reloj) |
| `POST /api/games/current/answer` | responder a la pregunta en curso |
| `POST /api/games/current/powerup` | usar un comodín |
| `POST /api/games/current/lifeline` | Escalera estelar: gastar uno de sus tres comodines (§10.9) |
| `POST /api/games/current/finish` | terminar cobrando (contrarreloj y supervivencia; en la Escalera estelar, plantarse) |
| `POST /api/games/current/abandon` | abandonar (sin premios; los deberes, §21.3, se quedan a medias; en la Escalera estelar, con algún peldaño, es plantarse) |
| `GET /api/games/last` | resumen de la última partida que **contó** (no las abandonadas) |
| `GET /api/games/records` | récords personales por modo |
| `GET /api/games/overview` | todo lo necesario para la pantalla «Jugar» en una sola petición |

Relacionadas: mapa de la Campaña (§11), repaso y reto diario (§12).

### 10.1 Cómo funciona una partida

- **Una partida por jugador.** Crear otra con una en marcha da `409 game_in_progress`
  (`details.gameId`, `details.mode`): hay que terminarla o abandonarla. Una partida sin actividad
  durante 15 minutos se cierra sola como abandonada (`game.expiresInMs` dice cuánto le queda; en la
  Escalera estelar son 30 minutos y se cierra como plantada, §10.9). La partida sobrevive a un reinicio del servidor. Si con él ha
  cambiado la pregunta que estaba en juego por otra del mismo id, se sirve otra vez, con todo su tiempo y otro `seq`.
- **Fases** (`game.phase`):

  ```
  POST /api/games ──► question ──answer──► feedback ──next──► question ... ──► finished
        (hold:true) ► ready ──next──► question
  ```

  - `question`: hay una pregunta en juego y su reloj corre.
  - `feedback`: ya está corregida; **no corre ningún reloj**. El cliente enseña la explicación el
    tiempo que quiera y luego llama a `next`.
  - `ready`: partida creada con `hold: true`, aún sin pregunta (para la cuenta atrás «3, 2, 1»).
  - `finished`: la respuesta que la termina trae `summary`, `rewards` y `wallet`; después ya no
    existe partida en curso (`GET /current` devuelve `game: null`).
- **Atajo `advance: true`** al responder: la siguiente pregunta llega en la misma respuesta y su
  reloj empieza ya (sin fase `feedback`). En **contrarreloj** siempre es así, se pida o no.
- **`seq`**: cada pregunta servida lleva un número de serie `question.seq` que hay que devolver al
  responder. Sube con cada pregunta nueva y también al usar «Saltar» o gastar el «Escudo»
  (`question.number` es la posición 1..N en la partida y no cambia en esos casos). **`seq` vuelve a
  empezar en 1 en cada partida**: para que una petición rezagada de una partida anterior (otra
  pestaña, un reintento tardío, un temporizador de la pantalla vieja) no se aplique a la nueva,
  envía también **`gameId`** (= `game.id`) en `answer`, `powerup`, `next`, `finish` y `abandon`.
  Es opcional; si viene y no es la partida en curso, la respuesta es
  `409 conflict` con `details.reason = "not_current"` (y `details.gameId` = la partida en curso):
  no se aplica nada, vuelve a pedir `GET /current`.
- **Tiempo**: lo lleva el servidor. `question.timeLimitMs` es el total y `question.remainingMs` lo
  que queda **en el momento de la respuesta**: el cliente cuenta hacia atrás desde ahí con su propio
  reloj (no compares con `serverTime`). Límite por dificultad de la pregunta (`DIFFICULTIES[d].seconds`):
  25 s / 20 s / 20 s / 20 s (ver `shared/constants.js`), por lo que pida su formato (`timeFactor`). Cuando el contador del cliente llega a cero debe enviar `answer: null`. Una
  respuesta que llega hasta **1,5 s** después del límite todavía vale; más tarde cuenta como tiempo
  agotado (fallo) aunque fuese la correcta.
- **Puntos**: `pointsForAnswer` de `shared/constants.js` (dificultad, rapidez y combo desde la 3.ª
  seguida). Fallo o tiempo agotado = 0 puntos y la racha vuelve a 0.
- **La respuesta correcta y la explicación nunca viajan antes de contestar.** De una pregunta en
  juego solo se envían las claves del objeto `question` de abajo.

### 10.2 Objetos comunes

Todas las rutas de partida devuelven `{ game, question, finished, serverTime }` más lo propio de
cada una (`result`, `summary`, `rewards`, `wallet`, `powerup`, `effect`, `abandoned`).

**`game`** (estado público):

```json
{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"question","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":0,"total":10,"correct":0,"wrong":0,"score":0,"streak":0,"maxStreak":0,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899999}
```

| Clave | Significado |
|---|---|
| `id` | identificador de la partida |
| `mode` | `classic` · `timeattack` · `survival` · `ladder` (Escalera estelar, §10.9) · `adventure` · `daily` · `review` · `homework` |
| `phase` | `ready` · `question` · `feedback` · `finished` |
| `packIds` | planetas (y paquetes de profe, `custom:<n>`) de los que salen las preguntas |
| `teacherPacks` | nombre y aspecto de los paquetes de profe de esta partida `[{ id, name, emoji, colors, style }]` (`[]` si no hay): el alumno puede estar jugando uno que no tiene (deberes) o que ya se ha borrado |
| `difficulty` | la elegida: `1`, `2`, `3`, `4` (Experto) o `"auto"` |
| `currentDifficulty` | dificultad (1–4) de la próxima pregunta; cambia con `auto`, en supervivencia y con el jefe |
| `answered`, `correct`, `wrong`, `score`, `streak`, `maxStreak` | marcador |
| `total` | nº de preguntas de la partida; `null` en contrarreloj y supervivencia (sin fin) |
| `lives`, `maxLives` | vidas (supervivencia y jefe); `null` en el resto |
| `clock` | solo contrarreloj: `{ totalMs, remainingMs, running, bonusMs, penaltyMs, maxMs, roomMs }`; `null` en el resto. `maxMs` = lo más que puede durar la partida (180000); `roomMs` = lo que aún se puede alargar el reloj (`0` = ha llegado al tope: ya no se suman segundos) |
| `powerups.allowed` | `false` en el reto diario, en los deberes y en la Escalera estelar (tiene sus propios comodines) |
| `powerups.used` | comodines usados en la partida, en orden |
| `powerups.remainingInGame` | cuántos más se pueden usar (máx. `POWERUP_LIMITS.perGame` = 3) |
| `powerups.usedOnQuestion` | ya se ha usado uno en la pregunta en juego (máx. 1 por pregunta) |
| `powerups.inventory` | comodines que le quedan al jugador `{ id: cantidad }` |
| `adventure` | `{ packId, level, boss }` en la Campaña (modo `adventure`); `null` en el resto |
| `trial` | `true` si es la «prueba del día» de un planeta bloqueado |
| `dailyDay` | día de juego del reto diario; `null` en el resto |
| `homework` | datos de los deberes (§21.3); `null` en el resto |
| `canFinish` | se puede llamar a `finish` (contrarreloj y supervivencia; en la Escalera estelar, igual que `ladder.canWalk`) |
| `ladder` | **solo viene en la Escalera estelar**: por dónde va y qué se juega (§10.9) |
| `startedAt`, `expiresInMs` | cuándo se creó y cuánto falta para que caduque por inactividad |

**`question`** (pregunta en juego; `null` si no hay):

```json
{"seq":2,"number":2,"id":"mates-2-001","packId":"mates","d":2,"t":"multiple","q":"¿Cuánto es 7 × 8?","options":["63","54","56","48"],"timeLimitMs":20000,"remainingMs":19990,"eliminated":[0,3],"powerup":"fifty","double":false,"shield":false,"secondChance":false}
```

| Clave | Significado |
|---|---|
| `seq` | número de serie; hay que devolverlo en `answer` |
| `number` | posición en la partida (1..N) |
| `id`, `packId`, `d` | pregunta, planeta y dificultad (1–4; 4 = Experto) |
| `t` | `multiple` (4 opciones), `truefalse`, `match`, `order`, `write` (§0.5), `tap` (§0.7), `clock` o `pay` (§0.8) |
| `q` | enunciado |
| `options` | 4 textos ya barajados; `null` en los demás tipos |
| `image`, `optionImages` | imágenes de la pregunta y de las opciones, o `null` (§0.4) |
| `map` | el mapa que hay que tocar, o `null` (§0.7) |
| `hands` | solo en `clock` y `pay`: el reloj o el monedero (§0.8) |
| `sound` | sonido de la pregunta, o `null` (§0.6) |
| `leadMs` | lo que falta para que el reloj empiece a correr (el sonido que queda por oír y 1,5 s); `0` sin sonido o si ya corre |
| `canSkipSound` | se puede usar «Ahora no puedo oír» en esta pregunta (`no-sound`, más abajo): lleva sonido, no se ha usado en esta partida y el escudo no se ha gastado ya en ella. En los deberes, solo si el sonido ya no existe (`sound.src` es `null`) |
| `timeLimitMs`, `remainingMs` | tiempo total y restante, sin contar `leadMs`: mientras `leadMs` no llega a 0, `remainingMs` no baja; ambos `null` en contrarreloj (solo cuenta `game.clock`) y en los deberes (sin prisas) |
| `eliminated` | índices de `options` quitados por el 50/50 o por un fallo con escudo (en la Escalera estelar, por «Mitad» o por Lumi) |
| `lifelines` | **solo viene en la Escalera estelar**: lo que han enseñado sus comodines en esta pregunta, en orden (§10.9) |
| `powerup` | comodín usado en esta pregunta, o `null` |
| `double` | esta pregunta vale el doble |
| `shield` | escudo puesto y sin gastar |
| `secondChance` | es el segundo intento tras fallar con escudo |

Con sonido (ejemplo real; las que no llevan traen `"sound":null,"leadMs":0,"canSkipSound":false`, que los demás ejemplos no repiten):

```json
{"seq":3,"number":3,"id":"ingles-1-302","packId":"ingles","d":1,"t":"multiple","q":"Escucha al animal. ¿Cómo se llama en inglés?","options":["Sheep","Pig","Cow","Horse"],"image":null,"optionImages":null,"sound":{"src":"/snd/q/30fd204f64b836debd41.mp3","ms":4000},"leadMs":5499,"timeLimitMs":25000,"remainingMs":25000,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false,"canSkipSound":true}
```

El reloj se agota `leadMs + remainingMs` después de recibirla. «Congelar» suma sus 10 s a `remainingMs`, también mientras suena. El segundo intento
del escudo no trae margen nuevo (`leadMs` es lo que quedara).

**Cómo se responde**: `multiple` → índice 0–3 de `options`; `truefalse` → `true` o `false`;
`match`, `order` y `write` → §0.5; tiempo agotado → `null`.

**`result`** (corrección de la última respuesta):

```json
{"seq":2,"number":2,"questionId":"mates-2-001","answer":1,"correct":false,"timedOut":false,"retry":false,"correctAnswer":2,"explanation":"Truco para recordarlo: las cifras van seguidas, 5, 6, 7 y 8. Así, 56 = 7 × 8.","points":0,"ms":17,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false}
```

| Clave | Significado |
|---|---|
| `seq`, `number`, `questionId` | a qué pregunta se refiere |
| `answer` | lo que contó el servidor (`null` si llegó fuera de tiempo) |
| `correct`, `timedOut` | acierto / tiempo agotado |
| `share`, `near` | parte acertada (0 a 1; en los tipos de siempre, 0 o 1; `null` si `retry`) y «¡Casi!» al escribir. Los ejemplos de esta sección no los repiten |
| `correctAnswer` | índice correcto en `options`, booleano en `truefalse`, o lo que dice §0.5 |
| `explanation` | explicación para enseñar |
| `reportId`, `reportRev` | solo a veces: para avisar de esa pregunta (§28) |
| `say` | qué se oía. Solo si la pregunta lleva sonido, y no con `retry` (§0.6) |
| `texts` | solo si la pregunta llevaba dibujos sin nombre («Dibujo 1»…) porque el nombre daba la respuesta: los de verdad, en el orden servido. Array, o `{ left, right }` en `match`. En `tap`, los nombres de las zonas por su número (§0.7). En `clock` y `pay`, con qué se explica el fallo (§0.8) |
| `points` | puntos ganados con esta respuesta |
| `ms` | tiempo que tardó, medido por el servidor. Con sonido, desde que acaba el margen `leadMs` (`0` si contestó antes) |
| `streak` | racha tras esta respuesta |
| `lifeLost` | se ha perdido una vida |
| `clockDeltaMs` | contrarreloj: `2000` por acierto (menos si ya no cabe entero en el tope de la partida; `0` si no cabe nada), `-3000` por fallo; `null` en el resto |
| `difficultyChange` | `1` / `-1` si la dificultad acaba de subir / bajar; `0` si no |
| `secondChance` | se contestó en el segundo intento del escudo |
| `clearedFromReview` | esta pregunta acaba de salir de la lista de repaso |
| `retry` | `true` = fallo perdonado por el escudo: la pregunta sigue en juego (ver §10.6) |

### `POST /api/games`

Crea la partida y sirve la primera pregunta.

```json
{"mode":"classic","packIds":["mates","lengua"],"difficulty":"auto"}
```

| Campo | Tipo | Notas |
|---|---|---|
| `mode` | texto | `classic`, `timeattack`, `survival`, `adventure`, `daily`, `review` o `homework` |
| `packIds` | lista de ids, sin repetir | **obligatorio** en `classic`, `timeattack` y `survival` (uno o varios planetas del jugador o paquetes de profe que tenga, `"custom:<n>"`, mezclados como quiera). Opcional en `review` (para repasar solo esos planetas). Se ignora en `daily` |
| `difficulty` | `1`, `2`, `3`, `4` (Experto) o `"auto"` | opcional; si falta se usa `settings.difficulty` (la última elegida). Se ignora en `daily` y `review` |
| `trial` | booleano | `true` = «prueba del día»: una partida `classic` con **un** planeta que aún no es del jugador; una al día |
| `packId`, `level` | texto, entero 1–10 | solo `adventure`: planeta y nivel (el 10 es el jefe) |
| `homeworkId` | entero | solo `homework` (obligatorio): qué deberes (§21.3). `packIds` y `difficulty` se ignoran |
| `hold` | booleano | `true` = crear sin servir la primera pregunta (fase `ready`); el reloj arranca con `next` |
| `formats` | `3` | qué formatos sabe enseñar el cliente: `1` = unir, ordenar y escribir (§0.5); `2` = además, tocar el mapa (§0.7); `3` = además, poner el reloj y pagar (§0.8). Mándalo siempre |
| `sounds` | `1` o `0` | el cliente sabe reproducir sonidos; `0` = el jugador no las quiere (§0.6). Mándalo siempre |

Al crear se guardan en `settings` el modo (`lastMode`), la dificultad (si se envió) y los planetas
(`lastPacks`, salvo en la prueba del día). Los deberes no cambian ninguno.

Respuesta `200` (partida clásica):

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"question","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":0,"total":10,"correct":0,"wrong":0,"score":0,"streak":0,"maxStreak":0,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899999},
 "question":{"seq":1,"number":1,"id":"mates-2-017","packId":"mates","d":2,"t":"multiple","q":"Un libro tiene 120 páginas y ya has leído 45. ¿Cuántas páginas te faltan?","options":["85","75","65","165"],"timeLimitMs":20000,"remainingMs":20000,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false},
 "finished":false,"serverTime":"2026-12-20T16:09:11.204Z"}
```

Con `{"mode":"timeattack","packIds":["mates"],"difficulty":1,"hold":true}`:

```json
{"game":{"id":"g_a6c31c9b10b19d1069","mode":"timeattack","phase":"ready","packIds":["mates"],"difficulty":1,"currentDifficulty":1,"answered":0,"total":null,"correct":0,"wrong":0,"score":0,"streak":0,"maxStreak":0,"lives":null,"maxLives":null,"clock":{"totalMs":60000,"remainingMs":60000,"running":false,"bonusMs":2000,"penaltyMs":3000,"maxMs":180000,"roomMs":120000},"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":true,"startedAt":"2026-12-20T16:09:11.350Z","expiresInMs":899999},
 "question":null,"finished":false,"serverTime":"2026-12-20T16:09:11.351Z"}
```

Errores (reales):

```json
{"error":{"code":"game_in_progress","message":"Ya tienes una partida en marcha. ¡Termínala o abandónala antes de empezar otra!","details":{"gameId":"g_ef94e7b0943c2b0170","mode":"classic"}}}
{"error":{"code":"validation","message":"«modo» no es una opción válida.","details":{"field":"mode"}}}
{"error":{"code":"validation","message":"«dificultad» no es una opción válida.","details":{"field":"difficulty"}}}
{"error":{"code":"locked","message":"Ese planeta todavía no es tuyo.","details":{"packId":"dinosaurios"}}}
{"error":{"code":"not_found","message":"Ese planeta no existe."}}
{"error":{"code":"locked","message":"Ese nivel todavía está cerrado. ¡Supera antes el anterior!","details":{"packId":"mates","level":3}}}
{"error":{"code":"validation","message":"Elige un nivel del planeta.","details":{"field":"level"}}}
{"error":{"code":"conflict","message":"Ya has jugado el reto de hoy. ¡Mañana hay uno nuevo!","details":{"reason":"daily_played"}}}
{"error":{"code":"conflict","message":"No tienes preguntas para repasar. ¡Muy bien!","details":{"reason":"nothing_to_review"}}}
{"error":{"code":"already_owned","message":"¡Ese planeta ya es tuyo! No necesitas la prueba.","details":{"packId":"mates"}}}
{"error":{"code":"validation","message":"La prueba del día solo vale para una partida rápida.","details":{"field":"trial"}}}
{"error":{"code":"conflict","message":"Ya has usado la prueba de hoy. ¡Mañana podrás probar otro planeta!","details":{"reason":"trial_used"}}}
{"error":{"code":"conflict","message":"Aquí solo hay preguntas con sonido, y las tienes apagadas. Enciéndelas en Ajustes › «Preguntas con sonido».","details":{"reason":"sounds_muted"}}}
{"error":{"code":"locked","message":"Aquí solo hay preguntas con sonido, y tu profe las ha apagado por ahora.","details":{"reason":"sounds_off"}}}
```

| HTTP | `code` | `details` | Cuándo |
|---|---|---|---|
| 409 | `game_in_progress` | `gameId`, `mode` | ya hay una partida en marcha |
| 400 | `validation` | `field`: `mode`, `packIds`, `difficulty`, `trial`, `packId`, `level`, `homeworkId`, `hold` | dato que falta o no vale («Elige al menos un planeta.», «Elige un planeta.», «La prueba del día es con un solo planeta.»...) |
| 404 | `not_found` | — | el planeta no existe |
| 403 | `locked` | `packId` (y `level`) | el planeta no es del jugador, o el nivel de la Campaña está cerrado (nunca con cuenta de profe: docs/CONTROL.md §1.6) |
| 403 | `locked` | `reason`: `"mode_off"` (`mode`), `"pack_off"` (`packId`), `"difficulty_off"` (`difficulty`) | el profe lo ha apagado (§22) |
| 409 | `already_owned` | `packId` | prueba del día con un planeta que ya es suyo o que tiene abierto por ser profe |
| 409 | `conflict` | `reason: "trial_used"` | ya gastó la prueba de hoy |
| 409 | `conflict` | `reason: "daily_played"` | ya jugó (o empezó) el reto de hoy |
| 409 | `conflict` | `reason: "daily_unavailable"` | hoy no hay reto (no hay preguntas suficientes) |
| 409 | `conflict` | `reason: "nothing_to_review"` | no tiene fallos pendientes |
| 409 | `conflict` | `reason: "no_questions"` | no hay preguntas para esa partida (también Contrarreloj con un paquete que solo tenga de unir, ordenar, escribir o con sonido) |
| 409 | `conflict` | `reason: "sounds_muted"` | solo hay preguntas con sonido y el jugador las tiene apagadas (`sounds: 0` o el ajuste) |
| 403 | `locked` | `reason: "sounds_off"` | solo hay preguntas con sonido y el profe las ha apagado (§22) |
| 409 | `client_outdated` | `reason` (igual) | falta `formats` (o es menor de lo que hace falta) o `sounds` y las preguntas de esa partida lo necesitan (§0.5 a §0.8). No se gasta ni el reto ni el intento |
| 409 | `homework_closed` · `homework_done` · `homework_gone` | `reason` (igual) | deberes cerrados, hechos y sin permiso para repetir, o en los que solo quedan preguntas cuyo sonido o cuyo mapa ya no existe (§21.3) |

Si con paquetes de profe la partida sale más corta porque las demás preguntas llevan sonido y no pueden salir, la respuesta trae además
`"notice": {"code":"sounds_left_out","message":"Esta vez solo hay 6 preguntas. Las demás llevan sonido, y tu profe las ha apagado."}` (o «y las tienes apagadas en Ajustes»): enséñalo.

Con **paquetes de profe** (§16): si no hay bastantes preguntas de la dificultad pedida se completa con las otras del paquete. Cuando la partida es
solo de paquetes, cada pregunta sale una vez: si no llegan, `game.total` es menor, y Contrarreloj y Supervivencia terminan al acabarse. Los
errores son los mismos: `403 locked` (todavía no lo ha comprado; `reason: "pack_off"` si está apagado; `reason: "teacher_only"` si lo hizo un alumno
antes de que fueran cosa de profes), `404 not_found` y `400 validation` (`reason: "not_playable"`: menos de 5 preguntas). El permiso se mira al
empezar: una partida en marcha termina con las preguntas que tenía aunque el paquete se apague, se cambie o se borre.

La **prueba del día** y el **reto diario** se gastan al crear la partida, no al terminarla: si se
abandona, no se puede repetir ese día.

### `GET /api/games/current`

Partida en curso, con el mismo formato que al crear, para reanudar tras recargar la página. Llámala con `?formats=3&sounds=1&views=4`
(o `sounds=0`; sin `formats` y `sounds`, `409 client_outdated` si la partida puede llevar preguntas de unir, ordenar o escribir, o con
sonido, §0.5 y §0.6). **`views`** es la versión de las pantallas de quien pregunta (`VIEWS_VERSION` de `shared/version.js`): sin ella, o
con una anterior a la que pide el modo (`MODE_RULES.<modo>.views`; hoy solo la Escalera estelar, 4), también `409 client_outdated`:
una pestaña que se quedó abierta con una versión anterior no sabe jugarla, y con ese error ya enseña «Hay una versión nueva del
juego». Los demás modos no la piden. En
fase `feedback` trae además el último `result` y `lastQuestion`, la pregunta ya corregida tal como
se mostró (`number`, `id`, `packId`, `d`, `t`, `q`, `options`, `image`, `optionImages`, `map` y `sound` en el mismo orden), para repintar la
corrección entera aunque se reanude desde otro dispositivo; en las demás fases los dos son `null`.
Consultarla no reinicia ningún reloj (`remainingMs` sigue bajando).

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"feedback","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":1,"total":10,"correct":1,"wrong":0,"score":225,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899994},
 "question":null,"finished":false,
 "lastQuestion":{"number":1,"id":"mates-2-017","packId":"mates","d":2,"t":"multiple","q":"Un libro tiene 120 páginas y ya has leído 45. ¿Cuántas páginas te faltan?","options":["85","75","65","165"]},
 "result":{"seq":1,"number":1,"questionId":"mates-2-017","answer":1,"correct":true,"timedOut":false,"retry":false,"correctAnswer":1,"explanation":"120 − 45 = 75. Truco: de 45 a 50 van 5, y de 50 a 120 van 70. En total, 75.","points":225,"ms":8,"streak":1,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false},
 "serverTime":"2026-12-20T16:09:11.221Z"}
```

Sin partida (no es un error):

```json
{"game":null,"question":null,"finished":false,"result":null,"lastQuestion":null,"serverTime":"2026-12-20T16:09:11.175Z"}
```

Si al reanudar `question.remainingMs` es `0`, el tiempo ya se agotó: envía `answer: null`. Con sonido, `leadMs` trae lo que quede del margen (`0` si ya
pasó): recargar no da más tiempo, pero el sonido se puede volver a oír.

### `POST /api/games/current/next`

Sin cuerpo (o `{"gameId":"g_…"}`, opcional, §10.1). Sirve la siguiente pregunta (desde `ready` o
`feedback`) y arranca su reloj. Si ya hay
una pregunta en juego la devuelve tal cual, sin reiniciar el tiempo (repetir la llamada no hace daño).

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"question","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":1,"total":10,"correct":1,"wrong":0,"score":225,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899999},
 "question":{"seq":2,"number":2,"id":"mates-2-001","packId":"mates","d":2,"t":"multiple","q":"¿Cuánto es 7 × 8?","options":["63","54","56","48"],"timeLimitMs":20000,"remainingMs":19999,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false},
 "finished":false,"serverTime":"2026-12-20T16:09:11.224Z"}
```

Si ya no quedan preguntas que servir (caso raro: se agotó el banco en una partida sin fin), la
respuesta es la de fin de partida (`finished: true` con `summary`, `rewards`, `wallet`).

Errores: `404 not_found` con `details.reason = "no_game"` («No tienes ninguna partida en marcha.»)
y `409 conflict` `not_current` si el `gameId` enviado no es el de la partida en curso.

### `POST /api/games/current/answer`

```json
{"seq":1,"answer":1}
```

| Campo | Tipo | Notas |
|---|---|---|
| `seq` | entero ≥ 1 | el `question.seq` de la pregunta que se contesta |
| `answer` | `0`–`3`, `true`/`false`, lista o texto (§0.5), número de zona (§0.7), posición del reloj o lista de piezas (§0.8) o `null` | **obligatorio** (aunque sea `null` = tiempo agotado) |
| `advance` | booleano, opcional | `true` = servir ya la siguiente pregunta en esta misma respuesta |
| `gameId` | texto, opcional | `game.id` de la partida a la que va la respuesta; si no es la actual → `409 not_current` (§10.1) |

Respuesta `200` normal (fase `feedback`; en `game` ya está el marcador actualizado):

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"feedback","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":1,"total":10,"correct":1,"wrong":0,"score":225,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899999},
 "question":null,"finished":false,
 "lastQuestion":{"number":1,"id":"mates-2-017","packId":"mates","d":2,"t":"multiple","q":"Un libro tiene 120 páginas y ya has leído 45. ¿Cuántas páginas te faltan?","options":["85","75","65","165"]},
 "result":{"seq":1,"number":1,"questionId":"mates-2-017","answer":1,"correct":true,"timedOut":false,"retry":false,"correctAnswer":1,"explanation":"120 − 45 = 75. Truco: de 45 a 50 van 5, y de 50 a 120 van 70. En total, 75.","points":225,"ms":8,"streak":1,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false},
 "serverTime":"2026-12-20T16:09:11.216Z"}
```

Con `"advance": true` (aquí además un fallo): `result` corrige la anterior y `question` es la nueva.

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"question","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":2,"total":10,"correct":1,"wrong":1,"score":225,"streak":0,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":["fifty"],"remainingInGame":2,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":900000},
 "question":{"seq":3,"number":3,"id":"mates-2-010","packId":"mates","d":2,"t":"truefalse","q":"6 × 6 son 32.","options":null,"timeLimitMs":20000,"remainingMs":20000,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false},
 "finished":false,
 "result":{"seq":2,"number":2,"questionId":"mates-2-001","answer":1,"correct":false,"timedOut":false,"retry":false,"correctAnswer":2,"explanation":"Truco para recordarlo: las cifras van seguidas, 5, 6, 7 y 8. Así, 56 = 7 × 8.","points":0,"ms":17,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false},
 "serverTime":"2026-12-20T16:09:11.241Z"}
```

Tiempo agotado (`"answer": null`, o respuesta que llega más de 1,5 s tarde): `result.answer` es
`null`, `timedOut: true`, y aun así trae `correctAnswer` y `explanation`:

```json
{"seq":3,"number":3,"questionId":"mates-2-010","answer":null,"correct":false,"timedOut":true,"retry":false,"correctAnswer":false,"explanation":"6 × 6 = 36. Puedes comprobarlo sumando seis veces el 6.","points":0,"ms":6,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":-1,"secondChance":false,"clearedFromReview":false}
```

La **última respuesta** de la partida devuelve además el fin de partida (§10.5):
`{ game (phase "finished"), question: null, finished: true, result, summary, rewards, wallet, serverTime }`.

Errores (reales):

```json
{"error":{"code":"not_found","message":"No tienes ninguna partida en marcha.","details":{"reason":"no_game"}}}
{"error":{"code":"conflict","message":"Ya has respondido a esa pregunta.","details":{"reason":"already_answered"}}}
{"error":{"code":"conflict","message":"Esa pregunta ya no es la actual.","details":{"reason":"not_current","seq":2}}}
{"error":{"code":"validation","message":"Falta el dato «respuesta».","details":{"field":"answer"}}}
{"error":{"code":"validation","message":"Esa respuesta no es válida.","details":{"field":"answer"}}}
{"error":{"code":"validation","message":"Esa opción está eliminada. ¡Elige otra!","details":{"field":"answer"}}}
```

| HTTP | `code` | `details` | Cuándo |
|---|---|---|---|
| 404 | `not_found` | `reason: "no_game"` | no hay partida (o caducó) |
| 409 | `conflict` | `reason: "already_answered"` | la partida está en `feedback`: esa pregunta ya se corrigió (doble envío) |
| 409 | `conflict` | `reason: "no_question"` | la partida está en `ready`: falta llamar a `next` |
| 409 | `conflict` | `reason: "not_current"`, `seq` (el actual) | el `seq` enviado no es el de la pregunta en juego |
| 409 | `conflict` | `reason: "not_current"`, `gameId` (la actual), `seq` | el `gameId` enviado no es el de la partida en curso («Esa partida ya no es la actual.») |
| 400 | `validation` | `field: "answer"`, `"seq"` o `"gameId"` | falta `answer`, no es del tipo de la pregunta (p. ej. un número en `truefalse`), o es una opción eliminada |

Un error **no** cuenta como respuesta: la pregunta sigue en juego y su reloj sigue corriendo.

### 10.3 Reglas de cada modo

| Modo | Preguntas | Tiempo | Termina cuando | Particularidades |
|---|---|---|---|---|
| `classic` | 10 | por pregunta | se contestan las 10 | dificultad `auto` adaptativa |
| `timeattack` | sin fin (máx. 200) | **60 s globales** (`game.clock`), sin límite por pregunta | el reloj llega a 0, `finish` o la respuesta 200 | +2 s por acierto, −3 s por fallo; **como mucho, 3 minutos** |
| `survival` | sin fin (máx. 200) | por pregunta | se pierden las 3 vidas, `finish` o la respuesta 200 | la dificultad sube un escalón cada 5 aciertos |
| `ladder` | 15, solo de cuatro opciones y sin sonido | **sin tiempo** | un fallo, `finish` (plantarse) o la cima | premio por peldaño, estaciones en el 5 y el 10, tres comodines propios (§10.9) |
| `adventure` | 8 (jefe: 12) | por pregunta | se contestan todas (jefe: o se pierden las 3 vidas) | estrellas, ver §11 |
| `daily` | 10 | por pregunta | se contestan las 10 | iguales para todos, sin comodines, una vez al día (§12) |
| `review` | hasta 10 | por pregunta | se contestan todas | preguntas que el jugador falló (§12) |
| `homework` | las que falten (5-20) | sin tiempo | se contestan todas | las manda el profe; sin comodines; se puede dejar a medias (§21.3) |

- **Dificultad `auto`** (clásica, contrarreloj y niveles normales de la Campaña): empieza en la del
  curso del jugador (`gradeToDifficulty`: 1-3, nunca Experto) y se adapta con `ADAPTIVE`: sube tras
  3 aciertos seguidos (**hasta la 4, Experto, en 5.º-6.º; hasta la 3 de 1.º a 4.º**) y baja tras 2 fallos seguidos. `result.difficultyChange`
  avisa del cambio y `game.currentDifficulty` dice la actual. Con `1`/`2`/`3`/`4` la dificultad es fija.
- **Supervivencia**: empieza en la dificultad elegida (`auto` = la del curso) y sube cada 5 aciertos
  con el mismo tope por curso (con `4` elegida a mano se queda en la 4). Cada fallo o tiempo agotado quita una vida (`result.lifeLost`).
- **Contrarreloj**: el reloj global empieza con la primera pregunta (por eso conviene crear con
  `hold: true` y llamar a `next` tras la cuenta atrás). Cada respuesta devuelve ya la siguiente
  pregunta y `game.clock.remainingMs` actualizado (`result.clockDeltaMs` = lo sumado o restado).
  Cuando el reloj del cliente llega a 0 hay que llamar a `finish`. Si una respuesta llega con el
  reloj agotado (más 1,5 s de tolerancia) **no cuenta**: la partida termina y esa respuesta trae
  `result: null` junto con el fin de partida.
- **Tiempo máximo de Contrarreloj**: `SOLO_MODES.timeattack.maxSeconds` (180 s) desde que arranca el reloj, comodines incluidos.
  `game.clock.remainingMs` nunca pasa de lo que queda hasta ese tope, y `clockDeltaMs` y el `addedMs` de `freeze` son lo que suman
  de verdad. Un fallo resta 3 s también en el tope, y esos se pueden recuperar. `summary.maxTime` dice si se ha jugado entero. Una
  partida guardada antes de que hubiera tope lo recibe al arrancar el servidor: los 3 minutos o, si es más, lo que
  marcaba su reloj hasta 60 s.
- **Tope de los modos sin fin**: contrarreloj y supervivencia terminan solas al contestar la
  pregunta **200** (`SOLO_RULES.maxEndlessAnswers`, en el servidor). Esa respuesta llega como
  cualquier otra última respuesta (`finished: true` con `result`, `summary`, `rewards` y `wallet`)
  y la partida cuenta como **terminada**, cobrando, no como abandonada. `game.total` sigue siendo
  `null`.
- **Jefe** (nivel 10 de la Campaña): 12 preguntas en tres tramos de dificultad creciente alrededor
  de la elegida (con dificultad 2: cuatro de 1, cuatro de 2 y cuatro de 3) y 3 vidas. El último tramo
  solo entra en Experto si se eligió Experto: con 3 es 2 → 3 → 3 (como antes) y con 4, 3 → 4 → 4.

- **Dificultades apagadas por el profe** (§22): donde la pone el juego (`auto`, Supervivencia, jefes, la guardada en los ajustes y al
  completar preguntas) se usa la encendida más alta que no supere a la que tocaría. La partida se queda con las que estaban encendidas
  al crearla: un cambio posterior no la afecta.

Ejemplo real de contrarreloj (respuesta a un acierto; trae ya la siguiente pregunta):

```json
{"game":{"id":"g_a6c31c9b10b19d1069","mode":"timeattack","phase":"question","packIds":["mates"],"difficulty":1,"currentDifficulty":1,"answered":1,"total":null,"correct":1,"wrong":0,"score":150,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":{"totalMs":60000,"remainingMs":61997,"running":true,"bonusMs":2000,"penaltyMs":3000,"maxMs":180000,"roomMs":118000},"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":true,"startedAt":"2026-12-20T16:09:11.350Z","expiresInMs":900000},
 "question":{"seq":2,"number":2,"id":"mates-1-029","packId":"mates","d":1,"t":"truefalse","q":"Justo después del 39 va el 50.","options":null,"timeLimitMs":null,"remainingMs":null,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false},
 "finished":false,
 "result":{"seq":1,"number":1,"questionId":"mates-1-008","answer":2,"correct":true,"timedOut":false,"retry":false,"correctAnswer":2,"explanation":"El 71 tiene 7 decenas, más que los otros. Para comparar números, mira primero las decenas.","points":150,"ms":2,"streak":1,"lifeLost":false,"clockDeltaMs":2000,"difficultyChange":0,"secondChance":false,"clearedFromReview":false},
 "serverTime":"2026-12-20T16:09:11.356Z"}
```

### 10.4 Monedas y XP de una partida

Lo que da la propia partida va desglosado en `summary.earnings`:

| Clave | Cuánto |
|---|---|
| `answerCoins` | por acierto: `ECONOMY.coinsPerCorrect` × multiplicador de la dificultad de la pregunta, redondeado (3 / 5 / 6 / 8; la XP, 10 / 15 / 20 / 25). En `review`: 1 por acierto. En `daily`: 0 |
| `perfectCoins` | `ECONOMY.coinsPerfectGame` (25) si no hubo ningún fallo y se contestaron al menos 8 preguntas (no en `review`) |
| `starCoins` | Campaña: `ECONOMY.coinsPerStar` (10) por cada estrella **nueva** del nivel |
| `bossCoins`, `bossGems` | 100 monedas y 3 gemas la **primera** vez que se vence al jefe de un planeta |
| `dailyCoins` | 60 al completar el reto diario |
| `ladderCoins` | **solo viene en `ladder`**: el premio del peldaño con el que se cobra (`ladderCoins(table, finalStep)`, §10.9). En ese modo `answerCoins` y `perfectCoins` son siempre `0` |
| `homeworkCoins` | **solo viene en `homework`**: `GROUPS.homeworkCoins` (30) al terminar unos deberes por primera vez (§21.3) |
| `answerXp` | por acierto: `ECONOMY.xpPerCorrect` × multiplicador (10 / 15 / 20) |
| `completionXp` | `ECONOMY.xpGameCompleted` (20) si se contestaron al menos 5 preguntas, **solo en las 20 primeras partidas individuales que cuentan cada día** (de la 21.ª en adelante, `0`; vuelve al día siguiente). La XP por acierto no tiene tope |

`answerCoins` + `perfectCoins` (+ `ladderCoins`) están sujetas al tope diario de monedas por partidas
(`ECONOMY.dailyGameCoinCap`; si recorta, `rewards.coinsCapped = true`). Las de estrellas, jefe y
reto diario no. El objeto **`rewards`** (§0.2) es el total realmente recibido: incluye lo anterior
y además lo que hayan dado logros, misiones y subidas de nivel durante la partida, por eso
`rewards.coins` puede ser mayor que la suma de `earnings`.

### 10.5 Fin de partida

La respuesta que termina la partida (última respuesta, `finish`, `abandon`, o la que agota vidas o
reloj) añade `summary`, `rewards` (§0.2) y `wallet` (§0.3). Ejemplo real (clásica; `answers`
recortado a 2 de 10 para que quepa):

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"finished","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":3,"answered":10,"total":10,"correct":8,"wrong":2,"score":2017,"streak":7,"maxStreak":7,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":["fifty","freeze","shield"],"remainingInGame":0,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899993},
 "question":null,"finished":true,
 "result":{"seq":11,"number":10,"questionId":"lengua-3-024","answer":3,"correct":true,"timedOut":false,"retry":false,"correctAnswer":3,"explanation":"Quien tira la toalla abandona algo que le resulta difícil. Lo contrario es «no darse por vencido».","points":450,"ms":3,"streak":7,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false},
 "summary":{"gameId":"g_ef94e7b0943c2b0170","mode":"classic","packIds":["mates","lengua"],"difficulty":"auto","finalDifficulty":3,"trial":false,"abandoned":false,"counted":true,"answered":10,"total":10,"correct":8,"wrong":2,"accuracy":80,"score":2017,"maxStreak":7,"avgMs":7,"durationMs":88,"perfect":false,"lives":null,"maxLives":null,"powerupsUsed":["fifty","freeze","shield"],"stars":null,"adventure":null,"daily":null,"review":null,
   "records":{"bestScore":2017,"bestCorrect":8,"newBestScore":true,"newBestCorrect":true},
   "earnings":{"answerCoins":35,"perfectCoins":0,"starCoins":0,"bossCoins":0,"bossGems":0,"dailyCoins":0,"answerXp":110,"completionXp":20},
   "answers":[
     {"number":1,"id":"mates-2-017","packId":"mates","d":2,"t":"multiple","q":"Un libro tiene 120 páginas y ya has leído 45. ¿Cuántas páginas te faltan?","options":["85","75","65","165"],"answer":1,"correct":true,"timedOut":false,"correctAnswer":1,"explanation":"120 − 45 = 75. Truco: de 45 a 50 van 5, y de 50 a 120 van 70. En total, 75.","ms":8,"points":225,"powerup":null,"secondChance":false},
     {"number":3,"id":"mates-2-010","packId":"mates","d":2,"t":"truefalse","q":"6 × 6 son 32.","options":null,"answer":null,"correct":false,"timedOut":true,"correctAnswer":false,"explanation":"6 × 6 = 36. Puedes comprobarlo sumando seis veces el 6.","ms":6,"points":0,"powerup":"freeze","secondChance":false}
   ],
   "finishedAt":"2026-12-20T16:09:11.291Z"},
 "rewards":{"coins":95,"gems":0,"xp":130,"levelUps":[{"level":2,"rewards":{"coins":50,"gems":1,"powerups":{},"chests":[],"items":[{"kind":"frame","id":"fugaz"}],"packs":[]}}],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primer-acierto","name":"Primer acierto","icon":"🌱","tier":1,"tierName":"unico","description":"Acierta tu primera pregunta.","reward":{"coins":20,"gems":0}},{"id":"combo-5","name":"En racha","icon":"⚡","tier":1,"tierName":"unico","description":"Acierta 5 preguntas seguidas.","reward":{"coins":40,"gems":0}}],"missions":[]},
 "wallet":{"coins":295,"gems":6,"xp":130,"level":2,"xpInLevel":70,"xpToNext":100,"trophies":0},
 "serverTime":"2026-12-20T16:09:11.294Z"}
```

**`summary`**:

| Clave | Significado |
|---|---|
| `gameId`, `mode`, `packIds`, `difficulty`, `trial` | datos de la partida |
| `teacherPacks` | como en `game` (§10.2): nombre y aspecto de los paquetes de profe jugados |
| `finalDifficulty` | dificultad en la que acabó |
| `abandoned` | se abandonó (o caducó) |
| `counted` | `true` si cuenta como partida jugada (no abandonada y con alguna respuesta): solo entonces hay premios, récords e historial |
| `answered`, `total`, `correct`, `wrong` | recuento (`total` `null` en modos sin fin) |
| `accuracy` | porcentaje de aciertos, entero 0–100 |
| `score`, `maxStreak` | puntuación y mejor racha |
| `avgMs` | tiempo medio por respuesta |
| `durationMs` | duración total de la partida |
| `perfect` | sin fallos y con al menos 8 respuestas |
| `lives`, `maxLives` | vidas al acabar (supervivencia y jefe) |
| `outOfQuestions` | ha terminado porque no quedaban más preguntas (solo con paquetes de profe, que no repiten) |
| `maxTime` | solo contrarreloj: ha durado el tiempo máximo (§10.3); `false` en el resto |
| `powerupsUsed` | comodines usados |
| `stars` | estrellas del nivel (solo en la Campaña; `null` en el resto) |
| `adventure` | solo en la Campaña, ver §11 |
| `daily` | solo reto diario: `{ day, rank, players }` (puesto en la clasificación del día) |
| `review` | solo repaso: `{ cleared, remaining }` (preguntas que han salido de la lista y cuántas quedan) |
| `ladder` | **solo viene en la Escalera estelar**: `{ table, step, finalStep, outcome, top, coins, lifelinesUsed, expired }` (§10.9) |
| `homework` | solo deberes: el intento entero (§21.3); `null` en el resto. `counted` es `true` también al repetirlos, aunque no den premio |
| `records` | `{ bestScore, bestCorrect, newBestScore, newBestCorrect }`: mejores marcas del jugador **en ese modo** tras la partida y si se acaban de batir; `null` si la partida no cuenta y en los deberes |
| `earnings` | desglose de §10.4 |
| `answers` | una entrada por pregunta contestada, para la pantalla de repaso de la partida |
| `finishedAt` | fecha de fin |

Cada entrada de **`answers`**: `number`, `id`, `packId`, `d`, `t`, `q`, `options` (en el mismo
orden en que se le enseñaron), `image`, `optionImages` (§0.4), `map` (con sus `texts`, §0.7), `hands` (con sus `texts`, §0.8), `sound` y, si lleva, `say` (§0.6), `answer` (lo que respondió; `null` = tiempo agotado), `correct`,
`timedOut`, `correctAnswer`, `explanation`, `ms`, `points`, `powerup` (comodín usado o `null`) y
`secondChance`.

### `POST /api/games/current/finish`

Sin cuerpo (o `{"gameId":"g_…"}`, opcional, §10.1). Termina **cobrando lo ganado**. Solo en `timeattack`, `survival` y
`ladder` (`game.canFinish`; en la Escalera estelar es «Me planto» y hace falta algún peldaño superado, §10.9). Devuelve el fin de partida (sin `result`):

```json
{"game":{"id":"g_a6c31c9b10b19d1069","mode":"timeattack","phase":"finished","packIds":["mates"],"difficulty":1,"currentDifficulty":1,"answered":8,"total":null,"correct":7,"wrong":1,"score":1200,"streak":6,"maxStreak":6,"lives":null,"maxLives":null,"clock":{"totalMs":60000,"remainingMs":70970,"running":false,"bonusMs":2000,"penaltyMs":3000,"maxMs":180000,"roomMs":109000},"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":true,"startedAt":"2026-12-20T16:09:11.350Z","expiresInMs":899996},
 "question":null,"finished":true,
 "summary":{"gameId":"g_a6c31c9b10b19d1069","mode":"timeattack","packIds":["mates"],"difficulty":1,"finalDifficulty":1,"trial":false,"abandoned":false,"counted":true,"answered":8,"total":null,"correct":7,"wrong":1,"accuracy":88,"score":1200,"maxStreak":6,"avgMs":3,"durationMs":32,"perfect":false,"lives":null,"maxLives":null,"outOfQuestions":false,"maxTime":false,"powerupsUsed":[],"stars":null,"adventure":null,"daily":null,"review":null,"records":{"bestScore":1200,"bestCorrect":7,"newBestScore":true,"newBestCorrect":true},"earnings":{"answerCoins":21,"perfectCoins":0,"starCoins":0,"bossCoins":0,"bossGems":0,"dailyCoins":0,"answerXp":70,"completionXp":20},"answers":["…8 entradas…"],"finishedAt":"2026-12-20T16:09:11.382Z"},
 "rewards":{"coins":21,"gems":0,"xp":90,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":631,"gems":8,"xp":340,"level":4,"xpInLevel":40,"xpToNext":180,"trophies":0},
 "serverTime":"2026-12-20T16:09:11.383Z"}
```

Errores: `404 not_found` (`reason: "no_game"`); en la Escalera estelar sin ningún peldaño, `409 conflict` (`reason: "cannot_finish"`,
«Todavía no has subido ningún peldaño.»); y, en los demás modos,

```json
{"error":{"code":"conflict","message":"Esta partida hay que jugarla hasta el final. Si quieres dejarla, tendrás que abandonarla.","details":{"reason":"cannot_finish"}}}
```

### `POST /api/games/current/abandon`

Sin cuerpo (o `{"gameId":"g_…"}`, opcional, §10.1; las pantallas lo mandan siempre, y con él una pantalla atrasada recibe
`not_current` en vez de dejar la partida nueva). Con una **Escalera estelar** en marcha hace falta además `"views"`: la versión de
las pantallas de quien lo pide (`VIEWS_VERSION`, como en `GET /current?views=`); sin ella, o con una menor que 4, contesta 409
`client_outdated` y no toca nada (una pestaña anterior avisaría de que «se pierde lo que llevabas» y aquí dejarla es plantarse y
cobrar). Deja la partida **sin premios** (`earnings` a cero, `summary.abandoned: true`,
`counted: false`, `records: null`): no cuenta como partida jugada ni para récords. Los fallos ya
quedaron guardados para el repaso al contestar, y `summary.answers` sirve para repasarlos. Si un
logro o una misión se consiguió *durante* la partida, sigue apareciendo en `rewards`.

```json
{"game":{"id":"g_04f98164ee7881f698","mode":"classic","phase":"finished","packIds":["dinosaurios"],"difficulty":2,"currentDifficulty":2,"answered":1,"total":10,"correct":0,"wrong":1,"score":0,"streak":0,"maxStreak":0,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":true,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.636Z","expiresInMs":899994},
 "question":null,"finished":true,"abandoned":true,
 "summary":{"gameId":"g_04f98164ee7881f698","mode":"classic","packIds":["dinosaurios"],"difficulty":2,"finalDifficulty":2,"trial":true,"abandoned":true,"counted":false,"answered":1,"total":10,"correct":0,"wrong":1,"accuracy":0,"score":0,"maxStreak":0,"avgMs":2,"durationMs":8,"perfect":false,"lives":null,"maxLives":null,"powerupsUsed":[],"stars":null,"adventure":null,"daily":null,"review":null,"records":null,"earnings":{"answerCoins":0,"perfectCoins":0,"starCoins":0,"bossCoins":0,"bossGems":0,"dailyCoins":0,"answerXp":0,"completionXp":0},"answers":[{"number":1,"id":"dinosaurios-2-017","packId":"dinosaurios","d":2,"t":"multiple","q":"¿En qué material aparecen atrapados insectos de la época de los dinosaurios?","options":["En mármol","En cuarzo","En granito","En ámbar"],"answer":0,"correct":false,"timedOut":false,"correctAnswer":3,"explanation":"El ámbar es resina de árbol endurecida. Los insectos se quedaban pegados y se han conservado enteros.","ms":2,"points":0,"powerup":null,"secondChance":false}],"finishedAt":"2026-12-20T16:09:11.644Z"},
 "rewards":{"coins":0,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":1297,"gems":13,"xp":895,"level":6,"xpInLevel":195,"xpToNext":260,"trophies":0},
 "serverTime":"2026-12-20T16:09:11.644Z"}
```

**Escalera estelar**: con algún peldaño superado, abandonar es **plantarse** (`abandoned: false`, `summary.ladder.outcome: "left"`,
se cobra el último peldaño superado; §10.9). Sin ninguno, es el abandono de siempre. Caducar hace lo mismo.

Los comodines gastados no se devuelven. Abandonar el reto diario o la prueba del día los da por
jugados. Una partida que caduca por inactividad se trata igual que un abandono (salvo una
contrarreloj cuyo reloj ya se había agotado con respuestas dadas, que se cobra).

Errores: `404 not_found` (`reason: "no_game"`).

### 10.6 Comodines: `POST /api/games/current/powerup`

```json
{"powerup":"fifty","seq":2}
```

| Campo | Tipo | Notas |
|---|---|---|
| `powerup` | texto | `fifty`, `freeze`, `double`, `shield` o `skip` (ids de `POWERUPS`) |
| `seq` | entero, opcional | si se envía, debe ser el de la pregunta en juego (protege de un clic tardío) |
| `gameId` | texto, opcional | si se envía, debe ser el `game.id` de la partida en curso (§10.1) |

Se usa con una pregunta en juego (fase `question`). Límites (`POWERUP_LIMITS`): 3 por partida y
1 por pregunta. Se descuenta del inventario en el momento; no se devuelve si luego se falla o se
abandona. En el reto diario y en los deberes no hay comodines; en la Escalera estelar tampoco valen estos
(`409 conflict`, `reason: "not_allowed"`, «En la Escalera estelar se juega con sus tres comodines.»): tiene los suyos (§10.9).

| Comodín | `effect` | Qué pasa |
|---|---|---|
| `fifty` | `{"eliminated":[0,3]}` | quita dos opciones incorrectas (índices de `options`); también quedan en `question.eliminated`. Solo vale en `multiple`. Responder una eliminada da `400 validation` |
| `freeze` | `{"addedMs":10000}` | +10 s a la pregunta (o al reloj global en contrarreloj, donde `addedMs` es menor si no caben todos en el tope de 3 minutos); `remainingMs` ya viene sumado. Si en contrarreloj cabe menos de 1 s, `409 conflict` (`reason: "max_time"`) y no se gasta |
| `double` | `{"double":true}` | si se acierta, la pregunta vale el doble de puntos |
| `shield` | `{"shield":true}` | si se falla (o se agota el tiempo), segunda oportunidad en la misma pregunta |
| `skip` | `{"skipped":"<id de la pregunta saltada>"}` | cambia la pregunta por otra nueva (`question` trae la nueva, con `seq` nuevo y el tiempo completo); `skipped` es el id de la saltada, que no cuenta |

Respuesta `200` (`fifty`): estado y pregunta actualizados más `powerup` y `effect`.

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"question","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":1,"total":10,"correct":1,"wrong":0,"score":225,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":["fifty"],"remainingInGame":2,"usedOnQuestion":true,"inventory":{"fifty":1,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":900000},
 "question":{"seq":2,"number":2,"id":"mates-2-001","packId":"mates","d":2,"t":"multiple","q":"¿Cuánto es 7 × 8?","options":["63","54","56","48"],"timeLimitMs":20000,"remainingMs":19990,"eliminated":[0,3],"powerup":"fifty","double":false,"shield":false,"secondChance":false},
 "finished":false,"powerup":"fifty","effect":{"eliminated":[0,3]},"serverTime":"2026-12-20T16:09:11.233Z"}
```

`freeze` (fíjate en `remainingMs`):

```json
{"question":{"seq":3,"number":3,"id":"mates-2-010","packId":"mates","d":2,"t":"truefalse","q":"6 × 6 son 32.","options":null,"timeLimitMs":20000,"remainingMs":29996,"eliminated":[],"powerup":"freeze","double":false,"shield":false,"secondChance":false},"finished":false,"powerup":"freeze","effect":{"addedMs":10000}}
```

**Escudo.** Tras usarlo, `question.shield` es `true`. Si la respuesta es incorrecta (o `null`), el
servidor **no** revela la correcta: devuelve `result.retry: true` con `correctAnswer` y
`explanation` a `null`, y la **misma pregunta** sigue en juego con `seq` nuevo, el tiempo completo
otra vez, `secondChance: true` y la opción fallada añadida a `eliminated`. No se pierde vida ni
racha y no cuenta como respondida hasta el segundo intento. Si se acierta a la primera, el escudo
se gasta igual. Respuesta real a un fallo con escudo:

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"question","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":1,"answered":3,"total":10,"correct":1,"wrong":2,"score":225,"streak":0,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":["fifty","freeze","shield"],"remainingInGame":0,"usedOnQuestion":true,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":900000},
 "question":{"seq":5,"number":4,"id":"lengua-1-018","packId":"lengua","d":1,"t":"truefalse","q":"La palabra «casas» está en singular.","options":null,"timeLimitMs":25000,"remainingMs":25000,"eliminated":[],"powerup":"shield","double":false,"shield":false,"secondChance":true},
 "finished":false,
 "result":{"seq":4,"number":4,"questionId":"lengua-1-018","answer":true,"correct":false,"timedOut":false,"retry":true,"correctAnswer":null,"explanation":null,"points":0,"ms":null,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":true},
 "serverTime":"2026-12-20T16:09:11.256Z"}
```

Errores (reales):

```json
{"error":{"code":"conflict","message":"No te quedan comodines de ese tipo."}}
{"error":{"code":"conflict","message":"Solo puedes usar un comodín en cada pregunta.","details":{"reason":"question_limit"}}}
{"error":{"code":"conflict","message":"Ya has usado 3 comodines en esta partida.","details":{"reason":"game_limit"}}}
{"error":{"code":"conflict","message":"En el reto diario no se pueden usar comodines.","details":{"reason":"not_allowed"}}}
{"error":{"code":"conflict","message":"Ahora no hay ninguna pregunta en la que usar el comodín.","details":{"reason":"no_question"}}}
{"error":{"code":"validation","message":"El 50/50 no se puede usar en preguntas de verdadero o falso.","details":{"field":"powerup"}}}
{"error":{"code":"validation","message":"El 50/50 no se puede usar en preguntas de unir, ordenar o escribir.","details":{"field":"powerup"}}}
{"error":{"code":"validation","message":"«comodín» no es una opción válida.","details":{"field":"powerup"}}}
```

| HTTP | `code` | `details` | Cuándo |
|---|---|---|---|
| 404 | `not_found` | `reason: "no_game"` | no hay partida |
| 400 | `validation` | `field: "powerup"` | comodín desconocido, o `fifty` en una pregunta que no es `multiple` |
| 409 | `conflict` | — (sin `details`) | no le queda ninguno de ese tipo en el inventario |
| 409 | `conflict` | `reason: "not_allowed"` | reto diario |
| 409 | `conflict` | `reason: "no_question"` | no hay pregunta en juego (`ready` o `feedback`) |
| 409 | `conflict` | `reason: "game_limit"` | ya usó 3 en la partida |
| 409 | `conflict` | `reason: "question_limit"` | ya usó uno en esta pregunta |
| 409 | `conflict` | `reason: "max_time"` | `freeze` en contrarreloj cuando el reloj ya ha llegado al tope: no se gasta |
| 409 | `conflict` | `reason: "time_over"` | el tiempo de la pregunta (o el reloj global) ya se agotó |
| 409 | `conflict` | `reason: "not_current"`, `seq` | el `seq` enviado no es el actual |
| 409 | `conflict` | `reason: "not_current"`, `gameId`, `seq` | el `gameId` enviado no es el de la partida en curso |
| 409 | `conflict` | `reason: "no_replacement"` | `skip` sin más preguntas disponibles (el comodín no se gasta) |

### «Ahora no puedo oír»: `POST /api/games/current/no-sound`

Cambia la pregunta con sonido que está en juego por otra sin sonido, gratis, y en esa partida ya no salen más. **Una vez por partida** (ofrécelo solo
con `question.canSkipSound`). No cuenta como fallo, no gasta comodín y no toca racha ni vidas; si la pregunta llevaba «Doble» o el escudo puesto, pasan a la nueva. El 50/50 y
«Congelar» solo valían para la que se va: vuelven al jugador y en la nueva se puede usar otro. Con el escudo ya gastado en esa pregunta no se puede cambiar
(`409 conflict`, `reason: "not_allowed"`).

En los deberes da `not_allowed`, salvo que el sonido ya no exista (se borró la cuenta de quien lo grabó): entonces la pregunta se quita y no cuenta, y no cambia nada más.

```json
{"seq":3}
```

`seq` es obligatorio y `gameId`, opcional (§10.1). Responde como `next`, con la pregunta nueva (mismo `number`, `seq` nuevo y el tiempo entero) y `soundSkipped: true`:

```json
{"game":{"id":"g_…","mode":"classic","phase":"question","…":"igual que en §10.2"},"question":{"seq":4,"number":3,"sound":null,"leadMs":0,"canSkipSound":false,"…":"igual que en §10.2"},"finished":false,"soundSkipped":true,"serverTime":"2026-12-23T13:34:04.900Z"}
```

En el Repaso se cambian también las que quedaran con sonido por otros fallos suyos y, si no hay bastantes, la partida se acorta (`game.total` baja). Si no
queda ninguna pregunta que poner, la partida termina con lo hecho: `finished: true`, con `summary`, `rewards` y `wallet` (§10.5).

| HTTP | `code` | `details` | Cuándo |
|---|---|---|---|
| 404 | `not_found` | `reason: "no_game"` | no hay partida |
| 400 | `validation` | `field: "seq"` o `"gameId"` | falta `seq` o no vale |
| 409 | `conflict` | `reason: "no_question"` | no hay pregunta en juego |
| 409 | `conflict` | `reason: "not_current"`, `seq` o `gameId` | no es la pregunta o la partida en juego |
| 409 | `conflict` | `reason: "not_allowed"` | en los deberes no se cambian preguntas («…Puedes salir y seguir luego, cuando puedas oír.») |
| 409 | `conflict` | `reason: "no_sound"` | la pregunta no lleva sonido |
| 409 | `conflict` | `reason: "already_used"` | ya lo ha usado en esta partida |
| 409 | `conflict` | `reason: "time_over"` | se acabó el tiempo |

### `GET /api/games/last`

Resumen y premios de la última partida que **contó** (`summary.counted: true`), por si la página se
recargó justo al acabar. **No se guardan las abandonadas** (ni las caducadas) ni las terminadas sin
ninguna respuesta: tras abandonar, `/last` sigue devolviendo la partida anterior que contó (o
`{"result": null}` si no hay ninguna). Compara siempre `summary.gameId` con el `game.id` de tu
partida antes de enseñar sus resultados como los de ahora; el resumen de un abandono solo llega en
la respuesta de `abandon`.

```json
{"result":{"summary":{"gameId":"g_ef94e7b0943c2b0170","mode":"classic","…":"igual que en §10.5"},"rewards":{"coins":95,"gems":0,"xp":130,"…":"igual que en §0.2"}}}
```

(`summary` y `rewards` son exactamente los objetos del fin de partida; aquí no viene `wallet`.)

### `GET /api/games/records`

Récords personales por modo (solo cuentan las partidas terminadas, no las abandonadas; los deberes no tienen récord).

```json
{"records":{"modes":{"classic":{"games":2,"bestScore":2017,"bestCorrect":10},"timeattack":{"games":1,"bestScore":1200,"bestCorrect":7},"survival":{"games":1,"bestScore":1492,"bestCorrect":7},"adventure":{"games":0,"bestScore":0,"bestCorrect":0},"daily":{"games":0,"bestScore":0,"bestCorrect":0},"review":{"games":0,"bestScore":0,"bestCorrect":0}},"games":4,"perfectGames":1,"bestStreak":10,"answers":38,"correct":32}}
```

`modes.<modo>`: partidas jugadas, mejor puntuación y más aciertos en una partida (el récord de
supervivencia y contrarreloj es `bestCorrect`). Fuera de `modes`: `games` (suma de partidas
individuales) y los contadores generales del jugador en cualquier tipo de partida: `perfectGames`,
`bestStreak` (mejor racha de aciertos), `answers` y `correct`.

### `GET /api/games/overview`

Todo lo que necesita la pantalla «Jugar», en una petición:

```json
{"current":null,
 "daily":{"day":"2026-12-20","status":"done","canPlay":false,"off":false,"questions":10,"reward":{"coins":60},"myScore":{"score":2452,"correct":9,"total":10,"durationMs":40,"finishedAt":"2026-12-20T16:09:11.574Z","rank":1,"players":1},"players":1,"resetsInMs":24648346,"resetsAt":"2026-12-20T23:00:00.000Z"},
 "review":{"pending":12,"off":false},
 "trial":{"available":false,"usedPackId":"dinosaurios"},
 "records":{"modes":{"classic":{"games":2,"bestScore":2017,"bestCorrect":10},"timeattack":{"games":1,"bestScore":1200,"bestCorrect":7},"survival":{"games":1,"bestScore":1492,"bestCorrect":7},"adventure":{"games":2,"bestScore":1500,"bestCorrect":8},"daily":{"games":1,"bestScore":2452,"bestCorrect":9},"review":{"games":1,"bestScore":2354,"bestCorrect":10}},"games":8,"perfectGames":3,"bestStreak":10,"answers":75,"correct":63},
 "powerups":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0},
 "preferences":{"difficulty":2,"lastMode":"classic","lastPacks":["mates","lengua","naturaleza","cultura"]},
 "coinsLeftToday":1293}
```

| Clave | Significado |
|---|---|
| `current` | `null`, o `{ id, mode, phase }` de la partida en marcha (para ofrecer «Continuar»; los detalles, con `GET /current`). En una Escalera estelar lleva además `ladder: { step, coins }`: peldaños superados y su premio, que es lo que se cobra si se deja (§10.9) |
| `daily` | estado del reto diario (igual que `GET /api/daily-challenge`, §12) |
| `review` | `pending`: preguntas falladas pendientes de repasar; `off`: el profe ha apagado el Repaso |
| `trial` | prueba del día: `available` y, si ya se usó hoy, con qué planeta (`usedPackId`) |
| `records` | igual que `GET /api/games/records` |
| `powerups` | inventario de comodines |
| `preferences` | última dificultad, modo y planetas elegidos (de `settings`) |
| `coinsLeftToday` | monedas que aún puede ganar hoy en partidas antes del tope diario |

### 10.7 Avisos en `GET /api/me`

Esta área aporta tres claves a `notices` (tabla completa en §3): `soloGame` (`null`, o
`{ "id": "g_…", "mode": "classic" }` si hay una partida individual a medias), `dailyChallenge`
(`true` si el reto de hoy está por jugar) y `review` (preguntas pendientes de repaso).

### 10.8 Guía rápida para el cliente

1. `POST /api/games` → pinta `question`, arranca la cuenta atrás desde `question.remainingMs`.
2. El niño toca una opción (o el contador llega a 0 → `answer: null`): `POST /current/answer` con
   `seq` (y `gameId: game.id`, recomendado). Desactiva los botones hasta recibir la respuesta (un
   doble envío da `409 already_answered`).
3. Pinta `result` (acierto, `correctAnswer`, `explanation`, `points`) y el marcador de `game`.
4. Si `finished` → pantalla de resultados con `summary`, `rewards`, `wallet`. Si no → cuando toque,
   `POST /current/next` y vuelta al paso 2.
5. Al cargar la página: `GET /current`; si `game` no es `null`, reanuda según `game.phase`.

### 10.9 Escalera estelar (`mode: "ladder"`)

Contrato completo y motivos en `docs/ESCALERA.md`. Código: `server/services/solo/ladder.js` (reglas puras de la escalera y de los
comodines), `soloEngine.js`, `games.js`. Lo compartido con el cliente está en `shared/constants.js`: `LADDER` (15 peldaños,
estaciones en el 5 y el 10, monedas y puntos de cada peldaño), `LADDER_LIFELINES` y las funciones `ladderCoins`, `ladderPoints`,
`ladderSafeStep`, `ladderTier` y `ladderDifficulties`.

**Cómo se juega**

- **15 preguntas, solo de cuatro opciones (`t: "multiple"`) y sin sonido**, con o sin imágenes. Sin reloj: `timeLimitMs` y
  `remainingMs` son `null`. No se repite ninguna dentro de la partida.
- **Cada acierto sube un peldaño.** **Un fallo termina la partida** y deja el premio de la última estación pasada (peldaños 5 y
  10; nada si no se había pasado ninguna). **Plantarse** (`finish`) termina con el premio del último peldaño superado. El peldaño
  15 es la cima y termina sola.
- **La «tabla»** de premios de la partida es su dificultad de salida, 1-4 (la elegida o, con `auto`, la del curso):
  `LADDER.coins[table]`. Elegida a mano, las 15 preguntas son de esa dificultad. Con `auto` sube: 1-5 de la de salida, 6-10 de una
  más y 11-15 de dos más (sin pasar del tope del curso: Experto solo en 5.º-6.º), y cada una pasada por las dificultades que el profe tenga
  encendidas. El plan entero viaja en `game.ladder.plan`.
- **Fases**: las de siempre. Tras un acierto la partida queda en `feedback` (se elige entre `next` y `finish`): `advance` no cuenta.
- **Confirmar es contestar**: marcar una respuesta es cosa del cliente; `POST /current/answer` la confirma y no se puede deshacer.
  `answer: null` da `400 validation` (`field: "answer"`, «Elige una respuesta antes de confirmar.»): aquí no hay reloj que se agote.
- **Caduca a los 30 minutos** sin actividad (los demás modos, a los 15).

**Crear**: `POST /api/games` con `{ "mode": "ladder", "packIds": [...], "difficulty"?, "hold"? }`, como una Partida rápida (planetas
propios y encendidos, paquetes de profe que pueda jugar; sin `trial`). Errores propios:

- `409 conflict`, `reason: "ladder_few_questions"`, `details: { needed: 15, available: n }`: entre lo elegido no hay 15 preguntas de
  cuatro opciones y sin sonido que se puedan servir («Para la Escalera estelar hacen falta 15 preguntas de cuatro respuestas, y
  aquí solo hay 7. Añade otro planeta.»; con `0`, «…y aquí no hay ninguna.»). No se crea ni se guarda nada. Los planetas del juego
  tienen de sobra: pasa con paquetes de profe (`teacherPacks[].ladderCount` de `GET /api/packs` avisa antes) o con un planeta
  pequeño de solo imágenes cuando el profe ha apagado dificultades.
- Con **solo paquetes de profe**, la tabla baja a la más alta que sus preguntas sostienen (la mayor dificultad `d` ≤ la de salida
  con al menos 15 preguntas servibles de dificultad ≥ `d`). Si baja, la respuesta `200` lleva
  `"notice": { "code": "ladder_lowered", "message": "Con este paquete la escalera es de nivel Fácil: no tiene bastantes preguntas más difíciles." }`
  («Con estos paquetes… no tienen…» si son varios) y `game.ladder.table` y `plan` ya son los nuevos (`game.difficulty` sigue
  siendo la elegida).

**`game.ladder`** (lista blanca; ejemplo real, recién creada con `auto` en 4.º):

```json
{"table":2,"step":0,"question":1,"coins":0,"nextCoins":3,"safeStep":0,"safeCoins":0,"canWalk":false,"lifelines":{"half":true,"crowd":true,"lumi":true},"carried":[],"plan":[2,2,2,2,2,3,3,3,3,3,3,3,3,3,3],"outcome":null,"coinsLeftToday":1500}
```

| Clave | Significado |
|---|---|
| `table` | tabla de premios, 1-4 (los 15 números: `LADDER.coins[table]`) |
| `step` | peldaños superados (el más alto alcanzado, aunque después se caiga) |
| `question` | nº de la pregunta en juego o de la que toca (`step + 1`); `null` cuando ha terminado |
| `coins` | premio del peldaño `step`: lo que se lleva si se planta ahora |
| `nextCoins` | premio del peldaño que se está jugando; `null` cuando ha terminado |
| `safeStep`, `safeCoins` | última estación pasada (0, 5 o 10) y lo que se lleva si falla |
| `canWalk` | se puede plantar: `step ≥ 1` y fase `question` o `feedback` (= `game.canFinish`) |
| `lifelines` | `{ half, crowd, lumi }`: `true` = sin gastar |
| `carried` | los que ya venían gastados al empezar (`["lumi"]`): se gastaron hoy en una Escalera que se dejó sin subir ningún peldaño (`docs/ESCALERA.md` §4.9). `[]` casi siempre |
| `plan` | dificultad (1-4) de cada una de las 15 preguntas |
| `outcome` | `null` mientras se juega; al terminar, `top` (cima), `walked` (se plantó), `left` (salió o caducó) o `fell` (falló) |
| `coinsLeftToday` | monedas que aún caben hoy en el tope diario de partidas (para no prometer de más) |

`game.score` son los puntos del peldaño actual (`ladderPoints(table, step)`), `game.total` es 15, y `clock`, `lives` son `null`.

**`question`** lleva lo de siempre (con `sound: null`, `leadMs: 0`, `powerup: null`) y además **`lifelines`**: lo que han enseñado
los comodines **en esta pregunta**, en orden, para repintarlo igual al recargar. `eliminated` son las posiciones tachadas, las haya
quitado «Mitad» o Lumi: confirmar una tachada da `400 validation`. Al reanudar en `feedback`, **`lastQuestion`** lleva también
`eliminated` (las que se tacharon en la pregunta ya corregida; `[]` si ninguna). Ejemplo real tras usar «Mitad»:

```json
{"seq":3,"number":3,"id":"lengua-2-061","packId":"lengua","d":2,"t":"multiple","q":"¿Cuál es un sinónimo de «delgado»?","options":["alto","gordo","débil","flaco"],"image":null,"optionImages":null,"sound":null,"leadMs":0,"timeLimitMs":null,"remainingMs":null,"eliminated":[1,2],"powerup":null,"double":false,"shield":false,"secondChance":false,"canSkipSound":false,"lifelines":[{"id":"half","removed":[1,2]}]}
```

**Comodines: `POST /api/games/current/lifeline`**

```json
{"lifeline":"half","seq":3}
```

| Campo | Tipo | Notas |
|---|---|---|
| `lifeline` | texto | `half`, `crowd` o `lumi` (`LADDER.lifelines`) |
| `seq` | entero, **obligatorio** | el de la pregunta en juego |
| `gameId` | texto, opcional | como en las demás jugadas (§10.1) |

Uno de cada por partida (los que se gastan en una Escalera que se deja sin subir ningún peldaño siguen gastados en la siguiente, hasta
que una cuente como jugada o cambie el día: `game.ladder.carried`), gratis (no son los de `POWERUPS` ni tocan el inventario). Se pueden gastar varios en la misma pregunta, en
cualquier orden. Todo lo decide el servidor, por la dificultad de la pregunta (`question.d`), y las respuestas se nombran siempre por
su **posición** (0-3), nunca por su texto. Respuesta `200`: `{ game, question, finished: false, lifeline, effect, serverTime }`, con
`effect` = la entrada recién añadida a `question.lifelines`:

| Comodín | `effect` | Qué hace |
|---|---|---|
| `half` («Mitad») | `{"id":"half","removed":[1,2]}` | tacha incorrectas hasta dejar dos en pie, la buena y una mala (dos; una sola si Lumi ya había descartado otra). `removed` = las que quita este comodín |
| `crowd` («El público») | `{"id":"crowd","votes":[46,12,37,5]}` | cuatro enteros que suman 100; las tachadas, `0`. Es un público de ficción («los habitantes de la galaxia»). **La buena está siempre entre las dos más votadas**, sin empates arriba; acierta más en Fácil que en Experto. Cuando se equivoca gana por poco, y acertando también puede ganar por poco: una votación igualada no dice cuál de las dos es (`docs/ESCALERA.md` §4.5). Si Lumi ya ha dicho cuál es en esa pregunta, no la contradice. No tacha nada |
| `lumi` («Llamada a Lumi») | `{"id":"lumi","kind":"sure","option":3,"line":2}` | **nunca dice nada falso**. `kind: "sure"`: `option` es la buena (la pantalla la resalta; no tacha las demás). `kind: "discard"`: `option` es una incorrecta, que queda tachada. `kind: "unsure"` (`option: null`): solo con dos en pie, cuando no la sabe. `line` (0-3): qué variante de frase decir, para que sea la misma al recargar |

Con el público ya a la vista, ni «Mitad» ni Lumi tachan después a la incorrecta más votada (sería decir la respuesta).

Errores: `400 validation` (`field: "lifeline"` o `"seq"`) · `404 not_found` (`no_game`) · `409 conflict` con `reason`:
`not_allowed` (la partida no es una Escalera estelar) · `no_question` (no hay pregunta en juego) · `not_current` (ese `seq` o ese
`gameId` ya no son los actuales; lleva `seq`) · `lifeline_used` («Ese comodín ya lo has gastado en esta partida.»). Ninguno gasta nada.

**Confirmar: `POST /api/games/current/answer`** `{ seq, answer: 0-3, gameId? }`. `result` es el de todos los modos; `points` es lo
que sube la puntuación (`0` al fallar). Ejemplo real de un acierto (de la respuesta, `result` y lo que cambia en `game`):

```json
{"result":{"seq":1,"number":1,"questionId":"naturaleza-2-040","answer":3,"correct":true,"share":1,"near":false,"timedOut":false,"retry":false,"correctAnswer":3,"explanation":"La patata es un tubérculo: un tallo subterráneo que guarda alimento. Sus «ojos» son yemas que pueden brotar.","points":150,"ms":33,"streak":1,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false},
 "game":{"phase":"feedback","score":150,"ladder":{"table":2,"step":1,"question":2,"coins":3,"nextCoins":7,"safeStep":0,"safeCoins":0,"canWalk":true,"lifelines":{"half":true,"crowd":true,"lumi":true},"plan":[2,2,2,2,2,3,3,3,3,3,3,3,3,3,3],"outcome":null,"coinsLeftToday":1500}},
 "question":null,"finished":false}
```

Un fallo, o el acierto número 15, llegan con `finished: true`, `summary`, `rewards` y `wallet`.

**Plantarse (`finish`), salir (`abandon`) y caducar**

| Jugada | Con `step ≥ 1` | Con `step = 0` |
|---|---|---|
| `finish` | termina con `outcome: "walked"` y cobra el peldaño `step` | `409 conflict`, `reason: "cannot_finish"` |
| `abandon` | lo mismo que `finish`, con `outcome: "left"` y `abandoned: false` | abandono de siempre (`abandoned: true`, sin premio, no cuenta) |
| 30 minutos sin actividad | como `abandon`, con `summary.ladder.expired: true`; el final queda en `GET /api/games/last` | se cierra sin contar |

Si al terminar así había una pregunta a la vista sin contestar, queda apuntada como vista: no vuelve en la partida siguiente.

**Fin de partida.** `summary` es el de siempre (`total: 15`; `correct` = peldaños superados; `score` = puntos del peldaño con el que
se cobra) y además:

```json
{"table":3,"step":9,"finalStep":9,"outcome":"walked","top":false,"coins":70,"lifelinesUsed":["half","crowd"],"expired":false}
```

| Clave | Significado |
|---|---|
| `step` | peldaño más alto superado (es también el récord del modo: `records.bestCorrect`, `GET /api/games/records` → `modes.ladder`) |
| `finalStep` | peldaño con el que cobra: `step` al plantarse o hacer cima; la estación (0, 5 o 10) al caer |
| `outcome`, `top` | cómo terminó (`null` si se abandonó sin ningún peldaño) y si fue la cima |
| `coins` | premio de la tabla para `finalStep`. Lo cobrado de verdad está en `rewards` (el tope diario puede recortarlo: `rewards.coinsCapped`) |
| `lifelinesUsed` | comodines gastados, en orden |
| `expired` | la cerró el servidor por llevar media hora parada |

- **Monedas**: `earnings.ladderCoins` = `ladderCoins(table, finalStep)`; sustituyen a las monedas por acierto y no hay bonus de
  partida perfecta. Pasan por el tope diario. **XP**: la de siempre (`answerXp` por cada acierto según su dificultad, `completionXp`
  con 5 respuestas o más).
- **Puntos**: `ladderPoints(table, finalStep)` = `LADDER.points[finalStep − 1]` × el multiplicador de la tabla (la cima de Experto
  son 10 000). A la clasificación semanal va `min(score, 10 000)`.
- **Cuenta como una partida más**: `perfect` con la regla general (sin fallos y 8 respuestas o más), la fallada entra en el Repaso,
  todas las respuestas van a las estadísticas y `game_history.meta.ladder` guarda `{ table, step, finalStep, outcome, lifelines }`.
- **Evento** `ladder_end` `{ step, finalStep, outcome, top, cleanStep, lifelines }` (`cleanStep` = peldaños superados antes de gastar
  el primer comodín; `lifelines` = cuántos gastó). Mueve la misión diaria `d-escalera-5` y los logros `escalera-peldanos` (5, 10 y
  15 peldaños), `escalera-sin-comodines` (10 peldaños sin gastar ninguno) y `escalera-cimas` (2, 5 y 15 cimas).

**Recargar y doble envío.** `GET /api/games/current?views=4` (sin `views`, `409 client_outdated`: ver `GET /api/games/current`, §10.2) devuelve la misma pregunta, en el mismo orden, con las mismas tachadas, los
mismos comodines gastados y lo mismo que enseñaron. Confirmar dos veces da `409 already_answered` (o `404 no_game` si la partida
terminó); el mismo comodín dos veces, `409 lifeline_used`; plantarse dos veces, `404 no_game`. Nada se cobra ni se gasta dos veces.

**El profe** lo apaga como los demás modos (`ladder` en `CONTROL.switchableModes`, §22): crear da `403 locked` (`mode_off`), lo
empezado se termina y su misión no se reparte.

## 11. Campaña (`/api/adventure`)

<!-- área: partidas individuales -->

De cara al jugador este modo se llama **«Campaña»** (nunca «Aventura»); en la API es `adventure`.
Cada planeta tiene 10 niveles; el 10 es el **jefe**. Las partidas se
juegan con `POST /api/games` (`mode: "adventure"`, §10); aquí está el mapa. Todas las rutas
necesitan sesión. Código: `server/services/adventure.js`.

**Reglas**

- Nivel normal: 8 preguntas del planeta. Estrellas por aciertos (`starsForLevel`): 5–6 → 1★,
  7 → 2★, 8 → 3★; con menos de 5 el nivel no se supera (0★).
- Jefe (nivel 10): 12 preguntas de dificultad creciente y 3 vidas. Si se queda sin vidas, pierde
  (0★). Si llega al final: sin fallos 3★, con un fallo 2★, con dos 1★.
- Un nivel está **abierto** si el planeta es del jugador y es el nivel 1 o el anterior está superado
  (≥ 1★). Los niveles superados se pueden repetir para mejorar estrellas.
- Se guarda la **mejor** marca de cada nivel (estrellas, puntuación, aciertos). Solo se pagan las
  estrellas **nuevas** (10 monedas cada una) y la **primera** victoria contra el jefe (100 monedas
  y 3 gemas). Ver `summary.earnings` en §10.4.
- La dificultad la elige el jugador como en cualquier partida (`difficulty`; `auto` se adapta).

### `GET /api/adventure`

Mapa completo: todos los planetas cargados (los que no son del jugador salen con `owned: false`
y todos los niveles cerrados) y los totales del jugador.

```json
{"planets":[
  {"packId":"mates","name":"Planeta Númerix","subject":"Matemáticas","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","owned":true,"off":false,"stars":3,"maxStars":30,"levelsCleared":1,"levelCount":10,"bossBeaten":false,"completed":false,"nextLevel":2,
   "levels":[
    {"level":1,"boss":false,"questions":8,"lives":null,"unlocked":true,"stars":3,"cleared":true,"bestScore":1500,"bestCorrect":8,"attempts":1,"firstClearedAt":"2026-12-20T16:09:11.482Z"},
    {"level":2,"boss":false,"questions":8,"lives":null,"unlocked":true,"stars":0,"cleared":false,"bestScore":645,"bestCorrect":4,"attempts":1,"firstClearedAt":null},
    {"level":3,"boss":false,"questions":8,"lives":null,"unlocked":false,"stars":0,"cleared":false,"bestScore":0,"bestCorrect":0,"attempts":0,"firstClearedAt":null},
    "… niveles 4 a 9 …",
    {"level":10,"boss":true,"questions":12,"lives":3,"unlocked":false,"stars":0,"cleared":false,"bestScore":0,"bestCorrect":0,"attempts":0,"firstClearedAt":null}]},
  {"packId":"animales","name":"Planeta Fauna","subject":"Mundo animal","emoji":"🦁","colors":["#FFB86B","#E07A1F","#7CF5C4"],"style":"spots","owned":false,"off":false,"stars":0,"maxStars":30,"levelsCleared":0,"levelCount":10,"bossBeaten":false,"completed":false,"nextLevel":null,"levels":["… 10 niveles con unlocked:false …"]},
  "… un objeto por planeta, en el orden del manifiesto …"],
 "totals":{"planets":36,"ownedPlanets":4,"stars":3,"maxStars":1080,"levelsCleared":1,"levelCount":360,"bossesBeaten":0,"planetsCompleted":0}}
```

(En la respuesta real `levels` trae siempre los 10 niveles completos; aquí se han recortado.)

**Planeta**

| Clave | Significado |
|---|---|
| `packId`, `name`, `subject`, `emoji`, `colors`, `style` | datos del planeta (los mismos de §4) |
| `owned` | el planeta es del jugador (si no, no se puede jugar su Campaña) |
| `byTeacher` | solo si está abierto por ser cuenta de profe, sin ser suyo (como en §4) |
| `off` | el profe lo ha apagado (§22): se ve en gris y no se puede jugar. Los apagados que no son suyos no salen (a los profes sí) |
| `stars`, `maxStars` | estrellas conseguidas y máximo (30) |
| `levelsCleared`, `levelCount` | niveles superados y total (10) |
| `bossBeaten` | jefe vencido |
| `completed` | los 10 niveles superados |
| `nextLevel` | primer nivel abierto sin superar (donde poner al personaje); `null` si no es suyo, está apagado o ya está completo |
| `levels` | los 10 niveles, en orden |

**Nivel**

| Clave | Significado |
|---|---|
| `level` | 1–10 |
| `boss` | `true` en el 10 |
| `questions`, `lives` | preguntas del nivel (8 / 12) y vidas (`null` / 3) |
| `unlocked` | se puede jugar |
| `byTeacher` | solo si está abierto por ser cuenta de profe: por su progreso aún estaría cerrado |
| `stars` | mejor marca de estrellas (0–3) |
| `cleared` | superado alguna vez |
| `bestScore`, `bestCorrect` | mejor puntuación y más aciertos |
| `attempts` | veces jugado (sin contar las partidas abandonadas) |
| `firstClearedAt` | cuándo se superó por primera vez, o `null` |

**`totals`**: `planets` (planetas en el juego), `ownedPlanets` (los suyos de verdad), `stars` / `maxStars`,
`levelsCleared` / `levelCount`, `bossesBeaten`, `planetsCompleted`.

### `GET /api/adventure/:packId`

Un solo planeta, con el mismo formato (`{ "planet": { … } }`):

```json
{"planet":{"packId":"mates","name":"Planeta Númerix","subject":"Matemáticas","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","owned":true,"off":false,"stars":29,"maxStars":30,"levelsCleared":10,"levelCount":10,"bossBeaten":true,"completed":true,"nextLevel":null,"levels":["… niveles 1 a 8 …",{"level":9,"boss":false,"questions":8,"lives":null,"unlocked":true,"stars":3,"cleared":true,"bestScore":2248,"bestCorrect":8,"attempts":1,"firstClearedAt":"2026-12-20T16:11:16.194Z"},{"level":10,"boss":true,"questions":12,"lives":3,"unlocked":true,"stars":2,"cleared":true,"bestScore":2887,"bestCorrect":11,"attempts":2,"firstClearedAt":"2026-12-20T16:11:16.241Z"}]}}
```

Errores:

```json
{"error":{"code":"not_found","message":"Ese planeta no existe."}}
```

### Jugar un nivel

`POST /api/games` con `{"mode":"adventure","packId":"mates","level":1}` (más `difficulty` y
`hold` si se quiere). Errores propios: `400 validation` (`field: "packId"` o `"level"`),
`404 not_found` (planeta), `403 locked` (planeta ajeno, `details.packId`; o nivel cerrado,
`details.packId` y `details.level`). Ejemplos en §10.

`game.adventure` identifica el nivel durante la partida; en el jefe `game.lives` empieza en 3:

```json
{"id":"g_8e26796a57c9a69360","mode":"adventure","phase":"question","packIds":["mates"],"difficulty":2,"currentDifficulty":2,"answered":0,"total":12,"correct":0,"wrong":0,"score":0,"streak":0,"maxStreak":0,"lives":3,"maxLives":3,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":{"packId":"mates","level":10,"boss":true},"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:11:16.199Z","expiresInMs":900000}
```

Al terminar, `summary.stars` son las estrellas de **esta** partida y `summary.adventure` el
progreso guardado. Nivel 1 superado con 8 de 8 (real, sin `game`, `result` ni `answers`):

```json
{"finished":true,
 "summary":{"gameId":"g_048b45cc998f6a9ba1","mode":"adventure","packIds":["mates"],"difficulty":1,"finalDifficulty":1,"trial":false,"abandoned":false,"counted":true,"answered":8,"total":8,"correct":8,"wrong":0,"accuracy":100,"score":1500,"maxStreak":8,"avgMs":3,"durationMs":30,"perfect":true,"lives":null,"maxLives":null,"powerupsUsed":[],"stars":3,
  "adventure":{"packId":"mates","level":1,"boss":false,"stars":3,"previousStars":0,"bestStars":3,"newStars":3,"passed":true,"firstClear":true,"bestScore":1500,"newBestScore":true,"attempts":1,"nextLevel":2,"nextLevelUnlocked":true},
  "daily":null,"review":null,"records":{"bestScore":1500,"bestCorrect":8,"newBestScore":true,"newBestCorrect":true},
  "earnings":{"answerCoins":24,"perfectCoins":25,"starCoins":30,"bossCoins":0,"bossGems":0,"dailyCoins":0,"answerXp":80,"completionXp":20},
  "finishedAt":"2026-12-20T16:09:11.481Z"},
 "rewards":{"coins":119,"gems":0,"xp":100,"levelUps":[{"level":5,"rewards":{"coins":50,"gems":1,"powerups":{},"chests":["wood"],"items":[{"kind":"avatar","id":"dino"}],"packs":[]}}],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primer-nivel","name":"¡Despegamos!","icon":"🚩","tier":1,"tierName":"unico","description":"Supera tu primer nivel de la Campaña.","reward":{"coins":40,"gems":0}}],"missions":[{"id":"d-partidas-5","period":"daily","slot":0,"icon":"🕹️","name":"Juega 5 partidas","progress":5,"target":5,"completed":true,"claimed":false,"claimable":true,"reward":{"coins":60,"xp":40,"gems":0},"completedAt":"2026-12-20T16:09:11.484Z"}]},
 "wallet":{"coins":825,"gems":9,"xp":540,"level":5,"xpInLevel":60,"xpToNext":220,"trophies":0}}
```

Primera victoria contra el jefe (11 de 12, un fallo → 2★; solo las partes propias):

```json
{"summary":{"mode":"adventure","answered":12,"total":12,"correct":11,"wrong":1,"score":2887,"perfect":false,"lives":2,"maxLives":3,"stars":2,
  "adventure":{"packId":"mates","level":10,"boss":true,"stars":2,"previousStars":0,"bestStars":2,"newStars":2,"passed":true,"firstClear":true,"bestScore":2887,"newBestScore":true,"attempts":2,"nextLevel":null,"nextLevelUnlocked":false},
  "earnings":{"answerCoins":51,"perfectCoins":0,"starCoins":20,"bossCoins":100,"bossGems":3,"dailyCoins":0,"answerXp":165,"completionXp":20}}}
```

Jefe perdido (sin vidas a la tercera pregunta):

```json
{"summary":{"mode":"adventure","answered":3,"total":12,"correct":0,"wrong":3,"score":0,"lives":0,"maxLives":3,"stars":0,
  "adventure":{"packId":"mates","level":10,"boss":true,"stars":0,"previousStars":0,"bestStars":0,"newStars":0,"passed":false,"firstClear":false,"bestScore":0,"newBestScore":false,"attempts":1,"nextLevel":null,"nextLevelUnlocked":false}}}
```

**`summary.adventure`**

| Clave | Significado |
|---|---|
| `packId`, `level`, `boss` | nivel jugado |
| `stars` | estrellas de esta partida (0 = no superado) |
| `previousStars` | mejor marca que tenía antes |
| `bestStars` | mejor marca ahora |
| `newStars` | estrellas nuevas ganadas (las que se pagan) |
| `passed` | nivel superado en esta partida |
| `firstClear` | es la primera vez que lo supera |
| `bestScore`, `newBestScore` | mejor puntuación del nivel y si se acaba de batir |
| `attempts` | veces que ha jugado el nivel (sin contar las abandonadas) |
| `nextLevel` | nivel siguiente si se ha superado (y no era el jefe); si no, `null` |
| `nextLevelUnlocked` | el siguiente nivel se acaba de abrir ahora (para animar el camino) |

Abandonar un nivel no guarda nada (ni cuenta el intento).

## 12. Repaso, reto diario y estadísticas (`/api/review`, `/api/daily-challenge`, `/api/stats`)

<!-- área: partidas individuales -->

Repaso de fallos y reto diario. Las partidas se juegan con `POST /api/games` (§10); aquí están
las consultas de estado. Todas las rutas necesitan sesión. Código: `server/services/review.js`,
`server/services/dailyChallenge.js`.

### 12.1 Repaso: `GET /api/review`

Cada pregunta fallada (o sin contestar a tiempo) en **cualquier** partida se apunta en la lista de
repaso del jugador. Sale de la lista cuando la acierta **2 veces seguidas** (`clearStreak`), en el
modo que sea.

```json
{"pending":11,"canPlay":true,"off":false,"questionsPerGame":10,"clearStreak":2,"byPack":[{"packId":"mates","name":"Planeta Númerix","emoji":"🔢","count":7},{"packId":"lengua","name":"Planeta Letralia","emoji":"📚","count":3},{"packId":"cultura","name":"Planeta Curiosix","emoji":"💡","count":1}]}
```

| Clave | Significado |
|---|---|
| `pending` | preguntas pendientes de repasar (sin las de planetas, paquetes de profe o dificultades apagados: siguen guardadas y vuelven al encenderlos). Para repasar un paquete no hace falta tenerlo: basta con haber fallado preguntas suyas en clase o en deberes |
| `canPlay` | hay al menos una y el Repaso está encendido |
| `off` | el profe ha apagado el Repaso (§22) |
| `questionsPerGame` | cuántas tendrá la próxima partida de repaso: `min(10, pending)` |
| `clearStreak` | aciertos seguidos necesarios para que una pregunta salga de la lista (2) |
| `byPack` | reparto por planeta (solo los que tienen fallos), en el orden del manifiesto; detrás, los paquetes de profe, con `custom: true` y sus `colors` y `style` |

Sin fallos:

```json
{"pending":0,"canPlay":false,"off":false,"questionsPerGame":0,"clearStreak":2,"byPack":[]}
```

**Jugar**: `POST /api/games` con `{"mode":"review"}` (opcional `packIds` para repasar solo esos
planetas). Hasta 10 preguntas al azar de la lista, cada una con el tiempo de su dificultad. Da XP
normal pero solo 1 moneda por acierto y no hay bonus de partida perfecta. Comodines permitidos
(«Saltar» cambia la pregunta por otra de la lista). Sin fallos pendientes:

```json
{"error":{"code":"conflict","message":"No tienes preguntas para repasar. ¡Muy bien!","details":{"reason":"nothing_to_review"}}}
```

Durante la partida, `result.clearedFromReview: true` indica que esa pregunta acaba de salir de la
lista. Al terminar, `summary.review`:

```json
{"cleared":0,"remaining":11}
```

`cleared` = preguntas que han salido de la lista en esta partida; `remaining` = las que quedan.
(Acertar una vez no basta: en el ejemplo se acertaron las 10 y aún no salió ninguna.)

El aviso `notices.review` de `GET /api/me` y `review.pending` de `GET /api/games/overview` traen
el mismo número que `pending`.

### 12.2 Reto diario: `GET /api/daily-challenge`

(La ruta `/api/daily` es de la recompensa diaria y la ruleta, §7. La clasificación del reto está
en §13.)

Un reto al día: **10 preguntas iguales para todos** (mismas preguntas, mismo orden y mismas
opciones en el mismo orden), elegidas con la fecha como semilla entre los planetas gratuitos, de
fácil a difícil (4 de dificultad 1, 3 de dificultad 2 y 3 de dificultad 3; nunca Experto, que es para
quien lo elige). Sin comodines. Se
juega **una vez al día**: el intento se gasta al crear la partida. Al completarlo da 60 monedas
(más la XP de los aciertos) y la puntuación entra en la clasificación del día. El «día» es el día
de juego (horario de Madrid, §0).

```json
{"day":"2026-12-20","status":"available","canPlay":true,"off":false,"questions":10,"reward":{"coins":60},"myScore":null,"players":0,"resetsInMs":24648475,"resetsAt":"2026-12-20T23:00:00.000Z"}
```

Tras jugarlo:

```json
{"day":"2026-12-20","status":"done","canPlay":false,"off":false,"questions":10,"reward":{"coins":60},"myScore":{"score":2452,"correct":9,"total":10,"durationMs":40,"finishedAt":"2026-12-20T16:09:11.574Z","rank":1,"players":1},"players":1,"resetsInMs":24648420,"resetsAt":"2026-12-20T23:00:00.000Z"}
```

| Clave | Significado |
|---|---|
| `day` | día de juego del reto |
| `status` | `available` (por jugar) · `playing` (partida del reto en marcha) · `done` (completado) · `missed` (lo empezó y lo abandonó o caducó: hoy ya no puede) · `unavailable` (hoy no hay reto) |
| `canPlay` | `true` solo con `available` |
| `off` | el profe ha apagado el reto (§22): `status` es `unavailable` si no lo había empezado; lo ya jugado o a medias se sigue viendo |
| `questions` | preguntas del reto (10) |
| `reward.coins` | monedas por completarlo |
| `myScore` | `null`, o mi resultado de hoy: `score`, `correct`, `total`, `durationMs` (suma de los tiempos de respuesta), `finishedAt`, `rank` (mi puesto) y `players` |
| `players` | jugadores que lo han completado hoy |
| `resetsInMs`, `resetsAt` | cuánto falta y a qué hora (UTC) empieza el reto siguiente (medianoche de Madrid) |

Las preguntas de cada día se **fijan** la primera vez que alguien las pide y se guardan: si el profe apaga o enciende planetas o
dificultades (§22), el cambio se nota en el reto del día siguiente.

La clasificación ordena por más puntuación; a igualdad, menos tiempo de respuesta y, después,
quien terminó antes.

**Jugar**: `POST /api/games` con `{"mode":"daily"}` (se ignoran `packIds` y `difficulty`).
Durante la partida `game.dailyDay` es el día y `game.powerups.allowed` es `false`. Errores:

```json
{"error":{"code":"conflict","message":"Ya has jugado el reto de hoy. ¡Mañana hay uno nuevo!","details":{"reason":"daily_played"}}}
{"error":{"code":"conflict","message":"En el reto diario no se pueden usar comodines.","details":{"reason":"not_allowed"}}}
```

y `409 conflict` con `reason: "daily_unavailable"` («Hoy no hay reto diario. ¡Vuelve mañana!») si
no hay preguntas suficientes en los planetas gratuitos.

Al terminar, `summary.daily` trae el puesto y `earnings.dailyCoins` el premio (real, solo las
partes propias):

```json
{"summary":{"mode":"daily","answered":10,"total":10,"correct":9,"wrong":1,"accuracy":90,"score":2452,"maxStreak":7,
  "daily":{"day":"2026-12-20","rank":1,"players":1},
  "earnings":{"answerCoins":0,"perfectCoins":0,"starCoins":0,"bossCoins":0,"bossGems":0,"dailyCoins":60,"answerXp":135,"completionXp":20}}}
```

Si el reto se abandona o caduca a medias no hay premio ni puntuación, y queda como `missed`.

El aviso `notices.dailyChallenge` de `GET /api/me` es `true` mientras el reto de hoy esté por
jugar; `GET /api/games/overview` incluye este mismo objeto en `daily`.

### 12.3 Estadísticas: `GET /api/stats`

<!-- área: economía/meta -->

Requiere sesión. Estadísticas **personales** del jugador con sesión (no hay forma de pedir las de otro).

```json
{"totals":{"games":3,"answers":30,"correct":29,"accuracy":97,"bestStreak":10,"perfectGames":2,"onlineGames":0,"onlineWins":0,"avgMs":3,"daysPlayed":1},
 "records":{"bestStreak":10,"loginStreak":1,"bestLoginStreak":1,"bestTrophies":0,"stars":0},
 "byPack":[{"packId":"mates","name":"Planeta Númerix","emoji":"🔢","answers":30,"correct":29,"accuracy":97,"avgMs":3}],
 "bestPack":"mates","weakestPack":null,
 "byDifficulty":[{"difficulty":1,"name":"Fácil","icon":"🌱","answers":30,"correct":29,"accuracy":97,"avgMs":3},
                 {"difficulty":2,"name":"Media","icon":"🚀","answers":0,"correct":0,"accuracy":0,"avgMs":0},
                 {"difficulty":3,"name":"Difícil","icon":"🔥","answers":0,"correct":0,"accuracy":0,"avgMs":0},
                 {"difficulty":4,"name":"Experto","icon":"🎓","answers":0,"correct":0,"accuracy":0,"avgMs":0}],
 "byMode":[{"mode":"classic","name":"Partida rápida","icon":"⚡","games":3,"bestScore":1950,"bestCorrect":10,"wins":0},
           {"mode":"timeattack","name":"Contrarreloj","icon":"⏱️","games":0,"bestScore":0,"bestCorrect":0,"wins":0}],
 "days":[{"day":"2026-12-19","answers":0,"correct":0,"accuracy":0,"avgMs":0,"games":0,"score":0},
         {"day":"2026-12-20","answers":30,"correct":29,"accuracy":97,"avgMs":3,"games":3,"score":5385}]}
```

(Ejemplo recortado: `byMode` trae los 9 modos —`classic`, `timeattack`, `survival`, `adventure`,
`daily`, `review`, `quick`, `private`, `class`— y `days` los últimos 14 días. El `avgMs` de 3 ms es
de una prueba automática.)

| Campo | Significado |
|---|---|
| `totals` | partidas, respuestas, aciertos, `accuracy` (% entero), mejor combo, partidas perfectas, online jugadas/ganadas, `avgMs` (tiempo medio por respuesta) y `daysPlayed` (días distintos con alguna respuesta) |
| `records` | mejor combo, `loginStreak` (los días que ha venido; `bestLoginStreak`, lo mismo, es para la versión 13), máximo de trofeos, estrellas de Campaña |
| `byPack[]` | por planeta jugado (orden del catálogo): respuestas, aciertos, `accuracy`, `avgMs` |
| `bestPack` / `weakestPack` | id del planeta que mejor / peor se le da, contando solo los que tienen 10 respuestas o más (`weakestPack` necesita al menos dos planetas así); `null` si no hay datos |
| `byDifficulty[]` | siempre las cuatro dificultades (1-4, con Experto), aunque no se hayan jugado |
| `byMode[]` | siempre todos los modos: partidas, mejor puntuación, más aciertos en una partida y victorias (online) |
| `days[]` | últimos 14 días de juego, del más antiguo a hoy, con ceros en los días sin jugar: respuestas, aciertos, `accuracy`, `avgMs`, partidas y puntos |

Los récords por modo de las partidas individuales están también en `GET /api/games/records` (§10).

## 13. Clasificaciones (`/api/leaderboards`)

<!-- área: economía/meta -->

Todas requieren sesión. Cuatro clasificaciones (`type`):

| `type` | Qué ordena | Periodo |
|---|---|---|
| `xp` | experiencia total | siempre |
| `weekly` | puntos sumados en las partidas de esta semana (una partida individual suma su puntuación, como mucho 10 000) | semana de juego (lunes a domingo); empieza de cero cada lunes |
| `trophies` | trofeos de las batallas online | siempre |
| `daily` | puntuación en el reto diario | un día (hoy, o el que se pida con `day`) |

y dos ámbitos (`scope`): `global` (todos; por defecto) o `friends` (yo y mis amigos aceptados).
Empates: en `xp` y `trophies` gana la cuenta más antigua; en `weekly`, quien llegó antes a esos
puntos; en `daily`, quien tardó menos.

### `GET /api/leaderboards?scope=global|friends`

Portada: mi puesto en cada clasificación.

```json
{"scope":"global","boards":[
  {"type":"xp","name":"Experiencia","icon":"⭐","unit":"XP","period":null,"resetsInMs":null,"total":4,"rank":1,"value":380},
  {"type":"weekly","name":"Semana","icon":"📆","unit":"puntos","period":"2026-W51","resetsInMs":24370174,"total":1,"rank":1,"value":5385},
  {"type":"trophies","name":"Trofeos","icon":"🏆","unit":"trofeos","period":null,"resetsInMs":null,"total":4,"rank":3,"value":0},
  {"type":"daily","name":"Reto diario","icon":"📅","unit":"puntos","period":"2026-12-20","resetsInMs":24370174,"total":0,"rank":null,"value":0}]}
```

`total` = jugadores en esa clasificación; `rank` = mi puesto (`null` si aún no tengo puntuación en
ese periodo); `value` = mi valor.

### `GET /api/leaderboards/:type?scope=global|friends&day=YYYY-MM-DD`

Los 50 primeros y **siempre** mi posición. `day` solo vale con `type=daily` (por defecto, hoy).

```json
{"type":"xp","name":"Experiencia","icon":"⭐","unit":"XP","scope":"global","period":null,"resetsInMs":null,"total":4,
 "entries":[
  {"rank":1,"id":3,"username":"Lunamocyy","level":3,"equipped":{"avatar":"lumi","frame":"cielo","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","value":380,"isMe":true},
  {"rank":2,"id":1,"username":"Lunanexlx","level":1,"equipped":{"avatar":"lumi","frame":"cielo","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","value":0,"isMe":false},
  {"rank":3,"id":2,"username":"Marconexlx","level":1,"equipped":{"avatar":"bolt","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","value":0,"isMe":false},
  {"rank":4,"id":4,"username":"Marcomocyy","level":1,"equipped":{"avatar":"bolt","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","value":0,"isMe":false}],
 "me":{"rank":1,"id":3,"username":"Lunamocyy","level":3,"equipped":{"avatar":"lumi","frame":"cielo","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","value":380,"isMe":true}}
```

Sin puntuación en el periodo (`GET /api/leaderboards/daily` antes de jugar el reto de hoy):

```json
{"type":"daily","name":"Reto diario","icon":"📅","unit":"puntos","scope":"global","period":"2026-12-20","resetsInMs":24370168,"total":0,"entries":[],
 "me":{"rank":null,"id":3,"username":"Lunamocyy","level":3,"equipped":{"avatar":"lumi","frame":"cielo","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","value":0,"isMe":true}}
```

| Campo | Significado |
|---|---|
| `period` | `null` (xp, trophies), semana `"YYYY-Www"` (weekly) o día `"YYYY-MM-DD"` (daily) |
| `resetsInMs` | milisegundos hasta que se reinicia (`null` si no caduca; 0 al consultar un día pasado) |
| `total` | jugadores con puntuación en esa clasificación y ámbito |
| `entries[]` | hasta 50, ya ordenadas: `rank`, perfil público (`id`, `username`, `level`, `equipped`, `trophies`, `league`), `value` e `isMe`. En `daily` cada entrada lleva además `correct`, `total` y `durationMs` |
| `me` | mi entrada con mi `rank` real aunque esté fuera de los 50; `rank: null` y `value: 0` si no tengo puntuación en ese periodo |

Errores: `400 validation` con `details.field` = `type`, `scope` o `day` (tipo o ámbito
desconocidos; `day` mal escrito o usado en una clasificación que no es `daily`):

```json
{"error":{"code":"validation","message":"«clasificación» no es una opción válida.","details":{"field":"type"}}}
{"error":{"code":"validation","message":"El día debe tener la forma AAAA-MM-DD.","details":{"field":"day"}}}
```

## 14. Amigos (`/api/friends`)

<!-- área: economía/meta -->

Todas requieren sesión. Máximo **100 amigos** por jugador y 30 solicitudes enviadas sin contestar.
`:userId` es siempre el `id` numérico del otro jugador.

Perfil público (el que aparece en todas las listas): `{ id, username, level, equipped, trophies, league }`.

### `GET /api/friends`

```json
{"friends":[{"id":6,"username":"Orionmkgh","level":1,"equipped":{"avatar":"bolt","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","online":true,"since":"2026-12-20T16:14:40.759Z"}],
 "incoming":[],"outgoing":[],
 "counts":{"friends":1,"incoming":0,"outgoing":0},"max":100}
```

- `friends[]`: perfil público + `online` (tiene el juego abierto ahora mismo) + `since`. Vienen los
  conectados primero y después por apodo.
- `incoming[]`: solicitudes que me han enviado; `outgoing[]`: las que he enviado yo. Perfil
  público + `requestedAt`:

  ```json
  {"friends":[],"incoming":[{"id":3,"username":"Lunamocyy","level":3,"equipped":{"avatar":"lumi","frame":"cielo","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","requestedAt":"2026-12-20T16:13:49.798Z"}],"outgoing":[],"counts":{"friends":0,"incoming":1,"outgoing":0},"max":100}
  ```
- `counts.incoming` es lo mismo que el aviso `friendRequests` de `/api/me`.

### `GET /api/friends/search?q=<texto>`

Busca jugadores cuyo apodo **empieza** por `q` (mínimo 2 caracteres, sin distinguir mayúsculas).
Hasta 10 resultados, primero la coincidencia exacta y los apodos más cortos; nunca sale uno mismo.
Tampoco salen quienes me han bloqueado ni quienes tienen el juego online apagado por sus padres
(`permissions.online: "off"`), salvo que ya tenga relación con ellos (amigos o solicitud).
Límite: 40 búsquedas por minuto.

```json
{"results":[{"id":4,"username":"Marcomocyy","level":1,"equipped":{"avatar":"bolt","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","relation":"none"},
            {"id":2,"username":"Marconexlx","level":1,"equipped":{"avatar":"bolt","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","relation":"none"}]}
```

`relation` (también en el perfil público, §15): `"none"`, `"friend"`, `"outgoing"` (le he enviado
solicitud), `"incoming"` (me la ha enviado él; se puede aceptar) o `"self"`.

Error: `400 validation` (`details.field: "q"`) si falta o es demasiado corto o largo:

```json
{"error":{"code":"validation","message":"Escribe al menos 2 letras del apodo.","details":{"field":"q"}}}
```

### `POST /api/friends/requests`

Envía una solicitud. Cuerpo: `{ "username": "<apodo>" }`. Límite: 40 por hora.

```json
{"status":"pending","user":{"id":4,"username":"Marcomocyy","level":1,"equipped":{"avatar":"bolt","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","requestedAt":"2026-12-20T16:13:49.798Z"}}
```

Si ese jugador **ya me había enviado una a mí**, se acepta en el acto y la respuesta es la de
aceptar (`"status":"accepted"`, con `rewards` y `wallet`; ver abajo).

Errores (reales):

```json
{"error":{"code":"conflict","message":"Ya le has enviado una solicitud. Ahora tiene que aceptarla."}}
{"error":{"code":"validation","message":"¡Ese eres tú! Escribe el apodo de otro jugador.","details":{"field":"username"}}}
{"error":{"code":"not_found","message":"No encontramos a ningún jugador con ese apodo. ¿Está bien escrito?"}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | falta `username`, no es texto, es demasiado largo o es el propio apodo |
| 404 | `not_found` | no hay nadie con ese apodo |
| 409 | `conflict` | ya sois amigos · ya se la habías enviado · tienes 100 amigos · tienes 30 solicitudes sin contestar · lo tienes bloqueado (desbloquéalo antes) · sus padres han desactivado el online (`onlinePermission: "off"`, §17): «Ese jugador no puede recibir solicitudes de amistad.» |
| 429 | `rate_limited` | más de 40 solicitudes en una hora |

### `POST /api/friends/requests/:userId/accept`

Acepta la solicitud que me envió `:userId`. Sin cuerpo.

```json
{"status":"accepted",
 "user":{"id":3,"username":"Lunamocyy","level":3,"equipped":{"avatar":"lumi","frame":"cielo","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","online":false,"since":"2026-12-20T16:13:49.817Z"},
 "rewards":{"coins":50,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primer-amigo","name":"Primer amigo","icon":"🤝","tier":1,"tierName":"unico","description":"Añade a tu primer amigo.","reward":{"coins":50,"gems":0}}],"missions":[]},
 "wallet":{"coins":200,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":60,"trophies":0}}
```

`rewards` trae los logros de amistad de quien acepta (el otro jugador recibe los suyos y los verá
como logros nuevos). Errores: `404 not_found` si no hay solicitud pendiente de ese jugador (o ya
se contestó) y `409 conflict` si alguna de las dos listas está llena.

```json
{"error":{"code":"not_found","message":"No tienes ninguna solicitud de ese jugador."}}
```

**Solicitudes silenciadas.** Si el destinatario **rechazó una solicitud mía hace menos de 30 días**
o **me tiene bloqueado**, la respuesta es exactamente la misma (`200`, `"status":"pending"`) y la
solicitud me sale en `outgoing` (puedo cancelarla), pero a él no le llega ningún aviso ni le aparece
en `incoming` ni en `friendRequests`. Si él me envía después una solicitud a mí, nos hacemos amigos
como siempre (y se olvida el rechazo).

### `POST /api/friends/requests/:userId/reject`

Rechaza la solicitud que me envió `:userId` (se borra sin avisarle). Puede volver a pedirlo, pero
durante **30 días** sus nuevas solicitudes no me llegan (ver «solicitudes silenciadas»), salvo que
yo se la envíe antes. Responde `{"status":"rejected"}`. `404 not_found` si no existe.

### `DELETE /api/friends/requests/:userId`

Cancela la solicitud que **yo** envié a `:userId`. Responde `{"status":"cancelled"}`.
`404 not_found` si no existe.

### Bloquear: `POST /api/friends/:userId/block` · `DELETE /api/friends/:userId/block` · `GET /api/friends/blocked`

Para cortar a alguien que molesta (desde su perfil, una solicitud recibida o la lista de amigos).

- `POST /api/friends/:userId/block` (sin cuerpo) → `{"status":"blocked"}`. Si era mi amigo, deja de
  serlo (para los dos); se borra cualquier solicitud entre los dos; sus solicitudes nuevas quedan
  silenciadas para siempre y **ya no me encuentra en la búsqueda**. A él no se le avisa de nada.
  Repetirlo no cambia nada. Errores: `400 validation` (`:userId` no válido o soy yo), `404 not_found`
  (no existe ese jugador).
- `DELETE /api/friends/:userId/block` → `{"status":"unblocked"}`; `404 not_found` si no lo tenía
  bloqueado. Las solicitudes suyas que llegaron silenciadas siguen sin aparecer: tendrá que enviar otra.
- `GET /api/friends/blocked` →
  `{"blocked":[{"id":7,"username":"…","level":1,"equipped":{…},"trophies":0,"league":"bronce","blockedAt":"2026-12-20T16:20:00.000Z"}]}`
  (los más recientes primero).
- Mientras lo tenga bloqueado, si yo le envío una solicitud: `409 conflict` («Has bloqueado a ese
  jugador. Si quieres ser su amigo, antes desbloquéalo.»). En `relation` (búsqueda y perfil) un
  bloqueado sale como `"none"`.

### `DELETE /api/friends/:userId`

Deja de ser amigo de `:userId` (para los dos). Responde `{"status":"removed"}`. `404 not_found` si
no es amigo.

En las cuatro rutas con `:userId`: `400 validation` si no es un entero positivo.

### Aviso por WebSocket: `friends_update`

Si el otro jugador está conectado al WebSocket (§20) recibe al momento este mensaje, para refrescar
su lista de amigos y el globo de solicitudes:

```json
{"t":"friends_update","reason":"request","user":{"id":5,"username":"Vegamkgh","level":1,"equipped":{"avatar":"lumi","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce"}}
```

`reason`: `"request"` (te han enviado una solicitud), `"accepted"` (han aceptado la tuya),
`"cancelled"` (han retirado la que te enviaron) o `"removed"` (te han quitado de amigos). `user` es
el perfil público de quien lo ha hecho. Rechazar y bloquear no avisan.

Para que nadie pueda usar su apodo como mensaje repetido: el aviso `"request"` de un mismo jugador
llega **como mucho una vez al día**; si vuelve a enviar otra dentro de ese día, la solicitud aparece
igualmente en `GET /api/friends` y en `friendRequests`, pero sin aviso. `"cancelled"` solo llega si
llegó el `"request"` de esa misma solicitud. Las solicitudes silenciadas no avisan nunca. (Si el
cliente quiere el globo siempre al día, que refresque `GET /api/me` al volver a la pantalla.)

## 15. Perfil público (`/api/profile/:username`)

<!-- área: economía/meta -->

Requiere sesión.

### `GET /api/profile/:username`

Lo que un jugador puede ver de otro (o de sí mismo). Nunca incluye monedas, gemas, curso,
ajustes ni nada privado. El apodo no distingue mayúsculas.

**Amigos y desconocidos.** Lo más personal solo lo ven **sus amigos y él mismo** (`relation`
`"friend"` o `"self"`): `memberSince`, `streak`, `stats`, `friends` y `online`. Para cualquier otro
(`"none"`, y también `"incoming"`/`"outgoing"` mientras la solicitud está pendiente) esos cinco
campos llegan a `null`; el resto (apodo, avatar y lo equipado, nivel, liga y trofeos, estrellas,
planetas y logros) lo ve cualquiera.

```json
{"profile":{"id":7,"username":"LuisCometa","level":3,"equipped":{…},"trophies":160,"league":"bronce","bestTrophies":260,"bestLeague":"plata",
  "memberSince":null,"stars":0,"packsOwned":4,"packsTotal":24,"streak":null,"achievements":{…},"stats":null,
  "relation":"none","friends":null,"online":null}}
```

Visto por un amigo:

```json
{"profile":{"id":6,"username":"Orionmkgh","level":1,"equipped":{"avatar":"bolt","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce",
  "bestTrophies":0,"bestLeague":"bronce","memberSince":"2026-12","stars":0,"packsOwned":4,"packsTotal":24,
  "streak":{"current":1,"best":1},
  "achievements":{"unlocked":1,"total":50,"featured":[{"id":"primer-amigo","name":"Primer amigo","icon":"🤝","tier":1,"tierName":"unico","maxTier":1}]},
  "stats":{"games":0,"answers":0,"correct":0,"accuracy":0,"bestStreak":0,"perfectGames":0,"onlineGames":0,"onlineWins":0},
  "relation":"friend","friends":1,"online":true}}
```

| Campo | Significado |
|---|---|
| `id`, `username`, `level`, `equipped`, `trophies`, `league` | perfil público |
| `bestTrophies`, `bestLeague` | máximo histórico de trofeos y su liga |
| `memberSince` | mes de alta (`"YYYY-MM"`); `null` si no es amigo |
| `stars` | estrellas de Campaña |
| `packsOwned` / `packsTotal` | planetas que tiene / que existen |
| `streak` | `current`: los días que ha venido (`best`, lo mismo, es para la versión 13); `null` si no es amigo |
| `achievements` | `unlocked`/`total` y `featured`: hasta 6 logros destacados (los de mayor nivel y más recientes) con `id`, `name`, `icon`, `tier`, `tierName`, `maxTier` |
| `stats` | resumen: partidas, respuestas, aciertos, `accuracy` (% entero), mejor combo, partidas perfectas, batallas online jugadas y ganadas; `null` si no es amigo |
| `tournamentCups` | sus copas de torneo, 12 como mucho y lo último primero: `{ cup: "cometa"\|"estrella"\|"luna"\|"galaxia", month: "enero" }`. `galaxia`, la Copa Galaxia, solo quien llevaba el equipo que la ganó. Sin la clase ni el día: no salen del servidor (§26) |
| `relation` | `"self"`, `"friend"`, `"incoming"` (me ha enviado solicitud), `"outgoing"` (se la he enviado yo) o `"none"` |
| `friends` | cuántos amigos tiene; `null` si no es amigo |
| `online` | `true`/`false` solo si es amigo mío o soy yo; `null` para los demás (no se enseña) |

Errores: `404 not_found` si no existe ese apodo; `400 validation` si es más largo que un apodo.

```json
{"error":{"code":"not_found","message":"No encontramos a ningún jugador con ese apodo."}}
```

Las estadísticas **personales** del jugador (`GET /api/stats`) están en §12.3.

## 16. Paquetes de profe (`/api/custom-packs`)

<!-- área: extras -->

Paquetes de preguntas creados por los profes, para sus clases y para la tienda (reglas: [`docs/CONTROL.md`](CONTROL.md) §1.3). Todas las rutas
requieren sesión. **Solo su autor lo abre aquí** (con las respuestas): pedir, cambiar, exportar o borrar el
paquete de otra persona responde siempre `404 not_found`, igual que si no existiera.

- **Crear, cambiar, importar, duplicar y vender exige cuenta de profe** (`403 teacher_required`, comprobado en cada petición). Un alumno que
  tuviera paquetes de antes puede listarlos, abrirlos, descargarlos y borrarlos, pero no cambiarlos ni jugarlos (`canEdit: false`, `playable: false`).

- Máximo **20 paquetes** por profe y **200 preguntas** por paquete. Un paquete se puede **jugar**
  (`playable: true`) cuando tiene **5 preguntas o más**.
- Se juegan con el id público `"custom:<id>"` (campo `packId`) en Partida rápida, Contrarreloj, Supervivencia, Repaso, salas privadas, modo
  clase y deberes, solos o mezclados con planetas. No tienen Campaña ni salen en Batalla rápida, reto diario, oferta del día, cofres ni prueba del día.
- **Quién los puede poner en una partida**: su autor, siempre; otro profe, si está encendido; un alumno, si lo ha comprado y está encendido. En clase
  y en deberes el alumno lo juega sin tenerlo. Si el autor deja de ser profe, sus paquetes se comportan como apagados.
- Las respuestas cuentan en las estadísticas del alumno, en Repaso y en el Seguimiento de «Mis clases» (§21.4), pero el paquete no cuenta como planeta.
- Todos los textos pasan el filtro de palabras malsonantes y se guardan sin espacios sobrantes. El
  filtro lee también letras disfrazadas (ancho completo «ｐｕｔａ», cirílicas «Рutа»), letras tapadas
  con `*` («p*ta») y palabrotas partidas entre dos palabras («mi erda», «pu.ta»): todas dan `400 validation`.
  **El cliente debe pintarlos con `textContent`**, nunca como HTML.
- Límites de frecuencia: 120 altas/cambios por minuto y 40 importaciones cada 10 minutos por jugador.

**Paquete (resumen)**: `{ id, packId, name, description, emoji, colors, style, questionCount, questionCounts, playable, store, createdAt, updatedAt }`

| Campo | Significado |
|---|---|
| `id` | número; es el `:id` de las rutas |
| `packId` | `"custom:<id>"`: el id que se pone en `packIds` al jugarlo y en `id` al comprarlo |
| `name` | 2–40 caracteres |
| `description` | 0–200 caracteres |
| `emoji` | un solo emoji (por defecto `"⭐"`) |
| `colors` | exactamente 3 colores `"#RRGGBB"` (se devuelven en mayúsculas) |
| `style` | textura del planeta, una de `styles` |
| `questionCounts` | preguntas por dificultad `{"1":n,"2":n,"3":n}` |
| `store` | su estado en la tienda: `on` · `price` en monedas (0 = gratis; 500 mientras no se cambie) · `owners` alumnos que lo tienen · `since` primera vez que se encendió (`null` = nunca) · `canPublish` se puede encender ya · `missing` preguntas que faltan para llegar a 10 |

**Pregunta**: `{ id, position, d, t, q, o, a, x, img, alt, oi, image, optionImages }`, el mismo formato que los planetas oficiales:

| Campo | Significado |
|---|---|
| `d` | dificultad: `1` fácil, `2` media, `3` difícil (los paquetes de profe no tienen Experto: la tabla `custom_questions` solo admite 1-3; en una sala en Experto sus preguntas salen igual, empezando por las de 3) |
| `t` | `"multiple"` (4 opciones), `"truefalse"`, `"match"`, `"order"`, `"write"`, `"tap"`, `"clock"` o `"pay"` (los seis últimos, abajo) |
| `q` | enunciado, 3–150 caracteres (110 en `match` y `order`) |
| `o` | en `multiple`: exactamente 4 opciones distintas de 1–42 caracteres; en `truefalse`: `null` (no se envía) |
| `a` | en `multiple`: índice 0–3 de la opción correcta; en `truefalse`: `true` o `false` |
| `x` | explicación, 0–180 caracteres (**opcional** aquí; en los oficiales es obligatoria) |
| `img` | imagen de la pregunta: referencia de un dibujo de la biblioteca (`GET /api/custom-images/library`) o de una foto suya (`"foto:<id>"`); `null` = sin imagen |
| `alt` | qué se ve, 0–120 caracteres. Vacío: los jugadores reciben «Imagen de la pregunta» |
| `oi` | solo en `multiple`: 4 referencias distintas, en el orden de `o`; `null` = respuestas de texto. Con `oi`, los textos de `o` que falten se rellenan con el nombre del dibujo o «Foto 1»… |
| `image`, `optionImages` | **solo en las respuestas**: esas imágenes para enseñarlas (§0.4), en el orden de `o` |
| `snd` | sonido de la pregunta, en cualquier tipo: referencia de la biblioteca (`GET /api/custom-sounds/library`) o de un sonido suyo (`"audio:<id>"`); `null` o vacío = sin sonido |
| `say` | qué se oye, 2–160 caracteres. **Obligatorio** con `snd`, salvo si es de la biblioteca (vacío = su nombre). Sin `snd` se ignora. Los alumnos lo ven al corregir |
| `sound` | **solo en las respuestas**: `{ src, ms }` para oírlo (§0.6), o `null` |

**Unir, ordenar y escribir** (`docs/FORMATOS.md`; las reglas son `formatErrors` de `/shared/formats.js`, la misma función que puede usar el editor):

| `t` | Campos propios (además de `d`, `q`, `x`, `img`, `alt`) |
|---|---|
| `match` | `l`, `r`: 3 o 4 textos de 1–28 caracteres, distintos dentro de cada columna; `l[i]` va con `r[i]`. `li`, `ri` (opcionales): una referencia por tarjeta de esa columna, todas o ninguna |
| `order` | `o`: 3–5 textos de 1–34 caracteres, **en el orden bueno**. `oi` (opcional): una referencia por tarjeta. `ends` (opcional): `[principio, final]`, hasta 14 caracteres cada uno |
| `write` | `kind`: `"number"` o `"text"`. `a`: lo que hay que escribir (texto; hasta 24 caracteres, 12 si es número). `unit` (opcional, solo números): hasta 10. `ok` (opcional): hasta 8 respuestas que también valen |

- Con `li`, `ri` u `oi`, el texto que falte se rellena con el nombre del dibujo o «Foto 1»…, como en `multiple`.
- Lo que no es de su tipo se ignora, y lo opcional que llegue vacío (`""`, `[]`, `["", ""]`, `[null, null, null]`) cuenta como no puesto.
- En las respuestas solo salen los campos que tenga la pregunta, y además, listos para enseñar y en el orden en que se escribieron, `left` y `right`
  (`match`) o `items` (`order`): `[{ text, image|null }]`. `o` y `a` son `null` donde no se usan.

```json
{"d":1,"t":"match","q":"Une cada animal con lo que nos da","l":["Gallina","Vaca","Abeja"],"r":["Huevos","Leche","Miel"],"li":["dibujo:gallina","dibujo:vaca","dibujo:abeja"],"x":""}
{"d":1,"t":"order","q":"Ordena de menor a mayor","o":["12","21","35"],"ends":["Menor","Mayor"],"x":""}
{"d":2,"t":"write","q":"¿Cuánto es 7 × 8?","kind":"number","a":"56","unit":"cm","x":""}
{"d":2,"t":"write","q":"Escribe en inglés «perro»","kind":"text","a":"dog","ok":["a dog"],"x":""}
```

**Tocar el mapa, poner el reloj y pagar** (`docs/MAPAS.md` §9, `docs/HACER.md` §11). Con lo de la primera columna basta: lo demás sale solo.

| `t` | Hace falta | Si se quiere |
|---|---|---|
| `tap` | `map`: el mapa. `a`: la zona o las zonas que valen (texto o lista). Los dos, por su clave (`"aragon"`) o por su nombre (`"Aragón"`), como en `GET /api/custom-maps` | `pin`: dónde va la chincheta «Estás aquí» (un punto o una zona). `look` (solo con `pin`): hacia dónde mira, `n`, `ne`, `e`, `se`, `s`, `so`, `o` o `no`. No lleva `img`: se ignora |
| `clock` | `a`: la hora, `"16:35"`, o una lista de hasta 4 si valen varias. O, en vez de `a`, `base` (`"3:40"`) y `shift` (minutos que pasan, de -720 a 720 y sin el 0): la respuesta se calcula | `face`: `numeros` (por defecto), `romanos`, `rayas`, `digital` o `digital24`. `step`: 1, 5, 15 o 30 (por defecto 5, o 1 si la hora lo pide). `from`: dónde empieza (por defecto la hora de `base` o las 12:00, y otra si esa es la respuesta) |
| `pay` | `a`: la cantidad. Un número son **céntimos** (`340`); un texto, **euros** (`"3,40"`). O, en vez de `a`, `cost` y `paid` (lo que cuesta y lo que se entrega): la respuesta es el cambio | `purse`: el monedero, `"2x2e+1e+3x20c"`, `"2 de 2 €, 1 de 1 €"` o `[[200,2],[100,1]]`; hasta 8 clases y 24 piezas. Vacío: se pone uno con el que se puede pagar. `pieces` (número justo de piezas), `same` (`true`: todas iguales), `fewest` (`true`: con las menos; no va con los otros dos) |

- Se guarda y se devuelve ya ordenado: `a` es una lista de claves (`tap`), una lista de horas sin cero delante y, si no es `digital24`, de 12 horas (`clock`: `"16:35"` → `["4:35"]`), o
  céntimos (`pay`). Lo que vale lo de siempre (`numeros`, 5, las 12:00) no aparece. Lo que se devuelve se puede volver a mandar tal cual.
- Las reglas de reloj y pagar son `tidyHands(pregunta)` de `/shared/teacher-formats.js`, la misma función para el editor; `handsAdvice()` da los consejos que no impiden guardar.
- Los fallos llevan el campo tal como se escribió: `map`, `a` (o `a[1]`), `pin`, `look`, `face`, `step`, `from`, `base`, `shift`, `purse`, `pieces`, `same`, `fewest`, `cost`, `paid`.
- **Solo en las respuestas**, para enseñarlas a su autor. En `tap`: `mapView` (`{ src, w, h, pin: { x, y, look }|null }`, como `map` en una partida), `correct` (números de zona) y `names`
  (`{ "<n>": "Aragón" }`); ahí `map` es la clave, y en los demás tipos, `null`. En `clock` y `pay`: `hands` y `solution`, como en §0.8.
- Repetida es la que tiene el mismo enunciado y el mismo mapa con la misma chincheta, la misma hora o la misma cantidad (aunque cambie el monedero).

```json
{"d":1,"t":"tap","q":"Toca Aragón.","map":"espana-comunidades","a":"aragon","x":""}
{"d":1,"t":"clock","q":"Pon el reloj a las cinco menos veinticinco.","a":"16:35","x":""}
{"d":2,"t":"pay","q":"Un helado cuesta 2,60 € y pagan con 5 €. Da el cambio.","cost":"2,60","paid":"5","x":""}
```

Una pregunta con sonido grabado, tal como la devuelve el servidor al crearla o editarla:

```json
{"id":13,"position":13,"d":1,"t":"multiple","q":"¿Qué animal es?","o":["Gallo","Gato","Perro","Vaca"],"a":0,"x":"","img":null,"alt":"","oi":null,"snd":"audio:67ee4e682fa398acad67dfa7027301d1","say":"Canta un gallo","image":null,"optionImages":null,"sound":{"src":"/snd/audio/67ee4e682fa398acad67dfa7027301d1","ms":1840}}
```

Los resúmenes de paquete llevan **`soundCount`** (cuántas llevan sonido). Con el interruptor del profe apagado (§22) esas no cuentan para `playable`, y
elegir un paquete que sin ellas no llega a 5 da `403 locked` con `reason: "sounds_off"`:

```json
{"error":{"code":"locked","message":"Casi todas las preguntas de «Sonidos de la granja» llevan sonido, y están apagadas. Enciéndelas en el Panel del profe.","details":{"reason":"sounds_off","packId":"custom:1"}}}
```

Como el autor es quien escribe las preguntas, el editor **sí** recibe la respuesta correcta (`a`).
Durante una partida se aplican las normas de siempre: los jugadores no la reciben antes de contestar.

### `GET /api/custom-packs`

`canEdit`: es cuenta de profe y puede crearlos y cambiarlos. Lista los paquetes del jugador (por orden de creación) y todo lo que el editor necesita
para validar antes de enviar. Recién registrado:

```json
{"packs":[],"canEdit":true,"limits":{"maxPacks":20,"maxQuestions":200,"minQuestionsToPlay":5,"nameMin":2,"nameMax":40,"descriptionMax":200,"questionMin":3,"questionMax":150,"optionMax":42,"explanationMax":180,"options":4},"styles":["rings","stripes","continents","spots","gas","craters","crystals","lava","ice"],"defaults":{"emoji":"⭐","colors":["#6C4DF6","#3A1C71","#FFD166"],"style":"spots"},"csvColumns":["dificultad","tipo","pregunta","opcion1","opcion2","opcion3","opcion4","correcta","explicacion"]}
```

Con paquetes (recortado a uno):

```json
{"packs":[{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":7,"questionCounts":{"1":3,"2":3,"3":1},"playable":true,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":3},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.860Z"}],"canEdit":true,"limits":{"maxPacks":20,"maxQuestions":200,"minQuestionsToPlay":5,"nameMin":2,"nameMax":40,"descriptionMax":200,"questionMin":3,"questionMax":150,"optionMax":42,"explanationMax":180,"options":4},"styles":["rings","stripes","continents","spots","gas","craters","crystals","lava","ice"],"defaults":{"emoji":"⭐","colors":["#6C4DF6","#3A1C71","#FFD166"],"style":"spots"},"csvColumns":["dificultad","tipo","pregunta","opcion1","opcion2","opcion3","opcion4","correcta","explicacion"]}
```

### `POST /api/custom-packs`

Crea un paquete vacío. Cuerpo: `name` obligatorio; `description`, `emoji`, `colors` y `style`
opcionales (si faltan se usan los de `defaults`).

```json
{"name":"Los ríos de mi pueblo","description":"Preguntas para el examen del jueves.","emoji":"🏞️","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents"}
```

Respuesta:

```json
{"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Preguntas para el examen del jueves.","emoji":"🏞️","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":0,"questionCounts":{"1":0,"2":0,"3":0},"playable":false,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":10},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.816Z"}}
```

Errores (reales):

```json
{"error":{"code":"validation","message":"«nombre» es demasiado corto (mínimo 2 letras).","details":{"field":"name","errors":[{"field":"name","message":"«nombre» es demasiado corto (mínimo 2 letras)."}]}}}
{"error":{"code":"validation","message":"«nombre» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!","details":{"field":"name","errors":[{"field":"name","message":"«nombre» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!"}]}}}
{"error":{"code":"conflict","message":"Ya tienes 20 paquetes, que es el máximo. Borra alguno para crear otro.","details":{"reason":"max_packs","max":20}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.field`: `name`, `description`, `emoji`, `colors`, `style` (longitud, formato o palabra malsonante) |
| 409 | `conflict` | `details.reason: "max_packs"`: ya tiene 20 paquetes |

### `GET /api/custom-packs/:id`

El paquete con todas sus preguntas, en orden (`position` va de 1 a n, sin huecos). Ejemplo recortado a 3 preguntas:

```json
{"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":7,"questionCounts":{"1":3,"2":3,"3":1},"playable":true,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":3},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.860Z","questions":[{"id":1,"position":1,"d":1,"t":"multiple","q":"¿Qué río pasa por la ciudad de Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."},{"id":3,"position":2,"d":1,"t":"multiple","q":"¿Dónde nace el Ebro?","o":["Fontibre","Madrid","Sevilla","Lugo"],"a":0,"x":"Nace en Fontibre, Cantabria."},{"id":4,"position":3,"d":2,"t":"truefalse","q":"El Guadalquivir pasa por Sevilla.","o":null,"a":true,"x":"Y también por Córdoba."}]}}
```

Paquete ajeno o inexistente:

```json
{"error":{"code":"not_found","message":"No encontramos ese paquete."}}
```

### `PATCH /api/custom-packs/:id`

Cambia nombre, descripción, emoji, colores o estilo. Solo se envían los campos que cambian.

```json
{"description":"Repaso de los ríos de España.","emoji":"🌊"}
```

Respuesta: `{ "pack": <resumen> }` (sin preguntas). Errores: los de crear, y `404 not_found`.

### `PUT /api/custom-packs/:id/store`

Pone el paquete en la tienda o lo quita, y le pone precio (solo su autor). Lo que no se envíe se queda como estaba.

```json
{"on":true,"price":100}
```

Respuesta: `{ "pack": <resumen> }`. Encendido, los alumnos lo ven y lo compran, y quien lo tiene lo juega; apagado, ni se ve ni se juega, y quien
lo compró lo recupera al encenderlo. Cambiar el precio solo afecta a las compras nuevas. Si los alumnos van a notar algo, llega
`control_changed` a todos los conectados (§22).

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.field`: `price` (entero de 0 a 5000), `on`, o `name`/`description` si ya no pasan el filtro de palabras |
| 403 | `teacher_required` | la cuenta no es de profe |
| 404 | `not_found` | no existe o es de otra persona |
| 409 | `not_enough_questions` | tiene menos de 10 preguntas: `details: { reason, min, count, missing }` |

**Mientras está encendido no puede bajar de 10 preguntas**: borrar una o importar con `mode: "replace"` da
`409 conflict` con `details.reason: "store_min_questions"` y no cambia nada.

### `DELETE /api/custom-packs/:id`

Borra el paquete y todas sus preguntas. No se puede deshacer. A cada alumno que lo compró se le devuelve **lo que pagó**, y desaparecen sus
restos (Repaso, vistas y estadísticas de ese paquete). Las partidas en marcha terminan con sus preguntas. Antes de confirmar, enseña `store.owners`.

```json
{"ok":true,"refunded":1}
```

`refunded`: alumnos que han recuperado monedas (sin contar a quienes lo tenían gratis).

### `POST /api/custom-packs/:id/duplicate`

Crea una copia con el nombre `"Copia de <nombre>"` (recortado a 40 caracteres) y las mismas preguntas.

```json
{"pack":{"id":3,"packId":"custom:3","name":"Copia de Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":7,"questionCounts":{"1":3,"2":3,"3":1},"playable":true,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":3},"createdAt":"2026-12-20T16:51:29.871Z","updatedAt":"2026-12-20T16:51:29.871Z"}}
```

Errores: `404 not_found`; `409 conflict` (`max_packs`).

### `POST /api/custom-packs/:id/questions`

Añade una pregunta al final. Cuerpo = una pregunta sin `id` ni `position`:

```json
{"d":1,"t":"multiple","q":"¿Qué río pasa por Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."}
{"d":2,"t":"truefalse","q":"El Tajo es el río más largo de la península ibérica.","a":true,"x":"Mide 1007 km."}
```

Respuesta: `{ question, pack }` (`pack` es el resumen actualizado):

```json
{"question":{"id":1,"position":1,"d":1,"t":"multiple","q":"¿Qué río pasa por Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."},"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":1,"questionCounts":{"1":1,"2":0,"3":0},"playable":false,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":9},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.828Z"}}
```

Errores (reales). Con varios fallos a la vez, `message` y `details.field` son los del primero y
`details.errors` los trae todos:

```json
{"error":{"code":"validation","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil).","details":{"field":"d","errors":[{"field":"d","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil)."},{"field":"q","message":"«pregunta» es demasiado corto (mínimo 3 letras)."},{"field":"o","message":"Hacen falta exactamente 4 respuestas."},{"field":"a","message":"Marca cuál de las 4 respuestas es la correcta."}]}}}
{"error":{"code":"conflict","message":"Esa pregunta ya está en el paquete.","details":{"field":"q","reason":"duplicate_question"}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.field`: `d`, `t`, `q`, `x`, `o`, `o[i]` (opción número i, desde 0), `a`, `img`, `alt`, `oi` (falta alguna o están repetidas), `oi[i]` (esa no se puede usar). En los formatos nuevos, también `l`, `r`, `li`, `ri`, `ends`, `ok` (la lista entera) o con su `[i]` (esa tarjeta, rótulo o alternativa), `kind` y `unit` |
| 409 | `conflict` | `details.reason: "duplicate_question"` (mismo enunciado con las mismas imágenes, sin contar mayúsculas ni tildes; en `match` y `order`, además, con las mismas tarjetas) o `"max_questions"` (ya hay 200) |

### `PUT /api/custom-packs/:id/questions/:questionId`

Sustituye una pregunta entera (mismo cuerpo y mismos errores que al añadir). Respuesta: `{ question, pack }`.

```json
{"question":{"id":1,"position":1,"d":1,"t":"multiple","q":"¿Qué río pasa por la ciudad de Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."},"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":2,"questionCounts":{"1":1,"2":1,"3":0},"playable":false,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":8},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.840Z"}}
```

### `DELETE /api/custom-packs/:id/questions/:questionId`

```json
{"ok":true,"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":1,"questionCounts":{"1":1,"2":0,"3":0},"playable":false,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":9},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.844Z"}}
```

### `POST /api/custom-packs/:id/questions/reorder`

Cuerpo: `{ "order": [<id de pregunta>, ...] }` con **todos** los ids del paquete, una vez cada uno, en
el orden nuevo. Respuesta: `{ "pack": <paquete con preguntas> }`. Si falta o sobra algún id: `400 validation`
(`details.field: "order"`).

```json
{"order":[2,1]}
```

### `POST /api/custom-packs/:id/import`

Importa preguntas de un archivo JSON o CSV al paquete. Hay dos formas de enviarlo:

1. **JSON normal**: `{ "format": "csv"|"json", "data": <texto del archivo u objeto JSON>, "mode": "append"|"replace", "onlyValid": false, "dryRun": false }`.
   Vale mientras todo quepa en los 100 kB de cualquier petición.
2. **El archivo tal cual** como cuerpo con `Content-Type: text/csv` o `text/plain` (hasta 512 kB) y
   las opciones en la URL: `POST /api/custom-packs/7/import?format=csv&mode=append&onlyValid=1&dryRun=0`.
   Es lo recomendable para archivos grandes.

| Opción | Valores | Significado |
|---|---|---|
| `format` | `"csv"`, `"json"` | obligatorio |
| `mode` | `"append"` (por defecto), `"replace"` | añadir a lo que hay o sustituir todas las preguntas |
| `onlyValid` | `false` (por defecto), `true` | `false`: si hay **algún** error no se importa **nada**. `true`: se importan las válidas y se informa de las demás |
| `dryRun` | `false` (por defecto), `true` | solo comprobar: devuelve el informe sin guardar nada (para la vista previa) |

**CSV**: primera fila de cabecera con `dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion`
(la columna `explicacion` puede faltar; el orden de las columnas da igual; se ignoran mayúsculas y tildes).
Separador `;` o `,` (se detecta en la cabecera; también tabulador). Las celdas pueden ir entre comillas
dobles (`""` = una comilla) y así contener el separador o saltos de línea. Máximo 1000 filas.

- `dificultad`: `1`, `2`, `3` o `facil`, `media`, `dificil`.
- `tipo`: `multiple` (también `opciones`, `test`) o `vf` (también `truefalse`, `verdadero/falso`). Vacío: se deduce.
- `correcta`: en `multiple`, el número de la opción `1`–`4`, la letra `A`–`D` o el texto exacto de la opción;
  en `vf`: `verdadero`/`falso` (también `v`/`f`, `true`/`false`, `si`/`no`).
- En `vf` las columnas de opciones se dejan vacías.
- `unir`: cada celda de opción es una pareja, `gallina=huevos`. Se parte por el primer `=`; uno que sea del texto se escribe `\=` (y una barra, `\\`).
- `ordenar`: las tarjetas en las opciones, ya en su orden.
- `escribir`: la respuesta en `correcta`, y en las opciones, lo que también vale. Es un número si lo son todas o si lleva unidad; para decirlo a mano,
  `escribir número` o `escribir palabra`.

Columnas que se pueden añadir (`csvExtraColumns` en `GET /api/custom-packs`): `opcion5` (quinta tarjeta de ordenar), `opcion6`–`opcion8` (más
alternativas al escribir), `unidad`, `principio` y `final` (los rótulos de ordenar), y las de tocar, poner el reloj y pagar:

| `tipo` | Hace falta | Si se quiere |
|---|---|---|
| `mapa` (también `tocar`, `tocar el mapa`) | `mapa` y `zona` (varias, con `\|`: `aragon \| navarra`). La clave o el nombre | `chincheta`, `mira` (`n`, `ne`… o `norte`) |
| `reloj` (también `poner el reloj`, `agujas`) | `hora`: `16:35` (varias, con `\|`) | `reloj` (`números`, `romanos`, `sin números`, `digital`, `digital 24 horas`), `salto` (1, 5, 15 o 30), `empieza` (`6:00`), `pasan` (`50`, `-20`: entonces `hora` es la de salida y la respuesta se calcula) |
| `pagar` (también `monedas`, `cambio`) | `precio`: `3,40` | `entrega` (`5`: entonces hay que dar el cambio), `monedero` (`2 de 2 €, 3 de 20 c`), `forma` (`5 monedas`, `iguales`, `5 monedas iguales`, `menos monedas`) |

Sin añadir columnas también se puede: se escribe en las de las opciones con su nombre delante (`mapa: cole`, `zona: patio`, `hora: 16:35`, `precio: 3,40`), en cualquier orden. La zona, la
hora o el precio valen además en `correcta`. Con `tipo` vacío se deduce. Si la hoja lleva la columna `mapa`, `hora` o `precio`, solo hacen falta además `dificultad` y `pregunta`.
Al descargar, las zonas y los mapas van por su clave.

```
dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion
1;mapa;Toca Aragón.;mapa: espana-comunidades;zona: aragon;;;;
1;reloj;Pon las cinco menos veinticinco.;hora: 16:35;;;;;
1;pagar;Paga la merienda.;precio: 3,40;;;;;
2;pagar;¿Cuánto te devuelven?;precio: 2,60;entrega: 5;;;;
```

```
dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion
1;unir;Une cada animal con lo que nos da;Gallina=Huevos;Vaca=Leche;Abeja=Miel;;;
1;ordenar;Ordena de menor a mayor;12;21;35;;;
2;escribir;¿Cuánto es 7 × 8?;;;;;56;
```

**JSON**: `{ "questions": [ <pregunta>, ... ] }`, un array de preguntas directamente, o un archivo
exportado (`GET .../export?format=json`). Cada pregunta con el formato de arriba (`d, t, q, o, a, x`, lo propio de su tipo y, si lleva imágenes, `img, alt, oi, li, ri`: dibujos de la biblioteca y
fotos propias; las fotos de otra cuenta son un error de su fila).

Ejemplo real: CSV de 4 filas con 2 errores, sin `onlyValid` → **no se importa nada**:

```json
{"format":"csv","data":"dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion\n1;multiple;¿Dónde nace el Ebro?;Fontibre;Madrid;Sevilla;Lugo;1;Nace en Fontibre, Cantabria.\n9;multiple;¿Dónde desemboca el Duero?;Oporto;Lisboa;Vigo;Cádiz;1;\n2;vf;El Guadalquivir pasa por Sevilla.;;;;;verdadero;Y también por Córdoba.\n1;multiple;¿Qué río es tonto?;Uno;Dos;Tres;Cuatro;2;"}
```

```json
{"error":{"code":"validation","message":"Hay 2 errores en el archivo y no se ha importado nada. Corrígelos o importa solo las preguntas válidas.","details":{"reason":"import_errors","total":4,"valid":2,"invalid":2,"errors":[{"row":3,"field":"d","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil)."},{"row":5,"field":"q","message":"«pregunta» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!"}]}}}
```

`errors[].row` es el número de fila del archivo (la cabecera es la 1) en CSV y el número de pregunta
(desde 1) en JSON; `field` es el campo de la pregunta que falla (puede faltar).

El mismo archivo con `"dryRun": true` (informe sin guardar) y con `"onlyValid": true` (importa las 2 válidas):

```json
{"imported":0,"total":4,"valid":2,"invalid":2,"errors":[{"row":3,"field":"d","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil)."},{"row":5,"field":"q","message":"«pregunta» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!"}],"soundsLost":[],"dryRun":true,"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":1,"questionCounts":{"1":1,"2":0,"3":0},"playable":false,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":9},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.844Z"}}
{"imported":2,"total":4,"valid":2,"invalid":2,"errors":[{"row":3,"field":"d","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil)."},{"row":5,"field":"q","message":"«pregunta» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!"}],"soundsLost":[],"dryRun":false,"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":3,"questionCounts":{"1":2,"2":1,"3":0},"playable":false,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":7},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.853Z"}}
```

Archivo enviado tal cual (`Content-Type: text/csv`, separador coma, comillas, respuesta por letra y por texto):

```
POST /api/custom-packs/1/import?format=csv&mode=append
dificultad,tipo,pregunta,opcion1,opcion2,opcion3,opcion4,correcta,explicacion
3,multiple,"¿Cuál es el río más caudaloso de España?",Ebro,"Tajo, el largo",Segura,Júcar,A,"Es el Ebro, con diferencia."
2,multiple,¿Qué río pasa por Toledo?,Tajo,Ebro,Miño,Turia,Tajo,
```

```json
{"imported":2,"total":2,"valid":2,"invalid":0,"errors":[],"soundsLost":[],"dryRun":false,"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":5,"questionCounts":{"1":2,"2":2,"3":1},"playable":true,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":5},"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.857Z"}}
```

Respuesta: `{ imported, total, valid, invalid, errors, dryRun, pack }` (`pack` = resumen actualizado).
Una pareja sin su `=` es un error de su fila sin `field`. Las preguntas repetidas (dentro del archivo o respecto a las que ya hay en modo `append`) cuentan
como error de su fila («Esta pregunta está repetida.»), y también las que ya no caben en el paquete
(«No cabe: un paquete puede tener como mucho 200 preguntas.»).

Errores:

```json
{"error":{"code":"validation","message":"Hay unas comillas sin cerrar en la fila 2.","details":{"field":"data","reason":"unreadable_file"}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.reason: "import_errors"` (hay filas con errores y no se pidió `onlyValid`; trae `total`, `valid`, `invalid`, `errors[]`, `soundsLost[]`) · `"unreadable_file"` (no es un CSV/JSON legible, falta la cabecera, comillas sin cerrar, más de 1000 filas, archivo vacío) · `details.field: "format"`/`"mode"` |
| 413 | `payload_too_large` | cuerpo JSON de más de 100 kB o archivo de más de 512 kB |

### `GET /api/custom-packs/:id/export?format=json|csv`

Descarga el paquete (`Content-Disposition: attachment`). `format` por defecto `json`. **Las fotos no viajan**: en el JSON la pregunta sale sin su
`img`, o sin sus `oi` (o `li`, o `ri`) si alguna es una foto (los dibujos de la biblioteca sí van); el CSV solo lleva texto. La cabecera **`X-Images-Lost`** dice cuántas
preguntas han perdido alguna imagen en el archivo (`0` = ninguna), para avisar al profe. Con los sonidos pasa lo mismo: en el JSON van los de la
biblioteca (`snd` y `say`), no los grabados o subidos, y en el CSV, ninguno; la cabecera **`X-Sounds-Lost`** dice cuántas preguntas lo han perdido.
En el JSON, esas llevan `"soundLost": true`: al importar no se dan por repetidas solo por tener el mismo enunciado, y `soundsLost` dice en qué filas están.

- JSON (`Content-Type: application/json`, archivo `los-rios-de-mi-pueblo.json`):

```json
{"format":"trivigalaxia-pack","version":1,"name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questions":[{"d":1,"t":"multiple","q":"¿Qué río pasa por la ciudad de Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."},{"d":1,"t":"multiple","q":"¿Dónde nace el Ebro?","o":["Fontibre","Madrid","Sevilla","Lugo"],"a":0,"x":"Nace en Fontibre, Cantabria."},{"d":2,"t":"truefalse","q":"El Guadalquivir pasa por Sevilla.","a":true,"x":"Y también por Córdoba."},{"d":3,"t":"multiple","q":"¿Cuál es el río más caudaloso de España?","o":["Ebro","Tajo, el largo","Segura","Júcar"],"a":0,"x":"Es el Ebro, con diferencia."},{"d":2,"t":"multiple","q":"¿Qué río pasa por Toledo?","o":["Tajo","Ebro","Miño","Turia"],"a":0,"x":""},{"d":1,"t":"multiple","q":"¿Cuánto es 11 + 11?","o":["22","23","24","25"],"a":0,"x":"11 + 11 = 22."},{"d":2,"t":"multiple","q":"¿Cuánto es 12 + 12?","o":["24","25","26","27"],"a":0,"x":"12 + 12 = 24."}]}
```

- CSV (`Content-Type: text/csv; charset=utf-8`, archivo `los-rios-de-mi-pueblo.csv`): con marca BOM
  para que Excel lo abra con tildes, separador `;` y saltos `\r\n`. `correcta` va como número 1–4 o
  `verdadero`/`falso`. Las celdas que empiezan por `=`, `+`, `-` o `@` llevan un apóstrofo delante
  (protección frente a fórmulas en hojas de cálculo) que la importación vuelve a quitar. Las columnas de más solo salen si
  alguna pregunta las usa: con las de siempre, el archivo es el de siempre.

```
dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion
1;multiple;¿Qué río pasa por la ciudad de Zaragoza?;Ebro;Tajo;Duero;Miño;1;El Ebro cruza Zaragoza de camino al Mediterráneo.
1;multiple;¿Dónde nace el Ebro?;Fontibre;Madrid;Sevilla;Lugo;1;"Nace en Fontibre, Cantabria."
2;truefalse;El Guadalquivir pasa por Sevilla.;;;;;verdadero;Y también por Córdoba.
3;multiple;¿Cuál es el río más caudaloso de España?;Ebro;"Tajo, el largo";Segura;Júcar;1;"Es el Ebro, con diferencia."
2;multiple;¿Qué río pasa por Toledo?;Tajo;Ebro;Miño;Turia;1;
1;multiple;¿Cuánto es 11 + 11?;22;23;24;25;1;11 + 11 = 22.
2;multiple;¿Cuánto es 12 + 12?;24;25;26;27;1;12 + 12 = 24.
```

El CSV no guarda nombre, descripción ni aspecto del paquete: solo las preguntas.

### `POST /api/custom-packs/import`

Crea un paquete **nuevo** a partir de un archivo: un JSON exportado (para pasar un paquete de una cuenta
a otra o compartirlo entre profes) o un CSV de preguntas. Dos formas de enviarlo, como en `/:id/import`:

1. **JSON normal**: `{ "format": "json"|"csv", "data": <objeto o texto del archivo>, "onlyValid": false, "dryRun": false, "name": "...", "description": "...", "emoji": "...", "colors": [...], "style": "..." }`.
2. **Archivo tal cual** (`text/plain` o `text/csv`) con las opciones en la URL:
   `POST /api/custom-packs/import?format=csv&name=R%C3%ADos&onlyValid=1&dryRun=0` (`colors` separados por
   comas). Sin `format`, un `text/csv` se lee como CSV y lo demás como JSON.

| Campo | Valores | Qué hace |
|---|---|---|
| `format` | `json` (por defecto), `csv` | formato del archivo |
| `onlyValid` | `false` (por defecto), `true` | importar las preguntas correctas aunque otras fallen |
| `dryRun` | `false` (por defecto), `true` | solo comprobar: devuelve el informe **sin crear el paquete** (`pack: null`) |
| `name`, `description`, `emoji`, `colors`, `style` | como en `POST /api/custom-packs` | datos del paquete |

Hace falta `name`: en un JSON exportado viene dentro del archivo (si se envía aparte, el de fuera manda,
p. ej. para importarlo con otro nombre); un CSV no lo guarda, así que va en el cuerpo o en la URL. El resto
del aspecto es opcional. Un JSON exportado puede no tener preguntas (se crea el paquete vacío); un CSV no.

```json
{"imported":7,"total":7,"valid":7,"invalid":0,"errors":[],"soundsLost":[],"dryRun":false,"pack":{"id":2,"packId":"custom:2","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":7,"questionCounts":{"1":3,"2":3,"3":1},"playable":true,"store":{"on":false,"price":500,"owners":0,"since":null,"canPublish":false,"missing":3},"createdAt":"2026-12-20T16:51:29.868Z","updatedAt":"2026-12-20T16:51:29.869Z"}}
```

Con `"dryRun": true` (mismo informe, nada guardado):

```json
{"imported":0,"total":2,"valid":1,"invalid":1,"errors":[{"row":2,"field":"q","message":"«pregunta» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!"}],"soundsLost":[],"dryRun":true,"pack":null}
```

Errores: los de crear un paquete (incluido `409 conflict` `max_packs`, también en el simulacro) y los de
importar. Si algo falla no se crea nada.

### `GET /api/custom-maps`

Los mapas y planos que se pueden poner en una pregunta de tocar, en el orden en que se enseñan. **Solo cuentas de profe**: dice qué es cada zona, y eso daría las respuestas. Los
dibujos no van dentro (son unos 58 kB, 14 comprimidos): `src` es el de cada uno, un fichero público que se pide al elegirlo, como en una partida (§0.7).

```json
{"families":[{"id":"espana","name":"España"}, …],
 "maps":[{"id":"espana-comunidades","name":"Comunidades y ciudades autónomas","what":"comunidad autónoma","family":"espana","src":"/maps/bbe29388efd1.json","w":640,"h":520,"compass":true,"told":false,
   "zones":[{"key":"andalucia","n":15,"name":"Andalucía","x":229.2,"y":372.5}, …],"points":[]}, …]}
```

`key` es lo que se guarda en `a` y en `pin`; `n`, el número de la zona dentro de su dibujo; `x`, `y`, un punto dentro de ella (para la chincheta). `points`: `[{ key, name, x, y }]`, los sitios
de la chincheta que no son zonas (la puerta, un cruce…). `what`: qué es cada zona, en singular. `compass`: si el dibujo lleva la rosa de los vientos. `told`: si el propio dibujo lleva escrito lo que es cada zona.
Lleva `ETag` y `Cache-Control: private, no-cache`. Errores: `401 unauthorized` y `403 teacher_required`.

### `GET /api/custom-images/library`

Los dibujos del juego que un profe puede poner en sus preguntas, en el orden en que se enseñan. **Solo cuentas de profe**: el nombre de cada dibujo
daría la respuesta de muchas preguntas (en Planeta Banderas, de casi todas), así que no está en ningún fichero público.

```json
{"library":[{"ref":"dibujo:manzana-roja","src":"/img/q/0a1b2c3d4e5f.svg","name":"Manzana roja","tags":["fruta"],"cat":"Comida"}]}
```

Lleva `ETag` y `Cache-Control: private, no-cache`: el navegador la guarda, pero pregunta cada vez (si no ha cambiado, `304` sin cuerpo).
Errores: `401 unauthorized` y `403 teacher_required`.

### `POST /api/custom-images`

Sube una foto para usarla en sus paquetes (solo cuentas de profe). El cuerpo es la foto tal cual, con `Content-Type: image/jpeg` o `image/webp`: como
mucho 150 KB (153 600 bytes) y entre 32 y 1600 px por lado (`photos` en `GET /api/custom-packs`: `{"maxBytes":153600,"minSide":32,"maxSide":1600}`).

```json
{"image":{"ref":"foto:9f2c4e…32 cifras hexadecimales","src":"/img/foto/9f2c4e…","w":1000,"h":750}}
```

`ref` es lo que se guarda en `img` u `oi`. El servidor mira los bytes, no el tipo declarado, y vuelve a montar el archivo solo con la imagen: fuera
EXIF (con la ubicación **y el giro**: hay que mandarla ya derecha, como la deja un `canvas`), XMP, comentarios, perfiles de color y lo que vaya pegado detrás.

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.reason`: `image_format` (no es JPEG ni WebP, es animada o CMYK) · `image_broken` (dañada o cortada) · `image_size` (medidas) · `upload_timeout` (más de 60 s en llegar) |
| 403 | `teacher_required` | no es cuenta de profe |
| 409 | `conflict` | `details.reason`: `image_quota` (sus fotos ya ocupan 40 MB) · `image_quota_total` (250 MB entre todos) |
| 413 | `payload_too_large` | más de 150 KB |
| 429 | `rate_limited` | más de 120 fotos en 10 minutos |

**`GET /img/foto/<id>`** (fuera de `/api`): la foto. La ve quien tenga el enlace, sin sesión (la necesitan los invitados de una clase); el id son 128 bits
al azar. Una foto se borra sola cuando lleva más de un día subida y ya no la usa ninguna pregunta, deber, informe ni partida en marcha, y al borrar la
cuenta del profe (entonces da `404` y las preguntas que la usaban, `src: null`).

### `GET /api/custom-sounds/library`

Los sonidos del juego que un profe puede poner en sus preguntas. **Solo cuentas de profe**: `name` es lo que se oye y lo que se propone como `say`. Primero
van los de `content/biblioteca-sonidos.json`, con su categoría (`cat`) y palabras para buscarlos (`tags`); detrás, los de las preguntas oficiales, con el planeta
como `cat` y sin `tags`.

```json
{"library":[{"ref":"grabacion:gallo","src":"/snd/q/7a74efc18a3bd0fff91d.mp3","ms":2170,"name":"El gallo","tags":["animal","ave","granja","cantar","quiquiriquí"],"cat":"Animales"},{"ref":"voz-en:umbrella","src":"/snd/q/fe908397a5cec5da5b30.mp3","ms":2000,"name":"Umbrella. It's an umbrella.","cat":"Planet English"}]}
```

Lleva `ETag` y `Cache-Control: private, no-cache`, como la de dibujos. Errores: `401 unauthorized` y `403 teacher_required`.

### `POST /api/custom-sounds`

Sube un sonido para usarlo en sus paquetes (solo cuentas de profe). El cuerpo es el archivo tal cual, con `Content-Type: audio/wav` (valen `audio/x-wav` y
`audio/wave`): **WAV PCM mono, 16 kHz, 16 bits, de 0,2 a 12 s** (`sounds` en `GET /api/custom-packs`: `{"maxBytes":388140,"minMs":200,"maxMs":12000,"sampleRate":16000}`).
El navegador convierte antes lo que se grabe o se elija.

```json
{"sound":{"ref":"audio:67ee4e682fa398acad67dfa7027301d1","src":"/snd/audio/67ee4e682fa398acad67dfa7027301d1","ms":1840}}
```

`ref` es lo que se guarda en `snd`. El servidor mira los bytes, no el tipo declarado, y vuelve a montar el archivo solo con las muestras: fuera título,
autor, programa y lo que vaya pegado detrás.

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.field: "sound"` y `details.reason`: `sound_format` (no es un WAV como el de arriba) · `sound_broken` (dañado o cortado) · `sound_length` (menos de 0,2 s o más de 12 s) · `sound_silent` (no se oye nada). Sin `field`: `upload_timeout` (más de 60 s en llegar) |
| 403 | `teacher_required` | no es cuenta de profe |
| 409 | `conflict` | `details.reason`: `sound_quota` (sus sonidos ya ocupan 40 MB) · `sound_quota_total` (250 MB entre todos) |
| 413 | `payload_too_large` | ocupa más de `maxBytes` |
| 429 | `rate_limited` | más de 120 sonidos en 10 minutos |

**`GET /snd/audio/<id>`** (fuera de `/api`): el sonido, para quien tenga el enlace, sin sesión. El id son 128 bits al azar. Se borra solo en los mismos casos
que las fotos (entonces, `404` y `"sound":{"src":null,"ms":0}`).

## 17. Zona de adultos (`/api/adults`)

<!-- área: extras -->

Ajustes sensibles de la cuenta y de la instalación, protegidos para que no los cambie un niño. Todas las rutas
requieren sesión (cookie). Las de «dentro de la zona» exigen además una **sesión de adulto**: un token que se
envía en la cabecera `X-Adult-Token`.

**Cómo se entra: la contraseña de adultos de la instalación** (decisión del dueño, SPEC §4 y §10)

- **Una sola contraseña para todo el servidor** (8 a 64 caracteres; los espacios de los extremos no cuentan).
  Abre la zona **desde cualquier cuenta** (`POST /unlock`) y es la que se pide para crear una **cuenta de profe**
  al registrarse (`POST /api/auth/register` con `teacher: true`, §2). El token de adulto sigue siendo solo de
  esa cuenta y esa sesión de navegador.
- **Valor inicial**: la variable de entorno `ADULT_PASSWORD`. Es un **secreto** de la configuración del servidor:
  nunca va en el código ni en el repositorio. Con menos de 8 o más de 64 caracteres (o con un salto de línea) el
  servidor no arranca y el mensaje lo explica sin repetir el valor. Al arrancar, si no hay contraseña guardada, se
  guarda cifrada (scrypt) en `app_kv`, clave `adults:password` (`{ hash, source: "env"|"zone"|"tool", updatedAt }`).
  Si la guardada se cambió desde la zona (`source: "zone"`), la variable **no** la pisa: así ese cambio sobrevive a
  los reinicios. Si vino de la variable o de la herramienta (`env`/`tool`) y `ADULT_PASSWORD` es ahora otra, al
  arrancar se guarda la nueva (cambiarla en el panel de la plataforma funciona).
- **Se cambia desde dentro de la zona**: `POST /adult-password` con la actual (§17.2). Cierra las demás sesiones de
  adulto.
- **Olvidada**: quien gestiona el servidor ejecuta `node tools/reset-adult-password.mjs`, que vuelve a poner el
  valor de `ADULT_PASSWORD` (lo toma de la variable, nunca del comando; sin apagar el juego; docs/DEPLOY.md §9.3).
- **Sin `ADULT_PASSWORD` ni contraseña guardada**: `GET /status` → `configured: false`, `POST /unlock` responde
  `409 conflict` (`adult_password_missing`) y no se pueden crear cuentas de profe (`GET /api/auth/register-options`
  → `teacher.available: false`). El cliente enseña «Falta configurar la contraseña de adultos en el servidor».
- **Fallos**: cada intento (de `/unlock`, de `/adult-password` y del registro de profe) se cuenta **antes** de
  comprobarlo, sin esperas por medio, así que una ráfaga de peticiones en paralelo no se salta los límites:
  - **por cuenta**: 5 fallos seguidos bloquean esa cuenta 15 minutos (el doble cada vez que se repite, hasta 24 h;
    se guarda en la base, `user_kv` `adults:password-fails`). Acertar pone el contador a cero.
  - **por IP**: 10 fallos en una hora; esa conexión espera al final de la hora (la IP es la que ve el servidor:
    detrás de un proxy hace falta `TRUST_PROXY`, docs/DEPLOY.md, o todos compartirían la del proxy).
  - **global**: 30 fallos en una hora entre todos; la entrada queda en **pausa 15 minutos para todos menos las cuentas
    de profe** y el servidor escribe un aviso en el log (sin contraseñas).
  - **Cuentas de profe** (docs/AULA.md §2): solo tienen el límite **por cuenta**. Ni el de la IP ni el global les afectan
    (tampoco una pausa ya empezada), y sus fallos no suman en ellos; así los de un niño no dejan fuera al profe. Si es de
    profe se lee de la base en **cada intento**: al dejar de serlo pierde la ventaja en ese momento, y conserva sus fallos
    y su bloqueo. Al bloquearse una cuenta de profe, el servidor escribe un aviso en el log (sin decir cuál).
  Mientras dura un bloqueo, ni la contraseña buena entra. Acertar no gasta intentos.

**Retirado** (decisión del dueño): el PIN de 4 cifras por cuenta, la puerta aritmética, el restablecimiento con el
código de recuperación del niño y el PIN maestro (`ADULT_MASTER_PIN`, que ya no se usa: si sigue definida el
servidor arranca igual y avisa en el log). Sus rutas responden **`410 gone`**, con o sin sesión:
`/api/adults/gate`, `/gate/answer`, `/pin`, `/pin/reset` y `/pin/change`.

```json
{"error":{"code":"gone","message":"Esto ya no existe: la zona de adultos se abre ahora con la contraseña de adultos del juego.","details":{"reason":"adult_pin_removed"}}}
```

La migración `420_adult_password` borró el PIN maestro guardado (`app_kv` `adults:master-pin`), puso a `NULL` los
PIN por cuenta (`users.adult_pin_hash`, columna que queda sin uso) y sus contadores en `user_kv`.

**La sesión de adulto** dura **10 minutos** fijos (no se alarga al usarla) y vale solo para ese
jugador y esa sesión de navegador (hasta 5 vivas por jugador). El token solo se guarda en la memoria del servidor:
si el servidor se reinicia hay que volver a escribir la contraseña. **El cliente debe guardarlo solo en memoria**
(nunca en `localStorage`) y olvidarlo al salir de la zona. Cuando una ruta protegida responde
`403 adult_required`, hay que volver a pedir la contraseña de adultos:

```json
{"error":{"code":"adult_required","message":"Esta parte es solo para personas adultas. Hay que escribir la contraseña de adultos.","details":{"reason":"missing"}}}
{"error":{"code":"adult_required","message":"Esta parte es solo para personas adultas. Hay que escribir la contraseña de adultos.","details":{"reason":"invalid"}}}
{"error":{"code":"adult_required","message":"Esta parte es solo para personas adultas. Hay que escribir la contraseña de adultos.","details":{"reason":"expired"}}}
```

`details.reason`: `"missing"` (sin cabecera), `"invalid"` (token desconocido, cerrado o de otra sesión) o
`"expired"` (pasaron los 10 minutos).

El permiso online y los minutos de descanso llegan también en `GET /api/me` → `user.permissions`:
`{"online":"private-only","breakMinutes":30}`; la cuenta de profe, en `user.isTeacher`.

### 17.1 Entrada (sin sesión de adulto)

#### `GET /api/adults/status`

Admite la cabecera `X-Adult-Token` (opcional) para saber si el token sigue vivo.

```json
{"configured":true,"lockedUntil":null,"lockScope":null,"unlocked":false,"expiresAt":null,"expiresInSeconds":0}
{"configured":true,"lockedUntil":null,"lockScope":null,"unlocked":true,"expiresAt":"2026-12-21T16:41:53.311Z","expiresInSeconds":600}
{"configured":true,"lockedUntil":"2026-12-21T16:46:53.399Z","lockScope":"account","unlocked":false,"expiresAt":null,"expiresInSeconds":0}
{"configured":false,"lockedUntil":null,"lockScope":null,"unlocked":false,"expiresAt":null,"expiresInSeconds":0}
```

`configured`: si el servidor tiene contraseña de adultos (ver arriba). Con `false`, no se puede entrar.
`lockedUntil`: hasta cuándo está bloqueada la entrada para quien pregunta (`null` si no lo está): el bloqueo de esta
cuenta, el de esta conexión o la pausa global, el que más dure. Con una cuenta de profe, solo el de su cuenta.
`lockScope`: de qué es ese bloqueo, para explicarlo bien: `"account"` (fallos desde esta cuenta), `"ip"` (fallos
desde esta conexión), `"global"` (pausa para todos menos los profes) o `null`. Con `"ip"` y `"global"`, el cliente
cuenta que con una cuenta de profe se puede entrar sin esperar. Son los mismos valores que `details.scope` del `429`.
`expiresInSeconds`: segundos que le quedan a la sesión de adulto (0 si no hay).

#### `POST /api/adults/unlock`

Entra con la contraseña de adultos de la instalación. Cuerpo: `{ "password": "<contraseña de adultos>" }`.

```json
{"adultToken":"TtyAhM8FpZPYeSZ_aEQtWpjiYOM6Kz8zcBDuBLysrB4","expiresAt":"2026-12-21T16:41:53.311Z","expiresInSeconds":600}
```

Errores (reales):

```json
{"error":{"code":"validation","message":"Escribe la contraseña de adultos.","details":{"field":"password"}}}
{"error":{"code":"validation","message":"Esa no es la contraseña de adultos.","details":{"field":"password","reason":"wrong_adult_password","attemptsLeft":4}}}
{"error":{"code":"rate_limited","message":"Se ha escrito mal la contraseña de adultos demasiadas veces seguidas. Inténtalo más tarde.","details":{"field":"password","reason":"adult_password_locked","scope":"account","lockedUntil":"2026-12-21T16:46:53.399Z","retryAfterSeconds":900}}}
{"error":{"code":"rate_limited","message":"Se han escrito demasiadas contraseñas de adultos equivocadas desde esta conexión. Inténtalo más tarde. Con una cuenta de profe se puede entrar sin esperar.","details":{"field":"password","reason":"adult_password_locked","scope":"ip","lockedUntil":"2026-12-21T17:31:53.384Z","retryAfterSeconds":3600}}}
{"error":{"code":"conflict","message":"Falta configurar la contraseña de adultos en el servidor. Quien lo gestiona tiene que poner la variable ADULT_PASSWORD.","details":{"field":"password","reason":"adult_password_missing"}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | falta la contraseña o no es un texto (`details.field: "password"`), o es incorrecta (`details.reason: "wrong_adult_password"` y `attemptsLeft`: lo que queda del límite más cercano, de la cuenta, la IP o el total; en una cuenta de profe, de su cuenta) |
| 409 | `conflict` | `details.reason: "adult_password_missing"`: el servidor no tiene contraseña de adultos |
| 429 | `rate_limited` | `details.reason: "adult_password_locked"` con `details.scope` `"account"`, `"ip"` o `"global"` (la pausa global también tiene su texto: «La entrada a la zona de adultos está en pausa por demasiadas contraseñas equivocadas…»). Cabecera `Retry-After`, `details.lockedUntil` y `details.retryAfterSeconds` |

#### `POST /api/adults/lock`

Cierra la sesión de adulto (botón «Salir»). Cabecera `X-Adult-Token`. Siempre responde `{"ok":true}`.

### 17.2 Dentro de la zona (cabecera `X-Adult-Token` obligatoria)

#### `GET /api/adults/overview`

Todo lo necesario para pintar la pantalla principal de la zona.

```json
{"account":{"username":"ProfeLuna","grade":3,"createdAt":"2026-12-21T16:31:53.281Z"},"settings":{"onlinePermission":"all","breakMinutes":45},"teacher":{"enabled":true},"options":{"onlinePermissions":[{"id":"all","name":"Todo permitido","description":"Puede jugar batallas rápidas contra otros jugadores y entrar en salas con código."},{"id":"private-only","name":"Solo salas con código","description":"Solo puede jugar con quien le dé un código de sala (familia, amigos, clase)."},{"id":"off","name":"Sin juego online","description":"Solo puede jugar a los modos individuales y no recibe solicitudes de amistad nuevas."}],"breakMinutes":{"off":0,"min":15,"max":120}},"session":{"configured":true,"lockedUntil":null,"lockScope":null,"unlocked":true,"expiresAt":"2026-12-21T16:41:53.311Z","expiresInSeconds":600}}
```

`session` es lo mismo que `GET /status`. `teacher.enabled`: si es cuenta de profe
(ver `PATCH /api/adults/teacher`).

#### `PATCH /api/adults/settings`

Cuerpo con uno o los dos campos:

- `onlinePermission`: `"all"`, `"private-only"` o `"off"`.
- `breakMinutes`: `0` (aviso de descanso desactivado) o un entero entre `15` y `120`.

```json
{"onlinePermission":"private-only","breakMinutes":30}
```

```json
{"settings":{"onlinePermission":"private-only","breakMinutes":30}}
```

El permiso nuevo vale **desde ese momento**, también para lo que el jugador tenga abierto:

- con `private-only` u `off`, si estaba en la cola de Batalla rápida sale de ella;
- con `off`, si estaba en una sala sale de ella (`room_left` con `reason: "not_allowed"`; en plena
  partida cuenta como abandono);
- con `off`, nadie puede enviarle solicitudes de amistad nuevas (`409 conflict`, §14); las que ya
  tenía pendientes siguen ahí para aceptarlas o rechazarlas, y él sí puede enviarlas;
- todas sus conexiones WebSocket reciben un mensaje `session` nuevo (§20.2.2) con
  `onlinePermission`, `canQuick` y `canRooms` actualizados, para que el cliente cambie los botones.

Lo que recibe por el WebSocket un jugador que esperaba en la cola cuando se pone `private-only`
(mensajes reales):

```json
{"t":"queue","now":1797788753290,"status":"left","reason":"not_allowed"}
{"t":"session","now":1797788753291,"onlinePermission":"private-only","canQuick":false,"canRooms":true,"room":null,"queue":null,"invites":[]}
```

Errores (reales):

```json
{"error":{"code":"validation","message":"El aviso de descanso puede estar desactivado (0) o entre 15 y 120 minutos.","details":{"field":"breakMinutes"}}}
{"error":{"code":"validation","message":"«permiso de juego online» no es una opción válida.","details":{"field":"onlinePermission"}}}
```

`breakMinutes`, en cambio, solo se guarda (no se avisa por WebSocket): vale a partir de entonces y el
cliente lo ve en `user.permissions` al volver a pedir `GET /api/me`.

#### `PATCH /api/adults/teacher`

**Cuenta de profe** (decisión del dueño, SPEC §5 y §10). Solo una cuenta de profe puede crear clases del modo
clase (§20.2.8), y en sus clases puede elegir **cualquier planeta del juego** (los 36, aunque esta cuenta no los
tenga) además de los paquetes de profe, y solo ella los crea (§16). Los alumnos no la necesitan (entran con el código) y no ganan esos
planetas por jugar. Una cuenta nueva puede nacer como de profe al registrarse con la contraseña de adultos (§2);
para **convertir una cuenta que ya existe**, este es el **único** sitio: exige sesión de jugador y sesión de adulto
(`X-Adult-Token`); `PATCH /api/me/settings`, `POST /api/me/flags` y el WebSocket no la tocan.

Cuerpo: `{ "enabled": true }` (booleano, obligatorio). Respuesta:

```json
{"teacher":{"enabled":true}}
```

Vale desde ese momento: `GET /api/me` → `user.isTeacher`, `GET /api/online` → `isTeacher`, `canClass` y
`classPacks`, y todas las conexiones WebSocket del jugador reciben un `session` nuevo con `canClass` (§20.2.2).
Al desactivarla no se puede crear, configurar, empezar ni repetir (`room_again`) una clase (`403 teacher_required`),
pero **los informes de clase ya guardados se conservan** (`/api/class-reports`, §20.2.15). Una clase que ya estaba
en marcha sigue hasta el final.

Además, la cuenta de profe lo tiene **todo abierto** (docs/CONTROL.md §1.6): al activarla se abre en el momento, y al desactivarla vuelve a tener solo lo suyo; si
llevaba puesto algo que no era suyo, `user.equipped` pasa a lo de siempre. Vuelve a pedir `GET /api/me` y lo que tengas en pantalla.

Errores (reales):

```json
{"error":{"code":"validation","message":"Falta el dato «cuenta de profe».","details":{"field":"enabled"}}}
{"error":{"code":"validation","message":"«cuenta de profe» debe ser verdadero o falso.","details":{"field":"enabled"}}}
{"error":{"code":"adult_required","message":"Esta parte es solo para personas adultas. Hay que escribir la contraseña de adultos.","details":{"reason":"missing"}}}
```

y `401 unauthorized` sin sesión de jugador.

#### `POST /api/adults/adult-password`

Cambia la **contraseña de adultos de toda la instalación** (vale ya para todas las cuentas y para el registro de
profes, y sobrevive a los reinicios: `ADULT_PASSWORD` no la pisa). No confundir con `POST /password`, que es la
contraseña de la cuenta del jugador. Además de la sesión de adulto, exige la actual. Cuerpo:
`{ "currentPassword": "<la actual>", "newPassword": "<la nueva>" }` (8 a 64 caracteres, distinta de la actual; el
cliente pide la nueva dos veces). Los fallos de `currentPassword` cuentan igual que en `/unlock` (cuenta, IP y
total; en una cuenta de profe, solo la cuenta). Cierra **todas las demás** sesiones de adulto abiertas, de esta y de las demás cuentas (esta sigue), y deja
una línea en el log (sin la contraseña):

```json
{"ok":true,"sessionsClosed":2}
```

Errores (reales):

```json
{"error":{"code":"validation","message":"Esa no es la contraseña de adultos actual.","details":{"field":"currentPassword","reason":"wrong_adult_password","attemptsLeft":4}}}
{"error":{"code":"validation","message":"La contraseña de adultos debe tener al menos 8 caracteres.","details":{"field":"newPassword"}}}
{"error":{"code":"validation","message":"La contraseña nueva es igual que la actual. Elige otra.","details":{"field":"newPassword"}}}
```

También `400` con `details.field: "currentPassword"` si falta la actual («Escribe la contraseña de adultos actual.»)
o `"newPassword"` si falta la nueva o pasa de 64 caracteres, y `429 rate_limited` `adult_password_locked` como en
`/unlock`. La nueva se valida antes de comprobar la actual (un error de formato no gasta intentos).

#### `GET /api/adults/accounts`

Pestaña **«Cuentas»** (decisión del dueño): todas las cuentas de **alumno** de la instalación (las de profe,
`is_teacher = 1`, no salen nunca). La propia cuenta sale con `self: true` (no se puede borrar desde aquí).
`protected: true`: no se le puede poner contraseña desde aquí (la propia y las de administración).

Parámetros (query, todos opcionales):

| Parámetro | Valores | Por defecto |
|---|---|---|
| `q` | texto (hasta 40): parte del apodo o, si pregunta un profe, del «nombre en clase» que ha puesto él, sin distinguir mayúsculas ni tildes (`%` y `_` se buscan tal cual) | — |
| `grade` | 1–6 | todos |
| `groupId` | id de una clase de «Mis clases» de quien pregunta: solo sus alumnos | todas |
| `sort` | `name`, `createdAt`, `lastPlayedAt`, `level`, `grade` (los que no tienen fecha van al final) | `name` |
| `dir` | `asc`, `desc` | `asc` |
| `page` | 1, 2… (una página que no existe devuelve la última) | `1` |
| `pageSize` | 1–100 | `25` |

Ejemplo real (`?sort=level&dir=desc&pageSize=2`):

```json
{"accounts":[{"id":3,"username":"CometaVeloz","avatar":"lumi","frame":"basico","grade":5,"level":10,"createdAt":"2026-12-21T16:31:53.331Z","lastPlayedAt":"2026-12-21T16:31:53.342Z","lastSeenAt":"2026-12-21T16:31:53.332Z","self":false,"protected":false,"alias":null,"password":"own"},{"id":2,"username":"Luna_7","avatar":"lumi","frame":"basico","grade":3,"level":5,"createdAt":"2026-12-21T16:31:53.323Z","lastPlayedAt":null,"lastSeenAt":"2026-12-21T16:31:53.324Z","self":false,"protected":false,"alias":"Lucía","password":"visible"}],"total":3,"totalStudents":3,"page":1,"pages":2,"pageSize":2,"q":"","grade":null,"groupId":null,"sort":"level","dir":"desc"}
```

- `avatar`/`frame`: lo que tiene equipado. `level`: nivel (de su experiencia). `createdAt`: alta.
  `lastPlayedAt`: última vez que jugó a cualquier juego (`null` si no consta ninguna; `server/lib/lastPlayed.js`, docs/CONTROL.md §1.5). `lastSeenAt`: último día que entró.
- `total`: las que cumplen la búsqueda; `totalStudents`: todas las de alumno.
- `password`: estado de la contraseña, **nunca la contraseña**. `visible`: la puso un adulto desde aquí y se puede ver (`POST …/passwords/view`);
  `own`: la eligió el alumno (o no se puso desde aquí); `unreadable`: la puso un adulto, pero este servidor ya no tiene la clave con la que se
  guardó (o la copia está estropeada); `null`: no procede (`protected`).
- `alias`: el «nombre en clase» que le ha puesto **quien pregunta** en una de sus clases, o `null`.
- Nunca incluye contraseñas, códigos ni otros datos de la cuenta.

Errores: con `groupId`, `403 teacher_required` si no es cuenta de profe y `404 not_found` si la clase no es suya. `400 validation` con
`details.field` (`q`, `grade`, `groupId`, `sort`, `dir`, `page`, `pageSize`), por ejemplo
`{"error":{"code":"validation","message":"«orden» no es una opción válida.","details":{"field":"sort"}}}`.

#### `POST /api/adults/accounts/:id/password`

Pone una contraseña nueva a un alumno que ha olvidado la suya. Cuerpo: `{"newPassword":"cometa-luna-47"}` (las mismas reglas que al registrarse, y
además sin espacios al principio ni al final: no se verían en la lista ni en la tarjeta).

```json
{"ok":true,"username":"Luna_7","visible":true}
```

Cierra todas las sesiones de esa cuenta (y sus WebSockets, con `4002 session_closed`). Su **código de recuperación sigue valiendo**, y los intentos
fallidos de entrar con la de antes dejan de contar. `visible: true`: ha quedado una copia cifrada y se podrá volver a ver; `false`: el servidor no
tiene clave para guardarla (la contraseña vale igual, pero hay que apuntarla). La contraseña no se devuelve aquí ni se escribe en el log (y tampoco
de quién era). Límite: 60 cada 10 minutos por usuario.

```json
{"error":{"code":"locked","message":"La contraseña de las cuentas de profe y de administración no se puede cambiar desde aquí.","details":{"reason":"protected_account"}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.field: "newPassword"` |
| 403 | `adult_required` | sin sesión de adulto |
| 403 | `locked` | `details.reason: "protected_account"`: es la propia cuenta, una de profe o una de administración |
| 404 | `not_found` | la cuenta ya no existe |
| 429 | `rate_limited` | demasiadas seguidas |

#### `POST /api/adults/accounts/passwords/view`

Devuelve las contraseñas que **un adulto puso desde Cuentas**, de una cuenta o de varias. Cuerpo: `{"userIds":[2,3]}` (de 1 a 60, sin repetir).
Siempre por POST y con `Cache-Control: no-store`.

```json
{"accounts":[{"id":2,"username":"Luna_7","alias":"Lucía","password":"cometa-azul-47"}],"unavailable":[{"id":3,"reason":"own"}]}
```

`unavailable[].reason`: `own` (la eligió el alumno), `unreadable` (sin la clave con la que se guardó), `protected_account` (profe, administración o
la propia) o `not_found`. En el log queda cuántas se han visto, sin decir de quién. Límite: 120 cada 10 minutos por usuario.

#### `POST /api/adults/accounts/passwords`

Crea contraseñas al azar para una selección. Cuerpo: `{"userIds":[2,3,4]}` (de 1 a 60, sin repetir). **Solo cambia a quien no tiene una que se
pueda ver**; repetir la petición no cambia nada. La respuesta no lleva contraseñas: se piden con `…/passwords/view`.

```json
{"created":[3],"kept":[2],"failed":[{"id":4,"reason":"protected_account"}]}
```

Cada alumno es todo o nada (contraseña y copia cifrada, en la misma transacción): si uno falla (`not_found`, `protected_account` o `error`), conserva
la suya y los demás siguen. A los de `created` se les cierran las sesiones. Se calculan de una en una para no parar el servidor (si lo piden varios
profes a la vez, se alternan), así que con 60 puede tardar bastante en una máquina modesta: usa un tiempo de espera largo. Si mientras tanto se
cierra la sesión de adulto a propósito (se sale de la zona, se cambia la contraseña de adultos o desaparece la cuenta), se para ahí y responde
`403 adult_required`: lo hecho se queda y al repetir la petición sigue por donde iba. Límite: 20 cada 10 minutos por usuario.

Errores de las dos: `400 validation` (`details.field: "userIds"`), `403 adult_required`, `429 rate_limited`; al crear, además, `409 conflict` con
`details.reason: "no_password_key"` si el servidor no ha podido leer ni crear su clave (no cambia ninguna).

#### `POST /api/adults/accounts/new/check` y `POST /api/adults/accounts/new`

Crear las cuentas de una clase (docs/CONTROL.md §1.5 bis). Solo cuentas de profe y en una clase suya. La primera **no crea nada**: propone y avisa.
Cuerpo: `{"groupId":4,"text":"Lucía\nHugo"}`, o `{"groupId":4,"accounts":[{"alias":"Lucía","username":"","password":""}]}` para volver a mirar lo
corregido (lo vacío se propone). Respuesta, con `Cache-Control: no-store`:

```json
{"accounts":[{"alias":"Lucía Pérez","username":"lucia","password":"luna-azul-47","short":"Lucía","issues":[{"field":"alias","level":"warn","reason":"surname","message":"…"}]}],"skipped":["Hugo"]}
```

- `short`: el nombre sin apellidos, o `null`. `skipped`: los de la lista que ya están en la clase con ese nombre.
- Con las `accounts` de una petición que ya se hizo entera, `issues` viene vacío: se pueden volver a mandar.
- `issues`: `field` es `alias`, `username` o `password`. Con `level: "error"` (`invalid`, `taken`, `repeated`) no se puede crear; con `"warn"` (`surname`, `repeated`, `in_class`) sí.

La segunda las crea: `{"groupId":4,"grade":3,"accounts":[{"alias":"Lucía","username":"lucia","password":"luna-azul-47"}]}` → `{"userIds":[31]}`. `grade` solo
hace falta si la clase no tiene curso. O todas o ninguna; repetir la misma petición devuelve los mismos ids. Calcula las contraseñas de una en una, como las de arriba.

Errores: `400 validation` (`details.field`: `text`, `grade` o `accounts`; este último con `reason: "accounts"` si alguna tiene un error), `403 adult_required`,
`403 teacher_required`, `404 not_found`, `409 conflict` (`reason`: `group_full` o `no_password_key`) y `429`. Límites por usuario cada 10 minutos: 300 para mirar y 20 para crear.

#### `POST /api/adults/accounts/delete`

Borra **varias cuentas de alumno a la vez** con el **mismo borrado completo** que `POST /delete-account` (todas las
tablas, sesiones cerradas, WebSockets cerrados con `4002 account_deleted`, su apodo libre y «Jugador eliminado» en
los documentos de otros). Cuerpo:

```json
{"userIds":[12,15],"confirm":"BORRAR"}
```

- `userIds`: de 1 a **50** ids (enteros, sin repetir).
- `confirm`: exactamente `"BORRAR"` (el cliente lo pide escribir tras enseñar cuántas y cuáles).
- **Todo o nada** en las comprobaciones: si alguna es **de profe** o es **la propia cuenta**, no se borra ninguna.
- Las que ya no existen (doble clic, otra pestaña) no son un error: vuelven en `notFound`.
- Límite: 20 peticiones cada 10 minutos por usuario. Al log del servidor solo va **cuántas** se borran (sin apodos).

```json
{"ok":true,"deleted":2,"deletedIds":[2,3],"notFound":[99]}
```

Errores (reales):

```json
{"error":{"code":"validation","message":"Para confirmar, escribe BORRAR.","details":{"field":"confirm"}}}
{"error":{"code":"validation","message":"No puedes borrar desde aquí la cuenta con la que has entrado. Para eso está «Cuenta › Borrar la cuenta».","details":{"field":"userIds","reason":"self"}}}
{"error":{"code":"validation","message":"Las cuentas de profe no se pueden borrar desde aquí.","details":{"field":"userIds","reason":"teacher","userIds":[4]}}}
```

y `400` con `details.field: "userIds"` si la lista está vacía, tiene más de 50, repetidos o algo que no es un id;
`403 adult_required` sin sesión de adulto; `429 rate_limited`.

#### `POST /api/adults/recovery-code`

Genera un código de recuperación nuevo. **El anterior deja de valer y este solo se enseña esta vez.** Sin cuerpo.
El código solo sirve para poner una contraseña nueva a la cuenta del jugador (`POST /api/auth/recover`); no abre
la zona de adultos.

```json
{"recoveryCode":"MAR-HADA-7677"}
```

#### `POST /api/adults/password`

Cambia la contraseña **de la cuenta del jugador** sin pedir la actual (para eso está la contraseña de adultos). Cuerpo: `{ "newPassword": "planeta-rojo-31" }`
(6–64 caracteres). Cierra la sesión en los demás dispositivos (y sus WebSockets, con `4002 session_closed`);
este sigue dentro. Respuesta `{"ok":true}`.

```json
{"error":{"code":"validation","message":"La contraseña nueva debe tener al menos 6 caracteres.","details":{"field":"newPassword"}}}
```

#### `GET /api/adults/learning`

Resumen de aprendizaje para la familia: los mismos campos que `GET /api/stats` (§12.3) más
`source`, `username`, `grade`, `reviewPending` (preguntas falladas pendientes de repasar) y `generatedAt`.
Ejemplo real de una cuenta recién creada, recortado (`byMode` trae los 9 modos y `days` 14 días):

```json
{"source":"stats","username":"ProfeLuna","grade":4,"reviewPending":0,"generatedAt":"2026-12-20T16:51:30.025Z","totals":{"games":0,"answers":0,"correct":0,"accuracy":0,"bestStreak":0,"perfectGames":0,"onlineGames":0,"onlineWins":0,"avgMs":0,"daysPlayed":0},"records":{"bestStreak":0,"loginStreak":1,"bestLoginStreak":1,"bestTrophies":0,"stars":0},"byPack":[],"bestPack":null,"weakestPack":null,"byDifficulty":[{"difficulty":1,"name":"Fácil","icon":"🌱","answers":0,"correct":0,"accuracy":0,"avgMs":0},{"difficulty":2,"name":"Media","icon":"🚀","answers":0,"correct":0,"accuracy":0,"avgMs":0},{"difficulty":3,"name":"Difícil","icon":"🔥","answers":0,"correct":0,"accuracy":0,"avgMs":0},{"difficulty":4,"name":"Experto","icon":"🎓","answers":0,"correct":0,"accuracy":0,"avgMs":0}],"byMode":[{"mode":"classic","name":"Partida rápida","icon":"⚡","games":0,"bestScore":0,"bestCorrect":0,"wins":0},{"mode":"timeattack","name":"Contrarreloj","icon":"⏱️","games":0,"bestScore":0,"bestCorrect":0,"wins":0}],"days":[{"day":"2026-12-19","answers":0,"correct":0,"accuracy":0,"avgMs":0,"games":0,"score":0},{"day":"2026-12-20","answers":0,"correct":0,"accuracy":0,"avgMs":0,"games":0,"score":0}]}
```

`source` es `"stats"` normalmente. Si el servidor no tuviera el servicio de estadísticas sería
`"answer_stats"` y faltarían `records`, `byMode`, y los campos `games`/`score`/`bestStreak`... (solo
respuestas, aciertos, `accuracy` y `avgMs`): el cliente debe pintar cada bloque solo si viene.

#### `GET /api/adults/export`

Descarga **todos** los datos de la cuenta en JSON (`Content-Disposition: attachment; filename="multigalaxia-datos-2026-12-20.json"`).
Como hay que enviar la cabecera `X-Adult-Token`, no vale un enlace normal: se pide con `fetch` y se
guarda con un `Blob`.

Ejemplo real recortado a una fila por tabla:

```json
{"format":"trivigalaxia-export","version":1,"exportedAt":"2026-12-20T16:51:30.312Z","user":{"id":1,"username":"ProfeLuna","username_norm":"profeluna","grade":4,"coins":150,"gems":5,"xp":0,"trophies":0,"best_trophies":0,"equipped_avatar":"lumi","equipped_frame":"basico","equipped_theme":"galaxia","equipped_title":"novato","settings":{},"flags":{},"online_permission":"private-only","break_minutes":30,"login_streak":1,"best_login_streak":1,"last_login_day":"2026-12-20","streak_shield_month":null,"is_teacher":0,"created_at":"2026-12-20T16:51:29.793Z","updated_at":"2026-12-20T16:51:30.307Z","last_seen_at":"2026-12-20T16:51:29.796Z"},"tables":{"custom_packs":[{"id":1,"user_id":1,"name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","color":"#2E86DE","created_at":"2026-12-20T16:51:29.816Z","updated_at":"2026-12-20T16:51:29.860Z","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents"}],"owned_items":[{"user_id":1,"kind":"avatar","item_id":"bolt","source":"free","acquired_at":"2026-12-20T16:51:29.794Z"}],"owned_packs":[{"user_id":1,"pack_id":"cultura","source":"free","acquired_at":"2026-12-20T16:51:29.794Z"}],"powerups":[{"user_id":1,"powerup_id":"fifty","qty":2}],"sessions":[{"user_id":1,"created_at":"2026-12-20T16:51:29.795Z","last_used_at":"2026-12-20T16:51:29.795Z","expires_at":"2027-01-19T16:51:29.795Z"}],"wallet_log":[{"id":1,"user_id":1,"currency":"coins","delta":150,"balance_after":150,"reason":"welcome","created_at":"2026-12-20T16:51:29.793Z"}],"custom_questions":[{"id":1,"pack_id":1,"position":1,"d":1,"t":"multiple","q":"¿Qué río pasa por la ciudad de Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":"0","x":"El Ebro cruza Zaragoza de camino al Mediterráneo.","created_at":"2026-12-20T16:51:29.828Z","updated_at":"2026-12-20T16:51:29.840Z"}]}}
```

- `user`: la fila de la cuenta. `tables`: una clave por cada tabla con datos del jugador (las vacías no salen).
- Los nombres de campo son los de la base de datos (`snake_case`), las fechas van en ISO y los campos JSON ya vienen como objetos.
- `user.is_teacher`: `1` si es cuenta de profe, `0` si no (`PATCH /api/adults/teacher`).
- **Nunca** incluye contraseñas, códigos ni identificadores de sesión (ni siquiera cifrados).
- «Mis clases» (§21): el alumno recibe sus clases (`class_group_members`, con el «nombre en clase» que le puso el profe) y sus intentos
  (`homework_attempts`); el profe, sus clases (`class_groups`) y deberes (`homework`). Ni uno ni otro reciben datos de otros alumnos.
- `custom_images` y `custom_sounds` traen los datos de cada foto y de cada sonido subidos y su dirección (`url`), no el archivo.
- `owned_emotes`: los emotes que ha conseguido, cómo y cuándo (§30); los de entrada no se guardan. Su rueda, en `user.emote_wheel`.
- `friend_blocks` trae solo a quién ha rechazado o bloqueado el jugador, nunca quién le ha rechazado o bloqueado a él.

#### `POST /api/adults/delete-account`

Borra la cuenta **de verdad y para siempre**: perfil, progreso, monedas, inventario, amigos, paquetes
propios, estadísticas, sesiones... Cuerpo: `{ "password": "<contraseña de la cuenta>" }`. Límite: 10 intentos cada 15 minutos.

```json
{"ok":true,"deleted":true}
```

Tras responder, la cookie de sesión queda borrada, las conexiones WebSocket del jugador se cierran
(código `4002`, motivo `account_deleted`) y el apodo queda libre. En los resúmenes de partidas online
y los informes de clase de **otros** jugadores aparece como «Jugador eliminado». Si estaba en la
cola, en una sala online o con una partida individual a medias, sale de todo en ese momento (en la
sala cuenta como abandono; la partida sigue para los demás, §20.2.11). El cliente debe volver
a la pantalla de entrada:

```json
{"error":{"code":"unauthorized","message":"Tienes que entrar con tu cuenta."}}
{"error":{"code":"invalid_credentials","message":"El apodo o la contraseña no son correctos."}}
```

Error (real):

```json
{"error":{"code":"validation","message":"La contraseña no es correcta.","details":{"field":"password"}}}
```

### 17.3 Copia de seguridad (`/api/adults/backup`, solo cuentas de profe)

Descarga de la base entera (docs/AULA.md §1). Otra cuenta: `403 teacher_required`. Una copia a la vez en todo el juego y 6 por hora
(`429 rate_limited`). El servidor la prepara en un proceso aparte, así que se empieza, se pregunta cómo va y se descarga.

#### `GET /api/adults/backup`

Con `X-Adult-Token`. `last`: la última que se envió entera, de cualquier profe, o `null`. `job`: la de esta sesión si sigue en marcha, o `null`.
`available: false` si el servidor no guarda en disco.

```json
{"available":true,"last":{"at":"2026-12-23T11:12:54.855Z","bytes":385024},"job":null}
```

#### `POST /api/adults/backup`

Con `X-Adult-Token`. Cuerpo: `{ "password": "<contraseña de adultos>" }`; se comprueba siempre, con los límites y errores de `unlock` (§17.1).
Contesta `202` con la copia. Repetirlo desde la misma sesión mientras está en marcha devuelve la misma, sin gastar otra.

```json
{"job":{"id":"…43 caracteres…","state":"preparing","name":"trivigalaxia-2026-12-23-1212.db","bytes":null,"error":null,"downloadUrl":null}}
```

Errores propios: `409 conflict` con `details.reason` `"backup_busy"` (la está haciendo otra sesión) o `"backup_unavailable"`.

#### `GET /api/adults/backup/job/:id`

Cómo va, para preguntar cada segundo: `{ job, last }`. Basta la cookie de la sesión que la pidió (no hace falta `X-Adult-Token`: que se acaben los 10
minutos no la corta; salir de la zona, sí). De otra sesión o si ya no está: `404` con `reason: "backup_gone"`.

| `state` | Qué pasa |
|---|---|
| `preparing` | copiando y comprobando |
| `ready` | lista: `bytes` y `downloadUrl`. Si nadie la recoge en 3 minutos pasa a `expired` |
| `downloading` | saliendo hacia el navegador. Parada 2 minutos, se corta |
| `done` | ha salido entera hacia el navegador, o hacia el proxy que haya delante (`last` ya lo cuenta) |
| `cut` · `expired` | descarga cortada · nadie la recogió, o se anuló porque quien la pidió salió de la zona o dejó de ser profe (`error: { reason: "closed", message }`) |
| `failed` | `error: { reason, message }`: `no_space` (no cabe; no gasta del límite), `damaged` o `failed` |

#### `GET /api/adults/backup/file/:ticket`

El archivo (`Content-Disposition: attachment`, con `Content-Length`). `downloadUrl` se abre como una descarga normal del navegador (`<a download>`): vale **una
sola vez**, solo con la cookie de la sesión que la pidió. No admite `HEAD` ni descargas a trozos. Después: `404` con `reason: "backup_gone"`.

## 18. Administración (`/api/admin`)

<!-- área: extras -->

Solo para los apodos de la variable de entorno `ADMIN_USERS` (separados por comas, sin distinguir
mayúsculas ni tildes). Un apodo de la lista que aún no tiene cuenta queda reservado: nadie puede
registrarlo desde la web (la cuenta se crea antes de ponerla en `ADMIN_USERS`; ver docs/DEPLOY.md). `GET /api/me` → `user.isAdmin` dice si el jugador lo es. Para cualquier otro:

```json
{"error":{"code":"forbidden","message":"Esta zona es solo para administradores."}}
```

### `GET /api/admin/stats`

Estadísticas básicas del servidor. Solo lectura.

```json
{"generatedAt":"2026-12-20T16:51:30.314Z","day":"2026-12-20","server":{"uptimeSeconds":2,"environment":"development","node":"v22.23.5","memoryMb":162,"moduleErrors":[]},"users":{"total":2,"newToday":2,"newLast7Days":2,"activeToday":2,"activeLast7Days":2,"teachers":1,"sessions":2},"games":{"total":0,"today":0,"last7Days":0,"online":0,"byModeLast7Days":{},"onlineMatches":{"total":0,"last7Days":0}},"answers":{"total":0,"today":0},"live":{"connections":0,"identities":0,"users":0,"online":{"rooms":0,"byMode":{"quick":0,"private":0,"class":0},"players":0,"seats":0,"queue":0,"invites":0,"timers":0}},"packs":{"loaded":22,"questions":8800,"skipped":[]},"customPacks":{"packs":22,"questions":14},"database":{"sizeBytes":258048,"fileBytes":4096,"walBytes":898192,"inMemory":false}}
```

| Campo | Significado |
|---|---|
| `day` | día de juego actual (horario de Madrid) |
| `server` | segundos encendido, entorno (`development`/`production`), versión de Node, memoria en MB y `moduleErrors`: módulos del servidor que no pudieron cargarse (`[]` = todo bien) |
| `users` | cuentas totales, nuevas hoy y en 7 días, **activas hoy y en los últimos 7 días** (han entrado), cuentas de profe (`teachers`) y sesiones abiertas |
| `games` | partidas terminadas (cada jugador de una partida online cuenta una): total, hoy, 7 días, online, por modo en 7 días; `onlineMatches` = partidas online distintas |
| `answers` | respuestas contestadas: total y hoy |
| `live` | ahora mismo: conexiones WebSocket, identidades y usuarios conectados. `live.online` (salas activas, jugadores, cola...) solo aparece si el módulo de tiempo real está cargado; su forma la define ese módulo (§20.2) |
| `packs` | planetas oficiales cargados, total de preguntas y `skipped` (planetas del manifiesto que no se pudieron cargar) |
| `customPacks` | paquetes propios y preguntas en total |
| `database` | `sizeBytes` (páginas en uso), `fileBytes` y `walBytes` (archivos en disco), `inMemory` |

La misma información básica, sin tener cuenta de administrador, se obtiene en el servidor con
`node tools/stats.mjs`.

## 19. Juego online por REST (`/api/online`, `/api/class-reports`)

<!-- área: tiempo real -->

El juego online va por WebSocket (§20.2). Estas rutas REST lo acompañan; su referencia completa,
con ejemplos, está junto al protocolo:

| Ruta | Sesión | Para qué | Detalle |
|---|---|---|---|
| `GET /api/online` | sí | pantalla Online: permisos (`canQuick`, `canRooms`, `canClass`), si es cuenta de profe (`isTeacher`), trofeos y liga, sala a medias (con `?torneo=1`, también el torneo: sin eso no se dice, porque una pestaña de una versión anterior no sabría ir a él), opciones de configuración, planetas y paquetes de profe que se pueden usar (`customPacks` y `packs`; en clase, `classPacks`) | §20.2.14 |
| `GET /api/online/rooms/:code` | **no** (limitado por IP) | comprobar un código de sala antes de entrar (lo usan los invitados del modo clase) | §20.2.14 |
| `GET /api/online/history` | sí | últimas partidas online del jugador | §20.2.14 |
| `GET /api/online/presence` | sí | estado (`offline` / `online` / `playing`) de los amigos, sin WebSocket | §20.2.14 |
| `GET /api/class-reports` | sí | informes de las clases que ha dirigido este jugador (también si ya no es cuenta de profe) | §20.2.15 |
| `GET /api/class-reports/:id` | sí (solo su autor) | un informe completo, por alumno y por pregunta | §20.2.15 |
| `GET /api/class-reports/:id/csv` | sí (solo su autor) | el mismo informe como archivo CSV | §20.2.15 |
| `DELETE /api/class-reports/:id` | sí (solo su autor) | borrar un informe | §20.2.15 |

---

## 20. WebSocket (`/ws`)

### 20.1 Protocolo base

<!-- área: base -->

**Conexión**: `ws(s)://<mismo host>/ws`.

- Con sesión: el navegador envía la cookie solo. El jugador queda identificado.
- Invitado (para unirse a una partida del modo clase sin cuenta): `/ws?guest=1`. El servidor asigna
  una identidad y devuelve un `token`; para **reconectar como el mismo invitado** hay que volver a
  conectar con `/ws?guest=<token>` (guárdalo en `sessionStorage`). Con `?guest=` la conexión es de
  invitado aunque el navegador tenga sesión.
- **`canal=royale`** (`/ws?canal=royale`): no es la conexión de la página, sino la de Operation Royale en línea, con sus mensajes y su límite. Solo con cuenta; un canal que no existe, 404. `docs/ROYALE-EN-LINEA.md` §2 y §4.
- **`formats=3`** (`/ws?formats=3`, `/ws?guest=<token>&formats=3`): este cliente sabe enseñar unir, ordenar, escribir, tocar el mapa, poner el reloj y pagar; con `2`, todo menos el reloj y pagar; con `1`, tampoco tocar (§0.5, §0.7 y §0.8).
  Mándalo siempre, también como invitado, en la pizarra del profe y al reconectar. Qué pasa sin él: §20.2.9.
- **`sounds=1`** o **`sounds=0`** (`/ws?formats=1&sounds=1`): sabe reproducir sonidos, y si el jugador los quiere (§0.6). También siempre, y al
  cambiar el ajuste hay que volver a conectar para que cuente. Para apagarlos basta con guardar `questionSounds: false`: el servidor lo mira al empezar.
- Sin sesión y sin `guest` el servidor rechaza la conexión (HTTP 401 en el *handshake*; desde otro
  origen, 403). El navegador solo ve un `close`/`error` sin abrir.

**Formato**: mensajes JSON de texto `{ "t": "<tipo>", ... }` en ambos sentidos. Tamaño máximo
16 KiB por mensaje. Opcionalmente el cliente puede añadir `rid` (cadena o número) a un mensaje: si
falla, el error lo devuelve para poder emparejarlo.

**Al conectar** el servidor envía:

```json
{"t":"hello","user":{"id":2,"username":"Cometa8752","level":1,"equipped":{"avatar":"michi","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce"},"guest":null,"connId":"c1_a15078b9","serverTime":1797780560801}
```

Invitado:

```json
{"t":"hello","user":null,"guest":{"id":"g_36e1478cd214ad67","token":"ae46742c1403980e03534813794bfb93"},"connId":"c2_eb45aad5","serverTime":1797780561208}
```

`serverTime` y todas las marcas de tiempo del WebSocket son **milisegundos epoch** (números).

**Sincronización de reloj** (cliente → servidor → cliente):

```json
{"t":"ping","c":7}
{"t":"pong","c":7,"now":1797780560803}
```

`c` es un número cualquiera del cliente (su marca de tiempo) que se devuelve tal cual; `now` es la
hora del servidor. Desfase ≈ `now - (enviado + recibido) / 2`.

**Errores**:

```json
{"t":"error","code":"unknown_type","message":"El servidor no entiende ese mensaje.","re":"nope","rid":"r1"}
{"t":"error","code":"validation","message":"Mensaje no válido.","re":null}
```

`re` = tipo del mensaje que provocó el error (`null` si no se pudo leer). `code` usa los mismos
códigos que REST (§0.1) más los propios del tiempo real; además:

| `code` | Cuándo |
|---|---|
| `unknown_type` | tipo de mensaje que el servidor no conoce |
| `validation` | no es JSON, no es un objeto o no tiene `t` |
| `unauthorized` | un invitado envía un mensaje reservado a jugadores con cuenta |
| `rate_limited` | más de 60 mensajes en 5 segundos |
| `internal` | fallo inesperado |
| `server_restarting` | lo que has mandado ha llegado con el servidor ya apagándose y no cuenta (§20.2.18): repítelo al volver |

**Cierres**:

| Código | Significado | Qué hacer |
|---|---|---|
| 1001 | el servidor se reinicia. Antes llega `server_restarting` (§20.2.18) | reconectar con espera creciente |
| 1008 | demasiados mensajes (abuso del límite) | no reconectar en bucle |
| 1009 | mensaje demasiado grande | error de programación |
| 4001 | sustituida: el mismo jugador abrió demasiadas conexiones (máx. 6) y se cierra la más antigua | no reconectar automáticamente |
| 4002 | la sesión con la que se abrió ya no vale. Motivo (`reason` del cierre): `session_closed` (se ha salido, se ha cambiado la contraseña, se ha recuperado la cuenta, la sesión ha caducado o quien administra el servidor ha restablecido la contraseña; estos dos últimos casos se notan en el siguiente latido, como mucho unos 30 s después) o `account_deleted` (cuenta borrada, §17) | no reconectar: comprobar `GET /api/me` y, si da `401`, ir a la pantalla de entrada |

El servidor comprueba cada 30 s que la conexión sigue viva (ping/pong del protocolo WebSocket, lo
contesta el navegador solo) y cierra las muertas.

### 20.2 Presencia, salas, emparejamiento y partida online

<!-- área: tiempo real -->

Todo el juego online (SPEC §5 «Online» y §8) va por el WebSocket de §20.1. Este apartado describe
**todos** los mensajes, la instantánea de sala, las reglas de cada modo, la reconexión y el REST
auxiliar (`/api/online`, `/api/class-reports`). Todos los ejemplos están copiados de un servidor
real (puerto de pruebas, contenido real, tiempos por defecto).

Código: `server/realtime/online.js` (mensajes) y `server/realtime/lib/` (reglas). El servicio queda
en `ctx.services.online`.

#### 20.2.1 Ideas clave (léelas antes de programar la pantalla)

1. **El servidor manda y el cliente pinta.** Cada cambio relevante llega como un mensaje
   `room` con la **instantánea completa** de la sala (`room`, igual para todos) más tu parte
   privada (`you`). El cliente no tiene que reconstruir nada: pinta la última instantánea y listo.
   Entre instantáneas solo hay mensajes ligeros (`answered`, `emote`, `answer_ack`…).
2. **Un asiento por identidad.** Un jugador (o invitado) está como mucho en **una** sala o en la
   cola. El asiento es de la identidad (cuenta o token de invitado), no de la conexión: si abre otra
   pestaña y entra, la nueva pestaña se queda el asiento y la vieja recibe
   `room_left` con `reason: "replaced"`.
3. **La instantánea nunca filtra la solución.** Mientras `room.phase` es `question`, no viaja la
   respuesta correcta, ni la explicación, ni lo que ha contestado cada rival: solo **quién** ha
   contestado ya (`players[].answered`, `round.answeredCount`). Todo eso aparece en
   `room.round.reveal` cuando la fase pasa a `reveal`.
4. **Las horas límite son marcas de tiempo del servidor** (ms epoch) + duración. El cliente calcula
   su desfase con `ping`/`pong` (§20.1) o con el campo `now` que llevan `room`, `session`, `queue`,
   `invite` y `presence_list`, y pinta `restante = endsAt - (Date.now() + desfase)`.
5. **No hay bots** (decisión del dueño): en ninguna sala hay jugadores inventados; todos son
   personas (cuentas o, en el modo clase, invitados). Por eso las instantáneas ya no llevan `isBot`.
6. **Tres modos** (`room.mode`):

| Modo | Cómo se entra | Jugadores | Anfitrión | Comodines | Trofeos |
|---|---|---|---|---|---|
| `quick` Batalla rápida | `queue_join` (cola) | 2-4 personas (nunca bots) | nadie (`hostId: null`) | no | sí |
| `private` Sala privada | `room_create` / `room_join` con código / invitación | 2-8 con cuenta | un jugador (`hostId: "p1"`) | si el anfitrión quiere | no |
| `class` Modo clase | `room_create` (profesor) / `room_join` con código | 1-40 con cuenta o **invitados** | el profesor, que **no juega** (`hostId: "host"`) | no | no |

#### 20.2.2 Sesión: qué tengo a medias

Nada más abrir la conexión (tras `hello`) pide tu estado:

```json
{"t":"session_get"}
{"t":"session","now":1797786315145,"onlinePermission":"all","canQuick":true,"canRooms":true,"canClass":false,"room":null,"queue":null,"invites":[]}
```

| Campo | Significado |
|---|---|
| `now` | hora del servidor (ms) |
| `onlinePermission` | `"all"`, `"private-only"`, `"off"` (control parental) o `null` si eres invitado |
| `canQuick` | puede entrar en la cola de Batalla rápida (solo con permiso `all`) |
| `canRooms` | puede crear salas o unirse con código (todo menos `off`; los invitados, solo al modo clase) |
| `canClass` | puede **crear y dirigir clases** del modo clase: cuenta de profe (`user.isTeacher`) y permiso distinto de `off`. `false` para invitados. Cambia en caliente: al activar o desactivar la cuenta de profe en la zona de adultos llega un `session` nuevo. Para **entrar** en una clase como alumno no hace falta |
| `room` | `null` o `{ code, mode, phase, role, here }`: la sala donde tienes asiento. `role` = `"player"` o `"host"` (profesor). `here: true` si **esta** conexión es la que juega; `false` si el asiento lo lleva otra pestaña (envía `room_resume` para traértelo) |
| `queue` | `null` o el estado de la cola (`{ status: "waiting", since, startsAt, fillAt, waiting }`, §20.2.6) |
| `invites` | invitaciones pendientes (mismo objeto que en el mensaje `invite`) |

El servidor envía `session` **por su cuenta** al conectar solo si hay algo que contar (asiento en
una sala, cola o invitaciones). Si tenías un asiento sin conexión (se cayó la red, recargaste), lo
**recupera él solo** y recibes `session` (con `here: true`) y a continuación la instantánea `room`:

```json
{"t":"session","now":1797786328193,"onlinePermission":"all","canQuick":true,"canRooms":true,"canClass":false,"room":{"code":"P8EKK","mode":"private","phase":"question","role":"player","here":true},"queue":null,"invites":[]}
```

Una conexión sin nada pendiente solo recibe `hello`.

#### 20.2.3 La instantánea `room`

Ejemplo completo: sala privada recién creada (lo que recibe quien la crea).

```json
{
  "t": "room",
  "now": 1797786315161,
  "room": {
    "code": "P8EKK",
    "mode": "private",
    "phase": "lobby",
    "paused": false,
    "pausedReason": null,
    "pausedAt": null,
    "pauseRemainingMs": null,
    "restart": null,
    "locked": false,
    "hostId": "p1",
    "host": null,
    "config": {
      "packIds": ["mates","lengua","naturaleza","cultura"],
      "difficulty": "auto",
      "questionCount": 5,
      "seconds": 10,
      "powerups": true,
      "teams": false,
      "teamCount": 2,
      "pace": "auto",
      "emotes": true,
      "title": "",
      "packs": [{"id":"mates","name":"Planeta Númerix","subject":"Matemáticas","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","custom":false},{"id":"lengua","name":"Planeta Letralia","subject":"Lengua castellana","emoji":"📚","colors":["#FF9ECD","#F0569A","#FFE66D"],"style":"stripes","custom":false},{"id":"naturaleza","name":"Planeta Vivaria","subject":"Ciencias de la naturaleza","emoji":"🌿","colors":["#80ED99","#38A169","#56CFE1"],"style":"continents","custom":false},{"id":"cultura","name":"Planeta Curiosix","subject":"Cultura general","emoji":"💡","colors":["#FFD166","#FF9F1C","#EF476F"],"style":"spots","custom":false}]
    },
    "difficulty": null,
    "minPlayers": 2,
    "maxPlayers": 8,
    "players": [
      {"id":"p1","userId":1,"name":"AnaCometa","equipped":{"avatar":"lumi","frame":"basico","title":"novato"},"level":1,"league":"bronce","isGuest":false,"isHost":true,"connected":true,"ready":false,"team":null,"score":0,"correctCount":0,"streak":0,"lastPoints":0,"answered":false,"place":1,"left":false}
    ],
    "teams": null,
    "phaseStartedAt": 1797786315160,
    "phaseEndsAt": null,
    "phaseDurationMs": null,
    "round": null,
    "results": null
  },
  "you": {
    "role": "player",
    "id": "p1",
    "isHost": true,
    "team": null,
    "answered": false,
    "answer": null,
    "near": false,
    "deadline": null,
    "powerups": {
      "allowed": ["fifty","double","freeze"],
      "inventory": {"fifty":2,"double":0,"freeze":2},
      "usedInGame": 0,
      "leftInGame": 3,
      "usedThisQuestion": null,
      "removed": null,
      "double": false,
      "frozenUntil": null
    },
    "outcome": null
  }
}
```

**`room`** (igual para todos los de la sala):

| Campo | Tipo | Significado |
|---|---|---|
| `code` | texto | código de la sala (5 caracteres de `ROOM.codeAlphabet`); también las batallas rápidas tienen uno, pero no sirve para unirse |
| `mode` | `quick` \| `private` \| `class` | |
| `phase` | texto | `lobby` → `countdown` → `question` → `reveal` → `scoreboard` → … → `finished` (§20.2.4) |
| `paused`, `pausedReason`, `pausedAt`, `pauseRemainingMs` | | pausa del modo clase: `pausedReason` = `"host"` (el profesor pulsó pausa) o `"host_disconnected"` (se le cayó la conexión), y en cualquier modo `"server_restarted"` (el juego se ha actualizado, §20.2.18); `pausedAt` = cuándo empezó; `pauseRemainingMs` = lo que le quedaba a la fase (incluye el margen de red). En pausa, congela el reloj en `round.endsAt - pausedAt` |
| `restart` | objeto \| null | el juego se ha actualizado y se espera a los que estaban: `{ at, until, resumesAt, expected, back }` (§20.2.18). `null` el resto del tiempo |
| `locked` | booleano | el anfitrión ha cerrado la sala a gente nueva (`host_lock`, §20.2.8); quien ya tenía sitio puede volver |
| `hostId` | texto \| null | id del jugador anfitrión (`"p1"`…) en privada; `"host"` en clase (el profesor no está en `players`); `null` en batalla rápida o si el profesor ya no está |
| `host` | objeto \| null | solo en clase: `{ name, connected }` del profesor |
| `config` | objeto | configuración (§20.2.7). `config.packs` describe cada planeta de `config.packIds` (`id, name, subject, emoji, colors, style, custom`) |
| `difficulty` | 1 \| 2 \| 3 \| 4 \| null | dificultad real de la partida en curso (`null` en espera); si `config.difficulty` es `"auto"`, es la media de los cursos de los jugadores |
| `minPlayers`, `maxPlayers` | número | límites del modo |
| `players` | array | fichas de los jugadores, en orden de llegada (ver abajo) |
| `teams` | array \| null | si hay equipos y la partida ha empezado: `{ id, name, color, members, score, correctCount, place }`. `score` es la **media** de los puntos de sus miembros |
| `phaseStartedAt`, `phaseEndsAt`, `phaseDurationMs` | ms | cuándo empezó la fase y cuándo acaba. `phaseEndsAt`/`phaseDurationMs` son `null` si la fase no acaba sola (`lobby`, `finished`, y `reveal`/`scoreboard` con ritmo manual) |
| `round` | objeto \| null | pregunta en curso (fases `question`, `reveal`, `scoreboard`) |
| `preload` | array | direcciones de las imágenes de la **siguiente** pregunta, para ir descargándolas: en `countdown`, `reveal` y `scoreboard` (`[]` en las demás fases, o si no lleva). En orden alfabético: no dice cuál es cada una |
| `preloadSounds` | array | lo mismo con el sonido de la siguiente pregunta: `["/snd/q/30fd204f64b836debd41.mp3"]` o `[]` |
| `results` | objeto \| null | resultados finales (fase `finished`) |

**`room.players[]`**:

| Campo | Significado |
|---|---|
| `id` | id en la sala (`"p1"`, `"p2"`…); estable durante toda la sala, también tras reconectar |
| `userId` | id de cuenta; `null` para invitados (y para la ficha de una cuenta borrada a media partida) |
| `name` | apodo o nombre de invitado |
| `equipped` | `{ avatar, frame, title, guide }` (los invitados llevan un avatar gratuito fijo según su nombre, y ningún `guide`; tampoco lo trae una sala guardada por la versión anterior) |
| `level`, `league` | nivel y liga (id); `null` para invitados |
| `isGuest`, `isHost` | marcas |
| `connected` | `false` si se le ha caído la conexión y aún puede volver |
| `ready` | «listo» en la sala de espera (privada) |
| `team` | número de equipo (1-4) o `null` |
| `score`, `correctCount`, `streak`, `lastPoints` | marcador: puntos, aciertos, racha actual y puntos de la última pregunta |
| `answered` | ya ha contestado la pregunta en curso (fases `question` y `reveal`). **No** dice qué |
| `place` | puesto provisional (1 = primero) |
| `left` | abandonó la partida (sigue en la lista para la clasificación; en batalla rápida queda último) |

**`room.round`** (pregunta abierta; aquí la de Ana, jugadora `p1`) y **`you`**:

```json
"round": {"index":0,"total":5,"question":{"id":"naturaleza-2-008","packId":"naturaleza","d":2,"t":"multiple","q":"¿Qué instrumento indica la dirección del viento?","options":["El termómetro","El pluviómetro","El barómetro","La veleta"]},"startedAt":1797786318171,"endsAt":1797786333171,"durationMs":15000,"answeredCount":0,"playerCount":3,"isLast":false}
"you": {"role":"player","id":"p1","isHost":true,"team":null,"answered":false,"answer":null,"near":false,"deadline":1797786333171,"powerups":{"allowed":["fifty","double","freeze"],"inventory":{"fifty":2,"double":0,"freeze":2},"usedInGame":0,"leftInGame":3,"usedThisQuestion":null,"removed":null,"double":false,"frozenUntil":null},"outcome":null}
```

| Campo de `round` | Significado |
|---|---|
| `index`, `total`, `isLast` | número de pregunta (desde 0), total y si es la última |
| `question` | pregunta pública: `{ id, packId, d, t, q, options, image, optionImages, sound }`. `t` = `"multiple"` (4 `options`, ya barajadas para esta partida), `"truefalse"` (`options: null`), `"match"`, `"order"` o `"write"` (con sus campos, §0.5; el mismo orden para todos); imágenes, §0.4; sonido, §0.6 |
| `startedAt`, `endsAt`, `durationMs` | reloj común de la pregunta (marcas del servidor). `durationMs` = `config.seconds`, por lo que pida su formato (`timeFactor` de `shared/formats.js`). Con sonido, `startedAt` es **posterior** al comienzo de la fase: ahí empieza a correr el reloj |
| `leadMs` | margen para oír el sonido entre `room.phaseStartedAt` y `startedAt` (`0` sin sonido). `room.phaseDurationMs` = `leadMs` + `durationMs` |
| `answeredCount`, `playerCount` | cuántos han contestado / cuántos juegan |
| `reveal` | **solo desde la fase `reveal`** (ver abajo) |

Con sonido (real): la fase empieza en `…906192` y el reloj, 5,5 s después. Se puede contestar desde el principio.

```json
"phaseStartedAt":1798032906192,"phaseEndsAt":1798032926692,"phaseDurationMs":20500,
"round": {"index":1,"total":2,"question":{"id":"ingles-1-302","packId":"ingles","d":1,"t":"multiple","q":"Escucha al animal. ¿Cómo se llama en inglés?","options":["Pig","Sheep","Cow","Horse"],"image":null,"optionImages":null,"sound":{"src":"/snd/q/30fd204f64b836debd41.mp3","ms":4000}},"startedAt":1798032911692,"endsAt":1798032926692,"durationMs":15000,"leadMs":5500,"answeredCount":0,"playerCount":2,"isLast":true}
```

«Congelar» mientras suena para el reloj desde `startedAt`, no antes. Si se pausa la clase mientras suena, al seguir el margen vuelve a empezar entero, porque la pizarra lo repite desde el principio.

| Campo de `you` | Significado |
|---|---|
| `role` | `"player"` o `"host"` (profesor del modo clase) |
| `id` | tu id de jugador (`"p1"`…) o `"host"` |
| `isHost` | mandas en la sala |
| `team` | tu equipo |
| `answered`, `answer` | si ya has contestado esta pregunta y **tu** respuesta (para repintarla al reconectar) |
| `near` | solo puede ser `true` en `reveal`: has escrito la palabra con una letra mal («¡Casi!»). Los demás no lo saben |
| `deadline` | **tu** hora límite para contestar (normalmente `round.endsAt`; más tarde si usas «Congelar»). Usa este campo para tu reloj |
| `powerups` | `null` si no hay comodines en la sala (o eres invitado); si los hay: `{ allowed, inventory, usedInGame, leftInGame, usedThisQuestion, removed, double, frozenUntil }` (§20.2.7) |
| `outcome` | en `finished`: tu resultado y tus recompensas (§20.2.5); `null` para invitados |
| `muted` | ids de los jugadores cuyos emotes y frases no quieres ver (`room_mute`, §20.2.9). Si no hay ninguno, no viene. Los demás no lo saben |
| `moment` | qué emotes puedes mandar ahora (§20.2.9). Quien no juega no lo tiene |

La vista del profesor es más corta: `{ "role":"host", "id":"host", "isHost":true, "reportId":null }`
(`reportId` = id del informe cuando la partida termina).

**Revelación** (`room.phase: "reveal"`): `round.reveal` de la misma pregunta.

```json
"reveal": {"correctAnswer":3,"explanation":"La veleta gira hasta apuntar hacia el lugar de donde sopla el viento. Muchas tienen forma de gallo.","distribution":{"counts":[2,0,1,0],"none":0},"results":[{"playerId":"p1","answered":true,"answer":0,"correct":false,"share":0,"points":0,"ms":3,"streak":0,"double":false},{"playerId":"p2","answered":true,"answer":2,"correct":false,"share":0,"points":0,"ms":2,"streak":0,"double":false},{"playerId":"p3","answered":true,"answer":0,"correct":false,"share":0,"points":0,"ms":4,"streak":0,"double":false}]}
```

Y de una pregunta de verdadero/falso (modo clase):

```json
"reveal": {"correctAnswer":true,"explanation":"En español la h es muda: no tiene sonido. Junto a la c forma un sonido nuevo: «ch», como en «coche».","distribution":{"counts":{"true":1,"false":0},"none":2},"results":[{"playerId":"p1","answered":true,"answer":true,"correct":true,"share":1,"points":225,"ms":1,"streak":1,"double":false},{"playerId":"p2","answered":false,"answer":null,"correct":false,"share":0,"points":0,"ms":null,"streak":0,"double":false},{"playerId":"p3","answered":false,"answer":null,"correct":false,"share":0,"points":0,"ms":null,"streak":0,"double":false}]}
```

| Campo de `reveal` | Significado |
|---|---|
| `correctAnswer` | índice de la opción correcta en `question.options` (0-3), `true`/`false`, o lo que dice §0.5 |
| `explanation` | explicación de la pregunta (texto) |
| `reportRev` | solo si el profe la ha cambiado: para avisar de ella (§28) |
| `say` | qué se oía: `"Una vaca que muge"`. Solo si lleva sonido |
| `texts` | solo si la pregunta llevaba dibujos sin nombre («Dibujo 1»…) porque el nombre daba la respuesta: los de verdad, en el orden servido. Array, o `{ left, right }` en `match`. En `tap`, los nombres de las zonas por su número (§0.7). En `clock` y `pay`, con qué se explica el fallo (§0.8) |
| `distribution` | cuántos marcaron cada cosa: `counts` es un array por opción (`multiple`), `{ "true": n, "false": n }` o lo que dice §20.2.9 en los formatos nuevos; `none` = cuántos no contestaron |
| `results[]` | por jugador: `playerId`, `answered`, `answer` (`null` si no contestó y **siempre** en `write`, `tap`, `clock` y `pay`), `correct`, `share` (0-1, parte acertada), `points` ganados (al unir y ordenar, también con parte bien), `ms` que tardó (medido en el servidor desde `startedAt`, `0` si contestó mientras sonaba; `null` sin respuesta), `streak` tras esta pregunta y `double` (usó «Doble») |

En `reveal` los marcadores de `players[]` ya incluyen la pregunta (`score`, `lastPoints`, `place`).
La fase `scoreboard` es la misma instantánea con otra `phase` (clasificación parcial: pinta
`players` ordenados por `place`, o `teams`).

#### 20.2.4 Estados de una sala

```
                 room_create / cola emparejada
                            │
                            ▼
   ┌──────────────────── lobby ◄─────────────────────────────┐
   │ (privada y clase: configurar, entrar, listo…)            │ room_again
   │        room_start (anfitrión)                            │ (anfitrión; no en quick)
   │                        ▼                                 │
   │                   countdown   3 s (5 s en batalla rápida, que empieza aquí)
   │                        ▼                                 │
   │   ┌──────────────► question  config.seconds (cada uno, hasta you.deadline)
   │   │                    │  todos han contestado · se acaba el tiempo · host_next
   │   │                    ▼                                 │
   │   │                 reveal    6 s  (ritmo manual: hasta host_next)
   │   │                    │                                 │
   │   │   ¿era la última? ─┴─ sí ───────────────────────► finished
   │   │                    │ no                              ▲   │
   │   │                    ▼                                 │   │ todos se van · 10 min sin
   │   └─────────────── scoreboard 4 s (manual: host_next)    │   │ actividad (90 s en quick)
   │                                                          │   ▼
   │   En partida:  quedan < 2 jugadores (quick/privada) ─────┤  (sala cerrada: room_closed)
   │                host_end · el profesor no vuelve ─────────┘
   │   host_skip: question → siguiente question (o finished si era la última)
   │   host_pause / se cae el profesor: paused = true (misma fase, reloj parado)
   │   pausa de más de 3 h (contadas desde que empezó): la partida termina (ended_by_host,
   │   con informe) y la sala se cierra (room_closed, reason "idle")
   ▼
 sala vacía, el profesor se va antes de empezar, 30 min de espera sin actividad → cerrada
```

Duraciones por defecto (`server/realtime/lib/timings.js`): cuenta atrás 3 s (5 s en batalla
rápida), revelación 6 s, clasificación 4 s, margen de red al final de la pregunta 0,5 s (una
respuesta que llega hasta 0,5 s tarde aún vale; el reloj que ve el jugador no lo incluye).

La pregunta se cierra **antes de tiempo** cuando han contestado todos los jugadores conectados.
A quien se le acaba de caer la conexión se le espera 6 s; pasado ese rato deja de contar
(si vuelve antes de que se cierre la pregunta, aún puede contestar).

#### 20.2.5 Final de partida: `room.results` y `you.outcome`

```json
"results": {"ended":"completed","questionsPlayed":5,"questionsTotal":5,"durationMs":64567,"ranking":[{"playerId":"p1","place":1,"name":"AnaCometa","userId":1,"isGuest":false,"level":1,"team":null,"score":225,"correctCount":1,"answeredCount":5,"correctPct":20,"avgMs":3,"maxStreak":1,"left":false,"trophiesDelta":null},{"playerId":"p2","place":2,"name":"BetoRayo","userId":2,"isGuest":false,"level":1,"team":null,"score":225,"correctCount":1,"answeredCount":5,"correctPct":20,"avgMs":4,"maxStreak":1,"left":false,"trophiesDelta":null},{"playerId":"p3","place":3,"name":"CaroLuna","userId":3,"isGuest":false,"level":1,"team":null,"score":225,"correctCount":1,"answeredCount":4,"correctPct":20,"avgMs":5,"maxStreak":1,"left":false,"trophiesDelta":null}],"teams":null,"podium":["p1","p2","p3"],"winnerTeam":null}
"outcome": {"place":1,"won":true,"rewards":{"coins":185,"gems":0,"xp":35,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primer-acierto","name":"Primer acierto","icon":"🌱","tier":1,"tierName":"unico","description":"Acierta tu primera pregunta.","reward":{"coins":20,"gems":0}},{"id":"primera-batalla","name":"Primera batalla","icon":"⚔️","tier":1,"tierName":"unico","description":"Juega tu primera batalla online.","reward":{"coins":50,"gems":0}},{"id":"victorias-online-1","name":"Campeón online","icon":"🏅","tier":1,"tierName":"bronce","description":"Gana 1 batalla online.","reward":{"coins":60,"gems":0}}],"missions":[]},"wallet":{"coins":385,"gems":5,"xp":35,"level":1,"xpInLevel":35,"xpToNext":60,"trophies":0},"trophies":null}
```

| Campo de `results` | Significado |
|---|---|
| `ended` | `completed` · `opponents_left` (los rivales se fueron) · `ended_by_host` (clase: `host_end`) · `host_left` (clase: el profesor se fue o no volvió) |
| `questionsPlayed`, `questionsTotal` | preguntas puntuadas (las saltadas no cuentan) y previstas |
| `durationMs` | duración de la partida |
| `ranking[]` | clasificación final: `playerId, place, name, userId, isGuest, level, team, score, correctCount, answeredCount, correctPct, avgMs, maxStreak, left, trophiesDelta` (`trophiesDelta` solo en batalla rápida y solo para personas). `level`: el nivel del jugador **al acabar** (si ha subido con esta partida, ya el nuevo; `null` en los invitados), para su insignia de rango; el podio (`podium`) son ids de `players[]`, que llevan el mismo `level`. Una sala recuperada de antes de esta versión puede no traerlo: sin insignia. En el historial (`GET /api/online/history`) no se guarda. Orden: puntos, aciertos, menos tiempo total; quien abandonó va al final |
| `teams`, `winnerTeam` | clasificación por equipos (o `null`) y el id del equipo ganador |
| `podium` | ids de los tres primeros que no abandonaron |

| Campo de `you.outcome` | Significado |
|---|---|
| `place`, `won` | tu puesto y si has ganado (con equipos gana todo el equipo primero; en clase siempre `false`) |
| `rewards` | objeto `rewards` estándar (§0.2): monedas y XP de la partida **más** logros, misiones y subidas de nivel que haya provocado |
| `wallet` | tu monedero después (§0.3) |
| `trophies` | solo en batalla rápida: `{ delta, total, league, previousLeague, leagueChanged, nextLeague, progress }`; `null` en los demás modos |

**Monedas y XP** (`ECONOMY`, con el tope diario de monedas de partida): por cada acierto
`coinsPerCorrect × mult` y `xpPerCorrect × mult` (mult de la dificultad de la pregunta); por jugar
(haber contestado al menos la mitad de las preguntas) `coinsOnlinePlay` y `xpGameCompleted`; por
ganar `coinsOnlineWin`; partida perfecta (≥ 8 preguntas, todas bien) `coinsPerfectGame`. En **modo
clase** la recompensa en monedas es pequeña (`coinsOnlinePlay` + 1 moneda por acierto) y la experiencia, la de cualquier
partida (10 XP por acierto + `xpGameCompleted`),
solo para alumnos con cuenta; los invitados no reciben nada. Cada respuesta y la partida quedan
registradas en las estadísticas generales (`mode` = `quick`/`private`/`class`, `online: true`) y
disparan los eventos `answer` y `game_end` (logros, misiones).

**Puntos**: `pointsForAnswer` de `shared/constants.js` (base × dificultad × rapidez × combo), con
el tiempo medido en el servidor desde que se envió la pregunta.

#### 20.2.6 Batalla rápida

**Solo personas, nunca bots** (decisión del dueño). Quien busca solo espera **sin límite** (puede
cancelar cuando quiera) hasta que llegue otra persona:

```json
{"t":"queue_join"}
{"t":"queue","now":1797786384228,"status":"waiting","since":1797786384228,"startsAt":null,"fillAt":null,"waiting":1}
```

En cuanto hay **2 o 3** en la cola, el servidor espera `ROOM.matchmakingWaitMs` (6 s) más por si llega
alguien más y entonces empieza con los que haya; con **4** empieza al momento. Mientras tanto, a todos
les llega un `queue` con la hora de inicio:

```json
{"t":"queue","now":1797786391002,"status":"waiting","since":1797786384228,"startsAt":1797786397002,"fillAt":1797786397002,"waiting":2}
```

| Campo | Significado |
|---|---|
| `since` | cuándo entraste en la cola (para el cronómetro de espera) |
| `startsAt` | cuándo empieza la batalla con los que haya; `null` mientras buscas solo. Quien llega durante la espera no la reinicia |
| `fillAt` | nombre antiguo de `startsAt` (mismo valor); se mantiene solo por compatibilidad: usa `startsAt` |
| `waiting` | cuántas personas buscan ahora mismo (tú incluido) |

Llega un `queue` nuevo cada vez que cambia la cola. Si alguien sale y te vuelves a quedar solo,
`startsAt` vuelve a `null` y sigues esperando. Para salir: `queue_leave` →
`{"t":"queue",…,"status":"left","reason":"left"}`. Si la misma cuenta entra en la cola desde otra
pestaña, la vieja recibe `status: "left"` con `reason: "replaced"`. Si el control parental deja de
permitir la Batalla rápida mientras espera, sale con `reason: "not_allowed"`; si la apaga el profe (§22), con
`reason: "mode_off"`, y `queue_join` da el error `locked`. Cerrar la conexión saca
de la cola. Crear una sala privada (`room_create`) o entrar en otra con código también saca de la cola.

```json
{"t":"queue","now":1797786384229,"status":"left","reason":"left"}
{"t":"queue","now":1797786397003,"status":"matched","code":"U8XAY"}
```

Tras `matched` llega la instantánea de la sala ya en `countdown` (5 s). Los jugadores de una
batalla (aquí dos personas):

```json
"players": [
  {"id":"p1","userId":6,"name":"DaniQuasar","equipped":{"avatar":"lumi","frame":"basico","title":"novato"},"level":1,"league":"bronce","isGuest":false,"isHost":false,"connected":true,"ready":false,"team":null,"score":0,"correctCount":0,"streak":0,"lastPoints":0,"answered":false,"place":1,"left":false},
  {"id":"p2","userId":7,"name":"EvaNova","equipped":{"avatar":"bolt","frame":"basico","title":null},"level":2,"league":"bronce","isGuest":false,"isHost":false,"connected":true,"ready":false,"team":null,"score":0,"correctCount":0,"streak":0,"lastPoints":0,"answered":false,"place":2,"left":false}
]
```

Reglas:

- Solo con permiso `all` (`online_private_only` u `online_off` si no). Los invitados no pueden.
- De 2 a 4 personas, nunca bots. Solo: espera sin límite. Con 2-3: `ROOM.matchmakingWaitMs` más y
  empieza. Con 4: al momento (si hay más, los 4 que llevan más tiempo; el resto sigue en la cola).
- 7 preguntas (`ONLINE_MODES.quick.questions`), sin comodines ni equipos, emotes sí.
- Planetas: los gratuitos + los que tengan **todos** los jugadores de la sala. Dificultad: la del
  curso medio (`gradeToDifficulty`), y los segundos por pregunta, los de esa dificultad.
- Trofeos al terminar según `TROPHY_DELTAS[nº de jugadores][puesto - 1]`; nunca se baja de 0. Si la batalla termina **sin ninguna pregunta jugada** (los rivales
  se fueron en la cuenta atrás) no hay trofeos para nadie que se quede: `delta: 0` (mismo objeto). El
  resultado llega en `you.outcome.trophies`:

```json
"trophies": {"delta":0,"total":0,"league":{"id":"bronce","name":"Bronce","icon":"🥉","color":"#cd7f32","min":0},"previousLeague":{"id":"bronce","name":"Bronce","icon":"🥉","color":"#cd7f32","min":0},"leagueChanged":false,"nextLeague":{"id":"plata","name":"Plata","icon":"🥈","color":"#c0c7d1","min":200,"missing":200},"progress":0}
```

- **Abandonar** (`room_leave`, o no volver en `ROOM.reconnectGraceMs` = 45 s) cuenta como **último
  puesto**: los trofeos se descuentan en ese momento y no hay recompensa. Si se van varios, el
  segundo en irse queda penúltimo, etc., pero **abandonar nunca suma** trofeos (como mucho `0`). Si solo queda un jugador
  la partida termina para él con `ended: "opponents_left"` (gana y cobra); si se van todos, la sala se cierra.
- No hay revancha (`room_again` no vale): al terminar, `room_leave` y `queue_join` otra vez. La
  sala terminada se cierra sola a los 90 s.

#### 20.2.7 Sala privada

Crear (cualquier jugador con permiso distinto de `off`):

```json
{"t":"room_create","mode":"private","config":{"questionCount":5,"seconds":10}}
```

`config` es opcional y parcial; lo que no se envía toma el valor por defecto. Se cambia en la sala
de espera con `room_config` (solo el anfitrión; mismas claves, también parcial):

```json
{"t":"room_config","config":{"seconds":15,"teams":false,"difficulty":2}}
```

| Clave de `config` | Valores | Por defecto | Notas |
|---|---|---|---|
| `packIds` | 1-60 ids, sin repetir | los planetas gratuitos | sala privada: planetas que **tiene el anfitrión** (`locked` si no; una cuenta de profe puede elegir cualquiera, docs/CONTROL.md §1.6) y paquetes de profe que pueda usar (`"custom:<id>"`, §16; `locked` si no lo tiene o está apagado); `GET /api/online` → `packs` y `customPacks` dan las listas. **Modo clase** (cuenta de profe): **cualquier planeta del juego** aunque no lo tenga, más sus paquetes y los encendidos de otros profes; las listas son `classPacks` y `customPacks` |
| `difficulty` | `1`, `2`, `3`, `4` (Experto), `"auto"` | `"auto"` (clase: `2`) | `auto` = según el curso medio de los jugadores (1-3: nunca Experto, que se elige a propósito) |
| `questionCount` | `ROOM.questionCounts` (5, 7, 10, 15, 20) | 10 | |
| `seconds` | `ROOM.secondsOptions` (10, 15, 20, 25, 30) | 20 | segundos por pregunta |
| `powerups` | booleano | `true` (clase: siempre `false`) | comodines personales |
| `teams`, `teamCount` | booleano; 2, 3 o 4 | `false`, 2 | reparto automático equilibrado al empezar |
| `emotes` | booleano | `true` (clase: `false`) | emotes y frases rápidas. Con el interruptor del Panel apagado (§22) tampoco salen |
| `pace` | `"auto"`, `"manual"` | `"auto"` | solo modo clase |
| `title` | texto ≤ 40 | `""` | solo modo clase (pasa el filtro de palabras) |

Una clave desconocida o un valor fuera de lista es `validation` (con `details.field`). `config.packs`
(lo que el servidor añade en la instantánea) se admite y se ignora, así que puedes devolver el
objeto `config` tal cual lo recibiste.

Entrar con código (vale en minúsculas), marcarse listo y empezar:

```json
{"t":"room_join","code":"p8ekk"}
{"t":"room_ready","ready":true}
{"t":"room_start"}
```

- `room_start` necesita ≥ 2 jugadores y que todos los conectados (menos el anfitrión) estén
  listos; si no: `not_ready` con `details.players` = ids que faltan. El anfitrión puede forzarlo
  con `{"t":"room_start","force":true}`.
- Con la partida empezada no se puede entrar (`game_in_progress`), salvo quien ya estaba dentro
  (reconexión).
- `room_kick` expulsa (`{"t":"room_kick","playerId":"p3"}`): el expulsado recibe `kicked` y
  `room_left` con `reason: "kicked"` y no puede volver a esa sala (`banned`). En el modo clase
  tampoco puede volver un invitado con ese nombre aunque abra otra pestaña (identidad nueva).
- `host_lock` cierra la sala a gente nueva (`{"t":"host_lock","locked":true}`; `false` la vuelve a
  abrir): ver §20.2.8.
- `room_host` pasa el mando a otro jugador conectado (`{"t":"room_host","playerId":"p2"}`). Si el
  anfitrión se va o se le cae la conexión, el mando pasa **solo** al siguiente jugador conectado.
- La sala se cierra cuando no queda ninguna persona. Si en plena partida queda un solo jugador,
  termina con `ended: "opponents_left"`.
- Al terminar, `room_again` (anfitrión) devuelve a todos a la sala de espera con el mismo código y
  los marcadores a cero (se evita repetir preguntas).

**Comodines** (si `config.powerups`): solo `fifty`, `double` y `freeze`, **personales** (no
afectan a los rivales), del inventario del jugador (§6), máximo 1 por pregunta y 3 por partida
(`POWERUP_LIMITS`). Se usan con la pregunta abierta y antes de contestar:

```json
{"t":"powerup","index":0,"id":"fifty"}
{"t":"powerup_result","index":0,"id":"fifty","left":1,"leftInGame":2,"removed":[0,2]}
{"t":"powerup","index":0,"id":"freeze"}
{"t":"powerup_result","index":0,"id":"freeze","left":1,"leftInGame":2,"deadline":1797786343171,"freezeMs":10000}
```

| Comodín | Efecto | Campos extra de `powerup_result` |
|---|---|---|
| `fifty` | quita dos opciones falsas (solo en preguntas `multiple`) | `removed`: índices de `question.options` que debes tachar |
| `double` | tu pregunta vale el doble | — |
| `freeze` | tu reloj se para 10 s: tu hora límite se alarga y esos segundos no restan puntos | `deadline` (nueva `you.deadline`) y `freezeMs` |

`left` = unidades que te quedan en el inventario; `leftInGame` = comodines que aún puedes usar en
esta partida. Tras usar uno, `you.powerups` lo refleja en la siguiente instantánea (pídela con
`room_resume` si la necesitas ya):

```json
"powerups": {"allowed":["fifty","double","freeze"],"inventory":{"fifty":1,"double":0,"freeze":2},"usedInGame":1,"leftInGame":2,"usedThisQuestion":"fifty","removed":[0,2],"double":false,"frozenUntil":null}
```

**Invitaciones** (a amigos conectados, desde la sala de espera de una sala privada; cualquier
jugador de la sala puede invitar a sus amigos):

```json
{"t":"invite_send","userId":2}
{"t":"invite_sent","inviteId":"754b5b352adbf614","userId":2,"expiresAt":1797786375165}
```

El amigo recibe en todas sus conexiones (caduca a los 60 s; también aparece en `session.invites`):

```json
{"t":"invite","now":1797786315165,"invite":{"id":"754b5b352adbf614","code":"P8EKK","mode":"private","from":{"id":1,"username":"AnaCometa","level":1,"equipped":{"avatar":"lumi","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce"},"expiresAt":1797786375165}}
```

Y contesta; si acepta, entra en la sala (recibe su instantánea `room`) sin escribir el código:

```json
{"t":"invite_reply","inviteId":"754b5b352adbf614","accept":true}
{"t":"invite_result","inviteId":"754b5b352adbf614","userId":2,"username":"BetoRayo","accepted":true}
```

`invite_result` lo recibe quien invitó (`accepted: false` si la rechaza). Errores de `invite_send`:
`not_in_room`, `wrong_phase` (no es una sala privada en espera), `not_friends`, `friend_offline`,
`friend_unavailable` (sus padres han desactivado el online), `already_in_room`, `room_full`.
De `invite_reply`: `invite_expired` (410) y los mismos de `room_join`.

#### 20.2.8 Modo clase

**Solo para profes** (decisión del dueño, SPEC §5): el profesor necesita una **cuenta de profe**
(`user.isTeacher`, se activa en la zona de adultos con `PATCH /api/adults/teacher`, §17.2) y permiso distinto de
`off`. Cualquier otra cuenta recibe `teacher_required` (403) al crear una clase; y si la cuenta deja de ser de
profe, también al configurarla (`room_config`), empezarla (`room_start`) o pedir otra ronda (`room_again`). Los
informes ya guardados se conservan. Los **alumnos** no necesitan nada: entran con el código.

```json
{"t":"error","code":"teacher_required","message":"El modo clase es para profes. Se activa en la Zona de adultos.","re":"room_create"}
```

En `config.packIds` el profe puede poner **cualquier planeta del juego** (los 36, aunque su cuenta no los tenga;
`GET /api/online` → `classPacks`, con `owned` para saber cuáles son suyos), sus paquetes y los encendidos de otros profes (`customPacks`). Los alumnos
los juegan en la clase pero **no los ganan**: jugar una clase no da planetas a nadie (ni al profe); los premios de
clase (monedas y XP pequeños, §20.2.5) no cambian. En sala privada y en Batalla rápida todo sigue igual (planetas
propios).

El profesor crea la sala y **no juega**: no aparece en
`players` y recibe la misma instantánea `room` con `you.role: "host"`.

```json
{"t":"room_create","mode":"class","config":{"questionCount":5,"seconds":10,"pace":"manual","teams":true,"teamCount":2,"title":"Repaso del martes","difficulty":2}}
"hostId": "host", "host": {"name":"ProfeMarta","connected":true}, "players": [], … "you": {"role":"host","id":"host","isHost":true,"reportId":null}
```

Los alumnos entran con el código. Con cuenta: `{"t":"room_join","code":"…"}`. **Invitados**
(conexión `/ws?guest=1`): además `name`:

```json
{"t":"room_join","code":"344GX","name":"Lucía"}
```

- `name`: 2-16 caracteres, solo letras del alfabeto latino (con tildes, `ñ`, `ç`, `ü`...), números y
  espacios, sin palabras malsonantes ni burlas (`bad_name`; el mismo filtro estricto de los apodos, §2, y
  también con letras cirílicas, griegas o de otros alfabetos)
  y único en la sala sin distinguir mayúsculas ni tildes (`name_taken`). Si un invitado lleva el
  apodo de una cuenta y esa cuenta entra después, se renombra **al invitado** (`"Lucía (2)"`) y la
  cuenta conserva su apodo.
- Hasta 40 alumnos (`room_full`). Se puede entrar **con la partida empezada**: se juega desde la
  pregunta en curso.
- No hay «listo»: `room_start` empieza en cuanto hay al menos un alumno. Sin comodines.
- Equipos opcionales (`teams`, `teamCount` 2-4): reparto al azar y equilibrado al empezar (quien
  llega tarde va al equipo con menos gente). `room.teams`:

```json
"teams": [{"id":1,"name":"Equipo Cometa","color":"#4CC9F0","members":2,"score":113,"correctCount":1,"place":2},{"id":2,"name":"Equipo Nebulosa","color":"#F72585","members":1,"score":225,"correctCount":1,"place":1}]
```

**Vista del profesor en vivo**: `round.answeredCount`/`playerCount` y `players[].answered`
(quién falta), el mensaje `answered` con cada respuesta, y tras la revelación `round.reveal`
(distribución y resultado de cada alumno) y la clasificación (`players[].place`, `teams`).

```json
{"t":"answered","index":0,"playerId":"p1","answeredCount":1,"playerCount":3}
```

**Controles del profesor** (mensajes sin más campos; solo el anfitrión, si no `not_host`):

| Mensaje | Efecto |
|---|---|
| `host_next` | cierra la pregunta abierta y la corrige; en `reveal`/`scoreboard` pasa a la fase siguiente. Con `pace: "manual"` es la única forma de avanzar tras la revelación (la pregunta sí se cierra sola por tiempo o cuando contestan todos) |
| `host_pause` / `host_resume` | pausa / reanuda. En pausa nadie puede contestar (`paused`); al reanudar, todas las horas límite se desplazan lo que duró la pausa |
| `host_skip` | descarta la pregunta abierta sin puntuarla y pasa a la siguiente |
| `host_end` | termina ya: cuentan las preguntas jugadas; `results.ended: "ended_by_host"` |
| `room_kick` | expulsa a un alumno: no puede volver con esa identidad ni, como invitado, con ese nombre (`banned`). No se veta la IP (en un colegio todos comparten la misma) |
| `host_lock` | `{"t":"host_lock","locked":true}` cierra la sala a gente nueva (`locked: false` la abre; por defecto `true`). Vale en cualquier fase. Con la sala cerrada, quien no tenía sitio recibe `room_locked`; quien ya estaba (se cayó, salió en plena partida o es un invitado que vuelve con su nombre) sí entra. `room.locked` lo refleja. También en sala privada |
| `room_again` | tras terminar, otra partida con la misma sala y alumnos |
| `room_leave` | cierra la clase |

Instantánea en pausa (fragmento):

```json
"phase": "question", "paused": true, "pausedReason": "host", "pausedAt": 1797786383360, "pauseRemainingMs": 10499, … "round": {"index": 1, … "startedAt": 1797786383359, "endsAt": 1797786393359, "durationMs": 10000, …}
```

**Si el profesor se desconecta**, la sala se pausa sola (`pausedReason: "host_disconnected"`,
`host.connected: false`). Si vuelve antes de 3 minutos (basta con reconectar el WebSocket con su
sesión) recupera el mando y la partida sigue sola. Si no vuelve —o si sale con `room_leave`—:
con alguna pregunta ya jugada la partida termina (`ended: "host_left"`), se guarda el informe y los
alumnos ven el final; si aún no se había jugado nada, la sala se cierra (`room_closed` con
`reason: "host_left"`).

**Pausa larga**: una clase en pausa por el profesor (p. ej. durante el recreo) aguanta **3 horas**
desde que se pausó. Si se pasa, la partida termina como con `host_end` (`ended: "ended_by_host"`, se
guardan el informe y las recompensas de lo jugado) y después llega `room_closed` (`reason: "idle"`).
Si el servidor se reinicia con la clase a medias, sigue después donde estaba (§20.2.18).

Al terminar, el profesor recibe `you.reportId` y puede consultar el informe por REST (§20.2.13).
Resultados con equipos:

```json
"results": {"ended":"ended_by_host","questionsPlayed":3,"questionsTotal":5,"durationMs":4316,"ranking":[{"playerId":"p2","place":1,"name":"Marcos","userId":null,"isGuest":true,"level":null,"team":2,"score":225,"correctCount":1,"answeredCount":1,"correctPct":33.3,"avgMs":1,"maxStreak":1,"left":false,"trophiesDelta":null},{"playerId":"p1","place":2,"name":"Lucía","userId":null,"isGuest":true,"level":null,"team":1,"score":225,"correctCount":1,"answeredCount":3,"correctPct":33.3,"avgMs":1,"maxStreak":1,"left":false,"trophiesDelta":null},{"playerId":"p3","place":3,"name":"NoaEstrella","userId":5,"isGuest":false,"level":1,"team":1,"score":0,"correctCount":0,"answeredCount":2,"correctPct":0,"avgMs":1,"maxStreak":0,"left":false,"trophiesDelta":null}],"teams":[{"id":1,"name":"Equipo Cometa","color":"#4CC9F0","members":2,"score":113,"correctCount":1,"place":2},{"id":2,"name":"Equipo Nebulosa","color":"#F72585","members":1,"score":225,"correctCount":1,"place":1}],"podium":["p2","p1","p3"],"winnerTeam":2}
"you": {"role":"host","id":"host","isHost":true,"reportId":1}
```

#### 20.2.9 Durante la partida: contestar, emotes

```json
{"t":"answer","index":0,"answer":0}
{"t":"answer_ack","index":0,"ms":3,"answer":0}
```

- `index` = `round.index` de la pregunta que contestas; `answer` = índice de `question.options`
  (0-3), `true`/`false` o, en los formatos nuevos, lo que dice §0.5.
- `null` (o una lista entera de `null`, o solo espacios) es **no haber contestado**: llega `answer_ack` con `ms: null` y `answer: null`,
  nadie recibe `answered` y se puede contestar de verdad mientras quede tiempo.
- **Una respuesta por pregunta**, no se puede cambiar. `answer_ack` confirma que cuenta y el
  tiempo `ms` medido por el servidor; **no** dice si es correcta (eso llega en la revelación).
- Errores: `wrong_phase` (no hay pregunta abierta, o entraste tarde y juegas desde la siguiente),
  `stale_question` (`index` de otra pregunta), `already_answered`, `too_late`, `paused`,
  `validation` (respuesta que no casa con el tipo de pregunta), `not_player` (el profesor).
- Todos reciben `answered` cuando alguien contesta (quién, no qué).

**Unir, ordenar y escribir** (§0.5; contrato en [`docs/FORMATOS.md`](FORMATOS.md) §4):

- **Al acabarse el tiempo** (`you.deadline`), manda lo que haya hecho: vale durante 0,5 s más. Un solo envío, como siempre.
- **Puntos**: solo es acierto si está todo bien. Con parte bien al unir u ordenar, `points` = base × dificultad × `share` (el doble con
  «Doble»), sin rapidez; la racha se pierde.
- **Reparto** (`round.reveal.distribution.counts`): `match` → aciertos de cada tarjeta de `question.left`, en el orden servido; `order` →
  aciertos de cada puesto; `write` → `{ "right": n, "wrong": n }`.
- **Lo que se escribe es privado**: no se manda a los compañeros ni al profesor en directo (su pantalla se proyecta). Cada uno ve lo suyo en
  `you.answer`, y si fue por una letra, en `you.near`. El profe tiene las equivocadas más repetidas en el informe (§20.2.15): **no las
  pintes en la pantalla proyectada**.
- El 50/50 da `validation` y no se gasta. «Doble» y «Congelar», como siempre.
- **Pestañas sin `formats=1`** (§20.1): basta con que una de la sala (jugador o profesor) no lo haya mandado para que al empezar solo salgan preguntas de las
  de siempre. Si el paquete elegido solo tiene de las nuevas, `room_start` da `players_outdated` (`details.players`), o `client_outdated` si es la
  del anfitrión. Si tiene de las dos y por eso la partida sale más corta, empieza igual y quien la ha empezado recibe `players_outdated` con `re: null`. Entrar o reconectar con una pestaña así en una partida a la que le quedan preguntas nuevas da `client_outdated`. Al reconectar
  llega solo, con `re: null`, tras un `session` con `room.here: false`: el sitio se guarda el tiempo de siempre, así que basta con recargar.

**Tocar el mapa** (§0.7):

- Se manda `answer` con el número de la zona. Mientras la pregunta está abierta no se sabe ni cuántos van por zona.
- **Reparto**: `round.reveal.distribution` es `{ "zones": { "8": 14, "5": 3 }, "none": 1 }` (votos por número de zona, sin `counts`), y `round.reveal.texts`
  trae el nombre de las que valían y de todas las que ha tocado alguien. `results[].answer` es siempre `null`: de los demás solo se sabe si han acertado. Cada uno ve la suya en `you.answer`.
- **Pestañas**: manda la que menos sabe. Con una de `formats=1` en la sala no salen las de tocar, y los avisos son los de arriba, solo con los nombres de quienes tienen que recargar.

**Poner el reloj y pagar** (§0.8):

- Se manda `answer` con la posición o con la lista de piezas. Una que no puede ser da `validation` y se puede volver a contestar.
- **Reparto**: `round.reveal.distribution` es `{ "kind": "hands", "hands": [{ "value": 265, "text": "Las cuatro y veinticinco", "right": false, "count": 2 }], "none": 1 }`, de lo más
  repetido a lo menos: las horas puestas o las **cantidades** pagadas, da igual con qué piezas (la que suma bien pero no cumple lo pedido va aparte). `round.reveal.texts`, como en §0.8.
  `results[].answer` es siempre `null`: cada uno ve lo suyo en `you.answer`.
- **Pestañas**: manda la que menos sabe. Con una de `formats=2` en la sala no salen, y los avisos son los de arriba.

**Preguntas con sonido** (§0.6):

- **Sala privada y Batalla rápida**: salen solo si todos mandan `sounds=1` y ninguno tiene `questionSounds: false`. **Clase**: basta con que todas las
  pestañas sepan (`0` o `1`), incluida la del profesor; ningún alumno se las quita a los demás.
- Si por eso (o porque el profe las ha apagado) la partida sale más corta, empieza igual y quien la ha empezado recibe un aviso. Si no queda ninguna
  pregunta, `room_start` da `sounds_unwanted`, `locked` (`reason: "sounds_off"`), `players_outdated` o `client_outdated`. Mensajes reales:

```json
{"t":"error","code":"sounds_left_out","re":null,"details":{"players":["p2"],"total":1},"message":"Esta vez solo hay 1 pregunta. Las demás llevan sonido, y no todos las tienen encendidas en Ajustes: SinCascos."}
{"t":"error","code":"sounds_unwanted","re":"room_start","details":{"players":["p2"]},"message":"Aquí solo hay preguntas con sonido, y no todos las tienen encendidas en Ajustes: SinCascos. Elige otros planetas."}
```

- Una pestaña que no manda `sounds` no puede entrar ni reconectar en una partida a la que le quedan preguntas con sonido: `client_outdated`, como con los
  formatos. Con `sounds=0` sí puede.

Ejemplos reales de una clase (lo que manda Marcos, su `answer_ack`, la revelación que ven todos y, al escribir, el `you` de Marcos):

```json
// Unir: "left": Francia, España, Italia · "right": Madrid, Roma, París
{"t":"answer","index":4,"answer":[0,2,1]}
{"t":"answer_ack","index":4,"ms":1,"answer":[0,2,1]}
"reveal": {"correctAnswer":[2,0,1],"explanation":"Capitales.","distribution":{"counts":[2,1,2],"none":0},"results":[{"playerId":"p1","answered":true,"answer":[2,0,1],"correct":true,"share":1,"points":195,"ms":1,"streak":5,"double":false},{"playerId":"p2","answered":true,"answer":[0,2,1],"correct":false,"share":0.3333333333333333,"points":33,"ms":1,"streak":0,"double":false},{"playerId":"p3","answered":true,"answer":[2,null,null],"correct":false,"share":0.3333333333333333,"points":33,"ms":2,"streak":0,"double":false}]}

// Escribir: por una letra
{"t":"answer","index":9,"answer":"perrro"}
{"t":"answer_ack","index":9,"ms":2,"answer":"perrro"}
"reveal": {"correctAnswer":"perro","explanation":"El perro ladra: guau, guau.","distribution":{"counts":{"right":1,"wrong":2},"none":0},"results":[{"playerId":"p1","answered":true,"answer":null,"correct":true,"share":1,"points":150,"ms":1,"streak":1,"double":false},{"playerId":"p2","answered":true,"answer":null,"correct":false,"share":0,"points":0,"ms":2,"streak":0,"double":false},{"playerId":"p3","answered":true,"answer":null,"correct":false,"share":0,"points":0,"ms":2,"streak":0,"double":false}]}
"you": {"role":"player","id":"p2","isHost":false,"team":null,"answered":true,"answer":"perrro","near":true,"deadline":null,"powerups":null,"outcome":null}
```

**Emotes y frases** (si `config.emotes`, y si no están apagados en el Panel, §22): un emote de `shared/emotes.js` o una frase de `QUICK_PHRASES`, nunca texto libre.
Las reglas y sus porqués, en [`docs/EMOTES.md`](EMOTES.md) §4, §5 y §8.

```json
{"t":"emote","kind":"emote","i":1,"em":"risa"}
{"t":"emote","playerId":"p1","kind":"emote","i":1,"em":"risa"}
{"t":"emote","kind":"phrase","i":1}
{"t":"emote","playerId":"p1","kind":"phrase","i":1}
```

- `em` es el emote. `i`, el emoji de siempre (índice de `EMOTES` de `shared/constants.js`): es lo único que entiende una pestaña o un servidor anterior. **Manda siempre los dos**; al repartirlo,
  la `i` la pone el servidor a partir de `em` (`viejo` en el catálogo). Un mensaje sin `em` vale como siempre: píntalo con ese emoji, pequeño, y no con un emote. A esos
  solo se les aplica el tope de siempre y, en la calma, que no sean el 😄: pintados en grande se saltarían los demás frenos.
- Lo reciben todos los de la sala, incluido quien lo envía, menos quien no quiere ver los suyos.
- **Cuáles**: los suyos (§30); un invitado, los de entrada; una cuenta de profe, todos. Si no es suyo, `emote_locked`.
- **Cuándo**: siempre, menos los seis que llevan `pica` en el catálogo, que no valen en la calma ni yendo por delante. Lo dice `valeAhora(emote, you.moment, horaDelServidor)`, de `shared/emotes.js`: apaga los que
  no valgan; el servidor lo comprueba con la misma función (`emote_wait`). Las frases, siempre, menos en Dibuja y adivina.

| `you.moment` | |
|---|---|
| `calma` | `true` si a otra persona le acaba de ir mal: en `reveal` y `scoreboard`, si ha fallado o no ha contestado alguien que sigue en la sala, y no eres tú. Con `hasta` (hora del servidor), se acaba a esa hora sin que llegue otra instantánea; aquí nunca lo lleva |
| `delante` | `true` si la partida ha acabado (o se está viendo la solución de la última) y alguien que sigue en la sala ha quedado por detrás; con equipos, cuenta el equipo. Sigue puesto en la sala de espera, hasta que empieza otra partida |
| `solo` | únicamente en Dibuja y adivina: `'animos'`, solo valen los que dan ánimos y ninguna frase; `'nada'`, ni eso (docs/EMOTES.md §8). Las frases las dice `fraseVale(you.moment)` |

  Lo que no pasa no viene. Reales: mientras contestan, para quien ha acertado cuando otra persona falla y para quien queda por delante de alguien al terminar:

```json
"moment": {}
"moment": {"calma":true}
"moment": {"delante":true}
```

- **Frenos**: uno cada 3 s, el mismo cada 6 s (`EMOTE_TIMES`; el servidor perdona medio segundo, por la red) y, como siempre, 5 en 10 s contando las frases. `rate_limited`, con
  `details.retryAfterMs` si el mensaje llevaba `em`. Los que no lo llevan solo tienen el último. Uno que no sale no gasta.
- **Chocar**: `choca` se contesta con el mismo mensaje y `to`, y se reparte como `chocados`, con los dos:

```json
{"t":"emote","kind":"emote","i":0,"em":"choca","to":"p1"}
{"t":"emote","playerId":"p2","kind":"emote","i":0,"em":"chocados","with":"p1"}
```

  Hay 12 s desde que `p1` levantó la mano (su 👍 sin `em` no la levanta). Puede contestar cualquiera, una vez, aunque no tenga ese emote y sin esperar sus 3 s. Si no, `emote_late`. Pueden llegar muchos
  seguidos, uno por persona: enseña un choque y junta los demás.
- **«No ver sus emotes»**: `{"t":"room_mute","playerId":"p2","on":true}` → tu instantánea `room`, con `you.muted: ["p2"]`. Desde entonces no te llegan los suyos, ni sus frases, ni sus choques. Sigue puesto
  si cualquiera de los dos sale y vuelve a entrar, en las demás salas durante un día (también en crucigramas, El Gran Viaje y Clásicos), y en esta si el juego se actualiza. Va por la cuenta o, en los invitados de una
  clase, por su navegador. A la otra persona no se le dice nada, y ella los sigue viendo como siempre. `on: false` lo quita. Un servidor anterior contesta `unknown_type`.

**En las otras salas**, igual, con sus nombres: crucigramas (`cw_emote`, `cw_mute`) y El Gran Viaje (`bd_emote`, `bd_mute`) llevan `i`; las mesas de Clásicos (`tb_emote`), el emoji en `id` y quién lo manda en `from`.
Allí ya estaba `tb_mute { id, on }`. Todas llevan `you.moment` en su instantánea, y `cw_board` lo lleva también, en `moment`: en la carrera cambia a mitad de partida. Quien mira una mesa no lo tiene. Cuándo hay calma y qué
es ir por delante en cada una, en docs/EMOTES.md §8. En los crucigramas a dúo y en las mesas, `calma` va con `hasta` cuando es un rato después de que a alguien le pase algo, y sin él mientras alguien calcula o decide:
`{"calma":true,"hasta":1798309862679}`. Los duelos del torneo son salas de estas; la grada sigue con sus ánimos (`to_cheer`).

#### 20.2.10 Presencia

Estados: `offline`, `online` (conectado), `playing` (en una partida online en marcha).

```json
{"t":"presence_get"}
{"t":"presence_list","now":1797786315156,"friends":[{"id":2,"status":"online"}]}
```

Cada cambio de estado de un amigo llega solo: `{"t":"presence","userId":1,"status":"playing"}`.
También por REST: `GET /api/online/presence` → `{"friends":[{"id":2,"status":"online"}]}`. La lista de amigos
(§14, `GET /api/friends`) usa esta misma presencia para su campo `online`.

#### 20.2.11 Salir, cierres y reconexión

**Salir**: `{"t":"room_leave"}` → `{"t":"room_left","code":"P8EKK","reason":"left"}`. `reason`: `left`, `kicked`, `replaced`
(otra pestaña se ha quedado tu asiento) o `not_allowed` (el control parental acaba de apagar el
juego online, §17). En plena partida, salir es abandonar: tu ficha queda con
`left: true` (en privada y clase puedes volver a entrar con el código y sigues con tus puntos; en
batalla rápida no). En espera o al terminar, simplemente desapareces de la lista.

**Sala cerrada**: `{"t":"room_closed","code":"344GX","reason":"host_left"}`. `reason`: `host_left` (clase), `idle` (sin actividad:
30 min en espera, 10 min terminada, 90 s en batalla rápida, 3 h en pausa en modo clase), `server_closing` (el juego se ha actualizado y esta sala no se ha podido seguir, §20.2.18), `error`, `mode_off` (el profe ha apagado las salas privadas y esta no había empezado, §22).

**Expulsado**: `{"t":"kicked","code":"P8EKK"}` (y después `room_left` con `reason: "kicked"`).
Salir de una sala, que se cierre o ser expulsado **no cierra la conexión**: todo llega como
mensajes y el WebSocket sigue sirviendo para lo demás. La conexión solo se corta desde el servidor
con los cierres de §20.1 (reinicio, sesión cerrada, cuenta borrada).

**Cuenta borrada en plena partida**: el jugador sale de la sala como un abandono y su ficha queda
con `name: "Jugador eliminado"` y `userId: null`; la partida sigue y termina con normalidad para
los demás.

**Reconectar** (se cae la red, se recarga la página, se cierra la pestaña):

1. Tu asiento se guarda `ROOM.reconnectGraceMs` = 45 s. Mientras, los demás te ven con
   `connected: false`; la partida sigue.
2. Vuelve a abrir el WebSocket **con la misma identidad**: la cookie de sesión, o
   `/ws?guest=<token>` con el `token` del `hello` de invitado (guárdalo en `sessionStorage`).
3. El servidor te sienta solo: recibes `hello`, `session` (con `room.here: true`) y la instantánea
   `room` actual: tu puntuación, la pregunta en curso con su `endsAt` original y, si ya habías
   contestado, `you.answered: true` con `you.answer`. Si no habías contestado y queda tiempo,
   puedes contestar.
4. Si pasan los 45 s, abandonas (como `room_leave`). En sala privada o clase aún puedes volver con
   `room_join` y el código; en batalla rápida ya has perdido.
5. Invitado que ha perdido su token: `room_join` con **el mismo nombre** recupera su asiento si
   está desconectado.
   Tras una actualización del juego los plazos son otros: §20.2.18.
6. `{"t":"room_resume"}` vuelve a enviarte la instantánea (y te trae el asiento si lo llevaba otra
   pestaña). Sin asiento: `not_in_room`.

#### 20.2.12 Referencia de mensajes

**Cliente → servidor** (🧑‍🎓 = también invitados). Todos admiten `rid` (§20.1).

| `t` | Campos | Quién / cuándo | Respuesta |
|---|---|---|---|
| `session_get` 🧑‍🎓 | — | siempre | `session` |
| `presence_get` | — | con cuenta | `presence_list` |
| `queue_join` | — | permiso `all` | `queue` (`waiting`) y luego `queue` (`matched`) + `room` |
| `queue_leave` | — | | `queue` (`left`) |
| `room_create` | `mode` (`private`\|`class`), `config?` | permiso ≠ `off` | `room` |
| `room_join` 🧑‍🎓 | `code`, `name?` (invitados) | | `room` (a toda la sala) |
| `room_resume` 🧑‍🎓 | — | con asiento | `room` |
| `room_leave` 🧑‍🎓 | — | con asiento | `room_left` |
| `room_config` | `config` | anfitrión, en `lobby` | `room` |
| `room_ready` 🧑‍🎓 | `ready?` (booleano; por defecto `true`) | jugador, en `lobby` | `room` |
| `room_start` | `force?` | anfitrión, en `lobby` | `room` (`countdown`) |
| `room_again` | — | anfitrión, en `finished` (no `quick`) | `room` (`lobby`) |
| `room_kick` | `playerId` | anfitrión | `kicked` al expulsado, `room` al resto |
| `room_host` | `playerId` | anfitrión de sala privada | `room` |
| `answer` 🧑‍🎓 | `index`, `answer` | jugador, en `question` | `answer_ack` + `answered` a todos |
| `powerup` | `index`, `id` (`fifty`\|`double`\|`freeze`) | jugador con cuenta, sala con comodines | `powerup_result` |
| `emote` 🧑‍🎓 | `i`, `kind?` (`emote`\|`phrase`; por defecto `emote`), `em?`, `to?` (al chocar) | jugador, sala con emotes | `emote` a todos |
| `room_mute` 🧑‍🎓 | `playerId`, `on` | jugador; en cualquier fase | `room`, solo a quien lo pide |
| `host_next`, `host_pause`, `host_resume`, `host_skip`, `host_end` | — | profesor, partida en marcha | `room` |
| `host_lock` | `locked?` (booleano; por defecto `true`) | anfitrión (clase o privada), cualquier fase | `room` (con `room.locked`) |
| `invite_send` | `userId` | jugador de una sala privada en espera | `invite_sent` (+ `invite` al amigo) |
| `invite_reply` | `inviteId`, `accept` | el invitado | `room` si acepta (+ `invite_result` a quien invitó) |

**Servidor → cliente**:

| `t` | Campos | Cuándo |
|---|---|---|
| `session` | `now, onlinePermission, canQuick, canRooms, room, queue, invites` | al pedirla; sola al conectar si hay algo pendiente y cuando cambia el control parental |
| `room` | `now, room, you` | cada cambio relevante de la sala |
| `room_left` | `code, reason` (`left` \| `kicked` \| `replaced` \| `not_allowed`) | has salido (o te han sustituido / expulsado) |
| `room_closed` | `code, reason` | la sala ya no existe |
| `server_restarting` | `now, code, queue` | el juego se va a actualizar: tu sala (o tu sitio en la cola) te espera al volver (§20.2.18) |
| `kicked` | `code` | el anfitrión te ha expulsado |
| `queue` | `now, status` + (`since, startsAt, fillAt, waiting` \| `reason` \| `code`) | cambios en la cola |
| `answered` | `index, playerId, answeredCount, playerCount` | alguien ha contestado |
| `answer_ack` | `index, ms, answer` | tu respuesta cuenta (o, con `answer: null`, consta que no has contestado) |
| `powerup_result` | `index, id, left, leftInGame` + (`removed` \| `deadline, freezeMs`) | tu comodín se ha aplicado |
| `emote` | `playerId, kind, i`, y `em` si es un emote nuestro, con `with` si es un choque | emote o frase de un jugador |
| `presence_list` | `now, friends: [{ id, status }]` | respuesta a `presence_get` |
| `presence` | `userId, status` | un amigo cambia de estado |
| `invite` | `now, invite: { id, code, mode, from, expiresAt }` | un amigo te invita |
| `invite_sent` | `inviteId, userId, expiresAt` | tu invitación ha salido |
| `invite_result` | `inviteId, userId, username, accepted` | han contestado a tu invitación |
| `control_changed` | `control: { packsOff, modesOff, difficultiesOff, soundsOff, reportsOff }` | un profe ha encendido o apagado algo, también un paquete de la tienda (§22); a todos los conectados |
| `gift_new` | `id`, `coins`, `reason` | su profe le acaba de dar monedas (§22): ya las tiene. Celebra el premio cuando no moleste y márcalo con `POST /api/me/gifts/seen` |
| `help_gift_new` | `id`, `help`, `amount`, `reason` | su profe le acaba de dar ayudas de crucigramas (§22): ya las tiene. Igual que el anterior, y se marca con `helpIds` |
| `games_featured` | `featured` | su profe ha puesto o quitado «Hoy jugamos a esto» (§31): sustituye a `notices.gamesMenu.featured` |
| `homework_new` | `homeworkId, title, groupName` | tu profe acaba de mandar deberes a una clase tuya (§21.2) |
| `error` | `code, message, re, rid?, details?` | algo que pediste no se puede (§20.1) |

#### 20.2.13 Errores propios del tiempo real

Formato de §20.1. `message` está en español para niños: se puede mostrar tal cual. Ejemplos reales:

```json
{"t":"error","code":"not_ready","message":"Todavía hay jugadores que no están listos.","re":"room_start","details":{"players":["p2","p3"]}}
{"t":"error","code":"already_answered","message":"Ya has contestado esta pregunta.","re":"answer"}
{"t":"error","code":"powerup_limit","message":"Solo puedes usar un comodín por pregunta.","re":"powerup"}
{"t":"error","code":"paused","message":"La partida está en pausa.","re":"answer"}
{"t":"error","code":"bad_name","message":"Ese nombre no vale. ¡Elige otro más simpático!","re":"room_join","details":{"field":"name"}}
{"t":"error","code":"name_taken","message":"Ya hay alguien con ese nombre en la sala. Añade una inicial o un número.","re":"room_join","details":{"field":"name"}}
{"t":"error","code":"banned","message":"Quien manda en la sala te ha sacado.","re":"room_join"}
{"t":"error","code":"room_not_found","message":"No hay ninguna sala con ese código. Revisa que esté bien escrito.","re":"room_join"}
{"t":"error","code":"game_in_progress","message":"Ya saliste de esa batalla.","re":"room_join","details":{"mode":"quick"}}
{"t":"error","code":"not_host","message":"Solo el anfitrión puede hacer eso.","re":"host_next"}
{"t":"error","code":"not_player","message":"El profesor no juega: solo dirige la partida.","re":"room_ready"}
```

| `code` | Cuándo |
|---|---|
| `not_in_room` | el mensaje necesita un asiento y esta conexión no lo tiene (o lo lleva otra pestaña) |
| `room_not_found` | no hay sala con ese código (o es una batalla rápida) |
| `room_full` | sala llena (8 en privada, 40 en clase, 4 en batalla) |
| `game_in_progress` | la sala privada ya ha empezado; o intentas volver a una batalla rápida que abandonaste (entonces con `details.mode: "quick"`) |
| `already_in_room` | ya estás en una partida en marcha (`details.code`); o el amigo invitado ya está en tu sala |
| `banned` | el anfitrión te expulsó de esa sala (en clase, también un invitado con el nombre del expulsado) |
| `room_locked` | el anfitrión ha cerrado la sala a gente nueva (`host_lock`) y no tenías sitio en ella |
| `guests_not_allowed` | un invitado intenta entrar en una sala que no es de clase |
| `bad_name`, `name_taken` | nombre de invitado no válido / repetido (`details.field: "name"`) |
| `not_host` | solo el anfitrión (o el profesor) puede hacerlo |
| `not_player` | el profesor no juega (`answer`, `room_ready`, `emote`, `room_mute`, `powerup`) |
| `not_enough_players` | faltan jugadores para empezar |
| `not_ready` | hay jugadores sin marcar «listo» (`details.players`) |
| `client_outdated` | esta pestaña es de una versión anterior y no sabe enseñar las preguntas de esa partida: pedir que recargue (§20.2.9) |
| `players_outdated` | al empezar: el paquete solo tiene preguntas de unir, ordenar o escribir y hay jugadores con una versión anterior (`details.players`; sus nombres van en el mensaje). Con `re: null` es solo un aviso para quien ha empezado: la partida sale más corta por ese motivo (`details.total` preguntas). También por las preguntas con sonido |
| `sounds_unwanted` | (409) al empezar: solo hay preguntas con sonido y alguien las tiene apagadas en Ajustes (`details.players`) |
| `sounds_left_out` | aviso (`re: null`) para quien ha empezado: la partida es más corta porque las demás preguntas llevan sonido y no pueden salir (`details.total`; `details.players`, quienes las tienen apagadas, `[]` si las ha apagado el profe) |
| `wrong_phase` | el mensaje no vale en la fase actual |
| `stale_question` | `index` no es la pregunta abierta |
| `already_answered` | ya contestaste esta pregunta |
| `too_late` | se acabó tu tiempo |
| `paused` | la partida está en pausa (o ya lo estaba al pedir pausa) |
| `powerups_off` | la sala no tiene comodines (o eres invitado) |
| `powerup_limit` | ya usaste uno en esta pregunta, o los 3 de la partida |
| `conflict` | no te quedan unidades de ese comodín |
| `emotes_off` | la sala no admite emotes, o el profe los ha apagado en todas las partidas (§22) |
| `emote_locked` | ese emote no es suyo, no existe o aún no está dibujado. No lo enseñes: es que la rueda se ha quedado vieja |
| `emote_wait` | es de los que pican, y en este momento no toca («Ese emote ahora no toca.») |
| `emote_late` | ya no se puede chocar: han pasado los 12 s, esa persona no ha levantado la mano o ya has chocado con ella |
| `online_off` | control parental: juego online desactivado |
| `online_private_only` | control parental: solo salas con código, no la cola |
| `teacher_required` | (403) crear una clase sin cuenta de profe; o configurar, empezar u otra ronda (`room_again`) de una clase cuando la cuenta ha dejado de ser de profe. Mensaje: «El modo clase es para profes. Se activa en la Zona de adultos.» |
| `not_friends`, `friend_offline`, `friend_unavailable` | invitaciones |
| `invite_expired` | la invitación caducó, no existe o no es tuya |
| `locked` | `packIds` incluye un planeta que el anfitrión no tiene (salas privadas; en clase, la cuenta de profe puede usar todos). Con `details.reason` (`mode_off`, `pack_off`, `difficulty_off`, `sounds_off`): apagado por el profe (§22) |
| `not_found` | `room_kick`/`room_host`/`invite_send` a alguien que no está |
| `validation` | campo que falta o no válido (`details.field`) |
| `rate_limited` | demasiadas salas (10/min), códigos (20/min por jugador o invitado, y 60 códigos **inexistentes** por minuto e IP; pasado ese cupo, ningún `room_join` desde esa IP vale durante el minuto), colas (20/min), invitaciones (12/min), emotes (5/10 s, y los frenos de §20.2.9) o `room_mute` (20/10 s). `details.retryAfterSeconds` |
| `unauthorized` | un invitado envía un mensaje reservado a cuentas |

#### 20.2.14 REST auxiliar: `/api/online`

**`GET /api/online`** (con sesión). Todo lo que necesita la pantalla «Online»:

```json
{
  "available": true,
  "onlinePermission": "all",
  "canQuick": true,
  "canRooms": true,
  "isTeacher": false,
  "canClass": false,
  "trophies": {
    "trophies": 0,
    "bestTrophies": 0,
    "league": {"id":"bronce","name":"Bronce","icon":"🥉","color":"#cd7f32","min":0},
    "nextLeague": {"id":"plata","name":"Plata","icon":"🥈","color":"#c0c7d1","min":200,"missing":200},
    "progress": 0
  },
  "room": {
    "code": "U8XAY",
    "mode": "quick",
    "phase": "finished",
    "role": "player"
  },
  "inQueue": false,
  "options": {
    "modes": {"quick":{"id":"quick","name":"Batalla rápida","icon":"⚔️","minPlayers":2,"maxPlayers":4,"questions":7,"ranked":true,"on":true},"private":{"id":"private","name":"Sala privada","icon":"🔑","minPlayers":2,"maxPlayers":8,"on":true},"class":{"id":"class","name":"Modo clase","icon":"🏫","minPlayers":1,"maxPlayers":40,"on":true}},
    "questionCounts": [5,7,10,15,20],
    "secondsOptions": [10,15,20,25,30],
    "teamCounts": [2,3,4],
    "paces": ["auto","manual"],
    "powerups": ["fifty","double","freeze"],
    "codeLength": 5,
    "guestName": {"min":2,"max":16}
  },
  "packs": [
    {"id":"mates","name":"Planeta Númerix","subject":"Matemáticas","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","custom":false},
    {"id":"lengua","name":"Planeta Letralia","subject":"Lengua castellana","emoji":"📚","colors":["#FF9ECD","#F0569A","#FFE66D"],"style":"stripes","custom":false},
    {"id":"naturaleza","name":"Planeta Vivaria","subject":"Ciencias de la naturaleza","emoji":"🌿","colors":["#80ED99","#38A169","#56CFE1"],"style":"continents","custom":false},
    {"id":"cultura","name":"Planeta Curiosix","subject":"Cultura general","emoji":"💡","colors":["#FFD166","#FF9F1C","#EF476F"],"style":"spots","custom":false}
  ],
  "customPacks": [],
  "classPacks": []
}
```

`available` es `false` si el módulo de tiempo real no está cargado. `room` e `inQueue` reflejan el
estado actual (igual que `session`). `packs` y `customPacks` (paquetes de profe, con `custom: true` y `mine` si son suyos) son lo que este jugador puede elegir
como anfitrión de una sala privada. `isTeacher`: cuenta de profe (§17.2). `canClass`: puede crear clases
(`isTeacher` y permiso distinto de `off`). `classPacks`: con cuenta de profe, **todos** los planetas del juego
para el modo clase, cada uno con `owned` (si es suyo de verdad, no solo abierto por ser profe; da igual para la clase); sin ella, `[]`.
`packs` y `classPacks` no llevan los planetas apagados por el profe (§22), y `options.modes.<id>.on` dice si el modo está encendido
(`canQuick` y `canRooms` siguen siendo solo el permiso del control parental):

```json
"classPacks": [{"id":"mates","name":"Planeta Númerix","subject":"Matemáticas","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","custom":false,"owned":true},{"id":"animales","name":"Planeta Fauna","subject":"Mundo animal","emoji":"🦁","colors":["#FFB86B","#E07A1F","#7CF5C4"],"style":"spots","custom":false,"owned":false}]
```
 `trophies.progress` va de 0 a 1 hacia la siguiente liga (`nextLeague.missing` =
trofeos que faltan; `nextLeague: null` en la liga más alta).

**`GET /api/online/rooms/:code`** (sin sesión; para la pantalla «unirse» antes de conectar).
Límite: 60 por minuto e IP.

```json
{"room":{"code":"344GX","mode":"class","phase":"lobby","title":"Repaso del martes","hostName":"ProfeMarta","players":0,"maxPlayers":40,"guestsAllowed":true,"joinable":true,"reason":null}}
{"error":{"code":"not_found","message":"No hay ninguna sala con ese código. Revisa que esté bien escrito."}}
```

`joinable: false` lleva `reason`: `full`, `in_progress` (sala privada ya empezada), `finished` o
`locked` (el anfitrión ha cerrado la entrada con `host_lock`). La respuesta es la misma para todos:
quien ya tenía sitio en la sala puede volver igualmente (por WebSocket con su identidad, o el
invitado que la perdió, escribiendo su mismo nombre), así que conviene comprobarlo antes de rendirse.
`guestsAllowed` solo es `true` en el modo clase. Las batallas rápidas no se pueden consultar (404).
Errores: `validation` (400) si el código no tiene el formato, `not_found` (404), `rate_limited` (429).

**`GET /api/online/history?limit=20&before=<id>`** (con sesión). Partidas online del jugador, de
la más reciente a la más antigua (`limit` 1-50; `nextBefore` para la página siguiente o `null`):

```json
{"matches":[{"id":3,"mode":"quick","roomCode":"U8XAY","packIds":["mates","lengua","naturaleza","cultura"],"difficulty":2,"questionCount":7,"playerCount":2,"startedAt":"2026-12-20T17:06:32.231Z","finishedAt":"2026-12-20T17:08:46.977Z","ended":"completed","place":1,"score":1067,"correct":7,"team":null,"trophiesDelta":25,"won":true,"ranking":[{"place":1,"name":"DaniQuasar","userId":6,"isGuest":false,"team":null,"score":1067,"correctCount":7,"left":false},{"place":2,"name":"EvaNova","userId":7,"isGuest":false,"team":null,"score":0,"correctCount":0,"left":false}]}],"nextBefore":null}
```

`ended` puede ser además `abandoned` (batalla rápida de la que se fueron todos). `trophiesDelta`
es 0 fuera de la batalla rápida. En las partidas del **modo clase**, los invitados (alumnos sin
cuenta) aparecen en `ranking[]` con `name: "Invitado"` (`isGuest: true`): su nombre solo se guarda en
el informe del profesor (§20.2.15), que se borra con él. Las partidas guardadas cuando aún había
bots pueden traer líneas antiguas con `userId: null` y un nombre terminado en ` 🤖`: son datos viejos
y se pintan como cualquier otra línea sin cuenta.

**`GET /api/online/presence`** (con sesión): `{ "friends": [{ "id", "status" }] }` (§20.2.10).

#### 20.2.15 REST: informes del modo clase (`/api/class-reports`)

Solo para su autor (el profesor que creó la sala); cualquier otro recibe 404. Sin sesión, 401. Si la
cuenta deja de ser de profe (§17.2), sus informes se conservan y los sigue viendo.
Se guardan los 200 últimos de cada profesor. Es el **único** sitio donde se guardan los nombres de
los invitados: el historial de partidas (`online_matches`) los guarda como «Invitado». Borrar un
informe (o la cuenta del profesor) borra esos nombres; al borrar la cuenta también desaparece el
título de sus clases y las partidas de clase en las que no jugó nadie con cuenta.

**`GET /api/class-reports?limit=20&before=<id>`**:

```json
{"reports":[{"id":1,"title":"Repaso del martes","roomCode":"344GX","packIds":["mates","lengua","naturaleza","cultura"],"playerCount":3,"questionCount":3,"avgCorrectPct":22.2,"createdAt":"2026-12-20T17:06:24.171Z"}],"total":1,"nextBefore":null}
```

**`GET /api/class-reports/:id`**:

```json
{
  "report": {
    "id": 1,
    "title": "Repaso del martes",
    "roomCode": "344GX",
    "createdAt": "2026-12-20T17:06:24.171Z",
    "startedAt": "2026-12-20T17:06:19.853Z",
    "finishedAt": "2026-12-20T17:06:24.171Z",
    "durationMs": 4318,
    "ended": "ended_by_host",
    "difficulty": 2,
    "seconds": 10,
    "pace": "manual",
    "packs": [
      {"id":"mates","name":"Planeta Númerix"},
      {"id":"lengua","name":"Planeta Letralia"},
      {"id":"naturaleza","name":"Planeta Vivaria"},
      {"id":"cultura","name":"Planeta Curiosix"}
    ],
    "summary": {
      "players": 3,
      "questions": 3,
      "avgCorrectPct": 22.2,
      "avgScore": 150
    },
    "players": [
      {"place":1,"name":"Marcos","isGuest":true,"userId":null,"level":null,"team":2,"score":225,"correct":1,"answered":1,"total":3,"correctPct":33.3,"avgMs":1,"left":false},
      {"place":2,"name":"Lucía","isGuest":true,"userId":null,"level":null,"team":1,"score":225,"correct":1,"answered":3,"total":3,"correctPct":33.3,"avgMs":1,"left":false},
      {"place":3,"name":"NoaEstrella","isGuest":false,"userId":5,"level":1,"team":1,"score":0,"correct":0,"answered":2,"total":3,"correctPct":0,"avgMs":1,"left":false}
    ],
    "questions": [
      {"index":0,"id":"mates-2-019","packId":"mates","d":2,"t":"multiple","q":"¿Cuánto es 9 × 9?","options":["89","72","81","99"],"correctAnswer":2,"answers":3,"correct":1,"noAnswer":0,"correctPct":33.3,"distribution":[2,0,1,0],"avgMs":1,"skipped":false},
      {"index":1,"id":"lengua-2-019","packId":"lengua","d":2,"t":"truefalse","q":"La «h» de «hola» se escribe, pero no se pronuncia.","options":null,"correctAnswer":true,"answers":1,"correct":1,"noAnswer":2,"correctPct":33.3,"distribution":{"true":1,"false":0},"avgMs":1,"skipped":false},
      {"index":2,"id":"mates-2-005","packId":"mates","d":2,"t":"truefalse","q":"3 × 7 da el mismo resultado que 7 × 3.","options":null,"correctAnswer":true,"answers":0,"correct":0,"noAnswer":3,"correctPct":0,"distribution":{"true":0,"false":0},"avgMs":null,"skipped":true},
      {"index":3,"id":"cultura-2-016","packId":"cultura","d":2,"t":"multiple","q":"¿De qué país fue reina Cleopatra?","options":["India","México","Egipto","China"],"correctAnswer":2,"answers":2,"correct":0,"noAnswer":1,"correctPct":0,"distribution":[2,0,0,0],"avgMs":0,"skipped":false}
    ],
    "teams": [
      {"id":1,"name":"Equipo Cometa","score":113,"place":2,"members":2},
      {"id":2,"name":"Equipo Nebulosa","score":225,"place":1,"members":1}
    ]
  }
}
```

- `players[]` (por alumno): `place, name, isGuest, userId, level, team, score, correct` (aciertos),
  `answered` (respondidas), `total` (preguntas jugadas), `correctPct`, `avgMs` (tiempo medio de
  respuesta), `left`. `level` es el nivel del alumno **al acabar la clase** (`null` en los invitados), para su
  insignia de rango; los informes guardados antes del Camino de niveles no lo llevan: sin insignia. No sale en el CSV.
- `questions[]` (por pregunta): texto, `options`, `image` y `optionImages` (§0.4) tal como se mostraron, `sound` y, si lleva, `say` (§0.6; en el CSV, detrás del
  enunciado: `Escucha al animal. ¿Cómo se llama en inglés? (se oye: «Una vaca que muge»)`), `correctAnswer` (índice,
  booleano o lo de abajo), `answers`, `correct`, `noAnswer`, `correctPct`, `distribution` (array por opción, o
  `{ "true", "false" }`), `avgMs`, `skipped` (saltada con `host_skip` o cortada por `host_end`; no puntúa).
- En unir, ordenar y escribir, las tarjetas van en su **orden bueno**, no en el que se sirvieron: `left[i]` con `right[i]`, o `items` ya ordenadas
  (`correctAnswer`: `[0,1,2…]`). `distribution`: aciertos por pareja, aciertos por puesto o, en `write`, `[{ "text", "count" }]` con las 6
  equivocadas más repetidas (`"(texto oculto)"` si no pasan el filtro de los apodos). `write` lleva además `kind`, `unit` y `ok` (lo que también valía).
  `answerText(pregunta, pregunta.correctAnswer)` (`shared/formats.js`) da la respuesta en palabras, también en los tipos de siempre.

  ```json
  {"index":9,"id":"animales-1-221","packId":"animales","d":1,"t":"write","q":"¿Qué animal hace «guau»? Escríbelo","options":null,"kind":"text","unit":null,"maxLength":30,"ok":["perrito"],"correctAnswer":"perro","distribution":[{"text":"gato","count":1},{"text":"perrro","count":1}],"answers":3,"correct":1,"noAnswer":0,"correctPct":33.3,"avgMs":2,"skipped":false,"image":null,"optionImages":null}
  ```

- En las de tocar el mapa (§0.7): `map`, `correctAnswer` (lista de números), `names` (número → nombre) y
  `distribution`: `{ "kind": "zones", "zones": [{ "n": 8, "name": "Aragón", "count": 14, "right": true }], "none": 1 }`, de la más tocada a la menos. En el CSV, las seis primeras.
- En las de poner el reloj y pagar (§0.8): `hands`, `correctAnswer`, `solution` y `distribution` (`{ "kind": "hands", … }`, §20.2.9), ya con sus textos. En el CSV, las seis primeras: «Fallo: Las cuatro y veinticinco».

- `summary`: `players`, `questions` (jugadas), `avgCorrectPct`, `avgScore`. `teams`: `null` o la
  clasificación por equipos.
- Alumnos que **se van** en plena partida siguen en el informe con `left: true` y sus respuestas.
  Un alumno **sacado** por el profesor (`room_kick`) desaparece del todo: no sale en `players[]` y
  sus respuestas se descuentan de `answers`, `correct`, `noAnswer`, `distribution` y `avgMs` de las
  preguntas ya corregidas. Así, en cada pregunta, `answers + noAnswer` = alumnos del informe que la
  jugaron.

**`GET /api/class-reports/:id/csv?section=all|students|questions`**: descarga
(`Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="informe-clase-<código>-<id>.csv"`).
UTF-8 con BOM, separador `;` y decimales con coma (se abre bien en Excel/LibreOffice en español).
Contenido real (`section=all`: alumnos, línea en blanco, preguntas):

```
Puesto;Alumno;Tipo;Equipo;Aciertos;Respondidas;Preguntas;% de acierto;Puntos;Tiempo medio (s)
1;Marcos;Invitado;Equipo Nebulosa;1;1;3;33;225;0,0
2;Lucía;Invitado;Equipo Cometa;1;3;3;33;225;0,0
3;NoaEstrella;Cuenta;Equipo Cometa;0;2;3;0;0;0,0

N.º;Pregunta;Respuesta correcta;% de acierto;Aciertos;Respuestas;Sin responder;Tiempo medio (s);Opción A;Votos A;Opción B;Votos B;Opción C;Votos C;Opción D;Votos D
1;¿Cuánto es 9 × 9?;81;33;1;3;0;0,0;89;2;72;0;81;1;99;0
2;La «h» de «hola» se escribe, pero no se pronuncia.;Verdadero;33;1;1;2;0,0;Verdadero;1;Falso;0
3;3 × 7 da el mismo resultado que 7 × 3.;Verdadero;Saltada;0;0;3;;Verdadero;0;Falso;0
4;¿De qué país fue reina Cleopatra?;Egipto;0;0;2;1;0,0;India;2;México;0;Egipto;0;China;0
```

**El informe de un torneo de clase** (§26) lleva `kind: "tournament"`: `players[]` va por orden alfabético, con `place: null` y con `lights` y `duels` en lugar de puntos. En su CSV,
«Puesto» y «Puntos» se cambian por «Aciertos» y «Luces», y «Tiempo medio» va vacío. Los de una clase de preguntas no cambian.

Con preguntas de ordenar o escribir puede haber hasta seis pares de columnas (`Opción F;Votos F`): cada pareja (`Gallina → Huevos`) o puesto (`1.º 12`)
con sus aciertos, o cada respuesta equivocada (`Fallo: perro`) con las veces que salió.

**`DELETE /api/class-reports/:id`** → `{"ok":true}`.

Errores: `unauthorized` (401), `not_found` (404: no existe o no es tuyo), `validation` (400: `id`
o `section` no válidos).

#### 20.2.16 Tiempos y pruebas

Tiempos por defecto (`DEFAULT_TIMINGS` en `server/realtime/lib/timings.js`): `countdownMs` 3000,
`quickCountdownMs` 5000, `revealMs` 6000, `scoreboardMs` 4000, `answerGraceMs` 500, `freezeMs` 10000,
`matchmakingWaitMs` 6000 (Batalla rápida: espera por si llegan más cuando ya hay 2-3 en la cola), `reconnectGraceMs` 45000, `disconnectHoldMs` 6000, `classHostGraceMs`
180000, `inviteTtlMs` 60000, `lobbyIdleMs` 30 min, `pausedIdleMs` 3 h (clase en pausa, desde que se
pausó), `finishedLingerMs` 10 min, `quickLingerMs` 90 s, `restartWaitMs` 30000, `restartClassGraceMs` 180000 y `restartAnswerMs`
10000 (§20.2.18).

Para probar más deprisa:

- Variable de entorno `ONLINE_TIME_SCALE` (p. ej. `0.2` = cinco veces más rápido) al arrancar.
- En tests: `srv.services.online.setTimings({ secondMs: 40, revealMs: 60 })` o `{ scale: 0.01 }`
  (ver `tests/rt-kit.js`: `startOnlineServer`, `waitRoom`, `waitPhase`, `playMatch`, `assertNoLeaks`).
- `srv.services.online.stats()` → `{ rooms, byMode, players, seats, queue, invites, timers }`.

#### 20.2.17 Guía rápida para el cliente

1. Pantalla Online: `GET /api/online` (permisos, trofeos, sala a medias) y abre el WebSocket.
   Tras `hello`: `session_get`. Si `session.room` no es `null`, hay partida a medias: si
   `here` es `false` envía `room_resume`; pinta la instantánea que llegue.
2. Guarda la última instantánea `room` y repinta la pantalla según `room.phase`. No lleves la
   cuenta de puntos ni de turnos en el cliente.
3. Relojes: `desfase = now - Date.now()` de cada mensaje (o `ping`/`pong`); cuenta atrás hasta
   `room.phaseEndsAt`, y en `question` hasta `you.deadline`. Si `phaseEndsAt` es `null`, no hay reloj.
   En pausa (`room.paused`) para los relojes.
4. Al contestar, bloquea las opciones y espera `answer_ack`; el acierto se sabe en `reveal`
   (`round.reveal.correctAnswer` y tu línea en `round.reveal.results`).
5. Al llegar `room_left`, `room_closed` o `kicked`, vuelve al menú de Online.
6. Si el WebSocket se cierra en plena partida, reconecta (con espera creciente) y espera
   `session` + `room`: el servidor te devuelve tu sitio durante 45 s.
7. Invitados del modo clase: `GET /api/online/rooms/:code` para validar el código, conecta con
   `/ws?guest=1` (o `?guest=<token>` si ya tenías uno), y `room_join` con `code` y `name`.

#### 20.2.18 El juego se actualiza con salas abiertas

Contrato en [`docs/AULA.md`](AULA.md) §4; código en `server/realtime/lib/restart.js`. Al apagarse ordenadamente, el servidor guarda cada
sala y al arrancar la recupera: mismo código, mismos asientos (cuentas e invitados), misma pregunta con las opciones en el mismo orden,
mismos puntos. No hay que recargar ni volver a entrar.

**1. El aviso.** Lo reciben todos los conectados justo antes del cierre 1001. **No** llegan `room_closed` ni `room_left`: nadie ha salido.

```json
{"t":"server_restarting","now":1798029098409,"code":"YEJ3H","queue":false}
{"t":"server_restarting","now":1798029098409,"code":null,"queue":true}
```

| Campo | Significado |
|---|---|
| `code` | la sala que te espera, o `null` si esta conexión no llevaba ninguna |
| `queue` | `true` si estabas buscando rival en Batalla rápida: volverás a la cola solo |

Lo que se mande en ese momento recibe `{"t":"error","code":"server_restarting","message":"El juego se está actualizando. Volvemos enseguida.",…}`
y no cuenta. Mientras el servidor no vuelve, los intentos de conectar fallan: sigue con la espera creciente de siempre.

**2. La vuelta.** Al reconectar con la misma identidad llegan solos, como en cualquier reconexión, `hello`, `session` y `room`:

```json
{"t":"session","now":1798029098793,"onlinePermission":null,"canQuick":false,"canRooms":true,"canClass":false,"room":{"code":"YEJ3H","mode":"class","phase":"question","role":"player","here":true},"queue":null,"invites":[]}
```

Una partida en juego vuelve **en pausa**, en la misma fase. Fragmento de la instantánea de una clase cuando han vuelto el profesor y uno de
sus dos alumnos:

```json
"phase": "question", "paused": true, "pausedReason": "server_restarted", "pauseRemainingMs": 10020, "restart": {"at":1798029098792,"until":1798029278792,"resumesAt":null,"expected":2,"back":1}
```

y la de una batalla rápida (o una sala privada en juego) con uno de los dos:

```json
"paused": true, "pausedReason": "server_restarted", "restart": {"at":1798029098792,"until":1798029143792,"resumesAt":1798029128792,"expected":2,"back":1}
```

| `room.restart` | Significado |
|---|---|
| `at` | cuándo ha vuelto el juego (ms) |
| `until` | hasta cuándo se guarda el sitio a quien falta: 3 min en una clase, 45 s en las demás. Después sale como si se le hubiera acabado el tiempo para reconectar |
| `resumesAt` | privada y batalla en juego: a esta hora la partida sigue con los que hayan vuelto. `null` si no sigue sola (clase) o no hay partida en marcha |
| `expected`, `back` | cuántos **jugadores** estaban conectados al apagarse y cuántos de ellos han vuelto (sin contar al profesor ni a quien ya ha salido de la sala) |

Cuando deja de hacer falta esperar, `restart` vuelve a `null`. En las salas en espera o terminadas `restart` también sale, pero sin pausa: se puede
usar la sala con normalidad.

**3. Seguir.**

- **Clase**: solo cuando el profesor manda `host_resume` (o `host_skip`, `host_end`), aunque hayan vuelto todos. Vale también si la pausa la
  había puesto él o si estaba caído. Los que falten pueden volver después, hasta `until`.
- **Privada y batalla rápida**: solas, cuando han vuelto todos los que estaban o a los 30 s (`resumesAt`) con los que haya; si a esa hora no
  hay nadie, en cuanto llegue el primero. No hay botón.
- **Pregunta abierta**: las respuestas dadas valen, con su tiempo. Los demás tienen al menos 10 s desde que sigue (`you.deadline`), pero para los
  puntos por rapidez cuenta también lo que ya había pasado. A quien aún no ha vuelto se le esperan esos 10 s.
- **En pausa, el reloj** es el de siempre: `you.deadline - pausedAt` (con `pausedAt` de antes de apagarse). No compares esas horas con `now`.

**4. Quien no vuelve** sale con las reglas de siempre, pero en Batalla rápida **no pierde trofeos** (si la partida acaba antes de que se le
termine el tiempo y le toca ganarlos, los gana). Si no vuelve el profesor en 3 minutos y ya se
había jugado algo, la partida termina con `ended: "host_left"`, su informe y los premios. Si no vuelve nadie a una privada o a una batalla, se
apunta lo jugado con esas mismas reglas.

Con todos los invitados fuera a la vez, alguien puede sentarse antes en el sitio de otro poniendo su nombre (§20.2.11). Si después llega el
dueño con su token, el sitio y los puntos son suyos y el otro recibe `room_left` con `replaced`.

**5. Cola de Batalla rápida.** Al reconectar (hasta 45 s después de volver el juego) entra sola, sin perder su turno. Si la cuenta tiene más de
una pestaña, entra la primera que vuelva: la que estaba buscando manda `queue_join` para quedarse con el sitio:

```json
{"t":"queue","now":1798029098799,"status":"waiting","since":1798029098407,"startsAt":null,"fillAt":null,"waiting":1}
```

Si ya no puede, `status: "left"` con `reason` `not_allowed` o `mode_off`.

**6. Salas que no siguen**: guardadas hace más de 15 minutos, o que no se han podido leer. Terminan como si se cerraran (una clase con algo jugado
guarda su informe y sus premios). A quien estaba dentro, si vuelve en 3 minutos, le llega
`{"t":"room_closed","code":"YEJ3H","reason":"server_closing"}` nada más conectar.

Lo que haya cambiado entre tanto se aplica al volver: una cuenta borrada o sin permiso online ya no está en la sala, y las salas en espera
pierden los planetas apagados o borrados (o se cierran con `mode_off`). Lo que ya se estaba jugando termina con sus preguntas. Las invitaciones
(duran 1 minuto) y los emotes ya mandados no se guardan; de quién no quiere verlos cada cual, sí.

**Para la pantalla**:

- No cierres ni cambies de ruta con `server_restarting` ni con el cierre 1001. `code` dice si hay sala que conservar en pantalla.
- Si al volver llega un `session` con `room.here: false` en la pestaña que enseñaba la sala (hay otra abierta y ha llegado antes), manda `room_resume`.
- Una pestaña con el cliente anterior no conoce `server_restarting` ni `restart` y sigue jugando igual: ve la pausa normal, y el profesor, su
  botón de seguir.

---

## 21. Mis clases (`/api/groups`)

<!-- área: extras -->

Grupos permanentes del profe, con **deberes** y **seguimiento** (no confundir con el «modo clase», la partida en directo de
§20.2.8). Las reglas completas y la forma de cada objeto están en [`docs/CLASES.md`](CLASES.md) (§1 y §4); aquí, las rutas con
ejemplos reales. Código: `server/services/groups.js`, `homework.js`, `groupProgress.js`, `groups/` y la migración `430_groups`.

Todas necesitan sesión. Las del profe exigen **cuenta de profe en cada petición** (`403 teacher_required`), y una clase o unos
deberes de otro profe «no existen» (`404 not_found`). Hacer cambios tiene un límite de 120 peticiones por minuto y cuenta.

| Método y ruta | Quién | Para qué |
|---|---|---|
| `GET /api/groups` | profe | sus clases, los límites (`GROUPS` de `shared/constants.js`) y `messageAlerts`: `{ [groupId]: { n, help, waiting } }`, los mensajes sin ver, cuántos parecen pedir ayuda y cuántos alumnos esperan el visto bueno |
| `POST /api/groups` | profe | crear `{ name, grade?, color? }` |
| `GET /api/groups/:id` | profe | la clase, sus alumnos y sus deberes |
| `PATCH /api/groups/:id` | profe | `{ name?, grade?, color?, joinOpen? }` |
| `POST /api/groups/:id/code` | profe | código nuevo (el anterior deja de valer) |
| `DELETE /api/groups/:id` | profe | borrar la clase con sus deberes e intentos |
| `PATCH` · `DELETE /api/groups/:id/members/:userId` | profe | `{ alias }` («nombre en clase») · quitar de la clase |
| `POST /api/groups/:id/approvals` · `GET /api/groups/waiting` | profe | `{ userIds }`: el visto bueno para escribir mensajes con sus palabras · quién lo espera en sus clases (docs/CRUCIGRAMAS.md §12.4) |
| `GET /api/groups/:id/members/:userId?days=` | profe | ficha de un alumno |
| `DELETE /api/groups/:id/members/:userId/royale` | profe | pone a cero su partida de Operation Royale → `{ hecho }`; `404` si no es de esa clase (docs/ROYALE.md §4) |
| `GET /api/groups/:id/calc` · `/calc/:userId` `?days=7\|30\|all` | profe | «Cálculo mental», lo que se contesta en los Clásicos con cálculo (§27) |
| `GET /api/groups/:id/progress?days=7\|30\|all` (y `/progress/csv`) | profe | seguimiento (por defecto, 30 días) |
| `POST /api/groups/homework/preview` | profe | proponer preguntas (no guarda nada) |
| `POST /api/groups/homework` | profe | mandar deberes a una o varias clases |
| `GET` · `PATCH` · `DELETE /api/groups/homework/:id` (y `/csv`) | profe | informe · `{ title?, dueDay?, repeatable?, closed? }` · borrar |
| `GET /api/groups/mine` | alumno | sus clases y sus deberes |
| `GET /api/groups/join/:code` | alumno | qué clase es, antes de entrar |
| `POST /api/groups/join` | alumno | entrar `{ code }` |
| `DELETE /api/groups/mine/:id` | alumno | salirse |

Hacer los deberes es una partida individual del modo `homework` (§21.3).

**Deberes nuevos** (`/api/assignments`, modo de partida `assignment`): las 49 rutas, con sus formas, están en [`docs/DEBERES.md`](DEBERES.md) §7, y un
ejemplo de cada una en `tests/fixtures/deberes-api.json`. Estas de aquí siguen para los deberes ya mandados y para las pestañas que se
quedaron abiertas con la versión anterior. Los dos salen juntos en `GET /api/assignments/mine` y en la insignia `homeworkPending`.

### 21.1 Clases y alumnos

```json
// POST /api/groups  {"name":"3.º B","grade":3}
{"group":{"id":1,"name":"3.º B","grade":3,"color":"#4F8CFF","code":"LDPAPG","joinOpen":true,"createdAt":"2026-12-21T21:29:03.218Z","memberCount":0,"homeworkOpen":0}}
// GET /api/groups/join/LDPAPG   (alumno; vale en minúsculas y con espacios o guiones)
{"group":{"name":"3.º B","color":"#4F8CFF","teacher":"ProfeLuna","grade":3},"alreadyMember":false}
// POST /api/groups/join  {"code":"LDPAPG"}
{"group":{"id":1,"name":"3.º B","color":"#4F8CFF","teacher":"ProfeLuna","grade":3,"joinedAt":"2026-12-21T21:29:03.227Z","waiting":false}}
// GET /api/groups/1 → { group, members, homework }; uno de `members`:
{"userId":2,"username":"Cometa7","alias":"Ana 4","avatar":"lumi","frame":"basico","grade":3,"level":1,"joinedAt":"2026-12-21T21:29:03.227Z","approved":false,"lastPlayedDay":"2026-12-21","week":{"answers":5,"correct":5,"accuracy":100},"homework":{"done":1,"total":1}}
```

Al alumno nunca le llegan el código, su «nombre en clase» ni nada de sus compañeros.

| HTTP | `code` | `details.reason` | Cuándo |
|---|---|---|---|
| 400 | `validation` | — (`field`) | dato que falta o no vale; código sin 6 caracteres (`field: "code"`) |
| 403 | `teacher_required` | — | ruta de profe con una cuenta que no lo es |
| 403 | `locked` | `join_closed` | el profe ha cerrado la entrada |
| 404 | `not_found` | — | código, clase o alumno que no existen, o clase de otro profe |
| 409 | `conflict` | `already_member`, `group_full`, `too_many_groups`, `teacher_account` | al unirse |
| 409 | `conflict` | `max_groups`, `max_homework` | topes del profe (12 clases, 200 deberes por clase) |
| 429 | `rate_limited` | — | 10 códigos **inexistentes** en 10 minutos por cuenta (300 por IP); los que existen no gastan |

### 21.2 Deberes del profe

```json
// POST /api/groups/homework/preview  {"packIds":["mates"],"difficulty":2,"count":5}        (questions recortado a 1 de 5)
{"questions":[{"id":"mates-2-072","packId":"mates","packName":"Planeta Númerix","d":2,"t":"multiple","q":"Laura lee 15 páginas cada día. ¿Cuántas páginas lee en 6 días?","o":["21","80","75","90"],"a":3,"x":"15 × 6 = 90. Por partes: 10 × 6 = 60 y 5 × 6 = 30. Juntas, 90."}],"available":100}
// POST /api/groups/homework  {"groupIds":[1],"title":"Repaso de tablas","packIds":["mates"],"difficulty":2,"questionIds":["mates-2-072", …],"dueDay":"2026-12-24"}
{"homework":[{"id":1,"groupId":1,"title":"Repaso de tablas","packIds":["mates"],"packs":[{"id":"mates","name":"Planeta Númerix","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","custom":false}],"difficulty":2,"questionCount":5,"dueDay":"2026-12-24","repeatable":true,"closed":false,"overdue":false,"createdAt":"2026-12-21T21:29:03.242Z","memberCount":1,"doneCount":0,"openCount":0,"avgBestPct":null}]}
// GET /api/groups/homework/1 → { homework, group, results, questions }; uno de cada:
{"userId":2,"username":"Cometa7","alias":"Ana 4","avatar":"lumi","status":"done","attempts":1,"firstPct":100,"bestPct":100,"correct":5,"total":5,"answered":5,"late":false,"finishedAt":"2026-12-21T21:29:03.276Z"}
{"id":"mates-2-072","packId":"mates","packName":"Planeta Númerix","d":2,"t":"multiple","q":"Laura lee 15 páginas cada día. ¿Cuántas páginas lee en 6 días?","o":["21","80","75","90"],"a":3,"x":"15 × 6 = 90. Por partes: 10 × 6 = 60 y 5 × 6 = 30. Juntas, 90.","answers":1,"correct":1,"correctPct":100,"distribution":[0,0,0,1]}
```

- Para **cambiar una pregunta** en la vista previa: manda la lista entera en `keepIds` con `null` en su hueco, y las que ya no
  quieras ver en `excludeIds`. Las demás no se mueven.
- `409 not_enough_questions` (`details.available`) si no hay bastantes. Al mandar, si una pregunta ha dejado de valer (un paquete
  propio que se ha editado), `400 validation` con `field: "questionIds"`, `reason: "stale_questions"` e `ids`.
- Las preguntas de la vista previa y del detalle llevan `image` y `optionImages` (§0.4), en el orden de `o`.
- **Con sonido** (§0.6): solo se proponen con `"withSounds": true` en la vista previa (la casilla «Con preguntas de sonido»; por defecto, no). Una lista nueva trae
  todas las que caben, 2 de cada 10; si solo hay paquetes de profe, sin tope. Al cambiar una suelta (`keepIds`) sale cualquiera, dentro del tope. Llevan `sound` y siempre `say`; las que no, `"sound": null`. En el CSV, `say` va detrás del enunciado.

  ```json
  {"id":"ingles-1-302","packId":"ingles","packName":"Planet English","d":1,"t":"multiple","q":"Escucha al animal. ¿Cómo se llama en inglés?","o":["Horse","Cow","Sheep","Pig"],"image":null,"optionImages":null,"a":1,"x":"Es una vaca: «cow». En inglés dice «moo».","sound":{"src":"/snd/q/30fd204f64b836debd41.mp3","ms":4000},"say":"Una vaca que muge"}
  ```

  Los deberes llevan `withSounds: true|false` (tiene alguna), en las listas del profe y en `GET /api/groups/mine`: avisa al alumno de que va a necesitar oír.
  Si faltan preguntas y con las de sonido habría más, `not_enough_questions` trae `details.soundQuestions` (cuántas) y lo dice en el mensaje. Si otro profe las
  apaga antes de mandar, `stale_questions` con «Las preguntas con sonido se han apagado en el Panel del profe. Cambia las que hay por otras.»
- Para hacerlos (§21.3) basta con que la pestaña sepa (`sounds` 0 o 1): las eligió el profe, así que salen aunque el alumno las tenga apagadas, y no hay «Ahora no puedo oír».
- `distribution` cuenta los votos por opción **original** (o `{ "true": n, "false": n }`), del primer intento de cada alumno.
- **Unir, ordenar y escribir** (§0.5): manda `"formats": 1` en la vista previa; sin él solo propone de las de siempre. Llevan `o: null` y sus campos
  (`left`/`right`, `items`/`ends`, `kind`/`unit`/`maxLength` y `ok`) en el orden **bueno**, y `a` con la forma de siempre: `[0,1,2,3]` o el texto.
  `distribution` es: `match`, aciertos por pareja `[2,1,2,0]`; `order`, aciertos por puesto; `write`, las 6 equivocadas más repetidas
  `[{ "text": "camon", "count": 3 }]` (lo que no pasa el filtro de palabras sale como «(texto oculto)»). En el CSV van en las mismas columnas de opciones.
- **Tocar el mapa** (§0.7): solo se proponen con `"formats": 2`. Llevan `o: null`, `map`, `a` y `correct` (los números de las zonas que valen) y `names`
  (sus nombres). `distribution`, como en los informes de clase (§20.2.15).
- **Poner el reloj y pagar** (§0.8): solo se proponen con `"formats": 3`. Llevan `o: null`, `hands`, `a` (la buena, con la forma de una respuesta) y `solution`. `distribution`, igual que en los informes.
- Al mandarlos llega por WebSocket a los alumnos de la clase que estén conectados:
  `{"t":"homework_new","homeworkId":1,"title":"Repaso de tablas","groupName":"3.º B"}`.

### 21.3 Hacer los deberes (alumno)

`GET /api/groups/mine` → `{ groups, homework, pending }`; `pending` es también `notices.homeworkPending` en `GET /api/me` (§3).

```json
// POST /api/games  {"mode":"homework","homeworkId":1} → partida normal (§10) con:
"homework":{"id":1,"title":"Repaso de tablas","groupName":"3.º B","attempt":1,"answeredBefore":0,"totalQuestions":5,"rewarded":true,"packs":[…]}
// …y al terminar (o al dejarlos a medias) en `summary`:
"homework":{"id":1,"title":"Repaso de tablas","attempt":1,"finished":true,"rewarded":true,"answered":5,"correct":5,"total":5,"pct":100,"bestPct":100,"late":false,"bonusCoins":30,"repeatable":true}
```

- Cada respuesta se guarda en el **intento** en la misma transacción que la jugada. Para dejarlos a medias:
  `POST /api/games/current/abandon`. La siguiente partida trae solo las preguntas que faltan (`game.total`).
- **Premios** (primer intento): monedas y XP por acierto al cerrar **cada tramo**, también si se deja a medias o caduca
  (`rewards` los trae aunque `summary.abandoned` sea `true`). Al terminar, `earnings.homeworkCoins` (30, como mucho en 3
  deberes al día), los puntos semanales y una sola entrada en el historial con los datos del intento entero. Todo, dentro del tope diario
  de monedas. Repetir (`rewarded: false`) no da nada ni mueve misiones, logros o contadores; sí cuenta en
  `GET /api/stats` y en el repaso.
- Si el profe los cierra o los borra, o el alumno sale de la clase, la partida **en marcha** se termina con normalidad.

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` (`field: "homeworkId"`) | falta `homeworkId` |
| 404 | `not_found` | no son de una clase suya (o ya no existen) |
| 409 | `homework_closed` | el profe los ha cerrado |
| 409 | `homework_done` | ya hechos, y no se pueden repetir |
| 409 | `homework_gone` | las preguntas que quedan llevaban un sonido que ya no existe. Si queda alguna que se pueda hacer, la partida va sin las otras |
| 409 | `game_in_progress` | hay otra partida en marcha (`details.homeworkId` si es de deberes) |

### 21.4 Seguimiento

```json
// GET /api/groups/1/progress?days=7
{"days":7,"from":"2026-12-15","totals":{"answers":5,"correct":5,"accuracy":100,"activeStudents":1,"memberCount":1},
 "topics":[{"packId":"mates","name":"Planeta Númerix","subject":"Matemáticas","custom":false,"answers":5,"correct":5,"accuracy":100,"students":1,"enough":true}],
 "students":[{"userId":2,"username":"Cometa7","alias":"Ana 4","avatar":"lumi","level":1,"answers":5,"correct":5,"accuracy":100,"homeworkDone":1,"homeworkTotal":1,"topics":{"mates":{"answers":5,"correct":5,"accuracy":100}}}]}
```

`students[].level` es el nivel del alumno ahora (el mismo que en `members[].level` de `GET /api/groups/:id`), para su insignia de rango; no sale en el CSV.

Cuenta todo lo que juega el alumno en cualquier modo, **desde el día en que entró en la clase** (ese día incluido). Los paquetes
de profe entran como un tema más: `{ packId: "custom:2", name, subject: "", custom: true, emoji, colors, style, … }` (los planetas llevan `custom: false`); en el
CSV su asignatura es «Paquete del profe». Al borrar el paquete, el tema desaparece. En la ficha del alumno, `hardest`
(`{ id, packId, packName, t, q, a, answer, image, optionImages, sound, say?, wrongCount }`; `a` = respuesta correcta en el orden original, el de `optionImages`) (y los campos de §0.5) trae preguntas de planetas y de los
paquetes **de quien la mira**: las de los paquetes de otro profe no se enseñan. Los CSV llevan «;», BOM y las mismas defensas que los informes del modo clase (§20.2.15).

---

## 22. Panel del profe (`/api/teacher`)

<!-- área: extras -->

Interruptores que valen para **todo el juego** (no por clase) y que comparten todos los profes. Las reglas completas están en
[`docs/CONTROL.md`](CONTROL.md) (§1.1 a §1.4). Código: `server/services/control.js`, `customPacks.js` y `teacherGifts.js`, y `server/routes/teacher.js`.

Todas las rutas necesitan sesión y **cuenta de profe en cada petición**. Hacer cambios tiene un límite de 120 peticiones por minuto y cuenta.

```json
{"error":{"code":"teacher_required","message":"El Panel del profe es para profes. La cuenta de profe se activa en la Zona de adultos."}}
```

### `GET /api/teacher/control`

```json
{"packs":[
  {"id":"mates","name":"Planeta Númerix","subject":"Matemáticas","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","unlock":{"type":"free"},"free":true,"on":false,"owners":2},
  {"id":"dinosaurios","name":"Planeta Rex","subject":"Dinosaurios y prehistoria","emoji":"🦖","colors":["#A7C957","#6A994E","#BC4749"],"style":"lava","unlock":{"type":"gems","price":40},"free":false,"on":false,"owners":0}],
 "modes":[{"id":"timeattack","on":false},{"id":"survival","on":true},{"id":"adventure","on":true},{"id":"daily","on":true},{"id":"review","on":true},{"id":"quick","on":true},{"id":"private","on":true},{"id":"wheel","on":true}],
 "difficulties":[{"d":1,"on":true,"locked":true},{"d":2,"on":true,"locked":false},{"d":3,"on":true,"locked":false},{"d":4,"on":false,"locked":false}],
 "sounds":true,"emotes":true,"messages":false,"plans":false,"globe":false,"reports":true,
 "storePacks":[{"id":2,"packId":"custom:2","name":"Nuestro pueblo","description":"","emoji":"⭐","colors":["#6C4DF6","#3A1C71","#FFD166"],"style":"spots","questionCount":12,"questionCounts":{"1":12,"2":0,"3":0},"price":100,"on":true,"owners":1,"author":"ProfePrueba","mine":true}],
 "updatedAt":"2026-12-22T19:13:59.218Z","updatedBy":"ProfePrueba"}
```

(En la respuesta real `packs` trae todos los planetas, en el orden del juego.)

| Campo | Significado |
|---|---|
| `packs[]` | `free`: es de los gratuitos (tiene que quedar encendido al menos uno) · `on` · `owners`: cuántas cuentas lo tienen (un planeta gratis, todas) |
| `modes[]` | los modos que se pueden apagar (`CONTROL.switchableModes`); `wheel` es la ruleta. Partida rápida, deberes y modo clase no se apagan |
| `difficulties[]` | `locked: true` en Fácil: siempre está encendida |
| `sounds` | `true` = las preguntas con sonido están encendidas (por defecto). Se cambia con `{"sounds": false}` |
| `emotes` | «Emotes y frases en las partidas», encendido de fábrica (docs/EMOTES.md §7). Apagado, en ninguna sala salen ni unos ni otras (`emotes_off`); se siguen consiguiendo, y su rueda y su tienda no cambian. En las salas de clase, además, los enciende quien la crea (`config.emotes`) |
| `messages`, `plans`, `globe` | nacen apagados: mensajes escritos por los alumnos · «Deberes que salen solos» · «El globo de la clase» (docs/DEBERES.md §11.1) |
| `reports` | `true` = los alumnos ven el botón «Esta pregunta está mal» (por defecto; docs/AVISOS.md) |
| `storePacks[]` | paquetes de todos los profes que están o han estado en la tienda (CONTROL.md §1.3), del primero que se publicó al último: `on`, `price`, `owners` (alumnos que lo tienen), `author` y `mine` (es de quien pregunta) |
| `updatedAt`, `updatedBy` | último cambio de verdad y apodo de quien lo hizo; `null` si nunca se ha tocado nada o esa cuenta ya no existe |

### `PATCH /api/teacher/control`

Cuerpo: `{ "packs"?: { "<id>": true|false }, "modes"?: { "<id>": true|false }, "difficulties"?: { "2"|"3"|"4": true|false }, "sounds"?, "emotes"?, "messages"?, "plans"?, "globe"?, "reports"?: true|false }`. Solo cambia
las claves enviadas (dos profes a la vez no se pisan), **todo o nada**, y devuelve lo mismo que el `GET`. Si nada cambia de verdad,
responde 200 igualmente y no avisa a nadie.

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | planeta que no existe, modo o dificultad que no se puede apagar, o un valor que no es `true`/`false` (`details.field`) |
| 403 | `teacher_required` | la cuenta no es de profe |
| 409 | `conflict` | `reason: "last_free_pack"`: no quedaría ningún planeta gratis encendido («Tiene que quedar encendido al menos un planeta gratis.») |

### `PATCH /api/teacher/store-packs/:id`

Cuerpo: `{ "on": true|false }` → `{ "pack": <como en storePacks> }`. Cualquier profe apaga o enciende un paquete que ya ha estado en la tienda. Ponerlo por
primera vez, el precio y las preguntas son cosa de su autor (§16). `:id` es el número, no `custom:<n>`.
`404 not_found` si no existe, nunca se ha publicado o su autor ya no es profe; `409 not_enough_questions` si se quedó con menos de 10 mientras
estaba apagado; `400 validation` si `on` no es `true`/`false`.

### `POST /api/teacher/gifts`

Monedas de premio para alumnos de una clase **suya** (docs/CONTROL.md §1.4).

```json
{"groupId":1,"userIds":[5,7],"coins":50,"reason":"trabajo","requestId":"3f0c9a52-7d1e"}
```

| Campo | Notas |
|---|---|
| `groupId` | clase del profe |
| `userIds` | lista de alumnos de esa clase, sin repetir, o `"all"` (todos) |
| `coins` | para cada uno: entero de `CONTROL.giftMin` (5) a `CONTROL.giftMax` (500) |
| `reason` | id de `CONTROL.giftReasons` (no hay texto libre) |
| `requestId` | lo pone el cliente al abrir el formulario: 8–64 letras, cifras, `-` o `_`. Repetir el envío con el mismo **no paga otra vez**: devuelve lo que se dio la primera |

```json
{"given":2,"coins":50,"total":100}
```

**Ayudas de crucigramas** (docs/CONTROL.md §1.4 bis): lo mismo con `help` (`letter`, `column`, `sweep` o `word`) y `amount` (1 a 5) en vez de `coins`; responde
`{"given":2,"help":"column","amount":3,"total":6}`. Las dos cosas a la vez, `400 validation`. Tope propio: 5 ayudas por alumno y día (`409 conflict`, `gift_limit`).
Con los crucigramas apagados, `403 locked`; sin crucigramas en el servidor, `404 not_found`. Llega como `{"t":"help_gift_new","id":4,"help":"column","amount":3,"reason":"trabajo"}`.

`given` alumnos, `coins` a cada uno, `total` la suma. **Todos o ninguno.** No da XP, no gasta el tope diario de monedas por jugar ni mueve misiones o logros.
A quien está conectado le llega `{"t":"gift_new","id":1,"coins":50,"reason":"trabajo"}`; si no, lo ve al entrar (`notices.gifts`, §3).

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.field`; con `reason: "not_in_group"` y `userIds`, si alguno ya no está en la clase |
| 404 | `not_found` | la clase no existe o es de otro profe |
| 409 | `conflict` | `reason: "gift_limit"` (`userIds`, `max`): alguno pasaría de 1000 monedas de premio en un día, sumando todos los profes · `reason: "no_students"`: clase vacía |

### `GET /api/teacher/gifts?groupId=<id>`

Los últimos 30 envíos de una clase suya, del más nuevo al más antiguo:

```json
{"gifts":[{"id":1,"coins":50,"reason":"trabajo","day":"2026-12-22","createdAt":"2026-12-22T19:42:46.278Z","count":1,"students":[{"userId":5,"username":"Luna_7","alias":null}]}]}
```

`count`: a cuántos se dio; `students`: solo los que siguen en la clase. Además, `helps`: los últimos 30 envíos de ayudas de crucigramas, igual pero con `help` y `amount` en vez de `coins`.

### Lo que nota el resto del juego

- `GET /api/me` → `control: { packsOff: [id], modesOff: [id], difficultiesOff: [d], soundsOff: bool, emotesOff: bool, reportsOff: bool }` (también sin sesión, con `?optional=1`).
- WebSocket `{"t":"control_changed","control":{"packsOff":["mates"],"modesOff":[],"difficultiesOff":[4],"soundsOff":true,"emotesOff":false}}` a **todos** los conectados, después de cada
  cambio, también al encender, apagar, cambiar o borrar un paquete de la tienda (entonces `control` puede venir igual). Llega cuando la cola y las salas ya están al día: es el momento de volver a pedir los datos de la pantalla.
- Empezar, comprar o configurar algo apagado da `403 locked` con `details.reason`, y vale para todos, también para el profe:

```json
{"error":{"code":"locked","message":"Tu profe ha apagado este modo por ahora.","details":{"reason":"mode_off","mode":"timeattack"}}}
{"error":{"code":"locked","message":"Tu profe ha apagado este planeta por ahora.","details":{"reason":"pack_off","packId":"mates"}}}
{"error":{"code":"locked","message":"Tu profe ha apagado esta dificultad por ahora.","details":{"reason":"difficulty_off","difficulty":4}}}
```

  Al preparar deberes o configurar una clase el mensaje es para el profe («Ese planeta está apagado. Enciéndelo en el Panel del profe.»).
- Lo que ya está en marcha se termina: partidas, salas empezadas y deberes mandados. La cola de Batalla rápida se vacía
  (`queue` con `reason: "mode_off"`) y las salas privadas que no han empezado se cierran (`room_closed` con `reason: "mode_off"`). En las
  demás salas en espera se quitan los planetas apagados (si no queda ninguno, entran los gratuitos encendidos) y la dificultad baja a la
  encendida: llega una instantánea `room` nueva. `room_again` de una sala privada da `locked` si están apagadas.
- **Preguntas con sonido apagadas** (`soundsOff: true`): dejan de salir en todo lo que empiece desde entonces (planetas y paquetes de profe, repaso, salas, clase y deberes
  nuevos), y vuelven al encenderlas. Lo empezado y los deberes mandados se terminan con ellas. `GET /api/review` deja de contarlas en `pending` mientras tanto (y a
  quien las tenga apagadas en Ajustes, siempre). Un paquete que sin ellas no llega a 5 preguntas sale de las salas en espera y no se puede elegir (`reason: "sounds_off"`, §16).

---
## 23. Crucigramas (`/api/crosswords`)

Todas requieren sesión. Sin crucigramas en el servidor, todas responden `404 not_found`. Las formas completas, con ejemplos, están en docs/CRUCIGRAMAS.md
§6.4 (jugadas), §6.12 (ayudas), §6.7 (envíos, `/api/crosswords/sends`) y §7 (lo que se ha concretado después). Aquí, el resumen.

| Método y ruta | Cuerpo | Responde |
|---|---|---|
| `GET /` | | `{ clues, done, stars, daily, resume, maps, bag, bar, sends, online }`; cada mapa lleva `giant` y `expert` (§23.0) |
| `GET /maps/:map` | | `{ map, levels }` (20 niveles, cada uno con su `expert`) |
| `GET /daily?month=2027-01` | | `{ today, month, prev, next, total, nextChestIn, streak, days }` |
| `POST /plays` | `{ play, again? }` | la jugada (se crea si no la hay) |
| `GET /plays/:play` | | la jugada; `404` si no la ha empezado |
| `POST /plays/:play/word` | `{ row, word }` | la jugada, `outcome` y `finished` |
| `POST /plays/:play/help` | `{ kind, row, cell?, seen }` | ídem |
| `POST /plays/:play/secret` | `{ word }` | ídem |
| `GET /helps` | | `{ bag, bar, buyLeft, ways }` |
| `POST /helps/buy` | `{ kind, requestId }` | `{ bag, buyLeft, rewards, wallet }` |

- `byTeacher: true` junto a un `open: true` (en el mapa, en cada zona, en cada nivel, en `giant` y en `expert`): solo está abierto por ser cuenta de profe
  (docs/CONTROL.md §1.6). Entonces `missing` es 0; lo hecho se mira en `done`, `stars` y `crowns`, no en lo que falta.
- `play`: `pirata-07` (mapa), `d-2027-01-15` (diario), `s-123` (enviado por un amigo), `g-pirata` (el gigante de ese mapa) o `x-pirata-07` (pirata-07 en experto). `kind` de ayuda: `letter`, `column`, `sweep`, `word`.
- **La solución no viaja**: solo se ve lo ya destapado.
- **Todo se puede repetir**: lo ya hecho responde `done` o `known`; una ayuda con un `seen` que no es el de ahora responde `stale` y no gasta; una compra con el mismo `requestId` (8 a 64 letras, números, `-` o `_`) no cobra otra vez.
- `finished` llega una sola vez, en la respuesta que termina el crucigrama. Si se pierde, la jugada lo trae en `last`.
- `ways`: `[{ "source": "bar", "lot": { "letter": 1 }, "left": 2, "done": false }]`, de la más cercana a la más lejana; las que ya no dan más hasta otro día (`done: true`), detrás; la tienda, la última. `left`: cuánto falta, o `null` si no se cuenta. `lot: null`: al azar o depende.
  `source`: `welcome`, `bar`, `daily`, `streak`, `secret`, `map` (con `map`), `mission` (con `id` y `name`), `online`, `sent`, `achievement`, `chest`, `teacher`, `shop`.

| Error | Cuándo |
|---|---|
| `403 locked` `{ reason: "mode_off", mode: "crosswords" }` | el profe los ha apagado: al abrir, en los resúmenes y al comprar. Lo empezado se puede terminar |
| `403 locked` `{ reason: "map" \| "zone", missing }` | faltan crucigramas para abrirlo |
| `403 locked` `{ reason: "giant" \| "expert", missing }` | faltan crucigramas de ese mapa para abrir su gigante o su nivel experto |
| `409 conflict` `{ reason: "expert" }` | una ayuda o adivinar la secreta en experto, también si ya está terminado. No gasta nada |
| `403 locked` `{ reason: "not_yet" }` | un diario o un mes que aún no ha llegado |
| `400 no_help` `{ kind }` | no le queda ninguna de esa clase |
| `400 not_enough_coins` · `409 conflict` `{ reason: "buy_limit" \| "bag_full" }` | al comprar: sin monedas, 5 al día, o 99 guardadas |
| `429 rate_limited` | por minuto y jugador: 60 al abrir, 90 palabras, 40 ayudas o compras, 10 secretas |

**En otras respuestas**: `Rewards.helps` (`{ "column": 1 }`) solo aparece si una misión, un logro o un cofre da ayudas; `reward.helps` en la tarjeta de esas misiones y logros; `contents` de un cofre puede traer
`{ "type": "help", "id": "letter", "qty": 1, "name": "Linterna" }`. `GET /api/stats` lleva `crosswords`: `{ done, stars, maps, secrets, clean, dailyTotal, dailyStreak, bestDailyStreak, online, wins, giants, crowns }`, o `null` (`dailyTotal`: crucigramas del día hechos en su día; `giants`: gigantes terminados; `crowns`: coronas de experto); `GET /api/profile/:username`, lo mismo si es amigo o uno mismo, y si no, `null`.

### 23.0 Gigantes y nivel experto

Los dos son voluntarios y se abren al terminar los 20 de su mapa (docs/CRUCIGRAMAS.md §13). No hay rutas nuevas: son jugadas con otro `play`.

```jsonc
// en cada mapa de GET / y en `map` de GET /maps/:map. null = ese mapa todavía no lo tiene: no se enseña nada
"giant":  { "play": "g-pirata", "open": true, "started": false, "stars": 0, "missing": 0 },
"expert": { "open": true, "crowns": 7, "missing": 0 }        // missing: crucigramas que faltan para abrirlo
// en cada nivel de GET /maps/:map; null si no está abierto o no lo hay
"expert": { "play": "x-pirata-07", "crown": true, "started": false }
```

- **La jugada** lleva `kind: "giant"` o `"expert"`. El gigante trae `board.sheets` (sus dos hojas) y, solo al saberse, la frase en `board.secret.word`, con sus espacios.
  En experto, `clues` es `"expert"` (y `?pistas=` no cambia nada), `secretPrize` es 0, las filas no llevan dibujo y `board.stars` es siempre 1.
- `resume.kind` puede ser `"giant"` (con `n: null`) o `"expert"`.
- **`finished`** lleva siempre estos cuatro campos, `null` cuando no tocan:
  - `openedGiant` (`"g-pirata"`) y `openedExpert` (`"x-pirata-01"`): en el nivel que completa el mapa, la primera vez. En una cuenta de profe no llegan, ni tampoco las zonas y mapas que se abren: ya los tenía abiertos.
  - `frame` (`"gigante-pirata"`): el marco que acaba de ganar con el gigante. Va también en `rewards.items`.
  - `crown`: en experto, `{ "new": true, "count": 7, "total": 20, "mapDone": false }`. Ahí `stars` es 1, `newStars` 0, `first` `false` y `next` la siguiente sin corona, o `null`.
  - `parts.stars` es lo de la corona, y `parts.map`, las 150 monedas de completar las 20.
- Un `finished` guardado (`last`) de antes de esta versión no trae esos campos.

### 23.1 Envíos (`/api/crosswords/sends`)

| Método y ruta | Cuerpo | Responde |
|---|---|---|
| `GET /` | | `{ allowed, received, sent, leftToday }`. `allowed: false`: un adulto ha apagado el juego online |
| `POST /` | `{ play, to }` | `{ send, leftToday }`. Cada `send` lleva `rows` y `at` (medidas del tablero, para la miniatura) |
| `POST /:id/gesture` | `{ i }` (0 a 5) | `{ send }` |
| `POST /seen` | | `{ news }` |
| `DELETE /:id` | | descarta uno recibido |

`409 conflict` con `reason`: `not_finished`, `not_friends`, `friend_unavailable`, `already_played`, `already_sent`, `inbox_full`, `gesture_sent`. `429 rate_limited` con `sends_day` (10 al día) o `sends_friend` (3 al mismo).
`403 online_off` si quien envía no puede jugar online. El resultado de quien envió no se ve hasta terminar el suyo. Ejemplos: docs/CRUCIGRAMAS.md §6.7 y §10.
Un gigante o uno de experto no se envían: `409 conflict` `{ reason: "not_sendable" }`, terminado o no.

**Mensajes secretos** (`/api/crosswords/messages` y, para el profe, `/api/groups/:id/messages`): un envío más, con el texto en la columna secreta. Rutas, motivos de rechazo y
avisos en vivo, en `docs/CRUCIGRAMAS.md` §12. A quien lo recibe, el texto solo le llega cuando lo ha resuelto.

### 23.2 Crucigramas en línea (WebSocket)

Mensajes `cw_…` por el mismo `/ws` (§20), solo con cuenta. Tablas y ejemplos: docs/CRUCIGRAMAS.md §6.6; lo concretado después, §10. `GET /api/online/rooms/:code?juegos=1` encuentra salas de los dos juegos y añade
`game: "trivia" | "crosswords"`; sin `?juegos=1`, una de crucigramas responde `409 client_outdated`.

## 24. Guías (`/api/guides`)

Los personajes que pueden salir en lugar de Lumi (`docs/GUIAS.md`). Todas requieren sesión: los invitados van siempre con Lumi.

### `GET /api/guides`

```json
{"chosen":"olmo","pending":{"ids":["cometa"],"before":false},
 "guides":[
  {"id":"lumi","name":"Lumi","owned":true,"obtain":{"type":"free"},"hint":"Te acompaña desde el principio"},
  {"id":"cometa","name":"Cometa","owned":true,"obtain":{"type":"level","value":10},"hint":"Se despierta cuando llegas al nivel 10"},
  {"id":"tuerca","name":"Tuerca","owned":false,"obtain":{"type":"coins","price":900},"hint":"Espera en la tienda: 900 monedas","progress":{"current":350,"target":900,"text":"350 de 900 monedas"},"price":{"currency":"coins","amount":900},"canAfford":false},
  {"id":"tinta","name":"Tinta","owned":false,"obtain":{"type":"dailyStreak","value":7,"total":20},"hint":"Haz el crucigrama del día 7 días seguidos, o 20 días en total","progress":{"current":12,"target":20,"text":"3 de 7 seguidos · 12 de 20 en total"},"blocked":{"reason":"crosswords_off","message":"Ahora no se puede: tu profe ha apagado los crucigramas."}},
  {"id":"suspiro","name":"Suspiro","owned":false,"obtain":{"type":"season"},"hint":"Llega en Halloween","open":false}]}
```

(Recortado: vienen los siete, en el orden de la pantalla.)

| Campo | Significado |
|---|---|
| `chosen` | el que le acompaña; lo mismo que `user.equipped.guide` |
| `pending` | lo mismo que `notices.guides` (§3): los que aún no se le han celebrado, o `null`. `before`: alguno ya lo tenía ganado antes de entrar («te estaba esperando») |
| `hint` | la pista de la silueta. La de Suspiro cambia mientras está abierta su temporada |
| `progress` | solo en los que faltan (Suspiro no tiene): `current` de `target` para la barra, y `text` ya escrito. En Tinta, la barra es la del camino que lleva más adelantado |
| `byTeacher` | solo si `owned` es `true` por ser cuenta de profe (como en §4). El que no es suyo de verdad conserva su `progress` |
| `price`, `canAfford` | solo Tuerca |
| `open` | solo Suspiro: ¿es ahora su temporada? Lo dice el servidor, con la hora de Madrid |
| `blocked` | solo si ahora no se puede conseguir por algo que ha apagado el profe: `crosswords_off`, `adventure_off` o `packs_off`, con su frase |

### `POST /api/guides/choose`

`{ "id": "olmo" }` → `{ "equipped": { "avatar": "…", "frame": "…", "theme": "…", "title": "…", "guide": "olmo" } }`. Elegirlo lo da también por celebrado.
Errores: 403 `locked` si no lo tiene (con su pista) · 404 `not_found` si no existe.

### `POST /api/guides/seen`

`{ "ids": ["cometa", "olmo"] }` cuando se le han celebrado → `{ "pending": null }` (o lo que quede). Repetirlo, o decir uno que no tiene, no hace nada.

### Comprar a Tuerca

`POST /api/shop/buy` `{ "kind": "guide", "id": "tuerca" }` (§5): trae `rewards.guides: ["tuerca"]`. 409 `already_owned` si ya lo tiene (no se
cobra) · 403 `locked` si ese guía no se vende · 400 `not_enough_coins`.

## 25. «El Gran Viaje» (`/api/board` y WebSocket)

El contrato entero, con cada mensaje y cada campo, está en docs/TABLERO-ONLINE.md; ejemplos de todos, en `public/dev/viaje-ejemplos.js`. Aquí, lo mínimo.

### `GET /api/board/options`

Lo que hace falta para la pantalla de crear sala. Con cuenta. Responde `{ packs, difficulty, difficulties, emblems }`: planetas que puede elegir (suyos, encendidos y con preguntas bastantes; misma forma que `room.packs`), su dificultad en este juego,
las que se pueden elegir (sin Experto) y los emblemas que se le proponen.

| Error | Cuándo |
|---|---|
| `403 online_off` | un adulto ha apagado el juego online de esta cuenta |
| `403 locked` `{ reason: "mode_off", mode: "board" }` | el profe ha apagado «El Gran Viaje» |

### Por WebSocket

Mensajes `bd_…` por el mismo `/ws` (§20), solo con cuenta y con la conexión abierta con `board=1`; sin eso, `client_outdated`. Todos los del cliente llevan `rid`, que vuelve en la respuesta; los de partida, además, `seq`: con uno viejo, `stale` y no pasa nada.
`bd_room_create` sin `config.packs` sortea los planetas entre los que puede usar quien crea la sala. Errores propios: `stale`, `not_your_turn` y `packs_short` (`details.packIds`). Los demás, los de las otras salas.

**En otras respuestas**: `GET /api/online/rooms/:code?juegos=1&tablero=1` encuentra también estas salas (`game: "board"`); sin `tablero=1`, una de ellas responde `409 client_outdated`. `already_in_room` lleva `details.game`. En `GET /api/stats`, el modo `board`;
en los logros, `gran-viaje`, `buscaemblemas` y `tres-mapas`; en el Panel del profe, el interruptor `modes.board`.

## 26. Modo torneo (`/api/tournaments` y WebSocket)

El contrato entero, con cada mensaje y cada campo, está en docs/TORNEO.md §8; ejemplos de todos, en `public/dev/torneo-ejemplos.js`. Aquí, lo mínimo.

### `GET /api/tournaments/options?kind=class|friends`

Lo que hace falta para la pantalla de crear. Con cuenta. Responde `{ packs, difficulties, paces, limits }`: los planetas que puede elegir (con `shorts`: por dificultad, cuántas
preguntas de elegir y de verdadero o falso tienen, que son las que cuentan, y `enough`: si bastan ellos solos para un torneo Normal), las dificultades encendidas, los ratos con sus minutos (`{ id: "normal", minutes: 19 }`, contados con 25 personas en clase y con 6 entre amigos) y los topes.

| Error | Cuándo |
|---|---|
| `403 online_off` | un adulto ha apagado el juego online de esta cuenta |
| `403 teacher_required` | `kind=class` sin cuenta de profe |
| `403 locked` `{ reason: "mode_off", mode: "tournament" }` | `kind=friends` y el profe ha apagado los torneos con amigos. Los de clase no se apagan |

### `GET /api/tournaments/mine?before=`

«Mi vitrina», solo la propia: `{ cups: [{ cup, shape, stage, colors, title, day }], stamps: [{ shape, stage, colors, lights, mention, seal, star, cup, title, day }], next }`. Las copas llegan todas con la primera
página, y la Copa Galaxia entre ellas (`cup: "galaxia"`), delante de la de su mismo torneo; las estampas, de 24 en 24 (`before` = el `next` anterior). `mention` llega ya en palabras y sin el nombre de nadie. De otra persona, sus copas van en su perfil (§15).

### Por WebSocket

Mensajes `to_…` por el mismo `/ws` (§20), con la conexión abierta con `torneo=1`; sin eso, `client_outdated`. Los invitados entran solo en los de clase, con código y nombre. Lo que manda el servidor es `to_state` (el torneo y lo de
cada cual), `to_people`, `to_pulse` y `to_moment`. El duelo es una sala del Trivial con `room.mode: "duel"`: llega como `room`, por lista blanca (sin puntos, puestos, nivel ni lo que ha contestado el rival), y se contesta con el `answer`
de siempre. Cualquier otro mensaje de sala sobre un duelo (`room_leave`, `powerup`, `host_…`) da `wrong_phase`. Errores propios: `bad_name` (un invitado no puede llamarse como el profe ni empezar por «profe»), `not_enough_questions` y `tournaments_busy`. `tour.plan` (`{ duels, cups }`) dice cuántas
rondas de clasificación y copas va a haber; `tour.duels` va en un orden al azar, que no dice nada.
**La Copa Galaxia** (docs/TORNEO.md §24), solo en los de clase y con `config.galaxy: true`. Tras `final` puede haber dos fases más, `teams` (los equipos) y `galaxy` (sus preguntas, en una sala con `room.duel.id: "cg"`), con `tour.galaxy` y `room.duel.teams`; en
la ceremonia, la escena `galaxia` y `tour.ending.galaxy`; y en `you`, `host.galaxy` (si se va a jugar o por qué no, solo al profe) y `prizes.galaxy`. Sin la opción, ninguna de esas claves existe. El profe la quita o la pone con
`to_host { do: "galaxy", on: true|false }`, desde la presentación hasta que acaba la Gran Final (fuera de ahí, o sin la opción, `wrong_phase`). Pide pestañas con `torneo=2`: con `torneo=1`, `to_create`, `to_join` y `to_resume` de un
torneo que la lleve responden `client_outdated`, y no se vuelve solo al sitio; si se pone en la espera con alguna pestaña así dentro, `validation` con `field: "galaxy"`.
`to_host { do: "next", phase? }`: con `phase`, la fase que se está viendo; si el torneo ya ha pasado a otra, contesta como siempre y no hace nada (así un doble clic vale por uno).
A estas conexiones se les pregunta cada 5 s, y a los 10 sin contestar se las da por ausentes, sin cerrarlas.

**En otras respuestas**: `GET /api/online/rooms/:code?juegos=1&tablero=1&torneo=1` encuentra también los torneos (`game: "tournament"`, con `kind` y `title`); sin `torneo=1`, `409 client_outdated`. `already_in_room` lleva
`details.game`. `GET /api/online` devuelve el torneo, nunca un duelo suelto, como partida en marcha. `session.room` de un duelo es `{ code, mode: "duel", tournament, … }`, y solo para conexiones con `torneo=1`. En `GET /api/stats`, el modo
`tournament`, donde `bestScore` son luces; en los logros, los ocho `torneo-…`; en el Panel del profe, el interruptor `modes.tournament`; en `/api/class-reports`, los informes con `kind: "tournament"` (§20.2.15).

## 27. Clásicos (`/api/classics` y WebSocket)

El contrato entero, con cada mensaje y cada campo, está en docs/CLASICOS.md §6 (las mesas), §8.3 (REST), §9 (premios) y §13 (el profe); ejemplos de todos los estados de
una mesa, en `public/dev/clasicos-ejemplos.js`. Aquí, lo mínimo. Todas requieren sesión; en un servidor sin Clásicos no existen (`404`). Con el juego apagado siguen valiendo: son sus datos.

| Método y ruta | Cuerpo | Responde |
|---|---|---|
| `GET /api/classics/me` | | `{ games: { cards: { played, won, bestCalcStreak } }, last, calc: { right, total, resisted }, backs, back }`: sus 20 últimas partidas, sus cálculos, los que se le resisten (con su truco) y los reversos |
| `POST /api/classics/review` | `{ key, value }` | `{ right, result, trick, gone }`. Repasar una de las que se le resisten; a los dos aciertos se va (`gone`). `404` si ya no está en su lista. 60 por minuto |
| `POST /api/classics/back` | `{ id }` | `{ back }`: el dibujo del reverso de sus cartas. `409 not_owned` si no lo tiene |
| `GET /api/groups/:id/calc?days=7\|30\|all` | | «Cálculo mental» de la clase, para su profe: por tipo de operación y nivel, la tabla de multiplicar y las más difíciles (docs/CLASICOS.md §13) |
| `GET /api/groups/:id/calc/:userId?days=` | | lo mismo de un alumno |

Cada reverso: `{ id, owned, howTo, progress: { value, goal } | null }`, y `byTeacher: true` si solo lo tiene por ser cuenta de profe.

### Ajedrez (`/api/classics/chess`)

El contrato, en docs/AJEDREZ.md: §4 (mensajes de la mesa), §8.3 (esto), §9 (premios) y §10 (el profe).

| Método y ruta | Cuerpo | Responde |
|---|---|---|
| `GET /api/classics/chess/content` | | las 12 lecciones y los 60 retos. Con `ETag` |
| `GET /api/classics/chess/me` | | `{ games, open, learned, stats: { games, lessons, mates, takes } }`: todas las guardadas para seguir y las 20 últimas acabadas, de la más reciente a la más antigua; cuántas hay guardadas, y lo aprendido. Cada partida: `{ id, endedAt, rival: { id, name } \| null, color, result, reason, time, help, plies, reviewed }`. `mates` y `takes` son retos resueltos |
| `GET /api/classics/chess/games/:id` | | la misma, con `moves`. `404` si no es suya |
| `POST /api/classics/chess/games/:id/reviewed` | | `{ first }`: la ha repasado hasta el final |
| `POST /api/classics/chess/learned` | `{ id, answers }` | `{ first, rewards }`. El servidor rehace la lección o el reto con las respuestas: si no sale, `400` y no se apunta. Paga la primera vez. 30 por minuto |
| `GET /api/groups/:id/chess?days=7\|30\|all` | | «Ajedrez» de la clase, para su profe: lecciones, retos y partidas terminadas de cada cual, y la lección que menos gente ha hecho. Sin resultados ni rivales |

Con el ajedrez apagado (`modes.classics` o `modes.chess`), `content` y `learned` responden `403 locked` `{ reason: "mode_off" }`; las partidas siguen siendo suyas. Las lecciones y los retos no piden permiso para jugar en línea.

### «Dibuja y adivina» (`/api/draw`)

El contrato, en docs/DIBUJA.md: §4 (mensajes de la mesa), §8 (el profe), §9.3 (esto) y §11 (premios). Solo se juega con gente de la propia clase. Leer, 60 por minuto y persona; escribir, 30. Menos la primera, todas son de cuentas de profe
(`403 teacher_required`), y las de `groups`, de **su** clase (`404 not_found`). Con el juego apagado siguen valiendo.

| Método y ruta | Cuerpo | Responde |
|---|---|---|
| `GET /api/draw` | | `{ groups, subjects, lists }`: lo que necesita la pantalla de crear. Cada clase: `{ id, name, color, teacher, play, open: [{ code, sign, people, max, config }], mine: { code, sign } \| null, friends: [id] }`. A un alumno no le dice quién está en ella: `friends` son sus amistades. `subjects`: `[{ id, name, words: [de 1.º a 6.º] }]`. `lists`, solo a un profe: `[{ id, name, count }]` |
| `GET /api/draw/lists` | | `{ lists: [{ id, name, words, at }] }`: sus listas de palabras |
| `POST /api/draw/lists` · `PUT /api/draw/lists/:id` | `{ name, text }` | `{ list, dropped: [{ word, why }] }`. `text`: las palabras, una por línea o con comas. De 10 a 60; con menos, `400 validation` con `details.field: "text"`. 30 listas como mucho (`409 conflict`) |
| `DELETE /api/draw/lists/:id` | | `{ ok: true }` |
| `GET /api/draw/groups/:id` | | `{ group: { id, name, color, grade }, play, last: { config, tables: [[id]] } \| null, notes, members: [{ id, name, avatar, frame, how, allowed }] }`. `notes`: dibujos avisados sin mirar |
| `PATCH /api/draw/groups/:id` | `{ play }` | `{ play }`. `always`, `tables` (solo cuando el profe abre mesas) o `never`. Cierra las salas que esperan y ya no podrían empezar |
| `PATCH /api/draw/groups/:id/members/:user` | `{ how }` | `{ id, how }`. `tiles` (con fichas de letras), `write` o `null` (lo que diga la mesa) |
| `GET /api/draw/groups/:id/notes` | | `{ total, notes: [{ id, at, word, sign, log, author: { id, name, avatar, frame }, by: { id, name } \| null, now: { code, sheet, member } \| null }] }`: los 20 más nuevos. `now`, mientras esa mesa siga abierta; `member` es `null` si ya no hay lápiz que quitar |
| `DELETE /api/draw/groups/:id/notes/:note` | | `{ notes }`: los que quedan. Si ya no estaba, lo mismo |
| `GET /api/draw/groups/:id/words?days=7\|30\|all` | | `{ from, played: { n, of }, missing: [{ id, name }], words: [{ type, name, word, times, hits }] }`: quién no ha jugado todavía y qué palabras se entienden, de la que menos a la que más. Nunca quién la falló ni de quién era el dibujo: no se guarda. Sin `days`, 30 |

### Por WebSocket

Mensajes `tb_…` por el mismo `/ws` (§20), solo con cuenta y con la conexión abierta con `mesas=3`; sin eso, `client_outdated`. Con `mesas=1` (una pestaña de antes del ajedrez) solo valen las cartas, y con `mesas=2`, las cartas y el ajedrez. Todos los del cliente llevan `rid`, que vuelve en la respuesta, y repetir uno con el
mismo `rid` no lo hace dos veces. Las jugadas (`tb_act`) llevan además `turnSeq`: una de un turno que ya ha pasado se contesta con el error `stale` y no cambia nada. «¡Última!» y «¡Te pillé!» van sueltas, sin turno: si llegan tarde, `tb_did { ok: false, why: "late" }`.
El estado llega siempre entero en `tb_room`, **hecho para cada persona**: las cartas de los demás son un número, las operaciones solo llegan a quien tiene la carta, y el nivel de cálculo de cada cual no sale nunca a los demás.
Errores propios: los de docs/CLASICOS.md §6.7 (`tables_full`, con 120 mesas a la vez, entre ellos). Con el juego apagado, `403 locked` `{ reason: "mode_off", mode }`: `classics` son todos; `cards`, `chess` y `draw`, cada uno el suyo.

**En otras respuestas**: `GET /api/online/rooms/:code?juegos=1&tablero=1&mesas=1` encuentra también estas mesas (`{ game: "cards", hub: "tables", phase, seats, max, watch, name }`); sin `mesas=1`, una de ellas responde
`409 client_outdated`. `already_in_room` lleva `details.game`, para volver a la partida abierta. `profile.classics` (`{ played, won, calcRight, bestCalcStreak }`, de las cartas, `chess: { games, lessons, mates, takes }` si hay algo de ajedrez y `draw: { games, guessed, understood }` si hay algo de dibujar) solo para uno mismo y sus amistades (§15), y `GET /api/stats` lleva
`classics`. Marcas de `POST /api/me/flags`: `classicsCardsSeen` y `classicsCalcSeen`. En los ajustes, `classicsBack`.

---
## 28. Avisos de preguntas (`/api/question-reports` y `/api/teacher/questions`)

«Esta pregunta está mal». El contrato entero (qué lleva `Item`, qué se puede cambiar en cada tipo y qué pasa con lo que está en marcha), en docs/AVISOS.md §4 a §6.

| Método y ruta | Cuerpo | Responde |
|---|---|---|
| `POST /api/question-reports` | `{ questionId, reason, rev? }`; `reason`: `no-entiendo`, `respuesta-mal` u `otra` | `{ ok: true, already }`. Con cualquier cuenta. Nunca dice nada de la pregunta |
| `GET /api/teacher/questions?list=open\|fixed&after=0` | | `{ on, counts: { open, fixed }, items: [Item], next }`; `after`: el `next` de la página anterior |
| `GET /api/teacher/questions/:id` | | `{ item }` de cualquier pregunta, avisada o no |
| `PUT /api/teacher/questions/:id` | `{ version, change }` | `{ item }`. Guarda lo editado, la enciende y da sus avisos por vistos |
| `PUT /api/teacher/questions/:id/off` | `{ version, off }` | `{ item }`. Apagarla o volver a encenderla |
| `DELETE /api/teacher/questions/:id/fix` | `{ version }` | `{ item }`. Vuelve a la publicada |
| `POST /api/teacher/questions/:id/ok` | | `{ item }`. «Está bien»: avisos vistos |

**`reportId` y `reportRev`** vienen con la solución (`result` y `summary.answers` a solas, `reveal` en las salas, `round` en el torneo, `solution` en El Gran Viaje) y solo cuando hacen falta: nunca con la pregunta sin contestar.
`reportId` es el id con el que se avisa si en la partida lleva otro (el repaso de los deberes, `fix:…`). `reportRev` dice qué versión se ha enseñado si no es la publicada, y se devuelve en `rev`: quien aún ve la que
había antes del cambio del profe (unos deberes ya mandados, una partida empezada) avisa igual, pero su aviso se guarda como visto y no vuelve a poner la pregunta por mirar.

En `list=open` van también, las primeras, las que tocó un profe y el juego trae ahora cambiadas (`stale`), aunque no tengan avisos: cuentan en `counts.open` y en `notices.questionReports`.
De un paquete de profe que no le toca a esa cuenta (ni lo puede jugar, ni ha contestado esa pregunta, ni es alumna de su autor) no se apunta nada y contesta igual, exista o no.

`version` es la de `Item`. En la dirección, el `id` va con `encodeURIComponent` (`custom:12:345`). Las de `/api/teacher` piden cuenta de profe en cada petición (`403 teacher_required`) y comparten el límite de
cambios de §22.

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.field`; al editar, además `details.errors: [{ field, index?, message }]`, todos a la vez |
| 403 | `locked` | `reason: "reports_off"`: el profe ha quitado el botón (a los profes no les afecta) |
| 404 | `not_found` | la pregunta no existe o, en las rutas de profe, es del paquete de otro |
| 409 | `conflict` | `reason`: `changed_meanwhile` (con `details.item`, la de ahora), `too_few` o `use_editor` (con `details.editPath`) |
| 429 | `rate_limited` | `reason: "daily_limit"`: 10 avisos nuevos al día por alumno · sin `reason`: más de 20 peticiones por minuto (`retryAfterSeconds`) |

```json
{"error":{"code":"locked","message":"Ahora no se puede avisar desde aquí. Si algo está mal, díselo a tu profe.","details":{"reason":"reports_off"}}}
```

## 29. Torneo de ajedrez (`/api/chess-tournaments` y WebSocket)

Contrato entero: `docs/TORNEO-AJEDREZ.md` (§8, mensajes `ct_…`; la forma exacta de `ct_state` y `ct_boards`, en `tests/torneo-ajedrez-forma.js`). Todo con sesión; sin invitados.

| | |
|---|---|
| `GET /api/chess-tournaments/mine` | `{ tournaments: [Tarjeta], people }`: los míos sin acabar (creados, apuntado, o de una de mis clases) |
| `GET /api/chess-tournaments/group/:id` | `{ running: [Tarjeta], finished: [Acabado], people }`; solo el docente de esa clase (si no, 404) |
| `GET /api/chess-tournaments/:id` | `{ tournament, rounds, table, people }`; solo el docente que lo creó, y torneo de clase |
| `PATCH /api/chess-tournaments/:id` | `{ days?, perDay?, lesson?, minutes?, title? }` → `{ tournament }`. 400 con `details.field`; 409 si ya acabó. Con el torneo abierto, vale desde la ronda siguiente |
| `DELETE /api/chess-tournaments/:id` | `{ removed: true }`; 409 con `details.reason: 'open'`. Uno con Copa o medallas dadas no se borra de las vitrinas: se suelta de su docente y de su clase |

Las formas de `Tarjeta`, `Acabado` y del detalle están en la cabecera de `server/routes/chessTournaments.js`. La tarjeta lleva `played: [{ day, rounds, semis, final }]`, los días ya jugados con su fecha.
- `GET /api/tournaments/mine` suma `chess: [{ place: 1|2|3, at, month, title }]`, y la Copa va también en `cups` como `{ cup: 'ajedrez', title, day }`. `GET /api/profile/:username` → `tournamentCups` con `{ cup: 'ajedrez', month }`.
- `GET /api/online` y `GET /api/online/rooms/:code` cuentan el torneo de ajedrez solo con `?ajedrez=1` (`room.game: 'chessTournament'`); sin él, `client_outdated`.
- `GET /api/me` → `notices.chessTournament`: `{ code, phase, role }` del torneo abierto en el que está, o `null`.
- `DELETE /api/groups/:id` termina (sin Copa) los torneos de ajedrez sin acabar de esa clase.
- WebSocket: `ct_create` → `ct_made { id }` · `ct_open { id }` · `ct_join { id } | { code }` · `ct_board` · `ct_resume` · `ct_leave` · `ct_start` · `ct_do` · `ct_table` · `ct_missing` · `ct_look` → `ct_boards` · `ct_invite`. Sin pedir: `ct_state`, `ct_boards`, `ct_left { code, reason }`, `ct_opened { id, code, kind, title, round, stage }` (`round`: la que empieza) y `ct_invite`.

## 30. Emotes (`/api/emotes`)

Los dibujos animados que se mandan en las partidas ([`docs/EMOTES.md`](EMOTES.md)). Qué es cada uno (nombre, rareza, cómo se consigue, si pica) está en `shared/emotes.js`, que lee también el cliente; aquí, solo lo de cada
persona. Todas requieren sesión. Mandarlos en una sala, §20.2.9.

**Los que aún no están dibujados no existen** para nadie: no salen aquí, ni en la tienda, ni en los cofres, y no se dan. Al dibujar uno (`dibujo` en su fila del catálogo) lo recibe al entrar quien ya cumpla. Los
del clan esperan además a que haya clan.

### `GET /api/emotes`

Lo que hace falta para «Mis emotes». De paso le da los que ya tuviera ganados.

```json
{"wheel":["choca","hola","ostras","uf","pienso","aplauso","animo","encanta"],
 "emotes":[
  {"id":"choca","owned":true},
  {"id":"risa","owned":true},
  {"id":"piedra","owned":false,"progress":{"current":0,"target":500,"text":"0 de 500"}},
  {"id":"baile","owned":false,"progress":{"current":1,"target":20,"text":"Nivel 1 de 20"}},
  {"id":"hula","owned":false,"progress":{"current":0,"target":1,"text":"0 de 1"},"blocked":{"reason":"board_off","message":"Ahora no se puede: tu profe ha apagado El Gran Viaje."}},
  {"id":"sueno","owned":false,"price":{"currency":"coins","amount":350},"canAfford":false}],
 "nearest":"despegue",
 "pending":{"ids":["risa"],"before":false},
 "count":{"owned":10,"total":21}}
```

(Recortado: vienen todos los dibujados, en el orden de la mochila.)

| Campo | Significado |
|---|---|
| `wheel` | los ocho de su rueda, en orden. Siempre ocho y siempre suyos: el que se retire deja su hueco a uno de entrada |
| `emotes[]` | los de entrada, `owned: true`. Los de la clase (`clase` en el catálogo) solo vienen si está en alguna, es profe o ya los tiene |
| `byTeacher` | solo si `owned` es `true` por ser cuenta de profe (como en §4). El que no es suyo de verdad conserva su `progress` |
| `progress` | solo en los que faltan y se ganan jugando: `current` de `target` para la barra, y `text` ya escrito |
| `price`, `canAfford` | solo los de la tienda |
| `blocked` | solo si ahora no se puede conseguir porque el profe ha apagado ese modo: `<modo>_off` (`globe_off` si es el globo), con su frase |
| `nearest` | «El que tienes más cerca»: el que va más adelantado de los que se pueden ganar ahora jugando; `null` si no queda ninguno |
| `pending` | lo mismo que `notices.emotes` (§3): los que aún no se le han celebrado, o `null`. `before`: alguno ya lo tenía ganado antes de entrar |
| `count` | «Tienes 10 de 21», sin contar los de la clase ni los que solo tiene abiertos por ser profe |

### `PUT /api/emotes/wheel`

`{ "ids": [8] }`, en orden y sin repetir → `{ "wheel": [8] }`.
Errores: 400 `validation` si no son ocho o se repite alguno · 403 `locked` si alguno no es suyo (con cómo se consigue) · 404 `not_found` si no existe.

### `POST /api/emotes/seen`

`{ "ids": ["risa"] }` cuando se le han celebrado → `{ "pending": null }` (o lo que quede). Repetirlo, o decir uno que no tiene, no hace nada.

### Conseguirlos

- **Jugando**: llegan en `rewards.emotes` de lo que se acaba de hacer (§0.2). Lo que no devuelve premios (un premio del profe, un envío que termina un amigo) lo dice `notices.emotes` al volver a pedir `GET /api/me`.
- **En la tienda**: `POST /api/shop/buy` `{ "kind": "emote", "id": "sueno" }` (§5), solo con monedas: trae `rewards.emotes: ["sueno"]`. 409 `already_owned` si ya lo tiene (no se cobra) · 403 `locked` si ese no se vende ·
  400 `not_enough_coins` · 404 `not_found` si no existe.
- **En los cofres**: §6.

## 31. Mapa de juegos (`/api/games-menu`)

`PUT /favorites`, `POST /visit` y, para el profe, `GET /featured` y `PUT` · `DELETE /featured/:groupId`. Se lee en `notices.gamesMenu` de `GET /api/me`.
Formas, errores y reglas: [`docs/MAPA-JUEGOS.md`](MAPA-JUEGOS.md) §2 y §4.

## 32. Multiplica Birds (`/api/birds`)

`GET /save` → `{ rev, save }` y `PUT /save?rev=&writer=&seq=` → `{ rev }`, con el guardado en el cuerpo (`application/octet-stream`, con gzip o sin él). Solo con sesión, y solo la propia.
`400` si no tiene la forma de una partida, `409` con `reason: 'newer'` si en otro ordenador se ha guardado después, `413` si no cabe. Reglas: [`docs/BIRDS.md`](BIRDS.md) §4.

### Lo que paga

Reglas en [`docs/BIRDS.md`](BIRDS.md) §6. Con sesión, y solo lo propio. Todas admiten `?user=`, el número de la cuenta para la que se abrió el juego: si la sesión es de otra, `401`. Topes por minuto: 90 entre todas y 40 de lectura.

| Petición | Cuerpo | Contesta, además de `cuenta` |
|---|---|---|
| `GET /cuenta` | | Solo mira. Funciona con el juego apagado |
| `POST /entrar` | | `{ reserva: [run ×5] }`. Al abrir el juego; la primera vez deja el cofre de bienvenida |
| `POST /partidas` | `{ tipo, nivel }` | `{ run }`, sin `cuenta`. De profe, `run: null` |
| `POST /partidas/:run` | el resultado | `{ pago, reserva?: [run] }`. Repetido, el mismo `pago` |
| `POST /contar` | `{ descubrimientos?, reliquias?, cofres?, sello?, enemigos?, llaves?, bloques?, alas?, torre?, oleada?, album?: [id] }`, totales | `{ cofres, adornos, rewards }`: lo nuevo |
| `POST /cofres/:id` | | `{ sale: { adorno, trozos, junto, ayuda } \| null, rewards }`. Repetido, el mismo `sale` |
| `POST /adornos/comprar` | `{ adorno }` | `{ rewards }` |
| `POST /adornos/buscar` | `{ adorno }` | `{ junto, rewards }`. `junto`: ya tenía los trozos, y es suyo |
| `POST /ayudas/comprar` | `{ ayuda, clave }` | `{ rewards }` |
| `POST /ayudas/gastar` | `{ ayuda, clave }` | `{ gastada }`. `false`: no le quedaba |

`run` y `clave`: 16 cifras hexadecimales. `tipo`: `nivel` · `reto` (desafío, legendario o guarida) · `sinfin` (`torre` o `supervivencia`) · `entrenar` (sin `nivel`). `ayuda`: `pista` · `pajaro` · `escudo`.

**El resultado:**

```json
{ "tipo": "nivel", "nivel": "1-1", "fin": "gana", "estrellas": 3, "bote": 7, "dificultad": "facil", "tabla": 10,
  "respuestas": [{ "a": 2, "b": 7, "dicho": 14, "ms": 2500 }, { "a": 7, "b": 8, "dicho": 8, "falta": "b" }, { "a": 3, "b": 4, "dicho": null, "candado": true }],
  "enemigos": 4, "pajaros": ["red", "blue"], "objetos": 1 }
```

`fin`: `gana` · `pierde` · `sale`. `tabla`: 10 o 12. `dificultad`: `facil` · `medio` · `dificil` · `experto`. `falta`: qué número se preguntaba. `candado`: era de un cofre escondido. Los tres últimos campos son opcionales y solo sirven para las misiones.

**`pago`:** `{ vale, motivo, falta, frase, monedas, xp, partes: [{ que, monedas }], tope, nuevo, algoNuevo, bien, mal, candados: { abiertos, parado }, cofres, adornos, rewards }`.

- `motivo`: `null` si vale, o `cerrado` · `cuentas` · `tiempo` · `profe`. `falta`: el nivel que hay que superar antes. `frase`: lo que se enseña, o `null`.
- `monedas` es lo que ha entrado de verdad. `partes` (`estrellas`, `operaciones`, `bote`, `jefe`, `repetir`) es antes del tope de toda la web; si ese tope ha cortado, `rewards.coinsCapped`.
- `tope`: `null` · `repetir` · `dia`. `candados.parado`: `null` · `hoy` · `todo`.
- `rewards`: la misma forma que en los demás juegos: **ya incluye** esas monedas y esa experiencia, y los logros, misiones y niveles que hayan salido.

**`cuenta`:**

```json
{ "profe": false, "monedas": 182, "candados": { "candados": 1, "calculo": 2, "cuenta": 4 }, "faltanParaGran": 2, "todo": false,
  "hoy": { "dia": "2027-01-08", "monedas": 32, "repetir": 0, "xp": 40, "xpRepetir": 0, "cofresRepitiendo": 0 },
  "cofres": [{ "id": 7, "motivo": "mundo:1", "clase": "gran", "dibujo": "legendario" }],
  "adornos": ["hat_party"], "busca": "glasses_star", "trozos": 8,
  "ayudas": { "pista": 1, "pajaro": 0, "escudo": 0 }, "compradas": { "pista": 1, "pajaro": 0, "escudo": 0 },
  "estrellas": { "1-1": 3 }, "mundos": [], "retos": {}, "legendarios": [], "guaridas": [], "pajaros": ["red"], "dichos": { "album": [], "sello": 2 } }
```

`cofres`: los que están sin abrir; `dibujo`: `madera` · `plata` · `oro` · `epico` · `legendario`. `retos`: medalla de cada desafío. Con `profe`, `adornos` y `pajaros` son todos y nada es suyo.

**En el perfil:** `profile.birds` = `{ mundo, estrellas, niveles, adornos }`, solo para uno mismo y sus amigos; `null` a los demás y si no ha superado ningún nivel.

Errores: `400 not_enough_coins` · `403 locked` con `reason`: `mode_off` (apagado), `solo-jugando`, `espera-a-su-mundo` · `404` si no existe, o con `reason: 'run'` si el número no es suyo o se ha olvidado · `409 already_owned` (con `reason: 'by_teacher'` si es profe) · `409 conflict` con `reason`: `llena`, `tope-del-dia` · `400` con `reason: 'otra'` si el número es de otro nivel.

## 33. Operation Royale (`/api/royale`)

`GET /save` → `{ rev, save, clase, cuenta, nueva? }` · `PUT /save?user=&rev=&writer=&seq=` → `{ rev, cuenta, quedan?, corrige? }`, con la partida y lo hecho desde la última vez en el cuerpo (`application/octet-stream`, con gzip o sin él). Es la única puerta de sus monedas: paga, cobra y sortea el servidor. Solo con sesión, y solo lo propio.
`400` si no tiene la forma de una partida o trae una orden que no vale, o menos de lo que ya había, `409` con `reason: 'newer'` si en otro ordenador se ha guardado después o `'cero'` si su profe la ha puesto a cero, `413` si no cabe. Con `cero: true`, `GET` avisa de eso mismo a quien no estaba. A un profe, `GET` le da siempre una con todo abierto en `nueva`, y de lo que mande no se guarda nada. Mensaje: `royale_cero`, a quien le acaban de poner a cero la partida. `PUT /clase` es lo que pone un profe para sus clases. Reglas: [`docs/ROYALE.md`](ROYALE.md) §4 y §6.

**En línea** (docs/ROYALE-EN-LINEA.md). La batalla va por el WebSocket (`canal=royale`). Con el juego en línea cerrado, las de profe responden `404`, menos `GET /linea`.

| | quién | |
|---|---|---|
| `GET /encargos?sala=<id>` | sesión | lo que tiene sin cobrar → `{ encargos, nada?, mazo? }`. `nada` (`llenas`, `noVale`, `sinAcabar`): esa batalla no da premio, y por qué. `mazo`: no se le ha dejado entrar, y por qué carta. 90 por minuto |
| `GET /linea` | profe | sus clases → `{ abierto, cursoNuevo, clases: [{ id, nombre, cerrada, curso, dentro: [{ apodo, estado, con }] }] }`; `estado`: `sala`, `buscando` o `jugando` |
| `PUT /linea/:id` | profe | `{ cerrada }` → la clase. Cerrada, nadie entra ni busca; las batallas en marcha se acaban |
| `POST /linea/:id/curso` | profe | curso nuevo: las copas en línea de todos, a cero → la clase |
| `GET /clanes/:id` | profe | los clanes de esa clase → `{ max, clanes: [{ id, nombre, escudo, entrar, guerra, miembros }], sueltos }`. Las tres siguientes contestan lo mismo, ya cambiado |
| `PATCH /clanes/:id/:clan` | profe | `{ nombre }` |
| `DELETE /clanes/:id/:clan` | profe | borra el clan |
| `PUT /clanes/:id/alumnos/:alumno` | profe | `{ clan }`, o `null` para sacarlo |

## 34. El clan de la clase (`/api/clan`, `/api/groups/:id/clan` y WebSocket)

Rutas, mensajes y errores, en `docs/CLAN.md` §16; los permisos, en §3. Nada que ver con `/api/royale/clanes`. A quien no es de la clase, o con el clan apagado, 404 `clan_off`. Las que aún no están hechas, 501 `not_ready` después de mirar los permisos.

`GET /api/me` → `notices.clans: [{ groupId, name, className, shield, border, level, dot }]`, vacía sin clan y en las cuentas de profe. Las clases de `GET /api/groups…` llevan `clan: true` solo si tienen el clan encendido. `class_approved` lleva entonces `clan: true`, y `messages: false` si los mensajes escritos están apagados.
