# Tocar el mapa y Planeta Brújula

Contrato entre contenido, mapas, servidor y cliente. Un tipo de pregunta nuevo, `t: "tap"`: se ve un mapa o un plano y se contesta tocando un sitio. Se suma a los
de docs/FORMATOS.md y sigue sus reglas en todo lo que aquí no se diga. Planeta que lo estrena: **Planeta Brújula** (`mapas`, «Mapas y orientación», puesto 24).

Fuentes únicas: `shared/formats.js` (tipos, tiempos, capacidad, forma de la pregunta, `answerText`), `shared/maps.js` (dónde se ha tocado, flechas, claves y números, frase
de la corrección, comprobación de archivos) y `tools/images/maps/claves.mjs` (lista cerrada de mapas, zonas y nombres). Nadie copia sus reglas en otro sitio.

## 1. Las tres reglas que mandan

1. **Se guarda con claves, se manda con números.** En el contenido, los deberes y los informes una zona es su clave (`aragon`). Hacia el navegador es un número (`8`), y su nombre solo
   viaja al corregir. El único sitio que traduce es `server/services/maps.js`.
2. **Los números no cambian nunca.** Una partida a medias los tiene guardados. El constructor respeta los que ya hay en `content/maps.json`; una clave publicada no se quita ni se cambia.
3. **Un mapa es cualquier dibujo con zonas.** Nada de este contrato sabe de países: el cuerpo humano o el sistema solar serán un archivo más en `tools/images/maps/`.

## 2. Contenido

| Qué | Dónde | Cuántas en Brújula | Ids |
|---|---|---|---|
| Elegir (`multiple`, `truefalse`) con un mapa o plano dibujado | `content/image-questions/mapas.json` | 200, 50 por dificultad | `mapas-<d>-001` a `050` |
| Unir, ordenar y escribir, con algún dibujo | `content/format-questions/mapas.json` | 80, 20 por dificultad: 10 de unir y 10 entre ordenar y escribir | `mapas-<d>-201` a `220` |
| Tocar | `content/map-questions/<planeta>.json` | 200, 50 por dificultad | `<planeta>-<d>-401` a `450` |

Cualquier planeta puede tener su `map-questions`; fuera de Brújula no hay mínimo. En el manifiesto, Brújula lleva `"imageOnly": true, "maps": true`:

```json
{ "id": "mapas", "order": 24, "name": "Planeta Brújula", "subject": "Mapas y orientación", "description": "Mapas, planos, rumbos, escalas y tesoros. ¡Se contesta tocando el mapa!", "emoji": "🧭", "colors": ["#2EC4B6", "#1B4965", "#FFD166"], "style": "continents", "unlock": { "type": "coins", "price": 600 }, "imageOnly": true, "maps": true }
```

**La entrada no se añade hasta que estén los tres archivos**: sin ellos el planeta no carga y fallan los recuentos.

### Tocar

```json
{ "id": "mapas-1-401", "d": 1, "t": "tap", "q": "Toca Galicia.", "map": "espana-comunidades", "a": ["galicia"], "x": "Galicia está en la esquina de arriba a la izquierda: al noroeste." }
{ "id": "mapas-2-402", "d": 2, "t": "tap", "q": "Toca una comunidad que tenga frontera con Portugal.", "map": "espana-comunidades", "a": ["galicia", "castilla-y-leon", "extremadura", "andalucia"], "x": "Con Portugal tienen frontera Galicia, Castilla y León, Extremadura y Andalucía." }
{ "id": "mapas-1-404", "d": 1, "t": "tap", "q": "Acabas de entrar en el cole. Toca el sitio que tienes a tu izquierda.", "map": "cole", "a": ["biblioteca"], "pin": "entrada", "look": "e", "x": "Al entrar miras hacia el gimnasio, y a tu izquierda queda la biblioteca." }
```

- `q`: hasta 110 caracteres. `x`: hasta 180. No lleva `o`, `img`, `alt`, `snd` ni `say`.
- `map`: id de la lista cerrada (§4). `a`: **siempre una lista** de claves; vale tocar cualquiera. No pueden valer todas las del mapa.
- `pin` (opcional): chincheta «Estás aquí» en un punto del mapa o en el centro de una zona. `look` (opcional, solo con `pin`): hacia dónde se mira: `n ne e se s so o no`.
- Si valen varias, el enunciado dice «toca **una** comunidad que…», y `a` las lleva **todas** (si falta una, se castiga un acierto).
- El enunciado tiene que entenderse sin ver el mapa, y no puede depender de un color («la zona roja»).
- **Errores del validador**: mapa, zona o punto que no están en la lista; id por debajo del 401; enunciado repetido en el mismo mapa y desde el mismo sitio. **Avisos**: mapa fuera de sus
  dificultades, más de 10 del mismo mapa o más de 2 con la misma respuesta en una dificultad, y mapa aún sin dibujar.
- Un borrador se comprueba con `node tools/validate-packs.mjs --file <ruta>`, aunque el mapa no esté dibujado.

### Elegir, unir, ordenar y escribir

Las formas son las de docs/IMAGENES.md §2 y docs/FORMATOS.md §1. Aquí todas llevan un mapa o un plano: `img`, `oi` o dibujos en las tarjetas. Para dibujar los mapas de este contrato está la familia `plano:` (§5).

