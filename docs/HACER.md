# Contestar haciendo: poner el reloj y pagar con monedas

Contrato entre contenido, servidor y pantallas. Dos tipos de pregunta nuevos en los que se contesta **haciendo**: `t: "clock"` («Poner el reloj») y `t: "pay"` («Pagar con monedas»). Se suman a
los de docs/FORMATOS.md y siguen sus reglas en todo lo que aquí no se diga. Los estrenan el Planeta Tictac (`relojes`) y el Planeta Hucha (`dinero`), pero valen en cualquiera.

Fuentes únicas: `shared/hands.js` (qué respuesta vale, corrección, frases, horas y dinero en palabras, agujas, reparto y comprobación) y `shared/formats.js` (tipos, tiempos, capacidad, `answerText`,
`formatErrors`), que se apoya en ella. Nadie copia sus reglas en otro sitio ni escribe una frase de corrección a mano.

## 1. Las cuatro reglas que mandan

1. **Todo son enteros.** Una hora es una **posición**: minutos desde las 12 (0 a 719), o desde las 0:00 en el reloj digital de 24 horas (0 a 1439). El dinero va en **céntimos**. Un decimal no entra ni sale de ningún sitio.
2. **La respuesta es la misma en todas partes.** Ni se baraja ni se traduce: lo que manda la pantalla es lo que se guarda y lo que sale en los informes. `key.order` es siempre `null`.
3. **Lo que hace falta para jugar va en `hands`; lo que hace falta para corregir, en `texts`, y solo al corregir.** `hands` no dice cuántas soluciones hay, ni si se piden «las menos piezas»: eso lo dice el enunciado.
4. **Para corregir hace falta la pregunta, no solo la clave.** Al pagar vale cualquier combinación, así que `key.correct` es un ejemplo: manda `isHandsRight(q, answer)`.

## 2. Contenido

`content/hands-questions/<planeta>.json`: `{ "id": "<planeta>", "questions": [ … ] }`. Ids desde el **501**: `<planeta>-<d>-501` en adelante (001 texto, 101 dibujo, 201 unir/ordenar/escribir, 301 sonido, 401 mapa).
Meta en `relojes` y `dinero`, que llevan `"hands": true` en el manifiesto (§6): 100 por planeta, 25 por dificultad (501 a 525). En los demás planetas no hay mínimo.

**Un planeta puede tener este archivo antes de estar en el manifiesto**: el juego lo ignora y el validador lo comprueba igual («planeta aún sin dar de alta»).

Campos comunes: `id`, `d`, `t`, `q` (hasta 110 caracteres), `x` (hasta 180) y, si hace falta, `img` con su `alt` (docs/IMAGENES.md §2). No llevan `o`, `snd` ni `say`.

### Poner el reloj (`clock`)

| Campo | Qué es |
|---|---|
| `a` | **Siempre una lista** de horas `"H:MM"`, sin cero delante: `["5:20"]`. Varias (hasta 4) si valen varias |
| `face` | `numeros` (si no se pone), `romanos`, `rayas` (sin números), `digital` (12 horas) o `digital24` |
| `step` | De cuánto en cuánto van los minutos: 5 (si no se pone), 15, 30 o 1. En Fácil, nunca 1 |
| `from` | Dónde empieza el reloj. Si no se pone, las 12:00 (0:00 en `digital24`). No puede ser la respuesta |
| `base` + `shift` | Para «dentro de…» y «hace…»: hora de salida (de 0:00 a 23:59) y minutos que pasan, con menos delante si se va hacia atrás. El validador hace la cuenta. **Si hay que echar cuentas desde una hora, se ponen siempre**: con ellos se explica mejor el fallo |

Los relojes de agujas y `digital` van de 1:00 a 12:59: «las 17:35» en uno de agujas es `"5:35"`. `digital24` va de 0:00 a 23:59.

```json
{ "id": "relojes-1-502", "d": 1, "t": "clock", "q": "Pon el reloj a las siete y media.", "step": 30, "a": ["7:30"], "x": "A y media, la larga va en el 6 y la corta queda a mitad de camino entre el 7 y el 8." }
{ "id": "relojes-1-503", "d": 1, "t": "clock", "q": "Pon en el reloj digital la hora que marca este reloj.", "face": "digital", "step": 30, "a": ["4:30"], "img": "reloj:4:30", "alt": "Reloj con la aguja corta entre el 4 y el 5 y la larga en el 6.", "x": "La corta ya ha pasado el 4 y la larga está abajo, en el 6. En un reloj digital, «y media» se escribe 30." }
{ "id": "relojes-2-502", "d": 2, "t": "clock", "q": "Son las 3:40. Pon la hora que será dentro de 50 minutos.", "from": "3:40", "base": "3:40", "shift": 50, "a": ["4:30"], "x": "Con 20 minutos llegas a las 4:00. De los 50, todavía te quedan 30." }
{ "id": "relojes-2-503", "d": 2, "t": "clock", "q": "El tren sale a las 17:35. Ponlo en el reloj de agujas.", "a": ["5:35"], "x": "En un reloj de agujas solo hay 12 horas: a 17 le quitas 12. Para los 35 minutos, cuenta de 5 en 5." }
{ "id": "relojes-3-501", "d": 3, "t": "clock", "q": "El volcán empieza a echar lava a las 18:45 y para 1 hora y 35 minutos después. Pon cuándo para.", "face": "digital24", "from": "18:45", "base": "18:45", "shift": 95, "a": ["20:20"], "x": "Suma primero la hora: las 19:45. De los 35 minutos, 15 son para llegar a en punto. Quedan 20." }
{ "id": "relojes-3-502", "d": 3, "t": "clock", "q": "Pon este reloj de números romanos a las diez menos veinticinco.", "face": "romanos", "a": ["9:35"], "x": "Faltan 25 minutos para las diez: la larga va en el VII y la corta aún no ha llegado al X." }
{ "id": "relojes-4-501", "d": 4, "t": "clock", "q": "Este reloj no tiene números. Ponlo a las ocho y cuarenta y siete.", "face": "rayas", "step": 1, "a": ["8:47"], "x": "La marca del 9 son 45 minutos: la larga va dos rayitas después. La corta está ya cerca del 9." }
{ "id": "relojes-4-502", "d": 4, "t": "clock", "q": "Pon una hora en punto en la que las agujas formen un ángulo recto.", "a": ["3:00", "9:00"], "x": "Un ángulo recto es un cuarto de vuelta. De los 12 números de la esfera, son tres." }
```

