# Multiplication Royale · contrato

Un juego del dueño de MultiGalaxia, anterior a la web: cartas, torres y tablas de multiplicar. Está **entero y tal cual**: su menú, su tutorial, sus modos, sus 163 cartas, sus 20 campos, sus jefes, sus premios, su música y sus textos. No se rediseña ni se recorta. Lo que cambia es lo que le hace falta para vivir en la web, en `royale/casa/`, y unos parches pequeños y apuntados (§2).

Está en el sitio del mapa donde estuvo «Torres de la Galaxia», y conserva su **identificador interno, `torres`**: el interruptor del profe, los favoritos, el último juego, la ruta `#/torres` y el aviso de `GET /api/me`. Así nadie pierde lo que tuviera puesto. Los archivos se llaman `royale`.

## 1. Archivos

| Ruta | Qué es |
|---|---|
| `shared/royale/contrato.js` | El nombre visible (el único sitio), `CONTRATO`, direcciones del paquete, topes de la partida, `problema()` y `TOPES` de peso |
| `royale/{src,css,content}/` | El juego, copiado. **No se toca a mano** (§2). No se sirve |
| `royale/huellas.json`, `royale/dibujos.json` | Huella de cada archivo de origen · huella del dibujo de origen de cada dibujo servido |
| `royale/casa/` | `entrada.js`, `arranque.js` (se engancha al juego), `puente.js` (§3), `almacen.js` (§4), `contenido.js` y `adelanta.js` (§5), `royale.css` y `juego/` (lo que sustituye a piezas suyas, §2) |
| `tools/royale/{traer,parches,dibujos,juntar}.mjs`, `tools/royale/parches/` | Copiar, qué cambia, aligerar los dibujos y hacer el paquete |
| `tools/{parches-de-juego,juntar-juego}.mjs` | Lo común con Multiplica Birds |
| `public/royale/{royale.js,royale.css,contenido.json}` y sus `.br`, `hecho.json` | El paquete. Lo genera `juntar.mjs` |
| `public/royale/v1/` | Dibujos, música y letras. No cambian nunca dentro de su carpeta |
| `public/js/views/royale.js`, `public/css/views/royale.css` | La pantalla de la web |
| `public/js/core/royale-partida.js`, `server/{routes,services}/royale.js`, `695_royale.js` | La partida en la cuenta y lo del profe (§4) |
| `public/js/core/partida-guardada.js`, `server/lib/partida-guardada.js`, `shared/partida-guardada.js` | Guardar una partida, común con Multiplica Birds |

## 2. Copia y parches

```
ROYALE_ORIGEN=<carpeta del juego> npm run royale:traer       # lee el origen, no escribe en él
ROYALE_ORIGEN=<carpeta del juego> npm run royale:dibujos     # solo si cambia algún dibujo
npm run royale:juntar                                        # con --comprobar, no escribe y falla si no corresponde
```

| | Cuántos | Qué son |
|---|---|---|
| Parches | 21 archivos | Unas líneas cambiadas, en `tools/royale/parches/<archivo>.diff` |
| Sustituidos | 3 | Su cuenta y su nube, el programa de Firebase y las reglas de su base: los hace `royale/casa/juego/` |
| Quitados | 3 | La pantalla de cuenta, y las de clases y alumnos del profe: eso lo lleva MultiGalaxia |

Lo que se nota al jugar:

- En el inicio, el botón «Cuenta» es «Mapa», y lleva al mapa de juegos. También se puede volver desde la bienvenida del tutorial y desde Ajustes.
- El nombre es el de la cuenta: no se cambia dentro.
- La Zona del profesor se abre con cuenta de profe, sin PIN. Un alumno ve un candado.
- Online y Clan dicen «¡Muy pronto!» en su propia pantalla (§7).

No hay parches en batallas, cuentas, premios, tienda, contenido ni estilos: lo mira `tests/unit/royale-copia.test.js`, que además los quita todos y compara cada archivo con su huella.

**Para cambiar algo del juego**, en este orden:

1. ¿Se puede hacer desde `royale/casa/`? Entonces basta con `juntar`.
2. Si no: se edita `royale/src`, `npm run royale:traer -- --parches` (apunta lo cambiado), `npm run royale:traer` y `npm run royale:juntar`. **Nunca `royale:traer` a secas antes de `--parches`**: devuelve lo de los parches viejos y se pierde lo editado.

## 3. La pantalla y el puente

`#/torres` es una sola ruta (`#/torres/batalla`, la de antes, lleva al mismo sitio). El juego va en un marco (`<iframe srcdoc>`) de la misma página: hereda su CSP sin ninguna excepción, y al salir se quita el marco entero con su combate, sus dibujos y su música.

La página deja en el marco un objeto, `marco.puente`; el juego devuelve otro en `listo(mando)`. Cada lado está explicado en `royale/casa/puente.js` y `public/js/views/royale.js`. Si cambia, sube `CONTRATO`.

