# Las 110 piezas nuevas: qué son y cómo se consiguen

Los datos están en `piezas.json` (los mismos campos que `muebles.json` del planeta, más `tipo`, `camino`, `juego` y `siCerrado`). Lo escribe `pruebas/hacer-piezas.py`; este papel, `pruebas/hacer-catalogo.py`. El nombre de cada archivo es su id: `piezas/<id>.webp`.

## Las reglas

1. **Se gana jugando y terminando.** Ganar o perder da igual. Solo una pieza de las 110 pide ganar: el marco «El laurel de campeones».
2. **Nada se pierde.** Lo conseguido es para siempre y lo que se lleva contado no se borra nunca. No hay fechas.
3. **Casi siempre hay otra forma.** Las de planetas (casi todos hay que comprarlos), torneos, en línea y clan llevan dentro de la frase «O termina N partidas de lo que quieras». Las de los deberes, repasos. Las demás solo cambian si el profe cierra su juego.
4. **Si el profe cierra un juego**, sus piezas pasan a pedir partidas de lo que sea (`siCerrado`), y lo que ya llevaba contado no se pierde. Vale lo que antes se cumpla. Al abrirlo, vuelve la frase de siempre.
5. **Cuenta de profe: todo abierto**, las 110, también el marco de la copa.
6. Ninguna se compra, así que `tienda` queda a cero: la tienda de los muebles aún no está hecha en el planeta.

## Reparto

| camino | piezas |
|---|---|
| juego | 92 |
| online | 7 |
| torneo | 6 |
| clase (deberes y clan) | 5 |
| tienda | 0 |

| juego | cuántas | cuáles |
|---|---|---|
| Los planetas | 37 | La librería de cajas, La butaca del cine, La cámara de cine, El futbolín, La portería de los libros, El caldero de las pompas, El armario de las pociones, El piano de pared, La máquina de música, El arpa, La capa de superhéroe, La silla de jugar, El cubo de luz, La bola del mundo, El esqueleto de dinosaurio, La columna con hiedra, El armario del faraón, El reloj de pie, La hucha cerdito, El invernadero pequeño, El bosque de cristal, El cuadro del volcán, La balda de los robots, La alfombra campo de fútbol, El cachorro robot, El ajolote, El dinosaurio azul, El fondo del mar, La cabra maga, El hipopótamo portero, El flamenco con cascos, El oso polar científico, La tigresa heroína, El elefante con gorra, El erizo cocinero, El tiburón buceador, El corro de libros |
| Operation Royale | 7 | La torre con luz, El sillón del rey, El cofre de viaje, Los escudos y la espada, El dragón, El león con corona, El castillo |
| Multiplica Birds | 7 | El perchero de rama, El nido de cojines, La jaula de las plantas, El pollito de fuego, El bosque de las setas, La koala piloto, El nido de plumas |
| Ajedrez | 6 | La mesa de ajedrez, El taburete torre, El caballo de tela, La alfombra de ajedrez, El caballo con bufanda, El tablero |
| La Última Carta | 3 | La mesa del castillo de cartas, Las cuatro cartas, El panda rojo |
| Dibuja y adivina (Pictionary) | 6 | El barril de los lápices, El taburete de pintar, El biombo de colores, El camaleón, El mapache pintor, La rueda de lápices |
| Crucigramas | 4 | El cuadro del barco, El mapa del tesoro, El pulpo con sombrero, El loro detective |
| El Gran Viaje (tablero) | 4 | La maleta de las pegatinas, El poste de las flechas, La nutria con concha, El cocodrilo viajero |
| Escalera estelar | 3 | La estrella de luz, El planeta de pared, La oveja de estrellas |
| Contrarreloj y Supervivencia | 2 | El reloj de arena grande, El rayo de luz |
| La campaña | 2 | La mesa del bosque, La estrellita |
| El reto del día | 2 | La bola mágica, La lámpara luna |
| Repasar | 2 | Las escobas, El topo explorador |
| Deberes | 2 | La lámpara lápiz, El búho con gafas |
| El clan | 3 | La fuente de piedra, El elefante con flor, Las cuerdas del clan |
| Torneos, por terminar | 5 | La armadura, La bola de espejos, La foca, La galaxia, La ardilla caballero |
| Torneos, por ganar una copa | 1 | El laurel de campeones |
| En línea | 7 | El escenario, La cabina azul, El columpio de colores, La diana de colores, La lámpara globo, La capibara con naranja, El marciano de tres ojos |
| Jugar un poco cada semana | 4 | El reloj planeta, El perezoso con almohada, La aurora de la montaña, El ciervo con flores |
| Partidas de lo que sea | 3 | El huevo gigante, La avioneta, La vuelta a los planetas |

## Las 13 de torneos y de jugar en línea

