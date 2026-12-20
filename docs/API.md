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

**Avisos de `GET /api/me` → `notices` que aporta el área de economía y metajuego** (ejemplo real:
`{"achievements":1,"dailyReward":true,"wheel":true,"friendRequests":0,"missions":3,"soloGame":null,"dailyChallenge":true,"review":0,"chests":0}`):

| Clave | Tipo | Significado | Se apaga con |
|---|---|---|---|
| `dailyReward` | booleano | la recompensa diaria de hoy está sin reclamar | `POST /api/daily/claim` (§7) |
| `wheel` | booleano | queda tirada de ruleta hoy | `POST /api/daily/wheel/spin` (§7) |
| `chests` | número | cofres sin abrir (lo aporta la base) | `POST /api/inventory/chests/:id/open` (§6) |
| `missions` | número | misiones completadas sin reclamar | `POST /api/missions/:id/claim` o `claim-all` (§8) |
| `achievements` | número | logros conseguidos que aún no ha visto | `POST /api/achievements/seen` (§9) |
| `friendRequests` | número | solicitudes de amistad recibidas pendientes | aceptar o rechazar (§14) |

Todas requieren sesión (`401 unauthorized` si no). La tienda nunca regala nada: el servidor
comprueba el precio, el saldo y que el artículo se venda; el cliente solo dice **qué** quiere.

### `GET /api/shop`

Catálogo completo para el jugador, con el estado de cada artículo.

```json
{"day":"2026-12-20",
 "offer":{"kind":"theme","id":"caramelo","name":"Caramelo","basePrice":600,"currency":"coins","price":420,"discountPercent":30,"owned":false,"canAfford":false,"endsInMs":24370440},
 "packs":[
  {"id":"mates","order":1,"name":"Planeta Númerix","subject":"Matemáticas","description":"Números, sumas, restas, multiplicaciones, divisiones, fracciones y problemas.","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","unlock":{"type":"free"},"questionCounts":{"1":30,"2":30,"3":30},"owned":true,"unlockProgress":{"type":"free","owned":true,"current":1,"target":1,"done":true},"state":"owned","price":null,"canAfford":false,"howTo":"Es gratis: lo tienes desde el principio."},
  {"id":"animales","order":5,"name":"Planeta Fauna","subject":"Mundo animal","description":"Mamíferos, aves, reptiles, insectos... ¿Qué comen? ¿Dónde viven?","emoji":"🦁","colors":["#FFB86B","#E07A1F","#7CF5C4"],"style":"spots","unlock":{"type":"coins","price":500},"questionCounts":{"1":30,"2":30,"3":30},"owned":false,"unlockProgress":{"type":"coins","owned":false,"current":150,"target":500,"done":false,"price":500},"state":"buyable","price":{"currency":"coins","amount":500,"base":500,"onOffer":false},"canAfford":false,"howTo":"Se compra en la tienda por 500 monedas."},
  {"id":"oceanos","order":19,"name":"Planeta Abisal","subject":"Océanos y mares","description":"Ballenas, tiburones, arrecifes, mareas y los secretos del fondo marino.","emoji":"🐋","colors":["#00B4D8","#03045E","#90E0EF"],"style":"ice","unlock":{"type":"level","value":8},"questionCounts":{"1":30,"2":30,"3":30},"owned":false,"unlockProgress":{"type":"level","owned":false,"current":1,"target":8,"done":false,"value":8},"state":"locked","price":null,"canAfford":false,"howTo":"Se consigue al llegar al nivel 8."}],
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
 "wallet":{"coins":150,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0}}
```

(El ejemplo está recortado: `packs` trae **todos** los planetas, `items.frame|theme|title` todos
los cosméticos de `shared/catalog.js` en su orden, y `powerups` los cinco comodines.)

| Campo | Significado |
|---|---|
| `packs[]` | misma forma que `GET /api/packs` (§4) más `state`, `price`, `canAfford`, `howTo` |
| `items.<kind>[]` | entrada del catálogo (`kind`, `id`, `name`, `rarity`, `obtain`) más `owned`, `equipped`, `state`, `price`, `canAfford`, `howTo`; los de nivel llevan además `progress: { current, target }` |
| `state` | `"owned"` (ya es suyo) · `"buyable"` (se vende por monedas o gemas) · `"locked"` (no se vende: se consigue como dice `howTo`) |
| `price` | `null` si no es comprable. En planetas y cosméticos: `{ currency: "coins"\|"gems", amount, base, onOffer }` (`amount` = lo que cuesta **hoy**, `base` = precio normal, `onOffer` = es la oferta del día). En comodines y cofres: `{ currency, amount }` por unidad |
| `canAfford` | es comprable y el saldo actual llega para una unidad |
| `howTo` | frase lista para enseñar: cómo se consigue |
| `powerups[].owned` / `maxQty` | cuántos tiene y cuántos puede comprar de una vez (1–10; menos si está cerca del tope de 99 por tipo; 0 = no caben más) |
| `chests[].loot` | líneas de texto con lo que puede salir; `maxQty` máximo por compra (5; 0 = no se vende) |
| `offer` | **oferta del día**: un planeta o cosmético de monedas al −30 % (`price` = `basePrice` × 0,7 redondeado). Es la misma para todos los jugadores y cambia con el día de juego (`endsInMs` = milisegundos que le quedan). `owned`: este jugador ya lo tiene. `null` si no hubiera nada que ofertar |

### `POST /api/shop/buy`

Cuerpo: `{ "kind": "pack"|"avatar"|"frame"|"theme"|"title"|"powerup"|"chest", "id": "<id>", "qty": 1 }`.
`qty` es opcional (por defecto 1): entero 1–10 para comodines, 1–5 para cofres (`silver`, `gold`) y
solo 1 para planetas y cosméticos. El precio lo pone el servidor (con la oferta del día si toca).

```json
{"kind":"powerup","id":"fifty","qty":2}
```

```json
{"purchase":{"id":6,"kind":"powerup","itemId":"fifty","qty":2,"currency":"coins","price":120,"basePrice":120,"offer":false},
 "rewards":{"coins":30,"gems":0,"xp":0,"levelUps":[],"powerups":{"fifty":2},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primera-compra","name":"De compras","icon":"🛒","tier":1,"tierName":"unico","description":"Compra algo en la tienda.","reward":{"coins":30,"gems":0}}],"missions":[]},
 "wallet":{"coins":60,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0}}
```

Comprar un planeta (`{"kind":"pack","id":"animales"}`):

```json
{"purchase":{"id":7,"kind":"pack","itemId":"animales","qty":1,"currency":"coins","price":500,"basePrice":500,"offer":false},
 "rewards":{"coins":60,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":["animales"],"achievements":[{"id":"primer-planeta","name":"Nuevo mundo","icon":"🪐","tier":1,"tierName":"unico","description":"Consigue un planeta nuevo.","reward":{"coins":60,"gems":0}}],"missions":[]},
 "wallet":{"coins":2730,"gems":45,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0}}
```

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
{"error":{"code":"not_found","message":"Ese planeta no existe."}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `kind`/`id`/`qty` ausentes o no válidos (`details.field`); `qty` distinto de 1 en planetas y cosméticos; más de 5 cofres |
| 400 | `not_enough_coins` / `not_enough_gems` | no llega el saldo (no se cobra nada) |
| 403 | `locked` | existe pero no se vende (se consigue por nivel, estrellas, racha, logro, liga o cofre; el cofre de madera) |
| 404 | `not_found` | ese planeta, objeto, comodín o cofre no existe |
| 409 | `already_owned` | ya tiene ese planeta o cosmético |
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
- `counts`: cuántos tiene de cada tipo, para «6 / 28».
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
 "wallet":{"coins":2274,"gems":30,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0}}
