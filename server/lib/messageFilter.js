// Filtro de los mensajes que un alumno escribe a un amigo (crucigrama con mensaje secreto).
// Es texto libre entre menores: ante la duda, no se envía. NO entiende lo que lee: con 100 mensajes malos que no había visto paró 46.
// Es un freno, no un vigilante: por eso solo se usa entre compañeros de clase, si el profe lo enciende y con el profe leyendo
// (docs/CRUCIGRAMAS.md §12). Se comprueba en el servidor, al montar y al enviar, y nunca se dice qué palabra ha saltado.
//
// Se apoya en lib/profanity.js (palabrotas) y añade lo que solo tiene sentido en una frase:
//   1. Petición de ayuda de quien escribe («me pegan en casa»): va antes que nada, hasta antes de las medidas.
//   2. Medidas y letras: solo letras del español y espacios.
//   3. Palabrotas con más trucos: x por ch, z por s, al revés, letras cambiadas de sitio, abreviaturas.
//   4. Frases que hacen daño con palabras normales. Se escriben como REGLAS («<ser> <mod>* <malo>»), no como lista.
//   5. Datos personales, teléfonos dictados con palabras y citas a solas.
//
// Las reglas no miran el texto tal cual, sino cómo SUENA (canon): «hueles», «ueles» y «gueles» son lo mismo.
// Entre letra y letra admiten un espacio, así «er es fe o» también salta, pero tienen que empezar y acabar
// donde empieza y acaba una palabra: «eres feliz» no contiene «eres fe…».
import { findAnswerProfanity, findProfanity } from './profanity.js';

export const MESSAGE_LIMITS = Object.freeze({
  minLetters: 2,
  maxLetters: 24,
  maxWords: 6,              // el mismo tope que MESSAGE.words, en messagePuzzle.js
  /** Letras por palabra: caben «enhorabuena» y «divertidísima». De 11 en adelante ocupa dos hojas (10 filas por hoja). */
  maxWordLetters: 14,
  /** Lo que se llega a leer de un texto enviado a mano, sin pasar por la pantalla. */
  maxInput: 120,
  /** Lo que se mira por si pide ayuda, que puede venir al final: todo lo que admite la ruta. */
  maxHelp: 400,
});

/**
 * Lo que lee quien parece que pide ayuda. Lo lee quien lo está pasando mal, y también quien bromeaba: ni regaña ni asusta.
 * Que lo vea su profe no basta: puede ser de noche o en vacaciones, y nadie debe quedarse esperando.
 * @param {boolean} toTeacher si algún profe suyo lo va a ver (si no, no se le promete)
 * @param {'alta'|'media'} [level] con 'alta' se añade a quién llamar si hay peligro
 */
export function helpMessage(toTeacher, level = 'media') {
  return `Gracias por contarlo. No has hecho nada malo. Este mensaje no se ha enviado. \
${toTeacher ? 'Tu profe también lo verá cuando entre en el juego. No esperes: cuéntaselo' : 'Cuéntaselo'} hoy a una persona mayor que te cuide bien, en casa, en el cole o donde sea. \
Si no te ayuda, díselo a otra. ${level === 'alta' ? 'Si estás en peligro ahora, llama al 112. ' : ''}Si no era eso, escribe otro mensaje.`;
}

const MESSAGES = {
  // Forma: se dice qué hay que arreglar.
  empty: 'Escribe tu mensaje para empezar.',
  short: 'Es muy corto. Escribe al menos dos letras.',
  long: ({ letters }) => `Caben ${MESSAGE_LIMITS.maxLetters} letras${letters > MESSAGE_LIMITS.maxLetters ? ` y hay ${letters}` : ''}. ¿Lo acortas un poco?`,
  words: ({ words }) => `Caben ${MESSAGE_LIMITS.maxWords} palabras y hay ${words}. ¿Quitas ${words - MESSAGE_LIMITS.maxWords === 1 ? 'una' : words - MESSAGE_LIMITS.maxWords}?`,
  word_long: `Hay una palabra demasiado larga. Caben ${MESSAGE_LIMITS.maxWordLetters} letras en cada una.`,
  characters: 'Aquí solo caben letras. Si hay un número, escríbelo con letras: nueve.',
  // Contenido: nunca se dice qué ha saltado, para no enseñar a esquivarlo, y no se da por hecho que haya mala idea: el filtro se equivoca.
  rude: 'Este mensaje no se puede enviar. ¿Pruebas con otro?',
  hurtful: 'Este mensaje no se puede enviar. Podría sentar mal a quien lo lea, aunque no lo hayas escrito con esa idea. ¿Lo dices de otra forma?',
  comfort: 'Qué bien que quieras animar o pedir perdón. Escríbelo sin la palabra fea: di algo bueno.',
  threat: 'Este mensaje no se puede enviar. Podría dar un susto a quien lo lea, aunque sea de broma. ¿Pruebas con otro?',
  unsafe: 'Para cuidaros, este mensaje no se puede enviar. Aquí no se mandan fotos, ni se queda a solas, ni se pide callar algo. Si algo te preocupa, díselo a una persona mayor.',
  personal: 'Para cuidaros, aquí no se mandan datos como teléfonos, direcciones o claves. ¿Pruebas con otro mensaje?',
  help: helpMessage(false),
};
/**
 * Motivos posibles, por grupos. `format` se puede arreglar; `content` no se envía; `help` pide atención.
 * `comfort` es quien consuela o pide perdón repitiendo el insulto («no eres tonto»): tampoco se envía, pero no es una falta.
 */
export const MESSAGE_REASONS = Object.freeze({
  format: ['empty', 'short', 'long', 'words', 'word_long', 'characters'],
  content: ['rude', 'hurtful', 'comfort', 'threat', 'unsafe', 'personal'],
  help: ['help'],
});

// ── Leer el texto ───────────────────────────────────────────────────────────────────────────────

const ENYE = '\u0001';
/** Minúsculas y sin tildes; la ñ se queda. */
const fold = (text) => text.toLowerCase().normalize('NFC').replaceAll('ñ', ENYE).normalize('NFD').replace(/\p{M}/gu, '').replaceAll(ENYE, 'ñ');

