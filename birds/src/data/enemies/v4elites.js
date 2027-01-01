// ENEMIGOS DE ÉLITE (4.0). Dueño: agente `elites`. Petición del usuario §9.
// Un élite es un tipo normal de enemigo con `variant: 'elite'` (data/variants.js: +60 % de vida, aura dorada,
// insignia y «Coraza de élite») y su MODIFICADOR (`mods`: comportamiento REAL de entities/behaviors/v4elites.js).
// Id del tipo = clave de arte. Los modificadores también valen para CUALQUIER enemigo desde el nivel:
//   { type: 'helmet', variant: 'elite', mods: ['regen'] }      { type: 'miner', mods: [{ id: 'summoner', every: 3 }] }
//
// Los diez élites (cada uno se vence de una forma distinta; todo se avisa y nada castiga un fallo matemático):
// Vida (antes del ×1,6 de la variante élite): un golpe DIRECTO a toda velocidad hace unos 140 de daño y la coraza lo
// deja en 70. Los «duros» (berserker, reforzado, regenerador) aguantan ese primer golpe; los «frágiles» (invocador,
// parasitario, cazador) caen si los alcanzas de lleno: su defensa es su habilidad, no su vida.
//   elite_berserker   Berserker: cada golpe que aguanta lo enfurece (más duro y más rápido; embiste entre turnos).
//   elite_summoner    Invocador: cada 2 turnos trae un esbirro (máx. 2 vivos, 4 en total). Al caer él, se van.
//   elite_sentinel    Centinela: dispara una bala AVISADA al pájaro en vuelo; con racha de 2 o habilidad, se desvía.
//   elite_parasite    Parasitario: se pega a una estructura y la endurece hasta que lo despegan o lo vencen.
//   elite_mirror      Espejo: copia la habilidad de otro enemigo; si vences al original, pierde el reflejo.
//   elite_reinforced  Reforzado: cúpula con 3 cargas que protege a los aliados cercanos (a él no).
//   elite_hunter      Cazador aéreo: persigue al pájaro durante el vuelo y lo desvía; luego queda cansado un turno.
//   elite_regen       Regenerador: si pasa un turno sin recibir golpes, recupera vida.
//   elite_bomb        Explosivo gigante: al caer, gran explosión avisada que daña también a sus aliados.
//   elite_shifter     Cambiaformas: se vuelve resistente al tipo de ataque que más le dolió; lo enseña su escudo.
// Esbirros: `spiderling` (arañita) y el `skeleton` de la 2.0 en pequeño (sin recomponerse).
//
// FICHA DE BESTIARIO (para el álbum): cada tipo trae
//   kind ('Élite' | 'Esbirro'), rarity ('rare' | 'epic' | 'legendary' | 'common'), description, abilities [textos],
//   resistance {level 1-5, text}, weakness (texto), weaknesses [textos], tip (frase corta para la pista del nivel).
//
// AYUDAS PARA NIVELES (mundos 9-12, Torre, Supervivencia) — exportaciones con nombre de este archivo:
//   ELITE_IDS, ELITE_MODS, MINION_IDS, ELITE_TIERS
//   eliteFoe(id, x, base, extra?)            → entrada de nivel apoyada en `base` (como helpers.foe, con su radio real)
//   eliteSetup(id, x, base?, opts?)          → {enemies, blocks, width, air}: montaje completo (el cazador en el aire, el
//                                               parasitario sobre su mesa, el espejo con a quién copiar). Para generadores.
//   eliteMinion(kind, x, base)               → entrada de nivel de un esbirro ('spiderling' | 'skeleton')
//   pickElite(rng, {tier, exclude, only})    → id de élite al azar (rng() → [0,1)); tier 1 = sencillos … 3 = todos
//   elitesForDepth(n)                        → ids recomendados para el piso / oleada n (introducción gradual)
//   withVariant(entry, variant, mods?)       → copia de una entrada con variante (y `y` corregida al radio nuevo)
//   eliteInfo(id)                            → ficha lista para pintar {id, name, kind, rarity, description, abilities,
//                                               resistance, weakness, weaknesses, tip, texture}
import { getVariant } from '../variants.js';

