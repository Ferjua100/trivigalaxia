# Torres de la Galaxia · contrato

El juego de cartas y torres con cálculo mental, dentro de MultiGalaxia. **Este documento manda** entre las partes que lo hacen. Si algo no cuadra con el código, se avisa a D y se cambia aquí primero.

**Entrega 1:** contra la máquina. 4 mazos hechos, 3 campos, 3 niveles, operaciones de su curso, resultado, aciertos y «Otra vez». **Sin** monedas, XP, copas, cofres ni mazos propios, y sin nombrarlos en pantalla. El profe aún no ve estas respuestas en «Mis clases», y su panel lo dice.

## 1. Quién hace qué

Cada archivo tiene un solo dueño. Quien necesite algo de otro lo pide; no lo edita.

| Parte | Suyo |
|---|---|
| **A · Motor y datos** | `shared/torres/src/**`, `shared/torres/datos/**`, `shared/torres/pregunta.js`, `tools/torres/**`, `public/torres/**` (lo genera, no se escribe a mano), `docs/CREDITOS.md`, `tests/unit/torres-{motor,datos,junto}*` |
| **B · Pantalla** | `torres/pantalla/**`, `public/js/views/torres.js`, `public/js/views/torres-batalla.js`, `public/js/views/torres/**`, `public/css/views/torres.css`, `tests/integration/torres-*-navegador*` |
| **D · Casa y profe** | `shared/torres/contrato.js`, `docs/TORRES.md`, `public/js/art/torres/**`, `server/routes/torres.js` (en la entrega 2 pasa a C), `package.json` y su lock, todo lo que ya existía en la web, `tests/unit/torres-casa*`, `tests/integration/torres-casa*` |

Las dos vistas y `torres.css` las ha dejado D funcionando con lo mínimo; desde aquí son de B. Las pruebas `torres-casa*` siguen siendo de D: si B cambia algo que vigilan (los `data-act` de §4), lo avisa.

**Para no esperarse:** A y B parten de `shared/torres/contrato.js`, que ya está. B trabaja contra el motor de origen (solo lectura) hasta que A deje el suyo: los `import` de `torres/pantalla/` al motor se escriben con el alias `@motor/…`, y el alias lo pone `juntar.mjs` (`--motor=<carpeta>` lo cambia; de salida, `shared/torres/src`). El árbol de `shared/torres/src` es **el mismo** que el `src/` de origen, así que cambiar de uno a otro no toca ni una línea.

## 2. Archivos

| Ruta | Qué es |
|---|---|
| `shared/torres/contrato.js` | Nombre visible, `CONTRATO`, `PAQUETE`, `MAZOS`, `CAMPOS`, `NIVELES`, `DE_SALIDA`, `eleccion()`, `cursoDe()`, `TOPES`. Sin imports |
| `shared/torres/src/**` | Motor copiado, con el árbol de origen. Los cambios se hacen en `traer.mjs`, no a mano, y se comprueban con huellas |
| `shared/torres/datos/*.json` | Cartas, criaturas que invocan, campos, rivales, reglas, torres. `mazos.json`: `{ [id de MAZOS]: { cartas: [8 ids], rival: [8 ids] } }` |
| `shared/torres/datos/frases.json` | Qué hace cada carta que se puede llevar, en 50 letras como mucho. Sale en «Ver las cartas» y al elegirla en la batalla |
| `shared/torres/pregunta.js` | Las operaciones y sus cuatro respuestas (§3.3) |
| `torres/pantalla/entrada.js` | Entrada del paquete: exporta `CONTRATO` y `montar`. No se sirve |
| `torres/pantalla/torres.css` | Estilos de la batalla, **todos** bajo `.torres`. No se sirve |
| `tools/torres/traer.mjs` | Copia el motor y recorta los datos |
| `tools/torres/dibujos.mjs` | Reduce los dibujos. Lee los de origen donde están; no los copia |
| `tools/torres/juntar.mjs` | `npm run torres:juntar`: hace el paquete. Con `--comprobar` no escribe y sale con error si no corresponde |
| `public/torres/torres.js`, `torres.css`, `contenido.json` | El paquete, y al lado su `.br` (brotli 11) |
| `public/torres/hecho.json` | `{ contrato, fuentes: { ruta: sha256 }, salidas: { ruta: sha256 } }`, sin fechas |
| `public/torres/dibujos/v1/<tipo>/<id>.webp` | `<tipo>`: `cartas`, `tropas`, `torres`, `campos`, `efectos` |
| `public/torres/musica/v1/*.ogg` | Los dos temas de la batalla (§6) |

