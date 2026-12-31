// Tipos de enemigo nuevos — MUNDO 7, El Reino de las Sombras (dueño: agente world7).
// Formato (igual que data/enemies.js + campos 2.0):
//   miTipo: { name, hp, texture:'enemy_<tipo>', radius, density, points, vulnerability,
//             behavior: 'id' | {id, ...cfg}, ignoreGravity?, noRotate?, description, weakness, category, worlds }
// Los tipos v1 (basic, bucket, helmet, boss) NO se pueden redefinir aquí.
// Comportamientos: entities/behaviors/world7.js. Texturas procedurales: core/procedural/world7.js
// (claves reservadas del arte de Higgsfield: enemy_ghost, enemy_skeleton, enemy_bat, enemy_darkknight, enemy_warlock).
//
// Dificultad para 8-9 años: poca vida y cada uno se vence de una forma distinta; todo se avisa y nada
// castiga en exceso (los muros del brujo desaparecen, el esqueleto solo se recompone UNA vez…).

const base = { density: 0.002, vulnerability: 1, family: 'sombras', world: 7, worlds: [7] };

export default {
  ghost: {
    ...base,
    name: 'Fantasma',
    category: 'sombras',
    hp: 10,
    texture: 'enemy_ghost',
    radius: 27,
    density: 0.0012,
    points: 7000,
    ignoreGravity: true,
    noRotate: true,
    defeatAnim: 'poof',
    behavior: 'ghost',
    description: 'Flota de aquí para allá y atraviesa paredes y torres como si nada. A ratos se vuelve transparente: ¡entonces los pájaros le pasan a través!',
    weakness: 'Espera a que brille y se vea sólido: un solo golpe lo hace desaparecer.',
  },
  skeleton: {
    ...base,
    name: 'Esqueleto constructor',
    category: 'sombras',
    hp: 22,
    texture: 'enemy_skeleton',
    radius: 29,
    density: 0.0021,
    points: 8000,
    noRotate: true,
    behavior: 'reassemble',
    description: 'Lleva casco de minero y le encanta construir: entre disparo y disparo levanta vallas de hueso. Si se desmonta… ¡se vuelve a montar!',
    weakness: 'Cuando se desmonte en un montón de huesos, dale otro golpe antes de que se recomponga.',
  },
  bat: {
    ...base,
    name: 'Murciélago',
    category: 'sombras',
    hp: 6,
    texture: 'enemy_bat',
    radius: 20,
    spriteScale: 1.7, // las alas sobresalen del cuerpo: el dibujo es más ancho que el cuerpo físico
    density: 0.0012,
    points: 4000,
    ignoreGravity: true,
    noRotate: true,
    behavior: 'swoop',
    description: 'Pequeño, peludo y muy nervioso. Vuela en grupo dando vueltas y, de vez en cuando, hace una pirueta en picado.',
    weakness: 'Tiene poquísima vida: cualquier golpe lo tira. ¡Atraviesa la bandada!',
  },
  darkknight: {
    ...base,
    name: 'Caballero oscuro',
    category: 'sombras',
    hp: 46,
    texture: 'enemy_darkknight',
    radius: 32,
    density: 0.0026,
    points: 9000,
    noRotate: true,
    behavior: 'shadowShield',
    description: 'Un caballero con armadura y un escudo de sombra mágico delante. Entre turnos carga hacia delante con su escudo.',
    weakness: 'Atácalo por arriba o por detrás, o rompe su escudo de sombra con dos golpes fuertes.',
  },
  warlock: {
    ...base,
    name: 'Brujo de las sombras',
    category: 'sombras',
    hp: 18,
    texture: 'enemy_warlock',
    radius: 29,
    density: 0.002,
    points: 9000,
    noRotate: true,
    behavior: 'teleporter',
    description: 'Con su orbe mágico levanta muros de sombra y teletransporta a sus amigos a otro escondite.',
    weakness: 'Sus muros desaparecen cuando cae: ¡ve primero a por él!',
  },
};
