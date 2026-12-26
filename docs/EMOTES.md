# Los emotes

**Contrato para construir.** Manda sobre los planes y las maquetas de los que sale. Si algo no está aquí, se hace como hoy.
Marcas: **[medido]** = ejecutado o leído en el código · **[simulado]** = alumnos inventados · **[supuesto]** = sin datos.
Muestra: `K/maquetas/emotes/muestra.html` (un archivo, se abre con doble clic). `K/` es la carpeta de trabajo del clan, fuera del proyecto. **El estilo de los 17 dibujos de muestra está aprobado por el dueño: los demás se dibujan igual.**

Índice: 1 Lo que es · 2 El catálogo · 3 La rueda · 4 Mandar y ver · 5 Chocar entre dos · 6 Dónde se consiguen y se cambian · 7 Movimiento, sonido y ajustes · 8 Que no se burlen · 9 Cómo viaja · 10 Peso · 11 Safari · 12 Base de datos y servicio · 13 Construirlo · 14 Pruebas exigidas · 15 Descartado · 16 Medido y supuesto

---

## 1. Lo que es

1. **50 emotes**, todos dibujos propios y animados: 9 de entrada, 36 que se ganan jugando, 4 de la tienda y 1 que solo sale en cofres. Hay **16 dibujados de verdad**, más el choque de manos entre dos. Se sale con 22 (§13).
2. Cada cual lleva **8 en su rueda** y los cambia en la mochila. Las 8 frases rápidas siguen, en el centro.
3. Se ganan por **jugar, terminar, aprender, ayudar o volver**. Solo uno pide no fallar, y **ninguno pide ganar a otra persona**.
4. Nada caduca, nada se pierde, nada cuesta dinero ni gemas. **Lo que ya se tenía hecho cuenta**: al publicarlo, cada cual recibe de golpe los suyos.
5. Los nombres hablan **de quien lo manda** («¡Me cayó el +4!», «Lloro a mares») o animan. Quien gana no puede mandar al acabar los de reír ni los de llorar (§8).
6. Una pestaña abierta con la versión vieja no se rompe: ve el emoji de siempre (§9).

---

## 2. El catálogo

✔ ya dibujado. «Antes»: el emoji que ve quien tenga abierta la versión vieja. «Chat»: vale en el chat del clan (§8). Entre paréntesis, logros que **ya existen**, comprobados uno a uno contra `server/data/achievements.js`. El catálogo, como datos, está en `K/maquetas/emotes/catalogo.js` y pasa tal cual a `shared/emotes.js`.