const elite = { density: 0.0024, vulnerability: 1, family: 'elite', category: 'élite', kind: 'Élite', variant: 'elite', noRotate: true, worlds: [9, 10, 11, 12], world: 9 };

const ELITES = {
  elite_berserker: {
    ...elite,
    name: 'Berserker',
    hp: 56,
    texture: 'elite_berserker',
    radius: 36,
    points: 12000,
    mods: ['berserker'],
    rarity: 'rare',
    description: 'Un gremlin con muy mal genio. Cada golpe que aguanta lo enfurece: se hace más grande, más duro y más rápido, y embiste entre turno y turno.',
    abilities: ['Furia: cada golpe que aguanta le quita un 15 % al daño siguiente (hasta 3 veces).', 'Embestida: cuando está furioso corre por su plataforma al acabar el turno.', 'Se calma un poco si pasa un turno entero sin que lo toquen.'],
    resistance: { level: 3, text: 'Normal al principio; muy duro cuando llega a la furia máxima.' },
    weakness: 'Un solo golpe muy fuerte (una explosión, una torre encima) en lugar de muchos flojos.',
    weaknesses: ['Golpes fuertes de una vez', 'Explosiones', 'Dejarlo un turno tranquilo para que se calme'],
    tip: 'Al Berserker no le des toquecitos: ¡un buen golpe de una vez!',
  },
  elite_summoner: {
    ...elite,
    name: 'Invocador',
    hp: 30,
    texture: 'elite_summoner',
    radius: 33,
    points: 12000,
    defeatAnim: 'spin',
    mods: ['summoner'],
    rarity: 'epic',
    description: 'Un gremlin encapuchado con un bastón mágico. Cada dos turnos abre un portal y trae un esbirro: una arañita o un esqueleto pequeño.',
    abilities: ['Invocar: cada 2 turnos llama a un esbirro (avisa con un círculo morado).', 'Nunca tiene más de 2 esbirros a la vez ni trae más de 4 en toda la partida.', 'Vínculo: al vencerlo, todos sus esbirros desaparecen.'],
    resistance: { level: 2, text: 'Poca vida: es frágil, pero se esconde detrás de sus esbirros.' },
    weakness: 'Ve primero a por él: cuando cae, sus esbirros se desvanecen y te dan sus puntos.',
    weaknesses: ['Atacarlo el primero', 'Golpes directos'],
    tip: 'Si vences al Invocador, sus esbirros se van con él.',
  },
  elite_sentinel: {
    ...elite,
    name: 'Centinela',
    hp: 40,
    texture: 'elite_sentinel',
    radius: 35,
    points: 12000,
    spriteScale: 1.15,
    mods: ['sentinel'],
    rarity: 'epic',
    description: 'Un gremlin subido a un cañón. Cuando tu pájaro se acerca de frente, apunta (verás la flecha) y dispara una bala que lo frena y lo empuja.',
    abilities: ['Cañonazo: una bala por turno contra el pájaro en vuelo, siempre avisada con una flecha.', 'La bala nunca elimina al pájaro: solo lo frena y lo desvía.', 'Bala devuelta: con racha de 2 aciertos o con la habilidad del pájaro activada, la bala rebota y le da a él.'],
    resistance: { level: 2, text: 'Normal. El cañón no lo protege por detrás ni por arriba.' },
    weakness: 'Lanza por arriba (no ve los tiros altos) o encadena 2 aciertos para devolverle la bala.',
    weaknesses: ['Tiros altos', 'Racha de 2 aciertos (bala devuelta)', 'Habilidad del pájaro activada'],
    tip: 'Con 2 aciertos seguidos, tu pájaro le devuelve la bala al Centinela.',
  },
  elite_parasite: {
    ...elite,
    name: 'Parasitario',
    hp: 22,
    texture: 'elite_parasite',
    radius: 32,
    points: 12000,
    spriteScale: 1.1,
    defeatAnim: 'pop',
    mods: ['parasite'],
    rarity: 'epic',
    hurtFx: false,
    description: 'Una baba verde con ventosas. Se pega a una estructura y la endurece con sus zarcillos: los bloques pegajosos aguantan muchísimo más.',
    abilities: ['Refuerzo: los bloques que agarra (se ven verdes) solo reciben el 35 % del daño.', 'Agarre: va pegado a su bloque y no se cae con los temblores.', 'Si un golpe fuerte lo despega o lo vences, los bloques vuelven a ser normales.'],
    resistance: { level: 2, text: 'Él es blando; lo duro es la estructura que protege.' },
    weakness: 'Apunta a la baba, no a los bloques: un golpe directo la despega y la estructura vuelve a ser frágil.',
    weaknesses: ['Golpe directo', 'Explosiones cercanas'],
    tip: 'Los bloques verdes están reforzados: ¡despega primero al Parasitario!',
  },
  elite_mirror: {
    ...elite,
    name: 'Espejo',
    hp: 30,
    texture: 'elite_mirror',
    radius: 34,
    points: 12000,
    mods: ['mirror'],
    rarity: 'legendary',
    description: 'Un gremlin que carga con un espejo mágico. Mira a otro enemigo del nivel y copia su habilidad: verás al copiado reflejado en el espejo.',
    abilities: ['Reflejo: copia la habilidad del enemigo especial más cercano.', 'Si vences al original, el espejo se queda vacío hasta el turno siguiente.', 'Sin nadie a quien copiar es un gremlin normal y corriente.'],
    resistance: { level: 2, text: 'La suya, más la que copie.' },
    weakness: 'Vence primero al enemigo que está copiando: sin reflejo no sabe hacer nada.',
    weaknesses: ['Quitarle el original', 'Golpes directos'],
    tip: 'El Espejo copia a otro enemigo: mira a quién refleja.',
  },
  elite_reinforced: {
    ...elite,
    name: 'Reforzado',
    hp: 60,
    texture: 'elite_reinforced',
    radius: 38,
    points: 13000,
    vulnerability: 0.9,
    density: 0.0028,
    mods: ['reinforced'],
    rarity: 'epic',
    description: 'Un gremlin con armadura y un generador en la cabeza. Su cúpula morada protege a los aliados que tiene cerca… pero no a él.',
    abilities: ['Cúpula: los aliados de dentro no reciben daño de golpes y solo la mitad de las explosiones.', 'La cúpula tiene 3 cargas: cada golpe parado gasta una, y cada acierto en racha (2 o más seguidos) también.', 'Sin cargas, la cúpula se rompe para toda la partida.'],
    resistance: { level: 4, text: 'Armadura gruesa: aguanta bastante.' },
    weakness: 'Él no está protegido: véncelo y la cúpula desaparece. O encadena aciertos para gastarla.',
    weaknesses: ['Atacarlo a él', 'Aciertos en racha (gastan la cúpula)', 'Explosiones'],
    tip: 'La cúpula morada tiene 3 cargas: cada acierto en racha le quita una.',
  },
  elite_hunter: {
    ...elite,
    name: 'Cazador aéreo',
    hp: 34,
    texture: 'elite_hunter',
    radius: 30,
    points: 12000,
    spriteScale: 1.25,
    ignoreGravity: true,
    defeatAnim: 'spin',
    mods: ['hunter'],
    rarity: 'epic',
    description: 'Un gremlin con alas y gafas de piloto. Cuando ve venir a tu pájaro sale a su encuentro para chocar con él y desviarlo.',
    abilities: ['Persecución: marca al pájaro con una diana y vuela hacia él durante el vuelo.', 'Choque: si lo alcanza, lo frena y lo desvía (nunca lo elimina). Lanzado, el golpe casi no le duele.', 'Después de cada persecución queda cansado durante todo un turno (y recibe más daño).'],
    resistance: { level: 2, text: 'Poca vida, pero aguanta bien el choque cuando va lanzado.' },
    weakness: 'Después de perseguir está cansado un turno entero: no persigue y recibe más daño. ¡Ese es el momento!',
    weaknesses: ['Atacar cuando está cansado', 'Explosiones', 'Tiros lejos de su zona'],
    tip: 'El Cazador persigue a tu pájaro y luego descansa un turno entero.',
  },
  elite_regen: {
    ...elite,
    name: 'Regenerador',
    hp: 56,
    texture: 'elite_regen',
    radius: 34,
    points: 12000,
    mods: ['regen'],
    rarity: 'rare',
    description: 'Un gremlin planta con un corazón verde. Si pasa un turno entero sin recibir golpes, sus hojas vuelven a crecer y recupera vida.',
    abilities: ['Rebrote: recupera un 30 % de su vida al acabar un turno sin golpes.', 'El corazón sobre su cabeza avisa: encendido = se va a curar; apagado = no puede.', 'Nunca supera su vida máxima.'],
    resistance: { level: 3, text: 'Normal, pero se cura si lo dejas tranquilo.' },
    weakness: 'No lo dejes descansar: dale un golpe cada turno o véncelo de una vez.',
    weaknesses: ['Golpearlo todos los turnos', 'Golpes fuertes de una vez', 'Explosiones'],
    tip: 'Apaga el corazón del Regenerador: un golpe por turno y no se cura.',
  },
  elite_bomb: {
    ...elite,
    name: 'Explosivo gigante',
    hp: 46,
    texture: 'elite_bomb',
    radius: 42,
    points: 13000,
    density: 0.0028,
    defeatAnim: 'pop',
    mods: ['giantBomb'],
    rarity: 'rare',
    description: 'Un gremlin enorme con una mecha en la cabeza. Cuando lo vences se hincha, avisa con un gran círculo… ¡y explota llevándose por delante a sus propios aliados!',
    abilities: ['Gran explosión al ser derrotado (con aviso de medio segundo).', 'La explosión daña a los enemigos y a los bloques cercanos: ¡a los suyos también!', 'Cuanto más herido está, más se hincha y más chispea su mecha.'],
    resistance: { level: 3, text: 'Grande y pesado: cuesta moverlo.' },
    weakness: 'Véncelo cuando esté rodeado de enemigos: su explosión hace el trabajo por ti.',
    weaknesses: ['Cualquier golpe: ¡te conviene que explote!', 'Reacciones en cadena'],
    tip: 'El Explosivo gigante estalla al caer: ¡aprovéchalo contra sus amigos!',
  },
  elite_shifter: {
    ...elite,
    name: 'Cambiaformas',
    hp: 36,
    texture: 'elite_shifter',
    radius: 37,
    points: 13000,
    defeatAnim: 'pop',
    mods: ['shifter'],
    rarity: 'legendary',
    description: 'Un gólem hecho de piedra, hielo y fuego. Al acabar el turno se vuelve resistente a lo que más daño le hizo: el escudo sobre su cabeza enseña qué resiste.',
    abilities: ['Forma de PIEDRA (escudo gris con un pájaro): resiste los golpes directos de los pájaros.', 'Forma de FUEGO (escudo naranja con un estallido): resiste las explosiones.', 'Forma de HIELO (escudo azul con un bloque): resiste los bloques que le caen encima.', 'Lo que no resiste le hace un 25 % más de daño.'],
    resistance: { level: 4, text: 'Muy alta contra un tipo de ataque; baja contra los otros dos.' },
    weakness: 'Mira su escudo y atácalo con otra cosa: cambia de tipo de ataque cada turno.',
    weaknesses: ['Alternar pájaro, bloques y explosiones', 'Lo que NO sale en su escudo'],
    tip: 'El escudo del Cambiaformas enseña lo que resiste: ¡atácalo con otra cosa!',
  },
};

