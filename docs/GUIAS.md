# Guías: los personajes que pueden salir en lugar de Lumi

Contrato para dibujarlos, darles voz y ponerlos en el juego. Aprobado por el dueño: seis guías nuevos para el Trivial y los
Crucigramas, con Lumi como primera y siempre disponible. **Ningún guía da ventaja**: ni monedas, ni ayudas, ni pistas distintas,
ni más tiempo. Solo cambian el dibujo y la forma de animar.

| Estado | Qué |
|---|---|
| **Hecho** | Armazón (`public/js/art/guias/`), Olmo con sus doce gorros y sus frases, láminas de desarrollo |
| **Por hacer: dibujos y frases** | Tuerca, Brasa, Tinta, Cometa y Bu (§8, §9) |
| **Por hacer: el juego** | §2 a §7: pantallas, servidor, tienda, premios. Nada de esto existe todavía; es lo que hay que construir |

## 1. Los siete

| id | Nombre | Quién es | Cómo se consigue (§5) | Pista en la silueta |
|---|---|---|---|---|
| `lumi` | Lumi | la de siempre | se tiene desde el principio | — |
| `cometa` | Cometa | gato astronauta, dormilón y gracioso | llegar al nivel 10 | «Se despierta cuando llegas al nivel 10» |
| `tuerca` | Tuerca | robot manitas que habla con «bips» | en la tienda, 900 monedas | «Espera en la tienda: 900 monedas» |
| `tinta` | Tinta | pulpo que escribe con ocho lápices | 7 días seguidos con el crucigrama del día | «Haz el crucigrama del día 7 días seguidos» |
| `olmo` | Olmo | búho con gafas, tranquilo y sabiondo | completar 2 mapas de crucigramas | «Completa 2 mapas de crucigramas» |
| `brasa` | Brasa | dragona pequeña que echa chispas | vencer a 5 jefes de la Campaña | «Vence a 5 jefes de la Campaña» |
| `bu` | Bu | fantasma simpático y miedoso | jugar en la temporada de Halloween | «Llega en Halloween» |

- El orden de la tabla es el de la pantalla de guías: de lo que antes se consigue a lo que más tarda. (`GUIDES`, en el módulo de
  dibujo, los tiene en otro orden; el de la pantalla sale de `shared/guides.js`.)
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
| Crucigramas | `ui/cruci-board.js` (adivinar la secreta), `art/crucigramas/tablero.js` (secreta), `atlas.js`, `portal.js`, `views/cruci-inicio.js`, `cruci-diario.js`, `cruci-envios.js`, `cruci-mensaje.js`, `cruci-online.js`, `cruci-cola.js`, `cruci-sala.js`, `cruci-sala/juego.js` |
| Online, en su propia pantalla | `views/online.js`, `cola.js`, `sala.js`, `sala/lobby.js`, `sala/juego.js`, `sala/final.js`, `amigos.js`, `online/gifts.js` |
| Premios y perfil | `ui/rewards.js`, `ui/resting.js`, `views/recompensa-diaria.js`, `misiones.js`, `logros.js`, `estadisticas.js`, `cofres.js`, `ruleta.js`, `tienda.js`, `niveles/comun.js`, `perfil.js`, `mis-clases/alumno.js` |

El gorro de cada mapa se lo pone el que salga (`guideMapEl`).

### 2.2 El del amigo

- **Crucigramas enviados**: la postal y su sello (`art/crucigramas/diario.js`), la tarjeta en `cruci-envios.js` y la llegada del envío llevan el guía de **quien lo envía**, con el gorro del mapa.
- **Online**: en la sala de espera, junto a cada avatar, el guía de esa persona a 40-48 px (`sala/lobby.js`, `cruci-sala/espera.js`); en el podio del móvil, el de quien queda en primer lugar celebra (`sala/final.js`). Durante el juego no: distrae y ocupa.
- Siempre junto al avatar y al apodo, nunca en su lugar: dos amigos pueden llevar a Olmo.
- El dibujo del amigo se pide al saber quién es (`loadGuide(id)`), con las figuras quietas (`animated: false`) si hay más de dos.
- Invitados: sin guía a la vista (ver §6).

