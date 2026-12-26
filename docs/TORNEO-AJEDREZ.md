# Torneo de ajedrez: el contrato

Mandan, por encima de este documento, el encargo del dueño y, en lo que aquí no se diga, `AJEDREZ.md`, `CLASICOS.md`, `TORNEO.md` y `AULA.md`.
Marcas: **[medido]** en este ordenador · **[simulado]** con partidas jugadas por un modelo, no por niños (§4.9) · **[leído]** en el código · **[pendiente]** nadie lo ha probado. Sin marca, es una decisión.

## 1. Qué es

Desde el menú del Ajedrez, un docente monta un torneo para su clase (de 4 a 40, con pizarra) o alguien lo monta con sus amigos (de 4 a 16, con código). Todos juegan todas las rondas. Las dos personas que van delante juegan la **Gran Final** y quien la gana se lleva **la** Copa de Ajedrez: hay un solo campeón o campeona, siempre.

En una frase para niños: «En cada ronda juegas con alguien que va parecido. Las dos personas con más puntos juegan la Gran Final.»

| | **Por jornadas** (la que se propone en clase) | **Hoy** |
|---|---|---|
| Ritmo | dos rondas cada día (o una); se guarda y sigue otro día | todo seguido, ajustado a la hora de acabar |
| Minutos por persona | 7; en la Gran Final, 10 | 5 |
| Con 19 personas | **3 días de clase**: 2 rondas, 2 rondas y la final; unos 35 minutos cada día | 4 rondas y la final, unos 66 minutos; en 55, 3 rondas y la final |

Son **el mismo torneo**: solo cambia si después de una ronda viene otra o se cierra hasta otro día. Por eso, a un torneo de «Hoy» que se queda sin tiempo le basta «Acabar por hoy».

## 2. Qué entra y qué no

**Entra**: crear, entrar, rondas, mesas, pizarra, mandos del docente, final, ceremonia, vitrina, jornadas, faltas, altas y bajas, reinicios.
**No entra**: rivales de mentira · eliminatorias · clasificación con puntuación tipo Elo · torneos entre colegios · invitados sin cuenta · apuntar las jugadas a mano · torneo sin reloj (no habría quien cerrase una ronda: con partidas sin reloj, una de cada diez rondas pasa de 46 minutos **[simulado]**).

## 3. Palabras

| Se dice | No se dice |
|---|---|
| torneo, ronda, puntos | suizo, fase, tabla, liguilla |
| **tablero 6**, la partida de Nebu y Canela | mesa 6: en un aula, la mesa es el pupitre, y nadie tiene que levantarse |
| «Tablas: empate», ½ punto | tablas a secas la primera vez |
| «Descansas esta ronda. +1 punto» | bye, libre, sin rival |
| «La Gran Final», «otra partida cortita» | desempate armagedón, blitz |
| «La Copa es para Marea» | «has perdido», eliminado, último, derrota, trofeo |
| dama, comer, blancas, negras | reina, capturar |
| medalla de plata, medalla de bronce | segundo ganador |

Sin dar por hecho niño o niña: «Has ganado la Gran Final», «quien ha ganado». En este documento y en el código, «mesa» es la mesa de `tableRooms`; en pantalla, siempre «tablero» o «partida».

## 4. Reglas

Función pura en `shared/clasicos/ajedrez/torneo.js`; el modelo, probado, es `pruebas/reglas/reglas-torneo.mjs`.

### 4.1 Puntos
Ganar, 1. Tablas, ½. Descansar, 1. No jugar una ronda (falta, llegó después, se fue), ½: como unas tablas, así quien falta un día no pierde nada importante. Una partida a medias vale ½ a cada cual mientras no acabe. Se guardan en **medios** (2, 1, 0) para no comparar decimales.
**Todo sale de la lista de partidas.** Los puntos no se guardan: se cuentan. Cambiar un resultado o borrar una cuenta no puede dejar nada descuadrado.
**Una falta no tiene línea en la base.** Al leerla se rehacen, siempre, con `fromBase(gente, filas, rondas)`; y las cuentas van en dos vueltas, primero los puntos de todo el mundo y luego la fuerza de los rivales. En el primer borrador iban en una y la final podía cambiar según el orden en que se leyera a la gente (en 82 de 1500 torneos). Corregido: 0 de 1500, y `comprueba.mjs` lo mira con las filas y la gente revueltas **[medido]**.
Perder da 0 y faltar da ½: quien viene y pierde puede llevar menos que quien falta. No se presenta nunca como un premio: «El jueves no estabas, pero sigues en juego». Al docente, si toca, se le explica: «Medio punto, como unas tablas, para que faltar no deje a nadie fuera».

### 4.2 Cuántas rondas, antes de la final

| Personas | Rondas | Por qué |
|---|---|---|
| 4 · 5 · 6 | 3 · 5 · 5 | todos contra todos |
| 7 a 16 | 3 | nadie que lo gane todo se queda sin final |
| 17 a 32 | 4 | lo mismo |
| 33 a 40 | 5 | lo mismo |

Es la regla `2^rondas ≥ personas / 2`, y es una cuenta, no una suposición: con 19, alguien lo gana todo y se queda sin final en el 99 % de los torneos de 2 rondas, en el 34 % de los de 3 y en **ninguno** de los de 4 (otro simulador, hecho aparte: 99, 37 y 0). Con faltas y 15 o 16 personas queda 1 caso de cada 600 **[simulado]**.
Quién gana sí depende de cómo jueguen, y no se sabe: la persona que mejor juega se lleva entre 1 de cada 5 y 1 de cada 2 torneos, según el modelo. Más rondas casi no lo cambian. **No se dice al docente como un dato.**

Al empezar cuenta **la gente que hay**: el número de rondas se fija al dar a «¡Empezar!» y no cambia si luego viene o falta alguien.

### 4.3 Minutos y lo que propone el juego
Minutos por persona: **5, 7 o 10**. Una ronda ocupa `2 × minutos + 2`: casi siempre hay una mesa que apura los dos relojes. No hay 15: una ronda sola pasaría de media hora; a quien le falte, el docente le suma 2 minutos.

**Por jornadas se proponen 2 rondas al día a 7 minutos.** Con 19 personas, un día **[simulado]**:

| | 2 de 5 | **2 de 7** | 1 de 10 | 2 de 10 |
|---|---|---|---|---|
| Se anuncia (`dayMinutes`) | 27 min | **35** | 25 | 47, con aviso |
| 9 de cada 10 días caben en | 27 | **35** | 25 | 47 |
| Cada persona juega, de media | 17 | **21** | 13 | 26 |
| Quien acaba espera, de media (1 de cada 10, más de) | 2 (6) | **4 (9)** | 7 (14) | 7 (14) |
| Días de clase, con la final | 3 | **3** | 5 | 3 |
| Decide el reloj, si mueven deprisa / normal / despacio | 21 / 49 / 72 % | **12 / 34 / 60 %** | 4 / 19 / 42 % | 5 / 18 / 43 % |

Con 7 se juega dos veces cada día, quien descansa o llega tarde a la primera juega la segunda, y con un día de clase a la semana son 3 semanas y no 5. «1 ronda al día» con 10 minutos queda como la manera tranquila, a un toque. La última fila es la que menos se sabe: otro modelo da de 4 a 8 de cada 10 a los 5 minutos. Por debajo de 5, solo la cortita de la final.
Al crear, si un día pasa de 45 minutos: «Unos 47 minutos cada día. Puede no caber en una clase.»

**El día de la final**: la Gran Final, a **10 minutos** por persona, y las demás mesas a **5**, para que lleguen a verla: con 19, cuando acaba la final ya han terminado 8 de cada 10 mesas (si todas fueran a 7, la mitad), y hasta la Copa se espera 1 minuto de media, no 4 **[simulado]**. Con la entrada, la cortita y la Copa, unos 36 minutos como mucho. En «Hoy», la final va a los minutos del torneo y las demás a 5.

**En «Hoy»** (`proposal(gente, minutosLibres)`): entrar y ceremonia, 6 minutos; más las rondas y la final.