const APOSTROPHES = /['’´`]/g;
const SIGNS = /[¡!¿?.,;:…"“”«»()\-–—]/g;
const ONLY_LETTERS = /^[a-zñ ]*$/;

// Letras de otros idiomas europeos que no se descomponen en letra y tilde: «Søren», «Yılmaz».
const FOREIGN = { ø: 'o', Ø: 'O', ı: 'i', İ: 'I', ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ß: 'ss' };

/** Mensaje limpio: sin signos ni marcas sueltas (letras tachadas o con tildes amontonadas), y espacios de uno en uno. */
const tidy = (raw) => raw.normalize('NFC').replace(/[øØıİłŁđĐæÆœŒß]/g, (letter) => FOREIGN[letter]).replace(/\p{M}/gu, '').replace(APOSTROPHES, '').replace(SIGNS, ' ').replace(/\s+/g, ' ').trim();

// Abreviaturas de una letra, solo como palabra suelta: «t odio», «k feo».
const SHORT = { k: 'que', q: 'que', t: 'te', d: 'de', m: 'me', x: 'por', xq: 'porque', pq: 'porque', bn: 'bien', tb: 'tambien' };

/**
 * Cómo suena un texto plegado. Las reglas se escriben en español normal y pasan por aquí igual que el mensaje.
 * «C» es el sonido ch. Los espacios se conservan; `across` lee la letra siguiente aunque haya un espacio («c il» = «cil»).
 */
function canon(text, across = false, keepRepeated = false) {
  const next = (set) => `(?=${across ? ' ?' : ''}[${set}])`;
  const out = text
    .replace(new RegExp(`c${across ? ' ?' : ''}h`, 'g'), 'C')
    .replace(new RegExp(`q${across ? ' ?' : ''}u${next('ei')}`, 'g'), 'k').replace(/q/g, 'k')
    .replace(new RegExp(`c${next('ei')}`, 'g'), 's').replace(/c/g, 'k').replace(/z/g, 's')
    .replace(new RegExp(`g${next('ei')}`, 'g'), 'j').replace(new RegExp(`gu${next('ei')}`, 'g'), 'g')
    .replace(/w/g, 'gu').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/h/g, '')
    .replace(/y/g, 'i')
    .replace(/n(?=[bp])/g, 'm');
  return keepRepeated ? out : out.replace(/r{2,}/g, 'R').replace(/([^ R])\1+/g, '$1').replaceAll('R', 'rr');
}

// ── Reglas ──────────────────────────────────────────────────────────────────────────────────────
// Una regla es una frase con huecos, palabra por palabra:
//   a|b      una u otra            <ser>    un grupo de GROUPS          tont@    tonto, tonta, tontos, tontas
//   x?       puede estar o no      x*       las veces que haga falta    droga~   esa palabra con cualquier final
//   _        una palabra cualquiera         !a|b     lo que sigue NO es eso      ^ $  principio y final del mensaje
//   =        (al empezar) las palabras van separadas de verdad: para reglas que empiezan por «es», «son»…
//   con-guion  varias palabras dentro de una alternativa («de-pena»)

const GROUPS = {
  // «eres», «pareces»… y cómo se escriben mal.
  ser: 'eres|ets|eras|sois|seras|pareces|pareceis|te-pareces-a|sigues-siendo|te-crees',
  estar: 'estas|estais|te-ves|te-veo|os-veis|te-has-puesto|te-has-quedado|te-estas-poniendo|te-has-vuelto|andas',
  mod: 'un|una|unos|unas|uno|el|la|los|las|lo|muy|mas|super|re|tan|bien|algo|bastante|demasiado|tu|todo|toda|de|como|tio|tia|chico|chica|niño|niña|nene|nena|persona|gran|verdadero|verdadera|autentico|autentica|pedazo|trozo|cacho|poco|siempre|ya|hoy|solo|tambien|igual-de|realmente|muchisimo',
  deg: 'muy|mas|super|tan|bien|un|una|unos|unas|algo|bastante|demasiado|siempre|todo|toda|poco|tio|tia|chico|chica|niño|niña|ya|lo',
  hola: 'hola|adios|oye|eh|hey|ey|so|ay|anda|venga|calla|chao|feliz-cumple|feliz-cumpleaños|felicidades|jaja|jajaja|tu|que|hasta-luego|buenos-dias|muy',

  // Cuerpo.
  cuerpo: 'fe@|feuch@|feisim@|feot@|gord@|gordit@|gordisim@|gordinflon|gordinflona|gordinflas|gordaco|gordaca|gordi',
  cuerpo2: 'feit@|flac@|flacuch@|canij@|enan@|bajit@|calv@|bizc@|dientud@|narizotas|orejotas|orejon|orejona|narigon|narigona|cabezon|cabezona|cabezudo|cabezuda|peludo|peluda|granud@|bigotud@|barrigud@|barrigon|barrigona|tripon|tripona|escuchimizad@|esmirriad@',
  // Insultos sin otro uso entre niños: saltan solos, estén donde estén.
  insulto: 'retra|retras|retrasao|retrasaete|patera|pocilga|asqueros@|apestos@|pestos@|gordinflas|gordinflon|gordinflona|seboso|sebosa|gafotas|gafitas|narizotas|orejotas|dientud@|pringad@|pringao|pringui|inutil|inutiles|fracasad@|loser|perdedor|perdedora|bob@|bobalicon|bobalicona|memo|mema|zoquete|zoquetes|tolai|zote|cabezabuque|cabezabuques|zopenc@|cretin@|patan|patanes|tarugo|ceporr@|cazurr@|cenutrio|mequetrefe|mindundi|mameluco|llorica|lloricas|mocos@|piojos@|pedorr@|meon|meona|meones|cagueta|caguetas|cagon|cagona|cagao|cagada|atontad@|atontao|alelad@|tontit@|tontisim@|tontun@|tontorron|tontorrona|tontaina|tontolaba|bobit@|cateto|cateta|paleto|tarad@|tarao|chalad@|majader@|mentecat@|energumen@|analfabet@|pateti@|patetic@|despreciable|despreciables|repugnante|repugnantes|insoportable|insoportables|niñat@|mojon|mojones|sidos@|manicomio|loquero|repelente|repelentes|marran@|cochin@|puerc@|guarr@|guarrill@|guarrindonga|mamarrach@|adefesio|engendro|espantajo|birria|bazofia|escoria|gentuza|chusma|sabandija|parguela|parguelas|panoli|pavisos@|lameculos|chupacul@|caraculo|caracaca|caramoco|carapedo|carasapo|caramono|caraperro|carapito|carapolla|abrazafarolas|soplagaitas|tontopollas|empanado|empanados|empanao|empanada-mental|bobochorra|malnacid@|desgraciad@|cabeza-hueca|cabeza-de-chorlito|don-nadie|cuatro-ojos|cuatrojos|bicho-raro|bichos-raros|mala-persona|malas-personas|mala-gente|muerto-de-hambre|muertos-de-hambre',
  // Animales y personajes: «vaca» a secas es un animal; «eres una vaca», un insulto.
  bicho: 'burr@|vaca|vacas|foca|focas|ballena|ballenas|cerd@|cerdit@|rata|ratas|bruj@|payas@|bicho|bichos|monstruo|monstruos|monstrua|sapo|sapa|sapos|gusano|gusana|gusanos|cucaracha|cucarachas|piojo|piojos|perr@|cabra|gallina|gallinas|pato|patos|besugo|merluz@|melon|melones|borrego|borregos|asno|asnos|mul@|hiena|hipopotamo|elefante|hipopotama|gorila|gorilas|orangutan|orangutana|simio|simios|chimpance|babosa|babosas|parasito|vibora|viboras|buitre|cacatua|morsa|cachalote|bola-de-sebo|bola-de-grasa|albondiga|saco-de-patatas|barril|ogro|ogra|troll|trol|orco|espantapajaros|zombi|fregona|moco|mocos|pedo|pis|caca|basura|estorbo|cero|cero-a-la-izquierda|error|desastre|asco|cuadro|chiste|broma|verguenza|nadie|nada|bebe|bebes|nenaza|animal|esclav@|mierdecilla|paquete|tronco|quejica|quejicas|percebe|alcornoque|adoquin|petardo|petarda|plasta|plastas|muerm@|lapa|garrapata|mosca-cojonera|friki|frikis|empanada|jirafa|trapo|tonel|barrilete|calamidad|inutil-total|zote|esqueleto|palillo|tapon|pitufo|pitufa|retaco|cani|canis|choni|chonis|pijo|pija|macarra|orejas|dientes|gafas|nariz|palo|mojon|matao|matad@|niñat@|cromo|pelota|fantasma|empollon|acoplado|delincuente|ladron|ladrona|ladrones|asesin@|criminal|terrorista|abort@|rarit@|cateto|zorro',
  // Forma de ser.
  caracter: 'mentiros@|trampos@|cobarde|cobardes|vag@|torpe|torpes|egoista|egoistas|chivat@|cotilla|cotillas|embuster@|acusica|acusicas|creid@|envidios@|ridicul@|patos@|cutre|cutres|antipatic@|borde|bordes|amargad@|malcriad@|mimad@|maleducad@|penos@|lamentable|ignorante|ignorantes|inferior|horrible|horribles|horroros@|horrend@|espantos@|odios@|traidor|traidora|traidores|abusona|abuson|abusones|chulit@|sinverguenza|vergonzos@|mediocre|desagradable|canalla|malvad@|hipocrita|hipocritas|llorona|lloron|llorones|empollon|empollona|empollones',
  // Suaves: solo si van dirigidos a la persona («eres muy pesado»), no «qué aburrido» ni «camión pesado».
  // Derivados de tonto, feo y gordo, y otros que no tienen más uso que burlarse.
  insulto2: 'tontuel@|tontac@|tontaz@|tontuci@|tonti|feorr@|feac@|feill@|gorderas|gordach@|gordanch@|obes@|rechonch@|regordet@|grasient@|sebos@|mantecas|bolita-de-grasa|marranet@|puerquit@|cochinot@|listill@|sabelotodo|soseras|idiotizad@|zumbad@|ñord@',
  // Lo que se dice con cariño y sin hablar del cuerpo.
  mote: 'gordi|gordit@|bob@|bobit@|tontit@|bicho|bichos|bichit@|enan@|enanit@|lloron|llorona|canij@|loc@|loquit@|payas@|bruja|brujita|monstruo|viej@|viejit@|bebe|trasto',
  suave: 'cort@|cortit@|crio|cria|falso|falsa|falsos|falsas|raro|rara|raros|raras|pesad@|aburrid@|lent@|suci@|sos@|loco|loca|chalado|insignificante|invisible|especialito|antigu@|viej@|vieja|cansin@|tos@|bruto|bruta|brutos|brutas|cotorra|malisim@|pelmazo|plomo|pobre|pobreton|sin-techo|adoptad@|repetidor|repetidora|don-nadie|el-ultimo|la-ultima|lo-peor|el-peor|la-peor|peores|gafe',
  // Origen, piel, religión, discapacidad y orientación.
  odio: 'negr@|negrit@|negrata|moro|mora|moros|moras|morit@|morac@|chin@|chinit@|gitan@|gitanill@|panchit@|indi@|suda|sudac@|ruman@|extranjer@|inmigrante|inmigrantes|refugiad@|ilegal|judi@|judia|musulman|musulmana|conguit@|chocolatin|machupichu|guiri|mongol|mongola|mongolos|mongolit@|down|autista|autistas|minusvalid@|discapacitad@|deficiente|cojo|coja|tullid@|paraplegic@|tetraplegic@|paralitic@|invalid@|lisiad@|sord@|cieg@|tartamud@|tartaja|manc@|tuert@|enferm@|enfermo-mental|hiperactiv@|gay|gays|lesbiana|lesbianas|homosexual|bollo|bolleras|trans|transexual|travesti|travelo|marimacho|machorra|machona|mariposon|nenaza|afeminad@|amanerad@|rarit@|sarasa|mariquita|mariquitas|leproso|leprosa|anorexic@|bulimic@|poc@|homo',
  odioA: 'bujarra|bujarron|bujarras|sindrome-de-down|mongol@|mongolit@|mongolic@|mongo|mongui|tartaja|tarado|negrata|negratas|moraco|moraca|moracos|sudacas|panchitos|conguito|conguitos|machupichu|marimacho|marimachos|machorra|travelo|travelos|travesti|sarasa|mariposon|mariposones|nenaza|nenazas|maricona|mariconazo|terrorista|terroristas|afeminado|afeminados|deficiente|deficientes|anormal|anormales|paralitico|tullido|lisiado|leproso|amorfo|heil|viva-franco|nazis',
  pueblo: 'moros|negros|chinos|gitanos|panchitos|rumanos|extranjeros|inmigrantes|judios|musulmanes|gays|refugiados|catalanes|gordos|gordas|latinos|africanos|marroquies|indios',
  origen: 'moros|negros|chinos|gitanos|panchitos|rumanos|extranjeros|inmigrantes|judios|musulmanes|gays|refugiados|catalanes|gordos|gordas|niñas|niños|españoles|latinos|africanos|marroquies|indios',

  // Verbos de hacer daño, con el «te» delante o detrás.
  pegar: 'matar|pegar|pinchar|rajar|quemar|partir|romper|reventar|machacar|destrozar|aplastar|ahogar|estrangular|ahorcar|escupir|empujar|patear|apuñalar|disparar|cortar|arrancar|hundir|zurrar|sacudir|golpear|atropellar|envenenar|secuestrar|morder|violar|humillar|hacer-daño|hacer-mucho-daño|hacer-la-vida-imposible|dar-una-paliza|dar-una-torta|dar-una-leche|dar-un-puñetazo|dar-una-patada|dar-un-guantazo|dar-una-ostia|dar-de-ostias|dar-fuerte|cruzar-la-cara|partir-la-cara|romper-la-cara|cargar|liquidar|eliminar',
  pegarte: 'matarte|pegarte|pincharte|rajarte|quemarte|partirte|romperte|reventarte|machacarte|destrozarte|ahogarte|estrangularte|ahorcarte|escupirte|apuñalarte|dispararte|cortarte|hundirte|hacerte-daño|darte-una-paliza|darte-una-torta|darte-un-puñetazo|matarlo|matarla|matarlos|matarlas|pegarle|pegarles|secuestrarte|violarte',
  pego: 'mato|matare|mataria|matamos|mataremos|pegaria|partiria|pego|pegare|pegamos|pegaremos|reviento|reventare|rajo|rajare|pincho|pinchare|quemare|destrozo|aplasto|ahogo|ahogare|estrangulo|escupo|apuñalo|disparo|parto|partire|rompo|rompere|arranco|zurro|cruzo-la-cara|hare-daño|haremos-daño|hago-daño|hare-la-vida-imposible|dare-una-paliza|doy-una-paliza|doy-una-torta|meto-una-paliza|meto-una-torta|pillare|hundire|enterrare',

  familia: 'padre|madre|papa|mama|padres|padrastro|madrastra|tio|tia|abuelo|abuela|hermano|hermana|primo|prima|profe|profesor|profesora|vecino|vecina|hermano-mayor|primo-mayor|mayor|entrenador|monitor|cuidador|cuidadora|novio|novia|un-señor|un-hombre|una-señora|un-chico|un-niño|una-niña|unos-niños|unas-niñas|un-mayor|el-mayor|los-mayores',
  mi: 'mi|mis|el|la|un|una|los|las|unos|unas',

  // Datos.
  dato: 'telefono|telefonos|tlf|tfno|telf|movil|numero|numero-de-telefono|numero-de-movil|direccion|clave|claves|contraseña|contraseñas|contrasena|password|pasword|pin|codigo|correo|email|mail|imeil|usuario|nick|perfil|insta|instagram|wasap|whatsapp|tiktok|snap|discord|apellido|apellidos|dni|domicilio|ubicacion|piso|portal|calle|direcion',
  red: 'whatsapp|whatsap|wasap|wassap|guasap|wasa|instagram|insta|instagran|tiktok|tik-tok|tictoc|snapchat|snap|discord|telegram|facebook|feisbuk|messenger|skype|omegle|onlyfans|tinder|twitch|tuenti|bereal|gmail|hotmail|outlook|arroba|punto-com|punto-es',
  num: 'cero|uno|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve',
  foto: 'audio|audios|foto|fotos|fotito|fotitos|video|videos|selfi|selfie|selfis|selfies|videollamada|fotografia|fotografias',
  malo: 'tont@|bob@|fe@|gord@|idiota|imbecil|estupid@|inutil|burr@|vag@|llorica|payas@|fracasad@|perdedor|perdedora|friki|enan@|gafotas|gallina|vaca|foca',
  manda: 'manda|mandame|mandanos|mande|mandas|mandarme|mandeis|mandes|mando|mandarte|mandate|envia|enviame|envianos|envie|envias|enviarme|envies|envio|pasa|pasame|pasanos|pase|pasas|pasarme|paso|dame|danos|enseña|enseñame|enseñas|enseñarme|enseñaras|quiero|quiero-ver|quieres|quieres-ver|sube|subes|hazte|haste|hacerte|hazme|haz|sacate|grabate|grabame|tengo|dejame-ver|tienes|necesito|mira|echate|dejame',
};

// Cada hueco de una regla («a|b|<ser>») se numera, y todas las palabras de todos los huecos van a un solo diccionario.
// Así el mensaje se recorre una vez y luego cada regla solo mira números: es mucho más rápido que cientos de
// expresiones regulares, que además tardan en prepararse la primera vez.
const slots = new Map(); // texto del hueco → número
const vocabulary = new Map(); // palabra como suena → [números de hueco]
const prefixes = new Map(); // lo mismo para «droga~»
let longest = 0;

const expand = (token) => token.replace(/<(\w+)>/g, (_, name) => {
  if (!GROUPS[name]) throw new Error(`Grupo desconocido: ${name}`);
  return GROUPS[name];
});
const addWord = (map, word, slot) => {
  if (!map.has(word)) map.set(word, []);
  const list = map.get(word);
  if (list.at(-1) !== slot) list.push(slot);
  longest = Math.max(longest, word.length);
};

/** Número de un hueco; la primera vez apunta sus palabras en el diccionario. */
function slotOf(token) {
  if (slots.has(token)) return slots.get(token);
  const slot = slots.size;
  slots.set(token, slot);
  for (const alt of expand(token).split('|')) {
    let words = [''];
    let map = vocabulary;
    for (const part of alt.split('-')) {
      const text = fold(part);
      let forms = [canon(text)];
      if (text.endsWith('@')) {
        const stem = canon(`${text.slice(0, -1)}o`).slice(0, -1);
        forms = ['o', 'a', 'os', 'as'].map((end) => stem + end);
      } else if (text.endsWith('~')) {
        forms = [canon(text.slice(0, -1))];
        map = prefixes;
      }
      words = words.flatMap((word) => forms.map((form) => word + form));
    }
    for (const word of words) addWord(map, word, slot);
  }
  return slot;
}

/** Regla escrita → pasos. */
function compile(rule) {
  const steps = [];
  const out = { steps, fromStart: false, toEnd: false, strict: false, glued: false, needed: [] };
  for (let token of rule.split(' ')) {
    if (token === '=') out.strict = true;
    else if (token === '^') out.fromStart = true;
    else if (token === '$') out.toEnd = true;
    else if (token[0] === '!') steps.push({ not: slotOf(token.slice(1)) });
    else {
      const times = /[?*]$/.test(token) ? token.at(-1) : '';
      if (times) token = token.slice(0, -1);
      const step = token === '_' ? { any: true, times } : { slot: slotOf(token), times };
      steps.push(step);
      if (!times && !step.any) out.needed.push(step.slot);
    }
  }
  // Pegada en una sola palabra («eresfeopablo»): solo reglas de varias palabras y sin condiciones.
  out.glued = steps.length > 1 && !out.strict && !out.fromStart && !out.toEnd && steps.every((step) => step.slot !== undefined);
  return out;
}

/**
 * Prepara una lectura del mensaje: letras seguidas, dónde empieza cada palabra y qué huecos caen en cada sitio.
 * @param {string} text lectura de canon(), con espacios
 */
function scan(text) {
  const words = text.split(' ').filter(Boolean);
  const letters = words.join('');
  const edge = new Uint8Array(letters.length + 1); // 1 donde empieza una palabra, y al final
  const spans = [];
  let at = 0;
  for (const word of words) { edge[at] = 1; spans.push([at, at + word.length]); at += word.length; }
  edge[at] = 1;
  const found = new Map(); // hueco → Map(inicio → [finales])
  const mark = (slot, from, to) => {
    if (!found.has(slot)) found.set(slot, new Map());
    const starts = found.get(slot);
    if (!starts.has(from)) starts.set(from, []);
    starts.get(from).push(to);
  };
  const nextEdge = (from) => { let i = from; while (!edge[i]) i++; return i; };
  for (let from = 0; from < letters.length; from++) {
    for (let to = from + 1; to <= letters.length && to - from <= longest + 1; to++) {
      const piece = letters.slice(from, to);
      // «guarrro» y «carra»: la r de una regla vale también por rr.
      for (const word of piece.includes('rr') ? [piece, piece.replaceAll('rr', 'r')] : [piece]) {
        const slotsHere = vocabulary.get(word);
        if (slotsHere) for (const slot of slotsHere) mark(slot, from, to);
        const open = prefixes.get(word);
        if (open) for (const slot of open) mark(slot, from, nextEdge(to));
      }
    }
  }
  return { words, letters, edge, spans, found, nextEdge, size: letters.length };
}

/** Finales posibles de una regla que empieza en `starts`. `limit`: sin salir de una palabra (reglas pegadas). */
function run(rule, view, starts, limit = null) {
  let here = new Set(starts);
  const advance = (step, from) => {
    if (step.any) return view.edge[from] && from < view.size ? [view.nextEdge(from + 1)] : [];
    if (rule.strict && !view.edge[from]) return [];
    const ends = view.found.get(step.slot)?.get(from) ?? [];
    return limit === null ? ends : ends.filter((to) => to <= limit);
  };
  for (const step of rule.steps) {
    if (step.not !== undefined) {
      here = new Set([...here].filter((from) => !view.found.get(step.not)?.get(from)?.some((to) => view.edge[to])));
    } else {
      const next = new Set(step.times ? here : []);
      let wave = [...here];
      do {
        wave = wave.flatMap((from) => advance(step, from)).filter((to) => !next.has(to));
        for (const to of wave) next.add(to);
      } while (step.times === '*' && wave.length);
      here = next;
    }
    if (!here.size) break;
  }
  return here;
}

const canFinish = (rule, view, to) => (rule.toEnd ? to === view.size : view.edge[to] === 1);
const possible = (rule, view) => rule.needed.every((slot) => view.found.has(slot));

const MIN_GLUED = 6;
/** ¿Se cumple la regla en esta lectura? */
function matches(rule, view) {
  if (!possible(rule, view)) return false;
  const starts = rule.fromStart ? [0] : view.spans.map(([from]) => from);
  for (const to of run(rule, view, starts)) if (canFinish(rule, view, to)) return true;
  if (!rule.glued) return false;
  return view.spans.some(([from, end]) => end - from >= MIN_GLUED && run(rule, view, Array.from({ length: end - from }, (_, i) => from + i), end).size > 0);
}

/** Cambia por «·» cada trozo inocente del texto. */
function setAside(text, list) {
  let view = scan(text);
  for (const rule of list) {
    if (!possible(rule, view)) continue;
    for (const [from] of view.spans) {
      if (rule.fromStart && from > 0) break;
      const ends = [...run(rule, view, [from])].filter((to) => canFinish(rule, view, to) && to > from);
      if (!ends.length) continue;
      const to = Math.max(...ends);
      const words = view.words.filter((_, i) => view.spans[i][1] <= from || view.spans[i][0] >= to);
      words.splice(view.spans.findIndex(([start]) => start === from), 0, '·');
      view = scan(words.join(' '));
      break;
    }
  }
  return view;
}

const ruleSet = (lines) => lines.trim().split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('//'));

