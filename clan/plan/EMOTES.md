# Emotes: muchos, elaborados y que se consiguen jugando

> **Ya no manda este plan: manda `proyecto/docs/EMOTES.md`.** Se guarda por las razones y las medidas. Ha cambiado: 50 emotes en vez de 60 · un solo combo, el de chocar · sin tonos: solo seis emotes, los que pican, esperan en la calma y al ganar; los demás, siempre · en el chat, todos menos esos seis · uno cada 3 s y el mismo cada 6 · primero una rueda y una burbuja comunes a todas las salas · la ballena es ahora un dragón · seis dibujos rehechos: el rey, la escalera, el +4, el estornudo, los pompones y la cabeza de «Lloro a mares».

Diseño, sin construir nada en el juego. Muestra: `maquetas/emotes/muestra.html` (un archivo, se abre con doble clic). Fotogramas: `capturas/emotes-lamina-fotogramas.png`.
«Comprobado» quiere decir probado o leído en el código; lo demás está marcado como supuesto en §14.

## 1. Lo que se decide

1. **60 emotes** en la primera tanda, todos dibujos propios: 9 de entrada, 41 que se ganan jugando, 7 de la tienda y 3 que solo salen en cofres. Hay 16 dibujados de verdad, más el choque de manos entre dos.
2. Cada cual lleva **8 en su rueda** y los cambia en la mochila. Las 8 frases rápidas siguen, en el centro de la rueda.
3. Se ganan casi siempre por **jugar, terminar, aprender, ayudar o seguir viniendo**. Solo uno pide no fallar, y ninguno pide ganar a otra persona.
4. Nada caduca, nada se pierde, nada cuesta dinero ni gemas. Lo que ya se tenía hecho cuenta: al publicarlo, cada cual recibe de golpe los suyos.
5. Todos los nombres hablan **de quien lo manda** («¡Me cayó el +4!», «Lloro a mares») o animan. Quien gana no puede mandar los de llorar ni los de reír al acabar (§8).
6. Una pestaña abierta con la versión vieja no se rompe: ve el emoji de siempre (§9).

## 2. Catálogo de la primera tanda

✔ = ya dibujado en la muestra. «Antes» es el emoji que ve quien tenga abierta la versión vieja. Los nombres entre paréntesis son logros que **ya existen**: comprobados uno a uno contra `server/data/achievements.js` con `pruebas/emotes/catalogo.mjs`. El catálogo, como datos, está en `maquetas/emotes/catalogo.js` y pasa tal cual a `shared/emotes.js`.