### 2.3 Siguen siendo Lumi, y por qué

| Sitio | Por qué |
|---|---|
| `views/portada.js`, `views/registro/escena.js` (entrar, registrarse, recuperar, unirse con código), logotipo e iconos de la app | aún no se sabe quién juega; es la cara del juego |
| `views/tutorial.js`, `views/cruci-partida/tutorial.js` | enseñan; sus textos y su gracia son de Lumi |
| `views/ayuda.js`, `online/cruci-message.js` (mensaje de calma), avisos de quejas y bloqueos, permisos, privacidad, borrar la cuenta | ayuda de verdad: ni bromas ni «bips» |
| `core/fallback.js`, `EmptyState` de error, sin conexión, versión nueva, cuenta cerrada | errores serios; además es lo único que está cargado seguro |
| `views/adultos*`, `panel-profe.js`, `views/paquetes*`, `mis-clases/profe-*`, `dev-*` | personas adultas |
| `views/clase/*` (proyector, sala, podio, informe) | la pizarra es de toda la clase. El móvil o la tableta de cada cual sí lleva su guía |
| Comodín **«Llamada a Lumi»** y su escena; ayuda **«Susurro»** y su icono (`helpIconEl('word')`); **álbum de Lumi**; regalo de bienvenida; avatar `lumi` | son nombres de cosas. Con otro guía al lado, la llamada queda mejor: se llama a Lumi y contesta Lumi |

`EmptyState` y `emptyStateEl` se reparten: los vacíos normales («aún no tienes amigos») cambian; los de error, no. Hace falta
una opción (`guide: 'lumi'`) que pasen las pantallas de error.

## 3. Los textos que dicen «Lumi»

Cuatro casos. En los datos, `by: 'lumi'` (quién ha resuelto una fila) es un identificador y **no se toca**.

1. **Nombre propio** (Llamada a Lumi, Susurro de Lumi, álbum de Lumi, regalo de Lumi, tutorial, ayuda, privacidad, portada, adultos): se queda.
2. **Quien acompaña hace algo**: el nombre pasa a ser el del guía, con `guideInfo(currentGuide()).name`. Ninguno lleva artículo y las
   frases no necesitan género. Son: `ui/cruci-board.js` «La ha dicho Lumi», `cruci-partida.js` «¿Que te la diga Lumi?»,
   `cruci-partida/final.js` «Lumi te ha dicho muchas filas…», `cruci-partida/textos.js` «Lumi te dice una palabra», `partida.js` «Si fallas, Lumi te explica…»,
   `repaso.js`, `cruci-inicio.js` «Soy Lumi» (con otro guía, su `hello`), `misiones.js` (texto para lectores de pantalla) y `art/crucigramas/tablero.js` (`AYUDAS`).
3. **Texto con información** (reglas, premios, botones, lo que falta para algo): el mismo con todos los guías. Si está escrito como si hablara Lumi, se deja neutro. En `ajustes.js`, «la voz de Lumi» pasa a ser «la voz del juego».
4. **Ánimos y celebraciones**: `line(momento, deLumi)` (§9). En la Escalera, `suspense`, `right`, `fall` y `fallLow` tienen frases que son solo de Lumi («Cruzo las antenas…»): con otro guía salen de `suspense`, `correct` y `wrong`. Los demás momentos de la Escalera explican algo y son iguales para todos.

Un texto guardado (mensajes, resultados) no lleva el nombre del guía: el nombre se pone al pintar.

## 4. Datos

### 4.1 `shared/guides.js` (nuevo)

Lo que saben servidor y cliente; el dibujo no está aquí.

```js
export const GUIDES = [ { id: 'olmo', name: 'Olmo', about: 'Búho con gafas…', obtain: { type: 'maps', value: 2 }, hint: 'Completa 2 mapas de crucigramas' }, … ];
export const DEFAULT_GUIDE = 'lumi';
export const HALLOWEEN = { from: '10-24', to: '11-08' };        // días de juego, los dos incluidos
```

