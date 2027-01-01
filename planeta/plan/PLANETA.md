# El planeta de la clase

**Contrato para construir**, hermano de `docs/CLAN.md` y `docs/EMOTES.md`. Este manda en lo que se ve, en lo que aparece en cada paso, en los números de la energía, en las decoraciones, en los turnos, en las tierras libres y en la casa de cada persona, por fuera y por dentro. El CLAN manda en cómo se suma la energía, los permisos, los premios, el chat y las puertas de entrada.
Marcas: **[código]** = leído o ejecutado en el código de verdad · **[simulado]** = con alumnos inventados · **[supuesto]** = nadie lo ha medido.
`P/` es la carpeta de trabajo del planeta, fuera del proyecto. Los datos están en `pasos.json` y `catalogo.json`, que irán a `shared/planeta/`. Los hace `P/pruebas/sistema/hacer.mjs`, los comprueba `comprobar.mjs`, y de ellos salen los anexos A y B (`tablas.mjs`): **no se tocan a mano**.

Cómo se ve: la muestra, `P/capturas/muestra-planeta-2.html`. En una duda de aspecto manda la muestra; en una de reglas, este papel. El porqué de cada decisión del segundo nivel (tierras libres y casas por dentro) está en `SEGUNDO-NIVEL.md`; si algo no casa, manda este.
Índice: 1 Crecer · 2 Decoraciones · 3 Los turnos · 4 La casa, por fuera y por dentro · 5 Con lo demás · 6 Datos · 7 Qué va primero · 8 Lo que pide a las demás partes · 9 Pruebas exigidas · 10 Comprobado y supuesto · 11 Descartado · 12 Las pantallas y el motor · Anexos A Los 52 pasos, B El catálogo

---

## En una página

1. Cada clase tiene **un planeta vivo**. Terminar una partida, del juego que sea, llena su corazón. Cuando se llena, el planeta crece. Son **52 pasos**: 14 tierras nuevas, 30 obras (cada edificio crece dos veces) y 8 sorpresas del cielo. Y después sigue.
2. **La clase vota** qué viene luego, entre tres dibujos.
3. **Se consiguen decoraciones en todos los juegos**: 104, más 16 mascotas, 17 casas y 64 muebles. Lo que alguien gana jugando lo puede usar también su clase.
4. Cada día de clase **decoran unos cuantos**: los que hagan falta para que pasen todos en unas cuatro semanas. El día del estreno no hay turnos: se decora entre todos, en la pizarra. **No hay sitios fijos**: cada cosa va donde se quiera, y si ahí no cabe se aparta sola al hueco de al lado. En las demás tierras se mira, y las decoraciones salen con candado.
5. **Cada persona tiene su casa** en la luna, con jardín y mascota, y **se decora también por dentro**, siempre que se quiera y del todo a su gusto. El resto de la clase puede visitarla.
6. Nada caduca, nada baja y nada se rompe. **Nadie ve quién aporta ni cuánto tiene cada cual.** El profe mueve, quita y vuelve atrás lo que quiera, y no tiene que configurar nada.

**Una clase con el planeta** (19 alumnos de 3.º, un día por semana)

| Minuto | Qué pasa |
|---|---|
| 0 | Entran. Si el planeta ha crecido, lo ven. A cinco les sale «¡Hoy decoras tú!»; a los demás, «Hoy no te toca decorar. Tu casa está siempre abierta» |
| 5 a 40 | Juegan a lo que toque. Al acabar cada partida, su rayo vuela al corazón del planeta. El primer día, la primera tierra sale hacia el minuto 8, y tres o cuatro cosas en total [simulado, `primer-dia.mjs`] |
| 40 a 50 | Quien tiene turno decora su tierra; los demás, su casa, o visitan las de la clase. El profe abre el planeta en la pizarra: se ve aparecer cada cosa. Entre todos eligen lo siguiente |

**Cuándo llega cada cosa** [simulado], con el calendario de verdad; sale igual con 19 que con 25 alumnos

| | Un día por semana, desde septiembre | Dos días, desde septiembre | Un día, desde el 11 de enero | Dos días, desde el 11 de enero |
|---|---|---|---|---|
| La isla flotante | 29 sept | 25 sept | 19 ene | 15 ene |
| 5 tierras: escudo de oro | 6 oct | 29 sept | 26 ene | 19 ene |
| 10 tierras | 1 dic | 10 nov | 30 mar | 2 mar |
| El primer edificio enorme | 8 dic | 17 nov | 30 mar | 9 mar |
| Las 15 tierras: escudo de cristal | 13 abr | 16 feb | el curso siguiente | 1 jun |
| Pasos en junio, de 52 | 44 | los 52, a primeros de junio | 30 | 37 |

---

## 1. Crecer

### 1.1 La energía

**«Cinco, cuatro, tres, dos, uno… ¡despegue!»** De lunes a domingo, la primera partida terminada de cada persona da 5 rayos; las siguientes, 4, 3, 2 y 1; de la sexta en adelante, ninguno. Da igual el juego, acertar o ganar. Con un día de clase ya se da casi todo: por eso quien solo juega en el colegio ayuda igual que quien juega en casa.

El corazón pide `porPaso[paso] × personas activas`: 1,5 por persona en el primer paso y 13 en el último.

| Regla (`pasos.json`, `energia`) | Valor | Para qué |
|---|---|---|
| Personas activas | las que han **entrado** en los últimos 35 días (`users.last_seen_at`) **y además** tienen el visto bueno, o han terminado alguna partida alguna vez, o se han unido hoy a la clase; 4 como poco | Quien ya no viene no aleja la meta, y diez cuentas de broma tampoco. En Navidad pasan de 21 a 28 días sin clase |
| Se fija al empezar el paso | y solo puede bajar | Quien llega nuevo no aleja la meta |
| Tope por persona | medio paso | Nadie lo llena en solitario: hacen falta dos, también en una clase de cuatro |
| La red | si un paso lleva 14 días abierto, quien entra lo encuentra lleno | Nunca más de dos semanas sin nada nuevo para quien entra. Al volver de Navidad, siempre hay algo |
| Lo que sobra | pasa al paso siguiente | |

**Qué partida cuenta.** Un solo filtro, en `shared/planeta/cuenta.js`, para la energía, las temporadas y las decoraciones. Sin él, los 15 rayos de la semana salían en 80 segundos contestando a voleo una pregunta de la Escalera y plantándose [código, probado con los servicios de verdad].

| Juego | Cuenta como una partida |
|---|---|
| Trivial, en todos sus modos, también la Escalera | Terminada y con **5 respuestas o más** (`game_history.total`) |
| Crucigramas | La primera vez que se termina ese crucigrama; si se repite, si ha puesto al menos la mitad por sí mismo (`earnsPrize`, `shared/crosswords.js`) |
| La Última Carta, ajedrez, El Gran Viaje | Terminada |
| Retos de ajedrez de una jugada | **De cinco en cinco** |

Contestar a voleo cinco preguntas sigue dando energía: no se castiga a quien falla.

**Se ve en el momento.** Al acabar una partida, en los tres juegos, sale una franja corta: su rayo vuela al corazón y pone «¡Has dado energía al planeta!». Si además ha ganado una decoración, sale grande, con «Ponerla en mi casa». Solo se enseña **lo suyo**, nunca lo que ponen los demás. Con los cinco rayos de la semana ya dados: «Ya has dado toda tu energía de esta semana». Quien no está en ningún clan solo ve lo que ha ganado.

Una sola persona, jugando a tope en una clase de 25 donde no juega nadie más, no llena **ningún** paso: los que ve (4 en diez semanas) son los de la red [simulado].

### 1.2 Los 52 pasos

La pradera y la luna están desde el principio. El resto, en este orden si nadie vota (anexo A):

| Paso | Cuántos | Qué se ve | Para cada persona, **lo mismo para todas** |
|---|---|---|---|
| Tierra nueva | 14 | Sale del suelo con su primer edificio y suelo libre para decorar | Una casa o una mascota, **un mueble**, un papel y un suelo |
| El edificio crece | 15 | La cabaña pasa a ser un faro | Una decoración (una vez, la casa calabaza) |
| El edificio es enorme | 15 | El faro pasa a ser el gran faro | La **magia** de esa tierra para su jardín: luciérnagas, nieve, burbujas… |
| Sorpresa del cielo | 8 | Isla flotante, cometa, estación, luna de hielo, platillo, ballena, planeta vecino y, el último, el anillo dorado. No se vota: es una sorpresa | Un **bote de pintura**; la isla y el cometa, además, un mueble |

El suelo es igual de grande en las tres etapas: hasta 40 cosas. Con **5 tierras** se abre la segunda habitación de todas las casas de la clase, y con **10**, la tercera.
Además, **cada paso deja una decoración en el almacén de la clase**. Los pasos no dan monedas ni cofres. En 14 de los 52, lo de cada persona y lo de la clase es la misma cosa: se dice «Uno para ti y otro para el planeta».
**Quien llega nuevo** recibe lo de todos los pasos ya dados cuando tiene el visto bueno del profe y ha terminado una partida estando en esa clase. Hasta entonces, lo del primer día y lo de los pasos que se vayan dando. Así, con el código de una clase avanzada no se consiguen 12 casas sin jugar.

### 1.3 El ritmo [simulado]

93 % de asistencia, de 2 a 4 partidas por sesión, vacaciones de verdad. Lo ha repetido otra persona desde cero y le salen las mismas cifras, uno o dos pasos arriba o abajo. Jugando en clase da lo mismo ser 4, 8, 15, 25 o 28.

| Cómo juega la clase | 1.er día | 1.ª semana | 1.er mes | 3 meses | Curso entero | Los 52 | Días de clase con algo nuevo | Lo más largo sin nada |
|---|---|---|---|---|---|---|---|---|
| **Un día en clase** | 3 | 3 | 9 | 21 | 44 | el curso siguiente | 97 de cada 100 | 21 días (Navidad) |
| Un día, y algunos en casa | 3 | 3 | 9 | 22 | 46 | el curso siguiente | 97 | 14 |
| **Dos días en clase** | 3 | 4 | 11 | 25 | 54 | a primeros de junio | 67 | 17 |
| Solo en casa, poco | 1 | 3 | 8 | 19 | 42 | el curso siguiente | | 11 (la peor, 14; con 4 alumnos, 20) |
| Solo en casa, mucho | 2 | 4 | 11 | 26 | 57 | a mediados de mayo | | 7 |

Con partidas más largas (1 o 2 por sesión y 85 % de asistencia) serían 30 pasos con un día y 42 con dos. Si algún día se ve que va lento o rápido, **se cambia una lista de números** (`porPaso`) y vale desde el paso siguiente, sin tocar nada más.

### 1.4 La clase vota

- Desde el paso 3. Salen **tres tarjetas con dibujo**, siempre de tierras distintas. Los dos primeros pasos van fijos, para que el primer día se vea una tierra nueva y un edificio que crece.
- Cada persona toca una. Puede cambiarla hasta que se llene el corazón. El voto es secreto y **nunca se dice cuántos lleva cada una**, tampoco al acabar ni al profe.
- **Nadie vota**: sale la primera del plan de Lumi. Con un voto basta. **Empate**: la que más veces se ha quedado sin salir; si siguen igual, la primera del plan.
- **«Elegir con la clase»**: el profe, en la pizarra, marca la que sale a mano alzada. Esa manda hasta que se llene.
- **Con una sola tarjeta no se vota**: pone «Lo siguiente es…» y el dibujo.
- Para votar hace falta el visto bueno del profe (CLAN §3.1). Las papeletas se borran al llenarse el corazón.
- Se dice claro: **«Votar decide qué va antes. Al final, todo llega.»**