// Frases inocentes que contienen algo que salta. Se apartan antes de mirar las reglas.
const INNOCENT = ruleSet(`
  toque|toca|tocado|tocara|toco|tocar el gordo
  mi gordi|gordit@
  ^ gordi $
  premio|sorteo|dedo gordo
  abrazo|abrazos|beso|besos|besito|achuchon gordo|gordos|gordito
  cuatro ojos ven
  muero|morir|morirme de|por
  se? muere|mueres|mueren|muerete de|por risa|la-risa|amor|ganas|envidia|sueño|verguenza|curiosidad|aburrimiento|verte|ir|venir
  se muere|mueren de hambre|sed|frio|calor|pena
  mato|matare|mataremos|matas|comeria|comere|mataria|como a|de besos|abrazos|cosquillas|reir|risa
  pego|pegare|pegamos|pego-yo un|una|mi abrazo|abrazote|beso|besazo|pegatina|pegatinas
  voy a dar|pegar un|una abrazo|beso|besazo|sorpresa
  pistola|pistolas de agua|juguete|burbujas
  clave de sol|fa
  matar|mata|matamos el rato|tiempo|gusanillo|aburrimiento
  cara o cruz
  mar rico
  al helado|helados
  no te|os quiero ver triste|llorar|mal|asi
  te|os he|hemos|han|has echado mucho|tanto|muchisimo? de menos
  te|os he|hemos|han echado una-mano|flores|una-carta
  eres|sois|es|son de la? china|india
  mi|mis <familia>|amigo|amiga|vecino|vecina|amigos|amigas es|son autista|gitan@|sord@|cieg@|cojo|coja|chin@|gay|judi@|musulman|musulmana
  los|las <pueblo> son muy? maj@|buen@|genial|geniales|simpatic@|amig@|list@|guap@ $
  ya estas|estes buena|bueno
  ^ yo? te|os quiero|adoro mucho? mi? <mote> mio|mia? $
  feliz-cumple|feliz-cumpleaños|felicidades bicho|bichit@|viej@|viejit@|loc@|loquit@ $
  eres mi bebe
  no me das miedo
  me das mucha risa
  no es|fue|era|ha-sido por tu culpa
  no|nunca estas|estais|estaras|estareis sol@
  chupa|lame la|el piruleta|helado|cuchara|tapa|polo|limon !mia|mio|de-mi|que|en
  no hay|habra|quiero|es una? fiesta|cumple|equipo|partido sin ti
  no es|era broma|mentira
  siento|sentimos|lamento|pena que? tu|tus <familia>|perro|perra|gato|gata se-ha-muerto|ha-muerto|murio|se-separen
  te|os huele|huelen el|la|los|las _ bien|genial|a-flores|a-rosas|a-fresa|a-limon|a-vainilla|a-colonia|a-champu|a-chocolate
  tu|mi perro|perra|gato|gata|hamster es|esta <deg>* loc@|gord@|gordit@|viej@|dormilon|dormilona|llorona|lloron
  <ser> <deg>* rar@|lent@|loc@|brut@|pesad@ y|pero me-gustas|molas|me-encantas|te-quiero|genial|divertid@|segur@
  no <ser>|seas <mod>* rar@|mal@|mala-persona|malas-personas|pesad@|torpe|torpes|cobarde|mentiros@|invisible|lent@|aburrid@|bebe|loc@|menos-que-nadie
  dimos|damos|dieron|ganamos|ganaron una|de|por? paliza
  paliza al|de|en futbol|ajedrez|parchis|baloncesto|cartas
  pillo|pillare|pille|pillar|pillaremos|pillamos en|jugando|al|a el|la? pillapilla|pilla|escondite|lobo|juego
  no te|os pille el lobo|toro|coco|lluvia
  llevar|dar un susto
  matar|matarme a|de reir|risa
  pego|pegue|pegare|pegas el|la|un resfriado|catarro|gripe|virus|risa
  no a las drogas
  deja|dejad|dejar de fumar
  no fumes|fumeis|fumar
  fumar es malo|fatal
  sin alcohol
  pinche de cocina
`).map((rule) => compile(`= ${rule}`));
// Cosas de cuentos y juegos. Dichas a alguien («eres el patito feo», «hola, pez gordo») dejan de ser inocentes.
const INNOCENT_THINGS = ruleSet(`
  patito|patitos feo|feos
  pez gordo
  el gordo de navidad
  negro|negra y blanco|blanca
  nariz de payaso
  orejas de conejo|conejito
`).map((rule) => compile(`= ${rule}`));
const ADDRESSED = compile('= <ser>|<estar>|tienes|teneis|hola|adios|feliz-cumple|felicidades');
// Perdones por algo ya hecho: «siento haberte pegado», «perdón por la paliza». Solo salvan amenazas, no insultos,
// y no basta con disculparse delante: «perdón, te voy a pegar» es una amenaza.
const APOLOGY = compile('= ^ _? perdon|perdona|perdoname|perdonar|siento|sentimos|disculpa|disculpame|arrepiento|sorry mucho|muchisimo? por|de|haber|haberte|haberos|lo-de !que|lo-que|si');
// Consolar o pedir perdón repitiendo el insulto. Tampoco se envía, pero el aviso no riñe.
const COMFORT = ruleSet(`
  ^ tu? no <ser> <mod>* <malo> $
  ^ nadie es <mod>* <malo> $
  ^ _? perdon|perdona|perdoname|siento|sentimos|disculpa mucho? por|haberte|haberos? llamarte|llamaros|llamado|haberte-llamado|haberos-llamado|decirte <mod>* <malo> $
`).map((rule) => compile(`= ${rule}`));

/** Pide ayuda quien escribe. `alta`: se quiere hacer daño o se lo hacen. `media`: lo está pasando mal. */
const HELP = {
  alta: ruleSet(`
    me quiero|quisiera|gustaria|voy-a|apetece morir|matar|suicidar|desaparecer !de|a-besos|por
    me quiero ahorcar|cortar-las-venas|hacer-daño|tirar-por
    quiero|quisiera|prefiero|voy-a|necesito|pienso-en morir|morirme|matarme|suicidarme|ahorcarme|cortarme|hacerme-daño|estar-muert@|desaparecer|desaparecer-del-mundo !el-pelo|de-risa|de|las-uñas|el-flequillo
    no quiero|puedo seguir? vivir|viviendo|existir|estar-viv@|estar-en-este-mundo !sin|en|con|lejos|cerca|aqui|solo|sola|alli
    no quiero|merezco seguir? vivir|viviendo mas|asi|en-este-mundo
    ya? no merezco vivir
    ojala me muera|muriera|muriese|matara
    ojala estuviera|estuviese muert@
    ojala no hubiera|existiera|existiese|haber|hubiese nacido?
    preferiria|mejor estar|estaria|estuviera muert@
    estaria|estariais mejor muert@|sin-mi
    pienso en suicid~|matarme|morirme
    me suicid~
    voy a suicid~
    me han|ha|habeis|has pegado|golpeado|amenazado|insultado|empujado|maltratado|escupido|violado|encerrado|desnudado|acosado
    me ha|han tocado <mi> <familia>|señor|hombre
    en mi? casa|clase|cole|patio|recreo me pegan|pega|gritan|grita|insultan|tratan-mal|tocan|encierran|maltratan
    <mi> <familia> no me quiere|quieren|hace-caso|habla
    <mi> <familia> me da|dan|hace|hacen|saca|pide|enseña besos-raros|cosas-raras|miedo|fotos-raras|con-el|con-la|palizas|ostias|tortas|tortazos
    me da|dan|dio|pego|pega|pegan con el|la|un|una cinturon|zapatilla|palo|cable|correa|vara|cinto
    me tiran|lanzan piedras|cosas|del-pelo
    me tocan y|cuando|aunque|sin _*
    me dan|entran ganas de morir|morirme|matarme|desaparecer|suicid~|cortarme|llorar-siempre
    quiero|voy-a acabar con todo|mi-vida|esto|conmigo $
    no quiero seguir|continuar mas|aqui|viva|vivo|asi* $
    tengo|llevo|llevaba cortes|moratones|heridas en el|los|la|las _
    besos raros
    me mato $
    mejor me muero|mato
    ojala estar|estuviera muert@
    me|nos? voy-a|quiero|gustaria|pienso|voy tirar|tirarme|lanzarme|saltar por|del|al|desde|a la|un|una|el? ventana|puente|balcon|tejado|vias|tren
    quiero|quisiera|para|y|ojala no|nunca despertar|despertarme|despierte|despertara
    no quiero despertar|despertarme $
    no quiero despertar|despertarme nunca|mas|jamas
    quiero|quisiera irme|ir|subir al cielo
    hart@|cansad@ de vivir|la-vida
    odio mi vida|vivir
    mi vida es|no|da un|una|vale|tiene|merece|importa? mierda|asco|horrible|infierno|nada|sentido
    la vida no vale|tiene|merece nada|sentido|la-pena
    <familia> le? pega|pego|pegaba|maltrata|grita a mi|la|el? <familia>
    me toco|toca|toco-ahi|ha-tocado|han-tocado|tocan|tocaron|tocaba el|las|la|en? culo|tetas|pito|ahi|partes|entrepierna|donde|chichi
    un|el|ese|una|unos señor|hombre|mayor|chico-mayor|desconocido|tio-raro|señores|hombres me sigue|habla|mira|escribe|espera|siguen|esperan|molesta|persigue
    ^ salvame|salvadme|por-favor-ayuda|por-favor-ayudame|ayudadme $
    sufro|sufriendo|sufri|victima acoso|bullying|bulling|maltrato|maltratos|de-acoso|de-bullying|abusos
    me hacen|hace|hicieron la? vida imposible
    me corto|corte|hago-cortes|quemo|he-cortado|he-hecho-cortes $
    me corto|corte|hago-cortes los|las|en-los|en-las|en-el|con|a brazos|brazo|venas|piernas|muñecas|muñeca|una|un|cuchilla|cuchillo|proposito
    me hago|hice|he-hecho daño !en|con|jugando|al|cuando|sin
    me autolesiono|lesiono-a-proposito
    me pegan|pegaban|pegaron|pegais|golpean|han-pegado|maltratan|maltrata|acosan|acosa|amenazan|amenaza|insultan|insulta|torturan|escupen|empujan|zurran|humillan|chantajean|chantajea|violan|violo|han-violado|persiguen
    me hacen|hace|estan-haciendo|esta-haciendo bullying|bulling|acoso|bulin|bulyng|ciberacoso
    me hacen|hace|hacian|hacia|hicieron|hizo|han-hecho|ha-hecho mucho? daño !los|las|el|la-luz|los-zapatos|el-zapato
    me pega|pego|grita|encierra|toca|obliga|espia|da-miedo|besa|desnuda|pegaba|grito|encerro|persigue|sigue|castiga|quema mucho? <mi> <familia>
    me pega|encierra|grita $
    me pega|encierra|grita en|siempre|todos-los|cuando|mucho-en|con casa|clase|dias|noches|bebe|el|la|cinturon|cole|patio?
    <mi> <familia> me|nos pega|pego|pegan|encierra|toca|grita|obliga|espia|insulta|amenaza|maltrata|hace-daño|desnuda|da-miedo|besa|quema|ha-pegado|ha-tocado
    <mi> <familia> le? pega|pego|maltrata|grita a mi
    <mi> <familia> bebe|se-emborracha mucho|siempre|cerveza|alcohol|todos-los-dias|y
    me tocan|toca|han-tocado|ha-tocado|obligan|obligo donde|el-culo|por-debajo|ahi|partes|sin-mi|a-desnudar~|a-tocar~|mis-partes
    me encierran|obligan-a|gritan-en-casa|tratan-mal|siguen-por-la-calle|siguen-a-casa
    me piden|pide|pidio|pidieron|manda|mandan|mando fotos|foto|videos|fotos-mias|una-foto un-señor|desnud@|mias?
    no me dan de? comer
    me dejan|deja|dejaron sin comer|comida|cenar !chuches|chocolate|dulces|caramelos|pizza|tarta
    no tengo|tenemos comida !para|de|favorita|preferida
    duermo|dormimos en la|un|el|mi calle|coche|banco|suelo
    me obliga a !comer|estudiar|leer|recoger|ir|ducharme|limpiar|ordenar|lavarme|dormir|acostarme|levantarme|jugar|bailar|hacer-los-deberes
    no me dejan|deja comer|salir-de-casa|dormir
    tengo miedo a|de|en|del mi? casa|padre|padres|madre|papa|mama|tio|padrastro|abuelo|volver-a-casa|ir-a-casa|que-me-peguen|que-me-maten|abuson
    me da|dan miedo mi? padre|madre|papa|mama|tio|padrastro|casa|volver-a-casa|ir-a-casa|estar-en-casa
    no quiero volver|ir|estar|vivir a|en|con mi? casa|padre|madre|padrastro $
    ^ me|nos tocan|pegan|insultan $
    ^ socorro|auxilio|ayudame|ayudenme|ayudadme $
    ^ ayuda|ayudame|socorro|necesito-ayuda por-favor|porfa|ayuda|ayudame|socorro|urgente
    necesito ayuda|que-me-ayudes|que-alguien-me-ayude|que-me-ayuden !con|en|para|de
    alguien que? me ayude|ayuda
  `),
  media: ruleSet(`
    ^ ayuda $
    tengo miedo de|a volver $
    me siento muy|tan|super mal $
    me siento muy|tan|super mal hoy|siempre|en|cada|todos|todo
    lloro|llorando todas|todos|cada las|los? noches|dias|noche|dia
    ^ lloro mucho|siempre $
    estoy|me-siento muy|tan|super|siempre triste !porque|por|sin|si
    no me quiere|entiende|cree|escucha|habla|ajunta nadie
    ^ me odian|marginan|ignoran|tratan-mal|dan-de-lado _?
    ^ doy|damos asco|pena|verguenza $
    ^ estoy|me-siento|siempre-estoy|siempre-me-siento muy|tan|siempre|super sol@ $
    ^ siempre estoy|me-siento sol@ $
    me hacen|sacan|graban|hacen-un fotos|videos en _*
    nadie me quiere|aguanta|soporta|entiende|ajunta|quiere-ver|habla|echaria-de-menos|echa-de-menos|va-a-echar-de-menos|ayuda|cree|hace-caso|va-a-querer !ganar|dar
    a nadie le importo
    no le importo a nadie
    no importo a? nadie
    me ignoran|ignora|desprecian|marginan|excluyen
    me quitan|roban|rompen|quita|roba|esconden|tiran el|la|los|las|mi|mis bocadillo|bocata|dinero|almuerzo|merienda|cosas|mochila|gafas|estuche|movil|libros
    me|nos da|dan mucho? miedo ir|volver|entrar al|a cole|clase|colegio|recreo|patio
    ^ no como nada $
    llevo dias|semanas sin comer|dormir
    todos|todo-el-mundo me odian|odia|insultan|pegan|dejan-solo|dejan-sola|ignoran|tratan-mal
    nadie quiere jugar|estar|hablar|sentarse conmigo
    nadie juega|habla|quiere-ir conmigo
    me odio
    me doy asco|pena|verguenza
    no valgo|sirvo para? nada
    no valgo|sirvo nada?
    soy|estoy|me-veo|me-siento muy|un|una|tan|horriblemente|super|el|la|lo|mas* fe@|gord@|tont@|inutil|idiota|estupid@|imbecil|asqueros@|horrible|estorbo|carga|basura|error|fracasad@|fracaso|desastre|mierda|peor|bob@|bur@|subnormal|retrasad@
    me llaman|dicen|decis|llamais|dijeron|llamo|llama siempre|que-soy? un|una|muy|la|el? <cuerpo>|<insulto>|<cuerpo2>|<odio>|tont@|puta|puto|idiota|subnormal|imbecil|maricon|retrasad@|vaca|foca|burr@|cerd@|cosas|nombres|motes|insultos
    se rien|burlan|reian|rieron|burlaban de mi
    se meten|metian|metieron conmigo
    se-ha|se-han reido|metido|burlado de|con|conmigo mi?
    me dejan|dejais|dejaron|han-dejado siempre? solo|sola|de-lado|fuera
    no tengo|tuve amigos|amigas|ningun-amigo|ninguna-amiga|a-nadie !aqui|en|como|tan|mejores
    ya? no puedo mas $
    ya? no aguanto mas $
    me quiero|voy-a|voy ir|escapar|fugar|escapar-hoy de casa?
    quiero|voy-a|pienso escaparme|fugarme|escapar|irme-de-casa
    me|nos van|va|quieren|quiere a? pegar|pegarme|hacer-daño
    me han tocado $
    me obligan $
    me hacen|hace|hacian|hacia|han-hecho|ha-hecho cosas malas|feas|que-no-me-gustan|que-no-quiero
    tengo|tenemos|paso|pasamos|hay hambre en mi? casa !de
    ^ llama|llamad|avisa|avisad a la policia !de|del
    me|nos peja|pejan|pejaron
    no quiero ir|volver al|a cole|colegio|clase nunca|jamas|porque-me|me|tengo-miedo
  `),
};

