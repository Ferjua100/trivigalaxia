# Torneo de ajedrez: el contrato

Mandan, por encima de este documento, el encargo del dueño y, en lo que aquí no se diga, `AJEDREZ.md`, `CLASICOS.md`, `TORNEO.md` y `AULA.md`.
Marcas: **[medido]** en este ordenador · **[simulado]** con partidas jugadas por un modelo, no por niños (§4.9) · **[leído]** en el código · **[pendiente]** nadie lo ha probado. Sin marca, es una decisión.

## 1. Qué es

Desde el menú del Ajedrez, un docente monta un torneo para su clase (de 4 a 40, con pizarra) o alguien lo monta con sus amigos (de 4 a 16, con código). Primero, unas rondas en las que juega todo el mundo. Las **cuatro** personas que van delante entran en **el cuadro**: dos **semifinales** y la **Gran Final**. Quien la gana se lleva **la** Copa de Ajedrez: hay un solo campeón o campeona, siempre. Durante el cuadro **el resto sigue jugando**: nadie queda eliminado.

En una frase para niños: «En cada ronda juegas con alguien que va parecido. Las cuatro personas con más puntos juegan las semifinales, y luego, la Gran Final.»

| | **Por jornadas** (la que se propone en clase) | **Hoy** |
|---|---|---|
| Ritmo | dos rondas cada día (o una); se guarda y sigue otro día | todo seguido, ajustado a la hora de acabar |
| Minutos por persona | 7 (5, si la clase es corta); en la Gran Final, 10 | 5 |
| Con 19 personas | **3 días de clase**, unos 35 minutos cada uno, más 5 de encender: rondas 1 y 2 · ronda 3 y semifinales · la Gran Final | 3 rondas, semifinales y final: unos 66 minutos |

Hay **cinco partidas** para cada persona, llegue o no al cuadro, y si sois impares alguna descansa una de ellas: con 19, cuatro o cinco. Por eso no se promete nunca «todo el mundo juega». **Con 7 personas o menos no hay semifinales**, solo la Gran Final (§4.2).
Son **el mismo torneo**: solo cambia si después de una ronda viene otra o se cierra hasta otro día. Por eso, a un torneo de «Hoy» que se queda sin tiempo le basta «Acabar por hoy».

## 2. Qué entra y qué no

**Entra**: crear, entrar, rondas, mesas, pizarra, mandos del docente, semifinales, final, ceremonia, vitrina, jornadas, faltas, altas y bajas, reinicios.
**No entra**: rivales de mentira · cuadro desde la primera ronda, ni cuartos de final (§4.2) · partida por el bronce (§4.7) · clasificación con puntuación tipo Elo · torneos entre colegios · invitados sin cuenta · apuntar las jugadas a mano · torneo sin reloj (no habría quien cerrase una ronda: con partidas sin reloj, una de cada diez rondas pasa de 46 minutos **[simulado]**).

## 3. Palabras

| Se dice | No se dice |
|---|---|
| torneo, ronda, puntos | suizo, fase, tabla, liguilla |
| el cuadro, semifinal, «¡Estás en semifinales!» | eliminatoria, cruce, cabeza de serie, clasificarse |
| **tablero 6**, la partida de Nebu y Canela | mesa 6: en un aula, la mesa es el pupitre, y nadie tiene que levantarse |
| «Tablas: empate», ½ punto | tablas a secas la primera vez |
| «Descansas esta ronda. +1 punto» | bye, libre, sin rival |
| «La Gran Final», «otra partida cortita», «pasa Marea» | desempate armagedón, blitz |
| «La Copa es para Marea» | «has perdido», eliminado, último, derrota, trofeo |
| dama, comer, blancas, negras | reina, capturar |
| medalla de plata, medallas de bronce (son dos) | segundo ganador, cuarto puesto |
| «Has hecho los mismos puntos», «había cuatro sitios» | te has quedado fuera, no has entrado, por poco |
| «3 partidas ganadas», desde que hay cuadro | los puntos, que ya no deciden nada (§6.5) |

Sin dar por hecho niño o niña: «Has ganado la Gran Final», «quien ha ganado». En este documento y en el código, «mesa» es la mesa de `tableRooms`; en pantalla, siempre «tablero» o «partida».

## 4. Reglas

Función pura en `shared/clasicos/ajedrez/torneo.js`; el modelo, probado, es `pruebas/reglas/reglas-torneo.mjs`.

### 4.1 Puntos
Ganar, 1. Tablas, ½. Descansar, 1. No jugar una ronda (falta, llegó después, se fue), ½: como unas tablas, así quien falta un día no pierde nada importante. Una partida a medias vale ½ a cada cual mientras no acabe. Se guardan en **medios** (2, 1, 0) para no comparar decimales.
**Todo sale de la lista de partidas.** Los puntos no se guardan: se cuentan. Cambiar un resultado o borrar una cuenta no puede dejar nada descuadrado.
**Una falta no tiene línea en la base.** Al leerla se rehacen, siempre, con `fromBase(gente, filas, rondas)`; y las cuentas van en dos vueltas, primero los puntos de todo el mundo y luego la fuerza de los rivales. En el primer borrador iban en una y la final podía cambiar según el orden en que se leyera a la gente (en 82 de 1500 torneos). Corregido, y `comprueba.mjs` lo mira con las filas y la gente revueltas, al hacer el cuadro y al acabar **[medido]**.
**El cuadro sale solo de las rondas de antes.** Lo que se juega en las semifinales y la final también da puntos, que son de cada persona y sirven para emparejar al resto, pero ya no cambian quién entra. La partida cortita no da puntos.
Perder da 0 y faltar da ½: quien viene y pierde puede llevar menos que quien falta. Y como el medio punto cuenta, **quien ganó dos y faltó (2½) va por delante de quien ganó dos, vino y perdió la tercera (2)**. Es lo que pidió el dueño, para que faltar un día no deje a nadie fuera, y tiene ese precio: con un 8 % de faltas, en 28 de cada 100 torneos entra en el cuadro alguien que no jugó la ronda 3 **[simulado]**. No se presenta nunca como un premio: «El jueves no estabas, pero sigues en juego». Al docente, si toca, se le explica: «Medio punto, como unas tablas, para que faltar no deje a nadie fuera».

### 4.2 Cuántas rondas, y qué viene después

| Personas | Rondas | Después | Días, a 2 rondas |
|---|---|---|---|
| 4 · 5 · 6 | 3 · 5 · 5, todos contra todos | Gran Final | 3 · 4 · 4 |
| 7 | 3 | Gran Final | 3 |
| **8 a 32** | **3** | **semifinales y Gran Final** | **3** |
| 33 a 40 | 4 | semifinales y Gran Final | 4 |

Son **los mismos días que con la final directa** de antes. Con 17 o más, también las mismas rondas en total: las semifinales ocupan el sitio de la última. De 8 a 16 se juega una más, y llena el segundo día, que se quedaba a medias (en «Hoy» son 12 minutos más, o se quita una ronda, §4.3).

**La cuenta: quien lo gana todo entra siempre.** Quienes lo han ganado todo juegan entre sí, así que en cada ronda queda como mucho la mitad: con 32, 16, 8 y **4**; con 33, 17, 9 y 5, y por eso hace falta una más. Para que se cumpla también con faltas y descansos hay dos reglas: a quien lo ha ganado todo se le busca antes que nada otra persona igual (§4.4), y no descansa mientras pueda descansar otra (§4.5). Personas con todo ganado y sin sitio: **ninguna**, de 4 a 40, ni aunque los resultados vayan a mala idea; con una ronda menos, de 17 en adelante y con esos mismos resultados, sobraría gente siempre **[simulado]**. Quien ha empatado o faltado alguna vez sí puede quedarse fuera por poco.

**Con 7 o menos no hay semifinales.** Entrarían 4 de 5, o 4 de 7, y el cuadro diría a toda la clase quién va por detrás: justo lo que no se hace nunca. La regla es que **entre como mucho la mitad**. No se pierde emoción: con 4, 5 o 6 cada persona juega contra todas y las dos mejores, la Gran Final con su cuadro de una sola partida; y no cambia quién gana (con 6, la mejor gana el 28 % con final directa y el 33 % con semifinales; con 7, el 25 y el 27: dentro del azar) **[simulado]**. Al crear se dice: «Con 8 o más, también hay semifinales».

**Cuartos de final, no.** Con mucha gente cabrían sin alargar (con 19, dos rondas y cuartos; con 40, tres). Pero dos rondas ordenan muy poco: con 19 haría falta desempatar **siempre** para entrar, y en 2 de cada 10 torneos decidirían las suertes (con semifinales, en 1 de cada 100), y a cambio la mejor no gana más: 19 % y 20 % **[simulado]**. Un solo cuadro, siempre igual, se entiende y se ve mejor.

**Qué posibilidades tiene cada quien**, con 19 **[simulado]**:

| De quien mejor juega a quien está empezando | Entra en semifinales | Llega a la final | Gana la Copa |
|---|---|---|---|
| la 1.ª | 43 % | 29 % | 19 % |
| 2.ª y 3.ª, cada una | 35 % | 22 % | 12 % |
| de la 4.ª a la 6.ª | 28 % | 15 % | 8 % |
| de la 7.ª a la 13.ª | 20 % | 9 % | 3 % |
| de la 14.ª a la 19.ª | 11 % | 4 % | 1 % |

Gana quien mejor juega igual que con la final directa (1 de cada 5). Lo que cambia es que **el doble de gente llega viva al último tramo**: quien gana sus dos primeras partidas entra en semifinales 7 veces de cada 10; antes, a la final, 4. Y lo que no cambia: con 19, quien pierde una de las dos primeras casi nunca entra (de 1 a 5 veces de cada 100); con 12, entre 1 y 3 veces de cada 10; con 8, la mitad. Por eso no se le promete (§6.5). **Nada de esto se dice al docente como un dato**: depende de cómo jueguen, y no se sabe.

El número de rondas se fija con **quienes juegan o descansan en la ronda 1**, contando a quien llega en sus 3 primeros minutos (§6.3), y ya no cambia si luego viene o falta alguien.

### 4.3 Minutos y lo que propone el juego
Minutos por persona: **5, 7 o 10**. Una ronda ocupa `2 × minutos + 2`: casi siempre hay una mesa que apura los dos relojes. No hay 15: una ronda sola pasaría de media hora; a quien le falte, el docente le suma 2 minutos.

**Lo que dura la clase.** Al crear por jornadas hay una pregunta más, ya contestada: «Tu clase dura **45 min**», de timbre a timbre, de 30 a 60 y de 5 en 5 (`lesson`). De ahí se quitan 5 minutos para encender los portátiles (`SETUP`, **supuesto**, §17) y se propone lo primero que quepa (`fitDay`):

