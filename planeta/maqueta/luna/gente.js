// La clase de la muestra: apodos, caras y casitas INVENTADOS. En el juego todo esto lo dice el servidor.
// Orden en la luna: la propia siempre la primera; los demás, por orden alfabético; al final, tras un trozo de luna sin nada, Lumi y los guías.
const f = (t) => t.trim().split('\n').map((l) => {
  const [apodo, cara, casa, mascota, vida, cosas] = l.trim().split('|'); return { apodo, cara, casa: 'casa-' + casa, mascota: 'm-' + mascota, vida: vida || 'polvo', sitios: cosas.split(' ').map((c) => (c === '-' ? null : 'd-' + c)) };
});
export const YO = { apodo: 'NoraLuna', cara: 'michi' };
// apodo | cara | casa | mascota | lo que flota en el aire | los sitios: lado, lado, delante, detrás, delante, detrás
export const CLASE = f(`
  AdamPi|pingu|iglu|pinguino|nieve|bola-nieve muneco-nieve balon farol-piedra dado:azul cartel
  AinaMar|nube|playa|tortuga|gaviotas|sombrilla fuente-ballena castillo-arena ancla sandia farol
  CloeStar|lolo|nube|nube|estrellitas|caballo-alado escalera-estrella estanque pilar-estrella tulipanes:celeste farol
  DaniGol|campeon|tejado:azul|perrito:azul|hojas|cama-elastica columpio balon banderas copa farol
  ElsaNieve|aurora|torre|unicornio|petalos|arco-rosas fuente trono valla-rosas tulipanes:morado cerezo
  EricZeta|zip|capsula|alien|destellos|robot:morado perro-robot bombilla molinillo sistema-solar farol
  Greta_|lunar|arbol|zorro|hojas|casita-pajaros arbol-puerta setas-luz farol estanque elefante
  HugoLince|leon|calabaza|gatito|hojas|fantasma espantapajaros-paja hoguera cartel calabaza caldero
  Iker7|bolt|caravana|perrito|semillas|deposito-agua mecedora hoguera farol baul globo-viaje
  IreneSol|fenix|colina|conejo|mariposas|girasol molino cesta-fruta valla-rosas pensamientos cerezo
  JanaPop|coco|magdalena|hamster|azucar|casa-jengibre tetera helado carro-globos sandia farola-banco
  KikeRayo|ninja|torre|loro|petalos|torre-cartas caballo-ajedrez dado:morado antorcha copa columna
  Leo_10|rayo|libro|erizo|hojas|libro-rosa cojines lapiz farola-banco abaco reloj-cuco
  LiaNube|polar|seta|conejo|luciernagas|setas-luz columpio tulipanes farol estanque arbol-puerta
  LolaFlor|toby|invernadero|rana|petalos|lavanda carretilla pensamientos cerezo tulipanes:morado girasol
  MarcTren|tuerca|caravana|gatito|semillas|baul globo-atado hucha cartel brujula farola-banco
  MaxCohete|dino|capsula|triceratops|ascuas|dino:rojo dino hoguera piramide nido-huevos antorcha
  MiaRobot|gota|roca|hamster|destellos|robot:celeste perro-robot lupa farol bombilla eolico
  NoaCristal|cristal|roca|nube|destellos|pilar-estrella farol-piedra setas-luz reloj-arena estanque cerezo
  OliverT|pirata|barco|loro|gaviotas|cofre-loro piscina ancla banderas castillo-arena farol
  OmarZ|croac|seta:verde|rana|burbujas|puente fuente estanque farol sandia cerezo
  Pau_Cosmo|capi|libro|tortuga|polvo|globo-terraqueo piano abaco reloj-cuco sistema-solar molino
  SamiLuz|koko|arbol|koala|luciernagas|luces casita-pajaros cojines arbol-puerta osito farol
  SaraSol|pompa|playa|ballena|burbujas|fuente-ballena sombrilla castillo-arena cometa helado farol
  TeoTrueno|chispa|torre|triceratops|ascuas|dino:rojo antorcha caldero columna dado farol-piedra
  Unai_K|panda|colina|perrito|semillas|guinol carro-tulipanes balon molinillo cesta-fruta valla-rosas
  VeraVuela|unicornio|nube|unicornio|estrellitas|globo-viaje caballo-alado tulipanes:azul globo-atado osito cerezo`);
export const GUIAS = f(`
  Lumi|g-lumi|nube|nube|estrellitas|escalera-estrella fuente osito farol estanque cerezo
  Olmo|g-olmo|arbol|erizo|hojas|casita-pajaros setas-luz nido-huevos arbol-puerta estanque farol
  Tinta|g-tinta|libro|tortuga|burbujas|cojines lapiz abaco farola-banco libro-rosa reloj-cuco
  Tuerca|g-tuerca|capsula|hamster|luces|robot perro-robot bombilla eolico hucha farol
  Brasa|g-brasa|roca|triceratops|ascuas|torre-cartas hoguera antorcha farol-piedra copa columna
  Cometa|g-cometa|torre|gatito|estrellitas|caballo-ajedrez globo-viaje dado molinillo tetera farol
  Suspiro|g-suspiro|calabaza|nube|hojas|fantasma mecedora caldero cartel calabaza farol`);
export const DICHOS = {
  Lumi: '¡Qué bien que vengas! Aquí hay sitio para todos.', Olmo: 'En mi árbol se está muy fresquito.', Tinta: 'Pasa, que estoy leyendo un cuento.', Tuerca: 'He arreglado el tejado yo solo.', Brasa: '¿Una partida al calor de la hoguera?',
  Cometa: 'Desde la torre se ve todo el planeta.', Suspiro: '¡Bu! Es broma. ¿Quieres té?',
};
/** Cuatro alumnos o la clase entera. */
export const claseDe = (n) => (n <= 4 ? CLASE.filter((c) => ['Leo_10', 'OmarZ', 'VeraVuela'].includes(c.apodo)) : CLASE).slice(0, n - 1);
/** Quienes decoran hoy además de una misma: en una clase de 19 son cinco turnos; en una de 28, siete. */
export const HOY = (n) => (n <= 4 ? ['Leo_10'] : ['AdamPi', 'Greta_', 'JanaPop', 'Leo_10', 'KikeRayo', 'AinaMar'].slice(0, Math.ceil(n / 4) - 1));
/** Los que ya han decorado en esta vuelta, en días anteriores. */
export const YA = ['CloeStar', 'DaniGol', 'ElsaNieve', 'HugoLince', 'IreneSol', 'LiaNube', 'MarcTren'];
