// Tipos de enemigo nuevos — MUNDO 8 "Galaxia Multiplicadora" (dueño: agente world8).
// Formato (igual que data/enemies.js + campos 2.0):
//   miTipo: { name, hp, texture:'enemy_<tipo>', radius, density, points, vulnerability,
//             behavior: 'id' | {id, ...cfg} | [...], ignoreGravity?, noRotate?, spawnAnim?,
//             description (álbum de la Colección), weakness (cómo vencerlo), category, worlds }
// Los tipos v1 (basic, bucket, helmet, boss) NO se pueden redefinir aquí.
// Comportamientos: entities/behaviors/world8.js. Texturas procedurales: core/procedural/world8.js
// (claves reservadas del arte de Higgsfield, EXPANSION_SPEC §9.1: enemy_robotscout, enemy_alien,
// enemy_armoredrobot, enemy_drone, enemy_giantalien).
//
// Cada uno se vence de una forma distinta (pensado para 8-9 años, nada castiga):
//   robotscout   explora: escanea con su foco y entre disparos rueda a otro sitio de su plataforma.
//   alien        da saltos enormes con la gravedad baja (entre disparos); un golpe y ¡fuera!
//   armoredrobot blindaje metálico: los golpes normales casi no le hacen nada; la electricidad de
//                Chispa o una explosión rompen el blindaje (y le hacen mucho daño).
//   drone        vuela patrullando; si lo tocas en el aire, se le paran las hélices y cae.
//   giantalien   grandullón con un aura antigravedad (hace flotar al pájaro que pasa cerca); los
//                bloques que le caen encima le duelen el doble; al vencerlo se divide en 2 alienígenas.

const base = { density: 0.002, vulnerability: 1, family: 'galacticos', worlds: [8] };

export default {
  robotscout: {
    ...base,
    name: 'Robot Explorador',
    category: 'galaxia',
    hp: 16,
    texture: 'enemy_robotscout',
    radius: 28,
    points: 6500,
    noRotate: true,
    behavior: 'robot',
    description: 'Un robot curioso que lo escanea todo con su ojo-cámara. Entre disparo y disparo rueda hasta otro sitio de su plataforma.',
    weakness: 'Fíjate dónde se para a escanear y apunta allí: un buen golpe y se desmonta.',
  },
  alien: {
    ...base,
    name: 'Alienígena',
    category: 'galaxia',
    hp: 12,
    texture: 'enemy_alien',
    radius: 26,
    density: 0.0016,
    points: 6000,
    noRotate: true,
    behavior: 'alienHop',
    description: '¡Tres ojos y muchas ganas de jugar! Con la gravedad baja da unos saltos enormes de torre en torre.',
    weakness: 'Espera a que aterrice y lánzale un pájaro: con un golpe vuelve a su platillo.',
  },
  armoredrobot: {
    ...base,
    name: 'Robot Blindado',
    category: 'galaxia',
    hp: 46,
    texture: 'enemy_armoredrobot',
    radius: 34,
    density: 0.0034,
    points: 9000,
    noRotate: true,
    behavior: 'magnetic',
    description: 'Va forrado de placas de metal magnético. Los golpes normales rebotan: ¡clonc!',
    weakness: 'La electricidad de Chispa y las explosiones (TNT, Cometa, meteoritos) rompen su blindaje. Sin placas es muy flojito.',
  },
  drone: {
    ...base,
    name: 'Dron Volador',
    category: 'galaxia',
    hp: 10,
    texture: 'enemy_drone',
    radius: 27,
    density: 0.0015,
    points: 6500,
    ignoreGravity: true,
    noRotate: true,
    behavior: 'hover',
    description: 'Patrulla volando con sus cuatro hélices y una luz que lo vigila todo.',
    weakness: 'Tócalo en el aire: se le paran las hélices y se estrella contra el suelo.',
  },
  giantalien: {
    ...base,
    name: 'Alienígena Gigante',
    category: 'galaxia',
    hp: 110,
    texture: 'enemy_giantalien',
    radius: 48,
    density: 0.0036,
    points: 12000,
    vulnerability: 0.9,
    noRotate: true,
    behavior: 'alienSplit',
    description: 'Enorme y blandito. Su aura antigravedad hace flotar a los pájaros que pasan cerca. Si lo vences, ¡se divide en dos alienígenas pequeños!',
    weakness: 'Los bloques que le caen encima le duelen el doble. Derrumba la torre sobre él… y después atrapa a los dos pequeños.',
  },
};
