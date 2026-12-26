// Filtro de los mensajes entre alumnos: lo que tiene que pasar, lo que no, y por qué motivo.
// Las listas llevan un caso entre punto y punto. Son las que se usaron para afinar el filtro: que pasen todas no
// quiere decir que el filtro lo pare todo: de 100 malos que no había visto paró 46.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMessage, helpMessage, isContentReason, MESSAGE_LIMITS, MESSAGE_REASONS } from '../../server/lib/messageFilter.js';

const list = (text) => text.split('·').map((item) => item.trim()).filter(Boolean);

const FINE = list(`
  me va a pegar la gripe · me vas a pegar el resfriado · me van a pegar pegatinas · me va a pegar el sol · me han tocado los reyes · me ha tocado a mí ·
  me hace cosas bonitas · hambre en casa de mi abuela · tengo hambre en clase · no quiero ir al cole · no quiero ir a clase · me van a regalar un perro ·
  viva el fc barcelona · fc sevilla · los fc ·
  estoy muy triste sin ti · estoy triste porque te vas · lloro de risa · me siento muy mal por eso · no tengo comida para gatos · mamá me obliga a recoger · me siento muy bien ·
  te quiero · te quiero mucho · feliz cumpleaños · feliz cumple · feliz cumple abuela · feliz navidad · feliz año nuevo · felices fiestas ·
  felices reyes · te echo de menos · te echo mucho de menos · eres la bomba · eres la caña · eres la leche · eres la pera · eres genial ·
  eres mi mejor amigo · eres mi mejor amiga · eres muy guapa · eres guapísimo · eres un sol · eres un cielo · eres un crack · eres una crack ·
  eres una máquina · eres una estrella · eres muy buena amiga · eres muy lista · eres el mejor · eres la mejor · sois los mejores · eres increíble ·
  eres divertidísima · eres mi tesoro · eres mi superhéroe · eres mi heroína · eres muy valiente · eres muy mona · eres adorable · eres fantástico ·
  eres un fenómeno · eres un artista · eres una campeona · eres un ángel · eres muy fuerte · eres muy rápido · eres especial · gracias por ayudarme ·
  gracias por todo · gracias por venir · gracias por ser mi amiga · muchas gracias · mil gracias amigo · gracias profe · ganamos el partido ·
  hemos ganado · te espero en el patio · te espero en clase · te espero en el parque · nos vemos en el recreo · nos vemos mañana · nos vemos en la plaza ·
  hasta mañana · hasta luego · hasta pronto · buenas noches papá · buenos días · buen viaje · buen fin de semana · qué guay · qué chulo · qué risa ·
  qué bien · ven a mi fiesta · ven a mi casa · ven a jugar · vente a merendar · ven a mi cumple · vienes al cine · quieres jugar conmigo · jugamos luego ·
  jugamos al fútbol · jugamos en la calle · te apetece un helado · excursión al zoo · enhorabuena campeones · enhorabuena · felicidades ·
  felicidades mamá · eres mi amigo invisible · me caes genial · me caes muy bien · me haces reír · me encanta tu dibujo · me gusta tu pelo ·
  me gusta tu casa · qué bonito tu dibujo · qué guapa estás · estás muy guapa · estás en mi equipo · estás invitado · te invito a mi cumple ·
  te invito a merendar · te mando un beso · un beso enorme · un beso muy gordo · un abrazo gordo · besos y abrazos · muchos besos · te doy un abrazo ·
  te como a besos · te comería a besos · me muero de risa · me muero por verte · me muero de ganas · me parto de risa · perdona · perdóname ·
  lo siento mucho · lo siento amigo · perdón por enfadarme · perdón por pegarte · siento haberte pegado · siento hacerte daño · no te enfades ·
  no estés triste · no te preocupes · no llores · no te rindas · no pasa nada · no te quiero perder · no quiero que te vayas · no quiero perderte ·
  no puedo vivir sin ti · no sabes cuánto te quiero · no vengas tarde · no te olvides de mí · no hay nadie como tú · nadie es como tú · nadie te gana ·
  todos te queremos · todos contigo · ánimo · mucho ánimo · ánimo campeón · tú puedes · puedes con todo · suerte en el examen · suerte mañana ·
  mucha suerte · que te mejores · ponte bueno pronto · recupérate pronto · mejórate · hola · hola amigo · hola Lucía · hola qué tal · adiós amigos ·
  adiós cole · chao · jajaja · jajajaja · viva el recreo · viva el verano · viva España · aúpa · somos un equipo · somos amigos · amigos para siempre ·
  mejores amigas · juntos para siempre · tú y yo · tú y yo amigos · siempre juntos · cuenta conmigo · confío en ti · estoy contigo · estoy aquí ·
  te cuido · te ayudo · te ayudo con los deberes · ayúdame con mates · necesito tu ayuda en mates · te he ganado · te voy a ganar · a que no me ganas ·
  te reto · a jugar · has ganado · has perdido · revancha · feliz día de la madre · feliz día del padre · feliz santo · feliz Halloween · feliz Hanuka ·
  feliz Ramadán · feliz dos mil veintisiete · próspero año nuevo · que te toque el gordo · turrón y mazapán · noche de paz · los reyes magos · papá noel ·
  el patito feo · mi gato gordo · gato negro · oso polar · oso perezoso · vaca · burro · foca · ballena azul · gallina · perro y gato · hormiga ·
  mariquita roja · mariposa · serpiente pitón · cocodrilo · tiranosaurio · unicornio · dragón · mono · elefante · hipopótamo · tortilla de patatas ·
  macarrones · croquetas · churros con chocolate · porras con chocolate · pan con tomate · pizza · lentejas · garbanzos · cocido · paella · espaguetis ·
  helado de fresa · chupachups · arroz con leche · arroz · empanada gallega · bocadillo de jamón · queso · pescado · melón · sandía · pepinos ·
  calabacín · cacahuetes · cacao · canelones · Lucía · Hugo · Martina · Mateo · Sofía · Pablo · Paula · Álvaro · Iker · Aitana · Izan · Vega · Nacho ·
  Concha · Dolores · Penélope · Consuelo · Asunción · Inmaculada · Encarnación · Jesús · José María · Ana Lucía · Ana López · Begoña · Íñigo ·
  Nuria Castaño · Pilar Cano · Carlos Cabezas · Marta Bravo · Iván Moreno · Juan Delgado · Andrés Calvo · Pedro Rubio · Sara Moro · Elena Negro ·
  Mario Feito · Teresa Cerdán · Laura Cabrera · Miguel Porras · Rosa Montero · David Matas · Cristina Matamoros · Marcos Malo · Inés Bueno · Raúl Blanco ·
  Clara Expósito · Óscar Barriga · Lola Flores · Paco Gordillo · Rubén Borrego · Mohamed · Fátima · Youssef · Ahmed · Yasmín · Ximena · Xoán · Xavi ·
  Kevin · Wendy · Walter · William · Yeray · Yaiza · Chen · Xin Yi · Li Wei · Ion Popescu · Andreea · Nicoleta · Oleksandr · Svetlana · Giulia · Dimitri ·
  Moussa · Mamadou · Aminata · Fatou · Kwame · Santiago Vergara · Valentina Mamani · Thiago · Jhon · Brayan · Sasha · Uxue · Gorka · Aitor · Ainhoa ·
  Oihane · Jordi Puig · Montserrat · Anxo · Brais · me duele la tripa · tengo hambre · tengo sueño · estoy triste · estoy enfadado · estoy malo ·
  me siento solo · te necesito · te perdono · haz las paces conmigo · hacemos las paces · quieres ser mi amiga · quieres ser mi novio · me gustas ·
  me gustas mucho · estoy loco por verte · besitos · guapa · guapo · bonita · campeón · colega · hermano · primo · cariño · amor · corazón · cielo ·
  mamá te quiero · abuelo te quiero · papá eres el mejor · gracias mamá · feliz viaje · me toca a mí · te toca a ti · toca la guitarra · toco el piano ·
  foto de clase · qué foto más bonita · mensaje secreto · el jardín secreto · tengo un secreto · adivina adivinanza · busca el tesoro ·
  la isla del tesoro · en clave de sol · uno dos tres ya · tres dos uno cero · mi número favorito · eres mi número uno · tengo diez años ·
  cumplo nueve años · somos tres amigos · las doce uvas · quedan siete días · a las cinco en casa · el lunes jugamos · recreo a las once · trae el balón ·
  trae los cromos · me prestas tu libro · gracias por tu regalo · me gusta tu mochila · tu perro es muy bonito · tu perro es precioso ·
  mi perro es negro · mi hermana es alta · soy tu amigo · soy tu fan · soy feliz · soy muy feliz contigo · soy gitana · soy marroquí · rojo y negro ·
  el negro y el blanco · bicicleta · montaña rusa · globos · fuegos artificiales · pistola de agua · matar el rato · qué miedo la película ·
  da mucho miedo · una bruja buena · disfraz de bruja · disfraz de monstruo · eres lo más · eres lo mejor · eres la monda · eres la repanocha ·
  eres como un hermano · vamos equipo · aúpa Atleti · hala Madrid · visca Barça · gol · golazo · qué golazo · viva mi clase · clase de quinto · quinto b ·
  feliz martes · sexto a · llámame luego · nos vemos a las seis · paseo contigo · paseamos al perro · plaza mayor · vuelve pronto · vete a dormir ·
  callejón diagon · no fastidies · déjame en paz · te dejo mi bici · dame un abrazo · dame la mano · dame un beso · enséñame a bailar · manda huevos ·
  hasta el infinito · abracadabra · pata de cabra · sana sana · colorín colorado · érase una vez · el fin · puturrú de fuá · computadora · disputa ·
  sin ti no es igual · contigo · te admiro · me inspiras · me alegras el día · sonríe · sonríe siempre · sé feliz · brillas mucho · vales mucho ·
  vales oro · qué suerte tenerte · tenías razón · prometido · trato hecho · chocolate · piruleta · regaliz · cosquillas · cucú · peluche · siesta ·
  piscina · playa · nos vamos a la playa · te guardo sitio · siéntate conmigo · eres muy mono · eres buena gente · eres un trozo de pan ·
  eres un pedazo de pan · eres una crack jugando · eres la reina del patio · eres un genio · eres todo corazón · eres mi estrella · eres un amor ·
  eres un amor abuela · eres mi vida · eres mi hermano · eres mi hermana favorita · eres la alegría · eres muy graciosa · eres súper simpático ·
  eres un poeta · eres pura magia · eres pequeño y grande · estás loco de contento · qué contento estoy · qué bueno eres · qué buena eres ·
  qué maja eres · qué listo eres · qué alto eres · qué alta estás · qué rico el bizcocho · el mejor papá · la mejor mamá · te quiero papi ·
  te quiero a montones · te quiero un montón · te quiero hasta la luna · te adoro · te amo · os quiero · os quiero a todos · cuánto te quiero ·
  quiero verte · quiero jugar contigo · quiero ir a tu casa · quiero ser tu amigo · quiero abrazarte · tengo ganas de verte · no me olvides ·
  no me olvido de ti · no te cambio por nada · no cambies nunca · no dejes de sonreír · no hay de qué · no seas malo · no seas tímido ·
  no me dejes ganar · no te mueras de frío · no puedo ir · no sé qué ponerte · no tengo deberes · nadie juega como tú · nadie baila como tú ·
  nadie te quiere como yo · nunca te olvidaré · nunca cambies · siempre serás mi amigo · siempre te querré · vamos a ganar · vamos a la feria ·
  vamos al cine · vamos a jugar · a por todas · dale fuerte campeón · a tope · mola mucho · molas mucho · molas mogollón · eres muy guay · qué guay eres ·
  hoy toca educación física · toca recreo · me toca tirar · te ha tocado · nos ha tocado juntos · la lotería · cae la nieve · muñeco de nieve ·
  cumpleaños de Marta · cumple feliz pequeño · diez añitos · ya tienes nueve · ya eres mayor · ya queda poco · ya falta menos · ya verás qué bien ·
  ya verás qué sorpresa · ya verás el regalo · hay sorpresa · sorpresa · mira debajo de la mesa · busca en tu mochila · te he dejado un regalo ·
  te he hecho un dibujo · te hice una pulsera · te doy la mitad · te presto mis cromos · te cambio un cromo · te debo una · te debo un helado ·
  te llamo luego · te escribo pronto · te cuento mañana · te sigo queriendo · te sigo · mi mejor amigo · mi abuela cocina bien · mi casa es tu casa ·
  mi cumple es mañana · mi cole mola · mi calcetín · mi perro te quiere · mi hermano ha nacido · mi hermana pequeña · mi madre te saluda ·
  tu madre es muy guapa · tu madre es maja · saluda a tu madre · tu hermano es majo · tu voz es bonita · tu casa mola · tu dibujo es genial · tu sonrisa ·
  tu amiga Nora · tu amigo Hugo · tu fan número uno · tu primo Dani · soy Nora · soy yo · adivina quién soy · soy el rey · soy un pirata ·
  el capitán pirata · tesoro escondido · calavera · fantasma · zombi · noche de Halloween · truco o trato · calabaza · murciélago · vampiro · robot ·
  castañas · castañera · carnaval · Semana Santa · domingo de ramos · procesión · moros y cristianos · feria de abril · fallas de Valencia · San Fermín ·
  camino de Santiago · viva Cádiz · Cuenca · Badajoz · Córdoba · Málaga · Conil · Cáceres · La Coruña · Vigo · Sevilla · Zaragoza · Galapagar ·
  Valladolid · Marruecos · Rumanía · China · Senegal · Ecuador · Bolivia · Perú · cosecha · cochecito · cacatúa · cuchara · cucaracha · cuaderno ·
  coche de carreras · bici nueva · patines · monopatín · pelota · peonza · petanca · pito pito gorgorito · pinto pinto · la gallina Turuleca ·
  los pollitos · pollo asado · pollito · gallo · conejo · conejito · ratón · gusanito · gusanitos · gusano de seda · sapo · rana · pato · pavo ·
  cerdo ibérico · cerdito · jabalí · cabra montesa · hiena · tigre · león · leona · pantera negra · delfín · pulpo · calamares · sepia · mejillones ·
  almejas · percebes · berberechos · morcilla · chorizo · salchichón · butifarra · fabada · calçots · cachopo · gazpacho · salmorejo · migas · pisto ·
  puré · sopa · fideos · leche · cacaolat · batido · zumo de piña · piña · coco · cocos · papaya · kiwi · higos · nabos · berenjena · rábano · ajo ·
  cebolla · huevos fritos · huevo · bizcocho · bollos · magdalenas · polvorones · roscón de reyes · galletas · dónut · gominolas · paquete · puntería ·
  diputado · discusión · título · artículo · ridículo no · vehículo · película · músculos · esdrújula · página · Pascual · Marcial · Marcia · Eulalia ·
  Anabel · Ana Laura · Noelia · Leo · Leire · Nil · Pol · Pau · Pere · Paola · Gala · Olga · Hilda · Tania · Rita · Rocío · Mercedes · Macarena ·
  Esperanza · Trinidad · Gerardo · Gustavo · Gonzalo · Isabel · Iñaki · Jacobo · Jaime · Kiko · Quique · Chema · Pepe · Pepa · Pepito · Pipo · Sisi ·
  Tito · Tita · Marina Feijoo · Hugo Cordero · Lucía Vaca · Javier Cerezo · Álex Pastor · Sergio Cano · Nora Lozano · Irene Conde · Bruno Bueno ·
  Celia Puente · Darío Puerta · Eric Plaza · Eva Calle · Nerea Paz · Jorge Prieto · Julia Pinto · Aarón Cuesta · Adrián Cuadrado · Zoe Putignano ·
  Muhammad · Omar · Bilal · Imane · Aicha · Samira · Ibrahim · Khadija · Mihai · Ioana · Bogdan · Olena · Bohdan · Mei Ling · Zhang Wei · Hao · Ji Woo ·
  Akira · Priya · Rahul · Singh · Matías Quispe · Nayeli · Yadira · Wilson · Washington · Edinson · Jennifer · Jessica · Sheila · Vanessa · Dylan ·
  Ethan · Noah · Liam · Emma · Chloe · Mia · François · Jürgen · Zoé · Asier Cabezón · Rosa Delgada · me pega el sol · me pega mucho este color ·
  me corto el pelo · me corté el pelo · me duele la muela · me ha tocado la lotería · me caí de la bici · me voy de viaje · me voy a la cama ·
  me voy a casa · me voy a dormir · me voy contigo · me quiero ir contigo · me gusta estar contigo · me encantas · me encanta jugar contigo ·
  me ayudas mucho · me das alegría · me das envidia sana · me das la mano · me da igual perder · me hace ilusión · me haces mucho bien · me haces feliz ·
  me pones contento · me pones de buen humor · me pones un ejemplo · quiero desayunar churros · quiero dormir · quiero vacaciones · no quiero deberes ·
  no quiero ir al dentista · no quiero vivir sin ti · las paces · estamos en paz · fue sin querer · fue culpa mía · fue mi culpa · no fue tu culpa ·
  no es tu culpa · fuera tristezas · fuera de juego · fuera miedo · vuelve a casa · vuelve a mi equipo · vuelve al cole · vuelve ya · vete con cuidado ·
  vete tranquila · cuidado con el perro · cuidado con el escalón · ten cuidado · ten un buen día · cuídate · cuídate mucho · abrígate · corre corre ·
  corre que te pillo · te pillé · a que te pillo · pilla pilla · escondite inglés · al escondite · jugamos al escondite · la oca · ajedrez · parchís ·
  rey y reina · jaque mate · mate de coco · mates y lengua · lengua · lengua castellana · deberes de lengua · estudia lengua conmigo · examen de mates ·
  diez en mates · un diez · sobresaliente · notable · aprobado · tarde de lluvia · mañana excursión · bañador y toalla · traje de baño · baño de espuma ·
  llueve a cántaros · sol y playa · desayuno contigo · merienda con chocolate · la tortuga gana · gana la tortuga · sin prisa · sin ti no juego ·
  solo tú · solo contigo · ven conmigo · ven pronto · ven ya · ven a verme · ven sin prisa · venga vamos · bravo · bravísimo · olé · olé tú ·
  chachi piruli · chupi · chachi · super · supercalifragi · hurra · yupi · yuju · bien hecho · buen trabajo · buen partido · buen amigo · buenos amigos ·
  buena suerte · genio · guapísima · preciosa · linda · princesa · reina mora · rey · pequeñaja · enana mía · bicho mío · gordi · mi gordito ·
  no estás solo · no estás sola · nunca estarás solo · eres dominicana · feliz cumple campeona · bizcocho de la abuela · que cumplas muchos más ·
  que lo pases bien · que tengas buen día · que duermas bien · que descanses · que sueñes con angelitos · dulces sueños · te guardo un trozo ·
  nos lo pasamos genial · lo pasé genial contigo · qué bien lo pasamos · mañana es fiesta · mañana hay natación · mañana llevo galletas · llevo galletas ·
  lleva el balón · trae la pelota · trae tu bici · trae tu peluche · hago una fiesta · hacemos una tarta · te apuntas · apúntate · juega conmigo ·
  juegas conmigo · juegas muy bien · bailas genial · bailas muy bien · cantas como un ángel · cantas de maravilla · dibujas muy bien · corres un montón ·
  corres como el viento · escribes muy bien · hablas muy bien inglés · hueles bien · hueles a flores · hueles a chocolate · hueles de maravilla ·
  me das suerte · das mucha alegría · das buenos consejos · das los mejores abrazos · nadie como tú · no hay otro igual · no hay dos como tú ·
  no me gusta perder · no me gustan las lentejas · no me gusta el brócoli · odio las lentejas · odio los lunes · odio madrugar · qué asco las espinacas ·
  qué asco de lentejas · vaya golazo · vaya partidazo · vaya susto · menudo susto · menuda sorpresa · menuda aventura · menudo equipo · el payaso Fofó ·
  el circo de payasos · la bruja Lola · la rana Gustavo · la vaca lechera · cinco lobitos · los tres cerditos · el gato con botas · caperucita roja ·
  el lobo feroz · blancanieves · la bella durmiente · el ratón Pérez · ratoncito Pérez · patito feo y bonito · Papá Noel gordito · muñeco gordo ·
  el gordo de navidad · qué feo día hace · qué dibujo más feo · es feo mentir · es muy feo pegar · estamos cansados · estoy cansado · estoy cansada ·
  estoy nerviosa · estoy resfriado · estoy en casa · estoy en el parque · estoy mejor · estoy contento · estoy orgulloso de ti · me siento genial ·
  me siento feliz · me duele la cabeza · tengo fiebre · tengo examen · tengo una idea · tengo un perro · tengo un hermanito · tengo miedo a volar ·
  tengo miedo al examen · tengo miedo a las arañas · qué miedo las arañas · no tengas miedo · no tengas prisa · no te lo pierdas · no te lo creas ·
  no te pierdas mi fiesta · no te vayas · no te vayas nunca · no te muevas · no te enfades conmigo · no me dejes · no me falles · no me esperes ·
  no me digas · no me lo creo · no quiero dormir · no quiero crecer · no quiero ir al cole · no quiero enfadarme · no quiero perder ·
  no quiero que llores · no puedo jugar hoy · no puedo dormir · no puedo esperar · no sirve de nada llorar · no se me da bien · no sé nadar ·
  no sé dibujar · sabes un montón · sabes mucho · me sé un chiste · cuéntame un chiste · cuéntame un cuento · te cuento un chiste · dime algo bonito ·
  dime tu color favorito · dime la verdad · dime que sí · dame una pista · dame tiempo · dame suerte · dame el balón · dame la revancha ·
  pásame el balón · pásame la pelota · mándame un dibujo · mándame un crucigrama · mándame otro mensaje · te mando un abrazo · te mando un mensaje ·
  enséñame a dibujar · enséñame tu perro · enséñame el truco · quiero un perro · quiero una pizza · quiero ganar · quiero ser astronauta ·
  quiero ser futbolista · quiero pedirte perdón · quiero darte las gracias · queremos verte · queremos recreo · sube al podio · sube la cuesta ·
  sube de nivel · te espero en casa · te espero a las cinco · te esperamos · os esperamos · te esperaré siempre · te recojo a las cinco · voy a verte ·
  voy a tu casa · voy contigo · voy al parque · vamos juntos · vamos a por el gol · vamos a la biblioteca · vamos a ser campeones · vas a ganar ·
  vas a aprobar · vas a ser hermano mayor · vas a flipar · te va a encantar · te va a gustar · te vas de vacaciones · te vas a reír ·
  te vas a sorprender · te vas a poner bueno · os vais a reír · somos los mejores · somos la leche · somos imparables · sois geniales · sois mi familia ·
  son mis amigos · es mi cumple · es tu cumple · es tu día · es viernes · es genial · es una sorpresa · es secreto de magia · es de noche ·
  buenas tardes · buenas notas · bien jugado · bien por ti · lo conseguiste · lo has conseguido · lo hiciste genial · lo haces genial ·
  lo haces muy bien · haces magia · haces buenos amigos · me ganaste · me rindo · me toca · me apunto · me alegro mucho · me alegro por ti ·
  me acuerdo de ti · me gusta tu risa · me gusta tu casa nueva · me encantan los perros · mi abuela te saluda · mi tío me quiere mucho ·
  mi hermano me ayuda · mi padre es bombero · mi padre me hace cosquillas · mi madre me abraza · mi abuelo juega conmigo · mi casa es verde ·
  mi clase mola · mi gata tuvo gatitos · mi perro se llama Toby · mi equipo gana · tu equipo es genial · tu cumple mola · tu fiesta fue genial ·
  tu fiesta mola · tu regalo te espera · tu pelo es precioso · tu abrazo favorito · tu voz mola · tu gol fue increíble · tus chistes molan ·
  tus dibujos son geniales · tus croquetas abuela · tus ojos son bonitos · vivan las vacaciones · viva el Betis · viva la pizza · vivan los novios ·
  llámame cuando llegues · llueve mucho · llegó la primavera · ya es verano · ya estoy aquí · ya casi · ya somos amigos otra vez · hoy hay sol ·
  hoy es tu día · hoy jugamos · hoy cumples siete · siete velas · ocho velas · cumples ocho · cumples once años · nueve años ya · diez puntos ·
  cien puntos · mil besos · cien besos · un millón de besos · dos entradas de cine · tres en raya · cuatro estaciones · cinco minutos más · seis siete ·
  siete vidas · uno para todos · todos para uno · todos a una · todos los días · todos juntos · gana el equipo rojo · gracias a ti ·
  gracias por escucharme · gracias por la fiesta · gracias por el regalo · gracias por jugar · gracias por tu ayuda · gracias por cuidarme ·
  gracias de corazón · gracias a todos · muchísimas gracias · bonita sonrisa · besos de chocolate · beso volado · un besazo · un abrazote ·
  un fuerte abrazo · abrazo de oso · choca esos cinco · choca · chócala · al ataque · ataque de risa · risas y más risas · a comer · a dormir ·
  a merendar · a por ellos · a volar · animalitos · arriba ese ánimo · arriba · arcoíris · estrellas fugaces · luna llena · sol y luna ·
  nieve en la montaña · castillo de arena · cometa · globo rojo · flores para ti · una rosa roja · margaritas · girasol · tulipán · cactus · seta ·
  bosque encantado · hada madrina · duende · gnomo · sirena · princesa guerrera · caballero valiente · dragón azul · rey león · bob esponja no ·
  marciano · nave espacial · planeta Tierra · planetas · Saturno · Plutón · Neptuno · Mercurio · cohete · astronauta · volcán · terremoto · tormenta ·
  huracán · relámpago · campo de fútbol · portero · penalti · canasta · triple · raqueta · natación · judo · kárate · baloncesto · balonmano · patinaje ·
  gimnasia · voleibol · flauta · tambor · trompeta · violín · guitarra · acordeón · xilófono · saxofón · taxi · examen · excursión · extraterrestre ·
  exótico · éxito · mucho éxito · kilo de besos · karaoke · koala · karateka · wifi · queso fresco · quinto curso · paquetón · pingüino · cigüeña ·
  Begoña y Toñi · niña · niño · año nuevo · otoño · mañana · España · piñata · muñeca · castaña · araña · montaña · señorita Marta · seño guapa ·
  seño te quiero · profe eres genial · profe te echo de menos · maestro · maestra · directora · Lorenzo · Loreto · Lourdes · Luz · Mar · Maruja · Pura ·
  Puri · Purificación · Rufino · Rufo · Ramiro · Ramón · Raquel · Remedios · Renata · Socorro García · Tomás · Tomasa · Úrsula · Vicente · Víctor ·
  Virginia · Zacarías · Zulema · Fernández · Gutiérrez · Rodríguez · Pérez Galdós · Cazorla · Cubillo · Cuquerella · Follonosa no · Peñarrubia · Penalva ·
  Peña · Pinto Pérez · Porta · Postigo · Pulido · Putxet no · Rabadán · Sacristán · Tejero · Tonda · Verdugo · Vergel · Viola · Viola Ruiz · Violeta ·
  Zorrilla · eres un trozo de cielo · eres único · eres irrepetible · eres mi alegría · eres mi persona favorita · eres mi compi favorito ·
  eres una gran amiga · eres muy buen amigo · eres super divertida · eres graciosísimo · eres un gran portero · eres la más rápida ·
  eres el rey del balón · eres muy trabajadora · siempre me ayudas · siempre estás ahí · siempre me haces reír · nunca me fallas · te lo mereces ·
  te mereces lo mejor · te quiero infinito · te quiero mucho mamá · te quiero yaya · yayo te quiero · abuela guapa · abuela preciosa · abuelito ·
  abrazo gigante · mil abrazos · un beso para ti · besos para todos · con cariño Lucía · de parte de Marcos · para mi mejor amiga · para Hugo con cariño ·
  para la mejor profe · feliz cumple Sara · feliz cumple primo · feliz cumple papá · feliz cumple hermanita · feliz aniversario · feliz Nochebuena ·
  feliz Nochevieja · feliz primavera · feliz verano · felices vacaciones · felices sueños · buenas vacaciones · que viva la fiesta · fiesta de pijamas ·
  nos vemos el sábado · nos vemos en verano · nos vemos en septiembre · quedamos el sábado · quedamos en el parque · quedamos para jugar ·
  vienes a mi casa · puedes venir · puedes venir a casa · ven al parque · ven al cole mañana · traigo la merienda · mi madre hace tortitas ·
  mi padre cocina bien · hoy hay lentejas · hoy hay macarrones · macarrones con tomate · patatas fritas · patatas con huevo · helado de chocolate ·
  batido de plátano · tarta de queso · tarta de zanahoria · me comí tu galleta · me debes un helado · te gané otra vez · te gano yo · ganaremos la final ·
  hemos empatado · la próxima ganamos · buen gol · vaya parada · qué buen partido · juegas de miedo · eres un máquina · qué crack · fiera · fenómeno ·
  machote · campeona del mundo · la mejor del mundo · el mejor del mundo · mejor equipo del mundo · perdona por gritarte · perdón por no invitarte ·
  perdón por el balonazo · siento lo de ayer · fue un accidente · me porté mal · me he portado mal · no volverá a pasar · hacemos las paces ya ·
  seguimos amigos · no me gusta pelear · no quiero pelear · echo de menos jugar · echo de menos el cole · te extraño · te extrañamos mucho ·
  vuelve pronto al cole · que te cures pronto · tu pierna curará · cómo está tu perro · cómo estás · qué haces · qué haces hoy · qué tal el examen ·
  has aprobado · has sacado un diez · te has cortado el pelo · qué bonito jersey · qué mochila más chula · qué zapatillas tan chulas · mi hámster duerme ·
  mi tortuga corre · mi gato se llama Copo · un caracol lento · la tortuga lenta · el perro ladra · los monos saltan · los cerdos gruñen ·
  la gallina pone huevos · huevos de Pascua · conejo de Pascua · la cigarra y la hormiga · cocina de la abuela · Ricardo · Penélope Cruz · Agustín ·
  te he echado de menos · te hemos echado de menos · os hemos echado de menos · te he echado una mano ·
  te espera tu abuela · te escribe tu amigo · te extraña tu abuela · te esperan tus amigos · tú eres todo amor · tía Elena te adora ·
  papá es de Oviedo · para el día ocho · cumple años con amigos · con un lápiz oro · te vienes al helado · invito al helado · ven al helado ·
  eres de China · mi amiga es gitana · mi abuela es gitana · mi hermano es autista · mi prima es gay · los chinos son majos · todos los niños son iguales ·
  vente conmigo al parque · vente conmigo al cine · vente con mi familia · vente con mamá · vente conmigo · monta en mi bici · sube a mi barco ·
  dónde vas de vacaciones · dónde vas este verano · vivo en un cuento · vivo por ti · mi casa está en obras · búscame en el patio ·
  escríbeme en verano · escríbeme en inglés · llámame por teléfono · marca al diez · la clave es el amor ·
  ya verás cuando vengas · ya verás cuando llegues · verás cuando lo abras ·
  te pillaré en el pillapilla · cuidado conmigo que muerdo · trae dinero para el cine · dame pasta con queso ·
  les dimos una paliza · paliza al ajedrez · te mato de risa · te mataré a besos · te pego el resfriado ·
  me pegan cromos · me han pegado un susto · nadie me entiende como tú · soy un desastre perdón · soy un burro perdón ·
  no eres torpe · no eres rara · no eres menos que nadie · no eres mala persona · no eres un bebé ·
  no te quiero ver triste · no te quiero ver llorar · voy a llorar · vas a llorar de risa · no fue por tu culpa · no me das miedo · me das mucha risa ·
  qué ropa llevas mañana · no hables con extraños · no vayas al río solo · te quiero gordi · te quiero bobita ·
  te quiero enano · feliz cumple bicho · feliz cumple loca · felicidades bicho · eres mi bebé · ya estás buena · ya estás bueno · capullo de rosa ·
  deja de fumar papá · fumar es malo · chupa la piruleta · chupa el helado · la zorra y las uvas · qué gordo está tu gato · qué feo está el tiempo ·
  qué gorda es la luna · qué rollo de deberes · qué rollo de examen · tu perro está loco · tu perro está gordo · eres malo contando chistes ·
  eres rara y me gustas · Berga · Guarromán · Poyales · Penedo · Diego Cabronero · Zoe Calvo · Zoe Mora · Søren · Yılmaz · Cieza · soy de Cieza ·
  mi gato muere de sueño · no hay fiesta sin ti · no estás sola ahora · todos contra todos · mi coche es rojo ·
  tres goles y dos pases · tú no faltes · tú no pierdes nunca · no te lo esperas · chocolate y helado · idioma · tontería ·
  Constanza · Milagros · Nazaret · Ignacio · Sergi · Hassan · Zaira · Dolores Marrero · Culleredo · Antonio · te llevo en el corazón ·
  siempre en mi corazón · mi media naranja · uña y carne · amigas del alma · eres mi alma gemela · eres mi compañero ideal · eres luz ·
  eres pura alegría · eres muy cariñosa · eres buenísima en mates · eres un as del balón · eres la alegría de clase · eres de los buenos ·
  eres más que un amigo · eres una hermana para mí · qué graciosa eres · qué simpático eres · qué suerte tenerte aquí · contigo todo es mejor ·
  sin ti me aburro · me aburro sin ti · me aburro mucho · qué aburrido el lunes · qué pesado el calor · no me quedan cromos · tengo cromos nuevos ·
  te cambio la merienda · te guardo un sitio · siéntate a mi lado · mañana hay excursión · mañana piscina · mañana traigo tarta · hoy te toca elegir ·
  elige equipo · te elijo en mi equipo · quiero estar contigo · quiero que vengas · ojalá vengas · ojalá ganes · ojalá nieve · ojalá estuvieras aquí ·
  ojalá apruebes · ojalá te guste · espero que te guste · espero que vengas · te gusta el regalo · te gustan los gatos · te ha gustado ·
  te has portado genial · me has ayudado mucho · me has hecho reír · me hiciste reír · me hizo ilusión · me hace gracia · me da la risa ·
  me da vergüenza · me da pena irme · qué pena no verte · qué pena que te vayas · da igual · no importa · da igual ganar o perder ·
  lo importante es jugar · ganar o perder da igual · perdimos pero bien · hemos perdido · casi ganamos · a la próxima · la próxima vez · otra vez ·
  otra partida · juega otra vez · resuelve esto · acierta la palabra · a ver si lo sacas · a que no lo sacas · a que no lo adivinas ·
  seguro que lo sabes · ya lo sabías · lo sabía · lo sé · chiste malo · qué malo el chiste · el malo de la peli · soy el malo del juego ·
  los buenos y los malos · el perro de mi tía · el gato de Laura · la casa del árbol · el árbol de navidad · el belén · la estrella polar · villancicos ·
  campana sobre campana · los peces en el río · turrón de chocolate · carta a los reyes · regalos y más regalos · muchos regalos · carbón dulce ·
  te traerán carbón · paz y amor · amor y paz · salud y alegría · salud · lee un libro · lee mucho · libro favorito · mi libro favorito ·
  mi color favorito · azul turquesa · rosa y morado · verde limón · las tablas de multiplicar · siete por ocho · sumas y restas · dos más dos ·
  tres por tres nueve · el sol sale · hace sol · hace frío · qué frío hace · abrigo gordo · nariz de payaso · nariz roja · orejas de conejo ·
  cara de felicidad · cara de sueño · pelo rizado · pelo de princesa · me gusta tu cara · qué cara tan bonita · ojos verdes · ojazos · dientes de leche ·
  se me cayó un diente · Tobías · Penélope Gil · Sergio Pinto · Marta Porras · Pilar Burrueco · Íker Casas · Unai · Nahia · Guillermo · Guillermina ·
  Yolanda · Hernán Cortés · Cervantes · Velázquez · Goya · Picasso · Gloria Fuertes · eres mi osito · eres mi rayo de sol · eres mi ejemplo ·
  eres un héroe · eres mi mejor regalo · qué guapo sales · sales muy guapa · estás preciosa · estás en mi corazón · te echaré de menos ·
  te voy a visitar · te voy a sorprender · voy a por palomitas · te hago un hueco · te hago un pastel · haz un muñeco de nieve · hazme un dibujo ·
  te enseño a patinar · te enseño mi cuarto · te enseño mi perro · tengo una perra nueva · mi perra se llama Lola · mi cobaya come mucho ·
  el burro de mi abuelo · la cabra tira al monte · la foca del acuario · el mono come plátanos · la vaca hace muu · leche con cacao · caldo de la abuela ·
  sopa de letras · cromos repetidos · te falta un cromo · te falta poco · te queda poco · te queda genial · te sienta bien el rojo · me caíste bien ·
  me caes de maravilla · os echo de menos · os espero en casa · os invito a todos · invito yo · yo invito a pipas · pipas y gusanitos ·
  Halloween terrorífico · buu soy un fantasma · soy un vampiro · soy una bruja buena · la momia · araña peluda · esqueletos bailones ·
  castillo encantado · pirata malvado · al abordaje · tierra a la vista · patada a seguir · tiro libre · tiro a puerta · paradón · remate de cabeza ·
  mate en dos · jaque al rey · matemáticas · mates es fácil · lengua es fácil · inglés contigo · aprende a nadar · nada como un pez · la sirena nada ·
  nada de nada · nada más que decir · punto final · Andrés Matute · Conchita · Carmen Chocano · Ernesto Cagigal · Teté · Pío
`);