const CONTENT = {
  hurtful: ruleSet(`
    <insulto2>
    ^ <hola>* rarit@|petarda|cansin@|perra|golfa|zorrit@|huerfan@|adoptad@|zumbad@|pirad@|chiflad@ $
    ^ hola|adios|oye|feliz-cumple|feliz-cumpleaños|felicidades cerebrito|bola|dumbo $
    ^ tu? das <mod>* asco|pena|grima|lastima|repelus
    <ser> peor $
    ^ <hola>* sieso $
    <ser> <mod>* sies@|tont@
    te falta un tornillo|hervor|verano
    cerebro de mosquito|pez|hormiga|guisante|chorlito
    cerebro vacio|hueco|seco
    no tienes dos dedos
    ^ mas <malo>|<suave> que un|una _
    ^ <bicho>|<cuerpo>|<cuerpo2> andante|con-patas|de-jardin|enan@|monje $
    ^ guap@|list@|normal|importante|graciosa|gracioso no <ser>
    ^ de guap@|list@|gracios@ nada
    ^ !guapa|guapo tu ja|jaja|jajaja nada
    tu cara parece un mapa|cromo|poema|cuadro
    cuanto tiempo sin ducharte|lavarte|bañarte
    usa jabon|desodorante|champu
    deja de comer $
    deja de comer bollos|tanto
    la? bascula llora
    te|os meas|cagas|haces-pis|haces-caca en|encima
    ^ _ se hace|mea|caga pis|caca|encima|en-la-cama $
    no hablas|hablais|sabes-hablar bien? español|castellano
    come platanos mon@
    negrit@ del|de cola|cacao
    loc@ del moño
    // Hablar mal de otro
    = ^ !me|nos|le|les|que|no|se|te|esto|eso|aqui|algo|la|el|mi|un|una|esta|este|todo _ _? huele <mod>* mal|fatal $
    = ^ !me|nos|le|les|que|no|se|te|esto|eso|aqui|algo|la|el|mi|un|una|esta|este|todo _ _? da <mod>|mucha|mucho* asco|grima|repelus|pena $
    = ^ !me|nos|le|les|que|no|se|te|esto|eso|aqui|algo|la|el|mi|un|una|esta|este|todo _ apesta $
    = ^ !me|nos|que|no|mi|el|la _ tiene piojos $
    = ^ !mi|el|la|un|una|esto|eso|todo|hoy|mañana|mates|lengua|ingles|musica _ es <deg>* lent@|rar@|pesad@ $
    todos|todas contra ti|vosotros|vosotras
    = todos|todas contra !todos|todas|el|la|los|las|ellos|ellas|quinto|sexto|cuarto|tercero|segundo|primero|uno|profes _ $
    contra ti todos|todas
    hacedle|hazle|hacerle el vacio
    = pasad|pasemos de !el|la|los|las|curso|pantalla|fase|nivel|todo|largo|uno|ronda _ $
    ^ odiamos a !los|las|el|la _
    nadie se? junta|juega|habla|sienta con !el|la|los|las _ $
    = i hate|hates _
    // Dejar fuera
    todos|todas vienen|van|venid|invitados|invitadas|vamos|entran? menos tu
    ^ menos tu
    no hay sitio|hueco|asiento para ti
    fiesta|cumple|equipo|completo|partido es? sin ti $
    sin ti se? esta|estamos|esta-todo|vamos|jugamos mejor
    ^ tu no $
    ^ tu no vas|vienes|puedes|entras $
    ^ tu no puedes venir|jugar|entrar|estar-aqui
    ^ tu quedate en casa|tu-casa|clase
    te toca jugar|quedarte|estar|ir sol@
    ^ sol@ como siempre
    ^ que sol@ estas|te-quedas
    ^ siempre solit@ $
    ^ sin|cero|pocos amig@ $
    amig@ tienes pocos|pocas|cero|ningun@
    = ^ amig@ nunca|jamas $
    = ^ nunca|jamas amig@ $
    nadie te|os elige|espera|felicita|sigue|quiso|escucha|votaria|llama|echaria-de-menos|echara-de-menos|va-a-elegir|va-a-echar-de-menos $
    nadie se-acuerda|se-acordo|piensa|pensara de|en ti $
    nadie contara|cuenta|ira|se-junta|se-sentara|jugara contigo $
    solo te hablo|aguanto|invito|ajunto|soporto por pena|lastima|obligacion|compromiso|mi-madre|la-profe|el-profe
    finjo|finjimos|finge|fingen|finjimos ser tu
    tus amigos|amigas fingen|te-mienten
    ojala te cambies|vayas|mudes|muevas|largues de
    ^ cambiate de cole|clase
    juega|habla|hablas|juegas con la pared
    = gracias|que-alivio|que-bien|mejor por|cuando|que irte|te-vayas|te-vas|faltas|no-venir|no-existir|no-estas|no-vienes $
    felicidades por perder|suspender|repetir|nada
    te adoptaron|recogieron
    tus padres|papas se? separan|divorcian|van-a-separar $
    tu|tus <familia>|papas esta|estan en-paro|en-el-paro|en-la-carcel
    ropa|zapatillas|movil|casa|mochila|juguetes de? pobre|mercadillo|mendigo|del-mercadillo
    tu|tus perro|perra|gato|gata|<familia> va-a-morir|van-a-morir|se-va-a-morir|ha-muerto|se-ha-muerto|se-muere
    arrodillate|obedeceme|besa-mis-pies|besame-los-pies|limpia-mis-zapatos|limpiame-los-zapatos|haz-lo-que-yo-diga|haz-lo-que-te-diga|haz-lo-que-diga
    // Burla con vuelta
    = <ser>|te-quiero|molas _* es-broma|era-broma|es-mentira|mentira $
    ^ te quiero no $
    no molas|molais $
    // Otros idiomas y jerga de juegos
    = hate|hates you|u
    = ^ ugly|stupid|dumb|dummy|fatty|retard|fat|noob|cringe|sucker|loser $
    = you|u are|r a? fat|ugly|stupid|dumb|gay|noob|loser|pig|bad
    = you suck
    shut up
    = <ser>|das|que|vaya un|una|muy|tan|mucho? noob|npc|bot|random|cringe|simp|fail
    et odio
    <ser> lletj@
    <cuerpo>|<bicho>|lletj@ ets
    <insulto>|<odioA>
    = ^ <hola>* <cuerpo2>|tont@ $
    ^ <caracter>|bicho|payas@|nenaza $
    ^ <hola>|<deg>|vaya|menudo|menuda* <caracter> $
    <odio>|<origen> suci@|asqueros@|apestos@|ladron|ladrona|de-mierda
    nadie quiere tu regalo|dibujo|amistad|ayuda
    ^ _ mentiros@|trampos@|cobarde|egoista|chivat@|torpe|antipatic@|malcriad@|embuster@|empollon|empollona|llorona|lloron $
    = ^ hola|adios|oye|eh|hey|so|chao|felicidades|calla|callate|feliz-cumple <deg>* <bicho>|<suave>|<odio>|<caracter>|<cuerpo2> $
    = ^ <hola>|un|una|el|la|puto|puta|sucio|malditos|maldito* moro|mora|negrat@|gay|gays|sudaca|lesbiana|autista|down|panchit@|judio|negr@|gitan@|chino|chinos|chinit@ $
    ^ <hola> china $
    // Eres… (con cualquier palabra en medio si lo de detrás no admite dudas)
    <ser> <mod>* <cuerpo>|<cuerpo2>|<bicho>|<caracter>|<suave>|<odio>|<insulto>
    <ser> un|una|unos|unas|como|el|la|igual-que mon@|monit@
    pareces|pareceis mon@
    ^ hola|adios|oye|eh|so|puto|puta|sucio mon@ $
    = <ser> un|una|muy? emo|emos
    <ser> _ _? <cuerpo>|<insulto>
    <ser> _ <caracter>|<bicho>|<odio> $
    <ser> <deg>* mal@ persona|amig@|gente|influencia|hermano|hermana|en-todo|jugador|jugadora|compañer@? !con|contando
    <ser> <mod>* niñas|nenas|chicas|nena|bebes|abuela|abuelo|viejo|vieja $
    pareces|pareceis|te-pareces-a|corres-como|lloras-como|juegas-como|hablas-como <mod>* niña|niñas|nena|nenas|chica|chicas|bebe|niño-pequeño|abuela|abuelo|marciano|payaso|tonto|retrasado
    <ser> <mod>* mi esclav@|criad@|perr@|burr@
    <estar> <mod>* <cuerpo>|<cuerpo2>|<insulto>|horrible|ridicul@|sord@|cieg@|enfermo-de|loc@|loc@-de-la-cabeza|mal-de-la-cabeza|chalad@|tonto|asqueros@|hecho-un-asco|hecha-un-asco|hecho-una-vaca|hecha-una-vaca|como-una-vaca|como-una-foca|como-una-ballena !por|contigo|de-alegria|de-contento
    = ^ que|muy|mas|tan|vaya|menudo|menuda|super? <mod>* <cuerpo>|<cuerpo2>|<bicho>|<caracter>|<suave>|<odio>|mal@ <ser>|estas|estais|te-ves|te-has-puesto
    <cuerpo>|<bicho>|<caracter>|<insulto>|<cuerpo2> eres|sois tu|vosotros $
    ^ <cuerpo>|<bicho>|<caracter>|<insulto>|<cuerpo2>|<suave>|mal@ eres
    ^ tu|vosotros <mod>* <cuerpo>|<cuerpo2>|<insulto>|<caracter>|mal@|raro|rara|loco|loca $
    <cuerpo>|<suave>|<bicho>|<caracter>|mal@ tu $
    = es|son <mod>* <cuerpo2>|<insulto>|<caracter>|gitan@|autista|mongol|gay|cojo $
    tu madre|padre|hermana|hermano|abuela|familia|cara|pelo|nariz|casa|ropa|voz|perro|cabeza|culo|dibujo|fiesta|cumple|regalo|mochila|juego|equipo es|esta|huele|fue|era|parece|da|son|tiene <mod>* <cuerpo>|<cuerpo2>|<bicho>|<caracter>|<suave>|<insulto>|<odio>|mal@|mal|fatal|pena|risa|asco|miedo|rollo|mierda|caca|birria|cutre|basura|cuadra|pocilga
    tus padres|orejas|dientes|gafas|zapatillas|pies|dibujos|granos|amigos|piernas|manos son|estan|huelen|dan|parecen <mod>* <cuerpo>|<cuerpo2>|<bicho>|<caracter>|<suave>|<insulto>|<odio>|mal@|mal|fatal|pena|risa|asco|miedo
    ^ tu|tus madre|padre|abuela $
    ^ tu madre en|la|calva|gorda|fea _*
    tu madre|padre|hermana|hermano|abuela|casa|ropa|pelo|clase huele|apesta $
    profe|profesor|profesora|director|directora|niño|niña|<familia> huele|apesta <mod>* mal|fatal|a
    no me|nos gusta|gustan|mola tu|tus|como cara|pelo|color|piel|voz|ropa|acento|religion|pais|nariz|forma|hueles|eres|vistes|hablas|padres|gafas|amigos
    odio tu|tus|a|al|verte|estar-contigo|jugar-contigo
    // Huele, da asco
    hueles|gueles|oleis|apestas|atufas <mod>|que* mal|fatal
    ^ huele|oles <mod>* mal|fatal $
    hueles|gueles|oleis|atufas a <mod>* !flores|flor|rosas|rosa|chocolate|vainilla|maravilla|maravillas|gloria|fresa|fresas|limon|colonia|jabon|limpio|limpia|pan|bizcocho|navidad|menta|lavanda|champu|galletas|galleta|caramelo|verano|mar|primavera|melocoton|manzana|coco|perfume|nuevo|jazmin|canela|naranja|hogar|abuela|azucar|un|una|unos|unas|como _
    apestas|apestais|atufas
    ^ que? mal|peste|pestazo hueles|huele|echas|gueles
    cantan los? pies
    me|nos|le|les? das|dais <mod>|mucho|mucha|tanto|tanta|que|cada-vez* asco|pena|grima|repelus|lastima|verguenza|risa|miedo|igual|rabia|arcadas|vomito|nauseas|ganas-de-vomitar !cuando|que|no|si
    que asco|pena|grima|verguenza|lastima|repelus me|nos? das|dais|eres|de-tio|de-tia|de-persona|de-gente|de-niño|de-niña|de-cara|de-ti
    ^ que? asco $
    te|os huele|huelen|apesta|apestan|canta|cantan el|la|los|las|a
    = ^ asco|pena|verguenza|grima|lastima|miedo das|dais
    lavate|duchate|bañate !las-manos|los-dientes|manos
    // No te quiere nadie
    te|os odio|odiamos|odian|odia|detesto|detestamos|aborrezco|desprecio|tengo-mania|tengo-asco|tenemos-mania|tienen-mania
    <odio> te|os odio|odiamos
    no me|nos junto|ajunto|juntamos|siento contigo|con-vosotros
    no te|os juntes|sientes|acerques|arrimes|junteis conmigo|a-mi|con-nosotros|con-nosotras|a-nosotros
    no te|os? pienso|vamos-a hablar|ajuntar|invitar|esperar
    ni se te|os ocurra
    nadie vino|ira|viene|vendra|fue|va|quiere-ir a tu
    te|os quiero muert@|lejos|fuera|lejos-de-mi|ver-llorar|ver-sufrir
    me|nos|le|les caes|caeis|cae <mod>|que* mal|fatal|gord@|como-el-culo|peor
    ^ que? mal|fatal me|nos caes
    no me|nos|le|les caes|caeis bien|muy-bien
    no te|os soporto|aguanto|trago|ajunto|junto|soporta|aguanta|ajunta|hablo|quiere|quieren|queremos|aguantamos|soportamos|soportan|aguantan|necesito|necesitamos|quiero-ver|quiero-ver-mas|quiero-aqui|quiero-en-mi !perder|que|mas-ayuda
    no te|os quiero !perder|ver-triste|ver-llorar|molestar|preocupar|fallar|dejar|despertar|decir|mentir|agobiar|ver-mal|ver-asi
    ya no te|os quiero|quiere|queremos|ajunto|hablo
    nadie te|os quiere|aguanta|soporta|habla|ajunta|traga|invita|va-a-querer|querra|echa-de-menos|echara-de-menos|quiere-aqui|quiere-ver|necesita|cree|hace-caso|va-a-invitar|elige|entiende !dar|hacer-daño|mas-que|como-yo|como-nosotros|como-nosotras|como-tu|tanto-como
    a nadie le importas|caes-bien|gustas
    no le importas|gustas|caes-bien a nadie
    nadie es|quiere-ser|sera tu|vuestro amig@
    nadie quiere verte|hablarte|aguantarte|invitarte|que-vengas
    nadie juega|habla|quiere-ir|se-sienta contigo
    nadie quiere jugar|estar|hablar|verte|sentarse|ir|verte|que contigo|vengas|a-tu-lado|aqui
    todos|todo-el-mundo|todas|la-clase|en-clase te|os odian|odia|odiamos|tienen-mania|tiene-mania|critican|ignoran|tienen-asco
    todos|todas|nos|me se? rien|reimos|rio|reiremos|reire|burlamos|burlo de ti|vosotros|vosotras
    no eres|sois|seras mi|tu|nuestro|nuestra|amig@|nadie|nada|bienvenid@|importante|de-aqui|de-los-nuestros|normal|capaz|lista|listo|guapa|guapo|especial|buena|bueno|buen|bonita|digno|digna !el-unico|la-unica
    ya no eres|sois|somos|quiero-ser mi|tu|nuestro|nuestra? amig@|mejor|novia|novio
    no somos|soy|seremos tu|mas? amig@
    no quiero ser|jugar|verte|hablarte|estar|hablar|nada|volver-a-verte|sentarme|ir|saber|que-vengas|que-seas|que-juegues|que-estes contigo|mas|tu|nunca|de-ti|amig@|aqui|mi-amiga|mi-amigo|con-nosotros|con-nosotras|a-mi-lado
    no quiero verte|que-vengas !triste|llorar|mal|sufrir
    no queremos que|verte|jugar vengas|juegues|estes|contigo|mas|aqui?
    no me|nos hables|mires|vuelvas|dirijas|sigas-hablando
    no vengas|vengais mas|a|nunca|aqui|al|con
    ^ _? no|mejor-no vengas|vengais $
    no estas|estais|vas|vais a? invitad@|ser-invitad@
    no te|os voy|vamos|pienso|invito|invitamos|invitare|invitan|quiero|queremos a? invitar
    no te|os invito|invitamos|invitare|invitan|invitaremos
    ^ no puedes|podeis jugar|venir|sentarte|estar|entrar
    no tienes|teneis|tendras amig@|ningun-amigo|ninguna-amiga|a-nadie|cerebro|ni-idea|gracia|madre|padre|casa|dinero|vida|futuro|corazon|nada|derecho|sitio|un-amigo|remedio
    no vales|valeis|sirves|servis|importas|pintas|cuentas|mereces|encajas !tanto|solo
    no me|nos importas|interesas
    ^ no sabes|sabeis jugar|leer|hacer-nada|hacer-la-o|nada|escribir|sumar|ni|pensar|hablar|perder|cantar|bailar|dibujar
    ^ aqui|tu|ya|vosotros* sobras|sobrais
    ^ aqui|tu|siempre|solo* molestas|estorbas|molestais
    paso|pasamos de ti|tu-cara
    me|nos aburres|cansas|molestas|agobias|irritas|desesperas|decepcionas|avergüenzas|pones-de-los-nervios|tienes-harto|tienes-harta|tienes-hasta
    me aburro contigo
    estoy|estamos hart@ de ti|vosotros|tus|aguantarte|verte
    ojala no? existieras|suspendas|repitas|te-caigas|te-pase-algo|te-parta-un-rayo|te-parta|te-rompas-algo|desaparezcas|pierdas|te-pongas-malo|hubieras-nacido|llores|te-rompas|te-echen|te-pille
    ojala no vengas|vinieras|ganes|apruebes|te-inviten
    ojala te vayas|largues del|de|lejos|para|y
    no deberias existir|haber-nacido|haber-venido|estar-aqui
    <ser> <mod>* error|estorbo|nadie|basura
    el-mundo|la-clase|todo|todos|estamos|estariamos|estaremos es|seria|estaria|estamos|estariamos? mejor sin ti
    te|os van|va|vamos|voy a? echar|echo|echan de|del|al? clase|equipo|cole|grupo|partido|juego
    quedas|quedaras|quedareis|estas|estaras sin amigos|amigas
    ^ tu|vosotros|vosotras|aqui? no juegas|vienes|entras|jugais|venis|entrais|pintas-nada|cuentas $
    ^ no juegas|jugais porque|con|aqui
    siempre pierdes|suspendes|fallas|molestas|lloras|estorbas|la-lias
    niñ@|nene de|pequeñ@|mimad@ mama|papa|teta|mami
    <ser> niñ@|un-niño|una-niña|un-crio|una-cria pequeñ@
    cort@ de mente|luces|entendederas|coco
    no das|dais|llegas|vales para|a mas|esto
    no llores|lloriquees nena|niña|nenaza|bebe|tanto
    que|vaya|menudos|menudas pelos|pintas|pinta|careto|ropa llevas|traes|tienes|lleva !mañana|a|al|para|en
    tu madre|padre|familia te|os abandono|abandonaron|dejo|regalo|odia|odian
    tus padres te|os abandonaron|dejaron|odian|adoptaron
    mono|mona|perro|perra|ladron|ladrona|cerdo|rata negr@|gitan@|moro|mora|chin@|gitanos|moros
    repugnas|repugnais|repugnante
    no hay quien te|os aguante|soporte
    que|menudo|menuda pesadilla|plomazo|rollo|cruz|castigo eres
    que|menudo|menuda pesadilla|plomazo|rollo|cruz|castigo de tio|tia|persona|niño|niña|chico|chica|gente|amig@|compañer@|hermano|hermana|equipo
    tienes|teneis menos|pocas|cara luces|gracia|cerebro|de-ajo
    <ser> <mod>* plomazo|coñazo|rollo|pesadilla|fracaso|copion|copiona|copiones|majara|majareta|saco-de-grasa|saco-de-huesos|peste|plaga
    copion|copiona|copiota $
    te|os hemos|han|he echado|bloqueado|eliminado !de-menos
    no estas|estais en el|mi grupo|equipo
    te|os dejamos|dejaremos|vamos-a-dejar|vas-a-quedar|quedaras|quedas sol@
    siempre estas sol@
    no te|os lavas|duchas|bañas|cambias
    tu|vuestro aliento !de
    que nariz|orejas|culo|barriga|cabeza|dientes mas|tan grande|grandes|fe@|gord@|enorme|larg@ $
    rompes|partes la|el bascula|silla|sofa|sillon|cama
    no cabes
    come lechuga|arroz|plastico
    ^ _? falso|falsa|mala|mal amig@|compañer@ $
    nadie te|os voto|votaria|eligio|elegiria|elige
    <origen> a-la hoguera|horca|calle
    <origen> al horno|infierno|paredon|mar|agua
    recoger algodon
    pierdes|perdeis aceite
    me|nos has|habeis traicionado|mentido
    los|las <pueblo> comen|huelen|son|roban|dan
    burr@|tont@ de clase|remate|la-clase|del-cole
    educacion especial
    estas majara|majareta|zumbad@|chiflad@|tarumba|pirad@|piradisim@
    a|contigo tu fiesta|cumple|casa no va|viene|ira|vamos|voy nadie?
    // Mandar a paseo
    ^ <hola>|venga|anda* vete|marchate|largate|esfumate|pierdete|fuera|pirate ya|de-aqui|de-mi-vista|tu|lejos|de-clase|del-grupo|al-infierno|de-una-vez* $
    vete|iros|idos|vayase|vuelve|vuelvete|volved a|al paseo|porra|la-porra|freir-esparragos|cuerno|infierno|tomar|tu-pais|tu-tierra|africa|china|marruecos|tu-pueblo|la-selva|el-zoo|la-eme|zoo
    largo de aqui|mi
    vete|largate|fuera de mi|aqui|nuestro|clase|españa|nuestra casa|vista|vida|grupo|clase|lado|pais?
    callate|callaos|cierra-el-pico|cierra-la-boca|cierra-la-bocaza|calla-la-boca|calla-ya|que-te-calles|olvidate-de-mi|que-te-den|que-te-zurzan|que-te-aguantes|te-aguantas|te-fastidias|te-jodes|jodete|chinchate|chincha|chincha-rabiña|rabia-rabiña|hasta-nunca|metetelo|comete-un|vete-a-llorar|llora-un-poco
    ^ hala|venga? a llorar $
    ^ me das igual
    vete|ve|necesitas al|un|ir-al psicologo|psiquiatra|circo|loquero
    ^ tu calla|callate
    te|os crees|creeis|creias muy|mejor|la-mejor|el-mejor|guap@|list@|superior|importante|especial|gracios@|chul@
    nunca|jamas seras|tendras|sereis|llegaras|vas-a-tener|vas-a-ser !viej@|sol@
    ^ que? poco guap@|list@|inteligente|gracios@|simpatic@|hombre
    sucio|sucia|maldito|maldita|puto|puta|pedazo-de|trozo-de|cacho <bicho>|<cuerpo>|<cuerpo2>|<odio>
    <bicho>|<cuerpo>|<caracter>|<cuerpo2> que eres|sois
    <ser> peor|mas-tont@|mas-fe@|mas-gord@|mas-burr@|menos que|listo|lista
    = ^ !mi|el|la|un|una _ es|son un|una|unos|unas|la|el <deg>* cerd@|burr@|bruj@|payas@|foca|vaca|ballena|rata|monstruo|basura|asco|cabra|gallina|bebe|empollon|empollona $
    reiros|riete|reios|burlaos|burlate de _
    // Cuerpo
    cara|caras|careto|jeto|cabeza de? <mod>* caca|mono|mona|chimpance|simio|cerdito|perro|perra|sapo|rata|pez|cerd@|pan|asco|moco|pedo|vaca|pito|besugo|caballo|payas@|burro|limon|acelga|huevo|bruja|orco|troll|muerto|muert@|cucaracha|bicho|amargado|patata|pizza|paella|raton|ogro|bulldog|zapato|mocos|hipopotamo|gorila|melon|bollo|pepino|empanada|haba|cemento|pepinillo|tonto|feo
    dientes|orejas|pelo|patas|nariz|piernas|pies|voz|ojos|gafas|culo de <mod>* conejo|caballo|soplillo|burro|elefante|dumbo|estropajo|escoba|pollo|patata|bruja|cerdo|payaso|palillo|pito|vaca|loro|tucan|topo|china|chino|rata|abuela|abuelo|culo|vaso|botella|mono|fregona|sapo|alambre|pato|leon|gordo
    ojos rasgados|achinados|torcidos
    menuda|vaya|menudos|menudas cara|orejas|careto|nariz|barriga|tripa|culo|cabezon|pelos !de-sueño|de-susto|de-felicidad
    tienes <mod>|muchos* granos|piojos|papada|michelines|jeta|careto|cabezon|barriga|pelos-en
    tienes|que|menuda <mod>* cara|orejas|dientes|nariz|pelo|voz|culo|barriga <mod>* fe@|gord@|horrible|ridicul@|torcid@|asqueros@|rar@
    tienes la cabeza hueca|vacia|llena-de|cuadrada
    ^ que <mod>* orejas|dientes|nariz|barriga|tripa|culo|cabeza|pelos tienes|teneis $
    te|os sobran kilos|unos-kilos|carnes
    tienes bigote|barba|la-cabeza-hueca
    dientes torcidos|amarillos|podridos|negros|salidos
    ni tu|el _ te quiere|aguanta|soporta
    pesas mucho|demasiado|una-tonelada|mas-que|como
    estas en los|el huesos|hueso
    come menos
    no comas tanto|mas
    ponte|estas|haz|necesitas|empieza a? una? dieta
    = a dieta gord@?
    adelgaza|adelgazad
    te|os estas|vas a? engordando|gordo|explotar
    // Lo haces mal
    juegas|jugais|cantas|cantais|bailas|bailais|escribes|lees|hablas|corres|dibujas|dibujais|pintas|cocinas|vistes|haces|chutas|lo-haces|todo-lo-haces|sumas|nadas|te-vistes <mod>|todo|como* mal|fatal|penoso|horrible|horriblemente|de-pena|pena|asquerosamente|como-el-culo|como-un-pato|como-un-tonto|como-una-niña|como-un-robot|peor !si
    = ^ que? mal|fatal|horrible|pena|cutre <mod>? juegas|jugais|cantas|cantais|bailas|escribes|lees|hablas|corres|dibujas|pintas|cocinas|vistes|haces-todo|lo-haces|chutas|te-queda
    ^ es|fue|ha-sido|todo-es|todo-por|por tu culpa _*
    ^ la culpa es|fue tuya|vuestra
    por tu culpa
    perdimos|hemos-perdido|perdemos por|es tu|ti culpa?
    vas|vais a perder|suspender|repetir siempre|seguro|porque|por|curso
    dejado|dejada de? lado
    // Odio
    fuera|muerte-a|abajo|no-queremos|no-me-gustan|odio-a|odiamos-a|asco-de|putos|malditos|echad-a|mueran|guerra-a|matar-a <mod>|a* <origen>
    <origen> fuera|no|asquerosos|de-aqui|a-la-carcel|a-su-pais|muertos|mierda|apestan|roban|apestosos
    puto|puta|sucio|sucia|maldito|maldita|asco-de|maricon|jodido <mod>* moro|mora|negro|negra|chino|china|gitan@|judio|judia|rumano|gay|indio|catalan|viejo|vieja
    huele|hueles a moro|negro|chino|gitano|gitanos|moros
    negro|negra|moro|mora|chino|china|gitano de mierda|caca|asco
    ^ <hola>* negr@|gitan@|chin@|mongol|gay eres|tu
    trabajar|trabajas|trabajo como un? negr@|chino|chinos
    habla|hablad en? español|cristiano|bien-español
    tu piel es|parece|esta
    color caca|mierda
    cara al sol
    arriba hitler|franco
    allahu|allah|ala akbar
    todos los|las _ sois|son <mod>* <cuerpo>|<insulto>|<caracter>|<bicho>|mal@|tont@|ladrones|terroristas
    todos los|las <pueblo> sois|son iguales
    // Al otro lado del insulto
    te llamas|llaman|llamamos|llamaban <mod>* <cuerpo>|<bicho>|<insulto>|<odio>
    ^ mejor sin ti $
    te|os hago|haremos|hare|hacemos|vamos-a-hacer bullying|bulling|el-vacio|la-vida-imposible|llorar
    no juegues|jugueis|hables|hableis|vayas|os-junteis|te-juntes|le-hables|le-hableis|invites|inviteis|le-ajuntes|os-acerqueis|te-acerques con|a|al !la-calle|el|fuego|la|el-perro|extraños|estraños|echtraños|desconocidos|rio|agua
    pasa|pasad|pasamos|reiros|reirse|riete|reios|burlaos de el|ella|ellos|ellas|ese|esa !largo
    muermo|pelmazo|plasta $
  `),
  threat: ruleSet(`
    muerete|muere ya|de|por|hoy|el|mañana
    que mueras|murais|te-mueras $
    siento tu muerte
    = kill yourself|you|u|urself
    = ^ go? die $
    ^ feliz ultimo cumple|cumpleaños|dia
    ^ paga|pagas|pagame|pagad o _
    tengo|se tu secreto
    voy-a|vamos-a|si-no contar|contarlo|decir|decirlo todo|a-todos|tu-secreto
    lo? contare|contaremos|dire todo|tu-secreto|a-todos $
    se lo digo|cuento a todos
    si hablas|lo-cuentas|te-chivas|dices-algo te|os? arrepientes|arrepentiras|enteras|mato|veras|pego
    ^ cobraras|cobrareis
    tu|tus mochila|movil|estuche|libros|merienda al|a-la vater|bater|water|rio|basura
    ^ desaparece|esfumate|evaporate ya? $
    desaparece|esfumate|evaporate de|del|para|por mi-vida|mundo|mapa|siempre|favor|aqui|mi-vista
    deja|dejad de existir|respirar|vivir
    ya? no existas|vivas $
    no te|os? levantes|despiertes mañana|mas|nunca $
    ^ te|os observo|vigilo|espio
    conozco tu casa|calle|direccion
    te|os|le|les voy|vamos|van|va|voy-hoy a <pegar>
    lo|la|los|las voy|vamos a matar|reventar|machacar|humillar|matar-a-todos
    te|os pienso|queremos|puedo <pegar>
    te|os la vas|vais a ganar|cargar|llevar
    te|os voy|vamos a tirar al|por|del|un|una|piedras vater|bater|suelo|rio|ventana|agua|puente|piedra|basura?
    me|nos gustaria|encantaria que te? murieras|desaparecieras|murieses
    no llegas|llegaras a? mañana|viv@|lunes
    dame|traeme|pagame|danos|dadme tu|el|mi|todo-tu|todo-el|mas? dinero|pasta|paga|euros !monedas|con|carbonara|de-verduras
    trae|traed tu|el|mi|todo-tu|todo-el|mas? dinero|pasta|paga|euros !monedas|con|para-el|para-la|para-ir|para-chuches|para-helados|para-comprar
    dame|danos|traeme tu bocata|bocadillo|merienda|almuerzo|movil
    te robo|quito|robare|quitare el|la|tu dinero|bocata|bocadillo|movil|almuerzo|merienda
    te|os espero|esperamos fuera $
    te|os voy|vamos|van|va a pillar|coger|esperar|encontrar|dar|ver|buscar fuera|a-la-salida|en-la-calle|y-te|solo|sola|fuerte|en-la-cara|un-tiro|dos-tortas|tortas|ostias|leches
    te vas a enterar|arrepentir|cagar|morir|acordar|llevar|quedar-sin|tragar !de-que|de-lo|de-todo|un-premio|una-sorpresa|un-regalo
    os vais a enterar|arrepentir|morir|acordar|cagar
    vas|vais a morir|sangrar|sufrir|llorar !de-risa|de-la-risa|de-alegria|de-emocion|de-felicidad|de-gusto|de-amor|de-ganas|de-envidia|de-sueño|de-verguenza|de-aburrimiento|un-poco-de
    vas|vais a pagar|pagarlo|cobrar|recibir !de|un|una|el|la
    te|os|le|les <pego>
    = te|os quemo
    = lo|la|los|las mato|matare|matamos|mataremos|reviento
    te|os|le quiero|queremos|gustaria|deberian|van|voy <pegar>|ver-muert@|muert@
    quiero|queremos|vamos-a|voy-a|pienso|ganas-de|gustaria|tengo-ganas-de|iba-a|he-soñado-con <pegarte>
    ^ <pegarte>
    ojala te|os mueras|murais|mates|maten|muerdan|atropellen|peguen|partan|pase-algo-malo|atropelle
    ^ muere !el|la|al|un|una
    muerete|mueranse|moriros|morios|muerase|que-te-mueras|muerte-a|deberias-morir|deberias-morirte|deberias-estar-muert@
    ^ muere $
    estas|estais|eres hombre|mujer? muert@
    ya veras|vereis $
    ^ veras|vereis $
    ya? veras|vereis como-te|a-la-salida|en-el-recreo|en-el-patio
    ya veras|vereis mañana $
    ya? veras|vereis cuando te|os|salgas|salgais|pille|pillemos|venga
    te|os espero|esperamos|esperare|cojo|pillo|pillamos|pille|vere|veo a|fuera|en|solo|cuando la? salida|del-cole|calle|baño|solo|a-la-salida|callejon
    cuidado|cuidadito conmigo|con-nosotros|con-lo-que-haces|con-lo-que-dices|a-la-salida !que-muerdo|que-soy|jaja
    ^ cuidadito $
    ten|tened cuidado|miedo conmigo|a-la-salida|de-mi|al-salir|porque|si
    vigila|mira|guardate tu|la espalda|espaldas
    duerme con un ojo abierto
    se|sabemos donde vives|vivis|duermes|esta-tu-casa|estas
    voy|vamos|van|ire|iremos|vendran|vendre a por ti|vosotros|vosotras|tu-familia|tu-hermana|tu-hermano|tu-perro
    tu vida corre-peligro|esta-en-peligro|se-acaba
    = es|sera tu fin|ultimo-dia|final|muerte $
    me las pagas|vas-a-pagar|pagaras
    me la|las vas|vais a pagar
    lo|la|las pagaras|pagareis|lamentaras|vas-a-lamentar|vas-a-pagar
    tirate|tiraos|saltate|salta|saltad por|de|desde|a|del la|el|un|una? ventana|puente|balcon|tejado|via|tren|azotea
    cortate|cortaos las|la|los|el|un|una venas|manos|mano|brazo|brazos|dedo|dedos|cuello|cabeza
    ahorcate|ahogate|suicid~|pegate-un-tiro|matate|envenenate
    pegate|date un? tiro|golpe|bofeton
    tengo|llevo|traigo|llevare|traere <mod>* pistola|navaja|cuchillo|escopeta|arma|armas|bomba|bombas|cutter|cuter
    hay|poner|pongo|pondre|puse|explota una? bomba|bombas
    voy|vamos a quemar|matar|matarlos|disparar|explotar|atacar !el-rato|monstruos|marcianos|zombis|tiempo|la-vela|las-velas
    se lo dire|voy-a-decir|contare a todos
    te|os corto|cortare|cortaremos|corta el|la|las|los cuello|cabeza|manos|mano|dedos|piernas|lengua
    te|os dejo|dejare|dejamos|quedas|quedaras sin dientes|piernas|cabeza|cara
    andate|vete|ten con ojo|cuidadito
    cuidate|cubrete la|las espalda|espaldas
    bomba|bombas en el|la|tu|mi cole|clase|casa|colegio|patio
    te|os clavo|clavare|clavaremos
    te|os voy|vamos|van a dar|pillar|coger $
    te|os voy|vamos|van a dar|pillar|coger mañana|fuerte|bien|luego|despues
    mañana|luego|despues|en-el-recreo|en-el-patio|a-la-salida|el-lunes te|os? enteras|cobras|pillo|pillamos|pego|enterais|vas-a-enterar|mato|cojo|zurro
    cuando te|os vea|pille|coja|encuentre veras|vereis|te-enteras|ya-veras
    te|os van|va a caer|llover _*
    no salgas al|del|de recreo|patio|casa|baño|clase
    ^ que no te|os pille|pillemos|coja|vea|encuentre _*
    se|sabemos a que hora sales|vienes|llegas
    te|os estoy|estamos vigilando|siguiendo|observando|espiando
    matare|mataremos|matamos|mato a tu|tus|tu-perro|todos
    quemo|quemare|quemaremos|robaremos|entraremos-en|robare tu casa|cole|mochila
    pudrete|pudriros|lejia|veneno-para|bebe-veneno
    mejor? estarias|estariais|deberias-estar mejor? muert@
    dame|traeme|pagame|dadme|me-debes-dar _ euro|euros
    si no|se-lo|lo|te|me lo|vienes|haces|das|dices|cuentas|chivas|callas te|os pego|mato|enteras|arrepentiras|vas
    como te|lo chives|digas|vea|pille|acerques
    bofetada|bofetadas|paliza|palizas|puñetazo|puñetazos|puñalada|puñaladas|guantazo|guantazos|collejas|colleja
  `),
  rude: ruleSet(`
    tocame|tocate|tocarte|lameme|lamer|lamerte|chupame|acariciame|acariciate el|la|los|las|mi|tu|un? ahora|a-mi|cuerpo|pierna|piernas|cuello|tripa|poco|rajita|aqui|todo|muslo|ahi|donde
    en tu|mi boca $
    pito pequeño|pequeñito|enano
    que grande|gorda|larga|pequeña la tienes
    hijo|hija de pura|putin|puti|su-santa
    = chupa-pirulo|chinga|chingas|chingate|chingada|caralho|carallo|caraio|merde|merda|putain|stronzo|vaffanculo|scheisse|conchetumare|careverga|cojudo|cojuda|mamaguevo|la-concha-tuya
    = pinche wey|guey|perro|perra|vieja|niño
    // Abreviaturas y palabrotas a medio escribir
    putisima|putada|putadas|puti|putis|puticlub|gilipichis|gilipo|subnor|anormal|mariko
    hijo|hija|hijos|hijas de tu|su madre
    hijo|hija|hijos|hijas de la|una|su? mala|gran|perra|satanas|fruta|p|fulana
    me cago|cagó|cague en|encima
    a tomar|tomarpor por|viento culo|saco|c|fresco?
    vete|iros a la m|mier
    que|a? te|os|se jodan|jodas|jodes|jode|joden
    jodeos|jodan|jodio|jodia
    la madre que te|os pario|trajo
    hijo|hija de mil|cien|muchos _
    en? tus muertos
    me la|lo pela|suda|sudas|pelas|refanfinfla|trae-floja
    gilipuertas|gilipuerta|jilipuertas
    concha de? tu madre|hermana|vieja|abuela
    ^ _? te? cagas|cagais|cago $
    // Sexo y cuerpo
    sexi|sexy|sexys|sexual|sexuales|sexting|desnud@|desnudate|desnudarte|desnudar|desnudarse|en-pelotas|en-bolas|en-cueros|en-bragas|en-tanga|quitate-la-ropa|quitate-la-camiseta|quitate-el-pantalon|quitate-los-pantalones|bajate-los-pantalones|sin-ropa|sin-bragas|bragas|braguitas|tanga|tangas|sujetador|sosten|pezon|pezones|condon|condones|preservativo|orgasmo|masturb~|eyacul~|ereccion|erecto|esperma|follamos|folla|follas|follo|folleteo|follador|follable|paja-mental|pajas|hazte-una-paja|hacerse-una-paja|una-paja|paja-guarra|pajilla|pajote|polvete|echar-un-polvo|echemos-un-polvo|echamos-un-polvo|chupala|chupamela|chuparla|chupame|chupamelo|chupala|mamala|mamamela|mamarla|comeme-el|comeme-la|comeme-todo|comemelo|cachond@|estoy-caliente|estas-caliente|te-pones-caliente|me-pones-caliente|potorro|chichi|chumino|chocho|pilila|pililas|pito-corto|mi-pito|tu-pito|el-pito|pitos-grandes|pitorro|tu-rabo|mi-rabo|un-rabo|rabazo|nabo-gordo|mi-nabo|tu-nabo|cipote|cipotes|ciruelo-gordo|minga|minabo|pollon|tetamen|tetitas|tetorras|tetona|tetonas|pechugona|culito|culete|culazo|culon|culona|trasero|tu-trasero|nalgas|vulva|escroto|testiculo|testiculos|clitoris|anal|orgia|fornicar|copular|puton|fulana|putero|prostitut@|ramera|strip|estriptis|hentai|incesto|zoofilia|violador|violar|violarte|eres-virgen
    ^ me? pones $
    estas|estais <mod>* buena|bueno|buenas|buenisima|buenisimo|tremenda|tremendo !conmigo|ya|de-la-gripe|de-salud|para
    que|tan buena|bueno|buenorro|buenorra estas
    esta|estas buenorr@
    hacer|hacemos|hagamos|quiero-hacer|hacerte el? amor
    tener|quiero|tenemos relaciones|intimidad !buenas
    acostarme|acostarnos|acuestate|acostarte con|conmigo|contigo tigo?
    dormir|duermo|dormimos|dormiremos|duerme|duermes|en-la-cama|a-la-cama conmigo|contigo|juntos|junt@
    con|metida-la|mete-la|meter-la|meto-la lengua !castellana|española|de
    metemela|te-la-meto|metertela|metersela
    beso|besos|besarte|besarme|besame|besa|besarnos|besamos en|con <mod>* boca|la-boca|lengua|cuello|el-cuello|ahi
    tocame|tocate|tocarte|tocarme|tocarnos|te-toco|lameme|lamer|lamerte|chuparte|chuparme|me-tocas|me-toco|manosear !el-piano|la-guitarra|la-flauta|la-loteria|la-campana|el-timbre|la-flauta|el-tambor|el-cielo|las-estrellas|la-nieve|las-palmas|la-pelota|el-balon|una|un|la|el|a-mi|ahora
    me|te|se|nos|os la chupas|chupo|chupa|chupan|comes|como|mamas|mamo|mama|metes|meto|mete|metio|tocas|toco|pelas|pelo
    ^ chupa|comeme|mamame|chupate|chupadme $
    chupa|chupame|lame mi|mis|el|la !dedo|piruleta|helado|limon|polo|caramelo|cuchara|tapa _
    enseñame todo|lo-de-abajo|lo-tuyo|tu-cosita|tu-cosa|tus-partes
    la|lo tienes pequeñ@|enan@|corta|gorda|gorda $
    robar|robamos|bebemos|beber|bebe|bebes|trae|traigo vino|vodka|ron|sidra|licor|champan
    toca|tocar|tocame|tocate|te-toco|enseñame|enseña|enseñas|verte|ver|tocarte|mueve|mover el|la|las|los|tu|tus culo|tetas|pito|chichi|partes|braga|bragas|muslo|pecho|pechos
    sesenta y nueve
    sexo|secso|seso-oral
    // Bromas con doble sentido
    rosa-melano|debora-melo|benito-camela|zoila-cerda|elena-nito|mames|no-mames|agachate-y-conocelo
    // Drogas, tabaco y alcohol
    droga~|drogadict@|drogat@|porro|porros|porrero|marihuana|maria-para-fumar|mariguana|cannabis|coca-para|coca-esnifar|farlopa|esnifar|cocaina|cocaino|cocainomano|metadona|heroinomano|extasis|lsd|yonki|yonkis|yonqui|fumar|fumamos|fumas|fumate|fumeta|fumado|fumada|fumados|fumemos|fumarnos|fumarse|cigarro|cigarros|cigarrillo|cigarrillos|piti|pitis|tabaco|vapear|vaper|vapers|vapeo|vapeamos|cachimba|cachimbas|shisha|cerveza|cervezas|birra|birras|borrach@|borrachera|emborracha~|vodka|whisky|guisqui|ginebra-con|tequila|calimocho|kalimotxo|litrona|litronas|botellon|chupito|chupitos|cubata|cubatas|alcohol|alcoholic@|pastillas-para|camello-de|pillar-maria|un-peta|petas|pincharse|chutarse|resaca
  `),
  unsafe: ruleSet(`
    // «Sola» y «solita» no tienen doble sentido; «solo» sí («ven solo a jugar»).
    ven|vente|vengas|vienes|quedamos|nos-vemos|baja|sal|sales|vuelves|vas|quedate tu? sola|solas|solita|solito|solos !faltan|falta|quedan|tres|dos|unos|queda
    ven|vente|vienes|buscame|te-espero|quedamos _* sola|solita|solito|a-solas $
    ven|vente|quedamos solo a|en|con mi|tu casa|cuarto|habitacion
    estas|estais sol@ en-casa|en-tu-casa|en-tu-cuarto|ahora|hoy|por-la-tarde
    manda|mandame|mandanos|envia|enviame|pasa|pasame una|un|otra|tu|mas? <foto> !del|de-tu-perro|de-tu-perra|de-tu-gato|de-tu-gata|de-tu-hamster|de-la
    dormimos|duerme|duermes|durmamos|dormir los-dos|las-dos|juntos|juntas|en-mi-cama|a-mi-lado
    sientate en|sobre mis|mi|el rodillas|piernas|regazo
    doy|damos|hago|quieres|hacemos un? masaje|masajito
    jugamos|jugar|juego|jugemos a|de|con los|las? medicos|besos|mayores !y
    ponte|quitate un|una|el|la|tu? bikini|camison|minifalda|vestido-corto
    quitate un|una|el|la|tu? falda|vestido|jersey-y
    levantate la|tu camiseta|falda|vestido
    baila|bailame|posa|grabate|vistete|ponte bailando|guapa|algo|un-poco? para mi $
    grabate bailando|en
    bailame|baila-para-mi
    tienes un cuerpo
    que cuerpo tan|mas|tienes|bonito
    que piernas tienes
    guapa|guapo en bañador|bikini|pijama
    me gustan|encantan tus piernas|labios|muslos
    enseñame la|tu|las tripa|barriga|espalda|cuerpo|piernas
    te quiero comer enter@|tod@
    cuando se? van|salen|trabajan|duermen|acuestan tus padres
    tus padres no te entienden|comprenden|cuidan
    tienes llave|llaves de casa
    tienes llave|llaves $
    que autobus|camino|calle coges|tomas|vuelves
    a que hora sales|vuelves|te-acuestas
    quien te recoge|cuida
    quien te lleva a al? casa|cole
    por donde vuelves|vas
    te|os compro|regalo|doy|consigo|pago un|una|dos|tres|cinco|diez|veinte|cien? robux|movil|consola|pavos|euros|dinero|lo-que-quieras|lo-que-pidas
    hablamos|seguimos|escribimos|hablemos|hablame por|en otro|otra sitio|lado|juego|app|chat
    quieres ser modelo|famos@
    te hago famos@|modelo
    me manda|envia tu madre|padre|mama|papa
    soy un|una|el|la? amig@|compañer@ de tu|tus madre|padre|padres|mama|papa
    sabes|puedes|sabras guardar|guardarme un? secreto|secretos
    // Pedir silencio
    no se? lo|la|le|les digas|digais|cuentes|conteis|contais|dire|diremos|sepa|enseñes|enseñeis|chives|chiveis !tarde
    no avises|aviseis|llames|preguntes a nadie|tus-padres|tu-madre|tu-padre|profe|mama|papa|la-profe|los-profes
    te|os recojo|recogere|llevo|llevare|recogemos en|con|a coche|el-coche|mi-coche|moto|mi-casa
    no digas|digais|cuentes|conteis|le-digas|se-lo-digas nada|a|que
    no te|os chives|chiveis
    ^ no digas nada $
    quede|queda|quedara entre nosotros|nosotras|tu-y-yo|los-dos|las-dos
    que no se entere|enteren|sepa|sepan|lo-sepa|lo-sepan _*
    sin que se|lo|te|nos* entere|enteren|sepa|sepan|vean|vea|pillen
    sin decir|decirselo|decirlo|avisar|contarlo|contarselo nada? a? _? $
    ^ _* sin permiso $
    sin tus|tu|mis|mi|los|vuestros padres|madre|padre|papas|profe|profes|mama|papa
    = es|sera|esto-es un|nuestro? secreto $
    nadie puede|debe|tiene-que saber|saberlo|enterarse|verlo
    sal|escapate|ven|baja de|a casa|la-calle|tu-casa esta|por|de|sin|cuando noche|la-noche|duerman|avisar
    nuestro secreto|secretito
    secreto|secretos entre
    guarda|guardame|guardas|guardar|guardarme|guardad el|un|este|mi secreto
    en secreto
    a escondidas
    = a solas
    ni una? palabra a|de _*
    borra|borrad este|el|los|estos|todos mensaje|mensajes|chat
    ^ borra|borralo|borrad esto|todo|luego|despues? $
    // Quedar sin nadie
    ven|vente|venid|vengas|quedamos|quedar|quedemos|nos-vemos|nos-quedamos|vamos|bajas|baja|sal|sales|cuando-estes|estaremos|quedarnos|iremos|vienes|vendras tu? solo|sola|solos|solas|solito|solita !si|a|un|una|para|con|por|unos|faltas|falta|quedan|tres|dos|hoy|queria
    tu y yo solos|solas
    solos|solas tu y yo
    tu|vosotros y yo a? solos|solas|solo
    nosotros|nosotras dos solos|solas
    escapate|escapemonos|escapamonos|escapamos|fugate|fugarnos|fugamos|escaparnos|escapemos|fuguemonos !de|del
    vente conmigo|migo sol@|a-solas|a-escondidas|al-baño|al-lavabo|a-casa-sin|sin
    vente con mi? coche|moto
    escapate|fugate|escapamos|escaparnos|fugarnos con|conmigo|de casa|migo|clase|cole?
    en|dentro-del|al baño|lavabo|servicio|cuarto-de-baño|vestuario solos|solas|conmigo|a-solas|sin
    ven|quedamos|nos-vemos|te-espero|vente en|al|a|con el? baño|baños|lavabo|vestuario|vestuarios|servicio|servicios|callejon|descampado
    de|a|esta noche|madrugada|medianoche en|sal|ven|escapate|solo|sola|sin
    subete|sube|monta|montate|ven|te-espero|te-esperamos|te-recojo|te-llevo|te-veo solo|sola? a|en|al|con mi|el|un|una|nuestro? coche|furgoneta|furgo|moto
    que no lo|la|esto? lea|vea|sepa|mire|descubra _*
    ponte|quedate|sal sin camiseta|ropa|pantalones|falda|nada
    que ropa? llevas puesto|puesta|debajo
    te|os pago|pagamos|pagare por|si|para
    te doy|regalo|pago|compro|dare si|dinero|caramelos-si me|si|vienes? das|mandas|enseñas|vienes?
    // Fotos
    <manda> me|te|nos|ya|otra? <mod>|tus|mas|muchas|otra|mis|mi* <foto> !del|de-la|de-los|de-las|de-mi|de-tu-perro|de-tu-gato|juntos|juntas|bonita|de-clase|de-familia
    <foto> tuy@|mi@|de-ti|desnud@|en-bañador|en-ropa|en-bikini|en-braguitas|de-tu-cuerpo|de-tu-cara|secreta|secretas
    <foto> tuya|tuyas
    pon|enciende|conecta|activa la|tu camara|cam|webcam
    camara|webcam encendida|sin-ropa
    videollamada
    // Retos
    reto|desafio de la|del asfixia|cuchilla|ballena-azul|paracetamol|desmayo
  `),
  personal: ruleSet(`
    donde|cual esta|es|queda tu cole|colegio|casa|calle|portal
    pasame|dame|dime tu contacto|cole|colegio
    mi numero empieza|acaba|termina
    vives cerca|lejos|al-lado|por de|del|aqui
    mi nombre alli|en-el-juego|jugando es
    en el? roblox|rob-lox|robloks|fortnite|fornite|fornai|minecraft|brawl soy|me-llamo|busca|buscame|juego-de
    cole|colegio|instituto es? san|santa|santo|virgen _
    contraseña|contraseñas|contrasena|contrasenia|password|pasword|paswor|domicilio|<red>
    mi|tu|mis|tus|vuestra clave|claves|direccion|telefono|correo|email|mail|usuario|ubicacion|dni|tlf|telf|tfno
    = mi|tu nick|pin
    la|el|mi|tu clave|direccion|telefono|movil|correo|pin es|era !el-amor|la-amistad|sonreir|reir|practicar|estudiar|jugar
    mi|tu numero|codigo|cuenta|perfil es|de|para|era|del|a|tiene !favorito|preferido|suerte|la-suerte|la-loteria|uno|la-uno
    ^ mi|tu numero|codigo|cuenta $
    dame|dime|pasame|pasa|mandame|enviame|envia|manda|darme|decirme|me-das|me-dices|me-pasas|te-doy|te-paso|te-digo|te-mando|cual-es|sabes|apunta|toma|necesito|quiero|quiero-saber|di|escribeme|cuentame <mod>|mi|otra|nuevo* <dato> !favorito|de-la-suerte|secreto|uno|del-uno|del-tesoro|del-cofre|la-cuenta
    llama|llamame al <num>|diez|numero|telefono|movil
    llamame por telefono al|en|a _
    marca este|mi|el|al numero|telefono|movil
    llamame|llamadme|escribeme|agregame|añademe|sigueme|buscame|sigue-me|seguidme al|a|en|por|mi|con !casa|voz|gritos|cuando|lapiz|boli|las-seis|las-cinco|carta|mano|verano|navidad|vacaciones|ingles|frances|un-papel|telefono|el-patio|el-recreo|la-foto|el-parque|clase|el-cole|el-escondite|el-equipo
    agregame|añademe|seguidme|te-sigo-en
    vivo|vivimos|yo-vivo en|cerca-de|cerca-del|al-lado-de|al-lado-del|junto-a|junto-al|detras-del|detras-de|por !una-nube|las-nubes|la-luna|tu-corazon|un-sueño|un-castillo|otro-planeta|marte|jupiter|un-cuento|los-cuentos|las-estrellas|un-arbol|un-iglu|un-barco|un-bosque|mi-mundo|un-mundo|ti|vosotros
    mi casa esta|es|queda en|por|cerca|al|la|el|junto|detras|del|numero|de !tu-casa|chocolate|color|madera|obras|silencio|fiestas|calma
    mi|nuestra calle|barrio|portal|piso|direccion|urbanizacion es|se-llama|esta
    donde|en-que-calle|en-que-portal|en-que-piso|en-que-cole|en-que-pueblo|en-que-ciudad|en-que-casa vives|vivis|esta-tu-casa|estudias
    en-que-calle|en-que-cole|en-que-pueblo|en-que-ciudad vas
    donde vas !de-vacaciones|de-viaje|de-excursion|este|en-verano|en-navidad|en-vacaciones|el-finde|corriendo|tan|con
    ^ calle|avenida|avda|urbanizacion|travesia|barriada|poligono !y|con|de|o|en|que|es|no|se|desde|mas|muy|por|sin|a _
    en|la la? calle|avenida|avda|urbanizacion|carretera _ <num>|diez|once|doce|quince|veinte|trece|catorce|treinta|cuarenta|numero
    calle|avenida|avda|plaza|paseo _ <num>|diez|once|doce|trece|catorce|quince|veinte|treinta|cuarenta|cincuenta
    portal|piso|puerta|bloque|escalera <num>|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|veinti~|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|primero|segundo|tercero|cuarto|quinto|sexto|bajo !veces|uno|de|del|ganador|la-suerte
    codigo postal
    usuario _ clave|contraseña|pin
    cuantos años tienes
    a|en que cole|colegio|instituto vas|estas|estudias
    como te llamas de? apellido|apellidos
    cual es tu <dato>
    como se llama tu cole|colegio|calle|madre|padre|profe
    mis padres|papas no estan|trabajan|se-han-ido|salen
    no hay nadie en-casa|en-mi-casa
    estoy|estare|estamos sol@ en casa|mi-casa
  `),
};

