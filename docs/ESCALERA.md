# Escalera estelar (modo nuevo)

Contrato del modo. Lo que aquí pone «decisión del dueño» no se cambia sin preguntarle. El resto lo concreta el diseño (§4) y
se mantiene al día al cerrar.

## 1. Qué ha pedido el dueño

Modos que usen **las mismas preguntas** que ya hay, pero se jueguen de otra manera. El primero: uno «estilo concurso de la tele»,
con una escalera de premios, plataformas seguras, la opción de plantarse y comodines. Después vendrá otro con una rueda (no es
de este trabajo).

**Es un modo propio de TriviGalaxia, con esa forma de jugar. No es una copia de ningún concurso**: nada de su nombre, su logotipo,
sus frases («respuesta definitiva» y parecidas), su música o sus efectos, su plató ni la forma de sus botones, ni los nombres o
iconos de sus comodines. El aspecto es el del juego (espacio, Lumi, los botones de respuesta de siempre).

## 2. Reglas (decisiones del dueño)

El dueño ha pedido después: **«hazlo como el concurso»**. Se juega, por tanto, con la mecánica clásica de ese tipo de
concurso (lo de abajo), y lo de §1 sigue en pie: mecánica sí; nombre, aspecto, frases, música y decorado, no.

- **Nombre**: «Escalera estelar». Id interno del modo: `ladder`.
- **15 preguntas seguidas**, cada una más difícil y con más premio que la anterior. La escalera, con el premio de cada peldaño
  escrito, está siempre a la vista (en móvil, plegada en una barra).
- **Sin reloj**: se puede pensar todo lo que haga falta, como en el concurso.
- **Elegir y confirmar**: el niño toca una respuesta, que queda marcada, y la confirma con un segundo paso (texto propio, por
  ejemplo «¡Confirmo!»; puede cambiarla antes). Tras confirmar hay unos segundos de suspense y entonces se ve si es correcta.
  Con «menos movimiento», sin la espera.
- **Dos peldaños seguros**, el **5 y el 10** (en el juego: «estaciones espaciales»). Si fallas, la partida termina, caes a la
  última estación que pasaste y te llevas su premio (nada si no habías pasado ninguna).
- **Plantarse**: con la pregunta ya a la vista (desde la 2.ª), se puede elegir «Me planto» y terminar con el premio del último
  peldaño superado. Pide confirmación clara («Te llevas X monedas. ¿Seguro?»).
- **Tres comodines, uno de cada por partida**, gratis: no gastan ni usan el inventario del jugador, y los comodines de
  inventario (Congelar, Doble, Escudo, Saltar…) no se usan en este modo.
  1. **Mitad**: quita dos respuestas incorrectas.
  2. **El público**: votan «los habitantes de la galaxia», personajes del juego, y se ven cuatro barras con porcentajes. Es un
     público **de ficción y se presenta como tal** (nunca como «lo que contestaron otros jugadores»: no hay esos datos). Acierta
     casi siempre en Fácil y duda más en Experto: la respuesta correcta está siempre entre las dos más votadas, y cuanto más
     difícil es la pregunta más se le acerca la otra. Lo decide el servidor.
  3. **Llamada a Lumi**: Lumi contesta con lo que sabe **sin decir nunca nada falso**: o sabe la respuesta y la dice, o duda y
     descarta una incorrecta («No estoy segura… pero la B seguro que no es»). Sabe más en Fácil que en Experto. Lo decide el
     servidor.
  Se pueden usar varios en la misma pregunta, y sus efectos se respetan entre sí (el público y Lumi no votan ni nombran
  respuestas que «Mitad» ya ha quitado).
- **Lumi presenta**: comenta en un bocadillo cada momento (la pregunta, la duda, el acierto, la estación, plantarse, la caída,
  la cima) con frases propias, cortas y amables. Nunca se burla de un fallo.
- **Qué preguntas usa**: solo las de **cuatro opciones**, con texto o con imagen (en el enunciado o en las respuestas). No entran
  verdadero o falso, unir, ordenar, escribir ni las de sonido. De los planetas que el jugador elija (los suyos, los de prueba no,
  y los paquetes de su profe si tienen bastantes preguntas de cuatro opciones). Sin repetir dentro de la partida y evitando las
  vistas hace poco, como en los demás modos.
- **Dificultad**: el jugador elige como siempre (Fácil, Media, Difícil, Experto o Automática). **Elegida a mano, las 15 preguntas son
  de ese nivel y no sube** (25-dic, decisión del dueño: «que la escalera estelar sea solo del nivel que elijas y no suba a no ser que
  sea auto»; antes subía siempre). En Automática se sale del nivel del curso: preguntas 1-5 a ese nivel, 6-10 un nivel más y 11-15 dos más,
  y **solo 5.º y 6.º llegan a Experto** (la misma regla que ya tiene Automática). Se respetan las dificultades y planetas que el
  profe tenga apagados.
- **Premios**: cada peldaño tiene su premio en monedas, que crece deprisa hacia arriba, como en el concurso. La escalera entera
  no vale más de **tres veces una partida rápida perfecta** de la misma dificultad, y cuenta el tope diario de monedas
  (`ECONOMY.dailyGameCoinCap`). La experiencia por acierto es la de siempre. Puntos para récords y clasificación semanal: los
  del peldaño alcanzado, dentro del tope por partida. Nada que dé ventaja en otras partidas.
- **Sin trampas baratas**: cerrar la pestaña, recargar o perder la conexión nunca deja mejor que pulsar «Me planto» ni permite
  ver una pregunta y cambiarla gratis: al volver está la misma pregunta, con los mismos comodines gastados y lo que enseñaron.
  Una partida abandonada (sin actividad) se cierra como plantada en el último peldaño superado. Una respuesta ya confirmada no
  se puede deshacer.
- **Cuenta como una partida más**: misiones, logros, experiencia y niveles, repaso (la fallada), estadísticas del alumno y del
  profe, preguntas vistas. Un récord propio: el peldaño más alto. Dos o tres logros y una misión nuevos, sin tocar los que hay.
- **El profe**: interruptor en el Panel del profe, como los demás modos (`switchableModes`).
- **Solo para jugar solo** en esta versión. Una versión de clase (con la clase votando de verdad como público) queda anotada
  como futuro.
- **Accesibilidad**: lectura en voz alta, teclado, «menos movimiento», texto grande; cabe bien en móvil (390×844), tableta
  (820×1180), ordenador (1366×768) y pizarra (1920×1080).
- **Lo que NO se copia** (ver §1): el nombre del concurso y cualquier juego de palabras con él, su logotipo, sus frases hechas,
  su música y sus efectos de sonido, su decorado (plató oscuro con focos), la forma y los colores de sus casillas de respuesta,
  el dibujo de su escalera de premios, y los nombres e iconos de sus comodines. Los botones de respuesta son los del juego.

## 3. Reglas del proyecto que afectan

- El cliente no tiene compilación: módulos ES en `public/`. Una vista que use algo nuevo de `core/`, `ui/`, `art/` o `shared/`
  obliga a subir `VIEWS_VERSION` en `shared/version.js` (esta rama la deja en **'4'**, ver §4.14: la otra rama que también la subía,
  el Camino de niveles, ya está publicada con la '3', y al juntar queda el mayor + 1).
- Migraciones: la rama de niveles usa la 500. Si este modo necesita una, es la **510**.
- Textos para niños de primaria, en español de España, sin tecnicismos. «Campaña», nunca «Aventura».
- No se toca la pantalla de resultados más de lo imprescindible (otra rama la está cambiando): lo propio del modo va en un
  bloque aparte.

## 4. Diseño

Lo que sigue concreta §2. Donde dice «decisión del diseño» es algo que §2 no fijaba; las que conviene que confirme el dueño están
reunidas en §6. Los números se han comprobado con los guiones de `pruebas/diseno/` (§7).

### 4.1 Constantes compartidas y tabla de premios

Todo lo que comparten servidor y cliente está en `shared/constants.js` (ya escrito; `tests/unit/escalera-contrato.test.js` vigila que
cumple las reglas del dueño):

- `SOLO_MODES.ladder` = `{ id: 'ladder', name: 'Escalera estelar', questions: 15, desc }` y `'ladder'` en `CONTROL.switchableModes`.
- `LADDER` = `{ steps: 15, safeSteps: [5, 10], tierSize: 5, minQuestions: 15, lifelines: ['half', 'crowd', 'lumi'],
  suspenseMs: [1800, 2400, 3200], coins: { 1…4: [15] }, points: [15] }`.
- `LADDER_LIFELINES` = nombre y frase de cada comodín: «Mitad», «El público», «Llamada a Lumi».
- Funciones puras: `ladderTier(pregunta)` (0-2), `ladderCoins(tabla, peldaño)`, `ladderPoints(tabla, peldaño)`,
  `ladderSafeStep(peldaño)` (0, 5 o 10) y `ladderDifficulties(dificultad, curso, salida?)` (las 15 dificultades).

**La «tabla»** de una partida es su dificultad de salida, 1-4 (Fácil, Media, Difícil, Experto): la elegida, o la del curso con la
Automática (§4.3). Cada tabla tiene sus 15 premios, escritos en la escalera:

| Peldaño | 1 | 2 | 3 | 4 | **5** | 6 | 7 | 8 | 9 | **10** | 11 | 12 | 13 | 14 | **15** |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Fácil | 2 | 4 | 7 | 10 | **15** | 20 | 26 | 34 | 44 | **55** | 70 | 88 | 110 | 135 | **165** |
| Media | 3 | 7 | 12 | 18 | **25** | 32 | 40 | 50 | 62 | **75** | 95 | 120 | 150 | 185 | **225** |
| Difícil | 4 | 9 | 15 | 22 | **30** | 38 | 47 | 58 | 70 | **85** | 108 | 136 | 170 | 210 | **255** |
| Experto | 5 | 12 | 20 | 29 | **40** | 51 | 63 | 76 | 90 | **105** | 133 | 168 | 210 | 260 | **315** |

Cómo se ha hecho, con los números de una **Partida rápida perfecta** de dificultad fija (10 aciertos × `round(3 × mult)` + 25 de
bonus): Fácil 55, Media 75, Difícil 85, Experto 105.

| Tabla | 5 aciertos de rápida | Rápida perfecta | × 3 (tope del dueño) | Estación 1 (5) | Estación 2 (10) | Cima (15) |
|---|---|---|---|---|---|---|
| Fácil | 15 | 55 | 165 | 15 | 55 | 165 |
| Media | 25 | 75 | 225 | 25 | 75 | 225 |
| Difícil | 30 | 85 | 255 | 30 | 85 | 255 |
| Experto | 40 | 105 | 315 | 40 | 105 | 315 |

- **Estación 1 = lo que dan 5 aciertos** de una rápida; **estación 2 = una rápida perfecta**; **la cima = tres**, justo el tope. Cada
  subida es al menos tan grande como la anterior y el último tramo (11-15) da más que los diez primeros peldaños juntos: crece deprisa
  hacia arriba, como pide §2.
- Esas monedas **sustituyen** a las «3 por acierto»: en este modo no hay monedas por acierto ni bonus de partida perfecta. La
  experiencia sí es la de siempre (`xpPerCorrect × mult` de cada pregunta acertada, y los 20 de partida terminada con 5 respuestas o más).
- Pasan por `rewards.grant(…, { gameCoins: true })`: cuentan en el **tope diario** (1500). En un día caben 4,8 cimas de Experto.
- Lo que se espera ganar (`pruebas/diseno/numeros.mjs`, sin contar los comodines): quien acierta 85 % / 70 % / 55 % por tramo saca de
  media 10 monedas por escalera en Fácil (30 en una rápida); quien acierta 95 / 85 / 70, 32 (44 en una rápida); quien acierta
  99 / 95 / 90, 92 (52 en una rápida). **No es una mina de monedas**: premia a quien sabe mucho y llega arriba, y al que falla pronto le
  deja poco, que es la mecánica del concurso (§6.5).

### 4.2 Puntos (récords y clasificación semanal)

`LADDER.points` = 100, 200, 300, 400, **500**, 650, 800, 1000, 1250, **1500**, 1800, 2200, 2700, 3300, **4000**, multiplicado por el
`mult` de la tabla (1 · 1,5 · 2 · 2,5; siempre salen enteros). La puntuación de la partida son **los puntos del peldaño con el que se
termina** (el mismo con el que se cobra: al caer, los de la estación; decisión del diseño, §6.1).

