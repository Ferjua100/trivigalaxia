# El planeta, segundo nivel

**27-dic, al cerrar: esto fue el reparto de trabajo y ya está hecho. Lo que vale está en `PLANETA.md`, `PARTES.md` y los dos JSON.** Si algo de aquí no cuadra con ellos, mandan ellos.

Contrato para tres personas que construyen a la vez: **A** colocar y candados · **B** la casa por dentro y las visitas · **C** el conjunto. Lo pidió el dueño al ver la muestra: `ENCARGO.md`, desde «MANDA SOBRE TODO LO ANTERIOR» hasta el final. Recoge ya sus tres apartados últimos: **la casa por dentro es libre, cómo se consiguen los muebles y las copas en casa** (copia suelta: `plan/LEE-ESTO-CASA-LIBRE.md`). Si algo de aquí chocara con ellos, mandan ellos.
Marcas: **[probado]** ejecutado aquí · **[simulado]** con datos inventados · **[supuesto]** nadie lo ha medido. `P/` es la carpeta del planeta.

**Objetivo a la vista.** Mirad esto antes de empezar; la muestra tiene que quedar **mejor** que los bocetos:
`P/capturas/n2-boceto-tierra.jpg` · `n2-boceto-casa.jpg` · `n2-boceto-casa-noche.jpg` (hechos con los dibujos de verdad; código en `P/pruebas/n2-dir/boceto.html`, se puede copiar).

## 0. En una página

1. **Coges una cosa, va contigo en transparente, la sueltas donde quieras.** El suelo que te toca se enciende; el resto del planeta se apaga y lleva candado.
2. **El suelo es tres veces más hondo**: se decora delante, detrás y en medio. De 8 cosas por tierra a **40**.
3. **Se entra en tu casa por la puerta.** Habitación entera: papel, suelo, ventana con el tiempo que hace fuera, 64 muebles, sus copas, luces, cosas que responden. **Dentro, todo va donde se quiera, sin excepción.** Nadie la estrena vacía.
4. **Se visita la casa de cualquiera de la clase**, se toca todo, se deja un detalle.
5. **Cinco reglas**, y ninguna más, para quien juega:
   - Hoy decoras la tierra que brilla. Tu casa, siempre.
   - En el planeta, si algo no cabe, se aparta solo. En tu casa se queda donde lo pones.
   - Lo que pones se guarda solo. Quitarlo no lo gasta.
   - Lo de los demás se mueve o se cambia, pero no se tira.
   - Jugando salen cosas nuevas. Lo ganado es para siempre.

## 1. Dónde se atasca hoy quien tiene 8 años [probado, 1366×657, en Chromium]

| Lo que hice | Lo que pasó | Cómo se arregla | De |
|---|---|---|---|
| Entrar en mi tierra (el mar), ya con todo lleno | «Toca un sitio», pero **no hay ningún sitio a la vista**: ni un «+» ni una marca | El suelo que vale se enciende nada más llegar | A |
| Tocar la arena | Se eligió la fuente de al lado, sin nada que lo señale en el planeta. Solo sale «Mover», en el panel, lejos de lo tocado | Lo elegido brilla con un aro y sus botones salen al pie de la tierra | A |
| Elegir «El huerto» para añadirlo | **Desapareció la fuente de la ballena**, que era de otra persona | Poner nunca quita. Cambiar es un botón aparte | A |
| Girar a la tierra de al lado | Las decoraciones siguen encendidas, sale un «+»… y a medio segundo **me devuelve a la mía sin decir nada** | Se puede mirar todo. Fuera de la tuya, candado, frase y botón | A |
| Tocar «Decorar» nada más entrar | Unos segundos después salta «¡Hoy decoras tú!» **encima de lo que ya estaba haciendo** | Fuera esa ventana: la tierra propia brilla y el botón grande lo dice. Si ya ha tocado algo, no sale nada encima | C |
| Tocar mi casa en el jardín | En mi prueba no se vio que pasara nada | Tocar la casa es **entrar** | B, C |
| Mirar el jardín propio | Dos «+» casi juntos, con el zorro y la mano encima, y los jardines de al lado pegados: no se sabe cuál es el mío | El propio, encendido; los de al lado, apagados mientras se decora | A |
| Leer una tarjeta | «Planeta Banderas» mide menos de 12 px y parte en dos líneas | En la bandeja, dibujo grande y nombre. De dónde sale, en el álbum | A |
| Ver el planeta entero | Más de la mitad de la bola es tierra marrón; lo decorado mide 20 px | §5 | C, A |
| Visitar a alguien | Se deja una pegatina y ya no hay más que hacer | Entrar | B |

---

## 2. Colocar (A)

### 2.1 El suelo, más hondo

Las 16 tiras tienen, entre y = 292 e y = 352, una banda lisa de hierba, arena o baldosas. **Se estira esa banda 2,3 veces en vertical** (`E = 2.3`) y lo demás queda igual. Las 16, estiradas, en `P/capturas/n2-tiras-estiradas.jpg` [probado en plano; curvadas, solo selva, pradera y feria]: aguantan todas menos **el barrio de las casitas, donde el camino de piedras parece un muro**: ahí se estira solo la hierba de debajo del camino (de y ≈ 322 a 352), con más factor, para que el jardín quede igual de hondo. Las conchas y piedras sueltas de la playa, el mar y las colinas de los libros salen alargadas: si se notan, se estira menos la franja en la que están y más la de al lado. En las nubes hace falta un degradado que diga «suelo».

- Vale **siempre**, de lejos y de cerca, no solo al decorar: así nada se mueve al entrar. Se hace una vez por tira, al hornearla.
- **El edificio se va al fondo** (`f = 26`): delante queda sitio y se ve entero.
- Al decorar, la cámara se acerca: `zoom` hasta k ≈ 2 y `curva: TAU / 12` (más llano). La tierra propia ocupa unos 800 de los 968 px y el suelo, unos **110 px de fondo (hoy, 37)**.
- Las medidas tienen que seguir cabiendo enteras: la bola crece hacia fuera lo que crece el suelo.