```

Un cofre de oro en el que el objeto ha salido **repetido** (se convierte en monedas):

```json
{"chest":{"id":9,"type":"gold","name":"Cofre de oro","icon":"👑"},
 "contents":[{"type":"coins","amount":537},{"type":"powerup","id":"double","qty":2},{"type":"powerup","id":"skip","qty":1},{"type":"gems","amount":5},
             {"type":"item","kind":"avatar","id":"galaxia","name":"Galaxia","rarity":"legendario","duplicate":true,"coins":600}],
 "rewards":{"coins":1137,"gems":5,"xp":0,"levelUps":[],"powerups":{"double":2,"skip":1},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":3128,"gems":597,"xp":110,"level":2,"xpInLevel":10,"xpToNext":150,"trophies":0}}
```

`contents` es la lista para **animar la apertura**, en el orden en que debe aparecer:

| `type` | Campos | Significado |
|---|---|---|
| `coins` | `amount` | monedas |
| `gems` | `amount` | gemas |
| `powerup` | `id`, `qty` | comodines (`id` de `POWERUPS`) |
| `item` | `kind`, `id`, `name`, `rarity`, `duplicate`, `coins` | cosmético. Si `duplicate` es `true` ya lo tenía y recibe `coins` a cambio (común 60, raro 150, épico 300, legendario 600); si es `false`, `coins` vale 0 y el objeto es nuevo |
| `pack` | `id`, `name`, `emoji` | ¡un planeta nuevo! (solo cofre de oro, de entre los de pago que aún no tiene) |

`rewards` es la suma de todo lo anterior (más los logros que haya provocado abrirlo) y `wallet` el
saldo resultante.

Qué puede salir:

| Cofre | Contenido |
|---|---|
| `wood` | 40–120 monedas; 30 % de 1 comodín |
| `silver` | 120–300 monedas; 1–2 comodines; 20 % de 1–3 gemas; 15 % de un objeto común o raro |
| `gold` | 300–600 monedas; 2–3 comodines; 3–8 gemas; un objeto legendario (8 %) o raro/épico (40 %); 4 % de un planeta de pago nuevo |

Errores: `400 validation` (`:id` no es un número entero positivo) y `404 not_found` si el cofre no
existe, es de otro jugador o ya se abrió:

```json
{"error":{"code":"not_found","message":"Ese cofre no está en tu colección."}}
```

## 7. Recompensa diaria y ruleta (`/api/daily`)

<!-- área: economía/meta -->

Todas requieren sesión. La **racha de días** la cuenta la base en la primera petición del día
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
 "wheel":{"available":true,"spinsLeft":1,"spinsPerDay":1,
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
| `cycleDay` | día 1–7 del ciclo que toca hoy. Sale de la racha: racha 1 → día 1, racha 7 → día 7, racha 8 → día 1 otra vez. Si la racha se rompe, vuelve al día 1 |
| `streak`, `bestStreak` | racha de días actual y la mejor |
| `shieldAvailable` | queda el protector de racha de este mes (salva la racha si se salta **un** día; lo aplica el servidor solo) |
| `calendar[]` | los 7 días (`DAILY_LOGIN_REWARDS`): `coins`, `gems`, `powerup` (id o `null`), `chest` (tipo o `null`) y `state`: `"past"` (días anteriores del ciclo), `"available"` (hoy, sin reclamar), `"claimed"` (hoy, reclamado) o `"upcoming"` |

`wheel`:

| Campo | Significado |
|---|---|
| `available`, `spinsLeft`, `spinsPerDay` | queda tirada hoy (1 gratis al día; aviso `wheel` de `/api/me`) |
| `sectors[]` | los 8 sectores **en el orden en que hay que dibujarlos** (sentido horario desde arriba, todos del mismo tamaño). `kind`: `coins`/`gems` (`amount`), `powerup` (campo `powerup` con el id) o `chest` (campo `chest` con el tipo). `label` e `icon` listos para pintar |
| `lastResult` | `null` o la tirada de hoy: `{"index":4,"kind":"coins","label":"150 monedas"}` |

### `POST /api/daily/claim`

Reclama la recompensa de hoy. Sin cuerpo (cualquier cuerpo se ignora: el día lo decide el servidor).

```json
{"day":"2026-12-20","cycleDay":1,"streak":1,
 "reward":{"day":1,"coins":50,"gems":0,"powerup":null,"chest":null},
 "rewards":{"coins":50,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":110,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0}}
```

`reward` es la casilla del calendario reclamada; `rewards` lo realmente entregado (puede traer
además logros). Un cofre (día 7) queda en el inventario para abrirlo (§6).

Error si ya se reclamó hoy:

```json
{"error":{"code":"conflict","message":"Ya has recogido la recompensa de hoy. ¡Vuelve mañana a por la siguiente!"}}
```

### `POST /api/daily/wheel/spin`

Gira la ruleta. Sin cuerpo. El servidor decide el sector; el cliente anima hasta `index`.

```json
{"day":"2026-12-20","index":0,
 "sector":{"index":0,"kind":"coins","amount":40,"label":"40 monedas","icon":"🪙"},
 "rewards":{"coins":60,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"ruleta-1","name":"Girando, girando","icon":"🎡","tier":1,"tierName":"bronce","description":"Gira la ruleta diaria 1 vez.","reward":{"coins":20,"gems":0}}],"missions":[]},
 "wallet":{"coins":170,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0}}
```

(En el ejemplo `rewards.coins` es 60: 40 del sector + 20 del logro de la primera tirada.)

Error si hoy ya ha girado:

```json
{"error":{"code":"conflict","message":"Hoy ya has girado la ruleta. ¡Mañana tienes otra tirada!"}}
```

## 8. Misiones (`/api/missions`)

<!-- área: economía/meta -->

Todas requieren sesión. Cada jugador tiene **3 misiones diarias** (cambian con el día de juego) y
**3 semanales** (de lunes a domingo). El servidor las elige (las mismas durante todo el periodo) y
las hace avanzar solo, con lo que pasa en las partidas. Una misión completada hay que
**reclamarla** para cobrar; las no reclamadas se pierden al cambiar el periodo. Al reclamar las 3
diarias cae de regalo un **cofre de madera**.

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
 "wallet":{"coins":3393,"gems":40,"xp":380,"level":3,"xpInLevel":130,"xpToNext":200,"trophies":0}}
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
 "rewards":{"coins":200,"gems":0,"xp":110,"levelUps":[{"level":2,"rewards":{"coins":50,"gems":1,"chests":[],"items":[],"packs":[]}}],"powerups":{},"chests":["wood"],"items":[],"packs":[],"achievements":[{"id":"dia-completo-1","name":"Día completo","icon":"🗓️","tier":1,"tierName":"bronce","description":"Completa las 3 misiones diarias en un día.","reward":{"coins":50,"gems":0}}],"missions":[]},
 "wallet":{"coins":400,"gems":6,"xp":110,"level":2,"xpInLevel":10,"xpToNext":150,"trophies":0}}
```

(En el ejemplo: 150 monedas de las tres misiones + 50 del logro «Día completo» = `rewards.coins`
200; las 50 de subir al nivel 2 van aparte en `levelUps`, y `wallet` ya lo incluye todo.)

## 9. Logros (`/api/achievements`)

<!-- área: economía/meta -->

Todas requieren sesión. Hay 50 logros en 8 categorías; muchos tienen tres niveles (bronce, plata,
oro). El servidor los concede **solo y al momento** (jugando, comprando, entrando cada día...) y
**paga su recompensa automáticamente**: no hay que reclamar nada. Cada logro conseguido llega en
`rewards.achievements[]` de la respuesta que lo provocó:

```json
{"id":"primer-acierto","name":"Primer acierto","icon":"🌱","tier":1,"tierName":"unico","description":"Acierta tu primera pregunta.","reward":{"coins":20,"gems":0}}
```

- `tier` (1–3) y `tierName`: `"bronce"`, `"plata"`, `"oro"`, o `"unico"` en los logros de un solo
  nivel. Si de golpe se consiguen varios niveles del mismo logro, llega una entrada por nivel.
- `reward` es informativo: esas monedas y gemas **ya están sumadas** en `rewards.coins` /
  `rewards.gems` (o en `levelUps[].rewards` si el logro saltó dentro de una subida de nivel) y en
  `wallet`.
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
| `POST /api/games/current/finish` | terminar cobrando (solo contrarreloj y supervivencia) |
| `POST /api/games/current/abandon` | abandonar (sin premios) |
| `GET /api/games/last` | resumen de la última partida terminada |
| `GET /api/games/records` | récords personales por modo |
| `GET /api/games/overview` | todo lo necesario para la pantalla «Jugar» en una sola petición |

Relacionadas: mapa de aventura (§11), repaso y reto diario (§12).

### 10.1 Cómo funciona una partida

- **Una partida por jugador.** Crear otra con una en marcha da `409 game_in_progress`
  (`details.gameId`, `details.mode`): hay que terminarla o abandonarla. Una partida sin actividad
  durante 15 minutos se cierra sola como abandonada (`game.expiresInMs` dice cuánto le queda). La
  partida sobrevive a un reinicio del servidor.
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
  (`question.number` es la posición 1..N en la partida y no cambia en esos casos).
- **Tiempo**: lo lleva el servidor. `question.timeLimitMs` es el total y `question.remainingMs` lo
  que queda **en el momento de la respuesta**: el cliente cuenta hacia atrás desde ahí con su propio
  reloj (no compares con `serverTime`). Límite por dificultad de la pregunta (`DIFFICULTIES[d].seconds`):
  25 s / 20 s / 15 s. Cuando el contador del cliente llega a cero debe enviar `answer: null`. Una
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
| `mode` | `classic` · `timeattack` · `survival` · `adventure` · `daily` · `review` |
| `phase` | `ready` · `question` · `feedback` · `finished` |
| `packIds` | planetas de los que salen las preguntas |
| `difficulty` | la elegida: `1`, `2`, `3` o `"auto"` |
| `currentDifficulty` | dificultad (1–3) de la próxima pregunta; cambia con `auto`, en supervivencia y con el jefe |
| `answered`, `correct`, `wrong`, `score`, `streak`, `maxStreak` | marcador |
| `total` | nº de preguntas de la partida; `null` en contrarreloj y supervivencia (sin fin) |
| `lives`, `maxLives` | vidas (supervivencia y jefe); `null` en el resto |
| `clock` | solo contrarreloj: `{ totalMs, remainingMs, running, bonusMs, penaltyMs }`; `null` en el resto |
| `powerups.allowed` | `false` en el reto diario |
| `powerups.used` | comodines usados en la partida, en orden |
| `powerups.remainingInGame` | cuántos más se pueden usar (máx. `POWERUP_LIMITS.perGame` = 3) |
| `powerups.usedOnQuestion` | ya se ha usado uno en la pregunta en juego (máx. 1 por pregunta) |
| `powerups.inventory` | comodines que le quedan al jugador `{ id: cantidad }` |
| `adventure` | `{ packId, level, boss }` en aventura; `null` en el resto |
| `trial` | `true` si es la «prueba del día» de un planeta bloqueado |
| `dailyDay` | día de juego del reto diario; `null` en el resto |
| `canFinish` | se puede llamar a `finish` (contrarreloj y supervivencia) |
| `startedAt`, `expiresInMs` | cuándo se creó y cuánto falta para que caduque por inactividad |

**`question`** (pregunta en juego; `null` si no hay):

```json
{"seq":2,"number":2,"id":"mates-2-001","packId":"mates","d":2,"t":"multiple","q":"¿Cuánto es 7 × 8?","options":["63","54","56","48"],"timeLimitMs":20000,"remainingMs":19990,"eliminated":[0,3],"powerup":"fifty","double":false,"shield":false,"secondChance":false}
```

| Clave | Significado |
|---|---|
| `seq` | número de serie; hay que devolverlo en `answer` |
| `number` | posición en la partida (1..N) |
| `id`, `packId`, `d` | pregunta, planeta y dificultad (1–3) |
| `t` | `multiple` (4 opciones) o `truefalse` |
| `q` | enunciado |
| `options` | 4 textos ya barajados; `null` en `truefalse` |
| `timeLimitMs`, `remainingMs` | tiempo total y restante; ambos `null` en contrarreloj (solo cuenta `game.clock`) |
| `eliminated` | índices de `options` quitados por el 50/50 o por un fallo con escudo |
| `powerup` | comodín usado en esta pregunta, o `null` |
| `double` | esta pregunta vale el doble |
| `shield` | escudo puesto y sin gastar |
| `secondChance` | es el segundo intento tras fallar con escudo |

**Cómo se responde**: `multiple` → índice 0–3 de `options`; `truefalse` → `true` o `false`;
tiempo agotado → `null`.

**`result`** (corrección de la última respuesta):

```json
{"seq":2,"number":2,"questionId":"mates-2-001","answer":1,"correct":false,"timedOut":false,"retry":false,"correctAnswer":2,"explanation":"Truco para recordarlo: las cifras van seguidas, 5, 6, 7 y 8. Así, 56 = 7 × 8.","points":0,"ms":17,"streak":0,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false}
```

| Clave | Significado |
|---|---|
| `seq`, `number`, `questionId` | a qué pregunta se refiere |
| `answer` | lo que contó el servidor (`null` si llegó fuera de tiempo) |
| `correct`, `timedOut` | acierto / tiempo agotado |
| `correctAnswer` | índice correcto en `options`, o booleano en `truefalse` |
| `explanation` | explicación para enseñar |
| `points` | puntos ganados con esta respuesta |
| `ms` | tiempo que tardó, medido por el servidor |
| `streak` | racha tras esta respuesta |
| `lifeLost` | se ha perdido una vida |
| `clockDeltaMs` | contrarreloj: `2000` por acierto, `-3000` por fallo; `null` en el resto |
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
| `mode` | texto | `classic`, `timeattack`, `survival`, `adventure`, `daily` o `review` |
| `packIds` | lista de ids, sin repetir | **obligatorio** en `classic`, `timeattack` y `survival` (uno o varios planetas del jugador). Opcional en `review` (para repasar solo esos planetas). Se ignora en `daily` |
| `difficulty` | `1`, `2`, `3` o `"auto"` | opcional; si falta se usa `settings.difficulty` (la última elegida). Se ignora en `daily` y `review` |
| `trial` | booleano | `true` = «prueba del día»: una partida `classic` con **un** planeta que aún no es del jugador; una al día |
| `packId`, `level` | texto, entero 1–10 | solo `adventure`: planeta y nivel (el 10 es el jefe) |
| `hold` | booleano | `true` = crear sin servir la primera pregunta (fase `ready`); el reloj arranca con `next` |

Al crear se guardan en `settings` el modo (`lastMode`), la dificultad (si se envió) y los planetas
(`lastPacks`, salvo en la prueba del día).

Respuesta `200` (partida clásica):

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"question","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":0,"total":10,"correct":0,"wrong":0,"score":0,"streak":0,"maxStreak":0,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899999},
 "question":{"seq":1,"number":1,"id":"mates-2-017","packId":"mates","d":2,"t":"multiple","q":"Un libro tiene 120 páginas y ya has leído 45. ¿Cuántas páginas te faltan?","options":["85","75","65","165"],"timeLimitMs":20000,"remainingMs":20000,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false},
 "finished":false,"serverTime":"2026-12-20T16:09:11.204Z"}
