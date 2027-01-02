# TriviGalaxia — Documento de diseño y arquitectura

> Trivial educativo online para niños de primaria (6-12 años). Cada paquete de preguntas es un
> **planeta** que se compra con monedas del juego, se consigue o se desbloquea. Cuentas con
> apodo + contraseña, progreso guardado en el servidor, partidas online en tiempo real y modo clase.

Este documento es la **fuente de verdad**. Si algo aquí contradice a tu intuición, gana este documento.
Los números del juego viven en `shared/constants.js` y el catálogo cosmético en `shared/catalog.js`
(NO los dupliques: impórtalos). Los planetas están en `content/packs.manifest.json`.

> **Nombre del modo:** de cara al jugador el modo de mapa galáctico se llama **«Campaña»** (nunca «Aventura»).
> El identificador interno sigue siendo `adventure` y los ids de logros `aventura-*` no cambian (no se muestran).

> **Tres juegos, una cuenta:** desde diciembre de 2026 la aplicación tiene dentro el Trivial (todo lo que describe este documento), los **Crucigramas** (docs/CRUCIGRAMAS.md) y los
> **Clásicos**, juegos de mesa de siempre en línea. El primero es «La Última Carta», de 2 a 8 personas (de 2 a 6 con cálculo mental): docs/CLASICOS.md manda sobre sus reglas, premios
> (§9), 15 logros, 10 reversos, 2 marcos y 3 títulos. Monedas, experiencia, nivel, amigos y el tope diario de monedas de jugar son los de todos.
> El segundo es el **Ajedrez** de siempre, de dos en dos: con código, invitando o buscando rival, con reloj o sin él, y se puede dejar para otro día. Quien no sabe tiene 12 lecciones y 60 retos,
> que valen también sin permiso para jugar en línea. docs/AJEDREZ.md manda sobre sus reglas, tiempos, premios (§9), 10 logros, un marco y un título; su torneo por jornadas, para una clase o entre amigos, tiene su contrato (docs/TORNEO-AJEDREZ.md) y 2 logros más. En ningún sitio que vea otra persona se dice cuántas se ganan o se pierden.
> El tercero es **«Dibuja y adivina»**, el de siempre por equipos y cada cual en su ordenador: solo con gente de la propia clase, y el profe puede repartirla en mesas, verlas todas y pararlas.
> docs/DIBUJA.md manda sobre sus reglas, sus palabras, lo que ve el profe, premios (§11), 12 logros y un marco. Los dibujos no se guardan.
> **Multiplica Birds** (docs/BIRDS.md) es un juego anterior del dueño: conserva lo suyo, y paga con las monedas, la experiencia, los logros y las misiones de la cuenta.
> Al entrar se elige en «¿A qué jugamos hoy?». Monedas, nivel, amigos, logros, misiones, tienda y perfil son los mismos.

## 1. Principios

1. **Calidad de juego comercial**: cada pantalla animada, con sonido, respuesta inmediata a cada clic,
   transiciones, partículas, mascota expresiva. Nada debe parecer un formulario web.
2. **Para niños**: textos cortos, botones grandes, mucho refuerzo positivo, nunca humillar por fallar
   (un fallo enseña: siempre se muestra la explicación). Español de España. Tuteo.
3. **Seguro para menores**: sin email, sin datos personales, sin chat con desconocidos (en las partidas, solo emotes nuestros y frases
   predefinidas; el clan de la clase, docs/CLAN.md; los mensajes secretos de los crucigramas, con sus límites, en docs/CRUCIGRAMAS.md §12), sin dinero real, sin publicidad, sin enlaces externos. Filtro de nombres malsonantes.
4. **El servidor manda**: el cliente nunca recibe la respuesta correcta antes de contestar; puntos,
   monedas y tiempo se calculan en el servidor.
5. **Accesible**: lectura en voz alta (SpeechSynthesis), teclado (1-4, Enter), colores + formas en las
   respuestas, opción de reducir movimiento, fuente para dislexia opcional, contraste alto.
6. **Funciona en cualquier ordenador**: navegador moderno, sin instalar nada; también tablet y móvil.

## 2. Stack y estructura

- Node.js ≥ 22, ESM. Dependencias de producción: `express@4`, `ws`, `better-sqlite3`, `compression`, `cookie`.
  **No añadas dependencias nuevas** sin una razón de peso (nada de frameworks de frontend ni bundlers).
- Frontend sin paso de compilación: HTML + CSS + módulos ES nativos servidos desde `public/`.
- Base de datos SQLite (archivo en `DATA_DIR`, por defecto `./data/trivigalaxia.db`), modo WAL.
- Tiempo real con WebSocket nativo (`ws`) en la ruta `/ws`.
- Tests: `node:test` (unitarios e integración). E2E con Playwright (preinstalado globalmente en este
  entorno: `import { chromium } from 'playwright'` funciona; no lo instales ni lo añadas a package.json).

```
server/
  index.js            arranque (http + ws), exporta createApp()/startServer() para tests
  config.js           PORT, DATA_DIR, NODE_ENV, SESSION_DAYS, ADMIN_USERS...
  db/                 conexión, migraciones (schema), helpers de transacción
  lib/                errores, validación, rate limit, rng con semilla, filtro de palabras, fechas
  auth/               hash de contraseñas (scrypt), sesiones, middleware requireAuth
  services/           lógica de negocio (una responsabilidad por archivo)
  routes/             routers Express, uno por área; se montan en /api
  realtime/           gateway WebSocket, salas, emparejamiento, modo clase
  data/               definiciones de misiones, logros, botín de cofres
shared/               constants.js, catalog.js  (servidos en /shared/*)
content/              packs.manifest.json + packs/<id>.json
public/               index.html, css/, js/, fonts/, icons/, manifest.webmanifest, sw.js
tools/                validate-packs.mjs y utilidades
tests/                unit/, integration/, e2e/
docs/                 SPEC.md (este), API.md (lo escribe el servidor), DEPLOY.md
```

## 3. Contenido: planetas (paquetes de preguntas)

`content/packs.manifest.json` lista los 37 planetas (id, nombre, asignatura, descripción, emoji,
colores, estilo visual, `unlock`). Tipos de desbloqueo:

