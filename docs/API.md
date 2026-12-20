# TriviGalaxia — API del servidor

Referencia exacta de lo que el servidor ofrece al cliente: REST bajo `/api` y WebSocket en `/ws`.
Los ejemplos JSON están copiados de respuestas reales.

> **Para quien edite este documento**: cada área tiene su sección (marcada con
> `<!-- área: ... -->`). Edita **solo la tuya**; sustituye el texto «Pendiente» por tus rutas con
> método, cuerpo, respuesta de ejemplo real y errores. Las secciones 0–4 y 20.1 son de la base.

Índice: [0 Convenciones](#0-convenciones) · [1 Salud](#1-salud) · [2 Cuentas `auth`](#2-cuentas-apiauth) ·
[3 Jugador `me`](#3-jugador-apime) · [4 Planetas `packs`](#4-planetas-apipacks) · 5–19 resto de áreas ·
[20 WebSocket](#20-websocket-ws)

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
| 400 | `validation` | dato que falta o no es válido (`details.field`), JSON mal formado |
| 400 | `not_enough_coins` / `not_enough_gems` | saldo insuficiente |
| 401 | `unauthorized` | hace falta sesión (o ha caducado) → ir a la pantalla de entrada |
| 401 | `invalid_credentials` / `invalid_recovery` | apodo/contraseña o apodo/código incorrectos |
| 403 | `forbidden` | no permitido (otro origen, zona de administradores...) |
| 403 | `locked` | todavía no desbloqueado |
| 404 | `not_found` | no existe (también rutas de `/api` desconocidas) |
| 409 | `conflict` | choca con el estado actual (apodo ocupado, ya no se puede...) |
| 409 | `already_owned` | ya lo tienes |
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

Límites de frecuencia generales: 3000 peticiones/min por IP y 300/min por usuario (los
específicos se indican en cada ruta).

### 0.2 El objeto `rewards`

Toda acción que da premios devuelve un objeto `rewards` con **siempre** estas claves:

```json
{"coins":10,"gems":0,"xp":260,
 "levelUps":[{"level":2,"rewards":{"coins":50,"gems":1,"chests":[],"items":[],"packs":["nivel"]}},
             {"level":3,"rewards":{"coins":50,"gems":1,"chests":[],"items":[{"kind":"title","id":"curioso"}],"packs":[]}}],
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
| `levelUps` | una entrada por nivel subido, con el premio **de ese nivel** (`coins`, `gems`, `chests`, `items`, `packs`). No está sumado en los totales de arriba: se anima aparte |
| `powerups` | comodines ganados `{ id: cantidad }` (ids de `POWERUPS`) |
| `chests` | **tipos** de cofre ganados (`wood`/`silver`/`gold`), uno por cofre; quedan pendientes de abrir |
| `items` | cosméticos nuevos `{ kind: 'avatar'\|'frame'\|'theme'\|'title', id }` |
| `packs` | ids de planetas recién conseguidos |
| `achievements` | logros conseguidos `{ id, name, icon, tier }` (ver §9) |
| `missions` | misiones completadas `{ id, ... }` (ver §8) |
| `coinsCapped` | solo aparece (`true`) si el tope diario de monedas por partidas recortó el premio |

### 0.3 El objeto `wallet`

Las respuestas con `rewards` van acompañadas de `wallet`, los saldos y el nivel **ya
actualizados** (incluye lo de `levelUps`), para refrescar el marcador sin otra petición:

```json
{"coins":260,"gems":7,"xp":260,"level":3,"xpInLevel":10,"xpToNext":200,"trophies":0}
```

---

## 1. Salud

<!-- área: base -->

### `GET /healthz`

Sin autenticación. Para el balanceador o el contenedor.

```json
{"ok":true,"name":"trivigalaxia","uptimeSeconds":1,"packs":22,"time":"2026-12-20T15:30:12.286Z"}
```

`packs` = planetas cargados correctamente.

---

## 2. Cuentas (`/api/auth`)

<!-- área: base -->

Apodo: 3–16 caracteres, letras (con tildes y ñ), números y `_`; sin palabras malsonantes; único sin
distinguir mayúsculas ni tildes. Contraseña: 6–64 caracteres. Sin correo electrónico.

### `GET /api/auth/available?username=<apodo>`

¿Se puede usar este apodo? Siempre `200`. Límite: 60/min por IP.

```json
{"available":true}
{"available":false,"reason":"invalid","message":"El apodo debe tener entre 3 y 16 letras o números, sin espacios."}
{"available":false,"reason":"bad_word","message":"Ese apodo no vale. ¡Elige otro más simpático!"}
{"available":false,"reason":"taken","message":"Ese apodo ya lo tiene otro jugador. ¡Prueba con otro!"}
```

Errores: `400 validation` si falta `username`.

### `POST /api/auth/register`

Crea la cuenta e inicia sesión (envía la cookie). Límite: 60/h por IP.

Cuerpo:

```json
{"username":"Luna_7","password":"secreto123","grade":3,"avatar":"michi"}
```

| Campo | Tipo | Notas |
|---|---|---|
| `username` | texto | ver reglas arriba |
| `password` | texto | 6–64 caracteres |
| `grade` | entero 1–6 | curso de primaria |
| `avatar` | texto, opcional | uno de los avatares iniciales (los de `obtain: free` en `shared/catalog.js`: `lumi`, `bolt`, `michi`, `pompa`, `coco`, `zip`); por defecto `lumi` |

Respuesta `200`:

```json
{"user":{"id":1,"username":"Luna_7","grade":3,"coins":150,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0,"bestTrophies":0,"league":"bronce","equipped":{"avatar":"michi","frame":"basico","theme":"galaxia","title":"novato"},"streak":{"current":1,"best":1,"lastDay":"2026-12-20","shieldAvailable":true},"stars":0,"ownedPacks":["mates","lengua","naturaleza","cultura"],"powerups":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0},"settings":{"sound":true,"music":true,"sfxVolume":80,"musicVolume":50,"voice":false,"reduceMotion":false,"dyslexiaFont":false,"highContrast":false,"largeText":false,"difficulty":"auto","lastMode":null,"lastPacks":[]},"flags":{},"permissions":{"online":"all","hasAdultPin":false,"breakMinutes":45},"isAdmin":false,"createdAt":"2026-12-20T15:30:12.362Z"},
 "newDay":{"streak":1,"previousStreak":0,"shieldUsed":false,"streakLost":false,"rewards":{"coins":0,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]}},
 "recoveryCode":"PERLA-MAR-4653"}
```

- `user`: igual que en `GET /api/me` (§3).
- `newDay`: ver §3 (en el registro siempre viene, con racha 1).
- `recoveryCode`: **solo se enseña esta vez**. Hay que pedir al niño que lo apunte en papel; es la
  única forma de recuperar la cuenta. Formato `PALABRA-PALABRA-1234`.

Errores:

```json
{"error":{"code":"conflict","message":"Ese apodo ya lo tiene otro jugador. ¡Prueba con otro!","details":{"field":"username"}}}
{"error":{"code":"validation","message":"La contraseña debe tener al menos 6 caracteres.","details":{"field":"password"}}}
{"error":{"code":"validation","message":"«curso» debe ser entre 1 y 6.","details":{"field":"grade"}}}
{"error":{"code":"validation","message":"Elige uno de los avatares iniciales.","details":{"field":"avatar"}}}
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
`429 rate_limited` (8 fallos seguidos con el mismo apodo lo bloquean 10 minutos; 100 intentos / 5 min por IP).

### `POST /api/auth/logout`

Sin cuerpo. Cierra la sesión de este dispositivo y borra la cookie. Funciona aunque no haya sesión.

```json
{"ok":true}
```

### `POST /api/auth/recover`

Pone una contraseña nueva usando el código de recuperación. El código usado deja de valer: la
respuesta trae uno **nuevo** que hay que volver a apuntar. Se cierran todas las sesiones
anteriores y se inicia una nueva.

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
`newPassword`), `429 rate_limited` (5 fallos por apodo y hora; 30 intentos/h por IP).

