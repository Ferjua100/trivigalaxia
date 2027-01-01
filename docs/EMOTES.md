# Los emotes

**Contrato para construir.** Manda sobre los planes y las maquetas de los que sale. Si algo no está aquí, se hace como hoy.
**Estado (31-dic):** hechos el servidor, los 22 dibujos y las pantallas (§13). Faltan los otros 28 dibujos.
Marcas: **[medido]** = ejecutado o leído en el código · **[simulado]** = alumnos inventados · **[supuesto]** = sin datos.
Muestra: `/dev/emotes.html` (la rueda, una mesa y todos los dibujos; solo en desarrollo) y la que vio el dueño, `K/maquetas/emotes/muestra.html`. `K/` es la carpeta de trabajo del clan, fuera del proyecto. **El estilo de los 17 dibujos de muestra está aprobado por el dueño: los demás se dibujan igual.**

Índice: 1 Lo que es · 2 El catálogo · 3 La rueda · 4 Mandar y ver · 5 Chocar entre dos · 6 Dónde se consiguen y se cambian · 7 Movimiento, sonido y ajustes · 8 Que no se burlen · 9 Cómo viaja · 10 Peso · 11 Safari · 12 Base de datos y servicio · 13 Construirlo · 14 Pruebas exigidas · 15 Descartado · 16 Medido y supuesto

---

## 1. Lo que es

1. **50 emotes**, todos dibujos propios y animados: 9 de entrada, 36 que se ganan jugando, 4 de la tienda y 1 que solo sale en cofres. Hay **22 dibujados**, más el choque de manos entre dos: con esos se sale (§13).
2. Cada cual lleva **8 en su rueda** y los cambia en la mochila. Las 8 frases rápidas siguen, en el centro.
3. Se ganan por **jugar, terminar, aprender, ayudar o volver**. Solo uno pide no fallar, y **ninguno pide ganar a otra persona**.
4. Nada caduca, nada se pierde, nada cuesta dinero ni gemas. **Lo que ya se tenía hecho cuenta**: al publicarlo, cada cual recibe de golpe los suyos.
5. Los nombres hablan **de quien lo manda** («¡Me cayó el +4!», «Lloro a mares») o animan. **Nadie se ríe de ti justo cuando te ha ido mal; lo demás, libre** (§8).
6. Una pestaña abierta con la versión vieja no se rompe: ve el emoji de siempre (§9).

---

## 2. El catálogo

✔ ya dibujado. ✱ pica (§8). «Antes»: el emoji que ve quien tenga abierta la versión vieja. Entre paréntesis, logros que **ya existen**, comprobados uno a uno contra `server/data/achievements.js`. El catálogo, como datos, está en `shared/emotes.js`. Al dibujar uno se le pone `dibujo: 1` en su fila: hasta entonces ni se enseña ni se consigue, y quien ya cumpla lo recibe ese día.