| Tabla | Rápida perfecta contestando al instante | …a medio tiempo | Estación 2 | Cima |
|---|---|---|---|---|
| Fácil | 1950 | 1628 | 1500 | 4000 |
| Media | 2928 | 2438 | 2250 | 6000 |
| Difícil | 3900 | 3250 | 3000 | 8000 |
| Experto | 4878 | 4065 | 3750 | 10 000 |

La cima vale el doble que la mejor rápida posible, y la de Experto son 10 000: exactamente `SOLO_RULES.maxWeeklyPointsPerGame`, el
tope por partida. A la clasificación semanal va `min(puntos, tope)`, como en los demás modos.

### 4.3 Preguntas y dificultad

- **Solo `t: 'multiple'` y sin sonido.** El motor pide las preguntas con `type: 'multiple'`, `formats: false` y `sounds: false`
  (`questions.pickQuestions` ya tiene `type`). Las que llevan imagen en el enunciado o en las cuatro respuestas entran igual.
- **Plan de dificultades**: `ladderDifficulties(dificultad, curso)` y, después, cada una por `control.effectiveDifficulty` (la encendida
  más alta que no la supere). Se guarda en `state.difficultyPlan` (15 valores), que el motor ya sabe seguir (lo usa el jefe).

  | Se elige | Preguntas 1-5 | 6-10 | 11-15 | Tabla |
  |---|---|---|---|---|
  | Fácil | Fácil | Fácil | Fácil | Fácil |
  | Media | Media | Media | Media | Media |
  | Difícil | Difícil | Difícil | Difícil | Difícil |
  | Experto | Experto | Experto | Experto | Experto |
  | Automática, 1.º-2.º | Fácil | Media | Difícil | Fácil |
  | Automática, 3.º-4.º | Media | Difícil | Difícil | Media |
  | Automática, 5.º-6.º | Difícil | Experto | Experto | Difícil |

  Elegida a mano vale para cualquier curso y no sube; si las del nivel ya se han visto, se repiten antes que cambiar de nivel. La Automática no pasa de `autoMaxDifficulty(curso)`. No hay dificultad
  adaptativa dentro de la partida (`state.adaptive = null`).
- **Dificultades apagadas por el profe**: elegir una apagada da el 403 `difficulty_off` de siempre. La tabla es
  `highestAllowed(salida, encendidas)` (lo que ya hace `newState`). Ejemplos con la
  Automática: sin Experto, 5.º juega 3-3-3; sin Difícil, 3.º juega 2-2-2. Si solo queda Fácil, las 15 son fáciles y la tabla es la de Fácil.
  **Con la Automática, si el nivel de salida del curso está apagado**, la tabla baja a la encendida más alta y el plan **sube
  desde esa tabla** (sin pasar del tope del curso): 5.º-6.º sin Difícil juega 2-2-4 con la tabla de
  Media, y 3.º-4.º sin Media, 1-1-3 con la de Fácil. Antes jugaba el plan del curso con cada tramo recortado (2-4-4 y 1-3-3): más
  difícil que la misma tabla elegida a mano, por el mismo premio (§9).
- **Cómo se sirven**: una a una, al pedir la siguiente (`POST …/next`), con la dificultad del plan, sin repetir dentro de la partida
  (`usedIds`) y evitando las vistas hace poco, completando con la dificultad más cercana si falta (`fill`, con los mismos topes
  `fillMax` y `fillOnly` que los demás modos).
- **Mínimo exigible**: entre todo lo elegido tiene que haber `LADDER.minQuestions` (15) preguntas servibles. Al crear la partida se
  cuentan con la misma llamada que usará el motor (`pick(state, dificultades del plan, 15, [])`); si salen menos, **409 `conflict`,
  `reason: 'ladder_few_questions'`, `details: { needed: 15, available: n }`** y el mensaje
  «Para la Escalera estelar hacen falta 15 preguntas de cuatro respuestas, y aquí solo hay 7. Añade otro planeta.» (con `n = 0`:
  «…y aquí no hay ninguna.»). No se gasta nada. Los 23 primeros planetas tienen más de 80 por dificultad (`cuenta-preguntas.mjs`) y Brújula, unas 40: solo puede
  pasar con paquetes del profe.
- **Paquetes del profe** (`custom:…`, sin Experto, con las preguntas que el profe haya querido): se pueden mezclar con planetas. Para
  avisar antes, `GET /api/packs` añade a cada `teacherPacks[]` **`ladderCount`**: sus preguntas de cuatro opciones, sin sonido y de
  una dificultad que el profe tenga encendida (las que el motor puede servir: es el mismo número que dirá el 409 al empezar). Si el
  paquete no tiene **ninguna** pregunta de una dificultad encendida, cuentan todas: es la excepción de siempre de los paquetes de
  profe al servir (mejor lo que haya que una partida vacía), y sin ella «preparar» decía «no hay ninguna» y la partida empezaba (§10.4).
  - Si lo elegido son **solo paquetes del profe**, la tabla **baja** a la más alta que el paquete puede sostener: la mayor `d ≤ salida`
    con al menos 15 preguntas servibles de dificultad `≥ d`. Así nadie elige «Experto» con un paquete de preguntas fáciles para cobrar
    la tabla de Experto. Si baja, la respuesta de crear lleva `notice: { code: 'ladder_lowered', message: 'Con estos paquetes la escalera
    es de nivel Fácil: no tienen bastantes preguntas más difíciles.' }` y el plan se rehace desde esa tabla (lo que falte de cada
    tramo se completa con lo que haya). Con algún planeta en la mezcla no hace falta: siempre hay preguntas de la dificultad pedida.
  - Si el profe edita o borra el paquete con la partida en marcha, vale lo de siempre (`keepPackQuestions`: la partida acaba con las
    preguntas que tenía). Si aun así no quedara pregunta que servir, la partida termina como plantada (`outOfQuestions: true`).
- **Prueba del día**: no vale en este modo (ya lo impide `trialSetup`: solo Partida rápida).

### 4.4 Estado de la partida y fases (servidor)

`MODE_RULES.ladder` = `{ total: 15, timer: false, clockMs: null, lives: null, choosePacks: true, adaptive: false, powerups: false,
earlyFinish: true, perfectBonus: false, only: 'multiple', inactivityMs: 30 * 60_000 }`. Dos claves nuevas: `only` (tipo de pregunta
obligatorio; fuerza `formats` y `sounds` a `false`) e `inactivityMs` (si falta, la de `SOLO_RULES`).

Añadidos al estado (`SoloState`, JSON en `solo_games.state`):

```js
state.ladder = {
  table: 2,        // 1-4: tabla de premios
  step: 0,         // peldaños superados (= state.correct)
  used: [],        // comodines gastados en la partida: 'half' | 'crowd' | 'lumi'
  carried: [],     // (solo si los hay) los que ya venían gastados de una Escalera dejada hoy sin subir ningún peldaño (§4.9)
  cleanStep: 0,    // peldaños superados antes de gastar el primer comodín (logro «sin comodines»)
  outcome: null,   // al terminar: 'top' | 'walked' | 'left' | 'fell'
  finalStep: null, // peldaño con cuyo premio termina
};
state.current.eliminated = [];   // posiciones que ya no se pueden elegir (las quita «Mitad» o las descarta Lumi)
state.current.shown = [];        // lo que han enseñado los comodines en ESTA pregunta, en orden (§4.5): se repinta al recargar
```

Fases: las de siempre, `ready → question ⇄ feedback → finished`. No hay fase de «suspense» en el servidor: confirmar ES contestar.

| Jugada | Desde | Resultado |
|---|---|---|
| `next` | `ready`, `feedback` | sirve la pregunta `step + 1` → `question` |
| comodín | `question` | misma pregunta, con algo más enseñado |
| confirmar, acierto | `question` | `step += 1`; si llega a 15 → `finished` (`outcome: 'top'`); si no → `feedback` |
| confirmar, fallo | `question` | `finished`, `outcome: 'fell'`, `finalStep = ladderSafeStep(step)` |
| plantarse (`finish`) | `question`, `feedback`, con `step ≥ 1` | `finished`, `outcome: 'walked'`, `finalStep = step` |
| salir (`abandon`) o caducar | cualquiera | con `step ≥ 1`: `finished`, `outcome: 'left'`, `finalStep = step`; con `step = 0`: abandonada, como siempre |

En el motor (`soloEngine.js`): `newState` crea `state.ladder` y usa la caducidad del modo; `pick` pasa `type: rules.only`; `answer`
aplica lo de la tabla y pone `entry.points` = lo que sube la puntuación y `state.score = ladderPoints(table, peldaño actual o final)`;
`isOver` da por terminada una partida con `ladder.outcome`; `touch` usa `inactivityMs` del modo.

### 4.5 Los tres comodines

Uno de cada por partida, gratis; se pueden gastar varios en la misma pregunta, en cualquier orden. Los decide el servidor con sus
constantes (`LADDER_RULES`, en `server/services/solo/rules.js`; no viajan al cliente). La dificultad que cuenta es **la de la pregunta**
(`q.d`), no la de la tabla. Las respuestas se nombran siempre por su **posición** (0-3): en pantalla son «la 1», «la 2»… con su forma
(triángulo, rombo, círculo, cuadrado), como los botones del juego; nunca con letras ni con el texto de la respuesta (en las preguntas con
cuatro imágenes el nombre del dibujo puede dar la solución y no viaja hasta corregir).

Una respuesta «en pie» es la que no está en `eliminated`.

1. **Mitad** (`half`): descarta incorrectas al azar **hasta dejar dos en pie**, la correcta y una incorrecta. Normalmente quita dos; si
   Lumi ya había descartado una, quita una (si quitara dos solo quedaría la correcta). Entrada en `shown`:
   `{ id: 'half', removed: [0, 3] }` (lo que quita ESTE comodín). Vale igual con cuatro imágenes: los botones se tachan.
2. **El público** (`crowd`): cuatro enteros que suman 100; las descartadas, 0. Entrada: `{ id: 'crowd', votes: [8, 61, 0, 31] }`.

   | `q.d` | La correcta es la más votada | Acertando, gana solo por poco | Ventaja de la 1.ª sobre la 2.ª si acierta con holgura | Votos de cada una de las demás | Medias con 4 en pie (correcta / la otra / resto) |
   |---|---|---|---|---|---|
   | 1 Fácil | 95 % | 8 % de las veces | 40-60 puntos | 2-6 | 68 / 24 / 4 |
   | 2 Media | 88 % | 20 % | 26-44 | 3-9 | 57 / 31 / 6 |
   | 3 Difícil | 78 % | 40 % | 12-28 | 4-12 | 47 / 37 / 8 |
   | 4 Experto | 68 % | 70 % | 10-16 | 5-15 | 42 / 38 / 10 |

   Cuando se equivoca, la incorrecta gana por muy poco (2-8 puntos): el público duda, no engaña con una mayoría aplastante. **Y cuando
   acierta, a veces también gana solo por poco** (la columna «gana solo por poco», con la misma ventaja de 2-8 puntos): así una
   votación igualada no delata nada. Sin esto, «si van igualadas, es la segunda» acertaba siempre (§9). Los números están puestos para
   que, con el público igualado, la más votada siga siendo la buena unas 6 de cada 10 veces (`right × close > 1 − right`): **seguir a
   la más votada acierta lo que dice la tabla (95 / 88 / 78 / 68 %) y ninguna otra regla acierta más**. La ventaja sale exacta (se
   ajusta a la paridad de lo que se reparten las dos; antes el redondeo podía sumarle un punto). **La correcta está siempre entre las
   dos más votadas**, nunca hay empates arriba, y las demás quedan siempre por debajo de la segunda. Con dos o tres en pie las reglas
   son las mismas (solo votan las que quedan). Si en esa pregunta **Lumi ya ha dicho cuál es**, el público no la contradice: la
   correcta sale la más votada. Se presenta como ficción: «De cada 100 habitantes de la galaxia, han votado así» (Lumi lo anuncia:
   «Así han votado los habitantes de la galaxia»).
