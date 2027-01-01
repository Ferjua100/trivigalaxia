# El planeta del clan (26-dic-2026)

## Lo que ha pedido el dueño (un maestro), con sus palabras
Vio la primera lámina de la sede (una islita verde con 10 niveles) y dijo: **«pero que el planeta se vea mejor y se pueda ir ampliando mucho, consiguiendo decoraciones y sea chulísimo»**.
Preguntado después, decidió:
- **Quién decora:** «Rincón propio y zona común»: cada alumno tiene su casita con jardín y la decora con lo que consigue; las zonas comunes las decora cada día una persona distinta de la clase, por turnos. El profe puede mover o quitar cualquier cosa. Todas las decoraciones están ya hechas: nadie sube ni escribe nada.
- **Dibujos:** con Higgsfield, hasta 20 créditos. Gastados 16,5. **Solo los pide la sesión principal**: si falta algo, apúntalo; no uses Higgsfield.
- De antes (S/clan/ENCARGO.md): el clan es la clase; estilo de los emotes aprobado; chat con horario del profe; escudo y nombre, misiones de clan y nivel de la sede. Este planeta SUSTITUYE a la sede de 10 niveles de S/clan/plan/CLAN.md §3; lo demás del clan sigue (S/clan/proyecto/docs/CLAN.md cuando exista; lo está cerrando otro agente).
Nada está construido: ahora se diseña y se hace una muestra que el dueño pueda girar con el dedo. Construirlo y publicarlo necesita su permiso.

## La idea (punto de partida; mejórala)
**Cada clase tiene un planeta vivo.** Cada partida que termina cualquiera, de cualquier juego, da energía a su **corazón** (está dibujado en el centro). Cuando se llena, el planeta crece: se abre una zona, mejora un edificio o aparece algo en el cielo. Es redondo de verdad: se gira con el dedo, se ve de cerca (una zona) o entero desde el espacio, y crece a la vista: empieza siendo una bolita con una cápsula.
**15 zonas × 3 etapas = 45 pasos**, y varios más en el cielo (isla flotante, estación, anillo, ballena espacial, cometa…). Después no se acaba: decoraciones, temporadas.

| id | Zona | Edificio y sus tres etapas | Juego al que lleva (si lleva a alguno) |
|---|---|---|---|
| pradera | La pradera | cápsula y tienda → base → torre de control | |
| bosque | El bosque encantado | la casa del árbol | |
| playa | La playa | cabaña → faro → gran faro | |
| nieve | La montaña nevada | iglú → observatorio → gran observatorio | Trivial |
| otono | Las colinas de los libros | puesto de libros → biblioteca → torre de libros | Crucigramas |
| jardin | El jardín real | carpa → fuerte → castillo de piezas de ajedrez | Clásicos |
| desierto | El desierto | cohetito → lanzadera → puerto espacial | Online, El Gran Viaje |
| feria | La feria | tiovivo → noria → gran noria | |
| volcan | El volcán | huevo de dragón → cría → dragón | |
| cristal | Las cuevas de cristal | gruta → arco → palacio | |
| jungla | La selva | ruinas → templo → templo dorado | |
| nubes | Las nubes | casita → casa del arcoíris → palacio | |
| mar | El fondo del mar | submarino → cúpula → ciudad submarina | |
| dulces | El país de los dulces | carrito → casa de jengibre → castillo | |
| futuro | La ciudad del futuro | taller → casa robot → torre | |

**La luna de las casitas** gira alrededor: cada alumno de la clase tiene allí su casa y su jardín. La luna es tan grande como haga falta para la clase.

## Los dibujos (P/piezas/*.webp, con transparencia; tamaños en P/piezas.json; originales en P/sprites/*.png)
- `t-<zona>` + `t-luna`, `t-barrio` (suelo de la luna de las casitas): tiras de 1952 × 505. **Todas tienen la misma geometría**: borde delantero del suelo en y=360 (ahí empieza la tierra) y roca hasta y=505. La hierba donde se apoyan las cosas va de y≈290 a y≈355: lo del fondo, más arriba; lo de delante, más abajo; nada por debajo de 360.
- `ed-<zona>-1|2|3`: edificios. `casa-*`: 17 casas (tejado, seta, iglu, capsula, arbol, playa, torre, caracol, calabaza, libro, invernadero, barco, roca, magdalena, nube, colina, caravana). `d-*`: 104 decoraciones. `m-*`: 16 mascotas. `s-*`: 9 cosas del cielo. `nucleo`: el corazón (no está perfectamente centrado: recórtalo en círculo).
- No uses `x-*` (descartadas: una casa se parecía a un personaje conocido).
- P/gen/v1…v5.jpg y P/capturas/q-*.png: vista general. P/maqueta/prueba2.html: prueba que ya funciona (canvas): la tira se curva dibujándola en rebanadas finas giradas, con los bordes fundidos con la zona vecina; edificios de pie sobre el borde. Servidor de muestra: `node P/servir.mjs <puerto>` (sirve P/).

