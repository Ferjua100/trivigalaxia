// DATOS DEL ÁLBUM 4.0 (dueño: agente `album`). Solo datos y textos; la lógica está en progression/AlbumCatalog.js
// y la pantalla en scenes/AlbumScene.js.
//
//   ALBUM_SECTIONS        las seis secciones (+ «Premios»)
//   BIRD_EXTRA            rareza, apodo y curiosidad de cada pájaro (lo demás sale de data/birds.js)
//   ENEMY_KINDS           nombre del tipo de enemigo (categoría → texto)
//   ENEMY_EXTRA           lo que le faltaba a cada enemigo 1.0-3.0 para su ficha: habilidades, descripción, debilidad
//   BOSS_EXTRA            historia, habilidades, dificultad y mundo de los jefes 1.0-3.0 (los 4.0 traen su ficha:
//                         entities/bosses/v4 → bossFile(id))
//   WORLD_EXTRA           lema de cada mundo para su ficha
//   COSMETIC_CATEGORIES   categorías del filtro de cosméticos (sombreros, gafas, accesorios, capas, mochilas…)
//   ALBUM_COSMETICS       cosméticos EXCLUSIVOS del álbum (auras y disfraces de jefe); se registran aquí mismo
//   ALBUM_REWARDS         recompensas de colección reclamables (progression/AlbumCatalog.claimReward)
//
// Un premio: {cosmetic?, chest?: 'wood'|'silver'|'gold'|'epic'|'legend', coins?, gems?, fallbackCoins?}.
// `collection: true` = colección COMPLETA (además del premio, cuenta como colección: cofre de oro de chests-shop).

import { registerCosmetics } from './cosmetics.js';
import { SKIN4 } from '../ui/cosmetics/skins4.js';

export const ALBUM_SECTIONS = [
  { id: 'birds', name: 'Pájaros', icon: 'alb_birds', color: 0xff8a00, word: 'conseguidos' },
  { id: 'bestiary', name: 'Bestiario', icon: 'alb_bestiary', color: 0x7e57c2, word: 'descubiertos' },
  { id: 'bosses', name: 'Jefes', icon: 'alb_bosses', color: 0xc62828, word: 'derrotados' },
  { id: 'cosmetics', name: 'Cosméticos', icon: 'menu_custom', color: 0x3a8ee6, word: 'conseguidos' },
  { id: 'worlds', name: 'Mundos', icon: 'alb_worlds', color: 0x2e9e5b, word: 'completados' },
  { id: 'math', name: 'Matemáticas', icon: 'alb_math', color: 0x00897b, word: 'tablas dominadas' },
];
export const REWARDS_TAB = { id: 'rewards', name: 'Premios', icon: 'icon_trophy4', color: 0xd99a10 };

// ---------------------------------------------------------------------------
// Pájaros
// ---------------------------------------------------------------------------
export const BIRD_EXTRA = {
  red: { ability: 'Sin trucos: vuela recto y pega fuerte. El mejor para aprender a apuntar.', rarity: 'common', nick: 'El valiente', fact: 'Fue el primero en plantar cara a los gremlins. Nunca se rinde.' },
  yellow: { ability: 'Toca la pantalla en el aire y sale disparado como un rayo: atraviesa madera y cristal.', rarity: 'common', nick: 'El veloz', fact: 'Dice que es tan rápido que llega antes de salir.' },
  blue: { ability: 'Toca la pantalla en el aire y se divide en tres pájaros que se abren en abanico.', rarity: 'rare', nick: 'Los trillizos', fact: 'En realidad son tres hermanos que siempre viajan juntos: 1 × 3 = 3.' },
  black: { ability: 'Toca la pantalla (o espera a que choque) y explota: derriba piedra y todo lo que tenga cerca.', rarity: 'rare', nick: 'El explosivo', fact: 'Tiene muy mal despertar. Mejor no hacer ruido cerca de él.' },
  green: { ability: 'Toca la pantalla en el aire y da media vuelta como un bumerán para golpear por detrás.', rarity: 'rare', nick: 'El acróbata', fact: 'Aprendió a dar la vuelta en el aire persiguiendo su propia cola.' },
  gold: { ability: 'Toca la pantalla en el aire y suelta una onda dorada que arrasa bloques y enemigos.', rarity: 'legendary', nick: 'La leyenda dorada', fact: 'Cuentan que sus plumas son de oro de verdad. Nadie se ha atrevido a comprobarlo.' },
  ice: { rarity: 'epic', nick: 'La reina del frío', fact: 'Guarda helados debajo de las alas para el viaje.' },
  electric: { rarity: 'epic', nick: 'El relámpago', fact: 'Si lo acaricias te da calambre. ¡Avisado quedas!' },
  ninja: { rarity: 'epic', nick: 'El silencioso', fact: 'Entrena de noche. Por el día dice que solo estaba descansando los ojos.' },
  gravity: { rarity: 'epic', nick: 'El astrónomo', fact: 'Lleva un planeta pequeñito de mascota que da vueltas a su alrededor.' },
  meteor: { rarity: 'epic', nick: 'El bólido', fact: 'Cayó del cielo una noche de estrellas fugaces y decidió quedarse.' },
  phoenix: { rarity: 'legendary', nick: 'El inmortal', fact: 'Renace de sus cenizas. Lleva tantas vidas que ha perdido la cuenta.' },
};

