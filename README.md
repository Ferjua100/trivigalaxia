# TriviGalaxia

**Trivial educativo online para niños de primaria (6 a 12 años).** Cada asignatura es un planeta:
se viaja por la galaxia contestando preguntas de Matemáticas, Lengua, Naturaleza, Inglés, Historia,
el espacio, los dinosaurios... y se ganan monedas, estrellas, cofres y logros por el camino.

- **Para jugar solo**: partida rápida, contrarreloj, supervivencia, campaña por niveles con jefes,
  reto diario y repaso de las preguntas falladas.
- **Para jugar con otros**: batallas rápidas online, salas privadas con código para la familia y los
  amigos, y **modo clase** para que el profe lance una partida a toda el aula.
- **22 planetas** con 90 preguntas cada uno (30 por dificultad), todas con una explicación que se
  enseña al contestar: fallar también enseña.
- **Paquetes propios**: familias y profes pueden escribir sus preguntas (o importarlas de una hoja
  de cálculo) y jugarlas en salas privadas y en clase.
- **Seguro para menores**: sin correo electrónico ni datos personales, sin chat libre, sin
  publicidad, sin dinero real y sin enlaces externos. Con zona de adultos protegida por PIN para
  decidir si se puede jugar online, poner avisos de descanso, ver el progreso, descargar los datos
  o borrar la cuenta.
- **Funciona en cualquier navegador moderno** (ordenador, tableta o móvil) sin instalar nada. Un
  solo programa y un solo archivo de datos: se puede usar en la red de un colegio sin internet.

## Capturas

> _Pendiente: aquí irán las capturas de pantalla del juego (mapa de la galaxia, una pregunta, la
> tienda y el modo clase)._
>
> <!-- ![Mapa de la galaxia](docs/img/galaxia.png) -->
> <!-- ![Una pregunta](docs/img/pregunta.png) -->
> <!-- ![Modo clase](docs/img/clase.png) -->

## Arrancar en local en 3 comandos