- Si valen varias, el enunciado dice «**una** hora» y `a` las lleva **todas**: si falta una, se castiga un acierto.
- Un reloj dibujado (`img: "reloj:…"`) marca la hora de `base` si la hay, y si no la respuesta. En ese caso el `alt` dice **dónde están las agujas**, no la hora. No se pide copiar un reloj de agujas en otro de agujas.

### Pagar con monedas (`pay`)

| Campo | Qué es |
|---|---|
| `a` | Lo que hay que juntar, en céntimos: 3,40 € es `340` (de 1 a 50000) |
| `purse` | El monedero: `"2x2e+1e+50c+3x20c"`, como en los dibujos `dinero:`. Hasta 8 clases de pieza y 24 piezas |
| `pieces` | «Con cinco monedas»: cuántas justas |
| `same: true` | «Iguales»: todas del mismo valor, y dos o más |
| `fewest: true` | «Con las menos monedas posibles». Solo, sin `pieces` ni `same` |
| `cost` + `paid` | «Dale el cambio»: lo que cuesta y lo que te dan. `a` es la resta, y el validador la comprueba. **En las de cambio se ponen siempre** |

Piezas que hay: 1, 2, 5, 10, 20 y 50 céntimos (`c`); 1 y 2 € en moneda y 5, 10, 20, 50, 100 y 200 € en billete (`e`).

```json
{ "id": "dinero-1-501", "d": 1, "t": "pay", "q": "Un cuento de dragones cuesta 6 €. Paga justo.", "a": 600, "purse": "5e+2x2e+2x1e", "x": "Pon primero lo que más vale y cuenta desde ahí. Sin el billete también sale: 2, 4…" }
{ "id": "dinero-1-503", "d": 1, "t": "pay", "q": "Cambia este billete por monedas que valgan lo mismo.", "a": 1000, "purse": "4x2e+4x1e", "img": "dinero:10e", "alt": "Un billete de 10 euros.", "x": "Con las de 2 €, cuenta de dos en dos: 2, 4, 6, 8. Lo que falta, con las de 1 €." }
{ "id": "dinero-2-501", "d": 2, "t": "pay", "q": "Una merienda cuesta 3,40 €. Paga justo.", "a": 340, "purse": "2x2e+2x1e+50c+3x20c+2x10c+2x2c", "x": "Delante de la coma van los euros; detrás, los céntimos. Paga primero unos y después los otros." }
{ "id": "dinero-2-502", "d": 2, "t": "pay", "q": "Paga 1 € con cinco monedas iguales.", "a": 100, "pieces": 5, "same": true, "purse": "2x50c+6x20c+6x10c", "x": "1 € son 100 céntimos. Repártelos entre cinco y sabrás cuánto vale cada moneda." }
{ "id": "dinero-2-503", "d": 2, "t": "pay", "q": "Un helado cuesta 2,60 € y te dan un billete de 5 €. Dale el cambio.", "a": 240, "cost": 260, "paid": 500, "purse": "2e+2x1e+50c+3x20c+2x10c", "x": "Cuenta hacia arriba: primero los céntimos que faltan hasta 3 € y después los euros hasta 5 €." }
{ "id": "dinero-3-501", "d": 3, "t": "pay", "q": "Paga justo 2,80 € con las menos monedas posibles.", "a": 280, "fewest": true, "purse": "2e+2x1e+2x50c+2x20c+3x10c", "x": "Pon la moneda más grande que quepa, mira cuánto falta y repite." }
{ "id": "dinero-4-501", "d": 4, "t": "pay", "q": "Una camiseta de 18 € tiene un 15 % de descuento. Paga justo.", "a": 1530, "purse": "10e+2x5e+2x2e+2x1e+2x50c+2x20c+3x10c", "x": "Calcula el 10 % moviendo la coma. El 5 % es la mitad. Súmalos y quítaselos al precio." }
{ "id": "dinero-4-502", "d": 4, "t": "pay", "q": "Paga 1 € con seis monedas: ni una más ni una menos.", "a": 100, "pieces": 6, "purse": "50c+4x20c+4x10c+4x5c", "x": "Pon la de 50 y quedan otros 50 céntimos para cinco monedas. También se puede sin ella." }
```

- El enunciado dice **todo** lo que se pide: si la pregunta lleva `pieces`, `same` o `fewest`, tiene que leerse en él. El validador no puede comprobarlo.
- La explicación de una que admite varias maneras no dice «hay que poner…», sino «una manera:…».
- Que el error típico se pueda cometer: en las de cambio, que el monedero dé también para el precio; en 3,40 €, que haya céntimos sueltos si se busca el 3,04 €.

