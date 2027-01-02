# Temporadas

Contrato de las temporadas. Lo decidido por el dueño (un maestro de primaria) está en §1; lo demás lo irá fijando el diseño.

> El contenido del Planeta Fiesta está cerrado (§2). El sistema de temporadas se construye en la rama `carnaval`, sobre el
> Camino de niveles (`docs/NIVELES.md`) y con la Escalera estelar ya publicada. No se publica hasta que el dueño lo diga.

## 1. Decidido por el dueño

- **Qué es una temporada.** Unas 5 o 6 semanas con un tema. Se ganan puntos de temporada jugando a cualquier cosa (también en
  clase y con los deberes); las misiones del día dan un extra. Hay un camino de temporada de unos 20 escalones con premios que
  solo existen en esa temporada (avatar, marco, título, tema de fondo), una cuenta atrás, y al terminar cada alumno conserva lo
  conseguido y recibe una insignia de recuerdo en el perfil.
- **Planeta temático.** Cada temporada tiene un planeta propio, **completo como los demás** (400 preguntas en las cuatro
  dificultades, con imágenes y sonidos donde encajen, y su Campaña con 10 niveles y jefe). Se gana a mitad del camino (hacia el
  escalón 10) y **se queda para siempre**. Durante la temporada cualquiera lo puede probar aunque no lo tenga. Quien se lo
  pierda podrá conseguirlo meses después en la tienda, por monedas. El profe lo usa en el modo clase y en los deberes desde
  el primer día y lo puede apagar en el Panel del profe.
- **Temas.** Invierno = **Navidad**. Otoño = **Halloween**. Además: Carnaval (Planeta Fiesta), Primavera y Día del Libro
  (Planeta Cuentos), Fin de curso (Planeta Viajes) y Vuelta al cole.
- **Primera temporada: Carnaval**, a la vuelta de las vacaciones de Navidad (finales de enero de 2027; el martes de Carnaval
  es el 9 de febrero de 2027). Navidad y Halloween quedan para sus fechas (diciembre y octubre).
- **Fechas por calendario.** Cada temporada empieza y acaba sola. En el Panel del profe se pueden apagar las temporadas.
- **Meta de clase desde la primera temporada.** Cada clase de «Mis clases» tiene su meta («entre todos, 1.000 aciertos esta
  temporada») con premio para todos. Cuenta el esfuerzo de todos; no se ve quién aporta más ni menos.
- **Para niños.** Alcanzable con unos 15 minutos, tres o cuatro días por semana. Sin dinero ni pases de pago. En vacaciones la
  temporada dura más o cuenta el doble. Los premios vuelven (un año después o en la tienda).
- **Lo que no se hace.** No se reinician niveles ni monedas. No hay clasificación de temporada entre los alumnos de una clase.

## 2. Planeta Fiesta (temporada de Carnaval)

- `id: fiesta`, «Planeta Fiesta», asignatura «Fiestas y tradiciones». Carnaval, disfraces y máscaras; fiestas populares de
  España (Fallas, San Fermín sin toros, Feria de Abril, La Tomatina, castells, hogueras de San Juan, romerías, gigantes y
  cabezudos, moros y cristianos, fiestas de cada comunidad); fiestas del mundo (Año Nuevo chino, Holi, Diwali, Día de Muertos
  solo como fiesta de colores y flores, Carnaval de Río y de Venecia, Hanami, San Patricio, Acción de Gracias…); música,
  bailes, instrumentos y trajes típicos; comidas de fiesta; cumpleaños, juegos y tradiciones de celebración (piñatas, fuegos
  artificiales, farolillos, cabalgatas); calendario y origen de las fiestas.
- Navidad y Halloween tienen su propio planeta: aquí, como mucho, alguna mención suelta. No se repite lo que ya preguntan
  Curiosix, Armonía, Atlas, Iberia, Sabor ni Mito.
- Tono: alegre y respetuoso. Las fiestas religiosas (Semana Santa, Ramadán, Janucá, Diwali) se cuentan como tradiciones, sin
  juzgar ni comparar. Nada de alcohol, de maltrato animal (ni corridas ni encierros como espectáculo), ni de miedo.
- Datos que caducan o que cambian de un año a otro (fechas móviles, récords de asistencia): se preguntan de forma que no
  caduquen («en primavera», «en febrero o marzo»).

**Cómo ha quedado** (contenido cerrado; falta el sistema de temporadas de §3):

