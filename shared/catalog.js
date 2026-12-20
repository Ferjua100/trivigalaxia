// TriviGalaxia — catálogo de cosméticos (avatares, marcos, temas, títulos).
// CONTRATO compartido: el servidor valida precios/desbloqueos con estos datos,
// el cliente dibuja cada elemento a partir de sus parámetros visuales.
// obtain: { type:'free' } | { type:'coins', price } | { type:'gems', price }
//       | { type:'level', value } | { type:'achievement', value:'<id logro>' }
//       | { type:'chest' } (solo sale en cofres) | { type:'league', value:'<id liga>' }
// rarity: 'comun' | 'raro' | 'epico' | 'legendario'

const free = { type: 'free' };
const coins = (price) => ({ type: 'coins', price });
const gems = (price) => ({ type: 'gems', price });
const level = (value) => ({ type: 'level', value });
const chest = { type: 'chest' };

// Avatares: personajes dibujados en SVG de forma paramétrica por el cliente.
// species define la silueta; colors = [cuerpo, detalle, acento]; extra = accesorio.
export const AVATARS = [
  { id: 'lumi',      name: 'Lumi',        species: 'alien',   colors: ['#7CF5C4', '#2EC4A6', '#FFE66D'], extra: 'antena',   rarity: 'comun', obtain: free },
  { id: 'bolt',      name: 'Bolt',        species: 'robot',   colors: ['#8EC5FF', '#3A86FF', '#FFD166'], extra: 'antena',   rarity: 'comun', obtain: free },
  { id: 'michi',     name: 'Michi',       species: 'gato',    colors: ['#FFB86B', '#F08A24', '#FFFFFF'], extra: 'casco',    rarity: 'comun', obtain: free },
  { id: 'pompa',     name: 'Pompa',       species: 'pulpo',   colors: ['#FF9ECD', '#F0569A', '#FFF3B0'], extra: 'ninguno',  rarity: 'comun', obtain: free },
  { id: 'coco',      name: 'Coco',        species: 'oso',     colors: ['#C9A27E', '#8D6748', '#FFFFFF'], extra: 'casco',    rarity: 'comun', obtain: free },
  { id: 'zip',       name: 'Zip',         species: 'alien',   colors: ['#B79CFF', '#7B5CFA', '#7CF5C4'], extra: 'tres-ojos', rarity: 'comun', obtain: free },
  { id: 'rayo',      name: 'Rayo',        species: 'zorro',   colors: ['#FF8A5B', '#E4572E', '#FFFFFF'], extra: 'bufanda',  rarity: 'comun', obtain: coins(200) },
  { id: 'nube',      name: 'Nube',        species: 'conejo',  colors: ['#F4F7FF', '#BFD7FF', '#FF9ECD'], extra: 'casco',    rarity: 'comun', obtain: coins(200) },
  { id: 'tuerca',    name: 'Tuerca',      species: 'robot',   colors: ['#FFD166', '#F4A300', '#EF476F'], extra: 'helice',   rarity: 'comun', obtain: coins(250) },
  { id: 'pingu',     name: 'Pingu',       species: 'pinguino', colors: ['#3D5A80', '#1B2A41', '#FFD166'], extra: 'bufanda', rarity: 'comun', obtain: coins(250) },
  { id: 'chispa',    name: 'Chispa',      species: 'dragon',  colors: ['#FF6B6B', '#C9184A', '#FFD166'], extra: 'alas',     rarity: 'raro',  obtain: coins(500) },
  { id: 'buho',      name: 'Profe Búho',  species: 'buho',    colors: ['#A68A64', '#6F4E37', '#FFE66D'], extra: 'gafas',    rarity: 'raro',  obtain: coins(500) },
  { id: 'gota',      name: 'Gota',        species: 'pulpo',   colors: ['#56CFE1', '#0096C7', '#FFFFFF'], extra: 'corona',   rarity: 'raro',  obtain: coins(600) },
  { id: 'panda',     name: 'Bambú',       species: 'panda',   colors: ['#FFFFFF', '#22223B', '#80ED99'], extra: 'casco',    rarity: 'raro',  obtain: coins(600) },
  { id: 'kira',      name: 'Kira',        species: 'gato',    colors: ['#2B2D42', '#8D99AE', '#EF233C'], extra: 'antifaz',  rarity: 'raro',  obtain: coins(700) },
  { id: 'dino',      name: 'Dino',        species: 'dinosaurio', colors: ['#80ED99', '#38A169', '#FFD166'], extra: 'ninguno', rarity: 'raro', obtain: level(5) },
  { id: 'astro',     name: 'Astro',       species: 'astronauta', colors: ['#FFFFFF', '#CED4DA', '#3A86FF'], extra: 'casco',  rarity: 'raro',  obtain: level(10) },
  { id: 'leon',      name: 'León',        species: 'leon',    colors: ['#FFC857', '#E09F3E', '#9E2A2B'], extra: 'corona',   rarity: 'raro',  obtain: chest },
  { id: 'unicornio', name: 'Estela',      species: 'unicornio', colors: ['#FFFFFF', '#FFB3DE', '#B79CFF'], extra: 'estrellas', rarity: 'epico', obtain: gems(30) },
  { id: 'ninja',     name: 'Sombra',      species: 'ninja',   colors: ['#22223B', '#4A4E69', '#EF476F'], extra: 'cinta',    rarity: 'epico', obtain: gems(30) },
  { id: 'cometa',    name: 'Cometa',      species: 'alien',   colors: ['#FFD166', '#FF7B00', '#FFFFFF'], extra: 'llamas',   rarity: 'epico', obtain: gems(40) },
  { id: 'cristal',   name: 'Cristal',     species: 'robot',   colors: ['#A0E7E5', '#5BC0EB', '#FBE7C6'], extra: 'cristales', rarity: 'epico', obtain: chest },
  { id: 'mago',      name: 'Merlín',      species: 'mago',    colors: ['#5E60CE', '#3A0CA3', '#FFD166'], extra: 'sombrero', rarity: 'epico', obtain: level(20) },
  { id: 'pirata',    name: 'Capitán Cosmo', species: 'pirata', colors: ['#E63946', '#1D3557', '#FFD166'], extra: 'parche',  rarity: 'epico', obtain: { type: 'achievement', value: 'aventura-5-jefes' } },
  { id: 'fenix',     name: 'Fénix',       species: 'fenix',   colors: ['#FF7B00', '#D00000', '#FFEA00'], extra: 'llamas',   rarity: 'legendario', obtain: gems(80) },
  { id: 'galaxia',   name: 'Galaxia',     species: 'alien',   colors: ['#3A0CA3', '#7209B7', '#4CC9F0'], extra: 'estrellas', rarity: 'legendario', obtain: chest },
  { id: 'rey',       name: 'Rey Sabio',   species: 'buho',    colors: ['#FFD700', '#B8860B', '#FFFFFF'], extra: 'corona',   rarity: 'legendario', obtain: { type: 'league', value: 'leyenda' } },
  { id: 'campeon',   name: 'Campeón',     species: 'astronauta', colors: ['#FFD700', '#FF9F1C', '#2EC4B6'], extra: 'capa',  rarity: 'legendario', obtain: { type: 'achievement', value: 'aventura-completa' } },
];