### Qué comprueba el validador

`node tools/validate-packs.mjs` (todo), o `--file <ruta>` para un borrador. Las reglas de forma son `handsErrors()`, que también mira el servidor al arrancar; las demás, `handsQuestionErrors()` y `validateHandsPack()`.

- **Errores**: id por debajo del 501; hora que no existe en ese reloj o a la que no se llega con ese salto; `from` igual que la respuesta; cuentas de `base`+`shift` o de `cost`+`paid` que no salen; reloj dibujado que marca otra hora; salto de
  1 minuto en Fácil; monedero sin solución; monedero que se acierta vaciándolo; desde Media, que se conteste con una sola pieza (menos en las de cambio); «las menos piezas» con una sola forma de pagar; un solo tipo de pieza sin
  `pieces`; dinero mal escrito («3.40 €», «3,4 €», «3€»); la misma pregunta repetida (mismo enunciado, dibujo, respuesta y monedero).
- **Avisos**: `alt` que dice la hora; euros con céntimos en Fácil; la misma respuesta más de 2 veces, o el mismo monedero más de 2, en una dificultad; y cuántas faltan para 25.

## 3. Lo que viaja

**Pregunta**: la de siempre, con `options`, `image` (si lleva `img`), `optionImages`, `map` y `sound`, y además **`hands`**, solo en estos dos tipos (los demás no lo llevan). Es `publicHands(q)`:

```json
{"id":"relojes-2-501","packId":"relojes","d":2,"t":"clock","q":"Pon el reloj a las cinco y veinte.","options":null,"image":null,"optionImages":null,"map":null,"sound":null,"hands":{"face":"numeros","step":5,"from":0,"say":"place"}}
{"id":"dinero-2-501","packId":"dinero","d":2,"t":"pay","q":"Una merienda cuesta 3,40 €. Paga justo.","options":null,"image":null,"optionImages":null,"map":null,"sound":null,"hands":{"purse":[[200,2],[100,2],[50,1],[20,3],[10,2]],"total":true}}
```

- `say`: qué se le dice a quien no ve el reloj. `place` = la posición de las agujas; `time` = la hora (solo si hay `base`: ahí decirla no es contestar).
- `total`: si se ve la suma de la bandeja. En Fácil y Media, sí; en Difícil y Experto, no hasta comprobar. **Cuántas piezas hay** se puede ver siempre.

**Respuesta** (`answer`):

| Tipo | Qué | `null` |
|---|---|---|
| `clock` | Un entero: la posición. Múltiplo del salto; de 0 a 719, o a 1439 en `digital24` | No ha movido nada |
| `pay` | La lista de piezas de la bandeja, en céntimos y en cualquier orden: `[200,100,20,20]`. Se guarda de mayor a menor | Bandeja vacía (`[]` vale igual) |

Cualquier otra cosa (texto, decimal, hora fuera de las marcas, pieza que no existe o que no queda en el monedero, más de 24): `400 validation`, sin gastar la respuesta. Lo mira `isHandsAnswer(q, answer)`. En la puerta de la API basta `looksLikeHands(answer)`.

**Corrección**: `correctAnswer` es la respuesta buena con esa misma forma: en `clock`, **siempre una lista** de posiciones (`[320]`); en `pay`, **una** forma buena, la de menos piezas de las que cumplen. `share` es 0 o 1 y `near`, siempre `false`.
Y en **`texts`**, `solutionOf(q)`: lo que la pantalla necesita para explicar el fallo con `handsVerdict(texts, answer)`.

```json
{"answer":265,"correct":false,"share":0,"near":false,"correctAnswer":[320],"texts":{"t":"clock","face":"numeros","right":[320]}}
{"answer":[200,100,20,20,20],"correct":false,"share":0,"near":false,"correctAnswer":[200,20,20],"texts":{"t":"pay","amount":240,"way":[200,20,20],"cost":260,"paid":500}}
```

- `clock`: `{ t, face, right, base?, shift? }`. `pay`: `{ t, amount, way, pieces?, same?, fewest?, cost?, paid? }` (`fewest` = cuántas son las menos).
- Con el escudo y otra oportunidad (`retry: true`) **no viaja** ni `correctAnswer` ni `texts`.
- En una pregunta ya corregida que se guarda para enseñarla (resultados, informe de clase, ficha del profe), `texts` se llama **`solution`**, igual que en los mapas se llama `names`. `withTexts(q, texts)` pone `q.solution`.
- `answerText(q, respuesta)` da el texto con la pregunta interna o con la pública: «Las cinco y veinte», «Las 17:35», «Las tres en punto o las nueve en punto», «3,40 € (2 € + 1 € + 2 × 20 cént.)». Sin contestar, `''`.

## 4. Qué es acertar

- **Reloj**: la marca exacta, sin tolerancia. La aguja se imanta a las marcas, así que no se puede quedar «casi». En uno de agujas las 5:20 y las 17:20 son la misma posición; en `digital24`, no.
- **Pagar**: la bandeja suma `a` **y** cumple lo que se pide: `pieces` = ese número justo; `same` = dos o más y todas iguales; `fewest` = tantas como la mejor forma posible **con ese monedero** (si hay varias igual de cortas, valen todas). En lo demás vale cualquier combinación.
- «Las menos posibles» se calcula probando, no «empezando por la más grande»: con 50 cént. + 3 × 20 cént. + 10 × 1 cént., 60 céntimos son tres de 20.
- No hay acierto a medias ni «¡Casi!».
- Se acaba el tiempo sin pulsar «Comprobar»: cuenta lo que haya puesto, como en unir y ordenar; si no ha tocado nada, `null`.