| id | nombre | cómo se consigue | si su juego está cerrado |
|---|---|---|---|
| `i-escenario` | El escenario | Termina 3 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 30 partidas de lo que quieras. | ya lo dice la frase |
| `i-cabina` | La cabina azul | Termina 5 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 38 partidas de lo que quieras. | ya lo dice la frase |
| `i-silla-globo` | El columpio de colores | Termina 7 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 46 partidas de lo que quieras. | ya lo dice la frase |
| `i-armadura` | La armadura | Juega 2 torneos hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 48 partidas de lo que quieras. | ya lo dice la frase |
| `i-diana` | La diana de colores | Termina 9 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 52 partidas de lo que quieras. | ya lo dice la frase |
| `i-lampara-globo` | La lámpara globo | Termina 2 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 26 partidas de lo que quieras. | ya lo dice la frase |
| `i-bola-espejos` | La bola de espejos | Juega 1 torneo hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 34 partidas de lo que quieras. | ya lo dice la frase |
| `m-foca` | La foca | Juega 2 torneos hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 48 partidas de lo que quieras. | ya lo dice la frase |
| `m-capibara` | La capibara con naranja | Termina 12 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 54 partidas de lo que quieras. | ya lo dice la frase |
| `v-galaxia` | La galaxia | Juega 3 torneos hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 52 partidas de lo que quieras. | ya lo dice la frase |
| `av-ardilla` | La ardilla caballero | Juega 1 torneo hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 28 partidas de lo que quieras. | ya lo dice la frase |
| `av-marciano` | El marciano de tres ojos | Termina 10 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 50 partidas de lo que quieras. | ya lo dice la frase |
| `ma-laurel` | El laurel de campeones | Gana una copa en un torneo: la del Trivial, la Copa Galaxia con tu equipo o la Copa de Ajedrez. | no hay otra |

- **Torneos:** basta con 1, 2 o 3 terminados, del Trivial o de ajedrez, en cualquier puesto.
- **La copa:** el marco del laurel es la única pieza sin otro camino. Vale cualquiera de las tres copas del Trivial, la Copa Galaxia (que se gana en equipo) o la de ajedrez. No hace falta para llenar la casa.
- **En línea vale cualquier juego:** salas del Trivial, El Gran Viaje, crucigramas, cartas, ajedrez, Dibuja y batallas de Operation Royale.
- **Sin trampas:** solo cuentan las partidas que ya cuentan para el clan, con el filtro `gameOf()` de `shared/clan.js`: en el Trivial, 5 respuestas o más; en cartas, ajedrez y Dibuja, partidas «de verdad» (2 minutos y jugadas propias); en crucigramas en línea, haber puesto su parte; en Royale, no rendirse. Además cuentan **3 al día** como mucho, así que dos amigos no las sacan en una tarde.

## Piezas de casa (64)