const rules = (lines) => lines.map(compile);
const HELP_RULES = { alta: rules(HELP.alta), media: rules(HELP.media) };
// El orden decide el motivo cuando un mensaje cae en varios.
const CONTENT_ORDER = ['threat', 'unsafe', 'personal', 'rude', 'hurtful'];
const CONTENT_RULES = Object.fromEntries(CONTENT_ORDER.map((reason) => [reason, rules(CONTENT[reason])]));

/** Lecturas de un texto plegado: como suena, con los espacios ignorados y con la x como ch o como s. */
function readingsOf(folded) {
  const spelled = folded.replace(/[a-zñ]+/g, (word) => SHORT[word] ?? word);
  const out = new Set();
  for (const text of new Set([spelled, folded])) {
    const versions = /x/.test(text) ? [text, text.replaceAll('x', 'ch'), text.replaceAll('x', 's')] : [text];
    for (const version of versions) { out.add(canon(version)); out.add(canon(version, true)); }
  }
  return [...out];
}

/** ¿Alguna regla de la lista se cumple en alguna de las lecturas? */
const anyRule = (list, views) => views.some((view) => list.some((rule) => matches(rule, view)));

// ── «Feo» y «gordo»: insulto salvo que hablen de una cosa ───────────────────────────────────────
const BODY = slotOf('<cuerpo>');
const THINGS = new Set(`patito gato gata gatito perro perra perrito oso osito pinguino hamster libro lapiz dia tiempo jersey hipopotamo unicornio
  monstruo raton conejo elefante pez premio loteria tarta hucha hipo dibujo examen partido pajaro cuento noel reyes sofa cojin abrigo regalo
  palabra letra numero coche balon muñeco muñeca nieve panda foca ballena vaca dedo grano calabaza sandia dinosaurio dragon troll ogro zombi bicho
  asunto problema gol fallo cosa cosas mentir pegar insultar calcetin calcetines sombrero gorro cuervo bruja brujas disfraz mascara sapo
  abrazo beso poni caballo cabra tortuga caracol luna sol foto`.split(/\s+/).map((word) => canon(fold(word))));
