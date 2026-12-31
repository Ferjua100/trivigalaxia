// JEFES 4.0: datos de presentación (fundación) y FICHAS de los seis jefes adicionales (agente `bosses`: historia,
// habilidades, fases, debilidades, dificultad y recompensas en LAIR_BOSS_INFO, más abajo). La clase de cada jefe vive en entities/bosses/v4/<id>.js.
//   short = nombre corto (rótulos del HUD y botones) · name = nombre completo de presentación
//   kind 'final' = jefe final de un mundo de la segunda campaña (world = su mundo)
//   kind 'lair'  = jefe adicional: se combate en su guarida (EndgameHub → Endgame.lairLevel(id)) y en la Torre
// Cada textura tiene su versión herida `<texture>_hurt`. Formas extra: boss_astrion2 (final de luz), boss_darkphoenix2 (renacido).

export const ENDGAME_BOSSES = [
  { id: 'kronos', short: 'Kronos', name: 'KRONOS, EL TITÁN DE PIEDRA', texture: 'boss_kronos', kind: 'final', world: 9, color: 0x9a8468 },
  { id: 'ignar', short: 'Ignar', name: 'IGNAR, EL DRAGÓN ETERNO', texture: 'boss_ignar', kind: 'final', world: 10, color: 0xff6a1a },
  { id: 'zerath', short: 'Zerath', name: 'ZERATH, EL DEVORADOR DE MUNDOS', texture: 'boss_zerath', kind: 'final', world: 11, color: 0xb04dff },
  { id: 'astrion', short: 'Astrion', name: 'ASTRION, EL DIOS DE LAS ESTRELLAS', texture: 'boss_astrion', kind: 'final', world: 12, color: 0x7dd8ff },
  { id: 'spiderQueen', short: 'Reina Araña', name: 'LA REINA ARAÑA', texture: 'boss_spiderqueen', kind: 'lair', world: null, color: 0x8e4dd1 },
  { id: 'colossus', short: 'Coloso Mecánico', name: 'EL COLOSO MECÁNICO', texture: 'boss_colossus', kind: 'lair', world: null, color: 0x90a4ae },
  { id: 'darkPhoenix', short: 'Fénix Oscuro', name: 'EL FÉNIX OSCURO', texture: 'boss_darkphoenix', kind: 'lair', world: null, color: 0x6a3fd1 },
  { id: 'kraken', short: 'Kraken de Cristal', name: 'EL KRAKEN DE CRISTAL', texture: 'boss_kraken', kind: 'lair', world: null, color: 0x4dd0e1 },
  { id: 'skeletonKing', short: 'Rey Esqueleto', name: 'EL REY ESQUELETO', texture: 'boss_skeletonking', kind: 'lair', world: null, color: 0xcfd8dc },
  { id: 'meteorEater', short: 'Devorador de Meteoritos', name: 'EL DEVORADOR DE METEORITOS', texture: 'boss_meteoreater', kind: 'lair', world: null, color: 0xff8a3d },
];

/**
 * FICHAS de los seis jefes adicionales (agente `bosses`) para el álbum, el EndgameHub y la Torre:
 *   lair (nombre de su guarida), story, abilities[], phases[], legendaryPhases[], weaknesses[], difficulty (1-5),
 *   rewards[] (ids de cosmético exclusivo), music (tema propio).
 * Los jefes finales 9-12 llevan su ficha en la clase (`static info` en entities/bosses/v4/<id>.js);
 * `bossFile(id)` de entities/bosses/v4/index.js devuelve la ficha completa de cualquiera de los diez.
 */