| id | Nombre | Qué hace | Rareza | Cómo se consigue | Antes | Tono | Chat |
|---|---|---|---|---|---|---|---|
| `choca` ✔ | ¡Choca esos cinco! | Lumi levanta la mano y espera. Si alguien toca, chocan de un salto | común | Lo tienes desde el principio | 👍 | `todos` | sí |
| `hola` | ¡Hola, hola! | Cometa saca la cabeza por un agujero de la pantalla y saluda con las dos patas | común | Lo tienes desde el principio | 😄 | `todos` | sí |
| `ostras` | ¡Ostras! | A Tuerca se le salen los ojos con muelles y vuelven a su sitio, «boing» | común | Lo tienes desde el principio | 😮 | `todos` | sí |
| `uf` | ¡Uf, por los pelos! | Suspiro se seca la frente y se desinfla como un globo | común | Lo tienes desde el principio | 😅 | `mio` |  |
| `pienso` | Déjame pensar… | A Olmo le salen engranajes de la cabeza y mastica una pluma | común | Lo tienes desde el principio | 🤔 | `mio` |  |
| `aplauso` ✔ | ¡Plas, plas! | Olmo aplaude con las alas y se le caen hojas de la emoción | común | Lo tienes desde el principio | 🎉 | `todos` |  |
| `animo` ✔ | ¡Tú puedes! | Lumi anima con dos pompones y rayos de luz detrás | común | Lo tienes desde el principio | 💪 | `animo` | sí |
| `encanta` | ¡Me encanta! | Brasa sopla un corazón de fuego que se hace enorme y estalla en corazoncitos | común | Lo tienes desde el principio | ❤️ | `animo` | sí |
| `calma` | Con calma | Lumi respira hondo dentro de una burbuja: se hincha, se deshincha y sonríe | común | Lo tienes desde el principio | 👍 | `animo` | sí |
| `risa` ✔ | ¡Me parto! | Lumi rueda por el suelo de la risa, de un lado a otro, con lagrimones | raro | Juega 10 partidas del Trivial (`partidas-10`) | 😄 | `mio` |  |
| `bombilla` | ¡Ya lo tengo! | Tuerca tira de una cuerda y se enciende una bombilla más grande que él | raro | Acierta 100 preguntas (`aciertos-100`) | 🤔 | `mio` |  |
| `esponja` | Cabeza de esponja | Una esponja con gafas absorbe letras y números y se pone gorda y feliz | épico | Responde 250 preguntas, aciertes o no (`respuestas-250`) | 🤔 | `mio` |  |
| `piedra` ✔ | Me quedo de piedra | Cometa se convierte en estatua, se le posa un pájaro en la cabeza y revienta la piedra | legendario | Acierta 500 preguntas (`aciertos-500`) | 😮 | `mio` |  |
| `equilibrio` | ¡Redondo! | Brasa hace equilibrios sobre una pelota con tres estrellas girando en la cola | épico | Termina una partida sin fallos (`perfecta-1`) | 🎉 | `fiesta` |  |
| `escalera` ✔ | Paso a paso | Cometa sube a saltos una escalera que se enciende a su paso, y el último salto es doble y con voltereta | raro | Sube 5 peldaños de la Escalera en una partida (`escalera-peldanos`) | 💪 | `mio` |  |
| `ultimo` | Me queda un corazón | Un corazoncito con tirita hace flexiones y le tiemblan los brazos | raro | Acierta 10 en una partida de Supervivencia (`supervivencia-10`) | 😅 | `mio` |  |
| `prisas` | ¡Qué carreras! | Un despertador con zapatillas llega corriendo, frena derrapando y se sienta a beber agua | raro | Acierta 10 en un Contrarreloj (`contrarreloj-10`) | 😅 | `pausa` | sí |
| `llanto` ✔ | Lloro a mares | A Suspiro le salen dos chorros de lágrimas, se hace un charco y pasa un barquito | épico | Supera en el Repaso 10 preguntas que habías fallado (`repaso-limpio-10`) | 😅 | `mio` |  |
| `despegue` ✔ | ¡Despegamos! | La nave tiembla, despega entre nubes de humo y vuelve con paracaídas | raro | Supera tu primer nivel de la Campaña (`primer-nivel`) | 🎉 | `todos` | sí |
| `fiesta` ✔ | ¡Achís… confeti! | A Brasa le pica la nariz, coge aire, «¡chís!», y estornuda una lluvia de confeti | épico | Vence a tu primer jefe de planeta (`primer-jefe`) | 🎉 | `fiesta` |  |
| `constelacion` | Constelación | Salen estrellas sueltas, Lumi las une con el dedo y aparece un dragón que se estira y se duerme | legendario | Reúne 100 estrellas en la Campaña (`estrellas-30` nivel 2) | 🎉 | `fiesta` |  |
| `goma` | Borrón y a otra cosa | Una goma de borrar hace surf por una raya de lápiz y la va borrando | común | Termina tu primer crucigrama de un mapa (`cruci-primero`) | 😅 | `mio` |  |
| `lapiz` ✔ | ¡Echo humo! | El lápiz escribe tan deprisa que se pone rojo, suda y echa humo | raro | Termina 10 crucigramas de los mapas (`cruci-hechos`) | 😅 | `mio` |  |
| `lupa` | ¡Lo sospechaba! | Olmo sigue unas huellas con la lupa y se encuentra a sí mismo | raro | Adivina 5 palabras secretas antes de tiempo (`cruci-secretas`) | 🤔 | `mio` |  |
| `paloma` | ¡Correo volando! | Una paloma con casco aterriza de barriga y saca un sobre con un corazón | raro | Un amigo termina un crucigrama que le has enviado (`cruci-enviar`) | ❤️ | `todos` | sí |
| `duo` | A cuatro manos | Dos lápices, uno grande y uno mordido, bailan agarrados y dibujan una espiral | épico | Completa 5 crucigramas a dúo (`cruci-duo`) | ❤️ | `todos` | sí |
| `abanico` | Barajo a ocho manos | Tinta baraja a toda velocidad con sus ocho brazos y una carta le cae en la cabeza | común | Termina una partida de La Última Carta | 😄 | `todos` | sí |
| `mascuatro` ✔ | ¡Me cayó el +4! | Le cae encima a Tinta un abanico de cartas enorme, se queda plana y saca una banderita blanca | épico | Termina 10 partidas de La Última Carta | 😅 | `mio` |  |
| `domador` | A la segunda, sí | Un número con melena de león salta por el aro y se tumba a que le rasquen | épico | Acierta 3 operaciones que se te resistían (`clasicos-domar`) | 💪 | `mio` |  |
| `torre` | Torre de gelatina | La torre salta y se queda temblando como un flan | común | Termina una partida de ajedrez (`ajedrez-primera`) | 😮 | `todos` | sí |
| `tiovivo` | Caballo de tiovivo | El caballo sube y baja en su barra, con luces y musiquilla | raro | Termina 4 lecciones de ajedrez (`ajedrez-lecciones`) | 😄 | `todos` | sí |
| `jaque` ✔ | ¡Ay, mi rey! | El rey se marea y se tambalea; dos peones lo empujan para que no se caiga y la corona salta | épico | Termina 10 partidas de ajedrez (`ajedrez-partidas`) | 😅 | `mio` |  |
| `reverencia` | ¡Buena partida! | Dos naves se inclinan una delante de la otra y se quitan el sombrero | raro | Juega una partida en línea, de lo que sea (`primera-batalla`) | 👍 | `todos` | sí |
| `hula` ✔ | Hula-planeta | Un planeta baila el hula-hoop con su propio anillo y la luna se lo pasa pipa | épico | Termina un Gran Viaje (`gran-viaje`) | 😄 | `todos` | sí |
| `tentetieso` | Me caigo y me levanto | Un tentetieso con cara de Lumi cae a un lado, al otro, y siempre acaba de pie | épico | Juega 30 duelos de torneo, ganes o no (`torneo-duelos`) | 💪 | `mio` |  |
| `globo` ✔ | ¡Deberes hechos! | Olmo sube en globo mientras se marcan solas las casillas de su libreta | raro | Termina unos deberes | 🎉 | `todos` | sí |
| `libro` | Me ha atrapado | Un libro abraza a Cometa, se cierra con él dentro y asoma la cola | épico | Repasa lo que se te resistió en unos deberes | ❤️ | `mio` |  |
| `todos` | ¡Entre todos! | Los siete guías van apretados en la cesta de un globo y saludan | épico | Vuela el globo de tu clase | 🎉 | `todos` | sí |
| `mano` | Te echo una mano | Tinta sujeta con cada brazo a alguien que se resbalaba | épico | Tu profe te da un premio por «Ayudar a los demás» | ❤️ | `animo` | sí |
| `pina` | ¡Equipo! | Muchas manos de colores se juntan en el centro y suben a la vez | raro | Tu clan completa su primera misión | ❤️ | `todos` | sí |
| `bandera` | ¡Nuestro clan! | Lumi y Brasa izan una bandera con el escudo del clan de quien lo manda y le saludan | raro | El planeta de tu clan llega a 5 zonas | 🎉 | `todos` | sí |
| `burbuja` | Paseo en burbuja | Cometa flota dentro de una pompa, da vueltas y se le escapa un pez | raro | Llega al nivel 10 | 😄 | `todos` | sí |
| `baile` ✔ | El bip-bop | Tuerca baila en una pista de luces, con ecualizador en la barriga | épico | Llega al nivel 20 | 😄 | `todos` | sí |
| `supernova` | Supernova | Una estrella se encoge, se encoge… y estalla en anillos de todos los colores | legendario | Llega al nivel 50 | 🎉 | `fiesta` |  |
| `plantita` | Un poquito cada día | Olmo riega una semilla: brote, tallo y una flor que le da un beso | raro | Recoge 7 recompensas diarias, sin que sean seguidas (`recompensas-7`) | 💪 | `todos` | sí |
| `pompas` | Pompas | Lumi sopla pompas y dentro de cada una hay un planeta | común | En la tienda, por 150 monedas | 😄 | `todos` | sí |
| `sueno` ✔ | Qué sueñito | Cometa duerme hecho un ovillo, con gorro, y le sale una pompa por la nariz | raro | En la tienda, por 350 monedas | 🤔 | `pausa` | sí |
| `pinguino` | Pingüino patinador | Un pingüino con bufanda patina, resbala y convierte el resbalón en pirueta | raro | En la tienda, por 350 monedas | 😅 | `mio` |  |
| `cactus` | Cactus mimoso | Un cactus pide un abrazo, se pone corchos en los pinchos y vuelve a pedirlo | épico | En la tienda, por 700 monedas | ❤️ | `todos` | sí |
| `papel` | Dragón de papel | Una hoja se dobla sola y se vuelve un dragón de papel que echa a volar | legendario | Sale en los cofres | 🎉 | `todos` | sí |

