// «Dibuja y adivina»: saber si han acertado (shared/clasicos/dibuja/adivinar.js), con las palabras de verdad (content/dibuja). docs/DIBUJA.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REPLIES, WORD_LIMITS, choices, distance, hintLimit, hintOrder, judge, mask, plain, sound, wordIndex, wordProblem } from '../../shared/clasicos/dibuja/adivinar.js';
import { findProfanity } from '../../server/lib/profanity.js';
import { createRng } from '../../server/lib/rng.js';
import { readBank } from '../../tools/validar-dibuja.mjs';

const bank = readBank(), { es, en } = bank.index, words = [...bank.fun.words, ...bank.school.words];
const entry = (w, index = es) => index.find(w) ?? { w };
/** Cada palabra, con lo que se escribe y lo que tiene que contestar. Se prueban todas y se enseñan juntas las que fallan. */
function check(table, index, how) {
  const wrong = [];
  let n = 0;
  for (const [w, wants] of Object.entries(table)) for (const [want, list] of Object.entries(wants)) for (const text of list.split(', ')) {
    const { verdict, why } = judge(entry(w, index), text, index, how), [v, y] = want.split('_');
    n++;
    if (verdict !== v || (y && why !== y)) wrong.push(`${w} ← «${text}»: ${verdict} (${why}), y tenía que ser ${want}`);
  }
  assert.deepEqual(wrong, []);
  return n;
}

test('vale con tildes o sin ellas, en mayúsculas, con artículo, con signos, en plural y en pequeño', () => {
  check({
    casa: { right: 'casa, CASA, Casa, Una casa, la casa, es una casa, creo que es una casa, ¿una casa?, ¡casa!, casa..., casas, la casita, c a s a' },
    avión: { right: 'avion, AVIÓN, un avión, aviones, avioncito' }, árbol: { right: 'arbol, árboles, arboles, arbolito' }, pez: { right: 'pez, peces, pececito, un pez' },
    lápiz: { right: 'lapiz, lápices, lapices' }, pie: { right: 'pies, el pie' }, flor: { right: 'flores, florecita, una flor' }, uvas: { right: 'uva, uvas, las uvas' }, tijeras: { right: 'tijera, unas tijeras' },
    gafas: { right: 'gafa, gafas, lentes, anteojos' }, perro: { right: 'perros, perrito, una perrita, perra, perrrro' }, cabra: { right: 'cabrita, cabras' }, fuego: { right: 'fueguito' }, barco: { right: 'barquito' },
    paraguas: { right: 'para guas, paragua, el paraguas' }, arcoíris: { right: 'arco iris, arco-iris, arcoiris' }, sacapuntas: { right: 'saca puntas' }, zoo: { right: 'zoologico, el zoo' }, patata: { right: 'patatas, papa, papas' },
    planeta: { right: 'planetas' }, ratón: { right: 'ratoncito, ratones, raton' }, 'tres en raya': { right: '3 en raya, tres en raya, gato' }, sol: { right: 'el sol, solecito' },
  }, es);
});

test('el género no cuenta cuando no cambia el sentido, y los oficios valen de las dos maneras', () => {
  check({
    gato: { right: 'gata, gatita' }, león: { right: 'leona' }, niña: { right: 'niño, el niño, chico, chica' }, bombera: { right: 'bombero, bomberos, los bomberos' }, médica: { right: 'médico, doctor, doctora' },
    maestra: { right: 'maestro, profesor, profesora, profe, seño' }, peluquera: { right: 'peluquero' }, princesa: { near: 'príncipe, reina' }, pirata: { right: 'un pirata, una pirata' }, superheroína: { right: 'superhéroe, super heroe' },
  }, es);
});