export const STAT_LABELS = [
  { id: 'power', label: 'Fuerza', color: 0xff5a5f },
  { id: 'speed', label: 'Velocidad', color: 0x3a8ee6 },
  { id: 'special', label: 'Habilidad', color: 0x9c4dff },
];

// ---------------------------------------------------------------------------
// Bestiario
// ---------------------------------------------------------------------------
export const ENEMY_KINDS = {
  v1: 'Gremlin clásico',
  basico: 'Gremlin común',
  especial: 'Gremlin especial',
  sombras: 'Criatura de las sombras',
  galaxia: 'Invasor galáctico',
  exploracion: 'Gremlin explorador',
  defensivo: 'Gremlin defensor',
  abismo: 'Criatura del Abismo',
  dragones: 'Dragón',
  caos: 'Ser del Caos',
  cosmos: 'Guerrero del cosmos',
  encuentro: 'Encuentro especial',
  élite: 'Élite',
  esbirro: 'Esbirro',
};

export const RESISTANCE_LABELS = ['', 'Muy frágil', 'Frágil', 'Normal', 'Resistente', 'Durísimo'];

/** Lo que faltaba en las fichas de los enemigos 1.0-3.0 (los 4.0 ya traen `abilities` en sus datos) */
export const ENEMY_EXTRA = {
  basic: { abilities: ['Se esconde detrás de los bloques', 'Sale rodando con cualquier golpe'], description: 'Travieso y glotón: le encanta esconder los números. ¡Con un buen golpe sale rodando!', weakness: 'Cualquier pájaro o un bloque que le caiga encima.', world: 1 },
  bucket: { abilities: ['Cubo en la cabeza: aguanta más golpes'], description: 'Se pone un cubo en la cabeza porque cree que así nadie le ve. Aguanta más golpes.', weakness: 'Dos buenos golpes o una explosión cerca.', world: 1 },
  helmet: { abilities: ['Casco de caballero: el gremlin clásico más duro'], description: 'Lleva un casco de caballero y es el más duro de los gremlins. ¡Prueba con Bum!', weakness: 'Las explosiones y los bloques de piedra que le caen encima.', world: 2 },
  scout: { abilities: ['Salta de torre en torre entre disparos', 'Lo vigila todo con sus prismáticos'] },
  armored: { abilities: ['Escudo de acero: los golpes de frente rebotan'] },
  fast: { abilities: ['Corre de un lado a otro de su plataforma', 'Se para a tomar aire'] },
  giant: { abilities: ['Pisotón que hace temblar la torre', 'Muchísima vida'] },
  sneaky: { abilities: ['Se agacha detrás de los bloques', 'Agachado aguanta más'] },
  builder: { abilities: ['Repara las grietas de los bloques cercanos', 'Reconstruye un bloque roto una vez'] },
  squire: { abilities: ['Lanza una burbuja protectora a un compañero'] },
  explosive: { abilities: ['Un golpe fuerte enciende su mecha', 'Su explosión rompe bloques y derriba gremlins'] },
  flyer: { abilities: ['Vuela haciendo ondas por el cielo', 'Si aguanta un golpe, cae mareado'] },
  medic: { abilities: ['Onda verde que cura a los gremlins cercanos'] },
  mage: { abilities: ['Levanta muros mágicos que paran a los pájaros'] },
  thief: { abilities: ['Guarda en su saco monedas del nivel', 'Al vencerlo las devuelve con premio'] },
  camouflaged: { abilities: ['Aparece y desaparece', 'Escondido no recibe daño'] },
  multiplier: { abilities: ['Al vencerlo se divide en dos copias pequeñas: 1 × 2 = 2'] },
  freezer: { abilities: ['Bolas de nieve lentas que congelan un momento al pájaro'] },
  ghost: { abilities: ['Atraviesa paredes y torres', 'A ratos se vuelve transparente y nada le toca'] },
  skeleton: { abilities: ['Levanta vallas de hueso entre disparos', 'Desmontado, se vuelve a montar'] },
  bat: { abilities: ['Vuela en bandada dando vueltas', 'Piruetas en picado'] },
  darkknight: { abilities: ['Escudo de sombra mágico por delante', 'Carga hacia delante entre turnos'] },
  warlock: { abilities: ['Levanta muros de sombra', 'Teletransporta a sus amigos a otro escondite'] },
  robotscout: { abilities: ['Rueda hasta otro sitio entre disparos', 'Lo escanea todo con su ojo-cámara'] },
  alien: { abilities: ['Saltos enormes de torre en torre con gravedad baja'] },
  armoredrobot: { abilities: ['Placas de metal magnético: los golpes normales rebotan'] },
  drone: { abilities: ['Patrulla volando con sus cuatro hélices'] },
  giantalien: { abilities: ['Aura antigravedad que hace flotar a los pájaros', 'Al vencerlo se divide en dos alienígenas pequeños'] },
  mole: { abilities: ['Se esconde bajo tierra y asoma por otro montón', 'Dentro del túnel nadie puede tocarlo'] },
  thiefbat: { abilities: ['Roba monedas y tesoros del nivel', 'Se escapa con todo al cabo de unos turnos'] },
  chameleon: { abilities: ['Se disfraza del bloque al que se pega'] },
  spiderbot: { abilities: ['Sube y baja por su hilo', 'Colgada casi no nota los golpes'] },
  ironknight: { abilities: ['Escudo enorme: lo que llega de frente rebota'] },
  turtle: { abilities: ['Se mete en su caparazón de acero cuando ve venir un pájaro', 'Después se queda cansada'] },
  crystalgolem: { abilities: ['Pierde un trozo de cristal con cada golpe', 'Si descansa un turno, el cristal vuelve a crecer'] },
  shieldguard: { abilities: ['Cúpula azul que protege a los enemigos cercanos', 'A él no lo protege'] },
  dimmage: { abilities: ['Abre portales: lo que entra por el azul sale por el naranja'] },
  dupghost: { abilities: ['Crea copias de sí mismo y se esconde entre ellas'] },
  drillbot: { abilities: ['Excava un túnel y rompe una estructura desde abajo', 'Sale por otro sitio'] },
  jumper: { abilities: ['Salto enorme para esquivar al pájaro', 'Después se queda sin fuerzas'] },
  babydragon: { abilities: ['Bola de fuego que empuja al pájaro y quema la madera', 'Necesita un turno para recargar'] },
  iceshaman: { abilities: ['Convierte en hielo los bloques cercanos'] },
  golden: { abilities: ['Aparece de repente y huye enseguida', 'Suelta un saco de monedas'], rarity: 'legendary' },
  ogre: { abilities: ['Cae del cielo y se queda dormido', 'Al despertar da un pisotón que lo hace temblar todo'], rarity: 'epic' },
  chestguard: { abilities: ['Vigila un cofre y se lo lleva si tardas', 'Su capa mágica para el primer golpe'], rarity: 'epic' },
  runelock: { abilities: ['Su candado solo se abre con un pájaro concreto'], rarity: 'epic' },
  ambusher: { abilities: ['Se esconde dentro de las estructuras', 'Salta fuera si rompes su escondite'], rarity: 'rare' },
};