const MINIONS = {
  // Esbirro del Invocador (y de quien lo quiera usar: la Reina Araña, la Torre…). Sin variante ni habilidades.
  spiderling: {
    name: 'Arañita',
    category: 'esbirro',
    family: 'elite',
    kind: 'Esbirro',
    hp: 6,
    texture: 'enemy_spiderling',
    radius: 20,
    density: 0.0016,
    points: 2500,
    vulnerability: 1,
    noRotate: true,
    defeatAnim: 'pop',
    hurtFx: false,
    worlds: [9, 10, 11, 12],
    world: 9,
    rarity: 'common',
    description: 'Una arañita peluda con muchos ojos. Sola no hace nada, pero el Invocador las trae de dos en dos.',
    abilities: ['Ninguna: solo estorba.'],
    resistance: { level: 1, text: 'Casi nada: cae con cualquier golpe.' },
    weakness: 'Cualquier golpe. Y si vences a quien la invocó, desaparece.',
    weaknesses: ['Cualquier golpe', 'Vencer al Invocador'],
    tip: 'Las arañitas se van si vences al Invocador.',
  },
};

export default { ...ELITES, ...MINIONS };

// ---------------------------------------------------------------------------------------------------------------
// Ayudas para niveles (sin dependencias de Phaser ni de helpers.js: se pueden importar desde cualquier dato)
// ---------------------------------------------------------------------------------------------------------------
export const ELITE_IDS = Object.keys(ELITES);
export const MINION_IDS = ['spiderling', 'skeleton'];
/** Modificador (comportamiento) de cada élite: sirve para dárselo a OTRO enemigo con `mods: [ELITE_MODS.elite_regen]` */
export const ELITE_MODS = Object.fromEntries(ELITE_IDS.map((id) => [id, ELITES[id].mods[0]]));
/** Dificultad de lectura para 8-9 años: 1 = se entiende solo, 2 = pide estrategia, 3 = pide leer el escenario */
export const ELITE_TIERS = {
  elite_berserker: 1,
  elite_regen: 1,
  elite_bomb: 1,
  elite_summoner: 2,
  elite_sentinel: 2,
  elite_reinforced: 2,
  elite_hunter: 2,
  elite_parasite: 3,
  elite_shifter: 3,
  elite_mirror: 3,
};

