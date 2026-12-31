# El Gran Viaje: varios mapas (decisión del dueño)

El dueño eligió el estilo «mapa estelar ilustrado» para el tablero y después pidió: **«puede haber varios mapas y que se sortee
entre ellos o los jugadores voten mapa»**.

- El modo tiene **varios mapas**. Cada mapa es un tablero distinto: su forma (por dónde se va, dónde están los atajos), su
  dibujo y su ambiente. Las reglas son las mismas en todos (docs/TABLERO.md §2); lo que cambia es el terreno (un puente de un
  solo sentido, un cruce), y la ayuda de cada mapa lo explica.
- Al crear la sala se elige cómo sale el mapa: **sorteo**, **votación** de los jugadores o un mapa concreto. En clase lo decide
  el profe (o deja votar a la clase). La votación dura unos segundos, cada jugador toca un mapa y los empates se sortean.
- Para empezar, **tres mapas**, que salen de las tres direcciones de arte que ya se dibujaron: el mapa estelar (el elegido, el
  principal), el sistema solar con profundidad y el juguete de lujo (hoy, «Circuito de juguete»). El código de las tres direcciones
  originales no está en el repositorio: se guardó aparte, en la carpeta temporal de trabajo del tablero (`direcciones-guardadas/`).
- Consecuencia para el código: el arte y el motor tratan el mapa como **datos** (casillas con su posición, tipo y planeta;
  enlaces entre casillas; atajos; puerta a la Gran Estrella) más un **aspecto** (cómo se dibuja). Fichas, dado, emblemas,
  pasaporte y ceremonias son comunes a todos los mapas. **Hecho**: ver «Interfaz de un mapa», más abajo.
- Más adelante puede haber mapas de temporada (por ejemplo uno de Carnaval), que se ganan o salen solo esas semanas.

## Los tres mapas, de un vistazo

| | Mapa estelar (`estelar`) | Sistema solar (`solar`) | Circuito de juguete (`juguete`) |
|---|---|---|---|
| Forma | Un sendero ondulado de 32 casillas | Dos órbitas (20 y 10 casillas) unidas por dos puentes de un solo sentido | Un ocho: dos lazos de 15 y un cruce giratorio |
| Casillas en total | 43 | 37 | 35 |
| Final | 2 puertas y 2 pasarelas de 5 | 1 puerta y 1 rampa de 4 | 1 puerta y 1 rampa de 3 |
| Lo suyo | Las dos entradas a la Gran Estrella | «Puente de luz»: pasas a la otra órbita; solo va hacia un lado | «Cruce»: si empiezas en él, eliges camino; si pasas, sigues recto |
| Destinos justos por tirada (sin emblemas · con todos) | 2 · 3 como mucho | 3 · 4 como mucho | 2 (4 desde el cruce) · 4 como mucho |
| Contando las paradas, con 3 · 4 · 6 emblemas por ganar | 4 · 4 · 5 como mucho | 5 · 6 · 6 como mucho | 5 · 4 · 6 como mucho |
| Tiradas con 5 o 6 destinos (sin ningún emblema, 3 · 4 · 6) | 0 · 0 · 2 % | 6 · 10 · 17 % | 2 · 0 · 6 % |
| Duración con 4 jugadores (3 · 4 · 6 emblemas) | 59 · 68 · 82 turnos (28 · 32 · 38 min) | 47 · 60 · 83 turnos (23 · 29 · 40 min) | 54 · 62 · 80 turnos (26 · 29 · 38 min) |
| Nodos de la pantalla a 1366×768, 6 planetas (4 · 6 jugadores) | 3.606 · 3.918 | 3.286 · 3.598 | 3.158 · 3.470 |
| Animaciones en reposo (toda la pantalla, 4 jugadores) | 32 | 31 | 42 |

Las duraciones salen de una simulación (ver «Cuánto dura una partida»), no de niños con un cronómetro. Los nodos y las animaciones
son de una pantalla quieta; en plena partida (dado, fichas, cartel) se han visto picos de unas 65 animaciones durante un instante.

## Interfaz de un mapa

**Mapa = datos + aspecto.** El arte del tablero es un sistema de mapas: lo que cambia de un mapa a otro vive en sus dos
módulos (`public/js/art/tablero/mapas/<id>-datos.js` y `<id>.js`) y lo demás es común y no se duplica. Hoy hay tres, los tres
hechos: `estelar` («Mapa estelar», el principal), `solar` («Sistema solar») y `juguete` («Circuito de juguete»); los dos
últimos tienen su sección al final.

**Añadir un mapa** son tres archivos y dos líneas: sus datos (`<id>-datos.js`), su aspecto (`<id>.js`) y su hoja de estilos
(`/css/tablero-<id>.css`); una línea en la lista `ALL` de `mapas/datos.js` y otra en `LOADERS` de `mapas/index.js`. El nombre, la
descripción y el artículo se escriben **una sola vez**, en los datos del mapa.

### Dónde vive cada cosa

| Archivo | Qué es | ¿Lo toca quien hace un mapa? |
|---|---|---|
| `public/js/art/tablero.js` | Fachada: la API de siempre en un solo import (reexporta todo). | No |
| `public/js/art/tablero/reglas.js` | Datos y reglas **comunes**, puros y sin imports: `tripPacks`, `reachable` (a dónde se llega y dónde se puede parar), `turnStart` (cómo empieza un turno), `landing` (qué pasa al caer), `hasAllEmblems`, `heading`, `twinHints` (cómo distinguir dos destinos iguales), `cellName`, `sampleSpots`, `checkSpec`, `optionStats`, `MAX_OPTIONS`, `MAX_EXACT`; para hacer un mapa: `cloneCells`, `dealPlanets`, `sampleCurve`, `labelSpot`, `placeOn`; encajes (`boxAt`, `boxHit`, `circleHit`, `outside`, `ribbonSize`, `bodyR`, `textW`, `tokenBox`), `WORM_COLORS`, `WORM_NAMES`, `PLAYER_STYLES`. | No (se importa) |
| `public/js/art/tablero/base.js` | Caja de herramientas de dibujo: `tr`, `nest`, `text`, `outlined`, `italic`, `poly`, `smooth`, `rockD`, `circleD`, `kit`, `h`, `wait`, `calm` y las constantes `TAU`, `RAD`, `FONT`, `FONT_BODY`, `INK`, `NIGHT`, `GOLD`, `GOLD_INK`. | No (se importa) |
| `public/js/art/tablero/piezas.js` | Piezas **comunes**: hoja de símbolos (`usePlanet`, `useLumi`), emblemas y siluetas de sello (`emblemNodes`, `sealD`, `sealMark`, `SEAL_OF`), fichas, dado, `ribbon`, la Gran Estrella (`greatStar`) y mobiliario opcional (`gateNodes`, `gateSign`, `trayNodes`, `startFlag`, `wormMark`, `stationPlanet`). Y lo que pinta igual cualquier mapa: `cellsNode` y `wormsNode` (montan las casillas con los cinco dibujos del mapa), `gateNode` (la puerta con su cartel), `sharedIcon` y `THUMB_TONES`. | No (se importa) |
| `public/js/art/tablero/nucleo.js` | `boardEl()` (tres lienzos, pistas de destino con letras, dado, fichas, etiquetas, efectos, movimientos), `hintNodes`, `cellIconEl`. | No |
| `public/js/art/tablero/camara.js` · `momentos.js` | Cámara del móvil · pasaporte, ceremonias (pregunta, emblema, Lumi, victoria), carteles y capas modales. | No |
| `public/js/art/tablero/mapas/datos.js` | **Los datos de todos los mapas**, puros (se carga en Node: es lo que usará el servidor): `MAPS` (lista ordenada `{ id, name, blurb, article }`), `dataOf`, `mapWords`, `isMap` y el reparto `boardLayout` / `boardSpec` / `reachable`. | Una línea en `ALL` |
| `public/js/art/tablero/mapas/index.js` | **Registro del aspecto**: `loadMap(id)` (carga perezosa del módulo y de su CSS), `mapInfo`, `mapOf`, `mapThumbEl`. Reexporta `datos.js`. | Una línea en `LOADERS` |
| `public/js/art/tablero/mapas/estelar-datos.js` · `estelar.js` | El mapa estelar: sus datos y su aspecto. **Modelo** para los demás. | No (se puede leer e importar) |
| `public/js/art/tablero/mapas/<id>-datos.js` | **Los datos de tu mapa**: puros, sin DOM y sin más import que `../reglas.js` (se cargan en Node tal cual). El archivo de verdad va en `shared/tablero/mapas/`; aquí, su `export *`. | **Sí** |
| `public/js/art/tablero/mapas/<id>.js` | **El aspecto de tu mapa.** Reexporta sus datos (`export * from './<id>-datos.js'`): es el módulo que carga el registro. | **Sí** |
| `public/css/tablero-<id>.css` | **Los estilos propios de tu mapa** (la enlaza `loadMap`, después de `tablero.css`). | **Sí** |
| `public/css/tablero.css` | Estilos comunes y los del mapa estelar. | No |
| `public/dev/tablero.html` + `tablero.js` | Demo jugable: `?mapa=estelar\|solar\|juguete` va directo a ese mapa, `?semilla=N` fija el azar. Sin `?mapa=`, antes va la elección de mapa (ver «Elegir mapa»). | No |
| `public/dev/tablero-mapas.html` + `tablero-mapas.js` | Los mapas uno al lado de otro: miniatura a 160 px, enlace a su sorpresa, **comprobación del contrato** (`checkSpec` con 3, 4 y 6 planetas, apaisado y de pie) y nodos. Deja el resultado en `globalThis.__tableroMapas`. | No |
| `public/dev/tablero-sorpresas.html` + `tablero-sorpresas.js` | Las tres sorpresas con un botón para verlas, saltarlas y pararlas: `?mapa=`, `?planetas=3\|4\|6`, `?jugadores=2..6`, `?pie=1`, `?calma=1`, `?casillas=`, `?giro=0-7` y, para el tren, `?palanca=derecha`, `?jugado=` (cuántos han jugado ya), `?ultima=1`… | No |

