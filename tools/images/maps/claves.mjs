// LISTA CERRADA de los mapas y planos de «tocar el mapa» (docs/MAPAS.md §4): sus zonas, con la clave que se usa en las preguntas y el
// nombre que ven los niños al corregir, y los puntos donde se puede poner la chincheta «Estás aquí».
// Es la única fuente de los nombres: los dibujos (tools/images/maps/*.mjs) los cogen de aquí, y el validador deja escribir preguntas
// de un mapa que aún no está dibujado. No necesita nada instalado.
//   node tools/images/maps/claves.mjs [mapa …]    → la lista, o las claves y los nombres de esos mapas
//
//   name     cómo se llama el mapa (herramientas y profes)      what     qué es cada zona, en singular
//   d        dificultades para las que sirve                    told     true = los rótulos se ven en el dibujo (leer el plano es parte del juego)
//   compass  true = el norte está arriba y se dice «al norte»   zones    clave → nombre, tal como va dentro de una frase: «la biblioteca», «Aragón»
//   points   sitios para la chincheta, además de las propias zonas
import { fileURLToPath } from 'node:url';

/** «España» → «espana»; «Costa de Marfil» → «costa-de-marfil». */
export const slug = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Zonas cuya clave sale del nombre, quitando el artículo: «la biblioteca» → biblioteca. */
const named = (...names) => Object.fromEntries(names.map((name) => [slug(name.replace(/^(?:el|la|los|las) /, '')), name]));
/** Estaciones: la clave va sin «la estación». */
const stations = (...names) => Object.fromEntries(names.map((name) => [slug(name), `la estación ${name}`]));
/** Casillas de una cuadrícula: a1…f6. La letra es la columna (de izquierda a derecha) y el número, la fila (de arriba abajo). */
const cells = (columns, rows) => Object.fromEntries([...columns].flatMap((column) => Array.from({ length: rows }, (_, i) => [`${column}${i + 1}`, `la casilla ${column.toUpperCase()}${i + 1}`])));

const EUROPA = ['Albania', 'Alemania', 'Andorra', 'Austria', 'Bélgica', 'Bielorrusia', 'Bosnia y Herzegovina', 'Bulgaria', 'Chipre', 'Croacia', 'Dinamarca', 'Eslovaquia', 'Eslovenia', 'España', 'Estonia', 'Finlandia', 'Francia', 'Grecia',
  'Hungría', 'Irlanda', 'Islandia', 'Italia', 'Letonia', 'Lituania', 'Luxemburgo', 'Macedonia del Norte', 'Malta', 'Moldavia', 'Montenegro', 'Noruega', 'los Países Bajos', 'Polonia', 'Portugal', 'el Reino Unido', 'la República Checa', 'Rumanía', 'Rusia', 'Suecia', 'Suiza', 'Turquía', 'Ucrania'];