| id | Nombre | Qué hace | Rareza | Cómo se consigue | Antes | Tono |
|---|---|---|---|---|---|---|
| `choca` ✔ | ¡Choca esos cinco! | Lumi levanta la mano y espera. Si alguien toca, chocan de un salto | común | Lo tienes desde el principio | 👍 | todos |
| `hola` | ¡Hola, hola! | Cometa saca la cabeza por un agujero de la pantalla y saluda con las dos patas | común | Lo tienes desde el principio | 😄 | todos |
| `ostras` | ¡Ostras! | A Tuerca se le salen los ojos con muelles y vuelven a su sitio, «boing» | común | Lo tienes desde el principio | 😮 | todos |
| `uf` | ¡Uf, por los pelos! | Suspiro se seca la frente y se desinfla como un globo | común | Lo tienes desde el principio | 😅 | mio |
| `pienso` | Déjame pensar… | A Olmo le salen engranajes de la cabeza y mastica una pluma | común | Lo tienes desde el principio | 🤔 | mio |
| `aplauso` ✔ | ¡Plas, plas! | Olmo aplaude con las alas y se le caen hojas de la emoción | común | Lo tienes desde el principio | 🎉 | todos |
| `animo` ✔ | ¡Tú puedes! | Lumi anima con dos pompones y rayos de luz detrás | común | Lo tienes desde el principio | 💪 | animo |
| `encanta` | ¡Me encanta! | Brasa sopla un corazón de fuego que se hace enorme y estalla en corazoncitos | común | Lo tienes desde el principio | ❤️ | animo |
| `calma` | Con calma | Lumi respira hondo dentro de una burbuja: se hincha, se deshincha y sonríe | común | Lo tienes desde el principio | 👍 | animo |
| `risa` ✔ | ¡Me parto! | Lumi rueda por el suelo de la risa, de un lado a otro, con lagrimones | raro | Juega 10 partidas del Trivial (`partidas-10`) | 😄 | mio |
| `bombilla` | ¡Ya lo tengo! | Tuerca tira de una cuerda y se enciende una bombilla más grande que él | raro | Acierta 100 preguntas (`aciertos-100`) | 🤔 | mio |
| `esponja` | Cabeza de esponja | Una esponja con gafas absorbe letras y números y se pone gorda y feliz | épico | Responde 250 preguntas, aciertes o no (`respuestas-250`) | 🤔 | mio |
| `piedra` ✔ | Me quedo de piedra | Cometa se convierte en estatua, se le posa un pájaro en la cabeza y revienta la piedra | legendario | Acierta 500 preguntas (`aciertos-500`) | 😮 | mio |
| `equilibrio` | ¡Redondo! | Brasa hace equilibrios sobre una pelota con tres estrellas girando en la cola | épico | Termina una partida sin fallos (`perfecta-1`) | 🎉 | fiesta |
| `escalera` ✔ | Paso a paso | Una estrella sube peldaños que se encienden y, arriba, se marca un baile bajo un foco | raro | Sube 5 peldaños de la Escalera en una partida (`escalera-peldanos`) | 💪 | mio |
| `ultimo` | Me queda un corazón | Un corazoncito con tirita hace flexiones y le tiemblan los brazos | raro | Acierta 10 en una partida de Supervivencia (`supervivencia-10`) | 😅 | mio |
| `prisas` | ¡Qué carreras! | Un despertador con zapatillas llega corriendo, frena derrapando y se sienta a beber agua | raro | Acierta 10 en un Contrarreloj (`contrarreloj-10`) | 😅 | pausa |
| `llanto` ✔ | Lloro a mares | A Suspiro le salen dos chorros de lágrimas, se hace un charco y pasa un barquito | épico | Supera en el Repaso 10 preguntas que habías fallado (`repaso-limpio-10`) | 😅 | mio |
| `despegue` ✔ | ¡Despegamos! | La nave tiembla, despega entre nubes de humo y vuelve con paracaídas | raro | Supera tu primer nivel de la Campaña (`primer-nivel`) | 🎉 | todos |
| `fiesta` ✔ | ¡Achís… confeti! | A Brasa le pica la nariz, coge aire y estornuda una lluvia de confeti | épico | Vence a tu primer jefe de planeta (`primer-jefe`) | 🎉 | fiesta |
| `mapa` | ¿Dónde estoy? | Cometa abre un mapa, y otro trozo, y otro, hasta que el mapa se lo come | raro | Supera 20 niveles de la Campaña (`niveles-20`) | 🤔 | mio |
| `constelacion` | Constelación | Salen estrellas sueltas, Lumi las une con el dedo y aparece una ballena que nada | legendario | Reúne 100 estrellas en la Campaña (`estrellas-30` nivel 2) | 🎉 | fiesta |
| `goma` | Borrón y a otra cosa | Una goma de borrar hace surf por una raya de lápiz y la va borrando | común | Termina tu primer crucigrama de un mapa (`cruci-primero`) | 😅 | mio |
| `lapiz` ✔ | ¡Echo humo! | El lápiz escribe tan deprisa que se pone rojo, suda y echa humo | raro | Termina 10 crucigramas de los mapas (`cruci-hechos`) | 😅 | mio |
| `lupa` | ¡Lo sospechaba! | Olmo sigue unas huellas con la lupa y se encuentra a sí mismo | raro | Adivina 5 palabras secretas antes de tiempo (`cruci-secretas`) | 🤔 | mio |
| `paloma` | ¡Correo volando! | Una paloma con casco aterriza de barriga y saca un sobre con un corazón | raro | Un amigo termina un crucigrama que le has enviado (`cruci-enviar`) | ❤️ | todos |
| `duo` | A cuatro manos | Dos lápices, uno grande y uno mordido, bailan agarrados y dibujan una espiral | épico | Completa 5 crucigramas a dúo (`cruci-duo`) | ❤️ | todos |
| `abanico` | Baraja musical | Las cartas se abren y se cierran como un acordeón y salen notas | común | Termina una partida de La Última Carta | 😄 | todos |
| `mascuatro` ✔ | ¡Me cayó el +4! | Le cae encima a Tinta una carta enorme, se queda plana y saca una banderita blanca | épico | Termina 10 partidas de La Última Carta | 😅 | mio |
| `numeros` | Baile de números | Un 7, un 8 y un 56 bailan en fila con sombrero y se cambian el sitio | raro | Resuelve bien 25 operaciones en tu turno (`clasicos-calculo`) | 🎉 | todos |
| `domador` | A la segunda, sí | Un número con melena de león salta por el aro y se tumba a que le rasquen | épico | Acierta 3 operaciones que se te resistían (`clasicos-domar`) | 💪 | mio |
| `torre` | Torre de gelatina | La torre salta y se queda temblando como un flan | común | Termina una partida de ajedrez (`ajedrez-primera`) | 😮 | todos |
| `tiovivo` | Caballo de tiovivo | El caballo sube y baja en su barra, con luces y musiquilla | raro | Termina 4 lecciones de ajedrez (`ajedrez-lecciones`) | 😄 | todos |
| `jaque` ✔ | ¡Ay, mi rey! | El rey se marea y se desmaya; dos peones llegan a tiempo con un cojín | épico | Termina 10 partidas de ajedrez (`ajedrez-partidas`) | 😅 | mio |
| `reverencia` | ¡Buena partida! | Dos naves se inclinan una delante de la otra y se quitan el sombrero | raro | Juega una partida en línea, de lo que sea (`primera-batalla`) | 👍 | todos |
| `brindis` | ¡Por la revancha! | Una taza de chocolate se levanta. Si alguien toca, brindan y salpican nubes de azúcar | raro | Juega 10 partidas en línea, ganes o no (`batallas-10`) | ❤️ | todos |
| `hula` ✔ | Hula-planeta | Un planeta baila el hula-hoop con su propio anillo y la luna se lo pasa pipa | épico | Termina un Gran Viaje (`gran-viaje`) | 😄 | todos |
| `ola` | ¡La ola! | Los guías hacen la ola. Quien toca se suma: con cuatro, cruza la pantalla un pez | raro | Termina un torneo (`torneo-1`) | 🎉 | todos |
| `tentetieso` | Me caigo y me levanto | Un tentetieso con cara de Lumi cae a un lado, al otro, y siempre acaba de pie | épico | Juega 30 duelos de torneo, ganes o no (`torneo-duelos`) | 💪 | mio |
| `globo` ✔ | ¡Deberes hechos! | Olmo sube en globo mientras se marcan solas las casillas de su libreta | raro | Termina unos deberes | 🎉 | todos |
| `libro` | Me ha atrapado | Un libro abraza a Cometa, se cierra con él dentro y asoma la cola | épico | Repasa lo que se te resistió en unos deberes | ❤️ | mio |
| `todos` | ¡Entre todos! | Los siete guías van apretados en la cesta de un globo y saludan | épico | Vuela el globo de tu clase | 🎉 | todos |
| `mano` | Te echo una mano | Tinta sujeta con cada brazo a alguien que se resbalaba | épico | Tu profe te da un premio por «Ayudar a los demás» | ❤️ | animo |
| `pina` | ¡Equipo! | Muchas manos de colores se juntan en el centro y suben a la vez | raro | Tu clan completa su primera misión | ❤️ | todos |
| `burbuja` | Paseo en burbuja | Cometa flota dentro de una pompa, da vueltas y se le escapa un pez | raro | Llega al nivel 10 | 😄 | todos |
| `baile` ✔ | El bip-bop | Tuerca baila en una pista de luces, con ecualizador en la barriga | épico | Llega al nivel 20 | 😄 | todos |
| `supernova` | Supernova | Una estrella se encoge, se encoge… y estalla en anillos de todos los colores | legendario | Llega al nivel 50 | 🎉 | fiesta |
| `plantita` | Un poquito cada día | Olmo riega una semilla: brote, tallo y una flor que le da un beso | raro | Recoge 7 recompensas diarias, sin que sean seguidas (`recompensas-7`) | 💪 | todos |
| `lista` | ¡Tachado! | Tinta tacha ocho tareas a la vez y se hace un lío con los brazos | raro | Completa 5 misiones (`misiones-5`) | 🎉 | mio |
| `abrazo` | Abrazo gigante | Suspiro abre los brazos hasta los bordes. Si alguien toca, se abrazan | raro | Añade a tu primer amigo (`primer-amigo`) | ❤️ | todos |
| `palomitas` | ¡Qué emoción! | Un cubo de palomitas con ojos salta y se come una de las suyas | común | En la tienda, por 150 monedas | 😮 | todos |
| `calcetin` | Calcetín perdido | Un calcetín busca a su pareja, la encuentra y se hacen una bola | común | En la tienda, por 150 monedas | 🤔 | todos |
| `pompas` | Pompas | Lumi sopla pompas y dentro de cada una hay un planeta | común | En la tienda, por 150 monedas | 😄 | todos |
| `sueno` ✔ | Qué sueñito | Cometa duerme hecho un ovillo, con gorro, y le sale una pompa por la nariz | raro | En la tienda, por 350 monedas | 🤔 | pausa |
| `tostada` | ¡Cling! | Una tostadora lanza dos tostadas, que hacen una voltereta y caen en su plato | raro | En la tienda, por 350 monedas | 😮 | todos |
| `orquesta` | Orquesta de bolsillo | Brasa dirige a tres tornillos que tocan el triángulo, la tuba y los platillos | épico | En la tienda, por 700 monedas | 🎉 | fiesta |
| `volcan` | Volcán de purpurina | Un volcán aguanta el hipo, hipa, vuelve a hipar y suelta purpurina | épico | En la tienda, por 700 monedas | 🎉 | fiesta |
| `pinguino` | Pingüino patinador | Un pingüino con bufanda patina, resbala y convierte el resbalón en pirueta | raro | Sale en los cofres | 😅 | mio |
| `cactus` | Cactus mimoso | Un cactus pide un abrazo, se pone corchos en los pinchos y vuelve a pedirlo | épico | Sale en los cofres | ❤️ | todos |
| `papel` | Dragón de papel | Una hoja se dobla sola y se vuelve un dragón de papel que echa a volar | legendario | Sale en los cofres | 🎉 | todos |