| id | Nombre | Qué hace | Rareza | Cómo se consigue | Antes |
|---|---|---|---|---|---|
| `choca` ✔ | ¡Choca esos cinco! | Lumi levanta la mano y espera. Si alguien toca, chocan de un salto | común | Lo tienes desde el principio | 👍 |
| `hola` ✔ | ¡Hola, hola! | Cometa saca la cabeza por un agujero de la pantalla y saluda con las dos patas | común | Lo tienes desde el principio | 😄 |
| `ostras` ✔ | ¡Ostras! | A Tuerca se le salen los ojos con muelles y vuelven a su sitio, «boing» | común | Lo tienes desde el principio | 😮 |
| `uf` ✔ | ¡Uf, por los pelos! | Suspiro se seca la frente y se desinfla como un globo | común | Lo tienes desde el principio | 😅 |
| `pienso` ✔ | Déjame pensar… | A Olmo le salen engranajes de la cabeza y mastica una pluma | común | Lo tienes desde el principio | 🤔 |
| `aplauso` ✔ | ¡Plas, plas! | Olmo aplaude con las alas y se le caen hojas de la emoción | común | Lo tienes desde el principio | 🎉 |
| `animo` ✔ | ¡Tú puedes! | Lumi anima con dos pompones y rayos de luz detrás | común | Lo tienes desde el principio | 💪 |
| `encanta` ✔ | ¡Me encanta! | Brasa sopla un corazón de fuego que se hace enorme y estalla en corazoncitos | común | Lo tienes desde el principio | ❤️ |
| `calma` ✔ | Con calma | Lumi respira hondo dentro de una burbuja: se hincha, se deshincha y sonríe | común | Lo tienes desde el principio | 👍 |
| `risa` ✔ ✱ | ¡Me parto! | Lumi rueda por el suelo de la risa, de un lado a otro, con lagrimones | raro | Juega 10 partidas de preguntas (`partidas-10`) | 😄 |
| `bombilla` | ¡Ya lo tengo! | Tuerca tira de una cuerda y se enciende una bombilla más grande que él | raro | Acierta 100 preguntas (`aciertos-100`) | 🤔 |
| `esponja` | Cabeza de esponja | Una esponja con gafas absorbe letras y números y se pone gorda y feliz | épico | Responde 250 preguntas, aciertes o no (`respuestas-250`) | 🤔 |
| `piedra` ✔ | Me quedo de piedra | Cometa se convierte en estatua, se le posa un pájaro en la cabeza y revienta la piedra | legendario | Acierta 500 preguntas (`aciertos-500`) | 😮 |
| `equilibrio` | ¡Redondo! | Brasa hace equilibrios sobre una pelota con tres estrellas girando en la cola | épico | Termina una partida sin fallos (`perfecta-1`) | 🎉 |
| `escalera` ✔ | Paso a paso | Cometa sube a saltos una escalera que se enciende a su paso, y el último salto es doble y con voltereta | raro | Sube 5 peldaños de la Escalera en una partida (`escalera-peldanos`) | 💪 |
| `ultimo` | Me queda un corazón | Un corazoncito con tirita hace flexiones y le tiemblan los brazos | raro | Acierta 10 en una partida de Supervivencia (`supervivencia-10`) | 😅 |
| `prisas` ✱ | ¡Qué carreras! | Un despertador con zapatillas llega corriendo, frena derrapando y se sienta a beber agua | raro | Acierta 10 en un Contrarreloj (`contrarreloj-10`) | 😅 |
| `llanto` ✔ ✱ | Lloro a mares | A Suspiro le salen dos chorros de lágrimas, se hace un charco y pasa un barquito | épico | Supera en el Repaso 10 preguntas que habías fallado (`repaso-limpio-10`) | 😅 |
| `despegue` ✔ | ¡Despegamos! | La nave tiembla, despega entre nubes de humo y vuelve con paracaídas | raro | Supera tu primer nivel de la Campaña (`primer-nivel`) | 🎉 |
| `fiesta` ✔ | ¡Achís… confeti! | A Brasa le pica la nariz, coge aire, «¡chís!», y estornuda una lluvia de confeti | épico | Vence a tu primer jefe de planeta (`primer-jefe`) | 🎉 |
| `constelacion` | Constelación | Salen estrellas sueltas, Lumi las une con el dedo y aparece un dragón que se estira y se duerme | legendario | Reúne 100 estrellas en la Campaña (`estrellas-30` nivel 2) | 🎉 |
| `goma` | Borrón y a otra cosa | Una goma de borrar hace surf por una raya de lápiz y la va borrando | común | Termina tu primer crucigrama de un mapa (`cruci-primero`) | 😅 |
| `lapiz` ✔ | ¡Echo humo! | El lápiz escribe tan deprisa que se pone rojo, suda y echa humo | raro | Termina 10 crucigramas de los mapas (`cruci-hechos`) | 😅 |
| `lupa` | ¡Lo sospechaba! | Olmo sigue unas huellas con la lupa y se encuentra a sí mismo | raro | Adivina 5 palabras secretas antes de tiempo (`cruci-secretas`) | 🤔 |
| `paloma` | ¡Correo volando! | Una paloma con casco aterriza de barriga y saca un sobre con un corazón | raro | Un amigo termina un crucigrama que le has enviado (`cruci-enviar`) | ❤️ |
| `duo` | A cuatro manos | Dos lápices, uno grande y uno mordido, bailan agarrados y dibujan una espiral | épico | Completa 5 crucigramas a dúo (`cruci-duo`) | ❤️ |
| `abanico` | Barajo a ocho manos | Tinta baraja a toda velocidad con sus ocho brazos y una carta le cae en la cabeza | común | Termina una partida de La Última Carta | 😄 |
| `mascuatro` ✔ ✱ | ¡Me cayó el +4! | Le cae encima a Tinta un abanico de cartas enorme, se queda plana y saca una banderita blanca | épico | Termina 10 partidas de La Última Carta | 😅 |
| `domador` | A la segunda, sí | Un número con melena de león salta por el aro y se tumba a que le rasquen | épico | Acierta 3 operaciones que se te resistían (`clasicos-domar`), en las cartas o en Multiplica Birds | 💪 |
| `torre` | Torre de gelatina | La torre salta y se queda temblando como un flan | común | Termina una partida de ajedrez (`ajedrez-primera`) | 😮 |
| `tiovivo` | Caballo de tiovivo | El caballo sube y baja en su barra, con luces y musiquilla | raro | Termina 4 lecciones de ajedrez (`ajedrez-lecciones`) | 😄 |
| `jaque` ✔ ✱ | ¡Ay, mi rey! | El rey se marea y se tambalea; dos peones lo empujan para que no se caiga y la corona salta | épico | Termina 10 partidas de ajedrez (`ajedrez-partidas`) | 😅 |
| `reverencia` | ¡Buena partida! | Dos naves se inclinan una delante de la otra y se quitan el sombrero | raro | Juega una partida en línea, de lo que sea (`primera-batalla`) | 👍 |
| `hula` ✔ | Hula-planeta | Un planeta baila el hula-hoop con su propio anillo y la luna se lo pasa pipa | épico | Termina un Gran Viaje (`gran-viaje`) | 😄 |
| `tentetieso` | Me caigo y me levanto | Un tentetieso con cara de Lumi cae a un lado, al otro, y siempre acaba de pie | épico | Juega 30 duelos de torneo, ganes o no (`torneo-duelos`) | 💪 |
| `globo` ✔ | ¡Deberes hechos! | Olmo sube en globo mientras se marcan solas las casillas de su libreta | raro | Termina unos deberes | 🎉 |
| `libro` | Me ha atrapado | Un libro abraza a Cometa, se cierra con él dentro y asoma la cola | épico | Repasa lo que se te resistió en unos deberes | ❤️ |
| `todos` | ¡Entre todos! | Los siete guías van apretados en la cesta de un globo y saludan | épico | Vuela el globo de tu clase | 🎉 |
| `mano` | Te echo una mano | Tinta sujeta con cada brazo a alguien que se resbalaba | épico | Tu profe te da un premio por «Ayudar a los demás» | ❤️ |
| `pina` | ¡Equipo! | Muchas manos de colores se juntan en el centro y suben a la vez | raro | Tu clan completa su primera misión | ❤️ |
| `bandera` | ¡Nuestro clan! | Lumi y Brasa izan una bandera con el escudo del clan de quien lo manda y le saludan | raro | El planeta de tu clan llega a 5 zonas | 🎉 |
| `burbuja` | Paseo en burbuja | Cometa flota dentro de una pompa, da vueltas y se le escapa un pez | raro | Llega al nivel 10 | 😄 |
| `baile` ✔ | El bip-bop | Tuerca baila en una pista de luces, con ecualizador en la barriga | épico | Llega al nivel 20 | 😄 |
| `supernova` | Supernova | Una estrella se encoge, se encoge… y estalla en anillos de todos los colores | legendario | Llega al nivel 50 | 🎉 |
| `plantita` | Un poquito cada día | Olmo riega una semilla: brote, tallo y una flor que le da un beso | raro | Recoge 7 recompensas diarias, sin que sean seguidas (`recompensas-7`) | 💪 |
| `pompas` | Pompas | Lumi sopla pompas y dentro de cada una hay un planeta | común | En la tienda, por 150 monedas | 😄 |
| `sueno` ✔ ✱ | Qué sueñito | Cometa duerme hecho un ovillo, con gorro, y le sale una pompa por la nariz | raro | En la tienda, por 350 monedas | 🤔 |
| `pinguino` | Pingüino patinador | Un pingüino con bufanda patina, resbala y convierte el resbalón en pirueta | raro | En la tienda, por 350 monedas | 😅 |
| `cactus` | Cactus mimoso | Un cactus pide un abrazo, se pone corchos en los pinchos y vuelve a pedirlo | épico | En la tienda, por 700 monedas | ❤️ |
| `papel` | Dragón de papel | Una hoja se dobla sola y se vuelve un dragón de papel que echa a volar | legendario | Sale en los cofres | 🎉 |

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