## 5. El fallo, explicado

`handsVerdict(solution, answer)` → `{ right, slip, text, hint, good }`. Se enseñan en ese orden: **`text`** qué ha puesto, **`hint`** el fallo típico si se reconoce, **`good`** cómo era. La explicación (`x`) va debajo, como siempre. Ejemplo:
«Has puesto las cuatro y veinticinco. Has cambiado las agujas. La corta es la de las horas; la larga, la de los minutos. Eran las cinco y veinte.»

| `slip` del reloj | Cuándo | `hint` |
|---|---|---|
| `still` | Se ha quedado en la hora de salida | Esa es la hora del principio. Tenía que ser 50 minutos después. |
| `back` | Ha ido en el otro sentido | Has ido hacia atrás. Tenía que ser 50 minutos después. |
| `half-day` | 5:35 por 17:35 | Esa es la de la mañana. Desde la una de la tarde se suman 12 horas. |
| `swap` | 4:25 por 5:20 | Has cambiado las agujas. La corta es la de las horas; la larga, la de los minutos. |
| `number` | «Y diez» con la larga en el 10 | Con la larga en el 10 son 50 minutos: de un número al siguiente van 5. |
| `past` | 4:15 por 3:45 | Todavía no son las cuatro: faltan 15 minutos. |
| `to` | 3:45 por 4:15 | Ya han pasado 15 minutos de las cuatro. |
| `hour` | Minutos bien, hora mal | La larga está bien. La corta va entre el 5 y el 6. |
| `minutes` | Hora bien, minutos mal | La hora está bien. La larga va en el 4. |

| `slip` del dinero | Cuándo | `hint` |
|---|---|---|
| `cost` | Ha dado el precio en vez del cambio | Eso es lo que cuesta. El cambio es lo que sobra de 5 €. |
| `paid` | Ha devuelto todo | Eso es lo que te han dado. El cambio es solo lo que sobra. |
| `units` | 2 céntimos por 2 € | Eran euros, no céntimos. |
| `count` | Ha contado piezas en vez de valor | No cuentes las piezas: cada una vale lo que pone. |
| `tenths` | 3,04 € por 3,40 € | 3,40 € son 3 euros y 40 céntimos. |
| `pieces` · `same` · `fewest` | Suma bien, pero no como se pedía | Tenían que ser 5. · Tenían que ser varias y todas iguales. · Se puede con 4. |

En el dinero, `text` lleva siempre la suma y lo que falta o sobra: «Has puesto 3,04 €. Faltan 36 céntimos.» Los demás fallos no llevan `hint`: `slip` es `null`. Las pantallas no miran `slip` más que para marcar la aguja o el montón que toca.

## 6. Reglas del juego

- **Tiempo**: `clock` ×2,5 y `pay` ×3 (`timeFactor`): 62,5 segundos en Fácil y 50 en las demás, y 75 y 60. En el tablero, cuando ha contestado quien juega, a los demás les quedan 15 (`othersDoingMs`). **Puntos**: los de siempre por dificultad, con su bono de rapidez.
- **50/50**: no vale, y no se gasta. **Escudo**: segunda oportunidad; el reloj vuelve a su hora de salida y las monedas, al monedero.
- **Dónde salen**: donde «tocar el mapa». Partida, Campaña y jefe, repaso, reto diario, salas, batalla, clase, deberes y El Gran Viaje (casilla, estación, ballena y Gran Estrella). **No** en Contrarreloj, ni en la Escalera, ni en los minijuegos.
- **Mezcla**: en una partida **solo de Tictac y Hucha**, 4 de cada 10 (ver «Cuántas salen»). En una mezcla con otros planetas son un formato nuevo más, dentro del 30 % y sin ir dos seguidas, y no cuentan como «de tocar».
- **Repaso, estadísticas, Seguimiento, misiones y logros**: como cualquier pregunta. Se guarda la pregunta fallada, no lo que se puso.
- **Al arrancar**, el servidor salta con aviso las preguntas que estén mal; el planeta carga con las demás.

### Cuántas salen

Contestar haciendo es lo que hace especiales a Tictac y Hucha. Los dos llevan **`"hands": true`** en el manifiesto, como Brújula lleva `"maps": true`, y en una partida en la que **todos** los `packIds` son de esos:

| Preguntas | De hacer: `handsShare(n)` | De unir, ordenar, escribir (como mucho): `handsCardCap(n)` | De elegir, incluido verdadero o falso (al menos) |
|---|---|---|---|
| 5 | 2 | 1 | 2 |
| 8 (un nivel de la Campaña) | 3 | 1 | 4 |
| 10 | 4 | 2 | 4 |
| 15 | 6 | 3 | 6 |
| 20 | 8 | 4 | 8 |