| unlock.type   | Cómo se consigue                                              |
|---------------|---------------------------------------------------------------|
| `free`        | Disponible desde el principio                                 |
| `coins`       | Se compra en la tienda con monedas (`price`)                  |
| `gems`        | Se compra con gemas (`price`)                                 |
| `level`       | Se desbloquea solo al llegar al nivel `value`                 |
| `stars`       | Al reunir `value` estrellas de Campaña                       |
| `streak`      | Al haber venido `value` días, seguidos o no                   |
| `achievement` | Al conseguir el logro `value`                                 |
| `season`      | Se gana en la temporada `value` (docs/TEMPORADAS.md). Hasta que se abre, para el juego no existe: ni se ve, ni se compra, ni se regala |

Además, un planeta puede salir como premio en cofres de oro (raro) y se puede **probar gratis** una
vez al día (una partida rápida con un planeta bloqueado: "prueba del día").

`content/packs/<id>.json`:
```json
{ "id": "animales", "questions": [
  { "id": "animales-1-001", "d": 1, "t": "multiple", "q": "¿Qué animal dice «miau»?", "o": ["El gato", "El perro", "La vaca", "El pato"], "a": 0, "x": "Los gatos maúllan para comunicarse con las personas." },
  { "id": "animales-1-002", "d": 1, "t": "truefalse", "q": "Los peces respiran por branquias.", "a": true, "x": "Las branquias les permiten tomar el oxígeno del agua." }
] }
```
- `d`: dificultad 1/2/3/4 (4 = **Experto**, decisión del dueño, ver §5). **Mínimo, 100 preguntas de texto por dificultad**, del 001 al 100; las demás, desde el 601, sin tope.
  En cada dificultad, entre el 12 y el 28 % son `truefalse`, mezclando verdaderas y falsas.
- **Con dibujo** (`content/image-questions/<id>.json`, ver docs/IMAGENES.md): desde el 101. Más en Fácil y Media. `banderas` («Planeta Banderas», `"imageOnly": true`) y
  `mapas` («Planeta Brújula», `"imageOnly": true, "maps": true`) no tienen fichero en `content/packs/`: las suyas están aquí, numeradas desde el 001, casi todas con imagen.
- **Unir, ordenar y escribir** (`content/format-questions/<id>.json`, ver docs/FORMATOS.md): desde el 201. **Con sonido** (`content/sound-questions/<id>.json`, ver docs/SONIDO.md): desde el 301, donde
  el sonido es la gracia de la pregunta. **Tocar el mapa** (`content/map-questions/<id>.json`, ver docs/MAPAS.md): desde el 401, en `mapas` y `geo-mundo`.
- **Contestar haciendo** (`content/hands-questions/<id>.json`, ver docs/HACER.md): desde el 501; en `relojes`, poner el reloj, y en `dinero`, pagar. Los dos planetas llevan
  `"hands": true` en el manifiesto: en una partida solo de ellos, 4 de cada 10 son de estas. Lo mismo con las de escuchar en `musica`, que lleva `"sounds": true` (docs/SONIDO.md §3).
- Las preguntas sobre banderas de países van solo en `banderas`.
- El 37, `fiesta` («Planeta Fiesta»), es el de la temporada de Carnaval y está escondido hasta que se abra: mientras tanto el juego enseña 36 planetas, 360 niveles y 1.080 estrellas; después, 37, 370 y 1.110.
- **Cuántas hay**. Es la única tabla con los números por planeta: la escribe `node tools/count-questions.mjs --write` y los demás documentos remiten aquí.

<!-- recuento: lo escribe tools/count-questions.mjs --write -->
| Planeta | Preguntas | Texto | Con dibujo | Unir, ordenar y escribir | Tocar el mapa | Reloj y monedas | Con sonido | Fácil | Media | Difícil | Experto |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Planeta Númerix (`mates`) | 1.140 | 720 | 218 | 176 |  |  | 26 | 275 | 349 | 303 | 213 |
| Planeta Letralia (`lengua`) | 1.189 | 751 | 200 | 174 |  |  | 64 | 320 | 359 | 298 | 212 |
| Planeta Vivaria (`naturaleza`) | 1.002 | 641 | 201 | 145 |  |  | 15 | 260 | 290 | 244 | 208 |
| Planeta Curiosix (`cultura`) | 1.016 | 649 | 203 | 146 |  |  | 18 | 266 | 297 | 244 | 209 |
| Planeta Fauna (`animales`) | 1.196 | 679 | 343 | 149 |  |  | 25 | 328 | 350 | 283 | 235 |
| Planeta Cosmos (`espacio`) | 984 | 640 | 200 | 144 |  |  |  | 254 | 285 | 240 | 205 |
| Planeta Vital (`cuerpo`) | 1.025 | 653 | 207 | 144 |  |  | 21 | 267 | 296 | 250 | 212 |
| Planeta Iberia (`geo-espana`) | 984 | 640 | 200 | 144 |  |  |  | 254 | 285 | 240 | 205 |
| Planet English (`ingles`) | 1.084 | 640 | 200 | 144 |  |  | 100 | 294 | 319 | 258 | 213 |
| Planeta Olimpia (`deportes`) | 984 | 640 | 200 | 144 |  |  |  | 254 | 285 | 240 | 205 |
| Planeta Atlas (`geo-mundo`) | 1.008 | 500 | 160 | 124 | 200 |  | 24 | 262 | 288 | 245 | 213 |
| Planeta Armonía (`arte-musica`) | 1.068 | 641 | 202 | 144 |  |  | 81 | 283 | 311 | 256 | 218 |
| Planeta Poligonia (`geometria`) | 992 | 640 | 207 | 145 |  |  |  | 255 | 286 | 242 | 209 |
| Planeta Cronos (`historia`) | 995 | 651 | 200 | 144 |  |  |  | 254 | 289 | 242 | 210 |
| Planeta Verde (`ecologia`) | 1.000 | 641 | 200 | 144 |  |  | 15 | 259 | 290 | 244 | 207 |
| Planeta Ingenio (`tecnologia`) | 1.014 | 644 | 200 | 146 |  |  | 24 | 263 | 293 | 249 | 209 |
| Planeta Rex (`dinosaurios`) | 984 | 640 | 200 | 144 |  |  |  | 254 | 285 | 240 | 205 |
| Planeta Mito (`mitologia`) | 984 | 640 | 200 | 144 |  |  |  | 254 | 285 | 240 | 205 |
| Planeta Abisal (`oceanos`) | 1.003 | 642 | 205 | 144 |  |  | 12 | 258 | 292 | 245 | 208 |
| Planeta Enigma (`logica`) | 1.019 | 641 | 208 | 145 |  |  | 25 | 263 | 295 | 249 | 212 |
| Planeta Sabor (`alimentacion`) | 984 | 640 | 200 | 144 |  |  |  | 254 | 285 | 240 | 205 |
| Planeta Récord (`records`) | 984 | 640 | 200 | 144 |  |  |  | 254 | 285 | 240 | 205 |
| Planeta Banderas (`banderas`) | 884 |  | 715 | 169 |  |  |  | 214 | 255 | 220 | 195 |
| Planeta Brújula (`mapas`) | 882 |  | 352 | 130 | 400 |  |  | 215 | 230 | 226 | 211 |
| Planeta Tictac (`relojes`) | 1.204 | 570 | 285 | 140 |  | 185 | 24 | 291 | 336 | 301 | 276 |
| Planeta Hucha (`dinero`) | 1.204 | 570 | 285 | 140 |  | 185 | 24 | 291 | 336 | 301 | 276 |
| Planeta Probeta (`laboratorio`) | 616 | 400 | 120 | 80 |  |  | 16 | 154 | 154 | 154 | 154 |
| Planeta Maravilla (`monumentos`) | 616 | 400 | 120 | 80 |  |  | 16 | 154 | 154 | 154 | 154 |
| Planeta Súper (`superheroes`) | 616 | 400 | 120 | 80 |  |  | 16 | 154 | 154 | 154 | 154 |
| Planeta Hechizo (`magia`) | 616 | 400 | 120 | 80 |  |  | 16 | 154 | 154 | 154 | 154 |
| Planeta Palomitas (`cine`) | 618 | 401 | 121 | 80 |  |  | 16 | 155 | 154 | 154 | 155 |
| Planeta Píxel (`videojuegos`) | 616 | 400 | 120 | 80 |  |  | 16 | 154 | 154 | 154 | 154 |
| Planeta Compás (`musica`) | 660 | 400 | 120 | 80 |  |  | 60 | 175 | 165 | 160 | 160 |
| Planeta Personajes Célebres (`personajes`) | 616 | 400 | 120 | 80 |  |  | 16 | 154 | 154 | 154 | 154 |
| Planeta Golazo (`futbol`) | 616 | 400 | 120 | 80 |  |  | 16 | 154 | 154 | 154 | 154 |
| Planeta Libros (`libros`) | 616 | 400 | 120 | 80 |  |  | 16 | 154 | 154 | 154 | 154 |
| Planeta Fiesta (`fiesta`) | 600 | 400 | 100 | 80 |  |  | 20 | 167 | 156 | 144 | 133 |
| **37 planetas** | **33.619** | 19.754 | 7.492 | 4.681 | 600 | 370 | 722 | 8.625 | 9.463 | 8.270 | 7.261 |
<!-- /recuento -->

