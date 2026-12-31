# Modo torneo (Trivial en línea)

**Contrato para construirlo.** Manda sobre cualquier plan anterior. Está construido entero (rama «torneo», sin publicar) y lo que cambió al construirlo está recogido aquí, resumido en §22. Si algo no encaja, se cambia **aquí primero**.
**[medido]** = ejecutado; **[leído]** = visto en el código de hoy; **[simulado]** = torneos de mentira con personas inventadas; lo demás es decisión. Ningún dato sale de niños de verdad.

Índice: 1 qué es · 2 qué entra · 3 palabras · 4 reglas · 5 piezas y ganchos · 6 fases · 7 constantes · 8 mensajes · 9 caídas y reinicios · 10 datos · 11 premios, logros y vitrina · 12 pantallas · 13 textos · 14 accesibilidad · 15 aula · 16 seguridad y límites · 17 pruebas · 18 reparto · 19 decisiones entre planes · 20 dudas y riesgos · 21 qué cambió tras la crítica · 22 qué cambió al construirlo

## 1. Qué es

Duelos a la vez, con las mismas reglas para todos. Primero **la clasificación**: juegan todos, cada ronda contra alguien con resultados parecidos. Después, **las copas**: cada cual en una, con quien va parecido, y desde cero. Al final, **la Gran Final**: las finales se juegan a la vez y el resto, **la grada**, contesta las mismas preguntas en equipo.
Nadie queda eliminado, nadie sale en una lista y todo el que termina se lleva algo.

| | De clase | Con amigos |
|---|---|---|
| Lo lanza | cuenta de profe | cualquier cuenta con juego en línea |
| Juegan | 4 a 40, con cuenta o como invitados con nombre | 4 a 16, solo con cuenta |
| Quien lo lanza | no juega: su pantalla es la pizarra | juega; cada pantalla lleva su tira de pizarra |
| Interruptor del Panel | no le afecta | `tournament` |

Cuatro ideas lo sostienen, y ningún cambio puede romperlas:
1. **Solo cuentan los aciertos; la última vale doble.** La rapidez no puntúa: solo decide un desempate en el que aciertan los dos.
2. **La clase entera pinta un cielo.** El acierto de cualquiera enciende una luz igual.
3. **Ninguna pantalla ni ningún mensaje dice quién va último**, quién ha fallado, qué duelo va peor o más lento, ni qué copa junta a quienes van mejor.
4. **Engancha por ganas**: sorpresas, revancha, estampas. Sin apuestas, rachas, prisas ni nada que se pierda por no venir.

## 2. Qué entra y qué no

### 2.1 Primera versión

- Torneo de clase (pizarra, invitados, informe) y con amigos (código e invitaciones).
- Tres ratos: **Corto**, **Normal** y **Sesión** (dos torneos seguidos). «Más opciones»: rondas de clasificación (1 a 4), 3 o 5 preguntas y cuatro interruptores. En clase, «Con calma» va a la vista y sale encendido (§4.3).
- «Tenemos hasta las {hora}»: el torneo se ajusta para acabar a tiempo.
- «VS» con avatar, marco, título, guía y saludo; cuerda de luz; última doble; desempate; duelo de tres; «¡Listo!» para pasar la corrección.
- **Cada cual a su nivel**, solo con amigos y solo si hay cursos de más de un ciclo (§5.5).
- Cuatro rondas sorpresa: Eclipse, Dos rumbos, Manos a la obra y Puente.
- Copas con cuadro, duelos de luces para quien ya no está en su copa, y repesca.
- Entre duelos: «La que se te resistió», **Cazaluces** y ánimos a los duelos. Nadie espera sin nada que hacer.
- «¿Con quién vas?», Gran Final a la vez con la grada jugando en equipo.
- El cielo de la clase (12 figuras): «¿Qué será?» entre rondas, cada estrella es de alguien, y foto final. Ceremonia con copas y una mención verdadera y distinta por persona.
- Estampa para todos, copa para quien gana, vitrina en el perfil, ocho logros, tres marcos, tres títulos y frases de los siete guías.
- Caerse y volver, cambiar de ordenador, llegar tarde, y seguir tras una actualización del servidor.
- «Ir ya a la Gran Final», «Una ronda menos», pausa y «Silencio en la nave». «Otro torneo» o «Uno corto» con la misma gente.

### 2.2 Segunda versión (no se deja nada a medias en el código)

| Idea | Por qué espera |
|---|---|
| Torneo programado («el viernes a las 10») | Tarjeta en Mis clases; no arranca solo |
| Por equipos; después, clase contra clase | Suman luces, no victorias |
| Serie de los viernes: álbum de cielos | `tournaments` ya guarda lo que hace falta |
| Finales una a una | 6 minutos con casi toda la clase mirando, frente a 2 y medio jugando todos |
| Diploma para imprimir, revancha de dos, repetición de la última jugada, ronda Cohete (con rapidez), avatar propio, seguir otro día | Suman, pero nada depende de ellas |

### 2.3 Descartado para siempre

Apostar o cobrar entrada · comodines · trofeos de liga · clasificación semanal de torneos · ayuda secreta a quien pierde · premio por racha · estampas que caducan · enseñar los votos · ánimos a una persona · bromas entre rivales · elegir rival · eliminar a la primera · bots · chat.

## 3. Palabras

| Se dice | No se dice, y por qué |
|---|---|
| **copa**, **estampa** | «trofeo»: son los puntos de las ligas |
| **Copa Cometa**, entera | «Cometa» sola: es un guía |
| **luces** | «puntos», «estrellas» (son de la Campaña) |
| **la grada** | «eliminados», «espectadores» |
| **duelo de luces** | «consolación» |
| «¡Buen duelo!» | «perdido», «derrota», «eliminado», «último», un 0 en grande |
| «Las copas ya tienen nombre» | «campeones» (da por hecho niño o niña) |

En código, inglés y prefijo `to_`; clases CSS, `tor-`.
## 4. Reglas

Todo lo de este punto son **funciones puras** en `shared/torneo/reglas.js`, sin reloj ni servidor; el azar entra como parámetro.

### 4.1 El duelo

1. 5 preguntas (3 en Corto), las mismas y en el mismo orden para todos los del duelo (con amigos de ciclos distintos, §5.5). Las cortas cambian de orden de un duelo a otro, y **cada pantalla pinta las respuestas en su propio orden** (§12.1).
2. Acertar enciende **1 luz**; en la última, **2**. Máximo `q + 1`: 6, o 4 con tres preguntas. A medias (unir, ordenar) no enciende.
3. La última es la de `index === q − 1`. Las de desempate no dan luces.
4. **Pasan** (`passes`): 1 en un duelo de dos y en cualquier duelo de copa, también de tres; **2 en un duelo de tres** de clasificación o de luces.
5. Cada pregunta se cierra cuando han contestado todos los que cuentan, o por reloj. Que el rival conteste **no recorta** el tiempo.
6. Se deja de esperar a quien lleva 6 s sin conexión, o a quien deja **dos preguntas seguidas en blanco y sin tocar la pantalla ni una vez**: «¿Sigues ahí?». A quien lee despacio y toca se le espera siempre. Cualquier toque (`to_here`) devuelve la espera en esa misma pregunta. Si no queda nadie a quien esperar, la pregunta se cierra a los 8 s.
7. Un duelo entero en blanco y sin tocar: no se la empareja hasta que toque la pantalla (`to_here`).
8. **La corrección pasa cuando todos tocan «¡Listo!»**, con 3 s como mínimo y 10 s como máximo en Fácil, 7 en el resto. La última, siempre 8 s. En la Gran Final no hay botón: 8 s en Fácil, 6 en el resto. En Fácil se lee la explicación en voz alta si la voz está encendida. Las explicaciones tienen de mediana 15 palabras en Fácil y 17 en Media **[medido]**: con 6 s fijos, en 1.º no daba tiempo.

**Orden y desempate** (`duelRank`). Se ordena por luces. Hay empate si quien ocupa el puesto `passes` y quien va detrás tienen las mismas. Entonces:

- `T` = quienes tienen esas luces; `a` = plazas que quedan para ellos. Se hace una pregunta corta más. Contesta todo el duelo, pero solo cuenta para `T`.
- Aciertan `c` de `T`. Si `c = a`, resuelto. Si `c > a`, entre quienes aciertan pasa quien **contestó antes** (hora del servidor). Si `c < a`, quienes aciertan pasan y el resto sigue empatado por lo que quede.
- **Dos desempates como mucho.** Después: más aciertos, menos tiempo sumado en todo el duelo (en blanco, el tiempo entero) y sorteo. Un empate exacto en milisegundos también va a sorteo, y se dice: «¡Clavados! Decide la moneda».
- Quien está caído puede ganar con las luces que tenía, pero en el desempate cuenta como fallo.

Uno de cada cinco duelos acaba en desempate **[simulado: 19-23 % en Normal, 30 % en Corto]**. Prohibido escribir «nunca pierde quien ha acertado más»: tras un desempate puede pasar (1 de cada 100).

**Remontada**: antes de la última estaba fuera de las plazas que pasan y al final está dentro. En Puente no hay.

### 4.2 Preguntas largas

Largas son `match`, `order`, `write`, `tap`, `clock` y `pay` (`isNewFormat`). **Una por duelo, en el medio** (3.ª de 5, 2.ª de 3), del mismo tipo en toda la ronda. «Unir» no sale en Difícil ni Experto. Ninguna en Dos rumbos, en desempates ni en la Gran Final. Dos, en la 2.ª y la 4.ª, en Manos a la obra. Sin preguntas de sonido.
El tipo se sortea entre los que saben enseñar **todas** las pestañas del torneo y tienen preguntas suficientes en esos planetas y dificultad. Si no hay ninguno, todas cortas.

### 4.3 Cuántas rondas y copas

`plan({ people, pace, difficulty, rounds, questions, calm, leg, msLeft })`:

- **Clasificación**: lo que elija el profe (1 a 4). En automático, 3 en Normal, y 2 en Corto o en Normal con dificultad Fácil y 24 personas o más (tardan más y no cabría).
- **Copas**: 1 de 4 a 7 personas, 2 de 8 a 11, 3 desde 12. Copas y rondas de copa se fijan al repartirlas, con las personas que tienen sitio y están o jugaron la última ronda.
- **Rondas de copa**, contando la final: 2 (semifinales y final); 3 (con cuartos) desde 24 personas en Normal y desde 28 en Corto y en la 2.ª parte de una Sesión.
- **Con hora de acabar** (`msLeft`): se toma el primer plan que quepa de esta lista: el elegido; una ronda menos; sin cuartos, si ninguna copa pasa de 9; 3 preguntas; 3 preguntas con 2 rondas. Si no cabe ninguno, se avisa antes de empezar. Quien llega tarde no añade cuartos si con eso se pasa de la hora.

d = duelo de dos; t = duelo de tres. Entre paréntesis, lo que no pasan 9 de cada 10. Minutos desde «¡Que empiece!» hasta el final de la ceremonia, en clase, Media, 4.º **[simulado: 200 torneos por fila, `pruebas/cierre/tabla.mjs`]**.

| Personas | Cada ronda | Copas de | Normal: clasif. + copa | Corto: clasif. + copa | Normal, min | Corto, min | Acaban sin ganar nada (Normal) | Rivales repetidos |
|---|---|---|---|---|---|---|---|---|
| 4 | 2 d | 4 | 3 + 2 | 2 + 2 | 13,4 (14,8) | 7,6 (8,4) | 0,1 | 2,0 |
| 5 | 1 d + 1 t | 5 | 3 + 2 | 2 + 2 | 13,6 (14,8) | 7,8 (8,5) | 0,1 | 6,0 |
| 6 | 3 d | 6 | 3 + 2 | 2 + 2 | 13,8 (15,1) | 7,8 (8,7) | 0,2 | 0,1 |
| 7 | 2 d + 1 t | 7 | 3 + 2 | 2 + 2 | 14,1 (15,4) | 8,0 (8,8) | 0,1 | 1,2 |
| 8 | 4 d | 4, 4 | 3 + 2 | 2 + 2 | 14,4 (15,5) | 8,3 (9,0) | 0,2 | 0,4 |
| 9 | 3 d + 1 t | 5, 4 | 3 + 2 | 2 + 2 | 14,7 (15,9) | 8,5 (9,1) | 0,3 | 1,3 |
| 10 | 5 d | 5, 5 | 3 + 2 | 2 + 2 | 14,8 (15,9) | 8,4 (9,0) | 0,3 | 0,4 |
| 11 | 4 d + 1 t | 6, 5 | 3 + 2 | 2 + 2 | 15,0 (16,0) | 8,5 (9,3) | 0,3 | 0,5 |
| 12 | 6 d | 4, 4, 4 | 3 + 2 | 2 + 2 | 15,4 (16,5) | 8,8 (9,4) | 0,3 | 0,0 |
| 13 | 5 d + 1 t | 5, 4, 4 | 3 + 2 | 2 + 2 | 15,6 (16,7) | 8,9 (9,6) | 0,3 | 0,9 |
| 14 | 7 d | 5, 5, 4 | 3 + 2 | 2 + 2 | 15,7 (16,6) | 8,9 (9,6) | 0,4 | 0,0 |
| 15 | 6 d + 1 t | 5, 5, 5 | 3 + 2 | 2 + 2 | 15,8 (16,7) | 9,0 (9,6) | 0,4 | 0,6 |
| 16 | 8 d | 6, 5, 5 | 3 + 2 | 2 + 2 | 15,7 (16,7) | 9,0 (9,7) | 0,5 | 0,0 |
| 17 | 7 d + 1 t | 6, 6, 5 | 3 + 2 | 2 + 2 | 16,0 (16,9) | 9,2 (9,8) | 0,5 | 0,1 |
| 18 | 9 d | 6, 6, 6 | 3 + 2 | 2 + 2 | 15,9 (16,9) | 9,1 (9,8) | 0,6 | 0,0 |
| 19 | 8 d + 1 t | 7, 6, 6 | 3 + 2 | 2 + 2 | 16,2 (17,1) | 9,2 (10,0) | 0,5 | 0,0 |
| 20 | 10 d | 7, 7, 6 | 3 + 2 | 2 + 2 | 16,0 (17,1) | 9,3 (9,9) | 0,6 | 0,0 |
| 21 | 9 d + 1 t | 7, 7, 7 | 3 + 2 | 2 + 2 | 16,2 (17,2) | 9,4 (10,0) | 0,7 | 0,0 |
| 22 | 11 d | 8, 7, 7 | 3 + 2 | 2 + 2 | 16,4 (17,3) | 9,4 (10,0) | 0,8 | 0,0 |
| 23 | 10 d + 1 t | 8, 8, 7 | 3 + 2 | 2 + 2 | 16,4 (17,5) | 9,4 (10,1) | 0,6 | 0,1 |
| 24 | 12 d | 8, 8, 8 | 3 + 3 | 2 + 2 | 19,1 (20,0) | 9,4 (10,1) | 0,5 | 0,0 |
| 25 | 11 d + 1 t | 9, 8, 8 | 3 + 3 | 2 + 2 | 19,2 (20,1) | 9,4 (10,0) | 0,4 | 0,2 |
| 26 | 13 d | 9, 9, 8 | 3 + 3 | 2 + 2 | 19,2 (20,4) | 9,5 (10,2) | 0,5 | 0,0 |
| 27 | 12 d + 1 t | 9, 9, 9 | 3 + 3 | 2 + 2 | 19,3 (20,3) | 9,6 (10,2) | 0,5 | 0,2 |
| 28 | 14 d | 10, 9, 9 | 3 + 3 | 2 + 3 | 19,4 (20,5) | 11,6 (12,5) | 0,5 | 0,0 |
| 29 | 13 d + 1 t | 10, 10, 9 | 3 + 3 | 2 + 3 | 19,4 (20,5) | 11,7 (12,5) | 0,5 | 0,2 |
| 30 | 15 d | 10, 10, 10 | 3 + 3 | 2 + 3 | 19,5 (20,7) | 11,6 (12,3) | 0,6 | 0,0 |
| 31 | 14 d + 1 t | 11, 10, 10 | 3 + 3 | 2 + 3 | 19,5 (20,7) | 11,8 (12,6) | 0,5 | 0,1 |
| 32 | 16 d | 11, 11, 10 | 3 + 3 | 2 + 3 | 19,5 (20,6) | 11,7 (12,5) | 0,5 | 0,0 |
| 33 | 15 d + 1 t | 11, 11, 11 | 3 + 3 | 2 + 3 | 19,8 (20,9) | 11,8 (12,6) | 0,6 | 0,2 |
| 34 | 17 d | 12, 11, 11 | 3 + 3 | 2 + 3 | 19,9 (20,9) | 11,8 (12,6) | 0,6 | 0,0 |
| 35 | 16 d + 1 t | 12, 12, 11 | 3 + 3 | 2 + 3 | 19,8 (21,1) | 11,8 (12,5) | 0,6 | 0,0 |
| 36 | 18 d | 12, 12, 12 | 3 + 3 | 2 + 3 | 19,9 (21,1) | 11,8 (12,6) | 0,6 | 0,0 |
| 37 | 17 d + 1 t | 13, 12, 12 | 3 + 3 | 2 + 3 | 20,2 (21,3) | 11,9 (12,6) | 0,5 | 0,0 |
| 38 | 19 d | 13, 13, 12 | 3 + 3 | 2 + 3 | 20,0 (21,0) | 12,0 (12,7) | 0,6 | 0,0 |
| 39 | 18 d + 1 t | 13, 13, 13 | 3 + 3 | 2 + 3 | 20,2 (21,2) | 12,1 (12,7) | 0,7 | 0,0 |
| 40 | 20 d | 14, 13, 13 | 3 + 3 | 2 + 3 | 20,3 (21,4) | 12,0 (12,8) | 0,7 | 0,0 |

| Con 25 personas, minutos **[simulado]** | 1.º | 2.º | 4.º | 6.º |
|---|---|---|---|---|
| Normal (Fácil, 2 rondas de clasificación; el resto, 3) | 19,6 | 17,7 | 19,2 | 19,1 |
| Corto | 11,2 | 10,2 | 9,5 | 9,4 |
| 1 · 2 · 3 · 4 rondas de clasificación | 16 · 20 · 23 · 27 | 15 · 18 · 21 · 24 | 14 · 16 · 19 · 22 | 14 · 16 · 19 · 22 |
| 2.ª parte de una Sesión | 16,0 | 14,5 | 13,5 | – |

**En clase se propone «Con calma»**, encendido y a la vista, y el docente lo quita si quiere: con el panel táctil de un portátil, en ritmo normal se queda en blanco 1 de cada 9 respuestas de 3.º; con calma, 1 de cada 33. Lo que dura entonces, con panel táctil y 3.º **[simulado]**, y lo que enseña la pantalla:

| Personas | 4 | 8 | 12 | 19 | 25 | 28 |
|---|---|---|---|---|---|---|
| Normal, con calma | 17,5 | 19,3 | 20,8 | 21,7 | 25,9 | 26,4 |
| `minutesOf()` | 19 | 19 | 21 | 21 | 27 | 27 |
| Corto, con calma | 9,7 | 11,0 | 11,5 | 12,0 | 12,5 | 15,2 |
| `minutesOf()` | 11 | 11 | 12 | 12 | 12 | 16 |

Con amigos, «Con calma» sale quitado y suma medio minuto o uno. Con amigos, 13 a 15 en Normal y 7 a 9 en Corto. La pantalla enseña `minutesOf()` (§7): de media se separa medio minuto de lo simulado y, en el peor caso, 2,3. Siempre «unos».
Reparto con 25 de 4.º: cada persona contesta 6,5 min, espera 1,3 a que conteste su rival y pasa 2,6 entre duelos, que llenan Cazaluces y el desquite.

**El cuadro de una copa** (`bracket(k, left)`), según las personas vivas y las rondas que quedan:

| Vivas | Quedan 2 rondas | Quedan 3 rondas |
|---|---|---|
| 2 o 3 | ya son finalistas: esta ronda, duelo de luces | igual |
| 4 | 2+2 → 2 | 2+2 → 2, una ronda antes |
| 5 | 3+2 → 2 | 3+2 → 2, una ronda antes |
| 6 | 2+2+2 → 3 | 2+2+2 → 3, una ronda antes |
| 7 | 3+2+2 → 3 | 3+2+2 → 3, una ronda antes |
| 8 | 3+3+2 → 3 | 2+2+2+2 → 2+2 → 2 |
| 9 | 3+3+3 → 3 | 3+2+2+2 → 2+2 → 2 |
| 10 | – | 2×5 → 3+2 → 2 |
| 11 | – | 3+2×4 → 3+2 → 2 |
| 12 | – | 2×6 → 2+2+2 → 3 |
| 13 | – | 3+2×5 → 2+2+2 → 3 |
| 14 | – | 2×7 → 3+2+2 → 3 |

«Una ronda antes»: quien ya es finalista juega duelos de luces hasta la final; nadie se queda mirando.

### 4.4 Emparejar

**Orden interno**, que no sale nunca del servidor: puntos (2 por duelo ganado), aciertos, luces, sorteo. **Una ronda no jugada** (por llegar tarde o por irse y volver) vale la media de esa persona en las que sí jugó, o la del grupo si no ha jugado ninguna; no cuenta como ganada ni da luces. Así nadie gana ni pierde por faltar. En un torneo repetido o en la 2.ª parte de una Sesión, la primera ronda evita los rivales del anterior; si no, al azar.

`pairUp(personas, historia, azar)`: se ordena por resultado, se corta en grupos de 2 (y uno de 3 si son impares) y se cambian personas de sitio mientras baje el coste. Seis intentos con distinta salida; gana el más barato. Coste:

| Motivo | Coste |
|---|---|
| diferencia de `puntos + aciertos/20`, cada par | al cuadrado |
| ya se han enfrentado | 40 × veces² |
| ya ha jugado un duelo de tres | 15 por cada uno, por persona |

40 personas, 2,5 ms **[medido]**. En copa, los tamaños los da el cuadro y el resultado que se compara se dobla por la mitad (primera con última) para que quien mejor llega juegue con quien peor llega.

**El orden no cuenta nada.** Al acabar, `pairUp` y `cupRound` barajan los duelos y, dentro de cada uno, a su gente: si no, la pizarra y los identificadores (`r2d1`, `r2d2`…) irían de quien mejor va a quien peor va. Qué copa tiene una persona más, también al azar.

### 4.5 Las copas

- Se corta el orden interno en trozos iguales, los grandes primero. **Al trozo se le sortea el nombre**: Cometa, Estrella o Luna. Dentro, la lista viaja barajada.
- Siempre salen por orden alfabético y con el mismo tamaño, música y premio. En pantalla, solo «Todo el mundo empieza de cero». Cómo se reparte se explica en Ayuda, con verdad: a quien ha perdido tres duelos no se le dice en grande que ese es su nivel.
- **Duelos de luces**: quien no pasa sigue jugando con quien esté libre; en el cielo sus luces valen **doble**. Se empareja como en la clasificación.

**Cuando falta gente**, en este orden y al empezar cada ronda de copa:

1. Vivos = quienes seguían en la copa y están. Si son menos de 2 (final), 4 (semis) u 8 (cuartos), **repesca**: vuelven quienes más lejos llegaron en esa copa y están; a igualdad, el orden interno.
2. En la final, una copa con **una** persona: sube la mejor que esté y no juegue otra final. Si no hay nadie, esa persona pasa a la final de otra copa con dos; si todas tienen tres, viene una de ahí.
3. Copa sin nadie: se quita y no se nombra.
4. Si en una ronda queda una sola persona sin pareja, entra de tercera en un duelo de copa de dos (de la copa con menos gente). Si no hay, esa ronda va a la grada.
5. **En la clasificación se sigue con tres** (un duelo de tres por ronda, pasan dos); con dos, directos a la final. Al repartir las copas, o ya en ellas, con tres o menos, directos a la final.

**[simulado]** 64.080 torneos con caídas, tardanzas, vueltas y abandonos, de 4 a 40 personas (`pruebas/cierre/bajas.mjs`): nadie presente se quedó sin duelo, nadie estuvo en dos sitios y ninguna copa acabó sin nombre o con dos. Quien faltó a alguna ronda cae en el tercio de arriba 3 de cada 10 veces en Normal: lo justo. En Corto, 5 de cada 10: con dos rondas la media dice poco.

### 4.6 La Gran Final

Una sola sala con **todos**: finalistas y grada contestan las mismas `q` preguntas cortas, con el mismo reloj y la misma corrección.
- Cada copa tiene su final (2 o 3 personas; pasa una) con las reglas del duelo. Las luces de la grada valen doble en el cielo.
- **Meta de la grada**: el 60 % de sus respuestas acertadas; lo que se deja en blanco no resta. Si llega (9 de cada 10 veces; 7 de cada 10 en 1.º **[simulado]**), la ceremonia abre con fuegos artificiales. Si no, no se dice nada. La pantalla cuenta lo que se enciende («La grada enciende 36 luces»), nunca cuántos han acertado ni de cuántos; con menos de 6 en la grada, solo la barra.
- **Se presenta**: 3 s por copa en el «VS», con cómo ha llegado cada cual, siempre en bueno.
- **Para que no se sople**: cada pantalla tiene sus respuestas en otro orden, color y forma, y la pizarra las enseña sin color, forma ni letra hasta corregir.
- **En la pizarra no hay números** en las finales: cuerda y bolitas de luz. El resultado, al acabar.
- Quien llega durante la final entra con la grada en la pregunta siguiente.
- Un desempate lo ve toda la sala; solo cuenta para las copas empatadas.
- Con «La grada contesta» apagado, solo entran finalistas y el resto mira.

### 4.7 Las rondas sorpresa

Solo en la clasificación, nunca en la primera ni repetidas. `drawSpecial()`: **la última ronda de clasificación es siempre Puente si hay dos o más**. En las de en medio se sortea entre las que se puedan. En Corto, por tanto, siempre Puente: con 3 preguntas la única otra posible era Eclipse. Con «Rondas sorpresa» apagado, ninguna.

| Ronda | Regla | Requisitos |
|---|---|---|
| `eclipse` | Misma puntuación, pero de cada rival no se sabe nada hasta el final. Tras la última, las luces se encienden de una en una (5 s más). Si hay empate, el desempate se juega ya a la vista | ninguno |
| `dos-rumbos` | Cada persona elige planeta entre (hasta) 3 del torneo, en 8 s; quien no elige, al azar. De dos: una suya, una del rival, una suya, una del rival, y la última de cualquiera. De tres: una de cada cual y dos comunes | 5 preguntas y 2 planetas o más |
| `manos` | Largas la 2.ª y la 4.ª; las otras tres, cortas | 5 preguntas y 2 largas disponibles por tanda |
| `puente` | Juegan juntos. Meta: **la mitad de las luces posibles, redondeando arriba** (6 de 12 para dos, 9 de 18 para tres; con 3 preguntas, 4 de 8 y 6 de 12). Cada luz, una tabla. Si cruzan, los dos ganan (2 puntos y cuenta como duelo ganado); si no, 1 punto cada uno y no cuenta ni como ganado ni como no ganado | ninguno. Sin desempate |

**Por qué Puente cierra la clasificación**: es lo que más protege a quien va perdiendo. Con 25 personas y tres rondas, los torneos en que alguien acaba sin ganar nada bajan del 73 al 29 %; en Corto, del 81 al 61 %, y de 2,4 personas a 1,3. Lo cruzan 9 de cada 10 parejas; en 1.º, 8 **[simulado]**. Y es un rito: antes de las copas, se juega con el rival.
La regla de cada ronda la lee la pizarra en voz alta, sale con un dibujo que se mueve y se queda en una línea bajo el marcador durante todo el duelo.

### 4.8 El cielo

Quien entra a mitad de la Gran Final lleva ceros en las preguntas que no vio: ni se le pagan ni salen en sus respuestas.
`posibles` = suma, para cada persona emparejada, de `(q + 1) × peso` (peso 2 en duelos de luces y en la grada). `encendidas` = lo mismo con lo acertado, más 1 por cada desquite acertado. Cazaluces suma 1 a posibles por pregunta contestada y 1 a encendidas si se acierta: cuenta como una pregunta cualquiera, ni regala el dibujo ni lo hunde.

| Encendidas / posibles | `stage` | Sale |
|---|---|---|
| menos del 60 % | 1 | el dibujo |
| 60 % o más | 2 | a todo color |
| 78 % o más | 3 | además, estrella fugaz |

El dibujo sale **siempre**. Nunca se dice qué ha faltado ni quién puso menos. **[simulado]** Lo normal es el 77 % (entre 72 y 81 en ocho de cada diez clases; en 1.º, el 69): casi siempre color, y la estrella fugaz en 3 de cada 10 torneos. `figura`: 12, sin repetir las 4 últimas de quien lo lanza.

- **Tu estrella**: cada punto del dibujo es de alguien, al azar (con más gente que puntos, dos por punto; con menos, los que sobran son «de todos»). Al dibujarse, cada avatar enciende el suyo, y en su estampa brilla ese: «La tuya es esta».
- **¿Qué será?** En cada «Entre rondas» se ven más puntos sin líneas (nunca más del 60 % antes de la ceremonia) y cada cual elige entre cuatro dibujos. Se puede cambiar en cada ronda. Sin premio: «¡Lo has visto!».
- **Luces redondas**: quien enciende la luz 100, 200… (25, 50… con menos de 12 personas) sale en la pizarra. Le puede tocar a cualquiera.
- **Los cielos de la clase**: la espera enseña los tres últimos cielos de ese profe con ese mismo título.

### 4.9 Menciones

**Una por persona, todas verdad y ninguna repetida en la pizarra.** Repetir una genérica en quien no destaca es una lista de últimos disfrazada: la clase lo descifra a la segunda vez.

| `id` | Texto | A quién le puede tocar |
|---|---|---|
| `remontada` | La remontada del torneo | la mayor diferencia remontada |
| `todas` | Todas las luces de un duelo | un duelo sin fallos |
| `desempate` | Ganó en el desempate | ganó uno |
| `racha` | La racha más larga | 4 aciertos seguidos o más |
| `segunda` | A la segunda, sí | acertó un desquite |
| `cuerda` | No soltó la cuerda | dos duelos decididos por una luz o menos |
| `manos` | Manos de inventar | más largas acertadas |
| `calma` | Se lo piensa y acierta | el acierto más pausado |
| `rayo` | Un rayo cuando hace falta | el acierto más rápido |
| `mas` | De menos a más | más luces en su último duelo que en el primero |
| `grada` | La voz de la grada | más aciertos en la Gran Final desde la grada |
| `siempre` | Luces en todas las rondas | al menos una en cada ronda |
| `primera` · `ultima` | La primera luz del torneo · La última luz del cielo | quien la encendió |
| `luz` | Encendió la luz {n} | cada luz redonda |
| `planeta` | Luces en {planeta} | acertó en ese planeta; una por planeta |
| `puente` | Cruzó el Puente con {nombre} | lo cruzó con esa persona |
| `igualado` | Duelo igualadísimo con {nombre} | un duelo decidido por una luz o menos |
| `duelo` | Buen duelo con {nombre} | jugó con esa persona |
| `sumado` | Se ha sumado a la fiesta | **solo** quien llegó tarde y no cumple ninguna otra |

**Reparto** (`mentionsFor`; referencia en `pruebas/cierre/menciones.mjs`): es un emparejamiento entre personas y menciones. Empieza **quien tiene menos entre qué elegir**; quien ya sube a por una copa va al final; si una mención está cogida, se intenta mover a quien la tiene. A quien no le toque de las primeras se le da una con nombre, y ningún nombre se repite en la misma mención.
**[simulado]** 2.400 torneos de 4 a 40 personas: ningún texto repetido y ningún `sumado`. Con 25 en Normal, 9 de cada 10 personas llevan mención propia, también en el quinto de abajo.

## 5. Piezas

```
persona ──ws──▶ gateway ──▶ torneo (tournament.js + tournament-lib/)   sitios, fases, parejas, copas, cielo, premios, guardado
                   │              │ openDuel(…)        ▲ scored · extra · finished · sent · view · waits
                   └──ws──▶ online (lib/hub.js, engine.js) ┘            sala 'duel': preguntas, reloj, respuestas, corrección
```

**Un torneo que manda y N duelos que son salas del Trivial de siempre**, con un modo interno `duel` que nadie crea ni busca. El sitio de cada persona está en el torneo; el duelo es de quita y pon. No hay motor nuevo.

### 5.1 Archivos

```
shared/torneo/version.js            TOURNAMENT_CLIENT = 1 (lo único que carga la portada)
shared/torneo/online.js             §7: constantes, mensajes, mergeConfig(), minutesOf()
shared/torneo/reglas.js             §4
shared/torneo/figuras.js            los puntos y el nombre de cada figura del cielo: FIGURES, SKY_BOX y DRAWN_SHAPES (§12.4)
server/realtime/lib/shared-seats.js GAMES, newCode, codeTaken, releaseElsewhere
server/realtime/tournament.js       mensajes → funciones (modelo: board.js); se carga detrás de online.js
server/realtime/tournament-lib/     hub · flow · views · moments · invites · restart · duels · duel-view · questions · extras · prizes · report
server/services/tournaments.js      vitrina, topes del día, borrado. En ctx.services se llama `tournamentRecords`: `tournaments` es el hub
server/routes/tournaments.js
server/db/migrations/560_tournaments.js
public/js/online/tournament-client.js · tournament-global.js
public/js/views/torneo.js · torneo-sala.js · torneo-sala/*
public/js/views/torneo-pizarra.js   solo la puerta de #/clase/torneo/:code: el servidor avisa de versión nueva en el primer nivel de views/, y ahí apuntan las rutas
public/js/views/clase/torneo-pizarra.js · clase/torneo/*      la pantalla
public/js/views/perfil/vitrina.js · public/css/views/perfil-vitrina.css · public/js/art/marcos-torneo.js
public/js/art/torneo/copas.js · cielo.js · rondas.js
public/js/ui/torneo/piezas.js       Marcador, luces, cuerda, Camino, chapaCopa, encogeNombre
public/js/ui/torneo/escenas.js      telon, cielo, sorteo, copa, momento, regla: lo que se pinta igual en móvil y en pizarra
public/css/views/torneo.css · torneo-pizarra.css · torneo-piezas.css · torneo-escenas.css (la de escenas.js)
public/dev/torneo-ejemplos.js · torneo-muestra.js · torneo.html (con torneo-movil.js y torneo-sala.js) · torneo-pizarra.html (con torneo-pizarra.js y torneo-guion.js)
```

### 5.2 Ganchos en el motor

**Probado [medido]**: `pruebas/tecnica/ganchos.diff`, 63 líneas añadidas y 23 quitadas en 6 archivos, con `scored`, `extra`, `finished`, `sent` y `openDuel`; 271 de 271 tests de entonces en verde.
**Sin probar, es del paso 0**: `view`, `waits`, `endReveal`, el cierre a los 8 s, las preguntas por persona, entrar en la Gran Final a mitad y todos los rechazos de abajo. **El paso 0 no se da por bueno hasta tener los siete ganchos con su test.**

| Archivo | Cambio |
|---|---|
| `lib/config.js` | `DUEL = 'duel'`, `modeOf(mode)`. **`ONLINE_MODES` no se toca**: sale en pantallas y estadísticas |
| `lib/engine.js` | `begin(room, preguntas, dificultad)` sale de `start()`; tiempos propios en `room.duel.timings`; `scored()` al corregir; `extra()` tras la última; `waits()` en `everyoneAnswered`; `endReveal(room)`, que acaba la corrección antes de tiempo; el cierre a los 8 s; `questionOf(round, player)` (§5.5) |
| `lib/results.js` | un duelo no paga, no apunta historial ni informe: llama a `finished()`. En `recordAnswers`, el modo es `'tournament'` |
| `lib/hub.js` | `openDuel()`. El duelo no se encuentra por código, no lo barre `sweep`, no se cierra al quedar uno, no echa a quien se cae ni se deja con `room_leave`. `closeRoom` sobre un duelo llama a `finished`. `stats()` cuenta los duelos aparte (antes daba `NaN`). La presencia no la toca: la pone el torneo de principio a fin (hoy volvería a «online» entre duelos y avisaría a los amigos en cada ronda) |
| `lib/restart.js` | el duelo se guarda y vuelve en pausa; solo lo reanuda el torneo |
| `lib/views.js` | un duelo **no usa** `playerView` ni la corrección de siempre: sale de `view` (§8.4) |
| `lib/matchmaking.js` | `formRoom` comprueba el sitio justo antes de sentar y descarta a quien ya juega en otro lado |
| `routes/online.js` | `GET /` no devuelve un duelo como «Tu partida sigue en marcha»: con `?torneo=1` devuelve el torneo, y sin eso, nada (una pestaña anterior lo tomaría por una sala del Trivial) |
| `public/js/online/room-client.js` | una `session` sin sala **no borra** una instantánea con `mode === 'duel'`: solo la borran `room_closed` o `to_state` |