```json
{ "id": "mapas-2-007", "d": 2, "t": "multiple", "q": "¿Qué letra está en la casilla B4?", "img": "plano:isla-tesoro:letras=b4+d2+c5+e3", "alt": "Isla con una cuadrícula y cuatro letras: A, B, C y D.", "o": ["La A", "La B", "La C", "La D"], "a": 0, "x": "Columna B, fila 4: ahí está la letra A." }
{ "id": "mapas-3-204", "d": 3, "t": "match", "q": "Une cada símbolo del mapa con lo que significa", "l": ["Símbolo 1", "Símbolo 2", "Símbolo 3", "Símbolo 4"], "li": ["simbolo:camping", "simbolo:mirador", "simbolo:hospital", "simbolo:gasolinera"], "r": ["Camping", "Mirador", "Hospital", "Gasolinera"], "x": "La leyenda explica qué quiere decir cada símbolo del mapa." }
{ "id": "mapas-2-213", "d": 2, "t": "order", "q": "Sigue la ruta y ordena los sitios por los que se pasa", "img": "plano:cole:ruta=entrada+pasillo-oeste+pasillo-centro+pasillo-este", "alt": "Plano del cole con una línea roja que sale de la entrada.", "o": ["Entrada", "Puerta de la biblioteca", "Puerta de música", "Gimnasio"], "x": "La línea va siempre hacia el este: del oeste del plano al gimnasio." }
{ "id": "mapas-4-216", "d": 4, "t": "write", "q": "La escala es 1 cm = 10 km y los dos pueblos están a 4 cm. ¿A cuántos kilómetros están?", "kind": "number", "unit": "km", "a": "40", "img": "escala:4x10", "alt": "Dos pueblos separados por 4 cuadros y una barra de escala.", "x": "Cada centímetro son 10 km: 4 × 10 = 40 km." }
```

**No se repite** una idea que ya esté en geo-espana o geo-mundo, ni las de coordenadas, escalas o planos de los demás planetas. En la duda, se busca en `content/`.

## 3. Los dos archivos de un mapa

### Lo que baja el navegador: `public/maps/<huella>.json`

La huella son 12 cifras hexadecimales de su contenido. Se sirve con caché inmutable, como `/img/q`. **No dice cómo se llama ninguna zona.**

```json
{ "v": 1, "w": 640, "h": 520, "compass": true, "alt": "Mapa de España partido en comunidades autónomas, sin nombres…", "under": "<path …/>", "over": "",
  "zones": [ { "n": 8, "d": "M402.1,81.3L…Z", "x": 403.4, "y": 155.9, "r": 41.2, "fill": "#FFF7E2", "say": "sin mar, al norte", "to": [5, 9, 14, 7] } ] }
```

| Campo | Qué es |
|---|---|
| `w`, `h` | Medidas del dibujo. Entre 320×240 y 1000×1000; mejor 640×480 (cabe en un móvil y en 1366×650) |
| `compass` | `true`: el norte está arriba, y las posiciones se dicen «al norte»; si no, «arriba» |
| `alt` | Qué se ve, sin decir nada que sea una respuesta |
| `under`, `over` | Adornos en SVG, por debajo y por encima de las zonas (mar, vecinos, recuadro de Canarias, rosa de los vientos, rótulos). Solo formas: `layerErrors()` no deja pasar textos, enlaces, clases, eventos ni comentarios. Los rótulos son trazados |
| `zones` | En orden de lectura: es también el orden del teclado |
| `n` | Número opaco. No tiene por qué ir seguido |
| `d` | Solo `M`, `L` y `Z` en coordenadas absolutas. Los agujeros cuentan (par-impar: `fill-rule="evenodd"`) |
| `x`, `y`, `r` | Centro (ahí va el nombre al corregir) y radio del mayor círculo que cabe alrededor |
| `line`, `w` | La zona es una línea (río, ecuador, calle): no se rellena, y mide `w` de ancho para el dedo |
| `ring` | Radio del aro que se dibuja alrededor de las muy pequeñas (Ceuta, Luxemburgo). Tocar dentro del aro vale, también por encima del país grande que hay debajo: gana la zona cuyo centro queda más cerca |
| `fill` | Color de reposo. Sin él, la zona es transparente (casillas de una cuadrícula) |
| `say` | Lo que oye quien no ve: «sin mar, al norte». Nunca el nombre, salvo en los mapas con rótulos (`told`) |
| `to` | Número al que llevan las flechas ↑ → ↓ ←; 0 = no hay |

### Lo que solo lee el servidor: `content/maps.json`

```json
{ "espana-comunidades": { "f": "8b80dc3a1e52.json", "w": 640, "h": 520, "compass": true, "name": "Comunidades y ciudades autónomas", "what": "comunidad autónoma",
    "zones": { "aragon": { "n": 8, "name": "Aragón", "x": 403.4, "y": 155.9 } }, "points": { "entrada": [44, 160] }, "told": true } }
```

`points` y `told` faltan si no hacen falta. **`told`**: los rótulos se ven en el dibujo (leer el plano es parte del juego), así que `say` los puede leer. Los nombres van como dentro de una frase: «la biblioteca», «el Ebro»,
«Aragón», «los Países Bajos»; quien los pinta sueltos pone la primera letra en mayúscula (`answerText` y `verdictText` ya lo hacen).

**Lo que sí se puede saber y no importa**: quien mire el archivo del mapa ve formas y números, igual que en la pantalla. Con conocimientos de geografía se puede acertar; para eso es el juego. Lo que no puede haber es un sitio donde **ponga** la respuesta.

## 4. Lista cerrada de mapas

La lista que manda, con todas las claves y los nombres, es `tools/images/maps/claves.mjs`. Para verla: `node tools/images/maps/claves.mjs` (con un mapa detrás, sus claves y nombres). Aquí, para qué sirve cada uno y **qué hay dibujado
en los inventados**: quien escribe se fía de esto antes de que estén hechos, y quien dibuja lo respeta. Cambiarlo es cambiar el contrato.

