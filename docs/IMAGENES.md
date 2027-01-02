# Preguntas con imagen

Contrato entre arte, contenido, servidor y cliente. Lo que no dice este documento se decide como en SPEC.md. Público: primaria (6-12 años), español de España.

## 1. Qué hay

1. **Imagen en la pregunta** (`img`): un dibujo grande entre el enunciado y las respuestas. Vale en `multiple` y `truefalse`.
2. **Imágenes en las respuestas** (`oi`): las 4 opciones son dibujos («¿Cuál es la bandera de Italia?», «¿Qué animal pone huevos?»). Solo `multiple`.
   Una pregunta puede llevar una cosa, la otra, o (raro) las dos.
3. **Contenido oficial**: 100 preguntas con imagen por planeta como poco (cuántas hay: docs/SPEC.md §3), además de las de texto. Más en las dificultades bajas, porque quien
   lee despacio es quien más lo nota: las 100 primeras son 40 de Fácil, 30 de Media, 20 de Difícil y 10 de Experto. Mínimo aceptable por planeta: 30/20/15/8.
4. **Los profes** pueden poner imágenes en sus paquetes: fotos suyas o dibujos de la biblioteca del juego.
5. **Fotos de animales de verdad** en Planeta Fauna, con su autor y su licencia (§10).

No cambian: puntos, tiempos, comodines, premios, reglas de los modos ni el formato de las respuestas (`a` sigue siendo 0-3 o booleano).

## 2. Formato de una pregunta

```json
{ "id": "paises-1-101", "d": 1, "t": "multiple", "q": "¿De qué país es esta bandera?",
  "img": "bandera:it", "alt": "Tres franjas verticales: verde, blanca y roja",
  "o": ["Francia", "Italia", "Portugal", "Grecia"], "a": 1, "x": "…" }
{ "id": "paises-1-102", "d": 1, "t": "multiple", "q": "¿Cuál es la bandera de Italia?",
  "oi": ["bandera:fr", "bandera:it", "bandera:pt", "bandera:gr"],
  "o": ["Azul, blanca y roja", "Verde, blanca y roja", "Verde y roja, con un escudo", "Azul y blanca, con una cruz"], "a": 1, "x": "…" }
```

- `img`: referencia (§3). `alt` es obligatorio con `img`: qué se ve, SIN dar la respuesta (lo lee el lector de pantalla). 4-120 caracteres.
- `oi`: 4 referencias distintas, en el mismo orden que `o`. `o` sigue siendo obligatorio: un texto corto de cada imagen (máx. 42). Es la etiqueta
  accesible, lo que sale en informes, CSV y deberes, y el pie que aparece bajo cada imagen AL CORREGIR. Si el nombre delata la respuesta, `o`
  describe lo que se ve (como arriba); si no la delata, el nombre («Gallina»).
- Ficheros: `content/image-questions/<planeta>.json` = `{ "id": "<planeta>", "questions": [...] }`, ids `<planeta>-<d>-<NNN>` desde **101**.
  `content/packs/<planeta>.json` no se toca. El servidor junta los dos al arrancar; que falte el de imágenes no es un error.
- `tools/validate-packs.mjs` valida ambos (también `--file <ruta>` para borradores): formato, mínimos por dificultad, referencias que existen, `alt`,
  enunciados repetidos (en las de imagen se repite legítimamente el enunciado: la clave es enunciado + `img`/`oi`), y entre 0 y 28 % de V/F.

## 3. Referencias y arte (`tools/images/`)

Referencia = `familia:parámetros`, en minúsculas sin tildes (`dibujo:gato`, `reloj:3:30`, `fraccion:3/4:circulo`, `mapa-espana:andalucia`).

- **`tools/images/`** tiene su propio `package.json` (fuera del de la raíz: la imagen de producción no lo instala). Fuentes admitidas, todas de npm y
  con licencia libre: `@iconify-json/fluent-emoji` (MIT, dibujos a color), `@johnmorrisdotca/hata` (MIT, banderas con su proporción real), `world-atlas`/`es-atlas` (mapas), `@iconify-json/game-icons`
  (CC BY 3.0, siluetas). Nada de imágenes de personas reales, marcas ni personajes con derechos. Créditos en `docs/CREDITOS.md` y en la pantalla de Ayuda.
- **Familias** en `tools/images/families/*.mjs`. Cada una exporta `{ id, render(params) → { svg, w, h }, list() → [params…] (las del catálogo), names?(params) → 'nombre en español', help: 'sintaxis y límites' }`.
  `render` lanza un error claro si el parámetro no vale. Determinista.
- **`node tools/images/build.mjs`** junta las referencias usadas en el contenido + la biblioteca del profe, dibuja, optimiza y escribe
  `public/img/q/<hash>.<svg|webp>` (hash opaco de 12 caracteres: el nombre del fichero NO delata la respuesta) y `content/images.json`
  (`{ "<ref>": { "f": "<fichero>", "w": , "h": } }`). Ningún SVG lleva `<title>`, ids con nombres ni comentarios que delaten. Borra los que ya no se usan.
  `--ref <ref> --png <ruta>` pinta uno suelto; `--sheet <familia> <ruta.png>` hace una hoja de contacto con las referencias escritas.
  `--ensayo` hace lo mismo que construir, sin escribir nada fuera de la caché (`tools/images/node_modules/.cache`): dice los errores y el peso. Con todo son minutos: `--ensayo 100` se para a los
  100 segundos y dice con qué `--desde` seguir. Construir de verdad aprovecha esa caché: uno o dos minutos.