test('las faltas de primaria se perdonan si lo escrito suena igual', () => {
  check({
    // b y v
    vaca: { right: 'baca, bacas' }, burro: { right: 'vurro' }, ventana: { right: 'bentana' }, abeja: { right: 'aveja, abega' }, nube: { right: 'nuve' }, llave: { right: 'llabe, yave, yabe' }, nieve: { right: 'niebe' }, lobo: { right: 'lovo' }, bota: { right: 'vota' },
    // la h
    huevo: { right: 'uevo, huebo, güevo, webo' }, hormiga: { right: 'ormiga' }, hada: { right: 'ada' }, hoja: { right: 'oja' }, hueso: { right: 'ueso, gueso' }, hielo: { right: 'yelo, ielo' }, hipopótamo: { right: 'ipopotamo' }, búho: { right: 'buo, buho' },
    zanahoria: { right: 'zanaoria, sanahoria' }, almohada: { right: 'almoada' }, helado: { right: 'elado' }, avión: { right: 'habion, havión' }, oso: { right: 'hoso' },
    // g y j
    jirafa: { right: 'girafa, jirafa' }, gigante: { right: 'jigante, gijante' }, girasol: { right: 'jirasol' }, tijeras: { right: 'tigeras' }, conejo: { right: 'conego' }, reloj: { right: 'relog, reló' }, genio: {}, guitarra: { right: 'gitarra' }, guepardo: { right: 'gepardo' },
    // ll y y
    lluvia: { right: 'yuvia, yubia, llubia' }, pollito: { right: 'poyito' }, gallina: { right: 'gayina' }, estrella: { right: 'estreya' }, caballo: { right: 'cabayo, cavallo, kabayo' }, playa: { right: 'plalla, plaia' }, rayo: { right: 'rallo' }, yogur: { right: 'llogur' },
    // c, z, s, qu y k
    zapato: { right: 'sapato, capato' }, cereza: { right: 'sereza, zereza, ceresa' }, corazón: { right: 'corason' }, cebra: { right: 'zebra, sebra' }, pez: { right: 'pes' }, cielo: { right: 'sielo, zielo' }, manzana: { right: 'mansana, mancana' }, queso: { right: 'keso' },
    koala: { right: 'coala, quoala' }, quiosco: { right: 'kiosko, kiosco' }, mosquito: { right: 'moskito' }, chocolate: { right: 'shocolate' }, xilófono: { right: 'silofono' },
    // m delante de b y p, r y rr
    campana: { right: 'canpana' }, bombera: { right: 'bonbera' }, sombrero: { right: 'sonbrero' }, tambor: { right: 'tanbor' }, guitarra: { right: 'guitara' }, burro: { right: 'buro' }, torre: { right: 'tore' }, ratón: { right: 'rraton' },
    // la ñ, para quien no la encuentra en el teclado
    araña: { right: 'arana, arania, aranya' }, piña: { right: 'pina' }, montaña: { right: 'montana, montania' }, muñeca: { right: 'muneca' }, castañuelas: { right: 'castanuelas' }, 'caña de pescar': { right: 'cana de pescar' },
  }, es);
});

test('una letra cambiada, de más, de menos o bailada, según lo larga que sea', () => {
  check({
    // cuatro letras o menos: solo dos vecinas bailadas
    gato: { right: 'gaot', near_spelling: 'gsto, gat, gatp' }, casa: { right: 'csaa', near_spelling: 'casq' }, tren: { right: 'tern, trem', near_spelling: 'trep' }, mano: { near_spelling: 'nano' },
    // de cinco a siete: una
    perro: { right: 'prero, perrp' }, queso: { right: 'qeuso, quesp' }, bruja: { right: 'burja' }, zapato: { right: 'zaapto, zapto' }, castillo: { right: 'catillo, castilo' }, serpiente: { right: 'serpiete, serpeinte' },
    // de ocho en adelante: dos, y con doce, tres
    elefante: { right: 'elefamte, elefate, elefnate, elfant' }, murciélago: { right: 'murcielago, murciegalo, murcielajo, mucielago' }, cocodrilo: { right: 'cocodirlo, crocodilo, cocrodilo' }, dinosaurio: { right: 'dinosario, dinosaurrio' },
    bicicleta: { right: 'bizicleta, bicileta, bisicleta' }, helicóptero: { right: 'elicoptero, helicotero' }, semáforo: { right: 'semaforro, zemaforo' }, aeropuerto: { right: 'aereopuerto, areopuerto' }, hipopótamo: { right: 'hipopotomo, hipopotmao' },
    croqueta: { right: 'cocreta, croketa' }, albóndigas: { right: 'almondigas' }, extraterrestre: { right: 'estraterrestre, extraterestre, extrarrestre' },
    // demasiadas: no
    elefante: { near: 'elefa', no: 'elef, eeeeeeee, ante' }, mariposa: { no: 'mari, posa' }, sol: { no: 's, so, x' },
  }, es);
});