- `id`: `<planeta>-<d>-<NNN>`. **Un id publicado no se quita, ni cambia de dificultad o de tipo** (las partidas guardadas, el repaso y
  las estadísticas apuntan a él). Su pregunta sí se puede cambiar por otra, como las más de 1.100 que estaban repetidas: los deberes y las salas llevan su copia, el
  repaso pregunta la nueva, y una partida individual a medias la sirve otra vez si su clave guardada ya no vale (`fitsKey` en services/questions.js). Para añadir preguntas sin id: `node tools/merge-new-questions.mjs <carpeta>` (con
  `<carpeta>/<planeta>/d1.json … d4.json`), que continúa la numeración de cada dificultad, deja intactas las líneas que ya
  existían y valida antes de escribir.
- `a`: índice (0-3) de la opción correcta en `o`, o booleano en `truefalse`. El servidor **baraja** las opciones al servirlas.
- `x`: explicación breve y curiosa que se muestra tras responder (acierte o falle).
- Límites: `q` ≤ 150 caracteres, cada opción ≤ 42, `x` ≤ 180. Validador: `node tools/validate-packs.mjs [id] [--strict]`.

El servidor carga manifiesto + paquetes al arrancar (en memoria). Un paquete que falta o es inválido se
omite con un aviso en el log (el juego debe funcionar con los que haya). Además hay
**paquetes de profe** (ver §9), guardados en BD: los crean los profes y los alumnos los compran en la tienda.

## 4. Cuentas y seguridad

- Registro: apodo (3-16, `ACCOUNT.usernameRegex`, único sin distinguir mayúsculas/tildes, filtro de
  palabras malsonantes), contraseña (≥ 6), curso (1-6), avatar inicial (uno de los `free`).
  **Cuenta de profe al registrarse** (decisión del dueño): el asistente empieza con «¿Quién eres? Alumno o
  alumna / Profe»; con «Profe» («Es una cuenta de profe») se pide la **contraseña de adultos del juego** (la
  de la instalación, §10) y el servidor solo crea la cuenta con `is_teacher = 1` si es correcta (sus fallos
  cuentan en los mismos límites anti fuerza bruta que la zona de adultos). Sin esa opción, alumno normal.
  Al registrarse se muestra **una sola vez** un **código de recuperación** (p. ej. `LUNA-COMETA-4821`)
  para apuntar; sirve para poner una contraseña nueva si se olvida. Sin email.
- Contraseñas y códigos de recuperación con `crypto.scrypt` + sal. Nunca en claro ni en logs. Solo de las que pone un adulto desde
  «Cuentas» se guarda además una copia cifrada, para volver a verla (docs/CONTROL.md §1.5).
- Sesión: token aleatorio (32 bytes) en cookie `tg_session` HttpOnly, SameSite=Lax, Secure en producción,
  30 días; en BD se guarda el hash SHA-256 del token. El WebSocket se autentica con la misma cookie.
- Protecciones: rate limit por IP en login/registro/recuperación y global por usuario; comprobación de
  `Origin` en peticiones que modifican y en el WS; cabeceras de seguridad + CSP estricta (sin inline
  script); tamaño máximo de JSON 100 kB; validación de TODOS los parámetros; SQL siempre parametrizado.
- Invitados: solo existen para unirse a una sala de **modo clase** con un nombre (filtrado); no guardan
  progreso ni ganan recompensas.
- Zona de adultos (§10): **contraseña de adultos de la instalación** (`ADULT_PASSWORD`, secreto, 8-64
  caracteres; decisión del dueño). Sustituye por completo al antiguo PIN de 4 cifras (maestro o por cuenta),
  a la puerta aritmética y al restablecimiento con el código de recuperación, que ya no existen
  (`ADULT_MASTER_PIN` ya no se usa: si sigue definida, el servidor arranca y avisa en el log).
