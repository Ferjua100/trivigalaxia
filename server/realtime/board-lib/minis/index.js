// «El Gran Viaje» en línea · MINIJUEGOS EN EL SERVIDOR: el catálogo y cuál sale (docs/TABLERO-ONLINE.md §8.1). Encargo B.
//
// Un minijuego es un módulo PURO: sin reloj, sin sala y sin mensajes. Su `state` son datos simples (sobrevive a JSON) y lo guarda el
// motor. El motor (game.js) pone los relojes, llama a estas funciones y manda lo que devuelven. Interfaz, igual en los seis:
//
//   id                                      el de MINIS
//   create(material, players)               → state | null    null: no hay preguntas bastantes; el motor prueba con el siguiente
//        players: [{ id, difficulty, forgiven }]   los que juegan (conectados y que conocen el minijuego) · forgiven: ya gastó su perdón (Luces falsas)
//        state.parts: [{ id, ms }]          los tramos con reloj, seguidos: uno o dos
//        state.quietMs                      si a los tantos ms de empezar a jugar nadie ha tocado nada, no hay nadie: se cierra
//   enterPart(state, i)                     empieza el tramo `i` (el 0 también)
//   view(state, pid, at)                    → { own, shared }   lo que ve ese jugador AHORA. Nada más: ni la solución ni lo que aún no toca
//        at: { part, ms, active? }          en qué tramo, cuántos ms lleva y quiénes siguen conectados: [pid] (sin él, todos los que no se han ido)
//        `own` es null para quien no juega este; `shared` sale igual para todos
//   play(state, pid, play, at)              → { changed: 'all'|'group'|'own'|null, group?: [pid] }    aplica una jugada; lanza rtError('validation') si no tiene forma
//        Una jugada fuera de sitio (ya hecha, ya acabada, de otro) no es un error: devuelve { changed: null }
//   tick(state, at)                         → como play()       opcional: el motor lo llama cada segundo (Todos en fila: tarjetas que quedan libres)
//   finished(state, pid)                    → boolean           ese jugador ya no puede hacer nada más en este tramo
//   judge(state, active)                    → { well: { [pid]: boolean }, touched: [pid], forgiven?: [pid] }     active: los que siguen conectados · forgiven: a quién se ha perdonado; el motor lo apunta en game.forgiven
//        Hay que llamarla una vez, al acabar, y ANTES de volver a mandar vistas
//   solution(state, pid)                    → [{ question, reveal: { correctAnswer, explanation, texts?, say? }, mine }]     las suyas, para la fase `mini-solucion`
//   forget?(state, pid)                     se ha ido: fuera de su grupo (sus tarjetas quedan libres)
import { MINIS } from '../../../../shared/tablero/online.js';
import * as cielo from './cielo.js';
import * as motor from './motor.js';
import * as fila from './fila.js';
import * as luces from './luces.js';
import * as estrellas from './estrellas.js';
import * as caza from './caza.js';

export const GAMES = Object.freeze({ cielo, motor, fila, luces, estrellas, caza });
export const gameOf = (id) => GAMES[id] ?? null;
/** Los dibujos de las preguntas de esa persona, para cargarlos antes de empezar: `you.mini.preload`. Por orden alfabético: no dicen cuál es de cuál. */
export const preloadOf = (state, pid) => state.who[pid]?.pictures ?? [];

/**
 * El orden en que se prueban al tocar un minijuego: se alternan uno de juntos y uno de cada uno, por sorteo, y no se repite ninguno
 * hasta que salen todos. `played`: los que ya han salido, en orden (`game.miniPlayed`). El motor usa el primero cuyo create() no dé null.
 * @param {string[]} played   @param {() => number} rnd   @returns {string[]}  todos los ids, del que toca al último remedio
 */
export function miniOrder(played, rnd) {
  const ids = Object.keys(MINIS), left = played.slice(Math.floor(played.length / ids.length) * ids.length);
  const wantTogether = played.length ? !MINIS[played.at(-1)].together : rnd() < 0.5;
  const rank = (id) => (id === played.at(-1) ? 8 : 0) + (left.includes(id) ? 4 : 0) + (MINIS[id].together === wantTogether ? 0 : 2) + rnd();
  return ids.map((id) => [id, rank(id)]).sort((a, b) => a[1] - b[1]).map(([id]) => id);
}