Las tarjetas las elige `tarjetas()` y cuenta `gana()`, en `votos.mjs`: una tierra nueva, una obra y otra cosa; nunca más de dos tierras por delante del plan; edificios enormes desde que hay 5 tierras; la que pierde tres veces descansa cuatro pasos. [simulado], con seis maneras de votar (nadie, al azar, siempre lo mismo…): casi siempre hay tres tarjetas (en 86 a 95 de cada 100 votaciones; si no, una o dos), la décima tierra llega entre el paso 12 y el 32, y en el 52 ha llegado todo.

### 1.5 Después del 52

Cada corazón lleno (14 por persona) trae un regalo y **la clase elige entre tres**: un animal que se viene a vivir a una tierra (hay 16), una fiesta en el cielo (6) o una decoración que falte en el almacén. Y cada persona elige para sí **una de tres decoraciones que no tenga** (§2.5). A eso se suman las temporadas y las casas, por dentro y por fuera. Con dos días por semana se llega en junio: hay para el curso siguiente entero.

---

## 2. Decoraciones

### 2.1 De dónde salen

| De dónde | Cuántas | Cómo | Para quién |
|---|---|---|---|
| Al abrir la casa | 4 decoraciones, 5 casas, 3 mascotas | Están desde el primer día | Cada persona |
| Los pasos del planeta | 14 decoraciones, 12 casas, 3 mascotas, 15 magias, 8 botes | No hay que hacer nada más | Cada persona |
| **Los planetas de preguntas** | 27, de los 26 de hoy | Contestar 20, 40 o 50 preguntas de ese planeta (100 para la brújula), en el juego que sea. **Las que se aciertan cuentan más** | Quien la gana **y su clase** |
| **Crucigramas** | 20 | **Por orden: la primera con 2 crucigramas terminados y otra cada 2 más**, del tipo que sean: del mapa, del día, gigante, en línea, de un amigo o de deberes. Cada una lleva el dibujo de un mundo | Quien la gana y su clase |
| **Cada juego, repasar y ser constante** | 10 decoraciones y 10 mascotas | La torre de cartas, 3 partidas de La Última Carta; el dado, 2 de El Gran Viaje; el erizo, 8 fallos repasados; la tortuga, jugar en 5 semanas distintas… | Quien la gana; las decoraciones, también su clase |
| Las misiones del clan | 8 | La clase completa la misión | Solo la clase |
| La tienda y los cofres | 5 | De 120 a 350 monedas, o con suerte en un cofre | Quien la compra |
| Las temporadas | 16 | En sus fechas | Quien la gana y su clase |
| **Los muebles** | 64 | 12 de regalo, 16 con el planeta, 28 jugando y 8 en la tienda (§4.5) | Quien los gana. Van dentro de casa |

- **Ninguna pide ganar, ser rápido, tener amigos en el juego ni gastar dinero.** Dos torneos terminados dan la copa, se quede en el puesto que se quede.
- Todo lo de «cada semana» se cuenta por **semanas distintas**, no por días seguidos: jugando solo en clase se consigue igual.
- Lo que pide jugar con otros tiene siempre otro camino (el pingüino: 8 partidas en línea, de cartas o de ajedrez, **o** 50 de lo que sea).
- Rareza de las 137 de fuera: 56 comunes, 57 raras, 20 épicas y 4 legendarias. Solo cambia el borde en «Las mías»; los demás no la ven.
- **Los crucigramas van por orden y no por mundo** porque los mundos se abren uno tras otro: el décimo pide 56 crucigramas terminados y el último, 136 [código]. En un curso, con un día por semana, no se pasaba de 6 piezas.
- **Lo que está cerrado se dice.** 22 de los 26 planetas de preguntas están cerrados al empezar [código]. La tarjeta lo mira y pone «Primero abre este planeta», con lo que cuesta, o «Pruébalo hoy gratis», y su botón.
- **Si el profe cierra un juego, sus piezas no se pierden.** Mientras esté cerrado, cada 15 partidas de lo que sea dan la siguiente de esas piezas (`catalogo.json`, `cerrado`). La tarjeta pone «Ahora ese juego está cerrado. Se consigue también jugando a lo demás».
- **Planetas nuevos.** Se están haciendo Probeta y Maravilla, y vienen Súper, Hechizo, Palomitas y Píxel. A cada uno le toca una pieza (`porLlegar`). Si un planeta aún no la tiene, el juego sigue y la prueba solo avisa.
- Dónde valen: 95 en las tierras y en el jardín, 8 solo para las tierras (las de misión) y el buzón solo en el jardín. **52 valen también dentro de casa** (`catalogo.json`, `dentro`).

Cuánto tiene cada persona [simulado], sin contar temporadas ni muebles (hay 113 cosas, 15 magias y 8 botes):

| | 1.er día | 4 semanas | 10 semanas | 20 semanas | Fin de curso | Algo nuevo cada |
|---|---|---|---|---|---|---|
| Un día en clase (unas 100 partidas al año) | 16 | 26 | 44 | 59 | 88; quien menos, 79 | 7 días |
| Dos días (unas 200 partidas) | 16 | 32 | 55 | 77 | 110; quien menos, 105 | 4 días |

Es una clase de 19 desde septiembre. De las 88, 30 son de jugar. Quien menos tiene y quien más se parecen mucho, porque casi todo llega con el planeta.

### 2.2 «Las mías» y «De la clase»

- **«Las mías»**: lo mío. En mi jardín y en mi casa siempre, y en las tierras de todos cuando me toca.
- **«De la clase»**: empieza con 6. Crece con cada paso, con cada misión, con las temporadas y con **cada cosa que alguien gana jugando, que entra sola y sin decir de quién**. Lo comprado entra cuando su dueño lo pone en una tierra: la clase se queda con otro igual. Con un día por semana pasa de 13 el primer día a 85 en junio, de 104 [simulado]. **La ruta manda solo los nombres de las piezas**: ni cuándo entraron ni por qué camino. En una clase pequeña, con la fecha se adivinaría quién trajo cada una.
- Poner una cosa no la gasta: se puede repetir hasta **6 iguales** en cada tierra y en cada jardín, y dentro de casa cuantas se quiera. Al quitarla sigue en la bandeja. En la bandeja sale primero lo que aún no está en ninguna tierra.
- Lo recién ganado lleva la etiqueta «Nueva» hasta que se pone.
- Las que faltan salen **en gris**, con el camino dibujado (cinco crucigramas que se van llenando, o una barra), un altavoz que lo lee y un botón para ir. Arriba, las tres que tiene más cerca, con su barra. Eso solo lo ve cada cual.
- Lo raro, épico y legendario lleva borde y brillo, solo aquí y en la bandeja: nadie más lo ve.
- El álbum se llama **«Mi colección»** y tiene dos salas, Fuera y Dentro de casa. «Llevármela» deja la cosa en la mano, en el jardín o en casa.

### 2.3 Cómo se cuentan

Con un `settle(userId)` como el de los guías (`services/guides.js` [código]): mira lo que ya hay en la base, da lo que falte y repetirlo no da nada más. Se llama al acabar una partida y al entrar.

| Qué | De dónde sale |
|---|---|
| Preguntas de un planeta | `answer_stats`: `MIN(SUM(answers), 2 × SUM(correct))`. Las que se aciertan cuentan más: contestando a voleo se tarda unas tres veces más. La barra avanza con esta misma cuenta |
| Crucigramas terminados, del tipo que sean; partidas de Escalera, Contrarreloj, Supervivencia y El Gran Viaje que cuentan (§1.1); partidas de cada temporada; partidas mientras hay algo cerrado | Contadores nuevos de `user_counters`: `pl:cw`, `pl:ladder`, `pl:ta`, `pl:sv`, `pl:board`, `pl:t:<temporada>:<curso>` y `pl:closed`. Al estrenar se siembran con el historial (`siembra()`, en `cosas.mjs`). Los muebles usan los mismos: no piden ninguno nuevo |
| Partidas de cartas y de ajedrez, repaso, reto del día, misiones del día, lecciones y retos de ajedrez | `user_counters`, con las claves que ya existen [código] |
| Deberes | `assignment_people.finished_at` y `homework_attempts.finished_at` |
| Logros · estrellas · nivel | `achievements_state` · `adventure_progress` · `users.xp` |
| Semanas distintas | `homes.weeks` (nuevo). Al estrenar, sale del historial. **Nada pide días ni semanas seguidas**: la antorcha es de 8 semanas distintas |

**Los crucigramas de deberes no avisan a nadie al terminar** (`crosswords.js`, `finishTask` [código]): hoy no contarían ni aquí ni para la energía. Hay que avisar desde ahí (§8).

### 2.4 Quien ya lleva mucho jugado

El juego guarda lo que se ha jugado [código], así que **todo lo hecho hasta hoy cuenta**. La primera vez que abre su casa sale una sola ventana. Con 8 cosas o más: «Por lo que ya has jugado, ¡tienes 14 cosas! Te esperan abajo, con la etiqueta «Nueva»». Con menos: «¡Tu casa ya está lista!», sin cuentas. **Nada raro sale ya puesto en el jardín**: el primer día no se nota quién jugaba antes. Sus cosas entran también en el almacén de la clase.

### 2.5 Repetidas

| Caso | Qué pasa |
|---|---|
| Un paso trae algo que ya tiene (otro planeta en otro curso, o dos clases) | Elige **una de tres que le falten**. Una por semana como mucho, para que estar en dos clases no dé ventaja. Si no le falta ninguna, 60 monedas |
| La compró y luego la gana jugando | 60 monedas de vuelta: siempre menos de lo que costó |
| Le toca en un cofre | No pasa: el cofre nunca da algo que ya tenga |
| A la clase, por una misión o un paso | La siguiente que falte de la lista (`misiones.siSeRepite`). Si las tiene todas, una fiesta en el planeta |

### 2.6 Tienda y cofres

| Qué | Precio | |
|---|---|---|
| Cinco fijas: pensamientos, lavanda, carretilla, espantapájaros y huerto | 120, 150, 200, 250 y 350 monedas | Los pensamientos y la lavanda llegan también con los niveles 10 y 5 |
| Ocho muebles: libros y cacao, lanas, puf, farolillos, banderines, espejo sol, alfombra de estrellas y tocador | De 80 a 250 monedas | Solo de adorno |
| La de la semana | común 250, rara 450, épica 800 | Algo que su clase ya tenga y ella no; primero, lo que no pueda conseguir (por ejemplo, si no le dejan jugar en línea). Nunca legendarias ni de misión |
| De temporadas pasadas | 400 | Solo fuera de su época |
| Cofres | 4 % madera, 10 % plata, 25 % oro | Un sorteo aparte y al final, como el de los emotes: no quita nada de lo que ya dan. Las cinco fijas y los 8 botes |

**No entra ni una moneda nueva**, salvo las 60 de §2.5. La tienda solo saca.

### 2.7 Las de temporada