**Recuento**: 13 comunes, 18 raros, 15 épicos, 4 legendarios. 9 de entrada, 25 por logros que ya existen, 2 por partidas de cartas, 4 de la clase, 2 del clan, 3 por nivel, 4 de tienda y 1 de cofre.

- **Los de la clase y el clan** (`globo`, `libro`, `todos`, `mano`, `pina`, `bandera`) salen en su propio apartado, que quien no esté en ninguna clase no ve, y **no cuentan** en su «Tienes 12 de 44». Si sale de la clase, los conserva.
- `mano` lo decide el docente sin hacer nada nuevo: es el premio del Panel con el motivo «Ayudar a los demás» (`CONTROL.giftReasons`, id `ayuda`).
- `pina` y `bandera` vienen del clan (CLAN §5 y §6): la primera misión completada y el planeta con 5 zonas abiertas. **Mientras no esté publicado el clan, no salen en la mochila.** `bandera` lleva el escudo del clan de quien lo manda.
- **Ritmo** [simulado, `K/pruebas/cierre/uso-real/ritmo-emotes.mjs`], con el uso que ha dicho el dueño y contando los 9 de entrada:

| Cómo juega | El primer mes | A las 20 semanas | Al acabar el curso |
|---|---|---|---|
| En clase, un día por semana | 17 | 31 | 37 |
| En clase, dos días | 22 | 38 | 43 |
| Solo en casa, poco | 17 | 32 | 37 |

  Casi cada día que se juega sale alguno. Los que casi nadie saca en un curso con un día por semana son `piedra`, `constelacion`, `duo`, `jaque` y `supernova`: tres son legendarios, y ninguno caduca de un curso a otro.
