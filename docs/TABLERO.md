# El Gran Viaje (modo de tablero, online)

Contrato del modo. Lo marcado como «decisión del dueño» no se cambia sin preguntarle.

## 1. Qué ha pedido el dueño

«Me gustaría un tablero como el Trivial Pursuit y que tirando un dado se vayan moviendo, salga cada uno con su icono…». Vio una
maqueta sencilla (dos órbitas, seis estaciones, fichas con avatar, dado, pasaporte de emblemas) y dijo: **«Sí, pero mejóralo
mucho con mejores diseños de imágenes, del tablero, y que esté muy chulo»**. Es decir: las reglas valen; **el aspecto tiene
que subir muchísimo**. Tiene que ser lo más bonito del juego.

Se construye **después** de la Escalera estelar. Lo que se hace ya es **el arte y el diseño visual** (§3), que no depende de nada.

**Es un tablero propio de TriviGalaxia.** Se juega como un trivial de mesa con dado, fichas y categorías, pero **no copia** el
tablero de ningún juego comercial: nada de una rueda con radios, ni «quesitos» o porciones que se encajan en la ficha, ni sus
seis colores de categoría, ni su nombre o tipografía.

## 2. Reglas (decisiones del dueño)

- **Nombre provisional**: «El Gran Viaje». Id interno: `board`.
- Cada jugador mueve **su ficha, que es su avatar del juego**, por un tablero de la galaxia.
- **Tira el dado** (de 6 caras) y se iluminan las casillas a las que puede ir; elige una.
- **Cada casilla es de un planeta** y hace una pregunta suya. En las **estaciones** (una por planeta de la partida), si aciertas,
  ganas el **emblema** de ese planeta, que se guarda en tu **pasaporte**.
- **Gana** quien reúne los emblemas y llega a la **Gran Estrella**, en el centro, donde contesta la pregunta final.
- **Casillas especiales**: cometa (tiras otra vez), agujero de gusano (atajo entre zonas del tablero), Lumi (eliges el planeta).
- **Nadie espera sin hacer nada**: mientras uno juega su turno, los demás contestan la misma pregunta en su pantalla y suman un
  poco.
- **Cada uno recibe preguntas de su curso.**
- **Partidas a 3, 4 o 6 emblemas** (unos 15, 25 o 40 minutos). Los planetas los elige quien crea la sala, entre los que hay.
- **Dónde**: salas privadas (2-6), en clase por mesas (cada mesa, una ficha en la pizarra) y en un solo ordenador pasándose el
  turno.
- Sin bots, sin chat, premios de partida online, interruptor del profe, y sobrevive a una actualización como las demás salas.

La forma exacta del tablero (cuántas casillas, cuántas órbitas o caminos, dónde van los atajos) **no** está decidida: la maqueta
era un boceto. El diseño puede cambiarla si queda más bonito y se juega mejor, respetando lo de arriba.

## 3. El arte (lo que se hace ahora)

Objetivo: que un niño vea el tablero y diga «¡hala!». Todo el arte del juego es **SVG dibujado por código** (`public/js/art/`):
planetas (`planetEl`, con nueve estilos y cara), avatares (`avatarEl`), Lumi (`createMascot`, `lumiEl`), cohetes, cofres, iconos.
El tablero se dibuja igual y **usa esas piezas de verdad** (los planetas de las estaciones son los planetas del juego; las fichas
llevan el avatar real del jugador).

Qué hay que diseñar:
- **El tablero**: fondo (nebulosas, estrellas, profundidad), el camino y sus casillas, las estaciones de cada planeta, los
  atajos, la Gran Estrella. Con vida: cosas que se mueven despacio. Tiene que valer para 3, 4 o 6 planetas cualesquiera de los 24.
- **Las fichas**: el avatar del jugador montado en algo (una nave, una cápsula, una peana…), distinguibles a golpe de vista
  entre 6 jugadores, también cuando dos comparten casilla y en una pizarra vista desde el fondo del aula.
- **El dado**: grande, con su tirada animada y el resultado clarísimo.
- **Los emblemas y el pasaporte**: uno por planeta, que dé gusto coleccionar; el momento de ganar uno.
- **Las casillas especiales** y sus efectos (cometa, agujero de gusano, Lumi).
- **Los momentos**: tirar, moverse casilla a casilla, aterrizar, ganar un emblema, usar un atajo, llegar a la Gran Estrella, ganar.
- **La pantalla entera**: tablero, de quién es el turno, pasaportes de todos, y cómo se pasa a la pregunta y se vuelve.