## Normas de diseño
- Primaria, 6-12 años. Que uno de 6 lo entienda sin leer. Español de España.
- **Nunca se ve quién aporta más o menos**, ni cuántas decoraciones tiene cada uno, ni visitas contadas. Nadie se queda con la casa vacía ni «abandonada», aunque no juegue. Nada caduca, nada se rompe, nada baja.
- **Que nadie pueda hacer daño con las decoraciones**: sitios fijos (no libres), sin letras ni números sueltos, nada se borra (vuelve al almacén), y el profe puede volver a como estaba ayer con un toque.
- Ganar cosas por jugar, probar, repasar, ayudar y ser constante; no solo por ganar ni por ser rápido. Sin dinero de verdad y sin prisas.
- La cuenta de profe lo tiene todo abierto para enseñarlo.
- Tableta vieja y móvil barato: tiene que ir fino. «Menos movimiento», teclado, lectores de pantalla y botones de 44 px.
- No imitar juegos ni personajes conocidos.

## Lo que ya se le ha enseñado y contado al dueño (26-dic, 14:3x UTC; preguntó «¿Cómo irá lo de las decoraciones?»)
Ejemplo de cuatro pasos: P/capturas/ejemplo-decorar.png (página en P/maqueta/decorar/). La muestra final tiene que parecerse a eso y mejorarlo:
1. **Tocar un hueco** («+» bien visible) en la zona que toca hoy. 2. **Elegir** en un panel de abajo, con dos pestañas, «De la clase» y «Las mías»; debajo de cada cosa pone de qué juego sale, y las que faltan se ven en gris. 3. **Queda puesta** y la ve toda la clase. Sin botón de «me gusta» ni cuentas. 4. **La casita** en la luna, con jardín y mascota.
- Cada juego da las suyas: torre de cartas (La Última Carta), caballo (Ajedrez), lápiz y tintero (Crucigramas), dado (El Gran Viaje), copa (Torneo), escalera con estrella (Escalera estelar), mochila (Deberes), globo terráqueo (Planeta Brújula), y así con cada planeta y cada mundo de crucigramas.
- No se gastan ni se pierden: al quitarlas vuelven al almacén.
- El profe lo tiene todo, mueve, quita y vuelve a como estaba ayer.
- Turnos: se le ha dicho que en las primeras simulaciones, con 28 alumnos, una persona al día son unos 24 días de espera y tres a la vez (cada una en una zona) unos 8. Se le pregunta cuál prefiere; mira S/portal/NOTAS.md por si ya ha contestado.

## DECIDIDO POR EL DUEÑO (26-dic, 14:3x UTC): «Tres al día» — manda sobre lo anterior
- En las clases grandes decoran **tres alumnos distintos cada día, cada uno en una zona distinta**; en las pequeñas, **uno**. El límite entre grande y pequeña lo fija la simulación (que nadie espere más de una semana, más o menos) y se escribe como regla sencilla; el profe no tiene que configurar nada.
- Si a quien le toca no entra, su turno pasa a otro sin avisar a nadie, y no pierde su sitio en la fila.
- Con menos zonas abiertas que turnos (los primeros días), solo tantos turnos como zonas haya.

## USO REAL (26-dic, 14:4x UTC)
El dueño: jugarán en clase **1 o 2 días por semana**. Lee S/planeta/plan/AVISO-USO-REAL.md: afecta a misiones, energía, turnos y a todo lo que vaya «por día».

- Turnos (26-dic, la última palabra del dueño): «Ajustar los turnos» → los que hagan falta para que todos decoren en unas cuatro semanas. Ver plan/AVISO-USO-REAL.md.