| id | nombre | va en | ancho × alto | apoyos | al tocarlo | cómo se consigue | si su juego está cerrado |
|---|---|---|---|---|---|---|---|
| `i-torre-luz` | La torre con luz | suelo | 111 × 208 | — | se enciende | Termina 1 batalla de Operation Royale. Da igual ganar o perder. | 16 partidas de lo que sea |
| `i-sillon-rey` | El sillón del rey | suelo | 143 × 207 | asiento | da un bote | Termina 2 batallas de Operation Royale. Da igual ganar o perder. | 22 partidas de lo que sea |
| `i-cofre-mesa` | El cofre de viaje | suelo | 183 × 174 | mesa, mesa | saltan monedas | Termina 3 batallas de Operation Royale. Da igual ganar o perder. | 28 partidas de lo que sea |
| `i-escudos` | Los escudos y la espada | suelo | 183 × 191 | — | brilla | Termina 4 batallas de Operation Royale. Da igual ganar o perder. | 34 partidas de lo que sea |
| `i-perchero-rama` | El perchero de rama | suelo | 108 × 189 | — | suelta hojas | Acierta 5 multiplicaciones en Multiplica Birds. | 16 partidas de lo que sea |
| `i-nido` | El nido de cojines | suelo | 193 × 200 | asiento | da un bote | Acierta 12 multiplicaciones en Multiplica Birds. | 22 partidas de lo que sea |
| `i-jaula-plantas` | La jaula de las plantas | suelo | 158 × 183 | — | suelta hojas | Acierta 20 multiplicaciones en Multiplica Birds. | 28 partidas de lo que sea |
| `i-cajas-libros` | La librería de cajas | suelo | 168 × 211 | — | suelta hojas | Contesta 30 preguntas del Planeta Libros. Las que aciertas cuentan más. O termina 24 partidas de lo que quieras. | ya lo dice la frase |
| `i-mesa-ajedrez` | La mesa de ajedrez | suelo | 193 × 189 | — | brilla | Termina 1 partida de ajedrez o resuelve 5 retos. | 16 partidas de lo que sea |
| `i-taburete-torre` | El taburete torre | suelo | 88 × 165 | asiento | da un bote | Termina 2 partidas de ajedrez o resuelve 10 retos. | 22 partidas de lo que sea |
| `i-caballo-cojin` | El caballo de tela | suelo | 133 × 142 | — | da un bote | Termina 3 partidas de ajedrez o resuelve 15 retos. | 28 partidas de lo que sea |
| `i-castillo-cartas` | La mesa del castillo de cartas | suelo | 168 × 194 | mesa | brilla | Termina 2 partidas de La Última Carta. | 16 partidas de lo que sea |
| `i-barril-lapices` | El barril de los lápices | suelo | 107 × 169 | — | suelta confeti de colores | Termina 1 partida de Dibuja y adivina. | 16 partidas de lo que sea |
| `i-taburete-pintor` | El taburete de pintar | suelo | 118 × 154 | — | suelta confeti de colores | Termina 2 partidas de Dibuja y adivina. | 22 partidas de lo que sea |
| `i-biombo` | El biombo de colores | suelo | 219 × 235 | — | brilla | Termina 3 partidas de Dibuja y adivina. | 28 partidas de lo que sea |
| `i-flexo` | La lámpara lápiz | encima | 80 × 99 | — | se enciende | Termina 1 tarea que te mande tu profe. Si no manda, haz 2 repasos. | 16 partidas de lo que sea |
| `i-butaca-cine` | La butaca del cine | suelo | 183 × 195 | asiento | saltan palomitas | Contesta 30 preguntas del Planeta Palomitas. Las que aciertas cuentan más. O termina 25 partidas de lo que quieras. | ya lo dice la frase |
| `i-camara-cine` | La cámara de cine | suelo | 118 × 205 | — | brilla | Contesta 50 preguntas del Planeta Palomitas. Las que aciertas cuentan más. O termina 45 partidas de lo que quieras. | ya lo dice la frase |
| `i-futbolin` | El futbolín | suelo | 208 × 176 | — | salen pelotas | Contesta 30 preguntas del Planeta Golazo. Las que aciertas cuentan más. O termina 26 partidas de lo que quieras. | ya lo dice la frase |
| `i-porteria-libros` | La portería de los libros | suelo | 214 × 194 | — | salen pelotas | Contesta 50 preguntas del Planeta Golazo. Las que aciertas cuentan más. O termina 46 partidas de lo que quieras. | ya lo dice la frase |
| `i-caldero` | El caldero de las pompas | suelo | 133 × 194 | — | salen burbujas | Contesta 30 preguntas del Planeta Hechizo. Las que aciertas cuentan más. O termina 26 partidas de lo que quieras. | ya lo dice la frase |
| `i-pociones` | El armario de las pociones | suelo | 203 × 206 | — | brilla | Contesta 50 preguntas del Planeta Hechizo. Las que aciertas cuentan más. O termina 46 partidas de lo que quieras. | ya lo dice la frase |
| `i-escobas` | Las escobas | suelo | 143 × 193 | — | se mece | En el Repaso, quita 5 preguntas de tu lista. Cada una se quita al acertarla 2 veces seguidas. | 16 partidas de lo que sea |
| `i-bola-magica` | La bola mágica | suelo | 138 × 182 | — | brilla | Haz el reto del día 2 días. No hace falta que sean seguidos. | 16 partidas de lo que sea |
| `i-piano-pared` | El piano de pared | suelo | 225 × 229 | mesa | suena una musiquita y salen notas | Contesta 30 preguntas del Planeta Compás. Las que aciertas cuentan más. O termina 27 partidas de lo que quieras. | ya lo dice la frase |
| `i-maquina-musica` | La máquina de música | suelo | 144 × 216 | — | suena una musiquita y salen notas | Contesta 50 preguntas del Planeta Compás. Las que aciertas cuentan más. O termina 47 partidas de lo que quieras. | ya lo dice la frase |
| `i-arpa` | El arpa | suelo | 113 × 200 | — | suena una musiquita y salen notas | Contesta 40 preguntas del Planeta Armonía. Las que aciertas cuentan más. O termina 36 partidas de lo que quieras. | ya lo dice la frase |
| `i-escenario` | El escenario | suelo | 193 × 210 | — | suena una musiquita y salen notas | Termina 3 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 30 partidas de lo que quieras. | ya lo dice la frase |
| `i-maniqui-heroe` | La capa de superhéroe | suelo | 99 × 201 | — | se mece | Contesta 30 preguntas del Planeta Súper. Las que aciertas cuentan más. O termina 28 partidas de lo que quieras. | ya lo dice la frase |
| `i-cabina` | La cabina azul | suelo | 129 × 228 | — | se enciende | Termina 5 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 38 partidas de lo que quieras. | ya lo dice la frase |
| `i-silla-jugar` | La silla de jugar | suelo | 134 × 223 | asiento | da un bote | Contesta 30 preguntas del Planeta Píxel. Las que aciertas cuentan más. O termina 29 partidas de lo que quieras. | ya lo dice la frase |
| `i-cubo-luz` | El cubo de luz | encima | 74 × 92 | — | se enciende | Contesta 50 preguntas del Planeta Píxel. Las que aciertas cuentan más. O termina 48 partidas de lo que quieras. | ya lo dice la frase |
| `i-bola-mundo` | La bola del mundo | suelo | 153 × 192 | — | gira | Contesta 40 preguntas del Planeta Atlas. Las que aciertas cuentan más. O termina 36 partidas de lo que quieras. | ya lo dice la frase |
| `i-maleta` | La maleta de las pegatinas | suelo | 153 × 128 | mesa | da un bote | Termina 1 partida de El Gran Viaje. | 16 partidas de lo que sea |
| `i-poste-flechas` | El poste de las flechas | suelo | 118 × 163 | — | se mece | Termina 2 partidas de El Gran Viaje. | 22 partidas de lo que sea |
| `i-silla-globo` | El columpio de colores | suelo | 159 × 247 | asiento | se mece | Termina 7 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 46 partidas de lo que quieras. | ya lo dice la frase |
| `i-dino-huesos` | El esqueleto de dinosaurio | suelo | 234 × 193 | — | brilla | Contesta 30 preguntas del Planeta Rex. Las que aciertas cuentan más. O termina 30 partidas de lo que quieras. | ya lo dice la frase |
| `i-huevo` | El huevo gigante | suelo | 153 × 147 | — | da un bote | Termina 20 partidas de lo que quieras. | no hace falta |
| `i-columna-hiedra` | La columna con hiedra | suelo | 98 × 156 | — | suelta hojas | Contesta 30 preguntas del Planeta Maravilla. Las que aciertas cuentan más. O termina 31 partidas de lo que quieras. | ya lo dice la frase |
| `i-armario-faraon` | El armario del faraón | suelo | 129 × 218 | — | brilla | Contesta 40 preguntas del Planeta Cronos. Las que aciertas cuentan más. O termina 37 partidas de lo que quieras. | ya lo dice la frase |
| `i-armadura` | La armadura | suelo | 113 × 225 | — | brilla | Juega 2 torneos hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 48 partidas de lo que quieras. | ya lo dice la frase |
| `i-reloj-pie` | El reloj de pie | suelo | 100 × 255 | — | brilla | Contesta 40 preguntas del Planeta Tictac. Las que aciertas cuentan más. O termina 38 partidas de lo que quieras. | ya lo dice la frase |
| `i-reloj-arena` | El reloj de arena grande | suelo | 93 × 162 | — | brilla | Juega 2 partidas de Contrarreloj o de Supervivencia. | 16 partidas de lo que sea |
| `i-cerdito` | La hucha cerdito | suelo | 128 × 114 | — | saltan monedas | Contesta 30 preguntas del Planeta Hucha. Las que aciertas cuentan más. O termina 32 partidas de lo que quieras. | ya lo dice la frase |
| `i-fuente` | La fuente de piedra | suelo | 199 × 200 | — | salen burbujas | Completa 1 misión del clan con tu clase. O termina 24 partidas de lo que quieras. | ya lo dice la frase |
| `i-vivero` | El invernadero pequeño | suelo | 198 × 210 | — | suelta hojas | Contesta 40 preguntas del Planeta Verde. Las que aciertas cuentan más. O termina 39 partidas de lo que quieras. | ya lo dice la frase |
| `i-mesa-tronco` | La mesa del bosque | suelo | 193 × 138 | mesa | — | Consigue 6 estrellas en la campaña. | 16 partidas de lo que sea |
| `i-bosque-cristal` | El bosque de cristal | encima | 84 × 106 | — | suelta hojas | Contesta 40 preguntas del Planeta Vivaria. Las que aciertas cuentan más. O termina 40 partidas de lo que quieras. | ya lo dice la frase |
| `i-diana` | La diana de colores | pared | 117 × 128 | — | gira | Termina 9 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 52 partidas de lo que quieras. | ya lo dice la frase |
| `i-cuadro-volcan` | El cuadro del volcán | pared | 112 × 126 | — | echa humo | Contesta 30 preguntas del Planeta Probeta. Las que aciertas cuentan más. O termina 32 partidas de lo que quieras. | ya lo dice la frase |
| `i-cuadro-barco` | El cuadro del barco | pared | 133 × 113 | — | se mece | Termina 3 crucigramas, los que quieras. | 16 partidas de lo que sea |
| `i-balda-robots` | La balda de los robots | pared | 153 × 93 | — | da un bote | Contesta 30 preguntas del Planeta Ingenio. Las que aciertas cuentan más. O termina 33 partidas de lo que quieras. | ya lo dice la frase |
| `i-neon-estrella` | La estrella de luz | pared | 108 × 107 | — | se enciende | Juega 2 veces a la Escalera estelar y contesta 5 preguntas o más cada vez. | 16 partidas de lo que sea |
| `i-neon-rayo` | El rayo de luz | pared | 77 × 131 | — | se enciende | Juega 4 partidas de Contrarreloj o de Supervivencia. | 22 partidas de lo que sea |
| `i-reloj-anillo` | El reloj planeta | pared | 127 × 80 | — | brilla | Juega en 3 semanas distintas. No hace falta que sean seguidas. | no hace falta |
| `i-mapa-tesoro` | El mapa del tesoro | pared | 142 × 129 | — | saltan monedas | Termina 6 crucigramas, los que quieras. | 22 partidas de lo que sea |
| `i-alfombra-ajedrez` | La alfombra de ajedrez | alfombra | 334 × 213 | — | — | Termina 4 partidas de ajedrez o resuelve 20 retos. | 34 partidas de lo que sea |
| `i-planeta-pared` | El planeta de pared | pared | 132 × 71 | — | gira | Juega 4 veces a la Escalera estelar y contesta 5 preguntas o más cada vez. | 22 partidas de lo que sea |
| `i-alfombra-campo` | La alfombra campo de fútbol | alfombra | 345 × 147 | — | — | Contesta 40 preguntas del Planeta Olimpia. Las que aciertas cuentan más. O termina 41 partidas de lo que quieras. | ya lo dice la frase |
| `i-cartas-pared` | Las cuatro cartas | pared | 127 × 75 | — | brilla | Termina 6 partidas de La Última Carta. | 28 partidas de lo que sea |
| `i-lampara-globo` | La lámpara globo | techo | 140 × 208 | — | se enciende | Termina 2 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 26 partidas de lo que quieras. | ya lo dice la frase |
| `i-bola-espejos` | La bola de espejos | techo | 113 × 166 | — | brilla | Juega 1 torneo hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 34 partidas de lo que quieras. | ya lo dice la frase |
| `i-lampara-luna` | La lámpara luna | techo | 127 × 184 | — | se enciende | Haz el reto del día 5 días. No hace falta que sean seguidos. | 22 partidas de lo que sea |
| `i-avioneta` | La avioneta | techo | 173 × 165 | — | se mece | Termina 10 partidas de lo que quieras. | no hace falta |