`esbuild` es solo dependencia de desarrollo: el servidor no lo instala (`npm ci --omit=dev`) y ninguna prueba del proyecto puede necesitarlo. La prueba de «corresponde a su fuente» compara las huellas de `hecho.json` con los archivos.

**Mazos** (A comprueba que cada uno lleve 3 cartas con operación o más, y que las 8 estén entre las 30):

| id | Cartas |
|---|---|
| `valientes` | aprendiz_escudo, arqueras_gemelas, duendes_saltarines, buhos_mensajeros, canon_contador, lluvia_flechas, gigante_bonachon, mago_chispas |
| `fanfarria` | gigante_bonachon, trompetero_real, arqueras_gemelas, abejas_zumbonas, espantapajaros_guardian, lluvia_flechas, bola_fuego, petardito |
| `bosque` | brote_bosque, jabali_trueno, hada_sanadora, enredadera_atrapadora, petardito, champinon_trampa, abejas_zumbonas, nido_dragoncitos |
| `dragones` | petardito, salamandra_chispa, dragoncito_brasa, reina_dragona, torre_lupa, nido_dragoncitos, bola_fuego, buhos_mensajeros |

Las cartas de verdad son las de `shared/torres/datos/mazos.json`. Ahí está también el mazo de la máquina (`rival`), hecho a mano y siempre el mismo para cada mazo de quien juega.

## 3. El paquete

```js
export const CONTRATO;                         // el de shared/torres/contrato.js al juntarlo
export async function montar(el, opciones);    // → mando
```

La vista lo pide con `import('/torres/torres.js?v=<versión>')` y pone ella `torres.css`. Si `CONTRATO` no es el suyo, enseña «Hay una versión nueva del juego».

### 3.1 `opciones`

| Campo | |
|---|---|
| `mazo`, `campo`, `nivel` | Ids de `MAZOS`, `CAMPOS` y `NIVELES`, ya comprobados. `nivel` en el motor: `facil`→`easy`, `normal`→`normal`, `dificil`→`hard` |
| `curso` | De 1 a 6 |
| `semilla` | Entero de 0 a 2³²−1. Con la misma semilla y las mismas órdenes sale la misma batalla |
| `version` | Texto que se añade como `?v=` a `contenido.json`. A dibujos y música, **no** |
| `sonido` | `{ efectos, musica }`, de 0 a 1. 0 es callado: ni se descarga la música |
| `menosMovimiento` | Sin temblores, destellos ni cámara lenta |
| `explicar` | Opcional. `true`: es su primera vez, y la batalla enseña a jugar en tres frases, parada hasta echar la primera carta. Se puede saltar |
| `preguntas` | Opcional: `{ pedir, contestar }` (§3.3). Si falta, las del paquete: `crearPreguntas({ curso, semilla })`. En la entrega 2 la vista pasará unas que hablan con el servidor |
| `alAcabar(resultado)` | Una sola vez, cuando la batalla ha terminado y se ha visto su final (como mucho 3 s después). No se llama si se desmonta antes |
| `alSonido(si)` | Opcional. Se ha pulsado el botón del sonido: `true`, que suene. La vista cambia los ajustes de sonido de la web y se lo cuenta con `ajustar()`. Sin esto no sale el botón |
| `alSalir()` | Se ha pulsado el botón de salir de la batalla. El paquete no pregunta nada: la vista cambia de pantalla y su guarda pregunta |

`el` es un `div.torres` vacío que ocupa toda la ventana. El paquete solo toca lo que hay dentro: nada en `body`, `html` ni `location`, y nada de `localStorage`.

`montar` se cumple cuando **ya se puede jugar** (datos, dibujos de la mano y del campo). Rechaza si falta algo imprescindible; antes deja `el` vacío y todo suelto. Un dibujo suelto o la música que no llegan no son un fallo. A los 30 s la vista se cansa de esperar.

### 3.2 `mando`

| | |
|---|---|
| `desmontar()` | Suelta todo: oyentes, relojes, animación, sonido. Se puede llamar dos veces |
| `pausar(si)` | Para o sigue la batalla, el sonido y el reloj de la operación. La vista la usa cuando hay cualquier ventana delante. Con la pestaña oculta el paquete se pausa solo |
| `ajustar({ sonido, menosMovimiento })` | Cambia lo que venga, sin parar |

### 3.3 La operación

