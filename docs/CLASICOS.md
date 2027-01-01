# Clásicos: el tercer juego grande, y «La Última Carta»

Contrato único, con el que se construyó por partes. Estado: **hecho y junto** (§16.4); quien lo cambie, cambia también este documento.

- **Clásicos** es el tercer juego del portal, junto a Trivial y Crucigramas: juegos de mesa de siempre, en línea y con amigos.
- **La Última Carta** es el primero: la baraja clásica de 108 cartas con sus reglas de siempre, en versión **Normal** o **Con cálculo**
  (cada carta de número trae una operación; quien la echa la resuelve, y si falla roba 2).
- Después vinieron el **Ajedrez** (docs/AJEDREZ.md) y **«Dibuja y adivina»** (docs/DIBUJA.md), sobre la misma base de mesas (§5). Lo suyo está en su documento.
- Lo ha decidido el dueño: los dos nombres, el aviso «¡Última!», la baraja «Clásica» y que cada juego sea **igual que el de verdad**. No se discute.
- **Lo que no se usa nunca**, ni en textos, ni en archivos, ni en rutas: el nombre comercial de los juegos que se venden, su logotipo, su grito y el
  dibujo de sus cartas (óvalo blanco inclinado, reverso con su logotipo). Los colores, los números y los signos corrientes, sí.
- Si dos sitios se contradicen: manda este documento; en reglas y números, el código de `shared/clasicos/`. Al cambiar uno se cambia el otro.

Índice: 1 De dónde se parte · 2 El juego en el portal · 3 Reglas de La Última Carta · 4 La versión de cálculo · 5 La base común de mesas ·
6 Mensajes · 7 Juntarse a jugar · 8 Datos · 9 Premios, logros y reversos · 10 Pantallas · 11 Accesibilidad · 12 Textos · 13 El profe ·
14 Seguridad · 15 Pestañas antiguas y reinicios · 16 Reparto · 17 Pruebas · 18 Segunda versión · 19 Los siguientes clásicos · 20 Lo que no se sabe ·
Anexo A Operaciones por carta y curso

## 1. De dónde se parte

Fuera del proyecto, en la carpeta de trabajo `…/scratchpad/clasicos/` (en adelante `C/`):

| Qué | Dónde | Qué se hace con ello |
|---|---|---|
| Reglas y cálculo, con 50 pruebas que pasan | `C/plan/listo/shared/clasicos/{cartas,calculo}.js`, `C/plan/listo/tests/unit/clasicos-{cartas,calculo}.test.js` | **se copian tal cual** en el paso 0 |
| Las 29.731 operaciones, una a una | `C/plan/operaciones-completas.txt` | para mirarlas; no entra en el proyecto |
| Prototipo del motor de UNA mesa y de dos adaptadores (cartas, y tres en raya con reloj por persona), con 15 pruebas que pasan | `C/plan/motor/{motor,juegos}.mjs`, `motor.test.mjs` | punto de partida de A (`engine.js`) y de B (`games/cards.js`). Trae ya hechos §5.3 a §5.5 y §6.6. El hub, la cola y el reinicio, no |
| Maquetas de todas las pantallas | `C/maquetas/` · se ven con `node servidor.mjs <puerto>` desde ahí, en `/maquetas/` | D y E pasan sus dibujos y su CSS al proyecto |
| Encargos de cada parte, listos para copiar | `C/plan/PARTES.md` | uno por persona |
| Capturas | `C/capturas/` (nombres citados aquí como `20-`) | son la referencia de aspecto. No entran en el repositorio |
| Simuladores | `C/pruebas/final/sim/` (`minutos.mjs` da la tabla `MINUTES`) | volver a medir si cambian reglas o tiempos |

En las maquetas los colores se llaman en español; en el proyecto, `red yellow green blue`.

## 2. El juego en el portal

### 2.1 Alta
Última entrada de `GAMES` (`public/js/core/games.js`):
```js
{ id: 'classics', name: 'Clásicos', home: '/clasicos', online: '/clasicos', mode: 'classics', notice: 'classics', nav: Object.freeze([
  { id: 'inicio', label: 'Jugar', href: '#/clasicos', icon: 'jugar' }, { id: 'mias', label: 'Partidas', href: '#/clasicos/mias', icon: 'trofeo' },
  { id: 'online', label: 'Amigos', href: '#/amigos', icon: 'amigos' }, { id: 'tienda', label: 'Tienda', href: '#/tienda', icon: 'tienda' },
  { id: 'perfil', label: 'Perfil', href: '#/perfil', icon: 'perfil' }]) }
```
Los `id` son los de siempre a propósito: cada pantalla común marca en el menú el sitio que dice su ruta (`/amigos` → `online`), y `tests/unit/crucigramas-portal.test.js` exige que `inicio`, `online`, `tienda` y `perfil` estén en el menú de **todos** los juegos. Así pasa sin cambiarlo (comprobado en una copia).
Los puntos rojos salen solos por la rama general de `installNavBadges` (`views/inicio/comun.js`): amigos en `online`, premios y misiones en `inicio`, logros en `perfil`. Con `classics`, en `inicio` **no** se suma la ruleta, que es del Trivial; los deberes sí, porque su recuadro sale en los tres juegos (docs/DEBERES.md §22.4).

**Aviso** `notices.classics` de `GET /api/me`: `{ games: ['cards'], table: { code, game } | null }`. Se registra **siempre** con `ctx.registry.addMeNotice('classics', fn)`:
`noticesReady()` espera a que estén todas las claves y, si faltara esta, el portal no podría pintarse.

### 2.2 Rutas (`core/routes.js`, todas con `game: 'classics'`)

| Ruta | Vista | Qué es |
|---|---|---|
| `/clasicos` | `clasicos` | el menú: La Última Carta en grande y «Más juegos de siempre» |
| `/clasicos/cartas/crear` | `clasicos-crear` | versión y opciones |
| `/clasicos/cartas/rapida` | `clasicos-cola` | buscando con quién jugar |
| `/clasicos/mesa/:code` | `clasicos-sala` | espera, partida, final y revancha. También mirar. `music: false` |
| `/clasicos/mias` | `clasicos-mias` | mis partidas, mis cuentas, mis reversos |

`nav`: `/clasicos` → `inicio`, `/clasicos/mias` → `mias`; las demás, sin menú.

La ruta lleva el juego como `:juego` (`cartas` para las personas, `cards` en el código: `CLASSIC_GAMES.cards.slug`). Un `slug` que no existe vuelve al menú.
Los códigos se escriben **solo** en `#/unirse`: «Tengo un código» lleva allí.

### 2.3 Lo demás que hay que enganchar
- En el mapa de juegos (docs/MAPA-JUEGOS.md), la frase de su mundo nombra solo lo que esté encendido («Dibujo, cartas y ajedrez») y «Seguir jugando» lleva a la mesa si hay `notices.classics.table`. `IN_PLAY` + `clasicos-sala`.
- `online/room-path.js`: `classics: '/clasicos/mesa/:code'`. `online/global.js`: `busyPlaying()` suma `clasicos-sala` (con la partida ya acabada, o a solas en la espera, no cuenta: se ven las invitaciones). Una tarjeta que ya estuviera puesta al entrar en la mesa se quita y, si al acabar aún vale, vuelve (`onBusy`, igual en los cinco archivos de avisos); tarjeta de invitación y banda «¡Tu partida sigue en marcha!» (`online/vuelta.js`, la misma del torneo). La pantalla le deja sitio: `--sobre-vuelta`, en `css/views/online-global.css`; un pie que se queda pegado abajo (`.cla-pie`) lo usa en `bottom` y sube encima de ella.
- `NOT_HERE` de `online/gifts.js` y `online/guide-news.js` suma `clasicos-sala`: nada se pone encima de la mesa.
- Presencia: `presence.setPlaying(id, { mode: 'classics', code })` y, al acabar o irse, `donePlaying(id, code)`. Los amigos ven «Jugando», como en todo lo demás: `presence` no dice a qué, y no se cambia.
- `views/unirse.js` (`MODE.cards`, `otherGame`): si el código es de una mesa, dos botones, **«Sentarme»** y **«Mirar»**. Con la partida empezada, solo «Mirar» (si se deja); llena, igual. Lo que contesta el servidor, en §7.
- Perfil: una tarjeta «Clásicos» (jugadas, ganadas, operaciones bien, mejor racha) si hay alguna. Logros: categoría nueva. Ayuda: capítulo «Clásicos» con las reglas de §3 en corto. Privacidad: §14.

### 2.4 Interruptor
`classics` en `CONTROL.switchableModes`. Apagado: el juego no sale en el portal («Tu profe ha apagado los clásicos.»), se cierran las mesas **en espera** y la cola con aviso, y las partidas empezadas acaban. Sus logros se esconden mientras esté apagado; con solo `cards` apagado, los que únicamente se consiguen con las cartas (`modes` en `data/achievements.js`): quedan «A la mesa», «Barajar y repartir» y «¡Victoria!», que suman todos los juegos.
La Ayuda, el portal y los avisos nombran solo los juegos encendidos.
El código pregunta por `hub.gameOn(gameId)`, que mira `classics` y el de ese juego: `cards`, `chess` (docs/AJEDREZ.md §10) o `draw` (docs/DIBUJA.md §12).
El permiso en línea de cada cuenta vale igual que en lo demás: «solo con código» deja crear, unirse e invitar; la partida rápida pide «con todos»; «nada» enseña el menú con «Pídele a tu profe que te deje jugar en línea».

### 2.5 La primera vez
Cuatro dibujos con una frase, una sola vez, **en la sala de espera** y nunca con la partida en marcha: «Echa una del mismo color o número» · «¿No tienes? Roba una» · «¿Te queda una? ¡Dilo!» · «Gana quien se queda sin cartas». La primera vez que se entra en una sala con cálculo, uno más: «Resuelve la operación. Si fallas, robas 2». «¡A jugar!» lo cierra.
Se recuerda en la cuenta con dos marcas nuevas de `CLIENT_FLAGS`: `classicsCardsSeen` y `classicsCalcSeen` (`POST /api/me/flags`, como `onlineIntroSeen`). «Cómo se juega» y el «?» de la mesa lo abren siempre, con algo más debajo: **las cinco cartas especiales**, cada una con lo que hace («Salta al siguiente» · «Cambia el sentido» · «El siguiente roba 2» · «Eliges color» · «Eliges color y el siguiente roba 4»), y una línea para «¡Te pillé!».

### 2.6 Volver
Cada pantalla vuelve **siempre al mismo sitio**, se haya entrado por el menú, por un enlace, con un código o por una invitación. El botón está arriba a la izquierda, se ve sin bajar y dice a dónde lleva (en una cabecera estrecha, solo la flecha: el nombre lo lee el lector). `Escape` hace lo mismo.

| Desde | Vuelve a |
|---|---|
| Menú de Clásicos | «Cambiar de juego» → `/juegos` (en el móvil y la tableta de pie; en el ordenador, y con el móvil tumbado, lo tiene la barra de siempre) |
| Partidas · crear y buscar en La Última Carta · **menú del ajedrez** | «Juegos clásicos» → `/clasicos` |
| Crear y buscar en el ajedrez · Aprender | `/ajedrez` |
| Lección · retos · diploma | `/ajedrez/aprender` |
| Repasar una guardada · seguirla | `/clasicos/mias` |
| Sala, final y sus avisos | el menú de su juego: `/clasicos` o `/ajedrez`. Con alguien más en la espera, o a media partida, pregunta antes; en la mesa, `Escape` es de sus paneles. Dibujando, tampoco saca del final ni de la mesa que ha repartido el profe |

`volver(ctx, ruta)` (`views/clasicos/volver.js`): si es de donde se venía, es el «atrás» del navegador; si no, ocupa el sitio de la pantalla que se deja. Así el «atrás» del navegador no abre otra vez la sala o la búsqueda que se acaba de dejar. Aceptar una invitación desde una búsqueda o una espera también ocupa su sitio.
Dos toques seguidos suben **una** pantalla: el segundo llega con la nueva ya puesta y, si cae en el mismo sitio, no cuenta. Pasado ese momento, otro toque sube otra.

## 3. Reglas de La Última Carta

### 3.1 La baraja
Rojo, amarillo, verde y azul. En cada color: un 0, dos de cada del 1 al 9, dos **salta**, dos **cambio de sentido** y dos **+2**. Además, cuatro **cambia color** y cuatro **cambia color +4**. Total, **108**.
Identificadores: `r7.1` (7 rojo, primera copia), `bskip.2`, `gturn.1`, `y+2.1`, `wwild.3`, `w+4.1`.

| Carta | Qué hace | Puntos |
|---|---|---|
| 0 a 9 | nada | su número |
| Salta | el siguiente pierde el turno | 20 |
| Cambio de sentido | se juega hacia el otro lado. Entre dos, es como un salta | 20 |
| +2 | el siguiente roba 2 y pierde el turno | 20 |
| Cambia color | eliges color | 50 |
| Cambia color +4 | eliges color; el siguiente roba 4 y pierde el turno, o no se lo cree (§3.4) | 50 |

### 3.2 Repartir y empezar
De 2 a 8 personas (con cálculo, hasta 6). Siete cartas a cada cual y se levanta una. Quien «reparte» sale al azar en la primera ronda y va rotando, también en las revanchas; empieza la persona siguiente. Si la primera carta es especial, hace lo suyo:

| Sale | Qué pasa |
|---|---|
| +4 | vuelve al mazo, se baraja y se levanta otra |
| Cambia color | quien empieza elige color y juega |
| Salta | quien empezaba pierde el turno |
| +2 | quien empezaba roba 2 y pierde el turno |
| Cambio de sentido | empieza quien reparte y se juega hacia el otro lado. Entre dos, como un salta |

### 3.3 Tu turno
1. Echas una del mismo **color**, **número** o **símbolo**, o un comodín.
2. Si no tienes o no quieres, robas **una**. Si vale, puedes echarla o quedártela; ninguna otra. Si no vale, pasas.

El sentido de las agujas es el de salida. Con un comodín se elige color antes de que salga la carta; viene marcado el que más tienes. Con la última carta no se pide color.
Las que no valen se ven apagadas; al tocarlas, `whyNot()` dice por qué: «Tiene que ser de color rojo o tener un 7».

### 3.4 El +4, como en la caja
El +4 está para cuando **no tienes ninguna carta del color de la mesa**. Pero, como en la mesa de verdad, se puede colar teniéndola: es un farol. Tener el mismo número u otro comodín no lo convierte en farol.

A quien le cae se le pregunta (fase `doubt`, 20 s, lo mismo que un turno): **«¿Te crees el +4 de Hugo?»**. Los dos botones llevan un dibujo que se entiende sin leer: cuántas cartas y para quién (`38-`).

| Contesta | Si Hugo tenía ese color | Si no lo tenía |
|---|---|---|
| **«Me lo creo»** (o se acaba el tiempo) | roba 4 y pierde el turno. Nadie sabrá si era un farol | igual |
| **«¡No me lo creo!»** | Hugo roba 4, y quien dudaba **juega su turno** con el color elegido | quien dudaba roba **6** y pierde el turno |

- La mano no se enseña a nadie: lo comprueba el juego. Se mira el color que mandaba **antes** de elegir (`doubt.color`), y se enseña en la pregunta.
- Si a quien va a echarlo le queda alguna carta de ese color, el selector de color lo avisa solo a él: «Tienes rojo: si no se lo cree, robas tú 4».
- `guilty` (si era un farol) **no sale del servidor** hasta que se resuelve la duda. Si se lo cree, no sale nunca.
- No se pregunta: si es la última carta (gana, y el siguiente roba 4), si a quien le cae ya no le queda turno en la última vuelta (roba 4), acumulando o con «El +4, cuando quieras» (§3.8).
- Un cambia color normal vale siempre y nadie lo discute.

### 3.5 «¡Última!» y «¡Te pillé!»
- El botón **«¡Última!»** sale en tu turno cuando tienes dos cartas y alguna vale. Se pulsa **antes** de echar la penúltima o **después**, mientras no te pillen.
- Si te quedas con una sin avisar, cualquiera puede pulsar **«¡Te pillé!»** sobre ti: **robas 2**.
- El rato de pillar dura **6 s** desde que la carta cae, o hasta que esa persona vuelva a jugar. Los primeros **1,2 s** son solo suyos, porque quien tiene la red lenta ve la mesa más tarde (§6.6). Puede haber **varias personas** sin avisar a la vez: cada una tiene su rato.
- «¡Te pillé!» sale encima de quien tiene una carta **y no lleva la etiqueta «¡Última!»**, y no antes de que acabe su cortesía. Si avisa justo entonces, el botón se quita; quien lo pulse tarde ve «Por poco», sin castigo.
- **Con cálculo**, si al echar la carta te queda una, «¡Última!» está **dentro del panel de calcular** y sigue ahí durante el «¡Bien!» (`43-`, `44-`). La cortesía empieza a contar cuando ese cartel se quita (`TIMES.right`, 1,3 s).
- Con dos cartas en la mano, la que se deja elegida por adelantado **no sale sola**: se queda levantada, junto a «¡Última!», para que dé tiempo a avisar.
- Avisar y acabar robando borra el aviso, sin castigo. Con cálculo cuenta desde que se acierta la operación; si se falla ya no queda una.

### 3.6 Ganar
Gana la ronda quien se queda sin cartas, sea con la que sea. Si la última es un +2 o un +4, el siguiente también roba (cuenta en los puntos). Quien gana se lleva los puntos de las cartas que les quedan a los demás.
**Gana una persona y no hay podio**: ni segundo, ni tercero, ni puestos con número. «Ha ganado Leo» y a cada cual algo suyo y verdadero.

| Partida | Cómo acaba | Entre 4, medido con jugadores de mentira |
|---|---|---|
| **Una ronda** (puesta) | al quedarse alguien sin cartas | unos 5 min |
| Tres rondas | más puntos tras la tercera | unos 15 |
| Hasta 500 puntos | la larga de siempre. No sale con cálculo: sería hora y media | unos 50 |

