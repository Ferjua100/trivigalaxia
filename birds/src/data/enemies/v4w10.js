// Enemigos del MUNDO 10 «El Reino de los Dragones» (4.0). Dueño: agente `world10`.
// Formato de data/enemies/world8.js: tipo: { name, hp, texture: 'enemy_<tipo>', radius, density, points, vulnerability,
//   behavior: 'id' | {id, ...cfg} | [...], ignoreGravity?, noRotate?, spawnAnim?, description, weakness, category, worlds }
// Convención 4.0: el id del tipo es la clave de arte sin 'enemy_' (enemy_dragonling → 'dragonling'). El arte mira a la IZQUIERDA.
// Comportamientos: entities/behaviors/v4w10.js · sonidos: audio/v4w10.js · respaldos procedurales: core/procedural/v4w10.js.
// Cualquier tipo admite variante en el nivel: { type: 'dragonling', x, y, variant: 'elite' | 'legendary' | 'ascended' }.
//
// Cada uno se vence de una forma distinta (8-9 años: todo se avisa y nada castiga):
//   dragonling   aún no sabe echar fuego: cada dos turnos TOSE una nube de humo delante de él, que frena al primer
//                pájaro que la cruza (y se deshace). Se le gana pasando por encima o despejando el humo con un pájaro.
//   armordragon  armadura de dos placas: a cada golpe le quita 30 de daño (los flojos rebotan). Un golpe fuerte arranca
//                una placa; una explosión o el CALOR (bocas de fuego, rocas volcánicas, salamandras) se las quitan todas.
//   fireknight   PARA con su espada el primer pájaro de cada turno (rebota sin daño). Después se queda desequilibrado
//                hasta el final del turno siguiente (recibe ×1,5). Los bloques y las explosiones no los puede parar.
//   flydragon    vuela en círculos sin parar (su órbita se ve punteada). Acertar la pregunta A LA PRIMERA lo marea: se
//                queda quieto ese turno. Con un fallo (la pregunta se repite) sigue volando: no castiga, solo no ayuda.
//   salamander   mecha en la cola: con un golpe flojo o con calor se enciende, CORRE hacia su compañero más cercano y
//                explota a su lado (daña a sus amigos y a los bloques). De un golpe fuerte explota donde está.
//   lavaguard    un turno es LAVA (brilla: los golpes le hacen un 30 %) y al siguiente ROCA fría (×1,3). El pájaro de
//                hielo lo enfría dos turnos; el fuego lo recalienta. Al caer revienta y calienta lo de alrededor.

const base = { density: 0.002, vulnerability: 1, family: 'dragones', worlds: [10] };

export default {
  dragonling: {
    ...base,
    name: 'Dragón Joven',
    category: 'dragones',
    hp: 34,
    texture: 'enemy_dragonling',
    radius: 31,
    spriteScale: 1.3,
    points: 7000,
    behavior: 'w10Dragonling',
    description: 'Un dragoncito travieso que aún no sabe echar fuego de verdad: cuando lo intenta, solo le sale una nube de humo.',
    weakness: 'Su humo frena al primer pájaro que lo cruza: pasa por encima o despéjalo antes con otro pájaro.',
    abilities: ['Nube de humo', 'Tos de dragón'],
  },
  armordragon: {
    ...base,
    name: 'Dragón Blindado',
    category: 'dragones',
    hp: 48,
    texture: 'enemy_armordragon',
    radius: 36,
    spriteScale: 1.3,
    density: 0.0042,
    points: 10000,
    noRotate: true,
    behavior: 'w10Armor',
    description: 'Un dragón con armadura de caballero de la cabeza a la cola. Los golpes flojos le hacen cosquillas.',
    weakness: 'Golpes muy fuertes, cosas pesadas encima o una explosión. El fuego le pone la armadura al rojo y se le cae.',
    abilities: ['Armadura de placas', 'Aguanta los golpes flojos'],
  },
  fireknight: {
    ...base,
    name: 'Caballero de Fuego',
    category: 'dragones',
    hp: 38,
    texture: 'enemy_fireknight',
    radius: 32,
    density: 0.0036,
    points: 9000,
    noRotate: true,
    spriteScale: 1.12,
    behavior: 'w10Knight',
    description: 'El guardia del castillo de los dragones: armadura al rojo vivo y un penacho de llamas. Para con su espada el primer golpe.',
    weakness: 'Después de parar un golpe se tambalea todo el turno siguiente: remátalo entonces. No puede parar lo que le cae encima.',
    abilities: ['Parada con la espada', 'Penacho de llamas'],
  },
  flydragon: {
    ...base,
    name: 'Dragón Volador',
    category: 'dragones',
    hp: 24,
    texture: 'enemy_flydragon',
    radius: 30,
    spriteScale: 1.55,
    density: 0.0016,
    points: 8500,
    noRotate: true,
    ignoreGravity: true,
    defeatAnim: 'spin',
    behavior: 'w10Fly',
    description: 'Un dragón azul que vigila el cielo dando vueltas y más vueltas. Nunca se está quieto… salvo cuando se marea.',
    weakness: 'Acierta la pregunta a la primera y se quedará quieto, mareado, todo ese turno.',
    abilities: ['Vuela en círculos', 'Se marea si aciertas a la primera'],
  },
  salamander: {
    ...base,
    name: 'Salamandra Explosiva',
    category: 'dragones',
    hp: 26,
    texture: 'enemy_salamander',
    radius: 30,
    spriteScale: 1.3,
    density: 0.0024,
    points: 8000,
    noRotate: true,
    defeatAnim: 'pop',
    behavior: 'w10Salamander',
    description: 'Una salamandra de lava con una mecha en la cola. Cuando se asusta, corre a abrazar a su amigo más cercano… y explota.',
    weakness: 'Dale un golpe flojo y deja que corra hacia sus compañeros: la explosión te hace el trabajo.',
    abilities: ['Mecha en la cola', 'Corre y explota'],
  },
  lavaguard: {
    ...base,
    name: 'Guardián de Lava',
    category: 'dragones',
    hp: 58,
    texture: 'enemy_lavaguard',
    radius: 38,
    spriteScale: 1.15,
    density: 0.0046,
    points: 11000,
    noRotate: true,
    behavior: 'w10LavaGuard',
    description: 'Un gigante de roca volcánica con lava por dentro. Un turno brilla y es blando como la lava; al siguiente se enfría y es roca.',
    weakness: 'Golpéalo cuando NO brilla (roca fría). El pájaro de hielo lo enfría dos turnos seguidos.',
    abilities: ['Lava blanda', 'Roca fría', 'Revienta al caer'],
  },
};