3. **Llamada a Lumi** (`lumi`): nunca dice nada falso. Entrada: `{ id: 'lumi', kind, option, line }`.

   | `q.d` | La sabe (tres o cuatro en pie) | La sabe (dos en pie) |
   |---|---|---|
   | 1 | 90 % | 95 % |
   | 2 | 75 % | 85 % |
   | 3 | 60 % | 75 % |
   | 4 | 45 % | 65 % |

   - `kind: 'sure'`, `option` = la correcta: «¡Esta me la sé! Es la 2.» La pantalla la resalta, pero no la marca por el niño.
   - `kind: 'discard'`, `option` = una incorrecta en pie, al azar: «No estoy segura… pero la 3 seguro que no es.» Esa posición entra en
     `eliminated`: se tacha y ya no se puede elegir (ni la vota el público, ni la quita «Mitad» otra vez).
   - `kind: 'unsure'`, `option: null`: solo cuando quedan dos en pie y no la sabe (descartar la otra sería decir la respuesta):
     «Uf, entre esas dos yo también dudo. ¡Confía en ti!» No da pista, pero tampoco miente.
   - `line`: entero 0-3 que elige el servidor para que la pantalla diga la misma variante de frase al recargar.

Los tres juntos, en cualquier orden, acaban igual de justos: Lumi → Mitad deja dos en pie (o la respuesta dicha); Mitad → Lumi, lo
mismo; el público nunca vota a una descartada. **Con el público ya a la vista en una pregunta, ni «Mitad» ni Lumi tachan después a
la incorrecta más votada** (`crowdRival` en `server/services/solo/ladder.js`; regla añadida al implementar, §6.9): como la correcta
está siempre entre las dos más votadas, si «Mitad» quitara al azar dejaría en pie una sola de esas dos (y diría la respuesta) dos de
cada tres veces. Así «público → Mitad» da lo mismo que «Mitad → público». La referencia con la que se han probado estas reglas (20 000 tiradas por caso, sin una
sola que rompa «la correcta entre las dos más votadas» ni «Lumi no miente») es `pruebas/diseno/publico.mjs`.

```js
export const LADDER_RULES = Object.freeze({
  crowd: { 1: { right: 0.95, close: 0.08, lead: [40, 60], tail: [2, 6] }, 2: { right: 0.88, close: 0.2, lead: [26, 44], tail: [3, 9] },
           3: { right: 0.78, close: 0.4, lead: [12, 28], tail: [4, 12] }, 4: { right: 0.68, close: 0.7, lead: [10, 16], tail: [5, 15] } },
  crowdCloseLead: [2, 8],     // la ventaja «por poco»: la misma cuando acierta por poco y cuando se equivoca
  lumiKnows: { 1: 0.9, 2: 0.75, 3: 0.6, 4: 0.45 },
  lumiKnowsOfTwo: { 1: 0.95, 2: 0.85, 3: 0.75, 4: 0.65 },
  lumiLines: 4,
});
```

### 4.6 API

Se reutilizan las rutas de `/api/games` y la forma de sus respuestas (`{ game, question, finished, …, serverTime }`). Solo hay una ruta nueva.

| Acción | Ruta | Cuerpo | Notas |
|---|---|---|---|
| Crear | `POST /api/games` | `{ mode: 'ladder', packIds, difficulty?, hold? }` | como Partida rápida, sin `trial`. Errores nuevos: `ladder_few_questions` (§4.3) |
| Reanudar | `GET /api/games/current?views=4` | — | la pregunta lleva lo que enseñaron los comodines. `views` = `VIEWS_VERSION` de quien pregunta; sin ella o menor que 4, 409 `client_outdated` (§4.9) |
| Siguiente pregunta | `POST /api/games/current/next` | `{ gameId? }` | igual que siempre |
| **Marcar** | — | — | **solo en el cliente**: no compromete a nada y guardarla no evita ninguna trampa |
| **Confirmar** | `POST /api/games/current/answer` | `{ seq, answer: 0-3, gameId? }` | `answer: null` → 400 `validation`, `field: 'answer'`, «Elige una respuesta antes de confirmar.» (aquí no hay reloj: un cuerpo sin respuesta no puede hacer caer a nadie). `advance` se ignora |
| **Comodín** | `POST /api/games/current/lifeline` (**nueva**) | `{ lifeline: 'half' \| 'crowd' \| 'lumi', seq, gameId? }` | `seq` obligatorio |
| **Plantarse** | `POST /api/games/current/finish` | `{ gameId? }` | con `step = 0` → 409 `cannot_finish`, «Todavía no has subido ningún peldaño.» |
| Salir | `POST /api/games/current/abandon` | `{ gameId?, views }` | con `step ≥ 1` es plantarse (§4.9). `views` = `VIEWS_VERSION` de quien lo pide: sin ella o menor que 4, con una Escalera en marcha, 409 `client_outdated` y no se toca nada (una pestaña anterior avisaría de que «se pierde lo que llevabas») |
| Comodines de inventario | `POST /api/games/current/powerup` | — | 409 `not_allowed`: «En la Escalera estelar se juega con sus tres comodines.» |

**Comodín** — respuesta 200: la de siempre más `lifeline` y `effect` (la entrada recién añadida a `shown`):

```json
{ "game": { "…": "…", "ladder": { "lifelines": { "half": true, "crowd": false, "lumi": true } } },
  "question": { "seq": 7, "eliminated": [], "lifelines": [{ "id": "crowd", "votes": [8, 61, 9, 22] }], "…": "…" },
  "finished": false, "lifeline": "crowd", "effect": { "id": "crowd", "votes": [8, 61, 9, 22] }, "serverTime": "…" }
```

Errores (todos 409 `conflict` salvo el primero): 400 `validation` (`field: 'lifeline'`, no existe) · `not_allowed` (la partida no es
una Escalera) · `no_question` (no hay pregunta en juego) · `not_current` (ese `seq` ya no es el actual; lleva `seq`) ·
`lifeline_used` («Ese comodín ya lo has gastado en esta partida.»). No hay error por «ya has usado uno en esta pregunta»: se pueden
juntar.

**Confirmar** — respuesta 200: la de siempre. `result` es el de todos los modos (`correct`, `correctAnswer`, `explanation`, `texts`,
`points` = lo que ha subido la puntuación…). Lo propio va en `game.ladder` (§4.7), ya actualizado; si la partida termina (fallo o cima),
llegan además `finished: true`, `summary` (con `summary.ladder`, §4.8), `rewards` y `wallet`.

**Plantarse / salir** — respuesta 200: `finished: true`, `summary`, `rewards`, `wallet`. Al salir con `step ≥ 1`, `abandoned` es `false`.

**Las pantallas mandan siempre el `gameId`** en `next`, `answer`, `lifeline`, `finish` y `abandon` (la de la Escalera y la de los demás
modos, «Dejarla» en «Jugar» y «Empezar otra»): una pantalla que se ha quedado con una partida vieja (otro dispositivo empezó otra)
recibe 409 `not_current` en vez de actuar sobre la nueva.

**Partida a medias** — `GET /api/games/overview` lleva en `current`, si es una Escalera, `ladder: { step, coins }` (peldaños superados
y su premio): con eso «Jugar» puede decir, antes de dejarla, «te plantas en el peldaño 6. Te llevas 32 monedas». Y al reanudar en
`feedback`, `lastQuestion` lleva `eliminated` (las que tacharon los comodines), para repintarla igual en otro dispositivo.

### 4.7 Lo que viaja al cliente

`game` (vista de la partida) lleva lo de siempre, con `total: 15`, `answered` = preguntas contestadas, `score` = puntos del peldaño
actual, `powerups.allowed: false`, `clock: null`, `lives: null`, `canFinish` = `ladder.canWalk`; y además:

```js
game.ladder = {
  table: 2,              // tabla de premios (los 15 números: LADDER.coins[table])
  step: 6,               // peldaños superados
  question: 7,           // pregunta en juego o la que toca (null si ha terminado)
  coins: 32,             // premio del peldaño `step`: lo que se lleva si se planta ahora
  nextCoins: 40,         // premio del peldaño que se está jugando
  safeStep: 5,           // última estación pasada (0, 5 o 10)…
  safeCoins: 25,         // …y lo que se lleva si falla
  canWalk: true,         // se puede plantar: step ≥ 1 y fase 'question' o 'feedback'
  lifelines: { half: true, crowd: false, lumi: true },   // true = sin gastar
  carried: [],           // los que ya venían gastados al empezar (§4.9): la pantalla lo explica en la primera pregunta
  plan: [2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4],   // dificultad de cada pregunta
  outcome: null,         // 'top' | 'walked' | 'left' | 'fell' al terminar
  coinsLeftToday: 1440,  // monedas que aún caben hoy en la hucha de las partidas (para no prometer de más)
};
```

`question` (solo en fase `question`) lleva lo de siempre (`seq`, `number`, `id`, `packId`, `d`, `t: 'multiple'`, `q`, `options`,
`image`, `optionImages`), con `timeLimitMs: null`, `remainingMs: null`, `leadMs: 0`, `sound: null`, `powerup: null`, y:

- `eliminated: [0, 3]` — posiciones tachadas, las haya quitado «Mitad» o Lumi.
- `lifelines: [ … ]` — copia de `current.shown`: lo enseñado en esta pregunta, en orden. **Nunca** lleva la solución salvo el `sure`
  de Lumi, que es justo lo que el comodín regala.

Lista blanca, como en `solo/views.js`: `state.ladder` no sale tal cual (`cleanStep` y `used` se quedan dentro).

`game.ladder.coins` es siempre el premio del peldaño `step`, también después de caer: lo que se cobra al terminar está en
`summary.ladder` (`finalStep`, `coins`) y en `rewards`. Con la partida terminada, `question` y `nextCoins` son `null`. `finalStep` no
viaja en `game.ladder`: la pantalla lo deduce (al caer, la última estación; en los demás finales, el último peldaño).
`coinsLeftToday` es lo que cabe **en el momento de la respuesta**: en la que cierra la partida ya tiene descontado el premio recién
cobrado, así que para decir «te llevas X» la pantalla usa el valor que tenía antes de esa jugada.

### 4.8 Fin de partida: premios, récords y resumen

En `finalize` (dentro de la transacción de la jugada):

- `counted` = hay alguna respuesta y no es un abandono con `step = 0`. Caer en la primera pregunta cuenta como partida jugada (sin
  monedas), igual que una rápida con todo fallado: entra en el historial, las estadísticas y el Repaso. **Para las misiones de «Juega
  N partidas»**, en cambio, una Escalera cuenta **desde el primer peldaño subido** (`game_end` con `correct ≥ 1`): caer en la primera
  es un solo toque, y veinte toques completaban «Juega 20 partidas» (§9). Lo mismo vale para la semanal «Juega al menos una
  partida 4 días distintos» (`w-dias-4`, §10.4). Los demás modos no cambian. El logro «Jugón» (partidas jugadas) sí cuenta las
  caídas en la primera, como cuenta una Supervivencia de un solo toque: no se ha tocado.
- **Tiempo de respuesta en las estadísticas**: aquí no hay reloj, así que a `answer_stats` (el «tiempo medio» de Estadísticas) cada
  respuesta entra, como mucho, con el tiempo que tendría esa pregunta en una partida con reloj (25, 20, 15 o 20 s según su
  dificultad). Pensar diez minutos una pregunta no dispara la media. La pantalla de resultados no enseña «Tiempo medio» en este modo.
- `earnings`: `ladderCoins = ladderCoins(table, finalStep)` (clave nueva), `answerCoins: 0`, `perfectCoins: 0`, `answerXp` y
  `completionXp` como siempre. Un solo `rewards.grant({ coins: ladderCoins, xp }, { reason: 'game:ladder', gameCoins: true })`: si el
  tope diario recorta, `rewards.coinsCapped` lo dice y la pantalla de resultados ya sabe contarlo.
- `stats.score` = `ladderPoints(table, finalStep)`; `stats.correct` = peldaños superados (aunque después se caiga).
- `activity.recordGame({ mode: 'ladder', correct, total: respondidas, score, weeklyPoints: min(score, tope), perfect, meta: { gameId,
  ladder: { table, step, finalStep, outcome, lifelines: used } } })`. De ahí salen solos `games:ladder`, `best_score:ladder` y
  **`best_correct:ladder` = el peldaño más alto, que es el récord del modo** (`GET /api/games/records` → `modes.ladder`, sin tocar nada).
- `perfect`: la regla general (sin fallos y 8 respuestas o más). Plantarse en el 8 o más arriba, o hacer cima, es «partida sin ningún
  fallo» para misiones y logros; no hay bonus de monedas (§6.4).
