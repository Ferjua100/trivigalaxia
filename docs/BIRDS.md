# Multiplica Birds · contrato

Un juego del dueño de MultiGalaxia, anterior a la web: pájaros, tirachinas y tablas de multiplicar. Está dentro **tal cual**: mismo nombre, personajes, mundos, niveles y preguntas. No se rediseña ni se recorta. Lo único hecho para la web es lo que le hace falta para vivir en ella, y está en `birds/casa/`.

Las monedas, el nivel, los cofres, los adornos y las ayudas son los de la cuenta, y los da el servidor (§6). Sus multiplicaciones salen en Seguimiento, con las de los clásicos.

## 1. Archivos

| Ruta | Qué es |
|---|---|
| `shared/birds/contrato.js` | Nombre visible, `CONTRATO`, direcciones del paquete, topes de la partida, `problema()` y `TOPES` de peso |
| `birds/src/**`, `birds/style.css`, `birds/manifest.json` | El juego, copiado. **No se toca a mano** (§2). No se sirve |
| `birds/huellas.json`, `birds/arte.json` | Huella de cada archivo de origen · `{ clave: [archivo, ancho, alto] }` |
| `birds/casa/` | `entrada.js`, `arranque.js` (se engancha al juego), `puente.js` (§3), `arte.js`, `partes.js`, `pantalla.js` y `trazos.js` (§5), `punteria.js` (§7), `birds.css` (letras) |
| `tools/birds/{traer,parches,juntar}.mjs` | Copiar, qué cambia y hacer el paquete |
| `public/birds/{phaser.js,birds.js,birds.css}` y sus `.br`, `hecho.json` | El paquete. Lo genera `juntar.mjs` |
| `public/birds/v1/arte/`, `v1/letras/` | 506 imágenes, idénticas a las de origen, y la letra Baloo 2 |
| `public/js/views/birds.js`, `public/css/views/birds.css` | La pantalla de la web |
| `shared/birds/{economia,cofres,progreso,adornos,niveles}.js` | Las reglas y los números de §6 (docs/COFRES-DE-JUEGO.md) |
| `server/services/birds/`, `691_birds_cuenta.js` | Lo que paga (§6) |
| `public/js/core/birds-partida.js`, `server/{routes,services}/birds.js`, `690_birds.js` | La partida en la cuenta (§4) |
| `public/img/mapa/birds.svg` | El dibujo del mapa y del panel. Hecho para la web, no sale del juego |

## 2. Copia y parches

```
BIRDS_ORIGEN=<carpeta del juego> npm run birds:traer     # lee el origen, no escribe en él
npm run birds:juntar                                     # con --comprobar, no escribe y falla si no corresponde
```

`traer.mjs` copia solo lo que se usa al jugar: `src/` (menos `integrations/`), los estilos, el manifiesto, las imágenes que nombra y Phaser. Fuera quedan el editor de dibujos, su servidor, los originales de los dibujos, los documentos y las herramientas.

Las diferencias están todas en `tools/birds/parches.mjs`: 10 cambios de una o dos líneas en 3 archivos.

| Archivo | Qué cambia |
|---|---|
| `core/SaveManager.js` | Lee y guarda en el almacén del puente, no en el del navegador, y el jugador se llama como su cuenta |
| `scenes/SettingsScene.js` | Sin el botón de cambiar el nombre: es el de la cuenta |
| `core/AudioManager.js` | Multiplica su volumen por el general de la web |

`tests/unit/birds-copia.test.js` quita los parches y compara cada archivo con su huella. Si se toca algo a mano, falla. Para traer una versión nueva del juego: `traer`, `juntar`, y si un parche ya no encaja, el guion se para y dice cuál.

`juntar.mjs` conserva los nombres de las clases (`--keep-names`): el juego busca sus sistemas por el nombre.

## 3. La pantalla y el puente

`#/birds` es una sola ruta. El juego va en un marco (`<iframe srcdoc>`) de la misma página, y al salir se quita el marco entero: dibujo, física y sonido.

