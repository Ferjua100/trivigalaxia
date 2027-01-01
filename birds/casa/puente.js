// Multiplica Birds en la web · EL PUENTE: lo que la página de la web (public/js/views/birds.js) le da al juego y lo que el juego le cuenta (docs/BIRDS.md §3).
//
// La página lo deja puesto en el marco antes de que arranque nada: `marco.puente`. Sin él (una prueba suelta) el juego funciona y no guarda.
//   contrato, nombre, partida (texto o null), volumen { efectos, musica } de 0 a 1
//   guardar(texto)       cada vez que el juego guarda; la página lo agrupa y lo manda
//   listo(mando)         ya se puede mandar: { pausar(si), volumen(v), escena(), cuenta(datos), dejar() }      escena(nombre)   ha cambiado de pantalla
//   abrir                por dónde se entra: { cual: 'vestir' | 'album' | 'cofres', pajaro, probar } o null
//   pruebas              true solo en las pruebas automáticas: deja los ganchos del juego en window.__MB. Publicado, nunca (views/birds.js)
//   cuenta               lo que tiene la cuenta al entrar. De aquí abajo, todo lo usa casa/cuenta.js y lo cumple public/js/core/birds-cuenta.js:
//   empezar({ tipo, nivel }) → mano · acabar(mano, resultado) → { pago, cuenta, pendiente } · contar(totales) · cofre(id) → { sale, cuenta } · gastar(ayuda) · tienda(donde)
//   avanza()             ha llegado algo de lo que se está bajando      carga(si)   una pantalla espera sus dibujos, o ya no: si pasa un rato sin avanzar, la página lo dice
//   falta(clave, donde)  (pruebas) se ha usado un dibujo que aún no estaba bajado
import { SAVE_KEY } from '../src/config/constants.js';

const suelto = { contrato: 0, nombre: 'Jugador', partida: null, volumen: { efectos: 1, musica: 1 }, cuenta: null, abrir: null, pruebas: false, guardar() {}, listo() {}, escena() {} };
export const puente = window.frameElement?.puente ?? suelto;
export const nombre = () => puente.nombre;
export const volumen = { ...puente.volumen };

/** La partida, con el nombre que tiene ahora la cuenta. Si no se entiende, tal cual: el juego sabe qué hacer con una partida dañada. */
function deLaCuenta() {
  if (!puente.partida) return null;
  try {
    const s = JSON.parse(puente.partida);
    (s.player ??= {}).name = nombre(); s.settings.playerName = nombre();
    return JSON.stringify(s);
  } catch { return puente.partida; }
}

/** Con la forma de `localStorage`, que es lo que espera el juego. Solo su partida sale de aquí; lo demás (copias de una partida dañada) dura lo que la pestaña. */
const cosas = new Map([[SAVE_KEY, deLaCuenta()]]);
export const almacen = {
  get length() { return cosas.size; },
  key: (i) => [...cosas.keys()][i] ?? null,
  getItem: (k) => cosas.get(k) ?? null,
  setItem(k, v) { cosas.set(k, v); if (k === SAVE_KEY) puente.guardar(v); },
  removeItem: (k) => { cosas.delete(k); },
};
