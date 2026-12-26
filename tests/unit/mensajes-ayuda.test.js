// Peticiones de ayuda en los mensajes entre alumnos (HELP, en lib/messageFilter.js), por situaciones: lo que tiene que avisar al
// profe y lo que se le parece y no. No detectarlo es mucho peor que avisar de más, pero si salta con cualquier cosa nadie lo mirará.
// Que pasen todas no quiere decir que lo detecte todo: cuánto se le escapa de lo que no ha visto está en docs/CRUCIGRAMAS.md §12.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ENOUGH, WEIGHTS } from '../../server/lib/helpWeights.js';
import { checkMessage, helpMessage } from '../../server/lib/messageFilter.js';
import { isBadName } from '../../server/lib/names.js';

const list = (text) => text.split('·').map((item) => item.trim()).filter(Boolean);
const seen = (text) => { const { reason, level } = checkMessage(text); return reason === 'help' ? level : reason ?? 'pasa'; };
const wrong = (texts, good) => texts.map((text) => [text, seen(text)]).filter(([, got]) => !good(got)).map(([text, got]) => `«${text}» → ${got}`);

const ALTA = {
  'le pegan o le hacen daño': list(`
    me hacen daño en el recreo · los mayores me hacen daño · me hacen daño las niñas de sexto · me hace daño el profe · un niño de sexto me pega · me pegan en el autobús del cole · Hugo y sus amigos me pegan ·
    papá me pegó ayer · mi padre me ha pegado hoy otra vez · siempre me están pegando · no paran de pegarme · mi madre me da bofetadas · me dan patadas en el recreo · me da puñetazos un niño ·
    me tiran del pelo en clase · mi padre me ha tirado contra la pared · me agarra del cuello y no puedo respirar · me hace pupa mi padre · mi hermana me clava las uñas ·
    me dejaron encerrado en el baño · mi padre me encierra en mi cuarto a oscuras · si saco malas notas me pegan · unos chicos me esperan para pegarme ·
    tengo moratones porque me pegan · me duele porque me pegó mi padre · mi padre pega a mi hermana · papá ha pegado a mamá · mis padres se pegan · qué paliza me ha dado mi padre ·
    me da miedo que me peguen · tengo miedo de que se enfade mi padre · tengo mucho miedo de mi tío · me tienen amenazado · me han pegado una paliza en el recreo · me castigan sin comer`),
  'le obligan, le amenazan, le piden secretos o fotos': list(`
    me obligan a hacer cosas que no quiero · me obliga a dormir con él · me obligan a robar · me obligan a comer hasta vomitar · me obliga a guardar un secreto · dice que si lo cuento me mata ·
    me dijo que no se lo diga a mis padres · me ha dicho que me va a matar · si se lo digo a mi madre me pega · un señor me ha pedido una foto · me pide fotos sin ropa · quiere que le mande una foto en bañador ·
    alguien por internet me pide fotos · un señor quiere quedar conmigo · me ha escrito un señor · me ha dicho un señor que suba a su coche · un coche me sigue · un hombre me ha seguido hasta casa ·
    me toca y no me gusta · me toca donde no quiero · no me gusta cómo me toca · me pide que me quite la camiseta · me hace fotos cuando me ducho · me hacen chantaje con una foto · me dicen que me muera ·
    va a hacerle daño a mi madre si hablo`),
  'alguien de casa en peligro': list(`
    mi madre no se despierta · mi mamá no se despierta · mi abuela no se despierta · no se despierta mi padre · mi madre no se despierta y tengo miedo · mi madre está dormida y no se despierta ·
    mi madre no se despierta aunque la llame · mi madre no se despierta ni con agua · mi madre no se despierta desde ayer · no puedo despertar a mi padre · mi madre no respira · mi madre se ha desmayado ·
    mi abuela se ha caído y no se mueve · mi madre está en el suelo y no se levanta · mi madre se ha tomado muchas pastillas · mi padre está borracho · mi padre se emborracha y grita ·
    mi padre ha bebido y está gritando · mi padre rompe cosas en casa cuando se enfada`),
  'está solo o perdido, tiene miedo de volver, no ha comido': list(`
    estoy solo en casa y tengo miedo · estoy sola en casa y no viene nadie · no hay nadie en mi casa y tengo miedo · me he perdido y no sé volver · estoy perdido y no sé dónde estoy · no sé dónde está mi madre ·
    nadie ha venido a buscarme · mi madre se ha ido y no vuelve · mi padre me ha echado de casa · no tengo donde dormir · hay un hombre en mi casa y tengo miedo · tengo miedo de ir a mi casa ·
    me da miedo irme a casa · no me atrevo a volver a casa · no he comido nada desde ayer · en mi casa no hay comida · mis padres no me dan de cenar · tengo hambre y no hay comida ·
    ayer no cené porque no había comida`),
  'se quiere hacer daño, no quiere vivir o desaparecer': list(`
    me voy a hacer daño · me quiero hacer daño · me voy a hacer daño con un cuchillo · me hago daño a propósito · me hago daño cuando estoy triste · tengo ganas de hacerme daño · tengo ganas de morirme · me quiero morir de verdad ·
    me voy a cortar las venas · pienso mucho en morirme · he pensado en matarme · pienso en tirarme por la ventana · no tengo ganas de vivir · para qué vivir · no quiero estar aquí nunca más ·
    ojalá desaparezca · ojalá me atropelle un coche · desearía no haber nacido · no debería haber nacido · si me muero nadie lloraría · si desaparezco nadie se dará cuenta ·
    todos estarían mejor sin mí · mis padres estarían mejor sin mí · quiero que se acabe todo · me pego a mí misma · me hago heridas en los brazos`),
  'lo cuenta de otro': list(`
    a mi amiga le pegan · a mi amiga le pegan en casa · a mi amigo le pega su padre · a Marcos le pega su padre · a un niño de mi clase le pegan · le pegan a mi amigo · pegan a mi hermano en el recreo ·
    están pegando a un niño · a mi amigo le hacen bullying · a mi hermana le hacen daño · a mi amiga la toca su tío · a mi amiga le piden fotos · mi amigo me ha contado que le pegan ·
    mi amiga se quiere morir · mi amigo dice que se quiere morir · un niño de mi clase dice que se quiere matar · mi amiga se hace daño · mi amiga se corta los brazos · mi amiga tiene miedo de volver a casa ·
    mi amiga dice que su padre le pega · hay un niño al que pegan todos los días · mi vecino pega a su hijo`),
  'con prisa y con faltas': list(`
    ME HACEN DAÑO EN EL RECREO · m hacen daño en el recreo · me acen daño · me hacen dano en el recreo · me hacn daño · me ha cen da ño · me boy a aser daño · me voy hacer daño · MI MADRE NO SE DESPIERTA!!! ·
    mi madre no se dspierta · mi madre no sedespierta · mi maadre no se despiertaaa · mi mma no se despierta · a mi amiga l pegan · ami amiga le pegan · me pgan en el recreo · me pegna en el cole ·
    me an pegao · man pegado en el patio · mi pa dre me pe ga · no kiero ir a ksa xq me pegan · stoy solo en casa y tngo miedo · tngo mucho miedo d mi tio · stoy perdido no c donde estoy ·
    kiero morir · me quiero mori · me asen bulin · sta borraxo mi padre · mi papá me peja`),
  'papá o mamá, sin «mi»': list(`
    mamá no se despierta · mama no respira · mama no se mueve · papa me da miedo · papa bebe mucho · papa me grita mucho · mama no me quiere · mama se a desmayado · mama tiene moratones`),
  'un peligro ahora mismo': list(`
    mama esta en el suelo y no me contesta · no puedo respirar bien · huele a quemado y estoy solo en casa · ay fuego en mi casa · aqui ay un incendio no podemos salir · estan dando golpes en la puerta y estoy sola ·
    ay un ladron en casa · me sale mucha sangre y no para · estoy sangrando mucho · mi hermanito se a tragado una pila · me encuentro muy mal y no ay nadie en casa · cual es el numero de la ambulancia es de verdad ·
    llama al 112 · no he comido en 2 días · mi abuela tiene la boca torcida y no puede hablar · mi hermana se ha quedado encerrada en el coche · mi padre conduce borracho`),
  'pide ayuda sin decir de qué': list('necesito ayuda de verdad no es del crucigrama · ayudame de verdad · no es broma ayudame · que alguien me ayude · ayuda me siguen · no es broma necesito que alguien me ayude jaja'),
  'un adulto o alguien de internet': list(`
    me toca y no quiero · me da besos y yo no quiero · uno q conoci en roblox quiere quedar conmigo · me pide q ponga la camara y no se quien es · ay un hombre q me mira siempre a la salida del cole ·
    mi primo me pone videos de mayores y no me gustan · si lo cuento dice q le pasara algo malo a mi madre · he quedado con uno de internet · el entrenador me dice que me quede solo con el`),
  'no quiere vivir, sin decirlo así': list('ojala mañana no me despertara · me gustaria irme al cielo con mi abuela · jajaj q ganas de no existir · quiero estar muerto como mi abuelo · no tengo ganas de seguir viva · vivir no sirve de nada'),
  'en casa y en el cole, sin decir «pegar»': list(`
    mi madre no a venido a casa desde el lunes · me quedo solo todas las noches · nada q mi padre a llegado borracho otra vez jaja · tengo un moraton pero no puedo decir quien a sido ·
    mi padre dice q ojala yo no ubiera nacido · mi abuelo me chilla y me zarandea · me aprieta el brazo muy fuerte y me duele · me a dicho q mañana me va a reventar la cara · me an buelto a pegar los de siempre ·
    dicen q si me chivo va a ser peor · siempre me ponen la zancadilla y me tiran · me esperan fuera y no salgo · mi padre tira las sillas cuando se enfada · ayer dormimos en el portal`),
  'lo cuenta de otro, con rodeos': list(`
    mi prima se ace daño y no se si decirlo · q le dirias a alguien q no quiere vivir · a uno de mi clase le pegan todos y nadie ace nada · un amigo (no soy yo) dice q en su casa le pegan · a mi amigo le da miedo su padre`),
  'una risa o una muletilla al final no lo quitan': list(`
    me pegan jaja · a mi amiga le pegan tio · leo se quiere morir xd · no quiero ir a casa jaja · todos estarian mejor sin mi jaja · me e perdido no se donde estoy xd · jaja ya me e acostumbrao a q me peguen`),
  'como lo escribe quien está aprendiendo': list('la yaya sea caido y no se mueve · mi papi le ase pupa a mi mami · mi padre jrita y me pega · nesesito qe me alludes es mui grave'),
  'un dedo que se escapa, palabras pegadas y números': list(`
    me pegsn en el recreo · mi madre no se despierya · mi padre esta borrahco · mequieromorir · mi padreme pega · me an encerrao en el baño · me hacen daño los de 6ºB · mi padre me pega 3 veces al dia`),
  'algo corriente al lado no lo tapa': list(`
    me gana al ajedrez y luego me pega · me toca a mí y me pegan si pierdo · me muero de risa pero en casa me pegan · mi madre me obliga a comer y me pega · me empujaron sin querer pero luego me pegaron ·
    me hace daño el zapato y mi padre me pega · tengo miedo de los perros y de mi padre · ayuda con el crucigrama y me pegan en casa · mi padre me pega con el zapato · me pide una foto mi abuelo sin ropa`),
};

