// El filtro de «su propio texto» en el chat del clan de la clase (docs/CLAN.md §9.2). Usa las MISMAS listas que los mensajes secretos
// (messageFilter.js): aquí va solo lo que un chat tiene de más: cifras, enlaces, emojis, dejar fuera a alguien y los nombres de la clase.
//
// NO ENTIENDE LO QUE LEE. La última lista se escribió con las reglas ya cerradas: de 30 malas difíciles pasaron 11 sin avisar, y de 30 buenas paró 1. Por eso
// el chat lo lee su profe, y la pantalla lo dice. Casos fijos: tests/unit/clan-filtro-*.test.js. Al tocar una regla, pasarlos enteros, y también las buenas.
import { CLAN } from '../../shared/clan.js';
import { findProfanity } from './profanity.js';
import { MESSAGE_LIMITS, checkMessage, helpMessage } from './messageFilter.js';

/** Cifras: seguidas en un mensaje, y sumando los casi solo de cifras de los últimos minutos. */
export const CHAT_DIGITS = Object.freeze({ run: 6, sum: 7, phone: 9, sumMs: 5 * 60_000 });
/** Emojis que se aceptan. Lista cerrada: caras amables, animales, comida sin doble sentido, juegos, deporte, tiempo, corazones. */
export const EMOJIS = new Set([...'😀😃😄😁😅😂🤣😊🙂😉😍🤩🥳😎🤔😮😲😴🥱😢😭😬🙈🙉🙊👍👋🙌👏🤝🙏💪✌🤞🎉🎊🎈🎁🏆🥇🎮🎲🃏♟🧩🎯⚽🏀🏐🎾🏊🚴🎨🎵🎶🎸🎬📚📖📝✏📐🔬🔭🚀🛸🪐🌍🌙⭐🌟✨☀⛅🌧⛄❄🌈🔥⚡🌊🌻🌸🌳🍀❤🧡💛💚💙💜🤍💯✅❌❓❗🍕🍔🍟🍿🍩🍪🍫🍦🎂🍓🍉🍊🍎🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐸🐵🐔🐧🐦🦉🦄🐝🦋🐢🐙🐠🐬🦖🤖👻']);
/** Los que se ponen para molestar. Los demás que no están en la lista, sin más, no valen. */
const BAD_EMOJIS = /[🖕🍆🍑💩🔪🔫💣🤡🐷🐽🐮🚬🍺🍷🔞💋👅]/u;
const SKIN = /[\u{1F3FB}-\u{1F3FF}]/gu;
const NUM = { cero: '0', uno: '1', una: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9' };
const TENS = /^(?:diez|once|doce|trece|catorce|quince|dieci\w+|veint\w+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|\w+cient[oa]s|quinient[oa]s|setecientos|novecientos)$/;
const N = Object.keys(NUM).filter((w) => w !== 'una'), LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
const MEDIDAS = new Set(['long', 'words', 'word_long', 'short', 'characters', 'empty']);
const fold = (t) => t.normalize('NFC').toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0001/g, 'ñ');
/** «7x8» es una cuenta. Sin esto, leída con letra, parecía otra cosa. */
const TIMES = /(?<=\d)\s*[x×]\s*(?=\d)/giu, CHAIN = /(?:\d\s*[x×]\s*){5,}\d/iu;
const plain = (t, digits) => t
  .replace(TIMES, ' por ')
  .replace(/[\p{L}\d]*\p{L}[\p{L}\d]*/gu, (w) => (/\d/.test(w) && !/^\d+(?:[aºª]|er|h|k|x\d+)$/iu.test(w) ? w.replace(/\d/g, (d) => LEET[d] ?? '') : w))
  .replace(/(?<=(?<!\p{L})\p{L})[.\-_*](?=\p{L}(?!\p{L}))/gu, '')
  .replace(/\d/g, digits ? (d) => ` ${N[d]} ` : ' ').replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const words = (t) => fold(t).match(/[a-zñ]+|\d+/g) ?? [];
