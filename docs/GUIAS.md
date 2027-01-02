# Guías: los personajes que pueden salir en lugar de Lumi

Contrato para dibujarlos, darles voz y ponerlos en el juego. Aprobado por el dueño: seis guías nuevos para el Trivial y los
Crucigramas, con Lumi como primera y siempre disponible. **Ningún guía da ventaja**: ni monedas, ni ayudas, ni pistas distintas,
ni más tiempo. Solo cambian el dibujo y la forma de animar.

| Estado | Qué |
|---|---|
| **Hecho: dibujos y frases** | los seis, con sus gorros y sus láminas de desarrollo (§8, §9) |
| **Hecho: el servidor** | §4, §5 y su parte de §7: `shared/guides.js`, `services/guides.js`, `routes/guides.js`, la compra de Tuerca, el guía en las salas y en los datos de la cuenta |
| **Hecho: las pantallas** | §2, §3 y §6: `views/guias.js`, `online/guide-news.js`, `ui/guides.js` |

## 1. Los siete

| id | Nombre | Quién es | Cómo se consigue (§5) | Pista en la silueta |
|---|---|---|---|---|
| `lumi` | Lumi | la de siempre | se tiene desde el principio | — |
| `cometa` | Cometa | gato astronauta, dormilón y gracioso | llegar al nivel 10 | «Se despierta cuando llegas al nivel 10» |
| `tuerca` | Tuerca | robot manitas que habla con «bips» | en la tienda, 900 monedas | «Espera en la tienda: 900 monedas» |
| `tinta` | Tinta | pulpo que escribe con ocho lápices | 7 días seguidos con el crucigrama del día, o 20 en total | «Haz el crucigrama del día 7 días seguidos, o 20 días en total» |
| `olmo` | Olmo | búho con gafas, tranquilo y sabiondo | completar 2 mapas de crucigramas | «Completa 2 mapas de crucigramas» |
| `brasa` | Brasa | dragona pequeña que echa chispas | vencer a 3 jefes de la Campaña | «Vence a 3 jefes de la Campaña» |
| `suspiro` | Suspiro | fantasma simpático y miedoso, que suspira por todo | terminar una partida del 24 de octubre al 8 de noviembre | «Llega en Halloween» |

- El orden de la tabla es el de la pantalla de guías: de lo que antes se consigue a lo que más tarda. Sale de `shared/guides.js`.
- **Nombres repetidos.** En el catálogo ya hay avatares llamados «Tuerca» (robot, 250 monedas), «Cometa» (alien, 40 gemas) y
  «Almirante Tinta» (pulpo, nivel 60), y sus ids son `tuerca`, `cometa` y `tinta`. Por eso los guías no van en `CATALOG` ni son un
  avatar, y todo texto que pueda confundir dice «guía»: «Guía Tuerca». En la tienda, el robot avatar y el robot guía no deben verse juntos sin esa palabra.
- Cada personaje habla de sí con su género (Brasa y Lumi, en femenino); a quien juega, nunca se le supone.

## 2. Dónde sale el guía elegido

Regla: **quien acompaña mientras se juega es el guía; quien enseña el juego, cuida o avisa de algo serio es Lumi.** Un niño
que acaba de llegar, o que tiene un problema, ve siempre la misma cara. Y lo que se proyecta en clase es de todos, no de uno.

### 2.1 Cambian (el elegido por quien mira su pantalla)

| Zona | Sitios (`public/js/…`) |
|---|---|
| Inicio | `views/inicio.js`, `views/inicio/descanso.js`, `views/inicio/nuevo-dia.js`, `views/modos.js`, `ui/progress.js` (la carga; con Lumi si aún no hay sesión) |
| Partida | `views/partida.js` (acompañante, pausas y avisos de dejar la partida), `views/partida/jefe.js`, `views/partida/pausa.js`, `ui/trivia.js` (explicación), `views/resultados.js`, `views/reto-diario.js`, `views/repaso.js` |
| Escalera | `views/escalera/juego.js` y `pausa.js`, menos la llamada (§2.3) |
| Crucigramas | `ui/cruci-board.js` (adivinar la secreta), `art/crucigramas/tablero.js` (secreta), `atlas.js`, `views/cruci-inicio.js`, `cruci-diario.js`, `cruci-envios.js`, `cruci-mensaje.js`, `cruci-online.js`, `cruci-cola.js`, `cruci-sala/juego.js` |
| Online, en su propia pantalla | `views/online.js`, `cola.js`, `sala/lobby.js`, `sala/juego.js`, `sala/final.js`, `amigos.js`, `online/gifts.js` |
| El Gran Viaje | `views/viaje-sala/espera.js`, `juego.js` (consejos de la primera vez y pausa por actualización), `sucesos.js` (quien anuncia el minijuego; el emblema, con `win` si es de quien mira), `final.js`; `views/viaje-minis/marco.js` (explica, celebra, espera); `emblemCeremony()` de `art/tablero/momentos.js` |
| Premios y perfil | `ui/rewards.js`, `ui/resting.js`, `views/recompensa-diaria.js`, `misiones.js`, `logros.js`, `estadisticas.js`, `cofres.js`, `ruleta.js`, `tienda.js`, `niveles/comun.js`, `perfil.js`, `mis-clases/alumno.js` |

El gorro de cada mapa se lo pone el que salga (`guideMapEl`).

