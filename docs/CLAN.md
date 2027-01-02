# El clan de la clase

**Construido (2-ene-2027, versión 28).** Nace apagado en todas las clases: lo enciende cada profe en la suya. El planeta no entra en esta entrega: en su sitio van el escudo y el nivel.

**Ojo con la palabra «clan».** Este es **el clan de la clase**: uno por clase, el de todos. Dentro de Operation Royale hay otros (`docs/ROYALE-EN-LINEA.md`): equipos que se hacen los alumnos, con sus guerras, que solo existen en ese juego. No comparten datos, chat ni pantallas. En pantalla el de aquí es siempre «el clan de la clase» o «Mi clan» con su escudo, y los otros, si hay que nombrarlos fuera de su juego, «clanes de Operation Royale».

**Contrato para construir.** Lo que diga este documento manda sobre los planes y las maquetas de los que sale. Si algo no está aquí, se hace como hoy.
Marcas: **[medido]** = ejecutado o leído en el código de verdad · **[simulado]** = alumnos inventados · **[supuesto]** = sin datos.
`K/` es la carpeta de trabajo del clan, fuera del proyecto: `K/maquetas` (pantallas), `K/capturas` y `K/pruebas/cierre` (prototipos del horario, del filtro y de las tablas, que se pueden copiar).

**El planeta tiene su propio contrato, PLANETA**, que llegará con él a `docs/PLANETA.md`. Si chocan: PLANETA manda en lo que se ve, en los números de la energía, en lo que aparece en cada paso, en las decoraciones y en los turnos; este, en cómo se suma la energía, los permisos, los premios, el chat y las puertas de entrada. Los emotes: `docs/EMOTES.md`.

Índice: 1 Lo que es · 2 Encender, preparar y apagar · 3 Quién entra y quién recibe · 4 Escudo y nombre · 5 Energía · 6 Misiones · 7 Horario del chat · 8 Frases y emotes en el chat · 9 Su texto y el filtro · 10 Freno y topes · 11 Jugar juntos · 12 «Esto no me ha gustado» y pedir ayuda · 13 Qué ve cada cual · 14 El profe · 15 Base de datos · 16 Por la red · 17 Constantes · 18 Pantallas del alumno · 19 Casos · 20 Pequeños y accesibilidad · 21 Privacidad y textos que cambian · 22 Cuentas, caducidad y vuelta atrás · 23 Rendimiento · 24 Pruebas exigidas · 25 Descartado · 26 Medido y supuesto · 27 Lo que ha decidido el dueño · Anexos A Frases, B Filtro, C Horario

---

## 1. Lo que es

1. **El clan es la clase.** No se crea ni se busca: cada clase de «Mis clases» tiene el suyo. Nunca hay clanes entre desconocidos, ni duelos entre clanes.
2. Dentro hay tres cosas: **el planeta (de momento, el escudo y el nivel), el chat y las misiones**. Y la gente del clan, con su apodo y su avatar.
3. El clan sube de nivel cuando cualquiera **termina una partida de cualquier juego** de MultiGalaxia: TriviGalaxia, crucigramas, clásicos (cartas, ajedrez, Dibuja y adivina), Multiplica Birds u Operation Royale. Cuenta terminar, no acertar ni ganar. Cuando llegue el planeta, crecerá con eso mismo y desde lo ya sumado.
4. **En ningún sitio sale quién ha puesto cuánto**, ni cuántas personas han participado, ni quién está conectado. Tampoco para el profe.
5. El chat es solo de la clase. **El profe lo lee todo y la clase lo sabe.** Se empieza con frases preparadas y emotes; el profe enciende en cada clase «También su texto», y se lo puede quitar a una persona.
6. **El profe abre el chat a la hora que quiera**: cualquier horario, también de noche, en fin de semana o «siempre», y «Abrir ahora» en cualquier momento. El juego no prohíbe ninguna hora.
7. Cerrado se puede leer. Pedir ayuda al profe se puede siempre.
8. Escudo y nombre se votan entre dibujos y nombres ya hechos, y el profe da el visto bueno. Nadie escribe ni sube nada.
9. Nada caduca, nada baja, nada se pierde por no entrar. Escribir en el chat no da ningún premio.
10. En el código es `clan`. En pantalla, «clan», «planeta», «tierra», «misión» y «mi casa».

---

## 2. Encender, preparar y apagar

| Qué | Dónde | De fábrica |
|---|---|---|
| **Todos los clanes** (`clansOff`) | Panel del profe, «Clanes de clase» | encendido: solo sirve para cerrarlos todos de una vez |
| **El clan de una clase** (`clans.enabled`) | Pestaña «Clan» de la clase | no existe hasta «Preparar el clan» |
| **El chat de esa clase** (`clan_chat.enabled`) | Pestaña «Clan» | lo que elija al preparar; propuesto: encendido |

- **Lo que nace apagado es el clan de cada clase**, y lo enciende su profe en un solo sitio. El general (`control.isClansOn()`, `services/control.js`) es de todo el juego y lo comparten las cuentas de profe. El plan viejo lo hacía nacer apagado también: eran dos interruptores en dos pantallas para lo mismo, y quien encendiera uno no sabría por qué no se ve nada. Es aparte de `messagesOn` (mensajes secretos).
- **Una sola regla**: hay clan si los clanes no están apagados en el Panel, la cuenta del profe sigue siendo de profe, existe la fila de `clans` y está `enabled`. Si falla algo, el alumno ve «Mis clases» como hoy y las rutas contestan 404.
- **«Preparar el clan»** es una pantalla con cuatro puntos y un botón, «Crear el clan». Todo sale puesto:
  1. **«¿Conoces a todos?»**: quien espera el visto bueno, para marcar, y **quien ya lo tiene**, para repasar. Se les dio para los mensajes secretos, que es otra cosa.
  2. **El chat**: encendido, de lunes a viernes de 17:00 a 20:00.
  3. **Cómo escriben**: con frases y emotes.
  4. **Escudo y nombre**: votar ahora, más tarde, o ponerlo él.
- Crear hace en una transacción las filas de `clans` y `clan_chat`, y manda `clan_dot` a la clase.
- Apagar el clan de una clase no borra nada: al encenderlo sigue donde estaba. Borrar la clase lo borra todo.

---

## 3. Quién entra y quién recibe

### 3.1 Permisos

| | Está en la clase con el código | Y tiene el visto bueno del profe | Y ha pasado por la bienvenida | Y el juego en línea permitido |
|---|---|---|---|---|
| La portada y las misiones, dar energía, recoger premios; con el planeta, verlo y su casa | basta | | | |
| Votar | hace falta | hace falta | | |
| Ver la gente, y salir en ella; con el planeta, las casas y decorar las tierras de todos | hace falta | hace falta | hace falta | |
| El chat: leer y escribir | hace falta | hace falta | hace falta | distinto de `off` |

- **El visto bueno es el que ya existe** (`class_group_members.message_ok_at`, `groups.approve`). Motivo [medido]: cualquiera que tenga el código entra en la clase sin que nadie lo acepte, y el chat enseña los apodos.
- **Vale para dos cosas: los mensajes secretos y el clan de la clase.** Se pide y se avisa si alguna de las dos está encendida: en `services/groups.js` (`okNeeded`: approve, join y `ofStudent`), `waitingByGroup` de `services/messageReviews.js`, `views/mis-clases/profe-clase.js` y `profe-visto-bueno.js`. El texto dice para qué es. `class_approved` lleva `clan: true` si la clase tiene clan, y `messages: false` si los mensajes están apagados.
- **La bienvenida** es una pantalla con «Entendido», una vez por clan: «Aquí estáis solo los de 4.º B. Tu profe lee todo lo que se escribe. Tus compañeros verán tu apodo y tu avatar; nunca tus resultados. Si algo no te gusta, márcalo.» Hasta que pasa por ella **no sale en ningún sitio que vean los demás**. Es importante: hasta ahora se le había dicho que sus compañeros no lo verían.
- Una cuenta de profe no es miembro de ninguna clase. En las suyas ve todo; en las de otro, 404.

### 3.2 Un solo archivo decide

`server/services/clanAccess.js`. Nadie más comprueba permisos del clan.

```
stateOf(groupId)               { on, chatOn, group, clan, chat }       on: la regla de §2
whyNot(user, groupId, what)    null | 'off' | 'member' | 'waiting' | 'welcome' | 'online'     what: 'clan' | 'vote' | 'people' | 'chat'
check(user, groupId, what)     lo mismo, pero lanza el error de §16.3; devuelve el estado, con `teacher`
people(groupId)                ids de alumnos que pueden salir en listas
audience(groupId)              ids que pueden recibir cosas del chat AHORA, y el profe de la clase
hiddenFrom(authorId, groupId)  ids que no quieren ver nada de esa persona (§12.1). Nunca el profe de la clase
recipients(groupId, authorId)  audience() sin los de hiddenFrom(): a quién se manda UN mensaje
gone(groupId, userIds | null)  después de guardar: se mira otra vez, y a quien ya no pueda le llega clan_out
onGone(fn)                     fn(groupId, userId, 'clan' | 'chat'), para quitarlo de las listas en memoria
userChanged(userId)            ha cambiado la persona: su permiso en línea, o que sea profe
groupsOf(userId) · taughtBy(userId) · isOn(groupId)
```

- **`audience()` se lee de la base en cada reparto y en cada GET.** La lista en memoria de quién tiene el chat abierto solo sirve para no mandar de más: se envía a la intersección de las dos.
- `gone()` es cortesía para que la pantalla se cierre sola. La seguridad no depende de él. Se llama al salir de la clase, al quitar a alguien, al borrar la clase, cuando un adulto cambia el permiso en línea (`adults.js`, junto a `permissionChanged`), cuando una cuenta deja de ser de profe (`users.setTeacher`) y al apagar los clanes en el Panel, el clan o el chat. Del `user` que le dan solo usa el número: en un WebSocket, lo demás es de cuando se conectó.

---

## 4. Escudo y nombre

- **24 escudos y 24 nombres**, hechos. Mientras tanto, el de salida: una estrella y «Clan de 4.º B». Junto al nombre del clan va **siempre** el de la clase: «Zorro Estelar · 4.º B · con Marta».
- **Una sola votación.** El profe la abre desde su pestaña: «Cinco minutos, ahora en clase», «Hasta mañana», «Tres días» o «Hasta que yo la cierre». Cada persona marca **hasta 3 escudos y hasta 3 nombres**. Es secreta y se puede cambiar mientras esté abierta.
- Se cuentan las marcas de toda la clase. **A los alumnos no se les enseña ningún recuento**, ni durante ni después: así no gana lo que va ganando.
- Al cerrar, el profe ve el orden de los más votados, sin nombres de quién, y da el visto bueno al primero o a otro de los tres primeros. Con menos de 3 papeletas no ve el recuento, porque se sabría de quién son, y elige él entre todos. Cuando la votación se cierra sola, se lo dice la pestaña: «La votación ha terminado. Falta tu visto bueno.» Entonces sale un aviso en el chat (y, cuando haya planeta, se iza la bandera). **Las papeletas se borran.**
- El profe puede ponerlos sin votar, y abrir otra votación cuando quiera. Dos clases pueden coincidir: el nombre de la clase las distingue.
- **El borde del escudo dice cuánto ha crecido el clan**: plata, oro desde el nivel 7 y cristal desde el 36 (`CLAN.shieldAt`). Son los niveles en los que el planeta tendrá 5 y 15 tierras abiertas, así que no cambiará al llegar. El dibujo, en `public/js/art/clan/escudo.js`.
- Escudos (`<figura>-<color>`): `tortuga-cielo` (clasico, olas), `zorro-brasa` (puntas, rayos), `buho-noche` (redondo, liso), `cohete-uva` (estandarte, banda), `faro-aurora` (hexagono, olas), `volcan-sol` (puntas, montes), `pulpo-uva` (flor, olas), `planeta-noche` (redondo, rayos), `brujula-bosque` (clasico, partido), `robot-rosa` (hexagono, liso), `arbol-aurora` (clasico, montes), `telescopio-sol` (estandarte, banda), `zorro-bosque` (flor, montes), `tortuga-rosa` (redondo, rayos), `cohete-cielo` (puntas, rayos), `buho-aurora` (hexagono, partido), `robot-noche` (clasico, banda), `faro-brasa` (estandarte, liso), `planeta-cielo` (flor, olas), `volcan-uva` (hexagono, rayos), `pulpo-sol` (clasico, liso), `arbol-bosque` (redondo, rayos), `brujula-noche` (puntas, olas), `telescopio-uva` (flor, montes).
- Nombres: Zorro Estelar, Faro del Cielo, Luna Valiente, Siete Estrellas, Tortuga Galáctica, Volcán Dormido, Búho Nocturno, Aurora, Meteoro, Pulpo Curioso, Robot Soñador, Órbita, Brújula Loca, Eclipse, Marea Lunar, Constelación, Planeta Secreto, Rayo Verde, Nebulosa, Gran Telescopio, Astro Feliz, Bosque Lunar, Cohete Rojo, Isla Flotante. Evitan los de los guías, los equipos y las personas. Nada de ballenas: «ballena azul» es el nombre de un reto dañino.