```

Con `{"mode":"timeattack","packIds":["mates"],"difficulty":1,"hold":true}`:

```json
{"game":{"id":"g_a6c31c9b10b19d1069","mode":"timeattack","phase":"ready","packIds":["mates"],"difficulty":1,"currentDifficulty":1,"answered":0,"total":null,"correct":0,"wrong":0,"score":0,"streak":0,"maxStreak":0,"lives":null,"maxLives":null,"clock":{"totalMs":60000,"remainingMs":60000,"running":false,"bonusMs":2000,"penaltyMs":3000},"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":true,"startedAt":"2026-12-20T16:09:11.350Z","expiresInMs":899999},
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
```

| HTTP | `code` | `details` | Cuándo |
|---|---|---|---|
| 409 | `game_in_progress` | `gameId`, `mode` | ya hay una partida en marcha |
| 400 | `validation` | `field`: `mode`, `packIds`, `difficulty`, `trial`, `packId`, `level`, `hold` | dato que falta o no vale («Elige al menos un planeta.», «Elige un planeta.», «La prueba del día es con un solo planeta.»...) |
| 404 | `not_found` | — | el planeta no existe |
| 403 | `locked` | `packId` (y `level`) | el planeta no es del jugador, o el nivel de aventura está cerrado |
| 409 | `already_owned` | `packId` | prueba del día con un planeta que ya es suyo |
| 409 | `conflict` | `reason: "trial_used"` | ya gastó la prueba de hoy |
| 409 | `conflict` | `reason: "daily_played"` | ya jugó (o empezó) el reto de hoy |
| 409 | `conflict` | `reason: "daily_unavailable"` | hoy no hay reto (no hay preguntas suficientes) |
| 409 | `conflict` | `reason: "nothing_to_review"` | no tiene fallos pendientes |
| 409 | `conflict` | `reason: "no_questions"` | no hay preguntas para esa partida |

La **prueba del día** y el **reto diario** se gastan al crear la partida, no al terminarla: si se
abandona, no se puede repetir ese día.

### `GET /api/games/current`

Partida en curso, con el mismo formato que al crear, para reanudar tras recargar la página. En
fase `feedback` trae además el último `result` (en las demás, `result: null`). Consultarla no
reinicia ningún reloj (`remainingMs` sigue bajando).

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"feedback","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":1,"total":10,"correct":1,"wrong":0,"score":225,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899994},
 "question":null,"finished":false,
 "result":{"seq":1,"number":1,"questionId":"mates-2-017","answer":1,"correct":true,"timedOut":false,"retry":false,"correctAnswer":1,"explanation":"120 − 45 = 75. Truco: de 45 a 50 van 5, y de 50 a 120 van 70. En total, 75.","points":225,"ms":8,"streak":1,"lifeLost":false,"clockDeltaMs":null,"difficultyChange":0,"secondChance":false,"clearedFromReview":false},
 "serverTime":"2026-12-20T16:09:11.221Z"}
```

Sin partida (no es un error):

```json
{"game":null,"question":null,"finished":false,"result":null,"serverTime":"2026-12-20T16:09:11.175Z"}
```

Si al reanudar `question.remainingMs` es `0`, el tiempo ya se agotó: envía `answer: null`.

### `POST /api/games/current/next`

Sin cuerpo. Sirve la siguiente pregunta (desde `ready` o `feedback`) y arranca su reloj. Si ya hay
una pregunta en juego la devuelve tal cual, sin reiniciar el tiempo (repetir la llamada no hace daño).

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"question","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":1,"total":10,"correct":1,"wrong":0,"score":225,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899999},
 "question":{"seq":2,"number":2,"id":"mates-2-001","packId":"mates","d":2,"t":"multiple","q":"¿Cuánto es 7 × 8?","options":["63","54","56","48"],"timeLimitMs":20000,"remainingMs":19999,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false},
 "finished":false,"serverTime":"2026-12-20T16:09:11.224Z"}