`obtain.type`: `free` · `coins` (`price`) · `level` · `maps` · `dailyStreak` · `bosses` · `season`.

**No van en `CATALOG`** (`shared/catalog.js`), porque de ahí salen solas tres cosas que no queremos: todo lo que cuesta monedas puede caer en un
cofre (`DROPPABLE_OBTAIN`), entra en la oferta del día con un 30 % menos, y al añadir un candidato cambia la oferta de hoy de todo el mundo.

### 4.2 Guardar

- **Los que tiene**: `owned_items` con `kind = 'guide'`, `item_id = <id>` y `source` = `level` · `maps` · `dailyStreak` · `bosses` · `season` · `shop` (con `:antes` detrás si fue por lo que ya tenía hecho). Lumi no se guarda.
- **El elegido**: columna `users.equipped_guide TEXT NOT NULL DEFAULT 'lumi'`, en una migración nueva (la última es la 530) escrita como la 500: comprueba si la columna ya está. Sin más índices ni tablas.
- El logro «coleccionista» cuenta filas de `owned_items` (`services/achievements.js`, `itemCount`): añadir `AND kind <> 'guide'` para que siga contando lo mismo que ahora.
- **Exportar y borrar**: `accountData.js` lee el esquema, así que la columna y las filas entran en la descarga y se borran con la cuenta. Añadir los nombres para leerlos en castellano y un test que lo compruebe.

### 4.3 Viajar

- `users.equipped.guide` sale solo en `/api/me`, amigos, perfiles, clasificaciones y envíos (`toPublic` manda `equipped` entero).
- **Hay que añadirlo a mano** en el Trivial online (`realtime/lib/hub.js`, `profileOf`, que elige campos) y en el online de crucigramas (`realtime/crosswords-lib/hub.js`, `addPlayer`).
- Si lo guardado no existe o ya no es suyo, el servidor manda `'lumi'`. El cliente hace lo mismo con cualquier id que no conozca.

### 4.4 API

| Ruta | Qué |
|---|---|
| `GET /api/guides` | `{ chosen, guides: [{ id, name, owned, hint, progress: { current, target }?, price?, canAfford?, open? }] }` |
| `POST /api/guides/choose` `{ id }` | 200 `{ equipped }` · `locked` si no lo tiene · `not_found` si no existe |
| `POST /api/shop/buy` con `kind: 'guide'` | Tuerca, por `services/shop.js`: cobro y entrega en la misma transacción, fila en `purchases`; si ya lo tiene, no se cobra. Fuera de las ofertas |

`services/guides.js` tiene `ownedIds`, `grant`, `choose` y `settle(userId)`. En el lote de premios (`rewards`) viajan en una clave propia, `guides: ['olmo']`,
que `mergeRewards` debe juntar sin repetir: una pestaña anterior no la conoce y no la pinta; dentro de `items` se encontraría con un `kind` que no sabe dibujar.

## 5. Conseguirlos

`settle(userId)` compara lo que ya está guardado con cada condición y da lo que falte. Se puede repetir las veces que haga falta. Se llama al entrar (junto a
`settleLevels`) y después de lo que puede cumplir una condición (subir de nivel, nivel de la Campaña, crucigrama terminado). **Así cuenta todo lo ya hecho**, sin mirar partidas antiguas:

| Guía | De dónde sale | Lo ya hecho |
|---|---|---|
| Cometa | `levelFromXp(users.xp)` | sí |
| Olmo | contador `cw:maps` | sí |
| Tinta | contador `cw:daily_best` (mejor racha, no la de ahora) | sí. Los días atrasados no cuentan, como en el cofre de la racha |
| Brasa | niveles 10 con al menos una estrella en `adventure_progress` (la métrica `bosses` del logro) | sí |
| Tuerca | compra | — |
| Bu | terminar una partida, un crucigrama o una clase en la temporada | no hay nada anterior |