Si a un mapa le falta algo de lo común (otra marca de remolino, un gancho nuevo), **no se parchea el núcleo desde el mapa**:
se pide. Así dos mapas se pueden hacer a la vez sin pisarse.

### Lo que exporta un mapa

```js
// ── mapas/solar-datos.js ── DATOS: funciones PURAS, sin DOM; solo importa de '../reglas.js'
//    (el de verdad está en shared/tablero/mapas/, que manda el servidor; aquí queda su reexportación)
export const id = 'solar';                      // fijo: el del registro
export const name = 'Sistema solar';            // nombre visible (español, para niños)
export const article = 'el';                    // 'el' | 'la' | 'los' | 'las': para las frases («¡Viajáis por el Sistema solar!»)
export const blurb = 'Una línea que lo describe.';
export function layout({ vertical, planets }) { … }           // → layout
export function spec(layout, packs) { … }                     // → spec
export const reachable = commonReachable;       // la regla común de reglas.js: → [{ id, path }]
export const legend = [{ kind: 'bridge', title: 'Puente de luz', text: '…' }];   // OPCIONAL: lo propio del mapa, para la ayuda (icon() tiene que dibujar ese kind)
export const words = { arm: 'Rampa' };          // OPCIONAL: cómo se llama la casilla de su tramo final (por defecto, «Pasarela»)

// ── mapas/solar.js ── ASPECTO: importa de '../../core.js', '../base.js', '../reglas.js', '../piezas.js' y del arte del juego
export * from './solar-datos.js';               // el registro carga ESTE módulo: tiene que exportarlo todo
export const css = '/css/tablero-solar.css';    // hoja de estilos propia, o null
export const palette = { sky: ['#…', '#…', '#…'], path: '#…', edge: '#…', accent: '#…', glow: '#…' };
export function paint(spec, K) { … }                          // → { fixed, live, names }
export function icon(K, kind, { pack, pair, n }) { … }        // → nodos SVG
export function thumb({ size, title }) { … }                  // → <svg>
export function tunnelD(spec, A, B) { … }                     // OPCIONAL → 'M…' (camino del túnel entre dos remolinos)
```

`loadMap()` comprueba al cargar que están `id`, `name`, `blurb`, `article`, `layout`, `spec`, `reachable`, `paint`, `icon` y `thumb`.

**Nombre.** `name`, `blurb` y `article` viven en los datos del mapa y de ahí los lee la lista `MAPS`. El `id` no cambia nunca.

### Datos: el contrato

Unidades: las del mapa estelar. El lienzo mide **1500×1080 en apaisado y 1040×1500 de pie** (obligatorio: la pantalla y
la cámara cuentan con esa proporción) y las piezas comunes están dibujadas para casillas de radio ~40 (una ficha mide
unos 94×108, el dado unos 100, la chapa de una pista 50). `k` es la escala general del mapa (el estelar usa 1 en
apaisado y 1,07 de pie): el núcleo la usa para el tamaño de las pistas, el dado y los márgenes.

**`layout({ vertical = false, planets = 6 })`** devuelve las casillas **sin planetas**:

| Campo | Qué es |
|---|---|
| `W`, `H` | Tamaño del lienzo (1500×1080 o 1040×1500). |
| `cx`, `cy` | Centro del mapa: el dado rueda hacia él y los túneles se comban alejándose de él. |
| `vertical`, `planets` | Lo recibido. |
| `k` | Escala general (ver arriba). |
| `r` | `{ cell, pad, arm }`: radio de una casilla normal, de una estación y de una casilla del tramo final. La cámara usa `r.cell`. |
| `cells` | Las casillas (abajo). |
| `start` | Id de la casilla de salida. |
| `star` | Id de la Gran Estrella. |
| `gates` | Ids de las casillas del camino donde nace un tramo final (al menos una). |
| `tray` | `{ x, y, r }`: dónde descansa el dado (el núcleo pone ahí el dado y su botón; la bandeja la pinta el mapa). Opcional `s`: escala del dado (por defecto `k`). |
| `corner`, `tokenScale` | Opcionales: radio de las esquinas del mapa (34) y escala de las fichas (1 en apaisado, 1,14 de pie). |
| `crowd` | Opcional: cómo se colocan 4 o más fichas en la **salida**, `{ rows: 2, dx, dy }`: en dos filas y movidas hacia donde menos tapan. |
| lo que quieras | Datos propios del mapa para su `spec()` y su `paint()` (el estelar guarda `loopPts`, `arms`). **Nada de funciones**: el layout y el `spec` son datos y tienen que sobrevivir a `JSON.stringify`. |

`boardLayout()` le añade `mapa` (el id): no lo quites al copiar el layout.

**Cada casilla** (`cells[i]`):

| Campo | Qué es |
|---|---|
| `id` | Su posición en la lista (`cells[i].id === i`). **Los ids y los enlaces son los mismos en apaisado y de pie y con 3, 4 o 6 planetas.** |
| `x`, `y`, `r` | Centro y radio, en unidades del mapa. |
| `next` | Ids de las casillas vecinas. Todo enlace tiene vuelta, salvo los de una casilla `oneway`. **El orden importa**: el primero es «seguir adelante» (lo usa `heading()`). |
| `arm` | Solo en las casillas del **tramo final** (el que lleva a la Gran Estrella): un número (qué tramo). Ahí solo se entra con todos los emblemas, y solo desde una casilla de `gates`. |
| `oneway` | Opcional. `true`: por esta casilla se pasa en un solo sentido (los puentes del solar). |
| `through` | Opcional, `{ [casilla anterior]: siguiente }`: quien **pasa** por aquí viniendo de esa casilla sigue por ahí sin elegir; quien **empieza** el turno en ella elige entre todas sus salidas (el cruce del juguete, la salida de un puente del solar). |
| `zone`, `via` | Opcionales: en qué parte del mapa está («órbita grande») y por dónde se llega («por el puente»), para distinguir dos destinos que se llaman igual. |
| `star` | `true` en la Gran Estrella (una sola; solo se llega a ella por un tramo final o desde una puerta). |
| `kind` | Lo pone `spec()`: `'planet'` (pregunta de `pack`), `'station'` (da el emblema de `pack`), `'worm'` (atajo), `'comet'` (tiras otra vez), `'lumi'` (eliges planeta) o `'star'`. |
| `pack` | El planeta, en `'planet'` y `'station'` (uno de los de la partida). |
| `pair`, `mate` | En `'worm'`: la pareja (`'a'`, `'b'` o `'c'`: color, marca y nombre son comunes, ver `WORM_COLORS`, `WORM_NAMES`, `wormMark`) y el id del remolino por el que se sale. |