// ---------------------------------------------------------------------------
// Jefes 1.0-3.0
// ---------------------------------------------------------------------------
export const BOSS_EXTRA = {
  v1: {
    name: 'Rey Gremlin',
    world: 1,
    difficulty: 1,
    story: 'El primer gremlin que se puso una corona. Se cree el rey de los números, pero todavía cuenta con los dedos. Cada multiplicación que aciertas le lanza un rayo que le despeina.',
    abilities: ['Se esconde en lo alto de su fortaleza', 'Muchísima vida: solo los aciertos le hacen daño de verdad'],
    phases: ['El rey en su torre'],
    weaknesses: ['Cada multiplicación acertada es un rayo directo'],
  },
  king: {
    name: 'Rey de los Enemigos',
    world: 1,
    difficulty: 2,
    story: 'Cuando el Rey Gremlin perdió su primera batalla se fue a entrenar. Ha vuelto con una corona más brillante, escudos mágicos que giran y toda su guardia real.',
    abilities: ['Escudos reales que giran a su alrededor', 'Llama a la guardia real', 'Reconstruye su fortaleza', 'Pisotón real'],
    weaknesses: ['Dispara por el hueco entre sus escudos', 'Los aciertos seguidos le hacen el doble'],
  },
  golem: {
    name: 'Gólem de Piedra',
    world: 2,
    difficulty: 2,
    story: 'Los gremlins del desierto amontonaron piedras para hacerse un castillo. Les salió un gigante. Ahora uno de ellos vive dentro y lo maneja como si fuera un robot.',
    abilities: ['Armadura de piedra, pieza a pieza', 'Lanza rocas', 'Le vuelve a crecer la armadura', 'Terremoto'],
    weaknesses: ['Las explosiones rompen varias piezas a la vez', 'Con el núcleo al descubierto cada acierto cuenta doble'],
  },
  iceQueen: {
    name: 'Reina de Hielo',
    world: 3,
    difficulty: 3,
    story: 'Vive en un palacio de cristal en lo más alto de las montañas. No soporta el calor ni que le toquen sus muros de hielo recién pulidos.',
    abilities: ['Congela su castillo para hacerlo más duro', 'Levanta muros de hielo', 'Escudo de hielo en la tormenta final'],
    weaknesses: ['El fuego y las explosiones derriten sus muros', 'Una racha de aciertos rompe su escudo'],
  },
  robot: {
    name: 'Robot Destructor',
    world: 4,
    difficulty: 3,
    story: 'Lo construyeron para ordenar el reino… y él decidió que lo más ordenado era no dejar nada en pie. Tiene tres modos y una antena que no para de parpadear.',
    abilities: ['Rayo láser', 'Lanzamisiles', 'Imán gigante que desvía a los pájaros', 'Escudo de energía'],
    weaknesses: ['Su antena brillante', 'Chispa y las explosiones estropean su imán'],
  },
  lavaDragon: {
    name: 'Dragón de Lava',
    world: 5,
    difficulty: 3,
    story: 'Duerme dentro del volcán y se despierta de muy mal humor cuando alguien hace ruido. Vuela en círculos, escupe fuego… y luego necesita aterrizar a descansar.',
    abilities: ['Bolas de fuego', 'Lluvia de fuego', 'Vuela fuera de tu alcance'],
    weaknesses: ['Ataca cuando aterrice a descansar', 'El hielo de Escarcha le sienta fatal'],
  },
  shadowLord: {
    name: 'Señor de las Sombras',
    world: 6,
    difficulty: 4,
    story: 'Nadie sabe cuál es el de verdad: aparece, desaparece y deja copias oscuras por toda la isla. Solo la luz de tus aciertos consigue descubrirlo.',
    abilities: ['Se teletransporta', 'Copias oscuras para despistar', 'Oscuridad que tapa la fortaleza', 'Llama a sus esbirros'],
    weaknesses: ['El de verdad tiene un brillo dorado', 'Cada acierto ilumina la pantalla'],
  },
  shadowKing: {
    name: 'Rey de las Sombras',
    world: 7,
    difficulty: 4,
    story: 'El dueño del Reino de las Sombras. Su castillo es el más oscuro de todos y él, el más presumido: se vuelve invisible para que nadie le vea despeinado.',
    abilities: ['Se vuelve invisible', 'Muros de sombra', 'Invoca murciélagos y fantasmas', 'Escudo de magia oscura'],
    weaknesses: ['Una racha de 3 aciertos rompe su magia', 'Invisible deja un rastro de chispas'],
  },
  emperor: {
    name: 'Emperador Galáctico',
    world: 8,
    difficulty: 5,
    story: 'El gremlin más ambicioso del universo. Gobierna la Galaxia Multiplicadora desde un mech gigante con cúpula de cristal. Si cae él, cae todo su imperio.',
    abilities: ['Escudo alimentado por generadores', 'Rayos láser cruzados', 'Lluvia de meteoritos', 'Núcleo de energía'],
    weaknesses: ['Rompe sus generadores para quitarle el escudo', 'El núcleo expuesto en la última fase'],
  },
};