| Clase, de timbre a timbre | Un día de rondas | El día de la final | Semifinales enteras y final, el mismo día |
|---|---|---|---|
| 30 min | 1 ronda de 10 · 25 min | a 7 · 22 | no cabe: la final, otro día |
| 35 min | 2 de 5 · 27 | a 10 · 28 | a 5 · 30 |
| 40 min | 2 de 7 · 35 | a 10 · 28 | a 5 · 34 |
| **45 min** | **2 de 7 · 35** | **a 10 · 28** | a 7 · 38 |
| 50 min | 2 de 7 · 35 | a 10 · 28 | a 10 · 44 |
| 55 o 60 min | 2 de 7 · 35 | a 10 · 28 | a 10 · 44, y aún caben partidas a medias |

El docente puede elegir otra cosa; si no cabe, se le dice con la cuenta hecha: «Con encender, 52 min: no cabe». `lesson` se puede cambiar después (§8.4), y con amigos no existe.
**¿Cabe de verdad?** El día de la ronda 3 y las semifinales, con 19 personas y contando 5 minutos de encender **[simulado]**: con 45 minutos, en 98 de cada 100; con 40, en 87; con 35 (a 5 minutos por persona), en 96; con 50 o más, siempre. **Si ese día hay antes una partida guardada**, son hasta 6 minutos más y con 45 ya solo cabe en 1 de cada 4 veces (con 50, en 96 de cada 100). Por eso la sala de espera dice el total de **ese** día, con lo que quedó a medias dentro («unos 41 minutos», `todayMinutes`), y tiene al lado «¿Vais justos? Que sean tablas».
**No se empieza lo que no da tiempo a jugar.** Al acabar una ronda, si a la clase le quedan menos de la mitad de los minutos de otra (`worth`: minutos por persona, más 2), el día se cierra solo y lo que toque pasa al siguiente. El docente puede dar a «Una ronda más». Si suena el timbre a mitad, se guarda (§4.8): con lo que se propone, a mitad de las semifinales pasa en 5 de cada 100 días como mucho si no había nada pendiente **[simulado]**.

**Por jornadas se proponen 2 rondas al día a 7 minutos.** Con 19 personas, un día **[simulado]**, sin contar el encender:

| | 2 de 5 | **2 de 7** | 1 de 10 | 2 de 10 |
|---|---|---|---|---|
| Se anuncia (`dayMinutes`) | 27 min | **35** | 25 | 47: no cabe en 45 |
| 9 de cada 10 días caben en | 27 | **35** | 25 | 47 |
| Cada persona juega, de media | 17 | **21** | 13 | 26 |
| Quien acaba espera, de media (1 de cada 10, más de) | 2 (6) | **4 (9)** | 7 (14) | 7 (14) |
| Días de clase, con la final | 3 | **3** | 5 | 3 |
| Decide el reloj, si mueven deprisa / normal / despacio | 21 / 49 / 72 % | **12 / 34 / 60 %** | 4 / 19 / 42 % | 5 / 18 / 43 % |

Con 7 se juega dos veces cada día, quien descansa o llega tarde a la primera juega la segunda, y con un día de clase a la semana son 3 semanas y no 5. «1 ronda al día» con 10 minutos queda como la manera tranquila, a un toque. La última fila es la que menos se sabe: otro modelo da de 4 a 8 de cada 10 a los 5 minutos. Por debajo de 5, solo la cortita de la final.
**El día de la última ronda y las semifinales** dura lo mismo: con 19, 34 minutos la mitad de los días y 35 en 9 de cada 10; con alguna cortita (1 día de cada 11), hasta 41 **[simulado]**. Las demás mesas van también a 7: con 5 se vería mejor el final de las semifinales, pero no se ganaría tiempo y la mayoría jugaría menos. Aun así, cuando acaban las semifinales ya han terminado 7 de cada 10 mesas.

**El día de la final**: la Gran Final, a **10 minutos** por persona, y las demás mesas a **5**, para que lleguen a verla: con 19, cuando acaba la final ya han terminado 8 de cada 10 mesas (si todas fueran a 7, la mitad), y hasta la Copa se espera 1 minuto de media, no 4 **[simulado]**. Se anuncian 28 minutos; con cortita, unos 36 como mucho. **Si ese día hay algo antes** (las semifinales enteras o partidas a medias), la final va a los minutos que quepan: 10, y si no 7, y si no 5 (`finalDay`); así cabe en 9 de cada 10 **[simulado]**. Si no cabe ni a 5, pasa al siguiente día de clase, y **se dice al acabar el día de antes**, no esa mañana. En «Hoy», la final va a los minutos del torneo y las demás a 5.

**En «Hoy»** (`proposal(gente, minutosLibres)`): entrar y ceremonia, 6 minutos; más las rondas, las semifinales y la final.

| Personas | 55-60 min | 70 min | 90 min | 120 min |
|---|---|---|---|---|
| 4 o 7 | 3 y final · 5 min | 3 y final · 7 min | igual | 3 y final · 10 min |
| 5 o 6 | 3 y final · 5 min | 4 y final · 5 min | 5 y final · 5 min | 5 y final · 7 min |
| 8 a 16 | **2**, semifinales y final · 5 min | 3, semifinales y final · 5 min | 3, s. y f. · 7 min | 3, s. y f. · 10 min |
| 17 a 32 | no cabe | 3, semifinales y final · 5 min | 3, s. y f. · 7 min | 3, s. y f. · 10 min |
| 33 a 40 | no cabe | no cabe | 4, s. y f. · 5 min | 4, s. y f. · 7 min |

Hacen falta, como poco, 54 minutos (hasta 16 personas), 66 (hasta 32) y 78 (hasta 40). Son los mismos de antes; con 19 a 5 minutos, 64 la mitad de las veces y 67 en 9 de cada 10 **[simulado]**. Lo que ya **no** se ofrece es quitar una ronda con 17 o más: alguien podría ganarlo todo y no entrar. Con 16 o menos se puede bajar a 2. Con 5 o 6 y poco rato no juegan todos contra todos: se dice «3 rondas».
**Si no cabe entero**, «Crear» se apaga y al lado sale lo que sí cabe: «Entero no cabe. Pero podéis empezar hoy», con «Hoy, 2 rondas», los días que siguen y un botón, «Empezar hoy y seguir», que lo deja por jornadas a 5 minutos. Con 19 en una hora de clase, es lo normal.
**Entre amigos** no hay hora: se dice lo que dura. A partir de una hora se avisa, con un botón al lado: con 5 o 6 (todos contra todos, 78 minutos), «Más corto: 3 rondas» (con la final, 54); de 8 a 16 (66 minutos), «Más corto: 2 rondas» (con semifinales y final, 54).
Con hora, si va con retraso, al cerrar una ronda el juego propone **«Semifinales ahora»** (con 7 o menos, «Ir a la final ahora»). Solo se puede si caben todas las personas que lo han ganado todo (`canCut`); si no, el botón dice por qué: «Falta una ronda: 5 personas lo han ganado todo». Las semifinales no se saltan nunca: si no da tiempo, «Acabar por hoy». Nunca corta una partida.

### 4.4 Quién juega con quién
- **6 o menos**: calendario de todos contra todos, barajado. Si falta alguien, o llega alguien nuevo, se empareja como en los grupos grandes, evitando repetir; entonces a veces se repite (en 6 personas con un 8 % de faltas, en 47 de cada 100 torneos **[simulado]**).
- **Más de 6**: con alguien que lleva los mismos puntos o casi; quienes lo han ganado todo, entre sí (§4.2). **En las rondas, nunca dos veces con la misma persona** (0 repeticiones de 8 a 40 personas, con faltas del 20 % y bajas **[simulado]**). Con 12 o menos y muchísimas faltas puede no haber otra pareja posible: entonces sí.
- **Mientras se juega el cuadro**, el resto se empareja igual, cada cual con quien va parecido, y descansa alguien si son impares. Quienes pierden una semifinal juegan la última ronda como una persona más. De 12 en adelante, si no falta nadie, tampoco se repite rival; con 8, en 1 de cada 4 torneos: «¡La revancha!».
- **Con 6 o menos, en la última ronda quien no juega la final repite rival**: ya han jugado todos con todos. «¡La revancha!».
- Entre quienes van igual, al azar. Blancas, para quien las haya llevado menos; si van igual, a suertes.
- **Solo cuando no hay semifinales ni todos contra todos** (7 personas, o 5 y 6 con prisa): en la última ronda, las dos personas que van delante no juegan entre sí, para que la final no sea la misma partida otra vez. Con semifinales no hace falta: nunca se repite la recién jugada.
- **El número de mesa es a suertes** y el orden de la lista también: no pueden decir quién va mejor o peor.
- Coste: menos de 10 ms en el 99 % de las rondas y 90 la peor, con el ordenador cargado **[medido]**.

### 4.5 Quien descansa
Si sois impares descansa una persona, distinta cada vez, a suertes **entre la mitad que lleva menos puntos**, y nunca quien lo ha ganado todo si puede ser otra. Se lleva 1 punto. En las semifinales y la final no descansa nadie del cuadro, y en la última ronda tampoco quienes jugaron una semifinal, mientras pueda descansar otra persona (`keep`). **Se dice por qué**: «Sois 19: en cada ronda descansa una persona distinta». Se descansa dos veces solo si ya han descansado todos.
**Quien descansa durante las semifinales o la final tiene un papel, si quiere**: su portátil le dice «¿Presentas las semifinales?», con dos frases escritas para leer en voz alta y, al lado, el cuadro. Si no quiere, mira o hace retos: no se apunta ni se pregunta otra vez.
Por qué no quien va última, como en los torneos de mayores: descansar diría a la clase quién va última (desde la ronda 2 acertaría la mitad de las veces; así, 5 de cada 100) **[simulado]**. Y por qué no quien lo ha ganado todo: con otro punto regalado sobraría gente invicta; pasaba en 14 de cada 2500 torneos de 25 a 32 personas, y así en ninguno **[simulado]**.

### 4.6 Quién entra en el cuadro
Las cuatro personas con más puntos al acabar las rondas (con 7 o menos, las dos). **Si hay empate a puntos**, en este orden:
1. quien ha jugado más rondas (descansar cuenta; faltar, no): **a los mismos puntos**, quien vino pasa por delante de quien faltó (con más puntos, no: §4.1);
2. quien ha jugado con rivales con más puntos;
3. quien ganó en las partidas entre quienes empatan;
4. quien ha ido más rato por delante;
5. quien ha jugado con rivales que, a su vez, tuvieron rivales con más puntos;
6. a suertes (el número se saca al entrar en el torneo, así el orden no baila).

