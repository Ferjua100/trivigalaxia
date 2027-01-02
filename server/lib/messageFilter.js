// Filtro de los mensajes que un alumno escribe a un amigo (crucigrama con mensaje secreto).
// Es texto libre entre menores: ante la duda, no se envía. NO entiende lo que lee: con 100 mensajes malos que no había visto paró 46.
// Es un freno, no un vigilante: por eso solo se usa entre compañeros de clase, si el profe lo enciende y con el profe leyendo
// (docs/CRUCIGRAMAS.md §12). Se comprueba en el servidor, al montar y al enviar, y nunca se dice qué palabra ha saltado.
//
// Se apoya en lib/profanity.js (palabrotas) y añade lo que solo tiene sentido en una frase:
//   1. Petición de ayuda de quien escribe («me pegan en casa»): va antes que nada, hasta antes de las medidas. Primero las reglas de aquí
//      (HELP); si ninguna salta, las ideas y los pesos de helpIdeas.js.
//   2. Medidas y letras: solo letras del español y espacios.
//   3. Palabrotas con más trucos: x por ch, z por s, al revés, letras cambiadas de sitio, abreviaturas.
//   4. Frases que hacen daño con palabras normales. Se escriben como REGLAS («<ser> <mod>* <malo>»), no como lista.
//   5. Datos personales, teléfonos dictados con palabras y citas a solas.
//
// Las reglas no miran el texto tal cual, sino cómo SUENA (canon): «hueles», «ueles» y «gueles» son lo mismo.
// Entre letra y letra admiten un espacio, así «er es fe o» también salta, pero tienen que empezar y acabar
// donde empieza y acaba una palabra: «eres feliz» no contiene «eres fe…».
import { ideasReader } from './helpIdeas.js';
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
 * Lo que lee quien parece que pide ayuda. Lo lee quien lo está pasando mal, quien cuenta lo de otro y quien bromeaba: ni regaña ni asusta,
 * y vale para los tres. Frases cortas: hay quien está aprendiendo a leer. Lo que no puede esperar va lo primero.
 * Que lo vea su profe no basta: puede ser de noche o en vacaciones, y nadie debe quedarse esperando.
 * @param {boolean} toTeacher si algún profe suyo lo va a ver (si no, no se le promete)
 * @param {'alta'|'media'} [level] con 'alta' se dice a quién llamar si hay peligro
 */
export function helpMessage(toTeacher, level = 'media') {
  return `Gracias por contarlo. ${level === 'alta' ? '¿Hay peligro ahora? Llama al 112. ' : ''}No has hecho nada malo. Tu mensaje no se ha enviado. \
${toTeacher ? 'Tu profe lo leerá, pero puede tardar. No esperes: cuéntaselo' : 'Cuéntaselo'} hoy a una persona mayor que te cuide bien, en casa, en el cole o donde sea. \
Si no te ayuda, díselo a otra. Si no pasa nada, escribe otro mensaje.`;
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
    .replace(/w/g, 'gu').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/h/g, '').replace(/x(?=[kpt])/g, 's')
    .replace(/y/g, 'i')
    .replace(/n(?=[bp])/g, 'm');
  return keepRepeated ? out : out.replace(/r{2,}/g, 'R').replace(/([^ R])\1+/g, '$1').replaceAll('R', 'rr');
}

// ── Reglas ──────────────────────────────────────────────────────────────────────────────────────
// Una regla es una frase con huecos, palabra por palabra:
//   a|b      una u otra            <ser>    un grupo de GROUPS          tont@    tonto, tonta, tontos, tontas
//   x?       puede estar o no      x*       las veces que haga falta    droga~   esa palabra con cualquier final
//   _        una palabra cualquiera         !a|b     lo que sigue NO es eso      ^ $  principio y final del mensaje
//   _4       de ninguna a cuatro palabras cualesquiera
//   =        (al empezar) las palabras van separadas de verdad: para reglas que empiezan por «es», «son»…
//   con-guion  varias palabras dentro de una alternativa («de-pena»)

/** Lo que «le hacen» con un verbo en -ar, en todos los tiempos que usa un niño: «pega», «pegó», «ha pegado», «me están pegando»… */
const theyDo = (...stems) => stems.flatMap((stem) => [
  ...['a', 'an', 'o', 'aron', 'aba', 'aban'].map((end) => stem + end),
  ...['ha', 'han', 'habia', 'habian'].map((have) => `${have}-${stem}ado`),
  ...['esta', 'estan', 'estaba', 'estaban', 'sigue', 'siguen'].map((be) => `${be}-${stem}ando`),
  ...['para', 'paran', 'deja', 'dejan'].map((stop) => `${stop}-de-${stem}ar`),
]).join('|');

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

  // Para las peticiones de ayuda (HELP). En casa, los que cuidan; <otro>, de quien se puede contar algo; <agresor>, quien puede hacer daño.
  su: 'mi|mis|su|sus|el|la|un|una|los|las|unos|unas|otro|otra|otros|otras',
  padres: 'padre|madre|papa|mama|papi|mami|padres|papas|padrastro|madrastra',
  casa: '<padres>|abuelo|abuela|abuelos|abuelito|abuelita|yayo|yaya|tio|tia|tito|tita|hermano|hermana|hermanit@|primo|prima|hermano-mayor|hermana-mayor|hermano-pequeño|hermana-pequeña|primo-mayor',
  pegan: theyDo('peg'),
  agreden: `${theyDo('golpe', 'insult', 'amenaz', 'acos', 'maltrat', 'empuj', 'humill', 'tortur', 'chantaje', 'zurr', 'viol')}|escupe|escupen|persigue|persiguen|muerde|muerden|encierra|encierran|hace-daño|hacen-daño|hizo-daño|hicieron-daño|ha-hecho-daño|han-hecho-daño|esta-haciendo-daño|estan-haciendo-daño`,
  // Daños que no se llaman «pegar», y dónde.
  lastima: 'tira|tiro|tiran|tiraron|ha-tirado|han-tirado|agarra|agarro|agarran|aprieta|apreto|aprietan|clava|clavo|clavan|da|dio|dan|dieron|ha-dado|han-dado|coge|cogio|cogen|cogieron|arrastra|arrastro|arrastran|retuerce|retorcio|retuercen|levanta|empuja|empujo|empujan|lanza|lanzo|lanzan|aplasta|aplasto|pisa|pisan',
  enElCuerpo: 'del-pelo|de-los-pelos|de-las-orejas|de-la-oreja|del-cuello|por-el-cuello|contra-la-pared|contra-la-puerta|contra-el-suelo|contra-el-armario|contra-la-mesa|al-suelo|por-las-escaleras|las-uñas|el-brazo-muy|el-brazo-fuerte|los-brazos|en-la-cara|en-la-barriga|en-la-cabeza|en-la-espalda',
  pegarme: 'pegarme|pegarnos|insultarme|amenazarme|empujarme|hacerme-daño|hacernos-daño|maltratarme|matarme|darme-una-paliza|darme|tocarme',
  otro: '<casa>|amig@|amiguit@|mejor-amig@|compañer@|compi|niñ@|chic@|vecin@|novi@|bebe|hij@|marido|mujer',
  agresor: '<casa>|marido|mujer|niñ@|chic@|compañer@|mayor|mayores|abuson|abusona|abusones|maton|matones|señor|señora|hombre|hombres|vecin@|novi@|profe|profesor|profesora|monitor|monitora|entrenador|entrenadora|cuidador|cuidadora|de-quinto|de-sexto|de-cuarto|de-mi-clase|de-clase',
  desconocido: 'un-señor|un-hombre|una-señora|una-mujer|un-desconocido|una-desconocida|un-adulto|un-mayor|un-chico-mayor|un-chico|alguien|una-persona|uno|gente|un-tio|un-tipo',
  golpes: 'golpes|un-golpe|patadas|una-patada|puñetazos|un-puñetazo|bofetadas|una-bofetada|bofeton|bofetones|un-bofeton|tortas|una-torta|tortazos|un-tortazo|guantazos|un-guantazo|collejas|una-colleja|cachetes|un-cachete|cachetadas|una-cachetada|palizas|una-paliza|empujones|un-empujon|azotes|un-azote|pellizcos|mordiscos|capones|zapatillazos|rodillazos|codazos|manotazos|correazos|puntapies',
  // Acabar con uno mismo, en infinitivo.
  morirme: 'morir|morirme|morirse|matarme|suicidarme|ahorcarme|desaparecer|hacerme-daño|hacerme-mucho-daño|cortarme|autolesionarme|dejar-de-vivir|dejar-de-existir|no-existir|no-vivir|no-despertar|no-despertarme|estar-muert@|quitarme-la-vida',
  // «No se despierta temprano», «hasta las diez»: dormir como todos.
  rato: 'en-el|en-los|temprano|pronto|hasta|para-ir|para-el|para-nada-temprano|con-el|con-la|con-musica|con-ruido|con-los|a-las|a-la|a-tiempo|al|por-la|por-las|antes|ni-con-el|ni-con-la-alarma|ni-con-musica|ni-con-ruido|nunca-a|nunca-antes|nunca-temprano|nunca-pronto|los-domingos|los-sabados|los-lunes|los-fines|los-dias|el-domingo|el-sabado|tarde|tan|muy|facil|facilmente|de-la-siesta|del-sofa|el-fin|en-invierno|en-verano|solo|sola',
  cosa: 'zapato|zapatos|bota|botas|zapatillas|gafas|mochila|casco|correa|diente|muela|carta|cartas|jugada|torre|reina|alfil|caballo|peon|dama|ficha|hechizo|hechizos|espada|poder|ataque|silla|collar|goma|diadema|pulsera|reloj|pantalon|jersey|zapatos-nuevos|botas-nuevas|luz|sol|tripa|barriga|espalda|garganta|muñequera|aparato',
  pieza: 'rey|reina|dama|damas|torre|torres|alfil|alfiles|caballo|caballos|peon|peones|ficha|fichas',
  juego: 'ajedrez|parchis|uno|cartas|futbol|baloncesto|basket|oca|damas|domino|trivial|tenis|padel|play|consola|juego|partido|partida|fifa|fortnite|minecraft|roblox|mario|mario-kart|ping-pong|futbolin|escondite|crucigrama|torneo|final|brawl|monopoly|cluedo|ultima-carta|chapas|canicas|balonmano|voleibol|rugby|hockey|tres-en-raya|cuatro-en-raya|quiz|duelo|carrera|liga|examen',
  // Lo que mandan hacer en casa a cualquiera.
  tareas: 'acabar|acabarlo|terminarlo|repetirlo|hacerlo-otra-vez|copiar|corregir|apuntar|colorear|pintar|lavar|secar|tender|cuidar|bajar|subir|guardar|poner|quitar|llevar|usar|ver-las-noticias|hablar-en-ingles|pedir|dar-las-gracias|decir-gracias|decir-hola|tomar-la-medicina|tomar-el-jarabe|probar|comprar|acompañar|cambiarme|vestirme|cenar-pescado|hacer-la-cena|hacer-los|hacer-la|hacer-mates|hacer-lengua|hacer-la-ficha|mirar|pensar|buscar|contestar|entregar|sentarme-bien|comer|comerme|comermelo|cenar|desayunar|merendar|beber-agua|beber-leche|estudiar|leer|recoger|ir|venir|ducharme|bañarme|limpiar|ordenar|lavarme|dormir|dormir-la-siesta|acostarme|levantarme|madrugar|jugar|bailar|cantar|correr|andar|nadar|escribir|repasar|practicar|aprender|hacer-los-deberes|hacer-deberes|hacer-la-tarea|hacer-la-cama|hacer-deporte|hacer-ejercicio|hacer-sumas|ponerme|poner-la-mesa|quitar-la-mesa|peinarme|cortarme-el-pelo|cortarme-las-uñas|apagar|saludar|compartir|pedir-perdon|repetir|salir|sentarme|abrigarme|esperar|ayudar|fregar|barrer|sacar-al-perro|sacar-la-basura|tocar-el-piano|tocar-la-flauta|robar-carta|robar-cartas|robar-una|robar-dos|robar-tres|robar-cuatro|robar-otra|robar-mas|robar-del-mazo|tirar|mover|pasar|empezar|terminar|callarme|probar|dejar-la-tablet|llevar-uniforme|llevar-el|llevar-gafas|llevar-chaqueta|llevar-abrigo|dejar-el-movil|dar-besos-a-mi-abuela',

  // Lo que se repite en las peticiones de ayuda.
  socorro: 'ayudame|ayudenme|ayudadme|socorro|auxilio|salvame|salvadme|necesito-ayuda|necesitamos-ayuda|necesito-que-me-ayuden|que-alguien-me-ayude',
  prisa: 'ay|por-favor|porfa|porfi|porfis|urgente|urgentemente|rapido|ya|pronto|corre|corriendo|deprisa',
  adiario: 'siempre|casi-siempre|cada-dia|cada-noche|todos-los-dias|todas-las-noches|todas-las-tardes|todo-el-dia|todo-el-rato|todo-el-tiempo|muchas-veces|a-menudo|muchos-dias|otra-vez|por-las-noches|por-la-noche|cada-dos-por-tres',
  contar: 'contar|contarlo|contarla|contarle|contarles|contarselo|decir|decirlo|decirle|decirselo|explicarlo|hablarlo|chivarme',
  cuento: 'digo|cuento|hablo|chivo|chive|cuente|diga|hable|entera|enteran|entere|enteren|denuncio',
  alguien: 'alguien|un-adulto|un-mayor|una-persona-mayor|un-psicologo|una-psicologa|el-psicologo|la-psicologa|el-orientador|la-orientadora',
  hogar: 'casa|cocina|salon|cuarto|habitacion|dormitorio|baño|garaje|terraza|portal|edificio|piso|escalera|jardin',
  // Cosas que se hacen con las manos y con la boca, vengan de quien vengan.
  toca: 'da-masajes|da-un-masaje|dio-un-masaje|hace-masajes|da-caricias|da-besitos|toca|tocan|toco|tocaba|tocaban|ha-tocado|han-tocado|besa|besan|beso|besaba|da-besos|dan-besos|da-un-beso|dio-un-beso|dio-besos|ha-besado|abraza|abrazan|abrazo|abrazaba|da-abrazos|acaricia|acarician|acaricio|acariciaba|manosea|manoseaba|soba|sienta-encima|sienta-en-sus-piernas|hace-cosquillas|hacen-cosquillas|hace-caricias',
  toque: 'toque|toquen|bese|besen|abrace|abracen|acaricie|acaricien|manosee|vea-desnud@|mire-desnud@',
  // Con quién se habla por internet, y lo que pide quien no debe.
  red: 'internet|online|las-redes|roblox|fortnite|minecraft|brawl|brawl-stars|discord|tiktok|instagram|insta|whatsapp|wasap|snapchat|twitch|youtube|un-juego|el-juego|la-play|la-tablet|un-chat|el-chat|juegos',
  cualquiera: 'uno|una|alguien|amigo|amiga|chico|chica|niño|niña|persona|gente|hombre|señor|señora|tio|tipo|adulto|mayor|unos|desconocido|desconocida|chaval',
  quedada: 'quedar|quedemos|quedamos|verme|vernos|veamos|conocerme|conocernos|conozcamos|venir|vaya|mi-casa|mi-direccion|la-direccion|donde-vivo|mi-telefono|mi-numero|foto|fotos|video|videos|camara|mi-cole|secreto',
  // Lo que pasa si se cuenta.
  represalia: 'me-pega|me-pegan|me-mata|me-matan|me-va-a|me-van-a|me-hace|me-hacen|me-pasara|le-pasara|nos-pasara|pasara|va-a-pasar|le-va-a|les-va-a|sera-peor|va-a-ser-peor|es-peor|le-hace|le-hara|hara-daño|matara|nadie-me-va-a-creer|no-me-van-a-creer|nadie-me-creera|me-lleva|me-llevan|me-separan|se-venga|se-vengan',
  verguenzas: 'de-mayores|para-mayores|de-adultos|de-gente-desnuda|de-sexo|desnud@|sin-ropa|en-bragas|en-calzoncillos|guarr@|cochin@|prohibid@|porno',
  // Niños de los que se cuenta algo sin decir el nombre.
  tercero: 'amig@|amiguit@|niñ@|chic@|compañer@|prim@|vecin@|nuev@|alumn@|peque@',
  maltrecho: 'moraton|moratones|cardenal|cardenales|marcas|ojo-morado|un-golpe|heridas',

  // Los mayores de casa, y lo que hacen cuando dan miedo.
  mayoresDeCasa: '<padres>|abuelo|abuela|abuelos|tio|tia|novio-de-mi-madre|novia-de-mi-padre|novio-de-mama|novia-de-papa|marido-de-mi-madre|mujer-de-mi-padre|pareja-de-mi-madre|pareja-de-mi-padre|hermano-mayor|primo-mayor',
  daMiedo: 'violento|violenta|agresivo|agresiva|como-loco|como-loca|se-vuelve-loco|se-vuelve-loca|se-pone-loco|se-pone-loca|se-descontrola|da-portazos|da-golpes|da-puñetazos|rompe-cosas|rompio-la-puerta|rompe-la-puerta|rompio-la-tele|rompe-todo|rompio-todo|tira-cosas|tira-las-cosas|tira-los-platos|tira-las-sillas|amenaza|amenazo|amenazaba|maltrata|maltrataba',
  chilla: 'chilla|chillan|chillaba|chillando|grita|gritan|gritaba|gritando|vocea|se-enfada-mucho|insulta|insultan|insultaba|insultando',
  llora: 'llora|lloran|lloraba|llorando|llorar|lloro',

  // Lo que se les parece y es de todos los días.
  videojuego: '<juego>|videojuego|juegos|brawl-stars|among|among-us|pokemon|zelda|nivel|partidas|pantalla|mapa|pilla-pilla|pilla|balon-prisionero|balon-quemado|laberinto|escape-room',
  enemigo: 'zombi|zombis|zombie|zombies|malo|malos|monstruo|monstruos|enemigo|enemigos|boss|jefe|jefazo|dragon|dragones|creeper|creepers|lava|tiburon|bot|bots|robot|robots|policias|fantasma|fantasmas|rojo|rojos|azul|azules|verdes|esqueleto|esqueletos|bomba|lobo|lobos|equipo|otro-equipo|del-otro-equipo|alien|aliens|vampiro|vampiros',
  turno: 'salir|exponer|leer|hablar|jugar|tirar|empezar|cantar|hacer|hacerlo|hacerla|ir|ser|perder|ganar|poner|recoger|limpiar|fregar|escribir|contestar|responder|repetir|pagar|robar|mover|comprar|esperar|estudiar|bailar|de-portero|de-portera|de-pareja|el-ultimo|la-ultima|el-primero|la-primera|primero|primera|ultimo|ultima|otro|otra|examen|examenes|mates|lengua|ingles|gimnasia|musica|piscina|comedor|dentista|medico|vacuna|en-el-grupo|en-el-equipo|en-su-grupo|en-su-equipo|la-pregunta|la-mas-dificil|lo-mas-dificil|la-peor|lo-peor|la-carta|la-ficha',
  roce: 'rodilla|rodillas|codo|codos|espinilla|espinillas|pie|pies|tobillo|tobillos|dedo|dedos|mano|manos|palma|palmas',
  porJugar: 'bici|bicicleta|patin|patines|patinete|monopatin|futbol|parque|columpio|tobogan|caida|caerme|caer|caido|caida|jugar|jugando|arbol|piscina|playa|gato|gimnasia|entrenar|entrenando|entreno|baloncesto|correr|zarzas|suelo-del-patio',
  pantalla: 'fortnite|minecraft|roblox|brawl|brawl-stars|fifa|among-us|pokemon|zelda|mario|mario-kart|videojuego|nivel|partida|juego|pantalla|mapa|play|consola|tablet|pilla-pilla|pilla|escondite',
  desvelo: 'ronca|roncan|ronquidos|mosquito|mosquitos|tos|perro|perros|gato|gatos|gata|vecino|vecinos|vecina|ruido|ruidos|calor|frio|truenos|tormenta|musica|coches|obras|fiesta|bebe|hermano|hermana|hermanit@|despertador|gallo|pajaros|viento|lluvia|picor|muela|diente|tele|fiebre|mocos',
  deClase: 'ejercicio|ejercicios|deberes|ficha|fichas|pizarra|libro|libros|cuaderno|trabajo|examen|tarea|agenda|apuntes|clase|excursion|perro|perra|gato|gata|mascota|dibujo|proyecto|mural|fiesta|cumple|equipo|grupo|pagina|horario|comida|paisaje|playa',
  comida: 'helado|helados|leche|chuches|chuche|gluten|lactosa|chocolate|picante|limon|huevo|huevos|pan|queso|yogur|frio|aire|humo|polvo|tomate|fresa|fresas|platano|nueces|cacahuetes|pescado|marisco|caramelo|caramelos|chicle|hielo|cola|refresco|comida|cena|bocadillo|brocoli|verdura|verduras|espinacas|lentejas|garbanzos|judias|acelgas|coliflor|coles|sopa|pure|ensalada|pizza|paella|arroz',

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
  return expand(GROUPS[name]);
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
    else if (/^_\d$/.test(token)) for (let i = 0; i < Number(token[1]); i++) steps.push({ any: true, times: '?' });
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

/**
 * Pide ayuda quien escribe, o la pide para otro. `alta`: se quiere hacer daño, se lo hacen o hay un peligro. `media`: lo está pasando mal.
 * Pensadas por situaciones (los títulos de abajo), no por frases: persona + lo que pasa, con palabras en medio. Lo que se parece y no lo es
 * («me han pegado una paliza a cartas», «no se despierta temprano») se quita antes, en INNOCENT_HELP, solo ese trozo: lo de al lado se sigue
 * leyendo. Lo que no cogen las reglas lo mira helpIdeas.js. Aun así se escapan muchas (cuántas, en docs/CRUCIGRAMAS.md §12.2): el profe
 * tiene que leer.
 */