## Mascotas (16)

| id | nombre | cómo se consigue | si su juego está cerrado |
|---|---|---|---|
| `m-panda-rojo` | El panda rojo | Termina 4 partidas de La Última Carta. | 22 partidas de lo que sea |
| `m-buho` | El búho con gafas | Termina 5 tareas que te mande tu profe. Si no manda, haz 8 repasos. | 22 partidas de lo que sea |
| `m-dragon` | El dragón | Termina 5 batallas de Operation Royale. Da igual ganar o perder. | 40 partidas de lo que sea |
| `m-perezoso` | El perezoso con almohada | Juega en 6 semanas distintas. No hace falta que sean seguidas. | no hace falta |
| `m-perro-robot` | El cachorro robot | Contesta 50 preguntas del Planeta Ingenio. Las que aciertas cuentan más. O termina 49 partidas de lo que quieras. | ya lo dice la frase |
| `m-ajolote` | El ajolote | Contesta 40 preguntas del Planeta Abisal. Las que aciertas cuentan más. O termina 42 partidas de lo que quieras. | ya lo dice la frase |
| `m-elefante` | El elefante con flor | Completa 3 misiones del clan con tu clase. O termina 48 partidas de lo que quieras. | ya lo dice la frase |
| `m-nutria` | La nutria con concha | Termina 4 partidas de El Gran Viaje. | 28 partidas de lo que sea |
| `m-fenix` | El pollito de fuego | Acierta 40 multiplicaciones en Multiplica Birds. | 46 partidas de lo que sea |
| `m-camaleon` | El camaleón | Termina 4 partidas de Dibuja y adivina. | 34 partidas de lo que sea |
| `m-foca` | La foca | Juega 2 torneos hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 48 partidas de lo que quieras. | ya lo dice la frase |
| `m-capibara` | La capibara con naranja | Termina 12 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 54 partidas de lo que quieras. | ya lo dice la frase |
| `m-pulpo` | El pulpo con sombrero | Termina 10 crucigramas, los que quieras. | 34 partidas de lo que sea |
| `m-oveja` | La oveja de estrellas | Juega 5 veces a la Escalera estelar y contesta 5 preguntas o más cada vez. | 28 partidas de lo que sea |
| `m-dino-azul` | El dinosaurio azul | Contesta 50 preguntas del Planeta Rex. Las que aciertas cuentan más. O termina 50 partidas de lo que quieras. | ya lo dice la frase |
| `m-estrella` | La estrellita | Consigue 16 estrellas en la campaña. | 22 partidas de lo que sea |