El mismo orden dice quién es 1.ª, 2.ª, 3.ª y 4.ª. **El número no se enseña**: en el cuadro solo hay caras y nombres.
En pantalla, una frase, la que toque: «Iban igual. Pasa quien ha jugado más rondas» · «… quien jugó con rivales más difíciles» (el 2 y el 5) · «… quien ganó la partida entre las dos personas» · «… quien ha ido más rato por delante» · «… y lo hemos echado a suertes». En la pizarra, en general y sin nombrar a quien se queda fuera: «Había empate a puntos. Han contado los puntos de los rivales». Si lo decidió otra cosa, la suya: «… las partidas entre quienes empataban» · «… quien ha ido más rato por delante» · «… lo hemos echado a suertes».
**Se cuenta antes, no solo después**: tras la ronda 2, junto al cuadro vacío: «Si hay empate, cuentan los puntos de tus rivales».
**A quien ha empatado y no entra se le dice, solo en su portátil** (`you.tied`): «¡Has hecho 2½ puntos! Los mismos que alguien de semifinales. Solo había cuatro sitios, y han contado los puntos de los rivales». De media son 5 personas en cada torneo de 19 **[simulado]**; callarlo es dejar que lo descubran solas y crean que es un fallo.
**El docente lo puede explicar con números** (`cutReport`): «¿Por qué estas cuatro?», en sus mandos, dice quiénes empataban y qué lo decidió: «Los rivales de Brisa suman 4½ puntos; los de Tornillo, 4». No sale nunca en la pizarra; con una sola pantalla, va dentro de «Las partidas».
**Perder pronto pesa más que perder tarde**: con dos victorias y una derrota entra el 2 % si se perdió la ronda 1, el 10 % si fue la 2 y el 41 % si fue la 3 **[simulado]**, porque quien pierde pronto juega luego con rivales de menos puntos. Es propio de este tipo de torneo y no se arregla sin más rondas; se deja así.
**Pasa casi siempre, así que hay que decirlo bien**: cuatro sitios para 19 personas son pocos, y hace falta desempatar en 9 de cada 10 torneos (con 8, en 2; con 12 y 16, en casi todos; con 28, en 4; con 40, en 9). Lo resuelven los rivales en 8 de cada 10, haber ido por delante en casi todos los demás, y las suertes en 1 de cada 100 **[simulado]**. Los puestos 1 y 5 se han añadido por eso: sin el 5, las suertes decidían 1 de cada 10 torneos.
**Para entrar** hay que haber jugado una partida como poco y no haber faltado a más de dos rondas, que es un día: así, quien falta un día no se queda sin opción. Si no hay cuatro personas así, se completa con las demás.

### 4.7 El cuadro: semifinales, Gran Final y un solo ganador
**Las semifinales.** 1.ª contra 4.ª y 2.ª contra 3.ª, a la vez que las demás mesas y a los minutos del torneo.
- **Si alguna de las dos parejas ACABA de jugar entre sí** (la última ronda, a menudo el mismo día), se cambian: 1.ª contra 3.ª y 2.ª contra 4.ª. Con 19 pasaría en 4 de cada 10 torneos; así, en ninguno, y no cambia quién gana **[simulado]**. Si también repitieran, manda el orden. La 1.ª y la 2.ª no se cruzan nunca antes de la final. Que se repita una partida de otro día no importa: «¡La revancha!».
- **Tablas: lo mismo que en la final**: otra cortita, de 3 minutos por persona y con los colores cambiados; y si también, pasa quien llegó por delante. Sale alguna en 1 torneo de cada 11.
- **Quien no pasa tiene medalla de bronce en ese momento**: «¡Medalla de bronce! Has llegado a semifinales». Son **dos bronces** y no hay partida por el tercer puesto: nadie del cuadro se va sin medalla, nadie pierde dos veces delante de la clase, y no hacen falta más reglas. En la última ronda juegan una partida más, como el resto.
- **Quien se ganó un sitio y no pudo venir también tiene su bronce**, aunque jugara otra persona en su lugar: `missed`. Con eso puede haber tres bronces, o cuatro si faltan dos. No pasa si se decidió esperar.
- Llegar por delante ayuda, y poco: la Copa es de la 1.ª en 28 de cada 100 torneos; de la 2.ª, en 29; de la 3.ª, en 23, y de la 4.ª, en 20 **[simulado]**.

**La Gran Final** es la última ronda. El resto juega **a la vez** su última partida y, al acabar, la mira.
- Colores, en todo el cuadro: si ya habían jugado, al revés que la última vez; si no, §4.4. Con 19, las dos finalistas ya habían jugado en 3 de cada 10 torneos (con la final directa, en 5).
- **Si acaba en tablas, otra partida cortita**: 3 minutos por persona y colores cambiados. **Si también, gana quien llegó por delante** en las rondas (§4.6). Se dice **antes** de empezar la cortita: «Si volvéis a empatar, la Copa es para Marea, que llegó por delante».
- Una partida del cuadro decidida por el docente (§6.4) no admite tablas: tiene que elegir a alguien, o la cortita.
- **Nadie se la pierde.** Si la final acaba antes que las demás mesas, la pizarra no pone el nombre en grande: «La Gran Final ha terminado. ¡Enseguida la vemos!». A quien la ha ganado: «¡Has ganado la Gran Final! La Copa, en un momento». Y la ceremonia empieza siempre repitiendo en la pizarra **las cinco últimas jugadas**, despacio, hasta el final (unos 12 s). Con las semifinales no se espera: en cuanto acaba una, el cuadro se rellena.
- Quiénes juegan cada cosa queda **fijado** (`cup`): las semifinales, al cerrar la última ronda; la final, al acabar las semifinales. Lo que se juegue después no lo cambia; solo una falta (§6.3).

La cortita saldrá en la final 1 torneo de cada 20 o 25, y la segunda regla casi nunca (menos del 1 %). La final la gana la mejor de las dos entre 6 y 7 veces de cada 10, según el modelo **[simulado]**: hay emoción y no es una lotería.
- **Copa**, una, para quien gana. **Medalla de plata** para la otra finalista y **de bronce** para quienes jugaron una semifinal, o se la ganaron, y no jugaron la final. Con 7 o menos, un solo bronce, para quien va tercera al acabar todo. Las medallas no se llaman ganar, y cada una tiene su pantalla (§6.5).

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

**Guardar para otro día.** Cada partida se guarda con sus jugadas y sus relojes, pero **con 3 minutos como mucho en cada uno**, y se dice al guardarla: «Seguís el martes, con 3 minutos en cada reloj». Así, al volver, nadie espera más de 6. **Las semifinales, la Gran Final** y los torneos con amigos guardan los relojes enteros, y las partidas del cuadro no se dan nunca por tablas: se guardan.
**Si suena el timbre a mitad de las semifinales**: se guardan la que falte (o las dos), también si iba por la cortita, y las demás mesas. La que haya acabado ya cuenta, y el cuadro lo enseña. El próximo día, primero lo que quedaba (unos 7 u 8 minutos; 11 como mucho) y después la Gran Final, a los minutos que quepan (§4.3). Al guardar, el docente elige: **todo** (las semifinales con sus relojes enteros y las demás con 3 minutos) o **solo las semifinales**, y las demás acaban en tablas. El resto lo sabe antes de irse: «El jueves, primero acaban las semifinales. Tú, retos o a mirar». Si el timbre suena antes de empezarlas, van enteras delante de la final, según la tabla de §4.3.
**Las guardadas se siguen al empezar el siguiente día, antes de la ronda nueva**, y las demás personas hacen retos o miran. El docente tiene a mano «Que sean tablas y seguimos». Si ese día falta alguna de las dos, quedan en tablas al empezar la ronda; si es una semifinal, §6.3. Antes de hacer el cuadro y antes de la final no puede quedar ninguna a medias.
En las mesas de torneo no se puede proponer «otro día»: lo decide quien lleva el torneo. Proponer tablas, sí, como siempre.

### 4.9 De dónde salen los números
`pruebas/reglas/` (con semilla; `LEEME.txt` dice qué mide cada guion): 9201 partidas jugadas con el motor de verdad y torneos de 4 a 40 personas, con faltas del 8 % y del 20 %, llegadas tarde y bajas.
**Supuesto y no medido con niños**: cómo de bien juegan, qué niveles hay en una clase (la mayoría, principiantes; una o dos personas por clase que van a ajedrez) y cuánto tardan en mover (7,5 s de mediana; se probó también con 5 y 11). `AJEDREZ.md` no tiene partidas de niños medidas. Las reglas de antes, con final directa, las revisó otra persona con un simulador propio; **el cuadro, todavía no**. Sí ha pasado `comprueba.mjs`: 24.000 torneos enteros al azar, de crear a la Copa, sin un fallo **[medido]**. Las cifras de empates por entrar y de lo que cuesta una derrota son de los guiones de la última crítica (`pruebas/critica-cuadro/`), con el mismo modelo de partidas.
- **Firme**: cuántas rondas y que nadie con todo ganado se quede fuera (es una cuenta), que no se repita rival, cuántas veces falta alguien del cuadro, cuánto ocupa un día.
- **Depende de cómo jueguen**, y puede variar mucho: quién gana (20 a 50 % quien mejor juega), quién gana la final (61 a 75 %), cuántas veces hay que desempatar para entrar y cuántas partidas decide el reloj (a 5 minutos, 21 a 85 %).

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

`phase` de un torneo abierto. Cada momento tiene su relevo automático: **el docente no hace falta para avanzar**, salvo para empezar el día y elegir si falta alguien del cuadro.