- **600 preguntas**: 400 de texto (100 por dificultad, 18-20 de verdadero o falso en cada una), 100 con imagen (40 / 30 / 20 / 10;
  con `oi`, 17 / 12 / 6 / 2), 80 de unir, ordenar y escribir (20 por dificultad: 10 de unir y 10 entre ordenar y escribir; en total
  40 de unir, 19 de ordenar y 21 de escribir) y 20 con sonido (7 / 6 / 4 / 3; 12 sonidos propios en `tools/sounds/recetas/fiesta.json`
  y 8 de la biblioteca). Ids seguidos: 001-100, 101…, 201-220 y 301… en cada dificultad.
- **Alta**: `content/packs.manifest.json` (orden 37, `"unlock": { "type": "season", "value": "carnaval" }`), arte del planeta y de su jefe
  («Guardián de Fiesta») en `public/js/art/planeta-fiesta.js`, que llama `planets.js`; frases del jefe en `partida/jefe-frases.js` e idea para casa
  en `shared/home-ideas.js`. La Campaña (10 niveles, el 10 es el jefe) sale sola de las preguntas. Con él son 37 planetas, 370 niveles y 1.110 estrellas.
- **Escondido hasta su temporada.** Un planeta con `unlock.type: 'season'` se carga y se comprueba al arrancar, pero `server/services/packs.js` no lo sirve:
  no sale en `/api/packs`, tienda, oferta, cofres, Campaña, salas, clase, deberes, Panel del profe ni en los totales, tampoco para la cuenta de profe;
  comprarlo, regalarlo o jugarlo da 404. Sus dibujos y sonidos sí están en el servidor, con nombres que no dicen nada.
  - **Para abrirlo**: `services.packs.openSeasons(['carnaval'])`. Recibe TODAS las temporadas abiertas o ya pasadas (si se quita una de la lista, su planeta
    se vuelve a esconder, aunque quien lo ganó lo recupera al volver). Lo tiene que llamar el calendario al arrancar y al cambiar de día. Devuelve si algo ha cambiado,
    para avisar a los clientes. No se guarda en la base: manda el calendario.
  - **Abrir no lo regala**: queda «De temporada», sin precio y sin botón de comprar. Lo da `services.rewards.grant(userId, { packs: ['fiesta'] })`, que es
    lo que hará el escalón 10. La muestra para probarlo y su vuelta a la tienda por monedas son del sistema de §3.
  - **El día que se abra** cambian a 37 el rótulo de la portada (`public/js/views/portada.js`) y las menciones a «36 planetas» de README, `docs/API.md`, `docs/CONTROL.md` y `docs/IMAGENES.md`.
    `tests/unit/recuentos.test.js` comprueba que la portada diga los que se ven.
- **Revisión**: cuatro revisiones (una por dificultad) cambiaron 37 preguntas y el cierre sustituyó otras 20 que repetían una
  idea de este planeta o de otro (más una de contar a la que se le cambió el dibujo). Lo que se repite a propósito: una pareja
  de las de unir puede coincidir con una pregunta de texto, y de una misma fiesta se pregunta más de una cosa.
- **Al unirlo con los 36 planetas** (enero de 2027): comparadas las 600 con las 33.019 de los demás (`tools/similar-questions.mjs`, una búsqueda de parecidas y una lectura
  de todas las festivas) y cambiadas 66 que repetían la idea de otra, con el mismo id, dificultad y tipo. Otras dos se retocaron sin cambiar de idea.
- **Comprobado**: `node tools/validate-packs.mjs` (0 errores y 0 avisos en `fiesta`), `tools/sounds/comprobar.py fiesta` (12 bien) y
  la batería de tests. Jugado en el navegador: partidas rápidas en las cuatro dificultades, niveles de Campaña y el jefe.
- **Segundo repaso** (independiente): las 20 preguntas del cierre resueltas a ciegas (20 de 20) y los datos dudosos
  contrastados; 9 preguntas retocadas (entre ellas, fuera la cita de la letra de «Uno de enero…», que tiene autor). Jugadas
  58 partidas y 584 preguntas más, también a 390×844 y 820×1180: ningún atasco (el del cierre era del guion de prueba, que
  confundía la opción «El día siguiente» con el botón). Pendiente: confirmar la grafía «Nouruz» en fundeu.es; `fiesta-4-036`
  (Carnaval de Negros y Blancos) se mantiene con explicación nueva y tiene recambio anotado en
  `pruebas/repaso-datos/NOTAS.txt`.
- **Sin hacer**: nadie ha **oído** los sonidos (los comprueba un programa) ni ha jugado en un móvil de verdad; conviene que una persona
  escuche los 20 antes de la temporada.

## 3. Encargo del sistema (fijado antes del diseño)

