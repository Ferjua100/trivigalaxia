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
| Destinos por tirada (sin emblemas · con todos) | 2 · 3 como mucho | 3 · 4 como mucho | 2 (4 desde el cruce) · 4 como mucho |
| Duración con 4 jugadores, reglas de hoy (3 · 4 · 6 emblemas) | 110 · 138 · 178 turnos (55 · 67 · 86 min) | 105 · 122 · 173 turnos (52 · 61 · 85 min) | 107 · 132 · 177 turnos (53 · 63 · 85 min) |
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
| `public/js/art/tablero/reglas.js` | Datos y reglas **comunes**, puros y sin imports: `tripPacks`, `reachable`, `landing` (qué pasa al caer), `heading`, `twinHints` (cómo distinguir dos destinos iguales), `cellName`, `sampleSpots`, `checkSpec`, `optionStats`, `MAX_OPTIONS`; para hacer un mapa: `cloneCells`, `dealPlanets`, `sampleCurve`, `labelSpot`, `placeOn`; encajes (`boxAt`, `boxHit`, `circleHit`, `outside`, `ribbonSize`, `bodyR`, `textW`, `tokenBox`), `WORM_COLORS`, `WORM_NAMES`, `PLAYER_STYLES`. | No (se importa) |
| `public/js/art/tablero/base.js` | Caja de herramientas de dibujo: `tr`, `nest`, `text`, `outlined`, `italic`, `poly`, `smooth`, `rockD`, `circleD`, `kit`, `h`, `wait`, `calm` y las constantes `TAU`, `RAD`, `FONT`, `FONT_BODY`, `INK`, `NIGHT`, `GOLD`, `GOLD_INK`. | No (se importa) |
| `public/js/art/tablero/piezas.js` | Piezas **comunes**: hoja de símbolos (`usePlanet`, `useLumi`), emblemas y siluetas de sello (`emblemNodes`, `sealD`, `sealMark`, `SEAL_OF`), fichas, dado, `ribbon`, la Gran Estrella (`greatStar`) y mobiliario opcional (`gateNodes`, `gateSign`, `trayNodes`, `startFlag`, `wormMark`, `stationPlanet`). Y lo que pinta igual cualquier mapa: `cellsNode` y `wormsNode` (montan las casillas con los cinco dibujos del mapa), `gateNode` (la puerta con su cartel), `sharedIcon` y `THUMB_TONES`. | No (se importa) |
| `public/js/art/tablero/nucleo.js` | `boardEl()` (tres lienzos, pistas de destino con letras, dado, fichas, etiquetas, efectos, movimientos), `hintNodes`, `cellIconEl`. | No |
| `public/js/art/tablero/camara.js` · `momentos.js` | Cámara del móvil · pasaporte, ceremonias (pregunta, emblema, Lumi, victoria), carteles y capas modales. | No |
| `public/js/art/tablero/mapas/datos.js` | **Los datos de todos los mapas**, puros (se carga en Node: es lo que usará el servidor): `MAPS` (lista ordenada `{ id, name, blurb, article }`), `dataOf`, `mapWords`, `isMap` y el reparto `boardLayout` / `boardSpec` / `reachable`. | Una línea en `ALL` |
| `public/js/art/tablero/mapas/index.js` | **Registro del aspecto**: `loadMap(id)` (carga perezosa del módulo y de su CSS), `mapInfo`, `mapOf`, `mapThumbEl`. Reexporta `datos.js`. | Una línea en `LOADERS` |
| `public/js/art/tablero/mapas/estelar-datos.js` · `estelar.js` | El mapa estelar: sus datos y su aspecto. **Modelo** para los demás. | No (se puede leer e importar) |
| `public/js/art/tablero/mapas/<id>-datos.js` | **Los datos de tu mapa**: puros, sin DOM y sin más import que `../reglas.js` (se cargan en Node tal cual; el día del motor se mudan a `shared/`). | **Sí** |
| `public/js/art/tablero/mapas/<id>.js` | **El aspecto de tu mapa.** Reexporta sus datos (`export * from './<id>-datos.js'`): es el módulo que carga el registro. | **Sí** |
| `public/css/tablero-<id>.css` | **Los estilos propios de tu mapa** (la enlaza `loadMap`, después de `tablero.css`). | **Sí** |
| `public/css/tablero.css` | Estilos comunes y los del mapa estelar. | No |
| `public/dev/tablero.html` + `tablero.js` | Demo jugable: `?mapa=estelar\|solar\|juguete` va directo a ese mapa, `?semilla=N` fija el azar. Sin `?mapa=`, antes va la elección de mapa (ver «Elegir mapa»). | No |
| `public/dev/tablero-mapas.html` + `tablero-mapas.js` | Los mapas uno al lado de otro: miniatura a 160 px, **comprobación del contrato** (`checkSpec` con 3, 4 y 6 planetas, apaisado y de pie) y nodos. Deja el resultado en `globalThis.__tableroMapas`. | No |