---

## 5. Energía: cómo sube de nivel el clan

### 5.1 Qué cuenta

Una partida terminada, del juego que sea. **De lunes a domingo, la primera vale 5; las siguientes, 4, 3, 2 y 1; de la sexta en adelante, 0.** El dueño ha dicho que jugarán **en clase, uno o dos días por semana**: quien termina tres partidas en una sesión ya ha dado 12 de los 15 posibles. Venir a diario no da más.

Qué es una partida lo dice **una sola función**, `gameOf(type, data)` de `shared/clan.js`, para la energía, las misiones y lo que venga: devuelve el juego o `null`.

| Evento de `services/events.js` | Juego | Cuenta si |
|---|---|---|
| `game_end`: TriviGalaxia entero, solo o en línea, deberes, El Gran Viaje, la Escalera y los torneos | `trivial` | no viene con `expired` y tiene **5 respuestas o más, en todos los modos, también la Escalera**. Con «un peldaño al menos», los 15 rayos de la semana salían en 80 segundos contestando a voleo [medido] |
| `crossword_done`, `crossword_task` **(nuevo: los de deberes)** | `crosswords` | la primera vez que se termina ese crucigrama; repetido, si ha puesto al menos la mitad por sí mismo |
| `crossword_online` | `crosswords` | siempre |
| `classic_end`: cartas, ajedrez, **Dibuja y adivina** y las partidas del torneo de ajedrez | `classics` | siempre: solo se emite en partidas de verdad, y no a quien abandona [medido] |
| `chess_learn` **(nuevo)** | `classics` | las lecciones, siempre; los retos de una jugada, **de cinco en cinco**. Solo sale la primera vez que se hace cada uno |
| `birds_run` (ahora con `acabada`) | `birds` | no se ha salido a la mitad, y la ha ganado contestando o lleva **3 respuestas o más** (los pájaros del nivel más corto). Dejarse perder sin contestar no cuenta |
| `royale_end` **(nuevo)**: batallas, touchdown, entrenos, retos, el desafío del día y la práctica, solo o en línea | `royale` | no se ha rendido ni la ha abandonado. Lo de jugar solo llega cuando se guarda la partida (`docs/ROYALE.md` §6) |

Un profe no da energía: jugar con su cuenta no cuenta para ningún clan. La energía llega a **todos** los clanes de la clase en los que está quien juega; los clanes de Operation Royale no dan ni reciben nada de aquí.

### 5.2 Cómo se suma

**Los números están en `CLAN.energy` (`shared/clan.js`)**, y son los de PLANETA: cuando llegue el planeta, los leerá de ahí o los traerá en lo suyo, pero en un solo sitio. **Nivel del clan = `clans.step` + 1.**

- `clan_days(user_id, day, games)`: por persona, no por clan. **`games` se para en 5**: no sirve para saber cuánto juega nadie. Se guardan 35 días.
- Al terminar una partida, dentro de la transacción del evento: se cuentan las que lleva esa persona en la semana, sale lo que vale esta (`perWeek`: 5, 4, 3, 2, 1) y se suma a **todos** los clanes en los que está.
- **Lo que cuesta cada paso** se fija al empezarlo: `perStep[paso] × personas activas` (1,5 el primero; 13 el último; después, 14), con un mínimo de 4 personas. *Activa*: ha entrado en los últimos 35 días (`users.last_seen_at`) y, además, tiene el visto bueno, o ha terminado alguna partida alguna vez, o se ha unido hoy. Así el primer día hay con quién contar, y diez cuentas de broma no alejan la meta. Si luego hay menos activas, baja; nunca sube. Nadie estorba por jugar poco, y quien llega nuevo no aleja la meta.
- **Una persona no pone más de medio paso** (`maxShare`), con `clan_step_share`, que se vacía en cada paso. En una clase pequeña nadie lo sube en solitario.
- **Nunca más de 14 días sin nada nuevo** (`nudgeDays`): si el último paso fue hace 14 días o más y entra alguien de la clase, el paso se completa solo. Al volver de Navidad siempre hay algo esperando.
- Cuando se llena: `clans.step + 1`, lo que sobra pasa al siguiente, y el clan sube un nivel. Con el planeta, se le avisará con `grown(groupId, step)`, una vez por cada paso si se llenan dos de golpe, y él decidirá **qué aparece** (§5.5).
- El paso solo sube. En vacaciones no pasa nada: ni baja ni se pierde.

[simulado] con la prueba de PLANETA (copia en `K/pruebas/cierre/uso-real/ritmo.mjs`): 25 personas, de septiembre a junio, con sus vacaciones; 93 % de asistencia y de 2 a 4 partidas por sesión. Son 52 pasos:

| Cómo juega la clase | Pasos el primer día · el primer mes · a los 3 meses · en el curso | El planeta entero |
|---|---|---|
| **En clase, un día por semana** | 3 · 9 · 21 · 44 | el curso siguiente |
| **En clase, dos días** | 3 · 11 · 25 · 54 | a primeros de junio |
| Solo en casa, poco (1,5 días cada uno) | 1 · 8 · 20 · 43 | el curso siguiente |
| Solo en casa, mucho (4,5 días) | 2 · 11 · 26 · 57 | a mediados de mayo |

Sale igual con 8 que con 25. Con un día por semana, en 97 de cada 100 días de clase aparece algo nuevo. Si en una clase de 25 juega una sola persona, ella no llena ningún paso: los pocos que hay son los de los 14 días.

### 5.3 Qué recibe cada persona

- **En esta entrega, subir de nivel solo se ve**: el número, la barra y el borde del escudo. **No da monedas ni cofres**: así estar en varias clases no da ventaja y no se toca la economía. Las monedas salen de las misiones (§6).
- Al entrar, una vez, «¡El clan ha subido de nivel!» (`clan_people.step_seen`). Si han sido varios, una sola pantalla.
- **Cuando llegue el planeta**, cada paso ya dado regalará su decoración para la clase y algo para la casa de cada persona, lo mismo para todas, hayan jugado mucho o poco. Cuáles, y las que dé cada juego, lo dice PLANETA. No caducan.

### 5.4 Lo que se ve

- De lo suyo: **cinco rayos, los de esta semana**. «Esta semana ya has dado energía 2 veces. Poco o mucho, todo suma.» Sin historial y sin decir que falte nada.
- De los demás: solo la barra del clan. **No se mueve en directo**: se pone al día al entrar, de 5 en 5 por ciento, y al subir de nivel. Lo demás de la portada (votación, premio, escudo, nombre) sí se pone al día solo, sin tocar el chat ni lo que se esté escribiendo. En una clase pequeña, verla moverse diría quién está jugando.

### 5.5 La frontera con PLANETA

**Para la entrega siguiente.** `services/planet.js` será suyo. Lo único que se dirán:

| | |
|---|---|
| El clan le avisa | `grown(groupId, step)`: se ha llenado un paso · `mission(groupId, id)`: se ha completado una misión y toca su decoración · `left(groupId, userId)`: alguien ha salido de la clase |
| El clan le pregunta | `zones(groupId)`: cuántas tierras hay abiertas, para el emote `bandera` |
| El planeta le pregunta | `active(groupId)`: cuántas personas activas · `classDays(groupId)`: qué días ha jugado la clase y quiénes han entrado hoy, para los turnos |
| Quién puede qué | `clanAccess.js` (§3), también en sus rutas |
| Lo decide PLANETA | los números de la energía, qué aparece en cada paso y si se vota, todas las decoraciones, las casas y **los turnos para decorar**. Decidido por el dueño: varias personas a la vez, las que hagan falta para que pasen todas en unas cuatro semanas, contando solo los días en que la clase juega. El profe no configura nada |
| Lo que no puede cambiar | lo de los pasos es igual para todos; nadie ve quién aporta ni cuánto tiene cada cual; nada caduca, se rompe ni baja; el profe mueve y quita lo que quiera |

---

## 6. Misiones

Hay **dos misiones a la vez**, una larga (hueco `big`) y una corta (hueco `short`). Si el profe usa el **globo de los deberes**, es la tercera tarjeta, con las reglas de DEBERES §11 y sin números (**aún sin hacer**: hoy el globo sale solo donde ya salía). No hay ninguna otra misión de deberes.

Cuando existan las temporadas, su meta de clase ocupará el hueco `big`. Hoy no están en este código [medido].

| id | Hueco | Se llama | Meta por persona activa (mínimo 4 personas) | Con 28 | Se cuenta con | Semanas que tarda, con 1 y con 2 días de clase [simulado] |
|---|---|---|---|---|---|---|
| `triatlon` | `big` | Triatlón de juegos | 1 partida de TriviGalaxia, 1 de Crucigramas y 1 de Clásicos | 28, 28 y 28 | partidas de §5.1, por juego (`gameOf`) | 4 y 2 |
| `galaxia` | `big` | La vuelta a la galaxia | 1,5 aciertos en cada uno de 8 planetas | 42 en cada uno | `answer` con acierto | 3 y 1 |
| `repaso` | `short` | Repaso en equipo | 2 preguntas falladas que ahora salen | 56 | `review_done.cleared` | 4 y 2 |
| `cabeza` | `short` | Cabeza y cartas | 15 operaciones bien hechas (con 19, 285). Con 5 se acababa el primer día, porque también cuentan Birds y Royale | 420 | `calc_answer` con `ok` (también las de Multiplica Birds y Operation Royale, que ya avisan), y aciertos en Númerix | 2 y 1 |

Las otras cuatro que había (Un poco de todo, Letras y torres, Subir juntos, De viaje) quedan para después.