export const MAPS = {
  // ───────── España ─────────
  'espana-comunidades': {
    name: 'Comunidades y ciudades autónomas', what: 'comunidad autónoma', d: [1, 2, 3, 4], compass: true,
    zones: named('Andalucía', 'Aragón', 'Asturias', 'Canarias', 'Cantabria', 'Castilla y León', 'Castilla-La Mancha', 'Cataluña', 'la Comunidad Valenciana', 'Extremadura', 'Galicia', 'las Islas Baleares', 'La Rioja', 'Madrid', 'Murcia', 'Navarra', 'el País Vasco', 'Ceuta', 'Melilla'),
  },
  'espana-provincias': {
    name: 'Provincias', what: 'provincia', d: [3, 4], compass: true,
    zones: named('A Coruña', 'Álava', 'Albacete', 'Alicante', 'Almería', 'Asturias', 'Ávila', 'Badajoz', 'Barcelona', 'Bizkaia', 'Burgos', 'Cáceres', 'Cádiz', 'Cantabria', 'Castellón', 'Ciudad Real', 'Córdoba', 'Cuenca', 'Gipuzkoa', 'Girona', 'Granada', 'Guadalajara',
      'Huelva', 'Huesca', 'las Islas Baleares', 'Jaén', 'La Rioja', 'Las Palmas', 'León', 'Lleida', 'Lugo', 'Madrid', 'Málaga', 'Murcia', 'Navarra', 'Ourense', 'Palencia', 'Pontevedra', 'Salamanca', 'Santa Cruz de Tenerife', 'Segovia', 'Sevilla', 'Soria', 'Tarragona', 'Teruel', 'Toledo',
      'Valencia', 'Valladolid', 'Zamora', 'Zaragoza'),
  },
  'espana-vecinos': {
    name: 'España, sus vecinos y sus mares', what: 'país o mar', d: [1, 2], compass: true,
    zones: named('España', 'Portugal', 'Francia', 'Andorra', 'Marruecos', 'el mar Cantábrico', 'el mar Mediterráneo', 'el océano Atlántico'),
  },
  'espana-rios': {
    name: 'Ríos de España', what: 'río', d: [2, 3, 4], compass: true, // cada zona es la línea del río; de fondo, las comunidades
    zones: named('el Miño', 'el Duero', 'el Tajo', 'el Guadiana', 'el Guadalquivir', 'el Ebro', 'el Júcar', 'el Segura', 'el Turia'),
  },
  'espana-relieve': {
    name: 'Montañas y llanuras de España', what: 'sitio del relieve', d: [3, 4], compass: true,
    zones: named('los Pirineos', 'la cordillera Cantábrica', 'el sistema Ibérico', 'el sistema Central', 'los Montes de Toledo', 'Sierra Morena', 'las cordilleras Béticas', 'el macizo Galaico', 'la meseta Norte', 'la meseta Sur', 'el valle del Ebro', 'el valle del Guadalquivir'),
  },
  'espana-ciudades': {
    name: 'Ciudades de España', what: 'ciudad', d: [2, 3, 4], compass: true, // puntos sobre el mapa de comunidades
    zones: named('A Coruña', 'Santiago de Compostela', 'Oviedo', 'Santander', 'Bilbao', 'Pamplona', 'Logroño', 'Zaragoza', 'Barcelona', 'Valladolid', 'Madrid', 'Toledo', 'Mérida', 'Valencia', 'Alicante', 'Murcia', 'Sevilla', 'Málaga', 'Almería', 'Palma', 'Las Palmas de Gran Canaria', 'Santa Cruz de Tenerife', 'Ceuta', 'Melilla'),
  },
  'islas-canarias': {
    name: 'Islas Canarias', what: 'isla', d: [2, 3, 4], compass: true,
    zones: named('El Hierro', 'La Palma', 'La Gomera', 'Tenerife', 'Gran Canaria', 'Fuerteventura', 'Lanzarote'),
  },
  'islas-baleares': { name: 'Islas Baleares', what: 'isla', d: [2, 3, 4], compass: true, zones: named('Mallorca', 'Menorca', 'Ibiza', 'Formentera') },

  // ───────── Europa ─────────
  europa: { name: 'Países de Europa', what: 'país', d: [2, 3, 4], compass: true, zones: named(...EUROPA) }, // sin Serbia ni Kosovo (frontera en disputa) ni los países diminutos
  'europa-de-cerca': {
    name: 'El centro y el oeste de Europa, de cerca', what: 'país', d: [3, 4], compass: true,
    zones: named('Alemania', 'Andorra', 'Austria', 'Bélgica', 'Croacia', 'Dinamarca', 'Eslovenia', 'España', 'Francia', 'Irlanda', 'Italia', 'Liechtenstein', 'Luxemburgo', 'Mónaco', 'los Países Bajos', 'Polonia', 'Portugal', 'el Reino Unido', 'la República Checa', 'San Marino', 'Suiza', 'la Ciudad del Vaticano'),
  },
  'europa-rios': {
    name: 'Ríos de Europa', what: 'río', d: [3, 4], compass: true, // de fondo, los países
    zones: named('el Danubio', 'el Rin', 'el Volga', 'el Loira', 'el Sena', 'el Ródano', 'el Po', 'el Elba', 'el Vístula', 'el Támesis', 'el Tajo', 'el Dniéper'),
  },
  'europa-mares': {
    name: 'Mares de Europa', what: 'mar', d: [2, 3, 4], compass: true,
    zones: named('el océano Atlántico', 'el mar Mediterráneo', 'el mar del Norte', 'el mar Báltico', 'el mar Negro', 'el mar Caspio', 'el mar Adriático', 'el mar Egeo', 'el mar Cantábrico', 'el océano Ártico'),
  },

  // ───────── El mundo ─────────
  'mundo-continentes': {
    name: 'Continentes y océanos', what: 'continente u océano', d: [1, 2], compass: true,
    zones: named('África', 'América', 'la Antártida', 'Asia', 'Europa', 'Oceanía', 'el océano Atlántico', 'el océano Pacífico', 'el océano Índico', 'el océano Ártico', 'el océano Antártico'),
  },
  'mundo-paises': { // los grandes o muy conocidos; los demás se ven, pero no se tocan
    name: 'Países grandes y conocidos del mundo', what: 'país', d: [2, 3, 4], compass: true,
    zones: named('Alemania', 'Angola', 'Arabia Saudí', 'Argelia', 'Argentina', 'Australia', 'Bolivia', 'Brasil', 'Canadá', 'Chile', 'China', 'Colombia', 'Cuba', 'Egipto', 'España', 'Estados Unidos', 'Etiopía', 'Filipinas', 'Finlandia', 'Francia', 'India', 'Indonesia', 'Irán', 'Islandia', 'Italia', 'Japón',
      'Kazajistán', 'Kenia', 'Libia', 'Madagascar', 'Marruecos', 'México', 'Mongolia', 'Nigeria', 'Noruega', 'Nueva Zelanda', 'Perú', 'Polonia', 'Portugal', 'el Reino Unido', 'la República Democrática del Congo', 'Rusia', 'Sudáfrica', 'Suecia', 'Tailandia', 'Turquía', 'Ucrania', 'Venezuela', 'Vietnam'),
  },
  'mundo-lineas': {
    name: 'Las líneas imaginarias del mundo', what: 'línea', d: [3, 4], compass: true,
    zones: named('el ecuador', 'el trópico de Cáncer', 'el trópico de Capricornio', 'el círculo polar ártico', 'el círculo polar antártico', 'el meridiano de Greenwich'),
  },
  'mundo-coordenadas': { // cruces de la red, cada 30°; latitud 60n…60s y longitud 150o…150e. Se ven los grados en los bordes
    name: 'Latitud y longitud', what: 'cruce', d: [4], compass: true,
    zones: Object.fromEntries([['60n', '60° N'], ['30n', '30° N'], ['0', '0°'], ['30s', '30° S'], ['60s', '60° S']].flatMap(([lat, a]) => [['150o', '150° O'], ['120o', '120° O'], ['90o', '90° O'], ['60o', '60° O'], ['30o', '30° O'], ['0', '0°'], ['30e', '30° E'], ['60e', '60° E'], ['90e', '90° E'], ['120e', '120° E'], ['150e', '150° E']]
      .map(([lon, b]) => [`${lat}-${lon}`, `el cruce ${a}, ${b}`]))),
  },
  'america-del-norte': {
    name: 'América del Norte, América Central y el Caribe', what: 'país', d: [3, 4], compass: true,
    zones: named('Canadá', 'Estados Unidos', 'México', 'Guatemala', 'Belice', 'El Salvador', 'Honduras', 'Nicaragua', 'Costa Rica', 'Panamá', 'Cuba', 'Jamaica', 'Haití', 'la República Dominicana'),
  },
  'america-del-sur': {
    name: 'América del Sur', what: 'país', d: [2, 3, 4], compass: true,
    zones: named('Colombia', 'Venezuela', 'Guyana', 'Surinam', 'Ecuador', 'Perú', 'Brasil', 'Bolivia', 'Paraguay', 'Uruguay', 'Chile', 'Argentina'),
  },
  africa: { // el Sáhara Occidental se ve, sin zona
    name: 'Países de África', what: 'país', d: [3, 4], compass: true,
    zones: named('Angola', 'Argelia', 'Benín', 'Botsuana', 'Burkina Faso', 'Burundi', 'Camerún', 'Chad', 'Costa de Marfil', 'Egipto', 'Eritrea', 'Esuatini', 'Etiopía', 'Gabón', 'Gambia', 'Ghana', 'Guinea', 'Guinea Ecuatorial', 'Guinea-Bisáu', 'Kenia', 'Lesoto', 'Liberia', 'Libia', 'Madagascar', 'Malaui', 'Mali', 'Marruecos', 'Mauritania',
      'Mozambique', 'Namibia', 'Níger', 'Nigeria', 'la República Centroafricana', 'la República del Congo', 'la República Democrática del Congo', 'Ruanda', 'Senegal', 'Sierra Leona', 'Somalia', 'Sudáfrica', 'Sudán', 'Sudán del Sur', 'Tanzania', 'Togo', 'Túnez', 'Uganda', 'Yibuti', 'Zambia', 'Zimbabue'),
  },
  asia: { // Israel, Palestina, Siria y Taiwán se ven, sin zona
    name: 'Países de Asia', what: 'país', d: [3, 4], compass: true,
    zones: named('Afganistán', 'Arabia Saudí', 'Bangladés', 'Bután', 'Camboya', 'China', 'Corea del Norte', 'Corea del Sur', 'los Emiratos Árabes Unidos', 'Filipinas', 'India', 'Indonesia', 'Irak', 'Irán', 'Japón', 'Jordania', 'Kazajistán', 'Laos', 'Malasia', 'Mongolia', 'Myanmar', 'Nepal', 'Omán', 'Pakistán', 'Rusia', 'Sri Lanka', 'Tailandia', 'Turquía', 'Uzbekistán', 'Vietnam', 'Yemen'),
  },

  // ───────── Orientarse ─────────
  'rosa-vientos': { // solo está escrita la N; `say` va con «arriba», no con «al norte», que sería la respuesta
    name: 'Rosa de los vientos', what: 'rumbo', d: [1, 2, 3], compass: false,
    zones: { n: 'el norte', ne: 'el noreste', e: 'el este', se: 'el sureste', s: 'el sur', so: 'el suroeste', o: 'el oeste', no: 'el noroeste' },
  },
  'rosa-16': { // solo está escrita la N
    name: 'Rosa de los vientos de 16 rumbos', what: 'rumbo', d: [4], compass: false,
    zones: {
      n: 'el norte', nne: 'el nornoreste', ne: 'el noreste', ene: 'el estenoreste', e: 'el este', ese: 'el estesureste', se: 'el sureste', sse: 'el sursureste', s: 'el sur', sso: 'el sursuroeste', so: 'el suroeste', oso: 'el oestesuroeste',
      o: 'el oeste', ono: 'el oestenoroeste', no: 'el noroeste', nno: 'el nornoroeste',
    },
  },
  prado: { // un árbol en medio y una cosa en cada rumbo; con rosa de los vientos en una esquina
    name: 'El prado del árbol', what: 'sitio', d: [1, 2], compass: false, told: true,
    zones: named('el árbol', 'el molino', 'la iglesia', 'el pozo', 'el puente', 'la granja', 'la tienda de campaña', 'el lago', 'la cueva'),
    // norte: molino · noreste: iglesia · este: pozo · sureste: puente · sur: granja · suroeste: tienda-de-campana · oeste: lago · noroeste: cueva
  },

  // ───────── Planos ─────────
  clase: {
    name: 'La clase desde arriba', what: 'sitio de la clase', d: [1, 2], compass: false, told: true, // la pizarra, arriba. Mesas del 1 al 6: dos filas de tres
    zones: { ...named('la pizarra', 'el escritorio', 'la puerta', 'la ventana', 'el rincón de lectura', 'el perchero', 'el ordenador', 'la papelera', 'la pecera'), ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`mesa-${n}`, `la mesa ${n}`])) },
  },
  cole: {
    name: 'El plano del cole', what: 'sitio del cole', d: [1, 2, 3], compass: true, told: true,
    zones: named('la biblioteca', 'el patio', 'el comedor', 'el gimnasio', 'la clase de 1.º', 'la clase de 2.º', 'la clase de 3.º', 'la sala de música', 'la secretaría', 'los baños', 'el pasillo', 'el huerto'),
    points: ['entrada', 'pasillo-oeste', 'pasillo-centro', 'pasillo-este', 'patio-centro'],
  },
  habitacion: { name: 'Mi habitación desde arriba', what: 'cosa', d: [1], compass: false, told: true, zones: named('la cama', 'el armario', 'la mesa', 'la silla', 'la mesilla', 'la ventana', 'la puerta', 'la estantería', 'la alfombra', 'la caja de juguetes') },
  casa: {
    name: 'El plano de la casa', what: 'habitación', d: [1, 2], compass: false, told: true,
    zones: named('la cocina', 'el salón', 'el baño', 'el dormitorio grande', 'el dormitorio pequeño', 'el recibidor', 'el pasillo', 'la terraza'), points: ['puerta-de-la-calle', 'pasillo-centro'],
  },
  zoo: {
    name: 'El plano del zoo', what: 'sitio del zoo', d: [1, 2], compass: true, told: true,
    zones: named('los leones', 'las jirafas', 'los elefantes', 'los monos', 'los pingüinos', 'los osos', 'los cocodrilos', 'los loros', 'los delfines', 'la tienda', 'la cafetería', 'los baños'),
    points: ['entrada', 'cruce-norte', 'cruce-sur'],
  },
  parque: {
    name: 'El parque', what: 'sitio del parque', d: [1, 2], compass: true, told: true,
    zones: named('el tobogán', 'los columpios', 'el arenero', 'la fuente', 'el estanque', 'el quiosco', 'la pista de patinaje', 'el merendero', 'el roble', 'el escenario'), points: ['puerta-norte', 'puerta-sur', 'puerta-este', 'puerta-oeste'],
  },
  barrio: { // manzanas en 4 columnas × 3 filas, separadas por calles con nombre. Los edificios, por filas: cole panaderia farmacia parque / biblioteca mercado cine ayuntamiento / museo hospital polideportivo estacion
    name: 'El barrio', what: 'sitio del barrio', d: [2, 3, 4], compass: true, told: true,
    zones: named('el cole', 'la panadería', 'la farmacia', 'el parque', 'la biblioteca', 'el mercado', 'el cine', 'el ayuntamiento', 'el museo', 'el hospital', 'el polideportivo', 'la estación'),
    // Cruces: x1…x3 = las tres calles de arriba abajo (Luna, Sol y Estrella), de oeste a este; y1, y2 = las dos de lado a lado (Mayor y del Río), de norte a sur.
    points: ['x1-y1', 'x2-y1', 'x3-y1', 'x1-y2', 'x2-y2', 'x3-y2', 'puerta-del-cole', 'puerta-de-la-estacion', 'puerta-del-mercado'],
  },
  'barrio-calles': { // el mismo barrio; aquí se tocan las calles
    name: 'Las calles del barrio', what: 'calle', d: [2, 3], compass: true, told: true,
    zones: named('la calle de la Luna', 'la calle del Sol', 'la calle de la Estrella', 'la calle Mayor', 'la calle del Río'),
  },
  callejero: { name: 'Callejero con cuadrícula', what: 'casilla', d: [2, 3, 4], compass: true, zones: cells('abcdefgh', 6) }, // ciudad inventada; en `say`, qué se ve en la casilla
  metro: { // tres líneas de 6 estaciones, L1 roja, L2 azul y L3 verde, con números además de color
    name: 'El plano del metro', what: 'estación', d: [2, 3, 4], compass: false, told: true,
    zones: stations('Puerto', 'Faro', 'Plaza Mayor', 'Museo', 'Estadio', 'Aeropuerto', 'Molino', 'Mercado', 'Teatro', 'Universidad', 'Hospital', 'Playa', 'Zoo', 'Río', 'Jardín Botánico'),
    // L1: puerto faro plaza-mayor museo estadio aeropuerto · L2: molino mercado plaza-mayor teatro universidad hospital · L3: playa zoo mercado rio museo jardin-botanico. Transbordos: plaza-mayor (1-2), mercado (2-3), museo (1-3)
  },
  'isla-tesoro': { name: 'La isla del tesoro', what: 'casilla', d: [1, 2, 3], compass: true, zones: cells('abcdef', 6) }, // letras arriba (A-F) y números a la izquierda (1-6). Qué hay en cada una, en docs/MAPAS.md §4
  'puntos-ejes': { // clave 3-4 = 3 a la derecha y 4 hacia arriba; ejes con números del 0 al 6
    name: 'Puntos con coordenadas', what: 'punto', d: [3, 4], compass: false,
    zones: Object.fromEntries(Array.from({ length: 7 }, (_, x) => Array.from({ length: 7 }, (__, y) => [`${x}-${y}`, `el punto (${x}, ${y})`])).flat()),
  },
  senderos: { // campo con símbolos y su leyenda al lado; sin rótulos: se lee la leyenda. Cada casilla del fondo mide 1 km
    name: 'El mapa de senderos', what: 'sitio', d: [2, 3, 4], compass: true, told: true,
    zones: named('el refugio', 'el camping', 'la fuente', 'el mirador', 'la ermita', 'el puente', 'la cascada', 'la cueva', 'el aparcamiento', 'el embarcadero'),
  },
  'mapa-tiempo': { // España por zonas, con un símbolo y una temperatura en cada una (§4). Lleva leyenda
    name: 'El mapa del tiempo', what: 'zona', d: [1, 2, 3], compass: true,
    zones: named('Galicia', 'el Cantábrico', 'los Pirineos', 'Castilla y León', 'Madrid y La Mancha', 'Cataluña', 'Levante', 'Andalucía', 'Baleares', 'Canarias'),
  },
  'curvas-nivel': { // dos montañas con sus curvas, cotas en metros y un río
    name: 'Curvas de nivel', what: 'sitio', d: [3, 4], compass: true, // sin rótulos: solo las cotas y las curvas
    zones: named('la cima más alta', 'la cima más baja', 'la ladera empinada', 'la ladera suave', 'el collado', 'el valle del río', 'el lago', 'el pueblo'),
  },
  'ruta-coche': { // pueblos inventados, carreteras con sus kilómetros y barra de escala (1 cm = 10 km)
    name: 'La ruta en coche', what: 'pueblo', d: [3, 4], compass: true, told: true,
    zones: named('Villarroble', 'Puentenuevo', 'Fuenteclara', 'Montealto', 'Rioclaro', 'Castilviejo', 'Valdeolmos', 'Marazul', 'Torreluna', 'Peñablanca'),
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const asked = process.argv.slice(2);
  for (const id of asked.length ? asked : Object.keys(MAPS)) {
    const map = MAPS[id];
    if (!map) { console.error(`No hay ningún mapa «${id}».`); process.exitCode = 1; continue; }
    console.log(`${id}: ${map.name} · dificultades ${map.d.join(', ')} · ${Object.keys(map.zones).length} zonas${map.points ? ` · puntos ${map.points.join(', ')}` : ''}`);
    if (asked.length) for (const [key, name] of Object.entries(map.zones)) console.log(`  ${key.padEnd(34)} ${name}`);
  }
}