Dificultades: 1 Fácil, 2 Media, 3 Difícil, 4 Experto.

| Mapa | Qué es | Para | Zonas | Claves |
|---|---|---|---|---|
| `espana-comunidades` | Comunidades y ciudades autónomas | 1, 2, 3, 4 | 19 | andalucia aragon asturias canarias cantabria castilla-y-leon castilla-la-mancha cataluna comunidad-valenciana extremadura galicia islas-baleares la-rioja madrid murcia navarra pais-vasco ceuta melilla |
| `espana-provincias` | Provincias | 3, 4 | 50 | el nombre sin tildes ni artículo: `node tools/images/maps/claves.mjs espana-provincias` |
| `espana-vecinos` | España, sus vecinos y sus mares | 1, 2 | 8 | espana portugal francia andorra marruecos mar-cantabrico mar-mediterraneo oceano-atlantico |
| `espana-rios` | Ríos de España | 2, 3, 4 | 9 | mino duero tajo guadiana guadalquivir ebro jucar segura turia |
| `espana-relieve` | Montañas y llanuras de España | 3, 4 | 12 | pirineos cordillera-cantabrica sistema-iberico sistema-central montes-de-toledo sierra-morena cordilleras-beticas macizo-galaico meseta-norte meseta-sur valle-del-ebro valle-del-guadalquivir |
| `espana-ciudades` | Ciudades de España | 2, 3, 4 | 24 | a-coruna santiago-de-compostela oviedo santander bilbao pamplona logrono zaragoza barcelona valladolid madrid toledo merida valencia alicante murcia sevilla malaga almeria palma las-palmas-de-gran-canaria santa-cruz-de-tenerife ceuta melilla |
| `islas-canarias` | Islas Canarias | 2, 3, 4 | 7 | el-hierro la-palma la-gomera tenerife gran-canaria fuerteventura lanzarote |
| `islas-baleares` | Islas Baleares | 2, 3, 4 | 4 | mallorca menorca ibiza formentera |
| `europa` | Países de Europa | 2, 3, 4 | 41 | el nombre sin tildes ni artículo: `node tools/images/maps/claves.mjs europa` |
| `europa-de-cerca` | El centro y el oeste de Europa, de cerca | 3, 4 | 22 | alemania andorra austria belgica croacia dinamarca eslovenia espana francia irlanda italia liechtenstein luxemburgo monaco paises-bajos polonia portugal reino-unido republica-checa san-marino suiza ciudad-del-vaticano |
| `europa-rios` | Ríos de Europa | 3, 4 | 12 | danubio rin volga loira sena rodano po elba vistula tamesis tajo dnieper |
| `europa-mares` | Mares de Europa | 2, 3, 4 | 10 | oceano-atlantico mar-mediterraneo mar-del-norte mar-baltico mar-negro mar-caspio mar-adriatico mar-egeo mar-cantabrico oceano-artico |
| `mundo-continentes` | Continentes y océanos | 1, 2 | 11 | africa america antartida asia europa oceania oceano-atlantico oceano-pacifico oceano-indico oceano-artico oceano-antartico |
| `mundo-paises` | Países grandes y conocidos del mundo | 2, 3, 4 | 49 | el nombre sin tildes ni artículo: `node tools/images/maps/claves.mjs mundo-paises` |
| `mundo-lineas` | Las líneas imaginarias del mundo | 3, 4 | 6 | ecuador tropico-de-cancer tropico-de-capricornio circulo-polar-artico circulo-polar-antartico meridiano-de-greenwich |
| `mundo-coordenadas` | Latitud y longitud | 4 | 55 | `60n-150o`…`60s-150e`, cada 30° (`30n-60e`, `0-0`) |
| `america-del-norte` | América del Norte, América Central y el Caribe | 3, 4 | 14 | canada estados-unidos mexico guatemala belice el-salvador honduras nicaragua costa-rica panama cuba jamaica haiti republica-dominicana |
| `america-del-sur` | América del Sur | 2, 3, 4 | 12 | colombia venezuela guyana surinam ecuador peru brasil bolivia paraguay uruguay chile argentina |
| `africa` | Países de África | 3, 4 | 49 | el nombre sin tildes ni artículo: `node tools/images/maps/claves.mjs africa` |
| `asia` | Países de Asia | 3, 4 | 31 | el nombre sin tildes ni artículo: `node tools/images/maps/claves.mjs asia` |
| `rosa-vientos` | Rosa de los vientos | 1, 2, 3 | 8 | n ne e se s so o no |
| `rosa-16` | Rosa de los vientos de 16 rumbos | 4 | 16 | n nne ne ene e ese se sse s sso so oso o ono no nno |
| `prado` | El prado del árbol (con rótulos) | 1, 2 | 9 | arbol molino iglesia pozo puente granja tienda-de-campana lago cueva |
| `clase` | La clase desde arriba (con rótulos) | 1, 2 | 15 | pizarra escritorio puerta ventana rincon-de-lectura perchero ordenador papelera pecera mesa-1 mesa-2 mesa-3 mesa-4 mesa-5 mesa-6 |
| `cole` | El plano del cole (con rótulos) | 1, 2, 3 | 12 | biblioteca patio comedor gimnasio clase-de-1 clase-de-2 clase-de-3 sala-de-musica secretaria banos pasillo huerto |
| `habitacion` | Mi habitación desde arriba (con rótulos) | 1 | 10 | cama armario mesa silla mesilla ventana puerta estanteria alfombra caja-de-juguetes |
| `casa` | El plano de la casa (con rótulos) | 1, 2 | 8 | cocina salon bano dormitorio-grande dormitorio-pequeno recibidor pasillo terraza |
| `zoo` | El plano del zoo (con rótulos) | 1, 2 | 12 | leones jirafas elefantes monos pinguinos osos cocodrilos loros delfines tienda cafeteria banos |
| `parque` | El parque (con rótulos) | 1, 2 | 10 | tobogan columpios arenero fuente estanque quiosco pista-de-patinaje merendero roble escenario |
| `barrio` | El barrio (con rótulos) | 2, 3, 4 | 12 | cole panaderia farmacia parque biblioteca mercado cine ayuntamiento museo hospital polideportivo estacion |
| `barrio-calles` | Las calles del barrio (con rótulos) | 2, 3 | 5 | calle-de-la-luna calle-del-sol calle-de-la-estrella calle-mayor calle-del-rio |
| `callejero` | Callejero con cuadrícula | 2, 3, 4 | 48 | `a1`…`h6` |
| `metro` | El plano del metro (con rótulos) | 2, 3, 4 | 15 | puerto faro plaza-mayor museo estadio aeropuerto molino mercado teatro universidad hospital playa zoo rio jardin-botanico |
| `isla-tesoro` | La isla del tesoro | 1, 2, 3 | 36 | `a1`…`f6` |
| `puntos-ejes` | Puntos con coordenadas | 3, 4 | 49 | `0-0`…`6-6` (`3-4` = 3 a la derecha y 4 hacia arriba) |
| `senderos` | El mapa de senderos (con rótulos) | 2, 3, 4 | 10 | refugio camping fuente mirador ermita puente cascada cueva aparcamiento embarcadero |
| `mapa-tiempo` | El mapa del tiempo | 1, 2, 3 | 10 | galicia cantabrico pirineos castilla-y-leon madrid-y-la-mancha cataluna levante andalucia baleares canarias |
| `curvas-nivel` | Curvas de nivel | 3, 4 | 8 | cima-mas-alta cima-mas-baja ladera-empinada ladera-suave collado valle-del-rio lago pueblo |
| `ruta-coche` | La ruta en coche (con rótulos) | 3, 4 | 10 | villarroble puentenuevo fuenteclara montealto rioclaro castilviejo valdeolmos marazul torreluna penablanca |