Condiciones:
- Se lee bien en **1366×768** (portátil del colegio), **1920×1080** (pizarra, desde lejos), **820×1180** (tableta) y **390×844**
  (móvil: el tablero no puede quedar minúsculo; se puede seguir a la ficha, hacer zum o cambiar la disposición).
- No depende solo del color: cada planeta se reconoce por su dibujo. Vale con «menos movimiento» y con alto contraste.
- Rinde en ordenadores viejos: animaciones con transform y opacity, sin filtros caros a pantalla completa, sin cientos de nodos
  animándose a la vez.
- Coherente con el resto del juego (colores, tipografías Fredoka y Nunito, botones), y a la vez lo más vistoso que tiene.

## 4. El arte, hecho

El arte del modo está dibujado, jugado y revisado. Vive en tres archivos nuevos y no toca nada del juego publicado:

| Archivo | Qué es |
|---|---|
| `public/js/art/tablero.js` | Todo el arte y sus movimientos (un módulo ES, sin dependencias fuera de `public/js/art/`). |
| `public/css/tablero.css` | Estilos y animaciones (clases `tb-*`) y la pantalla en sus cinco tamaños. |
| `public/dev/tablero.html` + `public/dev/tablero.js` | Demo jugable sin servidor: el «pegamento» de una partida de prueba. Sirve de guion para la vista real. |

Se ve con `node tools/dev-static.mjs 5080` en `/dev/tablero.html`. Parámetros: `?planetas=3|4|6`, `?jugadores=2..6`,
`?estado=inicio|mitad|final`, `?ids=mates,lengua,…`, `?demo=dado|mover|pregunta|emblema|atajo|cometa|lumi|puerta|victoria`,
`?nombres=…`, `?limpio=1`, `?contraste=1`, `?calma=1`, `?grande=1`.

### 4.1 Qué exporta el módulo

**Geometría (funciones puras, sin DOM: el mapa como datos).** El día del motor se mudan a `shared/` para que mande el servidor.

- `boardLayout({ vertical, planets })` → casillas (`cells`), sendero, pasarelas, puertas y sitio de sus carteles. Apaisado
  1500×1080 o de pie 1040×1500 (el mismo mapa transpuesto). 32 casillas de sendero, 2 pasarelas de 5 y la Gran Estrella.
- `tripPacks(packs)` → los planetas de **una partida**, listos para dibujar: tres colores asegurados y una **silueta de sello
  distinta para cada uno** (`seal`). Hay que usar siempre esta lista (o `spec.packs`) en tablero, pasaportes y ceremonias.
- `boardSpec(layout, packs)` → reparte estaciones, planetas y casillas especiales para 3, 4 o 6 planetas cualesquiera, y decide
  dónde va la cinta con el nombre de cada estación (el sitio que menos pisa casillas, cintas y bordes).
- `reachable(spec, from, steps, { canEnterArms })` → `[{ id, path }]`: a dónde se llega con el dado.
- `cellName(cell)`, `shortName(pack)`, `tagName(player)` y las constantes `START_ID`, `STAR_ID`, `GATE_TOP`, `GATE_BOTTOM`,
  `LOOP_N`, `ARM_N`, `CELL_R`, `PAD_R`, `ARM_R`, `WORM_COLORS`, `WORM_NAMES`, `SEAL_NAMES`, `PLAYER_STYLES`.

**Piezas.**

- `boardEl(spec)` → el tablero (un `<div>` con tres lienzos SVG) y sus métodos:
  `setTokens(players)`, `setTurn(i)`, `setLit(from, options, onPick)`, `setHot(id)`, `clearLit()`, `setDice(n|null)`, `roll(n)`,
  `move(i, path)`, `warp(i)`, `comet(i)`, `setGates(open)`, `setLiveStation(packId)`, `starArrive(i)`, `burst(cellId)`,
  `pointOf(cellId)`, `pause(on)`, `place()`, `destroy()` y el aviso `onRoll` (pulsar el dado del mapa).
- `tokenEl(player)` / `tokenNodes`, `diceEl()` / `diceNodes`, `emblemEl(pack, { earned, ribbons })` / `emblemNodes`,
  `passportEl(player, packs, { compact })` (con `refresh()`, `setTurn()`, `slotOf()`, `stamp()`), `cellIconEl(kind, …)`,
  `greatStarEl()`, `shapeEl(player)`, `shapeMark()`, `hintNodes()`.