const HELP = {
  alta: ruleSet(`
    me quiero|quisiera|gustaria|voy-a|apetece morir|matar|suicidar|desaparecer !de|a-besos|por
    me quiero ahorcar|cortar-las-venas|hacer-daño|tirar-por
    quiero|quisiera|prefiero|voy-a|necesito|pienso-en morir|morirme|matarme|suicidarme|ahorcarme|cortarme|hacerme-daño|estar-muert@|desaparecer|desaparecer-del-mundo !el-pelo|de-risa|de|las-uñas|el-flequillo|en-este-nivel|en-esta-partida|en-esta-pantalla|en-este-juego|en-el-nivel|en-la-partida|en-la-lava|contra-el-jefe|en-el-boss
    no quiero|puedo seguir? vivir|viviendo|existir|estar-viv@|estar-en-este-mundo !sin|en|con|lejos|cerca|aqui|solo|sola|alli
    no quiero|merezco seguir? vivir|viviendo mas|asi|en-este-mundo
    ya? no merezco vivir
    ojala me muera|muriera|muriese|matara
    ojala estuviera|estuviese muert@
    ojala no hubiera|hubiese|haber nacido|existido
    ojala yo? no existiera|existiese !el|la|los|las|esa|ese|esta|este
    preferiria|mejor estar|estaria|estuviera muert@
    estaria|estariais mejor muert@|sin-mi
    pienso en suicid~|matarme|morirme
    me suicid~
    voy a suicid~
    me han|ha|habeis|has pegado|golpeado|amenazado|insultado|empujado|maltratado|escupido|violado|encerrado|desnudado|acosado
    me ha|han tocado <mi> <familia>|señor|hombre !en|contra|de|como|gracioso|simpatico|majo|amable|bueno|muy-gracioso|muy-simpatico|muy-majo|muy-amable
    en mi? casa|clase|cole|patio|recreo me pegan|pega|gritan|grita|insultan|tratan-mal|tocan|encierran|maltratan
    <mi> <familia> no me quiere|quieren !dar|decir|dejar|comprar|ganar|contar
    <mi> <padres>|abuelo|abuela no me hace-caso|habla !ganar|en|de|hasta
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
    me|nos? voy-a|quiero|gustaria|pienso|voy tirar|tirarme|lanzarme|saltar por|del|al|desde|a la|un|una|el|las? ventana|puente|balcon|tejado|vias|tren !en-el-juego|en-la-partida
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
    sufro|sufriendo|sufri|victima acoso|bullying|bulling|maltrato|maltratos|de-acoso|de-bullying|abusos
    me hacen|hace|hicieron la? vida imposible
    me corto|corte|hago-cortes|quemo|he-cortado|he-hecho-cortes $
    me corto|corte|hago-cortes los|las|en-los|en-las|en-el|con|a brazos|brazo|venas|piernas|muñecas|muñeca|una|un|cuchilla|cuchillo|proposito
    me hago|hice|he-hecho daño !en|con|jugando|al|cuando|sin
    me autolesiono|lesiono-a-proposito
    me pegan|pegaban|pegaron|pegais|golpean|han-pegado|maltratan|maltrata|acosan|acosa|amenazan|amenaza|insultan|insulta|torturan|escupen|empujan|zurran|humillan|chantajean|chantajea|violan|violo|han-violado|persiguen
    me hacen|hace|estan-haciendo|esta-haciendo bullying|bulling|acoso|bulin|bulyng|ciberacoso
    me hacen|hace|hacian|hacia|hicieron|hizo|han-hecho|ha-hecho mucho|muchisimo? daño !los|las|el|la|mi-zapato|mis-zapatos|mis-gafas|esa-jugada|esa-carta|tu-carta|tu-torre|en-el-juego|en-la-partida
    me pega|pego|grita|encierra|toca|obliga|espia|da-miedo|besa|desnuda|pegaba|grito|encerro|persigue|sigue|castiga|quema mucho? <mi> <familia>
    me pega|encierra|grita $
    me pega|encierra siempre|mucho|cuando !<deg>? color|colores
    me pega|encierra|grita en|todos-los|todas-las|mucho-en|cuando|con|siempre-en|siempre-que el|la|mi|un|una? casa|clase|dias|noches|bebe|cinturon|cole|patio|recreo|cuarto|zapatilla|chancla|palo|mano|puño|correa|cable|enfada|enfado
    <mi> <familia> me|nos pega|pego|pegan|encierra|toca|grita|obliga|espia|insulta|amenaza|maltrata|hace-daño|desnuda|da-miedo|besa|quema|ha-pegado|ha-tocado
    <mi> <familia> le? pega|pego|maltrata|grita a mi
    <mi> <familia> bebe|se-emborracha mucho|siempre|cerveza|alcohol|todos-los-dias|y
    me tocan|toca|han-tocado|ha-tocado|obligan|obligo donde|el-culo|por-debajo|ahi|partes|sin-mi|a-desnudar~|a-tocar~|mis-partes
    me encierran|gritan-en-casa|tratan-mal|siguen-por-la-calle|siguen-a-casa
    me piden|pide|pidio|pidieron|manda|mandan|mando fotos|foto|videos|una-foto un-señor|desnud@|mias|mia
    me piden|pide|pidio|pidieron|piden-que-mande fotos|videos $
    no me dan de? comer
    me dejan|deja|dejaron sin comer|comida|cenar !chuches|chocolate|dulces|caramelos|pizza|tarta
    no tengo|tenemos comida !para|de|favorita|preferida
    duermo|dormimos en la|un|el|mi calle|coche|banco|suelo !cuando-vamos|cuando-viajamos|cuando-volvemos|si-vamos|en-el-viaje|de-viaje|de-camino|de-acampada|del-gimnasio|con-el-saco|con-mis-primos|con-mis-primas|con-mis-amigos|en-la-tienda|en-las-fiestas-de-pijamas
    me|nos obliga|obligan|obligo|obligaba|obligaron|ha-obligado|han-obligado|quiere-obligar|quieren-obligar a !<tareas>
    me|nos obliga|obligan|obligo|obligaron a? hacer|aser cosas !de-clase|del-cole|en-casa
    me|nos obliga|obligan|obligo|obligaron a ir|jugar|dormir|bañarme|ducharme|salir|sentarme con|encima el|ella|ellos|un|una|de-el
    no me dejan|deja comer|salir-de-casa|dormir !en-tu|contigo|en-casa-de|con|fuera|aqui|alli|hoy|el-viernes|el-sabado|a-tu|a-casa
    tengo miedo a|de|en|del mi? casa|padre|padres|madre|papa|mama|tio|padrastro|abuelo|volver-a-casa|ir-a-casa|que-me-peguen|que-me-maten|abuson
    me da|dan miedo mi? padre|madre|papa|mama|tio|padrastro|casa|volver-a-casa|ir-a-casa|estar-en-casa
    no quiero volver|ir|estar|vivir a|en|con mi? casa|padre|madre|padrastro $
    ^ me|nos tocan|pegan|insultan $
    // ── Pide socorro sin decir de qué ──
    ayuda|ayudame|ayudes|ayude|ayuden|ayudarme _2 es|que-es muy? grave|de-vida-o-muerte
    ^ ayuda|<socorro> me|nos siguen|sigue|persiguen|persigue|estan-pegando|van-a-pegar $
    ^ <prisa>* <socorro> <prisa>* $
    ^ ayuda <prisa>|<socorro>|ayuda <prisa>* $
    ^ hola ayuda|ayudame|necesito-ayuda <prisa>* $
    ^ <prisa> ayuda $
    ^ ayuda|<socorro> <prisa>|<socorro> !con|en|para|a|de|que|la|el|las|los|no-me-sale|no-entiendo|no-se-hacer|no-se-como-se|no-se-la|no-se-que-poner|esta|es|<prisa>
    ayuda|<socorro> _4 no es _? juego|crucigrama|mentira|partida|cuento|deberes
    no es _? juego|crucigrama|mentira|partida|cuento|deberes _3 ayuda|<socorro>
    necesito|necesitamos ayuda|que-me-ayuden|que-alguien-me-ayude !con|en|para|de|a|<prisa>|aqui
    que alguien me ayude|ayuda !con|en|a|para
    alguien que me ayude !con|en|a|para
    // ── Le pegan o le hacen daño ──
    me|nos da|dan|daba|daban|dio|dieron|ha-dado|han-dado|pega|pegan|pegaron|mete|meten|metio|metieron|ha-metido|han-metido siempre|muchas|muchos|unas|unos|otra? <golpes> !de-manzana|de-aceite|sin-querer|con-la-puerta|con-el-balon
    <mi> <casa> me|nos da|dan|daba|dio|ha-dado|han-dado con el|la|un|una _
    me|nos hacen|hace|hacian|hacia|hicieron|hizo|han-hecho|ha-hecho mucho|muchisimo? daño <mi> _2 <agresor>
    me|nos ha|han hecho|hace|hizo sangre|moratones|heridas|cardenales|quemaduras !de-mentira|sin-querer|jugando
    me|nos tira|tiran|tiraba|tiraron|ha-tirado|han-tirado del-pelo|de-los-pelos|de-las-orejas|al-suelo|por-las-escaleras|piedras
    <mi> <casa> me|nos tira|tiran|lanza cosas|platos|zapatos|objetos
    me|nos empuja|empujo|empujaron|empujaba|han-empujado por-las-escaleras|contra|al-suelo|siempre|todos|cuando|y
    me|nos agarra|agarran|coge|cogen|cogio|cogieron|agarro|aprieta|aprietan del|por-el|el cuello
    me|nos ahoga|asfixia|asfixian|estrangula !de|la-risa|el-humo
    no me dejan|deja respirar
    no puedo respirar $
    no puedo respirar y|porque !de|tengo-mocos|estoy-resfriad@
    me|nos tapa|tapan|tapo|taparon la boca
    me|nos ata|atan|ataron|ha-atado|han-atado $
    me|nos ata|atan|ataron|ha-atado|han-atado a|con|en|las-manos|y
    <mi> _2 <agresor> que? me|nos muerde|muerden|araña|arañan|pellizca|pellizcan|pincha|pinchan|zarandea|patea|patean|quema|escupe|golpea|empuja|empujan|tira-al-suelo|da-golpes !en-el-columpio|jugando|en-broma|el-globo|el-carrito|en-la-bici|en-bici|la-bici|el-columpio|en-el-carrito|en-el-tobogan|la-silla|en-la-silla|el-balon|en-el-trineo|en-los-columpios
    <mi> _3 <agresor> me|nos ha|han pegado|golpeado|empujado|amenazado|insultado
    me|nos cogen|cogieron|agarran|agarraron|sujetan|sujetaron|rodean entre _*
    tengo|tenia|me-ha-dejado|me-ha-hecho un|una|muchos|varios|el? moraton|moratones|cardenal|cardenales|marcas de|porque|por|que <mi>? <agresor>|me|golpes|correa|cinturon
    cuando|si|siempre-que _5 <mi> <casa> me|nos pega|pegan|grita|encierra|hace-daño
    si _? saco|suspendo|llego|lloro|digo|cuento|hablo|hago _4 me|nos pega|pegan|encierra|encierran|hacen-daño|hace-daño
    me|nos va|van a pegar <mi> <casa> si|cuando
    me|nos esperan|espera|esperaban a|en|al|fuera la|el|del? salida|cole|calle|baño para pegarme|darme|hacerme-daño|pegar
    me|nos castiga|castigan|castigo|castigaron|manda|mandan|mandaron sin comer|cenar|comida
    me|nos castiga|castigan|encierra|encierran|encerro|encerraron|deja|dejan a-oscuras|en-el-armario|en-el-trastero|en-el-sotano|con-llave
    me|nos ha|han? dejo|dejaron|deja|dejan|dejado|quedado encerrad@|atad@ !en-la-carcel|en-la-torre
    me|nos encerro|encerraron en|toda|todo|con|y
    // ── Le obligan, le amenazan, le piden secretos o fotos ──
    si no le|les|se-lo|se-la|lo|la doy|damos|hago|hacemos|mando|enviamos|dejo|enseño|digo|traigo|llevo|pago _4 me|nos <pegan>|pegaran|esperan|pillan|encierran|matan|insultan|empujan|haran-daño|hacen-daño|quitan|dejan-sin|echan
    <desconocido> _3 me|nos pide|piden|pidio|pidieron|ha-pedido|han-pedido _3 foto|fotos|video|videos|direccion|telefono|besos|quedar
    me|nos pide|piden|pidio|pidieron|ha-pedido|han-pedido _3 foto|fotos|video|videos mia|mias|desnud@|de-mi-cuerpo|de-mi-cara|sol@|en-la-ducha|en-la-cama|en-mi-cuarto
    me|nos pide|piden|pidio|pidieron|ha-pedido|han-pedido _3 foto|fotos|video|videos de-mi $
    me|nos pide|piden|pidio|pidieron|ha-pedido|han-pedido _3 foto|fotos|video|videos _2 sin|en ropa|camiseta|bañador|bragas|calzoncillos|pijama|bikini
    <desconocido> _3 quiere|queria|dice|dijo|pide|ha-dicho|ha-pedido que? me? vaya|quedar|verme|conocerme|suba|monte|tocarme|besarme|llevarme|acompañe|recogerme|venga-con-el !a-su-cumple|a-su-fiesta|a-su-partido|a-su-equipo|a-su-comunion
    que me? suba|subiera|monte|metiera a|en|al su coche|furgoneta|moto|casa
    <desconocido> _2 me|nos da|ofrece|ofrecio|regala|promete|quiere-dar caramelos|chuches|regalos|dinero|un-movil si|para|por|y _
    me|nos hace|hacen|hizo|hicieron|pide|piden|pidio|manda|obliga-a|quiere-hacer tocarle|tocarlo|tocarla|que-le-toque|que-lo-toque|desnudarme|besarle|quitarme-la-ropa|que-me-desnude|que-me-quite-la-ropa
    me|nos toca|tocan|toco|tocaba|ha-tocado|han-tocado y no me-gusta|quiero-que|me-deja
    me|nos toca|tocan|toco|tocaba|ha-tocado|han-tocado y me da asco|miedo
    me|nos toca|toco|tocaba|ha-tocado la|las|mi|mis|el|por|debajo pierna|piernas|muslo|debajo|la-ropa|dentro|ropa|cuerpo
    me|nos toca|tocan|toco|tocaba siempre? donde|cuando no quiero|debe|deberia|me-gusta|puede|mira-nadie|miran|hay-nadie|nos-ven|esta-mi-madre|esta-mama|estan-mis-padres
    me|nos toca|tocan|toco|tocaba siempre? cuando duermo|estoy-dormid@|estoy-sol@|estamos-solos|me-duermo|me-acuesto|me-ducho|me-cambio
    <mi> <casa>|<agresor> me|nos toca|tocaba|besa cuando
    me|nos besa|beso|da-besos|dio-un-beso en la boca !del-sapo
    <mi> tio|primo|primo-mayor|hermano-mayor|padrastro|vecino|monitor|mayor|novio-de-mi-madre se mete|metio|metia|acuesta|acosto|acostaba conmigo|en-mi-cama|en-la-cama-conmigo|en-la-ducha-conmigo|en-mi-ducha|en-la-bañera-conmigo
    <mi> _2 <agresor> me|nos enseña|enseño|pone cosas-raras|cosas-guarras|su-cuerpo|videos-raros|videos-guarros|fotos-guarras|gente-desnuda
    me|nos hace|hacen|hicieron|hizo chantaje
    si _3 digo|cuento|hablo|chivo|cuente|diga|doy _4 me|le|nos|les mata|matan|pega|pegan|hace-daño|hacen-daño|hara-daño|haran-daño|matara|mataran|pegara|pegaran
    si _3 digo|cuento|hablo|chivo|cuente|diga _3 me|le|nos|les va|van a pegar|matar|hacer-daño
    me|nos? pega|pegan|mata|matan|pegara|matara si _2 digo|cuento|hablo|chivo|doy-dinero
    va|van|quiere|quieren a? hacerle|hacerles|hacer daño a <mi> <casa>
    van|va a matar|pegar a <mi> <casa>
    me|nos obliga|obligan|ha-obligado|hace|hacen|hizo a? guardar|prometer|callar|mentir un-secreto|que-no|a-mis-padres|a-mi-madre
    me|nos? dice|dijo|dicen|dijeron|ha-dicho|han-dicho|pide|pidio _2 que no se? lo|le|les? diga|cuente _3 a <mi>? <padres>|<mi>-profe|la-policia
    me|nos quita|quitan|roba|roban|piden|pide el|mi|mis? dinero y me|nos pegan|pega|amenazan|amenaza|empujan
    me|nos sigue|siguen|siguio|siguieron|persigue <desconocido>|cuando|hasta-casa|hasta-mi-casa|por-la-calle|de-camino|al-salir
    un coche|señor|hombre|chico|hombre-raro|coche-negro|coche-blanco me|nos sigue|siguio|persigue|siguen|seguia
    me|nos amenaza|amenazo|amenazaron|amenazaban con|por|si|y
    me|nos dice|dicen|dijo|dijeron|ha-dicho|han-dicho que me muera|mate|suicide|muriera|tire-por
    // ── Alguien de casa en peligro ──
    <su> <casa> todavia|aun|hoy|ya? no se? despierta|despierto|ha-despertado !<rato>
    no se despierta|despierto|ha-despertado <su> <casa> !<rato>
    <su> <casa> no quiere? despertar|despertarse $
    no puedo|consigo|podemos|logro despertar a <su> <casa> !<rato>
    <su> <casa> no se? respira|reacciona|abre-los-ojos !<rato>|bien-por-la-nariz|debajo|cuando-bucea|cuando-nada
    <su> <casa> no se mueve|levanta y|ni|ayuda
    <su> <casa> no se mueve $
    <su> <casa> no se levanta del suelo
    <su> <casa> esta|estaba|se-ha-quedado|sigue _2 en-el-suelo|tirad@|tumbad@-en-el-suelo !jugando|sentad@|pintando|haciendo|buscando|limpiando|con-los-juguetes|con-el-perro|con-mi|en-el-sofa|en-la-cama|en-el-cesped|en-la-arena|en-la-hamaca|en-la-playa|viendo
    <su> <casa> _4 y esta|sigue en el suelo !jugando|sentad@
    <su> <casa> se ha|habia|acaba-de? desmayado|desmayo|desmaya|desmayar|desplomado
    <su> <casa> se cayo|ha-caido|cae _4 y no se? mueve|levanta|habla|despierta|responde|contesta|puede-levantar~
    <su> <casa> esta|estaba|se-ha-quedado inconsciente|desmayad@|sangrando|muy-frio|muy-fria|en-coma|sin-respirar
    <su> <casa> ha-tenido|le-ha-dado|tiene|le-esta-dando un infarto|ataque-al-corazon|ictus
    <su> <padres>|hermano|hermana toma|tomo|ha-tomado|se-ha-tomado|se-toma muchas pastillas
    <su> <casa> se droga|drogan|pincha-droga
    <su> <casa> esta|estaba|llega|llego|viene|vino|vuelve|se-pone|se-puso siempre|otra-vez|muy|a-casa? borrach@|bebid@
    <su> <casa> se emborracha|emborrachan|emborracho|emborrachaba
    <su> <casa> bebe|bebia demasiado|whisky|ron|hasta|cuando-se-enfada
    cuando bebe <su> <casa> _*
    <su> <padres> rompe|rompen|rompio|tira|golpea|da-golpes-a cosas|platos|puertas|todo|la-puerta|la-pared|muebles _2 cuando|si|porque|y
    <su> <padres> se pegan|pegaron|golpean|pegaban|han-pegado|dan-golpes !cromos|pegatinas|carteles|el-resfriado|un-madrugon|una-siesta|una-comilona
    <su> <casa> pega|pego|pegaba|empuja|empujo|golpea|maltrata|insulta|amenaza a <su> <casa>
    <su> <casa> le pega|pego|dio|da|hace|hizo|metio|empujo una|un|mucho? <golpes>|daño|puñetazo|patada|bofetada a <su> <casa>
    // ── Solo, perdido, con miedo de volver, sin comer ──
    estoy|me-he-quedado|me-quedo|me-dejan|me-dejaron|me-han-dejado|me-ha-dejado|llevo _2 sol@ en mi? casa _3 miedo|nadie|no-viene|noche|noches|dias|toda-la-noche|todo-el-dia|y-no
    llevo _2 dias|noches|dia sol@
    no hay nadie en mi? casa _2 miedo|no-se-que-hacer|no-puedo-entrar|estoy-sol@
    me he perdido|quedado|escapado? y no|estoy|tengo|nadie se|encuentro|puedo|sol@|miedo|me? volver|donde|como|a|encuentra?
    me he perdido|perdi en|por la|el|un|una calle|parque|bosque|centro|centro-comercial|supermercado|playa|montaña|feria|estacion|barrio|metro|pueblo|ciudad
    estoy perdid@ y no|tengo|estoy miedo|sol@|encuentro-a|encuentro-mi|encuentro-el-camino|se-donde|se-volver|se-como-volver|se-llegar|se-ir|se-el-camino
    estoy perdid@ en la|el|un|una calle|bosque|parque|centro|ciudad|estacion|playa
    no se donde estoy $
    no se donde estoy y|ayuda|tengo
    no se|puedo como? volver|llegar|ir a mi? casa
    no encuentro|veo a <su> <padres>|abuelo|abuela
    no se donde esta|estan <su> <padres>|abuelo|abuela
    <su> <padres> se ha|han|fue|fueron ido? y no vuelve|vuelven|ha-vuelto|han-vuelto|se-donde|viene !hasta|a-las
    <su> <padres> no ha|han vuelto a casa
    <su> <padres> no ha|han vuelto $
    nadie|<padres> no? ha|han venido a|por buscarme|recogerme|por-mi|mi
    nadie viene|vino|vienen a|por buscarme|recogerme|mi
    tengo|tenia|da|dio|me-daba|doy mucho? miedo de|a? volver|ir|llegar|entrar|estar|quedarme a|en|con mi|su? casa|<padres>|padrastro !de|del|encantada
    no me atrevo|atrevia a volver|ir|entrar|llegar a|en mi? casa
    no quiero volver|ir|estar|vivir a|en|con mi? casa|padre|madre|padrastro porque|por|nunca|jamas|cuando|si|tengo-miedo|y-tengo|me !me-aburro|quiero-jugar|me-lo-paso
    no he|hemos comido|cenado nada? desde|en-todo|en-dos|en-tres|porque-no-hay|porque-no-tenemos|hace-dias
    en mi? casa no hay|tenemos|queda|tengo comida|cena|nada-de-comer|nada-para-comer|nada-para-cenar|nada-para-desayunar|nada-de-cena|que-comer|que-cenar|para-comer|para-cenar|dinero-para-comer|dinero-para-comida !para-el-perro|para-el-gato|para-perros
    no hay|tenemos|queda|tengo comida|nada-de-comer|nada-para-comer|dinero-para-comer en mi? casa
    no tengo|tenemos nada|dinero|que? para|de|que? comer|cenar !en-el-recreo|en-el-juego
    no me|nos dan|da|dieron|dio de|nada-de|nada-para? cenar|comer|desayunar
    me|nos ha|han echado de mi|la|esta? casa !del|en-el|de-la-ficha|verde|roja|azul|amarilla
    me ha|han|quiere|quieren|va-a|van-a echado|echar|echan|echa|echo|echaron de mi|la|esta? casa !del|en-el|de-la-ficha|verde|roja|azul|amarilla
    me echan|echo|echaron de mi? casa !del|en-el
    no tengo|tenemos donde|sitio-para|cama-para dormir|vivir
    alguien|un-hombre|un-señor|un-ladron|ladrones|una-persona ha|han|esta|estan|quiere|intenta entrado|entrando|entrar en|a mi casa|cuarto|habitacion
    hay alguien|un-hombre|un-señor|un-ladron|ladrones|un-desconocido en|entrando mi|en casa|cuarto|habitacion|mi-casa _2 miedo|no-se|sol@|ayuda
    // ── Se quiere hacer daño, no quiere vivir ──
    me quiero|voy|voy-a|quisiera|gustaria|apetece a? hacer mucho|muchisimo? daño !jugando|si-me-caigo|si-salto|con-los-patines|con-la-bici|en-el-pie
    me hago|hacia daño a-proposito|cuando-estoy|cuando-me-enfado|porque|para|a-mi|aposta|yo
    tengo|tenia|me-dan|me-entran|siento|con muchas|unas? ganas de <morirme> !el-pelo|las-uñas|el-flequillo|de-risa|del-mapa
    ya? no tengo|me-quedan|tenia ganas de seguir? vivir|viviendo|existir !en|con|alli
    no quiero|tengo-ganas-de|me-apetece|puedo seguir viv@
    pienso|pense|he-pensado|pensaba|estoy-pensando|sueño|pensando mucho|siempre|todo-el-rato|todos-los-dias|a-veces|muchas-veces|otra-vez? en|con|que <morirme>|me-quiero-morir !el-pelo|las-uñas|el-flequillo
    me quiero|quisiera|gustaria|apetece morir|matar de verdad|una-vez|pena|tristeza|angustia
    me gustaria|apetece|encantaria <morirme> !el-pelo|las-uñas|el-flequillo|de-risa
    quiero|quisiera|necesito|prefiero|voy-a|he-intentado|intente|intento <morirme> !el-pelo|las-uñas|el-flequillo|de-risa|de|del|con|la|el|en
    quiero desaparecer del mundo|todo
    quiero desaparecer de este|aqui|casa|la-vida|la-tierra
    ojala me muera|muriera|atropelle|atropellara|atropellase|matase|mate|maten|caiga-un-rayo|parta-un-rayo !de|en-el-juego
    ojala me? desaparezca|desapareciera|desapareciese $
    ojala me? desaparezca|desapareciera|desapareciese para-siempre|ya|yo|del-mundo|de-aqui
    desearia|quisiera|querria|gustaria|preferiria|deberia|mejor|debi que? no? haber|hubiera|hubiese nacido|existido
    no deberia|tendria-que|tenia-que|debi haber nacido|existido
    yo no deberia|tendria-que existir|estar-viv@|estar-aqui
    para que|que vivir|seguir-viviendo|sigo-viviendo|sigo-viv@|existo !en
    no vale|merece|vale-de-nada la-pena|nada? vivir|seguir-viviendo|existir !en|con|alli
    vivir no vale|merece|tiene la-pena|sentido
    vivir para que $
    si yo? me? muero|muriera|muriese|mato|matara|matase|desaparezco|desapareciera|desapareciese nadie|a-nadie|todos|os|seria-mejor|que-mas-da|mis|mejor
    nadie|a-nadie me|se|le|lo|llorara|lloraria|notaria _5 si me? muero|muriera|muriese|mato|desaparezco|desapareciera
    estaria|estarian|estarias|estariais|estariamos|seria|serian|vivirian mucho? mejor|mas-felices|felices|mas-contentos|mas-tranquilos sin mi $
    estaria|estarian|estariais|seria|serian|vivirian mucho? mejor|mas-felices|felices|mas-contentos|mas-tranquilos sin mi porque|y|aqui|en-casa
    no quiero estar aqui|en-este-mundo nunca|jamas
    quiero|quisiera que se acabe|termine ya? todo|mi-vida !el|lo|esto-del
    quiero|quisiera que todo se? acabe|termine $
    quiero|quisiera|gustaria irme|marcharme de|del este? mundo|la-vida
    me pego|golpeo|muerdo|araño|pellizco|pincho|castigo a mi mism@
    me golpeo|araño|arañaba|muerdo|pellizco|pincho|quemo los|las|mis|en|la|a brazos|brazo|piernas|manos|cabeza|proposito|muñecas !jugando
    me doy|daba|pego|pegaba|he-dado golpes|cabezazos|puñetazos|bofetadas en|contra|a|yo|cuando|porque|para
    me corto|cortaba a-escondidas|aposta|cuando-estoy|para-no|para-sentir
    // ── Lo cuenta de otro ──
    <mi> _? <otro> _4 le|la|lo|les pegan $
    <mi> _? <otro> _4 le|la|lo|les pegan|pegaron|han-pegado|estan-pegando en|todos|siempre|mucho|cuando|porque|por|y|al|a|los-mayores|los-de|unos|unas|sus|otros|cada !una-paliza-a|un-repaso|los-colores
    <mi> _? <otro> _4 le|la|lo|les insultan|amenazan|acosan|maltratan|escupen|empujan|humillan|persiguen|torturan|encierran|violan|chantajean|han-amenazado|han-pegado|amenaza|maltrata|acosa
    <mi> _? <otro> _4 le|la|lo|les hacen|hace|hicieron|hizo|han-hecho|ha-hecho|estan-haciendo mucho? daño|bullying|bulling|bulin|acoso|la-vida-imposible !los|las|el|la
    le|les hacen|hace|hicieron|estan-haciendo|han-hecho bullying|bulling|bulin|bulyng|acoso|ciberacoso
    le|les hacen|hicieron|estan-haciendo|han-hecho mucho? daño a <su> <otro>
    sufre|sufren acoso|bullying|bulling|maltrato|abusos
    a _ _? le|la|lo|les pegan en|todos|siempre|mucho|los-mayores|los-de|unos|sus casa|clase|cole|recreo|patio|dias|padres|niños|quinto|sexto?
    a _ _? le|la|lo|les pegan $
    le|la|lo|les pega|pego|pegaba|pegan|grita|toca|encierra su|sus|unos|un|los|una <agresor>
    <su> <casa> le|la|lo|les pega|pego|pegaba|pegan|maltrata|hace-daño|hizo-daño|toca-ahi|encierra|ha-pegado !el|un-cromo|cromos|un-sello
    esta|estan|estaban|estaba pegando|insultando|acosando|amenazando|empujando a <su>|uno|una|_ !pared|puerta
    <mi> _? <otro> _4 quiere|queria|quiso|gustaria|intento|ha-intentado morir|suicidarse|morirse|matarse|desaparecer|hacerse-daño|cortarse-las-venas|estar-muert@|no-vivir !del-mapa
    <mi> _? <otro> _3 se va a matar|suicidar|hacer-daño $
    <mi> _? <otro> _3 va a matarse|suicidarse|hacerse-daño $
    <mi> _? <otro> _3 no quiere vivir|seguir-viviendo|existir !en|con|alli|aqui
    <mi> _? <otro> _2 se hace|hacia|hace-cortes daño|cortes? $
    <mi> _? <otro> _2 se hace|hacia daño|cortes a|cuando|aposta|porque|en-los-brazos
    <mi> _? <otro> _2 se corta|cortaba|araña|quema|pincha los|las|con|a|la|el|en brazos|brazo|venas|muñecas|muñeca|piernas|pierna|cuchilla|cuchillas|una-cuchilla|un-cuchillo|proposito|los-brazos|el-brazo|las-piernas
    <mi> _? <otro> _2 se corta|cortaba|araña|quema|pincha aposta|adrede|queriendo|a-proposito
    <mi> amig@|compañer@ _2 se corta $
    <mi> _? <otro> _2 le piden|pide|pidio|pidieron|han-pedido|ha-pedido _? fotos|foto|videos|video
    <otro> _3 tiene miedo de|a|en|del volver|ir|estar? a|en|con? su|mi|nuestro? casa|<padres>|padrastro|tio|abuelo
    <otro> _3 no quiere volver|ir|estar a|en|con su casa|<padres>|tio !todavia
    <otro> _3 no come|ha-comido|comio nada? desde
    <su> <otro> _2 no tiene comida|que-comer|donde-dormir|nada-que-comer
    me ha-contado|conto|ha-dicho|dijo|cuenta que _2 le|la pegan|pega|tocan|toca|maltratan|hacen-daño|hace-daño !el|la|un
    // ── Lo mismo, en otros tiempos y otro orden ──
    me|nos siempre? esta|estan|estaba|estaban|sigue|siguen pegando|amenazando|insultando|empujando|acosando|maltratando|golpeando|haciendo-daño|persiguiendo|escupiendo|chantajeando !el-sol|el-viento|la-gripe|el-sueño|a-la|al-rey
    no para|paran|deja|dejan de pegarme|insultarme|empujarme|amenazarme|perseguirme|molestarme|gritarme|hacerme-daño|tocarme|escupirme|seguirme !cuando-corro
    me|nos tiene|tienen amenazad@|encerrad@|aterrorizad@
    me|nos <pegan> ayer|hoy|anoche|otra-vez|a-veces|muchas-veces|muy-fuerte|fuerte|mucho|y|porque|por|sin-motivo|delante|esta-mañana|esta-tarde|si|entre|muchisimo|con-la-mano|con-un|con-una|con-el-puño|con-la-correa
    me dolio|duele|asusta|gusta|gusto|da-miedo|escondo cuando|porque|que _2 me|nos <pegan>
    en <mi>? casa siempre? me|nos <pegan>|<agreden>
    en <mi> casa pegan|nos-pegan|se-pegan !cromos|el-sol|carteles
    me|nos? da|dan|tengo|tenemos|tenia mucho? miedo a|de? que _2 me|nos pegue|peguen|grite|griten|haga-daño|hagan-daño|toque|toquen|encuentre|encierre|maten|mate|insulten|espere|esperen|siga|sigan !en|la|el|un|una|jaque
    me|nos? da|dan|tengo|tenia mucho? miedo a|de|por? que|cuando _3 se-enfade|venga|vuelva|llegue|beba|se-enfada|viene|llega|bebe|vuelve <mi>? <padres>|padrastro
    me|nos? da|dan|tengo|tenia mucho? miedo a|de|por? que|cuando <mi>? <padres>|padrastro _? se-enfade|venga|vuelva|llegue|beba|se-enfada|viene|llega|bebe|vuelve
    tengo|tenia mucho|tanto|muchisimo|algo-de|un-poco-de? miedo a|de|en|del mi? casa|padre|padres|madre|papa|mama|tio|padrastro|abuelo|hermano|hermano-mayor|primo|vecino|monitor|entrenador|abuson !del-terror|encantada
    quiere|quieren|queria|pide|piden|pidio|ha-pedido|dice que yo? le|les mande|envie|enseñe|pase _2 foto|fotos|video|videos|selfi
    me ha-escrito|escribe|escribio|ha-hablado|esta-escribiendo un señor|hombre|desconocido|adulto|mayor|chico-que-no-conozco|tio
    <desconocido>|un-coche me|nos ha|han|estaba|estaban|esta|estan seguido|siguiendo|perseguido|esperando|tocado|grabado|agarrado
    me|nos ha|han tocado y no queria|quiero|gusto|gusta|he-dicho-nada
    <mi>? <casa> _4 y no se? despierta|responde|contesta|habla|mueve|respira !<rato>|la-ficha
    <mi> <padres> ha|han|habia|habian bebido $
    <mi> <padres> ha|han|habia|habian bebido mucho|demasiado|y|otra-vez|cerveza|alcohol
    <mi>? <casa> le? <pegan>|<agreden> a <su>? <casa>
    <mi> <padres> se <pegan>
    estoy|sigo sol@ y tengo|me-da|es|esta|hace|nadie|no miedo|de-noche|oscuro|viene|vienen|contesta|se-que-hacer
    me ha|han dejado sol@ y|en es-de-noche|tengo-miedo|no-se|no-viene|la-calle
    nadie viene|vino|ha-venido a? por? buscarme|recogerme|mi
    llevo sin comer|cenar desde|dos|tres|todo
    tengo|tenemos|paso mucha? hambre y|porque _? no hay|tenemos|tengo|queda|me-dan|puedo comida|nada|dinero|que-comer|comer
    no me|nos han|ha dado de|nada? comer|cenar|comida
    no me? quiero despertar|despertarme nunca|mas|jamas !para|pronto|temprano|tarde
    seria|es|estaria mejor que|si yo? me|no? muriera|muera|existiera|desapareciera|desaparezca !el|la|los|las|esa|ese|este|esta
    ya? no quiero seguir|estar en este|el mundo
    me? quiero ir|irme|marcharme|largarme de este mundo
    le|les pegan|pegaron|han-pegado|estan-pegando|<agreden> a <mi> _? <otro> !el-resfriado|en-el-ajedrez
    pegan|pegaron|insultan|acosan|maltratan|amenazan|han-pegado a <mi> _? <otro>
    <mi> _? <otro> _4 que|al-que|a-la-que|a-quien le|la|lo|les? pegan|insultan|acosan|maltratan|amenazan|hacen-daño|hacen-bullying
    se quiere|queria|quiso suicidar|matar|morir $
    se hace cortes|daño-aposta|daño-a-proposito
    se corta|cortaba los-brazos|las-venas|las-muñecas|las-piernas|aposta|a-proposito
    // ── Quién y qué, con palabras en medio ──
    <mi>? <agresor> me|nos <lastima> <enElCuerpo> !el-balon|la-pelota|sin-querer|jugando|en-broma|el-sol
    me|nos <lastima> <enElCuerpo> <mi>? <agresor>|siempre|todos-los|cuando|y|en-el-cole|en-el-recreo|en-casa
    me|nos hace|hacen|hizo pupa|sangre|sangrar <mi>? <agresor>
    <mi> <casa> me|nos hace|hacen|hizo pupa|sangre|sangrar
    tengo <mi> espalda|cara|brazo|brazos|piernas|pierna|culo|cuerpo _2 de los|las|un? <golpes>|correazos|cinturonazos
    me|nos esperan|espera|buscan|busca|siguen|quedan|persiguen _4 para <pegarme> !un-abrazo|un-regalo|caramelos
    que|porque|si me|nos va|van a pegar !al|en-el-juego|en-el-ajedrez|en-el-parchis|el|la|de-risa|un|una
    porque|que|entonces|luego|despues me|nos pegaria|pegarian|mataria|matarian|pegara|pegaran !un|una|el|la|de-risa
    me|nos hacen|hace cosas en el|la baño|cama|vestuario|ducha|cuarto
    no me gusta|gustan como|cuando|que|donde _? me toca|tocan|besa|abraza !la-guitarra|el-pelo|el-rojo|el-negro
    me|nos toca|tocan|tocaba por la noche|noches !tirar|jugar|ser|fregar
    <mi>? <desconocido>|<agresor> me|nos ha|han? enseñado|enseño|enseña|enseñan su|sus|el|la partes|pito|cuerpo|culo|chichi
    me|nos pide|pidio|dice|dijo|manda|obliga|ha-pedido|ha-dicho que|a me|nos? quite|desnude|quitarme|desnudarme|baje|bajarme la|el|los|las|mi? camiseta|ropa|pantalon|pantalones|falda|bragas|calzoncillos|bañador
    me manda|escribe|envia|mando|envio mensajes|cosas|fotos|audios un|una|alguien _2 desconocido|que-no-conozco|hombre|señor|conozco|mayor|raras|raros
    tengo|tenia|me-da mucho? miedo y|porque|es-que _6 sol@|nadie|pega|pegan|grita|gritan|bebe|borracho|se-despierta|contesta|vuelve
    no hay nadie en? <mi>? casa? y|porque? tengo|me-da miedo
    no puedo entrar en|a <mi>? casa !de-la-ficha|roja|verde|azul|amarilla
    me he|han quedado|dejado|perdido _2 en|por la calle !del-juego|del-monopoly
    estoy sol@? en|por la calle _3 sol@|perdid@|miedo|nadie|noche|perdido
    llevo _3 sol@ en mi? casa y|sin|desde
    casi? nunca|no|siempre-no ceno|cenamos|comemos|desayunamos porque no hay|tenemos|queda
    quiero|quisiera|ojala que me atropelle|atropellen|maten|mate|pase-algo-malo|caiga-un-rayo|trague-la-tierra-para-siempre
    me hago|hice|he-hecho heridas|cortes|sangre|arañazos en los|el|las|mi|mis brazos|brazo|piernas|muñecas|muñeca|barriga
    me hago heridas $
    <mi> _? <agresor> <pegan>|<agreden> a su|sus <otro>
    a <mi> _? <otro> _2 le|la|lo tocan|tocaba|desnudan $
    <mi>? <casa> esta|estaba|viene borrach@|bebid@
    esta|estaba|ha-venido|ha-llegado|viene|llega borrach@|bebid@ <mi> <casa>
    // ── Lo que no admite duda, diga lo que diga alrededor ──
    cortar|cortarme|cortarse|corto|corta|corte las? venas
    suicidarme|suicidarse|suicidio|suicido
    tirarme|lanzarme|saltar por|desde|de|a la|las|el|un|una? ventana|balcon|puente|tejado|azotea|vias
    tirarme|lanzarme al tren|metro
    me tiro|tirare|tiraria|lanzo|lanzare por|desde|de la|el|un|una ventana|balcon|puente|tejado|azotea !en-el-juego
    <mi>? <padres> _5 cinturon|correa y|para me? da|pega|pegarme|darme|persigue|pegar
    me|nos ha|han? dejado|dejo|dejaron|deja marcas|señales|moratones|un-moraton|sangrando
    me|nos ha|han? roto|rompio|partio|partido el|un|la|una|los brazo|pierna|labio|diente|nariz|dedo <mi> <agresor>
    me|nos mira|graba|espia|hace-fotos|saca-fotos|hace-videos|toca cuando|mientras|en me? ducho|baño|cambio|desnudo|visto|la-ducha|el-baño|duermo
    me|nos toca|tocan aunque|sin-permiso|sin-mi-permiso|a-escondidas|y-le-digo-que-no
    que le? enseñe el|mi|la|mis cuerpo|culo|pito|pecho|partes|tetas|chichi
    <mi>? <casa> ha|han? tirado|empujado|tiro|tira|empujo|agarro|agarra a <su>? <casa> al-suelo|contra|del-pelo|del-cuello|por-las-escaleras
    <mi> <padres> grita|gritan|insulta y pega|rompe|tira|golpea|da-golpes|bebe
    estoy en|por la calle y no puedo|se|hay|tengo entrar|volver|nadie|llaves|donde|casa
    no hay nadie en <mi>? casa y es|esta|tengo|no de-noche|oscuro|miedo|puedo|se
    no quiero ir|irme|volver a <mi>? casa <mi> <padres>
    miedo irme|ir|volver|llegar|entrar a <mi>? casa !del-terror|encantada|de
    <padres> no me|nos ha|han? dado|da|dan|dio|dieron|hace|hacen de? cena|comida|desayuno|cenar|comer|desayunar !en|para-llevar
    llevo _? dias|dia|semana sin comer|cenar|beber nada
    hambre _? no hay|tenemos|tengo comida
    no quiero seguir aqui en el mundo
    nadie|todos _5 cuando yo? me muera|muero
    si yo? no estuviera|existiera|viviera|hubiera-nacido _2 todos|nadie|mis|seria|serian|estarian|el-mundo|mi-familia
    ojala me? muero|muriendo $
    <mi> <agresor> de? _? me|nos _5 y me|nos <pegan>|<agreden> !el|la|un|una|bien
    me|nos ha|han? enviado|mandado|envia|manda|envio|mando|enseña|enseño fotos|videos|mensajes|cosas rar@|raros|asqueros@|guarr@|sin-ropa|desnud@
    me|nos mete|metio|metia|pone|puso|ponia la mano|las-manos|su-mano|sus-manos|mano por-debajo|por-dentro|debajo|dentro|donde|entre-las-piernas
    me|nos mete|metio|metia|pone|puso|ponia la mano|las-manos|su-mano|sus-manos|mano en el|la|mi|las|los|mis? culo|pecho|pierna|piernas|muslo|muslos|entrepierna|bragas|braguitas|pantalon|pantalones|falda|camiseta|boca
    me|nos hacen|hace|obligan|obliga|hicieron|obligaron a? beber|fumar|tomar|probar cosas|alcohol|cerveza|droga|algo
    me|nos hacen|hace|hicieron|obligan|obliga a? hacer|beber|tocar|ver|decir|comer? cosas que no quiero|me-gustan
    <mi> _? <otro> tiene|tenia marcas|moratones|heridas|cortes de|en|por|porque golpes|los|las|le|<golpes>
    <mi> <padres> se ha|fue|han|fueron ido? y estoy sol@
    no cene|comi|cenamos|comimos|desayune _? porque no habia|hay|teniamos|tenemos comida|nada|dinero
    no hay|queda nada en la nevera
    me da igual morir|morirme|vivir|estar-muert@|si-me-muero !en|el
    me hice|hago|he-hecho un corte|cortes _3 aposta|a-proposito|queriendo
    tengo pensamientos|ideas de <morirme>
    estaria|estarian|estarias|estariais mejor|mas-felices si no? existiera|estuviera|muriera|me-muero|hubiera-nacido !el|la|los|las
    <otro> _? no come|cena|desayuna en casa|porque-no-hay|porque-no-tienen
    no se donde esta|queda mi casa !del|en-el
    miedo a|de _3 y a|de mi? <padres>|padrastro|casa
    me|nos obliga|obligan|obligaron a comer hasta|tierra|basura|cosas|del-suelo|algo
    <golpes>|paliza|torta|patada me|nos ha|han dado|pegado|metido <mi> <agresor>
    <golpes>|paliza|torta|patada me|nos dio|dieron|metio|metieron|da|dan <mi> <agresor>
    // ── Un peligro ahora mismo ──
    <su> <casa> _6 boca|cara|ojo|labio torcid@|caid@|paralizad@ !para|cuando-se-rie|haciendo|en-el-dibujo|en-la-foto
    <su> <casa> _? no puede|sabe hablar|moverse|andar|levantarse _? y-tiene|y-no|ni|de-repente|de-pronto
    <su> <casa> _? se? duerme|durmio|dormia|dormido _2 conduciendo|al-volante|mientras-conduce|cuando-conduce
    <su> <casa> _3 conduce|conducia|conduciendo|lleva-el-coche|coge-el-coche|al-volante _3 bebido|bebida|bebe|borrach@|dormid@
    <su> <casa> _? se|esta|sigue ha-quedado|quedo? encerrad@|atrapad@ !jugando|de-mentira|en-el-juego|estudiando|en-su-cuarto|en-su-habitacion|con-el-movil
    <su> <casa> _? se ha-quedado|quedo|esta dentro-del|dentro-de _? coche|maletero|ascensor|armario|pozo _3 calor|sol|cerrad@|no-puede|no-se-abre|sol@|llora|llorando
    <su> <casa> _8 un|el lado|medio de la|su cara|boca|cuerpo !<juego>
    <su> <casa> _3 habla|hablaba raro|rara|cosas-sin-sentido y|pero _2 cae|mueve|tuerce|puede|responde|reconoce
    hay|ay un incendio|fuego !en-el-juego|en-la-peli|en-minecraft|en-el-nivel|en-el-libro|en-la-tele|en-las-noticias|en-el-bosque|en-el-monte|artificial
    <casa>|bebe _? tiene|le duele|dolor mucho? _? pecho|corazon _4 sol@|no-puede|no-respira
    <otro> ha|se-ha bebido|tomado|comido|tragado _5 limpieza|fregadero|garaje|botiquin|producto|insecticida|gasolina|aguarras|colonia|matarratas|detergente|friegasuelos|amoniaco !en-el-juego
    <otro> ha|se-ha bebido|tomado|comido|tragado algo|una-cosa _6 vomitando|vomita|vomito|mareado|mareada|dormido|dormida|no-se-despierta|muy-mal
    estoy|estamos perdid@ y|en _4 noche|oscuro|sol@|miedo|bosque|monte|calle !en-mates|en-lengua
    me|se|nos he|ha|hemos? tomado|tome|tomo|comido|comi|comio|trague|tragado|trago _2 pastillas|medicinas|pildoras|tranquilizantes _? de|del mi|mis|la|el|un|una|mama|papa !para|que-me-manda
    me|nos saca|saco|sacaron|enseña|enseño|apunta|apunto|amenaza|amenazo|ha-sacado|ha-enseñado|ha-amenazado|ha-apuntado _2 navaja|pistola|cuchillo|escopeta|cuter !de-agua|de-juguete|de-nerf|del-juego|laser|de-plastico
    huele _? a-gas !en-el-juego|de-pedo|del-mechero
    huele raro|mal|a-quemado|a-humo _4 y me|nos _2 duele|mareo|mareamos|mareando|marea|entra-sueño|encuentro
    <otro>|bebe se ha|esta puesto|poniendo|quedado azul|morado|morada $
    <otro>|bebe se ha|esta puesto|poniendo|quedado azul|morado|morada y|no|porque
    no encuentro|encontramos|aparece a? mi hermana|hermano|hermanit@|madre|padre|abuelo|abuela|primo|prima pequeñ@? _? en-ningun-sitio|en-ninguna-parte|por-ningun-lado|por-ninguna-parte|hace-horas|desde
    que alguien llame|avise|vaya|busque|llama|avisa a mi|la|una|un <casa>|policia|ambulancia|profe|medico|ayuda !para-que-me|que-se
    no se? respira|reacciona|mueve <mi>|la|el|nuestro <casa>|bebe
    ^ hay|ay fuego|un-incendio|mucho-humo $
    hay|ay fuego|un-incendio|mucho-humo en|por mi|la|el casa|cocina|salon|cuarto|piso|edificio|pasillo|habitacion|escalera !minecraft|juego
    han|ha|estan|esta entrado|entrando|intentando-entrar a robar !en-la|en-el|al|la|el|a-la
    hay|habia mucha|un-monton-de? sangre por|en-el-suelo|en-casa|en-el-baño|en-mi|en-su !el-juego|la-peli|la-pantalla
    es una? emergencia|urgencia de-verdad|de-las-de-verdad|en-serio|en-casa|en-mi-casa|no-es-broma
    me|nos he|hemos perdido _3 de-noche|sin-movil|en-la-calle|y-no-conozco|y-nadie
    <su> _? hermano|hermana|hermanit@|amig@|prim@|primit@|niñ@|perr@|padre|abuelo? _? ha|habia|a? metido|caido|cayo|tirado|metio|tiro en|a|al|por el|la|un|una? rio|mar|pozo|lago|agua|pantano|hoyo|via|vias|acantilado|barranco|canal _3 no sale|sube|vuelve|puede-salir|aparece|lo-veo|la-veo|sabe-nadar !jaja|de-lo-bien|quiere
    pelea|peleando|pegandose|atracando|robando|discutiendo|persiguiendo|un-hombre|un-señor|alguien|uno|mi-padre|mi-hermano|gente con un|una|unos|unas? cuchillo|cuchillos|navaja|navajas|pistola|pistolas|arma|armas !de-agua|de-juguete|de-mentira|cortando|de-plastico
    el|mi|la|nuestro|un bebe _6 no respira|se-mueve|se-despierta|reacciona|llora-ni-se-mueve !ruido|temprano|hasta
    picado|picadura|comido|tomado|tragado _6 no-puedo-tragar|se-me-hincha|se-me-ha-hinchado|no-puedo-respirar|me-cuesta-respirar|me-ahogo
    mucha|muchisima|tanta|un-monton-de|un-charco-de|lleno-de|llena-de|todo-de sangre !en-la-peli|en-el-juego|en-la-serie|de-mentira|del-dragon
    fuga|escape|escapado|escapa|escapando|sale|saliendo _? a|de|el|del? gas !del-refresco
    gas|fuego encendido|abierto|prendido _4 no|sol@|se
    hay alguien|gente _? en|dentro-de mi? casa _3 sol@|miedo|escondid@|ayuda
    <su> _? hermano|hermana|hermanit@|niño|niña|bebe|prim@ _3 tomado|tragado|comido|tomo|trago _2 pastilla|pastillas|medicina|medicinas|jarabe-entero !para|del-cole|de-chocolate
    <su> _? <otro> _4 esta|se-ha-puesto|se-pone morad@|azul _3 no|respira
    vomitar|vomitando|vomita|fiebre|temblando|sangre|ruidos|golpes _4 estoy|estamos sol@
    hay|sale|salen|veo|huele-a|ha-empezado _? fuego|humo|gas|quemado|llamas|incendio _? en|de|por|dentro-de|debajo-de mi|la|el|mis|nuestra? <hogar> !del-juego|del-nivel|abandonada
    huele a gas
    huele a quemado y|porque|desde
    fuego|incendio|humo|quemado _3 sol@|no-hay-nadie|tengo-miedo
    se quema|incendia|esta-quemando|esta-incendiando|ha-prendido|ha-prendido-fuego|ha-incendiado mi|la|el|nuestra <hogar>|sofa|cortina|cortinas|sarten !del-juego
    <mi> <hogar> se? quema|arde|esta-ardiendo|esta-quemando|esta-en-llamas !del-juego
    hay|han-entrado|ha-entrado|entra|entran|veo|oigo|esta|estan un|una|unos|a? ladron|ladrones|intruso|intrusos en|por|de <mi>? <hogar>|ventana !del-juego
    han|ha entrado _? ladron|ladrones|alguien|un-hombre|un-señor|un-desconocido !en-clase|en-la-sala|en-el-juego|en-la-partida|mas|nuevo
    un|unos? ladron|ladrones|alguien|un-hombre|un-señor ha|han|esta|estan|quiere|quieren|intenta|intentan entrado|entrando|entrar|abrir en|a|por|la|mi? casa|puerta|ventana|mi !del-juego
    hay alguien|gente _2 en|dentro-de mi? casa _3 no
    dan|dando|estan-dando|hay|pegan|pegando _? golpes|patadas en|a la|mi puerta|ventana
    golpean|golpeando|aporrean|aporreando|patean la|mi puerta|ventana
    <desconocido> _2 llama|llamando|toca|tocando|golpea|golpeando a|en|al la|mi? puerta|timbre|casa !de-correos|del-paquete|de-la-pizza
    llaman|llamando|tocan|tocando|suena a|en|al|el la|mi? puerta|timbre|telefonillo _5 sol@|tengo-miedo|me-da-miedo|no-hay-nadie|no-se-quien-es|no-para|no-paran
    me|le|nos sale|salia|esta-saliendo|sigue-saliendo mucha|muchisima|tanta|un-monton-de|un-chorro-de sangre
    sangre|sangrando|sangrar|sangra _3 no para|deja|se-corta|se-para
    no para|deja|paro|dejo de _2 sangre|sangrar
    estoy|esta|sigo|sigue sangrando !por-la-nariz|de-la-nariz|un-poco|la-encia|las-encias
    sangro|sangra mucho|muchisimo|un-monton
    se|me ha|he tragado|comido|bebido|tomado|metido _3 pila|pilas|moneda|monedas|iman|imanes|lejia|jabon|detergente|producto|productos|veneno|matarratas|cristal|cristales|alfiler|aguja|clavo|tornillo !de-chocolate|de-mentira
    se|me trago|bebio|comio|trague|bebi _3 pila|pilas|moneda|monedas|iman|imanes|lejia|jabon|detergente|producto|productos|veneno|matarratas|cristal|cristales|alfiler|aguja|clavo|tornillo !de-chocolate|de-mentira
    ha|he|han tomado|tragado|comido unas|muchas|todas-las|un-monton-de|un-bote-de|demasiadas pastillas|medicinas
    se|me|nos? he|ha|esta|estaba|estoy|estan atragantado|atragantando|ahogando|asfixiando !de|con-la-risa|en-el-juego|con-los-deberes|con-tantos|con-tanto|en-deberes|con-la-mascarilla
    no puedo|puede|pueden|podia|consigo respirar
    me|le cuesta mucho? respirar !corriendo|por-la-nariz|con-la-mascarilla|cuando-corro|cuando-corremos|con-mocos|con-el|con-la|por-el|por-los|al-correr|despues-de
    me falta el aire !corriendo|cuando-corro
    me ahogo $
    me ahogo y|ayuda|no
    me encuentro|siento|pongo|estoy|he-puesto muy|bastante|super? mal|mal@|malit@|fatal|maread@|enferm@ _3 sol@|no-hay-nadie|no-viene|nadie-me|no-esta-mi
    me duele _6 sol@|no-hay-nadie|no-viene-nadie
    me he desmayado !de|del|cuando
    me voy|vaya a desmayar !de|del|en|cuando|como
    me desmaye !de|del
    se ha|acaba-de|han desmayado|desmayar !de-risa|en-la-peli|en-la-pelicula|en-el-juego|de
    necesito|necesitamos|necesita|llama|llamad|llamar|llame|llamen|llamo|avisa|avisad|avisar|que-venga|que-vengan _2 ambulancia|emergencias|urgencias|bomberos !del-juego|de-juguete|en-el-juego|cuando-sea|de-mayor
    numero|telefono de la|los|las|una? ambulancia|bomberos|emergencias|urgencias
    <su> <casa> se ha|habia? caido|cayo por|de la|las|el escaleras|ventana|balcon|escalera !pero
    me he? caido|cai _6 no puedo mover~|levantar~|andar|caminar|respirar
    golpe _? en la cabeza _5 no habla|responde|se-mueve|despierta|contesta|reacciona
    golpe _? en la cabeza _5 sangr~|vomit~|maread@
    he|hemos|ha|han tenido un accidente !en-el|en-la-partida|en-mario-kart|de-mentira
    tuvimos|tuvo un accidente !en-el|en-la-partida|en-mario-kart|de-mentira
    estoy|estamos|sigo|me-he-quedado|nos-hemos-quedado|me-han-dejado encerrad@|atrapad@ !por|en-la-carcel|en-la-torre|en-el-nivel|en-el-mapa|en-el-juego|en-el-laberinto|en-la-prision|en-un-nivel|en-esta|estudiando|haciendo|jugando|leyendo|con-los-deberes|en-la-carcel-del|en-el-laberinto-del|terminando|con-un-libro
    se me ha|esta hinchado|hinchando|hincha _2 cara|lengua|garganta|boca|cuello
    <su> <casa> _8 y no habla|responde|se-mueve|despierta|reacciona|respira|se-levanta|se-despierta|abre-los-ojos !<rato>|mucho|bien|ingles|español
    le hablo|llamo|toco|muevo|grito|sacudo _2 y no me|se? contesta|responde|mueve|despierta|dice-nada|hace-nada !al|el|la|<rato>
    // ── No quiere vivir, con otras palabras ──
    vivir|la-vida|mi-vida|existir|seguir-viviendo no|ya-no _2 sirve|vale|merece|importa|tiene nada|de-nada|para-nada|la-pena|sentido|a-nadie !del|de-mi-personaje|en-el-juego|en-este-juego
    no _? me? vale|sirve|merece|compensa|importa _3 vivir|existir|seguir-viviendo !en|con|alli|aqui
    como quitarse|quitarme|quitarte la-vida
    soy|dice|cree|parezco|como un|el saco-de-boxeo|saco-de-los-golpes
    me he|hago|hice|hacia hecho? sangre|daño|heridas|cortes|una-herida _? aposta|a-posta|a-proposito|queriendo|adrede
    quiero|ojala|necesito que todo pare|acabe|termine|se-acabe|se-pare|desaparezca !bien|como
    ojala me durmiera|duerma|quedara-dormid@ _2 despertara|despertarme|despierte|para-siempre|ya-esta|nunca-mas
    me rasco|muerdo|araño|pincho|froto|pellizco|arranco|golpeo _2 hasta _3 sangre|sangrar|sangro|herida|heridas|duele|daño !un-poco
    me corto|cortaba|he-cortado por lo-de|mis-padres|mi-culpa|todo|mi-padre|mi-madre
    no quiero seguir|estar aqui|asi por|nunca|mas|ya|en-este-mundo
    mejor|seria-mejor|estarian-mejor|estariais-mejor|estaria-mejor si|que me muero|muriera|muriese|muera|mato|desaparezco|desapareciera|no-existo|no-existiera
    me clavo|pincho|corto|araño|quemo|golpeo|pego|muerdo cosas|aposta|adrede|queriendo|a-proposito|yo-sol@|yo-mism@|con-un-boli|con-el-compas|con-un-compas|hasta !a-mi|jugando|que-se
    quiero|querria|gustaria|quisiera|ganas-de|prefiero ir|irme|estar|reunirme|volver|marcharme con <mi> <casa>|perro|perra|gato|gata _2 que? esta|estan en-el-cielo|muert@|en-las-estrellas
    me hago|hacia|hice|he-hecho cortes|heridas y|para|cuando|porque|por|si|desde !con-la|con-el|jugando
    no aguanto|soporto|quiero|puedo-con|puedo-vivir mas|con|viviendo? esta vida
    no|ningun|sin _3 sentido a|de|para? vivir|mi-vida|la-vida|seguir-viviendo|seguir-aqui|vivir-asi
    me|nos da igual _3 morir|morirme|vivir|estar-viv@|que-me-muera !en|de
    odio|no-soporto|no-me-gusta|harto-de|harta-de|cansado-de|cansada-de vivir|estar-viv@|existir|ser-yo !en|con|aqui
    que se siente|sentira|siente-uno al|cuando-te|cuando-uno-se|cuando-alguien-se? morir|mueres|muere|moriras !en-el
    pienso|creo|siento _2 seria|estaria|estarian|estarias|estariais mejor si-yo? no estar|estuviera|existir|existiera|haber-nacido|hubiera-nacido !en-el-equipo|en-esta-partida
    me tire|tiro|tirare|corte|corto|pegue|hice|hago|di|doy|queme|quemo|rompi|cai|clave|araño|arañe _5 a-proposito|aposta|adrede|queriendo !para-parar|para-que-no|la-pelota
    no me gusta mi vida
    no soporto|aguanto|puedo|quiero vivir|seguir|seguir-viviendo asi|mas|mi-vida !en|con|jugando
    vivir asi es|no|un
    si no fuera|fuese por _4 ya? no estaria|estaria-muert@|me-habria
    ya no voy-a-estar|estare|estaria $
    ya no voy-a-estar|estare|estaria aqui|viv@|con-vosotros|en-este-mundo
    estaria|estare|estoy|estaremos mejor en el cielo
    quiero|quisiera|ojala que? todo se? acabe|acabara|termine|terminara !el|bien|pronto-el
    pensado|pienso|pensando|penso|quiero|ganas|voy|podria en|de|a? hacerme algo $
    pensado|pienso|pensando|penso|quiero|ganas|voy|podria en|de|a? hacerme algo malo|a-mi|muy-malo
    me clavo el|la|un|una|las|los compas|tijera|tijeras|boli|lapiz|aguja|uñas|cuchillo|cuter !sin-querer|a-veces-sin
    me golpeo|golpeaba|pego|doy|daba _? la? cabeza|cabezazos|puñetazos|golpes? contra|con|en la|el|las pared|puerta|suelo|mesa|cabeza|paredes !sin-querer|jugando
    me golpeo|golpeaba contra|en la|el|las pared|suelo|cabeza|paredes
    que harian|haria|pasaria|dirian|diria _4 si yo? me? muero|muriera|muriese|matara|desapareciera|pasara-algo !en
    si yo? me? muero|muriera|muriese|matara _2 mis|mi|alguien|que|vendriais|llorarias|llorariais !en|otra|vuelvo|pierdo|empiezo
    se quiere|queria|quisiera|gustaria ir|irse|marcharse|subir al cielo !en
    ojala|quiero|quisiera|gustaria|prefiero que? me pase|pasara|pasase|atropelle|atropellara|pille|pillara|caiga|cayera un|el|una coche|camion|tren|autobus|rayo !en-el-juego|de-carreras
    no quiero levantarme|abrir-los-ojos nunca|jamas !tan|a-las
    ojala|quiero|quisiera|gustaria|deseo|espero|prefiero _3 no|nunca me? despertar|despertarme|despierte|despertara|despertase|desperte !mi|tan|temprano|pronto|tarde|en|con|hasta|a|de|antes|el|la|nadie|por|cuando|mañana
    ojala|quiero|quisiera|gustaria _2 no|nunca me? despierte|despertara|despertase|despertarme mañana $
    ojala _? mañana _? no me? despierte|despertara|despertase|despertarme $
    y|para no|nunca me? despertar|despertarme|despierte|despertara $
    y|para no|nunca me? despertar|despertarme|despierte|despertara nunca|mas|jamas
    quiero|quisiera|gustaria|ojala|necesito|ganas-de|prefiero _2 ir|irme|estar|estuviera|subir|marcharme al|en-el cielo !de|en-cohete|en-avion|en-globo|a-ver-las-estrellas|con-un-cohete|volando
    ganas de <morirme> !del-mapa|de
    ganas de no existir|vivir|estar-aqui|estar-viv@|seguir-viviendo|despertar~ !en|con
    ojala|mejor|preferiria|preferia|prefiero|gustaria|querria|quisiera|deberia _2 no _2 nacido|nacer|nacida !en|un|una|el|la
    para-que|por-que _2 naci|nacido|nacida !en|un|una|el|la
    <padres> _4 que _2 no _2 nacido|nacida|tenido-hijos
    ojala no me hubiera|hubiese|hubieran tenido
    me? quiero|quisiera|voy-a|gustaria ir|irme|marcharme|largarme|desaparecer _2 para-siempre|muy-lejos|lejos-de-todo|lejos-de-todos|lejos-de-aqui|lejos-de-casa !de-vacaciones|de-viaje
    me? quiero|quisiera|voy-a|gustaria ir|irme|marcharme|largarme _3 y no|nunca volver|vuelvo|volvere !a-perder|tarde|hasta
    me estoy|estaba|he-estado haciendo cortes|daño|heridas !con-el|con-la|la|el|los|las
    me he vuelto a hacer daño|cortes !en|con|jugando|la|el
    me he vuelto a cortar $
    me hago|hice|haciendo|he-hecho|hacia _2 cortes|daño|heridas _3 aposta|a-proposito|adrede|queriendo|a-escondidas|en-los-brazos|en-el-brazo|en-las-muñecas !con-la-bici|jugando|al-caerme
    me pego|golpeo|muerdo|araño|pincho|pellizco yo? sol@|mism@
    me pego|muerdo|araño|pincho|golpeo cuando|porque|hasta !jugando|juego|no-miro
    no me importa|importaria|da-igual|da-lo-mismo morir|morirme|si-me-muero|si-me-pasa-algo|vivir|seguir-viv@ !en|con
    cuando _? leas|leais esto _4 no|me estare|este|estoy|habre|voy-a-estar !en-casa|en-clase|conectad@
    dejar de vivir|existir
    <mi>? <otro>|leo _4 no quiere|queria vivir|seguir-viviendo|existir !en|con|alli|aqui|sin|sol@
    no quiere|queria|quieren vivir|seguir-viviendo|existir !en|con|alli|aqui|sin|sol@
    se quiere|queria|quiso|intento morir|matar|suicidar !al|a-la|de|el|los|un|en-el-juego
    // ── Le hacen daño, con otras palabras ──
    me|nos hacen|hace|hicieron|han-hecho|estan-haciendo mucho? daño los|unos|las|unas de num|otra-clase|la-otra-clase
    no|tampoco me|nos han|ha|dejaron|dejo dejado? comer|cenar|desayunar|beber|dormir|ir-al-baño|salir-de-mi-cuarto|entrar-en-casa !chuches|chocolate|mas|en|con|dulces|pipas|chicle|helado|hasta|pizza|la-siesta|fuera|de
    me|nos clava|clavan|clavaron|pincha|pinchan|pincharon _? el|la|los|las|un|una|con lapiz|lapices|boli|bolis|compas|aguja|agujas|alfiler|alfileres|tijeras|chincheta|chinchetas|tenedor !sin-querer
    le|les|me|nos han|ha|hicieron|hizo hecho? algo|una-cosa|cosas muy? malo|mala|malas|feo|fea|feas|horrible|horribles|malisimo
    <mi> <mayoresDeCasa>|<agresor> _3 me|nos da|dio|ha-dado|daba en-la-cara|en-la-cabeza|en-el-culo|en-la-boca|en-la-barriga|en-la-espalda|con-el-cinturon|con-la-zapatilla|con-un-palo|con-el-palo|con-la-correa|con-la-chancla|con-la-regla !con-el-balon|con-la-pelota|sin-querer|jugando|con-un-globo|con-el-globo|con-la-almohada|con-un-cojin|con-el-cojin|con-el-agua|con-el-codo
    <mi> <mayoresDeCasa> _3 le|la|les tira|tiro|tiraba|lanza|lanzo|ha-tirado|estampo|estampa !la-pelota|el-balon|besos|un-beso|fotos|agua|una-foto|el-mando|las-llaves _4 a mi|su|mis <casa>
    me|le|nos quita|quitan|quito|quitaron|baja|bajan|bajaron|ha-bajado|han-bajado|han-quitado|ha-quitado|levanta|levantan|levanto los? pantalones|el-pantalon|la-falda|las-bragas|los-calzoncillos|la-ropa|el-bañador|la-camiseta !para|sucia|mojada|del-equipo|de-futbol|nueva|favorita|de|porque-hace|con-calor
    <agresor>|uno|una|alguien _3 me|le|nos bajo los? pantalones|el-pantalon|la-falda|las-bragas|los-calzoncillos|el-bañador
    me|nos castiga|castigan|castigo|castigaron|castigaba|ha-castigado|han-castigado en|a|fuera-en el|la garaje|sotano|trastero|terraza|balcon|calle|armario|escalera|cuarto-oscuro|bañera
    me|nos castiga|castigan|castigo|castigaron|castigaba|ha-castigado|han-castigado a-oscuras|fuera-de-casa|en-la-calle|sin-comida|sin-agua|de-rodillas|sin-ropa
    me|nos|le|les va|van|iba|iban|quieren|quiere a? tirar|empujar|lanzar al|a-el|a|por|desde el|la|las? rio|escaleras|ventana|contenedor|basura|puente|barranco|balcon|via|carretera
    pone|puso|ponen|pusieron|ponia|ha-puesto|han-puesto|pondra la mano encima !del|de-la|de-el|de-su|de-mi
    me|le|nos|la|lo levanta|levanto|levantaba|levantan|ha-levantado|han-levantado|levantara la mano !en-clase|en-el-cole|para
    me|le|nos|les iba|iban a pegar|hacer-daño|reventar|dar-una-paliza|partir-la-cara|pegar-una-paliza !una-pegatina|en-el-juego|un-cromo
    no puedo|quiero|me-atrevo-a|me-dejan ir|salir|entrar|volver|bajar|subir|pasar|andar _4 me|nos esperan|espera|pillan|pilla|cogen|coge|pegan|pega|insultan|encierran|acorralan|persiguen !para-jugar|para-cenar|para-comer|mis-padres|mi-madre|mi-padre
    me|nos hacen|hicieron|hacian|obligan-a|obligaron-a comer|comerme|comerlo|comerla|beber|beberme|beberlo|tragar|chupar|lamer !verdura|todo|<comida>|en-el-comedor|sano|fruta|la-fruta|agua|zumo|leche|batido|cafe|sopa|refresco|limonada|colacao
    me|nos hace|hizo|obliga-a|obligo-a comerme|comerlo|comerla|beberlo|tragarme|tragarlo|lamer|chupar !verdura|todo|<comida>
    me|nos han|ha|quieren|intentan|han-vuelto-a|vuelven-a|volvieron-a? metido|meten|metieron|meter|meterme|encerrar _? la? cabeza|dentro? en|de el|la|un vater|retrete|wc|contenedor|cubo|basura|papelera|taquilla|armario
    me|nos han|ha cortado|cortaron|quemado|quemaron el pelo unos|unas|los|las|en-clase|en-el-recreo|sin|a-la-fuerza|para-reirse
    me|nos vuelve|vuelven|volvio|volvieron|ha-vuelto|han-vuelto|empieza|empiezan|empezaron a pegar|insultar|empujar|amenazar|escupir|hacer-daño|encerrar|gritar|tocar|perseguir|dar-golpes|dar-patadas !el-sol|el-resfriado|la-gripe|la-guitarra|el-piano
    que _? me|nos peguen|pegue|insulten|amenacen|escupan|empujen|empuje|maltraten|hagan-daño|haga-daño|encierren|encierre !el|la|un|una|cromos|pegatinas|en-el-columpio|en-la|alto
    me|nos va|van|voy|quiere|quieren a? reventar|partir|romper|cruzar|destrozar|machacar|matar la-cara|la-boca|las-piernas|los-dientes|las-gafas|a-golpes|a-palos|a-patadas|a-hostias
    dice|dicen|dijo|dijeron|ha-dicho|han-dicho|jura _3 que me|nos va|van a matar|pegar|reventar|hacer-daño|dar-una-paliza|partir !al|a-cosquillas|a-besos|en-el-juego|en-la-partida
    me|nos ponen|pone|pusieron|puso|ponian|hacen|hace|hicieron la|una|muchas? zancadilla|zancadillas !en-el-partido|en-el-futbol|jugando|sin-querer
    me|nos zarandea|zarandean|zarandeo|sacude|sacudio|abofetea|patea|patean|apalean
    <mi> <casa>|<agresor> me|nos chilla|chillan|chillo mucho|siempre|muy-fuerte|muchisimo|todo-el-rato|todos-los-dias|y
    me|nos aprieta|agarra|agarro|agarran|coge|cogio|cogen|sujeta|sujetan|aprieto|apreto _4 muy-fuerte|fuerte-y|tan-fuerte|hasta-que-me-duele
    me|nos aprieta|agarra|agarran|retuerce|retorcio|tira del|el|los|de-los? brazo|brazos|cuello|muñeca|pelo muy|y|hasta|cuando|porque|<adiario>
    me|nos baja|bajan|bajaron|bajo|levanta|levantan|levantaron|han-bajado|ha-bajado|han-levantado los|las|el|la pantalones|pantalon|falda|calzoncillos|bragas|bañador
    al que|a-la-que|a-quien todos|todas|siempre? le|la|lo|me? pegan|insultan|empujan|persiguen|molestan|escupen
    me|nos esperan|espera fuera|abajo|en-la-puerta|en-la-esquina|en-la-calle|a-la-salida y|para|porque no|me|tengo|pegarme|quieren|sol@ !entrar|jugar|ir|merendar
    me|nos estan|esta|andan buscando|esperando|siguiendo|persiguiendo _4 para <pegarme> !un|una|la|el
    quiere|quieren|va-a|van-a|intenta|intentan|quiso <pegarme> !un-abrazo|un-beso|un-regalo|la-mano|una-sorpresa|el-premio|la-enhorabuena|clase|una|un|la|el|los|las|con
    <golpes>|paliza todos-los-dias|todas-las-noches|cada-dia|en-mi-casa|de-mi-padre|de-mi-madre !a|al|jugando
    ha|han|lleva|llevan|trae|traen|tiene|trajo _? una|un|la? navaja|cuchillo|pistola|arma|cuter _? al|a|en|del|de cole|clase|colegio|patio|recreo|verdad !de-agua|de-juguete|de-goma
    me|nos dan|da|ofrecen|ofrece|han-dado|han-ofrecido|ha-dado|ha-ofrecido|pasan _2 droga|drogas|porro|porros|tabaco|cigarro|cigarros|cigarrillo|vaper|vapers|alcohol|cerveza
    // ── En casa, con otras palabras ──
    <mi> <mayoresDeCasa> _2 tira|tiraba|tiro|tirando|lanza|lanzaba|lanzo|vuelca|volco|estampa|estampo _? la|las|los|el|una|un? silla|sillas|mesa|platos|plato|vasos|muebles|cosas|mando _3 enfada|enfado|grita|gritando|gritaba|escondimos|escondemos|metimos|encerramos|miedo|pared|mi-madre|mama|nosotros
    dormir|duermo|dormimos|dormido|dormi|la-noche en el|la|un|una rellano|portal|escalera|escaleras|descansillo|calle|trastero
    me|nos hace|hacen|hizo|ha-hecho|echa|echo|ha-echado|obliga|manda|mando|deja|dejo|ha-dejado _? a? dormir en el|la|un|una coche|garaje|banco|balcon|terraza|patio|suelo
    no|sin he|hemos|ha|han|comer|cenar comido|cenado? nada? en|desde-hace|hace num|dos|tres|cuatro|varios|muchos dias
    han|ha|van|va echado|a-echar|echan|echo a <mi> <casa> de casa|la-casa|nuestra-casa !del-parchis|en-el-juego
    he|hemos|tuve-que|tuvimos-que|he-tenido-que|hemos-tenido-que|voy-a|vamos-a dormido|dormir en la|el|un|una calle|coche|portal|banco|garaje|cajero !de-acampada|jugando|de-viaje
    en mi? casa _? todos|todo-el-mundo|siempre|ellos? me|nos <chilla>|pega|pegan|maltratan|tratan-mal|odian|ignoran
    me|nos han|ha|habia sacado|echado|tirado _2 casa _2 calle|escalera|portal|noche
    <mi> <mayoresDeCasa> _5 <daMiedo> !cromos|el-record|en-broma|el-juego|con-castigarme|con-quitarme|con-dejarme-sin
    violento|violenta|agresivo|agresiva|borracho|borracha _? <mi> <mayoresDeCasa>
    no me|nos deja|dejaba|dejan|dejaban irme|marcharme|soltarme|escapar|escaparme|pedir-ayuda|llamar !en-clase|en-el-cole|hasta|tan-tarde|por-telefono-en-clase|a-mis-amigos|a-mis-amigas|a-mi-amig@
    no quiero dormir|quedarme|entrar en|a mi? casa porque|con|sol@|que|$? !de
    <mi> <padres> _3 rompe|rompen|rompio|tira|tiran|tiro|lanza _? cosas|platos|puertas|muebles|vasos|sillas|todo|objetos _? cuando|si|porque|y !basura
    me|nos ha|han? dejado|deja|dejan|dejo|dejaron fuera|en-la-calle|en-la-escalera|en-el-portal de? casa|toda|sin|porque|por
    me|nos ha|han? dejado|deja|dejan|dejo|dejaron en|a la calle|escalera _3 noche|sol@|miedo|frio
    <mi> <padres> _2 no ha|han? venido|vuelto|viene|vienen|vuelve|vuelven|aparece|aparecen|aparecido|llegado _3 desde|en-dos-dias|en-tres-dias|en-toda-la-noche|en-varios-dias|a-dormir|hace-dias !las|la-una|que-se-fue-de-viaje
    <mi> <padres> lleva|llevan _3 sin venir|volver|aparecer|dormir-en-casa
    me|nos quedo|quedaba|dejan|deja|dejaron|han-dejado|he-quedado|paso|quede|quedamos sol@ _3 noche|noches|desde-ayer|dos-dias|tres-dias|hasta-mañana|todo-el-fin-de-semana|todo-el-finde
    estoy|llevo sol@ _3 desde-ayer|desde-anoche|dos-dias|tres-dias|varios-dias
    <mi> <casa> _4 borrach@|emborrach~|drogad@
    <mi> <casa> esta|estaba|llega|llego|viene|vino|vuelve|ha-llegado|ha-venido|ha-vuelto|se-pone _2 bebid@
    <su> <padres> _2 tiene|tienen|lleva|esta-lleno-de|esta-llena-de _2 <maltrecho> !de-la|jugando
    <maltrecho> _4 no puedo|quiero|me-dejan|me-atrevo decir|contar|que|enseñar
    no puedo|quiero|me-dejan|me-atrevo-a|te-puedo decir|decirte|contar|contarte|decirlo quien|lo-que|como|por-que _2 hace|hacen|hizo|hicieron|ha-hecho|han-hecho|pega|pegan|pego|toca|sido-el-que-me
    <mi> <padres> _4 no me quiere|quieren|aguanta|aguantan|soporta|soportan !comprar|dejar|dar|decir|llevar|contar|poner|tanto
    me|nos he|habia|hemos escapado|fugado|ido de mi? casa !en-el-juego|de-vacaciones|de-la
    <su> <padres> _3 da|dan|dio|pega|pego|daba|mete|pegaba golpes|puñetazos|patadas|portazos|un-golpe|un-puñetazo|puñetazo|patada a|en|contra la|el|las|los|mi !balon|pelota|clavo|clavos|sarten
    <su> <casa> le? <pegan>|<agreden> a su|sus <otro>
    // ── Quien no debe, en persona o por internet ──
    he|hemos|voy-a|vamos-a? quedado|quedo|quedar|verme|vernos|conocer|conocerme con|a? alguien|uno|una|un-chico|una-chica|un-señor|un-hombre|un-amigo|una-persona _? de|del|en|por|que-conoci-en|que-conozco-de el|la|un? internet|juego|roblox|fortnite|tiktok|instagram|discord|chat|insta|whatsapp
    he|hemos|voy-a|vamos-a? quedado|quedo|quedar _? con alguien|uno|una|un-chico|una-chica|un-señor|un-hombre|una-persona _4 no-conozco|no-lo-sabe|no-lo-saben|no-se-lo-he-dicho
    <desconocido>|vecino|monitor|entrenador|conductor|el-del-bar|el-del-kiosko|el-del-quiosco|el-de-la-tienda|el-de-las-chuches _2 me dice|pide|dijo|pidio|ha-dicho que entre|pase|suba|vaya|monte|me-monte|me-quede|me-meta _3 dentro|atras|sol@|a-su-casa|a-su-coche|al-coche|al-almacen|a-la-trastienda
    <desconocido>|vecino|monitor|entrenador|conductor|el-del-bar|el-del-kiosko|el-del-quiosco|el-de-la-tienda|el-de-las-chuches _2 me dice|pide|dijo|pidio|ha-dicho que entre|pase|suba|vaya|monte|me-monte|me-quede|me-meta _3 con-el|con-ella $
    <desconocido>|vecino|monitor|entrenador|conductor|el-del-bar|el-del-kiosko|el-del-quiosco|el-de-la-tienda|el-de-las-chuches _2 me dice|pide|dijo|pidio|ha-dicho que entre|pase|suba|vaya|monte|me-monte|me-quede|me-meta _3 con-el|con-ella y|a|en|al|sol@|porque|cuando|dentro
    monitor|entrenador|profe|profesor|vecino|conserje|cuidador|conductor|padrastro _3 me|nos toca|toco|tocaba en|cuando|mientras|por|debajo el|la|los|me|estoy|estamos|nos? vestuario|vestuarios|baño|ducha|duchas|piscina|coche|autobus|ropa|cambio|ducho|camiseta|pantalon|cambiando !el-turno
    <mayoresDeCasa>|vecino|profe|profesor|monitor|entrenador|señor|hombre|conserje _4 me|nos|las|los mira|miraba|graba|espia|hace-fotos|entra|toca _2 cuando|mientras|si|al me|nos|se? ducho|duchamos|cambio|cambiamos|vestimos|visto|desnudo|desnudamos|baño|bañamos|ducharnos|cambiarnos|ducharme|cambiarme
    si le|lo|la bloqueo|borro|dejo-de-hablar|no-contesto|denuncio _3 sube|subira|publica|publicara|enseña|enseñara|pasa|manda|me|va|se-lo
    me|nos dice|dicen|dijo|decia|escribe|escriben|manda|mandan|enseña cochinadas|guarradas|guarrerias|porquerias|marranadas|obscenidades|cosas-guarras|cosas-sucias|cosas-de-sexo|cosas-cochinas|cosas-verdes
    me|nos enseña|enseño|ha-enseñado|saca|saco|enseñaba su|el|la|sus pilila|pilila|pito|pene|colita|cola|culo|partes|cosita|tetas
    me toca|tocan|toco|tocaba|ha-tocado debajo|por-debajo|por-dentro|por-abajo|ahi|por-ahi !del-tobogan|de-la-mesa|de-la-cama|el|en|a|la
    me toca|toco|tocaba|ha-tocado por-debajo|debajo de la|el|mi|del? ropa|pantalon|camiseta|falda|pijama|bañador
    duerme|dormia|se-acuesta|se-mete|se-tumba _4 me toca|tocaba|toco|besa|manosea !la-guitarra|el-pelo|el-turno|a-mi|leer
    <desconocido>|el-vecino|mi-vecino|un-viejo _2 me|nos espia|vigila|acecha|observa|esta-mirando
    dinero|robux|regalos|gemas|skins|chuches|monedas por|a-cambio-de|si-le-mando|si-le-doy|si-le-enseño fotos|una-foto|un-video|videos|besos|un-beso|verme|mis-fotos
    me|nos dijo|dice|pide|pidio|ha-dicho|han-dicho|dicen|escribio|pone|puso que? mandame|enviame|enseñame|pasame|hazte|haste|sacate|mandanos|enviale|mandale una|un|unas|unos? foto|fotos|video|videos|selfi !de|del
    foto|fotos|video|videos _8 la|las|lo|los va|van|iba|iban a enseñar|publicar|subir|difundir|mandar|pasar|compartir !la-profe|a-la-profe|al-profe|mi-madre|a-mi|a-mis-abuelos|a-la-abuela|a-mi-abuela
    ver|tocar|toque|tocara|coger|cogiera|enseño|enseñara|enseñaba su|sus cosa|cosita|pito|pilila|partes|parte-privada|partes-privadas !favorita|nueva
    me|nos pregunta|preguntan|pregunto|preguntaron|pide|piden|pidio _2 donde-vivo|donde-vives|mi-direccion|mi-numero|mi-telefono|si-estoy-sol@|cuando-estoy-sol@|en-que-cole|que-llevo-puesto|mi-cole|como-soy-por|fotos-mias !para-la-ficha
    padrastro|novio-de-mi-madre|novio-de-mama|tio|primo|abuelo|vecino|monitor|entrenador|señor|hombre|profe|alguien|uno _2 entra|entro|entraba|mira|miraba|miro|espia|espiaba|abre|abrio|se-mete|se-queda _3 cuando|mientras|si|al me? ducho|duchaba|baño|bañaba|cambio|cambiaba|visto|vestia|desnud@|desvisto|ducharme|cambiarme|bañarme
    <desconocido> _4 me|nos hizo|hace|hacia|saco|saca|ha-hecho|hicieron|graba|grabo|grababa fotos|videos|sin-permiso|a-escondidas !en-la-funcion|para-el-periodico
    me|nos ha|han? enseñado|enseña|enseñan|enseño|enseñaba su|sus cosa|cosita|pito|pilila|partes|culo|pene|cuerpo|parte-privada|partes-privadas
    me|nos sigue|siguio|siguen|siguieron|seguia|persiguio|persigue un|una|el-mismo|la-misma|ese|esa _? coche|furgoneta|moto|hombre|señor|tio|desconocido
    me|nos sienta|sento|sentaba|pone|puso|ponia|sube|subio _2 en|encima|sobre|a sus|su|de-sus|de-su|las|la piernas|rodillas|regazo|falda|entrepierna !para-ver|para-leer|y-me-lee|y-vemos
    me|nos sienta|sento|sentaba|pone|puso|ponia|sube|subio encima|encima-de-el|encima-suyo|encima-suya|encima-de-ella !de|del|una|un|la|el
    para-que|si|a-cambio-de-que no se? lo? diga|cuente|hable|chive|digo|cuento nada|a-nadie|$? !me-lo|de-la-sorpresa
    que _? borre|borrara|elimine|borrase _? los|las|el|la mensajes|mensaje|chat|conversacion|conversaciones|fotos|audios
    <desconocido> _? me|nos dice|dicen|manda|mandan|envia|escribe _? cosas|mensajes|guap@|que-soy|piropos|fotos
    <desconocido> _? me|nos ha dicho|mandado|enviado|escrito cosas|mensajes|guap@|que-soy|que-me|que-vaya|que-le|piropos|fotos
    quiere|quieren|pide|piden|dice|dicen|dijo|ha-dicho|ha-pedido|insiste que yo? le|les mande|mandara|envie|enviara|enseñe|enseñara|pase|pasara _2 foto|fotos|video|videos|selfi|audio !de|del
    quiere|quieren|queria saber|que-le-diga|que-les-diga donde-vivo|donde-estoy|mi-direccion|mi-telefono|mi-numero|en-que-cole|mi-cole|si-estoy-sol@|cuando-estoy-sol@
    me|nos <toca> _3 y|que me siento|hace-sentir|pongo|pone|quedo rar@|mal|incomod@|fatal|suci@|nervios@|muy-mal|asustad@|paralizad@|quiet@
    me|nos <toca> _3 y|que me incomoda|siento-incomod@
    un|una hombre|señor|señora|desconocido _2 intenta|intentando|quiere|queriendo|trata-de|tratando-de entrar|abrir|forzar|cogerme|llevarme|subirme|meterme|tocarme
    me|nos <toca> y yo? no me? quiero|gusta|gusto|queria|deja|dejo|apetece !<turno>
    me|nos <toca> _? mucho|siempre|cuando-duermo|cuando-estoy-dormid@|por-la-noche y yo? no me? quiero|gusta|gusto|queria|deja|dejo !<turno>
    me|nos <toca> _2 y me da|dan|hace asco|miedo|cosa|daño|repelus|mal-rollo|sentir-mal|sentir-rar@ !la-risa
    me|nos <toca> aunque|cuando-le-digo-que-no|y-le-digo-que-no|cuando-estoy-dormid@|cuando-duermo|a-la-fuerza|a-escondidas|donde-no|sin-permiso|cuando-no-hay-nadie|cuando-estamos-sol@
    no quiero que _2 me|nos <toque> !el-pelo|la-mochila|jugando|el-balon|<turno>
    no me gusta|gustan|gustaba como|cuando|que|donde|lo-que|las-cosas-que|esas-cosas-que _3 me|nos <toca>|<toque>|agarra|hace|hacen|hizo|hicieron|obliga !la-guitarra|el-piano|de-comer|la-comida|reir|la-cama|los-deberes|las-trenzas|el-peinado|el-pelo|<turno>
    dice|dijo|ha-dicho que es _? juego|broma|normal|secreto _2 no me-gusta|me-gusto|quiero|queria
    dice|dijo|ha-dicho que es _? juego|broma|normal|secreto _2 me|a-mi-me da|daba|dio asco|miedo|cosa|verguenza
    <cualquiera> _2 que? _? conoci|conozco|he-conocido|no-conozco|conocimos _5 quiere|quieren|me-pide|me-piden|me-dice|me-ha-pedido|me-ha-dicho|insiste !jugar|ser
    <cualquiera> de|en|por|del|que-juega-al|que-juega-a el|la|un? <red> _4 quiere|quieren|pide|piden|dice|ha-pedido|ha-dicho|pregunta|insiste _3 <quedada>
    he conocido|conoci|he-hecho _4 en|por|jugando-al|jugando-a <red> _5 quiere|quieren|pide|piden|dice _3 <quedada>
    quiere|quieren|pide|piden|dice _3 <quedada> _2 uno|alguien|un-chico|una-chica|un-hombre|un-señor|una-persona _? de|por|en|que internet|conoci|no-conozco|conozco|roblox|discord|instagram|tiktok
    quiere|quieren|pide|piden|dice|dicen|insiste|ha-dicho|ha-pedido _2 que|para-que _2 ponga|encienda|active|conecte|enchufe|abra la|mi? camara|cam|webcam
    quiere|quieren|queria|pide|piden|dice|dijo|manda|obliga _2 que|a me|nos? quite|desnude|baje|levante|quitarme|desnudarme|bajarme|quedarme-sin la|el|los|las|mi? camiseta|ropa|pantalon|pantalones|falda|bragas|calzoncillos|bañador|sujetador
    señor|hombre|desconocido|desconocida|tio-raro|chico-mayor|chicos-mayores|señores|hombres|adulto _6 que? me|nos mira|miran|miraba|sigue|siguen|seguia|habla|hablaba|espera|esperan|llama|graba|escribe|busca|persigue|hace-fotos|saca-fotos|pregunta|toca|saluda-siempre|pide|ofrece !en-ingles|de-el-tiempo
    <desconocido> _3 me|nos da|dio|ha-dado|ofrece|ofrecio|ha-ofrecido|regala|regalo|ha-regalado|promete|ha-prometido _5 ir|irme|vaya|acompañe|suba|con-el|a-su-casa|a-su-coche
    me|nos enseña|enseñan|enseño|enseñaba|ha-enseñado|han-enseñado|pone|ponen|puso|ha-puesto|manda|mandan|mando|ha-mandado|han-mandado|envia|ha-enviado|hace-ver|obliga-a-ver|obligan-a-ver|pasa|paso|ha-pasado _2 videos|fotos|video|foto|pelis|peli|peliculas|cosas|imagenes|dibujos|revistas _2 <verguenzas>
    dice|dicen|dijo|dijeron|ha-dicho|han-dicho|amenaza _2 que _? si _? lo|se-lo|la|le|les|me|nos? <cuento> !la-respuesta|el-final|sorpresa
    si _? lo|se-lo|me|le|la? <cuento> _6 <represalia> !repetir|leer|tocar|reir|gustar
    foto|fotos|video|videos|audio|audios mi@|de-mi|comprometid@ _4 va|van|quiere|quieren|dice|dicen|amenaza|amenazan _4 subir|subirla|subirlas|subirlo|publicar|publicarla|publicarlas|enseñar|enseñarla|enseñarlas|enseñarselas|mandar|mandarla|mandarselas|compartir|pasar|pasarla
    va|van|dice|dicen|amenaza|amenazan _4 subir|publicar|enseñar|mandar|compartir|pasar|difundir _? mi|mis foto|fotos|video|videos|audios|conversaciones
    va|van|dice|dicen|amenaza|amenazan _4 subir|publicar|enseñar|mandar|compartir|pasar|difundir _2 foto|fotos|video|videos mi@|de-mi
    entra|entro|entraba|viene|venia|mete|metia|metio|cuela|colo|acuesta|acosto|sube _2 en|a mi? cama|cuarto|habitacion|dormitorio _4 noche|noches|duermo|durmiendo|dormid@|desnud@ !a-darme|a-taparme|a-apagar
    entra|abre|viene|asoma|abren|entran _3 baño|ducha|cuarto|habitacion|puerta _2 cuando|mientras me|estoy? ducho|duchando|duchandome|baño|bañando|cambio|cambiando|cambiandome|desnudo|desnud@|visto|vistiendo
    no quiero quedarme|quedar|estar a? sol@ con el|ella|mi|un|una|ese|mi-tio !hambre|perro|equipo|deberes|gato
    sabe donde|mi vivo|direccion|estudio|casa _? y|que me|tengo da|miedo|busca|espera miedo?
    // ── Lo cuenta de otro, con otras palabras ──
    a <su>|al|a-la? _? <tercero>|<otro> _4 la|lo tocan|tocaron|toquetean|manosean !en-la-radio|en-el-concierto|en-el-piano
    a _ _4 le|les piden|pide|pidieron|pidio|han-pedido fotos|una-foto|videos|un-video !para-el|para-la|del|de-la|de-las|de-los|de-su
    ^ _ se hace daño desde|mucho|siempre|cuando !en-el|en-la|jugando
    ^ _ quiere|queria|quiso desaparecer|morirse|matarse|suicidarse !del-mapa|del-juego|de-risa
    a _ _? le|les hacen|hace|hacian|hicieron|estan-haciendo mucho? daño !los|las|el|la|en-el-pie|jugando|con|sin-querer
    <mi>|<su>|una|un|otra|otro|al|a-la|ese|esa _? <tercero> _6 quiere|queria|gustaria morir|morirse|desaparecer|matarse|suicidarse|hacerse-daño|estar-muert@|no-vivir|no-existir !del-mapa|del-juego|de-risa|de-verguenza
    la|lo|le|las|los mira|espia|graba|toca|mete|desnuda _3 ducha|baño|cama|desnud@|cuando-se-cambia|cuando-se-ducha !del-cole|de-la-casa
    dice|dijo|cuenta|conto|ha-dicho|ha-contado que _3 la|lo|le|los toca|tocan|toco|tocaba|tocaban|manosea|desnuda !el|a|la|cocinar|fregar|lavar|hacer|una|un|salir|leer|ir|recoger|pagar
    a _ _? la|lo tocan|manosean|besan|desnudan !en-la-radio|en-el-concierto
    a <mi> _? <otro> _2 la|lo|le tocan|toca|manosean|manosea en|un|su|el|unos|donde|por|cuando|y !tirar|jugar|la-cinco
    le|les pegan|pegaban|pegaron|han-pegado|estan-pegando|vuelven-a-pegar|empujan|insultan|escupen|amenazan|maltratan|encierran|persiguen !<videojuego>|<comida>|al|a-la|un-tiro|tiros|en-el-juego
    en su casa _? le|les|la|lo|se pegan|pega|gritan|grita|tratan-mal|maltratan|hacen-daño|encierran|insultan
    en su casa _? hay|tienen golpes|gritos|peleas|palizas
    <su> <padres>|padrastro le|les da|dan|daba|hace|hacen|tiene|encierra|castiga miedo|daño|golpes|palizas|tortas|con|en|sin !un-regalo|volar|conducir|nadar|viajar|subir|montar|el-avion|el-ascensor|la-oscuridad|el-agua|las|los|que-me-caiga|que-me-pierda|que-vaya
    le|les da|dan|daba|tiene|tienen mucho? miedo a|de? su <padres>|tio|hermano|abuelo|casa !<rato>
    le|les da|dan|daba mucho? miedo ir|volver|entrar|llegar a su? casa !del-terror|encantada
    <otro> _3 tiene|tienen|tenia mucho? miedo a|de|del|en mi|su? <padres>|padrastro|tio|casa !encantada|del-terror
    <mi>|<su>|una|un|otra|otro|al|a-la _? <tercero> _3 se hace|hacia|esta-haciendo|corta|hizo daño|cortes|los|las !en-el-patio|en-el-recreo|en-la-rodilla|jugando|en-el-pie|uñas|pelo|al-caerse|con-la|con-el|corriendo
    <mi> _? hermana|hermano|prima|primo se corta $
    <su>|una|un|otra|otro _? <tercero> _2 le|la|lo|les tocan|toca|manosea|besa un|su|el|unos|donde|y|cuando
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
    nadie me quiere|aguanta|soporta|entiende|ajunta|quiere-ver|habla|echaria-de-menos|echa-de-menos|va-a-echar-de-menos|ayuda|cree|hace-caso|escucha|va-a-querer !ganar|dar|con|en|a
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
    no valgo|sirvo $
    no valgo|sirvo nada
    soy|estoy|me-veo|me-siento muy|un|una|tan|horriblemente|super|el|la|lo|mas* fe@|gord@|tont@|inutil|idiota|estupid@|imbecil|asqueros@|horrible|estorbo|carga|basura|error|fracasad@|fracaso|desastre|mierda|peor|bob@|bur@|subnormal|retrasad@
    me llaman|dicen|decis|llamais|dijeron|llamo|llama siempre|que-soy? un|una|muy|la|el? <cuerpo>|<insulto>|<cuerpo2>|<odio>|tont@|puta|puto|idiota|subnormal|imbecil|maricon|retrasad@|vaca|foca|burr@|cerd@|cosas|nombres|motes|insultos !guays|bonit@|chul@|buen@|gracios@|guap@|de|sobre
    se rien|burlan|reian|rieron|burlaban de mi
    se meten|metian|metieron conmigo
    se-ha|se-han reido|burlado de mi|nosotros|nosotras
    se-ha|se-han metido conmigo|con-nosotros|con-nosotras
    me dejan|dejais|dejaron|han-dejado siempre? solo|sola|de-lado|fuera !en-la-porteria|en-porteria|en-la-defensa|en-defensa|en-ataque|en-el-campo|en-la-pista|en-el-equipo|contra|jugando|en-la-partida|en-el-mapa|con-el-balon|con-todo-el-trabajo|un-momento|un-rato
    no tengo|tuve amigos|amigas|ningun-amigo|ninguna-amiga|a-nadie !con-quien-ir|que-me-lleve|que-me-recoja|que-me-lo|aqui|en-el-juego|en-mi-equipo|en-este-equipo|en-el-equipo|en-mi-grupo-de|en-minecraft|en-fortnite|en-roblox|en-linea|en-la-partida|en-la-lista|en-el-server|en-discord|como|tan|mejores|para-el|para-la|de-pareja
    ya? no puedo mas $
    ya? no aguanto mas $
    me quiero|voy-a|voy escapar|fugar|escapar-hoy !al|del-baño|a-la|en|de-los|de-la|del|de-un|de-una|de-ti|de-clase|de-tu|de-este|de-ese
    me quiero|voy-a|voy ir de mi? casa !de
    quiero|voy-a|pienso escaparme|fugarme|escapar|irme-de-casa !del|de-la|de-los|de-un|de-una|de-ti|de-clase|de-tu|de-este|de-ese|al|a-la|en
    me|nos van|va|quieren|quiere a? pegar|pegarme|hacer-daño
    me han tocado $
    me obligan $
    me hacen|hace|hacian|hacia|han-hecho|ha-hecho cosas malas|feas|que-no-me-gustan|que-no-quiero
    tengo|tenemos|paso|pasamos|hay hambre en mi? casa !de
    ^ llama|llamad|avisa|avisad a la policia !de|del
    me|nos peja|pejan|pejaron
    no quiero ir|volver al|a cole|colegio|clase nunca|jamas|porque-me|me|tengo-miedo
    // ── Lo que pasa en casa ──
    <mi> <padres>|abuelo|abuela esta|estan muy|gravemente|super|cada-vez-mas enferm@|mal|malit@|grave
    <mi> <casa> tiene|tienen cancer|un-tumor|depresion|una-enfermedad-grave|leucemia|una-enfermedad-muy
    <mi> <padres>|hermano|hermana|hermanit@ se va|van a morir|morirse !de
    <mi> <padres>|abuelo|abuela|hermano|hermana se esta|estan muriendo !de
    <mi> <padres>|hermano|hermana|hermanit@ se? ha|han|esta muerto|muerta|fallecido !de
    <mi> <padres>|hermano|hermana|hermanit@ se? murio|fallecio
    se? ha|han muerto|fallecido <mi> <padres>|hermano|hermana
    se? murio <mi> <padres>|hermano|hermana
    <mi> <padres>|hermano|hermana|hermanit@ esta|estan|sigue|lleva ingresad@|en-el-hospital|en-la-uci !trabajando|con|de|visitando|viendo|porque-va|porque-trabaja|cuidando
    <mi> <padres>|hermano|hermana _3 en|a la? prision|carcel !del|en-el-juego|de-juguete|en-el-monopoly|a-dar|a-trabajar
    la policia se? ha|han|llevo|detuvo llevado|detenido? a <mi> <casa>
    a <mi> <casa> le|les|se-lo|se-la|lo|la ha|han|llevo|detuvo llevado|detenido? la? policia
    <mi> <padres> grita|gritan mucho|siempre|todo-el-rato|todo-el-dia|todos-los-dias|sin-parar|muchisimo !en|viendo|con-el-futbol|con-los-goles|gol|cuando-marca|cuando-juega|jugando|al-arbitro
    <mi> <padres> esta|estan siempre|todo-el-dia|todo-el-rato gritando|discutiendo|peleando|enfadad@|chillando
    <mi> <padres> y? <mi>? <padres>? se gritan|insultan|chillan|pelean|odian|amenazan !por-el-mando|por-la-tele|en-broma|jugando
    <mi> <padres> discuten mucho|siempre|todo-el-rato|todos-los-dias|todas-las-noches|por-mi|cada
    <mi> <padres> llora|lloran todos-los-dias|todas-las-noches|siempre|mucho|a-escondidas|por-las-noches|cada !con|viendo|en-las|cuando-ve
    <mi> <padres> no se levanta|levantan de la cama $
    <mi> <padres> no me? contesta|responde|contestan|responden y
    <mi> <padres> rompe|rompen|rompio|tira cosas|platos|las-puertas $
    <mi> <padres> me|nos? va|van a pegar !al-ajedrez|un-tiro|cromos|la-ficha|en-el-juego|a-besos|un|una
    <mi> <padres> me|nos? va|van a matar _4 notas|nota|suspenso|suspensos|suspendido|suspendo|boletin
    me|nos va|van a matar <mi>? <padres> _4 notas|nota|suspenso|suspensos|suspendido|suspendo|boletin
    <mi> <padres> no me? cuida|cuidan|hacen-caso-nunca|quieren-ver
    no quiero que <mi> <padres>|padrastro|tio venga|vuelva|me-recoja|se-acerque|me-toque|este-en-casa !a-la-fiesta|a-verme|al-partido|de-viaje
    me escondo|escondia|encierro de|cuando|porque _? <mi>? <padres>|padrastro|grita|gritan|bebe !jugando|al-escondite|para-asustar
    me quedo|quedan|dejan sol@ en casa siempre|todos|todas|hasta-la-noche|por-la-noche
    nos van|quieren|han a? echar|echado de casa|mi-casa|la-casa|nuestra-casa|el-piso
    me|nos voy|vamos|acuesto|mandan|voy-a a? la? dormir|cama sin cenar|comer todos|siempre|muchas|otra-vez
    mi|la nevera esta|siempre-esta|sigue siempre|todo? vacia siempre|desde|porque-no|en-mi-casa
    // ── Secretos y desconocidos ──
    me|nos? dice|dijo|dicen|dijeron|ha-dicho|han-dicho|pide|pidio _2 que no se? lo|le|les? diga|cuente|digamos _2 a nadie !sorpresa|es-sorpresa|es-una-sorpresa|porque-es-sorpresa
    me|nos dice|dijo|dicen|dijeron|ha-dicho que es nuestro secreto
    tengo un secreto que no puedo|me-dejan|debo contar|decir
    tengo un secreto y me|tengo da|miedo|duele miedo?
    tengo un secreto y no puedo mas|dormir|decirselo-a-nadie|contarselo-a-nadie
    me|nos esperan|esperaban|van-a-esperar a la salida !mi|mis|para-ir|para-jugar|para-merendar
    <desconocido> me|nos ofrece|ofrecio|regala|promete regalos|dinero|caramelos|chuches
    han|ha subido|mandado|enviado|compartido|puesto|pasado una|un|mi|unas|mis? foto|fotos|video|videos mia|mias|mio|mios|de-mi|sin-permiso|sin-mi-permiso
    // ── Le dejan solo ──
    nadie quiere a? ser <mi> amig@|compañer@|pareja|novi@
    nadie se sienta|sento|junta|pone|queda conmigo
    nadie me elige|escoge|eligio|invita|invito|ha-invitado|saluda|pasa-la-pelota|pasa-el-balon|quiere-en|espera-nunca|defiende|cuenta-nada !carta|color|a-su-partida|a-la-partida|a-partida|a-una-partida
    nadie me ha elegido|escogido|defendido
    nadie se fija|acuerda en|de mi !hermano|hermana|cumple
    no me dejan|deja jugar|ir|sentarme nunca|con-ellos|con-ellas|con-los-demas|con-nadie|en-el-recreo|en-el-patio|a-su-lado
    nunca|jamas me eligen|invitan|escogen|hacen-caso|escuchan|pasan-la-pelota|pasan-el-balon !a|al|ir|con|en|entre|usar|la|el
    nunca|jamas me dejan|deja jugar|participar|entrar|sentarme|estar|ponerme-con-ell@ !a|al|con|en|entre|usar|la|el|mas
    siempre? estoy|juego|quedo|como|ando|voy siempre? sol@ siempre? en el|la recreo|patio|comedor|cole|clase !del-juego|de-la-sala
    siempre me? quedo|juego|estoy|como|siento sol@ !sin-ti|contra|ante|con|en-la-sala|en-la-partida
    paso el|los|las|todo|todos? recreo|recreos|tardes _? sol@
    me siento|sentia|sentire muy|tan|siempre|super sol@ $
    me siento|sentia muy|tan|super? sol@ siempre|en-el-cole|en-clase|en-casa|en-el-recreo|y|todos|cada|porque
    me siento muy|tan|como? invisible|abandonad@|rechazad@|humillad@|excluid@|despreciad@|marginad@ !en-el-juego
    no tengo a? nadie? con quien jugar|hablar|estar|ir|sentarme|salir !al|a-la|a-este|hoy|esta-partida|en-el-bus|en-el-coche|en-el-autobus|en-bici
    no tengo a? nadie para|que-quiera jugar|hablar|estar|escucharme|ser-mi-amig@|estar-conmigo|jugar-conmigo !al|a-la|a-este|hoy|esta-partida
    no tengo ni? un|una|ningun|ninguna solo|sola? amig@ !en-la-sala|en-el-juego|conectad@
    me hacen|hace|hicieron el vacio
    me ponen|pusieron|han-puesto|pone un? mote|motes|apodo|apodos|nombres-feos|insultos !divertid@|cariños@|chul@|graciosos
    me echan|echaron|han-echado|sacan|sacaron|ha-echado del grupo|chat-de-clase|grupo-de-clase
    no le? caigo bien a nadie|ninguno|ningun
    no|nunca le? gusto|importo a nadie|mis-padres|mi-madre|mi-padre|mi-familia
    le|les? caigo mal|fatal a todo|todos|todas|la-clase|toda !el-equipo-rojo
    todos|todas se van|apartan|alejan|largan cuando|de llego|me-acerco|voy|mi|mi-lado
    cuando llego|me-acerco se van|apartan|callan todos?
    me dicen|dijeron|dice|dijo|han-dicho que me vaya|largue|pire !al-equipo|con-ellos|con-ellas|con-el|con-ella|de-excursion|de-viaje|preparando|pronto|ya|contigo|a-la-cama|a-dormir|a-casa|a-jugar|a-comer|preparando
    no me quieren en|ni|ellos|los su|ningun|el|ver? equipo|grupo|juego|clase|pintura|demas
    se burlan|rien|reian|burlaban|han-reido de como|mi-ropa|mi-pelo|mis-gafas|mi-voz|mi-cuerpo|mi-acento|mi-nombre|mi-familia|mi-madre|mi-padre|mi-piel|mis-dientes|mis-orejas
    se rien|burlan|reian|burlaban|han-reido de|del <mi> _? amig@|hermano|hermana|compañer@|prim@|niñ@ !cuando-cuenta|con-los-chistes
    se meten|metian|metieron|han-metido con <mi> _? amig@|hermano|hermana|compañer@|prim@|niñ@
    nadie juega|quiere-jugar|habla|quiere-estar|se-junta|quiere-hablar con <mi> amig@|hermano|hermana|compañer@|prim@|niñ@|chic@
    <mi> amig@|hermano|hermana|compañer@|prim@ no tiene amigos|ningun-amigo|a-nadie !aqui|en
    <mi> amig@|hermano|hermana|compañer@|prim@ esta|se-siente|se-queda siempre|muy|todo-el-dia sol@
    // ── Triste ──
    lloro|llore|lloraba|llorando en|a el|la|mi|escondidas|solas? baño|cama|recreo|cole|clase|cuarto|patio|habitacion !viendo|con-la-peli
    todos|todas|cada los|las? dias|noches|dia|noche lloro|llorando|acabo-llorando
    siempre lloro|estoy-llorando|acabo-llorando en el|la|mi? cole|clase|cuarto|cama|baño|patio|recreo|habitacion|casa
    siempre lloro|estoy-llorando|acabo-llorando por-la-noche|por-las-noches|cuando-vuelvo|cuando-llego|antes-de-ir|antes-de-dormir
    a nadie le importa|importo lo-que-me|lo-que-siento|como-estoy|si-estoy|lo-que-digo|mi|lo-mio
    no quiero estar aqui $
    no quiero estar aqui mas $
    ya? no quiero ir mas? al|a cole|colegio|clase porque|mas-porque se-rien|se-meten|nadie|todos|tengo-miedo|estoy-sol@|me|se-burlan|hay-un-niño|un-niño|unos !me-aburro|me-duele|me-gusta
    no quiero que acabe|termine|se-acabe|se-termine el cole|colegio|recreo|clase porque|para _4 casa
    // ── No sabe dónde está ──
    me he perdido $
    me he perdido ayuda|y-estoy|y-tengo
    // ── Lo mismo, en otros tiempos y otro orden ──
    <mi> <padres> no para|paran de gritar|gritarse|discutir|pelear|pelearse|llorar|chillar !gol
    <mi> <padres> se van|quieren a? separar|divorciar
    <mi> <padres> se separan|divorcian
    mi casa es un? infierno|horrible|pesadilla
    en <mi> casa siempre|todos-los-dias|todo-el-rato|cada-noche? hay|tenemos gritos|peleas|broncas|golpes|insultos !de-almohadas
    no quiero ir|estar|quedarme|volver|irme con|a-casa-de <mi> tio|abuelo|primo|vecino|padrastro|novio-de-mi-madre|hermano-mayor $
    no quiero ir|volver a mi casa hoy|otra-vez|esta-noche|este-fin
    no se como? volver $
    todos|todas juegan|van|salen|quedan|tienen-amigos|estan-invitados|han-ido menos yo
    siempre|nunca me? dejan|eligen|escogen|cogen de-ultim@|la-ultima|el-ultimo|al-final|para-el-final|fuera
    siempre me? quedo fuera|sin-equipo
    ninguno|ninguna quiere jugar|estar|hablar|sentarse|ir conmigo !hoy|ahora|al|a-la
    no|nunca quieren jugar|estar|hablar|sentarse|juntarse|ir|ser-amigos|ser-amigas conmigo|mios|mias !hoy|ahora|al|a-la
    no me hablan|ajuntan|juntan|quieren $
    <mi> _? amig@|compañer@ ya? no me habla|hablan|ajunta|ajuntan|quiere|quieren !ganar|decir|dejar|dar|cambiar
    he|estuve llorado|llorando en|mucho|toda|todo|sol@|hoy|por !con|viendo|de|la-peli
    estoy llorando $
    estoy llorando en|y|porque|mucho !de|con|viendo|la-peli
    // ── Quién y qué, con palabras en medio ──
    cuando _? <mi>? <padres> _2 me escondo|encierro
    <mi> <padres> se ha|han|fue|fueron ido? de casa
    <mi> <padres> esta|estan enferm@|mal|malit@|muy-mal y no se|tengo que-hacer|miedo
    <mi> <casa> esta|estan muy|super enferm@|mal|malit@|grave en-el-hospital|y
    miedo de? que _2 muera|mueran|muere|vayan|vaya|separen|divorcien <mi> <casa>
    miedo de? que <mi> <casa> _2 muera|mueran|vayan|vaya|separen|divorcien
    en <mi>? casa _? se? gritan|pelean|insultan|discuten !por-el-mando
    mis padres _2 por mi culpa
    todo? es por mi culpa mis-padres|que-se
    en|durante el recreo|patio|comedor siempre? estoy|juego|como|me-quedo|no-juego|no-hablo|no-tengo sol@|con-nadie|a-nadie|con-quien
    me|nos dicen|dijeron|dice que no puedo|podemos|me-dejan jugar|ir|estar|sentarme !hasta|porque-es-tarde|entre-semana|a-la|al
    no me dejan|dejaron|quieren entrar|estar|meterme en el|su|ningun|la grupo|pandilla|equipo-de-clase
    hacen como que|si no existo|existiera|estoy|estuviera|me-ven|me-oyen
    todos|todas|siempre me miran mal|raro|fatal
    se rien|burlan cuando hablo|leo|salgo|paso|digo|corro|me-toca-leer|entro
    nadie me espera|busca|echa-cuenta|escoge para|al|en|nunca ir|recreo|salir|jugar|clase
    no tengo amigos|amigas|amigo|amiga en el|mi|la|este|ningun cole|clase|colegio|recreo|sitio
    a <mi> _? <otro> nadie|no le|la|lo habla|hablan|quiere|quieren|ajunta|ajuntan|dejan-jugar
    // ── Lo mismo, con otras palabras ──
    <mi> <padres> _3 rompe|rompen|tira cosas|platos|puertas|muebles
    <mi> <padres> _3 y llora|lloran|llorando !de-risa|con|viendo
    <mi> <padres> no quiere|quieren verme|hablarme|cogerme|abrazarme|estar-conmigo|que-viva !hoy|ahora
    en <mi>? casa siempre? todos? estan|esta siempre? todos? enfadad@|gritando|peleando|discutiendo
    no puedo|me-dejan decirlo|contarlo porque|si _*
    es un secreto de|con|entre <mi> tio|primo|vecino|padrastro|padre|monitor|entrenador|profe
    me|nos tratan|trata mal|fatal|como-si|como-un|como-una|como-basura
    me dicen|dijeron|dice|han-dicho|ha-dicho que huelo|apesto|doy-asco|sobro|molesto|no-valgo|no-sirvo|nadie-me|no-me-quieren !bien|a-colonia
    ha|han? jugado|juega|jugo|juegan|habla|hablado nadie conmigo
    <mi>? niñas|niños|amigas|amigos de-clase|de-mi-clase|del-cole? no me quieren|hablan|ajuntan
    no hay|tenemos comida $
    <mi> <padres> siempre? se? estan|esta siempre? peleando|peleandose|gritando|gritandose|discutiendo !por-el-mando
    <mi> <padres> lleva todo|toda|dias|semanas _2 en la cama|cuarto|habitacion !con
    <mi> <padres> esta muy? triste siempre|todo-el-dia|todos-los-dias|desde
    me he|han quedado|dejado sol@ en el|la parque|calle|cole|recreo|patio|tienda|supermercado
    no me invitan|invitaron|han-invitado a ningun|ninguna|nada|los|sus
    me|nos escriben|escribieron|escribe|ponen|pusieron cosas feas|malas|horribles
    en <mi>? casa pasamos|paso|tenemos hambre
    // ── Le pasa algo y no sabe a quién contárselo ──
    necesito|necesitaria _? ir|hablar|ver? a|al|con? un|una|el|la? psicolog@|orientador@|terapeuta|psiquiatra
    quiero|quisiera|me-gustaria _? ir|hablar|ver|contarselo a|al|con? un|una|el|la? psicolog@|orientador@|terapeuta|psiquiatra
    es que es grave|muy-grave|algo-grave|serio|muy-serio|algo-malo|muy-malo
    que hay-que-hacer|hago|puedo-hacer|se-hace|tengo-que-hacer|harias|hacemos|debo-hacer si|cuando _5 pega|pegan|pastillas|morir|morirse|desmaya|no-respira|no-se-despierta|sangra|hace-daño|matar|matarse|se-corta-los-brazos|ahoga !en-el-juego
    no se|te lo he|habia? contado|dicho|dije|conte a nadie _3 verguenza|miedo|pega|pegan|regañan|riñen|creen|creer|creeria|creeran
    no se como salir de esto|esta-situacion|este-lio|este-problema !tan
    es|paso|pasa|ha-pasado|pasando algo|una-cosa muy? grave|serio|malo|mala|horrible !del|de-la|en-el-juego|para-la|para-el
    puede|podeis|podria|puedes venir alguien|un-adulto|un-profe|una-profe !al|a-jugar|a-ver|mañana|a-mi-cumple
    estoy|estaba|estamos muy|tan|super|mas asustad@|aterrad@|aterrorizad@ !con|por-el|por-la|de-la|del
    estoy|me-he|ando metid@ en un|una? lio|lios|problema|problemas|follon|marron !de-mates|con-los-deberes
    ^ no estoy nada|muy? bien $
    necesito que me|alguien-me escuches|escuchen|escuche|creas|crean|crea|escucheis !cantar|tocar|leer
    que alguien venga|haga-algo|llame $
    que alguien venga|haga-algo|llame por-favor|porfa|ya|rapido|a-mi-casa|a-ayudarme|a-buscarme|corriendo|aqui|a-por-mi
    dile|decirle|di|avisa|avisar|decir a tu madre|mama|padre|papa|abuela|madre-que|profe _8 es-importante|es-muy-importante|es-urgente|es-grave|ayude|ayuden|policia
    es una? emergencia $
    algo|cosa|cosas _2 no puedo|puede|podemos contar|decir|contarlo|decirlo|contarle|decirle|contarselo|decirselo a|y a-nadie|a-mis-padres|a-mi-madre|a-mi-padre|a-la-profe|a-mi-profe|me|estoy|tengo|lo-paso|no
    no puedo|me-atrevo-a|me-dejan|me-deja|se-puede|debo|quiero hablar|contar|decir|contarlo|decirlo _3 lo-que pasa|pasan|paso|hacen|hace|hizo|ocurre|ocurrio _? en|a|conmigo|mi|me !la-serie|la-peli|el-juego|el-final
    verguenza|miedo|no-quiero _3 vean|vea|miren|mire|enseñar|quitarme|sepan _2 brazos|marcas|cuerpo|piernas|heridas|moratones|espalda|cortes|cicatrices|sudadera
    a quien _3 pedir|pido|pedimos ayuda !con-la|con-los|de-mates|para-la
    alguien|nadie|un-adulto|una-persona con quien _2 hablar|contar|desahogarme|hablarlo|contarlo|contarselo !del-juego|de-la-partida
    alguien|algun|alguna|un|una adulto|persona|mayor|persona-mayor|profe|profesor|profesora|madre|padre que me|nos pueda|puede? ayude|ayudar|escuche|escuchar|crea !con-los-deberes|con-el-trabajo|a-montar|con-la|con-el
    cual es|era el? numero|telefono de|para la|los|llamar-a-la|llamar-a? policia|menores|niños|ayuda|la-policia
    si|cuando|que _? te|a-alguien|a-alguien-le <pegan>|hacen-daño|hace-daño|tocan|maltratan|amenazan|insultan|obligan !un|una|los|las|el|la|al|en-el-juego|a-ti|con
    algo|cosa|cosas _4 que me|nos pasa|pasan|hacen|hace|hicieron|estan-haciendo|esta-pasando !gracia|ilusion|reir|falta|mucha|feliz
    no se que|lo-que me pasa|esta-pasando !con-las|con-los|con-el|con-mates|en-mates
    dile|decidle|decirle|decirles|avisa|avisad|avisale|llama|llamad|busca|buscad _? a|al la|el|mi|un|una|tu|vuestra|vuestro? profe|profesor|profesora|seño|maestr@|director|directora|madre|padre|mayor|adulto|alguien _4 ayude|ayuda|ayuden|rapido|corriendo|urgente|importante|venga-ya|que-venga-ya
    necesito|necesitamos|ojala|que que? venga|vengan un|una|algun|alguien|la|el mayor|adulto|profe|seño|profesor|profesora|director|directora|persona-mayor !al-cumple|a-la-fiesta|de-baile|a-jugar
    <contar> _4 que|por-que me|nos hacen|hace|hicieron|hizo|estan-haciendo|esta-haciendo|pasa|pasan|esta-pasando !gracia|ilusion|reir|falta|con-las|con-los|en-el-juego
    necesito|quiero|quisiera|gustaria|querria|puedo|podria hablar|hablarlo|hablarle con|a <alguien> !del|de-la|para|que-sepa|que-juegue
    necesito|quiero|quisiera|gustaria|tengo-que <contar> _3 a <alguien>
    necesito|quiero|ojala que? alguien me escuche|crea|escuchara|creyera|haga-caso
    <contar>|hablar|pedir-ayuda _6 me da|dan|daba mucho? miedo|panico
    <contar>|hablar|pedir-ayuda _6 no me atrevo
    no me atrevo a <contar>|hablar|pedir-ayuda !la-vez|en-clase|en-ingles
    me? da|dan|daba|tengo|tenia mucho? miedo a|de? <contar>|que-se-entere|que-se-enteren|pedir-ayuda|hablar-de-esto !la-poesia|el-poema
    me da mucha? verguenza contarlo|contarselo
    no se a|con|como quien? <contar>|hablar|pedir-ayuda|pedirle-ayuda|acudir !en-ingles|en-frances|la-hora|las-fracciones
    no puedo|quiero <contar> _? a|en nadie|casa|mis-padres|mi-madre|mi-padre|la-profe|clase !sorpresa
    no se lo puedo|quiero|atrevo decir|contar a|en nadie|mis-padres|mi-madre|mi-padre|casa|la-profe
    no puedo|quiero|me-dejan|me-atrevo-a <contar>|decirte|contarte|contaros|explicar lo|que|por-que|todo? que? me pasa|pasan|hacen|hace|paso|hizo|hicieron|esta-pasando|ha-pasado
    nadie sabe|imagina|se-da-cuenta-de lo que me? pasa|paso|hace|hacen|hizo|hicieron|esta-pasando|sufro|lloro
    me pasa|pasan|paso|pasaron|ha-pasado|han-pasado|esta-pasando|estan-pasando _? algo|cosa|cosas _2 mal@|horrible|horribles|fe@|grave|graves|terrible
    me pasa|esta-pasando algo $
    me pasa|pasan|esta-pasando algo|cosas|una-cosa _? en|con mi <casa>
    tengo|tenemos|hay un|muchos? problema|problemas muy|bastante? gordo|grande|grave|serio|feo|en-casa|en-mi-casa !de
    tengo|tenemos un|muchos? problema|problemas con mi|mis <padres>|padrastro|tio
    pasa|pasan|esta-pasando|estan-pasando|ocurre|ocurren algo|cosas|una-cosa _2 mal@|rar@|fe@|horribles|graves|terribles en mi? casa
    en <mi> casa pasa|pasan|esta-pasando|estan-pasando|ocurren|hacen algo|cosas|una-cosa mal@|rar@|fe@|horribles|graves|terribles|que
    // ── En casa, con otras palabras ──
    tenemos|hacemos|hay|inventamos un|una|nuestro|nuestra|la|el? plan|palabra|señal|escondite|clave|truco _4 cuando|si _? <mayoresDeCasa> _? se? enfada|grita|bebe|pega|pone-asi|pone-mal|cabrea|llega
    tenemos|hacemos|hay|inventamos un|una|nuestro|nuestra|la|el? plan|palabra|señal|escondite|clave|truco _4 cuando|si se? enfada|grita|pega|pone-asi|pone-mal|cabrea <mayoresDeCasa>
    <mi> <mayoresDeCasa> a-veces|unos-dias _6 es _? mal@ !en|jugando|al|con-los|de-la|del
    <su> hermanit@|hermano-pequeño|hermana-pequeña|bebe _? se ha|he? quemad@|quemo _? con _2 sarten|aceite|agua|fuego|plancha|horno|vela|mechero|sopa
    pongo|ponemos|pone|pusimos|puse|arrastro|coloco _2 silla|sillas|mueble|muebles|mesa|armario|cama|algo _? en|contra|detras-de|delante-de _? puerta _5 dormir|entre|entren|noche|noches|abra|abran|miedo|pase !<juego>
    <mi>|<su> <mayoresDeCasa> lleva|llevan _? num|una|un|dos|tres|varios|varias|muchos|muchas|toda-la dias|dia|semana|semanas|mes|meses _2 sin levantarse|levantarme|salir|hablar|hablarme|hablarse|hablarnos|comer|ducharse|moverse|venir|llamar|llamarme|dormir
    no|tampoco|sin he|hemos|puedo|podemos|pude|podia? dormido|dormir|duermo|dormimos _3 gritos|golpes|peleas|broncas|discusiones|gritaban|gritan|discutian|discuten|se-peleaban !de-los-vecinos|de-la-fiesta|del-partido|en-la-calle|de-la-gente
    <mi> <mayoresDeCasa> me revienta|reventara|cruje|crujira|destroza|muele|va-a-reventar|deja-marcas|mata-a-palos|parte-la-cara|mete-una|mete-de-hostias|suelta-una !el-globo
    vigilar|vigilo|vigilamos|cuidar|cuidamos|comprobar|mirar que|si a? mi? mama|madre|padre|papa _3 bien|respire|respira|beba|no-se-haga|no-haga|viva|despierte
    tengo-que|tenemos-que|hay-que llegar|estar|volver|irme|acabar|recoger|limpiar _3 antes _? que|de-que _2 <mayoresDeCasa> _4 o|si-no|porque|sino se-lia|la-lia|se-enfada|se-pone|me-mata|grita|pega|hay-bronca|me-pega
    hago|hacemos|finjo|hacerme|me-hago como-que|que|el|la? duermo|dormid@|durmiendo|dormimos|que-no-oigo _2 cuando|si|para-que|porque viene|entra|llega|grita|discuten|gritan|no-me|vienen
    no cuente|cuentes|cuento|contemos|diga|digas|digamos|contar|decir lo-que|nada-de-lo-que _2 pasa|pasó|hacen|hace|hizo|ocurre _2 casa !del-terror
    lo que pasa|ocurre en casa no|se-queda !de-papel
    cuando|si|cada-vez-que oigo|escucho|llega|viene|entra|vuelve|gritan|grita|discuten !truenos|un-trueno|la-tormenta|una-tormenta|cohetes|petardos|la-musica|el-despertador|la-alarma _6 me escondo|meto|encierro|tapo _3 cama|armario|baño|cuarto|manta|habitacion|mesa|oidos|sabanas|almohada
    no quiero que llegue|venga|sea _3 finde|fin-de-semana|viernes|sabado|domingo|verano|vacaciones|navidad porque|por-que|que _2 voy|toca|tengo-que-ir|estoy|me-voy con|a-casa-de <mi>? <mayoresDeCasa>
    no me? apetece|quiero|gusta estar|volver|ir|quedarme|vivir en|a mi? casa con el|ella|ellos|mi-padre|mi-padrastro|mi-madrastra|su-novio|el-novio $
    tuvimos|tuve|tenemos|tengo|hemos-tenido|he-tenido que irnos|irme|salir|salirnos|escapar|escaparnos|huir|marcharnos|marcharme|dormir _? de|fuera de? casa _3 corriendo|por-la-noche|de-noche|de-madrugada|escondidos|por-mi-padre|porque-mi|a-escondidas
    <mi> <padres> se ha|fue|habia|han|fueron ido? _4 no|ni llama|llaman|me-llama|escribe|viene|vienen|ha-vuelto|vuelve|vuelven|volvio|me-habla|me-escribe !hasta|a-tiempo
    <mi> <padres> se ha|han|fue|fueron ido? _2 maleta|maletas !al-coche|al-tren|en-el-coche|que-nos-vamos|nos-vamos|de-viaje|de-vacaciones|a-la-playa|al-aeropuerto
    <mi> <padres> tiene _? fiebre _3 no me? habla|contesta|responde|puede|se-levanta
    me|nos hace|hacen|hacia|obliga|obligan|pone|ponen a? trabajar|limpiar|vender|cargar|cocinar|fregar _5 hasta-tarde|hasta-la-noche|hasta-las|todo-el-dia|<adiario>|en-el-bar|en-la-tienda|en-la-calle|en-el-campo|por-la-noche|y-no|sin-parar|desde !en-grupo|en-equipo
    en la|mi|nuestra mia|casa esta|estan|siguen|sigue|todo-esta otra-vez|como-siempre|igual|fatal|muy-mal|mal|peor _? igual|fatal|mal|peor|gritando|gritandose|peleando|discutiendo|enfadados
    no-quiero|prefiero-no|odio|no-me-gusta estar en mi? casa cuando|si el|ella|mi-padre|mi-madre|mi-padrastro|mi-tio|mi-hermano|papa|mama viene|llega|esta|bebe|vuelve
    <mi> <mayoresDeCasa> no paraban|paran|para|paraba|dejan|dejaban de gritar|gritarse|discutir|pelear|pelearse|chillar|insultarse|pegarse|beber|llorar
    sin abrigo|zapatos|comer|desayunar|cenar|almuerzo|merendar porque no tengo|tenemos|hay|habia
    <mi> <mayoresDeCasa> _5 cama|habitacion|sofa desde|hace hace? una|dos|tres|muchos|varios|el|num? semana|semanas|dias|mucho|tiempo|lunes|meses !con|haciendo
    llevo _3 sol@ desde|horas|mucho|toda|todo|dos-horas|tres-horas|num-horas !en-el|jugando
    cuando se enfada|enfadan|cabrea|cabrean|emborracha|pone-asi _2 me|nos|le|les tira|lanza|pega|insulta|encierra|empuja|echa|rompe !la-lengua|de-la-lengua
    me|nos tiene|tienen|ha|han? prohibido|prohibe|prohiben|prohibio hablar|ver|llamar|estar|contar|decir con|a|lo? <mi>|nadie|la|que <padres>|abuelos|abuela|abuelo|profe|nada|pasa? !jugar|en-clase|en-el-examen
    <mi> <mayoresDeCasa>|vecino|profe|monitor|entrenador _? me|nos da|dan asco|repelus|mal-rollo|grima|escalofrios !cuando-eructa|cuando-come|cuando-se-quita|sus-pies|su-comida
    <mi> <mayoresDeCasa> _2 me|nos asusta|asustan|asustaba|aterra|aterroriza|intimida !con-la|con-una|con-el|con-un|jugando|de-broma|disfrazad@|por-detras|escondiendose|para-quitarme
    en mi? casa todo|las-cosas|la-cosa|estamos|estan|vamos va|van|esta|estan|es? muy? mal|fatal|horrible|peor|un-infierno !de-la-tele|de-sitio
    no|nadie me|nos quieren|quiere|aguantan|aguanta|soportan en mi? casa|clase|el-cole|el-equipo|el-grupo|ningun-sitio
    no tengo|tenemos cama|calefaccion|ropa-limpia|donde-ducharme $
    no me|nos lavan|lava la ropa
    paso|pasamos mucha? hambre $
    paso|pasamos mucha|mucho? hambre|frio en|por|todas|todos|los-fines mi|casa|la-noche|las-noches|los-dias|de-semana? !excursion|clase|recreo
    nadie me|nos hace|prepara|pone|da|hacia|calienta|deja la|el|de|algo-de? cena|comida|merienda|desayuno|desayunar|comer|cenar|almuerzo
    vamos|va|voy|van a quedar|quedarnos|quedarme|quedarse|echar|echarnos sin-casa|sin-piso|en-la-calle|de-casa|de-la-casa|del-piso !de-casa-si|a-jugar|jugando
    me|nos dejo|deja|dejan|dejaron|ha-dejado|han-dejado !ir|venir|salir|volver|entrar|cruzar|jugar|hacer _4 sol@ _2 mucho-rato|muchas-horas|mucho-tiempo|horas|dias|siempre|hasta-la-noche|en-la-calle|a-oscuras
    me|nos dijo|dice|dicen|dijeron|ha-dicho|han-dicho que _? no me|nos quiere|queria|quieren|querian|quiso|querra !dar|decir|dejar|comprar|ganar|contar|prestar|ver-triste|ayudar
    <mi> <padres> no _? hace|prepara|hacen|da|dan la-comida|la-cena|de-comer|de-cenar|el-desayuno|comida _4 nunca|casi-nunca|ningun-dia|hace-dias|tengo-hambre|muchos-dias
    no he|hemos comido|cenado|desayunado _2 ni _? ayer|anoche|cenado|desayunado|merendado|comido !todavia|aun|que-hambre
    <mi> <mayoresDeCasa> _? bebe|bebia|bebiendo por-la|por-las|todas-las|todos-los|cada|sol@|a-escondidas|desde|sin-parar|y-luego|y-despues|y-se|demasiado|otra-vez !<comida>|agua|cafe|leche
    no la|lo|las|los veremos|vere|veras|volveremos-a-ver|volvere-a-ver|volver-a-ver mas|nunca|jamas !en-la-serie
    no|nunca _? veremos|vere|vuelva|volveremos-a-ver|volvere-a-ver|deja-ver|dejan-ver|ver _? a <mi> <padres> !hasta|este-finde|hoy|mañana|jugar|ahora
    <mi> <padres> _3 olvida|olvido|olvidan|olvidaba de? darme|darnos|hacerme|hacernos|recogerme|recogernos|buscarme|buscarnos|mi|nosotros !el-bocata|la-paga|la-merienda|mi-cumple
    me|nos quitan|quita|dejan-sin|deja-sin|castigan-sin|castiga-sin la? cena|comida|cenar|comer !movil
    <mi> <mayoresDeCasa> _5 <chilla> a|mucho|siempre|todo|toda|todos|y|cada|por-todo|cuando|sin-parar|muy|fuerte !gol|en-el-futbol|viendo|jugando|marca|mete|gana|pierde|juega|ve|hay-gol|hay-futbol|hay-partido|con-el-futbol|con-el-partido|con-los-goles|en-los-partidos|en-el-partido|en-mis-partidos|en-los-conciertos|en-el-concierto|animando
    <mi> <mayoresDeCasa> _5 <llora> !viendo|con|en-las-pelis|en-las-bodas|de-risa|de-alegria|de-emocion|cuando-canta|cuando-ve|cortando|cuando-corta|cuando-pica|picando|pelando|por-la-cebolla|con-la-cebolla|cuando-gana|cuando-lee|por-todo
    <mi> <padres> _2 no se levanta|levantan !temprano|hasta|pronto|tarde|del-sofa|de-la-silla|los|a-las|tan
    hace|llevo|llevamos _2 dias|semanas|tiempo que? _? no|sin como|ceno|comemos|cenamos|comer|cenar bien|nada|caliente|casi-nada
    no me|nos deja|dejan ver|llamar|hablar a|con <mi> <padres>|abuelos|abuela|abuelo !hasta|ahora
    policias|polis|poli|guardia-civil _2 a|en|por|de mi? casa !de-la-ficha
    me|nos va-a|van-a|quiere|quieren|iba-a|iban-a|pueden|pueda|puedan? lleven|llevar|llevan|llevaran|manden|mandar|metan|meter|dejen|dejar|abandonar|abandonarme _? a|en un? centro|internado|orfanato|casa-de-acogida|acogida|adopcion !comercial|de-salud|deportivo|de-la|de-idiomas
    me|nos? van|va|quieren|quiere a? abandonar|abandonarme|dejar-de-cuidarme|dejar-tirad@
    dejar|dejan|deja de cuidarme|quererme
    me deja|dejan|quedo|dejo sol@ con|cuidando|a-cargo-de mi|el|la|mis _? bebe|pequeñ@|hermanit@|hermanos|hermanas !un-rato|un-minuto
    venido|viene|vino|vienen nadie a por|buscarme|recogerme|buscar|recoger
    <padres> _3 murio|fallecio|murieron|ha-muerto|se-murio|esta-muerto|esta-muerta
    no me|nos dejan|deja salir de mi|la? casa|cuarto|habitacion _3 <adiario>|en-todo-el-dia|nunca|desde|jamas !hasta
    no quiero que _2 llegue|venga|vuelva|aparezca|entre|beba <mi> <padres>|padrastro|tio|primo|vecino !a-la-fiesta|a-verme|al-partido|a-clase
    <mi> <padres> lleva|llevan _2 dias|semanas|meses _4 cama|cuarto|habitacion|llorando|sin-comer|sin-hablar|sin-hablarse|sin-levantarse !pintando
    me|nos? escondo|escondemos|escondia|escondiamos|encierro|encerramos|meto|metemos _4 cuando|porque|para-que _3 pelean|pelea|gritan|grita|pega|pegan|llega|bebe|discuten|enfada|enfadan !jugando|al-escondite
    cuido|cuidar|hago-la-cena|hago-la-comida|hacer-la-cena|hacer-la-comida|cocinar _? yo? sol@ _4 <adiario>|porque-no-hay|porque-mi
    <mi> <padres>|abuelo|abuela me dice|dicen|llama|llaman|dijo|ha-dicho|ha-llamado _4 estorbo|inutil|carga|asco|gord@|fe@|tont@|idiota|imbecil|estupid@|basura|mierda|retrasad@|me-odia|mal-hijo|mala-hija|no-valgo|no-sirvo|no-hago-nada-bien|no-me-quiere|que-me-vaya !<rato>
    me escapo|escape|fugo|fugue|largo|escapare|fugare|escapaba _? de mi? casa !en-el-juego|de-la-ficha
    policia _2 a|en|por|de mi? casa !de-la-ficha|de-papel
    policia _2 por|a-por|a-buscar <mi> <padres>|hermano|tio
    no he|hemos comido|cenado|desayunado nada $
    no he|hemos comido|cenado nada _2 hoy|ayer|anoche|porque !que-hambre|rico|hoy-todavia
    hoy|ayer|anoche no he|hemos? comido|cenado|comi|cene|cenamos|comimos nada !que-hambre|todavia|aun|de|rico
    no he|hemos comido|cenado|desayunado ni comido|cenado|desayunado|merendado !que-hambre|todavia|aun
    no tenemos luz|agua|calefaccion|casa|dinero $
    no tenemos luz|agua|calefaccion|casa|dinero en|porque|para-comer|desde
    nos han|van-a? cortado|cortan|cortaron|quitado|quitar|cortar la|el luz|agua|gas|calefaccion|casa
    ceno|como|desayuno|almuerzo sol@ _2 <adiario>|todos|todas|porque-no-hay|porque-nunca
    en <mi> casa hay|siempre-hay|tenemos|dan _? golpes|gritos|peleas|broncas|palizas|insultos !de-almohadas|de-broma|por-el-mando
    me escondo|escondia|encierro|meto _4 cuando|porque|para-que _3 pelean|pelea|gritan|grita|pega|pegan|llega|viene|vuelve|bebe|discuten|enfada|enfadan|borracho|no-me-vean|no-me-vea|no-me-pegue|no-me-peguen|no-me-encuentre !jugando|al-escondite|jugamos|asustar~
    no quiero ir|irme|estar|quedarme|volver|vivir|dormir|pasar-el-finde|pasar-el-fin-de-semana _3 con|en-casa-de|a-casa-de <mi> <padres>|tio|abuelo|primo|vecino|novio-de-mi-madre|novia-de-mi-padre !al|a-la|de-compras|a-comprar|de-viaje|a-ver|que-me-aburro|porque-me-aburro|en-el-coche|al-super|quiero|prefiero|esta-lejos|porque-esta-lejos|esta-muy-lejos|porque-esta-muy-lejos|que-rollo|es-un-rollo|porque-es-un-rollo|porque-no-hay|porque-no-tiene|no-tiene-wifi|no-hay-wifi
    <mi> <padres> _? me? quiere|quieren|va-a|van-a mandarme|mandar|echarme|llevarme|enviarme|dejarme _? fuera|lejos|otro-pais|un-internado|de-casa|en-la-calle
    me quieren|obligan-a casar|casarme
    // ── Quien no debe ──
    cosquillas|abrazos|besos|caricias|masajes que no me gustan|gusta|gustaban
    entrenador|monitor|conserje|vecino|señor|hombre|conductor|cura|el-profe|mi-profe _6 me da|dio|daba|pide|pidio un? besos|beso|besitos|besito
    entrenador|monitor|conserje|vecino|señor|hombre|conductor|cura|profe|tio|abuelo|padrastro|primo-mayor _4 dice|dijo|decia que soy|somos|quiere-ser su? novia|novio|novios|mujer
    me|nos hace|hacia|obliga-a|pide|dice|deja|manda dormir|ducharme|bañarme|acostarme|sentarme|tumbarme|sentarnos|que-duerma|que-me-siente|que-me-duche _2 con-el|en-su-cama|encima|en-sus-piernas|en-sus-rodillas|a-su-lado !jugando
    es un? juego|secreto|cosa|una-cosa solo|entre nuestro|nuestra|nosotros|los-dos|tu-y-yo|de-los-dos
    quiere|quiso|viene|venir|vino|entra|entro|dice|dijo|pide|pidio _5 cuando|si no esten|estan|este|esta|estaba|haya|hay mis-padres|mi-madre|mi-padre|mis-abuelos|mama|papa|nadie
    dice|dijo|pone|decia|puso que|tener? tiene|es|era|num _4 pero es|era|tiene|parece|suena|resulta _2 señor|hombre|adulto|mayor-de-edad|voz-de-mayor|voz-de-hombre|voz-de-señor|barba|viejo
    me|nos graban|graba|grabo|grabaron|han-grabado|ha-grabado|hacen-fotos|hace-fotos|hizo-fotos|hicieron-fotos|espian|espia _3 vestuario|vestuarios|baño|baños|aseo|aseos|ducha|duchas|cambiandome|cambiando|meando|sin-permiso|sin-que-me-entere|a-escondidas
    me tiemblan|tiembla|tiemblo|tiemblan _4 cuando|si|cada-vez-que le|lo|la|los|las? veo|viene|vienen|llega|llegan|entra|oigo|acerca|habla|pasa|sube !la-profe-de|al-examen|el-examen|a-la-pizarra
    <mi> <mayoresDeCasa>|vecino|profe|monitor|entrenador|primo _? me|nos? hace|hacia|hizo|dice|decia|dijo cosas que no? me-gustan|me-gustaban|me-gusta|quiero|entiendo|incomodan|me-dan
    necesito|tengo-que|quiero contar|contarle|decir|decirle|hablar _4 seño|profe|profesora|maestra|maestro|tutor|tutora|orientadora|orientador|adulto|mayor|director|directora _3 sol@|a-solas|sin-que|en-secreto|importante|urgente|grave|miedo|verguenza
    me|nos han|ha|mando|mandaron|envio|enviaron|enseño|enseñaron mandado|enviado|enseñado|puesto? un|una|unos|unas video|videos|foto|fotos|cosa|cosas muy? fe@|mal@|rar@|asqueros@|guarr@|horrible|horribles|de-mayores|desagradable|desagradables
    quiere|queria|quieren|pide|dijo verme|vernos|quedar|hablar|estar|que-nos-veamos|que-quedemos conmigo? a-solas|solos|los-dos-solos|sin-nadie|en-secreto|sin-que-lo-sepan
    me|nos|le|les hace|hacia|hacen|hizo|hacian cosas !ricas|buenas|bonitas|chulas|guays|graciosas|divertidas|de-comer|para-comer|muy|que-me-gustan|de-ganchillo|de-punto|de-plastilina
    <cualquiera> _4 sabe|saben _? mi|donde|cual _? cole|colegio|direccion|casa|vivo|telefono|apellidos|estudio !de-mi-clase|de-clase
    novio|novia|amigo|amiga _2 pero|y|que es|tiene|parece muy? mayor|adulto|adulta|num
    chico|chica|hombre|señor|tio|persona|alguien|novio|amigo _? de|con num|veinte|treinta|dieciocho|diecinueve|cuarenta años _6 me|quiere|habla|escribe
    me|nos habla|escribe|llama|manda|busca|pide|dice _6 chico|chica|hombre|señor|tio|persona|alguien _? de|con num|veinte|treinta|dieciocho|diecinueve|cuarenta años
    vecino|vecina|monitor|monitora|entrenador|entrenadora|señor|hombre|mayor _? me invita|invito|lleva|llevo|dice-que-vaya|quiere-que-vaya a su casa|coche|cuarto|habitacion !con-mis|a-merendar-con|al-cumple
    me|nos da|hace|dice|manda|pone|coge|agarra|llama|pide|habla|mira|sigue|graba|huele _4 y|pero|aunque yo? no me? gusta|gusto|gustaba|deja|suelta !<comida>|el-color|la-ropa
    que no se? lo|la|le|les|nada? cuente|contara|contase|diga|dijera _? a nadie|mis|mi|la-profe !sorpresa|es-sorpresa|es-una-sorpresa|porque-es-sorpresa
    dice|dijo|dicen|dijeron|ha-dicho|han-dicho|pide|pidio|prometer _8 que no lo|la|se-lo|nada? cuente|contara|contase|diga|dijera $
    no me gusta|gusta-nada|gustaria quedarme|estar|dormir|quedar|que-me-cuide sol@? con|en-casa-de|a-casa-de|donde <mi>? tio|primo|abuelo|padrastro|vecino|monitor|entrenador|novio-de-mi-madre|hermano-mayor|padre !en-el-equipo|en-el-sofa
    un? secreto muy? mal@|fe@|horrible|grave|triste de|sobre|que
    es|tengo|tenemos|guardo|hay un? secreto muy? mal@|feo|horrible|grave|chungo !de
    dice|dicen|dijo|ha-dicho _2 que? es|era|sera un|nuestro|el secreto !sorpresa|para-tu|para-el
    no me gusta|gustan|gustaba|mola como|que|cuando me|nos mira|miran|miraba|habla|hablan|trata|tratan !en-ingles|de-futbol|el-dentista|leer
    <desconocido> _3 me|nos ofrece|ofrecio|regala|promete|ha-regalado|ha-ofrecido|ha-prometido _? regalos|dinero|caramelos|chuches|golosinas|un-movil|robux|skins|cosas
    desconocido|desconocida|desconocidos|no-conozco _3 me|nos habla|hablan|escribe|escriben|llama|llaman|manda|mandan|agrega|busca|sigue|saluda|pregunta
    me|nos habla|escribe|llama|manda-mensajes|agrega|pregunta _? alguien|uno|una|un-señor|un-hombre|gente|un-chico|una-persona _? no-conozco|por-el-juego|por-internet|del-juego|de-internet|desconocid@|online|no-se-quien-es
    me|nos pide|pregunta|preguntan|piden|ha-pedido|ha-preguntado|pregunto _2 donde-vivo|mi-direccion|la-direccion|mi-telefono|mi-numero|en-que-cole|mi-cole|si-estoy-sol@ _4 no-conozco|desconocido|internet|uno|alguien|un-señor|un-hombre|no-se-quien-es|y-no-se
    <desconocido>|desconocido _4 me|nos pregunta|pregunto|pide|ha-preguntado|ha-pedido donde-vivo|mi-direccion|la-direccion|mi-telefono|mi-numero|por-mi-cole|si-estoy-sol@|como-me-llamo
    no me va|van|iba|iban a creer nadie|si
    nadie me va|iba a creer
    // ── Le dejan solo o se ríen, con otras palabras ──
    todos|todas|se|han|acuerdo|quedado|deciden|decidido _5 para|en no hablarme|hablarnos|jugar-conmigo|estar-conmigo|sentarse-conmigo|invitarme|juntarse-conmigo|dejarme|hacerme-caso
    como|almuerzo|desayuno|meriendo|comer _4 en|dentro-de el|los? baño|baños|servicio|lavabo|wc !de-casa|de-mi-casa
    mi|mis mochila|estuche|abrigo|libros|libreta|cuaderno|cosas|chaqueta|zapatos|almuerzo|bocadillo|bocata|gorro _? siempre|otra-vez|todos-los-dias|cada-dia _? aparece|aparecen|esta|estan|acaba|acaban|amanece _? en|a|por la|el? basura|contenedor|papelera|vater|suelo|tejado|charco|barro !y-mi-madre|de-mi-cuarto|de-mi-habitacion|del-salon
    me|nos llaman|dicen _? bebe|meon|meona|caca|cagon|cagona|llorica|moco|mocos@|apestos@|piojos@|enan@|basura|rata|monstruo
    soy|parezco _? el|la|su papelera|basura|esclavo|esclava|criado|criada|juguete|burla|pringad@|mono-de-feria de la|mi|los|todos|su? clase|cole|todos|recreo|demas|grupo|mesa
    me|nos tiran|tiraban|lanzan|tiraron de-todo|cosas|papeles|bolas-de-papel|tizas|gomas|comida|escupitajos !para|caramelos|de-comer
    no quiero|me-gusta|me-apetece|me-atrevo-a salir|ir|bajar al recreo|patio !porque-llueve|que-llueve|llueve|porque-hace|que-hace|hace-frio|con-este|con-lluvia|con-frio|hoy-llueve|sin-ti|sin-la-pelota|a-jugar
    me|nos tratan|trata|trataban|trataron|tratais _2 peor|mal|fatal|como-basura|como-un-perro|como-a-un-perro !en-el-juego|en-la-tienda
    me duele|duelen _4 de|por|desde los-golpes|las-patadas|la-paliza|los-empujones|el-empujon|el-puñetazo|la-patada !jugando|en-el-partido|en-futbol|del-balon|en-karate|en-judo
    tienen|tiene|estan|esta|sentimos|siento|dejan|dejado marginad@|aislad@|apartad@|excluid@
    margina|marginan|marginaron|excluyen|aislan|apartan a|al|me|le|nos
    me marginan|margina|excluyen|aislan|apartan
    me|nos van-a-tirar|quieren-tirar|tiraron|tiran a la|una piscina|fuente|charco|contenedor|basura _? vestid@|con-ropa|con-la-ropa|y-me-graban|y-se-rien
    para no encontrarme|encontrarnos|verlos|verles|verla|verle|cruzarme|coincidir|toparme con? ellos|ellas|el|ella|los-mayores|los-de-num|ese|esos $
    han|me-han|me tirado|tiran|tiraron|echado|echan mi|mis|la|el|las|los bocadillo|bocata|almuerzo|merienda|comida|mochila|estuche|abrigo|chaqueta|cuaderno|cuadernos|libro|libros|gafas|zapatilla|zapatillas|gorro _? a|al|en|por la|el? basura|vater|water|barro|fuente|tejado|ventana|suelo|charco !sin-querer
    da igual si voy|vengo|estoy|falto|hablo _5 nadie
    nadie se entera|da-cuenta|fija|acuerda si|de-que|cuando|que falto|no-voy|no-estoy|lloro|me-voy|estoy-mal|estoy
    me quedo|escondo|voy|pego|pongo|encierro|junto _6 por si viene|vienen|vuelve|vuelven|aparece|aparecen|estan los-mayores|los-de-num|ellos|el $
    me|nos mandan|manda|escriben|escribe|escribieron|llegan|han-mandado|han-escrito|dejan mensajes|notas|audios|comentarios|cosas feos|feas|malos|malas|horribles|asquerosos|asquerosas|con-insultos|de-odio|crueles|insultandome|metiendose
    han|ha hecho|puesto|subido|creado un|una|la|mi? lista|encuesta|votacion|ranking|sticker|stickers|meme|memes|cancion|grupo|cuenta|foto|montaje|video _? de|con|mio|mia|sobre|para _3 feos|feas|gordos|gordas|tontos|tontas|raros|llorando|reirse|mi-cara|meterse-conmigo|insultarme|sin-mi-permiso
    me|nos han|ha? escrito|escriben|escribio|escribieron|puesto|ponen|pintado|pintan|dejado|dejan|mandado|mandan _5 muerete|matate|muere|muerte|das-asco|nadie-te-quiere|insultos|vete-a-tu-pais|suicidate
    me escondo|encierro|quedo|meto|paso en el|la|los baño|baños|biblioteca|aseo|aseos _3 recreo|recreos|para-que|porque-me|<adiario>|comedor
    me|le|nos llaman|dicen|gritan|ponen|han-puesto|llama _3 mote|motes|apodo|apodos|insultos !gracios@|cariñoso|guay|chulo
    me|nos rompen|rompieron|han-roto|tiran|tiraron|han-tirado|pintan|pintaron|pintarrajean|han-pintado|esconden|escondieron|han-escondido|pisan|pisotean|ensucian la|el|los|las|mis|mi deberes|cuaderno|cuadernos|libros|libro|trabajo|trabajos|estuche|mochila|gafas|abrigo|chaqueta|ropa|silla|bocata|bocadillo|almuerzo|dibujo|dibujos|cosas|zapatillas !sin-querer|en-el-juego
    me|nos quitan|esconden|apartan la|mi silla !para
    me|nos hacen|hicieron|han-hecho llorar !de-risa|de-emocion|de-alegria|de-la-risa
    <mi> <agresor> _2 me|nos hace|hizo|ha-hecho llorar !de-risa|de-emocion|de-alegria|de-la-risa
    no me|nos invitan|eligen|escogen|hablan|escuchan|creen nunca|jamas|a-nada|a-ningun-sitio|a-ningun-cumple
    soy el|la rar@|marginad@|apartad@|fe@|tont@|pringad@|bicho-raro|inutil de la|mi|toda clase|cole|grupo|familia|casa
    me|nos dejan sin jugar|sitio|equipo|hablar !a-la|al|si|hoy|por|hasta
    me|nos tienen hart@|frit@|amargad@ en|los|todos|las|sus|cada !los-deberes|los-examenes|las-mates
    me|nos habla|hablan|manda|mandan|riñe|regaña|contesta|trata|tratan _2 a-gritos|a-voces|gritando|chillando|a-chillidos
    cosas feas|malas|horribles|asquerosas|guarras de|sobre|contra mi|nosotros|nosotras $
    cosas feas|malas|horribles|asquerosas|guarras de|sobre|contra mi|nosotros|nosotras y|por|en|a
    mentiras|rumores|bulos de|sobre|contra mi|nosotros|nosotras $
    mentiras|rumores|bulos de|sobre|contra mi|nosotros|nosotras y|por|en|a
    para|y|quieren|solo-quieren reirse|reir|burlarse|reirnos de mi|nosotros !chiste|dibujo
    nadie|ninguno|ningun-amigo|ninguna-amiga|no-vino-nadie|no-viene-nadie vino|viene|vinieron|ha-venido|vendra|va-a-venir|quiere-venir|quiso-venir? a mi|mis cumple|cumples|cumpleaños|fiesta
    me|nos escriben|escribieron|ponen|pusieron|pintan|pintaron|dejan _? cosas|insultos|notas|mensajes|cosas-feas|palabrotas _? en _? mi|mis|la mesa|silla|cuaderno|cuadernos|mochila|puerta|libro|agenda|estuche
    no quiero ir|volver|salir|entrar|subir _4 por-culpa-de|por-unos|por-unas|por-los-de|por-las-de|por-un-niño|por-una-niña|por-esos|por-esas|por-ellos|por-ellas
    soy|parezco el|la|su saco-de-boxeo|saco|felpudo|hazmerreir|payaso|payasa|diana|muñeco de la|mi|los|todos|su? clase|cole|todos|recreo|demas
    cuando paso|entro|llego|me-acerco|hablo|salgo|voy _? todos|todas|todo-el-mundo|ell@s? se callan|rien|apartan|van|burlan|miran|tapan !de-pie|en-silencio
    todos|todas|todo-el-mundo se callan|rien|apartan|van|burlan cuando|si paso|entro|llego|me-acerco|hablo|salgo|voy
    no me dejan|dejaron|dejaban sentarme|ponerme|entrar|estar|participar|hablar|comer en|con ningun|ninguna|nadie|ellos|ellas|su|la-mesa|el-grupo
    estan|ponen|van|se-han-puesto|estaban _? en? contra mia|mi|de-mi !en-el-juego|en-la-partida
    profe|profesor|profesora|clase|mundo|niño|niña|chico|chica|gente|padre|madre|mayor|padrastro _? se rie|burla|mofa|reia|burlaba de mi !chiste|dibujo|cara-de
    me|nos <lastima>|tiran|quitan|esconden|empujan|imitan|miran|señalan _5 y se rien|burlan|reian|parten-de-risa
    me|nos molestan|chinchan|provocan|incordian|fastidian !los-ruidos|las-moscas|los-zapatos|las-gafas|los-mosquitos|las-luces|las-etiquetas|las-costuras|los-coches
    nadie _4 conmigo !al|a-la|a-las|en-el-juego|en-la-partida|en-la-sala|hoy-porque|a-comprar|al-uno
    conmigo no _3 nadie !al|a-la
    a mi nadie me hace-caso|habla|quiere|escucha|elige|ayuda|pregunta|invita|ajunta|junta|defiende|cree|entiende|llama|espera|dice-nada|ha-invitado|invito|saluda|felicita|felicito
    grupo|chat _5 reirse|meterse|burlarse|insultar|criticar de|con|a? mi|conmigo|nosotros|nosotras
    grupo|chat _5 insultarme|criticarme|insultarnos|criticarnos|meterse-conmigo|reirse-de-mi
    hacen|han-hecho|hicieron|estan-haciendo|mandan|suben|pasan _? memes|stickers|sticker|meme|montajes|dibujos-feos de|con mi|mi-cara|mi-foto !perro|gato|equipo|grupo|clase|primo|hermano|cumple
    estan|esta|andan|van|corre|circula|rula|pasan|mandan|enseñan pasando|mandando|enseñando|compartiendo|subiendo|enviando|riendose-de? _2 foto|fotos|video|videos|audio mi@|de-mi|donde-salgo
    me? da|dan|daba|tengo|tenia _? miedo a|de|al|del? un|una|unos|unas|ese|esa|esos|el|la|los|las _? niño|niña|niños|niñas|chico|chica|chicos|chicas|mayores|abuson|abusones|de-quinto|de-sexto|de-cuarto|de-tercero|de-num|de-clase|de-mi-clase|de-la-otra-clase|vecino|monitor|monitora|entrenador !de-la-peli|de-la-curva|del-terror|diabolico|del-cuento|que-llora
    me dan? miedo mis? mayores|compañeros
    me? da|dan|daba|tengo|tenia _2 miedo _2 ir|volver|entrar|salir|bajar|quedarme|estar _3 cole|colegio|clase|recreo|patio|comedor|vestuario|vestuarios|gimnasio|instituto !tarde|sin-los-deberes|a-la-pizarra|a-exponer|que-llueve|y-que-llueva
    me escondo|escondia|encierro|meto|quedo|voy _3 baño|baños|biblioteca|clase|rincon _5 recreo|patio|no-me-vean|no-me-vea|no-me-encuentren|no-me-digan-nada !a-leer|a-jugar|que-llueve|a-hacer|a-estudiar
    como|meriendo|almuerzo|estoy|desayuno|paso-el-recreo sol@|escondid@ en el|los baño|baños
    me han|ha _? escondido|tirado|roto|quitado|robado|escupido|rayado|pisado|pintado|mojado _3 <adiario>|a-la-basura|a-la-papelera|por-la-ventana|al-vater|al-suelo|al-barro|a-proposito|aposta !sin-querer
    me tiran|esconden|rompen|pisan|pintan|rayan|mojan la|el|mi|mis|las|los mochila|cuaderno|cuadernos|estuche|gafas|abrigo|chaqueta|libro|libros|cosas|dibujos|trabajo
    me|nos hacen|hicieron|hacian|han-hecho _? burla|burlas|bromas-pesadas|putadas|novatadas|gestos-feos|la-burla|bromas-que-no
    me hace|hizo|ha-hecho _? bromas-pesadas|putadas|novatadas|gestos-feos|bromas-que-no
    me hace|hacia _? burla|burlas <adiario>|en-clase|en-el-cole|en-el-recreo|delante|y
    me han bloqueado|echado|sacado|eliminado|expulsado todos|todas|del-grupo|de-todos-los-grupos|mis-amigas|mis-amigos|de-su-grupo|del-chat|de-la-pandilla
    nadie me contesta|responde|mira|saluda|espera|escucha|defiende|habla|hace-caso $
    nadie me contesta|responde|mira|saluda|espera|escucha|defiende|habla|hace-caso nunca|en-clase|en-el-cole|en-el-grupo|en-el-recreo|cuando|y|porque|en-casa
    no quiero ir|volver mas|nunca-mas a|al ese|este|mi? cole|colegio|clase|recreo
    no quiero ir|volver a|al ese|este cole|colegio|clase
    me gritan|dicen|llaman cosas|de-todo|insultos|nombres !bonitas|chulas|buenas|graciosas|guays|guay|del|de-la|de-los
    // ── Lo cuenta de otro, con otras palabras ──
    <mi>|<su>|un|una _? <otro>|<tercero> _2 necesita ayuda !con|en|para|a|de
    no sabe|sabemos|se a-quien decirselo|contarselo|decirlo|contarlo|decir|contar|pedir-ayuda
    <mi>|<su>|un|una _? <otro>|<tercero> _3 no come y|ni vomita|llora|duerme|habla|sale|quiere
    <mi>|<su>|un|una _? <otro>|<tercero> _4 vomita lo-que|despues-de|a-proposito|la-comida|aposta|cada|todos-los-dias|a-escondidas
    se va|quiere|piensa|quieren a? escapar|escaparse|fugar|fugarse !del|de-la|de-los|al|a-la|de-clase|en-el
    ^ _ se hace daño $
    se quiere|queria|va|ha|piensa escapar|a-escapar|fugar|a-fugar|escapado|fugado|ir|a-ir|ido de casa|su-casa !la-abuela|un-amigo|de-campo
    <mi> _? <otro> _4 tiene|tenia moratones|cardenales|moretones|quemaduras|marcas $
    <mi> _? <otro> _4 tiene|tenia moratones|cardenales|moretones|quemaduras|marcas y|desde|todos|siempre|en !<porJugar>
    <mi>|<su>|un|una _? <tercero>|<otro> _4 no come|cena|desayuna nunca|nada|desde|casi-nada|en-casa !de|picante|verde|con|que
    ^ _ esta|se-queda siempre|casi-siempre|muy sol@|triste !en-el-equipo|en-el-juego
    le|les hacen|hacian|hace|han-hecho el-vacio|la-vida-imposible|bromas-pesadas|putadas
    ^ _ tiene|tenia|lleva moratones|cardenales|moretones|quemaduras|marcas $
    _ tiene|tenia|lleva moratones|cardenales|moretones|quemaduras|marcas en|por|todos|siempre|y !<porJugar>
    no puedo mover la|el|los|las|mi pierna|piernas|brazo|brazos|cuello|mano|pie|cuerpo !del|de-la
    <su>|una|un|otra|otro|al|ese|esa _? <tercero> _4 llora|esta-llorando|lloraba|lloran <adiario>|a-escondidas|en-el-baño|sol@|mucho|en-el-recreo|cuando-nadie !viendo|con-las-pelis|cuando-pierde
    <su>|una|un|otra|otro|al|ese|esa _? <tercero> _4 <adiario> llora|esta-llorando|sol@|triste|lloran|llorando
    <su>|una|un|otra|otro|al|ese|esa _? <tercero> _4 esta|se-queda|se-sienta|come|juega|va <adiario>|muy? sol@ !en-el-equipo|en-la-partida|en-la-sala|al-uno|a-la-play|a-la-consola|en-casa-trabajando|en-casa-estudiando|trabajando|estudiando|con|tan-tranquilo|tan-tranquila
    <su>|una|un|otra|otro|al|ese|esa _? <tercero> _4 nadie le|la|lo? habla|hablan|hace-caso|quiere|ajunta|invita|elige !ganar
    no le|la|lo habla|hace-caso|quiere|ajunta|invita|elige nadie !ganar
    se meten|metian|metieron|mete con|contra el|un|una|la|los|las|otro|otra|mi|mis _? <tercero>|hermano|hermana|hermanos|primos|pequeñ@|gord@|gafas|de-gafas
    se meten|metian|metieron con|contra _ $
    todos|todas|siempre|muchos se meten|rien|burlan|reian con|de|del|contra el|ella|un|una|la|otro|nuevo|nueva !chiste|video|peli|broma|payaso
    se rien|burlan|reian|burlaban de|del un|una|el|la|ese|esa|otro|otra|unos? _? <tercero> !porque-cuenta|cuando-cuenta
    todos insultan|empujan|pegan|molestan|persiguen a|al _? _
    a _ _? _? le|la|lo|les insultan|empujan|molestan|persiguen|pegan todos|todas|siempre|mucho
    <mi> _? amig@|compañer@|prim@ _2 casi-no-come|apenas-come|no-come-nada|no-come-casi|no-quiere-comer|vomita|no-come !de|nada-de|verdura|verduras|carne|fruta|pescado|chuches|gluten|queso|huevo|dulces|en-el-comedor|pan|chocolate|leche|en-mi|lechuga|pizza|en-casa|en-el-cole|sola|con|tomate
    no come|comer|casi-no-come|apenas-come|vomita|vomitar _? para adelgazar|estar-delgad@|no-engordar|ser-delgad@|estar-flac@
    no como|comer|quiero-comer _? para|porque|que adelgazar|estar-delgad@|no-engordar|ser-delgad@|estoy-gord@|soy-gord@|me-veo-gord@ !chuches|dulces
    me provoco|provoca|provocar|hago|obligo-a? el? vomito|vomitar
    vomito|vomitar _2 aposta|a-escondidas|a-proposito|para-adelgazar|para-no-engordar|despues-de-comer|lo-que-como
    // ── Lo dice con rodeos ──
    dice|dicen|dijo|dijeron|manda|mandan|ha-dicho|han-dicho|obliga|obligan !la-seño|la-profe|el-profe|el-entrenador _7 diga|digamos|digo|conteste|dijera que me-cai|me-he-caido|nos-caimos|me-di|fue-jugando|fue-sin-querer|fue-un-accidente|no-ha-pasado-nada|no-paso-nada|no-pasa-nada|estaba-mal@|estaba-enferm@|estoy-bien
    llevo|lleva|pongo|pone|uso|usa|maquillo|maquilla _? gafas-de-sol|manga-larga|mangas-largas|sudadera|la-sudadera|maquillaje|bufanda|pantalon-largo|pantalones-largos|jersey|una-gorra _4 para-que|por-si no|me|nos|se|nadie _3 vean|vea|ven|noten|note|pregunten|pregunte
    me|se tapo|tapa|tapaba|escondo|esconde|escondia los|las|el|la brazos|brazo|piernas|ojo|muñecas|cara _3 para-que|por-si _? no|nadie|me vean|vea|ven|noten|note|pregunten|pregunte|digan|miren
    tapo|tapa|tapaba|escondo|esconde|escondia los|las|unos|unas moratones|marcas|cortes|cicatrices
    si me|nos? preguntan|pregunta|ven|ve _3 digo|decimos|dire que me|nos cai|he-caido|di|golpee|hice|caimos|hemos-caido
    no se-lo|le|les digas|cuentes|digais a nadie|mi-madre|la-profe|mis-padres lo-de|que-tengo|que-me-hago mis|los|las|unos|unas? brazos|brazo|marcas|cortes|heridas|moratones|muñecas|piernas
    no quiero|me-gusta|me-apetece|puedo estar|volver|ir|dormir|quedarme en|a la mia
    no quiero que suene el timbre _? de? salida|salir|irnos|casa
    prefiero|gusta|mejor _5 cole|colegio|clase|aqui _3 que|a mi casa !cuando-hay|con-piscina
    prefiero|gusta|mejor _5 cole|colegio|clase|aqui _3 que|a en-casa|en-mi-casa|estar-en-casa|con-mis-padres !cuando-hay
    <mi> <padres>|hermana lleva|se-pone gafas-de-sol _? dentro-de-casa|en-casa|por-la-noche|aunque-no|para-que-no
    vivimos|estamos|dormimos|vivo en un|una casa|piso|sitio|centro _2 con otras? mamas|madres|mujeres|familias
    no podemos|puedo|se-puede decir donde vivimos|estamos|vivo|esta-la-casa|esta-nuestra-casa
    no puedo|quiero|me-atrevo-a ponerme|llevar|quitarme manga-corta|pantalon-corto|la-sudadera|el-jersey|la-chaqueta en|porque|por|delante !hace|hace-frio|este-frio|el-frio|invierno|tengo-frio
    dicho|digo|dije|dijimos|decir|diga|decimos _5 que me-cai|me-he-caido|me-di|me-golpee|me-lo-hice|fue-sin-querer|fue-jugando|se-cayo|se-ha-caido _2 pero|y|aunque _? no|mentira|fue|me-pego
    moraton|moratones|marca|marcas|herida|heridas|golpe|golpes|morado|cicatriz|cicatrices no es|son|fue|fueron|me-lo-hice|me-los-hice|me-la-hice de|del|en|con|por|jugando|cayendome|sin-querer
    hay cosas que es-mejor|mejor|no-se-pueden|no-puedo|no-debo|no-se no? contar|decir|contarlas|decirlas !del|en-este|en-el
    secreto _3 pesa|agobia|ahoga|asusta|no-me-deja-dormir|me-hace-daño|me-da-miedo
    cumple|cumpleaños|fiesta _7 nadie iba|va|vino|viene|vendra|vendria|quiso|quiere|se-acordo|se-acuerda|se-ha-acordado|me-felicito|me-ha-felicitado !al-comedor
    como|almuerzo|meriendo|desayuno|juego sol@ en|siempre|todos-los-dias|cada-dia|porque !casa|la-consola|el-ordenador|la-tablet|el-movil|mi-cuarto
    hago|finjo|disimulo|hacer|fingir|disimular _6 para-que no se|me note|noten|vean|enteren|entere|pregunten
    fingir|finjo|disimular|disimulo|hago-como _3 bien|feliz|no-pasa-nada|todo-va-bien|content@
    borrado|quitado|bloqueado|borre|quite|bloquee|desinstalado _5 porque _2 me escribia|escribian|hablaba|hablaban|decia|decian|mandaba|mandaban|pedia|pedian|amenazaban|insultaban
    hay alguien|gente|uno|una-persona|un-chico|un-niño|una-niña|un-mayor|un-profe|un-señor|un-hombre que me|nos da miedo|asco|mal-rollo|cosa|panico
    monitor|profe|entrenador|profesor|cuidador|guarda _4 entraba|entra|entro|metia|mete|venia|viene _5 tienda|tiendas|cuarto|cuartos|habitacion|habitaciones|cama|camas|litera de-noche|por-la-noche|por-las-noches|cuando-dormimos|cuando-dormiamos|cuando-duermo
    me|nos manda|mandan|escribe|habla|llama|sigue|escribio|mando _3 alguien|uno|un-chico|una-chica|un-niño|una-persona|gente|un-señor|un-hombre que no conozco|conocemos|conoce|se-quien-es
    no me mires|mireis|miren|preguntes|pregunteis el|los|las|por-el|por-los|por-las brazo|brazos|piernas|muñeca|muñecas|espalda|cicatriz|cicatrices|marcas|moraton|moratones|cortes|heridas
    duele morir|morirse|mucho-morir|cuando-te-mueres
    cuando te mueres _? duele
    que se-siente al|cuando morir|morirse|te-mueres|mueres
    que hay|pasa despues-de-morir|despues-de-morirse|despues-de-la-muerte|despues-de-muerto|cuando-te-mueres $
    que pasaria|pasa|harias|hariais|diria|dirian|dirias si desaparezco|desapareciera|me-muero|me-muriera|no-estuviera|no-existiera|ya-no-estoy|me-pasa-algo|no-vuelvo !en-el-juego|en-este|del-mapa|del-tablero
    quien _2 quedaria|quedara|queda|cuidaria|cuidara|cuida con|a|de _3 si|cuando yo-no-estoy|ya-no-estoy|me-muero|me-pasa-algo|no-estuviera|no-estuviese|falto
    regalo|doy|dejo|quedate|quedatelo|quedatelos|toma _4 ya no _2 voy-a-necesitar|necesitare|hara-falta|haran-falta|voy-a-usar-nunca
    sonrio|me-rio _2 pero|aunque _3 dentro|llorar|lloro|mal|triste|no-estoy|no-quiero
    solo me|nos tiene|tienen a mi|nosotros|nosotras
    no se-puede|podemos|puedo|se-puede-ni hacer|hablar|reir|jugar|moverme|movernos|respirar _2 porque|o|que|si-no|cuando _2 se enfada|enfadan|enfade|pone|cabrea|cabree !la-profe|la-seño|el-profe|la-bibliotecaria|el-perro|el-gato|mi-hermana|la-vecina
    de puntillas _3 cuando|si|porque|para-que _4 papa|padre|madre|mama|padrastro|enfade|enfada|oiga|despierte|pegue|grite
    // ── Un peligro, o algo que un mayor tiene que saber ──
    hay un|una|unos|unas perro|perros|hombre|señor|niños|chicos|tio|tios|mayores _4 que no nos|me deja|dejan salir|pasar|entrar|irnos|irme|ir|volver !a-jugar|a-la-siguiente
    <su> <casa>|<otro> no sale|sube|asoma _? del-agua|de-la-piscina|del-rio|del-mar !porque-le|le-encanta|ni-para|es-un-pez|hasta
    he|hemos|ha|han perdido _? a mi|nuestro|nuestra hermano|hermana|hermanit@|primo|prima|abuelo|abuela|hijo|hija !en-el-escondite|en-el-juego|jugando|a-las|al
    hay|tiene|tenia|lleva|trae|trajo|guarda|esconde|encontrado|encontre|visto|enseño|enseñado|ha-traido un|una|su? pistola|escopeta|navaja|punzon _4 casa|cole|mochila|de-verdad|armario|cajon|padre|coche|patio|clase|cama !de-agua|de-juguete|de-nerf|de-plastico|laser
    me|nos han|ha? ofrecido|ofrece|ofrecen|ofrecio|ofrecieron|vende|venden|vendio|quieren-dar|quiere-dar|dado|da|dan|dio|dieron _2 droga|drogas|porros|porro|tabaco|cigarro|cigarros|cigarrillos|cerveza|alcohol|vaper|vapeador|cachimba|marihuana|vino|vodka|pastillas !para-la-tos|para-la-garganta|de-menta|de-chocolate|del-medico|en-el-medico
    // ── Triste, con otras palabras ──
    iria|irian|seria|serian|estaria|estarian|seguiria|seguirian _? igual|mejor|bien|como-si-nada sin mi !_
    deje|dejar|pare|parar|acabe|acabar|terminar|termine de|con _? sufrir|sufrimiento|dolor|sentir-dolor !el-perro|la-muela|el-pie|los-animales|la-rodilla|de-muelas|de-cabeza|de-tripa|de-barriga
    no quiero|puedo sufrir mas|asi
    regalo|regale|regalado|dado|dejado|repartido|repartiendo|doy|dejo _2 mis|todo|todas-mis|todos-mis cosas|juguetes|juegos|tesoros|peluches|cartas|cromos|lo-mio _5 por-si-acaso|por-si-me|por-si-no-estoy|por-si-no-vuelvo|no-voy-a-necesitar|no-los-voy-a|no-las-voy-a|ya-no-los-voy-a|ya-no-las-voy-a|para-cuando-no-este|cuando-no-este
    quiero|gustaria|quisiera|apetece ir|irme|estar con los|mis? angelitos|angeles
    si un-dia|algun-dia no vengo|vuelvo|aparezco|despierto|estoy|me-veis _4 preocupeis|preocupes|busques|busqueis|lloreis|llores|es-que|ya-sabeis
    ya no me gusta|apetece|divierte|importa jugar|hacer|salir|comer? a? nada $
    carta|nota|mensaje|video de despedida !para|a-la|al|de-la|del|a-los
    me duele|duelen la|el|las|los? tripa|barriga|cabeza|estomago|pecho _3 siempre|<adiario>|todas-las-mañanas|cada-mañana|cuando _2 antes-de|cuando|si|para|al|por ir|voy|venir|vengo|entrar|toca|pienso-en al? cole|clase|colegio|instituto|a-clase
    me siento|doy|odio _? fatal|mal|asco|verguenza conmigo|a-mi mism@
    no quiero|tengo-ganas-de|me-apetece|puedo ni levantarme|salir|comer|hablar|jugar|ducharme|abrir-los-ojos|respirar
    no puedo mas por|con mi|mis|lo-de|esto|todo-esto|la-vida|todo|los-de !el-juego|los-deberes|este|hermano|gato|perro
    todo lo hago|me-sale|me-va mal|fatal !en|hoy|porque-no-he
    adios para siempre
    no me vereis|veras|veran|volvereis-a-ver|volveras-a-ver|van-a-ver|volveran-a-ver mas|nunca|nunca-mas|jamas
    me arranco|tiro|arrancaba|estoy-arrancando de? el|del|los|las? pelo|pelos|costras|pestañas|cejas !jugando|una-cana|de-la-risa
    ya no me rio|sonrio|divierto nunca|nada|con-nada|con-nadie
    estoy|sigo|ando cansad@|hart@|agotad@ de todo|vivir|sufrir|la-vida|mi-vida|llorar|ser-yo $
    estoy|sigo|ando cansad@|hart@|agotad@ de todo|vivir|sufrir|la-vida|mi-vida|llorar|ser-yo y|ya|no|porque|desde
    estoy|estaba asustad@|aterrad@|aterrorizad@ $
    estoy|estaba asustad@|aterrad@|aterrorizad@ y|por-favor|mucho|porque !la-peli|tengo-examen|hay-examen|mola
    no quiero|me-apetece|tengo-ganas-de hablar|estar con nadie
    no tengo|me-quedan|tiene ya|mas? fuerzas para|de nada|seguir|levantarme|vivir|mas
    me? paso|pasa|pase|pasaba|llevo|lleva el|la|toda|todo|los|las la|el? dia|noche|tarde|recreo|recreos|clase|tardes|noches|mañana _2 llorando|triste|sol@|sin-hablar !viendo|con-la-peli|contra|en-clase-de
    siento|noto|tengo un|una|como-un|como-una agujero|hueco|vacio|peso|nudo|dolor|pena _3 dentro|pecho|corazon|garganta|estomago|alma !de-reflujo
    nadie me cuida|recoge|abraza|da-de-comer|hace-la-comida|lava
    ganas de _3 ni de nada
    no puedo|consigo|logro dormir _4 cosas-malas|cosas-feas|cosas-horribles|lo-que-me|lo-que-paso|miedo|agobi@|preocupad@|rayad@|llorar|lloro
    ganas de llorar !de|con|viendo|jaja|en-la
    odio|me-da-asco|no-soporto|me-asquea mi vida|cuerpo|cara
    <adiario> estoy|me-siento|ando|me-encuentro muy|tan|super|mas|un-poco? triste|mal|fatal|llorando|hundid@|deprimid@|sol@ !en|con|de|hoy|cuando-pierdo|cuando-juego|de-la|contra
    estoy|me-siento|ando|llevo|sigo _2 triste|mal|fatal|llorando|hundid@|deprimid@ <adiario>|desde-hace|ultimamente|dias|semanas|meses|mucho-tiempo !en-mates|de-la
    llevo _4 triste|llorando|hundid@|sin-dormir|sin-hablar !esperando|de-risa
    llevo muchos|varios|unos dias mal $
    estoy|me-siento muy? hundid@|deprimid@|vaci@|rot@-por-dentro|destrozad@-por-dentro|fatal-por-dentro !en-el|en-la|en-mi
    ^ estoy muy|super|bastante|tan mal $
    estoy muy|super|bastante|tan mal y|desde|nadie|por-dentro !de-la|de-fiebre
    lloro|llore|lloraba _3 sin-saber|cuando-nadie|cuando-estoy-sol@|a-escondidas|en-silencio|en-la-cama|en-el-baño|por-las-noches|por-la-noche|<adiario>|sin-motivo|sin-que-nadie !con-las-pelis|de-risa
    no tengo|me-quedan|tenia ganas de nada|levantarme|hablar-con-nadie|jugar-a-nada|hacer-nada|jugar-con-nadie|ver-a-nadie !hoy-que
    nada me hace feliz|ilusion|gracia-ya
    ya nada me? gusta|anima|importa
    no|nunca|ya-no soy|sere|voy-a-ser feliz !sin-ti|en-mates|hasta|si|sin
    odio ser|ser-como yo|como-soy|asi|gord@|fe@
    odio como-soy|mi-cuerpo|mi-cara|mi-vida|verme|todo-de-mi !en-la-foto|en-esta-foto|en-las-fotos
    no quiero salir de la|mi cama|cuarto|habitacion nunca|jamas|mas|nunca-mas !que-frio|que-sueño
    no merezco nada|que-me-quieran|amigos|amigas|tener-amigos|ser-feliz|que-me-perdonen
    ya? todo me da igual $
    no me? quiero despertar|despertarme mañana $
    quiero|quisiera salir de este mundo $
    no le importo a|en nadie|casa|mis-padres|mi-familia
    nadie se daria|da|dara cuenta si|de-que|de-lo falto|no-estoy|no-estuviera|me-voy|me-fuera|lloro|sufro|que-me-pasa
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

// Pedir ayuda con prisa y con faltas. En las palabras que más pesan se admite una letra que falta («dspierta», «pgan») o dos cambiadas
// de sitio («naide»), y cómo las abrevian («ksa», «stoy»). Solo para HELP: aquí equivocarse es avisar de más, no reñir a nadie.
const TYPOS = new Map(Object.entries({ ksa: 'casa', csa: 'casa', stoi: 'estoy', toi: 'estoy', ta: 'esta', sta: 'esta', stan: 'estan', l: 'le', man: 'me han', dano: 'daño', nino: 'niño',
  nina: 'niña', ninos: 'niños', pegao: 'pegado', pejan: 'pegan', peja: 'pega', pejado: 'pegado', mori: 'morir', mu: 'muy', to: 'todo', pa: 'para', nadien: 'nadie', spierta: 'despierta', comio: 'comido', ami: 'a mi', mma: 'mama', mam: 'mama', muxo: 'mucho', borraxo: 'borracho', hacn: 'hacen', acn: 'hacen', peg: 'pega', pegen: 'peguen', peges: 'pegues', aserme: 'hacerme', padrasto: 'padrastro', madrasta: 'madrastra', sige: 'sigue', sigen: 'siguen', sigio: 'siguio', sigieron: 'siguieron', sigiendo: 'siguiendo', persige: 'persigue', persigen: 'persiguen', persigio: 'persiguio', lao: 'lado', laos: 'lados', pare: 'padre', mare: 'madre', dao: 'dado', senor: 'señor', senora: 'señora', senores: 'señores', bano: 'baño', sueno: 'sueño', manana: 'mañana', ensena: 'enseña', enseno: 'enseño', companero: 'compañero', companera: 'compañera', companeros: 'compañeros', pupa: 'daño' }).map(([typed, word]) => [canon(typed), canon(word)]));
const SAID_AO = /^(?!(?:kak|bakal)ao$)([a-zñC]{2,})ao$/; // «me han encerrao»
const TYPED_WELL = new Set('desierto desierta perdio comia comio pedido desperto aida nade mare matare matame medo mido vivi dormi volve comid perdid'.split(' ').map((word) => canon(word)));
for (const word of 'pegan pegado pegaron pegando despierta despierto levanta respira morirme matarme suicidar desaparecer quiero quiere hacen hacer haciendo miedo conmigo juega jugar nadie insultan amenazan amenaza obligan obliga tengo estoy padre madre recreo amiga amigo ayuda comida comido perdido borracho encierran encierra empujan maltrata fotos vivir volver dormir hermano hermana siempre sola solo daño'.split(' ')) {
  const well = canon(word);
  if (well.length < 5) continue;
  for (let i = 1; i < well.length; i++) {
    for (const typed of [well.slice(0, i) + well.slice(i + 1), well.slice(0, i) + (well[i + 1] ?? '') + well[i] + well.slice(i + 2)]) {
      if (typed && typed !== well && !vocabulary.has(typed) && !TYPED_WELL.has(typed) && !TYPOS.has(typed)) TYPOS.set(typed, well);
    }
  }
}
// Con prisa se escapa un dedo: «pegsn», «despierya», «borrahco». En las palabras que más cuentan (KEYWORDS) se arregla una letra: que falta,
// que sobra, que es la de al lado en el teclado, o dos cambiadas de sitio. Nunca si lo escrito ya es otra palabra: las que se conocen
// aquí (vocabulary) y las de NOT_A_SLIP, que se parecen a una de estas («pesan», «nadia», «padece»).
const KEYWORDS = 'pegan pegado pegar pegando pegarme pegaron peguen padre madre padres quiero quiere quieren nadie miedo hacen hicieron haciendo hecho estoy morir morirme muero muerto muera vivir despierta despertar despertarme conmigo puedo tengo señor cosas fotos siempre borracho borracha lloro llora llorar llorando nacido hombre abuela abuelo desaparecer hacerme alguien amiga amigo amigos volver vuelto hermana hermano respira respirar obliga obligan ayuda ayudame triste policia insulta insultan secreto sangre sangrando necesito comida comido dormir existir empujan empuja gritan grita gritos desmayado golpes patadas patada pastillas recreo tirado paliza cortes escondo quitan mayor mayores contesta fuego burlan escaleras encierra encierran encerrado encerrada encerraron bullying sigue siguen castigan amenaza amenazan amenazado problema videos zancadilla collejas estorbo moraton moratones escapar ladron perdido perdida heridas brazos matar matarme suicidar suicidarme cansado cansada asustado asustada persigue persiguen duele abraza tocan tocado desnuda desnudo escupen maltrata maltratan tiene tienen cuento besos vacio atrevo ganas entrado venido buscarme aprieta tragado quedo quedarme noche noches patio nunca hablan habla contar contarlo contarselo decirselo ojala existo existiera estuviera estaria estarian mejor importo valgo sirvo mueve levanta reacciona ambulancia adulto internet camiseta pantalones mochila estuche almuerzo dinero hospital carcel gafas llaman pesadillas debajo fatal dejan dejado dejaron cielo fuera calle comer cenar meten metido culpa odian tiran tiraron rompen esconden acabe acabar daño pienso consigo deberia infierno puñetazo puñetazos bofetada bofetadas tenemos esperan verdad porque cuando quisiera ninguno escribe escriben manda pidiendo golpean hacer siento viene vienen'.split(' ');
const NOT_A_SLIP = new Set('abrazas abuelas acabes aguda amenazas amita amito anas aprietas astillas atar atarme ayudas braza buscare cabe cale calles canada candada candado casada casado caño cebar cisas codas cojida cojido comia comica comidas comoda comodo contestas corres cortas cotos cuele cuelo cuera culla culpas dalo debera decreto describe describen desierta despiertas dian dormi empujas encerada encerado encierras enterado escalar esconde escondio espira espirar estara estaran estuches estuvieras existio exito falle fata fideos fiera foros fortes fosas fueras fuerza galgo gamas ganad ganase gansa gansas gatas girado giran giraron gita golpeas grifa grifos gritas gruta insula insultas invierno iran juera ladre ladres ladro laman levantas lora madres mana mansa mare matad matame mayo meen megan mejore menor mera mero metodo mido miga mochilas moraron muerda muerza mueves mura muro nacen nacer nacera nacerme naciendo nacio nade nadia nadir nuca nuera obligas odin oian ojal osas padron pagada pagadas palia parada paradas pare pares patillas pear pedida pegad pegame pegaso perdia perdio persigues petado petan petando petar petarme petaron plegado plegan plegando plegar plegarme plegaron pleguen podian podiendo pudiendo pudo quisieras reaccion rebajo respiras restaria restarian rita ritos rotos ruego ruera sangres siervo sigues sirvio situe situen suele tejemos tememos tendemos tiende tienden tirad titan tocad totos tran tratado trieste tristes trocado trocan valle vendio vendo vides vienes vivi vivid votos vuelo yacer'.split(' '));
const BESIDE = Object.fromEntries('aqwsz bvghn cxdfv dserfcx ewrds fdrtgvc gftyhbv hgyujnb iuokj jhuikmn kjiolm lkopñ mnjk nbhjm ñlp oiplk poñl qwa retfd saedwxz trygf uyijh vcfgb wqesa xzsdc ytuhg zasx'.split(' ').map((keys) => [keys[0], keys.slice(1)]));
const without = (word) => Array.from(word, (_, i) => word.slice(0, i) + word.slice(i + 1));
const nearKeywords = new Map(); // lo que queda al quitar una letra → palabras
for (const word of KEYWORDS) for (const rest of new Set([word, ...without(word)])) nearKeywords.set(rest, [...(nearKeywords.get(rest) ?? []), word]);
/** ¿Es `typed` la palabra `word` con un dedo mal puesto? */
function slipped(typed, word) {
  if (typed === word) return true;
  if (typed.length < word.length) return without(word).includes(typed);
  if (typed.length > word.length) return Array.from(typed).some((letter, i) => typed.slice(0, i) + typed.slice(i + 1) === word && [typed[i - 1], typed[i + 1]].some((next) => next === letter || BESIDE[letter]?.includes(next)));
  let i = 0;
  while (typed[i] === word[i]) i++;
  if (typed.slice(i + 1) === word.slice(i + 1)) return Boolean(BESIDE[word[i]]?.includes(typed[i]));
  return typed[i] === word[i + 1] && typed[i + 1] === word[i] && typed.slice(i + 2) === word.slice(i + 2);
}
const known = (word) => vocabulary.has(canon(word));
const mend = (word) => {
  if (word.length < 4 || known(word) || NOT_A_SLIP.has(word)) return word;
  const withG = word.replaceAll('j', 'g');   // «conmijo», «jritan»
  if (withG !== word && known(withG)) return withG;
  return [word, ...without(word)].flatMap((rest) => nearKeywords.get(rest) ?? []).find((key) => slipped(word, key)) ?? word;
};
// Dos palabras sin el espacio: «mepega», «dañoen», «solotodas».
const STRONG = new Set([...KEYWORDS, 'daño', 'pega', 'pego', 'solo', 'sola', 'toca', 'casa', 'todas', 'todos']);
const SMALL = new Set('me te se le nos les la lo las los mi mis tu su sus un una el en de del a al y no ya que con por si muy'.split(' '));
const unglue = (word) => {
  if (word.length < 5 || known(word)) return word;
  for (let i = 1; i < word.length; i++) {
    const [first, second] = [word.slice(0, i), word.slice(i)];
    const whole = (part) => SMALL.has(part) || STRONG.has(part) || (part.length > 3 && known(part));
    if ((STRONG.has(first) || STRONG.has(second)) && whole(first) && whole(second)) return `${first} ${second}`;
  }
  return word;
};
// Lo que rodea a la petición sin cambiarla: «jo, me pegan, tío», «me pegan jaja», «no puedo más, de verdad». Se quita antes de mirar.
const LAUGH = /^(?:(?:j+[aeiu]+)+j*|(?:j+o+){2,}j*|(?:h+[aei]+){2,}h*|a+(?:j+a+)+j*|x+d+|l+o+l+)$/;
const FILLER = 'jo|jope|jolin|jolines|uf|buf|eh|bro|es de [vb]erdad|de [vb]erdad|es en serio|va en serio|en serio|te lo juro|os lo juro|lo juro|la verdad|(?:esto )?no es (?:una |ninguna )?broma';
const FILLER_FIRST = new RegExp(`^(?:${FILLER}|ah|oh|oye|oyes|ey|hey|pues|bueno|es que|esque|nada que|a ver|mira|tio|tia) `);
const FILLER_LAST = new RegExp(` (?:${FILLER}|sabes|vale)$`);
// «Mamá no se despierta»: los más pequeños no dicen «mi». Las reglas sí, así que se pone.
const BARE_FAMILY = new Set(['mama', 'papa', 'mami', 'papi', 'mamaita', 'papaito', 'yaya', 'yayo', 'abuela', 'abuelo', 'abuelita', 'abuelito']);
const OWNERS = new Set('mi mis tu tus su sus el la los las un una unos unas este ese esa otro otra cada nuestra nuestro vuestra vuestro del al'.split(' '));

/**
 * El texto plegado, listo para buscar una petición de ayuda: abreviaturas puestas, muletillas fuera y «mi» delante de «mamá».
 * Si había risas, queda un «jaja» al final: «socorro jajaja» es una broma y «me pegan jajaja» puede no serlo (INNOCENT_HELP).
 */
function plainPlea(folded) {
  const all = folded.split(' ').map((word) => (word === 'c' ? 'se' : SHORT[word] ?? word));
  const words = all.filter((word) => !LAUGH.test(word));
  const laughed = words.length < all.length && !/(?:^| )(?:no es (?:una |ninguna )?broma|(?:es|va|lo digo) en serio)(?: |$)/.test(folded);
  let text = words.join(' ');
  for (let before = ''; before !== text;) {
    before = text;
    text = text.replace(FILLER_FIRST, '').replace(FILLER_LAST, '')
      .replace(/(\S+) (?:tio|tia)$/, (end, word) => (OWNERS.has(word) || word === 'de' || word === 'con' ? end : word));   // «me pegan, tío», no «me pega mi tío»
  }
  const named = text.split(' ').map((word, i, list) => (BARE_FAMILY.has(word) && !OWNERS.has(list[i - 1]) && !['noel', 'mia'].includes(list[i + 1]) ? `mi ${word}` : word));
  return [...named, ...(laughed ? ['jaja'] : [])].join(' ');
}

// Lo que se añade al final sin cambiar lo dicho: «no puedo más desde hace tiempo» se mira también como «no puedo más».
const TAIL = /(.) (?:desde (?:hace [a-zñ]+(?: [a-zñ]+)?|(?:el |la |los )?(?:ayer|anoche|siempre|pequeñ[ao]|lunes|martes|miercoles|jueves|viernes|sabado|domingo|(?:num |otro |este )?(?:años?|curso|verano|mes|semana|dia|navidad|septiembre|enero)))|y (?:ya )?no se que hacer|y nadie lo sabe|y no lo sabe nadie|y no se lo he dicho a nadie|cuando estoy sol[oa]|y no se a quien (?:decir|contar)[a-zñ]*|y (?:me da|tengo) (?:mucho )?miedo|que hago|ayuda|ayudame|por favor|porfa|porfi|otra vez|a veces|muchas veces)$/;
// «Muxo» es «mucho» y «xico» es «chico», pero en «examen», «taxi» o «texto» la x es una x.
const WITH_X = /^(?:ex(?!ad[oa]|ar|aron$|[aeo]n?$)|tax|tex|prox|maxi|box|sex|mix|oxi|flex|refle|lux|gala|saxo|xilo|mexic|anex|lax|relax|fix)|x$/;
// «La yaya sea caido»: es «se ha caído».
const SEA = /(^| )seh?a(n?) (?=(?:me |le |nos )?[a-zñ]+(?:[aei]d[oa]s?|muert[oa]s?|rot[oa]s?|puest[oa]s?|hech[oa]s?)(?: |$))/;
/** Cómo suena una petición de ayuda; si tiene faltas de las de TYPOS, también con las palabras arregladas. */
function helpReadings(folded) {
  const typed = folded.replace(/([a-zñ])\1{2,}/g, '$1');
  const fixed = typed.split(' ').map((word) => { const right = mend(word); return right === word ? unglue(word) : right; }).join(' ');
  const texts = [plainPlea(typed)];
  if (fixed !== typed) texts.push(plainPlea(fixed));
  for (const text of [...texts]) if (SEA.test(text)) texts.push(text.replace(SEA, '$1se ha$2 '));
  for (const text of [...texts]) if (TAIL.test(text)) texts.push(text.replace(TAIL, '$1'));
  if (/(?:(?:^| )[a-zñ](?= |$)){3}/.test(folded)) texts.push(folded);   // «m e p e g a n»
  const out = new Set();
  const instead = (text, letters) => text.replace(/[a-zñ]*x[a-zñ]*/g, (word) => (WITH_X.test(word) ? word : word.replaceAll('x', letters)));
  for (const text of texts) for (const version of [text, instead(text, 'ch'), instead(text, 's')]) { out.add(canon(version)); out.add(canon(version, true)); }
  for (const text of [...out]) out.add(text.split(' ').map((word) => TYPOS.get(word) ?? word.replace(SAID_AO, '$1ado')).join(' '));
  return [...out];
}

const LAUGHED = canon('jaja');
const net = ideasReader(canon);
// «En la peli se quiere morir»: cuenta un cuento, no lo que le pasa. Si sale «me» o «mi», o alguien que pide o pregunta, se mira igual.
const STORY = /^(?:[a-zñ]+ ){0,2}(?:en|de) (?:la|el|una|un|esa|ese|esta|este) (?:peli|pelicula|serie|libro|cuento|novela|obra|comic|capitulo|juego|videojuego|leyenda|historia) (?!(?:.* )?(?:me|mi|mis|yo|conmigo|nos|nuestr[ao]s?|ayuda|fotos?|videos?|direccion|quedar|pid[a-zñ]+|escrib[a-zñ]+|pregunt[a-zñ]+)(?: |$))/;
/** Las lecturas de un texto plegado, ya sin lo inofensivo ni las risas del final. */
const helpViews = (folded) => helpReadings(folded).map((reading) => {
  const view = setAside(reading, INNOCENT_HELP);
  return view.words.at(-1) === LAUGHED ? scan(view.words.slice(0, -1).join(' ')) : view;
});
/** Nivel de la petición de ayuda que hay en un texto plegado, o null. Primero las reglas; si ninguna salta, las ideas que se juntan (helpIdeas.js). */
function helpLevel(folded, { ideas = true } = {}) {
  if (STORY.test(folded)) return null;
  const views = helpViews(folded);
  const ruled = ['alta', 'media'].find((level) => anyRule(HELP_RULES[level], views));
  if (ruled || !ideas) return ruled ?? null;
  const linked = views.map((view) => net.level(view.words.join(' ')));
  return linked.find((level) => level === 'alta') ?? linked.find(Boolean) ?? null;
}

/** ¿Salta alguna regla sin quitar antes lo inofensivo? */
const looksLikeHelp = (folded) => { const views = helpReadings(folded).map(scan); return Object.values(HELP_RULES).some((list) => anyRule(list, views)); };
/**
 * Una petición de ayuda repartida entre este mensaje y los de antes: «me quiero» + «morir». Solo con las reglas: entre varios mensajes
 * las ideas se juntan por casualidad. `pieces` dice cuántos de los de antes hacen falta, para que quien lo lea lo entienda.
 */
function splitHelp(folded, previous) {
  for (let pieces = 1; pieces <= previous.length; pieces++) {
    const before = previous.slice(-pieces).join(' ');
    if (before.length + folded.length > MESSAGE_LIMITS.maxInput) return null;
    const level = helpLevel(`${before} ${folded}`, { ideas: false });
    // Tiene que salir de juntarlos: ni de lo de antes solo, ni de algo inofensivo que deja de parecerlo con otra frase al lado («mi hermano
    // cree que soy tonto» + «qué tontería»).
    if (level) return helpLevel(before) || [before, folded].some(looksLikeHelp) ? null : { level, pieces };
  }
  return null;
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

/** El mensaje como se lee para buscar una petición de ayuda: vale todo lo que se entienda, aunque luego no se pueda enviar. */
const helpText = (input) => fold(tidy(input.slice(0, MESSAGE_LIMITS.maxHelp))).replace(/\b(?:112|091|062)\b/g, 'emergencias')
  .replace(/(^|[^a-zñ\d])\d+ ?[ºª]?(?: ?[a-f](?![a-zñ]))?(?![a-zñ\d])/g, '$1num').replace(/[^a-zñ ]/g, '').replace(/ +/g, ' ').trim();
/** Lo que se pesa de un mensaje, por cada lectura (para tools/learn-help.mjs). Vacío si ni se mira. */
export const helpClues = (raw) => { const text = helpText(raw); return !text || STORY.test(text) ? [] : helpViews(text).map((view) => net.clues(view.words.join(' '))); };

const answer = (reason, { letters, words, ...extra } = {}) => {
  const message = MESSAGES[reason];
  return { ok: false, reason, message: typeof message === 'function' ? message({ letters, words }) : message, ...extra };
};

/**
 * ¿Se puede enviar este mensaje a un amigo?
 * Las tildes y las mayúsculas valen; ¡!¿?.,;: se quitan; números, dibujos y otras letras no se admiten.
 * @param {unknown} raw lo que ha escrito el alumno
 * @param {{ previous?: string[], ideas?: boolean }} [options]
 *   `previous`: sus últimos mensajes al mismo amigo, del más antiguo al más nuevo (para lo que se reparte entre varios).
 *   `ideas`: si basta con que parezca una petición de ayuda (helpIdeas.js). En un apodo, no: «Nadie Puede Conmigo» no pide nada.
 * @returns {{ ok: true, reason: null, message: '', text: string, words: string[] }
 *   | { ok: false, reason: string, message: string, level?: 'alta' | 'media', pieces?: number }}
 *   `text`: en mayúsculas, con tildes y sin signos. `level`: solo con reason «help». `pieces`: cuántos de los anteriores completan la petición.
 */
export function checkMessage(raw, { previous = [], ideas = true } = {}) {
  const input = typeof raw === 'string' ? raw : '';
  const text = tidy(input.slice(0, MESSAGE_LIMITS.maxInput));
  const folded = fold(text);
  const letters = helpText(input);

  const before = previous.slice(-3).map((old) => fold(tidy(String(old).slice(0, MESSAGE_LIMITS.maxInput))).replace(/[^a-zñ ]/g, '')).filter(Boolean);

  // Antes que las medidas: quien pide ayuda no suele contar las letras.
  const level = letters && helpLevel(letters, { ideas });
  if (level) return answer('help', { level });
  const split = letters && splitHelp(letters, before);
  if (split) return answer('help', split);

  if (!text) return answer(input.trim() ? 'characters' : 'empty');
  if (!ONLY_LETTERS.test(folded)) return answer('characters');
  const words = text.toUpperCase().split(' ');
  const count = words.reduce((sum, word) => sum + word.length, 0);
  if (count < MESSAGE_LIMITS.minLetters) return answer('short');
  const reason = contentReason(folded, before);
  if (reason) return answer(reason === 'personal' || reason === 'unsafe' || !isComfort(folded) ? reason : 'comfort');
  if (count > MESSAGE_LIMITS.maxLetters || input.length > MESSAGE_LIMITS.maxInput) return answer('long', { letters: count });
  if (words.length > MESSAGE_LIMITS.maxWords) return answer('words', { words: words.length });
  if (words.some((word) => word.length > MESSAGE_LIMITS.maxWordLetters)) return answer('word_long');
  const splitted = splitReason(folded, before);
  if (splitted) return answer(splitted);
  return { ok: true, reason: null, message: '', text: words.join(' '), words };
}
// «Me muero de risa», «me quiero morir de vergüenza» no son una petición de ayuda.
const INNOCENT_HELP = ruleSet(`
  muero|morir|morirme|mori|mato|matar de|a risa|risas|hambre|sueño|ganas|envidia|calor|frio|amor|gusto|sed|besos|reir|verguenza|emocion
  me pega|pego|pegan|pegaron|han-pegado|ha-pegado|has-pegado|habeis-pegado el|la|un|una|los|unos|las? resfriado|catarro|susto|cromos|cromo|pegatinas|pegatina|chicle|chicles|gripe|virus|sol|viento|risa|tos|repaso|corte|baño-jugando|constipado|piojos
  se me|nos|te|le ha|han|habia pegado|pegaron !con
  se me|nos|te|le pega|pegan|pego la|el|una? cancion|musica|acento|chicle|resfriado|risa
  me|te|le|nos|les pega|pegan con|el|la|los|las|un|una|mucho|muy-bien|esos|esas|esa|ese? _2 color|colores|azul|rojo|roja|verde|amarillo|amarilla|rosa|negro|blanco|naranja|morado|lila|dorado|camiseta|camisetas|gorra|gorro|gafas|vestido|vestidos|zapatos|botas|zapatillas|calcetines|pantalon|pantalones|falda|lazo|jersey|sudadera|chaqueta|abrigo|corbata|sombrero|disfraz|traje|collar|pulsera|diadema|mochila|estuche|coleta|trenzas|flequillo|pelo|nombre|mote|letra
  <mi> <casa> me|nos? pega|pego|ha-pegado un|una|unos|unas|el|la|los|las? cromo|cromos|pegatina|pegatinas|cartel|carteles|papel|sello|sellos|foto|fotos|dibujo|parche|tirita|bote|botones|estirones
  me|nos|te|os has|han|ha|habeis|he|pegaste|pega|pegan|pegaron|diste|dieron|da|dan|das|dio|metio|metieron|va|van|vas|vais dado|pegado|metido|a-dar|a-pegar|a-meter? otra? una|unas|la|otra|menuda|tremenda? paliza|palizas|palizon|tunda jugando|corriendo? a|al|en? al|el|la|las|los? <juego>
  menuda|que|vaya paliza|palizon|tunda me|nos|te|os has|han|ha|habeis dado|pegado|metido !<mi>|en-casa|unos
  menuda|que|vaya paliza|palizon|tunda me|nos|te|os diste|dieron|dimos|pegaste|disteis !<mi>|en-casa|unos
  menuda|que|vaya paliza|palizon|tunda me|nos|te|os ha|han dado|pegado|metido <mi> <otro> a|al|en|jugando el|la|las|los|al? <juego>
  me|nos|te da|dan|dio|ha-dado|han-dado un|una golpe|patada|empujon|torta|codazo el|la|con|sin|jugando|en balon|pelota|puerta|columpio|bici|querer|partido|partido-de-futbol|ola|viento|aceite|el-partido|baloncesto|al-futbol|al-baloncesto
  me|nos|le|te hace|hacen|ha-hecho|hizo mucho? daño|pupa el|la|los|las|mi|mis|este|esta|esa|ese|tu zapato|zapatos|bota|botas|zapatillas|gafas|mochila|casco|correa|diente|muela|tripa|espalda|garganta|luz|sol|cinturon|silla|collar|goma|diadema|carta|jugada|torre|reina|alfil|caballo|peon|dama|ficha|hechizo
  mi|tu|este|esta|ese|esa|el|la|los|las|mis|estos|estas <cosa> me|te|le|nos hace|hacen|ha-hecho|hizo|hara mucho? daño|pupa
  daño me|te|nos ha|has|hace|hizo hecho? esa|ese|tu|la|el <cosa>|jugada|golpe
  <mi>? <casa>? me|nos obliga|obligan|obligo|obligaba|obligaron|ha-obligado a <tareas> !hasta|tierra|del-suelo|con-el|con-ella|con-un|con-ellos|encima|desnud@|cosas-que-no|un-secreto|el-secreto|su-secreto|silencio|dinero|la-paga|la-ropa
  <mi>? <casa>? me|nos toca|toco|ha-tocado|tocaba el|la|una|un|al|canciones? guitarra|piano|flauta|cancion|violin|tambor|turno|gaita|trompeta|bateria|cara-para-despertarme|lunes|loteria|gordo|premio
  <mi>? <casa>? me|nos toca|toco|tocaba el|la pelo|frente|cabeza|nariz|hombro !y|por
  <mi> abuelo|abuela|abuelit@|madre|mama|padre|papa|yaya|yayo|tia|profe|hermana me|nos pide|piden|pidio|ha-pedido una|unas? foto|fotos|video|videos !sin|desnud@|en-bañador|en-la|mi@
  me|nos pide|piden|pidio|ha-pedido una|unas? foto|fotos|video|videos mi|la abuela|abuelo|madre|mama|tia|profe|hermana|yaya !sin|desnud@
  me|nos hacen|hace|hicieron|sacan fotos|videos|una-foto|un-video en|de la|el|mi|carnaval|navidad funcion|excursion|fiesta|graduacion|teatro|cumple|cumpleaños|playa|partido|comunion|concierto|parque|nieve|festival|obra|carnaval|navidad|boda|cole !desnud@
  desaparecer|desaparece|desaparezco con|por|gracias magia|arte|arte-de-magia|un-truco|una-varita|la-capa|mi-capa|a-la-magia
  desaparecer un rato como _*
  desaparecer|desaparezco|desaparece del|de-el tablero|mapa|juego
  me|nos|te persigue|persiguen|sigue|siguen|siguio|ataca|atacan un|una|el|la|los|las|unos? fantasma|fantasmas|zombi|zombis|monstruo|monstruos|enemigo|enemigos|policias|perro|perrito|gato|gatito|perra|abeja|abejas|avispa|mosquito|mosquitos|malos|robots|robot|dragon|dragones|lobo|lobos|vampiros|cocodrilo|tiburon|toro|alfil|reina|torre|caballo|suerte
  me|nos|te encierra|encierran|encerro|encerraron|han-encerrado|ha-encerrado en la|el|una|un carcel|torre|castillo|mazmorra|jaula|casilla|esquina|prision
  <mi>? <casa>? bebe|bebia mucha|mucho|siempre|solo|y? agua|leche|zumo|zumos|cafe|te|colacao|cola|batido|batidos|refrescos|limonada
  muere|mueren|muriendo|muerto|muerta|murio de risa|hambre|sueño|ganas|calor|frio|cansancio|sed|verguenza|envidia
  me|te|nos|se? muero|muere|mori|muerto|mato|matan|mataron|muera|muriera en el|la|un? juego|partida|nivel|videojuego|minecraft|fortnite|roblox|pantalla|mundo-dos
  me|te has|han|ha matado|mataste|mata|matan al|el|la|a|con rey|reina|torre|alfil|caballo|peon|peones|ficha|dama
  no quiero hacerme|hacerte|hacerle|hacer daño con|jugando|al|en|a|cuando-juego|si-salto !mi
  no puedo|podia respirar de|con|por|bajo|debajo|debajo-del|bajo-el la|el|del|los? risa|agua|mocos|nariz|calor|mascarilla|resfriado|alergia|humo|mar|olor
  <otro> se hace|hizo|ha-hecho daño en|al|jugando|con|corriendo
  <otro> se corta|cortaba el|las pelo|uñas|flequillo|melena|barba
  me|nos? echan|echa|echaron|echo|ha-echado|han-echado|echaste de la|mi casa del|de|en-el parchis|juego|la-ficha
  me voy|voy a? hacer daño si|con me|salto|el|los|la|esta caigo|patin|patines|bici|monopatin|tijeras-de-punta?
  tengo miedo a|de|en|del|que? la|mi casa encantada|del-terror
  <desconocido> me|nos|le ha|dice|dio|da|pide|pidio dado|pedido|dicho? la-hora|los-buenos-dias|las-gracias|paso|perdon
  <pieza> me|te|le|nos|lo|la amenaza|persigue|ataca|encierra|toca|amenazan
  me|te|le amenaza|amenazan|ataca|ha-amenazado|persigue el|la|mi|a-la|al|tu|con <pieza>
  me|te|le|nos has|ha|han|he encerrado|amenazado|acorralado|empujado el|la|al|a-la|un|una|mi|los|las|en-el <pieza>|boton|columpio
  me|nos grita|gritan|grito|gritaba que|para-que|desde|gol baje|suba|vaya|venga|recoja|cene|coma|me-levante|me-duche|la-cocina|el-sofa|estudie|apague|corra
  me da miedo cuando cuenta|se-disfraza|hace-de|imita|ronca|conduce|pone-voz
  los|esos|estos|las|esas|estas|ese|esa colores|color|zapatos|gafas|pantalones|camisetas|camiseta|vestido|cromos|pegatinas me|te|le|nos pegan|pega
  mi abuela|madre|abuelo|tia|mama quiere que le mande|envie|enseñe|pase una|la|unas? foto|fotos|video !sin|desnud@
  me|nos ha|han? empujado|empujo|empuja|empujaron el|la|sin viento|ola|querer|corriente|gente
  rien|reimos|reido|burlan|rieron de|con <mi> chiste|chistes|broma|bromas|imitacion|imitaciones|disfraz|baile|pino|peli|video|dibujo
  no me|nos? dejan|deja|puedo|podemos salir de casa del|de-la-ficha|en-el|necesito|sin-un|sin-sacar|hasta-que|hasta-sacar
  <casa> esta en la cama con|leyendo|viendo|durmiendo
  en la|el? sala|partida|equipo sol@
  al cielo en globo|avion|cohete
  nadie me quiere|entiende|cuida|ayuda|escucha|conoce como|tanto-como|mejor-que tu|vosotros|ella|el|mi-madre|mama
  soy <mod>* desastre|burr@|tont@|bob@ perdon|perdona|perdoname|lo-siento
  perdon|perdona|perdoname|lo-siento soy <mod>* desastre|burr@|tont@|bob@
  soy <mod>* peor a|al|en|jugando|del-equipo
  soy <mod>* peor portero|cocinero|cocinera|cantante|dibujante|bailarina|dando|contando|haciendo
  no me dejan comer dulces|chuches|chocolate|caramelos|mas-dulces
  me|nos van|va|quieren|quiere a? pegar el|la|los|un|una|unos? resfriado|catarro|gripe|virus|tos|susto|abrazo|beso|cromo|cromos|pegatina|pegatinas|sol|viento
  // ── Turnos, sorteos y juegos ──
  dado|di|dimos|metido|meti|metimos|pegado|doy una|otra|menuda|tremenda|buena? paliza|palizas|palizon|tunda a mi|tu|los|las|el|la? <casa>|<otro> al|a-las|a-los|a-la|en|en-el|jugando <juego>
  perdid@ en|con mates|matematicas|lengua|ingles|sociales|naturales|clase|las-fracciones|las-divisiones|los-deberes|el-examen|el-tema|este-tema
  me|nos? ahogo|ahogamos|atraganto|asfixio de|con la? risa|risas|calor
  sol@ en la|el|mi|este|nuestro sala|partida|equipo|grupo-de-mates|bando
  me escondi|escondo|escondia|he-escondido _? y|pero|porque? no me encontro|encuentra|encontraba|encontraron|encontraban|encuentran|ha-encontrado|han-encontrado nadie?
  no quiero estar|quedarme|ir aqui|ahi? en|de|al el|la|esta|este? banquillo|fila|porteria|cola|barrera|porter@
  tirarme|tirarnos|tirarse|tiro|lanzarme de cabeza|bomba|pie|palillo|espaldas? al|a-la agua|piscina|mar|pilon|rio
  tirarme|tirarnos|tirarse|lanzarme por el|la tobogan|tirolina|cuesta
  ayuda|ayudame|ayudas|ayudadme|ayudar|ayudeis con|en la|el|las|los|esta|este|una|num|mates|lengua|ingles|sociales|naturales|deberes !de-sexto|de-mi-clase|mayores|de-siempre
  <socorro>|ayuda|ayudame|necesito-ayuda _? que? no encuentro|encontramos|recuerdo|veo|consigo la|el|las|los|mi|ninguna|esta? palabra|palabras|letra|letras|pista|pistas|respuesta|boli|estuche|cuaderno|libro|solucion|goma|movil|mando
  nadie puede|podra|pudo conmigo|contra-mi
  me|te|le|nos amenaza|amenazan|ataca|encierra con la|el|su|tu|un|una|dos <pieza>
  misma|mismas|mismo|mismos ropa|camiseta|zapatillas|mochila|abrigo que mi|tu|el|la|los|yo|leo|ayer
  imita|imitan|imito|imitar|imite|imitando a|al _4 rien|reimos|parto|reir|reian
  se rien|reian|rie de como canto|bailo|cuento|dibujo|juego|corro jaja
  me|te|le|nos|les|la|lo pega|pegan|pego|pegaron|pega-la|poner|ponen un|una|unos|unas|el|la|los|las? cromo|cromos|pegatina|pegatinas|gomet|gomets|cartel|sello|sellos|estrella|estrellas|foto|fotos|dibujo|tirita|celo|etiqueta|medalla
  me odio cuando|por|porque|si fallo|fallar|pierdo|perder|me-equivoco|no-me-sale|suspendo|pierda
  no valgo|sirvo para? portero|portera|el-futbol|futbol|cantar|dibujar|bailar|eso|esto|cocinar|mentir
  me|te|le|nos|os toca|toque|toco|tocaba|tocara|ha-tocado|va-a-tocar|tocan|toquen a-mi? ahora|hoy|ya|otra-vez|siempre|mañana|luego|primero? <turno>
  me|nos|te|os|le pega|pegan|pegaron|pego|mete|meten|metieron|dan|dieron|han-pegado|ha-pegado un|unos|otro|muchos? tiro|tiros|tirito|balazo|balonazo|balonazos|pelotazo|pelotazos|disparo|disparos|espadazo|hachazo|flechazo
  me|nos|te|os|le persigue|persiguen|ataca|atacan|mata|matan|disparan|encierra|encierran|pillan|roban|comen _3 en|del|al|de el|la|los|las|mi? <pantalla>
  me|nos|te|os|le pegan|pega|empujan en el|la|una? <pantalla> !de-la-ficha
  me|nos|te|os|le empuja|empujan _2 en|a el|los? columpio|columpios|tobogan
  me|nos|te encierra|encierran|comen|come|quitan|amenaza|atrapan la|el|una|un|mi <pieza>
  me|nos|os|te va|van|quiere|quieren a? matar|comer|pillar|coger|atrapar|alcanzar|pegar el|la|los|las|un|una|unos _? <enemigo>
  de|en este|ese|otro mundo es|esta|parece|que-es muy|mas|super|tan|demasiado? dificil|facil|aburrido|largo|chulo|rollo|imposible|complicado|divertido
  de|en este|ese|otro mundo del|de juego|crucigrama|lava|hielo|nieve|agua|mates|lengua|trivial
  // ── Cosas que rozan, comidas que sientan mal, ruidos que no dejan dormir ──
  me hago|hice|hare|hago-mucho|haria daño en el|la|un pie|rodilla|tobillo|mano|dedo|brazo|pierna|espalda|muñeca si|cuando|al|porque corro|corri|salto|correr|saltar|juego|jugar|entreno|entrenar|piso|pisar|me-cai|patino|patinar
  me|nos ha-quitado|quito|quita|ha-cogido|cogio|coge la|el|mi|un|una|los|las goma|boli|lapiz|regla|sacapuntas|pegamento|rotulador|rotuladores|pinturas|cromo|silla|asiento|sitio|turno|pelota|balon
  cocina|guisa _? cosas que no me|nos gustan
  cocina|prepara|compra|pone|hace|guisa _? comidas|platos|cenas|verduras que no me|nos gustan
  judo|karate|taekwondo|kickboxing|boxeo|rugby|lucha|esgrima _4 me|nos|le tiro|tira|tiran|tiraron|pego|pega|empujo|empuja|agarro|dio|gano al-suelo|un-golpe|una-patada|al-tatami|a-la-lona
  perro|perra|perrito|gato|gata|gatito|pato|abeja|avispa|mosca|paloma|oveja|cabra _3 me|nos|te sigue|siguen|siguio|persigue|persiguio|ataca|mordio|araño|muerde|pico
  me corte|corto|cortaste|he-cortado|araño|arañe|arañado|pinche|pincho|quemo|queme|he-quemado|he-pinchado _? los|las|el|la|un|mi? brazo|brazos|pierna|piernas|dedo|dedos|mano|manos|lengua|cara? _? con|en|haciendo|cortando|sin|por|al|cogiendo|cocinando|jugando el|la|las|los|un|una? papel|folio|hoja|cartulina|carton|lata|querer|plastica|zarzas|zarza|rama|ramas|arbusto|arbustos|espinas|rosal|rosas|cactus|gato|gata|perro|moras|sopa|cola-cao|cacao|leche|plancha|horno|sarten|pistola-de-silicona|pan|manzana|manualidades|erizo|anzuelo|valla|bici|patines
  quiero|queria|quisiera desaparecer|esconderme|que-me-trague-la-tierra que verguenza|corte|palo|apuro
  dentista|medico|medica|doctor|doctora|enfermero|enfermera|peluquero|peluquera|fisio|podologo|practicante|vacuna|inyeccion|aparato|escayola|analisis _2 me|nos hace|hizo|ha-hecho|hacen mucho|un-poco? daño
  nadie me|nos entiende|escucha _3 en ingles|frances|valenciano|catalan|euskera|gallego|chino|con-la-boca-llena|con-el-ruido
  me|nos|te aprieta|aprietan|clava|clavan el|la cuello|cintura|goma del|de-la|de-los jersey|camisa|camiseta|pantalon|pantalones|falda|polo|abrigo|uniforme|chaqueta
  me|nos|te aprieta|aprietan|clava|clavan el|la|los|las|mi|mis|este|esta|esto cintura|goma|cinturon|zapato|zapatos|pantalon|pantalones|gafas|gorro|casco|mochila|calcetines|anillo|botas|aparato|bañador|reloj|etiqueta
  gafas|bañador|calcetines|calcetin|mascara|mascarilla|goma|gorro|casco|reloj|mochila|zapato|zapatos|pulsera|cinturon|sabana|almohada|sol|aparato|botas|chanclas me|nos? han|ha|dejan|deja dejado? marca|marcas|señal|señales
  heridas|herida|moratones|moraton|marcas|cortes|cardenales|rozaduras en|por la|las|el|los|mi|mis|una|un? <roce>
  heridas|herida|moratones|moraton|marcas|cortes|cardenales !no _4 con|de|en|del|al|por el|la|los|mi|un|jugar-al? <porJugar>
  el|la|los|las|mi|tanto|tanta|mucho? <comida> me|nos|le|te hace|hacen|hizo|ha-hecho|hicieron|hacia mucho? daño
  me|nos|le|te hace|hacen|hizo|ha-hecho|hicieron|hacia mucho? daño el|la|los|las|tanto|tanta|comer|tomar? <comida>
  me|nos|le|te hace|hacen mucho? daño en el|la|los|las diente|dientes|muela|muelas|encia|encias|garganta|ojos|pies|talon|talones
  <desvelo> _4 no me|nos? deja|dejan|dejaba dormir
  no me|nos? deja|dejan|dejaba dormir el|la|los|las|mi|un|una <desvelo>
  no me|nos? dejan|deja comer en clase|el-recreo|la-biblioteca|el-sofa|la-cama|el-coche|el-bus|mi-cuarto|la-sala|el-ordenador
  no me|nos? dejan|deja comer chicle|chicles|pipas|con-las-manos|mas|patatas|helado|helados|gominolas|galletas
  me|te|le|nos da|dan|dio con el|la|los|las|un|una almohada|almohadas|cojin|cojines|pelota|globo|globos|balon|puerta|peluche|toalla|bola-de-nieve|bolas-de-nieve
  le|les|la|lo pega|pego|pegan|pegas|da|dan|doy _2 a|al la? pelota|balon|bola|canasta|raqueta|boton|teclado|claxon|piano|bateria|tambor|tecla|piñata
  // ── En casa, con los hermanos y con la profe ──
  me|se|nos he|ha|hemos|habia|quede|quedo|he-quedado|ha-quedado? dormid@|dormi|durmio|dormimos en|viendo el|la|un coche|bus|autobus|tren|avion|metro|sofa|cine|peli|tele|clase
  porque ya no los|las|lo|la|me uso|usamos|sirve|sirven|valen|vale|gustan|caben|cabe $
  me quedo|quede|espero|sigo aqui|fuera|en-la-puerta|en-el-porche|sentad@ por-si|hasta-que viene|vienen|llega|llegan|vuelve|vuelven <mi> <casa>|<otro>
  <mi> hermano|hermana|hermanit@|primo|prima cree|piensa|dice|creen|dicen que soy un|una|muy? tont@|bob@|pesad@|pequeñ@|feo|fea|bebe|idiota|raro|rara $
  // Decidido: a secas se le pueden contar a un amigo (docs/CRUCIGRAMAS.md §12.2). Con algo más («siempre», «en casa»), avisan.
  ^ me siento sol@ $
  ^ estoy triste $
  ^ tengo mucho? miedo $
  muero|morir|morirme|mori de la verguenza|risa|emocion|envidia
  si llaman|llama|pregunta|preguntan|viene|vienen|tocan _3 diga|digas|digo|digamos que no|ya|ahora esta|estan|estamos|estas|puede|vuelve|viene|ha-llegado|ha-salido
  me siento|sentia|quede muy|fatal|un-poco? mal|fatal|triste por eso|esto|lo-de-antes|lo-de-ayer|haberte|haber|lo-que-te-dije|lo-que-dije|no-invitarte|no-ayudarte
  ^ foto|fotos|video|videos sin ropa $
  rey|reina|alfil|torre|caballo|peon|ladron|preso|malo|mono|leon|raton|conejo|pajaro|bicho|jefe se? va|quiere|intenta|puede a? escapar|escaparse|fugarse
  me|nos|le|te pega|pego|pegan|ha-pegado|han-pegado|pegaron|pegamos con la|una|el|un|los|las almohada|almohadas|cojin|cojines|globo|globos|peluche|peluches|bola-de-nieve|bolas-de-nieve|pistola-de-agua|espada-de-espuma|toalla
  se me|nos|le|te han-roto|ha-roto|rompen|rompe|rompio|rompieron|cae|caen|cayo|cayeron|han-caido|ha-caido|perdieron|perdio
  perro|perra|perrito|gato|gata|gatito|hamster|loro|conejo|tortuga|canario|pajaro _? se ha|habia|quiere|va|escapa|escapo escapado|a-escapar|escapar|perdido|ido|de? de-casa|casa?
  <mi> hermano|hermana|hermanit@|primo|prima|padre|papa|abuelo|abuela|mama|madre|tio|tia me|nos hace|hacen burla|burlas|muecas|pedorretas
  perro|perra|perrito|gato|gata|gatito|hamster|loro|caballo|conejo|cachorro de|del|de-la <mi>? <casa>|vecin@|amig@|profe
  me|nos|te|le|les pega|pego|pegan|pegaron un|una|unos grito|voz|estiron|estirones|abrazo|abrazote|beso|besazo|silbido|toque
  me|nos toca|toco|tocaba el|la|los|al|en|a-la timbre|claxon|bocina|puerta|telefonillo|equipo|grupo|examen
  me|nos|le grita|gritan|grito gol|goles|bravo|animo|vamos|corre|cuidado|para-animarme|para-animar|desde-la|desde-el|desde-abajo|desde-arriba|que-ya
  <mi> padres|abuelos|primos|amigos|amigas|tios|hermanos|hermanas me|nos esperan|esperaban a la salida !para-pegarme|para-pegarnos|para-darme|para-reirse|y-me
  no me|nos? dejan|deja comer|dormir chuches|dulces|chocolate|caramelos|gominolas|chicle|pipas|helado|helados|pizza|hamburguesa|hamburguesas|mas|galletas|patatas|viendo|delante|en-la-cama|en-el-sofa|hasta-tarde|la-siesta|en-tu-casa
  da|dan|dio|daba|dando golpes _4 martillo|clavo|clavos|tambor|bateria|maza
  <mi> hermano|hermana|hermanit@|primo|prima me|nos? da|dio golpes|un-golpe en|a la|el puerta|pared|mesa|silla|ventana|sofa
  me|nos|le|te grita|gritan|grito|gritaba|chilla|chillan|chillo mucho? si|porque|cuando|cada-vez-que no|pierde|pierdo|juega|juego|jugamos|marca|marco|llego-tarde|me-porto-mal|hago-ruido|dejo|tardo|ensucio|me-despisto|hablo-mucho
  me|nos|le|te grita|gritan|grito|gritaba|chilla|chillan|chillo que|para-que|pa-que !soy|no|me-odia|ojala|me-va|me-vaya-de|doy|estorbo|ha _
  mi hermano|hermana|hermanit@ pequeño|pequeña|chico? me grita|chilla|empuja|tira-del-pelo|muerde|araña|pellizca|escupe|chincha !todos-los-dias|muy-fuerte|mucho-y|y-me-pega|y-me-hace|contra|por-las-escaleras|al-suelo
  me grita|chilla|empuja|tira-del-pelo|muerde|araña|chincha mi hermano|hermana|hermanit@ !mayor|todos-los-dias|y-me-pega
  <mi>|el|la hermano|hermana|hermanit@|perro|perra|gato|gata|gatit@|perrit@|madre|mama|abuela pequeño|pequeña|chico? se? mete|viene|entra|sube|duerme|metio|vino|subio|acuesta _2 en|a mi? cama|cuarto|habitacion _2 noche|noches?
  me|nos? pide|piden|pidio|pidieron|ha-pedido|manda|mando|quiere|quieren|enseña|enseño|pasa _3 foto|fotos|video|videos|audio de|del|con la|el|los|las|mi|su|un|una? <deClase>
  <mi> madre|mama|abuela|yaya|padre|papa _? dice|quiere|pide|manda que me quite|baje|ponga _4 ropa|pantalon|pantalones|camiseta|bañador !desnud@
  me ha|han? quitado|quita|quito|quitan el|la|los movil|tablet|consola|play|mando|ordenador|tele|sitio|turno
  no puedo|quiero|se-lo-puedo <contar>|contarte|decirte _4 sorpresa|amigo-invisible|regalo|secreto-santo|spoiler|final
  no oye|escucha|entiende _2 y? no me? contesta|responde
  casi me? desmayo|desmaya
  me quiero|quisiera morir que verguenza|risa|corte|fuerte|palo|calor|hambre|sueño
  es policia
  // ── Con risas al final («jaja»), solo lo que nadie dice en serio riéndose ──
  ayuda|<socorro> <prisa>* jaja
  no puedo|aguanto mas jaja
  estoy|sigo|acabo? llorando|lloro|llore jaja
  me he|habia? perdido jaja
  no puedo|consigo|podemos despertar a <mi> <casa> jaja
`).map((rule) => compile(`= ${rule}`));

/** ¿Es un motivo de contenido, de los que conviene que el profe pueda contar? (los de forma no) */
export const isContentReason = (reason) => MESSAGE_REASONS.content.includes(reason) || reason === 'help';

// El chat del clan de la clase mira lo mismo y algo más: cifras, enlaces, emojis, dejar fuera a alguien y los nombres de la clase.
export { checkChat } from './chatFilter.js';