- Evento nuevo **`ladder_end`** `{ step, finalStep, outcome, top, cleanStep, lifelines }` (`top` = cima; `lifelines` = cuántos gastó),
  añadido a `GAME_EVENTS`. Lo emite `ENDINGS.ladder`.
- Si la partida termina con una pregunta a la vista sin contestar (plantarse, salir, caducar), esa pregunta se marca como vista
  (`questions.markSeen`): no vuelve en la partida siguiente.
- La fallada entra en el Repaso y todas las respuestas en las estadísticas, por `activity.recordAnswer`, como en cualquier modo.

`summary` lleva lo de siempre (`mode: 'ladder'`, `total: 15`, `answered`, `correct`, `score`, `records`, `earnings`, `answers`…) y:

```js
summary.ladder = { table, step, finalStep, outcome, top, coins, lifelinesUsed: ['crowd'], expired: false };
// step = peldaño más alto superado · finalStep = con el que cobra · coins = premio de la tabla (lo cobrado de verdad está en rewards)
// expired = la cerró el servidor por llevar media hora parada
```

### 4.9 Casos difíciles

- **Recargar con la pregunta a la vista** (o cerrar, o perder la conexión): la pregunta en curso vive en `state.current` y se guarda en
  cada jugada. `GET /api/games/current` devuelve **la misma pregunta, en el mismo orden, con las mismas tachadas y lo mismo que
  enseñaron los comodines**. La marca sin confirmar es del cliente: la recuerda en `sessionStorage` (junto al `seq`) y, si no puede, se
  pierde sin consecuencias.
- **Recargar durante el suspense**: el servidor ya corrigió al recibir la confirmación. Al volver, la partida está en `feedback` (se
  repinta el acierto con `result` y `lastQuestion`, sin repetir el suspense) o ya no existe (fallo o cima: el final está en
  `GET /api/games/last`, que la pantalla reconoce por `summary.gameId`). `partida.js`, al cargar sin partida en marcha, mira si la
  última terminada es la que esa pestaña tenía entre manos (su recuerdo de `sessionStorage`, `pendingMemo`) y, si lo es, enseña sus
  resultados con la secuencia de premios, en vez de «No tienes ninguna partida en marcha» (`endedMeanwhile`). Una sola vez: si esa
  pestaña ya los enseñó (`wasResultSeen`), no se repiten.
- **«Atrás» durante el suspense**: la respuesta ya está confirmada y lo que se lleva depende de lo que salga, así que no se pregunta
  nada con los datos de antes. La pantalla espera a la corrección: si la partida ha terminado (fallo o cima), se ve y queda «Ver
  resultados»; si sigue, entonces sale el aviso de salir, con el peldaño y el premio de verdad.
- **«Atrás» con el aviso de «Me planto» abierto**: el aviso de plantarse se cierra y queda solo el de salir (preguntan lo mismo, y
  dos avisos apilados confunden). Con «Sigo jugando» no queda ninguno y la partida sigue.
- **Comodín con la respuesta perdida** (se corta la conexión justo al gastarlo): la pantalla pregunta al servidor antes de decir
  nada. Si lo gastó, lo enseña como si la respuesta hubiera llegado (tachadas, votos o lo que dice Lumi); si no, lo deja sin gastar
  y avisa de que se pruebe otra vez.
- **Volver a la pestaña**: se comprueba sin molestar que la pregunta sigue siendo la misma. Si mientras llega esa respuesta el niño
  hace una jugada (confirmar, un comodín…), manda la jugada: lo que diga la consulta ya no se aplica.
- **Una respuesta confirmada no se deshace**: tras el primer `answer` la fase ya no es `question`; cualquier otro `answer`, comodín o
  `finish` de esa pregunta choca con `already_answered`, `not_current`, `no_question` o `no_game`.
- **Doble envío**: confirmar dos veces → la segunda, 409 `already_answered` (o 404 `no_game` si la partida terminó); el mismo comodín
  dos veces → 409 `lifeline_used`; plantarse dos veces → 404 `no_game`. En todos, la pantalla vuelve a pedir el estado y pinta lo que
  diga el servidor (el patrón `recover`/`resync` de `partida.js`). Nada se cobra ni se gasta dos veces: cada jugada es una transacción
  sobre una copia del estado.
- **Dos pestañas**: mandan el `gameId` y el `seq`; la que va por detrás recibe `not_current` y se pone al día. Si en otro
  dispositivo se ha empezado otra partida, pasa a esa con el aviso «Esta partida ya se cerró en otro dispositivo. ¡Seguimos con la
  que tienes en marcha!» (la vieja se cerró allí, plantada, con lo ganado).
- **Salir nunca deja mejor que plantarse**: `abandon` con `step ≥ 1` hace exactamente lo mismo que `finish` (cobra el último peldaño
  superado; `outcome: 'left'`). Con `step = 0` no hay nada que cobrar: se cierra sin premio y sin contar, como cualquier abandono.
  «Empezar otra» con una Escalera a medias pasa por `abandon`: el aviso de `core/launch.js` ya lo dice («te plantas ahí y te llevas lo
  que tienes ganado»).
- **Partida abandonada**: sin actividad durante `inactivityMs` (30 minutos en este modo: no hay reloj y se puede pensar; decisión del
  diseño, §6.3) el barrido la cierra como plantada en el último peldaño superado (`outcome: 'left'`, `expired: true`). El premio se
  cobra en ese momento y el final queda en `GET /api/games/last`. El niño que la tenía delante, al tocar, ve sus resultados
  («La partida llevaba un buen rato parada, así que se cerró sola. Te quedas con el premio del peldaño 3»); sin peldaños, el aviso
  «se ha cerrado sola». El premio cuenta en el tope del **día en que se cierra**: una partida que se queda abierta de un día para
  otro se cobra contra la hucha del día nuevo (comprobado al cerrar, §10).
- **Cambiar la pregunta gratis no se puede**: no hay «Saltar», ni «Ahora no puedo oír» (no hay sonidos), ni comodines de inventario. La
  única manera de ver otra pregunta es contestar esta. Dejar la partida en la primera pregunta y empezar otra sí da una primera
  pregunta distinta, y ahí no hay nada ganado; pero **los comodines gastados no vuelven por salir**: los que se gasten en una
  Escalera que se deja (o caduca) sin subir ningún peldaño siguen gastados en la siguiente (`user_kv` `'ladder:spent'` =
  `{ day, used }`; la partida nueva nace con ellos en `ladder.used` y en `ladder.carried`). Se acumulan de una a otra y vuelven los
  tres cuando una Escalera **cuenta como jugada** (se sube algún peldaño o se cae en la primera, que deja rastro en historial,
  estadísticas y Repaso) o al cambiar el día de juego. Antes, «¡Despegar! → Llamada a Lumi (y Mitad) → Salir → ¡Despegar!» era un
  oráculo de respuestas gratis y sin rastro: un paquete de profe de 15 preguntas se sacaba entero en menos de 60 vueltas (§10.4).
  La pantalla lo cuenta: el aviso de salir sin peldaños dice «Los comodines que has gastado seguirán gastados en tu próxima escalera
  de hoy», y la escalera siguiente empieza con Lumi diciendo cuáles faltan y por qué. Una partida con comodines que venían gastados
  no da el logro «sin gastar ningún comodín» (`cleanStep` se queda en 0).
- **Dos y tres comodines en la misma pregunta**: §4.5. En cualquier orden, lo más que se consigue es dejar dos respuestas en pie (o que
  Lumi diga cuál es); el público solo vota a las que quedan y no contradice a una Lumi segura.
- **Cuatro imágenes de respuesta**: todo va por posición. «Mitad» tacha botones; las barras del público llevan el número y la forma de
  cada botón; Lumi dice «la 2». El nombre de los dibujos no viaja hasta corregir (`texts` en `result`), igual que hoy.
- **Planeta o paquete con pocas preguntas**, **paquetes del profe** y **dificultades apagadas**: §4.3.
- **Tope diario**: §4.8. La pantalla usa `ladder.coinsLeftToday` para no prometer de más: «Te llevas 44 monedas» pasa a ser «Te llevas
  20 monedas: hoy no caben más en tu hucha» si es el caso, y la pantalla de preparar ya avisa con la hucha llena.
- **Automática y techo por curso**: §4.3 (la tabla es la del curso; 3.º-4.º no ven Experto).
- **El profe apaga el modo con una partida en marcha**: se termina, como en los demás modos (lo apagado se comprueba al crear).
- **Reinicio del servidor**: la partida se recupera con sus comodines gastados y lo que enseñaron. **Al apagarse** de forma
  ordenada, el servidor **aparta** las partidas de los modos que piden versión de pantallas (`MODE_RULES[modo].views`: hoy, la
  Escalera): salen de `solo_games` y esperan en `app_kv` `'solo:parked'` (`parkNewModes` en `services/games.js`); **al arrancar
  vuelven** a `solo_games` antes de cargar (`unparkNewModes`). En un reinicio normal no se nota: se hace al final del todo
  (`registry.onLastClose`, sin HTTP ni WebSockets), y la limpieza de fotos y sonidos del arranque mira también las apartadas.
  Sirve para la **vuelta atrás**: la
  versión anterior carga todo `solo_games` y, con una Escalera (que no conoce), daba error 500 al pedirla, no dejaba empezar otra
  partida y la borraba sin premio al dejarla o al caducar; apartada, ni la ve ni la toca. Si al volver su jugador tiene otra
  partida en marcha (la empezó con la versión anterior), la Escalera sigue apartada: vuelve en el primer barrido en que quede
  libre y, si para entonces ha caducado, se cierra ahí como plantada y cobra. Las de cuentas borradas se descartan; también una
  copia de una partida que ya está en marcha o ya se cobró (dos servidores encendidos a la vez sobre los mismos datos), para no
  pagarla dos veces. Las de un modo que esta versión no conozca siguen esperando. Si el servidor se cae sin apagarse, las partidas se quedan en `solo_games`, como antes (docs/DEPLOY.md §9.2).
- **Una pestaña con la versión anterior**: no conoce el modo. Al pedir cualquier pantalla recibe «Hay una versión nueva del juego»
  (§4.14). Si ya tenía en memoria la pantalla de partida y el jugador ha empezado una Escalera en otro dispositivo, la pintaría como
  una partida con reloj (y mandaría respuestas vacías sin parar): por eso `GET /api/games/current` lleva `views` (la versión de las
  pantallas de quien pregunta) y, con una Escalera a medias, sin `views` o con una menor que `MODE_RULES.ladder.views` (4) contesta
  409 `client_outdated`, que esa pantalla ya convierte en el mismo aviso. No le cuesta nada: la partida sigue igual. Tampoco puede
  **dejarla** («Dejarla» en «Jugar», «Empezar otra»): su aviso dice «se pierde lo que llevabas» y aquí dejarla es plantarse y cobrar,
  así que `abandon` sin `views` (o menor que 4) contesta lo mismo, 409 `client_outdated`, y la partida sigue intacta.

### 4.10 Misión y logros nuevos

Sin tocar los que hay. La misión no se reparte con el modo apagado (`requires.modes`).

| Qué | id | Texto | Meta y premio | Cómo se mide |
|---|---|---|---|---|
| Misión diaria (grupo `modos`) | `d-escalera-5` | «Sube 5 peldaños en una partida de Escalera estelar» | 5 · 50 monedas y 40 XP | `kind: 'max'`, `ladder_end: (d) => d.step`, `requires: { modes: ['ladder'] }` |
| Logro (`modos`) | `escalera-peldanos` | «Rumbo a las estrellas» — «Sube N peldaños en una partida de Escalera estelar.» (con 15: «Llega a la cima de la Escalera estelar.») | 5 → 60 · 10 → 150 y 1 gema · 15 → 400 y 4 gemas | `max(best_correct:ladder, ach:ladder_best)`; eventos `ladder_end` y `game_end` |
| Logro (`modos`) | `escalera-sin-comodines` | «Por mis propios medios» — «Sube 10 peldaños de la Escalera estelar sin gastar ningún comodín.» | 1 → 200 y 2 gemas | contador `ach:ladder_clean` (a 1 si `cleanStep ≥ 10`) |
| Logro (`modos`) | `escalera-cimas` | «Vecino de la cima» — «Llega a la cima de la Escalera estelar N veces.» | 2 → 200 y 2 gemas · 5 → 400 y 4 · 15 → 1000 y 10 | contador `ach:ladder_tops` (suma 1 si `top`) |