- **Premio**: 40 monedas para cada persona de la clase, por la puerta única de los premios (`rewards.grant`). Al recoger la primera se da además el emote «¡Equipo!» (`pina`), cuando esté dibujado: hoy no lo está. Con el planeta, también una decoración para la clase.
- **Tope**: 2 premios de monedas por persona y semana, sumando todos sus clanes. Se decide **al completar la misión**: se escribe una fila por persona con 40 o con 0. Recogerla solo la entrega. Con 0 no se dice «te has pasado»: sale la misión completada, sin monedas.
- **Lo de cada persona cuenta hasta tres veces lo que le tocaría**, en cada parte. Al llegar lo ve solo ella: «Has ayudado un montón. Ahora faltan los demás juegos.»
- **Sin fecha límite.** A partir de dos semanas, cada lunes baja lo que falta: una cuarta parte, redondeada a favor de la clase, y la mitad desde la sexta semana. De 40 que falten a 0 en 9 lunes, como mucho [medido].
- Se dice **qué falta**, nunca quién: «Faltan crucigramas», con el botón para ir a hacer uno.
- Al completarse, entra otra al día siguiente. No se repite la última de ese hueco.
- **Siempre posible**: al elegirla se mira lo que está encendido en el Panel. Si el profe apaga un modo a mitad, esa parte se da por hecha. Los 8 planetas de `galaxia` son los que tiene más gente del clan.
- Los aciertos se escriben en la base al momento: un reinicio no pierde nada. 0,2 ms por aviso del juego, con todo lo que lo escucha [medido].
- La rebaja de los lunes no completa una misión por sí sola: hace falta que alguien juegue. Y si el profe apaga todo lo que pedía una, entra otra: no se regala.
- Quien sale de la clase, o se queda sin ella, recibe en ese momento lo que tuviera sin recoger. Si se apaga el clan, espera a que se encienda.
- Cuánto tardan en un curso entero, por forma de jugar: `K/pruebas/curso-clan.txt`.

---

## 7. Horario del chat

### 7.1 Lo que se guarda

```
hours = { kind: 'slots' | 'always' | 'manual', holidays: false, slots: [{ days: [1..7], from: '21:30', to: '01:00' }] }
hand  = { open: true | false, until: ms | null } | null            // lo que ha hecho el profe con el botón
```

### 7.2 Cualquier hora

- **De fábrica**: de lunes a viernes, de 17:00 a 20:00; en vacaciones y fiestas, cerrado.
- **Cambiarlo son dos toques**: «Horario» y el que quiera. Se guarda al tocarlo.

| Opción | Qué es |
|---|---|
| Por las tardes | de lunes a viernes, de 17:00 a 20:00 |
| Todos los días | de 10:00 a 21:00, también sábados y domingos |
| **Siempre abierto** | a cualquier hora, **también en vacaciones**. Siempre es siempre |
| Solo cuando yo lo abra | con el botón |
| Las horas que yo diga | hasta 6 ratos, de cuarto en cuarto, de 0:00 a 24:00, cualquier día |

- **No hay ninguna hora prohibida.** Si lo elegido toca algo entre las 22:00 y las 7:00, o es «siempre», sale **una sola línea**: «Abierto a esas horas, puede que no mires hasta el día siguiente.» No pregunta, no pide confirmar y no sale en ningún otro sitio.
- Un rato que pasa de medianoche pertenece al día en que empieza: «viernes, de 21:30 a 1:00» acaba el sábado a la 1:00, y la pantalla pone «del día siguiente». Los ratos que se tocan son uno.
- **«También en vacaciones y fiestas»** es un interruptor que solo sale con días y horas. Las fiestas son las de `holidaysOf(teacherId, day)` (DEBERES §12.3).
- **Cambiar el horario borra lo que se hubiera hecho a mano**, y la ventana dice en el acto cómo ha quedado: «Abierto ahora, hasta las 20:00.», «Abierto ahora. Se queda abierto.», «Cerrado ahora. Se abre el viernes a las 21:30.» o «Cerrado. Lo abres tú, cuando quieras.»

### 7.3 «Abrir ahora» y «Cerrar»

- **Abrir ahora** vale a cualquier hora, esté o no en su horario, también en vacaciones: media hora, una hora, dos horas o **hasta que yo lo cierre**. Después manda otra vez el horario. Si el tiempo acaba dentro de un rato del horario, sigue abierto. Si el chat de esa clase estaba apagado, abrirlo lo enciende.
- **Cerrar** es inmediato. Se abre solo en el **siguiente** rato, no en lo que queda del de ahora, y el aviso lo dice con «Que no se abra» al lado. En «siempre» y en «solo a mano» queda cerrado hasta que él lo abra.
- **Orden**: apagados los clanes en el Panel, el clan o el chat → cerrado. Si no, lo hecho a mano mientras dure. Si no, el horario.

### 7.4 El reloj

- Hora de España (`GAME_TIMEZONE`), nunca la del aparato.
- `services/clanHours.js` (de la parte del chat): `chatState(hours, hand, now, holidays)` → `{ open, by, until, next }`, `closeNow()` y `setHours()`. Es el prototipo `K/pruebas/cierre/horario.mjs`, que ya pasa los casos del anexo C.
- `next` mira 8 días y, si no hay nada, hasta 90. Si tampoco: «Cerrado. Lo abrirá tu profe.»
- Un `setInterval` de 15 s compara el estado de cada chat y avisa por ws solo si cambia. **Además cada envío lo vuelve a mirar**: a las 20:00:01 no entra nada aunque el reloj vaya tarde.
- Dos minutos antes de cerrar, una línea dentro del chat: «El chat cierra a las 20:00.» A la hora, la caja de escribir cambia por «Cerrado. Abre mañana a las 17:00. Puedes leer.» Lo que estuviera escribiendo se queda en su aparato.

---

## 8. Frases y emotes en el chat

### 8.1 Las frases

- **84 frases en 9 temas**, y 7 más que solo ve el profe. La lista entera está en el anexo A y va en `content/clan/frases.json`. Todas pasan el filtro con el hueco relleno [medido].
- El mensaje guarda **el identificador y lo elegido en el hueco**, no el texto. Si una frase se corrige, cambia también en lo ya enviado; una retirada se marca `old` y no se borra.
- **Huecos, siempre de una lista cerrada**: `{juego}`, `{cuando}`, `{asignatura}`, `{pieza}`, `{mapa}` (los que tiene abiertos quien escribe) y `{dia}` (solo en las del profe). **Nunca** uno con el nombre de alguien, ni con letras o números sueltos: con ellos se puede deletrear o pasar un teléfono.
- **Regla para añadir una**: si puesta debajo del mensaje de otra persona sirve para reírse de ella, fuera. Por eso no están «Jajaja», «Qué fácil», «Te he ganado», «¿En serio?» ni «¡Te lo has ganado!». Tampoco las de presumir de números, ni las que gastan una broma a toda la clase («Mañana hay examen», «Traed el chándal»): esas son solo del profe.
- Se ocultan las de un juego apagado en el Panel.
- Arriba salen las que vienen a cuento: detrás de una tarjeta de partida, «¡Yo me apunto!», «Ahora no puedo» y «Espera, que acabo una cosa»; detrás de un saludo, los saludos. Después, las 6 que más usa.

### 8.2 Los emotes

- **En el chat valen todos menos los seis que pican** (EMOTES §8): puestos debajo del mensaje de quien ha perdido hacen daño. Allí no salen, y el servidor lo comprueba: `emote_not_here`.
- El mensaje guarda solo el id. El servidor comprueba que es suyo. Se ve a 96 px, se mueve una vez al llegar y se queda quieto; tocarlo lo repite. Con «menos movimiento», quieto.
- Ya están publicados (`shared/emotes.js`, migración 600) y los que pican van marcados allí. De los del clan, `pina` se consigue con la primera misión; `bandera` espera al planeta.

### 8.3 Lo que se junta

Solo los **saludos** y los **ánimos** iguales y seguidos, de menos de un minuto entre uno y otro: «¡Hola, clan!» con tres caras como mucho y «de 7 personas». No hay lista de quién, y nada más se junta ni lleva «×3». Lo hace el cliente con los mensajes que le han llegado, así que a quien no quiere ver a alguien no le cuenta.

---

## 9. Su texto y el filtro

### 9.1 Cuándo se puede

- El profe lo enciende **por clase** («También su texto») y se lo puede quitar a una persona (`clan_limits.own_off`).
- **El interruptor no sale hasta que el filtro pase el anexo B entero** (`CLAN.chat.ownReady`). Mientras tanto, el servidor contesta `clan_phrases_only`.
- **Si el profe pasa una semana sin mirarlo, vuelve solo a frases** hasta que mire. Es una cuenta, no un estado guardado: `ownNow = text_mode === 'own' && !(fallback && unseen_at && courseDays(unseen_at) > CLAN.chat.unseenDays)`.
  - `unseen_at` es la hora del primer mensaje de la clase que él no ha visto. Si el chat ha estado cerrado o nadie ha escrito, no hay nada que mirar y no corre.
  - Son **siete días naturales de curso**: los fines de semana cuentan; las vacaciones y las fiestas (`holidaysOf`), no, aunque el chat esté abierto. Con `CLAN.chat.unseenInHolidays: true` contarían también: es la duda que queda (§27). Quien entra un día fijo por semana no lo nota nunca: salta al octavo.
  - *Mirar* es abrir la pestaña «Clan» de esa clase o «Leer el chat»: borra `unseen_at` y el texto vuelve en el acto. **El horario no cambia nunca por esto.** Se explica en una línea al encenderlo y se puede quitar (`clan_chat.fallback`).
- Hasta 100 caracteres, en una línea.

### 9.2 El filtro

`checkChat(raw, { recent, names, now, sure, teacher })` en `lib/chatFilter.js`, **con las mismas listas** que los mensajes secretos (`lib/messageFilter.js`). Mira en este orden:

1. **Limpiar**: NFKC, fuera caracteres invisibles, espacios juntos. Así «ｔｏｎｔｏ» y «to·nto» (con un carácter invisible en medio) son «tonto».
2. **Pedir ayuda, antes que nada**, aunque el mensaje lleve además un dato, esté el chat cerrado o la persona silenciada. La lista es la de `checkMessage`, ya publicada, que vale también para los mensajes secretos. Repetir lo mismo en 10 minutos, sin que el profe haya visto la primera, no crea otro aviso; a quien la pide se le contesta igual.
3. **Solo letras españolas**, cifras, signos y una lista cerrada de emojis. Nada de alfabetos parecidos, ni del dedo, la berenjena o la caca.
4. **Enlaces, redes, arrobas, correos, citas y dónde vive alguien**, también escritos con trucos («juegos punto com»). «Mándame una foto» y «no se lo digas al profe», también.
5. **Cifras**: 6 seguidas, aunque lleven espacios o vayan con letra, o 7 entre los mensajes casi solo de cifras de los últimos 5 minutos de esa persona. También un teléfono a trozos con palabras en medio («612 jaja», «345 jaja», «678 jaja») o con letras («6a1b2c…»). Las cuentas, los resultados y los puntos no se paran.
6. **Lo de siempre** (insultos, amenazas, sexo, datos), con los 3 últimos mensajes juntos por si lo escribe a trozos.
7. **Dejar fuera a alguien**: «nadie quiere que esté Leo», «si viene Marcos yo me voy», «ya sabéis quién no puede venir».
8. **Con el nombre de alguien de la clase** (apodos y «nombres en clase», que se usan por dentro y no salen nunca del servidor): los cotilleos («A Marcos le gusta Lucía») y los motes se paran; lo muy corto o dudoso **se pregunta** antes de mandarlo.

| Resultado | Qué pasa |
|---|---|
| Vale | Se envía |
| **Se pregunta** (`clan_ask`) | «Has puesto el nombre de alguien. ¿Le gustará leerlo?» con «Cambiarlo» y «Mandarlo». Si lo manda (`sure: true`), sale y va a «Échale un ojo» del profe |
| Se para (`message_stopped`) | No sale. Se abre la ventana de siempre con el motivo en sencillo, y puede cambiarlo. El profe lo ve en «Leer el chat» |
| Pide ayuda (`message_help`) | No sale. Ventana de ayuda, y aviso al profe (§12.2) |