export const DIFFICULTY_LABELS = ['', 'Fácil', 'Normal', 'Difícil', 'Muy difícil', 'Legendaria'];

// ---------------------------------------------------------------------------
// Mundos
// ---------------------------------------------------------------------------
export const WORLD_EXTRA = {
  1: { motto: 'Donde empieza toda gran aventura.' },
  2: { motto: 'Arena, pirámides y un gigante de piedra.' },
  3: { motto: 'Hielo que resbala y cristales que brillan.' },
  4: { motto: 'Castillos, engranajes y un robot muy ordenado.' },
  5: { motto: 'Cuidado: aquí hasta las piedras queman.' },
  6: { motto: 'Solo para valientes de verdad.' },
  7: { motto: 'Fantasmas, murciélagos y castillos encantados.' },
  8: { motto: 'El último viaje de la primera campaña.' },
  9: { motto: 'Bajo tierra duermen los titanes.' },
  10: { motto: 'Fuego, tesoros y alas enormes.' },
  11: { motto: 'Aquí nada es lo que parece.' },
  12: { motto: 'El final del camino… entre las estrellas.' },
};

// ---------------------------------------------------------------------------
// Cosméticos: categorías del filtro
// ---------------------------------------------------------------------------
const CAPE_RE = /cape|capa|wings|alas/i;
export const COSMETIC_CATEGORIES = [
  { id: 'all', label: 'Todas', match: () => true },
  { id: 'hat', label: 'Sombreros', match: (c) => c.slot === 'hat' },
  { id: 'glasses', label: 'Gafas', match: (c) => c.slot === 'glasses' },
  { id: 'accessory', label: 'Accesorios', match: (c) => c.slot === 'face' || c.slot === 'neck' },
  { id: 'cape', label: 'Capas y alas', match: (c) => c.slot === 'back' && CAPE_RE.test(`${c.id} ${c.name}`) },
  { id: 'pack', label: 'Mochilas', match: (c) => c.slot === 'back' && !CAPE_RE.test(`${c.id} ${c.name}`) },
  { id: 'skin', label: 'Aspectos', match: (c) => c.slot === 'skin' },
  { id: 'trail', label: 'Estelas', match: (c) => c.slot === 'trail' },
  { id: 'impact', label: 'Impactos', match: (c) => c.slot === 'impact' },
  { id: 'aura', label: 'Animaciones', match: (c) => c.slot === 'aura' },
];
export const cosmeticCategory = (c) => COSMETIC_CATEGORIES.find((k) => k.id !== 'all' && k.match(c)) || COSMETIC_CATEGORIES[0];

