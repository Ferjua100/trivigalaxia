// TriviGalaxia — catálogo de cosméticos (avatares, marcos, temas, títulos).
// CONTRATO compartido: el servidor valida precios/desbloqueos con estos datos,
// el cliente dibuja cada elemento a partir de sus parámetros visuales.
// obtain: { type:'free' } | { type:'coins', price } | { type:'gems', price }
//       | { type:'level', value } | { type:'achievement', value:'<id logro>' }
//       | { type:'chest' } (solo sale en cofres) | { type:'league', value:'<id liga>' }
//       | { type:'birds', camino, como } jugando a Multiplica Birds: `camino`, lo que mide shared/birds/premios.js; `como`, dicho a quien juega
// rarity: 'comun' | 'raro' | 'epico' | 'legendario'

const free = { type: 'free' };
const coins = (price) => ({ type: 'coins', price });
const gems = (price) => ({ type: 'gems', price });
const level = (value) => ({ type: 'level', value });
const chest = { type: 'chest' };
/** Al completar el crucigrama gigante de ese mapa. */
const giant = (value) => ({ type: 'giant', value });
/** Jugando a Multiplica Birds (docs/BIRDS.md §6). Los reparte services/achievements.js. */
const birds = (como, tipo, mas = {}) => ({ type: 'birds', camino: { tipo, ...mas }, como });
const jefe = (como, id) => birds(como, 'jefe', { jefe: id });
const alas = (n) => birds(n === 1 ? 'Consigue tu primera ala en ENDGAME' : `Consigue ${n} alas en ENDGAME`, 'alas', { n });
const KRONOS = jefe('Derrota a Kronos, el Titán de Piedra', 'kronos'), IGNAR = jefe('Derrota a Ignar, el Dragón Eterno', 'ignar');
const ZERATH = jefe('Derrota a Zerath, el Devorador de Mundos', 'zerath'), ASTRION = jefe('Derrota a Astrion, el Dios de las Estrellas', 'astrion');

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
  // Camino de niveles (docs/NIVELES.md): solo se consiguen subiendo de nivel. Los de los niveles 30, 40… 100 son el
  // avatar de su rango; el resto cae a mitad de cada tramo. El nivel de cada uno lo usa también shared/levels.js.
  { id: 'toby',      name: 'Toby',        species: 'perro',   colors: ['#E8B27A', '#A8683A', '#FFFFFF'], extra: 'casco',    rarity: 'raro',  obtain: level(15) },
  { id: 'capi',      name: 'Capi',        species: 'capibara', colors: ['#C9955C', '#8A5A33', '#FF9F1C'], extra: 'mandarina', rarity: 'raro', obtain: level(25) },
  { id: 'polar',     name: 'Polar',       species: 'estrella', colors: ['#FFE066', '#F4A300', '#3A86FF'], extra: 'bufanda', rarity: 'epico', obtain: level(30) },
  { id: 'lolo',      name: 'Lolo',        species: 'ajolote', colors: ['#FFB3D1', '#FF6FA5', '#7CF5C4'], extra: 'ninguno',  rarity: 'epico', obtain: level(35) },
  { id: 'vega',      name: 'Capitana Vega', species: 'zorro', colors: ['#F4F7FF', '#9DB4D6', '#E63946'], extra: 'gorra',    rarity: 'epico', obtain: level(40) },
  { id: 'tibu',      name: 'Tibu',        species: 'tiburon', colors: ['#7FB7E6', '#2F6DA8', '#FFFFFF'], extra: 'gafas-sol', rarity: 'epico', obtain: level(45) },
  { id: 'koko',      name: 'Comandante Koa', species: 'koala', colors: ['#B8C0CC', '#6B7280', '#4CC9F0'], extra: 'auriculares', rarity: 'epico', obtain: level(50) },
  { id: 'croac',     name: 'Príncipe Croac', species: 'rana', colors: ['#8BD450', '#3E8E41', '#FFD166'], extra: 'corona',   rarity: 'epico', obtain: level(55) },
  { id: 'tinta',     name: 'Almirante Tinta', species: 'pulpo', colors: ['#7B6CF6', '#3A0CA3', '#FFD166'], extra: 'bicornio', rarity: 'legendario', obtain: level(60) },
  { id: 'turbo',     name: 'Turbo',       species: 'pinguino', colors: ['#2B2D42', '#EF476F', '#FFD166'], extra: 'propulsor', rarity: 'epico', obtain: level(65) },
  { id: 'lunar',     name: 'Lunar',       species: 'lobo',    colors: ['#DDE7F5', '#8FA3BF', '#4CC9F0'], extra: 'capa',     rarity: 'legendario', obtain: level(70) },
  { id: 'narvi',     name: 'Narvi',       species: 'narval',  colors: ['#A9D6F5', '#5B8FD9', '#FFE066'], extra: 'estrellas', rarity: 'epico', obtain: level(75) },
  { id: 'nova',      name: 'Nova',        species: 'estrella', colors: ['#E0FBFC', '#7BDFF2', '#F72585'], extra: 'llamas',  rarity: 'legendario', obtain: level(80) },
  { id: 'nebula',    name: 'Saturnina',   species: 'gato',    colors: ['#3A1C71', '#F72585', '#4CC9F0'], extra: 'anillo',   rarity: 'epico', obtain: level(85) },
  { id: 'dorado',    name: 'Drago Dorado', species: 'dragon', colors: ['#FFD700', '#B8860B', '#EF476F'], extra: 'corona',   rarity: 'legendario', obtain: level(90) },
  { id: 'aurora',    name: 'Iris',        species: 'unicornio', colors: ['#B8F2E6', '#5E60CE', '#FF9ECD'], extra: 'alas',   rarity: 'legendario', obtain: level(95) },
  { id: 'superlumi', name: 'Superlumi',   species: 'alien',   colors: ['#FFFFFF', '#B388FF', '#FFD166'], extra: 'aura',     rarity: 'legendario', obtain: level(100) },
  // Los doce pájaros de Multiplica Birds, con su dibujo del juego (public/js/art/birds.js)
  { id: 'birds-red', name: 'Pájaro Rojo', species: 'birds', art: 'red', colors: ['#E8433A', '#8E1B1B', '#FFD166'], extra: 'ninguno', rarity: 'comun', obtain: birds('Supera un nivel', 'pajaro', { pajaro: 'red' }) },
  { id: 'birds-yellow', name: 'Pájaro Rayo', species: 'birds', art: 'yellow', colors: ['#FFD21F', '#B87400', '#4CC9F0'], extra: 'ninguno', rarity: 'comun', obtain: birds('Supera el nivel 1-2', 'pajaro', { pajaro: 'yellow' }) },
  { id: 'birds-blue', name: 'Pájaro Trío', species: 'birds', art: 'blue', colors: ['#57B8EE', '#1D5FA8', '#FFD166'], extra: 'ninguno', rarity: 'raro', obtain: birds('Abre el Desierto Matemático', 'pajaro', { pajaro: 'blue' }) },
  { id: 'birds-black', name: 'Pájaro Bum', species: 'birds', art: 'black', colors: ['#3A3D46', '#1B1D24', '#FF9F1C'], extra: 'ninguno', rarity: 'raro', obtain: birds('Abre las Montañas de Cristal', 'pajaro', { pajaro: 'black' }) },
  { id: 'birds-green', name: 'Pájaro Giro', species: 'birds', art: 'green', colors: ['#77C23A', '#3A7A1C', '#FFD166'], extra: 'ninguno', rarity: 'raro', obtain: birds('Abre el Reino de las Multiplicaciones', 'pajaro', { pajaro: 'green' }) },
  { id: 'birds-gold', name: 'Pájaro Áureo', species: 'birds', art: 'gold', colors: ['#E0A52B', '#8A5A0A', '#FFF3B0'], extra: 'ninguno', rarity: 'legendario', obtain: birds('Abre la Isla de los Grandes Desafíos', 'pajaro', { pajaro: 'gold' }) },
  { id: 'birds-ice', name: 'Pájaro Escarcha', species: 'birds', art: 'ice', colors: ['#9FE3EE', '#3E9DB8', '#FFFFFF'], extra: 'ninguno', rarity: 'epico', obtain: birds('Completa el Desierto Matemático', 'pajaro', { pajaro: 'ice' }) },
  { id: 'birds-electric', name: 'Pájaro Chispa', species: 'birds', art: 'electric', colors: ['#FFC928', '#7B3FC4', '#FFE66D'], extra: 'ninguno', rarity: 'epico', obtain: birds('Completa las Montañas de Cristal', 'pajaro', { pajaro: 'electric' }) },
  { id: 'birds-ninja', name: 'Pájaro Sombra', species: 'birds', art: 'ninja', colors: ['#33405E', '#1A2136', '#EF476F'], extra: 'ninguno', rarity: 'epico', obtain: birds('Completa el Reino de las Multiplicaciones', 'pajaro', { pajaro: 'ninja' }) },
  { id: 'birds-gravity', name: 'Pájaro Órbita', species: 'birds', art: 'gravity', colors: ['#5B3FA8', '#2F1E66', '#B388FF'], extra: 'ninguno', rarity: 'epico', obtain: birds('Completa el Volcán de los Números', 'pajaro', { pajaro: 'gravity' }) },
  { id: 'birds-meteor', name: 'Pájaro Cometa', species: 'birds', art: 'meteor', colors: ['#E0582A', '#8A2A10', '#FFD166'], extra: 'ninguno', rarity: 'epico', obtain: birds('Completa la Isla de los Grandes Desafíos', 'pajaro', { pajaro: 'meteor' }) },
  { id: 'birds-phoenix', name: 'Pájaro Fénix', species: 'birds', art: 'phoenix', colors: ['#FF7A1A', '#C2256B', '#FFE66D'], extra: 'ninguno', rarity: 'legendario', obtain: birds('Reúne las 8 piezas del Sello del Fénix', 'sello', { n: 8 }) },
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
  { id: 'racha',     name: 'Fuego del Sol', style: 'flames',   colors: ['#FFEA00', '#FF7B00'],      rarity: 'epico', obtain: { type: 'achievement', value: 'racha-30-dias' } },
  { id: 'oro',       name: 'Oro puro',      style: 'laurel',   colors: ['#FFD700', '#B8860B'],      rarity: 'legendario', obtain: { type: 'league', value: 'oro' } },
  { id: 'diamante',  name: 'Diamante',      style: 'crystals', colors: ['#A29BFE', '#E0FBFC'],      rarity: 'legendario', obtain: { type: 'league', value: 'diamante' } },
  { id: 'cosmico',   name: 'Cósmico',       style: 'orbit',    colors: ['#7209B7', '#4CC9F0', '#FFD166'], rarity: 'legendario', obtain: chest },
  // Camino de niveles (docs/NIVELES.md): solo subiendo de nivel.
  { id: 'fugaz',     name: 'Fugaz',         style: 'comet',    colors: ['#7BDFF2', '#3A86FF', '#FFD166'], rarity: 'comun', obtain: level(2) },
  { id: 'huellas',   name: 'Huellitas',     style: 'paws',     colors: ['#FFB86B', '#8D6748', '#FFFFFF'], rarity: 'raro',  obtain: level(17) },
  { id: 'engranajes', name: 'Engranajes',   style: 'gears',    colors: ['#ADB5BD', '#495057', '#4CC9F0'], rarity: 'raro',  obtain: level(22) },
  { id: 'esmeralda', name: 'Esmeralda',     style: 'crystals', colors: ['#80ED99', '#2D6A4F'],      rarity: 'raro',  obtain: level(37) },
  { id: 'pixel',     name: 'Píxel',         style: 'pixels',   colors: ['#80ED99', '#F72585', '#FFD166', '#4CC9F0'], rarity: 'epico', obtain: level(42) },
  { id: 'primavera', name: 'Primavera',     style: 'flowers',  colors: ['#FF9ECD', '#FFE66D', '#80ED99'], rarity: 'epico', obtain: level(57) },
  { id: 'planetario', name: 'Planetario',   style: 'orbit',    colors: ['#FF7B54', '#FFD166', '#4CC9F0'], rarity: 'epico', obtain: level(62) },
  { id: 'boreal',    name: 'Luces del norte', style: 'neon',     colors: ['#7CF5C4', '#B388FF'],      rarity: 'epico', obtain: level(77) },
  { id: 'fuegoazul', name: 'Fuego azul',    style: 'flames',   colors: ['#7BDFF2', '#4361EE'],      rarity: 'epico', obtain: level(82) },
  { id: 'vialactea', name: 'Vía Láctea',    style: 'galaxy',   colors: ['#3A0CA3', '#F72585', '#FFD166'], rarity: 'legendario', obtain: level(97) },
  // Gigantes de los crucigramas (docs/CRUCIGRAMAS.md §13): uno por mapa, solo al completar su gigante. Ni se venden ni salen en cofres.
  { id: 'gigante-barrio',      name: 'Banderines de fiesta', style: 'bunting',   colors: ['#FF6B6B', '#FFD166', '#4ECDC4', '#FFFFFF'], rarity: 'epico', obtain: giant('barrio') },
  { id: 'gigante-campamento',  name: 'Noche de acampada',    style: 'campfire',  colors: ['#FF8C42', '#FFD166', '#2D6A4F', '#1B2A49'], rarity: 'epico', obtain: giant('campamento') },
  { id: 'gigante-atracciones', name: 'Noria de luces',       style: 'ferris',    colors: ['#F72585', '#FFD166', '#4CC9F0', '#FFFFFF'], rarity: 'epico', obtain: giant('atracciones') },
  { id: 'gigante-pirata',      name: 'Timón pirata',         style: 'helm',      colors: ['#A0522D', '#5C2E12', '#FFD166'], rarity: 'epico', obtain: giant('pirata') },
  { id: 'gigante-abuela',      name: 'Tapete de ganchillo',  style: 'doily',     colors: ['#FFF4E0', '#F4A6B7', '#C97B84'], rarity: 'epico', obtain: giant('abuela') },
  { id: 'gigante-hotel',       name: 'Llavero del hotel',    style: 'keys',      colors: ['#E0B040', '#8C6A1C', '#B3273A'], rarity: 'epico', obtain: giant('hotel') },
  { id: 'gigante-teatro',      name: 'Arriba el telón',      style: 'curtain',   colors: ['#C1121F', '#780000', '#FFD166'], rarity: 'epico', obtain: giant('teatro') },
  { id: 'gigante-detectives',  name: 'Lupa de detective',    style: 'magnifier', colors: ['#8D6748', '#D9A441', '#BEE9F5'], rarity: 'epico', obtain: giant('detectives') },
  { id: 'gigante-puerto',      name: 'Nudo marinero',        style: 'rope',      colors: ['#E8D3A8', '#B08D57', '#1D6FA3'], rarity: 'epico', obtain: giant('puerto') },
  { id: 'gigante-jardin',      name: 'Enredadera secreta',   style: 'vine',      colors: ['#52B788', '#2D6A4F', '#FF9ECD', '#FFE66D'], rarity: 'epico', obtain: giant('jardin') },
  { id: 'gigante-jugueteria',  name: 'Bloques de colores',   style: 'blocks',    colors: ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4'], rarity: 'epico', obtain: giant('jugueteria') },
  { id: 'gigante-robots',      name: 'Circuito de robot',    style: 'circuit',   colors: ['#7BDFF2', '#5C677D', '#80ED99'], rarity: 'epico', obtain: giant('robots') },
  { id: 'gigante-castillo',    name: 'Almenas del castillo', style: 'castle',    colors: ['#9AA5B8', '#5A6478', '#C1121F', '#FFD166'], rarity: 'epico', obtain: giant('castillo') },
  { id: 'gigante-pasteleria',  name: 'Tarta de fiesta',      style: 'cake',      colors: ['#FFC2D9', '#FFF6E8', '#8B4A2B', '#E63946'], rarity: 'epico', obtain: giant('pasteleria') },
  { id: 'gigante-nieve',       name: 'Copos y bufanda',      style: 'snow',      colors: ['#E8F7FF', '#8FD3F4', '#D64550'], rarity: 'epico', obtain: giant('nieve') },
  { id: 'gigante-oeste',       name: 'Rueda de carreta',     style: 'wagon',     colors: ['#B5773A', '#6B3F1D', '#E9C46A'], rarity: 'epico', obtain: giant('oeste') },
  { id: 'gigante-tren',        name: 'Vía de estrellas',     style: 'rails',     colors: ['#2B3A67', '#8D99AE', '#FFD166'], rarity: 'epico', obtain: giant('tren') },
  { id: 'gigante-aeropuerto',  name: 'Vuelta al cielo',      style: 'plane',     colors: ['#BDE7FF', '#FFFFFF', '#2F6FB7', '#FF7F51'], rarity: 'epico', obtain: giant('aeropuerto') },
  { id: 'gigante-magia',       name: 'Chispas mágicas',      style: 'sparks',    colors: ['#7B4FD0', '#C9A7FF', '#FFE37A'], rarity: 'epico', obtain: giant('magia') },
  { id: 'gigante-granja',      name: 'Espigas y girasoles',  style: 'wheat',     colors: ['#F2B632', '#8C5A1E', '#6A994E'], rarity: 'epico', obtain: giant('granja') },
  // Clásicos (docs/CLASICOS.md §9.4): con el primer nivel de su logro.
  { id: 'cuatro-colores', name: 'Cuatro colores', style: 'cards',   colors: ['#E5383B', '#FFC300', '#2A9D4A', '#2874D8'], rarity: 'raro', obtain: { type: 'achievement', value: 'clasicos-ganar' } },
  { id: 'cuentas',   name: 'Cuentas claras', style: 'abacus',    colors: ['#C98A4B', '#7A4A1E', '#FF6B6B', '#FFD166', '#4CC9F0'], rarity: 'raro', obtain: { type: 'achievement', value: 'clasicos-calculo' } },
  // Ajedrez (docs/AJEDREZ.md §9.3)
  { id: 'escaques',  name: 'Escaques',      style: 'chess',     colors: ['#B87A42', '#5B3010', '#F3D7A6', '#FFD166'], rarity: 'raro', obtain: { type: 'achievement', value: 'ajedrez-partidas' } },
  // Dibuja y adivina (docs/DIBUJA.md §11.3)
  { id: 'a-lapiz',   name: 'A lápiz',       style: 'pencil',    colors: ['#E3263B', '#FFD21A', '#27A648', '#2557D6', '#7C3FCB'], rarity: 'raro', obtain: { type: 'achievement', value: 'dibuja-claros' } },
  // Modo torneo (docs/TORNEO.md §11.2): con el primer nivel de su logro. Ni se venden ni salen en cofres.
  { id: 'cuerda',       name: 'Cuerda de luz',   style: 'cord',     colors: ['#4CC9F0', '#FF9F43', '#FFD34D'], rarity: 'raro',  obtain: { type: 'achievement', value: 'torneo-duelos' } },
  { id: 'cielo-luces',  name: 'Cielo de luces',  style: 'sky',      colors: ['#2B2A7C', '#7C4DFF', '#FFD34D', '#7CF5C4'], rarity: 'epico', obtain: { type: 'achievement', value: 'torneo-cielos' } },
  { id: 'copa-luz',     name: 'Copa de luz',     style: 'cup',      colors: ['#FFD34D', '#E8920C', '#17CFC0', '#FF6B8B', '#9A7BFF'], rarity: 'legendario', obtain: { type: 'achievement', value: 'torneo-copa' } },
  // Multiplica Birds, con su dibujo del juego: uno por cada ala y uno por cada jefe final
  { id: 'birds-ala-1', name: 'Marco de un ala', style: 'birds-bronze', colors: ['#B07A4A', '#6B4423'], rarity: 'comun', obtain: alas(1) },
  { id: 'birds-ala-2', name: 'Marco de dos alas', style: 'birds-silver', colors: ['#D5DAE3', '#8A93A5'], rarity: 'comun', obtain: alas(2) },
  { id: 'birds-ala-3', name: 'Marco de tres alas', style: 'birds-gold', colors: ['#FFD54A', '#B87A00'], rarity: 'raro', obtain: alas(3) },
  { id: 'birds-ala-4', name: 'Marco de cuatro alas', style: 'birds-platinum', colors: ['#C9CEDA', '#2F63D8'], rarity: 'raro', obtain: alas(4) },
  { id: 'birds-ala-5', name: 'Marco de cinco alas', style: 'birds-diamond', colors: ['#E3F2FF', '#86B6DB'], rarity: 'epico', obtain: alas(5) },
  { id: 'birds-ala-6', name: 'Marco de seis alas', style: 'birds-master', colors: ['#7B3FC4', '#F4B63A'], rarity: 'epico', obtain: alas(6) },
  { id: 'birds-ala-7', name: 'Marco de siete alas', style: 'birds-legend', colors: ['#FF8A1F', '#C9341A'], rarity: 'legendario', obtain: alas(7) },
  { id: 'birds-ala-8', name: 'Marco de ocho alas', style: 'birds-supreme', colors: ['#D9C6FF', '#8E6BE0'], rarity: 'legendario', obtain: alas(8) },
  { id: 'birds-titan', name: 'Marco del titán', style: 'birds-titan', colors: ['#8B9791', '#3DE0D0'], rarity: 'epico', obtain: KRONOS },
  { id: 'birds-dragon', name: 'Marco del dragón', style: 'birds-dragon', colors: ['#D8392B', '#F4B63A'], rarity: 'epico', obtain: IGNAR },
  { id: 'birds-chaos', name: 'Marco del caos', style: 'birds-chaos', colors: ['#E83CC0', '#3DD9E8'], rarity: 'legendario', obtain: ZERATH },
  { id: 'birds-cosmic', name: 'Marco cósmico', style: 'birds-cosmic', colors: ['#1D3F8F', '#5FB8FF'], rarity: 'legendario', obtain: ASTRION },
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
  // Camino de niveles (docs/NIVELES.md): solo subiendo de nivel.
  { id: 'marte',     name: 'Desierto de Marte', colors: ['#2A0F0A', '#6B2A1A', '#E76F51', '#F4A261', '#FFE8A3'], rarity: 'raro',  obtain: level(27) },
  { id: 'medianoche', name: 'Medianoche',    colors: ['#05060F', '#141A3A', '#3A4A9F', '#8FA3FF', '#FFE66D'], rarity: 'raro',  obtain: level(32) },
  { id: 'menta',     name: 'Menta',          colors: ['#06231F', '#0F4C43', '#2EC4B6', '#CBF3F0', '#FF9F1C'], rarity: 'raro',  obtain: level(47) },
  { id: 'nebulosa',  name: 'Nebulosa rosa',  colors: ['#1A0B2E', '#4A1766', '#C2409F', '#FF8FC7', '#7CF5C4'], rarity: 'epico', obtain: level(52) },
  { id: 'tormenta',  name: 'Rayos y truenos', colors: ['#0A1118', '#1F2D3A', '#4A6FA5', '#FFE066', '#F8F9FA'], rarity: 'epico', obtain: level(67) },
  { id: 'arrecife',  name: 'Arrecife de coral', colors: ['#061A2B', '#0B4F6C', '#FF6F61', '#FFB5A7', '#7CF5C4'], rarity: 'epico', obtain: level(72) },
  { id: 'tesoro',    name: 'Isla del tesoro', colors: ['#1F1503', '#5C3D0A', '#D4A017', '#FFE08A', '#FFFFFF'], rarity: 'epico', obtain: level(87) },
  { id: 'bigbang',   name: 'Big Bang',       colors: ['#07031A', '#2A0E5C', '#F72585', '#4CC9F0', '#FFD166'], rarity: 'legendario', obtain: level(92) },
];