### 2.2 Dónde está cada cosa

`{ n, id, x, f, t, v, c }`: `n` número propio dentro de su tierra · `id` del catálogo · **`x`** de −190 a 190 (la tierra mide 400) · **`f`** el fondo, de 4 (atrás del todo) a 100 (al borde) · `t` talla 0, 1, 2 (×0,8, ×1, ×1,25) · `v` 1 si está del revés · `c` color o nada. Todo, enteros.

- **Delante y detrás es solo `f`.** Se pinta de menor a mayor `f`, el edificio y la mascota incluidos. No hay capas que ordenar.
- Tamaño en pantalla: `altoFuera[id]` de `P/plan/muebles.json` × talla × `(0,74 + 0,34·f/100)`. Al fondo, más pequeño: da profundidad sin explicarla.
- **Ya no hay sitios.** `SITIOS`, `JARDIN` y `cuantosSitios` desaparecen. `deSitios(sitios, casa)` convierte los datos viejos, para que la página siga abriendo mientras C cambia los suyos.

### 2.3 Cabe o no cabe

Hecho y probado en `P/pruebas/n2-dir/colocar.mjs`: se copia a `geometria.js`. Cada cosa tiene una huella ovalada en el suelo. No cabe si:

| | Por qué |
|---|---|
| Se sale de la tierra | |
| Cae dentro del edificio | |
| Su huella pisa más de media huella de otra | Se pueden **juntar y tapar en parte** (un seto delante de una valla queda bien), pero no amontonar |
| Mide más de 62 y va delante de la puerta (`f` > 26 y a menos de 62 del centro) | **El edificio se ve siempre.** Delante, solo cosas bajas |
| Tapa más de la mitad de algo puesto hace poco por otra persona | |

**Si no cabe, no se dice que no: la cosa se aparta sola al hueco bueno más cercano** y se ve ahí, verde, unida al cursor por una línea de puntos. Clic, y queda donde se ve. Solo si no hay hueco en toda la tierra se pone gris, con el candado y «Aquí ya no cabe más». Rojo, nunca.
Buscar hueco: 0,02 ms de media y 11 ms en el peor 1 % [probado]; se busca como mucho una vez por fotograma.

**Cuántas:** a voleo caben entre 35 y 53, 43 de media [simulado, 30 tierras]. **Tope: 40 por tierra y 24 en el jardín.** Al llegar, la bandeja dice «Está llena. Cambia una por otra» y las que se pueden cambiar respiran.
**Hasta 6 iguales** por tierra o jardín (dos iguales de distinto color cuentan juntas). **Hasta 15 nuevas por turno**: que una persona no llene sola una tierra.

### 2.4 Con el panel táctil

| Paso | Clic y clic | Arrastrando | Teclado | Con el dedo (iPhone) |
|---|---|---|---|---|
| Coger | Clic en la tarjeta. **Va pegada al cursor**, en transparente, con su sombra | Bajar en la tarjeta y tirar | Intro en la tarjeta: aparece en el mejor hueco y el foco va a la tierra | Tocarla: aparece en el mejor hueco, respirando |
| Llevar | Mover el cursor, sin apretar | Tirar | Flechas, 12 unidades; con Mayús, 40 | Tocar otro punto del suelo |
| Soltar | Clic | Soltar | Intro | Tocar el suelo (o «Aquí») |
| Dejarlo | Clic en la bandeja, o Escape | Soltar en la bandeja | Escape | Tocar la tarjeta otra vez |

- **Imán suave**: a menos de 6 unidades de la misma línea de fondo, o de quedar pegada a una igual (vallas, setos, luces), se ajusta sola. Una rayita de luz lo señala.
- Al soltar: cae con un botecito, polvo o salpicadura según la tierra, su sonido, y brilla un segundo. **Este momento tiene que dar gusto**: es el que se repite 40 veces.
- Después queda **elegida**, con un aro, y al pie de la tierra sale **la barra de la cosa**: Mover · Girar (la voltea) · Tamaño (tres, en rueda) · Color (si se pinta) · Atrás · Delante · **Otra igual** · Guardar. Botones de 64×56 con dibujo y palabra; solo los que valen para esa cosa. «Otra igual» la deja ya en la mano: así se hace un camino de flores en seis clics.
- Clic en una cosa puesta: se elige. Tirar de ella: se mueve. Suprimir: guardar.
- Clic en el suelo sin nada en la mano: la bandeja da un saltito hacia él. No hace nada más.
- **Deshacer**, siempre a la vista, hasta el principio. «Dejarlo como estaba», detrás de una pregunta. Todo se guarda solo.

### 2.5 Que se vea dónde

- El suelo propio lleva un borde de luz cálida y, con algo en la mano, una alfombra de puntitos de luz **solo donde cabe eso que se lleva** (una cosa grande enciende menos que una pequeña). Se calcula al cogerla, no en cada fotograma.
- Las tierras de al lado, sin color y oscuras (`saturate(.35) brightness(.62)`), con un candado de 44 px flotando encima.
- La mascota y los bichos se apartan mientras se decora.

### 2.6 Libertad sin daños

| Miedo | Qué lo evita |
|---|---|
| Palabras o números con cosas | No hay letras ni números. Seis iguales como mucho, y solo en una franja de suelo de tres o cuatro filas: no da para escribir. Sin giros raros: solo del derecho o del revés |
| Dibujos feos | Lo mismo. **Del todo no se puede evitar**: con dos balones y una columna alguien lo intentará. Por eso el profe ve cada tierra que ha cambiado, con el antes y el después, y lo quita en dos toques |
| Tapar lo de otros | Lo de los **dos últimos días de clase** no se mueve, no se cambia y no se tapa. Al tocarlo: «Esto es de hace poco. Se queda aquí unos días» |
| Vaciar lo de otros | Lo antiguo se mueve, se gira y se **cambia por otra cosa**. «Guardar» solo sale en lo que has puesto tú hoy. El profe, todo |
| No reconocer la tierra | El edificio se ve siempre, y no se mueve |
| Uno que lo llena todo | 15 nuevas por turno |