**`spec(layout, packs)`** reparte la partida. `packs` son 3, 4 o 6 planetas **cualesquiera** de los 28, ya pasados por
`tripPacks()` (cada uno con `id`, `name`, `style`, tres `colors` y su `seal`). Devuelve `{ ...layout, packs, stations, … }`:

| Campo | Qué es |
|---|---|
| `packs` | Los recibidos, tal cual. |
| `stations` | Las casillas de estación, **una por planeta**. Cada una lleva además `planet: { x, y, size }` (dónde va su planeta grande; el cuerpo mide `bodyR(pack, size)`) y `label: { x, y, fs, box }` (dónde va su rótulo; `box` = `boxAt(…)`), porque el núcleo evita taparlos con pistas y etiquetas. |
| `signs` | Opcional: `[{ x, y, w, h }]`, carteles fijos que las etiquetas de las fichas no deben tapar. |
| `samples` | Opcional: casillas de muestra para la demo y las capturas, `{ mid: [6 ids], ask, worm: [desde, hasta], comet: […], lumi: […] }` (los pares, a un paso). Lo que falte lo deduce `sampleSpots(spec)`. |

Además: cada planeta de la partida sale en al menos una casilla normal; hay al menos un cometa, un remolino (con su
pareja) y una casilla de Lumi; `spec()` **no toca el layout** que recibe (trabaja sobre `cloneCells(layout.cells)`: el mismo
layout sirve para muchas partidas a la vez); y ni `layout()` ni `spec()` tocan el documento ni usan azar sin semilla.

**Lo que viaja por la red** el día del motor es solo `{ mapa, ids de los planetas }`: el servidor y cada pantalla rehacen el
mismo `spec` (cada una con su `vertical`; ids y enlaces son iguales).

**Cómo de abierto puede ser.** Desde cualquier casilla, una tirada da como mucho **4 destinos de llegada justa** (`MAX_EXACT`) y **6 contando las
paradas** en estaciones (`MAX_OPTIONS`). Se mira en los dos extremos: **sin ningún emblema** (todas las estaciones son paradas: es el peor caso; a
medias salen esas mismas o menos) y **con todos** (se abre el tramo final). La **salida no puede ser una estación**. Ninguna tirada deja a la ficha sin sitio, y ningún camino de 6 pasos pasa dos veces por la misma casilla (nada de anillos de 6
o menos). Si un mapa da más, se cierra con `through` u `oneway`. Lo recorre entero `checkSpec()`.

**`reachable(spec, from, steps, { emblems, stops, canEnterArms })`** (las paradas, solo con `stops: true`) → `[{ id, path, emblem?, stop? }]`: a dónde llego con N pasos. La regla común
(`reachable` de `reglas.js`) vale para cualquier mapa que cumpla lo de arriba: pasos exactos, sin volver sobre tus pasos,
siguiendo `through` al pasar, al tramo final solo con todos los emblemas, y a la Gran Estrella se llega aunque sobren pasos.
Los tres mapas la usan tal cual; `checkSpec()` valida con ella. Con `emblems` (los de quien juega) salen además, detrás, las **paradas**: las
estaciones que le faltan y quedan de paso (`stop: true`). `emblem` dice qué emblema se juega en ese destino, sea parada o llegada justa. Sin `emblems` no
hay paradas y todo es como antes. `canEnterArms` se deduce de los emblemas si no se dice. **Los casos raros:**

| Caso | Qué pasa |
|---|---|
| Dos caminos a la misma estación | Un solo destino, por el camino más corto. (No se da en ninguno de los tres mapas.) |
| Se llega justo por un camino y de paso por otro | Un solo destino: el de la llegada justa, con su camino de siempre. |
| Se pasa por dos estaciones que faltan | Se ofrecen las dos. Parar en la primera acaba el movimiento: los pasos que sobran se pierden. |
| La estación en la que empieza el turno | No es una parada: de ahí se sale. Volver a intentarlo es otra cosa (`turnStart`). |
| Una estación cuyo emblema ya se tiene | Solo con los pasos justos, como cualquier casilla. |
| Con todos los emblemas | No hay paradas; se abre el tramo final. |
| Un cometa | Da otra tirada y en ella también se puede parar. |

**`turnStart(spec, id, player)`** (en `reglas.js`) dice cómo **empieza** el turno, sin pantalla: `{ roll, retry, final }`. `retry` lleva el planeta si está
en una estación que le falta: la falló (o no contestó) en su turno anterior, o le trajo la sorpresa del mapa. La regla es la misma, así que **no hay que guardar nada
aparte** y vale tras una reconexión; solo cambia el texto (`player.brought`). En la Gran Estrella, `final` (ni tira ni elige). Lo que se gana al acertar lo sigue diciendo `landing()`.

**`landing(spec, id, { emblems })`** (también en `reglas.js`) dice qué pasa al **caer**, sin pantalla: `{ ask, pack, emblem, again, jump }`.
La usan la demo y las simulaciones, y el día del motor, el servidor.

**`checkSpec(spec)`** (en `reglas.js`) comprueba todo esto y devuelve la lista de fallos. La página
`/dev/tablero-mapas.html` la pasa a cada mapa con 3, 4 y 6 planetas, en apaisado y de pie: tiene que decir «Contrato: correcto».

### Aspecto: lo que pinta el mapa

**`paint(spec, K, { surprise })`** → `{ fixed, live, names, loose }`. Con `surprise: true` (la sorpresa del mapa encendida) lo que se va a mover no
se pinta en el lienzo fijo y se devuelve suelto en `loose`: el anillo de plataformas del solar, la locomotora del juguete, el rincón de la ballena.
Lo mueve `art/tablero/sorpresas/`. Sin ella, `loose` es `null` y el dibujo es el de siempre. `K = { fixed, live, top }` son las cajas de pinturas (`kit`) de los tres
lienzos: degradados sin repetir (`K.fixed.glow(color)`, `.vert()`, `.gold()`, `.cap()`, `.side()`, `.memo(clave, crear)`…).

| Devuelve | Va a | Qué lleva |
|---|---|---|
| `fixed` | Lienzo **fijo** (`.tb-board__bg`) | Fondo, camino, bandeja del dado y **todas las casillas**. Se pinta una vez y **no se anima nunca**. |
| `live` | Lienzo **vivo** (`.tb-board__live`) | Lo poco que se mueve: puertas, planetas de las estaciones, la Gran Estrella, decoración animada, lo que gira de los remolinos. Primero lo quieto y después lo que se mueve. |
| `names` | Lienzo de **juego** (`.tb-board__top`), sobre las fichas | Los rótulos de las estaciones (en `st.label`). |

El núcleo pone encima lo común: el velo y las pistas de destino con letras, el dado en `spec.tray`, las fichas y sus
etiquetas, la sombra de la casilla al caer y los efectos. **Lo que el núcleo espera encontrar** (con clases de `tablero.css`):

- **Planetas de estación**: `stationPlanet(st, extra)` de `piezas.js` (un `<use>` quieto y el hueco donde
  `board.setLiveStation()` monta el planeta animado). Solo se anima el de la estación en juego.
- **Gran Estrella**: un grupo `.tb-sun` con `transform` en el centro de su casilla (`board.starArrive()` lo hace latir).
  Se puede usar `greatStar(K)` de `piezas.js` o dibujar otra.
- **Puertas**: `board.setGates(true)` pone `.is-gates-open` en el lienzo vivo. Con `gateNodes()` y `gateSign()` de
  `piezas.js` (clases `tb-gate__*`) ya se abren y cierran; si el mapa dibuja las suyas, reacciona a esa clase en su CSS.
- **Lo que se mueve en una estación** (la corona del juguete) lleva `data-pack="<id del planeta>"`: `board.setOwned(ids)` le pone
  `.is-owned` cuando quien juega ya tiene ese emblema, y el CSS del mapa puede pararlo.
- **Decoración**: lo que sea adorno va dentro de grupos `.tb-l-sky`, `.tb-l-galaxy`, `.tb-l-decor`, `.tb-l-halos` o
  `.tb-landmark`: el alto contraste los quita, y lo de `.tb-l-decor` del lienzo vivo se para mientras se elige destino.