## Dónde se juega (26-dic, 16:2x UTC, el dueño): «jugaremos en ORDENADORES»
Los alumnos juegan en ordenadores del aula: ratón, teclado y pantalla ancha (1366×768 lo más probable). Mirarlo PRIMERO ahí, y después en móvil y tableta. El dueño lo suele ver en su iPhone: las muestras, en los dos.
Confirmado (16:26 UTC): PORTÁTILES SIN RATÓN, con panel táctil. Nada que obligue a arrastrar o a mantener pulsado: siempre hay clic o teclado (en el planeta: girar con botones, con dos dedos o con las flechas, además de arrastrar).

## Aviso (26-dic, 20:1x UTC): los días de entrar ya no son «seguidos»
El dueño ha pedido que el premio diario «cuente los días que entran». Desde la próxima publicación `users.best_login_streak` guarda los DÍAS DISTINTOS que ha entrado (no una racha). La decoración que decía «Juega en 8 semanas distintas, o entra 7 días seguidos» (catalogo.json, tipo «racha», meta 7) debe quedar solo con las semanas, o con un número de días equivalente (unos 12). Nada del planeta debe pedir días seguidos.

## LA CLASE DEL DUEÑO (26-dic)
19 alumnos de 3.º de Primaria (8-9 años), en portátiles sin ratón. Lo primero que tiene que salir bien es eso: 3.º, 19 personas, 1366×657.

## MANDA SOBRE TODO LO ANTERIOR (27-dic, 00:2x UTC): el dueño, tras ver la muestra: «y el planeta de los clanes que sea más intuitivo donde puedes colocar las cosas y que si no estás en la zona que te toca decorar tengas las decoraciones bloqueadas. Hazlo todo mucho más atractivo y deja más libertad para la decoración. Además quiero que cada jugador pueda decorar su casa por dentro y el resto las pueda visitar. Llévalo todo a un segundo nivel.»
Qué significa:
1. **Que se vea sin pensar dónde se puede poner** cada cosa.
2. **Bloqueadas fuera de tu tierra:** si la tierra que se está mirando no es la que te toca, las decoraciones salen con candado y no se pueden poner; se dice cuál es la tuya y un botón lleva allí. Si hoy no te toca ninguna, bloqueadas en todo el planeta (y la casita, siempre abierta).
3. **Mucha más libertad:** ya no valen los 3-8 sitios fijos ni «Colocar las cosas donde se quiera» como descartado (§11). Colocar libremente por el suelo, delante o detrás, mover, girar, tamaño, color, muchas más cosas a la vez. Lo que protegían los sitios fijos (que no se tape todo, que no se formen dibujos feos o insultos, que no se vacíe lo de otros) se resuelve con diseño y con los mandos del profe, no quitando libertad.
4. **La casa por dentro:** cada persona decora el interior de su casa y el resto de la clase lo visita.
5. **Todo mucho más atractivo:** un salto que se note, no retoques.
Siguen valiendo: nada de texto libre ni subir dibujos; nadie ve quién tiene más o menos; sin ratón (nada que OBLIGUE a arrastrar: clic y clic, y teclado); 19 alumnos de 3.º, 1366×657; pocas reglas y sencillas; el profe ve y puede deshacer.
DIBUJOS NUEVOS: 64 muebles y objetos de interior (P/gen/int-a..d.png, piezas `i-*`). Con ellos se agotan casi del todo los 20 créditos que dio: no se generan más sin preguntarle. Papeles, suelos, ventanas de más, luces y efectos, por código.

## LA CASA POR DENTRO ES LIBRE (27-dic, 00:3x UTC) — palabras del dueño: «la decoración por dentro será libre y podrán situar el mueble donde quieran»
- Dentro de casa NO hay sitios, ni huecos marcados, ni cuadrícula, ni separación mínima, ni «aquí no cabe» porque haya otra cosa: se pone donde se hace clic, exactamente ahí. Se puede tapar, juntar y montar unas cosas sobre otras.
- Lo único: lo de suelo se apoya en el suelo (en cualquier punto, cerca o lejos), lo de pared va en cualquier punto de la pared, lo de techo cuelga de cualquier punto del techo, y lo pequeño también se puede poner encima de los muebles. Nada flota sin querer. La ayuda (imán, colocarse encima de la mesa) es suave y nunca aparta la cosa de donde se ha querido.
- Mover, girar, tamaño, color, delante y detrás, repetir y deshacer, siempre. El tope de cosas, alto, y solo por fluidez.
- Es SU casa: no se protege de sí misma. Si algo queda feo o se amontona, es cosa suya; hay «Deshacer», «Guardar todo y empezar» y estancias montadas. Que no se pueda quedar atrapado: siempre se puede seleccionar lo que ha quedado tapado (lista de lo puesto).
- Las zonas comunes del planeta sí llevan su poca protección, porque son de todos.