---

## 3. Bloqueadas (A; los datos, C)

### 3.1 Cuatro casos, la misma pantalla

De cerca, el panel es **siempre la bandeja**. Cambia lo de arriba y si está abierta.

| `permiso` | Cuándo | Arriba | Botón | La bandeja |
|---|---|---|---|---|
| `mia` | Es la tierra de tu turno | «**La selva es tuya hoy.** Coge algo y ponlo donde quieras.» | ¡Listo! | Abierta |
| `ajena` | Te toca, pero otra | «**Hoy te toca la selva.**» y su dibujo | **Llévame a la mía** (gira hasta ella) | En gris, un candado en cada cosa |
| `espera` | Hoy no te toca | «**Hoy decoran otros.** Tu casa está abierta.» Si va de los siguientes: «El próximo día decoras tú.» | **Ir a mi casa** | En gris, con candado, en todo el planeta |
| `dormida` | Tierra sin abrir | «Esta tierra aún duerme.» | Lo mismo que en su caso de arriba | Vacía |
| `libre` | El profe, la pizarra | Lo de siempre | | Abierta en todas |

- Tocar una cosa con candado: el candado se menea y **el botón de arriba da un salto**. Ni ventanas ni avisos.
- Se puede mirar, tocar para que hagan lo suyo y girar por todo el planeta. Nunca se devuelve a nadie a la fuerza.
- Si se gira con algo en la mano, vuelve a la bandeja.
- Al volver a la propia, el candado se abre con un chasquido y la bandeja se enciende. El jardín y la casa, siempre abiertos.

### 3.2 La tuya, desde el espacio

Un **rayo de luz dorada** sube de la tierra propia, con **tu cara en un globo** arriba y «¡La tuya!». El resto baja un poco de luz. Gira con el planeta y, si queda detrás, una flecha dorada en el borde dice por dónde. Tocarlo lleva allí y abre la bandeja. Sin turno, el rayo no sale y lo que brilla es la luna, con tu casa.
Cuando se ha dicho «¡Listo!», el rayo se queda en una estrella; se puede volver hasta que acabe el día.

### 3.3 Dos personas en la misma tierra

Si hay más turnos que tierras, **comparten la tierra entera**: ya no se parten sitios. Lo que pone cada una le sale a la otra al momento y queda protegido. Si las dos ponen algo en el mismo hueco, la segunda se aparta sola.

---

## 4. La casa por dentro y las visitas (B)

### 4.1 Entrar

Tocar la casa (la propia o la de alguien), o el botón «Entrar». La cámara vuela hasta **la puerta**, la puerta se abre con luz cálida, y se llega al otro lado con la habitación creciendo desde la puerta: 1,1 s en total; con «menos movimiento», un fundido. Para salir, lo mismo al revés. **La puerta también se ve dentro**, en la pared de la izquierda, y tocarla es salir.

### 4.2 La habitación

De frente, como una casa de muñecas: pared del fondo, dos paredes de lado, techo y suelo de tablas en perspectiva. Medidas del boceto, en unidades de 1000 × 620: pared del fondo de 78 a 922 y de 34 a 392; el suelo baja hasta 620 abriéndose hasta los bordes. **Iguales en las 17 casas**: al cambiar de casa, ningún mueble pierde su sitio.

**Se pone donde se hace clic, exactamente ahí.** Dentro no hay sitios, ni huecos, ni cuadrícula, ni separación, ni «aquí no cabe», ni iguales contados. `cabe` y `cerca` (§2.3) **no se usan dentro**. Se puede tapar, juntar y amontonar.

| Dónde va | Por dónde | Lo único que se cuida: que nada flote |
|---|---|---|
| `suelo` | Cualquier punto del suelo, cerca o lejos. Tamaño `× (0,8 + 0,3·y/100)` | Si se suelta en la pared, baja al suelo en esa misma vertical |
| `pared` | Cualquier punto de la pared del fondo | Si se suelta en el suelo, sube a la pared |
| `techo` | De lado a lado | Cuelga siempre del techo; el cordón se alarga hasta donde se suelta |
| `alfombra` | Cualquier punto del suelo, las que se quiera | Siempre debajo de los muebles |
| `encima` | En el suelo o sobre un mueble, en cualquier parte de él | Cerca de la línea de apoyo de un mueble (a menos de 40), **se posa** en ella: solo cambia la altura, nunca a los lados. En cualquier otra parte del mueble se queda donde se suelta. En la pared vacía, cae hasta lo que haya debajo |

- **La cosa en la mano es siempre verde.** Lo de la tabla se ve antes de soltar: la cosa ya va posada. El imán, dentro, solo es esa altura.
- Los 17 muebles con apoyo y su línea están en `muebles.json` [puestos uno a uno sobre su dibujo]. Lo de encima **viaja con el mueble**. Al guardar el mueble, lo de encima baja al suelo: no se pierde.
- **Delante y Detrás** cambian el orden, no el sitio: la cosa pasa por delante o por detrás de la siguiente que la toca. Vale en el suelo, en la pared y con las alfombras entre sí. Al soltar algo en el suelo, entra en el orden por su fondo.
- **Nada se queda atrapado**: «Lo que hay puesto» es una fila de miniaturas de todo lo de la habitación, tapado o no; tocar una la elige y la hace brillar por encima de lo demás. Un segundo clic en el mismo punto elige lo de debajo.
- **«Guardar todo y empezar»**, detrás de una pregunta, y se puede deshacer.
- En los apoyos de tipo `asiento` (cama, sofá, butaca, bañera, columpio) se sientan **la mascota, el avatar**, el oso y los cojines. Es lo más gracioso de la casa: que se note.
- Tope: **60 cosas por habitación**, solo por fluidez, y se avisa sin reñir al llegar. **Misma bandeja, misma barra, mismos gestos** que fuera (§2.4): son de A y B los usa.
- Grupos de la bandeja: Muebles · Pared y techo · Cosas pequeñas · Papel y suelo · Mis copas (solo si tiene) · La casa (la fachada, la mascota y la magia). Las 54 decoraciones de fuera que también valen dentro están en `muebles.json`, `dentro`, con su medida.
- **Papeles y suelos, por código, sin arrastrar**: un clic y la habitación cambia entera, con una pasada de rodillo de izquierda a derecha.