- Peso (las fotos de verdad tienen el suyo, §10): objetivo ≤ 15 KB por imagen, máximo 45 KB; si un SVG pasa de 45 KB se rasteriza a WebP (640 px). Total de `public/img/q` ≤ 50 MB sin contar las fotos (45,5 con
  los 36 planetas). Lo que pesa es del disco del servidor: cada partida baja solo sus dibujos (el de ahora y el de la siguiente), y el
  servidor no los guarda en memoria: lee `content/images.json` y sirve el fichero del disco.
- Se ven sobre tarjeta blanca (pregunta) y sobre botón de color claro/blanco (opción), desde 90 px (opción en móvil) hasta 700 px (pizarra). Trazo y
  detalle legibles a 90 px en las que puedan ser opción. Texto dentro del dibujo solo si hace falta (números del reloj), con contornos, no `<text>` con
  tipografías que no estén: en `<img>` no se cargan las fuentes de la página.
- **Flechas de los diagramas**: la punta termina claramente DENTRO de la parte señalada, lejos de los bordes y sin tocar ni tapar otra parte que
  pudiera ser la respuesta (o, si es fina, la parte se resalta en color y las demás se atenúan). Revisados así todos los diagramas, punta a punta: los huesos, los dedos, las uñas, el cuello
  y los nervios del diente se señalan además en color, y lo que es un conjunto (`cuerpo:cabeza`, `relieve:archipielago`) se rodea entero.
- **Catálogo** para quien escribe preguntas: `tools/images/CATALOGO.md` (generado): cada familia, su sintaxis y la lista completa de lo que hay.
- **Biblioteca del profe**: `content/biblioteca.json` = `[{ "ref", "src", "name": "Gato", "tags": ["animal", …], "cat": "Animales" }]`: dibujos y
  banderas (los de `dibujo:` y `bandera:`), más figuras y siluetas sueltas si aportan. **No se publica**: el nombre de
  cada fichero daría la respuesta de muchas preguntas. La da `GET /api/custom-images/library`, solo a cuentas de profe. Ningún fichero de `public/` puede
  relacionar un hash con su nombre o su referencia (lo vigila un test).

### Lo que faltaba por decidir (arte)

- **Flechas de la brújula**: `brujula:<rumbo>` lleva una flecha roja que sale del centro y apunta al rumbo. En los enunciados, «la flecha roja».
- **`grafico:`** admite cifras en los rótulos (`1900=5`) y hasta 13 caracteres; las tildes salen de la lista `TILDES` de `families/datos.mjs` (si falta una palabra, se añade ahí).
- **`cuadricula:50x25:m:agua`** pinta la cuadrícula en azul (piscinas).
- **Preguntas repetidas entre planetas**: el mismo dibujo puede salir en dos planetas si se pregunta otra cosa; el mismo dibujo con la misma idea, no.
- **Banderas** de `hata` y no de `flag-icons`, que las estira todas a 4:3. No hay de Afganistán ni de Siria (han cambiado hace poco o conviven dos), ni de Omán (licencia dudosa), ni de Andalucía,
  Aragón, Asturias, Cantabria, Ceuta y Melilla (el paquete no las trae). `help` avisa de las que son casi iguales: no se ponen juntas.
- **Familias de más**: `mapa-africa:`, `mapa-asia:`, `mapa-america:`, `mapa-oceania:` (como `mapa-europa:`), `forma-pais:` (la silueta de un país) y `sombra:<dibujo>` (la
  sombra de cualquier dibujo, para «¿De quién es esta sombra?»).
- **Mapas**: `mapa-europa:it`, varios con `+` (`mapa-europa:es+pt`) o `mudo`. Los pequeños llevan un aro. `mapa-espana:` admite comunidades sin prefijo (`mapa-espana:andalucia`) y
  `provincia/`, `ciudad/`, `rio/`, `cordillera/`, `mar/` e `isla/`; Canarias va siempre en su recuadro.
- **Territorios en disputa**: no se pueden resaltar Serbia, Israel ni Siria. Crimea va con Ucrania; el Sáhara Occidental sale aparte de Marruecos; Somalilandia y el norte de Chipre,
  sin frontera. No se pregunta por nada de esto.
- **`contar:`**: `7:manzana-roja` (con `:revuelto`, sin orden), `3x4:estrella` (filas × columnas), `8-3:globo` (tachados), `3:pera+4:platano` (2 o 3 grupos), `3de4:galleta` (3 cajas de 4).
- **Mapas y planos de Planeta Brújula** (los de «tocar», docs/MAPAS.md): `plano:<mapa>` y detrás, en cualquier orden, `:si=zona+zona` (en rosa), `:letras=a+b+c+d` (A, B, C y D), `:pin=punto` o `:pin=punto,ne` («Estás aquí», mirando hacia
  ahí), `:ruta=punto+punto` (camino rojo con flecha) y `:mudo` (sin rótulos). Claves: `node tools/images/maps/claves.mjs <mapa>`. Con ellos van `escala:<cm>x<km>`, `simbolo:<nombre>`, `curvas:<forma>` y `perfil:<forma>` (el mismo monte, desde arriba y de lado).