- `ADMIN_USERS` (env, apodos separados por comas): pueden ver estadísticas del servidor.

## 5. Bucle de juego y modos

Pregunta → 4 respuestas (o Verdadero/Falso) → temporizador → corrección inmediata con explicación →
puntos con bonus de velocidad y combo (`pointsForAnswer`). Al terminar: resumen, estrellas, monedas, XP,
progreso de misiones/logros, subida de nivel, cofres.

**Dificultad**: Fácil (1.º-2.º), Media (3.º-4.º), Difícil (5.º-6.º), **Experto** o **Automática** (adaptativa, empieza
en la del curso del jugador; ver `ADAPTIVE`). Se elige antes de cada partida y se recuerda. Afecta a las
preguntas, al tiempo por pregunta y al multiplicador de recompensas (`DIFFICULTIES`: 25/20/20/20 s y ×1/×1,5/×2/×2,5). Ninguna baja de
20 s: Difícil tuvo 15 y, medido con el panel táctil de un portátil, casi todo se iba en leer.

**Experto** (`d = 4`, decisión del dueño): preguntas «para retarse», más allá de 6.º (11+ y adultos), de pensar y nunca de
trampa. Icono y color propios (cuatro barras violetas). Reglas:
- Nadie empieza en Experto por su curso (`gradeToDifficulty` sigue dando 1-3); se elige a propósito en cualquier selector
  de dificultad (partidas individuales de todos los modos que la eligen, Campaña, salas privadas, modo clase y Ajustes).
- La **Automática** solo puede subir hasta Experto en **5.º y 6.º** (3 aciertos seguidos estando en Difícil) y bajar de él
  (2 fallos seguidos). De 1.º a 4.º el tope es Difícil (`autoMaxDifficulty`, decisión del dueño).
- 20 s por pregunta (son preguntas de pensar, de varios pasos y algo más largas; el reto está en la
  pregunta, no en leer deprisa; el bonus de velocidad sigue topado en +50 %) y multiplicador ×2,5 en puntos, monedas y XP.
- **Supervivencia** sube cada 5 aciertos con el mismo tope: hasta Experto en 5.º-6.º y hasta Difícil de 1.º a 4.º, salvo que
  se haya elegido Experto a mano. El **jefe** de la Campaña solo tiene preguntas de Experto si se
  eligió Experto (con Difícil sigue siendo 2 → 3 → 3).
- **No cambian**: el reto diario (4 fáciles, 3 medias y 3 difíciles, igual para todos), la Batalla rápida (dificultad por
  el curso medio, 1-3), la Automática de las salas (curso medio, 1-3) y los paquetes de profe (1-3: su tabla no admite el 4).
- Estadísticas, zona de adultos y exportación de datos muestran siempre las cuatro dificultades. El logro «Sin miedo a lo
  difícil» cuenta los aciertos de Difícil y de Experto.

**La cuenta de profe lo tiene todo abierto** (decisión del dueño, para poder enseñarlo; `docs/CONTROL.md` §1.6): todos los planetas, los niveles y jefes de la
Campaña, los mapas, gigantes y expertos de Crucigramas, los guías, los emotes, avatares, marcos, temas y títulos. Es un permiso, no un regalo: no se guarda como suyo, no gasta
monedas y no cuenta para el nivel, los logros, la colección ni las estadísticas. Al dejar de ser profe vuelve a tener solo lo suyo. Lo que un profe ha apagado en el
Panel sigue apagado, y a los alumnos no les cambia nada.

**Interruptores del profe** (decisión del dueño; `docs/CONTROL.md`): una cuenta de profe puede apagar y encender, para todo el juego,
cualquier planeta (siempre queda al menos uno gratis), los modos Contrarreloj, Supervivencia, Escalera estelar, Campaña, Reto diario, Repaso, Batalla
rápida, Sala privada y la ruleta, y las dificultades Media, Difícil y Experto. También los emotes y las frases
de las partidas (`docs/EMOTES.md` §7). Partida rápida, deberes, modo clase y Fácil no se
apagan. Apagar no quita nada a nadie: lo conseguido se conserva y vuelve igual al encenderlo, y lo que ya está en marcha se termina.

### Individuales (REST, sesión de partida en el servidor)
| Modo | Reglas |
|---|---|
| **Partida rápida** `classic` | 10 preguntas de los planetas elegidos (propios). |
| **Contrarreloj** `timeattack` | 60 s para empezar; cada acierto +2 s, cada fallo −3 s. Como mucho, 3 minutos desde que arranca el reloj, comodines incluidos (`maxSeconds`). Sin tiempo por pregunta. |
| **Supervivencia** `survival` | 3 vidas, sin fin; la dificultad sube cada 5 aciertos. Récord personal. |
| **Escalera estelar** `ladder` | 15 preguntas de cuatro opciones, sin reloj, cada una con más premio (`LADDER`). Se confirma cada respuesta; un fallo termina la partida y deja el premio de la última estación pasada (peldaños 5 y 10); se puede plantar y cobrar el último peldaño superado. Tres comodines propios, uno de cada por partida y gratis: Mitad, El público y Llamada a Lumi. Récord: el peldaño más alto. Contrato en `docs/ESCALERA.md`. |
| **Campaña** `adventure` | Mapa galáctico. Cada planeta propio tiene 10 niveles (8 preguntas; el 10 es un **jefe** con 12 preguntas y 3 vidas). 0-3 estrellas por nivel. Nivel N+1 se abre al superar N con ≥ 1★. Se guarda la mejor marca de cada nivel. |
| **Reto diario** `daily` | 10 preguntas iguales para todos (semilla = fecha UTC; se fijan la primera vez que se piden ese día), mezcla de planetas gratuitos encendidos, una vez al día, clasificación diaria. Sin comodines. |
| **Repaso** `review` | 10 preguntas que el jugador falló anteriormente (se guardan los fallos; al acertarlas 2 veces salen de la lista). Da XP pero pocas monedas. |
| **Deberes** `homework` | Los manda un profe a su clase (§9 bis). Sin tiempo ni comodines; se pueden dejar a medias. No se eligen en «Jugar» ni tienen récord. |