| | Fechas (propuestas) | Sus decoraciones | El planeta se viste con |
|---|---|---|---|
| Carnaval | se mueve con la Pascua; en 2027, del 25 de enero al 28 de febrero | máscara, tambor, carro de globos, cañón de confeti | banderines y confeti |
| Primavera y Día del Libro | del 5 de abril al 9 de mayo | nido, cometa mariposa, carro de tulipanes, el libro y la rosa | flores y pétalos |
| Fin de curso | del 17 de mayo al 27 de junio | sandía, helado, sombrilla, castillo de arena | cielo de verano y cometas |
| Halloween | del 4 de octubre al 7 de noviembre | calabaza, fantasmita | atardecer naranja y ventanas encendidas |
| Navidad | del 22 de noviembre al 9 de enero | trineo, abeto | nieve en los tejados y luces |

- Se ganan con **2, 4, 7 y 10 partidas terminadas** en sus fechas, del juego que sea (las de Halloween y Navidad, con 4 y 10). Con un solo día de clase por semana, unos 9 de cada 10 las consiguen todas [simulado].
- **No se pierden**: vuelven al año siguiente y, fuera de su época, están en la tienda. Lo colocado se queda puesto todo el año.
- En `pasos.json` van el día y el mes, sin año, y Carnaval se calcula con la Pascua (`fechas.mjs`): en 2028 no hay que tocar nada.
- El juego no tiene hoy sistema de temporadas [código]. Cuando lo tenga, pasan a su camino, que **hay que volver a calcular**: está pensado para tres o cuatro días por semana, y aquí se juega uno o dos.

### 2.8 Pintarlas de otro color

**Merece la pena en 19 piezas** (el robot, el dinosaurio, la mochila, la hucha, tres casas, cuatro mascotas…) con **8 botes**: verde, azul, rojo, celeste, morado, rosa, amarillo y arcoíris. Con un bote se pinta lo que se quiera, siempre. Son 133 versiones **ya hechas** con `colores.py` (solo se baja la que se ve). Dos no se ofrecen hasta rehacerlas (`porRehacer`, en `catalogo.json`): la casa seta en azul y el tobogán en verde. Las demás hay que mirarlas en una lámina antes de publicar. Girar el tono en el momento queda mal: tiñe la hierba, la madera y la piedra. En las otras 118 no se nota o se estropean.

---

## 3. Los turnos

### 3.1 Cuántos decoran cada día

Decidido por el dueño: **los que hagan falta para que pasen todos en unas cuatro semanas**. Lo calcula el juego los lunes y vale para toda la semana.

**El primer día no hay turnos.** Con una tierra para veinte personas, casi todos se quedarían mirando. Ese día cada cual estrena su casa y el planeta se decora entre todos en la pizarra. Los turnos empiezan el segundo día de clase.

`turnos = personas que pueden decorar ÷ (días de clase por semana × 4)`, hacia arriba

| Alumnos que vienen | 4 | 8 | 12 | 15 | 19 | 25 | 28 | 30 |
|---|---|---|---|---|---|---|---|---|
| Un día por semana | 1 | 2 | 3 | 4 | 5 | 7 | 7 | 8 |
| Dos días | 1 | 1 | 2 | 2 | 3 | 4 | 4 | 4 |
| Tres días | 1 | 1 | 1 | 2 | 2 | 3 | 3 | 3 |

- *Día de clase*: jugó al menos la mitad de las personas activas (y tres como poco). *Días por semana*: la media de las tres últimas semanas en que hubo clase; al empezar, uno.
- Nunca más de **dos turnos por tierra**: las primeras semanas, con pocas tierras, son menos.
- [simulado, minuto a minuto, `fila.mjs`] **Con 19 alumnos y un día por semana, casi todos han decorado en cinco semanas** (una de cada diez clases tarda ocho en llegar a la última persona); cada persona decora 7, 8 o 9 veces en el curso. Con dos días, todos en tres semanas, y 10 u 11 veces. Poniendo de 3 a 11 cosas por turno, las tierras se van llenando poco a poco: unas 5 cosas el primer mes y 40 a final de curso. Lo que se pone dura **unos cinco meses**: solo se cambia cuando la tierra está llena.

### 3.2 A quién le toca

- **Primero, quien hace más que no decora.** La primera vuelta, por sorteo. **Nadie repite hasta que han pasado todos** los que vienen.
- **El turno se da al entrar**, a los primeros de la fila que estén ese día. **A los 10 minutos de haber entrado un tercio de la clase** (tres personas como poco), los turnos de quien falta pasan a los siguientes que estén; si luego llega, decora también. Contando desde la primera, alguien que entraba desde casa a las ocho dejaba pasar los minutos antes de clase y salían hasta 12 turnos en vez de 5 [simulado]. Nunca hay más turnos nuevos que los del día. Si no hay clase, se reparten desde las cinco de la tarde.
- **Cómo se sabe**: al entrar le sale «¡Hoy decoras tú!» y su botón grande es «Decorar».
- **Quien no tiene turno** ve en grande su casa, con la foto de verdad y «Hoy no te toca decorar. Tu casa está siempre abierta», y «¿Dónde está Lumi?» (§4). A quien va de los siguientes se le dice, solo a él: «El próximo día decoras tú».
- En la pantalla de todos, el planeta pone «Hoy decoran», con las caras de quienes ya lo tienen; quien falta, no sale. El profe lo ve en la pestaña «Clan».
- La tierra la elige el juego: la que tenga menos cosas; si están llenas, la que tenga lo más antiguo. **Cada turno, una tierra entera**. Si hay más turnos que tierras, la comparten dos personas.
- **Lo recién puesto no se toca.** Lo de los dos últimos días de clase (y de los últimos siete días) no se mueve, no se cambia y no se tapa. Al tocarlo: «Esto es de hace poco. Se queda aquí unos días». Quien ha esperado un mes no se encuentra lo suyo cambiado a la semana.
- Dura hasta medianoche. No queda apuntado en el planeta quién puso qué. **Solo quien lo puso** ve una estrellita encima, «Esto lo pusiste tú»: se guarda en su propia fila (`planet_turns.mine`) y no sale por la ruta de nadie más.
- La fila entera está hecha y probada en `fila.mjs`, con las columnas de §6.1: se copia.
- **Cuál es la mía, sin leer**: desde el espacio, un rayo dorado baja a la tierra que toca, con la cara de quien juega y «¡La tuya!».

### 3.3 Qué puede hacer: la tierra es libre

**No hay sitios fijos.** Se pone en cualquier punto del suelo, que es hondo: se puede llenar de delante hacia atrás.

| Paso | Clic y clic | Arrastrando | Teclado | Con el dedo |
|---|---|---|---|---|
| Coger | Clic en la tarjeta: la cosa sigue al cursor, en transparente | Tirar de la tarjeta | Intro en la tarjeta | Tocarla: sale en el mejor hueco |
| Llevar | Mover el cursor, **sin apretar** | Tirar | Flechas (con Mayús, más deprisa) | Tocar otro punto |
| Soltar | Clic | Soltar | Intro | Tocar el suelo, o «Aquí» |
| Dejarlo | «Devolverla», o Escape | Soltar en la bandeja | Escape | «Devolverla» |

**Nada obliga a arrastrar ni a mantener pulsado.** Un clic que resbala sobre la tarjeta también la coge.
- **Dónde cabe, se ve**: con algo en la mano, el suelo se enciende con luces solo donde cabe *eso*. Si se señala otro punto, la cosa se aparta sola al hueco más cercano, unida al cursor por una línea de puntos. Nunca sale rojo ni un «no».
- **No cabe** (`cabe()`, en `geometria.js`): fuera de la tierra · dentro del edificio o detrás · tapándolo · pisando demasiado lo de otro · encima de lo recién puesto por otra persona. Se pueden juntar y tapar en parte.
- **Lo elegido** tiene su barra: Mover · Girar · Tamaño (tres) · Color (si se pinta) · Atrás · Delante · Otra igual y, aparte, **Quitar**. Las palabras son las mismas dentro de casa. Otro clic en el mismo punto elige lo de debajo, y **«Lo puesto»** es una fila con todo lo que hay, tapado o no.
- «Deshacer», siempre a la vista, y «Como estaba». Todo se guarda solo.

| Con | Mover y girar | Cambiar por otra | Tamaño, color, atrás y delante | Quitar |
|---|---|---|---|---|
| Lo que he puesto en este turno | Sí | Sí | Sí | Sí |
| Lo antiguo, de quien sea | Sí | Sí, y si luego quito la mía **vuelve la que había** | No | No |
| Lo de los dos últimos días de clase (siete días como poco) | No | No | No | No |

Así nadie puede dejar pelada una tierra. **Topes**: 40 cosas por tierra, 6 iguales y 15 nuevas por turno (`pasos.json`, `topes`). También se deja una mascota suya de visita.

**Bloqueado.** La bandeja se ve siempre, también donde no se puede tocar:

| Caso | Qué se ve |
|---|---|
| Mi tierra, con turno | Todo abierto |
| Otra tierra, con turno | Las tarjetas en gris con candado, «Hoy te toca la selva» y un botón, **«Llévame a la mía»**. Girar no devuelve a nadie a la fuerza |
| Sin turno | Candado, «Hoy no te toca decorar. Tu casa está siempre abierta» e «Ir a mi casa». Las flechas para mirar otras tierras, siempre a la vista |
| Tierra dormida | Candado y «Aún está dormida» |
| El profe | Todo abierto |

Se puede tocar lo que hay en cualquier tierra para que haga lo suyo; no se elige ni se mueve.

### 3.4 Casos

| Caso | Qué pasa |
|---|---|
| No viene | Nadie lo dice. Conserva su puesto en la fila y decora el primer día que vuelva |
| Viene y no decora, o toca «Ahora no» | Lo tiene guardado para su siguiente día, sin quitarle el turno a nadie |
| Lleva semanas sin venir | Quien ha faltado a los dos últimos días de clase, o lleva 14 días sin entrar, no para la fila. Al volver, va de los primeros |
| Un día sin clase, un puente, las vacaciones | La fila espera y nadie pierde su turno. Si pasan 14 días, quien siga entrando desde casa puede volver a decorar |
| Entra desde casa | Si aún no ha decorado en esta vuelta, decora. Si ya ha decorado, no repite: jugar en casa no le quita el turno a nadie |
| La tierra crece mientras decora | El edificio cambia y lo puesto se queda donde estaba; si algo cae dentro del edificio nuevo, se aparta al hueco de al lado |
| Alguien nuevo en la clase | Va de los primeros |
| Está en dos clases | Una fila en cada una |
| Sin visto bueno o sin la bienvenida | No entra en la fila hasta tenerlos (CLAN §3.1). Su casa, sí |
| Dos aparatos, o el profe a la vez | Se mandan **solo los cambios**, y valen los dos. Si alguien se ha adelantado y ya no cabe ahí, el servidor lo pone en el hueco de al lado y contesta dónde. Si dos mueven lo mismo, queda lo último. Igual en las casas (`cambios.js`): se manda lo que ha cambiado, no la casa entera |
| Se corta la conexión | Lo puesto, puesto está. Lo que no llegó se manda al volver |

### 3.5 El profe

**No configura nada.** Lo tiene todo abierto y sus cambios mandan sobre los de cualquiera. Todo cabe a la vista en 1366×657, sin bajar.