### 4.3 Luz, ventana, vida

- **Luz**: un interruptor junto a la puerta y cada lámpara por su cuenta. Apagada, la habitación se multiplica por azul noche y cada lámpara, la chimenea y el acuario abren su círculo de luz (`n2-boceto-casa-noche.jpg`). Se enciende sola al anochecer. Lo que se deje encendido se guarda.
- **Ventana**: una por habitación, con la forma de la casa; se mueve por la pared. Fuera se ven **la hora y el tiempo del planeta** (`tiempoDe()` y `luzDe()`, de C) y, a lo lejos, el planeta de la clase. De día entra un rayo de sol que cruza el suelo. En los dibujos `i-ventana-sol` e `i-ventana-noche` se repinta el cristal con ese mismo cielo.
- **Quién vive**: la mascota pasea, se sube a los asientos y duerme de noche. **El avatar** es la cara de siempre dentro de un casco redondo, con un cuerpecito de traje espacial por código, del color de su borde. Vale para todos sin decidir niño o niña. Va donde se hace clic y se sienta.
- **Lo que hace cada mueble** está en `muebles.json`, `hace`: la chimenea aviva el fuego, el cuco sale, la bañera saca pompas, la mascota se mete en ella, el tren da vueltas, la máquina de juegos enciende la pantalla, la cama cohete tiembla y echa humo, la tienda se ilumina por dentro. **La orquesta**: radio, gramófono, batería, guitarra, piano y tambor tocan la misma canción; cada uno que se toca entra a compás.

### 4.4 Que recuerde a la casa

| Casa | Marco de la habitación | Papel · suelo de entrada · ventana |
|---|---|---|
| tejado | Muro de piedra y tejas rojas | rayas · tablas · cuadrada con contraventanas |
| seta | Tallo crema y sombrero rojo con lunares | topos · tablas · redonda |
| iglu | Bloques de hielo, techo en cúpula | hielo · alfombra blanca · arco |
| capsula | Chapa con remaches y tuberías | paneles · rejilla · ojo de buey |
| arbol | Corteza, con ramas y hojas por arriba | vetas · tablas anchas · irregular |
| playa | Cañas y techo de paja | cañizo · tarima · abierta, sin cristal |
| torre | Sillares y almenas | piedra · losas · estrecha y alta |
| caracol | Espiral en el techo, bordes redondos | nácar · arena · redonda |
| calabaza | Gajos naranjas, rabo arriba | gajos · tablas · media luna |
| libro | Páginas por tejado, lomo a un lado | renglones · tablas · cuadrada |
| invernadero | Hierro verde; **el techo es de cristal** y se ve el cielo | hojas · ladrillo · pared de cristal |
| barco | Costillas de madera; se mece muy despacio | tablones · cubierta · ojo de buey |
| roca | Cueva con cristales que brillan | roca · piedra lisa · agujero |
| magdalena | Papel rizado y crema con fideos de colores | rombos · galleta · corazón |
| nube | Algodón, bordes blandos | nubes · nube · arco |
| colina | Tierra, raíces y hierba por arriba | margaritas · tierra batida · redonda con marco |
| caravana | Chapa color menta, techo curvo | cuadros · linóleo · con toldo |

El marco redondea las esquinas 60 unidades como mucho; ahí no se cuelga nada.

### 4.5 Con qué se empieza

La primera vez son cuatro toques con dibujos: **casa, mascota, cama y habitación**. La cama, una de tres: sencilla, castillo o litera. La habitación, una de **tres ya montadas** (de campo, de estrellas, de colores) con los 12 muebles del primer día, cada una con su papel, su suelo y otra colocación. Con cualquiera se tienen los 12 muebles y los tres papeles. Quien cierra sin elegir se queda con la primera. El jardín sale ya puesto, con una de las piezas vistosas (fuente, molino o robot).
**«Montármela»**: en la bandeja, seis estancias hechas (dormir, leer, jugar, cocinar, música, espacio) que usan **solo lo que ya se tiene**: lo que falte se cambia por algo parecido o se salta, sin decirlo. Un clic la monta, y «Deshacer» la quita.

### 4.6 Cómo se consiguen los muebles

Cuatro caminos, los que se le han contado al dueño. Uno por uno, con su texto, en `P/plan/muebles.json` (lo hace `P/pruebas/n2-dir/hacer-muebles.py`; no se toca a mano).

| Camino | | Cuáles |
|---|---|---|
| **De regalo**, al estrenar la casa | 12 | Cama, mesa, silla, armario, lámpara, lámpara de techo, alfombra, ventana, cuadro, planta, cojines y la cama de la mascota |
| **Cuando crece el planeta**, a toda la clase a la vez, haya jugado mucho o poco | 16 | Lámpara seta (bosque) · columpio (playa) · **sofá** (la isla) · **chimenea** (nieve) · **librería** (otoño) · cama castillo (jardín) · palomitas (feria) · cuadro del cohete (cometa) · cactus (desierto) · butaca (volcán) · **bañera** (mar) · tienda (selva) · caramelos (dulces) · móvil (nubes) · araña (cristal) · litera (futuro) |
| **Jugando** | 28 | Cosmos: telescopio, Saturno · Abisal: acuario · Armonía: guitarra, batería, gramófono · Letralia: balda de libros · Sabor: cocina, tarta · Tictac: reloj de cuco · Ingenio: laboratorio (pasa a Probeta cuando se abra) · English: tetera · Vivaria: balda de plantas · Poligonia: piezas de madera · Crucigramas: escritorio, cama barco · El Gran Viaje: tren · Contrarreloj y Supervivencia: máquina de juegos · Escalera: cama cohete · Torneo terminado, en el puesto que sea: balda de copas · Ajedrez: caballito · Cartas: baúl · En línea: tobogán · Deberes: radio · Repasar: oso · Reto del día: ventana redonda · 4 semanas distintas: bombillas · 8: caballete |
| **En la tienda**, con monedas del juego | 8 | De 80 a 250: libros y cacao, lanas, puf, farolillos, banderines, espejo sol, alfombra de estrellas y tocador |

