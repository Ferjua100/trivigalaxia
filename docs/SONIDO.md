# Preguntas con sonido

Contrato entre audio, contenido, servidor y cliente. Lo que no dice se decide como en IMAGENES.md y FORMATOS.md. El dueño ha escuchado una muestra
(voces de Kokoro, instrumentos de Fluid Soundfont, sonidos reales) y le vale así. Lo único que añadió: **el docente puede desactivarlas**.

## 1. Qué es

Cualquier pregunta, de cualquier formato, puede llevar un sonido (`snd`): se oye y se responde como siempre (opciones con texto o dibujos, V/F, unir, ordenar o
escribir: un dictado es `write` + `snd`). Puede llevar además `img`. No cambian los puntos ni los premios.

```json
{ "id": "ingles-1-301", "d": 1, "t": "multiple", "q": "Escucha la palabra y toca su dibujo", "snd": "voz-en:umbrella", "say": "Umbrella",
  "oi": ["dibujo:sombrero", "dibujo:zapato", "dibujo:paraguas", "dibujo:arbol"], "o": ["Sombrero", "Zapato", "Paraguas", "Árbol"], "a": 2, "x": "…" }
```

- `snd`: referencia. `say` (obligatorio, 2-160): qué se oye, escrito («Umbrella», «Canta un gallo», «Cinco golpes de tambor»). Se enseña SOLO al corregir, en informes
  del profe y deberes. Nunca viaja antes de contestar.
- Contenido oficial: `content/sound-questions/<planeta>.json` (`{ "id", "questions" }`, ids desde **301**). Que falte no es un error. `tools/validate-packs.mjs` lo valida.
- **Cuántas**: ingles 100, arte-musica 80, lengua 60; animales, mates, geo-mundo (qué idioma es), logica (series de sonidos), cuerpo, naturaleza, cultura,
  tecnologia, oceanos y ecologia, entre 10 y 25 cada uno, solo si el sonido es la gracia de la pregunta; relojes y dinero, 24 cada uno (6 por dificultad); laboratorio, monumentos, superheroes, magia, cine, videojuegos, personajes, futbol y libros, 16 cada uno (4 por dificultad); musica, 60 (15 por dificultad), porque en Compás escuchar es lo suyo. Los demás planetas, ninguna obligada. Más en Fácil y Media. Cuántas hay: docs/SPEC.md §3.
- Sin oír el sonido, la pregunta no se puede contestar; oyéndolo, hay una sola respuesta. Nada que dependa del volumen, del estéreo o de unos altavoces buenos.

## 2. Los sonidos (`tools/sounds/`)

- Todo se genera en desarrollo; en producción solo hay MP3 mono (≤ 64 kbps, ≤ 60 KB, 0,4-9 s, mismo volumen percibido, sin silencio sobrante) en `public/snd/q/<hash>.mp3` (hash opaco)
  y `content/sounds.json` (`{ "<ref>": { "f", "ms" } }`, no se publica). Ni el nombre ni los metadatos del archivo delatan la respuesta. Total ≤ 22 MB (21,1 con Compás, Personajes Célebres, Golazo y Libros; 21,4 con Fiesta).
- Recetas declarativas por planeta en `tools/sounds/recetas/<planeta>.json` (`ref → receta`): `voz` (idioma, voz, texto o fonemas, velocidad), `musica` (instrumento y notas), `ritmo`
  (golpes), `grabacion` (origen, corte) y `capas` (varias de estas a la vez o una detrás de otra; `tools/sounds/CATALOGO.md`). `tools/sounds/build.py` construye solo lo que falta, `--sin-usar` borra lo que sobra. Determinista. Los modelos y grabaciones de origen NO van al repositorio:
  un script los descarga (`tools/sounds/README.md`).
- **Licencias**: solo CC0, dominio público, CC BY o CC BY-SA (con su atribución), MIT/Apache. Nunca «no comercial», GPL ni dudosas. Cada grabación, con autor, enlace y
  licencia en `docs/CREDITOS.md` y en Ayuda. Nada de canciones con derechos: melodías de dominio público en todo el mundo (autor muerto hace más de 100 años o tradicionales).
