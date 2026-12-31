// Modo torneo · LO QUE VE CADA PERSONA DE SU DUELO (docs/TORNEO.md §8.2 y §8.4). Se escribe campo a campo, por lista blanca: nada de la sala viaja si no
// está aquí. En Eclipse, de cada rival no va ni una luz hasta el final; en la Gran Final solo van los finalistas y quien mira; y en la
// Copa Galaxia, quienes llevan un equipo y quien mira: del resto no sale ni el sitio, tampoco a su propio equipo (§24.6).
// Lo que lleva el torneo de cada duelo está en `room.duel.view` (duels.js, la cabecera).
import { mutedView } from '../lib/emotes.js';
import { questionOf } from '../lib/engine.js';
import { emoteMoment } from '../lib/views.js';
import { lightsOf } from '../../../shared/torneo/reglas.js';

const FACE = ['avatar', 'frame', 'title', 'guide'];
const WITH_ROUND = ['question', 'reveal', 'scoreboard'];
const face = (equipped) => Object.fromEntries(FACE.map((key) => [key, equipped?.[key] ?? null]));
const pickIds = (object, ids) => Object.fromEntries(ids.map((id) => [id, object(id)]));

/** ¿Se ve ya todo? En Eclipse, después de la última; el desempate se juega a la vista. */
const isOpen = (room, view) => view.special !== 'eclipse' || view.n >= view.questions || room.phase === 'finished';
/** Los textos de la solución. Al tocar el mapa van los nombres de lo que ha tocado todo el mundo: aquí, solo lo bueno y lo suyo. */
function textsFor(reveal, t, own) {
  if (t !== 'tap' || !reveal.texts) return reveal.texts ?? null;
  const keep = new Set([reveal.correctAnswer, own].flat().filter((zone) => zone !== null && zone !== undefined).map(String));
  return Object.fromEntries(Object.entries(reveal.texts).filter(([zone]) => keep.has(zone)));
}
/** En la pizarra, de las opciones, solo el texto. */
const forBoard = (question) => ({ ...question, optionImages: null });

/** La instantánea `room` de un duelo para esa persona. `member: null`: la pizarra, y quien mira la Gran Final sin contestar. */
export function viewOf(room, member) {
  const { view } = room.duel, round = room.match?.round ?? null, open = round !== null && WITH_ROUND.includes(room.phase), solved = open && room.phase === 'reveal', final = view.finals !== null, { teams } = view, me = member?.id ?? null;
  const finalists = final ? view.finals.flatMap(({ who }) => who) : teams ? teams.map(({ lead }) => lead) : null, all = [...room.players.values()].filter((player) => view.seats[player.id]), shown = finalists ? all.filter(({ id }) => id === me || finalists.includes(id)) : all, ids = shown.map(({ id }) => id);
  const inRound = (player) => open && player?.round?.index === round.index, answered = (player) => Boolean(inRound(player) && player.round.answer !== undefined), did = inRound(member) ? member.round : null;
  const mine = open ? questionOf(round, member) : null, reveal = solved ? mine.reveal ?? round.reveal : null, lit = isOpen(room, view) ? ids : ids.filter((id) => id === me), marks = (id) => view.marks[id] ?? [];
  const last = open && round.index === view.questions - 1 && room.phase !== 'scoreboard', gone = (player) => player.left || !player.connected;
  const ready = view.ready.index === round?.index && solved && !finalists ? view.ready.who : [];
  return {
    t: 'room',
    room: {
      code: room.code, mode: 'duel', tournament: room.duel.t, phase: room.phase, phaseStartedAt: room.phaseStartedAt, phaseEndsAt: room.phaseEndsAt, phaseDurationMs: room.phaseDurationMs,
      paused: Boolean(room.paused), pausedReason: room.paused?.reason ?? null, pauseRemainingMs: room.paused?.remainingMs ?? null, restart: Boolean(room.restart),
      config: { seconds: room.config.seconds, emotes: Boolean(room.config.emotes) }, preload: last ? [...new Set([...(room.preload ?? []), ...view.pictures])] : room.preload ?? [],
      round: open ? {
        index: round.index, total: room.match.total, question: member ? mine.question : forBoard(mine.question), answeredIds: shown.filter(answered).map(({ id }) => id),
        ...(reveal && { correctAnswer: reveal.correctAnswer, texts: textsFor(reveal, mine.question.t, did?.answer), explanation: reveal.explanation, say: reveal.say ?? null, ...(reveal.reportRev && { reportRev: reveal.reportRev }) }),
      } : null,
      players: shown.map((player) => ({ id: player.id, name: player.name, equipped: face(view.faces[player.id] ?? player.equipped), connected: !gone(player), answered: answered(player) })),
      results: solved && did ? [{ id: me, correct: Boolean(did.correct), answer: did.answer ?? null }] : [],
      duel: {
        id: room.duel.id, rule: view.rule, special: view.special, passes: view.passes, questions: view.questions,
        lights: pickIds((id) => lightsOf(marks(id), view.questions), lit), marks: pickIds((id) => [...marks(id)], lit), ready: [...ready], tie: view.tie && { ...view.tie, who: [...view.tie.who] },
        waiting: shown.filter((player) => (teams ? view.idle.includes(player.id) || (gone(player) && view.absent.includes(player.id)) : !gone(player) && view.idle.includes(player.id))).map(({ id }) => id), away: shown.filter(gone).map(({ id }) => id),
        owners: view.owners && [...view.owners], bridge: view.bridge && { ...view.bridge }, finals: view.finals?.map(({ cup, who }) => ({ cup, who: [...who] })) ?? null,
        crowd: final && solved && view.crowd ? { ...view.crowd } : null, won: view.won && [...view.won],
        ...(teams && { teams: teams.map(({ cup, lead, marks: own }) => ({ cup, lead, marks: { lead: [...own.lead], crew: [...own.crew] } })), team: me === null ? null : teams.find(({ lead, crew }) => lead === me || crew.includes(me))?.cup ?? null }),
      },
    },
    ...(member && { you: { id: me, answered: answered(member), answer: did?.answer ?? null, near: solved && Boolean(did?.near), deadline: did && room.phase === 'question' ? did.deadline : null, ready: ready.includes(me), moment: emoteMoment(room, member), ...mutedView(member, shown) } }),
  };
}