// Títulos que aparecen bajo el nombre del jugador.
// Los rangos (shared/levels.js: Cadete, Explorador, Piloto…) también se ven junto al nombre: un título solo nombra un
// rango si se da en un nivel de ese rango o más alto (docs/NIVELES.md §5). Por eso cambiaron de nombre, sin cambiar de
// id ni de nivel, novato («Explorador novato»), piloto («Piloto estelar»), capitan («Capitán galáctico»),
// comandante («Comandante cósmico») y leyenda («Leyenda del universo»). Los de Multiplica Birds son la excepción: «Leyenda Matemática» y otros cuatro
// conservan el nombre que tienen en su juego, y se ganan allí con algo muy difícil.
export const TITLES = [
  { id: 'novato',      name: 'Aprendiz espacial',     rarity: 'comun', obtain: free },
  { id: 'curioso',     name: 'Mente curiosa',         rarity: 'comun', obtain: level(3) },
  { id: 'cadete',      name: 'Cadete espacial',       rarity: 'comun', obtain: level(6) },
  { id: 'piloto',      name: 'Explorador estelar',    rarity: 'raro',  obtain: level(12) },
  { id: 'capitan',     name: 'Piloto galáctico',      rarity: 'raro',  obtain: level(20) },
  { id: 'comandante',  name: 'Navegante cósmico',     rarity: 'epico', obtain: level(35) },
  { id: 'leyenda',     name: 'Comandante del universo', rarity: 'legendario', obtain: level(50) },
  // Camino de niveles (docs/NIVELES.md): uno por tramo, en los niveles acabados en 4.
  { id: 'trotaplanetas', name: 'Trotaplanetas',       rarity: 'raro',  obtain: level(14) },
  { id: 'saltalunas',  name: 'Saltalunas',            rarity: 'raro',  obtain: level(24) },
  { id: 'estrellafugaz', name: 'Cazacometas',          rarity: 'raro',  obtain: level(34) },
  { id: 'turboneuronas', name: 'Turboneuronas',       rarity: 'epico', obtain: level(44) },
  { id: 'enciclopedia', name: 'Enciclopedia con patas', rarity: 'epico', obtain: level(54) },
  { id: 'lumbrera',    name: 'Lumbrera cósmica',      rarity: 'epico', obtain: level(64) },
  { id: 'crack',       name: 'As de la galaxia',      rarity: 'epico', obtain: level(74) },
  { id: 'supermente',  name: 'Supermente',            rarity: 'legendario', obtain: level(84) },
  { id: 'leyendaviva', name: 'Leyenda viva',          rarity: 'legendario', obtain: level(94) },
  { id: 'cerebrito',   name: 'Cerebrito',             rarity: 'raro',  obtain: { type: 'achievement', value: 'aciertos-500' } },
  { id: 'rayo',        name: 'Más rápido que la luz', rarity: 'raro',  obtain: { type: 'achievement', value: 'rapido-50' } },
  { id: 'imparable',   name: 'Imparable',             rarity: 'epico', obtain: { type: 'achievement', value: 'combo-15' } },
  { id: 'cazajefes',   name: 'Cazajefes',             rarity: 'epico', obtain: { type: 'achievement', value: 'aventura-5-jefes' } },
  { id: 'coleccionista', name: 'Coleccionista',       rarity: 'epico', obtain: { type: 'achievement', value: 'planetas-10' } },
  { id: 'constante',   name: 'Constante como el Sol', rarity: 'epico', obtain: { type: 'achievement', value: 'racha-30-dias' } },
  { id: 'campeon',     name: 'Campeón de la galaxia', rarity: 'legendario', obtain: { type: 'league', value: 'leyenda' } },
  { id: 'sabio',       name: 'Gran Sabio',            rarity: 'legendario', obtain: { type: 'achievement', value: 'aventura-completa' } },
  // Clásicos (docs/CLASICOS.md §9.4)
  { id: 'lince',       name: 'Vista de lince',        rarity: 'raro',  obtain: { type: 'achievement', value: 'clasicos-pillar' } },
  { id: 'sin-borron',  name: 'Ni un borrón',          rarity: 'raro',  obtain: { type: 'achievement', value: 'clasicos-sin-fallo' } },
  { id: 'buena-mesa',  name: 'El alma de la mesa',    rarity: 'raro',  obtain: { type: 'achievement', value: 'clasicos-mesa-llena' } },
  { id: 'buen-ojo',    name: 'Buen ojo',              rarity: 'raro',  obtain: { type: 'achievement', value: 'ajedrez-retos' } },      // docs/AJEDREZ.md §9.3
  // Modo torneo (docs/TORNEO.md §11.2).
  { id: 'vozgrada',    name: 'La voz de la grada',    rarity: 'raro',  obtain: { type: 'achievement', value: 'torneo-grada' } },
  { id: 'nomerindo',   name: 'Nunca me rindo',        rarity: 'raro',  obtain: { type: 'achievement', value: 'torneo-no-me-rindo' } },
  { id: 'almatorneo',  name: 'Alma de torneo',        rarity: 'epico', obtain: { type: 'achievement', value: 'torneo-dias' } },
  // Multiplica Birds: los nombres son los del juego, menos dos que ya tenía la web («Pico de Acero» era «Superviviente» y «Pico Relámpago», «Más Rápido que la Luz»).
  { id: 'birds-maestro-tablas', name: 'Maestro de las Tablas', rarity: 'epico', obtain: birds('Acierta 20 multiplicaciones de cada tabla, del 2 al 12', 'tablas', { n: 20 }) },
  { id: 'birds-destructor', name: 'Destructor de Fortalezas', rarity: 'raro', obtain: birds('Rompe 2000 bloques', 'bloques', { n: 2000 }) },
  { id: 'birds-cazador', name: 'Cazador de Jefes', rarity: 'epico', obtain: birds('Vence 20 veces a un jefe', 'victorias-jefes', { n: 20 }) },
  { id: 'birds-coleccionista', name: 'Coleccionista Legendario', rarity: 'legendario', obtain: birds('Reúne 60 adornos', 'adornos', { n: 60 }) },
  { id: 'birds-rey-caos', name: 'Rey del Caos', rarity: 'legendario', obtain: birds('Llega al piso 20 de la Torre del Caos', 'torre', { piso: 20 }) },
  { id: 'birds-leyenda-mates', name: 'Leyenda Matemática', rarity: 'legendario', obtain: birds('Acierta 2000 multiplicaciones', 'aciertos', { n: 2000 }) },
  { id: 'birds-leyenda-multiverso', name: 'Leyenda del Multiverso', rarity: 'legendario', obtain: ASTRION },
  { id: 'birds-vencedor-titanes', name: 'Vencedor de Titanes', rarity: 'epico', obtain: KRONOS },
  { id: 'birds-domador-dragones', name: 'Domador de Dragones', rarity: 'epico', obtain: IGNAR },
  { id: 'birds-caminante-caos', name: 'Caminante del Caos', rarity: 'epico', obtain: ZERATH },
  { id: 'birds-escalador', name: 'Escalador de la Torre', rarity: 'raro', obtain: birds('Llega al piso 10 de la Torre del Caos', 'torre', { piso: 10 }) },
  { id: 'birds-pico-acero', name: 'Pico de Acero', rarity: 'raro', obtain: birds('Aguanta 10 oleadas en Supervivencia', 'oleadas', { n: 10 }) },
  { id: 'birds-senor-guaridas', name: 'Señor de las Guaridas', rarity: 'legendario', obtain: birds('Vence a los seis jefes de las guaridas', 'guaridas', { n: 6 }) },
  { id: 'birds-heroe-ascendido', name: 'Héroe Ascendido', rarity: 'legendario', obtain: birds('Completa un mundo ascendido', 'ascendidos', { n: 1 }) },
  { id: 'birds-especialista', name: 'Especialista', rarity: 'epico', obtain: birds('Supera el desafío «Especialista»', 'legendario', { reto: 'one_bird_five' }) },
  { id: 'birds-intocable', name: 'Intocable', rarity: 'legendario', obtain: birds('Supera el desafío «Intocable»', 'legendario', { reto: 'boss_no_damage' }) },
  { id: 'birds-mente-imparable', name: 'Mente Imparable', rarity: 'epico', obtain: birds('Supera el desafío «Racha imparable»', 'legendario', { reto: 'streak_20' }) },
  { id: 'birds-demoledor', name: 'Demoledor Exprés', rarity: 'epico', obtain: birds('Supera el desafío «Demolición exprés»', 'legendario', { reto: 'two_shots' }) },
  { id: 'birds-puro-talento', name: 'Puro Talento', rarity: 'epico', obtain: birds('Supera el desafío «A pico y pala»', 'legendario', { reto: 'no_abilities' }) },
  { id: 'birds-azote-elites', name: 'Azote de Élites', rarity: 'epico', obtain: birds('Supera el desafío «Cazador de élites»', 'legendario', { reto: 'elite_gauntlet' }) },
  { id: 'birds-pico-relampago', name: 'Pico Relámpago', rarity: 'legendario', obtain: birds('Supera el desafío «Contrarreloj legendario»', 'legendario', { reto: 'legend_boss_time' }) },
  { id: 'birds-leyenda-desafios', name: 'Leyenda de los Desafíos', rarity: 'legendario', obtain: birds('Supera los siete desafíos legendarios', 'legendarios', { n: 7 }) },
  { id: 'birds-estrella-dorada', name: 'Estrella Dorada', rarity: 'raro', obtain: alas(3) },
  { id: 'birds-corazon-diamante', name: 'Corazón de Diamante', rarity: 'epico', obtain: alas(5) },
  { id: 'birds-gran-maestro', name: 'Gran Maestro', rarity: 'epico', obtain: alas(6) },
  { id: 'birds-leyenda-viviente', name: 'Leyenda Viviente', rarity: 'legendario', obtain: alas(7) },
  { id: 'birds-leyenda-suprema', name: 'Leyenda Suprema', rarity: 'legendario', obtain: alas(8) },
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