| Quiere | Hace |
|---|---|
| Ver si hay algo raro | «Lo nuevo de hoy»: un dibujo por cada tierra que ha cambiado. Lo toca, va allí, y sale «Quitar lo de hoy» o «Está bien» |
| Saber a quién le toca | «Hoy decoran», en la pestaña «Clan» |
| Contestar a «¿y a mí cuándo?» | «En esta vuelta aún no han decorado»: las caras, sin números. Si toca una, decora hoy |
| Cambiarlo | Las flechas al lado del nombre: se guarda para otro día. O tocar una cara: un cumpleaños, quien haya ayudado. No gasta el de nadie |
| Quitar o mover algo | Lo toca en el planeta: en una tierra, en un jardín o dentro de una casa, sin esperar turno |
| Volver atrás | «Otros días»: **solo de la tierra que está viendo**, cualquiera de sus 7 últimos días con cambios. Se ve cómo quedaría antes de decir que sí, y también se deshace. Lo de las demás tierras no se toca |
| **Repasar las casas** | «Las casas» → «Lo que ha cambiado hoy»: **una foto de cada habitación que ha cambiado**, con su planta. Al tocarla se ve en grande, y ahí mismo: entrar, «Otros días» (cualquiera de los 5 últimos con cambios) o **«Cerrarla a las visitas»** |
| Cerrar una casa | La casa sale «De obras» para la clase hasta que la abra; su dueño puede entrar y arreglarla. Sirve si alguien escribe algo con los muebles |
| Cerrar todas las visitas | Un interruptor, «Visitas a las casas». Cada cual entra solo en la suya |
| Parar | «Parar los turnos»: solo decora el profe hasta que los ponga otra vez. Nadie pierde el suyo |
| Hacerlo entre todos | En la pizarra, «Decorar con la clase». No gasta turnos |

---

## 4. La casa, por fuera y por dentro

Una por persona y la misma en todas sus clases. Está en **la luna de las casas**, que gira alrededor del planeta. En pantalla: «Mi casa».

### 4.1 El primer día

Cuatro toques con dibujos: **casa** (una de cinco), **mascota** (una de tres), **cama** (una de tres) y **habitación** (una de tres ya montadas: de campo, de estrellas o de colores). Hay «Atrás» y «Elige por mí», y la puerta no se abre hasta acabar. Las otras casas y mascotas también son suyas, para cambiar cuando quiera; las otras dos camas llegan con el planeta. El jardín sale puesto: buzón, farol, tulipanes y valla con rosas. Si cierra sin elegir se queda con la primera de cada: **no hay casas vacías**. Lo que ya tuviera ganado le espera en la bandeja.

### 4.2 El jardín

Libre, como las tierras (§3.3): **hasta 24 cosas y 6 iguales**, desde el primer día y para todos lo mismo. Todo es suyo, así que todo se puede quitar. Casa, mascota, magia, color y cosas se cambian cuando se quiera, sin turno y sin gastar nada. La magia, una a la vez: es lo que flota en el aire de su jardín.

### 4.3 Por dentro

Se entra tocando la casa. Es una habitación de frente, con pared, dos lados, techo, suelo, puerta y una ventana por la que se ven la hora y el tiempo del planeta. Mide lo mismo en las 17 casas, así que al cambiar de casa **ningún mueble pierde su sitio**; cambian el marco, el papel, el suelo y la ventana.

**Dentro es libre del todo: cada cosa queda donde se hace clic.** No hay «no cabe», ni iguales contados, ni separación: se puede tapar, juntar y amontonar. `cabe()` no se usa dentro. Lo único que se cuida es que nada flote:

| `d` | Dónde | |
|---|---|---|
| `suelo` | Cualquier punto del suelo | Si se suelta en la pared, baja al suelo en esa vertical, delante de lo que haya |
| `pared` | Cualquier punto de la pared | |
| `techo` | De lado a lado | El cordón llega hasta donde se suelta |
| `alfombra` | Cualquier punto del suelo | Debajo de los muebles |
| `encima` | Sobre un mueble, una balda o el suelo | Cerca de un mueble **se posa** y viaja con él. Al quitar el mueble, baja al suelo: no se pierde |

- Mismos gestos, misma bandeja, misma barra y mismas palabras que fuera. Lo que se lleva se ve **ya como va a quedar**: si algo lo tapa, se ve tapado.
- **Lo puesto**: la fila con todo lo de la habitación, para rescatar lo tapado. «Quitar todo y empezar» pregunta antes y se puede deshacer.
- **Tope: 60 cosas por habitación**, solo para que vaya fluido, y se avisa sin reñir.
- Papeles y suelos, con un clic. Los colores de los muebles, libres desde el primer día (recomendado; ver RESUMEN).
- **«Montármela»**: seis estancias hechas que usan **solo lo que ya se tiene**. «Deshacer» devuelve la de antes.
- **Hace cosas**: interruptor y lámparas, chimenea, cuco, tren, bañera con pompas, y radio, guitarra y batería que tocan la misma canción. La mascota y el avatar se sientan en camas, sofás y pufs.
- **Hasta tres habitaciones**, una sobre otra: la segunda con 5 tierras y la tercera con 10, **para toda la clase a la vez**. Se estrenan con papel y cuatro cosas. No se pierden al cambiar de clase.

### 4.4 Las copas

**Cada copa y cada medalla de verdad** de la vitrina se puede poner en casa. Al tocarla sale su tarjeta: «**Ganada el 21 de enero de 2027**». También la ve quien visita; **la clase en que se ganó, solo su dueño y quien esté en ella**.
- La fecha y la clase **las pone siempre el servidor**. La casa solo guarda `copa:<torneo>` o `medalla:<torneo>`; lo que mande el navegador sobre fechas se ignora. Cada una se pone una sola vez.
- **«Mis copas» solo sale si hay alguna**: a quien no tiene no se le dice nada. La balda de las copas es un mueble más, para cualquiera.
- Las del torneo del Trivial ya existen; la Copa Galaxia y la de Ajedrez entran cuando estén en el juego.

### 4.5 Cómo se consiguen los muebles

Uno por uno, con su texto, en `catalogo.json` (`muebles`). Se ganan una vez y se repiten cuanto se quiera.

| Camino | | Cuáles |
|---|---|---|
| **De regalo**, al estrenar | 12 | Cama, mesa, silla, armario, lámpara, lámpara del techo, alfombra, ventana, cuadro, planta, cojines y la cama de la mascota |
| **Al crecer el planeta**, a toda la clase a la vez | 16 | Uno con cada tierra nueva, y con la isla y el cometa: sofá, chimenea, librería, bañera, butaca… |
| **Jugando** | 28 | Con los planetas de preguntas, los crucigramas, cada juego, repasar, los deberes y venir varias semanas. Ninguno pide ganar |
| **En la tienda** | 8 | De 80 a 250 monedas del juego |

Además, cada tierra trae **su papel y su suelo**, y cada casa, los suyos: 35 papeles y 31 suelos en total, hechos por código.
**Nadie se queda sin casa**: los 28 primeros (regalo y planeta) llegan a todo el mundo aunque no gane ni compre nada, y con ellos y las 52 cosas de fuera que valen dentro se llena una habitación. En junio, con un día por semana desde enero, lo normal son 46 [simulado, 2.000 cursos; a qué juega cada cual es supuesto].

### 4.6 Las visitas

- Se entra igual que en la propia, tocando la casa. Saluda quien vive allí, esté conectado o no, con su mascota. Se puede **tocar todo** (encender, abrir, sonar), y nada se guarda ni se mueve: la bandeja no sale.
- **Un detalle** de seis dibujos: flor, estrella, sol, choca esos cinco, arcoíris u hoja. Va al corcho de la casa y al buzón del jardín, que son lo mismo. Uno por casa y día, y diez al día. **Sin nombre y sin número**: quien visita ve solo el suyo; quien vive ve de qué tipos le han dejado, sin cuántos. No hay corazones: a los once años, uno anónimo da para bromas.
- **«Otra casa»** lleva a otra sin salir al jardín. Va al azar, con algo más de suerte para las que menos detalles han recibido, y nunca siempre la misma. **Lumi también reparte**: a todos el primer día, y a quien pase un día de clase sin ninguno. Se cuenta a todos: «Lumi también deja detalles».
- El corcho vacío dice «Hoy no hay nada. ¿Vas de visita?».
- **«De obras»**: un cartel que cada cual pone y quita con un clic, y cierra su casa **a toda la clase a la vez**, nunca a una persona. Quien llama ve el andamio y «¡Vuelve otro día!». Quien aún no ha estrenado sale igual: no se distingue. El profe entra siempre, y el cartel lo dice.

| Quien visita ve | No ve nunca |
|---|---|
| La casa por fuera y por dentro, el jardín, la mascota, el apodo, el avatar y las copas puestas, con su fecha | El nivel, cuántas cosas tiene, de dónde salen, cuándo cambió la casa, si está conectado, quién más ha entrado o cuántos |

Orden en la luna: el alfabético, con la suya siempre delante. En la luna viven también Lumi y los demás guías: en una clase de cuatro no parece vacía.

**¿Dónde está Lumi?** Cada día de clase Lumi se esconde junto al edificio de una tierra, la misma para todos (sale de la clase y el día; no se guarda nada). Quien la toca la ve salir a saludar. Sin premio, sin cuentas y sin decir quién la encontró antes.

### 4.7 Casos

| Caso | Qué pasa |
|---|---|
| No juega nunca | Al entrar recibe lo mismo que todos por los pasos del planeta. Si aún no ha pasado por la bienvenida, no sale en la luna y nadie dice que falte |
| Sale de la clase, o lo quitan | Su casa desaparece de esa luna al momento. Lo conserva todo |
| No está en ninguna clase | La casa espera guardada hasta que entre en otra |
| Está en dos clases | La misma casa en las dos lunas |
| Alguien ha marcado algo suyo en el chat | Quien lo marcó no ve su casa ni su cara en «Hoy decoran», no puede entrar ni le llegan sus detalles (`clanAccess.hiddenFrom`). La otra persona no se entera |
| Escribe o dibuja algo feo con los muebles | No se puede impedir del todo. El profe lo ve en las fotos de hoy, lo deshace o cierra esa casa hasta que se arregle |
| Dos a la vez en la misma casa (su dueño y el profe, o dos aparatos) | Viajan solo los cambios: si tocan cosas distintas, valen los dos |
| Se borra un torneo | Su copa desaparece de la casa sin decir nada |

---

## 5. Con lo demás

| | Cómo encaja |
|---|---|
| **Misiones** | Cada una trae su decoración al planeta: Triatlón, el tobogán; Vuelta a la galaxia, el telescopio; Repaso, el pozo; Cabeza y cartas, el carrito de helados. Con un día de clase salen unas 23 al curso, y con dos, 42 [simulado] |
| **Globo de los deberes** | Si el profe lo usa, se ve en el planeta con sus cinco aspectos (DEBERES §11): plegado en tierra, hinchándose y, al final, en el cielo. Si no lo usa, no sale. No da energía aparte |
| **Escudo** | Ondea en el edificio de la pradera. Borde de plata, de oro con 5 tierras y de cristal con las 15 |
| **Temporadas** | El planeta se viste solo en sus fechas, por código (§2.7). Al acabar se quita; lo colocado se queda |
| **Emotes** | «¡Nuestro clan!» con 5 tierras y «¡Equipo!» con la primera misión (EMOTES) |
| **Los juegos** | Tocar el observatorio lleva al Trivial; la biblioteca, a Crucigramas; el castillo, a los Clásicos; el puerto espacial, a jugar en línea y a El Gran Viaje |
| **Sonidos** | Ocho cortos (energía, latido, tierra nueva, obra, poner, quitar, buzón y premio) y un ambiente muy bajito en cada tierra, hechos con código. Obedecen al botón de silencio del juego |
| **La pizarra** | Botón «En la pizarra» del profe: planeta grande, **sin nombres, caras ni avisos**. Ahí sí va en directo: el corazón se llena de 5 en 5 y la tierra nueva sale delante de todos. Desde ahí, «Elegir con la clase» y «Decorar con la clase» |
| **Curso nuevo** | Si siguen los mismos, sigue el mismo planeta. Si es otra clase, empieza otro; la casa y las cosas van con cada persona, y §2.5 hace que los pasos le sigan dando algo |
| **Al entrar** | Una sola ventana: «¡El planeta ha crecido!», con todo lo nuevo y, si le toca, el botón «Hoy decoras tú». Nunca en mitad de una partida |