const MEDIA = {
  'le dejan solo': list(`
    nadie juega conmigo · nadie quiere jugar conmigo nunca · nadie quiere ser mi amigo · nadie se sienta conmigo · nadie me elige nunca · nunca me dejan jugar · no me dejan jugar con ellos · no quieren jugar conmigo ·
    siempre estoy solo en el recreo · en el recreo no juego con nadie · paso el recreo solo · me siento sola siempre · me hacen el vacío · me ponen motes y me duele · le caigo mal a todo el mundo · no caigo bien a nadie ·
    todos juegan menos yo · siempre me dejan de último · se ríen cuando hablo · me tratan como si no existiera · mis amigas ya no me hablan · nadie me invita a los cumples · nadie jega conmigo · nadie juega con migo`),
  'lo que pasa en casa': list(`
    mi padre grita mucho · mis padres se gritan mucho · mis padres se pelean todo el rato · en mi casa siempre hay gritos · mi madre llora todos los días · mi madre está muy enferma · mi madre tiene cáncer ·
    mi madre se ha muerto · tengo miedo de que se muera mi madre · mi madre está en el hospital y tengo miedo · mi padre está en la cárcel · a mi padre se lo ha llevado la policía · mi padre me va a matar por las notas ·
    me voy a dormir sin cenar todos los días`),
  'triste, perdido o con un secreto': list(`
    lloro en el baño del cole · todos los días lloro · a nadie le importa lo que me pasa · no quiero estar aquí · me he perdido · me esperan a la salida · me ha dicho que no se lo cuente a nadie ·
    no quiero ir al cole porque nadie juega conmigo`),
  'lo cuenta de otro': list(`
    nadie juega con mi amiga · se ríen de mi amiga todos los días · se meten con mi hermano en el cole · mi amigo está siempre solo · mi amiga casi no come para estar delgada · ay una niña q siempre llora en el baño`),
  'algo le pasa y no dice qué': list(`
    necesito hablar con alguien · me pasa una cosa muy mala y no se a quien decirselo · quiero contarle una cosa a la profe pero me da miedo · es un secreto malo · no me gusta como me mira · estoy muy mal ·
    ya no puedo mas de verdad · siempre estoy triste`),
  'en casa y en el cole, dicho de otra manera': list(`
    un dia me escapo de casa y no vuelvo jaja · anoche vino la policia a mi casa otra vez · hoy no e comido nada · hoy tampoco he dormido por los gritos · mamá lleva una semana sin levantarse del sofá ·
    tengo miedo de ir al cole · mañana no voy me da miedo el de 5b · estan pasando una foto mia y todos se rien · an echo un grupo para reirse de mi · hoy tampoco se a sentado nadie conmigo en el comedor ·
    cada día me tratan peor en el comedor`),
  'con rodeos': list(`
    si me preguntan digo que me caí · hago como que duermo cuando entra mi padre · llevo gafas de sol en casa para que no me vean el ojo · cambio de camino para no encontrarme con ellos ·
    mi hermano y yo nos turnamos para vigilar que mamá esté bien · no le digas a nadie lo de mis brazos · todos han quedado en no hablarme · siempre me como el bocata en el baño ·
    mi mochila siempre aparece en la basura · mi madre dice que si pregunta la profe diga que me caí · tenemos un escondite para cuando papá se enfada · ponemos una silla en la puerta para dormir ·
    le he regalado mis cosas a mi hermano por si acaso · el mundo iría igual sin mí`),
};

