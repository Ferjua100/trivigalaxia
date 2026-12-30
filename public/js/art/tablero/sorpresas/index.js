// TriviGalaxia · «El Gran Viaje» · LAS SORPRESAS SOBRE EL TABLERO (docs/TABLERO-ONLINE.md §8.5).
//
// Capa de dibujo y animación: no decide nada ni sabe de salas. La partida le da el estado y los sucesos que ha calculado el servidor.
// El tablero tiene que estar hecho con boardEl(spec, { surprise: true }) y con sus fichas puestas (setTokens()).
//
//   const surprise = await mountSurprise(board, { mechanic, base, trip, players, you, calm, stage, played, sound });
//      mechanic   'ballena' | 'orbita' | 'tren' | null (sorpresa apagada: devuelve una pieza que no hace nada)
//      stage      solo el tren: el elemento de la página que recorta el mapa (con `position`), para sus dos carteles · played: ver update() · sound(nombre): el silbato, a su tiempo
//      base       boardSpec() SIN girar · trip: game.trip · players: los de game.players · you: índice de quien mira (-1 si no juega)
//   surprise.spec()                      el mapa como está AHORA: base, o specAt(base, trip.orbit.offset) en el solar
//   surprise.update({ trip, players, agenda, last, played, sides })     pone lo quieto como dice el servidor (plataformas, vía encendida, tren, cartel de la salida,
//                                        billetes, palanca, aviso de la ballena); si algo se está moviendo, lo corta · last: es la última ronda (ni la órbita ni el
//                                        tren volverán a moverse) · played: solo el tren, cuántos han jugado ya esta ronda (los demás aún no tienen billete) · sides: solo el
//                                        tren, now.sides mientras alguien elige vía (fase `palanca`): a quién se llevaría cada una
//   surprise.preview(cell|null)          a dónde llevará la sorpresa a quien mira si acaba el turno ahí → { cell, text, sure } | null; dibuja la ficha transparente
//   surprise.aim?.(lado|null)            solo el tren: enseña en el mapa esa vía encendida y a quién se llevaría; null, como está
//   surprise.play(event, { ms })         → Promise, que se cumple antes de `ms`. `event`: 'tren' | 'giro' | 'ballena' | 'palanca' de game.events. Mueve también
//                                        las fichas y las deja en su `to`, sin mirar player.cell (board.place() después no cambia nada si coincide)
//   surprise.tell(event)                 lo que ha pasado, en una frase: para el cartel de «menos movimiento» y el lector de pantalla
//   surprise.finish()                    corta lo que se esté moviendo y pone el final (la promesa de play() se cumple)
//   surprise.pause(on) · surprise.destroy()
import { linkCss } from '../mapas/index.js';

const LOADERS = { ballena: () => import('./ballena.js'), orbita: () => import('./orbita.js'), tren: () => import('./tren.js') };
/** Con la sorpresa apagada: el mapa no cambia y no hay nada que animar. */
const off = (base) => ({ spec: () => base, update() {}, preview: () => null, play: () => Promise.resolve(), tell: () => '', finish() {}, pause() {}, destroy() {} });
export async function mountSurprise(board, o) {
  if (!o.mechanic) return off(o.base);
  const module = await LOADERS[o.mechanic]();
  await linkCss(module.css);
  return module.mount(board, o);
}
