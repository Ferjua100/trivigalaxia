// REST del modo torneo (docs/TORNEO.md §8.6). Lo demás va por el WebSocket.
//   GET /api/tournaments/options?kind=class|friends    lo que hace falta para la pantalla de crear
//   GET /api/tournaments/mine?before=                  «Mi vitrina»: solo la propia. De otra persona, sus copas van en su perfil
import { Router } from 'express';
import { DIFFICULTY_IDS } from '../../shared/constants.js';
import { PACES, TOURNAMENT_CONFIG, TOURNAMENT_MODE, KINDS, minutesOf, pacesOf } from '../../shared/torneo/online.js';
import { plan } from '../../shared/torneo/reglas.js';
import { v } from '../lib/validate.js';
import { assertTeacher, describePacks } from '../realtime/lib/config.js';

/** Con cuánta gente se cuentan los minutos antes de saber quién viene: una clase y una pandilla corrientes. */
const USUAL = Object.freeze({ class: 25, friends: 6 });
/** Para un torneo Normal con ese planeta solo: cinco cortas por ronda y dos de reserva, con las rondas de ese grupo (§5.4). */
const NORMAL = PACES.normal.questions, SPARE = 2, BETWEEN_LEGS_MIN = 3;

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
  /** 'planeta:nivel:cuántas' → ¿bastan? Los del juego no cambian con el servidor en marcha; los de profe se cuentan cada vez. */
  const known = new Map();

  function hasEnough(packId, difficulty, count) {
    const key = `${packId}:${difficulty}:${count}`;
    if (known.has(key)) return known.get(key);
    const enough = questions.pickQuestions({ packIds: [packId], difficulty, count, avoidSeen: false, formats: 0, sounds: false, running: true }).length >= count;
    if (!questions.isProviderPack(packId)) known.set(key, enough);
    return enough;
  }

  router.get('/options', ctx.auth.requireAuth, (req, res) => {
    const kind = v.oneOf(req.query.kind, 'tipo de torneo', KINDS, { field: 'kind', default: 'friends' }), user = users.getById(req.user.id);
    ctx.services.online.assertAllowed(user, 'room');
    if (kind === 'class') assertTeacher(ctx, user.id); else control.assertMode(TOURNAMENT_MODE.id);
    const { roundsLeague, roundsCup } = planFor(kind, 'normal'), count = (roundsLeague + roundsCup) * (NORMAL + SPARE);
    const ids = [...control.activePacks().filter((pack) => access.canPlay(user.id, pack.id)).map(({ id }) => id), ...(customPacks?.listPlayable(user.id) ?? []).filter(Boolean).map(({ id }) => id)];
    res.json({
      packs: describePacks(ctx, ids, user.id).map((pack) => ({ ...pack, enough: Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, hasEnough(pack.id, d, count)])) })),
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