- Cada tierra trae además **su papel y su suelo** (14 de cada). El primer día hay 6 papeles y 4 suelos.
- Las dos camas que no se eligieron llegan con el jardín y con el futuro. El paso trae siempre una que falte.
- En la bandeja, lo que falta va en gris al final, con su **barra** y un botón «**Ir a jugar**». Cada cual ve lo suyo y nada más.
- Si el profe cierra un juego, vale lo de siempre (`catalogo.json`, `cerrado`): cada 15 partidas de lo que sea dan la siguiente de esas piezas.
- Se gana una vez y se puede repetir en casa cuanto se quiera.

Cuántos tiene cada cual desde el 11 de enero, con un día de clase por semana [simulado, 2.000 cursos por fila, `ritmo.mjs`; a qué juega cada uno, cuántas partidas y cuándo compra es supuesto]. En cada casilla, el 1 % con menos, lo normal y el 1 % con más:

| | 1.ª semana | 4 semanas | 10 semanas | Junio |
|---|---|---|---|---|
| Juega a lo que salga y compra a veces | 16–16–17 | 20–22–24 | 27–32–35 | 40–46–50 |
| Mira qué le falta y va a por ello | 16–16–17 | 20–23–25 | 28–33–37 | 43–49–54 |
| Falta 3 días de 10, una partida al día, solo Trivial, no compra | 16–16–16 | 20–20–22 | 24–25–27 | 28–31–34 |

**El suelo es 28 para todo el mundo**, sin ganar nada ni comprar, y con lo básico dentro: cama, mesa, sofá, chimenea, librería y bañera. Como se repiten y valen también 54 cosas de fuera, con 28 se llena una casa. La diferencia entre quien más y quien menos está en los caprichos, y no se ve en ninguna cuenta.

### 4.6 bis Las copas, en casa

**Cada copa y cada medalla de verdad** de la vitrina se puede poner dentro, donde se quiera: las tres del torneo del Trivial, la Copa Galaxia, la Copa de Ajedrez y las medallas de plata y bronce. La misma ganada dos veces son dos copas, cada una con su fecha, y cada una se pone una sola vez.
- **Al tocarla** brilla, suena y sale una tarjetita: la copa en grande, su nombre, «**Ganada el 21 de enero de 2027**» y la clase. También cuando la toca quien visita.
- La fecha y la clase **las pone siempre el servidor**, de la vitrina. La casa solo guarda cuál es. La vitrina del perfil sigue igual.
- **«Mis copas» solo sale si hay alguna.** Si no, ni la pestaña ni una palabra. La balda de las copas (`i-balda-copas`) es un mueble más, para cualquiera.
- Quien visita ve el nombre y la fecha entera; **el nombre de la clase, solo su dueño y quien esté en esa clase**. En un torneo entre amigos no hay clase, y no se pone.
- Los dibujos, los de verdad, copiados a `maqueta/casa/`: `/home/user/trivigalaxia/public/js/art/torneo/copas.js` (cometa, estrella, luna) · la Copa Galaxia, función `cup` de `/tmp/claude-0/s/056496056383/scratchpad/copa-galaxia/boceto.js` · la de ajedrez y las medallas, `/tmp/claude-0/s/056496056383/scratchpad/torneo-ajedrez/proyecto/public/dev/torneo-ajedrez.piezas.js` (`copaAjedrez` y `medalla`). Van con el tamaño de `d-copa` (52 de ancho; las medallas, 44) y se posan como lo de `encima`.
- **En la muestra**: dos o tres casas con copas de fechas distintas, y la propia con una por colocar.

### 4.7 Más habitaciones

La segunda se abre con **5 tierras** y la tercera con **10**, para toda la clase a la vez. Con un día por semana desde enero: 26 de enero y 30 de marzo (PLANETA). Van una sobre otra: planta baja, primer piso y desván. Se cambia por la escalera, con flechas o con el botón. Con dos o más, al llegar se ve un instante **la casa entera cortada**, con sus pisos encendidos, y se elige.
El día que se abre es fiesta para todos: cae la lona y sale una habitación ya empapelada, con cuatro cosas, para que no asuste.

### 4.8 Visitar

- **Se entra igual que en la propia.** Saluda en la puerta quien vive allí (su avatar, siempre, esté conectado o no) con su mascota. El avatar de quien visita entra también, y va donde se toca.
- Se puede **tocar todo**: encender, abrir, hacer sonar. Nada de eso se guarda, y nada se puede mover: la bandeja no sale.
- **Un detalle** de los seis: se elige y vuela al **corcho** que hay junto a la puerta. Es el mismo buzón de siempre, por dentro. Uno por casa y día. Sin nombre y sin número.
- Las copas también se tocan (§4.6 bis).
- Panel: la cara y el apodo, los seis detalles, «Otra casa», «Mi casa» y las caras de la clase. **«Dar un paseo»** va de casa en casa, de puerta en puerta.
- Al dueño le sale al volver: «Te han dejado una flor», en su corcho. Lumi también deja.

**La puerta.** Lo que hay dentro son dibujos del juego: no hay nada escrito ni fotos. Por eso, **abierta a su clase desde el principio**, y dentro hay un cartel de **«De obras»** que se pone y se quita con un clic. Con él, quien llama ve la puerta con su andamio y «Está de obras. ¡Vuelve otro día!», y el paseo se la salta.
- Vale para todos o para nadie: **no se elige quién entra**. Así nadie se queda fuera a propósito.
- Quien aún no ha estrenado su casa sale también «de obras»: no se distingue.
- El profe entra siempre, y el cartel lo dice: «Tu profe puede pasar».

**No se ve**: quién ha entrado ni cuántos; cuántos muebles tiene nadie ni de dónde salen; cuándo se cambió la casa; si alguien está conectado; ni lo de quien se ha marcado en el chat (`hiddenFrom`, como hasta ahora).