- **Dibujar o cambiar un mapa**: `tools/images/maps/`. Piezas: `_base.mjs` (formas, aros, `labels` para lo que quita `mudo`), `_geo.mjs` y `_espana.mjs` (países y España), `_mundo.mjs` (el mundo entero), `_raster.mjs` (zonas que no están en un atlas: mares, relieve), `_planos.mjs` y
  `_dibujos.mjs` (planos inventados). Después, `node tools/images/maps.mjs` y `tests/unit/mapas-dibujos.test.js`, que mira que nada falte ni se pise, que se pueda tocar a 360 px y que cada ciudad caiga en su zona.
- **Un módulo de familia** puede exportar además `library()` (lo que se ofrece al profe), `group(p)` (apartados del catálogo) y, en `render`, `decimales` (dibujos con coordenadas
  muy pequeñas). Un fichero con varias familias exporta `familias`. Los que empiezan por `_` son utilidades; las listas de nombres están en `tools/images/datos/`.
- **Diagramas** (`planta:`, `organos:`, `volcan:`, `castillo:`…): `familia:parte` pone una flecha; `familia:a+b+c` (hasta cinco), flechas con las letras A, B, C… en ese orden, para
  «¿Qué letra señala el tallo?»; `familia:entero`, sin flechas. Con letras, mejor partes separadas entre sí: si no caben, da error. Las partes del cuerpo se señalan sin lados: nada de «izquierda» o «derecha».
- **Señales de tráfico**: las de España, simplificadas. **Dinero**: monedas y billetes inventados con el color y el valor de los de verdad, sin copiar su diseño.
- **Dibujos ligeros de Planeta Tictac y Planeta Hucha** (`families/relojes.mjs`, `horarios.mjs` y `compras.mjs`): relojes de nueve clases (`reloj-en:`), digitales (`digital-en:`), varios a la vez (`relojes:`), cronómetros, la línea
  del día, saltos de tiempo o de dinero, horarios, hojas de calendario, etiquetas, escaparates, tiques, listas, monederos, huchas, ofertas, paquetes para comparar, ahorro, presupuestos y dinero antiguo. Pesan 2 o 3 KB (≤ 8 KB) porque usan la
  letra de un solo trazo de `_fino.mjs`, los 58 productos de `_productos.mjs` y `lamina()`, que pone una vez las piezas que se repiten. Para lo nuevo, mejor `reloj-en:pared:3:30` (2 KB) que `reloj:3:30` (14 KB).
- **Referencias que no dejan mentir**: `tique:`, `presupuesto:`, `bascula:` y `pago:` hacen ellos la cuenta; un total que no cuadra da error (salvo `:mal`, para buscar el fallo). `hoja-mes:` no deja 31 días en junio. `_` en
  una referencia tapa ese dato con una interrogación.
- **Dibujos de Planeta Probeta** (`families/laboratorio-fuerzas.mjs`, `laboratorio-agua.mjs` y `laboratorio-luz.mjs`): montajes con parámetros (`electrico:`, `imanes:`, `engranes:`, `poleas:`, `tanque:`, `nivel:`, `separar:`,
  `luz:`, `espejos:`, `macetas:`…). Lo que pasa en cada uno lo calcula `_fisica.mjs`, sin dibujar nada, y de ahí salen el dibujo, la versión `:resuelto` y la respuesta: `node tools/images/respuesta.mjs engranes:16-10-12:h`, o
  `--preguntas archivo.json` para verla al lado de cada pregunta. Si algo depende de más cosas (una llave puede ser de latón o de acero), la referencia se niega y dice por qué. Las piezas comunes están en `_laboratorio.mjs`.
- **Dibujos de Planeta Maravilla**: `monumento:` (92), con los nuevos en `families/_monumentos-espana.mjs` y `_monumentos-mundo.mjs`; las piezas que se repiten (sillares, almenas, ojivas, torreones), en `_piedra.mjs`. En
  `_monumentos-fichas.mjs`, y en el catálogo, está de cada uno un `alt` que no lo delata, qué se puede preguntar y con qué hay que tener cuidado; un monumento sin ficha no se puede usar. En `families/arquitectura.mjs`, las partes
  y los estilos (`arco:`, `columna:`, `catedral:`, `templo:`, `puente:`, `mezquita:`, `castillo-dentro:`, `piramide-dentro:`), edificios vistos desde arriba (`desde-arriba:`) y cómo se hace un arco (`obra:arco-1` a `arco-4`);
  en `families/alturas.mjs`, monumentos a escala con sus metros (`alturas:giralda+torre-eiffel`).
- **Dibujos de Planeta Súper** (`families/superheroes-*.mjs`, con las piezas comunes en `_superheroes.mjs`): maniquíes grises sin cara que se visten por piezas (`traje:capa+botas`, `trajes:`, `antes-despues:`), capas y un perchero,
  viñetas nuestras (`comic:`, `historieta:`), signos sueltos, bocadillos raros, líneas y herramientas del cómic (`signo-comic:vena-manga`) y objetos genéricos de sus historias, sin emblemas ni colores de nadie
  (`cosa-heroe:maza`). En los mismos archivos siguen los animales de verdad (`fauna:`) y los carteles y planos (`emergencia:`), que ahora usan Fauna y otros planetas. Nada en el pecho, ni letras, ni trajes rojos y azules, ni antifaces con orejas: no pueden
  recordar a ningún personaje. En una referencia, `,` separa personas, `/` filas y `_` es un hueco.