| Personas | 55-60 min | 70 min | 90 min | 120 min |
|---|---|---|---|---|
| 4 | 3 y final · 5 min | 3 y final · 7 min | igual | 3 y final · 10 min |
| 5 o 6 | 3 y final · 5 min | 4 y final · 5 min | 5 y final · 5 min | 5 y final · 7 min |
| 7 a 16 | 3 y final · 5 min | 3 y final · 7 min | igual | 3 y final · 10 min |
| 17 a 32 | 3 y final · 5 min **(\*)** | 4 y final · 5 min | 4 y final · 7 min | 4 y final · 10 min |
| 33 a 40 | no cabe | 4 y final · 5 min **(\*)** | 5 y final · 5 min | 5 y final · 7 min |

(\*) Una ronda menos de las justas: alguien puede ganarlo todo y no llegar. Se avisa: «Con una ronda más es más justo.» Con 5 o 6 y poco rato no juegan todos contra todos: se dice «3 rondas».
**En 45 o 50 minutos no cabe un torneo entero.** Entonces «Crear» se apaga y al lado sale lo que sí cabe: «Entero no cabe. Pero podéis empezar hoy», con «Hoy, 2 rondas», los días que siguen y un botón, «Empezar hoy y seguir», que lo deja por jornadas a 5 minutos.
**Entre amigos** no hay hora: se dice lo que dura. Con 5 o 6, todos contra todos son unos 78 minutos seguidos: a partir de una hora se avisa, con un botón al lado, «Más corto: 3 rondas» (con la final, 54 minutos).
Con hora, si va con retraso, al cerrar una ronda el juego propone «Ir a la final ahora». Nunca corta una partida.

### 4.4 Quién juega con quién
- **6 o menos**: calendario de todos contra todos, barajado. Si falta alguien se empareja como en los grupos grandes, evitando repetir; entonces a veces se repite (en 6 personas con un 8 % de faltas, en 47 de cada 100 torneos **[simulado]**).
- **Más de 6**: con alguien que lleva los mismos puntos o casi. **Nunca dos veces con la misma persona** (0 repeticiones de 8 a 40 personas, con faltas del 20 % y bajas **[simulado]**). Con 12 o menos y muchísimas faltas puede no haber otra pareja posible: entonces sí.
- **En la última ronda, con 6 o menos, quien no juega la final repite rival**: ya han jugado todos con todos. Se dice «¡La revancha!».
- Entre quienes van igual, al azar. Blancas, para quien las haya llevado menos; si van igual, a suertes.
- **En la última ronda antes de la final, las dos personas que van delante no juegan entre sí**, para que no vuelvan a verse a los cinco minutos. Con 19, la final repite pareja recién jugada en un 12 % de los torneos y no en un 37 %, sin que cambie quién gana **[simulado]**.
- **El número de mesa es a suertes** y el orden de la lista también: no pueden decir quién va mejor o peor.
- Coste: 5 ms en el 99 % de las rondas, 48 ms la peor de 23.755 **[medido]**.

### 4.5 Quien descansa
Si sois impares descansa una persona, distinta cada vez, a suertes **entre la mitad que lleva menos puntos**. Se lleva 1 punto. Nunca una finalista en la final. **Se dice por qué**: «Sois 19: en cada ronda descansa una persona distinta». Se descansa dos veces solo si ya han descansado todos.
Por qué no quien va última, como en los torneos de mayores: descansar diría a la clase quién va última (acertaría 3 de cada 4 veces; así, 8 de cada 100). Y si fuera cualquiera, el 29 % de los torneos los ganaría quien se llevó un punto sin jugar; así, el 9 % **[simulado]**.

### 4.6 Quién va a la Gran Final
Las dos personas con más puntos. **Si hay empate a puntos**, en este orden:
1. quien ha jugado con rivales con más puntos;
2. quien ganó en las partidas entre quienes empatan;
3. quien ha ido más rato por delante;
4. a suertes (el número se saca al entrar en el torneo, así el orden no baila).

En pantalla, una frase, la que toque: «Iban igual. Pasa quien jugó con rivales más difíciles» · «… quien ganó la partida entre las dos personas» · «… quien ha ido más rato por delante» · «… y lo hemos echado a suertes». El 2 está para «todos contra todos», donde el 1 siempre sale igual.
Pasa mucho, así que hay que decirlo bien: con 19 hace falta en 4 de cada 10 torneos; con 8, en 6; con 28, en 2. Otro modelo da 3 de cada 10 con 19. Lo resuelve el primer criterio en 8 de cada 10, y las suertes en 3 de cada 100 **[simulado]**.
Para ir a la final hay que haber jugado (o descansado) **la mitad de las rondas**.

### 4.7 La Gran Final y un solo ganador
- Es la última ronda. El resto juega **a la vez** su última partida y, al acabar, mira la final. Esa partida también da puntos: de ahí sale la medalla de bronce.
- Colores: si ya habían jugado, al revés que entonces; si no, §4.4.
- **Si acaba en tablas, otra partida cortita**: 3 minutos por persona y colores cambiados. **Si también, gana quien llegó por delante** (§4.6). Se dice **antes** de empezar la cortita: «Si volvéis a empatar, la Copa es para Marea, que llegó por delante».
- Una final decidida por el docente (§6.4) no admite tablas: tiene que elegir a alguien, o la cortita.
- **Nadie se la pierde.** Si la final acaba antes que las demás mesas, la pizarra no pone el nombre en grande: «La Gran Final ha terminado. ¡Enseguida la vemos!». A quien la ha ganado: «¡Has ganado la Gran Final! La Copa, en un momento». Y la ceremonia empieza siempre repitiendo en la pizarra **las cinco últimas jugadas**, despacio, hasta el final (unos 12 s).
- Quiénes la juegan queda **fijado** al cerrar la última ronda (`finalists`). Lo que jueguen después no lo cambia.

La partida cortita saldrá en 1 torneo de cada 20 o 25, y la segunda regla casi nunca (0,5 % como mucho). La final la gana la mejor de las dos entre 6 y 7 veces y media de cada 10, según el modelo **[simulado]**: hay emoción y no es una lotería.
- **Copa**, una, para quien gana. **Medalla de plata** para la otra finalista y **de bronce** para quien va tercera al acabar todo. Las medallas no se llaman ganar, y cada una tiene su pantalla (§6.5).

### 4.8 Partidas que no acaban
| Qué pasa | Hoy | Por jornadas |
|---|---|---|
| Se acaba el tiempo | pierde quien se queda sin él; tablas si la otra persona no podía dar mate | igual |
| La primera jugada de la partida | 1 minuto aparte; pasado, **empieza a correr su reloj** (no se cierra la mesa) | igual |
| Suena el timbre | «Acabar por hoy»: todas se guardan de una vez, o tablas | igual |
| Se van las dos personas | la mesa se para; a los 3 minutos, tablas | se guarda sola |
| Una se rinde o sale a propósito | **gana la otra, también sin haber movido** | igual |

**«Se van las dos» solo cuenta si el torneo está en marcha y sigue conectada más de la mitad de la gente.** Si está en pausa o falta la mitad (se ha ido internet, se han cerrado los portátiles), ninguna mesa se cierra: se quedan como están y a los 10 minutos se guarda todo (§10).
**Rendirse no puede servir para no perder.** Hoy, en el ajedrez en línea, rendirse antes de la segunda jugada del día deja la partida sin ganador **[medido]**; en una mesa del torneo eso no pasa nunca. `ended` lleva siempre `'w'`, `'b'` o `'draw'`.
**Que el reloj decide se dice antes**: en «¡Te toca…!», «Si tu reloj llega a 0, gana la otra persona». Al acabar así, las dos leen lo mismo: «A Nebu se le ha acabado el tiempo».