/** Datos del esqueleto pequeño (esbirro): el tipo `skeleton` de la 2.0 sin recomponerse ni construir */
export const MINI_SKELETON = { type: 'skeleton', behavior: [], data: { name: 'Esqueleto pequeño', hp: 7, radius: 21, points: 2500, density: 0.0016, defeatAnim: 'pop', hurtFx: false } };

const radiusOf = (id, variant) => Math.round(((ELITES[id] || MINIONS[id] || { radius: 30 }).radius || 30) * (getVariant(variant || (ELITES[id] ? 'elite' : 'normal')).scale || 1));

/** Entrada de nivel de un élite apoyado en `base` (cara superior de su apoyo). extra: {variant, mods, hp, variantCfg…} */
export function eliteFoe(id, x, base, extra = null) {
  if (!ELITES[id]) throw new Error(`[elites] élite desconocido: ${id}`);
  const r = radiusOf(id, extra && extra.variant);
  return { type: id, x, y: base - r - 1, ...(extra || {}) };
}

/**
 * Montaje COMPLETO y estable de un élite para niveles generados (Torre, Supervivencia): {enemies, blocks, width, air}.
 * Cada élite llega con lo que necesita para que su habilidad se vea:
 *   elite_hunter   → en el aire (base − 300), sin nada alrededor
 *   elite_parasite → sobre una mesita de madera (a la que se pega y refuerza)
 *   elite_mirror   → con un gremlin «rebrote» al lado para tener a quién copiar (opts.partner = false lo quita)
 *   los demás      → apoyados en `base`
 * `width` = ancho que ocupa (para no solaparlo con otras estructuras); x = centro. base = y del apoyo (suelo = 800).
 */