- **Dibujos de Planeta Hechizo** (`families/magia-ilusiones.mjs`, `magia-trucos.mjs` y `magia-cosas.mjs`; la cuenta, en `_magia.mjs`): ilusiones ópticas (`ilusion:muller-lyer:igual`, `:a`, `:b`…) que miden de verdad lo que dice su respuesta, vasos y bola
  (`cubiletes:3:1:1-3,2-3`; con `x` y `:fin=2`, hacia atrás), naipes propios (`naipe:`, `naipes:`), cuerdas con y sin nudo (`cuerda:`), monedas, tarjetas de números, `mesa-magica:`, el triángulo de ABRACADABRA, juguetes ópticos
  (`optico:`, `folio:`), sombras de manos (`manos:`), objetos sueltos (`hechizo:`) y cosas de historias y de números de magos
  (`cosa-magia:baul-atado`). Casi todas las ilusiones, las cartas y las monedas las usan ahora Vital, Poligonia, Enigma y Númerix. Nada de gafas redondas con cicatriz, bufandas de colores, escudos ni sombreros con cara: no pueden recordar a ningún personaje.
  `tests/unit/imagenes-magia.test.js` mide las ilusiones en el SVG y vuelve a resolver cada truco, esté en el planeta que esté.
- **Dibujos de Planeta Palomitas** (`families/cine-*.mjs`, con las piezas comunes en `_cine.mjs`): gente nuestra (una niña de dos moños, un niño pelirrojo…) vista por la cámara (`plano-cine:`), tiras de película con hueco (`tira-cine:`),
  el rodaje con sus trucos y sus fallos (`rodaje:`), la sala (`sala-cine:`) y animales, decorados y objetos sueltos (`cosa-cine:`). Un animal es el de verdad, nunca el personaje: ni ropa, ni expresión, ni colores de una película.
  `tests/unit/imagenes-cine.test.js` los pinta todos y comprueba que ninguno sobre.
- **Dibujos de Planeta Píxel** (`families/videojuegos-*.mjs`, con las piezas comunes en `_videojuegos.mjs`): aparatos sin marca (`cacharro:`, `partes-de-mando`, `teclas:`), tableros que siguen las reglas de verdad (`tetris:`, `minas:`, `culebra:`,
  `sokoban:`, `burbujas:`, `luces:`, `fichas:`), escenas de juego (`vista:`, `partida:`, `tiro:`, `capas-fondo`) y dibujos a cuadritos (`pixel:`, `pasos`, `cajas-choque`). El muñeco es nuestro, una gota con botas y visera: ni personajes, ni
  logotipos, ni consolas de verdad. `tests/unit/imagenes-videojuegos.test.js` resuelve los tableros y comprueba que su respuesta es la marcada.
- **Dibujos de Planeta Compás** (`families/musica-*.mjs`, con las piezas comunes en `_musica.mjs`): partes de instrumentos señaladas (`parte-musica:`), objetos sueltos (`cosa-musica:`), aparatos de grabar y de tocar (`aparato-musica:`),
  trocitos vistos de cerca (`lupa-musica:`), bailes y fiestas (`danza:`), signos y otras maneras de escribir la música (`partitura:`), ritmos en una línea (`compas:negra+corcheas+…`) y por dónde va la melodía (`camino:`).
  Nadie es una persona de verdad y ninguna partitura copia una obra. `tests/unit/imagenes-musica.test.js` los pinta todos, comprueba que ninguno sobre y suma los pulsos de los ritmos.
- **Dibujos de Planeta Personajes Célebres** (`families/personajes-*.mjs`, con las piezas comunes en `_personajes.mjs`): ningún retrato pretende ser la cara de nadie. Inventos (`invento:`), cosas que llevan el nombre de alguien (`se-llama-asi:`),
  recuerdos (`recuerdo:`), obras y vehículos (`vehiculo:`, `escultura:`, `casa-de-autor:`, `gran-idea:`), ropa en un maniquí (`sombrero:`, `peinado:`, `ropa-de-antes:`), escrituras (`letras-de:`), huellas (`pisadas:`), perros (`perro-de:`),
  estilos de nadar (`nado:`), la primera canasta (`canasta:`), viajes sobre un mapa mudo sin fronteras (`ruta:`) y el mismo gato hecho a la manera de varios artistas (`gato-pintado:`), que no copia ninguna obra.
  `tests/unit/imagenes-personajes.test.js` los pinta todos y comprueba que ninguno sobre.
- **Dibujos de Planeta Golazo** (`families/futbol-*.mjs`, con las piezas comunes en `_futbol.mjs`): el campo a escala visto desde arriba (`campo:`), el balón y la raya (`gol:`), jugadas de fuera de juego (`fuera-de-juego:`), pizarras (`tactica:`), cuadros de copa (`cuadro:`),
  señales de quien arbitra (`gesto:`), jugadas con gente nuestra (`jugada:`), balones de cada época (`balon:`), camisetas lisas, a rayas o a cuadros (`camiseta:`) y botas, suelas y cosas sueltas (`cosa-futbol:`). Nunca un escudo, una marca ni una camiseta oficial.
  `tests/unit/imagenes-futbol.test.js` los pinta todos y comprueba que ninguno sobre.