En `services/achievements.js`, `counterUpdates.ladder_end` mantiene `ach:ladder_best` (máximo de `step`), `ach:ladder_tops` y
`ach:ladder_clean`. En el cliente: iconos en `logros/iconos.js` (`flecha-arriba`, `estrella`, `corona`) y `['escalera', 'flecha-arriba']`
en los iconos de misión de `resultados/textos.js`.

### 4.11 El profe y la base de datos

- **Interruptor**: `'ladder'` está en `CONTROL.switchableModes` (después de Supervivencia). Con eso el servicio `control` ya lo guarda,
  lo lista en `GET /api/teacher/control`, lo avisa por WebSocket y `control.assertMode` lo comprueba al crear la partida
  (403 `locked`, `reason: 'mode_off'`). La fila del panel ya existe (`panel-profe.js`). Apagado: no sale en «Jugar», no se reparte su
  misión y nadie pierde su récord.
- **Migración 510: no hace falta.** El modo es texto libre en `game_history.mode` y `solo_games.mode` (sin `CHECK`), el estado es
  JSON, el récord y los logros son contadores de `user_counters`, y lo propio de cada partida va en `game_history.meta`. Si al
  implementar hiciera falta una, sería la 510.
- Las estadísticas del alumno y del profe, el historial y las preguntas vistas salen de `activity.recordAnswer` y `recordGame`, sin cambios.

### 4.12 Pantallas

**Ruta**: no hay ruta nueva. `#/partida` sigue siendo la única puerta (así valen «Continuar», la banda de partida a medias y
`resumeGame`). `partida.js`, al saber qué partida es (lo lanzado o `GET current`), si `game.mode === 'ladder'` entrega la pantalla a
`views/escalera/juego.js` con lo ya cargado. **Los módulos del modo van en la subcarpeta `views/escalera/`**: el servidor solo deja
pasar `/js/views/<archivo>.js` si llevan `?v=` (`server/index.js`), y un `import './escalera.js'` desde otra pantalla recibiría el
aviso de versión antigua.

**Fases del cliente**: `loading → intro → question (sin marcar | marcada) → suspense → feedback → …` y `ended`.

1. **Pregunta**: Lumi la presenta. Los cuatro botones de siempre; tocar uno lo **marca** (se puede cambiar o quitar). Con una marcada
   se enciende **«¡Confirmo!»**. A la vista: los tres comodines (gastados, en gris), «Me planto» (desde la 2.ª) y la escalera.
2. **Confirmar**: `POST answer`. Se bloquea todo y empieza el **suspense**: `LADDER.suspenseMs[tramo]` contados desde el toque (si la
   red tarda, no se suma). Con «menos movimiento», sin espera ni redoble.
3. **Acierto**: se revela, la nave sube un peldaño, Lumi lo celebra (más en las estaciones), se ve la explicación y quedan
   «Siguiente pregunta» y «Me planto». **Fallo**: se revela con cariño, la nave baja a la estación, se dice lo que se lleva y
   «Ver resultados». **Cima**: fiesta y «Ver resultados».
4. **Me planto**: confirmación clara («¿Te plantas aquí? Te llevas 44 monedas. Si sigues y fallas, te quedarías con 15.» ·
   «Sí, me planto» / «Sigo jugando»). **Salir o pausa**: el mismo aviso, porque salir es plantarse; con 0 peldaños, «Si sales ahora,
   la partida se cierra sin premio.»

**Dónde va cada cosa**: en ordenador, tableta apaisada y pizarra, la pregunta y las respuestas a la izquierda y la escalera entera a la
derecha (15 arriba, 1 abajo; cada peldaño con su número y su premio; estaciones y cima con su dibujo; los superados, encendidos; la
nave en el actual), con Lumi y su bocadillo. En móvil y tableta de pie, la escalera se pliega en una barra («Peldaño 6 · llevas 32 ·
ahora 40 · estación 25») que abre la escalera entera. Tiene que caber sin tapar las respuestas en 390×844, 820×1180, 1366×768 y 1920×1080.

**Lo que se concretó al hacer las pantallas** (cambios pequeños respecto a lo de arriba; §6.10):

- **Lumi presenta en una tira** (Lumi pequeña y su bocadillo) encima de la pregunta, en todos los tamaños, en vez de la mascota
  grande del lateral: a la derecha va la escalera y en móvil no hay lateral. Su respuesta a la «Llamada a Lumi» se queda fija en ese
  bocadillo hasta confirmar. Los gestos de Lumi en cada momento salen de `LADDER_LUMI` (§4.13).
- **No hay cuenta atrás 3-2-1** al empezar (no hay reloj): Lumi saluda 1,3 s (nada con «menos movimiento») y sale la primera pregunta.
- **Al marcar con una tecla, el foco pasa a «¡Confirmo!»**; Intro o Espacio sobre la respuesta marcada la confirman. `P` también abre
  la pausa.
- **Tras corregir se oculta el panel del público**, para dejar sitio a la explicación.
- **Salir con «atrás» o «Dejarla»** con algún peldaño: tras el aviso («te plantas en el peldaño N. Te llevas X monedas»), se enseñan
  los resultados en vez de volver a la pantalla anterior.
- **Preguntas con imagen**: en pantallas anchas y bajas, la tarjeta a la izquierda y las respuestas a la derecha; el público, si se
  usa, en una fila debajo.
- **Cabecera**: sin anillo de tiempo; «Escalera estelar · Sin reloj: piensa con calma» y, a la derecha, «Llevas N». El premio de la
  pregunta en juego va en un chip de la tarjeta («Peldaño 7: 40 monedas»).

**Lo que se cambió tras las pruebas de juego** (§9):

- **La pantalla mide si cabe** (`fit()` en `juego.js`): si la pregunta entera, con «¡Confirmo!», no cabe en la ventana, la pantalla se
  recoge por pasos (`data-fit` 1-3 en `.esc`, estilos en `escalera.css`). 1: ceden las etiquetas de la tarjeta y, con el público a la
  vista, el bocadillo de Lumi (salvo que tenga su respuesta a la llamada). 2: **el público pasa a dos filas de barras tumbadas**,
  colocadas como las respuestas (1 y 2 arriba, 3 y 4 abajo), y respuestas y dibujos se aprietan. 3: botones de abajo más bajos y la
  letra un punto menor. Se mide al pintar la pregunta, al usar un comodín y al cambiar el tamaño de la ventana; dentro de una pregunta
  solo se recoge más, nunca da saltos atrás. Así cabe en los cuatro tamaños de §2 también con imagen, con el público y con texto
  grande, y en un portátil con las barras del navegador (1366×657). No se mide mientras la pantalla está entrando (su animación
  la hace medir de más): se mide al terminar de entrar (arreglo del cierre, §10).
- **Móviles pequeños** (360×640, 375×667): la página puede ser algo más alta que la pantalla. Al marcar una respuesta, la página baja
  sola lo justo para que «¡Confirmo!» se vea entero, y las cuatro frases de Lumi al marcar nombran el botón.
- **Cabecera, escalera y barra dicen lo que hay a la vista**: mientras se lee la corrección de la pregunta N siguen en N («N / 15»,
  ningún peldaño «ahora», barra «Peldaño N · llevas X · siguiente Y · estación Z»); pasan a N + 1 cuando sale la pregunta. Al
  terminar, la barra dice con qué se termina («Peldaño 5 · te llevas 25») y el contador no retrocede (al caer se queda en la fallada).
- **Al pasar de pregunta**, las respuestas nuevas salen cuando la tarjeta ya enseña su pregunta (antes se podían tocar con el
  enunciado anterior aún a la vista, sobre todo en tabletas lentas).
- **El público** se rotula «De cada 100 habitantes de la galaxia, han votado así» (los números se entienden sin saber qué es un
  tanto por ciento); siguen viéndose los porcentajes.
- **«Me planto» sobre una estación** (peldaños 5 y 10): «Estás en una estación espacial: si sigues y fallas, te llevas lo mismo.
  ¡Seguir no te cuesta nada!», en vez de «si sigues y fallas, te quedarías con…» (que era la misma cantidad).
- **Voz**: se leen también el aviso de plantarse, el de salir, lo que dice Lumi al plantarse y lo que avisa al presentar (el comienzo,
  «si aciertas esta, llegas a una estación», la última). Un fallo de la voz no deja la partida sin botón (`core/tts.js` lo aguanta
  todo y el botón sale antes de hablar).
- **Teclado**: tras gastar un comodín, el foco pasa a la primera respuesta en pie (o a «¡Confirmo!» si hay una marcada).
- **El altavoz** de la tarjeta va por encima de lo que tenga debajo; en móvil, a la izquierda (a la derecha se pisaba con la insignia
  ✓/✗ de la primera respuesta). Los rótulos «Estación» y «La cima» de la escalera caben enteros en tableta girada. En pantallas
  anchas, **al corregir el altavoz se aparta hacia la izquierda**: la insignia ✓/✗ de la respuesta de la derecha asoma justo
  debajo y quedaba medio tapada (arreglo del cierre, §10).
- **Resultados**: en este modo la cuarta ficha es «Comodines 1 / 3», no «Tiempo medio» (no hay reloj); los números de la escalera en
  pequeño miden al menos 12 px. Las respuestas solo parten con guion las palabras largas (10 letras o más).

**Otras pantallas**: tarjeta del modo en «Jugar» con el récord («Récord: peldaño 9»); `#/jugar/ladder` reutiliza la de preparar
(reglas, planetas, dificultad con «Las 15 preguntas son de nivel…» o, en Automática, «empieza en… y sube cada 5 preguntas», «Sin reloj», los tres comodines del modo en vez del inventario,
«Premio de la cima: N monedas», aviso si un paquete del profe no llega a 15 con `ladderCount`); bloque propio en resultados (peldaño
final, qué pasó y la escalera en pequeño) con los mínimos enganches (`describe`, la línea «Premio de la escalera» de `earnings.ladderCoins`
y el hueco del bloque); Ayuda; fila del Panel del profe.

**Palabras del modo**: «Escalera estelar», «peldaño», «estación espacial», «la cima», «¡Confirmo!», «Me planto», «Mitad», «El público»
(«los habitantes de la galaxia»), «Llamada a Lumi». **No se usan**: el nombre del concurso ni juegos de palabras con él («millón»,
«millonario»), «respuesta definitiva», «última palabra», «50:50», «comodín del público», «comodín de la llamada», letras A-D en las
respuestas, ni atril, focos o plató.

**Accesibilidad**: teclas 1-4 marcan (otra vez la misma, la quita), Intro o Espacio confirman y pasan a la siguiente, Esc abre la pausa;
comodines y «Me planto» son botones normales, con foco visible y nombre («Mitad: quita dos respuestas que no son. Sin gastar.»). Lectura
en voz alta de la pregunta y las respuestas en pie; lo que dicen Lumi y el público también es texto («La 2: 61 de cada 100»), con
`aria-live` educado. Nada depende solo del color. Con «menos movimiento» no hay espera, ni subida animada, ni confeti.

### 4.13 Arte: `public/js/art/escalera.js` y `public/js/art/escalera.css`

El módulo ya existe con dibujos **provisionales**: las pantallas pueden usarlo hoy. «Arte» cambia los dibujos y las animaciones; los
nombres, los parámetros y lo que devuelven **no cambian**. No se reexporta desde `art/index.js`: se importa directamente.