```js
hub.duels = {                                        // lo pone tournament-lib/duels.js; sin torneo, no hace nada
  scored(room, round, results) {},                   // corregida: cuenta luces y pone al día room.duel.view y, si toca, room.duel.timings
  extra: (room) => null,                             // tras la última: otra pregunta (desempate) o null
  finished(room, ended) {},                          // 'completed' | 'opponents_left'
  sent(room, view) {},                               // lo que se manda a la sala: para la pizarra en la Gran Final
  view: (room, member) => snapshot,                  // TODO lo que ve cada persona de un duelo, por lista blanca (§8.4). También para la pizarra (member: null)
  waits: (room, player) => true,                     // false: no se la espera. Si es false para todos, la pregunta acaba en 8 s
};
engine.endReveal(room);                              // lo llama el torneo cuando todos han dado a «¡Listo!» y han pasado 3 s
hub.openDuel({ duel, config, questions, difficulty, people: [{ key, user, guestName, conn }] }) → room
hub.joinDuel(room, person)                           // entrar en la Gran Final a mitad: juega desde la pregunta siguiente
hub.rekeyDuel(from, to, conn)                        // la misma persona con otra identidad. Con `conn` la enlaza; sin ella, cuenta como caída hasta bind()
hub.bind(room, member, conn); hub.sendSnapshot(room, member)      // volver al duelo desde otra conexión
engine.afterRosterChange(room);                      // tras cada `to_here`: vuelve a mirar a quién se espera
```

`room.duel` es JSON puro (se guarda): `{ t: 'ABCDE', id: 'r2d3', timings: {…}, view: {…} }`. Lo que hay que respetar:
- `pickMatchQuestions` baraja: el torneo elige **una vez** y entrega con `begin`. **A cada sala, su copia** (`slice()`), porque el desempate alarga la lista.
- Los puntos y premios por respuesta que lleva el motor (`score`, `coins`, `xp`) **no se usan ni se enseñan**. `player.eventRewards` (misiones, logros) sí: el torneo los recoge antes de cerrar la sala.
- **Al acabar un duelo**, en este orden: `to_state` con el resultado y después `room_closed` con motivo `duel_over`, que el cliente no enseña.
- **`session.room` en un duelo**: a una conexión con `?torneo=1`, `{ code, mode: 'duel', phase, tournament, role, here }`; a las demás, `null`. `tournament` es el código del torneo, y va también en la instantánea (`room.tournament`, §8.2). Hoy el cliente pide `session_get` al reconectar y, sin sala, borra lo que pinta: pantalla en blanco **[leído y reproducido]**.
- **Un duelo solo lo pinta la sala del torneo.** Cualquier otra pantalla que se lo encuentre (la cola de Batalla rápida, `#/sala/:code`) lleva a ella con `roomTarget(room)` de `online/room-path.js`, que mira `room.tournament`.
- **`finished` se puede llamar dos veces** sin efecto la segunda.
- **Una conexión que ya estaba muda** (`conn.muted`: la tableta se apagó entre dos duelos) se sienta como ausente, sin guardarle la pregunta. Al dar señales vuelve sola.
- **El cierre a los 8 s** vive en `room.idleTimer`, con `room.idleEndsAt` guardado; se quita en cuanto alguien vuelve a contar y se reprograma en `resume` y en `restorePhase`.
- **Un mensaje de sala sobre un duelo** (`room_leave`, `room_join`, `room_resume`, `room_ready`, `room_config`, `room_start`, `room_kick`, `host_*`, `powerup`, `room_again`) da `wrong_phase`, con `details: { code, game: 'tournament' }` del torneo, y no toca nada. Test en tabla, uno a uno: hoy `room_leave` expulsa y quita el sitio **[medido]**.

### 5.3 Códigos y sitios

`lib/shared-seats.js`, un solo sitio para todos los juegos con salas:
```js
export const GAMES = ['online', 'crosswordRooms', 'boardRooms', 'tournaments', 'chessTournaments', 'tableRooms'];   // un juego nuevo se apunta aquí y en ningún sitio más. El torneo de ajedrez va DELANTE de las mesas: a quien intente entrar en otra sala le contesta el torneo (docs/TORNEO-AJEDREZ.md §7.2)
export const codeTaken = (ctx, code) => GAMES.some((g) => ctx.services[g]?.rooms.has(code));
export function newCode(ctx) {}                      // 50 intentos: ROOM.codeAlphabet, codeTaken, containsProfanity
export function releaseElsewhere(ctx, key, me) {}    // suelta lo que esté en espera; si está jugando, already_in_room { code, game }.
                                                     // Llama SIEMPRE a online.matchmaking.leave(key): la cola no es una sala. Hoy quien está en cola pierde su duelo [medido].
                                                     // Menos cuando llama el propio online: su cola la lleva él, que al volver a buscar rival conserva el turno
```
Los cinco hubs lo usan: Trivial, Crucigramas, El Gran Viaje, el torneo y las mesas de Clásicos (`tableRooms`, docs/CLASICOS.md §5). Jugando en un torneo, `already_in_room` solo lleva `details` si todas las pestañas de esa persona conocen el torneo (`?torneo=1`): una de la versión anterior no sabría adónde ir. Lo de todos juntos lo prueba `tests/integration/union-hubs.test.js`.
Una persona, un juego: quien está en un torneo empezado no puede entrar en otra sala (lo dice el torneo, no el duelo).

| Qué | Forma |
|---|---|
| Torneo | 5 letras, como todas las salas |
| Persona | `t1`, `t2`… por orden de llegada; no cambia |
| Duelo | `r2d3` (ronda y número, contando también las de copa); Gran Final, `gf` |
| Sala del duelo | código interno: viaja en `room.code`, no se enseña y no sirve para entrar |
| En el duelo | `p1`, `p2`… como siempre; `you.duel.seats` los traduce |

### 5.4 Elegir las preguntas (`tournament-lib/questions.js`)

`forRound({ step, duels, used })`, una vez por ronda, al entrar en `vs` (Dos rumbos, el fondo al entrar y el reparto tras `pick`). Las dos llamadas, tal cual:
```js
const base = { userId: null, running: true, sounds: false, fill: true, fillOnly: control.difficultyLimit(), packIds, difficulty, excludeIds: used };
pickQuestions({ ...base, count, formats: 0 });                                    // cortas
pickQuestions({ ...base, count, type, mix: false, formats: lowestFormats });      // la larga; lowestFormats: el nivel más bajo de quienes juegan
```
Sin `running: true`, un planeta hecho por un profe da `not_found` a mitad de torneo; sin `fillOnly`, se cuelan dificultades apagadas en el Panel; una larga con `formats: 0` no devuelve nada **[medido]**. **El permiso sobre los planetas propios se mira una sola vez**, con la cuenta de quien crea, al configurar y al empezar, como hace `lib/config.js`.

- **Tandas**, para que no se soplen entre mesas: en clase, hasta **3** juegos de preguntas por ronda; el duelo `i` usa la tanda `i mod tandas`. Con amigos, 1. Las largas de las tandas son del mismo tipo.
- Cada ronda: `tandas × cortas` + `tandas × largas` + 2 de reserva para desempates, comunes a todas. Gran Final: `q` + 2.
- Si no hay una larga distinta para cada tanda, dos tandas comparten la misma. Si el torneo crece y no llegan las preguntas, se usan menos tandas y, en último caso, se repiten las más antiguas.
- Dos rumbos: por tanda, 4 de cada planeta ofrecido y 2 comunes, más las 2 de reserva. Solo se ofrecen planetas con 4 cortas o más (`offerable`): un paquete de profe puede ser todo de tocar, de reloj o de pagar, y esas van en medio de los duelos. Uno solo así no da para un torneo (`not_enough_questions`).
- **Ninguna se repite en el torneo.** Al empezar se calcula cuántas tandas caben en **todo** el torneo (3, 2 o 1), **contando sin relleno**, y se guarda. La espera del profe lo dice antes: «Con estos planetas, todas las mesas tendrán las mismas preguntas. Añade otro si quieres» o «Faltan preguntas de este nivel: completaremos con las de {otro}». Si no cabe ni una: `not_enough_questions`, «Con estos planetas no hay bastantes. Añade otro».
- En la 2.ª parte de una Sesión se evitan las de la primera; si no llega, se repiten las más antiguas.
- **Cazaluces** (`extras.js`): preguntas cortas de tandas de rondas **ya terminadas** que esa persona no ha visto. En la ronda 1 y con amigos no las hay: 6 aparte por torneo de clase, 12 con amigos, si caben. Si no hay, no sale el botón.
- La imagen de la primera de reserva se precarga con las del duelo: si llega un desempate, no aparece en blanco.
- De lo publicado, 100 de los 104 pares de planeta y nivel tienen 100 cortas o más y los 4 de Mapas, 50; de las largas, algunos solo 4 **[medido]**: por eso las tandas se adaptan.
- `questionsInPlay()` las protege en `services/images.js` y `sounds.js` mientras dura el torneo.
- **Dificultad**: la que se elige; en «Automática», la media de los cursos de quienes están al empezar (Media si nadie tiene curso), pasada por el Panel. Fija todo el torneo. Con amigos de ciclos distintos, §5.5.

### 5.5 Cada cual a su nivel (solo con amigos)

Con «Automática» y cursos de **más de un ciclo** (1.º-2.º, 3.º-4.º, 5.º-6.º), cada persona recibe la pregunta de su curso: mismo planeta, mismo tipo, mismos puntos y mismo reloj (el del más bajo). La espera y el «VS» lo dicen: «Cada cual juega a su nivel». Si quien crea elige una dificultad concreta, todos llevan las mismas.

| Hermanos de 1.º, 3.º, 4.º y 6.º **[simulado: 300 torneos]** | Las mismas | Cada cual a su nivel |
|---|---|---|
| 1.º gana, de sus duelos | 17 % | 39 % |
| 1.º no gana ninguno en todo el torneo | 6 de cada 10 veces | 3 de cada 10 |
| 6.º gana, de sus duelos | 78 % | 57 % |

Bajar todas las preguntas al curso más bajo **no arregla nada** (1.º sigue en el 17 %: quien es mayor también acierta más y antes).

**Cómo**: `room.match.questions[i]` puede ser `{ by: { p1: q, p2: q } }`. En el motor, todo lo que hoy lee `round.q`, `round.key` o `round.question` pasa por `questionOf(round, player)`: enseñar, corregir, apuntar la respuesta, repasar y guardar. Nivel de cada curso: `boardDifficulty(grade)` (Fácil a Difícil; sin curso, Media). Si a alguien le faltan preguntas de su nivel en ese planeta, a todos se les da la misma. El reloj es el del nivel más bajo de ese duelo.
**No se usa nunca en clase**: allí la pizarra enseña una pregunta para todos. Si el dueño dice que no, `MIXED.on = false` y vuelve «las mismas para los dos».

## 6. Fases y relojes

```
lobby → intro → ⟨ draw? → vs → pick? → duels → recap ⟩ × clasificación → cups → ⟨ vs → duels → recap ⟩ × cuartos, semis → fans? → vs → final → ceremony → finished
```

| Fase | Dura | La acaba |
|---|---|---|
| `lobby` | – | quien manda, con 4 o más |
| `intro` | en clase, sin reloj · con amigos y en la 2.ª parte, 8 s | en clase, el profe con «¡Allá vamos!» (si está desconectado 60 s, sigue sola); con amigos, el reloj |
| `draw` | 8 s con sorteo · 5 s si es Puente fijo (se anuncia sin cartas) | reloj. Solo si la ronda lleva sorpresa |
| `vs` | 6 s · en la Gran Final, 3 s por copa y uno más, 6 como mínimo | reloj. Al acabar (o al acabar `pick`) se abren las salas; el 3-2-1 es la cuenta atrás del motor |
| `pick` | 8 s | todos han elegido, o reloj. Solo Dos rumbos |
| `duels` | hasta el último duelo y 1,5 s más | el último duelo, o el profe |
| `recap` | 10 s | reloj o «Siguiente» |
| `cups` | 20 s · en Corto, 12 | reloj o «Siguiente» |
| `fans` | 12 s | todos han elegido, o reloj. No sale en Corto ni con «¿Con quién vas?» apagado |
| `final` | como un duelo, unos 2 min y medio | la sala |
| `ceremony` | §6.2 | reloj, o el profe escena a escena |
| `finished` | 10 min | «Terminar», «Otro torneo» o, en Sesión, «Empezar el segundo» |

- Las horas viajan en **hora del servidor**. Todo sale de `TIMINGS`; `setTimings({ scale })` para las pruebas.
- **Un duelo no puede colgarse**: el motor cierra cada pregunta por reloj aunque no haya nadie.
- **Vigilante**: cada 5 s se mira que la fase tenga un reloj, un duelo vivo o a quien esperar (el profe). Si no, se avanza y se anota. En `duels`, sin ningún duelo vivo, a `recap`.
- Quien acaba su duelo pasa a la grada sin esperar a la fase. Espera media con 25 personas de 4.º, 31 s; 9 de cada 10, menos de 60; en 1.º, 45 y 84 **[simulado]**.
- En la fase `vs` de la final se ven los duelos de las finales; quien es de la grada ve «La grada» como equipo.
- **Poca gente**: §4.5, punto 5. Al ir directos a la final se hace una sola copa con quien haya.

### 6.1 Mandos

- **Pausa** (`pause`, `hush`): encima de cualquier fase. Una sola función para el reloj del torneo y todos los duelos, y otra los reanuda. Nadie pierde tiempo. `hush` es la misma pausa con la pantalla de silencio.
- **«Siguiente»** con duelos en marcha pide confirmación y los cierra con las luces que lleven (y las reglas de desempate que no necesitan pregunta).
- **«Una ronda menos»** (`shorter`): quita una ronda de clasificación que no haya empezado; si no queda ninguna, los cuartos, si no han empezado y ninguna copa pasa de 9 personas (con más, dos rondas no cierran). El botón solo sale si se puede y dice a qué hora se acabaría. Si se quita la ronda de Puente, la que queda la última pasa a serlo.
- **«Ir ya a la Gran Final»** (`final`): cierra los duelos en marcha; en la clasificación hace las copas con lo jugado; de cada copa pasan los dos mejores (o tres si solo hay tres). Cobra todo el mundo y la ceremonia es la corta.
- **«Acabar ya»** (`end`): sin final ni copas; ceremonia corta con cielo y menciones, y se cobra lo jugado.
- El profe ve en su barra **a qué hora acabaría** (`you.host.endsAt`), con los minutos de `minutesOf` corregidos por lo que ha tardado **esa clase** en las rondas ya jugadas.
- **«Tenemos hasta las {hora}»**, opcional, al crear, en la espera y en la barra. Al empezar se elige el plan que cabe (§4.3). Al final de cada ronda, si no se llega, la barra propone «Una ronda menos» con un toque. Cuando quedan 4 min más de lo que dura final y ceremonia, aviso fijo: «Para acabar a tiempo, ve ya a la Gran Final». **Nunca lo hace sola** y en la pizarra no se ve.
- «Una ronda menos» y «Ir ya» no se ven en grande hasta que se pulsan.

### 6.2 La ceremonia

| Escena | Clase | Corto, o «Ir ya» | Con amigos |
|---|---|---|---|
| `telon` oscuro, solo las luces (fuegos si la grada llegó a su meta) | 8 s | 5 s | 6 s |
| `cielo` se dibuja | 22 s | 12 s | 15 s |
| `copa` una por copa, en orden al azar | 15 s | 8 s | 12 s |
| `momentos` menciones | **de tres en tres, 6 s**, y cada avatar vuelve a su estrella. «Deprisa»: 12 por página, 10 s | de seis en seis, 4 s | de tres en tres, 4 s |
| `aplauso` foto final: el cielo con todos los avatares debajo y el título de la clase, sin botones encima | 10 s | – | se queda en la pantalla final |

Con 25 personas en clase, 2 min 20 s; con «Deprisa», menos de 2. Cada escena llega a su hora: `ending` se va rellenando, no viaja entero al principio. En la 1.ª parte de una Sesión, la corta.

### 6.3 Sesión

`leg: { n, of: 2 }`. Un Normal y un segundo más corto: **2 rondas de clasificación (la segunda, Puente) y copas**, con cuartos solo desde 28 personas. Misma gente y mismo código. Cada uno guarda lo suyo: estampa, copa, cobro e informe. Al acabar el primero, `finished` con «Empezar el segundo»; lo pulsa el profe. Entre los dos se puede descansar (30 min como mucho). Con 25 personas, la pantalla dice **unos 37 minutos** (simulado, 36), y son unos 41 con la entrada: cabe en una clase de 45. Si hay hora de acabar y no llega, el segundo se juega a 3 preguntas (unos 10 min).

## 7. Constantes (`shared/torneo/online.js`)

