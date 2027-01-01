# Catálogo de sonidos: cómo se pide cada uno

Para quien escribe preguntas con sonido (`docs/SONIDO.md`). Se trabaja con dos ficheros por planeta:

- `content/sound-questions/<planeta>.json`: las preguntas. `snd` es la referencia del sonido y `say`, lo que se oye.
- `tools/sounds/recetas/<planeta>.json`: `"referencia": { receta }`, una por línea.

```bash
PY=…/venv/bin/python                                   # el que tenga instalado tools/sounds/requisitos.txt
$PY tools/sounds/comprobar.py ingles                   # construye lo que falte, comprueba y enseña solo lo que no está bien
$PY tools/sounds/comprobar.py --ref voz-en:cat         # una sola, con lo que se ha entendido
node tools/validate-packs.mjs ingles                   # las preguntas
```

Se pueden lanzar a la vez para planetas distintos. Lo ya hecho no se repite. **`mal` hay que cambiarlo siempre**; `dudoso`, siempre que se pueda: lo que
se quede así lo tendrá que escuchar una persona (`comprobar.py --dudosos`).

## Referencias

`tipo:nombre`, en minúsculas, sin tildes ni eñes: `voz-en:umbrella`, `voz-es:trabalenguas-1`, `musica:himno-alegria`, `ritmo:cinco-golpes`. El nombre no sale nunca del
servidor, así que puede decir la respuesta. La misma referencia puede estar en dos planetas si la receta es igual.

Lo que hay en la biblioteca ya tiene receta y se usa sin escribirla: `grabacion:vaca`, `instrumento:violin`, `efecto:redoble` (`recetas/biblioteca.json`).

## `voz`: alguien habla

```json
"voz-en:its-a-sheep":   { "tipo": "voz", "voz": "emma", "texto": "It's a sheep." },
"voz-en:cat":           { "tipo": "voz", "voz": "emma", "texto": "Cat.", "velocidad": 0.85 },
"voz-en:how-are-you":   { "tipo": "voz", "dialogo": [["emma", "How are you?"], ["george", "I'm fine, thank you."]], "pausa": 0.4 },
"voz-es:caza":          { "tipo": "voz", "voz": "dora", "texto": "caza", "fonemas": "kˈaθa" }
```

| Clave | Qué es |
| --- | --- |
| `voz` | una de la tabla |
| `texto` | lo que dice. Los signos cuentan: la coma y el punto hacen pausa, `¿?` y `¡!` cambian el tono |
| `velocidad` | de 0,7 (muy despacio) a 1,1. Si no se pone, 0,9 |
| `fonemas` | cómo se pronuncia, en alfabeto fonético, si con el texto lo dice mal. Se deja también `texto`, para comprobarlo |
| `dialogo`, `pausa` | en vez de `voz` y `texto`: turnos `[voz, texto]` y los segundos entre ellos. Del mismo idioma |

<!-- voces -->
| `voz` | Idioma | Quién |
| --- | --- | --- |
| `emma` | Inglés británico | mujer |
| `isabella` | Inglés británico | mujer |
| `george` | Inglés británico | hombre |
| `dora` | Español de España | mujer |
| `alex` | Español de España | hombre |
| `siwis` | Francés | mujer |
| `sara` | Italiano | mujer |
| `nicola` | Italiano | hombre |
| `dora-pt` | Portugués de Brasil | mujer |
| `alex-pt` | Portugués de Brasil | hombre |
<!-- fin voces -->

**Palabras sueltas.** Es lo que peor sale: sin una frase alrededor, la voz y el reconocedor fallan más (de cada diez, una o dos salen `mal`). Por orden, prueba:

1. Una frase corta y natural: «It's a sheep.», «The number is thirteen.», «La palabra es… llave.». Las frases salen casi siempre bien a la primera.
2. La palabra y luego la frase: «Umbrella. It's an umbrella.» Es como se hace en los ejercicios de escuchar.
3. Otra voz del mismo idioma, u otra velocidad (0,8 o 1).
4. Con `fonemas`. Para ver los que usa ahora: `$PY tools/sounds/build.py --fonemas emma "sheep"`.
5. Otra palabra.