| `phase` | Pizarra | Quien juega | Pasa a la siguiente |
|---|---|---|---|
| `lobby` | código, «Ya estáis 17 de 19» | «¡Ya estás! Enseguida empezamos», con un reto para calentar | «¡Empezar con 17!» (4 o más el primer día; 2 los demás). El docente ve los nombres de quienes faltan |
| `resume` | «Primero, las partidas a medias» | su partida, o retos | al acabar esas mesas (6 minutos como mucho; 11 si es una semifinal, y algo más con cortita, §4.8) o con «Que sean tablas y seguimos», que no vale para una semifinal. Solo si las hay |
| `pairs` | «¿Con quién te toca?», todas las mesas; en semifinales y en la final, las suyas arriba y en grande | «¡Te toca con Nebu!», color y mesa | 15 s; con amigos, 8. Va **antes de cada** `round`, `semis` y `final` |
| `round` | todas las mesas en directo, y los momentos de §6.6 | su partida; al acabar, §6.2 | al acabar la última mesa |
| `between` | «¡Ronda 3 acabada!», lo mejor de la ronda y, desde la 2, el cuadro vacío y, aparte, «Van delante hoy» | sus puntos y su camino | 30 s, y a `pairs`; si hoy no toca más, a `dayend`. Tras la última ronda y tras las semifinales, 15 s y a `cup` |
| `dayend` | «Ronda 3 y semifinales: el martes» | «Ronda 3: el martes. Ese día sabrás con quién te toca» | se cierra y se guarda a los 60 s, sin esperar a nadie. El docente puede dar antes a «Una ronda más» |
| `cup` | **el cuadro**, con sus caras: «¡Las semifinales!», y luego «¡La Gran Final!» | primero, «¡Mira la pizarra!»; cuando ha llegado la última cara (7 s), «¡Estás en semifinales!», «¡Juegas la Gran Final!» o con quién le toca | 15 s, y a `pairs`; por jornadas, si no toca hoy, se anuncia el día («el jueves 21») y se cierra como `dayend` |
| `semis` | las dos semifinales en grande y las demás mesas, pequeñas; al acabar una, el cuadro se rellena | su partida, o mirar una semifinal | al acabar las dos, con sus cortitas, **y** las demás mesas; a `between` («¡Ya hay finalistas!») |
| `final` | el tablero de la final, en grande | su partida o mirar la final | al acabar la final, con su cortita, **y** las demás mesas (§4.7) |
| `ceremony` | las cinco últimas jugadas de la final, el cuadro completo, la Copa, el podio (Copa, plata y dos bronces) y la foto | su premio | 60 s; en la pizarra se queda |

**La sorpresa es de toda la clase a la vez.** Las caras tardan unos 6,5 s en volar a su sitio en la pizarra. Hasta entonces (`REVEAL`, 7 s) el servidor **no manda** a los portátiles ni `cup` ni `you.cup`, solo `reveal: true`. Si no hay ninguna pizarra conectada, como entre amigos, va todo desde el principio y las caras vuelan en cada portátil.
`tour.stage` dice en qué tramo se está: `'rounds'`, `'semis'` o `'final'`. Hace falta porque `pairs` y `between` se repiten en los tres.

**La cortita no es un momento del torneo, sino de su partida** (`state: 'tie'`, 12 s, y sigue con `leg: 2`): las dos semifinales pueden tener la suya a la vez, y las demás mesas siguen. La pizarra lo dice en grande si es la final («¡Empate! Otra partida cortita») y dentro del cuadro si es una semifinal.
Con 7 personas o menos, de la última ronda se pasa a `cup` con la final, y no hay `semis`.

`paused: { by: 'host'|'restart'|'net' }` va por encima: para los relojes de todas las mesas de una vez. **`net`**: si en 10 s se cae la mitad de las conexiones o más, el torneo se para solo y sigue cuando vuelve más de la mitad. Mientras, no se cierra ninguna mesa; a los 10 minutos, se guarda todo (§10).

### 6.1 «Te toca»
Una pantalla: con quién (cara y nombre), y color con «empiezas tú» o «juegas después». Debajo, lo único que hay que saber: «7 minutos por persona. Si tu reloj llega a 0, gana la otra persona». La partida se abre sola; el número de tablero va en pequeño, junto a la ronda. En la pizarra, en grande: **«Nadie se levanta: la partida se abre sola»**.

### 6.2 Quien acaba antes o descansa
Dos cosas y ninguna obligatoria: **hacer retos** (los de siempre, con sus premios de siempre) o **mirar una partida**, con una línea: «Mira y piensa. ¡Sin soplar!». Se ve lo que queda («Quedan 6 minutos»). Al empezar la ronda siguiente se corta sola; el reto a medias no se pierde ni cuenta como fallo.
No hay partidas amistosas mientras tanto: con 2 rondas de 7 minutos se espera 4 de media, serían un segundo reloj y otro resultado que explicar, y habría que cortarlas a medias.

### 6.3 Llegar tarde, faltar, irse
- **Llega con la ronda empezada**. En los **3 primeros minutos**, si alguien descansa y aún no han jugado, se sientan: «¡Ha llegado Copito! Te toca», y ya no descansa nadie. Igual si llegan dos. El +1 de descansar se apunta pasados esos 3 minutos. Si no puede ser, mira o hace retos y juega la siguiente, que casi siempre es el mismo día.
- Se empareja a quien está conectado **en ese momento**: nadie se queda esperando a alguien que ha faltado.
- **Llega nuevo otro día**: entra con ½ punto por cada ronda que no estaba. Puede entrar en el cuadro si no se ha perdido más de dos rondas (§4.6). Si llega más tarde, o con el cuadro ya hecho, juega igual que el resto, y no se le dice como un castigo.
- **Falta**: ½ punto por ronda. Con un 8 % de faltas al día, la persona que menos juega de una clase de 19 juega de media 2,4 de 5 partidas **[simulado]**.
- **Se va**: su próxima ronda ya no la cuenta; puede volver. Si se quedan impares, descansa alguien.
- **Falta quien iba a jugar el cuadro.** Con un 8 % de faltas y 19 personas, para las semifinales falta alguien en 3 de cada 10 torneos (casi siempre quien ganó las dos partidas del primer día y no ha venido el segundo) y para la final, en 15 de cada 100; con un 20 %, en 6 y en 4 de cada 10 **[simulado]**. El docente elige, **una sola vez aunque falten dos o más**:
  - **Esperar a otro día.** Hoy se juega una ronda más, **también quienes están en el cuadro**: ya no cambia quién entra, y a esas personas se les dice: «Esta partida no cambia tu semifinal». En la pizarra, «Las semifinales: el jueves 21», sin nombrar a quien falta. *Si se esperaba a las semifinales*, ese día van delante de la final, que se juega a los minutos que quepan (§4.3): con 45 minutos de clase, 38 en total, y el torneo no se alarga. *Si se esperaba a la final*, se corre un día: ese día va lo primero, con toda la clase mirando, y luego la Copa, unos 25 minutos. Si ese día vuelve a faltar alguien, se vuelve a preguntar.
  - **Que entre quien va después.** *En las semifinales*, la 5.ª (y la 6.ª…): el orden se rehace con quienes están y quien ya estaba dentro no sale. *En la final*, **quien jugó la semifinal con quien falta**; si tampoco está, quien perdió la otra; y si no, quien vaya detrás en el orden. Si faltan las dos finalistas, juegan la final las dos personas que perdieron las semifinales. Quien se ganó un sitio y no pudo venir tiene su medalla de bronce, también si era de semifinales (§4.7), y al volver lo lee claro: «Te ganaste un sitio en semifinales. El martes no estabas, y jugó Tornillo. ¡Medalla de bronce!».
  - **Una semifinal guardada a medias y falta alguien**: esperar, o **pasa quien está**. Si faltan las dos, pasa quien llegó por delante y se mira la final como arriba.
  - Los botones dicen los nombres, el día **y lo que cuesta cada cosa**: «Esperar a Brisa. Las semifinales, el jueves 21, antes de la final: ese día, unos 38 minutos» · «Que juegue Tornillo. Hoy, como estaba previsto: unos 16 minutos más». **No viene nada marcado**, ni aquí ni en la final: el botón pone «Elige una» hasta que se elige. Solo los ve el docente.
  - **Se avisa antes de empezar**, cuando aún se puede ir a buscar a alguien: en la sala de espera, entre quienes no han entrado, va señalada la persona que juega la final o que puede llegar a semifinales (`host.key`). Si mientras elige llega quien faltaba, todo sigue como estaba.
  - **Si hoy no hay cuatro personas**, no hay semifinales: esperar (lo recomendado) o Gran Final directa entre las dos que van delante.
- **Con amigos no lo elige nadie**: a los 2 minutos entra quien va después. Quien lo creó puede ser justo esa.

### 6.4 Mandos del docente
**A la vista, siempre los mismos tres**: Pausar / Seguir · **Acabar por hoy** · Abrir la pizarra. En «Más»: Semifinales ahora (con 2 rondas jugadas, si caben todas las personas invictas, §4.3; con 7 o menos, Ir a la final ahora, con 3) · Que todas sean tablas y siguiente ronda (las del cuadro, no) · Una ronda más hoy (o las semifinales, o la final, si es lo que toca) · Terminar sin final (sin Copa; pide confirmar). Entre rondas, el botón grande dice lo que viene, «Empezar la ronda 3» o «Empezar las semifinales»; si no lo toca, empieza sola. Desde que hay cuadro, **«¿Por qué estas cuatro?»** (§4.6).
**Acabar por hoy** (`later`) no se apaga nunca. Un toque y una pregunta para todas las mesas: «**Guardar las 7 partidas**», ya elegido, o «Que sean tablas». En semifinales las dos opciones son «Guardarlo todo» y «Guardar solo las semifinales» (§4.8): las del cuadro se guardan siempre. Si cierra el portátil sin más, a los 10 minutos ocurre lo primero solo.
**De una partida** (se toca y se ve grande): parar su reloj (se ve en los mandos y **vuelve solo a los 3 minutos**, salvo que lo pare otra vez) · **2 minutos más** a cada reloj, con «La ronda puede durar 4 más» · dejarla para otro día · poner el resultado. Poner el resultado pregunta («¿Gana Rulo? La partida se acaba aquí»), y durante 8 segundos hay **Deshacer**: la mesa está solo en pausa y no se ha cerrado nada.
**Cambiar un resultado**, hasta que empieza la ronda siguiente: cambia en el torneo, y los puntos se rehacen solos, y el cuadro también si era de la última ronda, o quién pasa si era una semifinal; se corrige «ganada» o «perdida» en las Partidas de las dos personas; **las monedas no se tocan**, ni para dar ni para quitar.
La mesa se marca sola con «3 min sin mover» o «Se le ha ido internet». Es un aviso, no una tarea: si no hace nada, decide el reloj.

**Con una sola pantalla** (el portátil del docente es lo que se ve en la pizarra): la pizarra lleva la barra del torneo del Trivial, que se esconde sola, con Pausar · Acabar por hoy · Las partidas · Sonido · Más (`views/clase/torneo/barra.js`, la misma pieza). Ahí no se enseña nada de nadie: si falta alguien del cuadro o una mesa lleva rato parada, solo un punto, **«Hay algo que decidir»**, y se abre al tocarlo. **Nunca se escribe «Solo lo ves tú»**: el juego no puede saber si la pantalla está reflejada.

**Con amigos** lo lleva quien lo creó, que también juega. Por eso: pausar, solo entre rondas; sin poner resultados, sin «Que sean tablas» y sin «Semifinales ahora»; «Acabar por hoy» siempre guarda, con los relojes enteros.

