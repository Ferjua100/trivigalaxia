# Multiplica Birds · contrato

Un juego del dueño de MultiGalaxia, anterior a la web: pájaros, tirachinas y tablas de multiplicar. Pájaros, enemigos, dibujos, música, mundos, niveles, física, dificultad y nombres son **los suyos**: no se rediseñan ni se recortan. Lo que cambia es lo que se gana, que es de la cuenta (§6), y lo que le hace falta para vivir en la web, en `birds/casa/`.

Las monedas, el nivel, los cofres, los adornos y las ayudas son los de la cuenta, y los da el servidor (§6). Sus multiplicaciones salen en Seguimiento, con las de los clásicos.

## 1. Archivos

| Ruta | Qué es |
|---|---|
| `shared/birds/contrato.js` | Nombre visible, `CONTRATO`, direcciones del paquete, topes de la partida, `problema()` y `TOPES` de peso |
| `shared/birds/bajar.js` | Bajar un archivo sin quedarse colgado (§5). Lo usan la página y el juego, y Operation Royale |
| `public/js/core/carga-de-juego.js` | El programa y el aviso de una carga parada (§5), común con Operation Royale |
| `birds/src/**`, `birds/style.css`, `birds/manifest.json` | El juego, copiado. **No se toca a mano** (§2). No se sirve |
| `birds/huellas.json`, `birds/arte.json` | Huella de cada archivo de origen · `{ clave: [archivo, ancho, alto] }` |
| `birds/casa/` | `entrada.js`, `arranque.js` (se engancha al juego), `puente.js` (§3), `arte.js`, `partes.js`, `pantalla.js` y `trazos.js` (§5), `punteria.js` (§7), `birds.css` (letras) |
| `birds/casa/cuenta.js`, `birds/casa/juego/` | El lado del juego de lo que paga (§6) y las piezas que sustituyen a las suyas (§2) |
| `tools/birds/{traer,parches,juntar}.mjs`, `tools/birds/parches/` | Copiar, qué cambia y hacer el paquete |
| `public/birds/{phaser.js,birds.js,birds.css}` y sus `.br`, `hecho.json` | El paquete. Lo genera `juntar.mjs` |
| `public/birds/v1/arte/`, `v1/letras/` | 506 imágenes, idénticas a las de origen, y la letra Baloo 2 |
| `public/js/views/birds.js`, `public/css/views/birds.css` | La pantalla de la web |
| `shared/birds/{economia,cofres,progreso,adornos,niveles}.js` | Las reglas y los números de §6 (docs/COFRES-DE-JUEGO.md) |
| `shared/birds/premios.js`, `public/js/art/birds.js` | Cuánto se lleva de los avatares, marcos y títulos de Birds, y sus dibujos |
| `server/services/birds/`, `691_birds_cuenta.js` | Lo que paga (§6) |
| `public/js/core/birds-partida.js`, `server/{routes,services}/birds.js`, `690_birds.js` | La partida en la cuenta (§4). Lo común con Operation Royale: `partida-guardada.js`, en `public/js/core/`, `server/lib/` y `shared/` |
| `public/js/core/birds-cuenta.js` | El lado de la página de lo que paga: guarda los resultados y los manda en su orden (§4) |
| `public/js/views/{tienda,coleccion,perfil}/birds.js`, `views/birds/{pajaro,adornos,vestir-datos}.js` | Lo de Birds en la tienda, la colección y el perfil |
| `public/img/birds/v1/`, `tools/birds/estampas.mjs` | Los adornos en la web, pintados por el dibujante del juego (§6) |
| `public/img/mapa/birds.svg` | El dibujo del mapa y del panel. Hecho para la web, no sale del juego |

## 2. Copia y parches

```
BIRDS_ORIGEN=<carpeta del juego> npm run birds:traer     # lee el origen, no escribe en él
npm run birds:juntar                                     # con --comprobar, no escribe y falla si no corresponde
```

`traer.mjs` copia solo lo que se usa al jugar: `src/` (menos `integrations/` y lo quitado), los estilos, el manifiesto, las imágenes que nombra y Phaser. Fuera quedan el editor de dibujos, su servidor, los originales de los dibujos, los documentos y las herramientas.

Las diferencias están todas en `tools/birds/parches.mjs`, de tres clases:

| | Cuántos | Qué son |
|---|---|---|
| Parches | 45 archivos | Unas líneas cambiadas, en `tools/birds/parches/<archivo>.diff`: la cuenta en vez de las monedas propias, el almacén del puente, el volumen de la web, sin el botón de cambiar el nombre |
| Sustituidos | 5 | Los hace otro de `birds/casa/juego/`: monedas y nivel, cofres, premios de mundo, la pantalla de abrir cofres |
| Quitados | 10 | No se copian, porque lo hace la web: tienda, perfil, estadísticas, logros y misiones |