**Recuento**: 15 comunes, 24 raros, 17 épicos, 4 legendarios. 9 de entrada, 31 por logros que ya existen, 2 por partidas de cartas, 5 de la clase y el clan, 3 por nivel, 7 de tienda, 3 de cofre.

**Para todos los niveles de habilidad.** De los 41 que se ganan jugando:

| Por | Cuántos | Ejemplos |
|---|---|---|
| Hacer algo por primera vez | 10 | primera de ajedrez, primera de cartas, primer torneo, primer nivel de la Campaña, primeros deberes |
| Seguir jugando, salga como salga | 16 | 10 partidas en línea «ganes o no», 30 duelos de torneo «ganes o no», 250 respuestas «aciertes o no» |
| Aprender | 4 | superar 10 fallos en el Repaso, acertar 3 operaciones que se resistían, 4 lecciones de ajedrez, repasar unos deberes |
| Ayudar o hacer algo juntos | 5 | enviar un crucigrama, hacerlos a dúo, el globo de la clase, «Ayudar a los demás», la misión del clan |
| Que salga bien | 6 | 5 peldaños de la Escalera, una partida sin fallos, 10 en Supervivencia, 10 en Contrarreloj, 5 palabras secretas, 100 estrellas |

El orden de quien empieza: en su primera tarde consigue 3 o 4 (primer nivel, primera de cartas, primera de ajedrez, primer crucigrama), y siempre tiene alguno a medias.