- **«Atrás» del navegador** es el del juego: cierra la ventana, vuelve a la pantalla de antes y, desde el inicio, sale al mapa. En un combate pregunta.
- **Con una ventana de la web delante, o la pestaña escondida**, el combate y la música se paran.
- **Apagado por el profe**: no se entra y quien está en el menú vuelve al mapa. Un combate empezado se deja acabar, hasta ver sus premios.
- **El volumen** de la web manda sobre el del juego.
- **Sin ratón**: teclas 1 a 4 para elegir carta y un clic en el campo para ponerla. Ya lo tenía.
- **Pruebas**: con `window.__royalePruebas = true` y en `localhost`, el juego deja sus piezas en `__MR`. En cualquier otro caso no salen: lo que se escribiera en el monedero se perdería.

## 4. La partida y la cuenta

El juego escribe en lo que cree que es `localStorage` (`almacen.js`). Solo sale su partida, y va a la cuenta: en el ordenador del colegio no queda nada, salvo lo que no se haya podido mandar, con el número de la cuenta y solo hasta que llega o se cierra la sesión.

`GET /api/royale/save` → `{ rev, save, clase }` · `PUT /api/royale/save?user=&rev=&writer=&seq=` con el JSON comprimido. Tabla `royale_saves`, una fila por cuenta. Se agrupa y se manda cada 15 s, al acabar un combate y al salir.

- **Dos ordenadores**: el que escribe partiendo de una partida vieja recibe 409, y su pantalla dice «Has seguido en otro ordenador» con un botón para cargar la buena. No se abre solo.
- **Topes**: 600 KB en claro y 200 KB comprimida. Una partida con todo conseguido y las listas llenas ocupa menos de la mitad (`completa()`, en `tests/royale-kit.js`); al acabar el tutorial, 10 KB.
- `PARTIDA.version` es `CURRENT_SCHEMA` del juego. Una prueba mira que coincidan.

**Lo que pone un profe** en la Zona del profesor (qué operaciones salen, dificultad, cofres sin espera, eventos) se guarda en `royale_clases` y vale para sus clases: a cada alumno le llega al abrir el juego. Con varios profes, lo último que se puso. Al salir de la clase, deja de valer. Las clases, los alumnos y las cuentas se llevan en MultiGalaxia.

## 5. Peso, caché y carga por partes

Los dibujos de origen pesan 80,3 MB. Aquí, 38,7: el mismo dibujo al tamaño en que se ve, guardado en un WebP más ligero (`dibujos.mjs`). Los que así no encogían van tal cual.

| | KB, como viaja |
|---|---|
| Programa, estilos y contenido | 512 + 77 + 145 |
| Abrir por primera vez, hasta la bienvenida (todo) | 1.150 |
| Abrir otra vez | 3: el programa se vuelve a preguntar y lo demás está en el navegador |
| Mientras se mira el menú: lo de la próxima batalla | 315 |
| La música de la batalla | 1.310, y otros 900 en el tramo final |
| Arenas | 103 al entrar; 9.700 si se baja hasta el final |
| Touchdown | 1.300 al entrar |
| Tienda | 570 |

Medido con una partida recién salida del tutorial, a 1366×657, yendo de una pantalla a otra: lo ya visto no se vuelve a pedir.

- **Cada dibujo se pide al acercarse a él** (`alAcercarse`, que usa `imgWithFallback`). Lo de serie en el navegador pide a varias pantallas de distancia.
- **Antes de un combate**: el campo, las torres, quien vive en ellas y el mazo propio. Se adelantan mientras se mira el inicio, y el combate espera a tenerlos, 5 s como mucho; si tarda más de medio segundo, lo dice. Lo del rival y la fiesta del final van después.
- **La música, lo último.** Si tarda o no llega, suena la que toca el propio juego.
- `/royale/v1/` se queda 30 días en el navegador. Si cambia un dibujo, carpeta nueva y `FIJO`.
- El service worker no guarda nada de `/royale`.

## 6. Las monedas: el hueco

**Todavía son las suyas**: el oro y las gemas de dentro viven en la partida y no dan ni quitan nada en MultiGalaxia. Sitios preparados para cuando se junten:

- `marco.puente.cuenta` (ahora `null`): lo que tenga la cuenta y cómo pedir un cobro o un pago, como en Multiplica Birds (docs/BIRDS.md §6).
- `limpia`, en `crearPartidaGuardada()`: quita de la partida lo que pase a llevar el servidor.
- `royale/casa/juego/`: ahí va el monedero que sustituya a `economy/wallet.js`.

## 7. En línea

Online, Clan y el desafío en línea de cada evento están en el menú, como en el original, y su pantalla dice «¡Muy pronto!». Ningún rival de la máquina se hace pasar por un niño: los nombres de la máquina llevan «IA». `royale/casa/juego/firebase.js` es la pieza que habrá que escribir para que hable con el servidor de MultiGalaxia; las pantallas ya son las suyas.

## 8. Pruebas

| | Qué mira |
|---|---|
| `tests/unit/royale-copia` | La copia sin parches es la de origen; están todos los dibujos que se nombran; nada que no deba ser público; la partida más llena cabe |
| `tests/unit/royale-junto` | El paquete corresponde a sus fuentes y no pasa de peso |
| `tests/integration/royale-partida` | Guardar, dos ordenadores, topes, lo del profe, descarga y borrado de la cuenta |
| `tests/integration/royale-navegador` | En Chromium a 1366×657: 27 pantallas sin errores ni nada pedido fuera, un combate con teclas y clic, dos alumnos en un portátil, el profe |