1. **Calendario.** Las temporadas son datos (`shared/seasons.js` o equivalente): id, nombre, tema, planeta, primer y último día
   (días de juego de Europe/Madrid), premios. **Carnaval: del lunes 25 de enero al domingo 28 de febrero de 2027** (5 semanas; el
   martes de Carnaval es el 9 de febrero). Solo se declaran temporadas terminadas; las que falten (Primavera, Fin de curso,
   Halloween, Navidad) se añadirán con una entrada de datos, un planeta y sus premios, sin tocar el motor. Entre temporadas no hay
   huecos raros: se ve la siguiente si está declarada («Empieza en 12 días») o nada.
2. **Puntos.** Se ganan con cualquier partida que ya dé experiencia (solo, online, clase, deberes, Escalera, Campaña, Repaso) y con
   las misiones del día. Los concede el servidor, una sola vez por partida. Cuenta el esfuerzo, no solo el acierto. Tope diario
   suave para que nadie termine en dos tardes ni haga falta jugar a diario.
3. **Camino de 20 escalones.** Alcanzable con unos 15 minutos, tres o cuatro días por semana, en las 5 semanas: se comprueba
   con una simulación (también para quien juega poco y para quien falta una semana). El planeta, en el escalón 10. Los premios
   exclusivos (avatar, marco, título, tema de fondo) repartidos, y monedas, gemas, comodines y cofres entre medias. Los premios
   se cobran solos al llegar, como en el Camino de niveles, y se ven todos de antemano.
4. **Probar el planeta.** Mientras dura la temporada cualquiera juega una muestra del planeta aunque no lo tenga (el diseño decide
   cómo, sin que nadie lo confunda con tenerlo). Quien lo gana lo conserva para siempre, con su progreso. Después de la temporada,
   vuelve a la tienda por monedas en una fecha declarada en los datos.
5. **Final.** Al acabar: resumen de lo conseguido una vez, insignia de recuerdo en el perfil para quien participó (con tres
   aspectos según hasta dónde llegó, sin que ninguno sea un reproche). Los puntos no se convierten ni se pierden premios ganados.
   Una partida empezada antes de medianoche del último día y acabada después cuenta (el diseño fija el margen).
6. **Meta de clase.** Por cada clase de «Mis clases»: aciertos sumados entre todos durante la temporada, con una meta proporcional
   al número de alumnos, premio igual para todos al llegar y aviso en Inicio, en «Mis clases» y en la pizarra. Ni el alumno ni la
   pizarra ven quién aporta más o menos. El profe sí puede ver, en su lista de siempre, por qué escalón va cada alumno, para animar
   a quien se haya quedado atrás. Hay que cerrar los casos raros: alumno en dos clases, que entra o sale a mitad, clase de uno.
7. **Panel del profe.** Interruptor «Temporadas» para todo el juego (como los demás): apagado, no se ve ni se gana nada y al
   encenderlo sigue todo donde estaba. El planeta se apaga aparte, como los otros. Si el planeta está apagado, su escalón se
   concede igual y aparece cuando el profe lo encienda.
8. **Pantallas.** Una pantalla de temporada con aspecto propio (Carnaval: confeti, farolillos, máscaras), entrada en Inicio con la
   cuenta atrás, avance al acabar cada partida sin alargar la pantalla de resultados, insignia en el perfil. Legible para un niño de
   6 años, en móvil, tableta y ordenador, con «menos movimiento» respetado.
9. **No se hace.** Nada de dinero ni pase de pago. Ninguna clasificación de temporada. Nada que meta prisa de mala manera (ni «¡última
   oportunidad!» ni avisos de pérdida). No se reinicia ni se quita nada.
10. **Actualización.** Se publica antes de que empiece la temporada: hasta el 25 de enero solo se ve «Empieza en N días». El planeta
    no se compra ni se regala antes. Las cuentas que ya existen no pierden ni ganan nada al actualizar. Volver a la versión publicada
    no debe romper nada.

## 4. Diseño de Carnaval 2027

> Copia de `plan/REGLAS.md` (fuera del proyecto), del 2 de enero de 2027. **Si algo no coincide con §3, manda esto.** Cambia respecto a §3: el camino se completa jugando 1 o 2 días por semana (no 3 o 4),
> y la meta de clase cuenta partidas terminadas (no aciertos) y ocupa la misión larga del clan. De todo esto solo está construido lo de §2: falta lo demás. Los números salen de una simulación con alumnos inventados.

### 4.1. En una página
- Del **lunes 25-ene (0:00) al domingo 28-feb-2027 (24:00), hora de Madrid**. Empieza y acaba sola.
- **Terminar una partida de cualquier juego da confeti.** Cada 10 de confeti, un premio. Son 20 premios; el 10 es el Planeta Fiesta. Se dan solos.
- Acabar las misiones del día da 3 más.
- **Cada semana hay una bolsa de 40 de confeti.** Se abre con la primera partida. Si una semana no se juega, la bolsa espera.
- **La clase construye una carroza** en 4 fases. Mismo premio para cada persona. Si hay clan, es su misión larga.
- Al acabar: una medalla de recuerdo. Nada se quita.
- Nunca: clasificación, «¡última oportunidad!», avisos de pérdida, dinero, puntos por entrar sin jugar, ni quién ha puesto cuánto.