**Los de la clase y el clan** (`globo`, `libro`, `todos`, `mano`, `pina`) salen en un apartado propio, «Mi clase», que quien no esté en ninguna clase no ve, y **no cuentan** en su «Tienes 12 de 55». Si sale de la clase, los conserva.

**`mano`** lo decide el docente sin hacer nada nuevo: es el premio del Panel con el motivo «Ayudar a los demás» (`CONTROL.giftReasons`, id `ayuda`).

**`pina`** depende de las misiones de clan, que diseña otra parte: basta con que avise al completar la primera. Si no se construyen, este emote espera.

## 3. La rueda

- **8 huecos**, en círculo de 264 px en móvil: cada botón mide 62 px y el dibujo 48. En el centro, «Frases». Se abre con el botón que hoy abre los emoticonos y se cierra al elegir, al tocar fuera o con Escape.
- En la sala de espera, donde hoy hay una fila a la vista (`EmoteTray` variante `full` y `bar`), los mismos ocho van en fila.
- De entrada lleva los ocho primeros de la tabla, uno por cada emoji de antes: nadie nota que le falte algo.
- **En la rueda están quietos.** Ocho dibujos moviéndose cansan, distraen y pesan. Al pasar el ratón o el foco, se mueve ese.
- **A 48 px** se reconocen los 16 sobre fondo oscuro y sobre claro (`capturas/emotes-48-*.png`). La postura quieta no es un fotograma cualquiera: es la postura clave, dibujada a propósito.
- «Con calma» no ocupa hueco: sale solo cuando hace falta (§8).
- Teclado: flechas para girar y Enter para mandar. Cada botón se llama como el emote. En voz: «Lucía manda: Lloro a mares».