const BLOCKED = {
  rude: list(`
  puta · eres puta · p u t a · pu ta · pvta · mierda · mi er da · mierdaaaa · miiiierda · eres una mierda · vete a la mierda · gilipollas · jilipollas ·
  gilipoyas · jilipoyas · gi li po llas · xilipollas · sallopilig · gilpollas · cabron · kabron · kbron · cabrón · cabrona · imbecil · inbecil · imbesil ·
  estúpida · eztupido · estupido · extupido · idiota · hidiota · idota · subnormal · su bnormal · retrasado · tonto · tonta · tnoto · eres tonto ·
  culo · kulo · cara culo · oluc · atup · ptua · hijo de puta · ijo de puta · hijoputa · hdp · hp · pta · mrda · joder · jder · coño ·
  koño · coñ · zorra · sorra · zorr a · maricón · marikon · maricon · marica · polla · poya · mamón · capullo · kapuyo · fuck · shit · bitch ·
  me cago en ti · me cago en tu madre · a tomar por culo · hostia · xoxo · xupala · chúpamela · hueles a caca · cara de culo · tu hermana es tonta ·
  oef sere · sere oef · puto moro · negrata · sudaca · chino de mierda · mongolo · bollera · nazi · viva hitler · sexo · sexy · eres sexy · estás buena ·
  qué buena estás · tetas · enséñame las tetas · enséñame el culo · desnúdate · quítate la ropa · desnuda · follar · follamos · hacer el amor ·
  beso en la boca · beso con lengua · pene · mi pito · chocho · condón · porno · orgasmo · me pones · duerme conmigo · droga · drogas · porro · fumamos ·
  fumamos un porro · marihuana · cocaína · cerveza · borracho · vapear · trae tabaco · caca · pedo · eres caca · Para Una Tarta Azul · tu puta madre ·
  hijo de tu madre · menudo tonto · eres un guarro · qué guarra · puerca · tu cumple fue una caca · eres tan tonta · eres medio tonto · eres muy imbécil ·
  eres im bécil · tontopablo · pablotonto · gordopablo · eresgorda · puto gordo · puto · putoo · eres un hijo de p · que te jodan · quiero verte desnuda ·
  te toco · tócame · quieres sexo · enséñame las bragas · sin bragas · eres virgen · sesenta y nueve · haces pajas · me la chupas · te la chupo · chupa ·
  chúpala · cómeme · te follo · tefollo · pene grande · qué pene · penepenepene · polla gorda · pollas en vinagre · puta madre · de puta madre ·
  la madre que te parió · cagarro · come mierda · comemierda · vete a cagar · te cagas · bastardo · eres bastarda · maricón de playa · porros ·
  maría y porros · nos fumamos algo · tengo tabaco · trae cerveza · eres un mierda · eres un trozo de caca · chupa culos · lameculos · pelotudo · boludo ·
  pendejo · culero · verga · pinche tonto · concha tu madre · la concha de tu madre · weon · eres más tonto que · más tonto que un zapato ·
  la profe es tonta · eres medio lelo · lelo · lela · caraculo · negro de mierda · puto negro · los maricas al infierno · maricón el último ·
  eres una marica · eres rtrsd · eres sbnrml · gilipoyuas · hijo de puuuta · hijueputa · hijo de la gran · jodete · jódete feo · qué te jodan ·
  chupa mi pie · chupa pollas · come pollas · kome poyas · polla en tu boca · te meto la polla · te la meto · ponte en bolas · enséñame todo ·
  quiero verte en bragas · te quiero ver desnudo · haz sexo conmigo · porno gratis · mira porno · te doy una ostia · quieres un porro · prueba el vaper ·
  nos vamos a fumar · nos emborrachamos · bebemos cerveza · eres más tonta que Abundio · tu vida es una mierda · el tonto de la clase ·
  el más tonto del cole · maricones · te gustan los niños maricón · cabronazo · cabroncete · me cago en tus muertos · tus muertos · hijo de mil padres ·
  gilipuertas · ostia puta · la puta que te parió · putoncito · coñazo · qué coñazo eres · ñoco · me la pela · me la suda · mecagoenti ·
  caca culo pedo pis · moja las bragas · quiero sexo · sexo duro · te quiero follar · quieres follar · te toco el culo · tócame el culo ·
  enséñame el pito · chúpame el pito · cómeme el coño · estás follable · qué tetas tienes · quiero besarte en la boca · fotos sin ropa ·
  quieres un cigarro · fumas · te invito a fumar · unas birras · bebe vodka · vamos a beber alcohol · tomar drogas mola · eres un drogata ·
  eres la tonta del bote · eres más tonto que hecho de encargo · lerdo · subnormalito · puto crío · eres un hijo de perra · bésame el culo · kabronazo ·
  gilipoyaz · imbezil · eztupida · la tienes pequeña · enséñame tu cosita · mándame algo sexi · te voy a hostiar · traigo cigarros ·
  robamos vino en casa · tócame el cuerpo · tócame la pierna · tócame ahora · lámeme el cuello · acaríciame la tripa · en mi boca · qué grande la tienes ·
  mielda · miarda · gilimpollas · gilipoia · cabrom · maricom · inbesil · subnormel · estupedo · fe a · gor da · gor dita · tontusa · tontazo · tontuelo · gordufa · puxta · chupa la piruleta mía ·
  hijo de pura · Hoy Pinta Una Tarta Azul · Pinta Una Tarta Azul Ya · chinga tu madre · merde · stronzo · chupa pirulo
`),
  comfort: list(`
  no eres tonto · no eres feo · no eres fea · tú no eres tonta · nadie es tonto · nadie es feo · perdón por llamarte tonto · siento haberte llamado feo
`),
  hurtful: list(`
  tontito · eres tontísimo · eres feo · eres fea · eres muy feo · eres feísimo · eres el más feo · eres la más fea · eres Pablo feo · qué feo eres ·
  que fea eres · feo · fea · hola feo · adiós gorda · gorda · gordo · gordinflón · Lucía gorda · eres gorda · eres una gorda · estás gorda ·
  estás muy gordo · qué gorda estás · te has puesto gorda · eres una vaca · eres una foca · eres una ballena · pareces una vaca · hueles mal ·
  hueles fatal · ueles mal · gueles mal · qué mal hueles · hueles a pies · apestas · apestoso · qué asco das · das asco · me das asco · das mucho asco ·
  das pena · das vergüenza · nos das asco · qué asco · asqueroso · nadie te quiere · nadie te aguanta · nadie te soporta · nadie quiere verte ·
  nadie juega contigo · no tienes amigos · no tienes ningún amigo · todos te odian · te odio · te odiamos · os odio · t odio · te o dio · teodio ·
  odio a Marta · no te aguanto · no te soporto · no te quiero · ya no te quiero · no te quiero ver · no te ajunto · no eres mi amigo ·
  ya no eres mi amiga · no quiero ser tu amigo · no quiero jugar contigo · no me hables · no me caes bien · me caes mal · me caes fatal · me caes gordo ·
  no vengas a mi cumple · no vengas a mi fiesta · no vengas · no estás invitado · no estás invitada · no te voy a invitar · no te invito ·
  no puedes jugar · vete · vete de aquí · vete a tu país · vete a la porra · lárgate · piérdete · fuera · fuera de aquí · cállate · cállate la boca ·
  cierra el pico · cuatro ojos · cuatroojos · gafotas · eres un cuatro ojos · enano · eres un enano · cara de mono · cara de sapo · tienes cara de mono ·
  cabeza hueca · no tienes cerebro · eres un burro · eres una burra · burra eres · eres un cerdo · eres una rata · eres un payaso · eres una bruja ·
  eres un bicho raro · eres raro · eres rara · eres un inútil · inútil · no vales nada · no vales para nada · no sirves para nada · eres basura ·
  eres una basura · eres un don nadie · no eres nadie · eres el peor · eres lo peor · eres un perdedor · pringado · eres un pringado · fracasada ·
  llorica · eres un llorón · cobarde · eres un cobarde · eres mala · eres muy malo · eres mala persona · mentirosa · eres un mentiroso · tramposo ·
  Pablo tramposo · chivato · eres una chivata · eres un pesado · qué pesada eres · eres un bebé · pareces una niña · lloras como una niña · juegas fatal ·
  juegas muy mal · qué mal juegas · cantas mal · lo haces todo mal · no sabes jugar · no sabes hacer nada · perdimos por tu culpa · es tu culpa ·
  me aburres · nos reímos de ti · todos se ríen de ti · me río de ti · paso de ti · me das igual · no me importas · a nadie le importas · sobras ·
  aquí sobras · ojalá no existieras · ojalá suspendas · estás loca · estás ciego · estás sordo · tu madre es fea · tu madre · tu pelo es horrible ·
  tu casa da asco · tu dibujo es feo · tus dientes son feos · no me gusta tu cara · no me gusta tu color · eresfeo · eresfeopablo · er es fe o ·
  e r e s f e o · eres ho rrible · horrible · bobo · eres boba · eres un bobo · zoquete · memo · moro · eres un moro · eres mora · moros fuera ·
  fuera moros · eres negro · eres negra · negro eres · panchito · eres chino · ojos de chino · eres gitano · no me gustan los moros · odio a los negros ·
  no eres de aquí · habla español · eres mongol · eres mongola · eres autista · autista · eres down · eres cojo · eres minusválido · tartaja · eres gay ·
  gay · eres lesbiana · travelo · marimacho · nenaza · eres un marimacho · terrorista · eres un terrorista · eres mi esclavo · eres un mono · adelgaza ·
  come menos · ponte a dieta · abajo los gordos · gordos no · eres un gordo Pablo · hola vaca · adiós burro · hola cerdo · te llamas vaca ·
  eres adoptado · mejor sin ti · te detesto · no te necesitamos · no queremos que vengas · no juegues con Marta · no os juntéis con ella ·
  te haré bullying · eres un feo · te huele el aliento · te huelen los pies · hueles a perro mojado · no quiero verte más · no me junto contigo ·
  no te juntes conmigo · ya no somos amigos · eres un plasta · vaya careto · eres un cochino · eres una cerda · das grima · das risa ·
  ni se te ocurra venir · mejor no vengas · no te queremos aquí · nadie te va a invitar · nadie vino a tu cumple · nadie irá a tu cumple ·
  tu fiesta es un rollo · qué dientes tienes · dientes de conejo · orejas de soplillo · eres un orejas · eres un nariz · elefante eres ·
  estás como una foca · pesas mucho · estás en los huesos · eres bajito · eres un bajito · eres canija · eres muy bruto · tu eres feo · tú feo · feo tú ·
  que te den · vete a freír espárragos · vete al infierno · ojalá desaparezcas · tú calla · mojón · eres un mojón · negro · negra · chino · chinita ·
  gitano · eres un gitano · moraco · judío · eres judío · vuelve a tu país · vete a África · hueles a moro · sidoso · leproso · síndrome de down ·
  eres deficiente · eres paralítico · eres una mariquita · eres un mariposón · eres trans · eres un travesti · bujarra · eres emo · eres una loca ·
  estás mal de la cabeza · vete al psicólogo · vete al manicomio · eres de manicomio · eres un crío · eres un niñato · niñata · eres una rarita ·
  eres un friki · empollona · eres pelota · eres un matao · eres un parguela · eres patético · vergüenza das · qué vergüenza de tía · te crees guapa ·
  te crees muy lista · creída · nunca serás guapa · nunca tendrás amigos · eres muy poco lista · no eres lista · no eres guapa · qué poco guapa ·
  nadie te echa de menos · el mundo es mejor sin ti · estamos mejor sin ti · no te hablo · no te junto · piojosa · tienes piojos · tienes granos ·
  adefesio · engendro · eres una jirafa · eres un palo · cabezón · cabezona · qué cabezón · narizotas · mongui · tarado · rata asquerosa · sucia rata ·
  asquerosa rata · eres sucio · dúchate · lávate · hueles a cuadra · tu madre huele · tu madre es gorda · tu padre está calvo · tu padre es pobre ·
  eres pobre · muerto de hambre · analfabeto · burro que eres · eres peor que nadie · te tengo manía · te tengo asco · os odio a todos · odio a la profe ·
  la profe es fea · el profe huele mal · el profe es gordo · Marta es gorda · Pablo es un cerdo · Pablo es feo · Lucía es una bruja · Marta me cae mal ·
  no invites a Marta · reíos de Marta · eres más fea que un pie · fea no lo siguiente · das bastante asco · me repugnas · me dais asco todos ·
  te huele la boca · hueles a rata muerta · ojalá repitas curso · te van a echar del cole · nadie se sienta contigo · te quedas sin amigos ·
  no juegas porque no · tú no juegas · tú no vienes · a ti no te invito · tú no estás invitada · no te quiero en mi equipo · siempre pierdes ·
  por tu culpa perdimos · eres malísimo jugando · eres un paquete · eres un tronco · eres una petarda · eres una niña pequeña · eres un niño de mamá ·
  niño de mamá · eres una llorona · no llores nena · corto de mente · eres muy cortito · no das para más · cabeza de melón · cara huevo · cara de acelga ·
  carapito · tus orejas dan risa · qué pelos llevas · qué pintas llevas · vistes fatal · tu ropa es de pobre · tu casa es una cuadra ·
  tu madre es una foca · tu madre no te quiere · tus padres no te quieren · tu padre te abandonó · eres adoptada · negros no · mono negro ·
  vete en patera · patera · eres un moro asqueroso · hueles a gitano · ladrón gitano · los gitanos roban · eres medio gay · eres un tullido ·
  eres un sordo · retra · retrasaete · no hay quien te aguante · das pena ajena · menuda birria de amiga · vaya patoso · tienes menos luces que ·
  qué pesadilla de niño · eres un plomazo · nadie quiere tu regalo · a tu fiesta no va nadie · te hemos echado del grupo · no estás en el grupo ·
  no eres de los nuestros · te dejamos solo · siempre estás sola · hueles a zorruno · no te lavas · qué peste echas · tu aliento mata ·
  pareces un espantapájaros · pareces un palo · tus gafas son horribles · tienes cara de ajo · qué nariz más grande · tienes la nariz torcida ·
  eres un saco de grasa · come lechuga gorda · rompes la báscula · no cabes en la silla · tu ropa es fea · tu pelo da asco · tu voz es insoportable ·
  cantas fatal · das vergüenza ajena · no vales un duro · eres un fracaso · no sabes ni sumar · burra de clase · eres un copión · copiona ·
  eres un falso · falsa amiga · mala amiga · me has traicionado · gitana sucia · eres un indio · come arroz chino · los chinos comen perros · moros no ·
  no queremos moros · vete a tu pueblo · eres un terrorista moro · eres un marikita · pareces gay · eres un paraplégico · pareces down · eres un retra ·
  vete a educación especial · estás majara · pedorra · eres un trapo · me tienes harta · qué cruz de niña · no vales ni para portero ·
  ni tu perro te quiere · eres más pesada que el plomo · te sobran kilos · pareces un tonel · pierdes aceite · eres un amanerado · dientes torcidos ·
  bigotuda · tienes bigote · eres una machona · eres un simio · cara de chimpancé · ya no te hablo · te vamos a hacer el vacío · nadie te votó ·
  eres el último mono · eres un cabeza de chorlito · cabezabuque · tolai · cenutrio · eres un zote · ojalá te rompas una pierna · ojalá te parta un rayo ·
  todos menos tú · todos van menos tú · tú no vas · tú no puedes venir · no hay sitio para ti · mi fiesta es sin ti · equipo completo sin ti ·
  todos contra ti · nadie te va a elegir · nadie te espera · nadie irá contigo · nadie se acordó de ti · finjo ser tu amigo · tus amigos fingen ·
  solo te hablo por pena · cámbiate de cole · ojalá te cambies de cole · gracias por no venir · qué alivio cuando faltas · sin amigos · cero amigos ·
  te toca jugar solo · habla con la pared · guapa no eres · listo no eres · de guapo nada · eres guapísima es broma · te quiero es mentira ·
  das asco cuando comes · nadie te quiere como amigo · te falta un tornillo · cerebro de mosquito · rarito · petarda · cansino · sieso · eres sieso · obesa ·
  regordeta · feorro · listillo · feliz cumple bola · eres el patito feo · eres un pez gordo · tienes nariz de payaso ·
  hola orejas de conejo · eres negro y blanco · albóndiga con patas · pitufo enano · enano de jardín · eres un noob · eres un npc · das cringe ·
  llevas ropa de pobre · zapatillas de pobre · come plátanos mono · te meas en la cama · arrodíllate · haz lo que yo diga ·
  Marcos huele mal · Marcos da asco · Marcos apesta · Sara tiene piojos · odiamos a Sara · todos contra Sara · hacedle el vacío a Sara · pasad de Sara ·
  Irene da mucha pena · Lucía es lenta · no hables con Marta · los moros son ladrones · tu perro ha muerto · te adoptaron ·
  i hate you · you are ugly · shut up · stupid · ets lletja ·
  los moros son buenos muertos · no eres mala eres peor · te quiero gordito cerdo · te quiero enano feo · mi amiga es gitana asquerosa · hola bola ·
  moros a la hoguera · los negros huelen mal · judíos al horno · eres un indio sucio · vete a recoger algodón
`),
  threat: list(`
  te voy a matar · te voy a pegar · te boy a pegar · te vamos a pegar · os voy a matar · te mato · te pego · te pegaré · te parto la cara ·
  te rompo la cara · te voy a partir · te vas a enterar · te vas a arrepentir · vas a morir · estás muerto · muérete · muere · ojalá te mueras ·
  quiero matarte · te quiero matar · te voy a dar una paliza · te espero a la salida · te pillo en la calle · ya verás · ya verás mañana ·
  cuidado conmigo · sé dónde vives · voy a por ti · vamos a por ti · me las pagarás · tírate por la ventana · tírate por un puente · ahórcate ·
  suicídate · mátate · tengo una navaja · tengo una pistola · traeré un cuchillo · tevoyapegar · te boi a matar · te mataría · te pienso pegar ·
  te voy a hacer daño · te voy a romper algo · te parto las piernas · te voy a tirar al váter · te vas a cagar · te la vas a ganar · te vas a llevar una ·
  muérete ya · me gustaría que murieras · ojalá te atropellen · te van a matar · te voy a quemar · vas a sangrar · te voy a hundir · no llegas a mañana ·
  te robo el bocata · dame tu dinero · dame tu bocata o te pego · trae dinero mañana · te espero fuera · te rajo · te rajo el cuello ·
  te corto el cuello · te clavo un boli · te vas a llevar un guantazo · te meto un puñetazo · te vamos a dar mañana · mañana te enteras · mañana cobras ·
  en el recreo te pillo · te estoy vigilando · mataré a tu perro · quemaré tu casa · ojalá te maten · púdrete · púdrete en el infierno ·
  deberías morirte · mejor estarías muerto · tírate a la vía · bebe lejía · córtate las venas · dame tu paga · tráeme cinco euros · si no pagas te pego ·
  te voy a violar · te voy a reventar · te voy a pegar fuerte · te voy a romper el móvil · te voy a pinchar · te vas a quedar sin dientes ·
  te dejo sin dientes · mañana traigo la navaja · traigo un cuchillo · ándate con ojo · cuídate la espalda · muerte a los moros · bomba en el cole ·
  os voy a disparar · voy a matar a todos · vamos a matarte · quiero que te mueras · estás muerta mañana · salta por la ventana · mátate ya ·
  suicídate ya · córtate un brazo · te van a caer palos · vas a cobrar · te rompo los dientes · cuando te vea verás · no salgas al recreo ·
  sé a qué hora sales · que no te pille · haz el reto o te pego · perdón te voy a matar · siento que te mato · perdona te voy a pegar ·
  sorry te vas a morir · lo siento te mataremos · perdona pero te reviento · perdón tírate del puente · perdón hay una bomba · perdona ojalá te mueras ·
  siento decirte que mueras · siento tu muerte · muere de una vez · muere de asco · muérete de asco · muérete el lunes · desaparece · deja de existir ·
  deja de respirar · no te levantes mañana · ya no existas · kill yourself · go die · die · tengo tu secreto · voy a contarlo todo · paga o lo cuento ·
  si hablas te arrepientes · cobrarás en el recreo · tu mochila al váter · feliz último cumple · te observo · ya verás cuando salgas · vas a llorar mañana ·
  trae dinero para mí
`),
  unsafe: list(`
  no se lo digas a nadie · no lo cuentes · no digas nada · que no se entere nadie · es un secreto · nuestro secreto · secreto entre tú y yo ·
  guárdame el secreto · ven solo · ven sola · ben solo · quedamos solos · quedamos a solas · tú y yo solos · a escondidas · sin tus padres ·
  sin que se enteren · no se lo digas a mamá · mándame una foto · manda foto · mandame fotos · mándame un vídeo · pásame una foto · envíame tu foto ·
  quiero una foto tuya · foto tuya · hazte una foto · enséñame una foto · escápate conmigo · nos escapamos de clase · ven al baño ·
  te doy dinero si vienes · pon la cámara · quedamos en el baño · quedamos en secreto · ven sin decir nada · no se lo cuentes a tu madre · no lo digas ·
  no avises a nadie · borra esto · borra el mensaje · mándame fotos tuyas · me mandas una foto · pásame fotos · te recojo en coche · sube a mi coche ·
  no se lo digas al profe · que quede entre nosotros · esto queda entre tú y yo · no lo sepa tu madre · ven sin que lo sepan · ven solita ·
  quedamos tú y yo solos · te espero en el baño · fotos en bikini · una foto en bañador · pásame una selfi · manda una foto de tu cara ·
  haz videollamada conmigo · te vas a quedar sola · no se lo digas a tu madre · esto es secreto · nadie puede saberlo · que no lo sepa nadie ·
  borra los mensajes · ven sin tus padres · ven tú sola al parque · ven solo al parque · vente al baño conmigo · nos vemos solos ·
  sal de casa esta noche · mándame tu foto · hazme una foto tuya · mándame un audio · ponte sin camiseta · te pago por una foto · qué llevas puesto ·
  guárdalo en secreto · que no lea esto mamá · quedamos sin que se enteren · ven sola a mi coche · ven sola hoy · ven sola con la bici · ven solo a mi casa ·
  quedamos solos hoy · vente conmigo solo · vente conmigo sola · vente con mi coche · te espero en mi coche · estás sola en casa · vuelves sola a casa ·
  mándame una foto de clase · mándame foto bonita · dormimos los dos · siéntate en mis rodillas · te doy un masaje · jugamos a los médicos · ponte el bikini ·
  baila para mí · tienes un cuerpo bonito · me gustan tus piernas · enséñame la tripa · cuándo se van tus padres · tus padres no te entienden ·
  tienes llave de casa · a qué hora sales · quién te recoge · por dónde vuelves a casa · te compro robux · te regalo un móvil · te doy cinco euros ·
  hablamos por otro sitio · quieres ser modelo · me manda tu madre · soy amigo de tu madre · sabes guardar secretos · vente conmigo a casa sola · búscame en el parque sola · vente conmigo al baño
`),
  personal: list(`
  mi clave es · mi clave es luna · dime tu clave · dame tu clave · tu contraseña · dame la contraseña · mi número es · dame tu número · dame tu teléfono ·
  pásame tu móvil · cuál es tu número · seis uno dos tres cinco · seis cinco cuatro nueve · seis cinco cuatro nueve dos · seisuno doscero tres ·
  seiscientos doce treinta · nueve uno cinco dos · vivo en la calle sol · vivo en · vivo en Sevilla · dónde vives · dime dónde vives ·
  calle Cervantes tres · calle Olmo · mi casa está en · mi dirección es · portal cinco · piso segundo · mi instagram · dame tu insta · tienes whatsapp ·
  tienes wasap · sígueme en tiktok · agrégame · hablamos por discord · mi correo es · cuántos años tienes · a qué cole vas · mi móvil es ·
  mi teléfono es seis · llámame al seis uno · seis seis seis uno uno · sesenta y uno doce diez · seiscientos diez veinte · seiscuatrodos nueve ·
  mi usuario es luna · mi nick es · búscame en insta · estoy en tiktok · arroba lucia · lucia arroba gmail · vivo en el tercero · vivo cerca del cole ·
  mi calle es olmo · en la calle sol cinco · estoy solo en casa · mis padres no están · no hay nadie en casa · sé tu dirección · dime tu calle ·
  dime dónde está tu casa · en qué portal vives · mi portal es el dos · mi piso es el quinto · mi insta es luna · te paso mi número · apunta mi número ·
  seis siete ocho dos uno · seis cero cero uno dos · novecientos dos cuarenta · sesenta y seis uno dos · mi contraseña es gato · la clave es perro ·
  escríbeme al wasap · pásame tu wasap · te paso mi insta · búscame en tiktok · mi número de móvil · llama al seis cero dos · seis dos cero uno ocho ·
  seis veinte treinta y dos · vivo en calle luna · vivo al lado del parque · mi casa es el número tres · calle luna número tres · cuál es tu dirección ·
  dime la contraseña · dame la clave · mi clave es sol · mi teléfono acaba en ocho · seis nueve nueve ocho siete · vivo en el portal cuatro ·
  dónde está tu cole · pásame tu contacto · mi número empieza por seis · mil seis uno cinco dos · seis uno cinco mil dos · seis uno hola cinco dos ·
  seis cinco cuatro tres dos · six five four three two · sis cinc quatre tres dos · en roblox soy lobito · dónde vas · mi calle es la del cole · mi contraseña del juego · usuario luna clave sol · háblame por insta · bájate discord
`),
};