Quien al publicar esto ya cumpla varias los recibe de una vez: una sola pantalla, «Estos guías te estaban esperando», no cinco seguidas.

### 5.1 ¿Cuesta lo justo? Cuentas

Datos medidos (`docs/NIVELES.md`, `shared/`, simulación de crucigramas): una partida da unas 140 XP y 40 monedas; solo en clase, unas 95 XP a la semana. Los **hábitos** de la tabla son supuestos, no medidos.

| Guía | Lo que pide | Cuánto tarda |
|---|---|---|
| **Cometa, nivel 10** | 1980 XP ≈ 14 partidas | jugando varios días, 1 o 2 semanas; **solo en clase, unas 21 semanas**: llega antes de fin de curso |
| **Tuerca, 900** | ver abajo | menos de una semana si se juega a menudo; unas 4 si solo se entra en clase |
| **Tinta, 7 seguidos** | 7 días sin fallar ninguno | quien lo hace 9 de cada 10 días, unos 8 días; 8 de cada 10, unas 2 semanas; 7 de cada 10, un mes; **la mitad de los días, unos 6 meses** |
| **Olmo, 2 mapas** | 40 crucigramas, todos los de dos mapas | en 6.º, unos 10 días; en 3.º-4.º, 2 o 3 semanas; **en 1.º, un mes**, jugando a diario |
| **Brasa, 5 jefes** | 50 niveles superados: 5 planetas enteros, 420 preguntas | con 4 niveles a la semana y sin repetir ninguno, **12 semanas** |

**Lo que sale mal medido:**

- **Brasa es, con diferencia, la más difícil.** A 25 segundos por pregunta, unas 3 horas de juego sin repetir nada. Además **solo hay 4 planetas gratis**: el quinto jefe obliga a conseguir otro planeta. Con **3 jefes** son 30 niveles, 7 u 8 semanas al mismo ritmo, y bastan los gratis. Propuesta: 3. Mientras el dueño no diga otra cosa, 5.
- **Tinta castiga un solo olvido**, y quien no tiene pantalla el fin de semana no puede llegar nunca. Propuesta: 7 seguidos **o** 20 diarios hechos en su día en total: a quien lo hace la mitad de los días le lleva 40 días en vez de 6 meses. Mientras no se decida, solo 7 seguidos.
- **Olmo es largo para 1.º** (el mapa entero incluye sus zonas difíciles), pero no está bloqueado: hay 3 mapas abiertos desde el principio. Se deja en 2 y la tarjeta enseña el progreso en crucigramas («23 de 40»), que se mueve cada día, y no en mapas («1 de 2»). Cuenta los dos mapas más avanzados.
- **Cometa** necesitaba un número. El 5 cuesta 480 XP (3 o 4 partidas): demasiado fácil. El 15, 4480 XP: 47 semanas solo en clase, no cabe en un curso. **Nivel 10.** Ese nivel ya da un avatar y un cofre de plata: Cometa se celebra después, en su propia pantalla.
- Si el profe apaga los crucigramas o la Campaña, Olmo, Tinta o Brasa no se pueden conseguir: la tarjeta lo dice («Ahora no se puede: tu cole tiene los crucigramas apagados»), sin candado de más.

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

### 5.3 Bu y Halloween

- Temporada: **del 24 de octubre al 8 de noviembre**, los dos incluidos, por día de juego de Madrid (`gameDay`). Son 16 días: siempre dos fines de semana enteros y al menos cinco días de colegio, aunque haya puente o fiesta esa semana. Se repite cada año.
- Se consigue **terminando una partida, un crucigrama o una clase** esos días. No basta con entrar, para que tenga su momento; tampoco pide más, para que nadie lo pierda por poco. Una vez conseguido, **es para siempre**.
- La fecha la decide el servidor (`ctx.now()`), nunca el reloj de la tableta. `open` en `GET /api/guides` dice si está abierto.
- Texto: antes, «Llega en Halloween»; durante, «¡Ya está aquí! Termina una partida y se viene contigo»; después, «Vuelve en Halloween».
- Bu es tímido, no terrorífico: sin sangre, sustos, tumbas ni gritos, tampoco en la celebración.