- **Dibujos de Planeta Libros** (`families/libros-*.mjs`, con las piezas comunes en `_libros.mjs`): partes de un libro (`libro-partes:`), páginas con renglones en vez de texto (`pagina-libro:`), poemas que dibujan con letras sueltas (`caligrama:`),
  imprenta, encuadernación y escritorio (`taller-libro:`), objetos de cuentos y novelas (`cosa-libro:`), sitios y momentos (`escena-libro:`) y novelas contadas en tres viñetas (`tira-libro:`). La gente es inventada: ningún personaje sale como en su portada, su película o sus dibujos.
  `tests/unit/imagenes-libros.test.js` los pinta todos y comprueba que ninguno sobre.
- **Palabras en las referencias**: `_` es un espacio; las tildes salen de las listas `TILDES` (datos.mjs) y `MAS` (_fino.mjs) y de las terminaciones (`-ería`, `-ción`). Si falta una, se escribe con «/» detrás de la letra: `camio/n`, `pin/a`.
- **Cómo de grande queda la letra**: `lamina()` devuelve `letra`, los píxeles de la letra más pequeña en un móvil de 360 px (hueco de 320 × 190). Lo vigila `tests/unit/imagenes-tictac-hucha.test.js`: 10 como mínimo (en las monedas, el «cént.» puede bajar a 8: la cifra y el color bastan).
- **`cadena:`** admite cualquier `dibujo:`; que la cadena sea verdad es cosa de quien la escribe. **`balanza:`** y **`grafico:sectores`** no dejan escribir algo falso (pesos que no cuadran, partes que no suman 100).
- **Biblioteca**: primero `dibujo:`, luego `bandera:` («Bandera de Italia») y `silueta:` («Roble (silueta)»). Quitar algo de aquí rompe los paquetes de profes que lo usen: solo se añade.
- Antes de dibujar por primera vez: `cd tools/images && npm ci --ignore-scripts`. Al añadir o cambiar preguntas con imagen hay que volver a ejecutar `node tools/images/build.mjs`.
- Si falla una sola referencia, `build.mjs` no escribe nada en `images.json` y acaba con error. La caché está en `tools/images/node_modules/.cache`.

## 4. Servidor

- Todo lo que hoy manda al cliente `q` y `options` manda también, si los hay: `image: { src, alt, w, h }` (o `null`) y
  `optionImages: [{ src, w, h } ×4]` (o `null`), estas ya barajadas igual que `options`. Un único sitio construye esos campos (servicio `images`).
  Sitios: partida individual (pregunta, corrección, resumen), repaso, reto diario, sala, clase (proyector y mandos), resultados e informes online,
  deberes (vista previa, partida, resultados por pregunta), paquetes propios (editor, lectura, prueba) y seguimiento.
- Nunca se manda la referencia (`bandera:it`) antes de contestar. Al profe en su editor sí.
- Deberes e informes guardan una copia de la pregunta: guardan `img`, `alt` y `oi`. Los antiguos siguen valiendo (sin imagen).
- Si una imagen ya no existe, `src` es null y el cliente enseña el `alt`/texto; nunca se rompe una partida.
- **Precarga online**: en la cuenta atrás y en la corrección, la sala manda `preload: [src…]` de la SIGUIENTE pregunta (nada más de ella). En individual
  no hace falta: las imágenes oficiales pesan pocos KB.
- `public/img/q/*` se sirve con caché inmutable (el nombre es un hash).

### Lo que faltaba por decidir (servidor)

- **Forma de los campos**: están siempre, `null` si no hay. Con la imagen perdida, `src`, `w` y `h` son `null`. Lo guardado lleva la referencia, no la
  dirección: si un dibujo cambia, los informes viejos enseñan el nuevo. Si se redibuja, cambia el hash y con él la dirección.
- **Al arrancar** se comprueba pregunta a pregunta: la que esté mal, o cuyo dibujo no esté en `images.json`, se salta con un aviso y se juega con las
  demás. Un planeta `imageOnly` al que le queden menos de 30 en alguna dificultad no sale. Los mínimos y los repartos solo los mira `validate-packs.mjs`.
- **`validate-packs.mjs`** da por buena una referencia si está en `images.json` o si `tools/images` la sabe dibujar. Error: `bandera:` fuera de su planeta.
  Avisos (con `--strict` cuentan como errores): por debajo de 40/30/20/10, familias de más del 40 %, imágenes usadas más de 2 veces (en Banderas solo cuentan las de la pregunta: las respuestas repiten banderas a propósito), y `alt` o enunciado con el texto de la respuesta.
- **`preload`** va en `room` (no en `round`) y también en `scoreboard`; `[]` en las demás fases. Van por orden alfabético, para que no se sepa cuál es cuál.
- **Seguimiento**: `hardest` lleva además `a`, para saber cuál de las `optionImages` es la buena.
- **Exportar**: la cabecera `X-Images-Lost` dice cuántas preguntas han perdido alguna imagen en el archivo.
- **Dos preguntas son la misma** en un paquete de profe si coinciden el enunciado y las imágenes.

### Fotos del profe
- `POST /api/custom-images` (solo profe, cuerpo binario `image/jpeg` o `image/webp`, máx. 150 KB) → `{ image: { ref: "foto:<id>", src, w, h } }`.
  El id es aleatorio de 128 bits. Se comprueban la firma y las dimensiones reales (32-1600 px) leyendo la cabecera; el tipo declarado no se cree.
  Se quitan EXIF, XMP y comentarios (una foto de móvil lleva la ubicación). Se guarda en la base de datos (tabla `custom_images`), así entra en la copia.