**Jugando, se ve en cualquier pantalla.** En la partida y en la sala, desde 78rem de ancho está en su hueco lateral; con menos, se asoma por la esquina de arriba a la derecha
de la tarjeta de la pregunta (`perchGuide`, `ui/guides.js`; medidas en `css/hub.css`, `.gu-posado`) y habla un momento después del «¡Muy bien!», para que se lean los dos. Entonces no se repite junto a la explicación.
No se asoma con el teclado en pantalla, en pantallas de menos de 30rem de alto ni, en el móvil, en las preguntas de unir, ordenar, escribir, tocar el mapa, poner el reloj y pagar: no hay sitio, y sale solo en la explicación. En un móvil bajo (hasta 47rem de alto) tampoco en las que llevan dibujo ni en las de respuestas largas: sin la fila de etiquetas, pisaría el enunciado. Con Lumi, igual.
En Planeta Brújula, a 360×640, 390×844, 844×390 y 820×1180, no pisa el mapa, la lupa, el altavoz ni el texto: lo vigila `tests/integration/mapas-navegador.test.js` (pide Playwright).

### 2.2 El del amigo

- **Crucigramas enviados**: la postal y su sello (`art/crucigramas/diario.js`), la tarjeta en `cruci-envios.js` y la llegada del envío llevan el guía de **quien lo envía**, con el gorro del mapa.
- **Online**: en la sala de espera, junto a cada avatar, el guía de esa persona a 40-48 px (`sala/lobby.js`, `cruci-sala/espera.js`, `viaje-sala/espera.js`); en el podio del móvil, el de quien queda en primer lugar celebra (`sala/final.js`); en el final de El Gran Viaje, cada fila lleva el suyo (`viaje-sala/final.js`). Durante el juego no: distrae y ocupa. Tampoco en el pasaporte del tablero.
- Siempre junto al avatar y al apodo, nunca en su lugar: dos amigos pueden llevar a Olmo.
- El dibujo del amigo se pide al saber quién es (`loadGuide(id)`), con las figuras quietas (`animated: false`) si hay más de dos.
- Invitados: sin guía a la vista (ver §6). En las salas, su ficha viene sin `guide`; igual que la de una sala guardada por la versión anterior. Sin valor, no se dibuja ninguno.

### 2.3 Siguen siendo Lumi, y por qué

| Sitio | Por qué |
|---|---|
| `views/portada.js`, `views/registro/escena.js` (entrar, registrarse, recuperar, unirse con código), logotipo e iconos de la app | aún no se sabe quién juega; es la cara del juego |
| `views/tutorial.js`, `views/cruci-partida/tutorial.js` | enseñan; sus textos y su gracia son de Lumi |
| `views/clan/comun.js` (la bienvenida al clan de la clase) | enseña qué es y quién lo lee |
| `views/ayuda.js`, `online/cruci-message.js` (mensaje de calma), avisos de quejas y bloqueos, permisos, privacidad, borrar la cuenta | ayuda de verdad: ni bromas ni «bips» |
| `core/fallback.js`, `EmptyState` de error, sin conexión, versión nueva, cuenta cerrada | errores serios; además es lo único que está cargado seguro |
| Avisos a pantalla completa de las salas (`views/sala.js`, `views/cruci-sala.js`, `views/viaje-sala.js`): cerrada, llena, te han sacado, sin conexión | algo ha ido mal y hay que saber qué hacer |
| `views/adultos*`, `panel-profe.js`, `views/paquetes*`, `mis-clases/profe-*`, `dev-*` | personas adultas |
| `views/clase/*` (proyector, sala, podio, informe) | la pizarra es de toda la clase. El móvil o la tableta de cada cual sí lleva su guía |
| Comodín **«Llamada a Lumi»** y su escena; ayuda **«Susurro»** y su icono (`helpIconEl('word')`); **álbum de Lumi**; regalo de bienvenida; avatar `lumi`; la **casilla de Lumi** del tablero, con su dibujo y su pantalla (`planetChooser()`); quien pilota la nave en «A todo motor» (`art/viaje/motor.js`) | son nombres de cosas. Con otro guía al lado, la llamada queda mejor: se llama a Lumi y contesta Lumi |

`EmptyState` y `emptyStateEl` se reparten: los vacíos normales («aún no tienes amigos») cambian; los de error, no. Hace falta
una opción (`guide: 'lumi'`) que pasen las pantallas de error.

## 3. Los textos que dicen «Lumi»

Cuatro casos. En los datos, `by: 'lumi'` (quién ha resuelto una fila) es un identificador y **no se toca**.

1. **Nombre propio** (Llamada a Lumi, Susurro de Lumi, álbum de Lumi, regalo de Lumi, tutorial, ayuda, privacidad, portada, adultos): se queda.
2. **Quien acompaña hace algo**: el nombre pasa a ser el del guía, con `guideInfo(currentGuide()).name`. Ninguno lleva artículo y las
   frases no necesitan género. Son: `ui/cruci-board.js` «La ha dicho Lumi», `cruci-partida.js` «¿Que te la diga Lumi?»,
   `cruci-partida/final.js` «Lumi te ha dicho muchas filas…», `cruci-partida/textos.js` «Lumi te dice una palabra», `partida.js` «Si fallas, Lumi te explica…»,
   `repaso.js`, `cruci-inicio.js` «Soy Lumi» (con otro guía, su `hello`), `misiones.js` (texto para lectores de pantalla) y `art/crucigramas/tablero.js` (`AYUDAS`).
