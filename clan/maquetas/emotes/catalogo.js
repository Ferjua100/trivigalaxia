// Catálogo de la primera tanda. Es la propuesta de shared/emotes.js: de aquí salen la tabla de plan/EMOTES.md y las fichas de la página de muestra.
// [id, nombre, qué hace, rareza, cómo se consigue, emoji de siempre (0-7), tono, extra]
//   cómo: ['entrada'] · ['logro', id, nivel] · ['cuenta', contador, n] · ['deberes', n] · ['repaso', n] · ['globo'] · ['ayudar'] · ['clan'] · ['nivel', n] · ['tienda', monedas] · ['cofre']
//   tono: animo (siempre) · todos (siempre menos en calma) · mio (habla de mí; ni en calma ni al ganar) · fiesta (celebra; uno al final) · pausa (solo si nadie espera a nadie)
const F = [
  // ── De entrada (9): uno por cada emoji de antes, y «Con calma»
  ['choca', '¡Choca esos cinco!', 'Lumi levanta la mano y espera. Si alguien toca, chocan de un salto', 'comun', ['entrada'], 0, 'todos', { muestra: 1, combo: 'chocados' }],
  ['hola', '¡Hola, hola!', 'Cometa saca la cabeza por un agujero de la pantalla y saluda con las dos patas', 'comun', ['entrada'], 1, 'todos'],
  ['ostras', '¡Ostras!', 'A Tuerca se le salen los ojos con muelles y vuelven a su sitio, «boing»', 'comun', ['entrada'], 2, 'todos'],
  ['uf', '¡Uf, por los pelos!', 'Suspiro se seca la frente y se desinfla como un globo', 'comun', ['entrada'], 3, 'mio'],
  ['pienso', 'Déjame pensar…', 'A Olmo le salen engranajes de la cabeza y mastica una pluma', 'comun', ['entrada'], 4, 'mio'],
  ['aplauso', '¡Plas, plas!', 'Olmo aplaude con las alas y se le caen hojas de la emoción', 'comun', ['entrada'], 5, 'todos', { muestra: 1 }],
  ['animo', '¡Tú puedes!', 'Lumi anima con dos pompones y rayos de luz detrás', 'comun', ['entrada'], 6, 'animo', { muestra: 1 }],
  ['encanta', '¡Me encanta!', 'Brasa sopla un corazón de fuego que se hace enorme y estalla en corazoncitos', 'comun', ['entrada'], 7, 'animo'],
  ['calma', 'Con calma', 'Lumi respira hondo dentro de una burbuja: se hincha, se deshincha y sonríe', 'comun', ['entrada'], 0, 'animo', { fijo: 1 }],
  // ── Trivial (5)
  ['risa', '¡Me parto!', 'Lumi rueda por el suelo de la risa, de un lado a otro, con lagrimones', 'raro', ['logro', 'partidas-10', 1], 1, 'mio', { muestra: 1 }],
  ['bombilla', '¡Ya lo tengo!', 'Tuerca tira de una cuerda y se enciende una bombilla más grande que él', 'raro', ['logro', 'aciertos-100', 1], 4, 'mio'],
  ['esponja', 'Cabeza de esponja', 'Una esponja con gafas absorbe letras y números y se pone gorda y feliz', 'epico', ['logro', 'respuestas-250', 1], 4, 'mio'],
  ['piedra', 'Me quedo de piedra', 'Cometa se convierte en estatua, se le posa un pájaro en la cabeza y revienta la piedra', 'legendario', ['logro', 'aciertos-500', 1], 2, 'mio', { muestra: 1 }],
  ['equilibrio', '¡Redondo!', 'Brasa hace equilibrios sobre una pelota con tres estrellas girando en la cola', 'epico', ['logro', 'perfecta-1', 1], 5, 'fiesta'],
  // ── Los modos del Trivial (4)
  ['escalera', 'Paso a paso', 'Cometa sube a saltos una escalera que se enciende a su paso, y el último salto es doble y con voltereta', 'raro', ['logro', 'escalera-peldanos', 1], 6, 'mio', { muestra: 1 }],
  ['ultimo', 'Me queda un corazón', 'Un corazoncito con tirita hace flexiones y le tiemblan los brazos', 'raro', ['logro', 'supervivencia-10', 1], 3, 'mio'],
  ['prisas', '¡Qué carreras!', 'Un despertador con zapatillas llega corriendo, frena derrapando y se sienta a beber agua', 'raro', ['logro', 'contrarreloj-10', 1], 3, 'pausa'],
  ['llanto', 'Lloro a mares', 'A Suspiro le salen dos chorros de lágrimas, se hace un charco y pasa un barquito', 'epico', ['logro', 'repaso-limpio-10', 1], 3, 'mio', { muestra: 1 }],
  // ── Campaña (3)
  ['despegue', '¡Despegamos!', 'La nave tiembla, despega entre nubes de humo y vuelve con paracaídas', 'raro', ['logro', 'primer-nivel', 1], 5, 'todos', { muestra: 1 }],
  ['fiesta', '¡Achís… confeti!', 'A Brasa le pica la nariz, coge aire, «¡chís!», y estornuda una lluvia de confeti', 'epico', ['logro', 'primer-jefe', 1], 5, 'fiesta', { muestra: 1 }],
  ['constelacion', 'Constelación', 'Salen estrellas sueltas, Lumi las une con el dedo y aparece un dragón que se estira y se duerme', 'legendario', ['logro', 'estrellas-30', 2], 5, 'fiesta'],
  // ── Crucigramas (5)
  ['goma', 'Borrón y a otra cosa', 'Una goma de borrar hace surf por una raya de lápiz y la va borrando', 'comun', ['logro', 'cruci-primero', 1], 3, 'mio'],
  ['lapiz', '¡Echo humo!', 'El lápiz escribe tan deprisa que se pone rojo, suda y echa humo', 'raro', ['logro', 'cruci-hechos', 1], 3, 'mio', { muestra: 1 }],
  ['lupa', '¡Lo sospechaba!', 'Olmo sigue unas huellas con la lupa y se encuentra a sí mismo', 'raro', ['logro', 'cruci-secretas', 1], 4, 'mio'],
  ['paloma', '¡Correo volando!', 'Una paloma con casco aterriza de barriga y saca un sobre con un corazón', 'raro', ['logro', 'cruci-enviar', 1], 7, 'todos'],
  ['duo', 'A cuatro manos', 'Dos lápices, uno grande y uno mordido, bailan agarrados y dibujan una espiral', 'epico', ['logro', 'cruci-duo', 1], 7, 'todos'],
  // ── La Última Carta (3)
  ['abanico', 'Barajo a ocho manos', 'Tinta baraja a toda velocidad con sus ocho brazos y una carta le cae en la cabeza', 'comun', ['cuenta', 'cl:cards:games', 1], 1, 'todos'],
  ['mascuatro', '¡Me cayó el +4!', 'Le cae encima a Tinta un abanico de cartas enorme, se queda plana y saca una banderita blanca', 'epico', ['cuenta', 'cl:cards:games', 10], 3, 'mio', { muestra: 1 }],
  ['domador', 'A la segunda, sí', 'Un número con melena de león salta por el aro y se tumba a que le rasquen', 'epico', ['logro', 'clasicos-domar', 1], 6, 'mio'],
  // ── Ajedrez (3)
  ['torre', 'Torre de gelatina', 'La torre salta y se queda temblando como un flan', 'comun', ['logro', 'ajedrez-primera', 1], 2, 'todos'],
  ['tiovivo', 'Caballo de tiovivo', 'El caballo sube y baja en su barra, con luces y musiquilla', 'raro', ['logro', 'ajedrez-lecciones', 1], 1, 'todos'],
  ['jaque', '¡Ay, mi rey!', 'El rey se marea y se tambalea; dos peones lo empujan para que no se caiga y la corona salta', 'epico', ['logro', 'ajedrez-partidas', 1], 3, 'mio', { muestra: 1 }],
  // ── En línea y El Gran Viaje (3)
  ['reverencia', '¡Buena partida!', 'Dos naves se inclinan una delante de la otra y se quitan el sombrero', 'raro', ['logro', 'primera-batalla', 1], 0, 'todos'],
  ['hula', 'Hula-planeta', 'Un planeta baila el hula-hoop con su propio anillo y la luna se lo pasa pipa', 'epico', ['logro', 'gran-viaje', 1], 1, 'todos', { muestra: 1 }],
  // ── Torneo (1)
  ['tentetieso', 'Me caigo y me levanto', 'Un tentetieso con cara de Lumi cae a un lado, al otro, y siempre acaba de pie', 'epico', ['logro', 'torneo-duelos', 1], 6, 'mio'],
  // ── Mis deberes y la clase (4)
  ['globo', '¡Deberes hechos!', 'Olmo sube en globo mientras se marcan solas las casillas de su libreta', 'raro', ['deberes', 1], 5, 'todos', { muestra: 1, clase: 1 }],
  ['libro', 'Me ha atrapado', 'Un libro abraza a Cometa, se cierra con él dentro y asoma la cola', 'epico', ['repaso', 1], 7, 'mio', { clase: 1 }],
  ['todos', '¡Entre todos!', 'Los siete guías van apretados en la cesta de un globo y saludan', 'epico', ['globo'], 5, 'todos', { clase: 1 }],
  ['mano', 'Te echo una mano', 'Tinta sujeta con cada brazo a alguien que se resbalaba', 'epico', ['ayudar'], 7, 'animo', { clase: 1 }],
  // ── El clan (2)
  ['pina', '¡Equipo!', 'Muchas manos de colores se juntan en el centro y suben a la vez', 'raro', ['clan'], 7, 'todos', { clase: 1 }],
  ['bandera', '¡Nuestro clan!', 'Lumi y Brasa izan una bandera con el escudo del clan de quien lo manda y le saludan', 'raro', ['planeta', 5], 5, 'todos', { clase: 1 }],
  // ── El Camino de niveles (3)
  ['burbuja', 'Paseo en burbuja', 'Cometa flota dentro de una pompa, da vueltas y se le escapa un pez', 'raro', ['nivel', 10], 1, 'todos'],
  ['baile', 'El bip-bop', 'Tuerca baila en una pista de luces, con ecualizador en la barriga', 'epico', ['nivel', 20], 1, 'todos', { muestra: 1 }],
  ['supernova', 'Supernova', 'Una estrella se encoge, se encoge… y estalla en anillos de todos los colores', 'legendario', ['nivel', 50], 5, 'fiesta'],
  // ── Constancia (1)
  ['plantita', 'Un poquito cada día', 'Olmo riega una semilla: brote, tallo y una flor que le da un beso', 'raro', ['logro', 'recompensas-7', 1], 6, 'todos'],
  // ── Tienda (4)
  ['pompas', 'Pompas', 'Lumi sopla pompas y dentro de cada una hay un planeta', 'comun', ['tienda', 150], 1, 'todos'],
  ['sueno', 'Qué sueñito', 'Cometa duerme hecho un ovillo, con gorro, y le sale una pompa por la nariz', 'raro', ['tienda', 350], 4, 'pausa', { muestra: 1 }],
  ['pinguino', 'Pingüino patinador', 'Un pingüino con bufanda patina, resbala y convierte el resbalón en pirueta', 'raro', ['tienda', 350], 3, 'mio'],
  ['cactus', 'Cactus mimoso', 'Un cactus pide un abrazo, se pone corchos en los pinchos y vuelve a pedirlo', 'epico', ['tienda', 700], 7, 'todos'],
  // ── Solo en cofres (1)
  ['papel', 'Dragón de papel', 'Una hoja se dobla sola y se vuelve un dragón de papel que echa a volar', 'legendario', ['cofre'], 5, 'todos'],
];
/** Ideas que NO entran en las 50: tres esperan a sus combos; las demás, a que las pidan los niños. */
export const LUEGO = [
  ['mapa', '¿Dónde estoy?', 'Cometa abre un mapa, y otro trozo, y otro, hasta que el mapa se lo come', 'raro', ['logro', 'niveles-20', 1], 4, 'mio'],
  ['numeros', 'Baile de números', 'Un 7, un 8 y un 56 bailan en fila con sombrero y se cambian el sitio', 'raro', ['logro', 'clasicos-calculo', 1], 5, 'todos'],
  ['brindis', '¡Por la revancha!', 'Una taza de chocolate se levanta. Si alguien toca, brindan y salpican nubes de azúcar', 'raro', ['logro', 'batallas-10', 1], 7, 'todos', { combo: 'brindado' }],
  ['ola', '¡La ola!', 'Los guías hacen la ola. Quien toca se suma: con cuatro, cruza la pantalla un pez', 'raro', ['logro', 'torneo-1', 1], 5, 'todos', { combo: 'olas' }],
  ['lista', '¡Tachado!', 'Tinta tacha ocho tareas a la vez y se hace un lío con los brazos', 'raro', ['logro', 'misiones-5', 1], 5, 'mio'],
  ['abrazo', 'Abrazo gigante', 'Suspiro abre los brazos hasta los bordes. Si alguien toca, se abrazan', 'raro', ['logro', 'primer-amigo', 1], 7, 'todos', { combo: 'abrazados' }],
  ['palomitas', '¡Qué emoción!', 'Un cubo de palomitas con ojos salta y se come una de las suyas', 'comun', ['tienda', 150], 2, 'todos'],
  ['calcetin', 'Calcetín perdido', 'Un calcetín busca a su pareja, la encuentra y se hacen una bola', 'comun', ['tienda', 150], 4, 'todos'],
  ['tostada', '¡Cling!', 'Una tostadora lanza dos tostadas, que hacen una voltereta y caen en su plato', 'raro', ['tienda', 350], 2, 'todos'],
  ['orquesta', 'Orquesta de bolsillo', 'Brasa dirige a tres tornillos que tocan el triángulo, la tuba y los platillos', 'epico', ['tienda', 700], 5, 'fiesta'],
  ['volcan', 'Volcán de purpurina', 'Un volcán aguanta el hipo, hipa, vuelve a hipar y suelta purpurina', 'epico', ['tienda', 700], 5, 'fiesta'],
];
/** En el chat del clan van debajo del mensaje de otra persona: fuera los que ríen, lloran, celebran o aplauden. */
export const valeEnChat = ({ id, tono }) => ['animo', 'todos', 'pausa'].includes(tono) && id !== 'aplauso';
export const EMOTES = F.map(([id, name, hace, rarity, obtain, viejo, tono, extra = {}]) => ({ id, name, hace, rarity, obtain, viejo, tono, ...extra }));

