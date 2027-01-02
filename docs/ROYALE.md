# Operation Royale · contrato

Un juego del dueño de MultiGalaxia, anterior a la web: cartas, torres y tablas de multiplicar. Está **entero y tal cual**: su menú, su tutorial, sus modos, sus 163 cartas, sus 20 campos, sus jefes, su música y sus textos. No se rediseña ni se recorta. El original se llama «Multiplication Royale»; aquí, por decisión del dueño, **Operation Royale**: el nombre está en `shared/royale/contrato.js` y nada más (por dentro, carpetas, claves e identificadores siguen igual). Lo que cambia es lo que le hace falta para vivir en la web, en `royale/casa/`, y unos parches pequeños y apuntados (§2).

Está en el sitio del mapa donde estuvo «Torres de la Galaxia», y conserva su **identificador interno, `torres`**: el interruptor del profe, los favoritos, el último juego, la ruta `#/torres` y el aviso de `GET /api/me`. Así nadie pierde lo que tuviera puesto. Los archivos se llaman `royale`.

## 1. Archivos

| Ruta | Qué es |
|---|---|
| `shared/royale/contrato.js` | El nombre visible (el único sitio), `CONTRATO`, direcciones del paquete, topes de la partida, `problema()` y `TOPES` de peso |
| `royale/{src,css,content}/` | El juego, copiado. **No se toca a mano** (§2). No se sirve |
| `royale/huellas.json`, `royale/dibujos.json` | Huella de cada archivo de origen · huella del dibujo de origen de cada dibujo servido |
| `royale/casa/` | `entrada.js`, `arranque.js` (se engancha al juego), `puente.js` (§3), `almacen.js` (§4), `contenido.js`, `red.js`, `imagenes.js` y `adelanta.js` (§5), `royale.css` y `juego/` (lo que sustituye a piezas suyas, §2) |
| `tools/royale/{traer,parches,dibujos,juntar}.mjs`, `tools/royale/parches/` | Copiar, qué cambia, aligerar los dibujos y hacer el paquete |
| `tools/{parches-de-juego,juntar-juego}.mjs` | Lo común con Multiplica Birds |
| `public/royale/{royale.js,royale.css,contenido.json}` y sus `.br`, `hecho.json` | El paquete. Lo genera `juntar.mjs` |
| `public/royale/v1/` | Dibujos, música y letras. No cambian nunca dentro de su carpeta |
| `public/js/views/royale.js`, `public/css/views/royale.css` | La pantalla de la web |
| `public/js/core/royale-partida.js`, `server/{routes,services}/royale.js`, `695_royale.js` | La partida en la cuenta y lo del profe (§4) |
| `shared/birds/bajar.js`, `public/js/core/carga-de-juego.js` | Cargar con mala red (§5), común con Multiplica Birds |
| `public/js/core/partida-guardada.js`, `server/lib/partida-guardada.js`, `shared/partida-guardada.js` | Guardar una partida, común con Multiplica Birds |

## 2. Copia y parches

```
ROYALE_ORIGEN=<carpeta del juego> npm run royale:traer       # lee el origen, no escribe en él
ROYALE_ORIGEN=<carpeta del juego> npm run royale:dibujos     # solo si cambia algún dibujo
npm run royale:juntar                                        # con --comprobar, no escribe y falla si no corresponde
```

| | Cuántos | Qué son |
|---|---|---|
| Parches | 93 archivos | Unas líneas cambiadas, casi todas por las monedas (§6), en `tools/royale/parches/<archivo>.diff` |
| Sustituidos | 3 | Su cuenta y su nube, el programa de Firebase y las reglas de su base: los hace `royale/casa/juego/` |
| Quitados | 3 | La pantalla de cuenta, y las de clases y alumnos del profe: eso lo lleva MultiGalaxia |

Lo que se nota al jugar:

- En el inicio, el botón «Cuenta» es «← Mapa», en amarillo, y lleva al mapa de juegos. También se puede volver desde la bienvenida del tutorial y desde Ajustes.
- En un portátil hay además un botón «Volver al mapa» a la izquierda, fuera del marco (`public/js/views/royale.js`), donde en Multiplica Birds: desde 1340px de ancho en todas las pantallas menos en un combate, y desde 1276px solo en el inicio, que es más estrecho. Donde no cabe sin tapar, no sale.
- **En un portátil, la operación de una batalla sale en la columna de la derecha**, que en el original está vacía: solo es el hueco que deja el campo en el centro. Así no tapa las cartas, el elixir, las torres propias ni el marcador. Son los mismos botones, colores y letras en otro sitio, solo con CSS, al final de `royale/casa/royale.css`. Vale para todas las pantallas de batalla. La regla pide una ventana de 1180px de ancho, 521 de alto y proporción 8/5 o más (o, con el zoom subido, de 1080px y como mucho 560 de alto), y un ratón o un panel táctil: en un móvil y en una tableta, abajo como en el original. Una tableta grande tumbada **con ratón, lápiz o teclado con panel** puede contar como portátil, y ahí también sale a la derecha. Mientras está abierta, las cartas y el campo se ven pero no responden: en el original las cartas quedaban debajo, y en línea poner otra gastaría la energía de la que espera. `--bt-lado` repite la cuenta de columnas de `.bt-landscape` (`royale/css/battle.css`): si cambia una, cambia la otra. En Touchdown no salen operaciones durante el partido.
- En vez de oro y gemas hay un solo contador: las monedas de la cuenta (§6). Cada pantalla es la misma, con una pastilla en lugar de dos. El «+» de arriba lleva al regalo del día.
- El nombre es el de la cuenta: no se cambia dentro.
- Se dice «operaciones», no «multiplicaciones»: en `royale/src` con parches y en el contenido al juntar (`enOperaciones`, en `tools/royale/monedas.mjs`). Se quedan «tablas de multiplicar» y los nombres de cada operación en los ajustes y estadísticas del profe.
- La Zona del profesor se abre con cuenta de profe, sin PIN. Un alumno ve un candado.
- Online y Clan dicen «¡Muy pronto!» en su propia pantalla (§7).
- En Ajustes no está «Empezar de cero»: lo hace el profe (§4).
- Un profe lo tiene todo abierto (§4). Donde los alumnos ven «Desafíos del día», él ve «Ver el tutorial»; los desafíos siguen en «Modos».

- Se llega también desde la tienda común (`#/tienda?juego=torres` → `#/torres?abrir=tienda`): empieza en su tienda, con un botón «Otras tiendas» para volver. Con el tutorial sin acabar, primero el tutorial.

El combate, las operaciones, las cartas, los trofeos, las misiones, los logros, el contenido y los estilos no llevan ni una línea cambiada en `royale/` (el contenido se adapta al juntar): lo mira `tests/unit/royale-copia.test.js`, que además los quita todos y compara cada archivo con su huella.

**Para cambiar algo del juego**, en este orden:

1. ¿Se puede hacer desde `royale/casa/`? Entonces basta con `juntar`.
2. Si no: se edita `royale/src`, `npm run royale:traer -- --parches` (apunta lo cambiado), `npm run royale:traer` y `npm run royale:juntar`. **Nunca `royale:traer` a secas antes de `--parches`**: devuelve lo de los parches viejos y se pierde lo editado.

## 3. La pantalla y el puente

`#/torres` es una sola ruta (`#/torres/batalla`, la de antes, lleva al mismo sitio). El juego va en un marco (`<iframe srcdoc>`) de la misma página: hereda su CSP sin ninguna excepción, y al salir se quita el marco entero con su combate, sus dibujos y su música.

La página deja en el marco un objeto, `marco.puente`; el juego devuelve otro en `listo(mando)`. Cada lado está explicado en `royale/casa/puente.js` y `public/js/views/royale.js`. Si cambia, sube `CONTRATO`.

- **«Atrás» del navegador** es el del juego: cierra la ventana, vuelve a la pantalla de antes y, desde el inicio, sale al mapa. En un combate pregunta.
- **Con una ventana de la web delante, o la pestaña escondida**, el combate y la música se paran.
- **Apagado por el profe**: no se entra y quien está en el menú vuelve al mapa. Un combate empezado se deja acabar, hasta ver sus premios.
- **En el móvil y la tableta**: `ui/pantalla-completa.js` con `gira: false` (docs/CLIENT.md §6.19). De pie el juego ya tiene su reparto, así que ni se gira ni se tumba. «Pantalla completa» va en el hueco de arriba de su inicio, y solo ahí: no quita sitio ni tapa nada. En un combate tumbado está además el botón del propio juego. En un iPhone no hay botón, porque no haría nada: llena lo que da el navegador y enseña una vez a añadir la web a la pantalla de inicio, con el tutorial ya hecho.
- **El volumen** de la web manda sobre el del juego.
- **Sin ratón**: teclas 1 a 4 para elegir carta y un clic en el campo para ponerla. Ya lo tenía.
- **Pruebas**: con `window.__royalePruebas = true` y en `localhost`, el juego deja sus piezas en `__MR`. En cualquier otro caso no salen.

