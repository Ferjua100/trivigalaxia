// Enemigos del MUNDO 11 «La Dimensión del Caos» (4.0). Dueño: agente `world11`.
// Formato de data/enemies/world8.js: tipo: { name, hp, texture: 'enemy_<tipo>', radius, density, points, vulnerability,
//   behavior: 'id' | {id, ...cfg} | [...], ignoreGravity?, noRotate?, spawnAnim?, description, weakness, category, worlds }
// Convención 4.0: el id del tipo es la clave de arte sin 'enemy_' (enemy_dimdup → 'dimdup'). El arte mira a la IZQUIERDA.
// Comportamientos: entities/behaviors/v4w11.js · sonidos: audio/v4w11.js · respaldos procedurales: core/procedural/v4w11.js.
// Cualquier tipo admite variante en el nivel: { type: 'dimdup', x, y, variant: 'elite' | 'legendary' | 'ascended' }.
//
// Cada uno se vence de una forma distinta (8-9 años: todo se avisa y nada castiga):
//   dimdup        se DUPLICA: el primer golpe que aguanta (o el tercer turno, avisando) lo parte en dos, cada uno con la
//                 vida que le quedaba. Un golpe fuerte lo vence antes de que se duplique.
//   shiftspecter  flota y tiene DOS FORMAS: en forma de FUEGO casi no le duelen los golpes (25 %), pero cada golpe lo
//                 cambia a HIELO, y entonces le duelen más (×1,3). Dos golpes seguidos, una racha de 2 aciertos, el
//                 pájaro de hielo o una explosión.
//   portalguard   sujeta un PORTAL delante: el primer pájaro de cada turno que le llega de frente entra por su portal y
//                 sale por el portal de salida que se ve en el nivel (la línea de puntos lo enseña). Por arriba, con un
//                 segundo pájaro o con bloques se le da sin problema.
//   gravgremlin   vive PEGADO AL TECHO (su gravedad va al revés). Sin techo se cae hacia arriba, al cielo, y queda
//                 vencido. Cada dos turnos cambia de gravedad (una flecha avisa) y baja al suelo o vuelve al techo.
//   clone         CLON PERFECTO: aparece con reflejos idénticos; solo uno es el de verdad. Los reflejos parpadean y se
//                 deshacen de un toque. Acertar la pregunta a la primera pone una estrella sobre el auténtico. Cada dos
//                 turnos el clon cambia de sitio con un reflejo.
//   dimdestroyer  ROMPE LA LÍNEA DE PUNTERÍA: mientras esté en pie solo se ve la primera mitad de los puntos. Acertar a
//                 la primera devuelve la línea entera ese turno. Al caer, implosiona y se lleva los bloques de alrededor.

const base = { density: 0.002, vulnerability: 1, family: 'caos', category: 'caos', worlds: [11] };

export default {
  dimdup: {
    ...base,
    name: 'Duplicador Dimensional',
    hp: 30,
    texture: 'enemy_dimdup',
    radius: 30,
    spriteScale: 1.25,
    points: 7500,
    behavior: 'w11Dup',
    description: 'Mitad rosa y mitad azul, con tres ojos y siempre a punto de partirse en dos. Y cuando se parte… ¡hay dos!',
    weakness: 'Un golpe fuerte y directo lo vence antes de que se duplique. Si ya son dos, cada uno tiene solo la vida que le quedaba.',
    abilities: ['Se duplica al primer golpe', 'Se duplica solo al tercer turno'],
  },
  shiftspecter: {
    ...base,
    name: 'Espectro Cambiante',
    hp: 36,
    texture: 'enemy_shiftspecter',
    radius: 30,
    spriteScale: 1.3,
    points: 9000,
    ignoreGravity: true,
    noRotate: true,
    behavior: 'w11Specter',
    description: 'Un fantasma con un lado de fuego y otro de hielo. Flota sin moverse del sitio y cambia de forma con cada golpe.',
    weakness: 'En forma de fuego casi no le duele nada, pero el golpe lo cambia a hielo: dale otra vez. Las rachas de aciertos y el pájaro de hielo también lo enfrían.',
    abilities: ['Forma de fuego: aguanta los golpes', 'Forma de hielo: frágil', 'Flota'],
  },
  portalguard: {
    ...base,
    name: 'Guardián de Portales',
    hp: 44,
    texture: 'enemy_portalguard',
    radius: 34,
    spriteScale: 1.3,
    density: 0.003,
    points: 10000,
    noRotate: true,
    behavior: 'w11PortalGuard',
    description: 'Lleva un portal como si fuera un escudo. Lo que entra por delante… sale por otro sitio.',
    weakness: 'Su portal solo se traga al primer pájaro de cada turno que llega de frente. Dale por arriba, con un segundo pájaro o aprovecha el portal de salida.',
    abilities: ['Portal-escudo', 'Envía al pájaro al portal de salida'],
  },
  gravgremlin: {
    ...base,
    name: 'Gremlin de Gravedad',
    hp: 30,
    texture: 'enemy_gravgremlin',
    radius: 30,
    spriteScale: 1.25,
    points: 8500,
    ignoreGravity: true,
    noRotate: true,
    behavior: 'w11Grav',
    description: 'Para él, arriba es abajo. Vive pegado al techo y de vez en cuando cambia de gravedad para despistar.',
    weakness: 'Quítale el techo y se caerá hacia arriba, al cielo. Cuando baja al suelo es un gremlin como otro cualquiera.',
    abilities: ['Gravedad del revés', 'Cambia de gravedad cada dos turnos'],
  },
  clone: {
    ...base,
    name: 'Clon Perfecto',
    hp: 40,
    texture: 'enemy_clone',
    radius: 31,
    spriteScale: 1.25,
    density: 0.003,
    points: 11000,
    noRotate: true,
    behavior: 'w11Clone',
    description: 'Un gremlin de cromo que se rodea de reflejos idénticos. ¿Cuál es el de verdad?',
    weakness: 'Los reflejos parpadean y se deshacen de un toque. Si aciertas la pregunta a la primera, una estrella señala al auténtico.',
    abilities: ['Reflejos idénticos', 'Cambia de sitio con un reflejo'],
  },
  dimdestroyer: {
    ...base,
    name: 'Destructor de Dimensiones',
    hp: 64,
    texture: 'enemy_dimdestroyer',
    radius: 38,
    spriteScale: 1.25,
    density: 0.004,
    points: 13000,
    noRotate: true,
    behavior: 'w11Destroyer',
    description: 'Una coraza negra y agrietada con un núcleo de caos dentro. Donde él está, hasta la línea de puntería se rompe.',
    weakness: 'Acierta la pregunta a la primera y verás la línea de puntería entera. Al caer implosiona y se lleva los bloques de alrededor.',
    abilities: ['Rompe la línea de puntería', 'Implosión al ser derrotado'],
  },
};