**Accesibilidad.** El planeta es un dibujo, así que encima lleva botones de verdad: una lista de tierras y, en cada una, las cosas que tiene, de izquierda a derecha («El farol, a la izquierda, delante»). Lo bloqueado se lee: «El huerto. Con candado.» **Después de cada Intro no se pierde el sitio**: el foco vuelve al mismo botón o al que ocupa su lugar. Todo se puede hacer con teclado (flechas para girar, Intro para entrar, Escape para salir) y con lector de pantalla. Lo que se toca, 44 px. Con «menos movimiento» no gira ni flota nada y el cambio se ve de golpe. Los nombres se pueden escuchar (`core/tts.js`). Nada se dice solo con el color: lo que falta va en gris **y** con candado.
**Los de 6 años**: todo tiene dibujo, y para votar, decorar y visitar no hace falta leer.

---

## 6. Datos

### 6.1 Base de datos: `620_planet.js`

Va detrás de la 610 del clan. Solo añade. **No hay datos que pasar**: aún no existe en el juego. Si una versión de prueba llegó a guardar sitios fijos, `deSitios()` (`geometria.js`) los convierte.

**Una cosa de fuera**, en las tierras y en los jardines: `{ n, id, x, f, t, v, c }`. `n`, su número en esa tierra (no se repite) · `x`, de −190 a 190 · `f`, el fondo, de 4 (atrás) a 100 (al borde): decide también quién tapa a quién · `t`, talla 0, 1 o 2 · `v`, 1 si está del revés · `c`, el color o nada. Todo, enteros. Se guarda como lista, `[n, id, x, f, t, v, c]`: una tierra con 40 pesa 1,1 KB.
**Una cosa de dentro**: `{ n, id, d, x, y, t, v, c, en, l }`. `d`, dónde (§4.3) · `x` de 0 a 1000 e `y` de 0 a 620 · `en`, el `n` del mueble que la lleva (entonces `x` e `y` se cuentan desde él) · `l`, si es una lámpara, encendida o no. **El orden de la lista es el de pintar.**

```sql
CREATE TABLE IF NOT EXISTS planets (                    -- la crea «Preparar el clan», a la vez que su fila de clans
  group_id     INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  path         TEXT    NOT NULL DEFAULT '[]',           -- JSON, en orden: lo que ha ido saliendo: ["bosque-1","pradera-2","playa-1","isla"]
  cards        TEXT,                                    -- JSON: las tres tarjetas de ahora. NULL: lo siguiente es una sorpresa
  chosen       TEXT,                                    -- la que marcó el profe con la clase. Manda hasta que se llene
  lost         TEXT    NOT NULL DEFAULT '{}',           -- JSON: {"mar-1":[3,22]}: veces que no ha salido y paso en que vuelve
  guests       TEXT    NOT NULL DEFAULT '[]',           -- JSON: animales que viven en el planeta (después del 52)
  round        INTEGER NOT NULL DEFAULT 1,              -- vuelta de los turnos
  pace         REAL    NOT NULL DEFAULT 1,              -- días de clase por semana
  pace_week    TEXT,                                    -- lunes en que se calculó
  day          TEXT,                                    -- último día en que entró alguien
  day_at       INTEGER,                                 -- desde cuándo se cuentan los 10 minutos. NULL: aún no ha entrado un tercio de la clase
  given        INTEGER NOT NULL DEFAULT 0,              -- turnos nuevos dados hoy: nunca más que los del día
  opened       TEXT,                                    -- el día que se estrenó: ese no hay turnos
  paused       INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1)),
  visits       INTEGER NOT NULL DEFAULT 1 CHECK (visits IN (0, 1)),         -- el interruptor «Visitas a las casas»
  created_at   INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS planet_zones (               -- una fila por tierra abierta. Su etapa sale de planets.path
  group_id     INTEGER NOT NULL REFERENCES planets(group_id) ON DELETE CASCADE,
  zone         TEXT    NOT NULL,
  things       TEXT    NOT NULL DEFAULT '[]',           -- JSON: [[17,"d-farol",-60,82,1,0,null], …], 40 como mucho
  guest        TEXT,                                    -- la mascota de visita: 'm-zorro'
  days         TEXT    NOT NULL DEFAULT '{}',           -- JSON: {"17":"2027-01-11"}: el día en que se puso cada una. No sale por ninguna ruta de alumno: sale solo «reciente»
  next         INTEGER NOT NULL DEFAULT 1,              -- el número de la próxima cosa: nunca se repite, aunque se quite
  rev          INTEGER NOT NULL DEFAULT 1,              -- sube con cada cambio
  PRIMARY KEY (group_id, zone)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS planet_album (               -- el almacén de la clase. Sin decir quién trajo cada cosa
  group_id     INTEGER NOT NULL REFERENCES planets(group_id) ON DELETE CASCADE,
  piece        TEXT    NOT NULL,
  via          TEXT    NOT NULL CHECK (via IN ('start', 'step', 'mission', 'season', 'played', 'gift')),
  added_day    TEXT    NOT NULL,
  PRIMARY KEY (group_id, piece)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS planet_votes (               -- se borran al llenarse el corazón
  group_id     INTEGER NOT NULL REFERENCES planets(group_id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card         TEXT    NOT NULL,
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_planet_votes_user ON planet_votes (user_id);
CREATE TABLE IF NOT EXISTS planet_turns (               -- la fila: una línea por persona, sin historial
  group_id     INTEGER NOT NULL REFERENCES planets(group_id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  luck         INTEGER NOT NULL,                        -- el sorteo de la primera vuelta
  round        INTEGER NOT NULL DEFAULT 0,              -- última vuelta en que decoró
  last_day     TEXT,                                    -- último día en que decoró
  due_day      TEXT,                                    -- el último día que le tocaba, haya venido o no
  turn_day     TEXT,                                    -- si es hoy, puede decorar hasta medianoche
  saved        INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0, 1)),          -- tiene uno sin usar: se le da el próximo día que venga
  skip_day     TEXT,                                    -- ese día el profe lo saltó
  zone         TEXT,                                    -- su tierra de hoy, entera
  put          INTEGER NOT NULL DEFAULT 0,              -- cuántas nuevas lleva en este turno: 15 como mucho
  mine         TEXT    NOT NULL DEFAULT '[]',           -- JSON: lo que puso en este turno y sigue puesto: ["bosque|17"]. Solo sale por su propia ruta
  was          TEXT    NOT NULL DEFAULT '{}',           -- JSON: {"9":["d-dado",null]}: lo de otra persona que ha cambiado por otra cosa. Si quita la suya, vuelve
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_planet_turns_user ON planet_turns (user_id);
CREATE TABLE IF NOT EXISTS planet_copies (              -- cómo estaba cada tierra antes de su primer cambio de cada día. Las 7 últimas de cada una
  group_id     INTEGER NOT NULL REFERENCES planets(group_id) ON DELETE CASCADE,
  zone         TEXT    NOT NULL,
  day          TEXT    NOT NULL,
  things       TEXT    NOT NULL,                        -- JSON, como planet_zones.things
  PRIMARY KEY (group_id, zone, day)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS homes (                      -- la casa: una por persona
  user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  house        TEXT    NOT NULL,                        -- 'casa-seta' o 'casa-seta:azul'
  pet          TEXT, magic TEXT,
  garden       TEXT    NOT NULL DEFAULT '[]',           -- JSON, como planet_zones.things: 24 como mucho
  rooms        TEXT    NOT NULL DEFAULT '[]',           -- JSON, de 1 a 3: [{"papel":"olas","suelo":"tablas","ventana":{…},"luz":1,"cosas":[…]}]
  floors       INTEGER NOT NULL DEFAULT 1 CHECK (floors BETWEEN 1 AND 3),   -- cuántas habitaciones tiene abiertas: solo sube
  works        INTEGER NOT NULL DEFAULT 0 CHECK (works IN (0, 1)),          -- «De obras», lo pone su dueño
  closed       INTEGER NOT NULL DEFAULT 0 CHECK (closed IN (0, 1)),         -- la ha cerrado el profe: solo él la abre
  rev          INTEGER NOT NULL DEFAULT 1,
  weeks        INTEGER NOT NULL DEFAULT 0, week TEXT,   -- semanas distintas en que ha jugado, y la última contada
  offer        TEXT, offer_week TEXT,                   -- JSON: las tres entre las que puede elegir, y la semana de la última (§2.5)
  opened_at    INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS home_copies (                -- cómo estaba la casa antes de su primer cambio de cada día. Las 5 últimas de cada persona
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day          TEXT    NOT NULL,
  garden       TEXT    NOT NULL, rooms TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS owned_decor (                -- «Las mías»
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item         TEXT    NOT NULL,                        -- 'd-dado' · 'm-zorro' · 'casa-iglu' · 'bote:azul' · 'magia:nieve' · 'i-sofa' · 'papel:olas' · 'suelo:arena'
  via          TEXT    NOT NULL,                        -- start · step · played · before · season · shop · chest · pick · teacher
  added_day    TEXT    NOT NULL,
  seen         INTEGER NOT NULL DEFAULT 0 CHECK (seen IN (0, 1)),
  PRIMARY KEY (user_id, item)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS home_notes (                 -- saludos recibidos. Sin guardar de quién. 14 días
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day          TEXT    NOT NULL,
  kind         TEXT    NOT NULL,                        -- 'flor' … Los de Lumi, igual que los demás
  PRIMARY KEY (user_id, day, kind)
) WITHOUT ROWID;
```

### 6.2 Rutas

Con sesión y sin invitados. Los permisos, siempre por `clanAccess.js`. Las piezas, siempre por su `id` del catálogo: lo que no exista o no sea suyo, `400`. **Nada de lo que manda el navegador se da por bueno**: antes de guardar pasa por `revisaTurno`, `revisaCosas` o `revisaCasa` (`shared/planeta/comprobar.js`), que miran tipos, límites, topes, lo ajeno, lo reciente y las copas. **Lo que ya estaba en esa tierra vale siempre**, aunque lo pusiera otra persona: si no, no se podría mover.

