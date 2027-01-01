// Las zonas del planeta, en el orden en que se abren. Aquí no hay dibujo: solo nombres, ambiente y los colores del dibujo de respaldo.
//   vida: qué flota en el aire de esa zona (vida.js) · juego: a qué juego lleva su edificio, si lleva a alguno
//   col: hierba, tierra, fondo (lomas) y brillo (destellos de la zona y de las fiestas)
const z = (id, nombre, ed, vida, col, juego = null) => ({ id, nombre, ed, vida, juego, col: { hierba: col[0], tierra: col[1], fondo: col[2], brillo: col[3] } });
export const ZONAS = [
  z('pradera', 'La pradera', ['La cápsula y la tienda', 'La base', 'La torre de control'], 'semillas', ['#7FBF45', '#94603A', '#A5D07A', '#E4FF9E']),
  z('bosque', 'El bosque encantado', ['La casa del árbol', 'Las casas del árbol', 'El gran árbol'], 'luciernagas', ['#6DB33A', '#85573A', '#5E9E4A', '#FFF29A']),
  z('playa', 'La playa', ['La cabaña', 'El faro', 'El gran faro'], 'gaviotas', ['#F0D79B', '#D9A864', '#4FB6CF', '#FFF3C4']),
  z('nieve', 'La montaña nevada', ['El iglú', 'El observatorio', 'El gran observatorio'], 'nieve', ['#EAF5FF', '#A9CBE4', '#B9CDE8', '#FFFFFF'], 'Trivial'),
  z('otono', 'Las colinas de los libros', [
    'El puesto de libros', 'La biblioteca', 'La torre de libros'
  ], 'hojas', ['#E3A02E', '#85502C', '#E8B45A', '#FFD36B'], 'Crucigramas'),
  z('jardin', 'El jardín real', [
    'La carpa del ajedrez', 'El fuerte', 'El castillo de ajedrez'
  ], 'petalos', ['#79B84A', '#8F5E3C', '#8CC27C', '#FFC4DC'], 'Clásicos'),
  z('desierto', 'El desierto', ['El cohetito', 'La lanzadera', 'El puerto espacial'], 'arena', ['#E9A95B', '#C96F3B', '#D98A5C', '#FFDFA0'], 'Online'),
  z('feria', 'La feria', ['El tiovivo', 'La noria', 'La gran noria'], 'confeti', ['#EBC9B8', '#8C5C42', '#9CCBC0', '#FFE27A']),
  z('volcan', 'El volcán', ['El huevo de dragón', 'La cría de dragón', 'El dragón'], 'ascuas', ['#5A4A52', '#4B3A42', '#6B4B4B', '#FF9A3D']),
  z('cristal', 'Las cuevas de cristal', ['La gruta', 'El arco de cristal', 'El palacio de cristal'], 'destellos', ['#8C78B8', '#4B3B6B', '#7E8CC4', '#E7C4FF']),
  z('jungla', 'La selva', ['Las ruinas', 'El templo', 'El templo dorado'], 'mariposas', ['#5DA639', '#7E5234', '#3E8A54', '#C8FF7A']),
  z('nubes', 'Las nubes', ['La casita de la nube', 'La casa del arcoíris', 'El palacio de las nubes'], 'estrellitas', ['#F4F7FF', '#B9C9EE', '#E9D7F0', '#FFF6C9']),
  z('mar', 'El fondo del mar', ['El submarino', 'La cúpula', 'La ciudad submarina'], 'burbujas', ['#EBD59C', '#CFA468', '#3E9BA8', '#BDF4FF']),
  z('dulces', 'El país de los dulces', [
    'El carrito de dulces', 'La casa de jengibre', 'El castillo de caramelo'
  ], 'azucar', ['#F8A9C4', '#A9683F', '#F4DDB4', '#FFD1E6']),
  z('futuro', 'La ciudad del futuro', ['El taller', 'La casa robot', 'La torre del futuro'], 'luces', ['#B9C8CF', '#8A6B52', '#8FC3C8', '#8DF6FF']),
];
export const LUNA = z('luna', 'Tierra dormida', ['', '', ''], 'polvo', ['#CFCBE0', '#8E89A8', '#A9A7C4', '#CFE6FF']);   // lo que aún no se ha despertado
export const BARRIO = z('barrio', 'La luna de las casas', ['Una casa', 'Una casa', 'Una casa'], 'polvo', ['#8CC46A', '#8E89A8', '#B7D6A0', '#FFF3C4']);
const porId = new Map([...ZONAS, LUNA, { ...LUNA, id: 'luna2' }, BARRIO].map((q) => [q.id, q]));
export const zona = (id) => porId.get(id) ?? LUNA;
export const CIELO = ['isla', 'estacion', 'anillo', 'ballena', 'cometa', 'globo', 'ovni', 'planeta-anillo', 'luna-hielo'];