Si a un mapa le falta algo de lo común (otra marca de remolino, un gancho nuevo), **no se parchea el núcleo desde el mapa**:
se pide. Así dos mapas se pueden hacer a la vez sin pisarse.

### Lo que exporta un mapa

```js
// ── mapas/solar-datos.js ── DATOS: funciones PURAS, sin DOM; solo importa de '../reglas.js'
//    (el día del motor se muda a shared/ y manda el servidor; hoy ya se puede cargar en Node)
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

**`spec(layout, packs)`** reparte la partida. `packs` son 3, 4 o 6 planetas **cualesquiera** de los 24, ya pasados por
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

**Cómo de abierto puede ser.** Una tirada da como mucho **4 destinos** (`MAX_OPTIONS`) desde cualquier casilla, con y sin
emblemas; ninguna deja a la ficha sin sitio, y ningún camino de 6 pasos pasa dos veces por la misma casilla (nada de anillos de 6
o menos). Si un mapa da más, se cierra con `through` u `oneway`. Lo recorre entero `checkSpec()`.

**`reachable(spec, from, steps, { canEnterArms })`** → `[{ id, path }]`: a dónde llego con N pasos. La regla común
(`reachable` de `reglas.js`) vale para cualquier mapa que cumpla lo de arriba: pasos exactos, sin volver sobre tus pasos,
siguiendo `through` al pasar, al tramo final solo con todos los emblemas, y a la Gran Estrella se llega aunque sobren pasos.
Los tres mapas la usan tal cual; `checkSpec()` valida con ella.

**`landing(spec, id, { emblems })`** (en `reglas.js`) dice qué pasa al **caer**, sin pantalla: `{ ask, pack, emblem, again, jump }`.
La usan la demo y las simulaciones, y el día del motor, el servidor.

**`checkSpec(spec)`** (en `reglas.js`) comprueba todo esto y devuelve la lista de fallos. La página
`/dev/tablero-mapas.html` la pasa a cada mapa con 3, 4 y 6 planetas, en apaisado y de pie: tiene que decir «Contrato: correcto».

### Aspecto: lo que pinta el mapa

**`paint(spec, K)`** → `{ fixed, live, names }`. `K = { fixed, live, top }` son las cajas de pinturas (`kit`) de los tres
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
- Vale para 3, 4 o 6 planetas cualesquiera de los 24 (nombres largos, estilos repetidos, planetas sin colores).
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
| `public/js/art/tablero/eleccion-reglas.js` | Las **cuentas**, puras, sin DOM y sin imports (se cargan en Node): recuento, empates, sorteo y los saltos de la luz. El día del motor se mudan a `shared/` con `reglas.js`: el recuento y el sorteo los hace el **servidor**. |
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

## Cuánto dura una partida (medido; **lo decide el dueño**)

Al dueño se le dijeron unos **15, 25 y 40 minutos** para 3, 4 y 6 emblemas. Con las reglas de hoy sale **más del doble**. No se ha
cambiado ninguna regla: aquí están las cuentas de varias opciones sencillas.

**Cómo está medido.** Simulación sin navegador con los datos y las reglas de verdad (`boardSpec`, `reachable`, `landing`), miles de
partidas por casilla de la tabla, media de los tres mapas (entre ellos se llevan poco: ver abajo). 4 jugadores, 70 % de aciertos
y un jugador «de primaria»: la mitad de las veces elige lo que más le conviene y la otra mitad, al azar. **Turno** = cada vez que
le toca a alguien. **Minutos**: 12 s por tirada (dado, elegir, mover) y 18 s por pregunta; es una estimación, no un cronómetro
con niños.

| Regla (4 jugadores) | 3 emblemas | 4 emblemas | 6 emblemas |
|---|---|---|---|
| **Hoy** | 108 turnos · 54 min | 131 turnos · 64 min | 176 turnos · 85 min |
| Acertar da otra tirada (una por turno) | 68 turnos · 54 min | 82 turnos · 64 min | 109 turnos · 85 min |
| Acertar da otra tirada (hasta dos por turno) | 56 turnos · 54 min | 67 turnos · 63 min | 89 turnos · 85 min |
| Tres cometas más | 96 turnos · 51 min | 115 turnos · 59 min | 157 turnos · 81 min |
| El emblema, también desde las casillas vecinas a la estación | 59 turnos · 29 min | 73 turnos · 35 min | 89 turnos · 43 min |
| **Pararse en una estación que te falta sin tirada justa** | 57 turnos · 28 min | 69 turnos · 34 min | 90 turnos · 44 min |
| Las dos anteriores a la vez | 50 turnos · 25 min | 60 turnos · 29 min | 74 turnos · 36 min |
| Pararse sin tirada justa + otra tirada al acertar (una) | 37 turnos · 29 min | 44 turnos · 34 min | 56 turnos · 44 min |

Lo que enseña la tabla:

- **Lo que alarga la partida es caer justo en la estación.** Quitar eso la deja en la mitad. Es la misma regla que ya tiene la Gran
  Estrella («se llega aunque sobren pasos») y se explica en una frase: *«si pasas por una estación que te falta, puedes parar»*.
- **Dar otra tirada no acorta la partida**: hay menos turnos, pero cada uno dura más y el total de tiradas y preguntas es el
  mismo. Encima, los demás esperan más rato. **Más cometas** casi no se nota.
- Con **2 jugadores**, la mitad larga (hoy 35, 40 y 51 min; parándose, 17, 20 y 25). Con **6**, un tercio más (hoy 70, 84 y
  116 min; parándose, 39, 46 y 61).
- Con un 50 % de aciertos la partida se alarga un 30 %; con un 90 %, se acorta un 20 %. Una de cada diez partidas dura un 35-45 %
  más que la media.

**Recomendación.** Adoptar **«pararse en una estación que te falta sin tirada justa»** y prometer **30, 35 y 45 minutos** con 4
jugadores. Si se quiere acercar más a lo prometido (25, 30 y 35), sumarle el emblema desde las casillas vecinas, aunque es una regla
más que explicar. Los 15 minutos con 3 emblemas y 4 jugadores no salen con ninguna: harían falta un mapa más corto, jugar todos
a la vez o un tope de tiempo con desempate por emblemas. Aviso para cuando se haga: con esa regla el solar y el juguete dan 5 o 6
destinos en unas pocas tiradas (un 3-8 % en el solar, un 1-3 % en el juguete); la tarjeta de turno ya admite seis, pero habría que
subir `MAX_OPTIONS` o recortar.

**Por mapa** (3.000 partidas por caso, el mismo jugador «de primaria» y un 70 % de aciertos; minutos de media):

| | 2 jugadores (3 · 4 · 6 emblemas) | 4 jugadores | 6 jugadores |
|---|---|---|---|
| Hoy · estelar | 35 · 41 · 51 | 55 · 67 · 86 | 73 · 90 · 117 |
| Hoy · solar | 34 · 38 · 52 | 52 · 61 · 85 | 67 · 80 · 116 |
| Hoy · juguete | 34 · 40 · 52 | 53 · 63 · 85 | 69 · 84 · 115 |
| Pudiendo pararse · estelar | 19 · 21 · 25 | 31 · 36 · 44 | 43 · 49 · 60 |
| Pudiendo pararse · solar | 16 · 20 · 26 | 25 · 32 · 45 | 34 · 44 · 62 |
| Pudiendo pararse · juguete | 18 · 20 · 25 | 29 · 33 · 43 | 39 · 44 · 59 |

**Los tres mapas duran parecido** con las reglas de hoy: en 33 casos (3 maneras de jugar, 2, 4 y 6 jugadores, 3, 4 y 6
emblemas, y 50 y 90 % de aciertos) el solar se aleja del estelar un −4 % de media (de −18 % a +12 %) y el juguete, un −3 % (de
−10 % a +3 %).

**Ventaja de salir primero.** Gana quien acierta antes la pregunta final, sin completar la ronda: con 6 jugadores el primero gana
del orden del 17-19 % de las veces y el último, del 15-16 % (lo justo es 16,7 %). Es pequeña; si se quiere quitar, se completa la ronda y
se desempata por puntos. **Sin decidir.**

## El mapa «juguete»: Circuito de juguete

Hecho (datos, aspecto, estilos y miniatura). Archivos: `public/js/art/tablero/mapas/juguete-datos.js`, `juguete.js` y
`public/css/tablero-juguete.css`. Se ve en `/dev/tablero.html?mapa=juguete`.

- **Qué es.** Un tablero de juguete sobre una mesa de juegos: marco de madera, tapete y un circuito de raíles de madera
  en forma de **ocho**. Las casillas son botones de caramelo con la pegatina de su planeta (la silueta de su sello); las
  estaciones van encajadas en una corona dentada que gira; los remolinos son peonzas de aspas; los cometas van sobre un
  muelle; Lumi asoma de su caja sorpresa; el dado descansa en un cuenco junto a una maquinaria de cuerda (tres ruedas
  que engranan y su llave). Con 3 y 4 planetas, los sitios que quedan libres son de juguetes con nombre (El Robot
  Tuercas, El Cohete Saltarín, La Torre de Cubos).
- **Forma.** 35 casillas: el **cruce** (id 0, una plataforma giratoria: la salida), dos lazos de 15 (1-15 a la derecha,
  16-30 a la izquierda), una **rampa dorada** de 3 (31-33) y la Gran Estrella (34), que vive dentro del lazo de la
  izquierda. Hay **una sola puerta dorada**, en la punta de ese lazo (id 23). Estaciones: 21, 2, 6, 10, 29 y 25 (con 4
  planetas, las cuatro esquinas: 21, 6, 10, 25; con 3: 21, 6 y 29). Remolinos: 8 ↔ 22 (rayo) y 14 ↔ 24 (corazón).
  Cometas: 12 y 19. Lumi: 5 y 26. De pie es el mismo mapa transpuesto (un ocho derecho, con la Gran Estrella arriba).
- **El cruce.** Quien **pasa** por la plataforma giratoria sigue recto, de un lazo al otro, como un tren; quien **empieza** su
  turno en ella elige entre sus cuatro caminos. No es una regla aparte: la casilla lleva `through` y lo entiende la regla común.
  Así casi siempre hay dos destinos, como en el mapa estelar, y cuatro solo desde el cruce. La ayuda del mapa lo explica
  (`legend`, con el icono `'hub'`).
- **Duración.** Ver «Cuánto dura una partida»: prácticamente la del estelar.
- **Al empezar**, 4 o más fichas se colocan en dos filas hacia el lazo del dado (`crowd`), para no tapar la Gran Estrella.
- **Túneles.** Exporta `tunnelD()`: el arco entre dos peonzas salta por fuera del circuito, más alto cuanto más lejos.
- **Peso.** Tablero recién pintado, sin fichas: de 1.256 a 1.347 nodos; miniatura, 31. En reposo, unas 36 animaciones
  en el tablero, solo `transform` y `opacity`, ninguna en el lienzo fijo; las coronas de las estaciones que ya ha ganado
  quien juega se paran.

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
  Estaciones: 3, 7, 13 y 17 en la órbita grande y 22 y 27 en la pequeña. Remolinos: 9 ↔ 24 (rayo) y 19 ↔ 20 (corazón), que saltan de
  órbita. Cometas: 1, 11 y 29. Lumi: 5 y 15.
- **Los puentes** desembocan «hacia delante» (`through`), así que una tirada da uno, dos o tres destinos y, con todos los emblemas, cuatro
  como mucho. La ayuda del mapa los explica (`legend`, icono `'bridge'`).
- **Dos destinos con el mismo nombre** se distinguen por lo que se ve: «Órbita grande», «Órbita pequeña», «Por el puente».
- **De pie** es el mismo mapa en vertical: ids, enlaces y tipos no cambian. El dado descansa junto a la Gran Estrella, para que en el
  móvil quepan a la vez la ficha y el dado.
- **Profundidad sin casillas pequeñas.** Las órbitas son elipses y las casillas crecen de atrás adelante, pero ninguna baja del
  tamaño del mapa estelar (40). Al elegir el sitio de cada planeta se cuenta con la cúpula de una ficha encima de su estación.
- **Duración.** Ver «Cuánto dura una partida»: un 4 % menos que el estelar de media.
- **Túneles.** Exporta `tunnelD()`: una espiral sobre el plano de una órbita a la otra.
- **Peso.** Tablero recién pintado, sin fichas: de 1.451 a 1.588 nodos; miniatura, 36. Pantalla entera a 1366×768 con 6 planetas:
  3.286 nodos (3.598 con 6 jugadores). En reposo, 25 animaciones en el tablero, solo `transform` y `opacity`, ninguna en el lienzo
  fijo.

## Cómo añadir un mapa de temporada (Carnaval, Navidad…)

1. **Los datos**, `mapas/carnaval-datos.js`: copia la forma de uno que ya exista (`estelar-datos.js` es el más sencillo) y cambia las
   casillas. Con `id`, `name`, `article` y `blurb` propios. Solo importa de `../reglas.js`.
2. **El aspecto**, `mapas/carnaval.js`: `paint()`, `icon()`, `thumb()` y `palette`, con las piezas comunes de `piezas.js`.
3. **La hoja de estilos**, `/css/tablero-carnaval.css`, toda bajo `.tb-mapa-carnaval` o `tb-carnaval-*`.
4. **Dos líneas**: en `ALL` (`mapas/datos.js`) y en `LOADERS` (`mapas/index.js`). La elección de mapa lo recoge sola.
5. **Comprobar**: `/dev/tablero-mapas.html` dice «Contrato: correcto» (como mucho 4 destinos por tirada, nada de quedarse sin sitio);
   una partida entera; las seis pantallas; «menos movimiento», alto contraste y texto grande; y la simulación de duración: que no
   se aleje más de un 15-20 % del estelar.

**Lo que todavía no existe** para que un mapa salga solo en sus fechas o se gane: el registro ofrece **siempre** todos los mapas. Hará
falta que el servidor diga qué mapas están disponibles hoy en esa sala (por fecha, o porque alguien lo ha ganado) y pasar esa lista a
`loadMaps(ids)`, que ya la admite. Un mapa retirado tiene que seguir en el código mientras pueda haber partidas empezadas en él. Y si
llegan a ser más de cinco, separar las miniaturas en un módulo ligero: hoy, para enseñarlas, la elección carga todos los mapas.

## Lo que tiene que confirmar el dueño

- **Duración**: si se adopta «puedes pararte en una estación que te falta» y qué minutos se prometen (recomendado: 30, 35 y 45).
- **Salir primero** da una pequeña ventaja: ¿se completa la ronda?
- **Elección de mapa**, lo marcado como *(provisional)* en «Las reglas fijadas»: 15 y 25 segundos, los 2 segundos finales, que el
  voto se cambie pero no se retire, sorteo como manera propuesta, totales a la vista en la pizarra, quién pulsa «¡Empezar el viaje!» y
  qué pasa al jugar otra partida.
- **En un solo ordenador**: ¿solo sorteo o elegir?
- **Formas nuevas**: la del solar no es la de la dirección que vio (dos órbitas con puentes de un solo sentido y estaciones
  también dentro), y la regla del cruce del juguete.
- **Nombres y textos**: «Circuito de juguete», «Puente de luz», «Cruce», las descripciones y los de los rincones (El Robot Tuercas,
  La Estación Espacial…).

## Lo que queda para el motor online

- **Mudar a `shared/`** los archivos puros: `reglas.js`, `mapas/datos.js`, los tres `<id>-datos.js` y `eleccion-reglas.js`. Ya se cargan
  en Node tal cual.
- **El servidor manda**: tira el dado, calcula los destinos con `reachable()`, acepta uno, mueve y dice qué toca con `landing()`; cuenta los
  votos con `resolveVote()` y sortea con `resolveChoice()`. Por la red viajan el id del mapa y los de los planetas; cada pantalla rehace el
  tablero con su `vertical`.
- **Votación en red**: mandar `setVote` / `setCounts` a cada pantalla, un reloj común (que mande el servidor) y qué hacer con quien
  se va o llega a media votación. Hoy los votos de los demás son simulados.
- **La vista real** con el guion de `public/dev/tablero.js`, la creación de sala con `mapChoiceEl()`, reconexión a media partida
  (`board.place()` coloca las fichas donde diga el servidor) y el interruptor del profe.
- **Fuera de estos archivos** y pendiente: el aviso de consola del audio de `public/js/core/listen.js` (un `data:` que la política de
  seguridad no deja cargar) y dos cosas de `public/js/ui/trivia.js` que la demo esquiva: `listenKeys()` no se puede dar de baja y
  `AnswerGrid` anima aunque el sistema pida menos movimiento.