## 4. La partida y la cuenta

El juego escribe en lo que cree que es `localStorage` (`almacen.js`). Solo sale su partida, y va a la cuenta: en el ordenador del colegio no queda nada, salvo lo que no se haya podido mandar, con el número de la cuenta y solo hasta que llega o se cierra la sesión.

`GET /api/royale/save` → `{ rev, save, clase, cuenta }` · `PUT /api/royale/save?user=&rev=&writer=&seq=` con el JSON comprimido: la partida y lo hecho desde la última vez (§6). Tabla `royale_saves`, una fila por cuenta. Se agrupa y se manda cada 15 s, al acabar un combate y al salir.

- **Dos ordenadores**: el que escribe partiendo de una partida vieja recibe 409, y su pantalla dice «Has seguido en otro ordenador» con un botón para cargar la buena. No se abre solo. Lo hecho sin red en el que llega tarde no cuenta, y el aviso lo dice.
- **Lo pendiente, primero**: si al abrir no llega lo que se quedó sin mandar, el juego no se abre («No hay conexión · Probar otra vez»). Abrir la partida vieja sería perderlo. Vale también para Multiplica Birds. Si el servidor se rompe (500) tres veces con lo mismo, se deja.
- **Topes**: 600 KB en claro y 200 KB comprimida; con las órdenes que viajan con ella, 1,2 MB y 350 KB. Una partida con todo conseguido y las listas llenas ocupa menos de la mitad (`completa()`, en `tests/royale-kit.js`); al acabar el tutorial, 10 KB.
- `PARTIDA.version` es `CURRENT_SCHEMA` del juego. Una prueba mira que coincidan.

### La cuenta de un profe

Está **todo abierto**, para enseñarlo en clase: todas las cartas a un paso del nivel más alto, tres mazos hechos, los campos, los modos que piden trofeos, la Liga en línea, cualquier etapa de las carreras de arenas, los estadios, las tropas de torre, los adornos y el camino del evento de esos días. No le sale el tutorial. Las cartas de los mazos tienen lo justo para subirlas una vez, y hay dos cofres para abrir.

- **No se guarda nada**: ni la partida, ni monedas, ni Seguimiento. Cada vez que abre el juego es la misma, que hace el servidor (`royale/casa/muestra.js`). Lo que cambie jugando (un mazo, un adorno) dura hasta que sale. Lo que pone en la Zona del profesor para sus clases sí se guarda.
- **Sus monedas ahí dentro son de muestra**: empieza siempre con 5.000 (`DE_MUESTRA`), y suben y bajan como las de un alumno, para enseñar la tienda, las mejoras y los premios. Las de su cuenta no se mueven.
- Si ya tenía una partida, también lo ve todo abierto. La suya sigue en la cuenta, sin tocar.
- **El tutorial**, cuando quiera: «Ver el tutorial», en el inicio, o desde Ajustes. Se abre una partida nueva, como la ve un alumno el primer día, que tampoco se guarda. Al acabarlo o saltarlo vuelve a tenerlo todo.
- **Quién es profe lo dice el servidor** (`access.opensAll`) en `cuenta.estado.profe`. Un alumno que lo cambie en su ordenador solo cambia lo que ve: sus órdenes se repiten con lo suyo.

### Empezar de cero

Un alumno no puede: no sale en el juego, no hay orden para hacerlo, y el servidor no guarda encima de su partida una que tenga menos (`esOtra()`, en el contrato: otra fecha de nacimiento, o menos batallas, cofres, cuentas o tiempo jugado). Contesta 400.

Lo hace **su profe**, en Mis clases → el alumno → «Lo que juega» → Operation Royale → «Empezar de cero», con dos avisos. `DELETE /api/groups/:id/members/:userId/royale` → `{ hecho }` (`false` si aún no ha jugado). Solo el profe de esa clase y con ese alumno dentro.

