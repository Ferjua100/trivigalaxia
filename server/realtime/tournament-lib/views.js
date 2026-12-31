// Modo torneo · LO QUE SE ENVÍA (docs/TORNEO.md §8.2 a §8.4), siempre por lista blanca: `tour`, igual para todos; `you`, de cada cual; y la gente.
// Lo que no se puede decir aún va a null o []. No salen nunca los puntos internos, quién ha fallado, las luces de un duelo ajeno ni el orden de
// las copas: aquí no se copia un objeto entero, se escribe campo a campo.
import { FIGURES } from '../../../shared/torneo/figuras.js';
import { S2C } from '../../../shared/torneo/online.js';

const PLAYING = new Set(['duels', 'final', 'galaxy']);
/** Con los equipos de la Copa Galaxia hechos (§24.6). */
const TEAMS = new Set(['teams', 'galaxy']);
const AFTER = new Set(['ceremony', 'finished']);

export function createViews(hub) {
  const { ctx } = hub;
  const ids = (tour, list) => list.filter((id) => tour.people.has(id));

  const packs = (tour) => tour.packs.map(({ id, name, emoji }) => ({ id, name, emoji }));
  function configOf(tour) {
    const { pace, rounds, questions, calm, surprises, cheers, fans, crowd, slowMentions, galaxy } = tour.config;
    return { packs: packs(tour), difficulty: tour.difficulty ?? tour.forecast?.difficulty ?? null, pace, rounds, questions: tour.plan?.questions ?? tour.forecast?.plan.questions ?? questions, calm, surprises, cheers, fans, crowd, slowMentions, ...(galaxy && { galaxy: true }) };
  }

  /** Los puntos que ya se ven de «¿Qué será?», sin orden ni líneas. En la ceremonia los dibuja el cielo. */
  function skyOf(tour) {
    const { lights, shape, order, shown } = tour.sky;
    // en la Copa Galaxia, las que había al empezar: restando dos totales saldría cuántas personas no han acertado
    return { lights: tour.phase === 'galaxy' ? tour.galaxy.sky : lights, points: shape && !AFTER.has(tour.phase) ? order.slice(0, shown).map((i) => FIGURES[shape].points[i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]) : [] };
  }
  /** ¿Se puede decir ya quién ha ganado la copa? En la ceremonia, cuando sale la suya. */
  const cupShown = (tour, cup) => tour.phase === 'finished' || (tour.phase === 'ceremony' && endingCups(tour).some((one) => one.cup === cup));
  const endingCups = (tour) => {
    if (tour.phase === 'finished') return tour.ending.cups;
    return tour.ending.cups.slice(0, Math.max(0, tour.scene.i - tour.scenes.list.indexOf('copa') + 1));
  };
  function duelView(tour, { id, who, cup, passes, over, won, how }) {
    const final = id === 'gf', tell = over && (final ? !AFTER.has(tour.phase) || cupShown(tour, cup) : Boolean(cup));
    return { id, who: ids(tour, who), cup, passes, over: final && AFTER.has(tour.phase) ? tell : over, won: tell ? won : null, how };
  }
  function cupsOf(tour) {
    if (!tour.cups || !['cups', 'fans', 'vs', 'duels', 'recap', 'final', 'ceremony', 'finished'].includes(tour.phase)) return null;
    // la ronda en marcha se ve desde el «VS»; al cerrarse pasa a cupRounds
    const current = tour.step && tour.step.kind !== 'league' && tour.duels.some(({ cup }) => cup) && tour.cupRounds.at(-1)?.name !== tour.step.name
      ? [{ name: tour.step.name, duels: tour.duels.filter(({ cup }) => cup).map((duel) => ({ id: duel.id, cup: duel.cup, who: duel.who, won: duelView(tour, duel).won?.[0] ?? null })) }] : [];
    return tour.cups.map(({ id, who }) => ({
      id, who: ids(tour, who),
      rounds: [...tour.cupRounds, ...current].map(({ name, duels }) => ({ name, duels: duels.filter(({ cup }) => cup === id).map((duel) => ({ id: duel.id, who: ids(tour, duel.who), won: duel.won })) })).filter(({ duels }) => duels.length),
      winner: AFTER.has(tour.phase) && cupShown(tour, id) ? tour.ending.cups.find(({ cup }) => cup === id)?.who ?? null : null,
    }));
  }
  /** Se va rellenando escena a escena. */
  function endingOf(tour) {
    if (!tour.ending || !AFTER.has(tour.phase)) return null;
    const { crowdGoal, shape, stage, lights, colors, stars, mentions, galaxy } = tour.ending, done = tour.phase === 'finished', drawn = done || tour.scene.id !== 'telon';
    return {
      crowdGoal, shape: drawn ? shape : null, stage: drawn ? stage : null, lights, colors: drawn ? colors : [], stars: drawn ? stars.map((who) => ids(tour, who)) : [],
      cups: endingCups(tour).map(({ cup, who, rivals }) => ({ cup, who, rivals: ids(tour, rivals) })), mentions: (done ? mentions : mentions.slice(0, tour.scenes.shown)).map(({ who, id, arg }) => ({ who, id, arg })),
      ...(galaxy && (done || tour.scene.i >= tour.scenes.list.indexOf('galaxia')) && { galaxy: { cup: galaxy.cup, lead: galaxy.lead, instead: galaxy.instead, who: ids(tour, galaxy.who), lights: galaxy.lights, tie: galaxy.tie } }),
    };
  }

  /** Lo que es igual para todo el mundo. */
  function tourOf(tour) {
    const { host, step, leg, paused, restart } = tour, lobby = tour.phase === 'lobby', plan = tour.plan ?? tour.forecast?.plan;
    return {
      code: tour.code, kind: tour.kind, title: tour.config.title, phase: tour.phase, phaseStartedAt: tour.phaseStartedAt, phaseEndsAt: paused ? null : tour.phaseEndsAt, locked: tour.locked,
      leg: { n: leg.n, of: leg.of }, minutes: tour.minutes, paused: paused && { by: paused.by, at: paused.at },
      restart: restart && { back: restart.back.length, expected: restart.expected.length, resumesAt: restart.resumesAt },
      host: tour.kind === 'class' && host ? { name: host.name, here: host.here } : null,
      past: lobby ? tour.pastSkies.map(({ shape, stage, colors, day }) => ({ shape, stage, colors, day })) : [],
      ownLevel: tour.ownLevel, hostId: tour.kind === 'friends' ? tour.hostId : null, config: configOf(tour), plan: plan ? { duels: plan.roundsLeague, cups: plan.cups } : null,
      step: step && { kind: step.kind, n: step.n, of: step.of, name: step.name, special: step.special, draw: step.draw && { cards: step.draw.cards, pick: step.draw.pick } },
      sky: skyOf(tour), duels: tour.phase === 'fans' || TEAMS.has(tour.phase) ? [] : tour.duels.map((duel) => duelView(tour, duel)), cups: cupsOf(tour),
      scene: tour.phase === 'ceremony' ? { ...tour.scene } : null, ending: endingOf(tour),
      // el orden, el de las copas; de cada equipo, sin quien se ha ido
      ...(TEAMS.has(tour.phase) && { galaxy: { teams: tour.galaxy.teams.map(({ cup, lead, instead, crew }) => ({ cup, lead, instead, who: crew.filter((id) => !tour.people.get(id)?.left) })) } }),
    };
  }

  // ───────── lo de cada cual ─────────

  function statusOf(tour, person) {
    if (person.idle) return 'idle';
    const duel = PLAYING.has(tour.phase) ? hub.flow.duelOf(tour, person.id) : null;
    if (duel) return duel.who.includes(person.id) || tour.duels.some(({ who }) => who.includes(person.id)) ? 'duel' : 'crowd';
    if (person.late && !person.done.length && !AFTER.has(tour.phase) && !TEAMS.has(tour.phase)) return 'late';
    return PLAYING.has(tour.phase) ? 'crowd' : 'ready';
  }
  /** Sus sitios en la sala: en la Gran Final, los finalistas y el suyo; en la Copa Galaxia, quienes llevan un equipo y el suyo. */
  function duelFor(tour, person) {
    if (!['vs', 'pick', 'duels', 'final', 'galaxy'].includes(tour.phase)) return null;
    const duel = tour.duels.find(({ who }) => who.includes(person.id)) ?? null, live = PLAYING.has(tour.phase);
    if (live && !hub.flow.duelOf(tour, person.id)) return null;
    const one = duel ?? (live && tour.crowd.includes(person.id) ? tour.duels[0] : null);
    if (!one) return null;
    if (!live) return { id: one.id, code: null, seats: Object.fromEntries(one.who.map((id, i) => [`p${i + 1}`, id])), met: one.met };
    if (!one.code) return null;
    const shown = new Set([...(tour.phase === 'galaxy' ? tour.galaxy.teams.map(({ lead }) => lead) : tour.duels.filter(({ id }) => id === one.id).flatMap(({ who }) => who)), person.id]);
    return { id: one.id, code: one.code, seats: Object.fromEntries(Object.entries(one.seats).filter(([, id]) => shown.has(id))), met: one.met };
  }
  const extraOf = ({ extra }) => (extra ? { id: extra.id, kind: extra.kind, question: extra.question, left: extra.left } : null);
  function fanOf(tour, { fan }) {
    if (!fan) return null;
    return { cup: fan.cup, who: fan.who, right: AFTER.has(tour.phase) && cupShown(tour, fan.cup) ? tour.ending.cups.find(({ cup }) => cup === fan.cup)?.who === fan.who : null };
  }
  function playerView(tour, person) {
    const cup = tour.cups?.find(({ who }) => who.includes(person.id)) ?? null, { phase } = tour;
    const own = phase === 'pick' ? tour.duels.find(({ who }) => who.includes(person.id)) ?? null : null;
    return {
      id: person.id, userId: person.userId, role: 'player', status: statusOf(tour, person), duel: duelFor(tour, person),
      done: person.done.map(({ id, rivals, lights, theirs, won, tie, comeback, special, bridge }) => ({ id, rivals, lights, theirs, won, tie, comeback, special, bridge })),
      sky: person.sky, cup: cup?.id ?? null, alive: Boolean(cup?.alive.includes(person.id)),
      pickFrom: own && tour.packs.filter(({ id }) => tour.offer.includes(id)).map(({ id, name, emoji, colors, style }) => ({ id, name, emoji, colors, style })), picked: phase === 'pick' ? person.picked : null,
      rivalsPicked: own && own.who.filter((id) => id !== person.id && tour.people.get(id)?.picked),            // quién ha elegido ya, nunca qué
      fan: fanOf(tour, person), extra: hub.flow.isFree(tour, person) && (phase === 'duels' || phase === 'recap') ? extraOf(person) : null,
      guess: phase === 'recap' && person.options ? { options: person.options, picked: person.guess } : null, host: null,
      prizes: phase === 'finished' ? tour.prizes?.get(person.id) ?? null : null,
    };
  }
  /** La barra del profe (§6.1): solo a él. */
  function hostView(tour) {
    const { batches = 0, fill = null } = tour.capacity ?? {}, { endsAt, shorterEndsAt } = hub.flow.budget(tour), galaxy = hub.flow.galaxyNow(tour);
    return {
      needsHelp: hub.peopleOf(tour).filter((person) => person.idle && person.here).map(({ id }) => id), endsAt, until: tour.config.until, suggest: tour.suggest, shorterEndsAt,
      batches, fill: tour.phase === 'lobby' ? fill : null, reportId: tour.phase === 'finished' ? tour.reportId ?? null : null, ...(galaxy && { galaxy }),
    };
  }
  const hostYou = (tour, { userId }) => ({
    id: null, userId, role: 'host', status: 'idle', duel: null, done: [], sky: 0, cup: null, alive: false, pickFrom: null, picked: null, rivalsPicked: null, fan: null, extra: null, guess: null, host: hostView(tour), prizes: null });
  const youOf = (tour, member) => (member.role === 'host' ? hostYou(tour, member) : playerView(tour, member));

  /** @param {object} [shared] tourOf(), si se manda a varios a la vez */
  const stateFor = (tour, member, shared = tourOf(tour), seq = hub.nextSeq(tour)) => ({ t: S2C.state, now: ctx.now(), seq, tour: shared, you: youOf(tour, member) });

  /** Quien se ha ido sigue en la lista mientras su nombre salga en algún duelo; sin conexión. */
  const peopleOf = (tour, seq) => ({
    t: S2C.people, seq,
    people: [...tour.people.values()].map(({ id, name, equipped, guest, here, hello, userId }) => ({
      id, name, equipped: { avatar: equipped.avatar, frame: equipped.frame, title: equipped.title, guide: equipped.guide }, guest, here, hello, ...(tour.kind === 'friends' && { userId }),
    })),
  });

  /** Para la pizarra y quien no está en un duelo: cuántas preguntas van, y nunca las luces. Con dos duelos o menos, sin lista. */
  function pulseOf(tour) {
    const list = tour.phase === 'duels' ? tour.duels : [], left = list.filter(({ over }) => !over).length;
    return { sky: tour.sky.lights, left, live: left > 2 ? list.map(({ id, n, over }) => ({ d: id, n, over })) : [] };
  }

  return { tourOf, stateFor, peopleOf, pulseOf, extraOf };
}
