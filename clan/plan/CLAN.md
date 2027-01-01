# El clan, para quien juega

> **Ya no manda este plan: mandan `proyecto/docs/CLAN.md` y, para el planeta, `docs/PLANETA.md`.** Se guarda por las razones y las medidas. Ha cambiado: la sede de 10 niveles es ahora el planeta, con zona común y rincón propio · la energía se cuenta por partidas de la semana, porque jugarán en clase uno o dos días · cada paso da decoraciones, no monedas · una sola votación para escudo y nombre · 4 misiones en vez de 8 · sin foto de fin de curso · migración 610.

Diseño, sin construir. **[C]** = comprobado: leído en el código, medido o visto en una captura. **[S]** = supuesto o propuesta.
El chat por dentro y la parte del profe están en `K/plan/CHAT.md`; los emotes, en `K/plan/EMOTES.md`. Aquí no se repiten.
Pantallas: `node K/maquetas/clan-servir.mjs 5934` y abrir `/maquetas/clan-indice.html`. Capturas: `K/capturas/clan-*.png`.

## 0. En diez líneas

1. **El clan es la clase.** No hay que crearlo ni apuntarse: cada clase de «Mis clases» tiene el suyo.
2. Para el alumno, «Mi clan» **sustituye** a «Mis clases». El profe sigue teniendo «Mis clases», con una pestaña «Clan».
3. Se entra tocando el **escudo**, que está siempre en la barra de arriba de los tres juegos.
4. Dentro hay tres cosas: **Sede, Chat y Misiones**. En el ordenador se ven las tres a la vez.
5. La sede es una isla en el espacio que crece en **10 niveles**. Nunca baja ni se estropea.
6. Sube terminando partidas de **cualquier** juego. Cuenta terminar, no acertar.
7. Una clase de 8 y otra de 28 suben al mismo ritmo, y nadie puede subirla en solitario.
8. Siempre hay **tres misiones** para toda la clase. Premio igual para cada persona y un adorno para la sede.
9. El globo de los deberes es una de esas tres misiones: no compite con nada.
10. En ningún sitio sale quién ha puesto cuánto, ni cuántas personas han participado.

## 1. Una sola cosa, no tres

| Hoy | Con el clan |
|---|---|
| `#/mis-clases` del alumno: agenda, clases, salir, código [C] | `#/clan`. La dirección vieja lleva a la nueva |
| Agenda de deberes, `#/deberes` [C] | Igual. Se llega también desde el botón «Deberes» del clan |
| «Mis clases» del profe | Igual, con la pestaña «Clan» |
| Globo de la clase, en la agenda y en «Mis clases» [C] | Misión del clan y, en la agenda, igual que ahora |
| Meta de la temporada, en Inicio, Mis clases y pizarra [C, diseño] | Misión del clan. El aviso de Inicio y la pizarra siguen |

- Junto al nombre del clan **siempre** va el de la clase: «Zorro Estelar · 4.º B · con Marta». Así nadie duda de qué es.
- La rueda de arriba a la derecha abre «Mi clase»: ver el código, salir, y «Tengo otro código». Las confirmaciones de salir, las de ahora.
- **Solo hay una barra**: la del nivel. Misiones y globo dan adornos y monedas; no tienen nivel propio.

### El globo y la temporada

Las tres misiones ocupan huecos fijos:

| Hueco | Qué hay | Si no |
|---|---|---|
| Grande | La meta de la temporada, cuando hay temporada | Una misión larga |
| Deberes | El globo, si el profe lo ha encendido | Una misión normal |
| Normal | Una misión corta | |

- El globo conserva todas sus reglas (deberes terminados, cinco aspectos, sin números, se mira de noche, 40 monedas) [C]. No hay ninguna otra misión de deberes.
- El globo se ve amarrado en el puerto de la sede desde el nivel 7; antes, solo en su tarjeta.
- La meta de temporada conserva su cuenta y su premio. Además viste la sede mientras dura: banderines en Carnaval, nieve en invierno. Al acabar, se quita la decoración y **queda un recuerdo** en el álbum de la sede.
- El contrato de deberes dice que globo y meta de temporada no vayan «en el mismo recuadro». Se cumple: son dos tarjetas. Pero ahora sí salen en la misma lista, y conviene anotarlo en `DEBERES.md`.

## 2. Por dónde se entra

- **Móvil, los tres juegos**: el escudo en la barra de arriba, entre «Cambiar de juego» y la racha. El menú de abajo ya tiene 5 o 6 sitios y no admite otro [C].
- **Ordenador**: «Mi clan», en el lateral, encima de «Cambiar de juego».
- **Portal** (`#/juegos`): el botón «Tengo un código» pasa a ser «Mi clan» con su escudo si ya estás en una clase.
- Un punto rojo si hay algo nuevo: mensajes, premio por recoger, votación abierta. Sin número, sin ventana y **nunca durante una partida**.
- [C] Medido metiendo el escudo en el juego de verdad: a 390 y 360 px cabe con 3 cifras de monedas. **Con 12.480 monedas y la racha se sale 9 px** a 390. Arreglo propuesto: con 5 cifras, escribir «12,4 mil» en el móvil. Falta probarlo.