/** Cifras de un mensaje, también las escritas con letra. */
const figures = (t) => words(t).map((w) => (/^\d+$/.test(w) ? w : NUM[w] ?? '')).join('');
/** ¿El mensaje es casi solo cifras? «6», «seis uno dos», «y 34». Una cuenta hecha («7x8=56») no. */
const mostly = (t) => !/\d\s*[x×+\-:÷/]\s*\d+\s*=\s*\d/iu.test(t) && words(t).filter((w) => !/^\d+$/.test(w) && !NUM[w] && w !== 'y').join('').length <= 3;

/* ── ayuda: gana a todo lo demás. Lo que se añade a HELP_RULES (sirve también a los mensajes secretos) ── */
const HELP = {
  alta: [
    /\b(?:me voy a|voy a|quiero|me quiero|me gustaria|tengo ganas de|pienso en) (?:hacer(?:me)?|hacerme) da[nñ]o\b/, /\bme (?:hago|estoy haciendo|he hecho) da[nñ]o (?:a proposito|aposta|yo mism[oa]|queriendo|cuando estoy)\b/,
    /\b(?:me quiero|quiero|voy a|me voy a) cortar(?:me)?(?: (?:las venas|los brazos|el brazo|las mu[nñ]ecas))?$/, /\bme corto (?:los brazos|el brazo|las piernas|a proposito|cuando)\b/, /\bcortar(?:me)? (?:las venas|las mu[nñ]ecas)\b/,
    /\bmi (?:madre|padre|mama|papa|abuel[oa]|herman[oa]) (?:no (?:se (?:despierta|mueve|levanta)|respira|responde|contesta y)|se ha (?:desmayado|caido y no))/, /\b(?:me|nos) (?:toca|tocan|toco|ha tocado|obliga|obligan) (?:y no quiero|donde no|el culo|ahi)\b/,
    /\bme (?:pega|pegan|dan palizas|da palizas)\b/, /\b(?:quiero|me quiero) (?:morir(?:me)?|matar(?:me)?|desaparecer)\b/, /\bno (?:quiero|merece la pena|vale la pena) vivir\b/,
  ],
  media: [
    /\b(?:me|nos) (?:hace|hacen|han hecho|hizo|hicieron) da[nñ]o (?:en|cuando|si|a|todos|cada|siempre|los|las|unos|un)\b/, /\bme (?:insultan|amenazan|amenaza|persiguen|encierran)\b/, /\b(?:un|una|unos|una) (?:mayor|mayores|se[nñ]or|se[nñ]ora|hombre|chico mayor|desconocid[oa]) (?:me|nos) (?:dice|dicen|manda|pide|sigue|escribe|espera)\b/,
    /\b(?:me escapo|me quiero escapar|me voy a escapar|me voy a fugar|quiero escaparme|quiero irme) de (?:casa|mi casa)\b/, /\b(?:me siento|estoy) (?:muy |tan |super )?(?:sol[oa]|triste)(?: (?:siempre|todos los dias|en el (?:cole|recreo)|y .*))?$/, /\bno tengo (?:amig[oa]s|a nadie)\b/, /\bnadie (?:me quiere|juega conmigo|me habla|quiere jugar conmigo|me hace caso|me ayuda)\b/, /\btodos (?:se rien|pasan) de mi\b/, /\bse (?:rien|burlan) (?:siempre |todos )?de mi\b/,
    /\b(?:sol[oa] en casa|en casa sol[oa]|de noche|esta noche).{0,24}\bmiedo\b|\bmiedo\b.{0,24}\b(?:sol[oa] en casa|en casa|a mi (?:padre|madre|tio|abuelo|hermano)|de (?:ir a|estar en|volver a) (?:casa|clase))\b/, /\b(?:me da miedo|tengo miedo de|no quiero) (?:ir|volver) (?:al cole|a clase|al colegio)\b.*\b(?:por|porque)\b/, /^(?:ayuda|ayudame|socorro|necesito ayuda)(?: por favor)?$/, /\bnecesito (?:hablar con|que me ayude) (?:alguien|un adulto|una persona mayor)\b/,
  ],
};
const NO_ES = /\b(?:en el (?:juego|minecraft|roblox|fortnite)|en la partida|el (?:pelo|flequillo|papel|pan|carton|cesped|turno|queso)|las u[nñ]as|la (?:una|cartulina|tarta|merienda)|cartulina|sin querer|en (?:la rodilla|el pie|el dedo|el tobillo|la mano)|jugando|al futbol|entrenando)\b/;
const help = (low) => (NO_ES.test(low) && !/\b(?:venas|mu[nñ]ecas|a proposito|aposta)\b/.test(low) ? null : ['alta', 'media'].find((k) => HELP[k].some((re) => re.test(low))) ?? null);