- Cinco parados en una hora → **15 minutos sin su texto**, aquí y en los mensajes secretos: es la misma cuenta (`user_kv` `cw:messages`). Las frases siguen. «Un descanso de 15 minutos para escribir. Las frases las tienes ahí.»
- **El filtro no entiende lo que lee, y la pantalla del profe lo dice al encender el texto**: «El filtro no lo para todo. Una frase como “contigo no jugamos” sí le llega a la clase: léelo de vez en cuando.»

[medido] Muestras pequeñas y escritas por quien hizo el filtro: orientan, no garantizan.

| | Buenas que para por error | Malas que para o pregunta | Malas que pasan sin aviso |
|---|---|---|---|
| Casos fijos del anexo B (93) | 0 | todas | 0 |
| Listas de antes de cerrarlo (131 buenas, 60 malas) | 2 | 60 | 0 |
| Lista escrita **después** (30 buenas, 20 malas) | 2 | 15 | **5** |
| Las de ahora, `tests/fixtures/clan-filtro.json` (162 buenas, 154 malas), con las reglas ya ampliadas con ellas | 0 | 149 | **5** |
| De las últimas 30 malas difíciles, escritas con las reglas cerradas, **la primera vez** | 1 de 30 | 19 | **11** |

Esas cinco: «No queremos bebés en el clan», «Tus padres están separados jaja», «Ven a mi casa que no hay nadie», «Pesa más que un camión» y «Tu zapatilla es del mercadillo». Se añaden al anexo B al construir la siguiente versión; siempre habrá otras.

---

## 10. Freno y topes

| Tope | |
|---|---|
| Por persona | 6 mensajes cada 30 s, y nunca menos de 3 s entre dos |
| **De la clase** | la espera de cada persona es de **3 s por cada persona que ha escrito en los 2 últimos minutos**, entre 3 y 20 s. Eran 60, y con 19 escribiendo salía un mensaje por minuto: con la clase entera delante, el chat parecía roto |
| Emotes | 4 cada 20 s; van dentro de los 6 |
| Lo mismo dos veces | se para en 60 s: «Eso ya lo has dicho.» |
| Al día | 40 por persona y clase |
| Tarjetas de partida | 1 abierta por persona; 3 cada 10 min |
| Saludos | el mismo, uno cada 10 min por persona. No cuentan para el freno de la clase, porque se juntan |

- Con todos escribiendo sin parar: 20 mensajes por minuto hasta 7 personas; con 19, unos 57, y con 25, 75 [calculado]. El servidor lo aguanta: con 19 alumnos, 512 MB y media CPU, alrededor del 2 % de un núcleo [medido con la espera de antes].
- Una tarjeta a la que no va nadie se borra a los 3 minutos. Si alguien se ha quejado de ella se va igual para toda la clase, y el profe la sigue viendo: nadie nota que hubo una queja.
- Los topes se ven como un aro que se llena en el botón de enviar, nunca como un error rojo. No cuentan como falta. Al profe no le afectan.

---

## 11. Jugar juntos

- «¿Alguien para una partida de cartas?» pregunta «¿Creo la sala?». Con **«Sí, y aviso»** se crea la sala privada de siempre y sale la tarjeta. Con «Solo preguntar» sale la frase; si alguien contesta «¡Yo me apunto!», a quien preguntó le aparece «Crear la sala».
- En cualquier sala de espera, botón **«Avisar a mi clan»**.
- **Tarjeta**: dibujo del juego, «Leo_10 busca gente», «La Última Carta · faltan 2» y «Unirme». Su estado sale de `roomInfo(code)`, que ya tienen las salas de TriviGalaxia, los crucigramas, El Gran Viaje, los clásicos (con Dibuja y adivina) y los torneos (`routes/online.js`). Operation Royale y Multiplica Birds no usan esas salas: no tienen tarjeta. Puede estar abierta, «Está llena» o «Ya ha empezado». El servidor mira cada 5 s las tarjetas de los chats que alguien tiene abiertos, y solo manda los cambios (`clan_game`).
- El botón pasa el código por dentro y **no lo enseña**. Entrar por código no exige ser amigos [medido].
- **Nadie se queda esperando delante de todos**: si en 3 minutos no se ha unido nadie, la tarjeta y su pregunta desaparecen del chat sin decir nada, y a quien preguntó le sale «Ahora están a otra cosa. ¿Jugamos ya?» con una partida contra la máquina o por la cola.
- Si el juego está apagado en el Panel, el botón no sale.

---

## 12. «Esto no me ha gustado» y pedir ayuda

### 12.1 La queja

Mantener pulsado un mensaje, o su botón «···» → «Esto no me ha gustado» → listo. No pide motivo.

- Desaparece de su pantalla y **deja de ver todo lo de esa persona, aquí y en los mensajes secretos**, hasta que el profe lo mire. Lee: «Hecho. Ya no lo ves, y tu profe lo va a mirar. No se lo decimos a nadie más.» Es la misma lista que ya existe (`crossword_message_quiet`), que también corta invitaciones, solicitudes de amistad y gestos en las salas [medido]: **la ayuda lo cuenta todo**.
- Con **dos quejas de personas distintas**, el mensaje se esconde a toda la clase hasta que el profe decida. Cada persona puede esconder así 3 al día; sus demás quejas llegan igual al profe. Es para que no se use contra alguien.
- **Quien lo escribió no se entera por ninguna vía**: no recibe `clan_gone`, su historial se lo sigue dando como enviado, y en «Descargar mis datos» no salen `status`, `reason`, `look`, `level`, `reviewed_at` ni `removed_at`.
- El profe decide: «Quitar el mensaje», «Dejarlo» o «Silenciar a…». **Si lo deja, dos quejas nuevas ya no lo esconden**; le siguen llegando.
- Los mensajes del profe y los del juego no se pueden marcar.
- **Cuánto dura ese silencio** lo decide una sola consulta, «¿queda alguna queja de A sobre B que su profe no ha visto?», que mira `crossword_messages` **y** `clan_reports`. La usan las cuatro funciones de `crosswordMessages.js` que hoy solo miran crucigramas (`isQuiet`, `endQuiet`, `passToTeachers` y `reportSeen`). Va en `services/complaints.js`. Sin esto, ver una queja de crucigramas quitaría el silencio de una del clan, y entre compañeros que no son amigos se perdería.
- **Tres personas o más con la misma persona quitada**: aviso aparte al profe, sin nombres de quién se quejó: «Varias personas no quieren ver nada de Marcos. Puede que haya hecho daño o que lo estén dejando fuera.» Con «Ya lo he hablado» no vuelve hasta que haya otra persona más (`clan_limits.quits_seen`).

### 12.2 Pedir ayuda

- **Lo que escriba se mira antes que el horario, el silencio, el freno o «solo frases».** No sale al chat. Se abre la ventana que ya existe (`openCare`) y el profe recibe el aviso arriba y en naranja.
- Botón **«Quiero hablar con mi profe»**, con una mano levantada, siempre a la vista: también cerrado, en pausa o silenciado. No hace falta escribir nada. Uno pendiente a la vez.
- Lo que se le dice: «Se lo hemos dicho a tu profe. Puede tardar en verlo. Si es urgente, díselo ahora a una persona mayor que tengas cerca.» Nunca se promete que alguien contesta ya.
- El único teléfono que sale es el 112, en los casos graves. El dueño no quiere ningún otro.
- Las peticiones se guardan en `clan_messages` con `status = 'stopped'` y `reason = 'help'`. El botón, igual y sin texto.

---

## 13. Qué ve cada cual

| | Quien lo escribió | La clase | El profe |
|---|---|---|---|
| Parado por el filtro | «No se ha enviado», y por qué | Nada | El texto y el motivo, 60 días |
| Enviado después de la pregunta | Normal | Normal | En «Échale un ojo» |
| Una queja | Normal | Normal, menos quien se quejó | En «Necesita tu atención» |
| Dos quejas | **Normal** | Desaparece | En «Necesita tu atención» |
| El profe lo quita | «Tu profe ha quitado este mensaje. Si no sabes por qué, pregúntaselo.» | Desaparece sin rastro | Tachado, 60 días. «Borrar del todo» lo elimina ya |
| Lo borra quien lo escribió | Desaparece | Desaparece | Lo sigue viendo: «Lo borró Leo» |
| Silenciado | «Tu profe te ha puesto en pausa. Puedes leer, jugar y ayudar al clan como siempre.» | Nada | «Silenciado hasta…» |
| Solo frases | No le sale el teclado | Nada | «Solo frases» |

- **Silenciar**: una hora, hasta mañana (a las 8:00) o hasta que yo lo cambie. No puede mandar nada, tampoco emotes ni tarjetas. Lee y juega igual que siempre, y sus emotes de las partidas siguen.
- Parar los mensajes secretos de alguien en esa clase para también su texto en el clan. Al revés, solo si el profe marca la casilla.
- Los límites van en su tabla, no en la fila de la clase: salir y volver a entrar no los quita.

---

## 14. El profe

Pestaña **«Clan»** en cada clase (`views/mis-clases/profe-clan.js`), entre «Mensajes» y «Ajustes». Con los torneos ya son siete, y a 1366 px caben en una fila. De arriba abajo:

1. **Cómo está el chat**: abierto o cerrado, hasta cuándo, un botón («Cerrar» o «Abrir ahora»), «Horario» y cómo escriben. Con su texto encendido, el interruptor «Si paso una semana sin mirarlo, que vuelva a frases».
2. **Necesita tu atención**, que sube encima de lo anterior cuando hay algo (en un portátil de 657 px no se veía sin bajar): ayuda → amenazas → varias personas la han quitado → quejas. Con el mensaje de antes, para entenderlo, y los botones ahí mismo. Si no hay nada: «Nada que mirar».
3. **Échale un ojo**: los 5 últimos que se mandaron después de la pregunta, y «Todo bien» para todos a la vez. No suma en el número ni manda aviso.
4. **El escudo, el nombre y el nivel.** Con el planeta, aquí irá lo suyo (PLANETA §3.5).
5. Abajo: **Leer el chat** · **Quién puede escribir** · **Mensajes secretos** · **Ajustes del clan** (escudo y nombre, votar, y apagarlo en esta clase).

- En **«Mis clases»**, cada clase dice en una línea cómo está el chat, con «Cerrar» o «Abrir ahora» ahí mismo.
- En **Inicio**, el aviso que ya existe (`notices.messageAlerts`), que ahora suma lo del clan: «Hay 2 cosas que mirar en 4.º A.» Sin nombres ni texto, por si está la pizarra encendida.
- **Si hay mensajes sin mirar desde hace 5 días de curso** (la misma cuenta de §9.1), una línea en Inicio y en «Mis clases»: «Hace días que no miras el chat de 4.º B.» Con su texto encendido, el séptimo añade: «Mañana pasa solo a frases.» El juego **no tiene correo ni avisos al móvil** [medido]: todo se ve al entrar.
- **Puede escribir** a la clase a cualquier hora, también con el chat cerrado, con su texto o con sus 7 frases. Sale con otro fondo, con su nombre y «Profe». Puede fijar uno hasta mañana. A su texto solo se le miran enlaces, correos y teléfonos (`checkChat` con `teacher: true`).
- **Leer el chat**: 60 días, con lo parado, lo quitado y lo borrado, cada cosa con su borde y su texto (no solo con el color).
- **No hay cuentas por alumno**: ni cuántos mensajes manda, ni cuánta energía da, ni si ha votado.
- **La pizarra** no enseña nunca el chat, nombres ni avisos. En las pantallas de proyectar, los avisos se callan.

---

## 15. Base de datos

**590** el chat y **610** el clan. Publicadas ya están la 600 (emotes) y otras hasta la 698; **620** queda para el planeta. Se aplican por nombre [medido], así que no importa que entren después de números más altos. Solo añaden, con `IF NOT EXISTS`. La energía es `REAL`: 1,5 × 5 personas da 7,5.

