// TriviGalaxia — TABLA DE RUTAS de toda la aplicación.
//
// Cada ruta apunta a un módulo de vista en /js/views/<archivo>.js (carga perezosa). Mientras el módulo no
// exista (o no exporte una función por defecto) el router muestra una pantalla «en construcción», así la
// app arranca siempre. Para construir una pantalla basta con crear su archivo: NO hace falta tocar esto.
//
//   [patrón, archivo, opciones]
//   opciones: auth   'user' (requiere sesión; def.) | 'guest' (solo sin sesión) | 'any'
//             known  true → con 'any': la pantalla cambia según haya sesión o no, así que hay que saberlo antes de abrirla (si el
//                    servidor no contesta, «Sin conexión» hasta que vuelva)
//             title  título del documento
//             chrome 'hub' (barra superior + navegación principal) | 'none' (pantalla completa; def.)
//             nav    id del elemento de navegación que se marca como activo
//             music  'menu' (def.) | 'juego' | 'jefe' | false (no tocar la música: la vista decide)
//             transition  'pop' (def.) | 'fade' | 'slide' | 'hyperspace' | 'none'
//             game   de qué juego es ('trivia' | 'crosswords' | 'classics' | 'torres' | 'birds', core/games.js): manda en el menú. Sin él, la pantalla es de todos
//                    (tienda, perfil, logros, amigos…) y se queda el menú del juego en el que se estaba
//             dev    true → solo existe en desarrollo (tools/dev-static.mjs o jugador simulado); en el servidor real es un 404
//
// Para añadir una ruta nueva desde otro módulo:  router.register('/mi-ruta/:id', () => import('/js/views/mi.js'), { ... })

import { VIEWS_VERSION } from '../../../shared/version.js'; // así vale también en los tests de Node
import { ROYALE, ROYALE_NAME } from '../../../shared/royale/contrato.js';
import { BIRDS, BIRDS_NAME } from '../../../shared/birds/contrato.js';