No hay parches en pájaros, enemigos, mundos, niveles, física, preguntas ni dibujos: lo mira `tests/unit/birds-copia.test.js`, que además los quita todos y compara cada archivo con su huella.

**Para cambiar algo del juego**, en este orden:

1. ¿Se puede hacer desde `birds/casa/`? Entonces basta con `juntar`.
2. Si no: se edita `birds/src`, `npm run birds:traer -- --parches` (apunta lo cambiado), `npm run birds:traer` y `npm run birds:juntar`. **Nunca `birds:traer` a secas antes de `--parches`**: devuelve lo de los parches viejos y se pierde lo editado.

Para traer una versión nueva del juego: `traer` y `juntar`. Si un parche ya no encaja, el guion se para y dice cuál.

`juntar.mjs` conserva los nombres de las clases (`--keep-names`): el juego busca sus sistemas por el nombre.

## 3. La pantalla y el puente

`#/birds` es una sola ruta. El juego va en un marco (`<iframe srcdoc>`) de la misma página, y al salir se quita el marco entero: dibujo, física y sonido.

**CSP: no se ha aflojado nada.** El marco hereda la de la web, y el paquete cabe en ella: sin código escrito en la página, sin `eval` y sin pedir nada fuera. Las letras son de la propia web.

La vista deja `marco.puente` antes de que arranque nada; el juego lo lee con `window.frameElement.puente`:

| Campo | Qué es |
|---|---|
| `contrato`, `nombre`, `partida`, `volumen` | Con lo que arranca. `volumen`: `{ efectos, musica }`, de 0 a 1 |
| `cuenta`, `empezar`, `acabar`, `contar`, `cofre`, `gastar`, `tienda` | Lo que paga: el juego dice qué ha pasado y enseña lo que le contestan (§6) |
| `abrir` | La pantalla a la que se entra directo |
| `guardar(texto)` | Cada vez que el juego guarda |
| `listo(mando)` | Ya se le puede mandar: `pausar(si)`, `volumen(v)`, `escena()`, `cuenta(c)` (ha cambiado la cuenta) y `dejar()` (se va a quitar el marco: cierra el nivel a medias y suelta lo que escucha en la página) |
| `escena(nombre)` | Ha cambiado de pantalla |
| `avanza()` | Ha llegado algo de lo que se está bajando |
| `carga(si)` | Una pantalla espera sus dibujos, o ya no (§5) |
| `falta(clave, como, pantalla)` | Solo para pruebas: se ha usado un dibujo sin bajar |

**Entrar directo:** `#/birds?abrir=vestir` (`&pajaro=red&probar=hat_crown,acc_scarf`: se ven puestos sin guardarlos; con uno solo se abre su ficha), `?abrir=album` y `?abrir=cofres` (sin cofres, el menú).

**Ganchos de prueba:** `window.__MB` permite ganar niveles y contestar solo. Existe únicamente si la página pone `window.__birdsPruebas` **y** la dirección es `localhost` o `127.0.0.1`. Publicado, no está.

`CONTRATO` (`shared/birds/contrato.js`) sube cuando cambia lo que la página y el paquete se piden. Van juntos: después, `npm run birds:juntar`.

Cómo se porta en la web:

- **Mapa**: con ratón, botón a la izquierda, solo en el menú del juego: en lo demás taparía. En el móvil y la tableta está siempre, en la barra de al lado.
- **Pantalla completa** (móvil y tableta): `ui/pantalla-completa.js`, docs/CLIENT.md §6.19. Con ratón no hay botón: en pantalla completa Escape se la quita, y en el juego Escape es la pausa. El juego no cambia: solo cambia lo que mide su marco, y el navegador traduce el toque cuando la página va girada.
- **Salir en mitad de un nivel** pregunta. El nivel se cierra sin premio, y lo contestado cuenta para el profe. Lo demás se guarda solo.
- **Logros, niveles y misiones** se celebran en una pantalla tranquila del juego o al salir, nunca encima de un nivel.
- **Con una ventana delante o la pestaña escondida** se paran el juego y el sonido.
- **Invitaciones, regalos y novedades** no salen encima de un nivel; esperan (`resultadoPuesto`, `online/global.js`).
- **Sonido**: manda el general de la web. Con él como viene de serie o más alto suena como en origen; más bajo, baja con él; apagado, calla. La música de la web no suena aquí.
- **Apagado por el profe** (`birds`, docs/CONTROL.md): el nivel en marcha se acaba y se ve su resultado; al pasar a otra pantalla, o al reiniciar el nivel desde la pausa, se vuelve al mapa. Nadie pierde la partida.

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
- **Resultados por cobrar** (`tg:birds:partidas`): se escriben antes de mandarse, con el número de la cuenta, y salen de uno en uno y en el orden en que se jugaron, porque un nivel no paga hasta que el servidor sabe que el de antes está superado. Mandar uno dos veces no cobra dos.
- **Sesión caducada**: a la portada sin preguntar por el nivel. Lo ganado queda apuntado igual que sin red y se manda al volver a entrar.
- **Un servidor de antes** (vuelta atrás con el juego abierto) contesta 404: se trata como si no hubiera red. La tabla se queda y nadie la mira, pero si el profe cambia un interruptor con la versión de antes, Multiplica Birds vuelve encendido.
- **Otra persona en otra pestaña**: todas las peticiones llevan `user`, la cuenta para la que se abrió el juego. Si la sesión ya es de otra, `401`, y el juego se cierra.
- **Al cambiar de alumno**: al cerrar la sesión se manda lo último, también lo que quedara de antes de recargar, y no queda nada. Si entra otra cuenta sin que se cerrara, lo pendiente de la anterior se borra sin mandarse.

## 5. Carga por partes y caché

El juego de origen baja todos los dibujos al abrir. Aquí, solo los del menú y los que salen en todas partes. Los demás existen desde el principio como huecos transparentes de su tamaño (`arte.js`) y se rellenan al llegar.

`partes.js` dice qué pide cada pantalla: `antes`, lo que espera para verse; `luego`, lo que baja cuando ya se ve. Si a una lista le falta un dibujo no se rompe nada: se pide en cuanto se usa y aparece un momento después. Si no llega, sale el de respaldo del propio juego.

| | Medido |
|---|---|
| Programa | 244 KB de Phaser y 580 KB del juego, comprimidos |
| Al abrir, por alumno | 2 MB con el programa y los dibujos del menú |
| 19 abriendo a la vez | 1,1 s el más lento, en la misma máquina; el servidor pasa de 154 a 188 MB |
| 19 entrando en un nivel, guardando la partida más grande y trayéndola | Pico de 283 MB, de los 512 |

`.js` y `.css` van comprimidos de antemano (`mountPacked`, `server/index.js`) y se preguntan cada vez. Lo de `/birds/v1/` se queda un mes en el navegador: si cambia un dibujo, sube el número en `FIJO`. El service worker no guarda nada de `/birds/`.

### Con mala red

Una barra parada sin salida no puede pasar. Hasta la versión 22 bastaba un dibujo que no contestara para dejar «Cargando... 93 %» para siempre: el cargador de Phaser no tiene plazo.

Si la partida o las monedas contestan 502, 503 o 504 al entrar (el servidor se está reiniciando), se vuelven a pedir solas: `carga.insiste`, en `core/carga-de-juego.js`.

Todo lo que baja pasa por `shared/birds/bajar.js`: el programa (lo pide antes la página, con la partida ya abierta, y el marco lo coge de la caché, preguntando si ha cambiado; si esa pregunta no contesta o falla, no se repite sola: se dice, y vale «Probar otra vez»), los dibujos que baja Phaser (`cargador()`, en `arte.js`) y los demás.

| Qué pasa | Qué se hace |
|---|---|
| Una petición no recibe nada en 10 s (20 la segunda vez, 30 después) | Se corta y se repite a 1, 2, 4, 8 y 15 s. El plazo vuelve a empezar con cada trozo: lo lento que avanza no se corta. Si mientras llegan otras, espera su turno hasta que han traído 1 MB: por HTTP/2 van todas por la misma conexión |
| Error, corte a la mitad o dibujo incompleto | Se repite igual, con `cache: 'reload'`: lo bueno sustituye en el navegador a lo que hubiera roto |
| El servidor contesta (`/healthz`) y ese archivo no llega | Tras tres veces y medio minuto, dibujo de respaldo. Se vuelve a pedir la próxima vez que se abra el juego |
| El servidor no contesta, o da 5xx: se está reiniciando | Se sigue intentando 2 minutos y medio, y en cuanto vuelve se pide todo lo que esperaba; después, respaldo. Si desde que se abrió no ha llegado ningún dibujo, no se deja de intentar |
| El hueco del dibujo ya se está viendo, o el juego ya está abierto y el ordenador no tiene red | Tres veces (unos segundos) y respaldo: sin red se sigue jugando |