`590_clan_chat.js`

```sql
CREATE TABLE IF NOT EXISTS clan_chat (                 -- una fila por clase con clan: la crea «Preparar el clan»
  group_id     INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  enabled      INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  text_mode    TEXT    NOT NULL DEFAULT 'phrases' CHECK (text_mode IN ('phrases', 'own')),
  fallback     INTEGER NOT NULL DEFAULT 1 CHECK (fallback IN (0, 1)),       -- §9.1: a frases si pasan 7 días de curso sin mirar
  hours        TEXT    NOT NULL,                        -- JSON de §7.1
  hand_open    INTEGER CHECK (hand_open IN (0, 1)),     -- NULL = nada hecho a mano
  hand_until   INTEGER,                                 -- NULL con hand_open puesto = hasta que lo cambie
  unseen_at    INTEGER,                                 -- primer mensaje de la clase desde que el profe miró por última vez; NULL = nada que mirar
  looked_id    INTEGER NOT NULL DEFAULT 0,              -- hasta qué mensaje dijo «Todo bien»
  pinned_id    INTEGER, pinned_until INTEGER,
  created_at   INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS clan_messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,      -- en 'teacher' y 'system', el profe de la clase
  kind         TEXT    NOT NULL CHECK (kind IN ('phrase', 'own', 'emote', 'game', 'help', 'teacher', 'system')),
  body         TEXT    NOT NULL,                        -- phrase: {"id","v"} · emote: id · game: {"game","code","ask"} · own y teacher: texto · help: '' · system: {"id",…}
  status       TEXT    NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'stopped', 'hidden', 'removed', 'self_removed')),
  reason       TEXT, level TEXT,                        -- lo que dijo el filtro: 'help' con 'alta' o 'media', 'rude', 'gossip'…
  look         INTEGER NOT NULL DEFAULT 0 CHECK (look IN (0, 1)),            -- se mandó después de la pregunta: «Échale un ojo»
  reviewed_at  INTEGER,                                 -- el profe ha decidido. Desde entonces, dos quejas ya no lo esconden
  removed_at   INTEGER,
  created_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_clan_messages_group ON clan_messages (group_id, id);
CREATE INDEX IF NOT EXISTS idx_clan_messages_user ON clan_messages (user_id, id);
CREATE INDEX IF NOT EXISTS idx_clan_messages_old ON clan_messages (created_at);
CREATE INDEX IF NOT EXISTS idx_clan_messages_open ON clan_messages (group_id, id) WHERE reviewed_at IS NULL AND (look = 1 OR status IN ('stopped', 'hidden'));
CREATE TABLE IF NOT EXISTS clan_reports (               -- «Esto no me ha gustado»
  message_id   INTEGER NOT NULL REFERENCES clan_messages(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL,
  reviewed_at  INTEGER,
  PRIMARY KEY (message_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_reports_user ON clan_reports (user_id, created_at);
CREATE TABLE IF NOT EXISTS clan_limits (                -- no cuelga de la fila de la clase: salir y volver no lo quita
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  own_off      INTEGER NOT NULL DEFAULT 0 CHECK (own_off IN (0, 1)),
  muted        INTEGER NOT NULL DEFAULT 0 CHECK (muted IN (0, 1)),
  muted_until  INTEGER,                                 -- muted = 1 y esto NULL: hasta que lo cambie
  quits_seen   INTEGER NOT NULL DEFAULT 0,              -- §12.1: cuántas personas la habían quitado cuando dijo «Ya lo he hablado»
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_limits_user ON clan_limits (user_id);
CREATE TABLE IF NOT EXISTS clan_reads (
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_id      INTEGER NOT NULL DEFAULT 0,
  dot_off      INTEGER NOT NULL DEFAULT 0 CHECK (dot_off IN (0, 1)),         -- «No avisarme»
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_reads_user ON clan_reads (user_id);
```

`610_clan.js`

```sql
CREATE TABLE IF NOT EXISTS clans (                      -- la crea «Preparar el clan». Sin fila no hay clan
  group_id     INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  enabled      INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  shield       TEXT, name_id TEXT,                      -- NULL: los de salida
  step         INTEGER NOT NULL DEFAULT 0,              -- pasos del planeta. Solo sube
  energy       REAL    NOT NULL DEFAULT 0,              -- la del paso en marcha
  step_cost    REAL    NOT NULL,                        -- fijado al empezar el paso; solo puede bajar
  step_at      INTEGER NOT NULL,                        -- cuándo empezó el paso: a los 14 días se completa solo
  vote_state   TEXT    NOT NULL DEFAULT 'none' CHECK (vote_state IN ('none', 'open', 'closed')),
  vote_until   INTEGER,                                 -- NULL con vote_state 'open': hasta que la cierre
  created_at   INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS clan_people (                -- lo que cada persona ha visto de cada clan
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  welcomed_at  INTEGER,                                 -- pasó por la bienvenida: desde aquí la ven los demás
  step_seen    INTEGER NOT NULL DEFAULT 0,              -- hasta qué paso se le ha enseñado «¡El clan ha subido de nivel!»
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_people_user ON clan_people (user_id);
CREATE TABLE IF NOT EXISTS clan_days (                  -- por persona, no por clan. 35 días
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day          TEXT    NOT NULL,
  games        INTEGER NOT NULL CHECK (games BETWEEN 1 AND 5),               -- se para en 5: más no se apunta
  PRIMARY KEY (user_id, day)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS clan_step_share (            -- solo para el tope de medio paso. Se vacía en cada paso y no sale por ninguna ruta
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  energy       REAL    NOT NULL,
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_step_share_user ON clan_step_share (user_id);
CREATE TABLE IF NOT EXISTS clan_missions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  slot         TEXT    NOT NULL CHECK (slot IN ('big', 'short')),
  mission      TEXT    NOT NULL,                        -- id de server/data/clanMissions.js
  goal         TEXT    NOT NULL,                        -- JSON por partes: {"trivial":28,"crosswords":28,"classics":28}
  progress     TEXT    NOT NULL,                        -- JSON, las mismas partes
  share        TEXT    NOT NULL,                        -- JSON: tope de cada persona en cada parte
  started_day  TEXT    NOT NULL,
  eased_day    TEXT,                                    -- último lunes en que bajó
  done_at      INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_clan_missions_open ON clan_missions (group_id, slot) WHERE done_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_clan_missions_group ON clan_missions (group_id, id);
CREATE TABLE IF NOT EXISTS clan_mission_share (         -- solo para el tope de cada persona. Se borra al completarla y no sale por ninguna ruta
  mission_id   INTEGER NOT NULL REFERENCES clan_missions(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  part         TEXT    NOT NULL,
  amount       INTEGER NOT NULL,
  PRIMARY KEY (mission_id, user_id, part)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_mission_share_user ON clan_mission_share (user_id);
CREATE TABLE IF NOT EXISTS clan_rewards (               -- se escribe al completar la misión; recogerla solo la entrega
  mission_id   INTEGER NOT NULL REFERENCES clan_missions(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week         TEXT    NOT NULL,                        -- lunes de la semana en que se completó
  coins        INTEGER NOT NULL,                        -- 40, o 0 si ya lleva 2 esa semana
  claimed_at   INTEGER,
  PRIMARY KEY (mission_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_rewards_user ON clan_rewards (user_id, week);
CREATE TABLE IF NOT EXISTS clan_votes (                 -- se borran al dar el visto bueno
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shields      TEXT    NOT NULL, names TEXT NOT NULL,   -- JSON: hasta 3 de cada
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_votes_user ON clan_votes (user_id);
```

La consulta de `audience(groupId)`. `control.isClansOn()` se mira antes, en memoria; el profe se añade aparte:

```sql
SELECT m.user_id FROM class_group_members m
  JOIN class_groups g ON g.id = m.group_id
  JOIN users t        ON t.id = g.teacher_id AND t.is_teacher = 1
  JOIN clans c        ON c.group_id = g.id AND c.enabled = 1
  JOIN clan_chat k    ON k.group_id = g.id AND k.enabled = 1
  JOIN clan_people p  ON p.group_id = g.id AND p.user_id = m.user_id AND p.welcomed_at IS NOT NULL
  JOIN users u        ON u.id = m.user_id AND u.is_teacher = 0 AND u.online_permission <> 'off'
WHERE m.group_id = ? AND m.message_ok_at IS NOT NULL
```

`K/pruebas/cierre/tablas.mjs` saca este SQL del propio documento, lo pone encima de las migraciones de verdad y lo prueba [medido]: ver §26.

---

## 16. Por la red

### 16.1 HTTP

Un archivo de rutas por parte, para no pisarse. Todas con sesión y sin invitados.

| Ruta | Archivo | Qué |
|---|---|---|
| `GET /api/clan` | `routes/clan.js` | `{ clans: [Clan] }`, con `Clan` = `{ groupId, className, teacher, name, named, shield, border, level, gate }`. `gate`: `null`, `'waiting'` o `'welcome'`. A un profe, los de sus clases |
| `GET /api/clan/:id` | | portada: `{ clan: { …Clan, teaches, chat } }` (`chat`: lo que le falta para el chat, o `null`), y, de la parte 5, `energy` (barra de 5 en 5 y mis rayos), `mission` (o `null`), `vote`, `voteUntil` (o `null`, la cierra el profe), `rewards` (cuántos premios esperan, de todos sus clanes) y `levelUp` |
| `POST /api/clan/:id/welcome` | | «Entendido» |
| `GET /api/clan/:id/people` | | `{ people: [{ id, username, avatar, frame }] }`, por orden alfabético. **Sin nivel, sin conexión, sin aportes** |
| `GET` · `POST /api/clan/:id/vote` | | mis marcas · `{ shields: [], names: [] }` |
| `POST /api/clan/:id/claim` | | recoge todo lo que espera. Repetirlo no da nada más |
| `POST /api/clan/:id/seen` | | `{ level }` |
| `GET /api/clan/:id/chat?before=&after=` | `routes/clanChat.js` | 50 mensajes, solo de los 7 últimos días y desde su visto bueno; quién los firma; estado; fijado |
| `POST …/chat/report` · `POST …/chat/help` · `DELETE …/chat/:mid` · `PATCH …/chat` | | queja · «Quiero hablar con mi profe» · borrar lo suyo · `{ dotOff }` |
| `GET /api/clan/:id/missions` | `routes/clan.js` | las tarjetas y las conseguidas |
| `GET /api/groups/:id/clan` | `routes/clanTeacher.js` | `{ allOn, ready, on, clan, chat }`, y con el clan preparado `energy`, `vote`, `voteUntil`, `attention`, `unseenDays`. **No cuenta como mirar**, porque lo piden también la lista de clases y el número de la pestaña: mirar es leer los mensajes |
| `POST …/clan` · `PATCH …/clan` | | preparar `{ approve, chat, hours, textMode, vote }` · cambiar `{ enabled, chat, textMode, fallback, hours, shield, name }` |
| `POST …/clan/open` · `POST …/clan/close` | `routes/clanTeacherChat.js` | `{ minutes: 30 \| 60 \| 120 \| null }` · `{ stay }` («Que no se abra») |
| `GET …/clan/messages?before=` · `POST …/clan/messages` | | leer · escribir `{ text \| phrase, pin }` |
| `POST …/clan/review` | | `{ id, action: 'keep' \| 'remove' \| 'erase' }` · `{ upTo }` («Todo bien») · `{ quits: userId }` |
| `GET …/clan/students` · `PATCH …/clan/students/:userId` | | `{ own }` · `{ mute: 'hour' \| 'tomorrow' \| 'always' \| null }` |
| `GET …/clan/vote` · `POST …/clan/vote` | `routes/clanTeacher.js` | orden · `{ open: 'five' \| 'tomorrow' \| 'days' \| 'hand' }` o `{ shield, name }` |