Selección de preguntas: aleatoria, evitando las vistas recientemente por ese usuario (historial corto).
Una sola partida individual activa por usuario; expira por inactividad. Abandonar = se pierden las recompensas pendientes de esa partida (pero se guardan los fallos para el repaso). Los deberes son la excepción: se quedan a medias, con lo acertado ya cobrado. Y la Escalera estelar: con algún peldaño superado, salir o caducar es plantarse (se cobra ese peldaño).

### Comodines (`POWERUPS`)
50/50, Congelar, Doble, Escudo, Saltar. Se compran con monedas o salen en cofres/recompensas. Máximo 3
por partida y 1 por pregunta. No disponibles en reto diario ni en modo clase (ni en la Escalera estelar, que tiene los suyos); en salas privadas los decide el anfitrión.

### Online (WebSocket)
| Modo | Reglas |
|---|---|
| **Batalla rápida** `quick` | Emparejamiento automático de 2-4 jugadores, **solo personas: nunca hay bots** (decisión del dueño). Quien busca solo espera sin límite (puede cancelar y, mientras, crear una sala privada para invitar a un amigo); con 2 o 3 en la cola se espera `ROOM.matchmakingWaitMs` (6 s) más por si llegan hasta 4 y empieza; con 4, al momento. Si durante la partida se van los rivales y queda uno, gana por abandono (`opponents_left`). 7 preguntas de planetas gratuitos + los que tengan todos. Da/quita **trofeos** (`TROPHY_DELTAS`) → ligas (`LEAGUES`). |
| **Sala privada** `private` | El anfitrión crea sala con **código de 5 caracteres** y configura: planetas (los suyos + los paquetes de profe que tenga, una cuenta de profe puede elegir cualquiera del juego: `docs/CONTROL.md` §1.6), dificultad, n.º de preguntas, segundos, comodines sí/no, equipos sí/no. 2-8 jugadores. Se puede invitar a amigos. |
| **Modo clase** `class` | **Solo para profes** (decisión del dueño): solo una **cuenta de profe** (se activa y desactiva únicamente en la Zona de adultos, §10) crea y dirige clases; las demás cuentas ven el modo explicado y no pueden crearlo (`403 teacher_required`). En sus clases el profe puede elegir **cualquiera de los planetas del juego** (los 22, aunque su cuenta no los tenga) además de sus paquetes propios; los alumnos los juegan en la clase pero **no los ganan** para su cuenta (ni el profe), y los premios de clase (pocas monedas, y la experiencia de cualquier partida: 10 XP por acierto) no cambian por ello. Los alumnos no necesitan cuenta de profe: entran con el código. El profesor crea la sala y **no juega**: su pantalla se proyecta (pregunta grande, cuenta de respuestas, gráfico de barras tras cada pregunta, clasificación, podio final). Hasta 40 alumnos se unen con el código desde `/unirse` (también `/#/unirse`) con su cuenta **o como invitados** con un nombre. Ritmo automático o manual (botón «Siguiente»). Opción de equipos (2-4). Informe final por alumno y por pregunta, descargable en CSV. |
| **Torneo** `tournament` | Duelos de uno contra uno a la vez, con 3 o 5 preguntas: cada acierto enciende una luz y la última vale doble; la rapidez solo cuenta en un desempate. Primero, la clasificación (2 o 3 rondas en las que juegan todos, contra alguien con resultados parecidos y con rondas sorpresa); después, una, dos o tres copas según cuántos sean, en las que se empieza de cero; al final, la Gran Final, que contestan también quienes no la juegan. **Nadie queda eliminado y ninguna pantalla, mensaje ni informe dice quién va último.** *De clase*: lo lanza una cuenta de profe, 4 a 40 personas, con cuenta o como invitadas, y su pantalla es la pizarra. Si se pone al crearlo, y hay 8 personas o más, acaba con la **Copa Galaxia**: una final por equipos en la que juega toda la clase, y cada equipo lo lleva quien ha ganado una copa. *Con amigos*: 4 a 16, solo con cuenta. Contrato: `docs/TORNEO.md`. |

Flujo de una ronda: cuenta atrás 3-2-1 → pregunta (sin la respuesta) con hora límite del servidor →
cada jugador responde una vez → al responder todos o acabar el tiempo: **revelación** (respuesta correcta,
quién acertó, puntos, explicación) → clasificación parcial → siguiente → resultados finales y recompensas.
Reconexión: si un jugador se cae tiene `ROOM.reconnectGraceMs` para volver a su sitio (misma sesión).
Si el anfitrión se va de una sala privada, el mando pasa a otro jugador; en modo clase la sala se pausa
y se cierra si el profesor no vuelve. Emotes (§6) y frases predefinidas (`QUICK_PHRASES`), con límite
de frecuencia: el servidor comprueba que el emote es suyo y que toca en ese momento. **Que nadie se burle**: seis emotes que pican no los puede mandar otra persona cuando a alguien le acaba de ir mal, ni quien va por delante al acabar; lo demás, libre (`docs/EMOTES.md` §8). Cada cual puede no ver los de otra persona. El anfitrión puede expulsar. Nada de texto libre en las salas.

Control parental `onlinePermission`: `all` (todo), `private-only` (solo salas con código), `off`.

## 6. Progresión y economía (lo que engancha)

- **Monedas** 🪙 (abundantes) y **gemas** 💎 (escasas). Sin dinero real. Constantes en `ECONOMY`.
- **XP y niveles** (`levelFromXp`, 100 niveles): cada nivel tiene su premio, distinto del anterior (avatar, marco, tema, título,
  comodines, cofre, monedas, gemas o planeta), y siempre monedas o gemas de acompañamiento. Una sola tabla, `shared/levels.js`,
  dice qué da cada nivel: el servidor paga con ella y el cliente la dibuja. Los premios crecen con el nivel (bolsas, gemas y
  comodines nunca valen menos que en el tramo anterior). Toda partida da la misma experiencia por acierto, también la del modo
  clase (10 XP por acierto y 20 por terminar): al subir de nivel, el premio principal se enseña en grande.
- **Camino de niveles** (`#/niveles`): el recorrido del 1 al 100 con el premio de cada nivel a la vista, lo conseguido, el nivel
  actual con su barra y lo que falta. Se entra desde la insignia de la barra superior, la tarjeta «Siguiente premio» de Inicio,
  el perfil, y la línea «Siguiente premio» al acabar una partida. Lo de nivel de la tienda y la colección lleva allí.
