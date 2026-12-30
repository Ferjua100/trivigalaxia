# El Gran Viaje (modo de tablero, online)

Contrato del modo. Lo marcado como «decisión del dueño» no se cambia sin preguntarle.

## 1. Qué ha pedido el dueño

Un tablero como el de los juegos de preguntas de mesa de toda la vida, «y que tirando un dado se vayan moviendo, salga cada uno
con su icono…». Vio una maqueta sencilla (dos órbitas, seis estaciones, fichas con avatar, dado, pasaporte de emblemas) y dijo: **«Sí, pero mejóralo
mucho con mejores diseños de imágenes, del tablero, y que esté muy chulo»**. Es decir: las reglas valen; **el aspecto tiene
que subir muchísimo**. Tiene que ser lo más bonito del juego.

Se construye **después** de la Escalera estelar. Lo que se hace ya es **el arte y el diseño visual** (§3), que no depende de nada.

**Es un tablero propio de TriviGalaxia.** Se juega como un juego de preguntas de mesa, con dado, fichas y categorías, pero **no copia** el
tablero de ningún juego comercial: nada de una rueda con radios, ni «quesitos» o porciones que se encajan en la ficha, ni sus
seis colores de categoría, ni su nombre o tipografía.

## 2. Reglas (decisiones del dueño)

- **Nombre provisional**: «El Gran Viaje». Id interno: `board`.
- Cada jugador mueve **su ficha, que es su avatar del juego**, por un tablero de la galaxia.
- **Tira el dado** (de 6 caras) y se iluminan las casillas a las que puede ir; elige una.
- **Cada casilla es de un planeta** y hace una pregunta suya. En las **estaciones** (una por planeta de la partida), si aciertas,
  ganas el **emblema** de ese planeta, que se guarda en tu **pasaporte**.
- **A una estación se llega con el número justo** (24-dic-2026, después de probar la demo: pudiendo pararse siempre, «no tiene gracia»). Antes de
  tirar se dice qué número hace falta: «Con un 4, ¡Cronos!» (`luckyNumbers()`), y al clavarlo, «¡Justo!».
- **Partida rápida** (opción de la sala, **apagada** de serie; en la demo, `?rapida=1`): si pasas por una estación cuyo emblema **te falta**, **puedes
  parar** en ella aunque el dado saque de más (`reachable(…, { stops: true })`). Lo que sigue en este documento sobre paradas vale solo para ella.
- **Volver a intentarlo** (24-dic-2026): quien **falla** en una estación que le falta no pierde nada: se queda ahí y en su
  **siguiente turno** elige entre volver a intentarlo con **otra** pregunta del mismo planeta, sin tirar, o tirar el dado e irse. Vale
  tantas veces como falle, una por turno. En las casillas normales no hay reintento; en la Gran Estrella se repite la pregunta final.
- **Gana** quien reúne los emblemas y llega a la **Gran Estrella**, en el centro, donde contesta la pregunta final.
- **Casillas especiales**: cometa (tiras otra vez), agujero de gusano (atajo entre zonas del tablero), Lumi (eliges el planeta).
- **En cada turno contesta solo quien juega** (27-dic-2026): los demás miran la misma pregunta, la pueden pensar y al acabar ven la solución. No hay puntos.
  La ballena y los minijuegos sí son de todos a la vez.
- **Cada uno recibe preguntas de su curso.**
- **Partidas a 3, 4 o 6 emblemas** (se prometen unos 30, 35 y 45 minutos con 4 jugadores; medido por simulación: 26, 30 y 39). Los planetas los elige quien crea la sala, entre los que hay.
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
  atajos, la Gran Estrella. Con vida: cosas que se mueven despacio. Tiene que valer para 3, 4 o 6 planetas cualesquiera de los 26.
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

El arte del modo está dibujado, jugado y revisado, y es un **sistema de mapas**: un mapa es *datos* (casillas, enlaces,
atajos, puertas) más *aspecto* (cómo se pinta), y todo lo demás es común. Hay tres mapas en el registro: `estelar` (el
principal), `solar` y `juguete` (cada uno con su sección al final de docs/TABLERO-MAPAS.md). El contrato de un mapa está en
docs/TABLERO-MAPAS.md («Interfaz de un mapa»). Nada de esto toca el juego publicado:

| Archivo | Qué es |
|---|---|
| `public/js/art/tablero.js` | **Fachada**: la API de siempre en un solo import (reexporta lo de abajo). Sin dependencias fuera de `public/js/art/`. |
| `public/js/art/tablero/reglas.js` | Datos y reglas **comunes**, puros y sin imports: planetas de la partida, «a dónde llego con N pasos» y dónde me puedo parar, cómo empieza un turno, qué pasa al caer, nombres, encajes y la comprobación del contrato de un mapa. |
| `public/js/art/tablero/base.js` | Caja de herramientas de dibujo (atajos SVG, curvas, la caja de pinturas de cada lienzo). |
| `public/js/art/tablero/piezas.js` | Piezas comunes: hoja de símbolos, emblemas, fichas, dado, cintas, Gran Estrella y mobiliario (puertas, bandeja, banderín). |
| `public/js/art/tablero/nucleo.js` | `boardEl()`: los tres lienzos, las pistas de destino, los movimientos y `cellIconEl()`. |
| `public/js/art/tablero/camara.js` | La cámara del móvil. |
| `public/js/art/tablero/momentos.js` | Pasaporte, ceremonias, carteles y capas modales. |
| `public/js/art/tablero/mapas/datos.js` | Los **datos de todos los mapas**, puros (se carga en Node): la lista `MAPS` y el reparto (`boardLayout`, `boardSpec`, `reachable`). |
| `public/js/art/tablero/mapas/index.js` | El **registro** del aspecto: carga perezosa de cada mapa (`loadMap`), su ficha y su miniatura. |
| `public/js/art/tablero/mapas/estelar-datos.js` | Los **datos** del mapa estelar (`layout`, `spec`, `reachable`): puros, sin DOM y sin más import que `reglas.js`. |
| `public/js/art/tablero/mapas/estelar.js` | El **aspecto** del mapa estelar (`paint`, `icon`, `thumb`, `palette`); reexporta sus datos. |
| `public/js/art/tablero/mapas/solar-datos.js` · `solar.js` · `juguete-datos.js` · `juguete.js` | Los otros dos mapas: sus datos y su aspecto (ver sus secciones en docs/TABLERO-MAPAS.md). |
| `public/css/tablero.css` | Estilos y animaciones comunes y del mapa estelar (clases `tb-*`) y la pantalla en sus cinco tamaños. |
| `public/css/tablero-solar.css` · `tablero-juguete.css` | Estilos propios de cada mapa (los enlaza `loadMap`). |
| `public/js/art/tablero/eleccion-reglas.js` · `eleccion.js` | **Elegir mapa**: las cuentas (recuento, empates, sorteo; puras) y las piezas (crear sala, votación, sorteo y presentación del mapa). Ver docs/TABLERO-MAPAS.md, «Elegir mapa». |
| `public/css/tablero-eleccion.css` | Estilos de la elección de mapa (clases `tb-el-*`). |
| `public/dev/tablero.html` + `public/dev/tablero.js` | Demo jugable sin servidor: el «pegamento» de una partida de prueba. Sirve de guion para la vista real. |
| `public/dev/tablero-eleccion.js` | El pegamento de la elección de mapa en la demo: crear sala de mentira, votos simulados y trucos de prueba. |
| `public/dev/tablero-mapas.html` + `public/dev/tablero-mapas.js` | Los mapas uno al lado de otro: miniatura, comprobación del contrato, cuántos destinos da una tirada y peso de cada uno. |

Se ve con `node tools/dev-static.mjs 5080` en `/dev/tablero.html`. Sin parámetros empieza por la **elección de mapa**
(«¿En qué mapa jugáis?»: sorteo, votación o un mapa concreto; `?eleccion=sorteo|voto|fijo`, `?clase=1`, `?empate=1`…:
docs/TABLERO-MAPAS.md, «Elegir mapa»). Parámetros: `?mapa=estelar|solar|juguete` (salta la elección y va directo a ese
mapa), `?planetas=3|4|6`, `?jugadores=2..6`, `?estado=inicio|mitad|final`, `?ids=mates,lengua,…`,
`?demo=dado|mover|pregunta|emblema|parada|reintento|atajo|cometa|lumi|puerta|victoria`, `?nombres=…`, `?semilla=7` (azar repetible),
`?limpio=1`, `?contraste=1`, `?calma=1`, `?grande=1`.