```js
crearPreguntas({ curso, semilla }) → { pedir, contestar }                     // shared/torres/pregunta.js

await pedir({ motivo, carta })     → { id, texto, opciones, segundos }
//   motivo: 'carta' | 'poder'      carta: id de la carta
//   id: texto, único en la batalla   texto: '6 × 4'   opciones: 4 números distintos, ya barajados, con la buena   segundos: los que tiene

await contestar(id, valor)         → { bien, resultado, truco }
//   valor: uno de `opciones`, o null si se acaba el tiempo      resultado: el número bueno      truco: frase corta o null
```

- Las operaciones salen de `makeOp` de `shared/clasicos/calculo.js`, y se corrigen con su `check`. Es el **único** archivo del juego que lo importa, y solo llega al navegador dentro del paquete. Hay una prueba que lo vigila (`clasicos-contrato`). En la entrega 2 corrige el servidor y esa excepción se quita.
- `pedir` **no** lleva la respuesta, y las dos son promesas, para que cambiar a las del servidor no toque la pantalla.
- Una sola a la vez. `contestar` con un `id` ya contestado devuelve lo mismo que la primera vez.
- Si `pedir` falla o tarda más de 2 s, la carta sale **sin potencia** y no cuenta ni bien ni mal.
- Las tres falsas son creíbles (una tabla al lado, una decena, llevarse mal una), nunca negativas ni absurdas.

### 3.4 Las órdenes

Lo que hace quien juega, tal como lo apunta el motor. Con la semilla basta para repetir la batalla.

```js
{ tick, type, payload }
```

| `type` | `payload` |
|---|---|
| `deploy` | `{ cardId, x, y, buff }`; `buff`: `{ statMult }` si acertó (§3.6), o `null` |
| `ability` | `{ unitId, quality }` |
| `bonusElixir` | `{ amount }`: la energía de regalo, cada 3 aciertos (§3.6) |
| `surrender` | `{}` |

Son solo las del lado 0 (quien juega), en orden de `tick`, que es un entero. Como mucho `TOPES.ordenes`, y `TOPES.ordenesKB` en JSON. Los nombres de dentro (`bonusElixir`) no se traducen: son del motor. En pantalla se dice **energía**.

### 3.5 El resultado

```js
{ contrato, semilla, mazo, campo, nivel,
  resultado,                    // 'gana' | 'pierde' | 'empate'
  motivo,                       // el del motor: 'king' | 'time' | 'towerHp' | 'draw' | 'overtime' | 'surrender'
  estrellas, estrellasRival,    // 0 a 3, las torres derribadas
  segundos, cartas,             // cuánto ha durado y cuántas ha echado
  preguntas: { bien, mal },     // sin contestar a tiempo es «mal»
  respuestas: [{ id, valor }],
  ordenes: [ … ] }              // §3.4
```

### 3.6 Lo que da acertar

Decidido por el dueño: **«Más fuerza al acertar»**. La regla es una sola, `ACERTAR` en `tools/torres/cartas.mjs`, y viaja en `reglas.json` como `rules.mathBonus`:

| | | |
|---|---|---|
| `statMult` | 1,5 | La carta sale con la mitad más de vida y de daño, sea cual sea. El motor no deja pasar de 1,5 |
| `elixir`, `every` | 2, 3 | Cada 3 aciertos, 2 de energía de regalo |

- Vale para las cartas con operación (`mathGate`): 10 tropas y la Torre Lupa. **Ningún hechizo trae operación**, porque no se vería la fuerza. Los poderes van aparte: si se acierta, salen; si no, no.
- Lo que sale de una carta al cambiar de forma (Brote → Roble) conserva la fuerza.
- **Fallar no quita nada**: la carta sale como es y gasta lo mismo. En pantalla se dice «Sale con su fuerza de siempre».
- **Se ve**: «¡Más fuerza!» un momento sobre la carta y, mientras viva, más grande, con aro y brillo dorados y una estrella junto a su vida.
- La máquina no contesta operaciones ni recibe esa fuerza. En Difícil juega mejor que antes (`skill` de 0,8 a 0,9, en `rivales.json`), y contra «Fanfarria» lleva un Cañón en lugar de la Tetera, porque ese mazo ganaba bastante más que los otros.

De cada 100 batallas, las que gana cada muñeco de `medir.mjs` según las operaciones que acierte (4 mazos × 3 campos × 20 semillas: 240 por casilla):