- **Animaciones**: clases ya hechas `tb-spin` (`--slow`, `--mid`, `--fast`, `--worm`, `--rev`), `tb-bob` (`--slow`, `--b`),
  `tb-blink`, `tb-beat`, `tb-ping`, `tb-zz`, y `tga-twinkle` de `art.css`. Las propias, en el CSS del mapa.
- **Sin texto en inglés** y sin atributo `style` ni `<style>` (CSP estricta): estilos por clase o por atributos SVG.

**`icon(K, kind, { pack, pair, n })`** → los nodos de una casilla suelta con el aspecto del mapa, en una caja de 112×116
centrada en (0,0), para leyendas y botones de destino (los monta `cellIconEl(kind, { mapa })`). `kind`: `'planet'`,
`'station'`, `'worm'`, `'comet'`, `'lumi'`, `'star'` o `'gate'` (`n` = emblemas que pide la puerta; estos dos los da `sharedIcon`),
y los `kind` de su `legend`.

**`thumb({ size = 160, title })`** → un `<svg>` suelto: la miniatura para la pantalla de elegir mapa. Ligera (el estelar:
29 nodos), **sin animaciones** y reconocible a 160 px de ancho **por su silueta**, no por el color. Proporción 1500×1080. Las estaciones, con
los tres tonos de `THUMB_TONES`: nada de un color por estación (seis puntos de colores alrededor de un centro recuerdan a otro juego).

**`palette`**: `{ sky: [tres colores del fondo], path, edge, accent, glow }`. La usa la miniatura y quien quiera teñir la
tarjeta del mapa.

**CSS propio** (`/css/tablero-<id>.css`): todo bajo `.tb-mapa-<id>` (la clase que lleva el tablero; la raíz de la pantalla
lleva `data-mapa="<id>"`) o con clases `tb-<id>-*`. «Menos movimiento» (`.reduce-motion .tb-board * { animation: none }`),
la pausa (`.tb-board.is-paused`) y el alto contraste de las capas de adorno ya valen para cualquier mapa.

### Lo común, que no se duplica

Fichas (el avatar en su platillo, con color y forma), dado y su tirada, emblemas y siluetas de sello, pasaporte, pistas
de destino con letras (A, B, C…), túnel del remolino y cometa, cámara del móvil, ceremonias (pregunta, emblema, elección
de Lumi, victoria), carteles, capas modales, accesibilidad (teclado, lector de pantalla, «menos movimiento», alto
contraste, «texto grande») y la limpieza al salir (`board.destroy()`, `camera.destroy()`, `releaseSheet()`).

### Lo que tiene que cumplir un mapa nuevo

- `/dev/tablero-mapas.html` dice «Contrato: correcto» y su tablero recién pintado no pasa de **2.000 nodos** (la pantalla
  entera, de 4.000 a 1366×768, también con 6 jugadores; el estelar con 6 planetas: 1.914 y 3.918).
- Se reconoce sin depender del color; «menos movimiento» deja **0 animaciones**; alto contraste; «texto grande»; teclado.
- En reposo, del orden de 40 animaciones (el estelar: 26 en el tablero), **solo `transform` y `opacity`**, sin filtros, y
  ninguna en el lienzo fijo.
- Cinco disposiciones: 1366×768, 1920×1080, 820×1180, 390×844 y 360×640, y 844×390.
- Sin errores de consola, tampoco con `node tools/dev-static.mjs <puerto> --strict-csp`.
- Vale para 3, 4 o 6 planetas cualesquiera de los 28 (nombres largos, estilos repetidos, planetas sin colores).
- Nada del aspecto de ningún juego de mesa comercial (ni rueda con radios, ni porciones que se encajan, ni sus colores).
- Los otros mapas no cambian: sus capturas de referencia siguen saliendo idénticas.

### Cómo se elige mapa

```js
import { MAPS, loadMap, boardLayout, boardSpec, boardEl, mapThumbEl } from '/js/art/tablero.js';

MAPS;                                              // [{ id: 'estelar', name: 'Mapa estelar', blurb, article }, { id: 'solar', … }, { id: 'juguete', … }]
await loadMap('solar');                            // módulo y estilos; el estelar ya está cargado siempre
const spec = boardSpec(boardLayout({ mapa: 'solar', vertical: esMovil, planets: packs.length }), packs);
const board = boardEl(spec);                       // sabe qué mapa es por spec.mapa
tarjeta.append(mapThumbEl('solar', { size: 160 })); // la miniatura, para sortear o votar
```

Sin `mapa`, `boardLayout()` da el estelar, como antes de que hubiera varios mapas.

## Elegir mapa

Al crear la sala se decide cómo sale el mapa: **sorteo**, **votación** o **un mapa concreto**. Las piezas de ese momento
están hechas (arte y demo; el motor online vendrá después) y valen para cualquier número de mapas del registro: usan
`MAPS`, `loadMap()` y la miniatura que da cada mapa (`mapThumbEl`). Comprobado con 3 mapas y con 5.

| Archivo | Qué es |
|---|---|
| `public/js/art/tablero/eleccion-reglas.js` | Las **cuentas**, puras, sin DOM y sin imports (se cargan en Node): recuento, empates, sorteo y los saltos de la luz. Están en `shared/tablero/` con `reglas.js`: el recuento y el sorteo los hace el **servidor**. |
| `public/js/art/tablero/eleccion.js` | Las **piezas** (capas HTML): la de crear sala, la votación, el sorteo y la presentación. Reexporta las reglas. No se reexporta desde la fachada `tablero.js`: se importa de aquí. |
| `public/css/tablero-eleccion.css` | Sus estilos (clases `tb-el-*`). Se enlaza después de `tablero.css`. |
| `public/dev/tablero-eleccion.js` | El pegamento de la **demo**: la pantalla de crear sala de mentira, los votos simulados y los trucos de prueba. Sirve de guion para la vista real. |

### Las piezas (`/js/art/tablero/eleccion.js`)

- **`loadMaps(ids?)`** → `Promise<[{ id, name, blurb, article }]>`. Carga los mapas del registro (módulo, estilos y
  miniatura), en su orden. Hay que esperarla antes de montar nada. Un mapa que no carga se queda fuera y la elección
  sigue con los demás.
- **`mapChoiceEl({ maps, modo, mapa, clase, title, onChange })`** → la **pieza para quien crea la sala**: «¿En qué mapa
  jugáis?» con tres maneras (Sorteo · Votación · Elegir yo) y, debajo, las tarjetas de los mapas (miniatura, nombre y una
  línea). Con «Elegir yo» se toca una; tocar una tarjeta en cualquier momento ya es «Elegir yo». Son botones de opción
  de verdad. `el.value` → `{ modo: 'sorteo' | 'voto' | 'fijo', mapa }` (`mapa` solo cuenta con `'fijo'`); `el.set(v)`.
  `clase: true` cambia los textos para el profe («Vota toda la clase»). Se puede meter en cualquier formulario.
- **`mapVote(host, { maps, players, me, view, total, seconds, onVote, onTimeUp, onEndNow })`** → la **escena de
  votación**, a pantalla completa. Tres vistas (`view`):
  - `'jugadores'` (sala de 2 a 6): sobre cada tarjeta, los avatares de quienes la han votado (con el aro de su color **y**
    la chapa de su forma; con tres votos o menos, también su nombre), cuántos votos lleva y, abajo, quién falta por votar.
  - `'pizarra'` (clase): aquí no vota nadie; por cada mapa, un contador y una barra que crece, cuántos han votado y cuántos
    faltan, y el botón del profe «Terminar la votación» (si se pasa `onEndNow`). **No se ve el voto de nadie.**
  - `'alumno'`: el ordenador de cada alumno; toca su mapa y ve solo su voto. El recuento sale al cerrar.

  La escena **no decide nada**: enseña. Métodos: `setVote(i, mapId)` (el jugador `i` vota o cambia; su avatar salta de
  tarjeta), `setCounts(counts, voted, total)` (pizarra y alumno: solo totales), `setMine(mapId)`, `start(seconds)` (la
  cuenta atrás visible), `endIn(ms)` (la acorta), `left()`, `close(result, { hops, onHop })` y `destroy()`.
  `close(result)` cuenta el final: **recuento** → si hay empate, «**¡Empate! Lo decide la suerte**» y la luz salta **solo
  entre los empatados** → mapa elegido; devuelve una promesa que se cumple con el id del mapa.