- **8 huecos** en círculo de 264 px en el móvil: cada botón mide 62 px y el dibujo 48. En el centro, «Frases». Se abre con el botón de hoy y se cierra al elegir, al tocar fuera o con Escape, que devuelve el sitio al botón.
- **En los portátiles, durante la partida, es una tira junto al botón**: el círculo tapaba una respuesta. En las ventanas de las mesas de Clásicos sigue siendo el círculo.
- En las salas de espera, donde hoy hay una fila a la vista, los mismos ocho van en fila. En pantallas estrechas o con letra grande, detrás del botón.
- De entrada lleva los ocho primeros de la tabla, uno por cada emoji de antes: nadie nota que le falte algo.
- **En la rueda están quietos**, en su postura clave, dibujada a propósito para que se entienda a 48 px. Al pasar el ratón o el foco se mueve ese **y sale su nombre**: alguno, como «Hula-planeta», no se entiende solo con el dibujo.
- El botón **recorta en redondo**: el dibujo es cuadrado y a «El bip-bop» le asoman las esquinas del suelo.
- «Con calma» es el noveno de entrada: quien lo quiera en la rueda, lo pone.
- **La rueda no cambia durante la partida.** Los que pican se ven apagados los segundos en que no se pueden mandar (§8), sin decir por qué, y vuelven solos.
- Teclado: flechas para girar y Enter para mandar. En voz: «Lucía manda: Lloro a mares». Los alumnos juegan en portátiles con panel táctil: nada que obligue a arrastrar ni a mantener pulsado.

**Una rueda y una burbuja para todas las pantallas**: `public/js/ui/emotes.js` (CLIENT §9.4 ter). Antes había una en las salas y otra en cada mesa. Ahora cada mesa pone solo su ventana.

---

## 4. Mandar y ver