| Muñeco | Nivel | 0 % | 50 % | 75 % | 100 % |
|---|---|---|---|---|---|
| Muy torpe | Fácil | 68 | 83 | 88 | 92 |
| Muy torpe | Normal | 5 | 13 | 19 | 24 |
| Muy torpe | Difícil | 1 | 3 | 4 | 5 |
| Torpe | Fácil | 98 | 98 | 98 | 99 |
| Torpe | Normal | 33 | 54 | 61 | 73 |
| Torpe | Difícil | 3 | 14 | 15 | 22 |
| Atento | Fácil | 99 | 99 | 100 | 100 |
| Atento | Normal | 82 | 92 | 93 | 95 |
| Atento | Difícil | 20 | 40 | 53 | 67 |

Por mazos, en Difícil y acertándolo todo, el atento gana de 58 a 75. Ninguno es el mejor en todos los niveles.

    node tools/torres/medir.mjs --acierta=0,50,75,100 --veces=20 --detalle

## 4. Pantallas

| Ruta | Vista | |
|---|---|---|
| `#/torres` | `torres.js` | Elegir mazo, campo y nivel, y «Ver las cartas» del mazo (`torres/cartas.js`). Es la portada del juego, con su menú |
| `#/torres/batalla?mazo=…&campo=…&nivel=…` | `torres-batalla.js` | Sin menú. Lo que no valga en la dirección se cambia por `DE_SALIDA` |

- **Un solo nombre:** `TORRES_NAME`. Ningún otro archivo de código lo lleva escrito; hay una prueba. Por dentro todo es `torres`.
- **Apagado por el profe** (`CONTROL.switchableModes`, `torres`): desaparece su mundo del mapa y no se empieza ninguna batalla, tampoco con la dirección escrita ni con «Otra vez». La que está en marcha se deja acabar, como en los demás juegos (`IN_PLAY`, `core/games.js`).
- **Aviso en `GET /api/me`:** `notices.torres`, siempre `true`. El mapa de juegos espera a tenerlo.
- **Al salir a media batalla** se pregunta. **Al recargar o cerrar** lo pregunta el navegador (Safari del iPhone no lo hace). Una batalla recargada se pierde: empieza otra.
- **Con cualquier ventana delante la batalla se para**: la vista mira si `#app` está inerte, que es lo que hacen `ui/modal.js` y `ui/rewards.js`. Las teclas son de la ventana.
- **En la batalla no sale nada encima**: `torres-batalla` está en `IN_GAME` (`online/global.js`) y en `NOT_HERE` (`gifts.js`, `guide-news.js`, `emote-news.js`). Con el resultado puesto ya salen las invitaciones (`resultadoPuesto`); lo demás espera a salir. El aviso de «Sin conexión» no se enseña: la batalla no usa la red.
- **La primera vez**, si se elige una carta que cuesta más de lo que hay, se dice que se elija otra: con la batalla parada la energía no sube.
- **Las cartas nunca pisan el campo**: su tamaño sale del alto y del ancho que quedan (`reparte()`, `mesa.js`). Si a los lados no caben, el reparto es el de columna. La cuenta y el consejo encogen la letra antes que salirse o mover las cartas.
- **Si se acaba con las mismas estrellas** y decide la vida de las torres (`motivo: 'towerHp'`), el resultado lo dice: sin eso no se entiende quién ha ganado.
- **Si el paquete no llega:** aviso con «Volver» y «Probar otra vez». Cada intento usa otra dirección, porque algunos navegadores guardan el fallo.
- `data-act` de la vista: `volver`, `otra-vez` (tras un fallo), `otra` (tras el final).
- Sin ratón: todo con clics cortos **y** con teclado, sin arrastrar. Una carta soltada fuera del campo se queda elegida. Zonas de 44 px o más.

**Palabras que no salen en pantalla:** Royale, IA, Torre del Rey (→ **Torre central**), corona (→ **estrella**), elixir (→ **energía**), gema, oro, cofre, copa, trofeo, clan, nivel de carta, muerte súbita (→ **tiempo extra**), Asesino del Vacío. La energía no se dibuja como una gota morada. Sin emojis como iconos. El rival es **la máquina**.

## 5. Qué se guarda

Solo en el equipo, por cuenta: lo último que se eligió y si ya se sabe jugar.

```js
localStorage['tg:torres'] = { [id de jugador]: { mazo, campo, nivel, sabe, t } }     // t: cuándo; se quedan los 40 últimos
```

`sabe: true` se pone a los 20 s de batalla, aunque después se recargue o se cierre; sin él, la vista pasa `explicar: true`.

Lo lee y lo escribe **solo** `public/js/views/torres/guardado.js`. Nada de aciertos, resultados ni nombres. En el servidor, nada.

