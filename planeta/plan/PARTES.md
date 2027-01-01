# El planeta: cómo construirlo por partes

Contrato: `P/plan/PLANETA.md`. Aspecto: `P/capturas/muestra-planeta-2.html`. Es la **parte 7** del reparto del clan (`S/clan/plan/PARTES.md`), en seis trozos. **Nada está construido en el juego. Para empezar hace falta el sí del dueño a la muestra, y para publicar, otro sí.**

## 1. Antes de empezar

1. **Abrir la muestra en un portátil de la clase y en un iPhone.** Es lo único que no se ha podido saber aquí, porque este ordenador no tiene tarjeta gráfica. Girar el planeta entero tiene que ir a 20 imágenes por segundo o más, y llevar una cosa por el suelo no puede ir a tirones. Si no llega, la 7c va primero y sola, con lo que dice PLANETA §12.
2. Poner en CLAN.md y en el reparto del clan lo de `PARA-CLAN.md`. Lo hace un programa en un minuto.
3. La parte 0 del clan, terminada: permisos (`clanAccess.js`), migración 610, rutas y pantallas vacías ya registradas.

## 2. Los seis trozos

**Un archivo, un dueño.** Quien necesite algo de un archivo ajeno, lo pide.

| | Trozo | Hace | Archivos suyos | Parte de | Tamaño |
|---|---|---|---|---|---|
| **7a** | **Reglas y servidor del planeta** | Los números, el filtro de qué partida cuenta, crecer, votar, el almacén, los turnos, las tierras libres, las copias, y **lo que se mira antes de guardar** | `shared/planeta/` (los dos JSON, `cuenta.js`, `fechas.js`, `geometria.js`, `altos.js`, `comprobar.js`, `cambios.js`), migración 620 entera, `services/planet.js`, `routes/planet.js`, `docs/PLANETA.md`, `tests/unit/planeta-*` | `P/pruebas/sistema`: `votos.mjs`, `fila.mjs`, `fechas.mjs` y `comprobar.mjs` · `P/pruebas/n2-cierre/comprobar.mjs` (61 comprobaciones): se copian casi tal cual y pasan a ser pruebas del juego | grande |
| **7b** | **Las cosas y las casas, en el servidor** | Qué ha ganado cada cual (`settle`), también los muebles; los contadores `pl:` y sembrarlos con el historial; elegir una de tres; jardín, habitaciones, «De obras», visitas, detalles, Lumi y las copas con su fecha | `services/home.js`, `routes/home.js`, `tests/unit/casa-*` | `cosas.mjs` y `datos.mjs` | grande |
| **7c** | **El motor** | El planeta que se gira, la luna, el corazón, colocar cosas (`manos.js`), las reacciones y los sonidos | `public/js/planeta/`, `css/views/clan-planeta-motor.css`, `public/img/planeta/<versión>/` | `P/maqueta/planeta` (ya hecho); cambiar el prefijo `pl-` por `gp-` y unir los sonidos con `public/js/audio` | mediana |
| **7d** | **Pantallas del alumno** | Planeta y panel, votar, **la bandeja y la barra de decorar** (también las usa la casa), los candados, luna, jardín, «Mi colección», la franja de fin de partida | `views/clan/planeta*.js` menos los dos de la 7e, `css/views/clan-planeta.css` | `P/maqueta/luna`: `app.js`, `decorar.js`, `bandeja.js`, `album.js` | grande |
| **7e** | **El profe y la pizarra** | Lo nuevo de hoy, los turnos, volver atrás por tierra, **las fotos de las habitaciones, deshacer y cerrar una casa**, el interruptor de las visitas, la pizarra | `views/clan/planeta-profe.js`, `planeta-pizarra.js`, `routes/planetTeacher.js` | `P/maqueta/luna/profe.js` | mediana |
| **7f** | **La casa por dentro** | La habitación, los muebles, los papeles, la luz, el estreno, las visitas, las copas y los pisos | `public/js/casa/`, `views/clan/casa.js`, `css/views/clan-casa.css` | `P/maqueta/casa` (ya hecho); habla con las pantallas solo por `entra()`, `sale()`, `foto()` y `decora()` | mediana |

`geometria.js` y `comprobar.js` no usan pantalla: **el mismo archivo** corre en el navegador y en el servidor. Si cada lado tuviera el suyo, habría cosas que se ven puestas y no se guardan.

**Lo que piden a otras partes del clan**

| A | Qué |
|---|---|
| 0 | Permisos, borrado y descarga de datos, rutas vacías, `chess_learn`, y una línea en `server/index.js` para guardar los dibujos para siempre |
| 4 | Un hueco en su pestaña «Clan»; lo de dentro es de la 7e |
| 5 | `active()`, `classDays()`, llamar a `grown()` y `mission()`, y el aviso que falta en `finishTask` (`services/crosswords.js`) |
| 6 | `#/clan` abre la pantalla de la 7d · un hueco en los resultados de los tres juegos para la franja |
| 8 | Decoraciones y muebles en la tienda, y decoraciones en los cofres. En su tanda, más tarde |
| 10 | Las líneas de privacidad (también la de las visitas) y la ayuda, **el mismo día** que se publique |
| Torneos (Trivial, y el de ajedrez cuando esté) | `cupsOf(userId)`: solo leer qué copas tiene, de qué torneo, qué día y en qué clase |

