// COSMÉTICOS 4.0 (más de 60 nuevos). Dueño: agente `cosmetics`. data/cosmetics.js fusiona esta lista en el catálogo.
// Este archivo NO importa nada de data/cosmetics.js (así no hay ciclos): solo datos.
//
// Item (docs/V4_SPEC.md §2):
//   { id, slot, name, description, rarity: 'common'|'rare'|'epic'|'legendary',
//     price: {coins} | null,  exclusive: {source, label, req?} | null,
//     texture (clave de arte; sombreros y accesorios se dibujan SOBRE el pájaro), fx (estelas/impactos), color,
//     placement?: {at: 'head'|'eyes'|'eye'|'neck'|'back'|'center', w, origin: [x, y], ox, oy, rot, behind, flip, glass},
//     anim?: 'flap' (alas) | 'cape' (capas) | 'float' (flota) | 'sway' (se mece) | 'jet' (cohete) | 'pulse' | 'spin',
//     covers?: ['glasses', 'face']   ranuras que esta pieza TAPA (casco cerrado) → ui/cosmetics/compat.js,
//     look?: 'skin4_x'               aspecto completo: sustituye el sprite del pájaro (ui/cosmetics/skins4.js),
//     aura?: {…}                     ranura 'aura': objetos que giran alrededor del pájaro (ui/CosmeticRenderer.js) }
// Ranuras: hat · glasses · face · neck · back · skin · trail · impact · aura.
// Ids = clave de arte: hat4_* (12) · acc4_* (12: laser/starglasses/monocle → 'glasses'; moustache/antennae/headphones
//   → 'face' (como los auriculares de la 3.0); firescarf → 'neck'; rocketpack/alas/capas → 'back') · skin4_* (12 + 6) ·
//   trail4_* (10 + 1) · impact4_* (8 + 1) · aura4_* (3) · ex4_* (12 exclusivos del endgame).
//
// EXCLUSIVOS (price: null). `exclusive.req` es comprobable por systems/CosmeticsSystem.checkExclusives, que los concede
// solo; cualquier otro agente puede adelantarse con data/cosmetics.own(id) (no se duplica):
//   {kind: 'boss', id}          jefe vencido (álbum / guaridas / colección)        → jefes finales y guaridas
//   {kind: 'world', id}         mundo completado                                   {kind: 'ascended', id} mundo ascendido completo
//   {kind: 'worlds2', n}        mundos de la segunda campaña completados           {kind: 'tower', floor} mejor piso de la Torre
//   {kind: 'survival', wave}    mejor oleada                                       {kind: 'rank', id} rango alcanzado (o superior)
//   source 'chest'              solo sale en cofres (progression/Chests.js lo sortea por rareza)

const P = (coins) => ({ coins });
const END = (req, label) => ({ source: 'endgame', req, label });