- Parejas que se parecen (*ship/sheep*, *thirteen/thirty*, caza/casa): solo si `comprobar.py` dice `bien`, porque la gracia está en ese sonido.
- Los números, con letras. Nada de siglas ni de signos raros.
- En español, `dora` y `alex` dicen la c y la z como en casi toda España, pero la diferencia con la s es suave y el reconocedor oye «casa» donde dice «caza»: **no hagas
  preguntas que dependan de distinguir c/z de s**, ni *b* de *v* (en español suenan igual) ni *ll* de *y*.
- El portugués es de Brasil: dilo en la explicación si viene a cuento. No hay voces de otros idiomas.
- Lo que se oye y las opciones: que no se pueda acertar sin escuchar, y que ninguna otra opción valga también.

## `capas`: varias cosas a la vez

```json
"musica-co:dos-voces": { "tipo": "capas", "capas": [ { "tipo": "musica", "instrumento": "flauta", "notas": "do5 mi5 sol5:2" },
                                                    { "tipo": "ritmo", "desde": 1, "fuerza": 0.6, "con": "tambor", "golpes": 3 } ] }
```

Cada capa es una receta de `musica`, `ritmo` o `grabacion`. `desde`: en qué segundo entra. `fuerza`: de 0 a 1. Se comprueba cada capa por separado.

## `musica`: un instrumento toca

```json
"musica:himno-alegria": { "tipo": "musica", "instrumento": "violin", "tempo": 110, "notas": "mi5 mi5 fa5 sol5 sol5 fa5 mi5 re5 do5 do5 re5 mi5 mi5:1.5 re5:0.5 re5:2" },
"musica:acorde-do":     { "tipo": "musica", "instrumento": "piano", "notas": "do4+mi4+sol4:3" },
"musica:sube":          { "tipo": "musica", "instrumento": "flauta", "notas": "do5:0.5 re5:0.5 mi5:0.5 fa5:0.5 sol5:2" },
"musica:suave-fuerte":  { "tipo": "musica", "instrumento": "piano", "notas": "p do4 mi4 sol4 | f do4 mi4 sol4" },
"musica:dos":           { "tipo": "musica", "pausa": 0.4, "partes": [ { "instrumento": "trompeta", "notas": "do4 mi4 sol4:2" }, { "instrumento": "arpa", "notas": "do4 mi4 sol4:2" } ] }
```

- Cada nota: nombre en español + `#` o `b` + octava (`do4` es el do central, el de la primera línea adicional en clave de sol) + `:` y los pulsos que dura (1 si no se pone).
- `-` es un silencio (`-:2`), `+` junta notas en un acorde, `|` no hace nada (para separar compases).
- `p`, `m` y `f` sueltas: a partir de ahí, suave, normal o fuerte. Solo se nota si en el mismo sonido hay de dos clases.
- `tempo`: pulsos por minuto; si no se pone, 100. Un sonido dura como mucho 9 s: unas 12 notas a 100.
- Cada nota dura como mucho unos 3 s.
- **Melodías**: solo tradicionales o de autores muertos hace más de cien años (Beethoven, Mozart, Vivaldi, Bach, Chaikovski, Grieg). «Cumpleaños feliz»,
  sintonías, canciones de películas y himnos modernos, no. Escribe las notas de memoria solo si estás seguro, y ponlas en el registro del instrumento.
- Ojo con las melodías que son la misma: «Twinkle, Twinkle», «Baa, Baa, Black Sheep» y la del abecedario inglés suenan igual.