- **Nadie de los agentes puede oír**: cada voz se comprueba con un reconocedor (en su idioma) y sus fonemas; cada grabación, con un etiquetador de audio; cada música o ritmo, con
  las notas de la receta. Lo que el reconocedor no confirme se cambia. Lo dudoso se apunta en una lista para que lo escuche el dueño.

## 3. Servir y jugar

- **Capacidad y preferencia**: el cliente declara `sounds: 1` donde ya declara `formats: 1` (también `/ws?formats=1&sounds=1`) si sabe reproducirlas **y** el jugador las tiene encendidas
  (Ajustes → «Preguntas con sonido», encendido por defecto). En una sala o batalla solo salen si todos lo declaran. En el **modo clase** cuenta solo que la pestaña
  sepa (`sounds: 0` = sabe, pero no quiere): un alumno no puede quitarle los sonidos a toda la clase.
- **Interruptor del docente**: Panel del profe → «Preguntas con sonido». Apagado, no se sirven en ningún modo ni a nadie (también las de los paquetes de profe, clases y deberes nuevos), y vuelven al
  encenderlo. Mismas reglas que los demás interruptores: aviso en vivo, partidas empezadas y deberes ya mandados se terminan, reto diario no afectado. Encendido por defecto.
- **Nunca** en Contrarreloj, Reto diario ni jefes de Campaña. **Tope**: 2 de cada 10 (aparte del tope de formatos; una que sea las dos cosas cuenta en los dos). En paquetes de profe, sin tope.
- **Planeta de escuchar**: Compás lleva `"sounds": true` en el manifiesto. Con el sonido encendido, en una partida **solo de ese planeta**, 4 de cada 10 son de escuchar, 1 como mucho de unir, ordenar o escribir
  y las demás, de las de siempre, para que no vayan dos especiales seguidas (`soundShare` y `soundCardCap`, en `shared/sounds.js`). Vale para partidas, Campaña, repaso, salas, batallas, clase y deberes con la casilla marcada.
  En una mezcla con otros planetas, en El Gran Viaje y con el sonido apagado, como siempre.
- **Tiempo**: el sonido se reproduce solo al salir la pregunta y el reloj empieza al acabar la primera escucha: el servidor suma a la fecha límite la duración del sonido + 1,5 s, y
  ese margen no cuenta para la rapidez. Se puede repetir sin límite. Lo que ve el cliente: `sound: { src, ms }` y `leadMs`.
- **«Ahora no puedo oír»** (partidas individuales): cambia la pregunta por otra sin sonido, gratis, y ya no salen más en esa partida (una vez por partida, así no sirve para esquivar preguntas).
  No cuenta como fallo ni gasta comodín. Ofrece también apagarlas para siempre en Ajustes.
- **Clase**: suena en la pizarra, sola y con botón grande de repetir; en los alumnos pone «Escucha la pizarra» y un botón pequeño «Oírlo aquí» (para auriculares o clase a distancia).
  En sala privada y batalla suena en cada uno.
- **Deberes**: al prepararlos hay una casilla «Con preguntas de sonido», apagada por defecto (quien no tenga altavoces no podría hacerlos). Las que salgan llevan su marca y se pueden cambiar.
- **Repaso**: entran como cualquier fallo, salvo con la preferencia o el interruptor apagados (siguen guardadas).
- Al corregir se ve `say` y se puede volver a oír. Informes, CSV y deberes enseñan `say` con el enunciado.

## 4. Pantallas

- Botón grande de escuchar con onda animada mientras suena, tecla dedicada, estado accesible, foco normal. Si el navegador bloquea el sonido (recién recargado) o falla la descarga, el botón lo pide
  y, si no se puede, sale «Ahora no puedo oír». La música del juego baja o calla mientras suena; la lectura en voz alta no pisa el sonido y no lee `say`. Los sonidos de las preguntas se oyen aunque
  la música y los efectos estén apagados; con el silencio general del juego, se avisa y se ofrece activarlo.
- Se precarga el sonido de la pregunta siguiente cuando sea posible sin descubrirla.

## 5. Paquetes de profe

- En el editor, cada pregunta puede llevar un sonido: **grabar la voz** (micrófono), **subir un archivo** o elegir uno de la biblioteca del juego (con buscador y botón de oír). Máximo 12 s.
- El navegador lo convierte a un formato único que suena en todos (WAV mono 16 kHz) antes de subirlo; el servidor lo valida byte a byte y lo reescribe sin metadatos. Tabla nueva (migración **490**), cupos como
  las fotos, `GET /snd/audio/<id>`, limpieza de los que ya no se usan, exportar e importar como las fotos, y dentro de la copia de seguridad.