Empate a puntos: gana quien más rondas ha ganado; si siguen igual, ganan juntos.
**Última vuelta**: a los 15 min de ronda (20 con cálculo) suena «¡Última vuelta! Gana quien tenga menos cartas»: **un turno más para cada cual, ni uno ni dos**, aunque se cambie de sentido. `r.lap` guarda a quién le falta; se sale al jugar, al ser saltado, al irse o al descansar, y la ronda acaba cuando no queda nadie. A quien ya ha jugado le pueden caer un +2 o un +4 y los roba, sin preguntas. Si empatan, quien sume menos puntos; si siguen igual, ganan juntos. Con las reglas de siempre pasa en menos de 3 de cada 100 rondas normales, y con cálculo en 1 de cada 5 (4 personas, 7 cartas, 80 % de aciertos; con 5 cartas, 1 de cada 9).

### 3.7 Casos raros

| Caso | Qué se hace |
|---|---|
| Se acaba el mazo | se barajan las echadas menos la de arriba; los comodines vuelven sin color |
| Hay que robar más de lo que queda | se roba lo que haya; el resto se perdona |
| No queda nada que robar | se pasa. Si en toda una vuelta nadie puede robar ni echar: gana quien tenga menos cartas (`stuck`) |
| Se acaba tu tiempo | robas una y pasas; no se echa por ti ninguna carta. Ya robada, te la quedas. Operación: cuenta como fallo. Color: el que más tienes. +4: te lo crees. Acumulando: robas la suma. Con «robar hasta que puedas», solo una |
| Dos turnos seguidos sin tocar nada | «Descansando»: se le salta, conserva su mano, no roba y los +2 y +4 pasan al siguiente. Vuelve tocando la pantalla |
| **Queda una sola persona jugando** (las demás descansan o se les ha caído internet) | la mesa se para y el reloj también. A los 45 s: «Leo no está. ¿Le esperas?» — «Esperar un poco más» · «Terminar aquí» (`39-`). Si se termina, cobra como quien acaba la partida, sin victoria. A los 3 min se cierra sola igual. Si alguien vuelve, sigue donde estaba |
| No queda nadie | a los 3 min se paga lo hecho y se cierra (§5.2). Mientras, la ronda espera limpia: quien vuelva empieza un turno normal, sin la carta robada ni la operación de otra persona |
| Se le cae internet | se le espera (§5.4). Si estaba calculando o dudando, su reloj espera también |
| Se va alguien | sus cartas vuelven barajadas al mazo. Si era su turno, juega el siguiente. Si acababa de echar un +4 y aún se dudaba, se perdona |
| Se van a propósito y queda una sola persona | se acaba en el acto: «Os habéis quedado a medias. No pasa nada». No gana nadie y lo hecho cuenta |
| Entre dos: salta o cambio de sentido | vuelve a jugar quien la echó |
| Última carta especial | se gana. También con cálculo, porque no lleva operación |
| Última carta de número, con cálculo | hay que acertar. Si no, roba 2 y sigue |
| Me quedo con una y me echan un +2 | ya no tengo una: no se me puede pillar |
| La carta elegida por adelantado es un comodín | al llegar el turno se abre el selector de color; nunca sale sin color |
| Dos pillan a la vez | cuenta quien llega antes. A la otra persona no le pasa nada |

### 3.8 Opciones al crear la sala
El valor puesto es siempre el clásico. Se bloquean al empezar; entre partida y partida las cambia quien manda.

| Opción | Campo | Puesto | Otras |
|---|---|---|---|
| Versión | `calc` | Normal (`false`) | Con cálculo |
| Cartas | `hand` | 7 | 5 (un tercio más corta) |
| Cuánto dura | `match` | `one` | `three` · `long` (solo normal) |
| Ritmo | `pace` | `normal` | `calm`: turno, robar, color, duda y cálculo duran el doble |
| Operaciones (cálculo) | `kinds` | `[]` = Lo de mi curso | una o varias: `suma resta tablas division dobles retos` |
| Tablas (si hay tablas o divisiones) | `tables` | `[]` = todas | del 2 al 9 |
| Que se pueda mirar | `watch` | `true` | `false` |
| **Como en mi casa** (plegado) | | | |
| Acumular los +2 | `stack` | no | un +2 se contesta con otro +2 y un +4 con otro +4; quien no puede, roba la suma y pierde el turno. Con esto no se duda: el +4 solo se deja echar sin cartas del color |
| Robar hasta que puedas | `drawUntil` | no | cinco como mucho: sin tope, 1 de cada 10 rondas entre cuatro pasa de 21 min |
| El 7 y el 0 cambian manos | `sevenZero` | no | con un 7, cambias tu mano con quien quieras (si `swapWith` no es el asiento de alguien que esté jugando, con el siguiente); con un 0, todas giran un puesto. Con la operación fallada no hay cambio. Quien recibe una sola carta así no puede ser pillado |
| El +4, cuando quieras | `freeFour` | no | vale siempre y no se duda |

El tiempo se dice antes de crear (entre 4) y **en la espera, con la gente que hay**: `minutesOf(rules, personas)` → «Unos 5 min». Con cálculo y **4 personas o más**, la espera aconseja a quien manda, con un toque: «Sois 4: con 5 cartas, unos 8 min · Cambiar a 5» (`15-`). En la normal, desde 7.
**Fuera**: echar una idéntica fuera de turno (en línea gana quien tiene mejor internet) y cartas inventadas.

### 3.9 Tiempos (`TIMES` de `cartas.js`; `calm` los dobla salvo donde se dice)

| Turno | Tras robar una que vale | Color | ¿Te crees el +4? | Pillar | Entre rondas | Ronda |
|---|---|---|---|---|---|---|
| 20 s | 8 s | 10 s | 20 s | 6 s, 1,2 de cortesía (no se dobla) | 12 s (no se dobla) | 15 min; 20 con cálculo (no se dobla) |

El turno se cuenta después de las animaciones, pero una jugada se admite desde el primer momento.

### 3.10 En qué no es idéntica a la mesa de casa
Tres cosas, por ser en línea: hay reloj; se pilla durante 6 segundos en vez de hasta que empiece el turno siguiente (que aquí puede ser medio segundo); y sale puesta una ronda en vez de ir a 500, que está en las opciones. Todo lo demás es igual.

## 4. La versión de cálculo

### 4.1 Cómo se juega
Todo igual, y además: cada carta de número lleva su operación **a la vista en la mano**, y en ella participa el número de la carta (la del 7: 7 × 8, 15 − 7, 7 + 6). Así se puede ir pensando y elegir cuál echar.
Al echarla, la carta sale al centro con la operación en grande y se escribe el resultado. Un intento, corregido por el servidor.

- **Bien**: «¡Bien! 7 × 8 = 56», 1,3 s, y la carta hace lo suyo.
- **Mal o sin tiempo**: la carta se queda echada, se roban **2** y pasa el turno. Si era la última, todavía no se gana.
- Las especiales no llevan operación.

### 4.2 El número de la carta, siempre dentro
Del 2 al 9, como número entero (7 × 8, 42 : 7) o, en cursos altos, como unidades o decenas (47 + 35, 70 × 4). El **0** es siempre la cifra de una decena (10 + 6, 30 × 5). El **1**, suelto solo en 1.º; después, dentro de 11, 21, 14…
Prohibido, y comprobado en las 29.731: × 0, × 1, : 1, + 0, − 0, un número menos él mismo, decimales, negativos, resultado cero y más de cuatro cifras. La división se escribe con dos puntos, como en clase.

### 4.3 Qué toca en cada curso

| Curso | Peldaño 1 | Peldaño 2 (donde se empieza) | Peldaño 3 |
|---|---|---|---|
| 1.º | hasta 10; 10 + 6; dobles | 13 + 5; 17 − 5 | 7 + 5, pasando de diez; 14 − 8; doble de 13 |
| 2.º | 42 + 6; 57 − 10; ×2, ×10 | 47 + 5; 57 − 20; ×2, ×5, ×10 | 35 + 31; 52 − 7; ×3, ×4 |
| 3.º | 47 + 6; tablas 2-5; :2, :5 | 33 + 41; todas las tablas; repartos fáciles | 38 + 27; tablas del 6 al 9; todos los repartos |
| 4.º | tablas salteadas; repartos fáciles | 47 + 35; 73 − 36; tablas altas; todos los repartos | 67 + 74; 120 − 47; 70 × 4; 140 : 7 |
| 5.º | 47 + 35; tablas | 67 + 74; 70 × 6; 350 : 7; 7 + 4 × 3 | 270 + 160; 300 − 47; 27 × 4; 91 : 7; (7 + 4) × 3 |
| 6.º | 70 × 6; 7 + 4 × 3 | 27 × 6; 270 + 160; 7²; 50 % de 70 | 267 + 199; 1000 − 370; 7 × 25; 630 : 70; 100 − 7 × 8 |

El **Anexo A** trae un ejemplo de cada peldaño para cada carta, curso y tipo. «Lo de mi curso» mezcla los tipos (`MIX`).
Si se elige algo que a alguien aún no le toca (por su curso, o porque ha bajado de peldaño: §4.4), le sale **lo demás de lo elegido** (`kindsAt`): con tablas y divisiones, en 2.º solo tablas. Solo si no le toca nada de lo elegido hace lo de antes: tablas en 1.º y divisiones hasta 2.º → dobles y mitades; retos hasta 4.º → tablas. Se dice al elegir: «A quien sea de 1.º le saldrán dobles. A quien sea de 2.º le saldrán solo tablas».
**Tablas elegidas**: solo esas contra el número de la carta (la del 7: 7 × 8 en el 8, 7 × 10 en el 0, 7 × 11 en el 1). **También en 5.º y 6.º**: peldaños 1 y 2, la tabla tal cual; en el 3, con decenas (70 × 8).

### 4.4 Cada cual a su nivel, y se ajusta solo
- Cada carta lleva la operación de **quien la tiene**. Se hace al entrar en la mano, con `avoid` = las de esa mano y las últimas 6 que ha hecho: no se repite ninguna mientras quede otra de ese número en su curso, aunque sea de otro tipo o peldaño. Si las manos cambian de dueño (7 y 0 de casa), se hacen nuevas.
- Tres peldaños por curso. **Un fallo baja uno; tres seguidas bien suben uno.** Por debajo del 1 está el curso anterior, hasta dos menos; no se sube del propio. Se nota en las cartas que se roban **después**: las dos de un fallo ya son más fáciles.
- **Se empieza** en el peldaño 2; de septiembre a diciembre, en el 1, porque lo del curso aún no se ha dado (`firstStep(mes)`; el mes lo pasa el servidor). Vale para la primera partida y al cambiar de curso.
- No se dice a nadie de la mesa, ni a quien juega. Al profe, sí (§13). Se guarda entre partidas (`calc_track`).
- **Mi nivel de cálculo**: en la espera, con cálculo, cada persona puede cambiar el suyo **desde un curso menos que el que tiene hasta 6.º** (`levelsFor(grade)` de `opciones.js`; fuera de eso, `validation`). Sale puesto su curso, o el que eligió la última vez en ese curso. Solo lo ve ella. Más abajo no se llega eligiendo, sino fallando: así bajarse el nivel no sirve para ganar (entre cuatro, bajarse un curso da el 28 % de las partidas; bajarse a 1.º daba el 36 %; lo justo es 25. Con jugadores de mentira).
- Con la gente que falla mucho esto es lo que hace que la partida acabe y que sea justa: quien acierta 60 % entre tres que aciertan 90 % ganaría 1 de cada 10; ya colocado, 3 de cada 10 **(medido con jugadores de mentira)**.
- Lo que se resistió hace poco vuelve de vez en cuando (`again`, hasta 12 por persona).

### 4.5 Tiempo para calcular
| | 1.º | 2.º | 3.º a 6.º |
|---|---|---|---|
| Normal | 30 s | 25 s | 20 s |
| Peldaño 3 | +5 | +5 | +5 |
| Dos números de dos cifras sin acabar en 0, una multiplicación o división larga (48 × 6, 114 : 6), o un reto | — | +10 | +10 |

De 20 a 40 s; «Con calma», el doble. Se practica pensar, no correr: el reloj no suena ni se pone rojo.

### 4.6 Al fallar
Sale la solución en grande y un truco escrito para esa operación: «Era 56. Por 8 es el doble de por 4: 7 × 4 = 28 y 28 + 28 = 56». Cada igualdad de los trucos está comprobada en las pruebas. Hasta 2.º no llevan divisiones: «Cuenta de 5 en 5: 5, 10, 15, 20».
El panel es solo de quien ha fallado y **no para la mesa**: los demás siguen. **No se quita solo**: se queda hasta «Seguir», o hasta que le llega el turno; entonces se encoge a una línea arriba («7 × 8 = 56»), que se va al jugar.

### 4.7 Los demás, mientras tanto
- **La operación solo la ve quien la hace.** Los demás ven la carta y «Vega hace el cálculo…». Si se viera, quien va dos cursos por debajo lo enseñaría a toda la mesa en letra grande.
- **El siguiente puede dejar elegida su carta** (`state.next`, sale de `preview()`). La elección vive en su pantalla; al llegarle el turno se manda sola si sigue valiendo, con las dos excepciones de §3.5 y §3.7 (dos cartas en la mano, comodín). Un 16 % menos de tiempo por partida **(medido)**. Con el 7 y el 0 de casa no se ofrece.
- **«¿Y tú?»** (`42-`): a cada persona que espera le sale **una operación suya**, de su nivel y con el mismo número de la carta (`sideOp()`). **Sigue abierta aunque la otra persona ya haya contestado**: se cierra al contestarla, al acabarse sus propios segundos (`secondsOf`) o cuando le toca. Una cada vez: mientras tenga una abierta no se le da otra. Si acierta, una estrella y 5 de experiencia (§9.1). Ni cartas ni ventaja en la mesa. Dejarla o fallarla no se apunta en ningún sitio y solo lo ve esa persona.

### 4.8 Que nadie se burle
- A los demás les sale solo «Leo roba 2», sin operación, sin solución, sin aspa y sin sonido de fallo. **Nunca** lo que ha escrito ni si se le ha acabado el tiempo.
- **Nadie se ríe** de quien está calculando, decidiendo si se cree un +4 o robando los que se han ido sumando, ni en los 4 s siguientes a que se vea algo que le da rabia (fallar, robar por un +2 o un +4, perder el turno, que te
  pillen, salir perdiendo de una duda o acabar con más cartas por un 7 o un 0): los seis emotes que pican solo los puede mandar esa persona. Al acabar la partida, y entre ronda y ronda, quien va por delante de alguien tampoco los
  tiene. Los demás emotes y las frases, siempre (en Dibuja y adivina, además, solo ánimos o nada: su contrato, §2.2). Lo aplica el servidor (`emote_wait`, `tables-lib/calm.js`); las reglas, para todos los juegos, en docs/EMOTES.md §8. Sin `em`, en la calma solo se para el 😄.
- Ni aciertos de los demás al acabar, ni «quien más ha fallado», ni el nivel de nadie.

### 4.9 Repasar
Al acabar, **«Las que se te han resistido»**: hasta cinco en el final y todas las suyas en «Partidas», con su solución y su truco. Botón «Repasar»: las mismas, sin reloj, con «Ver truco»; la que se falla vuelve al final. Dos veces bien y sale de la lista. Desde «Partidas» también. Sin monedas ni experiencia: es un favor que te haces. 7 × 8 y 8 × 7 son la misma.

## 5. La base común de mesas

Un hub nuevo (`server/realtime/classics.js` + `tables-lib/`). El hub sabe de asientos, turnos, relojes, códigos y reinicios, **y no sabe qué es una carta**. Cada juego es un adaptador de funciones puras. Tiene que servir al ajedrez desde el primer día, y por eso hay un segundo adaptador de prueba (§17.2).
**No se saca nada de `board-lib/`** ni de los otros hubs para hacerlo común: están publicados y en clase. Se copia el patrón. Sí se usa lo que ya es de todos: `gateway`, `lib/config.js` (`parseRoomCode`, `rtError`), límites, presencia, premios, `EMOTES`, `QUICK_PHRASES`, el contador `rt-join-miss`.

```
server/realtime/classics.js       registra los mensajes tb_…, valida la forma y limita la frecuencia. Nada más
server/realtime/tables-lib/
  hub.js      mesas, asientos, códigos, conexiones, echar, límites, cerrar         engine.js   UNA mesa: turnos, relojes, ventanas
  queue.js    partida rápida      invites.js  invitaciones      restart.js  guardar y recuperar      views.js  lo que ve cada cual
  timings.js  tiempos, con setTimings({ scale }) para los tests                    games.js    { cards }: registro de adaptadores
  calm.js     que nadie se burle con los emotes: cuándo, en cada juego (§4.8)
  games/cards.js   el adaptador de La Última Carta
```
`classics.js` se carga después de `board` y antes de `crosswords` y `online`: a los otros hubs se les mira **al usarlos**, no al registrar. Queda en `ctx.services.tableRooms`.