- Burbuja de 130 px pegada a la cara de quien lo manda (110 en pantallas bajas). Está lo que diga `emoteMs(id)`, vueltas enteras de 2,8 a 5 segundos, y se va.
- **Recorta la burbuja, con sus esquinas redondas, y no el dibujo**: la clase `em-burbuja`, en `emotes.css`. Si no, lo que se asoma un instante (la goma del lápiz, la cola de Brasa, un pompón) se ve cortado en línea recta antes de llegar al borde.
- Uno por persona: si manda otro, sustituye al anterior. Y pocos a la vez en pantalla, aunque manden muchos (§10).
- No tapa la mano de cartas, el tablero, la pregunta ni los botones, y no se puede tocar, salvo «¡Chócala!». **Lleva siempre el nombre**: en la partida hay fichas que solo enseñan la cara, y muchas caras son iguales. Los marcadores, los puntos y las clasificaciones tampoco se tapan si cabe en otro lado. Si no cabe junto a la cara, va al hueco libre más cercano; si no hay hueco, más pequeña y tumbada. Se aparta si cambia lo de debajo.
- A la vez, cuatro como mucho (tres en pantallas pequeñas). Las demás se cuentan en la última: «y 12 más».
- Si el dibujo no llega en 0,4 s, o no se conoce, sale el emoji de siempre.
- **Para no cansar**: uno cada 3 s, el mismo no más de una vez cada 6 s, dentro del tope de hoy (5 cada 10 s, contando frases). Son de la cuenta: otra pestaña no los quita. El servidor perdona medio segundo, por la red, y el que no sale no gasta. El botón enseña la espera con un aro, que empieza cuando vuelve el propio; no hay mensaje de error.
- **«No ver los emotes de…»**: tocar a una persona, en cualquier sala (`room_mute`, `cw_mute`, `bd_mute` y, en Clásicos, `tb_mute`). La otra persona no se entera. **Dura un día**, aunque se salga, se entre en otra sala o el juego se actualice a mitad de partida, o hasta que se quite. Es por cuenta; con invitados de clase, por su navegador, así que salir y volver a entrar no lo quita.

---

## 5. Chocar entre dos

«¡Choca esos cinco!» enseña en la burbuja de los demás un botón grande, **«¡Chócala!»**. Quien lo toca contesta, **aunque no tenga ese emote**. Hay 12 s, y el botón se va un poco antes para que nadie llegue tarde. Los dos personajes saltan y chocan con un estallido (dibujado: `chocados`), en el centro y con los dos nombres debajo; en mitad de un turno, pequeño y entre las dos caras.

Pueden contestar varias personas, una vez cada una. **En pantalla sale un solo choque** y los demás se suman debajo («Vega y 26 más»): en una clase de 28, si no, serían 27 seguidos. El 👍 de una pestaña antigua es un 👍 y nada más: no levanta la mano.

Si nadie contesta, el dibujo termina contento y ya está: ni «te han ignorado» ni cuenta atrás. No da monedas ni logros: si los diera, se haría por el premio. Los personajes son siempre Lumi y Brasa.

---

## 6. Dónde se consiguen y se cambian

**«Mi colección», pestaña «Mis emotes»** (`views/coleccion/emotes.js`): la rueda (al lado en el portátil, arriba en el móvil) y todos, por de dónde salen: primero lo que se gana jugando y al final los de entrada. Se toca un hueco y se elige quién va, o se toca un emote y se elige el hueco; uno que ya está en otro se cambia de sitio. **Los que faltan se ven**: el dibujo en silueta clara, el icono del juego y una barra con lo que se lleva («7 de 10»). Al tocarlo se mueve, dice cómo se consigue y ofrece **«Ir a jugar»**. Arriba del todo, **«El que tienes más cerca»**. Con el modo apagado en el Panel, la tarjeta lo dice, igual que en los guías (`blocked`).

**No van en `CATALOG`.** Es la misma decisión que con los guías (GUIAS §4.1): ese catálogo decide qué sale en los cofres y con qué probabilidad, la oferta del día y el logro «Con mucho estilo». Van en `shared/emotes.js` y en su tabla.

**Tienda**: apartado «Emotes», solo con monedas. Debajo de los que se venden, los que se ganan jugando y cómo. Los cuatro cuestan 1.550 monedas en total. Fuera de la oferta del día: nada de «solo hoy». Se ven moverse antes de comprar.

**Cofres**: un sorteo **aparte y al final**, como las ayudas de crucigramas (`services/chests.js`): lo de antes sale igual, con las mismas probabilidades. Madera 4 %, plata 10 %, oro 25 %. Salen `papel` y los cuatro de la tienda, **nunca uno repetido**; con todos conseguidos, el sorteo no se hace. Los porcentajes se dicen en la ayuda. [simulado] Abriendo 30 de madera, 1 de plata y 4 de oro al mes salen unos dos.

**Niveles 10, 20 y 50**: además del premio de siempre. `LEVEL_TRACK` no se toca (hay un test que la fija); el Camino los pinta leyendo `shared/emotes.js`.

**Al conseguir uno** sale su ventana (`online/emote-news.js`), detrás de los premios de siempre y de los guías: animado, con lo que hace, cómo se consigue y «Ponerlo en mi rueda». Si al publicar le tocan veinte, van en **una**: uno en grande y los demás debajo, para tocarlos. `showRewards` no los enseña, para que no salgan dos veces. Como con los guías, nunca en mitad de una partida (`NOT_HERE`: las de los guías y, además, las lecciones y los retos de ajedrez, su torneo y las pizarras). Se da por visto al pulsar un botón o Escape; si la cierra un cambio de pantalla, vuelve a salir en la siguiente tranquila. Al ponerlo en la rueda, la que esté a la vista en ese final ya lo lleva.