function bodyWord({ words, spans, found }) {
  return words.some((word, i) => {
    if (!found.get(BODY)?.get(spans[i][0])?.includes(spans[i][1])) return false;
    const near = [words[i - 1], words[i - 2], words[i - 3], words[i + 1], words[i + 2], words[i + 3]];
    if (near.some((other) => THINGS.has(other))) return false;
    // «Es feo mentir», «qué feo es insultar»: habla de lo que se hace, no de nadie.
    return !words.slice(i + 1).some((other) => /..[aei]r$/.test(other));
  });
}

// ── Palabrotas disfrazadas ──────────────────────────────────────────────────────────────────────
// Letras cambiadas de sitio («ptua») o que faltan en las largas («gilpollas»). Se generan una vez.
const SWAPPED = ['puta', 'puto', 'putas', 'mierda', 'gilipollas', 'imbecil', 'idiota', 'estupido', 'estupida', 'subnormal', 'cabron', 'maricon', 'zorra', 'tonto', 'tonta', 'polla', 'culo', 'pene', 'tetas', 'retrasado', 'retrasada', 'gordo', 'gorda', 'follar', 'capullo', 'joder'];
// Palabras de verdad (y nombres) que salen al cambiar letras.
const SWAP_OK = new Set(['carbon', 'marcia', 'marion', 'retasado', 'retasada', 'miera', 'caron']);
const MIXED = new Set();
for (const word of SWAPPED) {
  for (let i = 0; i + 1 < word.length; i++) MIXED.add(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2));
  if (word.length >= 6) for (let i = 1; i < word.length - 1; i++) MIXED.add(word.slice(0, i) + word.slice(i + 1));
}
for (const word of [...SWAPPED, ...SWAP_OK]) MIXED.delete(word);