**CSP: no se ha aflojado nada.** El marco hereda la de la web, y el paquete cabe en ella: sin código escrito en la página, sin `eval` y sin pedir nada fuera. Las letras son de la propia web.

La vista deja `marco.puente` antes de que arranque nada; el juego lo lee con `window.frameElement.puente`:

| Campo | Qué es |
|---|---|
| `contrato`, `nombre`, `partida`, `volumen` | Con lo que arranca. `volumen`: `{ efectos, musica }`, de 0 a 1 |
| `guardar(texto)` | Cada vez que el juego guarda |
| `listo(mando)` | Ya se le puede mandar: `pausar(si)`, `volumen(v)`, `escena()` |
| `escena(nombre)` | Ha cambiado de pantalla |
| `falta(clave, como, pantalla)` | Solo para pruebas: se ha usado un dibujo sin bajar |

Cómo se porta en la web:

- **Mapa**: botón a la izquierda, solo en el menú del juego. En lo demás no tapa nada.
- **Salir en mitad de un nivel** pregunta. Lo demás se guarda solo.
- **Con una ventana delante o la pestaña escondida** se paran el juego y el sonido.
- **Invitaciones, regalos y novedades** no salen encima de un nivel; esperan (`resultadoPuesto`, `online/global.js`).
- **Sonido**: manda el general de la web. Con él como viene de serie o más alto suena como en origen; más bajo, baja con él; apagado, calla. La música de la web no suena aquí.
- **Apagado por el profe** (`birds`, docs/CONTROL.md): el nivel en marcha se acaba y se ve su resultado; al pasar a otra pantalla se vuelve al mapa. Nadie pierde la partida.

## 4. La partida, en la cuenta

El guardado del juego es un solo JSON y su `SaveManager`, la única puerta. Tabla `birds_saves` (migración `690_birds`), una fila por cuenta, que se borra con ella y sale en su descarga y en las copias.

| Petición | Qué hace |
|---|---|
| `GET /api/birds/save` | `{ rev, save }`; `save: null` si aún no hay |
| `PUT /api/birds/save?rev=&writer=&seq=` | El JSON, con gzip o sin él (`application/octet-stream`). `{ rev }` |

- **Qué se admite** (`problema()`): `version` conocida, las secciones del guardado con su forma, 1,5 MB como mucho sin comprimir y 400 KB como viaja, y topes de hondura, piezas y largo. El servidor no juzga si lo jugado es posible: no da nada por lo que diga esta partida.
- **Sin economía** (`sinEconomia()`): `player`, `chests`, `shop`, `missions`, `inventory`, lo que se tiene y lo ya cobrado se quitan sin queja antes de guardar. La lista es `SIN_ECONOMIA`, en el contrato.
- **Dos ordenadores**: `writer` es de cada vez que se abre y `seq`, su cuenta de envíos. Se guarda si lo manda quien escribió lo último o si parte de esa misma `rev`. Si no, `409` con `reason: 'newer'`: aquí se quita el juego y se dice «Has seguido en otro ordenador», con un botón para cargar la más nueva. No se abre solo: al abrirse guarda, y los dos ordenadores se echarían el uno al otro. Un envío repetido o que llega tarde no cambia nada.
- **Cuándo se manda**: cada 15 s si hay cambios, al acabar un nivel, al salir, al esconder la pestaña y al cerrarla.
- **Sin red** se sigue jugando y se reintenta. Lo que falte por mandar se escribe en `localStorage` (`tg:birds:pendiente`, con el número de la cuenta) y se borra al llegar.
- **Sesión caducada**: a la portada sin preguntar por el nivel. Lo ganado queda apuntado igual que sin red y se manda al volver a entrar.
- **Un servidor de antes** (vuelta atrás con el juego abierto) contesta 404: se trata como si no hubiera red. La tabla se queda y nadie la mira, pero si el profe cambia un interruptor con la versión de antes, Multiplica Birds vuelve encendido.
- **Otra persona en otra pestaña**: todas las peticiones llevan `user`, la cuenta para la que se abrió el juego. Si la sesión ya es de otra, `401`, y el juego se cierra.
- **Al cambiar de alumno**: al cerrar la sesión se manda lo último y no queda nada. Si entra otra cuenta sin que se cerrara, lo pendiente de la anterior se borra sin mandarse.