- **`mapDraw(host, { maps, winner, among, hops, onHop })`** → la **escena de sorteo**: las tarjetas en fila y una luz
  dorada que salta de una a otra, cada vez más despacio, hasta pararse en `winner` (13 saltos, 2,8 s); las demás se quedan a media luz. No es una
  ruleta ni gira nada. Con «menos movimiento» el resultado sale directamente. `onHop` sirve para el sonido.
- **`mapReveal(host, { map, how, button, auto })`** → la **presentación**: «¡Viajáis por el Sistema solar!», la miniatura
  en grande, su línea y el botón «¡Empezar el viaje!». `how` (`'sorteo'`, `'voto'`, `'empate'`, `'nadie'`, `'fijo'`)
  cambia el rótulo de arriba. Se cumple al pulsar el botón o, con `auto` (ms), sola (`button: false` para quien solo espera).
- **`mapTitle(map)`** → el nombre con su artículo para meterlo en frases («el Sistema solar», «la Feria de Carnaval»).
  Usa `map.article`, que cada mapa trae en sus datos. `sceneShell()` es el armazón común de las escenas.
- De las reglas: `MAP_MODES`, `VOTE_SECONDS`, `VOTE_SECONDS_CLASS`, `VOTE_GRACE_MS`, `tallyVotes(ids, votos)`,
  `tallyCounts(ids, totales)`, `resolveVote(ids, votos, rnd)`, `resolveChoice({ modo, mapa }, ids, rnd)` (solo `'sorteo'` o `'fijo'`;
  con otro modo lanza un error),
  `pickMap(candidatos, rnd)`, `drawHops(candidatos, ganador, rnd)` y `drawTimes(n)`.

Las escenas ocupan todo su `host` (sustituyen lo que hubiera), llevan el foco a su título y dicen lo importante por una
región viva (el voto propio, el de los demás, «quedan 5 segundos», el recuento, el empate y el mapa que sale).

```js
import { loadMaps, mapChoiceEl, mapVote, mapDraw, mapReveal, resolveVote, resolveChoice, drawHops, VOTE_SECONDS, VOTE_GRACE_MS } from '/js/art/tablero/eleccion.js';

const maps = await loadMaps(), ids = maps.map((m) => m.id);
// 1 · al crear la sala
const pieza = mapChoiceEl({ maps });  formulario.append(pieza);  // …pieza.value → { modo, mapa }

// 2 · votación (lo que hoy hace la demo y mañana dirá el servidor)
const votos = new Map();
const escena = mapVote(host, { maps, players, me: yo, onVote: (id) => { votos.set(yo, id); enviar(id); }, onTimeUp: cerrar });
escena.start(VOTE_SECONDS);
alLlegarVoto((i, id) => { votos.set(i, id); escena.setVote(i, id); if (votos.size === players.length) escena.endIn(VOTE_GRACE_MS); });
async function cerrar() {
  const r = resolveVote(ids, votos, azar);                       // { counts, voted, leaders, tie, nobody, drawn, winner }
  await escena.close(r, { hops: r.drawn ? drawHops(r.leaders, r.winner, azar) : undefined });
  escena.destroy();
  await mapReveal(host, { map: maps.find((m) => m.id === r.winner), how: r.nobody ? 'nadie' : r.tie ? 'empate' : 'voto' });
  empezarPartida(r.winner);                                      // loadMap ya está hecho: boardLayout({ mapa: r.winner, … })
}

// 3 · sorteo
const { winner } = resolveChoice({ modo: 'sorteo' }, ids, azar);
await mapDraw(host, { maps, winner, hops: drawHops(ids, winner, azar) });
await mapReveal(host, { map: maps.find((m) => m.id === winner), how: 'sorteo' });
```

### Las reglas fijadas

Las marcadas **(provisional)** se han fijado para que la demo funcione: **las decide el dueño**.

| Regla | Cómo queda |
|---|---|
| Maneras | Sorteo, votación o mapa concreto (decisión del dueño). La pieza de crear sala propone **Sorteo** al abrirse **(provisional)**. |
| Duración de la votación | **15 s** entre jugadores (`VOTE_SECONDS`) y **25 s** en una clase entera (`VOTE_SECONDS_CLASS`) **(provisional)**. La cuenta atrás es un número y una barra azul que al final se vuelve dorada: ni rojo ni parpadeos ni sirenas. |
| Un voto por persona | Cada uno tiene un voto: el **último** que dio. Se puede **cambiar** todas las veces que se quiera hasta que la votación se cierra. Tocar otra vez el mismo mapa **no** lo quita (un toque doble no deja sin voto): no hay manera de retirar el voto, solo de cambiarlo **(provisional)**. |
| Quien no vota | **No cuenta**: el recuento se hace solo con los votos dados («Han votado 3 de 4»). |
| Fin anticipado | Cuando han votado **todos**, la votación se cierra a los **2 s** (`VOTE_GRACE_MS`), y en esos 2 s aún se puede cambiar **(provisional)**. En clase, además, el profe puede cerrarla cuando quiera («Terminar la votación»). |
| Quién gana | El mapa **con más votos** (no hace falta mayoría). |
| Empate | Si empatan varios en cabeza, se anuncia «¡Empate! Lo decide la suerte» y se sortea **solo entre los empatados**, todos con la misma probabilidad. |
| Nadie vota | «Nadie ha votado. ¡Lo decide la suerte!»: **sorteo entre todos** los mapas. |
| Sorteo | Todos los mapas con la misma probabilidad. El ganador se decide **antes** de la animación (lo hará el servidor); la luz solo lo cuenta: 13 saltos en 2,8 s, nunca dos seguidos en la misma tarjeta. Con «menos movimiento» sale directo. |
| Clase | Votan hasta 40 alumnos, cada uno en su ordenador. La pizarra enseña **totales en directo** (contador y barra por mapa, con la barra entera = toda la clase) y cuántos faltan; **nunca** quién ha votado qué. Enseñar los totales mientras se vota puede arrastrar votos: si el dueño prefiere que solo se vea «han votado 23 de 31» hasta el final, es un cambio pequeño **(provisional)**. |
| Presentación | Tras decidirse, «¡Viajáis por…!» con el mapa en grande y un botón para empezar. En la partida online lo lógico es que lo pulse quien creó la sala o que pase sola a los pocos segundos (`auto`) **(provisional)**. |
| Un solo mapa disponible | No se pregunta nada: se juega en ese. |
| Otra partida | Tras la victoria se vuelve a la elección de mapa **con la misma manera** (otro sorteo, otra votación); si se entró directo a un mapa, a «¿En qué mapa jugáis?» **(provisional)**. |
| En un solo ordenador (pasándose el turno) | La votación está pensada para que cada uno vote en su pantalla. Con una sola pantalla lo razonable es ofrecer solo sorteo o elegir. **Sin decidir**: lo decide el dueño al hacer el motor. |

### La demo (`/dev/tablero.html`)

- Sin parámetros: el flujo entero, «¿En qué mapa jugáis?» → sorteo o votación → «¡Viajáis por…!» → la partida. Tras la
  victoria, «Jugar otra vez» vuelve a la elección de mapa.
- `?eleccion=crear|sorteo|voto|fijo`: directo a esa manera (`crear`: el flujo entero; `fijo`: la pieza con «Elegir yo»).
- `?mapa=<id>`: salta la elección y va directo al tablero. Las direcciones de escena de antes (`?demo=`, `?estado=` o
  `?limpio=1`, sin `?eleccion=`) siguen yendo directas al mapa estelar: son las de las capturas de referencia.
- `?clase=1`: la votación en la **pizarra** de una clase, con votos simulados (`?alumnos=31`, de 2 a 40);
  `?clase=alumno`: lo que ve cada alumno. `?segundos=N` cambia lo que dura.
- `?empate=1|todos|nadie` fuerza un empate entre dos mapas, entre todos, o que no vote nadie. Lo mismo hacen los botones de
  «Trucos» de la votación (Forzar empate · Empate entre todos · Que nadie vote · Terminar ya), que `?limpio=1` esconde.