3. **Texto con información** (reglas, premios, botones, lo que falta para algo): el mismo con todos los guías. Si está escrito como si hablara Lumi, se deja neutro. En El Gran Viaje, los consejos y las explicaciones de los minijuegos los dice el guía con las mismas palabras. En `ajustes.js`, «la voz de Lumi» pasa a ser «la voz del juego».
4. **Ánimos y celebraciones**: `line(momento, deLumi)` (§9). En la Escalera, `suspense` y `right` tienen frases que son solo de Lumi («Cruzo las antenas…»): con otro guía salen de `suspense` y `correct`. Los demás momentos de la Escalera, también las caídas, explican algo y son iguales para todos.

Un texto guardado (mensajes, resultados) no lleva el nombre del guía: el nombre se pone al pintar.

## 4. Datos

### 4.1 `shared/guides.js`

Lo que saben servidor y cliente: `GUIDES` (`{ id, name, obtain, hint, openHint?, won }`, en el orden de la pantalla), `DEFAULT_GUIDE`, `HALLOWEEN`, `isHalloween(día)`,
`findGuide(id)` y `guideOrDefault(id)`. El módulo de dibujo reexporta `GUIDES`. `obtain.type`: `free` · `coins` (`price`) · `level` · `maps` · `dailyStreak` (`value` seguidos o `total`) · `bosses` · `season`.
`won` es por qué se ha ganado («Por vencer a 3 jefes de la Campaña»): sale al celebrarlo.
Las dos líneas de presentación (`about`) están con las frases (§9), no aquí.

**No van en `CATALOG`** (`shared/catalog.js`), porque de ahí salen solas tres cosas que no queremos: todo lo que cuesta monedas puede caer en un
cofre (`DROPPABLE_OBTAIN`), entra en la oferta del día con un 30 % menos, y al añadir un candidato cambia la oferta de hoy de todo el mundo.

### 4.2 Guardar

- **Los que tiene**: tabla propia `owned_guides` (`user_id`, `guide_id`, `source`, `acquired_at`, `seen_at`). Lumi no se guarda. `source` = `level` · `maps` · `dailyStreak` · `bosses` · `season` · `shop`, con
  `:antes` detrás si ya lo tenía ganado al entrar. `seen_at` nulo = aún no se le ha celebrado. No van en `owned_items` para que ni esta versión ni una anterior los cuenten en el logro «Con mucho estilo» ni los listen como cosméticos.
- **El elegido**: columna `users.equipped_guide TEXT NOT NULL DEFAULT 'lumi'`.
- Las dos cosas, en la migración `550_guides`: repetible, y no depende de que lleguen otras antes o después (hay un test con una de número menor que llega tarde).
- **Exportar y borrar**: `accountData.js` lee el esquema; la columna y las filas entran en la descarga y se borran con la cuenta.

### 4.3 Viajar

- `users.equipped.guide` sale solo en `/api/me`, amigos, perfiles, clasificaciones y envíos (`toPublic` manda `equipped` entero).
- En las salas: Trivial y clase, `room.players[].equipped.guide`; crucigramas y El Gran Viaje, `room.players[].guide` (`null` en una sala guardada sin él). Es el que llevaba al sentarse; al volver a la espera (`again`) se pone al día, por si lo ha cambiado en el final.
- En los envíos, `send.friend.equipped.guide` es el del amigo; el de quien mira es el suyo (`mine` dice quién lo envió). Es el que lleva ahora, no el de aquel día.
- Si lo guardado no se conoce (de una versión posterior), el servidor manda `'lumi'`. El cliente hace lo mismo con cualquier id que no conozca.
- Quien mira desde una pestaña de la versión anterior recibe un campo de más y lo ignora: ve lo de siempre.

### 4.4 API

| Ruta | Qué |
|---|---|
| `GET /api/guides` | `{ chosen, pending, guides: [{ id, name, owned, byTeacher?, obtain, hint, progress?, price?, canAfford?, open?, blocked? }] }` |
| `POST /api/guides/choose` `{ id }` | 200 `{ equipped }` · `locked` si no lo tiene · `not_found` si no existe |
| `POST /api/guides/seen` `{ ids }` | ya se le han celebrado → `{ pending }` |
| `POST /api/shop/buy` `{ kind: 'guide', id: 'tuerca' }` | cobro y entrega en la misma transacción, fila en `purchases`; si ya lo tiene, `already_owned` y no se cobra. `GET /api/shop` lo trae en `guides`, aparte y sin oferta |

Con ejemplos, en `docs/API.md` §24.

`services/guides.js` tiene `settle`, `finished` (terminar en una sala sin premio; si falla, no estropea lo que se esté cobrando), `worn` (el que lleva ahora), `grant`, `owns`, `pending`, `markSeen` y `choose`. En el lote de premios (`rewards`) viajan en una clave propia, `guides: ['olmo']`,
que `mergeRewards` junta sin repetir: una pestaña anterior no la conoce y no la pinta.

**Qué se celebra lo dice siempre `pending`** (o `notices.guides` en `/api/me`, que es lo mismo), nunca `rewards.guides`: ese solo avisa de que hay algo nuevo que pedir. Los premios de una partida terminada se guardan
y se pueden volver a ver al recargar; si se celebrara con ellos, saldría dos veces.

## 5. Conseguirlos

