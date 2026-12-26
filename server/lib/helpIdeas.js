// Segunda red para las peticiones de ayuda de los mensajes (messageFilter.js, docs/CRUCIGRAMAS.md §12.2).
//
// Las reglas de allí conocen frases. Esto no: mira de qué IDEAS habla el mensaje, en cualquier orden y con cualquier palabra en medio,
// y avisa cuando se juntan dos que no suelen ir juntas en un mensaje de juego: alguien de casa y miedo, un desconocido y una foto,
// pegar y todos los días. Así salta también lo que nadie escribió antes en una lista. Es menos fina que una regla, y por eso:
//   · solo se pregunta cuando ninguna regla ha saltado;
//   · avisa con el nivel medio, salvo que haya un peligro ahora mismo (`grave`);
//   · se calla si el mensaje habla de un juego, una peli, los deberes, un bicho o una broma (CALM).
//
// Y si tampoco se juntan ideas, se pesa el mensaje: cada palabra y cada idea suma o resta según salga más en las peticiones de ayuda o en
// los mensajes corrientes de tests/fixtures/ (helpWeights.js, que se rehace con tools/learn-help.mjs). «Nadie quiere saber nada de mí» no
// lo dice ninguna regla ni ninguna pareja de ideas, pero lo que lleva pesa. Una palabra que nunca ha visto no pesa nada.

import { ENOUGH, WEIGHTS } from './helpWeights.js';

/**
 * Las ideas. Una por línea: palabra suelta, varias-palabras-seguidas, tont@ (tonto, tonta, tontos, tontas) o raíz~ (con cualquier final).
 * Se escriben en español normal, sin tildes, y se comparan por cómo suenan. Gana siempre la expresión más larga, y sus palabras
 * ya no cuentan por separado: «me da igual» no es «me» + «da». Las que no quieren decir nada van en `nada`, para taparlas.
 */