**La cuenta del profe** los tiene todos abiertos («Abierto»), para enseñarlos, y puede ponerlos en su rueda. No cuentan como conseguidos.

**Sin dibujos** (no llegan, o no hay red), en todas estas pantallas sale el emoji de siempre en su sitio (`views/coleccion/dibujo.js`).

---

## 7. Movimiento, sonido y ajustes

- **«Menos movimiento»** (el ajuste o el del sistema): la postura quieta, sin rebote, 2,5 s. Se entiende igual.
- **Sonido**: de 0,2 a 0,5 s, de dos a cuatro notas con el motor que ya hay (`audio/sfx.js`, sin archivos). Cada emote tiene las suyas (`EMOTE_TUNES`). Quien recibe lo oye a la mitad, y como mucho uno cada 2 s. Nunca en la sala de clase, en preguntas con sonido ni mientras el juego lee en voz alta.
- **Ajustes, «Emotes de los demás»** (en Juego): Moviéndose · Quietos · No verlos. Y «Sonido de los emotes» (en Sonido). Solo con cuenta, que es donde se guardan: `me.settings.emotes` y `emoteSounds`.
- **Panel del profe**: «Emotes y frases en las partidas», encendido de fábrica. En las salas de clase **del Trivial** siguen apagados, como ahora: el servidor admite encenderlos (`config.emotes`), pero ninguna pantalla lo ofrece. Las mesas de Clásicos de una clase (Dibuja y el torneo de ajedrez incluidos) no tienen ese ajuste: ahí solo manda el Panel. Apagado, «Mis emotes» lo dice y deja cambiar la rueda. Los del chat del clan van con el chat.

---

## 8. Que no se burlen

**Nadie se ríe de ti justo cuando te ha ido mal. Lo demás, libre.** Lo aplica el servidor.

Seis emotes **pican** (`pica`, en el catálogo): «¡Me parto!», «Lloro a mares», «¡Me cayó el +4!», «¡Ay, mi rey!», «Qué sueñito» y «¡Qué carreras!». Los otros 44 se pueden mandar siempre: con una pregunta abierta, en la solución, al ganar, en la espera y al acabar. Los seis, también, menos en dos momentos:

1. **En la calma**: los segundos en que a **otra persona** le va mal o le acaba de ir mal. Quien lo sufre sí los tiene, que es quien puede quejarse: si te cae un +4, puedes mandar «¡Me cayó el +4!».
2. **Yendo por delante**: quien ha acabado y tiene a alguien por detrás, hasta que empieza la partida siguiente. Pero lo celebra lo que quiera.

Las frases valen siempre, menos en Dibuja y adivina. A una pestaña antigua (§9), en la calma solo se le para el 😄.

### Cuándo hay calma

| Sala | Cuándo |
|---|---|
| Trivial | mientras se ven la solución y la clasificación, si ha fallado o no ha contestado alguien que sigue en la sala |
| Duelos del torneo | igual. A oscuras, en la Gran Final, en la Copa Galaxia y en la última pregunta, quien acierta **siempre**: si dependiera de los demás, su rueda le chivaría lo que no se dice |
| El Gran Viaje | en la solución de un turno, los demás, si falla quien juega (lo ven todos). En la de la ballena y los minijuegos, quien no ha fallado, haya fallado alguien o no: allí nunca se dice quién falla |
| Crucigrama a dúo | 4 s después de que la otra persona falle una palabra o la secreta, o hasta completarlo |
| La Última Carta | mientras otra persona calcula, decide si se cree un +4 o tiene que robar los que se han sumado · y 4 s después de que falle la operación, robe por un +2 o un +4, pierda el turno, la pillen sin avisar, salga perdiendo de una duda o acabe con más cartas por un 7 o un 0 |
| Ajedrez, también en su torneo | 4 s después de que a la otra persona le coman una pieza o le den jaque |
| Dibuja y adivina | no hace falta: tiene su regla, más abajo |

- **Manda lo último que ha pasado.** Si a Ana le saltan el turno y enseguida Leo falla su operación, Ana tampoco se ríe de él.
- Los 4 s cuentan **desde que acaba de verse en la mesa**, no desde la jugada: la animación de un +4 dudado dura casi eso.

### Quién va por delante

Se sabe al acabar la partida, en la última solución del Trivial, entre ronda y ronda de cartas y, en la carrera de crucigramas, desde que cada cual termina el suyo.

- Vale para todos los puestos, no solo para quien gana: de tres, tampoco la segunda persona se ríe de la última.
- Sigue en la sala de espera: «Otra partida» no es permiso para reírse.
- En la carrera cuenta el puesto, no si se cobra la victoria. A dúo no gana nadie a nadie: no se aplica.

### El momento

El servidor calcula **para cada persona** en qué momento está la sala, lo usa él y se lo manda en su instantánea, en `you.moment` (`cw_board` lleva también `moment`). La rueda no adivina nada: apaga lo que diga `valeAhora(emote, momento, horaDelServidor)`. Lo que no pasa no viaja, y casi siempre es `{}`; quien no puede mandar (el profe en clase, quien mira una mesa) no lo recibe.