- **Para después**, sin fecha y solo si gustan: `mapa` (¿Dónde estoy?), `numeros` (Baile de números), `brindis` (¡Por la revancha!), `ola` (¡La ola!), `lista` (¡Tachado!), `abrazo` (Abrazo gigante), `palomitas` (¡Qué emoción!), `calcetin` (Calcetín perdido), `tostada` (¡Cling!), `orquesta` (Orquesta de bolsillo), `volcan` (Volcán de purpurina). Antes de la última tanda se pregunta a los niños cuáles quieren.

---

## 3. La rueda

- **8 huecos** en círculo de 264 px en el móvil: cada botón mide 62 px y el dibujo 48. En el centro, «Frases». Se abre con el botón de hoy y se cierra al elegir, al tocar fuera o con Escape.
- En las salas de espera, donde hoy hay una fila a la vista, los mismos ocho van en fila.
- De entrada lleva los ocho primeros de la tabla, uno por cada emoji de antes: nadie nota que le falte algo.
- **En la rueda están quietos**, en su postura clave, dibujada a propósito para que se entienda a 48 px. Al pasar el ratón o el foco se mueve ese.
- «Con calma» no ocupa hueco: sale solo cuando hace falta (§8).
- Teclado: flechas para girar y Enter para mandar. En voz: «Lucía manda: Lloro a mares».

**Una rueda y una burbuja para todas las pantallas.** Hoy hay tres familias distintas [medido], y lo primero es juntarlas en `ui/emotes.js`:

| Familia | Dónde |
|---|---|
| `EmoteTray` y `floatEmote` de `views/sala/comun.js` | salas del Trivial, crucigramas, El Gran Viaje y sala de espera de Clásicos |
| Botones y burbuja propios de la mesa de cartas | `views/clasicos-sala/paneles.js` y `mesa.js` |
| Botones y burbuja propios del ajedrez | `views/ajedrez/mesa.js` |

---

## 4. Mandar y ver

- Burbuja de 130 px pegada a la cara de quien lo manda (110 en pantallas bajas). Da **dos vueltas** (de 3 a 5 segundos) y se va.
- Uno por persona: si manda otro, sustituye al anterior.
- No tapa la mano de cartas, el tablero, la pregunta ni los botones, y no se puede tocar, salvo «¡Chócala!». Si no cabe junto a la cara, va al borde, con el nombre.
- **Para no cansar**: uno cada 4 s, el mismo no más de una vez cada 10 s, dentro del tope de hoy (5 cada 10 s, contando frases). El botón enseña la espera con un aro; no hay mensaje de error.
- **«No ver sus emotes»**: tocar a una persona, en cualquier sala. Hoy solo está en Clásicos (`tb_mute`). La otra persona no se entera.

---

## 5. Chocar entre dos

«¡Choca esos cinco!» enseña en la burbuja de los demás un botón grande, **«¡Chócala!»**. Quien lo toca contesta, **aunque no tenga ese emote**. Hay 12 s. Los dos personajes saltan y chocan con un estallido (dibujado: `chocados`), en el centro y con los dos nombres debajo; en mitad de un turno, pequeño y entre las dos caras.

Si nadie contesta, el dibujo termina contento y ya está: ni «te han ignorado» ni cuenta atrás. No da monedas ni logros: si los diera, se haría por el premio. Los personajes son siempre Lumi y Brasa.

---

## 6. Dónde se consiguen y se cambian

**Mochila, pestaña «Mis emotes»**: la rueda arriba y todos debajo, por de dónde salen. **Los que faltan se ven**: el dibujo en silueta clara, el icono del juego y una barra con lo que se lleva («7 de 10»). Al tocarlo se mueve, dice cómo se consigue y ofrece **«Ir a jugar»**. Arriba del todo, **«El que tienes más cerca»**. Los que solo valen en las partidas lo dicen. Con el modo apagado en el Panel, la tarjeta lo dice, igual que en los guías (`blocked`).

**No van en `CATALOG`.** Es la misma decisión que con los guías (GUIAS §4.1): ese catálogo decide qué sale en los cofres y con qué probabilidad, la oferta del día y el logro «Con mucho estilo». Van en `shared/emotes.js` y en su tabla.

**Tienda**: apartado «Emotes», solo con monedas. Los cuatro cuestan 1.550 monedas en total. Fuera de la oferta del día: nada de «solo hoy». Se ven moverse antes de comprar.

**Cofres**: un sorteo **aparte y al final**, como las ayudas de crucigramas (`services/chests.js`): lo de antes sale igual, con las mismas probabilidades. Madera 4 %, plata 10 %, oro 25 %. Salen `papel` y los cuatro de la tienda, **nunca uno repetido**; con todos conseguidos, el sorteo no se hace. Los porcentajes se dicen en la ayuda. [simulado] Abriendo 30 de madera, 1 de plata y 4 de oro al mes salen unos dos.

**Niveles 10, 20 y 50**: además del premio de siempre. `LEVEL_TRACK` no se toca (hay un test que la fija); el Camino los pinta leyendo `shared/emotes.js`.

**Al conseguir uno** sale en la ventana de premios de siempre, animado, con «Ponerlo en mi rueda». Si al publicar le tocan veinte, van en **una** ventana.

---

## 7. Movimiento, sonido y ajustes

- **«Menos movimiento»** (el ajuste o el del sistema): la postura quieta, sin rebote, 2,5 s. Se entiende igual.
- **Sonido**: de 0,2 a 0,5 s, de dos a cuatro notas con el motor que ya hay (`audio/sfx.js`, sin archivos). Quien recibe lo oye a la mitad, y como mucho uno cada 2 s. Nunca en la sala de clase, en preguntas con sonido ni mientras el juego lee en voz alta.
- **Ajustes, «Emotes de los demás»**: Moviéndose · Quietos · No verlos. Y «Sonido de los emotes».
- **Panel del profe**: «Emotes y frases en las partidas», encendido de fábrica. En las salas de clase siguen apagados, como ahora (`config.emotes`). Los del chat del clan van con el chat.