- Las de hacer **no gastan** el tope de los otros formatos, que aquí baja del 30 % al 20 %: siempre quedan al menos 3 de cada 10 de elegir, y la partida no se hace tan larga. Los sonidos, con su tope de siempre.
- **Repartidas**: no van dos de hacer seguidas mientras quepan sueltas, y **nunca tres**, salvo que no haya con qué separarlas (unos deberes con casi todas de hacer, elegidas a mano). Sí pueden ir al lado de una de unir o con sonido. En cada partida caen en sitios distintos.
- De golpe (sala, clase, batalla, repaso, deberes, reto diario): `spreadHands`. De una en una (partida, supervivencia, Campaña y jefe): `wantsHands(tipos, total)`, que da su parte justa en cada tramo de 10. Qué regla toca lo dice `questions.mixOf(packIds, formats)`; nadie lo mira por su cuenta.
- **Sin repetir**: primero las que esa persona no ha visto y, cuando se acaban, la que vio hace más tiempo. Hay 25 por dificultad: en partidas de 10 de un solo planeta, seis partidas sin repetir, y en la séptima vuelve la más antigua; con los dos planetas a la vez, doce.
  Dentro de una partida no se repite ninguna: en Supervivencia, cuando se acaban las 25, sigue con las demás. En una sala o una clase, lo mismo de revancha en revancha; si se acaban, vuelven las que salieron hace más.
- Si faltan de un tipo, se completa con lo que haya: una partida nunca se queda corta por esto.

| Dónde | Qué pasa |
|---|---|
| Partida, Supervivencia, Campaña y jefe | La regla. En Automática, también, con las de la dificultad de cada momento |
| Repaso | La regla, si todas las falladas que se pueden repasar son de esos planetas |
| Deberes | La regla al proponerlas y al cambiar una (si era de hacer, sale otra de hacer). El profe puede elegir más o menos a mano; a cada alumno se le reparten sueltas |
| Sala y clase | La regla, si todas las pestañas saben enseñarlas |
| Reto diario y batalla rápida | Solo cogen planetas gratis: Tictac y Hucha no entran mientras se compren con monedas. Si algún día solo hubiera de esos, la regla |
| El Gran Viaje | Hay al menos tres planetas, así que siempre es una mezcla: en las casillas de Tictac y Hucha salen como hasta ahora (`own: null`) |
| Contrarreloj, Escalera y minijuegos del tablero | Ninguna |
| Una pestaña que no las sabe enseñar (`formats` menor que 3) | Ninguna, con el tope de siempre para las demás |

**Medido** con el contenido de verdad: 2.000 partidas de 10 por fila (50 jugadores, 40 seguidas cada uno) con el motor de verdad, antes y después de esta regla.

| Tictac / Hucha | De hacer, antes | Ahora | Tope de tiempo de la partida, antes | Ahora | Primera de hacer repetida, antes | Ahora |
|---|---|---|---|---|---|---|
| Fácil | 1,2 (ninguna en 1 de cada 4 o 5) | siempre 4 | 317 / 332 s | 416 / 466 s | partida 21 | partida 7 |
| Media | 1,2 | siempre 4 | 255 / 266 s | 333 / 373 s | 21 | 7 |
| Difícil | 1,2 | siempre 4 | 191 / 199 s | 250 / 279 s | 21 | 7 |
| Experto | 1,2 | siempre 4 | 254 / 265 s | 333 / 372 s | 21 | 7 |
| Automática | 1,1 | siempre 4 | 241 / 252 s | 316 / 355 s | 36 | 8 o más tarde |

- El tope de tiempo es la suma de los segundos que se dan para cada pregunta: sube entre un 31 y un 41 %. Lo que se tarda de verdad no está medido: **suponiendo** que se gasta el 40 % y 5 segundos entre pregunta y pregunta, en Fácil se pasa de 3 a unos 3 minutos y medio o 4.
- Con los dos planetas a la vez, la primera repetida llega en la partida 13 (en Automática, de la 22 en adelante).
- De los otros formatos salen 0,7 por partida (antes, 1) y de elegir, 5,3 (antes, 7,8), nunca menos de 4. En ninguna de las 30.000 partidas de ahora han salido dos de hacer seguidas.

## 7. Poner el reloj: pantalla

**Estados**: listo (en `from`) → movido → enviado → corregido. «Comprobar» se enciende al mover algo; antes, al pulsarlo se menea el reloj. «Empezar otra vez» vuelve a `from`.

**Las agujas** son las de los dibujos del juego (`tools/images/families/reloj.mjs`): aro amarillo, esfera blanca, **corta roja y gruesa**, **larga azul y más fina**. Cada una acaba en un asa redonda distinta: la corta, con una «h»; la larga, con «min».
Las medidas están en `DIAL`: la corta lleva el asa a la mitad del radio y la larga, al 84 %. A las 12:00, con una encima de otra, las dos asas se ven y se tocan, siempre que el radio sea de 130 px o más.

| Gesto | Qué hace | Función |
|---|---|---|
| Poner el dedo | Coge el asa más cercana; si no hay, el palo | `grabbedHand(n, x, y, radio)` |
| Arrastrar la larga | Gira y **arrastra a la corta**; al pasar por las 12 cambia la hora, en los dos sentidos | `turn = dragLong(turn, angleAt(x, y))`; se pinta `turn` y al soltar, o para decirlo, `snapClock(turn, step)` |
| Arrastrar la corta | Salta de hora en hora; la larga no se mueve | `placeShort(n, ángulo)` |
| Tocar la esfera | La aguja elegida va a ese sitio. La larga, sin cambiar de hora | `tapLong(n, ángulo, step)` / `placeShort` |
| Botones − y + | Mueven la aguja elegida: la larga, un salto (y cambia la hora al pasar por las 12); la corta, una hora | `turnClock(n, ±step)` / `turnClock(n, ±60)` |