```js
export const TOURNAMENT_MODE = { id: 'tournament', name: 'Torneo', minPlayers: 4, maxPlayers: 16, classMaxPlayers: 40 };
export const PACES = { corto: { questions: 3 }, normal: { questions: 5 }, sesion: { questions: 5, legs: 2, second: { rounds: 2 } } };   // con amigos: corto y normal
export const TOURNAMENT_CONFIG = {
  pace: 'normal', packIds: [], maxPacks: 6, difficulty: 'auto',      // 'auto' | 1 | 2 | 3 | 4
  rounds: null, roundsOptions: [1, 2, 3, 4], questions: null, questionsOptions: [3, 5],
  calm: false, /* con amigos; en clase, la pantalla de crear propone true */ surprises: true, cheers: true, fans: true, crowd: true, slowMentions: true, until: null, untilMaxMs: 10800000, title: '', titleMax: 24,   // until: hora del reloj en ms; la calcula el navegador del profe
};
export const SECONDS = { 1: 25, 2: 20, 3: 20, 4: 20 }, CALM = 1.5;   // por dificultad, a room.config.seconds; cada formato multiplica con su timeFactor
export const MIXED = { on: true, kinds: ['friends'], cycle: 2, maxDifficulty: 3 };   // cada cual a su nivel (§5.5)
export const LEAGUE = { auto: 3, short: 2, easyFrom: 24, winPoints: 2, neutralPoints: 1, secondLeg: 2 };
export const CUPS = { ids: ['cometa', 'estrella', 'luna'], twoFrom: 8, threeFrom: 12, quartersFrom: 24, quartersFromShort: 28, maxForSemis: 9 };
export const TIE = { max: 2 };
export const SPECIALS = ['dos-rumbos', 'eclipse', 'manos', 'puente'];
export const BRIDGE = { fixedFromRounds: 2, goal: 0.5 };
export const PAIRING = { met: 40, trio: 15, tries: 6 };
export const SKY = { color: 0.60, star: 0.78, lightWeight: 2, crowdWeight: 2, retry: 1, hunt: 1, hintMax: 0.6, guessOptions: 4, roundFrom: 12, roundBig: 100, roundSmall: 25 };
export const SHAPES = ['ballena', 'cohete', 'velero', 'gato', 'seta', 'corona', 'dragon', 'tortuga', 'buho', 'pulpo', 'jirafa', 'tetera'];
export const CROWD = { goal: 0.60 };
export const BATCHES = { class: 3, friends: 1, spare: 2 };
export const HUNT = { perWait: 3, apartClass: 6, apartFriends: 12 };
export const IDLE = { blanksToStopWaiting: 2, nobodyMs: 8000, watchdogMs: 5000 };
export const HELLOS = ['¡Hola!', '¡A por ello!', '¡Suerte!', '¡Que gane el mejor duelo!', '¡Vengo con ganas!', '¡Nos divertimos!'];
export const CHEERS = ['👍', '🎉', '💪', '❤️', '¡Vamos!', '¡Qué duelo!', '¡Ánimo a los dos!', '¡Bien jugado!'];
export const MENTIONS = [/* { id, text }: las 20 de §4.9, en ese orden */];
export const TIMINGS = {
  introHostGoneMs: 60000, introShortMs: 8000, vsPerCupMs: 3000, drawMs: 8000, drawFixedMs: 5000, vsMs: 6000, pickMs: 8000, afterDuelsMs: 1500,
  recapMs: 10000, cupsMs: 20000, cupsShortMs: 12000, fansMs: 12000,
  duel: { countdownMs: 3000, revealMinMs: 3000, revealMs: { 1: 10000, 2: 7000, 3: 7000, 4: 7000 }, finalRevealMs: { 1: 8000, 2: 6000, 3: 6000, 4: 6000 }, lastRevealMs: 8000, eclipseRevealMs: 13000, scoreboardMs: 500, tiePosterMs: 3000 },
  ceremony: { class: { telon: 8000, cielo: 22000, copa: 15000, trio: 6000, pagina: 10000, aplauso: 10000 },
              short: { telon: 5000, cielo: 12000, copa: 8000, seis: 4000 },
              friends: { telon: 6000, cielo: 15000, copa: 12000, trio: 4000 } },
  pingMs: 5000, muteMs: 10000, privateOfferMs: 60000, hurryMs: 240000,
  awayMs: 45000, holdMs: 6000, resumeFriendsMs: 30000, emptyMs: 180000, hostGoneMs: 180000,
  lobbyIdleMs: 1800000, betweenLegsMs: 1800000, pauseMaxMs: 10800000, finishedMs: 600000, inviteMs: 60000,
  pulseMs: 500, momentMs: 10000,
};
export const LIMITS = { tournaments: 12, createPerMin: 5, joinPerMin: 20, otherPer10s: 30, cheersPer10s: 4, invitesPending: 8,
                        maxBytes: { people: 8192, state: 6144, ceremony: 7168, pulse: 1228 } };
export const TOURNAMENT_PRIZES = { classCoins: 1, classXp: 10, finishCoins: 40, finishXp: 60, cupCoins: 40, minAnswered: 0.5, minAnswers: 6, minRounds: 2,
                                   minPeople: 4, minAccounts: 2, rivalAnswered: 0.5, finishPerDay: 3, cupPerDay: { friends: 1, class: 2 } };
export const TITLES_FALLBACK = { class: 'En clase', friends: 'Con amigos' };

/** Lo que enseña la pantalla: «unos N minutos». roundsLeague y roundsCup salen de plan(). */
const PER_ROUND = { 5: [2.5, 2.9, 3.05], 3: [1.75, 2.05, 2.2] };     // menos de 12 personas · menos de 24 · 24 o más
const CALM_CLASS = 1.45;                                              // en clase, con calma y panel táctil (§4.3)
export function minutesOf({ people, roundsLeague, roundsCup, questions, difficulty = 2, calm = false, short = false, friends = false }) {
  const size = people < 12 ? 0 : people < 24 ? 1 : 2;
  const round = PER_ROUND[questions][size] * (difficulty === 1 ? 1.19 : 1) * (!calm ? 1 : friends ? 1.03 : CALM_CLASS);
  return Math.round((roundsLeague + roundsCup - 1) * round + (short ? 2.9 : friends ? 3.2 : 4.4));
}
export function mergeConfig(kind, base, patch) {}                     // limpia y valida; lanza { field, message }
```

`PACES.sesion` enseña `minutesOf(primero) + 3 + minutesOf(segundo)`. En «Crear» aún no se sabe cuántos serán: se calcula con 25 en clase (o los alumnos de la clase elegida) y con 6 entre amigos, y se rehace en la espera con quienes hay.

`VIEWS_VERSION`: `'12'`, la misma que los Clásicos, con los que se publica. `TOURNAMENT_CLIENT` sube si cambia la forma de un mensaje.

## 8. Mensajes

JSON; `rid` opcional que vuelve en la respuesta; errores `{ t: 'error', code, message, re, rid, details }`. Conexión sin `?torneo=1`: `client_outdated`. `seq` crece con cada cambio: quien recibe uno menor lo tira. Los nombres viven en `C2S` y `S2C` de `online.js`.

### 8.1 Del cliente

| Mensaje | Quién y cuándo | Forma | Respuesta |
|---|---|---|---|
| `to_session` | cualquiera | `{}` | `to_session { on, canCreate, canClass, room: { code, kind, phase, role, here }\|null, invites }` |
| `to_create` | cuenta | `{ kind: 'class'\|'friends', config }` | `to_people` y `to_state` |
| `to_join` | cuenta o invitado | `{ code, name? }` | igual, y `room` si hay duelo |
| `to_resume` | con sitio; también «Seguir aquí» | `{}` | igual; la otra pantalla recibe `to_left { reason: 'replaced' }` |
| `to_leave` | con sitio | `{}` | `to_left` |
| `to_config` | quien manda, en `lobby` | `{ config: parche }` | `to_state` |
| `to_hello` | jugador, en `lobby` | `{ i: 0..5 }` | `to_ok` y `to_people` |
| `to_start` | quien manda, en `lobby` | `{}` | `to_state` |
| `to_pick` | jugador, en `pick` | `{ pack }` | `to_ok` |
| `to_ready` | jugador, corrigiendo en su duelo | `{ index }` | `to_ok`; al darlo todos, pasa |
| `to_extra` | sin duelo en marcha, una vez por pregunta | `{ id, answer }` | `to_extra { id, kind, correct, reveal, next: null\|{ id, kind, question, left } }` |
| `to_guess` | jugador, en `recap` | `{ shape }` | `to_ok` |
| `to_cheer` | en la grada, en `duels` | `{ duel: 'r2d3', i: 0..7 }` | `to_ok` |
| `to_fan` | quien no es finalista, en `fans` | `{ cup, who: 't7' }` | `to_ok` |
| `to_here` | jugador, con el primer toque en cada pregunta y con «¡Estoy aquí!» | `{}` | nada, o `to_state` si estaba en pausa |
| `to_host` | quien manda | `{ do: 'pause'\|'hush'\|'resume'\|'next'\|'shorter'\|'final'\|'end'\|'leg'\|'lock'\|'kick'\|'until'\|'fast', on?, who?, at? }` | `to_state` |
| `to_private` | quien manda, con amigos, en `lobby` con 2 o 3 | `{}` | `to_closed { reason: 'private', next: { code } }` a todos: una sala privada con los mismos planetas |
| `to_again` | quien manda, en `finished` | `{ pace?: 'corto'\|'normal' }` | `to_state` en `lobby`, mismo código y gente |
| `to_invite` · `to_invite_reply` | cuenta, solo con amigos y en `lobby` | `{ userId }` · `{ inviteId, accept }` | como `bd_invite` (TABLERO-ONLINE §4.4) |

- Con amigos, `to_host` solo admite `lock` y `kick` en la espera, y `end`.
- La respuesta del duelo y de la Gran Final va por el **`answer` de siempre**. `emote` vale solo con amigos (`room.config.emotes`), como en una sala privada. Los demás mensajes de sala sobre un duelo: `wrong_phase` (§5.2).

### 8.2 Del servidor

**`to_people`**: la gente, solo cuando cambia.
```js
{ t: 'to_people', seq, people: [{ id: 't4', name: 'Lucía', equipped: { avatar, frame, title, guide }, guest: false, here: true, hello: 2 }] }
```
Sin nivel, liga ni copas ganadas. Con amigos se añade `userId`.

**`to_state`**: `tour`, igual para todos; `you`, de cada cual. En cada cambio de fase o de duelo propio, al entrar y al volver.
```js
{ t: 'to_state', now, seq,
  tour: {
    code: 'KM7RT', kind: 'class', title: '4.º B', phase: 'duels', phaseStartedAt, phaseEndsAt: null, locked: false,
    leg: { n: 1, of: 1 }, minutes: 19,
    paused: null | { by: 'host' | 'hush' | 'restart', at },
    restart: null | { back: 18, expected: 25, resumesAt: null },
    host: { name, here } | null,                       // clase
    past: [{ shape, stage, colors, day }],              // clase, solo en lobby: los tres últimos cielos con este título
    ownLevel: false,                                    // true: cada cual a su nivel (§5.5)
    hostId: null | 't1',                               // con amigos
    config: { packs: [{ id, name, emoji }], difficulty: 2, pace: 'normal', rounds: null, questions: 5, calm, surprises, cheers, fans, crowd, slowMentions },
    plan: { duels: 3, cups: 2 },                       // rondas de clasificación y copas que va a haber, para «Cómo va»
    step: { kind: 'league' | 'cup' | 'final', n: 2, of: 3, name: null | 'cuartos' | 'semis' | 'final',
            special: null | 'dos-rumbos' | 'eclipse' | 'manos' | 'puente', draw: null | { cards: ['eclipse', 'manos', 'dos-rumbos'], pick: 1 } },
    sky: { lights: 98, points: [[12, 40], …] },          // points: los que ya se ven de «¿Qué será?», sin orden ni líneas
    duels: [{ id: 'r2d3', who: ['t4', 't9'], cup: null | 'luna', passes: 1, over: false, won: null, how: null }],   // won: ['t9'], solo en copas y acabado. how (final): { t4: 'comeback' | 'tie' | 'all-lights' | 'steady' }
    cups: null | [{ id: 'luna', who: ['t1', …], rounds: [{ name: 'semis', duels: [{ id, who, won: null | 't1' }] }], winner: null }],
    scene: null | { id: 'copa', i: 2, of: 6, page: 0 },
    ending: null | { crowdGoal: true, shape: 'ballena', stage: 2, lights: 402, colors: ['#…'], stars: [['t4'], ['t9', 't2'], []], cups: [{ cup, who, rivals: ['t9'] }], mentions: [{ who, id, arg: null | 100 | 'naturaleza' | 't9' }] },
  },
  you: {
    id: 't4', userId, role: 'player' | 'host',
    status: 'ready' | 'duel' | 'crowd' | 'late' | 'idle',      // idle: no contestaba; toca para volver
    duel: null | { id: 'r2d3', code: 'QF7KM', seats: { p1: 't4', p2: 't9' }, met: false },
    done: [{ id: 'r1d5', rivals: ['t9'], lights: 4, theirs: [3], won: true | false | null, tie: false, comeback: false, special: null, bridge: null | { planks: 7, goal: 6 } }],
    sky: 9, cup: null | 'luna', alive: true,
    pickFrom: null | [{ id, name, emoji, colors, style }], picked: null, rivalsPicked: null | ['t9'],       // en `pick`. rivalsPicked: quién ha elegido ya, nunca qué
    fan: null | { cup, who, right: null | true | false },
    extra: null | { id, kind: 'retry' | 'hunt', question, left: 2 },      // desquite o Cazaluces; sin solución
    guess: null | { options: ['ballena', 'seta', 'velero', 'gato'], picked: null | 'seta' },
    host: null | { needsHelp: ['t7'], endsAt, until: null | ms, suggest: null | 'shorter' | 'final', shorterEndsAt: null | ms, batches: 3, fill: null | 3, reportId: null },   // solo al profe
    prizes: null | { coins, xp, finish: true, reason: null | 'few-answers' | 'day-cap' | 'guest' | 'cut-short', cup: null | 'luna', cupPaid: true, cupReason: null | 'few-people' | 'day-cap',
                     stamp: { shape, stage, colors, lights, mention, seal, star: 4 }, home: { duels, lights, shape, learned, ask }, events, wallet },
  } }
```
`home` («Para contar en casa»): `learned` es la explicación de una que falló y acertó en el desquite, o de una acertada; `ask`, el enunciado de una que acertó.

**`room`** de un duelo: mismo nombre y mismas fases que la instantánea de siempre, pero **hecha por lista blanca** (`duel-view.js`, §8.4):
```js
{ t: 'room', room: { code, mode: 'duel', tournament: 'KM7RT', phase, phaseStartedAt, phaseEndsAt, phaseDurationMs, paused, pausedReason, pauseRemainingMs, restart, config: { seconds, emotes }, preload,
    round: { index, total, question, answeredIds, correctAnswer, texts, explanation, say },       // lo de la solución, solo al corregir
    players: [{ id, name, equipped, connected, answered }], results: [/* solo el tuyo */ { id, correct, answer }], duel },
  you: { id, answered, answer, near, deadline, ready: false } }
```
`room.duel`:
```js
duel: { id: 'r2d3', rule: 'league' | 'cup' | 'light' | 'final', special: null | …, passes: 1, questions: 5,     // questions: sin contar desempates
        lights: { p1: 2, p2: 3 }, marks: { p1: [1, 0, 1], p2: [1, 1, 1] },                                     // 1 = encendida
        ready: ['p2'],                                                                                          // quién ha dado a «¡Listo!»
        tie: null | { n: 1, who: ['p1', 'p2'] }, waiting: [], away: ['p2'],      // waiting: conectada, pero ya no se la espera («¿Sigues ahí?»); away: se ha caído o se ha ido
        owners: null | ['p1', 'p2', 'p1', 'p2', null],                                                          // Dos rumbos: de quién es cada pregunta
        bridge: null | { planks: 4, goal: 6 },
        finals: null | [{ cup: 'luna', who: ['p3', 'p8'] }], crowd: null | { lights: 36, bar: 0.8 },              // Gran Final; crowd, solo al corregir. bar: 0 a 1 respecto a la meta, tope 1; lights null con menos de 6
        won: null | ['p1'] }
```
En la Gran Final, `lights`, `marks` y `players` solo llevan a finalistas y a ti; `answeredIds`, también.

**`to_pulse`**, cada 500 ms como mucho y solo si algo cambia, a quien no está en un duelo: `{ t: 'to_pulse', seq, sky: 98, left: 7, live: [{ d: 'r2d3', n: 3, over: false }] }`. `n`, preguntas jugadas: **no viaja cuántas luces lleva un duelo**. Durante Eclipse, `sky` no se mueve hasta el final de cada duelo. Con 2 duelos o menos en marcha, `live` va vacío y la pizarra enseña el cielo.
**`to_moment`**, cartel para la pizarra y la grada, uno cada 10 s como mucho: `{ t, kind: 'last' | 'tie' | 'comeback' | 'all-lights' | 'bridge' | 'round-light', who: ['t4', 't9'], n: null | 100 }`. `last`, solo si va abierto. En Eclipse, ninguno hasta que acaba el duelo.
**`to_cheers`**, a los del duelo y solo al corregir: `{ t, items: [0, 0, 5], n: 3 }`. Sin nombres.
**`to_watch`**, la Gran Final para quien no contesta (la pizarra, la grada con el interruptor apagado y quien llegó durante la final): `{ t, room }`, la misma vista con `member: null`, sin `you`, y de las opciones solo el texto; la solución, solo al corregir.
**`answered`** en un duelo: `{ t, index, playerId }`, sin cuentas; en la Gran Final, solo cuando contesta un finalista. **`room_closed`** de un duelo lleva siempre motivo `duel_over`, también si le sustituye otra pestaña: nunca `room_left`.
**Al acabar**, `to_state` lleva además los premios de cada cual y, con 40 personas, pasa de los 6 KB (unos 9): se manda una vez.
**`ending`** se rellena por escenas: lo que aún no se ha enseñado va a `null` o `[]`. En la Gran Final, todos los de `tour.duels` llevan el id `gf`.
**`to_ok { rid }`** · **`to_left { code, reason: 'left' | 'replaced' | 'not_allowed' | 'mode_off' }`** · **`to_kicked { code }`** · **`to_closed { code, reason: 'idle' | 'host_left' | 'empty' | 'mode_off' | 'server_closing' | 'private' }`** · **`to_invite`, `to_invite_sent`, `to_invite_result`, `to_invite_closed`**, como los `bd_`.

Tamaños con 25 personas: `to_people` 4,1 KB, `to_state` 1,6, `to_pulse` 0,5 **[calculado sobre ejemplos]**. Con 40 en semifinales, `to_state` ocupa 5,6 KB **[medido sobre ejemplos]**. Un test vigila los topes de `LIMITS.maxBytes` con 40.

### 8.3 Qué recibe cada cual

| | En su duelo | Grada | Pizarra |
|---|---|---|---|
| `to_state`, `to_people` | sí | sí | sí, con `role: 'host'` |
| `room` | el suyo | la Gran Final | no |
| `to_pulse`, `to_moment` | no | sí | sí |
| `to_watch` | no | solo si no contesta | sí, en la Gran Final |
| Marcador de un duelo normal | el suyo | no | no: solo cuántas preguntas van |

### 8.4 Lo que no viaja, o no antes de tiempo

- La solución y la explicación, hasta corregir. Las preguntas que vienen, nunca.
- **Lista blanca, no lista de tachones**: la vista de un duelo se construye de cero, por persona, con los campos de §8.2 y ninguno más. Hoy la de siempre lleva `userId`, nivel, liga, puesto, puntos, la respuesta de cada cual y `distribution` **[medido]**: en la Gran Final serían 40 personas con quién ha fallado, a la vista en las herramientas del navegador. Hay que construirla sobre una copia: nunca se borra en el objeto de la sala.
- En Eclipse no viajan ni luces ni marcas de nadie más, ni momentos, ni el cielo se mueve hasta el final.
- Las parejas, hasta `vs`; la carta, hasta `draw`; la copa, hasta `cups`; la figura, las copas ganadas y las menciones, hasta su escena.
- **Nunca, a nadie, ni al profe en directo**: puntos internos, luces de un duelo que no es el tuyo (salvo las finales), quién ha fallado, puestos, totales por persona, qué copa junta a quienes van mejor, a quién ha elegido cada cual ni cuántas veces, quién anima.

### 8.5 Errores