### 4.2. Datos: `shared/seasons.js` (servidor y pantalla)
```js
{ id: 'carnaval-2027', theme: 'carnaval', name: 'Carnaval', from: '2027-01-25', to: '2027-02-28', pack: 'fiesta', shopFrom: '2027-06-01', packPrice: 600,
  graceMinutes: 30, pointsPerStep: 10, bag: 40, bagsPerDay: 2, day: [6, 4, 2, 1, 1], extraDay: [1, 1, 1], strongDays: 2, missions: 3,
  steps: [...20], float: { perPerson: 10, shareTimes: 3, countDays: 7, coins: 30, phases: [...4] }, medals: [1, 10, 20] }
```
- `id` lleva año (lo usan las tablas); `theme`, no: es el valor de `unlock: { type: 'season', value: 'carnaval' }` del manifiesto y el que recibe `packs.openSeasons()`, ya escrito.
- Funciones puras, con sus tests: `seasonOn(day)`, `nextSeason(day)`, `weekOf(season, day)` (1 a 5), `worth(state, day)` (lo que da una partida) y `stepOf(points)`.
- **Día de juego** de la temporada: `gameDay(now)`, salvo el 1 de marzo de 0:00 a 0:30, que cuenta como 28 de febrero para lo que se termine entonces. Se calcula con `gameDay(now - 30 min)`, no sumando horas: así vale también para temporadas que acaben en un cambio de hora. Hasta las 0:30 no hay cierre: ni pantalla final, ni carroza completada.

### 4.3. Confeti
#### 4.3.1 Dónde se engancha
Se escuchan los **`GAME_ENDS` y se filtra con `gameOf()`** (`shared/clan.js`), igual que la energía del clan. **No en `rewards.grant`**: por ahí pasan también abrir cofres, regalos del profe, compras y niveles, y los premios del camino se darían puntos a sí mismos. `rewards.grant` se usa solo para **pagar** los premios.
Entran así, sin tocar sus motores: Trivial solo y en línea, modo clase con cuenta, deberes, Campaña, Escalera, El Gran Viaje, torneos, crucigramas, clásicos, Birds y Operation Royale. Cuenta terminar, no acertar. Las partidas que no cuentan para el clan (menos de 5 respuestas, rendirse, caducada) tampoco cuentan aquí. Invitados y cuentas de profe: nada.
**El extra de las misiones del día** (lo pidió el dueño, §1): 3, una vez al día, al recoger la última (donde `missions.js` da el cofre: `bonus === true`) → `seasons.missionsDone(userId)`. Va aparte del tope del día y no abre bolsa.

#### 4.3.2 Cuánto
| | Confeti |
|---|---|
| Bolsa de la semana | 40, con la primera partida del día. Hasta 2 bolsas por día: la de esta semana y una guardada |
| Los 2 primeros días de juego de la semana | 6, 4, 2, 1 y 1 por las 5 primeras partidas (14 como mucho) |
| Los demás días de esa semana | 1, 1 y 1 (3 como mucho) |
| Recoger todas las misiones del día | 3, una vez al día |

- Bolsas que le quedan = semana de la temporada (1 a 5) menos abiertas. Vale también para quien llega tarde.
- Pasado el tope se juega y se gana todo lo demás igual. Texto: «Ya tienes tu confeti de hoy. Puedes seguir jugando.» (vale también el último día: no promete un mañana). Solo dentro de la pantalla de la temporada, nunca como aviso.
- Pasados los 200 puntos no se suma más: «¡Camino completo!».

#### 4.3.3 Comprobado
| Quién | Planeta (premio 10) | Los 20 |
|---|---|---|
| 1 día por semana, 2 o 3 partidas | semana 2 | semana 4 (17-feb): sobra una |
| 1 día por semana, 1 partida | semana 3 | semana 5 |
| 2 días por semana, 2 o 3 partidas | semana 2 | semana 4 (16-feb) |
| 1 día, 3 partidas, y falta una semana (la 1, la 3 o la última) | semana 2 o 3 | sí, en la 4 o la 5 |
| 1 día, 3 partidas, y falta 2 semanas seguidas | semana 4 | semana 5 |
| En casa a diario, 5 o 20 partidas (da igual) | día 8 | día 15 |
| A diario, a tope y con todas las misiones | día 7 | día 13 |
| Dos tardes seguidas a tope, al empezar | no | se queda en el 6 |
| Las dos últimas tardes a tope, con misiones | último día | se queda en el 19: nadie lo termina en dos tardes |
| Solo el último día | no | se queda en el 9 |
| Llega a la clase en la semana 4, 1 día por semana | semana 5 | se queda en el 18 |
| Llega en la semana 4, 2 días por semana | semana 4 | semana 5 |