---

## 8. Que no se burlen

Cada emote lleva un **tono**, y **el servidor decide con él**:

| Tono | Cuáles | Cuándo se puede |
|---|---|---|
| `animo` (4) | animar, dar cariño | siempre |
| `todos` (22) | saludar, chocar, bailar, los dibujos de los juegos | siempre, menos en calma |
| `mio` (18) | reír, llorar, el +4, el rey, el lápiz: hablan de quien lo manda | ni en calma, ni con una pregunta abierta, ni quien ha ganado al terminar |
| `fiesta` (4) | confeti, supernova | ni en calma; al terminar, uno por persona |
| `pausa` (2) | «Qué sueñito» y «Qué carreras» | solo en la sala de espera, la pantalla final y el chat: en partida dirían «date prisa» |

- **Calma**: mientras alguien calcula, y **4 s después de un fallo, de que a alguien le hagan robar cartas o le salten el turno** (`calmMs`), solo valen los de `animo`, y quietos. Vale para todos menos para quien lo ha sufrido: si te cae un +4, tú sí puedes mandar «¡Me cayó el +4!». La rueda se cambia sola por tres: «Tú puedes», «Me encanta» y «Con calma».
- **Dónde hay calma**: hoy solo existe en las mesas de Clásicos [medido] (`shared/clasicos/online.js`, `tables-lib/hub.js`, `realtime/classics.js`); ahí se amplía. En las demás salas basta con esto: **mientras hay una pregunta abierta no se mandan los de tono `mio`**.
- **«¡Plas, plas!» no está en la calma ni en el chat**: aplaudir a quien acaba de fallar suena a guasa.
- **Al acabar una partida**, quien gana tiene los de `animo` y `todos` y una sola fiesta; quien no gana los tiene todos. Los que no valen no salen con un candado: no salen.
- **En el chat del clan** solo valen los de `animo`, `todos` y `pausa`, menos «¡Plas, plas!»: allí se ponen **debajo del mensaje de otra persona**, y uno de reír o de llorar hace daño. Son 27 (`valeEnChat`, en el mismo archivo). El servidor contesta `emote_not_here`.
- **Regla para los siguientes**: si leído por quien acaba de perder puede doler, no entra. Descartados: señalar con el dedo, bostezar, llorar «de pega», sacar la lengua, decir adiós y el reloj metiendo prisa.
- Ninguno lleva el nombre, la cara ni el avatar de otra persona.
- Quien esté silenciado en el chat puede usarlos en las partidas: son dos cosas distintas.

---

## 9. Cómo viaja

Los mensajes de hoy **no cambian**: se les añade un campo, `em`.

| Sala | Hoy | Con emotes |
|---|---|---|
| Trivial (`emote`), crucigramas (`cw_emote`), Gran Viaje (`bd_emote`) | `{ kind, i }` | `{ kind: 'emote', i: 1, em: 'risa' }` |
| Mesas de Clásicos (`tb_emote`) | `{ kind, id: '😄' }` | `{ kind: 'emote', id: '😄', em: 'risa' }` |

| Se cruzan | Qué pasa | |
|---|---|---|
| Pestaña nueva, servidor viejo (vuelta atrás) | ignora `em` y reenvía el emoji | **[medido]** en salas del Trivial y mesas: `K/pruebas/emotes/viejo.test.mjs`. Falta en crucigramas y El Gran Viaje |
| Servidor nuevo, pestaña vieja mirando | lee `i` o `id` y pinta el emoji de siempre | leído en el código |
| Pestaña vieja mandando | llega solo `i`; la nueva pinta el emote de entrada de ese hueco | por diseño |
| Emote que aún no conoce | pinta el emoji | por diseño |