```

Si ya no quedan preguntas que servir (caso raro: se agotó el banco en una partida sin fin), la
respuesta es la de fin de partida (`finished: true` con `summary`, `rewards`, `wallet`).

Errores: `404 not_found` con `details.reason = "no_game"` («No tienes ninguna partida en marcha.»).

### `POST /api/games/current/answer`

```json
{"seq":1,"answer":1}
```

| Campo | Tipo | Notas |
|---|---|---|
| `seq` | entero ≥ 1 | el `question.seq` de la pregunta que se contesta |
| `answer` | `0`–`3`, `true`/`false` o `null` | **obligatorio** (aunque sea `null` = tiempo agotado) |
| `advance` | booleano, opcional | `true` = servir ya la siguiente pregunta en esta misma respuesta |

Respuesta `200` normal (fase `feedback`; en `game` ya está el marcador actualizado):

```json
{"game":{"id":"g_ef94e7b0943c2b0170","mode":"classic","phase":"feedback","packIds":["mates","lengua"],"difficulty":"auto","currentDifficulty":2,"answered":1,"total":10,"correct":1,"wrong":0,"score":225,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":2,"freeze":2,"double":0,"shield":1,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.203Z","expiresInMs":899999},
 "question":null,"finished":false,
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
| 400 | `validation` | `field: "answer"` o `"seq"` | falta `answer`, no es del tipo de la pregunta (p. ej. un número en `truefalse`), o es una opción eliminada |

Un error **no** cuenta como respuesta: la pregunta sigue en juego y su reloj sigue corriendo.

### 10.3 Reglas de cada modo

| Modo | Preguntas | Tiempo | Termina cuando | Particularidades |
|---|---|---|---|---|
| `classic` | 10 | por pregunta | se contestan las 10 | dificultad `auto` adaptativa |
| `timeattack` | sin fin | **60 s globales** (`game.clock`), sin límite por pregunta | el reloj llega a 0 o `finish` | +2 s por acierto, −3 s por fallo |
| `survival` | sin fin | por pregunta | se pierden las 3 vidas o `finish` | la dificultad sube un escalón cada 5 aciertos |
| `adventure` | 8 (jefe: 12) | por pregunta | se contestan todas (jefe: o se pierden las 3 vidas) | estrellas, ver §11 |
| `daily` | 10 | por pregunta | se contestan las 10 | iguales para todos, sin comodines, una vez al día (§12) |
| `review` | hasta 10 | por pregunta | se contestan todas | preguntas que el jugador falló (§12) |

- **Dificultad `auto`** (clásica, contrarreloj y niveles normales de aventura): empieza en la del
  curso del jugador (`gradeToDifficulty`) y se adapta con `ADAPTIVE`: sube tras 3 aciertos seguidos
  y baja tras 2 fallos seguidos. `result.difficultyChange` avisa del cambio y
  `game.currentDifficulty` dice la actual. Con `1`/`2`/`3` la dificultad es fija.
- **Supervivencia**: empieza en la dificultad elegida (`auto` = la del curso) y sube cada 5 aciertos
  hasta la 3. Cada fallo o tiempo agotado quita una vida (`result.lifeLost`).
- **Contrarreloj**: el reloj global empieza con la primera pregunta (por eso conviene crear con
  `hold: true` y llamar a `next` tras la cuenta atrás). Cada respuesta devuelve ya la siguiente
  pregunta y `game.clock.remainingMs` actualizado (`result.clockDeltaMs` = lo sumado o restado).
  Cuando el reloj del cliente llega a 0 hay que llamar a `finish`. Si una respuesta llega con el
  reloj agotado (más 1,5 s de tolerancia) **no cuenta**: la partida termina y esa respuesta trae
  `result: null` junto con el fin de partida.
- **Jefe** (nivel 10 de aventura): 12 preguntas en tres tramos de dificultad creciente alrededor
  de la elegida (con dificultad 2: cuatro de 1, cuatro de 2 y cuatro de 3) y 3 vidas.

Ejemplo real de contrarreloj (respuesta a un acierto; trae ya la siguiente pregunta):

```json
{"game":{"id":"g_a6c31c9b10b19d1069","mode":"timeattack","phase":"question","packIds":["mates"],"difficulty":1,"currentDifficulty":1,"answered":1,"total":null,"correct":1,"wrong":0,"score":150,"streak":1,"maxStreak":1,"lives":null,"maxLives":null,"clock":{"totalMs":60000,"remainingMs":61997,"running":true,"bonusMs":2000,"penaltyMs":3000},"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":true,"startedAt":"2026-12-20T16:09:11.350Z","expiresInMs":900000},
 "question":{"seq":2,"number":2,"id":"mates-1-029","packId":"mates","d":1,"t":"truefalse","q":"Justo después del 39 va el 50.","options":null,"timeLimitMs":null,"remainingMs":null,"eliminated":[],"powerup":null,"double":false,"shield":false,"secondChance":false},
 "finished":false,
 "result":{"seq":1,"number":1,"questionId":"mates-1-008","answer":2,"correct":true,"timedOut":false,"retry":false,"correctAnswer":2,"explanation":"El 71 tiene 7 decenas, más que los otros. Para comparar números, mira primero las decenas.","points":150,"ms":2,"streak":1,"lifeLost":false,"clockDeltaMs":2000,"difficultyChange":0,"secondChance":false,"clearedFromReview":false},
 "serverTime":"2026-12-20T16:09:11.356Z"}
```

### 10.4 Monedas y XP de una partida

Lo que da la propia partida va desglosado en `summary.earnings`:

| Clave | Cuánto |
|---|---|
| `answerCoins` | por acierto: `ECONOMY.coinsPerCorrect` × multiplicador de la dificultad de la pregunta, redondeado (3 / 5 / 6). En `review`: 1 por acierto. En `daily`: 0 |
| `perfectCoins` | `ECONOMY.coinsPerfectGame` (25) si no hubo ningún fallo y se contestaron al menos 8 preguntas (no en `review`) |
| `starCoins` | aventura: `ECONOMY.coinsPerStar` (10) por cada estrella **nueva** del nivel |
| `bossCoins`, `bossGems` | 100 monedas y 3 gemas la **primera** vez que se vence al jefe de un planeta |
| `dailyCoins` | 60 al completar el reto diario |
| `answerXp` | por acierto: `ECONOMY.xpPerCorrect` × multiplicador (10 / 15 / 20) |
| `completionXp` | `ECONOMY.xpGameCompleted` (20) si se contestaron al menos 5 preguntas |

`answerCoins` + `perfectCoins` están sujetas al tope diario de monedas por partidas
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
 "rewards":{"coins":95,"gems":0,"xp":130,"levelUps":[{"level":2,"rewards":{"coins":50,"gems":1,"chests":[],"items":[],"packs":[]}}],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primer-acierto","name":"Primer acierto","icon":"🌱","tier":1,"tierName":"unico","description":"Acierta tu primera pregunta.","reward":{"coins":20,"gems":0}},{"id":"combo-5","name":"En racha","icon":"⚡","tier":1,"tierName":"unico","description":"Acierta 5 preguntas seguidas.","reward":{"coins":40,"gems":0}}],"missions":[]},
 "wallet":{"coins":295,"gems":6,"xp":130,"level":2,"xpInLevel":30,"xpToNext":150,"trophies":0},
 "serverTime":"2026-12-20T16:09:11.294Z"}
```

**`summary`**:

| Clave | Significado |
|---|---|
| `gameId`, `mode`, `packIds`, `difficulty`, `trial` | datos de la partida |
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
| `powerupsUsed` | comodines usados |
| `stars` | estrellas del nivel (solo aventura; `null` en el resto) |
| `adventure` | solo aventura, ver §11 |
| `daily` | solo reto diario: `{ day, rank, players }` (puesto en la clasificación del día) |
| `review` | solo repaso: `{ cleared, remaining }` (preguntas que han salido de la lista y cuántas quedan) |
| `records` | `{ bestScore, bestCorrect, newBestScore, newBestCorrect }`: mejores marcas del jugador **en ese modo** tras la partida y si se acaban de batir; `null` si la partida no cuenta |
| `earnings` | desglose de §10.4 |
| `answers` | una entrada por pregunta contestada, para la pantalla de repaso de la partida |
| `finishedAt` | fecha de fin |

Cada entrada de **`answers`**: `number`, `id`, `packId`, `d`, `t`, `q`, `options` (en el mismo
orden en que se le enseñaron), `answer` (lo que respondió; `null` = tiempo agotado), `correct`,
`timedOut`, `correctAnswer`, `explanation`, `ms`, `points`, `powerup` (comodín usado o `null`) y
`secondChance`.

### `POST /api/games/current/finish`

Sin cuerpo. Termina **cobrando lo ganado**. Solo en `timeattack` y `survival`
(`game.canFinish`). Devuelve el fin de partida (sin `result`):

```json
{"game":{"id":"g_a6c31c9b10b19d1069","mode":"timeattack","phase":"finished","packIds":["mates"],"difficulty":1,"currentDifficulty":1,"answered":8,"total":null,"correct":7,"wrong":1,"score":1200,"streak":6,"maxStreak":6,"lives":null,"maxLives":null,"clock":{"totalMs":60000,"remainingMs":70970,"running":false,"bonusMs":2000,"penaltyMs":3000},"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":false,"dailyDay":null,"canFinish":true,"startedAt":"2026-12-20T16:09:11.350Z","expiresInMs":899996},
 "question":null,"finished":true,
 "summary":{"gameId":"g_a6c31c9b10b19d1069","mode":"timeattack","packIds":["mates"],"difficulty":1,"finalDifficulty":1,"trial":false,"abandoned":false,"counted":true,"answered":8,"total":null,"correct":7,"wrong":1,"accuracy":88,"score":1200,"maxStreak":6,"avgMs":3,"durationMs":32,"perfect":false,"lives":null,"maxLives":null,"powerupsUsed":[],"stars":null,"adventure":null,"daily":null,"review":null,"records":{"bestScore":1200,"bestCorrect":7,"newBestScore":true,"newBestCorrect":true},"earnings":{"answerCoins":21,"perfectCoins":0,"starCoins":0,"bossCoins":0,"bossGems":0,"dailyCoins":0,"answerXp":70,"completionXp":20},"answers":["…8 entradas…"],"finishedAt":"2026-12-20T16:09:11.382Z"},
 "rewards":{"coins":21,"gems":0,"xp":90,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":631,"gems":8,"xp":340,"level":3,"xpInLevel":90,"xpToNext":200,"trophies":0},
 "serverTime":"2026-12-20T16:09:11.383Z"}
```

Errores: `404 not_found` (`reason: "no_game"`) y, en los demás modos,

```json
{"error":{"code":"conflict","message":"Esta partida hay que jugarla hasta el final. Si quieres dejarla, tendrás que abandonarla.","details":{"reason":"cannot_finish"}}}
```

### `POST /api/games/current/abandon`

Sin cuerpo. Deja la partida **sin premios** (`earnings` a cero, `summary.abandoned: true`,
`counted: false`, `records: null`): no cuenta como partida jugada ni para récords. Los fallos ya
quedaron guardados para el repaso al contestar, y `summary.answers` sirve para repasarlos. Si un
logro o una misión se consiguió *durante* la partida, sigue apareciendo en `rewards`.

```json
{"game":{"id":"g_04f98164ee7881f698","mode":"classic","phase":"finished","packIds":["dinosaurios"],"difficulty":2,"currentDifficulty":2,"answered":1,"total":10,"correct":0,"wrong":1,"score":0,"streak":0,"maxStreak":0,"lives":null,"maxLives":null,"clock":null,"powerups":{"allowed":true,"used":[],"remainingInGame":3,"usedOnQuestion":false,"inventory":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0}},"adventure":null,"trial":true,"dailyDay":null,"canFinish":false,"startedAt":"2026-12-20T16:09:11.636Z","expiresInMs":899994},
 "question":null,"finished":true,"abandoned":true,
 "summary":{"gameId":"g_04f98164ee7881f698","mode":"classic","packIds":["dinosaurios"],"difficulty":2,"finalDifficulty":2,"trial":true,"abandoned":true,"counted":false,"answered":1,"total":10,"correct":0,"wrong":1,"accuracy":0,"score":0,"maxStreak":0,"avgMs":2,"durationMs":8,"perfect":false,"lives":null,"maxLives":null,"powerupsUsed":[],"stars":null,"adventure":null,"daily":null,"review":null,"records":null,"earnings":{"answerCoins":0,"perfectCoins":0,"starCoins":0,"bossCoins":0,"bossGems":0,"dailyCoins":0,"answerXp":0,"completionXp":0},"answers":[{"number":1,"id":"dinosaurios-2-017","packId":"dinosaurios","d":2,"t":"multiple","q":"¿En qué material aparecen atrapados insectos de la época de los dinosaurios?","options":["En mármol","En cuarzo","En granito","En ámbar"],"answer":0,"correct":false,"timedOut":false,"correctAnswer":3,"explanation":"El ámbar es resina de árbol endurecida. Los insectos se quedaban pegados y se han conservado enteros.","ms":2,"points":0,"powerup":null,"secondChance":false}],"finishedAt":"2026-12-20T16:09:11.644Z"},
 "rewards":{"coins":0,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[],"missions":[]},
 "wallet":{"coins":1297,"gems":13,"xp":895,"level":5,"xpInLevel":195,"xpToNext":300,"trophies":0},
 "serverTime":"2026-12-20T16:09:11.644Z"}
```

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

Se usa con una pregunta en juego (fase `question`). Límites (`POWERUP_LIMITS`): 3 por partida y
1 por pregunta. Se descuenta del inventario en el momento; no se devuelve si luego se falla o se
abandona. En el reto diario no hay comodines.

| Comodín | `effect` | Qué pasa |
|---|---|---|
| `fifty` | `{"eliminated":[0,3]}` | quita dos opciones incorrectas (índices de `options`); también quedan en `question.eliminated`. No vale en `truefalse`. Responder una eliminada da `400 validation` |
| `freeze` | `{"addedMs":10000}` | +10 s a la pregunta (o al reloj global en contrarreloj); `remainingMs` ya viene sumado |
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
{"error":{"code":"validation","message":"«comodín» no es una opción válida.","details":{"field":"powerup"}}}
```

| HTTP | `code` | `details` | Cuándo |
|---|---|---|---|
| 404 | `not_found` | `reason: "no_game"` | no hay partida |
| 400 | `validation` | `field: "powerup"` | comodín desconocido, o `fifty` en una pregunta `truefalse` |
| 409 | `conflict` | — (sin `details`) | no le queda ninguno de ese tipo en el inventario |
| 409 | `conflict` | `reason: "not_allowed"` | reto diario |
| 409 | `conflict` | `reason: "no_question"` | no hay pregunta en juego (`ready` o `feedback`) |
| 409 | `conflict` | `reason: "game_limit"` | ya usó 3 en la partida |
| 409 | `conflict` | `reason: "question_limit"` | ya usó uno en esta pregunta |
| 409 | `conflict` | `reason: "time_over"` | el tiempo de la pregunta (o el reloj global) ya se agotó |
| 409 | `conflict` | `reason: "not_current"`, `seq` | el `seq` enviado no es el actual |
| 409 | `conflict` | `reason: "no_replacement"` | `skip` sin más preguntas disponibles (el comodín no se gasta) |

### `GET /api/games/last`

Resumen y premios de la última partida terminada (también si fue abandonada), por si la página se
recargó justo al acabar. `{"result": null}` si aún no ha terminado ninguna.

```json
{"result":{"summary":{"gameId":"g_ef94e7b0943c2b0170","mode":"classic","…":"igual que en §10.5"},"rewards":{"coins":95,"gems":0,"xp":130,"…":"igual que en §0.2"}}}
```

(`summary` y `rewards` son exactamente los objetos del fin de partida; aquí no viene `wallet`.)

### `GET /api/games/records`

Récords personales por modo (solo cuentan las partidas terminadas, no las abandonadas).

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
 "daily":{"day":"2026-12-20","status":"done","canPlay":false,"questions":10,"reward":{"coins":60},"myScore":{"score":2452,"correct":9,"total":10,"durationMs":40,"finishedAt":"2026-12-20T16:09:11.574Z","rank":1,"players":1},"players":1,"resetsInMs":24648346,"resetsAt":"2026-12-20T23:00:00.000Z"},
 "review":{"pending":12},
 "trial":{"available":false,"usedPackId":"dinosaurios"},
 "records":{"modes":{"classic":{"games":2,"bestScore":2017,"bestCorrect":10},"timeattack":{"games":1,"bestScore":1200,"bestCorrect":7},"survival":{"games":1,"bestScore":1492,"bestCorrect":7},"adventure":{"games":2,"bestScore":1500,"bestCorrect":8},"daily":{"games":1,"bestScore":2452,"bestCorrect":9},"review":{"games":1,"bestScore":2354,"bestCorrect":10}},"games":8,"perfectGames":3,"bestStreak":10,"answers":75,"correct":63},
 "powerups":{"fifty":1,"freeze":1,"double":0,"shield":0,"skip":0},
 "preferences":{"difficulty":2,"lastMode":"classic","lastPacks":["mates","lengua","naturaleza","cultura"]},
 "coinsLeftToday":1293}
```

| Clave | Significado |
|---|---|
| `current` | `null`, o `{ id, mode, phase }` de la partida en marcha (para ofrecer «Continuar»; los detalles, con `GET /current`) |
| `daily` | estado del reto diario (igual que `GET /api/daily-challenge`, §12) |
| `review.pending` | preguntas falladas pendientes de repasar |
| `trial` | prueba del día: `available` y, si ya se usó hoy, con qué planeta (`usedPackId`) |
| `records` | igual que `GET /api/games/records` |
| `powerups` | inventario de comodines |
| `preferences` | última dificultad, modo y planetas elegidos (de `settings`) |
| `coinsLeftToday` | monedas que aún puede ganar hoy en partidas antes del tope diario |

### 10.7 Avisos en `GET /api/me`

Esta área añade tres claves a `notices` (§3):

```json
{"soloGame":null,"dailyChallenge":false,"review":12}
```

- `soloGame`: `null`, o `{ "id": "g_…", "mode": "classic" }` si hay una partida individual a medias.
- `dailyChallenge`: `true` si el reto de hoy está por jugar.
- `review`: número de preguntas pendientes de repaso.

### 10.8 Guía rápida para el cliente

1. `POST /api/games` → pinta `question`, arranca la cuenta atrás desde `question.remainingMs`.
2. El niño toca una opción (o el contador llega a 0 → `answer: null`): `POST /current/answer` con
   `seq`. Desactiva los botones hasta recibir la respuesta (un doble envío da `409 already_answered`).
3. Pinta `result` (acierto, `correctAnswer`, `explanation`, `points`) y el marcador de `game`.
4. Si `finished` → pantalla de resultados con `summary`, `rewards`, `wallet`. Si no → cuando toque,
   `POST /current/next` y vuelta al paso 2.
5. Al cargar la página: `GET /current`; si `game` no es `null`, reanuda según `game.phase`.

## 11. Aventura (`/api/adventure`)

<!-- área: partidas individuales -->

Modo aventura (campaña): cada planeta tiene 10 niveles; el 10 es el **jefe**. Las partidas se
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
  {"packId":"mates","name":"Planeta Númerix","subject":"Matemáticas","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","owned":true,"stars":3,"maxStars":30,"levelsCleared":1,"levelCount":10,"bossBeaten":false,"completed":false,"nextLevel":2,
   "levels":[
    {"level":1,"boss":false,"questions":8,"lives":null,"unlocked":true,"stars":3,"cleared":true,"bestScore":1500,"bestCorrect":8,"attempts":1,"firstClearedAt":"2026-12-20T16:09:11.482Z"},
    {"level":2,"boss":false,"questions":8,"lives":null,"unlocked":true,"stars":0,"cleared":false,"bestScore":645,"bestCorrect":4,"attempts":1,"firstClearedAt":null},
    {"level":3,"boss":false,"questions":8,"lives":null,"unlocked":false,"stars":0,"cleared":false,"bestScore":0,"bestCorrect":0,"attempts":0,"firstClearedAt":null},
    "… niveles 4 a 9 …",
    {"level":10,"boss":true,"questions":12,"lives":3,"unlocked":false,"stars":0,"cleared":false,"bestScore":0,"bestCorrect":0,"attempts":0,"firstClearedAt":null}]},
  {"packId":"animales","name":"Planeta Fauna","subject":"Mundo animal","emoji":"🦁","colors":["#FFB86B","#E07A1F","#7CF5C4"],"style":"spots","owned":false,"stars":0,"maxStars":30,"levelsCleared":0,"levelCount":10,"bossBeaten":false,"completed":false,"nextLevel":null,"levels":["… 10 niveles con unlocked:false …"]},
  "… un objeto por planeta, en el orden del manifiesto …"],
 "totals":{"planets":22,"ownedPlanets":4,"stars":3,"maxStars":660,"levelsCleared":1,"levelCount":220,"bossesBeaten":0,"planetsCompleted":0}}
```