Hace falta [Node.js](https://nodejs.org) 22 o superior. Dentro de la carpeta del proyecto:

```bash
npm install
npm start
# y abre http://localhost:3000 en el navegador
```

No hay que configurar nada: los datos se guardan en `./data/trivigalaxia.db`. Durante el desarrollo,
`npm run dev` reinicia el servidor al guardar cambios. Las opciones (puerto, carpeta de datos,
administradores...) están explicadas en [`.env.example`](.env.example).

**Para ponerlo en internet o en la red de un colegio**, sigue la guía paso a paso (pensada para
quien no es programador): **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Cómo está hecho

Node.js con Express y WebSocket (`ws`), base de datos SQLite (`better-sqlite3`) y un cliente web sin
paso de compilación (HTML, CSS y módulos ES tal cual). Sin frameworks y sin servicios externos.
El servidor es la autoridad: el navegador nunca recibe la respuesta correcta antes de contestar, y
puntos, monedas y tiempos se calculan en el servidor.

```
server/
  index.js          arranque (HTTP + WebSocket); createServer() para los tests
  config.js         configuración por variables de entorno
  db/               conexión SQLite y migraciones
  auth/             contraseñas (scrypt), sesiones, middleware
  lib/              errores, validación, límites de frecuencia, fechas, filtro de palabras...
  services/         lógica del juego, una responsabilidad por archivo
  routes/           rutas de la API REST (se montan en /api)
  realtime/         WebSocket: salas, emparejamiento, bots, modo clase
  data/             misiones, logros, botín de los cofres, nombres de bots
shared/             constantes y catálogo que comparten servidor y cliente (servidos en /shared)
content/            packs.manifest.json + packs/<id>.json: los planetas de preguntas
public/             el cliente: index.html, css/, js/, fuentes, iconos, service worker
tools/              validador de planetas, copias de seguridad, restablecer contraseñas, estadísticas
tests/              unit/, integration/ y utilidades de test
docs/               la documentación
Dockerfile, docker-compose.yml, render.yaml, fly.toml, railway.json, Procfile   despliegue
```

Documentación:

| Documento | Contenido |
|---|---|
| [docs/SPEC.md](docs/SPEC.md) | especificación del juego: la fuente de verdad |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | cómo está organizado el servidor y cómo ampliarlo |
| [docs/API.md](docs/API.md) | la API REST y el protocolo WebSocket, con ejemplos reales |
| [docs/CLIENT.md](docs/CLIENT.md) | cómo está organizado el cliente web |
| [docs/DEPLOY.md](docs/DEPLOY.md) | puesta en marcha, copias de seguridad y mantenimiento |

## Tests

```bash
npm test                    # todo (unitarios + integración)
npm run test:unit           # solo unitarios
npm run test:integration    # solo integración
node --test tests/integration/ext-adults.test.js    # un archivo concreto
```

Se usa el ejecutor de tests de Node (`node:test`), sin dependencias extra. Cada test de integración
arranca su propio servidor en un puerto libre con una base de datos temporal y planetas de prueba
(`tests/helpers.js`, `tests/fixtures/`), así que no tocan los datos reales ni dependen del contenido.

## Herramientas

| Comando | Para qué |
|---|---|
| `npm run validate:packs` | comprobar los planetas de preguntas (`node tools/validate-packs.mjs [id ...]`) |
| `node tools/backup-db.mjs` | copia de seguridad de la base de datos, también con el juego encendido |
| `node tools/reset-password.mjs <apodo>` | poner una contraseña nueva a una cuenta |
| `node tools/stats.mjs` | resumen de uso del servidor |

Los detalles están en [docs/DEPLOY.md](docs/DEPLOY.md#9-mantenimiento).

## Cómo añadir un planeta de preguntas nuevo

Un planeta son dos cosas: un **archivo de preguntas** y una **entrada en el manifiesto**. No hay que
tocar código.

> Si solo quieres preguntas para tu clase o tu familia, no hace falta nada de esto: dentro del juego,
> en «Mis paquetes», se pueden crear paquetes propios e importarlos desde un CSV.

### 1. El archivo de preguntas: `content/packs/<id>.json`

El `id` va en minúsculas, sin espacios ni tildes (por ejemplo `volcanes`).

```json
{ "id": "volcanes", "questions": [
  { "id": "volcanes-1-001", "d": 1, "t": "multiple", "q": "¿Qué sale de un volcán en erupción?", "o": ["Lava", "Nieve", "Arena", "Agua dulce"], "a": 0, "x": "La lava es roca fundida que sale del interior de la Tierra a más de 700 grados." },
  { "id": "volcanes-1-002", "d": 1, "t": "truefalse", "q": "El Teide es un volcán.", "a": true, "x": "Está en Tenerife y es el pico más alto de España: 3715 metros." }
] }
```

| Campo | Qué es |
|---|---|
| `id` | `<id del planeta>-<dificultad>-<número de 3 cifras>`, sin repetir |
| `d` | dificultad: `1` fácil, `2` media, `3` difícil |
| `t` | `"multiple"` (cuatro opciones) o `"truefalse"` (verdadero o falso) |
| `q` | la pregunta, como mucho 150 caracteres |
| `o` | solo en `multiple`: exactamente 4 opciones distintas, de 42 caracteres como mucho |
| `a` | en `multiple`, la posición de la correcta dentro de `o`, contando desde 0 (`0`–`3`); en `truefalse`, `true` o `false` |
| `x` | explicación breve y curiosa que se enseña tras contestar, como mucho 180 caracteres |

Reglas que comprueba el validador:

- **90 preguntas**: exactamente 30 de cada dificultad.
- De cada 30, **entre 4 y 8** son de verdadero o falso, mezclando verdaderas y falsas.
- Sin preguntas repetidas, sin opciones repetidas y sin «todas las anteriores» o «ninguna de las
  anteriores» (el juego baraja las opciones cada vez).
- Todas llevan explicación.

Y, aunque el validador no pueda comprobarlo: datos correctos y contrastados, lenguaje claro para la
edad, una sola respuesta indiscutible y nada que pueda asustar u ofender a un niño.

### 2. La entrada en `content/packs.manifest.json`

Añade un elemento a la lista `packs`:

```json
{ "id": "volcanes", "order": 23, "name": "Planeta Magmar", "subject": "Volcanes y terremotos",
  "description": "Volcanes, lava, terremotos y el interior de la Tierra.",
  "emoji": "🌋", "colors": ["#FF6B35", "#9D0208", "#FFBA08"], "style": "lava",
  "unlock": { "type": "coins", "price": 800 } }
```

| Campo | Qué es |
|---|---|
| `order` | posición en la galaxia (número siguiente al último) |
| `name`, `subject`, `description`, `emoji` | lo que ve el jugador |
| `colors` | tres colores `#RRGGBB` con los que se dibuja el planeta |
| `style` | textura del planeta: `rings`, `stripes`, `continents`, `spots`, `gas`, `craters`, `crystals`, `lava` o `ice` |
| `unlock` | cómo se consigue (tabla siguiente) |

| `unlock` | Cómo se consigue |
|---|---|
| `{ "type": "free" }` | disponible desde el principio |
| `{ "type": "coins", "price": 800 }` | se compra con monedas |
| `{ "type": "gems", "price": 40 }` | se compra con gemas |
| `{ "type": "level", "value": 8 }` | al llegar a ese nivel |
| `{ "type": "stars", "value": 60 }` | al reunir esas estrellas de Campaña |
| `{ "type": "streak", "value": 7 }` | al entrar esos días seguidos |
| `{ "type": "achievement", "value": "<id del logro>" }` | al conseguir ese logro |

### 3. Validar y probar

```bash
node tools/validate-packs.mjs volcanes     # o sin id, para validarlos todos
npm start
```

El validador dice qué pregunta falla y por qué. El servidor carga los planetas al arrancar: si uno
falta o tiene errores, **se omite con un aviso** en el registro y el juego funciona con los demás,
así que mira el mensaje de arranque («planetas cargados: ...») para confirmar que el nuevo está.

## Licencia

**Pendiente de decidir por el propietario del proyecto.** Hasta que se añada un archivo `LICENSE`,
todos los derechos quedan reservados: no se concede permiso para copiar, modificar ni distribuir
este código o su contenido.

Las tipografías Fredoka y Nunito incluidas en `public/fonts/` se distribuyen bajo la licencia SIL
Open Font License 1.1.