- `GET /img/foto/<id>`: pública por enlace (los invitados de una clase la necesitan), `nosniff`, `Content-Type` fijo por lo comprobado,
  `Content-Disposition: inline`, CSP `default-src 'none'; sandbox`, caché privada larga.
- Límites: 40 MB por profe, 250 MB en total (el disco es de 1 GB y ahí van también las copias) y límite de frecuencia (120 cada 10 minutos). Mensajes claros al llegar. Antes de decir que no caben se
  hace la limpieza. Las que pesan de más dan 413; las que tardan más de 60 s en llegar se cortan.
- El servidor no abre la imagen: recorre sus trozos y la monta de nuevo solo con los que hacen falta para pintarla (también sin perfil de color). Se
  pierde el giro que apuntan los móviles en EXIF: el navegador la tiene que mandar ya derecha. No valen las animadas ni las CMYK.
- Tampoco se borra una foto mientras la use una partida individual a medias o una sala en marcha.
- Una foto solo se puede usar en un paquete de quien la subió. Se borra cuando ya no la usa ninguna pregunta, deber ni informe (limpieza diaria, con
  24 h de gracia para lo recién subido) y al borrar la cuenta del profe, salvo que siga en deberes o informes de… nadie: al borrar la cuenta se va todo.
- `custom_questions` gana columnas `img`, `alt`, `oi` (migración aditiva). `alt` es opcional para el profe (con dibujos se rellena con su nombre solo si no
  delata: por defecto «Imagen de la pregunta»). En `oi`, el texto de cada opción es opcional: si falta, el nombre del dibujo o «Foto 1»…
  Al jugar, ese «Foto N» se numera por su sitio en la pantalla (`images.optionTexts`), no por el orden en que las puso el profe, que daría una pista.
  Lo guardado, el editor y los informes por pregunta siguen con el número original.
- Exportar a JSON lleva las referencias de la biblioteca; las fotos no viajan y se avisa. CSV: solo texto, y se avisa si había imágenes.
  Importar JSON acepta referencias de la biblioteca y rechaza `foto:` que no sean suyas.

## 5. Cliente

- **Tarjeta de pregunta**: la imagen va bajo el enunciado, centrada, `object-fit: contain`, con hueco reservado (w/h) para que nada salte al cargar.
  A 1366×768 y a 390×844 la pregunta con imagen y las 4 respuestas caben SIN desplazarse (también con texto grande: ahí se admite desplazar poco).
- **Opciones con imagen**: rejilla 2×2 (4 en fila en pantallas anchas y en pizarra si caben mejor), cada una con su forma y color de siempre, que son su
  letra. Todos los estados (elegida, correcta, fallada, eliminada, atenuada) se distinguen. Al corregir aparece el texto `o` debajo.
- **Ampliar**: tocar la imagen de la pregunta la agranda (visor accesible, Escape cierra, el reloj sigue). No en la pizarra, que ya es grande.
- **Pizarra**: la imagen se ve desde el fondo del aula. En los mandos de los alumnos (pantalla del alumno en clase) sale también la imagen, en pequeño.
- **Leer en voz alta**: lee el enunciado; con `oi` no lee las opciones (daría la respuesta o confundiría), dice «Mira las imágenes».
- Si la imagen falla: se enseña el `alt` en su hueco y se puede contestar igual. Sin red ya hay aviso.
- Resúmenes, repaso, informes, deberes y paquetes enseñan las imágenes en miniatura.
- Contraste alto, tipografía para dislexia, movimiento reducido y teclado (1-4) siguen funcionando.
- **Editor de paquetes**: botón «Imagen» en la pregunta y en cada respuesta («Respuestas con imagen»). Dos caminos: «Dibujos del juego» (buscador en
  español, por categorías) y «Subir una foto» (elegir, arrastrar o pegar; en móvil, cámara). Antes de subir se reduce a 1000 px y se convierte
  en el navegador a WebP (o JPEG), bajando calidad hasta caber. Aviso visible: «No subas fotos en las que se reconozca a alumnos».
- Ayuda, Privacidad, README y docs al día: qué se guarda de una foto, quién la ve (quien tenga el enlace o juegue el paquete) y cuándo se borra.

## 6. Contenido: reglas para escribir

- La imagen tiene que HACER FALTA o ayudar de verdad. No vale una pregunta de texto con un adorno al lado.
- Mirar SIEMPRE la imagen dibujada antes de dar la pregunta por buena: que se reconozca, que no admita dos respuestas y que no lleve la solución escrita.
- El dato del dibujo y la respuesta cuadran (reloj, fracciones, cantidades, mapas). Las opciones falsas son creíbles.
- Variedad: ninguna familia pasa del 40 % de las preguntas de imagen de un planeta (salvo que sea su tema), ni la misma imagen más de 2 veces.
- Alrededor del 35-45 % con `oi` en Fácil y Media.
- Fácil: enunciados de menos de 60 caracteres, palabras de 1.º-2.º.
- Nada que cambie con el tiempo, ni territorios en disputa, ni estereotipos.

## 7. Planeta Banderas (decisión del dueño, posterior a lo de arriba)

