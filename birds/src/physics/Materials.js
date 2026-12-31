// Materiales de construcción. density/friction/restitution van a Matter;
// hp = vida base (para un tablón estándar de ~120×22; se escala con el área del bloque).

export const MATERIALS = {
  wood: {
    density: 0.0012,
    friction: 0.6,
    frictionStatic: 0.9,
    restitution: 0.1,
    hp: 60,
    color: 0xd39a5a,
    dustTint: 0xd8b48a,
    shard: 'shard_wood',
    shardTint: 0xffffff,
    sound: 'wood',
    points: 500,
  },
  stone: {
    density: 0.003,
    friction: 0.9,
    frictionStatic: 1.1,
    restitution: 0.05,
    hp: 160,
    color: 0xa9afb8,
    dustTint: 0xc9ced6,
    shard: 'shard_stone',
    shardTint: 0xffffff,
    sound: 'stone',
    points: 800,
  },
  glass: {
    density: 0.0009,
    friction: 0.2,
    frictionStatic: 0.4,
    restitution: 0.2,
    hp: 25,
    color: 0x9fdcff,
    dustTint: 0xe6f8ff,
    shard: 'shard_glass',
    shardTint: 0xffffff,
    sound: 'glass',
    points: 300,
  },
  ice: {
    density: 0.001,
    friction: 0.05,
    frictionStatic: 0.15,
    restitution: 0.1,
    hp: 35,
    color: 0xcdefff,
    dustTint: 0xffffff,
    shard: 'shard_glass',
    shardTint: 0xd8f4ff,
    sound: 'ice',
    points: 400,
  },
  tnt: {
    density: 0.001,
    friction: 0.6,
    frictionStatic: 0.9,
    restitution: 0.1,
    hp: 20,
    explodes: true,
    explosion: { radius: 200, force: 30, damage: 150 },
    color: 0xd63a2f,
    dustTint: 0x555555,
    shard: 'shard_wood',
    shardTint: 0xff7b6b,
    sound: 'wood',
    points: 600,
  },
  // EXPANSIÓN 2.0: metal (conductor: interacciones eléctricas de los mundos 7/8 y Chispa)
  metal: {
    density: 0.004,
    friction: 0.5,
    frictionStatic: 0.8,
    restitution: 0.08,
    hp: 200,
    color: 0x9fb3c8,
    dustTint: 0xcfd8dc,
    shard: 'shard_stone',
    shardTint: 0xb0c4d8,
    sound: 'stone',
    points: 900,
    conductive: true,
  },
};

/**
 * Estados de bloque (EXPANSIÓN 2.0). Un bloque puede tener varios: def.states = ['frozen'] o
 * def.state = 'frozen'; en partida block.setState(id, on). Valores:
 *  dmgMult  multiplica el daño recibido (frágil > 1, resistente < 1)
 *  tint     tinte del sprite mientras dura el estado; glow = color del aura pulsante
 *  friction sustituye la fricción del cuerpo (hielo resbaladizo)
 * La LÓGICA especial (teletransporte, imán, electricidad…) la ponen las mecánicas de cada mundo;
 * aquí solo están el aspecto y el multiplicador de daño. Se pueden añadir estados en caliente:
 * BLOCK_STATES.miEstado = {...} desde el archivo de mecánicas.
 */
export const BLOCK_STATES = {
  frozen: { dmgMult: 1.6, tint: 0xb3e5fc, friction: 0.04, glow: null },
  enchanted: { dmgMult: 0.6, tint: 0xd1a8ff, glow: 0xb388ff },
  magnetic: { dmgMult: 1, tint: 0xffb3b3, glow: 0xff5252 },
  metal: { dmgMult: 0.8, tint: 0xd8e2ea, glow: null, conductive: true },
};

export function getBlockState(id) {
  return BLOCK_STATES[id] || null;
}

/** Área de referencia (tablón 120×22) para escalar la vida */
export const REF_AREA = 120 * 22;

export function getMaterial(id) {
  return MATERIALS[id] || MATERIALS.wood;
}

export default MATERIALS;