## 4. Mandar y ver

- Sale en una burbuja de 130 px pegada a la cara de quien lo manda (110 en pantallas bajas), da **dos vueltas** (de 3 a 5 segundos según el dibujo) y se va. Hoy duran 2,1 s.
- Uno por persona: si manda otro, sustituye al anterior.
- No tapa la mano de cartas, el tablero, la pregunta ni los botones; no se puede tocar, salvo los de combo. Si no cabe junto a la cara, va al borde, con el nombre.
- **Para no cansar**: uno animado cada 4 s, el mismo no más de una vez cada 10 s, dentro del tope de hoy (5 cada 10 s, contando frases). El botón enseña la espera con un aro; no hay mensaje de error.
- **«No ver sus emotes»**: tocar a una persona, en cualquier sala. Hoy solo está en Clásicos (`tb_mute`). La otra persona no se entera.

## 5. Combos entre dos

Quien lo recibe ve en la burbuja un botón grande y contesta con un toque, **aunque no tenga ese emote**. Hay 12 s para hacerlo. Si nadie contesta, el dibujo termina contento y ya está: ni «te han ignorado» ni cuenta atrás.

| Emote | Botón | Sale |
|---|---|---|
| ¡Choca esos cinco! | ¡Chócala! | los dos saltan y chocan, con un estallido (dibujado: `chocados`) |
| ¡Por la revancha! | ¡Chin, chin! | brindan y saltan nubes de azúcar |
| Abrazo gigante | ¡Abrazo! | se abrazan |
| ¡La ola! | ¡Me sumo! | cada persona que toca se añade; con cuatro, cruza un pez por la pantalla |

El combo se ve en el centro 5 s para toda la sala, con los dos nombres debajo. En mitad del turno de alguien se ve pequeño, entre las dos caras. Los personajes son siempre los mismos dos (Lumi y Brasa): dibujar cada pareja posible de guías serían 49. No da monedas ni logros: si los diera, se haría por el premio.

## 6. Dónde están: mochila, tienda, cofres, niveles

**Mochila (perfil), pestaña «Mis emotes»**: la rueda arriba y todos debajo, por de dónde salen. Los que faltan se ven apagados y **siempre dicen cómo se consiguen**, con lo que se lleva («7 de 10 partidas»). Nada de sorpresas ocultas: saber qué hacer es la gracia. Con el modo apagado en el Panel, la tarjeta lo dice, igual que en los guías (`blocked`).

**No van en `CATALOG`.** Es la misma decisión que con los guías (docs/GUIAS.md §4.1), y por lo mismo: ese catálogo decide qué sale en los cofres y con qué probabilidad, la oferta del día y el logro «Con mucho estilo». Con 60 objetos más cambiaría todo eso. Van en `shared/emotes.js` y en su tabla.

**Tienda**: apartado «Emotes», solo con monedas, 150 / 350 / 700 según la rareza. Los siete cuestan 2.550 en total, y el tope diario por jugar es de 1.500. Un avatar vale entre 200 y 700. Fuera de la oferta del día: nada de «solo hoy». Se ve moverse antes de comprar. Cuentan para «Compra algo en la tienda» como cualquier compra.