- Está integrado como el planeta 23: `banderas`, «Planeta Banderas», asignatura «Banderas del mundo», 600 monedas. **Todas las preguntas sobre banderas de
  países van ahí y SOLO ahí.** En los demás planetas no se usa `bandera:` ni en `img` ni en `oi`, ni se pregunta por la bandera de un país
  (quien escriba `geo-mundo`, `geo-espana`, `cultura` o `ingles` usa mapas, monumentos, dibujos…). Las banderas siguen en la biblioteca del profe.
- `banderas` tiene 100 preguntas por dificultad como mínimo, casi todas con imagen. En el manifiesto lleva `"imageOnly": true`: no tiene fichero en
  `content/packs/`, y su `content/image-questions/banderas.json` las lleva numeradas desde 001, con o sin `img`/`oi`.
- **Lo que sí puede estar en otros planetas**: las banderas que no son de un país (la bandera azul de las playas, la de cuadros, la pirata). En
  `banderas` no se repite la misma idea con la misma respuesta.
- **Solo banderas de verdad (criterio del dueño, posterior)**: en `banderas` solo se pregunta por banderas REALES de países, de comunidades autónomas
  de España o de naciones (Escocia, Gales, Inglaterra), y con la bandera dibujada siempre que se pueda (en la pregunta, en las respuestas o en las
  tarjetas). Fuera: banderas y banderines de deporte, playa, carreras y barcos, la blanca y la pirata, el vocabulario (mástil, izar, arriar, driza,
  cantón, vexilología, abanderado, media asta, pabellón) y las generalidades (de qué están hechas, para qué sirven). Sin dibujo solo se quedan las
  que hablan de varias banderas a la vez o en las que el dibujo daría la respuesta.
- **Los números suben solos** (con Banderas): 23 planetas, 230 niveles y 690 estrellas; con Brújula (docs/MAPAS.md), 24, 240 y 720; con Tictac y Hucha, 26, 260 y 780; con Probeta y Maravilla, 28, 280 y 840; con Súper y Hechizo, 30, 300 y 900; con Palomitas y Píxel, 32, 320 y 960; con Compás, Personajes Célebres, Golazo y Libros, 36, 360 y 1080; con Fiesta, cuando se abra su temporada, 37, 370 y 1110. Ningún logro pide «todos los planetas» (el que más, 20 planetas, 20 jefes u 8
  planetas completos), así que nadie pierde ninguno. Quien tenía los 22 pasa a ver «22 de 23», y quien tenía las 660 estrellas, 660 de 690.
- `packs.list()` da `banderas` como uno más: tienda, campaña, salas, clase, deberes, reto diario y panel del profe no distinguen los `imageOnly`.

## 8. Editor de paquetes: lo que se envía y lo que vuelve

- **Pregunta en el editor** (`GET /api/custom-packs/:id`, y la que devuelven alta y cambio): lo de siempre y además `img` (referencia o `null`), `alt` (lo que
  escribió el profe, `''` si nada), `oi` (4 referencias o `null`), y para enseñarlas `image: { src, alt, w, h } | null` y `optionImages: [{ src, w, h } ×4] | null`,
  en el mismo orden que `o`. `image.alt` es el texto que verá el jugador (el del profe o «Imagen de la pregunta»).
- **Cuerpo de alta y cambio**: `img`, `alt`, `oi` opcionales (`null` = sin imagen). Con `oi`, `o` puede traer textos vacíos: los pone el servidor.
- **Errores de campo**: `img`, `alt`, `oi` (falta alguna o están repetidas) y `oi[0]`…`oi[3]` (esa en concreto).
- El editor rellena el texto de una respuesta con el nombre del dibujo al elegirlo (se puede cambiar); con una foto lo deja vacío.
- Exportar una pregunta con fotos: sale sin `img`/`alt`; si alguna de sus `oi` es una foto, sale sin `oi` y se queda con los textos.
- Antes de subir una foto, el editor la enseña ya enderezada y deja girarla. Rechaza con un mensaje claro lo que no es una imagen, lo que pasa de 40 MB, lo que
  mide menos de 32 px y las fotos HEIC si el navegador no sabe abrirlas. El fondo transparente pasa a blanco.
- El orden de los dibujos y de las categorías en el selector es el de `content/biblioteca.json`. Una imagen no se puede repetir en dos respuestas.

## 9. Pantallas de juego: decisiones

- **Reparto**: en pantallas anchas y bajas (hasta unos 900 px de alto: portátiles, tabletas) la pregunta con imagen va a la izquierda y las respuestas apiladas
  a la derecha, porque sobra ancho y falta alto. En la pizarra, igual con cualquier alto. En pantallas grandes y en móvil, la imagen encima.
- **Opciones con imagen**: 4 en fila a lo ancho, 2×2 en móvil. Si la pregunta lleva también imagen, 2×2 a su derecha.
- **Al corregir** la imagen encoge y se desliza para dejar sitio a la explicación: nada se desplaza ni a 1366×768 ni a 390×844.
- **Visor**: con él abierto las teclas 1-4 no contestan. Se cierra solo al contestar o al acabarse el tiempo.
- **Sin explicación** (paquetes de profe): al corregir no sale la caja de «¿Sabías que…?»; si se falla, solo «¡Casi!».
- **Lupa y altavoz**: la lupa se aparta del dibujo todo lo que deja el hueco de la tarjeta, para no tapar cifras ni letras; con el altavoz, la tarjeta
  guarda sitio abajo en móvil para que no pise la última línea.