## 3. La sede y los niveles

| Nivel | Se llama | Qué aparece | Regalo para cada persona |
|---|---|---|---|
| 1 | El aterrizaje | Cápsula y bandera | |
| 2 | Las primeras luces | Farolas y camino | 60 monedas |
| 3 | El huerto | Invernadero | Marco «Nuestra bandera» |
| 4 | El observatorio | Cúpula: los planetas del Trivial | Cofre de plata |
| 5 | La torre de las palabras | Torre de letras: Crucigramas | Escudo de **oro** y 60 monedas |
| 6 | La casa de los juegos | Cartas y torre de ajedrez: Clásicos | Emote del clan (por dibujar) |
| 7 | El puerto | Cohete y amarre del globo | Cofre de plata y 60 monedas |
| 8 | La plaza | Fuente y vecinos | Fondo «La plaza» |
| 9 | El faro | Faro encendido | Cofre de plata y 60 monedas |
| 10 | La ciudad de las estrellas | Arco de luz y dos islas | Escudo de **cristal**, un avatar y un título |

- Cada juego grande tiene su edificio. Tocar un edificio lleva a ese juego.
- **Después del 10** la barra sigue: cada vez que se llena, la clase elige entre tres adornos y cada persona recibe 40 monedas. No hay nivel 11.
- El borde del escudo dice el nivel: plata del 1 al 4, oro del 5 al 9, cristal en el 10.
- Los premios esperan en el clan hasta que cada uno entre. No caducan.
- Subir de nivel se celebra al entrar en el clan, una vez.
- **Quien llega a mitad de curso**: recibe marcos, fondos y emotes de los niveles ya logrados, cuando tiene el visto bueno y ha terminado una partida. Las monedas y cofres, solo desde que entró. Así unirse a muchas clases no da monedas.
- Lo ganado es para siempre, aunque salga de la clase.

## 4. Cómo sube, y por qué es justo

**Energía por terminar partidas**, del juego que sea:

| Partida terminada hoy | Energía |
|---|---|
| Primera | 3 |
| Segunda | 2 |
| Tercera | 1 |
| Las demás | 0 |

- Cuentan los **4 mejores días de la semana** de cada persona. Jugar 7 días no da más que jugar 4: no hay obligación diaria.
- Cuenta cualquier modo que se termine: partida del Trivial, nivel de la Campaña, Escalera, reto diario, crucigrama, La Última Carta, ajedrez, El Gran Viaje, torneo, repaso o una parada de deberes. Ganar o perder da igual. Abandonar no cuenta.
- **Lo que pide cada nivel**, por persona activa: 6, 10, 16, 22, 28, 34, 42, 50 y 58. «Activa» es quien ha jugado algo en los últimos 21 días, con un mínimo de 4 personas. Se fija al empezar el nivel y luego solo puede bajar: nadie estorba por jugar poco, y si alguien nuevo llega no aleja la meta.

[C] Simulado con clases inventadas (`K/pruebas/alumno/ritmo.mjs`). **Los hábitos son supuestos, no datos del colegio**:

| Cuánto juega la clase | Nivel 10, clase de 4 / 8 / 15 / 28 | Quien más pone, frente a la media |
|---|---|---|
| Poco, 1,5 días por semana | semana 31 / 34 / 32 / 33 | 1,7 a 2,2 veces |
| Normal, 3 días | 20 / 20 / 20 / 20 | 1,4 a 1,7 veces |
| Mucho, 4,5 días | 15 / 15 / 15 / 15 | 1,2 a 1,3 veces |

- Un niño jugando a tope él solo tardaría **10 semanas** en sacar el nivel 2 con una clase de 28 activos. En la práctica no puede hacerlo todo.
- **Lo que ve cada uno de lo suyo**: tres rayos, «Hoy ya has dado energía 2 veces». Al acabarse: «Hoy ya has ayudado todo lo que se puede. Si sigues jugando, es por gusto.» Si no ha jugado: «Tu primera partida de hoy da más energía.» Sin historial ni semana.
- **Lo que ve de los demás**: solo la barra común. Ni nombres ni «han participado 12 de 28». Tampoco lo ve el profe en esta pantalla.
- La barra no se mueve en directo: se pone al día al entrar. En una clase pequeña, verla moverse diría quién está jugando.

## 5. Misiones