export const RARITY_FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'common', label: 'Común' },
  { id: 'rare', label: 'Raro' },
  { id: 'epic', label: 'Épico' },
  { id: 'legendary', label: 'Legendario' },
];
export const STATE_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'owned', label: 'Conseguidos' },
  { id: 'missing', label: 'Por conseguir' },
];

// ---------------------------------------------------------------------------
// Cosméticos EXCLUSIVOS del álbum
// ---------------------------------------------------------------------------
// source 'album': NADIE los concede solo (CosmeticsSystem.checkExclusives solo conoce boss/world/collection/achievement)
const COL = (label) => ({ source: 'album', label });
const aura = (id, name, rarity, tex, label, description, color, a = {}) => ({
  id,
  slot: 'aura',
  name,
  rarity,
  price: null,
  exclusive: COL(label),
  color,
  description,
  texture: tex,
  aura: { tex, n: 3, radius: 1.5, tilt: 0.36, speed: 1.5, size: 0.55, spin: 0, ...a },
});

export const ALBUM_COSMETICS = [
  // bestiario de cada mundo → «cosmético especial»
  aura('aura_alb_w1', 'Aura de setas', 'rare', 'prop_mushroom', 'Álbum: bestiario del Bosque de las Tablas', 'Tres setas del bosque bailan a tu alrededor.', 0xe53935, { size: 0.6 }),
  aura('aura_alb_w2', 'Aura de cactus', 'rare', 'prop_cactus', 'Álbum: bestiario del Desierto Matemático', 'Cactus del desierto. Tranquilo: estos no pinchan.', 0x66bb6a, { size: 0.62 }),
  aura('aura_alb_w3', 'Aura de ventisca', 'rare', 'fx_snowflake', 'Álbum: bestiario de las Montañas de Cristal', 'Cinco copos de nieve que nunca se derriten.', 0xb3e5fc, { n: 5, size: 0.42, spin: 1.4, speed: 1.9 }),
  aura('aura_alb_w4', 'Aura de llaves', 'rare', 'obj_key', 'Álbum: bestiario del Reino de las Multiplicaciones', 'Las llaves del castillo giran contigo.', 0xffc93c, { size: 0.55, spin: 1 }),
  aura('aura_alb_w5', 'Aura de brasas', 'epic', 'fx_flame', 'Álbum: bestiario del Volcán de los Números', 'Cuatro llamitas del volcán te siguen sin quemarte.', 0xff6d00, { n: 4, size: 0.5, add: true, speed: 2.2 }),
  aura('aura_alb_w6', 'Aura de tesoros', 'epic', 'obj_gem_blue', 'Álbum: bestiario de la Isla de los Grandes Desafíos', 'Las joyas de la isla dan vueltas a tu alrededor.', 0x3a8ee6, { n: 4, size: 0.46, twinkle: true }),
  aura('aura_alb_w7', 'Aura de luciérnagas', 'epic', 'secret_fireflies', 'Álbum: bestiario del Reino de las Sombras', 'Un tarro de luciérnagas para no tener miedo a la oscuridad.', 0xc6ff00, { n: 2, size: 0.62, speed: 1.2 }),
  aura('aura_alb_w8', 'Aura de planetas', 'epic', 'obj_planet', 'Álbum: bestiario de la Galaxia Multiplicadora', 'Tu propio sistema solar de bolsillo.', 0x7c4dff, { n: 3, size: 0.6, spin: 0.6, speed: 1.1 }),
  aura('aura_alb_w9', 'Aura del Abismo', 'epic', 'obj_boomcrystal', 'Álbum: bestiario de El Abismo de los Titanes', 'Cristales del Abismo que laten con luz propia.', 0x26c6b0, { n: 3, size: 0.58, twinkle: true }),
  aura('aura_alb_w10', 'Aura de huevos de dragón', 'epic', 'obj_dragonegg', 'Álbum: bestiario de El Reino de los Dragones', 'Tres huevos de dragón. ¡A ver cuál se abre primero!', 0xff7043, { n: 3, size: 0.58 }),
  aura('aura_alb_w11', 'Aura de portales', 'legendary', 'obj_portal_magenta', 'Álbum: bestiario de La Dimensión del Caos', 'Dos portales del Caos giran sin parar.', 0xff2d95, { n: 2, size: 0.7, spin: 2.4, speed: 1.3, dust: [0xff2d95, 0x00e5ff] }),
  aura('aura_alb_w12', 'Aura de núcleos estelares', 'legendary', 'obj_starcore', 'Álbum: bestiario de El Universo Legendario', 'Corazones de estrella recién nacidos.', 0xffd54f, { n: 3, size: 0.6, twinkle: true, dust: [0xffffff, 0xfff59d, 0x80d8ff] }),
  aura('aura_alb_elite', 'Aura de cazador de élites', 'legendary', 'icon_medal_gold', 'Álbum: descubre a todos los élites', 'Las medallas de quien ha plantado cara a los diez élites.', 0xffc93c, { n: 3, size: 0.55, dust: [0xfff59d, 0xffffff] }),
  // colección de pájaros → «efecto legendario»
  aura('aura_alb_flock', 'Bandada legendaria', 'legendary', 'particle_feather', 'Álbum: consigue todos los pájaros', 'Un remolino de plumas doradas: toda la bandada vuela contigo.', 0xffc93c, { n: 6, size: 0.5, speed: 2.6, spin: 2.2, radius: 1.55, dust: [0xffd54f, 0xffffff, 0xff8a00] }),
  // todos los mundos → recompensa de colección
  aura('aura_alb_worlds', 'Aura de los doce mundos', 'legendary', 'obj_goldstar', 'Álbum: completa los doce mundos', 'Una estrella de oro por cada rincón del multiverso que has salvado.', 0xffd54f, { n: 4, size: 0.5, speed: 1.8, twinkle: true, dust: [0xffffff, 0xffd54f] }),
  // todos los jefes de un grupo → «skin exclusiva»: ¡disfraces de jefe!
  { id: 'skin_alb_king', slot: 'skin', look: 'boss_king', full: true, name: 'Disfraz de Rey Gremlin', rarity: 'legendary', price: null, exclusive: COL('Álbum: derrota a los nueve jefes de la primera campaña'), color: 0x7e57c2, trail: 0xffc93c, description: 'Con corona, capa y todo. ¡Los gremlins no sabrán a quién obedecer!' },
  { id: 'skin_alb_zerath', slot: 'skin', look: 'boss_zerath', full: true, name: 'Disfraz de Zerath', rarity: 'legendary', price: null, exclusive: COL('Álbum: derrota a los cuatro jefes finales legendarios'), color: 0x6a3fd1, trail: 0xb388ff, description: 'Una galaxia en la barriga y cara de pocos amigos. Solo es un disfraz… ¿o no?' },
  { id: 'skin_alb_meteor', slot: 'skin', look: 'boss_meteoreater', full: true, name: 'Disfraz de Devorador', rarity: 'legendary', price: null, exclusive: COL('Álbum: derrota a los seis jefes de las guaridas'), color: 0xff8a3d, trail: 0xffab40, description: 'Una roca con dientes que vuela como un meteorito. ¡Ñam!' },
];