---

## 3. Jugador (`/api/me`)

<!-- área: base -->

Todas requieren sesión (`401 unauthorized` si no).

### `GET /api/me`

Todo lo que necesita la pantalla principal, en una llamada.

```json
{"user":{"id":1,"username":"Luna_7","grade":3,"coins":150,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0,"bestTrophies":0,"league":"bronce","equipped":{"avatar":"michi","frame":"basico","theme":"galaxia","title":"novato"},"streak":{"current":1,"best":1,"lastDay":"2026-12-20","shieldAvailable":true},"stars":0,"ownedPacks":["mates","lengua","naturaleza","cultura"],"powerups":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0},"settings":{"sound":true,"music":true,"sfxVolume":80,"musicVolume":50,"voice":false,"reduceMotion":false,"dyslexiaFont":false,"highContrast":false,"largeText":false,"difficulty":"auto","lastMode":null,"lastPacks":[]},"flags":{},"permissions":{"online":"all","hasAdultPin":false,"breakMinutes":45},"isAdmin":false,"createdAt":"2026-12-20T15:30:12.362Z"},
 "notices":{"chests":0},
 "newDay":null,
 "day":"2026-12-20","week":"2026-W51","nextDayInMs":26987550,"serverTime":"2026-12-20T15:30:12.450Z"}
```