- **Rangos**: diez, de diez niveles cada uno (Cadete, Explorador, Piloto, Navegante, Capitán, Comandante, Almirante, Guardián,
  Supernova y Leyenda), cada uno con su insignia. La insignia sale junto al jugador allí donde se ven nombres de cuentas; los
  invitados no tienen, y en la pizarra del modo clase el profe las puede quitar («Qué se proyecta»). No hay ventajas de juego
  por nivel ni clasificaciones por nivel o rango. Contrato y decisiones: `docs/NIVELES.md`.
- **Al publicar una versión nueva**, una pestaña que se quedó abierta con la anterior ve «Hay una versión nueva del juego» y el
  botón «Recargar» al abrir una pantalla que aún no había visitado; al pulsarlo sigue en esa pantalla con el juego nuevo (sin
  perder la partida, la sala ni los premios sin ver). Las pantallas que ya tenía abiertas, una partida o una clase en marcha,
  siguen como estaban (`docs/CLIENT.md` §4.10 quater).
- **Días que ha venido**: cada día de juego en que alguien entra suma 1, a cualquier juego que venga. No baja nunca ni vuelve a
  empezar: en el cole se juega uno o dos días por semana, y contar días seguidos dejaba a casi todos en el primero. Se ve con un
  calendario; la llama es de los aciertos seguidos. De los días que ha venido salen el Planeta Sabor (7) y los logros de constancia.
- **Recompensa diaria** (`DAILY_LOGIN_REWARDS`): un calendario de 7 premios que avanza una casilla cada vez que se **recoge** uno, y
  después del 7 empieza otra vez. Uno por día como mucho. Si no se recoge, la próxima vez espera el mismo: sin cuentas atrás ni prisa.
- **Ruleta diaria**: 1 tirada gratis al día. Los 8 premios **cambian cada día** y son los mismos para todos: tres de monedas, dos comodines, una ayuda
  de crucigramas (si están encendidos; si no, otro comodín), gemas o cofre de madera, y el **premio estrella** (6 %, sector dorado), que va rotando: 300 o 400 monedas,
  Susurro, cofre de plata, 5 gemas o 3 comodines.
- **Misiones**: 3 diarias (rotan cada día por semilla usuario+fecha) y 3 semanales. Ejemplos: «Acierta 20
  preguntas», «Gana 1 batalla online», «Juega en 3 planetas distintos», «Consigue un combo de 5»,
  «Completa el reto diario», «Supera 2 niveles de campaña». Premio: monedas/XP/gemas. Completar las 3
  diarias da un cofre de madera. Si el profe apaga lo que una misión necesita, se cambia por otra que sí se pueda hacer.
- **Logros** (≥ 40, con icono y niveles bronce/plata/oro donde tenga sentido): aciertos totales, combos,
  respuestas rápidas, partidas perfectas, estrellas de campaña, jefes vencidos, planetas conseguidos,
  días que ha venido, victorias online, ligas, supervivencia, contrarreloj, repaso, coleccionismo... Deben
  existir, como mínimo, los ids referenciados en `shared/catalog.js` y en el manifiesto:
  `aciertos-500`, `rapido-50`, `combo-15`, `aventura-5-jefes`, `aventura-completa`, `planetas-10`, `racha-30-dias`.
- **Torneos** (`TOURNAMENT_PRIZES`, `docs/TORNEO.md` §11): lo de cada acierto, 40 monedas y 60 XP por terminar (tres veces al día) y 40 monedas más por ganar una copa (una al día con amigos, dos en clase).
  Sin trofeos de liga ni puntos semanales. Quien termina guarda una estampa en su vitrina, en el perfil; quien gana, además, su copa; y quien lleva el equipo que gana la Copa Galaxia, también esa. Ocho logros, y solo uno pide ganar.
- **Cofres** (`CHESTS`): madera (misiones, Camino de niveles), plata (300 monedas o recompensas), oro (15 gemas o
  día 7). Botín orientativo — madera: 40-120 monedas + 30 % un comodín; plata: 120-300 monedas + 1-2
  comodines + 15 % cosmético común/raro + 20 % 1-3 gemas; oro: 300-600 monedas + 2-3 comodines + 3-8
  gemas + 40 % cosmético raro/épico + 8 % legendario + 4 % un planeta de pago que no tengas.
  Los cosméticos repetidos se convierten en monedas. Aparte y al final, un emote que le falte: 4 %, 10 % y 25 %. Los cofres ganados se guardan y se abren con animación.
- **Tienda**: planetas, avatares, marcos, temas, comodines, cofres, emotes. Oferta del día (un artículo al −30 %,
  por semilla de fecha; nunca un emote). Todo comprable solo con moneda del juego.
- **Colección / personalización**: equipar avatar, marco, tema y título.
- **Emotes** (`shared/emotes.js`, contrato en `docs/EMOTES.md`): dibujos animados propios para mandar en las partidas en línea. Son 50: 9 los tiene todo el mundo y los demás se
  ganan jugando, terminando, aprendiendo o ayudando, salvo 4 de la tienda (monedas) y 1 de los cofres. Ninguno pide ganar a otra persona, ninguno caduca y lo ya hecho cuenta. Se sale con los 22 que
  están dibujados: los demás no se enseñan hasta que lo estén. Cada cual lleva 8 en su rueda. No dan ventaja, monedas ni logros.
- **Clasificaciones**: global por XP, semanal por puntos (se reinicia el lunes), trofeos (liga), reto diario,
  y «solo mis amigos». Siempre se muestra tu posición.
- **Amigos**: se añaden por apodo (solicitud → aceptar). Ver su perfil, nivel, liga; invitarlos a tu sala
  (les llega aviso en tiempo real si están conectados). Mensajes secretos dentro de un crucigrama: docs/CRUCIGRAMAS.md §12.
- **Estadísticas** personales: % de acierto por planeta y por dificultad, tiempo medio, mejores rachas,
  evolución de los últimos 14 días.
- Tope diario de monedas por partidas (`dailyGameCoinCap`) y aviso amable de descanso cada X minutos (configurable por los adultos).

## 7. API REST (resumen; el detalle exacto lo documenta el servidor en `docs/API.md`)