test('otra palabra de verdad nunca vale, aunque cambie una sola letra', () => {
  check({
    casa: { no: 'cosa, cama, taza, capa, cara, masa' }, pato: { no: 'pata, gato, plato, dato, palo' }, gato: { no: 'pato, rato, dato' }, pelo: { no: 'perro, velo, polo, pelota' }, oso: { no: 'ojo, eso, uso' }, vaca: { no: 'boca, foca, saca' },
    sol: { no: 'sal, gol, col, sola' }, luna: { no: 'una, lana, tuna', near_spelling: 'luno' }, fuego: { no: 'juego, luego' }, playa: { no: 'plaza, plata, placa' }, barco: { no: 'banco, marco, barro' }, tren: { no: 'tres, bien' }, zapato: { no: 'sapo' }, mesa: { no: 'mes, misa' },
    huevo: { no: 'nuevo, hueso' }, elefante: { no: 'elegante' }, mariposa: { no: 'mariquita' }, bruja: { no: 'brújula' }, hospital: { no: 'hostal' }, invierno: { no: 'infierno' }, cereza: { no: 'cerveza, cerveza' }, manzana: { no: 'mañana' }, lechuga: { no: 'pechuga' },
    diente: { no: 'cliente' }, fresa: { no: 'fresca, presa' }, fantasma: { no: 'fantasía' }, espalda: { no: 'espada' }, estadio: { no: 'estudio' }, primavera: { no: 'primera' }, princesa: { no: 'francesa' }, sirena: { no: 'serena' }, sandía: { no: 'sangría' }, caballo: { no: 'cabello' },
    seta: { no: 'seda, siete, meta' }, queso: { no: 'beso, peso' }, hucha: { no: 'hacha, ducha, lucha' }, jamón: { no: 'jabón, Japón' }, dragón: { no: 'Aragón' }, limón: { no: 'timón' }, camión: { no: 'camisón' }, dado: { no: 'dedo, lado' }, piloto: { no: 'pito' },
    'estar feliz': { no: 'convento' }, mapa: { no: 'papá' }, cerdo: { no: 'sorda, zurdo' }, dentista: { no: 'tenista' }, sombrilla: { no: 'sobrina' }, vela: { no: 'abuela' }, avispa: { no: 'avisa' }, raíz: { no: 'países' }, bruja: { no: 'Bruno' }, océano: { no: 'osezno' },
    galleta: { no: 'gallina, maleta' }, pala: { no: 'bala, mala, palo' }, tarta: { no: 'carta, tarde' }, mango: { no: 'manguitos, mono' }, faro: { no: 'aro, caro, raro' }, mano: { no: 'mono, mango' },
  }, es);
});

test('si suena igual que otra, o casi, se pide que mire las letras', () => {
  check({
    casa: { near_spelling: 'caza' }, ola: { near_spelling: 'hola' }, taza: { near_spelling: 'tasa' }, pera: { near_spelling: 'perra' }, perro: { near_spelling: 'pero' }, mono: { near_spelling: 'moño' }, moño: { near_spelling: 'mono' }, pozo: { near_spelling: 'poso' },
    vaso: { right: 'baso' }, zumo: {}, coser: { near_spelling: 'cocer' }, cueva: { right: 'cueba' }, hoja: { right: 'ojas' }, rey: { right: 'rei, reyes' }, vela: { right: 'bela' },
  }, es);
});

test('las cercanas dan «¡Caliente!», y en los dos sentidos', () => {
  check({
    tigre: { near_close: 'león, leona, leopardo, el león' }, león: { near_close: 'tigre' }, sol: { near_close: 'luna, estrella' }, vaca: { near_close: 'toro' }, toro: { near_close: 'vaca' }, correr: { near_close: 'carrera, andar' }, tarta: { near_close: 'cumpleaños, vela' },
    cumpleaños: { near_close: 'tarta' }, búho: { near_close: 'lechuza' }, guitarra: { near_close: 'violín, ukelele' }, mosca: { near_close: 'mosquito, abeja' }, rana: { near_close: 'sapo' }, barco: { near_close: 'barca' }, llave: { near_close: 'candado' }, silla: { near_close: 'taburete' },
  }, es);
  assert.deepEqual(words.filter((e) => (e.casi ?? []).some((text) => { const other = es.find(text); return other && plain(other.w) === plain(text) && other !== e && !['near', 'part', 'right'].includes(judge(other, e.w, es).verdict); })).map((e) => e.w), []);
});

test('las cercanas también lo están en plural y con faltas; y quien lo hace o lo toca está muy cerca', () => {
  check({
    león: { near_close: 'tigres, los tigres' }, cara: { near_close: 'cabezas, caveza' }, batería: { near_close: 'tambores, tanbor, baterista' }, caballero: { near_close: 'cavallo, una espada' }, 'cuarto de baño': { near_close: 'váter, bater, vater', right: 'el baño, aseo' },
    nadar: { near_close: 'bucear, piscina', right: 'natación, una niña nadando, nadador, nadadora, nadadores' }, patinar: { near_close: 'patines', right: 'patinadora' }, correr: { right: 'corredor, corredora' }, saltar: { near_close: 'saltadora' }, guitarra: { near_close: 'guitarrista, guitarristas' }, piano: { near_close: 'pianista' }, violín: { near_close: 'violinista' },
    tenis: { right: 'tenista' }, golf: { right: 'golfista', no: 'golfo' }, taxista: { near_close: 'taxi' }, florista: { near_close: 'flores' }, músico: { near_close: 'guitarrista, pianista' }, 'pasear al perro': { part: 'paseo, perro' },
    cubiertos: { right: 'cuchillo y tenedor, tenedor y cuchillo', near_close: 'cuchillo' }, boda: { near_close: 'los novios' }, 'perrito caliente': { near_close: 'salchichas' }, volcán: { right: 'un volcán en erupción' },
  }, es);
  check({ swim: { near_close: 'swimmer', right: 'swimming' }, guitar: { near_close: 'guitarist' }, boy: { near_close: 'girl', right: 'a kid' } }, en);
});