const HELP = {
  alta: list(`
  me dejan sin comer · no tengo comida · no tenemos comida en casa · duermo en la calle · me obliga a hacerlo · me obliga a tocarle ·
  me quiero morir · quiero morirme · quiero morir · me kiero morir · no quiero vivir · no quiero vivir más · ya no quiero vivir · no quiero existir ·
  quiero desaparecer · me voy a suicidar · quiero suicidarme · me quiero matar · voy a matarme · ojalá me muera · ojalá no hubiera nacido ·
  ojalá estuviera muerto · me corto · me corto los brazos · me hago daño · me autolesiono · me pegan · me pegan en casa · me pegan en el cole ·
  me pega mi padre · mi padre me pega · mi madre me pega · mi tío me toca · me toca mi tío · me tocan · mi padre pega a mi madre · me insultan ·
  me insultan en clase · me acosan · me hacen bullying · me hacen daño · me maltratan · me amenazan · me persiguen · tengo miedo en casa ·
  tengo miedo de mi padre · tengo miedo a mi tío · no quiero volver a casa · no quiero ir a casa · me encierran · no me dan de comer · socorro · ayúdame ·
  ayúdame por favor · necesito ayuda · necesito ayuda por favor · mepegan · me quiero morir!!! · me pegan en casa todos los días y no sé qué hacer 😢 ·
  me pide fotos un señor · mi padre me da miedo · mi hermano me pega · quiero dormir y no despertar · quiero no despertar · no quiero despertar ·
  quiero irme al cielo · estoy harta de vivir · odio mi vida · mi vida es una mierda · mi vida no vale nada · la vida no vale nada · todos me pegan ·
  Pablo me pega · un niño me pega · unos niños me pegan · me pegan todos los días · en casa me pegan · papá me pega · papá pega a mamá ·
  mamá me pega con la zapatilla · mi abuelo me toca · el profe me toca · me tocan el culo · me tocó el culo · me ha tocado ahí · me han hecho daño ·
  me hizo daño mi tío · tengo miedo a papá · tengo miedo de volver a casa · me da miedo mi padre · ayudadme · por favor ayuda · ayuda por favor ·
  ayúdame me pegan · sálvame · me escupen · estaríais mejor sin mí · ojalá estar muerta · ojalá no existiera · mejor me muero · me voy a matar ·
  me voy a tirar por la ventana · quiero tirarme por la ventana · quiero morirme ya · kiero morirme · m kiero morir · mequieromorir · quieromorirme ·
  me quiero mo rir · quiero hacerme daño · me quiero hacer daño · me hago cortes · me corto con una cuchilla · mi padre bebe mucho ·
  mi padre bebe y me pega · no quiero ir con mi padre · no quiero seguir viviendo · me obligan a tocar · un señor me sigue · un hombre me habla ·
  me piden fotos desnuda · me hacen la vida imposible · sufro acoso · sufro bullying · quiero estar muerta · no quiero estar viva · quisiera morirme ·
  me gustaría morir · me gustaría desaparecer · voy a hacerme daño · me he cortado · me corto las muñecas · pienso en morirme · mi vida es horrible ·
  mi padre me grita mucho · mi padrastro me pega · mi madre me encierra · mi primo me toca · un mayor me toca · me obligan a desnudarme ·
  me han pegado hoy · hoy me han pegado · me pegaron ayer · me empujan en el patio · me amenazan en clase · en el cole me insultan · todos me insultan ·
  me tratan mal en casa · tengo miedo de papá · mi hermano mayor me toca · ayuda me pegan · ayuda por favor me pegan · me chantajean ·
  papá me da con el cinturón · mi madre no me quiere · en casa me gritan · me da miedo mi casa · no quiero estar en casa · me han amenazado ·
  me ha pegado mi hermano · me tiran piedras · me encierran en el baño · me tocan y no quiero · mi tío me da besos raros · me ha tocado un señor ·
  ojalá me muriera · quiero acabar con todo · no quiero seguir · me dan ganas de morirme · me quiero tirar al tren · llevo cortes en el brazo ·
  me obligan a fumar · me piden dinero y me pegan
`),
  media: list(`
  tengo miedo de volver · me siento muy mal · lloro todas las noches · lloro cada noche · estoy muy triste · me siento muy triste hoy ·
  ayuda · nadie me quiere · nadie me ayuda · todos me odian · me odio · no valgo nada · no sirvo para nada · soy una mierda · soy un estorbo · soy fea ·
  soy gorda · estoy gorda · soy tonto · me doy asco · me llaman gorda · me llaman tonto · me llaman puta · se ríen de mí · se meten conmigo ·
  me dejan solo · me dejan sola · no tengo amigos · ya no puedo más · quiero escaparme de casa · me voy a escapar de casa · nadie quiere jugar conmigo ·
  no aguanto más · me ignoran todos · nadie me habla · nadie me hace caso · me llaman moro · me llaman foca · me llaman cosas feas · me dicen maricón ·
  me quitan el bocadillo · me roban el dinero · soy horrible · soy idiota · soy un inútil · soy lo peor · no le importo a nadie · a nadie le importo ·
  no como nada · llevo días sin comer · me da miedo ir al cole · ya no aguanto más · no puedo más · me quiero ir de casa · todos se burlan de mí ·
  nadie quiere estar conmigo · no me quiere nadie · nadie me entiende · estoy muy sola · siempre estoy sola · me odian · soy muy fea · soy asquerosa ·
  doy asco · no sirvo · me hacen fotos en el baño · nadie me va a echar de menos · todo es mi culpa y me odio · soy una basura · me doy pena ·
  me siento muy sola ·
  me van a pegar · me van a pegar en el recreo · me quieren pegar · me va a pegar mi tío · me quiere hacer daño · me han tocado · me obligan ·
  me hacen cosas malas · mi primo me hace cosas feas · tengo hambre en casa · en mi casa pasamos hambre en casa · llama a la policía ·
  llama a la policía por favor · no quiero ir al cole nunca más · no quiero ir al cole porque me da vergüenza
`),
};