- `?gana=<id>` fija lo que decide la suerte (sorteo y desempates); con `?eleccion=fijo` va directo a presentar ese mapa.
- `?parar=recuento|empate|luz|elegido|presentacion` deja la escena quieta en ese momento (capturas). `?semilla=N` hace
  repetibles los votos simulados y el sorteo. `?jugadores=2..6`, `?calma=1`, `?contraste=1`, `?grande=1`, como siempre.
- Los votos de los demás se simulan: cada uno tarda lo suyo (entre 1,3 y 9,5 s), uno de cada cuatro cambia de idea y
  alguno no llega a votar. `globalThis.__tableroEleccion` deja la escena a mano para las pruebas.

## Cuánto dura una partida (medido)

> **CAMBIADO el 24-dic-2026 por la tarde**, después de que el dueño probara la demo: a una estación se llega con el número **justo**. Pararse queda
> como «partida rápida», una opción de la sala apagada de serie. Con las sorpresas, los objetos y las dos preguntas del juego online, clavar el número da
> 27, 33 y 42 minutos con 4 jugadores (3, 4 y 6 emblemas); con partida rápida, 23, 27 y 35. Lo que sigue se midió antes, sin nada de eso.

**Las reglas de la partida rápida** (24-dic-2026): se puede **parar** en una estación que te falta aunque el dado saque de más, y quien
**falla** en ella puede **volver a intentarlo** en su siguiente turno, con otra pregunta y sin tirar. Se prometen unos **30, 35 y 45 minutos** con 4 jugadores
para 3, 4 y 6 emblemas; con las dos reglas sale algo menos.

**Cómo está medido.** Simulación sin navegador con los datos y las reglas de verdad (`boardSpec`, `turnStart`, `reachable`, `landing`), 3.000
partidas por mapa y caso, media de los tres mapas. 4 jugadores, 70 % de aciertos y un jugador «de primaria»: la mitad de las veces hace lo que más le
conviene y la otra mitad, algo al azar (así, vuelve a intentarlo tres de cada cuatro veces). **Turno** = cada vez que le toca a alguien. **Minutos**: 12 s
por tirada (dado, elegir, mover) y 18 s por pregunta; volver a intentarlo son solo los 18 s. Es una estimación, no un cronómetro con niños.

| 4 jugadores | 3 emblemas | 4 emblemas | 6 emblemas |
|---|---|---|---|
| Antes (llegada justa, sin reintento) | 107 turnos · 53 min | 131 turnos · 64 min | 176 turnos · 85 min |
| Solo pudiendo pararse | 58 turnos · 29 min | 68 turnos · 33 min | 90 turnos · 44 min |
| **Partida rápida: pararse y volver a intentarlo** | **53 turnos · 26 min** | **63 turnos · 30 min** | **82 turnos · 39 min** |
| … una de cada diez partidas pasa de | 34 min | 39 min | 49 min |
| … si nadie vuelve a intentarlo nunca | 29 min | 33 min | 44 min |
| … si todos van a por el emblema en cuanto lo ven (9 de cada 10 veces) | 22 min | 25 min | 32 min |
| … jugando siempre lo mejor | 17 min | 20 min | 26 min |
| … todo al azar | 61 min | 67 min | 82 min |
| … con un 50 % de aciertos | 29 min | 35 min | 45 min |
| … con un 90 % de aciertos | 24 min | 27 min | 35 min |

- **Pararse** es lo que deja la partida en la mitad: lo que la alargaba era caer justo en la estación. **Volver a intentarlo** quita otro 10 % y, sobre todo,
  ayuda a quien más falla: con un 50 % de aciertos ahorra un 20 %.
- En una partida de 4 jugadores a 6 emblemas se usa la parada unas 16 veces y el reintento, unas 7.
- Los minutos prometidos quedan **por encima** de la media: hay margen para clases que van despacio.

**Por mapa** (minutos de media, con las reglas del juego):

| | 2 jugadores (3 · 4 · 6 emblemas) | 4 jugadores | 6 jugadores |
|---|---|---|---|
| Estelar | 17 · 19 · 22 | 28 · 32 · 38 | 40 · 44 · 54 |
| Solar | 14 · 17 · 23 | 23 · 29 · 40 | 31 · 40 · 55 |
| Juguete | 16 · 17 · 22 | 26 · 29 · 38 | 35 · 40 · 52 |

**Los tres mapas duran parecido**, salvo el solar a 3 emblemas, que es de un 18 a un 23 % más corto que el estelar.

**Ventaja de salir primero.** Gana quien acierta antes la pregunta final, sin completar la ronda. Con 4 jugadores el primero gana un 27 % de las veces y el
último, un 23 % (lo justo: 25 %); con 6, un 19 % y un 15 % (lo justo: 16,7 %). Es pequeña; se quitó completando la ronda: si llegan
varios, ganan juntos (docs/TABLERO-ONLINE.md §1).

**Lo que se miró y no se hizo** (con las reglas de antes): dar otra tirada al acertar no acorta la partida (menos turnos, pero más largos); tres cometas más casi no
se notan; y ganar el emblema también desde las casillas vecinas la dejaba parecida a poder pararse, con una regla más que explicar.

## El mapa «juguete»: Circuito de juguete

Hecho (datos, aspecto, estilos y miniatura). Archivos: `public/js/art/tablero/mapas/juguete-datos.js`, `juguete.js` y
`public/css/tablero-juguete.css`. Se ve en `/dev/tablero.html?mapa=juguete`.

- **Qué es.** Un tablero de juguete sobre una mesa de juegos: marco de madera, tapete y un circuito de raíles de madera
  en forma de **ocho**. Las casillas son botones de caramelo con la pegatina de su planeta (la silueta de su sello); las
  estaciones van encajadas en una corona dentada que gira; los remolinos son peonzas de aspas; los cometas van sobre un
  muelle; Lumi asoma de su caja sorpresa; el dado descansa en un cuenco junto a una maquinaria de cuerda (tres ruedas
  que engranan y su llave). Con 3 y 4 planetas, los sitios que quedan libres son de juguetes con nombre (El Robot de
  Cuerda, El Cohete Saltarín, La Torre de Cubos).
- **Forma.** 35 casillas: el **cruce** (id 0, una plataforma giratoria: la salida), dos lazos de 15 (1-15 a la derecha,
  16-30 a la izquierda), una **rampa dorada** de 3 (31-33) y la Gran Estrella (34), que vive dentro del lazo de la
  izquierda. Hay **una sola puerta dorada**, en la punta de ese lazo (id 23). Estaciones: 21, 2, 6, 10, 29 y 25 (con 4
  planetas, las cuatro esquinas: 21, 6, 10, 25; con 3: 21, 6 y 29). Remolinos: 8 ↔ 22 (rayo) y 14 ↔ 24 (corazón).
  Cometas: 12 y 19. Lumi: 5 y 26. De pie es el mismo mapa transpuesto (un ocho derecho, con la Gran Estrella arriba).
- **El cruce.** Quien **pasa** por la plataforma giratoria sigue recto, de un lazo al otro, como un tren; quien **empieza** su
  turno en ella elige entre sus cuatro caminos. No es una regla aparte: la casilla lleva `through` y lo entiende la regla común.
  Así casi siempre hay dos destinos justos, como en el mapa estelar, y cuatro solo desde el cruce; las paradas en estaciones suman (seis como mucho). La ayuda del mapa lo explica
  (`legend`, con el icono `'hub'`).
- **Duración.** Ver «Cuánto dura una partida»: entre igual y un 12 % menos que el estelar.
- **El tren** es su sorpresa: ver «El tren del circuito», aquí debajo.
- **Al empezar**, 4 o más fichas se colocan en dos filas hacia el lazo del dado (`crowd`), para no tapar la Gran Estrella.
- **Túneles.** Exporta `tunnelD()`: el arco entre dos peonzas salta por fuera del circuito, más alto cuanto más lejos.
- **Peso.** Tablero recién pintado, sin fichas: de 1.256 a 1.347 nodos; miniatura, 31. En reposo, unas 36 animaciones
  en el tablero, solo `transform` y `opacity`, ninguna en el lienzo fijo; las coronas de las estaciones que ya ha ganado
  quien juega se paran.

### El tren del circuito

> **«Cada dos rondas, el tren recorre la vía encendida y lleva a cada uno a su próxima estación.»**
> La palanca: **«Si pasas por el cruce, tú eliges qué vía se enciende.»**