- El servidor **pone él** el emoji a partir de `em` (`viejo` del catálogo) y comprueba que existe, que es suyo y que el tono vale en ese momento. No se fía de la pestaña. Si no es suyo, `emote_locked`, que el cliente no enseña.
- Chocar: quien contesta manda `{ kind: 'emote', em: 'choca', to: 'p1' }`; el servidor comprueba que `p1` lo mandó hace menos de 12 s y reparte `{ …, em: 'chocados', with: 'p1' }`. La pestaña vieja ve un 👍.
- Invitados: los de entrada. Cuentas de profe: todos, como el resto de cosméticos (`access.opensAll`).
- La grada del torneo se queda con sus 8 ánimos (`to_cheer`).
- Chat del clan: guarda solo el id (CLAN §8.2).

---

## 10. Peso

| [medido] | |
|---|---|
| Código de los 17 dibujos | 43 KB, **17 KB** comprimidos |
| Movimientos (CSS) | 43 KB, **7 KB** comprimidos |
| Cada dibujo | 171 piezas de media, 315 el que más |
| Los 50, a este paso [supuesto] | unos 70 KB comprimidos, en archivos que se piden solo si hacen falta. Nada en el arranque |

Fotogramas por segundo con 0, 1, 4 y 8 a la vez: 61, 60, 47 y 38. Es Chromium sin tarjeta gráfica y con el ordenador muy cargado: sirve para comparar, no como dato de una tableta. Por eso los topes van en el diseño:

- **Como mucho 4 moviéndose a la vez**; en pantallas de menos de 600 px, 3. Los demás salen quietos.
- Solo se animan `transform`, `opacity` y el trazo del agua. Al irse, el dibujo se quita de la página.
- La rueda se dibuja una vez y se guarda. El dibujo de otra persona se pide al llegar; si tarda más de 400 ms, sale el emoji.
- **Presupuesto** para los que faltan, vigilado por un test: 320 piezas y 40 movimientos por emote.
- En el servidor, nada nuevo por sala salvo el último emote, para chocar.

---

## 11. Safari

- [medido] En **WebKitGTK 2.52**, el motor de Safari, los 17 se ven como en Chromium, también los que se han redibujado al cerrar el diseño. **No** se ha probado en un iPad ni en un iPhone de verdad: hay que hacerlo antes de publicar.
- Un test vigila lo que da problemas (`K/pruebas/emotes/revisar.mjs`): sin `filter`, `mask`, `clip-path` ni mezclas en CSS, sin `<text>`, `foreignObject` ni SMIL, sin animar trazados, nunca un atributo `transform` y un movimiento en la misma pieza, todo giro con su centro en píxeles y `viewBox` desde 0 0.
- **La cabeza de un guía son dos piezas** (`.gu-cabeza`): se mueven siempre juntas, dentro de un solo grupo. En «Lloro a mares» iban sueltas y la punta de Suspiro se quedaba flotando.
- Las letras («JA», «Z», «+4») son trazos, no tipografía.

---

## 12. Base de datos y servicio

Migración `600_emotes.js`. Se aplican por nombre: puede publicarse antes que la 590 del chat.

```sql
CREATE TABLE IF NOT EXISTS owned_emotes (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emote_id    TEXT    NOT NULL,
  source      TEXT    NOT NULL,       -- logro | cuenta | nivel | tienda | cofre | deberes | clan…; con ':antes' si ya lo tenía ganado al publicarse
  acquired_at INTEGER NOT NULL,
  seen_at     INTEGER,
  PRIMARY KEY (user_id, emote_id)
) WITHOUT ROWID;
```

`users.emote_wheel TEXT` (JSON con 8 ids; NULL = los de entrada) se añade en `up(db)` mirando antes `table_info`, como en la 530: SQLite no tiene `ADD COLUMN IF NOT EXISTS`.