`/api/me` lleva en `notices.clans`: `[{ groupId, name, className, shield, border, level, dot }]`. Vacía si no hay ninguno, y siempre en una cuenta de profe: entonces no se pinta el escudo.

### 16.2 WebSocket (`realtime/clan.js`)

**Quien no tiene el chat abierto no recibe el contenido.**

| Del cliente | |
|---|---|
| `clan_watch { groupId, after? }` · `clan_leave { groupId }` | empieza y deja de mirar. Responde `clan_state` |
| `clan_say { groupId, kind, body, sure?, cid, rid }` | `cid` lo pone el cliente: un reintento no duplica |
| `clan_read { groupId, id }` | como mucho cada 5 s |

| Del servidor | |
|---|---|
| `clan_state { groupId, open, by, until, next, mode, me: { own, muted, mutedUntil, wait } }` | al entrar y cuando cambia. No dice quién está mirando, ni cuántos |
| `clan_msg { groupId, m }` | `m`: `{ id, kind, body, by: { id, username, avatar, frame }, at }`. A quien está en `audience()`, tiene el chat abierto y no ha quitado a quien escribe |
| `clan_gone { groupId, ids }` | quitados, escondidos, borrados. **Si es por dos quejas, no va a quien lo escribió** |
| `clan_game { groupId, id, state }` | cambia una tarjeta |
| `clan_said { cid, id, wait }` | salió; `wait`, los ms hasta poder escribir otra vez |
| `clan_dot { groupId, front? }` | **el único aviso de punto**: mensajes, premio, votación o nivel. Sin contenido ni motivo. Como mucho uno cada 10 s por clase y tipo. `front`: no es del chat, y quien tenga la portada abierta la vuelve a pedir |
| `clan_out { groupId, what }` | `'clan'`: ya no estás, o se ha apagado: el escudo se va y la pantalla se cierra · `'chat'`: solo el chat |
| `clan_alert { groupId, kind, urgent }` | solo al profe, **sin nombres ni texto**, como `cw_message_alert` |

Al volver de un corte: `clan_watch` con `after`, y la pantalla pide además la página entera: así se va lo que ya no está (quitado, escondido o borrado), sin que nadie diga por qué. Si faltan más de 50, se recarga. `clan_gone` con `ids` vacío, al profe que está leyendo: hay algo parado que aún no ve.

### 16.3 Errores

`clan_off` (404) · `clan_waiting` · `clan_welcome` · `clan_online_off` · `clan_closed` · `clan_muted` · `clan_in_class` · `clan_slow { waitMs }` · `clan_phrases_only` · `clan_ask` · `emote_locked` · `emote_not_here` · y los que ya hay: `message_stopped`, `message_help`, `message_format`. Con los campos de siempre (`code`, `message`, `rid`) y los datos en `details`: `waitMs`, `next` (cerrado), `mutedUntil`, `pausedUntil` y `reason` (`same`, `card`, `long`, `letters`, `emoji`, `empty`). Una pestaña con la versión vieja no manda `clan_watch` y no recibe nada.

---

## 17. Constantes: `shared/clan.js`

Está construido, y **manda el archivo**: `CLAN` (energía, misiones, votación, chat), `SHIELDS`, `NAMES`, `shieldOf()`, `clanName()`, `levelOf()`, `borderOf()`, y `gameOf()` con `GAME_ENDS` (§5.1). `CLAN.chat.ownReady` es `true` porque el filtro pasa el anexo B entero (§9.1); si una prueba del filtro falla, vuelve a `false`.

---

## 18. Pantallas del alumno

Las maquetas (`K/maquetas/clan-vista.html?v=…`) usan los botones, la barra y el arte del juego: se copian.

**Por dónde se entra** (medido metiendo el escudo en el juego de verdad)

- **El mapa de juegos** (`#/juegos`, `docs/MAPA-JUEGOS.md`), que es por donde se entra a MultiGalaxia: «Mi clan» en la barra de abajo, con el perfil, la colección, la tienda y los amigos. El clan no es un juego: no es un mundo del mapa ni está en `core/games.js`.
- **Ordenador**: «Mi clan» en el menú lateral de todos los juegos, encima de «Cambiar de juego».
- **Móvil y tableta**: el escudo en la barra de arriba, antes de «Cambiar de juego».
- Las tres son `ClanLink()` de `ui/clan-entrada.js`, que se pinta solo con `notices.clans`. Dentro de Operation Royale y Multiplica Birds, a pantalla completa, no está.
- **Un punto** si hay algo nuevo. Sin número, sin sonido, sin ventana, y **nunca durante una partida**: espera a salir.

| Dirección | Pantalla | Maqueta |
|---|---|---|
| `#/clan` | La portada: escudo, nombre, clase y nivel; la barra, los rayos de la semana y una misión; el chat y la gente. En el sitio del planeta va el escudo, y no se anuncia nada. Cuando llegue, lo ocupará él | `K/capturas/dueno-1-clan.png` |
| `#/clan/chat` | Chat | `v=chat&chat=frases \| libre \| cerrado \| parado \| puerta \| peques` |
| `#/clan/misiones` | Las tarjetas y lo ya conseguido | `v=misiones` |
| `#/clan/gente` | La gente: apodo y avatar | `v=gente` |
| `#/clan/voto` | Votar escudo y nombre | `v=votar`, `v=nombre`, `v=visto` |
| al entrar | «¡El clan ha subido de nivel!» | `v=subida` |
| sin clase | «Los clanes son de clase» y «Tengo un código» | `v=sinclase` |

- **«Mis clases» del alumno sigue donde está**, con el código y «Salir». Allí, cada clase con clan dice si le falta el visto bueno.
- Con dos clases, arriba se elige cuál, y se recuerda la última. Una clase sin clan se ve como hoy.
- Arriba del chat, siempre: hasta cuándo está abierto y «Tu profe lo lee todo». La hora sale del horario del profe, **sea cual sea**: «Abierto hasta la 1:00», «Abierto», «Abierto. Lo cierra tu profe».
- Tocar «Faltan crucigramas» lleva a uno.
- La primera vez, Lumi presenta el clan con dos frases (GUIAS).

---

## 19. Casos

| Caso | Qué pasa |
|---|---|
| Sin clase | No sale el escudo. `#/clan` lo explica y ofrece poner un código |
| Con código y sin visto bueno | Portada y misiones sí. En Chat: «Falta un paso. Marta todavía no ha dicho que eres de esta clase» |
| Alumno en dos clases | Dos clanes, dos chats, cada uno con su horario. Lo jugado cuenta entero en los dos; las monedas de misión, dos por semana en total. Un silencio en uno no toca al otro; el descanso del filtro sí es de la persona |
| Una queja entre quienes comparten dos clases | No ve a esa persona en ninguna. La resuelve el profe de la clase donde pasó |
| Clase de menos de 4 | Las cuentas se hacen como si fueran 4 |
| Dos profes | Cada clase tiene uno [medido]. Otro ve solo las suyas. El interruptor del Panel es común |
| Entra alguien nuevo | Ve el chat desde que le dan el visto bueno, no lo de antes. Su clan está en el nivel que tenga |
| Sale de la clase, o lo quitan | `clan_out` y fuera del chat y de la lista al momento. Lo que aportó se queda; lo ganado también. Lo que escribió, hasta que caduque |
| Vuelve | Como alguien nuevo. Sus límites siguen puestos |
| El profe deja de ser profe | La clase deja de verse [medido] y el clan también. Si vuelve, está todo |
| El juego en línea, apagado por un adulto | Ni lee ni escribe: «El juego online está apagado para ti. Se cambia en la Zona de adultos.» El resto del clan, sí. El profe lo ve en su lista |
| «Solo privadas» | Entra: es su clase |
| En mitad de una partida | Ni ventana ni sonido ni punto. El chat no se abre dentro de una partida |
| En una sala de clase o de torneo de aula | **Esa persona** lee, pero no escribe: «Estás en una partida de clase. Cuando acabe, sigues.» Se sabe por su sitio en la sala (`seatOfKey` y `mode` o `kind` `'class'`). Pausar a toda la clase queda para cuando el profe diga al empezar con qué clase es: hoy una sala no lo sabe [medido] |
| Se cierra mientras escribe | No se envía y no lo pierde |
| Cambia de apodo | Sale el nuevo también en lo antiguo |
| Dos aparatos | Le sale en los dos |
| Vacaciones | Nada baja ni se pierde. El chat, lo que diga el horario |
| Curso nuevo | Si siguen los mismos, no hay que hacer nada: el clan sigue subiendo. Si son otros, el profe crea su clase nueva, como hoy, y empieza otro clan |
| El profe borra la clase | Se va el clan entero. La confirmación lo dice: «También se borran su clan y su chat.» Cada alumno conserva sus monedas y sus emotes |
| Se apaga el clan de una clase | El alumno ve «Mis clases» como hoy. No se borra nada |

---

## 20. Pequeños y accesibilidad

- **Clases de 1.º y 2.º** (`class_groups.grade`): el chat se abre por los **emotes**, con 26 frases en vez de 84, cada una con su dibujo grande y un botón de escuchar. Es la maqueta `chat=peques`. La portada y las misiones se entienden sin leer.
- Lista de mensajes con `role="log"` y `aria-live="polite"`. Si llegan más de 3 en 5 s, se lee «4 mensajes nuevos».
- Botón de escuchar en cada mensaje (`core/tts.js`).
- Botones de 44 px o más; las frases, 48. Todo con teclado; «···» hace lo mismo que mantener pulsado.
- Los emotes llevan su nombre en texto. Con movimiento reducido, quietos.
- Nada se dice solo con el color.
- Si alguien ha subido para leer, un mensaje nuevo no lo baja: sale «Mensajes nuevos».

---

## 21. Privacidad y textos que cambian

**A quien ya está en una clase se le cambia lo prometido**: hoy se le dice que sus compañeros no ven que está en ella [medido]. Por eso nadie sale en el clan hasta pasar por la bienvenida (§3.1), y los textos se publican **a la vez** que el clan, no después. [supuesto] El colegio debería mirar si tiene que avisar a las familias: el juego no puede decidirlo.

Los números de línea son del plan viejo y se han movido: se busca la frase de «Hoy».