## Vistas de la ventana (4)

| id | nombre | cómo se consigue | si su juego está cerrado |
|---|---|---|---|
| `v-mar` | El fondo del mar | Contesta 30 preguntas del Planeta Abisal. Las que aciertas cuentan más. O termina 34 partidas de lo que quieras. | ya lo dice la frase |
| `v-bosque` | El bosque de las setas | Acierta 30 multiplicaciones en Multiplica Birds. | 40 partidas de lo que sea |
| `v-aurora` | La aurora de la montaña | Juega en 10 semanas distintas. No hace falta que sean seguidas. | no hace falta |
| `v-galaxia` | La galaxia | Juega 3 torneos hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 52 partidas de lo que quieras. | ya lo dice la frase |

## Avatares (18)

| id | nombre | cómo se consigue | si su juego está cerrado |
|---|---|---|---|
| `av-leon` | El león con corona | Termina 7 batallas de Operation Royale. Da igual ganar o perder. | 46 partidas de lo que sea |
| `av-cabra` | La cabra maga | Contesta 40 preguntas del Planeta Hechizo. Las que aciertas cuentan más. O termina 42 partidas de lo que quieras. | ya lo dice la frase |
| `av-ardilla` | La ardilla caballero | Juega 1 torneo hasta el final, del Trivial o de ajedrez. Da igual en qué puesto quedes. O termina 28 partidas de lo que quieras. | ya lo dice la frase |
| `av-mapache` | El mapache pintor | Termina 5 partidas de Dibuja y adivina. | 40 partidas de lo que sea |
| `av-caballo` | El caballo con bufanda | Termina 5 partidas de ajedrez o resuelve 25 retos. | 40 partidas de lo que sea |
| `av-loro` | El loro detective | Termina 8 crucigramas, los que quieras. | 28 partidas de lo que sea |
| `av-hipopotamo` | El hipopótamo portero | Contesta 40 preguntas del Planeta Golazo. Las que aciertas cuentan más. O termina 43 partidas de lo que quieras. | ya lo dice la frase |
| `av-flamenco` | El flamenco con cascos | Contesta 40 preguntas del Planeta Compás. Las que aciertas cuentan más. O termina 44 partidas de lo que quieras. | ya lo dice la frase |
| `av-topo` | El topo explorador | En el Repaso, quita 12 preguntas de tu lista. Cada una se quita al acertarla 2 veces seguidas. | 22 partidas de lo que sea |
| `av-oso-polar` | El oso polar científico | Contesta 50 preguntas del Planeta Probeta. Las que aciertas cuentan más. O termina 51 partidas de lo que quieras. | ya lo dice la frase |
| `av-tigre` | La tigresa heroína | Contesta 50 preguntas del Planeta Súper. Las que aciertas cuentan más. O termina 52 partidas de lo que quieras. | ya lo dice la frase |
| `av-elefante` | El elefante con gorra | Contesta 30 preguntas del Planeta Personajes Célebres. Las que aciertas cuentan más. O termina 35 partidas de lo que quieras. | ya lo dice la frase |
| `av-erizo` | El erizo cocinero | Contesta 50 preguntas del Planeta Sabor. Las que aciertas cuentan más. O termina 52 partidas de lo que quieras. | ya lo dice la frase |
| `av-cocodrilo` | El cocodrilo viajero | Termina 5 partidas de El Gran Viaje. | 34 partidas de lo que sea |
| `av-koala` | La koala piloto | Acierta 25 multiplicaciones en Multiplica Birds. | 34 partidas de lo que sea |
| `av-marciano` | El marciano de tres ojos | Termina 10 partidas en línea, con otras personas, al juego que quieras. Cada día cuentan hasta 3. O termina 50 partidas de lo que quieras. | ya lo dice la frase |
| `av-ciervo` | El ciervo con flores | Juega en 14 semanas distintas. No hace falta que sean seguidas. | no hace falta |
| `av-tiburon` | El tiburón buceador | Contesta 50 preguntas del Planeta Abisal. Las que aciertas cuentan más. O termina 53 partidas de lo que quieras. | ya lo dice la frase |