export const LAIR_BOSS_INFO = {
  spiderQueen: {
    id: 'spiderQueen',
    lair: 'El Telar de Seda',
    story: 'En lo más hondo de las cuevas de cristal vive una reina muy presumida: lleva corona, teje sin parar y no soporta que nadie cruce su telar volando. Sus arañitas la adoran… y le remiendan la capa.',
    abilities: ['Teje telarañas por donde pasó tu último pájaro', 'Llama a sus arañitas, que la cuidan', 'Se cuelga de su hilo para esquivar los tiros rasos', 'Se envuelve en un capullo de seda'],
    phases: ['El telar', 'El nido', 'Furia de la reina'],
    legendaryPhases: ['El telar', 'El nido', 'Furia de la reina', 'Tormenta de seda'],
    weaknesses: ['Acertar a la primera quema una telaraña', 'Un acierto o un pájaro directo corta su hilo: se cae y queda aturdida', 'Las explosiones rompen telarañas y capullo', 'Sin arañitas no se cura'],
    difficulty: 3,
    rewards: ['ex4_spidertiara'],
    music: 'lair_spider',
  },
  colossus: {
    id: 'colossus',
    lair: 'La Fortaleza de Engranajes',
    story: 'Los gremlins ingenieros querían un robot que les hiciera los deberes. Les salió tan grande que no cabía por la puerta… y tan cabezota que ahora manda él en la fortaleza.',
    abilities: ['Brazo guardián: tapa el camino de tu último tiro', 'Puñetazo que aplasta estructuras', 'Cañones que levantan una muralla de chatarra', 'Escudo de energía', 'Rayo láser que barre el suelo'],
    phases: ['Blindaje completo', 'Cañones al rojo', 'Núcleo al descubierto'],
    legendaryPhases: ['Blindaje completo', 'Cañones al rojo', 'Núcleo al descubierto', 'Sobrecarga'],
    weaknesses: ['Cada parte rota le da un cortocircuito', 'Tras el láser se recalienta: golpes dobles', 'El núcleo del pecho en la última fase', 'Una racha de 3 desmonta brazo y cañones'],
    difficulty: 4,
    rewards: ['ex4_gearhat'],
    music: 'lair_colossus',
  },
  darkPhoenix: {
    id: 'darkPhoenix',
    lair: 'El Nido de Ceniza',
    story: 'Dicen que nadie ha vencido nunca al Fénix Oscuro. No es verdad: lo han vencido muchas veces… pero siempre vuelve a salir de sus cenizas, más brillante y de peor humor.',
    abilities: ['Planea y cambia de altura', 'Brasas que giran a su alrededor', 'Nubes de ceniza que frenan a tu pájaro', 'Renace una vez de sus cenizas', 'Llama sanadora y escudo de luz en su segunda vida'],
    phases: ['Alas de sombra', 'Lluvia de ceniza', 'Fénix renacido', 'Llama eterna'],
    legendaryPhases: ['Alas de sombra', 'Lluvia de ceniza', 'Fénix renacido', 'Llama eterna', 'Supernova'],
    weaknesses: ['Posado en su nido recibe más daño', 'Acertar a la primera apaga todas sus brasas', 'Golpéalo mientras prepara la llama sanadora para interrumpirla', 'Recién renacido está aturdido un turno'],
    difficulty: 4,
    rewards: ['ex4_phoenixcape'],
    music: 'lair_phoenix',
  },
  kraken: {
    id: 'kraken',
    lair: 'La Laguna de Cristal',
    story: 'En una laguna helada bajo las estrellas duerme un pulpo tan viejo que se ha vuelto de cristal. Es tímido: prefiere esconderse y dejar que sus tentáculos hablen por él. Si se los rompes todos, sale a ver qué pasa… muy mareado.',
    abilities: ['Se esconde y ataca con tentáculos de cristal', 'Los tentáculos salen por distintas partes del escenario', 'Tentáculo al acecho: tapa el camino de tu último tiro', 'Latigazo contra tus estructuras', 'Muro de cristal'],
    phases: ['Dos tentáculos', 'Marea de cristal', 'Abrazo del Kraken'],
    legendaryPhases: ['Dos tentáculos', 'Marea de cristal', 'Abrazo del Kraken', 'Maremoto'],
    weaknesses: ['Cada acierto rompe un tentáculo entero; si es a la primera, la chispa salta al siguiente', 'Sin tentáculos sale a la superficie, aturdido', 'En la superficie los pájaros le hacen más daño', 'Las explosiones quitan dos golpes a un tentáculo'],
    difficulty: 4,
    rewards: ['ex4_crystalscarf'],
    music: 'lair_kraken',
  },
  skeletonKing: {
    id: 'skeletonKing',
    lair: 'La Cripta del Rey',
    story: 'Fue rey hace tantísimo tiempo que ya nadie recuerda de qué. Él tampoco. Pero sigue llevando la corona, da órdenes a sus esqueletos y se enfada muchísimo cuando se le cae algún hueso.',
    abilities: ['Levanta esqueletos que le protegen', 'Apila barreras de huesos', 'Conjura orbes mágicos que se tragan tus rayos', 'Lanza los orbes: se vuelven esqueletos o reparan barreras', 'Se desmonta y se recompone'],
    phases: ['Guardia de huesos', 'Magia oscura', 'Rey sin trono'],
    legendaryPhases: ['Guardia de huesos', 'Magia oscura', 'Rey sin trono', 'Ejército de huesos'],
    weaknesses: ['Con menos de dos esqueletos los pájaros le hacen el doble', 'Un pájaro revienta un orbe de un golpe', 'Su corona (la cabeza) en la última fase', 'Una racha de 3 hace polvo orbes y barreras'],
    difficulty: 3,
    rewards: ['ex4_skullcrown'],
    music: 'lair_skeleton',
  },
  meteorEater: {
    id: 'meteorEater',
    lair: 'El Cinturón de Asteroides',
    story: 'Empezó siendo una piedrecita con hambre. Se comió un meteorito, luego otro, luego una luna pequeña… Ahora es un glotón del tamaño de una montaña que solo piensa en su próxima merienda.',
    abilities: ['Llama meteoritos y se los come para recuperar energía', 'Aliento de meteoritos: su ataque devastador, con dos cargas', 'Coraza de magma', 'Aspira para que los meteoritos lleguen antes', 'Escupe rocas para taparse'],
    phases: ['Hambre de meteoritos', 'Lluvia de meteoritos', 'Hambre voraz'],
    legendaryPhases: ['Hambre de meteoritos', 'Lluvia de meteoritos', 'Hambre voraz', 'Agujero negro'],
    weaknesses: ['Intercepta los meteoritos con tus pájaros: los trozos le hacen daño', 'Acertar a la primera frena un meteorito (una vez cada uno); una racha de 3 los pulveriza', 'Si le das mientras aspira, se atraganta', 'Sin meteoritos no tiene cargas para su aliento'],
    difficulty: 5,
    rewards: ['ex4_meteorpack'],
    music: 'lair_meteor',
  },
};

/** Ficha de un jefe adicional (o null) */
export function getLairBossInfo(id) {
  return LAIR_BOSS_INFO[id] || null;
}

export const ENDGAME_BOSS_IDS = ENDGAME_BOSSES.map((b) => b.id);
export const FINAL_BOSS_IDS = ENDGAME_BOSSES.filter((b) => b.kind === 'final').map((b) => b.id);
export const LAIR_BOSS_IDS = ENDGAME_BOSSES.filter((b) => b.kind === 'lair').map((b) => b.id);

export function getEndgameBoss(id) {
  return ENDGAME_BOSSES.find((b) => b.id === id) || null;
}

export default ENDGAME_BOSSES;