`user`:

| Campo | Significado |
|---|---|
| `id`, `username`, `grade` | identidad y curso (1–6) |
| `coins`, `gems` | saldos |
| `xp`, `level`, `xpInLevel`, `xpToNext` | XP total, nivel, XP dentro del nivel actual y XP que pide el nivel actual para pasar al siguiente (barra = `xpInLevel / xpToNext`; en el nivel máximo `xpToNext` es 0) |
| `trophies`, `bestTrophies`, `league` | trofeos online, máximo histórico e id de liga (`LEAGUES` en `shared/constants.js`) |
| `equipped` | `{ avatar, frame, theme, title }` (ids de `shared/catalog.js`) |
| `streak` | racha de días: `current`, `best`, `lastDay`, `shieldAvailable` (queda el protector de este mes) |
| `stars` | estrellas de Aventura totales |
| `ownedPacks` | ids de los planetas que tiene (incluye los gratuitos) |
| `powerups` | comodines en inventario, siempre con todas las claves |
| `settings` | ajustes (ver `PATCH /api/me/settings`) |
| `flags` | marcas de «ya visto» (ver `POST /api/me/flags`) |
| `permissions` | control parental: `online` (`all` / `private-only` / `off`), `hasAdultPin`, `breakMinutes` (aviso de descanso; 0 = desactivado) |
| `isAdmin` | puede ver la zona de administración |
| `createdAt` | fecha de alta |

`notices`: avisos/contadores para los globos de la pantalla principal. Cada área añade sus claves
y las documenta en su sección; la base aporta `chests` (cofres sin abrir). Un aviso que falle en el
servidor vale `null`.

`newDay`: no es `null` **solo en la primera petición autenticada de cada día de juego** (puede
llegar aquí o en la respuesta de login/registro/recuperación). Sirve para animar la racha:

```json
{"streak":2,"previousStreak":1,"shieldUsed":false,"streakLost":false,
 "rewards":{"coins":0,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":["racha"],"achievements":[],"missions":[]}}
```

- `streak` / `previousStreak`: racha de días después y antes de hoy.
- `shieldUsed`: se saltó un día y el protector mensual ha salvado la racha.
- `streakLost`: la racha se ha roto y vuelve a 1.
- `rewards`: lo desbloqueado al contar el día (planetas por racha, logros...). No incluye la
  recompensa diaria, que se reclama aparte (§7).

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
| `reduceMotion` | booleano | `false` |
| `dyslexiaFont` | booleano | `false` |
| `highContrast` | booleano | `false` |
| `largeText` | booleano | `false` |
| `difficulty` | `1`, `2`, `3` o `"auto"` | `"auto"` (dificultad preferida) |
| `lastMode` | id de modo individual (`classic`, `timeattack`, `survival`, `adventure`, `daily`, `review`) o `null` | `null` |
| `lastPacks` | array de ids de planeta (máx. 30, sin repetir) | `[]` |

```json
// PATCH /api/me/settings  {"music":false,"sfxVolume":60,"difficulty":2,"lastPacks":["mates","lengua"]}
{"settings":{"sound":true,"music":false,"sfxVolume":60,"musicVolume":50,"voice":false,"reduceMotion":false,"dyslexiaFont":false,"highContrast":false,"largeText":false,"difficulty":2,"lastMode":null,"lastPacks":["mates","lengua"]}}
```