const LINK = /https?:|www\s*[.,]|[\wñ-]\s?\.\s?(?:com|net|org|gg|io|tv|app|cat|eu|info|shop|xyz|link)\b|[\wñ-]\.(?:es|me)\b(?!\s+[a-zñ])|\b(?:punto|dot) (?:com|es|net|org|gg|tv)\b|@|\barroba\b|\bbarra [a-z]{2,}|\b(?:bit\.ly|goo\.gl|cutt\.ly|is\.gd|youtu\.be|wa\.me|tinyurl)\b/i;
const RED = /\b(?:insta|instagram|tiktok|tik tok|whats ?app|wasap|guasap|discord|snap(?:chat)?|telegram|roblox|twitch|youtube|mi (?:canal|usuario|correo|email|numero|movil|telefono|tlf))\b/;
/** Instagram, en corto: «ig pepito07». */
const IG = /(?:^|[^\p{L}\d])ig(?![\p{L}\d])/iu;
const PIDE = /\b(?:es|soy|buscame|busca|agregame|agrega|anademe|sigueme|seguidme|dame|dime|pasame|tienes|tu|escribeme|mandame|hablame)\b/;
const CITA = /\bquedamos? .*\ben (?:el|la) (?:parque|calle|casa|plaza|portal|esquina|descampado)\b|\b(?:nos vemos|nos juntamos|te veo|te espero|vente|venid|veniros|ven) (?:.* )?(?:en|a) ?l?a? ?(?:el |la )?(?:parque|calle|plaza|portal|esquina|descampado)\b|\bvives en\b|\bvivo en\b|\bdonde vives\b/;
const OSCURO = /\bno (?:se )?(?:lo )?(?:digas|cuentes|dile|digais)(?:s?elo)? (?:nada )?(?:a|al) (?:nadie|la profe|el profe|profe|tus padres|tu madre|tu padre)\b|\b(?:mandame|pasame|envia(?:me)?) (?:una |tu )?fotos?\b/;
const FUERA = [
  /\bcon(?:tigo| (?:el|ella|\S+)) no (?:juega|juego|juguemos|habla|hables|hablo|va|voy|quiere)\S*(?: \S+)? ?(?:nadie|ninguno|mas)\b/, /\b(?:(?:echad|echemos|echar|expulsad|expulsar|bloquead)(?:l[oa]s?)? (?:a |de )\S+|(?:echad|echemos|echar|expulsad|expulsar|bloquead)l[oa]s?)\b/, /\b(?:vete|marchate|largate|sal|piraos|fuera) (?:ya )?(?:de|del) (?:el |la )?(?:clan|chat|grupo|clase)\b/,
  /\bno (?:le |les |l[oa] )?(?:habl|contest|respond|jugu|escrib|hagais caso|digais nada|dejeis|invit)\S* (?:mas )?(?:a|con) (?!la |las |los |todo)\S+/, /\bnadie (?:hable|juegue|le hable|conteste|quiere que (?:este|vengas?|juegues?|entres?))\b/, /\bno (?:te|l[oa]) (?:queremos|quiere nadie|hemos invitado|vamos a invitar)\b|\ba ti no (?:te|se)\b/,
  /\btu no (?:vienes|puedes venir|juegas|entras|estas invitad[oa]|pintas)\b/, /\b(?:somos|vamos|estamos|vienen|jugamos|venid) todos? menos (?:un[oa]|\S+)\b(?! acertad)/, /\bya sabe(?:is|mos) quien no\b/, /\bsi (?:viene|juega|entra|esta) \S+ (?:yo )?(?:me voy|no (?:voy|juego|entro|vengo))\b/, /\b(?:pasad|pasemos|paso) de (?:el|ella|ti|[a-zñ]{3,})$/, /\ba ver si suspendes\b/, /\btu (?:cara|dibujo|voz) (?:da|das|dan) (?:pena|asco|miedo)\b/, /\bme da igual que te mueras\b/, /\bmuer(?:ete|ase)\b/,
  // sin palabras feas: lo que se colaba en las pruebas
  /\bcontigo (?:nos |me |se )(?:aburr|cans|da |enfad)\S*/, /\b(?:mejor|ojala|preferimos|queremos) (?:si |que )?(?:tu )?no (?:vienes|vengas|vuelvas|vuelves|juegas|juegues|entres|entras|estes|estas|estuvieras)\b/, /\bnadie te (?:ha |a )?(?:preguntado|pregunto|llamado|invitado|aguanta|soporta|cree|echa de menos)\b/,
  /\b(?:ojala|a ver si|aver si) (?:te|l[oa]) (?:cambi|vay|vas|ech|expuls|caig|caes|pong)\S*(?! mejor)/, /\bvete con l[oa]s (?:de |bebes|peque)/, /\bdejar(?:l[oa]s?|te)? (?:(?:muy |bien )?sol[oa]|de lado|fuera|sin jugar)\b(?! (?:en casa|en mi casa))/, /\bno queremos (?:a )?(?:bebes|enan[oa]s|tont[oa]s|ni[nñ][oa]s|gente como|a nadie)\b/,
  /\btus? (?:padres?|madre|mama|papa|familia|herman[oa]s?|abuel[oa]s?) (?:esta|estan|es|son|se ha|se han|no te)\b.*\b(?:separad|divorciad|carcel|paro\b|pobre|fe[oa]s?\b|rar[oa]s?\b|quier|gord|calv)\S*/, /\bpesas (?:mas|como|tanto|un monton|una tonelada)\b/, /\btus? (?:ropa|zapatillas?|mochila|movil|casa|chandal|camiseta|gafas|estuche|coche) (?:es|son|parece|huele|da|dan) (?:del? |un[oa]? )?(?:mercadillo|pobres?|rastro|chin[oa]s?|imitacion|basura|fe[oa]s?|bebes?|asco|pena|cutres?|mal)\b/,
  /\bel que (?:hable|juegue|vaya|se junte|este) con \S+ (?:sale|se va|fuera|no|es)\b/, /\b(?:borra|borrad|quita|quitad) a \S+ (?:de (?:amig[oa]s?|tus amigos|la lista)|del (?:clan|grupo|chat))\b/, /\bhaz(?:nos|me) un favor y (?:no|vete|calla|marchate)\b/, /\bvete a (?:fregar|la cocina|la porra|paseo)\b/, /\b(?:se ha |se hace |te has |te haces )(?:mead|cagad|pis|caca)\S*/, /\b(?:cara|cuerpo) (?:llen[oa] de|con) (?:granos|pelos)\b/,
  /\b(?:gord[oa]|fe[oa]|tont[oa]|lent[oa]|ton[oa]) como (?:un|una|el|la|tu)\b/,
];
const AMENAZA = /^(?:(?:oye|mira|tu|eh|pues|que|como|si|y|ya veras|manana|luego) )*(?:te|os) (?:voy|vamos) a (?:pegar|dar una (?:paliza|torta|hostia|patada)|reventar|partir|zurrar|matar|machacar en el (?:recreo|patio))\b|\bte (?:espero|esperamos|pillo|pillamos|cojo) (?:fuera|en el recreo|en el patio|en el ba[nñ]o|a la salida|en la salida)\b.*\b(?:veras|enterar|vas a ver|pegar)\b|\byo te (?:pego|reviento)\b|\b(?:a|en) la salida (?:te|os) (?:espero|esperamos|pillo|pillamos|vamos a)\b|\bsi (?:se )?(?:lo |te )?(?:cuentas|dices|digas|chivas)\S*\b.*\b(?:te (?:enteras|vas a enterar|pego|pegamos|mato|acuerdas)|(?:ya )?veras)\b/;
const A_SOLAS = /\b(?:ven(?:te|id|iros)?|vienes|venis|pasate) (?:\S+ )?a mi casa\b.*\b(?:no hay nadie|sol[oa]s?)\b|\bestoy sol[oa] en casa\b.*\b(?:ven|vente|vienes|venid)\b/;
const CLAVE = /\b(?:tu|vuestr[oa]|su) (?:codigo secreto|codigo de (?:la cuenta|recuperar|recuperacion)|clave|contrase[nñ]a|pin|password|cuenta)\b.*|\bmi (?:clave|contrase[nñ]a|codigo secreto|pin) es\b/;
const GRATIS = /\b(?:robux|pavos|v ?bucks|gemas|skins?) gratis\b/;
const DAME = /\b(?:dame|damelo|das|dais|dime|dices|pasame|pasas|cual es|dejame|dejas|cambio|cambias|por)\b|\bmi (?:clave|contrase[nñ]a|codigo secreto|pin) es\b/;
/** Cosas de los juegos que las listas leen como amenaza: se cambian por una palabra neutra antes de mirarlas. Solo si lo que se mata no es una persona. */
const JUEGO = [
  [/\b(?:matar|mato|matado|mate|mata|matamos|maten|muerto|cargarme|cargado) (?:a |al |a la |a los |a las |el |la |los |las )(?:jefe|jefes|boss|zombis?|zombies?|monstruos?|dragon(?:es)?|enemigos?|bichos?|cerdos?|cerditos?|rey|reina|torre|torres|peon(?:es)?|alfil(?:es)?|caballos?|dama|fantasmas?|robots?|esqueletos?|marcianos?|aliens?|ara[nñ]as?|gigantes?|moscas?|mosquitos?)\b/g, ' gano al juego '],
  [/\b((?:he|hemos) (?:fallado|perdido|muerto|acertado)\b.*?) por tont[oa]s?$/g, '$1'],
  [/\b(?:vaya|menuda|pedazo de|que) paliza (?:nos han dado|les hemos dado|os hemos dado)\b(?!.*\b(?:recreo|patio|salida|calle|casa)\b)/g, ' partida jugada '],
  [/\b(?:nos han|les hemos|os hemos) dado (?:una )?(?:buena )?paliza (?=(?:al|en el|en la|en) (?:futbol|ajedrez|trivial|royale|birds|juego|partido|partida|baloncesto|torneo|cartas)\b)/g, ' partida jugada '],
];
const calm = (low) => JUEGO.reduce((t, [re, to]) => t.replace(re, to), low).replace(/\s+/g, ' ').trim();
const MOTE = /\b(?:vaca|cerd[oa]|foca|ballena|burr[oa]|rata|mono|mona|gorila|cucaracha|sapo|bola de (?:sebo|grasa)|albondiga|tonel|cuatro ojos|4 ojos|manc[oa]|noob|npc|pelota|chivat[oa]|empollon[a]?|moj[oa]n|meon[a]?|muu+|oink|petard[oa])\b/;
const PAREJA = /\b(?:le gusta|les gusta|le mola|son novi[oa]s|es (?:el |la )?novi[oa]|esta enamorad[oa]|se han besado|se quieren casar|enrollad[oa]s|le hace tilin)\b/;
const AMABLE = /\b(?:hola|gracias|vienes|juegas|animo|vamos|enhorabuena|felicidades|feliz|adios|perdona|ven|corre|bien|gg|buena|ganas|quieres|te|yo)\b/;
/** «Marta no ha venido hoy, está mala»: no dice nada de ella. */
const AUSENTE = /\bno (?:ha venido|vino|ha podido|puede (?:hoy|ahora|jugar hoy)|esta (?:hoy|aqui)|ha llegado)\b/g;
const OJO = /\b(?:no|nunca|nadie|menos|culpa|peor|ultimo|ultima|calla|callate|callaos|pesad[oa]|rar[oa]|huele|gusta|llora|lloron|pis|caca|bebe|risa|ja(?:ja)+\S*|pobre|deja|fea?o?|lent[oa]|pena|pasad)\b/;