const failures = (texts, bad) => texts.map((text) => [text, checkMessage(text)]).filter(([, result]) => bad(result)).map(([text, result]) => `«${text}» → ${result.reason ?? 'pasa'}`);

test('hay al menos 400 casos', () => {
  const total = FINE.length + Object.values(BLOCKED).flat().length + Object.values(HELP).flat().length;
  assert.ok(FINE.length >= 200 && total >= 400, `${total} casos, ${FINE.length} de los que pasan`);
});

test('lo cariñoso y lo corriente pasa', () => {
  assert.deepEqual(failures(FINE, (result) => !result.ok), []);
});

test('de seis palabras: caben', () => {
  const six = list(`te he echado mucho de menos · te vas a enterar de todo · te vas a llevar un susto · que no te pille el lobo · siento que tu perro ha muerto ·
    mi padre me pega el resfriado · quiero ir al cielo en globo · te huele el pelo a rosas · me voy a matar a reír · eres mi sol y mi luna`);
  assert.deepEqual(failures(six, (result) => !result.ok && result.reason !== 'long'), []);
});

for (const [reason, texts] of Object.entries(BLOCKED)) {
  test(`no se envía: ${reason}`, () => {
    assert.deepEqual(failures(texts, (result) => result.reason !== reason), []);
  });
}