### 5.1 El adaptador
```js
export default {
  id: 'cards', slug: 'cartas', client: 1, seats: { min: 2, usual: 4, max: (config) => maxSeats(config) },
  config: { defaults(), merge(config, patch) },          // → { config, problem: { field, message } | null }: las de shared/clasicos/opciones.js
  variantOf(config),                                      // 'classic' | 'calc': cola y estadísticas
  clock(config) → { kind: 'turn' } | { kind: 'bank', baseMs, incMs } | { kind: 'none' }      // §5.3. Cartas: 'turn'. Ajedrez: 'bank'
  loose: ['call', 'catch', 'side'],                       // acciones que no miran `turnSeq` (§5.5)
  animMs(event) → ms,                                     // lo que tarda en verse
  create({ config, seats, starter }, rnd) → { state, events }          // seats: [{ base, track, step, again }], sin nombres ni ids. starter: asiento o null (al azar)
  waiting(state) → { seat, kind, ms, own? }               // a quién se espera, para qué y cuánto. seat null: a nadie (entre rondas). own: cuánto
                                                          //   tiempo hay dice algo que solo sabe esa persona (los segundos de una operación delatan su
                                                          //   curso): a los demás, `clock` les llega con endsAt null y ms 0
  windows(state) → [{ key, seat, delayMs, graceMs, ms, hold: ['catch'], quiet }]       // ratos que corren a la vez que el turno, de `seat`.
                                                          //   hold: jugadas ajenas que se guardan durante la cortesía · quiet: solo la ve `seat`, y abrirla o cerrarla no mueve `seq`
  roundKey(state) → número                                // cuando cambia, el motor vuelve a poner la alarma
  act(state, seat, move, rnd) → { state, events, notes? } | { quiet, state?, notes? } | { error }
  timeout(state, { seat, absent } | { window }, rnd) → { state, events, notes? }     // nunca puede devolver error. absent: se le ha caído internet
  alarm(state, rnd) → { state, events }                   // el tope de la ronda (ringBell). Cuándo: alarmAt(state, { calm }) → ms desde que empezó la ronda, o null
  leave(state, seat, rnd) · rest(state, seat, rnd) · unrest(state, seat)     → { state, events, notes? }
  over(state) → null | { winners: [asientos], reason }    // winners vacío: tablas o nadie
  view(state, seat | null)                                // lo que ve ese asiento; null, quien mira
  showEvent(event, seat | null) → evento recortado | null
  summary(state, seat) → { acts, table: { counts, scores, rounds }, moments, leftCards, points, counts: { calls, caught, doubts, wildwins }, side, calc, calcBy }
                                                          // para el final y los premios. `moments`, completos (también 'tamed'); points: null si es a una ronda; calcBy: aciertos por curso
                                                          //   de la operación. Con seat null, solo acts, table y los momentos de la mesa
  nextStarter(state)                                      // quién empieza la revancha (ajedrez: se cambian los colores)
  here(state, seat) → { state, events } | null            // opcional: quien tiene el turno ha tocado la pantalla o ha dicho «Sigo aquí» (ajedrez sin reloj). Las cartas no la tienen
  slow(state, seat) → { state, events } | null            // opcional: sin reloj, `seat` lleva `slowMs` (15 min) con la misma jugada aunque dé señales. Una vez por jugada
  anytime: ['resign']                                     // opcional: jugadas que valen también con la mesa en pausa
  rematch(config) → config                                // opcional: con qué opciones empieza la revancha
  save(state) → JSON · load(JSON) → state                 // por defecto, tal cual
}
```
Contrato, con un test por punto:
- **Puro**: ni reloj, ni sala, ni conexiones, ni nombres. **Ninguna hora dentro de `state` ni de `view`**: las pone el motor, en la raíz del mensaje (`clock`, `windows`, `alarmAt`). En el servidor `rnd` sale de `node:crypto`; en los tests, `createRng('semilla')`.
- En `act`, `move.ms` (lo que ha tardado) lo pone siempre el motor y pisa lo que mande el cliente. `rest`, `unrest` y `leave` valen también entre rondas, e irse entonces puede acabar la partida. Después de `over()` el resultado ya no cambia.
- **No modifica lo que recibe.** Si algo lanza, la mesa se queda como estaba, se apunta en el registro y quien jugó recibe `internal`. Una mesa rota no toca a las demás. Si lanza `timeout`, se reintenta una vez y se cierra esa mesa con `broken`, pagando lo hecho.
- `state` ≤ 64 KB en JSON. `view` se escribe **campo a campo**, nunca copiando `state` y borrando.
- `notes`: lo que hay que apuntar en la base. El adaptador no escribe: el motor las pasa a `services/classics.js`. Tipos: `{ t:'calc', seat, skill, key, fact, level, op, ok, late, ms }`, `{ t:'track', seat, track }`, `{ t:'side', seat, ok }`. El cálculo se cuenta **solo** por aquí, al responder; las partidas, las victorias y los momentos, **solo** en `settle` (§8.2, §9.2).
- `quiet`: respuesta solo para quien la pide; ni sube `seq` ni se reparte. Puede traer un `state` nuevo (cerrar mi «¿Y tú?»).

**Estado de `cards`**: `{ config, r, match, ops: { carta: op }, tracks, recent, again, askN, sides: { asiento: { n, op } }, stats, roundN }`. Ventanas: `late:<asiento>:<turno>` por cada `r.late` (con cálculo y número, `delayMs` = `TIMES.right`) y `side:<asiento>:<n>` por cada «¿Y tú?» (`quiet`). `r` es la ronda de `cartas.js`. `ops`, `sides`, `tracks`, `r.deck`, `r.hands` y `r.doubt.guilty` **nunca** van en una vista ajena. Entre rondas `waiting` es `{ seat: null, kind: 'between', ms: 12000 }` y su `timeout` reparte la siguiente.

### 5.2 Vida de una mesa
`lobby → playing ⇄ paused → finished → (revancha) playing`

- **Asientos** por cuenta (`u<id>`), no por conexión. Sin invitados ni bots. Entrar desde otro ordenador se lleva el asiento y el anterior recibe `tb_left { reason: 'elsewhere' }`. **Una sala a la vez por persona**, sea del juego que sea.
- **Quien manda** crea, cambia opciones, saca a alguien y reparte. Si se va o se le cae internet, manda al momento quien lleve más tiempo sentado y esté conectado. Se puede empezar con dos; no hace falta decir «listo».
- **Sacar**: quien sale por `tb_kick` no vuelve a entrar en esa mesa (`banned`), tampoco a mirar.
- **En la espera**, a quien se le cae internet se le guarda el sitio 45 s (`reconnectGraceMs`, como en las otras salas); después queda libre.
- **Llegar tarde**: quien entra con la partida empezada se queda **mirando** y tiene sitio en la siguiente si cabe.
- **Mirar**: hasta 10 por mesa, con el código y si `config.watch`. Quien mira también ocupa su «una sala a la vez». Ve `view(state, null)`: cuántas cartas tiene cada cual y ninguna mano. No manda gestos. La mesa ve quién mira. Si quien manda lo apaga, sale quien solo miraba (`tb_left { reason: 'no_watch' }`); quien espera sitio para la siguiente, se queda.
- **Revancha** (`tb_again`): cada cual dice que sí; con dos o más, 10 s y empieza; si ya han dicho que sí **todas** las personas conectadas, 3 s. Quien no, se queda mirando. Mientras quede alguien de la partida que acaba de terminar, hace falta el sí de una de esas personas: quienes miraban no les quitan la mesa. Quien llegó con la partida empezada ya cuenta como un sí (`watching[].again`): su botón sale marcado. La sala lleva la cuenta de ganadas (`people[].wins`): «Leo 2 · Nora 1»; si va igualada, «Vais 2 a 2. ¿La del desempate?». Tras cinco seguidas, la guía dice una vez: «¡Qué rato más bueno! ¿Un descansito?». No impide nada.
- **Irse** a propósito (`leave`): se sigue con quienes queden; si queda una sola persona, fin en el acto con `alone`.
- **Una sola persona activa** (las demás descansan o están sin conexión) y reloj `turn`: el motor pone `paused`, sin llamar a `timeout`, y manda `alone: { since, canFinishAt }`. Desde `canFinishAt` (45 s) vale `tb_finish`, que hace `leave` de las demás. A los 3 min lo hace solo. Con reloj `bank` no se para: el tiempo corre, como en el de verdad.
- **Nadie conectado** en `playing` o `paused` durante 3 min: se paga lo hecho y se cierra con `timeout`. Sin esto, la mesa ocuparía sitio para siempre y su gente recibiría `already_in_room` en todos los juegos.
- **Se borra** la mesa: 30 min en espera sin que nadie haga nada, 10 min después de acabar, 90 s después de acabar en las rápidas.
- **Se borra una cuenta** a mitad: fuera de la mesa, y su nombre pasa a «Jugador eliminado», como en las otras salas (`DELETED_PLAYER_NAME`).
- **Se le quita el permiso en línea**, o se apaga el juego: `hub.permissionChanged` avisa también a `tableRooms`, y sale con `tb_left { reason: 'not_allowed' }`.

### 5.3 Relojes
Lo dice `clock(config)`. `turn` (tanto por jugada: cartas, parchís, oca, dominó) · `bank` (un tiempo por persona para toda la partida, con suma opcional por jugada y hasta 500 ms de cortesía por la red, 1,5 s en toda la partida: ajedrez, damas) · `none` (sin reloj; a los 5 min pregunta «¿Sigues ahí?» y a los 6 da el turno por perdido).
`endsAt` es hora del servidor y viaja con `now`. El turno de cartas empieza a contar tras las animaciones (`animMs`).

### 5.4 Si se cae internet
A los 6 s la mesa lo ve («Volviendo…»). En su turno se le esperan 45 s como mucho y **una sola vez por partida**; después, `timeout`. Dos turnos seguidos sin contestar: `rest`, hasta que toque la pantalla (`tb_here`) o vuelva. Con reloj `bank` el tiempo corre, como en el de verdad.

### 5.5 `seq`, `turnSeq`, `rid` y acciones sueltas
- **`seq`** ordena los mensajes: sube con cada cambio. La pantalla tira cualquier `tb_room` con un `seq` menor que el suyo.
- **`turnSeq`** es lo que protege una jugada: sube con cada jugada **de turno**, con cada tiempo agotado del turno y siempre que cambie a quién se espera o para qué. «¡Última!», «¡Te pillé!», una ventana que se cierra o alguien que se cae **no** lo mueven. Una jugada de turno lleva el `turnSeq` que se estaba viendo; si no es el de ahora → `stale`, y la carta vuelve a la mano con un gesto suave. Así un doble toque no echa dos cartas, y el aviso de otra persona no te tira la tuya.
- Toda petición lleva `rid` = **`t<6 letras al azar por carga de página>-<contador>`** (`newRid()` en `online.js`). Nunca `v…`, que es de El Gran Viaje, ni un contador solo: al recargar, v1 volvería a ser v1 y el servidor lo daría por hecho.
- El servidor guarda por asiento los 8 últimos `rid` y **si fueron bien o con qué error**, no la respuesta. A un `rid` repetido contesta con la mesa de ahora, sin volver a jugar. Un `not_now` de la pausa no se guarda: al seguir, lo mismo puede valer. Al reconectar se reenvía sin miedo.
- Una acción **suelta** no mira `turnSeq`: otro puede haber jugado mientras se pulsaba. Si es de una ventana lleva su `window`. Llegar tarde no es un error: `tb_did { ok: false, why: 'late' }`. No reinicia el reloj de quien juega.
- Un adaptador que lanza deja la mesa como estaba. Cada mesa recuerda en memoria sus **30 últimos cambios** (tipo, asiento y hora, sin nombres ni cartas): solo van al registro si acaba en `broken`.

### 5.6 Límites
| | |
|---|---|
| Mesas a la vez, entre todos los clásicos | 120 (`tables_full`) |
| Mirando, por mesa | 10 |
| Un `tb_room` | 4 KB jugando (8 personas, 20 cartas) · 12 KB en `finished` |
| Mensajes por persona | crear 10/min · entrar 20/min · opciones 20 cada 10 s · invitar 12/min · gestos 5 cada 10 s, y los emotes, además, uno cada 3 s · jugar 40 cada 10 s |
| Códigos equivocados | los 60/min por conexión de las otras salas, en el mismo contador |

Medido con el prototipo (máquina compartida: vale como orden de magnitud): 32 KB por mesa de 6 con cálculo; 75 mesas de 4 a ritmo de niño, 2 % de un núcleo y 105 MB en total.

## 6. Mensajes

Prefijo `tb_`, en `{ t, … }` como todos. Los nombres y los números están en `shared/clasicos/online.js` y no se escriben en ningún otro sitio.

### 6.1 Del cliente
| Mensaje | Lleva | Contesta |
|---|---|---|
| `tb_session_get` | — | `tb_session { table: { code, game, phase, mine } \| null, queue: { game } \| null, invites }`. `mine`: el sitio lo lleva esta conexión, y no otra pestaña |
| `tb_create` | `game, config` | `tb_room` |
| `tb_join` · `tb_watch` · `tb_resume` | `code` | `tb_room` (mirando, `you.seat: null`) |
| `tb_leave` | — | `tb_left { reason: 'left' }` |
| `tb_config { patch }` · `tb_start` · `tb_kick { id }` | solo quien manda, en `lobby` o `finished` | `tb_room` |
| `tb_level` | `level`: de un curso menos que el suyo a 6.º, en la espera con cálculo | `tb_room`; a los demás no se les dice nada |
| `tb_again` | `yes` | `tb_room` |
| `tb_here` | — | `tb_room` (deja de descansar) |
| `tb_finish` | — · a solas y desde `alone.canFinishAt` | `tb_room` con el final |
| `tb_mute` | `id, on` | `tb_did { ok }`. Vale en la mesa y sus revanchas, y un día en las demás salas: se guarda en el asiento y en la memoria del servidor, sin tabla. La respuesta no trae la mesa: `tables.mute()` lo apunta en `you.muted` y avisa con `muted` |
| `tb_invite` / `tb_invite_reply` | `userId` / `id, accept` | `tb_invite_sent` / `tb_room` o nada |
| `tb_queue` / `tb_queue_leave` | `game, variants: ['classic','calc']` / — | `tb_queue { state: 'searching', since, waiting }` / `{ state: 'out' }` |
| `tb_emote` | `kind: 'emote'\|'phrase', id, em?, to?` | `tb_emote { from, kind, id, em?, with? }` a la mesa, menos a quien haya silenciado a esa persona. `em`: el emote (API §20.2.9) |
| `tb_act` | `turnSeq?, move: { type, … }` | `tb_room`; suelta o callada, `tb_did` |

Solo del servidor: `tb_left { reason: 'kicked'|'closed'|'mode_off'|'idle'|'elsewhere'|'lost'|'broken'|'not_allowed'|'timeout'|'no_watch' }`, `tb_invite`, `tb_invite_result`, `tb_did`.

### 6.2 La instantánea
A cada persona, **la suya entera** en cada cambio. Sin mensajes parciales.
```json
{ "t": "tb_room", "rid": "tkqzpwa-12", "now": 1766677000000, "code": "K7M2P", "game": "cards", "phase": "playing", "seq": 57, "turnSeq": 41, "quick": false,
  "config": { "calc": true, "hand": 7, "match": "one", "stack": false, "drawUntil": false, "sevenZero": false, "freeFour": false,
              "kinds": [], "tables": [], "pace": "normal", "watch": true },
  "host": "p1",
  "people": [ { "id": "p1", "seat": 0, "name": "Nora", "avatar": "michi", "frame": "basico", "guide": "lumi", "back": "galaxia", "level": 12, "connected": true, "resting": false, "again": null, "wins": 1 } ],
  "watching": [ { "id": "p7", "name": "Sara", "again": false } ],
  "clock": { "seat": 2, "kind": "solve", "endsAt": 1766677021000, "ms": 20000, "bank": null },
  "windows": [ { "key": "late:0:17", "seat": 0, "from": 1766677000900, "until": 1766677005700 } ], "alarmAt": 1766678200000, "alone": null,
  "events": [ { "t": "play", "seat": 2, "card": "r7.1", "color": "red" } ], "animMs": 450,
  "you": { "id": "p3", "seat": 2, "host": false, "calcLevel": 3, "muted": [], "moment": { "calma": true } },
  "state": { "phase": "solve", "turn": 2, "dir": 1, "top": "r7.1", "topOp": "7 × 8", "color": "red", "deck": 61, "debt": null,
    "counts": [1, 3, 2, 7], "called": [false, false, false, false], "resting": [false, false, false, false], "gone": [false, false, false, false],
    "lap": null, "round": { "n": 1, "of": 1, "scores": [0, 0, 0, 0], "winners": null },
    "ask": { "n": 18, "seat": 2, "card": "r7.1", "text": "7 × 8", "mark": 0 }, "doubt": null, "next": null, "side": null,
    "you": { "hand": [ { "id": "b3.2", "op": { "text": "3 + 9", "mark": 0, "short": "3 + 9", "shortMark": 0 } }, { "id": "gskip.1" } ],
             "can": [], "drawn": null, "canCall": false, "bluff": false } },
  "final": null }
```

| Campo | Quién lo recibe, y qué es |
|---|---|
| `people[].id` | de la mesa (`p1`…), nunca el de la cuenta |
| `people[].back` | todos: el reverso de cada cual. El mazo lleva el de quien manda |
| `windows` | todos: `{ key, seat, from, until }`. «¡Te pillé!» se enciende sobre `seat` en `from`. Las `quiet` (su «¿Y tú?») solo le llegan a su dueño |
| `alarmAt` · `alone` | todos: cuándo suena la última vuelta · `{ since, canFinishAt }` si la mesa está parada por falta de gente |
| `watching[].again` | todos: si quien mira quiere jugar la siguiente |
| `you.calcLevel` | solo esa persona |
| `you.muted` | solo esa persona: a quién tiene en silencio, por su id de ahora en la mesa. El servidor lo guarda por cuenta: salir y volver a entrar no lo quita |
| `you.moment` | solo quien está sentado: qué emotes puede mandar ahora (docs/EMOTES.md §8) |
| `state.you` | solo quien está sentado. `can`: las que valen ahora. `drawn`: la robada que vale. `bluff`: echar ahora un +4 sería un farol |
| `state.next` | solo el siguiente, mientras otro calcula: `{ cards: [ids] }` que podrá echar |
| `state.topOp` · `state.ask` | la operación (`topOp`, `ask.text`, `ask.mark`), **solo quien la está haciendo**. A los demás, `topOp: null` y `ask: { n, seat, card }` |
| `state.round` | todos. `winners`: quién ha ganado esta ronda, entre rondas y al acabar; si no, `null` |
| `state.lap` | todos: los asientos a los que les falta su último turno, o `null` |
| `state.doubt` | todos: `{ by, color }`, el color de antes. **Sin** `guilty` |
| `state.side` | cada cual la suya: `{ n, text, mark }` o `null`. Su hora, en su ventana |
| `drawn` ajeno | no viaja: los demás solo ven que alguien está decidiendo (`phase: 'drawn'`) |
| `final` | `{ winners, reason, counts, scores, rounds: [{ winners, points }], moments: [{ id, n, seat?, text? }], you: { paid: { play, win, why }, rewards, calc: { right, total, list: [{ text, result, ok, value }], resisted: [{ key, text, result, trick }] } } }` |

