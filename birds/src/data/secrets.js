// OBJETOS SECRETOS escondidos en los niveles (dueño: agente shop-collection).
// systems/SecretsSystem.js crea en el nivel `levelId` un objeto brillante (sensor) en `pos`; se recoge
// cuando un pájaro lo toca (en vuelo). Al recogerlo: save.collection.secrets[id] = timestamp, premio
// inmediato y aparece en el álbum (scenes/CollectionScene.js → pestaña Secretos).
//
// Campos: {id, name, description, levelId, pos:{x,y} | null, hint, reward:{coins?, gems?}, texture}
//  - pos null → el sistema elige en tiempo real un punto alcanzable de la trayectoria (niveles de los
//    mundos 7/8, cuyo diseño puede cambiar). Si el nivel no existe, el secreto simplemente no aparece.
//  - texture = 'secret_<id>' (arte Higgsfield del manifest si existe; si no, dibujo por código de ui/shop/art.js).
//  - Un nivel con `secret: '<id>'` (esquema 2.0) solo se abre cuando ese secreto está descubierto.
// Las posiciones de los niveles 1-1…6-10 están comprobadas con la trayectoria real del tirachinas
// (tiro alto sin obstáculos delante; ver pruebas del agente).

export const SECRETS = [
  { id: 'golden_egg', name: 'Huevo dorado', levelId: '1-4', pos: { x: 640, y: 300 }, hint: 'Brilla muy alto en el Bosque de las Tablas.', description: 'Dicen que de él nació el primer pájaro multiplicador.', reward: { gems: 5 } },
  { id: 'star_feather', name: 'Pluma estelar', levelId: '1-8', pos: { x: 560, y: 190 }, hint: 'Flota sobre el bosque, ¡lanza muy alto!', description: 'Una pluma que cayó de una estrella fugaz.', reward: { gems: 5 } },
  { id: 'calculator', name: 'Calculadora antigua', levelId: '2-3', pos: { x: 900, y: 240 }, hint: 'Perdida en el cielo del Desierto Matemático.', description: 'Tiene botones de piedra y solo sabe multiplicar.', reward: { gems: 5 } },
  { id: 'compass', name: 'Brújula mágica', levelId: '2-7', pos: { x: 520, y: 220 }, hint: 'Señala el camino sobre las dunas.', description: 'Su aguja siempre apunta a la respuesta correcta.', reward: { gems: 5 } },
  { id: 'crystal_ball', name: 'Bola de cristal', levelId: '3-2', pos: { x: 760, y: 180 }, hint: 'Flota entre las Montañas de Cristal.', description: 'Si la miras fijamente ves tablas de multiplicar.', reward: { gems: 5 } },
  { id: 'map', name: 'Mapa del tesoro', levelId: '3-6', pos: { x: 980, y: 300 }, hint: 'Vuela muy alto en las montañas heladas.', description: 'Marca con una X dónde se esconden los demás secretos.', reward: { gems: 5 } },
  { id: 'key', name: 'Llave real', levelId: '4-4', pos: { x: 600, y: 170 }, hint: 'Sobre las torres del Reino de las Multiplicaciones.', description: 'Abre la puerta del tesoro del castillo.', reward: { gems: 5 } },
  { id: 'hourglass', name: 'Reloj de arena', levelId: '4-8', pos: { x: 1000, y: 260 }, hint: 'En lo alto del cielo del reino.', description: 'Cada grano de arena es un número.', reward: { gems: 5 } },
  { id: 'fireflies', name: 'Tarro de luciérnagas', levelId: '5-3', pos: { x: 700, y: 160 }, hint: 'Brilla sobre el Volcán de los Números.', description: 'Luciérnagas que iluminan las noches del volcán.', reward: { gems: 5 } },
  { id: 'shell', name: 'Caracola arcoíris', levelId: '6-5', pos: { x: 1100, y: 330 }, hint: 'Escondida en el cielo de la Isla.', description: 'Si la escuchas, oyes el mar… ¡y números!', reward: { gems: 5 } },
  { id: 'x_jewel', name: 'Joya de la X', levelId: '7-3', pos: null, hint: 'Brilla en la oscuridad del Reino de las Sombras.', description: 'La X de multiplicar convertida en piedra preciosa.', reward: { gems: 8 } },
  { id: 'rocket', name: 'Cohete de juguete', levelId: '8-3', pos: null, hint: 'Flota entre las estrellas de la Galaxia.', description: 'Un cohete diminuto que viaja a la velocidad de la luz.', reward: { gems: 8 } },
].map((s) => ({ texture: `secret_${s.id}`, ...s }));

export function getSecret(id) {
  return SECRETS.find((s) => s.id === id) || null;
}

/** Secretos escondidos en un nivel (por id, p.ej. '1-4') */
export function secretsForLevel(levelId) {
  return SECRETS.filter((s) => s.levelId === levelId);
}

export default SECRETS;
