// Operation Royale en la web · EL PUENTE: lo que la página (public/js/views/royale.js) le da al juego y lo que el juego le cuenta (docs/ROYALE.md §3).
//
// La página lo deja puesto en el marco antes de que arranque nada: `marco.puente`. Sin él (una prueba suelta) el juego funciona y no guarda.
//   contrato · nombre · profe (true si la cuenta es de profe) · partida (texto o null) · volumen { efectos, musica }, de 0 a 1 · version
//   clase                lo que ha puesto su profe en la Zona del profesor, o null · ponClase(ajustes)   lo que pone un profe, para sus clases
//   tutorial()           un profe quiere ver el tutorial: la página abre una partida nueva, que tampoco se guarda · ensena   true en esa partida: al acabarlo se vuelve a la de todo abierto
//   abrir                'tienda': quien llega desde la tienda de la web empieza en la del juego (con el tutorial hecho) · null: en el inicio
//   cuenta               las monedas de la cuenta y por qué orden va: { ahora, semilla, hechas, mates, estado } (docs/ROYALE.md §6). null: una prueba suelta
//   linea                el juego en línea: { url } de su conexión, o null si aún no está abierto (docs/ROYALE-EN-LINEA.md)
//   guardar(texto)       cada vez que el juego guarda: { save, ordenes, mates }; la página lo agrupa y lo manda · enviar()   ya, sin esperar
//   avanza()             ha llegado algo de lo que se está bajando: la primera vez, el propio programa
//   listo(mando)         ya se puede mandar: { pausar(si), volumen(v), atras(), dejar() }
//   ocupada(si)          en línea, buscando rival o eligiendo cartas: el botón del mapa no está · escena(id)   ha cambiado de pantalla · mapa()   volver al mapa de juegos · recargar()   abrir otra vez la partida · fallo(error)   no ha podido arrancar
//   pruebas              true solo en las pruebas automáticas: deja los ganchos del juego en window.__MR*. Publicado, nunca
const suelto = { contrato: 0, nombre: 'Aprendiz', profe: false, partida: null, clase: null, abrir: null, ensena: false, volumen: { efectos: 1, musica: 1 }, version: '', cuenta: null, linea: null, pruebas: false, guardar() {}, enviar() {}, ponClase() {}, tutorial() {}, avanza() {}, listo() {}, escena() {}, ocupada() {}, mapa() {}, recargar() { location.reload(); }, fallo() {} };
export const puente = globalThis.frameElement?.puente ?? suelto;
export const volumen = { ...puente.volumen };