`reason`: `empty clock stuck alone broken`. (En `classic_games.reason`, además, `left`: se fue a mitad y solo cobró sus operaciones; esas no salen en «Las últimas».) En `final`, `calc.list` lleva las 40 últimas y `resisted` las 5 que más. Topes: **4 KB** jugando, con 8 personas y 20 cartas; **12 KB** en el final. El test mide los dos.
Para explicar por qué no vale una carta, la pantalla monta la ronda con `roundFromView(room)` (de `opciones.js`: hacen falta también las reglas y mi asiento) y llama a `whyNot()`, de `cartas.js`.
La forma exacta de cada campo se comprueba en `tests/clasicos-forma.js`; los 33 ejemplos, `public/dev/clasicos-ejemplos.js`, se rehacen con `node tests/clasicos-ejemplos-kit.js --escribir`.

### 6.3 Las jugadas (`tb_act.move`)
| `type` | Lleva | Cuándo | Puede contestar mal |
|---|---|---|---|
| `play` | `card`, `color` (comodines), `swapWith` (7 de casa) | tu turno | `stale` `not_your_turn` `not_playable` `color` |
| `draw` · `keep` | — | tu turno · tras robar una que vale | `not_now` |
| `color` | `color` | si la primera carta es un cambia color | `color` |
| `answer` | `n`, `value` | te toca calcular. Se mira `n`, no solo `turnSeq` | `not_now` |
| `accept` · `doubt` | — | te han echado un +4 | `not_now` |
| `call` *(suelta)* | `window` si ya te queda una | «¡Última!» | `tb_did { ok: false, why }` |
| `catch` *(suelta)* | `window` | «¡Te pillé!» | `tb_did { ok: false, why: 'late' }` |
| `side` *(suelta y callada)* | `n`, `value` | «¿Y tú?» | `tb_did { ok, right, result, xp }` |

`value` es un entero de 0 a 99 999. Texto, decimales, listas o vacío → `validation`: no gasta el intento, y el reloj sigue. `n` es el número de la pregunta: una respuesta que llega tarde no puede contestar a la siguiente.

### 6.4 Los eventos
`deal flip turn play solved draw keep color skipped direction swap rotate reshuffle call caught doubt doubted bell left rest back end` (los de `cartas.js`).
`draw.why`: `turn +2 +4 late wrong bluff doubt`. Un evento ajeno dice **cuántas** cartas, nunca cuáles; las propias las deduce la pantalla comparando manos.

| Evento | A todos | Además, a quien le toca |
|---|---|---|
| `solved` | `{ seat, ok }` y nada más | `text`, `result`, `value` (lo que puso, o `null` si se acabó el tiempo) y `trick` si falló |
| `doubt` | `{ seat, by }` | — |
| `doubted` | `{ seat, by, ok }` | — |

### 6.5 Calcular, paso a paso
```
C  tb_act { rid, turnSeq: 40, move: { type: 'play', card: 'r7.1' } }
S  tb_room turnSeq 41 · la carta YA está en el montón · phase 'solve' · ask { n: 18, text: '7 × 8' }, a los demás sin text · clock { seat: 2, kind: 'solve' }
C  tb_act { rid, turnSeq: 41, move: { type: 'answer', n: 18, value: 56 } }
S  tb_room turnSeq 42 · bien: [solved ok, turn] · mal: [solved, draw 2 'wrong', turn]
```
La operación viaja, **solo a quien tiene la carta**, desde que entra en su mano (`publicOp`). El resultado, el peldaño y el nivel no salen hasta resolverse. Efecto de la carta, pasar turno y ganar esperan a la respuesta.

### 6.6 La carrera de «¡Última!» y «¡Te pillé!»
Cada persona que se queda con una sin avisar abre **su** ventana, `late:<asiento>:<turno>`. Puede haber varias a la vez.

| Desde que la carta cae (con cálculo, desde que se quita el «¡Bien!») | Qué pasa |
|---|---|
| 0 – 1200 ms | cortesía, siempre entera: «¡Última!» vale ya. Una «¡Te pillé!» **se guarda**, y sigue guardada aunque el turno dé la vuelta |
| 1200 ms | si no ha avisado, se cobra la primera guardada: roba 2. Si avisó, nada |
| después | manda lo que llegue antes al servidor |
| 6 s | se cierra sola |

- Si quien no avisó **juega otra vez** con una guardada: primero roba 2 y luego sale su carta. Sin nada guardado, se ha librado.
- Si deja de tener una por otra cosa (le cae un +2, cambio de manos), la ventana se cierra y lo guardado no hace nada.
- A quien pilla en segundo lugar: `why: 'late'` → «Por poco», sin sonido de fallo. Las ventanas se guardan con la mesa: sobreviven a un reinicio.

### 6.7 Errores
Los que ya usan las otras salas, con el mismo significado (`validation`, `rate_limited`, `room_not_found`, `room_full`, `already_in_room`, `not_in_room`, `not_host`, `not_enough_players`, `not_friends`, `friend_offline`, `friend_unavailable`, `invite_expired`, `online_off`, `online_private_only`, `server_restarting`, `client_outdated`, `internal`, y el que da `control.assertMode`), y los nuevos: `tables_full`, `not_now`, `not_your_turn`, `not_playable`, `color`, `stale`, `emote_wait` (y los demás de los emotes: `emotes_off`, `emote_locked`, `emote_late`), `banned`, `game_in_progress` (partida empezada y no se puede mirar), `wrong_phase` (cambiar opciones o repartir a destiempo). Cada uno con su `message` en castellano; `details.field` cuando es de una opción.

## 7. Juntarse a jugar

- **Con código**: el de siempre, cinco signos, único entre los **cinco** hubs (Trivial, Crucigramas, El Gran Viaje, el torneo y las mesas: `realtime/lib/shared-seats.js`). `GET /api/online/rooms/:code?juegos=1&tablero=1&mesas=1` contesta `{ game: 'cards', hub: 'tables', phase, seats, max, watch, name }` y `#/unirse` ofrece «Sentarme» o «Mirar». Sin `mesas=1` → 409 `client_outdated`.
- **Invitar amigos**: amistad, permiso, conectado y pestaña nueva (`conn.tables >= 1`); dura 60 s y hasta 8 a la vez. Pestaña vieja: «Dile que recargue la página». A quien se ha sacado de la sala, ni se le avisa: «Leo no puede volver a entrar en esta sala.»
  En la pantalla no hay que buscarlo: «Invitar a un amigo» está en crear partida (hace la sala y abre la ventana, una sola vez: al recargar no sale otra), al buscar rival («Crear sala e invitar»), en lo alto de la espera junto al código, sin bajar ni en 360×640, y en cada sitio libre. Quien solo mira no lo ve. La ventana (`openInvite`, `views/clasicos/comun.js`) enseña primero a quien está conectado, con su botón; luego el código, para quien no está; y debajo, quién no está. Con ella abierta solo cambia la fila de quien cambia, y quien se conecta se pone al final: ni se pierde el foco ni se mueve lo que se iba a tocar. Sin amigos: el código y «Buscar amigos», que **no deja la sala**: una banda («Tu sala sigue abierta») trae de vuelta (`salaAparte`, `views/clasicos/volver.js`). Sale también si se recarga la página en otra pantalla, y aunque se dijera «Ahora no» vuelve en cuanto entra alguien: «¡Ya hay alguien en tu sala!».
  La tarjeta le sale en cualquier pantalla que no sea una partida, un reto o una lección; si está en una, al salir, si aún vale. A solas en una sala de espera (de Clásicos, de Crucigramas o de El Gran Viaje) también: si dos amigos se invitan a la vez, a los dos les sale, y al aceptar quedan juntos. En la espera de un torneo, no: sale al dejarla, si aún vale. Qué se ve: dice que no → «Leo ahora no puede. ¡Otra vez será!» y se puede repetir · no contesta en 60 s → se le quita, y a quien invitó «Leo no ha contestado. Puedes invitarle otra vez.» · sala llena → «La sala ya está llena. ¡Otra vez será!» · ya han empezado → entra a mirar, o se le dice que no se puede.
- **Partida rápida**: una cola por juego. Se pide normal, con cálculo o **«me da igual»** (la que sale puesta: con poca gente, partir la cola hace que nadie se encuentre). Con cuatro, al momento; con dos o tres, a los 6 s. Opciones clásicas, sin mirar (`watch: false`). Si todos dicen «me da igual», normal.
  A los 20 s, si solo hay gente en la otra: «Hay alguien esperando en la de cálculo. ¿Juegas con ellos?». Al minuto: «Ahora mismo no hay nadie más», con «Crear sala e invitar». Sin bots y sin fingir que se busca.
- **En el aula**: `room.byTeacher: boolean` (la ha repartido el profe) y `room.reserved: [userId]` (para quién es) existen en el modelo y en lo guardado, y `hub.createTable({ game, config, hostKey, byTeacher, reserved })` está separado de `tb_create`. Lo usa «Dibuja y adivina» (docs/DIBUJA.md §8); en las cartas, es de la segunda versión (§18). No es `room.batch`, que son las mesas de un torneo (§21).

## 8. Datos

### 8.1 Migración `server/db/migrations/565_classics.js` (solo añade)
```sql
CREATE TABLE IF NOT EXISTS classic_saved_tables (          -- mesas mientras el servidor está apagado; nunca en las copias
  id INTEGER PRIMARY KEY, version INTEGER NOT NULL, saved_at INTEGER NOT NULL, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS classic_games (                 -- una fila por persona y partida acabada
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, game_id TEXT NOT NULL,   -- game_id: al azar, uno por partida
  game TEXT NOT NULL, variant TEXT NOT NULL, day TEXT NOT NULL, ended_at INTEGER NOT NULL, duration_ms INTEGER NOT NULL,
  players INTEGER NOT NULL, left_cards INTEGER, points INTEGER /* solo a puntos */, won INTEGER NOT NULL, reason TEXT NOT NULL, paid_win INTEGER NOT NULL,
  coins INTEGER NOT NULL, xp INTEGER NOT NULL, calc_right INTEGER NOT NULL DEFAULT 0, calc_total INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id, game_id));                               -- no se paga dos veces
CREATE INDEX IF NOT EXISTS idx_classic_games_user ON classic_games (user_id, day);
CREATE TABLE IF NOT EXISTS classic_pairs (                 -- cuántas partidas de dos (y cuántas operaciones) han cobrado HOY juntos; se vacía cada día
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, rival_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, games INTEGER NOT NULL, ops INTEGER NOT NULL, PRIMARY KEY (user_id, rival_id, day)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS calc_stats (                    -- para el profe: aciertos por tipo y nivel
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, skill TEXT NOT NULL, level INTEGER NOT NULL,
  answers INTEGER NOT NULL DEFAULT 0, correct INTEGER NOT NULL DEFAULT 0, timeouts INTEGER NOT NULL DEFAULT 0, total_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, skill, level)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS calc_facts (                    -- la tabla de multiplicar, casilla a casilla: '7x8'; 44 como mucho por persona. recent: los 8 últimos, '11011011', el de ahora al final
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, fact TEXT NOT NULL,
  answers INTEGER NOT NULL DEFAULT 0, correct INTEGER NOT NULL DEFAULT 0, recent TEXT NOT NULL DEFAULT '', last_at INTEGER NOT NULL, PRIMARY KEY (user_id, fact)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS calc_resisted (                 -- las que se le resisten. op: la operación entera, para el truco y para corregir el repaso
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, op TEXT NOT NULL,
  misses INTEGER NOT NULL, streak INTEGER NOT NULL DEFAULT 0, last_at INTEGER NOT NULL, PRIMARY KEY (user_id, key)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS calc_track (                    -- por dónde iba. grade: el curso que tenía al guardarlo; si cambia, se empieza de nuevo
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, grade INTEGER NOT NULL, base INTEGER NOT NULL, level INTEGER NOT NULL, step INTEGER NOT NULL);
```
- `classic_saved_tables` entra en `fullRoomTables()` de `lib/dbCopy.js`: sin eso irían nombres de niños en las copias.
- Exportar y borrar la cuenta sale por las claves a `users`. `classic_pairs` tiene dos: `OWNER_COLUMN.classic_pairs = 'user_id'`, para no dar a uno los datos del otro.
- Topes por persona: `calc_resisted` 60 y `classic_games` 200 (se quitan las más viejas).
- **Ida y vuelta**: la versión anterior arranca con estas tablas y no las mira. Pero sus copias **sí** se llevarían `classic_saved_tables`, porque no conoce la lista nueva: antes de volver atrás se vacía esa tabla (va escrito en la guía de vuelta atrás). Mejor aún: que la publicación de antes de esta ya lleve el nombre en `fullRoomTables`. Si con ella se guarda el Panel, el interruptor vuelve encendido, como ya pasa con El Gran Viaje.

### 8.2 Apuntar el cálculo
`classics.noteCalc(userId, { skill, key, fact, level, op, ok, late, ms })`: una transacción corta por respuesta. Toca `calc_stats`, `calc_facts` (si hay `fact`), `calc_resisted` (falla: alta o `misses + 1`, `streak` a 0; bien: `streak + 1`, y a las dos se va) y contadores. Cuentan solo las de **tu turno**: ni «¿Y tú?», ni «Repasar», ni las de quien descansa. Es el **único** sitio donde se suman los `cl:calc:*` (menos `cl:calc:clean`, que necesita la partida entera y la suma `settle`), y cuentan aunque la partida se corte.
Una operación que se acaba con la persona **sin conexión** (`absent`) no se apunta ni mueve su peldaño; las 2 cartas sí se roban, para que cortar internet no sea un truco. Repasar solo mueve `calc_resisted`.
**No** se usa `activity.recordAnswer`, ni `answer_stats`, ni `game_history`: el cálculo no ensucia los planetas ni el seguimiento del Trivial.

### 8.3 REST
| | |
|---|---|
| `GET /api/classics/me` | `{ games: { cards: { played, won, bestCalcStreak } }, last: [20: { endedAt, variant, players, won, leftCards, calcRight, calcTotal }], calc: { right, total, resisted: [{ key, text, trick, result }] }, backs: [{ id, owned, howTo, progress }], back }` |
| `POST /api/classics/review` | `{ key, value }` → `{ right, result, trick, gone }`. Con límite; una clave que no está en su lista → 404 |
| `POST /api/classics/back` | `{ id }` → `{ back }`. 409 `not_owned` si no lo tiene |
| `GET /api/groups/:id/calc` · `…/calc/:userId` | §13. Los permisos del seguimiento |

## 9. Premios, logros y reversos

### 9.1 Monedas y experiencia
Los números, en `shared/clasicos/premios.js`. Se pagan **una sola vez**: en una transacción, primero `INSERT INTO classic_games … ON CONFLICT (user_id, game_id) DO NOTHING`, y solo si ha entrado la fila se llama a `rewards.grant(…, { gameCoins: true })`, dentro del tope común de 1500 al día. Vale también si el servidor se cae entre pagar y guardar la mesa.

| | Monedas | Experiencia | Condición |
|---|---|---|---|
| Acabar | 10 | 20 | partida de verdad |
| Acabar una cortita | 4 | 8 | entre 1 y 2 minutos, y 4 jugadas propias. Ganarla no suma, y no cuenta para logros |
| Ganar | +40 | | y que otra persona haya jugado de verdad · 5 al día |
| Cada operación bien, en tu turno | 3 / 4,5 / 6 | 10 / 15 / 20 | por el curso de la operación (1.º-2.º, 3.º-4.º, 5.º-6.º) · 20 por partida · entre dos, 60 al día. Con tablas elegidas, el curso en que esa operación se da de verdad (`op.course`): 2 × 3 paga como de 2.º aunque se juegue en 6.º, y así se apunta para el profe. El total de monedas se redondea al final |
| «¿Y tú?» bien | — | 5 | 20 por partida |

**De verdad**: 2 minutos o más y al menos 4 jugadas propias (robar por falta de tiempo no cuenta). Por debajo de 1 minuto no se paga el final; dos cortitas dan menos que una entera, para que no compense acortarlas. Quien se va a mitad cobra sus operaciones en ese momento, con la misma clave, y no el final. Ganar por «última vuelta» cuenta; quedarse solo cobra el final, no la victoria.
**Dos cuentas que se dejan ganar**: si solo dos personas han jugado de verdad (4 jugadas o más, sean cuantas sean las sentadas), cobran el final las 5 primeras del día con la misma persona (las cortitas cuentan), y ganar, las 3 primeras. Las operaciones, hasta 60 al día con esa persona, también yéndose a mitad: `settle` recibe en `table` las jugadas de toda la mesa. «Hoy ya habéis sumado juntos lo que se puede. ¡Seguid jugando por gusto!». No se mira la conexión: un colegio comparte una.
Por minuto queda por debajo del Trivial (4-5 monedas frente a 11-22, calculado a mano) a propósito: se juega porque divierte. Medido con el juego hecho (150 partidas simuladas por fila, jugando deprisa: de 1,5 a 6,5 s por jugada, 85 % de aciertos): la normal da de 3 a 5,4 monedas por minuto (6 y 2 personas); con cálculo, de 4,6 (6 personas) a 11 (2 personas). La normal de dos, jugada así de deprisa, no llega a los 2 minutos casi la mitad de las veces, y entonces paga lo de una cortita.

### 9.2 Eventos y contadores
Eventos `classic_end { game, variant, won, players, reason, … }` y `calc_answer { ok, skill, level }`, añadidos a `GAME_EVENTS`. **No** se emiten `game_end` ni `answer`. `classic_end` entra en `FINISHED` de `services/guides.js`.
Contadores: `cl:games`, `cl:wins`, `cl:cards:games`, `cl:cards:wins`, `cl:cards:ended` y `cl:cards:endedwins` (todas las acabadas, también las cortitas: lo que enseña «Mis partidas»; no dan nada. De ajedrez, solo `cl:chess:ended`), `cl:cards:calls` (avisos a tiempo), `cl:cards:caught` (pilladas), `cl:cards:doubts` (faroles cazados), `cl:cards:wildwins`, `cl:cards:big` (partidas de 6 o más), `cl:calc:right`, `cl:calc:streak` (la mejor), `cl:calc:clean`, `cl:calc:side`, `cl:calc:tamed`. `cl:games` y `cl:wins` suman en `onlinePlayed` y `onlineWon`. Los `cl:calc:*` los suma `noteCalc` (y `cl:calc:side`, `noteSide`); `cl:calc:clean` y todos los demás, `settle`. Nadie más.