Errores (`400 validation`; si alguna clave falla no se guarda ninguna; un cuerpo vacío `{}` también es `validation`):

```json
{"error":{"code":"validation","message":"«sfxVolume» debe ser entre 0 y 100.","details":{"field":"sfxVolume"}}}
{"error":{"code":"validation","message":"El ajuste «volumen» no existe.","details":{"field":"volumen"}}}
```

### `PATCH /api/me/grade`

Cuerpo: `{"grade":4}` (entero 1–6). Respuesta: `{"grade":4}`. Error: `400 validation` (`field: "grade"`).

### `POST /api/me/flags`

Guarda una marca booleana de «ya visto». Claves admitidas: `tutorialDone`, `adventureIntroSeen`,
`onlineIntroSeen`, `shopIntroSeen`, `classIntroSeen`, `reviewIntroSeen`, `customPacksIntroSeen`.

```json
// POST /api/me/flags  {"key":"tutorialDone","value":true}
{"flags":{"tutorialDone":true}}
```

Error: `400 validation` (`field: "key"` si la clave no está en la lista; `field: "value"` si no es booleano).

### `POST /api/me/password`

Cambia la contraseña. Cierra las sesiones de los demás dispositivos; esta sigue abierta.
Límite: 10/h por usuario.

Cuerpo: `{"currentPassword":"secreto123","newPassword":"nueva12345"}` → `{"ok":true}`

Errores:

```json
{"error":{"code":"validation","message":"La contraseña actual no es correcta.","details":{"field":"currentPassword"}}}
```

`400 validation` (`field`: `currentPassword` o `newPassword`), `429 rate_limited`.

---

## 4. Planetas (`/api/packs`)

<!-- área: base -->

Los planetas son los del manifiesto `content/packs.manifest.json` que se han cargado bien.

### `GET /api/packs`

Con sesión: todos los planetas con el estado del jugador.

```json
{"packs":[ {...}, {...} ],
 "totals":{"total":22,"owned":4,"stars":0,"maxStars":660},
 "trial":{"available":true,"usedPackId":null}}
```

Cada planeta (ejemplos reales de varios tipos de desbloqueo):

```json
{"id":"mates","order":1,"name":"Planeta Númerix","subject":"Matemáticas","description":"Números, sumas, restas, multiplicaciones, divisiones, fracciones y problemas.","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","unlock":{"type":"free"},"questionCounts":{"1":30,"2":30,"3":30},"owned":true,"unlockProgress":{"type":"free","owned":true,"current":1,"target":1,"done":true},"adventure":{"stars":0,"maxStars":30,"levelsCleared":0,"levels":10,"bossBeaten":false}}

{"id":"animales","order":5,"name":"Planeta Fauna","subject":"Mundo animal","description":"Mamíferos, aves, reptiles, insectos... ¿Qué comen? ¿Dónde viven?","emoji":"🦁","colors":["#FFB86B","#E07A1F","#7CF5C4"],"style":"spots","unlock":{"type":"coins","price":500},"questionCounts":{"1":30,"2":30,"3":30},"owned":false,"unlockProgress":{"type":"coins","owned":false,"current":150,"target":500,"done":false,"price":500},"adventure":{"stars":0,"maxStars":30,"levelsCleared":0,"levels":10,"bossBeaten":false}}

{"id":"oceanos", "...":"...", "unlock":{"type":"level","value":8},"owned":false,"unlockProgress":{"type":"level","owned":false,"current":1,"target":8,"done":false,"value":8}, "...":"..."}

{"id":"logica", "...":"...", "unlock":{"type":"stars","value":60},"owned":false,"unlockProgress":{"type":"stars","owned":false,"current":0,"target":60,"done":false,"value":60}, "...":"..."}

{"id":"records", "...":"...", "unlock":{"type":"achievement","value":"aciertos-500"},"owned":false,"unlockProgress":{"type":"achievement","owned":false,"current":0,"target":1,"done":false,"value":"aciertos-500"}, "...":"..."}
```