**Guardar para otro día.** Cada partida se guarda con sus jugadas y sus relojes, pero **con 3 minutos como mucho en cada uno**, y se dice al guardarla: «El martes os quedan 3 minutos a cada uno». Así, al volver, nadie espera más de 6. La Gran Final y los torneos con amigos guardan los relojes enteros.
**Las guardadas se siguen al empezar el siguiente día, antes de la ronda nueva**, y las demás personas hacen retos o miran. El docente tiene a mano «Que sean tablas y seguimos». Si ese día falta alguna de las dos, quedan en tablas al empezar la ronda. Antes de la final no puede quedar ninguna a medias.
En las mesas de torneo no se puede proponer «otro día»: lo decide quien lleva el torneo. Proponer tablas, sí, como siempre.

### 4.9 De dónde salen los números
`pruebas/reglas/` (con semilla; `LEEME.txt` dice qué mide cada guion): 9201 partidas jugadas con el motor de verdad y torneos de 4, 6, 8, 12, 19, 25, 28 y 40 personas, con faltas del 8 % y del 20 %, llegadas tarde y bajas.
**Supuesto y no medido con niños**: cómo de bien juegan, qué niveles hay en una clase (la mayoría, principiantes; una o dos personas por clase que van a ajedrez) y cuánto tardan en mover (7,5 s de mediana; se probó también con 5 y 11). `AJEDREZ.md` no tiene partidas de niños medidas. Lo revisó otra persona con un simulador propio.
- **Firme**, sale igual con los dos: cuántas rondas, que no se repita rival, quién se queda sin final, faltas de finalistas, cuánto ocupa un día.
- **Depende de cómo jueguen**, y puede variar mucho: quién gana (20 a 50 % quien mejor juega), quién gana la final (61 a 75 %), empates por entrar (29 a 43 %) y cuántas partidas decide el reloj (a 5 minutos, 21 a 85 %).

El azar de la simulación añade hasta 3 puntos arriba o abajo.

## 5. Quién puede

| | Clase | Amigos |
|---|---|---|
| Crear | cuenta de docente. No juega | cualquier cuenta con permiso en línea «todo» o «solo con código». Juega |
| Entrar | la clase elegida de «Mis clases», sin código (o con el del día); o, si se elige «Con código», quien lo tenga | con código o invitación, con las normas de `TORNEO.md` |
| Permiso en línea «nada» | no entra, como en las demás salas | no entra |
| Gente | 4 a 40 | 4 a 16 |
| Interruptores | `classics` y `chess` | `classics`, `chess` y `tournament` |

- **Sin interruptor nuevo.** Al apagar uno de los que mandan: no se crean ni se abren torneos; la ronda empezada termina y el torneo se guarda. Se lee «El ajedrez está descansando».
- En un torneo de una clase, a quien no es de ella el código le dice: «Este torneo es de una clase. Pide a tu profe el código de la clase.»
- Siempre con cuenta. Por clase, **uno abierto a la vez y dos sin acabar como mucho** (así, con uno por jornadas a medias, se puede hacer otro de «Hoy»); 5 sin acabar por persona que crea; 6 abiertos a la vez en el servidor. Al abrirse reserva sitio para sus mesas (`LIMITS.tables` 120): si no hay, `ct_full`.
- Una persona, un sitio: estar en un torneo **abierto** cuenta como estar en una sala. Entre jornadas no ocupa nada.

## 6. Momentos

`phase` de un torneo abierto. Cada momento tiene su relevo automático: **el docente no hace falta para avanzar**, salvo para empezar el día y elegir en la final si falta alguien.

| `phase` | Pizarra | Quien juega | Pasa a la siguiente |
|---|---|---|---|
| `lobby` | código, «Ya estáis 17 de 19» | «¡Ya estás! Enseguida empezamos», con un reto para calentar | «¡Empezar con 17!» (4 o más el primer día; 2 los demás). El docente ve los nombres de quienes faltan |
| `resume` | «Primero, las partidas a medias» | su partida, o retos | al acabar esas mesas (6 minutos como mucho, §4.8) o con «Que sean tablas y seguimos». Solo si las hay |
| `pairs` | «¿Con quién te toca?», todas las mesas | «¡Te toca con Nebu!», color y mesa | 15 s; con amigos, 8 |
| `round` | todas las mesas en directo, y los momentos de §6.6 | su partida; al acabar, §6.2 | al acabar la última mesa |
| `between` | «¡Ronda 3 acabada!», van delante, lo mejor de la ronda | sus puntos y su camino | Hoy, 30 s. Por jornadas, si tocan más hoy, igual; si no, `dayend` (tras la última, `finalists`) |
| `dayend` | «Ronda 4: el martes» | «Ronda 4: el martes. Ese día sabrás con quién te toca» | se cierra y se guarda a los 60 s, sin esperar a nadie. El docente puede dar antes a «Una ronda más» |
| `finalists` | «¡La Gran Final!», las dos personas | «¡Juegas la Gran Final!» o su última partida | 15 s, y a `final`; por jornadas, se anuncia el día («el jueves 21») y se cierra como `dayend` |
| `final` | el tablero de la final, en grande | su partida o mirar la final | al acabar la final **y** las demás mesas (§4.7) |
| `short` | «¡Empate! Otra partida cortita» | igual | 12 s, y a `final` con `leg: 2` |
| `ceremony` | las cinco últimas jugadas de la final, la Copa, el podio y la foto | su premio | 60 s; en la pizarra se queda |

`paused: { by: 'host'|'restart'|'net' }` va por encima: para los relojes de todas las mesas de una vez. **`net`**: si en 10 s se cae la mitad de las conexiones o más, el torneo se para solo y sigue cuando vuelve más de la mitad. Mientras, no se cierra ninguna mesa; a los 10 minutos, se guarda todo (§10).

### 6.1 «Te toca»
Una pantalla: con quién (cara y nombre), y color con «empiezas tú» o «juegas después». Debajo, lo único que hay que saber: «7 minutos por persona. Si tu reloj llega a 0, gana la otra persona». La partida se abre sola; el número de tablero va en pequeño, junto a la ronda. En la pizarra, en grande: **«Nadie se levanta: la partida se abre sola»**.

### 6.2 Quien acaba antes o descansa
Dos cosas y ninguna obligatoria: **hacer retos** (los de siempre, con sus premios de siempre) o **mirar una partida**, con una línea: «Mira y piensa. ¡Sin soplar!». Se ve lo que queda («Quedan 6 minutos»). Al empezar la ronda siguiente se corta sola; el reto a medias no se pierde ni cuenta como fallo.
No hay partidas amistosas mientras tanto: con 2 rondas de 7 minutos se espera 4 de media, serían un segundo reloj y otro resultado que explicar, y habría que cortarlas a medias.

### 6.3 Llegar tarde, faltar, irse
- **Llega con la ronda empezada**. En los **3 primeros minutos**, si alguien descansa y aún no han jugado, se sientan: «¡Ha llegado Copito! Te toca», y ya no descansa nadie. Igual si llegan dos. El +1 de descansar se apunta pasados esos 3 minutos. Si no puede ser, mira o hace retos y juega la siguiente, que casi siempre es el mismo día.
- Se empareja a quien está conectado **en ese momento**: nadie se queda esperando a alguien que ha faltado.
- **Llega nuevo otro día**: entra con ½ punto por cada ronda que no estaba. Si llega cuando ya no puede jugar la mitad, juega igual, sin opción a la final, y no se le dice como un castigo.
- **Falta**: ½ punto por ronda. Con un 8 % de faltas al día, la persona que menos juega de una clase de 19 juega de media 2,9 de 5 partidas **[simulado]**, a una ronda por día.
- **Se va**: su próxima ronda ya no la cuenta; puede volver. Si se quedan impares, descansa alguien.
- **Falta quien iba a jugar la final** (en unos 15 de cada 100 torneos con un 8 % de faltas **[simulado]**; con un 20 %, en unos 35). El docente elige:
  - **Esperar a otro día.** Hoy juegan todos su última partida, **también la otra finalista**, como una ronda más: ya no cambia quién va a la final. En la pizarra, «La Gran Final: el martes 26», sin nombrar a quien falta. Ese día la final va lo primero, con toda la clase mirando, y luego la Copa: unos 25 minutos.
  - **Que entre quien iba tercero**, y la final es hoy.
  - Si mientras elige llega quien faltaba, todo sigue como estaba.