const veces = (n, uno, varios) => (n === 1 ? uno : varios.replace('#', n));
const LOGRO = { 'partidas-10': 'Juega 10 partidas del Trivial', 'aciertos-100': 'Acierta 100 preguntas', 'respuestas-250': 'Responde 250 preguntas, aciertes o no', 'aciertos-500': 'Acierta 500 preguntas',
  'perfecta-1': 'Termina una partida sin fallos', 'escalera-peldanos': 'Sube 5 peldaños de la Escalera en una partida', 'supervivencia-10': 'Acierta 10 en una partida de Supervivencia', 'contrarreloj-10': 'Acierta 10 en un Contrarreloj',
  'repaso-limpio-10': 'Supera en el Repaso 10 preguntas que habías fallado', 'primer-nivel': 'Supera tu primer nivel de la Campaña', 'primer-jefe': 'Vence a tu primer jefe de planeta', 'niveles-20': 'Supera 20 niveles de la Campaña',
  'estrellas-30': 'Reúne 100 estrellas en la Campaña', 'cruci-primero': 'Termina tu primer crucigrama de un mapa', 'cruci-hechos': 'Termina 10 crucigramas de los mapas', 'cruci-secretas': 'Adivina 5 palabras secretas antes de tiempo',
  'cruci-enviar': 'Un amigo termina un crucigrama que le has enviado', 'cruci-duo': 'Completa 5 crucigramas a dúo', 'clasicos-calculo': 'Resuelve bien 25 operaciones en tu turno', 'clasicos-domar': 'Acierta 3 operaciones que se te resistían',
  'ajedrez-primera': 'Termina una partida de ajedrez', 'ajedrez-lecciones': 'Termina 4 lecciones de ajedrez', 'ajedrez-partidas': 'Termina 10 partidas de ajedrez', 'primera-batalla': 'Juega una partida en línea, de lo que sea',
  'batallas-10': 'Juega 10 partidas en línea, ganes o no', 'gran-viaje': 'Termina un Gran Viaje', 'torneo-1': 'Termina un torneo', 'torneo-duelos': 'Juega 30 duelos de torneo, ganes o no',
  'recompensas-7': 'Recoge 7 recompensas diarias, sin que sean seguidas', 'misiones-5': 'Completa 5 misiones', 'primer-amigo': 'Añade a tu primer amigo' };