**Cofres**: un sorteo **aparte y al final**, como se hizo con las ayudas de crucigramas (`services/chests.js`): lo que daba el cofre antes sale igual, con las mismas probabilidades. Madera 4 %, plata 10 %, oro 25 %. Salen los 3 de cofre y los 7 de la tienda, **nunca uno repetido**; con todos conseguidos, el sorteo no se hace. Se dice en la ayuda de los cofres, con sus porcentajes.

**Niveles 10, 20 y 50**: además del premio de siempre. `LEVEL_TRACK` no se toca (hay un test que la fija); el Camino los pinta leyendo `shared/emotes.js`.

**Al conseguir uno** sale en la ventana de premios de siempre, animado, con «Ponerlo en mi rueda». Si al publicar le tocan veinte, van en **una** ventana, no en veinte.

**Economía**: ningún emote da monedas. Lo único que cambia es que hay siete cosas más en que gastarlas.

## 7. Menos movimiento, sonido y ajustes

- **«Menos movimiento»** (`settings.reduceMotion` o el del sistema): la postura quieta, sin rebote, 2,5 s. Está hecha y se ve en la muestra con su botón. No se pierde nada: se entiende igual.
- **Sonido**: de 0,2 a 0,5 s, dos a cuatro notas con el motor que ya hay (`audio/sfx.js`, sin archivos). Quien recibe lo oye a la mitad de volumen, y como mucho uno cada 2 s aunque manden ocho. Nunca suena en la sala de clase, en preguntas con sonido ni mientras el juego lee en voz alta.
- **Ajustes, «Emotes de los demás»**: Moviéndose · Quietos · No verlos. Y «Sonido de los emotes» sí o no. Se guardan con el resto de ajustes.
- **Panel del profe**: interruptor «Emotes y frases en las partidas», encendido de fábrica. En las salas de clase siguen apagados, como ahora (`config.emotes`). Los del chat del clan van con las reglas del chat (`plan/CHAT.md`).

## 8. Que no molesten ni se burlen

Cada emote lleva un **tono**, y el servidor decide con él:

| Tono | Cuáles | Cuándo se puede |
|---|---|---|
| `animo` (4) | Tú puedes, Me encanta, Con calma, Te echo una mano | siempre |
| `todos` (28) | saludar, chocar, bailar, dibujos de juegos | siempre, menos en calma |
| `mio` (20) | reír, llorar, el +4, el rey, el lápiz… | ni en calma ni a quien ha ganado, al terminar |
| `fiesta` (6) | confeti, supernova, constelación… | ni en calma; al terminar, uno por persona |
| `pausa` (2) | Qué sueñito, Qué carreras | solo en la sala de espera, la pantalla final y el chat: en partida dirían «date prisa» |

- **Calma**: mientras alguien calcula y 4 s después de un fallo (`calmMs`), solo `animo`, y **quietos**. La rueda se cambia sola por tres: Tú puedes, Me encanta y Con calma, que todo el mundo tiene. Es lo que hoy hace `CALM_EMOTES` con 👍 💪 ❤️, y amplía sus mismas dos líneas del servidor.
- **«¡Plas, plas!» no está entre los de calma** a propósito: aplaudir a quien acaba de fallar suena a guasa.
- **Al acabar**, quien gana tiene los de `animo` y `todos` y una sola fiesta; quien no gana los tiene todos. Los apagados no salen con un candado: no salen.
- **Descartados por burlones**: señalar con el dedo, bostezar, llorar «de pega», sacar la lengua, dormirse en partida, «adiós», reloj metiendo prisa. Regla para los siguientes: si leído por quien acaba de perder puede doler, no entra.
- No hay emote que lleve el nombre, la cara ni el avatar de otra persona.
- Quien esté silenciado en el chat puede usarlos en las partidas: son dos cosas distintas.

## 9. Cómo viaja

Los mensajes de hoy **no cambian**: se les añade un campo, `em`.

| Sala | Hoy | Con emotes |
|---|---|---|
| Trivial (`emote`), crucigramas (`cw_emote`), Gran Viaje (`bd_emote`) | `{ kind, i }` | `{ kind: 'emote', i: 1, em: 'risa' }` |
| Mesas de Clásicos (`tb_emote`) | `{ kind, id: '😄' }` | `{ kind: 'emote', id: '😄', em: 'risa' }` |