Cambiado el 27-dic-2026: el de antes salía después de cada turno, avanzaba 3 casillas y solo recogía a quien pillaba y le faltaba la próxima estación. No se
entendía. Las reglas exactas son funciones puras en `shared/tablero/mecanicas.js` («Juguete: el tren»).

- **Dos vías**, los dos lazos del ocho, que se juntan en el cruce. Hay siempre UNA encendida (`trip.train.lever`; al empezar, la izquierda). El tren espera en una
  estación de esa vía, la 21 o la 6 (`TRAIN_HOME`; lo son con 3, 4 y 6 emblemas), y va siempre en el mismo sentido: 1 → 15 → cruce, o 16 → 30 → cruce.
- **Sale cada dos rondas**, al acabar la 2, la 4, la 6… El número es `RULES.train.every`, y de él sale todo lo demás, también las frases; `trainRound(ronda)` dice en cuál sale el próximo. Da **una vuelta entera** (`trainPath()`, 16 pasos) y acaba donde empezó. Como sale de una estación y termina en ella, en
  esa vuelta cabe el viaje de cualquiera, suba donde suba: no hay segundas vueltas ni nadie se queda a medias.
- **Lleva a todo el que está en la vía encendida** hasta la estación que tiene delante (`trainStop()`), le falte ese emblema o no. No pregunta ni da nada: si le falta el emblema, en su próximo
  turno se lo puede jugar sin tirar, como siempre que se empieza en una estación (`turnStart()`).
- **La palanca** la mueve quien pasa por el cruce o cae en él (`crossesSwitch()`), nada más llegar y antes de su pregunta, viendo a quién se llevaría cada vía (`leverSides()`). Se pregunta siempre,
  salvo en la última ronda; en una ronda en la que no sale el tren aún no se sabe a quién llevará, y los botones dicen por qué estaciones pasa cada vía (`leverWait()`). Vale la última que se ponga antes de que salga el tren.
- **Billetes** (`trainRides()`): solo en la ronda en que sale. Los tienen quienes ya han jugado esta ronda y están en la vía encendida. A quien aún no ha tirado no se le pone: se va a mover.
  Mientras alguien elige vía mandan los de `leverSides()`: esa persona puede estar de paso, en un remolino o un cometa. Quien ya ha saltado por un remolino lleva el de donde está.

| Los bordes | Qué pasa |
|---|---|
| Está en el cruce | Es de las dos vías: lo lleva siempre, a la primera estación de la encendida |
| Está en una estación, suya o no | Se queda |
| Acaba de pasar una estación | A la siguiente de su vía; pasada la última, da la vuelta por el cruce hasta la primera **del mismo lazo** |
| Varios en la misma casilla | Van juntos |
| Descansa o se le ha caído la conexión | Lo lleva igual (como la órbita) y, si vuelve, sigue desde ahí. A quien se ha ido de la sala, no |
| Tiene todos los emblemas | Sube como los demás, y la **puerta dorada** es también una parada: ahí se baja, y si ya está en ella se queda |
| Está en la rampa dorada o en la Gran Estrella | Por ahí no pasa el tren |
| Cae en un remolino | Cuenta la casilla a la que salta (`restsAt()`) |
| Última ronda (alguien ha ganado o se ha acabado el reloj) | Ya no sale, como la órbita y la ballena. Quien pasa por el cruce no elige |
| Al acabar la ronda toca también minijuego | Primero el tren, luego el minijuego |
| Nadie en la vía encendida | Da la vuelta vacío, más deprisa |

**Qué se ve** (`art/tablero/sorpresas/tren.js`; los dibujos, en `tren-piezas.js`). Con solo mirar el mapa se sabe qué vía está encendida, a quién llevará el tren, a dónde y cuándo sale:

- **La vía encendida** tiene los dos bordes dorados y con bombillas; la apagada, la madera en sombra y las bombillas sin luz (en alto contraste, solo la encendida lleva borde). La palanca, junto
  al cruce, tiene una flecha que se ilumina hacia ella.
- **El andén**, dentro de cada lazo: ahí espera el tren, y su cartel dice cuándo sale («Sale en la ronda 4»; en esa ronda, «Sale en 3 turnos», «Falta 1 turno», «¡Ya sale!»; en la última ronda, «Ya no sale»). Con la sorpresa
  encendida, el mapa deja ese hueco sin juguete.
- **El billete**, en la ronda en que sale, encima de cada ficha que va a viajar, con el planeta de su estación, y un camino de puntos hasta ella: uno por estación, aunque vayan varios. Mientras se elige destino se esconde.
- **El viaje** (8 s; vacío, 2,6): silbato y la otra mitad del mapa en penumbra · la vuelta entera, despacio donde lleva gente y ligera donde no · cada cual sube de un salto al pasar y baja en su
  estación · el tren vuelve al andén y un cartel dice «Naira → Cronos · Leo → Vital». Sin nadie: una vuelta a toda prisa, un guiño y «¡Nadie a bordo!».
- **La primera vez** (3,4 s más), antes de salir, un dibujo que se mueve con la regla de arriba, que es la única frase (`TRAIN_RULE`).
- **Los dos botones de la palanca**: el ocho con ese lazo encendido (`leverEl`) y las caras de quienes se llevaría con su estación (`ridesEl`). Al mirar uno, el mapa entero lo enseña (`aim`).
- **Con «menos movimiento»** nada viaja: el dibujo de la primera vez está quieto, las fichas aparecen en su estación con un aro y el cartel se queda todo el tiempo.

**Medido** (27-dic; simulación con las reglas de verdad: número justo, solo contesta quien tira, 70 % de aciertos y la mitad de las veces eligiendo lo mejor; 1.200 partidas por caso con 2 y 4
personas y 700 con 6). En cada celda, 3 · 4 · 6 emblemas. Los minutos usan los supuestos de siempre (12 s por tirada, 18 s por pregunta) y 7 s por viaje: sirven para comparar, no para prometer.

| | Rondas | Minutos | Viajes por persona | Emblemas ganados tras llegar en tren |
|---|---|---|---|---|
| 2 personas · el tren de antes | 14,0 · 16,3 · 21,1 | 19 · 22 · 29 | 1,3 · 1,3 · 1,6 | 38 · 31 · 24 % |
| 2 personas · cada ronda | 12,6 · 14,7 · 18,6 | 17 · 19 · 25 | 4,9 · 5,3 · 6,0 | 68 · 48 · 44 % |
| **2 personas · cada dos rondas** | **13,4 · 15,6 · 20,3** | **18 · 20 · 27** | **2,8 · 3,0 · 3,5** | **48 · 35 · 29 %** |
| 4 personas · sin tren | 13,7 · 16,1 · 20,8 | 32 · 37 · 49 | 0 | 0 |
| 4 personas · el tren de antes | 10,9 · 13,2 · 17,3 | 26 · 32 · 42 | 1,8 · 1,9 · 2,4 | 59 · 46 · 38 % |
| 4 personas · cada ronda | 10,6 · 12,6 · 16,4 | 25 · 29 · 39 | 3,9 · 4,4 · 5,1 | 68 · 51 · 45 % |
| **4 personas · cada dos rondas** | **11,6 · 13,4 · 18,0** | **27 · 31 · 43** | **2,3 · 2,5 · 3,0** | **46 · 36 · 29 %** |
| 4 personas · rondas 2, 5, 8… | 11,8 · 13,9 · 18,6 | 28 · 32 · 44 | 1,6 · 1,9 · 2,3 | 37 · 28 · 22 % |
| 6 personas · el tren de antes | 9,7 · 11,7 · 15,9 | 34 · 40 · 56 | 2,0 · 2,2 · 2,7 | 65 · 53 · 43 % |
| 6 personas · cada ronda | 9,8 · 11,7 · 15,6 | 33 · 39 · 52 | 3,5 · 4,0 · 4,8 | 68 · 53 · 45 % |
| **6 personas · cada dos rondas** | **10,6 · 12,6 · 16,8** | **36 · 42 · 57** | **2,1 · 2,3 · 2,8** | **46 · 37 · 29 %** |

