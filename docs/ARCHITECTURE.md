# TriviGalaxia — Arquitectura del servidor

Guía para quien construya encima de la base del servidor (economía/meta, partidas individuales,
tiempo real, extras). La fuente de verdad del producto es `docs/SPEC.md`; aquí se explica **cómo
está montado el servidor y qué interfaces son estables**. La API que ve el cliente está en
`docs/API.md`.

Índice: [1 Mapa](#1-mapa-de-carpetas) · [2 Arranque y configuración](#2-arranque-y-configuración) ·
[3 El contexto `ctx`](#3-el-contexto-ctx) · [4 Cómo añadir tu área](#4-cómo-añadir-tu-área-sin-tocar-archivos-ajenos) ·
[5 Convenciones](#5-convenciones-obligatorias) · [6 Recompensas y eventos](#6-recompensas-y-eventos) ·
[7 Servicios centrales](#7-servicios-centrales) · [8 Autenticación](#8-autenticación-ctxauth) ·
[9 Utilidades `lib/`](#9-utilidades-serverlib) · [10 WebSocket](#10-pasarela-websocket-ctxgateway) ·
[11 Base de datos](#11-base-de-datos) · [12 Tests](#12-tests)

---

## 1. Mapa de carpetas

```
server/
  index.js            createServer(options) + arranque directo (node server/index.js)
  config.js           loadConfig(options, env)
  db/
    index.js          openDatabase, createTx, parseJson
    migrate.js        sistema de migraciones
    migrations/       001_initial.js (esquema completo) + las que añadan las áreas
  lib/                errors, validate, rateLimit, rng, dates, profanity, recoveryCode, logger,
                      http (asyncHandler), registry, loader, context
  auth/               passwords (scrypt), sessions (cookie), middleware, account (contraseña/código),
                      adultPassword (contraseña de adultos de la instalación: siembra, límites, cambio),
                      visiblePasswords (copia cifrada de las que pone un adulto a un alumno)
  services/           *.js → se cargan solos; cada uno exporta por defecto una fábrica create(ctx)
  routes/             *.js → se cargan solos; cada uno exporta por defecto register(ctx)
  realtime/           gateway.js (infraestructura) + *.js que se cargan solos: register(ctx)
shared/               constantes, catálogo, formats.js (reglas de unir, ordenar y escribir) y sounds.js (preguntas con sonido); los importan servidor y cliente: NO duplicar valores
content/              packs.manifest.json + packs/<id>.json + image-questions/<id>.json + images.json (docs/IMAGENES.md)
                      + format-questions/<id>.json (docs/FORMATOS.md)
                      + sound-questions/<id>.json y sounds.json (docs/SONIDO.md)
                      + map-questions/<id>.json y maps.json (docs/MAPAS.md); lo que baja el navegador, en public/maps/
                      + crosswords/<mapa>.json, crosswords.puzzles.json y crosswords.giants.json (docs/CRUCIGRAMAS.md §4, §6.1 y §13.2): llevan las soluciones
tests/                helpers.js, fixtures/, unit/, integration/
```

Servicios centrales (base): `events`, `users`, `wallet`, `inventory`, `packs`, `access`, `images`, `sounds`, `control`, `questions`,
`progression`, `rewards`, `activity`. Rutas de la base: `auth`, `me`, `packs`.

## 2. Arranque y configuración

```js
import { createServer } from './server/index.js';
const srv = await createServer({ PORT: 0, DATA_DIR: '/tmp/x' });   // no escucha todavía
const { port, url } = await srv.listen();                          // listen(port?, host?)
// srv = { app, server, wss, db, ctx, config, services, listen, close }
await srv.close();                                                 // idempotente
```

`node server/index.js` (o `npm start`) llama a `createServer()` y escucha; con `SIGTERM`/`SIGINT`
cierra ordenadamente (deja de escuchar → tareas de cierre de las áreas, con los WebSockets aún abiertos → WebSockets con código
1001 → HTTP → BD) y sale con código 0. Si a los 10 s no ha terminado, sale igualmente.

**Las salas online sobreviven a un apagado ordenado** (`docs/AULA.md` §4, `server/realtime/lib/restart.js`):

- `hub.close()` es de las primeras tareas del cierre: guarda todas las salas y la cola en `saved_rooms`, en una transacción, y avisa con
  `server_restarting`. No cobra ni informa. La sala que no se pueda guardar se cierra como siempre (`hub.closeRoom`).
- `listen()` las recupera justo antes de escuchar y las borra de la tabla en la misma transacción. Si el arranque falla antes, siguen en la
  tabla; si falla el puerto, `close()` las vuelve a guardar. Por eso `main()` atiende las señales desde antes de `listen()`.
- La espera a los que vuelven empieza al escuchar (`hub.serving()`).
- `saved_at` es cuándo se quedó la sala sin nadie: si se apaga otra vez sin que haya vuelto nadie, se conserva. A los 15 minutos, la sala termina.
- Lo guardado lleva `SAVE_VERSION`: súbelo si un cambio en la sala hace ilegible lo anterior. **Lo que añadas a una sala, a un jugador o a la
  partida se guarda solo si cabe en un JSON**; un `Map`, un `Set` o una función hacen que esa sala no se guarde (lo dice el log): trátalo en `pack` y
  `unpack`. Los temporizadores tampoco se guardan: el final de cada fase está en `PHASE_END` (`engine.js`), por su nombre.
- Con `DATA_DIR=':memory:'` no se guarda nada.

Orden de middlewares: cabeceras de seguridad + CSP → `GET /healthz` → compression → `/api`
(JSON máx. 100 kB; las fotos de `/api/custom-images` y los sonidos de `/api/custom-sounds` los lee su ruta con `readBinary`, máx. 150 y 380 KB; límite global —por usuario con sesión, por IP sin ella—, comprobación de Origin, `Cache-Control: no-store`, routers) →
`GET /img/foto/:id` y `GET /snd/audio/:id` (fotos y sonidos de los profes) → `/shared` → `public/` → *fallback* de la SPA (`index.html` para rutas sin extensión; sale con la lista de los módulos del arranque, `lib/preloads.js`, docs/CLIENT.md §14) → 404 →
manejador central de errores (formato `{ error: { code, message, details? } }`, nunca trazas).

### Configuración (`server/config.js`)

Cada clave se toma de `options` de `createServer` → variable de entorno → valor por defecto.

| Clave | Por defecto | Notas |
|---|---|---|
| `PORT` | `3000` | `0` = puerto libre |
| `HOST` | `0.0.0.0` | |
| `DATA_DIR` | `<raíz>/data` | carpeta del SQLite (`trivigalaxia.db`); `':memory:'` para BD en memoria. Si al arrancar hay un `restaurar.db` sano, pasa a ser la base (la anterior se aparta como `trivigalaxia-antes-de-restaurar-<fecha>.db`; uno roto se renombra a `restaurar.db.no-valida`). Ver docs/DEPLOY.md §9.1 |
| `CONTENT_DIR` | `<raíz>/content` | manifiesto + `packs/` |
| `PUBLIC_DIR`, `SHARED_DIR` | `public/`, `shared/` | |
| `NODE_ENV` | `development` | `production` activa cookie `Secure`, caché larga de fuentes/imágenes y carga estricta |
| `SESSION_DAYS` | `30` | caducidad deslizante |
| `TRUST_PROXY` | `false` | `true`, nº de saltos o lista de subredes (valor de `trust proxy` de Express) |
| `ADMIN_USERS` | vacío | apodos separados por comas |
| `ADULT_PASSWORD` | vacío | **secreto**: contraseña de adultos inicial de la instalación (8-64 caracteres; con otro largo el servidor no arranca y lo explica sin el valor). Se siembra cifrada en `app_kv` si no hay una guardada; nunca pisa una cambiada desde la zona (`source: zone`), pero sí sustituye a una que vino de la variable o de la herramienta si ahora es otra. Vacía y sin guardada = zona de adultos cerrada y sin cuentas de profe |
| `LEGACY_ADULT_MASTER_PIN` | `false` | `true` si sigue definida la antigua `ADULT_MASTER_PIN` (ya no se usa; su valor no se guarda): solo provoca un aviso en el log |
| `ALLOWED_ORIGINS` | vacío | orígenes extra admitidos (`https://otro.ejemplo`), además del propio host |
| `RATE_LIMITS` | `true` | `false` desactiva todos los límites (los tests lo hacen por defecto) |
| `RATE_LIMIT_RULES` | ver `DEFAULT_RATE_LIMIT_RULES` | por `options` (regla entera) o, solo el máximo, por entorno: `RATE_LIMIT_<NOMBRE>` (`apiIp` → `RATE_LIMIT_API_IP`); se mezcla con los valores por defecto |
| `SCRYPT_COST` | `16384` | parámetro N |
| `LOG_LEVEL` | `info` (`silent` en test) | `debug`/`info`/`warn`/`error`/`silent` |
| `COOKIE_SECURE` | `true` en producción | |
| `STRICT_LOAD` | `true` en producción | ver §4.5 |
| `WS_HEARTBEAT_MS` | `30000` | |
| `WS_MAX_PAYLOAD` | `16384` | bytes por mensaje WebSocket |
| `EXTRA_DIRS` | `{}` | solo `options`: `{ services, routes, realtime }` carpetas adicionales de módulos (tests) |
| `CORE_ONLY` | `false` | solo `options`: `true` carga únicamente los servicios centrales y las rutas de la base (más `EXTRA_DIRS`). Lo usan los tests de la base con `startCoreTestServer` / `createCoreTestContext` de `tests/helpers.js`, porque comprueban recompensas y avisos exactos y los oyentes de las demás áreas (logros, misiones...) los alterarían |

`options.now` (función que devuelve ms) y `options.log` también se admiten en `createServer`.

## 3. El contexto `ctx`

Un único objeto que reciben **todas** las fábricas de servicios, `register(ctx)` de rutas y
módulos de tiempo real. No hay estado global de módulo: todo cuelga de `ctx` (así cada test tiene
su servidor aislado).

| Propiedad | Qué es |
|---|---|
| `ctx.config` | configuración ya resuelta (tabla anterior) |
| `ctx.log` | `{ debug, info, warn, error }` |
| `ctx.db` | instancia de better-sqlite3 (WAL, `foreign_keys = ON`) |
| `ctx.tx(fn)` | ejecuta `fn` (SÍNCRONA) en una transacción y devuelve su resultado; anidable (savepoints) |
| `ctx.now()` | hora del servidor en ms. **Úsala siempre en vez de `Date.now()`** (los tests mueven el reloj) |
| `ctx.setClock(fn)` | cambia el reloj (solo tests) |
| `ctx.limiter` | limitador de frecuencia (§9) |
| `ctx.registry` | `addMeNotice(key, fn)`, `onClose(fn)`, `onLastClose(fn)` (§4.3, §4.4) |
| `ctx.loader` | `errors`: módulos que fallaron al cargar (§4.5) |
| `ctx.services` | todos los servicios, por nombre (`ctx.services.wallet`...) |
| `ctx.auth` | `requireAuth`, `optionalAuth`, `requireAdmin`, `checkOrigin`, `sessions`, `passwords`, contraseña/código, `adultPassword`, `visiblePasswords` (§8) |
| `ctx.gateway` | pasarela WebSocket (§10) |

Orden de construcción: config → BD + migraciones → limiter/registry → auth → gateway → servicios
centrales (en el orden de §1) → resto de `services/*.js` por orden alfabético → `init()` de los
servicios que lo tengan → módulos de `realtime/*.js` → (en `createServer`) rutas.

## 4. Cómo añadir tu área sin tocar archivos ajenos

### 4.1 Un servicio — `server/services/<nombre>.js`

```js
// server/services/missions.js → queda en ctx.services.missions (clave = nombre en camelCase:
// 'daily-rewards.js' → dailyRewards, 'custom_packs.js' → customPacks)
export default function create(ctx) {
  const { db } = ctx;
  const sql = { get: db.prepare('SELECT ... WHERE user_id = ?') };   // prepara las sentencias una vez

  // Apúntate a lo que necesites AL CARGARTE:
  ctx.services.events.on('game_end', (userId, data) => { /* ...; return { missions: [...] } */ }, { name: 'missions:game_end' });
  ctx.registry.addMeNotice('missions', (user) => countClaimable(user.id));

  return {
    list(userId) { /* ... */ },
    init() { /* opcional: se llama cuando TODOS los servicios existen */ },
  };
}
```

- Los servicios centrales ya existen cuando se crea el tuyo. Para usar un servicio de **otra área**
  (que quizá se cargue después), accede a `ctx.services.x` dentro de las funciones (acceso perezoso)
  o en `init()`, no en el cuerpo de la fábrica.
- Un archivo sin `export default` función se ignora (puede ser un módulo auxiliar). Los archivos que
  empiezan por `_` o `.` y las subcarpetas no se cargan.
- Dos servicios con la misma clave → error de carga.

### 4.2 Rutas — `server/routes/<nombre>.js`

```js
import { Router } from 'express';
import { asyncHandler } from '../lib/http.js';
import { v } from '../lib/validate.js';

export default function register(ctx) {
  const router = Router();
  router.post('/buy', ctx.auth.requireAuth, asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    const kind = v.oneOf(body.kind, 'tipo', ['pack', 'avatar'], { field: 'kind' });
    // ... ctx.tx(() => { ... })
    res.json({ rewards, wallet: ctx.services.users.getWallet(req.user.id) });
  }));
  return { path: '/shop', router };      // → /api/shop/buy
}
```

`register(ctx)` puede devolver un `Router` (se monta en `/api`), `{ path, router }` (en
`/api<path>`), un array de ambos, o nada. Ya están aplicados para todo `/api`: JSON (100 kB),
límite global por IP, comprobación de Origin en métodos que modifican y `Cache-Control: no-store`.
Los errores se **lanzan** (`throw errors.notFound('...')`); el manejador central los convierte al
formato de la SPEC. En manejadores `async` usa `asyncHandler` (Express 4 no captura promesas).
Los errores de Express, `send` o zlib que son culpa de la petición (`status` 4xx, `URIError`, `Z_*`:
URL mal codificada, `..` o byte nulo en `/shared`, gzip roto) salen como `404 not_found` (403 y 404)
o `400 validation` (el resto) y solo se registran con nivel `debug`; un 500 es siempre un fallo nuestro.
En los límites por apodo cuenta el intento ANTES del `await` que lo comprueba (`ctx.limiter.hit`, no
`peek` + `hit` después): si no, una ráfaga de peticiones a la vez se salta el límite.

### 4.3 Avisos de `GET /api/me` — `ctx.registry.addMeNotice(key, fn)`

`fn(user)` recibe el `User` interno y devuelve un JSON pequeño (número, booleano u objeto breve)
que aparece en `notices[key]`. Debe ser barata. Si lanza, el aviso vale `null` y `/api/me` no se
rompe. La base registra `chests` (nº de cofres sin abrir). Claves duplicadas → error de carga.

### 4.4 Tareas de cierre — `ctx.registry.onClose(fn)`

Si creas temporizadores, salas, etc., registra su limpieza (puede ser `async`). Se ejecutan en
orden inverso al cerrar el servidor; sin esto los tests no terminan. Los `setInterval` de larga
duración llevan además `.unref()`.

`onLastClose(fn)` es para lo que tiene que pasar al final del todo: ya no hay WebSockets ni HTTP, pero la base de datos sigue
abierta (la usa `services/games.js` para apartar las Escaleras a medias, docs/ESCALERA.md §4.9).

### 4.5 Qué pasa si un módulo falla al cargar

Fuera de producción (`STRICT_LOAD=false`), un módulo **no central** que falle al importarse o al
registrarse se **omite**: el fallo se escribe siempre en `console.error` (`[carga] archivo (fase)
ha fallado y se omite: ...`) y queda en `ctx.loader.errors` (`[{ file, phase, error }]`). Así un
archivo a medio escribir de un área no impide trabajar a las demás. En producción (o con
`STRICT_LOAD=true`) cualquier fallo tumba el arranque. Los módulos de la base siempre son
obligatorios. **En tus tests comprueba `assert.deepEqual(srv.ctx.loader.errors, [])`** si quieres
asegurarte de que tu módulo se cargó.

### 4.6 Módulos de tiempo real — `server/realtime/<nombre>.js`

`export default function register(ctx) { ctx.gateway.on('tipo', handler, { guests }) ... }` (§10).

### 4.7 Migraciones — `server/db/migrations/NNN_nombre.js`

El esquema inicial ya incluye las tablas de todas las áreas (§11): lo normal es **no necesitar
migraciones**. Para datos pequeños por usuario hay `user_kv` (`users.getData/setData`), para
contadores `user_counters` (`activity.incrCounter`), y varias tablas tienen una columna JSON libre
(`data`/`meta`). Si de verdad necesitas una tabla o columna nueva, añade un archivo **nuevo** (nunca
edites `001_initial.js`) que exporte `sql` (cadena) y/o `up(db)`; se aplica una sola vez, por orden
de nombre, dentro de una transacción. Rangos de numeración para no chocar:

| Área | Rango |
|---|---|
| base | 001–099 |
| economía/meta | 100–199 |
| partidas individuales | 200–299 |
| tiempo real | 300–399 |
| extras | 400–499 |
| Camino de niveles | 500–599 |
| avisos y cambios de preguntas, mapa de juegos (680), Multiplica Birds (690, 691) | 600–699 |

## 5. Convenciones obligatorias

- **Tiempo**: las columnas `*_at` son `INTEGER` en ms (`ctx.now()`). `day` = `'YYYY-MM-DD'` del día de
  juego en Europe/Madrid (`gameDay(ctx.now())` de `lib/dates.js`), `week` = `'YYYY-Www'`
  (`isoWeek(day)`). En la API las fechas salen en ISO 8601 (`toIso(ms)`).
- **Transacciones**: todo lo que toque monedas, gemas, inventario o progreso va dentro de
  `ctx.tx(() => { ... })`. La función es síncrona (nada de `await` dentro). Las llamadas a los
  servicios centrales se pueden anidar libremente: si la exterior lanza, se deshace todo.
- **`req.user` es una foto** tomada al empezar la petición. Después de modificar algo, vuelve a
  leer (`users.getById(id)`, `users.getWallet(id)`) antes de responder.
- **Respuestas con premio**: devuelve `{ ..., rewards, wallet }` donde `rewards` es el objeto
  uniforme (§6) y `wallet = ctx.services.users.getWallet(userId)` (saldos y nivel ya actualizados),
  para que el cliente pueda animar y dejar el marcador correcto sin otra petición.
- **Errores**: `throw errors.<tipo>('Mensaje en español para un niño', { field })`. Los `TypeError`
  que lanzan los servicios centrales ante argumentos mal formados son errores de programación
  (el cliente vería un 500): valida la entrada del usuario **antes** con `lib/validate.js`.
- **La respuesta correcta nunca viaja antes de contestar**: al cliente solo se le envía
  `questions.toPublicQuestion(q).question`; la `key` se queda en el servidor.
- **Invitados** (modo clase): `userId` es `null`. `events.emit`, `activity.recordAnswer` y
  `activity.recordGame` aceptan `null` y no hacen nada.
- SQL siempre parametrizado; sentencias preparadas una vez en la fábrica del servicio.
- Sin estado en variables de módulo (rompería el aislamiento entre tests): guárdalo en el cierre
  de la fábrica.

## 6. Recompensas y eventos

### 6.1 El objeto `rewards`

Siempre con **todas** las claves (`emptyRewards()`):

```js
{ coins: 0, gems: 0, xp: 0,
  levelUps: [ { level: 2, rewards: { coins: 50, gems: 1, powerups: {}, chests: [], items: [ { kind: 'frame', id: 'fugaz' } ], packs: [] } } ],
  powerups: { fifty: 1 },          // id → cantidad
  chests: ['wood'],                // TIPOS de cofre, uno por cofre ganado
  items: [ { kind: 'avatar', id: 'robo' } ],
  packs: ['oceanos'],
  achievements: [ { id, name, icon, tier } ],   // los rellena el área de logros
  missions: [ { id, ... } ],                    // los rellena el área de misiones
  coinsCapped: true }              // SOLO aparece si el tope diario recortó las monedas
```

- Los totales de primer nivel (`coins`, `gems`, `chests`, `items`, `packs`) **no incluyen** lo que
  va dentro de `levelUps[].rewards`: el cliente lo anima aparte. Para los saldos finales, `wallet`.
- `rewards.grant(userId, bundle, { reason, gameCoins })` es **la** forma de dar cosas: aplica el
  lote `{ coins, gems, xp, powerups, chests, items, packs }` en una transacción y devuelve el
  `rewards` resultante (con subidas de nivel y lo que devuelvan los oyentes de eventos). Omite
  cosméticos y planetas que ya tenía. Con `gameCoins: true` aplica el tope diario de monedas por
  partidas (`ECONOMY.dailyGameCoinCap`).
- `mergeRewards(a, b, ...)` une varios (completos o parciales) sin modificar los originales.

Ejemplo típico de fin de partida:

```js
const result = ctx.tx(() => {
  let rewards = ctx.services.rewards.grant(userId, { coins: 30, xp: 80 }, { reason: 'game', gameCoins: true });
  const game = ctx.services.activity.recordGame({ userId, mode: 'classic', packIds, difficulty: 2, correct: 8, total: 10, score: 950, maxStreak: 5, coins: rewards.coins, xp: rewards.xp });
  rewards = ctx.services.rewards.mergeRewards(rewards, game.rewards);   // logros/misiones de los oyentes
  return { rewards, wallet: ctx.services.users.getWallet(userId) };
});
```

### 6.2 Bus de eventos (`ctx.services.events`)

- `events.on(type, handler, { name })` → devuelve función para darse de baja.
  `handler(userId, data, type)` es **síncrono**, se ejecuta dentro de la transacción de quien
  emite (en su propio savepoint) y puede devolver un `rewards` parcial con lo que **ya ha
  otorgado** (p. ej. `{ achievements: [...], coins: 20 }` tras llamar a `rewards.grant`). Si lanza,
  se deshacen solo sus escrituras, se registra el error y el juego sigue.
- `events.emit(type, userId, data)` → `Rewards` con la suma de lo devuelto por los oyentes. Quien
  emite debe **incluirlo en su respuesta** (`mergeRewards`). Con `userId` nulo no hace nada.
  Profundidad máxima de eventos encadenados: 8.

| Evento | `data` | Quién lo emite |
|---|---|---|
| `classic_end` | `{ game, variant, won, players, reason, … }` | `classics.settle`, una vez por persona y partida de Clásicos. No emite `game_end` |
| `calc_answer` | `{ ok, skill, level }` | `classics.noteCalc`, cada operación de tu turno. No emite `answer`: el cálculo no entra en las estadísticas del Trivial |
| `answer` | `{ packId, difficulty, correct, ms, streak, mode, online }` | **base**: `activity.recordAnswer` |
| `game_end` | `{ mode, online, packIds, difficulty, correct, total, perfect, score, maxStreak, place, players, won, expired? }` (`expired`: la ha cerrado el servidor por caducada) | **base**: `activity.recordGame` |
| `login_day` | `{ days }` (los días que ha venido, contando hoy) | **base**: `users.registerLoginDay` (primera petición autenticada de cada día) |
| `pack_owned` | `{ packId, totalOwned }` | **base**: `rewards.grant` al conceder un planeta nuevo |
| `level_up` | `{ level }` | **base**: `progression.addXp`, una vez por nivel |
| `trophies` | `{ trophies, leagueId }` | **base**: `progression.addTrophies` |
| `adventure_level` | `{ packId, level, stars, newStars, boss, passed, firstClear }` | partidas individuales |
| `daily_done` | `{ correct, total, score }` | partidas individuales |
| `survival_end` | `{ correct }` | partidas individuales |
| `timeattack_end` | `{ correct }` | partidas individuales |
| `ladder_end` | `{ step, finalStep, outcome, top, cleanStep, lifelines }` | partidas individuales (Escalera estelar, `docs/ESCALERA.md` §4.8) |
| `review_done` | `{ correct, cleared }` | partidas individuales |
| `purchase` | `{ kind, id, currency, price }` | tienda |
| `chest_opened` | `{ chestId }` | inventario/cofres |
| `friend_added` | `{ totalFriends }` | amigos (emítelo para cada uno de los dos) |

`newStars` en `adventure_level` = estrellas **ganadas de más** respecto a la mejor marca anterior.

Oyentes que ya registra la base (`progression`): en `adventure_level` (si `newStars > 0` o
`firstClear`), `login_day` y `trophies` llama a `progression.checkUnlocks(userId)`, que concede
planetas y cosméticos de desbloqueo automático y devuelve sus recompensas. **Importante**: el
progreso de aventura debe estar ya escrito en `adventure_progress` cuando se emite
`adventure_level` (el oyente cuenta las estrellas en la tabla).

### 6.3 Contrato con el área de logros

Un logro cuenta como conseguido cuando su fila de `achievements_state` tiene `unlocked_at` no nulo.
Los planetas con `unlock.type = 'achievement'` y los cosméticos con `obtain.type = 'achievement'`
se conceden en `progression.checkUnlocks(userId)`: **llámala justo después de marcar un logro como
conseguido** y mezcla su resultado en las recompensas que devuelvas.

## 7. Servicios centrales

Todos documentados con JSDoc en su archivo. Resumen de la API estable:

### `users` — `server/services/users.js`

`User` interno (lo que hay en `req.user`; nunca lleva hashes): `{ id, username, usernameNorm, grade,
coins, gems, xp, trophies, bestTrophies, equipped: { avatar, frame, theme, title }, settings, flags,
onlinePermission, isTeacher, breakMinutes, loginDays, lastLoginDay, createdAt, lastSeenAt }`.

| Función | Devuelve / hace |
|---|---|
| `getById(id)`, `getByUsername(apodo)` | `User` o `null` (el apodo se busca sin mayúsculas ni tildes) |
| `requireById(id)` | `User` o lanza `not_found` |
| `usernameAvailability(apodo)` | `{ available, reason?: 'invalid'\|'bad_word'\|'taken', message? }` |
| `create({ username, passwordHash, recoveryHash, grade, avatar, teacher? })` | crea la cuenta (`teacher: true` solo desde `POST /api/auth/register` tras comprobar la contraseña de adultos) con todo lo inicial (monedas/gemas de `ECONOMY`, comodines de `POWERUP_LIMITS.startInventory`, cosméticos `free`, equipado por defecto con el avatar elegido) |
| `updateSettings(id, patch)` | mezcla parcial validada con `SETTINGS_SCHEMA`; devuelve los ajustes completos |
| `setGrade(id, 1..6)`, `setFlag(id, key, value)` | `value` nulo borra la marca |
| `setOnlinePermission(id, 'all'\|'private-only'\|'off')`, `setBreakMinutes(id, 0..240)`, `setTeacher(id, bool)` | para la zona de adultos |
| `registerLoginDay(id)` | suma el día a los que ha venido y emite `login_day`. Lo llama el middleware; no hace falta llamarla |
| `getWallet(id)` | `{ coins, gems, xp, level, xpInLevel, xpToNext, trophies }` |
| `toPublic(user)` | perfil visible por otros: `{ id, username, level, equipped, trophies, league }` |
| `toMe(user)` | vista completa de `GET /api/me → user` |
| `isAdmin(user)` | apodo en `ADMIN_USERS` (los que aún no tienen cuenta están reservados: `usernameAvailability` los da como `taken`; `create` no lo mira, para las altas desde el servidor) |
| `getData(id, key, fallback)`, `setData(id, key, value)`, `deleteData(id, key)` | almacén JSON por usuario (`user_kv`); usa un prefijo de tu área en la clave |
| `getAuthByUsername`, `getAuthById`, `setPasswordHash`, `setRecoveryHash` | bajo nivel (hashes); usa mejor `ctx.auth.*` (§8) |
| `remove(id)` | borra la cuenta y todo lo suyo (cascada) |
| `count()` | nº de cuentas |

También exporta `SETTINGS_SCHEMA`, `CLIENT_FLAGS`, `defaultSettings()` y `checkUsername(apodo)`.

### `wallet` — monedas y gemas

`addCoins(id, n, reason)`, `spendCoins(id, n, reason)`, `addGems`, `spendGems`,
`spend(id, 'coins'|'gems', n, reason)` → saldo nuevo. Atómicas; gastar sin saldo lanza
`not_enough_coins` / `not_enough_gems` y no cambia nada. `n` debe ser un entero ≥ 0 (si no,
`TypeError`). Cada movimiento queda en `wallet_log` con `reason`.
`addGameCoins(id, n, reason)` → `{ granted, capped, balance }` respeta el tope diario;
`gameCoinsRemaining(id)`; `balance(id)` → `{ coins, gems }`.

### `inventory` — cosméticos, comodines y cofres

- Cosméticos: `ownsItem(id, kind, itemId)`, `grantItem(id, kind, itemId, source)` → `true` si es
  nuevo, `listItems(id)` → `[{ kind, id, source, acquiredAt }]`, `itemsByKind(id)` →
  `{ avatar: [...], frame: [...], theme: [...], title: [...] }`, `equip(id, kind, itemId)` → lo
  equipado (lanza `not_found` si no existe en el catálogo, `locked` si no es suyo).
- Comodines: `getPowerups(id)` → `{ fifty, freeze, double, shield, skip }` (siempre todas las
  claves), `addPowerup(id, powerupId, qty)` → cantidad nueva, `consumePowerup(id, powerupId, qty)`
  → cantidad restante (lanza `conflict` si no quedan). El límite por partida
  (`POWERUP_LIMITS`) lo aplica el motor de partida, no este servicio.
- Cofres pendientes: `addChest(id, 'wood'|'silver'|'gold', source)` → id numérico,
  `listChests(id)` → `[{ id, type, source, createdAt }]`, `getChest(id, chestId)`,
  `removeChest(id, chestId)` → el cofre borrado (lanza `not_found`), `countChests(id)`.
  Abrir un cofre (tirar el botín, `removeChest`, `rewards.grant`, emitir `chest_opened`) es del
  área de economía.

### `rewards`

`grant(userId, bundle, { reason, gameCoins })`, `mergeRewards(...)`, `emptyRewards()`,
`isEmptyRewards(r)` (§6.1). Las tres últimas también se exportan como funciones del módulo
(`import { mergeRewards } from './rewards.js'`).

### `progression` — XP, niveles, trofeos y desbloqueos

Lo que da cada nivel lo dice **una sola tabla**, `shared/levels.js` (`docs/NIVELES.md` §4): el servidor paga con
`levelReward(n, { packs })` y el cliente dibuja la misma tabla. `users.levels_paid` guarda hasta qué nivel está pagada la
cuenta; se lee y se escribe en la misma transacción que el pago, y por eso repetir no paga dos veces.

- `addXp(id, n)` → `Rewards` (normalmente se usa a través de `rewards.grant({ xp })`). Primero pone la cuenta al día
  (`settleLevels`) y después, por cada nivel nuevo, concede `levelBundle(nivel)` con el motivo `level_<n>`, emite `level_up` y
  sube `levels_paid`. Cada entrada de `levelUps` lleva lo de ese nivel: `{ coins, gems, powerups, chests, items, packs }`.
- `settleLevels(id)` → la novedad guardada, o `null` si la cuenta ya estaba al día (lo normal: una lectura y nada más).
  Es el ajuste de las cuentas de antes del Camino de niveles (`levels_paid = 0`) y de las que vuelven de una temporada en la
  versión anterior: por cada nivel sin pagar, la diferencia (`levelCatchUp(n)`, motivo `level_<n>:camino`) si la curva de antes
  ya lo daba, o el premio entero con su `level_up` si lo regala la curva nueva. Lo llaman `auth/middleware.js` al entrar
  (antes de `checkUnlocks` y de lo del día nuevo), `addXp` y `checkUnlocks`.
- `levelNews(id)` → `{ fromLevel, toLevel, rewards, at }` o `null` (`users.level_news`; sale en `GET /api/me` como
  `notices.levelNews`). `markLevelNewsSeen(id)` la borra (`POST /api/me/level-news/seen`).
- `unlockLevel(id, level)` → el nivel que vale para los desbloqueos automáticos: mientras se pagan varios niveles de golpe,
  el que se está pagando (lo usan `checkUnlocks` y `packs.checkAutoUnlocks`, para que cada cosa salga en su nivel).
- `addTrophies(id, delta)` → `{ trophies, delta, league, leagueChanged, rewards }` (no baja de 0;
  `delta` devuelto = cambio real; `rewards` incluye lo desbloqueado por liga).
- `checkUnlocks(id)` → `Rewards` con lo recién concedido (idempotente).
- `totalStars(id)`, `achievementIds(id)` → `Set`, `hasAchievement(id, achievementId)`,
  `levelInfo(xp)` → `{ level, xpInLevel, xpToNext }`, `levelBundle(level)`.

### `packs` — planetas

Se cargan al arrancar desde `CONTENT_DIR` (manifiesto + `packs/<id>.json`), validando cada uno con
`validatePack` de `tools/validate-packs.mjs`. Los que falten o no sean válidos se **omiten con un
aviso** (`packs.skipped()` → `[{ id, reason }]`) y para el resto del servidor no existen.
Detrás de las 400 de texto van las de `image-questions/<id>.json` (ids desde el 101), si las hay: ahí se salta con un aviso solo la
pregunta que esté mal o cuyo dibujo no esté en `images.json`. Un planeta con `"imageOnly": true` en el manifiesto (`banderas`, `mapas`) no tiene `packs/<id>.json`:
sus preguntas de elegir (400 y 200) van en `image-questions/`, desde el 001. Por lo demás es un planeta como los otros: nadie más mira `imageOnly`.
Las de unir, ordenar y escribir (`format-questions/<id>.json`, ids desde el 201) van al final, con las mismas reglas que las de imagen. Detrás, las que llevan sonido (`sound-questions/<id>.json`, ids desde el 301): se salta con un
aviso la que esté mal o cuyo sonido no esté en `sounds.json`. Y las de tocar el mapa (`map-questions/<id>.json`, ids desde el 401): se salta con un aviso la que
use un mapa, una zona o un punto que no esté en `maps.json`, o un mapa sin su archivo en `public/maps/`. `"maps": true` en el manifiesto (`mapas`) es un planeta de
mapas: en una partida solo de esos, la mitad de las preguntas son de tocar (`questions.isMapGame`).
Al final van las de poner el reloj y pagar (`hands-questions/<id>.json`, ids desde el 501; docs/HACER.md): se salta con un aviso la que esté mal. El archivo de un planeta que no
está en el manifiesto no se lee. **Todo lo que se sabe de ellas está en `shared/hands.js`**, igual para el servidor y las pantallas: `images.cards(q)` pone `hands` en todas las vistas,
`questions.checkAnswer` corrige con `isHandsRight` (al pagar valen muchas combinaciones: no se compara nunca con `key.correct`, que es un ejemplo) y los repartos los hace `handsTally`.
`"hands": true` en el manifiesto (`relojes`, `dinero`) es un planeta de contestar haciendo: en una partida solo de esos, 4 de cada 10 son de hacer. Cómo se mezclan los formatos en una
partida lo dice siempre `questions.mixOf(packIds, formats, sounds)`: la regla de siempre, la de los mapas, la de contestar haciendo (docs/HACER.md §6) o, con `"sounds": true` (`musica`), la de escuchar (docs/SONIDO.md §3).

### `maps` — mapas de las preguntas de tocar

**Se guarda con claves (`aragon`) y se manda con números (`8`)**; `services/maps.js` es el único sitio que pasa de una cosa a la otra y el único que sabe los nombres.
`content/maps.json` no se publica nunca: con él se saben todas las respuestas. En la base (última partida, deberes, informes, salas guardadas) van la clave del mapa y las
de las zonas, así que redibujar un mapa no estropea nada: los números de zona publicados no cambian. Los 81 mapas ocupan medio MB de memoria: los archivos de `public/maps/` no se cargan, solo se mira que estén.

- `fields(q)` → `{ map }`, lo que viaja con la pregunta; `texts(q, answers)` → número → nombre, **solo para corregir**; `isGone(q)` → su mapa o sus zonas ya no están: esa pregunta no se sirve.
- `keyOf` / `numberOf` y `distribution(q, answers)` para lo guardado y para los repartos del profe.
- Si guardas respuestas en un sitio nuevo, pásalas por `questions.originalAnswer(order, answer, q)`: da la clave.

`Pack` = `{ id, order, name, subject, description, emoji, colors, style, unlock, questions,
byDifficulty: { 1: [...], 2: [...], 3: [...] }, questionCounts: { 1: n, 2: n, 3: n } }`.
`Question` interna = `{ id, packId, d, t, q, o?, a, x, img?, alt?, oi?, snd?, say? }` (¡contiene la respuesta, y `img`, `oi`, `snd` y `say` también la delatan!).

| Función | Devuelve / hace |
|---|---|
| `list()`, `get(id)`, `getOrThrow(id)` | planetas cargados (orden del manifiesto) |
| `toPublic(pack)` | metadatos sin preguntas |
| `ownedIds(userId)`, `owns(userId, packId)` | los `free` son siempre del usuario (no hay fila en `owned_packs`) |
| `addOwned(userId, packId, source)` | bajo nivel, sin eventos. **Para dar un planeta usa `rewards.grant(id, { packs: [packId] })`** |
| `unlockProgress(user, pack, context?)` | `{ type, owned, current, target, done, price?, value? }` para cualquier tipo de desbloqueo |
| `unlockContext(user)` | datos precalculados para llamar a `unlockProgress` en bucle |
| `checkAutoUnlocks(userId)` | concede los de tipo level/stars/streak/achievement que ya toquen → `Rewards` |
| `adventureSummary(userId)` | `Map packId → { stars, levelsCleared, maxLevel }` |
| `listForUser(user)` | lo que devuelve `GET /api/packs` |
| `trialPackToday(userId)` | planeta usado hoy en la «prueba del día» (`daily_state.trial_pack_id`) o `null` |
| `freeIds()`, `skipped()` | |

Comprar un planeta (tienda): comprobar `!packs.owns`, `wallet.spend(...)`,
`rewards.grant(id, { packs: [packId] }, { reason: 'purchase' })`, fila en `purchases`, emitir
`purchase`. La «prueba del día» la gestiona el motor de partidas escribiendo
`daily_state.trial_pack_id`.

### `images` — imágenes de las preguntas (`docs/IMAGENES.md`)

El **único** sitio que convierte una referencia (`bandera:it`, `foto:<id>`) en lo que ve el cliente. Todo el que mande una pregunta usa:

| Función | Devuelve / hace |
|---|---|
| `fields(q, order?)` | `{ image, optionImages }` para mandar junto a `q` y las opciones; `order` = el de la clave (`key.order`), para que las imágenes vayan barajadas como los textos |
| `cards(q, order?, hidden?)` | los campos propios de unir, ordenar y escribir (`left`, `right`, `items`…), con cada dibujo dentro de su tarjeta |
| `optionTexts(q, order, hidden?)` | los textos de las opciones ya barajados; con `hidden`, los dibujos van sin nombre («Dibujo 1»…); a las fotos sin texto las llama «Foto 1»… por su sitio en la pantalla |
| `tellsAnswer(q)`, `hiddenTexts(q, order)` | ¿los nombres que el juego pone a sus dibujos dan la respuesta?; esos nombres, para enseñarlos al corregir (o `null`) |
| `library()` | dibujos que puede usar un profe, con su nombre (`content/biblioteca.json`). Solo para cuentas de profe |
| `copyOf(q, order?)` | `{ img, alt, oi }` (solo los que tenga) para **guardar** con una copia de la pregunta (deberes, informes, `solo:last`). Se guarda la referencia, no la dirección |
| `present(copia)` | al revés: la copia guardada con `image` y `optionImages` y sin referencias. Vale para las de antes, sin imagen |
| `preload(q)` | direcciones de sus imágenes, en orden alfabético |
| `check(userId, ref)` | si ese profe puede usar esa imagen en un paquete: `{ name }` o `{ error }` |
| `addPhoto(userId, bytes)`, `photoFile(id)`, `cleanup()` | fotos: guardar (la comprueba y limpia `lib/photo.js`), servir y borrar las que ya no se usan (al arrancar y cada 24 h) |

Si guardas preguntas en un sitio nuevo, añádelo a `sql.uses` de `services/images.js`: si no, la limpieza borrará sus fotos.

### `sounds` — sonidos de las preguntas (`docs/SONIDO.md`)

Hace con los sonidos lo que `images` con las fotos: es el **único** sitio que convierte una referencia (`voz-en:umbrella`, `audio:<id>`) en lo que oye el
cliente. La referencia y `say` (qué se oye) no salen de aquí antes de corregir.

| Función | Devuelve / hace |
|---|---|
| `has(q)` | ¿lleva sonido? |
| `fields(q, { solved }?)` | `{ sound: { src, ms } \| null }` para mandar junto a `image`; con `solved: true`, también `say`. `questions.face` ya lo incluye |
| `leadMs(q)` | lo que se espera antes de que corra el reloj: duración + 1500 (0 sin sonido o si ya no existe) |
| `copyOf(q)`, `stored(vista, q)`, `present(copia)` | guardar una copia de la pregunta con su referencia y volver a enseñarla (ya corregida). Vale para lo guardado de antes |
| `preload(q)` | direcciones para precargar |
| `library()`, `check(userId, ref)`, `isAudio(ref)` | biblioteca de los profes (sale de las preguntas oficiales: nombre = `say`, grupo = planeta); si ese profe puede usar ese sonido |
| `addSound(userId, bytes)`, `soundFile(id)`, `cleanup()` | sonidos de los profes: guardar (los comprueba y rehace `lib/audio.js`), servir y borrar los que ya no se usan (al arrancar y cada 24 h) |

- Si guardas preguntas en un sitio nuevo, añádelo a `sql.uses` de `services/sounds.js` y de `services/images.js`: si no, la limpieza borrará sus archivos.
- Una partida guarda en su estado si admite sonidos (`state.sounds`) y si ya se ha usado «Ahora no puedo oír» (`cannotHear`). El reloj de una pregunta sale de
  `startsAt` (`servedAt` + margen); una partida empezada con la versión anterior no lo tiene y sigue contando desde `servedAt`.
- En las salas, quién puede oírlas y qué se dice si no pueden salir está en `realtime/lib/roomSounds.js`. Cada conexión lleva `sounds` (las quiere) y
  `knowsSounds` (sabe reproducirlas).

### `access` — lo que puede usar una cuenta (`docs/CONTROL.md` §1.6)
**El único sitio que sabe que una cuenta de profe lo tiene todo abierto.** No guarda nada. Quien pregunte si algo se puede **usar** pregunta aquí; quien **cuente** lo que tiene
alguien (logros, colección, perfil, cofres, desbloqueos) pregunta a `packs.owns`, `inventory.ownsItem` o `guides.owns`, que siguen diciendo solo lo ganado o comprado.

| Método | Para qué |
|---|---|
| `opensAll(id\|user)` | ¿lo tiene todo abierto? (Campaña, crucigramas, guías) |
| `canPlay(userId, packId)`, `playableIds(userId)` | planetas suyos o abiertos. Si están apagados lo dice `control` |
| `canWear(userId, kind, itemId)` | cosméticos |
| `field(key, own, all)`, `isOwn(view)` | el campo de una vista (`owned`, `open`, `unlocked`), con `byTeacher: true` si solo está abierto por ser profe; y contar solo lo suyo sobre esas vistas |
| `assertWorthBuying(userId)` | 409 `already_owned` (`reason: 'by_teacher'`) antes de cobrar algo que ya puede usar |
| `takeOff(userId)` | al dejar de ser profe: lo puesto que no es suyo pasa a lo de siempre (lo llama `users.setTeacher`) |

### `control` — interruptores del profe (`docs/CONTROL.md` §1.1 y §1.2)

Qué planetas, modos y dificultades, y si las preguntas con sonido, están encendidos en todo el juego. En memoria, con copia en `app_kv` (`teacher:control`). **Todo lo
que ofrezca, reparta o empiece algo tiene que preguntar aquí**; lo que cuente lo ya jugado (estadísticas, totales de la colección,
logros, informes) no, porque apagar no quita nada.

| Función | Devuelve / hace |
|---|---|
| `isPackOn(id)`, `isModeOn(id)`, `isDifficultyOn(d)` | booleano; lo que no se puede apagar siempre está encendido |
| `assertPackOn(id, { teacher }?)`, `assertMode(id)`, `assertDifficulty(d, { teacher }?)` | lanzan 403 `locked` con `reason`; `teacher: true` usa el mensaje para profes. `'auto'` siempre vale |
| `activePacks()`, `activeFreeIds()` | planetas encendidos y gratuitos encendidos (nunca vacío) |
| `isSoundsOn()`, `soundsOffError({ teacher }?)` | ¿pueden salir preguntas con sonido?; el error 403 `sounds_off` para cuando sin ellas no queda nada. Quien llame a `pickQuestions` con `sounds: true` pregunta antes |
| `effectiveDifficulty(d)` | la encendida más alta que no supera `d`: para las dificultades que pone el juego |
| `difficultyLimit()` | dificultades encendidas, o `null` si lo están todas; va en `fillOnly` de `pickQuestions` y en `difficulties` de `soloEngine.newState` |
| `isPackVisible(user, id, owned)` | ¿sale en listas y mapas? |
| `isReportsOn()`, `assertReports(user)` | ¿tienen los alumnos el botón «Esta pregunta está mal»?; 403 `reports_off` si no, salvo a un profe |
| `view()`, `anyOff()`, `version()` | `{ packsOff, modesOff, difficultiesOff, soundsOff, reportsOff }`; si hay algo apagado; número que cambia con cada cambio |
| `onChange(fn)`, `announce()`, `applyChange()` | reaccionar a un cambio (así se entera `realtime/online`); aplicarlo y avisar a todos (`control_changed`); aplicarlo solo a las salas en espera y a la cola, sin avisar (se borra un paquete que ningún alumno veía) |
| `panel(viewerId)`, `update(teacherId, patch)` | lo que usa `/api/teacher/control` |

Una partida individual guarda en su estado las dificultades que había al crearla (`state.difficulties`), así que termina como empezó.
Los desbloqueos automáticos de un planeta apagado esperan: `packs.checkAutoUnlocks` se los salta y, el día que se vuelve a encender, se
repasan también al acabar una partida (`unlocksPending()`); los demás días basta con la entrada diaria.

**Los cambios del profe** (docs/AVISOS.md §2) van encima de lo publicado, y solo aquí: `list()` y `get()` dan ya los planetas con las preguntas cambiadas y sin las apagadas. No guardes un planeta ni sus preguntas
de una petición a otra; si guardas una cuenta, ponle `control.version()` en la clave.

| Método de `packs` | Para qué |
|---|---|
| `setFixes(filas)` | rehace los planetas tocados con las filas de `question_fixes`. Solo lo llama `services/questionReports.js` |
| `original(id)`, `current(id)`, `isQuestionOff(id)` | la publicada; la de ahora, también si está apagada; si lo está |
| `fixOf(id)`, `anyQuestionOff()`, `revision()`, `rules` | cómo está su cambio; si hay alguna apagada; número que sube con cada cambio; con qué se comprueba una pregunta (`lib/questionFixes.js`) |
| `published()` | los planetas sin los cambios: para lo que no es jugar (la biblioteca de sonidos) |

### `questions` — selección y corrección

```js
const picked = questions.pickQuestions({ userId, packIds: ['mates'], difficulty: 2, count: 10 });
const { question, key } = questions.toPublicQuestion(picked[0]);     // question → cliente, key → servidor
const result = questions.checkAnswer(picked[0], key, answer);         // { correct, correctAnswer, explanation, answered }
```

- `pickQuestions({ userId, packIds, difficulty, count, seed, excludeIds, avoidSeen, fill, type })`:
  `difficulty` = `1|2|3`, un array o `'any'`. Prefiere preguntas no vistas recientemente; con
  `seed` (y sin `userId`) el resultado es determinista (reto diario igual para todos). Puede
  devolver **menos** de `count` si no hay suficientes; `fill: true` completa con otras dificultades
  (`fillMax` pone el tope y `fillOnly` las limita a las encendidas, `control.difficultyLimit()`). No marca nada como visto.
  **De varios planetas, por igual**, tengan las preguntas que tengan: por turnos (`takeTurns`, en el mismo archivo). Lo usan también lo que no pasa por aquí:
  los deberes de tipo Preguntas y los minijuegos del tablero. En una lista corta la diferencia entre dos planetas es de una; si las preguntas se piden de una en una, manda `excludeIds`.
  Las de unir, ordenar y escribir solo salen con `formats: true`, y las que llevan sonido, con `sounds: true`: como mucho 3 y 2 de cada 10, y sin dos
  especiales seguidas si se puede evitar. Si solo hay paquetes de profe no hay topes.
- `toPublicQuestion(q, rng?)` → `{ question: { id, packId, d, t, q, options, image, optionImages, sound }, key: { id, t, order, correct } }`.
  `options` = 4 textos ya barajados, o `null` en verdadero/falso. `key` es JSON serializable (se
  puede guardar en `solo_games.state`) y **nunca** se envía al cliente.
- `checkAnswer(q, key, answer)`: `answer` = posición 0-3 en las opciones **servidas**, booleano en
  verdadero/falso, o `null`/`undefined` si se acabó el tiempo (fallo). Lanza `validation` si el
  tipo no cuadra. `correctAnswer` también está en términos de las opciones servidas.
- `reveal(q, key)` → `{ correctAnswer, explanation, texts?, say? }` (`texts`: nombres de dibujos que iban escondidos; `say`: qué se oía); `isValidAnswer(key, answer)`.
- `fitsKey(q, key)` → si una clave guardada sigue siendo la de esa pregunta (no, si una actualización ha puesto otra en el mismo id).
- `fiftyFifty(q, key, rng?)` → dos posiciones **incorrectas** a eliminar (lanza `validation` en
  verdadero/falso).
- `getQuestion(id)`: con lo que haya cambiado el profe, y **también si está apagada**: puede haber partidas en marcha con ella. Quien **elige** por id (en vez de con `pickQuestions`) tiene que
  preguntar además `isOff(id)` (docs/AVISOS.md §2).
- `markSeen(userId, ids)` (historial de las últimas 600).
- `registerProvider('custom', { getQuestions(packId, { userId, running }), getQuestion?(questionId) })`:
  para paquetes de profe. Todo `packId` con forma `custom:<algo>` se le pide al proveedor, que
  devuelve preguntas internas con ids del mismo prefijo (p. ej. `custom:12:345`) o `null` si no
  existe o ese usuario no puede usarlo. `isProviderPack(packId)`. `pickQuestions({ running: true })` es para una partida que ya había
  empezado (el permiso se miró al empezarla), y `pools: { [packId]: preguntas }` usa la copia de las preguntas que guarda esa partida.

### `activity` — registro de respuestas y partidas

- `recordAnswer({ userId, questionId, packId, difficulty, correct, ms, streak, mode, online, practice })` →
  `{ cleared, rewards }`. Actualiza `answer_stats`, `seen_questions`, `wrong_answers` (una fallada
  sale del repaso tras 2 aciertos seguidos: `cleared`), contadores, y emite `answer`. Los paquetes
  de profe (`custom:<n>`) cuentan igual mientras existan (`customPacks.isTracked`); un planeta de prueba de otro proveedor solo mueve
  contadores. Un fallo de una pregunta que ya no existe no se guarda para repasar. Quien recorra estas tablas puede encontrarse ids
  `custom:<n>`: `packs.get` da `null` y el nombre sale de `customPacks.lookOf(id)`. No cuentan como planetas. Con `practice: true` (repetir unos
  deberes) entra en estadísticas y repaso, pero no toca contadores ni emite `answer`.
- `recordGame({ userId, mode, online, packIds, difficulty, correct, total, score, maxStreak, perfect,
  place, players, won, coins, xp, durationMs, meta, weeklyPoints })` → `{ gameId, weeklyPoints, rewards }`.
  Inserta en `game_history`, suma a `leaderboard_weekly` (`weeklyPoints`, por defecto `score`; las
  partidas individuales pasan `min(score, SOLO_RULES.maxWeeklyPointsPerGame)`),
  contadores, y emite `game_end`. **No da monedas ni XP** (hazlo antes con `rewards.grant` y pasa
  las cantidades para el historial).
- Contadores (`user_counters`): `incrCounter(id, key, by)`, `maxCounter(id, key, value)`,
  `getCounter(id, key)`, `getCounters(id)`. La base mantiene `answers`, `correct`, `best_streak`,
  `games`, `perfect_games`, `online_games`, `online_wins`, `games:<mode>`, `best_score:<mode>` y
  `best_correct:<mode>` (constante `COUNTERS`). Usa un prefijo propio para los tuyos.
- `addWeeklyPoints(id, points)`, `wrongCount(id)`, `listWrong(id, limit)` →
  `[{ questionId, packId, difficulty, wrongCount, correctStreak }]`.

**Todos** los motores de partida (individual y online) deben pasar cada respuesta y cada partida
terminada de un jugador con cuenta por `recordAnswer` / `recordGame`: de ahí salen estadísticas,
repaso, clasificación semanal, misiones y logros.

## 8. Autenticación (`ctx.auth`)

- Middlewares: `requireAuth` (401 si no hay sesión; deja `req.user`, `req.session`, `req.loginDay`
  y aplica el límite global por usuario), `optionalAuth` (`req.user` puede ser `null`),
  `requireAdmin`, `checkOrigin` y `limitApi` (los dos ya aplicados a todo `/api`). `limitApi` carga
  la sesión y cuenta cada petición UNA vez: con sesión, en el límite por usuario (`apiUser`); sin
  ella, en el de la IP (`apiIp`). Así un colegio detrás de una sola IP no se bloquea entre sí.
- Sesión: cookie `tg_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` en producción) con un
  token aleatorio de 32 bytes; en la BD solo se guarda su SHA-256. Caducidad deslizante de
  `SESSION_DAYS` (se renueva como mucho una vez por hora).
  `ctx.auth.sessions`: `create(userId)` → token en claro, `setCookie(res, token)`,
  `clearCookie(res)`, `resolve(token)` → `{ userId, tokenHash, expiresAt, refreshed }` o `null`,
  `destroy(token)`, `destroyAllForUser(userId)`,
  `destroyOthers(userId, keepTokenHash)`, `tokenFromCookieHeader(header)`,
  `onRevoke(fn({ tokenHash?, userId?, exceptTokenHash? }))` (avisa cuando se cierran sesiones a
  propósito; la pasarela lo usa para cortar sus WebSockets), `exists(tokenHash)` (¿sigue la fila en
  la BD? la pasarela lo mira en cada latido).
- Secretos (scrypt con sal, comparación en tiempo constante; todas `async`):
  `verifyPassword(userId, password)`, `setPassword(userId, password, hashAnterior?)` → `false` si la
  contraseña ha cambiado mientras se calculaba el hash (no la pisa), `parsePassword(value, nombre, field)` (valida longitud), `newRecoveryCode(userId)` → código nuevo en claro (el anterior deja de valer),
  `verifyRecoveryCode(userId, code)`.
  `ctx.auth.passwords`: `hash(secret)`, `verify(secret, stored)`, `fakeVerify(secret)`.
- **Contraseña de adultos de la instalación** (`ctx.auth.adultPassword`, `server/auth/adultPassword.js`; decisión del
  dueño, SPEC §10): `configured()`, `assertConfigured(field)`, `check(input, { userId?, ip, field })` (cuenta el intento
  ANTES de comprobarlo en la cuenta —`user_kv` `adults:password-fails`—, la IP y el total; lanza 400
  `wrong_adult_password`, 409 `adult_password_missing` o 429 `adult_password_locked`; si `userId` es de una cuenta de profe,
  leído de la base en cada intento, solo cuenta el límite de su cuenta: pasa **siempre** el `userId` si hay sesión), `change({ userId, ip,
  currentPassword, newPassword })`, `lockState({ userId, ip })` e `init()` (siembra desde `ADULT_PASSWORD` si no hay
  nada guardado; nunca pisa una cambiada desde la zona, pero sí una que vino de la variable si esta cambia; avisa en el log si falta o si sigue `ADULT_MASTER_PIN`). La usan
  `routes/auth.js` (registro de profe) y `services/adults.js` (entrar y cambiarla).
- **Contraseñas que se pueden volver a ver** (`ctx.auth.visiblePasswords`, `server/auth/visiblePasswords.js`; CONTROL §1.5): solo las que pone
  un adulto desde Cuentas. `save(userId, password)` (dentro de la transacción y **después** de cambiar el hash: el disparador borra la copia
  anterior), `read(userId)` → texto o `null`, `stateOf(userId)`, `all()`, `forget(userId)`, `available()`. AES-256-GCM con la clave de
  `DATA_DIR/clave-contrasenas.key`. Para cambiar una contraseña por otra vía no hay que hacer nada: la copia la borra la base.
- Ninguna contraseña ni código se guarda ni se registra en claro. Las que elige el jugador solo existen como hash.

### `ctx.services.backup` — copia de seguridad descargable (`server/services/backup.js`, `docs/AULA.md` §1, API §17.3)

- `status(user, sessionHash)`, `start(user, sessionHash, password, { ip, alive })`, `job(user, sessionHash, id)` y `download(user, sessionHash, ticket, res)`.
  Una sola copia en memoria: `preparing` → `ready` → `downloading` → `done`, o `cut`, `expired`, `failed`.
- El archivo temporal está en `DATA_DIR/copia-temporal/<al azar>.db` (carpeta 700, archivo 600). Se borra al terminar por cualquier motivo, a los 3
  minutos si nadie lo recoge, a los 2 minutos de una descarga parada, al cerrar (el proceso se mata, no se espera) y al arrancar. `DATA_DIR/backups` no se toca. El borrado no para el juego
  (`removeCopyAsync`) y la copia siguiente lo espera.
- **Restaurar**: `tools/restore-db.mjs` trabaja sobre `restaurar.db.partial` → `restaurar.db` → base de datos (`swapInRestore`, en `db/index.js`). Sabe si el juego
  está encendido porque SQLite no deja salir del modo WAL mientras otro proceso tiene la base abierta. Con `--al-reiniciar` se queda en
  `restaurar.db`, que el servidor comprueba y pone al arrancar.

## 9. Utilidades (`server/lib/`)

- `errors.js`: `AppError(code, message, status, details)` y fábricas `errors.validation` (400),
  `unauthorized` (401), `forbidden` (403), `notFound` (404), `conflict` (409), `rateLimited` (429),
  `notEnoughCoins` (400), `notEnoughGems` (400), `alreadyOwned` (409), `locked` (403),
  `payloadTooLarge` (413), `internal` (500). Todas `(mensaje?, details?)`. Para un código propio:
  `new AppError('room_full', 'La sala está llena.', 409)`.
- `validate.js`: `v.object(x)`, `v.string(x, nombre, { min, max, trim, pattern })`,
  `v.int(x, nombre, { min, max })`, `v.number`, `v.boolean`, `v.oneOf(x, nombre, lista)`,
  `v.array(x, nombre, { min, max, unique, of })`, `v.id(x)` (entero ≥ 1; acepta cadenas numéricas
  de `req.params`), `v.check(condición, mensaje, field)`. Opciones comunes: `{ optional: true }`,
  `{ default: valor }`, `{ coerce: true }` (cadenas de query → número/booleano) y
  `{ field: 'clave' }` (lo que viaja en `error.details.field`; por defecto el nombre). El `nombre`
  se muestra al niño en el mensaje: ponlo en español.
- `rateLimit.js` (`ctx.limiter`): `consume(bucket, key, { windowMs, max }, mensaje?)` lanza
  `rate_limited` (con `details.retryAfterSeconds` y cabecera `Retry-After`), `hit(...)` devuelve
  `{ allowed, remaining, retryAfterMs }`, `refund(bucket, key)` (descuenta un intento ya contado; el
  login lo usa para que entrar bien no gaste el cupo de la IP), `reset(bucket, key)`,
  `middleware({ name, windowMs, max, by: 'ip'|'user'|fn, message })`. Ventana fija, en memoria.
  Con `RATE_LIMITS=false` todo se permite.
- `rng.js`: `createRng(seed?)` → función `rng()` ∈ [0, 1) con `rng.int(min, max)`, `rng.chance(p)`,
  `rng.pick(arr)`, `rng.shuffle(arr)` (copia), `rng.sample(arr, n)`, `rng.weighted(items, weightOf)`.
  Misma semilla (cadena o número) → misma secuencia. Sin semilla, aleatorio.
- `dates.js`: `gameDay(ms)`, `addDays(day, n)`, `dayDiff(a, b)`, `isoWeek(day)`, `gameWeek(ms)`,
  `weekStart(day)`, `weekdayOf(day)` (1 = lunes … 7 = domingo), `monthOf(day)`,
  `msUntilNextGameDay(ms)`, `toIso(ms)`, `isDay(x)`.
- `profanity.js`: `containsProfanity(texto)`, `findProfanity(texto)`, `findSplitProfanity(palabras)`,
  `normalizeUsername(apodo)`. `findProfanity` también lee letras tapadas con `*` («p*ta»);
  `findSplitProfanity` busca palabrotas partidas entre dos palabras seguidas («mi erda») y es la
  que usan los paquetes propios, que miran las frases palabra a palabra (`findBadWord`).
  `findAnswerProfanity` es la de las respuestas escritas: palabras enteras, sin leer los números como letras.
  Úsalo en cualquier texto libre que vean otros niños (nombres de sala, paquetes propios...). Lee como
  latinas las letras disfrazadas (ancho completo, negritas matemáticas, gemelas cirílicas y griegas),
  pero en los NOMBRES limita además el alfabeto al latino (como `ACCOUNT.usernameRegex` o
  `parseGuestName`): ninguna lista de gemelas es completa.
- `photo.js`: `cleanPhoto(bytes)` → `{ type, data, w, h }`: comprueba que es un JPEG o un WebP de verdad y lo monta de nuevo sin metadatos.
- `dbCopy.js`: piezas comunes de las copias de seguridad (`tools/backup-db.mjs`, `tools/restore-db.mjs`, `services/backup.js` y `db/index.js`):
  sitio en disco (`assertRoom`, con 20 MB de reserva), `assertIntegrity`, `assertUsable` (es de TriviGalaxia y no de una versión más nueva),
  `emptySessions`, `emptySavedRooms` (las salas guardadas al apagar no van en ninguna copia ni vuelven al restaurar) y
  `makeCleanCopy({ source, target, dir })` (`VACUUM INTO`: compacta, sin las páginas libres, y con las sesiones y las salas borradas y
  sobrescritas). Los fallos son `CopyError` con `reason`. Es síncrono y lento con una base grande: en el servidor solo se llama desde `backupProcess.js`.
- `backupProcess.js`: proceso aparte (`fork`, con prioridad baja) que ejecuta `makeCleanCopy` y contesta con un mensaje.
- `recoveryCode.js`, `logger.js`, `http.js` (`asyncHandler`, `readBinary` para cuerpos binarios con tope de tamaño y de tiempo).

## 10. Pasarela WebSocket (`ctx.gateway`)

`server/realtime/gateway.js` es solo infraestructura; el protocolo de juego lo definen los módulos
de `server/realtime/*.js`. Protocolo base documentado en `docs/API.md §WebSocket`.

- Conexión en `/ws`. Identidad: usuario por la cookie de sesión, o **invitado** con `?guest=1`
  (identidad nueva) / `?guest=<token de 32 hex>` (recupera la misma identidad para reconectar).
  `?guest` fuerza invitado aunque haya sesión. Sin sesión ni `guest` → 401. Origin distinto → 403.
- `Connection`: `{ id, userId, user, guest, isGuest, sessionHash, key, ip, data, send(msg), close(code, reason), open }`.
  `ip` sale con el mismo criterio que `req.ip` de Express según `TRUST_PROXY` (con `1`, el último
  salto de `X-Forwarded-For`, el que añade el proxy; nunca el primero, que lo escribe el cliente).
  `key` (`'u<id>'` o `'g_<hash>'`) es la identidad estable para salas y reconexión. `user` es el
  perfil público **al conectar** (pide datos frescos con `users.getById(conn.userId)`). `data` es
  un objeto libre para los módulos.
- `gateway.on(type, handler, { guests })`: un manejador por tipo (duplicado → error de carga).
  `handler(conn, msg)` puede ser `async`; si lanza un `AppError` el cliente recibe
  `{ t: 'error', code, message, re: msg.t, rid? }`. Por defecto los invitados reciben
  `unauthorized`; pasa `{ guests: true }` para admitirlos.
- `gateway.onConnect(fn(conn))`, `gateway.onDisconnect(fn(conn, { code, reason }))`.
- Envío: `conn.send(msg)`, `gateway.send(conn, msg)`, `gateway.broadcast(conns, msg)`,
  `gateway.sendToUser(userId, msg)` (todas sus conexiones; devuelve cuántas).
- Consulta: `connectionsOfUser(userId)`, `connectionsOfKey(key)`, `isUserOnline(userId)`,
  `onlineUserIds()`, `getConnection(id)`, `connections()`, `hasHandler(type)`, `stats()`.
- Ya incluido: `ping` → `pong` (sincronización de reloj), latido con cierre de conexiones muertas
  (`WS_HEARTBEAT_MS`), tamaño máximo de mensaje (`WS_MAX_PAYLOAD`; excederlo cierra con 1009),
  60 mensajes / 5 s por conexión (error `rate_limited`; si insiste, cierre 1008), máximo 6
  conexiones por identidad (se cierra la más antigua con 4001) y 400 por IP.
- Códigos de cierre (`gateway.CLOSE_CODES`): `GOING_AWAY` 1001, `POLICY` 1008, `REPLACED` 4001,
  `KICKED` 4002 (libre para los módulos).
- Cuando una sesión se cierra por HTTP (salir, cambiar la contraseña, recuperar la cuenta), la
  pasarela corta los WebSockets abiertos con esa sesión (`KICKED`, motivo `session_closed`); los de
  invitados no dependen de ninguna sesión. Además, en cada latido comprueba que la sesión de cada
  conexión sigue en la BD: así también se cortan las borradas desde fuera del servidor
  (`tools/reset-password.mjs`) o al caducar. Al borrar una cuenta los corta `services/accountData`
  (motivo `account_deleted`). La pasarela no cuenta el día de entrada.

## 11. Base de datos

SQLite (better-sqlite3), `journal_mode = WAL`, `foreign_keys = ON`, `synchronous = NORMAL`. Archivo
`DATA_DIR/trivigalaxia.db`. Migraciones aplicadas en `schema_migrations(name, applied_at)`.
Todo cuelga de `users(id)` con `ON DELETE CASCADE`: borrar la cuenta lo borra todo.

**Leyenda**: «base» = la escribe un servicio central (úsalo, no escribas directamente); el resto
están creadas para el área indicada, que es quien define cómo se usan.

### Cuentas

| Tabla | Clave | Contenido | Quién la gestiona |
|---|---|---|---|
| `users` | `id` | apodo (`username`) y apodo normalizado único (`username_norm`), `password_hash`, `recovery_hash`, `grade`, `coins`, `gems`, `xp`, `trophies`, `best_trophies`, `equipped_avatar/frame/theme/title`, `settings` (JSON), `flags` (JSON), `online_permission`, `adult_pin_hash` (sin uso desde la migración `420_adult_password`, que la dejó a `NULL`), `break_minutes`, `login_streak` y `best_login_streak` (los días que ha venido, las dos lo mismo desde la migración `585_login_days`; el nombre se queda por si hay que volver a la versión anterior), `last_login_day`, `streak_shield_month` (sin uso desde esa migración), `is_teacher` (0/1, cuenta de profe: solo ella crea clases; migración `410_teacher_accounts`; nace a 1 al registrarse con la contraseña de adultos, o se cambia desde la zona de adultos), `levels_paid` (nivel hasta el que la cuenta está pagada con la tabla del Camino de niveles; `0` = cuenta de antes, sin ajustar; las nuevas nacen con `1`) y `level_news` (JSON de la novedad del Camino pendiente de enseñar, o `NULL`), las dos de la migración `500_level_track`, `created_at`, `updated_at`, `last_seen_at` | base (`users`, `wallet`, `progression`, `inventory.equip`) |
| `sessions` | `token_hash` | `user_id`, `created_at`, `last_used_at`, `expires_at` | base (`auth/sessions`) |
| `user_kv` | `(user_id, key)` | `value` JSON, `updated_at`. Datos pequeños de cualquier área | base (`users.getData/setData`) |
| `user_counters` | `(user_id, key)` | `value` entero. Contadores acumulados | base (`activity.incrCounter/maxCounter`) |

### Inventario y economía

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `owned_packs` | `(user_id, pack_id)` | `source`, `acquired_at`. Los planetas `free` no tienen fila | base (`packs`, vía `rewards.grant`) |
| `owned_items` | `(user_id, kind, item_id)` | cosméticos; `source`, `acquired_at` | base (`inventory`) |
| `owned_guides` | `(user_id, guide_id)` | los guías que tiene (Lumi no se guarda): `source`, `acquired_at`, `seen_at` (nulo = sin celebrar). El elegido, en `users.equipped_guide`. Migración `550_guides` | `guides` |
| `powerups` | `(user_id, powerup_id)` | `qty` ≥ 0 | base (`inventory`) |
| `chests` | `id` | cofres **sin abrir**: `user_id`, `chest_type`, `source`, `created_at` (al abrirlo se borra) | base (`inventory`) |
| `wallet_log` | `id` | cada movimiento: `currency`, `delta`, `balance_after`, `reason`, `created_at` | base (`wallet`) |
| `purchases` | `id` | auditoría de compras: `kind` (pack/avatar/frame/theme/title/powerup/chest/guide), `item_id`, `qty`, `currency`, `price` (total), `meta` JSON, `created_at` | tienda |

### Progreso de juego

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `adventure_progress` | `(user_id, pack_id, level)` | `stars` 0-3 (mejor marca), `best_score`, `best_correct`, `attempts`, `first_cleared_at`, `updated_at` | partidas individuales (la base la **lee** para estrellas totales y `GET /api/packs`) |
| `game_history` | `id` | una fila por jugador y partida terminada: `mode`, `online`, `pack_ids` JSON, `difficulty`, `correct`, `total`, `score`, `max_streak`, `perfect`, `place`, `players`, `won`, `coins`, `xp`, `duration_ms`, `meta` JSON, `day`, `finished_at` | base (`activity.recordGame`) |
| `solo_games` | `user_id` | partida individual en curso (una por usuario): `game_id`, `mode`, `state` JSON (incluye las claves de corrección: nunca al cliente; se reescribe entero en cada jugada, por eso contrarreloj y supervivencia terminan solas a las `SOLO_RULES.maxEndlessAnswers` = 200 respuestas; en contrarreloj, `clock.maxAt` = hora tope de la partida, que `games.init` pone a las guardadas antes de que la hubiera), `created_at`, `updated_at`, `expires_at` | partidas individuales |
| `answer_stats` | `(user_id, pack_id, difficulty, day)` | `answers`, `correct`, `total_ms` | base (`activity.recordAnswer`); las estadísticas la leen |
| `seen_questions` | `(user_id, question_id)` | `seen_at`; recortada a las 600 más recientes | base (`questions.markSeen`) |
| `wrong_answers` | `(user_id, question_id)` | repaso: `pack_id`, `difficulty`, `wrong_count`, `correct_streak`, `last_wrong_at`, `updated_at` | base (`activity.recordAnswer`) |

### Meta: misiones, logros y día a día

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `missions_state` | `(user_id, period, period_key, mission_id)` | `period` daily/weekly, `period_key` día o semana, `slot`, `progress`, `target`, `completed_at`, `claimed_at`, `data` JSON | misiones |
| `achievements_state` | `(user_id, achievement_id)` | `progress`, `tier` (0 = aún no; 1-3), `claimed_tier`, `unlocked_at` (**no nulo = conseguido**; lo lee `progression`), `updated_at`, `data` JSON | logros |
| `daily_state` | `(user_id, day)` | `login_reward_day` (día 1-7 del ciclo reclamado hoy; 0 = sin reclamar), `wheel_spins`, `wheel_result` JSON, `daily_challenge_done`, `trial_pack_id` («prueba del día»), `game_coins` (tope diario; lo escribe `wallet.addGameCoins`), `play_ms`, `data` JSON | economía y partidas (crear la fila con `INSERT ... ON CONFLICT DO NOTHING`) |

### Clasificaciones

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `leaderboard_weekly` | `(week, user_id)` | `points`, `updated_at`; índice por `(week, points DESC)` | base (`activity.recordGame/addWeeklyPoints`); las clasificaciones la leen |
| `daily_challenge_scores` | `(day, user_id)` | `score`, `correct`, `total`, `duration_ms`, `finished_at` | partidas individuales (reto diario) |

Las clasificaciones de nivel y trofeos salen de `users` (índices `idx_users_xp`, `idx_users_trophies`).

### Social

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `friends` | `(user_a, user_b)` con `user_a < user_b` | una fila por pareja: `requested_by`, `status` (`pending`/`accepted`/`hidden`: solicitud silenciada, solo la ve quien la envió), `created_at`, `accepted_at`. Para saber si son amigos filtra siempre por `status = 'accepted'` | amigos |
| `friend_blocks` | `(user_id, other_id)` | migración `100_friend_blocks`: `user_id` silencia las solicitudes de `other_id`; `kind` `rejected` (30 días desde `created_at`; también al dejar de ser amigos con una queja de un mensaje, `docs/CRUCIGRAMAS.md` §12.1) o `blocked` (para siempre; además no le sale en la búsqueda). La exportación de datos solo incluye las filas propias (`user_id`) | amigos |

### Paquetes de profe

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `custom_packs` | `id` | `user_id`, `name`, `description`, `emoji`, `color`, `created_at`, `updated_at` | extras |
| `custom_questions` | `id` | `pack_id` → `custom_packs`, `position`, `d`, `t`, `q`, `o` JSON, `a` JSON, `x` | extras |

### Imágenes de los paquetes de profe (migración `450_question_images`, `docs/IMAGENES.md`)

Solo añade. Las fotos van dentro de la base, así que entran en la copia de seguridad (como mucho 250 MB en total).

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `custom_questions` (columnas nuevas) | — | `img` (referencia), `alt`, `oi` (JSON con 4 referencias, en el orden de `o`); NULL = sin imagen | extras |
| `custom_images` | `id` (128 bits al azar, hexadecimal) | `user_id`, `type`, `w`, `h`, `bytes`, `created_at`, `data` (la foto, ya limpia) | `images` |

### Unir, ordenar y escribir en los paquetes de profe (migración `460_question_formats`, `docs/FORMATOS.md`)

`custom_questions` tenía un `CHECK` con dos tipos y SQLite no deja cambiarlo: la migración **rehace la tabla** copiando todas las filas con su `id`, su
`position` y sus fechas, y conserva el contador de ids. Va en una sola transacción (un corte a la mitad la deja como estaba) y repetirla no hace nada.
Tras ella, la versión anterior del juego arranca con la misma base, pero no sabe usar las preguntas de los tipos nuevos.

| Columna | Contenido |
|---|---|
| `t` | además de `multiple` y `truefalse`: `match`, `order`, `write` |
| `o`, `oi` | en `order`, las tarjetas en su orden y sus imágenes |
| `a` | en `write`, la respuesta (JSON de texto); en `match` y `order`, `null` (JSON) |
| `extra` | JSON con lo que no tiene columna: `l`, `r`, `li`, `ri`, `ends`, `kind`, `unit`, `ok` (solo las que haya); NULL en los tipos de siempre |

La limpieza de fotos (`services/images`) mira `img`, `oi` y `extra`.

### Preguntas con sonido en los paquetes de profe (migración `490_question_sounds`, `docs/SONIDO.md`)

Solo añade. Los sonidos van dentro de la base, así que entran en la copia de seguridad (como mucho 250 MB en total).

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `custom_questions` (columnas nuevas) | — | `snd` (referencia), `say` (qué se oye); NULL = sin sonido | extras |
| `custom_sounds` | `id` (128 bits al azar, hexadecimal) | `user_id`, `ms`, `bytes`, `created_at`, `data` (WAV mono de 16 kHz, montado por el servidor) | `sounds` |

### Panel del profe (migración `440_teacher_control`, `docs/CONTROL.md`)

La migración solo añade; los interruptores no usan tabla (`app_kv`). Los paquetes que hubiera (también los de alumnos) se quedan como estaban y
fuera de la tienda.

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `custom_packs` (columnas nuevas) | — | `store_price` (monedas; NULL = sin precio), `store_on` 0/1, `store_since` (primera vez en la tienda) | extras |
| `owned_custom_packs` | `(user_id, pack_id)` | paquetes de profe comprados: `price_paid` (lo que se devuelve si se borra), `acquired_at` | extras |
| `adult_set_passwords` | `user_id` | copia cifrada (`sealed`, `key_id`, `created_at`) de la contraseña que puso un adulto desde Cuentas; dos disparadores la borran al cambiar `users.password_hash` o al pasar a profe (CONTROL §3) | extras |
| `teacher_gifts` | `id` | monedas de premio, una fila por alumno: `teacher_id`, `user_id`, `group_id`, `coins`, `reason`, `request_id` (único con profe y alumno: un doble clic no paga dos veces), `day`, `seen` | extras |

### Avisos y cambios de preguntas (migración `645_question_reports`, `docs/AVISOS.md` §3)

| Tabla | Clave | Contenido | Servicio |
|---|---|---|---|
| `question_reports` | `(user_id, question_id)` | quién ha avisado de qué pregunta: `reason`, `content_hash` (la que salía), `day`, `closed_at` (vista por el profe; no sale en la descarga de datos) | `questionReports` |
| `question_fixes` | `question_id` | lo que ha apagado o cambiado un profe: `base_hash` (la publicada), `off`, `changes` (JSON, solo los campos cambiados), `updated_by` | `questionReports` escribe, `packs` lee |

### Mapa de juegos (migración `680_games_menu`, `docs/MAPA-JUEGOS.md` §3)

| Tabla | Clave | Contenido | Servicio |
|---|---|---|---|
| `class_featured_games` | `group_id` | «Hoy jugamos a esto»: `game_id`, `last_day` (incluido), `set_at` | `gamesMenu` |

Lo de cada jugador va en `user_kv` (`games:menu`) y el día en que llega un juego, en `app_kv` (`games:arrived`).

### Multiplica Birds (migraciones `690_birds` y `691_birds_cuenta`, `docs/BIRDS.md` §4 y §6)

| Tabla | Clave | Contenido | Servicio |
|---|---|---|---|
| `birds_saves` | `user_id` | el guardado del juego: `save` (JSON) y su `version`; `rev`, `writer` y `seq`, para no pisar una partida más nueva | `birds` |
| `birds_players` | `user_id` | candados y cuenta de cofres, el adorno que `busca` y sus `trozos`, las tres ayudas; `hoy` y `compras` (JSON, con su día) y `dichos` (lo que solo sabe el navegador) | `birds` |
| `birds_levels` | `(user_id, id)` | nivel, desafío, legendario o guarida: `superado`, `estrellas` ya pagadas (en un desafío, la medalla) y `perfecto` | `birds` |
| `birds_runs` | `(user_id, run)` | cada partida: qué se juega (`tipo` vacío: número de reserva), cuándo empezó y acabó, lo que `dura` como poco y el `pago` que se contestó | `birds` |
| `birds_items` | `(user_id, adorno)` | los adornos y de dónde salió cada uno | `birds` |
| `birds_chests` | `id`, `(user_id, motivo)` único | cofres de adornos: por qué, clase, cuándo se ganó y se abrió, y lo que salió | `birds` |
| `birds_uses` | `(user_id, clave)` | compras y gastos de ayudas ya hechos, para no repetirlos | `birds` |

### Mis clases (migración `430_groups`, `docs/CLASES.md`)

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `class_groups` | `id` | `teacher_id`, `name`, `grade`, `color`, `code` único, `join_open`, `created_at`, `updated_at` | extras (`groups`) |
| `class_group_members` | `(group_id, user_id)` | `alias` («nombre en clase», solo para el profe), `joined_at`, `joined_day` (el seguimiento cuenta desde ahí) | extras (`groups`) |
| `homework` | `id` | `group_id`, `title`, `difficulty`, `due_day`, `repeatable`, `closed_at`, `pack_ids`/`packs`/`question_ids`/`questions` JSON (copia, con la solución), `question_count` | extras (`homework`) |
| `homework_attempts` | `id` | `(homework_id, user_id, number)` único y como mucho uno abierto; `correct`, `total`, `score`, `late`, `question_order` y `answers` JSON (índice original), `started_at`, `finished_at` | extras (`homework`, `groups/attempts.js`) |

### Online

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `online_matches` | `id` | `mode` quick/private/class, `room_code`, `host_user_id`, `pack_ids` JSON, `difficulty`, `question_count`, `player_count`, `config` JSON, `summary` JSON (en clase, los invitados van como «Invitado»: su nombre solo se guarda en `class_reports`; migración `300_class_guest_names`), `started_at`, `finished_at` | tiempo real |
| `online_match_players` | `(match_id, user_id)` | `place`, `score`, `correct`, `team`, `trophies_delta` | tiempo real |
| `class_reports` | `id` | informes del modo clase: `host_user_id`, `room_code`, `title`, `pack_ids` JSON, `player_count`, `question_count`, `report` JSON, `created_at` | tiempo real |
| `saved_rooms` | `id` | salas (`kind` `room`) y cola (`queue`) entre un apagado ordenado y el arranque siguiente: `version`, `saved_at`, `state` JSON (con soluciones y nombres). Vacía con el juego encendido. Migración `480_saved_rooms` | tiempo real |

### Crucigramas (migraciones `510_crosswords`, `520_teacher_helps` y `530_crossword_messages`, `docs/CRUCIGRAMAS.md` §6.3 y §12.6)

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `crossword_plays` | `(user_id, play)` | cada crucigrama de un jugador: tablero a medias (`state`), estrellas, lo ya cobrado y su último final (`result`) | `crosswords` |
| `crossword_sends` | `id` | los que se envían los amigos: quién, a quién, cuál, los dos resultados y los gestos | `crosswordSends` |
| `crossword_helps` | `(user_id, kind)` | ayudas guardadas | `crosswordHelps` |
| `crossword_messages` | `id` | mensajes secretos enviados y parados, 60 días. Un disparador borra con cada uno su envío y su jugada | `crosswordMessages` |
| `crossword_message_groups` | `(group_id, message_id)` | en qué clases estaban los dos al escribirlo: qué profe lo ve | `crosswordMessages` |
| `crossword_message_stops` | `(user_id, group_id)` | alumnos a los que un profe ha parado los mensajes | `messageReviews` |
| `crossword_message_quiet` | `(user_id, other_id)` | quién se ha quejado de quién: mientras dure, a `user_id` no le llega nada de `other_id` | `crosswordMessages` |
| `crossword_help_log` | `(user_id, source, ref)` | de dónde ha salido cada ayuda (no paga dos veces y lleva los topes) | `crosswordHelps` |
| `teacher_help_gifts` | `id` | ayudas que da el profe | `teacherHelps` |
| `crossword_saved_rooms` | `id` | salas de crucigramas entre un apagado ordenado y el arranque siguiente. Vacía con el juego encendido | tiempo real |
| `board_saved_rooms` | `id` | salas de «El Gran Viaje» entre un apagado ordenado y el arranque siguiente (migración 540): `version`, `saved_at`, `state` JSON con las claves de las preguntas en juego. Vacía con el juego encendido; no va en las copias | tiempo real |
| `tournaments` | `id` | torneos terminados (migración 560): quién lo lanzó, título, planetas, luces y figura del cielo. El título se vacía al borrar la cuenta del profe. El que está en marcha va en `saved_rooms`, con `mode: 'tournament'` | `tournamentRecords` |
| `tournament_players` | `(tournament_id, user_id)` | la vitrina: copa, mención, estrella, luces y si cobró. Solo cuentas, nunca invitados. De la Copa Galaxia (migración 587): `galaxy` (0, no; 1, era del equipo que la ganó; 2, lo llevaba, y es quien la guarda) y `galaxy_paid` (1, ha cobrado lo del equipo: una vez al día) | `tournamentRecords` |

Un torneo en marcha vive en `realtime/tournament-lib/`: `hub.js` (quién está), `flow.js` (las fases: … `final` → `teams` → `galaxy` → `ceremony`; las dos de en medio, solo con la Copa Galaxia), `duels.js` y `duel-view.js` (sus salas del
Trivial y lo que se ve de ellas), `views.js` (los mensajes `to_…`), `questions.js`, `prizes.js` y `restart.js`. Sus salas son del motor de siempre, que le pregunta por los ganchos de `online.duels` (`realtime/lib/hub.js`): `scored`, `extra`,
`finished`, `sent`, `view`, `waits` y `plays`. `plays(room, player)` dice si la pregunta que se abre es para esa persona; con `false` ni se la espera ni se le apunta nada, y contestar da `wrong_phase` (el desempate de la Copa Galaxia, que solo juegan
quienes llevan esos equipos). En las demás salas nadie los pone, y todo va como siempre.

### Clásicos (migración `565_classics`, `docs/CLASICOS.md` §8)

| Tabla | Clave | Contenido | Quién |
|---|---|---|---|
| `classic_games` | `id`, y `(user_id, game_id)` única | una fila por persona y partida acabada (200 por persona): cómo quedó y lo que cobró. Es lo que impide pagar dos veces | `classics` |
| `classic_pairs` | `(user_id, rival_id, day)` | cuántas partidas de dos y cuántas operaciones han cobrado hoy juntos. Se vacía al cambiar de día | `classics` |
| `calc_stats` | `(user_id, day, skill, level)` | aciertos por tipo de operación y nivel, para el profe | `classics` escribe, `groupCalc` lee |
| `calc_facts` | `(user_id, fact)` | la tabla de multiplicar, casilla a casilla, con las ocho últimas veces | ídem |
| `calc_resisted` | `(user_id, key)` | las operaciones que se le resisten (60 por persona) | `classics` |
| `calc_track` | `user_id` | por dónde iba su cálculo, y con qué curso | `classics` |
| `classic_saved_tables` | `id` | mesas y colas entre un apagado ordenado y el arranque siguiente. Vacía con el juego encendido; no va en las copias | tiempo real |

### El clan de la clase (migraciones `590_clan_chat` y `610_clan`, `docs/CLAN.md` §15)

Nada que ver con los clanes de Operation Royale. Quién entra y quién recibe, solo en `services/clanAccess.js`.

| Tabla | Clave | Contenido |
|---|---|---|
| `clans` | `group_id` | una fila por clase con el clan creado (sin fila, no hay clan): encendido, escudo, nombre, pasos, energía y votación |
| `clan_people` | `(group_id, user_id)` | cuándo pasó por la bienvenida y qué subida ha visto |
| `clan_days` | `(user_id, day)` | partidas de cada día, hasta 5. 35 días |
| `clan_step_share`, `clan_mission_share` | | solo para los topes de cada persona. No salen por ninguna ruta ni en la descarga de datos |
| `clan_missions`, `clan_rewards`, `clan_votes` | `id` · `(mission_id, user_id)` · `(group_id, user_id)` | las misiones, los premios por recoger y las papeletas |
| `clan_chat` | `group_id` | el chat de esa clase: encendido, horario, lo hecho a mano, frases o su texto |
| `clan_messages`, `clan_reports` | `id` · `(message_id, user_id)` | lo escrito, que caduca, y las quejas |
| `clan_limits`, `clan_reads` | `(group_id, user_id)` | a quién le ha quitado algo su profe, y por dónde va leyendo cada cual |

### Varios

| Tabla | Clave | Contenido |
|---|---|---|
| `app_kv` | `key` | clave/valor global del servidor (`value` JSON, `updated_at`). `adults:password` = contraseña de adultos de la instalación (`{ hash, source: env|zone|tool, updatedAt }`, hash scrypt; ver API §17). `teacher:control` = interruptores del profe (`{ packsOff, modesOff, difficultiesOff, updatedAt, updatedBy, unlocksDay }`; los ids que ya no existen se ignoran). `backup:last` = última copia de seguridad que se descargó entera (`{ at, bytes }`). `daily:questions` = preguntas fijadas del reto del día (`{ day, ids }`, solo el día en curso). `solo:parked` = Escaleras a medias apartadas al apagar el servidor (`{ [userId]: estado }`; al arrancar vuelven a `solo_games`, docs/ESCALERA.md §4.9). La antigua `adults:master-pin` la borra la migración `420_adult_password` |
| `schema_migrations` | `name` | migraciones aplicadas |

## 12. Tests

`node:test`, un archivo por área con tu prefijo en `tests/unit/` y `tests/integration/`.

```
npm test                                   # todo (unit + integración), en serie
npm run test:unit    npm run test:integration
node --test --test-concurrency=1 tests/unit tests/integration   # equivalente
node --test tests/integration/mi-area.test.js                  # un archivo
```

> Node 22 ya no recorre carpetas con `node --test <carpeta>`: por eso existen `tests/unit/index.js`
> y `tests/integration/index.js`, que importan todos los `*.test.js` de su carpeta (en ese caso
> todos se ejecutan en un mismo proceso). No hay que tocarlos al añadir archivos.

### `tests/helpers.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, correctAnswerFor, wrongAnswerFor } from '../helpers.js';

test('compra un planeta', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());                        // borra la carpeta temporal y cierra todo
  const { client, user } = await srv.registerUser(); // client ya lleva la cookie de sesión
  const res = await client.post('/api/shop/buy', { kind: 'pack', id: 'gamma' });
  assert.equal(res.status, 200);                     // res = { status, ok, body, text, headers }
});
```

- `startTestServer({ packs?, config?, rateLimits? })` → servidor completo en un puerto libre con
  `DATA_DIR` y `CONTENT_DIR` temporales. Devuelve `{ url, wsUrl, port, root, app, server, ctx,
  services, db, config, client(), registerUser(overrides?), login(username, password?),
  adultToken(client), adultHeaders(client), connectWs(opts?), close(), setNow(fecha), advanceTime(ms), advanceDays(n), resetClock() }`.
  Los límites de frecuencia están **desactivados** salvo `rateLimits: true`. `config` admite
  cualquier clave de `server/config.js` (p. ej. `{ ADMIN_USERS: 'Profe' }`).
- `registerUser({ username?, password?, grade?, avatar? })` →
  `{ client, user, id, username, password, recoveryCode }` (contraseña por defecto
  `TEST_PASSWORD`). Sin `username` genera un apodo único hecho solo de letras. Si generas apodos
  por tu cuenta, **no les pongas números al azar**: el filtro de palabras malsonantes lee los
  dígitos como letras (5→s, 3→e, 0→o...) y de vez en cuando rechazaría alguno (test intermitente).
- Cliente: `client.get(path)`, `post(path, body)`, `put`, `patch`, `delete`; guarda cookies.
  `srv.client()` = cliente nuevo sin sesión.
- Zona de adultos: los servidores de prueba arrancan con la contraseña de adultos `TEST_ADULT_PASSWORD`
  (inventada; nunca heredan `ADULT_PASSWORD` ni `ADULT_MASTER_PIN` del entorno). `await srv.adultToken(client)`
  la abre y devuelve el token; `await srv.adultHeaders(client)` devuelve `{ headers: { 'x-adult-token': … } }`
  para pasarlo a `client.get(ruta, opciones)`. Otra contraseña: `config: { ADULT_PASSWORD: '…' }`; un servidor
  sin ella: `config: { ADULT_PASSWORD: '' }`.
- Reloj: `srv.advanceDays(1)` adelanta el reloj **del servidor** (todo lo que use `ctx.now()`),
  `srv.setNow('2031-03-10T10:00:00Z')` lo fija.
- WebSocket: `const ws = await srv.connectWs({ client })` (usuario), `{ guest: true }` o
  `{ guest: '<token>' }` (invitado). `await ws.waitFor('hello')` espera el siguiente mensaje de ese
  tipo (mira primero los ya recibidos; opciones `{ timeout, where }`), `ws.send({ t: 'ping', c: 1 })`,
  `ws.next()`, `ws.drain()`, `ws.messages`, `await ws.close()`, `ws.closed` (promesa con
  `{ code, reason }`). Si el servidor rechaza la conexión, `connectWs` lanza un error con `statusCode`.
- `createTestContext({ packs?, config? })` → contexto **sin HTTP** (BD en memoria) para tests
  unitarios de servicios: `{ ctx, services, db, createUser(overrides?), close(), setNow... }`.
  `createUser()` devuelve el `User` interno recién creado (sin pasar por scrypt).
- Para darle recursos a un usuario en un test: `srv.services.rewards.grant(id, { coins: 1000, xp: 500 })`.

### Contenido de prueba (`tests/fixtures/packs.js`)

Los tests **no** usan `content/`: `startTestServer` genera un `CONTENT_DIR` con estos planetas
(`DEFAULT_TEST_PACKS`), cada uno con 400 preguntas válidas (100 por dificultad 1-4, con Experto; las
20 primeras de cada dificultad son de verdadero/falso):

| id | desbloqueo |
|---|---|
| `alfa`, `beta` | `free` |
| `gamma` | `coins`, 100 |
| `delta` | `gems`, 5 |
| `nivel` | `level`, 2 |
| `estrellas` | `stars`, 3 |
| `racha` | `streak`, 2 |
| `logro` | `achievement`, `aciertos-500` |

Ids de pregunta: `<pack>-<d>-<nnn>` (p. ej. `alfa-2-007`). Respuestas predecibles: en opción
múltiple la correcta es la única opción que empieza por «Correcta»; en verdadero/falso el
enunciado termina en «es verdadera.» o «es falsa.». Con una pregunta **pública** en la mano:
`correctAnswerFor(question)` / `wrongAnswerFor(question)` devuelven la respuesta a enviar.

Para otro contenido: `startTestServer({ packs: [{ id: 'uno', unlock: { type: 'free' } }, ...] })`.
Cada definición admite además `questions` (array propio), `missing: true` (en el manifiesto pero
sin archivo), `raw: '...'` (contenido literal, para JSON roto) y `manifest: {...}`.

**Crucigramas** (`tests/fixtures/crosswords.js`): `startTestServer({ crosswords: true })` monta los doce primeros mapas con palabras inventadas (con `'todos'`, los veinte); sin esa opción el
servidor arranca sin crucigramas. `solutionOf(...)` da las respuestas. Hay utilidades en `tests/cruci-solo-kit.js` (en solitario) y `tests/cruci-kit.js` (salas y envíos).

**Preguntas con imagen** (`tests/imagenes-kit.js`): `startImageServer(t)` arranca con el planeta `dibujos` (`imageOnly: true`: 400 preguntas, todas con
imagen) y una biblioteca de prueba (`figura:0`…`figura:59`); `makeImageQuestions(id)` las genera para otro planeta (`imageQuestions: [...]`) y
`assertPictures(srv, pregunta)` comprueba que cada opción lleva SU dibujo. Las fotos de prueba, en `tests/fixtures/photos.js`.

---

## 13. Servicios de economía y metajuego (para otros módulos del servidor)

<!-- área: economía/meta -->

No son servicios centrales: se cargan después de ellos, así que **comprueba que existen**
(`ctx.services.friends?.…`) y úsalos dentro de los manejadores, no al cargar tu módulo. Todos
tienen JSDoc en su archivo. La API HTTP está en `docs/API.md` §5–9 y §12.3–15.

| Servicio | Lo que otros módulos pueden necesitar |
|---|---|
| `friends` | `areFriends(a, b)`, `friendIds(userId)`, `relation(a, b)`, `countFriends(userId)`, `isOnline(userId)`. **Presencia**: `setPresenceProvider(fn(userId) → boolean)` (si nadie lo registra se usa `ctx.gateway.isUserOnline`). **Cambios**: `onChange(fn({ type: 'request'\|'accepted'\|'cancelled'\|'removed', fromUserId, toUserId }))`, llamado tras confirmar la transacción. Además envía por WebSocket `{ t: 'friends_update', reason, user }` al otro jugador |
| `achievements` | Escucha el bus y concede **solo** los logros (paga la recompensa y llama a `progression.checkUnlocks`); lo conseguido vuelve en el `rewards` de quien emitió el evento. `track(userId, trigger, by = 1)` para contadores propios de los logros (`'wheel'`, `'daily_rewards'`, `'missions'`, `'mission_sets'`). `summary(userId)`, `featured(userId, limit)`, `countNew(userId)` |
| `missions` | Avanzan solas con los eventos del bus; `list(userId)`, `claim(userId, missionId)`, `claimAll(userId)`, `countClaimable(userId)`. Una misión recién completada vuelve en `rewards.missions[]` del evento. Si el profe apaga algo, las que ya no se pueden terminar se cambian por otras (al pedir la lista o con la siguiente respuesta); los modos que necesita cada una van en `requires.modes` de `data/missions.js` |
| `chests` | `open(userId, chestId)` (emite `chest_opened { chestId: <tipo>, type: <tipo> }`), `listPending(userId)` |
| `shop` | `catalog(user)`, `buy(userId, { kind, id, qty })` (emite `purchase { kind, id, currency, price, qty }`; `price` es el total cobrado), `dailyOffer(day?)` |
| `daily` | `state(user)`, `claim(userId)`, `spin(userId)` |
| `leaderboards` | `get(user, type, { scope, day })`, `overview(user, { scope })`. Lee `users`, `leaderboard_weekly` (la escribe `activity.recordGame`) y `daily_challenge_scores` |
| `stats`, `profile` | `stats.forUser(user)`, `stats.summary(userId)`, `profile.get(viewer, username)` |

Cómo interpretan los eventos las misiones y los logros (por si emites alguno):

- `answer`: «rápida» = `correct` y `ms` ≤ 5000; «difícil» = `difficulty` 3; el combo sale de `streak`.
- `game_end`: `perfect`, `won`, `online`, `mode`, `packIds`, `score`, `correct` y `maxStreak` se usan tal cual.
- `adventure_level`: las misiones cuentan niveles con `passed` y suman las `stars` de cada nivel superado (repetir un nivel también cuenta); los logros de Campaña no usan los datos del evento: leen `adventure_progress`, que debe estar escrita **antes** de emitir.
- `review_done`: `cleared` es un **número** (preguntas que han salido de la lista de repaso).
- `survival_end` / `timeattack_end`: `correct` de esa partida (se guarda el máximo).
- `ladder_end`: `step` = peldaños superados en esa Escalera estelar (la misión y el logro guardan el máximo), `top` = llegó a la
  cima (el logro las cuenta) y `cleanStep` = peldaños superados antes de gastar el primer comodín (con 10 o más, el logro «sin comodines»).

---

## 14. Costuras entre áreas (integración)

Puntos en los que un área avisa a otra. Todos son opcionales (`ctx.services.x?.…`) para que cada
área siga funcionando sola en sus tests.

| Quién avisa | A quién | Para qué |
|---|---|---|
| `auth/sessions` → `onRevoke` | `realtime/gateway` | cerrar los WebSockets de una sesión que deja de valer (`4002 session_closed`) |
| `services/adults.updateSettings` | `services.online.permissionChanged(userId)` | aplicar al instante el control parental: fuera de la cola si ya no hay Batalla rápida, fuera de la sala si el online queda apagado, y `session` nuevo a sus conexiones |
| `services/control.update` (`onChange`) | `services.online.controlChanged()` | aplicar al instante el Panel del profe: vaciar la cola, cerrar las salas privadas que no han empezado y quitar de las que esperan lo apagado |
| `services/accountData.deleteUser` | `services.online.forgetUser(userId)` y `services.games.abandon(userId)` | soltar la cola, la sala y la partida individual **antes** de borrar la fila del usuario; su ficha en la sala queda como «Jugador eliminado» (`userId: null`) |
| `services/presence.init` | `services.friends.setPresenceProvider` | la lista de amigos enseña quién está conectado |
| `services/customPacks` | `services.questions` (proveedor `custom`), `services/games`, `services/homework` y `realtime/lib/config` | quién puede poner un paquete en una partida lo decide un solo sitio, `accessOf()`: el autor siempre, otro profe si está encendido, un alumno si lo ha comprado y está encendido |
| `services/customPacks` (editar o borrar) | `services.games.keepPackQuestions(packId, preguntas)` | antes de cambiar preguntas, las partidas individuales en marcha con ese paquete guardan su copia y terminan igual (las online ya llevan las suyas) |
| `services/questionReports` (editar o apagar una pregunta del juego) | `services.games.keepQuestion(q)`, `services.packs.setFixes(filas)`, `services.control.applyChange()` | en ese orden: las partidas en marcha se quedan con la de antes, los planetas se rehacen y se olvidan las cuentas guardadas |
| `services/shop.buy` | `services.customPacks.requireBuyable` y `addOwner` | comprar un paquete de profe dentro de la misma transacción que cobra; se apunta lo pagado, que es lo que se devuelve |
| `services/accountData.deleteUser` | `services.customPacks.removeAllOf(userId)` | devolver las monedas a quien compró los paquetes de esa cuenta **antes** de la cascada |
| `services/customPacks`, `services/adults.setTeacher` | `services.control.announce()` | los alumnos se enteran (`control_changed`) de que un paquete se enciende, se apaga, cambia o desaparece |
| `services/teacherGifts` | `wallet.addCoins`, `registry.addMeNotice('gifts')` y `gateway.sendToUser` | monedas de premio: fuera del tope por jugar, sin eventos de juego, con aviso al momento y al entrar |
| `services/adults.resetPassword` y `createPasswords` | `auth.sessions.destroyAllForUser` | contraseña nueva de un alumno: fuera sus sesiones y sus WebSockets |
| `services/adults/newAccounts` | `services.users.create`, `services.groups.addNew` y `auth.visiblePasswords` | las cuentas de una clase, su sitio en ella y la copia visible de su contraseña, en una sola transacción |
| `services/adults.learning` | `services.stats.forUser` | el resumen para las familias usa las mismas estadísticas que `/api/stats` (`source: "stats"`) |
| `realtime/lib/results` | `rewards.grant`, `trophies.applyBattleResult`, `activity.recordGame` | el final de una partida online mete en `you.outcome.rewards` los premios, los logros, las misiones y lo que desbloquee la liga. Sin ninguna pregunta jugada no se llama a `applyBattleResult` (trofeos sin cambios); los abandonos usan `applyBattleResult(id, { players, place, gain: false })`, que nunca suma |

El recorrido completo que ejercita todas estas costuras está en `tests/journey-kit.js` y lo ejecutan
`tests/integration/journey-*.test.js`:

- `journey-full`: el viaje entero de un jugador y la comprobación del vocabulario de eventos (todo
  evento se emite, toda misión y todo logro se mueven con eventos reales).
- `journey-unlocks`: desbloqueos automáticos (nivel, estrellas, racha, liga, logro) y premios
  cruzados dentro de `rewards`.
- `journey-crossarea`: sesiones ↔ WebSocket, control parental en caliente, borrado de cuenta en
  plena partida, paquetes de profe frente a repaso y estadísticas.
- `journey-restart`: arranque desde cero, cierre ordenado y reinicio conservando la cuenta.

Los reinicios con salas abiertas están en `tests/integration/aula-reinicio.test.js` (cada fase y cada modo) y
`aula-reinicio-fallos.test.js`, con `tests/restart-kit.js`: `restartable(t)` da un juego que se apaga y se vuelve a arrancar sobre su misma carpeta.

El mismo kit se lanza contra un servidor de verdad con el contenido real con
`node tests/journey-real.mjs http://127.0.0.1:<puerto> [traza.json]` (crea cuentas de prueba: solo
para bases de datos de pruebas; arranca el servidor con `ONLINE_TIME_SCALE=0.1` para que las
partidas online no tarden minutos). Así se han contrastado los ejemplos de `docs/API.md`.