Premio de siempre: **40 monedas para cada persona y un adorno para la sede**. Cada niño cobra como mucho 2 por semana, sumando todos sus clanes; las siguientes dan el adorno.

| Misión | Mezcla | Meta para 28 activos [S] | Adorno |
|---|---|---|---|
| Triatlón de juegos | Trivial, Crucigramas y Clásicos | 28 partidas de cada uno | Tobogán |
| La vuelta a la galaxia | Aciertos en 8 planetas | 40 en cada uno | Antena |
| Un poco de todo | Álbum de 9 modos: que alguien termine cada uno | 9 casillas | Estatua |
| Letras y torres | Crucigramas y ajedrez, lección o partida | 25 y 25 | Cristales |
| Cabeza y cartas | Operaciones de La Última Carta y Númerix | 200 | Robot |
| Subir juntos | Peldaños de la Escalera y estrellas de Campaña | 180 | Árbol |
| De viaje | El Gran Viaje y crucigramas a dúo o carrera | 20 | Farolillos |
| Repaso en equipo | Preguntas falladas que ahora salen | 80 | Biblioteca |

Reglas:

- **Siempre posibles de dos maneras**, solo con lo que el profe tiene encendido y sin necesitar online ni un curso concreto. Si apaga un modo a mitad, esa parte se da por hecha.
- La meta va con las personas activas. **Lo de cada niño cuenta hasta tres veces lo que le tocaría**: ayuda mucho, pero no la termina solo. Al llegar al tope lo ve únicamente él: «Has ayudado un montón. Ahora faltan los demás juegos.»
- **Sin fecha límite.** Si pasa de dos semanas, cada lunes baja una cuarta parte de lo que falta. Toda misión acaba saliendo.
- Al completarla entra otra al día siguiente. No se repite ninguna de las tres últimas.
- Se dice **qué falta**, nunca quién: «Faltan crucigramas». Con botón para ir a hacer uno.
- La primera misión completada regala también el emote «¡Equipo!» (`pina`, en `EMOTES.md`).
- Por escribir en el chat no se gana nada, ni aquí ni en la barra.
- No he simulado los ritmos de las misiones: hay que ajustarlos con cuentas de prueba.

## 6. Escudo y nombre

24 escudos y 24 nombres ya hechos. Nadie escribe ni sube nada, así que no hay nada que revisar.

1. **Elegid.** Cada uno elige un escudo y un nombre. Nadie ve lo de los demás. Tres días, o lo que diga el profe.
2. **Votad.** Los 4 escudos y los 4 nombres más elegidos. Voto secreto, se puede cambiar. No se enseñan recuentos: así no gana lo que va ganando.
3. **Visto bueno.** El profe acepta o elige otro finalista. En la sede se iza la bandera.

- Quien vota necesita el visto bueno del profe, para que no vote alguien de fuera que tenga el código.
- Empate: decide el profe. Con menos de 3 votos, también.
- El profe puede hacerlo todo en clase en cinco minutos, con la pizarra, o ponerlo él.
- Mientras tanto hay escudo de salida (una estrella) y se llama «Clan de 4.º B».
- Se cambia cuando el profe abra otra votación. Los votos se borran al cerrar.
- Dos clases pueden coincidir en escudo: el nombre de la clase las distingue.
- Los nombres evitan los de los guías, equipos y personas. **He quitado la ballena azul**, por ser el nombre de un reto dañino conocido.

## 7. El chat, visto desde el clan

Lo manda `CHAT.md`. Dibujado: con frases, con su texto, cerrado, en pausa y sin el visto bueno.

- Arriba, siempre: hasta cuándo está abierto y «Tu profe lo lee todo». La hora sale del horario que ponga el profe, **sea cual sea**: «Abierto hasta la 1:00», «Abierto siempre», «Abierto. Lo cierra tu profe».
- Cerrado se puede leer. «Quiero hablar con mi profe» está siempre.
- Mensajes del clan en el chat, como mucho uno al día y sin nombres: «¡El clan ha subido al nivel 6!».
- **La gente del clan**: apodo y avatar, por orden alfabético. Sin nivel, sin quién está conectado, sin aportes. Solo la ve quien tiene el visto bueno, y quien aún no ha pasado por la pantalla de bienvenida no sale en ella.

## 8. Casos