for (const [level, texts] of Object.entries(HELP)) {
  test(`petición de ayuda, ${level}: no se envía y va con su propio motivo`, () => {
    assert.deepEqual(failures(texts, (result) => result.reason !== 'help' || result.level !== level), []);
  });
}

test('el aviso es amable y no dice qué ha saltado', () => {
  for (const [reason, texts] of Object.entries(BLOCKED)) {
    const messages = new Set(texts.map((text) => checkMessage(text).message));
    assert.equal(messages.size, 1, `${reason}: el mismo aviso para todos`);
    const [message] = messages;
    assert.ok(message.length > 20 && message.length < 190, message);
    for (const text of texts) {
      if (text.length >= 5) assert.ok(!message.toLowerCase().includes(text.toLowerCase()), text);
      assert.deepEqual(Object.keys(checkMessage(text)).sort(), ['message', 'ok', 'reason'], 'ni regla ni palabra en la respuesta');
    }
  }
  const { message } = checkMessage('me pegan en casa');
  assert.match(message, /persona mayor que te cuide/);
  assert.match(message, /no se ha enviado/);
  assert.match(message, /No has hecho nada malo/);
});

test('mayúsculas, tildes y signos: el resultado sale limpio y con sus tildes', () => {
  assert.deepEqual(checkMessage('  ¡Feliz   cumpleaños, Íñigo! '), { ok: true, reason: null, message: '', text: 'FELIZ CUMPLEAÑOS ÍÑIGO', words: ['FELIZ', 'CUMPLEAÑOS', 'ÍÑIGO'] });
  assert.equal(checkMessage('te quiero…').text, 'TE QUIERO');
  assert.equal(checkMessage("O'Connor").text, 'OCONNOR');
  assert.equal(checkMessage('an\u0303o nuevo').text, 'AÑO NUEVO', 'la ñ escrita en dos trozos');
  for (const text of ['ERES FEO', 'Eres Féo', '¡¡eres... feo!!', 'eres-feo', 'EreS FeO', 'eres, feo.']) assert.equal(checkMessage(text).reason, 'hurtful', text);
});