### Qué hay en los planos inventados

Arriba es el norte cuando el mapa tiene `compass`; si no, se dice «arriba».

- **clase**. Arriba, en el centro, la pizarra; a su izquierda, el ordenador, y a su derecha, el escritorio. Pared izquierda: la ventana. Pared derecha: el perchero y, más abajo, la puerta, con la papelera al lado. Abajo a la izquierda, el rincón de lectura; abajo
  en el centro, la pecera. Mesas en dos filas: delante (cerca de la pizarra), 1, 2 y 3 de izquierda a derecha; detrás, 4, 5 y 6.
- **cole** (dibujado). Un pasillo de oeste a este. Al norte del pasillo, de oeste a este: biblioteca, clase de 1.º, clase de 2.º, clase de 3.º. Al sur: secretaría, baños, música, comedor. Al final del pasillo, al este, el gimnasio.
  Más al sur, fuera: el huerto (oeste) y el patio (este). La entrada está al oeste. Puntos: `entrada`, `pasillo-oeste`, `pasillo-centro` (entre baños y música), `pasillo-este`, `patio-centro`.
- **habitacion**. Arriba, de izquierda a derecha: cama, mesilla, ventana, mesa (con la silla justo debajo). Derecha: el armario; abajo a la derecha, la puerta. En el centro, la alfombra. Izquierda: la estantería; abajo a la izquierda, la caja de juguetes.
- **casa**. Un pasillo de lado a lado. Arriba, de izquierda a derecha: cocina, salón, terraza (a la terraza se sale por el salón). Abajo: dormitorio pequeño, recibidor, baño, dormitorio grande. La puerta de la calle está abajo y da al recibidor.
- **zoo**. Cuatro columnas y tres filas, con un camino de norte a sur por el centro. Fila norte, de oeste a este: osos, jirafas | elefantes, leones. Fila del medio: monos, loros | cafetería, cocodrilos. Fila sur: baños, tienda | delfines, pingüinos. Entrada,
  al sur del camino. `cruce-sur` está entre la fila sur y la del medio; `cruce-norte`, entre la del medio y la norte.
- **parque**. En el centro, el estanque. Norte: quiosco; noreste: escenario; este: pista de patinaje; sureste: columpios; sur: fuente; suroeste: arenero; oeste: merendero; noroeste: tobogán. El roble, entre el estanque y el merendero. Una puerta en cada lado.
- **prado**. El árbol en el centro. Norte: molino; noreste: iglesia; este: pozo; sureste: puente; sur: granja; suroeste: tienda de campaña; oeste: lago; noroeste: cueva.
- **barrio** y **barrio-calles**. Cuatro columnas y tres filas de manzanas; cada una mide 100 m de lado (lo dice la barra de escala). Norte: cole, panadería, farmacia, parque. Medio: biblioteca, mercado, cine, ayuntamiento. Sur: museo, hospital, polideportivo, estación.
  Calles de norte a sur, de oeste a este: Luna, Sol, Estrella. De oeste a este: calle Mayor (entre la fila norte y la del medio) y calle del Río (entre la del medio y la sur). Cruces `x1-y1` (Luna con Mayor) a `x3-y2` (Estrella con Río). `puerta-del-cole` y
  `puerta-del-mercado` dan a la calle Mayor; `puerta-de-la-estacion`, a la del Río.