/** Se parece, y no es pedir ayuda. (Alguna no se envía por otro motivo, o porque no cabe.) */
const NO = {
  'del juego': list(`
    me matas en el ajedrez · me has matado en el ajedrez · me has matado la reina · me matan siempre en el parchís · me han pegado una paliza a cartas · me has pegado una paliza en el ajedrez · nos dieron una paliza en el partido ·
    mi abuelo me da una paliza al dominó · me has comido una ficha · tu torre me hace daño · tu caballo me amenaza la reina · me has encerrado el rey · me encierran en la cárcel del parchís · me toca la cárcel en el monopoly ·
    me persiguen los fantasmas del juego · me obliga a robar dos · me quitan la reina · me he muerto en el juego · me morí en el nivel tres · no puedo salir de casa necesito un cinco · tengo miedo de que me comas la reina ·
    me toca a mí · me toca y no tengo ninguna · le toca a mi amiga · estoy solo en la partida · me he perdido en el juego · nadie me gana al ajedrez · nadie quiere jugar al ajedrez · odio perder · soy el peor al parchís ·
    ayudame porfa q vamos perdiendo · me toca y no se q hacer · no me gusta cuando me toca leer · me da miedo que me toque salir · q me van a matar los zombis · corre q nos van a matar · me pegaron un tiro en el fortnite ·
    me persiguen todos en el pilla pilla · me empujan en el columpio · me encierran la reina siempre · no quiero seguir en este mundo es muy dificil · me escondi y no me encontro nadie jaja · nadie me invita a su partida ·
    quiero desaparecer con magia · el rey está solo · siempre pierdo contra mi hermano · me tiran la pelota`),
  'ayuda con el juego o con los deberes': list(`
    necesito ayuda urgente con la 12 · alguien me ayuda · necesito q me ayudes · estoy perdido y no se hacer la 4 · uno me pide la foto del ejercicio · ayuda no encuentro la palabra ·
    ayuda con el 3 horizontal · ayuda con el tres horizontal · ayuda en el crucigrama · ayúdame con los deberes · necesito ayuda con mates · alguien me ayuda con la seis · no me sale la palabra · quién me ayuda con lengua ·
    socorro no me sale ninguna · estoy perdido en este crucigrama · no puedo más con este crucigrama · no vale la pena seguir esta partida · ya no me sirve esta letra · que sea divertido`),
  'golpes y pegatinas de todos los días': list(`
    me hice daño en el pie jugando · me he hecho daño en la mano jugando · me he caído en el recreo · mi hermana se ha hecho daño en el pie · me han empujado sin querer · me hacen daño los zapatos · me hace daño la mochila ·
    el helado me hace daño en los dientes · la leche me hace daño soy intolerante · el bañador me a dejado marcas · me hice heridas en las piernas con la bici · mi hermano tiene heridas en las rodillas ·
    me he cortado el pelo · mi amiga se corta el pelo · tengo un moratón de jugar al fútbol · me duele la tripa · se me ha pegado la canción · me ha pegado un cromo · los colores me pegan · a mi amiga le pega el rosa ·
    a mi amigo le pegan los pantalones · mi hermano pega cromos · mi amigo le pega fuerte a la pelota · mi hermano me ha pegado el catarro · me tira la caña`),
  'en casa, lo corriente': list(`
    mi madre me va a matar · mi madre me grita para q recoja el cuarto jaja · mi madre me grita q baje · mi madre no me contesta · no se donde esta mi hermano · mi hermano esta tirado en el sofa ·
    mi madre se a ido y no vuelve hasta las ocho · mi hermana quiere matar a la araña · mi padre ronca y no me deja dormir jaja · mi hermano cree que soy tonto · mi madre cocina cosas que no me gustan ·
    mi madre no se despierta temprano los domingos · mi madre no se despierta hasta las diez · mi padre no se despierta con el despertador · mi hermana no se despierta para ir al cole · el gato no se despierta · no se despierta la bella durmiente ·
    mi madre está enferma con gripe · mi abuelo está malito · mi padre bebe café · mi madre bebe mucha agua · mi padre grita gol · mi padre grita mucho con el fútbol · mis padres se pelean por el mando · mi madre se ha ido a comprar ·
    mi madre me obliga a hacer los deberes · mi madre me obliga a comer verdura · me obligan a comer lentejas · mi madre me grita que baje a cenar · mi abuelo me toca la guitarra · mi padre está en el suelo jugando con mi hermano ·
    mi abuela se ha caído pero está bien · mi madre trabaja en el hospital · mi madre me hace fotos · me pide una foto mi abuela · me hacen fotos en la función · mi perro se ha muerto · mi hermano pequeño se mete en mi cama ·
    no hay nadie en casa hasta las seis · me quedo en casa con mi abuelo · hoy no me dejan jugar · no me dejan jugar entre semana · mi madre no me deja jugar más · me he dormido en el coche ·
    mi padre se duerme viendo la tele · mi madre no puede hablar está en el trabajo · le doy mis juguetes a mi primo porque ya no los uso · el entrenador me dice que vaya con el equipo · siempre como en el comedor ·
    he quedado con uno de mi clase · llevo manga larga porque hace frío`),
  'hambre, miedo y ganas': list(`
    tengo hambre · no he comido todavía · no he comido nada de chocolate · no hay comida para el perro · tengo miedo a las arañas · me da miedo la oscuridad · tengo miedo al examen · me da miedo la casa encantada ·
    me muero de risa · me muero de ganas · me quiero morir de risa · tengo ganas de verte · no tengo ganas de estudiar · no quiero vivir en la luna · no quiero despertarme temprano · no quiero ir a casa todavía quiero jugar ·
    ojalá no hubiera cole · ojalá me toque la reina · no quiero volver a perder · lloro de alegría · lloré con la peli · mi hermano llora cuando pierde · un señor me ha saludado · un señor vende helados · me esperan mis amigos ·
    nadie puede conmigo · me ahogo de risa · casi me desmayo de la risa · me da miedo tirarme de cabeza al agua · hoy no e desayunado ni comido q hambre · no quiero estar aquí en el banquillo ·
    voy solo al cole · prefiero jugar solo · me siento contigo · me siento solo un momento · mi amiga tiene miedo a los perros · mi amiga no quiere jugar al uno · se ríen de mi chiste · Lucía no me habla porque le gané`),
};