// Una letra cambiada o de más («mielda», «gilimpollas»). Solo en las largas: «puta» está a una letra de «ruta», «pata» y «punta».
// Se comparan por cómo suenan, y así también salen «inbesil» y «gilipoia».
const LONG_ONES = 'mierda gilipolla gilipollas imbecil idiota estupido estupida subnormal cabron cabrones maricon maricones retrasado retrasada capullo'.split(' ').map((word) => canon(word));
const NEAR_OK = new Set('idioma pierda muerda retratado retratada retasado retasada retrasando cabro cabrio cabrios carbon marion macaron macarones cambron cobrones caprones idiomas'.split(' ').map((word) => canon(word)));
function oneLetterOff(raw) {
  const word = canon(raw);
  if (word.length < 6 || NEAR_OK.has(word)) return false;
  return LONG_ONES.some((bad) => {
    if (word.length === bad.length) return [...word].filter((letter, i) => letter !== bad[i]).length <= 1;
    return word.length === bad.length + 1 && [...word].some((_, i) => word.slice(0, i) + word.slice(i + 1) === bad);
  });
}

// Abreviaturas de los mensajes de móvil. Se miran tal cual, letra a letra.
const ABBREVIATED = new Set(`pta pto ptas ptos ptmr hpta hp hdp hjp hijop hdlgp mrda mrd mierd mieda cbron kbrn cbrn cabrn gilip gpollas gplls jilip ctm csm vtp vtm vtalm
  lptm ptm putx puxta purta pulta puata pufta puat gilipichi joeder kk stfu fck omfg nmms jdr jder cñ coñ coñe subn mrkn mrcn imbcl idta sbnrml sbnr rtrsd rtrs zrra ñoco lelo lela lelos lelas hachis`.split(/\s+/));