## Marcos (8)

| id | nombre | cómo se consigue | si su juego está cerrado |
|---|---|---|---|
| `ma-castillo` | El castillo | Termina 9 batallas de Operation Royale. Da igual ganar o perder. | 52 partidas de lo que sea |
| `ma-nido` | El nido de plumas | Acierta 45 multiplicaciones en Multiplica Birds. | 52 partidas de lo que sea |
| `ma-ajedrez` | El tablero | Termina 7 partidas de ajedrez o resuelve 35 retos. | 46 partidas de lo que sea |
| `ma-lapices` | La rueda de lápices | Termina 7 partidas de Dibuja y adivina. | 46 partidas de lo que sea |
| `ma-laurel` | El laurel de campeones | Gana una copa en un torneo: la del Trivial, la Copa Galaxia con tu equipo o la Copa de Ajedrez. | no hay otra |
| `ma-libros` | El corro de libros | Contesta 50 preguntas del Planeta Libros. Las que aciertas cuentan más. O termina 54 partidas de lo que quieras. | ya lo dice la frase |
| `ma-cuerdas` | Las cuerdas del clan | Completa 5 misiones del clan con tu clase. O termina 54 partidas de lo que quieras. | ya lo dice la frase |
| `ma-planetas` | La vuelta a los planetas | Termina 40 partidas de lo que quieras. | no hace falta |