### 4.1 Qué exporta la fachada (`public/js/art/tablero.js`)

**Mapas.**

- `MAPS` → la lista ordenada `[{ id, name, blurb, article }]` (`estelar`, `solar`, `juguete`) y `DEFAULT_MAP` (`'estelar'`).
- `loadMap(id)` → carga un mapa (su módulo y su hoja de estilos); hay que esperarla antes de usarlo. El estelar ya viene
  cargado siempre. `mapInfo(id)`, `isMap(id)` y `mapThumbEl(id, { size })` (la miniatura para la pantalla de elegir mapa).
  `dataOf(mapa)` (los datos puros de un mapa, con su `legend` si la trae) y `mapWords(mapa)` («Pasarela» o «Rampa»).

**Geometría (funciones puras, sin DOM: el mapa como datos).** Viven en `shared/tablero/` (`reglas.js`, `mapas/` y `eleccion-reglas.js`),
para que mande el servidor; en `public/js/art/tablero/` queda una reexportación de cada archivo (docs/TABLERO-ONLINE.md §2.2).

- `boardLayout({ mapa, vertical, planets })` → las casillas del mapa (`cells`, con sus enlaces), la salida (`start`), la Gran
  Estrella (`star`), las puertas (`gates`) y la bandeja del dado (`tray`). Apaisado 1500×1080 o de pie 1040×1500. El mapa
  estelar: 32 casillas de sendero, 2 pasarelas de 5 y la Gran Estrella (de pie, el mismo mapa transpuesto).
- `tripPacks(packs)` → los planetas de **una partida**, listos para dibujar: tres colores asegurados y una **silueta de sello
  distinta para cada uno** (`seal`). Hay que usar siempre esta lista (o `spec.packs`) en tablero, pasaportes y ceremonias.
- `boardSpec(layout, packs)` → reparte estaciones, planetas y casillas especiales para 3, 4 o 6 planetas cualesquiera, y decide
  dónde va el rótulo de cada estación (el sitio que menos pisa casillas, rótulos y bordes).
- `reachable(spec, from, steps, { emblems, stops })` → `[{ id, path, emblem?, stop? }]`: a dónde puede ir quien tiene esos emblemas: los
  destinos justos y, solo con `stops: true` (la partida rápida), detrás, las estaciones que le faltan y quedan de paso (`stop: true`). `emblem` marca donde se juega un emblema. Con
  todos los emblemas entra en el tramo final. Sin `emblems` no hay paradas (`{ canEnterArms }` abre el tramo final a mano).
- `turnStart(spec, id, player)` → cómo empieza un turno: `{ roll, retry, final }`. `retry` es el planeta cuyo emblema puede jugar sin tirar (está
  en una estación que le falta: la falló, o le trajo la sorpresa del mapa). `hasAllEmblems(spec, emblems)`.
- `landing(spec, id, player)` → qué pasa al caer en una casilla: `{ ask, pack, emblem, again, jump }`.
- `heading(spec, from, path)` (hacia qué estación lleva un camino), `twinHints(spec, from, options)` (cómo distinguir dos destinos que se
  llaman igual), `optionStats(spec)` y `MAX_OPTIONS` (cuántos destinos da una tirada, y el tope: 6 contando paradas; `MAX_EXACT`: 4 de llegada justa), `sampleSpots(spec)` (casillas de muestra para demos y
  capturas) y `checkSpec(spec)` (comprueba que un mapa cumple el contrato de datos).