`settle(userId)` compara lo que ya está guardado con cada condición y da lo que falte. Se puede repetir las veces que haga falta. Se llama al entrar (al calcular `notices.guides` en `GET /api/me`, y en
`GET /api/guides`) y con los eventos que pueden cumplir una condición (`level_up`, `adventure_level`, `game_end`, `crossword_done`, `crossword_online`): ahí el guía viaja con los premios de esa partida. **Así cuenta todo lo ya hecho**, sin mirar partidas antiguas:

| Guía | De dónde sale | Lo ya hecho |
|---|---|---|
| Cometa | `levelFromXp(users.xp)` | sí |
| Olmo | crucigramas con estrellas de cada mapa en `crossword_plays`: dos mapas con los 20 | sí |
| Tinta | contador `cw:daily_best` (los más seguidos que ha hecho, no los de ahora) o filas `on_time` de los diarios. Los atrasados no cuentan, como en el cofre del diario. Es el único que sigue mirando los seguidos: el cofre ya no (docs/CRUCIGRAMAS.md §6.5) | sí |
| Brasa | niveles 10 con al menos una estrella en `adventure_progress` (la métrica `bosses` del logro) | sí |
| Tuerca | compra | — |
| Suspiro | terminar una partida de cualquiera de los dos juegos (sola, en línea, en clase o de deberes) en la temporada | no: el juego empezó en diciembre de 2026, no hay ninguna anterior |

Si darlo fallara, ni la partida ni la entrada se estropean: se da la próxima vez que entre (Suspiro, al terminar otra partida).

Quien al publicar esto ya cumpla varias los recibe de una vez: una sola pantalla, «Estos guías te estaban esperando» (`before: true`), no cinco seguidas.

### 5.1 ¿Cuesta lo justo? Cuentas

Datos medidos (`docs/NIVELES.md`, `shared/`, simulación de crucigramas): una partida da unas 140 XP y 40 monedas; solo en clase, unas 95 XP a la semana. Los **hábitos** de la tabla son supuestos, no medidos.

| Guía | Lo que pide | Cuánto tarda |
|---|---|---|
| **Cometa, nivel 10** | 1980 XP ≈ 14 partidas | jugando varios días, 1 o 2 semanas; **solo en clase, unas 21 semanas**: llega antes de fin de curso |
| **Tuerca, 900** | ver abajo | menos de una semana si se juega a menudo; unas 4 si solo se entra en clase |
| **Tinta, 7 seguidos** | 7 días sin fallar ninguno | quien lo hace 9 de cada 10 días, unos 8 días; 8 de cada 10, unas 2 semanas; 7 de cada 10, un mes; la mitad de los días, los 20 en total llegan antes: 40 días |
| **Olmo, 2 mapas** | 40 crucigramas, todos los de dos mapas | en 6.º, unos 10 días; en 3.º-4.º, 2 o 3 semanas; **en 1.º, un mes**, jugando a diario |
| **Brasa, 3 jefes** | 30 niveles superados: 3 planetas enteros, y bastan los gratis | con 4 niveles a la semana y sin repetir ninguno, 7 u 8 semanas |

**Lo que decidió el dueño, y por qué cuadra con estas cuentas:**

- **Brasa, 3 jefes** y no 5: con 5 era la más difícil con diferencia (12 semanas) y obligaba a conseguir un quinto planeta.
- **Tinta, 7 seguidos o 20 en total** hechos en su día: solo con la racha, un olvido lo tiraba todo, y quien no tiene pantalla el fin de semana no podía llegar nunca.
- **Olmo, 2 mapas.** La tarjeta enseña el progreso en crucigramas («23 de 40»), que se mueve cada día, y no en mapas. Cuenta los dos mapas más avanzados.
- **Cometa, nivel 10.** El 5 cuesta 3 o 4 partidas: demasiado fácil. El 15, 47 semanas solo en clase: no cabe en un curso. Ese nivel ya da un avatar y un cofre de plata: Cometa se celebra después, en su propia pantalla.
- **Tuerca, 900 monedas** (§5.2).

### 5.2 El precio de Tuerca

Monedas a la semana, contando el premio por entrar (50 a 300), la ruleta (59 de media en monedas) y misiones (50 cada una). Sin cofres, niveles ni logros, que suman algo más.

| Quién (supuesto) | Monedas/semana | 500 | 700 | **900** | 1200 |
|---|---|---|---|---|---|
| Solo en clase, dos días, sin recoger nada | 34 | 15 sem. | 21 | 26 | 35 |
| Solo en clase, dos días, recogiendo premio y ruleta | 252 | 2 | 3 | **3,6** | 5 |
| Fines de semana, 3 partidas al día | 633 | 1 | 1 | **1,4** | 2 |
| Cuatro días, 2 partidas y el diario | 1322 | — | — | **5 días** | 6 días |
| Todos los días, 3 partidas y el diario | 3574 | — | — | **2 días** | 2 o 3 |

**900 monedas.** Es más que cualquier avatar (el más caro, 700) y casi como el planeta más caro (1000), y aun así alcanzable en un mes para quien solo juega en clase. Es también el único que se consigue sin
ser constante ni hacerlo bien: conviene que lo sea. A quien ya tiene monedas ahorradas le costará nada; está bien, para eso las guardó. No se vende por gemas ni con descuento.

### 5.3 Suspiro y Halloween