| Exporta | Devuelve | Para qué |
|---|---|---|
| `LADDER_ART_CSS` | `'/js/art/escalera.css'` | la pantalla hace `await useCss(LADDER_ART_CSS)` |
| `ladderIcon({ size = 24, title })` | `<svg>` 48×48 | icono del modo |
| `lifelineIcon(id, { size = 40, used = false, title })` | `<svg>` 48×48 | `id`: `'half'` (un planeta en dos mitades), `'crowd'` (tres habitantes), `'lumi'` (antena con ondas). `used`: gastado |
| `stationEl({ size = 56, lit = false, animated = false, title })` | `<svg>` 96×64 | estación espacial (peldaños 5 y 10). `lit`: ya alcanzada |
| `summitEl({ size = 72, lit = false, animated = false, title })` | `<svg>` 96×96 | la cima (peldaño 15) |
| `climberEl({ size = 44, animated = false, title })` | `<svg>` 48×56 | la nave que marca el peldaño actual (mira hacia arriba) |
| `citizenEl(i, { size = 48, mood = 'idle', animated = false, title })` | `<svg>` 48×56 | habitante n.º `i` (0 … `CITIZENS − 1`; siempre el mismo personaje para el mismo `i`). `mood`: `'idle' \| 'think' \| 'vote' \| 'cheer'` |
| `CITIZENS`, `CITIZEN_MOODS`, `LIFELINE_ICONS` | `6`, listas | |
| `ladderCardEl({ size = 200, animated = false, title })` | `<svg>` 200×200 | ilustración de la tarjeta del modo en «Jugar» (la nave salta de plataforma en plataforma hacia la estrella) |
| `rungEl({ size = 56, lit = false, current = false, animated = false, title })` | `<svg>` 96×40 | peldaño normal: una plataforma flotante. `lit`: superado; `current`: el que se juega (dorado) |
| `crowdEl({ size = 240, mood = 'idle', moods, animated = false, title })` | `<svg>` 240×150 | los seis habitantes en su grada flotante (`moods`: uno por habitante) |
| `recordMedalEl({ size = 48, step = 0, animated = false, title })`, `recordTier(step)` | `<svg>` 120×150 | medalla del récord: sin récord · 1-4 bronce · 5-9 plata · 10-14 oro · 15 cima; estrellitas en la cinta por tramo superado |
| `LADDER_LUMI` | `{ intro, ask, marked, suspense, right, station, summit, fall, walk, calling, sure, discard, unsure }` | qué gesto de Lumi (los de `mascot.js`) va con cada momento |
| `LADDER_SFX` | `{ mark, confirm, suspense, right, station, summit, fall, walk, lifeline, half, crowd, lumi }` | nombre del efecto de `sfx.js` para cada momento: `sfx.play(LADDER_SFX.confirm)` |

`rungEl`, `stationEl` y `summitEl` miden 96 unidades de ancho: con el mismo `size` se apilan en una columna. **`lit` cambia el dibujo,
no solo el color** (ventanas y baliza de la estación; la estrella de la cima duerme hasta que se llega): quien las enciende vuelve a
pedir la pieza con `lit: true`, no basta con poner una clase. El comodín gastado (`used`) se apaga además con un filtro gris en el
CSS, y la pantalla lo dice con texto («Gastado»).

Reglas del arte del juego: `<svg class="tg-art …">` hecho con `art/core.js`, sin `style` en línea ni `<style>` (CSP), `aria-hidden`
salvo que se pase `title`, `size` = número, cadena CSS o `null`; animaciones solo con clases `tga-esc-*` en `escalera.css`, que respetan
«menos movimiento». Lumi es la de siempre (`createMascot`). Hoy `LADDER_SFX` apunta a efectos que ya existen; si hace falta alguno
propio (el del suspense, por ejemplo), «arte» lo añade al final de `audio/sfx.js` y cambia el nombre en `LADDER_SFX`: las pantallas no
se enteran. Al cerrar no se ha creado ninguno: subir = `correct`, estación = `levelUp`, caer = `lose`, plantarse = `coinRain`, cima =
`win` y suspense = `chestDrum` (el redoble del cofre; §6.11). Nada de música ni efectos que recuerden a un concurso: la paleta sonora del juego (pentatónica, timbres redondos).

### 4.14 `VIEWS_VERSION`

**Queda en '4'** (`shared/version.js`). El diseño la subió de '2' a '3'; mientras se hacía este trabajo se publicó el Camino de
niveles, que también lleva la '3', así que al juntar se ha aplicado la regla de abajo (el mayor + 1): con la '3' en los dos lados, una
pestaña abierta con el juego publicado habría pedido las pantallas nuevas sin recibir el aviso y se habría roto (comprobado, §8).
**Al unir esta rama con la publicada, `VIEWS_VERSION` tiene que quedar en '4'** (o más, si entretanto se publica otra subida) y
`MODE_RULES.ladder.views` igual que ella. Se sube porque las pantallas usan cosas que una pestaña abierta con la versión
anterior no tiene en memoria: `LADDER`, `SOLO_MODES.ladder` y las funciones `ladder*` de `shared/constants.js`, el módulo de arte
nuevo, lo que «pantallas» añada a `ui/` y los efectos que «arte» añada a `sfx.js`. Esa subida vale para **todo** lo de esta rama: no hay
que volver a subirla por cada cambio mientras no se haya publicado. Habrá que subirla otra vez si, **después de publicar** la
Escalera, una pantalla empieza a usar algo nuevo de `core/`, `ui/`, `art/`, `audio/` o `shared/`; y al juntar con la otra rama que
también la sube, queda el mayor + 1.

## 5. Reparto del trabajo

Tres partes que avanzan a la vez. Cada una toca **solo** sus archivos. Lo compartido lo ha dejado fijo el diseño y **no se toca**; si
a una parte le falta algo de ahí, lo anota y lo pide. Para no pisarse en este documento, cada parte deja sus notas de cierre en
`pruebas/<parte>/NOTAS.md` (lo que cambia respecto a §4, lo comprobado y lo que queda), y al cerrar se traen aquí.

**Ya hecho por el diseño (fijo)**: `shared/constants.js` (§4.1) · `shared/version.js` ('3'; al juntar, '4': §4.14) · `public/js/core/launch.js` (aviso de
Escalera a medias y aviso `ladder_lowered`) · la fila del Panel del profe en `public/js/views/panel-profe.js` (sin ella el panel se
rompía al añadir el modo; «pantallas» puede pulirla) · `public/js/art/escalera.js` y `.css` provisionales (§4.13) ·
`tests/unit/escalera-contrato.test.js` · `docs/CONTROL.md` (lista de modos que se apagan).

### 5.1 «servidor»

Archivos: todo `server/` y los tests de servidor.

- `server/services/solo/rules.js`: `MODE_RULES.ladder`, `LADDER_RULES`.
- `server/services/solo/ladder.js` (nuevo): las reglas puras de los comodines (`half`, `crowd`, `lumi`) y del final (§4.5, §4.4).
- `server/services/soloEngine.js`: lo de §4.4. · `server/services/solo/views.js`: `game.ladder`, `question.lifelines` (§4.7).
- `server/services/games.js`: `SETUPS.ladder` (plan, mínimo, bajada de tabla con paquetes del profe), `useLifeline`, `answer` sin
  `null`, `finish` y `abandon` del modo, caducidad, `ENDINGS.ladder`, `finalize` (§4.8).
- `server/routes/games.js`: `POST /current/lifeline`. · `server/services/powerups.js`: mensaje del modo.
- `server/services/events.js` (`ladder_end`), `server/data/missions.js`, `server/data/achievements.js`,
  `server/services/achievements.js` (§4.10). · `server/services/customPacks.js`: `ladderCount`.
- Tests: `tests/unit/escalera-*.test.js` (menos el de contrato) y `tests/integration/escalera-*.test.js`; los kits de `tests/` que
  necesite. Tienen que cubrir todos los casos de §4.9.
- Documentos: `docs/API.md` (§10), `docs/SPEC.md`, `docs/ARCHITECTURE.md`.

### 5.2 «pantallas»

Archivos: `public/js/views/`, `public/css/`, `public/js/ui/` (solo añadir: que `AnswerGrid` admita marcar y cambiar sin romper el uso
de hoy) y, si hiciera falta una ruta, `public/js/core/routes.js` (el diseño dice que no).

- `public/js/views/escalera/` (nuevo: `juego.js`, `textos.js`, las piezas que hagan falta) y `public/css/views/escalera.css`.
- `public/js/views/partida.js`: solo el desvío al modo (§4.12). `partida/textos.js`: icono y nombre del modo.
- `modos.js`, `modos/comun.js`, `preparar.js` (y sus CSS): tarjeta, récord, preparar.
- `resultados.js`, `resultados/textos.js` (enganches mínimos) y `resultados/escalera.js` (nuevo, el bloque del modo).
- `ayuda.js`, `panel-profe.js`, `logros/iconos.js`, `inicio.js` si nombra el modo en la banda de partida a medias.
- Mientras «servidor» no esté, se trabaja contra las formas de §4.6-§4.8 (una maqueta en `views/dev-maqueta-*.js` vale).
- Capturas en los cuatro tamaños de §2, con y sin «menos movimiento» y con texto grande. Documento: `docs/CLIENT.md`.

### 5.3 «arte»

Archivos: `public/js/art/escalera.js`, `public/js/art/escalera.css`, `public/js/audio/sfx.js` (solo añadir efectos al final, si hacen
falta) y la galería `public/dev/art.js` / `art.html` / `art.css` para enseñarlo (sección «Escalera estelar», `/dev/art.html?only=escalera`). Sin recursos externos (todo dibujado y sintetizado aquí; si
entrara alguno, a `docs/CREDITOS.md`). Entrega las piezas de §4.13 con su aspecto definitivo, a los tamaños en que se usan (de 24 px en
un chip a 300 px en la pizarra), con y sin animación.

## 6. Decisiones del diseño que conviene que confirme el dueño

1. **Puntos al caer**: los de la estación a la que se cae, igual que las monedas (§2 dice «los del peldaño alcanzado»). El récord
   «peldaño más alto» sí guarda hasta dónde se llegó. La otra lectura (puntuar el peldaño más alto aunque se caiga) quitaría a
   «Me planto» su sentido para la clasificación.
2. **Salir es plantarse**: dejar la partida por el menú, por «Empezar otra» o cerrando, con algún peldaño superado, cobra ese peldaño.
   Es lo que pide «nunca deja mejor que pulsar Me planto», llevado también a «ni peor».
3. **Media hora** sin tocar nada cierra la partida como plantada (los demás modos, 15 minutos).
4. **«Partida sin ningún fallo»**: plantarse con 8 peldaños o más, o hacer cima, cuenta para las misiones y logros de partidas
   perfectas (la regla de todos los modos). No da el bonus de 25 monedas.
5. **Quien falla pronto se lleva poco**: antes de la primera estación, nada de monedas (sí experiencia). Es la mecánica pedida; con
   las cuentas de §4.1, a un jugador medio le rinde menos que una Partida rápida y a uno muy bueno, más.
6. **Las respuestas se nombran por número y forma** («la 2»), como los botones del juego, no con letras.
7. **Con solo paquetes del profe la tabla puede bajar** (§4.3), para que la dificultad elegida no pague más de lo que el paquete da.
8. **Lumi y el público**: los porcentajes de §4.5. Con dos respuestas en pie, si Lumi no la sabe, lo dice y no da pista.
9. **Después del público, «Mitad» y Lumi no tachan a la incorrecta más votada** (§4.5). Sin esta regla, usar el público y luego
   «Mitad» decía la respuesta dos de cada tres veces.
10. **Cuatro cambios de pantalla respecto al diseño** (§4.12): Lumi presenta en una tira sobre la pregunta, no hay cuenta atrás
    3-2-1, al marcar con tecla el foco pasa a «¡Confirmo!» y tras corregir se oculta el público. Son pequeños y fáciles de cambiar.
11. **El suspense suena con el redoble del cofre** (`chestDrum`, un efecto que el juego ya tenía). Un redoble antes de revelar es lo
    que más puede recordar a un concurso: si el dueño lo prefiere más neutro, se cambia solo `LADDER_SFX.suspense` (silencio o `tick`).
12. **Arte**: la medalla del récord cambia de metal por tramos (bronce 1-4, plata 5-9, oro 10-14, cima 15); la estrella de la cima
    tiene cara (dormida hasta que se llega); Lumi «duda» con su gesto `sad-soft` (no hay uno propio de duda).
13. **La tabla que baja con paquetes del profe** (§4.3) pasa además por las dificultades encendidas: si el paquete sostiene Media y
    el profe la tiene apagada, se juega la tabla de Fácil. El aviso sale en singular con un solo paquete.
14. **La misión nueva entra en el reparto diario**: desde el día siguiente a publicar, a algunos jugadores les tocarán misiones
    distintas de las que les habrían tocado. Las ya repartidas no cambian.
15. **El público también puede acertar por poco** (§4.5): sin eso, quien se fijara en la ventaja sabía siempre la respuesta. Seguir
    a la más votada sigue acertando 95 / 88 / 78 / 68 %; lo que cambia es que un público igualado ya no quiere decir «es la segunda».
    En Experto, 8 de cada 10 votaciones salen igualadas.