**El profe**: entra en todas, mueve y guarda cualquier cosa · «Casas que han cambiado hoy»: una **foto pequeña de cada habitación**, para repasar 19 de un vistazo · deja una casa como estaba otro día (las 5 últimas copias) · un interruptor, «Visitas a las casas», para toda la clase.

---

## 5. El salto (C, salvo donde se dice)

Por orden. Lo que no dé tiempo, de abajo arriba.

**1. El planeta entero respira.**
- Menos tierra marrón: el centro mengua y las tierras crecen, con el suelo más hondo (A lo da en `medidas`). La capa de roca, en sombra, y el corazón ilumina las vetas desde dentro, a latidos.
- **Un lado de día y otro de noche**, con la línea del atardecer dando la vuelta despacio y las ventanas encendiéndose a su paso. Es lo que más cambia la primera impresión.
- Atmósfera con borde de luz, nubes en dos alturas con su sombra sobre las tierras, y estelas detrás de lo que da vueltas.
- Al pasar por encima, la tierra se levanta un poco y dice su nombre.

**2. De cerca hay aire.** Cinco planos que se mueven a distinta velocidad al girar: cielo, siluetas lejanas del color de la tierra, la tierra, bichos, y hierbas o ramas desenfocadas en primer término. Las dos cosas nuevas van en `paisaje.js`.

**3. El tiempo.** `tiempoDe(dia, clase)`: sol, nubes, lluvia que acaba en arcoíris, niebla o viento; nieve en la montaña y ascuas en el volcán. Sale del día y de la clase: el mismo para todos y también en las ventanas de las casas. El día va seguido, no a saltos.

**4. Vida.** Pájaros que se posan en lo que se ha puesto; mariposas en las flores; peces y burbujas en el mar; las mascotas de la clase de paseo por las tierras, dos o tres cada día, sin decir de quién son. Al tocar una cosa, las de al lado también se mueven. **Una visita del cielo** cada día de clase (la ballena, el globo, el platillo): pasa, y si se toca, deja una lluvia de estrellas. Sin premio ni cuenta.

**5. Celebraciones.** Tierra nueva: el planeta tiembla, se abre, sale la luz, la tierra brota pieza a pieza, fuegos artificiales y todas las mascotas saltan. Edificio: andamio, martillazos, cae la lona. Habitación nueva y mueble nuevo: la suya. Todas se saltan con un toque, y ninguna pasa de 7 segundos.

**6. Paneles.** Fuera el azul plano: cristal oscuro sobre el planeta, con el tono de la tierra que se mira. «Decorar» enseña **la tierra propia en pequeño y viva**, y «Mi casa», **la habitación de verdad** (`casa.foto()`), no un pincel sobre amarillo. Una sola cosa grande cada vez. Letra de 16 px como poco. Lo de «Para probar la muestra», en una pestañita plegada.

**7. El álbum es una vitrina.** Estantes de madera con luz; lo que se tiene, de pie con su sombra; lo que falta, en silueta que se ilumina al pasar y dice cómo se consigue. Dos salas: Fuera y Dentro de casa. Arriba, las tres más cercanas. «Llevármela» la deja en la mano, en la tierra propia o en casa.

**8. Sonido.** Soltar suena a lo que es: madera, piedra, agua, planta, metal. Cada tierra, su ambiente; dentro de casa, más bajito, y la lluvia en la ventana. Un compás para la orquesta. Nada suena sin haber tocado, y el botón de silencio manda.

---

## 6. Datos

| Qué se guarda | Cómo | Pesa [medido con datos inventados] |
|---|---|---|
| Una tierra, llena | Lista de `[id, x, f, t, v, n, c?]` | 1,1 KB |
| El planeta: 15 tierras × 40 | | 18 KB; **5 KB** por la red |
| La luna: 28 jardines × 24 | Va sin los interiores | 20 KB; **6 KB** por la red. Con 19, 4 |
| Una casa: 3 habitaciones × 60 | Papel, suelo, ventana, luces y cosas | 7,2 KB; **2 KB** por la red. Se pide al entrar |
| Todas las casas de 28, llenas | | 200 KB en la base |

**Una cosa de dentro**: `{ n, id, d, x, y, t, v, c, en }`: `d` dónde (`suelo`, `pared`, `techo`, `alfombra`, `encima`) · `en`, el `n` del mueble que la lleva (entonces `x` e `y` van contados desde él, para que viaje con él). **El orden de la lista es el de pintar**: no hace falta guardar quién va delante.
**Una copa**: `id: 'copa:<torneo>'` (o `medalla:<torneo>`). Al leer, el servidor añade `{ copa, dia, clase }` desde `tournament_players` y su gemela del ajedrez; si esa copa no es de esa persona o el torneo ya no existe, la quita de la lista sin decir nada. Lo que mande el navegador sobre fechas se ignora.

**Cambios en la migración 620** (no está hecha todavía):
- `planet_zones.slots` y `.days` → **`things`** (JSON) y `days` como `{ n: día }`. `days` sigue sin salir nunca por una ruta de alumno; sale `reciente: 1` en lo protegido.
- `planet_turns.slots` se quita: el turno es la tierra entera. Se añade `put` (cuántas nuevas van hoy). `mine` guarda `["selva|17"]`.
- `homes.slots` → `garden`; `homes.size` se quita. Nuevas: `rooms` (JSON de 1 a 3), y `works` (0 o 1, el cartel).
- Tabla nueva `home_copies (user_id, day, garden, rooms)`: 5 por persona. `clans` o `planets`: `visits` (0 o 1).
- `owned_decor` vale para los `i-*`, los papeles y los suelos (`papel:olas`, `suelo:arena`) sin tocarla.