### 6.5 Quien no gana
En cada ronda pierde casi la mitad de la clase, así que su pantalla importa tanto como la otra. Mismo sitio, mismo tamaño y mismos colores que ganar; sin confeti, con su guía al lado.
- **Título**: «¡Bien jugado!». Debajo, «Ha ganado Quasar».
- **Lo suyo**: lo que ha hecho de verdad en **esa** partida. Ya existe: `facts()` de `views/ajedrez/voz.js` («Has comido 5 piezas», «Has dado 3 jaques», «Has enrocado en la jugada 7»…, tres como mucho), que se cuenta de las jugadas y nunca pone nota. Aquí se usa la misma, sin otra función.
- **Un paso útil**: si fue jaque mate, **«Haz tú el mate»**, que también existe (`openMate`, en `views/ajedrez/final.js`): buscar en ese tablero el mate que le han dado. Si no, «Ver mi partida». Y los retos. Y qué viene: «Ronda 2: enseguida» o «Ronda 3: el martes».
- **Nunca un 0.** Sin puntos, en el sitio de los puntos pone «3 partidas jugadas»; en la lista, la ronda perdida lleva un visto y su dato («Has comido 4 piezas»); y al acabar el torneo salen sus tres mejores números entre partidas, puntos, jaques mate, jugadas y piezas comidas, sin ceros.
- **La Gran Final**: «¡Medalla de plata!», su cara con la medalla en grande, «Has llegado a la Gran Final» y «Ya está en tu vitrina». Quién ha ganado, en pequeño.
- **Una semifinal**: primero la medalla, a pantalla completa e igual de grande que la de plata, 5 segundos o hasta que toque: «¡Medalla de bronce! Has llegado a semifinales». Quién ha pasado, en pequeño. Después, su partida, con lo que ha hecho y «Haz tú el mate», y qué viene: «Te queda una partida, y luego, ¡a ver la Gran Final!».
- **No entrar en el cuadro** no tiene pantalla de «te has quedado fuera»: sale lo que ha hecho («¡Llevas 2 puntos!»; si ha empatado con alguien que entra, §4.6), su próxima partida, «¡Te toca con Fósil!», y al lado el cuadro, para seguirlo.
- **El camino** es lo que tiene todo el mundo: con 19, cinco partidas, y la última pone «Última partida». Las semifinales, la Gran Final y la Copa van al lado, en el cuadro.
- **¿Puede entrar aún?** (`canReach`) Desde la ronda 2, quien pasaría por delante ganando lo que queda lee «¡Puedes llegar a semifinales! Son para las cuatro personas con más puntos». Si solo podría igualar, no se le dice, porque casi nunca entra: lee cuántas partidas le quedan, y nada más: «Te quedan 2 o 3 partidas» si aún le puede tocar descansar, y si no, el número (`gamesLeft`).
- **Desde que hay cuadro, no se le dicen a nadie sus puntos**: dice «3 partidas ganadas». Quien no entró sigue sumando y en casi todos los torneos alguien acaba con más puntos que una medalla de bronce **[simulado]**; esos puntos solo sirven ya para buscarle rival, y enseñarlos parecería un error.

### 6.6 Los momentos en la pizarra
- **Jaque mate**: a pantalla completa, **5 segundos** como mucho, y solo se nombra a quien gana. Si hay otro esperando, o ya ha salido uno hace menos de 30 s, va en la tira de abajo. Con dos mesas o menos en juego, siempre en grande. Nunca tapa la final ni una semifinal.
- **Alguien pasa a la final**: a pantalla completa, 5 segundos, «¡Marea pasa a la Gran Final!», y su cara sube por el cuadro; debajo, «Quasar y Trébol siguen jugando». Luego vuelven las semifinales en directo, con «¡Pasa!» junto a su nombre. A quien no pasa no se le nombra; su medalla sale en la ceremonia.
- **Por tiempo, rendirse y tablas**: en la tira. «¡Punto para Fósil!», «Zumbo y Mochuelo, tablas: ¡qué igualado!».
- **Lo de toda la clase**: en semifinales, junto a «Las demás partidas», un número que solo sube, «24 jaques mate de la clase», para que esas partidas también cuenten para algo; al final sale en la foto. Sin meta, sin premio y sin nombres.
- **Sonido**: solo en la pizarra, corto, y con su botón en la barra.
- **Lo mejor de la ronda**, al acabarla: tres personas que **no hayan salido antes ni estén en «Van delante»**, mientras las haya, para que a lo largo del torneo salga el mayor número posible. Hechos que no señalen a quien perdió: mate con la dama, un peón coronado, tablas en el último minuto, la partida más larga, el primer enroque. No «el mate más rápido».
- El hueco que queda en la rejilla de mesas es para el último momento, no para el nombre de quien descansa, que solo sale al decir con quién toca.

## 7. Piezas

```
shared/clasicos/ajedrez/torneo.js              reglas puras (§4): fromBase, standing, ranking, nextRound, seeds, semis, cupColours, winner, finale, medals, cutReport, canCut, canReach, gamesLeft, roundsFor, hasCup, daysPlan, fitDay, finalDay, todayMinutes, worth, proposal, dayMinutes
shared/clasicos/ajedrez/torneo-online.js       mensajes, fases, topes, tiempos y errores (§8)
server/realtime/tournament-chess.js            registra los mensajes y el hub. El nombre importa: §10
server/realtime/tournament-chess-lib/          hub.js (sitios, códigos, permisos) · flow.js (momentos) · mesas.js (trato con tableRooms) · views.js · moments.js · prizes.js · store.js (la base)
server/services/chessTournaments.js            listas, vitrina, detalle para el docente
server/routes/chessTournaments.js              REST (§8.4)
public/js/online/chess-tournament-client.js    estado y mensajes
public/js/views/torneo-ajedrez/                alumno · pizarra · mandos · crear · tarjeta
public/js/ui/torneo-ajedrez/piezas.js          lo de public/dev/torneo-ajedrez.piezas.js: mini tablero, el cuadro, Copa, medallas, reloj. La Copa, en public/js/art/torneo/copa-ajedrez.js: no se toca copas.js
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
| `ct_create` | §5 | `{ kind, groupId?, mode: 'days'\|'today', days?: [1..7], perDay?: 1\|2, until?, lesson?: 30..60, minutes, rounds?, help, title? }` |
| `ct_open` | quien lo creó | `{ id }`: abre el día. Da un código nuevo |
| `ct_join` | §5 | `{ id }` (de la clase o ya apuntado) o `{ code }` |
| `ct_board` | docente | `{ code }`: esta conexión es la pizarra |
| `ct_resume` | cualquiera dentro | `{ code }`: tras recargar o reconectar |
| `ct_leave` | cualquiera | `{ forGood? }` |
| `ct_start` | quien lo creó | `{}` |
| `ct_do` | quien lo creó | `{ do: 'pause'\|'resume'\|'next'\|'cup'\|'later'\|'stop', tables?: 'draw'\|'save' }`. Con amigos, solo `pause` y `resume` entre rondas, y `later` |
| `ct_table` | docente | `{ n, do: 'pause'\|'resume'\|'time'\|'save'\|'result'\|'undo', result? }` |
| `ct_missing` | docente | `{ do: 'wait'\|'next' }`: falta alguien del cuadro (§6.3) |
| `ct_look` | cualquiera dentro | `{ n: [1..5 mesas] }` o `{ n: [] }` |
| `ct_invite` | amigos | `{ userId }` |

La partida se juega con los `tb_…` de siempre. Topes: 20 cada 10 s por persona; códigos fallados, los de las demás salas (60 por minuto y dirección).

### 8.2 `ct_state`, a cada cual

```js
{ t: 'ct_state', serverTime,
  tour: { id, code, kind, mode, title, phase, stage: 'rounds'|'semis'|'final', phaseEndsAt, paused, round, rounds, minutes,        // rounds: las de antes del cuadro; round sigue contando en semifinales y final
          mates, reveal: true|undefined,               // mates: jaques mate de toda la clase · reveal: las caras están volando en la pizarra; `cup` y `you.cup` aún no van (§6)
          help, hostId,
          here, total, resting: id|null, days: [{ day: '2027-01-19', rounds: [3], semis: true, final: false }] | null,
          tables: [{ n, white, black, state: 'playing'|'paused'|'saved'|'done' }],          // sin quién ha ganado
          finale: { from, moves, over } | null,        // en `ceremony`, las cinco últimas jugadas; antes, solo si ha acabado
          ahead: [{ half: 6, ids: [4, 18] }], moments: [{ kind, id, text }],
          cup: { semis: [Game, Game] | null, final: Game, minutes: 10|7|5, why: 'power' | … | null } | null,          // desde la última ronda. minutes: los de la final. semis: null con 7 o menos. why: qué deshizo el empate por entrar
          champion: id | null, medals: { silver: id, bronze: [id, id] } | null },                    // solo en `ceremony`
  // Game: { n, ids: [id|null, id|null], state: 'wait'|'playing'|'tie'|'saved'|'done', leg: 1|2, first: id|null, won: id|null }
  //   ids: sin decir quién iba 1.ª ni 4.ª (van en el orden del dibujo) · first: solo en 'tie' y con leg 2, quién pasa si vuelven a empatar · won: en la FINAL no va hasta `ceremony`
  people: [{ id, username, equipped }],         // SOLO si ha cambiado; si no, no va y el cliente conserva la suya
  you:    { id, state: 'playing'|'waiting'|'resting'|'done'|'late', cup: 'semis'|'final'|'silver'|'bronze'|undefined, tied: true|undefined, half, wins, left: [2, 3], table: { n, code } | null, rival, colour, can: true|undefined, log: [{ round, rival, colour, got, moves? }], prize } | null,     // `tied`: empata con alguien que entra; solo en `cup` y el `pairs` siguiente. `left`: gamesLeft. `half`: no va desde que hay cuadro. `can`: canReach, desde la ronda 2. Si no, no va. `moves`: las jugadas de sus partidas, solo en `between`, `dayend` y `ceremony`; el dato lo cuenta la pantalla con facts()
  host:   { all: [{ id, half, here }], results: [{ n, won, reason }], undo: { n, until } | null, flags: [{ n, why: 'idle'|'net' }], missing: { what: 'semis'|'resume'|'final', ids: [id], next: [id], day, minutes: { wait: 38, next: 16 } } | null,
            key: [id],                                      // en `lobby`: a quién conviene esperar (§6.3)
            today: { minutes: 41, resume: 6 },              // en `lobby`: lo de hoy, con lo que quedó a medias
            cut: { last: id, out: [{ id, why: 'power', last: 9, own: 8 }] } | null } }     // cutReport, en medios puntos. Todo `host`, solo al docente y nunca a la pizarra