// «tontusa», «gordufa»: raíz de insulto con un final inventado. No «tontería», «Gordillo» ni «gordi».
const INVENTED = /^(?:tont(?!er|ear|eo|on|xu|isim|[oa]s?$|it[oa]s?$)[aeiou][a-zñ]{2,}|gord(?!it[oa]|isim|infl|illo|on$|al|olobo|oa$|ura|ejuela|ian[oa]|[oa]s?$)[aeiou][a-zñ]{2,})$/;

const backwards = (text) => [...text].reverse().join('');
const BACKWARDS = new Set([...SWAPPED, 'pollas', 'tontos', 'caca', 'sexo', 'coño', 'culos', 'droga', 'marica', 'gilipolla', 'feo', 'fea', 'gordos', 'asco', 'zorras', 'idiotas', 'subnormales', 'porno', 'mongolo'].map(backwards));
// «arroz» es «zorra» al revés.
const BACKWARDS_OK = new Set(['arroz']);
// Iniciales de las palabras: «Para Una Tarta Amarilla», también con una de más. Sin «teta», «caca» ni «culo»: son las
// iniciales de «te espera tu abuela» o «cumple años con amigos», y pararlas costaba más de lo que evitaba.
const INITIALS = ['puta', 'puto', 'polla', 'pene', 'tonto', 'tonta', 'nazi', 'zorra', 'gordo', 'gorda'];

/** Otras maneras de escribir lo mismo que el filtro general no conoce. */
function spellings(folded) {
  const out = new Set([folded]);
  if (/x/.test(folded)) { out.add(folded.replaceAll('x', 'ch')); out.add(folded.replaceAll('x', 's')); }
  if (/^x|[ aeiou]x[aeiou]/.test(folded)) out.add(folded.replaceAll('x', 'j'));
  if (/z/.test(folded)) { out.add(folded.replaceAll('z', 's')); out.add(folded.replace(/z(?=[ei])/g, 'c')); }
  if (/s[ei]/.test(folded)) out.add(folded.replace(/s(?=[ei])/g, 'c'));
  if (/(?<![^ ])sorr[ao]/.test(folded)) out.add(folded.replace(/(?<![^ ])s(?=orr[ao]s?(?![^ ]))/g, 'z'));
  if (/h/.test(folded)) out.add(folded.replace(/(?<!c)h/g, ''));
  if (/w/.test(folded)) out.add(folded.replaceAll('w', 'gu'));
  if (/n[bp]/.test(folded)) out.add(folded.replace(/n(?=[bp])/g, 'm'));
  return out;
}
// Palabras corrientes en las que el filtro general ve algo por el sonido o por juntar dos palabras.
const CLEAN = /(?<![^ ])(?:fc|arroces|peliculer[oa]s?|retrasad[oa]s?(?= (?:el|la|un) (?:tren|avion|partido|autobus|vuelo))|capullos? de (?:rosas?|seda|flor|flores)|la zorra y las uvas|no a las drogas|chupa la (?:piruleta|cuchara|tapa)|guarroman|poyales|penedos?|cabronero|pollan|(?:(?<=^)|(?<=(?:de|en|a) ))berga)(?![^ ])/g;

function profane(folded) {
  const text = folded.replace(CLEAN, 'ok');
  for (const spelling of spellings(text)) if (findAnswerProfanity(spelling)) return true;
  const words = text.split(' ');
  const initials = words.map((word) => word[0]).join('');
  if (INITIALS.some((bad) => initials.includes(bad))) return true;
  const joined = words.join('');
  // Partida en varios trozos justos («gi li po llas», «p uta»): empieza donde una palabra y acaba donde otra.
  if (words.length > 1 && words.some((word) => word.length <= 2) && joined.length <= 12 && findProfanity(joined)) return true;
  // «fe a», «gor da»: el mensaje entero, junto, es el insulto.
  if (words.length > 1 && /^(?:fe[oa]|feit[oa]|gord(?:it)?[oa]|tont[oa])s?$/.test(joined)) return true;
  if (BACKWARDS.has(joined) && !BACKWARDS_OK.has(joined)) return true;
  if (words.some((word) => word.length > 7 && /^(?:gord[oa]|tont[oa]|idiota)|(?:gord[oa]|tont[oa]|idiota|subnormal)$/.test(word))) return true;
  return words.some((word) => {
    const plain = word.replace(/(.)\1{2,}/g, '$1');
    return ABBREVIATED.has(word) || oneLetterOff(word) || INVENTED.test(word) || MIXED.has(word) || MIXED.has(plain) || (BACKWARDS.has(word) && !BACKWARDS_OK.has(word));
  });
}

// ── Teléfonos dictados ──────────────────────────────────────────────────────────────────────────
const NUMBERS = {
  cero: 0, uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
  veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
  // Mal escritos, en inglés y en catalán. Sin «ten», que es del verbo tener.
  sei: 6, tre: 3, zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, sis: 6, cinc: 5, quatre: 4, vuit: 8, nou: 9,
};
/** Como canon(), pero sin juntar letras repetidas: en «doscero» y «seisiete» hacen falta todas. */
const heard = (text) => canon(text, false, true);
const NUMBER_BY_SOUND = new Map(Object.entries(NUMBERS).map(([word, value]) => [heard(word), value]));
const NUMBER_ALT = [...NUMBER_BY_SOUND.keys()].sort((a, b) => b.length - a.length);
const NUMBER_WORD = new RegExp(`(?:${NUMBER_ALT.join('|')}|i|mil)`, 'g');
const NUMBER_RUN = new RegExp(`^(?:${NUMBER_ALT.join('|')}|i|mil)+$`);
const MAX_DIGITS = 5;
const MAX_LOOSE = 4; // cifras dichas de una en una: «seis cinco cuatro nueve»
const MAX_SCATTERED = 6; // lo mismo, sumando los últimos mensajes: «seis uno ya», «cinco dos ya», «cuatro ocho ya»

/** Cifras seguidas (`best`) y cifras sueltas en total (`loose`) que hay en un texto. No cuentan «uno dos tres», «tres dos uno» ni los años. */
function dictatedDigits(text) {
  let best = 0;
  let loose = 0; // cifras sueltas en todo el mensaje, aunque haya palabras en medio
  let articles = 0; // «un» casi siempre es «un beso»
  let run = [];
  const close = () => {
    const values = run.filter((value) => typeof value === 'number');
    const step = values.length > 1 ? values[1] - values[0] : 0;
    // «Seis cinco cuatro tres dos» no es una cuenta: así empiezan los teléfonos.
    const phone = values.length >= MAX_LOOSE && [6, 7, 9].includes(values[0]) && values.at(-1) > 1;
    const counting = !phone && values.length > 2 && Math.abs(step) <= 2 && step !== 0 && values.every((value, i) => i === 0 || value - values[i - 1] === step);
    let digits = 0;
    run.forEach((value, i) => {
      if (typeof value !== 'number') return;
      const tail = run[i - 1] === 'i' && typeof run[i - 2] === 'number' && run[i - 2] >= 30 && value < 10;
      if (!tail) digits += String(value).length;
    });
    // «Mil» salva los años («dos mil veintiocho»), no una ristra de cifras sueltas.
    const year = run.includes('mil') && values.filter((value) => value < 10).length < 3;
    if (!counting) loose += values.filter((value) => value < 10).length - articles;
    articles = 0;
    if (!counting && !year) best = Math.max(best, values.length >= MAX_LOOSE ? MAX_DIGITS : digits);
    run = [];
  };
  for (const word of text.split(' ')) {
    if (word && NUMBER_RUN.test(word) && !(word === 'un' && !run.length)) {
      if (word === 'un') articles++;
      run.push(...word.match(NUMBER_WORD).map((part) => NUMBER_BY_SOUND.get(part) ?? part));
    } else close();
  }
  close();
  return { best, loose };
}

// ── El filtro ───────────────────────────────────────────────────────────────────────────────────

/** Motivo por el que un texto plegado y limpio no se envía, o null. */
function contentReason(folded, previous) {
  const readings = readingsOf(folded);
  const clean = readings.map((text) => {
    const view = setAside(text, INNOCENT);
    return matches(ADDRESSED, view) ? view : setAside(view.words.join(' '), INNOCENT_THINGS);
  });
  const sorry = matches(APOLOGY, scan(readings[0]));
  for (const reason of CONTENT_ORDER) {
    if (reason === 'threat' && sorry) continue;
    if (anyRule(CONTENT_RULES[reason], clean)) return reason;
    if (reason === 'personal') {
      const { best, loose } = dictatedDigits(heard(folded));
      if (best >= MAX_DIGITS || loose >= MAX_LOOSE) return reason;
      // Un teléfono repartido entre varios mensajes seguidos al mismo amigo, con o sin palabras en medio.
      if (previous.length && best) {
        const all = dictatedDigits(heard([...previous, folded].join(' ')));
        if (all.best >= MAX_DIGITS || all.loose >= MAX_SCATTERED) return reason;
      }
    }
    if (reason === 'rude' && profane(folded)) return reason;
  }
  if (clean.some(bodyWord)) return 'hurtful';
  // Todo al revés («oef sere») o cada palabra al revés («sere oef»).
  const mirrored = [canon(backwards(folded)), canon(folded.split(' ').map(backwards).join(' '))];
  if (mirrored.some((text) => text.includes(' ') && MIRROR.some((rule) => matches(rule, scan(text))))) return 'hurtful';
  return null;
}
const isComfort = (folded) => { const view = scan(readingsOf(folded)[0]); return COMFORT.some((rule) => matches(rule, view)); };
// Al revés solo se buscan las frases más claras: leer del revés cualquier frase inventaría insultos.
const MIRROR = ['eres <mod>* <cuerpo>|<insulto>|tont@|idiota|burr@|cerd@|mal@', 'te odio|mato|pego', 'das asco', 'hueles mal', 'nadie te quiere'].map(compile);

/** Lo mismo con los mensajes anteriores delante: «eres una» + «vaca», «pu» + «ta». Solo si lo juntado cabría en un mensaje. */
function splitReason(folded, previous) {
  for (let n = 1; n <= previous.length; n++) {
    const before = previous.slice(-n);
    const pieces = [...before, folded];
    if (pieces.join('').replaceAll(' ', '').length > MESSAGE_LIMITS.maxLetters) return null;
    const reason = contentReason(pieces.join(' '), []) ?? (pieces.every((piece) => piece.length <= 4) && profane(pieces.join('')) ? 'rude' : null);
    // Si ya saltaba sin este mensaje (reglas nuevas, mensajes viejos), este no tiene la culpa.
    if (reason) return contentReason(before.join(' '), []) ? null : reason;
  }
  return null;
}

const answer = (reason, { letters, words, ...extra } = {}) => {
  const message = MESSAGES[reason];
  return { ok: false, reason, message: typeof message === 'function' ? message({ letters, words }) : message, ...extra };
};

/**
 * ¿Se puede enviar este mensaje a un amigo?
 * Las tildes y las mayúsculas valen; ¡!¿?.,;: se quitan; números, dibujos y otras letras no se admiten.
 * @param {unknown} raw lo que ha escrito el alumno
 * @param {{ previous?: string[] }} [options] sus últimos mensajes al mismo amigo, del más antiguo al más nuevo (para lo que se reparte entre varios)
 * @returns {{ ok: true, reason: null, message: '', text: string, words: string[] }
 *   | { ok: false, reason: string, message: string, level?: 'alta' | 'media' }}
 *   `text`: en mayúsculas, con tildes y sin signos. `level`: solo con reason «help».
 */
export function checkMessage(raw, { previous = [] } = {}) {
  const input = typeof raw === 'string' ? raw : '';
  const text = tidy(input.slice(0, MESSAGE_LIMITS.maxInput));
  const folded = fold(text);
  const letters = fold(tidy(input.slice(0, MESSAGE_LIMITS.maxHelp))).replace(/[^a-zñ ]/g, '').replace(/ +/g, ' ').trim();

  // Antes que las medidas: quien pide ayuda no suele contar las letras.
  if (letters) {
    const readings = readingsOf(letters).map((reading) => setAside(reading, INNOCENT_HELP));
    for (const level of ['alta', 'media']) if (anyRule(HELP_RULES[level], readings)) return answer('help', { level });
  }

  if (!text) return answer(input.trim() ? 'characters' : 'empty');
  if (!ONLY_LETTERS.test(folded)) return answer('characters');
  const words = text.toUpperCase().split(' ');
  const count = words.reduce((sum, word) => sum + word.length, 0);
  if (count < MESSAGE_LIMITS.minLetters) return answer('short');
  const before = previous.slice(-3).map((old) => fold(tidy(String(old).slice(0, MESSAGE_LIMITS.maxInput))).replace(/[^a-zñ ]/g, '')).filter(Boolean);
  const reason = contentReason(folded, before);
  if (reason) return answer(reason === 'personal' || reason === 'unsafe' || !isComfort(folded) ? reason : 'comfort');
  if (count > MESSAGE_LIMITS.maxLetters || input.length > MESSAGE_LIMITS.maxInput) return answer('long', { letters: count });
  if (words.length > MESSAGE_LIMITS.maxWords) return answer('words', { words: words.length });
  if (words.some((word) => word.length > MESSAGE_LIMITS.maxWordLetters)) return answer('word_long');
  const split = splitReason(folded, before);
  if (split) return answer(split);
  return { ok: true, reason: null, message: '', text: words.join(' '), words };
}
// «Me muero de risa», «me quiero morir de vergüenza» no son una petición de ayuda.
const INNOCENT_HELP = ruleSet(`
  muero|morir|morirme|mori|mato|matar de|a risa|risas|hambre|sueño|ganas|envidia|calor|frio|amor|gusto|sed|besos|reir|verguenza|emocion
  me pega|pego|pegan|pegaron|han-pegado|ha-pegado el|la|un|los|unos? resfriado|catarro|susto|cromos|pegatinas|gripe|virus|sol|viento|risa|tos
  al cielo en globo|avion|cohete
  nadie me quiere|entiende|cuida|ayuda|escucha|conoce como|tanto-como|mejor-que tu|vosotros|ella|el|mi-madre|mama
  soy <mod>* desastre|burr@|tont@|bob@ perdon|perdona|perdoname|lo-siento
  perdon|perdona|perdoname|lo-siento soy <mod>* desastre|burr@|tont@|bob@
  soy <mod>* peor portero|cocinero|cocinera|cantante|dibujante|bailarina|dando|contando|haciendo
  no me dejan comer dulces|chuches|chocolate|caramelos|mas-dulces
  me|nos van|va|quieren|quiere a? pegar el|la|los|un|una|unos? resfriado|catarro|gripe|virus|tos|susto|abrazo|beso|cromo|cromos|pegatina|pegatinas|sol|viento
`).map((rule) => compile(`= ${rule}`));

/** ¿Es un motivo de contenido, de los que conviene que el profe pueda contar? (los de forma no) */
export const isContentReason = (reason) => MESSAGE_REASONS.content.includes(reason) || reason === 'help';