- Temporada: **del 24 de octubre al 8 de noviembre**, los dos incluidos, por día de juego de Madrid (`gameDay`). Son 16 días: siempre dos fines de semana enteros y al menos cinco días de colegio, aunque haya puente o fiesta esa semana. Se repite cada año.
- Se consigue **terminando una partida, un crucigrama, una partida de Clásicos o una clase** esos días. No basta con entrar, para que tenga su momento; tampoco pide más, para que nadie lo pierda por poco. Una vez conseguido, **es para siempre**.
- La fecha la decide el servidor (`ctx.now()`), nunca el reloj de la tableta. `open` en `GET /api/guides` dice si está abierto.
- Cuenta la hora de terminar: una partida empezada el 8 de noviembre y acabada pasada la medianoche ya no llega. Dejarla a medias no vale, ni la que cierra el servidor por caducada (`expired` en `game_end`). En una carrera de crucigramas vale haber resuelto alguna fila y seguir ahí al final, aunque no dé para premio. En El Gran Viaje, igual: haber contestado alguna pregunta y estar al acabar (`board-lib/prizes.js`); si termina porque los demás se han ido, solo si da para premio.
- Texto: todo el año, «Llega en Halloween»; en temporada, «¡Ya está aquí! Termina una partida y se viene contigo».
- Suspiro es tímido, no terrorífico: sin sangre, sustos, tumbas ni gritos, tampoco en la celebración.

### 5.4 Lo que apaga el profe

(Una **cuenta de profe** puede elegir los siete sin haberlos conseguido: `owned: true` con `byTeacher: true`. No se le da ninguno ni se celebra, y si los consigue de verdad
se celebran como a todos: docs/CONTROL.md §1.6.)

- **No quita nada**: quien ya tiene un guía lo conserva y lo puede elegir, y quien ya lo tenía ganado lo recibe al entrar aunque ahora esté apagado.
- **Crucigramas apagados**: no se avanza hacia Olmo ni Tinta, y la racha se corta si se apagan varios días (quedan los 20 en total). **Campaña apagada**, o tan pocos planetas encendidos que entre los que le faltan y los ya vencidos no suman tres jefes: no se avanza hacia Brasa. La tarjeta lo dice (`blocked`), en lugar del progreso: «Ahora no se puede: tu profe ha apagado los crucigramas.» Si el profe lo cambia con la pantalla abierta, se actualiza sola.
- **La tienda no se puede apagar** en el Panel del profe, ni la partida rápida, los deberes o la clase: Tuerca, Cometa y Suspiro siempre se pueden conseguir.
- Los permisos en línea de una cuenta no cambian nada de esto.

## 6. Pantallas

- **Guías** (`#/guias`; bajo `/perfil/` sería el apodo de alguien). Se llega desde el Perfil y, en los dos juegos, tocando al guía del inicio (botón «Guías»); también desde la tienda. Arriba, el elegido a 200 px, vivo, con su `hello`. Debajo, las siete tarjetas: nombre, dibujo y, si no se tiene, **silueta**, pista y progreso («Nivel 7 de 10»). Tocar una que se tiene la elige al momento (dice `chosen`); tocar una silueta enseña la pista. En Tuerca, el precio y «Comprar», con su confirmación.
  Botones de verdad, `aria-pressed` en la elegida; la silueta se lee «Olmo. Todavía no lo tienes. Completa 2 mapas de crucigramas» (con Brasa, «no la tienes»).
- **Silueta**: `guideEl({ guide, mood: 'idle' })` con la clase `gu-silueta`. Es el dibujo en sombra, quieto; mientras no llega, el hueco vacío, nunca Lumi ni el personaje a color. Vale para todos sin dibujar nada más. En `wave` se reconoce mejor a los que tienen brazos.
- **Al conseguirlo**: pantalla propia, después de los premios normales y nunca en mitad de una partida (`NOT_HERE` en `online/guide-news.js`: ahí van todas las salas). Silueta que se enciende, el guía en `celebrate`, por qué (`won`), su `unlocked` y dos botones: «Llevarlo ahora» («Llevarla», con Brasa) y «Seguir con Lumi» (o con quien lleve). **No se cambia solo.** Con menos movimiento, sin destello.
  Pendiente hasta que se pulsa un botón o Escape: `notices.guides` en `/api/me` (`{ ids, before }`). Tocar fuera no la cierra, y si la cierra un cambio de pantalla vuelve a salir en la siguiente pantalla tranquila.
  **En una sala**, el final llama a `guideNews(rewards, { signal })` y corta la señal en su `destroy()`: si quien manda pide otra con la ventana abierta, se quita sola y queda pendiente. Con «Llevarlo ahora», lo que decía el guía anterior en los resultados (`GuideSays`) lo dice el nuevo.
  Antes de enseñarla se pregunta al servidor, por si ya se ha visto en otra pestaña. El dibujo se espera 4 segundos; si no llega, se deja y se prueba 15 segundos después: nunca sale Lumi en su lugar ni se queda nada bloqueado. En la tienda, Tuerca va antes que los logros de la compra. Al cerrarla, `POST /api/guides/seen`; «Llevarlo ahora» es `choose`, que también da ese por visto. Si con los premios llega `rewards.guides`, se pide `GET /api/guides` y se celebra su `pending`.
- **Invitados**: no tienen cuenta ni perfil; siempre Lumi, y en la sala no llevan guía junto al avatar.
- **Al arrancar y al cerrar sesión**: `setGuide(me.equipped.guide)` en cuanto llega `/api/me` y cada vez que cambia; `setGuide('lumi')` al salir. En el colegio se comparten tabletas.
- Los sitios nuevos no enseñan el dibujo antes de tiempo: el `<svg>` está vacío unos milisegundos y se rellena; con `setGuide` al arrancar, no se nota.