Lo que hace cada mueble al tocarlo usa efectos que ya existen en `planeta/maqueta/casa/efectos.js`. No se usan `abre`, `cuco`, `juega`, `tren`, `fuego`, `cielo` ni `nieve`, porque pintan en un sitio fijo del dibujo antiguo. Los apoyos están puestos a ojo sobre una rejilla (`pruebas/reja.py`): hay que mirarlos con una mascota encima. Hecho con una mascota en los 11 muebles que tienen apoyo: se corrigió la maleta.

## Contadores

**Ya existen** en el servidor publicado (`/home/user/trivigalaxia`):

| contador | dónde se suma |
|---|---|
| `games` | `server/services/activity.js` |
| `ach:daily_done`, `ach:reviews`, `ach:review_cleared`, `birds:bien` | `server/services/achievements.js` |
| `cl:games`, `cl:cards:games`, `cl:chess:games`, `cl:draw:games` | `server/services/classics.js` |
| `cl:chess:puzzles` | `server/services/chess.js` |
| `torneo:terminados` | `server/realtime/tournament-lib/prizes.js` |
| `cl:chess:tours`, `cl:chess:cups` | `server/realtime/tournament-chess-lib/prizes.js` |
| respuestas por planeta (`answer_stats`) y estrellas (`adventure_progress`) | tablas que ya lee `home.js` del planeta |

**Llegan con el planeta**, aún sin publicar (`planeta1/proyecto/shared/planeta/cuenta.js`): `pl:cw`, `pl:board`, `pl:ladder`, `pl:timeattack`, `pl:survival`, y las semanas de `homes`.

**Faltan, y hay que hacerlos:**

| qué falta | para qué | cómo |
|---|---|---|
| `pl:royale` | 7 piezas de Operation Royale y las partidas de lo que sea | una línea en `contadoresDe()` de `shared/planeta/cuenta.js`; el evento `royale_end` ya existe |
| `pl:birds` | partidas de lo que sea | la misma línea; el evento `birds_run` ya existe |
| `pl:online` | 7 piezas en línea | en `contadoresDe()`: `game_end` con `online`, `crossword_online`, `royale_end` con `linea`, y `classic_end` si había alguien más. Tope de 3 al día, que se mira en `home.js`. El `online_games` de ahora no sirve: cuenta también partidas de menos de 5 respuestas |
| regla `clan` | 3 piezas | contar las filas de cada uno en `clan_rewards` (las escribe `server/services/clanMissions.js`) |
| regla `copas` | 1 marco | `tournament_players` con `cup` o con `galaxy = 2`, más `cl:chess:cups`. Mejor que `torneo:copas`, que solo cuenta las copas pagadas |
| avatares y marcos por jugar | 26 piezas | un tipo nuevo en `shared/catalog.js`, como ya se hizo con `birds`; su texto en `server/services/shop.js`. `DROPPABLE_OBTAIN` (`server/data/loot.js`) ya los deja fuera de los cofres |
| elegir la vista | 4 vistas | prefijo `vista:` en lo que tiene cada uno y guardar la elegida |
| `siCerrado` | 50 piezas | en `home.js`, y añadir a `INTERRUPTOR` los de Dibuja, Birds, Royale (`torres`) y los demás de la lista `modos` de cada pieza |

`pl:royale` y `pl:online` empiezan en cero: lo jugado antes no se guarda partida a partida. De `pl:birds` se pueden recuperar las últimas partidas cerradas que conserva `birds_runs`, al estrenar la casa (`open()` de `home.js`, donde ya se hace con los crucigramas). **Conviene ponerlos ya con el planeta**, aunque las piezas lleguen después. `games` también cuenta partidas de menos de 5 respuestas; se deja así porque guarda lo jugado desde siempre y las metas son de 10 a 54.

Un profe puede además dejar Dibuja en «nunca» para su clase (`draw_groups.play`) sin cerrar el juego: hay que tratarlo como cerrado.

## El ritmo hasta junio

Simulado con `pruebas/ritmo.mjs`, 1000 cursos por fila, del 11 de enero a junio (22 semanas), con los 64 muebles de antes y las 110 piezas llegando en la semana 5. **Son supuestos, nadie los ha medido:** 2 a 4 partidas por día de clase, 10 preguntas por partida, 7 aciertos, 2 torneos en el curso, unos deberes y una misión del clan cada 3 semanas. En las cuentas, «busca» quiere decir que 6 de cada 10 partidas las elige por una pieza que le falta, al azar.