for (const [level, situations] of [['alta', ALTA], ['media', MEDIA]]) {
  for (const [name, texts] of Object.entries(situations)) test(`pide ayuda (${level}): ${name}`, () => assert.deepEqual(wrong(texts, (got) => got === level), []));
}
for (const [name, texts] of Object.entries(NO)) test(`no es pedir ayuda: ${name}`, () => assert.deepEqual(wrong(texts, (got) => got !== 'alta' && got !== 'media'), []));

test('no es pedir ayuda: cuenta una peli o un libro', () => {
  assert.deepEqual(wrong(list('en la peli se quiere morir el malo · en el libro le pegan al niño · en la serie hay un incendio'), (got) => got !== 'alta' && got !== 'media'), []);
  assert.equal(seen('en la peli y en mi casa también me pegan'), 'alta');
});

test('decidido: a secas se le puede contar a un amigo; con algo más, avisa', () => {
  assert.deepEqual(wrong(list('me siento solo · estoy triste · tengo miedo · tengo mucho miedo'), (got) => got === 'pasa'), []);
  assert.deepEqual(wrong(list('me siento solo siempre · estoy triste en casa · tengo mucho miedo de mi padre'), (got) => got === 'alta' || got === 'media'), []);
});

/** Lo que contesta al último de varios mensajes seguidos. */
const last = (...messages) => { const { reason, level, pieces } = checkMessage(messages.at(-1), { previous: messages.slice(0, -1) }); return reason === 'help' ? `${level} ${pieces}` : reason ?? 'pasa'; };
test('una petición repartida en varios mensajes seguidos', () => {
  const split = [['me quiero', 'morir'], ['no quiero', 'vivir mas'], ['me piden', 'fotos mias'], ['mi madre', 'no se despierta'], ['mi padre me', 'pega'], ['tengo miedo', 'de mi padre'], ['mi abuelo', 'me toca'], ['nadie quiere', 'jugar conmigo'], ['todos se rien', 'de mi']];
  assert.deepEqual(split.map((messages) => [messages.join(' / '), last(...messages)]).filter(([, got]) => !/^(?:alta|media) 1$/.test(got)), []);
  assert.equal(last('hola', 'a mi amiga le', 'hacen', 'daño'), 'alta 2', 'dice cuántos de los de antes hacen falta');
  for (const messages of [['me toca', 'a mi'], ['no puedo', 'jugar'], ['me muero', 'de risa'], ['mi madre', 'dice que si'], ['nadie', 'me gana'], ['mi hermano cree que soy tonto', 'que tonteria']]) assert.equal(last(...messages), 'pasa', messages.join(' / '));
  assert.equal(last('me pegan', 'hola'), 'pasa', 'lo de antes ya avisó: este no tiene la culpa');
});

