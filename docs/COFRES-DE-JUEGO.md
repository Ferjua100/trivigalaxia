# Cofres de juego y economía de Birds · contrato

Los cofres que se ganan **jugando**: de cartas en Torres, de adornos en Multiplica Birds. No son los de la web (madera, plata y oro), que dan monedas y se compran: estos no pasan por `inventory.addChest`, ni por `CHESTS`, ni por el aviso `chest_opened`.

Todo son funciones puras, sin base de datos ni pantalla. El servidor decide y paga; el navegador usa las mismas para enseñar. El azar entra como `rnd()` (en el servidor, `createRng()` de `server/lib/rng.js`).

| Archivo | Qué es |
|---|---|
| `shared/cofres-de-juego.js` | Lo común: tres candados, uno de cada tres, lo nuevo sin repetir. No sabe qué hay dentro |
| `shared/birds/cofres.js` | La tabla de premios de Birds: adornos, trozos, el que busca, ayudas, motivos y frases |
| `shared/birds/economia.js` | Pagos, topes del día, precios y experiencia de Birds. **Los números, solo aquí** |
| `shared/birds/progreso.js` | Qué está abierto, qué multiplicaciones pueden salir, corregirlas y tabla dominada |
| `shared/birds/adornos.js`, `niveles.js` | Datos del juego. **Generados** por `tools/birds/sacar-datos.mjs`; no se tocan a mano |

## 1. Lo común

Estado por persona **y por juego**: `{ candados, calculo, cuenta }`. Empieza en `SIN_COFRES`. Los de dos juegos no se suman.

| Función | Qué hace |
|---|---|
| `apuntarPartida(estado, { acabar, ganar, bien }, { sigueContando })` | → `{ estado, abiertos, cofre }`. `cofre`: `null`, `'normal'` o `'gran'`. Uno por partida como mucho; los candados que sobran se guardan |
| `faltanParaGran(estado)` | 1 si el Gran cofre es el próximo |
| `queNuevo(clase, { faltan, antes, seguro })` | → `{ probabilidad, entre }`: la tabla que se enseña y la que se sortea |
| `sortearNuevo(clase, opciones, rnd)` | → un identificador de `faltan`, o `null` |
| `unoDe(lista, rnd)` | uno cualquiera, todos igual de probables |

- La cuenta de «uno de cada tres» avanza al **ganar** el cofre. Lo que trae se sortea al **abrirlo**, con lo que falte en ese momento.
- El regalo de 1 de cada 10 no retrasa el Gran cofre. Los cofres por otra cosa (bienvenida, un mundo, un campo) no pasan por `apuntarPartida` y tampoco lo mueven.
- **Lo que sale se guarda con el cofre.** Volver a abrirlo enseña lo guardado: no se sortea dos veces.

## 2. Cómo lo usa cada juego

| | Torres | Birds |
|---|---|---|
| Su tabla | `shared/torres/cofres.js` (por hacer) | `shared/birds/cofres.js` |
| `acabar` | 60 s o más, 4 cartas echadas y sin rendirse | termina el nivel, gane o pierda |
| `ganar` | gana la batalla | nivel nuevo o una estrella más (`algoNuevo` de `pagar()`) |
| Calcular | 3 en la misma batalla: sin `sigueContando` | `sigueContando: true` |
| `faltan` | las cartas que no tiene de los campos abiertos | `adornosLibres()` |
| `antes`, `seguro` | no los usa | el adorno del mundo o del desafío; épicos desde el mundo 7 |
| Trozos | 2 para una carta del mazo y 2 para otra | 4 para el adorno que busca |
| Si no queda nada nuevo | 4 trozos más | una ayuda |
| Tope al día | ninguno; en uno contra uno, 3 victorias con la misma persona | 3 cofres sin nada nuevo |

Torres, entero:

```js
const { estado, cofre } = apuntarPartida(jugador, { acabar, ganar, bien });
// al abrirlo:
const carta = sortearNuevo(cofre, { faltan: cartasQueFaltan(campos, cartas) }, rnd);
const trozos = repartirTrozos(mazo, cartas, carta || cofre === 'normal' ? 4 : 8, rnd);   // esto es solo suyo
```

**Birds en el servidor:** `server/services/birds/` (docs/BIRDS.md §6).

Los límites propios de cada juego se resuelven **antes** de llamar (por ejemplo, con `ganar: false`), no aquí.

## 3. Birds

**Partidas:** `nivel` · `reto` (desafío, legendario o guarida) · `sinfin` (Torre del Caos y Supervivencia) · `entrenar`.

| | Monedas | Experiencia | Candados |
|---|---|---|---|
| Nivel nuevo | 5 por estrella, 2 por multiplicación (hasta 10), bote hasta 10 y 40 si es el final del mundo | 5 por multiplicación (hasta 12) y 15 por superarlo | sí |
| Repetir, mejorar o perder | 5 por estrella nueva y 1 por multiplicación | 5 por multiplicación y 15 si gana | sí, 3 cofres al día sin nada nuevo |
| Reto | 5 por medalla nueva y 1 por multiplicación | como repetir | sí |
| Sin fin | 1 por multiplicación | 5 por multiplicación | no |
| Entrenar | – | – | no |

**Topes del día:** 400 monedas y 800 de experiencia; dentro, 60 y 150 por lo repetido. Lo que corta un tope no se paga otro día, y la estrella queda cobrada. `tope` dice cuál ha sido y `FRASES_TOPE` cómo contarlo. El día es el de Madrid en que **termina** la partida: `hoyDe(guardado, gameDay())`.

**Un cofre** trae 4 trozos y quizá un adorno. Con los trozos justos, el adorno que busca es suyo; los que sobran se guardan. Si no ha elegido ninguno, o le acaba de salir, se elige solo; no se gastan trozos en ese hasta el cofre siguiente, para que pueda cambiarlo. Nunca trae monedas ni gemas.

**Que se pueda poner.** Un aspecto es de un solo pájaro. Los de pájaros que aún no tiene (`paraPoner()`) no salen ni se eligen solos mientras quede otro adorno; los que se eligen a mano y los que da un mundo o un desafío, sí. Si ya lo tiene todo, `abrirCofre` devuelve `null` y no se da.

**Los 58 adornos de jugar** llevan `camino` y no salen en cofres ni en la tienda:

| `tipo` | Se gana al |
|---|---|
| `jefe` / `jefes` | vencer a ese jefe / a `n` distintos |
| `mundo` / `mundos-finales` | completar ese mundo / `n` de los mundos 9 a 12 |
| `ascendido` / `ascendidos` | completar los ascendidos de ese mundo / de `n` mundos |
| `estrellas`, `alas`, `torre`, `oleadas` | llegar a `n` (o al `piso`) |
| `descubrimientos`, `reliquias`, `cofres`, `sello` | encontrar `n` |
| `album` | cobrar ese `premio` del álbum |

**Los ascendidos** llevan una A delante: `A9-1` es el ascendido de `9-1`. En la partida guardada del juego se llaman igual que el normal.

## 4. Cambiar algo

- **Cuánto se paga o cuesta:** `economia.js`. Trozos por cofre: `birds/cofres.js`. Uno de cada tres o de cada diez: `cofres-de-juego.js`, y cambia **también Torres**.
- **Si cambia el juego:** `npm run birds:datos` (`tools/birds/sacar-datos.mjs`). Lee `birds/src`, o el original con `BIRDS_ORIGEN=/ruta`. Con `--comprobar` no escribe.
- **Pruebas:** `tests/unit/{cofres-de-juego,birds-economia,birds-cofres}.test.js`. Las dos que miran el juego se saltan si `birds/src` no está.