export function eliteSetup(id, x, base = 800, opts = {}) {
  if (!ELITES[id]) throw new Error(`[elites] élite desconocido: ${id}`);
  const extra = opts.extra || null;
  if (id === 'elite_hunter') return { enemies: [{ type: id, x, y: base - (opts.height ?? 300), ...(extra || {}) }], blocks: [], width: 90, air: true };
  if (id === 'elite_parasite') {
    const w = 130;
    const h = 100;
    const t = 22;
    const blocks = [
      { m: 'wood', x: x - w / 2 + t / 2, y: base - h / 2, w: t, h },
      { m: 'wood', x: x + w / 2 - t / 2, y: base - h / 2, w: t, h },
      { m: 'wood', x, y: base - h - t / 2, w, h: t },
    ];
    return { enemies: [eliteFoe(id, x, base - h - t, extra)], blocks, width: w + 10, air: false };
  }
  if (id === 'elite_mirror' && opts.partner !== false) {
    // compañero: un gremlin corriente con «rebrote» (radio 29) a la derecha
    return { enemies: [eliteFoe(id, x - 60, base, extra), { type: 'basic', x: x + 60, y: base - 29 - 1, mods: ['regen'] }], blocks: [], width: 220, air: false };
  }
  return { enemies: [eliteFoe(id, x, base, extra)], blocks: [], width: radiusOf(id, extra && extra.variant) * 2 + 20, air: false };
}

