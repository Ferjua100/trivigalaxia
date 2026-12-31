// El juego de cartas y torres (docs/TORRES.md). En la entrega 1 se juega entero en el navegador, contra la máquina: aquí solo está su aviso.
import { TORRES } from '../../shared/torres/contrato.js';

export default function register(ctx) {
  // La clave va SIEMPRE: el mapa de juegos espera a tener la de todos los juegos (noticesReady(), en public/js/core/games.js).
  ctx.registry.addMeNotice(TORRES, () => true);
}