De siempre: `room_not_found`, `room_full`, `room_locked`, `name_taken`, `already_in_room`, `wrong_phase`, `not_host`, `teacher_required`, `not_enough_players`, `rate_limited`, `client_outdated`, `mode_off`, `not_friends`, `friend_offline`, `friend_unavailable`. Con el modo apagado, crear da `locked` con `details.reason: 'mode_off'`, como en las demás salas. Nuevos: `bad_name` (un invitado con el nombre del profe o que empieza por «profe»: «Ese nombre es para el profe. Pon el tuyo.»), `not_enough_questions` y `tournaments_busy` («Ahora hay muchos torneos. Prueba en un rato»).

### 8.6 REST

| Ruta | Respuesta |
|---|---|
| `GET /api/tournaments/options?kind=` | `{ packs: [{ id, name, emoji, shorts: { 1: 200, … }, enough: { 1: true, … } }], difficulties, paces: [{ id, minutes }], limits }` |
| `GET /api/tournaments/mine?before=` | `{ cups: [{ cup, shape, stage, colors, title, day }], stamps: [{ shape, stage, colors, lights, mention, seal, star, cup, title, day }], next }`: las copas, todas con la primera página; las estampas, de 24 en 24. `mention`, ya en palabras y sin nombres |
| `GET /api/online/rooms/:code?juegos=1&tablero=1&torneo=1` | `{ room: { game: 'tournament', code, kind, title, hostName, players, maxPlayers, guestsAllowed, joinable, reason } }`. Sin `torneo=1`, `client_outdated` |
| `GET /api/profile/:username` | añade `tournamentCups: [{ cup, month }]`, 12 como mucho. **Sin clase ni día**: no salen del servidor |

## 9. Caídas, tardanzas y reinicios

| Qué pasa | Regla |
|---|---|
| **Se cae** | Su sitio en el torneo se queda **hasta el final**. El duelo le guarda la pregunta abierta 6 s y sigue. Quien juega con esa persona lee «Sigue tú» |
| **Vuelve en la misma pestaña, o recarga** | Sola, por su identidad, a la pregunta que toque |
| **Otro ordenador, con cuenta** | Sola **si nadie está conectado en ese sitio**. Si lo hay: «Ya estás jugando en otra pantalla» y botón «Seguir aquí» (`to_resume`); solo entonces la anterior dice «Está abierto en otro sitio». El juego abre conexión en todas sus páginas: sin esto, mirar la tienda en el móvil echaría a esa persona de su duelo, o al profe de su pizarra. Tras un reinicio, la reclama la pestaña que lo estaba enseñando |
| **Otro ordenador, invitado** | Código y **el mismo nombre**, si nadie lo está usando. Cambia la clave del sitio y la del duelo a la vez (`rekey`). Durante el margen de vuelta manda el testigo del navegador (`ownerKey` y `takeSeatBack` de `lib/hub.js`, que pasan a `seat()`): nadie se queda con un sitio por escribir antes su nombre |
| **Se apaga la tableta o se va el wifi, sin avisar** | A las conexiones con `?torneo=1` se les pregunta cada 5 s; a los 10 sin contestar se la da por ausente, sin cerrar el socket. Con el latido de hoy (30 s) se tardaría de 30 a 60 s en notarlo **[leído]** |
| **45 s fuera al hacer parejas** | No se la empareja. En cuanto esté, entra en la ronda siguiente. Si le tocaba copa, vale la repesca (§4.5). Con menos de 45 s, se la empareja |
| **Llega tarde, en clasificación** | Entra en la ronda siguiente. Lo no jugado vale la media (§4.4). Mientras, Cazaluces |
| **Llega tarde, con las copas en marcha** | Duelos de luces desde la ronda siguiente, y la grada en la final. No opta a copa. Durante la final, contesta con la grada desde la pregunta siguiente |
| **Con amigos** | Solo se entra en la espera; volver, siempre |
| **Se va o la sacan** | No se la vuelve a emparejar; su duelo acaba con las luces que tenía. Si la saca el profe, no vuelve con ese nombre ni esa cuenta |
| **Se cae el profe** | **El torneo sigue solo**; se para únicamente en la espera y en la ceremonia. Si en 3 min no ha vuelto, la ceremonia también sigue, se paga y se guarda el informe |
| **Se va quien lo creó, con amigos** | Pasa a mandar la persona que más tiempo lleva |
| **No queda nadie conectado** | A los 3 min se cierra y se paga lo jugado |

Si el módulo del navegador llega después de `to_people` (al recargar con la red lenta), el primer `to_state` no se pinta y se manda `to_resume`: sin la lista de la gente, todos los nombres saldrían «…».

Todas las vueltas acaban en una función, `seat(conn, persona)`: enlaza el sitio, enlaza el duelo si lo hay y manda `to_people`, `to_state` y `room`.

### 9.1 Actualizar el servidor en mitad de un torneo

1. **Al apagar**: el torneo guarda primero y el hub del Trivial después, **todo en `saved_rooms`**: una fila `kind = 'room'` con `mode: 'tournament'` en su estado, y una por duelo. Nadie cobra ni sale. Cuesta 27 ms con 12 duelos **[medido]**.
2. **Al arrancar** (`index.js`): `online.recover()` aparta las filas de torneo y, **después**, `tournaments.recover(filas)` busca cada duelo por su código **y mira su estado**: si falta, está cerrado o ya está en `finished`, lo cierra. Este último caso es real: si con el servidor parado se quita el juego en línea a los dos, el duelo vuelve acabado antes de que exista el torneo **[medido]**. Al revés los daría por perdidos. La fila se borra en la misma transacción, con `secure_delete`: hay nombres de niños.
3. **Un duelo que no se pudo recuperar** se cierra con las luces de la última corrección y las reglas de desempate que no necesitan pregunta. El torneo no se cae por un duelo. Un duelo sin torneo se cierra sin pagar y se anota.
4. **Seguir**: en clase, en pausa hasta que el profe dé a «Seguir»; la pizarra dice «Han vuelto 18 de 25». Con amigos, al volver todos o a los 30 s. Una sola orden reanuda todo.
5. Más de 15 min apagado, u otra versión de lo guardado (`SAVE_VERSION`): el torneo termina, paga lo jugado y guarda el informe.
6. Las pestañas reciben `server_restarting`, esperan y vuelven solas. **La sala del torneo carga todas sus piezas al entrar**, no a mitad, para no mezclar versiones.

### 9.2 Pestañas de la versión anterior

- El cliente nuevo se conecta con `?torneo=1` → `conn.tournament = 1`. Sin él, `client_outdated` y el aviso de recargar de siempre, al escribir el código, al invitar y al volver.
- `room` de un duelo no se manda nunca a una conexión sin `tournament`.
- Formatos: el nivel más bajo **de todo el torneo** al empezar cada ronda.
- Volver a la versión anterior del servidor: arranca, descarta el torneo a medias y sus duelos al arrancar (lo apunta en el registro como «sala no válida»), y vacía la tabla **[probado]**: no queda ningún nombre guardado. Ignora las tablas nuevas, el interruptor y el modo que no conoce: perfil, estadísticas, logros, tienda, colección y Panel se abren igual, también con un marco y un título de torneo puestos (sale el de siempre). El informe de un torneo se abre como el de una clase, con «undefined s por pregunta» y «0 puntos de media». Al volver a la versión nueva está todo **[probado]**.

## 10. Datos

### 10.1 Migración `560_tournaments.js`

Si el 560 está cogido al unir, el siguiente libre: no depende de ninguna.
```sql
CREATE TABLE IF NOT EXISTS tournaments (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('class','friends')),
  host_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT '',            -- «4.º B»; se vacía al borrar la cuenta del profe
  pack_ids TEXT NOT NULL, difficulty TEXT NOT NULL, pace TEXT NOT NULL,
  players INTEGER NOT NULL, lights INTEGER NOT NULL,
  shape TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 1, colors TEXT NOT NULL,   -- la estampa se dibuja con esto; ninguna imagen
  started_at INTEGER NOT NULL, finished_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tournaments_host ON tournaments (host_user_id, finished_at DESC);

CREATE TABLE IF NOT EXISTS tournament_players (          -- la vitrina: solo cuentas, nunca invitados
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cup TEXT,                                              -- la copa ganada, o NULL. Llegar a la final sin ganar no se apunta
  mention TEXT NOT NULL,                                 -- id, o id:dato si el dato no es una persona («luz:100»). «puente», «igualado» y «duelo», sin nombre
  seal INTEGER NOT NULL DEFAULT 0, star INTEGER NOT NULL DEFAULT 0,        -- qué punto del dibujo es suyo
  duels INTEGER NOT NULL, lights INTEGER NOT NULL,
  paid INTEGER NOT NULL DEFAULT 0,                       -- 0 nada · 1 terminar · 2 terminar y copa: topes del día
  finished_at INTEGER NOT NULL,
  PRIMARY KEY (tournament_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_tournament_players_user ON tournament_players (user_id, finished_at DESC);

```
El torneo en marcha **no tiene tabla propia**: va en `saved_rooms` (§9.1), que ya se vacía al arrancar y ya está fuera de las copias de seguridad.

### 10.2 Historial, estadísticas e informe

- Un torneo es **una** partida: `activity.recordGame({ mode: 'tournament', online: true, weeklyPoints: 0, won: ganó copa que vale, place: null, players, … })`. Cada respuesta, por `recordAnswer` con ese mismo modo: repaso, misiones y planetas siguen contando.
- Nada va a `online_matches` (serían 60 filas por torneo).
- `TOURNAMENT_MODE` entra en `services/stats.js`, `adultos/info.js`, `adultos/admin.js` (`MODE_NAMES`) y los textos de `mode` del historial.
- **Informe del profe**: uno por torneo (dos en Sesión). `buildReport` pasa a aceptar este objeto; el de una clase normal no cambia:
```js
{ kind: 'tournament', title, startedAt, finishedAt, packs, difficulty, pace,
  players: [{ name, guest, userId, place: null, correct: 21, answered: 25, lights: 27, blank: 0, duels: 6 }],      // por orden alfabético
  entries: [{ key, q, options, order, votes: [n, n, n, n], blank, correct, answered }] }                           // una por pregunta, sumadas todas las salas
```
  Los votos se devuelven a su orden con `questions.originalAnswer(key.order, answer, q)` (tres argumentos) antes de sumar. En el CSV, un torneo cambia «Puesto» y «Puntos» por «Aciertos» y «Luces», y deja vacío «Tiempo medio». El detalle admite `place: null`. `summary.lights` son las del cielo, las mismas que dice la ceremonia (duelos, grada y Cazaluces). **Ni puestos ni puntos**: los del motor llevan rapidez, que aquí no cuenta. Solo lo ve el profe.

### 10.3 Privacidad y borrado

| | |
|---|---|
| Invitados | en memoria, en `saved_rooms` con el servidor apagado y en el informe del profe, que puede borrarlo. Ninguna fila en la vitrina |
| Resultado | sin nombres ni datos de otras personas |
| Título de la clase y día | solo los ve su dueño. A los demás, copa y mes; **lo quita el servidor**, no la pantalla |
| Borrar cuenta | `tournaments.forgetUser` en `accountData.js`: sale de su sitio y queda como «Jugador eliminado»; sus filas se van en cascada |
| Borrar cuenta de profe | antes, `UPDATE tournaments SET title = '' WHERE host_user_id = ?`; su torneo en marcha se cierra y paga |
| Exportar | las dos tablas salen por sus claves hacia `users` |
| Copias de seguridad | `tournaments` y `tournament_players`, sí; `saved_rooms`, nunca, como hoy |

## 11. Premios, logros y vitrina

### 11.1 Premios

Se pagan **una vez, al entrar en `ceremony`**, cada persona en su propia transacción (el fallo de una no deja a las demás sin cobrar) y se enseñan al acabar. `rewards.grant(…, { reason: 'online_tournament', gameCoins: true })`: cuentan para el tope diario de monedas. La clave `(tournament_id, user_id)` impide cobrar dos veces.

| | Con amigos | En clase |
|---|---|---|
| Cada acierto, también en la grada | `coinsPerCorrect` y `xpPerCorrect` × dificultad | 1 moneda y 10 XP |
| **Terminar** | 40 monedas y 60 XP, 3 veces al día | igual, 3 veces al día |
| **Ganar una copa**, la que sea | 40 monedas más, 1 vez al día | 40 más, 2 veces al día |
| Desquites, ánimos, sello, llegar a la final, meta de la grada | nada | nada |

- Sin trofeos de liga, sin puntos semanales, sin bonus de partida perfecta. Lo calcula `prizes.js` con los aciertos; lo que lleve sumado el motor se ignora.
- **Terminar paga** si hay **2 rondas cerradas o más** (cuenta la final) y contestó al menos 6 preguntas y la mitad de las que le tocaron. Si se corta antes («Acabar ya» en la primera ronda), se pagan los aciertos y nada más. Cazaluces y desquites no cuentan ni como contestadas.
- **La copa vale** (se guarda, paga y cuenta para logros) si al menos 4 personas cumplen lo anterior, **aunque luego se fueran**, y alguien rival en la final contestó la mitad. Con amigos, las 4 con cuenta. En clase, para que pague y sume en logros, 2 con cuenta; guardarse, se guarda siempre. Si no vale, se celebra igual. Que alguien se vaya enfadado no le quita la copa a nadie.
- **Pasado el tope del día, la copa se guarda**, pero no paga ni suma en el logro.
- Por minuto **[calculado]**: con amigos, 7 monedas (9 con copa); en clase, 3 (5). Partida rápida, 17. Nadie juega torneos para hacerse rico.
- Invitados: ven sus luces, su mención y su copa; «Con una cuenta, la estampa se queda en tu vitrina».

### 11.2 Logros

Categoría `online`, en `server/data/achievements.js`. Contadores `torneo:*`; suman solo en torneos que pagan por terminar, salvo el de la grada.

| `id` | Nombre | Se consigue | Niveles | Con el primer nivel |
|---|---|---|---|---|
| `torneo-1` | De torneo | terminar un torneo | 1 | |
| `torneo-dias` | Alma de torneo | terminar un torneo en N días distintos, seguidos o no | 5 · 15 · 40 | título «Alma de torneo» |
| `torneo-duelos` | A duelo limpio | jugar N duelos, se ganen o no | 30 · 100 · 300 | marco `cuerda`, «Cuerda de luz» (raro) |
| `torneo-cielos` | Pintacielos | N cielos a todo color, entre todos | 10 · 30 · 60 | marco `cielo-luces`, «Cielo de luces» (épico) |
| `torneo-remontada` | ¡Remontada! | N remontadas | 1 · 5 · 20 | |
| `torneo-no-me-rindo` | Nunca me rindo | ganar un duelo después de dos seguidos sin ganar | 1 | título «Nunca me rindo» |
| `torneo-grada` | La voz de la grada | acertar N preguntas de la Gran Final desde la grada | 25 · 75 · 200 | título «La voz de la grada» |
| `torneo-copa` | Con la copa en alto | ganar N copas que valen | 1 · 3 · 10 | marco `copa-luz`, «Copa de luz» (legendario) |

Monedas de cada nivel, como los logros de su altura. **Solo uno de ocho pide ganar el torneo.** Los marcos piden tres `style` nuevos en `FRAMES` y su dibujo en `art/avatars.js` (`cord`, `sky`, `cup`; dibujados en `art/marcos-torneo.js`). Los premios de catálogo se dan con el primer nivel, como hoy.
**Misiones**: ninguna nueva. Terminar un torneo cuenta como partida para las que ya hay y para Suspiro en su temporada.

### 11.3 La estampa y la vitrina

- **Estampa**: la figura, los colores de los planetas jugados (hasta 3), el `stage`, las luces entre todos, la mención propia, **tu estrella brillando en el dibujo**, la fecha y, si acertó el pronóstico, el sello «Buen ojo». Se dibuja con código.
- **«Mi vitrina»**, en el perfil: copas arriba, estampas debajo, lo último primero. **Sin huecos, sin «12 de 50», sin nada que falte.** Vacía, una frase.
- **La de otra persona**: solo sus copas, con el mes.
- Las tres copas valen lo mismo y no hay premio por juntar las tres.

## 12. Pantallas

Rutas: `#/torneo` (crear con amigos) · `#/torneo/:code` (la sala) · `#/clase/torneo/:code` (la pizarra) · en `#/clase`, pestaña «Torneo». Entrar, por la casilla de siempre: `#/unirse`.

Las maquetas (`torneo/maquetas`, con sus capturas en `torneo/capturas`) son **el modelo de composición, tamaños y tono**. Sus dibujos se pasan casi tal cual; **su CSS se reescribe limpio**.

### 12.1 Reglas de todas

1. **Tú eres siempre el lado azul**, a la izquierda; el rival, naranja; el tercero, lima. Con nombre y avatar: nunca depende solo del color.
2. **Un fallo es una luz sin encender**: ni cruz, ni rojo, ni sonido de error. La última luz es más grande y lleva «×2». La de la pregunta en curso es un aro que late, **sin relleno**: llena parecería ganada.
3. **La cuerda de luz** tiene tope: la estrella nunca llega al borde.
4. Las tres copas, mismo tamaño, pie y altura: Cometa turquesa, Estrella coral, Luna violeta. Nunca oro, plata y bronce.
5. Los nombres se encogen hasta que caben (`encogeNombre`); mínimo en pizarra, 24 px.
6. **Respuestas propias**: en las de cuatro opciones, cada pantalla las pinta en un orden suyo (semilla: persona y pregunta). El color, la forma, la letra y la tecla van con **el sitio**; lo que se manda es el índice de siempre. Verdadero y falso no se mueven. Solo cambia el cliente, y vale en todos los duelos y en la Gran Final.
7. Móvil desde 360×640 **sin desplazar**, menos «crear en clase», la vitrina y lo que se ponga con letra grande. Botones de 44 px o más.

### 12.2 Quien juega