| Ruta | Qué |
|---|---|
| `GET /api/clan/:id/planet` | Todo para pintarlo: tierras, cielo, corazón de 5 en 5, tarjetas y **mi** voto, «Hoy decoran» y **mi** turno (`{ zone, put, mine }`). Con las 15 tierras llenas, 21,6 KB; **3,4 por la red** |
| `GET /api/clan/:id/planet/album` | El almacén de la clase: solo los nombres de las piezas |
| `PUT /api/clan/:id/planet/vote` | `{ card }` |
| `PUT /api/clan/:id/planet/zones/:zone` | `{ pon: [cosas nuevas o cambiadas], quita: [n] }`. Solo en su tierra, con el turno de hoy. Contesta `{ rev, things }`. Si alguien se ha adelantado y no cabe, usa `cerca()` y contesta dónde ha quedado. `403` en otra tierra o sin turno; `409` si la cosa ya no está |
| `POST /api/clan/:id/planet/turn` | `{ later: true }` |
| `GET /api/clan/:id/moon` · `POST /api/clan/:id/moon/:userId/greet` | Las casas · `{ kind }`. Si no se puede entregar, contesta lo mismo: no se sabe quién ha quitado a quién |
| `GET` · `PUT /api/home` | La mía, con el jardín y las habitaciones · `{ house, pet, magic, works, garden: { pon, quita }, rooms: [cambios] }`, solo lo que haya cambiado (`diferencia()`, en `cambios.js`): mover un mueble son 83 bytes, no la casa entera |
| `GET /api/clan/:id/moon/:userId/rooms` | Una casa por dentro, **al entrar y no antes**: 12,5 KB con tres habitaciones llenas; 1,2 por la red. Con las copas, `{ copa, dia }` y, si quien mira es de esa clase, `clase`. De obras, cerrada, sin estrenar, visitas apagadas o `hiddenFrom`: **la misma respuesta**, `{ works: true }` |
| `GET /api/home/things` · `POST /api/home/pick` · `POST /api/home/buy` | Lo que tengo y lo que falta · elegir una de tres · comprar, con `requestId` y `wallet.spendCoins` como las ayudas de crucigramas [código] |
| `GET /api/groups/:id/planet` · `PUT …/zones/:zone` · `PUT …/homes/:userId` | El del profe · poner, mover o quitar en una tierra, en un jardín o en una casa · `{ closed }` |
| `GET /api/groups/:id/homes?day=` · `POST …/homes/:userId/restore` | Las habitaciones que han cambiado hoy, para las fotos (las pinta el navegador) · `{ day }` |
| `POST /api/groups/:id/planet/turns` | `{ give }` · `{ skip }` · `{ paused }` · `{ visits }` |
| `POST …/choice` · `POST …/restore` | La carta elegida con la clase · `{ zone, day }`: solo esa tierra |

### 6.3 Avisos

- `clan_dot`, el que ya hay: si algo es nuevo, el punto. Nada más.
- `planet_zone { groupId, zone, things, rev }`: alguien ha cambiado una tierra. Lleva ya lo nuevo, así nadie tiene que volver a pedirla.
- `planet_live { groupId, heart, step }`: **solo a la cuenta del profe con la pizarra abierta**. Al alumno, no: en una clase pequeña diría quién está jugando.
- Al entrar, `ctx.registry.addMeNotice('planet', …)`: si ha crecido, si le toca y si hay cosas nuevas.

### 6.4 Topes

30 guardados por minuto y persona (la pantalla junta los cambios y manda como mucho uno cada dos segundos) · 24 KB por envío · 10 detalles al día y uno por casa (en memoria) · por tierra, 40 cosas, 6 iguales y 15 nuevas por turno · por jardín, 24 y 6 · 60 por habitación y 3 habitaciones · una mascota de visita por tierra · 7 copias por tierra y 5 por casa · una elección por semana. **No hay ningún campo de texto en todo el planeta.**

### 6.5 Cuentas y privacidad

- **Borrar la cuenta** borra la casa, sus copias, cosas, detalles, votos y turno (`ON DELETE CASCADE`, y `services/accountData.js` encuentra solo toda tabla con clave a `users` [código]). Lo que puso en el planeta se queda: no lleva su nombre.
- **«Descargar mis datos»**: `HIDDEN_COLUMNS.planet_turns = ['luck', 'round']`.
- **Al salir de una clase** (o si lo quitan), `left(groupId, userId)` borra su voto y su fila de turnos: su cuenta sigue, así que no se borran solos.
- Todo lo demás que hay suyo sale en la descarga.
- **La página de privacidad** añade dos líneas a lo que ya cambia el CLAN: «Los días que te toca, tu clase ve que decoras» y «Tu clase puede visitar tu casa del juego y ver las copas que pongas en ella. Puedes cerrarla».

**NUNCA sale por una ruta de alumno**

| | |
|---|---|
| Quién ha puesto, cambiado o traído cada cosa | Cuánta energía ha dado nadie, ni quién está en el paso de ahora |
| La fila, cuándo le tocará a otro o cuántas veces ha decorado | Qué tiene o qué le falta a otra persona, ni cuántas cosas |
| Qué ha votado nadie, ni cuántos votos lleva cada tarjeta | Quién no ha entrado, no ha pasado por la bienvenida o no tiene el visto bueno |
| Quién ha dejado un detalle, ni cuántos ha recibido nadie | El «nombre en clase» que pone el profe |
| Quién ha visitado una casa, ni cuántas veces | Por qué no se puede entrar en una casa |

El profe tampoco ve quién aporta, ni los votos, ni los saludos.

---

## 7. Qué va primero

| Fase | Qué | Por qué ahí |
|---|---|---|
| **1. La primera publicación** | El planeta que crece, votar, el almacén y las decoraciones · **las tierras libres, los candados y los turnos** · **el jardín y la casa por dentro**, con sus muebles de regalo, del planeta y de jugar, papeles, suelos, luces y hasta tres habitaciones · **las visitas**, los detalles y «De obras» · las copas del Trivial en casa · el panel del profe **con las fotos, deshacer y cerrar** · los botes de pintura, «¿Dónde está Lumi?», elegir una de tres y la pizarra | Es lo que se ha pedido. Las visitas no salen sin el panel del profe: van juntas o no van |
| **2. Unas semanas después** | «Montármela», la orquesta, las magias, el planeta vestido de temporada, la Copa Galaxia y la de Ajedrez en casa (cuando estén en el juego) y la **semilla** (abajo) | Dan gusto, pero nadie las echa de menos el primer mes. La primera magia sale hacia el paso 19 |
| **3** | Tienda (también sus 8 muebles), cofres y la de la semana | Hasta entonces se ganan jugando |
| **4** | Lo de después del 52, y pasar las de temporada a su camino | Nadie llega al 52 antes de finales de abril, ni jugando todos los días |

**La fase 1 se puede partir en dos si hace falta**: primero el planeta con las tierras libres y el jardín, y a los pocos días la casa por dentro con las visitas. Los datos son los mismos (`rooms` empieza vacío) y no hay que rehacer nada. Es mi recomendación: si algo va lento en los portátiles, se sabe antes de sumar la casa.
**Antes de construir las pantallas**, medir la muestra en un portátil de la clase (§12). Es la única duda que puede cambiar el plan.
**La semilla** (idea, sin decidir): en el jardín hay un brote que crece cada día que se juega y al cuarto se abre en una decoración que falta. Nunca se seca. Pide dos o tres dibujos y repasar la simulación de cosas ganadas.

Quién construye cada archivo está en `PARTES.md`.

---

## 8. Lo que pide a las demás partes

| A quién | Qué |
|---|---|
| CLAN | Las personas activas de §1.1 · el filtro de qué partida cuenta, también para las misiones · `classDays(groupId)` tiene que decir quién ha entrado hoy (`users.last_seen_at`) y cuántas personas jugaron cada día · si se llenan dos pasos de golpe, `grown(groupId, step)` se llama una vez por cada uno · la energía se guarda con decimales (o el coste del paso, redondeado hacia arriba): 1,5 × 5 da 7,5 · en pantalla, «mi casa» y «tierra», no «rincón», «casita» ni «zona» · la barra no va en directo para los alumnos; en la pizarra del profe, sí · cada paso trae algo a cada persona: una casa, una mascota, una decoración, una magia o un bote |
| Crucigramas | `finishTask` (`server/services/crosswords.js`) tiene que avisar al terminar: hoy los de deberes no darían energía, ni contarían aquí ni en las misiones [código] |
| Torneos | `cupsOf(userId)`: las copas y medallas de una persona, con `{ id, copa, dia, groupId }`, desde `tournament_players` y su gemela del ajedrez. Solo leer |
| Los tres juegos | Un hueco en la pantalla de resultados para la franja de §1.1 |
| `server/index.js` | `img/planeta/<versión>/` entre lo que se guarda para siempre, como ya se hace con `img/q` [código]. Si no, cada portátil volvería a preguntar por todos los dibujos en cada sesión |
| Privacidad y ayuda | Las dos líneas de §6.5 |

Los cambios escritos, con su sitio, están en `P/plan/PARA-CLAN.md`.

---

## 9. Pruebas exigidas

**Crecer**: los 52 en orden sin votos · con votos, todo llega y nada se repite · nadie vota, uno, empate · cambiar el voto en el último segundo · la carta del profe · dos pasos de golpe · dos que llenan a la vez · la red con dos que entran a la vez · la meta no sube si llega gente · una persona sola no llena nada · clase de 1 a 3 · alguien nuevo recibe lo de antes una sola vez · otro planeta en otro curso.
**Cosas**: `settle()` dos veces no da nada más · cada regla del catálogo con su dato de verdad, una por una · veterano: una ventana · cuenta de profe: todo abierto y nada guardado · **la trampa: plantarse en el primer peldaño de la Escalera seis veces, 14 retos de una jugada o repetir un crucigrama ya resuelto dan cero rayos y ninguna pieza** · cerrar los juegos uno a uno: ninguna pieza se queda sin camino · un planeta de preguntas sin pieza no rompe nada · entrar con el código de una clase avanzada sin visto bueno: solo lo del primer día · comprar dos veces con el mismo `requestId` · comprada y luego ganada · cofre sin nada que dar · una temporada que empieza y acaba.
**Turnos**: lo que ya comprueba `fila.mjs` (4, 8, 25 y 28 alumnos; nadie repite en la misma vuelta; nunca más de dos personas en la misma tierra) · falta, vuelve, «Ahora no» · cambio de vuelta a mitad de un día · los 10 minutos, también con alguien que entra desde casa dos horas antes · el día del estreno, sin turnos · más turnos que tierras · sin visto bueno · dar, saltar y parar · medianoche y cambio de hora.
**Tierras libres** (lo que ya comprueba `P/pruebas/n2-cierre/comprobar.mjs`, contra el servidor): dos que guardan a la vez en la misma tierra: valen los dos · guardar en una tierra que no es la suya · una pieza que no tiene o que no existe (`d-__proto__`) · `x` de texto, con decimales o fuera · talla 9 · color de 5.000 letras · la séptima igual, la 16.ª nueva y la 41.ª · quitar, encoger o pintar lo ajeno · **cambiar lo ajeno y quitarlo después: vuelve lo que había** · mover o tapar lo reciente · un envío de más de 24 KB.
**Casa por dentro**: todo lo anterior · la 61.ª cosa · `en` que no existe o da vueltas en círculo · una copa ajena, repetida o con fecha inventada · una habitación que aún no toca · papel que no tiene · su dueño y el profe a la vez: valen los dos · quitar el mueble que lleva cosas encima: no se pierden · visita con las visitas apagadas, de obras, cerrada, sin estrenar y con `hiddenFrom`: **la misma respuesta, letra por letra** · quien visita no puede guardar nada · la clase de una copa no sale para quien no es de ella.
**Casa y privacidad**: cerrar sin elegir · salir de la clase con la luna abierta en otro aparato · `hiddenFrom` · que ninguna respuesta de alumno lleve lo de §6.5 (mirando las claves del JSON) · borrar una cuenta no deja filas · descargar los datos · volver a la versión anterior y otra vez a la nueva.
**Pantalla**: 360, 390 y 1366×657 px · **colocar tres cosas, mover una y deshacer solo con el teclado, dentro y fuera** · **poner la primera cosa en cuatro clics como mucho** · en una tierra ajena no hay forma de coger nada, ni con teclado ni arrastrando · una tarjeta que se aprieta y resbala 20 px se coge igual · los dibujos de la primera vista no pasan de lo que dice §12 · con panel táctil, nada pide arrastrar ni mantener pulsado · lector · menos movimiento · `body` sin nombres con la pizarra encendida · una tableta vieja con el planeta entero y 30 casas.