/** Entrada de nivel de un esbirro suelto: eliteMinion('spiderling' | 'skeleton', x, base) */
export function eliteMinion(kind, x, base) {
  if (kind === 'skeleton') return { ...MINI_SKELETON, data: { ...MINI_SKELETON.data }, x, y: base - MINI_SKELETON.data.radius - 1 };
  return { type: 'spiderling', x, y: base - MINIONS.spiderling.radius - 1 };
}

/** Élite al azar. rng: función → [0,1). tier: nivel máximo de dificultad (1-3); exclude / only: listas de ids */
export function pickElite(rng = Math.random, { tier = 3, exclude = [], only = null } = {}) {
  const pool = (only && only.length ? only : ELITE_IDS).filter((id) => ELITES[id] && ELITE_TIERS[id] <= tier && !exclude.includes(id));
  const list = pool.length ? pool : ELITE_IDS;
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/** Élites recomendados para el piso / oleada n: primero los sencillos, desde el 15 los de estrategia y desde el 30 todos */
export function elitesForDepth(n = 1) {
  const tier = n >= 30 ? 3 : n >= 15 ? 2 : 1;
  return ELITE_IDS.filter((id) => ELITE_TIERS[id] <= tier);
}

/**
 * Copia de una entrada de nivel con otra variante (y `y` corregida para que siga apoyada con su radio nuevo).
 * radius: radio base del tipo (pásalo si el tipo no es un élite; p. ej. ENEMIES[type].radius).
 */
export function withVariant(entry, variant, mods = null, radius = null) {
  const base = radius || (ELITES[entry.type] || MINIONS[entry.type] || {}).radius;
  const out = { ...entry, variant };
  if (mods) out.mods = [...(Array.isArray(entry.mods) ? entry.mods : entry.mods ? [entry.mods] : []), ...mods];
  if (base) {
    const from = Math.round(base * (getVariant(entry.variant || (ELITES[entry.type] ? 'elite' : 'normal')).scale || 1));
    const to = Math.round(base * (getVariant(variant).scale || 1));
    out.y = entry.y - (to - from);
  }
  return out;
}

/** Ficha de bestiario lista para pintar */
export function eliteInfo(id) {
  const d = ELITES[id] || MINIONS[id];
  if (!d) return null;
  return { id, name: d.name, kind: d.kind, rarity: d.rarity, description: d.description, abilities: d.abilities.slice(), resistance: { ...d.resistance }, weakness: d.weakness, weaknesses: d.weaknesses.slice(), tip: d.tip, texture: d.texture };
}