| Caso | Qué pasa |
|---|---|
| Sin clase | No sale el escudo. `#/clan` enseña la sede y «Tengo un código». No hay clanes entre desconocidos |
| Dos clases | Dos clanes. Se elige arriba, y se recuerda el último. Lo jugado cuenta entero en los dos |
| Clase de menos de 4 | Funciona con meta de 4. El globo necesita 8 [C], así que ahí va una misión normal |
| Acaba de unirse, sin visto bueno | Sede y misiones sí; chat, gente y votación no |
| Sale de la clase | Se va del clan al momento. Lo que aportó se queda; lo ganado, también |
| Borra la cuenta | Se borran sus días, votos, topes y premios. La suma común se queda, sin nada que lleve a él |
| **Vacaciones** | No pasa nada: ni baja ni se pierde. Quien juegue sigue sumando. Las semanas de vacaciones que puso el profe no cuentan para la rebaja de los lunes, porque nadie va tarde |
| **Curso nuevo** | El profe elige: «Siguen los mismos» (el clan sigue) o «Son otros» (la sede se guarda en una foto y empieza otra). A quien se va le queda un recuerdo en el perfil |
| El profe borra la clase | Se borra el clan. Se avisa antes. Cada niño conserva lo ganado |
| El profe no quiere clan en una clase | Lo apaga en esa clase. El alumno ve la clase como hoy |
| Todo apagado en el Panel (`clansOn`) | No hay escudo y `#/mis-clases` funciona como hoy |
| Solo el chat apagado | La sede y las misiones siguen; no sale la pestaña Chat |

## 9. Para construirlo

**Se aprovecha** [C]: `class_groups` y su visto bueno; `services/events.js`, que ya avisa de cada partida terminada en los tres juegos; `isPossible` de las misiones, para no pedir lo apagado; vacaciones del profe; cofres, catálogo y `store`; el globo y su dibujo; `ui/chrome.js` para la entrada.

**Nuevo**: `services/clan.js` (escucha eventos), `data/clanMissions.js`, `views/clan/`, `art/clan/` (sede y escudos: las maquetas son ya ese dibujo). Migración **600** en adelante; la 590 es del chat.

```
clans(group_id PK, on, shield, name, level, energy, cost_people, course, …)
clan_days(user_id, day, games)                   -- por persona, no por clan; se borra al cerrar la semana
clan_missions(id, group_id, slot, mission, goal, progress, started_at, done_at)
clan_mission_share(mission_id, user_id, amount)  -- solo para el tope; se borra al completarla; no sale por ninguna ruta
clan_ornaments(group_id, ornament, got_at)
clan_rewards(group_id, user_id, ref, claimed_at) -- única por persona y premio
clan_votes(group_id, round, user_id, shield, name) -- se borra al cerrar
```

- Rutas: `GET /api/clan`, `GET /api/clan/:id`, `GET /api/clan/:id/people`, `POST /api/clan/:id/claim`, `POST /api/clan/:id/vote`. Del profe, bajo `/api/groups/:id/clan`.
- `/api/me` lleva solo id, escudo, nivel y si hay punto. Aviso por ws: `clan_dot {groupId}`, sin contenido.
- Ninguna respuesta a un alumno lleva el aporte de otro. **Es la prueba más importante**, junto con cobrar dos veces y dos partidas que acaban a la vez en el último punto.
- [C] Peso: el código de la sede y los escudos ocupa 12,4 KB comprimido. La sede en el nivel 10 son 1.276 elementos y tardó unos 100 ms en pintarse en un ordenador muy cargado. No lo he medido en una tableta vieja: fuera de pantalla hay que parar la animación, y con «menos movimiento», dejarla quieta.

Orden: sede, niveles y entrada → misiones → escudo y votación → chat (lo suyo) → temporada.

## 10. Contratos que cambian

| Documento | Hoy [C] | Cambia |
|---|---|---|
| CLASES §1 | «Un alumno no ve a sus compañeros ni sus resultados en ninguna parte» | Ve apodo y avatar. Resultados, nunca |
| CLASES, unirse | Avisa de lo que verá el profe | Añade lo que verán los compañeros (texto en `CHAT.md` §15) |
| DEBERES §11 y §15 | Globo en «Mis clases»; `#/mis-clases` | Es una misión del clan; esa dirección lleva a `#/clan` |
| TEMPORADAS, meta de clase | Tarjeta en «Mis clases» | Es la misión grande del clan |
| CLIENT, API, GUIAS | | Barra de arriba, rutas nuevas, y Lumi presentando el clan la primera vez |

## 11. Comprobado y sin comprobar

- [C] Las capturas están miradas a 390×844 y 1366×768. A 360, 390 y 1366 px nada se sale por los lados y todo lo que se toca mide 44 px o más. Se midió en sede, chat, misiones, gente, elegir y votar.
- [C] Las entradas están puestas encima del juego real, no dibujadas.
- [S] Son maquetas: los botones no hacen nada. Los nombres, mensajes y avances son inventados.
- [S] No están dibujados: los adornos Farolillos y Biblioteca, elegir adorno, la foto de fin de curso, dos clanes, la temporada vistiendo la sede ni la ventana «Mi clase».
- [S] Nada se ha probado con niños. Los ritmos y las metas son la primera propuesta.
