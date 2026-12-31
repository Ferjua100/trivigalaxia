// Clásicos · AJEDREZ · TORNEO · #/ajedrez/torneo/nuevo · CREAR (docs/TORNEO-AJEDREZ.md §13 y §4.3). La pantalla es views/torneo-ajedrez/crear.js.
//   ?clase=<id>     viene de Mis clases: esa clase, ya elegida · ?cuando=hoy     «Hoy», ya elegido
import { CrearTorneo } from './torneo-ajedrez/crear.js';

export default async function view(ctx) {
  ctx.setTitle('Crear torneo de ajedrez');
  return CrearTorneo(ctx);
}