<!-- instrumentos -->
| `instrumento` | Qué es | Familia | Notas | Se reconoce |
| --- | --- | --- | --- | --- |
| `piano` | El piano | cuerda | do2 a do7 | no |
| `violin` | El violín | cuerda | sol3 a mi7 | sí |
| `viola` | La viola | cuerda | do3 a do6 | sí |
| `violonchelo` | El violonchelo | cuerda | do2 a la4 | sí |
| `contrabajo` | El contrabajo | cuerda | mi1 a sol3 | sí |
| `arpa` | El arpa | cuerda | do2 a sol6 | no |
| `guitarra` | La guitarra española | cuerda | mi2 a si5 | regular |
| `guitarra-electrica` | La guitarra eléctrica | cuerda | mi2 a re6 | regular |
| `bajo` | El bajo eléctrico | cuerda | mi1 a sol3 | sí |
| `banjo` | El banjo | cuerda | do3 a la5 | sí |
| `clave` | El clave | cuerda | fa1 a fa6 | sí |
| `flauta` | La flauta travesera | viento | do4 a do7 | sí |
| `flauta-dulce` | La flauta dulce | viento | do5 a re7 | sí |
| `flautin` | El flautín | viento | re5 a do8 | sí |
| `clarinete` | El clarinete | viento | re3 a la6 | sí |
| `oboe` | El oboe | viento | sib3 a sol6 | no |
| `fagot` | El fagot | viento | sib1 a do5 | no |
| `saxofon` | El saxofón | viento | do#3 a la5 | regular |
| `trompeta` | La trompeta | viento | sol3 a sib5 | sí |
| `trombon` | El trombón | viento | mi2 a sib4 | sí |
| `trompa` | La trompa | viento | si2 a fa5 | no |
| `tuba` | La tuba | viento | mi1 a fa4 | regular |
| `armonica` | La armónica | viento | do4 a do7 | sí |
| `acordeon` | El acordeón | viento | fa3 a la6 | regular |
| `gaita` | La gaita | viento | sol4 a la5 | sí |
| `organo` | El órgano de iglesia | viento | do2 a do7 | sí |
| `xilofono` | El xilófono | percusión | fa4 a do8 | regular |
| `marimba` | La marimba | percusión | do3 a do7 | sí |
| `carillon` | El carillón | percusión | sol5 a do8 | sí |
| `campanas` | Las campanas | percusión | do4 a fa5 | sí |
| `timbales` | Los timbales | percusión | do2 a do4 | sí |
| `caja-musica` | La caja de música | percusión | do4 a do7 | sí |
| `steel-drum` | El tambor metálico del Caribe | percusión | do3 a fa6 | sí |
| `cuerdas` | Los violines de la orquesta | cuerda | do2 a do7 | sí |
| `pizzicato` | El violín pellizcado | cuerda | do2 a do7 | no |
| `celesta` | La celesta | percusión | do4 a do7 | regular |
| `koto` | El koto | cuerda | do3 a do6 | no |
<!-- fin instrumentos -->

«Se reconoce»: si el etiquetador acierta qué instrumento es con su muestra de la biblioteca (es exigente: ni el piano, el arpa o los platillos le bastan, aunque son notas grabadas
de verdad). Para «¿Qué instrumento suena?», usa `instrumento:…`, con los de «sí» o los que cualquiera conoce (piano, guitarra, arpa, saxofón), y no pongas juntos en las opciones dos que se
confunden: viola, violín y violonchelo; trompeta y oboe; trompa, trombón y tuba; clave y guitarra; marimba, xilófono y caja de música; flauta dulce, travesera y flautín; pandereta y cascabeles.
Alguien tocando de verdad: `grabacion:violin-de-verdad`, `grabacion:banjo-de-verdad`, `grabacion:guitarra-electrica-de-verdad` y `grabacion:bateria`.

## `ritmo`: golpes

```json
"ritmo:cinco":     { "tipo": "ritmo", "con": "tambor", "golpes": 5, "cada": 0.6 },
"ritmo:vals":      { "tipo": "ritmo", "con": "tambor", "patron": "Xxx Xxx Xxx", "paso": 0.4 },
"ritmo:eco":       { "tipo": "ritmo", "con": { "x": "tambor", "o": "triangulo" }, "patron": "x.x.o... x.x.o...", "paso": 0.25 }
```

- `golpes` y `cada` (segundos): golpes iguales, para contar. Entre 0,45 y 0,8 s, y hasta 10.
- `patron` y `paso` (segundos por letra): cada letra es un golpe y cada punto, un silencio. Una **mayúscula suena más fuerte** que las minúsculas (para distinguir
  compases de 2, 3 y 4). Los espacios no cuentan. Con `con` como mapa, cada letra es un instrumento.

<!-- golpes -->
| `con` | Qué es | Familia | Se reconoce |
| --- | --- | --- | --- |
| `tambor` | El tambor | percusión | sí |
| `bombo` | El bombo | percusión | sí |
| `caja` | La caja | percusión | sí |
| `bongo` | Los bongós | percusión | sí |
| `platillos` | Los platillos | percusión | no |
| `triangulo` | El triángulo | percusión | sí |
| `pandereta` | La pandereta | percusión | no |
| `cascabeles` | Los cascabeles | percusión | sí |
| `claves` | Las claves | percusión | sí |
| `caja-china` | La caja china | percusión | sí |
| `cencerro` | El cencerro | percusión | regular |
| `gong` | El gong | percusión | sí |
| `darbuka` | La darbuka | percusión | sí |
| `palmada` | Una palmada | cuerpo | sí |
| `silbato` | El silbato | viento | sí |
| `guiro` | El güiro | percusión | no |
<!-- fin golpes -->

