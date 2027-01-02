# Catálogo de imágenes

Generado por `node tools/images/build.mjs`: no lo edites a mano.

Para ver una: `node tools/images/build.mjs --ref <referencia> --png <ruta.png>`. Hoja de contacto: `--sheet <familia> <ruta.png>`.

## alturas

`alturas:<uno>+<otro>…` (de 1 a 4): cada uno con su altura a escala, los metros a la izquierda y una letra debajo (A, B, C, D, en ese orden). Hay: torre-eiffel (330 m), sagrada-familia (172.5 m), piramide (139 m), giralda (104 m), big-ben (96 m), estatua-de-la-libertad (93 m), taj-mahal (73 m), torre-de-pisa (56 m), coliseo (48 m), cristo-redentor (38 m), casa (11 m). Los anchos no van a escala: no preguntes por ellos.

Preguntar leyendo la escala: «¿Cuál mide unos 100 metros?», «¿Cuántas torres como la A, una encima de otra, hacen falta para llegar a lo alto de la B?», «¿Cuál mide más o menos la mitad que la C?». Ojo: ya se pregunta cuál es la más alta (records-2-121, records-3-046, historia-2-125) y se ordenan por altura (records-2-209, records-4-216). La Giralda va con su veleta; la Estatua de la Libertad y el Cristo, con su pedestal.

10 en la lista:

`alturas:giralda+torre-eiffel` A, la Giralda; B, la torre Eiffel · `alturas:torre-eiffel+sagrada-familia+giralda` A, la torre Eiffel; B, la Sagrada Familia; C, la Giralda · `alturas:piramide+torre-eiffel` A, la Gran Pirámide; B, la torre Eiffel · `alturas:big-ben+estatua-de-la-libertad+torre-de-pisa` A, la torre del Big Ben; B, la Estatua de la Libertad, con su pedestal; C, la torre de Pisa · `alturas:cristo-redentor+casa` A, el Cristo Redentor, con su pedestal; B, una casa de tres pisos · `alturas:taj-mahal+giralda+torre-de-pisa` A, el Taj Mahal; B, la Giralda; C, la torre de Pisa · `alturas:sagrada-familia+piramide+big-ben` A, la Sagrada Familia; B, la Gran Pirámide; C, la torre del Big Ben · `alturas:coliseo+torre-de-pisa` A, el Coliseo; B, la torre de Pisa · `alturas:casa+torre-de-pisa+giralda` A, una casa de tres pisos; B, la torre de Pisa; C, la Giralda · `alturas:sagrada-familia+estatua-de-la-libertad+cristo-redentor` A, la Sagrada Familia; B, la Estatua de la Libertad, con su pedestal; C, el Cristo Redentor, con su pedestal

## castillo-dentro

`castillo-dentro:<parte>` con una flecha, `castillo-dentro:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `castillo-dentro:entero` sin flechas. Partes: adarve, establo, patio, pozo, aljibe, salon, despensa, dormitorio. Es un corte, como una casa de muñecas. Preguntar para qué servía cada sitio: por el adarve andaban los guardias, en lo alto de la muralla; el aljibe guardaba el agua de la lluvia por si los rodeaba el enemigo y no podían salir; el patio de armas era para reunirse y entrenar; la despensa estaba abajo, en lo más fresco y seguro. Las partes de fuera están en `castillo:`.

9 en la lista:

`castillo-dentro:entero` Castillo medieval por dentro · `castillo-dentro:adarve` el adarve (el camino de los guardias) · `castillo-dentro:establo` el establo · `castillo-dentro:patio` el patio de armas · `castillo-dentro:pozo` el pozo · `castillo-dentro:aljibe` el aljibe (el depósito de agua) · `castillo-dentro:salon` el salón · `castillo-dentro:despensa` la despensa · `castillo-dentro:dormitorio` el dormitorio

## arco

Formas: medio-punto, herradura, apuntado, lobulado, rebajado, dintel. Todas son el mismo muro: solo cambia la forma del hueco. Además, `arco:<parte>` con una flecha, `arco:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden. Partes: clave, dovela, pilar. Preguntar: la clave es la última piedra que se pone y la que cierra el arco; las dovelas tienen forma de cuña y por eso se sujetan unas a otras; dónde se ve cada forma: medio punto, en un acueducto o en una iglesia románica; herradura, en la Mezquita de Córdoba; apuntado, en una catedral gótica; lobulado, en la Aljafería de Zaragoza; dintel, en un templo griego. Ojo: ya están el de medio punto (arte-musica-4-080), el de herradura (arte-musica-4-081) y los estilos con su arco (arte-musica-3-205).

9 en la lista:

`arco:medio-punto` Arco de medio punto · `arco:herradura` Arco de herradura · `arco:apuntado` Arco apuntado u ojival · `arco:lobulado` Arco lobulado · `arco:rebajado` Arco rebajado · `arco:dintel` Dintel (puerta recta, sin arco) · `arco:clave` la clave (la piedra del centro) · `arco:dovela` una dovela · `arco:pilar` el pilar

## columna

Formas: dorica, jonica, corintia, salomonica. Se distinguen por lo de arriba: lisa, con dos caracoles, con hojas o retorcida entera. Además, `columna:<parte>` con una flecha, `columna:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden. Partes: capitel, fuste, basa. Preguntar: en qué se distinguen mirando solo la parte de arriba; cuál no tiene basa y se apoya en el suelo (la dórica); la salomónica se retuerce como una trenza y las más famosas están en la basílica de San Pedro, en Roma. Ojo: ya se une cada orden con su capitel (arte-musica-4-204) y está el corintio (arte-musica-4-078).

7 en la lista:

`columna:dorica` Columna dórica · `columna:jonica` Columna jónica · `columna:corintia` Columna corintia · `columna:salomonica` Columna salomónica · `columna:capitel` el capitel · `columna:fuste` el fuste · `columna:basa` la basa

## catedral

`catedral:<parte>` con una flecha, `catedral:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `catedral:entero` sin flechas. Partes: aguja, torre, roseton, portada, arbotante, contrafuerte, pinaculo, gargola, vidriera. Preguntar para qué sirve cada parte: el arbotante es un arco que lleva el empuje del techo hasta el contrafuerte, y así los muros pueden tener ventanas grandes; la gárgola echa lejos el agua de la lluvia; el pináculo pesa y ayuda a sujetar el contrafuerte; las figuras de la portada cuentan historias. Ojo: ya está el nombre del rosetón (arte-musica-4-219).

10 en la lista:

`catedral:entero` Catedral gótica por fuera · `catedral:aguja` la aguja · `catedral:torre` la torre (el campanario) · `catedral:roseton` el rosetón · `catedral:portada` la portada · `catedral:arbotante` un arbotante · `catedral:contrafuerte` un contrafuerte · `catedral:pinaculo` un pináculo · `catedral:gargola` una gárgola · `catedral:vidriera` una vidriera

## templo

`templo:<parte>` con una flecha, `templo:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `templo:entero` sin flechas. Partes: fronton, friso, capitel, columna, escalinata. Preguntar: el friso es la banda con relieves que hay encima de las columnas; el capitel, lo de arriba de cada columna. Ojo: ya está el nombre del frontón (arte-musica-4-104): pregunta por otra parte o por su forma.

6 en la lista:

`templo:entero` Templo griego · `templo:fronton` el frontón · `templo:friso` el friso · `templo:capitel` un capitel · `templo:columna` una columna · `templo:escalinata` la escalinata

## puente

`puente:<parte>` con una flecha, `puente:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `puente:entero` sin flechas. Partes: arco, pilar, tajamar, pretil. Preguntar: el tajamar es una cuña que corta el agua para que empuje menos al pilar; a cada hueco se le llama «ojo», y este es un puente de tres ojos; el pretil evita que alguien se caiga.

5 en la lista:

`puente:entero` Puente romano de piedra · `puente:arco` un arco (un ojo) · `puente:pilar` un pilar · `puente:tajamar` un tajamar · `puente:pretil` el pretil (la barandilla de piedra)

## mezquita

`mezquita:<parte>` con una flecha, `mezquita:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `mezquita:entero` sin flechas. Partes: minarete, cupula, patio, puerta. Preguntar: desde el minarete se llama a rezar; en el patio hay agua para lavarse antes. Ojo: ya están el alminar (historia-3-114) y qué edificio es (cultura-2-124).

5 en la lista:

`mezquita:entero` Mezquita por fuera · `mezquita:minarete` el minarete o alminar · `mezquita:cupula` la cúpula · `mezquita:patio` el patio, con una fuente para lavarse · `mezquita:puerta` la puerta

## piramide-dentro

`piramide-dentro:<parte>` con una flecha, `piramide-dentro:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `piramide-dentro:entero` sin flechas. Partes: camara-rey, camara-reina, gran-galeria, camara-subterranea, entrada. Es un corte: así están de verdad los pasillos y las cámaras de la pirámide de Keops. Preguntar: ¿estaba llena de habitaciones? No, casi todo es piedra maciza; cómo se llega a la cámara del rey: subiendo por la gran galería; la de la reina se llama así, pero allí no se enterró a ninguna reina; la subterránea se quedó sin terminar.

6 en la lista:

`piramide-dentro:entero` La Gran Pirámide por dentro · `piramide-dentro:camara-rey` la cámara del rey · `piramide-dentro:camara-reina` la cámara de la reina · `piramide-dentro:gran-galeria` la gran galería · `piramide-dentro:camara-subterranea` la cámara subterránea · `piramide-dentro:entrada` la entrada

## desde-arriba

`desde-arriba:<cual>`: un edificio visto desde el cielo, como en una foto de dron. Hay: piramide, anfiteatro, templo-griego, catedral, cruz-griega, castillo-redondo, cromlech, monasterio. Para «¿De qué es este plano?» o «¿Qué forma tiene por arriba?»: emparejan bien con `monumento:piramide`, `monumento:anfiteatro`, `monumento:templo-griego`, `catedral:entero`, `monumento:lalibela` (cruz-griega), `monumento:castillo-de-bellver` (castillo-redondo), `monumento:cromlech` y `monumento:monasterio-del-escorial`. En el texto alternativo describe la forma («un cuadrado con dos rayas cruzadas»), no el edificio.

8 en la lista:

`desde-arriba:piramide` Una pirámide · `desde-arriba:anfiteatro` Un anfiteatro romano · `desde-arriba:templo-griego` Un templo griego · `desde-arriba:catedral` Una catedral con planta de cruz · `desde-arriba:cruz-griega` Una iglesia con los cuatro brazos iguales · `desde-arriba:castillo-redondo` Un castillo redondo con la torre aparte · `desde-arriba:cromlech` Un círculo de piedras de la Prehistoria · `desde-arriba:monasterio` Un monasterio con muchos patios

## obra

`obra:arco-1` a `obra:arco-4`: los cuatro pasos para hacer un arco de piedra, en su orden (Dos pilares de piedra; La cimbra: un arco de madera entre los pilares; Las dovelas se apoyan en la madera; falta la clave; El arco terminado, ya sin la madera). Para ordenar con dibujos y para «¿para qué sirve la madera?» (sujeta las piedras hasta que se pone la última).

4 en la lista:

`obra:arco-1` Dos pilares de piedra · `obra:arco-2` La cimbra: un arco de madera entre los pilares · `obra:arco-3` Las dovelas se apoyan en la madera; falta la clave · `obra:arco-4` El arco terminado, ya sin la madera

## bandera

`bandera:<código>`: el código de dos letras del país (`bandera:it`, `bandera:jp`), con su proporción real. También `bandera:eu`, `bandera:gb-eng` (Inglaterra), `gb-sct`, `gb-wls`, `gl` y las comunidades de España que hay (`bandera:es-ga`…); de Andalucía, Aragón, Asturias, Cantabria, Ceuta y Melilla no hay. Casi iguales entre sí (no las pongas juntas): Chad y Rumanía; Indonesia y Mónaco (y Polonia, al revés); Países Bajos y Luxemburgo; Irlanda y Costa de Marfil; Eslovenia, Eslovaquia y Rusia; Australia y Nueva Zelanda; Senegal y Mali; Noruega e Islandia; Venezuela, Colombia y Ecuador.

209 en la lista:

**Europa**: `bandera:al` Albania · `bandera:de` Alemania · `bandera:ad` Andorra · `bandera:at` Austria · `bandera:be` Bélgica · `bandera:by` Bielorrusia · `bandera:ba` Bosnia y Herzegovina · `bandera:bg` Bulgaria · `bandera:cy` Chipre · `bandera:va` Ciudad del Vaticano · `bandera:hr` Croacia · `bandera:dk` Dinamarca · `bandera:sk` Eslovaquia · `bandera:si` Eslovenia · `bandera:es` España · `bandera:ee` Estonia · `bandera:fi` Finlandia · `bandera:fr` Francia · `bandera:gr` Grecia · `bandera:hu` Hungría · `bandera:ie` Irlanda · `bandera:is` Islandia · `bandera:it` Italia · `bandera:lv` Letonia · `bandera:li` Liechtenstein · `bandera:lt` Lituania · `bandera:lu` Luxemburgo · `bandera:mk` Macedonia del Norte · `bandera:mt` Malta · `bandera:md` Moldavia · `bandera:mc` Mónaco · `bandera:me` Montenegro · `bandera:no` Noruega · `bandera:nl` Países Bajos · `bandera:pl` Polonia · `bandera:pt` Portugal · `bandera:gb` Reino Unido · `bandera:cz` República Checa · `bandera:ro` Rumanía · `bandera:ru` Rusia · `bandera:sm` San Marino · `bandera:rs` Serbia · `bandera:se` Suecia · `bandera:ch` Suiza · `bandera:ua` Ucrania

**Asia**: `bandera:sa` Arabia Saudí · `bandera:am` Armenia · `bandera:az` Azerbaiyán · `bandera:bd` Bangladés · `bandera:bh` Baréin · `bandera:bn` Brunéi · `bandera:bt` Bután · `bandera:kh` Camboya · `bandera:qa` Catar · `bandera:cn` China · `bandera:kp` Corea del Norte · `bandera:kr` Corea del Sur · `bandera:ae` Emiratos Árabes Unidos · `bandera:ph` Filipinas · `bandera:ge` Georgia · `bandera:in` India · `bandera:id` Indonesia · `bandera:iq` Irak · `bandera:ir` Irán · `bandera:il` Israel · `bandera:jp` Japón · `bandera:jo` Jordania · `bandera:kz` Kazajistán · `bandera:kg` Kirguistán · `bandera:kw` Kuwait · `bandera:la` Laos · `bandera:lb` Líbano · `bandera:my` Malasia · `bandera:mv` Maldivas · `bandera:mn` Mongolia · `bandera:mm` Myanmar · `bandera:np` Nepal · `bandera:pk` Pakistán · `bandera:sg` Singapur · `bandera:lk` Sri Lanka · `bandera:th` Tailandia · `bandera:tj` Tayikistán · `bandera:tl` Timor Oriental · `bandera:tm` Turkmenistán · `bandera:tr` Turquía · `bandera:uz` Uzbekistán · `bandera:vn` Vietnam · `bandera:ye` Yemen

**África**: `bandera:ao` Angola · `bandera:dz` Argelia · `bandera:bj` Benín · `bandera:bw` Botsuana · `bandera:bf` Burkina Faso · `bandera:bi` Burundi · `bandera:cv` Cabo Verde · `bandera:cm` Camerún · `bandera:td` Chad · `bandera:km` Comoras · `bandera:ci` Costa de Marfil · `bandera:eg` Egipto · `bandera:er` Eritrea · `bandera:sz` Esuatini · `bandera:et` Etiopía · `bandera:ga` Gabón · `bandera:gm` Gambia · `bandera:gh` Ghana · `bandera:gn` Guinea · `bandera:gq` Guinea Ecuatorial · `bandera:gw` Guinea-Bisáu · `bandera:ke` Kenia · `bandera:ls` Lesoto · `bandera:lr` Liberia · `bandera:ly` Libia · `bandera:mg` Madagascar · `bandera:mw` Malaui · `bandera:ml` Mali · `bandera:ma` Marruecos · `bandera:mu` Mauricio · `bandera:mr` Mauritania · `bandera:mz` Mozambique · `bandera:na` Namibia · `bandera:ne` Níger · `bandera:ng` Nigeria · `bandera:cf` República Centroafricana · `bandera:cg` República del Congo · `bandera:cd` República Democrática del Congo · `bandera:rw` Ruanda · `bandera:st` Santo Tomé y Príncipe · `bandera:sn` Senegal · `bandera:sc` Seychelles · `bandera:sl` Sierra Leona · `bandera:so` Somalia · `bandera:za` Sudáfrica · `bandera:sd` Sudán · `bandera:ss` Sudán del Sur · `bandera:tz` Tanzania · `bandera:tg` Togo · `bandera:tn` Túnez · `bandera:ug` Uganda · `bandera:dj` Yibuti · `bandera:zm` Zambia · `bandera:zw` Zimbabue

**América**: `bandera:ag` Antigua y Barbuda · `bandera:ar` Argentina · `bandera:bs` Bahamas · `bandera:bb` Barbados · `bandera:bz` Belice · `bandera:bo` Bolivia · `bandera:br` Brasil · `bandera:ca` Canadá · `bandera:cl` Chile · `bandera:co` Colombia · `bandera:cr` Costa Rica · `bandera:cu` Cuba · `bandera:dm` Dominica · `bandera:ec` Ecuador · `bandera:sv` El Salvador · `bandera:us` Estados Unidos · `bandera:gd` Granada · `bandera:gt` Guatemala · `bandera:gy` Guyana · `bandera:ht` Haití · `bandera:hn` Honduras · `bandera:jm` Jamaica · `bandera:mx` México · `bandera:ni` Nicaragua · `bandera:pa` Panamá · `bandera:py` Paraguay · `bandera:pe` Perú · `bandera:do` República Dominicana · `bandera:kn` San Cristóbal y Nieves · `bandera:vc` San Vicente y las Granadinas · `bandera:lc` Santa Lucía · `bandera:sr` Surinam · `bandera:tt` Trinidad y Tobago · `bandera:uy` Uruguay · `bandera:ve` Venezuela · `bandera:gl` Groenlandia

**Oceanía**: `bandera:au` Australia · `bandera:fj` Fiyi · `bandera:mh` Islas Marshall · `bandera:sb` Islas Salomón · `bandera:ki` Kiribati · `bandera:fm` Micronesia · `bandera:nr` Nauru · `bandera:nz` Nueva Zelanda · `bandera:pw` Palaos · `bandera:pg` Papúa Nueva Guinea · `bandera:ws` Samoa · `bandera:to` Tonga · `bandera:tv` Tuvalu · `bandera:vu` Vanuatu

**Organizaciones**: `bandera:eu` Unión Europea

**Partes del Reino Unido**: `bandera:gb-eng` Inglaterra · `bandera:gb-sct` Escocia · `bandera:gb-wls` Gales

**Comunidades de España**: `bandera:es-cn` Canarias · `bandera:es-cl` Castilla y León · `bandera:es-cm` Castilla-La Mancha · `bandera:es-ct` Cataluña · `bandera:es-ex` Extremadura · `bandera:es-ga` Galicia · `bandera:es-ib` Islas Baleares · `bandera:es-md` Comunidad de Madrid · `bandera:es-mc` Región de Murcia · `bandera:es-nc` Navarra · `bandera:es-pv` País Vasco · `bandera:es-ri` La Rioja · `bandera:es-vc` Comunidad Valenciana

## cadena

`cadena:<dibujo>,<dibujo>,…`: de 2 a 5 dibujos de `dibujo:` unidos por flechas, cada uno alimento del siguiente (`cadena:lechuga,conejo,zorro`). Un `_` es un hueco con interrogación (`cadena:brote,oruga,_,zorro`).

7 en la lista:

`cadena:lechuga,conejo,zorro` Cadena alimentaria · `cadena:brote,oruga,pajaro,gato` Cadena alimentaria · `cadena:brote,grillo,rana,serpiente,aguila` Cadena alimentaria · `cadena:gamba,pez,foca,oso-polar` Cadena alimentaria · `cadena:gamba,_,tiburon` Cadena alimentaria · `cadena:brote,_,buho` Cadena alimentaria · `cadena:mazorca-de-maiz,raton,buho` Cadena alimentaria

## piramide-alimentos

`piramide-alimentos:<parte>` con una flecha, `piramide-alimentos:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `piramide-alimentos:entero` sin flechas. Partes: dulces, carne-lacteos, frutas-verduras, cereales.

5 en la lista:

`piramide-alimentos:entero` Pirámide de los alimentos · `piramide-alimentos:dulces` dulces y bollería · `piramide-alimentos:carne-lacteos` lácteos, carne, pescado, huevos y legumbres · `piramide-alimentos:frutas-verduras` frutas y verduras · `piramide-alimentos:cereales` cereales, pan, pasta, arroz y patatas

## cosa-cine

Animales, árboles, casas y decorados para hablar de películas (Planeta Palomitas). `cosa-cine:pez-payaso` (pez naranja con tres rayas blancas); `cosa-cine:pez-espada` (pez azul alargado con el morro como una espada); `cosa-cine:pez-ballesta` (pez redondo azul oscuro con lunares blancos); `cosa-cine:caballito` (caballito de mar); `cosa-cine:dalmata` (perro blanco con manchas negras); `cosa-cine:salchicha` (perro marrón muy largo de patas cortas); `cosa-cine:lanudo` (perro blanco con rizos como bolas); `cosa-cine:pastor` (perro marrón y negro de orejas de punta); `cosa-cine:pantera` (felino negro de ojos verdes); `cosa-cine:dientes-de-sable` (felino marrón con dos colmillos larguísimos); `cosa-cine:ornitorrinco` (animal marrón con pico de pato, cola plana y patas con membrana); `cosa-cine:baobab` (árbol de tronco gordísimo con pocas ramas arriba); `cosa-cine:arbol-abeto` (árbol con forma de triángulo y nieve); `cosa-cine:arbol-palmera` (palmera con cocos en la arena); `cosa-cine:arbol-manzano` (árbol redondo con manzanas rojas); `cosa-cine:baston` (un bastón que acaba en cuatro patas con una pelota de tenis en cada una); `cosa-cine:calao` (ave de África con pico muy grande y curvado, naranja); `cosa-cine:mandril` (mono grande con la nariz roja y las mejillas azules); `cosa-cine:lemur` (lémur gris con la cola larga de anillas blancas y negras); `cosa-cine:fosa` (mamífero marrón, alargado, con cara de gato y cola muy larga); `cosa-cine:camaleon` (camaleón verde con la cola enroscada); `cosa-cine:tortuga` (tortuga de tierra); `cosa-cine:grulla` (ave blanca de patas y cuello muy largos); `cosa-cine:mantis` (mantis: insecto verde con las patas delanteras dobladas); `cosa-cine:rosa-petalos` (una rosa a la que se le caen los pétalos); `cosa-cine:avestruz` (ave muy alta de cuello largo y plumas negras); `cosa-cine:idolo-moro` (pez plano con rayas blancas, amarillas y negras y una aleta larguísima); `cosa-cine:cisne` (cisne blanco); `cosa-cine:monal` (faisán del Himalaya: cabeza verde con copete, cuello cobrizo, espalda morada y azul y cola canela); `cosa-cine:plaza-sevilla` (un edificio de ladrillo en forma de media luna, con arcos, una torre en cada punta, un canal y un puente); `cosa-cine:casa-miedo` (una casa de noche, con rayos, una luz verde y ventanas torcidas); `cosa-cine:casa-sol` (la misma casa a pleno sol, con flores); `cosa-cine:casa-fiesta` (la misma casa con banderines y luces de colores); `cosa-cine:casa-nieve` (la misma casa nevada, con luz cálida en las ventanas); `cosa-cine:decorado-oeste` (un pueblo de madera con cactus y una rueda de carro); `cosa-cine:decorado-espacio` (el interior de una nave con botones y una ventana con planetas); `cosa-cine:decorado-castillo` (una sala de piedra con antorchas, un trono y una armadura); `cosa-cine:decorado-submarino` (el interior de un submarino, con tuberías, periscopio y una ventana redonda con peces); `cosa-cine:escena-despedida` (una niña llora y dice adiós a un tren que se va bajo la lluvia); `cosa-cine:escena-persecucion` (dos coches corren uno detrás del otro); `cosa-cine:escena-fiesta` (gente que baila con globos y confeti); `cosa-cine:escena-payaso` (un payaso resbala con una cáscara de plátano).

42 en la lista:

`cosa-cine:pez-payaso` Pez naranja con tres rayas blancas · `cosa-cine:pez-espada` Pez azul alargado con el morro como una espada · `cosa-cine:pez-ballesta` Pez redondo azul oscuro con lunares blancos · `cosa-cine:caballito` Caballito de mar · `cosa-cine:dalmata` Perro blanco con manchas negras · `cosa-cine:salchicha` Perro marrón muy largo de patas cortas · `cosa-cine:lanudo` Perro blanco con rizos como bolas · `cosa-cine:pastor` Perro marrón y negro de orejas de punta · `cosa-cine:pantera` Felino negro de ojos verdes · `cosa-cine:dientes-de-sable` Felino marrón con dos colmillos larguísimos · `cosa-cine:ornitorrinco` Animal marrón con pico de pato, cola plana y patas con membrana · `cosa-cine:baobab` Árbol de tronco gordísimo con pocas ramas arriba · `cosa-cine:arbol-abeto` Árbol con forma de triángulo y nieve · `cosa-cine:arbol-palmera` Palmera con cocos en la arena · `cosa-cine:arbol-manzano` Árbol redondo con manzanas rojas · `cosa-cine:baston` Un bastón que acaba en cuatro patas con una pelota de tenis en cada una · `cosa-cine:calao` Ave de África con pico muy grande y curvado, naranja · `cosa-cine:mandril` Mono grande con la nariz roja y las mejillas azules · `cosa-cine:lemur` Lémur gris con la cola larga de anillas blancas y negras · `cosa-cine:fosa` Mamífero marrón, alargado, con cara de gato y cola muy larga · `cosa-cine:camaleon` Camaleón verde con la cola enroscada · `cosa-cine:tortuga` Tortuga de tierra · `cosa-cine:grulla` Ave blanca de patas y cuello muy largos · `cosa-cine:mantis` Mantis: insecto verde con las patas delanteras dobladas · `cosa-cine:rosa-petalos` Una rosa a la que se le caen los pétalos · `cosa-cine:avestruz` Ave muy alta de cuello largo y plumas negras · `cosa-cine:idolo-moro` Pez plano con rayas blancas, amarillas y negras y una aleta larguísima · `cosa-cine:cisne` Cisne blanco · `cosa-cine:monal` Faisán del Himalaya: cabeza verde con copete, cuello cobrizo, espalda morada y azul y cola canela · `cosa-cine:plaza-sevilla` Un edificio de ladrillo en forma de media luna, con arcos, una torre en cada punta, un canal y un puente · `cosa-cine:casa-miedo` Una casa de noche, con rayos, una luz verde y ventanas torcidas · `cosa-cine:casa-sol` La misma casa a pleno sol, con flores · `cosa-cine:casa-fiesta` La misma casa con banderines y luces de colores · `cosa-cine:casa-nieve` La misma casa nevada, con luz cálida en las ventanas · `cosa-cine:decorado-oeste` Un pueblo de madera con cactus y una rueda de carro · `cosa-cine:decorado-espacio` El interior de una nave con botones y una ventana con planetas · `cosa-cine:decorado-castillo` Una sala de piedra con antorchas, un trono y una armadura · `cosa-cine:decorado-submarino` El interior de un submarino, con tuberías, periscopio y una ventana redonda con peces · `cosa-cine:escena-despedida` Una niña llora y dice adiós a un tren que se va bajo la lluvia · `cosa-cine:escena-persecucion` Dos coches corren uno detrás del otro · `cosa-cine:escena-fiesta` Gente que baila con globos y confeti · `cosa-cine:escena-payaso` Un payaso resbala con una cáscara de plátano

## plano-cine

Lo que ve la cámara, o dónde está puesta (Planeta Palomitas). `plano-cine:general` (una calle entera, con una niña muy pequeña); `plano-cine:entero` (una niña de la cabeza a los pies); `plano-cine:primer` (la cara de una niña, muy cerca); `plano-cine:zapatos` (solo unos pies en un charco); `plano-cine:entero-nota` (una niña de pie con un papel en la mano); `plano-cine:primer-sorpresa` (la cara de una niña sorprendida); `plano-cine:nota` (una mano con un papel que tiene un dibujo); `plano-cine:medio` (una niña de la cintura para arriba); `plano-cine:picado` (un niño visto desde lo alto, pequeño y con la sombra al lado); `plano-cine:techo` (una mesa redonda vista desde el techo, con una pizza en medio); `plano-cine:rueda` (un trozo de algo redondo con radios y dibujos en el borde); `plano-cine:contraplano` (la cara de una niña que habla y, delante, la espalda de un niño); `plano-cine:torcido` (una niña en un pasillo; toda la imagen está inclinada); `plano-cine:aire` (un velero a la izquierda que va hacia la derecha, con mucho mar delante); `plano-cine:contraluz` (una niña y un perro negros del todo, con el cielo naranja detrás); `plano-cine:linea` (dos personas vistas desde arriba, una raya de lado a lado y tres cámaras: A y B a un lado, C al otro); `plano-cine:fondo-borroso` (una niña nítida delante de una calle borrosa); `plano-cine:iris` (todo negro, menos un círculo con dos niños que se dan la mano); `plano-cine:gemelos` (el mismo niño dos veces, sentado a los dos lados de una mesa, con una raya en medio); `plano-cine:ojo-de-pez` (una habitación curvada dentro de un círculo y un perro con la nariz enorme); `plano-cine:recorrido` (una habitación desde arriba: una línea roja sale de la puerta, pasa por la mesa y la ventana y termina en el gato); `plano-cine:perspectiva` (una niña parece sostener en la mano a un niño diminuto, en la playa); `plano-cine:fuera-de-campo` (un marco rojo enseña a un hombre que cae de un tejado; debajo, fuera del marco, hay una colchoneta hinchable).

23 en la lista:

`plano-cine:general` Una calle entera, con una niña muy pequeña · `plano-cine:entero` Una niña de la cabeza a los pies · `plano-cine:primer` La cara de una niña, muy cerca · `plano-cine:zapatos` Solo unos pies en un charco · `plano-cine:entero-nota` Una niña de pie con un papel en la mano · `plano-cine:primer-sorpresa` La cara de una niña sorprendida · `plano-cine:nota` Una mano con un papel que tiene un dibujo · `plano-cine:medio` Una niña de la cintura para arriba · `plano-cine:picado` Un niño visto desde lo alto, pequeño y con la sombra al lado · `plano-cine:techo` Una mesa redonda vista desde el techo, con una pizza en medio · `plano-cine:rueda` Un trozo de algo redondo con radios y dibujos en el borde · `plano-cine:contraplano` La cara de una niña que habla y, delante, la espalda de un niño · `plano-cine:torcido` Una niña en un pasillo; toda la imagen está inclinada · `plano-cine:aire` Un velero a la izquierda que va hacia la derecha, con mucho mar delante · `plano-cine:contraluz` Una niña y un perro negros del todo, con el cielo naranja detrás · `plano-cine:linea` Dos personas vistas desde arriba, una raya de lado a lado y tres cámaras: A y B a un lado, C al otro · `plano-cine:fondo-borroso` Una niña nítida delante de una calle borrosa · `plano-cine:iris` Todo negro, menos un círculo con dos niños que se dan la mano · `plano-cine:gemelos` El mismo niño dos veces, sentado a los dos lados de una mesa, con una raya en medio · `plano-cine:ojo-de-pez` Una habitación curvada dentro de un círculo y un perro con la nariz enorme · `plano-cine:recorrido` Una habitación desde arriba: una línea roja sale de la puerta, pasa por la mesa y la ventana y termina en el gato · `plano-cine:perspectiva` Una niña parece sostener en la mano a un niño diminuto, en la playa · `plano-cine:fuera-de-campo` Un marco rojo enseña a un hombre que cae de un tejado; debajo, fuera del marco, hay una colchoneta hinchable

## rodaje

Un rodaje por dentro: aparatos, trucos, oficios y fallos entre dos tomas (Planeta Palomitas). `rodaje:croma-par` (una niña ante una tela verde y, después, en una selva); `rodaje:muneco` (dos fotos del mismo muñeco: en la segunda tiene un brazo levantado); `rodaje:foco` (un foco de rodaje encendido, sobre un trípode); `rodaje:micro-colado` (un niño y una niña hablan; por arriba asoma algo peludo en un palo); `rodaje:pertiguista` (alguien con auriculares sujeta un palo largo con un micrófono); `rodaje:operadora` (una persona mira por una cámara); `rodaje:maquilladora` (una persona pinta la cara a otra con una brocha); `rodaje:modista` (una persona cose un traje en un maniquí); `rodaje:raccord-bufanda` (el mismo niño en dos tomas: en una, con bufanda roja; en la otra, azul); `rodaje:ventilador` (un ventilador enorme con ruedas); `rodaje:luz-roja` (una puerta cerrada con una luz roja encendida encima); `rodaje:croma-amarillo` (una niña con jersey amarillo ante una tela verde); `rodaje:croma-verde` (una niña con jersey verde ante una tela verde); `rodaje:croma-rojo` (una niña con jersey rojo ante una tela verde); `rodaje:croma-blanco` (una niña con jersey blanco ante una tela verde); `rodaje:mano-colada` (cuatro fotos de un muñeco que levanta los brazos; en la tercera se ve una mano); `rodaje:ruidos` (una persona con zapatos en las manos golpea una tabla; en la pantalla, alguien camina); `rodaje:plancha` (una persona sacude una plancha fina de metal que cuelga); `rodaje:grua` (una cámara en la punta de un brazo muy largo, por encima de las casas); `rodaje:nieve-agosto` (en una calle con sol, una persona echa copos desde una escalera; otra lleva abrigo y otra, manga corta y gafas de sol); `rodaje:raccord-reloj` (la misma habitación en dos tomas; el reloj de la pared marca las 4 y las 4 y media); `rodaje:lluvia-regadera` (dentro, una niña ante una ventana mojada; fuera, alguien echa agua con una regadera junto a una cámara); `rodaje:dragon-verde` (un dragón verde de juguete delante de una tela con una interrogación); `rodaje:claqueta-5` (una claqueta: escena 8, toma 5); `rodaje:sombra-pertiga` (dos niños en una habitación; en la pared, sobre ellos, la sombra de un palo con algo peludo); `rodaje:helado` (un cucurucho bajo dos focos; las bolas siguen perfectas); `rodaje:estabilizador` (una persona camina con un chaleco del que sale un brazo que sujeta la cámara); `rodaje:bolitas` (una persona con traje oscuro lleno de bolitas salta; en la pantalla, un dragón salta igual); `rodaje:raccord-bocadillo` (una niña con un bocadillo: en la primera toma está medio comido; en la segunda, entero); `rodaje:coche-pantalla` (un coche parado sobre tacos en un estudio, con una pantalla detrás en la que se ve una carretera); `rodaje:guion` (una página de guion que empieza por EXT. PLAYA. DÍA); `rodaje:bocas` (la cabeza de un muñeco y seis bocas sueltas de formas distintas); `rodaje:maqueta` (un barco de juguete en una bañera; una persona enorme a su lado hace olas con la mano y una cámara graba); `rodaje:bolas-de-luz` (una persona sujeta una bola de espejo y una bola gris en la calle, delante de una cámara); `rodaje:raccord-sombras` (la misma niña en dos tomas: su sombra va a la izquierda y, después, a la derecha); `rodaje:capas` (un dibujo hecho en tres capas: montañas lejos, árboles en medio y arbustos muy cerca); `rodaje:panel` (una niña con el sol a un lado; al otro, alguien sujeta un panel blanco grande); `rodaje:torre` (una torre de cartón con cuatro cámaras alrededor, listas para grabar); `rodaje:pelota-dura` (cinco dibujos de una pelota que bota; en el suelo sigue igual de redonda).

39 en la lista:

`rodaje:croma-par` Una niña ante una tela verde y, después, en una selva · `rodaje:muneco` Dos fotos del mismo muñeco: en la segunda tiene un brazo levantado · `rodaje:foco` Un foco de rodaje encendido, sobre un trípode · `rodaje:micro-colado` Un niño y una niña hablan; por arriba asoma algo peludo en un palo · `rodaje:pertiguista` Alguien con auriculares sujeta un palo largo con un micrófono · `rodaje:operadora` Una persona mira por una cámara · `rodaje:maquilladora` Una persona pinta la cara a otra con una brocha · `rodaje:modista` Una persona cose un traje en un maniquí · `rodaje:raccord-bufanda` El mismo niño en dos tomas: en una, con bufanda roja; en la otra, azul · `rodaje:ventilador` Un ventilador enorme con ruedas · `rodaje:luz-roja` Una puerta cerrada con una luz roja encendida encima · `rodaje:croma-amarillo` Una niña con jersey amarillo ante una tela verde · `rodaje:croma-verde` Una niña con jersey verde ante una tela verde · `rodaje:croma-rojo` Una niña con jersey rojo ante una tela verde · `rodaje:croma-blanco` Una niña con jersey blanco ante una tela verde · `rodaje:mano-colada` Cuatro fotos de un muñeco que levanta los brazos; en la tercera se ve una mano · `rodaje:ruidos` Una persona con zapatos en las manos golpea una tabla; en la pantalla, alguien camina · `rodaje:plancha` Una persona sacude una plancha fina de metal que cuelga · `rodaje:grua` Una cámara en la punta de un brazo muy largo, por encima de las casas · `rodaje:nieve-agosto` En una calle con sol, una persona echa copos desde una escalera; otra lleva abrigo y otra, manga corta y gafas de sol · `rodaje:raccord-reloj` La misma habitación en dos tomas; el reloj de la pared marca las 4 y las 4 y media · `rodaje:lluvia-regadera` Dentro, una niña ante una ventana mojada; fuera, alguien echa agua con una regadera junto a una cámara · `rodaje:dragon-verde` Un dragón verde de juguete delante de una tela con una interrogación · `rodaje:claqueta-5` Una claqueta: escena 8, toma 5 · `rodaje:sombra-pertiga` Dos niños en una habitación; en la pared, sobre ellos, la sombra de un palo con algo peludo · `rodaje:helado` Un cucurucho bajo dos focos; las bolas siguen perfectas · `rodaje:estabilizador` Una persona camina con un chaleco del que sale un brazo que sujeta la cámara · `rodaje:bolitas` Una persona con traje oscuro lleno de bolitas salta; en la pantalla, un dragón salta igual · `rodaje:raccord-bocadillo` Una niña con un bocadillo: en la primera toma está medio comido; en la segunda, entero · `rodaje:coche-pantalla` Un coche parado sobre tacos en un estudio, con una pantalla detrás en la que se ve una carretera · `rodaje:guion` Una página de guion que empieza por EXT. PLAYA. DÍA · `rodaje:bocas` La cabeza de un muñeco y seis bocas sueltas de formas distintas · `rodaje:maqueta` Un barco de juguete en una bañera; una persona enorme a su lado hace olas con la mano y una cámara graba · `rodaje:bolas-de-luz` Una persona sujeta una bola de espejo y una bola gris en la calle, delante de una cámara · `rodaje:raccord-sombras` La misma niña en dos tomas: su sombra va a la izquierda y, después, a la derecha · `rodaje:capas` Un dibujo hecho en tres capas: montañas lejos, árboles en medio y arbustos muy cerca · `rodaje:panel` Una niña con el sol a un lado; al otro, alguien sujeta un panel blanco grande · `rodaje:torre` Una torre de cartón con cuatro cámaras alrededor, listas para grabar · `rodaje:pelota-dura` Cinco dibujos de una pelota que bota; en el suelo sigue igual de redonda

## sala-cine

La sala de cine, el proyector y las formas de enseñar imágenes (Planeta Palomitas). `sala-cine:hueco` (una fila de butacas con un espacio vacío, sin escalones, pintado de azul en el suelo junto al pasillo); `sala-cine:tapa-sombrero` (alguien con un sombrero muy alto, visto por detrás); `sala-cine:tapa-nino` (un niño muy bajito, visto por detrás); `sala-cine:tapa-nadie` (una butaca vacía); `sala-cine:tapa-corto` (una persona con el pelo corto, vista por detrás); `sala-cine:butaca` (una butaca roja de cine, en medio de una fila); `sala-cine:entrada` (una entrada de cine: sala 2, fila 7, butaca 12, hora 17:30); `sala-cine:proyector` (una máquina con dos carretes grandes que lanza un chorro de luz hacia una pantalla); `sala-cine:vestibulo` (la entrada de un cine con cuatro sitios marcados con letras: taquilla, mostrador de palomitas, puerta de la sala y aseos); `sala-cine:rollo` (un rollo de película con un trozo desenrollado en el que se ven muchas fotos pequeñas casi iguales); `sala-cine:publico-risa` (gente en sus butacas que se ríe con la boca abierta); `sala-cine:autocine` (de noche, coches aparcados en fila delante de una pantalla muy grande al aire libre); `sala-cine:gafas-rojo-azul` (unas gafas con un cristal rojo y otro azul); `sala-cine:gafas-oscuras` (unas gafas con los dos cristales negros); `sala-cine:gafas-claras` (unas gafas con los dos cristales transparentes); `sala-cine:gafas-amarillas` (unas gafas con los dos cristales amarillos); `sala-cine:tele-franjas` (una tele casi cuadrada en la que se ve una película con dos franjas negras, arriba y abajo); `sala-cine:letrero` (una pantalla con una niña; debajo, en letras: suena un piano); `sala-cine:linterna-magica` (una caja con una lámpara de aceite dentro y un tubo; el cristal lleva una casa cabeza abajo y en la pared se ve derecha); `sala-cine:cristal-rojo` (un papel blanco con un pez rojo, uno azul, uno verde y uno negro, y al lado un cristal rojo); `sala-cine:altavoces` (una sala desde arriba con la pantalla delante y altavoces: 1 al fondo, 2 a los lados y 3 junto a la pantalla; un avión va del fondo a la pantalla); `sala-cine:pantalla-antigua` (una pantalla casi cuadrada); `sala-cine:pantalla-ancha` (una pantalla muy ancha y baja); `sala-cine:pantalla-movil` (una pantalla alta y estrecha); `sala-cine:pantalla-redonda` (una pantalla redonda); `sala-cine:alfileres` (una tabla blanca llena de alfileres; un foco alumbra de lado y los que sobresalen dan sombra y forman una casa); `sala-cine:arena` (un cristal iluminado por debajo con un pez dibujado en arena; unas zonas son claras y otras, muy oscuras).

27 en la lista:

`sala-cine:hueco` Una fila de butacas con un espacio vacío, sin escalones, pintado de azul en el suelo junto al pasillo · `sala-cine:tapa-sombrero` Alguien con un sombrero muy alto, visto por detrás · `sala-cine:tapa-nino` Un niño muy bajito, visto por detrás · `sala-cine:tapa-nadie` Una butaca vacía · `sala-cine:tapa-corto` Una persona con el pelo corto, vista por detrás · `sala-cine:butaca` Una butaca roja de cine, en medio de una fila · `sala-cine:entrada` Una entrada de cine: sala 2, fila 7, butaca 12, hora 17:30 · `sala-cine:proyector` Una máquina con dos carretes grandes que lanza un chorro de luz hacia una pantalla · `sala-cine:vestibulo` La entrada de un cine con cuatro sitios marcados con letras: taquilla, mostrador de palomitas, puerta de la sala y aseos · `sala-cine:rollo` Un rollo de película con un trozo desenrollado en el que se ven muchas fotos pequeñas casi iguales · `sala-cine:publico-risa` Gente en sus butacas que se ríe con la boca abierta · `sala-cine:autocine` De noche, coches aparcados en fila delante de una pantalla muy grande al aire libre · `sala-cine:gafas-rojo-azul` Unas gafas con un cristal rojo y otro azul · `sala-cine:gafas-oscuras` Unas gafas con los dos cristales negros · `sala-cine:gafas-claras` Unas gafas con los dos cristales transparentes · `sala-cine:gafas-amarillas` Unas gafas con los dos cristales amarillos · `sala-cine:tele-franjas` Una tele casi cuadrada en la que se ve una película con dos franjas negras, arriba y abajo · `sala-cine:letrero` Una pantalla con una niña; debajo, en letras: suena un piano · `sala-cine:linterna-magica` Una caja con una lámpara de aceite dentro y un tubo; el cristal lleva una casa cabeza abajo y en la pared se ve derecha · `sala-cine:cristal-rojo` Un papel blanco con un pez rojo, uno azul, uno verde y uno negro, y al lado un cristal rojo · `sala-cine:altavoces` Una sala desde arriba con la pantalla delante y altavoces: 1 al fondo, 2 a los lados y 3 junto a la pantalla; un avión va del fondo a la pantalla · `sala-cine:pantalla-antigua` Una pantalla casi cuadrada · `sala-cine:pantalla-ancha` Una pantalla muy ancha y baja · `sala-cine:pantalla-movil` Una pantalla alta y estrecha · `sala-cine:pantalla-redonda` Una pantalla redonda · `sala-cine:alfileres` Una tabla blanca llena de alfileres; un foco alumbra de lado y los que sobresalen dan sombra y forman una casa · `sala-cine:arena` Un cristal iluminado por debajo con un pez dibujado en arena; unas zonas son claras y otras, muy oscuras

## tira-cine

Tiras de película y trozos ya montados (Planeta Palomitas). `tira-cine:globo-hueco` (tres globos cada vez más grandes y un hueco antes del último); `tira-cine:pelota-hueco` (una pelota que cae, un hueco y la pelota que sube); `tira-cine:huevo` (un huevo se suelta de una mano, cae y se rompe); `tira-cine:pajaro-ciclo` (cuatro dibujos de un pájaro que mueve las alas, con las letras A, B, C y D); `tira-cine:coches` (dos tiras de cuatro dibujos: el coche A avanza poco y el B, mucho); `tira-cine:lenta` (dos tiras del mismo salto: la A tiene tres dibujos y la B, seis); `tira-cine:cara-perro-susto` (tres fotos: un niño sonríe, un perro enseña los dientes y el niño se asusta); `tira-cine:acercar-hueco` (tres imágenes de una niña cada vez más cerca y un hueco al final); `tira-cine:raya-de-sonido` (un trozo de película: tres dibujos en columna y, a la derecha, una raya con ondas); `tira-cine:agujeros` (un trozo de película con agujeros en los bordes, sobre una rueda con dientes); `tira-cine:montaje-tren` (dos filas de trozos: arriba, las imágenes de una habitación y de un tren; abajo, el sonido del tren empieza antes que su imagen).

11 en la lista:

`tira-cine:globo-hueco` Tres globos cada vez más grandes y un hueco antes del último · `tira-cine:pelota-hueco` Una pelota que cae, un hueco y la pelota que sube · `tira-cine:huevo` Un huevo se suelta de una mano, cae y se rompe · `tira-cine:pajaro-ciclo` Cuatro dibujos de un pájaro que mueve las alas, con las letras A, B, C y D · `tira-cine:coches` Dos tiras de cuatro dibujos: el coche A avanza poco y el B, mucho · `tira-cine:lenta` Dos tiras del mismo salto: la A tiene tres dibujos y la B, seis · `tira-cine:cara-perro-susto` Tres fotos: un niño sonríe, un perro enseña los dientes y el niño se asusta · `tira-cine:acercar-hueco` Tres imágenes de una niña cada vez más cerca y un hueco al final · `tira-cine:raya-de-sonido` Un trozo de película: tres dibujos en columna y, a la derecha, una raya con ondas · `tira-cine:agujeros` Un trozo de película con agujeros en los bordes, sobre una rueda con dientes · `tira-cine:montaje-tren` Dos filas de trozos: arriba, las imágenes de una habitación y de un tren; abajo, el sonido del tren empieza antes que su imagen

## caida-cine

Cinco dibujos de una pelota que cae, a la vez: `caida-cine:iguales`, `caida-cine:acelera`, `caida-cine:frena`, `caida-cine:salta`.

4 en la lista:

`caida-cine:iguales` Siempre la misma distancia · `caida-cine:acelera` Cada vez más separadas · `caida-cine:frena` Cada vez más juntas · `caida-cine:salta` Distancias sin orden

## etiqueta

Un producto con su etiqueta: `etiqueta:pelota=4.50`. Precios: `3` («3 €»), `4.50` («4,50 €»), `80c` («80 cént.»), `_` («?»). Detrás: `:antes=6` (precio viejo tachado), `:menos=20` (chapa «−20 %»), `:kg` («el kilo»). Productos: pan, leche, manzana, pera, platano, naranja, tomate, zanahoria, patata, huevo, queso, yogur, zumo, agua, helado, galleta, bocadillo, chocolate, caramelo, tarta, cereales, aceite, lapiz, boli, goma, cuaderno, libro, regla, tijeras, pegamento, pinturas, mochila, pelota, cometa, peonza, coche, oso, puzle, dado, globo, cromo, comic, patinete, bici, camiseta, gorra, calcetines, zapatillas, gafas, paraguas, planta, flor, taza, vela, jabon, entrada, billete, regalo.

8 en la lista:

`etiqueta:pelota=4.50` Pelota con su precio · `etiqueta:pan=80c` Pan con su precio · `etiqueta:cometa=12` Cometa con su precio · `etiqueta:mochila=_` Mochila con su precio · `etiqueta:camiseta=9:antes=12` Camiseta con su precio · `etiqueta:zapatillas=30:menos=20` Zapatillas con su precio · `etiqueta:manzana=1.80:kg` Manzana con su precio · `etiqueta:bici=_:antes=120:menos=25` Bici con su precio

## escaparate

Una tienda con 2 a 6 productos y sus precios: `escaparate:pelota=4.50,cometa=7,libro=9.95,puzle=12` (con `_`, un precio por descubrir; `3xlapiz=1` pinta tres lápices juntos y el precio es el del grupo). Los mismos productos que `etiqueta:`.

4 en la lista:

`escaparate:pelota=4.50,cometa=7,libro=9.95` Escaparate con precios · `escaparate:pan=1,leche=80c,queso=3,manzana=50c` Escaparate con precios · `escaparate:lapiz=60c,goma=40c,cuaderno=2,regla=1,mochila=20` Escaparate con precios · `escaparate:helado=2,zumo=1,agua=1,bocadillo=3,galleta=50c,platano=30c` Escaparate con precios

## carta

Pizarra de precios, solo con letras: `carta:titulo:cosa=precio,cosa=precio` (de 2 a 6): `carta:bar:bocadillo=3.50,zumo=1.80`. El título y las cosas son palabras (`_` es un espacio): `carta:zoo:nino=6,adulto=10.50`. Precio `_`: interrogación.

4 en la lista:

`carta:bar:bocadillo=3.50,zumo=1.80,agua=1.20` Lista de precios · `carta:zoo:nino=6,adulto=10.50,familia=28` Lista de precios · `carta:feria:noria=2.50,tiovivo=2,coches=3,castillo=_` Lista de precios · `carta:heladeria:una_bola=1.70,dos_bolas=2.60,granizado=2` Lista de precios

## tique

Tique de compra: `tique:pan=1.20,3xyogur=0.60,leche=0.95` (de 1 a 6 líneas; el precio es el de UNA unidad y en el tique sale lo que cuestan todas; con `:unidad` se escribe también «3 × 0,60»). Vale cualquier palabra, no solo las que tienen dibujo. El total se suma solo; `:total=_` lo tapa y `:total=no` lo quita. `:entrega=5` añade lo entregado y el cambio (`:cambio=_` lo tapa). Un precio `_` se tapa si se escribe el total (`pan=_,leche=0.95:total=2.15`). Un total que no cuadra da error, salvo con `:mal` (para buscar el fallo).

7 en la lista:

`tique:pan=1.20,leche=0.95` Tique de compra · `tique:pan=1.20,3xyogur=0.60,leche=0.95:total=_` Tique de compra · `tique:libro=7.50,lapiz=0.80:entrega=10` Tique de compra · `tique:libro=7.50,lapiz=0.80:entrega=10:cambio=_` Tique de compra · `tique:4xzumo=0.50,queso=3.25:unidad` Tique de compra · `tique:pan=_,leche=0.95:total=2.15` Tique de compra · `tique:pan=1.20,queso=3:total=5.20:mal` Tique de compra

## lista-compra

Papel con la lista: `lista-compra:pan,2xleche,6xhuevo` (de 2 a 6 cosas con dibujo; las de `etiqueta:`). Con precios (`pan=1.20,leche=0.95`; el precio es el de cada uno: «2 cuadernos, a 1,50 €») y, al final, `:tengo=5` («Tengo 5 €») o `:hecho=pan+leche` (ya marcadas).

4 en la lista:

`lista-compra:pan,2xleche,6xhuevo` Lista de la compra · `lista-compra:pan=1.20,leche=0.95,queso=3.50` Lista de la compra · `lista-compra:manzana,yogur,zumo,pan:hecho=manzana+pan` Lista de la compra · `lista-compra:2xcuaderno=1.50,goma=60c,regla=1:tengo=5` Lista de la compra

## dinero-en

Dinero en un sitio: `dinero-en:<sitio>:2e+50c+3x10c`. Sitios (y piezas que caben): monedero (12), bandeja (10), bolsillo (8), suelto (15), cerdito (12), bote (14). `suelto` las pinta giradas y desordenadas, para tener que buscarlas. Piezas: `1c` a `50c`, `1e`, `2e`, `5e`… `200e`, unidas con `+` y con `3x` delante para repetir.

14 en la lista:

`dinero-en:monedero:2e+1e+50c` Monedero abierto · `dinero-en:monedero:10e+5e+2e+20c` Monedero abierto · `dinero-en:monedero:1e+50c+2x20c+10c+3x5c` Monedero abierto · `dinero-en:bandeja:50c+20c+10c` Bandeja del cambio · `dinero-en:bandeja:5e+2e+50c+5c` Bandeja del cambio · `dinero-en:bolsillo:1e+20c+20c` Dinero que sale de un bolsillo · `dinero-en:bolsillo:5e+2e+10c` Dinero que sale de un bolsillo · `dinero-en:suelto:3x20c+2x10c+50c+5c` Monedas y billetes sueltos · `dinero-en:suelto:2e+2e+1e+50c+50c+20c` Monedas y billetes sueltos · `dinero-en:suelto:20e+10e+5e+2e` Monedas y billetes sueltos · `dinero-en:cerdito:2e+1e+1e+50c+20c` Hucha transparente · `dinero-en:cerdito:5e+2e+2e+1e` Hucha transparente · `dinero-en:bote:4x1e+3x50c+2x20c` Bote de cristal con dinero · `dinero-en:bote:10e+10e+5e` Bote de cristal con dinero

## pilas

Montones ordenados para contar: `pilas:10e=2,1e=5,20c=3` (de 1 a 4 montones; hasta 10 monedas o 6 billetes en cada uno). Las monedas se ven de canto, una a una, y debajo pone de cuánto son.

4 en la lista:

`pilas:1e=5,50c=4` Montones de monedas y billetes · `pilas:10e=2,1e=5,20c=3` Montones de monedas y billetes · `pilas:2e=10` Montones de monedas y billetes · `pilas:5e=3,2e=4,1e=1,50c=6` Montones de monedas y billetes

## pago

Lo que se compra y con qué se paga: `pago:pelota=4.50:5e+2e` (hasta 6 piezas). Los mismos productos y precios que `etiqueta:`. Si el dinero no llega, vale (para preguntar cuánto falta).

4 en la lista:

`pago:pelota=4.50:5e` Un producto y el dinero para pagarlo · `pago:libro=12:10e+5e` Un producto y el dinero para pagarlo · `pago:helado=2.20:1e+1e+50c` Un producto y el dinero para pagarlo · `pago:mochila=18:10e+5e` Un producto y el dinero para pagarlo

## cajero

Un cajero automático con lo que pone en la pantalla: `cajero:saldo=85,sacar=20` (de 1 a 3 líneas palabra=euros; `_` es una interrogación). Con `:20e+10e` al final, los billetes que salen (hasta 4).

4 en la lista:

`cajero:saldo=85` Cajero automático · `cajero:saldo=85,sacar=20,queda=_` Cajero automático · `cajero:sacar=70:50e+20e` Cajero automático · `cajero:sacar=_:20e+20e+10e` Cajero automático

## oferta

Cartel de oferta: `oferta:2x1:yogur=1.20`, `oferta:3x2:zumo=2` (precio de uno), `oferta:20:zapatillas=40` («−20 %» y el precio de antes), `oferta:mitad:cuaderno=3` («La 2 a mitad de precio»: la segunda unidad), `oferta:lote-3:calcetines=5` («3 por 5 €»).

5 en la lista:

`oferta:2x1:yogur=1.20` Cartel de oferta · `oferta:3x2:zumo=2` Cartel de oferta · `oferta:20:zapatillas=40` Cartel de oferta · `oferta:mitad:cuaderno=3` Cartel de oferta · `oferta:lote-3:calcetines=5` Cartel de oferta

## comparar

Dos o tres paquetes de lo mismo (o de cosas distintas) con su precio y una letra: `comparar:6xhuevo=1.80,12xhuevo=3` (hasta 12 en cada uno). Para «¿Cuál sale mejor?».

3 en la lista:

`comparar:6xhuevo=1.80,12xhuevo=3` Paquetes para comparar · `comparar:2xyogur=1,4xyogur=1.80,8xyogur=3.20` Paquetes para comparar · `comparar:1xcuaderno=2,3xcuaderno=5` Paquetes para comparar

## trueque

Un cambio sin dinero: `trueque:3xmanzana:1xpan` (hasta 6 cosas a cada lado; con las de `etiqueta:`). `trueque:2xhuevo:_` deja el otro lado por descubrir.

3 en la lista:

`trueque:3xmanzana:1xpan` Un trueque · `trueque:1xqueso:4xpera` Un trueque · `trueque:2xhuevo:_` Un trueque

## ahorro

Gráfica de lo que hay en la hucha cada semana: `ahorro:5,10,15,20:meta=40` (de 2 a 8 cantidades en euros, hasta 200; `_` es una barra por descubrir). Detrás: `:meta=40` (raya roja), `:para=patinete` (lo que se quiere comprar, con dibujo) y `:mes` o `:dia` en vez de semana. La escala se elige sola.

4 en la lista:

`ahorro:5,10,15,20:meta=40` Gráfica de ahorro · `ahorro:3,6,9,12,_` Gráfica de ahorro · `ahorro:10,20,25,40:mes:meta=50:para=patinete` Gráfica de ahorro · `ahorro:2,4,3,7,9:dia` Gráfica de ahorro

## presupuesto

Cuentas de un plan: `presupuesto:fiesta=50:globo=8,tarta=15,regalo=12` (título y dinero que hay; de 2 a 5 gastos con dibujo o con palabras). La última línea dice lo que queda, calculado solo; `:queda=_` lo tapa y `:queda=no` lo quita. Si se gasta más de lo que hay, solo vale con `:queda=_` o `:queda=no`.

3 en la lista:

`presupuesto:fiesta=50:globo=8,tarta=15,regalo=12` Presupuesto · `presupuesto:excursion=30:autobus=12,entrada=6,bocadillo=4:queda=_` Presupuesto · `presupuesto:huerto=20:planta=9,pala=7.50,semillas=2:queda=no` Presupuesto

## bascula

La báscula de la frutería: `bascula:manzana=1.80:2` (producto, precio del kilo y kilos: 1, 1.5, 0.5…). El importe se calcula solo; con `:_` detrás, se tapa.

3 en la lista:

`bascula:manzana=1.80:2` Báscula con el precio del kilo · `bascula:naranja=1.20:1.5:_` Báscula con el precio del kilo · `bascula:queso=12:0.5` Báscula con el precio del kilo

## dinero-antiguo

Con qué se ha pagado en otros tiempos: `dinero-antiguo:<cual>`. Hay: concha, sal, cacao, plata, buho, agujero, peseta, duro, veinticinco, oro. `agujero` es una moneda china; `plata`, un denario romano; `buho`, de la antigua Atenas. Dibujos sencillos, no copias. En el `alt`, lo que se ve («Una moneda con un búho»), sin decir de dónde es si se pregunta.

10 en la lista:

`dinero-antiguo:concha` Conchas · `dinero-antiguo:sal` Sal · `dinero-antiguo:cacao` Granos de cacao · `dinero-antiguo:plata` Moneda antigua de plata · `dinero-antiguo:buho` Moneda griega antigua · `dinero-antiguo:agujero` Moneda con un agujero cuadrado · `dinero-antiguo:peseta` Una moneda de peseta · `dinero-antiguo:duro` Una moneda de cinco pesetas · `dinero-antiguo:veinticinco` Una moneda de 25 pesetas · `dinero-antiguo:oro` Una moneda de oro

## castillo

`castillo:<parte>` con una flecha, `castillo:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `castillo:entero` sin flechas. Partes: torre, almenas, puente-levadizo, foso, muralla, torre-homenaje, saetera, bandera, puerta. Preguntar: la torre del homenaje es la más alta y fuerte: allí vivía el señor y era el último refugio; la saetera es estrecha por fuera y ancha por dentro, para disparar sin que te den. Ojo: ya se pregunta el nombre del foso, la torre, las almenas, el puente levadizo, la puerta y la bandera (historia-1-124, 1-125, 1-205, 2-118, 2-119, 2-206).

10 en la lista:

`castillo:entero` Castillo medieval · `castillo:torre` torre · `castillo:almenas` almenas · `castillo:puente-levadizo` puente levadizo · `castillo:foso` foso · `castillo:muralla` muralla · `castillo:torre-homenaje` torre del homenaje · `castillo:saetera` saetera · `castillo:bandera` bandera · `castillo:puerta` puerta

## monumento

`monumento:<cual>`, sobre blanco. Para señalar una parte con una flecha: `castillo:`, `catedral:`, `templo:`, `puente:`, `mezquita:`, `arco:`, `columna:` y `piramide-dentro:`. Para pensar la forma vista desde el cielo, `desde-arriba:`.

Ficha de cada uno, para escribir preguntas. **alt**: no dice ni el nombre ni el sitio; si lo que preguntas sale en él, quítalo. **Preguntar**: datos ya contrastados. **Ojo**: lo que no se pregunta y lo que ya preguntan otros planetas.

- `monumento:alhambra` — alt: «Patio con una fuente sobre animales de piedra y una galería de arcos». **Preguntar**: Quién sujeta la fuente (doce leones de mármol) y por dónde sale el agua (por la boca). Para qué tanta agua en un palacio: refresca, suena y adorna. Lo mandó hacer el sultán Muhammad V en el siglo XIV. En la fuente y en las paredes hay poemas escritos. **Ojo**: Se ven cinco leones de los doce: no pidas contarlos. Ya están la ciudad (geo-espana-1-011), los nazaríes (historia-2-022), el Darro (geo-espana-4-065) y Washington Irving (mitologia-4-018).
- `monumento:sagrada-familia` — alt: «Iglesia con torres muy altas y puntiagudas; la del centro acaba en una cruz». **Preguntar**: Se empezó en 1882 y Gaudí sabía que no la vería terminada. Dentro, las columnas se abren como árboles. Tendrá 18 torres; la más alta, la de Jesucristo, se acabó en 2026 y mide 172,5 m: es la iglesia más alta del mundo. Se paga con donativos y entradas. **Ojo**: No pidas contar torres: se ven cinco. Ya está la ciudad (geo-espana-1-010, arte-musica-3-119).
- `monumento:giralda` — alt: «Torre alta de ladrillo con campanas y una figura en la punta». **Preguntar**: Primero fue el alminar de una mezquita y después, el campanario de la catedral. Por dentro se sube por rampas, tan anchas que se podía ir a caballo. La figura de arriba, el Giraldillo, es una veleta: gira con el viento, y de ahí el nombre. La parte de abajo y la de las campanas son de épocas distintas. **Ojo**: Mide unos 100 m. Ya está la ciudad (geo-espana-1-045).
- `monumento:mezquita-cordoba` — alt: «Sala con columnas y arcos dobles de rayas rojas y blancas». **Preguntar**: Por qué hay dos arcos, uno encima de otro: las columnas, muchas aprovechadas de edificios más antiguos, eran cortas y así el techo quedaba más alto. De qué son las rayas: ladrillo rojo y piedra clara. Los de abajo son de herradura y los de arriba, de medio punto. Tiene más de 800 columnas y, en medio, una catedral. **Ojo**: Ya están el tipo de arco (arte-musica-4-081) y que no se hizo de una vez (historia-4-077).
- `monumento:alcazar-segovia` — alt: «Castillo sobre una roca, con tejados azules en punta y una torre con torrecitas». **Preguntar**: Por qué lo pusieron en lo alto de una roca, entre dos ríos: solo se podía atacar por un lado. Ha sido fortaleza, palacio de reyes, cárcel y escuela de artilleros. Los tejados son de pizarra. **Ojo**: Ya está que parece la proa de un barco (geo-espana-2-076).
- `monumento:murallas-avila` — alt: «Muro de piedra con muchas torres redondeadas y una puerta». **Preguntar**: Mide unos 2,5 km y tiene 87 torreones y nueve puertas. Para qué sobresalen las torres: para ver y defender el pie del muro. Una parte de la catedral también es muralla. **Ojo**: El dibujo solo enseña un trozo: no pidas contar torres. Ya está la ciudad (geo-espana-3-021).
- `monumento:catedral-santiago` — alt: «Iglesia con dos torres gemelas y una escalera doble delante». **Preguntar**: Es el final del Camino de Santiago. El botafumeiro es un incensario enorme que mueven entre ocho personas con una cuerda. Detrás de esta fachada barroca está otra entrada más antigua, románica: el Pórtico de la Gloria, del maestro Mateo. **Ojo**: No des el peso del botafumeiro: cambia según quien lo cuente. Ya está la concha de los peregrinos (historia-3-017).
- `monumento:catedral-burgos` — alt: «Iglesia con dos agujas caladas y una ventana redonda con una estrella». **Preguntar**: Es gótica: agujas, arcos apuntados y rosetón. Qué forma se ve en el rosetón (una estrella de seis puntas). Las agujas tienen agujeros, como un encaje de piedra. El Papamoscas es un muñeco que abre la boca cuando dan las horas. **Ojo**: Se empezó en 1221, pero las agujas son de más de dos siglos después: di «se empezó».
- `monumento:torre-de-hercules` — alt: «Torre cuadrada de piedra con una luz arriba, sobre el mar». **Preguntar**: Es un faro que hicieron los romanos y que todavía se enciende: el más antiguo que sigue funcionando. La franja inclinada de las paredes recuerda la rampa por la que se subía por fuera. Leyenda: Hércules venció al gigante Gerión y levantó la torre encima. **Ojo**: No preguntes el siglo exacto. Ya está la ciudad (geo-espana-3-020).
- `monumento:teatro-romano-merida` — alt: «Gradas en semicírculo delante de un escenario con columnas y estatuas». **Preguntar**: ¿Teatro o anfiteatro? En el teatro, medio círculo y actores; en el anfiteatro, el círculo entero y gladiadores. Por qué suben las gradas: para que todos vean y oigan. La gente importante se sentaba abajo. Lo mandó hacer Agripa hace unos 2000 años, y en verano todavía hay teatro. **Ojo**: No des cuánta gente cabía. Ya está la ciudad (arte-musica-4-088, historia-3-118).
- `monumento:puerta-de-alcala` — alt: «Puerta de piedra con varios huecos y un escudo arriba». **Preguntar**: Cuántos huecos tiene (cinco) y cuáles acaban en arco (tres). Por los grandes entraban los carruajes y por los dos rectos de los lados, la gente a pie. Era una puerta de la ciudad. La diseñó Sabatini para Carlos III y es de 1778: más antigua que la Puerta de Brandeburgo y que el Arco de Triunfo de París. **Ojo**: No la pongas en la misma pregunta que `arco-de-triunfo` si hay que saber el nombre.
- `monumento:palacio-real-madrid` — alt: «Edificio claro y muy ancho, con muchas ventanas y un reloj». **Preguntar**: ¿Vive ahí la familia real? No: se usa en actos importantes y se puede visitar. Se levantó donde estaba el viejo Alcázar, que ardió en la Nochebuena de 1734. **Ojo**: Ya están las más de 3000 estancias (geo-espana-2-059).
- `monumento:guggenheim-bilbao` — alt: «Edificio de planchas de metal curvadas, junto a una ría». **Preguntar**: Qué hay dentro: arte moderno. Qué animales gigantes lo acompañan: un perro cubierto de flores y una araña. Por qué cambia de color: las planchas reflejan la luz. Para diseñarlo se usó un programa de ordenador pensado para hacer aviones. **Ojo**: Ya están la ciudad (arte-musica-2-089, 3-104) y el titanio (arte-musica-4-082).
- `monumento:ciudad-artes-valencia` — alt: «Edificio blanco y curvo que se refleja en el agua». **Preguntar**: A qué parte del cuerpo se parece (a un ojo, con su párpado). Dentro hay un cine con una pantalla enorme. Está en el antiguo cauce del Turia: el río se desvió después de una gran riada. **Ojo**: Ya están la ciudad (geo-espana-2-015) y Calatrava (geo-espana-4-053).
- `monumento:basilica-del-pilar` — alt: «Iglesia con torres en las esquinas y cúpulas de tejas de colores, junto a un río». **Preguntar**: Cuántas torres tiene (cuatro, se ven todas). De qué son los colores de las cúpulas: de tejas de cerámica esmaltada. Goya pintó dos de sus techos. **Ojo**: Tiene once cúpulas y no se ven todas: no pidas contarlas. Ya están el río y la ciudad (geo-espana-2-073).
- `monumento:castillo-de-olite` — alt: «Castillo con muchas torres distintas y tejados en punta». **Preguntar**: Era un palacio para vivir con lujo, no solo para defenderse: tenía un jardín en alto y animales traídos de lejos, como leones. Lo mandó ampliar Carlos III el Noble, rey de Navarra. **Ojo**: Ese Carlos III no es el de la Puerta de Alcalá. Si lo pones con `castillo-de-baviera` o `alcazar-segovia`, pregunta por algo que se vea.
- `monumento:santa-maria-del-naranco` — alt: «Edificio pequeño de piedra con un balcón de tres arcos y una escalera». **Preguntar**: Es arte asturiano, más antiguo que el románico y que el gótico. Lo mandó hacer el rey Ramiro I hace más de mil años. Se cree que nació como palacio y que después fue iglesia. Cuántos arcos tiene el balcón (tres). **Ojo**: Di siempre «se cree» al hablar del palacio.
- `monumento:casas-colgadas` — alt: «Casas con balcones de madera asomadas a un precipicio». **Preguntar**: Por qué se construyó hasta el borde: la ciudad está en lo alto, entre dos barrancos, y faltaba sitio. De qué son los balcones (de madera). En una de ellas hay un museo de arte abstracto. El río que hizo el barranco es el Huécar. **Ojo**: Ya está que no están en Teruel (geo-espana-2-097).
- `monumento:dragon-park-guell` — alt: «Animal de cuatro patas cubierto de trocitos de cerámica, que echa agua». **Preguntar**: Con qué está cubierto: con azulejos rotos, que así se aprovechan y se adaptan a las curvas. El agua viene de un depósito que recoge la lluvia. El parque iba a ser un barrio de casas y casi nadie quiso comprarlas. **Ojo**: Unos lo llaman dragón y otros, salamandra: no pongas los dos como opciones. Ya están la ciudad (geo-espana-1-084), Gaudí (arte-musica-2-025) y el trencadís (arte-musica-3-024).
- `monumento:molinos-de-consuegra` — alt: «Edificios blancos con aspas en una colina y un castillo detrás». **Preguntar**: Por qué están en lo alto: allí sopla más el viento. Qué se hacía dentro: moler trigo. Las aspas llevaban telas, como las velas de un barco. El tejado gira, empujado con un palo muy largo, para ponerse de cara al viento. **Ojo**: No digas cuántos hay. Ya están los gigantes de don Quijote (lengua-3-098).
- `monumento:puente-de-vizcaya` — alt: «Puente de hierro altísimo con una cabina colgada de cables». **Preguntar**: Por qué es tan alto y lleva la cabina colgada: para que los barcos pasaran por debajo sin hacer cuestas enormes. Es de 1893 y fue el primero del mundo de su clase. Todavía cruza a personas y coches. **Ojo**: Ya está la barquilla que cruza la ría (geo-espana-2-072).
- `monumento:torre-del-oro` — alt: «Torre de muchos lados con almenas, junto a un río». **Preguntar**: ¿Está hecha de oro? No: brillaba al sol por el color claro de su mortero. Para qué servía: para vigilar el río y el puerto. La parte de abajo tiene doce lados. Hoy es un museo de barcos. El río es el Guadalquivir. **Ojo**: No digas que estuvo cubierta de oro: es una leyenda.
- `monumento:taula` — alt: «Dos piedras enormes: una de pie y otra tumbada encima». **Preguntar**: Qué letra parece (una T). «Taula» quiere decir «mesa». Son de la Prehistoria, solo hay en Menorca y estaban en lugares donde se reunían para ceremonias. **Ojo**: Se distingue del `dolmen` (una losa sobre varias piedras) y del `menhir` (una sola).
- `monumento:talayot` — alt: «Torre baja y ancha de piedras grandes con una puerta pequeña». **Preguntar**: Las piedras están colocadas una sobre otra, sin cemento. Es de la Prehistoria: ¿es más antiguo que un castillo?. **Ojo**: Para qué servía no está claro: no lo preguntes. Ya está el nombre (historia-4-002).
- `monumento:drago-canario` — alt: «Árbol de tronco gordo junto a una casa blanca con balcón de madera». **Preguntar**: Es un árbol, y está protegido como un monumento. Su savia es roja: la llamaban «sangre de drago». No se le puede contar la edad por los anillos, porque no los tiene. Los balcones de madera son típicos de las casas canarias. **Ojo**: No preguntes cuántos años tiene. Ya está que es de Tenerife y parece un paraguas (geo-espana-2-061).
- `monumento:torre-mudejar` — alt: «Torre de ladrillo con cerámica verde y blanca y un paso por debajo». **Preguntar**: De qué está hecha y adornada: ladrillo y cerámica. Por debajo pasa una calle. Leyenda: dos maestros enamorados de la misma joven, Zoraida, compitieron por hacer la torre más bonita. **Ojo**: Ya está el nombre del estilo (historia-4-035).
- `monumento:castillo-de-bellver` — alt: «Castillo de piedra en una colina, con una torre aparte unida por un puente». **Preguntar**: Qué forma tiene visto desde arriba (redonda; empareja con `desde-arriba:castillo-redondo`). Por qué la torre más alta está separada: era el último refugio. Su nombre quiere decir «bella vista». Fue casa de reyes y después, prisión. **Ojo**: Di «uno de los pocos castillos redondos», no «el único».
- `monumento:capricho-de-gaudi` — alt: «Casa con una torre cubierta de flores amarillas de cerámica». **Preguntar**: Qué flor se repite en las paredes (el girasol). Gaudí también construyó fuera de Cataluña: esta casa está en Cantabria. **Ojo**: Se parece poco a `casa-batllo`: se pueden poner juntas.
- `monumento:gallinero-de-santo-domingo` — alt: «Hueco en una pared de piedra con un gallo y una gallina». **Preguntar**: Qué animales viven dentro de una catedral. Son de verdad y los cambian cada pocas semanas. Está en el Camino de Santiago. Leyenda: allí «cantó la gallina después de asada». **Ojo**: Cuenta la leyenda sin el ahorcado.
- `monumento:auditorio-de-tenerife` — alt: «Edificio blanco con un tejado curvo, junto al mar». **Preguntar**: A qué se parece el tejado (a una ola). Qué se hace dentro: conciertos y ópera. **Ojo**: No lo confundas con `opera-de-sidney`, que tiene varias puntas. Este es una sola ola.
- `monumento:catedral-de-murcia` — alt: «Iglesia de fachada curva con tres puertas y una torre muy alta al lado». **Preguntar**: La torre tardó más de dos siglos en hacerse, y por eso cada piso es de un estilo. La fachada es barroca: curvas, estatuas y muchos adornos. Cuántas puertas se ven (tres). **Ojo**: Mejor «¿por qué cambia de un piso a otro?» que el nombre de cada estilo.
- `monumento:monasterio-del-escorial` — alt: «Edificio enorme con muchísimas ventanas, torres en las esquinas y una cúpula». **Preguntar**: Qué había dentro: monasterio, palacio, iglesia, biblioteca y tumbas de reyes. Se hizo en unos 21 años. Es de granito, con tejados de pizarra. Según la tradición, por arriba tiene forma de parrilla, por san Lorenzo (empareja con `desde-arriba:monasterio`). **Ojo**: Lo de la parrilla, siempre como tradición. Ya está Felipe II (historia-2-073).
- `monumento:casa-batllo` — alt: «Casa de colores con balcones raros y un tejado de escamas». **Preguntar**: A qué recuerdan el tejado (al lomo de un dragón), los balcones (a antifaces) y las columnas (a huesos). Casi no tiene líneas rectas: Gaudí se fijaba en la naturaleza. Es modernista. **Ojo**: Di «recuerdan a», no «son»: Gaudí no lo dejó explicado.
- `monumento:iglesia-romanica` — alt: «Iglesia de piedra con dos torres redondas y ventanas pequeñas». **Preguntar**: Por qué las ventanas son tan pequeñas: los muros, muy gruesos, aguantan el peso del techo. Es románica: arcos de medio punto. ¿Cuál es más antigua, esta o una gótica (`catedral:entero`)? Bajo el tejado tiene unas 300 figuritas de piedra: animales, monstruos y personas. **Ojo**: Ya están el orden de los estilos (arte-musica-3-066) y el arco de medio punto (arte-musica-4-080).
- `monumento:templo-de-debod` — alt: «Dos puertas de piedra y un templo pequeño rodeados de agua». **Preguntar**: Cómo llegó a Madrid un templo egipcio: en barco, desmontado y con las piedras numeradas. Por qué lo regaló Egipto: España ayudó a salvar otros templos del agua de un embalse. Es más antiguo que la ciudad en la que está. **Ojo**: Ya está el traslado de Abu Simbel (geo-mundo-4-036): no hagas la misma.
- `monumento:sinagoga-de-toledo` — alt: «Sala blanca con muchos pilares y arcos». **Preguntar**: Una sinagoga es donde se reúnen y rezan los judíos. Esta la hicieron artesanos musulmanes, después fue iglesia y hoy se visita. Los arcos son de herradura y en los capiteles hay piñas. **Ojo**: La fecha no está clara: no la preguntes.
- `monumento:notre-dame` — alt: «Iglesia con dos torres cuadradas, una ventana redonda y una aguja». **Preguntar**: Para qué sirven las gárgolas: para echar lejos el agua de la lluvia. En 2019 se quemó el tejado y volvió a abrir en diciembre de 2024. Está en una isla del Sena. Cuántas puertas tiene delante (tres). **Ojo**: Se distingue de `catedral-burgos` en las torres: aquí son planas por arriba y allí acaban en punta.
- `monumento:torre-eiffel` — alt: «Torre alta de hierro que se estrecha hacia arriba». **Preguntar**: Iba a estar solo 20 años y se salvó porque servía de antena de radio. Se vuelve a pintar cada siete años, más o menos, para que no se oxide. Con el calor crece un poquito. **Ojo**: No digas cuántos centímetros crece: las fuentes no se ponen de acuerdo. Mide unos 330 m. Ya están el país y la ciudad (geo-mundo-1-006, 2-219), 1889 (records-3-046, historia-4-101) y que es la más alta (records-2-121).
- `monumento:piramide-de-cristal` — alt: «Edificio moderno transparente y acabado en punta, delante de un palacio». **Preguntar**: Qué fue ese museo antes de ser museo (un palacio de reyes). Por qué es de cristal: deja pasar la luz y no tapa el palacio. ¿Es más antigua o más moderna que las de Egipto? Es de 1989. **Ojo**: Ya está que es la entrada del Louvre (cultura-3-111).
- `monumento:arco-de-triunfo` — alt: «Arco de piedra muy grande, solo, sin edificio detrás». **Preguntar**: Para qué se hacían: para recordar una victoria. No es la puerta de nada. El de París lo mandó hacer Napoleón, y no lo vio terminado. **Ojo**: No lo mezcles con `puerta-de-alcala` ni con `puerta-de-brandeburgo` si hay que saber el nombre.
- `monumento:torre-de-pisa` — alt: «Torre blanca redonda con muchos pisos de arcos». **Preguntar**: Por qué se inclina: el suelo es blando. Empezó a inclinarse cuando la estaban construyendo. Para qué se hizo: es el campanario de la catedral. Cómo la salvaron: sacando tierra del lado contrario. **Ojo**: No pidas contar los pisos. Ya están el país y que está inclinada (geo-mundo-2-019, cultura-2-017, banderas-3-012).
- `monumento:anfiteatro` — alt: «Edificio redondo y alto con tres pisos de arcos, roto por un lado». **Preguntar**: Para qué tantos arcos en el piso de abajo: eran entradas, y la gente salía deprisa. Un toldo enorme daba sombra. Por qué le falta un trozo: por los terremotos y porque se llevaron piedras para otros edificios. **Ojo**: Ya están el país (geo-mundo-1-042), los gladiadores (historia-1-015, 2-103, 2-218), el nombre antiguo (historia-4-018) y la altura (historia-2-125).
- `monumento:panteon` — alt: «Templo con columnas delante y una cúpula grande detrás». **Preguntar**: Qué hay en lo alto de la cúpula: un agujero redondo, siempre abierto. Qué pasa si llueve: entra agua y se va por unos desagües del suelo. La cúpula es tan ancha como alto es el edificio, 43 m: dentro cabría una bola. Cuántas columnas tiene delante (ocho). **Ojo**: Está en Roma; el `partenon`, en Atenas: es un buen error para una pregunta. Ya está el hormigón (historia-4-044).
- `monumento:partenon` — alt: «Templo de columnas en ruinas, sin tejado, sobre una roca». **Preguntar**: Estaba dedicado a la diosa Atenea. Es de mármol y estuvo pintado de colores. Por qué no tiene tejado: explotó la pólvora que guardaban dentro durante una guerra. Cuántas columnas tiene delante (ocho). **Ojo**: El `templo-griego` es otro: está entero y tiene seis columnas. Ya están la ciudad (historia-2-042), Pericles (historia-4-009) y Zeus (mitologia-4-104).
- `monumento:templo-griego` — alt: «Edificio de piedra con columnas delante y tejado triangular». **Preguntar**: Qué había dentro: la estatua de un dios; las ceremonias se hacían fuera. Con flechas, `templo:`. **Ojo**: Ya están el frontón (arte-musica-4-104) y Zeus (mitologia-4-104).
- `monumento:san-basilio` — alt: «Iglesia con cúpulas de colores, cada una distinta». **Preguntar**: A qué verdura se parecen las cúpulas (a una cebolla). Al principio era blanca y dorada: los colores vinieron después. ¿Hay dos cúpulas iguales? No. Está en Moscú. **Ojo**: Tiene más cúpulas de las que se ven: no pidas contarlas.
- `monumento:castillo-de-baviera` — alt: «Castillo blanco con tejados azules en punta, entre abetos». **Preguntar**: ¿Es de la Edad Media? No: se empezó en 1869, cuando ya había trenes. Para qué lo quería el rey Luis II: para vivir como en los cuentos. No se llegó a terminar. **Ojo**: No nombres películas ni parques.
- `monumento:puerta-de-brandeburgo` — alt: «Puerta con columnas y un carro de caballos arriba». **Preguntar**: Cuántos caballos tiran del carro (cuatro: es una cuadriga). Napoleón se llevó el carro a París y años después volvió. Cuántas columnas se ven delante (seis) y cuántos pasos dejan (cinco). **Ojo**: Ya está la ciudad (geo-mundo-3-096, banderas-3-059).
- `monumento:torre-de-belem` — alt: «Torre blanca con garitas junto a un río». **Preguntar**: Para qué servía: para defender la entrada a la ciudad por el río; también fue aduana y faro. Tiene tallada la cabeza de un rinoceronte. Está en Lisboa, a orillas del Tajo, el mismo río que pasa por Toledo. **Ojo**: No la confundas con `torre-del-oro`: aquella no tiene garitas.
- `monumento:puente-de-la-torre` — alt: «Puente con dos torres sobre un río, con un barco». **Preguntar**: Por qué se abre por la mitad: para que pasen los barcos altos. Parece de la Edad Media, pero es de 1894. **Ojo**: No lo llames «Puente de Londres», que es otro. Si preguntas qué hace, no lo digas en el texto alternativo.
- `monumento:big-ben` — alt: «Torre cuadrada con un reloj grande y tejado en punta». **Preguntar**: Cuántos relojes tiene (cuatro, uno en cada lado) y por qué: para que se vea desde cualquier calle. Desde 2012 se llama torre de Isabel. Mide 96 m. **Ojo**: Ya están la ciudad (geo-mundo-1-030) y que el Big Ben es la campana (ingles-4-029).
- `monumento:atomium` — alt: «Bolas enormes de metal unidas por tubos». **Preguntar**: Cuántas bolas tiene (nueve, se ven todas). Qué es: un trocito de hierro ampliado 165 000 millones de veces; cada bola es un átomo. Cómo se pasa de una bola a otra: por dentro de los tubos. Se hizo para una exposición universal, como la torre Eiffel. Está en Bruselas. **Ojo**: Es de 1958: si comparas edades, es más moderno que la torre Eiffel.
- `monumento:molino-holandes` — alt: «Molino oscuro con aspas y un balcón alrededor, junto a un canal con flores». **Preguntar**: Muchos no molían trigo: sacaban agua de los campos, que están más bajos que el mar. La parte de arriba gira para ponerse de cara al viento. En qué se distingue del de La Mancha. **Ojo**: Ya están los molinos y los tulipanes (geo-mundo-2-059) y los diques (geo-mundo-4-060).
- `monumento:iglesia-de-madera` — alt: «Iglesia oscura con muchos tejados y cabezas de dragón». **Preguntar**: De qué está hecha (de madera, y tiene más de 800 años). Por qué los tejados son tan inclinados: resbalan la nieve y la lluvia. Se apoya en piedras para que la madera no toque el suelo mojado y se pudra. Está en Noruega. **Ojo**: No preguntes si lleva clavos ni si los dragones son los primeros.
- `monumento:santa-sofia` — alt: «Edificio rosado con una cúpula enorme y cuatro torres finas». **Preguntar**: Ha sido iglesia, mezquita, museo y otra vez mezquita. Tiene casi 1500 años. Las cuatro torres, los alminares, se añadieron cuando fue mezquita. Por el anillo de ventanas de la cúpula entra tanta luz que parece que flota. **Ojo**: Está en la parte europea de Estambul. Se distingue de `taj-mahal` en que aquel es blanco y su cúpula acaba en punta.
- `monumento:piramide` — alt: «Construcción enorme de caras triangulares en la arena». **Preguntar**: Cómo subían las piedras: arrastrándolas por rampas. Los obreros vivían en un pueblo al lado y les pagaban con comida. Estaba forrada de piedra blanca y lisa. Fue lo más alto hecho por personas durante más de 3000 años. Por dentro, `piramide-dentro:`. **Ojo**: Ya están las tumbas (historia-1-057), Keops (historia-2-037), las siete maravillas (geo-mundo-3-025) y que es la más antigua (records-2-104).
- `monumento:esfinge` — alt: «Estatua enorme tumbada junto a una pirámide». **Preguntar**: Cómo se hizo: tallando la roca que ya estaba allí. Qué le falta a la de verdad (la nariz). Durante siglos estuvo casi tapada por la arena. **Ojo**: El dibujo lleva la nariz puesta: si preguntas por ella, dilo en la explicación. Ya están el cuerpo de león (mitologia-3-014) y el acertijo (mitologia-2-082).
- `monumento:abu-simbel` — alt: «Estatuas gigantes sentadas en una pared de roca; una está rota». **Preguntar**: A quién representan: las cuatro, al mismo faraón, Ramsés II. Cuántas siguen enteras (tres). Dos días al año el sol entra hasta el fondo. Miden unos 20 m, como un edificio de siete pisos. **Ojo**: No preguntes por qué se rompió una. Ya está el traslado (geo-mundo-4-036).
- `monumento:mezquita-de-yenne` — alt: «Edificio de color tierra con torres y palos que salen de las paredes». **Preguntar**: De qué está hecha (de barro). Para qué sirven los palos: para subirse a arreglarla. Cada año todo el pueblo la cubre de barro nuevo, antes de las lluvias. Está en Mali y es el edificio de barro más grande del mundo. **Ojo**: La de ahora es de 1907, sobre otra más antigua.
- `monumento:lalibela` — alt: «Iglesia en forma de cruz metida en un foso de roca». **Preguntar**: Cómo se hizo: no se puso piedra sobre piedra, se vació la roca de arriba abajo. Qué se hizo primero: ¡el tejado! Todavía se reza dentro. Está en Etiopía (por arriba, `desde-arriba:cruz-griega`). **Ojo**: Si preguntas la forma, quita «en forma de cruz» del texto alternativo.
- `monumento:petra` — alt: «Fachada con columnas en una pared de roca rosa». **Preguntar**: Cómo se hizo: tallando la montaña de arriba abajo, sin poner bloques. Se llega por un desfiladero estrecho. La hicieron los nabateos, que vivían del comercio en caravanas y sabían guardar el agua. La llaman «el Tesoro» por una leyenda; seguramente fue una tumba. **Ojo**: Ya está el país (geo-mundo-3-060, banderas-4-099).
- `monumento:taj-mahal` — alt: «Edificio blanco con una cúpula grande y torres finas». **Preguntar**: Qué es: una tumba, no un palacio. La mandó hacer el emperador Shah Jahan para su esposa, Mumtaz Mahal. Es igual por los dos lados (simetría). Se ve rosado al amanecer y blanco a mediodía. **Ojo**: En el dibujo solo se ven dos de sus cuatro alminares: no pidas contarlos. Ya están el país y el mármol (geo-mundo-2-018, 2-118).
- `monumento:templo-hindu` — alt: «Torre altísima con pisos de colores llenos de figuras». **Preguntar**: Es la puerta de entrada de un templo hindú. Está cubierta de figuras de dioses, animales y monstruos, y se vuelven a pintar cada doce años, más o menos. Está en el sur de la India. **Ojo**: No digas cuántas figuras ni pisos tiene.
- `monumento:angkor-wat` — alt: «Templo de piedra con torres en forma de capullo que se refleja en el agua». **Preguntar**: Cuántas torres se ven (cinco: representan una montaña sagrada). Primero fue hindú y después, budista. Está en Camboya y rodeado por un foso. **Ojo**: Ya está la bandera (banderas-4-007).
- `monumento:torii` — alt: «Puerta roja de madera en medio del agua». **Preguntar**: Qué señala: que empieza un lugar sagrado. Cómo se sujeta: no está clavada, aguanta por su propio peso. Cuando baja la marea se llega andando. Está en Japón. **Ojo**: No es una puerta que se abra y se cierre: no tiene hojas.
- `monumento:pabellon-dorado` — alt: «Casa de tres pisos con paredes brillantes junto a un estanque». **Preguntar**: Con qué están cubiertos los dos pisos de arriba: con láminas de oro finísimas. Qué hay en lo alto: un fénix. ¿Es el primero que hubo? No: se quemó en 1950 y lo volvieron a hacer igual. Está en Kioto. **Ojo**: No lo pongas con `pagoda` si hay que saber el nombre.
- `monumento:pagoda` — alt: «Torre de varios pisos, con un tejado rojo en cada uno». **Preguntar**: Por qué muchas aguantan los terremotos: son de madera, y sus pisos se mueven un poco sin romperse. **Ojo**: Las de verdad suelen tener un número impar de pisos, y esta tiene cuatro: no los cuentes. Ya está el budismo (cultura-4-101).
- `monumento:ciudad-prohibida` — alt: «Palacio rojo con dos tejados amarillos y una escalera blanca». **Preguntar**: Por qué se llamaba «prohibida»: sin permiso del emperador no entraba casi nadie. Qué color era solo para él (el amarillo de los tejados). Vivieron allí 24 emperadores y hoy es un museo. **Ojo**: Ya está la ciudad (geo-mundo-3-063).
- `monumento:guerreros-de-terracota` — alt: «Filas de estatuas de soldados y un caballo». **Preguntar**: Para qué se hicieron: para guardar la tumba del primer emperador de China. ¿Son todos iguales? No, las caras cambian. Estaban pintados de colores. Los encontraron unos campesinos que hacían un pozo, en 1974. **Ojo**: Ya están el material (arte-musica-4-092) y el hallazgo (monumentos-3-301, con sonido).
- `monumento:muralla-china` — alt: «Muro larguísimo con torres que sube y baja por las montañas». **Preguntar**: Cómo avisaban de torre en torre: con humo de día y con fuego de noche. Por qué va por lo alto de las montañas: desde arriba se vigila mejor. No es un solo muro, son muchos. **Ojo**: Ya están el país (cultura-2-024, banderas-3-018), que no se ve desde la Luna (geo-mundo-2-004) y que no se hizo en un año (historia-2-082).
- `monumento:rascacielos-vela` — alt: «Rascacielos curvo sobre una isla pequeña en el mar». **Preguntar**: A qué se parece: a la vela de un barco. Sobre qué está hecho: sobre una isla artificial. Mide más de 300 m, casi como la torre Eiffel. Está en Dubái. **Ojo**: Es un hotel: no digas su nombre en la pregunta.
- `monumento:estatua-de-la-libertad` — alt: «Estatua verde de una mujer con corona, subida a un pedestal». **Preguntar**: Qué lleva en las manos: una antorcha y una tablilla con una fecha. Cuántas puntas tiene la corona (siete, se ven todas). De qué es: de láminas de cobre finas como dos monedas, sobre un esqueleto de metal que diseñó Gustave Eiffel, el de la torre. Cómo viajó: en barco y desmontada. **Ojo**: Ya están el país (geo-mundo-2-010), el regalo de Francia (cultura-3-052, historia-3-106) y por qué es verde (cultura-4-083).
- `monumento:golden-gate` — alt: «Puente rojizo con dos torres altas y cables curvos». **Preguntar**: Qué sujeta la carretera: los cables gordos que cuelgan de las torres. Por qué no tiene pilares en medio: para que pasen los barcos. Cuántas torres tiene (dos). Es de 1937. **Ojo**: No preguntes por qué es naranja: hay varias razones. Ya está la ciudad (geo-mundo-2-058).
- `monumento:piramide-maya` — alt: «Construcción con escalones enormes y una escalera en el centro». **Preguntar**: En qué se distingue de las de Egipto: arriba tiene un templo al que se subía. La de Chichén Itzá suma 365 escalones, como los días del año, y en los equinoccios la sombra parece una serpiente que baja. **Ojo**: La de verdad tiene nueve plataformas y el dibujo, cinco: no las cuentes. Ya están los mayas y México (historia-2-023, 2-102, 2-116, geo-mundo-2-105).
- `monumento:machu-picchu` — alt: «Casas de piedra y terrazas en lo alto de una montaña, con una llama». **Preguntar**: Para qué servían las terrazas: para sembrar en la ladera sin que la lluvia se llevara la tierra. Cómo encajan las piedras: talladas a medida, sin cemento. Qué animal se ve (una llama). Está a unos 2400 m de altitud. **Ojo**: Ya está el país (geo-mundo-3-005, banderas-3-100).
- `monumento:cristo-redentor` — alt: «Estatua blanca con los brazos abiertos en lo alto de un monte». **Preguntar**: Con qué está cubierta: con miles de trocitos de piedra. Por qué lleva pararrayos: está muy alta y le caen rayos todos los años. Mide 30 m, y el pedestal, 8 más. **Ojo**: Con respeto: es una imagen religiosa. Ya está la ciudad (geo-mundo-3-059).
- `monumento:moai` — alt: «Cabeza enorme de piedra con la nariz larga». **Preguntar**: ¿Son solo cabezas? No: muchos tienen el cuerpo enterrado. Hacia dónde miran casi todos: hacia dentro de la isla, de espaldas al mar. Son de roca volcánica. **Ojo**: No digas cuántos hay. La isla es de Chile, pero está en Oceanía. Ya están el país y la isla (geo-mundo-2-054, 2-120, 2-202).
- `monumento:opera-de-sidney` — alt: «Edificio con tejados blancos en punta, junto al agua». **Preguntar**: Qué se hace dentro: música, teatro y danza. De qué están cubiertos los tejados: de más de un millón de azulejos. Todas las «conchas» salen de una misma esfera, como los gajos de una naranja. El arquitecto, danés, ganó un concurso. **Ojo**: Ya están el país y las velas (geo-mundo-2-053).
- `monumento:acueducto` — alt: «Construcción de piedra muy larga con dos pisos de arcos». **Preguntar**: Qué pasaba por arriba (agua) y cómo se movía: el canal baja un poquito todo el rato. Por qué tiene arcos y no es un muro: gasta menos piedra y deja pasar por debajo. En el de Segovia las piedras se sujetan sin cemento. **Ojo**: Ya están Segovia (geo-espana-2-013), los romanos (arte-musica-2-125) y la leyenda del diablo (mitologia-4-109).
- `monumento:dolmen` — alt: «Una piedra enorme tumbada sobre otras tres de pie». **Preguntar**: Para qué servía: era una tumba para muchas personas. Cómo movían piedras así sin máquinas: con cuerdas, troncos, rampas y mucha gente. En Antequera (Málaga) hay algunos de los más grandes de Europa. **Ojo**: Ya están el nombre y la forma (historia-2-032, 2-210, dinosaurios-2-111) y el de Menga (monumentos-4-303, con sonido).
- `monumento:menhir` — alt: «Una piedra alta clavada en el suelo». **Preguntar**: ¿Cuántas piedras hacen falta para un menhir (una) y para un dolmen (varias)?. **Ojo**: Para qué servían no se sabe seguro: no lo preguntes. Ya está el nombre (historia-2-033, 2-210).
- `monumento:cromlech` — alt: «Piedras enormes, unas de pie y otras puestas encima». **Preguntar**: El más famoso, Stonehenge, está colocado mirando a la salida del sol del día más largo del año. Por arriba, `desde-arriba:cromlech`. **Ojo**: Ya están el nombre (historia-2-101, 2-210), el país (geo-mundo-2-055) y el peso (records-3-119).
- `monumento:puente-romano` — alt: «Puente de piedra con tres arcos sobre un río». **Preguntar**: Por qué el arco del centro es más grande. Por qué siguen en pie después de 2000 años: en un arco, unas piedras empujan a otras y se sujetan entre sí. Con flechas, `puente:`. **Ojo**: Ya están los arcos de medio punto (arte-musica-3-111) y el de Mérida (records-3-069).
- `monumento:iglesia` — alt: «Edificio con un campanario y una cruz». **Preguntar**: Para qué sonaban las campanas en los pueblos: para dar la hora, llamar a misa y avisar de un peligro. **Ojo**: Es una iglesia cualquiera: no pongas el nombre de ninguna.
- `monumento:mezquita` — alt: «Edificio con una cúpula verde y una torre fina». **Preguntar**: Qué se hace antes de entrar: lavarse y descalzarse. Con flechas, `mezquita:`. **Ojo**: Ya están quién reza allí (cultura-2-124) y el alminar (historia-3-114).
- `monumento:roseton` — alt: «Ventana redonda con cristales de colores». **Preguntar**: Dónde se ponía: encima de la puerta grande. Cuántos pétalos rojos y cuántos azules tiene (seis y seis). Simetría: ¿por dónde se puede doblar?. **Ojo**: Ya está el nombre (arte-musica-4-219).
- `monumento:vidriera` — alt: «Ventana acabada en punta con cristales de colores». **Preguntar**: Con qué se unen los trozos de cristal: con tiras de plomo. Muchas contaban historias a quien no sabía leer. Por qué las catedrales góticas podían tener ventanas tan grandes: los arbotantes sujetaban los muros desde fuera. **Ojo**: Ya está el nombre (arte-musica-2-072).
- `monumento:grua-de-rueda` — alt: «Máquina de madera con una rueda, una cuerda y una piedra colgada». **Preguntar**: Qué mueve esta grúa: las personas que andan dentro de la rueda. Para qué se usaba: para subir piedras a lo alto de las catedrales. ¿Y si anduvieran hacia el otro lado? La piedra bajaría. **Ojo**: Los romanos también las tenían: di «se usaba», no «se inventó».
- `monumento:molino` — alt: «Torre blanca con cuatro aspas». **Preguntar**: Qué mueve las aspas (el viento) y qué mueven ellas (una piedra redonda y pesada que aplasta el grano). **Ojo**: Ya están el nombre (geo-espana-1-201) y don Quijote (lengua-3-098).
- `monumento:faro` — alt: «Torre de rayas rojas y blancas con una luz, en una roca del mar». **Preguntar**: Por qué muchos van pintados a rayas: para que se vean también de día. **Ojo**: Ya están para qué sirve (oceanos-1-006, 1-208), el farero (oceanos-2-063) y los destellos (oceanos-4-085).
- `monumento:iglu` — alt: «Casa redonda hecha de bloques blancos». **Preguntar**: Por qué dentro hace menos frío: la nieve guarda mucho aire y no deja que se escape el calor. Por qué es redondo: aguanta mejor el viento y el peso. **Ojo**: Es un refugio para unos días, no una casa de hoy. Ya están el nombre y la nieve (geo-mundo-1-056, 1-224, cultura-2-064).
- `monumento:horreo` — alt: «Casita de madera levantada sobre cuatro patas de piedra». **Preguntar**: Para qué es la losa plana que lleva cada pata: los ratones no pueden dar la vuelta por debajo. **Ojo**: Está muy preguntado: para qué sirve y por qué está en alto (geo-espana-1-058, 1-201, 2-119, 2-120, historia-3-113).

92 en la lista:

**España**: `monumento:alhambra` La Alhambra (Patio de los Leones), Granada · `monumento:sagrada-familia` La Sagrada Familia, Barcelona · `monumento:giralda` La Giralda, Sevilla · `monumento:mezquita-cordoba` Mezquita de Córdoba (por dentro) · `monumento:alcazar-segovia` Alcázar de Segovia · `monumento:murallas-avila` Murallas de Ávila · `monumento:catedral-santiago` Catedral de Santiago de Compostela (fachada del Obradoiro) · `monumento:catedral-burgos` Catedral de Burgos · `monumento:torre-de-hercules` Torre de Hércules, A Coruña · `monumento:teatro-romano-merida` Teatro romano de Mérida · `monumento:puerta-de-alcala` Puerta de Alcalá, Madrid · `monumento:palacio-real-madrid` Palacio Real de Madrid · `monumento:guggenheim-bilbao` Museo Guggenheim, Bilbao · `monumento:ciudad-artes-valencia` Ciudad de las Artes y las Ciencias, Valencia · `monumento:basilica-del-pilar` Basílica del Pilar, Zaragoza · `monumento:castillo-de-olite` Castillo de Olite, Navarra · `monumento:santa-maria-del-naranco` Santa María del Naranco, Oviedo · `monumento:casas-colgadas` Casas Colgadas de Cuenca · `monumento:dragon-park-guell` El dragón del Park Güell, Barcelona · `monumento:molinos-de-consuegra` Molinos de Consuegra, Toledo · `monumento:puente-de-vizcaya` Puente de Vizcaya, Portugalete y Getxo · `monumento:torre-del-oro` Torre del Oro, Sevilla · `monumento:taula` Taula de Menorca · `monumento:talayot` Talayot de Menorca · `monumento:drago-canario` Drago milenario y casa canaria, Tenerife · `monumento:torre-mudejar` Torre mudéjar de San Martín, Teruel · `monumento:castillo-de-bellver` Castillo de Bellver, Mallorca · `monumento:capricho-de-gaudi` El Capricho de Gaudí, Comillas (Cantabria) · `monumento:gallinero-de-santo-domingo` Gallinero de la catedral de Santo Domingo de la Calzada, La Rioja · `monumento:auditorio-de-tenerife` Auditorio de Tenerife · `monumento:catedral-de-murcia` Catedral de Murcia · `monumento:monasterio-del-escorial` Monasterio de El Escorial, Madrid · `monumento:casa-batllo` Casa Batlló, Barcelona · `monumento:iglesia-romanica` Iglesia románica de San Martín de Frómista, Palencia · `monumento:templo-de-debod` Templo de Debod, Madrid · `monumento:sinagoga-de-toledo` Sinagoga de Santa María la Blanca, Toledo

**Europa**: `monumento:notre-dame` Notre Dame de París · `monumento:torre-eiffel` Torre Eiffel · `monumento:piramide-de-cristal` Pirámide de cristal del Louvre, París · `monumento:arco-de-triunfo` Arco de triunfo · `monumento:torre-de-pisa` Torre inclinada de Pisa · `monumento:anfiteatro` Anfiteatro romano · `monumento:panteon` Panteón de Agripa, Roma · `monumento:partenon` El Partenón, Atenas · `monumento:templo-griego` Templo griego · `monumento:san-basilio` Catedral de San Basilio, Moscú · `monumento:castillo-de-baviera` Castillo de Neuschwanstein, Baviera (Alemania) · `monumento:puerta-de-brandeburgo` Puerta de Brandeburgo, Berlín · `monumento:torre-de-belem` Torre de Belém, Lisboa · `monumento:puente-de-la-torre` Puente de la Torre, Londres · `monumento:big-ben` Torre del reloj de Londres (Big Ben) · `monumento:atomium` Atomium, Bruselas · `monumento:molino-holandes` Molino holandés · `monumento:iglesia-de-madera` Iglesia de madera de Borgund, Noruega · `monumento:santa-sofia` Santa Sofía, Estambul

**África**: `monumento:piramide` Pirámide de Egipto · `monumento:esfinge` Esfinge de Egipto · `monumento:abu-simbel` Abu Simbel, Egipto · `monumento:mezquita-de-yenne` Gran Mezquita de Yenné, Mali · `monumento:lalibela` Iglesia de San Jorge de Lalibela, Etiopía

**Asia**: `monumento:petra` El Tesoro de Petra, Jordania · `monumento:taj-mahal` Taj Mahal · `monumento:templo-hindu` Templo hindú de Meenakshi, Madurai (India) · `monumento:angkor-wat` Angkor Wat, Camboya · `monumento:torii` Torii de Itsukushima, Japón · `monumento:pabellon-dorado` Pabellón Dorado (Kinkaku-ji), Kioto · `monumento:pagoda` Pagoda · `monumento:ciudad-prohibida` Ciudad Prohibida, Pekín · `monumento:guerreros-de-terracota` Guerreros de terracota, Xi’an (China) · `monumento:muralla-china` Gran Muralla China · `monumento:rascacielos-vela` Rascacielos con forma de vela (Burj Al Arab), Dubái

**América**: `monumento:estatua-de-la-libertad` Estatua de la Libertad, Nueva York · `monumento:golden-gate` Puente Golden Gate, San Francisco · `monumento:piramide-maya` Pirámide maya · `monumento:machu-picchu` Machu Picchu, Perú · `monumento:cristo-redentor` Cristo Redentor, Río de Janeiro

**Oceanía**: `monumento:moai` Moái · `monumento:opera-de-sidney` Ópera de Sídney, Australia

**De muchos sitios**: `monumento:acueducto` Acueducto · `monumento:dolmen` Dolmen · `monumento:menhir` Menhir · `monumento:cromlech` Crómlech (círculo de piedras) · `monumento:puente-romano` Puente romano de piedra · `monumento:iglesia` Iglesia con campanario · `monumento:mezquita` Mezquita con minarete · `monumento:roseton` Rosetón de una catedral · `monumento:vidriera` Ventana gótica con vidrieras · `monumento:grua-de-rueda` Grúa de rueda de la Edad Media · `monumento:molino` Molino de viento · `monumento:faro` Faro · `monumento:iglu` Iglú · `monumento:horreo` Hórreo

## contar

El dibujo es cualquiera de `dibujo:`. Formas:
- `contar:7:manzana-roja` — 7 manzanas en filas (1-40). Con `:revuelto` al final, desordenadas (1-20).
- `contar:3x4:estrella` — 3 filas de 4 (hasta 10x10).
- `contar:8-3:globo` — 8 globos, 3 de ellos tachados (hasta 20).
- `contar:3:pera+4:platano` — dos o tres grupos, cada uno en su recuadro (hasta 12 por grupo).
- `contar:3de4:galleta` — 3 cajas con 4 galletas en cada una (hasta 6 cajas y 9 por caja).

14 en la lista:

`contar:5:manzana-roja` · `contar:8:estrella` · `contar:12:pez` · `contar:20:globo` · `contar:9:mariposa:revuelto` · `contar:13:caramelo:revuelto` · `contar:3x4:estrella` · `contar:5x6:galleta` · `contar:8-3:globo` · `contar:3:pera+4:platano` · `contar:6:gato+4:perro` · `contar:2:cerezas+5:fresa+3:limon` · `contar:3de4:galleta` · `contar:4de2:calcetines`

## utensilio

Cosas de cocina y de dibujo que no están en `dibujo:`. `utensilio:<cual>`: colador, rallador, espatula, cucharon, rodillo, pelador, embudo, tabla-de-cortar, cascanueces, sacacorchos, exprimidor, mortero, olla, sarten, cazo, tostadora, batidora, varillas, abrelatas, bascula-de-cocina, jarra-medidora, cafetera, pinzas-de-cocina, tenedor, cuchillo, manopla, delantal, compas, cartabon.

29 en la lista:

`utensilio:colador` Colador · `utensilio:rallador` Rallador · `utensilio:espatula` Espátula · `utensilio:cucharon` Cucharón · `utensilio:rodillo` Rodillo de cocina · `utensilio:pelador` Pelador de verduras · `utensilio:embudo` Embudo · `utensilio:tabla-de-cortar` Tabla de cortar · `utensilio:cascanueces` Cascanueces · `utensilio:sacacorchos` Sacacorchos · `utensilio:exprimidor` Exprimidor · `utensilio:mortero` Mortero · `utensilio:olla` Olla · `utensilio:sarten` Sartén · `utensilio:cazo` Cazo · `utensilio:tostadora` Tostadora · `utensilio:batidora` Batidora de mano · `utensilio:varillas` Varillas de batir · `utensilio:abrelatas` Abrelatas · `utensilio:bascula-de-cocina` Báscula de cocina · `utensilio:jarra-medidora` Jarra medidora · `utensilio:cafetera` Cafetera · `utensilio:pinzas-de-cocina` Pinzas de cocina · `utensilio:tenedor` Tenedor · `utensilio:cuchillo` Cuchillo · `utensilio:manopla` Manopla de horno · `utensilio:delantal` Delantal · `utensilio:compas` Compás · `utensilio:cartabon` Cartabón

## maquina

Máquinas simples: `maquina:<cual>`: palanca, polea, plano-inclinado, rueda, tornillo, cuna, engranajes, torno. La flecha roja es la fuerza que se hace.

8 en la lista:

`maquina:palanca` Palanca · `maquina:polea` Polea · `maquina:plano-inclinado` Plano inclinado · `maquina:rueda` Rueda y eje · `maquina:tornillo` Tornillo · `maquina:cuna` Cuña · `maquina:engranajes` Engranajes · `maquina:torno` Torno (de un pozo)

## circuito

`circuito:<parte>` con una flecha, `circuito:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `circuito:entero` sin flechas. Partes: pila, bombilla, interruptor, cable. Además, sin flechas: `circuito:encendido` (Circuito cerrado, con la bombilla encendida), `circuito:abierto` (Circuito abierto, con la bombilla apagada), `circuito:sin-pila` (Circuito sin pila), `circuito:cable-roto` (Circuito con un cable roto).

8 en la lista:

`circuito:encendido` Circuito cerrado, con la bombilla encendida · `circuito:abierto` Circuito abierto, con la bombilla apagada · `circuito:sin-pila` Circuito sin pila · `circuito:cable-roto` Circuito con un cable roto · `circuito:pila` pila · `circuito:bombilla` bombilla · `circuito:interruptor` interruptor · `circuito:cable` cable

## cuadricula

`cuadricula:AxB` (A de ancho y B de alto, de 1 a 12): rectángulo de cuadritos para contar su área o su perímetro. `cuadricula:AxB:cm` y `:m` lo dibujan SIN cuadritos y con las medidas escritas (hasta 99); con `:agua` detrás (`cuadricula:50x25:m:agua`), en azul, para piscinas. `cuadricula:AxB:cuadros-cm`, con las dos cosas. Forma libre por filas: `cuadricula:110/111/100` (1 = pintado; todas las filas igual de largas).

18 en la lista:

`cuadricula:3x2` Figura en una cuadrícula · `cuadricula:4x3` Figura en una cuadrícula · `cuadricula:5x4` Figura en una cuadrícula · `cuadricula:6x2` Figura en una cuadrícula · `cuadricula:5x5` Figura en una cuadrícula · `cuadricula:8x3` Figura en una cuadrícula · `cuadricula:10x6` Figura en una cuadrícula · `cuadricula:4x3:cm` Figura en una cuadrícula · `cuadricula:7x5:m` Figura en una cuadrícula · `cuadricula:12x8:cm` Figura en una cuadrícula · `cuadricula:5x3:cuadros-cm` Figura en una cuadrícula · `cuadricula:100/111` Figura en una cuadrícula · `cuadricula:110/110/111` Figura en una cuadrícula · `cuadricula:010/111/010` Figura en una cuadrícula · `cuadricula:1111/1001/1111` Figura en una cuadrícula · `cuadricula:1110/0111` Figura en una cuadrícula · `cuadricula:11/01/11` Figura en una cuadrícula · `cuadricula:1000/1100/1110/1111` Figura en una cuadrícula

## coordenadas

`coordenadas:3,4` pone un punto en (3, 4) en un plano de 0 a 6. Con negativos (`coordenadas:-3,2`) salen los cuatro cuadrantes, de −5 a 5. Varias cosas con `+`: `coordenadas:casa=1,5+arbol=4,2+a=3,3`; cada una es punto, estrella, casa, arbol, tesoro, barco o una letra de la a a la h (punto con su letra). Juego de casillas, con letras en las columnas: `coordenadas:tablero:c4+tesoro=e2` (columnas a-f, filas 1-6).

12 en la lista:

`coordenadas:3,4` Plano con coordenadas · `coordenadas:5,2` Plano con coordenadas · `coordenadas:1,6` Plano con coordenadas · `coordenadas:0,3` Plano con coordenadas · `coordenadas:-3,2` Plano con coordenadas · `coordenadas:-2,-4` Plano con coordenadas · `coordenadas:4,-1` Plano con coordenadas · `coordenadas:a=2,5+b=5,2+c=1,1+d=4,4` Plano con coordenadas · `coordenadas:casa=1,5+arbol=4,2+tesoro=5,5` Plano con coordenadas · `coordenadas:tablero:c4` Plano con coordenadas · `coordenadas:tablero:tesoro=e2` Plano con coordenadas · `coordenadas:tablero:casa=b5+barco=d3+arbol=f1` Plano con coordenadas

## cubos

`cubos:321/210/100`: alturas de cada torre, vistas desde arriba; la primera fila es la del fondo y la primera columna la de la izquierda (hasta 5×5, alturas de 0 a 5). El total es la suma. No vale si una torre tapa del todo a otra (se avisa), para que se puedan contar.

15 en la lista:

`cubos:1` 1 cubo · `cubos:11` 2 cubos · `cubos:2` 2 cubos · `cubos:21` 3 cubos · `cubos:111` 3 cubos · `cubos:11/11` 4 cubos · `cubos:22/11` 6 cubos · `cubos:31/11` 6 cubos · `cubos:321` 6 cubos · `cubos:221/110` 7 cubos · `cubos:222/111` 9 cubos · `cubos:321/211/100` 11 cubos · `cubos:333/222/111` 18 cubos · `cubos:21/10` 4 cubos · `cubos:2222` 8 cubos

## laberinto

`laberinto:a:K`, `laberinto:b:K` o `laberinto:c:K` (K de 1 a 50): tres entradas A, B y C, y SOLO la indicada llega al queso. La K cambia el dibujo.

6 en la lista:

`laberinto:a:1` Laberinto con tres entradas · `laberinto:b:1` Laberinto con tres entradas · `laberinto:c:1` Laberinto con tres entradas · `laberinto:a:2` Laberinto con tres entradas · `laberinto:b:2` Laberinto con tres entradas · `laberinto:c:2` Laberinto con tres entradas

## cuerpo

`cuerpo:<parte>` con una flecha, `cuerpo:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `cuerpo:entero` sin flechas. Partes: cabeza, cuello, hombro, brazo, codo, antebrazo, muneca, mano, pecho, barriga, muslo, rodilla, pierna, tobillo, pie.

16 en la lista:

`cuerpo:entero` Cuerpo humano · `cuerpo:cabeza` cabeza · `cuerpo:cuello` cuello · `cuerpo:hombro` hombro · `cuerpo:brazo` brazo · `cuerpo:codo` codo · `cuerpo:antebrazo` antebrazo · `cuerpo:muneca` muñeca · `cuerpo:mano` mano · `cuerpo:pecho` pecho · `cuerpo:barriga` barriga · `cuerpo:muslo` muslo · `cuerpo:rodilla` rodilla · `cuerpo:pierna` pierna · `cuerpo:tobillo` tobillo · `cuerpo:pie` pie

## cara

`cara:<parte>` con una flecha, `cara:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `cara:entero` sin flechas. Partes: pelo, frente, ceja, ojo, pestanas, nariz, mejilla, boca, barbilla, oreja.

11 en la lista:

`cara:entero` Cara · `cara:pelo` pelo · `cara:frente` frente · `cara:ceja` ceja · `cara:ojo` ojo · `cara:pestanas` pestañas · `cara:nariz` nariz · `cara:mejilla` mejilla · `cara:boca` boca · `cara:barbilla` barbilla · `cara:oreja` oreja

## mano

`mano:<parte>` con una flecha, `mano:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `mano:entero` sin flechas. Partes: pulgar, indice, corazon, anular, menique, dorso, muneca, una.

9 en la lista:

`mano:entero` Mano vista por el dorso · `mano:pulgar` pulgar · `mano:indice` dedo índice · `mano:corazon` dedo corazón · `mano:anular` dedo anular · `mano:menique` dedo meñique · `mano:dorso` dorso · `mano:muneca` muñeca · `mano:una` uña

## esqueleto

`esqueleto:<parte>` con una flecha, `esqueleto:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `esqueleto:entero` sin flechas. Partes: craneo, mandibula, clavicula, omoplato, esternon, costillas, columna, humero, radio, cubito, pelvis, femur, rotula, tibia, perone, mano, pie.

18 en la lista:

`esqueleto:entero` Esqueleto humano · `esqueleto:craneo` cráneo · `esqueleto:mandibula` mandíbula · `esqueleto:clavicula` clavícula · `esqueleto:omoplato` omóplato · `esqueleto:esternon` esternón · `esqueleto:costillas` costillas · `esqueleto:columna` columna vertebral · `esqueleto:humero` húmero · `esqueleto:radio` radio · `esqueleto:cubito` cúbito · `esqueleto:pelvis` pelvis · `esqueleto:femur` fémur · `esqueleto:rotula` rótula · `esqueleto:tibia` tibia · `esqueleto:perone` peroné · `esqueleto:mano` huesos de la mano · `esqueleto:pie` huesos del pie

## organos

`organos:<parte>` con una flecha, `organos:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `organos:entero` sin flechas. Partes: cerebro, pulmon, corazon, higado, estomago, intestino-grueso, intestino-delgado.

8 en la lista:

`organos:entero` Órganos del cuerpo humano · `organos:cerebro` cerebro · `organos:pulmon` pulmón · `organos:corazon` corazón · `organos:higado` hígado · `organos:estomago` estómago · `organos:intestino-grueso` intestino grueso · `organos:intestino-delgado` intestino delgado

## organo

`organo:<cual>`, un órgano suelto. Hay: cerebro, corazon, pulmones, estomago, higado, rinones, intestinos.

7 en la lista:

`organo:cerebro` Cerebro · `organo:corazon` Corazón · `organo:pulmones` Pulmones · `organo:estomago` Estómago · `organo:higado` Hígado · `organo:rinones` Riñones · `organo:intestinos` Intestinos

## digestivo

`digestivo:<parte>` con una flecha, `digestivo:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `digestivo:entero` sin flechas. Partes: boca, esofago, higado, estomago, intestino-grueso, intestino-delgado.

7 en la lista:

`digestivo:entero` Aparato digestivo · `digestivo:boca` boca · `digestivo:esofago` esófago · `digestivo:higado` hígado · `digestivo:estomago` estómago · `digestivo:intestino-grueso` intestino grueso · `digestivo:intestino-delgado` intestino delgado

## respiratorio

`respiratorio:<parte>` con una flecha, `respiratorio:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `respiratorio:entero` sin flechas. Partes: nariz, traquea, bronquios, pulmones, diafragma.

6 en la lista:

`respiratorio:entero` Aparato respiratorio · `respiratorio:nariz` nariz · `respiratorio:traquea` tráquea · `respiratorio:bronquios` bronquios · `respiratorio:pulmones` pulmones · `respiratorio:diafragma` diafragma

## urinario

`urinario:<parte>` con una flecha, `urinario:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `urinario:entero` sin flechas. Partes: rinon, ureter, vejiga.

4 en la lista:

`urinario:entero` Aparato urinario · `urinario:rinon` riñón · `urinario:ureter` uréter · `urinario:vejiga` vejiga

## ojo

`ojo:<parte>` con una flecha, `ojo:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `ojo:entero` sin flechas. Partes: ceja, pestanas, parpado, pupila, iris, blanco, lagrimal.

8 en la lista:

`ojo:entero` Ojo visto de frente · `ojo:ceja` ceja · `ojo:pestanas` pestañas · `ojo:parpado` párpado · `ojo:pupila` pupila · `ojo:iris` iris · `ojo:blanco` blanco del ojo · `ojo:lagrimal` lagrimal

## ojo-dentro

`ojo-dentro:<parte>` con una flecha, `ojo-dentro:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `ojo-dentro:entero` sin flechas. Partes: cornea, iris, pupila, cristalino, retina, nervio.

7 en la lista:

`ojo-dentro:entero` El ojo por dentro · `ojo-dentro:cornea` córnea · `ojo-dentro:iris` iris · `ojo-dentro:pupila` pupila · `ojo-dentro:cristalino` cristalino · `ojo-dentro:retina` retina · `ojo-dentro:nervio` nervio óptico

## oido

`oido:<parte>` con una flecha, `oido:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `oido:entero` sin flechas. Partes: oreja, conducto, timpano, huesecillos, caracol, nervio.

7 en la lista:

`oido:entero` El oído por dentro · `oido:oreja` oreja (pabellón) · `oido:conducto` conducto auditivo · `oido:timpano` tímpano · `oido:huesecillos` huesecillos · `oido:caracol` caracol · `oido:nervio` nervio auditivo

## diente

`diente:<parte>` con una flecha, `diente:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `diente:entero` sin flechas. Partes: esmalte, dentina, pulpa, encia, raiz, hueso, nervio.

8 en la lista:

`diente:entero` Un diente por dentro · `diente:esmalte` esmalte · `diente:dentina` dentina · `diente:pulpa` pulpa · `diente:encia` encía · `diente:raiz` raíz · `diente:hueso` hueso · `diente:nervio` nervios y vasos sanguíneos

## dentadura

`dentadura:<parte>` con una flecha, `dentadura:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `dentadura:entero` sin flechas. Partes: incisivo, canino, premolar, molar.

5 en la lista:

`dentadura:entero` Dientes de arriba vistos desde dentro de la boca · `dentadura:incisivo` incisivo · `dentadura:canino` canino · `dentadura:premolar` premolar · `dentadura:molar` molar

## tipo-diente

`tipo-diente:<tipo>`: un diente entero, con su raíz, visto de frente. Tipos: incisivo, canino, premolar, molar.

4 en la lista:

`tipo-diente:incisivo` Diente incisivo · `tipo-diente:canino` Diente canino · `tipo-diente:premolar` Diente premolar · `tipo-diente:molar` Diente molar

## curvas

`curvas:<forma>`: un monte visto desde arriba, con una curva cada 100 m y su cota. Formas: suave, empinada, dos-cimas, volcan, valle. El mismo, de lado: `perfil:<forma>`.

5 en la lista:

`curvas:suave` Monte de laderas suaves · `curvas:empinada` Monte de laderas empinadas · `curvas:dos-cimas` Monte con dos cimas · `curvas:volcan` Volcán con su cráter · `curvas:valle` Valle entre dos montes

## perfil

`perfil:<forma>`: el mismo monte que `curvas:<forma>`, visto de lado, con las alturas a la izquierda. Formas: suave, empinada, dos-cimas, volcan, valle.

5 en la lista:

`perfil:suave` Monte de laderas suaves, de lado · `perfil:empinada` Monte de laderas empinadas, de lado · `perfil:dos-cimas` Monte con dos cimas, de lado · `perfil:volcan` Volcán con su cráter, de lado · `perfil:valle` Valle entre dos montes, de lado

## grafico

Datos `rotulo=valor` separados por comas (2 a 7; `_` es un espacio; las tildes más corrientes se ponen solas). `grafico:barras:gatos=5,perros=8,peces=3` (valores hasta 100; la escala se elige sola), `grafico:lineas:lunes=4,martes=7`, `grafico:pictograma:ana=3,leo=5` (hasta 10; una estrella vale 1; con `grafico:pictograma-2:…` vale 2 y admite medias), `grafico:sectores:sol=50,lluvia=25,nubes=25` (deben sumar 100 y salen SIN número; con `sectores-num`, con su tanto por ciento). Los rótulos pueden ser letras (`a=5,b=3`) o números (`1900=19`).

10 en la lista:

`grafico:barras:gatos=5,perros=8,peces=3` Gráfico de barras · `grafico:barras:a=2,b=6,c=4,d=9` Gráfico de barras · `grafico:barras:lunes=15,martes=20,jueves=35` Gráfico de barras · `grafico:barras:manzana=40,pera=25,platano=60,uva=10` Gráfico de barras · `grafico:lineas:enero=4,febrero=7,marzo=12,abril=15` Gráfico de líneas · `grafico:pictograma:ana=3,leo=5,noa=2` Pictograma · `grafico:pictograma-2:gatos=6,perros=9,peces=4` Pictograma · `grafico:sectores:sol=50,lluvia=25,nubes=25` Gráfico de sectores · `grafico:sectores:a=10,b=20,c=30,d=40` Gráfico de sectores · `grafico:sectores-num:futbol=60,tenis=30,golf=10` Gráfico de sectores

## serie

Una fila de 3 a 8 casillas separadas por comas; `_` es el hueco con interrogación (uno solo). Casillas: `<figura>-<color>` con una de estas figuras: triangulo, triangulo-equilatero, triangulo-isosceles, triangulo-escaleno, triangulo-rectangulo, triangulo-acutangulo, triangulo-obtusangulo, cuadrado, rectangulo, rombo, romboide, trapecio, trapecio-isosceles, trapecio-rectangulo, trapezoide, pentagono, hexagono, heptagono, octogono, eneagono, decagono, dodecagono, pentagono-irregular, pentagono-casa, hexagono-irregular, heptagono-irregular, octogono-irregular, cruz, estrella, flecha, circulo, ovalo, semicirculo, corazon, luna, y uno de estos colores: rojo, azul, verde, amarillo, naranja, morado, rosa; añade `-p` para hacerla pequeña (`circulo-rojo-p`). También flechas (`arriba`, `derecha`, `abajo`, `izquierda`), números hasta 9999 y letras sueltas. Ejemplo: `serie:circulo-rojo,cuadrado-azul,circulo-rojo,_`. Una sola casilla (`serie:circulo-rojo`) sirve como opción de respuesta.

18 en la lista:

`serie:circulo-rojo,cuadrado-azul,circulo-rojo,cuadrado-azul,_` Serie con un hueco · `serie:estrella-amarillo,estrella-amarillo,corazon-rosa,estrella-amarillo,estrella-amarillo,_` Serie con un hueco · `serie:circulo-verde-p,circulo-verde,circulo-verde-p,_` Serie con un hueco · `serie:arriba,derecha,abajo,_` Serie con un hueco · `serie:2,4,6,_,10` Serie con un hueco · `serie:5,10,20,40,_` Serie con un hueco · `serie:a,b,a,b,_` Serie con un hueco · `serie:triangulo-rojo,cuadrado-verde,pentagono-azul,_` Serie con un hueco · `serie:circulo-rojo` · `serie:cuadrado-azul` · `serie:corazon-rosa` · `serie:estrella-amarillo` · `serie:circulo-verde` · `serie:circulo-verde-p` · `serie:izquierda` · `serie:arriba` · `serie:derecha` · `serie:abajo`

## dibujo

`dibujo:<nombre>`: un dibujo a color, con el nombre sin tildes y con guiones (`dibujo:gato`, `dibujo:barra-de-pan`). Vale cualquiera de esta lista y ninguno más.

894 en la lista:

**Animales**: `dibujo:hormiga` Hormiga · `dibujo:tejon` Tejón · `dibujo:murcielago` Murciélago · `dibujo:oso` Oso · `dibujo:castor` Castor · `dibujo:escarabajo` Escarabajo · `dibujo:pajaro` Pájaro · `dibujo:bisonte` Bisonte · `dibujo:pajaro-negro` Pájaro negro · `dibujo:gato-negro` Gato negro · `dibujo:pez-globo` Pez globo · `dibujo:jabali` Jabalí · `dibujo:oruga` Oruga · `dibujo:mariposa` Mariposa · `dibujo:dromedario` Dromedario · `dibujo:camello` Camello · `dibujo:gato` Gato · `dibujo:cara-de-gato` Cara de gato · `dibujo:gallina` Gallina · `dibujo:gallo` Gallo · `dibujo:pollito` Pollito · `dibujo:pollito-saliendo-del-huevo` Pollito saliendo del huevo · `dibujo:ardilla` Ardilla · `dibujo:cucaracha` Cucaracha · `dibujo:coral` Coral · `dibujo:vaca` Vaca · `dibujo:cara-de-vaca` Cara de vaca · `dibujo:cangrejo` Cangrejo · `dibujo:grillo` Grillo · `dibujo:cocodrilo` Cocodrilo · `dibujo:ciervo` Ciervo · `dibujo:dodo` Dodo · `dibujo:perro` Perro · `dibujo:cara-de-perro` Cara de perro · `dibujo:perro-guia` Perro guía · `dibujo:caniche` Caniche · `dibujo:delfin` Delfín · `dibujo:burro` Burro · `dibujo:paloma` Paloma · `dibujo:pato` Pato · `dibujo:aguila` Águila · `dibujo:elefante` Elefante · `dibujo:oveja` Oveja · `dibujo:pez` Pez · `dibujo:pez-tropical` Pez tropical · `dibujo:flamenco` Flamenco · `dibujo:mosca` Mosca · `dibujo:zorro` Zorro · `dibujo:rana` Rana · `dibujo:jirafa` Jirafa · `dibujo:cabra` Cabra · `dibujo:ganso` Ganso · `dibujo:gorila` Gorila · `dibujo:hamster` Hámster · `dibujo:erizo` Erizo · `dibujo:hipopotamo` Hipopótamo · `dibujo:abeja` Abeja · `dibujo:caballo` Caballo · `dibujo:cara-de-caballo` Cara de caballo · `dibujo:medusa` Medusa · `dibujo:canguro` Canguro · `dibujo:koala` Koala · `dibujo:mariquita` Mariquita · `dibujo:leopardo` Leopardo · `dibujo:leon` León · `dibujo:lagarto` Lagarto · `dibujo:llama` Llama · `dibujo:bogavante` Bogavante · `dibujo:mamut` Mamut · `dibujo:mono` Mono · `dibujo:cara-de-mono` Cara de mono · `dibujo:alce` Alce · `dibujo:mosquito` Mosquito · `dibujo:raton` Ratón · `dibujo:cara-de-raton` Cara de ratón · `dibujo:pulpo` Pulpo · `dibujo:orangutan` Orangután · `dibujo:nutria` Nutria · `dibujo:buho` Búho · `dibujo:buey` Buey · `dibujo:ostra` Ostra · `dibujo:panda` Panda · `dibujo:loro` Loro · `dibujo:pavo-real` Pavo real · `dibujo:pinguino` Pingüino · `dibujo:cerdo` Cerdo · `dibujo:cara-de-cerdo` Cara de cerdo · `dibujo:oso-polar` Oso polar · `dibujo:conejo` Conejo · `dibujo:cara-de-conejo` Cara de conejo · `dibujo:mapache` Mapache · `dibujo:carnero` Carnero · `dibujo:rata` Rata · `dibujo:rinoceronte` Rinoceronte · `dibujo:dinosaurio-de-cuello-largo` Dinosaurio de cuello largo · `dibujo:tiranosaurio` Tiranosaurio · `dibujo:escorpion` Escorpión · `dibujo:foca` Foca · `dibujo:tiburon` Tiburón · `dibujo:gamba` Gamba · `dibujo:mofeta` Mofeta · `dibujo:perezoso` Perezoso · `dibujo:caracol` Caracol · `dibujo:serpiente` Serpiente · `dibujo:arana` Araña · `dibujo:telarana` Telaraña · `dibujo:caracola` Caracola · `dibujo:calamar` Calamar · `dibujo:cisne` Cisne · `dibujo:tigre` Tigre · `dibujo:cara-de-tigre` Cara de tigre · `dibujo:pavo` Pavo · `dibujo:tortuga` Tortuga · `dibujo:bufalo-de-agua` Búfalo de agua · `dibujo:ballena` Ballena · `dibujo:ballena-echando-agua` Ballena echando agua · `dibujo:lobo` Lobo · `dibujo:lombriz` Lombriz · `dibujo:cebra` Cebra · `dibujo:pluma` Pluma · `dibujo:ala` Ala · `dibujo:huellas-de-animal` Huellas de animal · `dibujo:nido-con-huevos` Nido con huevos · `dibujo:hueso` Hueso · `dibujo:lince-iberico` Lince ibérico · `dibujo:ciguena` Cigüeña · `dibujo:estrella-de-mar` Estrella de mar · `dibujo:orca` Orca · `dibujo:toro` Toro

**Comida**: `dibujo:aguacate` Aguacate · `dibujo:beicon` Beicon · `dibujo:barra-de-pan` Barra de pan · `dibujo:platano` Plátano · `dibujo:judias` Judías · `dibujo:pimiento-verde` Pimiento verde · `dibujo:zumo-en-brik` Zumo en brik · `dibujo:tarta-de-cumpleanos` Tarta de cumpleaños · `dibujo:arandanos` Arándanos · `dibujo:cuenco-con-cuchara` Cuenco con cuchara · `dibujo:pan-de-molde` Pan de molde · `dibujo:brocoli` Brócoli · `dibujo:seta-marron` Seta marrón · `dibujo:burrito` Burrito · `dibujo:mantequilla` Mantequilla · `dibujo:caramelo` Caramelo · `dibujo:lata-de-conserva` Lata de conserva · `dibujo:zanahoria` Zanahoria · `dibujo:queso` Queso · `dibujo:cerezas` Cerezas · `dibujo:castana` Castaña · `dibujo:tableta-de-chocolate` Tableta de chocolate · `dibujo:coco` Coco · `dibujo:cuenco-de-arroz` Cuenco de arroz · `dibujo:galleta` Galleta · `dibujo:huevo-frito-en-la-sarten` Huevo frito en la sartén · `dibujo:cruasan` Cruasán · `dibujo:pepino` Pepino · `dibujo:refresco` Refresco · `dibujo:magdalena-decorada` Magdalena decorada · `dibujo:arroz-con-curry` Arroz con curry · `dibujo:flan` Flan · `dibujo:filete` Filete · `dibujo:rosquilla` Rosquilla · `dibujo:empanadilla` Empanadilla · `dibujo:mazorca-de-maiz` Mazorca de maíz · `dibujo:huevo` Huevo · `dibujo:berenjena` Berenjena · `dibujo:patatas-fritas` Patatas fritas · `dibujo:gamba-rebozada` Gamba rebozada · `dibujo:ajo` Ajo · `dibujo:jengibre` Jengibre · `dibujo:vaso-de-leche` Vaso de leche · `dibujo:uvas` Uvas · `dibujo:manzana-verde` Manzana verde · `dibujo:ensalada` Ensalada · `dibujo:hamburguesa` Hamburguesa · `dibujo:tarro-de-miel` Tarro de miel · `dibujo:taza-de-cafe` Taza de café · `dibujo:perrito-caliente` Perrito caliente · `dibujo:guindilla` Guindilla · `dibujo:cubito-de-hielo` Cubito de hielo · `dibujo:copa-de-helado` Copa de helado · `dibujo:helado-de-cucurucho` Helado de cucurucho · `dibujo:tarro-de-cristal` Tarro de cristal · `dibujo:kiwi` Kiwi · `dibujo:lechuga` Lechuga · `dibujo:limon` Limón · `dibujo:lima` Lima · `dibujo:piruleta` Piruleta · `dibujo:mango` Mango · `dibujo:carne-con-hueso` Carne con hueso · `dibujo:melon` Melón · `dibujo:seta-roja` Seta roja · `dibujo:aceituna` Aceituna · `dibujo:cebolla` Cebolla · `dibujo:tortitas` Tortitas · `dibujo:guisantes-en-su-vaina` Guisantes en su vaina · `dibujo:melocoton` Melocotón · `dibujo:cacahuetes` Cacahuetes · `dibujo:pera` Pera · `dibujo:tarta-de-manzana` Tarta de manzana · `dibujo:pina` Piña · `dibujo:porcion-de-pizza` Porción de pizza · `dibujo:palomitas` Palomitas · `dibujo:olla-de-guiso` Olla de guiso · `dibujo:patata` Patata · `dibujo:muslo-de-pollo` Muslo de pollo · `dibujo:pretzel` Pretzel · `dibujo:manzana-roja` Manzana roja · `dibujo:bola-de-arroz` Bola de arroz · `dibujo:boniato-asado` Boniato asado · `dibujo:salero` Salero · `dibujo:sandwich` Sándwich · `dibujo:trozo-de-tarta` Trozo de tarta · `dibujo:espaguetis` Espaguetis · `dibujo:sopa-de-fideos` Sopa de fideos · `dibujo:fresa` Fresa · `dibujo:pan-de-pita-relleno` Pan de pita relleno · `dibujo:sushi` Sushi · `dibujo:taco` Taco · `dibujo:mandarina` Mandarina · `dibujo:tetera` Tetera · `dibujo:tomate` Tomate · `dibujo:gofre` Gofre · `dibujo:rodaja-de-sandia` Rodaja de sandía · `dibujo:naranja` Naranja · `dibujo:calabaza` Calabaza · `dibujo:ciruela` Ciruela · `dibujo:aceite-de-oliva` Aceite de oliva · `dibujo:yogur` Yogur · `dibujo:paella` Paella · `dibujo:tortilla-de-patatas` Tortilla de patatas · `dibujo:espiga-de-trigo` Espiga de trigo · `dibujo:vaso-de-agua` Vaso de agua · `dibujo:zumo-de-naranja` Zumo de naranja · `dibujo:churros` Churros · `dibujo:sandia-entera` Sandía entera

**Naturaleza**: `dibujo:playa-con-sombrilla` Playa con sombrilla · `dibujo:ramo-de-flores` Ramo de flores · `dibujo:cactus` Cactus · `dibujo:acampada` Acampada · `dibujo:flor-de-cerezo` Flor de cerezo · `dibujo:arbol` Árbol · `dibujo:desierto` Desierto · `dibujo:isla-desierta` Isla desierta · `dibujo:abeto` Abeto · `dibujo:hojas-secas` Hojas secas · `dibujo:fuego` Fuego · `dibujo:trebol-de-cuatro-hojas` Trébol de cuatro hojas · `dibujo:ramita-de-hierbas` Ramita de hierbas · `dibujo:hibisco` Hibisco · `dibujo:jacinto` Jacinto · `dibujo:hojas-al-viento` Hojas al viento · `dibujo:flor-de-loto` Flor de loto · `dibujo:hoja-de-arce` Hoja de arce · `dibujo:monte-fuji` Monte Fuji · `dibujo:lago-entre-montanas` Lago entre montañas · `dibujo:palmera` Palmera · `dibujo:planta-en-maceta` Planta en maceta · `dibujo:roca` Roca · `dibujo:rosa` Rosa · `dibujo:brote` Brote · `dibujo:trebol` Trébol · `dibujo:montana` Montaña · `dibujo:girasol` Girasol · `dibujo:amanecer-en-la-montana` Amanecer en la montaña · `dibujo:amanecer-en-el-mar` Amanecer en el mar · `dibujo:tulipan` Tulipán · `dibujo:volcan` Volcán · `dibujo:ola` Ola · `dibujo:flor-marchita` Flor marchita · `dibujo:tronco` Tronco

**Tiempo atmosférico**: `dibujo:paraguas-cerrado` Paraguas cerrado · `dibujo:nube` Nube · `dibujo:nube-con-rayo` Nube con rayo · `dibujo:tormenta` Tormenta · `dibujo:nube-con-lluvia` Nube con lluvia · `dibujo:nube-con-nieve` Nube con nieve · `dibujo:gota-de-agua` Gota de agua · `dibujo:rayo` Rayo · `dibujo:arcoiris` Arcoíris · `dibujo:copo-de-nieve` Copo de nieve · `dibujo:muneco-de-nieve` Muñeco de nieve · `dibujo:sol` Sol · `dibujo:sol-y-nubes` Sol y nubes · `dibujo:sol-nube-y-lluvia` Sol, nube y lluvia · `dibujo:termometro` Termómetro · `dibujo:tornado` Tornado · `dibujo:paraguas-con-lluvia` Paraguas con lluvia · `dibujo:viento` Viento · `dibujo:gotas` Gotas

**Espacio**: `dibujo:extraterrestre` Extraterrestre · `dibujo:astronauta` Astronauta · `dibujo:cometa-del-espacio` Cometa del espacio · `dibujo:luna` Luna · `dibujo:cuarto-creciente` Cuarto creciente · `dibujo:platillo-volante` Platillo volante · `dibujo:luna-llena` Luna llena · `dibujo:la-tierra-america` La Tierra: América · `dibujo:la-tierra-asia-y-oceania` La Tierra: Asia y Oceanía · `dibujo:la-tierra-europa-y-africa` La Tierra: Europa y África · `dibujo:cuarto-menguante` Cuarto menguante · `dibujo:via-lactea` Vía Láctea · `dibujo:luna-nueva` Luna nueva · `dibujo:planeta-con-anillos` Planeta con anillos · `dibujo:cohete` Cohete · `dibujo:satelite-artificial` Satélite artificial · `dibujo:antena-parabolica` Antena parabólica · `dibujo:estrella-fugaz` Estrella fugaz · `dibujo:estrella` Estrella · `dibujo:sol-con-cara` Sol con cara · `dibujo:telescopio` Telescopio

**Cuerpo y salud**: `dibujo:tirita` Tirita · `dibujo:corazon-humano` Corazón humano · `dibujo:biberon` Biberón · `dibujo:pastilla-de-jabon` Pastilla de jabón · `dibujo:cerebro` Cerebro · `dibujo:muleta` Muleta · `dibujo:adn` ADN · `dibujo:gota-de-sangre` Gota de sangre · `dibujo:oreja` Oreja · `dibujo:ojo` Ojo · `dibujo:ojos` Ojos · `dibujo:brazo-fuerte` Brazo fuerte · `dibujo:pie` Pie · `dibujo:pisadas` Pisadas · `dibujo:peine` Peine · `dibujo:mano-abierta` Mano abierta · `dibujo:pierna` Pierna · `dibujo:bote-de-gel` Bote de gel · `dibujo:pulmones` Pulmones · `dibujo:silla-de-ruedas` Silla de ruedas · `dibujo:microbio` Microbio · `dibujo:boca` Boca · `dibujo:nariz` Nariz · `dibujo:pastilla` Pastilla · `dibujo:calavera` Calavera · `dibujo:esponja` Esponja · `dibujo:fonendoscopio` Fonendoscopio · `dibujo:jeringuilla` Jeringuilla · `dibujo:lengua` Lengua · `dibujo:diente` Diente · `dibujo:cepillo-de-dientes` Cepillo de dientes · `dibujo:radiografia` Radiografía · `dibujo:audifono` Audífono · `dibujo:baston-blanco` Bastón blanco

**Personas y emociones**: `dibujo:bebe` Bebé · `dibujo:nino` Niño · `dibujo:nina` Niña · `dibujo:hombre` Hombre · `dibujo:mujer` Mujer · `dibujo:abuelo` Abuelo · `dibujo:abuela` Abuela · `dibujo:cara-contenta` Cara contenta · `dibujo:cara-que-llora-de-risa` Cara que llora de risa · `dibujo:cara-triste-con-lagrima` Cara triste con lágrima · `dibujo:cara-que-llora-mucho` Cara que llora mucho · `dibujo:cara-triste` Cara triste · `dibujo:cara-enfadada` Cara enfadada · `dibujo:cara-de-miedo` Cara de miedo · `dibujo:cara-de-sorpresa` Cara de sorpresa · `dibujo:cara-de-asco` Cara de asco · `dibujo:cara-de-verguenza` Cara de vergüenza · `dibujo:cara-dormida` Cara dormida · `dibujo:cara-que-bosteza` Cara que bosteza · `dibujo:cara-pensativa` Cara pensativa · `dibujo:cara-con-fiebre` Cara con fiebre · `dibujo:cara-que-estornuda` Cara que estornuda · `dibujo:cara-de-frio` Cara de frío · `dibujo:cara-de-calor` Cara de calor · `dibujo:cara-de-silencio` Cara de silencio · `dibujo:cara-con-gafas-de-sol` Cara con gafas de sol · `dibujo:cara-enamorada` Cara enamorada · `dibujo:cara-que-guina-un-ojo` Cara que guiña un ojo · `dibujo:cara-que-saca-la-lengua` Cara que saca la lengua · `dibujo:cara-de-fiesta` Cara de fiesta · `dibujo:cara-que-da-un-abrazo` Cara que da un abrazo · `dibujo:cara-con-gafas` Cara con gafas · `dibujo:aplauso` Aplauso · `dibujo:pulgar-arriba` Pulgar arriba · `dibujo:pulgar-abajo` Pulgar abajo · `dibujo:apreton-de-manos` Apretón de manos · `dibujo:mano-que-saluda` Mano que saluda · `dibujo:dos-dedos` Dos dedos · `dibujo:mano-que-escribe` Mano que escribe · `dibujo:persona-que-corre` Persona que corre · `dibujo:persona-que-anda` Persona que anda · `dibujo:persona-en-la-cama` Persona en la cama · `dibujo:persona-en-la-banera` Persona en la bañera · `dibujo:mujer-que-baila` Mujer que baila · `dibujo:hombre-que-baila` Hombre que baila · `dibujo:persona-con-la-mano-levantada` Persona con la mano levantada · `dibujo:persona-que-escala` Persona que escala

**Oficios**: `dibujo:pintora` Pintora · `dibujo:pintor` Pintor · `dibujo:mujer-astronauta` Mujer astronauta · `dibujo:albanila` Albañila · `dibujo:albanil` Albañil · `dibujo:cocinero` Cocinero · `dibujo:cocinera` Cocinera · `dibujo:detective` Detective · `dibujo:agricultora` Agricultora · `dibujo:agricultor` Agricultor · `dibujo:bombera` Bombera · `dibujo:bombero` Bombero · `dibujo:medica` Médica · `dibujo:medico` Médico · `dibujo:jueza` Jueza · `dibujo:mecanica` Mecánica · `dibujo:mecanico` Mecánico · `dibujo:pilota-de-avion` Pilota de avión · `dibujo:piloto-de-avion` Piloto de avión · `dibujo:policia-mujer` Policía (mujer) · `dibujo:policia-hombre` Policía (hombre) · `dibujo:cientifica` Científica · `dibujo:cientifico` Científico · `dibujo:cantante-mujer` Cantante (mujer) · `dibujo:cantante-hombre` Cantante (hombre) · `dibujo:maestro` Maestro · `dibujo:maestra` Maestra · `dibujo:informatica` Informática · `dibujo:informatico` Informático · `dibujo:persona-recien-graduada` Persona recién graduada

**Deportes**: `dibujo:balon-de-futbol-americano` Balón de fútbol americano · `dibujo:badminton` Bádminton · `dibujo:zapatillas-de-ballet` Zapatillas de ballet · `dibujo:pelota-de-beisbol` Pelota de béisbol · `dibujo:balon-de-baloncesto` Balón de baloncesto · `dibujo:bolos` Bolos · `dibujo:guante-de-boxeo` Guante de boxeo · `dibujo:bandera-de-cuadros` Bandera de cuadros · `dibujo:criquet` Críquet · `dibujo:piedra-de-curling` Piedra de curling · `dibujo:diana` Diana · `dibujo:gafas-de-bucear` Gafas de bucear · `dibujo:hockey-hierba` Hockey hierba · `dibujo:cana-de-pescar` Caña de pescar · `dibujo:hoyo-de-golf` Hoyo de golf · `dibujo:disco-volador` Disco volador · `dibujo:porteria` Portería · `dibujo:hockey-sobre-hielo` Hockey sobre hielo · `dibujo:patin-de-hielo` Patín de hielo · `dibujo:patinete` Patinete · `dibujo:traje-de-judo` Traje de judo · `dibujo:ciclista` Ciclista · `dibujo:persona-que-juega-al-baloncesto` Persona que juega al baloncesto · `dibujo:persona-haciendo-la-voltereta-lateral` Persona haciendo la voltereta lateral · `dibujo:esgrima` Esgrima · `dibujo:golfista` Golfista · `dibujo:levantamiento-de-pesas` Levantamiento de pesas · `dibujo:balonmano` Balonmano · `dibujo:waterpolo` Waterpolo · `dibujo:remo` Remo · `dibujo:surf` Surf · `dibujo:natacion` Natación · `dibujo:lucha` Lucha · `dibujo:carrera-de-caballos` Carrera de caballos · `dibujo:yoga` Yoga · `dibujo:tenis-de-mesa` Tenis de mesa · `dibujo:patin-de-ruedas` Patín de ruedas · `dibujo:balon-de-rugby` Balón de rugby · `dibujo:zapatilla-de-deporte` Zapatilla de deporte · `dibujo:monopatin` Monopatín · `dibujo:esquiador` Esquiador · `dibujo:esquis` Esquís · `dibujo:persona-que-hace-snowboard` Persona que hace snowboard · `dibujo:balon-de-futbol` Balón de fútbol · `dibujo:medalla` Medalla · `dibujo:medalla-de-oro` Medalla de oro · `dibujo:medalla-de-plata` Medalla de plata · `dibujo:medalla-de-bronce` Medalla de bronce · `dibujo:cronometro` Cronómetro · `dibujo:raqueta-y-pelota-de-tenis` Raqueta y pelota de tenis · `dibujo:copa` Copa · `dibujo:balon-de-voleibol` Balón de voleibol

**Música y arte**: `dibujo:acordeon` Acordeón · `dibujo:paleta-de-pintor` Paleta de pintor · `dibujo:banyo` Banyo · `dibujo:campana` Campana · `dibujo:cera-de-colorear` Cera de colorear · `dibujo:tambor` Tambor · `dibujo:pluma-estilografica` Pluma estilográfica · `dibujo:flauta` Flauta · `dibujo:cuadro` Cuadro · `dibujo:guitarra-electrica` Guitarra eléctrica · `dibujo:auriculares` Auriculares · `dibujo:yembe` Yembé · `dibujo:maracas` Maracas · `dibujo:microfono` Micrófono · `dibujo:teclado-de-piano` Teclado de piano · `dibujo:dos-corcheas` Dos corcheas · `dibujo:notas-musicales` Notas musicales · `dibujo:clave-de-sol` Clave de sol · `dibujo:pincel` Pincel · `dibujo:mascaras-de-teatro` Máscaras de teatro · `dibujo:trompa-de-correos` Trompa de correos · `dibujo:saxofon` Saxofón · `dibujo:microfono-de-estudio` Micrófono de estudio · `dibujo:trompeta` Trompeta · `dibujo:violin` Violín · `dibujo:radio` Radio · `dibujo:guitarra-espanola` Guitarra española · `dibujo:castanuelas` Castañuelas · `dibujo:triangulo-instrumento` Triángulo (instrumento) · `dibujo:pandereta` Pandereta · `dibujo:xilofono` Xilófono · `dibujo:platillos` Platillos · `dibujo:redonda` Redonda · `dibujo:blanca` Blanca · `dibujo:negra` Negra · `dibujo:corchea` Corchea · `dibujo:semicorchea` Semicorchea

**Transportes**: `dibujo:teleferico` Teleférico · `dibujo:avion` Avión · `dibujo:ambulancia` Ambulancia · `dibujo:camion-con-remolque` Camión con remolque · `dibujo:coche` Coche · `dibujo:bicicleta` Bicicleta · `dibujo:autobus` Autobús · `dibujo:canoa` Canoa · `dibujo:camion-de-reparto` Camión de reparto · `dibujo:ferri` Ferri · `dibujo:camion-de-bomberos` Camión de bomberos · `dibujo:helicoptero` Helicóptero · `dibujo:tren-de-alta-velocidad` Tren de alta velocidad · `dibujo:locomotora-de-vapor` Locomotora de vapor · `dibujo:metro` Metro · `dibujo:furgoneta` Furgoneta · `dibujo:moto` Moto · `dibujo:lancha-motora` Lancha motora · `dibujo:escuter` Escúter · `dibujo:crucero` Crucero · `dibujo:camioneta` Camioneta · `dibujo:coche-de-policia` Coche de policía · `dibujo:coche-de-carreras` Coche de carreras · `dibujo:velero` Velero · `dibujo:barco` Barco · `dibujo:avioneta` Avioneta · `dibujo:lancha-rapida` Lancha rápida · `dibujo:todoterreno` Todoterreno · `dibujo:taxi` Taxi · `dibujo:tractor` Tractor · `dibujo:tren` Tren · `dibujo:tranvia` Tranvía · `dibujo:trolebus` Trolebús · `dibujo:ancla` Ancla · `dibujo:paracaidas` Paracaídas · `dibujo:flotador-salvavidas` Flotador salvavidas · `dibujo:rueda-de-madera` Rueda de madera · `dibujo:surtidor-de-gasolina` Surtidor de gasolina · `dibujo:semaforo` Semáforo · `dibujo:valla-de-obras` Valla de obras · `dibujo:semaforo-en-rojo` Semáforo en rojo · `dibujo:semaforo-en-ambar` Semáforo en ámbar · `dibujo:semaforo-en-verde` Semáforo en verde

**Lugares**: `dibujo:banco-edificio` Banco (edificio) · `dibujo:puente-de-noche` Puente de noche · `dibujo:grua-de-obra` Grúa de obra · `dibujo:castillo` Castillo · `dibujo:carpa-de-circo` Carpa de circo · `dibujo:ciudad` Ciudad · `dibujo:templo-griego` Templo griego · `dibujo:tienda` Tienda · `dibujo:casa-abandonada` Casa abandonada · `dibujo:fabrica` Fábrica · `dibujo:noria` Noria · `dibujo:fuente` Fuente · `dibujo:hospital` Hospital · `dibujo:hotel` Hotel · `dibujo:casa` Casa · `dibujo:casa-con-jardin` Casa con jardín · `dibujo:casas` Casas · `dibujo:cabana` Cabaña · `dibujo:castillo-japones` Castillo japonés · `dibujo:caballito-de-tiovivo` Caballito de tiovivo · `dibujo:moai` Moái · `dibujo:carretera` Carretera · `dibujo:edificio-de-oficinas` Edificio de oficinas · `dibujo:tobogan` Tobogán · `dibujo:oficina-de-correos` Oficina de Correos · `dibujo:montana-rusa` Montaña rusa · `dibujo:colegio` Colegio · `dibujo:estadio` Estadio · `dibujo:estacion-de-tren` Estación de tren · `dibujo:estatua-de-la-libertad` Estatua de la Libertad · `dibujo:tienda-de-campana` Tienda de campaña · `dibujo:mapa-del-mundo` Mapa del mundo · `dibujo:via-de-tren` Vía de tren

**Casa y objetos**: `dibujo:despertador` Despertador · `dibujo:anfora` Ánfora · `dibujo:hacha` Hacha · `dibujo:globo` Globo · `dibujo:cesta` Cesta · `dibujo:banera` Bañera · `dibujo:pila` Pila · `dibujo:cama` Cama · `dibujo:timbre-de-recepcion` Timbre de recepción · `dibujo:bumeran` Bumerán · `dibujo:pared-de-ladrillos` Pared de ladrillos · `dibujo:escoba` Escoba · `dibujo:burbujas` Burbujas · `dibujo:cubo` Cubo · `dibujo:calendario` Calendario · `dibujo:camara-de-fotos` Cámara de fotos · `dibujo:vela` Vela · `dibujo:sierra` Sierra · `dibujo:silla` Silla · `dibujo:cadenas` Cadenas · `dibujo:palillos` Palillos · `dibujo:brujula` Brújula · `dibujo:sofa-y-lampara` Sofá y lámpara · `dibujo:corona` Corona · `dibujo:ordenador` Ordenador · `dibujo:puerta` Puerta · `dibujo:enchufe` Enchufe · `dibujo:sobre` Sobre · `dibujo:buzon-de-casa` Buzón de casa · `dibujo:buzon-rojo` Buzón rojo · `dibujo:archivador` Archivador · `dibujo:extintor` Extintor · `dibujo:linterna` Linterna · `dibujo:disquete` Disquete · `dibujo:tenedor-y-cuchillo` Tenedor y cuchillo · `dibujo:plato-con-cubiertos` Plato con cubiertos · `dibujo:cuchara` Cuchara · `dibujo:engranaje` Engranaje · `dibujo:diamante` Diamante · `dibujo:martillo` Martillo · `dibujo:gancho` Gancho · `dibujo:reloj-de-arena` Reloj de arena · `dibujo:palanca-de-juegos` Palanca de juegos · `dibujo:llave` Llave · `dibujo:llave-antigua` Llave antigua · `dibujo:teclado` Teclado · `dibujo:nudo` Nudo · `dibujo:escalera-de-mano` Escalera de mano · `dibujo:ordenador-portatil` Ordenador portátil · `dibujo:bombilla` Bombilla · `dibujo:candado-cerrado` Candado cerrado · `dibujo:candado-abierto` Candado abierto · `dibujo:maleta` Maleta · `dibujo:iman` Imán · `dibujo:lupa` Lupa · `dibujo:reloj-de-mesa` Reloj de mesa · `dibujo:megafono` Megáfono · `dibujo:espejo` Espejo · `dibujo:telefono-movil` Teléfono móvil · `dibujo:camara-de-cine` Cámara de cine · `dibujo:claqueta` Claqueta · `dibujo:tornillo-y-tuerca` Tornillo y tuerca · `dibujo:barril-de-petroleo` Barril de petróleo · `dibujo:disco-compacto` Disco compacto · `dibujo:caja-de-carton` Caja de cartón · `dibujo:periodico` Periódico · `dibujo:pico` Pico · `dibujo:impresora` Impresora · `dibujo:raton-de-ordenador` Ratón de ordenador · `dibujo:pieza-de-puzle` Pieza de puzle · `dibujo:tique-de-compra` Tique de compra · `dibujo:robot` Robot · `dibujo:rollo-de-papel` Rollo de papel · `dibujo:imperdible` Imperdible · `dibujo:destornillador` Destornillador · `dibujo:aguja-con-hilo` Aguja con hilo · `dibujo:escudo` Escudo · `dibujo:bolsas-de-la-compra` Bolsas de la compra · `dibujo:carro-de-la-compra` Carro de la compra · `dibujo:ducha` Ducha · `dibujo:osito-de-peluche` Osito de peluche · `dibujo:telefono-antiguo` Teléfono antiguo · `dibujo:television` Televisión · `dibujo:camara-de-video` Cámara de vídeo · `dibujo:hilo` Hilo · `dibujo:vater` Váter · `dibujo:caja-de-herramientas` Caja de herramientas · `dibujo:mando-de-videojuegos` Mando de videojuegos · `dibujo:papelera` Papelera · `dibujo:reloj-de-pulsera` Reloj de pulsera · `dibujo:ventana` Ventana · `dibujo:senal-wifi` Señal wifi · `dibujo:llave-fija` Llave fija · `dibujo:ovillo-de-lana` Ovillo de lana · `dibujo:yoyo` Yoyó · `dibujo:cometa` Cometa · `dibujo:muneca-rusa` Muñeca rusa · `dibujo:dado` Dado · `dibujo:peon-de-ajedrez` Peón de ajedrez · `dibujo:moneda` Moneda · `dibujo:billetes-de-euro` Billetes de euro · `dibujo:saco-de-dinero` Saco de dinero · `dibujo:vaso-derramandose` Vaso derramándose · `dibujo:bata-de-laboratorio` Bata de laboratorio · `dibujo:abanico` Abanico · `dibujo:farolillo-rojo` Farolillo rojo · `dibujo:carne` Carné · `dibujo:mesa` Mesa · `dibujo:lampara` Lámpara · `dibujo:nevera` Nevera · `dibujo:lavadora` Lavadora · `dibujo:armario` Armario · `dibujo:buzon-amarillo` Buzón amarillo · `dibujo:silbato` Silbato · `dibujo:placa-solar` Placa solar · `dibujo:aerogenerador` Aerogenerador · `dibujo:molino-de-la-mancha` Molino de La Mancha

**Ciencia y colegio**: `dibujo:abaco` Ábaco · `dibujo:alambique` Alambique · `dibujo:atomo` Átomo · `dibujo:mochila` Mochila · `dibujo:balanza` Balanza · `dibujo:grafico-de-barras` Gráfico de barras · `dibujo:libros` Libros · `dibujo:tablilla-con-papel` Tablilla con papel · `dibujo:libro-cerrado` Libro cerrado · `dibujo:globo-con-meridianos` Globo con meridianos · `dibujo:etiqueta` Etiqueta · `dibujo:papel-y-lapiz` Papel y lápiz · `dibujo:microscopio` Microscopio · `dibujo:libreta` Libreta · `dibujo:cuaderno` Cuaderno · `dibujo:libro-abierto` Libro abierto · `dibujo:hoja-de-papel` Hoja de papel · `dibujo:clip` Clip · `dibujo:boligrafo` Bolígrafo · `dibujo:lapiz` Lápiz · `dibujo:placa-de-petri` Placa de Petri · `dibujo:chincheta` Chincheta · `dibujo:tijeras` Tijeras · `dibujo:pergamino` Pergamino · `dibujo:regla` Regla · `dibujo:tubo-de-ensayo` Tubo de ensayo · `dibujo:escuadra` Escuadra · `dibujo:bloc-de-notas` Bloc de notas · `dibujo:birrete` Birrete · `dibujo:globo-terraqueo` Globo terráqueo · `dibujo:pizarra` Pizarra · `dibujo:goma-de-borrar` Goma de borrar · `dibujo:sacapuntas` Sacapuntas

**Ropa**: `dibujo:gorra` Gorra · `dibujo:calzoncillos` Calzoncillos · `dibujo:abrigo` Abrigo · `dibujo:vestido` Vestido · `dibujo:zapato-plano` Zapato plano · `dibujo:gafas` Gafas · `dibujo:guantes` Guantes · `dibujo:gafas-de-proteccion` Gafas de protección · `dibujo:bolso` Bolso · `dibujo:zapato-de-tacon` Zapato de tacón · `dibujo:bota-de-montana` Bota de montaña · `dibujo:pantalones-vaqueros` Pantalones vaqueros · `dibujo:kimono` Kimono · `dibujo:zapato` Zapato · `dibujo:camisa-y-corbata` Camisa y corbata · `dibujo:banador-de-una-pieza` Bañador de una pieza · `dibujo:monedero` Monedero · `dibujo:casco-de-rescate` Casco de rescate · `dibujo:lazo` Lazo · `dibujo:anillo` Anillo · `dibujo:camiseta-de-tirantes` Camiseta de tirantes · `dibujo:chaleco-reflectante` Chaleco reflectante · `dibujo:sari` Sari · `dibujo:bufanda` Bufanda · `dibujo:banador-corto` Bañador corto · `dibujo:calcetines` Calcetines · `dibujo:gafas-de-sol` Gafas de sol · `dibujo:camiseta` Camiseta · `dibujo:chancla` Chancla · `dibujo:sombrero-de-copa` Sombrero de copa · `dibujo:paraguas` Paraguas · `dibujo:bota` Bota · `dibujo:blusa` Blusa · `dibujo:sombrero` Sombrero · `dibujo:falda` Falda · `dibujo:jersey` Jersey · `dibujo:zapato-de-cordones` Zapato de cordones

**Fiestas**: `dibujo:arbol-de-navidad` Árbol de Navidad · `dibujo:bola-de-confeti` Bola de confeti · `dibujo:fuegos-artificiales` Fuegos artificiales · `dibujo:calabaza-con-cara` Calabaza con cara · `dibujo:canon-de-confeti` Cañón de confeti · `dibujo:pinata` Piñata · `dibujo:papa-noel` Papá Noel · `dibujo:trineo` Trineo · `dibujo:regalo` Regalo · `dibujo:cara-disfrazada` Cara disfrazada · `dibujo:malabarista` Malabarista · `dibujo:petardo` Petardo · `dibujo:bola-de-espejos` Bola de espejos · `dibujo:sobre-rojo` Sobre rojo · `dibujo:lamparita-de-aceite` Lamparita de aceite · `dibujo:peces-de-tela` Peces de tela · `dibujo:munecas-japonesas` Muñecas japonesas · `dibujo:bambu-con-deseos` Bambú con deseos · `dibujo:candelabro-de-nueve-brazos` Candelabro de nueve brazos

**Cuentos y mitos**: `dibujo:bola-de-cristal` Bola de cristal · `dibujo:dragon` Dragón · `dibujo:cara-de-dragon` Cara de dragón · `dibujo:fantasma` Fantasma · `dibujo:varita-magica` Varita mágica · `dibujo:elfo` Elfo · `dibujo:elfa` Elfa · `dibujo:hada` Hada · `dibujo:mago` Mago · `dibujo:maga` Maga · `dibujo:sirena` Sirena · `dibujo:triton` Tritón · `dibujo:vampiro` Vampiro · `dibujo:vampira` Vampira · `dibujo:superheroe` Superhéroe · `dibujo:superheroina` Superheroína · `dibujo:ave-fenix` Ave fénix · `dibujo:bandera-pirata` Bandera pirata · `dibujo:principe` Príncipe · `dibujo:princesa` Princesa · `dibujo:trol` Trol · `dibujo:tridente` Tridente · `dibujo:unicornio` Unicornio

**Formas y señales**: `dibujo:corazon-rojo` Corazón rojo · `dibujo:corazon-naranja` Corazón naranja · `dibujo:corazon-amarillo` Corazón amarillo · `dibujo:corazon-verde` Corazón verde · `dibujo:corazon-azul` Corazón azul · `dibujo:corazon-morado` Corazón morado · `dibujo:corazon-negro` Corazón negro · `dibujo:corazon-blanco` Corazón blanco · `dibujo:corazon-marron` Corazón marrón · `dibujo:corazon-rosa` Corazón rosa · `dibujo:flecha-hacia-arriba` Flecha hacia arriba · `dibujo:flecha-hacia-abajo` Flecha hacia abajo · `dibujo:flecha-hacia-la-izquierda` Flecha hacia la izquierda · `dibujo:flecha-hacia-la-derecha` Flecha hacia la derecha · `dibujo:casilla-con-marca-de-correcto` Casilla con marca de correcto · `dibujo:equis-roja` Equis roja · `dibujo:signo-de-interrogacion` Signo de interrogación · `dibujo:signo-de-exclamacion` Signo de exclamación · `dibujo:signo-mas` Signo más · `dibujo:signo-menos` Signo menos · `dibujo:signo-por` Signo por · `dibujo:signo-entre` Signo entre · `dibujo:infinito` Infinito · `dibujo:simbolo-de-reciclaje` Símbolo de reciclaje · `dibujo:senal-de-atencion` Señal de atención · `dibujo:direccion-prohibida` Dirección prohibida · `dibujo:prohibido` Prohibido · `dibujo:prohibidas-las-bicicletas` Prohibidas las bicicletas · `dibujo:prohibido-tirar-basura` Prohibido tirar basura · `dibujo:prohibidos-los-moviles` Prohibidos los móviles · `dibujo:prohibido-el-paso-de-peatones` Prohibido el paso de peatones · `dibujo:tira-la-basura-a-la-papelera` Tira la basura a la papelera · `dibujo:agua-potable` Agua potable · `dibujo:agua-no-potable` Agua no potable · `dibujo:simbolo-de-accesibilidad` Símbolo de accesibilidad · `dibujo:senal-de-radiactividad` Señal de radiactividad · `dibujo:bocadillo-de-comic` Bocadillo de cómic · `dibujo:bocadillo-de-pensamiento` Bocadillo de pensamiento · `dibujo:senal-de-stop` Señal de stop · `dibujo:ceda-el-paso` Ceda el paso · `dibujo:peligro-ninos` Peligro, niños · `dibujo:paso-de-peatones` Paso de peatones · `dibujo:velocidad-maxima-30` Velocidad máxima 30 · `dibujo:carril-bici` Carril bici · `dibujo:circulo-rojo` Círculo rojo · `dibujo:cuadrado-rojo` Cuadrado rojo · `dibujo:circulo-azul` Círculo azul · `dibujo:cuadrado-azul` Cuadrado azul · `dibujo:circulo-amarillo` Círculo amarillo · `dibujo:cuadrado-amarillo` Cuadrado amarillo · `dibujo:circulo-verde` Círculo verde · `dibujo:cuadrado-verde` Cuadrado verde · `dibujo:circulo-naranja` Círculo naranja · `dibujo:cuadrado-naranja` Cuadrado naranja · `dibujo:circulo-morado` Círculo morado · `dibujo:cuadrado-morado` Cuadrado morado · `dibujo:circulo-rosa` Círculo rosa · `dibujo:cuadrado-rosa` Cuadrado rosa · `dibujo:circulo-marron` Círculo marrón · `dibujo:cuadrado-marron` Cuadrado marrón · `dibujo:circulo-negro` Círculo negro · `dibujo:cuadrado-negro` Cuadrado negro · `dibujo:circulo-blanco` Círculo blanco · `dibujo:cuadrado-blanco` Cuadrado blanco · `dibujo:circulo-gris` Círculo gris · `dibujo:cuadrado-gris` Cuadrado gris

**Reciclaje**: `dibujo:contenedor-amarillo` Contenedor amarillo · `dibujo:contenedor-azul` Contenedor azul · `dibujo:contenedor-marron` Contenedor marrón · `dibujo:contenedor-gris` Contenedor gris · `dibujo:contenedor-verde` Contenedor verde · `dibujo:botella-de-plastico` Botella de plástico · `dibujo:botella-de-vidrio` Botella de vidrio · `dibujo:lata-de-refresco` Lata de refresco · `dibujo:cascara-de-platano` Cáscara de plátano · `dibujo:raspa-de-pescado` Raspa de pescado · `dibujo:corazon-de-manzana` Corazón de manzana

## escala

`escala:<cm>x<km>`: dos pueblos, A y B, separados por esos centímetros (de 1 a 10; cada cuadro es 1 cm) y una escala de 1 cm = tantos km (de 1 a 500). `escala:4x10` son 40 km de verdad: ese resultado no sale en el dibujo.

10 en la lista:

`escala:3x1` 3 cm a escala 1 cm = 1 km · `escala:4x1` 4 cm a escala 1 cm = 1 km · `escala:2x5` 2 cm a escala 1 cm = 5 km · `escala:6x5` 6 cm a escala 1 cm = 5 km · `escala:4x10` 4 cm a escala 1 cm = 10 km · `escala:5x10` 5 cm a escala 1 cm = 10 km · `escala:7x20` 7 cm a escala 1 cm = 20 km · `escala:3x50` 3 cm a escala 1 cm = 50 km · `escala:3x100` 3 cm a escala 1 cm = 100 km · `escala:10x2` 10 cm a escala 1 cm = 2 km

## sistema-solar

`sistema-solar:<parte>` con una flecha, `sistema-solar:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `sistema-solar:entero` sin flechas. Partes: sol, mercurio, venus, tierra, marte, jupiter, saturno, urano, neptuno, asteroides.

11 en la lista:

`sistema-solar:entero` El sistema solar · `sistema-solar:sol` el Sol · `sistema-solar:mercurio` Mercurio · `sistema-solar:venus` Venus · `sistema-solar:tierra` La Tierra · `sistema-solar:marte` Marte · `sistema-solar:jupiter` Júpiter · `sistema-solar:saturno` Saturno · `sistema-solar:urano` Urano · `sistema-solar:neptuno` Neptuno · `sistema-solar:asteroides` cinturón de asteroides

## planeta

`planeta:<cual>`, grande y sobre blanco: mercurio, venus, tierra, marte, jupiter, saturno, urano, neptuno, sol, luna.

10 en la lista:

`planeta:mercurio` Mercurio · `planeta:venus` Venus · `planeta:tierra` La Tierra · `planeta:marte` Marte · `planeta:jupiter` Júpiter · `planeta:saturno` Saturno · `planeta:urano` Urano · `planeta:neptuno` Neptuno · `planeta:sol` El Sol · `planeta:luna` La Luna

## luna

Fase de la Luna vista desde España: `luna:<fase>`. Fases: nueva, creciente, cuarto-creciente, gibosa-creciente, llena, gibosa-menguante, cuarto-menguante, menguante. Al crecer, la parte iluminada está a la derecha (parece una D); al menguar, a la izquierda (parece una C).

8 en la lista:

`luna:nueva` Luna nueva · `luna:creciente` Luna creciente · `luna:cuarto-creciente` Cuarto creciente · `luna:gibosa-creciente` Gibosa creciente · `luna:llena` Luna llena · `luna:gibosa-menguante` Gibosa menguante · `luna:cuarto-menguante` Cuarto menguante · `luna:menguante` Luna menguante

## eclipse

`eclipse:sol` (la Luna entre el Sol y la Tierra), `eclipse:luna` (la Tierra entre el Sol y la Luna), con sus sombras; `eclipse:sol-visto` y `eclipse:luna-vista`, como se ven en el cielo.

4 en la lista:

`eclipse:sol` Eclipse de Sol · `eclipse:luna` Eclipse de Luna · `eclipse:sol-visto` Eclipse total de Sol visto desde la Tierra · `eclipse:luna-vista` Eclipse de Luna visto desde la Tierra

## movimiento

`movimiento:rotacion` (la Tierra gira sobre su eje) o `movimiento:traslacion` (la Tierra da la vuelta al Sol).

2 en la lista:

`movimiento:rotacion` Rotación · `movimiento:traslacion` Traslación

## constelacion

`constelacion:<cual>` con las líneas que unen sus estrellas (posiciones reales, norte arriba); con `:puntos`, solo las estrellas. Hay: osa-mayor, osa-menor, casiopea, orion, cisne, leo, escorpio, cruz-del-sur.

10 en la lista:

`constelacion:osa-mayor` Osa Mayor (el Carro) · `constelacion:osa-menor` Osa Menor · `constelacion:casiopea` Casiopea · `constelacion:orion` Orión · `constelacion:cisne` Cisne · `constelacion:leo` Leo · `constelacion:escorpio` Escorpio · `constelacion:cruz-del-sur` Cruz del Sur · `constelacion:osa-mayor:puntos` Osa Mayor (el Carro) · `constelacion:orion:puntos` Orión

## figura

`figura:<nombre>[:<color>][:girada]`. Nombres: triangulo, triangulo-equilatero, triangulo-isosceles, triangulo-escaleno, triangulo-rectangulo, triangulo-acutangulo, triangulo-obtusangulo, cuadrado, rectangulo, rombo, romboide, trapecio, trapecio-isosceles, trapecio-rectangulo, trapezoide, pentagono, hexagono, heptagono, octogono, eneagono, decagono, dodecagono, pentagono-irregular, pentagono-casa, hexagono-irregular, heptagono-irregular, octogono-irregular, cruz, estrella, flecha, circulo, ovalo, semicirculo, corazon, luna. Colores: rojo, azul, verde, amarillo, naranja, morado, rosa. `girada` la inclina 20 grados (p. ej. un cuadrado que no se apoya en un lado).

38 en la lista:

`figura:triangulo` Triángulo · `figura:triangulo-equilatero` Triángulo equilátero · `figura:triangulo-isosceles` Triángulo isósceles · `figura:triangulo-escaleno` Triángulo escaleno · `figura:triangulo-rectangulo` Triángulo rectángulo · `figura:triangulo-acutangulo` Triángulo acutángulo · `figura:triangulo-obtusangulo` Triángulo obtusángulo · `figura:cuadrado` Cuadrado · `figura:rectangulo` Rectángulo · `figura:rombo` Rombo · `figura:romboide` Romboide · `figura:trapecio` Trapecio · `figura:trapecio-isosceles` Trapecio isósceles · `figura:trapecio-rectangulo` Trapecio rectángulo · `figura:trapezoide` Trapezoide · `figura:pentagono` Pentágono · `figura:hexagono` Hexágono · `figura:heptagono` Heptágono · `figura:octogono` Octógono · `figura:eneagono` Eneágono · `figura:decagono` Decágono · `figura:dodecagono` Dodecágono · `figura:pentagono-irregular` Pentágono irregular · `figura:pentagono-casa` Pentágono con forma de casa · `figura:hexagono-irregular` Hexágono irregular · `figura:heptagono-irregular` Heptágono irregular · `figura:octogono-irregular` Octógono irregular · `figura:cruz` Cruz · `figura:estrella` Estrella · `figura:flecha` Flecha · `figura:circulo` Círculo · `figura:ovalo` Óvalo · `figura:semicirculo` Semicírculo · `figura:corazon` Corazón · `figura:luna` Luna · `figura:cuadrado:girada` Cuadrado · `figura:rectangulo:girada` Rectángulo · `figura:triangulo-equilatero:girada` Triángulo equilátero

## circulo

`circulo:<elemento>`: una circunferencia con ese elemento en rojo. Elementos: centro, radio, diametro, cuerda, arco, tangente, secante, exterior, sector, segmento, semicirculo, corona, circunferencia, circulo.

14 en la lista:

`circulo:centro` Centro · `circulo:radio` Radio · `circulo:diametro` Diámetro · `circulo:cuerda` Cuerda · `circulo:arco` Arco · `circulo:tangente` Recta tangente · `circulo:secante` Recta secante · `circulo:exterior` Recta exterior · `circulo:sector` Sector circular · `circulo:segmento` Segmento circular · `circulo:semicirculo` Semicírculo · `circulo:corona` Corona circular · `circulo:circunferencia` Circunferencia · `circulo:circulo` Círculo

## lineas

`lineas:<tipo>`. Tipos: paralelas, perpendiculares, secantes, recta, semirrecta, segmento, curva, quebrada, curva-cerrada, quebrada-cerrada, ondulada, espiral, horizontal, vertical, inclinada. Las rectas acaban en puntas de flecha (siguen sin fin); los extremos de segmentos y semirrectas llevan un punto.

15 en la lista:

`lineas:paralelas` Rectas paralelas · `lineas:perpendiculares` Rectas perpendiculares · `lineas:secantes` Rectas secantes · `lineas:recta` Recta · `lineas:semirrecta` Semirrecta · `lineas:segmento` Segmento · `lineas:curva` Línea curva · `lineas:quebrada` Línea quebrada · `lineas:curva-cerrada` Línea curva cerrada · `lineas:quebrada-cerrada` Línea quebrada cerrada · `lineas:ondulada` Línea ondulada · `lineas:espiral` Espiral · `lineas:horizontal` Línea horizontal · `lineas:vertical` Línea vertical · `lineas:inclinada` Línea inclinada

## angulo

`angulo:G` con G de 5 a 360 grados. Variantes: `angulo:60:medida` (escribe los grados), `angulo:60:girado` (ningún lado horizontal) y `angulo:60:transportador` (de 5 a 180, para leer la medida). El recto lleva su cuadradito.

24 en la lista:

`angulo:20` Ángulo agudo · `angulo:30` Ángulo agudo · `angulo:45` Ángulo agudo · `angulo:60` Ángulo agudo · `angulo:75` Ángulo agudo · `angulo:90` Ángulo recto · `angulo:100` Ángulo obtuso · `angulo:120` Ángulo obtuso · `angulo:135` Ángulo obtuso · `angulo:150` Ángulo obtuso · `angulo:180` Ángulo llano · `angulo:270` Ángulo cóncavo · `angulo:300` Ángulo cóncavo · `angulo:360` Ángulo completo · `angulo:90:girado` Ángulo recto · `angulo:40:girado` Ángulo agudo · `angulo:130:girado` Ángulo obtuso · `angulo:45:medida` Ángulo agudo · `angulo:120:medida` Ángulo obtuso · `angulo:30:transportador` Ángulo agudo · `angulo:70:transportador` Ángulo agudo · `angulo:90:transportador` Ángulo recto · `angulo:110:transportador` Ángulo obtuso · `angulo:150:transportador` Ángulo obtuso

## fraccion

`fraccion:N/D[:forma]`. Formas: `circulo` (por defecto; D hasta 24), `barra` (D hasta 20), `conjunto` (D bolas, N pintadas; hasta 30), `cuadricula` (hasta 100: `fraccion:35/100:cuadricula` sirve para porcentajes y decimales) y `mal-partida` (una barra en D trozos DESIGUALES, D de 2 a 6, para preguntar cuál no vale). Con círculo y barra, N puede pasar de D (`5/4` pinta dos círculos). La parte pintada es N/D.

44 en la lista:

`fraccion:1/2` 1/2 · `fraccion:1/3` 1/3 · `fraccion:2/3` 2/3 · `fraccion:1/4` 1/4 · `fraccion:2/4` 2/4 · `fraccion:3/4` 3/4 · `fraccion:1/5` 1/5 · `fraccion:2/5` 2/5 · `fraccion:3/5` 3/5 · `fraccion:4/5` 4/5 · `fraccion:1/6` 1/6 · `fraccion:5/6` 5/6 · `fraccion:3/8` 3/8 · `fraccion:5/8` 5/8 · `fraccion:7/8` 7/8 · `fraccion:7/10` 7/10 · `fraccion:5/4` 5/4 · `fraccion:3/2` 3/2 · `fraccion:7/3` 7/3 · `fraccion:4/4` 4/4 · `fraccion:1/2:barra` 1/2 · `fraccion:1/3:barra` 1/3 · `fraccion:2/3:barra` 2/3 · `fraccion:3/4:barra` 3/4 · `fraccion:2/5:barra` 2/5 · `fraccion:5/6:barra` 5/6 · `fraccion:3/7:barra` 3/7 · `fraccion:5/8:barra` 5/8 · `fraccion:7/10:barra` 7/10 · `fraccion:9/6:barra` 9/6 · `fraccion:1/2:conjunto` 1/2 · `fraccion:2/3:conjunto` 2/3 · `fraccion:3/5:conjunto` 3/5 · `fraccion:5/8:conjunto` 5/8 · `fraccion:4/10:conjunto` 4/10 · `fraccion:2/4:cuadricula` 2/4 · `fraccion:4/9:cuadricula` 4/9 · `fraccion:7/12:cuadricula` 7/12 · `fraccion:25/100:cuadricula` 25/100 · `fraccion:35/100:cuadricula` 35/100 · `fraccion:50/100:cuadricula` 50/100 · `fraccion:1/2:mal-partida` 1/2 · `fraccion:1/3:mal-partida` 1/3 · `fraccion:2/4:mal-partida` 2/4

## campo

El campo de fútbol desde arriba, a escala, con una parte pintada o con letras: `campo:area-grande` (campo desde arriba, con el área grande pintada); `campo:area-pequena` (campo desde arriba, con el área pequeña pintada); `campo:circulo` (campo desde arriba, con el círculo del centro pintado); `campo:punto` (campo desde arriba, con un punto del área pintado); `campo:media-luna` (campo desde arriba, con la línea curva del borde del área pintada); `campo:esquina` (campo desde arriba, con una esquina pintada); `campo:faltas` (campo desde arriba con dos equipos y cuatro letras); `campo:sale` (campo desde arriba: el balón sale junto a una portería, y cuatro letras); `campo:sala` (una pista con las áreas curvas); `campo:antiguo` (campo desde arriba, con una línea que lo cruza de lado a lado delante de cada portería).

10 en la lista:

`campo:area-grande` Campo desde arriba, con el área grande pintada · `campo:area-pequena` Campo desde arriba, con el área pequeña pintada · `campo:circulo` Campo desde arriba, con el círculo del centro pintado · `campo:punto` Campo desde arriba, con un punto del área pintado · `campo:media-luna` Campo desde arriba, con la línea curva del borde del área pintada · `campo:esquina` Campo desde arriba, con una esquina pintada · `campo:faltas` Campo desde arriba con dos equipos y cuatro letras · `campo:sale` Campo desde arriba: el balón sale junto a una portería, y cuatro letras · `campo:sala` Una pista con las áreas curvas · `campo:antiguo` Campo desde arriba, con una línea que lo cruza de lado a lado delante de cada portería

## gol

El balón y la raya de gol, de cerca: `gol:dentro` (el balón, pasada la raya); `gol:pisa` (el balón, encima de la raya); `gol:casi` (el balón toca un poco la raya por dentro de la portería); `gol:fuera` (el balón, antes de la raya); `gol:aire` (de lado: el balón, por el aire, pasada la raya, y una portera que lo toca).

5 en la lista:

`gol:dentro` El balón, pasada la raya · `gol:pisa` El balón, encima de la raya · `gol:casi` El balón toca un poco la raya por dentro de la portería · `gol:fuera` El balón, antes de la raya · `gol:aire` De lado: el balón, por el aire, pasada la raya, y una portera que lo toca

## fuera-de-juego

Fichas en el campo: las naranjas atacan hacia la derecha y la 10 pasa a la 9: `fuera-de-juego:si` (campo con fichas: la 9 recibe un pase más adelantada que los defensas); `fuera-de-juego:no` (campo con fichas: la 9 recibe un pase con una defensa más cerca de la portería); `fuera-de-juego:en-linea` (campo con fichas: la 9 recibe un pase a la misma altura que una defensa); `fuera-de-juego:propio-campo` (campo con fichas: la 9 recibe un pase antes de la línea del medio); `fuera-de-juego:tras-balon` (campo con fichas: la 10 tiene el balón cerca de la portería y pasa hacia atrás a la 9); `fuera-de-juego:pase` (campo con fichas: la 10 lleva el balón y hay cuatro compañeras con letras); `fuera-de-juego:linea` (campo con fichas: la 10 lleva el balón y hay cuatro compañeras con letras).

7 en la lista:

`fuera-de-juego:si` Campo con fichas: la 9 recibe un pase más adelantada que los defensas · `fuera-de-juego:no` Campo con fichas: la 9 recibe un pase con una defensa más cerca de la portería · `fuera-de-juego:en-linea` Campo con fichas: la 9 recibe un pase a la misma altura que una defensa · `fuera-de-juego:propio-campo` Campo con fichas: la 9 recibe un pase antes de la línea del medio · `fuera-de-juego:tras-balon` Campo con fichas: la 10 tiene el balón cerca de la portería y pasa hacia atrás a la 9 · `fuera-de-juego:pase` Campo con fichas: la 10 lleva el balón y hay cuatro compañeras con letras · `fuera-de-juego:linea` Campo con fichas: la 10 lleva el balón y hay cuatro compañeras con letras

## tactica

Pizarra con la portera (amarilla, con un 1) y las demás fichas; atacan hacia la derecha: `tactica:4-3-3` (pizarra con una portera y 10 fichas); `tactica:5-3-2` (pizarra con una portera y 10 fichas); `tactica:5-4-1` (pizarra con una portera y 10 fichas); `tactica:4-4-1` (pizarra con una portera y 9 fichas); `tactica:rombo` (pizarra con las cuatro fichas del medio unidas por una línea); `tactica:carrileros` (pizarra con tres, cuatro y tres fichas, y dos flechas hacia atrás); `tactica:portera` (un equipo en el campo, con cuatro letras); `tactica:puestos` (pizarra con cuatro fichas señaladas con letras).

8 en la lista:

`tactica:4-3-3` Pizarra con una portera y 10 fichas · `tactica:5-3-2` Pizarra con una portera y 10 fichas · `tactica:5-4-1` Pizarra con una portera y 10 fichas · `tactica:4-4-1` Pizarra con una portera y 9 fichas · `tactica:rombo` Pizarra con las cuatro fichas del medio unidas por una línea · `tactica:carrileros` Pizarra con tres, cuatro y tres fichas, y dos flechas hacia atrás · `tactica:portera` Un equipo en el campo, con cuatro letras · `tactica:puestos` Pizarra con cuatro fichas señaladas con letras

## cuadro

Eliminatoria de ocho equipos con una ronda pintada: `cuadro:semis` (cuadro de una copa de ocho equipos, con una ronda de cuatro huecos pintada); `cuadro:final` (cuadro de una copa de ocho equipos, con dos huecos pintados).

2 en la lista:

`cuadro:semis` Cuadro de una copa de ocho equipos, con una ronda de cuatro huecos pintada · `cuadro:final` Cuadro de una copa de ocho equipos, con dos huecos pintados

## balon

Balones de fútbol de varias épocas, ninguno de marca: `balon:cordon` (un balón marrón de tiras, cerrado con un cordón); `balon:clasico` (un balón de piezas blancas y negras); `balon:seis-piezas` (un balón con seis piezas grandes y curvas de colores); `balon:franjas` (un balón blanco con tres franjas de colores que se cruzan); `balon:gigante` (dos balones, uno pequeño y otro mucho más grande).

5 en la lista:

`balon:cordon` Un balón marrón de tiras, cerrado con un cordón · `balon:clasico` Un balón de piezas blancas y negras · `balon:seis-piezas` Un balón con seis piezas grandes y curvas de colores · `balon:franjas` Un balón blanco con tres franjas de colores que se cruzan · `balon:gigante` Dos balones, uno pequeño y otro mucho más grande

## camiseta

Camisetas inventadas, solo con colores: `camiseta:cuadros` (camiseta a cuadros rojos y blancos); `camiseta:rayas-naranja-negro` (camiseta con rayas naranjas y negras); `camiseta:rayas-rojo-negro` (camiseta con rayas rojas y negras); `camiseta:rayas-azul-blanco` (camiseta con rayas azules y blancas); `camiseta:rayas-celeste-blanco` (camiseta con rayas blancas y de un azul muy claro); `camiseta:aros` (camiseta con rayas tumbadas, verdes y blancas); `camiseta:diagonal` (camiseta blanca con una franja roja que la cruza); `camiseta:roja` (camiseta roja); `camiseta:azul` (camiseta azul); `camiseta:amarilla` (camiseta amarilla con el cuello verde); `camiseta:naranja` (camiseta naranja); `camiseta:verde` (camiseta verde); `camiseta:blanca` (camiseta blanca); `camiseta:celeste` (camiseta azul clarito con cuatro estrellas); `camiseta:dorsal` (camiseta por detrás, con un número 7).

15 en la lista:

`camiseta:cuadros` Camiseta a cuadros rojos y blancos · `camiseta:rayas-naranja-negro` Camiseta con rayas naranjas y negras · `camiseta:rayas-rojo-negro` Camiseta con rayas rojas y negras · `camiseta:rayas-azul-blanco` Camiseta con rayas azules y blancas · `camiseta:rayas-celeste-blanco` Camiseta con rayas blancas y de un azul muy claro · `camiseta:aros` Camiseta con rayas tumbadas, verdes y blancas · `camiseta:diagonal` Camiseta blanca con una franja roja que la cruza · `camiseta:roja` Camiseta roja · `camiseta:azul` Camiseta azul · `camiseta:amarilla` Camiseta amarilla con el cuello verde · `camiseta:naranja` Camiseta naranja · `camiseta:verde` Camiseta verde · `camiseta:blanca` Camiseta blanca · `camiseta:celeste` Camiseta azul clarito con cuatro estrellas · `camiseta:dorsal` Camiseta por detrás, con un número 7

## cosa-futbol

Cosas y sitios del fútbol: `cosa-futbol:orejona` (una copa alta con asas); `cosa-futbol:flecha` (un palo fino con punta y plumas); `cosa-futbol:bota-tacos` (una bota con tacos en la suela); `cosa-futbol:bota-antigua` (una bota alta de cuero marrón, con cordones y tacos clavados); `cosa-futbol:zapatilla-sala` (una zapatilla con la suela lisa); `cosa-futbol:suela-larga` (suela con pocos tacos, largos y de metal); `cosa-futbol:suela-bolitas` (suela llena de bolitas de goma); `cosa-futbol:suela-lisa` (suela plana de goma, con rayitas); `cosa-futbol:suela-clavos` (suela con pinchos finos solo delante); `cosa-futbol:espinillera` (una pieza dura y curva con dos cintas); `cosa-futbol:brazalete` (una banda elástica amarilla con una raya); `cosa-futbol:guantes-portera` (dos guantes grandes y acolchados); `cosa-futbol:petos` (un peto sin mangas, de un color muy vivo); `cosa-futbol:conos` (una fila de conos); `cosa-futbol:banquillo` (un banco largo bajo un techo transparente); `cosa-futbol:banderin` (un banderín clavado en la hierba, sobre una rayita curva); `cosa-futbol:porteria-red` (una portería con su red); `cosa-futbol:inflador` (una bomba de aire con una aguja); `cosa-futbol:botiquin` (un maletín blanco con una cruz verde, y una botella de agua); `cosa-futbol:vestuario` (una habitación con un banco, camisetas colgadas y botas debajo); `cosa-futbol:pinta-lineas` (una persona empuja un carrito de ruedas que deja una raya blanca en la hierba); `cosa-futbol:estadio-flecha` (un campo de fútbol y una flecha que señala a mucha gente sentada); `cosa-futbol:cartel-tiempo` (una persona levanta un cartel con un 4); `cosa-futbol:escuadra` (una portería con cuatro letras: una arriba, pegada al rincón; otra en el centro; otra abajo, junto al poste, y otra por fuera); `cosa-futbol:partes` (una portería con cuatro letras en sus partes); `cosa-futbol:silla-motor` (una silla de ruedas con motor y una pieza dura delante, junto a un balón grande); `cosa-futbol:botas-colgadas` (unas botas de fútbol colgadas por los cordones de un clavo); `cosa-futbol:marcador` (un marcador: 1 a 1 y, debajo, más pequeño y entre paréntesis, 4 a 3); `cosa-futbol:gorra` (una gorra antigua de terciopelo con una borla); `cosa-futbol:bandeja` (un plato grande y plateado con dibujos grabados); `cosa-futbol:caja-zapatos` (una caja de zapatos); `cosa-futbol:traje-1895` (una futbolista de hace más de cien años: gorro, blusa ancha, pantalón bombacho y botas de cuero); `cosa-futbol:contenedores` (un estadio hecho con cajas metálicas de colores, unas encima de otras); `cosa-futbol:roca` (un campo de fútbol con gradas a los lados y una pared de roca detrás de una portería); `cosa-futbol:flotante` (un campo de fútbol encima del agua, unido a tierra por unas pasarelas).

35 en la lista:

`cosa-futbol:orejona` Una copa alta con asas · `cosa-futbol:flecha` Un palo fino con punta y plumas · `cosa-futbol:bota-tacos` Una bota con tacos en la suela · `cosa-futbol:bota-antigua` Una bota alta de cuero marrón, con cordones y tacos clavados · `cosa-futbol:zapatilla-sala` Una zapatilla con la suela lisa · `cosa-futbol:suela-larga` Suela con pocos tacos, largos y de metal · `cosa-futbol:suela-bolitas` Suela llena de bolitas de goma · `cosa-futbol:suela-lisa` Suela plana de goma, con rayitas · `cosa-futbol:suela-clavos` Suela con pinchos finos solo delante · `cosa-futbol:espinillera` Una pieza dura y curva con dos cintas · `cosa-futbol:brazalete` Una banda elástica amarilla con una raya · `cosa-futbol:guantes-portera` Dos guantes grandes y acolchados · `cosa-futbol:petos` Un peto sin mangas, de un color muy vivo · `cosa-futbol:conos` Una fila de conos · `cosa-futbol:banquillo` Un banco largo bajo un techo transparente · `cosa-futbol:banderin` Un banderín clavado en la hierba, sobre una rayita curva · `cosa-futbol:porteria-red` Una portería con su red · `cosa-futbol:inflador` Una bomba de aire con una aguja · `cosa-futbol:botiquin` Un maletín blanco con una cruz verde, y una botella de agua · `cosa-futbol:vestuario` Una habitación con un banco, camisetas colgadas y botas debajo · `cosa-futbol:pinta-lineas` Una persona empuja un carrito de ruedas que deja una raya blanca en la hierba · `cosa-futbol:estadio-flecha` Un campo de fútbol y una flecha que señala a mucha gente sentada · `cosa-futbol:cartel-tiempo` Una persona levanta un cartel con un 4 · `cosa-futbol:escuadra` Una portería con cuatro letras: una arriba, pegada al rincón; otra en el centro; otra abajo, junto al poste, y otra por fuera · `cosa-futbol:partes` Una portería con cuatro letras en sus partes · `cosa-futbol:silla-motor` Una silla de ruedas con motor y una pieza dura delante, junto a un balón grande · `cosa-futbol:botas-colgadas` Unas botas de fútbol colgadas por los cordones de un clavo · `cosa-futbol:marcador` Un marcador: 1 a 1 y, debajo, más pequeño y entre paréntesis, 4 a 3 · `cosa-futbol:gorra` Una gorra antigua de terciopelo con una borla · `cosa-futbol:bandeja` Un plato grande y plateado con dibujos grabados · `cosa-futbol:caja-zapatos` Una caja de zapatos · `cosa-futbol:traje-1895` Una futbolista de hace más de cien años: gorro, blusa ancha, pantalón bombacho y botas de cuero · `cosa-futbol:contenedores` Un estadio hecho con cajas metálicas de colores, unas encima de otras · `cosa-futbol:roca` Un campo de fútbol con gradas a los lados y una pared de roca detrás de una portería · `cosa-futbol:flotante` Un campo de fútbol encima del agua, unido a tierra por unas pasarelas

## gesto

La árbitra (de oscuro, con silbato) y su asistente hacen un gesto: `gesto:penalti` (una árbitra señala un punto blanco que hay delante de la portería); `gesto:falta-directa` (una árbitra con un brazo estirado hacia una portería); `gesto:ventaja` (una árbitra corre con los dos brazos estirados hacia delante); `gesto:tarjeta-amarilla` (una árbitra enseña una tarjeta amarilla a un jugador); `gesto:cambio` (un asistente sujeta el banderín con las dos manos por encima de la cabeza); `gesto:banda` (un asistente, en la raya, con el banderín inclinado hacia la derecha).

6 en la lista:

`gesto:penalti` Una árbitra señala un punto blanco que hay delante de la portería · `gesto:falta-directa` Una árbitra con un brazo estirado hacia una portería · `gesto:ventaja` Una árbitra corre con los dos brazos estirados hacia delante · `gesto:tarjeta-amarilla` Una árbitra enseña una tarjeta amarilla a un jugador · `gesto:cambio` Un asistente sujeta el banderín con las dos manos por encima de la cabeza · `gesto:banda` Un asistente, en la raya, con el banderín inclinado hacia la derecha

## jugada

Futbolistas inventados haciendo una jugada: `jugada:parada` (una persona con guantes vuela hacia el balón delante de una portería); `jugada:chute` (una persona le da al balón con el pie); `jugada:cabezazo` (una jugadora salta y le da al balón con la frente); `jugada:saque-bien` (una jugadora, con los dos pies en el suelo, tiene el balón sobre la cabeza con las dos manos); `jugada:saque-una-mano` (una jugadora lanza el balón con una sola mano); `jugada:saque-pie` (una jugadora con un pie en el aire tiene el balón sobre la cabeza); `jugada:saque-salto` (una jugadora salta con el balón sobre la cabeza); `jugada:tumbado` (cuatro personas en fila y otra tumbada en el suelo detrás de ellas); `jugada:taconazo` (un jugador, sin mirar, pasa el balón hacia atrás con el pie); `jugada:volea` (una jugadora le da al balón en el aire, a la altura de la cintura); `jugada:palomita` (una portera, volando en horizontal, llega al balón); `jugada:plancha` (un jugador se lanza en horizontal y le da al balón con la cabeza); `jugada:rondo` (desde arriba: seis fichas naranjas en corro se pasan el balón y una azul corre en medio); `jugada:vaselina` (una portera ha salido y el balón pasa por encima de ella hacia la portería); `jugada:pasillo` (dos filas de personas aplauden mientras pasa una jugadora por el medio); `jugada:abrazo` (tres jugadoras se abrazan con los brazos en alto y hay un balón en la red).

16 en la lista:

`jugada:parada` Una persona con guantes vuela hacia el balón delante de una portería · `jugada:chute` Una persona le da al balón con el pie · `jugada:cabezazo` Una jugadora salta y le da al balón con la frente · `jugada:saque-bien` Una jugadora, con los dos pies en el suelo, tiene el balón sobre la cabeza con las dos manos · `jugada:saque-una-mano` Una jugadora lanza el balón con una sola mano · `jugada:saque-pie` Una jugadora con un pie en el aire tiene el balón sobre la cabeza · `jugada:saque-salto` Una jugadora salta con el balón sobre la cabeza · `jugada:tumbado` Cuatro personas en fila y otra tumbada en el suelo detrás de ellas · `jugada:taconazo` Un jugador, sin mirar, pasa el balón hacia atrás con el pie · `jugada:volea` Una jugadora le da al balón en el aire, a la altura de la cintura · `jugada:palomita` Una portera, volando en horizontal, llega al balón · `jugada:plancha` Un jugador se lanza en horizontal y le da al balón con la cabeza · `jugada:rondo` Desde arriba: seis fichas naranjas en corro se pasan el balón y una azul corre en medio · `jugada:vaselina` Una portera ha salido y el balón pasa por encima de ella hacia la portería · `jugada:pasillo` Dos filas de personas aplauden mientras pasa una jugadora por el medio · `jugada:abrazo` Tres jugadoras se abrazan con los brazos en alto y hay un balón en la red

## horario

Una tabla: `horario:<tipo>:fila=casilla+casilla,fila=casilla+casilla` (de 2 a 6 filas y de 1 a 5 casillas). Tipos: cole, bus, tren, cine, piscina, barco, museo, carrera, tele, excursion. Una casilla es una hora (`9:05`), un número (`12.4` sale «12,4»), una palabra, `_` (una interrogación) o `-` (vacía). Con `+cab` detrás del tipo, la primera fila es la cabecera: `horario:cole+cab:hora=lunes+martes,9:00=mates+lengua`. Con `_` en la esquina de la cabecera, se queda en blanco. Para que se lea en un móvil: pocas filas y palabras cortas (si se pasa de ancho, da error). `_` dentro de una palabra es un espacio; las tildes corrientes se ponen solas y, si falta alguna, se escribe con «/» detrás de la letra: `camio/n` (camión), `pin/a` (piña).

11 en la lista:

`horario:bus:plaza=9:05+9:35+10:05,mercado=9:12+9:42+10:12,playa=9:25+9:55+10:25` Horario del autobús · `horario:cole+cab:hora=lunes+martes+jueves,9:00=mates+lengua+ingles,9:45=lengua+mates+musica,10:30=recreo+recreo+recreo` Horario del cole · `horario:cine:el_dragon=16:15+18:40,la_isla=17:00+19:20,robots=16:30+_` Sesiones de cine · `horario:cine+cab:pelicula=empieza+acaba,el_dragon=16:15+17:55,la_isla=17:00+18:35` Sesiones de cine · `horario:tren+cab:_=sale+llega,tren_a=8:10+9:45,tren_b=8:40+10:00` Horario del tren · `horario:carrera:leo=12.4,ines=11.95,omar=12.05` Tiempos de la carrera · `horario:piscina+cab:_=abre+cierra,manana=10:00+13:30,tarde=16:00+20:30` Horario de la piscina · `horario:excursion:9:15=salida,10:30=granja,13:00=comida,16:45=vuelta` Plan de la excursión · `horario:barco:ida=9:00+12:30,vuelta=11:15+_` Horario del barco · `horario:tele:17:30=dibujos,18:15=concurso,19:00=noticias` Programas de la tele · `horario:museo+cab:dia=abre+cierra,martes=9:30+14:00,sabado=10:00+20:00` Horario del museo

## hoja-dia

`hoja-dia:12:junio` u `hoja-dia:12:junio:viernes`: la hoja de un día de un calendario de pared. `_` en el número o en el día de la semana pone una interrogación.

4 en la lista:

`hoja-dia:12:junio` Hoja de calendario de un día · `hoja-dia:31:diciembre:jueves` Hoja de calendario de un día · `hoja-dia:1:marzo:_` Hoja de calendario de un día · `hoja-dia:_:octubre:lunes` Hoja de calendario de un día

## hoja-mes

`hoja-mes:MES:DIAS:EMPIEZA[:MARCAS]`: el mes entero con su nombre (o `_`), de 28 a 31 días, empezando en l, m, x, j, v, s o d. Marcas con `+`: días (`12+15`), un tramo pintado (`8-14`) y días tapados con interrogación (`x20`). Pesa la cuarta parte que `calendario:`.

5 en la lista:

`hoja-mes:junio:30:l` Hoja de calendario de un mes · `hoja-mes:febrero:28:x:14` Hoja de calendario de un mes · `hoja-mes:mayo:31:v:4-10` Hoja de calendario de un mes · `hoja-mes:octubre:31:j:9+23` Hoja de calendario de un mes · `hoja-mes:_:30:d:x18` Hoja de calendario de un mes

## tanque

Flotar o hundirse en agua del grifo. `tanque:corcho+piedra+llave`: de 1 a 4 cosas encima del agua, a punto de soltarse (A, B, C, D). Flotan: `corcho`, `palo`, `tronco`, `lapiz`, `tapon`, `pluma`, `hoja`, `pelota`, `globo`, `vela`, `hielo`, `manzana`, `naranja` (con piel), `barco-plastilina`, `barco`. Se hunden: `clavo`, `clip`, `tuerca`, `tornillo`, `llave`, `moneda`, `cuchara`, `anillo`, `cobre`, `canica`, `piedra`, `ladrillo`, `naranja-pelada`, `uva`, `patata`, `huevo`, `bola-plastilina`. Con `:resuelto`, ya dentro. `tanque:bloques:20+60+100`: bloques del mismo tamaño y qué parte (%) queda bajo el agua (100 = se hunde): el que más se mete es el que más pesa. `tanque:huevo-sal:dulce+mucha`: un huevo en vasos con sal `dulce` (nada), `poca` o `mucha`. La respuesta de cualquiera: `node tools/images/respuesta.mjs tanque:…`.

14 en la lista:

`tanque:corcho` un tapón de corcho encima de un tanque de agua · `tanque:piedra` una piedra encima de un tanque de agua · `tanque:corcho+llave` un tapón de corcho y una llave de metal encima de un tanque de agua · `tanque:tronco+moneda` un tronco muy grande y una moneda encima de un tanque de agua · `tanque:manzana+uva+vela` una manzana, una uva y una vela encima de un tanque de agua · `tanque:naranja+naranja-pelada` una naranja con piel y una naranja pelada encima de un tanque de agua · `tanque:bola-plastilina+barco-plastilina` una bola de plastilina y un barquito de plastilina encima de un tanque de agua · `tanque:pelota+ladrillo+hoja+canica` una pelota llena de aire, un ladrillo, una hoja de árbol y una canica de cristal encima de un tanque de agua · `tanque:corcho+piedra+manzana:resuelto` un tapón de corcho, una piedra y una manzana en un tanque de agua · `tanque:bola-plastilina+barco-plastilina:resuelto` una bola de plastilina y un barquito de plastilina en un tanque de agua · `tanque:bloques:20+50+80` 3 bloques del mismo tamaño en el agua, unos más metidos que otros · `tanque:bloques:40+100+15` 3 bloques del mismo tamaño en el agua, unos más metidos que otros · `tanque:huevo-sal:dulce+mucha` Un huevo en cada vaso: agua del grifo, agua con mucha sal · `tanque:huevo-sal:dulce+mucha:resuelto` Un huevo en cada vaso: agua del grifo, agua con mucha sal

## barcos

`barcos:1+4+2`: de 1 a 3 barcos iguales A, B, C con 0 a 6 cajas; cuantas más llevan, más se hunden. Con `:tapados`, la carga va debajo de una lona y hay que deducirla por lo hundido que está el barco. La respuesta de cualquiera: `node tools/images/respuesta.mjs barcos:…`.

4 en la lista:

`barcos:0+3` 2 barcos iguales con 0 y 3 cajas · `barcos:1+4+2` 3 barcos iguales con 1, 4 y 2 cajas · `barcos:5+0+3:tapados` 3 barcos iguales con la carga tapada por una lona · `barcos:2+6:tapados` 2 barcos iguales con la carga tapada por una lona

## capas

`capas:agua+aceite+miel`: de 2 a 4 líquidos (`miel`, `agua-salada`, `agua`, `aceite`; las dos aguas no van juntas) en sus vasos y un tubo vacío con «?». `:resuelto`: el tubo con las capas ya puestas. `:letras`: el tubo con las capas en colores que no dicen nada y letras de arriba abajo. La respuesta de cualquiera: `node tools/images/respuesta.mjs capas:…`.

5 en la lista:

`capas:agua+aceite` Vasos con agua y aceite y un tubo vacío · `capas:agua+aceite+miel` Vasos con agua, aceite y miel y un tubo vacío · `capas:agua+aceite:resuelto` Un tubo con 2 líquidos en capas · `capas:agua+aceite+miel:resuelto` Un tubo con 3 líquidos en capas · `capas:agua+aceite+miel:letras` Un tubo con 3 líquidos en capas, con letras

## nivel

`nivel:probeta:30:50:10/2`: recipiente (`probeta`, `vaso`, `jarra` o `jeringa`), lo que marca, lo que cabe y la escala: un número cada 10 y 2 espacios entre número y número (aquí, una raya cada 5). Todo en mililitros. Para comparar, `nivel:probeta:20+35:50:10/2` (hasta 3, con letras). Con `:piedra=45` se dibuja antes y después de meter una piedra, y cuánto sube el agua es lo que ocupa. La respuesta de cualquiera: `node tools/images/respuesta.mjs nivel:…`.

9 en la lista:

`nivel:probeta:30:50:10` Probeta de 50 mililitros con agua · `nivel:probeta:35:50:10/2` Probeta de 50 mililitros con agua · `nivel:probeta:64:100:20/5` Probeta de 100 mililitros con agua · `nivel:vaso:300:500:100` Vaso medidor de 500 mililitros con agua · `nivel:vaso:150:400:100/2` Vaso medidor de 400 mililitros con agua · `nivel:jarra:700:1000:200/2` Jarra medidora de 1000 mililitros con agua · `nivel:jeringa:6:10:2/2` Jeringa de 10 mililitros con agua · `nivel:probeta:20+35+45:50:10/2` Probeta de 50 mililitros con agua (3 iguales, con distinto nivel) · `nivel:probeta:40:100:20/2:piedra=70` Probeta de 100 mililitros con agua, antes y después de meter una piedra

## vasos

`vasos:ancho=200+estrecho=200`: de 2 a 4 vasos A, B, C, D (`ancho`, `normal`, `estrecho`) con esos mililitros; el agua sube de verdad según el ancho del vaso. Los mililitros no se escriben. La respuesta de cualquiera: `node tools/images/respuesta.mjs vasos:…`.

5 en la lista:

`vasos:ancho=200+estrecho=200` 2 vasos con agua: uno ancho, uno alto y estrecho · `vasos:normal=200+normal=100+normal=300` 3 vasos con agua: uno normal, uno normal, uno normal · `vasos:ancho=400+estrecho=80` 2 vasos con agua: uno ancho, uno alto y estrecho · `vasos:normal=200+estrecho=100` 2 vasos con agua: uno normal, uno alto y estrecho · `vasos:ancho=300+normal=300` 2 vasos con agua: uno ancho, uno normal

## agujeros

`agujeros:3`: una botella llena con 2 o 3 agujeros A, B, C a distinta altura, tapados con un tapón. ¿Por cuál saldrá el agua con más fuerza? `:resuelto`: los chorros de verdad (la botella está en alto). La respuesta de cualquiera: `node tools/images/respuesta.mjs agujeros:…`.

3 en la lista:

`agujeros:2` Botella llena de agua con 2 agujeros a distinta altura, tapados · `agujeros:3` Botella llena de agua con 3 agujeros a distinta altura, tapados · `agujeros:3:resuelto` Botella llena de agua con 3 agujeros a distinta altura

## jeringas

`jeringas:aire+agua`: jeringas sin aguja, con la punta tapada con un dedo, llenas de `aire` o de `agua` (1 a 3). ¿Se podrá apretar? `:resuelto`: después de apretar. La respuesta de cualquiera: `node tools/images/respuesta.mjs jeringas:…`.

4 en la lista:

`jeringas:aire` Jeringa con la punta tapada, llena de aire · `jeringas:agua` Jeringa con la punta tapada, llena de agua · `jeringas:aire+agua` Jeringas con la punta tapada, llenas de aire y agua · `jeringas:aire+agua:resuelto` Jeringas con la punta tapada, llenas de aire y agua

## campana

`campana:recto` o `campana:inclinado` (o los dos, con letras: `campana:recto+inclinado`): un vaso boca abajo, con un papel pegado al fondo, que se mete en el agua. ¿Se moja el papel? `:resuelto`: ya dentro. La respuesta de cualquiera: `node tools/images/respuesta.mjs campana:…`.

4 en la lista:

`campana:recto` Vaso boca abajo con un papel pegado al fondo, bien recto, encima del agua · `campana:inclinado` Vaso boca abajo con un papel pegado al fondo, inclinado, encima del agua · `campana:recto+inclinado` Vaso boca abajo con un papel pegado al fondo, bien recto / inclinado, encima del agua · `campana:recto+inclinado:resuelto` Vaso boca abajo con un papel pegado al fondo, bien recto / inclinado, dentro del agua

## comunicantes

`comunicantes:4:2+4+6`: dos vasos unidos por abajo. En el ancho, el agua llega a la raya 4 (de 2 a 7); el fino está tapado y tiene 2 o 3 rayas A, B, C a esas alturas (una tiene que ser la misma). `:resuelto` lo destapa. La respuesta de cualquiera: `node tools/images/respuesta.mjs comunicantes:…`.

4 en la lista:

`comunicantes:4:2+4+6` Dos vasos unidos por abajo, uno ancho con agua y otro fino tapado, con 3 rayas con letras · `comunicantes:6:3+6` Dos vasos unidos por abajo, uno ancho con agua y otro fino tapado, con 2 rayas con letras · `comunicantes:3:5+1+3` Dos vasos unidos por abajo, uno ancho con agua y otro fino tapado, con 3 rayas con letras · `comunicantes:4:2+4+6:resuelto` Dos vasos unidos por abajo, uno ancho con agua y otro fino también con agua, con 3 rayas con letras

## mezcla

`mezcla:sal+arena+aceite`: de 1 a 4 vasos de agua (A, B, C, D) y lo que se va a echar en cada uno, en una cuchara. Dos o tres cosas en el mismo vaso, con punto: `mezcla:arena.sal`. Sustancias: `sal`, `azucar` y `colorante` se disuelven; `arena`, `piedras`, `garbanzos`, `lentejas`, `limaduras` y `clips` van al fondo; `aceite` y `corcho` quedan arriba. `:resuelto`: después de remover y esperar (sirve para deducir qué se echó). La respuesta de cualquiera: `node tools/images/respuesta.mjs mezcla:…`.

10 en la lista:

`mezcla:sal` Vaso de agua y, en la cuchara, sal · `mezcla:arena` Vaso de agua y, en la cuchara, arena · `mezcla:aceite` Vaso de agua y, en la cuchara, aceite · `mezcla:sal+arena` Vasos de agua y, en la cuchara, sal / arena · `mezcla:azucar+piedras+aceite` Vasos de agua y, en la cuchara, azúcar / piedrecitas / aceite · `mezcla:arena.sal` Vaso de agua y, en la cuchara, arena y sal · `mezcla:sal+arena+aceite:resuelto` 3 vasos de agua después de echar algo, remover y esperar · `mezcla:corcho+colorante+azucar:resuelto` 3 vasos de agua después de echar algo, remover y esperar · `mezcla:arena.aceite:resuelto` Un vaso de agua después de echar algo, remover y esperar · `mezcla:arena.corcho+sal+piedras.aceite:resuelto` 3 vasos de agua después de echar algo, remover y esperar

## separar

`separar:método:cosa.cosa`: un montaje para separar una mezcla, con «?» en el resultado. Métodos: `colador` (deja pasar lo pequeño y los líquidos), `filtro` (embudo con papel: solo pasan el agua y lo disuelto), `iman` (en seco), `evaporar` (al sol). Cosas: `agua`, `sal`, `azucar`, `colorante`, `arena`, `piedras`, `garbanzos`, `lentejas`, `corcho`, `limaduras`, `clips`. `:resuelto`: qué queda y qué pasa. La respuesta de cualquiera: `node tools/images/respuesta.mjs separar:…`.

12 en la lista:

`separar:colador:garbanzos.arena` Una mezcla de garbanzos y arena y un colador · `separar:colador:agua.lentejas` Una mezcla de agua y lentejas y un colador · `separar:filtro:agua.arena` Una mezcla de agua y arena y un embudo con papel de filtro · `separar:filtro:agua.arena.sal` Una mezcla de agua, arena y sal y un embudo con papel de filtro · `separar:filtro:agua.sal` Una mezcla de agua y sal y un embudo con papel de filtro · `separar:iman:arena.limaduras` Una mezcla de arena y limaduras de hierro y un imán · `separar:iman:lentejas.clips` Una mezcla de lentejas y clips y un imán · `separar:evaporar:agua.sal` Una mezcla de agua y sal y dejarlo al sol hasta que se vaya el agua · `separar:colador:garbanzos.arena:resuelto` Una mezcla de garbanzos y arena y un colador · `separar:filtro:agua.arena:resuelto` Una mezcla de agua y arena y un embudo con papel de filtro · `separar:iman:arena.limaduras:resuelto` Una mezcla de arena y limaduras de hierro y un imán · `separar:evaporar:agua.sal:resuelto` Una mezcla de agua y sal y dejarlo al sol hasta que se vaya el agua

## cromatografia

`cromatografia:azul+rosa,azul,amarillo+azul`: de 1 a 4 tiras de papel A, B, C, D mojadas por abajo; el agua ha subido y ha separado los colores que llevaba la tinta de cada rotulador. Colores: `amarillo`, `rosa`, `azul`, `naranja` (cada uno sube siempre hasta la misma altura). La respuesta de cualquiera: `node tools/images/respuesta.mjs cromatografia:…`.

4 en la lista:

`cromatografia:azul+rosa` Una tira de papel con manchas de colores a distinta altura · `cromatografia:azul+rosa,amarillo+azul` 2 tiras de papel con manchas de colores a distinta altura · `cromatografia:azul+amarillo,rosa,azul+amarillo` 3 tiras de papel con manchas de colores a distinta altura · `cromatografia:azul+rosa+amarillo,naranja+rosa,azul,rosa+amarillo` 4 tiras de papel con manchas de colores a distinta altura

## particulas

`particulas:solido+liquido+gas`: de 1 a 3 cajas A, B, C con el mismo número de bolitas en cada estado. `particulas:jeringa` (el aire de una jeringa tapada, antes y después de apretar), `particulas:globo` (un globo frío y el mismo globo caliente) y `particulas:azucar` (un terrón en agua, al echarlo y después de un rato). Nunca cambia cuántas hay ni su tamaño. La respuesta de cualquiera: `node tools/images/respuesta.mjs particulas:…`.

7 en la lista:

`particulas:solido` Una caja con bolitas que son partículas · `particulas:gas` Una caja con bolitas que son partículas · `particulas:liquido+solido` 2 cajas con bolitas que son partículas · `particulas:gas+solido+liquido` 3 cajas con bolitas que son partículas · `particulas:jeringa` Bolitas de aire en una jeringa tapada, antes y después de apretar · `particulas:globo` Un globo frío y el mismo globo caliente, con sus bolitas de aire · `particulas:azucar` Un terrón de azúcar en agua, al echarlo y después de un rato, visto por partículas

## hielos

`hielos:plato+guante+sol`: 2 o 3 cubitos de hielo iguales A, B, C en sitios distintos: `sol`, `plato` (a la sombra), `guante` (a la sombra, dentro de un guante de lana), `congelador`. ¿Cuál se derrite antes? `:resuelto`: pasado un rato. La respuesta de cualquiera: `node tools/images/respuesta.mjs hielos:…`.

5 en la lista:

`hielos:plato+guante` Cubitos de hielo iguales: a la sombra, en un plato; a la sombra, dentro de un guante de lana · `hielos:sol+plato` Cubitos de hielo iguales: al sol; a la sombra, en un plato · `hielos:plato+sol+guante` Cubitos de hielo iguales: a la sombra, en un plato; al sol; a la sombra, dentro de un guante de lana · `hielos:sol+congelador+plato` Cubitos de hielo iguales: al sol; en el congelador; a la sombra, en un plato · `hielos:plato+guante:resuelto` Cubitos de hielo iguales: a la sombra, en un plato; a la sombra, dentro de un guante de lana

## evapora

`evapora:plato+vaso+botella`: la misma cantidad de agua en 2 o 3 recipientes A, B, C (`plato`, `vaso`, `botella`), al `sol` si no se dice nada o a la `sombra`: `evapora:plato-sol+plato-sombra`. ¿Cuál se seca antes? Sirve para el experimento justo. La respuesta de cualquiera: `node tools/images/respuesta.mjs evapora:…`.

5 en la lista:

`evapora:plato+vaso` La misma agua en un plato al sol / un vaso al sol · `evapora:plato+vaso+botella` La misma agua en un plato al sol / un vaso al sol / una botella al sol · `evapora:plato-sol+plato-sombra` La misma agua en un plato al sol / un plato a la sombra · `evapora:plato-sombra+vaso-sol` La misma agua en un plato a la sombra / un vaso al sol · `evapora:plato-sol+plato-sombra+vaso-sol` La misma agua en un plato al sol / un plato a la sombra / un vaso al sol

## globo-botella

`globo-botella:caliente`: una botella con un globo en la boca (de 1 a 3, con letras si son varias): `caliente` (metida en agua caliente), `fria` (en agua con hielo), `bicarbonato` (con vinagre y el bicarbonato dentro del globo), `agua-bicarbonato` (con agua en vez de vinagre). El globo sale sin hinchar; `:resuelto` enseña cómo acaba. La respuesta de cualquiera: `node tools/images/respuesta.mjs globo-botella:…`.

7 en la lista:

`globo-botella:caliente` botella en agua caliente, con un globo en la boca · `globo-botella:fria` botella en agua con hielo, con un globo en la boca · `globo-botella:bicarbonato` vinagre y bicarbonato, con un globo en la boca · `globo-botella:caliente+fria` botella en agua caliente, con un globo en la boca / botella en agua con hielo, con un globo en la boca · `globo-botella:bicarbonato+agua-bicarbonato` vinagre y bicarbonato, con un globo en la boca / agua y bicarbonato, con un globo en la boca · `globo-botella:caliente+fria:resuelto` botella en agua caliente, con un globo en la boca / botella en agua con hielo, con un globo en la boca · `globo-botella:bicarbonato+agua-bicarbonato:resuelto` vinagre y bicarbonato, con un globo en la boca / agua y bicarbonato, con un globo en la boca

## velas

`velas:pequeno+grande`: 2 o 3 velas iguales A, B, C tapadas a la vez con frascos de distinto tamaño (`pequeno`, `mediano`, `grande`) o `sin-frasco`. ¿Cuál se apaga antes? En la pregunta, que lo haga una persona adulta. La respuesta de cualquiera: `node tools/images/respuesta.mjs velas:…`.

4 en la lista:

`velas:pequeno+grande` Velas iguales encendidas: una bajo un frasco pequeño, una bajo un frasco grande · `velas:grande+pequeno+mediano` Velas iguales encendidas: una bajo un frasco grande, una bajo un frasco pequeño, una bajo un frasco mediano · `velas:mediano+sin-frasco` Velas iguales encendidas: una bajo un frasco mediano, una sin tapar · `velas:sin-frasco+pequeno+grande` Velas iguales encendidas: una sin tapar, una bajo un frasco pequeño, una bajo un frasco grande

## electrico

Circuitos con su pila. **En serie**: `electrico:pieza+pieza…` (1 a 4, en el orden del cable, de izquierda a derecha). **En paralelo**: `electrico:paralelo:rama,rama[,rama][:principal]`, con 1 o 2 piezas por rama y una más en la parte común (dos interruptores en paralelo: `electrico:paralelo:abierto,cerrado:bombilla`). Piezas: `bombilla`, `motor`, `timbre`, `fundida` (bombilla rota), `abierto` y `cerrado` (interruptor), `corte` (cable cortado), `hueco` (con «?»), `pila` y `pila-al-reves` (una segunda pila) o una cosa que cierra el circuito: `clavo`, `clip`, `tuerca`, `tornillo`, `llave`, `moneda`, `cuchara`, `anillo`, `aluminio`, `cobre`, `palo`, `corcho`, `goma`, `regla`, `boton`, `tapon`, `canica`, `vaso`, `piedra`, `pluma`, `papel`, `cuerda`, `lana`. Con varias bombillas llevan A, B, C (de arriba abajo y de izquierda a derecha) y con varios interruptores, 1, 2, 3. Las bombillas salen sin decir si lucen; con `:luz` al final se ven encendidas, flojas o apagadas de verdad. La respuesta de cualquiera: `node tools/images/respuesta.mjs electrico:…`.

19 en la lista:

`electrico:bombilla+cerrado` Circuito con una pila y bombilla, interruptor cerrado · `electrico:bombilla+abierto` Circuito con una pila y bombilla, interruptor abierto · `electrico:abierto+bombilla+bombilla` Circuito con una pila y interruptor abierto, bombilla, bombilla · `electrico:bombilla+corte` Circuito con una pila y bombilla, cable cortado · `electrico:bombilla+hueco` Circuito con una pila y bombilla, hueco con «?» · `electrico:bombilla+clavo` Circuito con una pila y bombilla, un clavo de hierro · `electrico:bombilla+goma` Circuito con una pila y bombilla, una goma de borrar · `electrico:motor+cerrado` Circuito con una pila y motor con hélice, interruptor cerrado · `electrico:timbre+abierto` Circuito con una pila y timbre, interruptor abierto · `electrico:bombilla+pila` Circuito con una pila y bombilla, otra pila, puesta igual · `electrico:bombilla+pila-al-reves` Circuito con una pila y bombilla, otra pila, puesta al revés · `electrico:bombilla+bombilla:luz` Circuito con una pila y bombilla, bombilla · `electrico:bombilla+fundida` Circuito con una pila y bombilla, bombilla fundida · `electrico:paralelo:bombilla,bombilla` Circuito con una pila y 2 ramas: bombilla / bombilla · `electrico:paralelo:bombilla,bombilla+abierto` Circuito con una pila y 2 ramas: bombilla / bombilla y interruptor abierto · `electrico:paralelo:bombilla+abierto,bombilla+cerrado:cerrado` Circuito con una pila y 2 ramas: bombilla y interruptor abierto / bombilla y interruptor cerrado; en la parte común, interruptor cerrado · `electrico:paralelo:bombilla,fundida,bombilla` Circuito con una pila y 3 ramas: bombilla / bombilla fundida / bombilla · `electrico:paralelo:abierto,cerrado:bombilla` Circuito con una pila y 2 ramas: interruptor abierto / interruptor cerrado; en la parte común, bombilla · `electrico:paralelo:bombilla,bombilla+bombilla:luz` Circuito con una pila y 2 ramas: bombilla / bombilla y bombilla

## imanes

Imanes, con el norte (N) rojo y el sur (S) azul. **Fila**: `imanes:ns-sn` (2 a 4 imanes de izquierda a derecha; en cada hueco, «?»). Un imán tapado se escribe `xx` y entonces hay que decir qué pasa en cada hueco: `imanes:ns-xx:atraen`, `imanes:ns-xx-xx:atraen+repelen`; el dibujo lo enseña con flechas y se pregunta por los polos. **Anillos** en un palo, de arriba abajo: `imanes:anillos:ns+sn` (la primera letra es la cara de arriba); con tapados, `imanes:anillos:ns+xx:flota` o `:pega`. **Cosas** debajo de un imán: `imanes:cerca:clavo+corcho+clip` (1 a 5; no valen `llave`, `moneda` ni `cuchara`, que según el metal se pegan o no). **Clips** colgados: `imanes:clips:3+5+2`. **Zonas** de un imán: `imanes:zonas` (A y C en las puntas, B en medio). **Brújula** junto a un polo: `imanes:brujula:n` o `:s` (aguja tapada); `imanes:brujula:xx:n` (imán tapado y la punta roja mirándolo). Con `:resuelto`, el resultado. La respuesta de cualquiera: `node tools/images/respuesta.mjs imanes:…`.

18 en la lista:

`imanes:ns-sn` 2 imanes en fila: N-S, S-N · `imanes:ns-ns` 2 imanes en fila: N-S, N-S · `imanes:sn-ns:resuelto` 2 imanes en fila: S-N, N-S · `imanes:ns-xx:atraen` 2 imanes en fila: N-S, tapado · `imanes:ns-sn-sn` 3 imanes en fila: N-S, S-N, S-N · `imanes:ns-xx-xx:atraen+repelen` 3 imanes en fila: N-S, tapado, tapado · `imanes:anillos:ns+sn` 2 imanes de anillo en un palo · `imanes:anillos:ns+ns` 2 imanes de anillo en un palo · `imanes:anillos:ns+xx+xx:flota+pega` 3 imanes de anillo en un palo · `imanes:cerca:clavo` Un imán y un clavo de hierro · `imanes:cerca:clavo+corcho+clip` Un imán y un clavo de hierro, un tapón de corcho y un clip de acero · `imanes:cerca:anillo+tuerca+canica+tornillo` Un imán y un anillo de oro, una tuerca de hierro, una canica de cristal y un tornillo de hierro · `imanes:cerca:clavo+corcho+clip:resuelto` Un imán y un clavo de hierro, un tapón de corcho y un clip de acero · `imanes:clips:3+5+2` Imanes con 3, 5 y 2 clips colgados · `imanes:zonas` Imán de barra con tres zonas señaladas · `imanes:zonas:resuelto` Imán de barra con tres zonas señaladas · `imanes:brujula:n` Una brújula junto a el polo norte de un imán · `imanes:brujula:xx:n` Una brújula junto a un imán tapado

## electroiman

`electroiman:10x1+20x1+20x2`: clavos con un cable enrollado, de 1 a 3 montajes A, B, C. Cada uno es vueltas×pilas: de 5 a 40 vueltas y de 0 a 2 pilas (0 = cable suelto, sin pila). Con `:resuelto` se ven los clips que levanta cada uno. La respuesta de cualquiera: `node tools/images/respuesta.mjs electroiman:…`.

6 en la lista:

`electroiman:10x1` Electroimán hecho con un clavo: 10 vueltas de cable y 1 pila · `electroiman:10x1+20x1` Electroimanes hechos con un clavo: 10 vueltas de cable y 1 pila / 20 vueltas de cable y 1 pila · `electroiman:20x1+20x2` Electroimanes hechos con un clavo: 20 vueltas de cable y 1 pila / 20 vueltas de cable y 2 pilas · `electroiman:20x0+20x1` Electroimanes hechos con un clavo: 20 vueltas de cable y sin pila / 20 vueltas de cable y 1 pila · `electroiman:10x1+20x1+30x1` Electroimanes hechos con un clavo: 10 vueltas de cable y 1 pila / 20 vueltas de cable y 1 pila / 30 vueltas de cable y 1 pila · `electroiman:10x1+20x1+20x2:resuelto` Electroimanes hechos con un clavo: 10 vueltas de cable y 1 pila / 20 vueltas de cable y 1 pila / 20 vueltas de cable y 2 pilas

## engranes

`engranes:16-10-12:h`: de 2 a 5 ruedas dentadas en fila, con los dientes de cada una (8 a 30) y hacia dónde gira la primera: `h` como las agujas del reloj, `a` al revés. La primera lleva la flecha y la última, «?»; con tres o más, letras A, B, C… Detrás: `:dientes` escribe cuántos dientes tiene cada una, `:cerrado` pone 3, 4 o 5 ruedas de 12 dientes en corro (con un número impar no se pueden mover) y `:resuelto` pone la flecha de todas. La respuesta de cualquiera: `node tools/images/respuesta.mjs engranes:…`.

11 en la lista:

`engranes:12-12:h` 2 ruedas dentadas en fila; la primera gira como las agujas del reloj · `engranes:18-10:a` 2 ruedas dentadas en fila; la primera gira al revés que el reloj · `engranes:12-12-12:h` 3 ruedas dentadas en fila; la primera gira como las agujas del reloj · `engranes:10-20-10:a` 3 ruedas dentadas en fila; la primera gira al revés que el reloj · `engranes:12-9-12-9:h` 4 ruedas dentadas en fila; la primera gira como las agujas del reloj · `engranes:10-10-10-10-10:h` 5 ruedas dentadas en fila; la primera gira como las agujas del reloj · `engranes:20-10:h:dientes` 2 ruedas dentadas en fila de 20 y 10 dientes; la primera gira como las agujas del reloj · `engranes:24-12-8:h:dientes` 3 ruedas dentadas en fila de 24, 12 y 8 dientes; la primera gira como las agujas del reloj · `engranes:12-12-12:h:cerrado` 3 ruedas dentadas en corro, cada una tocando a sus dos vecinas; la primera gira como las agujas del reloj · `engranes:12-12-12-12:h:cerrado` 4 ruedas dentadas en corro, cada una tocando a sus dos vecinas; la primera gira como las agujas del reloj · `engranes:12-16-12:h:resuelto` 3 ruedas dentadas en fila; la primera gira como las agujas del reloj

## correa

`correa:50-30:h`: dos ruedas unidas por una correa (como la cadena de una bici), con el tamaño de cada una (20 a 60) y hacia dónde gira la A: `h` como el reloj, `a` al revés. `:cruzada` cruza la correa en forma de 8. La B lleva «?»; `:resuelto` pone su flecha. La respuesta de cualquiera: `node tools/images/respuesta.mjs correa:…`.

6 en la lista:

`correa:40-40:h` Dos ruedas, iguales, unidas por una correa; la A gira como las agujas del reloj · `correa:55-30:h` Dos ruedas, la A más grande que la B, unidas por una correa; la A gira como las agujas del reloj · `correa:30-55:a` Dos ruedas, la A más pequeña que la B, unidas por una correa; la A gira al revés que el reloj · `correa:40-40:h:cruzada` Dos ruedas, iguales, unidas por una correa cruzada; la A gira como las agujas del reloj · `correa:50-30:a:cruzada` Dos ruedas, la A más grande que la B, unidas por una correa cruzada; la A gira al revés que el reloj · `correa:50-30:h:resuelto` Dos ruedas, la A más grande que la B, unidas por una correa; la A gira como las agujas del reloj

## poleas

`poleas:1:12`, `poleas:1+2+4:12`: de 1 a 3 montajes A, B, C que suben la misma carga (kilos detrás). El número es cuántos tramos de cuerda sostienen la carga: 1 = una polea fija, 2 = una fija y una móvil, 3 y 4 = más poleas. Se tira con una fuerza de la carga entre los tramos. Tres juntos se ven pequeños: mejor uno o dos. `:resuelto` escribe la fuerza. La respuesta de cualquiera: `node tools/images/respuesta.mjs poleas:…`.

8 en la lista:

`poleas:1:12` Montaje de poleas para subir 12 kilos: una polea sujeta al techo · `poleas:2:12` Montaje de poleas para subir 12 kilos: 2 poleas, unas arriba y otras que suben con la carga · `poleas:3:30` Montaje de poleas para subir 30 kilos: 3 poleas, unas arriba y otras que suben con la carga · `poleas:4:20` Montaje de poleas para subir 20 kilos: 4 poleas, unas arriba y otras que suben con la carga · `poleas:1+2:10` Montajes de poleas para subir 10 kilos: una polea sujeta al techo / 2 poleas, unas arriba y otras que suben con la carga · `poleas:1+2+4:12` Montajes de poleas para subir 12 kilos: una polea sujeta al techo / 2 poleas, unas arriba y otras que suben con la carga / 4 poleas, unas arriba y otras que suben con la carga · `poleas:2+4:40` Montajes de poleas para subir 40 kilos: 2 poleas, unas arriba y otras que suben con la carga / 4 poleas, unas arriba y otras que suben con la carga · `poleas:1+2+4:12:resuelto` Montajes de poleas para subir 12 kilos: una polea sujeta al techo / 2 poleas, unas arriba y otras que suben con la carga / 4 poleas, unas arriba y otras que suben con la carga

## balancin

`balancin:2x3:3x2`: un balancín con peso×distancia al centro a cada lado (distancia de 1 a 5). Un peso de 1 a 4 se dibuja con ese número de cubos iguales; de 5 en adelante, como una pesa con sus kilos. Varios en un lado: `balancin:2x3+1x1:3x3`. Está sujeto con dos tacos, sin decir qué lado baja; con `:resuelto`, inclinado de verdad. La respuesta de cualquiera: `node tools/images/respuesta.mjs balancin:…`.

10 en la lista:

`balancin:1x3:1x3` Balancín: a la izquierda, 1 cubo en la marca 3; a la derecha, 1 cubo en la marca 3 · `balancin:2x2:1x2` Balancín: a la izquierda, 2 cubos en la marca 2; a la derecha, 1 cubo en la marca 2 · `balancin:1x4:1x2` Balancín: a la izquierda, 1 cubo en la marca 4; a la derecha, 1 cubo en la marca 2 · `balancin:2x2:1x4` Balancín: a la izquierda, 2 cubos en la marca 2; a la derecha, 1 cubo en la marca 4 · `balancin:2x3:3x2` Balancín: a la izquierda, 2 cubos en la marca 3; a la derecha, 3 cubos en la marca 2 · `balancin:3x1:1x3` Balancín: a la izquierda, 3 cubos en la marca 1; a la derecha, 1 cubo en la marca 3 · `balancin:2x3+1x1:3x3` Balancín: a la izquierda, 2 cubos en la marca 3 y 1 cubo en la marca 1; a la derecha, 3 cubos en la marca 3 · `balancin:10x2:5x4` Balancín: a la izquierda, una pesa de 10 kilos en la marca 2; a la derecha, una pesa de 5 kilos en la marca 4 · `balancin:20x1:5x3` Balancín: a la izquierda, una pesa de 20 kilos en la marca 1; a la derecha, una pesa de 5 kilos en la marca 3 · `balancin:2x2:1x2:resuelto` Balancín: a la izquierda, 2 cubos en la marca 2; a la derecha, 1 cubo en la marca 2

## palanca

`palanca:2:4+5+6`: una barra con una piedra en la punta (marca 0), el apoyo en la marca 2 y manos A, B, C empujando en esas marcas (hasta la 6). `palanca:apoyos:1+3+5`: se empuja en la punta y las letras son sitios donde poner el apoyo. Cuanto más lejos del apoyo se empuja, y más cerca de la piedra está el apoyo, menos cuesta. La respuesta de cualquiera: `node tools/images/respuesta.mjs palanca:…`.

6 en la lista:

`palanca:1:6` Una barra con una piedra en la punta, un apoyo debajo y una mano que empuja en la otra punta · `palanca:2:4+6` Una barra con una piedra en la punta, un apoyo debajo y 2 sitios donde empujar · `palanca:1:2+4+6` Una barra con una piedra en la punta, un apoyo debajo y 3 sitios donde empujar · `palanca:3:4+5+6` Una barra con una piedra en la punta, un apoyo debajo y 3 sitios donde empujar · `palanca:apoyos:1+3+5` Una barra con una piedra en una punta, una mano que empuja en la otra y 3 sitios donde poner el apoyo · `palanca:apoyos:2+4` Una barra con una piedra en una punta, una mano que empuja en la otra y 2 sitios donde poner el apoyo

## rampa

`rampa:alta-hielo,alta-arena`: de 1 a 3 rampas A, B, C; cada una es altura-suelo o altura-suelo-juguete. Alturas: `baja`, `media`, `alta`. Suelos: `hielo`, `madera`, `carton`, `alfombra`, `hierba`, `arena` (de menos a más roce). Juguetes: `coche` (si no se dice), `camion`, `pelota`. Se usa para predecir cuál llega más lejos y para el **experimento justo** (¿qué dos rampas comparas para saber si importa el suelo?). `:resuelto` enseña dónde para cada una (solo si cambia una cosa y la diferencia es clara) y `:resuelto:tapado` esconde los suelos para deducirlos. `rampa:subir:3+6`: la misma altura con rampas más cortas o más largas para subir una caja. La respuesta de cualquiera: `node tools/images/respuesta.mjs rampa:…`.

11 en la lista:

`rampa:media-madera` Una rampa: media con un cochecito y suelo de madera lisa · `rampa:alta-hielo,alta-arena` 2 rampas: alta con un cochecito y suelo de hielo / alta con un cochecito y suelo de arena · `rampa:alta-madera,baja-madera` 2 rampas: alta con un cochecito y suelo de madera lisa / baja con un cochecito y suelo de madera lisa · `rampa:alta-madera,media-madera,baja-madera` 3 rampas: alta con un cochecito y suelo de madera lisa / media con un cochecito y suelo de madera lisa / baja con un cochecito y suelo de madera lisa · `rampa:media-hielo,media-alfombra,media-arena` 3 rampas: media con un cochecito y suelo de hielo / media con un cochecito y suelo de alfombra / media con un cochecito y suelo de arena · `rampa:alta-hielo,baja-hielo,alta-arena` 3 rampas: alta con un cochecito y suelo de hielo / baja con un cochecito y suelo de hielo / alta con un cochecito y suelo de arena · `rampa:alta-madera,baja-arena` 2 rampas: alta con un cochecito y suelo de madera lisa / baja con un cochecito y suelo de arena · `rampa:media-hielo,media-hierba:resuelto` 2 rampas: media con un cochecito y suelo de hielo / media con un cochecito y suelo de hierba · `rampa:media-madera,media-hielo,media-arena:resuelto:tapado` 3 rampas: media con un cochecito y suelo de algo tapado / media con un cochecito y suelo de algo tapado / media con un cochecito y suelo de algo tapado · `rampa:subir:3+6` 2 rampas igual de altas y de distinto largo, con la misma caja · `rampa:subir:2+4+8` 3 rampas igual de altas y de distinto largo, con la misma caja

## equilibrio

`equilibrio:20+20,60`: de 1 a 3 torres A, B, C de bloques iguales; cada número es cuánto asoma ese bloque sobre el de debajo, en % de su ancho (negativo = hacia la izquierda, hasta 90). Se cae si el centro de lo que hay encima queda fuera del bloque que lo sostiene. `:resuelto` marca esa línea. La respuesta de cualquiera: `node tools/images/respuesta.mjs equilibrio:…`.

8 en la lista:

`equilibrio:0+0+0` Una torre de bloques: 4 bloques bien alineados · `equilibrio:30` Una torre de bloques: 2 bloques, algunos asoman · `equilibrio:70` Una torre de bloques: 2 bloques, algunos asoman · `equilibrio:20+20,60` 2 torres de bloques: 3 bloques, algunos asoman / 2 bloques, algunos asoman · `equilibrio:0+30+0,65,30+-30` 3 torres de bloques: 4 bloques, algunos asoman / 2 bloques, algunos asoman / 3 bloques, algunos asoman · `equilibrio:20+20+20,40+40+40` 2 torres de bloques: 4 bloques, algunos asoman / 4 bloques, algunos asoman · `equilibrio:-20+40+-20,45+45` 2 torres de bloques: 4 bloques, algunos asoman / 3 bloques, algunos asoman · `equilibrio:60+-60` Una torre de bloques: 3 bloques, algunos asoman

## cae

`cae:hoja-lisa+hoja-bola`: 2 o 3 cosas A, B, C que se sueltan a la vez desde la misma altura. Hojas de papel iguales: `hoja-lisa`, `hoja-doblada`, `hoja-bola`. Muñecos iguales: `paracaidas-grande`, `paracaidas-pequeno`, `sin-paracaidas`. No se mezclan hojas con muñecos. La respuesta de cualquiera: `node tools/images/respuesta.mjs cae:…`.

6 en la lista:

`cae:hoja-lisa+hoja-bola` Se sueltan a la vez desde la misma altura: una hoja de papel lisa y la misma hoja hecha una bola · `cae:hoja-bola+hoja-lisa+hoja-doblada` Se sueltan a la vez desde la misma altura: la misma hoja hecha una bola, una hoja de papel lisa y la misma hoja doblada · `cae:paracaidas-grande+paracaidas-pequeno` Se sueltan a la vez desde la misma altura: un muñeco con paracaídas grande y el mismo muñeco con paracaídas pequeño · `cae:sin-paracaidas+paracaidas-grande` Se sueltan a la vez desde la misma altura: el mismo muñeco sin paracaídas y un muñeco con paracaídas grande · `cae:paracaidas-pequeno+sin-paracaidas+paracaidas-grande` Se sueltan a la vez desde la misma altura: el mismo muñeco con paracaídas pequeño, el mismo muñeco sin paracaídas y un muñeco con paracaídas grande · `cae:hoja-lisa+hoja-bola:resuelto` Se sueltan a la vez desde la misma altura: una hoja de papel lisa y la misma hoja hecha una bola

## muelle

`muelle:1+2+4`: de 2 a 4 muelles iguales A, B, C, D con esas pesas iguales colgadas (0 a 5), junto a una escala de rayas. `x` = el que hay que adivinar: sale con «?». Cada pesa estira el muelle 2 rayas. La respuesta de cualquiera: `node tools/images/respuesta.mjs muelle:…`.

6 en la lista:

`muelle:0+1+2` Muelles iguales con pesas colgadas: A, 0; B, 1; C, 2 · `muelle:1+2+3` Muelles iguales con pesas colgadas: A, 1; B, 2; C, 3 · `muelle:1+2+x` Muelles iguales con pesas colgadas: A, 1; B, 2; C, ¿cuántas? · `muelle:0+2+x` Muelles iguales con pesas colgadas: A, 0; B, 2; C, ¿cuántas? · `muelle:2+4` Muelles iguales con pesas colgadas: A, 2; B, 4 · `muelle:1+3+5` Muelles iguales con pesas colgadas: A, 1; B, 3; C, 5

## pendulo

`pendulo:3+6+9`: de 1 a 3 péndulos A, B, C con cuerdas de ese largo (2 a 9) y la misma pesa; `pendulo:6x1+6x3`: con el mismo largo y 1, 2 o 3 pesas. Se sueltan desde el mismo lado. ¿Cuál va y viene más deprisa? (El centro de las pesas queda siempre a la misma distancia.) La respuesta de cualquiera: `node tools/images/respuesta.mjs pendulo:…`.

6 en la lista:

`pendulo:6` Un péndulo · `pendulo:3+8` 2 péndulos con cuerdas de distinto largo · `pendulo:3+6+9` 3 péndulos con cuerdas de distinto largo · `pendulo:9+4+6` 3 péndulos con cuerdas de distinto largo · `pendulo:6x1+6x3` 2 péndulos igual de largos, con distintas pesas · `pendulo:7x3+7x1+7x2` 3 péndulos igual de largos, con distintas pesas

## luz

Luz y sombras. `luz:sombra:taza:reves+igual+color`: una linterna, una figura y 2 o 3 sombras A, B, C (`igual` = la buena, `reves` = boca abajo, `color` = con sus colores, u otra figura). Figuras: taza, pez, llave, arbol, gato, cometa, casa, tijeras. `luz:lado:izquierda` (o `derecha`): ¿a qué lado cae la sombra, A o B? `luz:sol:20+45+70`: el mismo palo con el Sol a esa altura en grados; ¿en cuál es más larga? `luz:cerca:1+3+5`: sitios donde poner una pelota entre la linterna (0) y la pared (6). `luz:lamina:cristal+carton+tela`: ¿pasa la luz? Láminas: cristal, plastico-transparente, papel-vegetal, tela, carton, madera, libro. Con `:resuelto` se ve lo que pasa (en `lado`, `sol` y `lamina`). La respuesta de cualquiera: `node tools/images/respuesta.mjs luz:…`.

18 en la lista:

`luz:sombra:taza:reves+igual+color` Una linterna alumbra una taza; debajo hay 3 sombras para elegir · `luz:sombra:gato:igual+pez+reves` Una linterna alumbra un gato; debajo hay 3 sombras para elegir · `luz:sombra:llave:color+igual` Una linterna alumbra una llave; debajo hay 2 sombras para elegir · `luz:sombra:cometa:arbol+reves+igual` Una linterna alumbra una cometa; debajo hay 3 sombras para elegir · `luz:sombra:arbol:igual+color+casa` Una linterna alumbra un árbol; debajo hay 3 sombras para elegir · `luz:sombra:tijeras:reves+igual` Una linterna alumbra unas tijeras; debajo hay 2 sombras para elegir · `luz:lado:izquierda` Una linterna alumbra un gato desde la izquierda; A es la izquierda y B, la derecha · `luz:lado:derecha` Una linterna alumbra un gato desde la derecha; A es la izquierda y B, la derecha · `luz:lado:izquierda:resuelto` Una linterna alumbra un gato desde la izquierda; se ve su sombra · `luz:sol:20+45+70` El mismo palo 3 veces, con el Sol a distinta altura · `luz:sol:60` Un palo clavado en el suelo y el Sol · `luz:sol:20+45+70:resuelto` El mismo palo 3 veces, con el Sol a distinta altura · `luz:cerca:1+3+5` Una linterna, una pared y 3 sitios donde poner una pelota · `luz:cerca:2+4` Una linterna, una pared y 2 sitios donde poner una pelota · `luz:lamina:cristal+carton+papel-vegetal` Linternas que alumbran un cristal, un cartón y papel vegetal · `luz:lamina:libro` Linternas que alumbran un libro · `luz:lamina:tela+madera+plastico-transparente` Linternas que alumbran una tela fina, una tabla y un plástico transparente · `luz:lamina:cristal+carton+tela:resuelto` Linternas que alumbran un cristal, un cartón y una tela fina

## espejo

`espejo:40:20+40+65`: un rayo de luz llega a un espejo inclinado 40° (contados desde la línea de puntos, de 15 a 70) y hay 2 o 3 salidas A, B, C con esas inclinaciones; una tiene que ser la misma. `:resuelto` pinta la buena. La respuesta de cualquiera: `node tools/images/respuesta.mjs espejo:…`.

5 en la lista:

`espejo:40:20+40+65` Un rayo de luz llega a un espejo y hay 3 flechas de salida con letras · `espejo:25:25+50` Un rayo de luz llega a un espejo y hay 2 flechas de salida con letras · `espejo:60:15+38+60` Un rayo de luz llega a un espejo y hay 3 flechas de salida con letras · `espejo:35:0+35+60` Un rayo de luz llega a un espejo y hay 3 flechas de salida con letras · `espejo:40:20+40+65:resuelto` Un rayo de luz llega a un espejo y hay 3 flechas de salida con letras

## espejos

`espejos:4x3:i2:c2s+c1b:n4+d1`: tablero de columnas × filas (de 3x2 a 6x5), por dónde entra el rayo (`i`, `d` + fila; `n` arriba, `u` abajo + columna), espejos (casilla `a1`… y `s` = / o `b` = \) y salidas A, B, C, D. Una de las salidas tiene que ser la de verdad; si no, el error dice por dónde sale. `:resuelto` pinta el camino. La respuesta de cualquiera: `node tools/images/respuesta.mjs espejos:…`.

6 en la lista:

`espejos:4x3:i2:c2s:n3+u3+d2` Tablero con un espejo, un rayo que entra y 3 salidas con letras · `espejos:4x3:i1:c1b+c3s:i3+d1+u3` Tablero con 2 espejos, un rayo que entra y 3 salidas con letras · `espejos:5x3:i2:b2s+b1s:d1+n4+u2` Tablero con 2 espejos, un rayo que entra y 3 salidas con letras · `espejos:5x4:n1:a3b+d3s+d1b:i1+d4+n4` Tablero con 3 espejos, un rayo que entra y 3 salidas con letras · `espejos:5x4:u5:e2b+b2s+b4b:d4+i2+n2` Tablero con 3 espejos, un rayo que entra y 3 salidas con letras · `espejos:4x3:i2:c2s:n3+u3+d2:resuelto` Tablero con un espejo, un rayo que entra y 3 salidas con letras

## focos

`focos:rojo+verde`: 2 o 3 focos de luz de colores (rojo, verde, azul) que se juntan en una pared blanca, con «?» donde se cruzan. Mezclar luces no da lo mismo que mezclar pinturas. `:resuelto` lo pinta. La respuesta de cualquiera: `node tools/images/respuesta.mjs focos:…`.

6 en la lista:

`focos:rojo+verde` Luces de color rojo y verde que se juntan en una pared blanca · `focos:rojo+azul` Luces de color rojo y azul que se juntan en una pared blanca · `focos:verde+azul` Luces de color verde y azul que se juntan en una pared blanca · `focos:rojo+verde+azul` Luces de color rojo, verde y azul que se juntan en una pared blanca · `focos:rojo+verde:resuelto` Luces de color rojo y verde que se juntan en una pared blanca · `focos:rojo+verde+azul:resuelto` Luces de color rojo, verde y azul que se juntan en una pared blanca

## onda

`onda:3x1+6x3`: de 1 a 3 sonidos A, B, C dibujados como ondas: vibraciones que caben (2 a 9; más juntas = más agudo) y altura (1 floja, 2 mediana, 3 fuerte). La respuesta de cualquiera: `node tools/images/respuesta.mjs onda:…`.

6 en la lista:

`onda:3x2` Una onda de sonido · `onda:3x2+8x2` 2 ondas de sonido · `onda:4x1+4x3` 2 ondas de sonido · `onda:2x2+5x2+9x2` 3 ondas de sonido · `onda:3x3+8x1` 2 ondas de sonido · `onda:5x1+5x2+5x3` 3 ondas de sonido

## suena

Qué suena más grave o más agudo. `suena:golpear:20+50+80`: botellas con esa agua (en %) y una cuchara para darles; `suena:soplar:20+50+80`: las mismas, soplando por la boca (¡sale al revés!); `suena:cuerdas:3+5+8`, `suena:tubos:3+5+8` y `suena:regla:3+5+8`: cuerdas iguales, tubos o reglas que asoman de la mesa, de distinto largo (2 a 9). De 2 a 4, con letras; una sola (`suena:regla:8`), para las tarjetas de ordenar. La respuesta de cualquiera: `node tools/images/respuesta.mjs suena:…`.

10 en la lista:

`suena:golpear:20+50+80` 3 botellas iguales con distinta agua y una cuchara para golpearlas · `suena:golpear:70+10` 2 botellas iguales con distinta agua y una cuchara para golpearlas · `suena:soplar:20+50+80` 3 botellas iguales con distinta agua; se sopla por la boca · `suena:soplar:60+15` 2 botellas iguales con distinta agua; se sopla por la boca · `suena:cuerdas:3+5+8` 3 cuerdas igual de gruesas y de distinto largo · `suena:cuerdas:9+4` 2 cuerdas igual de gruesas y de distinto largo · `suena:tubos:3+5+8` 3 tubos de distinto largo; se sopla por arriba · `suena:tubos:8+2+6+4` 4 tubos de distinto largo; se sopla por arriba · `suena:regla:3+8` 2 reglas iguales que asoman de la mesa más o menos · `suena:regla:8+5+2` 3 reglas iguales que asoman de la mesa más o menos

## telefono

`telefono:tenso+flojo+pillado`: de 1 a 3 teléfonos de vasos A, B, C con la cuerda tirante, floja o pellizcada con los dedos. ¿Con cuál se oye? La respuesta de cualquiera: `node tools/images/respuesta.mjs telefono:…`.

4 en la lista:

`telefono:tenso` Teléfonos de vasos con la cuerda tirante · `telefono:flojo+tenso` Teléfonos de vasos con la cuerda floja y tirante · `telefono:tenso+pillado` Teléfonos de vasos con la cuerda tirante y tirante, pero pellizcada · `telefono:pillado+tenso+flojo` Teléfonos de vasos con la cuerda tirante, pero pellizcada, tirante y floja

## macetas

`macetas:sol-agua+oscuro-agua+sol-seca`: de 1 a 4 plantas iguales A, B, C, D con luz (`sol` u `oscuro`, dentro de un armario), riego (`agua` o `seca`) y, si se quiere, suelo (`tierra` o `arena`: `sol-agua-arena`). Sirve para el experimento justo: solo dos macetas que cambian en UNA cosa dejan saber por qué. `:resuelto` = a las tres semanas. La respuesta de cualquiera: `node tools/images/respuesta.mjs macetas:…`.

9 en la lista:

`macetas:sol-agua` Una planta: al sol y con agua · `macetas:sol-agua+oscuro-agua` Plantas iguales: al sol y con agua; a oscuras y con agua · `macetas:sol-agua+sol-seca` Plantas iguales: al sol y con agua; al sol y sin agua · `macetas:sol-agua+oscuro-agua+sol-seca` Plantas iguales: al sol y con agua; a oscuras y con agua; al sol y sin agua · `macetas:sol-agua+oscuro-seca+oscuro-agua` Plantas iguales: al sol y con agua; a oscuras y sin agua; a oscuras y con agua · `macetas:sol-agua-tierra+sol-agua-arena+oscuro-agua-arena` Plantas iguales: al sol y con agua; al sol y con agua, en arena; a oscuras y con agua, en arena · `macetas:sol-agua+oscuro-agua:resuelto` Plantas iguales: al sol y con agua; a oscuras y con agua · `macetas:sol-agua+oscuro-agua+sol-seca:resuelto` Plantas iguales: al sol y con agua; a oscuras y con agua; al sol y sin agua · `macetas:sol-agua-arena+sol-agua+sol-seca+oscuro-agua:resuelto` Plantas iguales: al sol y con agua, en arena; al sol y con agua; al sol y sin agua; a oscuras y con agua

## objeto

`objeto:clavo`: una sola cosa, para poner cuatro dibujos como opciones («¿Cuál flota?», «¿Cuál atrae el imán?»). Son las mismas de `tanque:`, `imanes:cerca:` y `electrico:`; de qué es y qué le pasa a cada una: `node tools/images/respuesta.mjs objeto:clavo`. Hay: clavo, clip, tuerca, tornillo, llave, moneda, cuchara, anillo, aluminio, cobre, lata, palo, tronco, lapiz, corcho, goma, regla, boton, tapon, canica, vaso, piedra, ladrillo, pluma, hoja, papel, cuerda, lana, pelota, globo, vela, hielo, manzana, naranja, naranja-pelada, uva, patata, huevo, bola-plastilina, barco-plastilina, barco.

41 en la lista:

`objeto:clavo` un clavo de hierro · `objeto:clip` un clip de acero · `objeto:tuerca` una tuerca de hierro · `objeto:tornillo` un tornillo de hierro · `objeto:llave` una llave de metal · `objeto:moneda` una moneda · `objeto:cuchara` una cuchara de metal · `objeto:anillo` un anillo de oro · `objeto:aluminio` un trozo de papel de aluminio · `objeto:cobre` un trozo de cable de cobre · `objeto:lata` una lata de aluminio · `objeto:palo` un palito de madera · `objeto:tronco` un tronco muy grande · `objeto:lapiz` un lápiz de madera · `objeto:corcho` un tapón de corcho · `objeto:goma` una goma de borrar · `objeto:regla` una regla de plástico · `objeto:boton` un botón de plástico · `objeto:tapon` un tapón de plástico · `objeto:canica` una canica de cristal · `objeto:vaso` un vaso de cristal · `objeto:piedra` una piedra · `objeto:ladrillo` un ladrillo · `objeto:pluma` una pluma · `objeto:hoja` una hoja de árbol · `objeto:papel` una tira de papel · `objeto:cuerda` una cuerda · `objeto:lana` un ovillo de lana · `objeto:pelota` una pelota llena de aire · `objeto:globo` un globo hinchado · `objeto:vela` una vela · `objeto:hielo` un cubito de hielo · `objeto:manzana` una manzana · `objeto:naranja` una naranja con piel · `objeto:naranja-pelada` una naranja pelada · `objeto:uva` una uva · `objeto:patata` una patata · `objeto:huevo` un huevo fresco · `objeto:bola-plastilina` una bola de plastilina · `objeto:barco-plastilina` un barquito de plastilina · `objeto:barco` un barquito de madera

## aparato

Aparatos de laboratorio, del mismo trazo. `aparato:matraz`, con el color del líquido si se quiere (`aparato:matraz:rojo`; azul, rojo, verde, amarillo, morado, vacio), o de 2 a 4 con letras A, B, C, D (`aparato:matraz+probeta+vaso+tubo`). Hay: `matraz` (matraz (cónico)), `redondo` (matraz redondo), `probeta` (probeta), `vaso` (vaso de precipitados), `tubo` (tubo de ensayo), `gradilla` (gradilla con tubos), `cuentagotas` (cuentagotas), `embudo` (embudo), `filtro` (embudo con papel de filtro), `varilla` (varilla para remover, en un vaso), `pinzas` (pinzas), `placa` (placa de Petri), `gafas` (gafas de protección), `guantes` (guantes), `bata` (bata de laboratorio), `lupa` (lupa), `soporte` (soporte con pinza), `mortero` (mortero), `espatula` (espátula), `jeringa` (jeringa sin aguja), `frasco` (frasco con etiqueta), `microscopio` (microscopio), `cronometro` (cronómetro), `termometro` (termómetro), `balanza` (balanza), `iman` (imán), `dinamometro` (dinamómetro). Mechero no hay, a propósito.

33 en la lista:

`aparato:matraz` matraz (cónico) · `aparato:redondo` matraz redondo · `aparato:probeta` probeta · `aparato:vaso` vaso de precipitados · `aparato:tubo` tubo de ensayo · `aparato:gradilla` gradilla con tubos · `aparato:cuentagotas` cuentagotas · `aparato:embudo` embudo · `aparato:filtro` embudo con papel de filtro · `aparato:varilla` varilla para remover, en un vaso · `aparato:pinzas` pinzas · `aparato:placa` placa de Petri · `aparato:gafas` gafas de protección · `aparato:guantes` guantes · `aparato:bata` bata de laboratorio · `aparato:lupa` lupa · `aparato:soporte` soporte con pinza · `aparato:mortero` mortero · `aparato:espatula` espátula · `aparato:jeringa` jeringa sin aguja · `aparato:frasco` frasco con etiqueta · `aparato:microscopio` microscopio · `aparato:cronometro` cronómetro · `aparato:termometro` termómetro · `aparato:balanza` balanza · `aparato:iman` imán · `aparato:dinamometro` dinamómetro · `aparato:matraz:rojo` matraz (cónico) · `aparato:matraz+probeta` matraz (cónico) y probeta · `aparato:vaso+matraz+probeta` vaso de precipitados, matraz (cónico) y probeta · `aparato:tubo+cuentagotas+embudo+probeta` tubo de ensayo, cuentagotas, embudo y probeta · `aparato:gafas+guantes+bata+lupa` gafas de protección, guantes, bata de laboratorio y lupa · `aparato:cronometro+termometro+balanza+probeta` cronómetro, termómetro, balanza y probeta

## microscopio

`microscopio:<parte>` con una flecha, `microscopio:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `microscopio:entero` sin flechas. Partes: ocular, tubo, objetivo, platina, preparacion, luz, enfoque, brazo, base.

10 en la lista:

`microscopio:entero` Microscopio · `microscopio:ocular` ocular · `microscopio:tubo` tubo · `microscopio:objetivo` objetivo · `microscopio:platina` platina · `microscopio:preparacion` preparación · `microscopio:luz` luz · `microscopio:enfoque` tornillo de enfoque · `microscopio:brazo` brazo · `microscopio:base` base

## peligro

Los rombos de peligro que llevan los botes, dibujados por nosotros: `peligro:<signo>`. Signos: `inflamable` (inflamable: arde con facilidad), `corrosivo` (corrosivo: se come la piel y los metales), `toxico` (tóxico: puede envenenar), `irritante` (irritante: puede dar picor o irritar), `ambiente` (peligroso para el medio ambiente). Para preguntar qué se hace al verlo en casa: no tocar y avisar a una persona adulta.

5 en la lista:

`peligro:inflamable` inflamable: arde con facilidad · `peligro:corrosivo` corrosivo: se come la piel y los metales · `peligro:toxico` tóxico: puede envenenar · `peligro:irritante` irritante: puede dar picor o irritar · `peligro:ambiente` peligroso para el medio ambiente

## cosa-libro

Un objeto que sale en un cuento, una novela, un poema o un tebeo. `cosa-libro:manta` (una manta azul de cuadros con flecos); `cosa-libro:caballo-lunares` (un caballo blanco con lunares oscuros); `cosa-libro:caballo-negro` (un caballo negro); `cosa-libro:caballo-marron` (un caballo marrón); `cosa-libro:caja-galletas` (una caja de galletas con un agujero redondo en un lado); `cosa-libro:topo` (un animal de ojos pequeños y manos grandes sale de la tierra); `cosa-libro:cascabel` (un cascabel plateado con una cinta roja); `cosa-libro:cofre` (un cofre cerrado); `cosa-libro:barril-manzanas` (un barril de madera abierto, lleno de manzanas); `cosa-libro:organo` (un órgano con tubos altos y teclado); `cosa-libro:bigote` (un bigote negro y brillante con las puntas hacia arriba); `cosa-libro:chupete` (un chupete); `cosa-libro:piano-juguete` (un piano muy pequeño, de juguete, junto a una pelota y un cubo de letras); `cosa-libro:aviador` (un casco de cuero, unas gafas grandes y una bufanda); `cosa-libro:trineo-vela` (un trineo con un mástil y una vela sobre la nieve); `cosa-libro:golondrina` (un pájaro azul oscuro de pecho blanco, con la cola en dos puntas); `cosa-libro:nabo` (un nabo blanco y morado con sus hojas); `cosa-libro:rosa-blanca` (una rosa blanca con su tallo); `cosa-libro:cuervo` (un pájaro negro de pico grueso); `cosa-libro:cobra` (una serpiente levantada, con el cuello muy ancho); `cosa-libro:mota-negra` (un papel redondo con una mancha negra en el centro); `cosa-libro:ladrillo` (un ladrillo); `cosa-libro:candelabros` (dos candelabros de plata con velas encendidas); `cosa-libro:flores-blancas` (dos flores blancas muy raras); `cosa-libro:maquina-tres` (una máquina redonda de metal con tres patas muy largas); `cosa-libro:maquina-dos` (una máquina redonda de metal con dos patas); `cosa-libro:maquina-cuatro` (una máquina redonda de metal con cuatro patas); `cosa-libro:maquina-ruedas` (una máquina redonda de metal con ruedas); `cosa-libro:arbol-godot` (un árbol casi sin hojas junto a un camino, en el campo vacío); `cosa-libro:arpa` (un arpa dorada en un rincón, con telarañas); `cosa-libro:estatua` (la estatua de piedra de un caballero con espada, sobre un pedestal); `cosa-libro:amapola` (una amapola roja con su tallo); `cosa-libro:tostada` (una rebanada de pan tostado); `cosa-libro:magdalena` (dos magdalenas con forma de concha en un plato).

34 en la lista:

`cosa-libro:manta` Una manta azul de cuadros con flecos · `cosa-libro:caballo-lunares` Un caballo blanco con lunares oscuros · `cosa-libro:caballo-negro` Un caballo negro · `cosa-libro:caballo-marron` Un caballo marrón · `cosa-libro:caja-galletas` Una caja de galletas con un agujero redondo en un lado · `cosa-libro:topo` Un animal de ojos pequeños y manos grandes sale de la tierra · `cosa-libro:cascabel` Un cascabel plateado con una cinta roja · `cosa-libro:cofre` Un cofre cerrado · `cosa-libro:barril-manzanas` Un barril de madera abierto, lleno de manzanas · `cosa-libro:organo` Un órgano con tubos altos y teclado · `cosa-libro:bigote` Un bigote negro y brillante con las puntas hacia arriba · `cosa-libro:chupete` Un chupete · `cosa-libro:piano-juguete` Un piano muy pequeño, de juguete, junto a una pelota y un cubo de letras · `cosa-libro:aviador` Un casco de cuero, unas gafas grandes y una bufanda · `cosa-libro:trineo-vela` Un trineo con un mástil y una vela sobre la nieve · `cosa-libro:golondrina` Un pájaro azul oscuro de pecho blanco, con la cola en dos puntas · `cosa-libro:nabo` Un nabo blanco y morado con sus hojas · `cosa-libro:rosa-blanca` Una rosa blanca con su tallo · `cosa-libro:cuervo` Un pájaro negro de pico grueso · `cosa-libro:cobra` Una serpiente levantada, con el cuello muy ancho · `cosa-libro:mota-negra` Un papel redondo con una mancha negra en el centro · `cosa-libro:ladrillo` Un ladrillo · `cosa-libro:candelabros` Dos candelabros de plata con velas encendidas · `cosa-libro:flores-blancas` Dos flores blancas muy raras · `cosa-libro:maquina-tres` Una máquina redonda de metal con tres patas muy largas · `cosa-libro:maquina-dos` Una máquina redonda de metal con dos patas · `cosa-libro:maquina-cuatro` Una máquina redonda de metal con cuatro patas · `cosa-libro:maquina-ruedas` Una máquina redonda de metal con ruedas · `cosa-libro:arbol-godot` Un árbol casi sin hojas junto a un camino, en el campo vacío · `cosa-libro:arpa` Un arpa dorada en un rincón, con telarañas · `cosa-libro:estatua` La estatua de piedra de un caballero con espada, sobre un pedestal · `cosa-libro:amapola` Una amapola roja con su tallo · `cosa-libro:tostada` Una rebanada de pan tostado · `cosa-libro:magdalena` Dos magdalenas con forma de concha en un plato

## escena-libro

Un sitio o una escena: de una novela, de un tebeo o de una biblioteca de verdad. `escena-libro:cabina` (una cabina roja con la puerta de cristal abierta y estantes dentro); `escena-libro:buzon-gato` (un gatito asoma por el buzón de devolver libros); `escena-libro:perro-lectura` (una niña con un libro y un perro tumbado a su lado); `escena-libro:cama-heno` (un montón de hierba seca con una sábana, debajo de un tejado de madera); `escena-libro:sombras` (una tela iluminada con dos figuras negras: un dragón y un niño); `escena-libro:puente` (un puente de piedra con una manta y una lata debajo); `escena-libro:libro-reves` (un niño con un libro abierto en las manos); `escena-libro:barco-biblioteca` (un barco amarrado del que bajan dos personas con algo bajo el brazo); `escena-libro:espantapajaros` (un espantapájaros en un huerto, con una chaqueta y unos zapatos muy pequeños); `escena-libro:mantear` (cuatro hombres sujetan una manta y otro vuela por encima); `escena-libro:motocarro` (un motocarro azul de tres ruedas, con estantes detrás de un cristal); `escena-libro:poste` (un poste de madera con rayas, en una playa); `escena-libro:balsa` (una balsa de troncos con una tienda pequeña, en un río); `escena-libro:setas-gigantes` (dos personas muy pequeñas entre setas altas como árboles); `escena-libro:olmo` (un tronco partido y seco con unas pocas hojas en una rama); `escena-libro:balcon` (un balcón de piedra con flores, de noche, encima de un jardín); `escena-libro:ballena-biblioteca` (un esqueleto muy largo colgado entre estanterías); `escena-libro:fachada-libros` (una calle con una fila de libros altos como casas y un coche); `escena-libro:torres-libro` (cuatro torres de cristal en forma de L, en las esquinas de un jardín); `escena-libro:cuarto` (un cuarto pequeño con una mesa, una ventana y una puerta); `escena-libro:aldaba` (una aldaba de metal con forma de cabeza de león, en una puerta); `escena-libro:pata-ahab` (una pierna postiza blanca y curvada, sobre la cubierta de un barco).

22 en la lista:

`escena-libro:cabina` Una cabina roja con la puerta de cristal abierta y estantes dentro · `escena-libro:buzon-gato` Un gatito asoma por el buzón de devolver libros · `escena-libro:perro-lectura` Una niña con un libro y un perro tumbado a su lado · `escena-libro:cama-heno` Un montón de hierba seca con una sábana, debajo de un tejado de madera · `escena-libro:sombras` Una tela iluminada con dos figuras negras: un dragón y un niño · `escena-libro:puente` Un puente de piedra con una manta y una lata debajo · `escena-libro:libro-reves` Un niño con un libro abierto en las manos · `escena-libro:barco-biblioteca` Un barco amarrado del que bajan dos personas con algo bajo el brazo · `escena-libro:espantapajaros` Un espantapájaros en un huerto, con una chaqueta y unos zapatos muy pequeños · `escena-libro:mantear` Cuatro hombres sujetan una manta y otro vuela por encima · `escena-libro:motocarro` Un motocarro azul de tres ruedas, con estantes detrás de un cristal · `escena-libro:poste` Un poste de madera con rayas, en una playa · `escena-libro:balsa` Una balsa de troncos con una tienda pequeña, en un río · `escena-libro:setas-gigantes` Dos personas muy pequeñas entre setas altas como árboles · `escena-libro:olmo` Un tronco partido y seco con unas pocas hojas en una rama · `escena-libro:balcon` Un balcón de piedra con flores, de noche, encima de un jardín · `escena-libro:ballena-biblioteca` Un esqueleto muy largo colgado entre estanterías · `escena-libro:fachada-libros` Una calle con una fila de libros altos como casas y un coche · `escena-libro:torres-libro` Cuatro torres de cristal en forma de L, en las esquinas de un jardín · `escena-libro:cuarto` Un cuarto pequeño con una mesa, una ventana y una puerta · `escena-libro:aldaba` Una aldaba de metal con forma de cabeza de león, en una puerta · `escena-libro:pata-ahab` Una pierna postiza blanca y curvada, sobre la cubierta de un barco

## pagina-libro

Una página de libro: se sabe qué es por su forma o por el signo que lleva. El texto son rayas. `pagina-libro:poema` (líneas cortas en grupos, con huecos entre ellas); `pagina-libro:novela` (líneas largas que llegan de un lado a otro); `pagina-libro:comic` (una página con cinco viñetas y bocadillos); `pagina-libro:diccionario` (dos columnas con una palabra oscura al principio de cada trozo); `pagina-libro:indice` (una lista de capítulos con puntitos y un número al final de cada línea); `pagina-libro:dibujo-entero` (una página que es todo un dibujo); `pagina-libro:haiku` (un poema de tres versos); `pagina-libro:soneto` (dos estrofas de cuatro versos y dos de tres); `pagina-libro:romance` (un poema de catorce versos seguidos, sin huecos); `pagina-libro:cuartetas` (cuatro estrofas de cuatro versos); `pagina-libro:teatro` (párrafos cortos que empiezan con un nombre en color); `pagina-libro:asterisco` (una página con una estrellita junto a una palabra y otra abajo del todo, con una nota); `pagina-libro:capital` (una página que empieza con una letra enorme y adornada); `pagina-libro:manicula` (una página antigua con una mano que señala una línea desde el margen); `pagina-libro:dele` (una página con una palabra tachada en rojo y un signo con un lazo en el margen); `pagina-libro:calderon` (una página antigua toda seguida, con un signo rojo que se repite); `pagina-libro:rubrica` (una página antigua con la primera línea en rojo y las demás en negro); `pagina-libro:numeros` (un libro abierto con el 6 en la página izquierda y el 7 en la derecha); `pagina-libro:casi-final` (un libro abierto con muchas hojas a la izquierda y muy pocas a la derecha); `pagina-libro:sobre` (una página con un sobre abierto del que asoma una carta).

20 en la lista:

`pagina-libro:poema` Líneas cortas en grupos, con huecos entre ellas · `pagina-libro:novela` Líneas largas que llegan de un lado a otro · `pagina-libro:comic` Una página con cinco viñetas y bocadillos · `pagina-libro:diccionario` Dos columnas con una palabra oscura al principio de cada trozo · `pagina-libro:indice` Una lista de capítulos con puntitos y un número al final de cada línea · `pagina-libro:dibujo-entero` Una página que es todo un dibujo · `pagina-libro:haiku` Un poema de tres versos · `pagina-libro:soneto` Dos estrofas de cuatro versos y dos de tres · `pagina-libro:romance` Un poema de catorce versos seguidos, sin huecos · `pagina-libro:cuartetas` Cuatro estrofas de cuatro versos · `pagina-libro:teatro` Párrafos cortos que empiezan con un nombre en color · `pagina-libro:asterisco` Una página con una estrellita junto a una palabra y otra abajo del todo, con una nota · `pagina-libro:capital` Una página que empieza con una letra enorme y adornada · `pagina-libro:manicula` Una página antigua con una mano que señala una línea desde el margen · `pagina-libro:dele` Una página con una palabra tachada en rojo y un signo con un lazo en el margen · `pagina-libro:calderon` Una página antigua toda seguida, con un signo rojo que se repite · `pagina-libro:rubrica` Una página antigua con la primera línea en rojo y las demás en negro · `pagina-libro:numeros` Un libro abierto con el 6 en la página izquierda y el 7 en la derecha · `pagina-libro:casi-final` Un libro abierto con muchas hojas a la izquierda y muy pocas a la derecha · `pagina-libro:sobre` Una página con un sobre abierto del que asoma una carta

## libro-partes

Un libro por fuera, con una flecha o con una pieza de más. `libro-partes:cubierta` (la tapa de delante de un libro, señalada con una flecha); `libro-partes:cinta` (un libro con una cinta que cuelga, señalada con una flecha); `libro-partes:con-cinta` (un libro con una cinta que cuelga); `libro-partes:faja` (un libro abrazado por una tira de papel); `libro-partes:broche` (un libro antiguo con un cierre de metal); `libro-partes:cantoneras` (un libro antiguo con una pieza de metal en cada esquina); `libro-partes:cabezada` (un libro visto desde arriba, con una flecha en la tirita de hilos del lomo); `libro-partes:nervios` (el lomo de un libro antiguo con cuatro bultos, uno señalado con una flecha).

8 en la lista:

`libro-partes:cubierta` La tapa de delante de un libro, señalada con una flecha · `libro-partes:cinta` Un libro con una cinta que cuelga, señalada con una flecha · `libro-partes:con-cinta` Un libro con una cinta que cuelga · `libro-partes:faja` Un libro abrazado por una tira de papel · `libro-partes:broche` Un libro antiguo con un cierre de metal · `libro-partes:cantoneras` Un libro antiguo con una pieza de metal en cada esquina · `libro-partes:cabezada` Un libro visto desde arriba, con una flecha en la tirita de hilos del lomo · `libro-partes:nervios` El lomo de un libro antiguo con cuatro bultos, uno señalado con una flecha

## caligrama

Un poema que hace un dibujo con sus letras. Las letras van sueltas, sin formar palabras. `caligrama:gato` (letras que forman un gato sentado); `caligrama:lluvia` (letras que caen por la página en cinco hilos inclinados); `caligrama:huevo` (renglones de letras que forman un huevo); `caligrama:molino` (letras colocadas en cuatro aspas y una torre).

4 en la lista:

`caligrama:gato` Letras que forman un gato sentado · `caligrama:lluvia` Letras que caen por la página en cinco hilos inclinados · `caligrama:huevo` Renglones de letras que forman un huevo · `caligrama:molino` Letras colocadas en cuatro aspas y una torre

## taller-libro

Máquinas, herramientas y libros raros de verdad, de la imprenta antigua a los libros para bebés. `taller-libro:tela` (un libro blando y cosido, con un pez y una estrella); `taller-libro:banera` (un libro de plástico con un pato, flotando en el agua con espuma); `taller-libro:antiguo` (un libro antiguo de cuero con las esquinas doradas); `taller-libro:desplegable` (un libro abierto del que se levanta un castillo de papel); `taller-libro:tapa-dura` (un libro de papel con las tapas duras); `taller-libro:prensa` (una máquina de madera con un tornillo enorme, una palanca y una mesa); `taller-libro:cantoral` (un libro enorme abierto en un atril, con varias personas delante); `taller-libro:cartilla` (una tabla de madera con mango y una hoja con letras); `taller-libro:cinturon` (un libro pequeño de cuero que termina en una cola larga con un nudo); `taller-libro:tipo` (una pieza de metal con una R del revés en la punta); `taller-libro:caja-letras` (una caja de madera con muchos huecos de distinto tamaño, llenos de piezas); `taller-libro:prensa-uvas` (una máquina de madera con un tornillo; debajo sale un chorro morado a un cubo); `taller-libro:diminuto` (un libro diminuto al lado de una caja de cerillas); `taller-libro:registro` (un dibujo de una manzana con el color corrido hacia un lado); `taller-libro:pliego` (una hoja grande con ocho páginas dibujadas, cuatro de ellas del revés); `taller-libro:dos-a-dos` (un libro visto desde arriba, con forma de zigzag); `taller-libro:tampones` (dos bolas de cuero con mango de madera, manchadas de negro); `taller-libro:volvela` (un libro abierto con dos ruedas de papel y una aguja, sobre la página); `taller-libro:palma` (un montón de tiras largas y estrechas, con letras, unidas por un cordón); `taller-libro:salvadera` (un bote con agujeros en la tapa echa polvo sobre una hoja escrita); `taller-libro:cortaplumas` (una navaja pequeña abierta junto a una pluma de ave); `taller-libro:componedor` (una mano sujeta una bandeja estrecha con piezas de letras).

22 en la lista:

`taller-libro:tela` Un libro blando y cosido, con un pez y una estrella · `taller-libro:banera` Un libro de plástico con un pato, flotando en el agua con espuma · `taller-libro:antiguo` Un libro antiguo de cuero con las esquinas doradas · `taller-libro:desplegable` Un libro abierto del que se levanta un castillo de papel · `taller-libro:tapa-dura` Un libro de papel con las tapas duras · `taller-libro:prensa` Una máquina de madera con un tornillo enorme, una palanca y una mesa · `taller-libro:cantoral` Un libro enorme abierto en un atril, con varias personas delante · `taller-libro:cartilla` Una tabla de madera con mango y una hoja con letras · `taller-libro:cinturon` Un libro pequeño de cuero que termina en una cola larga con un nudo · `taller-libro:tipo` Una pieza de metal con una R del revés en la punta · `taller-libro:caja-letras` Una caja de madera con muchos huecos de distinto tamaño, llenos de piezas · `taller-libro:prensa-uvas` Una máquina de madera con un tornillo; debajo sale un chorro morado a un cubo · `taller-libro:diminuto` Un libro diminuto al lado de una caja de cerillas · `taller-libro:registro` Un dibujo de una manzana con el color corrido hacia un lado · `taller-libro:pliego` Una hoja grande con ocho páginas dibujadas, cuatro de ellas del revés · `taller-libro:dos-a-dos` Un libro visto desde arriba, con forma de zigzag · `taller-libro:tampones` Dos bolas de cuero con mango de madera, manchadas de negro · `taller-libro:volvela` Un libro abierto con dos ruedas de papel y una aguja, sobre la página · `taller-libro:palma` Un montón de tiras largas y estrechas, con letras, unidas por un cordón · `taller-libro:salvadera` Un bote con agujeros en la tapa echa polvo sobre una hoja escrita · `taller-libro:cortaplumas` Una navaja pequeña abierta junto a una pluma de ave · `taller-libro:componedor` Una mano sujeta una bandeja estrecha con piezas de letras

## tira-libro

Una novela contada en tres viñetas sin letras. `tira-libro:robinson` (un barco en la tormenta, un hombre en una playa y una huella en la arena); `tira-libro:isla` (un mapa con una cruz roja, un barco en el mar y un cofre lleno de monedas en un hoyo); `tira-libro:vuelta` (un tren de vapor, un elefante con dos viajeros y un reloj junto a un barco); `tira-libro:centro` (un volcán, unos viajeros que bajan con cuerdas por una cueva y un mar bajo un techo de roca); `tira-libro:jardin` (un pájaro de pecho rojo en la tierra removida, una llave vieja y una puerta escondida entre hojas); `tira-libro:gulliver` (unos barcos muy pequeños, un hombre enorme en el agua y los barcos atados con cuerdas); `tira-libro:navidad` (un hombre cuenta monedas, un fantasma con cadenas junto a una cama y el hombre con un pavo enorme); `tira-libro:dorian` (el mismo joven junto a un cuadro; en cada viñeta, el hombre del cuadro es más viejo).

8 en la lista:

`tira-libro:robinson` Un barco en la tormenta, un hombre en una playa y una huella en la arena · `tira-libro:isla` Un mapa con una cruz roja, un barco en el mar y un cofre lleno de monedas en un hoyo · `tira-libro:vuelta` Un tren de vapor, un elefante con dos viajeros y un reloj junto a un barco · `tira-libro:centro` Un volcán, unos viajeros que bajan con cuerdas por una cueva y un mar bajo un techo de roca · `tira-libro:jardin` Un pájaro de pecho rojo en la tierra removida, una llave vieja y una puerta escondida entre hojas · `tira-libro:gulliver` Unos barcos muy pequeños, un hombre enorme en el agua y los barcos atados con cuerdas · `tira-libro:navidad` Un hombre cuenta monedas, un fantasma con cadenas junto a una cama y el hombre con un pavo enorme · `tira-libro:dorian` El mismo joven junto a un cuadro; en cada viñeta, el hombre del cuadro es más viejo

## cosa-magia

Objetos de historias de magia y de números de magos, genéricos y nuestros: `cosa-magia:gorro-borla` (un gorro rojo, alto y plano por arriba, con una borla negra), `cosa-magia:sonajero-roto` (un juguete de bebé con mango y una bola partida, con bolitas por el suelo), `cosa-magia:pozo` (un pozo de piedra con tejadito, cuerda y cubo), `cosa-magia:baul-atado` (un baúl grande cerrado con cuerdas y un candado), `cosa-magia:cuerda-de-pie` (una cuerda que sale de una cesta y se queda de pie sola), `cosa-magia:arca-con-chimenea` (un barco de madera con una casita, una chimenea y una rampa), `cosa-magia:armario-instrumentos` (un armario abierto con dos sillas, unas cuerdas, campanas, una guitarra y una pandereta), `cosa-magia:escoba-partida` (una escoba partida en dos trozos), `cosa-magia:casa-negra` (una casa toda negra, con dos ojos verdes en una ventana), `cosa-magia:laberinto-setos` (un laberinto de setos visto desde arriba, con un árbol en el centro), `cosa-magia:dos-sombreros` (un sombrero de copa y un sombrero de pico, uno al lado del otro).

11 en la lista:

`cosa-magia:gorro-borla` Un gorro rojo, alto y plano por arriba, con una borla negra · `cosa-magia:sonajero-roto` Un juguete de bebé con mango y una bola partida, con bolitas por el suelo · `cosa-magia:pozo` Un pozo de piedra con tejadito, cuerda y cubo · `cosa-magia:baul-atado` Un baúl grande cerrado con cuerdas y un candado · `cosa-magia:cuerda-de-pie` Una cuerda que sale de una cesta y se queda de pie sola · `cosa-magia:arca-con-chimenea` Un barco de madera con una casita, una chimenea y una rampa · `cosa-magia:armario-instrumentos` Un armario abierto con dos sillas, unas cuerdas, campanas, una guitarra y una pandereta · `cosa-magia:escoba-partida` Una escoba partida en dos trozos · `cosa-magia:casa-negra` Una casa toda negra, con dos ojos verdes en una ventana · `cosa-magia:laberinto-setos` Un laberinto de setos visto desde arriba, con un árbol en el centro · `cosa-magia:dos-sombreros` Un sombrero de copa y un sombrero de pico, uno al lado del otro

## ilusion

Ilusiones ópticas. De comparar, con las medidas exactas en `_magia.mjs`: `:igual` = miden lo mismo; `:a` o `:b` = esa es mayor (un 18 % o más). También `ilusion:muller-lyer:regla:2-9+1-8` (dos rayas sobre una regla), `ilusion:stroop:rojo=azul,…` (cuatro palabras y su tinta), `ilusion:poggendorff:b` (con cuál sigue la raya) y `ilusion:cara-del-reves:b` (cuál tiene los ojos y la boca al revés).

44 en la lista:

`ilusion:muller-lyer:igual` Rayas con puntas · `ilusion:muller-lyer:b` Rayas con puntas · `ilusion:muller-lyer:tres:a=c` Rayas con puntas · `ilusion:muller-lyer:par-1` Rayas con puntas · `ilusion:muller-lyer:par-2` Rayas con puntas · `ilusion:muller-lyer:par-3` Rayas con puntas · `ilusion:muller-lyer:par-distinto` Rayas con puntas · `ilusion:ebbinghaus:igual` Bolas naranjas rodeadas de otras · `ilusion:ebbinghaus:a` Bolas naranjas rodeadas de otras · `ilusion:ebbinghaus:cuadricula:a` Bolas naranjas rodeadas de otras · `ilusion:ebbinghaus:par-1` Bolas naranjas rodeadas de otras · `ilusion:ebbinghaus:par-2` Bolas naranjas rodeadas de otras · `ilusion:ebbinghaus:par-3` Bolas naranjas rodeadas de otras · `ilusion:ebbinghaus:par-distinto` Bolas naranjas rodeadas de otras · `ilusion:delboeuf:igual` Círculos oscuros dentro de un aro · `ilusion:ponzo:igual` Dos barras en una vía de tren · `ilusion:ponzo:b` Dos barras en una vía de tren · `ilusion:jastrow:igual` Dos vías curvas de juguete · `ilusion:jastrow:a` Dos vías curvas de juguete · `ilusion:sander:igual` Paralelogramos con una raya azul de esquina a esquina · `ilusion:sombrero:igual` Sombrero de copa con dos flechas · `ilusion:muller-lyer:medio` Rayas con puntas · `ilusion:muller-lyer:regla:2-9+1-8` Rayas con puntas · `ilusion:hering` Rayas rojas sobre un abanico de líneas · `ilusion:zollner` Rayas largas con rayitas · `ilusion:hermann` Cuadrados negros con calles blancas · `ilusion:pared` Pared de ladrillos blancos y negros · `ilusion:cubo-necker` Cubo de rayas · `ilusion:pato-conejo` Pato o conejo · `ilusion:escalera` Escalera que se cierra · `ilusion:tridente` Tridente imposible · `ilusion:imposible:marco` Marco imposible · `ilusion:posible:marco` Marco normal · `ilusion:cara-del-reves:a` Dos caras boca abajo · `ilusion:cara-del-reves:b` Dos caras boca abajo · `ilusion:poggendorff:a` Una raya que pasa por detrás de un cartón · `ilusion:poggendorff:b` Una raya que pasa por detrás de un cartón · `ilusion:espiral:fraser` Aros o espiral · `ilusion:espiral:de-verdad` Aros o espiral · `ilusion:espiral:circulos-1` Aros o espiral · `ilusion:espiral:circulos-2` Aros o espiral · `ilusion:espiral:circulos-3` Aros o espiral · `ilusion:stroop:filas` Palabras de colores · `ilusion:stroop:rojo=azul,verde=verde,azul=rojo,negro=verde` Palabras de colores

## cubiletes

`cubiletes:3:1:1-3,2-3`: tres vasos (o 4), la bola empieza en el sitio 1 y los cambios van en orden, hasta cuatro. Con `x` y `:fin=2` se ve dónde acaba y hay que ir hacia atrás. Los números son de los sitios, no de los vasos. Dónde acaba lo calcula `_magia.mjs`.

6 en la lista:

`cubiletes:3:1:1-3,2-3` Vasos boca abajo y 2 cambios con flechas · `cubiletes:3:2:1-2` Vasos boca abajo y un cambio con flechas · `cubiletes:3:3:2-3,1-2,1-3` Vasos boca abajo y 3 cambios con flechas · `cubiletes:3:x:1-3,1-2,2-3,1-3:fin=2` Vasos boca abajo y 4 cambios con flechas · `cubiletes:3:2:1-3,2-3,1-2` Vasos boca abajo y 3 cambios con flechas · `cubiletes:4:1:1-4,2-4` Vasos boca abajo y 2 cambios con flechas

## naipe

`naipe:corazon:3`: una carta con su número (1 a 9) y un solo palo grande: corazon, rombo, trebol o pica. No es `carta:`, que es una pizarra de precios.

8 en la lista:

`naipe:corazon:3` 3 de corazones · `naipe:corazon:4` 4 de corazones · `naipe:corazon:8` 8 de corazones · `naipe:pica:1` As de picas · `naipe:pica:3` 3 de picas · `naipe:rombo:2` 2 de rombos · `naipe:trebol:4` 4 de tréboles · `naipe:trebol:9` 9 de tréboles

## naipes

Hasta cinco cartas en fila: `naipes:trebol-3,rombo-9,reverso`. `reverso` es una carta boca abajo y `reverso-a`, con su letra. `/` separa dos montones.

5 en la lista:

`naipes:corazon-4,trebol-5,reverso` 4 de corazones, 5 de tréboles, carta boca abajo · `naipes:reverso-a,reverso-b,reverso-c` carta boca abajo, carta boca abajo, carta boca abajo · `naipes:reverso-a,reverso-b,reverso-c,reverso-d` carta boca abajo, carta boca abajo, carta boca abajo, carta boca abajo · `naipes:rombo-8,pica-5,corazon-3/trebol-4,pica-6` 8 de rombos, 5 de picas, 3 de corazones y, en otro montón, 4 de tréboles, 6 de picas · `naipes:trebol-3,trebol-7,rombo-9,trebol-5` 3 de tréboles, 7 de tréboles, 9 de rombos, 5 de tréboles

## monedas

`monedas:triangulo-6` (con números), `monedas:triangulo-10` y `monedas:caras:c+c+x`, de 2 a 6 monedas en cara (c) o cruz (x).

3 en la lista:

`monedas:triangulo-6` 6 monedas en triángulo · `monedas:triangulo-10` 10 monedas en triángulo · `monedas:caras:c+c+x+x+x` Monedas en fila, unas en cara y otras en cruz

## vasos-monedas

`vasos-monedas:5/3/1`: tres vasos A, B y C con esas monedas (0 a 6).

1 en la lista:

`vasos-monedas:5/3/1` Tres vasos con monedas

## abracadabra

`abracadabra:11`: el triángulo entero, con una letra menos en cada línea. `abracadabra:7:hueco=5`: siete líneas y la quinta vacía.

2 en la lista:

`abracadabra:11` Triángulo de letras con ABRACADABRA · `abracadabra:7:hueco=5` Triángulo de letras con ABRACADABRA

## tarjetas

`tarjetas:1+3+5+7/2+3+6+7/4+5+6+7`: tres tarjetas A, B y C con cuatro números cada una.

1 en la lista:

`tarjetas:1+3+5+7/2+3+6+7/4+5+6+7` Tres tarjetas con números

## mesa-magica

Una mesa con 2 a 5 cosas en fila; con `:`, dos mesas, «antes» y «después». Cosas: vela, llave, dado, pluma, anillo, bola.

3 en la lista:

`mesa-magica:vela+llave+dado+pluma` Una mesa con vela, llave, dado, pluma · `mesa-magica:vela+llave+dado+pluma:pluma+llave+dado+vela` Dos mesas, antes y después · `mesa-magica:vela+llave+dado+pluma:vela+dado+pluma` Dos mesas, antes y después

## cuerda

Un cordón con los cabos rojos. Solo `lazada-falsa` se deshace al tirar; los otros tres son nudos de verdad (los cruces van alternos). Hay lazada-falsa, nudo-simple, nudo-ocho, nudo-doble.

4 en la lista:

`cuerda:lazada-falsa` Cuerda con un solo cruce · `cuerda:nudo-simple` Cuerda con tres cruces · `cuerda:nudo-ocho` Cuerda con cuatro cruces · `cuerda:nudo-doble` Cuerda con cinco cruces

## folio

`folio:pelota:1` a `folio:pelota:4`: la misma hoja con la pelota cada vez más abajo; en la 4 toca el suelo. `folio:librito`: un librito de hojas que se pasan con el pulgar.

5 en la lista:

`folio:pelota:1` La pelota, arriba del todo · `folio:pelota:2` La pelota, un poco más abajo · `folio:pelota:3` La pelota, cerca del suelo · `folio:pelota:4` La pelota toca el suelo · `folio:librito` Librito de hojas que se pasan con el pulgar

## optico

`optico:taumatropo` (cartón redondo con una jaula y dos hilos) y `optico:zootropo` (tambor con rendijas y una tira de dibujos).

2 en la lista:

`optico:taumatropo` Cartón redondo con una jaula y dos hilos · `optico:zootropo` Tambor con rendijas y una tira de dibujos

## manos

Sombras hechas con las manos: pajaro, conejo, perro, elefante.

4 en la lista:

`manos:pajaro` Con dos alas abiertas · `manos:conejo` Con dos orejas largas · `manos:perro` Con el hocico abierto · `manos:elefante` Con una trompa que cuelga

## hechizo

Objetos sueltos de cuento, corrientes y sin dueño: aros-altos, barril, cuerno, huevo-de-oro, lampara-de-aceite, rabano, sombrero-de-pico.

7 en la lista:

`hechizo:aros-altos` Tres aros en lo alto de tres postes · `hechizo:barril` Barril · `hechizo:cuerno` Cuerno para soplar · `hechizo:huevo-de-oro` Huevo dorado con adornos · `hechizo:lampara-de-aceite` Lámpara de aceite antigua · `hechizo:rabano` Rábano · `hechizo:sombrero-de-pico` Sombrero de pico con estrellas

## mapa-espana

Mapa de España con lo que se pide en rosa y Canarias en su recuadro:
- `mapa-espana:andalucia` — una comunidad (varias con `+`: `mapa-espana:galicia+asturias`).
- `mapa-espana:provincia/sevilla`, `mapa-espana:ciudad/bilbao` (un punto), `mapa-espana:rio/ebro`, `mapa-espana:cordillera/pirineos`, `mapa-espana:mar/mar-cantabrico`.
- `mapa-espana:isla/tenerife` — su archipiélago de cerca, con la isla en rosa.
- Mudos: `mapa-espana:comunidades` y `mapa-espana:provincias`.

157 en la lista:

**Mudos**: `mapa-espana:comunidades` Mapa mudo de comunidades · `mapa-espana:provincias` Mapa mudo de provincias

**Comunidades y ciudades autónomas**: `mapa-espana:andalucia` Andalucía · `mapa-espana:aragon` Aragón · `mapa-espana:asturias` Asturias · `mapa-espana:canarias` Canarias · `mapa-espana:cantabria` Cantabria · `mapa-espana:castilla-la-mancha` Castilla-La Mancha · `mapa-espana:castilla-y-leon` Castilla y León · `mapa-espana:cataluna` Cataluña · `mapa-espana:ceuta` Ceuta · `mapa-espana:comunidad-valenciana` Comunidad Valenciana · `mapa-espana:extremadura` Extremadura · `mapa-espana:galicia` Galicia · `mapa-espana:islas-baleares` Islas Baleares · `mapa-espana:la-rioja` La Rioja · `mapa-espana:madrid` Madrid · `mapa-espana:melilla` Melilla · `mapa-espana:murcia` Murcia · `mapa-espana:navarra` Navarra · `mapa-espana:pais-vasco` País Vasco

**Provincias**: `mapa-espana:provincia/a-coruna` A Coruña · `mapa-espana:provincia/alava` Álava · `mapa-espana:provincia/albacete` Albacete · `mapa-espana:provincia/alicante` Alicante · `mapa-espana:provincia/almeria` Almería · `mapa-espana:provincia/asturias` Asturias · `mapa-espana:provincia/avila` Ávila · `mapa-espana:provincia/badajoz` Badajoz · `mapa-espana:provincia/barcelona` Barcelona · `mapa-espana:provincia/bizkaia` Bizkaia · `mapa-espana:provincia/burgos` Burgos · `mapa-espana:provincia/caceres` Cáceres · `mapa-espana:provincia/cadiz` Cádiz · `mapa-espana:provincia/cantabria` Cantabria · `mapa-espana:provincia/castellon` Castellón · `mapa-espana:provincia/ciudad-real` Ciudad Real · `mapa-espana:provincia/cordoba` Córdoba · `mapa-espana:provincia/cuenca` Cuenca · `mapa-espana:provincia/gipuzkoa` Gipuzkoa · `mapa-espana:provincia/girona` Girona · `mapa-espana:provincia/granada` Granada · `mapa-espana:provincia/guadalajara` Guadalajara · `mapa-espana:provincia/huelva` Huelva · `mapa-espana:provincia/huesca` Huesca · `mapa-espana:provincia/islas-baleares` Islas Baleares · `mapa-espana:provincia/jaen` Jaén · `mapa-espana:provincia/la-rioja` La Rioja · `mapa-espana:provincia/las-palmas` Las Palmas · `mapa-espana:provincia/leon` León · `mapa-espana:provincia/lleida` Lleida · `mapa-espana:provincia/lugo` Lugo · `mapa-espana:provincia/madrid` Madrid · `mapa-espana:provincia/malaga` Málaga · `mapa-espana:provincia/murcia` Murcia · `mapa-espana:provincia/navarra` Navarra · `mapa-espana:provincia/ourense` Ourense · `mapa-espana:provincia/palencia` Palencia · `mapa-espana:provincia/pontevedra` Pontevedra · `mapa-espana:provincia/salamanca` Salamanca · `mapa-espana:provincia/santa-cruz-de-tenerife` Santa Cruz de Tenerife · `mapa-espana:provincia/segovia` Segovia · `mapa-espana:provincia/sevilla` Sevilla · `mapa-espana:provincia/soria` Soria · `mapa-espana:provincia/tarragona` Tarragona · `mapa-espana:provincia/teruel` Teruel · `mapa-espana:provincia/toledo` Toledo · `mapa-espana:provincia/valencia` Valencia · `mapa-espana:provincia/valladolid` Valladolid · `mapa-espana:provincia/zamora` Zamora · `mapa-espana:provincia/zaragoza` Zaragoza

**Ciudades**: `mapa-espana:ciudad/a-coruna` A Coruña · `mapa-espana:ciudad/albacete` Albacete · `mapa-espana:ciudad/alicante` Alicante · `mapa-espana:ciudad/almeria` Almería · `mapa-espana:ciudad/avila` Ávila · `mapa-espana:ciudad/badajoz` Badajoz · `mapa-espana:ciudad/barcelona` Barcelona · `mapa-espana:ciudad/bilbao` Bilbao · `mapa-espana:ciudad/burgos` Burgos · `mapa-espana:ciudad/caceres` Cáceres · `mapa-espana:ciudad/cadiz` Cádiz · `mapa-espana:ciudad/cartagena` Cartagena · `mapa-espana:ciudad/castellon` Castellón · `mapa-espana:ciudad/ceuta` Ceuta · `mapa-espana:ciudad/ciudad-real` Ciudad Real · `mapa-espana:ciudad/cordoba` Córdoba · `mapa-espana:ciudad/cuenca` Cuenca · `mapa-espana:ciudad/gijon` Gijón · `mapa-espana:ciudad/girona` Girona · `mapa-espana:ciudad/granada` Granada · `mapa-espana:ciudad/guadalajara` Guadalajara · `mapa-espana:ciudad/huelva` Huelva · `mapa-espana:ciudad/huesca` Huesca · `mapa-espana:ciudad/jaen` Jaén · `mapa-espana:ciudad/las-palmas-de-gran-canaria` Las Palmas de Gran Canaria · `mapa-espana:ciudad/leon` León · `mapa-espana:ciudad/lleida` Lleida · `mapa-espana:ciudad/logrono` Logroño · `mapa-espana:ciudad/lugo` Lugo · `mapa-espana:ciudad/madrid` Madrid · `mapa-espana:ciudad/malaga` Málaga · `mapa-espana:ciudad/melilla` Melilla · `mapa-espana:ciudad/merida` Mérida · `mapa-espana:ciudad/murcia` Murcia · `mapa-espana:ciudad/ourense` Ourense · `mapa-espana:ciudad/oviedo` Oviedo · `mapa-espana:ciudad/palencia` Palencia · `mapa-espana:ciudad/palma-de-mallorca` Palma de Mallorca · `mapa-espana:ciudad/pamplona` Pamplona · `mapa-espana:ciudad/pontevedra` Pontevedra · `mapa-espana:ciudad/salamanca` Salamanca · `mapa-espana:ciudad/san-sebastian` San Sebastián · `mapa-espana:ciudad/santa-cruz-de-tenerife` Santa Cruz de Tenerife · `mapa-espana:ciudad/santander` Santander · `mapa-espana:ciudad/santiago-de-compostela` Santiago de Compostela · `mapa-espana:ciudad/segovia` Segovia · `mapa-espana:ciudad/sevilla` Sevilla · `mapa-espana:ciudad/soria` Soria · `mapa-espana:ciudad/tarragona` Tarragona · `mapa-espana:ciudad/teruel` Teruel · `mapa-espana:ciudad/toledo` Toledo · `mapa-espana:ciudad/valencia` Valencia · `mapa-espana:ciudad/valladolid` Valladolid · `mapa-espana:ciudad/vitoria` Vitoria · `mapa-espana:ciudad/zamora` Zamora · `mapa-espana:ciudad/zaragoza` Zaragoza

**Ríos**: `mapa-espana:rio/duero` Duero · `mapa-espana:rio/ebro` Ebro · `mapa-espana:rio/guadalquivir` Guadalquivir · `mapa-espana:rio/guadiana` Guadiana · `mapa-espana:rio/jucar` Júcar · `mapa-espana:rio/mino` Miño · `mapa-espana:rio/segura` Segura · `mapa-espana:rio/tajo` Tajo · `mapa-espana:rio/turia` Turia

**Cordilleras**: `mapa-espana:cordillera/cordillera-cantabrica` Cordillera Cantábrica · `mapa-espana:cordillera/cordilleras-beticas` Cordilleras Béticas · `mapa-espana:cordillera/montes-de-toledo` Montes de Toledo · `mapa-espana:cordillera/pirineos` Pirineos · `mapa-espana:cordillera/sierra-morena` Sierra Morena · `mapa-espana:cordillera/sistema-central` Sistema Central · `mapa-espana:cordillera/sistema-iberico` Sistema Ibérico

**Mares**: `mapa-espana:mar/mar-cantabrico` Mar Cantábrico · `mapa-espana:mar/mar-mediterraneo` Mar Mediterráneo · `mapa-espana:mar/oceano-atlantico` Océano Atlántico

**Islas**: `mapa-espana:isla/el-hierro` El Hierro · `mapa-espana:isla/formentera` Formentera · `mapa-espana:isla/fuerteventura` Fuerteventura · `mapa-espana:isla/gran-canaria` Gran Canaria · `mapa-espana:isla/ibiza` Ibiza · `mapa-espana:isla/la-gomera` La Gomera · `mapa-espana:isla/la-palma` La Palma · `mapa-espana:isla/lanzarote` Lanzarote · `mapa-espana:isla/mallorca` Mallorca · `mapa-espana:isla/menorca` Menorca · `mapa-espana:isla/tenerife` Tenerife

## mapa-mundo

`mapa-mundo:<código de país>`: mapa de el mundo entero con ese país en rosa (los pequeños llevan un aro). Varios a la vez: `mapa-mundo:al+de`. Sin resaltar: `mapa-mundo:mudo`. Para países pequeños es mejor el mapa de su continente.

183 en la lista:

`mapa-mundo:mudo` Mapa mudo · `mapa-mundo:al` Albania · `mapa-mundo:de` Alemania · `mapa-mundo:ad` Andorra · `mapa-mundo:at` Austria · `mapa-mundo:be` Bélgica · `mapa-mundo:by` Bielorrusia · `mapa-mundo:ba` Bosnia y Herzegovina · `mapa-mundo:bg` Bulgaria · `mapa-mundo:cy` Chipre · `mapa-mundo:hr` Croacia · `mapa-mundo:dk` Dinamarca · `mapa-mundo:sk` Eslovaquia · `mapa-mundo:si` Eslovenia · `mapa-mundo:es` España · `mapa-mundo:ee` Estonia · `mapa-mundo:fi` Finlandia · `mapa-mundo:fr` Francia · `mapa-mundo:gr` Grecia · `mapa-mundo:hu` Hungría · `mapa-mundo:ie` Irlanda · `mapa-mundo:is` Islandia · `mapa-mundo:it` Italia · `mapa-mundo:lv` Letonia · `mapa-mundo:lt` Lituania · `mapa-mundo:lu` Luxemburgo · `mapa-mundo:mk` Macedonia del Norte · `mapa-mundo:mt` Malta · `mapa-mundo:md` Moldavia · `mapa-mundo:me` Montenegro · `mapa-mundo:no` Noruega · `mapa-mundo:nl` Países Bajos · `mapa-mundo:pl` Polonia · `mapa-mundo:pt` Portugal · `mapa-mundo:gb` Reino Unido · `mapa-mundo:cz` República Checa · `mapa-mundo:ro` Rumanía · `mapa-mundo:ru` Rusia · `mapa-mundo:se` Suecia · `mapa-mundo:ch` Suiza · `mapa-mundo:ua` Ucrania · `mapa-mundo:af` Afganistán · `mapa-mundo:sa` Arabia Saudí · `mapa-mundo:am` Armenia · `mapa-mundo:az` Azerbaiyán · `mapa-mundo:bd` Bangladés · `mapa-mundo:bh` Baréin · `mapa-mundo:bn` Brunéi · `mapa-mundo:bt` Bután · `mapa-mundo:kh` Camboya · `mapa-mundo:qa` Catar · `mapa-mundo:cn` China · `mapa-mundo:kp` Corea del Norte · `mapa-mundo:kr` Corea del Sur · `mapa-mundo:ae` Emiratos Árabes Unidos · `mapa-mundo:ph` Filipinas · `mapa-mundo:ge` Georgia · `mapa-mundo:in` India · `mapa-mundo:id` Indonesia · `mapa-mundo:iq` Irak · `mapa-mundo:ir` Irán · `mapa-mundo:jp` Japón · `mapa-mundo:jo` Jordania · `mapa-mundo:kz` Kazajistán · `mapa-mundo:kg` Kirguistán · `mapa-mundo:kw` Kuwait · `mapa-mundo:la` Laos · `mapa-mundo:lb` Líbano · `mapa-mundo:my` Malasia · `mapa-mundo:mv` Maldivas · `mapa-mundo:mn` Mongolia · `mapa-mundo:mm` Myanmar · `mapa-mundo:np` Nepal · `mapa-mundo:om` Omán · `mapa-mundo:pk` Pakistán · `mapa-mundo:sg` Singapur · `mapa-mundo:lk` Sri Lanka · `mapa-mundo:th` Tailandia · `mapa-mundo:tj` Tayikistán · `mapa-mundo:tl` Timor Oriental · `mapa-mundo:tm` Turkmenistán · `mapa-mundo:tr` Turquía · `mapa-mundo:uz` Uzbekistán · `mapa-mundo:vn` Vietnam · `mapa-mundo:ye` Yemen · `mapa-mundo:ao` Angola · `mapa-mundo:dz` Argelia · `mapa-mundo:bj` Benín · `mapa-mundo:bw` Botsuana · `mapa-mundo:bf` Burkina Faso · `mapa-mundo:bi` Burundi · `mapa-mundo:cv` Cabo Verde · `mapa-mundo:cm` Camerún · `mapa-mundo:td` Chad · `mapa-mundo:km` Comoras · `mapa-mundo:ci` Costa de Marfil · `mapa-mundo:eg` Egipto · `mapa-mundo:er` Eritrea · `mapa-mundo:sz` Esuatini · `mapa-mundo:et` Etiopía · `mapa-mundo:ga` Gabón · `mapa-mundo:gm` Gambia · `mapa-mundo:gh` Ghana · `mapa-mundo:gn` Guinea · `mapa-mundo:gq` Guinea Ecuatorial · `mapa-mundo:gw` Guinea-Bisáu · `mapa-mundo:ke` Kenia · `mapa-mundo:ls` Lesoto · `mapa-mundo:lr` Liberia · `mapa-mundo:ly` Libia · `mapa-mundo:mg` Madagascar · `mapa-mundo:mw` Malaui · `mapa-mundo:ml` Mali · `mapa-mundo:ma` Marruecos · `mapa-mundo:mu` Mauricio · `mapa-mundo:mr` Mauritania · `mapa-mundo:mz` Mozambique · `mapa-mundo:na` Namibia · `mapa-mundo:ne` Níger · `mapa-mundo:ng` Nigeria · `mapa-mundo:cf` República Centroafricana · `mapa-mundo:cg` República del Congo · `mapa-mundo:cd` República Democrática del Congo · `mapa-mundo:rw` Ruanda · `mapa-mundo:st` Santo Tomé y Príncipe · `mapa-mundo:sn` Senegal · `mapa-mundo:sc` Seychelles · `mapa-mundo:sl` Sierra Leona · `mapa-mundo:so` Somalia · `mapa-mundo:za` Sudáfrica · `mapa-mundo:sd` Sudán · `mapa-mundo:ss` Sudán del Sur · `mapa-mundo:tz` Tanzania · `mapa-mundo:tg` Togo · `mapa-mundo:tn` Túnez · `mapa-mundo:ug` Uganda · `mapa-mundo:dj` Yibuti · `mapa-mundo:zm` Zambia · `mapa-mundo:zw` Zimbabue · `mapa-mundo:ag` Antigua y Barbuda · `mapa-mundo:ar` Argentina · `mapa-mundo:bs` Bahamas · `mapa-mundo:bb` Barbados · `mapa-mundo:bz` Belice · `mapa-mundo:bo` Bolivia · `mapa-mundo:br` Brasil · `mapa-mundo:ca` Canadá · `mapa-mundo:cl` Chile · `mapa-mundo:co` Colombia · `mapa-mundo:cr` Costa Rica · `mapa-mundo:cu` Cuba · `mapa-mundo:dm` Dominica · `mapa-mundo:ec` Ecuador · `mapa-mundo:sv` El Salvador · `mapa-mundo:us` Estados Unidos · `mapa-mundo:gd` Granada · `mapa-mundo:gt` Guatemala · `mapa-mundo:gy` Guyana · `mapa-mundo:ht` Haití · `mapa-mundo:hn` Honduras · `mapa-mundo:jm` Jamaica · `mapa-mundo:mx` México · `mapa-mundo:ni` Nicaragua · `mapa-mundo:pa` Panamá · `mapa-mundo:py` Paraguay · `mapa-mundo:pe` Perú · `mapa-mundo:do` República Dominicana · `mapa-mundo:kn` San Cristóbal y Nieves · `mapa-mundo:vc` San Vicente y las Granadinas · `mapa-mundo:lc` Santa Lucía · `mapa-mundo:sr` Surinam · `mapa-mundo:tt` Trinidad y Tobago · `mapa-mundo:uy` Uruguay · `mapa-mundo:ve` Venezuela · `mapa-mundo:au` Australia · `mapa-mundo:fj` Fiyi · `mapa-mundo:sb` Islas Salomón · `mapa-mundo:nz` Nueva Zelanda · `mapa-mundo:pw` Palaos · `mapa-mundo:pg` Papúa Nueva Guinea · `mapa-mundo:ws` Samoa · `mapa-mundo:to` Tonga · `mapa-mundo:vu` Vanuatu

## mapa-europa

`mapa-europa:<código de país>`: mapa de Europa con ese país en rosa (los pequeños llevan un aro). Varios a la vez: `mapa-europa:al+de`. Sin resaltar: `mapa-europa:mudo`.

46 en la lista:

`mapa-europa:mudo` Mapa mudo · `mapa-europa:al` Albania · `mapa-europa:de` Alemania · `mapa-europa:ad` Andorra · `mapa-europa:at` Austria · `mapa-europa:be` Bélgica · `mapa-europa:by` Bielorrusia · `mapa-europa:ba` Bosnia y Herzegovina · `mapa-europa:bg` Bulgaria · `mapa-europa:cy` Chipre · `mapa-europa:va` Ciudad del Vaticano · `mapa-europa:hr` Croacia · `mapa-europa:dk` Dinamarca · `mapa-europa:sk` Eslovaquia · `mapa-europa:si` Eslovenia · `mapa-europa:es` España · `mapa-europa:ee` Estonia · `mapa-europa:fi` Finlandia · `mapa-europa:fr` Francia · `mapa-europa:gr` Grecia · `mapa-europa:hu` Hungría · `mapa-europa:ie` Irlanda · `mapa-europa:is` Islandia · `mapa-europa:it` Italia · `mapa-europa:lv` Letonia · `mapa-europa:li` Liechtenstein · `mapa-europa:lt` Lituania · `mapa-europa:lu` Luxemburgo · `mapa-europa:mk` Macedonia del Norte · `mapa-europa:mt` Malta · `mapa-europa:md` Moldavia · `mapa-europa:mc` Mónaco · `mapa-europa:me` Montenegro · `mapa-europa:no` Noruega · `mapa-europa:nl` Países Bajos · `mapa-europa:pl` Polonia · `mapa-europa:pt` Portugal · `mapa-europa:gb` Reino Unido · `mapa-europa:cz` República Checa · `mapa-europa:ro` Rumanía · `mapa-europa:ru` Rusia · `mapa-europa:sm` San Marino · `mapa-europa:se` Suecia · `mapa-europa:ch` Suiza · `mapa-europa:ua` Ucrania · `mapa-europa:tr` Turquía

## mapa-africa

`mapa-africa:<código de país>`: mapa de África con ese país en rosa (los pequeños llevan un aro). Varios a la vez: `mapa-africa:ao+dz`. Sin resaltar: `mapa-africa:mudo`.

55 en la lista:

`mapa-africa:mudo` Mapa mudo · `mapa-africa:ao` Angola · `mapa-africa:dz` Argelia · `mapa-africa:bj` Benín · `mapa-africa:bw` Botsuana · `mapa-africa:bf` Burkina Faso · `mapa-africa:bi` Burundi · `mapa-africa:cv` Cabo Verde · `mapa-africa:cm` Camerún · `mapa-africa:td` Chad · `mapa-africa:km` Comoras · `mapa-africa:ci` Costa de Marfil · `mapa-africa:eg` Egipto · `mapa-africa:er` Eritrea · `mapa-africa:sz` Esuatini · `mapa-africa:et` Etiopía · `mapa-africa:ga` Gabón · `mapa-africa:gm` Gambia · `mapa-africa:gh` Ghana · `mapa-africa:gn` Guinea · `mapa-africa:gq` Guinea Ecuatorial · `mapa-africa:gw` Guinea-Bisáu · `mapa-africa:ke` Kenia · `mapa-africa:ls` Lesoto · `mapa-africa:lr` Liberia · `mapa-africa:ly` Libia · `mapa-africa:mg` Madagascar · `mapa-africa:mw` Malaui · `mapa-africa:ml` Mali · `mapa-africa:ma` Marruecos · `mapa-africa:mu` Mauricio · `mapa-africa:mr` Mauritania · `mapa-africa:mz` Mozambique · `mapa-africa:na` Namibia · `mapa-africa:ne` Níger · `mapa-africa:ng` Nigeria · `mapa-africa:cf` República Centroafricana · `mapa-africa:cg` República del Congo · `mapa-africa:cd` República Democrática del Congo · `mapa-africa:rw` Ruanda · `mapa-africa:st` Santo Tomé y Príncipe · `mapa-africa:sn` Senegal · `mapa-africa:sc` Seychelles · `mapa-africa:sl` Sierra Leona · `mapa-africa:so` Somalia · `mapa-africa:za` Sudáfrica · `mapa-africa:sd` Sudán · `mapa-africa:ss` Sudán del Sur · `mapa-africa:tz` Tanzania · `mapa-africa:tg` Togo · `mapa-africa:tn` Túnez · `mapa-africa:ug` Uganda · `mapa-africa:dj` Yibuti · `mapa-africa:zm` Zambia · `mapa-africa:zw` Zimbabue

## mapa-asia

`mapa-asia:<código de país>`: mapa de Asia con ese país en rosa (los pequeños llevan un aro). Varios a la vez: `mapa-asia:ru+af`. Sin resaltar: `mapa-asia:mudo`.

46 en la lista:

`mapa-asia:mudo` Mapa mudo · `mapa-asia:ru` Rusia · `mapa-asia:af` Afganistán · `mapa-asia:sa` Arabia Saudí · `mapa-asia:am` Armenia · `mapa-asia:az` Azerbaiyán · `mapa-asia:bd` Bangladés · `mapa-asia:bh` Baréin · `mapa-asia:bn` Brunéi · `mapa-asia:bt` Bután · `mapa-asia:kh` Camboya · `mapa-asia:qa` Catar · `mapa-asia:cn` China · `mapa-asia:kp` Corea del Norte · `mapa-asia:kr` Corea del Sur · `mapa-asia:ae` Emiratos Árabes Unidos · `mapa-asia:ph` Filipinas · `mapa-asia:ge` Georgia · `mapa-asia:in` India · `mapa-asia:id` Indonesia · `mapa-asia:iq` Irak · `mapa-asia:ir` Irán · `mapa-asia:jp` Japón · `mapa-asia:jo` Jordania · `mapa-asia:kz` Kazajistán · `mapa-asia:kg` Kirguistán · `mapa-asia:kw` Kuwait · `mapa-asia:la` Laos · `mapa-asia:lb` Líbano · `mapa-asia:my` Malasia · `mapa-asia:mv` Maldivas · `mapa-asia:mn` Mongolia · `mapa-asia:mm` Myanmar · `mapa-asia:np` Nepal · `mapa-asia:om` Omán · `mapa-asia:pk` Pakistán · `mapa-asia:sg` Singapur · `mapa-asia:lk` Sri Lanka · `mapa-asia:th` Tailandia · `mapa-asia:tj` Tayikistán · `mapa-asia:tl` Timor Oriental · `mapa-asia:tm` Turkmenistán · `mapa-asia:tr` Turquía · `mapa-asia:uz` Uzbekistán · `mapa-asia:vn` Vietnam · `mapa-asia:ye` Yemen

## mapa-america

`mapa-america:<código de país>`: mapa de América con ese país en rosa (los pequeños llevan un aro). Varios a la vez: `mapa-america:ag+ar`. Sin resaltar: `mapa-america:mudo`.

36 en la lista:

`mapa-america:mudo` Mapa mudo · `mapa-america:ag` Antigua y Barbuda · `mapa-america:ar` Argentina · `mapa-america:bs` Bahamas · `mapa-america:bb` Barbados · `mapa-america:bz` Belice · `mapa-america:bo` Bolivia · `mapa-america:br` Brasil · `mapa-america:ca` Canadá · `mapa-america:cl` Chile · `mapa-america:co` Colombia · `mapa-america:cr` Costa Rica · `mapa-america:cu` Cuba · `mapa-america:dm` Dominica · `mapa-america:ec` Ecuador · `mapa-america:sv` El Salvador · `mapa-america:us` Estados Unidos · `mapa-america:gd` Granada · `mapa-america:gt` Guatemala · `mapa-america:gy` Guyana · `mapa-america:ht` Haití · `mapa-america:hn` Honduras · `mapa-america:jm` Jamaica · `mapa-america:mx` México · `mapa-america:ni` Nicaragua · `mapa-america:pa` Panamá · `mapa-america:py` Paraguay · `mapa-america:pe` Perú · `mapa-america:do` República Dominicana · `mapa-america:kn` San Cristóbal y Nieves · `mapa-america:vc` San Vicente y las Granadinas · `mapa-america:lc` Santa Lucía · `mapa-america:sr` Surinam · `mapa-america:tt` Trinidad y Tobago · `mapa-america:uy` Uruguay · `mapa-america:ve` Venezuela

## mapa-oceania

`mapa-oceania:<código de país>`: mapa de Oceanía con ese país en rosa (los pequeños llevan un aro). Varios a la vez: `mapa-oceania:au+fj`. Sin resaltar: `mapa-oceania:mudo`.

14 en la lista:

`mapa-oceania:mudo` Mapa mudo · `mapa-oceania:au` Australia · `mapa-oceania:fj` Fiyi · `mapa-oceania:mh` Islas Marshall · `mapa-oceania:sb` Islas Salomón · `mapa-oceania:fm` Micronesia · `mapa-oceania:nr` Nauru · `mapa-oceania:nz` Nueva Zelanda · `mapa-oceania:pw` Palaos · `mapa-oceania:pg` Papúa Nueva Guinea · `mapa-oceania:ws` Samoa · `mapa-oceania:to` Tonga · `mapa-oceania:tv` Tuvalu · `mapa-oceania:vu` Vanuatu

## continentes

`continentes:<cuál>`: mapa del mundo con un continente en rosa (`europa`, `asia`, `africa`, `america`, `oceania`, `antartida`) o un océano en azul fuerte (`oceano-atlantico`…). `continentes:colores` los pinta todos de distinto color, sin rótulos.

13 en la lista:

`continentes:mudo` Mapa mudo · `continentes:colores` Los continentes, cada uno de un color · `continentes:europa` Europa · `continentes:asia` Asia · `continentes:africa` África · `continentes:america` América · `continentes:oceania` Oceanía · `continentes:antartida` Antártida · `continentes:oceano-atlantico` Océano Atlántico · `continentes:oceano-indico` Océano Índico · `continentes:oceano-pacifico` Océano Pacífico · `continentes:oceano-artico` Océano Ártico · `continentes:oceano-antartico` Océano Antártico

## forma-pais

`forma-pais:<código>`: la silueta de un país, sola, sin islas lejanas ni territorios de ultramar. Para España usa `mapa-espana:mudo`.

40 en la lista:

`forma-pais:it` Italia · `forma-pais:pt` Portugal · `forma-pais:fr` Francia · `forma-pais:gb` Reino Unido · `forma-pais:ie` Irlanda · `forma-pais:gr` Grecia · `forma-pais:de` Alemania · `forma-pais:no` Noruega · `forma-pais:se` Suecia · `forma-pais:fi` Finlandia · `forma-pais:pl` Polonia · `forma-pais:is` Islandia · `forma-pais:tr` Turquía · `forma-pais:cl` Chile · `forma-pais:ar` Argentina · `forma-pais:br` Brasil · `forma-pais:mx` México · `forma-pais:cu` Cuba · `forma-pais:pe` Perú · `forma-pais:co` Colombia · `forma-pais:ve` Venezuela · `forma-pais:bo` Bolivia · `forma-pais:ca` Canadá · `forma-pais:us` Estados Unidos · `forma-pais:au` Australia · `forma-pais:nz` Nueva Zelanda · `forma-pais:jp` Japón · `forma-pais:in` India · `forma-pais:cn` China · `forma-pais:vn` Vietnam · `forma-pais:th` Tailandia · `forma-pais:ph` Filipinas · `forma-pais:lk` Sri Lanka · `forma-pais:mg` Madagascar · `forma-pais:eg` Egipto · `forma-pais:za` Sudáfrica · `forma-pais:so` Somalia · `forma-pais:ml` Mali · `forma-pais:ng` Nigeria · `forma-pais:ke` Kenia

## recta

`recta:DESDE..HASTA:PASO:MARCA`, con una interrogación en la marca (`recta:0..10:1:7`, `recta:-5..5:1:-3`, `recta:0..1:0.1:0.7`, `recta:0..100:10:35`). De 2 a 20 pasos. La marca puede caer entre dos rayas. Escribe el número de cada raya si caben (si no, de dos en dos o de cinco en cinco), menos el de la marca. Con `:extremos` al final, solo los números de los extremos. Fracciones: `recta:0..1:1/4:3/4` (se escriben solo 0, 1, 2…). Salto: `recta:0..10:1:3+4` dibuja un salto de 3 a 7.

13 en la lista:

`recta:0..10:1:7` Recta numérica · `recta:0..10:1:4:extremos` Recta numérica · `recta:0..20:1:13` Recta numérica · `recta:0..100:10:60` Recta numérica · `recta:0..100:10:35` Recta numérica · `recta:-5..5:1:-3` Recta numérica · `recta:-10..10:1:4` Recta numérica · `recta:0..1:0.1:0.7` Recta numérica · `recta:0..1:1/4:3/4` Recta numérica · `recta:0..2:1/3:4/3` Recta numérica · `recta:0..10:1:3+4` Recta numérica · `recta:0..10:1:9-5` Recta numérica · `recta:20..40:5:30` Recta numérica

## regla

`regla:<objeto>:L`: el objeto mide L centímetros desde el 0 (de 2 a 15; medios con `.5`; milímetros con `.3`). `regla:lapiz:2-9`: empieza en el 2 y acaba en el 9 (mide 7). Objetos: lapiz, pincel, gusano, cinta, tornillo.

12 en la lista:

`regla:lapiz:7` Lápiz · `regla:lapiz:10` Lápiz · `regla:lapiz:4.5` Lápiz · `regla:pincel:12` Pincel · `regla:pincel:8` Pincel · `regla:gusano:5` Gusano · `regla:gusano:3` Gusano · `regla:cinta:9` Cinta · `regla:cinta:6.5` Cinta · `regla:tornillo:4` Tornillo · `regla:lapiz:2-9` Lápiz · `regla:gusano:3-8` Gusano

## termometro

`termometro:G` de -20 a 50 grados (escala de 10 en 10, con una raya cada 2 y otra más larga cada 10). Mejor números pares o acabados en 5 para que se lean bien.

9 en la lista:

`termometro:25` Termómetro a 25 grados · `termometro:10` Termómetro a 10 grados · `termometro:0` Termómetro a 0 grados · `termometro:-10` Termómetro a -10 grados · `termometro:-4` Termómetro a -4 grados · `termometro:36` Termómetro a 36 grados · `termometro:18` Termómetro a 18 grados · `termometro:40` Termómetro a 40 grados · `termometro:5` Termómetro a 5 grados

## balanza

`balanza:<izquierda>:<signo>:<derecha>`; signo: `igual` (en equilibrio), `mas` (pesa más la izquierda) o `menos` (pesa más la derecha). En cada plato, cosas con `+`: pesas con su número (`5`, de 1 a 99) o cubo, bola, estrella, triangulo, manzana; `3x` delante repite (`balanza:3xcubo:igual:6`). Hasta 6 cosas por plato. Si solo hay pesas, el signo tiene que ser verdad.

9 en la lista:

`balanza:3xcubo:igual:6` Balanza de platos · `balanza:manzana:igual:2+1` Balanza de platos · `balanza:cubo+cubo:igual:bola` Balanza de platos · `balanza:bola:igual:3xestrella` Balanza de platos · `balanza:5:mas:3` Balanza de platos · `balanza:4+2:menos:9` Balanza de platos · `balanza:manzana:mas:bola` Balanza de platos · `balanza:cubo+2:igual:7` Balanza de platos · `balanza:2xtriangulo:menos:bola` Balanza de platos

## dinero

Monedas y billetes con `+`: `dinero:2e+50c+20c`, `dinero:3x10c+5e`. Monedas: 1c, 2c, 5c, 10c, 20c, 50c, 1e, 2e. Billetes: 5e, 10e, 20e, 50e, 100e, 200e. Hasta 12 piezas. Son dibujos sencillos, no copias.

24 en la lista:

`dinero:1c` Moneda de 1 céntimo · `dinero:2c` Moneda de 2 céntimos · `dinero:5c` Moneda de 5 céntimos · `dinero:10c` Moneda de 10 céntimos · `dinero:20c` Moneda de 20 céntimos · `dinero:50c` Moneda de 50 céntimos · `dinero:1e` Moneda de 1 euro · `dinero:2e` Moneda de 2 euros · `dinero:5e` Billete de 5 euros · `dinero:10e` Billete de 10 euros · `dinero:20e` Billete de 20 euros · `dinero:50e` Billete de 50 euros · `dinero:100e` Billete de 100 euros · `dinero:200e` Billete de 200 euros · `dinero:1e+50c` Monedas y billetes · `dinero:2e+1e+20c` Monedas y billetes · `dinero:50c+20c+10c` Monedas y billetes · `dinero:5e+2e` Monedas y billetes · `dinero:10e+5e+1e` Monedas y billetes · `dinero:20e+10e+2e+2e+50c` Monedas y billetes · `dinero:3x10c+5c` Monedas y billetes · `dinero:4x50c` Monedas y billetes · `dinero:5c+2c+1c` Monedas y billetes · `dinero:50e+20e+20e` Monedas y billetes

## bloques

`bloques:N` de 1 a 999: placas de cien (azules), barras de diez (verdes) y cubitos sueltos (amarillos). `bloques:H-D-U` permite poner más de nueve de algo (`bloques:0-3-14`, hasta 9-15-15).

13 en la lista:

`bloques:7` Bloques de cien, de diez y de uno · `bloques:10` Bloques de cien, de diez y de uno · `bloques:23` Bloques de cien, de diez y de uno · `bloques:45` Bloques de cien, de diez y de uno · `bloques:60` Bloques de cien, de diez y de uno · `bloques:99` Bloques de cien, de diez y de uno · `bloques:100` Bloques de cien, de diez y de uno · `bloques:124` Bloques de cien, de diez y de uno · `bloques:206` Bloques de cien, de diez y de uno · `bloques:350` Bloques de cien, de diez y de uno · `bloques:432` Bloques de cien, de diez y de uno · `bloques:999` Bloques de cien, de diez y de uno · `bloques:0-3-14` Bloques de cien, de diez y de uno

## dados

`dados:5`, `dados:3-6` o hasta cuatro dados `dados:1-2-3-4` (cada uno de 1 a 6).

14 en la lista:

`dados:1` Dado con 1 · `dados:2` Dado con 2 · `dados:3` Dado con 3 · `dados:4` Dado con 4 · `dados:5` Dado con 5 · `dados:6` Dado con 6 · `dados:1-1` Dados con 1, 1 · `dados:3-4` Dados con 3, 4 · `dados:6-5` Dados con 6, 5 · `dados:2-6` Dados con 2, 6 · `dados:6-6` Dados con 6, 6 · `dados:1-3-5` Dados con 1, 3, 5 · `dados:4-4-4` Dados con 4, 4, 4 · `dados:2-3-5-6` Dados con 2, 3, 5, 6

## domino

`domino:A-B` con A y B de 0 a 6 (vale hasta 9). `domino:3-5+5-2` pone varias fichas seguidas (hasta 3).

7 en la lista:

`domino:3-5` Ficha de dominó 3-5 · `domino:6-6` Ficha de dominó 6-6 · `domino:0-4` Ficha de dominó 0-4 · `domino:1-2` Ficha de dominó 1-2 · `domino:6-3` Ficha de dominó 6-3 · `domino:0-0` Ficha de dominó 0-0 · `domino:3-5+5-2` Ficha de dominó 3-5, 5-2

## abaco

`abaco:N` de 0 a 9999, con las letras U, D, C (y UM si N pasa de 999). Para fijar las varillas: `abaco:0345` dibuja cuatro. Cada varilla, de 0 a 9 bolas.

9 en la lista:

`abaco:003` Ábaco · `abaco:025` Ábaco · `abaco:040` Ábaco · `abaco:134` Ábaco · `abaco:206` Ábaco · `abaco:530` Ábaco · `abaco:999` Ábaco · `abaco:1352` Ábaco · `abaco:4071` Ábaco

## calendario

`calendario:DIAS:EMPIEZA[:MARCADOS]`: mes de 28 a 31 días que empieza en l, m, x, j, v, s o d; la semana empieza en lunes. MARCADOS: hasta 5 días con `+` (`calendario:30:x:12+15`). No lleva nombre de mes ni año.

6 en la lista:

`calendario:30:l` Hoja de calendario · `calendario:31:x:12` Hoja de calendario · `calendario:30:v:1` Hoja de calendario · `calendario:28:l:14` Hoja de calendario · `calendario:31:d:25` Hoja de calendario · `calendario:30:m:5+12+19` Hoja de calendario

## aparato-musica

Aparatos de música antiguos y modernos, e instrumentos raros (Planeta Compás). `aparato-musica:gramofono` (un aparato antiguo con un disco y una bocina dorada); `aparato-musica:fonografo` (un aparato con un cilindro, una manivela y una bocina); `aparato-musica:fonografo-bocina` (un aparato con un cilindro y una manivela. Está señalada la bocina); `aparato-musica:tocadiscos` (una caja con un plato que gira y un brazo); `aparato-musica:tocadiscos-letras` (un tocadiscos con cuatro partes marcadas con letras); `aparato-musica:caja-musica` (una cajita abierta con una bailarina y una llave); `aparato-musica:caja-musica-dentro` (el interior de una caja de música: un cilindro con púas y un peine de metal. Hay una púa señalada); `aparato-musica:gramola` (un mueble alto con luces de colores, botones y discos dentro); `aparato-musica:casete-lapiz` (una cinta de casete con un lápiz metido en una rueda); `aparato-musica:pianola` (un rollo de papel con agujeros redondos y un agujero muy alargado, señalado); `aparato-musica:theremin` (una caja con una antena recta y otra doblada en forma de lazo, señalada); `aparato-musica:modular` (un aparato lleno de botones, agujeros y cables de colores); `aparato-musica:rejilla` (una rejilla con tres filas: bombo, caja y platillo. En la del bombo hay un golpe cada cuatro casillas); `aparato-musica:rejilla-alterna` (una rejilla con tres filas: bombo, caja y platillo); `aparato-musica:violin-bocina` (un violín sin caja, con una bocina de metal); `aparato-musica:octobajo` (un contrabajo gigante, más alto que dos personas, con un músico subido a una plataforma); `aparato-musica:armonica-cristal` (una fila de cuencos de cristal atravesados por una barra que gira); `aparato-musica:clave` (un instrumento parecido al piano, con dos teclados, uno encima de otro); `aparato-musica:bandoneon` (una caja cuadrada con un fuelle muy largo y botones en los lados); `aparato-musica:hombre-orquesta` (un músico con un bombo a la espalda, platillos, una guitarra y una armónica).

20 en la lista:

`aparato-musica:gramofono` Un aparato antiguo con un disco y una bocina dorada · `aparato-musica:fonografo` Un aparato con un cilindro, una manivela y una bocina · `aparato-musica:fonografo-bocina` Un aparato con un cilindro y una manivela. Está señalada la bocina · `aparato-musica:tocadiscos` Una caja con un plato que gira y un brazo · `aparato-musica:tocadiscos-letras` Un tocadiscos con cuatro partes marcadas con letras · `aparato-musica:caja-musica` Una cajita abierta con una bailarina y una llave · `aparato-musica:caja-musica-dentro` El interior de una caja de música: un cilindro con púas y un peine de metal. Hay una púa señalada · `aparato-musica:gramola` Un mueble alto con luces de colores, botones y discos dentro · `aparato-musica:casete-lapiz` Una cinta de casete con un lápiz metido en una rueda · `aparato-musica:pianola` Un rollo de papel con agujeros redondos y un agujero muy alargado, señalado · `aparato-musica:theremin` Una caja con una antena recta y otra doblada en forma de lazo, señalada · `aparato-musica:modular` Un aparato lleno de botones, agujeros y cables de colores · `aparato-musica:rejilla` Una rejilla con tres filas: bombo, caja y platillo. En la del bombo hay un golpe cada cuatro casillas · `aparato-musica:rejilla-alterna` Una rejilla con tres filas: bombo, caja y platillo · `aparato-musica:violin-bocina` Un violín sin caja, con una bocina de metal · `aparato-musica:octobajo` Un contrabajo gigante, más alto que dos personas, con un músico subido a una plataforma · `aparato-musica:armonica-cristal` Una fila de cuencos de cristal atravesados por una barra que gira · `aparato-musica:clave` Un instrumento parecido al piano, con dos teclados, uno encima de otro · `aparato-musica:bandoneon` Una caja cuadrada con un fuelle muy largo y botones en los lados · `aparato-musica:hombre-orquesta` Un músico con un bombo a la espalda, platillos, una guitarra y una armónica

## danza

Bailes y fiestas con música de España y del mundo (Planeta Compás). `danza:dragon` (un dragón de tela larguísimo, sujeto por cinco personas con palos); `danza:limbo` (una niña pasa por debajo de una barra doblándose hacia atrás); `danza:claque` (un zapato negro con dos chapas de metal en la suela, señaladas); `danza:zuecos` (dos personas bailan con zapatos gordos de madera); `danza:breakdance` (un chico gira boca abajo, con los pies en el aire); `danza:barra` (una niña con maillot se agarra a una barra de la pared y levanta una pierna); `danza:abanicos` (muchos abanicos rosas abiertos, todos juntos en círculo); `danza:tutu` (una bailarina de puntillas con una falda corta y tiesa); `danza:viejitos` (un bailarín con sombrero de cintas, una máscara sonriente con arrugas y un bastón); `danza:castell` (una torre de gente de cuatro pisos con camisa roja y faja negra); `danza:haka` (una cara con los ojos muy abiertos y la lengua fuera); `danza:voladores` (cuatro personas bajan girando, atadas a cuerdas, de un poste altísimo. Arriba queda un músico); `danza:cajon` (un niño sentado en una caja de madera, con cuatro letras); `danza:almirez` (una copa de metal con una maza dentro); `danza:giganta` (una giganta de cartón con corona y una falda muy larga. Por debajo asoman unos pies); `danza:tamborrada` (una niña con gorro alto y delantal blancos toca un tambor).

16 en la lista:

`danza:dragon` Un dragón de tela larguísimo, sujeto por cinco personas con palos · `danza:limbo` Una niña pasa por debajo de una barra doblándose hacia atrás · `danza:claque` Un zapato negro con dos chapas de metal en la suela, señaladas · `danza:zuecos` Dos personas bailan con zapatos gordos de madera · `danza:breakdance` Un chico gira boca abajo, con los pies en el aire · `danza:barra` Una niña con maillot se agarra a una barra de la pared y levanta una pierna · `danza:abanicos` Muchos abanicos rosas abiertos, todos juntos en círculo · `danza:tutu` Una bailarina de puntillas con una falda corta y tiesa · `danza:viejitos` Un bailarín con sombrero de cintas, una máscara sonriente con arrugas y un bastón · `danza:castell` Una torre de gente de cuatro pisos con camisa roja y faja negra · `danza:haka` Una cara con los ojos muy abiertos y la lengua fuera · `danza:voladores` Cuatro personas bajan girando, atadas a cuerdas, de un poste altísimo. Arriba queda un músico · `danza:cajon` Un niño sentado en una caja de madera, con cuatro letras · `danza:almirez` Una copa de metal con una maza dentro · `danza:giganta` Una giganta de cartón con corona y una falda muy larga. Por debajo asoman unos pies · `danza:tamborrada` Una niña con gorro alto y delantal blancos toca un tambor

## lupa-musica

Trocitos de instrumentos vistos de cerca (Planeta Compás). `lupa-musica:teclas` (trocito con teclas blancas y negras); `lupa-musica:acordeon` (trocito con pliegues rojos entre dos tablas); `lupa-musica:guitarra` (trocito de madera clara con cuerdas y un agujero redondo); `lupa-musica:violin` (trocito de madera rojiza con un agujero largo y curvo); `lupa-musica:pistones` (trocito de metal dorado con tres botones).

5 en la lista:

`lupa-musica:teclas` Trocito con teclas blancas y negras · `lupa-musica:acordeon` Trocito con pliegues rojos entre dos tablas · `lupa-musica:guitarra` Trocito de madera clara con cuerdas y un agujero redondo · `lupa-musica:violin` Trocito de madera rojiza con un agujero largo y curvo · `lupa-musica:pistones` Trocito de metal dorado con tres botones

## parte-musica

Instrumentos con una parte señalada o con letras, y la orquesta desde arriba (Planeta Compás). `parte-musica:guitarra-boca` (la boca de una guitarra, señalada); `parte-musica:violin-barbada` (la pieza negra donde acaba la caja de un violín, señalada); `parte-musica:violin-puente` (la piececita que sujeta en alto las cuerdas de un violín, señalada); `parte-musica:laminas` (cuatro láminas de distinto largo, con letras); `parte-musica:campanas` (cuatro campanas de distinto tamaño, con letras); `parte-musica:bateria` (una batería con cuatro partes marcadas con letras); `parte-musica:piano-tapa` (un piano de cola con la tapa levantada y un palo señalado); `parte-musica:de-espaldas` (la orquesta mira hacia aquí. Quien dirige está de espaldas al público); `parte-musica:coro` (un coro colocado en tres escalones); `parte-musica:piano-blanco` (un piano con todas las teclas blancas); `parte-musica:guitarra-sin-cuerdas` (una guitarra a la que le falta algo); `parte-musica:xilofono-igual` (un xilófono con cinco láminas iguales y dos baquetas); `parte-musica:arpa-cuerdas` (un arpa con cuatro cuerdas marcadas con letras); `parte-musica:piano-martillo` (dentro de un piano: una tecla, un martillo de fieltro señalado y una cuerda); `parte-musica:steelpan` (un tambor de metal con bultos redondos por dentro y dos palillos); `parte-musica:trombon` (un trombón con la vara muy estirada); `parte-musica:travesera` (una flauta tumbada, con cuatro sitios marcados con letras); `parte-musica:gaita` (una gaita con cuatro partes marcadas con letras); `parte-musica:gaita-roncon` (una gaita con el tubo más largo señalado); `parte-musica:familia` (cuatro instrumentos de la misma forma, de menor a mayor, con letras); `parte-musica:trastes-letras` (el mástil de una guitarra, con una cuerda marcada en cuatro sitios); `parte-musica:zanfona-rueda` (una zanfona abierta con la rueda señalada); `parte-musica:orquesta-iconos` (la orquesta vista desde arriba, con un dibujo en cada grupo); `parte-musica:orquesta-letras` (la orquesta vista desde arriba, con cuatro zonas marcadas con letras); `parte-musica:orquesta-primero` (la orquesta vista desde arriba, con cuatro sillas marcadas con letras); `parte-musica:orquesta-dirige` (la orquesta vista desde arriba, con cuatro letras); `parte-musica:orquesta-solista` (la orquesta vista desde arriba, con cuatro sitios marcados con letras); `parte-musica:orquesta-coro` (la orquesta vista desde arriba, con cuatro sitios marcados con letras alrededor).

28 en la lista:

`parte-musica:guitarra-boca` La boca de una guitarra, señalada · `parte-musica:violin-barbada` La pieza negra donde acaba la caja de un violín, señalada · `parte-musica:violin-puente` La piececita que sujeta en alto las cuerdas de un violín, señalada · `parte-musica:laminas` Cuatro láminas de distinto largo, con letras · `parte-musica:campanas` Cuatro campanas de distinto tamaño, con letras · `parte-musica:bateria` Una batería con cuatro partes marcadas con letras · `parte-musica:piano-tapa` Un piano de cola con la tapa levantada y un palo señalado · `parte-musica:de-espaldas` La orquesta mira hacia aquí. Quien dirige está de espaldas al público · `parte-musica:coro` Un coro colocado en tres escalones · `parte-musica:piano-blanco` Un piano con todas las teclas blancas · `parte-musica:guitarra-sin-cuerdas` Una guitarra a la que le falta algo · `parte-musica:xilofono-igual` Un xilófono con cinco láminas iguales y dos baquetas · `parte-musica:arpa-cuerdas` Un arpa con cuatro cuerdas marcadas con letras · `parte-musica:piano-martillo` Dentro de un piano: una tecla, un martillo de fieltro señalado y una cuerda · `parte-musica:steelpan` Un tambor de metal con bultos redondos por dentro y dos palillos · `parte-musica:trombon` Un trombón con la vara muy estirada · `parte-musica:travesera` Una flauta tumbada, con cuatro sitios marcados con letras · `parte-musica:gaita` Una gaita con cuatro partes marcadas con letras · `parte-musica:gaita-roncon` Una gaita con el tubo más largo señalado · `parte-musica:familia` Cuatro instrumentos de la misma forma, de menor a mayor, con letras · `parte-musica:trastes-letras` El mástil de una guitarra, con una cuerda marcada en cuatro sitios · `parte-musica:zanfona-rueda` Una zanfona abierta con la rueda señalada · `parte-musica:orquesta-iconos` La orquesta vista desde arriba, con un dibujo en cada grupo · `parte-musica:orquesta-letras` La orquesta vista desde arriba, con cuatro zonas marcadas con letras · `parte-musica:orquesta-primero` La orquesta vista desde arriba, con cuatro sillas marcadas con letras · `parte-musica:orquesta-dirige` La orquesta vista desde arriba, con cuatro letras · `parte-musica:orquesta-solista` La orquesta vista desde arriba, con cuatro sitios marcados con letras · `parte-musica:orquesta-coro` La orquesta vista desde arriba, con cuatro sitios marcados con letras alrededor

## cosa-musica

Arcos, baquetas, boquillas e instrumentos poco vistos (Planeta Compás). `cosa-musica:arco` (un palo con pelos muy tirantes); `cosa-musica:baquetas` (dos palillos de madera); `cosa-musica:pua` (un triangulito de plástico); `cosa-musica:batuta` (una varita fina con mango redondo); `cosa-musica:escobilla` (un mango con un abanico de hilos de metal); `cosa-musica:maza` (un palo con una bola muy gorda y blanda); `cosa-musica:boquilla-trompeta` (una copa pequeña de metal); `cosa-musica:boquilla-clarinete` (un pico negro con una lámina de caña atada); `cosa-musica:boquilla-oboe` (dos láminas de caña muy juntas en un tubito); `cosa-musica:boquilla-dulce` (un pico de madera con una ventanita); `cosa-musica:zanfona` (una caja de madera con cuerdas, teclas, una rueda y una manivela); `cosa-musica:sitar` (un mástil largo y ancho con muchas clavijas y una calabaza abajo); `cosa-musica:erhu` (un palo largo con dos cuerdas, una cajita abajo y un arco metido entre ellas); `cosa-musica:erhu-solo` (un palo largo con dos cuerdas, una cajita abajo y un arco metido entre ellas); `cosa-musica:siku` (un instrumento de tubos de caña separado en dos filas).

15 en la lista:

`cosa-musica:arco` Un palo con pelos muy tirantes · `cosa-musica:baquetas` Dos palillos de madera · `cosa-musica:pua` Un triangulito de plástico · `cosa-musica:batuta` Una varita fina con mango redondo · `cosa-musica:escobilla` Un mango con un abanico de hilos de metal · `cosa-musica:maza` Un palo con una bola muy gorda y blanda · `cosa-musica:boquilla-trompeta` Una copa pequeña de metal · `cosa-musica:boquilla-clarinete` Un pico negro con una lámina de caña atada · `cosa-musica:boquilla-oboe` Dos láminas de caña muy juntas en un tubito · `cosa-musica:boquilla-dulce` Un pico de madera con una ventanita · `cosa-musica:zanfona` Una caja de madera con cuerdas, teclas, una rueda y una manivela · `cosa-musica:sitar` Un mástil largo y ancho con muchas clavijas y una calabaza abajo · `cosa-musica:erhu` Un palo largo con dos cuerdas, una cajita abajo y un arco metido entre ellas · `cosa-musica:erhu-solo` Un palo largo con dos cuerdas, una cajita abajo y un arco metido entre ellas · `cosa-musica:siku` Un instrumento de tubos de caña separado en dos filas

## compas

Un ritmo escrito en una línea. `compas:<figura>+<figura>…` (de 2 a 9): negra, blanca, redonda, corcheas, corchea, negra-puntillo, silencio, hueco, barra.

3 en la lista:

`compas:negra+negra+corcheas+negra` Un ritmo: negra, negra, dos corcheas, negra · `compas:negra+corcheas+negra+negra` Un ritmo: negra, dos corcheas, negra, negra · `compas:negra+negra+negra+negra` Un ritmo: negra, negra, negra, negra

## camino

Por dónde va la melodía: arriba, notas agudas; abajo, graves. `camino:sube` (una línea que sube); `camino:baja` (una línea que baja); `camino:igual` (una línea llana); `camino:sube-baja` (una línea que sube y luego baja); `camino:baja-sube` (una línea que baja y luego sube); `camino:salto` (una línea de puntos que va casi llana, da un salto muy grande hacia arriba y sigue).

6 en la lista:

`camino:sube` Una línea que sube · `camino:baja` Una línea que baja · `camino:igual` Una línea llana · `camino:sube-baja` Una línea que sube y luego baja · `camino:baja-sube` Una línea que baja y luego sube · `camino:salto` Una línea de puntos que va casi llana, da un salto muy grande hacia arriba y sigue

## partitura

Signos, pentagramas, formas y otras maneras de escribir la música (Planeta Compás). `partitura:crescendo` (un pico tumbado que se va abriendo); `partitura:diminuendo` (un pico tumbado que se va cerrando); `partitura:repeticion` (dos puntos y una barra gorda al final del pentagrama); `partitura:calderon` (medio círculo con un punto dentro); `partitura:hoja` (una hoja de partitura con varios pentagramas y cuatro letras); `partitura:cuatro-lineas` (un pentagrama con notas); `partitura:negra-blanca` (un pentagrama con una figura negra y otra blanca); `partitura:tres-cuatro` (un compás de 3/4 con una figura negra y un hueco); `partitura:puntillo-hueco` (una figura negra con puntillo y un hueco); `partitura:repite-segundo` (un pentagrama con dos compases, A y B. El segundo está entre puntos de repetición); `partitura:casillas` (un pentagrama con tres trozos, A, B y C. Encima de B y de C hay dos casillas, 1 y 2); `partitura:acorde` (tres notas, una encima de otra); `partitura:seguidas` (tres notas, una detrás de otra); `partitura:nota-sola` (una sola nota); `partitura:dos` (dos notas separadas); `partitura:tablatura` (seis líneas con números encima); `partitura:rondo` (una fila de bloques: rojo, azul, rojo, verde, rojo); `partitura:canon-bloques` (tres barras iguales que empiezan una detrás de otra); `partitura:juntas-bloques` (tres barras iguales que empiezan y acaban a la vez); `partitura:turnos-bloques` (tres barras cortas: cada una empieza cuando acaba la otra); `partitura:una-bloques` (una sola barra larga); `partitura:armadura` (un pentagrama con un sostenido junto a la clave, señalado, y cuatro notas); `partitura:clave-do` (un pentagrama con un signo de dos curvas que se juntan en la línea del medio, señalada); `partitura:glissando` (una nota grave, una raya ondulada que sube y una nota aguda); `partitura:dos-pentagramas` (dos pentagramas unidos por una llave, el de arriba con clave de sol y el de abajo con clave de fa); `partitura:neumas` (una hoja antigua con rayas de letra y, encima, garabatos sueltos sin pentagrama); `partitura:grafica` (una hoja con manchas, puntos, rayas y una espiral de colores); `partitura:mano` (una mano abierta con un punto en cada trocito de los dedos); `partitura:teclas-letras` (un trozo de teclado de piano con cuatro teclas marcadas con letras); `partitura:diagrama` (una rejilla de seis rayas de pie con tres puntos gordos); `partitura:sostenido` (un signo parecido a una almohadilla).

31 en la lista:

`partitura:crescendo` Un pico tumbado que se va abriendo · `partitura:diminuendo` Un pico tumbado que se va cerrando · `partitura:repeticion` Dos puntos y una barra gorda al final del pentagrama · `partitura:calderon` Medio círculo con un punto dentro · `partitura:hoja` Una hoja de partitura con varios pentagramas y cuatro letras · `partitura:cuatro-lineas` Un pentagrama con notas · `partitura:negra-blanca` Un pentagrama con una figura negra y otra blanca · `partitura:tres-cuatro` Un compás de 3/4 con una figura negra y un hueco · `partitura:puntillo-hueco` Una figura negra con puntillo y un hueco · `partitura:repite-segundo` Un pentagrama con dos compases, A y B. El segundo está entre puntos de repetición · `partitura:casillas` Un pentagrama con tres trozos, A, B y C. Encima de B y de C hay dos casillas, 1 y 2 · `partitura:acorde` Tres notas, una encima de otra · `partitura:seguidas` Tres notas, una detrás de otra · `partitura:nota-sola` Una sola nota · `partitura:dos` Dos notas separadas · `partitura:tablatura` Seis líneas con números encima · `partitura:rondo` Una fila de bloques: rojo, azul, rojo, verde, rojo · `partitura:canon-bloques` Tres barras iguales que empiezan una detrás de otra · `partitura:juntas-bloques` Tres barras iguales que empiezan y acaban a la vez · `partitura:turnos-bloques` Tres barras cortas: cada una empieza cuando acaba la otra · `partitura:una-bloques` Una sola barra larga · `partitura:armadura` Un pentagrama con un sostenido junto a la clave, señalado, y cuatro notas · `partitura:clave-do` Un pentagrama con un signo de dos curvas que se juntan en la línea del medio, señalada · `partitura:glissando` Una nota grave, una raya ondulada que sube y una nota aguda · `partitura:dos-pentagramas` Dos pentagramas unidos por una llave, el de arriba con clave de sol y el de abajo con clave de fa · `partitura:neumas` Una hoja antigua con rayas de letra y, encima, garabatos sueltos sin pentagrama · `partitura:grafica` Una hoja con manchas, puntos, rayas y una espiral de colores · `partitura:mano` Una mano abierta con un punto en cada trocito de los dedos · `partitura:teclas-letras` Un trozo de teclado de piano con cuatro teclas marcadas con letras · `partitura:diagrama` Una rejilla de seis rayas de pie con tres puntos gordos · `partitura:sostenido` Un signo parecido a una almohadilla

## planta

`planta:<parte>` con una flecha, `planta:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `planta:entero` sin flechas. Partes: flor, hoja, tallo, raiz, fruto.

6 en la lista:

`planta:entero` Planta con flor · `planta:flor` flor · `planta:hoja` hoja · `planta:tallo` tallo · `planta:raiz` raíz · `planta:fruto` fruto

## arbol

`arbol:<parte>` con una flecha, `arbol:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `arbol:entero` sin flechas. Partes: copa, tronco, raices, rama, hoja.

6 en la lista:

`arbol:entero` Árbol · `arbol:copa` copa · `arbol:tronco` tronco · `arbol:raices` raíces · `arbol:rama` rama · `arbol:hoja` hoja

## flor

`flor:<parte>` con una flecha, `flor:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `flor:entero` sin flechas. Partes: petalo, sepalo, estambre, pistilo, estigma, ovario, tallo.

8 en la lista:

`flor:entero` Flor abierta por la mitad · `flor:petalo` pétalo · `flor:sepalo` sépalo · `flor:estambre` estambre · `flor:pistilo` pistilo · `flor:estigma` estigma · `flor:ovario` ovario · `flor:tallo` tallo

## hoja

`hoja:<parte>` con una flecha, `hoja:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `hoja:entero` sin flechas. Partes: limbo, nervios, peciolo, borde.

5 en la lista:

`hoja:entero` Hoja · `hoja:limbo` limbo · `hoja:nervios` nervios · `hoja:peciolo` peciolo · `hoja:borde` borde

## celula

`celula:<parte>` con una flecha, `celula:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `celula:entero` sin flechas. Partes: nucleo, membrana, citoplasma, mitocondria.

5 en la lista:

`celula:entero` Célula animal · `celula:nucleo` núcleo · `celula:membrana` membrana · `celula:citoplasma` citoplasma · `celula:mitocondria` mitocondria

## celula-vegetal

`celula-vegetal:<parte>` con una flecha, `celula-vegetal:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `celula-vegetal:entero` sin flechas. Partes: pared, membrana, nucleo, vacuola, cloroplasto, citoplasma, mitocondria.

8 en la lista:

`celula-vegetal:entero` Célula vegetal · `celula-vegetal:pared` pared celular · `celula-vegetal:membrana` membrana · `celula-vegetal:nucleo` núcleo · `celula-vegetal:vacuola` vacuola · `celula-vegetal:cloroplasto` cloroplasto · `celula-vegetal:citoplasma` citoplasma · `celula-vegetal:mitocondria` mitocondria

## insecto

`insecto:<parte>` con una flecha, `insecto:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `insecto:entero` sin flechas. Partes: cabeza, torax, abdomen, antenas, patas, alas.

7 en la lista:

`insecto:entero` Insecto · `insecto:cabeza` cabeza · `insecto:torax` tórax · `insecto:abdomen` abdomen · `insecto:antenas` antenas · `insecto:patas` patas · `insecto:alas` alas

## pez

`pez:<parte>` con una flecha, `pez:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `pez:entero` sin flechas. Partes: cola, aleta-dorsal, branquias, escamas, ojo, boca, aleta.

8 en la lista:

`pez:entero` Pez · `pez:cola` cola · `pez:aleta-dorsal` aleta dorsal · `pez:branquias` branquias · `pez:escamas` escamas · `pez:ojo` ojo · `pez:boca` boca · `pez:aleta` aleta

## ave

`ave:<parte>` con una flecha, `ave:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `ave:entero` sin flechas. Partes: pico, ala, cola, patas, cabeza, pecho.

7 en la lista:

`ave:entero` Ave · `ave:pico` pico · `ave:ala` ala · `ave:cola` cola · `ave:patas` patas · `ave:cabeza` cabeza · `ave:pecho` pecho

## gato-pintado

El mismo gato hecho a la manera de varios artistas, para «¿cuál parece suyo?». `gato-pintado:frutas` (un gato hecho con frutas y verduras); `gato-pintado:azulejos` (un gato cubierto de trocitos de azulejo); `gato-pintado:rectas` (un gato de líneas rectas y rectángulos de colores); `gato-pintado:gordo` (un gato enorme y redondísimo); `gato-pintado:alargado` (un gato larguísimo y muy delgado); `gato-pintado:estrellas` (un gato de manchas de colores, con estrellas y lunas alrededor); `gato-pintado:puntitos` (un gato pintado con muchos puntitos de color); `gato-pintado:espiral` (un gato lleno de espirales torcidas de colores); `gato-pintado:encajados` (gatos claros y oscuros que encajan sin dejar huecos).

9 en la lista:

`gato-pintado:frutas` Un gato hecho con frutas y verduras · `gato-pintado:azulejos` Un gato cubierto de trocitos de azulejo · `gato-pintado:rectas` Un gato de líneas rectas y rectángulos de colores · `gato-pintado:gordo` Un gato enorme y redondísimo · `gato-pintado:alargado` Un gato larguísimo y muy delgado · `gato-pintado:estrellas` Un gato de manchas de colores, con estrellas y lunas alrededor · `gato-pintado:puntitos` Un gato pintado con muchos puntitos de color · `gato-pintado:espiral` Un gato lleno de espirales torcidas de colores · `gato-pintado:encajados` Gatos claros y oscuros que encajan sin dejar huecos

## invento

Inventos y aparatos de personas de verdad, para preguntar quién, cuándo, cómo o por qué. `invento:orejeras` (una cabeza con dos bolas de pelo sobre las orejas, unidas por un aro de alambre); `invento:polo` (un polo de hielo de fresa con un palito de madera); `invento:cama-elastica` (una cama elástica redonda con una niña en el aire); `invento:fregona` (un cubo con escurridor y una fregona); `invento:patines` (un patín antiguo de metal con las ruedas en fila, junto a un violín); `invento:nariz-de-laton` (una nariz postiza de metal dorado en su cajita, con un tarro de pegamento); `invento:trompetilla` (una oreja con una trompetilla de metal muy ancha por el otro lado); `invento:puzle-mapa` (un puzle de madera con la forma de un mapa y una pieza fuera de su sitio); `invento:bolsa-de-papel` (una bolsa de papel de fondo plano, de pie y llena de comida); `invento:heladera` (un cubo de madera con hielo y una manivela); `invento:muelle` (un muelle de colores que baja solo por unos escalones); `invento:corrector` (un frasquito con pincel y una hoja con una palabra medio tapada de blanco); `invento:anillas` (dos anillas de gimnasia colgadas en la puerta de una habitación de palacio); `invento:microscopio-de-mano` (una plaquita de metal con un agujero diminuto, una aguja y un tornillo, junto a una mano); `invento:copas-que-cantan` (una fila de cuencos de cristal metidos unos en otros en una barra, sobre un mueble con pedal); `invento:ojos-de-carretera` (una carretera de noche con una fila de lucecitas en el suelo que brillan con los faros); `invento:aspirador-de-caballos` (un carro con motor tirado por un caballo; un tubo larguísimo entra por la ventana de una casa); `invento:bengalas` (un barco de noche que lanza luces de colores al cielo); `invento:theremin` (un mueble con dos antenas y dos manos que se mueven en el aire sin tocarlo); `invento:mano-por-dentro` (los huesos de una mano, en una placa oscura, con un anillo en un dedo).

20 en la lista:

`invento:orejeras` Una cabeza con dos bolas de pelo sobre las orejas, unidas por un aro de alambre · `invento:polo` Un polo de hielo de fresa con un palito de madera · `invento:cama-elastica` Una cama elástica redonda con una niña en el aire · `invento:fregona` Un cubo con escurridor y una fregona · `invento:patines` Un patín antiguo de metal con las ruedas en fila, junto a un violín · `invento:nariz-de-laton` Una nariz postiza de metal dorado en su cajita, con un tarro de pegamento · `invento:trompetilla` Una oreja con una trompetilla de metal muy ancha por el otro lado · `invento:puzle-mapa` Un puzle de madera con la forma de un mapa y una pieza fuera de su sitio · `invento:bolsa-de-papel` Una bolsa de papel de fondo plano, de pie y llena de comida · `invento:heladera` Un cubo de madera con hielo y una manivela · `invento:muelle` Un muelle de colores que baja solo por unos escalones · `invento:corrector` Un frasquito con pincel y una hoja con una palabra medio tapada de blanco · `invento:anillas` Dos anillas de gimnasia colgadas en la puerta de una habitación de palacio · `invento:microscopio-de-mano` Una plaquita de metal con un agujero diminuto, una aguja y un tornillo, junto a una mano · `invento:copas-que-cantan` Una fila de cuencos de cristal metidos unos en otros en una barra, sobre un mueble con pedal · `invento:ojos-de-carretera` Una carretera de noche con una fila de lucecitas en el suelo que brillan con los faros · `invento:aspirador-de-caballos` Un carro con motor tirado por un caballo; un tubo larguísimo entra por la ventana de una casa · `invento:bengalas` Un barco de noche que lanza luces de colores al cielo · `invento:theremin` Un mueble con dos antenas y dos manos que se mueven en el aire sin tocarlo · `invento:mano-por-dentro` Los huesos de una mano, en una placa oscura, con un anillo en un dedo

## se-llama-asi

Cosas corrientes que llevan el nombre de una persona. `se-llama-asi:nachos` (un plato de triángulos de maíz con queso fundido y trocitos de pimiento verde); `se-llama-asi:zepelin` (una nave larguísima con forma de puro que vuela entre nubes); `se-llama-asi:cardigan` (una chaqueta de punto con botones por delante); `se-llama-asi:botas-de-agua` (dos botas altas de goma en un charco); `se-llama-asi:impermeable` (un abrigo largo con capucha mojado por la lluvia); `se-llama-asi:retrato-negro` (un retrato de perfil recortado en papel negro dentro de un marco ovalado); `se-llama-asi:magnolia` (una flor blanca y rosa muy grande en una rama); `se-llama-asi:buganvilla` (una planta trepadora llena de flores de color morado en una pared blanca); `se-llama-asi:fucsia` (una flor que cuelga, con pétalos rosa fuerte abiertos hacia arriba y el centro morado); `se-llama-asi:ensalada-cesar` (un cuenco con hojas de lechuga, trocitos de pan tostado y queso); `se-llama-asi:melba` (una copa de helado de vainilla con medio melocotón y salsa roja); `se-llama-asi:guppy` (un pececito de colores con una cola enorme); `se-llama-asi:perro-terrier` (un perro pequeño y blanco con manchas marrones, junto a una madriguera); `se-llama-asi:clementina` (dos naranjitas pequeñas con hojas, una abierta en gajos); `se-llama-asi:circulos` (dos círculos que se cruzan: uno con cosas que vuelan, otro con animales y los dos a la vez en el centro); `se-llama-asi:tarta-de-chocolate` (una tarta redonda cubierta de chocolate brillante, con mermelada dentro y nata al lado); `se-llama-asi:lonchas-rojas` (un plato de carne roja cortada finísima, con queso y hojas verdes); `se-llama-asi:pizza-tres-colores` (una pizza con tomate rojo, queso blanco y hojas verdes de albahaca).

18 en la lista:

`se-llama-asi:nachos` Un plato de triángulos de maíz con queso fundido y trocitos de pimiento verde · `se-llama-asi:zepelin` Una nave larguísima con forma de puro que vuela entre nubes · `se-llama-asi:cardigan` Una chaqueta de punto con botones por delante · `se-llama-asi:botas-de-agua` Dos botas altas de goma en un charco · `se-llama-asi:impermeable` Un abrigo largo con capucha mojado por la lluvia · `se-llama-asi:retrato-negro` Un retrato de perfil recortado en papel negro dentro de un marco ovalado · `se-llama-asi:magnolia` Una flor blanca y rosa muy grande en una rama · `se-llama-asi:buganvilla` Una planta trepadora llena de flores de color morado en una pared blanca · `se-llama-asi:fucsia` Una flor que cuelga, con pétalos rosa fuerte abiertos hacia arriba y el centro morado · `se-llama-asi:ensalada-cesar` Un cuenco con hojas de lechuga, trocitos de pan tostado y queso · `se-llama-asi:melba` Una copa de helado de vainilla con medio melocotón y salsa roja · `se-llama-asi:guppy` Un pececito de colores con una cola enorme · `se-llama-asi:perro-terrier` Un perro pequeño y blanco con manchas marrones, junto a una madriguera · `se-llama-asi:clementina` Dos naranjitas pequeñas con hojas, una abierta en gajos · `se-llama-asi:circulos` Dos círculos que se cruzan: uno con cosas que vuelan, otro con animales y los dos a la vez en el centro · `se-llama-asi:tarta-de-chocolate` Una tarta redonda cubierta de chocolate brillante, con mermelada dentro y nata al lado · `se-llama-asi:lonchas-rojas` Un plato de carne roja cortada finísima, con queso y hojas verdes · `se-llama-asi:pizza-tres-colores` Una pizza con tomate rojo, queso blanco y hojas verdes de albahaca

## vehiculo

Coches, aviones y otros vehículos con historia, comparados con otros de otras épocas. `vehiculo:sin-pedales` (una máquina antigua de madera con dos ruedas, sillín y manillar, pero sin pedales); `vehiculo:coche-de-tres-ruedas` (un coche antiquísimo con tres ruedas de radios, un banco al aire y una manivela); `vehiculo:coche-de-los-50` (un coche redondeado con techo, puertas y cuatro ruedas de goma); `vehiculo:coche-de-hoy` (un coche moderno, bajo y alargado, con cristales grandes); `vehiculo:carruaje` (un carruaje cerrado tirado por un caballo); `vehiculo:primer-avion` (un avión antiguo de dos alas, una encima de otra, de tela y palos); `vehiculo:avioneta` (una avioneta con una sola ala y una hélice delante); `vehiculo:avion-de-pasajeros` (un avión grande de pasajeros con muchas ventanillas y motores); `vehiculo:ictineo` (un submarino antiguo de madera con forma de pez, con ventanillas redondas).

9 en la lista:

`vehiculo:sin-pedales` Una máquina antigua de madera con dos ruedas, sillín y manillar, pero sin pedales · `vehiculo:coche-de-tres-ruedas` Un coche antiquísimo con tres ruedas de radios, un banco al aire y una manivela · `vehiculo:coche-de-los-50` Un coche redondeado con techo, puertas y cuatro ruedas de goma · `vehiculo:coche-de-hoy` Un coche moderno, bajo y alargado, con cristales grandes · `vehiculo:carruaje` Un carruaje cerrado tirado por un caballo · `vehiculo:primer-avion` Un avión antiguo de dos alas, una encima de otra, de tela y palos · `vehiculo:avioneta` Una avioneta con una sola ala y una hélice delante · `vehiculo:avion-de-pasajeros` Un avión grande de pasajeros con muchas ventanillas y motores · `vehiculo:ictineo` Un submarino antiguo de madera con forma de pez, con ventanillas redondas

## escultura

Maneras de hacer esculturas, sin copiar ninguna obra concreta. `escultura:hierro-grueso` (barras de hierro gruesas que se doblan y se abren en el aire, sobre un bloque de piedra); `escultura:con-agujeros` (una escultura lisa y redondeada, como una piedra de río, con un agujero grande que la atraviesa); `escultura:busto` (una cabeza de piedra de un señor con barba); `escultura:caballo-de-bronce` (una estatua de bronce de un caballo con una pata levantada, sobre un pedestal).

4 en la lista:

`escultura:hierro-grueso` Barras de hierro gruesas que se doblan y se abren en el aire, sobre un bloque de piedra · `escultura:con-agujeros` Una escultura lisa y redondeada, como una piedra de río, con un agujero grande que la atraviesa · `escultura:busto` Una cabeza de piedra de un señor con barba · `escultura:caballo-de-bronce` Una estatua de bronce de un caballo con una pata levantada, sobre un pedestal

## casa-de-autor

Casas según las ideas de quien las diseñaba, sin copiar ninguna concreta. `casa-de-autor:ondulada` (una casa de muchos colores con el suelo ondulado, ventanas distintas y árboles que salen de ella); `casa-de-autor:sobre-columnas` (una casa blanca como una caja, levantada del suelo sobre columnas finas y con una ventana muy larga); `casa-de-autor:de-cristal` (una casa con todas las paredes de cristal).

3 en la lista:

`casa-de-autor:ondulada` Una casa de muchos colores con el suelo ondulado, ventanas distintas y árboles que salen de ella · `casa-de-autor:sobre-columnas` Una casa blanca como una caja, levantada del suelo sobre columnas finas y con una ventana muy larga · `casa-de-autor:de-cristal` Una casa con todas las paredes de cristal

## letras-de

Muestras de escrituras del mundo. Los signos sueltos no forman ninguna frase. `letras-de:cunas` (una tablilla de barro con marcas en forma de cuña); `letras-de:coreanas` (letras hechas con palitos, círculos y cuadros que se juntan en bloques); `letras-de:cheroquis` (letras con rabitos y curvas, parecidas a las nuestras pero distintas); `letras-de:dibujitos` (signos egipcios: un ojo, un pájaro, una serpiente, agua y una mano); `letras-de:runas` (letras de palos rectos grabadas en una piedra); `letras-de:puntitos` (puntos en relieve en grupos de hasta seis).

6 en la lista:

`letras-de:cunas` Una tablilla de barro con marcas en forma de cuña · `letras-de:coreanas` Letras hechas con palitos, círculos y cuadros que se juntan en bloques · `letras-de:cheroquis` Letras con rabitos y curvas, parecidas a las nuestras pero distintas · `letras-de:dibujitos` Signos egipcios: un ojo, un pájaro, una serpiente, agua y una mano · `letras-de:runas` Letras de palos rectos grabadas en una piedra · `letras-de:puntitos` Puntos en relieve en grupos de hasta seis

## perro-de

Razas de perro que se distinguen por su forma. `perro-de:patas-cortas` (un perro largo y bajito, de patas muy cortas y orejas grandes de punta); `perro-de:galgo` (un perro alto y muy delgado, de patas larguísimas y hocico fino); `perro-de:manchas` (un perro blanco con muchas manchas negras); `perro-de:guardian` (un perro fuerte, negro y marrón, de orejas de punta, muy tieso).

4 en la lista:

`perro-de:patas-cortas` Un perro largo y bajito, de patas muy cortas y orejas grandes de punta · `perro-de:galgo` Un perro alto y muy delgado, de patas larguísimas y hocico fino · `perro-de:manchas` Un perro blanco con muchas manchas negras · `perro-de:guardian` Un perro fuerte, negro y marrón, de orejas de punta, muy tieso

## nado

Las cuatro maneras de nadar en una competición. `nado:mariposa` (una nadadora vista de frente que saca los dos brazos a la vez, abiertos como alas); `nado:espalda` (una nadadora tumbada boca arriba con un brazo levantado hacia atrás); `nado:braza` (una nadadora de frente con las dos manos juntas delante, debajo del agua); `nado:crol` (una nadadora de lado con un brazo que sale del agua y la cara a un lado).

4 en la lista:

`nado:mariposa` Una nadadora vista de frente que saca los dos brazos a la vez, abiertos como alas · `nado:espalda` Una nadadora tumbada boca arriba con un brazo levantado hacia atrás · `nado:braza` Una nadadora de frente con las dos manos juntas delante, debajo del agua · `nado:crol` Una nadadora de lado con un brazo que sale del agua y la cara a un lado

## canasta

Las primeras canastas de baloncesto. `canasta:cesta-de-melocotones` (una cesta de mimbre para la fruta, clavada en un palo).

1 en la lista:

`canasta:cesta-de-melocotones` Una cesta de mimbre para la fruta, clavada en un palo

## gran-idea

Ideas de gente que pensó distinto: se ve cómo funciona cada una. `gran-idea:cadenas-colgando` (cadenas que cuelgan del techo con saquitos de peso, y las mismas curvas del revés, como torres); `gran-idea:tumba-gigante` (un edificio antiguo enorme: una base alta, columnas, un tejado de escalones y un carro con caballos encima); `gran-idea:paraguas-a-juego` (un solo mango de paraguas y tres telas distintas para ponerle: de flores, de rayas y de lunares); `gran-idea:puerta-con-mirillas` (una puerta con cuatro agujeritos a distinta altura y una cámara que enseña en una tele quién llama); `gran-idea:arandela-milagrosa` (un avión de guerra antiguo cabeza abajo y, al lado, una arandela de metal con un agujerito).

5 en la lista:

`gran-idea:cadenas-colgando` Cadenas que cuelgan del techo con saquitos de peso, y las mismas curvas del revés, como torres · `gran-idea:tumba-gigante` Un edificio antiguo enorme: una base alta, columnas, un tejado de escalones y un carro con caballos encima · `gran-idea:paraguas-a-juego` Un solo mango de paraguas y tres telas distintas para ponerle: de flores, de rayas y de lunares · `gran-idea:puerta-con-mirillas` Una puerta con cuatro agujeritos a distinta altura y una cámara que enseña en una tele quién llama · `gran-idea:arandela-milagrosa` Un avión de guerra antiguo cabeza abajo y, al lado, una arandela de metal con un agujerito

## recuerdo

Cosas que cuentan la vida de una persona: lo que usó, lo que hizo o lo que se encontró. `recuerdo:canon` (un cañón antiguo con ruedas de madera y balas redondas); `recuerdo:trofeo` (una copa de plata muy grande con asas); `recuerdo:pajarita` (una pajarita de papel doblado); `recuerdo:elefante-alfiletero` (un elefante de tela muy pequeño con alfileres clavados en la espalda, al lado de un carrete de hilo); `recuerdo:laurel` (una cabeza de piedra con una corona de hojas); `recuerdo:cajon` (una caja de madera con un agujero redondo; alguien se sienta encima y la golpea con las manos); `recuerdo:neurona` (un dibujo a tinta de algo con muchas ramas finas, como un árbol, y un hilo largo); `recuerdo:crucigrama` (un pasatiempo de casillas blancas con forma de rombo y un hueco en el centro); `recuerdo:iconos` (una libreta cuadriculada con un reloj, un cubo y una carita hechos de cuadraditos); `recuerdo:grafico-redondo` (un círculo partido en trozos de colores de distinto tamaño); `recuerdo:plano-de-metro` (un plano con líneas rectas de colores y circulitos donde se cruzan); `recuerdo:dorsal-261` (un dorsal de carrera con el número 261, arrugado y con una esquina medio suelta); `recuerdo:ficha-de-barba` (una moneda antigua con el dibujo de un bigote y una barba larga); `recuerdo:algas-azules` (una hoja de un azul fuerte con la huella blanca de unas algas); `recuerdo:carita-de-lado` (dos puntos, un guion y un paréntesis en la pantalla de un ordenador antiguo); `recuerdo:sombrero-zapato` (una cabeza de maniquí con un sombrero que es un zapato de tacón puesto al revés); `recuerdo:flor-de-papelitos` (una amapola hecha con papelitos recortados, junto a unas tijeras); `recuerdo:tabla-de-mangas` (una tablita de planchar estrecha y curvada con una manga puesta y una plancha encima); `recuerdo:colibri-del-desierto` (un pájaro de pico larguísimo dibujado con una sola línea en un desierto, visto desde un avión); `recuerdo:figura-de-cera` (una figura de señora con vestido antiguo, de un solo color, entre dos velas encendidas); `recuerdo:espejo-de-mano` (una conductora de un coche antiguo, de espaldas, con un espejito de mano levantado); `recuerdo:cocina-pequena` (una cocina estrecha con todo en su sitio: armarios, cajones, fregadero y un taburete); `recuerdo:balsa` (una balsa con barandilla y cojines que flota en el mar); `recuerdo:gallo-en-coche` (un coche de caballos abierto con un gallo dentro cruza un puente colgante); `recuerdo:chocolatina` (una tableta de chocolate medio derretida que sale del bolsillo de una bata); `recuerdo:pluma-de-ave` (una pluma de ave, un tintero y una hoja de papel); `recuerdo:maquina-de-escribir` (una máquina de escribir antigua con una hoja).

27 en la lista:

`recuerdo:canon` Un cañón antiguo con ruedas de madera y balas redondas · `recuerdo:trofeo` Una copa de plata muy grande con asas · `recuerdo:pajarita` Una pajarita de papel doblado · `recuerdo:elefante-alfiletero` Un elefante de tela muy pequeño con alfileres clavados en la espalda, al lado de un carrete de hilo · `recuerdo:laurel` Una cabeza de piedra con una corona de hojas · `recuerdo:cajon` Una caja de madera con un agujero redondo; alguien se sienta encima y la golpea con las manos · `recuerdo:neurona` Un dibujo a tinta de algo con muchas ramas finas, como un árbol, y un hilo largo · `recuerdo:crucigrama` Un pasatiempo de casillas blancas con forma de rombo y un hueco en el centro · `recuerdo:iconos` Una libreta cuadriculada con un reloj, un cubo y una carita hechos de cuadraditos · `recuerdo:grafico-redondo` Un círculo partido en trozos de colores de distinto tamaño · `recuerdo:plano-de-metro` Un plano con líneas rectas de colores y circulitos donde se cruzan · `recuerdo:dorsal-261` Un dorsal de carrera con el número 261, arrugado y con una esquina medio suelta · `recuerdo:ficha-de-barba` Una moneda antigua con el dibujo de un bigote y una barba larga · `recuerdo:algas-azules` Una hoja de un azul fuerte con la huella blanca de unas algas · `recuerdo:carita-de-lado` Dos puntos, un guion y un paréntesis en la pantalla de un ordenador antiguo · `recuerdo:sombrero-zapato` Una cabeza de maniquí con un sombrero que es un zapato de tacón puesto al revés · `recuerdo:flor-de-papelitos` Una amapola hecha con papelitos recortados, junto a unas tijeras · `recuerdo:tabla-de-mangas` Una tablita de planchar estrecha y curvada con una manga puesta y una plancha encima · `recuerdo:colibri-del-desierto` Un pájaro de pico larguísimo dibujado con una sola línea en un desierto, visto desde un avión · `recuerdo:figura-de-cera` Una figura de señora con vestido antiguo, de un solo color, entre dos velas encendidas · `recuerdo:espejo-de-mano` Una conductora de un coche antiguo, de espaldas, con un espejito de mano levantado · `recuerdo:cocina-pequena` Una cocina estrecha con todo en su sitio: armarios, cajones, fregadero y un taburete · `recuerdo:balsa` Una balsa con barandilla y cojines que flota en el mar · `recuerdo:gallo-en-coche` Un coche de caballos abierto con un gallo dentro cruza un puente colgante · `recuerdo:chocolatina` Una tableta de chocolate medio derretida que sale del bolsillo de una bata · `recuerdo:pluma-de-ave` Una pluma de ave, un tintero y una hoja de papel · `recuerdo:maquina-de-escribir` Una máquina de escribir antigua con una hoja

## sombrero

Sombreros y coronas sobre una cabeza de maniquí. `sombrero:bicornio` (un sombrero negro con dos puntas, una a cada lado); `sombrero:chistera` (un sombrero negro muy alto); `sombrero:gorro-de-lana` (un gorro rojo de lana con el borde doblado); `sombrero:de-paja` (un sombrero de paja de ala ancha); `sombrero:con-frutas` (un turbante con una montaña de frutas encima); `sombrero:casco-de-aviador` (un casco de cuero con gafas de piloto); `sombrero:nefertiti` (una corona azul muy alta, más ancha por arriba, con una cinta de colores); `sombrero:faraon` (una tela a rayas que cae a los lados de la cara); `sombrero:vikingo` (un casco de hierro redondo con una pieza para la nariz); `sombrero:de-rey` (una corona de oro con puntas y piedras de colores).

10 en la lista:

`sombrero:bicornio` Un sombrero negro con dos puntas, una a cada lado · `sombrero:chistera` Un sombrero negro muy alto · `sombrero:gorro-de-lana` Un gorro rojo de lana con el borde doblado · `sombrero:de-paja` Un sombrero de paja de ala ancha · `sombrero:con-frutas` Un turbante con una montaña de frutas encima · `sombrero:casco-de-aviador` Un casco de cuero con gafas de piloto · `sombrero:nefertiti` Una corona azul muy alta, más ancha por arriba, con una cinta de colores · `sombrero:faraon` Una tela a rayas que cae a los lados de la cara · `sombrero:vikingo` Un casco de hierro redondo con una pieza para la nariz · `sombrero:de-rey` Una corona de oro con puntas y piedras de colores

## peinado

Peinados sobre una cabeza de maniquí. `peinado:rastas` (una melena larga de muchas trencitas gruesas y redondas); `peinado:cresta` (una cresta de punta de color verde); `peinado:mono` (un moño redondo encima de la cabeza); `peinado:trenzas` (dos trenzas rubias con lazos); `peinado:barco-en-el-pelo` (un peinado altísimo y blanco con un barco de vela encima).

5 en la lista:

`peinado:rastas` Una melena larga de muchas trencitas gruesas y redondas · `peinado:cresta` Una cresta de punta de color verde · `peinado:mono` Un moño redondo encima de la cabeza · `peinado:trenzas` Dos trenzas rubias con lazos · `peinado:barco-en-el-pelo` Un peinado altísimo y blanco con un barco de vela encima

## ropa-de-antes

Ropa de distintas épocas y oficios sobre un maniquí con una cara cualquiera. `ropa-de-antes:tenis-antiguo` (una tenista con blusa de manga larga y falda hasta los pies); `ropa-de-antes:tenis-moderno` (una tenista con camiseta sin mangas y falda muy corta); `ropa-de-antes:tenis-pantalon` (una tenista con camisa y pantalones largos de campana); `ropa-de-antes:armadura` (una tenista metida en una armadura de caballero); `ropa-de-antes:pantalon` (una bailaora con chaquetilla y pantalón ceñido de cintura alta); `ropa-de-antes:bata-de-cola` (una bailaora con un vestido de lunares y una cola larguísima de volantes); `ropa-de-antes:tutu` (una bailarina con falda corta de tul que sale hacia los lados); `ropa-de-antes:kimono` (una bailarina con un kimono de mangas anchas); `ropa-de-antes:banador-de-una-pieza` (una bañista con un bañador oscuro ajustado, sin falda); `ropa-de-antes:vestido-de-bano` (una bañista con vestido, pantalones hasta la rodilla, medias y gorro); `ropa-de-antes:buzo` (una persona con traje de goma, aletas y gafas de bucear); `ropa-de-antes:abrigo-de-piel` (una persona con un abrigo gordo de piel con capucha, manoplas y botas); `ropa-de-antes:pantalon-bombacho` (una señora antigua con falda por la rodilla y pantalones anchos debajo); `ropa-de-antes:mirinaque` (una señora con un vestido enorme que llega hasta el suelo); `ropa-de-antes:vaqueros` (una chica con camiseta y pantalones vaqueros); `ropa-de-antes:falda-corta` (una chica con jersey, falda muy corta, medias de color y botas).

16 en la lista:

`ropa-de-antes:tenis-antiguo` Una tenista con blusa de manga larga y falda hasta los pies · `ropa-de-antes:tenis-moderno` Una tenista con camiseta sin mangas y falda muy corta · `ropa-de-antes:tenis-pantalon` Una tenista con camisa y pantalones largos de campana · `ropa-de-antes:armadura` Una tenista metida en una armadura de caballero · `ropa-de-antes:pantalon` Una bailaora con chaquetilla y pantalón ceñido de cintura alta · `ropa-de-antes:bata-de-cola` Una bailaora con un vestido de lunares y una cola larguísima de volantes · `ropa-de-antes:tutu` Una bailarina con falda corta de tul que sale hacia los lados · `ropa-de-antes:kimono` Una bailarina con un kimono de mangas anchas · `ropa-de-antes:banador-de-una-pieza` Una bañista con un bañador oscuro ajustado, sin falda · `ropa-de-antes:vestido-de-bano` Una bañista con vestido, pantalones hasta la rodilla, medias y gorro · `ropa-de-antes:buzo` Una persona con traje de goma, aletas y gafas de bucear · `ropa-de-antes:abrigo-de-piel` Una persona con un abrigo gordo de piel con capucha, manoplas y botas · `ropa-de-antes:pantalon-bombacho` Una señora antigua con falda por la rodilla y pantalones anchos debajo · `ropa-de-antes:mirinaque` Una señora con un vestido enorme que llega hasta el suelo · `ropa-de-antes:vaqueros` Una chica con camiseta y pantalones vaqueros · `ropa-de-antes:falda-corta` Una chica con jersey, falda muy corta, medias de color y botas

## pisadas

Huellas que dejó alguien en el suelo o en la nieve. `pisadas:bota-lunar` (la huella de una bota con rayas, en un suelo gris con piedrecitas); `pisadas:trineo` (dos líneas largas en la nieve con muchas pisadas de perro entre ellas); `pisadas:herraduras` (un camino de huellas de herradura); `pisadas:descalzo` (un camino de pisadas de pies descalzos).

4 en la lista:

`pisadas:bota-lunar` La huella de una bota con rayas, en un suelo gris con piedrecitas · `pisadas:trineo` Dos líneas largas en la nieve con muchas pisadas de perro entre ellas · `pisadas:herraduras` Un camino de huellas de herradura · `pisadas:descalzo` Un camino de pisadas de pies descalzos

## ruta

Viajes de verdad sobre un mapa sin nombres ni fronteras. El punto verde es la salida y la bandera, la llegada. `ruta:vuelta-en-72-dias` (un mapa con un viaje que sale de la costa este de Norteamérica, pasa por Europa y el sur de Asia y vuelve por el Pacífico); `ruta:desde-tanger` (un mapa con un viaje que sale del norte de Marruecos, cruza África del Norte, Arabia y la India y llega hasta China); `ruta:cinco-anos-en-barco` (un mapa con una vuelta al mundo en barco que sale de Inglaterra, rodea Sudamérica y cruza el Pacífico y el Índico); `ruta:de-coruna-a-manila` (un mapa con un viaje en barco que sale de Galicia, pasa por Canarias y el Caribe, cruza México y el Pacífico y llega a Filipinas); `ruta:con-elefantes` (un mapa del oeste de Europa con un camino que sale del sureste de la península, sigue hacia el norte y entra en Italia por arriba); `ruta:sola-en-velero` (un mapa con una vuelta al mundo en velero por el sur, que sale de Australia y vuelve a Australia); `ruta:a-pie-por-los-montes` (un mapa del este de Norteamérica con un camino larguísimo por las montañas, de sur a norte); `ruta:sola-en-avion` (un mapa del Atlántico norte con un vuelo que sale de una isla de Canadá y llega al norte de Irlanda); `ruta:ocho-anos-andando` (un mapa del sur de Norteamérica con un camino que empieza en Florida, sigue por la costa y el desierto y acaba en México); `ruta:flota-hasta-africa` (un mapa con un viaje en barco que sale de China, pasa por Java y la India y llega a la costa este de África); `ruta:almirante-del-pacifico` (un mapa con un viaje en barco que sale de Perú, cruza todo el Pacífico y llega a Filipinas); `ruta:peregrina-antigua` (un mapa del Mediterráneo con un camino que sale de Galicia, pasa por Constantinopla y llega a Jerusalén); `ruta:en-busca-de-mariposas` (un mapa del Atlántico con un viaje en barco desde los Países Bajos hasta el norte de Sudamérica); `ruta:de-cadiz-al-pacifico` (un mapa con un viaje en barco que sale de Cádiz, rodea Sudamérica, sube hasta Alaska y cruza el Pacífico hasta Filipinas y Oceanía).

14 en la lista:

`ruta:vuelta-en-72-dias` Un mapa con un viaje que sale de la costa este de Norteamérica, pasa por Europa y el sur de Asia y vuelve por el Pacífico · `ruta:desde-tanger` Un mapa con un viaje que sale del norte de Marruecos, cruza África del Norte, Arabia y la India y llega hasta China · `ruta:cinco-anos-en-barco` Un mapa con una vuelta al mundo en barco que sale de Inglaterra, rodea Sudamérica y cruza el Pacífico y el Índico · `ruta:de-coruna-a-manila` Un mapa con un viaje en barco que sale de Galicia, pasa por Canarias y el Caribe, cruza México y el Pacífico y llega a Filipinas · `ruta:con-elefantes` Un mapa del oeste de Europa con un camino que sale del sureste de la península, sigue hacia el norte y entra en Italia por arriba · `ruta:sola-en-velero` Un mapa con una vuelta al mundo en velero por el sur, que sale de Australia y vuelve a Australia · `ruta:a-pie-por-los-montes` Un mapa del este de Norteamérica con un camino larguísimo por las montañas, de sur a norte · `ruta:sola-en-avion` Un mapa del Atlántico norte con un vuelo que sale de una isla de Canadá y llega al norte de Irlanda · `ruta:ocho-anos-andando` Un mapa del sur de Norteamérica con un camino que empieza en Florida, sigue por la costa y el desierto y acaba en México · `ruta:flota-hasta-africa` Un mapa con un viaje en barco que sale de China, pasa por Java y la India y llega a la costa este de África · `ruta:almirante-del-pacifico` Un mapa con un viaje en barco que sale de Perú, cruza todo el Pacífico y llega a Filipinas · `ruta:peregrina-antigua` Un mapa del Mediterráneo con un camino que sale de Galicia, pasa por Constantinopla y llega a Jerusalén · `ruta:en-busca-de-mariposas` Un mapa del Atlántico con un viaje en barco desde los Países Bajos hasta el norte de Sudamérica · `ruta:de-cadiz-al-pacifico` Un mapa con un viaje en barco que sale de Cádiz, rodea Sudamérica, sube hasta Alaska y cruza el Pacífico hasta Filipinas y Oceanía

## plano

Los mapas y planos de Planeta Brújula (docs/MAPAS.md §4). `plano:<mapa>` y detrás, en cualquier orden: `:si=zona+zona` (en rosa), `:letras=zona+zona+zona+zona` (A, B, C y D, en ese orden), `:pin=punto` o `:pin=punto,ne` (chincheta de «Estás aquí», con flecha hacia donde se mira), `:ruta=punto+punto+punto` (recorrido rojo con flecha) y `:mudo` (sin rótulos). Un punto es una zona o uno de los puntos del mapa. Las claves: `node tools/images/maps/claves.mjs <mapa>`.

96 en la lista:

`plano:espana-comunidades` Comunidades y ciudades autónomas · `plano:espana-provincias` Provincias · `plano:espana-vecinos` España, sus vecinos y sus mares · `plano:espana-rios` Ríos de España · `plano:espana-relieve` Montañas y llanuras de España · `plano:espana-ciudades` Ciudades de España · `plano:islas-canarias` Islas Canarias · `plano:islas-baleares` Islas Baleares · `plano:europa` Países de Europa · `plano:europa-de-cerca` El centro y el oeste de Europa, de cerca · `plano:europa-rios` Ríos de Europa · `plano:europa-mares` Mares de Europa · `plano:mundo-continentes` Continentes y océanos · `plano:mundo-paises` Países grandes y conocidos del mundo · `plano:mundo-lineas` Las líneas imaginarias del mundo · `plano:mundo-coordenadas` Latitud y longitud · `plano:america-del-norte` América del Norte, América Central y el Caribe · `plano:america-del-sur` América del Sur · `plano:africa` Países de África · `plano:asia` Países de Asia · `plano:rosa-vientos` Rosa de los vientos · `plano:rosa-16` Rosa de los vientos de 16 rumbos · `plano:prado` El prado del árbol · `plano:clase` La clase desde arriba · `plano:cole` El plano del cole · `plano:habitacion` Mi habitación desde arriba · `plano:casa` El plano de la casa · `plano:zoo` El plano del zoo · `plano:parque` El parque · `plano:barrio` El barrio · `plano:barrio-calles` Las calles del barrio · `plano:callejero` Callejero con cuadrícula · `plano:metro` El plano del metro · `plano:isla-tesoro` La isla del tesoro · `plano:puntos-ejes` Puntos con coordenadas · `plano:senderos` El mapa de senderos · `plano:mapa-tiempo` El mapa del tiempo · `plano:curvas-nivel` Curvas de nivel · `plano:ruta-coche` La ruta en coche · `plano:caribe` El Caribe y América Central, de cerca · `plano:oceania` Países de Oceanía · `plano:sudeste-asiatico` El sudeste de Asia · `plano:america-capitales` Capitales de América · `plano:asia-capitales` Capitales de Asia · `plano:africa-capitales` Capitales de África · `plano:mundo-rios` Grandes ríos del mundo · `plano:mundo-montanas` Grandes montañas del mundo · `plano:mundo-desiertos` Desiertos del mundo · `plano:mundo-mares` Mares y golfos del mundo · `plano:mundo-estrechos` Estrechos, canales y cabos del mundo · `plano:mundo-islas` Islas del mundo · `plano:mundo-peninsulas` Penínsulas del mundo · `plano:mundo-husos` Los husos horarios · `plano:polo-norte` El Ártico, desde encima del polo Norte · `plano:polo-sur` La Antártida, desde encima del polo Sur · `plano:mundo-volcanes` Volcanes del mundo · `plano:vuelta-al-mundo` La primera vuelta al mundo · `plano:animales-del-mundo` Animales del mundo · `plano:europa-norte` El norte de Europa · `plano:europa-este` El este de Europa y los Balcanes, de cerca · `plano:mediterraneo` Alrededor del Mediterráneo · `plano:islas-britanicas` Las islas británicas · `plano:europa-capitales` Capitales de Europa · `plano:europa-montanas` Montañas de Europa · `plano:espana-parques` Parques nacionales de España · `plano:espana-cabos` Cabos, golfos y rías de España · `plano:espana-picos` Cumbres de España · `plano:espana-climas` Los climas de España · `plano:camino-de-santiago` El Camino de Santiago · `plano:aeropuerto` El plano del aeropuerto · `plano:estacion` El plano de la estación de tren · `plano:museo` El plano del museo · `plano:granja` El plano de la granja · `plano:castillo` El plano del castillo · `plano:supermercado` El plano del supermercado · `plano:puerto` El plano del puerto · `plano:parque-atracciones` El parque de atracciones · `plano:laberinto` El laberinto · `plano:formas-del-paisaje` Las formas del paisaje · `plano:fondo-del-mar` El fondo del mar, visto de lado · `plano:globo-terraqueo` El globo terráqueo · `plano:cole:pin=entrada,e` El plano del cole · `plano:cole:pin=pasillo-centro,n:letras=biblioteca+gimnasio+comedor+huerto` El plano del cole · `plano:zoo:ruta=entrada+cruce-sur+monos` El plano del zoo · `plano:barrio:ruta=puerta-del-cole+x1-y1+x1-y2+puerta-de-la-estacion` El barrio · `plano:prado:ruta=arbol+iglesia+pozo` El prado del árbol · `plano:clase:mudo:si=mesa-2` La clase desde arriba · `plano:isla-tesoro:si=b2` La isla del tesoro · `plano:espana-comunidades:si=aragon` Comunidades y ciudades autónomas · `plano:espana-comunidades:letras=galicia+aragon+murcia+cataluna` Comunidades y ciudades autónomas · `plano:europa:si=italia` Países de Europa · `plano:europa-de-cerca:letras=luxemburgo+monaco+andorra+san-marino` El centro y el oeste de Europa, de cerca · `plano:espana-rios:si=ebro` Ríos de España · `plano:mundo-continentes:si=africa` Continentes y océanos · `plano:metro:ruta=puerto+faro+plaza-mayor+teatro` El plano del metro · `plano:curvas-nivel:letras=ladera-empinada+ladera-suave+collado+lago` Curvas de nivel

## real

Fotos de verdad: `real:<id>`. El id no dice qué es. Se preparan con `node tools/images/foto.mjs` y pasan al juego con `node tools/images/build.mjs --fotos` (docs/IMAGENES.md §10). Solo en `img` y `oi` de las preguntas con imagen; no se mezclan con dibujos en las mismas respuestas.

214 en la lista:

`real:00781a68` Perezoso de tres dedos (*Bradypus variegatus brasiliensis*) · `real:01125e90` Babosa de mar (*Felimare picta*) · `real:02ddea6b` Marmota alpina (*Marmota marmota*) · `real:02f1a917` Insecto palo (*Clonopsis gallica*) · `real:0d6866d7` Cuervo (*Corvus corax*) · `real:0d6866d7-2` Cuervo (*Corvus corax*) · `real:0e339b91` Alcaraván común (*Burhinus oedicnemus harterti*) · `real:0edb8dc0` Paloma torcaz (*Columba palumbus*) · `real:11374245` Chotacabras europeo (*Caprimulgus europaeus*) · `real:1171bc1e` Cigüeña negra (*Ciconia nigra*) · `real:12bda78f` Cebra común (*Equus quagga*) · `real:131271a8` Licaón (*Lycaon pictus pictus*) · `real:147a3cd5` Mariposa pavo real (*Aglais io*) · `real:1522cd6d` Lobo (*Canis lupus*) · `real:179f7a9d` Estornino negro (*Sturnus unicolor*) · `real:19488cd2` Lirón careto (*Eliomys quercinus*) · `real:1ad1f749` Guepardo (*Acinonyx jubatus jubatus*) · `real:1d62e7e2` Cisne vulgar (*Cygnus olor*) · `real:1d8b327d` Liebre ibérica (*Lepus granatensis*) · `real:204e7b0b` Ciervo (*Cervus elaphus*) · `real:21aafd59` Pulpo común (*Octopus vulgaris*) · `real:21aafd59-2` Pulpo común (*Octopus vulgaris*) · `real:21c6774c` Pito real (*Picus sharpei*) · `real:22538804` Gorrión común (*Passer domesticus*) · `real:232550ef` Escarabajo rinoceronte (*Oryctes nasicornis grypus*) · `real:25232733` Grulla coronada cuelligrís (*Balearica regulorum*) · `real:253b666f` Tuátara (*Sphenodon punctatus*) · `real:26e93a44` Tucán toco (*Ramphastos toco*) · `real:275c3f0f` Hormiga recolectora (*Messor barbarus*) · `real:27cd1ad0` Eslizón tridáctilo (*Chalcides striatus*) · `real:28ea79f6` Murciélago pequeño de herradura (*Rhinolophus hipposideros*) · `real:2a85cfc5` Libélula de vientre plano (*Libellula depressa*) · `real:2c78ae4e` Foca común (*Phoca vitulina*) · `real:2d158b8c` Puercoespín indio (*Hystrix indica*) · `real:2e38119a` Zarapito real (*Numenius arquata*) · `real:2f3d9f94` Jabalí (*Sus scrofa*) · `real:30d2e38f` Avispón europeo (*Vespa crabro*) · `real:311be18f` Murciélago rabudo (*Tadarida teniotis*) · `real:31abc7c1` Flamenco común (*Phoenicopterus roseus*) · `real:339c9fe5` Muflón (*Ovis aries musimon*) · `real:33b9e64e` Ranita ibérica de San Antón (*Hyla molleri*) · `real:3490d38b` Erizo común (*Erinaceus europaeus*) · `real:35a5270e` Salamanquesa común (*Tarentola mauritanica mauritanica*) · `real:39769c72` Araña tigre (*Argiope bruennichi*) · `real:39cb522f` Libélula de nervios rojos (*Sympetrum fonscolombii*) · `real:3e104dac` Busardo ratonero (*Buteo buteo*) · `real:3f018103` Tortuga mediterránea (*Testudo hermanni hermanni*) · `real:409aa72a` Mosca cernidora (*Episyrphus balteatus*) · `real:424103fe` Flamenco común (*Phoenicopterus roseus*) · `real:438e383a` Golondrina común (*Hirundo rustica*) · `real:43d14707` Garza real (*Ardea cinerea jouyi*) · `real:452ec7d0` Jirafa (*Giraffa camelopardalis camelopardalis*) · `real:45668971` Zorro (*Vulpes vulpes*) · `real:48741c5a` Hormiga león (*Myrmeleon formicarius*) · `real:4901b278` Mapache (*Procyon lotor*) · `real:49ac42a4` León marino de California (*Zalophus californianus*) · `real:49e1cfdf` Wombat común (*Vombatus ursinus tasmaniensis*) · `real:4a5cf7ff` Capibara (*Hydrochoerus hydrochaeris*) · `real:4af851a1` Mariposa monarca (*Danaus plexippus*) · `real:4b21d684` Koala (*Phascolarctos cinereus*) · `real:4b88ca4f` Hornero común (*Furnarius rufus*) · `real:4c6b5f05` Saltamontes de alas azules (*Oedipoda caerulescens*) · `real:4cc49864` Avestruz (*Struthio camelus*) · `real:4ccd91f1` Medusa huevo frito (*Cotylorhiza tuberculata*) · `real:5119c408` Tortuga boba (*Caretta caretta*) · `real:53da8fae` Caballito del diablo azul (*Calopteryx virgo*) · `real:546001c5` Rana bermeja (*Rana temporaria*) · `real:5538f90c` Libélula emperador (*Anax imperator*) · `real:5538f90c-2` Libélula emperador (*Anax imperator*) · `real:556b8883` Elefante marino del norte (*Mirounga angustirostris*) · `real:58c281a9` Jaguar (*Panthera onca*) · `real:5a3ab1e3` Hipopótamo (*Hippopotamus amphibius*) · `real:5bf78118` Pico picapinos (*Dendrocopos major*) · `real:5cd040d6` Avestruz (*Struthio camelus*) · `real:5dac5be0` Cisne vulgar (*Cygnus olor*) · `real:5dc7ce60` Colibrí garganta rubí (*Archilochus colubris*) · `real:5e846094` Cuchara común (*Spatula clypeata*) · `real:5ee24f99` Caballito de mar mediterráneo (*Hippocampus guttulatus*) · `real:5fb8db9e` Lagartija roquera (*Podarcis muralis*) · `real:60d0fe6f` Salamandra común (*Salamandra salamandra morenica*) · `real:61358de8` Pelícano blanco (*Pelecanus onocrotalus*) · `real:61c309fc` Topo europeo (*Talpa europaea*) · `real:639a2351` Salamanquesa común (*Tarentola mauritanica*) · `real:681f5b68` Colibrí garganta rubí (*Archilochus colubris*) · `real:6899615a` Lechuza común (*Tyto alba*) · `real:6899615a-2` Lechuza común (*Tyto alba*) · `real:696814ac` Araña lobo (*Rabidosa santrita*) · `real:6a20763a` Morena mediterránea (*Muraena helena*) · `real:6b5d11ee` Ardilla roja (*Sciurus vulgaris*) · `real:6bd32e08` Verderón común (*Chloris chloris*) · `real:6d662762` Murciélago pequeño de herradura (*Rhinolophus hipposideros*) · `real:6d753fd6` Perrito de las praderas (*Cynomys ludovicianus*) · `real:6e4b9d2a` Leopardo (*Panthera pardus pardus*) · `real:714c1fad` Castor europeo (*Castor fiber*) · `real:71b95450` Mariposa macaón (*Papilio machaon*) · `real:722217b6` Gaviota patiamarilla (*Larus michahellis*) · `real:722217b6-2` Gaviota patiamarilla (*Larus michahellis*) · `real:72b86a6b` Garza real (*Ardea cinerea*) · `real:74456a01` Quebrantahuesos (*Gypaetus barbatus barbatus*) · `real:784702f1` Carbonero común (*Parus major*) · `real:7b67710c` Elefante africano (*Loxodonta africana*) · `real:7b7c4d66` Cárabo común (*Strix aluco*) · `real:7c5a4f3f` Garza real (*Ardea cinerea*) · `real:7c62482d` León (*Panthera leo melanochaita*) · `real:7db72dd0` Ornitorrinco (*Ornithorhynchus anatinus*) · `real:7f5e1e27` Cigüeña blanca (*Ciconia ciconia ciconia*) · `real:7fd862ff` Mariquita de siete puntos (*Coccinella septempunctata*) · `real:811e314e` Abeja melífera (*Apis mellifera*) · `real:81eba05a` Vicuña (*Lama vicugna*) · `real:82b99438` Mantis religiosa (*Mantis religiosa*) · `real:83f5e2f5` Mariposa macaón (*Papilio machaon*) · `real:84dae9db` Pingüino rey (*Aptenodytes patagonicus*) · `real:852d7a39` Murciélago ratonero grande (*Myotis myotis*) · `real:8580f907` Avestruz (*Struthio camelus*) · `real:878f2b1e` Mochuelo europeo (*Athene noctua*) · `real:87a104c2` Jilguero europeo (*Carduelis carduelis*) · `real:886ab624` Tapir amazónico (*Tapirus terrestris spegazzinii*) · `real:8a28ea13` Avefría europea (*Vanellus vanellus*) · `real:8a668719` Cucaburra común (*Dacelo novaeguineae*) · `real:8a9ff60d` Jabalí (*Sus scrofa*) · `real:90312e68` Ánade real (*Anas platyrhynchos*) · `real:9273ba7a` Rana patilarga (*Rana iberica*) · `real:94142864` Nutria europea (*Lutra lutra*) · `real:95d8b4c3` Hormiga recolectora americana (*Veromessor andrei*) · `real:97bd4fa5` Lince ibérico (*Lynx pardinus*) · `real:98b1c749` Armadillo de nueve bandas (*Dasypus novemcinctus*) · `real:9a830e54` Corzo (*Capreolus capreolus*) · `real:9b8a471e` Cocodrilo del Nilo (*Crocodylus niloticus*) · `real:9c2f7d0e` Pavo real (*Pavo cristatus*) · `real:9c408475` Libélula de vientre plano (*Libellula depressa*) · `real:9d448f56` Caracol común de jardín (*Cornu aspersum*) · `real:9e2e4a3e` Cigüeña blanca (*Ciconia ciconia ciconia*) · `real:9e565fbd` Águila pescadora (*Pandion haliaetus*) · `real:9f14b671` Oso hormiguero gigante (*Myrmecophaga tridactyla*) · `real:a0ab5129` Ciervo (*Cervus elaphus elaphus*) · `real:a1a8afbc` Cisne vulgar (*Cygnus olor*) · `real:a1a8afbc-2` Cisne vulgar (*Cygnus olor*) · `real:a1acc946` Rana común (*Pelophylax perezi*) · `real:a25216a6` Vuelvepiedras común (*Arenaria interpres*) · `real:a296a46f` Cangrejo corredor (*Pachygrapsus marmoratus*) · `real:a3262948` Guacamayo rojo (*Ara macao*) · `real:a3f4178a` Mariquita de siete puntos (*Coccinella septempunctata*) · `real:a44c3a94` Garcilla bueyera (*Ardea ibis*) · `real:a5783d68` Avispa papelera (*Polistes dominula*) · `real:a5f66db1` Picozapato (*Balaeniceps rex*) · `real:a6a830a2` Sepia común (*Sepia officinalis*) · `real:a8199042` Elefante marino del sur (*Mirounga leonina*) · `real:a8662c72` Águila pescadora (*Pandion haliaetus*) · `real:add043c1` Manatí del Caribe (*Trichechus manatus manatus*) · `real:af179138` Águila real (*Aquila chrysaetos canadensis*) · `real:b1052be1` Camaleón común (*Chamaeleo chamaeleon chamaeleon*) · `real:b681a0f5` Gorrión común (*Passer domesticus*) · `real:b75a8adb` Calamón común (*Porphyrio porphyrio*) · `real:ba3bd77b` Caracol común de jardín (*Cornu aspersum*) · `real:bac24dc8` Sapo común (*Bufo spinosus*) · `real:bb854211` Abejorro común (*Bombus terrestris*) · `real:bc90b08a` Avoceta común (*Recurvirostra avosetta*) · `real:bd336d94` Hormiga recolectora (*Messor barbarus*) · `real:bda7d585` Ardilla roja (*Sciurus vulgaris*) · `real:be00f3c4` Langosta egipcia (*Anacridium aegyptium*) · `real:c38dfe17` Tucán toco (*Ramphastos toco*) · `real:c4db1530` Mariposa isabelina (*Graellsia isabellae*) · `real:c4f14f50` Serval (*Leptailurus serval serval*) · `real:c96f0893` Fosa (*Cryptoprocta ferox*) · `real:ca57730c` Somormujo lavanco (*Podiceps cristatus*) · `real:cabff640` Rebeco (*Rupicapra pyrenaica ornata*) · `real:cbde0f3d` Autillo europeo (*Otus scops*) · `real:cde6083c` Tejón (*Meles meles*) · `real:ce7db98c` Estrella de mar roja (*Echinaster sepositus*) · `real:ce7db98c-2` Estrella de mar roja (*Echinaster sepositus*) · `real:cea70650` Nutria europea (*Lutra lutra*) · `real:cfbae15a` Gineta (*Genetta genetta senegalensis*) · `real:d0601886` Cormorán grande (*Phalacrocorax carbo*) · `real:d49c8839` Hiena manchada (*Crocuta crocuta*) · `real:d4b0ff36` Orejudo gris (*Plecotus austriacus*) · `real:d4da02d1` Leopardo (*Panthera pardus pardus*) · `real:d597e564` Mariposa limonera (*Gonepteryx rhamni*) · `real:d5c1e4ac` Abeja melífera (*Apis mellifera*) · `real:d7571144` Cotorra argentina (*Myiopsitta monachus*) · `real:d7b6b44e` Treparriscos (*Tichodroma muraria*) · `real:d7cfce20` Jabalí (*Sus scrofa*) · `real:d81993ca` Martín pescador (*Alcedo atthis*) · `real:d857efe8` Carraca europea (*Coracias garrulus*) · `real:d8c30902` Mosca doméstica (*Musca domestica*) · `real:d92161d4` Mariposa de la col (*Pieris brassicae*) · `real:d9e9af3b` Ánade real (*Anas platyrhynchos*) · `real:da855fea` Escutígera (*Scutigera coleoptrata*) · `real:dd83a521` Foca común (*Phoca vitulina richardii*) · `real:de4be17f` Meloncillo (*Herpestes ichneumon*) · `real:dec8d858` Delfín mular (*Tursiops truncatus*) · `real:deea468c` Conejo (*Oryctolagus cuniculus*) · `real:e0eea881` Gamo (*Dama dama*) · `real:e199fdc0` Macaco de Berbería (*Macaca sylvanus*) · `real:e2602f72` Mochuelo europeo (*Athene noctua*) · `real:e2eca803` Salmonete de roca (*Mullus surmuletus*) · `real:e2fa9b4b` Milano negro (*Milvus migrans*) · `real:e5bb1cad` Corzo (*Capreolus capreolus*) · `real:e6cdbceb` Murciélago grande de herradura (*Rhinolophus ferrumequinum*) · `real:e9218c4f` Búho chico (*Asio otus*) · `real:e982c4bc` Culebra de collar mediterránea (*Natrix astreptophora*) · `real:eac62b98` Abubilla (*Upupa epops*) · `real:ecfaa861` Cigüeñuela común (*Himantopus himantopus*) · `real:ed174227` Erizo de mar común (*Paracentrotus lividus*) · `real:ee67a383` Pez luna (*Mola mola*) · `real:eecd9f69` Mirlo común (*Turdus merula*) · `real:eefea3d4` Oso pardo (*Ursus arctos beringianus*) · `real:f2844257` Espátula común (*Platalea leucorodia*) · `real:f492965b` Ranita meridional (*Hyla meridionalis*) · `real:f9b2eba1` Tritón jaspeado (*Triturus marmoratus*) · `real:fa2e4f3b` Foca gris (*Halichoerus grypus*) · `real:fb86bb1a` Garduña (*Martes foina*) · `real:fbd8dd44` Garceta común (*Egretta garzetta*) · `real:fc5586ef` Mariquita de siete puntos (*Coccinella septempunctata*) · `real:feafa019` Lagartija verdosa (*Podarcis virescens*)

## reloj

`reloj:H:MM` (hora de 1 a 12, minutos de 00 a 59; vale cualquiera, no solo las de la lista). Estilos: `reloj:3:30:romanos`, `reloj:3:30:rayas` (sin números). La aguja corta y roja marca la hora; la larga y azul, los minutos.

50 en la lista:

`reloj:1:00` Reloj a las 1:00 · `reloj:1:15` Reloj a las 1:15 · `reloj:1:30` Reloj a las 1:30 · `reloj:1:45` Reloj a las 1:45 · `reloj:2:00` Reloj a las 2:00 · `reloj:2:15` Reloj a las 2:15 · `reloj:2:30` Reloj a las 2:30 · `reloj:2:45` Reloj a las 2:45 · `reloj:3:00` Reloj a las 3:00 · `reloj:3:15` Reloj a las 3:15 · `reloj:3:30` Reloj a las 3:30 · `reloj:3:45` Reloj a las 3:45 · `reloj:4:00` Reloj a las 4:00 · `reloj:4:15` Reloj a las 4:15 · `reloj:4:30` Reloj a las 4:30 · `reloj:4:45` Reloj a las 4:45 · `reloj:5:00` Reloj a las 5:00 · `reloj:5:15` Reloj a las 5:15 · `reloj:5:30` Reloj a las 5:30 · `reloj:5:45` Reloj a las 5:45 · `reloj:6:00` Reloj a las 6:00 · `reloj:6:15` Reloj a las 6:15 · `reloj:6:30` Reloj a las 6:30 · `reloj:6:45` Reloj a las 6:45 · `reloj:7:00` Reloj a las 7:00 · `reloj:7:15` Reloj a las 7:15 · `reloj:7:30` Reloj a las 7:30 · `reloj:7:45` Reloj a las 7:45 · `reloj:8:00` Reloj a las 8:00 · `reloj:8:15` Reloj a las 8:15 · `reloj:8:30` Reloj a las 8:30 · `reloj:8:45` Reloj a las 8:45 · `reloj:9:00` Reloj a las 9:00 · `reloj:9:15` Reloj a las 9:15 · `reloj:9:30` Reloj a las 9:30 · `reloj:9:45` Reloj a las 9:45 · `reloj:10:00` Reloj a las 10:00 · `reloj:10:15` Reloj a las 10:15 · `reloj:10:30` Reloj a las 10:30 · `reloj:10:45` Reloj a las 10:45 · `reloj:11:00` Reloj a las 11:00 · `reloj:11:15` Reloj a las 11:15 · `reloj:11:30` Reloj a las 11:30 · `reloj:11:45` Reloj a las 11:45 · `reloj:12:00` Reloj a las 12:00 · `reloj:12:15` Reloj a las 12:15 · `reloj:12:30` Reloj a las 12:30 · `reloj:12:45` Reloj a las 12:45 · `reloj:10:10:romanos` Reloj a las 10:10 · `reloj:4:00:rayas` Reloj a las 4:00

## reloj-digital

`reloj-digital:HH:MM` de 0:00 a 23:59 (vale cualquiera). Con `reloj-digital:07:05` se ve el cero delante.

12 en la lista:

`reloj-digital:7:00` Reloj digital: 7:00 · `reloj-digital:8:15` Reloj digital: 8:15 · `reloj-digital:9:30` Reloj digital: 9:30 · `reloj-digital:10:45` Reloj digital: 10:45 · `reloj-digital:12:00` Reloj digital: 12:00 · `reloj-digital:13:00` Reloj digital: 13:00 · `reloj-digital:15:30` Reloj digital: 15:30 · `reloj-digital:17:45` Reloj digital: 17:45 · `reloj-digital:20:15` Reloj digital: 20:15 · `reloj-digital:21:05` Reloj digital: 21:05 · `reloj-digital:0:00` Reloj digital: 0:00 · `reloj-digital:23:59` Reloj digital: 23:59

## reloj-en

`reloj-en:<caja>:H:MM` (de 1:00 a 12:59) y, si hace falta, `:opciones` unidas con `+`. Cajas: pared, cocina, pulsera, estacion, despertador, torre, bolsillo, cuco, pendulo. Opciones: romanos, rayas (sin números), cuatro (solo 12, 3, 6 y 9), vacio (ni números ni rayas), sin-corta o sin-larga (falta una aguja), sin-agujas, negras (las dos agujas del mismo color), seg=20 (segundero), tapa=3 o tapa=3-7 (números tapados con «?»), y el color de la caja (rojo, azul, verde, morado, naranja, rosa, amarillo, gris, marron). Ej.: `reloj-en:pulsera:8:20:romanos+rosa`, `reloj-en:pared:4:45:rayas+negras`. La aguja corta (roja) avanza con los minutos, como en un reloj de verdad.

26 en la lista:

`reloj-en:pared:3:00` Reloj de pared · `reloj-en:pared:4:45` Reloj de pared · `reloj-en:pared:8:20:rayas` Reloj de pared · `reloj-en:pared:6:30:cuatro+azul` Reloj de pared · `reloj-en:pared:7:10:romanos+rojo` Reloj de pared · `reloj-en:pared:2:35:vacio+verde` Reloj de pared · `reloj-en:pared:9:40:negras+rayas+morado` Reloj de pared · `reloj-en:pared:5:00:sin-corta` Reloj de pared · `reloj-en:pared:10:00:sin-larga` Reloj de pared · `reloj-en:pared:12:00:tapa=4` Reloj de pared · `reloj-en:pared:12:00:sin-agujas+tapa=3-8` Reloj de pared · `reloj-en:pared:1:15:seg=40+naranja` Reloj de pared · `reloj-en:cocina:1:30` Reloj de cocina · `reloj-en:cocina:11:50:rayas+naranja` Reloj de cocina · `reloj-en:pulsera:8:20` Reloj de pulsera · `reloj-en:pulsera:12:55:romanos+rosa` Reloj de pulsera · `reloj-en:estacion:9:05` Reloj de estación · `reloj-en:estacion:7:42:rayas` Reloj de estación · `reloj-en:despertador:7:30` Despertador · `reloj-en:despertador:6:45:verde` Despertador · `reloj-en:torre:12:00:romanos` Reloj de torre · `reloj-en:torre:5:15` Reloj de torre · `reloj-en:bolsillo:10:10:romanos` Reloj de bolsillo · `reloj-en:cuco:4:00` Reloj de cuco · `reloj-en:cuco:8:30:romanos` Reloj de cuco · `reloj-en:pendulo:2:50` Reloj de péndulo

## digital-en

`digital-en:<aparato>:HH:MM` de 0:00 a 23:59 (`07:05` pinta el cero de delante; `_` tapa una cifra: `15:_5`). Aparatos: mesilla, movil, horno, coche, pulsera, parada. Con `:sol`, `:luna`, `:am` o `:pm` al final sale esa señal (en mesilla, movil y pulsera), y con `:seg=SS`, los segundos (en mesilla, pulsera y parada).

15 en la lista:

`digital-en:mesilla:7:15` Reloj digital de mesilla · `digital-en:mesilla:21:40:luna` Reloj digital de mesilla · `digital-en:mesilla:8:05:am` Reloj digital de mesilla · `digital-en:movil:16:30` Hora en un móvil · `digital-en:movil:9:41:sol` Hora en un móvil · `digital-en:movil:1_:20` Hora en un móvil · `digital-en:horno:12:45` Reloj del microondas · `digital-en:horno:20:05` Reloj del microondas · `digital-en:coche:18:10` Reloj del coche · `digital-en:pulsera:10:08` Reloj digital de pulsera · `digital-en:pulsera:6:50:pm` Reloj digital de pulsera · `digital-en:pulsera:14:59:seg=58` Reloj digital de pulsera · `digital-en:parada:23:55` Panel de la estación · `digital-en:parada:0:10` Panel de la estación · `digital-en:parada:15:_5` Panel de la estación

## relojes

De 2 a 4 relojes en fila (4 van de dos en dos): `relojes:H:MM=rotulo,H:MM=rotulo`. Con `d` delante, digital (`d15:30`); `_` es un reloj por descubrir. Delante pueden ir opciones: `relojes:flecha:9:15=empieza,10:00=acaba` (con una flecha entre los dos primeros), y las de `reloj-en` (`flecha+rayas:`). El rótulo es opcional; `_` es un espacio y las tildes corrientes se ponen solas. Ej.: `relojes:d15:00=madrid,d14:00=canarias`, `relojes:flecha:4:30=sale,_=llega`.

9 en la lista:

`relojes:flecha:9:15=empieza,10:00=acaba` Relojes · `relojes:flecha:4:30=sale,_=llega` Relojes · `relojes:flecha+rayas:7:50=antes,8:25=despues` Relojes · `relojes:d15:00=madrid,d14:00=canarias` Relojes · `relojes:12:00=madrid,11:00=lisboa,6:00=nueva_york` Relojes · `relojes:3:00=a,3:15=b,3:30=c,3:45=d` Relojes · `relojes:flecha:d17:40=entra,d18:25=sale` Relojes · `relojes:6:30,d18:30` Relojes · `relojes:d21:00=madrid,_=canarias` Relojes

## cronometro

`cronometro:M:SS` y, si hace falta, décimas o centésimas: `cronometro:0:12.4`, `cronometro:1:05.38`; `cronometro:agujas:37` es uno de aguja que da la vuelta en 60 segundos.

7 en la lista:

`cronometro:0:09` Cronómetro · `cronometro:0:12.4` Cronómetro · `cronometro:1:05` Cronómetro · `cronometro:1:05.38` Cronómetro · `cronometro:12:40` Cronómetro · `cronometro:agujas:15` Cronómetro · `cronometro:agujas:37` Cronómetro

## temporizador

`temporizador:MIN` (de 1 a 60): de cocina, de aguja; la parte roja es lo que falta para que suene. `temporizador:pantalla:M:SS`, digital, con cuenta atrás.

6 en la lista:

`temporizador:10` Temporizador · `temporizador:25` Temporizador · `temporizador:45` Temporizador · `temporizador:60` Temporizador · `temporizador:pantalla:4:30` Temporizador · `temporizador:pantalla:15:00` Temporizador

## linea-dia

El día entero, de 0 a 24 horas, con la noche oscura, el sol y la luna: `linea-dia:8:00=a,14:00=b,21:30=c` (hasta 4 marcas; el rótulo, una letra o una palabra corta; `linea-dia:17:00=_` pone una interrogación). Con `doce:` delante, las horas van de 12 en 12 (`linea-dia:doce:9:00=a`).

6 en la lista:

`linea-dia:8:00=a,14:00=b,21:30=c` El día, de 0 a 24 horas · `linea-dia:7:30=desayuno,14:00=comida,21:00=cena` El día, de 0 a 24 horas · `linea-dia:17:00=_` El día, de 0 a 24 horas · `linea-dia:doce:10:00=a,22:00=b` El día, de 0 a 24 horas · `linea-dia:0:00=a,12:00=b` El día, de 0 a 24 horas · `linea-dia:3:00=a,9:00=b,15:00=c,20:00=d` El día, de 0 a 24 horas

## franja

Un trozo del día con lo que dura cada cosa: `franja:16..19:16:30-17:15=partido,17:45-18:30=merienda` (de 1 a 6 horas; rayas cada cuarto de hora, o cada 10 minutos con `franja:10m:9..11:…`; hasta 4 bloques). Rótulo de una letra o una palabra; si no cabe en su bloque, da error.

4 en la lista:

`franja:16..19:16:30-17:15=a,17:45-18:30=b` Un trozo del día · `franja:9..12:9:00-10:30=mates,10:45-11:30=recreo` Un trozo del día · `franja:10m:10..11:10:10-10:40=ducha` Un trozo del día · `franja:17..21:17:00-18:30=cine,19:00-20:15=cena` Un trozo del día

## saltos

La recta de los saltos, para sumar tiempo o dinero: `saltos:9:40:20m+1h+15m` (minutos `m`, horas `h`, segundos `s`) o `saltos:3.60e:40c+1e+5e` (del precio a lo que se paga). De 1 a 4 saltos; acaba en «?». Con `:todo` se escriben todos los números; con `:atras`, los saltos van hacia atrás (se resta).

5 en la lista:

`saltos:9:40:20m+1h` Recta de saltos · `saltos:9:40:20m+1h+15m:todo` Recta de saltos · `saltos:11:10:10m+30m:atras` Recta de saltos · `saltos:3.60e:40c+1e` Recta de saltos · `saltos:3.60e:40c+1e+5e:todo` Recta de saltos

## reloj-antiguo

Relojes de antes: `sol` (hora de 7 a 17 (`sol:10`, `sol:15`)); `arena` (la arena que queda arriba (`arena:3/4`, `arena:0/4`)); `agua` (rayas a las que llega el agua del cuenco de abajo y rayas que tiene (`agua:3/6`)); `vela` (marcas que quedan y marcas que tenía (`vela:4/6`)). En el de sol, la sombra cae a la izquierda por la mañana y a la derecha por la tarde. El de cuco y el de péndulo están en `reloj-en`.

10 en la lista:

`reloj-antiguo:sol:9` Reloj de sol · `reloj-antiguo:sol:12` Reloj de sol · `reloj-antiguo:sol:16` Reloj de sol · `reloj-antiguo:arena:4/4` Reloj de arena · `reloj-antiguo:arena:3/4` Reloj de arena · `reloj-antiguo:arena:1/4` Reloj de arena · `reloj-antiguo:agua:3/6` Reloj de agua · `reloj-antiguo:agua:5/5` Reloj de agua · `reloj-antiguo:vela:6/6` Vela con marcas · `reloj-antiguo:vela:4/6` Vela con marcas

## senal

`senal:<cual>`: stop, ceda-el-paso, entrada-prohibida, circulacion-prohibida, velocidad-30, velocidad-50, velocidad-120, prohibido-adelantar, prohibido-peatones, prohibido-bicis, prohibido-girar-derecha, prohibido-girar-izquierda, prohibido-aparcar, peligro-ninos, peligro-peatones, peligro-curva, peligro-semaforo, peligro-animales, peligro-obras, peligro-otros, peligro-nieve, obligatorio-recto, obligatorio-derecha, rotonda, carril-bici, via-peatonal, paso-de-peatones, aparcamiento, hospital, calle-sin-salida, autopista, semaforo-rojo, semaforo-ambar, semaforo-verde, peatones-rojo, peatones-verde.

36 en la lista:

`senal:stop` Stop (detención obligatoria) · `senal:ceda-el-paso` Ceda el paso · `senal:entrada-prohibida` Entrada prohibida · `senal:circulacion-prohibida` Circulación prohibida · `senal:velocidad-30` Velocidad máxima 30 · `senal:velocidad-50` Velocidad máxima 50 · `senal:velocidad-120` Velocidad máxima 120 · `senal:prohibido-adelantar` Adelantamiento prohibido · `senal:prohibido-peatones` Prohibido el paso a peatones · `senal:prohibido-bicis` Prohibidas las bicicletas · `senal:prohibido-girar-derecha` Prohibido girar a la derecha · `senal:prohibido-girar-izquierda` Prohibido girar a la izquierda · `senal:prohibido-aparcar` Prohibido aparcar · `senal:peligro-ninos` Peligro: niños · `senal:peligro-peatones` Peligro: paso de peatones · `senal:peligro-curva` Peligro: curva a la derecha · `senal:peligro-semaforo` Peligro: semáforo · `senal:peligro-animales` Peligro: animales sueltos · `senal:peligro-obras` Peligro: obras · `senal:peligro-otros` Otros peligros · `senal:peligro-nieve` Peligro: nieve o hielo · `senal:obligatorio-recto` Obligatorio seguir recto · `senal:obligatorio-derecha` Obligatorio girar a la derecha · `senal:rotonda` Rotonda (sentido giratorio) · `senal:carril-bici` Vía para bicicletas · `senal:via-peatonal` Camino para peatones · `senal:paso-de-peatones` Paso de peatones · `senal:aparcamiento` Aparcamiento · `senal:hospital` Hospital · `senal:calle-sin-salida` Calle sin salida · `senal:autopista` Autopista · `senal:semaforo-rojo` Semáforo en rojo · `senal:semaforo-ambar` Semáforo en ámbar · `senal:semaforo-verde` Semáforo en verde · `senal:peatones-rojo` Semáforo de peatones en rojo · `senal:peatones-verde` Semáforo de peatones en verde

## nota

`nota:<nota>` en clave de sol: do, re, mi, fa, sol, la, si, do-agudo, re-agudo, mi-agudo, fa-agudo (el `do` es el de la línea adicional de abajo). Varias seguidas con `+` (hasta 5): `nota:do+mi+sol`.

12 en la lista:

`nota:do` Do · `nota:re` Re · `nota:mi` Mi · `nota:fa` Fa · `nota:sol` Sol · `nota:la` La · `nota:si` Si · `nota:do-agudo` Do agudo · `nota:re-agudo` Re agudo · `nota:mi-agudo` Mi agudo · `nota:fa-agudo` Fa agudo · `nota:do+mi+sol` Notas en el pentagrama

## musica

Figuras y signos sueltos: `musica:<cual>`: redonda, blanca, negra, corchea, semicorchea, dos-corcheas, silencio-redonda, silencio-blanca, silencio-negra, silencio-corchea, silencio-semicorchea, clave-de-sol, clave-de-fa, pentagrama, sostenido, bemol, becuadro.

17 en la lista:

`musica:redonda` Redonda · `musica:blanca` Blanca · `musica:negra` Negra · `musica:corchea` Corchea · `musica:semicorchea` Semicorchea · `musica:dos-corcheas` Dos corcheas · `musica:silencio-redonda` Silencio de redonda · `musica:silencio-blanca` Silencio de blanca · `musica:silencio-negra` Silencio de negra · `musica:silencio-corchea` Silencio de corchea · `musica:silencio-semicorchea` Silencio de semicorchea · `musica:clave-de-sol` Clave de sol · `musica:clave-de-fa` Clave de fa · `musica:pentagrama` Pentagrama · `musica:sostenido` Sostenido · `musica:bemol` Bemol · `musica:becuadro` Becuadro

## silueta

`silueta:<nombre>`: dibujo de un solo color oscuro. Bueno para dinosaurios, monumentos, instrumentos y órganos. Para la sombra de un dibujo a color usa `sombra:<dibujo>`.

176 en la lista:

**Dinosaurios y prehistoria**: `silueta:velociraptor` Velociraptor · `silueta:cabeza-de-triceratops` Cabeza de triceratops · `silueta:parasaurolophus` Parasaurolophus · `silueta:plesiosaurio` Plesiosaurio · `silueta:pterodactilo` Pterodáctilo · `silueta:diplodocus` Diplodocus · `silueta:dimetrodon` Dimetrodon · `silueta:cabeza-de-tiranosaurio` Cabeza de tiranosaurio · `silueta:craneo-de-tiranosaurio` Cráneo de tiranosaurio · `silueta:esqueleto-de-cuello-largo` Esqueleto de cuello largo · `silueta:esqueleto-de-dinosaurio` Esqueleto de dinosaurio · `silueta:trilobites` Trilobites · `silueta:amonites-vivo` Amonites vivo · `silueta:fosil-de-amonites` Fósil de amonites · `silueta:mamut` Mamut · `silueta:dolmen` Dolmen · `silueta:menhir` Menhir · `silueta:huevo-de-dinosaurio` Huevo de dinosaurio · `silueta:huellas-de-dinosaurio` Huellas de dinosaurio · `silueta:estegosaurio` Estegosaurio · `silueta:triceratops` Triceratops · `silueta:anquilosaurio` Anquilosaurio

**Animales**: `silueta:caballito-de-mar` Caballito de mar · `silueta:tortuga-marina` Tortuga marina · `silueta:erizo-de-mar` Erizo de mar · `silueta:manta-raya` Manta raya · `silueta:pez-payaso` Pez payaso · `silueta:rape-abisal` Rape abisal · `silueta:pirana` Piraña · `silueta:calamar-gigante` Calamar gigante · `silueta:cachalote` Cachalote · `silueta:delfin` Delfín · `silueta:nautilo` Nautilo · `silueta:lenguado` Lenguado · `silueta:avestruz` Avestruz · `silueta:garza` Garza · `silueta:tucan` Tucán · `silueta:colibri` Colibrí · `silueta:lechuza` Lechuza · `silueta:cuervo` Cuervo · `silueta:cisne` Cisne · `silueta:kiwi-ave` Kiwi (ave) · `silueta:cabeza-de-aguila` Cabeza de águila · `silueta:camaleon` Camaleón · `silueta:salamanquesa` Salamanquesa · `silueta:mantis-religiosa` Mantis religiosa · `silueta:libelula` Libélula · `silueta:escarabajo` Escarabajo · `silueta:ardilla` Ardilla · `silueta:puercoespin` Puercoespín · `silueta:armadillo` Armadillo · `silueta:castor` Castor · `silueta:canguro` Canguro · `silueta:murcielago` Murciélago · `silueta:cabeza-de-ciervo` Cabeza de ciervo · `silueta:oso-hormiguero` Oso hormiguero

**Plantas**: `silueta:roble` Roble · `silueta:hoja-de-roble` Hoja de roble · `silueta:bellota` Bellota · `silueta:abedules` Abedules · `silueta:pino` Pino · `silueta:sauce-lloron` Sauce llorón · `silueta:hoja-de-castano` Hoja de castaño · `silueta:rama-de-olivo` Rama de olivo · `silueta:espigas-de-trigo` Espigas de trigo · `silueta:hoja-de-tilo` Hoja de tilo

**Monumentos e historia**: `silueta:torre-inclinada-de-pisa` Torre inclinada de Pisa · `silueta:esfinge-de-egipto` Esfinge de Egipto · `silueta:piramide-maya` Pirámide maya · `silueta:templo-griego` Templo griego · `silueta:puente-de-la-torre` Puente de la Torre · `silueta:torre-del-reloj` Torre del reloj · `silueta:piramide-de-cristal` Pirámide de cristal · `silueta:puente-de-rialto` Puente de Rialto · `silueta:acueducto` Acueducto · `silueta:moai` Moái · `silueta:torre-de-castillo` Torre de castillo · `silueta:castillo` Castillo · `silueta:molino-de-viento` Molino de viento · `silueta:molino-de-agua` Molino de agua · `silueta:faro` Faro · `silueta:iglu` Iglú · `silueta:tipi` Tipi · `silueta:choza` Choza · `silueta:pozo` Pozo · `silueta:trirreme` Trirreme · `silueta:carabela` Carabela · `silueta:galeon` Galeón · `silueta:barco-vikingo` Barco vikingo · `silueta:carro-romano` Carro romano · `silueta:casco-de-centurion` Casco de centurión · `silueta:casco-griego` Casco griego · `silueta:casco-con-cuernos` Casco con cuernos · `silueta:vasija-antigua` Vasija antigua · `silueta:sol-azteca` Sol azteca · `silueta:piramides-de-egipto` Pirámides de Egipto · `silueta:torre-eiffel` Torre Eiffel · `silueta:coliseo` Coliseo

**Mitos y cuentos**: `silueta:centauro` Centauro · `silueta:minotauro` Minotauro · `silueta:pegaso` Pegaso · `silueta:medusa-mito` Medusa (mito) · `silueta:caballo-de-troya` Caballo de Troya · `silueta:unicornio` Unicornio · `silueta:sirena` Sirena · `silueta:grifo-criatura` Grifo (criatura) · `silueta:esfinge-griega` Esfinge griega · `silueta:hidra` Hidra · `silueta:kraken` Kraken · `silueta:hombre-lobo` Hombre lobo · `silueta:cabeza-de-dragon` Cabeza de dragón

**Instrumentos y música**: `silueta:gaita` Gaita · `silueta:clarinete` Clarinete · `silueta:trombon` Trombón · `silueta:tuba` Tuba · `silueta:trompa` Trompa · `silueta:arpa` Arpa · `silueta:lira` Lira · `silueta:piano-de-cola` Piano de cola · `silueta:organo-de-tubos` Órgano de tubos · `silueta:ocarina` Ocarina · `silueta:flauta-de-pan` Flauta de Pan · `silueta:gong` Gong · `silueta:yembe` Yembé · `silueta:bateria` Batería · `silueta:xilofono` Xilófono · `silueta:pandereta` Pandereta · `silueta:trompeta` Trompeta · `silueta:flauta-dulce` Flauta dulce · `silueta:maracas` Maracas · `silueta:banyo` Banyo · `silueta:guitarra` Guitarra · `silueta:violin` Violín · `silueta:acordeon` Acordeón · `silueta:metronomo` Metrónomo · `silueta:clave-de-sol` Clave de sol · `silueta:clave-de-fa` Clave de fa

**Cuerpo**: `silueta:rinones` Riñones · `silueta:estomago` Estómago · `silueta:higado` Hígado · `silueta:pulmones` Pulmones · `silueta:cerebro` Cerebro · `silueta:esqueleto` Esqueleto · `silueta:costillas` Costillas · `silueta:pelvis` Pelvis · `silueta:rodilla-por-dentro` Rodilla por dentro · `silueta:adn` ADN

**Deportes**: `silueta:tiro-con-arco` Tiro con arco · `silueta:saltar-a-la-comba` Saltar a la comba · `silueta:canasta` Canasta · `silueta:guante-de-beisbol` Guante de béisbol · `silueta:zapatillas-de-punta` Zapatillas de punta · `silueta:correr` Correr · `silueta:esqui` Esquí · `silueta:halterofilia` Halterofilia · `silueta:aletas-de-buceo` Aletas de buceo

**Inventos y energía**: `silueta:aerogenerador` Aerogenerador · `silueta:placa-solar` Placa solar · `silueta:central-nuclear` Central nuclear · `silueta:pozo-de-petroleo` Pozo de petróleo · `silueta:submarino` Submarino · `silueta:dirigible` Dirigible · `silueta:globo-aerostatico` Globo aerostático · `silueta:biplano` Biplano · `silueta:locomotora-de-vapor` Locomotora de vapor · `silueta:grua` Grúa · `silueta:tornillo` Tornillo · `silueta:catalejo` Catalejo · `silueta:brujula` Brújula · `silueta:sextante` Sextante · `silueta:reloj-de-arena` Reloj de arena · `silueta:pluma-y-tintero` Pluma y tintero · `silueta:microfono-antiguo` Micrófono antiguo · `silueta:abaco` Ábaco · `silueta:robot-antiguo` Robot antiguo · `silueta:presa` Presa

## simbolo

`simbolo:<nombre>`: un símbolo de los que salen en los mapas, blanco sobre una placa de color. Hay: camping, mirador, hospital, gasolinera, aeropuerto, puerto, informacion, parking, fuente, refugio, castillo, playa, museo, bici, restaurante, farmacia, ermita, puente, cascada, cueva, embarcadero. `hospital` es una H, `parking` una P, `informacion` una i y `farmacia` una cruz.

21 en la lista:

`simbolo:camping` Camping · `simbolo:mirador` Mirador · `simbolo:hospital` Hospital · `simbolo:gasolinera` Gasolinera · `simbolo:aeropuerto` Aeropuerto · `simbolo:puerto` Puerto · `simbolo:informacion` Información · `simbolo:parking` Aparcamiento · `simbolo:fuente` Fuente · `simbolo:refugio` Refugio · `simbolo:castillo` Castillo · `simbolo:playa` Playa · `simbolo:museo` Museo · `simbolo:bici` Carril bici · `simbolo:restaurante` Restaurante · `simbolo:farmacia` Farmacia · `simbolo:ermita` Ermita · `simbolo:puente` Puente · `simbolo:cascada` Cascada · `simbolo:cueva` Cueva · `simbolo:embarcadero` Embarcadero

## simetria

`simetria:<cosa>:<eje>` dibuja una cosa con una línea de puntos encima; eje: vertical, horizontal, diagonal o ninguno (sin línea). OJO: la línea se dibuja aunque NO sea eje de simetría, para poder preguntarlo. Cosas y sus ejes verdaderos: mariposa (vertical); abeto (vertical); pez (horizontal); hoja (vertical); cohete (vertical); taza (ninguno); cuadrado (vertical, horizontal, diagonal); rectangulo (vertical, horizontal); rombo (vertical, horizontal); romboide (ninguno); circulo (vertical, horizontal, diagonal); ovalo (vertical, horizontal); semicirculo (vertical); corazon (vertical); estrella (vertical); cruz (vertical, horizontal, diagonal); flecha (horizontal); triangulo-equilatero (vertical); triangulo-isosceles (vertical); triangulo-escaleno (ninguno); trapecio-isosceles (vertical); trapecio-rectangulo (ninguno); pentagono (vertical); hexagono (vertical, horizontal); octogono (vertical, horizontal, diagonal); luna (horizontal); letra-a (vertical); letra-h (vertical, horizontal); letra-t (vertical); letra-e (horizontal); letra-m (vertical); letra-x (vertical, horizontal); letra-f (ninguno); letra-n (ninguno); letra-d (horizontal). Cuadrículas: `simetria:mitad-K` (K de 1 a 20) es medio dibujo con su eje; `simetria:otra-K` es la otra mitad correcta y `simetria:mal-K-1`, `-2`, `-3` son tres equivocadas; `simetria:entera-K` es el dibujo completo.

59 en la lista:

`simetria:mariposa:vertical` Mariposa · `simetria:abeto:vertical` Abeto · `simetria:pez:horizontal` Pez · `simetria:hoja:vertical` Hoja · `simetria:cohete:vertical` Cohete · `simetria:taza:vertical` Taza · `simetria:cuadrado:vertical` Cuadrado · `simetria:rectangulo:vertical` Rectángulo · `simetria:rombo:vertical` Rombo · `simetria:romboide:vertical` Romboide · `simetria:circulo:vertical` Círculo · `simetria:ovalo:vertical` Óvalo · `simetria:semicirculo:vertical` Semicírculo · `simetria:corazon:vertical` Corazón · `simetria:estrella:vertical` Estrella · `simetria:cruz:vertical` Cruz · `simetria:flecha:horizontal` Flecha · `simetria:triangulo-equilatero:vertical` Triángulo equilátero · `simetria:triangulo-isosceles:vertical` Triángulo isósceles · `simetria:triangulo-escaleno:vertical` Triángulo escaleno · `simetria:trapecio-isosceles:vertical` Trapecio isósceles · `simetria:trapecio-rectangulo:vertical` Trapecio rectángulo · `simetria:pentagono:vertical` Pentágono · `simetria:hexagono:vertical` Hexágono · `simetria:octogono:vertical` Octógono · `simetria:luna:horizontal` Luna · `simetria:letra-a:vertical` Letra A · `simetria:letra-h:vertical` Letra H · `simetria:letra-t:vertical` Letra T · `simetria:letra-e:horizontal` Letra E · `simetria:letra-m:vertical` Letra M · `simetria:letra-x:vertical` Letra X · `simetria:letra-f:vertical` Letra F · `simetria:letra-n:vertical` Letra N · `simetria:letra-d:horizontal` Letra D · `simetria:corazon:horizontal` Corazón · `simetria:mariposa:horizontal` Mariposa · `simetria:rectangulo:diagonal` Rectángulo · `simetria:pez:vertical` Pez · `simetria:cuadrado:diagonal` Cuadrado · `simetria:mariposa:ninguno` Mariposa · `simetria:mitad-1` Medio dibujo en cuadrícula · `simetria:otra-1` Medio dibujo en cuadrícula · `simetria:mal-1-1` Medio dibujo en cuadrícula · `simetria:mal-1-2` Medio dibujo en cuadrícula · `simetria:mal-1-3` Medio dibujo en cuadrícula · `simetria:entera-1` Dibujo simétrico · `simetria:mitad-2` Medio dibujo en cuadrícula · `simetria:otra-2` Medio dibujo en cuadrícula · `simetria:mal-2-1` Medio dibujo en cuadrícula · `simetria:mal-2-2` Medio dibujo en cuadrícula · `simetria:mal-2-3` Medio dibujo en cuadrícula · `simetria:entera-2` Dibujo simétrico · `simetria:mitad-3` Medio dibujo en cuadrícula · `simetria:otra-3` Medio dibujo en cuadrícula · `simetria:mal-3-1` Medio dibujo en cuadrícula · `simetria:mal-3-2` Medio dibujo en cuadrícula · `simetria:mal-3-3` Medio dibujo en cuadrícula · `simetria:entera-3` Dibujo simétrico

## solido

`solido:<cuerpo>`, con las aristas ocultas en puntos. Cuerpos: cubo, prisma-rectangular, prisma-triangular, prisma-cuadrangular, prisma-pentagonal, prisma-hexagonal, piramide-triangular, piramide-cuadrada, piramide-pentagonal, piramide-hexagonal, octaedro, cilindro, cono, esfera, semiesfera. En los que tienen caras planas (los once primeros): `solido:cubo:cara`, `:arista` o `:vertice` pintan ese elemento de rojo.

21 en la lista:

`solido:cubo` Cubo · `solido:prisma-rectangular` Prisma rectangular (ortoedro) · `solido:prisma-triangular` Prisma triangular · `solido:prisma-cuadrangular` Prisma de base cuadrada · `solido:prisma-pentagonal` Prisma pentagonal · `solido:prisma-hexagonal` Prisma hexagonal · `solido:piramide-triangular` Pirámide triangular · `solido:piramide-cuadrada` Pirámide de base cuadrada · `solido:piramide-pentagonal` Pirámide pentagonal · `solido:piramide-hexagonal` Pirámide hexagonal · `solido:octaedro` Octaedro · `solido:cilindro` Cilindro · `solido:cono` Cono · `solido:esfera` Esfera · `solido:semiesfera` Semiesfera · `solido:cubo:cara` Cubo · `solido:cubo:arista` Cubo · `solido:cubo:vertice` Cubo · `solido:piramide-cuadrada:cara` Pirámide de base cuadrada · `solido:piramide-cuadrada:arista` Pirámide de base cuadrada · `solido:piramide-cuadrada:vertice` Pirámide de base cuadrada

## desarrollo

`desarrollo:<cuerpo>`: el cuerpo desplegado. Hay: cubo, cubo-2, cubo-3, cubo-4, cubo-5, cubo-6, no-cubo-1, no-cubo-2, no-cubo-3, no-cubo-4, no-cubo-5, no-cubo-6, prisma-rectangular, prisma-triangular, prisma-hexagonal, piramide-triangular, piramide-cuadrada, piramide-pentagonal, piramide-hexagonal, cilindro, cono. Los `cubo…` se pliegan de verdad en un cubo; los `no-cubo-…` no.

21 en la lista:

`desarrollo:cubo` Desarrollo de un cubo · `desarrollo:cubo-2` Desarrollo de un cubo · `desarrollo:cubo-3` Desarrollo de un cubo · `desarrollo:cubo-4` Desarrollo de un cubo · `desarrollo:cubo-5` Desarrollo de un cubo · `desarrollo:cubo-6` Desarrollo de un cubo · `desarrollo:no-cubo-1` Seis cuadrados que no forman un cubo · `desarrollo:no-cubo-2` Seis cuadrados que no forman un cubo · `desarrollo:no-cubo-3` Seis cuadrados que no forman un cubo · `desarrollo:no-cubo-4` Seis cuadrados que no forman un cubo · `desarrollo:no-cubo-5` Seis cuadrados que no forman un cubo · `desarrollo:no-cubo-6` Seis cuadrados que no forman un cubo · `desarrollo:prisma-rectangular` Desarrollo de un prisma rectangular · `desarrollo:prisma-triangular` Desarrollo de un prisma triangular · `desarrollo:prisma-hexagonal` Desarrollo de un prisma hexagonal · `desarrollo:piramide-triangular` Desarrollo de una pirámide triangular · `desarrollo:piramide-cuadrada` Desarrollo de una pirámide de base cuadrada · `desarrollo:piramide-pentagonal` Desarrollo de una pirámide pentagonal · `desarrollo:piramide-hexagonal` Desarrollo de una pirámide hexagonal · `desarrollo:cilindro` Desarrollo de un cilindro · `desarrollo:cono` Desarrollo de un cono

## sombra

`sombra:<dibujo>`: la sombra oscura de cualquier `dibujo:`, para adivinar qué es (`sombra:elefante`). Mírala antes de usarla: los que son una cara redonda no se reconocen.

8 en la lista:

`sombra:elefante` Elefante (sombra) · `sombra:jirafa` Jirafa (sombra) · `sombra:gato` Gato (sombra) · `sombra:canguro` Canguro (sombra) · `sombra:pinguino` Pingüino (sombra) · `sombra:bicicleta` Bicicleta (sombra) · `sombra:tijeras` Tijeras (sombra) · `sombra:llave` Llave (sombra)

## fauna

Animales de verdad con habilidades sorprendentes, con las partes que los distinguen: `fauna:insecto-hoja` (insecto verde y plano con forma de hoja); `fauna:rama-tres-escondidos` (una rama con muchas hojas verdes; algunas tienen patas); `fauna:arana-saltarina` (araña peluda de frente, con ocho ojos de distinto tamaño); `fauna:arana-saltarina-rama` (araña de ojos enormes en la punta de una rama); `fauna:matamata` (tortuga de agua con caparazón de picos y cabeza de hoja); `fauna:lagarto-cornudo-arriba` (lagarto ancho y con pinchos, visto desde arriba); `fauna:dragon-nadando` (el mismo pez, con unas aletas transparentes que se mueven); `fauna:arana-red` (araña colgada boca abajo con una red pequeña entre las patas); `fauna:arana-red-manchas` (la misma araña, sobre una hoja con manchitas blancas); `fauna:matamata-boca` (tortuga con cabeza de hoja que abre muchísimo la boca ante unos peces); `fauna:insecto-hoja-andando` (insecto con forma de hoja que se balancea al andar por una rama); `fauna:cangrejo-anemona` (cangrejo con una anémona en una pinza y la otra vacía); `fauna:serpiente-planea` (serpiente de cuerpo plano, en forma de S, en el aire entre dos árboles); `fauna:cuervo-y-persona` (un cuervo en una valla mira a una persona); `fauna:musarana-elefante` (animalito de patas largas con la nariz muy larga y doblada hacia abajo); `fauna:pulpo-plano` (pulpo a rayas que nada con los brazos juntos hacia atrás); `fauna:insecto-hoja-huevos` (insecto hoja en una rama y huevos marrones con pico en el suelo); `fauna:rana-bajo-tierra` (corte del suelo seco: abajo, una rana dentro de una funda fina).

18 en la lista:

`fauna:insecto-hoja` Insecto verde y plano con forma de hoja · `fauna:rama-tres-escondidos` Una rama con muchas hojas verdes; algunas tienen patas · `fauna:arana-saltarina` Araña peluda de frente, con ocho ojos de distinto tamaño · `fauna:arana-saltarina-rama` Araña de ojos enormes en la punta de una rama · `fauna:matamata` Tortuga de agua con caparazón de picos y cabeza de hoja · `fauna:lagarto-cornudo-arriba` Lagarto ancho y con pinchos, visto desde arriba · `fauna:dragon-nadando` El mismo pez, con unas aletas transparentes que se mueven · `fauna:arana-red` Araña colgada boca abajo con una red pequeña entre las patas · `fauna:arana-red-manchas` La misma araña, sobre una hoja con manchitas blancas · `fauna:matamata-boca` Tortuga con cabeza de hoja que abre muchísimo la boca ante unos peces · `fauna:insecto-hoja-andando` Insecto con forma de hoja que se balancea al andar por una rama · `fauna:cangrejo-anemona` Cangrejo con una anémona en una pinza y la otra vacía · `fauna:serpiente-planea` Serpiente de cuerpo plano, en forma de S, en el aire entre dos árboles · `fauna:cuervo-y-persona` Un cuervo en una valla mira a una persona · `fauna:musarana-elefante` Animalito de patas largas con la nariz muy larga y doblada hacia abajo · `fauna:pulpo-plano` Pulpo a rayas que nada con los brazos juntos hacia atrás · `fauna:insecto-hoja-huevos` Insecto hoja en una rama y huevos marrones con pico en el suelo · `fauna:rana-bajo-tierra` Corte del suelo seco: abajo, una rana dentro de una funda fina

## comic

Viñetas y páginas de historieta, todas nuestras: `comic:puntos-suspensivos`, `comic:hola-grande-pequeno`, `comic:pagina-5`, `comic:ojos-corazon`, `comic:sin-bocadillos`, `comic:dos-bocadillos-altura`, `comic:bocadillo-dos-rabillos`, `comic:notas-en-bocadillo`, `comic:lejos-cerca`, `comic:rabillo-fuera`, `comic:lapiz-hueco-color`, `comic:borde-ondulado`, `comic:mientras-tanto`, `comic:pagina-entera`, `comic:desde-arriba`, `comic:caida-1-o-6`, `comic:hoja-doblada`, `comic:cuadernillo-8`, `comic:tres-veces-la-misma`, `comic:dice-que-no-tiembla`, `comic:original-y-libro`. Y páginas con letras para preguntar el orden de lectura: `comic:orden-2x2`, `comic:orden-manga` y `comic:orden-alta` (una viñeta alta a la izquierda, dos a su derecha y una ancha debajo).

24 en la lista:

`comic:puntos-suspensivos` Una maestra pregunta y un niño contesta con tres puntos · `comic:hola-grande-pequeno` Dos niños dicen lo mismo con letras de distinto tamaño · `comic:pagina-5` Una página de cómic con sus viñetas · `comic:ojos-corazon` Un niño mira una tarta con corazones en los ojos · `comic:sin-bocadillos` Tres viñetas con una gata y un ovillo · `comic:dos-bocadillos-altura` Una niña y un perro, con un bocadillo cada uno a distinta altura · `comic:bocadillo-dos-rabillos` Un bocadillo con dos picos, uno hacia cada niño · `comic:notas-en-bocadillo` Una niña en la ducha y un bocadillo con notas de música · `comic:lejos-cerca` La misma niña en dos viñetas: entera en la calle y solo la cara · `comic:rabillo-fuera` Una cocina vacía y un bocadillo cuyo pico sale del dibujo · `comic:lapiz-hueco-color` Tres recuadros: un gato a lápiz, un hueco y el gato a todo color · `comic:borde-ondulado` Un abuelo mira una foto; en otra viñeta de borde ondulado, un niño con una peonza · `comic:mientras-tanto` Un perro come tarta en la cocina; en otra viñeta, una niña pone la mesa en el jardín · `comic:pagina-entera` Dos páginas: una con ocho viñetas pequeñas y otra con un solo dibujo · `comic:desde-arriba` Una plaza vacía vista desde muy arriba, con un niño pequeño en medio · `comic:caida-1-o-6` La caída de un jarrón en dos páginas: una viñeta o seis estrechas · `comic:hoja-doblada` Una hoja doblada con cuatro páginas numeradas y un montón de seis hojas grapadas · `comic:cuadernillo-8` Un cuadernillo abierto por fuera: a la derecha la página 1 y a la izquierda una interrogación · `comic:tres-veces-la-misma` Una sola viñeta con la misma niña tres veces en una escalera · `comic:dice-que-no-tiembla` Un niño con las piernas temblando dice que no tiene miedo · `comic:original-y-libro` Un dibujo grande de 30 centímetros y un tebeo pequeño, con una flecha que dice la mitad · `comic:orden-2x2` Página de historieta con letras en las viñetas · `comic:orden-manga` Página de historieta con letras en las viñetas · `comic:orden-alta` Página de historieta con letras en las viñetas

## historieta

Historietas de varias viñetas; las desordenadas llevan letras: `historieta:balon-ventana` (una niña chuta un balón, un recuadro vacío y una ventana rota), `historieta:bufanda` (cuatro viñetas seguidas de un niño en un tren).

2 en la lista:

`historieta:balon-ventana` Una niña chuta un balón, un recuadro vacío y una ventana rota · `historieta:bufanda` Cuatro viñetas seguidas de un niño en un tren

## cosa-heroe

Objetos sueltos de historias de superhéroes, genéricos y nuestros: `cosa-heroe:puerta-estrella` (un agujero luminoso con cinco puntas), `cosa-heroe:puerta-redonda` (un agujero luminoso redondo), `cosa-heroe:puerta-cuadrada` (un agujero luminoso de cuatro lados), `cosa-heroe:puerta-triangular` (un agujero luminoso de tres lados), `cosa-heroe:armas-4` (cuatro objetos con letras: dos espadas, un palo largo, dos tridentes cortos y dos palos con cadena), `cosa-heroe:maza` (un palo con una bola de metal llena de pinchos en la punta), `cosa-heroe:mascara-portero` (una careta azul y blanca con una rejilla de metal delante y dos correas), `cosa-heroe:diapason` (una pieza de metal con dos puntas largas y un mango; al lado, unas ondas), `cosa-heroe:gafas-3d` (unas gafas de cartón con un cristal rojo y otro azul), `cosa-heroe:cristal-verde` (un grupo de cristales verdes que brillan), `cosa-heroe:saltamontes` (un saltamontes rojo, de lado, con dos antenas largas en la cabeza), `cosa-heroe:baston-plateado` (un bastón corto de metal que se está alargando por las dos puntas).

12 en la lista:

`cosa-heroe:puerta-estrella` Un agujero luminoso con cinco puntas · `cosa-heroe:puerta-redonda` Un agujero luminoso redondo · `cosa-heroe:puerta-cuadrada` Un agujero luminoso de cuatro lados · `cosa-heroe:puerta-triangular` Un agujero luminoso de tres lados · `cosa-heroe:armas-4` Cuatro objetos con letras: dos espadas, un palo largo, dos tridentes cortos y dos palos con cadena · `cosa-heroe:maza` Un palo con una bola de metal llena de pinchos en la punta · `cosa-heroe:mascara-portero` Una careta azul y blanca con una rejilla de metal delante y dos correas · `cosa-heroe:diapason` Una pieza de metal con dos puntas largas y un mango; al lado, unas ondas · `cosa-heroe:gafas-3d` Unas gafas de cartón con un cristal rojo y otro azul · `cosa-heroe:cristal-verde` Un grupo de cristales verdes que brillan · `cosa-heroe:saltamontes` Un saltamontes rojo, de lado, con dos antenas largas en la cabeza · `cosa-heroe:baston-plateado` Un bastón corto de metal que se está alargando por las dos puntas

## emergencia

Carteles, planos y gente que ayuda: `emergencia:salida-izquierda` (cartel verde con una figura que corre y una flecha hacia un lado); `emergencia:punto-encuentro` (cartel verde con cuatro flechas que apuntan a un grupo de personas); `emergencia:cinturon-bien` (cinturón que cruza el hombro y la barriga); `emergencia:cinturon-bajo-el-brazo` (cinturón que pasa por debajo del brazo); `emergencia:cinturon-por-detras` (cinturón que pasa por detrás de la espalda); `emergencia:cinturon-suelto` (cinturón sin abrochar); `emergencia:plano-sin-escalones` (plano con cuatro salidas: escaleras, una puerta cerrada, una rampa y un escalón); `emergencia:plano-con-humo` (plano con una persona en el centro y tres salidas: a 10 pasos con humo, a 25 pasos y a 15 pasos y luego 15 más); `emergencia:banderas-playa` (una playa con dos banderas iguales, rojas por arriba y amarillas por abajo, con un hueco en medio); `emergencia:rescate-tiempos` (mapa con una barca en apuros y tres ayudas: un barco a 25 minutos, un helicóptero a 10 y una lancha a 15); `emergencia:busqueda-cuadricula` (un monte dividido en cuadros de seis por cuatro; ocho están tachados).

11 en la lista:

`emergencia:salida-izquierda` Cartel verde con una figura que corre y una flecha hacia un lado · `emergencia:punto-encuentro` Cartel verde con cuatro flechas que apuntan a un grupo de personas · `emergencia:cinturon-bien` Cinturón que cruza el hombro y la barriga · `emergencia:cinturon-bajo-el-brazo` Cinturón que pasa por debajo del brazo · `emergencia:cinturon-por-detras` Cinturón que pasa por detrás de la espalda · `emergencia:cinturon-suelto` Cinturón sin abrochar · `emergencia:plano-sin-escalones` Plano con cuatro salidas: escaleras, una puerta cerrada, una rampa y un escalón · `emergencia:plano-con-humo` Plano con una persona en el centro y tres salidas: a 10 pasos con humo, a 25 pasos y a 15 pasos y luego 15 más · `emergencia:banderas-playa` Una playa con dos banderas iguales, rojas por arriba y amarillas por abajo, con un hueco en medio · `emergencia:rescate-tiempos` Mapa con una barca en apuros y tres ayudas: un barco a 25 minutos, un helicóptero a 10 y una lancha a 15 · `emergencia:busqueda-cuadricula` Un monte dividido en cuadros de seis por cuatro; ocho están tachados

## signo-comic

Signos, bocadillos y herramientas del cómic, todo nuestro: `signo-comic:interrogacion` (una niña mira una hoja y sobre su cabeza sale un signo), `signo-comic:nube-negra` (una niña con una nube oscura y un rayo sobre la cabeza), `signo-comic:polvo` (una calle vacía con una nube de polvo y unas rayas que salen por un lado), `signo-comic:garabatos` (un señor enfadado con un bocadillo lleno de dibujitos: calavera, rayo, espiral y cerdo), `signo-comic:radio` (una radio en una mesa con un bocadillo de picos; un gato la mira), `signo-comic:tres-globos` (una niña y un perro con tres bocadillos, cada uno con su letra), `signo-comic:ojos-equis` (un niño con dos equis en vez de ojos, junto a un balón que ha rebotado), `signo-comic:flores` (un señor con las manos juntas y un bocadillo decorado con florecitas), `signo-comic:burbuja-nariz` (una niña de manga con los ojos cerrados y una burbuja que le sale de la nariz), `signo-comic:vena-manga` (un niño de manga con una marca roja de cuatro curvas en la frente), `signo-comic:torcida` (una viñeta con toda la habitación inclinada hacia un lado), `signo-comic:globos-vacios` (dos viñetas pintadas a todo color con los bocadillos en blanco), `signo-comic:lineas-foco` (una cara en el centro y muchas rayas que van hacia ella desde los bordes), `signo-comic:continuara` (una niña en un pasillo; una mano asoma por la puerta y abajo hay un cartel), `signo-comic:lapiz-azul` (un perro dibujado con un lápiz azul y repasado a medias con tinta negra), `signo-comic:puntos-energia` (una explosión en el espacio rodeada de manchas redondas negras, grandes y pequeñas), `signo-comic:tintas` (cuatro botes de tinta en fila: azul claro, rosa fuerte, amarillo y uno con interrogación), `signo-comic:maleta-playa` (dos viñetas: una niña hace la maleta y luego está en la playa), `signo-comic:brillo` (un espejo de pie con tres rayitas torcidas en el cristal), `signo-comic:sorpresa` (una niña abre una caja y le salen rayitas alrededor de la cabeza), `signo-comic:escalofrio` (un teléfono con rayas onduladas a los dos lados), `signo-comic:portadas` (dos hojas de un cómic: una con un título y un número grandes, otra con seis viñetas), `signo-comic:dos-tamanos` (un dibujo en una hoja muy grande y el mismo, más pequeño, en un cómic abierto).

23 en la lista:

`signo-comic:interrogacion` Una niña mira una hoja y sobre su cabeza sale un signo · `signo-comic:nube-negra` Una niña con una nube oscura y un rayo sobre la cabeza · `signo-comic:polvo` Una calle vacía con una nube de polvo y unas rayas que salen por un lado · `signo-comic:garabatos` Un señor enfadado con un bocadillo lleno de dibujitos: calavera, rayo, espiral y cerdo · `signo-comic:radio` Una radio en una mesa con un bocadillo de picos; un gato la mira · `signo-comic:tres-globos` Una niña y un perro con tres bocadillos, cada uno con su letra · `signo-comic:ojos-equis` Un niño con dos equis en vez de ojos, junto a un balón que ha rebotado · `signo-comic:flores` Un señor con las manos juntas y un bocadillo decorado con florecitas · `signo-comic:burbuja-nariz` Una niña de manga con los ojos cerrados y una burbuja que le sale de la nariz · `signo-comic:vena-manga` Un niño de manga con una marca roja de cuatro curvas en la frente · `signo-comic:torcida` Una viñeta con toda la habitación inclinada hacia un lado · `signo-comic:globos-vacios` Dos viñetas pintadas a todo color con los bocadillos en blanco · `signo-comic:lineas-foco` Una cara en el centro y muchas rayas que van hacia ella desde los bordes · `signo-comic:continuara` Una niña en un pasillo; una mano asoma por la puerta y abajo hay un cartel · `signo-comic:lapiz-azul` Un perro dibujado con un lápiz azul y repasado a medias con tinta negra · `signo-comic:puntos-energia` Una explosión en el espacio rodeada de manchas redondas negras, grandes y pequeñas · `signo-comic:tintas` Cuatro botes de tinta en fila: azul claro, rosa fuerte, amarillo y uno con interrogación · `signo-comic:maleta-playa` Dos viñetas: una niña hace la maleta y luego está en la playa · `signo-comic:brillo` Un espejo de pie con tres rayitas torcidas en el cristal · `signo-comic:sorpresa` Una niña abre una caja y le salen rayitas alrededor de la cabeza · `signo-comic:escalofrio` Un teléfono con rayas onduladas a los dos lados · `signo-comic:portadas` Dos hojas de un cómic: una con un título y un número grandes, otra con seis viñetas · `signo-comic:dos-tamanos` Un dibujo en una hoja muy grande y el mismo, más pequeño, en un cómic abierto

## traje

Un maniquí disfrazado: `traje:capa+botas`. Piezas: capa, antifaz, botas, guantes, cinturon, y también `capa-rayas` y `capa-lunares`; `traje:liso`, sin nada. Quien no lleva botas va con zapatillas, y quien no lleva guantes, con los dedos al aire. `traje:cinturon-sobre-capa`: una capa cerrada por delante con el cinturón encima.

16 en la lista:

`traje:cinturon` Disfraz con cinturón · `traje:antifaz` Disfraz con antifaz · `traje:botas` Disfraz con botas · `traje:guantes` Disfraz con guantes · `traje:capa` Disfraz con capa · `traje:capa+botas+antifaz` Disfraz con capa, antifaz y botas · `traje:botas+antifaz` Disfraz con antifaz y botas · `traje:capa+antifaz` Disfraz con capa y antifaz · `traje:capa+botas` Disfraz con capa y botas · `traje:capa+botas+guantes` Disfraz con capa, botas y guantes · `traje:antifaz+guantes+botas` Disfraz con antifaz, botas y guantes · `traje:capa+guantes` Disfraz con capa y guantes · `traje:capa-rayas` Disfraz con capa a rayas · `traje:capa-lunares` Disfraz con capa de lunares · `traje:liso` Disfraz con nada · `traje:cinturon-sobre-capa` Cinturón abrochado encima de una capa

## trajes

Varios maniquíes en fila (de 2 a 6), separados por comas: `trajes:capa,botas,capa,capa+botas`; `_` es un hueco. Detrás: `:letras` (A, B, C…) o `:puntos=capa-1+antifaz-2+botas-4` (arriba, lo que vale cada pieza). `trajes:12:capa=2+7+9`: 12 (o 6), y llevan capa los de esos sitios. `trajes:botones=4:3`: 3 disfraces con 4 botones. `trajes:parche`: uno de frente con un parche y tres de espaldas, A, B y C.

12 en la lista:

`trajes:capa,botas,capa,capa+botas` 4 disfraces en fila · `trajes:capa+antifaz,botas+antifaz,capa+antifaz,capa+guantes:letras` 4 disfraces en fila · `trajes:capa,botas,capa,botas,capa,_` 6 disfraces en fila · `trajes:capa+botas+cinturon,capa+botas` 2 disfraces en fila · `trajes:capa+guantes+botas,capa+guantes+botas,capa+botas,capa+guantes+botas:letras` 4 disfraces en fila · `trajes:capa+antifaz,capa,capa+antifaz,antifaz,capa` 5 disfraces en fila · `trajes:capa-lisa,capa-rayas,capa-lunares:letras` 3 disfraces en fila · `trajes:capa+antifaz,antifaz+botas,capa+botas,botas:puntos=capa-1+antifaz-2+botas-4` 4 disfraces en fila · `trajes:6:capa=2+5` 6 disfraces y algunos con capa · `trajes:12:capa=2+7+9` 12 disfraces y algunos con capa · `trajes:botones=4:3` Disfraces con botones · `trajes:parche` Uno de frente con un parche y tres de espaldas

## antes-despues

La misma persona disfrazada, antes y después, con una flecha en medio: `antes-despues:capa+guantes+botas,capa+botas`. Mismas piezas que `traje:`.

2 en la lista:

`antes-despues:capa+guantes+botas,capa+botas` El mismo disfraz, antes y después · `antes-despues:capa-rayas+guantes+botas,capa-lunares+botas+antifaz` El mismo disfraz, antes y después

## sombra-traje

La sombra de una persona de lado con una cosa: `sombra-traje:capa`. Hay: capa, mochila, paraguas, globo.

4 en la lista:

`sombra-traje:capa` Sombra de alguien con capa · `sombra-traje:mochila` Sombra de alguien con mochila · `sombra-traje:paraguas` Sombra de alguien con paraguas · `sombra-traje:globo` Sombra de alguien con globo

## capa-suelta

Una capa sola: `capa-suelta:lisa`, `:rayas`, `:lunares`; `capa-suelta:agujero` (con forma de estrella), `capa-suelta:mitad=5` (la mitad izquierda, con 5 lunares), `capa-suelta:doblada` (con un corte de tres lados en el doblez), `capa-suelta:trozos=3` (cuatro cuadrados de 3 cm), `capa-suelta:cuadricula=6x4` (el lado corto de arriba es el cuello).

8 en la lista:

`capa-suelta:lisa` Capa · `capa-suelta:rayas` Capa · `capa-suelta:lunares` Capa · `capa-suelta:agujero` Capa con un agujero · `capa-suelta:mitad=5` Capa · `capa-suelta:doblada` Tela doblada con un corte · `capa-suelta:trozos=3` Capa · `capa-suelta:cuadricula=6x4` Capa

## capas-fila

Capas en fila: `capas-fila:rayas,lunares,lisa,_` (`_` = hueco), o con ese número de lunares: `capas-fila:1,3,6,10,_` (vale 1 a 7 y 10). En tabla, por filas separadas con `/`: `capas-fila:1,2,3/2,3,5/4,3,_`, o con la tela y el largo (`l` larga, `m` media, `c` corta): `capas-fila:lunares.l,rayas.l,lisa.l/…`.

4 en la lista:

`capas-fila:rayas,lunares,lisa,rayas,lunares,_` Fila de capas con un hueco · `capas-fila:1,3,6,10,_` Fila de capas con un hueco · `capas-fila:1,2,3/2,3,5/4,3,_` Tabla de capas con un hueco · `capas-fila:lunares.l,rayas.l,lisa.l/lunares.m,rayas.m,lisa.m/lunares.c,rayas.c,_` Tabla de capas con un hueco

## perchero

`perchero:ganchos=4:rayas=4`: ganchos numerados y una capa de rayas en ese.

1 en la lista:

`perchero:ganchos=4:rayas=4` Capas colgadas

## tierra

`tierra:<parte>` con una flecha, `tierra:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `tierra:entero` sin flechas. Partes: corteza, manto, nucleo-externo, nucleo-interno, nucleo.

6 en la lista:

`tierra:entero` La Tierra cortada para ver sus capas · `tierra:corteza` corteza · `tierra:manto` manto · `tierra:nucleo-externo` núcleo externo · `tierra:nucleo-interno` núcleo interno · `tierra:nucleo` núcleo

## volcan

`volcan:<parte>` con una flecha, `volcan:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `volcan:entero` sin flechas. Partes: crater, chimenea, camara, lava, cono, nube.

7 en la lista:

`volcan:entero` Volcán por dentro · `volcan:crater` cráter · `volcan:chimenea` chimenea · `volcan:camara` cámara de magma · `volcan:lava` lava · `volcan:cono` cono volcánico · `volcan:nube` nube de gases y cenizas

## ciclo-agua

`ciclo-agua:<parte>` con una flecha, `ciclo-agua:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `ciclo-agua:entero` sin flechas. Partes: evaporacion, condensacion, precipitacion, rio, subterranea, mar, nieve.

8 en la lista:

`ciclo-agua:entero` Ciclo del agua · `ciclo-agua:evaporacion` evaporación · `ciclo-agua:condensacion` condensación · `ciclo-agua:precipitacion` precipitación · `ciclo-agua:rio` río (escorrentía) · `ciclo-agua:subterranea` agua subterránea (infiltración) · `ciclo-agua:mar` mar · `ciclo-agua:nieve` nieve

## relieve

`relieve:<parte>` con una flecha, `relieve:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `relieve:entero` sin flechas. Partes: montana, rio, lago, isla, archipielago, peninsula, golfo, cabo, playa, volcan, desembocadura.

12 en la lista:

`relieve:entero` Paisaje visto desde arriba, con costa · `relieve:montana` montaña · `relieve:rio` río · `relieve:lago` lago · `relieve:isla` isla · `relieve:archipielago` archipiélago · `relieve:peninsula` península · `relieve:golfo` golfo · `relieve:cabo` cabo · `relieve:playa` playa · `relieve:volcan` volcán · `relieve:desembocadura` desembocadura

## oceano

`oceano:<parte>` con una flecha, `oceano:<parte>+<parte>…` (2 a 5) con flechas A, B, C… en ese orden, o `oceano:entero` sin flechas. Partes: luz-solar, crepuscular, medianoche, abisal, fosas.

6 en la lista:

`oceano:entero` Capas del océano · `oceano:luz-solar` zona de luz · `oceano:crepuscular` zona crepuscular · `oceano:medianoche` zona de medianoche · `oceano:abisal` zona abisal · `oceano:fosas` fosas oceánicas

## brujula

`brujula:<rumbo>`: rosa de los vientos que solo lleva escrita la N, con una flecha roja que sale del centro hacia ese rumbo. Rumbos: norte, noreste, este, sureste, sur, suroeste, oeste, noroeste. `brujula:completa` lleva las cuatro letras (N, S, E, O).

9 en la lista:

`brujula:norte` norte · `brujula:noreste` noreste · `brujula:este` este · `brujula:sureste` sureste · `brujula:sur` sur · `brujula:suroeste` suroeste · `brujula:oeste` oeste · `brujula:noroeste` noroeste · `brujula:completa` Rosa de los vientos

## estado

Estados del agua: `estado:solido`, `estado:liquido`, `estado:gaseoso`. Con `:particulas` detrás, cómo están sus partículas. Cambios: `estado:solido-liquido` (dos dibujos con una flecha; vale cualquier pareja: fusión, solidificación, evaporación, condensación, sublimación).

10 en la lista:

`estado:solido` Cubitos de hielo · `estado:liquido` Vaso de agua · `estado:gaseoso` Olla con vapor · `estado:solido:particulas` Partículas · `estado:liquido:particulas` Partículas · `estado:gaseoso:particulas` Partículas · `estado:solido-liquido` Fusión · `estado:liquido-solido` Solidificación · `estado:liquido-gaseoso` Evaporación · `estado:gaseoso-liquido` Condensación

## cacharro

Máquinas de jugar y de casa, sin marcas: recreativa, consola-de-mano, tableta, ordenador, tele-con-consola, gafas-vr, tele-de-tubo, tele-plana, proyector, casete, cartucho, manillar, bosque, bomba, volante, bongos, maquina-de-coser, tostadora, aspiradora, caballito, tablero-go, tablero-ajedrez.

22 en la lista:

`cacharro:recreativa` máquina recreativa · `cacharro:consola-de-mano` consola de mano · `cacharro:tableta` tableta · `cacharro:ordenador` ordenador de mesa · `cacharro:tele-con-consola` consola conectada a la tele · `cacharro:gafas-vr` visor de realidad virtual · `cacharro:tele-de-tubo` tele de tubo · `cacharro:tele-plana` tele plana · `cacharro:proyector` proyector pequeño · `cacharro:casete` cinta de casete · `cacharro:cartucho` cartucho de consola · `cacharro:manillar` manillar de bicicleta · `cacharro:bosque` bosque · `cacharro:bomba` bomba de tebeo · `cacharro:volante` volante de coche · `cacharro:bongos` dos tambores pequeños unidos · `cacharro:maquina-de-coser` máquina de coser · `cacharro:tostadora` tostadora de pan · `cacharro:aspiradora` aspiradora · `cacharro:caballito` caballito que se mece · `cacharro:tablero-go` tablero cuadriculado con piedras · `cacharro:tablero-ajedrez` tablero de ajedrez

## mandos-pila

`mandos-pila:3,1,4,2`: cuatro mandos con letra y las rayitas de batería que les quedan (1 a 4).

1 en la lista:

`mandos-pila:3,1,4,2` cuatro mandos con su batería

## flechas

`flechas:puerta`: un muñeco a la derecha, una puerta a la izquierda y las cuatro teclas de flecha con letra (A izquierda, B arriba, C abajo, D derecha).

1 en la lista:

`flechas:puerta` las cuatro flechas del teclado

## teclas

`teclas:w,a,s,d`: cuatro teclas de letra, la primera arriba y las otras tres debajo.

1 en la lista:

`teclas:w,a,s,d` cuatro teclas

## botones

`botones:musica,pausa,ajustes,casa`: cuatro botones redondos. Hay: musica, pausa, ajustes, casa.

1 en la lista:

`botones:musica,pausa,ajustes,casa` cuatro botones de un juego

## partes-de-mando

Un mando de frente con la cruceta (A), los botones (B), la palanca (C) y el botón de empezar (D).

1 en la lista:

`partes-de-mando` partes de un mando

## baile

`baile:izquierda+derecha`: una alfombra de baile con esas flechas encendidas y su aviso en la pantalla.

1 en la lista:

`baile:izquierda+derecha` alfombra de baile: izquierda y derecha

## truco

La fila de flechas del código Konami con la séptima en blanco, y las letras B y A.

1 en la lista:

`truco` fila de flechas con un hueco

## vista

`vista:<desde dónde>`: la misma clase de juego vista por los ojos (`primera`), por detrás (`tercera`), de `lado`, desde `arriba` o `isometrica`.

5 en la lista:

`vista:primera` juego visto por los ojos del personaje · `vista:tercera` juego visto por detrás del personaje · `vista:lado` juego visto de lado · `vista:arriba` juego visto desde arriba · `vista:isometrica` juego visto en diagonal, con rombos

## partida

`partida:2` o `partida:4`: una tele con la pantalla dividida, una carrera en cada trozo.

1 en la lista:

`partida:4` pantalla partida

## ritmo

`ritmo:c5,a3,d2,b1`: cuatro carriles A, B, C y D con una nota cada uno; el número (1 a 6) dice lo que ha bajado.

1 en la lista:

`ritmo:c5,a3,d2,b1` notas que bajan por cuatro carriles

## barras-vida

`barras-vida:70,35,90,15`: cuatro criaturas nuestras con su barra de vida (1 a 100) y su letra.

1 en la lista:

`barras-vida:70,35,90,15` cuatro criaturas con su barra de vida

## corazones

`corazones:13`: diez corazones en dos filas; cada punto pinta medio (0 a 20).

1 en la lista:

`corazones:13` corazones con 13 medios

## trozos

`trozos:4`: cuartos de corazón sueltos (1 a 16) y, al lado, un corazón partido en cuatro.

2 en la lista:

`trozos:4` 4 cuartos de corazón · `trozos:11` 11 cuartos de corazón

## receta

`receta:arena`: arena que entra en un horno y un hueco con interrogación.

1 en la lista:

`receta:arena` arena en el horno

## tiro

`tiro:torre`: un tirachinas, tres caminos en arco (A corto, B a la diana, C largo) y una torre con una diana.

1 en la lista:

`tiro:torre` tirachinas y tres caminos

## capas-fondo

Un paisaje en cuatro capas con letra: nubes (A), montañas (B), árboles (C) y una valla muy cerca (D).

1 en la lista:

`capas-fondo` paisaje por capas

## bolas-triangulos

Dos bolas en 3D: la A, con pocos triángulos; la B, con muchos.

1 en la lista:

`bolas-triangulos` dos bolas hechas con triángulos

## piramide

`piramide:7`: una pirámide de cubos vista de frente, con 1, 2, 3… en cada fila (3 a 7).

1 en la lista:

`piramide:7` pirámide de cubos de 7 filas

## fachada

Un rascacielos de noche con piezas de colores hechas de cuadros en la fachada.

1 en la lista:

`fachada` rascacielos con cuadros de colores

## bicho-juego

Animales de verdad que han inspirado a personajes: ajolote, equidna, tapir.

3 en la lista:

`bicho-juego:ajolote` ajolote · `bicho-juego:equidna` equidna · `bicho-juego:tapir` tapir

## pixel

`pixel:<dibujo>`, hecho con cuadros. Dibujos: pera, bicho. La pera admite `:gris` (cuatro tonos), `:dos` (blanco y negro), `:neon` y `:color`.

5 en la lista:

`pixel:pera:gris` pera de cuadros · `pixel:pera:color` pera de cuadros · `pixel:pera:dos` pera de cuadros · `pixel:pera:neon` pera de cuadros · `pixel:bicho` bicho de cuadros

## pixel-tallas

`pixel-tallas:corazon`: el mismo corazón con cuadros medianos, muy grandes, pequeños y muy pequeños (A, B, C y D).

1 en la lista:

`pixel-tallas:corazon` cuatro corazones de cuadros

## pixel-espejo

Un andarín de cuadros y su reflejo, con una flecha de ida y vuelta.

1 en la lista:

`pixel-espejo` un bicho y su reflejo

## pasos

Los cuatro dibujos de un bicho que anda, con letras.

1 en la lista:

`pasos` cuatro dibujos de un bicho andando

## baldosas

Un mapa visto desde arriba hecho con cinco baldosas que se repiten.

1 en la lista:

`baldosas` mapa de baldosas

## cajas-choque

Cuatro parejas de bichos dentro de su caja de puntos; solo se montan las cajas de la D.

1 en la lista:

`cajas-choque` parejas de bichos con su caja

## tetro

`tetro:<pieza>`: una pieza (o, i, t, l, j, s, z y `cruz`, que tiene cinco cuadros), con `-90`, `-180` o `-270` si va girada. `tetro:s.z` pone dos con letras y `tetro:todas`, las siete.

10 en la lista:

`tetro:o` pieza cuadrada · `tetro:i` pieza larga · `tetro:t` pieza en forma de te · `tetro:l` pieza en forma de ele · `tetro:j` pieza en forma de jota · `tetro:s` pieza en forma de ese · `tetro:z` pieza en forma de zeta · `tetro:cruz` cruz de cinco cuadros · `tetro:s.z` pieza en forma de ese y pieza en forma de zeta · `tetro:todas` las siete piezas

## giros

`giros:<modelo>:<a>,<b>,<c>,<d>`: una pieza arriba y cuatro debajo con letras, cada una con su giro (`l-90`).

1 en la lista:

`giros:l:j-90,s,l-90,t` una pieza y otras cuatro giradas

## tetris

`tetris:<filas>`: filas separadas por `/`, con un color del 1 al 7 o `0` si está vacío. `:cae=o` pone una pieza cayendo (`iv` = la larga de pie; `:col=3`, en qué columna) y `:letras=1,4,7.5`, letras en los huecos de esas columnas.

2 en la lista:

`tetris:2200033/2210334/1114445` tablero de bloques · `tetris:1012023003/1012023003/1112223333:cae=o:letras=1,4,7.5` tablero de bloques

## minas

`minas:<filas>`: cifras (casillas abiertas; 0 sale en blanco), `w x y z` (tapadas, con las letras A, B, C y D), `h` (tapada) y `f` (bandera). Quien escribe la pregunta comprueba que solo hay una solución.

2 en la lista:

`minas:wxyz/1110/0000` buscaminas · `minas:0000/1221/wxyz` buscaminas

## culebra

`culebra:<columnas>x<filas>:<cuadros de la cola a la cabeza>:<fruta=cuadro,…>`, con cuadros como en el ajedrez pero con la fila 1 arriba (`b3,c3,d3`). Frutas: manzana, pera, cereza, uva.

1 en la lista:

`culebra:9x6:b3,c3,d3,e3:cereza=h3,pera=e1,uva=b6,manzana=h6` serpiente en su tablero

## sokoban

`sokoban:<filas>`: `h` pared, `0` suelo, `c` caja, `w x y z` cajas con letra A, B, C y D, `m` marca, `j` mozo.

1 en la lista:

`sokoban:hhhhhhh/h00000h/h0jc0mh/h00000h/hhhhhhh` almacén con cajas

## burbujas

`burbujas:<filas>:tiro=<color>`: bolas `r a v m` (roja, amarilla, verde, morada; cada una con su marca) o `0`, al tresbolillo. `:camino=3.2` marca con puntos dónde se para el tiro (fila.columna) y `:letras=0.5,2.5`, grupos con letra en el techo.

1 en la lista:

`burbujas:rrvvaamm/0rv0a0m0:tiro=a:letras=0.5,2.5,4.5,6.5` bolas de colores y un cañón

## fichas

`fichas:32+32`: dos fichas que se juntan y el hueco del resultado. `fichas:128,64,32,32` las pone en fila; con `/`, en varias filas (0 = hueco).

2 en la lista:

`fichas:32+32` fichas 32+32 · `fichas:128,64,32,32` fichas 128, 64, 32, 32

## luces

`luces:010/111/010`: luces encendidas (1) y apagadas (0). `:letras=11,33` pone A, B… en la fila y columna que digas, contando desde 1.

1 en la lista:

`luces:010/111/010` cuadro de luces

## pong

`pong:derecha` (la pelota va hacia la pala de la derecha) o `pong:rebote` (va hacia la pared de arriba; cuatro puntos con letra a la derecha).

2 en la lista:

`pong:derecha` partido de dos palas · `pong:rebote` pelota que va a la pared de arriba

## ladrillos

`ladrillos:recto` (la pelota sube en línea recta) o `ladrillos:rebote` (toca antes la pared de la izquierda). Cuatro ladrillos con letra.

2 en la lista:

`ladrillos:recto` pared de ladrillos y pelota · `ladrillos:rebote` pared de ladrillos y pelota

## rocas

`rocas:grande` (una grande, dos medianas y un hueco) o `rocas:borde` (una nave que sale por arriba y cuatro letras abajo).

2 en la lista:

`rocas:grande` roca que se parte · `rocas:borde` nave que sale por arriba

## suelo-pintado

`suelo-pintado:<filas>`: cuadros pintados de morado (`m`) o amarillo (`a`).

1 en la lista:

`suelo-pintado:mmaaaa/mmmaaa/mmaaam/mmmmaa` suelo pintado de dos colores

## enraya

`enraya:xwo/xoy/zvo`: tres en raya con `x`, `o`, `0` (vacía) y `w y z v` (vacías con las letras A, B, C y D).

1 en la lista:

`enraya:xwo/xoy/zvo` tres en raya empezado

## solitario

`solitario:7r:8n,6r,6n,7n`: una carta sobre la mesa y cuatro con letras; `r` roja, `n` negra.

1 en la lista:

`solitario:7r:8n,6r,6n,7n` un siete rojo y cuatro cartas