```

### 8.3 `ct_boards`, los tableros en pequeño
`{ t: 'ct_boards', serverTime, tables: [{ n, b, t, l, c: [ms, ms], k, p }] }`: casillas (64 letras), a quién le toca, última jugada, relojes, jaque y jugadas. La pizarra y los mandos, **todas las mesas que hayan cambiado**, como mucho cada 500 ms; quien ha dado a `ct_look`, solo esas (en las semifinales, las dos vienen ya elegidas). Al empezar a mirar llega entera. Los relojes corren en el cliente.
La final la miran así las 38 personas: no se usan los 10 sitios de mirar de una mesa.

### 8.4 REST

| | |
|---|---|
| `GET /api/chess-tournaments/mine` | los míos sin acabar (creados o apuntado), para el menú del Ajedrez y Mis clases |
| `GET /api/chess-tournaments/group/:id` | docente de esa clase: en marcha y acabados |
| `GET /api/chess-tournaments/:id` | docente que lo creó: rondas, resultados y puntos |
| `PATCH /api/chess-tournaments/:id` | quien lo creó: `days`, `perDay`, `lesson`, `minutes` (vale desde la ronda siguiente), `title` |
| `DELETE /api/chess-tournaments/:id` | quien lo creó; si está abierto, `409` |
| `GET /api/tournaments/mine` | la vitrina de siempre suma `chess: [{ place: 1\|2\|3, at }]` |

`GET /api/online/rooms/:code` y `/api/online` cuentan el torneo de ajedrez solo con `?ajedrez=1` (§11).

### 8.5 Errores
`ct_full` «Ahora mismo no cabe otro torneo. Prueba en un ratito.» · `ct_class_only` · `ct_closed` «El torneo sigue otro día.» · `ct_few` «Hacen falta 4 personas.» · `ct_has_open` «Esta clase ya tiene un torneo abierto.» · `ct_two` «Esta clase ya tiene dos torneos sin acabar.» · y los de siempre: `not_host`, `wrong_phase`, `already_in_room`, `client_outdated`, `validation`, `rate_limited`.

### 8.6 Pesos y topes
| | Pesa **[medido]** | Tope de la prueba |
|---|---|---|
| `ct_state` con `people`, 40 personas, 20 mesas y el cuadro | 7,6 KB (el cuadro, 0,2) | 9 KB |
| … lo que se añade para el docente (`host`) | 2,2 KB | 3 KB |
| `ct_state` sin `people` | 2,1 KB | 3 KB |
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
  rounds       INTEGER,                                -- las de antes del cuadro; NULL hasta la ronda 1
  lesson       INTEGER NOT NULL DEFAULT 45,            -- lo que dura la clase, de timbre a timbre (§4.3)
  minutes      INTEGER NOT NULL,
  help         INTEGER NOT NULL DEFAULT 1,
  state        TEXT    NOT NULL DEFAULT 'waiting',     -- 'waiting' | 'playing' | 'done' | 'stopped'
  round        INTEGER NOT NULL DEFAULT 0,             -- la última empezada; cuenta de corrido, también en semifinales y final
  live         TEXT,                                   -- abierto ahora: JSON con código, momento y pausa. NULL: cerrado
  cup          TEXT,                                   -- '{"semis":[[12,31],[4,9]],"final":[4,12],"minutes":10,"missed":[]}': en cada pareja, la primera llegó por delante; missed, quien se ganó un sitio y no vino. NULL hasta hacer el cuadro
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
  place         INTEGER,                               -- 1, 2 o 3 (terceras, normalmente dos); de ahí para atrás no se guarda
  paid          INTEGER NOT NULL DEFAULT 0,            -- 0 nada · 1 terminar · 2 terminar y copa
  finished_at   INTEGER,
  PRIMARY KEY (tournament_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_chess_tournament_players_user ON chess_tournament_players (user_id, finished_at);
CREATE TABLE IF NOT EXISTS chess_tournament_games (
  tournament_id INTEGER NOT NULL REFERENCES chess_tournaments(id) ON DELETE CASCADE,
  round         INTEGER NOT NULL,
  n             INTEGER NOT NULL,                      -- tablero; 0, quien descansa. Una cortita, 100 + el de su partida
  cup           TEXT    NOT NULL DEFAULT '',           -- '' | 'semi' | 'final' | 'short' (la cortita: no da puntos, y fromBase la salta)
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
- Una falta **no se guarda**: es una ronda sin línea, y se rehace **al leer** (`fromBase`, §4.1). Leer la tabla sin eso está prohibido: solo `store.js` y el servicio la leen, por la misma función. **Los puestos del cuadro se calculan con `before(log, rounds)`**, nunca con todo.
- Una partida, unos 330 bytes **[medido]**: un torneo de 19, entero, unos 15 KB. Sin nombres: solo identificadores.
- Las jugadas se borran a los 60 días de acabar el torneo; quedan resultado y vitrina. Un torneo sin tocar en 120 días pasa a `stopped`.
- Cada persona tiene además su partida en «Partidas», como cualquier otra. Una guardada para otro día **no** sale allí con «Seguir»: se sigue en el torneo.

### 9.2 Privacidad y borrado

| | |
|---|---|
| Un alumno ve | contra quién le ha tocado, las mesas de su torneo, **sus** puntos, quiénes van delante, el cuadro, y Copa y medallas |
| No ve | los puntos de otra persona (salvo los de quienes van delante), los resultados de las demás mesas en lista, quién va último ni la clasificación, tampoco quién iba 1.ª y quién 4.ª en el cuadro, ni a cuánto se quedó otra persona de entrar (si empató, lo sabe solo ella: `you.tied`). **No viajan**: lo quita el servidor, no la pantalla. Las partidas se ven en directo, así que quien las mirase todas y apuntase podría sumar; lo que el juego no hace es dárselo hecho |
| La pizarra | lo mismo que un alumno, sin `you`. Las cosas de `host` no se mandan nunca a esa conexión |
| El docente | mesas, resultados y puntos **de su torneo**, durante y después, en Mis clases. Se dice al alumnado: el aviso de Mis clases («Tu profe ve tus deberes…», `views/mis-clases/alumno.js`) añade «y tus partidas de los torneos de clase» |
| `AJEDREZ.md` §10.2 | sigue igual: Seguimiento no enseña victorias ni con quién se juega. El torneo es la única excepción, porque lo ha montado y está delante |
| Borrar cuenta | sale de su mesa y del torneo; sus partidas quedan sin nombre («Jugador eliminado») y el punto del rival se conserva |
| Borrar la de quien lo creó | título vacío; si estaba abierto, se cierra y paga; si no, `stopped` |
| Borrar la clase | sus torneos sin acabar **se terminan** (sin Copa; quien jugó cobra lo suyo): sin clase, cualquiera con el código entraría y vería los nombres. Los acabados quedan sin clase; quien jugó conserva copa y medallas (§21) |
| Exportar | las tres tablas salen por sus claves; `OWNER_COLUMN` lleva `chess_tournaments: 'host_user_id'`. En `chess_tournament_games`, **el identificador de la otra persona sale `null`** (tal cual saldría su número de cuenta **[medido]**), como promete `AJEDREZ.md` §8.3 |
| Copias de seguridad | las tres, sí. No hay nada en `saved_rooms` |

**Van delante hoy** (pizarra y portátil; en la pizarra, en su propia tira y **no** bajo los huecos del cuadro, con «Queda una ronda: ¡puede cambiar!», porque en 95 de cada 100 torneos alguien de esa lista luego no entra **[simulado]**), desde la ronda 2 y hasta que hay cuadro: los grupos de puntos de arriba mientras quepan en 6 nombres y no pasen de un tercio de la gente. Si el primer grupo ya no cabe: «¡8 personas van empatadas arriba!», sin nombres.
**Al acabar una mesa** la pizarra nombra solo a quien gana, y en tablas, a las dos personas (§6.6).

## 10. Caídas y reinicios

| Qué | Qué pasa |
|---|---|
| Se le va internet a alguien | su reloj sigue si le toca (pararlo sería un truco). La otra persona ve «Se le ha ido internet. Su reloj sigue». Vuelve y está todo igual |
| Vuelve con otro aparato | el sitio pasa al nuevo, como hoy |
| Se cae media clase o más | pausa sola (`net`, §6): relojes parados y ninguna mesa se cierra (§4.8) |
| Se cierra el portátil del docente | nada se para: ni las rondas ni el final del día lo necesitan |
| No queda nadie en 10 minutos | se guarda y se cierra: sigue otro día |
| **Se reinicia o se actualiza el servidor** | al apagar se escribe todo; al volver, cada mesa se rehace con sus jugadas, sus relojes y lo jugado hoy, y a quien le tocaba tiene al menos 10 s. En pausa («Han vuelto 18 de 19») hasta que vuelvan 8 de cada 10 o pasen 90 s; el docente puede dar antes a «Seguir». Si ya lo había parado él, sigue parado hasta que lo suelte. Si había salido del torneo, no se le vuelve a sentar |
| El servidor se cae sin avisar | se pierden como mucho 10 s de jugadas |
| Más de 15 minutos parado | no se pierde nada: queda guardado y se abre cuando se quiera |

**Un solo camino para todo**: «otro día», reinicio y caída son la misma operación, leer la base y llamar a `startBatch` con `resume`. Vale igual para una semifinal, para la final y para sus cortitas. La base se escribe al empezar y acabar cada mesa y momento, y las jugadas de las mesas en juego, juntas, cada 10 s (`batchPeek`).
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
| Medallas, descansar, llegar a semifinales o a la final | nada | | se guardan en la vitrina |

**De verdad** es lo de siempre, `PRIZES.real`: 2 minutos y 4 jugadas propias. Sin eso, cuatro amigos que se rindieran en la primera jugada cobrarían en tres minutos. La Copa se guarda en la vitrina igual, aunque no pague.
Son las cifras del torneo del Trivial. Se paga una vez, al entrar en `ceremony`, por persona y en la misma transacción que `paid`. Quien falta ese día cobra igual y lo ve al entrar. Un resultado puesto por el docente cuenta como acabar la partida; ganar paga si se jugaron las jugadas de siempre. Cambiarlo después no mueve monedas (§6.4).
`REASON 'chess_tournament'`. En `activity`, la partida de cada mesa ya cuenta; el torneo no se apunta como otra.
**Logros** (categoría `ajedrez`): `ajedrez-torneo` «De torneo en torneo», terminar 1 · 3 · 10 · `ajedrez-copa` «Copa de Ajedrez», ganar 1.
**Mi vitrina**: la Copa junto a las demás, con mes y clase (la clase solo la ve su dueño), y las medallas debajo. A otras personas, solo la Copa y el mes, como hoy.

## 13. Pantallas

Las muestras, en `/dev/torneo-ajedrez.html`: cada una se abre con `?ver=…` y la página lista todas. Rutas: `/ajedrez/torneo/nuevo` · `/ajedrez/torneo/:code` · `/ajedrez/torneo/:code/mandos` · `/ajedrez/torneo/:code/pizarra`.

- **Menú del Ajedrez**: «Crear torneo» junto a «Crear partida», y, si hay uno en marcha, su tarjeta arriba con el próximo día.
- **Crear**, sin bajar en 1366×600: cuándo, quién, días u hora, minutos y ayudas, con «Así será» al lado. Todo viene ya elegido; para la clase bastan dos toques. Menos de un minuto. «Así será» dice los días que son («3 días de clase»), con su fecha, pone el mes cuando cambia («4 de febrero»), pregunta lo que dura la clase (§4.3) y avisa si no cabe. Pie: «Los días se pueden cambiar cuando quieras».
- **Mis clases**, pestaña **Torneos** del docente: el que está en marcha con «Abrir el torneo» (lleva a la sala de espera, y allí se empieza), su cuadro cuando lo hay, su calendario, partidas a medias y «Solo te preguntaremos si falta alguien de las semifinales o de la final»; y los acabados. En la del alumno, la tarjeta: «Ronda 3 y semifinales: el martes · Llevas 1 punto».
- **Los días son un plan, no un candado**: el docente abre la ronda cuando quiera. Si un día no se juega, el calendario se corre solo. La final tiene su propio día y se anuncia desde el principio, y las semifinales también: «Ronda 3 y semifinales: el martes 19» · «La Gran Final: el jueves 21».
- **La sala de espera**, que es lo primero de cada día. Quien juega: «¡Ya estás! Enseguida empezamos» y un reto para calentar. Quien faltó: «¡Qué bien que has vuelto! El jueves no estabas, pero sigues en juego» (si perdió su sitio en el cuadro, §6.3). El docente: quién ha entrado, **quién falta, con su nombre**, qué toca hoy y «¡Empezar con 17!».
- Al abrir el día, a la clase conectada le sale «¡Empieza la ronda 3!» con «Entrar». No interrumpe una partida ni unos deberes.
- Portátil sin ratón: 1366×657, 1366×600 y 1280×585 sin bajar, botones de 44 px. Pizarra: 1rem = 20 px a 1920×1080 y ningún nombre por debajo de 24 px, también con 20 mesas.
- **El cuadro**, en grande en la pizarra y en pequeño en cada portátil: dos semifinales a los lados y la Gran Final en medio, bajo la Copa; las caras suben al ganar, y los huecos se ven desde el principio. Sin números de orden. Con 7 o menos, solo la partida del medio. Con lector de pantalla: «Semifinal: Marea y Rulo. Ha pasado Marea».
- Todo con teclado, con lector de pantalla («Tablero 4. Blancas, Brisa; negras, Trébol. Jaque.»), menos movimiento, letra grande y alto contraste. Ningún `style` escrito en el HTML.

## 14. Textos

| Dónde | Texto |
|---|---|
| Regla, al crear | «Nadie queda eliminado» · «Quien falte un día, sigue al otro» · con 7 o menos: «Con 8 o más, también hay semifinales» · «Tu clase dura» · «Contando 5 para encender» · «Con encender, 52 min: no cabe.» |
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
| Entre rondas | «Ya llevas 2 puntos» · «¡Puedes llegar a semifinales!» o «Te quedan 2 o 3 partidas» · «Podrás ver las semifinales desde tu sitio» |
| Pizarra, tras la ronda 2 | «Las cuatro personas con más puntos entran en el cuadro» · «Si hay empate, cuentan los puntos de tus rivales.» · «Van delante hoy» · «Queda una ronda: ¡puede cambiar!» |
| Mientras vuelan las caras | «¡Mira la pizarra! ¿Quiénes juegan las semifinales?» |
| Cuadro | «¡Las semifinales!» · «¡Estás en semifinales!» · «Si ganas, juegas la Gran Final» · «Había empate a puntos. Han contado los puntos de los rivales.» |
| No está en el cuadro | «¡Llevas 2 puntos! Y ahora, otra partida.» · «¡Te toca con Saeta!» · «Al acabar, puedes mirarlas.» |
| … y tenía los mismos puntos | «¡Has hecho 2½ puntos! Los mismos que alguien de semifinales. Solo había cuatro sitios, y han contado los puntos de los rivales.» |
| Descansa en semifinales | «¿Presentas las semifinales?» · «Si quieres, léelo en voz alta» · «¡Atención, clase! Primera semifinal: Marea contra Brisa. Segunda semifinal: Quasar contra Trébol. ¡Que empiecen las partidas!» En la pizarra: «Descansa y presenta las semifinales» |
| Acaba una semifinal | «¡Pasas a la Gran Final! Es el jueves 21» · «¡Medalla de bronce! Has llegado a semifinales. Ya es tuya.» · en la pizarra, «¡Marea pasa a la Gran Final!» |
| Vuelve quien perdió su sitio | «Te ganaste un sitio en semifinales. El martes no estabas, y jugó Tornillo.» · «¡Medalla de bronce! Es tuya: el sitio lo ganaste tú» |
| Una semifinal guardada | «¡La semifinal sigue el jueves! Hoy se acaba la clase, no la partida.» · «Con el tiempo que os queda ahora.» |
| Final | «¡Juegas la Gran Final!» · «Si hay empate, otra partida cortita» |
| No vas a la final | «Tu última partida: con Fósil. Luego, ¡a ver la final!» |
| Cortita | «¡Empate! Otra partida cortita, con los colores cambiados» · «Si volvéis a empatar, pasa Marea, que llegó por delante» |
| Final acabada, y otras no | «La Gran Final ha terminado. ¡Enseguida la vemos!» |
| Semifinales aplazadas | «Las semifinales: el jueves 21, y luego, ¡la Gran Final!» A quien está en ellas: «Tu semifinal es el jueves. Hoy juegas una partida más, que no la cambia.» |
| Final aplazada | «La Gran Final: el martes 26.» A la finalista que está: «Tu final es el martes 26. Hoy juegas una partida más.» |
| Final del todo | «¡La Copa de Ajedrez es tuya!» · «¡Medalla de plata! Has llegado a la Gran Final» · «¡Medalla de bronce! Has llegado a semifinales» · «¡Qué bien has jugado! La Copa es para Marea» |
| Otro día | «Vuestra partida se queda guardada. Seguís el martes 19.» · «Con 3 minutos en cada reloj.» |
| Pausa | «Un momento: tu profe ha parado los relojes.» |
| Internet | «Se le ha ido internet. Su reloj sigue.» |
| Vuelta | «El juego se ha actualizado. Vuestra partida está igual.» |

Para el docente, si preguntan: «¿Por qué tiene un punto si no ha jugado?» → «Sois impares: en cada ronda le toca descansar a una persona». «¿Y medio punto por faltar?» → «Como unas tablas, para que nadie se quede fuera por faltar un día». «¿Por qué ha entrado ella y no él, si tenían los mismos puntos?» → «Jugó con rivales que han ganado más partidas»; con sus números, en «¿Por qué estas cuatro?». «¿Por qué tiene más puntos que yo, si tengo yo la medalla?» → «El cuadro se hizo con las tres rondas. Los puntos de después solo sirven para buscaros rival».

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

**Reglas** (`tests/unit/torneo-ajedrez-reglas*`): las comprobaciones de `pruebas/reglas/comprueba.mjs`, 6000 torneos **de crear a la Copa**, con faltas, altas, bajas, esperas, sustituciones y semifinales adelantadas, también leídos **tal como salen de la base** (sin línea de falta, con las cortitas dentro y con las filas revueltas): nadie en dos mesas ni sin mesa · puntos que cuadran · **nadie con todo ganado se queda fuera del cuadro**, tampoco con los resultados a mala idea y con 16 y 32 personas · cuatro distintas en semifinales, y 1.ª y 2.ª sin cruzarse · al sustituir no sale nadie que esté · en la final entra quien jugó con quien falta · siempre un campeón, y medalla para quien jugó una semifinal o se la ganó y no vino · la explicación del docente cuadra con el orden, y nadie con más puntos que quien entró · lo propuesto cabe siempre en la clase elegida · el mismo orden se mire como se mire · sin repetir rival con más de 12 · descansar dos veces solo si no queda otra. **Ya han encontrado cuatro fallos** en los borradores: la fuerza de los rivales dependía del orden de lectura; tres personas empatadas que se habían ganado en círculo daban un orden distinto según las filas; alguien descansaba dos veces tras una falta en «todos contra todos»; y en «todos contra todos» quien llegaba nuevo otro día se quedaba sin mesa. Además, las tablas de §4.2 y §4.3, casilla a casilla.
**Mesas**: cada punto de §7.1, y que **sin `batch` nada cambia** (pasan intactas las de cartas y ajedrez) · pausa del docente con la gente saliendo y entrando · 2 minutos más · poner un resultado y deshacerlo · guardar con 3 minutos como mucho y seguir · **rendirse e irse con 0 jugadas, y nada más seguir una guardada: gana la otra** · rehacer con 0, 1 y 300 jugadas · rehacer a un paso del mate y que pague igual.
**Servidor** (robots): torneo entero de 4, 6, 7, 8, 19, 32, 33 y 40 · faltar, llegar tarde, irse, volver · **semifinalista y finalista que falta, uno y dos a la vez, por los dos caminos**, y que llega mientras se decide · menos de cuatro personas para las semifinales · **acabar por hoy con una semifinal acabada y otra a medias, y a media cortita**; seguir, y seguir faltando alguien · las dos semifinales en tablas a la vez · **corte de internet de toda la clase, 5 minutos, y nadie pierde nada** · acabar por hoy con 7 mesas en juego · llegar a los 2 y a los 4 minutos de una ronda · entre rondas, intentar abrir una mesa de Cartas · tablas, y tablas dos veces, en semifinal y en la final · cambiar un resultado y que los puntos se rehagan · reinicio en **cada** momento de §6 y caída sin avisar · volver a la versión anterior y regresar · interruptores apagados a mitad · borrar la cuenta de quien juega, de un rival y del docente · sitio único con los otros cuatro juegos · pagar una sola vez, también con un corte.
**Privacidad**: se busca en el **texto** de lo que recibe un alumno y la pizarra que no haya puntos ajenos, ni nada de `host`, ni quién va ganando la final o la ha ganado antes de `ceremony`, ni el orden de las cuatro; ni a los portátiles, el cuadro antes de que la pizarra acabe de enseñarlo.
**Peso**: §8.6 con 40 personas y 20 mesas, y `tests/ajedrez-carga.mjs --mesas 20` con el torneo encima.
**Navegador**: dos personas, docente y pizarra, de crear a la Copa · los tamaños de §13 · solo teclado · letra grande y alto contraste · una pestaña antigua.
**Se da por hecho cuando** alguien que no lo conoce monta el torneo de su clase en menos de un minuto; quien juega sabe con quién y cuándo le toca sin preguntar; al día siguiente, con dos personas menos y una nueva, se abre y sigue con un botón; y el docente contesta a «¿por qué yo no?» sin hacer cuentas.

## 17. Lo que no se sabe
Cuánto tarda de verdad una partida entre niños de 3.º con panel táctil, y con ello si 7 minutos son los justos (y si con 5, en una clase corta, da tiempo a jugar de verdad): al acabar el primer torneo real se miran `started_at` y `ended_at` y se corrige lo que se propone · cuántas partidas decidirá el reloj (a 7 minutos, entre 1 y 6 de cada 10) y si les fastidia · **cuánto dura la clase del dueño, de timbre a timbre**: se proponen 45 minutos y él lo puede cambiar · cuánto se tarda en encender 19 portátiles: aquí se cuentan 5 minutos, y pueden ser 10 · si «han contado los puntos de los rivales» se entiende con 8 años, que ahora importa más porque decide la última plaza de semifinales en casi todos los torneos de una clase · Safari, Firefox y la pizarra del colegio.

## 18. Lo que se cambió tras las dos críticas
De uso, 22 fallos; técnica, 18. **Hechos**: 7 minutos y 2 rondas al día · «Acabar por hoy» y guardar todas de una vez · 3 minutos como mucho al seguir otro día · las pantallas de quien no gana, con 0 puntos y con medalla · una sola pantalla sin «Solo lo ves tú» · sentar a quien llega tarde · la final más larga que las demás mesas, y repetida · avisar de que el reloj decide · «tablero» y no «mesa» · el camino acaba en «Última partida» · por qué se descansa · confirmar y deshacer un resultado · sala de espera · mates de 5 segundos y en cola · «lo mejor» sin señalar a quien perdió · el ½ punto por faltar, dicho de otra manera · fechas con mes y aviso de día largo · lo que sí cabe hoy · nombre del módulo y orden de cierre · rendirse da la victoria · los 3 minutos sin nadie · faltas rehechas al leer · parámetro propio · mandos con amigos · `resume` entero · un solo hub en `GAMES` · sin `won` en la lista · partidas de verdad para cobrar · resultado cambiado · números separados en firmes y supuestos · duraciones guardadas · exportar sin rival · dos torneos por clase.
**No, o no del todo, y por qué**:
- *Partida amistosa mientras se espera*: §6.2. Con 2 rondas de 7 se espera poco, y es otro reloj y otro resultado.
- *Entre amigos, proponer 3 rondas de entrada*: el encargo pide todos contra todos con 6 o menos. Se queda así, con «Más corto» a un toque.
- *Que cada persona salga al menos una vez en la pizarra*: se intenta, sin prometerlo. Con 19 personas y 3 por ronda no siempre hay sitio.

## 19. El cuadro (27-dic)
El dueño, al ver las láminas: «¿El torneo tendrá cuadro de torneo?» y «Construir con cuadro». **Decidido por él**: rondas, semifinales de cuatro (1.ª contra 4.ª, 2.ª contra 3.ª) y Gran Final; tres días de unos 35 minutos con 19; el cuadro en grande en la pizarra; el resto sigue jugando; un solo ganador; sin cuadro desde la primera ronda.
**Decidido aquí, con la simulación delante**: 3 rondas de 8 a 32 y 4 de 33 a 40 · sin semifinales con 7 o menos · sin cuartos de final · cambiar las parejas de semifinales si acaban de jugar · la cortita también en semifinales · **dos medallas de bronce** y ninguna partida por el tercer puesto · dos criterios más de desempate · se puede faltar a dos rondas y entrar · quién entra si falta alguien · si se espera a las semifinales, van delante de la final · guardar enteros los relojes del cuadro · «¡Puedes llegar!» solo cuando es verdad.
**Se ha quitado**: la ronda de menos en «Hoy» con 17 o más, que podía dejar fuera a quien lo ganara todo.

## 20. Lo que se cambió tras la crítica del cuadro (27-dic)
22 fallos vistos desde cuatro personas: quien entra, quien se queda a las puertas, quien lo pierde todo y el docente.
**Hechos**: lo que dura la clase, al crear, y lo que se propone con ella · la final a los minutos que quepan · no empezar lo que no da tiempo a jugar · decirle a quien empata que empató, solo en su portátil · «¿Por qué estas cuatro?» · fuera «todo el mundo juega» y «nadie se queda sin jugar» · «te quedan 2 o 3 partidas» · quien descansa puede presentar · medalla y texto para quien perdió su sitio por faltar, y aviso al docente antes de empezar · «¡Mira la pizarra!» · «¿Con quién te toca?» también antes de las semifinales y de la final · el desempate, explicado antes · «Van delante hoy», aparte del cuadro · partidas ganadas y no puntos desde que hay cuadro · dicho con claridad lo que hace el medio punto · «¡Marea pasa a la Gran Final!» y las semifinales con una acabada · guardar a mitad de las semifinales · nada marcado si falta alguien, y los minutos de cada opción · el bronce, primero en grande · los jaques mate de la clase.
**No, y por qué**:
- *Cambiar el orden de los desempates para que perder pronto no pese tanto*: con tres rondas no hay otro dato que diga quién lo ha tenido más difícil, y no se ha encontrado un orden mejor. Se explica antes, y el docente tiene los números.
- *Una meta de clase* («Entre todos, 10 jaques mate»): si no se llega, es un fallo de toda la clase por algo que no depende de querer. Se queda el número, que solo sube.
- *Quitar el medio punto por faltar*: lo pidió el dueño. Se le cuenta su precio (§4.1).
**Decidido aquí y sin preguntar al dueño**: 45 minutos de clase como punto de partida · el bronce de quien no pudo venir · que se diga el empate a quien no entra · que quien descansa pueda presentar.

## 21. Lo que se cambió al cerrar la obra (31-dic)
Dos personas intentaron romperlo: una jugando una clase entera de crear a la Copa, y otra atacando el código. Lo que cambia respecto a lo escrito arriba:

**Forma de los mensajes** (`tests/torneo-ajedrez-forma.js` manda):
- `tour.days[].today: true` en el día de hoy: las pantallas no adivinan «hoy» por lo que se juega ni por la fecha del portátil. Unas semifinales empezadas otro día y que se acaban hoy salen también en el día de hoy, y la final va ese mismo día si se juega.
- **La Copa también es de toda la clase a la vez**: en `ceremony`, mientras la pizarra repite las últimas jugadas (12 s), a los portátiles va `reveal: true` sin `cup`, `champion`, `medals` ni `you.prize`, y leen «¡Mira la pizarra!». Como con el cuadro, cuenta como pizarra una conexión `ct_board` **o el docente conectado** (una sola pantalla). Con amigos no se retiene nada.
- `host.last: [{ n, white, black, won, reason, cup }]` en `between`, `dayend` y `cup`: la ronda recién cerrada, para «Resultados de la ronda» y su «Cambiar» (§6.4). Solo al docente.
- **Con amigos, `host` va recortado**: `all: [{ id, here }]` sin `half`, `results: []`, `cut: null`. Quien lo lleva juega, y no ve los puntos de nadie (§9.2).
- En la sala de espera del primer día, `tour.total` es la clase entera y el docente recibe en `host.all` (y en su `people`) a quien aún no ha entrado nunca: «Ya estáis 17 de 19», con los nombres de quienes faltan.
- `ct_opened.round` es la ronda que empieza (el cliente no suma otra vez); en la ronda 1 se lee «¡Empieza el torneo de ajedrez!».
- `ct_boards[].f: true` mientras dura el minuto aparte de la primera jugada; al acabarse, el tablero se manda otra vez y su reloj corre.
- `GET /api/me` → `notices.chessTournament` (§11 decía que al arrancar no se carga nada: sigue sin cargarse código; es un dato más de una respuesta que ya se pedía).

**Reglas y momentos**:
- Salir a propósito en «¿Con quién te toca?» o en el aviso de la cortita: al abrirse la mesa gana la otra persona, sin esperar a ningún reloj.
- «Terminar sin final» se rechaza (`wrong_phase`) con la Copa ya dada. Un torneo con algún puesto apuntado no se borra de las vitrinas aunque esté `stopped`.
- La pausa por corte de internet cuenta **personas distintas** que siguen fuera, no caídas. Con amigos, «Seguir» no quita esa pausa.
- Tras un reinicio mientras se decidía qué hacer con una semifinal guardada, la pregunta se rehace.
- En la última ronda sin semifinales, no juegan entre sí quienes pueden ser finalistas, **empatados incluidos** (§4.4).
- Una cuenta borrada no sale en el podio (puede quedar un solo bronce).
- `ct_resume { code }` de quien no tiene sitio pasa por el tope y el contador de códigos fallados de `ct_join`.
- Una pestaña anterior no recibe la mesa de torneo ni puede pedirla (`client_outdated`).
- Un torneo acabado que sigue a la vista (la Copa en la pizarra) no cuenta como abierto: se cierra al abrir otro.
- El PATCH de un torneo abierto le llega (`hub.refresh`), y cambiar un resultado corrige «Partidas» (`chess.correct`).

**Pantallas**: la banda «¡Tu partida sigue en marcha!» no sale para mesas de torneo, y `/clasicos/mesa/:code` de una de ellas lleva al torneo · «¡Ha llegado Nube! Te toca», 5 s, a quien descansaba · «Resultados de la ronda» en los mandos · la pizarra recuerda quién ganó cada mesa toda la ronda · «¡Ya hay finalistas!» solo con las dos semifinales acabadas · «La partida está en pausa» · la cortita de la final dice «la Copa es para…» · la pizarra cerrada no enseña «Ir a Mis clases».

**No se ha hecho, y por qué**: las muestras de `public/dev/torneo-ajedrez.*` siguen ahí (las demás muestras del proyecto también; los ejemplos los usan las pruebas) · el reto de la sala de espera es siempre el primero · el calendario de la sala de espera del alumno solo dice hoy y la final · «Volver a mi partida» hacia un torneo en ceremonia no reintenta sola · con una sola pantalla, la barra del docente tapa el pie de la pizarra mientras está a la vista.
