// Clásicos · AJEDREZ · TORNEO · #/ajedrez/torneo/:code/pizarra · LA PIZARRA (docs/TORNEO-AJEDREZ.md §6, §6.6 y §13), y la sala que comparte con los mandos.
//
// La pizarra no juega ni manda: recibe `ct_state` (sin `you` y sin `host`) y `ct_boards`, y enseña lo que toca en cada momento. Lo que tiene igual que
// los mandos (conseguir el sitio, los relojes, la pausa, los avisos) es `Sala`, en torneo-ajedrez/barra.js; aquí solo se decide qué pantalla toca.
//   ?sola=1     UNA SOLA PANTALLA: el portátil del docente es lo que se ve en la pizarra. Entra como docente (`ct_resume`) y lleva la barra que se
//               esconde sola (torneo-ajedrez/barra.js). En grande no sale nunca nada de `host`: solo un punto, «Hay algo que decidir».
//   sin nada    la pizarra de verdad, abierta desde los mandos en otra ventana: `ct_board`. Solo sonido y pantalla completa.
// Las pantallas: torneo-ajedrez/entre-pizarra.js (espera, entre rondas, fin del día) · parejas.js · directo.js · mate.js · cuadro-pizarra.js ·
// semis-pizarra.js · final-pizarra.js · ceremonia.js. Cada una es `Pantalla(env)` → { el, update(), boards()?, tick(ahora)?, moment(m)?, destroy()? }.
//
import { Sala } from './torneo-ajedrez/barra.js';
import { Espera, Entre, FinDelDia } from './torneo-ajedrez/entre-pizarra.js';
import { Parejas } from './torneo-ajedrez/parejas.js';
import { Directo } from './torneo-ajedrez/directo.js';
import { Anuncio, CuadroDia, Finalistas, GranFinal } from './torneo-ajedrez/cuadro-pizarra.js';
import { Semis } from './torneo-ajedrez/semis-pizarra.js';
import { Empate, Final, FinalAcabada } from './torneo-ajedrez/final-pizarra.js';
import { Ceremonia } from './torneo-ajedrez/ceremonia.js';

/** Qué pantalla de la pizarra toca: [clave, Pantalla]. Con la misma clave, la pantalla se queda y solo se pone al día. */
function queToca(tour) {
  const { phase, stage, cup, round } = tour;
  if (phase === 'lobby') return ['lobby', Espera];
  if (phase === 'pairs') return [`pairs:${stage}:${round}`, Parejas];
  if (phase === 'round') return [`round:${round}`, Directo];
  if (phase === 'resume') return cup?.semis?.some((g) => g.state === 'playing' || g.state === 'tie') ? ['semis', Semis] : cup && !tour.tables.length ? ['resume:cup', CuadroDia] : ['resume', Directo];
  // «¡Ya hay finalistas!» solo con las dos semifinales acabadas: si aún no se han jugado (falta alguien y se está decidiendo), sigue el cuadro de las semifinales
  if (phase === 'between') return stage === 'rounds' ? [`between:${round}`, Entre] : cup?.semis?.some((g) => g.state !== 'done') ? ['cup:semis', Anuncio] : ['finalistas', Finalistas];
  if (phase === 'dayend') return cup ? ['dayend:cup', CuadroDia] : ['dayend', FinDelDia];
  if (phase === 'cup') return stage === 'final' || !cup?.semis ? ['cup:final', GranFinal] : ['cup:semis', Anuncio];
  if (phase === 'semis') return ['semis', Semis];
  if (phase === 'final') return cup?.final.state === 'tie' ? ['empate', Empate] : tour.finale?.over ? ['final:fin', FinalAcabada] : [`final:${cup?.final.leg ?? 1}`, Final];
  if (phase === 'ceremony') return ['ceremony', Ceremonia];
  return [phase, null];
}

/** @param {object} [o] { client }: uno de mentira, para las pruebas */
export default function view(ctx, o = {}) { return Sala(ctx, { pantalla: queToca, ...o }); }