**El aviso.** Si una carga pasa 25 s sin recibir nada (`PARADA_MS`, `core/carga-de-juego.js`), sale «El juego tarda en cargar», con «Probar otra vez» y «Volver al mapa». Vale para el programa, la barra y el «Cargando…» entre pantallas. Debajo se sigue intentando: si llega algo, el aviso se va solo. El rato con la pestaña escondida no cuenta.

Van 6 peticiones a la vez, o 16 si la conexión es HTTP/2: así ninguna parece colgada por estar esperando sitio en el navegador.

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
2. Se corrigen las multiplicaciones: las manda el juego con lo contestado, y tienen que poder salir en ese nivel. Ganar pide al menos una bien hecha: sin ella no sale ningún pájaro.
3. Tiene que haber pasado el tiempo mínimo, con el reloj del servidor: 10 s y 5 s por respuesta. Va justo: medido en el 1-1, un acierto al primer tiro contestando en 2 o 3 s dura de 12 a 16 s, y pide 15. Por eso el navegador espera lo que falte antes de mandar una victoria, hasta 6 s (`PACIENCIA_MS`, core/birds-cuenta.js), con la pantalla de la victoria delante; si falta más, la manda tal cual y no paga. Dos partidas no caben en el mismo rato, así que jugar en dos pestañas no paga doble.
4. El nivel tiene que estar abierto **según `birds_levels`**, no según la partida guardada.
5. Se paga, se abren candados y se dan cofres y adornos. Las monedas van por `rewards.grant` con `gameCoins`: cuentan en el tope de toda la web.

Si falla 2, 3 o 4 no es un error: `vale: false`, un `motivo` y una frase, 0 monedas, y se sigue jugando. Las multiplicaciones bien mandadas de un nivel cerrado se apuntan igual para el profe.

**Sin red.** Al entrar se dan cinco números de reserva, y cada uno gastado trae otro. El resultado se guarda y se manda al volver. El servidor no exige orden de llegada para el tiempo, pero sí para abrir niveles: hay que mandarlos como se jugaron.

**Dos verdades sobre lo mismo.** Las estrellas están en la partida guardada, para abrir niveles en el juego, y en `birds_levels`, para pagar. Si a la cuenta le falta una, `falta` dice qué nivel hay que superar otra vez.

**Lo que solo sabe el navegador** (piezas del Sello, llaves, descubrimientos, bloques rotos, pisos, alas, premios del álbum) llega por `POST /contar`. Cada número solo sube, con el tope de lo que hay en el juego. Da adornos y cofres, nunca monedas, y nada antes de superar un nivel; lo de ENDGAME, con ENDGAME abierto.

**Cofres.** Cada uno tiene un `motivo` que no se repite en la vida de la cuenta. Lo que sale se sortea al abrirlo y se guarda con él. Primero salen adornos que se puedan poner ya: los aspectos de un pájaro que aún no se tiene esperan a que no quede otra cosa (docs/COFRES-DE-JUEGO.md §3).

**Ayudas.** Comprar y gastar llevan una `clave` que pone el navegador: el mismo toque mandado dos veces cuenta una.

**Apagado por el profe:** no se entra, no se empieza y no se compra. Lo empezado se cobra y los cofres ganados se abren. **Cuenta de profe:** todo abierto; ni gana, ni gasta, ni se apunta nada.

**El tope del día** de Birds (400 monedas) cuenta dentro del de toda la web (1.500). Un Trivial, un crucigrama o una partida de cartas pagan lo mismo a quien juega a Birds y a quien no. Si corta el de toda la web, `tope` es `'web'`, `partes` suma solo lo cobrado y la frase lo dice.

### En el juego

Menú: Jugar, Desafíos, Entrenar, Álbum, Vestir, Tienda (lleva a la de la web), ENDGAME (`???` hasta abrirlo), Ajustes y Mapa. Arriba, las monedas de la cuenta y los tres candados del próximo cofre. Los 8 rangos del juego son «Las 8 alas», dentro de ENDGAME.

Sin gemas, experiencia ni nivel propios. Si un adorno es de un pájaro que no se tiene, se dice y no se ofrece ponerlo.

### En el resto de la web