### 9.3 Logros: categoría `clasicos`, «Clásicos» 🃏, entre Crucigramas y Batallas online
Los de operaciones (`clasicos-calculo`, `-seguidas`, `-tablas`, `-domar` y `-variado`) están en el grupo «Cálculo»: avanzan también con Multiplica Birds (docs/BIRDS.md §6).

Ninguno por entrar cada día ni por ganar a alguien concreto. Los de cálculo cuentan cada operación al responderla; los demás, solo partidas de verdad.

| id | Nombre | Qué mide | Niveles |
|---|---|---|---|
| `clasicos-primera` | A la mesa | terminar una partida | 1 |
| `clasicos-partidas` | Barajar y repartir | partidas | 10 · 50 · 200 |
| `clasicos-ganar` | ¡Victoria! | ganadas | 3 · 20 · 75 |
| `clasicos-avisar` | Bien dicho | avisar a tiempo | 10 · 50 · 200 |
| `clasicos-pillar` | Vista de lince | pilladas | 5 · 25 · 80 |
| `clasicos-farol` | A mí no me la cuelas | faroles cazados | 3 · 15 · 50 |
| `clasicos-comodin` | Final de colores | ganar echando un comodín | 1 · 5 · 20 |
| `clasicos-mesa-llena` | Mesa llena | partidas de 6 o más personas | 3 |
| `clasicos-calculo` | Cuentas claras | operaciones bien | 25 · 250 · 1000 |
| `clasicos-seguidas` | De carrerilla | operaciones bien seguidas | 10 · 25 · 50 |
| `clasicos-sin-fallo` | Ni un borrón | partidas con 6 operaciones o más, todas bien | 1 · 10 · 40 |
| `clasicos-tablas` | La tabla entera | casillas distintas acertadas | 10 · 25 · 40 |
| `clasicos-y-tu` | Yo también pienso | «¿Y tú?» bien | 10 · 60 · 250 |
| `clasicos-domar` | A la segunda, sí | operaciones que ya no se resisten | 3 · 15 · 50 |
| `clasicos-variado` | De todo un poco | tipos de operación distintos con 5 aciertos o más | 3 · 5 · 8 |

Premios de cada nivel: 1 → 20-60 monedas · 2 → 150-200 y 1-2 gemas · 3 → 400-500 y 4-6 gemas, como los de crucigramas. `clasicos-tablas`: en 1.º y en 6.º, «Lo de mi curso» casi no trae casillas sueltas; se consigue **eligiendo tablas** al crear la sala, y lo dice su texto. Con todas elegidas salen 44 casillas distintas (contado en 6.º; 10 × 10 no sale): por eso el oro está en 40.

**Misiones**: ninguna nueva. Una misión de aquí no se puede cumplir sin que haya alguien más, y la misión del día no puede depender de eso.
Sin trofeos de liga ni clasificación semanal: la suerte manda (quien juega bien gana el 27 % entre cuatro; lo justo es 25).

### 9.4 Coleccionables, sin ninguna ventaja
**Reversos**: el dorso de tus cartas. En la mesa el mazo lleva el de quien manda; el tuyo se ve en tu sitio, junto a tu cara (`people[].back`). Lista `BACKS` en `premios.js`. No son un tipo nuevo del catálogo (tocaría tienda, cofres y la tabla de cuentas): **se tienen o no según los logros**, sin tabla. El elegido va en `settings.classicsBack` (`SETTINGS_SCHEMA`, por defecto `galaxia`); si no se tiene, se enseña `galaxia`.

| id | Nombre | Cómo |
|---|---|---|
| `galaxia` | Galaxia | de salida: nuestro logotipo |
| `rayas` | Caramelo | `clasicos-primera` |
| `confeti` | Confeti | `clasicos-partidas`, bronce |
| `cometa` | Cometa | `clasicos-ganar`, plata |
| `lince` | Ojo de lince | `clasicos-pillar`, plata |
| `mascaras` | Farol | `clasicos-farol`, bronce |
| `arcoiris` | Arcoíris | `clasicos-comodin`, bronce |
| `pizarra` | Pizarra | `clasicos-calculo`, plata |
| `cuadricula` | Tabla entera | `clasicos-tablas`, oro |
| `dorado` | Dorado | `clasicos-partidas`, oro |

**Marcos** (catálogo, `obtain: achievement`): `cuatro-colores` «Cuatro colores» con `clasicos-ganar`; `cuentas` «Cuentas claras» con `clasicos-calculo`. **Títulos**: `lince` «Vista de lince» con `clasicos-pillar`; `sin-borron` «Ni un borrón» con `clasicos-sin-fallo`; `buena-mesa` «El alma de la mesa» con `clasicos-mesa-llena`. (El catálogo los da al conseguir el **primer** nivel.) Los acabados «Lisa» y «Noche» de la baraja quedan para la segunda versión.
Quien se quede con un marco nuevo puesto y se vuelva a la versión anterior tiene que verse bien: test en §17.4.

## 10. Pantallas

Aspecto de referencia: `C/maquetas/` y `C/capturas/`. Tamaños que tienen que ir bien: 360 × 640, 390 × 844, 844 × 390, 820 × 1180 y 1366 × 768.
En las pantallas, lo que tiene código es la **sala** y el sitio donde se juega, la **mesa**.

### 10.1 La baraja (`art/clasicos/cartas.js`)
Acabado «Clásica»: marco blanco, cifra grande en el centro, pequeña en las esquinas, comodines negros con los cuatro colores. Lienzo 200 × 300. `cartaEl({ color, sign, op }, { title })`, `reversoEl(back)`, `formaEl(color)`, `ruedaEl()`.

| | Rojo | Amarillo | Verde | Azul |
|---|---|---|---|---|
| Tono | `#E22B33` | `#FFC41F` | `#1FA24D` | `#1F66E5` |
| Forma | triángulo | círculo | cuadrado | rombo |

La forma va en la esquina, grande y suave detrás del número, en la chapa del color y en los botones de elegir. El 6 y el 9 llevan raya debajo.
**La operación** va en una banda blanca con tinta oscura, igual en los cuatro colores; el número de la carta (`mark`) se pinta con la versión oscura de su color (`tinta`), porque el amarillo sobre blanco no se lee. Letra sobre 200 de ancho: 5 signos, 62 · 6, 55 · 7, 47 · 8, 42 · 9 o más, en **dos líneas** (`partir`). En la mano se usa `short`; al calcular, `text` entera.
Con 12 cartas a 360 px una operación larga baja de 13 px: por eso **mantener pulsada una carta (o el foco del teclado) la enseña entera y grande** encima de la mano, y al echarla se ve a 37 px o más.

### 10.2 El menú, `/clasicos` (`11-`, `12-`)
Arriba, en el móvil, «Cambiar de juego» (§2.6). La Última Carta en grande con «Jugar» y «Partida rápida», y el Ajedrez, que lleva a su menú; debajo, «Tengo un código». Al lado, amigos conectados con «Invitar» (pregunta a cuál, crea la sala normal y le invita) y mis números. Abajo, **«Más juegos de siempre»** («Dibuja y adivina», «Letras cruzadas», Parchís y Dominó), con «Próximamente»: son dibujos, no botones, cuatro en fila o dos y dos. Los dos primeros son juegos propios: ni el nombre, ni el tablero, ni las fichas de los que hay en las tiendas. Con partida a medias, su banda va lo primero.

### 10.3 Crear y espera (`13-`, `14-`, `15-`)
Crear: dos tarjetas grandes, Normal y Con cálculo; con cálculo, las operaciones; luego duración, cartas y ritmo; plegado, «Como en mi casa». «¡Crear sala!» y, al lado, «Invitar a un amigo» (§7), pegados abajo, también con letra grande. Se recuerda lo último elegido en ese aparato.
Espera: «Invitar a un amigo» en grande y el código enorme, a la vista sin bajar también al cerrar «Cómo se juega» la primera vez; copiar código y enlace, quién juega con su guía (un sitio libre es un botón que invita; con teclado y lector, solo el primero), resumen de las opciones, gestos y «¡Repartir!» (encendido con dos). Con cálculo, «Mi nivel: 3.º» con dos flechas, solo mío. Junto a «¡Repartir!», para quien manda, el consejo de las 5 cartas (§3.8). «Cambiar» y «Sacar», solo para quien manda.

En un portátil con la barra del navegador puesta (desde 64rem de ancho y hasta 47rem de alto), la espera va en tres columnas: el código, la partida con «Mi nivel» y quién juega. Crear, la cola y el final se recogen, y el tutorial va a lo ancho. Lo vigila `tests/unit/portatil-viaje.test.js`.

### 10.4 La mesa (`20-` a `44-`)
`mountTable(el, { act, emote, sfx, settings }) → { update(room), destroy() }`. La colocación se **calcula** con el ancho, el alto, cuánta gente hay y cuántas cartas se tienen. Tres formas: tumbada (alto < 520 y más ancha que alta), ancha (≥ 1000) y vertical (lo demás). La mesa no se desplaza en ningún tamaño.

- **Centro**: mazo y montón. Se roba tocando el mazo; cuando no hay otra cosa que hacer, brilla. La mesa cambia de color con el color que manda, y debajo del montón lo dice una chapa con su forma y su nombre.
- **Sentido**: flechas quietas alrededor de las pilas y una luz que da la vuelta.
- **Sitios**: en el sentido de las agujas, yo abajo; «el siguiente» de salida es el de mi izquierda. Cada uno: dorsos (hasta 7), cara, nombre y **cuántas le quedan**.
  En la mesa ancha, la placa llega a 2,8 veces la cara para que quepa el nombre. Con más de cinco personas, si mi mano va en dos filas, el arco se abre a 250 grados. A la derecha, el de más arriba va delante (`--z`, en `sitios.js`), para que se vea el nombre de todos.
- **Con teclado**, al echar una carta el foco pasa a la de al lado.
- **A quién le toca** se ve sin leer y sin distinguir colores: por tamaño, sitio y forma.
  - **Le toca a otra persona**: su cara crece, con el aro que se gasta alrededor, y su placa lleva la etiqueta «Le toca»: encima del nombre o, si hay ancho, en el mismo renglón, para no llegar a las pilas. Lo que sube la cara, lo que baja la placa y su ancho salen de `layout()` (`seats[i].turn`): nada se sale de la pantalla ni pisa pilas, chapas ni franja. Un **haz** va del centro de la mesa a su sitio, con una punta de flecha (`beamTo()`); si no hay sitio para la punta, no se pinta. Los demás sitios, más apagados. En la franja de abajo, junto a «Le toca a Leo», **la cara de Leo**; la mía va en pequeño, al lado de mis cartas (con «¿Y tú?», dentro de ese botón), y sobre ellas hay un velo. Las que se pueden dejar elegidas llevan medio, y la elegida, ninguno.
  - **Me toca a mí**: «¡Te toca!» grande durante 1,8 s. En tableta y ordenador, en la mesa, entre las pilas y mi franja; en un móvil (o si ahí no llega a 30 px) lo dice **la franja**, a su tamaño, y luego deja paso a la instrucción. Nunca tapa nada ni recoge toques. La franja entera se enciende, con la barra del tiempo, sale luz de detrás de mi mano y el haz apunta hacia mí. El cartel de lo que ha pasado («+2 para Leo») va en la mesa: en un móvil, a la vez; en los demás, primero ese y luego el mío, y si ya dice «Te toca» basta con él. Se quita al jugar, y no se gasta sin verse: si pasa algo suelto («Vega: ¡Última!») vuelve a salir detrás, y con un panel delante o la página escondida espera a que se pueda ver. También sale al volver de un corte en otro turno mío. Con dos personas, tras un Salta o un Cambio: «¡Otra vez tú!».
  - **En cuanto juego** deja de tocarme: lo que quedara por moverse de antes se corta (`soon()`, en `animar.js`), y la mesa cambia en cuanto cae mi carta.
  - **Voy después**: la franja lo dice en una chapa clara, «Después vas tú». Con dos personas no se pone: es siempre así.
  - **El dorado es solo para «ahora»**: la placa y el aro de quien juega, mi franja y mi aviso. Lo de «luego» («¿Y tú?», su panel, «Elegida» mientras espero) va en blanco o lavanda; «¡Te pillé!», en morado; «Echarla», en verde; «¡Última!», en rojo, y el cartel del amarillo, oscuro con la letra amarilla.
  - **En el cálculo**, le toca a quien calcula; en la duda del +4, a quien decide. En pausa y entre rondas, a nadie: ni haz, ni etiqueta, ni velo sobre los demás. Mirando es igual, sin mi cara. Mientras descanso, la franja habla de mí: sin la cara de nadie más.
- **Mi mano**: por color y, dentro, por número; especiales al final y comodines a la derecha. Normal: abanico si asoman 44 px de cada carta (38 tumbada); si no, 2 o 3 filas. Con cálculo, **nunca se pisan**: 1 a 3 filas.
- **Muchas cartas**: si con tres filas cada carta bajaría de 44 px de ancho (hacia las 20), las tres filas se deslizan de lado juntas, con flechas de 44 px a los lados, las que valen primero y «21 cartas» a la vista.
- **Un toque echa la carta.** Las que no valen se ven apagadas pero se leen; tocadas, tiemblan un poco y dicen por qué.

| Estado | Captura | Qué se ve |
|---|---|---|
| Mi turno | `20-` | «¡Te toca!» un momento (en un móvil, en la franja); la franja encendida; las que valen suben y brillan; «Echa rojo o un 5» |
| Turno ajeno | `21-` | su sitio destacado, con «Le toca» y, si cabe, el haz; su cara en la franja; mi mano, con un velo |
| Elegida por adelantado | `36-` | sube con la chapa «Elegida»; se cambia tocando otra |
| Elegir color | `30-` | cuatro botones con forma, nombre y «Tienes 2». Con un +4 de farol, el aviso de §3.4 |
| **¿Te crees el +4?** | `38-` | la carta, el color de antes, y «Me lo creo» / «¡No me lo creo!» **con dibujo**: «4 cartas → mi cara»; una lupa con «4 → Hugo» y «6 → mi cara». Los demás: «Leo se lo piensa…» |
| No tengo | `31-` | la franja encendida, mano apagada y mazo brillando |
| Robada que vale | `32-` | «Echarla», en verde · «Me la quedo» |
| Me quedan dos | `33-` | botón rojo grande «¡Última!» |
| Cambio de sentido · +2 | `34-` `35-` | cartel corto y flechas; cartas que vuelan y «Pierde turno» |
| Pillar | `37-` | «¡Te pillé!» encima de la placa de quien tiene una y no lleva la etiqueta; si es quien juega, a un lado o debajo, sin tapar «Le toca» |
| **A solas** | `39-` | «Leo no está. ¿Le esperas?», con la mesa en pausa |
| Calcular | `40-` | operación, casilla, teclado y barra de tiempo |
| Calcular la penúltima | `43-` `44-` | lo mismo, con «¡Última!» dentro del panel; al acertar, se quita el teclado y el botón **sigue** |
| Fallo | `41-` | la solución en grande, lo que se ha puesto, el truco y «Robas 2 cartas». Se queda hasta «Seguir» o mi turno |
| Calcula otra persona | `42-` | la carta sin operación, «Vega hace el cálculo…», y **la mía** con «¿Y tú?» |

Capas, de abajo arriba: mesa → haz → flechas → sitios → pilas → mano → cartel → panel → cartas que vuelan. El cartel sale debajo de las pilas, nunca encima.
**Teclado de números** (`teclado.js`): vertical, abajo, tapando la mano y no la mesa; ancho, panel en el centro; tumbado, operación a la izquierda y teclado a la derecha. Lo usan calcular, «¿Y tú?» y Repasar.

### 10.5 El final (`50-`, `51-`, `52-`)
Un solo pedestal con corona para quien gana (o para quienes empatan); los demás alrededor con «4 cartas», y quien se fue a mitad, al final con «Se ha ido». En partidas a puntos, su tabla de puntos por rondas. Al lado, el premio y:
- con cálculo, «Tus cálculos» (solo los míos), una o dos cosas buenas («Tu mejor racha: 5 seguidas», «Has domado 7 × 8») y «Repasar las 2 difíciles». En el móvil queda abajo, así que arriba, bajo el título, va una línea fija: «2 se te han resistido · Repasar»;
- en la normal, tres momentos **siempre buenos**, propios o de la mesa: «Has echado 11 cartas», «Hubo 5 cambios de sentido», «Has cazado un farol».

Si sube de nivel o consigue un logro, después sale «¡Y además…!», con el contador de arriba en lo que tenía justo antes. «¡Otra!» y «Salir», pegados abajo. Entre rondas, lo mismo en pequeño y 12 segundos.

### 10.6 Partidas, `/clasicos/mias`
Mis números, las 20 últimas (sin rojos ni porcentajes; de las que son a puntos, los puntos y no las cartas de la última ronda), «Las que se me resisten» con su truco y «Repasar», y **Mis reversos**: los que tengo, el puesto, y los que faltan con cómo se consiguen.

### 10.7 Movimiento y sonido
| Momento | Tiempo |
|---|---|
| Repartir | 88 ms entre cartas, 330 cada una; 3 s como mucho |
| Echar | mía 170 + 420; ajena 520, girándose |
| Robar | 380 cada una |
| Cambio de color de la mesa | 600 |
| Cambio de sentido | 700 |
| Bien | 1300 |