| Pantalla | Qué lleva |
|---|---|
| **Crear** | Planetas, dificultad y rato en minutos. En clase, «Tenemos hasta las…». **En Fácil, «Con calma» a la vista**, fuera de «Más opciones», que va cerrado. Botón «¡Crear torneo!» |
| **Espera** | Tu avatar grande y 6 saludos. Con amigos, código, invitar y quiénes están; «Con 2 más ya se puede empezar». Si al minuto siguen siendo 2 o 3, además: «¿Sois 3? Jugad ya en una sala privada». Nunca nivel ni liga |
| **Cómo va** | Tres dibujos con una frase. En clase manda la pizarra, que lo lee en voz alta |
| **«VS»** | Dos mitades iguales (o tres) con avatar, marco, título, guía y saludo. Nunca nivel, liga ni copas. Si es de tres, cuántos ganan, también con ronda sorpresa (segunda línea de su tarjeta); en Puente no, que no gana nadie |
| **El duelo** | `views/sala/juego.js` con `env.duel`: arriba el marcador (110 px: nombres, luces, cuerda y reloj); debajo, la pregunta de siempre. Quita su cuenta atrás, su clasificación y su final. **Sin `env.duel`, ni un píxel distinto** |
| Última | Baja la luz del fondo, franja dorada «Vale doble», y 2 s de suspense antes de enseñar la corrección |
| **Corrección** | Tu acierto o la explicación, y «¡Listo!». Al tocarlo, «Esperando a {Rival}». Lo que contestó el rival no se enseña: solo si se le ha encendido la luz |
| **Desempate** | Cartel de 3 s «¡Empate!» con los dos avatares; luego la pregunta con el fondo dorado y, en vez de cuerda, «Quien acierte». Quien no está en el empate: «Contesta por el cielo» |
| **Dos rumbos, elegir** | Tres planetas grandes y un reloj de 8 s; al tocar uno se marca y se puede cambiar. Debajo, el rival «eligiendo…» o «ya está» (`you.rivalsPicked`), sin decir cuál. En el duelo, cada pregunta lleva la chapa de su planeta y de quién es |
| **Eclipse** | La luna tapa el lado del rival y la cuerda. Al final, luces de una en una, primero las suyas y luego las tuyas |
| **Puente** | En vez de cuerda, un puente entre dos planetas con `goal` huecos que se rellenan de tablas. Los avatares, en la misma orilla. Pasan juntos al llegar; las tablas de más, estrellas |
| **Resultado** | 5 s: título, tus luces y tu guía. Después, la grada |
| **La grada** | Arriba, tu camino por el torneo. En medio, primero «La que se te resistió» si la hay; después **Cazaluces**, hasta 3 por rato y sin reloj; y siempre a mano, ánimos: eliges duelo (también los acabados) y luego dibujo o frase. Al llegar el «VS» se corta lo que haya, sin perder nada. Abajo, «Quedan 7 duelos»; con 2 o menos, «Ya casi estamos». **No se dice el próximo rival**: se descubre en el «VS» |
| **¿Qué será?** | Los puntos que ya se ven y cuatro dibujos para elegir |
| **Tu copa** | La copa grande, su nombre y «Todo el mundo empieza de cero» |
| **«¿Con quién vas?»** | Por cada copa, sus finalistas. Se elige una persona en total |
| **Gran Final, finalista** | Como el duelo, con su copa en el marcador |
| **Gran Final, grada** | En lugar del marcador, tira «La grada» con la barra de luces de todos y el dibujo de la cuerda de cada copa, sin nombres pequeños. Debajo, la pregunta, igual que en un duelo |
| **Ceremonia** | Mira a la pizarra, con tu copa o tu mención. Con amigos, la ceremonia entera aquí |
| **Lo que te llevas** | Tu estampa con tu estrella, premios, «Para contar en casa» y, quien manda, «Otro torneo» y «Uno corto» |
| **Se corta la conexión** | Sobre la pantalla: «Volviendo a tu duelo…» |
| **Al volver** | Banda de 3 s: «¡Aquí estabas! Seguimos por la pregunta 3» |
| **¿Sigues ahí?** | Botón grande «¡Estoy aquí!» |
| **Llegas tarde** | Tu avatar, «Entras en la próxima ronda» y, mientras, Cazaluces y ánimos |
| **En otra pantalla** | «Ya estás jugando en otra pantalla» y «Seguir aquí» |
| **Pausa · Silencio** | «Pausa» o el guía con el dedo en la boca y la luz baja |
| **Con amigos, arriba** | Tira de pizarra: ronda, luces del cielo y duelos que quedan |

### 12.3 La pizarra

1 rem = 20 px a 1920×1080; todo se escala con `min(100vh/54, 100vw/96)`. Composición igual a 1366×768.

| Pantalla | Qué lleva |
|---|---|
| **Espera** | Código (88 px), dirección y QR a un lado; cada persona que entra enciende una luz. 25 en 5×5; de 26 a 36, 6×6; hasta 40, 8×5. Abajo, «Vuestros cielos»: los tres últimos |
| **Cómo va** | Los tres pasos; se leen en voz alta uno a uno. «Otra vez» y «¡Allá vamos!» |
| **Sorteo** | Tantas cartas como sorpresas posibles; se mezclan y una se gira. Puente fijo: sale sin cartas. **La regla se lee en voz alta** y sale con su dibujo en movimiento |
| **Ronda** | Un planeta por duelo que se llena con **las preguntas jugadas**, sin número: no dice cuántas luces ni cuántos fallos. Las luces vuelan sin dueño al contador de la clase. Hasta 12, 4×3; hasta 20, 5×4. Carteles de momentos. **Con 2 duelos o menos en marcha pasa sola al cielo**, también en las copas y con 4 o 5 personas, sin decir quién falta. En Eclipse, planetas tapados |
| **Entre rondas** | Las luces suben al cielo. «Ya sois 98 luces. ¿Qué será?» |
| **Reparto** | Bajan las copas a la vez y los avatares vuelan a la suya, de seis en seis y al azar |
| **Cuadro** | Una banda por copa. Quien pasa lleva una estrella y el color de su copa; quien no, conserva letra y brillo. Se ve cuando han acabado todos los cruces de la ronda: hasta entonces, todos salen iguales. **Con más de 27 personas, una copa cada vez, 12 s**, con las otras en chapas arriba |
| **Gran Final** | Pregunta en grande (64 px), respuestas (48) y **sin color, forma ni letra**, y una tira por copa con su cuerda y sus bolitas, sin números. Al corregir, la buena se enciende, manda la explicación y sale «La grada enciende 36 luces». Con una sola copa, «final sola»: los avatares a los lados |
| **Ceremonia** | §6.2. Copas: quien gana sube con su guía, con su rival al lado. Momentos: de tres en tres en el centro, en orden al azar, y cada avatar vuelve a su estrella; con «Deprisa», 4×3 tarjetas por página |
| **Foto final** | El cielo con todos los avatares debajo y el título de la clase, 10 s sin botones encima. No se guarda ninguna imagen |
| **Final** | Lo mismo con «Otro torneo» y «Terminar», y la frase «El informe está en «Mis informes»». **Sin botón que lo abra**: el informe dice quién puede necesitar ayuda, y esta pantalla la ve toda la clase |
| **Pausa, silencio, vuelta** | A pantalla completa. «Han vuelto 18 de 25» |

**La barra del profe** va abajo y se esconde a los 4 s sin mover el ratón, aunque el ratón se haya quedado encima; con el teclado, a los 8. Solo se queda si tiene un cuadro abierto. **Nunca tapa un botón grande**: «Cómo va», la pausa y el silencio le guardan su sitio debajo (`--barra`, su alto). Se maneja con teclado: Pausa · Silencio · Siguiente · Una ronda menos · Ir ya a la Gran Final · Entrada abierta o cerrada · Sonido · Leer otra vez · Quiénes están (sacar a alguien) · Acabar. Arriba, «Acaba sobre las 11:52 · Tenéis hasta las 12:00». Si preguntan qué copa es mejor, hay una respuesta corta preparada. «Puede que Lucía necesite ayuda» sale ahí, como un punto con número, **nunca en grande**: la pizarra la ve toda la clase, así que el nombre solo aparece al abrirlo.

### 12.4 Dibujos

Pasan de las maquetas: tres copas y emblemas, las cuatro rondas, seis figuras (ballena, cohete, velero, gato, seta, corona) y la estampa con tu estrella. **Se han dibujado**: dragón, tortuga, búho, pulpo, jirafa, tetera, los tres marcos, el planeta tapado (`planetaTapadoEl`) y Lumi pidiendo silencio (`silencioEl`), estos dos en `art/torneo/rondas.js`. Una figura son de 14 a 26 puntos y su línea en una caja de 100×70; tiene que reconocerse sin leer el nombre, y sin líneas no se tiene que adivinar hasta la mitad de los puntos.
Los puntos van en `shared/torneo/figuras.js` y el dibujo en `art/torneo/cielo.js`. **Se sortea y se ofrece en «¿Qué será?» solo entre `DRAWN_SHAPES`**, las que ya están en los dos sitios; `SHAPES` es la lista completa.

## 13. Textos

Español de España, corto, sin dar por hecho niño o niña. `{…}` lo rellena el juego; los números, con su palabra bien puesta («1 luz», «4 luces»). Viven en los archivos de cada pantalla; saludos, ánimos y menciones, en `online.js`.

### 13.1 Entrar y crear

| Dónde | Texto |
|---|---|
| Tarjeta en Online | **Torneo** — Duelos a la vez, copas y una gran final. Con 4 a 16 amigos. |
| Tarjeta en Modo clase | **Torneo de clase** — Duelos, copas y una gran final. Juega toda la clase hasta el final. |
| Crear, rato | **Corto** · unos {n} minutos — **Normal** · unos {n} minutos — **Sesión** · dos torneos seguidos, unos {n} minutos |
| Más opciones | Rondas de clasificación: las que quepan · 1 · 2 · 3 · 4 — Preguntas por duelo: 3 · 5. «Con calma» va fuera, siempre a la vista: «Unos 30 segundos por pregunta, en vez de 20.» |
| Crear, hora | Tenemos hasta las {hora} · Sin hora |
| No cabe | En ese rato no cabe un torneo. Hacen falta unos {n} minutos. |
| Se ajusta | Para acabar a las {hora}: {2} rondas y copas. |
| Crear, nota | El tiempo cuenta desde que empezáis, sin lo que se tarda en entrar. |
| Interruptores | Rondas sorpresa · Ánimos de la grada · «¿Con quién vas?» · La grada contesta en la final |
| Botón | ¡Crear torneo! |
| Sala, alumno | **¡Has encendido tu luz!** Elige tu saludo. |
| Saludos | ¡Hola! · ¡A por ello! · ¡Suerte! · ¡Que gane el mejor duelo! · ¡Vengo con ganas! · ¡Nos divertimos! |
| Sala, sin cuenta | Juegas sin cuenta: hoy saldrás en la pizarra, pero la estampa no se guarda. |
| Pizarra, sala | **Enciende tu luz** — Entra en {dirección} y escribe {código}. |
| Faltan jugadores | Con {n} más ya se puede empezar. |
| Dos o tres, al minuto | ¿Sois {n}? Podéis jugar ya en una sala privada. — **Jugar ya** |
| Cursos distintos | Cada cual juega a su nivel. |
| Pizarra, cielos | Vuestros cielos |
| En otra pantalla | Ya estás jugando en otra pantalla. — **Seguir aquí** |
| Llega tarde, 1.ª a 3.ª ronda | ¡Llegas a tiempo! Entras en la próxima ronda. |
| Llega tarde, en las copas | Las copas ya han empezado. Juegas por el cielo: cada acierto enciende dos luces. |
| Descansa en el Panel | Los torneos con amigos están descansando. |
| Panel del profe | **Torneo con amigos** — Encendido: duelos y copas entre 4 y 16 amigos, con código. Apagado: nadie puede crear torneos. El torneo de clase sigue igual. |
| Faltan preguntas, al crearlo | Para un torneo hacen falta unas 35 preguntas de elegir o de verdadero y falso, y aquí hay 20. Añade otro planeta. (`shortsWarning`, en `shared/torneo/reglas.js`; con menos de las que pide el grupo más pequeño no deja crearlo) |
| Faltan preguntas, en la espera | Con estos planetas no hay bastantes preguntas de elegir o de verdadero y falso. Añade otro. («¡Que empiece!», apagado) |
| Torneo a medias, en otra pantalla | ¡Tu torneo sigue en marcha! Tu sitio está guardado. — **Volver** · Ahora no |
| Botón de empezar | ¡Que empiece! |

### 13.2 Cómo va (tres dibujos)

1. **Duelos.** {Cinco} preguntas. Cada acierto, una luz. La última vale doble.
2. **Copas.** Después de {n} duelos, cada cual va a una copa. Todo el mundo empieza de cero.
3. **Gran Final.** {Tres} copas y un cielo que encendéis entre todos.

### 13.3 El duelo

| Momento | Texto |
|---|---|
| «VS» | **{Tú}** y **{Rival}** — Ronda {n} |
| Repetís rival | ¡Ya os conocéis! Otro duelo, desde cero. |
| Duelo de tres | **¡Duelo de tres!** Ganan los dos que más luces enciendan. |
| Duelo de tres en una copa | **¡Duelo de tres!** Aquí solo pasa uno. |
| Duelo de luces | **Duelo de luces.** Cada acierto enciende dos en el cielo. |
| El rival contesta | {Rival} ya está. Tú, a tu ritmo. · en su avatar, chapa «¡Ya!» |
| Aciertas | +1 luz (en la última, ¡+2 luces!) |
| Aciertas muy deprisa | +1 luz. ¡Lo has visto en un momento! |
| Fallas | {explicación} |
| Corrección | **¡Listo!** → Esperando a {Rival} |
| Empate exacto | ¡Clavados! Decide la moneda. |
| Antes de la última, igualados | **Última pregunta.** Vale doble. ¡Todo por decidir! |
| Antes de la última, por detrás | **Última pregunta.** Vale doble. ¡Aún se puede! |
| Antes de la última, por delante | **Última pregunta.** Vale doble. |
| Antes de la última, ya decidido | **Última pregunta.** Dos luces para vuestro cielo. |
| Desempate | **¡Empate!** Una más. Si acertáis los dos, gana quien haya contestado antes. |
| Ganas | **¡Duelo ganado!** {tus luces} a {las suyas}. Si las suyas son 0, solo las tuyas |
| Ganas en el desempate | **¡Por los pelos!** Duelo ganado en el desempate. |
| Ganas tras dos o más sin ganar | **¡No te has rendido!** Duelo ganado. |
| Ganas en uno de tres | **¡Duelo ganado!** Ganáis {rival} y tú. |
| Ganas remontando | **¡Remontada!** Ibas por detrás y lo has ganado en la última. |
| No ganas | **¡Buen duelo!** Has encendido {n} luces. |
| No ganas por una | **¡Por una luz!** Qué duelo más bueno. |
| No ganas y no aciertas ninguna | **¡Buen duelo!** Te llevas algo nuevo: {explicación corta} |
| El rival se cae | {Rival} se ha quedado sin conexión. Sigue tú: cada acierto cuenta. |
| Vuelves | ¡Aquí estabas! Seguimos por la pregunta {n}. |
| No contestas | **¿Sigues ahí?** Toca y seguimos. |
| Nadie a quien esperar | (nada: la pregunta se cierra sola) |

Nunca salen «perdido», «derrota», «eliminado», «último» ni un 0 en grande.

### 13.4 Rondas sorpresa

| Ronda | Al salir | Regla en pantalla | Al acabar |
|---|---|---|---|
| Dos rumbos | ¡Dos rumbos! | Cada cual elige un planeta. La última, sorpresa. | {Tu planeta}: {n} de 2. {El suyo}: {n} de 2. |
| Eclipse | ¡Eclipse! | No se ve cómo va hasta el final. | Vuelve la luz… |
| Manos a la obra | ¡Manos a la obra! | Hoy se une, se ordena, se paga… Sin prisa. | ¡Qué buenas manos! |
| Puente | ¡Puente! | Jugáis juntos. Con {meta} luces entre todos, cruzáis. | ¡Habéis cruzado! / (falta 1) Os ha faltado una tabla. ¡Casi! / (faltan más) Buen trozo de puente. ¡Buen equipo! / (ni una tabla) ¡Qué puente más difícil! Otro día lo cruzáis. |

«Se paga» solo se dice si en el torneo hay preguntas de monedas.

### 13.5 La grada y el cielo

| Momento | Texto |
|---|---|
| Esperas | **La grada** — Quedan {n} duelos. Con 2 o menos: Ya casi estamos. |
| Cazaluces | **Cazaluces.** Sin reloj. Cada acierto, una luz. |
| Aciertas · fallas | ¡Cazada! · Casi. {explicación} |
| Se corta | ¡Te toca duelo! |
| ¿Qué será? | **¿Qué será?** Puedes cambiar cuando quieras. |
| Lo adivinas, en la ceremonia | ¡Lo has visto! |
| Desquite | **La que se te resistió.** ¿Otra vez? |
| La aciertas | ¡Ahora sí! Una luz más para el cielo. |
| La vuelves a fallar (sale la explicación) | Ya la conoces un poco más. |
| Frases de ánimo | ¡Vamos! · ¡Qué duelo! · ¡Ánimo a los dos! · ¡Bien jugado! |
| Lo que llega al duelo | La grada os anima 🎉 |
| Entre rondas, pizarra | Ya sois {n} luces. ¿Qué será? Con una sola: Ya hay 1 luz. |
| Entre rondas, tú | Has encendido {n} en esta ronda. |
| Carteles de la pizarra | ¡{A} y {B}, todo a la última! · ¡Desempate entre {A} y {B}! · ¡Menuda remontada, {A}! · ¡{A}, todas las luces! · ¡{A} y {B} han cruzado el puente! · ¡{A} ha encendido la luz {100}! |
| Dibujos de ánimo | 👍 🎉 💪 ❤️ |

### 13.6 Las copas y la Gran Final

| Momento | Texto |
|---|---|
| Pizarra | **¡A las copas!** Todo el mundo empieza de cero. |
| Tú | **Juegas la Copa {Cometa}.** Todo el mundo empieza de cero. |
| Si preguntan, en Ayuda | ¿Qué copa es mejor? Ninguna: el nombre se sortea y las tres valen lo mismo. Os juntamos por cómo han ido los duelos, para que estén igualados. |
| Pasas | **¡A semifinales!** / **¡Estás en la final!** |
| Repesca | **¡Vuelves a la copa!** Hacía falta gente y te toca. |
| Ya eres finalista y faltan rondas | **¡Ya estás en la final!** Mientras, un duelo de luces. |
| No pasas | **¡Buen duelo!** Ahora juegas por el cielo: cada acierto enciende **dos** luces. |
| Pronóstico | **¿Con quién vas?** Solo lo sabes tú. |
| Aciertas | **¡Buen ojo!** Un sello para tu estampa. |
| No aciertas | ¡Qué final! |
| Gran Final, pizarra | **La Gran Final.** {Tres} copas, {cinco} preguntas. |
| Gran Final, grada | Tú también contestas. En silencio: ¡que no se oiga! |
| La grada, corrección | La grada enciende {n} luces. |
| Final, cómo llega | {Nombre} llega de remontada · llega tras un desempate · llega con todas las luces · llega paso a paso |
| La grada llega a su meta | ¡Menuda grada! Fuegos artificiales para todos. |
| Finalista | Respira. Es una pregunta como las demás. |
| Ganas la final | **¡La Copa {Luna} es tuya!** |
| No ganas la final | **¡Qué final!** Has jugado por la copa. |
| Pizarra, al ganar | **Copa {Luna}: {Nombre}.** ¡Y qué final con {Rival}! |

### 13.7 Ceremonia, premios y casa