Convenciones: prefijo `/api`, JSON. Éxito: `200 { ...datos }`. Error: `4xx/5xx { "error": { "code": "snake_case", "message": "Texto en español apto para mostrar a un niño" } }`.
Códigos habituales: `unauthorized`, `forbidden`, `not_found`, `validation`, `rate_limited`, `not_enough_coins`,
`not_enough_gems`, `already_owned`, `locked`, `conflict`. Fechas en ISO 8601 UTC. «Día» = día UTC+1 (Europe/Madrid) calculado en servidor.

Áreas (cada una en su router):
- `auth`: registro (de alumno, o de profe con la contraseña de adultos), opciones del registro, login, logout, recuperar con código, comprobar disponibilidad de apodo.
- `me`: estado completo del jugador para la pantalla principal (perfil, monedas, gemas, nivel, equipado,
  días que ha venido, trofeos/liga, ajustes, avisos pendientes como recompensas sin reclamar). Cambiar ajustes, curso, contraseña.
- `packs`: planetas con estado para el usuario (owned/locked/progreso de desbloqueo/progreso de campaña).
- `shop`: catálogo con precios y oferta del día; comprar planeta/cosmético/comodín/cofre/guía/emote.
- `inventory`: cosméticos, comodines, cofres; equipar; abrir cofre.
- `emotes`: los que tiene, lo que lleva para los demás y su rueda.
- `daily`: estado y reclamación de la recompensa diaria; ruleta.
- `missions`, `achievements`: listar, reclamar.
- `games` (individual): crear partida, pedir/enviar respuesta, usar comodín, terminar/abandonar, resultado.
- `adventure`: mapa y progreso por planeta. `review`: nº de fallos pendientes. `stats`.
- `leaderboards`: por tipo y ámbito (global/amigos).
- `friends`: buscar, solicitar, aceptar/rechazar, eliminar, listar (con estado conectado).
- `profile/:username`: perfil público (nada sensible).
- `custom-packs`: paquetes de los profes: CRUD, importar/exportar JSON y CSV, precio y ponerlos en la tienda.
- `groups`: «Mis clases» (§9 bis): clases del profe, entrar con código, deberes, informes y seguimiento.
- `teacher`: «Panel del profe» (§5): encender y apagar planetas, modos, dificultades, emotes y paquetes de la tienda; monedas de premio (§9 bis).
- `adults`: contraseña de adultos de la instalación (entrar y cambiarla), permisos online, cuenta de profe, tiempo de aviso, nuevo código de recuperación, borrar cuenta, exportar datos, pestaña «Cuentas» (listar y borrar cuentas de alumno, ponerles una contraseña nueva, volver a ver las puestas ahí, imprimir tarjetas de acceso y crear las de toda una clase), copia de seguridad de todo el juego (solo profes).
- `admin` (solo `ADMIN_USERS`): estadísticas básicas. `GET /healthz` sin autenticación.

Toda acción que otorgue recompensas devuelve un objeto **`rewards`** uniforme para que el cliente lo anime:
`{ coins, gems, xp, levelUps: [{level, rewards}], powerups: {id: n}, chests: [id], items: [{kind,id}], packs: [id], achievements: [{id,name,icon,tier}], missions: [{id,...}] }` (claves ausentes = 0/vacío), y `guides` y `emotes` solo cuando los hay.

## 8. WebSocket (`/ws`)

Mensajes JSON `{ "t": "<tipo>", ...}`. El servidor es la autoridad y envía instantáneas de estado de sala
completas cuando cambia algo relevante (más simple y robusto que parches). Límites: tamaño de mensaje,
frecuencia por conexión, ping/pong con cierre de conexiones muertas. El protocolo exacto (tipos y campos
de cliente→servidor y servidor→cliente) lo define y documenta el servidor en `docs/API.md §WebSocket`.
Debe cubrir: hola/estado de sesión, presencia de amigos e invitaciones, emparejamiento (entrar/salir de
cola; solo entre personas, sin bots, con la hora de inicio cuando ya hay 2 o más: decisión del dueño), crear/unirse/salir de sala, configurar, listo, empezar, responder, usar comodín, emote/frase, no ver los de alguien,
expulsar, siguiente (clase), reconexión con reanudación de estado, errores con código.
La hora límite de cada pregunta se envía como duración + marca de tiempo del servidor, y el cliente
corrige el desfase de reloj (mensaje de sincronización).

## 9. Paquetes de profe

**Solo las cuentas de profe crean paquetes** (decisión del dueño): hasta 20 con hasta 200 preguntas cada uno (mismas
limitaciones de formato que los oficiales, filtro de palabras). Editor en el cliente, importar/exportar JSON y CSV. Reglas completas en
`docs/CONTROL.md` §1.3.
- **En la tienda**: con 10 preguntas o más, el profe le pone precio en monedas (0 = gratis, máximo 5000) y lo activa. Los alumnos lo compran una
  vez y lo juegan en Partida rápida, Contrarreloj, Supervivencia, Repaso y salas privadas, y en la Escalera estelar si hay 15 preguntas
  de cuatro opciones entre lo elegido (`docs/ESCALERA.md` §4.3). Apagado, ni se ve ni se juega; vuelve al encenderlo.
- Su autor lo usa siempre (clase, deberes y sus partidas); los demás profes, si está encendido, sin comprarlo y sin poder editarlo.
- No es un planeta: sin Campaña, ni Batalla rápida, ni reto diario, ni cofres, ni logros de planetas. Sí cuenta en las respuestas del alumno.
- Al borrarlo (o al borrar la cuenta de su autor) se devuelve a cada alumno lo que pagó.
- Los alumnos que tuvieran paquetes de antes los conservan para verlos, descargarlos o borrarlos.

## 9 bis. Mis clases (grupos, deberes y seguimiento)

Contrato completo en `docs/CLASES.md`; API en `docs/API.md` §21. Es distinto del «modo clase» (la partida en directo de §5).
- Una **cuenta de profe** crea clases permanentes (hasta 12, de 60 alumnos) con un **código de 6 caracteres**. El alumno entra con el
  código, viendo antes qué clase es y qué verá el profe, y se puede salir cuando quiera. No ve los resultados de sus compañeros; en el clan (CLAN.md), su apodo y su avatar.
- **Deberes**: preguntas fijadas al mandarlos (las mismas para todos, en distinto orden), de cualquiera de los planetas o de los
  paquetes de profe, con fecha de entrega. Se hacen sin tiempo, se pueden dejar a medias sin perder nada y, si el profe lo permite,
  repetir: cuenta la mejor nota. Premio normal por acierto y un extra al terminar, solo en el primer intento y dentro del tope diario.