- **La mesa se pinta ya con el estado nuevo**; lo que vuela es una copia en una capa aparte. Si se pierde un fotograma o se cambia de pestaña, la mesa está bien.
- **Cada carta se crea una vez y se recoloca.** Prohibido copiar el repintado entero de la maqueta: medido con el procesador frenado cuatro veces, 33-50 ms por fotograma y tirones de hasta 417. Los dorsos, como imagen guardada una vez por reverso (con `<use>`, cada copia clonaba unas 200 piezas). Solo se animan `transform` y `opacity`.
- Una instantánea que llega mientras algo vuela se pone en cola de una: si llega otra, la anterior se pinta sin animar. En cuanto juego, la espera se acorta a lo que tarda en caer mi carta.
- Nada que se reutilice se deja escondido con `fill: both`: las salidas se hacen con una clase que se quita (lección de El Gran Viaje).
- Sonidos (`audio/clasicos.js`, sintetizados como los demás): roce al repartir y robar, golpe suave al caer, uno por especial, campana en «¡Última!» y «¡Última vuelta!». Fallar no suena mal. Respetan los ajustes de siempre.
- Una jugada que llega tarde de verdad (`stale`): la carta vuelve a la mano en 200 ms, sin cartel ni sonido.
- La guía de cada cual: contenta en mi turno, piensa mientras alguien calcula, se sorprende con +2 y +4, celebra al ganar. Su bocadillo dura 2,6 s y se calla mientras hay cartel; el de empezar mi turno («¡A por una carta!») sale al quitarse «¡Te toca!».
- Los rótulos («Clásicos», «La Última Carta») llevan los anchos de letra en una tabla, para no depender de que la fuente haya cargado.

## 11. Accesibilidad

- **Color**: nunca solo. Forma en cada carta, chapa con forma y nombre («Rojo»), botones con forma. Prueba: toda la partida se entiende en blanco y negro.
- **Teclado**: la mano es un grupo con foco que se mueve (← → entre cartas, ↑ ↓ entre filas, Inicio y Fin); Intro echa; **R** roba; **U** «¡Última!»; **P** «¡Te pillé!» (si hay varias, abre la lista); Esc cierra un panel que se pueda cerrar. Calcular: cifras, Retroceso e Intro. Todo lo que se hace con el dedo se hace así. Las letras no actúan si se está escribiendo.
- **Lector de pantalla**: un solo aviso en voz cada vez (`aria-live="polite"`), y lo mío con `assertive`: «Te toca. En la mesa, 5 rojo. Puedes echar 3». Nada se dice dos veces: tras cazar un farol, el robo y que me toca van una sola vez, y el «¡Te toca!» grande no se lee. Cada carta: «7 rojo, operación 7 por 8, vale» o «…, no vale: tiene que ser de color rojo o tener un 5». Los signos se dicen con palabras («por», «entre», «la mitad de»). Los sitios: «Leo, 5 cartas, descansando». El dibujo de la mesa, escondido al lector.
- **Foco**: al abrir un panel va a él y se queda dentro; al cerrarse vuelve a la mano. Nunca se pierde al llegar una instantánea.
- **Letra grande y dislexia**: con sus ajustes, a 360 px, nada se corta ni se sale; si no cabe, las cartas pasan a más filas antes que achicar la letra. **Contraste alto**: borde de 3 px en las que valen, y no solo brillo.
- **Menos movimiento**: no vuela nada; lo que cambia se funde o cambia de golpe. La partida llega al final igual.
- **Dianas** de 44 px (también «Sacar», que en la maqueta se ve de 32) y letra mínima de 13 px, salvo la operación pequeña de la mano, que tiene su versión grande.
- **Tiempo**: «Con calma» dobla los tiempos y es de toda la mesa; nada urgente depende de un sonido.
- **Leer en voz alta**: con el ajuste `voice` se lee la operación propia al echarla, «Te toca: rojo o un 5», la pregunta del +4 con sus dos respuestas y el truco tras un fallo. También en la partida normal.

## 12. Textos

Cortos, de tú y sin dar por hecho niño o niña. Los de siempre se reutilizan.

| Momento | Texto |
|---|---|
| Portal · menú | «La Última Carta y ajedrez, con tus amigos» · «Echa una del mismo color o del mismo número. ¡Quien se quede sin cartas, gana!» |
| Menú | Cambiar de juego · Jugar · Partida rápida · Tengo un código · 2 a 8 personas · Unos 5 min · Cómo se juega · Amigos conectados · Invitar · Tus partidas · ganadas · cálculos bien · seguidos · Más juegos de siempre · Dibuja y adivina · Letras cruzadas · Parchís · Dominó · Próximamente |
| Volver | «Juegos clásicos» · «¡Tu partida sigue en marcha! Te guardamos el sitio y las cartas.» — Volver |
| Crear | Normal — El juego de siempre · Con cálculo — Cada número trae una operación. Si fallas, robas 2. · ¿Qué operaciones? · Lo de mi curso — A cada cual, lo de su nivel · Sumas · Restas · Tablas · Divisiones · Mitades y dobles · Retos · ¿Qué tablas? |
| Crear | Cuánto dura: Una ronda · Tres, a puntos · Hasta 500, la larga · Cartas 7 · 5 · Ritmo: Normal · Con calma · Se puede mirar · De 2 a 8 · Lo mejor, de 3 a 5 (con cálculo: De 2 a 6 · Lo mejor, de 2 a 4) · Con 5 cartas, unos 8 min. · ¡Crear sala! · Invitar a un amigo |
| Como en mi casa | Cuatro reglas, todas apagadas · Acumular los +2 — Contestas con otro +2 y roba el siguiente · Robar hasta que puedas — Cinco como mucho · El 7 y el 0 cambian manos — Con un 7, con quien quieras. Con un 0, giran todas · El +4, cuando quieras — Vale siempre y no se duda |
| Invitar | Invitar a un amigo · Conectado · Jugando · No está · Invitar → Enviada · ¡Está aquí! · «¿No está? Dile el código:» · Ahora no están · «Ahora no hay ningún amigo conectado. Diles el código y entran.» · «Aún no tienes amigos aquí. Diles el código y entran.» · «O búscalos para tenerlos en tu lista. Tu sala te espera abierta.» — Buscar amigos · «Tu sala sigue abierta. El código es KM7RT» — Volver · «¡Ya hay alguien en tu sala!» |
| Espera | Invitar a un amigo · Código de la sala · Copiar código · Copiar enlace · «En otro aparato: «Tengo un código» y estas letras.» · Quién juega · Manda en la sala · ¡Ya está aquí! · Libre · Cambiar · Reglas de siempre · Mi nivel: 3.º — Solo lo ves tú · «Sois 4: con 5 cartas, unos 8 min.» — Cambiar a 5 · ¡Cuando queráis! · ¡Repartir! |
| Mi turno | «¡Te toca!» · «¡Otra vez tú!» · «Echa rojo o un 5» · «No tienes ninguna: toca el mazo» (en voz alta, «… y roba una») |
| Turno ajeno | «Le toca a Leo» · «Le toca» (en su sitio) · «Después vas tú» · «Después vas tú: elige ya la tuya» · «Leo elige color…» · «Leo hace el cálculo…» · «Leo se lo piensa…» · «Elegida» |
| Robada que vale | «¡Esta vale!» — Echarla · Me la quedo |
| Color | «¿Qué color pones?» · Tienes 2 · No tienes · «¡Ahora, azul!» · «Tienes rojo: si no se lo cree, robas tú 4» |
| El +4 | «¿Te crees el +4 de Hugo?» · «Solo vale si no tenía ninguna carta de color rojo.» · Me lo creo — Robas 4 y pierdes el turno · ¡No me lo creo! — Si tenía, roba 4 Hugo. Si no, robas 6 |
| Resuelta la duda | «¡Era un farol! Hugo roba 4. Te toca» · «No era un farol: robas 6» · a los demás: «¡Leo ha cazado un farol!» · «Hugo decía la verdad: Leo roba 6» |
| Especiales | «Te han saltado» · «Robas 2 y pierdes el turno» · «+2 para Leo» · «Pierde turno» · «¡Cambio de sentido!» |
| Una carta | «Te quedan 2: echa una y dilo» · «Te queda una: ¡dilo!» · ¡Última! · ¡Te pillé! · «Te han pillado: robas 2. ¡La próxima avisas!» · «¡Le has pillado!» · «Por poco» |
| Calcular | «¡A calcular!» · ¡Listo! · Borrar · «¡Bien! 7 × 8 = 56» |
| Fallo | «Era 56» · «Has puesto 54» · «Se ha acabado el tiempo. Era 56» · «Un truco: …» · «Robas 2 cartas. La que has echado se queda en la mesa.» · Seguir · si era la última: «Era 56. Robas 2 y sigues: aún puedes» |
| Los demás | «Leo roba 2» · «Vega hace el cálculo…» · «Esta es para ti» · ¿Y tú? · «¡Bien pensado!» |
| A solas | «Leo no está. ¿Le esperas?» · «La mesa está en pausa. No se pierde nada.» · Esperar un poco más · Terminar aquí |
| Mesa | Repartiendo… · «Se acaba el mazo: a barajar» · Volviendo… · Descansando · «Toca para volver a jugar» · «¡Última vuelta! Gana quien tenga menos cartas» |
| Final | «¡Has ganado! ¡Te has quedado sin cartas!» · «Ha ganado Leo» · «Habéis ganado Leo y Nora» · «Te quedaban 4 cartas» · «Os habéis quedado a medias. No pasa nada» · Te llevas · Tus cálculos · 6 de 8 · Repasar las 2 difíciles · 2 se te han resistido · Tu mejor racha: 5 seguidas · Has domado 7 × 8 · Lo mejor de la partida · «Vais 2 a 2. ¿La del desempate?» · ¡Otra! · Salir |
| Cola | «Buscando gente…» · Me da igual · «Hay alguien esperando en la de cálculo. ¿Juegas con ellos?» · «Ahora mismo no hay nadie más» — Crear sala e invitar |
| Errores | «Ahora mismo no cabe ni una mesa más. Prueba en un ratito.» · «Esa sala está llena. ¿Miras cómo juegan?» · «Hace falta otra persona para empezar.» · «Ese emote ahora no toca.» · «No puedes volver a entrar en esta sala.» · «La partida ya ha empezado y no se puede mirar.» · «Ya estás en otra mesa. Recarga la página para volver.» · «Elige desde un curso menos que el tuyo.» |

## 13. El profe

En Seguimiento, un apartado **«Cálculo mental»**, solo si hay datos y sin contar lo de antes de entrar en la clase:

| Dato | Para qué le sirve |
|---|---|
| Aciertos por tipo (`SKILLS`, once) y curso de la operación. Con menos de 5, «aún pocas» | saber qué repasar |
| **La tabla de multiplicar, casilla a casilla** (suma sus divisiones). El color sale de **las 8 últimas veces** de cada cual; el total de siempre, en pequeño | de un vistazo, qué casillas falla la clase **ahora**: si en junio ya se saben 7 × 8, se ve |
| Las cinco que más se resisten a la clase | cinco minutos de pizarra |
| Sin tiempo, aparte de equivocadas (sin contar los cortes de internet) | «no lo sabe» y «lo sabe, pero despacio» piden cosas distintas |
| Por alumno: su curso, el que ha elegido y el que le sale ahora («Curso 6.º · ha elegido 5.º · le salen de 5.º»), y las que se le resisten | distinguir a quien va por debajo de quien se ha puesto uno más fácil |

`GET /api/groups/:id/calc` → `{ skills: [{ id, name, answers, correct, timeouts }], facts: { '7x8': { answers, correct, recent, recentRight } }, hard: [{ text, result, people }], members: [{ id, name, answers, correct, grade, base, level }], days, from }`, con el detalle por curso dentro de cada tipo (`levels: [{ level, answers, correct, timeouts }]`); `…/calc/:userId` → lo mismo de una persona, con `resisted`. Los permisos y el intervalo de fechas del seguimiento que ya hay (`calc_facts` y las resistidas son de siempre: se dice).
Sin ordenar ni comparar alumnos: por orden alfabético. La casilla, con número además de color.
**Panel**: el interruptor `classics`, «Clásicos» — encendido: «La Última Carta, para jugar entre 2 y 8, en salas con código»; apagado: «No se pueden crear salas. Las partidas empezadas terminan.»

## 14. Seguridad y privacidad

| Intento | Qué ocurre |
|---|---|
| Echar una carta que no tienes, que no vale o fuera de turno | error, y la mesa no cambia |
| Repetir un mensaje o mandar dos cartas seguidas | mismo `rid`: el mismo resultado, sin volver a jugar. Otro: `stale` |
| Mirar los mensajes para ver cartas ajenas, el mazo, **operaciones ajenas**, resultados, niveles o si el +4 era un farol | no están. Test sobre **el texto que sale por el cable**, no sobre `view()`: partidas enteras buscando en cada mensaje lo que no toca |
| Bajarse el nivel para ganar | §4.4: un curso como mucho, y el profe lo ve |
| Deducir el farol por el tiempo o el tamaño de la respuesta | los dos casos mandan los mismos campos |
| «¡Te pillé!» sin parar | contesta `late` y gasta límite; no cuesta cartas a nadie |
| Un programa que resuelva la operación | no se puede impedir: está a la vista. Lo que se gana está topado |
| Mirar con otra cuenta para ayudar | quien mira no ve ninguna mano |
| Crear salas en bucle, o con todas las combinaciones de tablas | límites de §5.6; memoria acotada, con test (recorrer las 255 combinaciones: menos de 20 MB) |
| Dos cuentas que se dejan ganar, con una tercera parada | §9.1: solo cuentan quienes han jugado de verdad |

Sin chat libre: emoticonos y frases preparadas, silenciar a una persona (`tb_mute`: el servidor deja de mandarte sus gestos, también en otras salas, durante un día), y §4.8. Nombres: los apodos de la cuenta. Los ids que salen son de la mesa.
**Privacidad**, un párrafo en su página: qué se guarda (partidas y aciertos de cálculo), para qué, y que se borra con la cuenta. Las mesas se guardan solo mientras el servidor está apagado y no van en las copias. Nada sale fuera.

## 15. Pestañas antiguas y reinicios

- La conexión nueva lleva `?mesas=1` (`TABLES_CLIENT`, en `shared/clasicos/version.js`); el servidor lo deja en `conn.tables` (`gateway.js`, `capabilitiesOf`).
- A una conexión sin `tables`: ni invitaciones de mesa ni entrar en ninguna (`client_outdated`: «Hay una versión nueva del juego. Recarga la página»). Si está sentada en una mesa desde otra pestaña, `already_in_room` le llega **sin** `details` y con «Ya estás en otra mesa. Recarga la página para volver.»: la versión publicada no sabría adónde llevarla. `releaseOwn(key)` no sabe qué pestaña pregunta, así que se mira `gateway.connectionsOfKey(key)` y los `details` solo van si **todas** sus conexiones tienen `tables >= 1`.
- `VIEWS_VERSION` salió con `'12'` (la 11 es la publicada; la 12 junta los Clásicos, el torneo y los tipos nuevos del editor); el ajedrez, con `'13'`; «Dibuja y adivina», con `'15'`; los emotes, con `'19'`. La foto `tests/fixtures/vistas-version.json` se rehace **una** vez, al final.
- `tables-client.js` encadena `ws.hurry`, como `board-client.js`: sin eso pueden pasar 15 s entre intentos de reconexión, y un turno dura 20.
- Lo que una vista nueva carga con `import()` no puede pedir nombres nuevos a los módulos comunes que ya existen: los nuevos van en archivos nuevos.
- Un juego que se añada después sube `TABLES_CLIENT` a 2 y su adaptador dice `client: 2`: a una pestaña con 1 se le pide recargar solo para ese juego.
- Al arrancar, la app solo trae de más `version.js` y `clasicos-global.js` (6 KB sin comprimir, 2,5 comprimido). `calculo.js` **no se importa nunca en el cliente** (test).
- **Reinicio**: al apagar, cada mesa va a `classic_saved_tables` (`version: 1`) con lo que le quedaba a cada reloj. Al arrancar se recuperan antes de aceptar a nadie, y se borran en la misma transacción. Quedan en `paused`: siguen al volver todos, o a los 30 s con dos o más, y quien tenía el turno recupera al menos 10 s.
  Más de 15 min, versión desconocida o código repetido en otro hub: se pierde y se dice con cariño (`tb_left { reason: 'lost' }`), sin impedir arrancar. La cola se rehace al reconectar.
- **Vuelta a una versión sin mesas** con una partida abierta: si al reconectar el servidor contesta `unknown_type` a `tb_session_get`, o no contesta en 10 s, la pestaña la da por perdida (`lost`) en vez de quedarse en «Estamos actualizando el juego».

## 16. Reparto

Antes de tocar un archivo que ya existe se lee su cabecera: dice qué hace y qué documento manda.

### 16.1 Paso 0: una persona, antes que nadie, y corto
1. Copiar `cartas.js`, `calculo.js` y sus pruebas (§1). Las 50 pasan dentro del proyecto.
2. `shared/clasicos/online.js`: `CLASSIC_GAMES`, nombres de los mensajes, códigos de error con su frase, límites, tiempos de la mesa y `newRid()` (§5.5). `version.js`: `TABLES_CLIENT = 1` y nada más.
3. `shared/clasicos/opciones.js` (servidor y pantallas): `CARD_KINDS` (`{ id, name, example, from, below }`), `CARD_TABLES`, `PACES`, `defaultConfig()`, `mergeConfig(config, patch)`, `describe(config)` → las líneas de la espera, `levelsFor(grade)` (§4.4), `advice(config, personas)` (§3.8), `minutesOf`. Importa solo `cartas.js`. Test: sus tipos son los de `calculo.js`.
4. `shared/clasicos/premios.js`: `PRIZES` (§9.1), `BACKS` (§9.4), `backOwned(back, achievements)`.
5. `server/realtime/tables-lib/games/cards.js`: **solo** `view()` y `showEvent()` provisionales, los justos para sacar los ejemplos. Después el archivo es de B.
6. `public/dev/clasicos-ejemplos.js`: 33 `tb_room` de verdad, uno por situación: espera (sola, llena, con cálculo) · mi turno · turno ajeno · nada que echar · robada que vale · elegir color de salida · calcular yo · calcula otra persona, siendo la siguiente y sin serlo · fallo propio y ajeno · **me echan un +4** · se lo piensa otra persona · farol cazado · duda fallada · ventana de pillar · me pillan · descansa alguien · dos personas a la vez sin avisar · penúltima con cálculo · a solas · en pausa · entre rondas · última vuelta · final normal, de cálculo, a puntos y a medias · mirando · 2 personas · 8 con 20 cartas.
7. `tests/unit/clasicos-contrato.test.js`: compara las claves de los ejemplos con lo que manda el servidor. Si alguien cambia un campo, se ve.
8. En `constants.js`, `classics` en `switchableModes`; en `core/games.js` y `core/routes.js`, la entrada y las rutas de §2, con vistas vacías. Los modos nacen encendidos y hay un test que lo comprueba: no se toca. Para que no se vea hasta juntarlo todo, `notices.classics` valía `null` (un juego sin su aviso no sale en el portal); al juntarlo se encendió.
9. `tests/fixtures/juego-raya.js`: el juego de prueba de §17.2, sacado de `C/plan/motor/juegos.mjs`. Va **antes** que las cartas: es la prueba barata de que el ajedrez cabe.