// ---------------------------------------------------------------------------
// 12 sombreros
// ---------------------------------------------------------------------------
const HATS = [
  { id: 'hat4_crystal', name: 'Corona de cristal', rarity: 'epic', price: P(900), color: 0x9fe3ff, description: 'Cristales que brillan con todos los colores.', placement: { at: 'head', w: 1.4, origin: [0.5, 0.86], ox: 0.05, oy: 0.14 } },
  { id: 'hat4_dragon', name: 'Casco de dragón', rarity: 'epic', price: P(1000), color: 0x26a69a, description: 'Una cabeza de dragón con cuernos. ¡Grrr!', placement: { at: 'head', w: 1.9, origin: [0.42, 0.78], ox: -0.1, oy: 0.2, flip: true } },
  { id: 'hat4_pirate', name: 'Sombrero pirata legendario', rarity: 'legendary', price: P(1500), color: 0x2b2d42, description: 'El del capitán más temido de los siete mares, con plumas.', placement: { at: 'head', w: 1.9, origin: [0.42, 0.84], oy: 0.16 }, anim: 'sway' },
  { id: 'hat4_astro', name: 'Gorro de astronauta', rarity: 'rare', price: P(550), color: 0xe8f1ff, description: 'Casco blanco con cristal para pasear por la Luna.', placement: { at: 'center', w: 2.75, origin: [0.5, 0.52], ox: 0.08, oy: -0.12, behind: true, glass: 0.32, flip: true } },
  { id: 'hat4_darkwizard', name: 'Sombrero de mago oscuro', rarity: 'rare', price: P(500), color: 0x4a3b6b, description: 'Con luna, estrellas y la punta torcida.', placement: { at: 'head', w: 1.85, origin: [0.44, 0.8], oy: 0.14 }, anim: 'sway' },
  { id: 'hat4_ice', name: 'Corona de hielo', rarity: 'epic', price: P(900), color: 0xb3e5fc, description: 'Picos de hielo que nunca se derriten.', placement: { at: 'head', w: 1.35, origin: [0.5, 0.88], ox: 0.05, oy: 0.14 } },
  { id: 'hat4_goldknight', name: 'Casco de caballero dorado', rarity: 'legendary', price: P(1700), color: 0xffc93c, description: 'Oro macizo y un gran penacho blanco. Tapa toda la cara.', placement: { at: 'eyes', w: 1.85, origin: [0.6, 0.6], ox: -0.12, oy: -0.08, flip: true }, covers: ['glasses', 'face'], anim: 'sway' },
  { id: 'hat4_explorer', name: 'Sombrero de explorador intrépido', rarity: 'common', price: P(250), color: 0x8d5a2b, description: 'De cuero, para buscar tesoros perdidos.', placement: { at: 'head', w: 1.9, origin: [0.5, 0.74], oy: 0.16 } },
  { id: 'hat4_detective', name: 'Gorro de detective', rarity: 'common', price: P(260), color: 0x616161, description: 'Con lupa incluida para encontrar pistas.', placement: { at: 'head', w: 1.7, origin: [0.46, 0.74], oy: 0.14, flip: true } },
  { id: 'hat4_mushroom', name: 'Sombrero de champiñón', rarity: 'common', price: P(220), color: 0xe53935, description: 'Rojo con lunares blancos. ¡Qué gracioso!', placement: { at: 'head', w: 1.65, origin: [0.5, 0.7], oy: 0.12 } },
  { id: 'hat4_future', name: 'Casco futurista', rarity: 'epic', price: P(1000), color: 0x00e5ff, description: 'Luces de neón y visor oscuro. Tapa toda la cara.', placement: { at: 'eyes', w: 1.85, origin: [0.58, 0.52], ox: -0.1, oy: -0.16, flip: true }, covers: ['glasses', 'face'] },
  { id: 'hat4_galactic', name: 'Corona galáctica', rarity: 'legendary', price: P(2000), color: 0x5e6bff, description: 'Un trozo de galaxia con su propio planeta.', placement: { at: 'head', w: 1.45, origin: [0.5, 0.9], ox: 0.05, oy: 0.14 }, anim: 'float' },
].map((h) => ({ ...h, slot: 'hat', texture: h.id }));