## CÓMO SE CONSIGUEN LOS MUEBLES (27-dic, contado al dueño cuando preguntó «¿Cómo conseguirán los muebles?»). Seguirlo; los números exactos, con la simulación
Cuatro caminos, con las reglas de PLANETA.md §2 (nada pide ganar, ser rápido, venir días seguidos ni dinero de verdad; lo ya jugado cuenta; si el profe cierra un juego, lo suyo se consigue jugando a otra cosa):
1. DE REGALO al estrenar la casa, unos 12: cama (a elegir), mesa, silla, lámpara, alfombra, ventana, armario, un cuadro… más papeles y suelos. Nadie empieza con la casa vacía.
2. CUANDO CRECE EL PLANETA, unos 16: igual para toda la clase, haya jugado mucho o poco. Es de donde sale lo básico (sofá, librería, chimenea, bañera…).
3. JUGANDO, unos 28: cada juego y cada planeta da lo que le pega: telescopio y Saturno con Cosmos; acuario con Abisal; guitarra, batería y gramófono con Armonía; librería o balda con Letralia; cocina y tarta con Sabor; reloj de cuco con Tictac; tren y recreativa con otros modos; balda de copas con torneos terminados (se quede en el puesto que se quede); cama barco con los crucigramas; mesa de laboratorio con Probeta (mientras no salga, con Ingenio). Se ve qué falta, con su barra y un botón para ir a jugar.
4. EN LA TIENDA, unos 8, con monedas del juego.
Lo ganado es para siempre, no se gasta al ponerlo y vale repetirlo dentro de casa (libre: sin el tope de dos iguales, salvo el general por fluidez). Solo lo ve quien lo tiene: nadie sabe cuánto le falta a los demás.

## LAS COPAS, EN CASA (27-dic, el dueño): «las copas que consiga cada alumno también las podrán colocar en la casa y al interactuar con ella saldrá la fecha cuando lo ha conseguido»
- Cada copa y medalla de verdad que tenga en su vitrina (las tres copas del torneo del Trivial, la Copa Galaxia, la Copa de Ajedrez y las medallas de plata y bronce) es una cosa que se puede poner en casa, donde quiera: en una balda, en una mesa, en el suelo. Con su dibujo de verdad (los de la vitrina), no el genérico. Si gana la misma dos veces, son dos copas, cada una con su fecha.
- AL TOCARLA brilla, suena y sale una tarjetita: la copa en grande, su nombre, LA FECHA en que la ganó escrita en claro («Ganada el 21 de enero de 2027») y con qué clase. También cuando la toca quien visita.
- La fecha y la clase salen siempre de la vitrina (server), nunca de lo que mande el navegador. La vitrina del perfil sigue igual: ponerla en casa no la quita de allí.
- La pestaña «Mis copas» sale solo si tiene alguna; si no, no se enseña vacía ni se dice nada. La balda con copas genérica (i-balda-copas) sigue siendo un mueble más, para cualquiera.
- En la muestra: dos o tres casas con copas de fechas distintas, y la propia con una por colocar.
- Qué ve quien visita (cuadra con docs/TORNEO.md §11.3, que en el perfil público enseña solo el mes y nunca la clase): el nombre de la copa y la fecha completa, porque solo entran compañeros de clase. El nombre de la clase, solo a su dueño y a quien esté en esa misma clase.

## Segundo nivel CERRADO como muestra (27-dic) y enseñado al dueño
Láminas n2-0 a n2-4, vídeo n2.mp4 y página (mismo enlace del artifact, versión «Segundo nivel»). Pendiente de él: que la abra en un portátil de clase y diga si gira suave; y sus respuestas (visitas abiertas, dos publicaciones, cambiar lo ajeno tras dos días de clase, palabras con muebles). De fábrica, lo recomendado. NO construir hasta que dé el sí.
## APROBADO por el dueño (30-dic): «Construir el planeta». Con lo recomendado (dos publicaciones; visitas abiertas; dos días de protección; sin límites dentro de casa). Tras v14 y clan.
