// VARIANTES DE ENEMIGO 4.0 (docs/V4_SPEC.md §5). Fundación + agente `elites` (dueño).
// Cualquier enemigo (de cualquier mundo) puede salir como Normal / Élite / Legendaria / Ascendida:
//   nivel:    { type: 'helmet', x, y, variant: 'elite' }
//   en juego: scene.api.spawnEnemy({ type: 'miner', x, y, variant: 'legendary', mods: ['berserker'] })
// Una variante cambia el ASPECTO (aura, tamaño, insignia, color del borde — dibujados, sin emojis) y la
// MECÁNICA (vida, puntos y un comportamiento propio de entities/behaviors/v4variants.js):
//   elite      +60 % de vida. «Coraza de élite»: el primer golpe de cada turno le hace la mitad de daño.
//   legendary  +100 % de vida. «Escudo legendario»: casi inmune hasta que el jugador encadena `streak`
//              aciertos seguidos (2 por defecto); entonces el escudo cae para toda la partida.
//   ascended   +50 % de vida. «Segunda vida»: la primera vez que lo vencen revive con media vida (una vez).
// MODIFICADORES (`mods`): comportamientos extra por id (los de élite viven en entities/behaviors/v4elites.js:
// berserker, summoner, sentinel…). Una variante puede traer los suyos (campo `mods`) y la entrada del nivel
// puede añadir más: { type, variant: 'elite', mods: ['regen', { id: 'summoner', every: 2 }] }.
//
// Campos de una variante:
//   id, label, short (insignia de 1-2 letras NO se usa: la insignia es la textura `badge`),
//   hpMul, scale (radio y dibujo), pointsMul, coinBonus (monedas del nivel al vencerlo),
//   aura: {color, alpha, pulse} | null, tint (borde/tinte suave del sprite) | null, badge: clave de textura | null,
//   behavior: id del comportamiento propio | null, cfg: parámetros por defecto de ese comportamiento,
//   mods: [ids de comportamientos extra], albumRarity ('common'|'rare'|'epic'|'legendary'),
//   hud: false para no mostrar la barra de vida (por defecto toda variante la enseña tras el primer golpe),
//   info: {ability, how, counter, signal} textos para el bestiario y las pistas (español, 8-9 años)
// Señales visibles (entities/variants.js + behaviors/v4variants.js): aura de color, insignia sobre la cabeza, tamaño,
// barra de vida y un indicador propio: placa dorada (coraza puesta), cúpula morada (escudo), puntito turquesa (vida extra).

export const VARIANTS = {
  normal: { id: 'normal', label: 'Normal', hpMul: 1, scale: 1, pointsMul: 1, coinBonus: 0, aura: null, tint: null, badge: null, behavior: null, mods: [], albumRarity: 'common', info: { ability: '—', how: 'El enemigo de siempre.', counter: '', signal: '' } },
  elite: {
    id: 'elite',
    label: 'Élite',
    hpMul: 1.6,
    scale: 1.12,
    pointsMul: 1.5,
    coinBonus: 5,
    aura: { color: 0xffc93c, alpha: 0.55, pulse: 0.1 },
    tint: null,
    badge: 'fx_variant_elite',
    behavior: 'variantElite',
    cfg: { reduce: 0.5, window: 300 },
    mods: [],
    albumRarity: 'rare',
    info: {
      ability: 'Coraza de élite',
      how: 'Tiene un 60 % más de vida y el primer golpe de cada turno le hace solo la mitad de daño.',
      counter: 'Rompe la coraza con un golpe cualquiera y remata con otro en el mismo turno (un pájaro triple, una explosión, un derrumbe).',
      signal: 'Aura dorada, insignia de galones y una placa dorada que se apaga cuando la coraza ya está gastada.',
    },
  },
  legendary: {
    id: 'legendary',
    label: 'Legendaria',
    hpMul: 2,
    scale: 1.2,
    pointsMul: 2.5,
    coinBonus: 12,
    aura: { color: 0xb388ff, alpha: 0.6, pulse: 0.14 },
    tint: null,
    badge: 'fx_variant_legendary',
    behavior: 'variantLegendary',
    cfg: { streak: 2, reduce: 0.85 },
    mods: [],
    albumRarity: 'epic',
    info: {
      ability: 'Escudo legendario',
      how: 'Tiene el doble de vida y una cúpula que deja pasar solo el 15 % del daño.',
      counter: 'Acierta 2 multiplicaciones seguidas: el escudo se rompe para toda la partida. Un fallo no castiga: se vuelve a empezar la cuenta.',
      signal: 'Aura morada, corona y cúpula brillante alrededor.',
    },
  },
  ascended: {
    id: 'ascended',
    label: 'Ascendida',
    hpMul: 1.5,
    scale: 1.15,
    pointsMul: 2,
    coinBonus: 8,
    aura: { color: 0x64ffda, alpha: 0.55, pulse: 0.12 },
    tint: 0xd8fff6,
    badge: 'fx_variant_ascended',
    behavior: 'variantAscended',
    cfg: { reviveRatio: 0.5 },
    mods: [],
    albumRarity: 'legendary',
    info: {
      ability: 'Segunda vida',
      how: 'Tiene un 50 % más de vida y, la primera vez que lo vences, revive con la mitad.',
      counter: 'Guarda un pájaro para rematarlo: después de revivir ya no tiene más vidas (su aura se apaga).',
      signal: 'Aura turquesa, insignia con alas y un puntito turquesa mientras le queda la vida extra.',
    },
  },
};

export const VARIANT_IDS = Object.keys(VARIANTS);

/** Variante por id ('normal' si no existe o no se indica) */
export function getVariant(id) {
  return VARIANTS[id] || VARIANTS.normal;
}

/** Registra o amplía una variante (agente elites): registerVariant('elite', {mods: ['berserker']}) */
export function registerVariant(id, def) {
  VARIANTS[id] = { ...(VARIANTS[id] || VARIANTS.normal), ...def, id };
  if (!VARIANT_IDS.includes(id)) VARIANT_IDS.push(id);
  return VARIANTS[id];
}

/** Factor de tamaño de una entrada de nivel (para helpers.enemyRadius / checkLevel) */
export function variantScale(entry) {
  return entry && entry.variant && VARIANTS[entry.variant] ? VARIANTS[entry.variant].scale || 1 : 1;
}

/** Ficha de una variante para el bestiario: {id, label, rarity, hpMul, pointsMul, coinBonus, ability, how, counter, signal} */
export function variantInfo(id) {
  const v = getVariant(id);
  return { id: v.id, label: v.label, rarity: v.albumRarity, hpMul: v.hpMul, pointsMul: v.pointsMul, coinBonus: v.coinBonus, ...(v.info || {}) };
}

export default VARIANTS;