- Se borra lo de este juego y nada más. Las monedas se quedan, y lo que ya se pagó una vez no se paga otra (`pagos`).
- Si el alumno está jugando, le llega `royale_cero`: se cierra el juego y dice «¡Empiezas de nuevo!». Si no le llega, lo que mande recibe 409 con `reason: 'cero'`. Si no estaba, se le dice la próxima vez que entra (`cero: true` en `GET /save`).

### Las clases

**Lo que pone un profe** en la Zona del profesor (qué operaciones salen, dificultad, cofres sin espera, eventos) se guarda en `royale_clases` y vale para sus clases: a cada alumno le llega al abrir el juego. Con varios profes, lo último que se puso. Al salir de la clase, deja de valer. Las clases, los alumnos y las cuentas se llevan en MultiGalaxia.

## 5. Peso, caché y carga por partes

Los dibujos de origen pesan 80,3 MB. Aquí, 38,7: el mismo dibujo al tamaño en que se ve, guardado en un WebP más ligero (`dibujos.mjs`). Los que así no encogían van tal cual.

| | KB, como viaja |
|---|---|
| Programa, estilos y contenido | 515 + 77 + 139 |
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

### Con mala red

Como en Multiplica Birds y con lo mismo (docs/BIRDS.md §5, «Con mala red»): lo que no contesta se corta y se repite solo, lo que va despacio pero avanza no se corta, y se aguanta un reinicio del servidor.

| Qué | Cómo |
|---|---|
| El programa, los estilos y el contenido | Los pide antes la página, con la partida ya abierta, y el marco los coge de la caché. Si pasan 25 s sin llegar nada sale «El juego tarda en cargar», con «Probar otra vez» y «Volver al mapa»; debajo se sigue intentando y, si llega, entra solo |
| La partida | Si contestan 502, 503 o 504 (el servidor se está reiniciando), se vuelve a pedir sola (`carga.insiste`). Con cualquier otro error, «Probar otra vez» |
| Los dibujos | El juego los pone con `img.src = …`, y el navegador esperaría siempre a uno que no contesta. `imagenes.js` cambia esa orden dentro del marco: baja primero el dibujo (`red.js`) y lo pone cuando ya está. Mientras, se ve el emoji que el propio juego tiene debajo |
| Un dibujo que no hay manera de bajar | Da su error de siempre: queda el emoji. Se vuelve a pedir la próxima vez que se dibuje; en un combate, la próxima vez que se abra el juego |
| Antes de un combate | 5 s como mucho, y empieza. Los que lleguen después aparecen en su sitio |
| La música | Tres veces, y si no, la que toca el propio juego |
| Lo que se adelanta mirando el menú | De dos en dos, y se deja al cambiar de pantalla |

Los fondos que pone el CSS (el cartel de un evento, el público de un estadio) los sigue pidiendo el navegador: si uno no llega no sale, y nada lo espera.

Al salir no se queda nada en la memoria: medido entrando y saliendo cinco veces, con un combate en cada una.

## 6. Las monedas

**Un solo dinero: las monedas de la cuenta.** El oro y las gemas del original no existen. Las gemas de MultiGalaxia no se usan ni se tocan, y nada se compra con dinero de verdad. Por dentro el juego las sigue llamando `gold`.

### Cuánto

`tools/royale/monedas.mjs` convierte `royale/content/` al juntar; los archivos del original no se tocan.

| | Original | Aquí |
|---|---|---|
| Se gana | 10 de oro · 1 gema | 1 moneda · 1 moneda |
| Se paga | 10 de oro · 1 gema | 1 moneda · 2 monedas |
| Lo que daría 0 o 1 (batallas, entrenamiento, retos…) | | A mano, en `A_MANO`: ganar, empatar y perder una batalla, 6, 4 y 2 |
| Cambiar gemas por oro | En la tienda | No está: no hay nada que cambiar |

Los eventos que dan más oro dan más monedas: con el Festival de Invierno, el regalo de 30 del tutorial es de 38, y la pantalla lo dice.

**Topes**, en `royale/casa/caja.js`:

- **400 al día** por lo que se repite: batallas, cofres, misiones del día.
- **Lo de una sola vez** (camino de trofeos, niveles, logros, la primera victoria ante un jefe, el tutorial) va aparte. Cada premio se paga una vez en la vida, aunque su profe ponga la partida a cero; lo de un evento vuelve al año siguiente.
- Todo entra en las **1.500 diarias** de la web. Lo de una sola vez que no cabe **no se pierde**: queda a deber (`debe`) y llega otro día. El juego avisa de las tres cosas, una vez al día.
- **Gastar no tiene tope.** Solo hace falta tenerlas.
- Entre dos batallas pagadas pasan 20 s, y los aciertos que se pagan son los contestados.
- **Un profe** ni gana ni gasta en su cuenta: juega con monedas de muestra (§4).

