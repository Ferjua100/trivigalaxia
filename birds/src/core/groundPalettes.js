// Paletas de los suelos procedurales ground_world1..6 (usadas por PlaceholderFactory).
export const WORLDS_GROUND_PALETTES = [
  // 1 Bosque de las Tablas: césped
  { top: '#5DBB3F', topLight: '#8EDB5E', edge: '#3E8E2A', dirtTop: '#8B5A2B', dirtBottom: '#5E3A1A', pebble: '#6E4622', blades: true },
  // 2 Desierto Matemático: arena
  { top: '#F2C46D', topLight: '#FFE0A0', edge: '#D49A43', dirtTop: '#D9A24A', dirtBottom: '#A8702E', pebble: '#C08638', blades: false },
  // 3 Montañas de Cristal: nieve
  { top: '#F4FBFF', topLight: '#FFFFFF', edge: '#B9D7EE', dirtTop: '#8CA0BA', dirtBottom: '#5A6B85', pebble: '#7085A3', blades: false },
  // 4 Reino de las Multiplicaciones: césped de castillo + adoquines
  { top: '#7BC96F', topLight: '#A5E39A', edge: '#4E9A44', dirtTop: '#A08C7A', dirtBottom: '#6E5D50', pebble: '#BCA894', blades: true },
  // 5 Volcán de los Números: roca oscura con lava
  { top: '#3A2E2E', topLight: '#5A4646', edge: '#1E1616', dirtTop: '#4A3B3B', dirtBottom: '#241A1A', pebble: '#2E2222', blades: false, lava: '#FF6A00' },
  // 6 Isla de los Grandes Desafíos: playa
  { top: '#F7DFA0', topLight: '#FFF1C8', edge: '#DDBB6E', dirtTop: '#E9C77E', dirtBottom: '#C49A52', pebble: '#F2E3C0', blades: false },
  // ---- EXPANSIÓN 2.0 (ground_world7, ground_world8; los dueños de cada mundo pueden afinarlas) ----
  // 7 El Reino de las Sombras: hierba violeta sobre piedra oscura con grietas de luz mágica
  { top: '#6A4C9C', topLight: '#9A7BD0', edge: '#3E2A66', dirtTop: '#3A2F4F', dirtBottom: '#1C1628', pebble: '#2A2240', blades: true, lava: '#B388FF' },
  // 8 Galaxia Multiplicadora: suelo lunar gris azulado con cráteres y vetas de energía
  { top: '#B8C4E0', topLight: '#E3EAFA', edge: '#7D8AB0', dirtTop: '#6E7899', dirtBottom: '#3B4262', pebble: '#545D80', blades: false, lava: '#64FFDA' },
  // ---- 4.0 (ground_world9 … ground_world12; cada agente de mundo puede afinar la suya) ----
  // 9 El Abismo de los Titanes: roca parda de mina con vetas de mineral luminoso
  { top: '#7A6450', topLight: '#A88C70', edge: '#3E3024', dirtTop: '#54433A', dirtBottom: '#231A16', pebble: '#3A2C24', blades: false, lava: '#5CE8FF' },
  // 10 El Reino de los Dragones: piedra volcánica rojiza con grietas de lava
  { top: '#6A3A30', topLight: '#9A5A48', edge: '#2E1612', dirtTop: '#4A2620', dirtBottom: '#1E0E0C', pebble: '#341A16', blades: false, lava: '#FF7A1A' },
  // 11 La Dimensión del Caos: losa morada con grietas de energía magenta
  { top: '#6A3FA8', topLight: '#A27AE0', edge: '#34186A', dirtTop: '#3E2470', dirtBottom: '#180A34', pebble: '#2A1650', blades: false, lava: '#FF5AE0' },
  // 12 El Universo Legendario: plataforma cósmica azul noche con vetas de luz estelar
  { top: '#3E5AA8', topLight: '#7FA0E8', edge: '#1A2A5E', dirtTop: '#26356E', dirtBottom: '#0C1230', pebble: '#1A2450', blades: false, lava: '#FFE88A' },
];