Clase de 19 con 93 % de asistencia, 2.000 clases: con 1 día y 2-4 partidas completan el 97,6 %; con 1 día y 1-2 partidas, el 92,7 %; con 2 días, el 100 %. Consigue el planeta prácticamente el 100 %. Son cuentas sin las misiones del día, que solo suman.

#### 4.3.4 Cómo se dice
- Al terminar una partida, dentro de `rewards`: `season: { points: 46, total: 98, from: 5, step: 9 }`. Una línea en los resultados («+46 de confeti»), sin pantalla nueva. Los premios salen con los demás (`items`, `packs`, `coins`…).
- Operation Royale **tira lo que devuelven los oyentes** (`royale/ordenes.js`, `royale/encargos.js`): el confeti y los premios se dan igual y se enseñan al volver, con `notices.season.news`.

### 4.4. El camino: 20 premios
Dibujos: A = 3-avatares (fila-columna), M = 4-marcos, O = 5-objetos, D = 8-adornos. Ids de catálogo con prefijo `carnaval-`. `obtain: { type: 'season', value: 'carnaval', step: n }` (el oso, `float: 4`). Ni se venden ni salen en cofres (`DROPPABLE_OBTAIN` ya los deja fuera).

| N.º | Premio | Dibujo | Además, con el planeta de la clase (§4.9) |
|---|---|---|---|
| 1 | Avatar `rana` «Charca» | A 2-3 | |
| 2 | 80 monedas | O monedas | `i-caja-serpentinas` |
| 3 | Marco `serpentinas` «Serpentinas» | M 1-1 | |
| 4 | Avatar `robot` «Confetín» | A 2-2 | |
| 5 | Cofre de madera | O cofre | `i-estante-sombreros` |
| 6 | Avatar `panda` «Cascabel» | A 1-2 | |
| 7 | Comodines: 2 `fifty` y 1 `shield` | O regalo | `i-alfombra-rombos` |
| 8 | Marco `antifaz` «El antifaz» | M 1-2 | |
| 9 | Avatar `buho` «Plumas» | A 1-3 | |
| **10** | **Planeta Fiesta, para siempre** | el planeta | |
| 11 | 150 monedas | O monedas | `i-lampara-cascabel` |
| 12 | Avatar `gato` «Venecia» | A 2-1 | |
| 13 | Tema `noche` «Noche de Carnaval»: `#1E1645 #4A2F7F #E4288C #12C4C0 #FFD23F` | O farolillo | `i-tocador-carnaval` |
| 14 | Marco `plumas` «Corona de plumas» | M 2-2 | |
| 15 | Avatar `pinguino` «Don Chistera» | A 3-2 | |
| 16 | Cofre de plata | O cofre | `i-bombo` |
| 17 | Título `alma` «Alma de Carnaval» | O máscara | `i-butaca-arlequin` |
| 18 | Avatar `zorro` «Pícaro» | A 1-1 | |
| 19 | Marco `farolillos` «Farolillos» | **9-marco-farolillos**, no el de 4-marcos | `i-perchero-disfraces` |
| 20 | Avatar `dragon` «Farolo» | A 3-1 | |

Carroza, fase 4: avatar `oso` «Capitán Bombo» (A 3-3). Objetos que sobran (tambor, maracas, pandereta, piñata, gorro, trompeta, cohete): adorno del camino y de la pantalla. Confeti = O confeti. Medallas = O fila 4.

- Se ven los 20 desde el primer día. Al llegar se dan solos, en la misma transacción: se guarda el paso **antes** de pagar, y cada paso se paga una vez.
- Si el profe tiene apagado el Planeta Fiesta, se concede igual y aparece cuando lo encienda. Si el planeta no se hubiera podido cargar, el paso no se atasca: se apunta y se entrega al volver (`packs.get()` antes de pagar).
- Lo que no salga del dibujo se apunta en `carnaval/plan/FALTAN.md` (fuera del proyecto). Hoy no falta ninguno.

### 4.5. La carroza de la clase
#### 4.5.1 Una sola meta
Ocupa el hueco largo (`big`) de las misiones del clan; **en temporada no hay otra misión larga**. La corta sigue igual. La larga que estuviera a medias **se guarda sin tocar** y vuelve al día siguiente de terminar la carroza, o al acabar la temporada. Con la temporada apagada, vuelve en el acto.
**Al volver, su `eased_day` se pone en el lunes de esa semana** (si era anterior). Si no, `ease()` le aplicaría de golpe todos los lunes que estuvo guardada y saldría regalada: con 3 de 28 hechas, la meta bajaría a 5.
La carroza tiene su tabla propia, no una fila en `clan_missions`: la versión 28 borraría una misión que no conoce.