// los disfraces usan el arte del jefe como aspecto completo (ui/cosmetics/skins4.js: tabla abierta SKIN4)
const DISGUISE = { blocks: ['hat', 'glasses', 'face', 'neck', 'back'], why: 'va disfrazado de jefe de la cabeza a los pies' };
Object.assign(SKIN4, {
  boss_king: SKIN4.boss_king || { fit: [0.5, 0.6, 0.4], head: [0.42, 0.12], eyes: [0.56, 0.38, 0.2], ...DISGUISE },
  boss_zerath: SKIN4.boss_zerath || { fit: [0.5, 0.52, 0.34], head: [0.5, 0.1], eyes: [0.55, 0.22, 0.2], ...DISGUISE, aura: { tex: 'fx_cos_spark', size: [0, 0.38], yoyo: true, life: 700, rate: 150, spread: 1.1, add: true, tints: [0xffffff, 0xb388ff, 0x80d8ff], alpha: [1, 0.2] } },
  boss_meteoreater: SKIN4.boss_meteoreater || { fit: [0.5, 0.52, 0.34], head: [0.5, 0.1], eyes: [0.5, 0.3, 0.2], ...DISGUISE, aura: { tex: 'fx_flame', size: [0.45, 0.1], life: 600, rate: 110, speedY: [-80, -35], spread: 0.8, add: true, alpha: [0.9, 0] } },
});