- **Seguimiento**: qué temas lleva mejor y peor la clase y cada alumno, solo desde el día en que entró. CSV para la hoja de cálculo.
- **Monedas de premio**: el profe da de 5 a 500 monedas a uno, varios o todos sus alumnos, con un motivo de una lista cerrada; hasta 1000 por
  alumno y día entre todos los profes (`docs/CONTROL.md` §1.4).
- **Datos**: el profe ve el apodo, lo que juega y los deberes de sus alumnos, mientras estén en la clase. El «nombre en clase» (opcional,
  sin apellidos) lo escribe el profe y solo lo ve él. Borrar cualquiera de las dos cuentas borra lo suyo.

## 10. Zona de adultos

Acceso con la **contraseña de adultos de la instalación** (decisión del dueño): una sola para todo el
servidor, de 8 a 64 caracteres, que abre la zona **desde cualquier cuenta** (sesión de adulto de 10 minutos).
Su valor inicial lo pone quien gestiona el servidor en `ADULT_PASSWORD` (un secreto que nunca va en el código;
con otro largo el servidor no arranca y lo explica sin repetir el valor); se guarda cifrada (scrypt) en la base,
la variable no pisa una cambiada desde la zona (si nadie la cambió allí, otra `ADULT_PASSWORD` la sustituye al
reiniciar) y se cambia desde la propia zona («Cambiar la contraseña de adultos»: la
actual y la nueva dos veces; cierra las demás sesiones de adulto). Si se olvida, `tools/reset-adult-password.mjs`
vuelve a poner la de la variable. Límites de fallos por cuenta, por IP y globales, contados antes de comprobar;
las cuentas de profe solo tienen el de su cuenta, para que los fallos de un niño no dejen fuera al profe (AULA §2).
Sin `ADULT_PASSWORD` ni contraseña guardada, la zona enseña «Falta configurar la contraseña de adultos en el
servidor» con la explicación para quien lo gestiona, y no se pueden crear cuentas de profe al registrarse.
No hay puerta aritmética, ni PIN, ni restablecimiento con el código de recuperación del niño (decisión del dueño).
Permite: permisos de juego online, **cuenta de profe** (decisión del dueño: activarla o desactivarla en cuentas
que ya existen; también se crea al registrarse con la contraseña de adultos, §4; solo con ella se crean clases
del modo clase, §5, y en ellas se pueden usar todos los planetas del juego; nunca se cambia desde los ajustes del
jugador ni desde nada accesible al niño; al desactivarla se conservan los informes de clase), aviso de descanso
(minutos), ver estadísticas de aprendizaje, generar un nuevo código de recuperación, cambiar contraseña,
exportar los datos (incluye si es cuenta de profe), borrar la cuenta. Pestaña **«Cuentas»** (decisión del
dueño): lista de todas las cuentas de alumno de la instalación (no las de profe) con avatar, apodo, curso,
nivel, fecha de alta y última partida, con buscador, filtro por curso, orden y páginas; selección múltiple y
«Borrar» con confirmación seria (cuántas y cuáles, y escribir BORRAR), con el mismo borrado
completo de cuenta (todas las tablas, sesiones y WebSockets); usuario y contraseña de cada alumno (visible solo la que puso un adulto),
filtro por clase del profe y tarjetas de acceso para imprimir; nunca cuentas de profe ni la propia; al log solo
va cuántas se borran. **«Copia de seguridad»** (docs/AULA.md §1), solo para cuentas de profe: descarga la base entera, sin sesiones y
comprobada, volviendo a pedir la contraseña de adultos; se restaura desde el servidor con `tools/restore-db.mjs`, nunca desde la web. Página de privacidad clara: qué se guarda (apodo, progreso) y qué no (ningún dato
personal).

## 11. Cliente

- SPA con rutas por hash (`#/...`), vistas como módulos ES que exportan una función de montaje y devuelven limpieza.
- Dirección de arte: **aventura espacial luminosa y simpática**. Fondo de espacio profundo animado
  (estrellas con parallax, nebulosas según el tema equipado), planetas dibujados en SVG a partir de
  `colors` + `style` del manifiesto, mascota **Lumi** (alienígena luminoso, SVG animado: reposo, alegría,
  ánimo, pensar, celebrar). Botones grandes con relieve y pulsación, tipografías redondeadas
  (Fredoka para títulos, Nunito para texto; autoalojadas en `public/fonts`, sin CDNs), iconografía
  propia en SVG + emoji. Respuestas con color **y** forma (▲ ◆ ● ■).
- Sonido 100 % sintetizado con WebAudio (sin archivos): efectos (clic, acierto, fallo, tic-tac, combo,
  moneda, subida de nivel, cofre, victoria) y música generativa en bucle (menú, partida, jefe). Volúmenes
  separados y silencio; el audio arranca tras la primera interacción.
- Efectos: confeti y partículas en canvas, números que suben, monedas que vuelan al contador, sacudida suave al fallar,
  transiciones entre pantallas. Respeta `prefers-reduced-motion` y el ajuste «Reducir movimiento».
- Rendimiento: 60 fps en un portátil escolar modesto; sin librerías pesadas.
- Diseño adaptable: escritorio (principal), tablet y móvil. Pantalla del modo clase pensada para proyector.
- PWA instalable (manifest + service worker con estrategia *network-first*; nunca debe servir una versión vieja rota).

Pantallas: portada, registro (con elección de avatar y curso + código de recuperación), entrar, recuperar,
inicio (hub), elegir modo, preparar partida (planetas + dificultad), partida, resultados, mapa de campaña,
planeta (sus 10 niveles), Camino de niveles, reto diario, repaso, online (hub), cola de emparejamiento, sala (espera +
partida + resultados), clase-profesor, unirse con código (también invitados), tienda, colección, cofres,
ruleta, recompensa diaria, misiones, logros, clasificaciones, amigos, perfil, estadísticas, ajustes,
mis paquetes (editor), zona de adultos, ayuda/cómo se juega, tutorial de primera vez.

## 12. Despliegue

Un solo proceso Node + un archivo SQLite en un volumen persistente. `PORT` y `DATA_DIR` por entorno.
Se entrega Dockerfile, docker-compose, y guías para Render/Railway/Fly.io/VPS en `docs/DEPLOY.md`.
Detrás de proxy: `trust proxy` configurable; WebSocket en la misma URL/puerto.