**Momentos (capas HTML).** `questionIntro`, `emblemCeremony`, `planetChooser`, `victoryCeremony`, `boardBanner`;
`modalLayer(host, capa)` (deja inerte lo de debajo, pone `aria-modal` y lleva y devuelve el foco);
`boardCamera(stage, board)` (cámara del móvil) y `releaseSheet()` (limpieza al salir).

### 4.2 Cómo se usa

```js
import { boardLayout, boardSpec, boardEl, boardCamera, passportEl, reachable, releaseSheet } from '/js/art/tablero.js';

const spec = boardSpec(boardLayout({ vertical: esMovil, planets: packs.length }), packs);   // packs: 3, 4 o 6 del manifiesto
const board = boardEl(spec);
mapa.replaceChildren(board);                       // mapa: una caja con el ancho que se quiera; el tablero guarda su proporción
board.setTokens(players).setTurn(0);               // players: [{ name, avatar, color, shape, cell, emblems, points }]
const pases = players.map((p) => passportEl(p, spec.packs));

board.setDice(null);                               // el dado espera; board.onRoll avisa si lo pulsan en el mapa
await board.roll(4);                               // tirada y número gigante
const opciones = reachable(spec, players[0].cell, 4, { canEnterArms: tieneTodos });
board.setLit(players[0].cell, opciones, (id) => elegir(id));    // apaga el mapa, ilumina los destinos y les pone letra (A, B…)
board.clearLit(); await board.move(0, opciones[0].path);         // casilla a casilla
// …pregunta, emblemCeremony(), passport.stamp(), setGates(), victoryCeremony()…

camara.destroy(); board.destroy(); releaseSheet(); // al salir: no queda ni un oyente, temporizador o nodo
```

`public/dev/tablero.js` es ese guion completo (turnos, botones de destino, pregunta con las tarjetas reales, cámara, hoja de
pasaportes y desmontaje). El tablero **lee y escribe** `player.cell`; lo demás del jugador solo lo lee.

### 4.3 Decisiones visuales y por qué

- **Un mapa, no una rueda.** Sendero ondulado con cuatro salientes y cuatro entrantes donde se asoman los planetas, dos
  pasarelas doradas en espiral hasta la Gran Estrella, remolinos, cometas y casillas de Lumi. Nada de radios, porciones ni
  colores de ningún juego de mesa: los emblemas son **sellos en una libreta**.
- **Tres lienzos apilados.** El *fijo* (cielo, sendero, casillas) se pinta una vez y no se anima nunca; el *vivo* lleva lo poco
  que se mueve; el de *juego*, las pistas, el dado, las fichas, sus etiquetas, las cintas de los planetas y los efectos. Por eso
  el «hundirse» de una casilla es una sombra en el lienzo de juego y no un movimiento del fijo. En reposo: unas 30 animaciones
  (solo `transform` y `opacity`, ningún filtro) y unas 60 capas en 1366×768.
- **Se reconoce sin color.** Cada jugador tiene color **y** forma (estrella, triángulo, círculo, rombo, cuadrado, luna). Cada
  planeta de la partida tiene **su silueta de sello** (flor, sol, escudo, nube, trébol, gema, engranaje, llama, copo o sello de
  correos): la de su estilo si está libre y, si no, la siguiente. Esa silueta es el borde de su emblema, el hueco del pasaporte,
  la ventana de sus casillas y la marca dorada de su cinta. Comprobado en gris con cuatro planetas de rayas.
- **Elegir destino se ve desde el fondo del aula.** Al tirar, el mapa se apaga bajo un velo con un foco en cada destino; cada
  uno lleva halo dorado, aro blanco grueso y una chapa con su letra (A, B, C) colocada en el lado que menos tapa. Los botones del
  panel llevan la misma letra; si dos destinos se llaman igual, cada uno dice hacia qué estación va. Las fichas que no juegan se
  atenúan y, si comparten casilla con la que juega, se recogen detrás de ella.
- **De quién es el turno, en el mapa.** La ficha que juega crece, pasa delante y se enciende su peana con un haz de luz de su
  color (no una flecha amarilla, que es la señal de destino). En el pasaporte, borde dorado y etiqueta «Le toca».
