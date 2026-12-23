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
//             dev    true → solo existe en desarrollo (tools/dev-static.mjs o jugador simulado); en el servidor real es un 404
//
// Para añadir una ruta nueva desde otro módulo:  router.register('/mi-ruta/:id', () => import('/js/views/mi.js'), { ... })

/** Época de las vistas que esta pestaña sabe abrir. Se deja a la vista de `core/stale.js`, que la compara con la suya cuando
 *  se descarga una vista: si la pestaña se quedó abierta con una versión anterior, se recarga. El mismo número en los tres
 *  sitios: aquí, en stale.js y en el `?e=` con que lo importan las vistas. */
export const CLIENT_EPOCH = 2;
globalThis.__tgEpoch = CLIENT_EPOCH;

export const ROUTES = [
  // --- sin sesión ---
  ['/',                 'portada',          { auth: 'guest', title: 'Bienvenida', music: 'menu' }],
  ['/registro',         'registro',         { auth: 'guest', title: 'Crear jugador' }],
  ['/entrar',           'entrar',           { auth: 'guest', title: 'Entrar' }],
  ['/recuperar',        'recuperar',        { auth: 'guest', title: 'Recuperar contraseña' }],
  ['/unirse',           'unirse',           { auth: 'any', known: true, title: 'Unirse a una sala' }],
  ['/unirse/:code',     'unirse',           { auth: 'any', known: true, title: 'Unirse a una sala' }],
  // --- centro del juego (con barra superior y navegación) ---
  ['/inicio',           'inicio',           { title: 'Inicio', chrome: 'hub', nav: 'inicio' }],
  ['/jugar',            'modos',            { title: 'Jugar', chrome: 'hub', nav: 'jugar' }],
  ['/jugar/:mode',      'preparar',         { title: 'Preparar partida', chrome: 'hub', nav: 'jugar' }],
  ['/aventura',         'aventura',         { title: 'Campaña', chrome: 'hub', nav: 'aventura' }],
  ['/planeta/:id',      'planeta',          { title: 'Planeta', chrome: 'hub', nav: 'aventura', transition: 'hyperspace' }],
  ['/online',           'online',           { title: 'Online', chrome: 'hub', nav: 'online' }],
  ['/tienda',           'tienda',           { title: 'Tienda', chrome: 'hub', nav: 'tienda' }],
  ['/coleccion',        'coleccion',        { title: 'Colección', chrome: 'hub', nav: 'perfil' }],
  ['/cofres',           'cofres',           { title: 'Cofres', chrome: 'hub', nav: 'tienda' }],
  ['/ruleta',           'ruleta',           { title: 'Ruleta', chrome: 'hub', nav: 'inicio' }],
  ['/recompensa-diaria','recompensa-diaria',{ title: 'Recompensa diaria', chrome: 'hub', nav: 'inicio' }],
  ['/misiones',         'misiones',         { title: 'Misiones', chrome: 'hub', nav: 'inicio' }],
  ['/logros',           'logros',           { title: 'Logros', chrome: 'hub', nav: 'perfil' }],
  ['/niveles',          'niveles',          { title: 'Camino de niveles', chrome: 'hub', nav: 'perfil' }],   // docs/NIVELES.md: ?nivel=15 abre ese premio; ?volver=/tienda
  ['/clasificaciones',  'clasificaciones',  { title: 'Clasificaciones', chrome: 'hub', nav: 'online' }],
  ['/amigos',           'amigos',           { title: 'Amigos', chrome: 'hub', nav: 'online' }],
  ['/perfil',           'perfil',           { title: 'Perfil', chrome: 'hub', nav: 'perfil' }],
  ['/perfil/:username', 'perfil',           { title: 'Perfil', chrome: 'hub', nav: 'perfil' }],
  ['/estadisticas',     'estadisticas',     { title: 'Estadísticas', chrome: 'hub', nav: 'perfil' }],
  ['/paquetes',         'paquetes',         { title: 'Mis paquetes', chrome: 'hub', nav: 'jugar' }],
  ['/paquetes/:id',     'paquete-editor',   { title: 'Editar paquete' }],
  // Mis clases (docs/CLASES.md): grupos del profe, deberes y seguimiento; «unirse» va antes que «:id»
  ['/panel',            'panel-profe',      { title: 'Panel del profe', chrome: 'hub', nav: 'inicio' }],
  ['/mis-clases',              'mis-clases', { title: 'Mis clases', chrome: 'hub', nav: 'inicio' }],
  ['/mis-clases/unirse',       'mis-clases', { title: 'Unirme a una clase' }],
  ['/mis-clases/unirse/:code', 'mis-clases', { title: 'Unirme a una clase' }],
  ['/mis-clases/:id',          'mis-clases', { title: 'Clase', chrome: 'hub', nav: 'inicio' }],
  ['/mis-clases/:id/deberes/nuevo', 'mis-clases', { title: 'Nuevos deberes', chrome: 'hub', nav: 'inicio' }],
  ['/mis-clases/:id/deberes/:hid',  'mis-clases', { title: 'Deberes', chrome: 'hub', nav: 'inicio' }],
  ['/repaso',           'repaso',           { title: 'Repaso', chrome: 'hub', nav: 'jugar' }],
  ['/reto-diario',      'reto-diario',      { title: 'Reto diario', chrome: 'hub', nav: 'jugar' }],
  // --- pantalla completa (partidas y asistentes) ---
  ['/partida',          'partida',          { title: 'Partida', music: false, transition: 'hyperspace' }],
  ['/resultados',       'resultados',       { title: 'Resultados', music: false }],
  ['/online/cola',      'cola',             { title: 'Buscando rival', music: 'juego' }],
  ['/sala/:code',       'sala',             { auth: 'any', known: true, title: 'Sala', music: false }],
  ['/clase',            'clase',            { title: 'Modo clase' }],
  ['/clase/:code',      'clase',            { auth: 'any', known: true, title: 'Modo clase', music: false }],
  ['/tutorial',         'tutorial',         { title: 'Tutorial' }],
  ['/codigo-secreto',   'registro-codigo',  { title: 'Tu código secreto' }],   // código de recuperación recién creado (tras registro / recuperar)
  ['/adultos',          'adultos',          { title: 'Zona de adultos' }],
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
    router.register(pattern, () => import(`/js/views/${file}.js`), { name: file, module: `/js/views/${file}.js`, auth: 'user', chrome: 'none', music: 'menu', ...opts });
  }
  return router;
}