#### 4.5.2 Cuentas
- Suma **1 por partida terminada** (`gameOf`), del juego que sea, de cualquiera que esté en la clase con el código. En todas sus clases.
- Meta: 10 × personas activas (`clan.activePeople`, mínimo 4; funciona sin clan). Con 19, 190. Se fija con la primera partida; **durante 7 días, cada persona activa de más que haya (`people`) le suma 10**. Así, una clase nueva a la que entran 3 el primer día y 16 al siguiente no se queda con una meta de 40. Nunca baja por esto, y las fases hechas no se deshacen.
- Tope por persona: 30. Solo lo ve ella: «Has ayudado un montón». Lo suyo no se borra al salir de la clase: volver a entrar no da otro tope.
- Rebaja de los lunes: `ease()` de `clanMissions.js`, sin copiarla, con `startedDay` = 25 de enero.
- Fases al 25, 50, 75 y 100 % de la meta que haya en ese momento. Solo suben. Antes de la primera se ve la silueta de la carroza 1.
- **Se acaba siempre**: pasado el 28 de febrero, si alguien de la clase jugó, la carroza sale entera y con sus premios. No se dice antes ni se presenta como arreglo: «¡La carroza sale al desfile!». Se calcula al mirar, sin temporizador. **Lo cobra quien entró en la clase hasta el 28 de febrero** (`joined_day <= to`): quien llega en marzo no recibe premios de algo que no vivió.
- Se enseña de 5 en 5 por ciento, no se mueve en directo y nunca dice quién, ni cuántos.

Simulado con 19: con 1 día y 2-4 partidas, fases en las semanas 1, 2, 3 y 4; con 2 días, 1, 1, 2 y 2; con 1 día y 1-2 partidas, 2, 3, 4 y 5 (entera jugando en el 89 %; el resto, con el cierre). Una sola persona jugando a diario no pasa de la fase 1. Clases de 1 o 2 personas: dependen del cierre.

#### 4.5.3 Premios, iguales para cada persona
| Fase | Dibujo (7-carroza) | Para cada persona | Además, con el planeta de la clase (§4.9) |
|---|---|---|---|
| 1 «Las ruedas» | 1 | 30 monedas | `d-farola-farolillos`, `d-ramo-globos` |
| 2 «Los colores» | 2 | 30 monedas | `d-algodon`, `d-teatrillo` |
| 3 «El sol» | 3 | 30 monedas | `d-arco-globos`, `d-estatua-mascara` |
| 4 «¡Al desfile!» | 4 | 30 monedas y el avatar del oso | `d-tiovivo`, `d-escenario` |

- **Una vez por persona y fase**, aunque esté en tres clases. No gasta los 2 premios por semana de las misiones del clan.
- No hay que recogerlos: `seasons.settle(userId)` da lo que falte al terminar una partida y al entrar (`/api/me`), como guías y emotes. Así llega a quien no jugó y a quien entró tarde (dentro de las fechas).
- Quien sale de la clase, o se queda sin ella, lo recibe en ese momento (junto a `keepPrizes` de `groups.js`).

#### 4.5.4 Con clan y sin clan
| | |
|---|---|
| Clan encendido | Sale en «Mi clan» y en sus misiones como la larga, con id `carroza`. Al subir de fase, aviso en el chat con el tipo que ya existe: `tell(groupId, { id: 'mission', mission: 'carroza', phase, coins: 30 })`; la versión 28 lo enseña como «una más» |
| **Clase sin clan, o clan apagado** | **Hay carroza igual**, con las mismas cuentas y premios: en la pantalla de Carnaval y en «Mis clases». Ni chat ni escudo, y no se dice que falte nada |
| El profe enciende el clan a mitad | Aparece en él tal como vaya |
| Alumno en dos clases | Dos botones con el nombre de cada clase sobre la carroza (maqueta 17). Empieza por la que aún no está entera. Suma en las dos y cobra cada fase una vez |
| Alumno sin clase | Solo ve el camino. No sale nada de la carroza |