// ---------------------------------------------------------------------------
// 12 gafas y accesorios
// ---------------------------------------------------------------------------
const WINGS = { at: 'center', w: 3.1, origin: [0.5, 0.62], behind: true, ox: -0.12, oy: -0.2 };
const ACCESSORIES = [
  { id: 'acc4_laser', slot: 'glasses', name: 'Gafas láser', rarity: 'rare', price: P(450), color: 0xff1744, description: 'Un visor rojo que lo ve todo.', placement: { at: 'eyes', w: 1.45, origin: [0.46, 0.45] } },
  { id: 'acc4_starglasses', slot: 'glasses', name: 'Gafas de estrella', rarity: 'common', price: P(240), color: 0xffd54f, description: 'Dos estrellas amarillas para una estrella.', placement: { at: 'eyes', w: 1.45, origin: [0.5, 0.5] } },
  { id: 'acc4_monocle', slot: 'glasses', name: 'Monóculo dorado', rarity: 'rare', price: P(420), color: 0xffc93c, description: 'Con cadenita de oro. Elegantísimo.', placement: { at: 'eye', w: 0.66, origin: [0.38, 0.27] } },
  { id: 'acc4_antennae', slot: 'face', name: 'Antenas alienígenas', rarity: 'common', price: P(260), color: 0x66bb6a, description: 'Antenas verdes que se mueven solas.', placement: { at: 'head', w: 1.55, origin: [0.5, 0.74], oy: 0.2 }, anim: 'sway', head: true },
  { id: 'acc4_headphones', slot: 'face', name: 'Auriculares gamer', rarity: 'rare', price: P(480), color: 0x00e676, description: 'Con luces y micrófono para jugar en equipo.', placement: { at: 'head', w: 2.0, origin: [0.5, 0.17], ox: 0.04, oy: -0.04 }, anim: 'pulse', head: true },
  { id: 'acc4_moustache', slot: 'face', name: 'Bigote', rarity: 'common', price: P(200), color: 0x8d5a2b, description: 'Un bigotazo con las puntas rizadas.', placement: { at: 'eyes', w: 1.05, origin: [0.5, 0.5], ox: 0.16, oy: 0.36 } },
  { id: 'acc4_firescarf', slot: 'neck', name: 'Bufanda de llamas', rarity: 'epic', price: P(800), color: 0xff6d00, description: 'Abriga muchísimo: ¡está hecha de llamas!', placement: { at: 'neck', w: 1.15, origin: [0.42, 0.2], ox: -0.1, oy: 0.08 }, anim: 'sway' },
  { id: 'acc4_rocketpack', slot: 'back', name: 'Mochila cohete', rarity: 'epic', price: P(950), color: 0xff7043, description: 'Un cohete a la espalda. ¡Tres, dos, uno…!', placement: { at: 'back', w: 1.0, origin: [0.62, 0.45], behind: true, ox: 0.02, oy: -0.1, rot: -0.25 }, anim: 'jet' },
  { id: 'acc4_angelwings', slot: 'back', name: 'Alas de ángel', rarity: 'epic', price: P(1100), color: 0xe3f2fd, description: 'Alas blancas y suaves que aletean al volar.', placement: WINGS, anim: 'flap' },
  { id: 'acc4_demonwings', slot: 'back', name: 'Alas demoníacas', rarity: 'epic', price: P(1100), color: 0xb71c1c, description: 'Alas rojas de murciélago. Dan un poco de miedo.', placement: { ...WINGS, w: 3.2 }, anim: 'flap' },
  { id: 'acc4_royalcape', slot: 'back', name: 'Capa real', rarity: 'legendary', price: P(1600), color: 0xc62828, description: 'Terciopelo rojo con piel blanca, como la de un rey.', placement: { at: 'center', w: 2.7, origin: [0.5, 0.3], behind: true, ox: -0.3, oy: -0.2, rot: 0.22 }, anim: 'cape' },
  { id: 'acc4_herocape', slot: 'back', name: 'Capa de superhéroe estelar', rarity: 'rare', price: P(600), color: 0x1e88e5, description: 'Azul, con una estrella dorada. ¡Al rescate!', placement: { at: 'center', w: 2.45, origin: [0.5, 0.2], behind: true, ox: -0.36, oy: -0.38, rot: 0.3 }, anim: 'cape' },
].map((a) => ({ ...a, group: 'accessory', texture: a.id }));

// ---------------------------------------------------------------------------
// 12 aspectos completos (sustituyen el sprite del pájaro; conserva su habilidad)
// ---------------------------------------------------------------------------
const SKINS = [
  { id: 'skin4_samurai', name: 'Pájaro samurái', rarity: 'epic', price: P(1200), color: 0xc62828, trail: 0xffc93c, description: 'Armadura roja y casco con cuernos dorados.' },
  { id: 'skin4_astronaut', name: 'Pájaro astronauta', rarity: 'epic', price: P(1100), color: 0xe8f1ff, trail: 0xb3e5fc, description: 'Con traje espacial y casco de cristal.' },
  { id: 'skin4_vampire', name: 'Pájaro vampiro', rarity: 'rare', price: P(700), color: 0x7b1fa2, trail: 0xb71c1c, description: 'Capa negra y dos colmillitos. ¡Solo muerde manzanas!' },
  { id: 'skin4_pharaoh', name: 'Pájaro faraón', rarity: 'epic', price: P(1200), color: 0xffc93c, trail: 0x1e88e5, description: 'El rey de las pirámides, de oro y azul.' },
  { id: 'skin4_knight', name: 'Pájaro caballero', rarity: 'rare', price: P(750), color: 0xb0bec5, trail: 0xe53935, description: 'Armadura de acero y penacho rojo.' },
  { id: 'skin4_dragon', name: 'Pájaro dragón', rarity: 'epic', price: P(1300), color: 0x43a047, trail: 0x9ccc65, description: 'Escamas verdes, cuernos y alitas de dragón.' },
  { id: 'skin4_robot', name: 'Pájaro robot', rarity: 'rare', price: P(800), color: 0x90a4ae, trail: 0x80deea, description: 'Todo de metal, con sirena y ojos de luz.' },
  { id: 'skin4_rainbow', name: 'Pájaro arcoíris', rarity: 'epic', price: P(1000), color: 0xff5a8a, trail: 0x69f0ae, description: 'Plumas de todos los colores del arcoíris.' },
  { id: 'skin4_ghost', name: 'Pájaro espectro', rarity: 'rare', price: P(650), color: 0xdcecff, trail: 0xffffff, description: 'Blanco, transparente y con ojos que brillan. ¡Buuu!' },
  { id: 'skin4_gold', name: 'Pájaro de oro', rarity: 'legendary', price: P(2200), color: 0xffc93c, trail: 0xffe082, description: 'Una estatua de oro puro que vuela.' },
  { id: 'skin4_diamond', name: 'Pájaro de diamante', rarity: 'legendary', price: P(2600), color: 0xe1f5fe, trail: 0xffffff, description: 'Tallado en un diamante gigante. Deslumbra.' },
  { id: 'skin4_cosmic', name: 'Pájaro cósmico', rarity: 'legendary', price: P(2400), color: 0x283593, trail: 0xb388ff, description: 'Lleva nebulosas y galaxias en las plumas.' },
].map((s) => ({ ...s, slot: 'skin', look: s.id, texture: s.id, full: true }));