- **Sale cada dos rondas** para que siga mandando el dado: en cada ronda, con 3 emblemas, 68 de cada 100 emblemas se ganaban tras llegar en tren; cada dos, de 46 a 48. La partida dura un poco más. A cambio hay que mirar en qué ronda sale: por eso lo dicen el cartel y la palanca.
- **El reparto no cambia** (medido cada ronda). Quien acierta el 50, el 70 y el 90 % gana 15/25/34 de cada 100 a 4 emblemas (con el tren de antes, 16/26/33). El orden de salida, tampoco: con 4 personas el primero gana el 23 % y el último, el 25 o el 26 % (lo justo, 25).
- **Lo que cuesta.** Como lleva a todos sin mirar si les conviene, de 2 a 3 viajes y medio de cada 10 dejan a alguien más lejos de lo que busca, unos 3 pasos.
- **La puerta como parada**: sin ella, a quien ya los tiene todos el tren lo sacaba de delante de la rampa.

## El mapa «solar»: Sistema solar

Hecho (datos, aspecto, estilos y miniatura). Archivos: `public/js/art/tablero/mapas/solar-datos.js`, `solar.js` y
`public/css/tablero-solar.css`. Se ve en `/dev/tablero.html?mapa=solar`. Sale de la dirección de arte «Sistema solar con
profundidad».

- **Qué es.** Un sistema solar visto en perspectiva: **dos órbitas** de plataformas que flotan alrededor de la Gran
  Estrella, unidas por **dos puentes de luz** con barandillas, faroles y flechas que corren hacia donde van. Lo de delante es
  mayor que lo del fondo y lo tapa. Los planetas de la órbita grande flotan por fuera, en las esquinas; los de la pequeña, a los
  lados. Con 3 y 4 planetas, los sitios libres son de parajes con nombre (La Estación Espacial, Las Rocas Bailonas, El Satélite
  Cotilla).
- **Forma.** 37 casillas: la **órbita grande** (ids 0-19), la **órbita pequeña** (20-29), dos **puentes de un solo sentido** de una
  casilla, uno que entra (30: de la 6 a la 23) y otro que sale (31: de la 28 a la 16), la **rampa dorada**, que sube en espiral
  (32-35), y la Gran Estrella (36). **Una sola puerta dorada**, delante de la órbita pequeña (25). Salida: la 0, al fondo.
  Estaciones, con 6 planetas: 3, 7, 13 y 17 en la órbita grande y 22 y 27 en la pequeña; con 4 planetas, las casillas 3, 13, 22 y 27; con 3, las 13, 22 y 27 (siempre las dos de la pequeña, para que el giro sirva). Remolinos: 9 ↔ 24 (rayo) y 19 ↔ 20 (corazón), que saltan de
  órbita. Cometas: 1, 11 y 29. Lumi: 5 y 15.
- **Los puentes** desembocan «hacia delante» (`through`), así que una tirada da uno, dos o tres destinos justos (hasta seis contando las paradas) y, con todos los emblemas, cuatro
  como mucho. La ayuda del mapa los explica (`legend`, icono `'bridge'`).
- **Dos destinos con el mismo nombre** se distinguen por lo que se ve: «Órbita grande», «Órbita pequeña», «Por el puente».
- **De pie** es el mismo mapa en vertical: ids, enlaces y tipos no cambian. El dado descansa junto a la Gran Estrella, para que en el
  móvil quepan a la vez la ficha y el dado.
- **Profundidad sin casillas pequeñas.** Las órbitas son elipses y las casillas crecen de atrás adelante, pero ninguna baja del
  tamaño del mapa estelar (40). Al elegir el sitio de cada planeta se cuenta con la cúpula de una ficha encima de su estación.
- **Duración.** Ver «Cuánto dura una partida»: como el estelar a 6 emblemas; un 10 % menos a 4 y un 20 % menos a 3.
- **Túneles.** Exporta `tunnelD()`: una espiral sobre el plano de una órbita a la otra.
- **Peso.** Tablero recién pintado, sin fichas: de 1.451 a 1.588 nodos; miniatura, 36. Pantalla entera a 1366×768 con 6 planetas:
  3.286 nodos (3.598 con 6 jugadores). En reposo, 25 animaciones en el tablero, solo `transform` y `opacity`, ninguna en el lienzo
  fijo.

## Cómo añadir un mapa de temporada (Carnaval, Navidad…)

1. **Los datos**, `shared/tablero/mapas/carnaval-datos.js` (y su `export *` en `public/js/art/tablero/mapas/`): copia la forma de uno que ya exista (`estelar-datos.js` es el más sencillo) y cambia las
   casillas. Con `id`, `name`, `article` y `blurb` propios. Solo importa de `../reglas.js`.
2. **El aspecto**, `mapas/carnaval.js`: `paint()`, `icon()`, `thumb()` y `palette`, con las piezas comunes de `piezas.js`.
3. **La hoja de estilos**, `/css/tablero-carnaval.css`, toda bajo `.tb-mapa-carnaval` o `tb-carnaval-*`.
4. **Dos líneas**: en `ALL` (`mapas/datos.js`) y en `LOADERS` (`mapas/index.js`). La elección de mapa lo recoge sola.
5. **Comprobar**: `/dev/tablero-mapas.html` dice «Contrato: correcto» (como mucho 4 destinos justos por tirada y 6 contando paradas, nada de quedarse sin sitio);
   una partida entera; las seis pantallas; «menos movimiento», alto contraste y texto grande; y la simulación de duración: que no
   se aleje más de un 15-20 % del estelar.

**Lo que todavía no existe** para que un mapa salga solo en sus fechas o se gane: el registro ofrece **siempre** todos los mapas. Hará
falta que el servidor diga qué mapas están disponibles hoy en esa sala (por fecha, o porque alguien lo ha ganado) y pasar esa lista a
`loadMaps(ids)`, que ya la admite. Un mapa retirado tiene que seguir en el código mientras pueda haber partidas empezadas en él. Y si
llegan a ser más de cinco, separar las miniaturas en un módulo ligero: hoy, para enseñarlas, la elección carga todos los mapas.

## Lo que tiene que confirmar el dueño

- **Duración**: las dos reglas nuevas ya están puestas (parar y volver a intentarlo). Los 30, 35 y 45 minutos prometidos salen por encima de lo medido (26, 30 y 39):
  ¿se dejan, con margen, o se ajustan cuando jueguen niños de verdad?
- **Salir primero** da una pequeña ventaja: ¿se completa la ronda?
- **Elección de mapa**, lo marcado como *(provisional)* en «Las reglas fijadas»: 15 y 25 segundos, los 2 segundos finales, que el
  voto se cambie pero no se retire, sorteo como manera propuesta, totales a la vista en la pizarra, quién pulsa «¡Empezar el viaje!» y
  qué pasa al jugar otra partida.
- **En un solo ordenador**: ¿solo sorteo o elegir?
- **Formas nuevas**: la del solar no es la de la dirección que vio (dos órbitas con puentes de un solo sentido y estaciones
  también dentro), y la regla del cruce del juguete.
- **Nombres y textos**: «Circuito de juguete», «Puente de luz», «Cruce», las descripciones y los de los rincones (El Robot de Cuerda,
  La Estación Espacial…).

## Lo que queda para el motor online

- **Mudar a `shared/`** los archivos puros: hecho. El contrato del motor es docs/TABLERO-ONLINE.md y manda sobre esta lista.
- **El servidor manda**: mira cómo empieza el turno con `turnStart()`, tira el dado, calcula los destinos con `reachable()` y los emblemas del jugador, acepta uno, mueve y dice qué toca con `landing()`; cuenta los
  votos con `resolveVote()` y sortea con `resolveChoice()`. Por la red viajan el id del mapa y los de los planetas; cada pantalla rehace el
  tablero con su `vertical`.
- **Votación en red**: mandar `setVote` / `setCounts` a cada pantalla, un reloj común (que mande el servidor) y qué hacer con quien
  se va o llega a media votación. Hoy los votos de los demás son simulados.
- **La vista real** con el guion de `public/dev/tablero.js`, la creación de sala con `mapChoiceEl()`, reconexión a media partida
  (`board.place()` coloca las fichas donde diga el servidor) y el interruptor del profe.
- **Fuera de estos archivos** y pendiente: el aviso de consola del audio de `public/js/core/listen.js` (un `data:` que la política de
  seguridad no deja cargar) y dos cosas de `public/js/ui/trivia.js` que la demo esquiva: `listenKeys()` no se puede dar de baja y
  `AnswerGrid` anima aunque el sistema pida menos movimiento.