| Momento | Texto |
|---|---|
| Las copas | **¡Las {tres} copas ya tienen nombre!** Con una: **¡La copa ya tiene nombre!** |
| Cielo | **Habéis dibujado {una ballena}.** {n} luces entre todos. |
| A todo color | ¡Y a todo color! |
| Estrella fugaz | ¡Una estrella fugaz! Pide un deseo. |
| Menciones, pizarra | **Vuestros momentos** |
| Tu estampa | **Tu estampa de hoy.** La que brilla es la tuya. |
| Vitrina, tuya | **Mi vitrina** — Copa Luna · {4.º B} · 9 de enero / Estampa «La ballena» · 9 de enero. La clase es el título que el profe haya puesto; sin título, «En clase»; con amigos, «Con amigos» |
| Vitrina, lo que ven los demás | Copa Luna · enero |
| Vitrina vacía | Aquí irán tus copas y tus estampas. Termina un torneo y tendrás la primera. |
| Premios | {n} monedas y {n} de experiencia por terminar el torneo. |
| Tope de hoy | Hoy ya has cobrado tus torneos. ¡Seguid jugando por gusto! |
| Segunda copa del día | Esta copa va a tu vitrina. Las monedas de copa de hoy ya las tienes. |
| Invitado | Con una cuenta, tu estampa se queda guardada. |
| Has jugado poco | Los premios de terminar son para quien contesta la mitad o más. ¡En el próximo! |
| Se cortó muy pronto | Hoy ha sido cortito: cobras lo que has acertado. |
| Torneo muy pequeño | Para guardar una copa hacen falta cuatro personas jugando de verdad. |
| Para contar en casa | Hoy he jugado {n} duelos y he encendido {n} luces. Entre todos hemos dibujado {una ballena}. He aprendido esto: {explicación}. |
| Pregunta para la cena | ¿Lo sabéis vosotros? {pregunta que acertó} |
| Dos torneos seguidos | ¡Vaya tarde de duelos! ¿Estiramos un poco? |
| Se corta por el timbre | **¡Directos a la Gran Final!** |
| Una ronda menos | Quitamos una ronda. Acabaríais sobre las {hora}. |
| Vais justos, en la barra | Para acabar a tiempo, ve ya a la Gran Final. |
| Barra, si preguntan por las copas | «Ninguna es mejor: el nombre se sortea.» |
| Sesión, entre los dos | **¡A por el segundo!** Otras parejas, otro cielo. |
| Tras el reinicio | **¡Ya estamos de vuelta!** Han vuelto {n} de {m}. |
| Silencio | **Silencio en la nave.** Seguimos en un momento. |

### 13.8 Los guías

Cuatro momentos nuevos en `public/js/art/guias/frases/`: `duel` (en el «VS»), `lost` (un duelo sin ganar), `rally` (dos o más seguidos) y `crowd` (en la grada). Al ganar, `win` y `streak`; al acabar, `end`. Hasta 40 letras, sin números, reglas ni promesas. Las de Lumi van donde hoy están las suyas (`CHEERS`).

| Guía | `duel` | `lost` | `rally` | `crowd` |
|---|---|---|---|---|
| Lumi | ¡Duelo de los buenos! · ¡Vais a brillar! · ¿Preparo las luces? | ¡Qué bien has jugado! · Ha sido un duelo precioso. · ¡Choca esa antena! | Sigo contigo. Vamos paso a paso. · Cada duelo es una hoja en blanco. · Me encanta que sigas. | ¡Qué nervios! ¡Y no juego yo! · Aplaudo con las dos antenas. · ¡Vamos, vamos! |
| Cometa | Miau. Me he despertado para esto. · Bigotes en posición. · Duelo a la vista. ¡Adiós, siesta! | Miau. Aterrizaje con estilo. · Yo pierdo hasta con un ovillo. · Nos estiramos y a otra cosa. | Los gatos lo intentamos otra vez. · Yo me caigo y me lamo la pata. · Me acurruco a tu lado y seguimos. | Buen sitio. ¿Hay palomitas? · No bostezo. Es emoción. · Lo veo con los dos ojos abiertos. |
| Tuerca | ¡Bip! Motores a punto. · Reviso los cables. ¡Listos! · Engranajes, en marcha. | Bip. Buen trabajo de equipo. · Una pieza más para tu invento. · Se ajusta un poco y a seguir. | Los inventos salen a la de muchas. · Bip. Aquí tienes mi llave. · Aflojo los tornillos. Respira. | ¡Bip, bip! ¡Qué chispazos! · Grabo este duelo en mi memoria. · Mis pinzas también aplauden. |
| Tinta | ¡Que empiece el capítulo! · Ocho lápices contigo. · Página nueva, duelo nuevo. | Buen capítulo. Lo guardo. · Me ha gustado cómo lo escribes. · Cambio de lápiz y seguimos. | Los mejores cuentos se complican. · Te dibujo un paraguas. Seguimos. · Aún quedan páginas. | Lo estoy dibujando todo. · ¡Me tiemblan los lápices! · Aplaudo por cuatro. |
| Olmo | Uh, uh. Gafas limpias. · Con calma se vuela mejor. · Buen rival, buena rama. | Has pensado bien. Eso queda. · Uh. Hoy sabemos algo más. · Buen vuelo. Descansa las alas. | Los árboles crecen despacio. · Yo tardé en aprender a volar. · Aquí sigo, en tu misma rama. | Desde esta rama se ve genial. · Uh… ¡Qué buena pregunta! · Shhh. Están pensando. |
| Brasa | ¡Vamos a echar chispas! · ¡Alas listas! ¡Morro caliente! · ¡Achís! Uy, qué nervios. | ¡Qué duelo tan calentito! · ¡Me ha encantado verte jugar! · Sacudimos las alas. ¡Ya está! | Una chispa pequeña también brilla. · Te doy calorcito y seguimos. · ¡Yo también vuelo a trompicones! | ¡Animo con todo mi fuego! · ¡Uy, uy, uy! ¡Qué emoción! · ¡Cuidado, que aplaudo con chispas! |
| Suspiro | Si vas tú, yo no tiemblo. · Farolillo arriba. ¡A jugar! · ¿Duelo? Uy… ¡Venga, vamos! | Un duelo no muerde. Lo he mirado. · Un suspiro y como si nada. · Has sido muy valiente. | Dame la mano. Seguimos despacito. · Seguir también es ser valiente. · Yo te alumbro este trozo. | Miro entre los dedos… ¡Hala! · Aplaudo, pero no se oye. · ¡Qué suspiro más largo! |

## 14. Accesibilidad

- **Teclado**: todo se puede hacer sin ratón. En el duelo, las teclas de siempre (1 a 4, A a D; unir, ordenar, mapa, reloj y monedas con las suyas). Dos rumbos: 1 a 3. Grada: tabulador por duelos, luego por ánimos. Pizarra: `Espacio` pausa, `→` siguiente, `S` silencio, `L` leer otra vez, `Escape` cierra la barra. Nada pide pulsar deprisa.
- **Foco**: al cambiar de fase va al título de la pantalla; al llegar una pregunta, al enunciado; nunca se pierde en un botón que ya no está. Mientras se escribe, ningún aviso roba el foco.
- **Lector**: una sola zona viva y educada por pantalla. Dice, por este orden: con quién juegas y cuántos ganan; la pregunta; «Has acertado. Llevas 3 luces, Marta lleva 2»; el resultado. No lee pulsos, ánimos, momentos ni el reloj, salvo «Quedan 5 segundos». En Eclipse: «Lo de Marta está tapado». El Puente: «Lleváis 4 tablas de 6». Cuerda, planetas y cielo son imágenes con su frase; las cartas, texto.
- **Letra grande**: a 360×640 el duelo, «VS» y unir caben; el resto se desplaza en vertical, nunca en horizontal, y el botón principal queda a la vista. En el duelo se quita antes la guía que encoger el texto.
- **Menos movimiento** (`reducedMotion()`): todo aparece ya puesto; ni cartas que se mezclan, ni avatares que vuelan, ni confeti, ni luz que late. **Los tiempos no cambian**, para no descuadrar la sala.
- **Contraste**: luz encendida y apagada se distinguen por forma (llena con brillo, o solo borde). Alto contraste quita degradados de fondo tras los textos.
- **Lectura lenta**: el tiempo no puntúa, en Fácil hay 25 s, «Con calma» lo alarga la mitad, la corrección no pasa hasta «¡Listo!» (con tope) y a quien toca la pantalla se le espera siempre. La voz que lee los enunciados sigue funcionando en el duelo, con el volumen del aparato.
- **Fotosensibles**: nada parpadea más de dos veces por segundo, tampoco los fuegos.
- Sonido: en clase, los aparatos empiezan en silencio y suena la pizarra. Todo sonido tiene su señal en pantalla.

## 15. En el aula

- **La pizarra es la conexión de quien lo lanza**; si se abre en otro ordenador, la anterior dice «Está abierto en otro sitio».
- **Invitados**: nombre con el filtro de siempre, sin repetir. Dos nombres que se leen igual cuentan como el mismo (sin mirar mayúsculas, tildes, espacios, signos ni 0 por O), y no valen el del profe ni los que empiezan por «profe». Quien vuelve con su nombre exacto recupera su sitio; si otra persona lo ha cogido mientras tanto, se lo dice: «Alguien ha entrado con tu nombre y tiene tu sitio. Avisa a tu profe o entra con otro nombre.» Juegan todo, salen en la pizarra y en el informe; no guardan estampa ni copa. Si alguien que juega como invitado entra con su cuenta a mitad, es otra plaza: se le avisa antes de cambiar.
- **Una tableta que se apaga**: §9. Con cuenta, basta entrar en otra. Sin cuenta, código y el mismo nombre. El duelo deja de esperar a los 16 s como mucho (10 en notarlo y 6 de margen) y el rival no pierde nada.
- **Dos niños en una tableta**: como hoy; un nombre para los dos.
- **Silencio en la nave**: pausa para todos, luz baja y un guía con el dedo en la boca. Sin contador ni reproche.
- **Soplar**: cada pantalla tiene las respuestas en otro sitio y de otro color, hay hasta tres tandas de preguntas por ronda, cambia el orden de un duelo a otro y la pizarra no da pistas de color. «¡La azul!» no le sirve a nadie. Decir la respuesta en voz alta sigue sirviendo: eso es del profe.
- **Ayuda**: quien no contesta nada en un duelo sale en la barra del profe, no en grande.
- **La hora**: «Tenemos hasta las…» (§6.1). El profe no tiene que echar cuentas con 25 niños delante.
- **Suena el timbre**: «Ir ya a la Gran Final» (unos 4 min, ceremonia corta) o «Acabar ya» (1 min). Siempre hay cielo y se cobra.
- **Proyector malo o sin sonido**: nada depende del sonido ni de distinguir dos colores.

## 16. Seguridad y límites

- **El servidor decide todo**: parejas, luces, tiempos, sorteos. El cliente solo manda la respuesta y sus toques.
- Clase: `assertTeacher` al crear, empezar, mandar y repetir. Con amigos: cuenta y «online» permitido por los adultos; si se apaga a mitad, sale. Control de adultos, igual que en las salas.
- **Interruptor `tournament`** en `CONTROL.switchableModes`: apagado, no se crean ni se repiten torneos con amigos; los que esperan se cierran (`mode_off`); los empezados terminan. La tarjeta no sale. Planetas, dificultades y sonidos apagados: se quitan de los que esperan; los empezados siguen.
- Sin chat: saludos, ánimos y emojis salen de listas cerradas y viajan por número. El título del torneo pasa el filtro de palabras, solo lo escribe un profe y mide 24 letras.
- Los nombres se pintan como texto, nunca como HTML.
- Límites en `LIMITS`; códigos que no existen, el contador compartido `rt-join-miss` (60 por minuto e IP). Un mensaje con forma rara se rechaza y no toca el estado.
- `to_extra` solo acepta la pregunta que el servidor ofreció, una vez, y 3 de Cazaluces por rato. `to_ready` y `to_guess`, una por fase y persona (cambiar de dibujo, 10 veces). `to_fan` no admite cambiar tras cerrar la fase. `to_pick`, solo de `pickFrom`.
- **Carga [medido, motor actual]**: 12 duelos a la vez, 0,8 % de un núcleo y 123-152 MB; 60 duelos a diez veces su velocidad, 11,6 % y 159 MB; 52 KB por persona y duelo. Sin medir: con los ganchos, con mensajes `to_` y en la máquina de producción.

## 17. Pruebas exigidas

Ninguna parte se entrega sin las suyas en verde, y **toda la batería de siempre también**.

**Reglas** (`tests/unit/torneo-reglas.test.js`), de 4 a 40 personas, con semilla y también con caídas, tardanzas y abandonos:
1. Cada persona presente está en un solo grupo, de 2 o de 3. Un duelo de tres como mucho por ronda de clasificación.
2. Sin bajas, todas juegan los mismos duelos; nadie repite rival en tres rondas de clasificación desde 6 personas (0 de 1000 torneos por tamaño en la referencia).
3. Cada copa con alguien acaba con un nombre y solo uno; nadie está en dos copas.
4. Desempates: todos los casos de 2 y 3 personas, con 1 y 2 plazas, 0 a 3 aciertos. Remontadas. Metas del Puente de la tabla.
5. Las menciones son verdad, una por persona y **0 textos repetidos con 4, 12, 25 y 40 personas, en Normal y en Corto**; `sumado`, solo a quien llegó tarde. Misma semilla, mismo torneo.
6. `minutesOf` a menos de 1,5 min de la tabla de §4.3 en Media.
7. Con hora de acabar, el plan elegido cabe; quien llega tarde no añade cuartos. Quien falta no sube ni baja por faltar.

**Contrato** (`tests/unit/torneo-contrato.test.js`, paso 0): constantes, tipos `to_` sin repetir, ejemplos con los campos de §8, rutas, topes de tamaño con 40 personas, frases de 40 letras como mucho, y que en los textos no salgan las palabras prohibidas de §3.

**Motor** (`tests/integration/torneo-duelo.test.js`): 25 personas en 12 duelos a la vez; desempate; rival caído y **socket mudo** (no `close()`); `waits` con y sin toques; nadie a quien esperar; «¡Listo!» de uno y de todos, y antes de 3 s; una pregunta por persona, con reinicio en medio; Eclipse sin fuga; la tabla de mensajes rechazados (§5.2); cola de Batalla rápida viva y recuperada; planeta de profe, dificultad apagada y larga (§5.4); 40 en la Gran Final; una sala normal, una clase y una batalla **iguales que antes**.

**Torneo entero** (`tests/integration/torneo-*.test.js`, con `setTimings({ scale })`): clase de 25 con 5 invitados; amigos de 5; 4, 11, 12, 24 y 40 personas; Corto y Sesión; caída y vuelta en **cada** fase, por los tres caminos; llegar tarde; profe que se va; «Siguiente», «Una ronda menos», «Ir ya», «Acabar ya»; quedarse en 3 y en 0.
**Volver**: recarga, corte y reinicio a mitad de pregunta, sin pantalla en blanco; dos pestañas, con y sin «Seguir aquí»; dos invitados con el mismo nombre.
**Reinicio en cada fase**, también con cuentas borradas o sin juego en línea entre parar y arrancar, también con un duelo que no se recupera y con el orden de `recover` cambiado (tiene que fallar el test, no el torneo).
**Fugas** (`assertNoLeaks` ampliado): lee todo lo que recibe cada conexión en un torneo de 25 y falla con cualquier campo que no esté en §8.2.
**Robot** (`tests/torneo-robot.js`, paso 0): juega torneos de 4 a 40 personas con cortes, pausas y reinicios al azar y con semilla, y mira siempre lo mismo: nadie en dos sitios, nadie presente sin duelo, nadie cobra dos veces, ninguna fase parada, ningún campo prohibido. Las cinco partes lo usan desde el primer día.
**Premios**: «Acabar ya» en la presentación y tras una pregunta; copa con alguien que se fue; cobrar una sola vez, topes del día, copa que no vale, invitado, borrar cuenta de alumno y de profe, exportar, copia de seguridad sin nombres, CSV del informe.

**Pantallas**, en navegador, con ojo humano en las capturas: 360×640, 390×844, 768×1024, 1366×768 y 1920×1080; letra grande, alto contraste y menos movimiento; nombres de 16 letras con «_» y sin él; solo teclado; sin errores en consola ni textos cortados; `views/sala/juego.js` sin `env.duel`, igual píxel a píxel.
**Reloj y monedas** (`tests/integration/torneo-hacer.test.js`): dentro de un duelo, a 360×640 y con los dedos; en la Gran Final no salen.
**Al unir**: un torneo de 25 en navegadores con pizarra y otro de 5 con amigos, a tiempo real; actualización a mitad; red lenta; `carga.mjs` con torneos; y arrancar la versión publicada con una base que tenga un torneo guardado.

## 18. Reparto

### 18.1 Paso 0 · una persona, antes que nadie

`shared/torneo/online.js` y `version.js` · `public/dev/torneo-ejemplos.js` (`EXAMPLES`: una instantánea de cada fase para quien juega, grada y pizarra, cada ronda sorpresa, pausa, vuelta y un `result` para los premios; `C2S_EXAMPLES`) · migración 560 · ganchos (§5.2) · `shared-seats.js` · archivos vacíos con sus `export` · dibujos y `piezas.js` de las maquetas en su sitio, funcionando · **`ui/torneo/escenas.js` funcionando con esos dibujos**, en tamaño móvil y pizarra · `tests/torneo-kit.js` y `tests/torneo-robot.js` · test de contrato · **todos los toques en archivos comunes**:

`gateway.js` (capacidad y pregunta cada 5 s) · `lib/matchmaking.js` · `lib/restart.js` · `server/index.js` (`recover` y `serving`, detrás de los demás) · `lib/hub.js`, `board-lib/hub.js`, `crosswords-lib/hub.js` · `services/{images,sounds,accountData,stats}.js` · `services/classReports.js` (admite el objeto de §10.2) · `routes/online.js` · `shared/constants.js` y `shared/version.js` · `core/{routes,ws}.js` · `online/{room-client,room-path,global}.js` (`busyPlaying`) · `views/{unirse,online,panel-profe,ayuda}.js` · `views/adultos/{info,admin,control}.js`.
También hicieron falta: `lib/{config,engine,results,timings,views}.js` y `realtime/online.js` (§5.2) · `board-lib/restart.js` (un código de torneo también está cogido) · `views/clase/informe.js` y `clase.css` (informe del torneo) · `online.css` (la tarjeta) · `views/{cola,sala}.js` (llevan a la sala del torneo).

Desde ahí **nadie más toca un archivo compartido**; si hace falta, lo pide a quien coordina. Se revisa aparte: el motor es el del Modo clase de todos los días.