- **Con amigos no lo elige nadie**: a los 2 minutos entra la tercera persona. Quien lo creó puede ser justo esa.

### 6.4 Mandos del docente
**A la vista, siempre los mismos tres**: Pausar / Seguir · **Acabar por hoy** · Abrir la pizarra. En «Más»: Ir a la final ahora (con 3 rondas jugadas) · Que todas sean tablas y siguiente ronda · Una ronda más hoy · Terminar sin final (sin Copa; pide confirmar). Entre rondas, el botón grande es «Empezar la ronda 4»; si no lo toca, empieza sola.
**Acabar por hoy** (`later`) no se apaga nunca. Un toque y una pregunta para todas las mesas: «**Guardar las 7 partidas**», ya elegido, o «Que sean tablas». Si cierra el portátil sin más, a los 10 minutos ocurre lo primero solo.
**De una partida** (se toca y se ve grande): parar su reloj (se ve en los mandos y **vuelve solo a los 3 minutos**, salvo que lo pare otra vez) · **2 minutos más** a cada reloj, con «La ronda puede durar 4 más» · dejarla para otro día · poner el resultado. Poner el resultado pregunta («¿Gana Rulo? La partida se acaba aquí»), y durante 8 segundos hay **Deshacer**: la mesa está solo en pausa y no se ha cerrado nada.
**Cambiar un resultado**, hasta que empieza la ronda siguiente: cambia en el torneo, y los puntos se rehacen solos; se corrige «ganada» o «perdida» en las Partidas de las dos personas; **las monedas no se tocan**, ni para dar ni para quitar.
La mesa se marca sola con «3 min sin mover» o «Se le ha ido internet». Es un aviso, no una tarea: si no hace nada, decide el reloj.

**Con una sola pantalla** (el portátil del docente es lo que se ve en la pizarra): la pizarra lleva la barra del torneo del Trivial, que se esconde sola, con Pausar · Acabar por hoy · Las partidas · Sonido · Más (`views/clase/torneo/barra.js`, la misma pieza). Ahí no se enseña nada de nadie: si falta un finalista o una mesa lleva rato parada, solo un punto, **«Hay algo que decidir»**, y se abre al tocarlo. **Nunca se escribe «Solo lo ves tú»**: el juego no puede saber si la pantalla está reflejada.

**Con amigos** lo lleva quien lo creó, que también juega. Por eso: pausar, solo entre rondas; sin poner resultados, sin «Que sean tablas» y sin «Ir a la final»; «Acabar por hoy» siempre guarda, con los relojes enteros.

### 6.5 Quien no gana
En cada ronda pierde casi la mitad de la clase, así que su pantalla importa tanto como la otra. Mismo sitio, mismo tamaño y mismos colores que ganar; sin confeti, con su guía al lado.
- **Título**: «¡Bien jugado!». Debajo, «Ha ganado Quasar».
- **Lo suyo**: lo que ha hecho de verdad en **esa** partida. Ya existe: `facts()` de `views/ajedrez/voz.js` («Has comido 5 piezas», «Has dado 3 jaques», «Has enrocado en la jugada 7»…, tres como mucho), que se cuenta de las jugadas y nunca pone nota. Aquí se usa la misma, sin otra función.
- **Un paso útil**: si fue jaque mate, **«Haz tú el mate»**, que también existe (`openMate`, en `views/ajedrez/final.js`): buscar en ese tablero el mate que le han dado. Si no, «Ver mi partida». Y los retos. Y qué viene: «Ronda 4: enseguida» o «Ronda 3: el martes».
- **Nunca un 0.** Sin puntos, en el sitio de los puntos pone «3 partidas jugadas»; en la lista, la ronda perdida lleva un visto y su dato («Has comido 4 piezas»); y al acabar el torneo salen sus tres mejores números entre partidas, puntos, jaques mate, jugadas y piezas comidas, sin ceros.
- **La Gran Final**: «¡Medalla de plata!», su cara con la medalla en grande, «Has llegado a la Gran Final» y «Ya está en tu vitrina». Quién ha ganado, en pequeño. Igual con la de bronce.
- **El camino** acaba en «Última partida», no en la Gran Final: es lo que tiene todo el mundo. La Copa va al lado, suelta, con «Gran Final». Quien aún puede llegar lee «¡Puedes llegar a la final! Es de quienes más puntos tengan»; quien no, «Te quedan 2 partidas», y nada más.

### 6.6 Los momentos en la pizarra
- **Jaque mate**: a pantalla completa, **5 segundos** como mucho, y solo se nombra a quien gana. Si hay otro esperando, o ya ha salido uno hace menos de 30 s, va en la tira de abajo. Con dos mesas o menos en juego, siempre en grande. Nunca tapa la final.
- **Por tiempo, rendirse y tablas**: en la tira. «¡Punto para Fósil!», «Zumbo y Mochuelo, tablas: ¡qué igualado!».
- **Sonido**: solo en la pizarra, corto, y con su botón en la barra.
- **Lo mejor de la ronda**, al acabarla: tres personas que **no hayan salido antes ni estén en «Van delante»**, mientras las haya, para que a lo largo del torneo salga el mayor número posible. Hechos que no señalen a quien perdió: mate con la dama, un peón coronado, tablas en el último minuto, la partida más larga, el primer enroque. No «el mate más rápido».
- El hueco que queda en la rejilla de mesas es para el último momento, no para el nombre de quien descansa, que solo sale al decir con quién toca.

## 7. Piezas

```
shared/clasicos/ajedrez/torneo.js              reglas puras (§4): fromBase, standing, ranking, nextRound, finalists, finalColours, champion, roundsFor, proposal, dayMinutes
shared/clasicos/ajedrez/torneo-online.js       mensajes, fases, topes, tiempos y errores (§8)
server/realtime/tournament-chess.js            registra los mensajes y el hub. El nombre importa: §10
server/realtime/tournament-chess-lib/          hub.js (sitios, códigos, permisos) · flow.js (momentos) · mesas.js (trato con tableRooms) · views.js · moments.js · prizes.js · store.js (la base)
server/services/chessTournaments.js            listas, vitrina, detalle para el docente
server/routes/chessTournaments.js              REST (§8.4)
public/js/online/chess-tournament-client.js    estado y mensajes
public/js/views/torneo-ajedrez/                alumno · pizarra · mandos · crear · tarjeta
public/js/ui/torneo-ajedrez/piezas.js          lo de public/dev/torneo-ajedrez.piezas.js: mini tablero, Copa, medallas, reloj. La Copa, en public/js/art/torneo/copa-ajedrez.js: no se toca copas.js
```
De las piezas del torneo del Trivial se usan `Cara`, `Guia`, `nombreEl`, `encogeNombre`, `confeti`, `rayos`, `Camino` y los estilos de pizarra. **No** se toca `tournament-lib/`: lleva duelos de preguntas, tres copas y un cielo; compartir el motor saldría más caro que el hub nuevo, que es pequeño porque las partidas las llevan las mesas.

### 7.1 Las mesas
Cada partida es una mesa normal de `tableRooms`, con las reglas, los relojes, el tablero y los premios que ya existen. Lo que hay que añadir a la base, y **solo se nota en mesas con `batch`** (el hueco ya existe y no lo usa nadie **[leído]**):