## 6. Pantallas

- **Guías, dentro del Perfil** (`#/perfil/guias`). Arriba, el elegido a 200 px, vivo, con su `hello`. Debajo, las siete tarjetas: nombre, dibujo y, si no se tiene, **silueta**, pista y progreso («Nivel 7 de 10»). Tocar una que se tiene la elige al momento (dice `chosen`); tocar una silueta enseña la pista. En Tuerca, el precio y «Comprar», con su confirmación.
  Botones de verdad, `aria-pressed` en la elegida; la silueta se lee «Olmo. Todavía no lo tienes. Completa 2 mapas de crucigramas» (con Brasa, «no la tienes»).
- **Silueta**: `guideEl({ guide, mood: 'idle' })` con la clase `gu-silueta`. Es el dibujo en sombra, quieto: vale para todos sin dibujar nada más. En `wave` se reconoce mejor a los que tienen brazos.
- **Al conseguirlo**: pantalla propia, después de los premios normales y nunca en mitad de una partida. Silueta que se enciende, el guía en `celebrate`, su `unlocked` y dos botones: «Que me acompañe» y «Seguir con Lumi» (o con quien lleve). **No se cambia solo.** Con menos movimiento, sin destello.
  Pendiente de ver hasta que se pulsa un botón: `notices.guides` en `/api/me`, con las filas de `owned_items` no vistas (marca `guidesSeen` en `flags`).
- **Invitados**: no tienen cuenta ni perfil; siempre Lumi, y en la sala no llevan guía junto al avatar.
- **Al arrancar y al cerrar sesión**: `setGuide(me.equipped.guide)` en cuanto llega `/api/me` y cada vez que cambia; `setGuide('lumi')` al salir. En el colegio se comparten tabletas.
- Los sitios nuevos no enseñan el dibujo antes de tiempo: el `<svg>` está vacío unos milisegundos y se rellena; con `setGuide` al arrancar, no se nota.

## 7. Versiones anteriores

- **Pestaña abierta con la versión anterior**: ignora `equipped.guide` y `rewards.guides`; sigue con Lumi. Las pantallas nuevas usan módulos nuevos de `art/`, así que **hay que subir `VIEWS_VERSION`** (`shared/version.js`) y rehacer la foto de `tests/unit/aula-version-vistas.test.js`.
- Mientras tanto no se rompe nada: `createMascot` acepta `draw`, y una pestaña con el `mascot.js` anterior no lo mira y dibuja a Lumi.
- **Volver a la versión anterior del juego** con la base nueva: la columna sobra y no molesta (tiene valor por defecto, y las cuentas creadas allí nacen con Lumi); las filas `guide` de `owned_items` no salen en ninguna lista (`itemsByKind` y la tienda solo miran su catálogo), pero suman en el logro «coleccionista» de aquella versión: como mucho 6. Al regresar, todo sigue donde estaba y `settle` da lo que falte. Añadirlo a `docs/DEPLOY.md` §9.2.
- **El servidor va primero**: cliente nuevo con servidor anterior (un momento, al publicar) = `equipped.guide` sin valor = Lumi, y la pantalla de guías debe aguantar un 404 de `/api/guides`.

---

## 8. Receta: dibujar un guía