### Quién manda: las órdenes

El juego hace cada cosa al momento, como el original, y la apunta como una **orden**. El servidor la repite con **el mismo código**, sobre lo que él tiene guardado, con la misma hora y los mismos dados. Lo que vale es lo del servidor.

| Archivo | Qué hace |
|---|---|
| `royale/casa/ordenes.js` | Qué es una orden y qué partes de la partida son del servidor. Vale para los dos lados |
| `royale/casa/caja.js` | Topes, lo pagado y lo que se debe. Para los dos lados |
| `royale/casa/hora-y-azar.js` | La hora y los dados del juego. Dentro de una orden, parados y con la semilla `<semilla de la cuenta>:<número>` |
| `royale/casa/pedidos.js` | En el ordenador: apunta las órdenes, las manda y se ajusta a lo que contesta el servidor |
| `royale/casa/servidor.js` → `server/royale/motor.js` | El motor sin pantalla. Lo hace `royale:juntar`, y una prueba mira que corresponda |
| `server/services/royale/ordenes.js` | Repite las órdenes, mueve las monedas de la cuenta y apunta las operaciones, todo en la transacción que guarda la partida |
| `698_royale_encargos.js` | Lo que da o quita cada batalla en línea, una fila por jugador. Lo aplica la orden `encargo` (docs/ROYALE-EN-LINEA.md §10). De lo en línea, también son órdenes `onlineRoad.*`, `onlineLeague.*`, `duo.*` y `eventChallenge.*` |
| `696_royale_monedas.js` | Tabla `royale_cuentas`: semilla, última orden hecha y lo pagado |

**Son del servidor** (`DEL_SERVIDOR` y `TROZOS`): las cartas y sus niveles, los cofres, la tienda, los trofeos y su récord, las arenas abiertas, los dos caminos con lo ya cobrado, lo de la Ronda de premio, las ligas y temporadas del Competitivo, las tropas de torre, los adornos que se tienen y el nivel. Lo demás (mazos, ajustes, estadísticas, cuánto llevan las misiones) lo pone el ordenador.

`PUT /api/royale/save` lleva la partida sola o este sobre:

```json
{ "save": {}, "ordenes": [{ "n": 8, "nombre": "chests.open", "args": ["c12", {}], "t": 1798794000000, "antes": {}, "sobran": [] }], "mates": [{ "m": 31, "k": "mul:7x8", "d": "56", "ok": true, "ms": 2100 }] }
```

- `n` y `m`: números seguidos. Uno ya hecho no cuenta otra vez, llegue como llegue: así **no se cobra ni se paga dos veces**. Saltarse una orden es un `400`.
- `antes` y `sobran`: lo que era distinto en la partida justo antes de esa orden.
- Como mucho 400 órdenes y 300 operaciones por envío. Se hacen 40 de una vez: la respuesta lleva `quedan: true` y el ordenador lo manda otra vez hasta acabar, también si la página se cerró sin red. Sin red mucho rato, el ordenador manda las 200 primeras (o lo que quepa) y luego las demás; si se cierra antes de volver la red, solo quedan apuntadas esas 200.

Contesta `{ rev, cuenta: { hechas, mates, ahora, estado }, quedan?, corrige? }`. `estado.saldo` son las monedas que quedan. `corrige` llega solo si al servidor le ha salido otra cosa (por ejemplo, las monedas se habían gastado en otra pestaña), y el juego se queda con eso sin decir nada. `GET /api/royale/save` lleva además `cuenta.semilla` y, si aún no hay partida, `nueva`: la primera, hecha por el servidor.

Los movimientos salen en el historial de la cuenta con el motivo `royale`, y las compras, `shop:royale:…`.

**«Última partida»** (docs/CONTROL.md §1.5): `royale_cuentas.jugado` es la hora de la última orden que es jugar (`JUGAR`, en `ordenes.js`): una batalla, un entrenamiento, un reto. Abrir el juego, comprar o abrir un cofre no cuenta.

