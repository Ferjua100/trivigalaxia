# Multiplica Birds · contrato

Un juego del dueño de MultiGalaxia, anterior a la web: pájaros, tirachinas y tablas de multiplicar. Está dentro **tal cual**: mismo nombre, personajes, mundos, niveles, preguntas, tienda, cofres, álbum, logros y perfil. No se rediseña ni se recorta. Lo único hecho para la web es lo que le hace falta para vivir en ella, y está en `birds/casa/`.

Sus monedas, gemas y logros son suyos: no pasan a la web ni al revés. Sus respuestas no salen en «Mis clases», y el panel del profe lo dice.

## 1. Archivos

| Ruta | Qué es |
|---|---|
| `shared/birds/contrato.js` | Nombre visible, `CONTRATO`, direcciones del paquete, topes de la partida, `problema()` y `TOPES` de peso |
| `birds/src/**`, `birds/style.css`, `birds/manifest.json` | El juego, copiado. **No se toca a mano** (§2). No se sirve |
| `birds/huellas.json`, `birds/arte.json` | Huella de cada archivo de origen · `{ clave: [archivo, ancho, alto] }` |
| `birds/casa/` | `entrada.js`, `arranque.js` (se engancha al juego), `puente.js` (§3), `arte.js` y `partes.js` (§5), `birds.css` (letras) |
| `tools/birds/{traer,parches,juntar}.mjs` | Copiar, qué cambia y hacer el paquete |
| `public/birds/{phaser.js,birds.js,birds.css}` y sus `.br`, `hecho.json` | El paquete. Lo genera `juntar.mjs` |
| `public/birds/v1/arte/`, `v1/letras/` | 506 imágenes, idénticas a las de origen, y la letra Baloo 2 |
| `public/js/views/birds.js`, `public/css/views/birds.css` | La pantalla de la web |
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

- **Qué se admite** (`problema()`): `version` conocida, las secciones del guardado con su forma, 1,5 MB como mucho sin comprimir y 400 KB como viaja, y topes de hondura, piezas y largo. El servidor no juzga si lo ganado es posible: no da nada de la web.
- **Dos ordenadores**: `writer` es de cada vez que se abre y `seq`, su cuenta de envíos. Se guarda si lo manda quien escribió lo último o si parte de esa misma `rev`. Si no, `409` con `reason: 'newer'`: se avisa y se carga la más nueva. Un envío repetido o que llega tarde no cambia nada.
- **Cuándo se manda**: cada 15 s si hay cambios, al acabar un nivel, al salir, al esconder la pestaña y al cerrarla.
- **Sin red** se sigue jugando y se reintenta. Lo que falte por mandar se escribe en `localStorage` (`tg:birds:pendiente`, con el número de la cuenta) y se borra al llegar.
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

## 6. Pruebas

`tests/unit/birds-{copia,junto}.test.js`, `tests/integration/birds-partida.test.js` y `tests/integration/birds-navegador.test.js` (con navegador: `PLAYWRIGHT_DIR`). Contra el origen, con `BIRDS_ORIGEN`.