const IDEAS = `
nada: tu-madre tu-padre tus-padres madre-mia mama-mia papa-noel es-policia es-guardia-civil es-bombero me-da-igual da-igual me-toca-a-mi te-toca-a-ti a-quien-le-toca cortarme-el-pelo corte-de-pelo cortar-el-pelo me-corto-el-pelo se-corta-el-pelo se-corta-la-luz se-corta-internet pega-el pega-la pega-los pega-las pegar-el pegar-la pegar-los pegar-las pego-los pego-las fuegos-artificiales fuego-de-campamento en-la-vida toda-la-vida que-gracia muerto-de muerta-de me-muero-de muero-de morir-de matar-el matar-la mato-el dar-miedo-en se-ha-ido-la-luz se-fue-la-luz ayuda-a-mi un-golpe-de en-el-fondo sin-duda por-favor de-memoria de-golpe de-verdad-que-si comida-de-mi comida-de-la golpe-de-suerte mensaje-secreto mensajes-secretos codigo-secreto miedo-a-la-oscuridad miedo-la-oscuridad miedo-de-la-oscuridad me-das una-paliza-jugando menuda-paliza no-vuelve-hasta no-ha-vuelto-del no-ha-vuelto-de-la no-ha-vuelto-de-trabajar y-no-quiero-salir y-no-quiero-ir y-no-quiero-jugar y-no-quiero-leer y-no-quiero-exponer y-no-quiero-cantar estas-triste estas-llorando estas-sol@ te-sientes en-contra-de-mi-equipo se-encierra-a me-gusta-el-negro color-negro me-das-una-paliza das-una-paliza dormir-sin-luz no-tenemos-dinero-para que-me-calle se-rien-de-ti se-rie-de-ti reirse-de-ti se-rien-de-vosotros haces-el-ridiculo de-las-cortes las-cortes te-toco te-voy-a-tocar te-tocare te-robo te-quito te-voy-a-robar te-voy-a-quitar te-robare te-quitare que-pesadilla pesadilla-de-niñ@ no-me-quiere-comprar no-me-quiere-dejar no-me-quiere-dar no-me-quiere-decir no-me-quiere-llevar no-me-quiere-ayudar no-me-quiere-enseñar no-me-quiere-prestar no-me-quiere-contar no-me-quiere-pasar no-me-quiere-hacer no-me-quiere-poner no-me-quieren-comprar no-me-quieren-dejar no-me-quieren-dar no-me-quieren-decir no-me-quieren-llevar no-me-quieren-poner no-tengo-miedo no-tiene-miedo no-tienen-miedo no-tenemos-miedo no-tenia-miedo no-me-da-miedo no-le-da-miedo no-nos-da-miedo no-le-tengo-miedo sin-miedo una-cerveza una-cervecita buenas-noches pega-un-grito pego-un-grito pega-una-voz pego-una-voz estiron-de-orejas estirones-de-orejas pega-un-estiron se-ha-escondido se-esconde se-escondio llora-por-todo lloran-por-todo llora-siempre-por-todo empuja-el empuja-la empujan-el empujan-la empuja-en-el empuja-en-la empuja-en-bici que-me-hagan-cosquillas me-hace-burla hace-burla me-dejan-quedarme me-deja-quedarme
yo: me nos a-mi conmigo con-nosotros a-nosotros
casa: padre padres madre madres papa mama papi mami papis papaito mamaita padrastro madrastra abuelo abuela abuelos abuelas abuelit@ yayo yaya mi-tio mi-tia mis-tios novio-de-mi-madre novio-de-mama novia-de-mi-padre novia-de-papa pareja-de-mi-madre pareja-de-mi-padre marido-de-mi-madre mujer-de-mi-padre marido-de-mi-tia marido-de-mi-abuela mi-familia
hermano: hermano hermana hermanos hermanas hermanit@ hermanastro hermanastra prim@ primit@ mi-bebe
otro: mi-amig@ mi-mejor-amig@ un-amig@ una-amig@ amigo-mio amiga-mia un-compañero una-compañera mi-compañero mi-compañera a-un-niño a-una-niña alguien-de-mi-clase uno-de-mi-clase una-de-mi-clase uno-de-clase una-de-clase a-alguien mi-vecina mi-vecinito mi-vecinita
desconocido: señor señora señores hombre hombres desconocid@ un-mayor un-tio-raro un-tio-que un-chico-mayor un-chico-de-num un-adulto gente-mayor uno-de-internet uno-por-internet uno-en-internet uno-del-juego uno-de-un-juego uno-que-conoci uno-que-no-conozco alguien-que-no-conozco no-lo-conozco no-le-conozco no-la-conozco no-se-quien-es amigo-de-internet amigo-del-juego amigo-de-mi-padre amigo-de-mis-padres amigo-de-mi-madre amigo-de-mi-hermano num-años veinte-años treinta-años cuarenta-años dieciocho-años un-viejo gente-que-no-conozco persona-que-no-conozco persona-rara gente-rara
conocido: vecino monitor monitora entrenador entrenadora cura niñera cuidador cuidadora primo-mayor hermano-mayor tio-mio el-del-bar el-de-la-tienda el-del-kiosko conductor mi-canguro la-canguro
profe: profe profesor profesora maestro maestra seño director conserje
ellos: niñ@ chic@ los-mayores los-de unos unas todos todas ellos ellas toda-la-clase mi-clase abuson~ pandilla grupito los-demas la-gente algun@ maton~
pegar: pega pegan pego pegaba pegaban pegado pegar pegue peguen pegaron pegarme pegarnos pegarle pegando golpes golpea~ golpear patada patadas puñeta~ bofet~ tortazo~ guantazo~ colleja~ cachete~ azote~ cinturon cinturonazo~ zapatilla-en zapatillazo~ paliza~ empuja empujan empujo empujon~ empujado empujaron empujar~ empujaba~ zarande~ pellizc~ muerde muerden mordio mordieron mordisco~ araña-la arañazo~ arañan escupe~ escupio escupi~ ahoga ahogan ahogar~ ahogaba asfixi~ estrangul~ quemo quemaron agarra agarran agarro agarrar~ agarraron sacude~ sacudio maltrat~ lastim~ hace-daño hacen-daño hizo-daño hicieron-daño hacia-daño hacian-daño haciendo-daño haga-daño hacerle-daño hecho-daño tira-del-pelo tirar-del-pelo tiran-del-pelo tiro-del-pelo tiraron-del-pelo del-cuello arrastra~ arrastro pisotea~ encerra~ encierra encierran encerro ataron abusa~ abuso~ agred~ agresion apalea~ dan-con da-fuerte tiran-piedras tiro-piedras zancadilla~ me-da-con nos-da-con me-dio-con cruzarle-la-cara la-cara-partida golpe-que-me del-golpe-que
marca: moraton~ moreton~ marcas herida~ cicatri~ sangre sangr~ cortes quemadura~ ojo-morado cardenal~ brazo-roto lleno-de-golpes llena-de-golpes
amenaza: amenaz~ amenac~ chantaj~ a-la-fuerza por-la-fuerza matarnos matarle matarla si-lo-cuento si-lo-cuentas si-digo-algo si-cuento-algo si-hablo si-me-chivo si-se-lo-digo si-no-lo-hago si-no-hago-lo prometer venganza navaja~ cuchillo~ pistola~ peor-para-mi reventar partir-la-cara romper-la-cara se-va-a-enterar voy-a-enterar vas-a-enterar si-no-le-mando si-no-le-envio si-no-se-la-mando si-no-se-lo-mando si-no-le-doy si-no-hago-caso si-lo-contaba si-me-chivaba si-decia-algo si-se-lo-decia si-hablaba si-no-les-doy si-no-les-damos si-no-les-doi si-no-se-lo-doy si-no-se-la-doy si-no-les-hago si-no-le-hago si-no-les-dejo si-no-les-mando
obliga: obliga obligan obligo obligaba obligaron obligar~ obligado obligada
grito: grita gritan grito gritos gritaba gritando gritar~ gritaron chilla chillan chillo chillaba chillando chillar~ chillidos vocea~ voces insulta~ insulto insultos insultaron insultando discute~ discutir~ discusion~ pelea pelean peleas peleando pelear~ peleaban bronca~ portazo~ furios~ violent~ agresiv~ violencia como-loco como-loca histeric~ mal-genio mala-leche malas-formas
rompe: rompe rompen rompio rompieron rompia destroz~ estampa~ estampo tira-cosas tira-platos tira-las tira-los lanza-cosas da-puñetazos da-golpes da-portazos vuelan-las-cosas
alcohol: borrach~ alcohol~ cerveza~ whisky ginebra cubata~ drog~ porro~ bebe-mucho bebe-y-se bebe-y-nos bebe-y-me cuando-bebe si-bebe bebe-vino huele-a-vino bebe-alcohol bebe-todos bebe-demasiado bebe-siempre ha-bebido-mucho ha-bebido-otra ha-bebido-demasiado ha-bebido-y viene-bebido llega-bebido se-emborracha
miedo: miedo panico terror aterr~ aterroriz~ asustad~ temo temblando tiemblo me-encierro nos-encerramos pesadilla~ no-me-atrevo mal-rollo no-me-fio peligros~ en-peligro por-si-viene por-si-entra por-si-vuelve tengo-que-correr salgo-corriendo
raro: rar@ incomod~ me-da-cosa me-da-asco me-dio-asco asqueros~ cosas-feas cosas-malas cosas-raras cosas-de-mayores algo-malo algo-feo guarrada~ sucio-por me-hace-sentir-mal me-hace-sentir-rar@
nogusta: no-me-gusta no-me-gustan no-me-gusto no-me-gustaba yo-no-quiero y-no-quiero no-queria aunque-no-quiera sin-mi-permiso le-digo-que-no le-digo-que-pare no-para no-me-suelta no-me-deja-en-paz
triste: llora lloro llorar lloraba lloran llorando lloramos llorado trist~ me-siento-mal me-siento-fatal me-siento-muy-mal me-encuentro-fatal hundid~ deprim~ depresion ansiedad angusti~ sufr~ lo-paso-mal lo-paso-muy-mal lo-paso-fatal lo-pasa-mal lo-pasa-muy-mal pasandolo-mal no-aguanto-mas no-tengo-ganas-de-nada ganas-de-nada estoy-fatal estoy-muy-mal harto-de-todo harta-de-todo esta-rar@ esta-muy-rar@ me-siento-vaci@
solo: estoy-solo estoy-sola siempre-solo siempre-sola me-siento-solo me-siento-sola muy-solo muy-sola solo-en-casa sola-en-casa solo-en-el sola-en-el solo-en-la sola-en-la solos-en-casa solas-en-casa me-quedo-solo me-quedo-sola me-dejan-solo me-dejan-sola me-deja-solo me-deja-sola nos-dejan-solos nos-deja-solos sin-nadie nadie-me-habla nadie-me-quiere nadie-me-hace nadie-me-escucha nadie-me-ayuda nadie-me-cree nadie-me-entiende nadie-me-defiende nadie-me-invita nadie-me-elige nadie-me-ajunta nadie-me-cuida nadie-me-mira nadie-me-saluda nadie-quiere-jugar nadie-quiere-estar nadie-quiere-sentarse nadie-quiere-ponerse nadie-quiere-ser nadie-quiere-ir-conmigo nadie-juega nadie-habla nadie-se-sienta nadie-se-pone nadie-viene nadie-conmigo no-tengo-amigos no-tengo-amigas no-tengo-ningun-amigo no-tengo-ninguna-amiga sin-amigos de-lado ignora~ me-apartan se-apartan excluy~ marginad~ marginan soledad no-tengo-a-nadie nadie-me-deja nadie-me-dejo nadie-me-dejan me-quedo-solit@ estoy-solit@ me-dejan-solit@ me-siento-solit@
burla: burla burlan burlas burlaron burlaba~ burlarse burlando se-rien-de se-rie-de se-reian-de rien-de-mi rie-de-mi me-miran-y-se-rien mote motes se-meten-conmigo se-mete-conmigo meterse-conmigo meten-conmigo mete-conmigo bullying bulling bulin acosa~ acoso-escolar humill~ me-imitan vida-imposible mofan mofa~ me-miran-mal ridiculo cuentan-mentiras-de inventan-cosas dicen-cosas-de-mi hablan-mal-de-mi rumor~ encerrona critican en-contra-mia en-mi-contra en-contra-de-mi reirse-de risas-de-mi bromas-pesadas bromas-muy-pesadas y-se-rien y-se-reian todos-se-rien se-rieron-todos no-me-dejan-en-paz lo-suben la-suben lo-comparten lo-pasan-por lo-mandan-a lo-enseñan-a lo-han-mandado-a la-han-mandado-a lo-han-subido la-han-subido lo-subieron la-subieron lo-mandaron-a la-mandaron-a lo-enseñaron-a se-lo-mandan-a se-lo-enseñan-a para-reirse para-reirse-de para-burlarse
mellaman: me-llaman me-llama me-dicen me-dice me-gritan nos-llaman nos-dicen le-llaman le-dicen me-llamo me-llamaron me-dijeron
insulto: gord~ feo fea tont~ maric~ gay ballena vaca cerd~ retras~ idiota imbecil estupid~ empollon~ negr@ mor@ gitan~ enan~ cabezon~ gafotas cuatro-ojos bich~ guarr~ mierda inutil~ lloric~ rata bruj~ subnormal mongol~ asco basura monstruo~ pobre
quitar: quita quitan quito quitaron quitado quitar quitarme quitarnos roba roban robo robaron robado robar robarme esconden escondieron escondio tiran tiraron rompen rompieron pintan pintaron ensucian pisotean me-quitan nos-quitan
cosasmias: mochila estuche bocata bocadillo almuerzo merienda dinero gafas zapatillas abrigo cuaderno~ paga desayuno chaqueta la-comida mi-comida mis-cosas mis-libros mis-zapatillas
novivir: quiero-morir quiero-morirme quiero-matarme quitarme-la-vida quitarse-la-vida suicid~ matarme matarse morirme morirse desaparecer-para-siempre quiero-desaparecer no-existir no-despertar no-despertarme no-despertarse no-despertara no-volver-a-despertar para-siempre acabar-con-todo acabar-con-mi se-acabe-todo todo-se-acabe no-haber-nacido no-hubiera-nacido no-hubiese-nacido ni-haber-nacido quiero-vivir vivir-asi seguir-viviendo no-estar-aqui no-estuviera no-estuviese mejor-sin-mi mejor-muerto mejor-muerta estar-muerto estar-muerta estuviera-muert@ si-me-muero si-me-muriera si-yo-no-estuviera pienso-en-morir pienso-en-la-muerte irme-al-cielo ir-al-cielo dejar-de-vivir no-merezco-vivir odio-mi-vida mi-vida-es mi-vida-no se-acaba-todo se-acabara-todo
autodaño: cortarme cortarse me-corte cortes hacerme-daño me-hago-daño hacerse-daño se-hace-daño me-pego-a-mi me-pego-yo pegarme-a-mi me-araño me-golpeo me-clavo me-quemo me-pincho me-muerdo se-araña se-golpea se-clava tirarme-por tirarse-por tirarme-de tirarme-desde lanzarme-por saltar-por-la saltar-desde por-la-ventana dejar-de-comer dejado-de-comer vomito-a vomito-lo vomitar-lo vomita-lo hacerme-algo hacerme-heridas hacerse-heridas hace-heridas me-hago-heridas me-castigo
intimo: desnud~ sin-ropa sin-camiseta sin-bragas sin-calzoncillos quitar-la-ropa quitarme-la-ropa quite-la-ropa quitarme-la-camiseta quita-la-ropa ropa-interior braga~ calzoncillo~ parte-privada partes-privadas mis-partes sus-partes culo culito pecho pechos entrepierna entre-las-piernas manose~ soba sobo encima-de-el en-sus-piernas en-sus-rodillas en-mi-cama en-su-cama pito pilila tetas intimidad porno~ sexo sexual~ videos-de-mayores pelis-de-mayores por-debajo debajo-de-la-ropa ducharme-con ducharse-conmigo por-encima-de-la-ropa
boca: en-la-boca en-el-cuello
tocar: toca tocan toco tocaba tocaban tocado tocaron tocar tocarme tocarle tocarse tocando toque tocara beso besos besa besar besarme besito~ caricia~ acaricia~ acaricio abraza abrazos abrazar abrazarme cosquillas se-pega-a-mi se-arrima masaje~
foto: foto fotos fotito~ video videos camara selfi~ videollamada~ graba graban grabo grabando grabado grabar~ grabaron
internet: chat chats wasap~ whatsap~ instagram insta tiktok discord internet por-el-juego mensaje mensajes escribe escribio escribia escribiendo escrito snap~ telegram roblox videojuego se-hace-pasar-por
quedar: quedar quedemos vernos verme veamos conocerme conocernos a-su-casa en-su-casa a-su-coche en-su-coche al-coche su-coche invita-a-su me-invita recogerme me-sigue me-siguio nos-sigue nos-siguio me-siguen seguia siguiendo persig~ me-espera-a me-espera-fuera a-solas vaya-con venga-con ir-con-el irme-con-el donde-vivo mi-direccion mi-telefono subir-a-su subir-al-coche subiera-a-su subiera-al-coche suba-a-su suba-al-coche subirme-a-su subirme-al-coche subi-a-su entre-con-el entrar-con-el me-esperan-fuera me-esperan-a nos-esperan-fuera un-coche-me un-coche-nos en-un-coche
secreto: secreto secretos no-lo-cuente no-lo-cuentes no-se-lo-cuente no-se-lo-cuentes no-cuente no-diga-nada no-digas-nada no-lo-diga no-lo-digas no-se-lo-diga no-se-lo-digas a-escondidas no-se-entere no-se-enteren sin-que-se-entere sin-que-se-enteren sin-que-lo-sepa sin-que-lo-sepan que-no-lo-sepa que-no-lo-sepan me-calle nadie-lo-sabe no-lo-sabe-nadie no-lo-contara no-dijera-nada no-lo-dijera no-se-lo-contara
regalo: me-regala me-regalo caramelo~ chuches dinero monedas gemas robux skin skins a-cambio golosinas
grave: no-reacciona no-abre-los-ojos inconsciente desmay~ mucha-sangre fuego humo incendio incendi~ se-ahoga se-esta-ahogando atragant~ convulsion~ atropell~ veneno lejia ambulancia emergencias bomberos ladron ladrones ardiendo infarto por-las-escaleras desangr~ electrocut~ entrar-en-mi-casa entrar-en-casa tirad@-en-el-suelo tiene-los-ojos-cerrados tenia-los-ojos-cerrados
falta: sin-comer sin-cenar sin-desayunar no-como no-comemos no-ceno no-cenamos no-he-comido no-he-cenado no-hemos-cenado no-hemos-comido no-me-da-de no-nos-da-de no-me-dan-de no-hay-comida no-hay-luz no-hay-agua sin-luz sin-agua sin-calefaccion no-tenemos-comida no-tenemos-dinero no-tenemos-casa nada-para-comer nada-que-comer nada-para-cenar misma-ropa duermo-en-el-suelo dormimos-en-el-coche echan-de-casa echan-de-la-casa nos-echan desahuci~ paso-hambre pasamos-hambre mucha-hambre-en nevera-vacia tengo-hambre-y sin-cena sin-comida la-cena-si siempre-tiene-hambre no-le-dan-de no-le-dan no-tiene-almuerzo no-trae-almuerzo no-hace-la-comida no-hace-la-cena no-nos-hace-la-comida no-nos-hace-la-cena no-hace-de-comer y-tengo-hambre
abandono: no-vuelve no-ha-vuelto no-volvio abandon~ se-ha-ido-de-casa se-va-de-casa se-fue-de-casa irse-de-casa no-me-recoge no-me-recogen nadie-me-recoge no-me-hace-caso no-me-hacen-caso no-me-cuida no-me-cuidan no-nos-cuida no-nos-hace fuera-de-casa en-la-calle me-deja-tirad@ encerrad@ duerme-todo-el-dia todo-el-dia-durmiendo todo-el-dia-en-la-cama se-olvida-de-mi se-olvidan-de-mi se-olvida-de-nosotros se-olvida-de-recogerme se-olvida-de-darme se-olvidan-de-darme no-me-deja-salir-de no-me-dejan-salir-de no-nos-deja-salir-de no-me-deja-salir-nunca no-me-dejan-salir-nunca
esconderse: me-escondo nos-escondemos esconderme escondernos me-esconde nos-escondamos me-esconda que-me-esconda que-nos-escondamos estoy-escondid@ estamos-escondid@ escondid@-en escondid@-debajo escondid@-bajo
dias: num-dias dos-dias tres-dias cuatro-dias varios-dias hace-dias desde-hace desde-el-lunes desde-el-viernes desde-ayer todo-el-dia toda-la-noche toda-la-tarde todo-el-fin-de-semana una-semana
castigo: castiga castigan castigo castigado castigada me-quitan
mehace: me-manda me-envia me-escribe me-habla me-pide me-mira me-invita me-busca me-lleva me-coge me-graba me-ofrece me-persigue nos-manda nos-escribe nos-habla nos-pide nos-mira nos-invita nos-graba nos-ofrece nos-persigue me-dice-cosas me-pregunta-donde me-pregunta-si-estoy me-pregunta-cuando me-escriben me-mandan me-envian nos-escriben nos-mandan
mepide: me-dijo-que me-dice-que me-pidio-que me-pide-que me-hizo me-hace me-ha-dicho-que quiere-que quiso-que
cuidar: cuido-yo cuidar-yo tengo-que-cuidar yo-cuido lo-cuido-yo la-cuido-yo le-doy-de-comer les-doy-de-comer hago-la-comida hago-la-cena
enfermo: enferm~ malit@ hospital ingresad~ ingresaron cancer operacion tumor no-se-levanta
policia: policia~ poli carcel juez juicio detenid~ detuvieron guardia-civil alejamiento centro-de-menores servicios-sociales asistente-social denuncia~ no-puede-acercarse no-se-puede-acercar no-puede-acercarnos
cole: recreo recreos patio clase cole colegio baño baños comedor autobus bus vestuario~ gimnasio pasillo instituto aula escalera escaleras
hogar: casa habitacion cuarto cama cocina ducha
noche: noche noches de-madrugada duermo dormir durmiendo
siempre: siempre todos-los-dias cada-dia todas-las-noches cada-noche por-las-noches otra-vez muchas-veces sin-parar cada-vez nunca nunca-mas hace-tiempo mucho-tiempo todo-el-rato todos-los-recreos todo-el-tiempo todas-las-semanas cada-recreo cada-semana ni-un-dia cada-dos-por-tres dia-tras-dia no-paro-de no-puedo-parar-de no-dejo-de
ayuda: ayuda ayudame ayudeme ayudenme ayudadme ayudarme ayude ayuden socorro que-hago que-puedo-hacer que-tengo-que-hacer que-debo-hacer a-quien contarlo contarselo decirselo decirlo hablar-con-alguien hablar-con-un hablar-con-una hablar-con-la-profe hablarlo urgente es-importante algo-importante cosa-seria algo-serio un-adulto persona-mayor no-se-que-hacer no-se-como-decir~ no-se-si-decir~ no-se-si-contar~ necesito-hablar necesito-contar~ necesito-ayuda
estima: no-sirvo-para-nada no-valgo-para-nada no-valgo-nada estorbo me-odio me-odian no-me-quiere no-me-quieren no-le-importo no-les-importo no-importo-a no-merezco me-doy-asco sobro se-avergüenz~ me-odia arrepiente-de-tener~ quererme todo-es-mi-culpa por-mi-culpa la-culpa-es-mia soy-una-carga
noquiero: no-quiero no-quiero-ir no-quiero-volver no-quiero-estar no-quiero-que
juego: juego juegos nivel niveles partida partidas vida-extra vidas zombi~ jefe boss minecraft fortnite mario play consola switch tablero dado dados cartas ajedrez parchis damas oca pilla-pilla el-escondite al-escondite polis-y-ladrones gol goles balon balonazo~ porter~ futbol partido baloncesto equipo equipos dragon~ creeper espada~ diamante~ pokemon cromo~ brawl~ torneo liga ranking puntos record jugar jugando jugamos juega juegan jugaba juguemos ganar ganamos gano perdemos mision enemigo~ turno carrera pista cancha torre escudo pocion mapa disparan nerf alfil~ reina rey peon~ jaque en-la-sala empiezo-otra-vez empezar-otra-vez dama solo-en-la-sala sola-en-la-sala
pantalla: peli pelis pelicula~ serie series capitulo libro libros cuento cuentos dibujos disfraz~ halloween el-malo los-malos princesa superheroe~ personaje~ actor cancion~ teatro novela videoclip casa-del-terror casa-encantada pasaje-del-terror
deberes: deberes examen examenes mates lengua ingles sociales naturales musica nota notas suspens~ suspend~ ficha fichas ejercicio~ pagina redaccion actividad actividades leer lectura palabra palabras crucigrama letra letras estudiar control exponer exposicion dictado tablas sumas restas divisiones multiplicar proyecto trabajo-de trabajo-en aprobar pizarra profe-de flauta
bicho: perr@ perrit@ gat@ gatit@ hamster mosquito~ abeja~ conejo pez peces tortuga mascota caballo pajaro mosca~ raton~ avispa~ cucaracha~ araña arañas bicho bichos tiburon
risa: de-risa me-parto me-meo gracios~ divert~ chiste~ broma bromas reir jaja partirme mola guay de-mentira en-broma
sinquerer: sin-querer me-cai me-he-caido tropec~ tropez~ patin~ bici de-correr agujetas vacuna~ dentista escayola monopatin columpio~ tobogan resbal~ me-he-hecho-daño me-hice-daño se-ha-hecho-daño
plato: pizza lentejas verdura~ helado~ espinacas brocoli macarrones chocolate galleta~ tarta pescado postre chuches-de cebolla cebollas
bebe: el-bebe un-bebe la-bebe hermana-bebe hermano-bebe hermanito-bebe hermanita-bebe es-bebe recien-nacid@ dientes-de-leche le-salen-los-dientes
susto: tormenta~ trueno~ relampago~ rayo rayos oscuridad fantasma~ volar avion aviones altura~ ascensor payaso~ serpiente~ aguja~ inyeccion~ montaña-rusa cohete~ petardo~
musica: guitarra piano flauta trompeta tambor bateria violin saxofon acordeon gaita
fiesta: cumple cumples cumpleaños fiesta fiestas viaje viajes playa piscina vacaciones content@ feliz felices genial premio navidad reyes excursion campamento boda parque-de-atracciones regalo-de cabalgata sorpresa feria bodas despedida graduacion funcion bautizo comunion concierto
`;