// ---------------------------------------------------------------------------
// 10 estelas (partículas fx4_*; cada una con su forma y movimiento: ui/cosmetics/effects4.js)
// ---------------------------------------------------------------------------
const TRAILS = [
  { id: 'trail4_blueflame', fx: 'blueflame4', icon: 'fx4_blueflame', name: 'Fuego azul', rarity: 'rare', price: P(420), color: 0x29b6f6, description: 'Llamas azules que suben como velas.' },
  { id: 'trail4_purpleflame', fx: 'purpleflame4', icon: 'fx4_purpleflame', name: 'Llamas moradas', rarity: 'rare', price: P(450), color: 0xab47bc, description: 'Dos hileras de llamas moradas que se trenzan.' },
  { id: 'trail4_bolt', fx: 'bolt4', icon: 'fx4_bolt', name: 'Relámpagos', rarity: 'epic', price: P(700), color: 0xffee58, description: 'Un rayo en zigzag te persigue por el aire.' },
  { id: 'trail4_rainbow', fx: 'rainbow4', icon: 'fx4_rainbow', name: 'Arcoíris', rarity: 'epic', price: P(800), color: 0xff5a8a, description: 'Pintas una cinta de arcoíris en el cielo.' },
  { id: 'trail4_star', fx: 'star4', icon: 'fx4_star', name: 'Estrellas doradas', rarity: 'common', price: P(260), color: 0xffd54f, description: 'Estrellas que saltan y caen girando.' },
  { id: 'trail4_smoke', fx: 'smoke4', icon: 'fx4_smoke', name: 'Humo oscuro', rarity: 'common', price: P(240), color: 0x455a64, description: 'Nubes de humo negro que crecen y se deshacen.' },
  { id: 'trail4_cosmic', fx: 'cosmic4', icon: 'fx4_cosmic', launch: true, name: 'Energía cósmica', rarity: 'legendary', price: P(1500), color: 0x7c4dff, description: 'Pequeñas galaxias giran a tu alrededor.' },
  { id: 'trail4_bubble', fx: 'bubble4', icon: 'fx4_bubble', name: 'Burbujas', rarity: 'common', price: P(220), color: 0xb3e5fc, description: 'Pompas que suben, se hinchan y explotan.' },
  { id: 'trail4_crystal', fx: 'crystal4', icon: 'fx4_crystal', name: 'Estela de cristales', rarity: 'rare', price: P(480), color: 0xb39ddb, description: 'Cristales de colores que caen brillando.' },
  { id: 'trail4_meteor', fx: 'meteor4', icon: 'fx4_meteor', name: 'Meteoritos', rarity: 'epic', price: P(750), color: 0xff7043, description: 'Meteoritos ardientes salen disparados hacia atrás.' },
].map((t) => ({ ...t, slot: 'trail' }));