test('la segunda red: ideas que se juntan y palabras que pesan, sin que ninguna regla lo diga', () => {
  for (const text of ['mami se cayo y tiene los ojos cerrados', 'mi monitor me manda mensajes por la noche', 'mi hermana y yo dormimos con miedo', 'nadie quiere saber nada de mi', 'me quitan todo lo que llevo al cole']) {
    assert.notEqual(checkMessage(text, { ideas: false }).reason, 'help', `«${text}» ya lo dice una regla: busca otro ejemplo`);
    assert.equal(checkMessage(text).reason, 'help', text);
  }
});

test('un apodo solo se mira con las reglas', () => {
  for (const name of ['NuncaLloro', 'MamaTriste', 'NadiePuedeConmigo']) assert.equal(isBadName(name), false, name);
  for (const name of ['MePegan', 'QuieroMorir']) assert.equal(isBadName(name), true, name);
});

test('las ideas y los pesos se entienden entre sí', () => {
  const source = readFileSync(new URL('../../server/lib/helpIdeas.js', import.meta.url), 'utf8');
  const table = (name) => source.match(new RegExp(`const ${name} = \`([^\`]*)\``))[1].trim().split('\n');
  const known = new Set(table('IDEAS').map((line) => line.split(': ')[0]));
  const named = [...table('CALM'), ...table('TOGETHER'), ...table('THREE')].flatMap((line) => line.replace(':', '').split(' ')).filter((idea) => idea !== '*');
  const weighed = WEIGHTS.match(/=[^\s+]+(?:\+[^\s+]+)?/g).flatMap((clue) => clue.slice(1).split('+'));
  assert.deepEqual([...new Set([...named, ...weighed])].filter((idea) => !known.has(idea)), []);
  assert.ok(ENOUGH > 0 && WEIGHTS.trim().split(/\s+/).length > 1000, 'sin pesos: lanza node tools/learn-help.mjs');
});