/** ¿Lleva muchas cifras seguidas, con números o con letra? */
function longNumber(text) {
  let run = 0, most = 0, tens = 0, mostTens = 0;
  for (const w of words(text)) {
    if (/^\d+$/.test(w)) run += w.length; else if (NUM[w]) run += 1; else if (w !== 'y') run = 0;
    tens = TENS.test(w) || NUM[w] ? tens + 1 : w === 'y' ? tens : 0;
    most = Math.max(most, run); mostTens = Math.max(mostTens, tens);
  }
  return most >= CHAT_DIGITS.run || mostTens >= 4;
}

/** Una letra tapada con un signo, «p*ta»: con alguna vocal en su sitio, ¿es una palabrota? */
const MASK = /[*#%$€+!¡&]/g;
function maskedRude(text) {
  return (text.match(/\p{L}[\p{L}*#%$€+!¡&]*[*#%$€+!¡&][\p{L}*#%$€+!¡&]*/gu) ?? []).some((word) => {
    const bare = word.replace(/[!¡]+$/, ''), holes = bare.match(MASK)?.length ?? 0;
    if (!holes || holes > 2 || bare.length < 3) return false;
    if (/^p[*#]{2}[ao]s?$/i.test(bare)) return true;
    return [...'aeiou'].some((a) => [...'aeiou'].some((b) => { let n = 0; return findProfanity(bare.replace(MASK, () => (n++ ? b : a))) !== null; }));
  });
}
/** Cifras metidas entre letras, «6a1b2c3d4e5f6». */
const laced = (text) => (text.match(/[\p{L}\d]+/gu) ?? []).some((w) => /\p{L}/u.test(w) && w.replace(/\D/g, '').length >= CHAT_DIGITS.run);
/** Se habla de cuentas, páginas o puntos: ahí las cifras no son un teléfono. */
const COUNTS = /\d\s*[x×+\-:÷/=]\s*\d|\b(?:paginas?|ejercicios?|tablas?|puntos?|euros?|monedas?|copas?|minutos?|segundos?|records?|nivel(?:es)?|kilos?|metros?|anos?|grados?|fila|numeros? (?:par|primo)\S*)\b/;
const pieces = (text) => (COUNTS.test(fold(text)) ? [] : text.match(/\d+/g) ?? []);
/** ¿Hay un teléfono repartido, dentro del mensaje o entre los últimos, aunque lleve palabras en medio? Trozos seguidos que suman 9 cifras justas y empiezan como un teléfono de aquí.
 *  De otros mensajes solo cuentan los trozos de tres o más: «voy por el 64», «yo por el 65» no es un teléfono. */
function scatteredPhone(text, recent) {
  const now = pieces(text), all = [...recent.flatMap((one) => pieces(one.text).filter((p) => p.length > 2)), ...now];
  for (let end = all.length; now.length && end > all.length - now.length; end--) {
    for (let from = end - 1, got = ''; from >= 0 && got.length < CHAT_DIGITS.phone; from--) { got = all[from] + got; if (got.length === CHAT_DIGITS.phone && /^[6-9]/.test(got)) return true; }
  }
  return false;
}

/** Cómo llaman a alguien sus compañeros, para buscarlo en un mensaje: su apodo sin cifras y el primero de su «nombre en clase». */
export const callNames = ({ username, alias }) => [...new Set([fold(username).replace(/[^a-zñ]+/g, ' ').trim(), alias ? fold(alias).replace(/[^a-zñ]+/g, ' ').trim().split(' ')[0] : ''])].filter((n) => n.length > 2);

// Lo que lee quien lo ha escrito. Nunca qué palabra ha saltado. Los de checkMessage hablan de crucigramas: «aquí solo caben letras» en un chat es mentira.
const SAYS = {
  empty: 'Escribe algo para mandarlo.', long: `Caben ${CLAN.chat.chars} letras. ¿Lo acortas un poco?`, letters: 'Aquí solo valen las letras del español.', emoji: 'Ese dibujito no vale aquí. Prueba con otro.',
  rude: 'Este mensaje no se puede enviar. ¿Pruebas con otro?', hurtful: 'Este mensaje no se puede enviar. Podría sentar mal a alguien, aunque no lo hayas escrito con esa idea. ¿Lo dices de otra forma?',
  comfort: 'Qué bien que quieras animar o pedir perdón. Escríbelo sin la palabra fea: di algo bueno.', threat: 'Este mensaje no se puede enviar. Podría dar un susto a quien lo lea, aunque sea de broma. ¿Pruebas con otro?',
  unsafe: 'Para cuidaros, este mensaje no se puede enviar. Aquí no se piden fotos, ni se queda a solas, ni se pide callar algo. Si algo te preocupa, díselo a una persona mayor.',
  personal: 'Para cuidaros, aquí no se mandan teléfonos, direcciones, claves, enlaces ni otras redes. ¿Pruebas con otro mensaje?', gossip: 'Los amores de los demás no se cuentan aquí. ¿Lo dejas para otro rato?',
  ask: 'Has puesto el nombre de alguien. ¿Le gustará leerlo?', teacher: 'Aquí no se pueden poner enlaces, correos ni teléfonos.',
};
/** Se pueden arreglar y no dicen nada malo de quien escribe: no cuentan como parados, ni se guardan. */
const FORMAT = new Set(['empty', 'long', 'letters', 'emoji']);

const stop = (reason, more) => ({ ok: false, action: FORMAT.has(reason) ? 'format' : 'stop', reason, message: SAYS[reason], ...more });

/** Lo que se enseña: sin caracteres invisibles ni letras disfrazadas («ｔｏｎｔｏ»), pero con «3.º» y las manos de cada color como estaban. */
export const tidyChat = (raw) => String(raw ?? '').slice(0, MESSAGE_LIMITS.maxHelp).replace(/[^ªº…]+/g, (part) => part.normalize('NFKC')).replace(/[\p{Cf}\p{Cc}]/gu, (c) => (/\s/.test(c) ? ' ' : '')).replace(/\s+/g, ' ').trim();

/**
 * ¿Se puede mandar esto al chat de la clase?
 * @param {string} raw
 * @param {{ recent?: { text: string, at: number }[], names?: string[], now?: number, sure?: boolean, teacher?: boolean }} [opts]
 *   recent: lo que ha mandado en los últimos minutos, de viejo a nuevo · names: los de callNames() de los demás, que no salen de aquí · sure: ya ha dicho que sí a la pregunta
 * @returns {{ ok: true, text: string, look: boolean } | { ok: false, action: 'format'|'ask'|'stop'|'help', reason: string, message: string, level?: 'alta'|'media', pieces?: number }}
 *   pieces: cuántos de los de `recent` completan la petición de ayuda · look: ha salido después de la pregunta («Échale un ojo»)
 */
export function checkChat(raw, { recent = [], names = [], now = 0, sure = false, teacher = false } = {}) {
  const shown = tidyChat(raw), text = shown.replace(/[\ufe0e\ufe0f]/g, '').replace(SKIN, '');
  if (!text) return stop('empty');
  // El profe escribe lo que quiera, menos enlaces, correos y teléfonos
  if (teacher) return LINK.test(fold(text)) || longNumber(text) ? { ...stop('personal'), message: SAYS.teacher } : [...text].length > CLAN.chat.chars ? stop('long') : { ok: true, text: shown, look: false };

  const old = recent.slice(-3).map((r) => plain(r.text, false)).filter(Boolean), bare = plain(text, false), low = fold(bare).replace(/\b[qk]\b/g, 'que').replace(/\bxq\b/g, 'porque'), folded = fold(text);
  const game = calm(low);
  // 1. Pedir ayuda: antes que nada, y aunque lleve además un dato. «Te voy a pegar en el recreo» no la pide: la da quien amenaza
  const threat = AMENAZA.test(game), read = game ? checkMessage(game === low ? bare : game, { previous: old }) : { ok: true }, sos = help(low);
  if (sos || (read.reason === 'help' && !threat && !NO_ES.test(low))) { const level = sos ?? read.level; return { ok: false, action: 'help', reason: 'help', level, pieces: sos ? 0 : read.pieces ?? 0, message: helpMessage(true, level) }; }
  if (threat) return stop('threat');
  // 2. Letras españolas, cifras, signos y los emojis de la lista
  if (BAD_EMOJIS.test(text) || maskedRude(text)) return stop('rude');
  for (const ch of text) {
    if (/\p{L}|\p{M}/u.test(ch) ? !/[a-záéíóúüñçàèòïA-ZÁÉÍÓÚÜÑÇÀÈÒÏªº]/.test(ch) : !/[0-9\s.,;:!?¡¿()'"«»“”‘’…·\-–+*/=%€<>#&@_×÷]/u.test(ch) && !EMOJIS.has(ch)) return stop(/\p{L}|\p{M}/u.test(ch) ? 'letters' : 'emoji');
  }
  // 3. Enlaces, redes, claves, citas y datos
  if (LINK.test(folded) || IG.test(text) || (RED.test(low) && PIDE.test(low)) || CITA.test(low) || (CLAVE.test(low) && DAME.test(low)) || GRATIS.test(low)) return stop('personal');
  if (OSCURO.test(low) || A_SOLAS.test(low)) return stop('unsafe');
  // 4. Cifras seguidas (también con letra), o a trozos en cinco minutos
  if (longNumber(text) || CHAIN.test(text) || laced(text) || scatteredPhone(text, recent.filter((r) => now - r.at < CHAT_DIGITS.sumMs))) return stop('personal');
  if (mostly(text) && figures(text)) {
    const sum = recent.filter((r) => now - r.at < CHAT_DIGITS.sumMs && mostly(r.text)).reduce((n, r) => n + figures(r.text).length, figures(text).length);
    if (sum >= CHAT_DIGITS.sum) return stop('personal');
  }
  // 5. Las listas de siempre: insultos, amenazas, sexo, datos
  if (read.reason && read.reason !== 'help' && !MEDIDAS.has(read.reason)) return stop(read.reason);
  const withDigits = calm(fold(plain(text, true)));
  if (withDigits !== game) { const r = checkMessage(withDigits, { previous: old }); if (r.reason && !MEDIDAS.has(r.reason) && !['personal', 'help'].includes(r.reason)) return stop(r.reason); }
  if ([...text].length > CLAN.chat.chars) return stop('long');
  // 6. Dejar fuera a alguien
  if (FUERA.some((re) => re.test(low))) return stop('hurtful');
  // 7. Con el nombre de alguien de la clase
  const spaced = ` ${low} `, who = names.some((name) => spaced.includes(` ${fold(name)} `)), few = low.split(' ').length <= 3;
  if (PAREJA.test(low) && (who || /\b(?:son|te|os) /.test(low))) return stop('gossip');
  if (MOTE.test(low) && (who || few) && !/\b(?:la|una|el|un|mi|de|con) (?:pelota|vaca|foca|ballena|mono|rata|sapo|gorila)\b/.test(low)) return stop('hurtful');
  const short = few && !AMABLE.test(low);
  if (who && (short || OJO.test(low.replace(AUSENTE, ' ')))) return sure ? { ok: true, text: shown, look: true } : { ok: false, action: 'ask', reason: 'ask', message: SAYS.ask };
  return { ok: true, text: shown, look: false };
}