export const ROUTES = [
  // --- sin sesión ---
  ['/',                 'portada',          { auth: 'guest', title: 'Bienvenida', music: 'menu' }],
  ['/registro',         'registro',         { auth: 'guest', title: 'Crear jugador' }],
  ['/entrar',           'entrar',           { auth: 'guest', title: 'Entrar' }],
  ['/recuperar',        'recuperar',        { auth: 'guest', title: 'Recuperar contraseña' }],
  ['/unirse',           'unirse',           { auth: 'any', known: true, title: 'Unirse a una sala' }],
  ['/unirse/:code',     'unirse',           { auth: 'any', known: true, title: 'Unirse a una sala' }],
  // --- centro del juego (con barra superior y navegación) ---
  ['/inicio',           'inicio',           { title: 'Inicio', chrome: 'hub', nav: 'inicio', game: 'trivia' }],
  ['/jugar',            'modos',            { title: 'Jugar', chrome: 'hub', nav: 'jugar', game: 'trivia' }],
  ['/jugar/:mode',      'preparar',         { title: 'Preparar partida', chrome: 'hub', nav: 'jugar', game: 'trivia' }],
  ['/aventura',         'aventura',         { title: 'Campaña', chrome: 'hub', nav: 'aventura', game: 'trivia' }],
  ['/planeta/:id',      'planeta',          { title: 'Planeta', chrome: 'hub', nav: 'aventura', transition: 'hyperspace', game: 'trivia' }],
  ['/online',           'online',           { title: 'Online', chrome: 'hub', nav: 'online', game: 'trivia' }],
  ['/tienda',           'tienda',           { title: 'Tienda', chrome: 'hub', nav: 'tienda' }],
  ['/coleccion',        'coleccion',        { title: 'Colección', chrome: 'hub', nav: 'perfil' }],
  ['/cofres',           'cofres',           { title: 'Cofres', chrome: 'hub', nav: 'tienda' }],
  ['/ruleta',           'ruleta',           { title: 'Ruleta', chrome: 'hub', nav: 'inicio' }],
  ['/recompensa-diaria','recompensa-diaria',{ title: 'Recompensa diaria', chrome: 'hub', nav: 'inicio' }],
  ['/misiones',         'misiones',         { title: 'Misiones', chrome: 'hub', nav: 'inicio' }],
  ['/logros',           'logros',           { title: 'Logros', chrome: 'hub', nav: 'perfil' }],
  ['/niveles',          'niveles',          { title: 'Camino de niveles', chrome: 'hub', nav: 'perfil' }],   // docs/NIVELES.md: ?nivel=15 abre ese premio; ?volver=/tienda
  ['/clasificaciones',  'clasificaciones',  { title: 'Clasificaciones', chrome: 'hub', nav: 'online', game: 'trivia' }],
  ['/amigos',           'amigos',           { title: 'Amigos', chrome: 'hub', nav: 'online' }],
  ['/perfil',           'perfil',           { title: 'Perfil', chrome: 'hub', nav: 'perfil' }],
  ['/perfil/:username', 'perfil',           { title: 'Perfil', chrome: 'hub', nav: 'perfil' }],
  ['/guias',            'guias',            { title: 'Guías', chrome: 'hub', nav: 'perfil' }],      // docs/GUIAS.md; no va bajo /perfil/, donde sería el apodo de alguien
  ['/estadisticas',     'estadisticas',     { title: 'Estadísticas', chrome: 'hub', nav: 'perfil' }],
  ['/paquetes',         'paquetes',         { title: 'Mis paquetes', chrome: 'hub', nav: 'jugar', game: 'trivia' }],
  ['/paquetes/:id',     'paquete-editor',   { title: 'Editar paquete', game: 'trivia' }],
  // Mis clases (docs/CLASES.md): grupos del profe, deberes y seguimiento; «unirse» va antes que «:id»
  ['/panel',            'panel-profe',      { title: 'Panel del profe', chrome: 'hub', nav: 'inicio' }],
  ['/panel/preguntas',  'avisos-profe',     { title: 'Preguntas avisadas', chrome: 'hub', nav: 'inicio' }],   // docs/AVISOS.md §8
  ['/mis-clases',              'mis-clases', { title: 'Mis clases', chrome: 'hub', nav: 'inicio', game: 'trivia' }],
  ['/mis-clases/unirse',       'mis-clases', { title: 'Unirme a una clase', game: 'trivia' }],
  ['/mis-clases/unirse/:code', 'mis-clases', { title: 'Unirme a una clase', game: 'trivia' }],
  ['/mis-clases/:id',          'mis-clases', { title: 'Clase', chrome: 'hub', nav: 'inicio', game: 'trivia' }],
  ['/mis-clases/:id/deberes/nuevo', 'mis-clases', { title: 'Nuevos deberes', chrome: 'hub', nav: 'inicio', game: 'trivia' }],
  ['/mis-clases/:id/crucigrama',    'mis-clases', { title: 'Crucigrama', chrome: 'hub', nav: 'inicio', game: 'trivia' }],      // con tus palabras, para la pizarra (docs/DEBERES.md §13.7)
  // trivia, como todo «Mis clases»: con los Clásicos apagados, el profe tiene que poder mirar los avisos (docs/DIBUJA.md §12)
  ['/mis-clases/:id/dibuja',        'mis-clases', { title: 'Dibuja y adivina', chrome: 'hub', nav: 'inicio', game: 'trivia' }],
  ['/mis-clases/:id/deberes/:hid',  'mis-clases', { title: 'Deberes', chrome: 'hub', nav: 'inicio', game: 'trivia' }],
  // los deberes nuevos (docs/DEBERES.md §14 y §15): resultados y ficha para el profe; la agenda y el camino, de quien los hace (sirven a los tres juegos)
  ['/mis-clases/:id/deberes/n/:aid', 'mis-clases', { title: 'Deberes', chrome: 'hub', nav: 'inicio', game: 'trivia' }],
  ['/mis-clases/:id/alumno/:uid',    'mis-clases', { title: 'Ficha', chrome: 'hub', nav: 'inicio', game: 'trivia' }],
  // mi clan, el de la clase (docs/CLAN.md §18): no es un juego, así que se queda el menú de donde se viene. Los clanes de Operation Royale van dentro de ese juego
  ['/clan',             'clan',             { title: 'Mi clan', chrome: 'hub' }],
  ['/clan/chat',        'clan',             { title: 'Chat del clan' }],
  ['/clan/misiones',    'clan',             { title: 'Misiones del clan', chrome: 'hub' }],
  ['/clan/gente',       'clan',             { title: 'La gente del clan', chrome: 'hub' }],
  ['/clan/voto',        'clan',             { title: 'Elegir escudo y nombre' }],
  ['/deberes',          'deberes',          { title: 'Tus deberes', chrome: 'hub', nav: 'inicio' }],
  ['/deberes/:id',      'deberes',          { title: 'Tus deberes' }],
  ['/pizarra/deberes/:aid', 'pizarra-deberes', { title: 'Repasamos juntos', game: 'trivia' }],
  ['/pizarra/deberes/:aid/crucigrama', 'pizarra-crucigrama', { title: 'Lo hacemos juntos', music: false, game: 'trivia' }],
  ['/pizarra/crucigrama/:cid',         'pizarra-crucigrama', { title: 'Lo hacemos juntos', music: false, game: 'trivia' }],
  ['/repaso',           'repaso',           { title: 'Repaso', chrome: 'hub', nav: 'jugar', game: 'trivia' }],
  ['/reto-diario',      'reto-diario',      { title: 'Reto diario', chrome: 'hub', nav: 'jugar', game: 'trivia' }],
  // --- pantalla completa (partidas y asistentes) ---
  ['/partida',          'partida',          { title: 'Partida', music: false, transition: 'hyperspace', game: 'trivia' }],
  ['/resultados',       'resultados',       { title: 'Resultados', music: false, game: 'trivia' }],
  ['/online/cola',      'cola',             { title: 'Buscando rival', music: 'juego', game: 'trivia' }],
  ['/sala/:code',       'sala',             { auth: 'any', known: true, title: 'Sala', music: false, game: 'trivia' }],
  ['/online/viaje',       'viaje',          { title: 'El Gran Viaje', game: 'trivia' }],   // docs/TABLERO-ONLINE.md §10
  ['/online/viaje/:code', 'viaje-sala',     { title: 'El Gran Viaje', music: false, game: 'trivia' }],
  ['/clase',            'clase',            { title: 'Modo clase', game: 'trivia' }],
  ['/clase/:code',      'clase',            { auth: 'any', known: true, title: 'Modo clase', music: false, game: 'trivia' }],
  // modo torneo (docs/TORNEO.md §12): crear con amigos, la sala y la pizarra de clase. Se entra por #/unirse
  ['/torneo',             'torneo',      { title: 'Torneo', game: 'trivia' }],
  ['/torneo/:code',       'torneo-sala', { auth: 'any', known: true, title: 'Torneo', music: false, game: 'trivia' }],
  ['/clase/torneo/:code', 'torneo-pizarra', { title: 'Torneo de clase', music: false, game: 'trivia' }],
  ['/tutorial',         'tutorial',         { title: 'Tutorial', game: 'trivia' }],
  ['/codigo-secreto',   'registro-codigo',  { title: 'Tu código secreto' }],   // código de recuperación recién creado (tras registro / recuperar)
  ['/adultos',          'adultos',          { title: 'Zona de adultos' }],
  // --- elegir juego y crucigramas (docs/CRUCIGRAMAS.md §6.8) ---
  ['/juegos',                  'juegos',       { title: '¿A qué jugamos hoy?' }],
  ['/crucigramas',             'cruci-inicio', { title: 'Crucigramas', chrome: 'hub', nav: 'inicio', game: 'crosswords' }],
  ['/crucigramas/mapas',       'cruci-mapas',  { title: 'Mapas de crucigramas', chrome: 'hub', nav: 'mapas', game: 'crosswords' }],
  ['/crucigramas/mapas/:map',  'cruci-mapa',   { title: 'Mapa', chrome: 'hub', nav: 'mapas', game: 'crosswords' }],
  ['/crucigramas/diario',      'cruci-diario', { title: 'Crucigrama del día', chrome: 'hub', nav: 'diario', game: 'crosswords' }],
  ['/crucigramas/jugar/:play', 'cruci-partida', { title: 'Crucigrama', music: 'juego', game: 'crosswords' }],
  ['/crucigramas/envios',      'cruci-envios', { title: 'Crucigramas de amigos', chrome: 'hub', nav: 'online', game: 'crosswords' }],
  ['/crucigramas/mensaje',     'cruci-mensaje', { title: 'Mensaje secreto', chrome: 'hub', nav: 'online', game: 'crosswords' }],
  ['/crucigramas/online',      'cruci-online', { title: 'Crucigramas online', chrome: 'hub', nav: 'online', game: 'crosswords' }],
  ['/crucigramas/online/cola', 'cruci-cola',   { title: 'Buscando rival', music: 'juego', game: 'crosswords' }],
  ['/crucigramas/sala/:code',  'cruci-sala',   { title: 'Sala de crucigramas', music: false, game: 'crosswords' }],
  // --- Clásicos (docs/CLASICOS.md §2.2). `:juego` es el `slug` de CLASSIC_GAMES: «cartas» o «ajedrez» ---
  ['/clasicos',                 'clasicos',       { title: 'Clásicos', chrome: 'hub', nav: 'inicio', game: 'classics' }],
  ['/clasicos/mias',            'clasicos-mias',  { title: 'Mis partidas', chrome: 'hub', nav: 'mias', game: 'classics' }],
  ['/clasicos/mesa/:code',      'clasicos-sala',  { title: 'Sala de clásicos', music: false, game: 'classics' }],
  ['/clasicos/:juego/crear',    'clasicos-crear', { title: 'Crear partida', game: 'classics' }],
  ['/clasicos/:juego/rapida',   'clasicos-cola',  { title: 'Buscando gente', music: 'juego', game: 'classics' }],
  // las propias del ajedrez (docs/AJEDREZ.md §14). Cada archivo de aquí solo abre el suyo de views/ajedrez/
  ['/ajedrez',                  'ajedrez',          { title: 'Ajedrez', chrome: 'hub', nav: 'inicio', game: 'classics' }],
  ['/ajedrez/aprender',         'ajedrez-aprender', { title: 'Aprender ajedrez', game: 'classics' }],
  ['/ajedrez/leccion/:id',      'ajedrez-leccion',  { title: 'Lección de ajedrez', game: 'classics' }],
  ['/ajedrez/retos/:kind',      'ajedrez-retos',    { title: 'Retos de ajedrez', game: 'classics' }],
  ['/ajedrez/repasar/:id',      'ajedrez-repasar',  { title: 'Repasar la partida', game: 'classics' }],
  ['/ajedrez/diploma',          'ajedrez-diploma',  { title: 'Diploma de ajedrez', game: 'classics' }],
  // el torneo de ajedrez (docs/TORNEO-AJEDREZ.md §13): crear, la sala de quien juega, los mandos del docente y la pizarra. «nuevo» va antes que «:code»
  ['/ajedrez/torneo/nuevo',         'torneo-ajedrez-nuevo',   { title: 'Crear torneo de ajedrez', game: 'classics' }],
  ['/ajedrez/torneo/:code',         'torneo-ajedrez',         { title: 'Torneo de ajedrez', music: false, game: 'classics' }],
  ['/ajedrez/torneo/:code/mandos',  'torneo-ajedrez-mandos',  { title: 'Torneo de ajedrez: los mandos', music: false, game: 'classics' }],
  ['/ajedrez/torneo/:code/pizarra', 'torneo-ajedrez-pizarra', { title: 'Torneo de ajedrez: la pizarra', music: false, game: 'classics' }],
  // --- Operation Royale (docs/ROYALE.md): una sola pantalla; lo demás pasa dentro del juego. La segunda dirección es de la batalla del juego que había antes aquí ---
  ['/torres',                  'royale',         { nav: 'inicio', title: ROYALE_NAME, music: false, game: ROYALE }],
  ['/torres/batalla',          'royale',         { nav: 'inicio', title: ROYALE_NAME, music: false, game: ROYALE }],
  // --- Multiplica Birds (docs/BIRDS.md): una sola pantalla; lo demás pasa dentro del juego ---
  ['/birds',                   'birds',          { nav: 'inicio', title: BIRDS_NAME, music: false, game: BIRDS }],
  // --- para cualquiera ---
  ['/ajustes',          'ajustes',          { auth: 'any', title: 'Ajustes' }],
  ['/ayuda',            'ayuda',            { auth: 'any', title: 'Ayuda' }],
  ['/privacidad',       'privacidad',       { auth: 'any', title: 'Privacidad' }],
  ['/dev/kit',          'dev-kit',          { auth: 'any', dev: true, title: 'Kit de componentes', transition: 'fade' }],
  ['/dev/maqueta-inicio',  'dev-maqueta-inicio',  { auth: 'any', dev: true, title: 'Maqueta: inicio', chrome: 'hub', transition: 'fade' }],
  ['/dev/maqueta-partida', 'dev-maqueta-partida', { auth: 'any', dev: true, title: 'Maqueta: partida', music: 'juego', transition: 'fade' }],
];

/** Elementos de la navegación principal (`icon` es el nombre del icono en /js/art/icons.js). */
export const NAV_ITEMS = [
  { id: 'inicio',   label: 'Inicio',   href: '#/inicio',   icon: 'casa' },
  { id: 'aventura', label: 'Campaña',  href: '#/aventura', icon: 'aventura' },
  { id: 'jugar',    label: 'Jugar',    href: '#/jugar',    icon: 'jugar' },
  { id: 'online',   label: 'Online',   href: '#/online',   icon: 'online' },
  { id: 'tienda',   label: 'Tienda',   href: '#/tienda',   icon: 'tienda' },
  { id: 'perfil',   label: 'Perfil',   href: '#/perfil',   icon: 'perfil' },
];

/** Registra todas las rutas en el router. */
export function registerRoutes(router) {
  for (const [pattern, file, opts] of ROUTES) {
    // `module`: el router lo consulta si el import falla, para distinguir «la vista no existe» (404) de «sin conexión»
    router.register(pattern, () => import(`/js/views/${file}.js?v=${VIEWS_VERSION}`), { name: file, module: `/js/views/${file}.js?v=${VIEWS_VERSION}`, auth: 'user', chrome: 'none', music: 'menu', ...opts });
  }
  return router;
}