---

## 10. Comprobado y supuesto

**Comprobado**, con las pruebas de `P/pruebas/sistema`:

| Qué | Con |
|---|---|
| Los dos JSON cuadran entre sí, con los dibujos, con los 26 planetas de verdad y con el motor y la casa de la muestra (topes, alturas, muebles). Todas las claves de `user_counters` que usa el catálogo existen en el código | `comprobar.mjs` |
| El SQL de §6.1, encima de las migraciones de verdad y del SQL del clan y de los emotes. Crearlo dos veces no hace nada; borrar una cuenta, una clase o un profe no deja filas; descargar los datos funciona con el programa de hoy | `datos.mjs` |
| Las 118 reglas del catálogo que se ganan jugando, muebles incluidos, contra su tabla de verdad: con uno menos no se gana, con el justo sí. Plantarse seis veces en el primer peldaño no da la escalera | `datos.mjs`, `cosas.mjs` |
| Lo que el servidor mira antes de guardar: 61 comprobaciones de tierras, turnos y casas, con datos rotos a propósito. Todas bien | `P/pruebas/n2-cierre/comprobar.mjs`, sobre `maqueta/planeta/comprobar.js` |
| La fila de los turnos, minuto a minuto; con 19 y 25 alumnos y alguien desde casa dos horas antes, salen 5 y 7 turnos, los del día | `fila.mjs` |
| La muestra, tocándola de verdad en Chromium y en el motor de Safari | `P/pruebas/n2-cierre`, `n2-a`, `n2-b`, `n2-c` |

**Medido**, con el ordenador cargado: el planeta con 15 tierras de 40 cosas, 21,6 KB (3,4 por la red) y menos de 1 ms · la luna de 30 casas con sus jardines llenos, 29,6 KB (3,7 por la red) · una casa llena, 12,5 KB (1,2 por la red) · mirar todo el catálogo de quien ya ha jugado 810 partidas y 300 crucigramas, medio milisegundo. Esa persona estrena con 119 cosas.
**Simulado**: el ritmo, los turnos, las votaciones, las misiones, la primera clase, las temporadas, los muebles y el curso de una persona.
**Supuesto**: cuántas partidas se acaban por sesión (2 a 4), cuánta gente falta (7 %), a qué juegan y que una de cada diez personas con turno no lo use. **Nada se ha probado con niños, ni en un portátil de la clase, ni en un iPhone de verdad, ni se han escuchado los sonidos.** Las metas de los 28 muebles de jugar están puestas a ojo: se miran al mes. Lo primero que hay que mirar cuando se use: partidas por sesión y pasos por semana.

---

## 11. Descartado

| Se pensó | Por qué no |
|---|---|
| Energía por día y racha | Juegan uno o dos días por semana. Por semanas se llega a 44 pasos; por días, a 21 [simulado] |
| Un turno al día, o tres | Con 28 alumnos y un día de clase serían 28 o 10 semanas de espera |
| Sitios fijos con un «+» | Fue la primera versión. Con la tierra llena no se veía dónde poner nada, y el dueño ha pedido más libertad. Que algo quede tapado o feo se resuelve con «Lo puesto», las fotos del profe y poder deshacer |
| Colisiones o cuadrícula dentro de casa | El dueño la quiere libre del todo |
| Limitar los cuadros de la pared para que no se escriba | Quita libertad a todos por lo que hará alguno. Lo ve el profe y cierra esa casa |
| Elegir quién entra en mi casa | Se dejaría fuera a alguien a propósito. O todos, o nadie |
| Quitar cosas en las tierras de todos | Una persona podría vaciar el trabajo de otra. Cada cual quita solo lo que ha puesto hoy; lo demás, el profe |
| «Me gusta», visitas contadas, la casa más bonita | Convierte el regalo en un concurso |
| Decir quién trajo cada cosa a la clase | Se vería quién no ha traído ninguna |
| Monedas y cofres por crecer | Descuadra la economía y premia estar en varias clases |
| Letras y números sueltos | Se puede escribir con ellos |
| Que el edificio crezca por jugar a su juego | Las tierras sin juego se quedarían atrás |
| Un planeta por persona | Se pidió uno de la clase, y la casa ya es de cada cual |

---

## 12. Las pantallas y el motor

**Cada pantalla, a tamaño completo y con su dirección.** Entrar en el clan es entrar en el planeta: no va en una caja junto al chat, porque ahí mediría 270 px de los 1366. Donde haga falta uno pequeño (el portal, la ficha del clan), va una **miniatura quieta** (`p.foto(lado)`), que casi no gasta.

| Dirección | Qué |
|---|---|
| `#/clan` | El planeta, entero o de cerca |
| `#/clan/decorar` | La tierra del turno. Sin turno, el planeta de cerca con todo bloqueado |
| `#/clan/luna` | La luna de las casas y las visitas |
| `#/clan/jardin` | Decorar el jardín |
| `#/clan/casa` · `#/clan/casa/<miembro>` | Mi casa por dentro · la de otra persona, de visita |
| `#/clan/cosas` | Mi colección |
| La pestaña «Clan» del profe, «Ver el planeta» | El profe, y desde ahí la pizarra, sin nombres ni caras |

**El panel del alumno** tiene **una sola cosa grande**, que cambia según el día: «¡Hoy decoras tú!», con su tierra viva y «Decorar», o, sin turno, «Mi casa» con la foto de verdad de su habitación. Debajo, en pequeño: la otra, «Jugar» con sus rayos de la semana, la luna, «Mi colección» y la misión. El corazón, con su barra y lo que viene. Acercar, la hora, el sonido y el chat son botones redondos sobre el planeta. Los mandos de «Para probar la muestra» no van en el juego, salvo «Todo el curso», si el dueño quiere.

**El motor** es el de la muestra (`P/maqueta/planeta`), con otro prefijo en las clases (`gp-`): `pl-` ya lo usa la vista de los planetas de preguntas [código]. Su CSS, `clan-planeta.css`.

| Regla | Valor |
|---|---|
| Los dibujos de la primera vista, en 1366×657 | 700 KB como mucho hasta el paso 26 y 900 con los 52, con su prueba. Medido en la muestra con 12 tierras: 149 archivos, 1,1 MB de dibujos y letras y 0,9 MB de código sin comprimir (unos 280 KB comprimido). De ahí, la foto de «Mi casa» cuesta 300 KB de muebles y un tercio del código: **en el juego se pide después**, con el planeta ya a la vista, y los dibujos pequeños (`-m`) se juntan en uno o dos pliegos por tanda, para bajar a unos 40 archivos. Así queda cerca de 1 MB la primera vez y casi nada las siguientes, porque los dibujos se guardan para siempre. Con 19 portátiles a la vez son unos 20 MB en total. Entero usa los dibujos pequeños (`-m`, 112 px) y pinta 3 decoraciones por tierra como mucho. El programa y los estilos, unos 150 KB comprimidos |
| Girando en el portátil de clase | 20 imágenes por segundo como poco, **medido en un portátil de verdad antes de construir las pantallas**. El motor mide los dos primeros segundos y, si no llega, apaga por orden sombras, bichos y nubes |
| Llevando una cosa con 40 puestas | Menos de 8 ms de trabajo por fotograma: la lámina se queda quieta y lo que se lleva va en un lienzo aparte. Medido aquí, con el ordenador cargado y sin tarjeta gráfica: 2,1 ms dentro de casa y de 6,6 a 15 fuera; falta verlo en un portátil de la clase |
| Una casa ajena | 100 a 310 KB la primera vez, según lo que tenga. El código y los dibujos de la casa se piden al entrar, nunca con el planeta |
| Sin tocar nada | Baja a la mitad, y se para si no se ve |
| El día del planeta | Tiene el suyo, sin mirar el reloj: mañana, tarde y noche en unos 10 minutos, a saltos. Si mirara la hora, en clase siempre sería mediodía. Después de una fiesta, atardecer |
| Lo que se toca responde | El dragón echa humo, la ballena suelta un chorro, el cohete tiembla, el platillo da una vuelta, el cometa pide un deseo |
| Si un dibujo no llega | Sale un repuesto hecho con código; en las caras, la inicial. Nunca el icono roto |
| En pantalla | «El planeta de la clase», para no confundirlo con los planetas de preguntas. Lo que traen los pasos, «Regalo del corazón» |

---

## Anexo A. Los 52 pasos

El plan de Lumi: lo que sale si nadie vota. La energía es del número de paso, salga lo que salga; los regalos van con lo que sale. Al empezar: la pradera, la luna y seis cosas en el almacén.