```js
tableRooms.batches                 // Map lote → { ended(room, { reason, won: 'w'|'b'|'draw' }), moved(room), broken(room) }: a quién se avisa
tableRooms.startBatch({ batch, game: 'chess', config, users: [idBlancas, idNegras], resume: null | { moves, bank: [ms, ms], acts: [n, n], playedMs, gameId, asked } }) → { code }   // crea, sienta y empieza, sin sala de espera
tableRooms.batchPause(code) · batchResume(code) · batchTime(code, ms) · batchEnd(code, 'w'|'b'|'draw')
tableRooms.batchTake(code) → lo mismo que pide `resume`                                                                        // la cierra sin resultado: para otro día o para un reinicio
tableRooms.batchPeek(code) → lo mismo, sin cerrarla                                                                            // para escribirlo cada 10 s
tableRooms.glance(code) → { b, t, l, c, k, p }                                                                                 // para los tableros pequeños (§8.3)
```
Una mesa con `batch`:
- no se encuentra por su código, no invita, no tiene mirones propios, ni «¡Otra!», ni cambio de opciones, ni la barren las limpiezas; se cierra 15 s después de acabar;
- **rendirse o irse a propósito da siempre la victoria a la otra persona**, también con 0 jugadas o nada más seguir una guardada: ni `nostart` ni `adjourned` (§4.8);
- no enseña «Terminar aquí» a los 45 s de quedarse a solas, ni cuenta por su cuenta los 3 minutos sin nadie: decide el torneo;
- no propone «otro día» (`ASKS.later`), y la primera jugada **de la partida** tiene 60 s y luego corre el reloj. Al seguir una guardada, o tras un reinicio, no hay otra jugada gratis;
- admite la pausa `'host'`, que no se quita porque vuelva la gente;
- `resume` admite cualquier longitud, **también 0 o 1 jugadas** (hoy `from` pide de 2 a 200), y conserva lo jugado hoy, el tiempo jugado, su `gameId` y las propuestas de tablas gastadas: una partida rehecha a un paso del mate cobra como si no hubiera pasado nada. Al seguir **otro día**, `acts` y `playedMs` van a cero, como en `AJEDREZ.md` §6.4;
- **no la guarda `tables-lib/restart.js`**, ni `tableRooms.close()` la paga ni la apunta como `alone`: la rehace el torneo (§10);
- no sale como «Tu partida sigue en marcha»: sale el torneo.

`TIMES` gana `'3+0'` y `'7+0'` con `tour: true`; `crear.js` los salta. `ENDS` gana `host: { won: true, counts: true, text: 'El resultado lo ha puesto tu profe' }` y `hostDraw`. La versión anterior no los conoce y no se rompe: al repasar esa partida no pone el motivo **[leído]**.

### 7.2 Dos sitios a la vez
`GAMES` de `shared-seats.js` suma `'chessTournaments'`, **delante de `'tableRooms'`**: a quien intente entrar en otra sala le contesta el torneo. Quien juega tiene sitio en el torneo **y** en su mesa, y para eso no hace falta ninguna excepción en el torneo:
- `startBatch` **no llama a `releaseElsewhere`**: el torneo ya tiene a esa persona, y él mismo se asegura de que no está en otra mesa;
- `chessTournaments.releaseOwn(key)` dice siempre «estás en un torneo» mientras esté abierto, también entre rondas: nadie abre otra mesa mientras espera;
- `tableRooms.releaseOwn(key)` calla en las mesas con `batch`;
- `already_in_room` lleva `{ code, game: 'chessTournament' }`, y va sin `details` si alguna pestaña no lo conoce (§11).

## 8. Mensajes

Prefijo **`ct_`** (libre: solo existen `to_`, `tb_`, `bd_`, `cw_` y los del Trivial **[leído]**). Con `rid` y `hub.attend`, como los demás. Lo que no esté aquí se rechaza.

### 8.1 Del cliente

| Mensaje | Quién | Datos |
|---|---|---|
| `ct_create` | §5 | `{ kind, groupId?, mode: 'days'\|'today', days?: [1..7], perDay?: 1\|2, until?, minutes, rounds?, help, title? }` |
| `ct_open` | quien lo creó | `{ id }`: abre el día. Da un código nuevo |
| `ct_join` | §5 | `{ id }` (de la clase o ya apuntado) o `{ code }` |
| `ct_board` | docente | `{ code }`: esta conexión es la pizarra |
| `ct_resume` | cualquiera dentro | `{ code }`: tras recargar o reconectar |
| `ct_leave` | cualquiera | `{ forGood? }` |
| `ct_start` | quien lo creó | `{}` |
| `ct_do` | quien lo creó | `{ do: 'pause'\|'resume'\|'next'\|'final'\|'later'\|'stop', tables?: 'draw'\|'save' }`. Con amigos, solo `pause` y `resume` entre rondas, y `later` |
| `ct_table` | docente | `{ n, do: 'pause'\|'resume'\|'time'\|'save'\|'result'\|'undo', result? }` |
| `ct_finalist` | docente | `{ do: 'wait'\|'third' }` |
| `ct_look` | cualquiera dentro | `{ n: [1..5 mesas] }` o `{ n: [] }` |
| `ct_invite` | amigos | `{ userId }` |

La partida se juega con los `tb_…` de siempre. Topes: 20 cada 10 s por persona; códigos fallados, los de las demás salas (60 por minuto y dirección).

### 8.2 `ct_state`, a cada cual

```js
{ t: 'ct_state', serverTime,
  tour: { id, code, kind, mode, title, phase, phaseEndsAt, paused, round, rounds, leg, minutes, help, hostId,
          here, total, resting: id|null, days: [{ day: '2027-01-19', rounds: [3] , final: false }] | null,
          tables: [{ n, white, black, state: 'playing'|'paused'|'saved'|'done' }],          // sin quién ha ganado
          finale: { from, moves, over } | null,        // en `ceremony`, las cinco últimas jugadas; antes, solo si ha acabado
          ahead: [{ half: 6, ids: [4, 18] }], moments: [{ kind, id, text }], finalists: [id, id] | null, champion: id | null, medals: [id, id] | null },
  people: [{ id, username, equipped }],         // SOLO si ha cambiado; si no, no va y el cliente conserva la suya
  you:    { id, state: 'playing'|'waiting'|'resting'|'done'|'late', half, table: { n, code } | null, rival, colour, can: true|undefined, log: [{ round, rival, colour, got, moves? }], prize } | null,     // `can`: aún puede llegar a la final. Si no, no va. `moves`: las jugadas de sus partidas, solo en `between`, `dayend` y `ceremony`; el dato lo cuenta la pantalla con facts()
  host:   { all: [{ id, half, here }], results: [{ n, won, reason }], undo: { n, until } | null, flags: [{ n, why: 'idle'|'net' }], choose: 'finalist' | null, third: id|null } }     // solo al docente, y nunca a la pizarra
```

### 8.3 `ct_boards`, los tableros en pequeño
`{ t: 'ct_boards', serverTime, tables: [{ n, b, t, l, c: [ms, ms], k, p }] }`: casillas (64 letras), a quién le toca, última jugada, relojes, jaque y jugadas. La pizarra y los mandos, **todas las mesas que hayan cambiado**, como mucho cada 500 ms; quien ha dado a `ct_look`, solo esas. Al empezar a mirar llega entera. Los relojes corren en el cliente.
La final la miran así las 38 personas: no se usan los 10 sitios de mirar de una mesa.

### 8.4 REST

| | |
|---|---|
| `GET /api/chess-tournaments/mine` | los míos sin acabar (creados o apuntado), para el menú del Ajedrez y Mis clases |
| `GET /api/chess-tournaments/group/:id` | docente de esa clase: en marcha y acabados |
| `GET /api/chess-tournaments/:id` | docente que lo creó: rondas, resultados y puntos |
| `PATCH /api/chess-tournaments/:id` | quien lo creó: `days`, `perDay`, `title` |
| `DELETE /api/chess-tournaments/:id` | quien lo creó; si está abierto, `409` |
| `GET /api/tournaments/mine` | la vitrina de siempre suma `chess: [{ place: 1\|2\|3, at }]` |

`GET /api/online/rooms/:code` y `/api/online` cuentan el torneo de ajedrez solo con `?ajedrez=1` (§11).

### 8.5 Errores
`ct_full` «Ahora mismo no cabe otro torneo. Prueba en un ratito.» · `ct_class_only` · `ct_closed` «El torneo sigue otro día.» · `ct_few` «Hacen falta 4 personas.» · `ct_has_open` «Esta clase ya tiene un torneo abierto.» · `ct_two` «Esta clase ya tiene dos torneos sin acabar.» · y los de siempre: `not_host`, `wrong_phase`, `already_in_room`, `client_outdated`, `validation`, `rate_limited`.