### 4.6. Probar el Planeta Fiesta sin tenerlo
- Del 25-ene al 28-feb, **una partida rápida al día** con el Planeta Fiesta, **aparte** de la prueba del día: no la gasta. Misma petición (`trial: true`, `packIds: ['fiesta']`); se apunta en `season_players.trial_day` al empezar. Cuenta como cualquier partida y da confeti. Con Fiesta **nunca** se gasta la prueba del día: si ya ha hecho la de Carnaval, contesta que mañana puede otra vez. Con el planeta apagado, no se ofrece (`trial.available: false`, sin botón).
- Botón «Probar el Planeta Fiesta» y debajo «Será tuyo en el premio 10». El planeta se ve con candado: probar no es tener.
- En modo clase y en deberes lo juega todo el mundo desde el 25 de enero, como ya pasa con cualquier planeta que elige el profe.
- Antes del 25 el planeta no existe para nadie, tampoco para el profe. Después del 28-feb, sin prueba especial. Desde el **1-jun-2027**, en la tienda por 600 monedas (`shopFrom`, `packPrice`).

### 4.7. Antes, final y recuerdo
- **Antes del 25**: en Inicio y en el mapa, «Carnaval empieza en N días». Los premios no salen aún en tienda ni colección. El 24: «Empieza mañana».
- **Durante**: «Hasta el 28 de febrero». La cuenta atrás no cambia de color ni de tono al final.
- **Después**, la primera vez que entra, una sola pantalla: lo que ha ganado (también el oso de la carroza), su medalla y la carroza de su clase. «Así ha sido tu Carnaval». Solo para quien tiene algo de confeti (`points > 0`): haber abierto la fila con la prueba no cuenta. Se cierra con `seen`.
- **Medalla «Carnaval 2027»**: cobre desde 1 partida, plata desde el premio 10, oro con los 20. **El metal solo lo ve su dueño** (y su profe). En el perfil que ven los demás: «Estuvo en Carnaval 2027», con la máscara, sin metal. Así no se compara a nadie.
- No se dice nunca cuánto faltó. Lo que no se consiguió: «Vuelve en otro Carnaval».

### 4.8. El profe
- **Interruptor «Temporadas»** en el Panel: `seasonsOff` en `teacher:control`, encendido de fábrica, para todo el juego. Apagado: no se ve ni se gana nada. Lo ganado se queda y, al encender, todo sigue donde estaba; las bolsas de ese tiempo esperan. El Planeta Fiesta se apaga aparte.
- **Cuenta de profe**: ve la pantalla entera desde el día de la publicación, con los 20 premios abiertos (`byTeacher`), se los puede poner (`access.opensAll`) y juega el planeta desde el 25. **No gana confeti, monedas ni medalla, y no suma a la carroza.** No se le crea fila.
- En su clase: la carroza, con «Ver en grande» para la pizarra (sin nombres), y una lista **por orden alfabético** con el premio por el que va cada alumno, para animar a quien lo necesite. Sin ordenar por premio, sin medias, sin lo que pone cada uno en la carroza.

### 4.9. Adornos y planeta de la clase (planeta1)
**Carnaval no lo necesita.** Ningún premio es solo un adorno, y mientras no exista `services.planet` no se nombran en pantalla.
No se guardan: se deducen de `season_players.step` y `season_float_prizes`. En `shared/planeta/catalogo.js` irán 16 piezas con `como: { tipo: 'camino', id: 'carnaval', paso: n }` o `{ tipo: 'carroza', id: 'carnaval', fase: n }`; `reader()` de `home.js` lee los dos tipos de `seasons.decorOf(userId)` → `{ step, phase }`, y `settle()` ya da lo que falte.

| Orden de salida | Qué pasa |
|---|---|
| **Carnaval antes** | Nada que esperar. Cuando salga el planeta, quien estrene casa recibe lo que ganó, aunque la temporada haya acabado |
| **Carnaval después** | Entran con las 16 piezas en el catálogo |

- Ids que no chocan con los 200 de allí. `d-mascara`, `d-tambor`, `d-carro-globos` y `d-canon-confeti` ya son suyos, por 2, 4, 7 y 10 partidas en Carnaval: **se quedan como están**. Sus fechas (Pascua −62 a −28) dan justo 25-ene a 28-feb en 2027.
- Se cruzan en: `rewards.js` (`decor` y `season` en `mergeRewards` e `isEmptyRewards`), `clanMissions.js`, `groups.js`, `accountData.js`, `server/index.js`, `public/sw.js`, `shared/version.js`. Son líneas sueltas: se conservan las dos. La segunda en salir sube la versión.
- `planet.mission()` no se llama con `carroza`: allí no existe.