<!-- pasos -->
| Paso | | Aparece | Energía por persona | Para cada persona | Para el almacén de la clase |
|---|---|---|---|---|---|
| 1 | Tierra | El bosque encantado | 1,5 | La casa del árbol | La hoguera |
| 2 | Crece | La base | 3 | El columpio | El columpio |
| 3 | Tierra | La playa | 4 | La casa de la playa | El ancla |
| 4 | Cielo | La isla flotante | 4,5 | Pintura verde | El girasol |
| 5 | Tierra | La montaña nevada | 5 | El iglú | El muñeco de nieve |
| 6 | Tierra | Las colinas de los libros | 5 | La casa libro | El lápiz y el tintero |
| 7 | Crece | Las casas del árbol | 5,5 | El árbol con puerta | El árbol con puerta |
| 8 | Tierra | El jardín real | 6 | La torre | El caballo de ajedrez |
| 9 | Tierra | La feria | 6 | La caravana | El caballito |
| 10 | Cielo | El cometa | 6,5 | Pintura azul | La estrella de los récords |
| 11 | Crece | El observatorio | 7 | La bola de nieve | La bola de nieve |
| 12 | Tierra | El desierto | 7 | El marcianito | La pirámide |
| 13 | Crece | La biblioteca | 7,5 | La casa calabaza | El espantapájaros |
| 14 | Tierra | El volcán | 7,5 | El triceratops | La antorcha |
| 15 | Crece | El faro | 8 | El cartel de madera | El cartel de madera |
| 16 | Cielo | La estación espacial | 8 | Pintura roja | La escalera de la estrella |
| 17 | Crece | El fuerte | 8,5 | La fuente | La fuente |
| 18 | Tierra | El fondo del mar | 8,5 | La casa barco | La fuente de la ballena |
| 19 | Enorme | La torre de control | 9 | Magia: semillas al viento | Las banderas |
| 20 | Crece | La noria | 9 | La cama elástica | La cama elástica |
| 21 | Tierra | La selva | 9 | El invernadero | El elefante de hojas |
| 22 | Crece | La cría de dragón | 9,5 | La casita de pájaros | La casita de pájaros |
| 23 | Cielo | La luna de hielo | 9,5 | Pintura celeste | El perro robot |
| 24 | Crece | La lanzadera | 10 | El farol de piedra | El farol de piedra |
| 25 | Tierra | El país de los dulces | 10 | La casa magdalena | La hora del té |
| 26 | Enorme | El gran árbol | 10 | Magia: luciérnagas | El osito |
| 27 | Crece | La cúpula | 10 | El estanque | El estanque |
| 28 | Tierra | Las nubes | 10,5 | La casa de las nubes | El globo de rayas |
| 29 | Enorme | El gran observatorio | 10,5 | Magia: copos de nieve | El sistema solar |
| 30 | Cielo | El platillo volante | 10,5 | Pintura morada | El caldero |
| 31 | Crece | El templo | 11 | El puente | El puente |
| 32 | Tierra | Las cuevas de cristal | 11 | La casa de cristales | El reloj de arena |
| 33 | Enorme | La torre de libros | 11 | Magia: hojas al viento | El reloj de cuco |
| 34 | Crece | La casa de jengibre | 11 | El cerezo | El cerezo |
| 35 | Tierra | La ciudad del futuro | 11,5 | El hámster | El robot |
| 36 | Enorme | El gran faro | 11,5 | Magia: gaviotas | El cofre del loro |
| 37 | Cielo | La ballena de las estrellas | 11,5 | Pintura rosa | El piano |
| 38 | Crece | La casa del arcoíris | 11,5 | El molinillo | El molinillo |
| 39 | Enorme | El castillo de ajedrez | 12 | Magia: lluvia de pétalos | El trono |
| 40 | Crece | El arco de cristal | 12 | Las setas de luz | Las setas de luz |
| 41 | Enorme | La gran noria | 12 | Magia: confeti | El guiñol |
| 42 | Crece | La casa robot | 12 | Las luces | Las luces |
| 43 | Enorme | El dragón | 12 | Magia: chispas | El dinosaurio |
| 44 | Cielo | El planeta vecino | 12,5 | Pintura amarilla | El globo terráqueo |
| 45 | Enorme | El puerto espacial | 12,5 | Magia: arena que brilla | El dado gigante |
| 46 | Enorme | El templo dorado | 12,5 | Magia: mariposas | El baúl de viaje |
| 47 | Enorme | La ciudad submarina | 12,5 | Magia: burbujas | La brújula |
| 48 | Enorme | El castillo de caramelo | 13 | Magia: azúcar de colores | La casita de jengibre |
| 49 | Enorme | El palacio de las nubes | 13 | Magia: estrellitas | El caballo alado |
| 50 | Enorme | El palacio de cristal | 13 | Magia: destellos | La bombilla de las ideas |
| 51 | Enorme | La torre del futuro | 13 | Magia: luces voladoras | El aerogenerador |
| 52 | Cielo | El anillo dorado | 13 | Pintura arcoíris | La copa |
<!-- fin pasos -->

## Anexo B. El catálogo

Entre paréntesis, lo que hay que hacer. Todo, con su rareza y su dato exacto, en `catalogo.json`. Las 137, dibujadas y con su texto: `P/pruebas/sistema/catalogo-1.jpg`, `-2` y `-3`.

<!-- catalogo -->
| Familia | Cosas |
|---|---|
| **Desde el primer día** | El buzón · Los tulipanes · El farol · La valla con rosas · casas: La casa de piedra · La casa seta · La cápsula · La casa caracol · La casa de la colina · mascotas: El gatito astronauta · El perrito · El conejo |
| **Regalos del planeta** | Anexo A. Casas y mascotas incluidas |
| **De los planetas de preguntas** (preguntas contestadas; las falladas cuentan la mitad) | Númerix: el ábaco (20) · Letralia: el rincón de leer (20) · Vivaria: el girasol (20) · Curiosix: la bombilla de las ideas (20) · Fauna: el elefante de hojas (40) · Cosmos: el sistema solar (40) · Vital: el esqueleto bailarín (40) · Iberia: el molino (40) · Planet English: la hora del té (40) · Olimpia: el balón campeón (40) · Atlas: el globo de la vuelta al mundo (40) · Armonía: el piano (40) · Poligonia: la torre de figuras (40) · Cronos: la pirámide (40) · Verde: el aerogenerador (40) · Ingenio: el robot (40) · Banderas: las banderas (40) · Brújula: el globo terráqueo (40) · Brújula: la brújula (100) · Tictac: el reloj de cuco (40) · Hucha: la hucha (40) · Rex: el dinosaurio (50) · Mito: el caballo alado (50) · Abisal: la fuente de la ballena (50) · Enigma: el arco de puzle (50) · Sabor: la cesta de fruta (50) · Récord: la estrella de los récords (50) |
| **De los crucigramas** (cuántos hay que terminar, de los que sean) | El banco del barrio (2) · La hoguera (4) · El caballito (6) · El cofre del loro (8) · La mecedora (10) · La piscina (12) · El guiñol (14) · La lupa (16) · El ancla (18) · El arco de rosas (20) · El osito (22) · El perro robot (24) · El trono (26) · La casita de jengibre (28) · El muñeco de nieve (30) · El depósito del oeste (32) · El baúl de viaje (34) · El globo de rayas (36) · El caldero (38) · El espantapájaros de la granja (40) |
| **De cada juego y de ser constante** | La torre de cartas (termina 3 partidas de La Última Carta) · El caballo de ajedrez (termina 3 partidas de ajedrez o resuelve 10 retos) · El lápiz y el tintero (termina un crucigrama, el que quieras) · El dado gigante (termina 2 partidas de El Gran Viaje) · La copa (termina 2 torneos) · La escalera de la estrella (juega 4 veces a la Escalera estelar y contesta 5 preguntas o más cada vez) · El reloj de arena (juega 5 partidas de Contrarreloj o Supervivencia) · La mochila (termina 3 deberes de tu profe. Si no pone, haz 6 repasos) · La antorcha (juega en 8 semanas distintas) · La columna de laurel (consigue 12 logros) |
| **Mascotas** | El loro (termina 20 crucigramas, de los que quieras) · El zorro dormilón (haz el reto del día 5 veces) · El erizo (repasa hasta que te salgan 8 preguntas que habías fallado) · La rana con corona (haz 3 lecciones de ajedrez) · El pingüino (juega 8 partidas en línea, de cartas o de ajedrez. También vale con 50 de lo que sea) · La nubecita (completa 4 veces todas las misiones del día) · La tortuga jardín (juega en 5 semanas distintas) · El koala (consigue 45 estrellas en la Campaña) · El unicornio (llega al nivel 25) · La ballena de las estrellas (juega en 20 semanas distintas) |
| **Misiones del clan** (solo para las tierras) | Triatlón de juegos: el tobogán · La vuelta a la galaxia: el telescopio · Repaso en equipo: el pozo de los deseos · Cabeza y cartas: el carrito de helados · Un poco de todo: la mesa de pícnic (cuando exista esa misión) · Letras y torres: el cenador (cuando exista esa misión) · Subir juntos: el árbol corazón (cuando exista esa misión) · De viaje: la hamaca (cuando exista esa misión) |
| **Tienda y cofres** | La maceta de lavanda (150 monedas) · Los pensamientos (120 monedas) · La carretilla de flores (200 monedas) · El espantapájaros (250 monedas) · El huerto (350 monedas) |
| **Temporadas** | Carnaval: la máscara, el tambor, el carro de globos, el cañón de confeti · Primavera y Día del Libro: el nido, la cometa mariposa, el carro de tulipanes, el libro y la rosa · Fin de curso: la sandía, el helado, la sombrilla, el castillo de arena · Halloween: la calabaza, el fantasmita · Navidad: el trineo, el abeto |
| **Muebles**, 64 | Desde el primer día: la cama, la mesa redonda, la silla, el armario, la planta, la cama de la mascota, los cojines, la lámpara, la lámpara del techo, el cuadro de la montaña, la ventana de las cortinas, la alfombra del arcoíris. Regalos del planeta: la butaca verde, la lámpara seta, el columpio huevo, la chimenea, la librería, la cama castillo, el carrito de palomitas, el cactus, la tienda de rayas, el tarro de caramelos, el móvil de planetas, la lámpara de cristal, el cuadro del cohete, la bañera, la litera, el sofá. Jugando: la balda de los libros (contesta 30 preguntas del Planeta Letralia. Las que aciertas cuentan más), la cocina (contesta 20 preguntas del Planeta Sabor. Las que aciertas cuentan más), el acuario (contesta 30 preguntas del Planeta Abisal. Las que aciertas cuentan más), la máquina de juegos (juega 5 partidas de Contrarreloj o Supervivencia), el telescopio (contesta 20 preguntas del Planeta Cosmos. Las que aciertas cuentan más), la ventana redonda (haz el reto del día 6 veces), el planeta con anillo (contesta 60 preguntas del Planeta Cosmos. Las que aciertas cuentan más), el escritorio (termina 2 crucigramas, de los que quieras), la tetera (contesta 20 preguntas del Planet English. Las que aciertas cuentan más), el reloj de cuco (contesta 20 preguntas del Planeta Tictac. Las que aciertas cuentan más), la tarta (contesta 60 preguntas del Planeta Sabor. Las que aciertas cuentan más), el laboratorio (contesta 30 preguntas del Planeta Ingenio. Las que aciertas cuentan más), el caballete (juega en 8 semanas distintas), la radio (termina 4 deberes de tu profe. Si no pone, haz 8 repasos), la cama cohete (juega 5 veces a la Escalera estelar), el tobogán de bolas (juega 6 partidas en línea, de cartas o de ajedrez), la batería (contesta 50 preguntas del Planeta Armonía. Las que aciertas cuentan más), el baúl de los juguetes (termina 5 partidas de La Última Carta), el caballito balancín (termina 5 partidas de ajedrez o resuelve 20 retos), las piezas de madera (contesta 20 preguntas del Planeta Poligonia. Las que aciertas cuentan más), la mesa del tren (termina 4 partidas de El Gran Viaje), la cama barco (termina 6 crucigramas, de los que quieras), la balda de las copas (termina un torneo), la guitarra (contesta 20 preguntas del Planeta Armonía. Las que aciertas cuentan más), el gramófono (contesta 90 preguntas del Planeta Armonía. Las que aciertas cuentan más), el oso grande (haz 4 repasos), la balda de las plantas (contesta 30 preguntas del Planeta Vivaria. Las que aciertas cuentan más), las bombillas (juega en 4 semanas distintas). En la tienda: el puf, los libros y el cacao, los banderines, los farolillos, el espejo sol, la cesta de lanas, el tocador, la alfombra de estrellas |
| **También valen dentro de casa** | undefined decoraciones, las que no son solo de la clase |
| **Papeles y suelos** | 35 papeles y 31 suelos, todos dibujados por código |
| **Se pintan** | El buzón · Los tulipanes · El tobogán · El puente · El dado gigante · La sombrilla · El cerezo · La hucha · El dinosaurio · El robot · El perro robot · La mochila · La casa de piedra · La casa seta · La casa de las nubes · El perrito · El pingüino · El triceratops · La rana con corona |
<!-- fin catalogo -->