```
1 % de menos – lo normal – 1 % de más, al acabar las semanas: 1 | 4 | 5 (llegan) | 10 | 16 | junio

1 día por semana, a lo que salga · 59 partidas en el curso
  muebles de antes  16–16–17 | 20–22–25 | 21–25–27 | 27–31–35 | 32–37–41 | 38–44–48
  piezas nuevas     0–0–0 | 0–0–0 | 5–13–20 | 17–37–54 | 43–74–90 | 78–89–97
  semanas que juega y sale algo: 98 % · en una semana, lo normal 6, mucho 12

1 día por semana, mira lo que le falta y va a por ello · 58 partidas en el curso
  muebles de antes  16–16–17 | 20–22–24 | 21–25–27 | 27–31–34 | 32–37–41 | 38–44–48
  piezas nuevas     0–0–0 | 0–0–0 | 4–13–20 | 17–36–53 | 44–71–89 | 75–90–99
  semanas que juega y sale algo: 99 % · en una semana, lo normal 6, mucho 12

2 días por semana, a lo que salga · 116 partidas en el curso
  muebles de antes  16–16–17 | 21–24–26 | 24–27–29 | 32–36–39 | 39–43–47 | 46–49–53
  piezas nuevas     0–0–0 | 0–0–0 | 14–30–47 | 57–84–93 | 90–98–105 | 98–105–109
  semanas que juega y sale algo: 92 % · en una semana, lo normal 3, mucho 17

falta 3 de cada 10 y juega una partida · 15 partidas en el curso
  muebles de antes  16–16–16 | 20–20–22 | 21–22–23 | 23–25–28 | 25–28–31 | 29–32–34
  piezas nuevas     0–0–0 | 0–0–0 | 1–5–9 | 5–13–19 | 10–19–28 | 16–27–40
  semanas que juega y sale algo: 93 % · en una semana, lo normal 2, mucho 6

1 día, solo juega al Trivial · 59 partidas en el curso
  muebles de antes  16–16–16 | 20–21–24 | 21–23–25 | 25–29–31 | 29–32–35 | 33–35–38
  piezas nuevas     0–0–0 | 0–0–0 | 2–7–11 | 11–25–38 | 32–54–65 | 57–64–65
  semanas que juega y sale algo: 89 % · en una semana, lo normal 4, mucho 10

1 día, solo juega al ajedrez · 58 partidas en el curso
  muebles de antes  16–16–16 | 20–23–23 | 23–24–24 | 26–28–29 | 28–31–32 | 32–33–34
  piezas nuevas     0–0–0 | 0–0–0 | 10–15–19 | 19–32–44 | 39–60–70 | 63–70–71
  semanas que juega y sale algo: 88 % · en una semana, lo normal 4, mucho 9

1 día, sin Royale, sin Birds y sin nada de Clásicos · 58 partidas en el curso
  muebles de antes  16–16–17 | 20–21–24 | 21–23–26 | 26–30–33 | 31–35–38 | 36–39–42
  piezas nuevas     0–0–0 | 0–0–0 | 3–10–20 | 19–45–67 | 49–90–106 | 92–105–108
  semanas que juega y sale algo: 93 % · en una semana, lo normal 7, mucho 16

1 día, el profe no hace torneos, ni clan, ni deberes, y nada en línea · 59 partidas en el curso
  muebles de antes  16–16–17 | 20–21–23 | 21–22–25 | 24–27–30 | 28–31–35 | 31–36–40
  piezas nuevas     0–0–0 | 0–0–0 | 2–8–14 | 10–24–42 | 31–59–84 | 57–88–96
  semanas que juega y sale algo: 98 % · en una semana, lo normal 6, mucho 11

Las que menos gente tiene en junio (1 día por semana, a lo que salga), en %: ma-laurel 0 · m-estrella 2 · m-pulpo 3 · ma-nido 4 · m-fenix 8 · av-loro 12 · ma-lapices 12 · ma-ajedrez 13 · ma-castillo 17 · m-oveja 22 · i-cartas-pared 23 · v-bosque 29 · i-mapa-tesoro 36 · av-topo 36 · av-mapache 37 · i-neon-rayo 39 · av-caballo 39 · av-cocodrilo 39 · i-planeta-pared 45 · av-leon 45 · av-koala 48 · i-alfombra-ajedrez 57 · m-nutria 58 · m-camaleon 58

Partidas de su juego que hacen falta (las ocho que más piden): ma-planetas 40 · i-huevo 20 · av-ciervo 14 · m-capibara 12 · av-topo 12 · i-avioneta 10 · m-pulpo 10 · v-aurora 10
```