### 8.6 Pesos y topes
| | Pesa **[medido]** | Tope de la prueba |
|---|---|---|
| `ct_state` con `people`, 40 personas y 20 mesas | 7,9 KB | 9 KB |
| `ct_state` sin `people` | 2,4 KB, aún con los resultados dentro | 3 KB |
| `ct_boards`, las 20 mesas | 2,7 KB | 3 KB |
| … con 4 cambiadas | 0,6 KB | |
| Todo lo de la pizarra en una ronda | unos 0,5 KB/s (calculado con 2,5 jugadas por segundo) | 6 KB/s |

Los cambios se juntan cada 150 ms (en `lobby`, cada 500: al entrar 40 a la vez no van 40 listas a 40 personas). 20 mesas de ajedrez con 80 personas conectadas, contra el servidor de verdad: **2 MB más de memoria (de 161 a 163), 0,8 % de un procesador, contestación de 1 ms** en la mitad de las jugadas y 66 en el 99 %, con la máquina muy cargada. El torneo en sí debe caber en **2 MB** y no pasar del 1 %: **[pendiente]**, se mide al cerrar.

## 9. Datos

### 9.1 Migración `640_chess_tournaments.js`
La 630 está cogida por «Dibuja y adivina» y de la 590 a la 620 las tienen previstas otras ramas. Si al juntar la 640 está cogida, el siguiente número libre: no depende de ninguna posterior a la 430.
```sql
CREATE TABLE IF NOT EXISTS chess_tournaments (
  id           INTEGER PRIMARY KEY,
  kind         TEXT    NOT NULL CHECK (kind IN ('class','friends')),
  host_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  group_id     INTEGER REFERENCES class_groups(id) ON DELETE SET NULL,
  title        TEXT    NOT NULL DEFAULT '',            -- se vacía al borrar la cuenta de quien lo creó
  mode         TEXT    NOT NULL CHECK (mode IN ('days','today')),
  days         TEXT    NOT NULL DEFAULT '',            -- '24': martes y jueves
  per_day      INTEGER NOT NULL DEFAULT 1,
  rounds       INTEGER,                                -- NULL hasta «¡Empezar!»
  minutes      INTEGER NOT NULL,
  help         INTEGER NOT NULL DEFAULT 1,
  state        TEXT    NOT NULL DEFAULT 'waiting',     -- 'waiting' | 'playing' | 'done' | 'stopped'
  round        INTEGER NOT NULL DEFAULT 0,             -- la última empezada; rounds + 1 es la final
  live         TEXT,                                   -- abierto ahora: JSON con código, momento y pausa. NULL: cerrado
  finalists    TEXT,                                   -- '[12,31]', la primera llegó por delante
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  finished_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_chess_tournaments_host ON chess_tournaments (host_user_id, state);
CREATE INDEX IF NOT EXISTS idx_chess_tournaments_group ON chess_tournaments (group_id, state);
CREATE TABLE IF NOT EXISTS chess_tournament_players (
  tournament_id INTEGER NOT NULL REFERENCES chess_tournaments(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  luck          INTEGER NOT NULL,                      -- para el último empate (§4.6)
  gone          INTEGER NOT NULL DEFAULT 0,
  place         INTEGER,                               -- 1, 2 o 3; de ahí para atrás no se guarda
  paid          INTEGER NOT NULL DEFAULT 0,            -- 0 nada · 1 terminar · 2 terminar y copa
  finished_at   INTEGER,
  PRIMARY KEY (tournament_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_chess_tournament_players_user ON chess_tournament_players (user_id, finished_at);
CREATE TABLE IF NOT EXISTS chess_tournament_games (
  tournament_id INTEGER NOT NULL REFERENCES chess_tournaments(id) ON DELETE CASCADE,
  round         INTEGER NOT NULL,
  n             INTEGER NOT NULL,                      -- tablero; 0, quien descansa. La final es la 99 y la cortita, la 100
  white_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  black_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  state         TEXT    NOT NULL,                      -- 'playing' | 'saved' | 'done' | 'rest'
  result        TEXT,                                  -- 'w' | 'b' | 'draw'
  reason        TEXT,                                  -- una de ENDS
  moves         TEXT    NOT NULL DEFAULT '',
  bank_w        INTEGER,                               -- lo que le quedaba a cada reloj, ms
  bank_b        INTEGER,
  game_id       TEXT,                                  -- la de classic_games y chess_games: para corregir «ganada» y para no cobrar dos veces
  extra         TEXT    NOT NULL DEFAULT '',           -- mientras se juega: jugadas y tiempo de hoy y propuestas gastadas. Al acabar, vacío
  started_at    INTEGER,
  ended_at      INTEGER,                               -- lo que ha durado de verdad: con esto se corrigen los minutos propuestos (§17)
  PRIMARY KEY (tournament_id, round, n)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_chess_tournament_games_white ON chess_tournament_games (white_id);
CREATE INDEX IF NOT EXISTS idx_chess_tournament_games_black ON chess_tournament_games (black_id);
```
- Una falta **no se guarda**: es una ronda sin línea, y se rehace **al leer** (`fromBase`, §4.1). Leer la tabla sin eso está prohibido: solo `store.js` y el servicio la leen, por la misma función.
- Una partida, unos 330 bytes **[medido]**: un torneo de 19 con 4 rondas y la final, unos 15 KB. Sin nombres: solo identificadores.
- Las jugadas se borran a los 60 días de acabar el torneo; quedan resultado y vitrina. Un torneo sin tocar en 120 días pasa a `stopped`.
- Cada persona tiene además su partida en «Partidas», como cualquier otra. Una guardada para otro día **no** sale allí con «Seguir»: se sigue en el torneo.

### 9.2 Privacidad y borrado

| | |
|---|---|
| Un alumno ve | contra quién le ha tocado, las mesas de su torneo, **sus** puntos, quiénes van delante, y Copa y medallas |
| No ve | los puntos de otra persona (salvo los de quienes van delante), los resultados de las demás mesas en lista, quién va último ni la clasificación. **No viajan**: lo quita el servidor, no la pantalla. Las partidas se ven en directo, así que quien las mirase todas y apuntase podría sumar; lo que el juego no hace es dárselo hecho |
| La pizarra | lo mismo que un alumno, sin `you`. Las cosas de `host` no se mandan nunca a esa conexión |
| El docente | mesas, resultados y puntos **de su torneo**, durante y después, en Mis clases. Se dice al alumnado: el aviso de Mis clases («Tu profe ve tus deberes…», `views/mis-clases/alumno.js`) añade «y tus partidas de los torneos de clase» |
| `AJEDREZ.md` §10.2 | sigue igual: Seguimiento no enseña victorias ni con quién se juega. El torneo es la única excepción, porque lo ha montado y está delante |
| Borrar cuenta | sale de su mesa y del torneo; sus partidas quedan sin nombre («Jugador eliminado») y el punto del rival se conserva |
| Borrar la de quien lo creó | título vacío; si estaba abierto, se cierra y paga; si no, `stopped` |
| Borrar la clase | el torneo queda sin clase; quien jugó conserva copa y medallas |
| Exportar | las tres tablas salen por sus claves; `OWNER_COLUMN` lleva `chess_tournaments: 'host_user_id'`. En `chess_tournament_games`, **el identificador de la otra persona sale `null`** (tal cual saldría su número de cuenta **[medido]**), como promete `AJEDREZ.md` §8.3 |
| Copias de seguridad | las tres, sí. No hay nada en `saved_rooms` |

**Van delante** (pizarra y portátil), desde la ronda 2: los grupos de puntos de arriba mientras quepan en 6 nombres y no pasen de un tercio de la gente. Si el primer grupo ya no cabe: «¡8 personas van empatadas arriba!», sin nombres.
**Al acabar una mesa** la pizarra nombra solo a quien gana, y en tablas, a las dos personas (§6.6).

## 10. Caídas y reinicios