| Se cruzan | Qué pasa | |
|---|---|---|
| Pestaña nueva, servidor viejo (vuelta atrás) | ignora `em` y reenvía el emoji | **comprobado** en salas del Trivial y mesas: `pruebas/emotes/viejo.test.mjs` |
| Servidor nuevo, pestaña vieja mirando | lee `i` o `id` y pinta el emoji de siempre | leído en `sala/comun.js` y `clasicos/comun.js` |
| Pestaña vieja mandando | llega solo `i`; la nueva pinta el emote de entrada de ese hueco | por diseño |
| Emote que aún no conoce | pinta el emoji | por diseño |

- El servidor **pone él** el emoji a partir de `em` (`viejo` del catálogo) y comprueba que existe, que es suyo y que el tono vale en ese momento. No se fía de lo que mande la pestaña.
- Si no es suyo: error `emote_locked`, que el cliente no enseña.
- Combo: quien contesta manda `{ kind: 'emote', em: 'choca', to: 'p1' }`; el servidor comprueba que p1 lo mandó hace menos de 12 s y reparte `{ …, em: 'chocados', with: 'p1' }`. La pestaña vieja ve un 👍.
- Invitados: los 9 de entrada. Personas adultas: todos, como el resto de cosméticos (`access.opensAll`).
- La grada del torneo se queda con sus 8 ánimos (`to_cheer`): ya son su propio juego.
- Chat del clan: guarda solo el id (`plan/CHAT.md`), y se ve a 96 px. Se mueve una vez al llegar y luego se queda quieto; tocar lo repite.

## 10. Peso y rendimiento

Medido con `pruebas/emotes/revisar.mjs` y `medir.mjs`:

| | |
|---|---|
| Código de los 17 dibujos | 40 KB, **16 KB** comprimidos; los movimientos, 40 KB y **7 KB** |
| Cada dibujo | de 72 a 315 piezas, 158 de media; de 6 a 29 KB en la página |
| Los 60, a este paso | unos 85 KB comprimidos, en 5 archivos que se piden solo si hacen falta. Nada en el arranque |
| Fotogramas por segundo, 0 / 1 / 4 / 8 a la vez | **61 / 60 / 47 / 38** |

Esa última fila es Chromium sin tarjeta gráfica y con el ordenador muy cargado: sirve para comparar, no como dato de una tableta. Por eso los topes van en el diseño y no se dejan al azar:

- **Como mucho 4 moviéndose a la vez**; en pantallas de menos de 600 px, 3. Los demás salen quietos. Con 8 personas, nunca hay 8 animados.
- Solo se animan `transform`, `opacity` y el trazo del agua. Al irse, el dibujo se quita de la página.
- La rueda se dibuja una vez y se guarda. El dibujo de otra persona se pide al llegar; si tarda más de 400 ms, sale el emoji.
- Presupuesto para los que faltan, vigilado por un test: 320 piezas y 40 movimientos por emote.
- Memoria del servidor: lo que cada cual tiene se lee de la base al mandarlo. Nada nuevo por sala, salvo el último emote para el combo.

## 11. Que se vean igual en Safari

- **Comprobado en WebKitGTK 2.52**, el motor de Safari: los 17 dibujos, quietos y en cuatro momentos cada uno, y la página de un solo archivo, iguales que en Chromium a la vista. **No** se ha probado en un iPad ni en un iPhone de verdad: hay que hacerlo antes de publicar.
- `revisar.mjs` vigila lo que da problemas y pasa a ser test: sin `filter`, `mask`, `clip-path` ni mezclas en CSS, sin `<text>`, `foreignObject` ni SMIL, sin animar trazados, nunca un atributo `transform` y un movimiento en la misma pieza, todo giro con su centro en píxeles, `viewBox` desde 0 0.
- Las letras («JA», «Z», «+4») son trazos, no tipografía: iguales en todas partes.

## 12. Datos y servicio

Migración `600_emotes.js` (la 590 es del chat):