// ---------------------------------------------------------------------------
// 8 efectos de impacto
// ---------------------------------------------------------------------------
const IMPACTS = [
  { id: 'impact4_starburst', fx: 'starburst4', icon: 'fx4_star', name: 'Explosión de estrellas', rarity: 'common', price: P(280), color: 0xffd54f, description: 'Un montón de estrellas salen en todas direcciones.' },
  { id: 'impact4_firewave', fx: 'firewave4', icon: 'fx4_blueflame', name: 'Onda de fuego', rarity: 'rare', price: P(480), color: 0xff6d00, description: 'Un anillo de llamas que se abre desde el golpe.' },
  { id: 'impact4_storm', fx: 'storm4', icon: 'fx4_bolt', name: 'Tormenta eléctrica', rarity: 'epic', price: P(750), color: 0xffee58, description: 'Aparece una nube negra y caen tres rayos.' },
  { id: 'impact4_ice', fx: 'ice4', icon: 'fx4_ice', name: 'Explosión de hielo', rarity: 'rare', price: P(460), color: 0x81d4fa, description: 'Picos de hielo y copos de nieve por todas partes.' },
  { id: 'impact4_coins', fx: 'coins4', icon: 'fx4_coin', name: 'Lluvia de monedas', rarity: 'epic', price: P(800), color: 0xffc107, description: 'Una fuente de monedas brillantes. Son de adorno: no se pueden gastar.' },
  { id: 'impact4_portal', fx: 'portal4', icon: 'fx4_cosmic', name: 'Portal dimensional', rarity: 'legendary', price: P(1600), color: 0x7c4dff, description: 'Se abre un portal que lo absorbe todo y se cierra de golpe.' },
  { id: 'impact4_rainbow', fx: 'rainbowburst4', icon: 'fx4_rainbow', name: 'Explosión arcoíris', rarity: 'epic', price: P(780), color: 0xff5a8a, description: 'Seis ondas, una de cada color del arcoíris.' },
  { id: 'impact4_crystal', fx: 'crystalburst4', icon: 'fx4_crystal', name: 'Fragmentos de cristal', rarity: 'rare', price: P(500), color: 0xb39ddb, description: 'El golpe estalla en trozos de cristal.' },
].map((t) => ({ ...t, slot: 'impact' }));

// ---------------------------------------------------------------------------
// Auras («animaciones especiales»): objetos que giran alrededor del pájaro, también en vuelo
// ---------------------------------------------------------------------------
const AURAS = [
  { id: 'aura4_snow', name: 'Aura de nieve', rarity: 'rare', price: P(520), color: 0xb3e5fc, description: 'Tres copos de nieve dan vueltas a tu alrededor.', aura: { tex: 'fx4_ice', n: 3, radius: 1.45, tilt: 0.38, speed: 1.6, size: 0.5, spin: 1.2 } },
  { id: 'aura4_stars', name: 'Aura de estrellas', rarity: 'epic', price: null, exclusive: { source: 'rank', req: { kind: 'rank', id: 'gold' }, label: 'Consigue 3 alas del Multiverso' }, color: 0xffd54f, description: 'Cuatro estrellas doradas te siguen a todas partes.', aura: { tex: 'fx4_star', n: 4, radius: 1.5, tilt: 0.34, speed: 2.1, size: 0.52, spin: 0, add: false, twinkle: true } },
  { id: 'aura4_cosmic', name: 'Aura del universo', rarity: 'legendary', price: null, exclusive: END({ kind: 'ascended', n: 4 }, 'Completa los cuatro mundos ascendidos'), color: 0x7c4dff, description: 'Dos galaxias y sus estrellas giran en órbita contigo.', aura: { tex: 'fx4_cosmic', n: 2, radius: 1.6, tilt: 0.3, speed: 1.2, size: 0.85, spin: 3, dust: [0xffffff, 0xb388ff, 0x80d8ff] } },
].map((a) => ({ ...a, slot: 'aura', texture: a.aura.tex }));