// ---------------------------------------------------------------------------
// 3.0 (agente scenery): suelos POR ESCENARIO. Clave de textura → paleta. Los dibuja
// core/procedural/v3scenery.js (bajo demanda, con PlaceholderFactory.ensure) y los elige cada escenario
// de data/scenery.js con `ground: 'ground_snow'` (un nivel puede forzar otro con level.ground).
//   style: 'earth' (por defecto) | 'rock' | 'snow' | 'slabs' (sillares) | 'planks' (tablones) | 'plates' (metal)
//   glow: vetas luminosas · gems: [colores] · moss: color del musgo colgante · blades: briznas · sparkle: brillos
// Los colores salen de la franja inferior de cada fondo, para que el suelo no haga costura con él.
// ---------------------------------------------------------------------------
export const SCENERY_GROUNDS = {
  // mundo 1
  ground_forest: { top: '#4F9A3A', topLight: '#7CC65A', edge: '#2F6B28', dirtTop: '#6B4A2A', dirtBottom: '#3B2816', pebble: '#55381C', blades: true, moss: '#3F7F30' },
  ground_garden: { top: '#7CC23E', topLight: '#B4E86A', edge: '#4E8E2A', dirtTop: '#8A5E34', dirtBottom: '#573619', pebble: '#6E4622', blades: true, gems: ['#FF7EB6', '#FFD54F', '#7EC8FF'] },
  // mundo 2
  ground_ruins: { style: 'slabs', top: '#E9B26A', topLight: '#FFD79A', edge: '#A9682F', dirtTop: '#CF8C48', dirtBottom: '#8E5527', pebble: '#B87435' },
  ground_temple: { style: 'slabs', top: '#8F8F52', topLight: '#B9BC78', edge: '#4E5230', dirtTop: '#77703F', dirtBottom: '#3F3D22', pebble: '#5C5A32', moss: '#4E8A36' },
  // mundo 3
  ground_cave: { style: 'rock', top: '#7A5E86', topLight: '#A98BB8', edge: '#43304F', dirtTop: '#5A4566', dirtBottom: '#2B2034', pebble: '#40304B', gems: ['#6FE7FF', '#FF8AE0', '#B79CFF'], glow: '#7DE3FF' },
  ground_snow: { style: 'snow', top: '#EEF6FF', topLight: '#FFFFFF', edge: '#A9C6E6', dirtTop: '#9FB4D2', dirtBottom: '#62779A', pebble: '#8196B8', sparkle: true },
  // mundo 4
  ground_bridges: { top: '#6FAE5A', topLight: '#9AD483', edge: '#3F7A3A', dirtTop: '#7C7466', dirtBottom: '#4A443B', pebble: '#9A9082', style: 'rock', blades: true },
  ground_isles: { top: '#8CC25A', topLight: '#C2EA86', edge: '#5A8E36', dirtTop: '#B79A62', dirtBottom: '#7A6238', pebble: '#D3BC86', blades: true, gems: ['#FFE08A'] },
  // mundo 5
  ground_lava: { style: 'rock', top: '#40282A', topLight: '#6A4040', edge: '#1C1012', dirtTop: '#3A2424', dirtBottom: '#170D0D', pebble: '#241616', glow: '#FF7A1A' },
  ground_mine: { top: '#7A5644', topLight: '#A67C62', edge: '#3E2A22', dirtTop: '#5E4038', dirtBottom: '#2E1E1C', pebble: '#452E28', gems: ['#FFD54F', '#6FE7A0', '#FF6E8A', '#7EC8FF'] },
  // mundo 6
  ground_swamp: { style: 'planks', top: '#8A6A44', topLight: '#B79462', edge: '#3E2C1A', dirtTop: '#5C4A30', dirtBottom: '#2A2416', pebble: '#40341F', moss: '#5E8F3A' },
  ground_metal: { style: 'plates', top: '#C99A5E', topLight: '#F0CB8E', edge: '#6A4526', dirtTop: '#9A7650', dirtBottom: '#57402A', pebble: '#E0B070' },
  // mundo 7
  ground_ghost: { top: '#4A3A5E', topLight: '#7660A0', edge: '#1F1630', dirtTop: '#2E2438', dirtBottom: '#130E1A', pebble: '#221A2C', blades: true, glow: '#B388FF' },
  // mundo 8
  ground_alien: { style: 'rock', top: '#D2605A', topLight: '#F29A84', edge: '#8A3038', dirtTop: '#A2484A', dirtBottom: '#56222E', pebble: '#7C3238', glow: '#5CF2E0' },
  ground_station: { style: 'plates', top: '#B8A29A', topLight: '#E4D4CC', edge: '#5E4E52', dirtTop: '#8A7678', dirtBottom: '#4A3E46', pebble: '#6FE7E0' },
  ground_moon: { style: 'rock', top: '#C9B0E0', topLight: '#EADCF8', edge: '#8468A8', dirtTop: '#9A82BA', dirtBottom: '#544272', pebble: '#7A64A0', gems: ['#FF9AE0', '#8AE8FF'], sparkle: true },
  // niveles secretos (bg_s_1 … bg_s_8)
  ground_hollow: { top: '#A88A4E', topLight: '#D2B878', edge: '#5E4622', dirtTop: '#7A5A30', dirtBottom: '#3E2A14', pebble: '#5A401E', moss: '#5E9A3A', blades: true },
  ground_tomb: { style: 'slabs', top: '#D49A58', topLight: '#F6C98A', edge: '#7E4A22', dirtTop: '#B07434', dirtBottom: '#6A3E1A', pebble: '#8E5A28' },
  ground_ice: { style: 'snow', top: '#BFE6FA', topLight: '#F2FBFF', edge: '#5FA6D8', dirtTop: '#6FB2E0', dirtBottom: '#2E6AA6', pebble: '#4E8EC4', gems: ['#E6FBFF', '#9AE6FF'], sparkle: true },
  ground_castle: { style: 'slabs', top: '#C98A5E', topLight: '#EDBE92', edge: '#6E3E2A', dirtTop: '#9E6244', dirtBottom: '#56301F', pebble: '#7E4A32', gems: ['#FFD54F'] },
  ground_forge: { style: 'slabs', top: '#8A4A2E', topLight: '#C0744A', edge: '#3A1810', dirtTop: '#5E2A1A', dirtBottom: '#260E0A', pebble: '#42180E', glow: '#FF8A1A' },
  ground_cove: { style: 'rock', top: '#B49A6A', topLight: '#DEC896', edge: '#5E4A2E', dirtTop: '#6E5A42', dirtBottom: '#342A20', pebble: '#4A3C2C', gems: ['#FFD54F', '#6FE7E0'] },
  ground_library: { style: 'planks', top: '#8A4658', topLight: '#C07A86', edge: '#3E1C2C', dirtTop: '#5E2E44', dirtBottom: '#2A1424', pebble: '#42203A', glow: '#C79CFF' },
  ground_cosmic: { style: 'slabs', top: '#7A6696', topLight: '#B4A2D6', edge: '#33284E', dirtTop: '#54446E', dirtBottom: '#231A3A', pebble: '#3A2E56', glow: '#7DD8FF' },
};