- `cellName(cell)`, `shortName(pack)`, `tagName(player)` y las constantes `CELL_KINDS`, `WORM_COLORS`, `WORM_NAMES`,
  `SEAL_NAMES`, `PLAYER_STYLES`. Las del mapa estelar (`START_ID`, `STAR_ID`, `GATE_TOP`, `GATE_BOTTOM`, `LOOP_N`, `ARM_N`,
  `CELL_R`, `PAD_R`, `ARM_R`) se siguen exportando, pero el código nuevo lee `spec.start`, `spec.star` y `spec.gates`.

**Piezas.**

- `boardEl(spec)` → el tablero (un `<div>` con tres lienzos SVG) y sus métodos:
  `setTokens(players)`, `setTurn(i)`, `setLit(from, options, onPick, { flag, view })`, `setHot(id)`, `clearLit()`, `setDice(n|null)`, `roll(n)`,
  `move(i, path)`, `warp(i)`, `comet(i)`, `setGates(open)`, `setLiveStation(packId)`, `setOwned(packIds)`, `starArrive(i)`, `burst(cellId)`,
  `pointOf(cellId)`, `pause(on)`, `place()`, `destroy()` y el aviso `onRoll` (pulsar el dado del mapa).
  Con `boardEl(spec, { surprise: true })` deja sueltas las piezas que mueve la sorpresa del mapa (docs/TABLERO-ONLINE.md §8.5 y §13).
- `tokenEl(player)` / `tokenNodes`, `diceEl()` / `diceNodes`, `emblemEl(pack, { earned, ribbons })` / `emblemNodes`,
  `passportEl(player, packs, { compact })` (con `refresh()`, `setTurn()`, `slotOf()`, `stamp()`),
  `cellIconEl(kind, { pack, pair, n, mapa })` (con el aspecto del mapa), `greatStarEl()`, `shapeEl(player)`, `shapeMark()`,
  `hintNodes()`, `avatarUse(avatar)` (un avatar quieto, dibujado una sola vez para toda la pantalla).

**Momentos (capas HTML).** `questionIntro`, `emblemCeremony`, `planetChooser`, `victoryCeremony`, `boardBanner`;
`modalLayer(host, capa)` (deja inerte lo de debajo, pone `aria-modal` y lleva y devuelve el foco);
`boardCamera(stage, board)` (cámara del móvil) y `releaseSheet()` (limpieza al salir).

### 4.2 Cómo se usa

```js
import { loadMap, boardLayout, boardSpec, boardEl, boardCamera, passportEl, reachable, turnStart, landing, releaseSheet } from '/js/art/tablero.js';

await loadMap(mapa);                               // 'estelar' | 'solar' | 'juguete': el que haya salido del sorteo o de la votación
const spec = boardSpec(boardLayout({ mapa, vertical: esMovil, planets: packs.length }), packs);   // packs: 3, 4 o 6 del manifiesto
const board = boardEl(spec);                       // sabe qué mapa es por spec.mapa
mapa.replaceChildren(board);                       // mapa: una caja con el ancho que se quiera; el tablero guarda su proporción
board.setTokens(players).setTurn(0);               // players: [{ name, avatar, color, shape, cell, emblems }]
const pases = players.map((p) => passportEl(p, spec.packs));

const empieza = turnStart(spec, players[0].cell, players[0]);     // ¿tirar?, ¿volver a intentar la estación que falló?, ¿pregunta final?
board.setDice(null);                               // el dado espera; board.onRoll avisa si lo pulsan en el mapa
await board.roll(4);                               // tirada y número gigante
const opciones = reachable(spec, players[0].cell, 4, { emblems: players[0].emblems });      // con las paradas en las estaciones que le faltan
board.setLit(players[0].cell, opciones, (id) => elegir(id));    // apaga el mapa, ilumina los destinos y les pone letra (A, B…)
board.clearLit(); await board.move(0, opciones[0].path);         // casilla a casilla
players[0].cell = opciones[0].id;                  // la posición la fija quien manda, no el tablero
const toca = landing(spec, players[0].cell, players[0]);          // pregunta, emblema, tirar otra vez, salto o final
// …pregunta, emblemCeremony(), passport.stamp(), setGates(), victoryCeremony()…

camara.destroy(); board.destroy(); releaseSheet(); // al salir: no queda ni un oyente, temporizador o nodo
```

