// Modo torneo · ENTRE DUELOS (docs/TORNEO.md §4.8, §5.4 y §12.2): «La que se te resistió», una de las que no salieron en el duelo que se acaba de jugar, y
// Cazaluces, hasta tres cortas por rato que esa persona no ha visto. Sin reloj. La luz al cielo la pone el torneo.
//
// `tour.extras` es suyo: { t4: { round, hunts, asked: [ids de Cazaluces contestadas], retry: q|null, open: null | { id, kind, q, key, question } } }
import { HUNT } from '../../../shared/torneo/online.js';

export function createExtras(hub) {
  const { ctx } = hub;
  const service = () => ctx.services.questions;

  /** Lo de esa persona. En cada ronda empieza otro rato. */
  function boxOf(tour, person) {
    const all = (tour.extras ??= {}), box = (all[person.id] ??= { round: tour.round, hunts: 0, asked: [], retry: null, open: null });
    if (box.round !== tour.round) Object.assign(box, { round: tour.round, hunts: 0 });
    return box;
  }

  /** Lo llama duels.js al acabar un duelo: lo que esa persona no ha encendido. Mejor una en la que contestó otra cosa que una en blanco. */
  function missed(tour, person, answers) {
    const wrong = answers.filter(({ correct, q }) => !correct && q), one = wrong.find(({ blank }) => !blank) ?? wrong[0];
    const box = boxOf(tour, person);
    box.retry = one?.q ?? null;
    if (box.open?.kind === 'retry') box.open = null; // era de otro duelo
  }

  /** Abre una pregunta para esa persona, con las respuestas en otro orden. */
  function open(box, kind, q) {
    const { question, key } = service().toPublicQuestion(q, hub.rng);
    box.open = { id: `${kind === 'retry' ? 'r' : 'h'}${box.round}-${q.id}`, kind, q, key, question };
  }

  /**
   * La siguiente, si la hay. Mientras no se conteste es siempre la misma, también si llega el «VS» por medio.
   * @returns {null | { id: string, kind: 'retry'|'hunt', question: object, left: number }} left: las que quedan detrás en este rato
   */
  function nextExtra(tour, person) {
    const box = boxOf(tour, person), hunts = hub.questions.huntFor(tour, person, box.asked), can = Math.max(0, HUNT.perWait - box.hunts);
    if (box.retry && box.open?.kind !== 'retry') open(box, 'retry', box.retry);
    else if (!box.open && can && hunts.length) open(box, 'hunt', hunts[0]);
    if (!box.open || (box.open.kind === 'hunt' && !can)) return null;
    const { id, kind, question } = box.open;
    return { id, kind, question, left: kind === 'retry' ? Math.min(can, hunts.length) : Math.max(0, Math.min(can, hunts.length) - 1) };
  }

  /**
   * Contesta la que tiene abierta; una vez y solo esa.
   * @returns {null | { correct: boolean, reveal: object, q: object }} null: ya no está. `q`, la pregunta interna, no sale del servidor
   */
  function answerExtra(tour, person, id, answer) {
    const box = boxOf(tour, person);
    if (!box.open || box.open.id !== id) return null;
    const { kind, q, key } = box.open, check = service().checkAnswer(q, key, answer ?? null), { correctAnswer, explanation, texts = null, say = null } = service().reveal(q, key, { answers: check.answered ? [check.answer] : [] });
    box.open = null;
    if (kind === 'retry') box.retry = null; else { box.hunts += 1; box.asked.push(q.id); }
    return { correct: Boolean(check.answered && check.correct), reveal: { correctAnswer, explanation, texts, say }, q };
  }

  return { nextExtra, answerExtra, missed };
}