- **Aguja elegida**: dos botones de 44 px, «Horas (corta)» y «Minutos (larga)», y la última que se ha cogido. Se marca con un borde en el asa, no solo con color. Empieza elegida la corta.
- `touch-action: none` **solo en la esfera**: fuera de ella la página se desplaza como siempre. Se usa `setPointerCapture`; un segundo dedo se ignora; si el sistema corta el gesto (`pointercancel`), se queda en la última marca.
- **Digital**: dos cifras grandes con sus botones encima y debajo. Horas y minutos van por separado y dan la vuelta (`turnDigits`), así que pasar de :55 a :00 no cambia la hora. Con salto de 1 hay además botones de 10 (`digitSteps`). En `digital24`, dos cifras siempre («09:05», `clockDigits`).
- **Corregir**: la hora puesta se queda en gris, a rayas y con ✗; las agujas van por el camino más corto hasta la buena (`shortestTurn` hacia `nearestRight(solution, answer)`) y acaban en verde con ✓. Con movimiento reducido, sin animar: las dos posiciones a la vez.
- **Teclado**: cada aguja es un `role="slider"` (`aria-label` «Aguja de las horas, la corta»). ↑ y → adelantan, ↓ y ← atrasan; Re Pág y Av Pág, 15 minutos (o el salto, si es mayor); Inicio, la larga a las 12. En el digital, `role="spinbutton"` y también se escriben cifras. Intro comprueba, y `C` también (se ve en el botón).
- **Lector de pantalla**: `aria-valuetext` es `sayClock(q.hands, n)`: «larga en el 4, corta entre el 5 y el 6», o la hora si `say` es `time`. Al corregir, `handsVerdict`. **Nunca** se escribe la hora en letra en la pantalla antes de corregir si `say` es `place`.

## 8. Pagar: pantalla

**Estados**: bandeja vacía → con piezas → enviado → corregido. «Comprobar» se enciende con una pieza. «Empezar otra vez» devuelve todo al monedero.

- **Monedero**: un montón por clase, de mayor a menor, con cuántas quedan («×3»). **Bandeja**: las piezas puestas, juntas por clase. Tocar un montón pone una; tocar una pieza de la bandeja la quita. Arrastrar de un lado a otro hace lo mismo. Un montón vacío se queda en su sitio, apagado.
- **Dibujos**: propios y sencillos, como los de `dinero:` (`tools/images/families/medida.mjs`): cobre las de 1, 2 y 5; doradas las de 10, 20 y 50 (con el borde ondulado en la de 20 y la de 50); de dos colores las de 1 y 2 €; billetes con su color. El **número siempre grande**, con «cént.» o «€».
  Los tamaños guardan el orden de verdad (la de 5 céntimos es más grande que la de 10) y la más pequeña mide 44 px. Se distinguen por tamaño, número y borde sin ver los colores.
- **Cuánto llevas**: si `hands.total`, «Llevas 2,40 €» sobre la bandeja, al momento. Si no, «Llevas 4 monedas» (`piecesNoun`) y la suma solo al corregir. En Difícil y Experto tampoco se dice al lector de pantalla.
- El arrastre no puede impedir desplazar la página: empieza en una pieza y con 8 px de recorrido; `touch-action: none` solo en las piezas.
- Un dedo que tiembla no arrastra: si al levantarlo no ha pasado de 24 px, es un toque y la moneda se pone igual. En − y +, lo mismo hasta 16 px fuera del botón. Se cuenta al levantar el dedo, no en el `click`, que en un móvil no llega si el dedo se mueve o aprieta mucho rato.
- **Corregir**: la bandeja se queda como estaba con su suma y ✓ o ✗, la frase, y debajo la forma buena dibujada (`solution.way`). Si ha acertado, no se enseña otra.
- **Teclado**: monedero y bandeja son dos listas de botones. Intro o espacio pone o quita; `+` y `-` sobre un montón ponen y quitan una; Supr en la bandeja quita. Al vaciarse una clase de la bandeja, el foco pasa a la siguiente o al monedero. `C` comprueba, esté el foco donde esté: con un panel táctil el botón queda a media pantalla de las monedas.
- **Lector de pantalla**: el montón se llama «Moneda de 2 euros, quedan 3» (`pieceName`). Tras cada cambio, `sayTray(piezas, q.hands)`: «En la bandeja: 1 moneda de 2 euros y 2 monedas de 20 céntimos. En total, 2,40 €.» (el total, solo si se ve).

## 9. Lo común a las dos pantallas

- Son dos piezas más de `FormatBoard`, `ClockBoard` y `PayBoard`, con los métodos de siempre (`setQuestion`, `value`, `setValue`, `check`, `reset`, `lock`, `unlock`, `reveal`; `complete`, `checkBtn`, `actions`). Una pantalla que ya usa `FormatBoard` y `FormatAnswer` casi no cambia.
- `reveal({ correct, chosen, texts, tallies?, votes?, animate })`: `texts` es la solución.
- Si la pregunta lleva `image`, el dibujo va arriba, pequeño y ampliable, y **no** se pone nunca encima del reloj ni de la bandeja.
- **Caben sin desplazarse**, también con letra grande: 360×640, 390×844, 820×1180, 1366×650, 1366×768 y 1920×1080, con enunciado de 110 caracteres y monedero de 8 clases. En apaisado bajo, enunciado a la izquierda y tablero a la derecha.
- «Leer en voz alta» lee el enunciado y nada más. La primera vez, una línea de ayuda: «Mueve las agujas y pulsa Comprobar» y «Toca las monedas para ponerlas en la bandeja».
- Lo que esté a medias al volver de otra pestaña se conserva mientras no se recargue; al recargar se empieza de nuevo, como al unir.

