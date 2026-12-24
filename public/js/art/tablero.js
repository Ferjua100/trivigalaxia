// TriviGalaxia · Arte — «El Gran Viaje»: el tablero del modo de mesa. FACHADA: la API de siempre, en un solo import.
//
// El modo tiene VARIOS MAPAS (docs/TABLERO-MAPAS.md). Un mapa es DATOS (casillas, enlaces, atajos, puertas: funciones
// puras) más ASPECTO (cómo se pinta); fichas, dado, emblemas, pasaporte, pistas, cámara y ceremonias son comunes.
// Todo es SVG dibujado por código con las piezas reales del juego (planetEl, avatarEl, lumiEl…).
// Demo jugable sin servidor: public/dev/tablero.html (su «pegamento» está en public/dev/tablero.js); los mapas, uno al
// lado de otro, en public/dev/tablero-mapas.html. Cómo se usa, por qué es así y qué queda para el motor: docs/TABLERO.md §4.
//
//   Dónde vive cada cosa (public/js/art/tablero/)
//     reglas.js          DATOS y reglas comunes, puras y sin imports (están en shared/tablero/, con los datos de los mapas)
//     base.js            caja de herramientas de dibujo        piezas.js     fichas, dado, emblemas, Gran Estrella, mobiliario
//     nucleo.js          boardEl(): los tres lienzos, las pistas y los movimientos     camara.js     cámara del móvil
//     momentos.js        pasaporte, ceremonias, carteles y capas modales
//     mapas/datos.js     los DATOS de todos los mapas, puros: lo que cargará el servidor     mapas/index.js     su aspecto, con carga perezosa
//     eleccion.js        elegir mapa: sorteo, votación o a dedo (módulo aparte: no sale por esta fachada)
//     mapas/<id>-datos.js · mapas/<id>.js     cada mapa: sus datos (puros) y su aspecto: estelar (el principal), solar y juguete
//
//   MAPAS
//     MAPS · DEFAULT_MAP                      la lista ordenada: [{ id, name, blurb, article }] · 'estelar'
//     loadMap(id)                             carga un mapa (módulo y estilos); hay que esperarla antes de usarlo (el estelar ya está)
//     mapInfo(id) · isMap(id) · mapThumbEl(id) ficha de un mapa · ¿existe? · su miniatura para la pantalla de elegir mapa
//     dataOf(ref) · mapWords(ref)             los datos puros de un mapa (con su `legend`, si la trae) · sus palabras («Pasarela» o «Rampa»)
//
//   GEOMETRÍA (funciones puras, sin DOM: el mapa como DATOS; están en shared/tablero/, y manda el servidor)
//     boardLayout({ mapa, vertical, planets }) casillas, enlaces, puertas y salida del mapa, en apaisado o de pie
//     tripPacks(packs)                        los planetas de UNA partida: colores asegurados y una silueta de sello distinta cada uno
//     boardSpec(layout, packs)                reparte estaciones, planetas y casillas especiales y coloca los rótulos (3, 4 o 6 planetas)
//     reachable(spec, from, steps, opts)      casillas a las que se llega con el dado → [{ id, path }]; con { emblems, stops: true }, también las paradas en estaciones que faltan
//     turnStart(spec, id, player)             cómo empieza un turno: tirar, volver a intentar la estación fallada o la pregunta final
//     landing(spec, id, player)               qué pasa al caer en una casilla: de qué se pregunta, emblema, tirar otra vez, salto, final
//     heading(spec, from, path)               hacia qué estación lleva un camino · twinHints(spec, from, options): cómo distinguir dos destinos iguales
//     checkSpec(spec)                         qué incumple un mapa · optionStats(spec): cuántos destinos da una tirada (tope, MAX_OPTIONS) · sampleSpots(spec)
//     cellName(cell) · shortName(pack) · tagName(player)      nombres para botones, lectores de pantalla y etiquetas
//
//   PIEZAS (comunes a cualquier mapa)
//     boardEl(spec)                           el tablero: tres lienzos apilados (fijo, vivo y juego) con sus movimientos
//     tokenNodes(K, player) · tokenEl()       la ficha: el avatar del jugador en la cúpula de su platillo, con su color y su forma
//     avatarUse(avatar)                       el avatar, quieto y dibujado una sola vez para toda la pantalla (ficha, pasaporte, tarjeta)
//     diceNodes(K) · diceEl()                 el dado de tres caras con la medalla dorada del número
//     emblemEl(pack) · passportEl(player)     el emblema de cada planeta y la libreta donde se sellan
//     cellIconEl(kind, { mapa }) · greatStarEl()   iconos de casilla (con el aspecto del mapa) para leyendas y botones; la Gran Estrella suelta
//     shapeEl(player) · PLAYER_STYLES         la chapa con la forma de cada jugador (nunca solo el color)
//
//   MOVIMIENTOS (métodos de boardEl; los que tardan devuelven una promesa que se cumple al acabar)
//     board.setTokens(players) · setTurn(i) · setLit(from, options, onPick) · setHot(id) · clearLit() · setGates(open) · setLiveStation(id) · setOwned(ids)
//     board.roll(n)         tirada del dado y número gigante      board.move(i, path)    casilla a casilla
//     board.warp(i)         el remolino se traga la ficha        board.comet(i)         cometa (tira otra vez)
//     El tablero NO escribe player.cell: quien manda la fija al acabar cada movimiento (y board.place() coloca las fichas donde digan los jugadores).
//     board.starArrive(i)   llegada a la Gran Estrella           board.burst(id) · pause(on) · pointOf(id) · destroy()
//
//   MOMENTOS (capas HTML sobre la pantalla; las que piden algo son modales de verdad: ver modalLayer)
//     questionIntro(host, …)    paso a la pregunta (el planeta crece desde su casilla)
//     emblemCeremony(host, …)   ganar un emblema, que vuela a su hueco del pasaporte
//     planetChooser(host, …)    casilla de Lumi: elegir planeta        boardBanner(host, …)   cartel breve («¡Tiras otra vez!»)
//     victoryCeremony(host, …)  ganar la partida                       modalLayer(host, capa) deja inerte lo de debajo y lleva el foco
//     boardCamera(stage, board) cámara para móvil: zum según la pantalla, sigue a la ficha, encuadra los destinos, arrastre y pellizco
//     releaseSheet()            al salir del modo: quita la hoja de símbolos compartida
//
// Estilos y animaciones: public/css/tablero.css (clases tb-*; cada mapa puede traer su hoja, public/css/tablero-<id>.css).
// Solo transform y opacity; sin filtros.
// Rendimiento: el lienzo fijo no se anima NUNCA (se pinta una vez; lo que pasa sobre una casilla se dibuja en el lienzo de
// juego), los planetas, Lumi, los emblemas y los avatares se guardan UNA vez en una hoja de símbolos y se pintan con <use>, y solo se
// anima el planeta de la estación en juego. En reposo: unas 30 animaciones y unas 60 capas.
// Limpieza: board.destroy(), camera.destroy() y releaseSheet() no dejan oyentes, temporizadores ni nodos detrás.
// Respeta «menos movimiento» (.reduce-motion / prefers-reduced-motion), alto contraste (.high-contrast) y «texto grande».
export { MAPS, DEFAULT_MAP, isMap, mapInfo, loadMap, mapThumbEl, dataOf, mapWords, boardLayout, boardSpec, reachable } from './tablero/mapas/index.js';
export { tripPacks, turnStart, landing, luckyNumbers, hasAllEmblems, heading, twinHints, sampleSpots, checkSpec, optionStats, MAX_OPTIONS, MAX_EXACT, cellName, shortName, tagName, CELL_KINDS, WORM_COLORS, WORM_NAMES, SEAL_NAMES, PLAYER_STYLES } from './tablero/reglas.js';
export { boardEl, hintNodes, cellIconEl } from './tablero/nucleo.js';
export { avatarUse, tokenNodes, tokenEl, diceNodes, diceEl, emblemNodes, emblemEl, shapeMark, shapeEl, greatStarEl, releaseSheet } from './tablero/piezas.js';
export { passportEl, flyStar, modalLayer, emblemCeremony, victoryCeremony, questionIntro, planetChooser, boardBanner } from './tablero/momentos.js';
export { boardCamera } from './tablero/camara.js';
// Constantes del MAPA ESTELAR, que se exportaban antes de que hubiera varios mapas. El código nuevo no las usa: lee del
// spec la salida (spec.start), la Gran Estrella (spec.star) y las puertas (spec.gates), que valen para cualquier mapa.
export { CELL_R, PAD_R, ARM_R, LOOP_N, ARM_N, STAR_ID, START_ID, GATE_TOP, GATE_BOTTOM } from './tablero/mapas/estelar.js';