| Qué | Qué pasa |
|---|---|
| Se le va internet a alguien | su reloj sigue si le toca (pararlo sería un truco). La otra persona ve «Se le ha ido internet. Su reloj sigue». Vuelve y está todo igual |
| Vuelve con otro aparato | el sitio pasa al nuevo, como hoy |
| Se cae media clase o más | pausa sola (`net`, §6): relojes parados y ninguna mesa se cierra (§4.8) |
| Se cierra el portátil del docente | nada se para: ni las rondas ni el final del día lo necesitan |
| No queda nadie en 10 minutos | se guarda y se cierra: sigue otro día |
| **Se reinicia o se actualiza el servidor** | al apagar se escribe todo; al volver, cada mesa se rehace con sus jugadas, sus relojes y lo jugado hoy, y a quien le tocaba tiene al menos 10 s. En pausa («Han vuelto 18 de 19») hasta que vuelvan 8 de cada 10 o pasen 90 s; el docente puede dar antes a «Seguir» |
| El servidor se cae sin avisar | se pierden como mucho 10 s de jugadas |
| Más de 15 minutos parado | no se pierde nada: queda guardado y se abre cuando se quiera |

**Un solo camino para todo**: «otro día», reinicio y caída son la misma operación, leer la base y llamar a `startBatch` con `resume`. La base se escribe al empezar y acabar cada mesa y momento, y las jugadas de las mesas en juego, juntas, cada 10 s (`batchPeek`).
Si una mesa no se puede rehacer, `broken`: tablas, se apunta en el registro y el torneo sigue.

**El orden, que no es un detalle.** Los módulos se cargan por orden alfabético y se cierran al revés.
- **Al apagar**, el torneo tiene que escribir **antes** de que `classics.js` cierre las mesas. Con el nombre `tournament-chess.js` se carga después y se cierra antes; con `chess-tournament.js` era al revés, y al llegarle el turno ya no quedaba ninguna mesa que leer **[medido]**.
- **Al arrancar**, primero `tableRooms.recover()` y después `chessTournaments.recover()`.
- Prueba: apagar a mitad de ronda; ni una jugada perdida, ni una fila `alone`, ni una partida del torneo con «Seguir» en Partidas.

## 11. Versiones y pestañas antiguas
- **Parámetro propio, `?ajedrez=1`** (`CHESS_TOURNAMENT_CLIENT`, en `shared/clasicos/ajedrez/version.js`), en la dirección del WebSocket y en `/api/online`. Una pestaña que no lo lleva recibe `client_outdated` al entrar y no recibe avisos de torneos de ajedrez.
- **`TOURNAMENT_CLIENT` no se toca.** La Copa Galaxia, que está en otra rama, ya lo sube a 2 para lo suyo, y `online.js` compara `torneo === '1'` a secas. Con parámetros separados da igual cuál se publique antes.
- `VIEWS_VERSION` sube una vez, en el cierre, con su foto.
- Una pestaña antigua que abre «Partidas» con una de `3+0` no se rompe: `partidas.js` ya admite un tiempo que no conoce **[leído]**. `describeChess` sí se rompería, pero esas mesas no llegan a pestañas antiguas.
- **Volver a la versión anterior del servidor**: arranca, no mira las tablas nuevas y no pierde nada. Lo que estaba abierto queda guardado y sigue al regresar. En Partidas quedan filas con motivo `host` y tiempos `3+0` y `7+0`, que esa versión no conoce: entran en la prueba, que es exigida.
- Al arrancar la aplicación no se carga nada de esto.

## 12. Premios, Copa y vitrina

| | Monedas | Experiencia | Cuándo |
|---|---|---|---|
| Cada partida | lo de `AJEDREZ.md` §9 | igual | al acabarla, con sus topes de siempre |
| Terminar el torneo | 40 | 60 | si jugó 2 partidas **de verdad** o más; 3 torneos al día |
| La Copa | 40 más | | si 4 personas o más jugaron 2 de verdad; al día, 2 en clase y 1 con amigos |
| Medallas, descansar, llegar a la final | nada | | se guardan en la vitrina |

**De verdad** es lo de siempre, `PRIZES.real`: 2 minutos y 4 jugadas propias. Sin eso, cuatro amigos que se rindieran en la primera jugada cobrarían en tres minutos. La Copa se guarda en la vitrina igual, aunque no pague.
Son las cifras del torneo del Trivial. Se paga una vez, al entrar en `ceremony`, por persona y en la misma transacción que `paid`. Quien falta ese día cobra igual y lo ve al entrar. Un resultado puesto por el docente cuenta como acabar la partida; ganar paga si se jugaron las jugadas de siempre. Cambiarlo después no mueve monedas (§6.4).
`REASON 'chess_tournament'`. En `activity`, la partida de cada mesa ya cuenta; el torneo no se apunta como otra.
**Logros** (categoría `ajedrez`): `ajedrez-torneo` «De torneo en torneo», terminar 1 · 3 · 10 · `ajedrez-copa` «Copa de Ajedrez», ganar 1.
**Mi vitrina**: la Copa junto a las demás, con mes y clase (la clase solo la ve su dueño), y las medallas debajo. A otras personas, solo la Copa y el mes, como hoy.

## 13. Pantallas

Las muestras, en `/dev/torneo-ajedrez.html`. Rutas: `/ajedrez/torneo/nuevo` · `/ajedrez/torneo/:code` · `/ajedrez/torneo/:code/mandos` · `/ajedrez/torneo/:code/pizarra`.

- **Menú del Ajedrez**: «Crear torneo» junto a «Crear partida», y, si hay uno en marcha, su tarjeta arriba con el próximo día.
- **Crear**, sin bajar en 1366×600: cuándo, quién, días u hora, minutos y ayudas, con «Así será» al lado. Todo viene ya elegido; para la clase bastan dos toques. Menos de un minuto. «Así será» dice los días que son («3 días de clase. Acabáis el jueves 21»), pone el mes cuando cambia («4 de febrero») y avisa si un día pasa de 45 minutos. Pie: «Los días se pueden cambiar cuando quieras».
- **Mis clases**, pestaña **Torneos** del docente: el que está en marcha con «Abrir el torneo» (lleva a la sala de espera, y allí se empieza), su calendario, partidas a medias y quién faltó; y los acabados. En la del alumno, la tarjeta: «Rondas 3 y 4: el martes · Llevas 1 punto».
- **Los días son un plan, no un candado**: el docente abre la ronda cuando quiera. Si un día no se juega, el calendario se corre solo. La final tiene su propio día y se anuncia desde el principio: «La Gran Final: el jueves 21».
- **La sala de espera**, que es lo primero de cada día. Quien juega: «¡Ya estás! Enseguida empezamos» y un reto para calentar. Quien faltó: «¡Qué bien que has vuelto! El jueves no estabas, pero sigues en juego». El docente: quién ha entrado, **quién falta, con su nombre**, qué toca hoy y «¡Empezar con 17!».
- Al abrir el día, a la clase conectada le sale «¡Empieza la ronda 3!» con «Entrar». No interrumpe una partida ni unos deberes.
- Portátil sin ratón: 1366×657, 1366×600 y 1280×585 sin bajar, botones de 44 px. Pizarra: 1rem = 20 px a 1920×1080 y ningún nombre por debajo de 24 px, también con 20 mesas.
- Todo con teclado, con lector de pantalla («Tablero 4. Blancas, Brisa; negras, Trébol. Jaque.»), menos movimiento, letra grande y alto contraste. Ningún `style` escrito en el HTML.

## 14. Textos

