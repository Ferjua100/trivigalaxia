// Enemigos del MUNDO 9 «El Abismo de los Titanes» (4.0). Dueño: agente `world9`.
// Formato de data/enemies/world8.js: tipo: { name, hp, texture: 'enemy_<tipo>', radius, density, points, vulnerability,
//   behavior: 'id' | {id, ...cfg} | [...], ignoreGravity?, noRotate?, spawnAnim?, description, weakness, category, worlds }
// Convención 4.0: el id del tipo es la clave de arte sin 'enemy_' (enemy_miner → 'miner'). El arte mira a la IZQUIERDA.
// Comportamientos: entities/behaviors/v4w9.js · sonidos: audio/v4w9.js · respaldos procedurales: core/procedural/v4w9.js.
// Cualquier tipo admite variante en el nivel: { type: 'miner', x, y, variant: 'elite' | 'legendary' | 'ascended' }.
//
// Cada uno se vence de una forma distinta (8-9 años: todo se avisa y nada castiga):
//   miner       coraza de hierro por delante (los pájaros de frente le hacen menos de la mitad) y, entre disparos,
//               REPARA con su pico los bloques agrietados que tenga cerca. Explosiones y bloques encima le duelen más.
//   worm        vive bajo tierra: tras cada disparo se entierra y SALE POR OTRO AGUJERO (los agujeros se ven siempre;
//               una nube de polvo marca por dónde saldrá). Solo se le puede golpear cuando está fuera.
//   stonescorp  caparazón de piedra (los bloques que le caen casi no le duelen) y se ESCABULLE de lado en cuanto
//               lanzas: una flecha en el suelo enseña hacia dónde y cuánto.
//   abyssgolem  tres capas de cristal: cada golpe, por fuerte que sea, solo rompe UNA capa (y sus esquirlas dañan los
//               bloques de alrededor). Una explosión las rompe todas a la vez.
//   titanbat    vuela y da un ALETAZO que empuja hacia arriba al pájaro que entra en su cono de viento (dibujado).
//               Después queda cansado: todo el turno siguiente vuela más bajo y no puede soplar.
//   deepguard   escudo de runas por delante: para los pájaros de frente. Cada ACIERTO apaga una runa (3 = escudo
//               roto para toda la partida). Por arriba, por detrás o con explosiones se le vence sin aciertos.

const base = { density: 0.002, vulnerability: 1, family: 'abismo', worlds: [9] };

export default {
  miner: {
    ...base,
    name: 'Minero Acorazado',
    category: 'abismo',
    hp: 38,
    texture: 'enemy_miner',
    spriteScale: 1.3,
    radius: 31,
    density: 0.003,
    points: 7000,
    vulnerability: 0.9,
    noRotate: true,
    behavior: 'w9Miner',
    description: 'Un gremlin minero con casco de taladro y coraza de hierro. Entre disparo y disparo arregla con su pico los bloques agrietados.',
    weakness: 'Su coraza para los golpes de frente: tírale la mina encima o usa una explosión.',
    abilities: ['Coraza frontal', 'Repara bloques agrietados'],
  },
  worm: {
    ...base,
    name: 'Gusano Gigante',
    category: 'abismo',
    hp: 26,
    texture: 'enemy_worm',
    spriteScale: 1.5,
    radius: 34,
    density: 0.004,
    points: 8000,
    noRotate: true,
    behavior: 'w9Worm',
    description: 'Excava túneles bajo la mina y asoma por sus agujeros. Después de cada disparo se esconde y sale por otro.',
    weakness: 'Mira la nube de polvo: marca el agujero por el que saldrá. Golpéalo cuando esté fuera.',
    abilities: ['Túneles', 'Cambia de agujero'],
  },
  stonescorp: {
    ...base,
    name: 'Escorpión de Piedra',
    category: 'abismo',
    hp: 24,
    texture: 'enemy_stonescorp',
    spriteScale: 1.5,
    radius: 30,
    density: 0.0034,
    points: 7500,
    noRotate: true,
    behavior: 'w9Scorp',
    description: 'Camina de lado como un cangrejo y lleva un cristal en el aguijón. En cuanto lanzas, se escabulle.',
    weakness: 'La flecha del suelo dice hacia dónde irá: apunta al final de la flecha. Las rocas casi no le duelen.',
    abilities: ['Se escabulle al lanzar', 'Caparazón de piedra'],
  },
  abyssgolem: {
    ...base,
    name: 'Gólem del Abismo',
    category: 'abismo',
    hp: 60,
    texture: 'enemy_abyssgolem',
    spriteScale: 1.4,
    radius: 37,
    density: 0.0042,
    points: 11000,
    noRotate: true,
    behavior: 'w9Golem',
    description: 'Un gólem de cristal morado con tres capas. Cada golpe solo rompe una capa, por fuerte que sea.',
    weakness: 'Tres golpes… o una sola explosión: los cristales explosivos rompen todas sus capas a la vez.',
    abilities: ['Tres capas de cristal', 'Esquirlas al romperse'],
  },
  titanbat: {
    ...base,
    name: 'Murciélago Titánico',
    category: 'abismo',
    hp: 20,
    texture: 'enemy_titanbat',
    spriteScale: 1.65,
    radius: 32,
    density: 0.0016,
    points: 8500,
    noRotate: true,
    ignoreGravity: true,
    behavior: 'w9Bat',
    description: 'Un murciélago enorme que cuelga del techo de la caverna. Su aletazo levanta por los aires al pájaro que se acerca de frente.',
    weakness: 'Después de un aletazo se cansa: al turno siguiente baja y no puede soplar. También vale llegarle muy por arriba.',
    abilities: ['Aletazo de viento', 'Vuela'],
  },
  deepguard: {
    ...base,
    name: 'Guardián de las Profundidades',
    category: 'abismo',
    hp: 44,
    texture: 'enemy_deepguard',
    spriteScale: 1.3,
    radius: 35,
    density: 0.004,
    points: 10000,
    noRotate: true,
    behavior: 'w9Guard',
    description: 'Una estatua antigua con un escudo de runas. Los pájaros que llegan de frente rebotan en el escudo.',
    weakness: 'Cada acierto apaga una runa: con tres, el escudo se rompe. También vale llegar por arriba o una explosión.',
    abilities: ['Escudo de runas', 'Las runas se apagan con aciertos'],
  },
};