test('expresiones: vale con lo importante, en cualquier orden y con otras palabras que digan lo mismo', () => {
  check({
    'saltar a la comba': { right: 'saltar la comba, salta a la comba, saltando a la comba, saltar la cuerda, saltando la cuerda, comba, un niño saltando a la comba, saltaralacomba, saltar ala comba', part: 'saltar', no: 'jugar, correr' },
    'montar en bici': { right: 'montando en bicicleta, ir en bici, andar en bici, un niño montando en bici, montar en vici', part: 'bici, bicicleta', no: 'montar en moto, montar' },
    'lavarse los dientes': { right: 'lavandose los dientes, cepillarse los dientes, se lava los dientes, lavar los dientes', part: 'lavarse, dientes, lavarse las manos' }, 'lavarse las manos': { right: 'lavar las manos, lavarse las mano', part: 'manos' },
    'árbol de Navidad': { right: 'arbol navidad, el arbol de navidad, arvol de nabidad', part: 'árbol, navidad' }, 'oso polar': { right: 'oso blanco, osos polares', part: 'oso' }, 'gato negro': { right: 'gata negra', part: 'gato' },
    'gato con gafas de sol': { right: 'gato con gafas, un gato con lentes de sol, gata con gafas de sol, gafas de sol con gato', part: 'gato, gafas de sol, perro con gafas de sol' },
    'pulpo con botas': { right: 'un pulpo con botas de agua, pulpo con zapatos, pulpo botas, pulpo con votas', part: 'pulpo, botas' }, 'tomar el sol': { right: 'toma el sol, tomando el sol' },
    'plantar un árbol': { right: 'planta un árbol, plantando un arbol' }, 'muñeco de nieve': { right: 'muneco de nieve, munieco de nieve, muñeco nieve', part: 'nieve, muñeco' }, 'dar la mano': { right: 'darse la mano', part: 'mano' },
  }, es);
});

test('con una sola palabra no se cuela una lista entera, y si sobra algo se dice', () => {
  check({
    perro: { right: 'un perro marrón, perro grande', no: 'perro gato lobo zorro, gato perro lobo raton' }, oso: { right: 'un oso grande', near: 'oso polar' }, helado: { right: 'helado de fresa', near_extra: 'helado y galleta' }, gato: { near_extra: 'gato negro, gato lobo' },
    correr: { right: 'un niño corriendo, está corriendo, corre, una niña que corre', near_extra: 'correr y saltar', no: 'correr saltar nadar' }, camión: { no: 'camión mariposa sandía, mariposa camión sandía', near_extra: 'camión mariposa' }, dormir: { right: 'durmiendo, duerme, un niño durmiendo' }, casa: { right: 'una casa muy grande, una casa con chimenea, casa vieja', near_extra: 'casa del árbol, casa y árbol, casa perro' },
    // Si primero dicen la palabra y luego solo la explican, vale, como a voces. Si así es otra que también puede salir, no.
    hoja: { right: 'una hoja de árbol, hoja de un arbol', near_extra: 'hoja de papel' }, aparcar: { right: 'aparcando el coche, aparcar un coche' }, pastora: { right: 'un pastor con ovejas' }, luna: { right: 'luna llena' }, estrella: { near_extra: 'estrella de mar' }, queso: { near_extra: 'ratón con queso' },
  }, es);
});

test('una acción se dice de muchas maneras: quién la hace, cuándo, y con faltas en medio del verbo', () => {
  check({
    esconderse: { right: 'niño escondido, escondiendose, se esconde, esconder' }, dormir: { right: 'está dormido, un niño dormido, durmiendo, duermiendo' }, nadar: { right: 'nada, nadandoo, nadar en la piscina' }, correr: { right: 'coriendo, corriendo mucho' },
    comer: { right: 'comirndo, comiendo sopa' }, llorar: { right: 'yorando, llora, esta llorando' }, coser: { right: 'cosiendo', near_spelling: 'cociendo' }, 'tener frío': { right: 'tengo frio, tiene frio, frio' }, viajar: { right: 'irse de viaje, me voy de viaje' },
    'jugar al escondite': { right: 'jugando al escondite, juego al escondite' }, 'meter la pata': { right: 'metio la pata, ha metido la pata' }, 'perro paseando a su dueño': { right: 'perro sacando a pasear a su dueño' }, 'pedir silencio': { right: 'cállate, callando', no: 'calle, cruzar la calle' },
    'estar triste': { near_close: 'llorando, yorando' }, 'regar las plantas': { no: 'pegando' },
  }, es);
});