- `say` lo escribe el profe (se propone el nombre si es de la biblioteca). Aviso junto al botón: no grabar la voz de alumnos, porque lo oye cualquiera que juegue el paquete. `Permissions-Policy: microphone=(self)`.
- El planeta oficial y los paquetes comparten la misma vista (`services/images.js` es a las fotos lo que un `services/sounds.js` a los sonidos).

## 6. Decisiones

### Servidor (detalle de cada campo en API.md §0.6)

- **Quién las recibe**: `sounds: 1` y el ajuste `questionSounds` a la vez; con uno que diga que no, no salen. En clase y en deberes basta con que la pestaña sepa (`0` o `1`). Una pestaña que no
  manda nada (versión anterior) no puede seguir una partida o sala que ya lleve alguna: `client_outdated`; con `sounds: 0`, sí.
- **Contestar antes de que acabe el sonido** cuenta como la máxima rapidez. «Congelar» suma sus 10 s y no se gasta mientras suena. El segundo intento del escudo no trae margen nuevo.
- **Reparto**: no van dos seguidas de formato nuevo o con sonido si se puede evitar. Los dos topes (3 y 2 de cada 10) son independientes.
- **«Ahora no puedo oír»** conserva «Doble» y el escudo puesto; el 50/50 y «Congelar», que solo valían para la que se va, se devuelven. Si el escudo ya se ha gastado en esa pregunta, no se puede cambiar: sería
  esquivar un fallo. En el Repaso, las que quedaran con sonido se cambian por otros fallos y, si no hay, la partida se acorta; si no queda ninguna, termina
  con lo hecho y sus premios. En los deberes no existe: se puede salir y seguir luego.
- **Deberes cuyo sonido ha desaparecido** (se borró la cuenta de quien lo grabó): esas preguntas no salen ni cuentan, y quien estuviera en una puede quitarla. Si no queda ninguna, se dice.
- **Interruptor del docente**: un paquete de profe que sin las de sonido no llega a 5 preguntas no se puede jugar ni comprar mientras tanto y sale de las salas en espera; el mensaje dice por qué, y al profe, dónde
  se enciende. Si una partida sale corta porque alguien no quiere sonidos o porque están apagados, se avisa a quien la ha empezado.
- **Los totales de preguntas de un planeta** (`questionCounts`) siguen contando las de sonido aunque estén apagadas, igual que apagar un planeta no cambia los totales de la colección.
- **Biblioteca del profe**: `content/biblioteca-sonidos.json` (nombre, categoría y palabras de búsqueda; lo escribe `tools/sounds/documentar.py`) y, detrás, los sonidos de las
  preguntas oficiales (nombre = `say`, grupo = planeta). Solo la ven cuentas de profe.
- **Sonidos subidos**: además del formato y la duración, se rechaza el que sea puro silencio (micrófono apagado). Al exportar un paquete no viajan los grabados, como las fotos, y el profe sabe cuántos ha perdido
  y, al importar, en qué preguntas.
- **Precarga** en salas en un campo aparte (`preloadSounds`): una pestaña anterior los habría pedido como imágenes.
- **Service worker**: `/snd/` no pasa por su caché; se encarga la del navegador, porque Safari pide los sonidos por trozos.

### Jugar y dar clase (pantallas)

- **Silencio**: no hay un botón de silencio general; se entiende que lo está con los efectos y la música apagados (o a cero). Entonces nada suena solo, se avisa y se ofrece «Activar el sonido». Pulsar
  «Escuchar» suena siempre.