## 7. Versiones anteriores

- **Pestaña abierta con la versión anterior**: ignora `equipped.guide` y `rewards.guides`; sigue con Lumi. Las pantallas nuevas usan módulos nuevos de `art/`, así que **hay que subir `VIEWS_VERSION`** (`shared/version.js`) y rehacer la foto de `tests/unit/aula-version-vistas.test.js`.
- Mientras tanto no se rompe nada: `createMascot` acepta `draw`, y una pestaña con el `mascot.js` anterior no lo mira y dibuja a Lumi.
- **Volver a la versión anterior del juego** con la base nueva: la columna y la tabla sobran y no molestan (las cuentas creadas allí nacen con Lumi). Al regresar, todo sigue donde estaba y `settle` da lo que falte. Lo jugado allí en Halloween no cuenta para Suspiro. Está en `docs/DEPLOY.md` §9.2.
- **El servidor va primero**: cliente nuevo con servidor anterior (un momento, al publicar) = `equipped.guide` sin valor = Lumi, y la pantalla de guías debe aguantar un 404 de `/api/guides`.

---

## 8. Receta: dibujar un guía

Dos archivos en `public/js/art/guias/`: `<id>.js` (dibujo) y `<id>.css` (poses). Nada más: `index.js` ya conoce los siete ids, los carga cuando hacen
falta y pone a Lumi si algo falla (no llega, tarda más de 1,5 s o el dibujo da un error; si llega más tarde, ocupa su sitio; en una silueta se queda el hueco). Un archivo que falla se vuelve a pedir la próxima vez. **Copia `olmo.js` y `olmo.css` y cambia el personaje.**

```js
import { … } from './base.js';                       // todo lo que necesitas está ahí; no importes nada más
export default {
  gorro: { x: 120, y: 84, escala: [1.24, 1.12], mapas: {…}, piezas: {…} },
  build(d) { return [ sombra(), estela([…]), g({ class: 'lm-pose' }, [g({ class: 'lm-move' }, [ …cuerpo, brazos, cabeza… ])]), efectos({…}) ]; },
};
```

`d` son los degradados y recortes, con ids únicos: `d.lin([[0, color], [1, color]])`, `d.rad(…)`, `d.clip(nodo)`.

### 8.1 Para que sea de la familia

- **Lienzo** 240 × 260. Eje en x = 120, pies en y ≈ 221-227, sombra en y = 249, copete hacia y ≈ 25-50. Que ocupe lo que Lumi: si es más pequeño, a 48 px desaparece.
- **Luz** arriba a la izquierda: degradado radial con el foco en (0.34, 0.24), brillo blanco en ese lado, sombra oscura y suave en el contrario.
- **Contorno** de 3,4 del mismo tono que el relleno, más oscuro. Nunca negro.
- **Ojos** con `ojo()`: óvalo azul noche con dos brillos. Es lo que más une a la familia. Boca, cejas y pestañas en `NOCHE`; mofletes en `ROSA`.
- **Cabeza grande**: al menos la mitad de la altura. Pocas piezas y grandes: a 48 px, un trazo de 2 no existe.
- **Silueta propia**: mira la lámina `silueta` a 48 px. Si no se sabe quién es, cambia la forma, no el color.

### 8.2 Las clases heredadas

El `<svg>` lleva `tg-lumi`, así que lo que se llame como en Lumi **se mueve como en Lumi** sin escribir nada (`art.css`). Los más útiles:

| Clase | Qué hace |
|---|---|
| `lm-pose` > `lm-move` | todo el cuerpo: postura y flotar, saltar, celebrar. Los efectos van **fuera** |
| `lm-eyes` > `lm-eyes-open` > `lm-blink` | ojos abiertos que parpadean; `alt('lm-eyes-happy')` y `alt('lm-eyes-sleep')` los sustituyen |
| `alt('lm-m-open' / 'lm-m-o' / 'lm-m-think' / 'lm-m-soft')`, `lm-m-smile` | bocas de Lumi. Si la tuya es distinta (un pico, una rejilla), usa `en()` y `salvo()` |
| `alt('lm-brow-soft' / 'lm-brow-think' / 'lm-brow-wow')` | cejas |
| `lm-look` | grupo de la cara que se mueve hacia donde mira |
| `junta('lm-armL')`, `junta('lm-armR')` | brazos, con todas las poses de Lumi. **Cambia el punto de giro** al hombro del tuyo |
| `lm-cheeks`, `lm-feet`, `lm-aura` (la pone `aura()`) | mofletes, pies, resplandor |

`en('happy cheer', …)` se ve solo en esos estados y `salvo('sleep', …)` en todos menos esos: cada estado debe encender **una** boca y **un** par de ojos.

### 8.3 Las articulaciones y el CSS

- `junta('gu-cabeza', …)` crea dos grupos: `.gu-cabeza-pose`, donde va la **postura** del estado (con `transform`, llega con muelle), y `.gu-cabeza`, donde va la **animación** en bucle. Nunca las dos en el mismo.
- Da siempre el `transform-origin` en unidades del lienzo a los dos grupos.
- Cada regla de estado: `.tg-lumi.tg-guia--<id>[data-mood="think"] .pieza-pose { … }`. Con menos clases, gana la de Lumi. Los `@keyframes`, con un prefijo de dos letras (`ol-…`).
- **Un gesto que no sale girando el brazo de siempre se dibuja aparte**: `salvo('point', brazo)` y `en('point', […])`. Al señalar, la mano tiene que verse sola: por eso Brasa y Cometa pasan la cola al otro lado.
- **La expresión se lee quieta.** Casi todas las figuras del juego van sin animar, y con «menos movimiento» todas: lo importante, en la postura, no en la animación.
- `celebrate` es una voltereta. Si a tu personaje no le va (a Olmo se le caen las gafas), cámbiala en `.lm-move`, y también la sombra, con la misma duración.
- Nada de atributos `style` ni `<style>` en el dibujo: la seguridad del juego (CSP) los rechaza.