test('en una expresión se perdona más, y lo que hay alrededor de la palabra no estorba', () => {
  check({
    'casa del árbol': { right: 'caza del árbol, kasa en un arvol' }, 'bañera voladora': { right: 'bañera volando' }, 'piñata con forma de burro': { right: 'piñata de burro' }, 'hacer una foto': { right: 'aciendo una foto' }, 'perrito caliente': { right: 'perro caliente' },
    queso: { right: 'cueso, trozo de queso, un trocito de queso' }, 'zumo de naranja': { right: 'vaso de zumo, vaso con zumo' }, cordero: { right: 'obejita' }, dragón: { right: 'dragón echando fuego' }, gato: { right: 'gatito pequeño, gato durmiendo' },
    'contar ovejas': { right: 'contar obejitas' }, mochila: { right: 'moxila' }, 'coche de policía': { right: 'coxe de polisia' }, taxi: { right: 'taxi, taksi' }, flan: { right: 'flam' }, hablar: { right: 'dos niños hablando' }, oveja: { right: 'tres ovejas' }, cuello: { near_spelling: 'cuelo' },
    'estar entre algodones': { right: 'entre algodones' }, 'tener la mosca detrás de la oreja': { right: 'mosca detras de la oreja' }, 'estar en las nubes': { part: 'nubes, en las nubes' }, 'hacer un muñeco de nieve': { near: 'muñeco de nieve' },
    buey: { near_close: 'vaca con cuernos' }, litera: { right: 'dos camas' }, perro: { near_spelling: 'peroo' },
    // Un trozo de otra manera de decirlo acerca; pero otra palabra que solo comparte ese trozo, no.
    obra: { near_close: 'construcción' }, tormenta: { no: 'guitarra eléctrica, coche eléctrico' }, gemelas: { no: 'columna romana' }, confeti: { no: 'hoja' }, montaña: { near_close: 'volcán' }, cumbre: { no: 'montaña rusa' }, peatón: { no: 'cruzarse de brazos' },
  }, es);
});