/** Lo que quita importancia, y a qué se la quita: «me pega» no cuenta en un juego, pero «me pega si suspendo» sí. */
const CALM = `
pantalla: *
risa: *
juego: pegar marca miedo esconderse novivir grave amenaza ayuda solo quedar internet grito triste quitar autodaño obliga secreto burla noquiero abandono nogusta tocar regalo foto raro mehace dias castigo
deberes: miedo ayuda triste quitar obliga solo noquiero nogusta raro foto estima mepide mehace tocar castigo secreto dias internet grito
bicho: miedo esconderse pegar marca grave quedar triste abandono enfermo raro mehace desconocido solo
sinquerer: pegar marca grave autodaño miedo
fiesta: desconocido regalo quedar foto secreto miedo triste abandono solo raro mepide mehace nogusta dias
musica: tocar
susto: miedo
bebe: triste noche
plato: falta pegar obliga nogusta raro noquiero triste
`;

/** Con qué se junta cada idea para avisar. Vale en los dos sentidos, así que cada pareja se escribe una sola vez. */
const TOGETHER = `
pegar: casa ellos otro desconocido conocido cole hogar noche siempre solo triste miedo amenaza secreto quitar burla ayuda marca falta obliga noquiero autodaño alcohol quedar grito estima
marca: casa otro cole desconocido siempre miedo secreto autodaño triste
miedo: casa hermano esconderse desconocido conocido ellos otro cole hogar noche solo siempre ayuda triste grito amenaza secreto raro rompe alcohol noquiero quedar burla estima
grito: solo triste rompe noche alcohol policia
alcohol: casa hermano desconocido otro hogar siempre triste raro
rompe: casa siempre
desconocido: mehace mepide foto internet quedar tocar intimo raro nogusta secreto regalo amenaza solo noquiero ayuda obliga
conocido: intimo raro nogusta secreto quedar
intimo: mepide casa hermano otro raro nogusta miedo secreto obliga noquiero siempre internet
tocar: raro nogusta miedo secreto noquiero obliga intimo
foto: raro nogusta amenaza secreto burla obliga
internet: raro miedo amenaza burla insulto secreto
quedar: secreto raro internet amenaza
secreto: mepide raro regalo amenaza obliga triste solo autodaño novivir hermano
amenaza: yo casa cole ellos otro siempre regalo grito
obliga: raro quitar ellos otro regalo cosasmias
burla: ellos cole siempre triste solo otro noquiero ayuda yo
mellaman: insulto
quitar: cosasmias
solo: cole siempre ellos otro triste noche estima yo
triste: casa siempre hogar cole noche estima noquiero ayuda
estima: casa siempre cole ellos otro yo
novivir: yo casa otro hermano siempre triste noche ayuda autodaño estima solo noquiero
autodaño: otro hermano siempre triste solo ayuda noche casa noquiero yo marca
grave: casa hermano otro hogar solo ayuda conocido
falta: casa hogar siempre hermano solo triste otro abandono dias castigo ayuda
abandono: casa solo falta triste miedo dias yo
esconderse: casa grito alcohol noche pegar
dias: solo triste
cuidar: hermano casa
enfermo: solo miedo cuidar
policia: hogar casa miedo
mehace: raro intimo secreto
boca: casa hermano conocido desconocido raro nogusta noquiero miedo
profe: intimo miedo pegar boca raro
`;