## 5. Carga por partes y caché

El juego de origen baja todos los dibujos al abrir. Aquí, solo los del menú y los que salen en todas partes. Los demás existen desde el principio como huecos transparentes de su tamaño (`arte.js`) y se rellenan al llegar.

`partes.js` dice qué pide cada pantalla: `antes`, lo que espera para verse; `luego`, lo que baja cuando ya se ve. Si a una lista le falta un dibujo no se rompe nada: se pide en cuanto se usa y aparece un momento después. Si no llega, sale el de respaldo del propio juego.

| | Medido |
|---|---|
| Programa | 244 KB de Phaser y 610 KB del juego, comprimidos |
| Al abrir, por alumno | 2 MB con el programa y los dibujos del menú |
| 19 abriendo a la vez | 1,1 s el más lento, en la misma máquina; el servidor pasa de 154 a 188 MB |
| 19 entrando en un nivel, guardando la partida más grande y trayéndola | Pico de 283 MB, de los 512 |

`.js` y `.css` van comprimidos de antemano (`mountPacked`, `server/index.js`) y se preguntan cada vez. Lo de `/birds/v1/` se queda un mes en el navegador: si cambia un dibujo, sube el número en `FIJO`. El service worker no guarda nada de `/birds/`.

### En un portátil flojo

Dos cosas que no cambian lo que se ve, solo lo que cuesta:

- **`pantalla.js`**: el juego de origen pinta 1600×900 y el navegador lo encoge. Aquí el lienzo mide lo que ocupa en la pantalla (1168×657 en un portátil de 1366×657, la mitad de puntos). El juego sigue midiendo 1600×900 en todas sus cuentas; solo se traduce lo que llega a la tarjeta gráfica, o al dibujo sin ella.
- **`trazos.js`**: Phaser parte cada arco en 101 trozos y retrocea la figura en cada fotograma. Aquí cada arco lleva los que hacen falta (menos de 1/20 de punto de diferencia) y se guarda mientras no cambie.

El mapa de mundos espera solo los fondos que se ven al abrir; los demás llegan detrás. El fondo de estrellas de la web se para mientras se juega.

Medido en Chromium a 1366×657, con el procesador ×4 más lento, en una máquina compartida y cargada. Valen para comparar, no como lo que dará un portátil del colegio:

| | Antes | Ahora |
|---|---|---|
| Sin WebGL (lo que hace Chrome sin aceleración): menú, mapa | 9 y 17 fotogramas/s | 12 y 22 |
| … apuntando en 1-1 y 8-10 | 10 y 12 | 18 y 20 |
| WebGL por programa: menú, mapa | 5 y 3 | 7 y 8 |
| … procesador por fotograma: menú, mapa | 58 y 155 ms | 11 y 35 ms |
| De tocar el juego en el mapa a su menú, sin WebGL y con él por programa | | 5 y 8-11 s |
| Imágenes en memoria: menú, tras el mapa, tras cuatro niveles | | 67, 156 y 228 MB |

Repetido otro día sin WebGL, antes y ahora seguidos: menú 8 y 11, mapa 16 y 19, apuntando en 1-1 7 y 14, en 8-10 13 y 16. WebGL por programa es el peor caso y sigue por debajo de 10: los puntos los pinta el procesador.

## 6. Lo que paga

El tiro ocurre en el navegador, así que el servidor no puede saber si un nivel se ha ganado de verdad. Comprueba lo que sí puede, pone topes y paga una vez. Rutas y formas, en `docs/API.md` §32; números, en `shared/birds/economia.js`.

**Una partida.** Al empezar se pide un número (`POST /partidas`); al acabar se cierra con él. En una sola transacción (`services/birds/partidas.js`):

