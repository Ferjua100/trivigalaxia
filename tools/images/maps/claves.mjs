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

  // ═════════ Los de la segunda tanda (docs/MAPAS.md §4): 42 más, detrás de los de siempre para no moverlos ═════════
  // Los sitios de los mapas de puntos, en datos/sitios.mjs; ríos, montañas, desiertos, penínsulas y mares, en datos/natural-earth.json.

  // ───────── El mundo ─────────
  caribe: { // Estados Unidos y las islas que no son zona se ven
    name: 'El Caribe y América Central, de cerca', what: 'país o isla', d: [2, 3, 4], compass: true,
    zones: named('México', 'Guatemala', 'Belice', 'El Salvador', 'Honduras', 'Nicaragua', 'Costa Rica', 'Panamá', 'Colombia', 'Venezuela', 'Cuba', 'Jamaica', 'Haití', 'la República Dominicana', 'Puerto Rico', 'las Bahamas', 'Barbados', 'Trinidad y Tobago'),
  },
  oceania: { // los 14 países; las islas de otros países se ven, sin zona. El Pacífico, sin cortar por 180°
    name: 'Países de Oceanía', what: 'país', d: [2, 3, 4], compass: true,
    zones: named('Australia', 'Nueva Zelanda', 'Papúa Nueva Guinea', 'las Islas Salomón', 'Vanuatu', 'Fiyi', 'Samoa', 'Tonga', 'Tuvalu', 'Kiribati', 'Nauru', 'las Islas Marshall', 'Micronesia', 'Palaos'),
  },
  'sudeste-asiatico': {
    name: 'El sudeste de Asia', what: 'país', d: [3, 4], compass: true,
    zones: named('Myanmar', 'Tailandia', 'Laos', 'Camboya', 'Vietnam', 'Malasia', 'Singapur', 'Indonesia', 'Brunéi', 'Filipinas', 'Timor Oriental'),
  },
  'america-capitales': { // un punto por capital sobre los países en claro
    name: 'Capitales de América', what: 'capital', d: [2, 3, 4], compass: true,
    zones: named('Ottawa', 'Washington', 'Ciudad de México', 'La Habana', 'Kingston', 'Santo Domingo', 'Ciudad de Guatemala', 'San José', 'Ciudad de Panamá', 'Caracas', 'Bogotá', 'Georgetown', 'Quito', 'Lima', 'Brasilia', 'Sucre', 'Asunción', 'Santiago de Chile', 'Buenos Aires'),
  },
  'asia-capitales': {
    name: 'Capitales de Asia', what: 'capital', d: [3, 4], compass: true,
    zones: named('Ankara', 'Bagdad', 'Teherán', 'Riad', 'Mascate', 'Kabul', 'Islamabad', 'Nueva Delhi', 'Katmandú', 'Daca', 'Bangkok', 'Hanói', 'Nom Pen', 'Kuala Lumpur', 'Manila', 'Pekín', 'Seúl', 'Tokio', 'Ulán Bator', 'Astaná', 'Taskent'),
  },
  'africa-capitales': { // Pretoria es una de las tres capitales de Sudáfrica: el enunciado lo dice
    name: 'Capitales de África', what: 'capital', d: [3, 4], compass: true,
    zones: named('Rabat', 'Argel', 'Túnez', 'Trípoli', 'El Cairo', 'Jartum', 'Adís Abeba', 'Mogadiscio', 'Nairobi', 'Kampala', 'Kinsasa', 'Luanda', 'Abuya', 'Acra', 'Bamako', 'Dakar', 'Nuakchot', 'Lusaka', 'Maputo', 'Pretoria', 'Windhoek', 'Antananarivo'),
  },
  'mundo-rios': { // cada zona es la línea del río; de fondo, la tierra sin fronteras
    name: 'Grandes ríos del mundo', what: 'río', d: [2, 3, 4], compass: true,
    zones: named('el Amazonas', 'el Paraná', 'el Orinoco', 'el Misisipi', 'el San Lorenzo', 'el Nilo', 'el Congo', 'el Níger', 'el Zambeze', 'el Danubio', 'el Volga', 'el Obi', 'el Yeniséi', 'el Lena', 'el Ganges', 'el Indo', 'el Yangtsé', 'el río Amarillo', 'el Mekong', 'el Murray'),
  },
  'mundo-montanas': {
    name: 'Grandes montañas del mundo', what: 'cordillera', d: [2, 3, 4], compass: true,
    zones: named('los Andes', 'las Montañas Rocosas', 'los Apalaches', 'los Alpes', 'los Alpes Escandinavos', 'los Urales', 'el Cáucaso', 'el Atlas', 'el macizo Etíope', 'los Drakensberg', 'el Himalaya', 'el Altái', 'la Gran Cordillera Divisoria'),
    points: ['everest', 'aconcagua', 'kilimanjaro', 'mont-blanc', 'denali', 'elbrus', 'monte-cook'],
  },
  'mundo-desiertos': { // con la Antártida entera, que también es un desierto: por eso el mapa baja hasta abajo del todo
    name: 'Desiertos del mundo', what: 'desierto', d: [2, 3, 4], compass: true,
    zones: named('el Sáhara', 'el Kalahari', 'el Namib', 'el desierto de Arabia', 'el desierto de Karakum', 'el Taklamakán', 'el desierto de Gobi', 'el desierto de Thar', 'el Gran Desierto de Victoria', 'el desierto de Sonora', 'el desierto de Atacama', 'el desierto de la Patagonia', 'la Antártida'),
  },
  'mundo-mares': {
    name: 'Mares y golfos del mundo', what: 'mar', d: [2, 3, 4], compass: true,
    zones: named('el mar Caribe', 'el golfo de México', 'la bahía de Hudson', 'el golfo de Alaska', 'el golfo de Guinea', 'el mar Mediterráneo', 'el mar Negro', 'el mar Caspio', 'el mar Rojo', 'el mar Arábigo', 'el golfo de Bengala', 'el mar de China Meridional', 'el mar de Filipinas', 'el mar de Bering', 'el mar de Ojotsk',
      'el mar del Coral', 'el mar de Tasmania', 'el mar del Norte', 'el mar Báltico'),
  },
  'mundo-estrechos': {
    name: 'Estrechos, canales y cabos del mundo', what: 'paso', d: [3, 4], compass: true,
    zones: named('el estrecho de Gibraltar', 'el canal de Panamá', 'el canal de Suez', 'el estrecho de Magallanes', 'el canal de la Mancha', 'el estrecho de Malaca', 'el estrecho del Bósforo', 'el estrecho de Bab el Mandeb', 'el estrecho de Ormuz', 'el canal de Mozambique', 'el estrecho de Cook', 'el estrecho de Torres',
      'el estrecho de Dinamarca', 'el cabo de Buena Esperanza'),
  },
  'mundo-islas': { // islas enteras, sin las fronteras que las parten (Borneo, Nueva Guinea, La Española, Irlanda)
    name: 'Islas del mundo', what: 'isla', d: [2, 3, 4], compass: true,
    zones: named('Groenlandia', 'la isla de Baffin', 'Terranova', 'Islandia', 'Gran Bretaña', 'Irlanda', 'Cuba', 'La Española', 'las islas Galápagos', 'la isla de Pascua', 'las islas Hawái', 'Madagascar', 'Sri Lanka', 'Sumatra', 'Java', 'Borneo', 'Célebes', 'Nueva Guinea', 'Honshu', 'Luzón', 'Tasmania', 'la isla Norte', 'la isla Sur'),
  },
  'mundo-peninsulas': {
    name: 'Penínsulas del mundo', what: 'península', d: [3, 4], compass: true,
    zones: named('la península ibérica', 'la península itálica', 'la península escandinava', 'la península balcánica', 'la península de Anatolia', 'la península arábiga', 'la península del Indostán', 'la península de Indochina', 'la península de Malaca', 'la península de Corea', 'la península de Kamchatka', 'la península de Alaska',
      'la península de Baja California', 'la península de Florida', 'la península de Yucatán'),
  },
  'mundo-husos': { // las 24 franjas iguales de 15°, no la hora de cada país. Arriba va escrito +3, −5… y en el centro 0
    name: 'Los husos horarios', what: 'huso', d: [3, 4], compass: true, told: true,
    zones: Object.fromEntries(Array.from({ length: 24 }, (_, i) => i - 11).map((h) => [h ? `${h < 0 ? 'menos' : 'mas'}-${Math.abs(h)}` : 'cero', `el huso ${h < 0 ? '−' : h ? '+' : ''}${Math.abs(h)}`])),
    points: ['los-angeles', 'chicago', 'nueva-york', 'rio-de-janeiro', 'londres', 'roma', 'el-cairo', 'pekin', 'tokio', 'sidney'],
  },
  'polo-norte': { // visto desde encima del polo: aquí no hay un norte arriba. Groenlandia abajo a la izquierda y Rusia a la derecha
    name: 'El Ártico, desde encima del polo Norte', what: 'sitio', d: [3, 4], compass: false,
    zones: named('el polo Norte', 'el océano Ártico', 'Groenlandia', 'Islandia', 'Canadá', 'Alaska', 'Rusia', 'Noruega', 'Suecia', 'Finlandia', 'las islas Svalbard', 'el estrecho de Bering'),
  },
  'polo-sur': { // visto desde encima del polo, con la península Antártica arriba a la izquierda. Sin las tierras que reclama cada país
    name: 'La Antártida, desde encima del polo Sur', what: 'sitio', d: [2, 3, 4], compass: false,
    zones: named('el polo Sur', 'la península Antártica', 'el mar de Weddell', 'el mar de Ross', 'el monte Erebus', 'el macizo Vinson', 'la base Vostok', 'las bases españolas', 'América del Sur', 'el océano Antártico'),
  },
  'mundo-volcanes': {
    name: 'Volcanes del mundo', what: 'volcán', d: [2, 3, 4], compass: true,
    zones: named('el Teide', 'el Etna', 'el Hekla', 'el Kilimanjaro', 'el Fuji', 'el Krakatoa', 'el Pinatubo', 'el Kliuchevskói', 'el Ruapehu', 'el Erebus', 'el Mauna Loa', 'el monte Santa Helena', 'el Popocatépetl', 'el Cotopaxi', 'el Villarrica'),
  },
  'vuelta-al-mundo': { // la ruta de Magallanes y Elcano (1519-1522), con flechas y sin números: el orden se sigue por la línea
    name: 'La primera vuelta al mundo', what: 'sitio del viaje', d: [1, 2, 3, 4], compass: true,
    zones: named('Sanlúcar de Barrameda', 'las islas Canarias', 'la bahía de Río de Janeiro', 'el Río de la Plata', 'el estrecho de Magallanes', 'la isla de Guam', 'las islas Filipinas', 'las islas Molucas', 'la isla de Timor', 'el cabo de Buena Esperanza', 'las islas de Cabo Verde', 'el océano Atlántico', 'el océano Pacífico', 'el océano Índico'),
  },
  'animales-del-mundo': { // cada zona es un redondel con el dibujo del animal, puesto donde vive; `say` no dice cuál es
    name: 'Animales del mundo', what: 'animal', d: [1, 2, 3], compass: true,
    zones: named('el oso polar', 'el alce', 'el bisonte', 'la tortuga gigante', 'el perezoso', 'la llama', 'el reno', 'el dromedario', 'el gorila', 'el león', 'el camello', 'el panda', 'el tigre', 'el orangután', 'el canguro', 'el pingüino'),
  },

  // ───────── Europa y España ─────────
  'europa-norte': {
    name: 'El norte de Europa', what: 'país o mar', d: [2, 3, 4], compass: true,
    zones: named('Islandia', 'Noruega', 'Suecia', 'Finlandia', 'Dinamarca', 'Estonia', 'Letonia', 'Lituania', 'Rusia', 'el mar Báltico', 'el mar del Norte', 'el mar de Noruega'),
  },
  'europa-este': { // Serbia y Kosovo se ven, sin zona
    name: 'El este de Europa y los Balcanes, de cerca', what: 'país', d: [3, 4], compass: true,
    zones: named('Polonia', 'la República Checa', 'Eslovaquia', 'Hungría', 'Rumanía', 'Moldavia', 'Ucrania', 'Bielorrusia', 'Eslovenia', 'Croacia', 'Bosnia y Herzegovina', 'Montenegro', 'Albania', 'Macedonia del Norte', 'Bulgaria', 'Grecia'),
  },
  mediterraneo: { // Israel, Palestina, Siria y Gibraltar se ven, sin zona: no se pregunta por «todos los países con costa»
    name: 'Alrededor del Mediterráneo', what: 'país', d: [2, 3, 4], compass: true,
    zones: named('España', 'Francia', 'Mónaco', 'Italia', 'Malta', 'Eslovenia', 'Croacia', 'Bosnia y Herzegovina', 'Montenegro', 'Albania', 'Grecia', 'Turquía', 'Chipre', 'Líbano', 'Egipto', 'Libia', 'Túnez', 'Argelia', 'Marruecos'),
  },
  'islas-britanicas': {
    name: 'Las islas británicas', what: 'territorio o mar', d: [2, 3, 4], compass: true,
    zones: named('Inglaterra', 'Escocia', 'Gales', 'Irlanda del Norte', 'Irlanda', 'el mar de Irlanda', 'el mar del Norte', 'el canal de la Mancha', 'el océano Atlántico'), points: ['londres', 'edimburgo', 'cardiff', 'belfast', 'dublin', 'lago-ness', 'stonehenge'],
  },
  'europa-capitales': { // sin las que quedarían pegadas a otra (Tallin, Bratislava, Liubliana, Minsk) ni Belgrado
    name: 'Capitales de Europa', what: 'capital', d: [2, 3, 4], compass: true,
    zones: named('Lisboa', 'Madrid', 'París', 'Londres', 'Dublín', 'Bruselas', 'Ámsterdam', 'Berna', 'Roma', 'Berlín', 'Viena', 'Praga', 'Varsovia', 'Budapest', 'Copenhague', 'Oslo', 'Estocolmo', 'Helsinki', 'Riga', 'Vilna', 'Atenas', 'Bucarest', 'Sofía', 'Zagreb', 'Kiev', 'Reikiavik'),
  },
  'europa-montanas': {
    name: 'Montañas de Europa', what: 'cordillera', d: [3, 4], compass: true,
    zones: named('los Pirineos', 'la cordillera Cantábrica', 'los Alpes', 'los Apeninos', 'los Alpes Dináricos', 'los Balcanes', 'los Cárpatos', 'los Alpes Escandinavos', 'las Tierras Altas de Escocia', 'los Urales', 'el Cáucaso'), points: ['mont-blanc', 'elbrus', 'olimpo', 'ben-nevis', 'aneto', 'galdhopiggen'],
  },
  'espana-parques': { // los 16 de la Red de Parques Nacionales
    name: 'Parques nacionales de España', what: 'parque nacional', d: [2, 3, 4], compass: true,
    zones: named('Picos de Europa', 'Ordesa y Monte Perdido', 'Aigüestortes', 'las Islas Atlánticas', 'Monfragüe', 'Cabañeros', 'las Tablas de Daimiel', 'la Sierra de Guadarrama', 'Doñana', 'Sierra Nevada', 'la Sierra de las Nieves', 'el archipiélago de Cabrera', 'el Teide', 'Garajonay', 'la Caldera de Taburiente', 'Timanfaya'),
  },
  'espana-cabos': {
    name: 'Cabos, golfos y rías de España', what: 'sitio de la costa', d: [3, 4], compass: true,
    zones: named('el cabo de Creus', 'el delta del Ebro', 'el golfo de Valencia', 'el cabo de la Nao', 'el cabo de Palos', 'el cabo de Gata', 'la punta de Tarifa', 'el golfo de Cádiz', 'las Rías Baixas', 'el cabo de Finisterre', 'la punta de Estaca de Bares', 'el cabo de Peñas', 'el cabo Machichaco', 'el golfo de Vizcaya', 'el cabo de Formentor'),
  },
  'espana-picos': { // tres tamaños de triángulo con su leyenda: menos de 2000 m, de 2000 a 3000 y más de 3000. Sin la altura exacta, que cambia según la fuente
    name: 'Cumbres de España', what: 'cumbre', d: [3, 4], compass: true,
    zones: named('el Teide', 'el Mulhacén', 'el Aneto', 'el Monte Perdido', 'Torre Cerredo', 'el Almanzor', 'Peñalara', 'el Moncayo', 'el pico de San Lorenzo', 'el Javalambre', 'Peña Trevinca', 'el Puig Major', 'el Pico de las Nieves', 'el Roque de los Muchachos'),
  },
  'espana-climas': { // zonas de varios trozos, simplificadas
    name: 'Los climas de España', what: 'clima', d: [3, 4], compass: true,
    zones: named('el clima oceánico', 'el clima mediterráneo', 'el clima mediterráneo de interior', 'el clima de montaña', 'el clima subtropical'), points: ['a-coruna', 'bilbao', 'valladolid', 'madrid', 'valencia', 'sevilla', 'almeria', 'las-palmas-de-gran-canaria'],
  },
  'camino-de-santiago': { // el norte de España de cerca, con el Camino Francés dibujado
    name: 'El Camino de Santiago', what: 'parada del Camino', d: [2, 3, 4], compass: true,
    zones: named('Roncesvalles', 'Pamplona', 'Estella', 'Logroño', 'Santo Domingo de la Calzada', 'Burgos', 'Frómista', 'Sahagún', 'León', 'Astorga', 'Ponferrada', 'O Cebreiro', 'Sarria', 'Santiago de Compostela', 'Finisterre'),
  },

  // ───────── Planos y temáticos. Qué hay en cada uno, en docs/MAPAS.md §4 ─────────
  aeropuerto: {
    name: 'El plano del aeropuerto', what: 'sitio del aeropuerto', d: [1, 2, 3], compass: true, told: true,
    zones: named('la facturación', 'el control de seguridad', 'las tiendas', 'la cafetería', 'los baños', 'la recogida de maletas', 'la puerta 1', 'la puerta 2', 'la puerta 3', 'la puerta 4', 'la pista', 'la torre de control', 'el hangar', 'el aparcamiento', 'la parada de taxis'), points: ['entrada', 'salida', 'centro'],
  },
  estacion: { // en cada andén, un cartel con el destino y la hora
    name: 'El plano de la estación de tren', what: 'sitio de la estación', d: [1, 2, 3], compass: true, told: true,
    zones: named('el vestíbulo', 'las taquillas', 'las consignas', 'la sala de espera', 'la cafetería', 'los baños', 'el andén 1', 'el andén 2', 'el andén 3', 'el andén 4', 'la pasarela', 'la parada de autobús'), points: ['entrada', 'pasarela-sur'],
  },
  museo: {
    name: 'El plano del museo', what: 'sala del museo', d: [1, 2, 3], compass: true, told: true,
    zones: named('la sala de los dinosaurios', 'la sala de los animales', 'la sala del espacio', 'la sala de los inventos', 'la sala de Egipto', 'el patio', 'la sala de pintura', 'la sala de los romanos', 'el vestíbulo', 'la tienda'), points: ['entrada'],
  },
  granja: {
    name: 'El plano de la granja', what: 'sitio de la granja', d: [1, 2], compass: true, told: true,
    zones: named('la casa', 'el establo de las vacas', 'la cuadra de los caballos', 'el gallinero', 'la pocilga', 'el redil de las ovejas', 'el estanque de los patos', 'el huerto', 'los manzanos', 'el trigal', 'el pozo', 'las colmenas'), points: ['entrada', 'cruce'],
  },
  castillo: {
    name: 'El plano del castillo', what: 'sitio del castillo', d: [1, 2, 3], compass: true, told: true,
    zones: named('el patio de armas', 'el puente levadizo', 'el foso', 'la torre del vigía', 'la torre del homenaje', 'la torre del reloj', 'la torre de las palomas', 'el salón del trono', 'la cocina', 'la capilla', 'las caballerizas', 'la mazmorra', 'la sala de los tapices'), points: ['puerta', 'pozo'],
  },
  supermercado: {
    name: 'El plano del supermercado', what: 'sección', d: [1, 2], compass: false, told: true,
    zones: named('la fruta', 'la verdura', 'el pan', 'el pescado', 'la carne', 'los lácteos', 'los congelados', 'los desayunos', 'la pasta y el arroz', 'las bebidas', 'la limpieza', 'las cajas'), points: ['entrada', 'pasillo-1', 'pasillo-2'],
  },
  puerto: {
    name: 'El plano del puerto', what: 'sitio del puerto', d: [1, 2, 3], compass: true, told: true,
    zones: named('el faro', 'el espigón', 'el muelle de los pescadores', 'la lonja', 'los veleros', 'el ferri', 'las grúas', 'los contenedores', 'el astillero', 'la playa', 'el aparcamiento'), points: ['entrada', 'bocana'],
  },
  'parque-atracciones': { // en cada atracción, un cartel con la altura mínima y los minutos de cola
    name: 'El parque de atracciones', what: 'sitio del parque', d: [1, 2, 3], compass: true, told: true,
    zones: named('la noria', 'la montaña rusa', 'el tiovivo', 'los coches de choque', 'el barco pirata', 'el castillo encantado', 'las tazas giratorias', 'los troncos de agua', 'las palomitas', 'el escenario', 'los baños', 'el lago'), points: ['entrada', 'plaza'],
  },
  laberinto: { // setos de 7 × 5 casillas; los pasillos, en datos/laberinto.mjs
    name: 'El laberinto', what: 'sitio del laberinto', d: [2, 3, 4], compass: true, told: true,
    zones: named('la fuente', 'la estatua', 'las rosas', 'el gato', 'la llave', 'el búho', 'el cofre', 'el banco', 'la paloma', 'la salida'), points: ['entrada', 'cruce-sur', 'cruce-oeste', 'cruce-este', 'cruce-noroeste', 'cruce-noreste'],
  },
  'formas-del-paisaje': { // un paisaje inventado, sin rótulos, visto desde arriba y un poco de lado
    name: 'Las formas del paisaje', what: 'forma del paisaje', d: [1, 2, 3, 4], compass: true,
    zones: named('la montaña', 'el volcán', 'el valle', 'la meseta', 'la llanura', 'el río', 'el afluente', 'la desembocadura', 'el lago', 'la isla', 'el archipiélago', 'la península', 'el istmo', 'el cabo', 'la bahía', 'la playa', 'el acantilado'),
  },
  'fondo-del-mar': { // un corte de lado, de la costa (izquierda) a la fosa; sin rótulos
    name: 'El fondo del mar, visto de lado', what: 'parte del fondo del mar', d: [2, 3, 4], compass: false,
    zones: named('la costa', 'la plataforma continental', 'el talud continental', 'la llanura abisal', 'la montaña submarina', 'la dorsal oceánica', 'la isla volcánica', 'la fosa oceánica'), points: ['velero', 'buceador', 'submarino'],
  },
  'globo-terraqueo': { // el globo del cole con su pie, visto por el Atlántico; el eje, a rayas y un poco inclinado
    name: 'El globo terráqueo', what: 'parte del globo', d: [1, 2, 3], compass: false,
    zones: named('el polo Norte', 'el polo Sur', 'el ecuador', 'el pie', 'Europa', 'África', 'América del Norte', 'América del Sur', 'el océano Atlántico'),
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