## 6. Cómo viaja

- **Los tres archivos del paquete** se mandan ya comprimidos (`.br`) a quien lo entiende, y comprimidos al vuelo a quien no. `no-cache`: se pregunta siempre si han cambiado.
- **Dibujos y música:** en producción, 30 días en la caché del navegador sin volver a preguntar, y fuera de la del service worker. Por eso, **si cambia uno, cambia la carpeta** (`v1` → `v2`) en `PAQUETE`. Nunca se reescribe un archivo ya publicado.
- Nada se baja hasta entrar en una batalla. El mapa de juegos solo carga su dibujo, `/img/mapa/torres.svg` (docs/MAPA-JUEGOS.md §6).
- **Música:** `batalla_epica.ogg` (la batalla) y `batalla_final.ogg` (el tramo final), después de poder jugar y solo si el volumen no es 0. Si el navegador no la reproduce, la sintetizada. Ninguna otra.
- CSP de siempre: sin `eval`, sin estilos ni guiones en línea, sin `blob:`, sin nada de fuera.
- Al cambiar el paquete o una vista ya publicados, D sube `VIEWS_VERSION`.

**Topes** (`TOPES`; KB de 1024):

| | Tope | Referencia medida |
|---|---|---|
| Programa, `.br` | 200 KB | 177 |
| Estilos, `.br` | 30 KB | 27 |
| Datos, `.br` | 35 KB | 26 |
| Dibujos, todos | 3,5 MB | unos 3, sin medir |
| Un dibujo | 150 KB | |
| Dibujos de una batalla | 1.600 KB | |
| Música | 2,5 MB | 2,2 |

## 7. Pruebas que hay que pasar

| | Quién |
|---|---|
| El motor copiado hace lo mismo que el de origen: 72 partidas con los datos recortados, con sus huellas guardadas. En Node, Chromium y WebKit. Cuentas exactas (`setDeterministicMath(true)`) siempre | A |
| 4 mazos × 3 campos × 3 niveles: «Fácil» se gana casi siempre; las cartas de los dos lados, al mismo nivel | A |
| Acertar ayuda: ×1,5 de vida y daño en toda carta con operación, y el mismo muñeco gana bastante más acertándolo todo que fallándolo todo | A |
| Datos: ninguna carta sin dibujo, ninguna fuera de las 30, ninguna palabra de §4, ninguna dirección de fuera | A |
| Operaciones: cuatro distintas, con la buena, en 1.000 por curso; la respuesta no va en `pedir` | A |
| `hecho.json` corresponde; todo dentro de `TOPES`; cada `.br` es su archivo | A |
| Batalla entera solo con clics, y otra solo con teclado, a 1366×657, 1280×585 y 390×844. Clic con 16 y 30 px de temblor | B |
| Entrar y salir 10 veces: no suben oyentes ni nodos (en el origen, 23 y 158 por entrada) | B |
| `alAcabar` una sola vez; con el resultado se repite la batalla y sale igual | B |
| Dos cuentas en el mismo equipo no comparten nada | B y D |
| Su mundo en el mapa, apagado, aviso si no llega el paquete, versión, caché y compresión | D |
| 19 entrando a la vez, ninguna respuesta sin comprimir | D |
| En la batalla no sale nada encima, y con una ventana delante se para (`torres-avisos-navegador`) | D |
| Prueba corta (`torres-corta-navegador`, unos 5 s): del mapa a la batalla de verdad, con el servidor en producción. La primera que hay que pasar si se toca algo | B |
| A mano, antes de publicar: un portátil de clase con panel táctil y un iPhone | El dueño |

## 8. Sin decidir o sin comprobar

- Si «Fácil» es fácil para un niño de 8 años: solo se ha medido con la máquina jugando por él.
- Todo lo de §3.6 sale de muñecos, no de niños. Un niño muy lento que lo falle todo gana en Fácil unas 7 de cada 10. A un niño atento, en Normal, le sale bien casi siempre.
- Si 4-5 operaciones por batalla son bastantes.
- Parecidos con otro juego comercial que decide el dueño: la corona pintada en las torres centrales, el campo con río y dos puentes, y los números de algunas cartas. En los comentarios del motor copiado quedan palabras del original; en pantalla, ninguna.
- No hay botón de pausa: «Salir» la para mientras pregunta.
- La ficha del profe en «Mis clases» y los premios son de la entrega 2; las cartas de los cofres y mejorarlas con monedas, de la 3.