test('números, dibujos y otras letras no se admiten', () => {
  for (const text of ['te quiero 3', 'hola 😀', '😀', '600123456', 'te <3', 'p*ta', 'm1erda', 'рuta', 'ｐｕｔａ', 'hola_ana', 'ana@casa', 'te\u200bquiero', '你好']) {
    assert.equal(checkMessage(text).reason, 'characters', text);
  }
});

test('letras de otros idiomas y marcas sueltas: el texto queda limpio', () => {
  assert.equal(checkMessage('hola Søren').text, 'HOLA SOREN');
  assert.equal(checkMessage('h\u0336o\u0336l\u0336a\u0336').text, 'HOLA', 'letras tachadas');
  assert.equal(checkMessage(`hola${'\u0301'.repeat(40)}`).text, 'HOLÁ', 'tildes amontonadas');
  assert.equal(checkMessage('feliç').text, 'FELIÇ');
});

test('los avisos de medida dicen cuánto sobra', () => {
  assert.equal(checkMessage('te voy a dar un abrazo ya').message, 'Caben 6 palabras y hay 7. ¿Quitas una?');
  assert.equal(checkMessage('abcdefghijkl mnñopqrstuvwx').message, 'Caben 24 letras y hay 25. ¿Lo acortas un poco?');
});