test('lo que escribiría una clase entera: casi mil setecientas respuestas inventadas a ciegas', () => {
  const wrong = [], missing = []; let index = es, n = 0;
  for (const line of readFileSync(new URL('../fixtures/dibuja-respuestas.txt', import.meta.url), 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    if (line === '@en') { index = en; continue; }
    const [, w, rest] = /^(.+?): (.+)$/.exec(line);
    if (index.find(w)?.w !== w) { missing.push(w); continue; }
    for (const group of rest.split('; ')) {
      const [texts, wants] = group.split(' = ');
      for (const text of texts.split(', ')) {
        const { verdict } = judge({ w }, text, index, { rude: (t) => findProfanity(t) !== null }), got = verdict === 'right' ? 'si' : verdict === 'no' ? 'no' : 'casi';
        n++; if (!wants.split('/').includes(got)) wrong.push(`${w} ← «${text}»: ${got}, y tenía que ser ${wants}`);
      }
    }
  }
  assert.deepEqual([wrong, missing], [[], []]); assert.ok(n > 1600, String(n));
});

test('en inglés: lo suyo vale; en español, «ahora, en inglés», o también vale si se juega en los dos', () => {
  const table = {
    dog: { right: 'dog, a dog, DOGS, doggy, the dog, its a dog', lang: 'perro, un perro, perra', no: 'doll, god, cat, gato, dig' }, cat: { right: 'cats, kitty', no: 'cut, car, cap, cot', lang: 'gato, gata' }, house: { right: 'hause, houses, home', no: 'horse, mouse', lang: 'casa, kasa' },
    mouse: { right: 'mice, mouze', no: 'house, moose', lang: 'raton' }, elephant: { right: 'elefant, elephat, elephants', lang: 'elefante, un elefante' }, butterfly: { right: 'buterfly, butter fly, butterflies', lang: 'mariposa' }, tooth: { right: 'teeth, tooths' }, foot: { right: 'feet' },
    child: {}, leaf: { right: 'leaves' }, knight: { right: 'knigth, knihgt', near: 'night' }, ship: {}, sheep: { right: 'shep', no: 'ship' }, ball: { no: 'bell, bull, tall, call' }, boat: { no: 'boot, coat, goat' }, bear: { no: 'pear, ear, beer' }, cake: { no: 'lake, snake, bake' }, tree: { no: 'three, free' },
    train: { no: 'rain' }, ring: { no: 'king' }, witch: { near: 'which', no: 'watch' }, plane: { no: 'plate, plant, planet' }, 'ice cream': { right: 'icecream, ice-cream, an ice cream', lang: 'helado' }, 'ride a bike': { right: 'riding a bike, ride bike', part: 'bike', lang: 'montar en bici' },
    'teddy bear': { right: 'teddy, tedy bear', lang: 'osito de peluche' }, strawberry: { right: 'strawbery, strawberries, strauberry' }, piano: { right: 'piano, a piano' }, 'brush your teeth': { right: 'brush my teeth, brushing your teeth', lang: 'lavarse los dientes' },
  };
  check(table, en);
  const both = Object.fromEntries(Object.entries(table).map(([w, { lang }]) => [w, lang ? { right: lang } : {}]));
  check(both, en, { both: true });
  assert.equal(judge(entry('dog', en), 'house', en).word, 'house'); assert.equal(judge(entry('dog', en), 'casa', en).word, 'casa', 'también se enseña una española del banco');
  assert.deepEqual(judge(entry('dance', en), 'dancer', en), { verdict: 'near', why: 'close', word: 'dancer' }, 'una palabra inglesa conocida no es una española con faltas');
  assert.equal(judge(entry('baby', en), 'babi', en).verdict, 'right', 'suena igual, aunque «babi» también sea una bata'); assert.equal(judge(entry('elephant', en), 'elefante', en).verdict, 'lang');
});

test('las faltas de siempre se perdonan en TODAS las palabras del banco', () => {
  const wrong = [], rules = {
    'sin tildes ni ñ': (s) => s.normalize('NFD').replace(/\p{M}/gu, ''), 'en mayúsculas': (s) => s.toUpperCase(), 'b por v': (s) => s.replace(/v/g, 'b'), 'v por b': (s) => s.replace(/b/g, 'v'), 'sin h': (s) => s.replace(/(^|[^cs])h/g, '$1'), 'y por ll': (s) => s.replace(/ll/g, 'y'),
    'z por c': (s) => s.replace(/c(?=[eiéí])/g, 'z'), 's por z': (s) => s.replace(/z/g, 's'), 'j por g': (s) => s.replace(/g(?=[eiéí])/g, 'j'), 'k por qu': (s) => s.replace(/qu(?=[eiéí])/g, 'k'), 'todo junto': (s) => s.replace(/[ -]/g, ''), 'con artículo': (s) => `es un ${s}`,
  };
  let n = 0;
  for (const e of words) for (const [name, rule] of Object.entries(rules)) {
    const text = rule(e.w);
    if (text === e.w) continue;
    n++;
    const { verdict, why } = judge(e, text, es);
    // «Baya» por «valla» o «maza» por «masa» son otras palabras: ahí se pide que mire las letras.
    if (verdict !== 'right' && why !== 'spelling' && text !== 'una') wrong.push(`${e.w}, ${name}: «${text}» da ${verdict} (${why})`);
    if (why === 'spelling' && !es.exact.has(plain(text)) && !es.roots.has(plain(text))) wrong.push(`${e.w}, ${name}: «${text}» no es otra palabra y da ${verdict}`);
  }
  assert.ok(n > 5000, String(n)); assert.deepEqual(wrong, []);
});

test('a los demás solo les llega una palabra del banco, bien escrita; nunca lo tecleado, ni una pista, ni algo feo', () => {
  const seen = (text, w = 'luna') => judge(entry(w), text, es, { rude: (x) => findProfanity(x) !== null }).word;
  assert.deepEqual(['banana', 'kaballo', 'UN ELEFNATE', 'un zapato', 'pelotas', 'balon'].map((text) => seen(text)), ['plátano', 'caballo', null, 'zapato', 'pelota', 'pelota']);
  for (const text of ['burro', 'vaca', 'cerda', 'una foca', 'payaso', 'mona', 'bebé', 'burro leyendo', 'ballena']) assert.equal(seen(text), null, `«${text}» se usa para meterse con alguien`);
  for (const text of ['caza', 'francesa', 'juego', 'otra cosa', '', '   ', '¿?', '600123123', 'Leo es tonto', 'tonto', 'vete a tu casa', 'quedamos en la calle Mayor 3', 'hola', 'puta', 'a'.repeat(500), null, undefined, 7, {}, ['luna']]) assert.equal(seen(text), null, String(text));
  // Por equipos, los suyos oyen también la que está cerca y la que se queda corta, como a voces. La buena, nunca: ni con otras letras ni en el otro idioma.
  for (const [w, text, word] of [['luna', 'sol', 'sol'], ['oso polar', 'oso', 'oso'], ['tigre', 'leon', 'león'], ['vaca en bicicleta', 'una bici', 'bicicleta'], ['estar triste', 'llorando', 'llorar'], ['gallina', 'pollo', 'pollito'], ['luna', 'luna', null], ['casa', 'caza', null], ['perro', 'pero', null], ['dálmata', 'perra', 'perro'], ['cuento', 'burro', null]]) assert.equal(judge(entry(w), text, es).word, word, `${w} ← ${text}`);
  assert.equal(judge(entry('dog', en), 'perro', en).word, null); assert.equal(judge(entry('dog', en), 'wolf', en).word, 'wolf'); assert.equal(judge(entry('casa'), 'caza', es).verdict, 'near');
  const loud = words.filter((e) => e.q), listed = new Set(words.map((e) => e.w));
  assert.ok(loud.length > 40); for (const e of loud) for (const text of [e.w, ...(e.ok ?? [])]) assert.equal(seen(text, 'teléfono'), null, text);
  const rnd = createRng(7); for (let i = 0; i < 400; i++) { const e = words[Math.floor(rnd() * words.length)], word = seen(e.ok?.[0] ?? e.w, 'teléfono'); assert.ok(word === null || listed.has(word), word); }
});

test('una palabrota no es «¡Casi!» ni una falta de otra cosa, pero si es justo la respuesta, vale', () => {
  const rude = (x) => findProfanity(x) !== null, ask = (w, text) => judge(entry(w), text, es, { rude }).verdict;
  assert.deepEqual([ask('cerdo', 'puerco'), ask('zorro', 'zorra'), ask('pollito', 'polla'), ask('luna', 'mierda'), ask('perro', 'perra')], ['right', 'no', 'no', 'no', 'right']);
  // Y detrás de la buena tampoco: ni con otras palabras, ni en inglés.
  assert.deepEqual([ask('crisálida', 'capullo'), ask('crisálida', 'el capullo de la oruga'), ask('flor', 'capullo'), ask('perro', 'perro de mierda'), ask('perro', 'un perro de colores'), judge(entry('dog', en), 'dog de mierda', en, { rude }).verdict, judge(entry('dog', en), 'a dog', en, { rude }).verdict],
    ['right', 'right', 'no', 'no', 'right', 'no', 'right']);
});

test('una palabra de la lista del profe: si está en el banco, vale todo lo que el banco sabe; si no, se compara con ella', () => {
  assert.deepEqual([judge({ w: 'Gafas' }, 'anteojos', es).verdict, judge({ w: 'tigre' }, 'león', es).verdict, judge({ w: 'sabana' }, 'león', es).verdict], ['right', 'near', 'near']);
  const own = { w: 'río Guadalquivir' }; assert.deepEqual(['rio guadalquivir', 'el Guadalquivir', 'río', 'guadalkivir', 'gudalquivir', 'el río Guadalquibir', 'mar'].map((text) => judge(own, text, es).verdict), ['right', 'right', 'part', 'right', 'part', 'right', 'no']);
  assert.deepEqual(['mitocondria', 'mitocondira', 'mitocondrias', 'mitocondia', 'célula', 'm'].map((text) => judge({ w: 'mitocondria' }, text, es).verdict), ['right', 'right', 'right', 'right', 'no', 'no']);
  assert.equal(judge({ w: 'Quijote' }, 'kijote', es).verdict, 'right'); assert.equal(judge({ w: '¡Olé!' }, 'ole', es).verdict, 'right');
  assert.deepEqual(['', '  ', 'a', '123', '¡¿?!', 'sol', 'río Guadalquivir', "jack-o'-lantern", 'x'.repeat(WORD_LIMITS.letters + 1), 'va a la una de dos en dos', 'hola@casa', 'casa <b>', 'www.casa.es', 'casa 3'].map(wordProblem),
    ['empty', 'empty', 'empty', 'empty', 'empty', null, null, null, 'long', 'words', 'signs', 'signs', 'signs', 'signs']);
});

test('pistas: cuántas letras hay y cuáles se destapan, sin regalarla', () => {
  assert.equal(mask('saltar a la comba'), '______ a la _____'); assert.equal(mask('gato con botas'), '____ con _____'); assert.equal(mask('arcoíris', [3]), '___o____'); assert.equal(mask('avión', [3]), '___o_', 'sin tilde, que también es una pista'); assert.equal(mask('T-shirt', [], 'en'), '_-_____');
  assert.deepEqual(['té', 'sol', 'gato', 'perro', 'zapato', 'elefante', 'saltar a la comba', 'extraterrestre'].map((w) => hintLimit(w)), [0, 1, 1, 2, 2, 3, 4, 5]);
  const rnd = createRng(3), wrong = [];
  for (const e of [...words, ...bank.english.words]) {
    const lang = e.es ? 'en' : 'es', order = hintOrder(e.w, rnd, lang), letters = [...e.w].filter((c) => /\p{L}/u.test(c)).length, shown = mask(e.w, order, lang);
    if (order.length !== hintLimit(e.w, lang) || new Set(order).size !== order.length) wrong.push(`${e.w}: ${order}`);
    if (order.length > letters / 2) wrong.push(`${e.w}: se destapa demasiado, ${shown}`);
    if ([...shown].length !== [...e.w].length) wrong.push(`${e.w}: ${shown}`);
    if (order.some((i) => order.includes(i + 1)) && letters > 6) wrong.push(`${e.w}: dos seguidas, ${shown}`);
    if (letters > 7 && [0].some((i) => order.includes(i))) wrong.push(`${e.w}: se destapa la primera, ${shown}`);
    if (order.length && judge(e, shown.replace(/_/g, ''), lang === 'en' ? en : es).verdict === 'right') wrong.push(`${e.w}: con las pistas ya vale, ${shown}`);
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(hintOrder('elefante', createRng(5)), hintOrder('elefante', createRng(5)), 'con el mismo azar, las mismas'); assert.ok(!hintOrder('niña', () => 0).includes(2), 'la ñ casi lo dice todo: no se destapa');
});

test('elegir entre cuatro: una buena y tres que no se confunden con ella ni entre ellas', () => {
  const rnd = createRng(11), pool = bank.fun.words.filter((e) => e.c === 1);
  for (const w of ['león', 'casa', 'pera', 'saltar a la comba', 'pulpo con botas']) {
    const list = choices(entry(w), pool, es, rnd); assert.equal(list.length, 4); assert.equal(new Set(list).size, 4); assert.equal(list.filter((x) => x === w).length, 1);
    for (const other of list.filter((x) => x !== w)) assert.equal(judge(entry(w), other, es).verdict, 'no', `${w} y ${other}`);
  }
  const at = new Set(Array.from({ length: 40 }, () => choices(entry('león'), pool, es, rnd).indexOf('león'))); assert.equal(at.size, 4, 'la buena no está siempre en el mismo sitio');
  const kin = choices(entry('manzana'), pool, es, createRng(1)).map((x) => entry(x).t); assert.ok(kin.filter((t) => t === 'comida').length >= 3, 'del mismo tema: hay que mirar el dibujo');
  assert.deepEqual(choices(entry('sol'), [], es, rnd), ['sol']);
});

test('lo de dentro: limpiar, sonar y contar fallos', () => {
  assert.deepEqual([' ¡El  ÁRBOL! ', 'Pingüino', 'NIÑA', "it's", 'arco-iris', 'niña', 'holaaaaa', null, 12].map(plain), ['el arbol', 'pinguino', 'niña', 'its', 'arco iris', 'niña', 'holaa', '', '12']);
  for (const [a, b] of [['vaca', 'baca'], ['jirafa', 'girafa'], ['queso', 'keso'], ['huevo', 'güebo'], ['hielo', 'yelo'], ['lluvia', 'yubia'], ['zumo', 'sumo'], ['campo', 'canpo'], ['esquiar', 'eskiar'], ['bahía', 'baía'], ['rey', 'rei'], ['psicóloga', 'sicologa']]) assert.equal(sound(a), sound(b), `${a} y ${b} suenan igual`);
  for (const [a, b] of [['casa', 'capa'], ['pera', 'perra'], ['caña', 'cana'], ['gato', 'jato'], ['coche', 'cose'], ['guerra', 'jerra']]) assert.notEqual(sound(a), sound(b), `${a} y ${b} no suenan igual`);
  assert.deepEqual([distance('gato', 'gato'), distance('gato', 'gaot'), distance('gato', 'pato'), distance('gato', 'gatos'), distance('gato', 'gto'), distance('casa', 'perro', 2), distance('', 'sol')], [0, 1, 1, 1, 1, 3, 3]);
  assert.deepEqual(Object.keys(REPLIES).sort(), ['close', 'extra', 'lang', 'no', 'part', 'spelling']); for (const text of Object.values(REPLIES)) assert.ok(text === null || text.length <= 34);
});

test('el módulo es puro: sin imports, sin reloj y sin una palabra del banco que se pueda copiar', () => {
  const source = readFileSync(new URL('../../shared/clasicos/dibuja/adivinar.js', import.meta.url), 'utf8');
  assert.ok(!/^\s*import\b/m.test(source)); assert.ok(!/Math\.random|Date\.|performance\.|console\./.test(source));
  assert.ok(!/content\/dibuja\/[a-z]+\.json'/.test(source) && !/readFile|fetch\(/.test(source), 'el banco se lo dan, no lo lee');
  const tiny = wordIndex({ words: [{ w: 'sol' }, { w: 'luna', casi: ['sol'] }] }); assert.equal(judge({ w: 'sol' }, 'la luna', tiny).verdict, 'near'); assert.equal(tiny.find('nada de esto'), null);
});