| Dónde | Qué hay |
|---|---|
| `#/tienda?juego=birds` (`&ver=ayudas`, `&articulo=hat_crown`) | Adornos y ayudas, juntar trozos, qué hay en los cofres y probarse cada cosa. Con Birds apagado, no sale |
| `#/coleccion?juego=birds` | Álbum, adornos y probador. Con Birds apagado la sigue viendo quien tenga algo. `?juego=torres` lleva a Operation Royale |
| Logros | Grupo «Multiplica Birds» (10). «Las ocho alas» no aparece hasta abrir ENDGAME. Los de «Cálculo» avanzan también aquí y se ven con las cartas **o** con Birds (`orModes`) |
| Misiones | 13 tipos, solo para quien ha jugado a Birds en los últimos 14 días. Si también juega al Trivial, 1 de las 3; si no, las 3, o 1 y 2 de crucigramas si además hace crucigramas. Solo toca lo que se puede hacer: tabla, pájaros, jefe u objetos que le falten |
| Avatares, marcos y títulos | 12, 12 y 27, con `obtain: { type: 'birds', camino, como }`. Los da solo `services/achievements.js`, al acabar una partida, al contar algo nuevo y al abrir Logros |
| Perfil | `profile.birds`, para uno mismo y sus amigos |

Salen de `services.birds.hechos(userId)` y de los avisos `birds_run` y `birds_progress` (`services/events.js`).

**Estampas.** `node tools/birds/estampas.mjs` (con `PLAYWRIGHT_DIR` y `ESBUILD`) rehace `public/img/birds/v1/` y `vestir-datos.js`. Hace falta si cambian los adornos, sus sitios o sus dibujos. Auras, estelas y golpes se mueven, así que cada vez salen en otro momento aunque nada haya cambiado: mirarlas antes de guardarlas. Un dibujo nuevo pide carpeta nueva (`v2`), por la caché.

## 7. Apuntar

Arrastrar funciona como siempre. `punteria.js` añade, sin tocar el juego:

| | |
|---|---|
| **Dos clics** (ratón y panel táctil; con el dedo, no) | Un clic en el pájaro lo coge, se mueve sin apretar y otro clic lo lanza. Soltarlo en la goma lo deja. Un doble clic cuenta como uno |
| **Flechas** | Arriba y abajo, el ángulo; derecha e izquierda, más y menos fuerza. Un toque, un paso; apretada, sigue. Se empieza por el último tiro |
| **Espacio** | Lanza; en el aire, usa el poder; se salta el paseo del principio y pasa la explicación de un fallo |
| **1 a 4, Escape** | Del juego: responder y la pausa. Con la pausa, el pájaro cogido con dos clics vuelve a la goma |

**La pausa**: `punteria.js` quita de las animaciones que el juego reanuda las que ya no existen. Sin eso, al parar con el botón, «Continuar» dejaba el menú puesto y no se podía seguir (pasaba también con ratón).

Los tres modos llaman al mismo `updatePull` y al mismo `fire` del tirachinas: misma física, fuerza y línea de puntos. Hay dos pistas, una vez por cuenta (`web.pistas` en el guardado): en la primera pregunta y en el primer tiro.

## 8. Pruebas

| Archivo | Qué mira |
|---|---|
| `tests/unit/birds-{copia,junto,trazos}` | La copia sin parches es la de origen; el paquete corresponde a sus fuentes y no lleva la economía vieja |
| `tests/unit/birds-bajar`, `tests/integration/birds-carga-navegador` | Mala red: peticiones que no contestan, 502, cortes, dibujos a medias, el servidor caído y el aviso |
| `tests/unit/{birds-economia,birds-cofres,cofres-de-juego}` | Pagos, topes y 10.000 cofres |
| `tests/unit/{birds-logros,birds-vestir}` | Logros, misiones, premios y que cada adorno tenga dibujo |
| `tests/integration/birds-{partida,cuenta,logros}` | El servidor: una sola vez, cortes, dos pestañas, trampas, topes, toda la campaña con la cartera a cero, apagar y encender |
| `tests/integration/birds-vecinos` | El Trivial, los crucigramas y las cartas pagan lo mismo |
| `tests/integration/birds-alumno-navegador` | Un alumno de principio a fin: nivel 1-1 con el teclado, cofre, tienda, vestirse, álbum, logro y misión; ayudas y candado, en un móvil |
| `tests/integration/pantalla-completa-navegador` | El móvil: agrandar y volver, girarlo a media partida, tirar y contestar con el dedo con la página girada, la muesca y el consejo del iPhone |
| `tests/integration/birds-{navegador,controles-navegador,cuenta-navegador,tienda-navegador}` | La pantalla, los mandos, lo que paga y la tienda |

Las de navegador piden `PLAYWRIGHT_DIR`. Contra el origen, `BIRDS_ORIGEN`; la ida y vuelta a la versión publicada, `TG_PUBLICADA`. Para cerrar un nivel con los ganchos hay que adelantar el reloj del servidor (`srv.advanceTime`): si no, no llega al tiempo mínimo.