**Rutas**: `PUT …/zones/:zone` pasa a `{ cambios: [{ que: 'pon' | 'mueve' | 'cambia' | 'guarda', n, … }] }`. El servidor comprueba **solo lo que cambia**: que es suyo o de la clase, que cabe (`cabe()` va a `shared/planeta/`, la misma en los dos lados), los topes y lo reciente. **En la casa solo mira que la cosa es suya, que los números son números y el tope de 60.** Fuera, si no cabe porque alguien se adelantó, lo pone en el hueco de al lado y contesta dónde. · `GET /api/home/:userId/rooms?group=` (solo la clase; si está de obras o no se puede, la misma respuesta).

**Turnos**: cuántos y a quién, igual que antes. La tierra, la que tenga menos cosas; si están llenas, la que tenga lo más antiguo. Ya no cuentan los sitios: comparten tierra dos personas como mucho mientras haya tierras.
**Catálogo**: `muebles.json` se une a `catalogo.json` al construir. No hace falta ningún contador nuevo: los 28 de jugar usan los que ya pide PLANETA §2.

---

## 7. Reparto y funciones

### 7.1 Un archivo, un dueño. Quien necesita algo de otro, lo pide

| | A · colocar y candados | B · la casa por dentro | C · el conjunto |
|---|---|---|---|
| Motor | `motor.js` `manos.js` `geometria.js` `terreno.js` `pincel.js` `capas.js` `planeta.css` `ejemplo.js` | `arte.js` `datos.js` `nombres.js` `respaldo.js` (dar de alta los `i-*`, `img/i/` y las miniaturas) y las copas | `cielo.js` `vida.js` `fiesta.js` `reacciones.js` `corazon.js` `anillo.js` `zonas.js` y **`paisaje.js`** (nuevo) |
| Pantallas | `luna/decorar.js` `luna/escena.js` y nuevos **`luna/bandeja.js`**, `luna/decorar.css` | **`maqueta/casa/`** entera | `luna/app.js` `album.js` `profe.js` `luna.css` `index.html` `cosas.js` `gente.js` `dibujos.js` `iconos.js` `sonido.js` |
| Prefijo del CSS | `de-` y `pl-` | `ca-` | `lu-` |
| Pruebas y capturas | `P/pruebas/n2-a/` · puertos 6580-6584 | `n2-b/` · 6585-6589 | `n2-c/` · 6590-6594 |

`paisaje.js`, `casa/casa.js`, `casa/casa.css` y `luna/decorar.css` **ya existen, vacíos y con sus funciones**: se pueden importar desde el primer minuto. **Ningún cambio puede dejar la muestra sin abrir**: guardad en un estado que funcione, que los otros dos la están usando.

### 7.2 Qué entrega cada uno primero

1. **A, lo primero de todo:** `bandeja.js` (B la necesita) y, en `geometria.js`, `cabe`, `cerca`, `medida` y `deSitios`. Luego el suelo hondo; luego la mano; luego los candados.
2. **B, lo primero:** los `i-*` en `arte.js` y `datos.js`, con el prefijo `i` en `clavePieza` (se lo pasa a A, que es dueño de `pincel.js`: basta con añadir `i` a la expresión). Luego la habitación quieta con `foto()`; luego vivir en ella; luego decorarla; luego visitar.
3. **C, lo primero:** en `app.js`, las tierras y jardines de la muestra con el formato nuevo (hasta 24 cosas por tierra, bien puestas y distintas), el `permiso` y el modo `casa`. Luego §5 por su orden.

### 7.3 Las funciones

```js
// ───── A · geometria.js (sin pantalla: servirá también en el servidor)
cabe(p, otras, op)        // null si cabe; si no, 'fuera' | 'edificio' | 'tapa' | 'choca'. op: { casa, alto }
cerca(p, otras, op)       // la misma cosa en el hueco bueno más cercano, o null
medida(p)                 // { w, h } en unidades de la tierra
deSitios(sitios, casa)    // lo viejo, en el formato nuevo

// ───── A · motor.js (P es el planeta; L, la luna; los dos lo tienen)
// estado.zonas[i] = { id, etapa, cosas: [{ n, id, x, f, t, v, c, reciente }], casa, mascota, vida, buzon }  (si trae `sitios`, se convierten)
M.ponCosas(zona, cosas)               // cambia lo que hay; lo nuevo cae con su botecito
M.mano(cosa | null, { otras })        // lo que se lleva. Enciende el suelo donde cabe
M.elige(zona, n | null)               // el aro
M.permisos(fn)                        // fn(i) → 'mia' | 'ajena' | 'espera' | 'dormida' | 'libre'. Apaga, pone candados y el rayo de la propia
M.donde(zona, n)                      // { x, y, w, h } en la página: una cosa, 'casa', 'mascota' o 'buzon'
// alTocar recibe además { tipo: 'cosa', zona, n, id } · { tipo: 'suelo', zona, x, f } · { tipo: 'candado', zona }
// alMano({ zona, x, f, cabe })   mientras se lleva · alSoltar({ zona, cosa })   al dejarla
// Llama en cada fotograma a detras() y delante() de paisaje.js

// ───── A · bandeja.js (la misma fuera y dentro)
crearBandeja({ grupos: [{ id, texto, icono, cosas: () => [{ id, nombre, foto, nueva, falta, puestas }] }], permiso: () => ({ abierta, titulo, frase, boton: { texto, icono, alPulsar } }),
  alCoger(id, { raton }), alFalta(id), leerEnAlto })   // → { el, pinta(), enMano(id | null), va(grupo) }
crearBarra({ acciones: () => [{ id, texto, icono, alPulsar }] })   // → { el, pinta(), fuera() }
// Los gestos de «clic, sigue, clic» sobre una caja cualquiera: ratón, dedo y teclado
llevar({ caja, alMover(px, py), alPaso(dx, dy), alSoltar(), alDejar() })   // → fuera()

// ───── A · decorar.js
decorador({ escena, mundo, zona, leer, guardar, grupos, permiso, topes: { cosas, iguales, nuevas }, dueno: (n) => 'yo' | 'antes' | 'reciente', aviso, alAcabar })   // → { el, toca, fuera, zona, deshaz }

// ───── B · casa/casa.js
crearCasa({ escena, sonido, aviso, leerEnAlto, hora: () => 0-24, tiempo: () => ({ que, fuerza }) })
// → { el, panel, entra(persona, { mia, profe, habitaciones, copas, leer, guardar, detalles, alDetalle, alOtra, alSalir }), sale(), decora(si), foto(datos, ancho, alto), pausa(), sigue(), destruir(), dentro, decorando }
// persona = { apodo, cara, casa, mascota, vida } · datos = { obras, habitaciones: [{ papel, suelo, ventana: { x }, luz, cosas: [...] }] }
// copas (de C, en la muestra) = [{ id: 'copa:12', copa: 'cometa' | 'estrella' | 'luna' | 'galaxia' | 'ajedrez' | 'plata' | 'bronce', dia: '2027-01-21', clase: '3.º B' | null }]
// B hace el vuelo de la puerta con M.donde(zona, 'casa'). C cuelga `el` en el escenario y `panel` en su panel, y no sabe nada más.

// ───── C
tiempoDe(dia, clase)            // cielo.js → { que: 'sol' | 'nubes' | 'lluvia' | 'niebla' | 'viento', fuerza: 0-1 }. Siempre lo mismo para el mismo día
cieloEnVentana(x, w, h, luz, tiempo, t)    // cielo.js: lo que se ve desde dentro. Lo usa B
detras(x, S, m, vis) · delante(x, S, m, vis)     // paisaje.js
sonido.toca(nombre, { de })     // de: 'madera' | 'piedra' | 'agua' | 'planta' | 'metal' | 'tela'
sonido.compas()                 // para la orquesta de B: { ahora, pulso }
```