(En la respuesta real `levels` trae siempre los 10 niveles completos; aquí se han recortado.)

**Planeta**

| Clave | Significado |
|---|---|
| `packId`, `name`, `subject`, `emoji`, `colors`, `style` | datos del planeta (los mismos de §4) |
| `owned` | el planeta es del jugador (si no, no se puede jugar su aventura) |
| `stars`, `maxStars` | estrellas conseguidas y máximo (30) |
| `levelsCleared`, `levelCount` | niveles superados y total (10) |
| `bossBeaten` | jefe vencido |
| `completed` | los 10 niveles superados |
| `nextLevel` | primer nivel abierto sin superar (donde poner al personaje); `null` si no es suyo o ya está completo |
| `levels` | los 10 niveles, en orden |

**Nivel**

| Clave | Significado |
|---|---|
| `level` | 1–10 |
| `boss` | `true` en el 10 |
| `questions`, `lives` | preguntas del nivel (8 / 12) y vidas (`null` / 3) |
| `unlocked` | se puede jugar |
| `stars` | mejor marca de estrellas (0–3) |
| `cleared` | superado alguna vez |
| `bestScore`, `bestCorrect` | mejor puntuación y más aciertos |
| `attempts` | veces jugado (sin contar las partidas abandonadas) |
| `firstClearedAt` | cuándo se superó por primera vez, o `null` |

**`totals`**: `planets` (planetas en el juego), `ownedPlanets`, `stars` / `maxStars`,
`levelsCleared` / `levelCount`, `bossesBeaten`, `planetsCompleted`.

### `GET /api/adventure/:packId`

Un solo planeta, con el mismo formato (`{ "planet": { … } }`):

```json
{"planet":{"packId":"mates","name":"Planeta Númerix","subject":"Matemáticas","emoji":"🔢","colors":["#4CC9F0","#4361EE","#B5E48C"],"style":"rings","owned":true,"stars":29,"maxStars":30,"levelsCleared":10,"levelCount":10,"bossBeaten":true,"completed":true,"nextLevel":null,"levels":["… niveles 1 a 8 …",{"level":9,"boss":false,"questions":8,"lives":null,"unlocked":true,"stars":3,"cleared":true,"bestScore":2248,"bestCorrect":8,"attempts":1,"firstClearedAt":"2026-12-20T16:11:16.194Z"},{"level":10,"boss":true,"questions":12,"lives":3,"unlocked":true,"stars":2,"cleared":true,"bestScore":2887,"bestCorrect":11,"attempts":2,"firstClearedAt":"2026-12-20T16:11:16.241Z"}]}}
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
 "rewards":{"coins":119,"gems":0,"xp":100,"levelUps":[{"level":4,"rewards":{"coins":50,"gems":1,"chests":[],"items":[],"packs":[]}}],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primer-nivel","name":"¡Despegamos!","icon":"🚩","tier":1,"tierName":"unico","description":"Supera tu primer nivel de la Campaña.","reward":{"coins":40,"gems":0}}],"missions":[{"id":"d-partidas-5","period":"daily","slot":0,"icon":"🕹️","name":"Juega 5 partidas","progress":5,"target":5,"completed":true,"claimed":false,"claimable":true,"reward":{"coins":60,"xp":40,"gems":0},"completedAt":"2026-12-20T16:09:11.484Z"}]},
 "wallet":{"coins":825,"gems":9,"xp":540,"level":4,"xpInLevel":90,"xpToNext":250,"trophies":0}}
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
{"pending":11,"canPlay":true,"questionsPerGame":10,"clearStreak":2,"byPack":[{"packId":"mates","name":"Planeta Númerix","emoji":"🔢","count":7},{"packId":"lengua","name":"Planeta Letralia","emoji":"📚","count":3},{"packId":"cultura","name":"Planeta Curiosix","emoji":"💡","count":1}]}
```

| Clave | Significado |
|---|---|
| `pending` | preguntas pendientes de repasar |
| `canPlay` | hay al menos una |
| `questionsPerGame` | cuántas tendrá la próxima partida de repaso: `min(10, pending)` |
| `clearStreak` | aciertos seguidos necesarios para que una pregunta salga de la lista (2) |
| `byPack` | reparto por planeta (solo los que tienen fallos), en el orden del manifiesto |

Sin fallos:

```json
{"pending":0,"canPlay":false,"questionsPerGame":0,"clearStreak":2,"byPack":[]}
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
fácil a difícil (4 de dificultad 1, 3 de dificultad 2 y 3 de dificultad 3). Sin comodines. Se
juega **una vez al día**: el intento se gasta al crear la partida. Al completarlo da 60 monedas
(más la XP de los aciertos) y la puntuación entra en la clasificación del día. El «día» es el día
de juego (horario de Madrid, §0).

```json
{"day":"2026-12-20","status":"available","canPlay":true,"questions":10,"reward":{"coins":60},"myScore":null,"players":0,"resetsInMs":24648475,"resetsAt":"2026-12-20T23:00:00.000Z"}
```

Tras jugarlo:

```json
{"day":"2026-12-20","status":"done","canPlay":false,"questions":10,"reward":{"coins":60},"myScore":{"score":2452,"correct":9,"total":10,"durationMs":40,"finishedAt":"2026-12-20T16:09:11.574Z","rank":1,"players":1},"players":1,"resetsInMs":24648420,"resetsAt":"2026-12-20T23:00:00.000Z"}
```

| Clave | Significado |
|---|---|
| `day` | día de juego del reto |
| `status` | `available` (por jugar) · `playing` (partida del reto en marcha) · `done` (completado) · `missed` (lo empezó y lo abandonó o caducó: hoy ya no puede) · `unavailable` (hoy no hay reto) |
| `canPlay` | `true` solo con `available` |
| `questions` | preguntas del reto (10) |
| `reward.coins` | monedas por completarlo |
| `myScore` | `null`, o mi resultado de hoy: `score`, `correct`, `total`, `durationMs` (suma de los tiempos de respuesta), `finishedAt`, `rank` (mi puesto) y `players` |
| `players` | jugadores que lo han completado hoy |
| `resetsInMs`, `resetsAt` | cuánto falta y a qué hora (UTC) empieza el reto siguiente (medianoche de Madrid) |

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
                 {"difficulty":3,"name":"Difícil","icon":"🔥","answers":0,"correct":0,"accuracy":0,"avgMs":0}],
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
| `records` | mejor combo, racha de días actual y mejor, máximo de trofeos, estrellas de Campaña |
| `byPack[]` | por planeta jugado (orden del catálogo): respuestas, aciertos, `accuracy`, `avgMs` |
| `bestPack` / `weakestPack` | id del planeta que mejor / peor se le da, contando solo los que tienen 10 respuestas o más (`weakestPack` necesita al menos dos planetas así); `null` si no hay datos |
| `byDifficulty[]` | siempre las tres dificultades |
| `byMode[]` | siempre todos los modos: partidas, mejor puntuación, más aciertos en una partida y victorias (online) |
| `days[]` | últimos 14 días de juego, del más antiguo a hoy, con ceros en los días sin jugar: respuestas, aciertos, `accuracy`, `avgMs`, partidas y puntos |

Los récords por modo de las partidas individuales están también en `GET /api/games/records` (§10).

## 13. Clasificaciones (`/api/leaderboards`)

<!-- área: economía/meta -->

Todas requieren sesión. Cuatro clasificaciones (`type`):

| `type` | Qué ordena | Periodo |
|---|---|---|
| `xp` | experiencia total | siempre |
| `weekly` | puntos sumados en las partidas de esta semana | semana de juego (lunes a domingo); empieza de cero cada lunes |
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
| 409 | `conflict` | ya sois amigos · ya se la habías enviado · tienes 100 amigos · tienes 30 solicitudes sin contestar |
| 429 | `rate_limited` | más de 40 solicitudes en una hora |

### `POST /api/friends/requests/:userId/accept`

Acepta la solicitud que me envió `:userId`. Sin cuerpo.

```json
{"status":"accepted",
 "user":{"id":3,"username":"Lunamocyy","level":3,"equipped":{"avatar":"lumi","frame":"cielo","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce","online":false,"since":"2026-12-20T16:13:49.817Z"},
 "rewards":{"coins":50,"gems":0,"xp":0,"levelUps":[],"powerups":{},"chests":[],"items":[],"packs":[],"achievements":[{"id":"primer-amigo","name":"Primer amigo","icon":"🤝","tier":1,"tierName":"unico","description":"Añade a tu primer amigo.","reward":{"coins":50,"gems":0}}],"missions":[]},
 "wallet":{"coins":200,"gems":5,"xp":0,"level":1,"xpInLevel":0,"xpToNext":100,"trophies":0}}
```

`rewards` trae los logros de amistad de quien acepta (el otro jugador recibe los suyos y los verá
como logros nuevos). Errores: `404 not_found` si no hay solicitud pendiente de ese jugador (o ya
se contestó) y `409 conflict` si alguna de las dos listas está llena.

```json
{"error":{"code":"not_found","message":"No tienes ninguna solicitud de ese jugador."}}
```

### `POST /api/friends/requests/:userId/reject`

Rechaza la solicitud que me envió `:userId` (se borra sin avisarle; podrá volver a pedirlo).
Responde `{"status":"rejected"}`. `404 not_found` si no existe.

### `DELETE /api/friends/requests/:userId`

Cancela la solicitud que **yo** envié a `:userId`. Responde `{"status":"cancelled"}`.
`404 not_found` si no existe.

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
el perfil público de quien lo ha hecho. Rechazar no avisa.

## 15. Perfil público (`/api/profile/:username`)

<!-- área: economía/meta -->

Requiere sesión.

### `GET /api/profile/:username`

Lo que cualquier jugador puede ver de otro (o de sí mismo). Nunca incluye monedas, gemas, curso,
ajustes ni nada privado. El apodo no distingue mayúsculas.

```json
{"profile":{"id":6,"username":"Orionmkgh","level":1,"equipped":{"avatar":"bolt","frame":"basico","theme":"galaxia","title":"novato"},"trophies":0,"league":"bronce",
  "bestTrophies":0,"bestLeague":"bronce","memberSince":"2026-12","stars":0,"packsOwned":4,"packsTotal":22,
  "streak":{"current":1,"best":1},
  "achievements":{"unlocked":1,"total":50,"featured":[{"id":"primer-amigo","name":"Primer amigo","icon":"🤝","tier":1,"tierName":"unico","maxTier":1}]},
  "stats":{"games":0,"answers":0,"correct":0,"accuracy":0,"bestStreak":0,"perfectGames":0,"onlineGames":0,"onlineWins":0},
  "relation":"friend","friends":1,"online":true}}
```

| Campo | Significado |
|---|---|
| `id`, `username`, `level`, `equipped`, `trophies`, `league` | perfil público |
| `bestTrophies`, `bestLeague` | máximo histórico de trofeos y su liga |
| `memberSince` | mes de alta (`"YYYY-MM"`) |
| `stars` | estrellas de Campaña |
| `packsOwned` / `packsTotal` | planetas que tiene / que existen |
| `streak` | racha de días actual y la mejor |
| `achievements` | `unlocked`/`total` y `featured`: hasta 6 logros destacados (los de mayor nivel y más recientes) con `id`, `name`, `icon`, `tier`, `tierName`, `maxTier` |
| `stats` | resumen: partidas, respuestas, aciertos, `accuracy` (% entero), mejor combo, partidas perfectas, batallas online jugadas y ganadas |
| `relation` | `"self"`, `"friend"`, `"incoming"` (me ha enviado solicitud), `"outgoing"` (se la he enviado yo) o `"none"` |
| `friends` | cuántos amigos tiene |
| `online` | `true`/`false` solo si es amigo mío o soy yo; `null` para los demás (no se enseña) |

Errores: `404 not_found` si no existe ese apodo; `400 validation` si es más largo que un apodo.

```json
{"error":{"code":"not_found","message":"No encontramos a ningún jugador con ese apodo."}}
```

Las estadísticas **personales** del jugador (`GET /api/stats`) están en §12.3.

## 16. Paquetes propios (`/api/custom-packs`)

<!-- área: extras -->

Paquetes de preguntas creados por el jugador (o por su familia o su profe). Todas las rutas
requieren sesión. **Cada paquete solo lo ve y lo usa su autor**: pedir, cambiar, exportar o borrar el
paquete de otra persona responde siempre `404 not_found`, igual que si no existiera.

- Máximo **20 paquetes** por jugador y **200 preguntas** por paquete. Un paquete se puede **jugar**
  (`playable: true`) cuando tiene **5 preguntas o más**.
- Se juegan en salas privadas y en modo clase creadas por **su autor**, con el id público
  `"custom:<id>"` (campo `packId`). No valen para los modos individuales ni para la batalla rápida,
  y no dan progreso de planetas.
- Todos los textos pasan el filtro de palabras malsonantes y se guardan sin espacios sobrantes.
  **El cliente debe pintarlos con `textContent`**, nunca como HTML.
- Límites de frecuencia: 120 altas/cambios por minuto y 40 importaciones cada 10 minutos por jugador.

**Paquete (resumen)**: `{ id, packId, name, description, emoji, colors, style, questionCount, questionCounts, playable, createdAt, updatedAt }`

| Campo | Significado |
|---|---|
| `id` | número; es el `:id` de las rutas |
| `packId` | `"custom:<id>"`: el id que se pone en `packIds` al crear una sala |
| `name` | 2–40 caracteres |
| `description` | 0–200 caracteres |
| `emoji` | un solo emoji (por defecto `"⭐"`) |
| `colors` | exactamente 3 colores `"#RRGGBB"` (se devuelven en mayúsculas) |
| `style` | textura del planeta, una de `styles` |
| `questionCounts` | preguntas por dificultad `{"1":n,"2":n,"3":n}` |

**Pregunta**: `{ id, position, d, t, q, o, a, x }`, el mismo formato que los planetas oficiales:

| Campo | Significado |
|---|---|
| `d` | dificultad: `1` fácil, `2` media, `3` difícil |
| `t` | `"multiple"` (4 opciones) o `"truefalse"` |
| `q` | enunciado, 3–150 caracteres |
| `o` | en `multiple`: exactamente 4 opciones distintas de 1–42 caracteres; en `truefalse`: `null` (no se envía) |
| `a` | en `multiple`: índice 0–3 de la opción correcta; en `truefalse`: `true` o `false` |
| `x` | explicación, 0–180 caracteres (**opcional** aquí; en los oficiales es obligatoria) |

Como el autor es quien escribe las preguntas, el editor **sí** recibe la respuesta correcta (`a`).
Durante una partida se aplican las normas de siempre: los jugadores no la reciben antes de contestar.

### `GET /api/custom-packs`

Lista los paquetes del jugador (por orden de creación) y todo lo que el editor necesita
para validar antes de enviar. Recién registrado:

```json
{"packs":[],"limits":{"maxPacks":20,"maxQuestions":200,"minQuestionsToPlay":5,"nameMin":2,"nameMax":40,"descriptionMax":200,"questionMin":3,"questionMax":150,"optionMax":42,"explanationMax":180,"options":4},"styles":["rings","stripes","continents","spots","gas","craters","crystals","lava","ice"],"defaults":{"emoji":"⭐","colors":["#6C4DF6","#3A1C71","#FFD166"],"style":"spots"},"csvColumns":["dificultad","tipo","pregunta","opcion1","opcion2","opcion3","opcion4","correcta","explicacion"]}
```

Con paquetes (recortado a uno):

```json
{"packs":[{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":7,"questionCounts":{"1":3,"2":3,"3":1},"playable":true,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.860Z"}],"limits":{"maxPacks":20,"maxQuestions":200,"minQuestionsToPlay":5,"nameMin":2,"nameMax":40,"descriptionMax":200,"questionMin":3,"questionMax":150,"optionMax":42,"explanationMax":180,"options":4},"styles":["rings","stripes","continents","spots","gas","craters","crystals","lava","ice"],"defaults":{"emoji":"⭐","colors":["#6C4DF6","#3A1C71","#FFD166"],"style":"spots"},"csvColumns":["dificultad","tipo","pregunta","opcion1","opcion2","opcion3","opcion4","correcta","explicacion"]}
```

### `POST /api/custom-packs`

Crea un paquete vacío. Cuerpo: `name` obligatorio; `description`, `emoji`, `colors` y `style`
opcionales (si faltan se usan los de `defaults`).

```json
{"name":"Los ríos de mi pueblo","description":"Preguntas para el examen del jueves.","emoji":"🏞️","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents"}
```

Respuesta:

```json
{"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Preguntas para el examen del jueves.","emoji":"🏞️","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":0,"questionCounts":{"1":0,"2":0,"3":0},"playable":false,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.816Z"}}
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
{"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":7,"questionCounts":{"1":3,"2":3,"3":1},"playable":true,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.860Z","questions":[{"id":1,"position":1,"d":1,"t":"multiple","q":"¿Qué río pasa por la ciudad de Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."},{"id":3,"position":2,"d":1,"t":"multiple","q":"¿Dónde nace el Ebro?","o":["Fontibre","Madrid","Sevilla","Lugo"],"a":0,"x":"Nace en Fontibre, Cantabria."},{"id":4,"position":3,"d":2,"t":"truefalse","q":"El Guadalquivir pasa por Sevilla.","o":null,"a":true,"x":"Y también por Córdoba."}]}}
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

### `DELETE /api/custom-packs/:id`

Borra el paquete y todas sus preguntas. No se puede deshacer.

```json
{"ok":true}
```

### `POST /api/custom-packs/:id/duplicate`

Crea una copia con el nombre `"Copia de <nombre>"` (recortado a 40 caracteres) y las mismas preguntas.

```json
{"pack":{"id":3,"packId":"custom:3","name":"Copia de Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":7,"questionCounts":{"1":3,"2":3,"3":1},"playable":true,"createdAt":"2026-12-20T16:51:29.871Z","updatedAt":"2026-12-20T16:51:29.871Z"}}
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
{"question":{"id":1,"position":1,"d":1,"t":"multiple","q":"¿Qué río pasa por Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."},"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":1,"questionCounts":{"1":1,"2":0,"3":0},"playable":false,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.828Z"}}
```

Errores (reales). Con varios fallos a la vez, `message` y `details.field` son los del primero y
`details.errors` los trae todos:

```json
{"error":{"code":"validation","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil).","details":{"field":"d","errors":[{"field":"d","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil)."},{"field":"q","message":"«pregunta» es demasiado corto (mínimo 3 letras)."},{"field":"o","message":"Hacen falta exactamente 4 respuestas."},{"field":"a","message":"Marca cuál de las 4 respuestas es la correcta."}]}}}
{"error":{"code":"conflict","message":"Esa pregunta ya está en el paquete.","details":{"field":"q","reason":"duplicate_question"}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.field`: `d`, `t`, `q`, `x`, `o`, `o[i]` (opción número i, desde 0), `a` |
| 409 | `conflict` | `details.reason: "duplicate_question"` (mismo enunciado, sin contar mayúsculas ni tildes) o `"max_questions"` (ya hay 200) |

### `PUT /api/custom-packs/:id/questions/:questionId`

Sustituye una pregunta entera (mismo cuerpo y mismos errores que al añadir). Respuesta: `{ question, pack }`.

```json
{"question":{"id":1,"position":1,"d":1,"t":"multiple","q":"¿Qué río pasa por la ciudad de Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."},"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":2,"questionCounts":{"1":1,"2":1,"3":0},"playable":false,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.840Z"}}
```

### `DELETE /api/custom-packs/:id/questions/:questionId`

```json
{"ok":true,"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":1,"questionCounts":{"1":1,"2":0,"3":0},"playable":false,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.844Z"}}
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

**JSON**: `{ "questions": [ <pregunta>, ... ] }`, un array de preguntas directamente, o un archivo
exportado (`GET .../export?format=json`). Cada pregunta con el formato de arriba (`d, t, q, o, a, x`).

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
{"imported":0,"total":4,"valid":2,"invalid":2,"errors":[{"row":3,"field":"d","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil)."},{"row":5,"field":"q","message":"«pregunta» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!"}],"dryRun":true,"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":1,"questionCounts":{"1":1,"2":0,"3":0},"playable":false,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.844Z"}}
{"imported":2,"total":4,"valid":2,"invalid":2,"errors":[{"row":3,"field":"d","message":"La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil)."},{"row":5,"field":"q","message":"«pregunta» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!"}],"dryRun":false,"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":3,"questionCounts":{"1":2,"2":1,"3":0},"playable":false,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.853Z"}}
```

Archivo enviado tal cual (`Content-Type: text/csv`, separador coma, comillas, respuesta por letra y por texto):

```
POST /api/custom-packs/1/import?format=csv&mode=append
dificultad,tipo,pregunta,opcion1,opcion2,opcion3,opcion4,correcta,explicacion
3,multiple,"¿Cuál es el río más caudaloso de España?",Ebro,"Tajo, el largo",Segura,Júcar,A,"Es el Ebro, con diferencia."
2,multiple,¿Qué río pasa por Toledo?,Tajo,Ebro,Miño,Turia,Tajo,
```

```json
{"imported":2,"total":2,"valid":2,"invalid":0,"errors":[],"dryRun":false,"pack":{"id":1,"packId":"custom:1","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":5,"questionCounts":{"1":2,"2":2,"3":1},"playable":true,"createdAt":"2026-12-20T16:51:29.816Z","updatedAt":"2026-12-20T16:51:29.857Z"}}
```

Respuesta: `{ imported, total, valid, invalid, errors, dryRun, pack }` (`pack` = resumen actualizado).
Las preguntas repetidas (dentro del archivo o respecto a las que ya hay en modo `append`) cuentan
como error de su fila («Esta pregunta está repetida.»), y también las que ya no caben en el paquete
(«No cabe: un paquete puede tener como mucho 200 preguntas.»).

Errores:

```json
{"error":{"code":"validation","message":"Hay unas comillas sin cerrar en la fila 2.","details":{"field":"data","reason":"unreadable_file"}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.reason: "import_errors"` (hay filas con errores y no se pidió `onlyValid`; trae `total`, `valid`, `invalid`, `errors[]`) · `"unreadable_file"` (no es un CSV/JSON legible, falta la cabecera, comillas sin cerrar, más de 1000 filas, archivo vacío) · `details.field: "format"`/`"mode"` |
| 413 | `payload_too_large` | cuerpo JSON de más de 100 kB o archivo de más de 512 kB |

### `GET /api/custom-packs/:id/export?format=json|csv`

Descarga el paquete (`Content-Disposition: attachment`). `format` por defecto `json`.

- JSON (`Content-Type: application/json`, archivo `los-rios-de-mi-pueblo.json`):

```json
{"format":"trivigalaxia-pack","version":1,"name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questions":[{"d":1,"t":"multiple","q":"¿Qué río pasa por la ciudad de Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":0,"x":"El Ebro cruza Zaragoza de camino al Mediterráneo."},{"d":1,"t":"multiple","q":"¿Dónde nace el Ebro?","o":["Fontibre","Madrid","Sevilla","Lugo"],"a":0,"x":"Nace en Fontibre, Cantabria."},{"d":2,"t":"truefalse","q":"El Guadalquivir pasa por Sevilla.","a":true,"x":"Y también por Córdoba."},{"d":3,"t":"multiple","q":"¿Cuál es el río más caudaloso de España?","o":["Ebro","Tajo, el largo","Segura","Júcar"],"a":0,"x":"Es el Ebro, con diferencia."},{"d":2,"t":"multiple","q":"¿Qué río pasa por Toledo?","o":["Tajo","Ebro","Miño","Turia"],"a":0,"x":""},{"d":1,"t":"multiple","q":"¿Cuánto es 11 + 11?","o":["22","23","24","25"],"a":0,"x":"11 + 11 = 22."},{"d":2,"t":"multiple","q":"¿Cuánto es 12 + 12?","o":["24","25","26","27"],"a":0,"x":"12 + 12 = 24."}]}
```

- CSV (`Content-Type: text/csv; charset=utf-8`, archivo `los-rios-de-mi-pueblo.csv`): con marca BOM
  para que Excel lo abra con tildes, separador `;` y saltos `\r\n`. `correcta` va como número 1–4 o
  `verdadero`/`falso`. Las celdas que empiezan por `=`, `+`, `-` o `@` llevan un apóstrofo delante
  (protección frente a fórmulas en hojas de cálculo) que la importación vuelve a quitar.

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

Crea un paquete **nuevo** a partir de un JSON exportado (para pasar un paquete de una cuenta a otra o
compartirlo entre profes). Cuerpo: `{ "data": <objeto o texto del archivo exportado>, "onlyValid": false }`,
o el archivo tal cual como `text/plain` (`?onlyValid=1`). Hace falta `name`; el resto del aspecto es opcional.

```json
{"imported":7,"total":7,"valid":7,"invalid":0,"errors":[],"dryRun":false,"pack":{"id":2,"packId":"custom:2","name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents","questionCount":7,"questionCounts":{"1":3,"2":3,"3":1},"playable":true,"createdAt":"2026-12-20T16:51:29.868Z","updatedAt":"2026-12-20T16:51:29.869Z"}}
```

Errores: los de crear un paquete y los de importar. Si algo falla no se crea nada.

## 17. Zona de adultos (`/api/adults`)

<!-- área: extras -->

Ajustes sensibles de la cuenta, protegidos para que no los cambie un niño. Todas las rutas requieren
sesión (cookie). Las de «dentro de la zona» exigen además una **sesión de adulto**: un token que se
envía en la cabecera `X-Adult-Token`.

**Cómo se entra**

1. `GET /api/adults/status` → `hasPin`.
2. **Si no hay PIN** (primera vez): puerta parental `POST /gate` → `POST /gate/answer` (devuelve
   `gateToken`) → `POST /pin` con el `gateToken` y el PIN elegido → `adultToken`.
3. **Si ya hay PIN**: `POST /unlock` con el PIN → `adultToken`. (No hace falta la puerta.)
4. **PIN olvidado**: puerta parental + `POST /pin/reset` con el código de recuperación de la cuenta.
   Sin PIN ni código, quien administre el servidor puede quitar el PIN con
   `node tools/reset-password.mjs <apodo> --clear-pin`.

**La sesión de adulto** dura **10 minutos** fijos (no se alarga al usarla) y vale solo para ese
jugador y esa sesión de navegador. El token solo se guarda en la memoria del servidor: si el servidor
se reinicia hay que volver a escribir el PIN. **El cliente debe guardarlo solo en memoria** (nunca en
`localStorage`) y olvidarlo al salir de la zona. Cuando una ruta protegida responde
`403 adult_required`, hay que volver a pedir el PIN:

```json
{"error":{"code":"adult_required","message":"Esta parte es solo para personas adultas. Hay que escribir el PIN.","details":{"reason":"missing"}}}
{"error":{"code":"adult_required","message":"Esta parte es solo para personas adultas. Hay que escribir el PIN.","details":{"reason":"invalid"}}}
{"error":{"code":"adult_required","message":"Esta parte es solo para personas adultas. Hay que escribir el PIN.","details":{"reason":"expired"}}}
```

`details.reason`: `"missing"` (sin cabecera), `"invalid"` (token desconocido, cerrado o de otra sesión) o
`"expired"` (pasaron los 10 minutos).

El permiso online, los minutos de descanso y si hay PIN llegan también en `GET /api/me` →
`user.permissions`: `{"online":"private-only","hasAdultPin":true,"breakMinutes":30}`.

### 17.1 Entrada (sin sesión de adulto)

#### `GET /api/adults/status`

Admite la cabecera `X-Adult-Token` (opcional) para saber si el token sigue vivo.

```json
{"hasPin":false,"pinLockedUntil":null,"unlocked":false,"expiresAt":null,"expiresInSeconds":0}
{"hasPin":true,"pinLockedUntil":null,"unlocked":true,"expiresAt":"2026-12-20T17:01:30.015Z","expiresInSeconds":600}
{"hasPin":true,"pinLockedUntil":"2026-12-20T17:06:30.483Z","unlocked":false,"expiresAt":null,"expiresInSeconds":0}
```

`pinLockedUntil`: fecha hasta la que el PIN está bloqueado por fallos (`null` si no lo está).
`expiresInSeconds`: segundos que le quedan a la sesión de adulto (0 si no hay).

#### `POST /api/adults/gate`

Pide la operación de la puerta parental: una multiplicación de un número de dos cifras por uno de una
cifra. Sin cuerpo. Solo hay una operación viva por jugador (pedir otra anula la anterior), caduca a los
**2 minutos** y admite **3 intentos**. Límite: 30 cada 10 minutos.

```json
{"challengeId":"b8a06d89-2321-455e-9e25-7da64d0e2fa8","a":53,"b":8,"question":"53 × 8","attempts":3,"expiresInSeconds":120}
```

El cliente puede pintar `question` tal cual («¿Cuánto es 99 × 8?»). La respuesta no viaja nunca.

#### `POST /api/adults/gate/answer`

Cuerpo: `{ "challengeId": "<id>", "answer": <número entero 0–9999> }` (`answer` también vale como texto `"792"`).

```json
{"ok":true,"gateToken":"hefZH1kuXPjq6NZfJSPOkuzNvfWoFIMQ7q7EXrKqdzM","expiresInSeconds":300,"hasPin":false}
```

`gateToken` vale 5 minutos y un solo uso; se envía en `POST /pin` o `POST /pin/reset`. `hasPin` indica
cuál de los dos toca.

Errores (reales):

```json
{"error":{"code":"validation","message":"Ese resultado no es correcto.","details":{"field":"answer","reason":"wrong_answer","attemptsLeft":2}}}
{"error":{"code":"conflict","message":"Esa operación ha caducado. Pide otra.","details":{"reason":"gate_expired"}}}
{"error":{"code":"rate_limited","message":"Demasiados intentos. Espera unos minutos antes de volver a probar.","details":{"reason":"gate_blocked","retryAfterSeconds":300}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | `details.reason: "wrong_answer"` con `attemptsLeft`; al llegar a 0 la operación se anula y hay que pedir otra |
| 409 | `conflict` | `details.reason: "gate_expired"`: operación caducada, ya usada, agotada o inexistente → pedir otra |
| 429 | `rate_limited` | `details.reason: "gate_blocked"`: 6 fallos en 10 minutos bloquean la puerta 5 minutos (`retryAfterSeconds`) |

#### `POST /api/adults/pin`

Crea el PIN (solo si la cuenta no tiene) y abre la sesión de adulto.
Cuerpo: `{ "gateToken": "<token>", "pin": "4821" }`. **`pin` es un texto de exactamente 4 dígitos**
(como texto para no perder los ceros de delante: `"0042"`).

```json
{"adultToken":"XCJSAj2nuH-yLixPzV6nVu5MoTrQjDsdYBGEbuYti5I","expiresAt":"2026-12-20T17:01:30.015Z","expiresInSeconds":600}
```

Errores (reales):

```json
{"error":{"code":"validation","message":"El PIN debe tener 4 números.","details":{"field":"pin"}}}
{"error":{"code":"forbidden","message":"Primero hay que resolver la operación de la puerta.","details":{"reason":"gate_required"}}}
{"error":{"code":"conflict","message":"Esta cuenta ya tiene PIN de adultos. Escríbelo para entrar.","details":{"reason":"pin_exists"}}}
```

#### `POST /api/adults/unlock`

Entra con el PIN. Cuerpo: `{ "pin": "4821" }`. Respuesta: la misma que al crear el PIN
(`{ adultToken, expiresAt, expiresInSeconds }`). Puede haber hasta 5 sesiones de adulto vivas por jugador.

Errores (reales):

```json
{"error":{"code":"validation","message":"Ese PIN no es correcto.","details":{"field":"pin","reason":"wrong_pin","attemptsLeft":4}}}
{"error":{"code":"rate_limited","message":"El PIN está bloqueado por demasiados fallos. Inténtalo más tarde.","details":{"reason":"pin_locked","lockedUntil":"2026-12-20T17:06:30.483Z","retryAfterSeconds":900}}}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation` | PIN con formato incorrecto (`details.field: "pin"`) o PIN equivocado (`details.reason: "wrong_pin"`, `attemptsLeft`) |
| 409 | `conflict` | `details.reason: "no_pin"`: la cuenta aún no tiene PIN |
| 429 | `rate_limited` | `details.reason: "pin_locked"`: al **5.º fallo seguido** el PIN se bloquea **15 minutos** (el doble cada vez que se repite, hasta 24 h). Cabecera `Retry-After`, `details.lockedUntil` y `details.retryAfterSeconds`. Mientras dura, ni el PIN correcto entra |

Un acierto pone el contador de fallos a cero.

#### `POST /api/adults/pin/reset`

PIN olvidado. Cuerpo: `{ "gateToken": "<token de la puerta>", "recoveryCode": "LUNA-METEORO-5402", "pin": "5555" }`.
Pone el PIN nuevo, cierra las sesiones de adulto anteriores y abre una nueva (misma respuesta que
`/unlock`). El código de recuperación **no** se gasta. Los fallos cuentan para el mismo bloqueo que el PIN:

```json
{"error":{"code":"validation","message":"Ese código de recuperación no es correcto.","details":{"field":"recoveryCode","reason":"wrong_code","attemptsLeft":4}}}
```

#### `POST /api/adults/lock`

Cierra la sesión de adulto (botón «Salir»). Cabecera `X-Adult-Token`. Siempre responde `{"ok":true}`.

### 17.2 Dentro de la zona (cabecera `X-Adult-Token` obligatoria)

#### `GET /api/adults/overview`

Todo lo necesario para pintar la pantalla principal de la zona.

```json
{"account":{"username":"ProfeLuna","grade":4,"createdAt":"2026-12-20T16:51:29.793Z"},"settings":{"onlinePermission":"all","breakMinutes":45},"options":{"onlinePermissions":[{"id":"all","name":"Todo permitido","description":"Puede jugar batallas rápidas contra otros jugadores y entrar en salas con código."},{"id":"private-only","name":"Solo salas con código","description":"Solo puede jugar con quien le dé un código de sala (familia, amigos, clase)."},{"id":"off","name":"Sin juego online","description":"Solo puede jugar a los modos individuales."}],"breakMinutes":{"off":0,"min":15,"max":120}},"session":{"hasPin":true,"pinLockedUntil":null,"unlocked":true,"expiresAt":"2026-12-20T17:01:30.015Z","expiresInSeconds":600}}
```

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

Errores (reales):

```json
{"error":{"code":"validation","message":"El aviso de descanso puede estar desactivado (0) o entre 15 y 120 minutos.","details":{"field":"breakMinutes"}}}
{"error":{"code":"validation","message":"«permiso de juego online» no es una opción válida.","details":{"field":"onlinePermission"}}}
```

El cambio de permiso se aplica a las acciones online siguientes; no expulsa de una partida ya empezada.

#### `POST /api/adults/pin/change`

Cuerpo: `{ "pin": "9034" }`. Respuesta `{"ok":true}`. La sesión de adulto actual sigue valiendo.

#### `POST /api/adults/recovery-code`

Genera un código de recuperación nuevo. **El anterior deja de valer y este solo se enseña esta vez.** Sin cuerpo.

```json
{"recoveryCode":"MAR-HADA-7677"}
```

#### `POST /api/adults/password`

Cambia la contraseña sin pedir la actual (para eso está el PIN). Cuerpo: `{ "newPassword": "planeta-rojo-31" }`
(6–64 caracteres). Cierra la sesión en los demás dispositivos; este sigue dentro. Respuesta `{"ok":true}`.

```json
{"error":{"code":"validation","message":"La contraseña nueva debe tener al menos 6 caracteres.","details":{"field":"newPassword"}}}
```

#### `GET /api/adults/learning`

Resumen de aprendizaje para la familia: los mismos campos que `GET /api/stats` (§12.3) más
`source`, `username`, `grade`, `reviewPending` (preguntas falladas pendientes de repasar) y `generatedAt`.
Ejemplo real de una cuenta recién creada, recortado (`byMode` trae los 9 modos y `days` 14 días):

```json
{"source":"stats","username":"ProfeLuna","grade":4,"reviewPending":0,"generatedAt":"2026-12-20T16:51:30.025Z","totals":{"games":0,"answers":0,"correct":0,"accuracy":0,"bestStreak":0,"perfectGames":0,"onlineGames":0,"onlineWins":0,"avgMs":0,"daysPlayed":0},"records":{"bestStreak":0,"loginStreak":1,"bestLoginStreak":1,"bestTrophies":0,"stars":0},"byPack":[],"bestPack":null,"weakestPack":null,"byDifficulty":[{"difficulty":1,"name":"Fácil","icon":"🌱","answers":0,"correct":0,"accuracy":0,"avgMs":0},{"difficulty":2,"name":"Media","icon":"🚀","answers":0,"correct":0,"accuracy":0,"avgMs":0},{"difficulty":3,"name":"Difícil","icon":"🔥","answers":0,"correct":0,"accuracy":0,"avgMs":0}],"byMode":[{"mode":"classic","name":"Partida rápida","icon":"⚡","games":0,"bestScore":0,"bestCorrect":0,"wins":0},{"mode":"timeattack","name":"Contrarreloj","icon":"⏱️","games":0,"bestScore":0,"bestCorrect":0,"wins":0}],"days":[{"day":"2026-12-19","answers":0,"correct":0,"accuracy":0,"avgMs":0,"games":0,"score":0},{"day":"2026-12-20","answers":0,"correct":0,"accuracy":0,"avgMs":0,"games":0,"score":0}]}
```

`source` es `"stats"` normalmente. Si el servidor no tuviera el servicio de estadísticas sería
`"answer_stats"` y faltarían `records`, `byMode`, y los campos `games`/`score`/`bestStreak`... (solo
respuestas, aciertos, `accuracy` y `avgMs`): el cliente debe pintar cada bloque solo si viene.

#### `GET /api/adults/export`

Descarga **todos** los datos de la cuenta en JSON (`Content-Disposition: attachment; filename="trivigalaxia-datos-2026-12-20.json"`).
Como hay que enviar la cabecera `X-Adult-Token`, no vale un enlace normal: se pide con `fetch` y se
guarda con un `Blob`.

Ejemplo real recortado a una fila por tabla:

```json
{"format":"trivigalaxia-export","version":1,"exportedAt":"2026-12-20T16:51:30.312Z","user":{"id":1,"username":"ProfeLuna","username_norm":"profeluna","grade":4,"coins":150,"gems":5,"xp":0,"trophies":0,"best_trophies":0,"equipped_avatar":"lumi","equipped_frame":"basico","equipped_theme":"galaxia","equipped_title":"novato","settings":{},"flags":{},"online_permission":"private-only","break_minutes":30,"login_streak":1,"best_login_streak":1,"last_login_day":"2026-12-20","streak_shield_month":null,"created_at":"2026-12-20T16:51:29.793Z","updated_at":"2026-12-20T16:51:30.307Z","last_seen_at":"2026-12-20T16:51:29.796Z"},"tables":{"custom_packs":[{"id":1,"user_id":1,"name":"Los ríos de mi pueblo","description":"Repaso de los ríos de España.","emoji":"🌊","color":"#2E86DE","created_at":"2026-12-20T16:51:29.816Z","updated_at":"2026-12-20T16:51:29.860Z","colors":["#2E86DE","#0B3D91","#F9CA24"],"style":"continents"}],"owned_items":[{"user_id":1,"kind":"avatar","item_id":"bolt","source":"free","acquired_at":"2026-12-20T16:51:29.794Z"}],"owned_packs":[{"user_id":1,"pack_id":"cultura","source":"free","acquired_at":"2026-12-20T16:51:29.794Z"}],"powerups":[{"user_id":1,"powerup_id":"fifty","qty":2}],"sessions":[{"user_id":1,"created_at":"2026-12-20T16:51:29.795Z","last_used_at":"2026-12-20T16:51:29.795Z","expires_at":"2027-01-19T16:51:29.795Z"}],"wallet_log":[{"id":1,"user_id":1,"currency":"coins","delta":150,"balance_after":150,"reason":"welcome","created_at":"2026-12-20T16:51:29.793Z"}],"custom_questions":[{"id":1,"pack_id":1,"position":1,"d":1,"t":"multiple","q":"¿Qué río pasa por la ciudad de Zaragoza?","o":["Ebro","Tajo","Duero","Miño"],"a":"0","x":"El Ebro cruza Zaragoza de camino al Mediterráneo.","created_at":"2026-12-20T16:51:29.828Z","updated_at":"2026-12-20T16:51:29.840Z"}]}}
```

- `user`: la fila de la cuenta. `tables`: una clave por cada tabla con datos del jugador (las vacías no salen).
- Los nombres de campo son los de la base de datos (`snake_case`), las fechas van en ISO y los campos JSON ya vienen como objetos.
- **Nunca** incluye contraseñas, PIN, códigos ni identificadores de sesión (ni siquiera cifrados).

#### `POST /api/adults/delete-account`

Borra la cuenta **de verdad y para siempre**: perfil, progreso, monedas, inventario, amigos, paquetes
propios, estadísticas, sesiones... Cuerpo: `{ "password": "<contraseña de la cuenta>" }`. Límite: 10 intentos cada 15 minutos.

```json
{"ok":true,"deleted":true}
```

Tras responder, la cookie de sesión queda borrada, las conexiones WebSocket del jugador se cierran
(código `4002`, motivo `account_deleted`) y el apodo queda libre. En los resúmenes de partidas online
y los informes de clase de **otros** jugadores aparece como «Jugador eliminado». El cliente debe volver
a la pantalla de entrada:

```json
{"error":{"code":"unauthorized","message":"Tienes que entrar con tu cuenta."}}
{"error":{"code":"invalid_credentials","message":"El apodo o la contraseña no son correctos."}}
```

Error (real):

```json
{"error":{"code":"validation","message":"La contraseña no es correcta.","details":{"field":"password"}}}
```

## 18. Administración (`/api/admin`)

<!-- área: extras -->

Solo para los apodos de la variable de entorno `ADMIN_USERS` (separados por comas, sin distinguir
mayúsculas ni tildes). `GET /api/me` → `user.isAdmin` dice si el jugador lo es. Para cualquier otro:

```json
{"error":{"code":"forbidden","message":"Esta zona es solo para administradores."}}
```

### `GET /api/admin/stats`

Estadísticas básicas del servidor. Solo lectura.

```json
{"generatedAt":"2026-12-20T16:51:30.314Z","day":"2026-12-20","server":{"uptimeSeconds":2,"environment":"development","node":"v22.23.5","memoryMb":162,"moduleErrors":[]},"users":{"total":2,"newToday":2,"newLast7Days":2,"activeToday":2,"activeLast7Days":2,"withAdultPin":1,"sessions":2},"games":{"total":0,"today":0,"last7Days":0,"online":0,"byModeLast7Days":{},"onlineMatches":{"total":0,"last7Days":0}},"answers":{"total":0,"today":0},"live":{"connections":0,"identities":0,"users":0,"online":{"rooms":0,"byMode":{"quick":0,"private":0,"class":0},"players":0,"seats":0,"queue":0,"invites":0,"timers":0}},"packs":{"loaded":22,"questions":1980,"skipped":[]},"customPacks":{"packs":22,"questions":14},"database":{"sizeBytes":258048,"fileBytes":4096,"walBytes":898192,"inMemory":false}}
```

| Campo | Significado |
|---|---|
| `day` | día de juego actual (horario de Madrid) |
| `server` | segundos encendido, entorno (`development`/`production`), versión de Node, memoria en MB y `moduleErrors`: módulos del servidor que no pudieron cargarse (`[]` = todo bien) |
| `users` | cuentas totales, nuevas hoy y en 7 días, **activas hoy y en los últimos 7 días** (han entrado), con PIN de adultos y sesiones abiertas |
| `games` | partidas terminadas (cada jugador de una partida online cuenta una): total, hoy, 7 días, online, por modo en 7 días; `onlineMatches` = partidas online distintas |
| `answers` | respuestas contestadas: total y hoy |
| `live` | ahora mismo: conexiones WebSocket, identidades y usuarios conectados. `live.online` (salas activas, jugadores, cola...) solo aparece si el módulo de tiempo real está cargado; su forma la define ese módulo (§20.2) |
| `packs` | planetas oficiales cargados, total de preguntas y `skipped` (planetas del manifiesto que no se pudieron cargar) |
| `customPacks` | paquetes propios y preguntas en total |
| `database` | `sizeBytes` (páginas en uso), `fileBytes` y `walBytes` (archivos en disco), `inMemory` |

La misma información básica, sin tener cuenta de administrador, se obtiene en el servidor con
`node tools/stats.mjs`.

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