### 16.2 Las cinco partes
| Parte | Archivos suyos | Cómo se prueba sola |
|---|---|---|
| **A · Mesas** (servidor) | `realtime/classics.js`; `tables-lib/{hub,engine,queue,invites,restart,views,timings,games}.js`; puentes con los otros hubs (§16.3); `tests/mesas-kit.js`; `tests/unit/clasicos-motor.test.js`; `tests/integration/clasicos-mesas*.test.js` | con el tres en raya de prueba (`tests/fixtures/juego-raya.js`): relojes `turn`, `bank` y `none`, salir y volver, a solas, nadie conectado, otro ordenador, revancha, mirar, cola, invitar, reinicio en cada fase, 120 mesas, un adaptador que lanza |
| **B · Cartas** (reglas) | `shared/clasicos/{cartas,calculo}.js`; `tables-lib/games/cards.js`; sus pruebas | sin servidor: miles de partidas con semilla, 108 cartas siempre, nada ajeno en ninguna vista, igual tras JSON |
| **C · Datos y profe** | `migrations/565_classics.js`; `services/classics.js`; `services/groupCalc.js` (lo del profe); `routes/classics.js`; `routes/groups.js` (cálculo); `services/{events,guides,achievements,stats,users,accountData,profile}.js`; `data/achievements.js`; `lib/dbCopy.js`; `shared/catalog.js` (marcos y títulos) y su dibujo en `art/avatars.js`; vistas `panel-profe.js`, `logros.js`, `mis-clases/profe-cuentas.js` y su enganche en `profe-seguimiento.js` y `profe-ficha.js` | llamando a `settle` y `noteCalc` con mesas inventadas |
| **D · Portal y espera** (cliente) | `views/clasicos.js`, `clasicos-crear.js`, `clasicos-cola.js`, `clasicos-mias.js`, `clasicos-sala.js` (armazón), `clasicos-sala/{espera,final}.js`; `online/{tables-client,clasicos-global}.js`; `art/clasicos/{rotulo,portada,reversos}.js`; `css/views/clasicos*.css` menos la mesa; portal, rutas, `unirse.js`, `views/inicio/comun.js` (puntos rojos), Perfil, Ayuda y Privacidad; `public/dev/clasicos.html` | con los ejemplos, sin servidor |
| **E · La mesa** (cliente) | `clasicos-sala/{mesa,colocar,turno,mano,paneles,teclado,ultima,animar,voz,tutorial,repasar}.js`; `art/clasicos/{cartas,mesa}.js`; `audio/clasicos.js`; `css/views/clasicos-mesa.css`; `public/dev/clasicos-mesa.html` | con los ejemplos y una «cinta» de 60 instantáneas seguidas que se reproduce como una partida |

**Lo que se dan unos a otros**
- C → A: `services.classics.settle({ gameId, game, variant, endedAt, durationMs, reason, winners, people: [{ userId, seat, acts, left, leftCards, points, calc, counts }], table: [{ userId, acts }] }) → Map(userId → { paid, rewards })`; `noteCalc`, `noteSide`, `trackOf(userId, grade)`, `saveTrack`, `againOf(userId)`, `backOf(userId)`. `gameId` es al azar, uno por partida (la revancha, otro), y se guarda con la mesa. `settle` se puede llamar con **una** persona cuando se va a mitad y con el resto al acabar: dos veces con la misma persona y el mismo `gameId` no paga dos veces.
- A → C: `services.tableRooms.releaseUser(userId)` (borrar cuenta), `.tableOf(userId)` (aviso de `/api/me`), `.closeWaiting()` (interruptor).
- B → A: el adaptador de §5.1. A → B: nada; B no importa nada del hub.
- D monta `clasicos-sala.js`, que decide qué enseñar por `room.phase`. E → D: `mountTable` (§10.4), `openTutorial(kind)`, `openReview(items)`, `cartaEl`, `reversoEl(back)`. Hasta que lleguen, D usa rectángulos con el mismo nombre.
- D → E: `tables-client.js`: `act(move) → Promise`, `emote`, `onRoom(fn)`. E prueba con uno de mentira.
- `reversoEl` lo exporta E desde `cartas.js`, con los dibujos de `art/clasicos/reversos.js`, que es de D.

### 16.3 Archivos que ya existen: una mano por archivo
| Archivo | Qué | Quién |
|---|---|---|
| `realtime/gateway.js` | `?mesas=1` → `conn.tables` | A |
| `realtime/lib/hub.js` | `newCode`, `releaseSeat`, `permissionChanged` (avisar a `tableRooms`) | A |
| `realtime/crosswords-lib/hub.js`, `board-lib/hub.js` | `newCode`, `releaseSeat`, `sitsElsewhere` | A |
| `realtime/{lib,crosswords-lib,board-lib}/restart.js` | código repetido al recuperar | A |
| `server/index.js` | `recover()` (el último) y `serving()` | A |
| `routes/online.js` | `?mesas=1` | A |
| `services/users.js` | `CLIENT_FLAGS`, `SETTINGS_SCHEMA` | C |
| `services/accountData.js`, `lib/dbCopy.js` | soltar la mesa, `OWNER_COLUMN`, `fullRoomTables` | C |
| `public/js/core/{games,routes,ws}.js`, `online/{global,room-path,guide-news,gifts}.js`, `views/unirse.js`, `views/inicio/comun.js`, `views/juegos.js`, `views/juegos/pendiente.js` | §2 | D |
| `shared/version.js`, foto de vistas, SPEC, API, CLIENT, CONTROL, AULA, GUIAS | al final | quien integra |

A cada hub se le añade **una** línea con `?.`, y sus pruebas de siempre pasan **sin cambiarlas**. Si alguien necesita tocar un archivo que no es suyo, lo pide a su dueño.

### 16.4 Orden y cierre
Paso 0 → A, B, C, D y E a la vez → juntar así:
1. A + B: partida entera por WebSocket con cuatro robots. 2. + C: premios y Seguimiento. 3. + D y E contra el servidor de verdad.
4. Cuatro navegadores: normal, cálculo, +4 con duda, irse, volver, reinicio a mitad; 360 px, letra grande, contraste, menos movimiento, solo teclado.
5. Base publicada: ida y vuelta de versión. 6. Todas las pruebas del proyecto. 7. Foto de vistas y documentos. 8. **Capturas al dueño y su permiso** antes de publicar.

## 17. Pruebas exigidas

### 17.1 Reglas y cálculo (B; 50 ya hechas)
Las que hay, y además del adaptador: 2000 partidas con semilla y todas las opciones hasta el final · 108 cartas siempre · ninguna función modifica lo que recibe · `save`/`load` en cada paso da la misma partida · en **ninguna** vista ni evento ajeno salen cartas, operación, resultado, nivel, `guilty` ni lo escrito · cada número en una mano tiene su operación y ninguna especial la tiene · tras cambiar manos, operaciones nuevas · fallar con la última: +2 y se sigue · la duda: farol, verdad, tiempo, irse quien lo echó y quien decide, última carta, última vuelta, acumulando y cuando quieras.

### 17.2 Mesas (A)
Cada punto de §5.1, 5.2, 5.4 y 5.5 · el juego de prueba con reloj por persona y suma, rendirse, ofrecer tablas y colores cambiados en la revancha: **si el ajedrez no cabe, se nota aquí** · doble toque; `rid` repetido; recargar y jugar con el contador a 1; `stale` · **1000 partidas con semilla mezclando al azar** jugada, «¡Última!», «¡Te pillé!», descanso, caída, vuelta, irse y guardar: siempre 108 cartas, ninguna jugada legal perdida por algo que ha hecho otra persona y toda ventana acabada en aviso, cobro o caducidad · cortesía de 1,2 s, con el turno que vuelve antes; dos sin avisar a la vez; dos que pillan; llegar tarde · a solas: 45 s, terminar, volver, 3 min · nadie conectado · quien manda se cae en la espera; quien se cae en la espera · expulsar y volver · adulto que apaga el juego en línea a mitad · reinicio en `lobby`, `play`, `solve`, `doubt`, ventana abierta, a solas, entre rondas y `finished` · código único entre los cuatro hubs · una sala a la vez entre los cuatro, con pestaña antigua y sin ella · permisos, interruptor a mitad · cola con 2, 3, 4 y 5, y con gustos distintos · 120 mesas y la 121 · memoria estable tras 1000 mesas creadas y cerradas · un `tb_room` jugando y uno final, dentro de sus topes. El prototipo (§1) ya pasa una parte: se copian sus 15 pruebas.

### 17.3 Datos (C)
Pagar dos veces (también con un corte entre medias), topes de 5 victorias, 20 operaciones y 1500 monedas, mesas de dos y de dos con alguien parado, partida corta, irse, quedarse solo · `calc_*` tras una partida simulada · repasar no suma en el profe · exportar no da datos del rival · borrar la cuenta a mitad · copias sin mesas · seguimiento solo para el profe de la clase y desde que entró · cada logro, reverso, marco y título se puede conseguir.

### 17.4 Pantallas y versiones (D, E, quien integra)
Contrato con los ejemplos · los 33, en los cinco tamaños, sin desbordes, con dianas de 44 y letra de 13 · partida entera **solo con teclado** · lector: nombre de cada carta y un aviso por turno · «menos movimiento» y letra grande hasta el final · la cinta de 60 con el procesador frenado ×4: mediana por debajo de 20 ms por fotograma y ningún tirón de más de 100 · `calculo.js` no llega al navegador · ningún texto, archivo ni ruta con el nombre comercial · una pestaña de la versión anterior: portal, invitación, código · base publicada → 565 → código anterior (con un marco nuevo puesto) → nuevo. Volver e invitar (§2.6 y §7), con dos cuentas en dos navegadores: `tests/integration/clasicos-volver-navegador.test.js`.

### 17.5 Se da por hecho cuando
Cuatro personas, cada una en su aparato, entran con un código, juegan una normal y una con cálculo, usan el +4, pillan a alguien, a una se le va internet y vuelve, dan a «¡Otra!», y nadie ha tenido que preguntar qué hacer.

## 18. Segunda versión
1. **El profe reparte la clase en mesas de 4** (hecho en «Dibuja y adivina», docs/DIBUJA.md §8; falta en las cartas) con un botón, lo ve todo en su pantalla y puede parar o acabar (`byTeacher` y `reserved` ya están). `POST /api/groups/:id/tables`; 25 alumnos: 4+4+4+4+3+3+3.
2. **Que el profe elija el nivel de cálculo de cada cual**, y que quede fijo.
3. Ajedrez (§19). 4. Acabados «Lisa» y «Noche» de la baraja, y tapetes. 5. Por parejas, de cuatro. 6. Descargar el cálculo de la clase. 7. Deberes de cálculo («20 operaciones de la tabla del 7»). 8. Solo, contra la máquina, para practicar sin nadie. 9. Mandar a un amigo «las que se me resisten». 10. Al bajar de peldaño, hacer más fácil una de las cartas viejas de la mano: hay que medirlo antes, porque cambia una carta que ya se estaba pensando.

## 19. Los siguientes clásicos
Cada uno, **igual que el de verdad**, y al lado, si tiene sentido, su versión para aprender. Todos caben en §5.

| Juego | Qué usa de la base | Lo que tendría de educativo |
|---|---|---|
| **Ajedrez** (hecho) | 2 asientos, reloj por persona o sin él, todo a la vista, rendirse y tablas, colores cambiados, gente mirando. Reglas completas: enroque, al paso, coronación, y tablas por ahogado, triple repetición, 50 jugadas y material insuficiente | pensar antes de mover; «mate en uno», «¿qué pieza está en peligro?», coordenadas (e4) |
| **Parchís** | 2-4, dado en el servidor, tirar y mover | contar y sumar saltos; con cálculo: la ficha avanza si resuelves la suma del dado |
| **Oca** | 2-6, dado | para 1.º: contar, números hasta el 63; casillas con pregunta |
| **Dominó** | 2-4, fichas escondidas como las cartas | equivalencias: fracciones y dibujos, operación y resultado, palabra y traducción |
| **Damas** | 2, reloj | plan y consecuencia; diagonales |
| **Cuatro en raya** | 2, turno corto | anticipar; con cálculo: la columna se gana con una operación |

## 20. Lo que no se sabe todavía
- Nada de esto lo han jugado niños. Cuánto piensan, fallan y se despistan son supuestos del simulador; los minutos sirven para comparar opciones.
- La dificultad de cada curso (§4.3) es criterio nuestro: conviene que la mire el dueño. Se cambia en un solo sitio.
- Con cálculo van 7 cartas, como en la clásica. Para clase, y desde 4 personas, se aconsejan 5: entre cuatro, unos 8 minutos en vez de 13, y 11 de cada 100 rondas que acaban por tiempo en vez de 20.
- Los nombres no se han buscado en registros de marcas.
- Móviles de verdad, Safari y Firefox: por probar.
- El límite de 400 conexiones por IP de la pasarela llega antes que el procesador si juega un colegio entero a la vez.

## Anexo A. Un ejemplo de cada peldaño, por carta y curso

Fácil · normal · la que cuesta, tal como sale en la carta. Sacado de `calculo.js`.

**1.º** — «Lo de mi curso»: 5 de cada 10 sumas, 4 de cada 10 restas, 1 de cada 10 dobles y mitades.

| Carta | Sumas | Restas | Dobles y mitades |
|---|---|---|---|
| **0** | 10 + 5 · 20 + 6 · 20 + 30 | 10 − 5 · 20 − 6 · 20 − 2 | doble 10 · mitad 10 · mitad 20 |
| **1** | 6 + 1 · 11 + 5 · 21 + 6 | 7 − 1 · 11 − 5 · 11 − 7 | doble 11 · mitad 12 · mitad 16 |
| **2** | 4 + 2 · 12 + 5 · 2 + 9 | 6 − 2 · 10 − 2 · 12 − 5 | doble 2 · mitad 12 · doble 12 |
| **3** | 3 + 4 · 13 + 5 · 8 + 3 | 7 − 3 · 13 − 3 · 13 − 5 | doble 3 · doble 13 |
| **4** | 4 + 3 · 14 + 4 · 4 + 8 | 7 − 4 · 14 − 4 · 14 − 5 | doble 4 · mitad 14 · doble 14 |
| **5** | 5 + 3 · 15 + 4 · 7 + 5 | 8 − 5 · 15 − 4 · 13 − 5 | doble 5 · doble 15 |
| **6** | 2 + 6 · 16 + 3 · 7 + 6 | 8 − 6 · 16 − 5 · 13 − 6 | doble 6 · mitad 16 |
| **7** | 7 + 2 · 17 + 3 · 7 + 6 | 9 − 7 · 17 − 5 · 14 − 7 | doble 7 |
| **8** | 1 + 8 · 18 + 2 · 5 + 8 | 9 − 8 · 18 − 6 · 14 − 8 | doble 8 · mitad 18 |
| **9** | 9 + 1 · 10 + 9 · 9 + 5 | 10 − 9 · 19 − 6 · 15 − 9 | doble 9 |

**2.º** — «Lo de mi curso»: 3 de cada 10 sumas, 3 de cada 10 restas, 2 de cada 10 tablas de multiplicar, 2 de cada 10 dobles y mitades.

| Carta | Sumas | Restas | Tablas de multiplicar | Dobles y mitades |
|---|---|---|---|---|
| **0** | 30 + 40 · 40 + 24 · 30 + 46 | 70 − 20 · 60 − 3 · 60 − 12 | 2 × 10 · 5 × 10 · 20 × 4 | doble 20 · doble 40 · mitad 100 |
| **1** | 41 + 6 · 41 + 9 · 31 + 31 | 51 − 10 · 71 − 40 · 51 − 6 | 2 × 11 · 5 × 11 · 3 × 11 | mitad 12 · doble 31 · mitad 14 |
| **2** | 42 + 6 · 42 + 8 · 32 + 31 | 52 − 10 · 82 − 30 · 52 − 7 | 2 × 10 · 2 × 5 · 3 × 2 | doble 2 · doble 22 · mitad 22 |
| **3** | 43 + 5 · 43 + 7 · 33 + 31 | 53 − 3 · 83 − 30 · 53 − 7 | 2 × 3 · 5 × 3 · 3 × 4 | doble 3 · doble 13 · doble 33 |
| **4** | 44 + 5 · 44 + 6 · 34 + 31 | 54 − 4 · 84 − 30 · 54 − 8 | 2 × 4 · 5 × 4 · 3 × 4 | mitad 4 · doble 24 · mitad 24 |
| **5** | 45 + 4 · 45 + 5 · 35 + 31 | 55 − 5 · 85 − 30 · 55 − 8 | 2 × 5 · 5 × 10 · 5 × 4 | doble 5 · doble 15 · doble 35 |
| **6** | 46 + 3 · 46 + 4 · 36 + 31 | 56 − 5 · 86 − 30 · 56 − 8 | 2 × 6 · 5 × 6 · 3 × 6 | mitad 6 · mitad 26 · mitad 16 |
| **7** | 47 + 10 · 47 + 3 · 37 + 31 | 57 − 6 · 87 − 30 · 57 − 9 | 2 × 7 · 5 × 7 · 3 × 7 | doble 7 · doble 17 · doble 37 |
| **8** | 48 + 10 · 48 + 3 · 38 + 31 | 58 − 6 · 88 − 30 · 58 − 9 | 2 × 8 · 5 × 8 · 3 × 8 | mitad 8 · mitad 28 · mitad 18 |
| **9** | 49 + 10 · 49 + 3 · 39 + 20 | 59 − 7 · 89 − 30 · 55 − 9 | 2 × 9 · 5 × 9 · 3 × 9 | doble 9 · doble 19 · doble 39 |