Dos archivos en `public/js/art/guias/`: `<id>.js` (dibujo) y `<id>.css` (poses). Nada más: `index.js` ya conoce los siete ids, los carga cuando hacen
falta y pone a Lumi si algo falla (no llega, tarda más de 1,5 s o el dibujo da un error). **Copia `olmo.js` y `olmo.css` y cambia el personaje.**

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
3. Mira los doce y corrige los que haga falta en `mapas: { pirata: { dx, dy, giro, escala } }`: se suman, y la escala multiplica.
4. `piezas`: lo que no va en la cabeza. `gafas` (casa de la abuela), `panuelo` (campamento) y `correa` (Gran Hotel). Cada una con su sitio, o `null` si estorba. El pañuelo de los guías es otro dibujo (`gorros.js`): el de Lumi, bajo una boca, parecía una lengua; admite `colores: [luz, tono, borde]` si el rojo se pierde (Brasa lo lleva turquesa).
5. Si una oreja, antena o cuerno choca con el ala, se dobla en CSS con `.gu-con-gorro` o `.gu-gorro-<mapa>`.
6. Mira la lámina también con `&estado=think` y `&estado=celebrate`: el gorro debe seguir pegado. Sin tapar ojos ni gafas; con gorro, `think` ya no levanta la mirada (`comun.css`).

### 8.6 Mirarlo

`/dev/guias.html?guia=<id>` (con `node tools/dev-static.mjs <puerto>`): vivo, diez estados, doce gorros, silueta y frases, a 200, 96 y 48 px sobre oscuro y claro. Sin `guia`, la familia junta.
`&ver=estados,gorros` · `&fondo=claro` · `&px=48` · `&estado=think` (el de los gorros) · `&animado=1`. **Un borde rojo de rayas quiere decir que ha salido Lumi porque tu dibujo falla**; el motivo está en la consola.

Antes de darlo por bueno:

- [ ] A 48 px se sabe quién es, en claro y en oscuro, y también en silueta.
- [ ] Las diez expresiones se distinguen quietas, tapando el nombre.
- [ ] Los doce gorros, a 200 y a 48, en `happy` y en `think`.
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
| **Bu** | sábana con dos manitas y borde ondulado, **con un mechón o un lazo que solo tenga él** | blanco azulado y malva | se tapa los ojos y mira entre los dedos; se esconde bajo su borde; al celebrar olvida el miedo | una bola blanca que se tapa la cara es un personaje muy conocido: que sea alto, con ojos de la casa, sin lengua ni colmillos. En claro necesita contorno |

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
| `win` | tres estrellas, victoria, mapa completo | 8 |
| `end` | final normal, también si ha ido regular | 8 |
| `reward` | cofres, misiones, premio del día | 3 |
| `rest` | descansos y pantallas dormidas | 6 |
| `hello` `unlocked` `chosen` | pantalla de guías: se presenta, se consigue, se elige | 6 · 2 · 3 |

- **Presentación**: cada archivo exporta además `about`, dos líneas cortas para la tarjeta del guía (es el `about` de §4.1).
- **Hasta 40 letras.** Se leen en dos segundos, muchas veces en 1.º.
- **Ánimo, no información**: ni reglas, ni números, ni «pulsa aquí». Si algo hay que saberlo, lo dice el juego.
- Que se note quién habla sin ver el dibujo, pero que se entienda: un solo tic por frase, y al menos la mitad sin él. Los «bips» de Tuerca acompañan a palabras de verdad («¡Bip! ¡Eso es!»), no las sustituyen.
- En `wrong`, `timeout` y `end`, ni burla, ni pena, ni prisa. Cometa bromea sobre sí, no sobre el fallo.
- A quien juega, sin género: no «listo», «campeona», «solo», «atento», «bienvenido». Sin diminutivos de más ni jerga que caduque. Sin emojis.
- `line()` no repite la última. Si se lee en voz alta, es el mismo texto con la voz de siempre.

## 10. Qué comprueban las pruebas

- `tests/unit/guias.test.js`: por cada guía que exista, `gorro` completo y `build`, sus dos archivos, estilos solo suyos, y frases con todos los momentos, cortas y sin dar por hecho el género.
- Falta, con la siguiente tanda: `settle` (lo ya hecho, repetirlo, dos a la vez), compra doble, temporada en sus bordes (23 y 24 de octubre, 8 y 9 de noviembre, hora de Madrid), exportar y borrar, volver a la versión anterior, y que cada sitio de §2.3 siga pintando a Lumi con otro guía elegido.