`public/dev/tablero.js` es ese guion completo (turnos, botones de destino, pregunta con las tarjetas reales, cámara, hoja de
pasaportes y desmontaje) y no sabe nada de ningún mapa en concreto: la salida, la Gran Estrella y las puertas las lee del
`spec`. El tablero **no escribe** en los jugadores: guarda dónde está *pintada* cada ficha; `player.cell` la fija quien manda al
acabar cada movimiento, y `board.place()` coloca las fichas donde digan los jugadores (por ejemplo, tras una corrección del servidor).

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
  uno lleva halo dorado, aro blanco grueso (el rastro de puntos acaba en él, sin pisar el dibujo) y una chapa con su letra (A, B, C) colocada en el lado que menos tapa. Los botones del
  panel llevan la misma letra, en dos columnas cuando son tres o más; si dos destinos se llaman igual, cada uno dice hacia qué
  estación va o por dónde (y lo mismo oye el lector de pantalla). Las fichas que no juegan se
  atenúan y, si comparten casilla con la que juega, se recogen detrás de ella.
- **De quién es el turno, en el mapa.** La ficha que juega crece, pasa delante y se enciende su peana con un haz de luz de su
  color (no una flecha amarilla, que es la señal de destino). En el pasaporte, borde dorado y etiqueta «Le toca».
- **El dado se lee.** Al caer sale el número gigante un instante y se recoge en una medalla; en la tarjeta de turno queda una
  ficha con el número, del color del jugador, **en el mismo sitio donde estaba el botón de tirar**. Los destinos salen debajo y
  tardan medio segundo en aceptar el toque: un niño impaciente no elige sin querer.
- **El emblema a tiro se ve como la buena opción.** Donde se juega un emblema, el botón va en dorado, con borde más grueso, el primero de la
  lista y con el cartel «★ ¡Emblema!»; la chapa de esa casilla en el mapa lleva el mismo cartel, que busca sitio sin pisar otros destinos, otras letras ni otros carteles y sin
  salirse de lo que se ve; donde no cabe (sobre todo en móviles de 360 px con texto grande), se queda en la estrella «★» junto a la letra, y el botón lo dice entero. No depende del color.
  Una estación que ya tienes va en blanco («Ya la tienes»).
- **Que se puede parar se dice en el momento, en todas las pantallas.** La tarjeta de turno: «¡Un 3! Puedes parar en Cronos.», o «¡Un 6! ¡Puedes parar antes!»
  si quedan de paso varias estaciones que faltan; si no hay parada, «¿A dónde vas?». Además, en ordenador y tableta, Lumi («Pasas por la estación Cronos: ¡puedes
  parar!»), y siempre el lector de pantalla.
- **Volver a intentarlo, sin castigo.** Al fallar, el rótulo de la pregunta pasa a «No pierdes nada · ¡Tendrás otra oportunidad!» (en el
  móvil apaisado no cabe y lo dice la tarjeta de turno). En su siguiente turno, dos botones a todo lo ancho: «Volver a intentarlo» (dorado, con su
  cartel) y «Tirar el dado» (también vale tocar el dado del mapa). Con teclado, el foco cae en el primero.
- **Fichas y nombres no se pisan.** Las etiquetas van en una capa propia: cada una prueba ocho sitios y se queda con el que
  menos tapa fichas, otras etiquetas, carteles de puerta y cintas. Los nombres largos se cortan a 10 letras con «…» y el ancho
  se mide con la fuente ya cargada. Las cintas de los planetas van por encima de las fichas.
- **Puertas doradas.** Cerradas: reja y cartel con candado y número de emblemas, fuera del camino. Abiertas: hojas abatidas,
  umbral de luz que late, galones, las pasarelas iluminadas y un cartel «¡Entra!».
- **La tarjeta de turno no cambia de alto** entre fases (alto fijo, con sitio para dos filas de destinos, y una ficha de estado donde no hay nada que elegir): los
  pasaportes y el mapa no saltan. Solo con cinco o seis destinos (de un 2 % a un 17 % de las tiradas) gana una fila; mientras se elige, los pasaportes se quedan en una línea.