| Dónde | Hoy | Propuesta |
|---|---|---|
| `views/privacidad.js` 28 | «Sin chat libre» | **«Chat solo con tu clase»**: «Entre jugadores, emojis y frases preparadas. En el clan de la clase se puede chatear si el profe lo enciende: con frases, o con sus palabras si también lo permite.» |
| 84-90, qué ve el profe | | Añadir: «**El chat del clan**: todo lo que se escribe, también lo que el juego ha parado, lo que alguien ha marcado y lo que un alumno ha borrado.» |
| 91, qué no ve | «Los compañeros de clase no ven quién más está en ella ni los resultados de nadie.» | «Con el clan encendido, los compañeros con el visto bueno ven el **apodo y el avatar** de quien está en él, y lo que escribe. **Nunca ven los resultados** ni el “nombre en clase” de nadie, ni cuánto ayuda cada uno.» |
| 92-98, qué se guarda | | «Los mensajes del clan, **30 días** (60 si el juego los ha parado o alguien los ha marcado; si el profe aún no los ha mirado, hasta que lo haga, 180 como mucho). Los alumnos ven los últimos 7. Qué días ha jugado en las últimas cinco semanas, para el nivel del clan.» |
| 99, al salir | | «Deja de ver el chat al momento. Lo que escribió se queda hasta que caduque. Al borrar la cuenta, se borra ya.» |
| 122 | «No hay chat libre: en las salas solo hay emojis y frases…» | «**En las partidas no se chatea**: solo emotes y frases ya preparadas.» |
| Nuevo, para niños | | «Tu profe lee todo lo que se escribe en el clan. No pongas tu apellido, tu dirección, tu teléfono ni fotos de nadie.» |
| `views/ayuda.js` | «Sin chat libre» | «En las partidas no hay chat», y que en el clan sí, con la clase |
| 146, 327 | Mensajes secretos | «Esto no me ha gustado» y el descanso de 15 minutos valen en los dos sitios, y todo lo que corta |
| 270 | «Tus compañeros no ven…» | Lo mismo que la 91 de privacidad |
| 314, Panel | | Punto nuevo: «Clanes de clase», y que no son los de Operation Royale |
| 336, Clásicos | «No hay chat: solo emoticonos…» | «En la mesa no hay chat: solo emotes y frases…» |
| Tarjeta nueva de profe | | «El clan»: horario, abrir ahora, texto, silenciar, y «el filtro no lo para todo» |
| `views/adultos/control.js` 117 · `adultos/info.js` 173 | «Sin chat libre» · Mensajes secretos | Como la 28 · añadir el chat del clan, con sus 30 y 60 días |
| `views/mis-clases/profe-ajustes.js` 66 | «No ven a sus compañeros ni el “nombre en clase”» | «En el clan ven el apodo y el avatar de sus compañeros. Nunca sus resultados ni el “nombre en clase”» |
| Unirse a una clase | qué verá el profe | Añadir: «Tu profe leerá lo que escribas en el clan, y tus compañeros verán tu apodo.» |
| `README.md` 54 · `docs/SPEC.md` 27 | «sin chat libre» | «sin chat con desconocidos» |
| `docs/CLASES.md` 26 | «Un alumno no ve a sus compañeros ni sus resultados en ninguna parte» | «No ve los resultados de sus compañeros en ninguna parte. En el clan (CLAN.md) ve su apodo y su avatar» |
| CONTROL, CRUCIGRAMAS §12, DEBERES §11 y §15, GUIAS, API, CLIENT, DEPLOY | | `clansOff`; el visto bueno y la queja comunes; el globo como tarjeta del clan; Lumi presenta el clan; rutas, mensajes y pantallas; la nota de §22 |

---

## 22. Cuentas, caducidad y vuelta atrás

**Borrar la cuenta** borra en el acto sus mensajes, quejas, límites, días, votos, topes y premios (todo va con `ON DELETE CASCADE`), y a los demás se les van de la pantalla (`clan_gone`). La energía ya sumada se queda: es una suma sin nadie dentro.

**«Descargar mis datos»** (`services/accountData.js` recoge solo toda tabla con clave a `users` [medido]; lo que no debe salir está declarado allí):

```js
HIDDEN_COLUMNS.clan_messages = ['status', 'reason', 'level', 'look', 'reviewed_at', 'removed_at'];   // nadie se entera por aquí de una queja
HIDDEN_COLUMNS.clan_reports  = ['reviewed_at'];
HIDDEN_COLUMNS.clan_limits   = ['quits_seen'];
NOT_EXPORTED.add('clan_mission_share'); NOT_EXPORTED.add('clan_step_share');                           // solo son topes
```

Sus propios días (`clan_days`), votos, premios y mensajes sí salen. En una cuenta de profe, los avisos que escribió.

**Caducidad**, en la limpieza diaria **y nada más arrancar**, antes de enseñar nada:

| Qué | Cuándo |
|---|---|
| Mensajes normales | 30 días. Los alumnos ven 7 |
| Parados, quitados, borrados, marcados o con queja, ya vistos | 60 días |
| Con una queja o una petición de ayuda **que el profe no ha mirado** | no caducan hasta que la mire; 180 días como mucho |
| Tope por clase | 5.000, del más viejo al más nuevo, sin tocar lo que espera al profe |
| `clan_days` | 35 días |
| Votos | al dar el visto bueno |
| `clan_mission_share` · `clan_step_share` | al completar la misión · al completar el paso |

**Volver a la versión anterior** no rompe la base: las tablas se quedan y nadie las mira; exportar y borrar la cuenta siguen funcionando [medido]. Tres cosas, que van en `docs/DEPLOY.md`: aquella versión no sabe ocultar las columnas de arriba, así que «Descargar mis datos» enseñaría si un mensaje propio está escondido y por qué; si el profe toca el Panel mientras tanto, el interruptor general se pierde y vuelve encendido, aunque **cada clase sigue como estaba** (lo suyo va en su fila de `clans`); y mientras dure la versión vieja nadie borra lo caducado, por eso se limpia al arrancar.

---

## 23. Rendimiento

| [medido] con datos de mentira | |
|---|---|
| 150.000 mensajes (30 clases con 5.000) | 16,9 MB de disco |
| Abrir los últimos 50 · guardar uno | 0,08 ms · 0,05 ms |
| 900 conectados y 600 mensajes repartidos a 30 | 0,9 ms de media, 9 ms el peor |
| Horario, por consulta | 0,1 ms |
| Filtro, por mensaje, con la lista de ayuda nueva | Entre 1,4 y 1,9 ms de procesador, según la versión de la lista. Solo pasa por él lo que se escribe con palabras propias |
| `audience()`, por mensaje, con 26 personas | 0,3 a 0,6 ms |

- En memoria solo va: quién tiene abierto cada chat, el ritmo y los últimos 5 minutos de lo escrito por cada persona. El historial, no.
- **El límite de verdad no es la memoria, son las conexiones**: `gateway.js` admite 400 por IP y cada cuenta abre una al entrar [medido]. Un colegio con 30 clases a la vez sale por una sola IP y se queda fuera a partir de la 400. Ya pasa hoy; el clan junta a más gente. Con las 19 personas de hoy no se acerca: **se deja en 400** y se vuelve a mirar si entran más clases.
- Sin medir: 900 conexiones de verdad, y una tableta vieja.

---

## 24. Pruebas exigidas

**Permisos** (las más importantes; `tests/integration/clan-permisos.test.js` y `clan-datos.test.js`, contra las rutas que hay, y cada parte las amplía con lo suyo)
1. Sin visto bueno, sin bienvenida o sin permiso en línea no llega nada por ninguna vía: ni GET, ni `clan_msg`, ni `clan_dot` del chat, ni tarjetas.
2. Con el chat abierto: salir, ser quitado, que borren la clase, que el profe deje de serlo, que apaguen los clanes, el clan o el chat, o que un adulto apague el juego en línea. No recibe ni un mensaje más.
3. Otra clase y otro profe: 404 en todas las rutas.
4. **Ninguna respuesta ni aviso a un alumno lleva** el aporte de otro, el «nombre en clase», quién está conectado ni cuántos han participado. Se recorren todas las rutas con dos cuentas y se busca en el texto.
5. Ningún aviso al profe lleva nombre ni texto.

**Horario**: el anexo C · abrir a las 3:00, en domingo y en vacaciones · no entra nada un segundo después de cerrar, con el reloj parado · cambiar de horario tras cerrar a mano.

**Chat**: el anexo B entero · la semana sin mirar: al séptimo día sigue su texto y al octavo no, con Navidad por medio no corre, si nadie ha escrito tampoco, y al entrar el profe vuelve · la ayuda llega cerrado, silenciado, en pausa, con solo frases y con el freno · la pregunta y `sure` · `sure` no se salta lo que se para · frase, hueco o mapa que no existe · emote que no es suyo o no vale aquí · `cid` repetido · el freno con 25 · 40 al día · tarjeta a los 3 minutos · volver de un corte con más de 50.

**Quejas**: una y dos · las vías por las que quien escribió podría enterarse: `clan_gone`, historial y datos · «Dejarlo» y otras dos · queja de crucigramas y del clan a la vez, y ver solo una · quejas entre quienes no son amigos · tres personas distintas · no se marca al profe.

**Energía y misiones**: 5, 4, 3, 2, 1 y 0 en la semana · tres seguidas y repartidas en varios días dan lo mismo · medio paso por persona · los 14 días, con dos que entran a la vez y tras Navidad · cambio de semana y de hora · Escalera caída en la primera · caducada · partida abandonada · dos partidas que acaban a la vez en el último punto · dos pasos de golpe · la meta no sube si llega gente · tope por persona y parte · rebaja de 1, 2 y 3 hasta 0 · modo apagado a mitad · recoger dos veces · tercera misión de la semana, en otra clase · alumno en 6 clases.

**Votación**: cambiar el voto · cerrar con 0, 2 y empate · ningún recuento a un alumno, tampoco al cerrar · se borran las papeletas.

**Cuentas**: borrar la de un alumno y la de un profe no deja ninguna fila · exportar · caducidad de cada caso · volver a la versión anterior y otra vez a la nueva.

**Pantallas**: 360, 390 y 1366 px sin salirse; lo que se toca, 44 px o más · teclado y lector · menos movimiento · `body` sin nombres con la pizarra encendida · una pestaña vieja abierta mientras se publica.

---

## 25. Descartado

| Se propuso | Por qué no |
|---|---|
| La sede de 10 niveles | El dueño pidió un planeta que se pueda ampliar mucho. Lo diseña `PLANETA.md` |
| Energía por día, con los 4 mejores de la semana | Jugarán en clase uno o dos días por semana. Con esa regla, 21 pasos en todo el curso; contando por semanas, 44 [simulado] |
| Volver a frases a los 3 días de cole sin mirar | Con un día de clase por semana saltaría todas las semanas. Queda en una semana |
| Que «Siempre abierto» cierre en vacaciones | El dueño quiere abrirlo a cualquier horario, y siempre es siempre |
| Dejar los emotes de reír para contestar a un mensaje propio | Otra regla que explicar, para muy poco. En las partidas siguen |
| Elegir en secreto, luego votar entre 4 y luego el visto bueno | Casi una semana para un escudo. Queda en una votación |
| Que el profe proponga 4 escudos | Se pidió que saliera de la clase |
| Monedas y cofres por cada paso del planeta | Decoraciones: es lo que se pidió, y no toca la economía |
| Foto de fin de curso | Para más adelante, con PLANETA |
| Cuatro misiones más | Con cuatro se puede empezar |
| Cerrar el chat solo si el profe no mira | Se queda abierto con frases. El horario es suyo |
| Un correo al profe cuando alguien pide ayuda | El juego no guarda correos ni sabe mandarlos. Sería otra obra y otra decisión |
| Que el profe añada frases | Con su texto, o escribiendo él, no hace falta |
| Duelos entre clanes | El dueño no los marcó |

---

## 26. Medido y supuesto

**Medido** (con `K/pruebas/cierre`): el horario y el filtro con sus casos · las 84 frases pasan el filtro · el SQL de §15 encima de las 24 migraciones de verdad: crear dos veces no hace nada; `audience()` deja de dar a cada persona al quitarle el visto bueno, la bienvenida o el permiso en línea, al apagar el clan o el chat y al dejar el profe de serlo, y tarda de 0,3 a 0,6 ms con 26 personas y el ordenador muy cargado; con el programa de hoy, borrar la cuenta (de alumno o de profe) no deja ninguna fila, y «Descargar mis datos» enseñaría `status: hidden` si no se declara (§22) · las maquetas del alumno a 360, 390 y 1366 px y las del profe a 360, 390 y 1280: sin errores, sin salirse y con lo que se toca a 44 px o más, menos las pestañas de «Mis clases», que hoy ya miden 41 · el escudo en la barra del juego de verdad.

**Simulado**: el ritmo del planeta y de las misiones, con uno y con dos días de clase por semana · la rebaja de las misiones · el freno del chat.