| Campo | Qué quiere decir |
|---|---|
| `calma` | a otra persona le acaba de ir mal. Con `hasta`, se acaba sola a esa hora; sin él, con la instantánea siguiente |
| `delante` | ha acabado y alguien que sigue en la sala ha quedado, o va, por detrás |
| `solo` | en Dibuja y adivina: `'animos'` o `'nada'` |

### Dibuja y adivina: que no sirvan de chuleta

La regla que ya tenía ese juego con los emojis (docs/DIBUJA.md §2.2), con los dibujos. Va en `you.moment.solo` y la aplica `valeAhora`; de las frases dice `fraseVale(momento)`.

| `solo` | A quién y cuándo | Qué puede mandar |
|---|---|---|
| `'nada'` | a quien dibuja, y a quien ya sabe la palabra (la ha visto, la ha acertado o la ha pillado en secreto), mientras se mira la tarjeta y se dibuja | nada: ni emotes, ni frases, ni «¡Chócala!» |
| `'animos'` | a los demás en ese rato; a todo el mundo, al enseñar el dibujo, en la galería y en el final | los que sustituyen a 👍, 💪 y ❤️: «¡Choca esos cinco!», «Con calma», «¡Tú puedes!», «Paso a paso», «¡Me encanta!»… Ninguna frase |

Sin `solo` (en la espera y entre dibujo y dibujo), como en cualquier mesa. Al pillarla en secreto **no llega instantánea**, para que nadie lo note: solo `tb_did { verdict: 'right', secret: true }`. Desde ahí, y hasta la siguiente, la pantalla cuenta con `solo: 'nada'`.

### Lo demás

- **En el chat del clan** valen todos menos los que pican: allí se ponen debajo del mensaje de otra persona. El servidor contesta `emote_not_here`.
- **Para los siguientes**: si a quien acaba de perder le puede sonar a burla, lleva `pica`; si duele siempre, no entra. Descartados: señalar con el dedo, bostezar, llorar «de pega», sacar la lengua, decir adiós y el reloj metiendo prisa.
- Un juego nuevo de Clásicos dice cuándo hay calma en su `calm` de `tables-lib/games.js`; cómo, en `tables-lib/calm.js`. Si no dice nada, solo rige lo del final.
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
| Pestaña nueva, servidor viejo (vuelta atrás) | ignora `em` y reenvía el emoji | **[medido]** en las cuatro familias, con mensajes |
| Servidor nuevo, pestaña vieja mirando | lee `i` o `id` y pinta el emoji de siempre | **[medido]** en las cuatro, en Chromium y con el juego publicado |
| Pestaña vieja mandando | llega solo `i`. La nueva pinta **el emoji pequeño**, no el emote de ese hueco | **[medido]** |
| Emote que aún no conoce | pinta el emoji | hecho en la pantalla |

- **Por qué el emoji pequeño**: a un mensaje sin `em` solo se le aplica el tope de siempre (5 cada 10 s). Si la pantalla nueva lo pintara como un emote, serviría para saltarse los frenos.
- El servidor **pone él** el emoji a partir de `em` (`viejo` del catálogo) y comprueba que existe, que es suyo y que ahora se puede. No se fía de la pestaña. Si no es suyo, `emote_locked`; si ahora no toca, `emote_wait`; si ya no se puede chocar, `emote_late`. Ninguno se enseña.
- Chocar: quien contesta manda `{ kind: 'emote', em: 'choca', to: 'p1' }`; el servidor comprueba que `p1` lo mandó, con `em`, hace menos de 12 s y reparte `{ …, em: 'chocados', with: 'p1' }`. La pestaña vieja ve un 👍.
- Invitados: los de entrada. Cuentas de profe: todos, como el resto de cosméticos (`access.opensAll`).
- La grada del torneo se queda con sus 8 ánimos (`to_cheer`).
- Chat del clan: guarda solo el id (CLAN §8.2).

---

## 10. Peso

| [medido] | |
|---|---|
| Código de los 23 dibujos | 69 KB, **28 KB** comprimidos, en tres archivos más la caja y `index.js`: solo se pide el del emote que se usa |
| Movimientos (CSS) | 81 KB, **14 KB** comprimidos |
| Cada dibujo | 318 piezas y 35 movimientos el que más |
| Los 50, a este paso [supuesto] | unos 90 KB comprimidos. Nada en el arranque |
| La primera vez que se pide la rueda | de 0,7 a 1 s en un ordenador muy cargado; después, al momento. Un dibujo en frío, 0,3 s sin contar la red |

Fotogramas por segundo con 0, 1, 4 y 8 a la vez: 61, 60, 47 y 38. Es Chromium sin tarjeta gráfica y con el ordenador muy cargado: sirve para comparar, no como dato de una tableta. Por eso los topes van en el diseño:

- **Como mucho 4 moviéndose a la vez**; en pantallas de menos de 600 px, 3. Los demás salen quietos.
- Solo se animan `transform`, `opacity` y el trazo del agua. Al irse, el dibujo se quita de la página.
- La rueda se dibuja una vez y se guarda. Se pide **al entrar en la sala**, en un momento tranquilo, no al abrirla. El dibujo de otra persona se pide al llegar; si tarda más de 400 ms, sale el emoji.
- En una clase pueden mandar muchos a la vez (28 personas, 5 cada una: 140 llegan a cada pantalla en 185 ms [medido]). La pantalla enseña los que caben y junta los demás.
- **Presupuesto** para los que faltan, vigilado por un test: 320 piezas y 40 movimientos por emote.
- En el servidor, por sala: el último emote que se contesta entre dos, a quién le ha pasado algo y cómo ha quedado cada cual. Todo cabe en lo que ya se guarda al actualizar, y la memoria no sube [medido con 28].

---

## 11. Safari

- [medido] En **WebKitGTK 2.52**, el motor de Safari, los 23 se ven como en Chromium. **No** se ha probado en un iPad ni en un iPhone de verdad: hay que hacerlo antes de publicar.
- Si un archivo no llega, Safari no lo vuelve a pedir hasta recargar la página: mientras tanto sale el emoji (docs/CLIENT.md §4.10 ter).
- Un test vigila lo que da problemas (`tests/unit/emotes-dibujos.test.js`): sin `filter`, `mask`, `clip-path` ni mezclas en CSS, sin `<text>`, `foreignObject` ni SMIL, sin animar trazados, nunca un atributo `transform` y un movimiento en la misma pieza, todo giro con su centro en píxeles y `viewBox` desde 0 0. Y quien se mueve dice dónde empieza y dónde acaba: lo que no diga lo coge de la postura quieta, y al retocarla cambiaría el movimiento.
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
- **Si dar un emote falla, el premio se cobra igual**: queda en el registro y se da al volver a entrar.
- `services/emotes.js`, con el modelo de `services/guides.js`: `settle(userId)` mira **lo que hay guardado**, no lo que acaba de pasar, así que se puede repetir y reconoce lo de antes. Los de logros miran la **medida** del logro (`metric`), no si está dado: un logro oculto por un modo apagado no deja a nadie sin su emote.
- De los deberes: `assignment_people.finished_at` (también fuera de plazo), `fixes` para el repaso y `goal_at` para el globo; y los de antes, con `homework_attempts.finished_at`, que existe desde la migración 430 [medido].
- Del clan: `clan_missions.done_at` de alguna clase suya, y las zonas abiertas que diga PLANETA.
- `GET /api/emotes` (los que tengo, la rueda y lo que llevo de cada uno) · `PUT /api/emotes/wheel` `{ ids: [8] }` · `POST /api/emotes/seen`. Se compra por `/api/shop`, tipo `emote`. `rewards.emotes` viaja en los premios; una pestaña vieja lo ignora.
- Borrar la cuenta los borra. Van en «Descargar mis datos».
- Si un emote se retira, se quita de la rueda al leerla y entra uno de entrada; quien lo tenía lo conserva guardado.
- «No ver sus emotes» vive en la sala y, durante un día, en la memoria del servidor: no hay tabla. Un reinicio conserva las salas, no lo de las demás.
- **Si se vuelve a la versión publicada** [medido]: nadie pierde sus emotes ni su rueda, y lo que se gane allí se reconoce al volver. Pero si allí alguien cambia cualquier otro ajuste, los suyos de emotes («Quietos», «sin sonido») vuelven a los de fábrica, y si el profe toca otro interruptor, el de los emotes vuelve a encendido. Hay que apuntarlo en el plan de vuelta: después, repasar el Panel.

---

## 13. Construirlo

| | | |
|---|---|---|
| **1. Base** | Hecha | `shared/emotes.js`, migración 600, `services/emotes.js`, `routes/emotes.js` y `realtime/lib/emotes.js`, que usan las cuatro familias. En las mesas, además, `tables-lib/calm.js`. También cofres, tienda, premios, niveles, deberes, Panel, ajustes, «Descargar mis datos» y borrar la cuenta. Mensajes y respuestas, con ejemplos, en API §20.2.9 y §30 |
| **2. Los 22 dibujos** | Hechos | `public/js/art/emotes/` (`index.js`, `kit.js`, `primeros.js`, `gente.js`, `juegos.js`) y `public/css/emotes.css`. Cómo se usan, en CLIENT §9.4 bis |
| **3. Las pantallas** | Hechas | Una rueda y una burbuja para todas las salas (`public/js/ui/emotes.js`, CLIENT §9.4 ter), con los dibujos, chocar, no ver a alguien y el sonido. «Mis emotes», la ventana de emote nuevo, tienda, cofres, Camino de niveles, ajustes, Panel, ayuda y privacidad (§6 y §7). `VIEWS_VERSION` 19 |
| **4. Los otros 28**, en dos tandas | Falta | Primero los que se consiguen con lo que más se juega; la segunda, con lo que pidan los niños. Mientras no estén, no aparecen en la mochila: nada de «próximamente» |

**Con los tres primeros se puede publicar**, sin esperar al clan. Con 22, en la tienda y en los cofres solo está «Qué sueñito»: quien ya lo tenga no verá emotes en los cofres hasta que se dibujen más.

