// «El Gran Viaje» en línea · DE DÓNDE SALEN LAS PREGUNTAS DE LOS MINIJUEGOS (docs/TABLERO-ONLINE.md §8.1). Encargo B.
// Es lo único de esta carpeta que toca los servicios; los seis minijuegos reciben esto y no saben de dónde viene.
//
//   material.rnd()                                 azar de 0 a 1
//   material.pick({ mode, difficulty, count })     → [q] distintas, hasta `count`     `mode`: el minijuego o 'cazaTexto' (filtros.js). De los planetas de la
//                                                  partida (en «A todo motor» y Fácil, de todos los encendidos). Nunca una de `asked`; delante, las que nadie ha visto
//   material.serve(q)                              → { question, key }     la reparte: queda apuntada en `asked` y ya no vuelve a salir en la partida
//   material.reveal(q, key)                        → { correctAnswer, explanation, texts?, say? }
//
// Elegir no gasta: si a un minijuego no le llega, el que venga detrás las tiene todas. Sin preguntas con sonido: varios a la vez en una clase no se oirían.
// De un planeta, solo las del nivel de quien juega. De un paquete propio, también las de otros niveles (sin Experto) si no hay bastantes: el profe
// las ha escrito para esa clase; el tiempo de leer se mide con el nivel de quien juega.
import { createRng } from '../../../lib/rng.js';
import { mixFormats, takeTurns } from '../../../services/questions.js';
import { fits } from './filtros.js';

/** De qué tipo son las preguntas de cada clase. */
const TYPES = Object.freeze({ cielo: 'truefalse', motor: 'write', fila: 'order', luces: 'multiple', estrellas: 'match', caza: 'multiple', cazaTexto: 'multiple' });
const HARDEST = 3;
const ALL = 1_000_000;

/** @param {object} ctx   @param {{ packIds:string[], asked:string[], userIds:number[], rng?: Function }} o  `asked` se amplía aquí mismo */
export function createMaterial(ctx, { packIds, asked, userIds, rng = createRng() }) {
  const { questions, control } = ctx.services;
  let seen = null;

  function pick({ mode, difficulty, count }) {
    const packs = mode === 'motor' && difficulty === 1 ? [...new Set([...control.activePacks().map((pack) => pack.id), ...packIds])] : packIds;
    if (!packs.length || count < 1) return [];
    seen ??= questions.lastSeen(userIds);
    // Tocar el mapa no es de ningún minijuego (TYPES): los formatos, los cinco de siempre.
    // `running`: si el profe apaga un paquete propio a media partida, esta sigue con él, como en los demás modos.
    const pool = questions.pickQuestions({ packIds: packs, count: ALL, type: TYPES[mode], formats: true, mix: false, running: true, avoidSeen: false, excludeIds: asked, seed: rng.int(1, 2 ** 31) });
    const own = (q) => questions.isProviderPack(q.packId);
    const sorted = pool
      .filter((q) => (q.d === difficulty || (own(q) && q.d <= HARDEST)) && fits(mode, q, difficulty))
      .map((q) => ({ q, far: Math.abs(q.d - difficulty), at: seen.get(q.id) ?? 0 }))
      .sort((a, b) => a.far - b.far || a.at - b.at); // ordenación estable: entre iguales, manda el sorteo
    const place = new Map(sorted.map(({ q, far, at }) => [q.id, `${far} ${at > 0}`]));
    return mixFormats(takeTurns(sorted.map(({ q }) => q), rng, { tier: (q) => place.get(q.id) }), count, Infinity); // tantas de cada planeta, tenga las que tenga
  }

  return {
    rnd: () => rng(),
    pick,
    serve(q) {
      if (!asked.includes(q.id)) asked.push(q.id);
      return questions.toPublicQuestion(q, rng);
    },
    reveal: (q, key) => questions.reveal(q, key),
  };
}