- **Pantallas bajas** (portátil con la barra del navegador, unos 650 px; pizarra de portátil): cada respuesta de texto ocupa lo que pide, no filas iguales.
  Con letra grande o para dislexia, la corrección larga puede necesitar desplazarse; «Siguiente» se queda siempre a la vista.
- **Descarga que falla**: sale el texto alternativo en el mismo hueco y se prueba una vez más a los 1,2 s; si llega, sustituye al texto.
- **Mismo estilo en las cuatro opciones**: las fases de la Luna, siempre de `luna:` (con un `dibujo:` mezclado se adivina); por eso se acepta su aviso de uso repetido.
- **Precarga**: `room.preload` en la instantánea de la sala; la usan la pizarra y los mandos.
- **Tutorial**: no cambia; las imágenes se explican en Ayuda, donde también están los créditos (los mismos de `docs/CREDITOS.md`).

## 10. Fotos de animales de verdad (`real:`)

Planeta Fauna lleva, además de dibujos, fotos de animales. Son oficiales y no tienen nada que ver con las `foto:` de los profes: estas están en el repositorio, con autor y licencia.

- **Qué hay**: 142 preguntas de Fauna con 214 recortes (7,6 MB). 123 son nuevas (701 en adelante: 47 de Fácil, 43 de Media, 21 de Difícil y 12 de Experto) y 19 ya estaban y han cambiado su dibujo por una foto, con el mismo id. Las huellas, las partes y los esquemas siguen siendo dibujos.
- **De dónde**: de la colección abierta de [iNaturalist](https://www.inaturalist.org). Solo CC0, CC BY y CC BY-SA, leídas en la ficha de **cada foto** (la de la observación puede ser otra). Nada con NC ni ND, ni con dudas. La observación, de grado de investigación.
- **Qué vale**: nítida, el animal grande y claro; sin sangre, caza, cadáveres, heridas, apareamiento, jaulas tristes, personas reconocibles, marcas de agua ni letreros. Se mira siempre ya recortada, y la especie se contrasta con sus rasgos.
- **Ficheros**: `tools/images/fotos/<id>.webp` (4:3, ya recortada y reducida) y `<id>.json` (su ficha). El id sale del número de la foto y no dice nada; otro recorte de la misma lleva `-2`. No se guarda el original: la ficha dice de dónde salió y qué trozo es.
  `{ observacion, foto, atribucion, autor, licencia, enlaceLicencia, cambios, especie, cientifico, wikipedia, recorte }`. `atribucion` es la frase de iNaturalist, tal cual, y de ella salen `autor` y `licencia`.
- **Versión de la licencia**: la ficha dice «CC BY» sin número, y así se enseña. El enlace es el de la 4.0. Si se confirma otra, se cambia en un solo sitio (`LICENCIAS`, en `families/real.mjs`) y se rehacen las fichas.
- **Peso**: la de una pregunta, hasta 800 px y unos 60 KB; la de una respuesta, 480 px y unos 30 KB (`--opcion`). Ninguna pasa de 90 KB, y todas juntas, de 8,5 MB. `public/img/q`, con ellas, ≤ 58 MB.
- **Preparar una**: `node tools/images/foto.mjs --original ruta.jpg --recorte x,y,ancho --datos ficha.json`, con `{ "linea", "especie", "wikipedia" }`; `linea` es «id ext licencia medidas | especie | atribución | observación». `--hoja ruta.png` las junta para mirarlas.
- **Llevarlas al juego**: `node tools/images/build.mjs --fotos` (unos segundos, no redibuja nada). Escribe `public/img/q/<hash>r.webp`, `content/images.json`, el catálogo, la tabla de `docs/CREDITOS.md` y dos ficheros públicos, para que ninguno diga qué animal hay en cada imagen:
  `public/img/fotos.json` (fichero → autor y licencia, sin decir qué es) y `public/img/fotos-lista.json` (para la Ayuda: especie, página, autor y licencia, sin decir qué fichero es). La «r» del nombre solo dice que es una foto. Quien busque a propósito en los dos puede atar cabos por el autor; jugando no se ve nada.
- **Por lotes**: `node tools/images/unir-fotos.mjs --comprobar lote…` revisa carpetas con `preguntas.json`, `cambios.json` y `fotos/`; sin `--comprobar`, las une a `content/image-questions/animales.json`.
- **Preguntas**: en el mismo archivo que las demás, con ids desde el **701** en cada dificultad (pueden faltar números en medio). Del 701 en adelante solo van las de fotos. En `oi`, o las cuatro son fotos o ninguna: mezcladas, se adivina. No cuentan para el tope por familia.
- **En pantalla**: la de la pregunta se ve entera; la de una respuesta llena su botón y pierde los bordes (en un móvil queda a la vista algo más del 60 % del centro): lo importante, en medio. La de la pregunta se amplía como un dibujo.
- **De quién es** se dice en pequeño sobre la foto, y solo después de contestar (`public/js/ui/credit.js`): antes sería una pista y distrae. Todas juntas, en Ayuda › Familias y profes y en `docs/CREDITOS.md`.
- **No están en la biblioteca del profe**, así que no se pueden usar en paquetes propios.
- Pruebas: `tests/unit/imagenes-reales.test.js` y `tests/integration/fotos-reales-navegador.test.js`.