---

## 8. Que vaya fino y que esté bien

**Fluidez.** Repintar una tierra con 40 cosas en cada fotograma cuesta unos 16 ms aquí, y con 80, 46 [medido, mejor caso, ordenador muy cargado y sin tarjeta gráfica: sirve para comparar, no para el portátil]. Hoy, al decorar, se repinta entera cada vez. Por eso:
- **Al decorar, la lámina se queda quieta.** La cosa que se lleva es **un lienzo suelto** que se mueve con `transform`, y los puntos de luz, otro que se pinta al cogerla. Se repinta al soltar.
- Lo que se anima al tocarlo sale de la lámina a su lienzo mientras dura.
- La habitación, lo mismo: fondo, muebles quietos, lo que se mueve y la luz, en cuatro láminas.
- Objetivo: **menos de 8 ms de trabajo por fotograma** llevando una cosa con 40 puestas, y ninguno de más de 50 ms al soltar. Medidlo antes y después con el mismo ordenador.

**Peso.** La primera vista no puede pasar de lo de ahora (700 KB hasta el paso 26).
- De lejos, un solo pliego con las 104 decoraciones a 56 px: **147 KB** [medido], en vez de un archivo por cosa. De cada tierra se pintan las 6 más grandes que no tape el edificio.
- En la bandeja, miniaturas de 112 px, no el dibujo grande: el pliego de los 64 muebles son **232 KB** [medido], y solo se baja al entrar en casa.
- Los muebles, al 75 %: 920 KB los 64, 14 KB cada uno [medido]. Una habitación con 30 muebles distintos, unos 400 KB, y solo los que se ven.

**Se da por bueno cuando**, en 1366×657 y mirando las capturas:
1. Sin leer nada, se pone la primera cosa en menos de 15 segundos desde que se entra (con el guion, contando clics: **4 como mucho**).
2. Solo con el teclado: poner tres cosas, moverlas y deshacer, fuera y dentro.
3. Solo con clics, sin arrastrar nunca: lo mismo.
4. En una tierra ajena no hay forma de poner nada, ni con teclado ni arrastrando, y «Llévame a la mía» llega.
5. Una tierra con 40 cosas a voleo sigue siendo bonita y se reconoce su edificio. Una habitación con 60, amontonadas adrede, se puede desenredar: se elige cualquiera desde «Lo que hay puesto».
   Dentro, **la cosa queda en el píxel del clic** en 50 sitios al azar, haya lo que haya debajo (salvo lo de no flotar).
6. Las 17 casas por dentro se distinguen en una lámina sin poner el nombre.
7. Al cambiar de casa, de habitación o de estancia montada no se pierde ni se amontona nada.
8. Con «menos movimiento» no hay vuelos, y todo se entiende. En el iPhone (390×844) se puede poner una cosa y visitar una casa.
9. En ninguna pantalla de alumno se ve cuánto tiene nadie, quién ha puesto qué ni quién ha entrado.
10. Una lámina con «antes» (`P/antes-n2/`) y «ahora», al lado. **Si la diferencia hay que explicarla, no basta.**

## 9. Lo que deja de valer en `PLANETA.md`

§2.2 «hasta 2 iguales» → 6 · §3.1 «dos sitios cada uno» y §3.2 «se parten los sitios» → se comparte la tierra · §3.3 entero → §2 de aquí · §4 «el jardín: 5 sitios… 6, 7 y 8» → 24 cosas desde el primer día; las 5 y 10 tierras abren habitaciones · §4 «una de tres piezas vistosas» → habitación · §6.1, §6.2 y §6.4 donde dicen `slots` → §6 de aquí · §11 «Colocar las cosas donde se quiera», descartado → **es lo que hay que hacer**; «Quitar cosas en las tierras de todos» sigue descartado, salvo lo que has puesto tú hoy · §12, la bandeja ya no se cierra al girar.

## 10. Lo que no sabemos

- **Si va suave en los portátiles de la clase.** Sigue siendo lo primero que hay que probar, y ahora se pinta más.
- Si con 40 cosas una tierra les queda bonita a ellos. Si no, se baja el tope: es un número.
- Cuánto tardan en decorar 15 cosas. Si se comen la clase, se baja a 10.
- A qué juegan de verdad. El suelo de 28 muebles protege de equivocarse, pero las metas de «Jugando» son a ojo: se miran al mes.
- Si las copas a la vista molestan a quien no tiene. Es lo que ha pedido el dueño; por eso no se cuentan ni se nombra su falta.
- Ningún niño lo ha probado.