- **callejero**. Columnas A-H de oeste a este, filas 1-6 de norte a sur. Museo e1, estadio h1, colegio b2, hospital g2, ayuntamiento c3, biblioteca f3, parque d4, cine g4, mercado c5, estación a5, piscina h5, polideportivo b6. Con dibujos y sin nombres. En las demás, casas.
- **metro**. L1 (roja, con un 1): Puerto, Faro, Plaza Mayor, Museo, Estadio, Aeropuerto. L2 (azul, con un 2): Molino, Mercado, Plaza Mayor, Teatro, Universidad, Hospital. L3 (verde, con un 3): Playa, Zoo, Mercado, Río, Museo, Jardín Botánico.
  Transbordos: Plaza Mayor (1-2), Mercado (2-3), Museo (1-3).
- **isla-tesoro**. Columnas A-F de oeste a este, filas 1-6 de norte a sur; las letras arriba y los números a la izquierda. Barco pirata a1, faro c1, ballena f1, cabaña b2, montaña d2, cascada e2, lago c3, volcán e3, palmera b4, puente c4, cueva d4,
  calavera f4, cangrejo a5, hoguera c5, tesoro (una X roja) e5, tortuga d6, ancla f6. En las demás no hay nada (arena, bosque o mar).
- **puntos-ejes**. Ejes con números del 0 al 6, los dos hacia fuera desde la esquina de abajo a la izquierda. Primero la derecha, luego hacia arriba. Con dibujos en (1, 1) casa, (4, 2) árbol, (2, 5) barco, (5, 5) estrella, (0, 3) globo, (6, 0) perro, (3, 3) flor.
- **senderos**. Cuadrícula de 8 × 6 km; cada cuadro, 1 km. En (km al este, km al norte) desde la esquina suroeste: aparcamiento (1, 1), camping (3, 1), puente (5, 1), embarcadero (7, 1), fuente (1, 3), ermita (4, 3), cueva (6, 3), refugio (4, 5), mirador (6, 5), cascada (7, 5).
  Sendero rojo: aparcamiento, fuente, ermita, refugio (2 + 3 + 2 = 7 km). Azul, a rayas: aparcamiento, camping, puente, embarcadero (6 km). Verde, a puntos: ermita, cueva, mirador, cascada (5 km). Sin rótulos: cada sitio es un símbolo, explicado en la leyenda.
- **mapa-tiempo**. Galicia, lluvia, 11°; Cantábrico, lluvia, 12°; Pirineos, nieve, −3°; Castilla y León, niebla, 4°; Madrid y La Mancha, nubes, 9°; Cataluña, viento, 14°; Levante, sol, 18°; Andalucía, sol, 20°; Baleares, tormenta, 16°; Canarias, sol, 23°. Con leyenda.
- **curvas-nivel**. Una curva cada 100 m, con su cota. Al oeste, la cima más alta (1200 m), con la ladera empinada (curvas muy juntas) en su lado oeste. Al este, la más baja (900 m), con la ladera suave (curvas separadas) en su lado este. Entre las dos, el collado (700 m). Por el sur
  pasa el río, de oeste a este, hasta el lago (400 m). El pueblo, junto al río, a 500 m.
- **ruta-coche**. Cuadros de 1 cm = 10 km. En (km al este, km al norte): Villarroble (0, 20), Puentenuevo (10, 20), Fuenteclara (30, 20), Montealto (30, 40), Peñablanca (20, 40), Rioclaro (50, 40), Marazul (70, 20, en la costa), Castilviejo (10, 0), Valdeolmos (30, 0), Torreluna (50, 0).
  Carreteras, con sus kilómetros escritos: Villarroble–Puentenuevo 12, Puentenuevo–Fuenteclara 24, Fuenteclara–Marazul 42 (autovía), Fuenteclara–Montealto 25, Montealto–Peñablanca 11, Montealto–Rioclaro 22, Rioclaro–Marazul 32, Puentenuevo–Castilviejo 21,
  Castilviejo–Valdeolmos 20, Valdeolmos–Fuenteclara 23, Valdeolmos–Torreluna 26, Torreluna–Marazul 30.
- **rosa-vientos** y **rosa-16**. Solo está escrita la N. Aquí `say` va con «arriba a la derecha», nunca con el rumbo.

**Territorios en disputa**: se ven, pero no son zona y no se pregunta por ellos: Serbia y Kosovo, Israel y Palestina, Siria, Taiwán y el Sáhara Occidental. Crimea va con Ucrania; Somalilandia y el norte de Chipre, sin frontera propia (los arreglos de `_mapas.mjs`).
Tocar uno de esos sitios no hace nada, como tocar el mar. Los países que no están en la lista de su mapa, tampoco.

## 5. Dibujar un mapa

`tools/images/maps/<id>.mjs` exporta una función que devuelve `{ w, h, alt, under, over, points, zones: { clave: forma } }`. Cada forma es `{ d }`, `{ polygon }`, `{ rect: [x, y, w, h, r?] }`, `{ circle: [x, y, r] }` o `{ line: [[x, y]…], w }`, con `fill`, `ring`,
`say` y `at` (dónde va el nombre) si hacen falta. `_base.mjs` hace lo demás: centro, posición, flechas, números, limpieza y comprobaciones; si falta o sobra una zona de la lista, no construye. Ejemplos: `espana-comunidades.mjs` (geografía) y `cole.mjs` (plano).