## `grabacion`: un sonido de verdad

```json
"grabacion:vaca":          { "tipo": "grabacion", "origen": "vaca" },
"grabacion:tres-ladridos": { "tipo": "grabacion", "origen": ["perro-corto", "perro-corto", "perro-corto"], "pausa": 0.5 },
"grabacion:granja":        { "tipo": "grabacion", "origen": ["gallo", "vaca", "oveja"], "pausa": 0.3 },
"grabacion:tren-largo":    { "tipo": "grabacion", "origen": "tren", "desde": 1, "hasta": 8 }
```

- `origen`: una de la tabla, o varias seguidas (en total, 9 s como mucho). `desde` y `hasta`, en segundos del original, cambian el trozo; al cambiarlo hay que comprobarlo otra vez.
- «El mismo» con un 2 (`vaca-2`) es otra grabación de lo mismo: sirve para no repetir el sonido.
- Las preguntas, sin trampa: que el sonido se distinga bien de las otras opciones (oveja y cabra balan casi igual; el río, la cascada y la lluvia se parecen mucho).

<!-- grabaciones -->
| `origen` | Qué es | Categoría | Dura | La reconoce el etiquetador |
| --- | --- | --- | --- | --- |
| `vaca` | La vaca | animales | 4,0 s | sí |
| `vaca-2` | La vaca (otra) | animales | 2,2 s | sí |
| `caballo` | El caballo | animales | 1,6 s | sí |
| `caballo-trote` | Un caballo al trote | animales | 3,5 s | sí |
| `cerdo` | El cerdo | animales | 2,5 s | sí |
| `oveja` | La oveja | animales | 0,9 s | sí |
| `cabra` | La cabra | animales | 1,0 s | sí |
| `gato` | El gato | animales | 1,0 s | sí |
| `gato-2` | El gato (otro) | animales | 0,8 s | sí |
| `gato-ronroneo` | Un gato ronroneando | animales | 5,0 s | sí |
| `perro` | El perro | animales | 3,0 s | sí |
| `perro-corto` | Un ladrido | animales | 0,5 s | sí |
| `perro-2` | El perro (otro) | animales | 3,0 s | sí |
| `pato` | El pato | animales | 4,0 s | sí |
| `pato-2` | El pato (otro) | animales | 1,1 s | sí |
| `pavo` | El pavo | animales | 3,5 s | sí |
| `gallina` | La gallina | animales | 1,6 s | sí |
| `gallinas` | Las gallinas | animales | 3,2 s | sí |
| `gallo` | El gallo | animales | 2,2 s | sí |
| `gallo-2` | El gallo (otro) | animales | 2,5 s | sí |
| `buho` | El búho | animales | 2,5 s | sí |
| `cuervo` | El cuervo | animales | 0,5 s | sí |
| `pajaros` | Los pájaros | animales | 5,0 s | sí |
| `pajaro` | Un pájaro cantando | animales | 4,0 s | sí |
| `grillo` | El grillo | animales | 4,0 s | sí |
| `abeja` | La abeja | animales | 3,5 s | sí |
| `ballena` | La ballena | animales | 3,5 s | sí |
| `lluvia` | La lluvia | naturaleza | 5,0 s | sí |
| `lluvia-gotas` | Gotas de lluvia | naturaleza | 3,5 s | sí |
| `trueno` | El trueno | naturaleza | 6,0 s | sí |
| `olas` | Las olas del mar | naturaleza | 5,0 s | sí |
| `olas-2` | Una ola | naturaleza | 3,6 s | sí |
| `rio` | El río | naturaleza | 4,0 s | sí |
| `cascada` | La cascada | naturaleza | 3,5 s | regular |
| `fuego` | El fuego | naturaleza | 5,0 s | sí |
| `gotas` | Agua goteando | naturaleza | 3,5 s | sí |
| `reloj` | El reloj | casa | 4,0 s | sí |
| `telefono` | El teléfono | casa | 3,0 s | sí |
| `llamar-puerta` | Llamar a la puerta | casa | 0,8 s | sí |
| `puerta` | Una puerta | casa | 1,8 s | sí |
| `grifo` | El grifo | casa | 3,9 s | sí |
| `cisterna` | La cisterna del váter | casa | 4,1 s | sí |
| `agua-hirviendo` | Agua hirviendo | casa | 4,0 s | sí |
| `teclado` | El teclado del ordenador | casa | 4,0 s | sí |
| `maquina-escribir` | La máquina de escribir | casa | 4,0 s | sí |
| `impresora` | La impresora | casa | 4,0 s | sí |
| `camara-fotos` | La cámara de fotos | casa | 0,9 s | sí |
| `lapiz` | Escribir a lápiz | casa | 4,0 s | sí |
| `cremallera` | La cremallera | casa | 2,5 s | sí |
| `moneda` | Una moneda que cae | casa | 0,6 s | sí |
| `cristal` | Un cristal que se rompe | casa | 1,6 s | sí |
| `llaves` | Las llaves | casa | 5,0 s | sí |
| `papel` | Romper un papel | casa | 3,0 s | sí |
| `martillo` | El martillo | calle | 4,0 s | sí |
| `sierra` | La sierra | calle | 4,0 s | sí |
| `motosierra` | La motosierra | calle | 4,0 s | sí |
| `tren` | El tren | calle | 5,0 s | sí |
| `tren-vapor` | El silbato de un tren de vapor | calle | 2,3 s | sí |
| `metro` | El metro | calle | 5,0 s | sí |
| `coche` | El coche | calle | 5,0 s | sí |
| `claxon` | El claxon de un coche | calle | 2,5 s | sí |
| `autobus` | El autobús | calle | 3,5 s | sí |
| `moto` | La moto | calle | 5,0 s | sí |
| `timbre-bici` | El timbre de una bicicleta | calle | 2,0 s | sí |
| `helicoptero` | El helicóptero | calle | 4,0 s | sí |
| `avion` | El avión | calle | 5,0 s | sí |
| `sirena` | La sirena de la policía | calle | 3,5 s | sí |
| `fuegos-artificiales` | Los fuegos artificiales | calle | 4,5 s | sí |
| `corazon` | El latido del corazón | cuerpo | 4,5 s | sí |
| `estornudo` | Un estornudo | cuerpo | 1,3 s | sí |
| `tos` | La tos | cuerpo | 1,1 s | sí |
| `ronquido` | Un ronquido | cuerpo | 2,1 s | sí |
| `bebe` | Un bebé que llora | cuerpo | 4,0 s | sí |
| `risa` | Una risa | cuerpo | 1,1 s | sí |
| `aplausos` | Los aplausos | cuerpo | 4,0 s | sí |
| `chasquido-dedos` | Chasquear los dedos | cuerpo | 3,0 s | sí |
| `silbido` | Un silbido | cuerpo | 0,6 s | sí |
| `bateria` | Una batería | instrumentos | 4,4 s | sí |
| `violin-de-verdad` | Un violinista tocando | instrumentos | 5,0 s | sí |
| `banjo-de-verdad` | Alguien tocando el banjo | instrumentos | 4,4 s | sí |
| `guitarra-electrica-de-verdad` | Alguien tocando la guitarra eléctrica | instrumentos | 5,2 s | sí |
| `movil-viento` | Un móvil de campanillas al viento | casa | 5,0 s | sí |
| `pasos` | Unos pasos | cuerpo | 3,5 s | sí |
<!-- fin grabaciones -->

El etiquetador las reconoce, y el título del original dice lo mismo. **No hay**, porque no se ha encontrado una buena con licencia libre: lobo, león, elefante, mono, burro, rana, serpiente, gaviota, viento (sí un `movil-viento`), campana de iglesia
(para eso, el instrumento `campanas`) ni castañuelas. Si te hace falta uno, cambia la pregunta: no lo imites con otro.

## Consejos

- La pregunta se tiene que contestar **escuchando**. Si se puede acertar sin oír nada, no vale.
- En `say` va lo que se oye, escrito como en un libro: la frase («How old are you?») o qué suena («Una vaca que muge», «Cinco golpes de tambor»). Solo se enseña después de contestar.
- Que el sonido dure lo justo: lo ideal, de 1 a 5 s. El reloj no empieza hasta que acaba.
- No uses el mismo sonido más de tres veces en un planeta.
- Si cambias una receta, cambia también `say` y la explicación.
- Al acabar: `comprobar.py <planeta>`, `node tools/validate-packs.mjs <planeta>` y, si has quitado sonidos, `build.py --sin-usar` (borra lo que no usa ningún planeta: solo cuando nadie más
  esté escribiendo).