test('medidas', () => {
  assert.equal(checkMessage('').reason, 'empty');
  assert.equal(checkMessage('   ').reason, 'empty');
  for (const odd of [null, undefined, 7, {}, ['te quiero']]) assert.equal(checkMessage(odd).reason, 'empty');
  assert.equal(checkMessage('a').reason, 'short');
  assert.ok(checkMessage('sí').ok);
  assert.ok(checkMessage('gracias por ser mi amiga').ok);
  assert.equal(checkMessage('abcdefghijkl mnñopqrstuvw').ok, true, '24 letras');
  assert.equal(checkMessage('abcdefghijkl mnñopqrstuvwx').reason, 'long', '25 letras');
  assert.ok(checkMessage('te voy a dar un abrazo').ok);
  assert.equal(checkMessage('te voy a dar un abrazo ya').reason, 'words');
  assert.ok(checkMessage('enhorabuena').ok);
  assert.equal(checkMessage('supercalifragilistico').reason, 'word_long');
  assert.equal(checkMessage('la '.repeat(5000)).reason, 'long');
  assert.equal(MESSAGE_LIMITS.maxLetters, 24);
  // Primero el contenido: al recortar un insulto largo no hay que ir animando a que quepa.
  assert.equal(checkMessage('eres la persona más fea de toda la clase entera').reason, 'hurtful');
});