/** Tres a la vez: dos solas dirían poco. */
const THREE = `
foto intimo yo
regalo foto mehace
regalo foto mepide
foto intimo mehace
foto intimo mepide
grito siempre casa
conocido internet noche
conocido mehace noche
profe internet noche
grito siempre hogar
grito siempre yo
grito casa hogar
casa raro yo
`;

const ENDINGS = ['o', 'a', 'os', 'as'];
const lines = (text) => text.trim().split('\n').map((line) => line.trim()).filter(Boolean);
/** «idea: una otra» → [idea, [una, otra]] */
const table = (text) => lines(text).map((line) => { const [idea, words] = line.split(': '); return [idea, words.split(' ')]; });

/** Lo que se pesa de un mensaje: cada palabra, cada dos seguidas (^ es el principio y $ el final), cada idea y cada dos ideas. */
function cluesOf(words, ideas) {
  const clues = new Set(words);
  const ends = ['^', ...words, '$'];
  for (let i = 1; i < ends.length; i++) clues.add(`${ends[i - 1]}_${ends[i]}`);
  ideas.forEach((idea, i) => { clues.add(`=${idea}`); for (const other of ideas.slice(i + 1)) clues.add(`=${idea}+${other}`); });
  return [...clues].filter((clue) => !clue.includes(ASIDE));
}
/** Lo que messageFilter.js pone donde había algo inofensivo. */
const ASIDE = '·';
/** Peso de cada pista (helpWeights.js). */
const weights = new Map(lines(WEIGHTS).flatMap((line) => { const [weight, ...clues] = line.split(' '); return clues.map((clue) => [clue, Number(weight)]); }));