registerCosmetics(ALBUM_COSMETICS);
export const ALBUM_COSMETIC_IDS = ALBUM_COSMETICS.map((c) => c.id);

// ---------------------------------------------------------------------------
// Recompensas de colección
// ---------------------------------------------------------------------------
// goal.kind: 'birds' {n | all} · 'bestiary' {n | all} · 'bestiaryWorld' {world} · 'bestiaryElite' · 'bosses' {n} ·
//            'bossGroup' {group: 'c1' | 'final' | 'lair'} · 'cosmetics' {n} · 'worlds' {n | all} · 'math' {n} ·
//            'album' {pct}
const WORLD_NAMES = {
  1: 'Bosque de las Tablas',
  2: 'Desierto Matemático',
  3: 'Montañas de Cristal',
  4: 'Reino de las Multiplicaciones',
  5: 'Volcán de los Números',
  6: 'Isla de los Grandes Desafíos',
  7: 'El Reino de las Sombras',
  8: 'Galaxia Multiplicadora',
  9: 'El Abismo de los Titanes',
  10: 'El Reino de los Dragones',
  11: 'La Dimensión del Caos',
  12: 'El Universo Legendario',
};

const bestiaryWorld = (w) => ({
  id: `alb_bestiary_w${w}`,
  section: 'bestiary',
  name: `Bestiario: ${WORLD_NAMES[w]}`,
  text: `Descubre a todos los enemigos del mundo ${w}`,
  goal: { kind: 'bestiaryWorld', world: w },
  reward: { cosmetic: `aura_alb_w${w}`, gems: w >= 9 ? 15 : 8, fallbackCoins: 300 },
  collection: true,
  endgame: w >= 9, // no se enseña hasta abrir el Endgame (sin spoilers)
});