### 4.10. Base de datos: `700_seasons.js`
La última es la 698; la 620 es del planeta. Las migraciones se aplican por nombre y solo las que falten, así que da igual cuál salga antes. Solo añade tablas (`IF NOT EXISTS`); todas `WITHOUT ROWID` y con `ON DELETE CASCADE`.
```sql
season_players      (user_id, season, points, step, bags, day, day_games, week, week_days, trial_day, missions_day, step_seen, ended_seen, updated_at,  PK (user_id, season))
season_floats       (group_id, season, goal, people, progress, phase, started_day, first_day, eased_day, done_day,  PK (group_id, season))
season_float_share  (group_id, season, user_id, amount,  PK (group_id, season, user_id))     -- solo para el tope; se borra al terminar la carroza o la temporada
season_float_prizes (user_id, season, phase, given_at, seen,  PK (user_id, season, phase))
```
- `day_games` se para en 5: no sirve para saber cuánto juega nadie. Sin historial por días.
- `season_float_share` va a `NOT_EXPORTED`. Índices por `user_id` donde no sea la primera clave.
- **Volver a la versión 28**: no mira estas tablas. El planeta ganado, los avatares y los marcos siguen guardados; quien lleve uno puesto se ve con el avatar de siempre y lo recupera al volver. La misión larga guardada sigue. Si el profe toca el Panel con la versión 28, «Temporadas» vuelve encendido. Hay que **probarlo** con: avatar de Carnaval puesto, una partida de Fiesta a medias, historial y deberes con Fiesta.

### 4.11. Por la red
| Ruta | Contesta |
|---|---|
| `GET /api/season` | `{ season: null }` si no hay, o `{ id, theme, name, state: 'soon'\|'on'\|'ended', startsIn, from, to, points, step, next: { step, missing }, bags, today: { full }, steps: [{ n, kind, …, got }], trial: { available }, floats: [card], medal, byTeacher? }` |
| `POST /api/season/seen` `{ step?, ended? }` | `{ ok: true }` |
| `GET /api/groups/:id/season` (profe, `requireOwned`) | `{ float: card, people: [{ id, username, avatar, frame, step }] }` |
| `GET /api/me` → `notices.season` | `{ id, state, startsIn, step, news, floatNews, ended }`, o null |
| `GET /api/clan/:id/missions` y portada | la larga es `{ id: 'carroza', slot: 'big', name: 'La carroza de la clase', parts: [{ id: 'games', label: 'Partidas de cualquier juego', percent, done, href: '#/temporada' }], coins: 30, phase, mineFull }` |

`card` = `{ groupId, className, phase, percent, done, mineFull }`. `state: 'soon'`: a un alumno no se le manda la lista de premios. Con «Temporadas» apagado, como si no hubiera. El profe recibe `steps` con todo abierto.
`control.seasonsOff` en `GET /api/me`. Cada escritura con límite de 60 por minuto. Ninguna ruta suma confeti.

Servicio `seasons` (lo que usan los demás): `played(userId, type, data)` · `missionsDone(userId)` · `settle(userId)` · `leaving(userIds)` · `bigMission(userId, groupId)` (null: que siga la de siempre) · `holdsBig(groupId)` · `trialFor(user, packId)` · `medalsOf(userId, viewer)` · `decorOf(userId)` · `teacherView(teacherId, groupId)`.
Al arrancar y al cambiar de día: `packs.openSeasons([temas empezados])`. Lo hace el propio servicio `seasons`, al crearse y cuando ve que `gameDay` ha cambiado. Cambiar el reloj en los tests no puede exigir reiniciar.

### 4.12. Pruebas exigidas
1. Cada familia de juego da confeti una vez; rendirse, caducar, menos de 5 respuestas, invitado y profe, nada. La misma partida repetida no suma dos veces. Las misiones del día, una vez. El crucigrama de unos deberes (`crossword_task`) no suma además como `crossword_done`.
2. Los casos de §4.3.3 con el servicio de verdad y el reloj movido: mismos números que la simulación, y los 16 casos de `carnaval/pruebas/casos.mjs` (fuera del proyecto).
3. Bordes: 24-ene 23:59, 25-ene 0:00, 28-feb 23:59, 1-mar 0:29 y 0:31, siempre hora de Madrid. Cambio de semana.
4. Varios pasos de golpe; fallo a mitad del pago: o todo o nada. Planeta apagado, no cargado o ya suyo.
5. Carroza: sin clan, con clan, encendido a mitad, dos clases, alumno que entra, que sale, clase borrada, cierre, interruptor apagado y encendido (también apagado el día del cierre: se cobra al encender). Clase que se llena al segundo día. Quien entra el 28 de febrero y quien entra en marzo. La larga guardada vuelve con la misma meta y el mismo avance.
6. Ninguna respuesta de alumno lleva nombres ni cantidades de otros; el perfil ajeno no lleva el metal.
7. Migrar una base de la versión 28 con datos, y volver (§4.10). Con 620 antes y después.
8. Pantallas: 1366×657, 1366×600, 1280×585, 1536×730, 390×844 y 820×1180; teclado, sin arrastrar, «menos movimiento».