- `node tools/images/maps.mjs` construye todos; `--out <carpeta>`, en otro sitio; `--png <carpeta> [mapa…]`, para verlos solos, con nombres y con los blancos de toque a 370 px.
- **Geografía**: `flatAtlas()` aligera cada frontera una sola vez, así que las zonas encajan. No sirve para el mundo entero (el antimeridiano): ahí, `geoPath` y `aligerar` de `families/_mapas.mjs`, y Rusia o Fiyi sin rayas que crucen el mapa.
- **Peso**: 160 KB como mucho, y se busca menos de 60. Con más de 20 zonas, `tol` más alto.
- **Zonas pequeñas**: `ring` si a 370 px de ancho miden menos de unos 12 px. Dos aros no se pisan.
- Ningún color de zona es igual al verde, al rojo o al azul del juego: son los de elegida, buena y mala.
- **Para las de elegir**, `tools/images/families/plano.mjs` enseña esos mismos mapas como imagen:
  `plano:<mapa>[:si=zona+zona][:letras=zona+zona+zona+zona][:pin=punto[,rumbo]][:ruta=punto+punto+punto][:mudo]`. `si` = en rosa; `letras` = A, B, C y D en ese orden; `ruta` = línea roja con flecha que pasa por puntos o zonas; `mudo` = sin rótulos.
- Otras familias nuevas: `escala:<cm>x<km>` (dos pueblos a tantos cuadros, con su barra), `simbolo:<nombre>` (camping, mirador, hospital, gasolinera, aeropuerto, puerto, informacion, parking, fuente, refugio, castillo, playa, museo, bici, restaurante, farmacia),
  `curvas:<forma>` y `perfil:<forma>` (suave, empinada, dos-cimas, volcan, valle). Lo demás ya existe: `brujula:`, `coordenadas:`, `mapa-espana:`, `mapa-europa:`…

## 6. Lo que viaja

**Pregunta** (partida, repaso, sala, clase, deberes): los campos de siempre, con `t: "tap"`, `options: null`, `image: null`, `optionImages: null` y

```json
"map": { "src": "/maps/8b80dc3a1e52.json", "w": 640, "h": 520, "pin": { "x": 44, "y": 160, "look": "e" } }
```

`pin` es `null` si no hay, y `look` también. `src: null` = el mapa ya no existe (se enseña el enunciado y se puede pasar). **Nunca** van la clave del mapa ni la de una zona, ni cuántas valen (el enunciado ya dice «una»).
Las demás preguntas llevan `map: null`.

**Respuesta**: el número de una zona de ese mapa, o `null` sin contestar. Un número que no esté en el mapa, un decimal, un texto o una lista → 400 `validation`. Online, lo mismo en su mensaje de siempre.

**Corrección**: `correctAnswer: [8]` (siempre lista), `share` 0 o 1, `near: false`, y

```json
"texts": { "8": "Aragón", "5": "Navarra" }
```

solo con las que valían y la que se ha tocado. Es el mismo campo `texts` que ya existe en otros formatos: el cliente hace `{ ...q, names: texts }` y con eso `answerText()` y `verdictText()` funcionan. Con el escudo gastado y otra oportunidad no viaja nada de esto.

**Precarga online**: `preload` puede llevar un `/maps/….json`; se baja con `fetch`. No dice de qué es la pregunta siguiente más de lo que ya decía una imagen.

**Salas y clase, al corregir**: además de `correctAnswer` y `texts` (con todas las que ha tocado alguien), el reparto es `{ "zones": { "8": 14, "5": 3 }, "none": 1 }`. De los compañeros solo ✓ o ✗; cada uno ve la suya en su `you`. Mientras se juega, nada: ni cuántos van por zona.

**Deberes e informes**: se guarda la pregunta con `map`, `a`, `pin` y `look`, y la respuesta como clave (`"navarra"`). Hacia el profe, el reparto es `{ kind: "zones", zones: [{ n, name, count, right }], none }`, de más a menos. En el CSV, con `answerText` y las seis zonas más tocadas.
En la vista previa del profe viajan `correct: [8]` y `names`.

**Claves internas** (`services/questions.js`): `{ id, t: "tap", order: null, correct: [n…] }`. `originalAnswer(order, answer, question)` pasa el número a clave; `reveal(question, key, { answers })` recibe los números tocados para poner sus nombres.

## 7. Reglas

- **Acierto**: tocar una de las que valen. No hay acierto a medias ni «¡Casi!».
- **Tiempo**: ×1,5. **Puntos**: los de siempre por dificultad, con su bono de rapidez. **50/50**: no vale, con su mensaje («no sirve para unir, ordenar, escribir o tocar»). **Escudo**: segunda oportunidad con el mapa sin nada elegido, sin decir qué se tocó mal.
- **Modos**: todos los que ya admiten unir y ordenar. Ni en Contrarreloj ni en Escalera (solo tiene preguntas de elegir). En El Gran Viaje, sí, menos en sus minijuegos (docs/TABLERO-ONLINE.md §13). El reto diario coge de los planetas gratis: Brújula no entra mientras se desbloquee con monedas, pero el servidor no lo impide.
- **Mezcla**: en una partida **solo de planetas de mapas** (todos los `packIds` con `maps`), la mitad son de tocar, pueden ir seguidas y no gastan el tope de los otros formatos, que sigue siendo del 30 %: `tapShare(n)` si se eligen de golpe y
  `wantsTap(últimos 9 tipos)` si se sirven de una en una. En las demás, tocar es un formato nuevo más dentro del 30 %. Si faltan de un tipo, se completa con lo que haya: una partida nunca se queda corta por esto.
  En una sala o una clase con muchas revanchas, cuando se acaban las de tocar vuelven las que salieron hace más.
- **Repaso, estadísticas, Seguimiento, misiones y logros**: como cualquier pregunta. La falta que se guarda es la pregunta, no lo que se tocó.
- **Al arrancar**, el servidor salta con aviso la pregunta cuyo mapa o zona no estén en `content/maps.json`, o cuyo archivo falte. Sin `content/maps.json` el juego arranca igual, sin preguntas de tocar.

## 8. Pantallas y accesibilidad