### 8.4 Los diez estados

`idle` tranquilo · `happy` contento · `cheer` ¡bravo!, brazos arriba · `think` pensando · `sad-soft` «casi», **ánimo y nunca pena** ·
`surprised` · `wave` saluda · `sleep` · `celebrate` la fiesta · `point` señala a la derecha.
Al menos cuatro con un gesto que solo pueda ser suyo. `efectos()` pone chispas, puntos, zetas y confeti; con `salta`, `confeti` y `colores` los haces tuyos (hojas en Olmo) y con `mueve` los apartas de la silueta.

### 8.5 El gorro

1. Pon `sitioGorro()` como **última pieza de la cabeza**, dentro de su articulación, para que se incline con ella; `sitioCuello()`, entre el cuerpo y la cabeza.
2. `x`, `y`: donde cae en tu personaje el centro del ala o la visera (en Lumi, 120, 96). `escala`: `[ancho, alto]` si la cabeza es más ancha.
3. Mira los veinte y corrige los que haga falta en `mapas: { pirata: { dx, dy, giro, escala } }`: se suman, y la escala multiplica.
4. `piezas`: lo que no va en la cabeza. `gafas` (casa de la abuela), `panuelo` (campamento) y `correa` (Gran Hotel). Cada una con su sitio, o `null` si estorba. El pañuelo de los guías es otro dibujo (`gorros.js`): el de Lumi, bajo una boca, parecía una lengua; admite `colores: [luz, tono, borde]` si el rojo se pierde (Brasa lo lleva turquesa).
5. Si una oreja, antena o cuerno choca con el ala, se dobla en CSS con `.gu-con-gorro` o `.gu-gorro-<mapa>`.
6. Mira la lámina también con `&estado=think` y `&estado=celebrate`: el gorro debe seguir pegado. Sin tapar ojos ni gafas; con gorro, `think` ya no levanta la mirada (`comun.css`).

### 8.6 Mirarlo

`/dev/guias.html?guia=<id>` (con `node tools/dev-static.mjs <puerto>`): vivo, diez estados, los gorros de los veinte mapas, silueta y frases, a 200, 96 y 48 px sobre oscuro y claro. Sin `guia`, la familia junta.
`&ver=estados,gorros` · `&fondo=claro` · `&px=48` · `&estado=think` (el de los gorros) · `&animado=1`. **Un borde rojo de rayas quiere decir que ha salido Lumi porque tu dibujo falla**; el motivo está en la consola.

Antes de darlo por bueno:

- [ ] A 48 px se sabe quién es, en claro y en oscuro, y también en silueta.
- [ ] Las diez expresiones se distinguen quietas, tapando el nombre.
- [ ] Los veinte gorros, a 200 y a 48, en `happy` y en `think`.
- [ ] Animado: mirar varios fotogramas de cada estado; nada se despega ni asoma por detrás.
- [ ] Junto a los demás parece de la misma casa, y ninguno se parece a otro.
- [ ] No recuerda a ningún personaje conocido.
- [ ] Hasta unos 300 nodos y 30 kB de dibujo (Olmo: 276 y 27 kB). Puede haber varios en pantalla.
- [ ] `node --test tests/unit/guias.test.js`.

### 8.7 Consejos para los que faltan

| Guía | Silueta | Color | Gestos suyos | Cuidado con |
|---|---|---|---|---|
| **Tuerca** | cabeza cuadrada de esquinas redondas, una antena, brazos de tubo con pinzas, una rueda | turquesa y coral. No amarillo: ya lo es el avatar Tuerca | la antena se enciende al pensar; saca una llave inglesa al señalar; al dormir, luz de reposo | cara con ojos de la casa, no una visera ni un único ojo. El gorro, delante de la antena o doblándola |
| **Brasa** | cuernecitos, alas pequeñas, cola con llama en la punta… mejor chispas que llama | coral y mandarina, tripa crema | chispas al acertar; humo al fallar por poco; se tapa la boca tras un estornudo de chispas | cola con llama y cuerpo naranja recuerdan a un personaje muy conocido: que la cola acabe en hoja o corazón. Sin dientes |
| **Tinta** | cabeza de bombilla y falda de ocho brazos rizados; tres o cuatro con lápiz | violeta y rosa; lápices de colores | escribe con varios a la vez; al pensar, un lápiz en la sien; al sorprenderse, un borrón | con ocho brazos, dos en `junta('lm-armL/R')` y el resto en otras dos o tres articulaciones. A 48 px, menos lápices y más gordos |
| **Cometa** | orejas de gato, cola larga curvada, aro de casco al cuello | gris azulado o crema con traje claro y detalles naranjas | bosteza en `idle`; en `cheer`, estirón; en `sleep`, ovillo | el casco cerrado deja el gorro flotando: solo el aro al cuello, o el casco echado atrás. Las orejas, por fuera del ala o dobladas |
| **Suspiro** | sábana alta con dos manitas y borde ondulado, **con mechón, lazo naranja y farolillo de calabaza** | blanco azulado y malva | se lleva las manos a los mofletes; alumbra con el farolillo; al celebrar olvida el miedo | una bola blanca que se tapa la cara es un personaje muy conocido: es alto, **no se tapa los ojos** ni en el dibujo ni en las frases, y no tiene lengua fuera ni colmillos. En claro necesita contorno |