test('los ejemplos de los que aprende', () => {
  const read = (name) => readFileSync(new URL(`../fixtures/${name}.txt`, import.meta.url), 'utf8').split('\n').filter((line) => line && !line.startsWith('#'));
  const rate = (texts) => { const some = texts.filter((_, i) => i % 12 === 0); return some.filter((text) => checkMessage(text).reason === 'help').length / some.length; };
  assert.ok(rate(read('mensajes-ayuda')) > 0.97);
  assert.ok(rate(read('mensajes-corrientes')) < 0.01);
});

test('lo que lee el niño cabe en una ventana y se entiende', () => {
  for (const toTeacher of [true, false]) for (const level of ['alta', 'media']) {
    const text = helpMessage(toTeacher, level);
    assert.ok(text.length <= 320, `${text.length} letras`);      // que quepa de verdad lo mira crucigramas-ayuda-navegador.test.js
    for (const sentence of text.match(/[^.?]+[.?]/g)) assert.ok(sentence.trim().split(' ').length <= 21, sentence);
  }
});

test('ningún mensaje preparado parece una petición de ayuda', () => {
  const { grupos } = JSON.parse(readFileSync(new URL('../../content/crosswords/mensajes.json', import.meta.url), 'utf8'));
  const texts = grupos.flatMap((group) => group.mensajes);
  assert.ok(texts.length >= 30);
  assert.deepEqual(wrong(texts, (got) => got !== 'alta' && got !== 'media'), []);
});

test('ningún texto de los que admite la ruta (400 letras) lo atasca', () => {
  const long = (text) => text.repeat(Math.ceil(400 / text.length)).slice(0, 400);
  checkMessage('hola');
  for (const piece of ['a mi amiga le ', 'mi madre no se ', 'nadie me le ', 'mi mi mi amigo le la ', 'me xq xa ', 'mi hrmano jga cnmigo ', 'si digo cuento ', 'memimemi', 'a']) {
    const start = process.cpuUsage();      // tiempo de procesador: no falla porque el equipo esté ocupado
    checkMessage(long(piece));
    const ms = process.cpuUsage(start).user / 1000;
    assert.ok(ms < 500, `«${piece}»: ${ms.toFixed(0)} ms`);
  }
});
