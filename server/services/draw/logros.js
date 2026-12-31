// Clásicos · DIBUJA Y ADIVINA, lo que suma en los logros (docs/DIBUJA.md §11.3). Lo llama classics.settle con cada partida de verdad y acabada.
//
// Contadores: cl:draw:{games,ended,wins,endedwins,big} los suma classics.settle, como en los demás juegos. Aquí, los suyos: cl:draw:{drawn,comeback,run,guessed,understood,together,secret,english,class,duo,types}
// y cl:draw:type:<tipo>. Las palabras, como en los premios: solo si la partida se paga y hasta quince de cada, para que escribir la respuesta en la lámina con la misma persona no los regale.
// `types`: los seis de la versión normal y en inglés; las materias de la de clase no son un tipo.
import { TYPE_IDS } from '../../../shared/clasicos/dibuja/opciones.js';
import { PRIZES } from '../../../shared/clasicos/premios.js';

const WORDS = ['guessed', 'understood', 'together', 'secret', 'english', 'class'];

export function noteCounts(ctx, userId, counts, paid) {
  const { activity } = ctx.services, add = (key, n) => { if (n > 0) activity.incrCounter(userId, `cl:draw:${key}`, n); }, top = (key, n) => { if (n > 0) activity.maxCounter(userId, `cl:draw:${key}`, n); };
  add('drawn', counts.drawn); add('comeback', counts.comeback); top('run', counts.run);
  if (!paid.play) return;
  for (const key of WORDS) add(key, Math.min(counts[key] ?? 0, PRIZES.draw.maxWords));
  top('duo', counts.duo);
  for (const id of counts.types ?? []) if (TYPE_IDS.includes(id) && activity.incrCounter(userId, `cl:draw:type:${id}`, 1) === 1) add('types', 1);
}