### 18.2 Cinco partes a la vez

Los planes, las maquetas, las capturas y el simulador (`plan/`, `maquetas/`, `capturas/`, `pruebas/`) están en `/tmp/claude-0/s/056496056383/scratchpad/torneo/`, fuera del repositorio. Son material de apoyo: si dicen otra cosa, vale este documento.

| Parte | Archivos suyos | Cómo avanza sola |
|---|---|---|
| **A. Reglas y duelos** | `shared/torneo/reglas.js` · `tournament-lib/{duels,duel-view,questions,extras}.js` · sus tests | Funciones puras. Parte de `pruebas/contrato/reglas-ref.mjs`, `pruebas/cierre/menciones.mjs`, `pruebas/reglas/{copas,emparejar}.mjs` y `tecnica/copia/tests/unit/zz-duelo*.test.js` del plan. `duels.js` se prueba con `openDuel` y un torneo de mentira |
| **B. El torneo** | `tournament.js` · `tournament-lib/{hub,flow,views,moments,invites,restart}.js` · sus tests | Hasta que esté A, parejas por orden de llegada. Compara cada mensaje con los ejemplos |
| **C. Quien juega** | `views/torneo.js` · `torneo-sala.js` · `torneo-sala/*` · `tournament-client.js` · `tournament-global.js` · `ui/torneo/piezas.js` · `env.duel` y respuestas en orden propio en `views/sala/juego.js` · `torneo.css` y `torneo-piezas.css` · `dev/torneo.html` | Con los ejemplos, un cliente de mentira y las escenas del paso 0 |
| **D. Pizarra y profe** | `clase/torneo-pizarra.js` (no `views/torneo-pizarra.js`, que es solo la puerta) · `clase/torneo/*` · pestaña en `clase/panel.js` · **`ui/torneo/escenas.js`** (C la usa, no la toca) · `art/torneo/*` y `shared/torneo/figuras.js` (figuras y dibujos que faltan, siempre en los dos a la vez) · `torneo-pizarra.css` · `dev/torneo-pizarra.html` | Un guion de torneo entero, acelerado, con ejemplos |
| **E. Premios y recuerdo** | `tournament-lib/{prizes,report}.js` · `services/tournaments.js` (`ctx.services.tournamentRecords`) · `routes/tournaments.js` · `server/data/achievements.js` · `shared/catalog.js` y marcos en `art/avatars.js` · vitrina en el perfil · frases de los guías · sus tests | `createTestContext()` con `EXAMPLES.result` |

### 18.3 Lo que se pasan

```js
// A → B · reglas.js (puro; r = azar con semilla)
plan({ people, pace, difficulty, rounds, questions, calm, leg, msLeft }) → { roundsLeague, roundsCup, cups, questions, fits }
drawSpecial(r, { round, rounds, used, questions, packs, longs }) → null | id
pairUp(r, ids, score, history, { sizes }) → [[id, id], …]            newHistory() · addToHistory(history, grupo)
scoreOf(persona, grupo) → número                                         orderOf(r, personas) → [id, …]   // interno: no sale nunca
makeCups(r, ids) → [{ id: 'luna', who, alive }]
cupRound(r, { cups, left, here, order, score, history }) → { duels: [{ who, cup, passes }], crowd: [id], cups }
advance(cups, resultados) → cups
duelRank({ people: [{ id, marks, ms, out }], questions, passes, ties: [{ id: { ok, ms } }] }) → { order, won, needsTie: null | [id], comeback: [id] }
bridgeGoal(people, questions)   skyOf({ lights, possible }) → stage   mentionsFor(r, resumen) → Map(id → mención)

// A → B · duels.js
openRound(tour, { duels, special, questions }) → void                 openFinal(tour, { finals, crowd, questions }) → void
closeDuel(tour, duelId)  closeAll(tour)  pauseAll(tour)  resumeAll(tour)  rebind(tour, person, conn)  rekey(tour, person, key, conn)
readyIn(tour, person, index)  touch(tour, person)  joinFinal(tour, person)  viewOf(room, member) → snapshot   // duel-view.js
nextExtra(tour, person) → null | { id, kind, question, left }   answerExtra(tour, person, id, answer) → { correct, reveal }
onScored(tour, duelId, { n, lit: [id] })   onOver(tour, duelId, { marks, won, tie, comeback, bridge, answers, eventRewards })  // los pone B

// D → C · escenas.js (cada una devuelve { el, stop }; size: 'movil' | 'pizarra')
telon({ size, fireworks })   cielo({ size, shape, stage, colors, stars, people, mine, points, lights, still })   sorteo({ size, cards, pick, pay })   // still: ya dibujado y sin texto
regla({ size, special, goal, pay })   copa({ size, cup, who, rivals })   momento({ size, items })   // items: 1, 3, 6 o 12

// B → E · una vez, al entrar en la ceremonia
settle({ tournament: { kind, title, hostId, packs, difficulty, pace, lights, shape, stage, colors, startedAt, finishedAt },
         people: [{ id, userId, name, isGuest, here, lights, duels, answers: [{ correct, difficulty, crowd }], asked, answered, cup, rivalAnswered,
                    comebacks, notGivingUp, mention, seal, star, rounds, blank, home, eventRewards }],
         entries: [{ key, q, options, order, votes, blank, correct, answered }] }) → Map(id → prizes)       // la forma de you.prizes
```

### 18.4 Orden

1. Se unen antes la rama de reloj y monedas y, si está lista, la de juegos clásicos: comparten `sala/juego.js`, los hubs, `VIEWS_VERSION` y los números de migración.
2. Paso 0, con su revisión. **No se lanza nada más hasta que estén los siete ganchos probados, la vista por lista blanca y `room-client.js`.**
3. A, B, C, D y E a la vez.
4. Una persona une y pasa la prueba completa; otra, que no haya construido nada, juega un torneo entero y busca fallos.
5. Capturas al dueño. **Nada se publica sin su permiso.**
6. Al acabar: `docs/{API,SPEC,CLIENT,CONTROL,AULA}.md` al día y este documento corregido con lo que haya cambiado.

Si hubiera que recortar: primero «¿Qué será?», luego Sesión, luego Dos rumbos, luego Manos a la obra. Nunca volver tras una caída, el reinicio, la grada en la final ni la ceremonia.

## 19. Donde los planes no coincidían

| Tema | Se queda | Por qué |
|---|---|---|
| Cuartos | desde 24 personas (28 en Corto), no siempre | con menos, alguien repite rival o sobra una ronda; y así cabe en el rato |
| Ritmos | Corto, Normal y Sesión; sin «A lo grande» | para 45 minutos, dos torneos dan el doble de copas y nadie queda fuera de juego media hora |
| Corto | 3 preguntas y unos 9 minutos, no 5 y 13 | si no, casi no se distingue de Normal |
| Corto con 28 o más | 2 rondas y cuartos, unos 12 minutos | con una sola ronda, 3 a 5 personas acaban sin ganar nada; así, 1 o 2 |
| Final a la vez o una a una | a la vez; una a una, segunda versión | dos minutos y medio jugando todos, frente a seis mirando |
| Quien no llega a la final | la grada, en equipo; no un duelo de luces más | la última emoción de la clase es común y no una pérdida más |
| Meta del Puente | la mitad de las luces, no 5 aciertos | la última sigue siendo doble y hay una sola cuenta que explicar |
| Cuándo sale Puente | siempre la última, con dos rondas o más | es lo que más baja quien acaba sin ganar nada |
| Llegar con las copas en marcha | duelos de luces, no a la grada | nadie mira pudiendo jugar |
| Quien se queda sin pareja | de tercera en un duelo; sin «contra tu mejor marca» | una pantalla menos para algo que casi no pasa |
| Metas del cielo | siempre dibujo; color al 60 %; estrella al 78 % | con 40, 55 y 70 saldría todo casi siempre: no habría sorpresa |
| «Nunca pierde quien ha acertado más» | la frase se prohíbe | tras un desempate puede pasar |
| Desempate en un trío | contestan todos; cuenta para quienes empatan | nadie mira y no hace falta otra sala |
| Desquite y próximo rival en el mismo hueco | solo desquite | el rival no se sabe hasta hacer parejas, y descubrirlo en el «VS» gusta más |
| Copa de más con amigos | se guarda, pero no paga | quitar una copa ganada duele; guardarla no regala nada |
| Bonus de partida perfecta | no | son 30 preguntas y premiaría siempre a las mismas personas |
| Nombre de las copas | sorteado | para que ninguna sea «la mala» |
| Cada cual a su nivel | primera versión, solo con amigos de ciclos distintos | con las mismas, el pequeño no gana nunca 6 de cada 10 torneos; el dueño puede decir que no con una constante |

## 20. Dudas y riesgos

**Para el dueño** (se construye con lo propuesto si no dice otra cosa):
1. **Hermanos y amigos de cursos distintos, cada cual a su nivel** (§5.5). Cambia «las mismas para los dos», solo en ese caso. Propuesta: sí.
2. **La última ronda antes de las copas se juega juntos** (Puente). Propuesta: sí.
3. **Una copa con 4 a 7 personas, dos con 8 a 11, tres desde 12**, y el nombre se sortea. Propuesta: sí; con menos gente, una copa tendría dos personas.

Decidido aquí, por si quiere cambiarlo: el interruptor del Panel solo apaga el torneo con amigos.

**Riesgos**: los minutos dependen de niños que nadie ha medido (por eso la hora de acabar y «Una ronda menos») · en 3 de cada 10 torneos de 25, alguien acaba sin ganar ningún duelo ni cruzar ningún puente; en Corto, en 6 de cada 10; en 1.º y 2.º, en 4 · en 1.º uno de cada diez espera más de un minuto entre duelos, con Cazaluces por medio · con 5 personas se repite rival a la fuerza · los ganchos tocan el motor de la clase, y una pregunta por persona es el cambio más hondo · dos relojes, el del torneo y el del duelo: toda pausa pasa por una función · el cuadro está al límite de lo legible con 27 · decir la respuesta en voz alta sigue siendo posible · es una primera versión grande.

**Para probar con una clase antes de publicar**: cronometrar la entrada con código · cuánto esperan y cuántos levantan la vista · si se sopla en la final · qué se dice al salir los momentos · si preguntan qué copa es mejor · si en 1.º y 2.º se entienden la cuerda, Eclipse y Puente · la cara de quien no gana los tres primeros · si piden otro · y al día siguiente, «¿qué os llevasteis?».

## 21. Qué cambió tras la crítica

Dos revisiones, 31 hallazgos. **Comprobados todos**: ejecutando, simulando o leyendo el código. Se aceptan 27 enteros y 4 en parte.

| Hallazgo aceptado en parte | Qué se hace | Por qué no entero |
|---|---|---|
| Copa solo con dos cuentas y una rival con cuenta | con amigos, 4 cuentas; en clase, 2 cuentas para cobrar, pero **guardarse, siempre** | en una clase con casi todos como invitados, quien sí tiene cuenta perdería su copa por algo ajeno. En clase la lanza un profe, no un niño con tres pestañas |
| Si el dueño no quiere niveles distintos, bajar al curso más bajo y dos Puentes | no | simulado: con el curso más bajo, 1.º sigue ganando el 17 % de sus duelos. No sirve |
| Mención «Acertó en {planeta}» y similares, repartidas primero a quien tiene menos | sí, pero con emparejamiento y nombres | solo con el orden, con 40 personas faltan textos distintos: se añaden «Buen duelo con…», sin repetir |
| Quien no contesta: esperar siempre que esté conectado | se le espera si toca la pantalla | una tableta abandonada y encendida pararía a su rival 25 s por pregunta |

Cambios de reglas que han hecho repetir los simuladores (`pruebas/cierre/`): segundos por dificultad, «¡Listo!», Cazaluces, Puente siempre al final, seguir con tres, media en lo no jugado, segunda parte corta, ceremonia de tres en tres, menciones y niveles. Sin crítica por medio: la estrella fugaz pasa del 75 al 78 %, porque con Cazaluces salía en 6 de cada 10 torneos.

## 22. Qué cambió al construirlo

Lo que afecta a un mensaje, a un dato o a una pantalla ya está corregido en su sitio. Aquí, el resto.

| Dónde | Cómo quedó | Por qué |
|---|---|---|
| `you.rivalsPicked` y los colores en `pickFrom` | dos campos nuevos, solo en `pick` | §12.2 pedía «eligiendo…» o «ya está» y no había forma de saberlo; y quien juega sin cuenta no puede pedir los dibujos de los planetas |
| `tour.config.slowMentions` | campo nuevo | «Cambiar el torneo», en la espera, también enseña «Momentos despacio» |
| La lista de empatados y todas las de un duelo | por orden de asiento | en el orden en que iban, decían quién llevaba ventaja |
| Crear: icono de la pestaña y de las tarjetas | una bandera | «trofeo» es palabra de las ligas, también como dibujo |
| Un fallo al unir, ordenar, reloj o monedas | un hueco apagado en lugar de la cruz de siempre, solo en el duelo | §12.1, punto 2 |
| Con 0 luces | no se escribe el número en ningún sitio; el lector de pantalla sí lo dice | un 0 en grande no se enseña |
| Nombre de 16 letras muy anchas (todo emes) | en la pizarra baja hasta unos 16 px; en el móvil puede acabar en «…» | cortarlo o salirse era peor |
| Quien juega una sola ronda | cobra sus aciertos, no lo de terminar | es lo de §11.1: 2 rondas y 6 respuestas |
| Un torneo en el que nadie contesta | no se guarda; quien no contesta nada no tiene estampa | nada que recordar |
| `settle` | recibe además `tournament.code`, y el mapa que devuelve lleva `reportId` | el informe guarda el código de la sala |
| Un duelo que no se puede abrir | se cierra sin jugarse y los demás siguen | el torneo no se cae por un duelo |
| Quien se queda sin pareja entre el «VS» y el duelo | pasa a otro duelo de tres; en una copa, pasa de ronda | nadie juega con una silla vacía |
| Una corrección que no cabe en un móvil bajo | se recoge sola: sin guía ni fichas y con las respuestas bajas; si ni así, se quedan la buena y la tuya | jugando de verdad salían explicaciones largas que obligaban a desplazar |
| Unir y ordenar con cinco tarjetas | si no caben, sin pista y con «Salir» en la fila de «Comprobar» | la quinta quedaba debajo del botón |
| «¡Listo!» en la última y en los desempates | no se enseña | el servidor no lo tenía en cuenta (§4.1, punto 8) y parecía roto |
| Emoticonos en el duelo con amigos | en la fila de «Salir», y su ventana se abre hacia arriba | ocupaban una fila más y, a lo ancho, pisaban «Comprobar» |
| El orden de los duelos y quién sale a la izquierda | al azar (§4.4) | salían de mejor a peor: quien iba última estaba en el último recuadro 8 de cada 10 veces |
| `tour.plan` | campo nuevo: rondas y copas que va a haber | el móvil dibujaba siempre tres copas, y al quitar una ronda «Cómo va» no cambiaba |
| La barra del profe | con sitio propio, y se esconde aunque el ratón siga encima | tapaba «¡Allá vamos!» y «Seguir», y los nombres de la pizarra |
| El informe, al acabar | sin botón en la pantalla final | abría «Quién puede necesitar ayuda» delante de toda la clase |
| Quien se va en el «VS» y vuelve antes de que acabe | recupera su duelo | el rival jugaba contra una silla vacía |
| Puente sin ninguna tabla | frase propia, sin confeti ni sonido de victoria | «¡Lo has clavado!» sonaba a burla |
| En el Puente, unir y ordenar en un móvil bajo | la cabecera se recoge, con el puente pequeño | la quinta tarjeta quedaba debajo del botón |
| La grada en una tableta de pie o en un portátil bajo, si la pregunta de Cazaluces lleva dibujo | «Tu camino» espera a la siguiente | los botones de animar quedaban fuera de la pantalla |
| Las hojas de estilo | siempre piezas y escenas y, detrás, la de la pantalla (`torneo.css` o `torneo-pizarra.css`); de esas dos solo vale la de donde se está (`soloHoja`) | al revés, los avatares que vuelan en «Vuestros momentos» empujaban la pizarra entera; y las dos comparten nombres de clase |
| `#/perfil?ver=vitrina` | espera a que la pantalla haya entrado para bajar | con la red rápida se quedaba arriba |
| Dos rumbos, si los dos eligen el mismo planeta | «Letralia: 3 de 4.», una sola vez | salía la misma frase repetida |

**Sin hacer a propósito**: las listas de la segunda versión (§2.2).

## 23. Lo medido

Con el torneo entero, a tiempo real y en el ordenador de trabajo (4 núcleos, compartidos con otras pruebas), no en la máquina de producción. Los robots tardan y aciertan como supone el simulador de las reglas; **no son niños de verdad**.

| Qué | Resultado |
|---|---|
| Clase de 25, Normal, anunciada en 20 minutos | **20,8 minutos**, y **20,7** repetida al cerrar: cuatro navegadores (uno con la red mala: medio segundo de retraso y 40 kB/s), la pizarra y 21 conexiones, con una pausa, un silencio, un corte de 15 s, una tableta apagada 40 s y una actualización del servidor en la ronda 2. Vuelven 25 de 25 |
| La misma clase, si todos contestan muy deprisa | 10,9 minutos |
| Amigos, 5 (dos de 1.º, uno de 3.º y dos de 6.º, cada cual a su nivel), anunciado en 13 minutos | **13,9 minutos**, también con actualización a mitad |
| Memoria del servidor (tope, 512 MB) | un torneo de 25 y una clase normal de 25: **167 MB** como mucho. Tres torneos y la clase: **159 MB**. En reposo, 141 MB |
| Procesador | 1 % de un núcleo de media con tres torneos y la clase; 4 % en el peor medio minuto |
| De contestar a que el servidor lo apunta | la mitad, en menos de 1 ms; 99 de cada 100, en menos de 33 ms con tres torneos. La clase de al lado: 1 y 19 ms |
| Lo que recibe cada persona | clase, unos 700 kB y 540 mensajes; amigos, unos 260 kB y 310 mensajes. El mensaje más grande, 7,7 kB (el final, con los premios) |
| Actualización del servidor con 25 dentro | cierra en 0,5 s y arranca en 0,8 s; con la máquina muy cargada, hasta 6 s |
| Robot | 1000 semillas de 1000, la mitad de ellas con lo del cierre: 600 de clase y 400 de amigos, de 4 a 40 personas, en Normal, Corto y Sesión, con ninguno, uno o dos reinicios |
| Versión publicada con una base que tenía torneos acabados y uno a medias | arranca, descarta el de a medias, y todas las pantallas y rutas de siempre responden. Al volver a la nueva, los acabados siguen ahí |