**El Seguimiento del profe**: cada tabla, división, suma, resta o cálculo mental contestado se corrige en el servidor y se apunta donde las de los Clásicos (`classics.noteCalc`). Los problemas con texto y las series se pagan, pero no se apuntan: no son una operación suelta.

**Lo que no evita**: el servidor no ve la batalla. Quien sepa trucar el programa puede decir que ha ganado o que una misión está hecha, igual que puede mirar qué saldrá en su próximo cofre. Lo frena esto:

- Cada premio único (camino, nivel, logro, misión, jefe, paso de un evento) se da **una vez entero**: monedas, cofres, cartas y experiencia (`da()`, en `caja.js`). Los del día, una al día; las ofertas de un evento, hasta agotarlas. Si el profe pone la partida a cero vuelven a darse las cosas, que se han perdido todas, pero no las monedas.
- Entre dos victorias pasan 20 s: una pegada a otra cuenta como empate y no da trofeos, experiencia ni cofres.
- Una orden no puede ser de antes de abrir el juego por primera vez, ni de hace más de 7 días, ni ir más de 1 minuto por delante.
- Los cofres sin espera los pone el profe de su clase: lo que diga la partida no cuenta.
- 400 monedas al día por lo que se repite.

No puede ponerse monedas, cartas, cofres ni trofeos a mano, ni comprar sin tener para pagarlo.

**Para añadir algo que mueva monedas, cartas, cofres o trofeos**: que sea una orden, en `METODOS` o `sueltas()`. Lo que se haga por fuera, el servidor lo deshace en el siguiente guardado. Dentro de una orden no valen `Math.random` ni `performance.now`: solo la hora y los dados de `hora-y-azar.js`.

## 7. En línea

Tiene su contrato: `docs/ROYALE-EN-LINEA.md`. Está abierto: Online (Clásico, Touchdown, Elección, 2 contra 2, Competitivo), Clan con sus guerras y el desafío en línea de cada evento. Con `ABIERTO` en `false` (`shared/royale/linea.js`) todo eso sigue en el menú y dice «¡Muy pronto!». Ningún rival de la máquina se hace pasar por un niño: los nombres de la máquina llevan «IA».

## 8. Pruebas

| | Qué mira |
|---|---|
| `tests/unit/royale-copia` | La copia sin parches es la de origen; están todos los dibujos que se nombran; nada que no deba ser público; la partida más llena cabe |
| `tests/unit/royale-junto` | El paquete corresponde a sus fuentes y no pasa de peso |
| `tests/integration/royale-partida` | Guardar, dos ordenadores, topes, lo del profe, descarga y borrado de la cuenta |
| `tests/integration/royale-profe`, `royale-profe-navegador` | La cuenta de profe, todo abierto y sin apuntar nada; el tutorial cuando quiera; y «Empezar de cero»: quién puede, qué conserva y qué le pasa a quien está jugando |
| `tests/unit/royale-monedas` | Los precios y premios convertidos, los topes, lo que se paga una vez, el motor, y que en los textos no queda oro ni gemas que sean dinero |
| `tests/integration/royale-monedas` | El servidor: no paga ni cobra dos veces, una moneda de menos, lo inventado, el Seguimiento y las tandas |
| `tests/integration/royale-monedas-navegador` | En Chromium: regalo del tutorial, tienda, cofres, mejoras y batallas. Lo del ordenador y lo del servidor coinciden sin una corrección. Mucho rato sin red, con la página abierta y cerrándola |
| `tests/integration/royale-carga-navegador` | Mala red: lo colgado, 502, cortes, dibujos a medias, el servidor caído, el aviso; y entrar y salir varias veces sin que crezca la memoria |
| `tests/integration/royale-batalla-navegador` | La operación de una batalla en el portátil: mide que no pisa el campo, las cartas, el elixir ni el marcador y que cabe entera, al preguntar y al fallar, en cinco tamaños y en cada modo. También con la pista en fácil, el doble clic y que en línea no se ponga otra carta a la vez. En móvil y tableta, que no cambia nada |
| `tests/integration/pantalla-completa-navegador` | En el móvil: pantalla completa, poner una carta con el dedo, el aviso de rendirse se quita, la muesca y el consejo del iPhone |
| `tests/integration/royale-navegador` | En Chromium a 1366×657: 27 pantallas sin errores ni nada pedido fuera, un combate con teclas y clic, «¡Jugar!» en los desafíos del día, dos alumnos en un portátil, el profe |