## 10. Clase, informes y deberes

- **Pizarra**: el reloj en `from` o el monedero, a lo grande y sin tocar. Al corregir, la solución y el **reparto**: `handsTally(q, respuestas)` → `{ kind: "hands", hands: [{ value, text, right, count }], none }`, de lo más repetido a lo menos. Se enseñan las 6 primeras: «14 · Las cinco y veinte ✓», «6 · Las cuatro y
  veinticinco». Al pagar se juntan por **cantidad**, da igual con qué piezas; si la cantidad es buena pero no cumple lo pedido, va aparte: «1 €, con otras piezas».
- **Nunca quién.** En `results` de la revelación, `answer` va a `null` para los demás, como al escribir y al tocar; cada cual ve la suya en `you`.
- **Informe de clase**: cada pregunta guarda `hands` (`publicHands`), `solution` (`solutionOf`), `correctAnswer` y `distribution` (`handsTally`), ya con sus textos: un informe viejo se lee aunque la pregunta cambie.
- **Deberes**: la copia lleva los campos de `HANDS_KEYS[t]`; se corrige con la copia, no con el catálogo. El reparto sale de las respuestas guardadas.
- **CSV**: la buena y la de cada alumno, con `answerText()`. El reparto, «Bien: Las cinco y veinte» y «Fallo: Las cuatro y veinticinco» con su número (6 como mucho).
- **Seguimiento** (preguntas más difíciles) y ficha del alumno: enunciado, `answerText()` y el reloj o las monedas en pequeño con la solución. El profe ve lo que puso cada alumno donde hoy ve las demás respuestas.

## 11. Compatibilidad y paquetes de profe

- El cliente declara `formats: 3` (`FORMATS_VERSION`). Con 2 salen todas las de antes y ninguna de estas; lo ya fijado que lleve una da `client_outdated` o `players_outdated`, como hoy. En una sala y en El Gran Viaje manda el nivel más bajo de quienes están. El servidor ya lo hace por niveles (`knowsFormat`): no hace falta otra regla.
- Las partidas, salas y clases guardadas con nivel 1 o 2 siguen y no sacan estas preguntas. `VIEWS_VERSION` sube a **10** (la 9 es de otra mejora).
- Lo que una pieza cargada con `import()` pida nuevo va en archivos nuevos (`/shared/hands.js`, `/js/ui/clock.js`, `/js/ui/pay.js`), nunca como algo nuevo dentro de uno de siempre.
- **Volver a la versión anterior**: esa versión no lee `hands-questions`; una partida a medias con una de estas preguntas contesta «Esa pregunta ya no está disponible.» (leído en el código, sin probar).
- **Paquetes de profe**: se pueden crear (`docs/API.md` §16, `docs/FORMATOS.md` §5). `tidyHands()` de `shared/teacher-formats.js` pasa lo que escribe una persona («16:35», «3,40») a la forma de este documento y pone lo que falte; después se comprueba con `handsErrors()`. Lo usan el servidor y el editor.
- **Lo que sale solo**: la esfera con números; el salto de 5 minutos, o de 1 si la hora lo pide; dónde empieza el reloj (la hora de salida o las 12:00, y otra si esa es la respuesta); la hora final con `base` y `shift`, el cambio con `cost` y `paid`; y el monedero (`autoPurse`: siempre se puede pagar con él, sobran piezas y no se
  contesta con una sola, menos en 1 céntimo).
- **Lo que en las oficiales es obligatorio y aquí no** (`handsQuestionErrors`: el enunciado que dice «iguales», la pieza única, vaciar el monedero…) se queda en consejos: `handsAdvice()`.
- **Cuántas salen**: en una partida solo con paquetes de profe, las que haya, sin tope. En Contrarreloj y en la Escalera no salen: si no hay de otras, se dice.

## 12. Para probar sin esperar a nadie

- **Contenido de prueba con los dos planetas**: `node tests/fixtures/hands.js <carpeta nueva>` y arrancar con esa `CONTENT_DIR`. Son enlaces a `content/`: al cambiar `content/hands-questions/`, basta reiniciar. Los dos planetas salen abiertos, con 400 preguntas de texto prestadas de Mates y las de verdad de contestar haciendo. En una partida
  de 10 salen unas 3; para una concreta, se ponen unos deberes eligiéndola. Desde una prueba, `contentWithHands(carpeta)`. Cuando los planetas estén en el manifiesto, usa los de verdad.
- **Preguntas de mentira**: `makeHandsQuestions(planeta)` da 40 (una de reloj y otra de pagar, con todas las variantes), y en `startTestServer({ packs: [{ id: 'alfa', handsQuestions: true }] })` se ponen solas.
- **Pantallas sin servidor**: la pública se hace en el navegador con `{ ...lo de siempre, hands: publicHands(q) }`, y la corrección, con `solutionOf(q)` e `isHandsRight(q, answer)`. Nada de eso se usa así en el juego de verdad.
- **Saltos rápidos para acertar en una prueba**: `rightAnswer(q)` con la pregunta interna; en `clock` es una lista (vale cualquiera de sus posiciones) y en `pay` es ya una respuesta.

## 13. Qué toca cada parte

Cada archivo es de una sola parte. Lo compartido de este contrato (`shared/hands.js`, `shared/formats.js`, `tools/validate-packs.mjs`, `tests/fixtures/hands.js`, `tests/fixtures/packs.js`, `tests/unit/hacer-reglas.test.js` y este documento) no se cambia sin decirlo a los demás: si algo falta, se añade; no se renombra.