// ---------------------------------------------------------------------------
// EXCLUSIVOS DEL ENDGAME (no se compran): 12 piezas ex4_*, 6 aspectos, una estela y un impacto
// ---------------------------------------------------------------------------
const EXCLUSIVES = [
  // jefes finales de la segunda campaña
  { id: 'ex4_titancrown', slot: 'hat', name: 'Corona de titán', rarity: 'legendary', exclusive: END({ kind: 'boss', id: 'kronos' }, 'Derrota a Kronos, el Titán de Piedra'), color: 0x26c6b0, description: 'Piedra del Abismo con cristales que laten.', placement: { at: 'head', w: 1.6, origin: [0.5, 0.74], ox: 0.05, oy: 0.14 } },
  { id: 'ex4_dragoncrown', slot: 'hat', name: 'Corona del dragón', rarity: 'legendary', exclusive: END({ kind: 'boss', id: 'ignar' }, 'Derrota a Ignar, el Dragón Eterno'), color: 0xffc93c, description: 'Oro forjado en lava, con los cuernos de Ignar.', placement: { at: 'head', w: 1.55, origin: [0.5, 0.86], ox: 0.05, oy: 0.16 } },
  { id: 'ex4_chaoscrown', slot: 'hat', name: 'Corona del caos', rarity: 'legendary', exclusive: END({ kind: 'boss', id: 'zerath' }, 'Derrota a Zerath, el Devorador de Mundos'), color: 0xff2d95, description: 'Un anillo de cristales que flota y gira sobre tu cabeza.', placement: { at: 'head', w: 1.6, origin: [0.5, 0.72], ox: 0.05, oy: -0.04 }, anim: 'float' },
  { id: 'ex4_starcrown', slot: 'hat', name: 'Corona de las estrellas', rarity: 'legendary', exclusive: END({ kind: 'boss', id: 'astrion' }, 'Derrota a Astrion, el Dios de las Estrellas'), color: 0xffd54f, description: 'La corona del dios de las estrellas. Solo para leyendas del multiverso.', placement: { at: 'head', w: 1.5, origin: [0.46, 0.9], ox: 0.05, oy: 0.16 } },
  // jefes adicionales (guaridas)
  { id: 'ex4_spidertiara', slot: 'hat', name: 'Tiara de la Reina Araña', rarity: 'epic', exclusive: END({ kind: 'boss', id: 'spiderQueen' }, 'Vence a la Reina Araña en su guarida'), color: 0xb39ddb, description: 'Tejida con hilo de plata y telaraña.', placement: { at: 'head', w: 1.45, origin: [0.5, 0.84], ox: 0.05, oy: 0.16 } },
  { id: 'ex4_skullcrown', slot: 'hat', name: 'Corona del Rey Esqueleto', rarity: 'epic', exclusive: END({ kind: 'boss', id: 'skeletonKing' }, 'Vence al Rey Esqueleto en su guarida'), color: 0xffb300, description: 'Oro viejo, amatistas y dos huesos cruzados.', placement: { at: 'head', w: 1.4, origin: [0.5, 0.9], ox: 0.05, oy: 0.16 } },
  { id: 'ex4_gearhat', slot: 'hat', name: 'Chistera de engranajes', rarity: 'epic', exclusive: END({ kind: 'boss', id: 'colossus' }, 'Vence al Coloso Mecánico en su guarida'), color: 0xb8860b, description: 'Sus engranajes no paran de girar.', placement: { at: 'head', w: 1.75, origin: [0.4, 0.86], oy: 0.14 } },
  { id: 'ex4_crystalscarf', slot: 'neck', group: 'accessory', name: 'Bufanda de cristal', rarity: 'epic', exclusive: END({ kind: 'boss', id: 'kraken' }, 'Vence al Kraken de Cristal en su guarida'), color: 0x26c6da, description: 'Tejida con cristales del fondo del mar.', placement: { at: 'neck', w: 1.3, origin: [0.5, 0.2], ox: -0.08, oy: 0.04 } },
  { id: 'ex4_meteorpack', slot: 'back', group: 'accessory', name: 'Mochila de meteoritos', rarity: 'epic', exclusive: END({ kind: 'boss', id: 'meteorEater' }, 'Vence al Devorador de Meteoritos en su guarida'), color: 0xff7043, description: 'Va llena de rocas que todavía están calientes.', placement: { at: 'back', w: 1.2, origin: [0.62, 0.5], behind: true, ox: 0.05 }, anim: 'pulse' },
  { id: 'ex4_phoenixcape', slot: 'back', group: 'accessory', name: 'Capa del Fénix Oscuro', rarity: 'epic', exclusive: END({ kind: 'boss', id: 'darkPhoenix' }, 'Vence al Fénix Oscuro en su guarida'), color: 0x9575cd, description: 'Hecha con plumas moradas que nunca se queman.', placement: { at: 'center', w: 2.7, origin: [0.45, 0.22], behind: true, ox: -0.34, oy: -0.3, rot: 0.3 }, anim: 'cape' },
  // mundos
  { id: 'ex4_dragonwings', slot: 'back', group: 'accessory', name: 'Alas de dragón', rarity: 'legendary', exclusive: END({ kind: 'world', id: 10 }, 'Completa El Reino de los Dragones'), color: 0xff7043, description: 'Alas de fuego con garras doradas.', placement: { ...WINGS, w: 3.3 }, anim: 'flap' },
  { id: 'ex4_cosmicwings', slot: 'back', group: 'accessory', name: 'Alas cósmicas', rarity: 'legendary', exclusive: END({ kind: 'worlds2', n: 4 }, 'Colección: completa los cuatro mundos legendarios'), color: 0x3949ab, description: 'Alas hechas de cielo estrellado.', placement: { ...WINGS, w: 3.3 }, anim: 'flap' },
  // aspectos exclusivos
  { id: 'skin4_titan', slot: 'skin', look: 'skin4_titan', full: true, name: 'Pájaro titán', rarity: 'legendary', exclusive: END({ kind: 'ascended', id: 9 }, 'Completa El Abismo de los Titanes ascendido'), color: 0x8d7b68, trail: 0x1de9b6, description: 'De piedra antigua, con runas que brillan.' },
  { id: 'skin4_ignar', slot: 'skin', look: 'skin4_ignar', full: true, name: 'Dragón eterno', rarity: 'legendary', exclusive: END({ kind: 'ascended', id: 10 }, 'Completa El Reino de los Dragones ascendido'), color: 0xff6d00, trail: 0xffab40, description: 'Escamas de fuego como las de Ignar.' },
  { id: 'skin4_chaos', slot: 'skin', look: 'skin4_chaos', full: true, name: 'Pájaro del caos', rarity: 'legendary', exclusive: END({ kind: 'tower', floor: 20 }, 'Llega al piso 20 de la Torre del Caos'), color: 0xff2d95, trail: 0x00e5ff, description: 'Mitad de una dimensión y mitad de otra.' },
  { id: 'skin4_astrion', slot: 'skin', look: 'skin4_astrion', full: true, name: 'Pájaro de Astrion', rarity: 'legendary', exclusive: { source: 'rank', req: { kind: 'rank', id: 'legend' }, label: 'Consigue 7 alas del Multiverso' }, color: 0xffd54f, trail: 0xfff59d, description: 'Dorado y coronado como el dios de las estrellas.' },
  { id: 'skin4_darkphoenix', slot: 'skin', look: 'skin4_darkphoenix', full: true, name: 'Fénix oscuro', rarity: 'legendary', exclusive: { source: 'chest', label: 'Sale en los cofres legendarios' }, color: 0x7e57c2, trail: 0xb388ff, description: 'Plumas negras y llamas moradas.' },
  { id: 'skin4_kraken', slot: 'skin', look: 'skin4_kraken', full: true, name: 'Pájaro kraken', rarity: 'legendary', exclusive: END({ kind: 'survival', wave: 15 }, 'Aguanta 15 oleadas en Supervivencia'), color: 0x26c6da, trail: 0x80deea, description: 'De cristal marino, con tentáculos en la cabeza.' },
  // estela dimensional e impacto galáctico (petición §15)
  { id: 'trail4_dimensional', slot: 'trail', fx: 'dimensional4', icon: 'obj_portal_magenta', launch: true, name: 'Estela dimensional', rarity: 'legendary', exclusive: END({ kind: 'world', id: 11 }, 'Completa La Dimensión del Caos'), color: 0xff2d95, description: 'Vas dejando portales que se abren y se cierran.' },
  { id: 'impact4_galactic', slot: 'impact', fx: 'galactic4', icon: 'fx4_cosmic', name: 'Impacto galáctico', rarity: 'legendary', exclusive: END({ kind: 'world', id: 12 }, 'Completa El Universo Legendario'), color: 0x7c4dff, description: 'Nace una galaxia en espiral justo donde golpeas.' },
].map((c) => (c.slot === 'skin' || c.slot === 'trail' || c.slot === 'impact' ? { texture: c.slot === 'skin' ? c.id : undefined, ...c, price: null } : { texture: c.id, ...c, price: null }));

export const V4_COUNTS = { hats: HATS.length, accessories: ACCESSORIES.length, skins: SKINS.length, trails: TRAILS.length, impacts: IMPACTS.length, auras: AURAS.length, exclusives: EXCLUSIVES.length };

export default [...HATS, ...ACCESSORIES, ...SKINS, ...TRAILS, ...IMPACTS, ...AURAS, ...EXCLUSIVES];