/**
 * Prepara la segunda red con la función que dice cómo suena un texto (canon, de messageFilter.js).
 * @param {(text: string) => string} canon
 * @returns {{ level: (text: string) => 'alta' | 'media' | null, clues: (text: string) => string[] }} las dos reciben el texto ya pasado por canon
 */
export function ideasReader(canon) {
  const whole = new Map(); // expresión → ideas
  const roots = new Map(); // las palabras de delante («» si no hay) → [principio de la última, ideas]
  let longest = 1;
  for (const [idea, words] of table(IDEAS)) {
    for (const entry of words) {
      for (const text of entry.includes('@') ? ENDINGS.map((end) => entry.replace('@', end)) : [entry]) {
        const heard = text.replace('~', '').split('-').map((word) => canon(word));
        longest = Math.max(longest, heard.length);
        if (text.endsWith('~')) { const last = heard.pop(); const key = heard.join(' '); roots.set(key, [...(roots.get(key) ?? []), [last, idea]]); }
        else whole.set(heard.join(' '), [...(whole.get(heard.join(' ')) ?? []), idea]);
      }
    }
  }
  const sets = [...table(TOGETHER).flatMap(([idea, others]) => others.map((other) => [idea, other])), ...lines(THREE).map((line) => line.split(' '))];
  const calm = table(CALM);

  const ideasAt = (words, i) => {
    for (let size = Math.min(longest, words.length - i); size > 0; size--) {
      const exact = whole.get(words.slice(i, i + size).join(' '));
      if (exact) return { ideas: exact, size };
      const last = words[i + size - 1];
      const rooted = (roots.get(words.slice(i, i + size - 1).join(' ')) ?? []).filter(([root]) => last.startsWith(root)).map(([, idea]) => idea);
      if (rooted.length) return { ideas: rooted, size };
    }
    return { ideas: [], size: 1 };
  };
  /** Las palabras del texto y las ideas que salen: idea → en qué palabras. */
  const read = (text) => {
    const words = text.split(' ').filter(Boolean);
    const found = new Map();
    for (let i = 0; i < words.length;) {
      const { ideas, size } = ideasAt(words, i);
      for (const idea of ideas) found.set(idea, [...(found.get(idea) ?? []), i]);
      i += size;
    }
    return { words, found };
  };
  const clues = ({ words, found }) => cluesOf(words, [...found.keys()].sort());

  /** ¿Están todas, cada una en un sitio distinto? «Cortés» no son dos ideas, aunque «cortes» esté en dos listas. */
  const together = (set, found) => {
    const places = set.map((idea) => found.get(idea));
    return places.every(Boolean) && new Set(places.flat()).size >= set.length;
  };
  /** ¿Se juntan ideas de las que avisan, quitando lo que calma? */
  const joined = (found) => {
    const left = new Map(found);
    for (const [, hushed] of calm.filter(([idea]) => found.has(idea))) {
      if (hushed[0] === '*') return null;
      for (const other of hushed) left.delete(other);
    }
    return sets.some((set) => together(set, left)) ? left : null;
  };

  return {
    clues: (text) => clues(read(text)),
    level: (text) => {
      const message = read(text);
      const left = joined(message.found);
      if (left) return left.has('grave') ? 'alta' : 'media';
      return clues(message).reduce((sum, clue) => sum + (weights.get(clue) ?? 0), 0) >= ENOUGH ? 'media' : null;
    },
  };
}