export const ALBUM_REWARDS = [
  // pájaros
  { id: 'alb_birds_4', section: 'birds', name: 'Primeros amigos', text: 'Consigue 4 pájaros', goal: { kind: 'birds', n: 4 }, reward: { chest: 'wood', coins: 100 } },
  { id: 'alb_birds_8', section: 'birds', name: 'Bandada en marcha', text: 'Consigue 8 pájaros', goal: { kind: 'birds', n: 8 }, reward: { chest: 'silver', gems: 10 } },
  { id: 'alb_birds_all', section: 'birds', name: 'Colección de pájaros', text: 'Consigue TODOS los pájaros, también el secreto', goal: { kind: 'birds' }, reward: { cosmetic: 'aura_alb_flock', gems: 40, fallbackCoins: 800 }, collection: true },
  // bestiario
  { id: 'alb_bestiary_10', section: 'bestiary', name: 'Cuaderno de campo', text: 'Descubre 10 enemigos', goal: { kind: 'bestiary', n: 10 }, reward: { chest: 'wood', coins: 100 } },
  { id: 'alb_bestiary_30', section: 'bestiary', name: 'Naturalista', text: 'Descubre 30 enemigos', goal: { kind: 'bestiary', n: 30 }, reward: { chest: 'silver', coins: 200 } },
  { id: 'alb_bestiary_60', section: 'bestiary', name: 'Gran zoólogo', text: 'Descubre 60 enemigos', goal: { kind: 'bestiary', n: 60 }, reward: { chest: 'epic', gems: 15 } },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(bestiaryWorld),
  { id: 'alb_bestiary_elite', section: 'bestiary', name: 'Bestiario: élites', text: 'Descubre a los diez élites', goal: { kind: 'bestiaryElite' }, reward: { cosmetic: 'aura_alb_elite', gems: 20, fallbackCoins: 500 }, collection: true, endgame: true },
  { id: 'alb_bestiary_all', section: 'bestiary', name: 'Bestiario completo', text: 'Descubre TODOS los enemigos', goal: { kind: 'bestiary' }, reward: { chest: 'legend', gems: 50, coins: 1000 } },
  // jefes
  { id: 'alb_bosses_1', section: 'bosses', name: 'Primer jefe', text: 'Derrota a un jefe', goal: { kind: 'bosses', n: 1 }, reward: { chest: 'wood', coins: 100 } },
  { id: 'alb_bosses_5', section: 'bosses', name: 'Rompejefes', text: 'Derrota a 5 jefes distintos', goal: { kind: 'bosses', n: 5 }, reward: { chest: 'silver', gems: 10 } },
  { id: 'alb_bosses_c1', section: 'bosses', name: 'Jefes de la primera campaña', text: 'Derrota a los nueve jefes de los mundos 1 a 8', goal: { kind: 'bossGroup', group: 'c1' }, reward: { cosmetic: 'skin_alb_king', gems: 30, fallbackCoins: 800 }, collection: true },
  { id: 'alb_bosses_final', section: 'bosses', name: 'Jefes finales legendarios', text: 'Derrota a Kronos, Ignar, Zerath y Astrion', goal: { kind: 'bossGroup', group: 'final' }, reward: { cosmetic: 'skin_alb_zerath', gems: 50, fallbackCoins: 1200 }, collection: true, endgame: true },
  { id: 'alb_bosses_lair', section: 'bosses', name: 'Jefes de las guaridas', text: 'Derrota a los seis jefes adicionales', goal: { kind: 'bossGroup', group: 'lair' }, reward: { cosmetic: 'skin_alb_meteor', gems: 40, fallbackCoins: 1000 }, collection: true, endgame: true },
  // cosméticos
  { id: 'alb_cosmetics_10', section: 'cosmetics', name: 'Con estilo', text: 'Reúne 10 cosméticos', goal: { kind: 'cosmetics', n: 10 }, reward: { chest: 'wood', coins: 150 } },
  { id: 'alb_cosmetics_40', section: 'cosmetics', name: 'Fondo de armario', text: 'Reúne 40 cosméticos', goal: { kind: 'cosmetics', n: 40 }, reward: { chest: 'silver', gems: 15 } },
  { id: 'alb_cosmetics_80', section: 'cosmetics', name: 'Pasarela de moda', text: 'Reúne 80 cosméticos', goal: { kind: 'cosmetics', n: 80 }, reward: { chest: 'epic', gems: 25 } },
  { id: 'alb_cosmetics_130', section: 'cosmetics', name: 'Coleccionista supremo', text: 'Reúne 130 cosméticos', goal: { kind: 'cosmetics', n: 130 }, reward: { chest: 'legend', gems: 50 } },
  // mundos
  { id: 'alb_worlds_2', section: 'worlds', name: 'Trotamundos', text: 'Completa 2 mundos', goal: { kind: 'worlds', n: 2 }, reward: { chest: 'wood', coins: 150 } },
  { id: 'alb_worlds_4', section: 'worlds', name: 'Medio camino', text: 'Completa 4 mundos', goal: { kind: 'worlds', n: 4 }, reward: { chest: 'silver', gems: 10 } },
  { id: 'alb_worlds_10', section: 'worlds', name: 'Héroe de dos campañas', text: 'Completa 10 mundos', goal: { kind: 'worlds', n: 10 }, reward: { chest: 'epic', gems: 30 } },
  { id: 'alb_worlds_all', section: 'worlds', name: 'Colección de mundos', text: 'Completa los doce mundos', goal: { kind: 'worlds' }, reward: { cosmetic: 'aura_alb_worlds', chest: 'legend', gems: 80, coins: 2000, fallbackCoins: 1000 }, collection: true },
  // matemáticas
  { id: 'alb_math_1', section: 'math', name: 'Mi primera tabla', text: 'Domina una tabla de multiplicar', goal: { kind: 'math', n: 1 }, reward: { chest: 'wood', coins: 150 } },
  { id: 'alb_math_4', section: 'math', name: 'Cuatro tablas', text: 'Domina 4 tablas', goal: { kind: 'math', n: 4 }, reward: { chest: 'silver', gems: 15 } },
  { id: 'alb_math_8', section: 'math', name: 'Ocho tablas', text: 'Domina 8 tablas', goal: { kind: 'math', n: 8 }, reward: { chest: 'epic', gems: 30 } },
  { id: 'alb_math_all', section: 'math', name: 'Todas las tablas', text: 'Domina las tablas del 2 al 12', goal: { kind: 'math', n: 11 }, reward: { chest: 'legend', gems: 60, coins: 1500 } },
  // álbum entero
  { id: 'alb_total_25', section: 'album', name: 'Álbum al 25 %', text: 'Completa una cuarta parte del álbum', goal: { kind: 'album', pct: 25 }, reward: { chest: 'silver', coins: 200 } },
  { id: 'alb_total_50', section: 'album', name: 'Álbum al 50 %', text: 'Completa la mitad del álbum', goal: { kind: 'album', pct: 50 }, reward: { chest: 'gold', gems: 20 } },
  { id: 'alb_total_75', section: 'album', name: 'Álbum al 75 %', text: 'Completa tres cuartas partes del álbum', goal: { kind: 'album', pct: 75 }, reward: { chest: 'epic', gems: 40 } },
  { id: 'alb_total_100', section: 'album', name: 'Álbum completo', text: 'Completa el álbum al 100 %', goal: { kind: 'album', pct: 100 }, reward: { chest: 'legend', gems: 100, coins: 3000 } },
];

export const getAlbumReward = (id) => ALBUM_REWARDS.find((r) => r.id === id) || null;

export default ALBUM_SECTIONS;