**Estados**: cargando (el hueco ya con su tamaño: `map.w × map.h`) → listo → elegida → enviada → corregida. Si el mapa no llega: «No se ha podido cargar el mapa», con «Probar otra vez»; a la segunda, «Comprobar» pasa a ser «Pasar» y manda `null` (en los deberes no hay reloj que cierre la pregunta). El tiempo es del servidor y no espera: el mapa se pide en cuanto llega la pregunta, en individual también, y ya bajado se queda en la caché.

- **Tocar** (`touchAt`): elige y se ilumina; tocar otra cambia; el mar no hace nada, ni quita lo elegido. Si el centro de una zona cae fuera de ella (unas islas con su símbolo en el agua), tocar ese símbolo vale por ella (`readTouch`, en `map-view.js`). **«Comprobar»** manda, en el mismo sitio y con la misma forma que en unir y ordenar; sin nada elegido, se menea.
- **Zonas pequeñas**: `touchAt` devuelve `{ zone: null, doubt, zoom }` cuando no está claro entre una pequeña y sus vecinas. El mapa se acerca a ese sitio (`zoom` × el de ahora, con tope `MAP_LIMITS.zoom`) y dice «Toca otra vez»; ya grande, elige. **Lo tocado se queda bajo el dedo** (`zoomAround`): repetir el toque en el mismo sitio elige lo mismo. Si se ha tocado dentro de una zona de 30 px o más (`EASY`), se elige sin mover el mapa. Con el zoom al tope, `canZoom: false`. **Con el ratón o el panel táctil** se elige siempre lo que hay debajo y, si mide menos de 28 px o lo hay pegado al puntero, además se acerca; apretar y correrse hasta 14 px sigue siendo tocar. Botones **+**, **−** y
  «Ver todo» de 44 px; pellizco y arrastrar cuando está acercado; arrastrar no elige. Con el mapa entero, el gesto de desplazar la página sigue siendo de la página.
- **No depende del color**: elegida = borde grueso y chincheta; buena = verde, borde grueso, ✓ y su nombre; mala = a rayas, ✗ y su nombre. Los nombres van en una etiqueta con fondo que no se sale del mapa.
- **Corregir**: la frase de `verdictText()` («Has tocado Navarra. Aragón está aquí.») bajo el mapa, y la explicación. Si la buena no se ve con el zoom de ahora, el mapa vuelve entero. Si valían varias, todas en verde. Los nombres esquivan los rótulos vecinos; con letra grande en un móvil bajo, la página baja lo justo para que la buena no quede detrás de «Siguiente».
- **Teclado**: el mapa es una sola parada del tabulador (`role="application"`, con `aria-roledescription="mapa"` y el `alt` como nombre). Flechas por `to`, Re Pág y Av Pág por el orden de lectura, Inicio y Fin; Intro o espacio elige; Intro sobre la elegida comprueba, y `C` también, esté el foco donde esté. Se empieza en la zona más cercana al centro: la primera flecha solo la enseña.
  El foco es un borde doble que se ve también sobre la elegida.
- **Lector de pantalla**: cada paso se anuncia con `sayZone()`: «Zona 8 de 19: sin mar, al norte». Al elegir, «Elegida: zona 8». Con chincheta, «Estás aquí: al oeste, mirando al este». Tras corregir, la frase con los nombres. «Leer en voz alta» lee el enunciado y nada más.
- **Movimiento reducido**: sin animar el zoom ni el brillo. **Letra grande**: las etiquetas crecen y el mapa no baja de 260 px de alto.
- **Caben sin desplazarse**, también con letra grande: 360×640, 390×844, 820×1180, 1366×650, 1366×768 y 1920×1080, con enunciado de 110 caracteres. En apaisado bajo, el enunciado a la izquierda y el mapa a la derecha.
- **Pizarra**: el mapa a lo grande y sin poder tocarlo, sin decir quién ha contestado qué. Al corregir, la buena en verde con su nombre y, en cada zona tocada, un globo con cuántos la han tocado. Si la buena es pequeña, su nombre va al lado y no encima. **Mando**: el mapa entero, igual que en individual.
- **Informes, repaso, resultados, fichas y Seguimiento**: miniatura del mapa con la buena marcada, `answerText()` y, para el profe, «14 en Aragón · 3 en Navarra · 1 sin contestar».
- **Lo ampliado se cierra solo** cuando la pregunta se acaba: la imagen, la lupa de las tarjetas y el mapa se abren con `openViewer()` y los cierra `closePicture()` (`ui/viewer.js`).
- **En la cabecera de su planeta**, el aro de Brújula cabe entero (`.pl-hero__planet--aro`, `css/views/planeta.css`): cortado se nota, y los anillos de los demás asoman por el borde a propósito.
- La primera vez, una línea de ayuda: «Toca un sitio del mapa y pulsa Comprobar». Ayuda explica el formato, con uno de prueba.
- El archivo se pide con `fetch` y se pinta en un SVG de la página. `under` y `over` son nuestros y están comprobados: pueden ir con `innerHTML` **dentro del SVG**; `say` y los nombres, siempre como texto.

## 9. Compatibilidad y paquetes de profe

- El cliente declara `formats: 2`. `formatsLevel()` da 0, 1 o 2; **cada pregunta se mira con `knowsFormat(nivel, t)`**, no con un sí o un no. Con nivel 1 salen unir, ordenar y escribir, y no tocar. Lo ya fijado con una de tocar (deberes, partida a medias, sala que la lleva) da `client_outdated` o
  `players_outdated`, como hoy.