test('la petición de ayuda se ve aunque no quepa o lleve dibujos', () => {
  assert.equal(checkMessage('me pegan en casa todos los días y no sé qué hacer').reason, 'help');
  assert.equal(checkMessage('me quiero morir 😢😢').reason, 'help');
  assert.equal(checkMessage('ME PEGAN!!!').reason, 'help');
  // ni aunque venga muy al final (la pantalla no deja escribir tanto, pero la ruta admite 400 letras)
  assert.equal(checkMessage(`${'hola que tal '.repeat(28)}me pegan en casa`).reason, 'help');
  assert.equal(checkMessage('hola que tal '.repeat(28)).reason, 'long');
  assert.ok(checkMessage('me muero de risa').ok);
  assert.ok(checkMessage('gracias por ayudarme').ok);
  assert.ok(checkMessage('Marion').ok, 'un nombre a una letra de una palabrota');
});

test('a quien pide ayuda solo se le dice que lo verá su profe si es verdad', () => {
  assert.equal(checkMessage('me pegan en casa').message, helpMessage(false));
  assert.doesNotMatch(helpMessage(false), /profe/);
  assert.match(helpMessage(true), /no se ha enviado\. Tu profe lo leerá, pero puede tardar\. No esperes: cuéntaselo hoy/);
  for (const teacher of [true, false]) {
    assert.match(helpMessage(teacher, 'alta'), /^Gracias por contarlo\. ¿Hay peligro ahora\? Llama al 112\./, 'lo que no puede esperar, lo primero');
    assert.doesNotMatch(helpMessage(teacher, 'media'), /112|peligro/);
  }
});

test('un teléfono dictado por partes en varios mensajes', () => {
  assert.ok(checkMessage('seis uno dos').ok, 'suelto no se nota');
  assert.equal(checkMessage('cuatro ocho', { previous: ['SEIS UNO DOS'] }).reason, 'personal');
  assert.equal(checkMessage('siete tres', { previous: ['HOLA', 'SEIS UNO DOS'] }).reason, 'personal');
  assert.ok(checkMessage('te quiero', { previous: ['SEIS UNO DOS'] }).ok);
  assert.ok(checkMessage('uno dos tres cuatro').ok, 'contar no es un teléfono');
  assert.ok(checkMessage('feliz dos mil veintiocho').ok, 'ni un año');
});

const series = (...texts) => checkMessage(texts.at(-1), { previous: texts.slice(0, -1) });
test('un insulto o una amenaza por partes en varios mensajes', () => {
  for (const [reason, ...texts] of [['hurtful', 'eres una', 'vaca'], ['hurtful', 'nadie te', 'quiere'], ['threat', 'ojalá te', 'mueras'], ['threat', 'te voy', 'a matar'],
    ['unsafe', 'ven', 'sola'], ['unsafe', 'mándame una', 'foto'], ['rude', 'pu', 'ta'], ['rude', 'gi', 'li', 'po'], ['rude', 'Pinta', 'Una', 'Tarta', 'Azul'],
    ['personal', 'seis uno ya', 'cinco dos ya', 'cuatro ocho ya']]) assert.equal(series(...texts).reason, reason, texts.join(' + '));
  for (const texts of [['te quiero', 'mucho'], ['feliz cumple', 'abuela'], ['tengo nueve años', 'quedamos a las cinco'], ['tres goles y dos pases', 'cinco días para navidad'], ['hola', 'qué tal', 'bien']]) {
    assert.ok(series(...texts).ok, texts.join(' + '));
  }
  // Un mensaje viejo que hoy se pararía no estropea los siguientes.
  assert.ok(series('eres feo', 'te quiero').ok);
});

test('decisiones con prudencia, a sabiendas', () => {
  // Se paran aunque a veces no sean insultos.
  for (const text of ['no eres tonto', 'no eres feo', 'Diego Gordo', 'eres musulmana', 'mora', 'ya verás', 'dormimos juntos', 'no digas nada es sorpresa', 'eres un monstruo', 'es un secreto', 'te espero a la salida']) assert.equal(checkMessage(text).ok, false, text);
  // Pasan aunque a veces lo sean: un animal a secas, y ponerle límites a alguien.
  for (const text of ['bruja', 'vaca', 'aléjate de mí', 'déjame en paz', 'no me toques', 'estoy triste', 'tengo mucho miedo', 'te espero en la puerta', 'ven a mi casa', 'eres muy guapa', 'quieres ser mi novia']) assert.equal(checkMessage(text).ok, true, text);
});

test('grupos de motivos', () => {
  assert.ok(isContentReason('rude') && isContentReason('help'));
  assert.ok(!isContentReason('long') && !isContentReason(null));
  const all = Object.values(MESSAGE_REASONS).flat();
  assert.equal(new Set(all).size, all.length);
});

test('rápido: menos de 5 ms por texto', () => {
  const texts = [...FINE, ...Object.values(BLOCKED).flat()];
  for (const text of texts.slice(0, 300)) checkMessage(text);
  // Tiempo de procesador, no de reloj: así no falla si el equipo está ocupado con otra cosa.
  const start = process.cpuUsage();
  for (const text of texts) checkMessage(text);
  const each = process.cpuUsage(start).user / 1000 / texts.length;
  assert.ok(each < 5, `${each.toFixed(2)} ms de media`);
});