`server/index.js` y `services/crosswords.js` hoy no tienen dueño en el reparto del clan: `PARA-CLAN.md` propone 0 y 5.

## 3. En qué orden

1. **7a y 7c a la vez.** No se tocan en nada. La 7a entrega primero `shared/planeta/` y la migración: con eso arrancan la 7b y la parte 5 del clan.
2. **7b y 7d a la vez.** La 7d empieza con datos de mentira, los de la muestra, y cambia a los de verdad al unir.
3. **7f**, cuando la 7d tenga la bandeja y la barra. Puede empezar antes con la página suelta (`P/maqueta/casa/index.html`).
4. **7e**, con las rutas de 7a y 7b, las pantallas de 7d y `foto()` de 7f.
5. **Unir** con las partes 5 y 6. Subir `VIEWS_VERSION`.
6. **Dos repasos**: uno como 19 niños de 3.º con portátil y panel táctil, en 1366×657; otro haciendo trampas (energía sin jugar, decorar sin turno o en otra tierra, vaciar lo de otros, cosas inventadas, copas con otra fecha, entrar en una casa cerrada, casas de otra clase, dos que guardan a la vez, el código de una clase avanzada).

## 4. Qué se publica primero

| | Qué | Se nota |
|---|---|---|
| **1a** | Crecer, votar, decoraciones de jugar y de temporada, **tierras libres con sus candados**, turnos, luna con casas y jardines, detalles, Lumi, botes de pintura, el rayo al acabar la partida, el profe y la pizarra | El planeta entero, por fuera |
| **1b**, a los pocos días | **La casa por dentro**, los muebles de regalo, del planeta y de jugar, hasta tres habitaciones, **las visitas**, «De obras», las copas del Trivial **y las fotos del profe con deshacer y cerrar** | Es lo que más ilusión hace. Los datos ya están hechos desde la 1a |
| **2** | «Montármela», la orquesta, magias, el planeta vestido de temporada, la Copa Galaxia y la de Ajedrez y, si gusta, la semilla | La primera magia no llega antes de diciembre (marzo, si se empieza en enero) |
| **3** | Tienda (con sus 8 muebles) y cofres | |
| **4** | Lo de después del paso 52 | Nadie llega antes de finales de abril |

- **La 1a y la 1b se pueden publicar juntas.** Partirlas sirve para saber antes si los portátiles van bien. Lo que no se separa nunca: **las visitas y el panel del profe**.
- **Al salir la 1b, a cada persona le llegan de golpe los muebles de los pasos ya dados.** Nadie sale perdiendo por haber esperado.
- **El chat no espera al planeta.** La energía se cuenta desde el primer día (parte 5), así que si el planeta sale después, aparece ya crecido.
- Se publica apagado y se enciende **primero con una clase**. Lo que hay que mirar la primera semana: partidas por sesión, pasos por semana, cuánto se tarda en decorar un turno y si algún portátil va a tirones.
- Si el ritmo no gusta, se cambia la lista `porPaso` de `pasos.json`; si una tierra queda demasiado llena, `topes`. Son números.

## 5. Dónde es fácil equivocarse

1. **Fiarse de lo que manda el navegador.** Todo pasa por `comprobar.js` antes de guardar. Los `id` se buscan con `Object.hasOwn`: con `d-__proto__` una versión anterior se caía.
2. **Olvidar lo que había debajo.** Quien cambia una cosa ajena por otra y luego la quita tiene que dejar la de antes (`planet_turns.was`). Sin eso, con cuatro clics por cosa se vacía la tierra de los demás.
3. **Rechazar lo que ya estaba puesto** porque no es de quien decora, o porque hoy no cabría. Se comprueba solo lo que cambia.
4. **Mandar la casa entera en cada cambio.** Viaja solo la diferencia (`cambios.js`); si no, el profe y su dueño se pisan.
5. **Distinguir por qué no se entra en una casa.** De obras, cerrada por el profe, sin estrenar, visitas apagadas o alguien que se ha marcado: la misma respuesta.
6. **Usar `cabe()` dentro de casa.** Dentro es libre: solo se mira que la cosa sea suya, los números y el tope de 60.
7. **Dejar una segunda puerta a la energía.** El filtro es uno, `cuenta()`. Un modo nuevo pasa por ahí o no cuenta.
8. **Mandar un dato de más en una ruta de alumno**: `days`, `via`, `added_day`, `mine` o `was` de otra persona, la clase de una copa a quien no es de ella, o cuántos votos lleva cada tarjeta. Con 4 alumnos se adivina quién es.
9. **Contar los 10 minutos desde la primera persona del día.** Se cuentan desde que ha entrado un tercio de la clase.
10. **Pedir días seguidos.** `users.best_login_streak` guarda ya días distintos, pero nada del planeta lo usa.
11. **Tocar los JSON a mano.** Los escribe `hacer.mjs`; `comprobar.mjs` avisa si algo no cuadra.
12. **Repintarlo todo mientras se lleva una cosa.** La tierra se queda quieta y lo que se lleva va en un lienzo aparte.
13. **Mezclar la luz de la habitación con CSS.** En el motor de Safari salía en blanco: se junta dentro del propio lienzo.
14. **Girar el color en el momento** en vez de usar las versiones ya pintadas: tiñe la hierba y la piedra.