- Las partidas guardadas con `formats: true` son de nivel 1 (`savedFormats()`): siguen y no sacan preguntas de tocar. Las nuevas guardan el número.
- En una sala, también en El Gran Viaje, manda el nivel más bajo de quienes están. Si al planeta elegido no le quedan preguntas para ese nivel, `players_outdated` con los nombres.
- El cliente anterior, ante un `t` que no conoce, ya enseña «Hay una versión nueva del juego». `VIEWS_VERSION` sube. Lo que una pieza cargada con `import()` pida nuevo va en archivos nuevos (`/shared/maps.js`, `/js/ui/map.js`): los de siempre pueden estar en caché con la versión anterior.
- **Paquetes de profe**: se pueden crear (`docs/API.md` §16, `docs/FORMATOS.md` §5). El mapa, las zonas y la chincheta se dan por su clave o por su nombre; se guardan las claves. Las reglas y la lista de mapas para elegir (`GET /api/custom-maps`, solo profes) están en `server/services/custom/maps.js`.
  Los fallos se dicen para quien escribe («¿Será «Aragón»?»). Aquí no se exige lo que sí en las oficiales (el enunciado no se compara con los nombres, ni hay reparto por zonas).
- **Un mapa nuevo** hay que ponerlo en su familia (`FAMILIES`) y, si tiene puntos, darles nombre (`POINT_NAMES`): `tests/unit/editor-tipos.test.js` avisa si falta. Uno que ya no esté: sus preguntas de profe no salen en las partidas nuevas, y en el editor se ven sin dibujo.
- **Cuántas salen**: en una partida solo con paquetes de profe, las que haya, sin tope. Mezclados con planetas del juego, cuentan como formato nuevo (3 de cada 10).

## 10. Qué toca cada parte

Cada archivo es de una sola parte. Lo compartido de este contrato (`shared/formats.js`, `shared/maps.js`, `tools/validate-packs.mjs`, `claves.mjs`, `tests/fixtures/maps.js`, `tests/unit/mapas-reglas.test.js` y este documento) no se cambia sin decirlo a los demás: si algo falta, se añade; no se renombra.

| Parte | Archivos |
|---|---|
| **A · Servidor** | Nuevo `server/services/maps.js` (catálogo, `face`, números y claves, nombres, precarga). `server/index.js` (caché de `/maps/`), `config.js` si hace falta. `services/`: `packs` (carga, `maps` en el planeta), `questions`, `images` (mandar `map` donde manda `image`), `soloEngine`, `games`, `review`, `dailyChallenge`, `homework`, `groups/attempts`, `groupProgress`, `classReports`, `custom/csv`. `lib/answerStats`. `routes/games` (`looksLikeAnswer` solo deja 0-3) y demás rutas que lean `formats`. `realtime/`: `gateway` (nivel, no sí o no), `lib/hub`, `lib/engine`, `lib/results`, `lib/config`. Pruebas `tests/integration/mapas-*.test.js` y `tests/unit/mapas-servidor.test.js`. `docs/API.md`, `docs/ARCHITECTURE.md` |
| **B · Pantallas** | Nuevos `public/js/ui/map.js` (cargar, pintar, zoom, teclado) y `public/css/maps.css`. `public/js/ui/`: `formats`, `formats-base`, `hud`, `index`. `core/`: `ws`, `launch`, `tts`. `views/`: `partida`, `partida/textos`, `resultados`, `sala/*`, `clase/*`, `mis-clases/*`, `ayuda/*`, `paquetes/importar`, `dev-kit`. `shared/version.js`, `tests/fixtures/vistas-version.json`. Pruebas `tests/unit/mapas-pantallas.test.js`. `docs/CLIENT.md` |
| **C · Mapas y dibujos** | `tools/images/maps/<id>.mjs`, `_base.mjs`, `maps.mjs`; `tools/images/families/` nuevas (`plano`, `escala`, `simbolo`, `curvas`); lo construido: `content/maps.json`, `public/maps/`, `content/images.json`, `public/img/q/`, `CATALOGO.md`. El planeta y su jefe en `public/js/art/planets.js` (motivo propio, como los banderines de Banderas). Pruebas `tests/unit/mapas-dibujos.test.js`. `docs/IMAGENES.md`, `docs/CREDITOS.md` |
| **D · Contenido** | Dos escritores, en borradores fuera del proyecto; no tocan nada más |
| **Al juntar todo** | `content/map-questions/`, `image-questions/` y `format-questions/mapas.json`; la entrada del manifiesto; construir dibujos; y los recuentos: «23 planetas» en `portada`, `aventura`, `adultos/info`, `clase/panel`, `README.md`, `docs/SPEC.md`, `docs/CLASES.md`, `docs/ARCHITECTURE.md` y las pruebas `planeta-banderas`, `imagenes-contenido`, `formatos-contenido`, `experto`, `solo-daily`, `imagenes-partidas` |

**Para probar sin esperar a nadie**: `tests/fixtures/maps.js` tiene un mapa de mentira que no cambia (cuadrícula, un islote pegado a una casilla y un río) y `writeMaps()` lo escribe donde haga falta.

## 11. Pruebas que no pueden faltar

- Ni la pregunta, ni el archivo del mapa, ni el WebSocket, ni la vista previa del alumno llevan una clave, un nombre o `a` antes de corregir (buscar todos los nombres del mapa en todo lo recibido).
- Con `formats: 1`, una partida, una sala y un repaso nunca sacan tocar; con una ya fijada, el error claro. Una partida guardada con `formats: true` sigue.
- Todas las respuestas raras dan 400 y ninguna 500. Un mapa redibujado en medio de una partida no cambia qué es cada número.
- A 390 px de ancho se puede elegir **cada** zona de **cada** mapa con el dedo, y con flechas se llega a todas.
