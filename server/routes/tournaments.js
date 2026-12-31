// REST del modo torneo (docs/TORNEO.md §8.6). Lo demás va por el WebSocket.
//   GET /api/tournaments/options?kind=class|friends    lo que hace falta para la pantalla de crear
//   GET /api/tournaments/mine?before=                  «Mi vitrina»: solo la propia. De otra persona, sus copas van en su perfil
import { Router } from 'express';
import { DIFFICULTY_IDS } from '../../shared/constants.js';
import { PACES, TOURNAMENT_CONFIG, TOURNAMENT_MODE, KINDS, minutesOf, pacesOf } from '../../shared/torneo/online.js';
import { plan, shortsNeeded } from '../../shared/torneo/reglas.js';
import { v } from '../lib/validate.js';
import { assertTeacher, describePacks } from '../realtime/lib/config.js';

/** Con cuánta gente se cuentan los minutos antes de saber quién viene: una clase y una pandilla corrientes. */
const USUAL = Object.freeze({ class: 25, friends: 6 });
const BETWEEN_LEGS_MIN = 3;
/** «Todas las que haya». */
const ALL = 1_000_000;

const planFor = (kind, pace, leg = 1) => plan({ people: USUAL[kind], pace, difficulty: 2, rounds: null, questions: null, calm: false, leg, msLeft: null });
const legMinutes = (kind, pace, leg) => {
  const { roundsLeague, roundsCup, questions } = planFor(kind, pace, leg);
  return minutesOf({ people: USUAL[kind], roundsLeague, roundsCup, questions, friends: kind === 'friends' });
};
/** «Unos N minutos». La Sesión son dos torneos seguidos, con un rato en medio. */
const minutesFor = (kind, pace) => legMinutes(kind, pace, 1) + (PACES[pace].legs ? BETWEEN_LEGS_MIN + legMinutes(kind, pace, 2) : 0);

export default function register(ctx) {
  const router = Router();
  const { access, control, customPacks, questions, tournamentRecords, users } = ctx.services;
  /** 'planeta:nivel:límite' → cuántas cortas hay, con las de relleno. Los del juego solo cambian si el profe toca algo en su Panel; los de profe se cuentan cada vez. */
  const known = new Map();
  let knownOf = 0;

  function shortsOf(packId, difficulty) {
    if (control.version() !== knownOf) { known.clear(); knownOf = control.version(); }
    const fillOnly = control.difficultyLimit(), key = `${packId}:${difficulty}:${fillOnly ?? ''}`;
    if (known.has(key)) return known.get(key);
    const { length } = questions.pickQuestions({ packIds: [packId], difficulty, count: ALL, avoidSeen: false, fill: true, fillOnly, formats: 0, sounds: false, running: true });
    if (!questions.isProviderPack(packId)) known.set(key, length);
    return length;
  }

  router.get('/options', ctx.auth.requireAuth, (req, res) => {
    const kind = v.oneOf(req.query.kind, 'tipo de torneo', KINDS, { field: 'kind', default: 'friends' }), user = users.getById(req.user.id);
    ctx.services.online.assertAllowed(user, 'room');
    if (kind === 'class') assertTeacher(ctx, user.id); else control.assertMode(TOURNAMENT_MODE.id);
    /** `enough`: ¿da ese planeta, él solo, para un torneo Normal con la gente de siempre? */
    const need = shortsNeeded(planFor(kind, 'normal')), byLevel = (fn) => Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, fn(d)]));
    const ids = [...control.activePacks().filter((pack) => access.canPlay(user.id, pack.id)).map(({ id }) => id), ...(customPacks?.listPlayable(user.id) ?? []).filter(Boolean).map(({ id }) => id)];
    res.json({
      packs: describePacks(ctx, ids, user.id).map((pack) => { const shorts = byLevel((d) => shortsOf(pack.id, d)); return { ...pack, shorts, enough: byLevel((d) => shorts[d] >= need) }; }),
      difficulties: DIFFICULTY_IDS.filter((d) => control.isDifficultyOn(d)),
      paces: pacesOf(kind).map((id) => ({ id, minutes: minutesFor(kind, id) })),
      limits: {
        maxPacks: TOURNAMENT_CONFIG.maxPacks, roundsOptions: TOURNAMENT_CONFIG.roundsOptions, questionsOptions: TOURNAMENT_CONFIG.questionsOptions, titleMax: TOURNAMENT_CONFIG.titleMax,
        untilMaxMs: TOURNAMENT_CONFIG.untilMaxMs, minPlayers: TOURNAMENT_MODE.minPlayers, maxPlayers: kind === 'class' ? TOURNAMENT_MODE.classMaxPlayers : TOURNAMENT_MODE.maxPlayers,
      },
    });
  });

  router.get('/mine', ctx.auth.requireAuth, (req, res) => {
    res.json(tournamentRecords.showcase(req.user.id, v.string(req.query.before, 'antes de', { field: 'before', max: 40, default: null })));
  });

  return { path: '/tournaments', router };
}