// Marcos alrededor del avatar. style lo interpreta el cliente (CSS/SVG).
export const FRAMES = [
  { id: 'basico',    name: 'Básico',        style: 'ring',     colors: ['#FFFFFF'],                 rarity: 'comun', obtain: free },
  { id: 'cielo',     name: 'Cielo',         style: 'ring',     colors: ['#4CC9F0', '#4361EE'],      rarity: 'comun', obtain: coins(150) },
  { id: 'bosque',    name: 'Bosque',        style: 'ring',     colors: ['#80ED99', '#38A169'],      rarity: 'comun', obtain: coins(150) },
  { id: 'fuego',     name: 'Fuego',         style: 'flames',   colors: ['#FF7B00', '#D00000'],      rarity: 'raro',  obtain: coins(400) },
  { id: 'hielo',     name: 'Hielo',         style: 'crystals', colors: ['#CAF0F8', '#00B4D8'],      rarity: 'raro',  obtain: coins(400) },
  { id: 'estrellas', name: 'Estrellado',    style: 'stars',    colors: ['#FFD166', '#FFFFFF'],      rarity: 'raro',  obtain: level(7) },
  { id: 'arcoiris',  name: 'Arcoíris',      style: 'rainbow',  colors: ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#6A4C93'], rarity: 'epico', obtain: gems(25) },
  { id: 'neon',      name: 'Neón',          style: 'neon',     colors: ['#F72585', '#4CC9F0'],      rarity: 'epico', obtain: gems(25) },
  { id: 'racha',     name: 'Racha de fuego', style: 'flames',  colors: ['#FFEA00', '#FF7B00'],      rarity: 'epico', obtain: { type: 'achievement', value: 'racha-30-dias' } },
  { id: 'oro',       name: 'Oro puro',      style: 'laurel',   colors: ['#FFD700', '#B8860B'],      rarity: 'legendario', obtain: { type: 'league', value: 'oro' } },
  { id: 'diamante',  name: 'Diamante',      style: 'crystals', colors: ['#A29BFE', '#E0FBFC'],      rarity: 'legendario', obtain: { type: 'league', value: 'diamante' } },
  { id: 'cosmico',   name: 'Cósmico',       style: 'orbit',    colors: ['#7209B7', '#4CC9F0', '#FFD166'], rarity: 'legendario', obtain: chest },
];

// Temas: cambian el fondo espacial y los colores de acento de toda la interfaz.
// colors = [fondo profundo, fondo medio, nebulosa 1, nebulosa 2, acento]
export const THEMES = [
  { id: 'galaxia',   name: 'Galaxia',        colors: ['#0B1030', '#1B1F5E', '#6C4DF6', '#22D3EE', '#FFD166'], rarity: 'comun', obtain: free },
  { id: 'aurora',    name: 'Aurora boreal',  colors: ['#04172B', '#0B3B4F', '#2EC4A6', '#80ED99', '#FFE66D'], rarity: 'comun', obtain: coins(300) },
  { id: 'atardecer', name: 'Atardecer',      colors: ['#2B0F3A', '#6A1E55', '#FF7B54', '#FFB26B', '#FFD56F'], rarity: 'comun', obtain: coins(300) },
  { id: 'oceano',    name: 'Fondo marino',   colors: ['#031B34', '#06386B', '#0096C7', '#48CAE4', '#FFD166'], rarity: 'raro',  obtain: coins(600) },
  { id: 'caramelo',  name: 'Caramelo',       colors: ['#3A1042', '#7B2D8E', '#FF70A6', '#FF9770', '#E9FF70'], rarity: 'raro',  obtain: coins(600) },
  { id: 'selva',     name: 'Selva',          colors: ['#062A1B', '#0E5233', '#38A169', '#B5E48C', '#FFB703'], rarity: 'raro',  obtain: level(12) },
  { id: 'volcan',    name: 'Volcán',         colors: ['#1A0505', '#4A0E0E', '#D00000', '#FF7B00', '#FFEA00'], rarity: 'epico', obtain: gems(35) },
  { id: 'hielo',     name: 'Planeta helado', colors: ['#0A1E33', '#1D4E79', '#90E0EF', '#CAF0F8', '#FFFFFF'], rarity: 'epico', obtain: gems(35) },
  { id: 'arcoiris',  name: 'Arcoíris',       colors: ['#1B1040', '#3A1C71', '#D76D77', '#FFAF7B', '#7CF5C4'], rarity: 'legendario', obtain: chest },
];

// Títulos que aparecen bajo el nombre del jugador.
export const TITLES = [
  { id: 'novato',      name: 'Explorador novato',     rarity: 'comun', obtain: free },
  { id: 'curioso',     name: 'Mente curiosa',         rarity: 'comun', obtain: level(3) },
  { id: 'cadete',      name: 'Cadete espacial',       rarity: 'comun', obtain: level(6) },
  { id: 'piloto',      name: 'Piloto estelar',        rarity: 'raro',  obtain: level(12) },
  { id: 'capitan',     name: 'Capitán galáctico',     rarity: 'raro',  obtain: level(20) },
  { id: 'comandante',  name: 'Comandante cósmico',    rarity: 'epico', obtain: level(35) },
  { id: 'leyenda',     name: 'Leyenda del universo',  rarity: 'legendario', obtain: level(50) },
  { id: 'cerebrito',   name: 'Cerebrito',             rarity: 'raro',  obtain: { type: 'achievement', value: 'aciertos-500' } },
  { id: 'rayo',        name: 'Más rápido que la luz', rarity: 'raro',  obtain: { type: 'achievement', value: 'rapido-50' } },
  { id: 'imparable',   name: 'Imparable',             rarity: 'epico', obtain: { type: 'achievement', value: 'combo-15' } },
  { id: 'cazajefes',   name: 'Cazajefes',             rarity: 'epico', obtain: { type: 'achievement', value: 'aventura-5-jefes' } },
  { id: 'coleccionista', name: 'Coleccionista',       rarity: 'epico', obtain: { type: 'achievement', value: 'planetas-10' } },
  { id: 'constante',   name: 'Constante como el Sol', rarity: 'epico', obtain: { type: 'achievement', value: 'racha-30-dias' } },
  { id: 'campeon',     name: 'Campeón de la galaxia', rarity: 'legendario', obtain: { type: 'league', value: 'leyenda' } },
  { id: 'sabio',       name: 'Gran Sabio',            rarity: 'legendario', obtain: { type: 'achievement', value: 'aventura-completa' } },
];

export const RARITIES = {
  comun:      { id: 'comun',      name: 'Común',      color: '#9FB3C8' },
  raro:       { id: 'raro',       name: 'Raro',       color: '#4CC9F0' },
  epico:      { id: 'epico',      name: 'Épico',      color: '#B388FF' },
  legendario: { id: 'legendario', name: 'Legendario', color: '#FFD166' },
};

export const CATALOG = { avatar: AVATARS, frame: FRAMES, theme: THEMES, title: TITLES };
export const findItem = (kind, id) => (CATALOG[kind] ?? []).find((i) => i.id === id) ?? null;
export const DEFAULT_EQUIPPED = { avatar: 'lumi', frame: 'basico', theme: 'galaxia', title: 'novato' };