- **El dado se lee.** Al caer sale el número gigante un instante y se recoge en una medalla; en la tarjeta de turno queda una
  ficha con el número, del color del jugador, **en el mismo sitio donde estaba el botón de tirar**. Los destinos salen debajo y
  tardan medio segundo en aceptar el toque: un niño impaciente no elige sin querer.
- **Fichas y nombres no se pisan.** Las etiquetas van en una capa propia: cada una prueba ocho sitios y se queda con el que
  menos tapa fichas, otras etiquetas, carteles de puerta y cintas. Los nombres largos se cortan a 10 letras con «…» y el ancho
  se mide con la fuente ya cargada. Las cintas de los planetas van por encima de las fichas.
- **Puertas doradas.** Cerradas: reja y cartel con candado y número de emblemas, fuera del camino. Abiertas: hojas abatidas,
  umbral de luz que late, galones, las pasarelas iluminadas y un cartel «¡Entra!».
- **La tarjeta de turno no cambia de alto** entre fases (alto fijo, y una ficha de estado donde no hay nada que elegir): los
  pasaportes y el mapa no saltan.
- **Cinco disposiciones.** Ordenador y pizarra (mapa y columna); tableta de pie (mapa arriba); móvil de pie (mapa transpuesto
  con cámara); pantallas anchas y bajas (dos columnas compactas) y móvil apaisado (lo mismo, con cámara). La cámara calcula el
  zum para que una casilla mida al menos 46 px, encuadra a la vez la ficha y todos sus destinos, se arrastra, se pellizca y
  ofrece un botón «Mi ficha» si la ficha queda fuera de la vista. En móviles bajos los pasaportes son chapas y al tocarlas se
  abre la hoja con todos enteros.
- **La pregunta nunca atrapa.** La columna se desplaza si no cabe y el botón de seguir va pegado abajo; en pantallas bajas se
  pliegan las respuestas que ya no hacen falta. Las capas (pregunta, emblema, Lumi, victoria, ayuda) son modales de verdad.
- **Accesibilidad.** «Texto grande» agranda todo el tablero; ningún texto baja de 11 px ni ningún botón de 44 px; «menos
  movimiento» deja 0 animaciones; alto contraste quita la decoración y engorda aros y bordes; se juega entero con el teclado y
  el lector de pantalla anuncia «Opción A: ir a Estación Cronos (4 pasos)».
- **Robusto.** Planetas sin colores o sin nombre, estilos desconocidos, jugadores sin nombre o con nombres de 16 letras anchas
  no rompen nada. En 240 tableros de prueba (3, 4 y 6 planetas al azar, apaisado y de pie) ninguna cinta pisa una casilla ni
  otra cinta, ningún cartel cae sobre el camino y ninguna partida repite silueta.

### 4.4 Lo que queda para cuando se construya el motor online

- **Mudar la geometría a `shared/`** (`boardLayout`, `boardSpec`, `tripPacks`, `reachable`, `cellName` y sus constantes) para
  que el servidor sea quien diga a dónde se puede ir; el arte seguirá importándola de ahí. Hoy son funciones puras sin DOM.
- **La vista real** (`public/js/views/`, id `board`) con el guion de `public/dev/tablero.js`: salas, turnos por red, que los
  demás contesten a la vez en su pantalla, preguntas de cada curso, premios, interruptor del profe y reconexión. La vista debe
  llamar a `destroy()` y `releaseSheet()` al salir, como hace la demo.
- **Duración.** En las partidas de prueba, llegar a 6 emblemas llevó muchos más turnos de los que caben en 40 minutos. Hay que
  medirlo con el motor y, si se confirma, acortar el camino entre estaciones (`GAPS` en `boardLayout`) o dar más juego a
  cometas, remolinos y Lumi. El arte no cambia: las casillas se recolocan solas.
- **Planetas sin banco de preguntas de texto** (hoy, Banderas): no ofrecerlos al crear la sala o darles su formato de imagen.
- **Varios mapas** (docs/TABLERO-MAPAS.md): este es el mapa estelar. Fichas, dado, emblemas, pasaporte, cámara y ceremonias
  ya son comunes; un mapa nuevo solo tiene que dar otro `boardLayout` y otro fondo.
- **Sonidos propios** del modo (la demo reutiliza los del juego) y los textos de Lumi definitivos.
- **Dentro de la app** las capas fijas (`#fx-canvas`, `#fx-layer`) ya existen; la demo las declara en su HTML para que el
  lienzo de partículas no se cree suelto dentro de la página.