- Los de entrada no se guardan: los tiene todo el mundo.
- `services/emotes.js`, con el modelo de `services/guides.js`: `settle(userId)` mira **lo que hay guardado**, no lo que acaba de pasar, así que se puede repetir y reconoce lo de antes. Los de logros miran la **medida** del logro (`metric`), no si está dado: un logro oculto por un modo apagado no deja a nadie sin su emote.
- De los deberes: `assignment_people.finished_at` (también fuera de plazo), `fixes` para el repaso y `goal_at` para el globo; y los de antes, con `homework_attempts.finished_at`, que existe desde la migración 430 [medido].
- Del clan: `clan_missions.done_at` de alguna clase suya, y las zonas abiertas que diga PLANETA.
- `GET /api/emotes` (los que tengo, la rueda y lo que llevo de cada uno) · `PUT /api/emotes/wheel` `{ ids: [8] }` · `POST /api/emotes/seen`. Se compra por `/api/shop`, tipo `emote`. `rewards.emotes` viaja en los premios; una pestaña vieja lo ignora.
- Borrar la cuenta los borra. Van en «Descargar mis datos».
- Si un emote se retira, se quita de la rueda al leerla y entra uno de entrada; quien lo tenía lo conserva guardado.

---

## 13. Construirlo

1. **Base**: `shared/emotes.js`, migración, servicio, API, `em` en las cuatro salas, tonos, calma y chocar.
2. **Una rueda y una burbuja** (§3) en las tres familias de pantallas. Después, mochila, tienda, cofres, ajustes y Panel.
3. **Dibujar los 6 de entrada que faltan**: `hola`, `ostras`, `uf`, `pienso`, `encanta` y `calma`. Con los 16 hechos son **22: se puede publicar así**, sin esperar al clan.
4. **Los otros 28, en dos tandas**: primero los que se consiguen con lo que más se juega; la segunda, con lo que pidan los niños. Mientras no estén, no aparecen en la mochila: nada de «próximamente».

Los dibujos pasan a `public/js/art/emotes/` (`kit.js`, `gente.js`, `juegos.js`) con sus movimientos en `public/css/emotes.css`. Para dibujar más: 260 × 260, los guías de la casa como protagonistas, **un chiste pequeño con principio, sorpresa y final**, la postura quieta aparte, y verlo en marcha a varios momentos, no solo en cuatro.

Cambian también los textos de `views/ayuda.js` («Solo hay emojis y frases ya preparadas») y `views/adultos/control.js`, y SPEC, API, CLIENT, CLASICOS y GUIAS.

---

## 14. Pruebas exigidas

Catálogo: ids únicos, logros que existen con ese nivel, los de entrada cubren los 8 emojis · `settle` repetido no hace nada · lo ya ganado se reconoce, también con deberes antiguos · **los porcentajes de los cofres y la tabla de niveles no cambian** · no se manda uno que no se tiene · tonos en calma, con pregunta abierta, al final y en el chat · el +4, el robo de cartas y el salto de turno · chocar a tiempo, tarde y a quien no lo mandó · mensajes cruzados de versión en las cuatro salas · `revisar.mjs` · el tope de 4 a la vez · «No ver sus emotes» en cada sala · 360 px y 44 px por botón · menos movimiento.

---

## 15. Descartado

| Se propuso | Por qué no |
|---|---|
| 60 emotes en la primera tanda | Había de relleno. Quedan 50, y se sale con 22 |
| Cuatro combos | Uno, que es el dibujado. Brindar, abrazar y la ola, si «chocar» gusta |
| Dibujar cada pareja posible de guías | Serían 49 dibujos |
| Que los de reír valgan en el chat para contestar a un mensaje propio | Una regla más que explicar para muy poco |
| Calma en todas las salas desde el principio | Fuera de Clásicos no existe; con no mandar los de `mio` mientras hay pregunta basta |
| Emotes que solo se consiguen siendo el mejor, o que caduquen | Va contra las normas del juego |

---

## 16. Medido y supuesto

**Medido**: los 16 y el choque se ven y se mueven bien en Chromium y en WebKitGTK · los logros que se usan existen con ese nivel · el servidor de hoy aguanta el campo `em` en Trivial y Clásicos · la página de muestra no se sale a 360 px · ids sin repetir · el SQL de §12 encima de las migraciones de verdad.

**Supuesto**: que en una tableta de colegio van fluidos 4 a la vez · los gustos y los aciertos con los que se ha simulado el ritmo (§2) · que los que faltan pesen como los hechos · los sonidos, que en la muestra son aproximados.

**Detalle**: Suspiro sale en «Lloro a mares» antes de que quien juega lo tenga como guía. No estropea la sorpresa de Halloween: su silueta ya se enseña.
