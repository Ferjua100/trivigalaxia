// Ideas para casa del informe de tutoría (docs/DEBERES.md §13.6): por contenido y por tema. Una frase cada una, sin material especial y sin
// decir que algo va mal: la familia lee «Para practicar en casa», no un diagnóstico. Sin «hijo» ni «hija», y nunca dificultad, retraso ni necesidades.
//
//   homeIdeas({ learning, topics }) → dos ideas: primero, de lo que está aprendiendo; luego, de sus temas; si no hay nada, de las que valen siempre

/** Cuentas: por el id de calc.conceptOf(); las tablas y las divisiones comparten la suya. */
const CALC = {
  'suma-llevando': 'Sumar con monedas de 1 y de 10 céntimos: al juntar diez de 1, se cambian por una de 10. Es lo mismo que «me llevo una».',
  suma: 'Sumar los precios de dos cosas del súper antes de llegar a la caja.',
  'resta-llevando': 'Pagar con monedas y calcular la vuelta: abrir una decena se entiende mejor tocándola.',
  resta: 'Contar hacia atrás y calcular lo que falta: «Tenemos 15 galletas y nos comemos 6, ¿cuántas quedan?».',
  tabla: 'Decir la tabla del {n} dando un paso por número, primero en orden y luego saltando.',
  division: 'Repartir de verdad entre {n}: cartas, garbanzos o pinzas, y decir cuántas le tocan a cada cual.',
  dobles: 'Jugar a «el doble y la mitad»: una persona dice un número y la otra, su doble. Luego, al revés.',
  retos: 'Inventar una cuenta en dos pasos con lo que haya en la mesa y resolverla en voz alta.',
  multiplicar: 'Calcular por partes en voz alta: 14 × 6 son 10 × 6 y 4 × 6.',
  dividir: 'Repartir una cantidad grande por partes: primero las decenas y después lo que sobra.',
};
/** Contenidos de content/conceptos/<planeta>.json. */
const CONCEPTS = {
  'mates:numeracion': 'Leer en voz alta los números que salgan por la calle: portales, matrículas y precios.',
  'mates:comparar': 'Comparar precios en el súper: cuál es más caro, cuál más barato y cuánto se llevan.',
  'mates:sumas-restas': 'Pagar con monedas y calcular la vuelta: sirve para sumar y para restar.',
  'mates:multiplicar': 'Contar de una vez lo que viene en filas: huevos, azulejos o yogures. Tres filas de seis son 3 × 6.',
  'mates:dividir': 'Repartir de verdad cartas, garbanzos o pinzas, y decir cuántas le tocan a cada cual y cuántas sobran.',
  'mates:problemas': 'Contar los problemas con sus propias palabras, o dibujarlos, antes de hacer la cuenta.',
  'mates:fracciones': 'Partir una pizza, una tortilla o una fruta en trozos iguales y decir qué parte se come cada cual.',
  'mates:decimales': 'Leer los precios con sus céntimos y decir cuál es mayor: 2,50 o 2,05.',
  'mates:porcentajes-proporciones': 'Mirar juntos una rebaja: el 50 % es la mitad y el 10 % es dividir entre diez.',
  'mates:multiplos-divisores': 'Buscar de cuántas formas se pueden colocar 12 garbanzos en filas iguales. ¿Y 13?',
  'mates:potencias-raices': 'Hacer cuadrados con garbanzos: 3 filas de 3, 4 filas de 4… y contar cuántos lleva cada uno.',
  'mates:negativos-combinadas': 'Mirar las temperaturas de invierno, o los pisos de un ascensor con garaje, y contar cuánto hay de uno a otro.',
  'mates:datos-probabilidad': 'Apuntar una semana el tiempo que hace, dibujarlo en barras y contar qué ha salido más.',
  'lengua:letras': 'Jugar al veo, veo con la primera letra, y a buscar palabras que rimen con la cena.',
  'lengua:silabas': 'Decir palabras dando una palmada por sílaba. Gana la más larga.',
  'lengua:tildes': 'Decir palabras exagerando la parte que suena más fuerte y pensar si lleva tilde.',
  'lengua:ortografia': 'Escribir juntos la lista de la compra y repasarla antes de salir.',
  'lengua:genero-numero': 'Cambiar una frase entera: «el gato negro» pasa a «las gatas negras».',
  'lengua:clases-palabras': 'Elegir una frase de un cuento y buscar qué palabras son cosas, cuáles dicen cómo son y cuáles, qué hacen.',
  'lengua:verbos': 'Contar lo mismo en tres tiempos: qué hice ayer, qué hago hoy y qué haré mañana.',
  'lengua:oracion': 'Decir una frase y preguntar: ¿quién lo hace? y ¿qué hace?',
  'lengua:sinonimos-antonimos': 'Jugar a los contrarios en el coche: una persona dice «alto» y la otra contesta «bajo».',
  'lengua:formacion-palabras': 'Sacar la familia de una palabra: pan, panadero, panadería, panecillo…',
  'lengua:vocabulario': 'Buscar juntos una palabra nueva al día y usarla en la cena.',
  'lengua:comprension': 'Leer una página cada noche y contar después, con sus palabras, qué ha pasado.',
  'lengua:textos-literatura': 'Leer un poema o un cuento corto a medias: una frase cada cual.',
};
/** Por asignatura, para cuando no hay nada más concreto. */
const SUBJECTS = {
  mates: 'Diez minutos con cartas o dados, sumando y restando lo que sale, valen por una ficha.',
  dinero: 'Dejar que pague algo pequeño en la tienda y que cuente la vuelta.',
  relojes: 'Preguntar la hora en un reloj de agujas un par de veces al día.',
  geometria: 'Buscar por casa cosas redondas, cuadradas y triangulares, y contar sus lados.',
  logica: 'Jugar a las damas, a las parejas o a cualquier juego de pensar antes de mover.',
  lengua: 'Leer diez minutos cada noche, a medias: una página cada cual.',
  ingles: 'Poner una canción o unos dibujos en inglés y repetir juntos tres palabras.',
  cuerpo: 'Al ducharse, ir diciendo las partes del cuerpo y para qué sirven.',
  alimentacion: 'Preparar juntos una cena sencilla y contar de dónde viene cada cosa.',
  animales: 'Elegir un animal que vea por la calle y contar qué come y dónde vive.',
  naturaleza: 'Plantar una lenteja en un vaso y mirar cada día cómo cambia.',
  ecologia: 'Separar juntos la basura y decir a qué cubo va cada cosa.',
  oceanos: 'Mirar un mapa y buscar los mares y océanos por su nombre.',
  espacio: 'Salir una noche a mirar la Luna y dibujar qué forma tiene.',
  tecnologia: 'Mirar juntos cómo funciona algo de casa: una cremallera, una bici o un timbre.',
  dinosaurios: 'Elegir un dinosaurio, dibujarlo y contar qué comía.',
  'geo-espana': 'Buscar en un mapa el pueblo, su provincia y su comunidad.',
  'geo-mundo': 'Cada vez que salga un país en la tele, buscarlo en el mapa.',
  historia: 'Preguntar a alguien mayor de la familia cómo era su colegio.',
  cultura: 'Contar qué se celebra en cada fiesta y por qué.',
  mitologia: 'Leer juntos un mito corto y cambiarle el final.',
  'arte-musica': 'Escuchar una canción y adivinar qué instrumentos suenan.',
  deportes: 'Explicar las reglas de un juego a alguien que no lo conozca.',
  laboratorio: 'Llenar un barreño y adivinar qué flota y qué se hunde antes de probarlo.',
  monumentos: 'Buscar el edificio más antiguo del barrio y preguntar quién lo hizo y para qué.',
  superheroes: 'Dibujar juntos un cómic de cuatro viñetas sobre algo que haya pasado hoy en casa.',
  magia: 'Hacer sombras de animales con las manos delante de una lámpara, y que los demás adivinen cuál es.',
  cine: 'Hacer una película corta con el móvil y un muñeco: una foto, lo movéis un poquito y otra foto.',
  videojuegos: 'Inventar un juego con papel y lápiz: un camino, tres trampas y una meta. Luego lo juega otra persona.',
  musica: 'Hacer una orquesta de cocina: una cazuela, dos cucharas y un bote con arroz. Uno dirige y los demás tocan cuando él diga.',
  personajes: 'Jugar a «¿Quién soy?»: uno piensa en alguien famoso y los demás preguntan, y solo vale contestar sí o no.',
  futbol: 'Inventar un equipo: un nombre, dos colores para la camiseta y una mascota. ¡Dibujadlo!',
  libros: 'Coger un cuento que os guste, tapar la última página e inventar otro final.',
  fiesta: 'Hacer un antifaz con cartulina y una goma, y contar cómo era una fiesta cuando los mayores eran pequeños.',
  records: 'Medir juntos algo de casa: qué es lo más largo, lo más alto y lo que más pesa.',
};
const ALWAYS = ['Leer juntos la pregunta entera antes de mirar las respuestas.', 'Diez minutos, dos veces por semana, valen más que una hora el domingo.'];

/** @param {string} id 'calc:resta-llevando' | 'concept:mates:fracciones' | 'pack:mates' @returns {string|null} */
export function ideaFor(id) {
  const [kind, ...rest] = String(id).split(':'), name = rest.join(':');
  if (kind === 'concept') return CONCEPTS[name] ?? null;
  if (kind === 'pack') return SUBJECTS[name] ?? null;
  const [, what, n] = /^(tabla|division)-(\d+)$/.exec(name) ?? [];
  return what ? CALC[what].replace('{n}', n) : CALC[name] ?? null;
}

/**
 * Las dos del informe.
 * @param {{ learning?: Array<{ id: string }>, topics?: Array<{ id: string }> }} data por orden de importancia @returns {[string, string]}
 */
export function homeIdeas({ learning = [], topics = [] }) {
  const ideas = [...new Set([...learning, ...topics].map(({ id }) => ideaFor(id)).filter(Boolean))];
  return [...ideas, ...ALWAYS].slice(0, 2);
}
export const ALL_IDEAS = Object.freeze({ CALC, CONCEPTS, SUBJECTS, ALWAYS });