1. Número ya cerrado: se contesta lo mismo que la primera vez, y nada más.
2. Se corrigen las multiplicaciones: las manda el juego con lo contestado, y tienen que poder salir en ese nivel.
3. Tiene que haber pasado el tiempo mínimo, con el reloj del servidor: 10 s y 5 s por respuesta. Dos partidas no caben en el mismo rato, así que jugar en dos pestañas no paga doble.
4. El nivel tiene que estar abierto **según `birds_levels`**, no según la partida guardada.
5. Se paga, se abren candados y se dan cofres y adornos. Las monedas van por `rewards.grant` con `gameCoins`: cuentan en el tope de toda la web.

Si falla 2, 3 o 4 no es un error: `vale: false`, un `motivo` y una frase, 0 monedas, y se sigue jugando. Las multiplicaciones bien mandadas de un nivel cerrado se apuntan igual para el profe.

**Sin red.** Al entrar se dan cinco números de reserva, y cada uno gastado trae otro. El resultado se guarda y se manda al volver. El servidor no exige orden de llegada para el tiempo, pero sí para abrir niveles: hay que mandarlos como se jugaron.

**Dos verdades sobre lo mismo.** Las estrellas están en la partida guardada, para abrir niveles en el juego, y en `birds_levels`, para pagar. Si a la cuenta le falta una, `falta` dice qué nivel hay que superar otra vez.

**Lo que solo sabe el navegador** (piezas del Sello, llaves, descubrimientos, pisos, alas, premios del álbum) llega por `POST /contar`. Cada número solo sube, con el tope de lo que hay en el juego. Da adornos y cofres, nunca monedas, y nada antes de superar un nivel; lo de ENDGAME, con ENDGAME abierto.

**Cofres.** Cada uno tiene un `motivo` que no se repite en la vida de la cuenta. Lo que sale se sortea al abrirlo y se guarda con él.

**Ayudas.** Comprar y gastar llevan una `clave` que pone el navegador: el mismo toque mandado dos veces cuenta una.

**Apagado por el profe:** no se entra, no se empieza y no se compra. Lo empezado se cobra y los cofres ganados se abren. **Cuenta de profe:** todo abierto; ni gana, ni gasta, ni se apunta nada.

**Para logros, misiones y perfil:** `services.birds.hechos(userId)` y los avisos `birds_run` y `birds_progress` (`services/events.js`).

## 7. Apuntar

Arrastrar funciona como siempre. `punteria.js` añade, sin tocar el juego:

| | |
|---|---|
| **Dos clics** (ratón y panel táctil; con el dedo, no) | Un clic en el pájaro lo coge, se mueve sin apretar y otro clic lo lanza. Soltarlo en la goma lo deja. Un doble clic cuenta como uno |
| **Flechas** | Arriba y abajo, el ángulo; derecha e izquierda, más y menos fuerza. Un toque, un paso; apretada, sigue. Se empieza por el último tiro |
| **Espacio** | Lanza; en el aire, usa el poder; se salta el paseo del principio y pasa la explicación de un fallo |
| **1 a 4, Escape** | Del juego: responder y la pausa. Con la pausa, el pájaro cogido con dos clics vuelve a la goma |

Los tres modos llaman al mismo `updatePull` y al mismo `fire` del tirachinas: misma física, fuerza y línea de puntos. Hay dos pistas, una vez por cuenta (`web.pistas` en el guardado): en la primera pregunta y en el primer tiro.

## 8. Pruebas

`tests/unit/birds-{copia,junto,trazos}.test.js`, `tests/unit/{birds-economia,birds-cofres,cofres-de-juego}.test.js`, `tests/integration/birds-{partida,cuenta}.test.js` y `tests/integration/birds-{navegador,controles-navegador}.test.js` (con navegador: `PLAYWRIGHT_DIR`). Contra el origen, con `BIRDS_ORIGEN`; la ida y vuelta a la versión publicada, con `TG_PUBLICADA`.