/** La frase que ve el niño en la ficha. */
export function comoSeConsigue({ obtain: [tipo, a] , obtain }) {
  switch (tipo) {
    case 'entrada': return 'Lo tienes desde el principio';
    case 'logro': return LOGRO[a];
    case 'cuenta': return veces(obtain[2], 'Termina una partida de La Última Carta', 'Termina # partidas de La Última Carta');
    case 'deberes': return 'Termina unos deberes';
    case 'repaso': return 'Repasa lo que se te resistió en unos deberes';
    case 'globo': return 'Vuela el globo de tu clase';
    case 'ayudar': return 'Tu profe te da un premio por «Ayudar a los demás»';
    case 'clan': return 'Tu clan completa su primera misión';
    case 'planeta': return `El planeta de tu clan llega a ${a} zonas`;
    case 'nivel': return `Llega al nivel ${a}`;
    case 'tienda': return `En la tienda, por ${a} monedas`;
    case 'cofre': return 'Sale en los cofres';
  }
}
export const GRUPO = { entrada: 'De entrada', deberes: 'Mi clase', repaso: 'Mi clase', globo: 'Mi clase', ayudar: 'Mi clase', clan: 'Mi clan', planeta: 'Mi clan', nivel: 'Camino de niveles', tienda: 'Tienda', cofre: 'Cofres' };