- **Cinco disposiciones.** Ordenador y pizarra (mapa y columna); tableta de pie (mapa arriba); móvil de pie (mapa transpuesto
  con cámara); pantallas anchas y bajas (dos columnas compactas) y móvil apaisado (lo mismo, con cámara). La cámara calcula el
  zum para que una casilla mida al menos 46 px, encuadra a la vez la ficha y todos sus destinos, se arrastra, se pellizca y
  ofrece un botón «Mi ficha» si la ficha queda fuera de la vista. En móviles bajos los pasaportes son chapas y al tocarlas se
  abre la hoja con todos enteros.
- **La pregunta nunca atrapa.** La columna se desplaza si no cabe y el botón de seguir va pegado abajo; en pantallas bajas se
  pliegan las respuestas que ya no hacen falta. Las capas (pregunta, emblema, Lumi, victoria, ayuda) son modales de verdad.
- **Accesibilidad.** «Texto grande» agranda los paneles, los nombres de las fichas y el zum del móvil, y en tableta y ordenador saca el
  botón «Acercar» (la misma cámara del móvil), porque ahí el mapa ya ocupa todo el ancho; ningún texto baja de 11 px ni ningún botón de 44 px; «menos
  movimiento» deja 0 animaciones; alto contraste quita la decoración y engorda aros y bordes; se juega entero con el teclado y
  el lector de pantalla anuncia «Opción A: ir a Estación Cronos (4 pasos)».
- **Robusto.** Planetas sin colores o sin nombre, estilos desconocidos, jugadores sin nombre o con nombres de 16 letras anchas
  no rompen nada. En 240 tableros de prueba (3, 4 y 6 planetas al azar, apaisado y de pie) ninguna cinta pisa una casilla ni
  otra cinta, ningún cartel cae sobre el camino y ninguna partida repite silueta.

### 4.4 Lo que queda para cuando se construya el motor online

El contrato del motor está en **docs/TABLERO-ONLINE.md**; si algo de aquí no coincide, manda aquel.

- **Mudar la geometría a `shared/`**: hecho.
- **La vista real** (`public/js/views/`, id `board`) con el guion de `public/dev/tablero.js`: salas, turnos por red, que los
  demás vean la pregunta en su pantalla, preguntas de cada curso, premios, interruptor del profe y reconexión. La vista debe
  llamar a `destroy()` y `releaseSheet()` al salir, como hace la demo.
- **Turno.** Al empezar, `turnStart()`; al tirar, `reachable()` con los emblemas del jugador; al caer, `landing()`. El servidor **no necesita guardar
  que alguien falló**: se deduce de dónde está su ficha. Sí tiene que dar **otra** pregunta del planeta (no repetir las ya hechas en la partida) y
  contar como fallada la que se queda sin contestar.
- **Duración.** Medida por simulación con las reglas del juego: 26, 30 y 39 minutos con 4 jugadores (3, 4 y 6 emblemas); falta contrastarla con niños
  de verdad. Números en docs/TABLERO-MAPAS.md, «Cuánto dura una partida». La lista completa de lo que tiene que confirmar el dueño y de
  lo que falta para el motor está al final de ese documento.
- **Planetas sin banco de preguntas de texto** (hoy, Banderas): no ofrecerlos al crear la sala o darles su formato de imagen.
- **Varios mapas** (docs/TABLERO-MAPAS.md): el sistema ya está hecho (registro, carga perezosa, interfaz de un mapa y los
  mapas `solar` y `juguete`) y también la **elección de mapa** (pieza de crear sala, votación con su variante de clase,
  sorteo y presentación: `tablero/eleccion.js`). Para el motor quedan: que el recuento y el sorteo los haga el servidor
  (`shared/tablero/eleccion-reglas.js`), repartir los votos por la red y confirmar con el dueño las reglas marcadas
  como provisionales en docs/TABLERO-MAPAS.md.
- **Sonidos propios** del modo (la demo reutiliza los del juego) y los textos de Lumi definitivos.
- **Dentro de la app** las capas fijas (`#fx-canvas`, `#fx-layer`) ya existen; la demo las declara en su HTML para que el
  lienzo de partículas no se cree suelto dentro de la página.