**3.º** — «Lo de mi curso»: 2 de cada 10 sumas, 2 de cada 10 restas, 4 de cada 10 tablas de multiplicar, 1 de cada 10 divisiones, 1 de cada 10 dobles y mitades.

| Carta | Sumas | Restas | Tablas de multiplicar | Divisiones | Dobles y mitades |
|---|---|---|---|---|---|
| **0** | 40 + 24 · 30 + 46 · 60 + 47 | 60 − 3 · 60 − 12 · 70 − 15 | 10 × 4 · 10 × 7 · 30 × 5 | 30 : 5 · 50 : 5 · 90 : 6 | doble 40 · mitad 100 · doble 70 |
| **1** | 41 + 9 · 31 + 38 · 41 + 19 | 51 − 6 · 61 − 29 · 71 − 36 | 11 × 4 · 11 × 6 · 11 × 8 | 14 : 2 · 16 : 2 · 16 : 8 | doble 31 · doble 17 · doble 19 |
| **2** | 42 + 8 · 32 + 41 · 32 + 39 | 52 − 7 · 72 − 12 · 72 − 36 | 4 × 2 · 2 × 6 · 2 × 8 | 10 : 2 · 6 : 2 · 14 : 2 | doble 22 · mitad 32 · mitad 52 |
| **3** | 43 + 7 · 33 + 41 · 33 + 38 | 53 − 7 · 73 − 21 · 73 − 36 | 4 × 3 · 3 × 6 · 3 × 8 | 15 : 3 · 9 : 3 · 21 : 3 | doble 13 · doble 43 · mitad 30 |
| **4** | 44 + 6 · 34 + 41 · 34 + 37 | 54 − 8 · 74 − 22 · 74 − 37 | 4 × 4 · 4 × 6 · 4 × 8 | 20 : 4 · 12 : 4 · 28 : 4 | doble 24 · mitad 34 · mitad 54 |
| **5** | 45 + 5 · 35 + 41 · 35 + 36 | 55 − 8 · 75 − 22 · 75 − 37 | 5 × 4 · 5 × 6 · 5 × 8 | 25 : 5 · 15 : 5 · 35 : 5 | doble 15 · doble 45 · mitad 50 |
| **6** | 46 + 4 · 36 + 41 · 36 + 34 | 56 − 8 · 76 − 22 · 76 − 37 | 6 × 4 · 5 × 6 · 6 × 8 | 30 : 6 · 18 : 6 · 42 : 6 | mitad 26 · mitad 36 · mitad 46 |
| **7** | 47 + 3 · 37 + 41 · 37 + 33 | 57 − 9 · 77 − 24 · 77 − 38 | 7 × 4 · 5 × 7 · 7 × 8 | 35 : 7 · 21 : 7 · 49 : 7 | doble 17 · doble 47 · mitad 70 |
| **8** | 48 + 3 · 38 + 41 · 38 + 32 | 58 − 9 · 78 − 25 · 78 − 29 | 8 × 4 · 5 × 8 · 7 × 8 | 40 : 8 · 24 : 8 · 56 : 8 | mitad 28 · mitad 38 · mitad 48 |
| **9** | 49 + 3 · 49 + 9 · 39 + 31 | 55 − 9 · 79 − 27 · 68 − 19 | 9 × 4 · 5 × 9 · 7 × 9 | 45 : 9 · 27 : 9 · 63 : 9 | doble 19 · doble 49 · mitad 90 |

**4.º** — «Lo de mi curso»: 1 de cada 10 sumas, 2 de cada 10 restas, 4 de cada 10 tablas de multiplicar, 2 de cada 10 divisiones, 1 de cada 10 dobles y mitades.

| Carta | Sumas | Restas | Tablas de multiplicar | Divisiones | Dobles y mitades |
|---|---|---|---|---|---|
| **0** | 30 + 46 · 60 + 47 · 120 + 28 | 60 − 12 · 70 − 15 · 100 − 46 | 5 × 10 · 30 × 5 · 30 × 30 | 40 : 10 · 240 : 6 · 80 : 5 | doble 70 · doble 90 · doble 120 |
| **1** | 31 + 41 · 41 + 19 · 61 + 99 | 61 − 29 · 71 − 36 · 120 − 41 | 5 × 11 · 6 × 11 · 12 × 4 | 15 : 5 · 16 : 8 · 150 : 6 | doble 17 · doble 19 · mitad 114 |
| **2** | 32 + 41 · 32 + 39 · 62 + 88 | 72 − 12 · 72 − 36 · 120 − 42 | 5 × 2 · 6 × 2 · 20 × 4 | 8 : 2 · 12 : 2 · 40 : 2 | mitad 22 · mitad 32 · doble 92 |
| **3** | 33 + 41 · 33 + 38 · 63 + 79 | 73 − 21 · 73 − 36 · 120 − 43 | 5 × 3 · 6 × 3 · 30 × 4 | 12 : 3 · 18 : 3 · 60 : 3 | doble 43 · mitad 30 · doble 93 |
| **4** | 34 + 41 · 34 + 37 · 64 + 79 | 74 − 22 · 74 − 37 · 120 − 44 | 5 × 4 · 6 × 4 · 40 × 4 | 16 : 4 · 24 : 4 · 80 : 4 | mitad 24 · mitad 34 · doble 94 |
| **5** | 35 + 41 · 35 + 36 · 65 + 78 | 75 − 22 · 75 − 37 · 120 − 45 | 5 × 5 · 6 × 5 · 50 × 4 | 20 : 5 · 30 : 5 · 100 : 5 | doble 45 · mitad 50 · doble 95 |
| **6** | 36 + 41 · 36 + 34 · 66 + 76 | 76 − 22 · 76 − 37 · 120 − 46 | 6 × 5 · 6 × 6 · 6 × 9 | 24 : 6 · 36 : 6 · 120 : 6 | mitad 26 · mitad 36 · doble 96 |
| **7** | 37 + 41 · 37 + 33 · 67 + 74 | 77 − 23 · 77 − 38 · 120 − 47 | 7 × 5 · 7 × 6 · 9 × 7 | 28 : 7 · 42 : 7 · 140 : 7 | doble 47 · mitad 70 · doble 97 |
| **8** | 38 + 41 · 38 + 32 · 68 + 73 | 78 − 24 · 78 − 29 · 120 − 48 | 8 × 5 · 8 × 6 · 9 × 8 | 32 : 8 · 48 : 8 · 160 : 8 | mitad 28 · mitad 38 · doble 98 |
| **9** | 49 + 9 · 39 + 31 · 69 + 71 | 79 − 27 · 68 − 19 · 120 − 49 | 9 × 5 · 9 × 6 · 9 × 9 | 36 : 9 · 54 : 9 · 180 : 9 | doble 49 · mitad 90 · doble 99 |

**5.º** — «Lo de mi curso»: 1 de cada 10 sumas, 2 de cada 10 restas, 3 de cada 10 tablas de multiplicar, 2 de cada 10 divisiones, 1 de cada 10 dobles y mitades, 1 de cada 10 retos.

| Carta | Sumas | Restas | Tablas de multiplicar | Divisiones | Dobles y mitades | Retos |
|---|---|---|---|---|---|---|
| **0** | 60 + 47 · 50 + 170 · 280 + 250 | 100 − 46 · 500 − 85 · 700 − 260 | 30 × 5 · 60 × 8 · 30 × 80 | 240 : 6 · 80 : 5 · 90 : 6 | doble 90 · doble 120 · mitad 350 | 4 × 3 + 10 · 10 + 4 × 3 · 50 % de 30 |
| **1** | 41 + 19 · 61 + 99 · 210 + 270 | 71 − 35 · 120 − 41 · 200 − 71 | 6 × 11 · 12 × 4 · 21 × 6 | 16 : 8 · 150 : 6 · 135 : 9 | mitad 114 · mitad 150 · mitad 310 | 4 × 3 + 11 · 11 + 4 × 3 · ¼ de 12 |
| **2** | 32 + 39 · 62 + 88 · 220 + 270 | 72 − 36 · 120 − 42 · 200 − 72 | 6 × 2 · 20 × 6 · 22 × 3 | 12 : 2 · 100 : 2 · 26 : 2 | mitad 32 · doble 92 · mitad 120 | 4 × 3 + 2 · 2 + 4 × 3 · (2 + 4) × 3 |
| **3** | 33 + 38 · 63 + 79 · 230 + 270 | 73 − 36 · 120 − 43 · 200 − 73 | 6 × 3 · 30 × 6 · 23 × 2 | 18 : 3 · 150 : 3 · 39 : 3 | mitad 30 · doble 93 · mitad 130 | 4 × 3 + 3 · 3 + 4 × 3 · (3 + 4) × 3 |
| **4** | 34 + 37 · 64 + 79 · 240 + 270 | 74 − 37 · 120 − 44 · 200 − 74 | 6 × 4 · 40 × 6 · 24 × 2 | 24 : 4 · 200 : 4 · 52 : 4 | mitad 34 · doble 94 · mitad 140 | 4 × 3 + 4 · 4 + 4 × 3 · (4 + 4) × 3 |
| **5** | 35 + 36 · 65 + 78 · 250 + 270 | 75 − 37 · 120 − 45 · 200 − 75 | 6 × 5 · 50 × 6 · 25 × 2 | 30 : 5 · 250 : 5 · 65 : 5 | mitad 50 · doble 95 · mitad 150 | 4 × 3 + 5 · 5 + 4 × 3 · (5 + 4) × 3 |
| **6** | 36 + 34 · 66 + 76 · 260 + 270 | 76 − 37 · 120 − 46 · 200 − 76 | 6 × 6 · 50 × 6 · 26 × 2 | 36 : 6 · 300 : 6 · 78 : 6 | mitad 36 · doble 96 · mitad 160 | 4 × 3 + 6 · 6 + 4 × 3 · (6 + 4) × 3 |
| **7** | 37 + 33 · 67 + 74 · 270 + 270 | 77 − 38 · 120 − 47 · 200 − 77 | 7 × 6 · 50 × 7 · 27 × 2 | 42 : 7 · 350 : 7 · 91 : 7 | mitad 70 · doble 97 · mitad 170 | 4 × 3 + 7 · 7 + 4 × 3 · (7 + 4) × 3 |
| **8** | 38 + 32 · 68 + 73 · 280 + 270 | 78 − 29 · 120 − 48 · 200 − 78 | 8 × 6 · 50 × 8 · 28 × 2 | 48 : 8 · 400 : 8 · 104 : 8 | mitad 38 · doble 98 · mitad 180 | 4 × 3 + 8 · 8 + 4 × 3 · (8 + 4) × 3 |
| **9** | 39 + 31 · 69 + 71 · 290 + 270 | 68 − 19 · 120 − 49 · 200 − 79 | 9 × 6 · 50 × 9 · 29 × 2 | 54 : 9 · 450 : 9 · 117 : 9 | mitad 90 · doble 99 · mitad 190 | 4 × 3 + 9 · 9 + 4 × 3 · (9 + 4) × 3 |

**6.º** — «Lo de mi curso»: 1 de cada 10 sumas, 1 de cada 10 restas, 3 de cada 10 tablas de multiplicar, 2 de cada 10 divisiones, 1 de cada 10 dobles y mitades, 2 de cada 10 retos.

| Carta | Sumas | Restas | Tablas de multiplicar | Divisiones | Dobles y mitades | Retos |
|---|---|---|---|---|---|---|
| **0** | 50 + 170 · 280 + 250 · 250 + 750 | 500 − 85 · 700 − 260 · 2000 − 750 | 60 × 7 · 30 × 80 · 24 × 50 | 240 : 6 · 90 : 5 · 540 : 90 | doble 120 · mitad 350 · doble 750 | 10 + 4 × 3 · 10 % de 300 · 100 − 6 × 7 |
| **1** | 61 + 99 · 210 + 270 · 261 + 199 | 120 − 41 · 200 − 71 · 481 − 198 | 12 × 3 · 31 × 4 · 11 × 23 | 150 : 6 · 135 : 9 · 210 : 30 | mitad 150 · mitad 310 · mitad 1200 | 11 + 4 × 3 · 50 % de 110 · 20 % de 150 |
| **2** | 62 + 88 · 220 + 270 · 262 + 199 | 120 − 42 · 200 − 72 · 482 − 198 | 20 × 6 · 22 × 7 · 20 × 60 | 100 : 2 · 30 : 2 · 180 : 20 | doble 92 · mitad 120 · doble 352 | 2 + 4 × 3 · (2 + 4) × 4 · 8 : 2 + 15 |
| **3** | 63 + 79 · 230 + 270 · 263 + 199 | 120 − 43 · 200 − 73 · 483 − 198 | 30 × 6 · 23 × 7 · 30 × 60 | 150 : 3 · 45 : 3 · 270 : 30 | doble 93 · mitad 130 · doble 323 | 3 + 4 × 3 · (3 + 4) × 4 · 12 : 3 + 15 |
| **4** | 64 + 79 · 240 + 270 · 264 + 199 | 120 − 44 · 200 − 74 · 484 − 198 | 40 × 6 · 24 × 6 · 40 × 60 | 200 : 4 · 60 : 4 · 360 : 40 | doble 94 · mitad 140 · doble 354 | 4 + 4 × 3 · (4 + 4) × 4 · 16 : 4 + 15 |
| **5** | 65 + 78 · 250 + 270 · 265 + 199 | 120 − 45 · 200 − 75 · 485 − 198 | 50 × 6 · 25 × 6 · 50 × 60 | 250 : 5 · 75 : 5 · 450 : 50 | doble 95 · mitad 150 · doble 325 | 5 + 4 × 3 · (5 + 4) × 4 · 20 : 5 + 15 |
| **6** | 66 + 76 · 260 + 270 · 266 + 199 | 120 − 46 · 200 − 76 · 486 − 198 | 50 × 6 · 26 × 6 · 60 × 60 | 300 : 6 · 90 : 6 · 540 : 60 | doble 96 · mitad 160 · doble 356 | 6 + 4 × 3 · (6 + 4) × 4 · 24 : 6 + 15 |
| **7** | 67 + 74 · 270 + 270 · 267 + 199 | 120 − 47 · 200 − 77 · 487 − 198 | 50 × 7 · 27 × 6 · 70 × 60 | 350 : 7 · 105 : 7 · 630 : 70 | doble 97 · mitad 170 · doble 327 | 7 + 4 × 3 · (7 + 4) × 4 · 28 : 7 + 15 |
| **8** | 68 + 73 · 280 + 270 · 268 + 199 | 120 − 48 · 200 − 78 · 488 − 198 | 50 × 8 · 28 × 6 · 80 × 60 | 400 : 8 · 120 : 8 · 720 : 80 | doble 98 · mitad 180 · doble 358 | 8 + 4 × 3 · (8 + 4) × 4 · 32 : 8 + 15 |
| **9** | 69 + 71 · 290 + 270 · 269 + 199 | 120 − 49 · 200 − 79 · 489 − 198 | 50 × 9 · 29 × 6 · 90 × 60 | 450 : 9 · 135 : 9 · 810 : 90 | doble 99 · mitad 190 · doble 329 | 9 + 4 × 3 · (9 + 4) × 4 · 36 : 9 + 15 |

## 21. Mesas de torneo (`batch`), para el torneo de ajedrez

El torneo de ajedrez (`docs/TORNEO-AJEDREZ.md` §7.1) juega cada partida en una mesa de las de siempre, creada por lotes. Todo lo nuevo va detrás de `room.batch`: sin él, una mesa hace exactamente lo de antes.

`ctx.services.tableRooms`, solo para mesas con `batch`:
- `batches`: Map lote → `{ ended(room, { reason, won: 'w'|'b'|'draw', moves, bank, gameId }), moved(room), broken(room), tables?: n }`. El lote tiene que estar en el Map antes de `startBatch`; `tables` reserva sitio (cuenta como ocupado aunque la mesa aún no exista) y `batchFits(n)` dice si caben `n` más.
- `startBatch({ batch, game: 'chess', config: { time, help? }, users: [blancas, negras], resume: null | { moves, bank: [ms, ms], acts: [n, n], playedMs, gameId, asked }, paused? })` → `{ code }`. Lanza `validation`, `already_in_room` (alguna de las dos personas está jugando otra mesa), `tables_full` o `server_restarting`.
- `batchPause(code)` · `batchResume(code)` · `batchTime(code, ms)` · `batchEnd(code, 'w'|'b'|'draw')` → `true` si ha hecho algo. `batchTake(code)` → lo que pide `resume`, y cierra la mesa sin resultado ni pago; `batchPeek(code)` → lo mismo, sin cerrarla.
- `glance(code)` → `{ b, t, l, c: [ms, ms], k, p, f? }` para los tableros en pequeño. `f: true` mientras dura el minuto aparte de la primera jugada (su reloj aún no corre).
- `timings.batchFinishedMs` (15 s): lo que sigue abierta una mesa de lote ya acabada.

En `tb_room` de una mesa de lote: `batch: true`, `host: null`, `pausedBy: 'host' | null`, `alone: null`, `state.can.later: false`, y `clock.kind: 'first'` solo en la primera jugada de la partida (60 s aparte; luego corre su reloj). `final.reason` puede ser `host` u `hostDraw`. En `tb_session.table`, `batch: true`.
Una mesa de lote: no se encuentra por su código (`tb_join` y `tb_watch` de otra persona, `room_not_found`), no la guarda `restart.js`, `close()` ni la paga ni la apunta como `alone`, y rendirse o irse da siempre la victoria a la otra persona, también con 0 jugadas. **Una pestaña anterior (sin `?ajedrez=1`) no la recibe**: su `tb_session.table` va `null` y `tb_resume` y `tb_join` contestan `client_outdated`.
`tests/clasicos-forma.js` no conoce estos campos: una mesa de torneo se valida con `tests/torneo-ajedrez-forma.js`.