- **Con la lectura en voz alta**: primero el sonido y después la voz. La voz nunca lee `say`. En clase, el aparato de un alumno espera a que acabe el de la pizarra.
- **Teclado**: **O** escucha y para (y el cero, que se le parece); **Alt+O** si la respuesta se escribe, porque la O es una letra.
- **El reloj**, mientras suena, está quieto y azul; donde cabe, además se dice con palabras, pero solo si es verdad (no, si se escucha tarde). Si se para el sonido antes, espera igual: así todos tienen el mismo tiempo.
- **Fallos**: un reintento callado y 9 s como mucho antes de decir que no se ha podido descargar. El reloj corre igual, porque manda el servidor.
- **«Ahora no puedo oír»** cambia la pregunta y ofrece «Quitarlas siempre» (el ajuste de cada uno).
- **Pausa en clase**: corta el sonido, y al seguir suena otra vez desde el principio. Por eso el servidor devuelve el margen entero.
- **En clase** suena solo en la pizarra. El alumno que pulsa «Oírlo aquí» lo oye en su aparato aunque la clase lo oiga a la vez.
- **Precarga** solo en salas y en la pizarra. En solitario el servidor no adelanta qué pregunta viene, y los alumnos de una clase no lo necesitan.

### Lo que prepara el adulto

- **Grabar**: el micrófono se pide al pulsar «Grabar» (antes se explica el permiso), hay cuenta atrás de 3 y se apaga al parar, a los 12 s, al cambiar de pestaña del diálogo, al cerrarlo y al salir de
  la pantalla. Mientras graba, el juego no suena. Lo grabado y lo subido se recortan de silencios y se igualan de volumen en el navegador.
- **Subir**: cualquier archivo que el navegador sepa abrir, hasta 40 MB y 10 minutos; si pasa de 12 s se elige el trozo. También se puede arrastrar o pegar encima del formulario.
- **`say`** se propone con el nombre del sonido del juego («La vaca (otra)» → «La vaca») y no se cambia si el profe ya había escrito algo, pero
  entonces el campo pregunta si sigue siendo eso lo que se oye.
- **Interruptor apagado**: en el editor se pueden seguir preparando preguntas con sonido, con un aviso. En los deberes la casilla sale desactivada y dice por qué; si se apaga mientras se revisan, las que
  había se cambian solas por otras. En Ajustes, cada uno conserva lo que tenía elegido.
- **Deberes con la casilla marcada**: una lista nueva trae todas las que caben (2 de cada 10), porque al azar casi nunca salía ninguna. Al cambiar una suelta sale cualquiera.
- **«Probar paquete»** se juega aquí como en la partida, con el reloj esperando al sonido, pero sin «Ahora no puedo oír».

### Construir los sonidos (`tools/sounds/`, detalle en su `README.md` y `CATALOGO.md`)

- **Con Python**, no con Node: los modelos de voz y de comprobar van con él. No entra en la imagen de Docker. Ni construir ni comprobar hace falta para ejecutar el juego.
- **El nombre del fichero** es la huella de la receta y de sus originales, no la del contenido: así se sabe sin construirlo si ya está hecho. Si cambia la forma de construir, se sube `VERSION` en `comun.py`.
- **`recetas/biblioteca.json`** no es de ningún planeta: son las grabaciones, los instrumentos y los efectos que elige el profe, y también los puede usar cualquier pregunta. La misma referencia no puede
  tener dos recetas. `content/biblioteca-sonidos.json` es la lista `[{ ref, name, tags, cat }]` (como la de imágenes, sin publicar); lo que dura cada uno está en `sounds.json`.
- **Comprobar** es `comprobar.py`: tres reconocedores y se comparan los sonidos, no las letras (*knee* y *nee* es lo mismo). `bien` si alguno lo entiende; `mal` hay que cambiarlo; `dudoso` es para que
  lo oiga una persona. El resultado queda en `tools/sounds/comprobado/<planeta>.json` y `comprobar.py --dudosos` da la lista.
- **Palabras sueltas**: mejor dentro de una frase corta. Sueltas, ni la voz ni el reconocedor son de fiar.
- **Volumen**: -18 LUFS. Los golpes secos (un reloj, un martillo) quedan algo por debajo, porque subirlos más los estropea.
- **Instrumentos de percusión**, de VCSL (CC0): los de FluidR3 no traen golpes sueltos.

### Contenido

- **Lengua por el oído**: medido el tono, las voces en español no suben al preguntar. No hay preguntas que dependan solo de la entonación: la pregunta o la exclamación se
  notan también en las palabras («¿Dónde…?», «¡Qué alegría…!»).
- **Palabras que solo cambian en la tilde** (canto/cantó) no pueden ser opciones tal cual: el validador las cuenta como repetidas. Se pregunta por la sílaba fuerte o se añade qué significa cada una.