## 9. Frases

`public/js/art/guias/frases/<id>.js`, un objeto con los momentos de `MOMENTS` (`frases/index.js`). Modelo: `frases/olmo.js`.

```js
import { line, loadLines } from '/js/art/guias/frases/index.js';
loadLines();                                          // con setGuide(), al arrancar
lumi.say(line('correct', CHEERS.correct), 1800);      // la del guía; si es Lumi, no la tiene o no ha llegado, la de siempre
```

| Momento | Cuándo | Cuántas |
|---|---|---|
| `start` `correct` `streak` `wrong` `timeout` `shield` `lastLife` | los de `CHEERS`, en una partida | 6 · 8 · 6 · 8 · 6 · 3 · 6 |
| `suspense` | la Escalera, antes de corregir | 6 |
| `clue` | al abrir una pista de un crucigrama | 8 |
| `stuck` | una fila se resiste | 6 |
| `word` | justo antes de decir una palabra (la palabra la pone el juego) | 3 |
| `secret` | adivinar la palabra secreta | 3 |
| `win` | tres estrellas, victoria, mapa completo, un emblema del tablero; ruleta y misiones del día hechas | 8 |
| `end` | final normal, también si ha ido regular | 8 |
| `reward` | un premio que espera: cofre sin abrir, premio del día por recoger | 3 |
| `rest` | descansos y pantallas dormidas | 6 |
| `duel` `lost` `rally` `crowd` | en un torneo: la presentación, un duelo sin ganar, varios seguidos, en la grada | 3 cada uno |
| `hello` `unlocked` `chosen` | pantalla de guías: se presenta, se consigue, se elige | 6 · 2 · 3 |

- **Presentación**: cada archivo exporta además `about`, dos líneas cortas para la tarjeta del guía (es el `about` de §4.1).
- **Hasta 40 letras.** Se leen en dos segundos, muchas veces en 1.º.
- **Ánimo, no información**: ni reglas, ni números, ni «pulsa aquí». Si algo hay que saberlo, lo dice el juego.
- Que se note quién habla sin ver el dibujo, pero que se entienda: un solo tic por frase, y al menos la mitad sin él. Los «bips» de Tuerca acompañan a palabras de verdad («¡Bip! ¡Eso es!»), no las sustituyen.
- En `wrong`, `timeout` y `end`, ni burla, ni pena, ni prisa. Cometa bromea sobre sí, no sobre el fallo.
- A quien juega, sin género: no «listo», «campeona», «solo», «atento», «bienvenido». Sin diminutivos de más ni jerga que caduque. Sin emojis.
- **En los crucigramas las filas no se cruzan**: en `clue` y `stuck`, nada de letras cruzadas o vecinas ni de que otra fila dé letras. Tampoco nombres de ayudas (llave, linterna, escoba, susurro): suena a promesa.
- `reward` vale igual para un cofre y para las monedas del premio de cada día: que no hable de abrir una caja.
- `line()` las reparte como una baraja: ninguna se repite hasta que han salido todas. En los crucigramas, el guía comenta un acierto de cada dos. Si se lee en voz alta, es el mismo texto con la voz de siempre.

## 10. Qué comprueban las pruebas

- `tests/unit/guias.test.js`: por cada guía que exista, `gorro` completo y `build`, sus dos archivos, estilos solo suyos, y frases con todos los momentos, cortas y sin dar por hecho el género; el reparto como una baraja, que los crucigramas no prometan letras cruzadas y que cada guía diga por qué se ha ganado.
- `tests/unit/guias-migracion.test.js`: la migración (repetida, y con otra que llega tarde), la temporada y las condiciones.
- `tests/integration/guias-servidor.test.js`: cada guía jugando, lo ya hecho, celebrarlo una vez, elegir, compra con saldo justo y desde tres pestañas a la vez, los bordes de la temporada en hora de Madrid, una Escalera a medias que caduca en Halloween, lo que apaga el profe, un fallo al darlos, amigos y envíos, exportar y borrar, copia de seguridad.
- `tests/integration/guias-online.test.js`: el guía en las salas de los dos juegos y en clase, invitados, tras una actualización, y Suspiro.
- `tests/integration/tablero-guias.test.js`: lo mismo en El Gran Viaje: la ficha, la sala guardada con y sin guía, y Suspiro (con premio, sin él, quien se va, a quien sacan, quien no contesta, a solas y fuera de temporada). En `tablero-navegador.test.js`, que solo se baje el dibujo del elegido, y con Lumi ninguno.
- `tests/integration/mapas-navegador.test.js`: con Lumi y con otro guía, que no tape nada en tocar, unir, ordenar y escribir, y que la corrección la explique el elegido, una sola vez.
- `tests/unit/guias-pantallas.test.js`: que los sitios de §2.3 sigan pintando a Lumi, que los de §2.1 no la pinten a ella, que en el tablero Lumi se quede solo con su casilla y los avisos, y que con Lumi no se pida el dibujo de ninguno; el guía en la partida y en la sala con pantallas pequeñas, y que una hoja de estilos que falla se vuelva a pedir.