Para dibujar más: 260 × 260, los guías de la casa como protagonistas, **un chiste pequeño con principio, sorpresa y final**, la postura quieta aparte, y verlo en marcha a varios momentos, no solo en cuatro. **La postura quieta se juzga a 48 px, sin el nombre y con un punto por píxel**: así se vio que «¡Plas, plas!» parecía reírse, que en «¡Me cayó el +4!» no se veía a nadie debajo y que «Paso a paso» parecía un podio. Los tres, y «¡Ay, mi rey!», están rehechos.

---

## 14. Pruebas exigidas

| Qué | Dónde |
|---|---|
| Ids únicos, logros que existen con ese nivel, los de entrada cubren los 8 emojis, los que pican y cuándo | `tests/unit/emotes-catalogo.test.js` |
| La migración, dos veces y con la versión publicada en medio | `tests/unit/emotes-migracion.test.js` |
| **Los porcentajes de los cofres y la tabla de niveles no cambian** | `tests/unit/emotes-cofres.test.js` |
| Dibujos: presupuesto, Safari, el tope de 4 a la vez, menos movimiento, imagen igual que el dibujo | `tests/unit/emotes-dibujos.test.js` |
| `settle` repetido no hace nada, lo ya ganado se reconoce (también con deberes antiguos), rueda, tienda, Panel, ajustes, datos | `tests/integration/emotes-servidor.test.js` |
| En las cuatro familias: el que no se tiene, frenos, chocar a tiempo, tarde y a quien no lo mandó, «No ver sus emotes», actualización a medias | `tests/integration/emotes-salas.test.js` |
| Pregunta abierta, calma, final, «Otra partida», clase, duelos, carrera, a dúo y El Gran Viaje | `tests/integration/emotes-momentos.test.js` |
| Cartas y ajedrez: el +4, la deuda, el robo, el salto, el 7 y el 0, entre rondas, jaque | `tests/integration/emotes-mesas.test.js` |
| Mensajes cruzados de versión en las cuatro familias | `tests/integration/emotes-versiones.test.js` y, en un navegador con el juego publicado, `emotes-navegador.test.js`. Las dos necesitan `TG_PUBLICADA`; sin ella se saltan |
| «Mis emotes» (portátil y 360 px, 44 px, teclado), rueda guardada, compra, cofre, veinte a la vez, sin dibujos, cuenta del profe | `tests/integration/emotes-mochila-navegador.test.js` |
| Quietos, No verlos y sin sonido guardados; el interruptor del Panel en vivo; dónde no sale la ventana | `tests/integration/emotes-ajustes-navegador.test.js` |
| La rueda y la burbuja por dentro | `tests/unit/emotes-rueda.test.js` |
| En las cuatro familias, con navegador: mandar y ver, que no tape nada (tampoco cuatro a la vez el marcador del Trivial), teclado, calma, final, chocar, no ver, ajustes, Panel, sin dibujos y la pestaña de ahora con el servidor publicado (`TG_PUBLICADA`) | `tests/integration/emotes-salas-navegador.test.js` |
| De principio a fin, en las cuatro familias y en ajedrez: ganarlo jugando, su ventana, ponerlo en la rueda y que lo vea la otra pantalla | `tests/integration/emotes-ganar-navegador.test.js` |

---

## 15. Descartado

| Se propuso | Por qué no |
|---|---|
| 60 emotes en la primera tanda | Había de relleno. Quedan 50, y se sale con 22 |
| Cuatro combos | Uno, que es el dibujado. Brindar, abrazar y la ola, si «chocar» gusta |
| Dibujar cada pareja posible de guías | Serían 49 dibujos |
| Más reglas: solo ánimos en la calma, nada de uno mismo con una pregunta abierta, una celebración por partida | «No lo hagas muy estricto» (el dueño). Con que esperen seis basta |
| Decir por qué no sale un emote («alguien ha fallado») | Señalaría a quien ha fallado |
| Calma también para quien ha fallado | Es quien puede quejarse: «Lloro a mares» suyo hace gracia a todos |
| Emotes que solo se consiguen siendo el mejor, o que caduquen | Va contra las normas del juego |

---

## 16. Medido y supuesto

**Medido**: los 23 se ven y se mueven bien en Chromium y en WebKitGTK · los logros que se usan existen con ese nivel · el servidor publicado aguanta el campo `em` en las cuatro familias, y una pestaña con el juego publicado juega contra este · 900 cofres con las mismas semillas, iguales salvo el emote añadido (3,6, 10,3 y 25,2 %) · compras a la vez, una sola se cobra · publicada, nueva, publicada y nueva con 16 cuentas: cada una recibe los suyos una vez · 28 invitados mandando a la vez.

**Supuesto**: que en los portátiles del colegio van fluidos 4 a la vez · que los niños entiendan cada uno a 48 px sin el nombre: aún no lo ha mirado ninguno · los gustos y los aciertos con los que se ha simulado el ritmo (§2) · los sonidos, que en la muestra son aproximados.

**Detalle**: Suspiro sale en «Lloro a mares» antes de que quien juega lo tenga como guía. No estropea la sorpresa de Halloween: su silueta ya se enseña.