| Campo | Significado |
|---|---|
| `id`, `order`, `name`, `subject`, `description`, `emoji`, `colors` (3), `style` | metadatos del manifiesto |
| `unlock` | cómo se consigue: `{type:"free"}`, `{type:"coins",price}`, `{type:"gems",price}`, `{type:"level",value}`, `{type:"stars",value}`, `{type:"streak",value}`, `{type:"achievement",value:"<id de logro>"}` |
| `questionCounts` | nº de preguntas por dificultad `{"1":n,"2":n,"3":n}` |
| `owned` | el jugador lo tiene (los gratuitos, siempre) |
| `unlockProgress` | progreso hacia el desbloqueo, con la misma forma para todos los tipos: `current` / `target` (en level/stars/streak `current` nunca pasa de `target`), `done` (cumple el requisito), y `price` o `value` copiados de `unlock`. En `coins`/`gems`, `current` es el saldo del jugador y `done` significa «le llega para comprarlo» (la compra es en la tienda, §5). En `streak`, `current` es la **mejor** racha. Los de tipo level/stars/streak/achievement se conceden solos al cumplirse |
| `adventure` | campaña en ese planeta: `stars` (0–30), `maxStars`, `levelsCleared`, `levels` (10) y `bossBeaten` |

`totals`: planetas totales y propios, estrellas conseguidas y máximas. `trial`: «prueba del día»
(una partida al día con un planeta bloqueado): `available` si aún no se ha usado hoy y
`usedPackId` con el planeta probado.

**Sin sesión** devuelve solo metadatos: en cada planeta `owned: false`, `unlockProgress: null`,
`adventure: null`; y `totals: null`, `trial: null`.

### `GET /api/packs/:id`

Un planeta, con la misma forma: `{"pack":{...}}`. Error: `404 not_found`
(`{"error":{"code":"not_found","message":"Ese planeta no existe."}}`).

Las preguntas nunca se sirven por aquí: llegan una a una dentro de una partida (§10), sin la
respuesta correcta.

---

## 5. Tienda (`/api/shop`)

<!-- área: economía/meta -->

Pendiente.

## 6. Inventario y cofres (`/api/inventory`)

<!-- área: economía/meta -->

Pendiente.

## 7. Recompensa diaria y ruleta (`/api/daily`)

<!-- área: economía/meta -->

Pendiente.

## 8. Misiones (`/api/missions`)

<!-- área: economía/meta -->

Pendiente.

## 9. Logros (`/api/achievements`)

<!-- área: economía/meta -->

Pendiente.

## 10. Partidas individuales (`/api/games`)

<!-- área: partidas individuales -->

Pendiente.

## 11. Aventura (`/api/adventure`)

<!-- área: partidas individuales -->

Pendiente.

## 12. Repaso y estadísticas (`/api/review`, `/api/stats`)

<!-- área: partidas individuales -->

Pendiente.

## 13. Clasificaciones (`/api/leaderboards`)

<!-- área: extras -->

Pendiente.

## 14. Amigos (`/api/friends`)

<!-- área: extras -->

Pendiente.

## 15. Perfil público (`/api/profile/:username`)

<!-- área: extras -->

Pendiente.

## 16. Paquetes propios (`/api/custom-packs`)

<!-- área: extras -->

Pendiente.

## 17. Zona de adultos (`/api/adults`)

<!-- área: extras -->

Pendiente.

## 18. Administración (`/api/admin`)

<!-- área: extras -->

Pendiente.

## 19. Otros

<!-- área: quien lo necesite -->

Pendiente.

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

**Cierres**:

| Código | Significado | Qué hacer |
|---|---|---|
| 1001 | el servidor se reinicia | reconectar con espera creciente |
| 1008 | demasiados mensajes (abuso del límite) | no reconectar en bucle |
| 1009 | mensaje demasiado grande | error de programación |
| 4001 | sustituida: el mismo jugador abrió demasiadas conexiones (máx. 6) y se cierra la más antigua | no reconectar automáticamente |
| 4002 | expulsado por el servidor (lo usa el módulo de tiempo real) | según el caso |

El servidor comprueba cada 30 s que la conexión sigue viva (ping/pong del protocolo WebSocket, lo
contesta el navegador solo) y cierra las muertas.

### 20.2 Presencia, salas, emparejamiento y partida online

<!-- área: tiempo real -->

Pendiente.