**A · Servidor.** Pruebas nuevas en `tests/unit/hacer-servidor.test.js` y `tests/integration/hacer-*.test.js`; `docs/API.md` (§0.8), `docs/ARCHITECTURE.md`. `correctAnswerFor`/`wrongAnswerFor` de `tests/helpers.js` no pueden adivinar estas: hay que mirar la pregunta interna por su id.

| Archivo | Qué |
|---|---|
| `server/services/packs.js` | Cargar `hands-questions/<id>.json` con `loadExtraQuestions` y `validateHandsPack` |
| `server/services/questions.js` | `serve` (`order: null`, `correct: rightAnswer(q)`), `isValidAnswer` (`isHandsAnswer(q, …)`), `cleanAnswer` (`cleanHands`), `shareOf` (**rama propia antes de la de las listas**: `isHandsRight`), `originalAnswer` (ya vale), `solvedTexts` (`solutionOf`), mensaje del 50/50 |
| `server/services/images.js` | `cards()`: `{ hands: publicHands(q) }` en estos dos tipos. Con eso llega a todas las vistas |
| `server/routes/games.js` | `looksLikeAnswer`: añadir `looksLikeHands` |
| `server/services/solo/views.js` | `texts` también en estas (hoy solo en `tap`) |
| `server/services/homework.js` | `COPIED` con `HANDS_KEYS`; `teacherQuestion` y ficha con `solution` |
| `server/services/classReports.js`, `server/realtime/lib/results.js`, `server/lib/answerStats.js` | Lo que guarda el informe y el reparto (`handsTally`), y el CSV |
| `server/services/groupProgress.js`, `review.js`, `dailyChallenge.js`, `games.js`, `soloEngine.js`, `groups/attempts.js` | Comprobar que valen tal cual; `groupProgress` manda además `solution` |
| `server/realtime/lib/engine.js` | `tally()` (**rama propia antes de `Array.isArray(correct)`**) y la lista `['write', 'tap']` que oculta la respuesta a los demás |
| `server/realtime/board-lib/*` | Comprobar: ya va por niveles. Que los minijuegos sigan sin sacarlas |
| `server/services/custom/{formats,csv}.js`, `shared/teacher-formats.js` | Los paquetes de profe (§11) |

**B · Pantallas.** Pruebas nuevas en `tests/unit/hacer-pantallas.test.js` y `tests/integration/hacer-navegador.test.js`; `docs/CLIENT.md`.

| Archivo | Qué |
|---|---|
| Nuevos `public/js/ui/clock.js`, `public/js/ui/pay.js`, `public/css/hands.css` | Las dos piezas y sus miniaturas |
| `public/js/ui/{formats,formats-base,index}.js` | `BOARDS`, `withTexts` (`solution`), `FormatAnswer` |
| `public/js/core/tts.js` | Solo el enunciado |
| `public/js/views/`: `partida`, `partida/textos`, `resultados*`, `repaso`, `sala/{juego,final}`, `viaje-sala/pregunta`, `clase/{proy-juego,informe,lineas,dibujo}`, `mis-clases/{profe-ficha,profe-deberes}`, `paquetes/importar`, `ayuda/*`, `dev-kit` | Donde hoy se mira `'tap'` (buscarlo): frase de fallo propia, reparto, miniatura, ayuda con una de prueba y la galería |
| `public/index.html` o donde se carguen los CSS, y la lista del service worker si la hay | El CSS nuevo |
| `shared/version.js` y `tests/fixtures/vistas-version.json` | A 10. La foto se rehace con `node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --foto` |

**C · Contenido.** `content/hands-questions/relojes.json` y `dinero.json`, y nada más. Las 20 de muestra que hay (`-501` a `-503` en Fácil y Media, `-501` y `-502` en Difícil y Experto) se pueden cambiar.

**Al juntar con los planetas**: `shared/version.js` y su foto (aquí 10); `content/images.json`, `public/img/q/` y `CATALOGO.md`, que se vuelven a construir con `node tools/images/build.mjs` y no se mezclan a mano; `tools/images/build.mjs` (aquí mira también `hands-questions`); `docs/API.md`, `docs/CLIENT.md` y `docs/SPEC.md`; y los recuentos de
preguntas por planeta de las pruebas, que suben en 25 por dificultad. El manifiesto y `planets.js` no se tocan aquí.

## 14. Pruebas que no pueden faltar

- Nada de lo recibido antes de corregir (partida, sala, WebSocket, vista previa del alumno) lleva `a`, `base`, `shift`, `cost`, `paid`, `pieces`, `same`, `fewest` ni `solution`.
- Todas las respuestas raras dan 400 y ninguna 500: textos, decimales, listas dentro de listas, 25 piezas, una pieza de más, `1440`, una hora fuera de las marcas.
- Vale una combinación distinta de la del ejemplo, en partida, sala, clase, deberes, repaso y tablero.
- Con `formats: 2` no salen nunca, y con una ya fijada, el error claro. Sala con una pestaña de cada: tampoco.
- Un compañero no recibe qué ha puesto otro; la pizarra recibe el reparto, sin nombres.
- A 360 px y a las 12:00, con el dedo se coge cada aguja; arrastrar la larga dos vueltas suma dos horas; al arrastrar no se mueve la página, y fuera del reloj sí.
- Partida entera solo con teclado, y con lector de pantalla no se oye la hora si `say` es `place` ni la suma si `total` es `false`.