| Dónde | Texto |
|---|---|
| Regla, al crear | «Nadie queda fuera: jugáis todas las rondas.» · «Una sola Copa, para quien gana.» |
| Te toca | «¡Te toca con Nebu!» · «Blancas: empiezas tú» · «Negras: juegas después» · «Si tu reloj llega a 0, gana la otra persona.» |
| Pizarra, con quién toca | «¿Con quién te toca?» · «Tablero 6» · «Nadie se levanta: la partida se abre sola» |
| Ganas | «¡Has ganado! +1 punto» |
| Tablas | «Tablas: empate. +½ punto» |
| No ganas | «¡Bien jugado!» · «Ha ganado Quasar» · lo que ha hecho (§6.5) · «Haz tú el mate» |
| Se acaba el tiempo, a las dos personas | «A Nebu se le ha acabado el tiempo» |
| Descansas | «Esta ronda descansas» · «Sois 19: en cada ronda descansa una persona distinta. La próxima la juegas.» |
| Miras | «Mira y piensa. ¡Sin soplar!» |
| Llegas tarde | «¡Ha llegado Copito! Te toca.» · «¡Ya estás! Juegas en la próxima ronda.» |
| Faltaste | «¡Qué bien que has vuelto!» · «El jueves no estabas, pero sigues en juego.» |
| Entre rondas | «Ya llevas 2 puntos» · «¡Puedes llegar a la final!» o «Te quedan 2 partidas» |
| Final | «¡Juegas la Gran Final!» · «Si hay empate, otra partida cortita» |
| No vas a la final | «Tu última partida: con Fósil. Luego, ¡a ver la final!» |
| Cortita | «¡Empate! Otra partida cortita, con los colores cambiados» |
| Final acabada, y otras no | «La Gran Final ha terminado. ¡Enseguida la vemos!» |
| Final aplazada | «La Gran Final: el martes 26.» A la finalista que está: «Tu final es el martes 26. Hoy juegas una partida más.» |
| Final del todo | «¡La Copa de Ajedrez es tuya!» · «¡Medalla de plata! Has llegado a la Gran Final» · «¡Qué bien has jugado! La Copa es para Marea» |
| Otro día | «Vuestra partida se queda guardada. Seguís el martes 19.» · «Os quedan 3 minutos a cada uno.» |
| Pausa | «Un momento: tu profe ha parado los relojes.» |
| Internet | «Se le ha ido internet. Su reloj sigue.» |
| Vuelta | «El juego se ha actualizado. Vuestra partida está igual.» |

Para el docente, si preguntan: «¿Por qué tiene un punto si no ha jugado?» → «Sois impares: en cada ronda le toca descansar a una persona». «¿Y medio punto por faltar?» → «Como unas tablas, para que nadie se quede fuera por faltar un día».

## 15. Seguridad

| Intento | Qué ocurre |
|---|---|
| Decir que has ganado, o pedir rival | no existe ese mensaje |
| Mandar `ct_table` sin ser docente, o de otro torneo | `not_host` |
| Entrar en la mesa de otro con su código | «No hay ninguna sala»: las de torneo no se encuentran |
| Perder a propósito para que gane un amigo | no se puede impedir. Un rival nuevo cada ronda lo hace poco útil |
| Salir y volver a entrar para cambiar de rival | la pareja se decide al empezar la ronda; salir de la partida es rendirse, y gana la otra persona aunque no se haya movido nada (§4.8) |
| Seguir la partida de ayer y rendirse para que no cuente | cuenta: gana la otra persona |
| Quien lleva un torneo con amigos para cuando le conviene | no puede: solo entre rondas, y sin tocar resultados (§6.4) |
| Cobrar torneos sin jugar | hacen falta 2 partidas de verdad (§12) |
| Apagar internet para no perder | el reloj sigue |
| Título con palabrotas | el filtro de siempre |

Sin chat. Los gestos, los de las mesas.

## 16. Pruebas exigidas

**Reglas** (`tests/unit/torneo-ajedrez-reglas*`): las comprobaciones de `pruebas/reglas/comprueba.mjs`, 6000 torneos con faltas, también leídos **tal como salen de la base** (sin línea de falta y con las filas revueltas): nadie en dos mesas ni sin mesa, puntos que cuadran, siempre dos finalistas y un campeón, el mismo orden se mire como se mire, sin repetir rival con más de 12, y descansar dos veces solo si no queda otra. **Ya han encontrado tres fallos** en los borradores: la fuerza de los rivales dependía del orden de lectura; tres personas empatadas que se habían ganado en círculo daban un orden distinto según las filas, y alguien descansaba dos veces tras una falta en «todos contra todos». Además, las tablas de §4.2 y §4.3, casilla a casilla.
**Mesas**: cada punto de §7.1, y que **sin `batch` nada cambia** (pasan intactas las de cartas y ajedrez) · pausa del docente con la gente saliendo y entrando · 2 minutos más · poner un resultado y deshacerlo · guardar con 3 minutos como mucho y seguir · **rendirse e irse con 0 jugadas, y nada más seguir una guardada: gana la otra** · rehacer con 0, 1 y 300 jugadas · rehacer a un paso del mate y que pague igual.
**Servidor** (robots): torneo entero de 4, 6, 7, 19 y 40 · faltar, llegar tarde, irse, volver · finalista que falta, por los dos caminos, y que llega mientras se decide · **corte de internet de toda la clase, 5 minutos, y nadie pierde nada** · acabar por hoy con 7 mesas en juego · llegar a los 2 y a los 4 minutos de una ronda · entre rondas, intentar abrir una mesa de Cartas · tablas, y tablas dos veces · cambiar un resultado y que los puntos se rehagan · reinicio en **cada** momento de §6 y caída sin avisar · volver a la versión anterior y regresar · interruptores apagados a mitad · borrar la cuenta de quien juega, de un rival y del docente · sitio único con los otros cuatro juegos · pagar una sola vez, también con un corte.
**Privacidad**: se busca en el **texto** de lo que recibe un alumno y la pizarra que no haya puntos ajenos ni nada de `host`.
**Peso**: §8.6 con 40 personas y 20 mesas, y `tests/ajedrez-carga.mjs --mesas 20` con el torneo encima.
**Navegador**: dos personas, docente y pizarra, de crear a la Copa · los tamaños de §13 · solo teclado · letra grande y alto contraste · una pestaña antigua.
**Se da por hecho cuando** alguien que no lo conoce monta el torneo de su clase en menos de un minuto; quien juega sabe con quién y cuándo le toca sin preguntar; y al día siguiente, con dos personas menos y una nueva, se abre y sigue con un botón.

## 17. Lo que no se sabe
Cuánto tarda de verdad una partida entre niños de 3.º con panel táctil, y con ello si 7 minutos son los justos: al acabar el primer torneo real se miran `started_at` y `ended_at` y se corrige lo que se propone · cuántas partidas decidirá el reloj (a 7 minutos, entre 1 y 6 de cada 10) y si les fastidia · cuánto se tarda en encender 19 portátiles: aquí no se cuenta, y son 5 o 10 minutos más · si «rivales más difíciles» se entiende con 8 años · Safari, Firefox y la pizarra del colegio.

## 18. Lo que se cambió tras las dos críticas
De uso, 22 fallos; técnica, 18. **Hechos**: 7 minutos y 2 rondas al día · «Acabar por hoy» y guardar todas de una vez · 3 minutos como mucho al seguir otro día · las pantallas de quien no gana, con 0 puntos y con medalla · una sola pantalla sin «Solo lo ves tú» · sentar a quien llega tarde · la final más larga que las demás mesas, y repetida · avisar de que el reloj decide · «tablero» y no «mesa» · el camino acaba en «Última partida» · por qué se descansa · confirmar y deshacer un resultado · sala de espera · mates de 5 segundos y en cola · «lo mejor» sin señalar a quien perdió · el ½ punto por faltar, dicho de otra manera · fechas con mes y aviso de día largo · lo que sí cabe hoy · nombre del módulo y orden de cierre · rendirse da la victoria · los 3 minutos sin nadie · faltas rehechas al leer · parámetro propio · mandos con amigos · `resume` entero · un solo hub en `GAMES` · sin `won` en la lista · partidas de verdad para cobrar · resultado cambiado · números separados en firmes y supuestos · duraciones guardadas · exportar sin rival · dos torneos por clase.
**No, o no del todo, y por qué**:
- *Partida amistosa mientras se espera*: §6.2. Con 2 rondas de 7 se espera poco, y es otro reloj y otro resultado.
- *Entre amigos, proponer 3 rondas de entrada*: el encargo pide todos contra todos con 6 o menos. Se queda así, con «Más corto» a un toque.
- *Que cada persona salga al menos una vez en la pizarra*: se intenta, sin prometerlo. Con 19 personas y 3 por ronda no siempre hay sitio.