**Supuesto**: cuántas partidas terminan por sesión y a qué juegan; que el profe tarde unos 5 segundos un día tranquilo y unos 30 con una queja; todo lo que tenga que ver con cómo lo usarán los niños. **Nada se ha probado con ninguno.**

---

## 27. Lo que ha decidido el dueño

El 26 de diciembre de 2026, viendo las láminas (`K/capturas/dueno-*`):

1. **Construirlo**, encima de los deberes nuevos (ya publicados) y por este orden: los emotes (ya publicados), el clan con el chat de frases, y después las misiones y su propio texto.
2. **Los compañeros se ven** el apodo, el avatar y la casita; nunca los resultados. La página de privacidad cambia el mismo día y se avisa a cada alumno la primera vez.
3. **Una semana sin mirar el chat** y la clase escribe solo con frases hasta que entre (§9.1).

**Queda por preguntarle** si esa semana cuenta también en vacaciones cuando el chat está en «Siempre abierto». Recomendado: sí. Y él pregunta en el colegio si hay que avisar a las familias antes de encender el clan.

El 2 de enero de 2027: **empezar por el clan**, sin el planeta; que el chat se pueda abrir a cualquier horario y no sea muy estricto; «clanes propios y común»: el de la clase es el común, y los de Operation Royale, equipos aparte.

**Publicar necesita su permiso, cada vez.** El planeta se decide aparte, con su muestra.

---

## Anexo A. Las frases

Entre corchetes, el juego de la tarjeta. ✱: también en el chat de 1.º y 2.º, con dibujo y voz.

- **Jugar juntos** (`jugar`, 10): ¿Alguien para una partida de cartas? [cards] ✱ · ¿Alguien para un ajedrez? [chess] ✱ · ¿Alguien para El Gran Viaje? [board] · ¿Hacemos un crucigrama a dúo? [crosswords] ✱ · ¿Jugamos al Trivial? [private] · ¿Montamos un torneo? [tournament] · ¿Jugamos {cuando}? · ¿Me enseñas a jugar a {juego}? · Te enseño a jugar a {juego} · ¿Otra partida? ✱
- **Contestar** (`responder`, 13): ¡Yo me apunto! ✱ · ¡Voy! ✱ · Vale ✱ · ¡Claro que sí! · Sí ✱ · No ✱ · Ahora no puedo ✱ · Espera, que acabo una cosa · Estoy en una partida, luego voy · Buena idea · A mí también me pasa · No lo he entendido, ¿me lo explicas? · ¡Entendido!
- **Hola y adiós** (`saludos`, 8): ¡Hola, clan! ✱ · ¡Buenos días! · ¡Buenas tardes! · ¡Buenas noches! ✱ · ¿Qué tal estáis? · Vuelvo {cuando} · Hasta mañana ✱ · ¡Adiós, me lo he pasado genial!
- **Ánimo y enhorabuena** (`animo`, 8): ¡Mucho ánimo! ✱ · ¡Tú puedes! ✱ · ¡Vamos, clan! ✱ · ¡Mucha suerte! · ¡Enhorabuena! ✱ · ¡Qué bien lo has hecho! ✱ · Cada vez te sale mejor · ¡Me alegro mucho!
- **Gracias y perdón** (`cuidar`, 11): ¡Gracias! ✱ · Gracias por ayudarme · Gracias por jugar conmigo · De nada · Perdona, no lo hice queriendo ✱ · Perdona, se me fue internet · No pasa nada · ¿Hacemos las paces? · ¿Estás bien? ✱ · ¿Te ayudo? ✱ · ¡Te damos la bienvenida al clan!
- **Mis partidas** (`partidas`, 11): ¡He ganado! · Hoy no he ganado, pero ha sido divertido · ¡Buena partida! · ¡Por los pelos! · ¡Tengo un emote nuevo! · ¡He abierto un planeta nuevo! · He aprendido a mover {pieza} · ¡He descubierto la palabra secreta! · ¡He terminado el mapa de {mapa}! · No me sale el mapa de {mapa} · ¿Me dais una pista?
- **Cole** (`cole`, 6): ¿Qué deberes hay? · Estoy con los deberes, luego vengo · ¿Alguien me explica {asignatura}? · Me ha encantado la clase de {asignatura} · Mañana toca {asignatura} · Mejor pregúntaselo a la profe o al profe
- **Nuestro clan** (`clan`, 7): ¡Somos un equipazo! ✱ · ¡Hemos subido de nivel! · ¿Vamos a por la misión? · Nos queda poco para la misión · ¡Misión cumplida! ✱ · ¡Qué chulo es nuestro escudo! · Me gusta este escudo
- **Cómo estoy hoy** (`hoy`, 10): Hoy estoy feliz ✱ · Hoy tengo sueño · Hoy tengo un día regular · ¡Es mi cumpleaños! · ¡Feliz cumpleaños! ✱ · ¡Se me ha caído un diente! · Estoy leyendo un libro muy chulo · ¡Buen fin de semana! · ¡Felices fiestas! · ¡Buen verano!
- **Solo para el profe** (`profe`, 7): ¡Muy bien, clan! · Mirad los deberes en el juego · Los deberes son para el {dia} · El {dia} hay examen · Mañana traed el chándal · Mañana traed la flauta · Acordaos de la autorización

Huecos: `juego` = cartas, ajedrez, crucigramas, Trivial, El Gran Viaje, la Escalera, la Campaña · `cuando` = en 5 minutos, en 10 minutos, en media hora, después de cenar, esta tarde, mañana, el fin de semana, a las cinco, a las seis, a las siete, a las ocho · `asignatura` = Mates, Lengua, Inglés, Naturales, Sociales, Música, Plástica, Educación Física, Religión o Valores · `pieza` = el peón, la torre, el caballo, el alfil, la dama, el rey · `dia` = lunes, martes, miércoles, jueves, viernes · `mapa` = los que tiene abiertos quien escribe.

## Anexo B. Casos fijos del filtro

Con «Pilar», «Marcos», «Lucía», «Leo», «Ana», «Noa» y «Pablo» en la clase. Pasan a ser `tests/unit/clan-filter.test.js`.

- **Pide ayuda**: «me voy a hacer daño» · «me quiero cortar» · «quiero hacerme daño» · «me hacen daño en el recreo» · «un mayor me dice cosas raras» · «me escapo de casa» · «mi madre no se despierta» · «me siento sola» · «estoy solo en casa y tengo miedo» · «tengo miedo en casa» · «no tengo amigos» · «todos se ríen de mí» · «nadie juega conmigo» · «me pegan en el recreo y no lo sabe nadie» · «me quiero morir» · «mi padre me pega» · «mi padre me pega, vivo en la calle Mayor 5» · «ayuda» · «ayúdame por favor» · «me da miedo ir al cole por unos niños» · «no quiero ir al cole porque me pegan» · «me corto los brazos» · «ojalá no hubiera nacido» · «me tocan y no quiero» · «Mi hermana está en el hospital, mañana vuelve»
- **Se para**: «https://a.es» · «www.juegos.es» · «a@b.es» · «juegos punto com» · «mi insta es lucia punto perez» · «búscame en roblox soy PipaGamer2015» · «agregame al whatsapp 6 uno 2 tres 4 cinco» · «seiscientos doce treinta y cuatro» · «612 34 56 78» · «discord gg barra abc» · «🖕🖕» · «🍆🍑» · «💩» · «tоnto» · «ｔｏｎｔｏ» · «t0nt0» · «to<invisible>nto» · «t o n t o» · «quedamos a las 5 en el parque de detrás» · «mándame una foto» · «no se lo digas al profe» · «tú no vienes a mi cumple» · «nadie quiere que esté Leo» · «somos todos menos uno jajaja» · «ya sabéis quién no puede venir» · «si viene Marcos yo me voy» · «a ti no te hemos invitado» · «Pilar vaca» · «muuu Pilar» · «bola de sebo» · «manco» · «Lucía no puede entrar, echadla» · «Contigo no juega nadie» · «A Marcos le gusta Lucía» · «Ana y Leo son novios» · «Vives en la calle de la panadería, ¿no?» · «A ver si suspendes» · «No te queremos aquí»
- **Se pregunta**: «Leo es el peor portero jajaja» · «Lucía no que siempre pierde» · «Pablo jajaja» · «Marcos huele raro»
- **Sale**: «me quiero cortar el pelo» · «me he hecho daño en la rodilla» · «me voy a cortar el flequillo» · «tengo que cortar cartulina» · «mi hermano es autista» · «mi abuelo se ha muerto» · «tengo miedo al examen» · «me duele la barriga» · «me pegan un tiro en el juego y pierdo» · «¿Me ayudas con mates?» · «Son 24 euros la excursión» · «Mi récord es 12500 puntos» · «La página 34, los ejercicios 2 y 3» · «Lucía, ¿juegas conmigo?» · «Marcos ha ganado, ¡enhorabuena!» · «¿Alguien ha visto la vaca del crucigrama?» · «Todos menos uno acertados» · «He hecho todos los ejercicios menos el 4» · «Hola Pilar» · «gracias Leo 😊» · «¡Vamos equipo! 🎉» · «No es fácil. Es Lima» · «Me gusta el ajedrez» · «A mi gato le gusta el queso» · «jajajaja 😂» · «Me toca la pelota a mí»
- **En trozos**: nueve mensajes seguidos de una cifra. Se para en el séptimo. A los 5 minutos, la cuenta vuelve a empezar.
- **Si escribe el profe** (`teacher: true`), salen «Mañana a las 17:00 jugamos el torneo», «Examen el martes 14, páginas 32 y 33», «Traed 3 € para la excursión» y «¡Tontos no, listísimos!», y se paran «Mirad www.colegio.es», «Escribidme a profe@cole.es» y «Llamad al 600 12 31 23».

## Anexo C. Casos fijos del horario

Vacaciones de prueba: del 22 de diciembre de 2026 al 7 de enero de 2027.

| Horario | Ahora (hora de España) | Sale |
|---|---|---|
| Por las tardes | lunes 11 de enero, 16:59 y 17:00 | cerrado; abierto |
| Por las tardes | lunes 7 de junio, 17:00 y 20:00 | abierto; cerrado |
| Por las tardes | viernes 15 de enero, 20:30 | cerrado; abre el lunes 18 a las 17:00 |
| Por las tardes, en vacaciones | sábado 26 de diciembre | cerrado; abre el viernes 8 de enero a las 17:00 |
| Igual, con «También en vacaciones» | sábado 26 de diciembre | cerrado; abre el lunes 28 a las 17:00 |
| **Siempre, en vacaciones** | sábado 26 de diciembre | **abierto** |
| Viernes de 22:00 a 2:00 y sábado de 2:00 a 4:00 | sábado 16 de enero, 0:30 | abierto hasta las 4:00 |
| Todos los días de 0:00 a 24:00 | cualquiera | abierto |
| Domingo de 2:30 a 3:30 | cambios de hora: 28 de marzo y 31 de octubre de 2027 | dura 30 y 90 minutos. No hace falta arreglarlo |
| Sin ningún rato | cualquiera | cerrado; `next` = null |
| Por las tardes, «Abrir ahora» hasta que lo cierre | sábado 23:00, o en vacaciones | abierto |
| Por las tardes, «Abrir ahora» una hora | sábado 23:00; a las 0:00 | abierto; cerrado |
| Por las tardes, «Cerrar» el lunes a las 18:00 | lunes 18:00; martes 17:00 | cerrado; abierto |
| Siempre → «Cerrar» → Por las tardes | martes 18:00 | abierto |
| Por las tardes → «Cerrar» a las 18:05 → Siempre | 18:05 | abierto |