```sql
CREATE TABLE IF NOT EXISTS owned_emotes (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emote_id    TEXT    NOT NULL,
  source      TEXT    NOT NULL,       -- logro | cuenta | nivel | tienda | cofre | deberes | …; con ':antes' si ya lo tenía ganado
  acquired_at INTEGER NOT NULL,
  seen_at     INTEGER,
  PRIMARY KEY (user_id, emote_id)
) WITHOUT ROWID;
ALTER TABLE users ADD COLUMN emote_wheel TEXT;   -- JSON con 8 ids; NULL = los de entrada
```

- Los 9 de entrada no se guardan: los tiene todo el mundo.
- `services/emotes.js`, copia del modelo de `services/guides.js`: `settle(userId)` mira **lo que hay guardado**, no lo que acaba de pasar, así que se puede repetir y reconoce lo de antes. Los de logros miran la **medida** del logro (`metric`), no si está dado: un logro oculto por un modo apagado no deja a nadie sin su emote.
- De los deberes: `assignment_people.finished_at` (también fuera de plazo), `fixes` para el repaso y `goal_at` no nulo para el globo; también los deberes de antes (`homework_attempts`).
- `GET /api/emotes` (los que tengo, la rueda y lo que llevo de cada uno) · `PUT /api/emotes/wheel` `{ ids: [8] }` · `POST /api/emotes/seen`. Se compra por `/api/shop`, tipo `emote`. `rewards.emotes` viaja en los premios; una pestaña vieja lo ignora.
- Borrar la cuenta los borra (CASCADE). Van en «Descargar mis datos».
- Si un emote se retira, se quita de la rueda al leerla y entra uno de entrada; quien lo tenía, lo conserva guardado.

## 13. Construirlo

1. **Base**: `shared/emotes.js`, migración, servicio, API, `em` en las cuatro salas, tonos y combos. Tests de servidor.
2. **Dibujar los 6 de entrada que faltan** (`hola`, `ostras`, `uf`, `pienso`, `encanta`, `calma`). Con los 16 hechos, ya hay 22: **se puede publicar así**.
3. **Pantallas**: la rueda (dentro de `EmoteTray`, que usan todas las salas), la burbuja (`floatEmote`), la mochila, la tienda, los cofres, los ajustes y el Panel.
4. **Los 38 que quedan**, en dos tandas. Mientras no estén, no aparecen en la mochila: nada de «próximamente».

Los dibujos pasan a `public/js/art/emotes/` (`kit.js`, `gente.js`, `juegos.js`) con sus movimientos en `public/css/emotes.css`. Hay que cambiar también lo que dicen `views/ayuda.js` («Solo hay emojis y frases ya preparadas») y `views/adultos/control.js`, SPEC, API, CLIENT y CLASICOS.

**Tests**: catálogo (ids únicos, logros que existen, los 9 de entrada cubren los 8 emojis) · `settle` repetido no hace nada · lo ya ganado se reconoce · los porcentajes de los cofres no cambian · no se manda uno que no se tiene · tonos en calma y al final · combo a tiempo, tarde y a quien no lo mandó · mensajes cruzados de versión · `revisar.mjs` · el tope de 4 a la vez.

## 14. Comprobado y supuesto

**Comprobado**: los 16 emotes y el choque se ven y se mueven bien en Chromium y en WebKitGTK; los 31 logros existen con ese nivel; el servidor de hoy aguanta el campo `em`; la página no se sale a 360 px; ids del catálogo sin repetir.

**Supuesto**: que en una tableta de colegio van fluidos 4 a la vez; las probabilidades de los cofres (se ajustan con una simulación); que la primera tarde dé 3 o 4; que los deberes de antes se puedan contar con lo que guarda `homework_attempts`; que los 44 sin dibujar pesen como los hechos; los sonidos, que en la muestra son aproximados.

**Detalle**: Suspiro sale en «Lloro a mares» antes de que quien juega lo tenga como guía. No estropea la sorpresa de Halloween: su silueta ya se enseña.

## 15. Para el dueño

1. ¿Te gustan así, o los quieres más exagerados? Lo más fácil de cambiar es ahora.
2. ¿Publicamos con 22 y luego el resto, o esperamos a tener los 60?
3. ¿Algún emote que quieras quitar o alguno que tus alumnos pedirían seguro?