16. **Para «Juega N partidas», una Escalera cuenta desde el primer peldaño subido** (§4.8). Caer en la primera pregunta sigue en el
    historial y las estadísticas, pero no avanza esas misiones. En Supervivencia ya se podía (y se puede) contestar una y «Terminar»;
    no se ha tocado, porque las misiones que había no se cambian.
17. **Automática con el nivel del curso apagado**: se juega el plan de la tabla a la que baja (§4.3).
18. **El tiempo de pensar no dispara el «tiempo medio»** de las estadísticas (§4.8): cada respuesta de la Escalera entra, como
    mucho, con el tiempo de una partida con reloj.
19. **Una pestaña con la versión anterior no puede dejar una Escalera a medias** (§4.9): se le pide recargar.
20. **Los comodines gastados no vuelven por salir sin subir ningún peldaño** (§4.9): siguen gastados en la Escalera siguiente, hasta
    que una cuente como jugada o cambie el día. §2 dice «tres comodines por partida» y también que no se pueda «ver una pregunta y
    cambiarla gratis»; las dos cosas chocaban aquí y se ha seguido la segunda. La otra salida era que dejar una Escalera sin peldaños,
    con algún comodín gastado, contara como caer en la primera.

## 7. Lo comprobado al diseñar

Guiones en `pruebas/diseno/` (fuera del repositorio):

- `numeros.mjs`: las tablas de §4.1 y §4.2 frente a la Partida rápida, y las monedas esperadas.
- `publico.mjs`: referencia de los tres comodines; 20 000 tiradas por dificultad y por respuestas en pie sin romper ninguna regla.
- `cuenta-preguntas.mjs`: preguntas de cuatro opciones y sin sonido por planeta y dificultad (de 81 a 116 en cada una).
- `humo.mjs`: servidor real y navegador. El Panel del profe enseña y apaga «Escalera estelar», «Jugar», preparar, Ayuda e Inicio abren
  sin errores, el arte provisional dibuja sus 16 piezas, y una pestaña de la versión 2 recibe el aviso de versión nueva.
- `tests/unit/escalera-contrato.test.js` (en el repositorio): 5 pruebas sobre las constantes compartidas.

## 8. Lo comprobado al juntar las tres partes

Guiones en `pruebas/integrar/` (fuera del repositorio; notas en su `NOTAS.md`), contra el servidor de esta carpeta con los 23 planetas
de verdad y Chromium:

- `juega.mjs`: nueve escaleras enteras jugadas en la pantalla (cima; fallo en la 2.ª, la 7.ª y la 12.ª; plantarse en el 6 y en el 11;
  los tres comodines repartidos y los tres en la misma pregunta, en dos órdenes). En cada pregunta se compara lo que se ve (peldaño,
  «Llevas», premio en juego, «te llevas seguro», los 15 premios, comodines, «Me planto», tachadas, votos, frase de Lumi) con lo que dice
  el servidor; al final, el bloque de resultados, el desglose, los puntos, el récord y **las monedas que entran en la cuenta**.
- `tope.mjs`: el tope diario de verdad (caben 20 monedas y se ganan más), al plantarse y al caer.
- `tablas.mjs`: lo que promete «preparar» (cómo sube la dificultad y el premio de la cima) frente a la tabla y el plan del servidor, por
  curso y dificultad y con dificultades apagadas por el profe.
- `otros.mjs`: «Dejarla» desde Jugar, reanudar ya corregida en otro dispositivo, «empezar otra» con una Escalera a medias y la barra
  espaciadora.
- `pestana-vieja.mjs`: una pestaña abierta con el juego publicado frente al servidor nuevo (§4.14 y §4.9).
- `tests/integration/escalera-a-medias.test.js` (en el repositorio): lo que se añadió al servidor al juntar.

Lo que se arregló al juntar: lo que la pantalla decía que te llevabas al cerrar la partida con la hucha del día casi llena (§4.7); las
estaciones y la cima no se encendían en la escalera (§4.13); el aviso de «Dejarla» sin peldaño ni premio (§4.6); la versión de las
pantallas (§4.14) y la partida en curso para una pestaña anterior (§4.9); la frase de «preparar» cuando la dificultad solo sube una vez;
y la barra espaciadora, que `core/keys.js` registraba mal.

## 9. Lo arreglado tras las pruebas de juego

Tres probadores jugaron el modo (reglas, ordenador y móvil) y encontraron 27 fallos. Guiones y registros de los arreglos en
`pruebas/arreglar/` (fuera del repositorio; `NOTAS.md`); tests nuevos en `tests/integration/escalera-arreglos.test.js`.

**Servidor**

- **El público delataba la respuesta** a quien se fijara en la ventaja (acierto: 12-61 puntos; fallo: 2-9, sin cruzarse nunca). Ahora,
  acertando, también puede ganar por poco (§4.5, §6.15). Comprobado con 20 000 tiradas por dificultad y por cada uno de los 15 órdenes
  de comodines: «si van igualadas, la segunda» acierta menos que seguir a la más votada en todos.
- **`ladderCount`** cuenta solo las dificultades encendidas (§4.3). · **Automática con su nivel apagado** (§4.3, §6.17).
- **«Juega N partidas»** no se completa con partidas de un toque fallado (§4.8, §6.16). · **Tiempo medio** (§4.8, §6.18).
- **`abandon` pide `views`** con una Escalera en marcha (§4.6, §6.19).

**Pantallas**

- Todas las jugadas llevan `gameId` (§4.6): con dos dispositivos, la pantalla atrasada ya no planta ni contesta en la partida nueva.
- Recargar en el suspense de un fallo o de la cima enseña los resultados (§4.9). · «Atrás» en el suspense no promete un premio que ya
  no existe (§4.9). · Un comodín con la respuesta perdida se enseña (§4.9). · Volver a la pestaña no pisa una jugada (§4.9).
- Todo cabe en 1366×768, 1920×1080, 820×1180, 390×844, 1180×820 y 1366×657, con imagen, público y texto grande (§4.12); en móviles
  pequeños «¡Confirmo!» queda a la vista al marcar.
- Cabecera, escalera y barra, la letra pequeña y los demás detalles de §4.12.

**Lo que no se ha cambiado, y por qué**

- **«Preparar»: el foco nace en «¡Despegar!»**. Es la pantalla común de todos los modos y está pensado así (Intro despega). El selector
  de dificultad queda a una pulsación de Mayús+Tab (medido); las 41 del informe eran hacia delante, dando la vuelta a la página.
- **Una pestaña vieja que termina una Partida rápida empezada antes de publicar ve «Hay una versión nueva»** en vez de sus
  resultados: es el aviso general de versión (la pantalla de resultados nueva no se puede cargar en esa pestaña), no de este modo. La
  partida se cobra; al recargar, «Resultados» pide la última partida al servidor (`GET /api/games/last`). No se ha vuelto a probar.
- **1366×657 con texto grande y una pregunta con imagen**: la página aún mide entre 12 y 110 px más que la ventana (no es uno de los
  cuatro tamaños de §2); al marcar, baja sola hasta «¡Confirmo!».

## 10. Cierre: estado final, ensayo de actualización y lo que queda sin probar

Guiones y registros en `pruebas/cerrar/` (fuera del repositorio; `NOTAS.md`). Las reglas finales son las de §2 con los números de
§4.1 (premios), §4.2 (puntos) y §4.5 (comodines); las decisiones que conviene que confirme el dueño siguen en §6.

### 10.1 Los 27 fallos, vueltos a comprobar

Cada fallo se ha reproducido otra vez como lo describió su probador, con sus propios guiones (copiados a `pruebas/cerrar/reglas`,
`ordenador` y `movil`, cambiando solo los puertos), contra servidores nuevos:

- **Reglas**: 20 000 tiradas × 15 órdenes × 4 dificultades (seguir a la más votada acierta 95 / 88 / 78 / 68 % y «si van igualadas,
  la segunda», 92 / 82 / 69 / 65 %); 9272 escaleras por los servicios (y otras 4232 con el plan de §4.3 al día); 72 trampas por la API; 2500 partidas de
  jugadas al azar (26 289 jugadas, ni una moneda de más); paquetes del profe, cierre a los 30 minutos, reinicio, fugas, misiones
  y partidas de un toque. Tres de esos guiones daban «fallo» por dos cambios hechos adrede en §9 (`abandon` pide `views`; la
  Automática con su nivel apagado): puestos al día, todo bien.
- **Ordenador**: recargas (r1-r10), cortes de red (n1-n7), volver a la pestaña (v1-v3), teclado, voz, texto grande, «menos
  movimiento» y la caza de preguntas que no caben (120 preguntas distintas en 1366×768, 1366×657 y 1920×1080: ninguna sin caber).
- **Móvil**: «atrás» en el suspense, móviles pequeños, cuatro escaleras enteras con toques (360×640, 390×844 y 1180×820), la
  tarjeta con el procesador frenado (0 ms en ×1, ×4 y ×6), resultados y la pestaña con la versión anterior.
- El banco de medidas de §9 (11 preguntas × 9 tamaños × 4 estados × texto normal y grande): 792 medidas, 12 mal, las mismas de
  antes (1366×657 con texto grande).
- Las nueve escaleras de §8, otra vez enteras en portátil y en móvil.

**Lo que seguía mal y se ha arreglado al cerrar**

- **Al recargar con la pregunta a la vista, la pantalla se quedaba recogida del todo** (sin etiquetas en la tarjeta, letra más
  pequeña) aunque sobrara sitio, hasta la pregunta siguiente: se medía durante la animación de entrada, que mide unos píxeles de
  más (§4.12).
- **Dos avisos apilados** al pulsar «atrás» con el de «Me planto» abierto (§4.9).
- **El altavoz tapaba a medias la insignia ✓/✗** de la respuesta de arriba a la derecha al corregir, en pantallas anchas (§4.12); y
  en móvil rozaba la última línea del enunciado cuando llegaba al borde (la tarjeta le deja 5 px más).
- **Una pestaña abierta con la versión anterior podía no abrir «Mis clases» ni la Zona de adultos**: las piezas que esas
  pantallas reparten con `import()` no pasan por el aviso de versión nueva, llegan nuevas y arrastran `modos/comun.js` y
  `escalera/textos.js`, que pedían por su nombre a `/shared/constants.js` (el viejo, en memoria) cosas de la Escalera que no
  tenía. Ahora las piden con `import * as` y se cargan igual; en esa pestaña, sencillamente, la Escalera no está en la lista de
  modos. Comprobado en el navegador con el juego publicado en memoria: antes fallaban 7 piezas de 7; ahora enlazan todas.
  Lo vigila `tests/unit/escalera-pestana-anterior.test.js` (y, tras la unión, el test de enlaces de la versión publicada).

**Lo que se queda como está**: lo de §9 («Lo que no se ha cambiado») y, con texto grande en 1366×768, que al corregir a
«Siguiente pregunta» le quedan 3 px por debajo de la ventana (se ve y se pulsa).

### 10.2 Ensayo de actualización

`pruebas/cerrar/ensayo.mjs`: cuatro arranques seguidos sobre **la misma carpeta de datos**, cada servidor en su proceso. La versión
publicada crea datos como los de verdad (una profe registrada con la contraseña de adultos de prueba, la clase «4.º A», cuatro
alumnos de 1.º, 3.º, 4.º y 6.º con monedas ganadas jugando, deberes mandados, un paquete del profe en la tienda y comprado, y
una Partida rápida a medias); después arranca la versión nueva, después otra vez la publicada y, al final, otra vez la nueva.

**Importante: esta rama sale de antes del Camino de niveles**, que ya está publicado. Puesta tal cual sobre los datos publicados
no pierde nada de la base de datos (mismas 40 tablas y filas, ninguna migración), pero el juego **deja de tener el Camino de
niveles** mientras esté puesta (364 diferencias en lo que ven las cuentas: niveles, avatares de nivel, tienda) y, al volver, la
publicada reparte de golpe los premios de nivel atrasados. **Lo que se publique tiene que ser la unión de las dos**, y el ensayo
que cuenta es el de la unión.

**La unión** (aquí, de prueba, con `pruebas/cerrar/union.sh`; después se hizo de verdad con esta misma receta, §10.4) da cuatro conflictos y
todos tienen arreglo claro:

| Archivo | Qué se hace |
|---|---|
| `shared/version.js` | `VIEWS_VERSION = '4'` (§4.14) |
| `public/dev/art.js` | las dos secciones de la galería, la de la Escalera y la del Camino de niveles |
| `public/js/views/partida/memoria.js` | la función de la publicada (`pendingMemo`; hace lo mismo que `peekMemo`) |
| `public/js/views/partida.js` | lo de la publicada para «la partida terminó mientras recargabas» (`endedMeanwhile`, que ya hace lo de `showEndOfMine`) y, de esta rama, solo el desvío a la pantalla de la Escalera (`handOver`) |

Además, al quedar `VIEWS_VERSION` en '4' hay que **rehacer la foto** que vigila la publicada:
`node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --foto > tests/fixtures/vistas-version.json`. Con eso, la batería
de la unión da 1056 tests y solo falla DEP-1.

**Resultado del ensayo con la unión** (43 comprobaciones bien y 1 aviso, el de la vuelta atrás):

- Arranca sobre los datos publicados sin migraciones; cuentas, cursos, monedas, gemas y experiencia idénticos; las 40 tablas con
  las mismas filas; las cinco sesiones siguen abiertas. Lo único que cambia en lo que ve cada cuenta es lo que la Escalera añade:
  su récord, su fila en las estadísticas, sus tres logros, `ladderCount` en los paquetes del profe y su interruptor.
- **La Partida rápida a medias sigue**: la misma partida, la misma pregunta, y se termina (10/10). Los deberes mandados con la
  publicada se hacen con la nueva.
- **El modo aparece y se juega**: tarjeta en «Jugar», el paquete del profe en «preparar», tres peldaños en la pantalla con el
  ratón; una cima en Automática de 6.º (tabla Difícil, 255 monedas), una caída en la 7.ª (15) y el profe lo apaga y lo enciende.
- **Vuelta a la versión publicada con esos datos**: arranca, las cuentas y las tablas quedan como estaban, ninguna pantalla ni
  ruta falla por las partidas de Escalera del historial, y se puede jugar a lo demás. **Una Escalera a medias no se puede
  seguir ahí**: `GET /api/games/current` da un error 500 y la pantalla dice «No hemos podido cargar la partida»; el niño no puede
  empezar otra hasta que la deja («Dejarla» da un error, pero la cierra) o hasta que caduca a los 30 minutos. En los dos casos
  **se cierra sin premio**: pierde las monedas del peldaño que llevaba. Nada más se rompe y el servidor no se cae. (Arreglado
  después: al apagarse, el servidor aparta las Escaleras a medias y la versión anterior ya no las ve, §4.9 y §10.4.)
- **Otra vez la versión nueva**: la Escalera a medias que nadie tocó sigue en su peldaño, con la misma pregunta, las mismas
  tachadas y el comodín gastado; se acierta, se planta y se cobra.

### 10.3 Lo que no se ha probado

- **Con niños de verdad**: si se entiende «marcar y confirmar», si el suspense gusta o cansa, cuánto dura una partida y cuántas
  monedas por hora saca un jugador (las cuentas de §4.1 usan tiempos supuestos y van sin comodines).
- **Otros navegadores y aparatos**: todo se ha hecho en Chromium sin pantalla. Ni Safari ni Firefox, ni un dedo de verdad en un
  móvil, una tableta o la pizarra, ni el teclado en pantalla, ni las zonas seguras de iPhone.
- **Sonido y voz al oído**: la lectura en voz alta se ha comprobado mirando qué se manda leer, no oyéndola; tampoco se han oído
  los efectos (el redoble del suspense, §6.11). Ningún lector de pantalla.
- **Límites de frecuencia de producción** (las pruebas van con ellos apagados), muchos jugadores a la vez y los modos online o el
  modo clase a la vez que una Escalera.
- **Alto contraste, letra para dislexia y el zoom del navegador**; tamaños de ventana intermedios.
- **Los demás modos en tableta** tras estos cambios (solo se han jugado en 390×844), y sus preguntas de unir, ordenar y escribir.
- **Editar o borrar un paquete del profe con la Escalera en marcha** en la pantalla (lo cubren los tests del servidor).
- **Tiempos reales** de suspense y animaciones en un ordenador lento de clase.
- **Si los dibujos de las respuestas se reconocen por su archivo**: sus direcciones son códigos sin nombre; no se han abierto los SVG.

### 10.4 La unión de verdad, revisada

La unión con la versión publicada (Camino de niveles) se hizo con la receta de §10.2 y la probaron cinco comprobadores (código,
ensayo de actualización, ordenador, móvil y trampas). **Actualizar sale limpio**: los datos, las sesiones, las partidas a medias, las
clases en marcha y los deberes siguen igual, y lo único que cambia es lo que la Escalera añade. De lo que encontraron se ha corregido:

**Graves**

- **Teclado**: con el foco en una respuesta, marcar otra con su número y pulsar Intro confirmaba la que tenía el foco. Ahora, al
  marcar con una tecla, el foco va siempre a «¡Confirmo!».
- **Toques seguidos** (móvil apaisado, 360×640 y 390×844): seguir tocando donde estaba «¡Confirmo!» pasaba de pregunta, marcaba lo que
  cayera bajo el dedo y lo confirmaba; o abría «¿Te plantas aquí?», o gastaba un comodín. Lo que acaba de aparecer bajo el dedo no
  atiende toques un instante, y una racha en el mismo sitio que venía de antes no vale (docs/CLIENT.md, «Toques seguidos»). La
  primera versión del arreglo daba la racha por acabada a los 0,7 s, y tocando de dos en dos o a ritmo irregular se seguía
  perdiendo la partida (2 de 9 rachas en apaisado); ahora espera 1,2 s (§10.5).
- **Oráculo de respuestas gratis**: salir sin ningún peldaño devolvía los tres comodines en la partida siguiente. Ya no (§4.9 y §6.20).
- **Vuelta atrás a la versión publicada**: una Escalera a medias daba error, no dejaba empezar otra partida y se perdía sin premio.
  Ahora el servidor las aparta al apagarse y las devuelve al arrancar (§4.9). Comprobado con las dos versiones de verdad sobre los
  mismos datos. Lo que hay que saber para volver atrás está en docs/DEPLOY.md §9.2.

**Medios y leves**

- Resultados a 1366×768 y 1920×1080 con misiones completadas: «Jugar otra vez» se ve sin desplazar. «Otro modo» e «Inicio», casi
  siempre: con una sola misión y muchos premios quedan a medias bajo el borde (§10.5). En 820×1180 los tres siguen más abajo.
- «Preparar» a 1180×820: «¡Despegar!» cabe entero.
- Lectura en voz alta: al marcar se oye que falta confirmar.
- Al fallar en pantallas bajas, la página se coloca para que se vea la respuesta buena; al llamar a Lumi, para que se vea lo que dice.
- Foco: no se pierde al quitar la marca ni tras «Mitad»; los avisos de plantarse y de salir nacen en «Sigo jugando», y el lector de
  pantalla lee también su texto (`aria-describedby`, en todos los avisos del juego).
- Frases: quien cae antes de la primera estación ya no oye «has llegado muy alto»; al volver sobre una estación, Lumi dice que ese
  premio ya es suyo; tras «Mitad», el bocadillo dice cuáles quedan.
- La celebración no se repite al volver a `#/partida` tras dejar la Escalera desde «Jugar», y recargar mientras llega la última
  partida ya no deja sin resultados (también en los demás modos).
- `ladderCount` dice lo mismo que el servidor cuando todo el paquete es de una dificultad apagada (§4.3); la misión de los cuatro
  días cuenta la Escalera desde el primer peldaño (§4.8).
- Botones de 44 px como mínimo, etiqueta «Lumi dice que es esta» sin tapar la respuesta, escalera abierta en móvil apaisado y dibujo
  de la tarjeta de «Jugar».

**Lo que se ha dejado como estaba** (pasa también en la versión publicada, o pide una decisión)

- **El reloj de las partidas con tiempo sigue corriendo mientras el servidor está apagado** (todos los modos con reloj; la Escalera
  no tiene). Conviene actualizar sin niños jugando (docs/DEPLOY.md §9.2).
- En 360×640, en móvil apaisado y con texto grande, las preguntas largas no caben sin desplazar, igual que en la Partida rápida; en
  390×844, solo la de imagen más larga con el público y Lumi a la vez. El altavoz monta 5 px sobre la primera respuesta en móvil.
- Lector de pantalla, piezas comunes: una respuesta tachada solo se anuncia como desactivada, y al corregir no se dice cuál era la
  buena (lo dice la explicación).
- El logro «Jugón» cuenta las caídas en la primera, como cuenta una Supervivencia de un toque.
- «Camino de niveles» se llama también el panel de los niveles de cada planeta en la Campaña.

### 10.5 Cierre de la unión: estado final

Última revisión, con ojos nuevos, sobre lo que se publica. Guiones y registros en `pruebas/union-cierre/` (fuera del repositorio).

**Cifras**

- **Batería** (en cuatro grupos): 1066 tests, 1064 bien, 0 fallos y 2 saltados. Los saltados son los dos de DEP-1, que piden que otro
  usuario del sistema llegue a la carpeta temporal; lo que prueban es igual que en la versión publicada. Validador: 81 de 81
  archivos y 13 692 preguntas.
- **Ensayo de actualización** desde la versión publicada: 156 comprobaciones, todas bien. Once cuentas, una clase en directo, una sala
  privada y siete partidas a medias; corte de 2 s y otro de 76 s. Nada perdido ni pagado dos veces; las 40 tablas, iguales que en una
  versión publicada reiniciada a la vez con los mismos datos. Incluye la vuelta atrás y el regreso.
- **Fallos graves**, con guiones propios: vuelta atrás y oráculo, 37 de 37; teclado, 16 de 16; 27 rachas de toques en tres tamaños de
  móvil sin perder una partida, abrir «Me planto» ni gastar un comodín. Quien toca deprisa pero una sola vez (7 tandas de 6 preguntas) no
  pierde ningún toque.
- **Partidas enteras en pantalla**: en 1366×768, cima, caída en la 8.ª y «Me planto» en la 7.ª; en 390×844, caída en la 12.ª; y dos
  Partidas rápidas. En cada pregunta, lo que se ve coincide con el servidor; cero errores de consola.

**Lo que encontró esta revisión, ya arreglado**

- Los toques de dos en dos o a ritmo irregular (arriba, en §10.4).
- **Dos servidores a la vez sobre los mismos datos**: si el nuevo arranca antes de que el viejo se apague, el viejo apartaba una copia
  atrasada, y esa Escalera, ya cobrada en el nuevo, volvía en el reinicio siguiente y se podía cobrar otra vez. Ahora esa copia se
  descarta (§4.9; test en `escalera-union.test.js`).

**Si hubiera que volver a la versión anterior** (pasos y avisos en docs/DEPLOY.md §9.2): se puede. Con un apagado normal, las
Escaleras a medias esperan guardadas y siguen donde estaban al actualizar de nuevo; si entretanto han caducado, se cobran una vez. Lo
demás se juega igual. No protege de un apagón seguido de la vuelta atrás: allí esas Escaleras dan error y se pierden sin premio. Si la
profe tenía la Escalera apagada y toca algún interruptor en la versión anterior, al regresar aparece encendida.

**Lo que queda sin corregir** (todo leve, además de lo de §10.4)

- Resultados con muchos premios y una sola misión completada: a 1366×768, «Otro modo» e «Inicio» pueden quedar 40 px bajo el borde, y
  a 1920×1080, 6 px. En 390×844, «Jugar otra vez» puede asomar solo en parte (le faltan 15 px). «Preparar» enseña los tres comodines
  aunque alguno venga gastado (Lumi lo explica en la primera pregunta).

**Lo que decide el dueño**

- La regla de los comodines que no vuelven al salir sin peldaños (§6.20).
- Los premios de los logros en la primera cima: con una cuenta nueva, de 1605 monedas, 225 son de la escalera, 1280 de logros (también
  los generales, como los de racha) y 100 de subir de nivel. Solo pasa la primera vez.
- Si «Jugón» debe contar las caídas en la primera, el nombre repetido «Camino de niveles» y el reloj durante los cortes (§10.4).

**Lo que sigue sin probarse**: lo de §10.3 (niños, dedos de verdad, Safari y Firefox, sonido y lectores de pantalla), y además el
despliegue en el servidor de verdad (todo ha sido en un ordenador de pruebas) y restaurar una copia de seguridad hecha con
Escaleras apartadas.
