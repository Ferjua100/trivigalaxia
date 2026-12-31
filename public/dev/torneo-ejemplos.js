// Modo torneo · MENSAJES DE EJEMPLO, uno de cada clase (docs/TORNEO.md §8). Son la forma EXACTA de lo que manda el servidor: las pantallas, la pizarra
// y los premios se construyen con ellos sin esperar a las demás partes, y tests/unit/torneo-contrato.test.js vigila que cuadren con las constantes de
// shared/torneo/online.js. Nombres inventados. Si cambia un mensaje, se cambia aquí y en el documento.
//
//   import { EXAMPLES, C2S_EXAMPLES } from '/dev/torneo-ejemplos.js';
//   EXAMPLES.player[fase]       `to_state` de quien juega en 4.º B (Pixelina, t1): gana su copa. Hay uno por fase de PHASES
//   EXAMPLES.crowd[fase]        `to_state` de quien ya no opta a copa (Galleta, t4): duelos de luces y grada en la final
//   EXAMPLES.host[fase]         `to_state` de la pizarra y el mando del profe
//   EXAMPLES.scenes[escena]     la ceremonia, escena a escena, vista desde la pizarra: `ending` se va rellenando
//   EXAMPLES.friends[fase]      un torneo de cinco amigos, visto por quien lo creó (t1)
//   EXAMPLES.paused[por]        host | hush | restart                EXAMPLES.back   `to_state` de quien vuelve a mitad de duelo; su `room`, rooms.back
//   EXAMPLES.rooms[momento]     `room` de un duelo (countdown, question, answered, reveal, over, trio, tie, cup, light, away, paused, back…)
//   EXAMPLES.specials[ronda]    `room` de cada ronda sorpresa, a mitad de duelo    EXAMPLES.finals  la Gran Final: finalist | crowd | reveal | tie
//   EXAMPLES.messages[tipo]     uno de cada mensaje `to_…` suelto              EXAMPLES.people, EXAMPLES.peopleFriends   `to_people`
//   EXAMPLES.result             lo que recibe settle() para pagar, con el informe
//   EXAMPLES.galaxy             la Copa Galaxia (§24): `bar[why]` la barra del profe · `states` la espera, quien lleva un equipo por otra persona, la ceremonia y lo que
//                               se lleva cada cual · `rooms[momento]` la sala · `watch` la pizarra · `result` settle(). Los equipos y las preguntas, en player, crowd y host
//   tournamentOf(n)             el mismo torneo de clase con n personas (12 a 40): { people, phases, ending, pulse, final }
import { CUPS, CUP_NAMES, SKY } from '../../shared/torneo/online.js';
import { FIGURES } from '../../shared/torneo/figuras.js';

export const NOW = 1_800_000_000_000;
const DAY = '9 de enero', MIN = 60_000;

/* ------------------------------------------------------------------ */
/* gente y planetas                                                     */
/* ------------------------------------------------------------------ */
const FACES = [['Pixelina', 'kira', 'neon', 'saltalunas', 'cometa'], ['Trasto', 'dino', 'fuego', 'trotaplanetas', 'olmo'], ['Quasar', 'astro', 'cosmico', 'capitan', 'tinta'], ['Galleta', 'capi', 'huellas', 'cadete', 'lumi'],
  ['Nebu', 'zip', 'estrellas', 'trotaplanetas', 'brasa'], ['Mandarina_Lunar', 'lolo', 'primavera', 'comandante', 'suspiro'], ['Zumbo', 'tuerca', 'engranajes', 'capitan', 'tuerca'], ['Brisa', 'nube', 'cielo', 'cadete', 'lumi'],
  ['Tornillo', 'bolt', 'pixel', 'comandante', 'tuerca'], ['Marea', 'gota', 'hielo', 'trotaplanetas', 'tinta'], ['Fósil', 'leon', 'basico', 'cadete', 'olmo'], ['Bruma', 'lunar', 'fuegoazul', 'lumbrera', 'cometa'],
  ['Chispi', 'chispa', 'racha', 'saltalunas', 'brasa'], ['Copito', 'pingu', 'fugaz', 'curioso', 'lumi'], ['Lirio', 'unicornio', 'arcoiris', 'saltalunas', 'suspiro'], ['Rulo', 'pompa', 'bosque', 'cadete', 'olmo'],
  ['Saeta', 'rayo', 'fugaz', 'piloto', 'cometa'], ['Mariposavoladora', 'buho', 'cielo', 'trotaplanetas', 'lumi'], ['Truco', 'mago', 'vialactea', 'estrellafugaz', 'tinta'], ['Pepino', 'croac', 'esmeralda', 'enciclopedia', 'olmo'],
  ['Yuca', 'michi', 'huellas', 'cadete', 'lumi'], ['Tango', 'panda', 'bosque', 'piloto', 'brasa'], ['Umbra', 'ninja', 'boreal', 'saltalunas', 'suspiro'], ['Koala_Veloz', 'koko', 'planetario', 'leyenda', 'tuerca'], ['Zafiro', 'cristal', 'diamante', 'saltalunas', 'tinta']];
const MORE_NAMES = ['Vela', 'Rayuela', 'Limón', 'Tambor', 'Oruga', 'Canela', 'Botón', 'Nube_Rosa', 'Cascabel', 'Mochuelo', 'Pecas', 'Farol', 'Nuez', 'Trébol', 'Regaliz'];
const GUESTS = new Set([3, 8, 13, 18, 23]);      // por su orden: cinco sin cuenta
const personOf = (i, friends) => {
  const [name, avatar, frame, title, guide] = i < FACES.length ? FACES[i] : [MORE_NAMES[i - FACES.length], ...FACES[i - FACES.length].slice(1)], guest = !friends && GUESTS.has(i);
  return { id: `t${i + 1}`, ...(friends && { userId: 101 + i }), name, equipped: guest ? { avatar, frame: 'basico', title: null, guide: 'lumi' } : { avatar, frame, title, guide }, guest, here: i !== 10, hello: i % 5 === 4 ? null : i % 6 };
};
const PLANETS = [['espacio', 'Planeta Cosmos', '🌌', '#B79CFF'], ['animales', 'Planeta Animalia', '🦁', '#80ED99'], ['mates', 'Planeta Númerix', '🔢', '#4CC9F0']];
const packs = PLANETS.map(([id, name, emoji]) => ({ id, name, emoji })), COLORS = PLANETS.map((pack) => pack[3]);

/* ------------------------------------------------------------------ */
/* un torneo de clase entero, jugado de mentira                         */
/* ------------------------------------------------------------------ */
/** Grupos de dos, y uno de tres si son impares; `shift` cambia las parejas. */
function groupsOf(ids, shift = 0) {
  if (ids.length < 2) return [ids];
  const [first, ...rest] = ids, turned = [first, ...rest.map((_, i) => rest[(i + shift) % rest.length])], out = [];
  while (turned.length >= 2) out.push([turned.shift(), turned.pop()]);
  if (turned.length) out.at(-1).push(turned[0]);
  return out;
}
/** De cada duelo sale quien tiene el número más bajo: así Pixelina (t1) gana su copa. */
const best = (ids) => [...ids].sort((a, b) => a.slice(1) - b.slice(1))[0];

export function tournamentOf(count = 25) {
  const ids = Array.from({ length: count }, (_, i) => `t${i + 1}`), figure = FIGURES.ballena.points;
  const people = { t: 'to_people', seq: 31, people: ids.map((_, i) => personOf(i, false)) };
  const league = [0, 1, 2].map((n) => groupsOf(ids, n * 3).map((who, i) => ({ id: `r${n + 1}d${i + 1}`, who, cup: null, passes: who.length === 3 ? 2 : 1 })));
  // las copas: trozos iguales, y dentro, por orden de número
  const names = ['luna', 'cometa', 'estrella'], cups = CUPS.ids.map((id) => ({ id, who: ids.filter((_, i) => names[i % 3] === id) }));
  const rounds = [], alive = new Map(cups.map((cup) => [cup.id, cup.who]));
  for (const [name, r] of [['cuartos', 4], ['semis', 5], ['final', null]]) {
    let d = 0;
    const byCup = cups.map((cup) => { const groups = name === 'final' ? [alive.get(cup.id)] : groupsOf(alive.get(cup.id)); return { id: cup.id, duels: groups.map((who) => ({ id: r ? `r${r}d${++d}` : 'gf', who, won: best(who) })) }; });
    const inCup = new Set(byCup.flatMap(({ duels }) => duels.flatMap(({ who }) => who))), light = r ? groupsOf(ids.filter((id) => !inCup.has(id))).filter((who) => who.length > 1) : [];
    rounds.push({ name, byCup, duels: [...byCup.flatMap(({ id, duels }) => duels.map((duel) => ({ id: duel.id, who: duel.who, cup: id, passes: 1 }))), ...light.map((who) => ({ id: `r${r}d${++d}`, who, cup: null, passes: who.length === 3 ? 2 : 1 }))] });
    for (const { id, duels } of byCup) alive.set(id, duels.map(({ won }) => won));
  }
  /** El cuadro tal y como está con `played` rondas acabadas y, si `open`, la siguiente ya emparejada. */
  const cupsAt = (played, open = true, winner = false) => cups.map(({ id, who }) => ({
    id, who, winner: winner ? alive.get(id)[0] : null,
    rounds: rounds.slice(0, played + (open ? 1 : 0)).map(({ name, byCup }, i) => ({ name, duels: byCup.find((cup) => cup.id === id).duels.map((duel) => ({ ...duel, won: i < played ? duel.won : null })) })),
  }));
  const live = (duels, over = 0) => duels.map((duel, i) => ({ ...duel, over: i < over, won: duel.cup && i < over ? [best(duel.who)] : null, how: null }));
  const finals = cups.map(({ id }) => ({ cup: id, who: rounds[2].byCup.find((cup) => cup.id === id).duels[0].who }));
  const seen = (n) => figure.filter((_, i) => i % 5 < n).slice(0, Math.floor(figure.length * SKY.hintMax)).map(([x, y]) => [x, y]).reverse();
  const step = (kind, n, of, more = {}) => ({ kind, n, of, name: null, special: null, draw: null, ...more });
  const base = {
    code: 'KM7RT', kind: 'class', title: '4.º B', phase: 'lobby', phaseStartedAt: NOW, phaseEndsAt: null, locked: false, leg: { n: 1, of: 1 }, minutes: 19, paused: null, restart: null, host: { name: 'Profe Nuria', here: true }, past: [], ownLevel: false, hostId: null,
    config: { packs, difficulty: 2, pace: 'normal', rounds: null, questions: 5, calm: false, surprises: true, cheers: true, fans: true, crowd: true, slowMentions: true }, plan: { duels: 3, cups: 3 }, step: null, sky: { lights: 0, points: [] }, duels: [], cups: null, scene: null, ending: null,
  };
  const at = (phase, ms, more) => ({ ...base, phase, phaseEndsAt: ms === null ? null : NOW + ms, ...more });
  const eclipse = { special: 'eclipse', draw: { cards: ['dos-rumbos', 'eclipse', 'manos'], pick: 1 } }, semis = step('cup', 2, 3, { name: 'semis' });
  const finalDuels = finals.map(({ cup, who }) => ({ id: 'gf', who, cup, passes: 1, over: false, won: null, how: null }));
  const phases = {
    lobby: at('lobby', null, { past: [{ shape: 'cohete', stage: 2, colors: COLORS, day: '12 de diciembre' }, { shape: 'gato', stage: 3, colors: COLORS.slice(1), day: '28 de noviembre' }] }),
    intro: at('intro', null, {}),
    draw: at('draw', 8_000, { step: step('league', 2, 3, eclipse), sky: { lights: 98, points: seen(1) } }),
    vs: at('vs', 6_000, { step: step('league', 2, 3, eclipse), sky: { lights: 98, points: seen(1) }, duels: live(league[1]) }),
    pick: at('pick', 8_000, { step: step('league', 2, 3, { special: 'dos-rumbos', draw: { cards: ['dos-rumbos', 'eclipse', 'manos'], pick: 0 } }), sky: { lights: 98, points: seen(1) }, duels: live(league[1]) }),
    duels: at('duels', null, { step: step('league', 1, 3), sky: { lights: 62, points: [] }, duels: live(league[0], 4) }),
    recap: at('recap', 10_000, { step: step('league', 2, 3, eclipse), sky: { lights: 197, points: seen(2) }, duels: live(league[1], count) }),
    cups: at('cups', 20_000, { step: step('league', 3, 3, { special: 'puente' }), sky: { lights: 268, points: seen(3) }, cups: cupsAt(0, false) }),
    fans: at('fans', 12_000, { step: step('final', 3, 3, { name: 'final' }), sky: { lights: 402, points: seen(3) }, cups: cupsAt(2) }),
    final: at('final', null, { step: step('final', 3, 3, { name: 'final' }), sky: { lights: 402, points: seen(3) }, duels: finalDuels, cups: cupsAt(2) }),
  };
  const won = finalDuels.map((duel, i) => { const winner = best(duel.who); return { ...duel, over: true, won: [winner], how: Object.fromEntries(duel.who.map((id) => [id, id === winner ? ['comeback', 'tie', 'all-lights'][i] : 'steady'])) }; });
  const stars = figure.map(() => []);
  ids.forEach((id, n) => stars[(n * 7) % figure.length].push(id));
  const ending = { crowdGoal: true, shape: 'ballena', stage: 2, lights: 478, colors: COLORS, stars, cups: finals.map(({ cup, who }) => ({ cup, who: best(who), rivals: who.filter((id) => id !== best(who)) })), mentions: mentionsOf(ids) };
  phases.ceremony = at('ceremony', 22_000, { step: phases.final.step, sky: { lights: 478, points: [] }, duels: won, cups: cupsAt(3, false, true), scene: { id: 'aplauso', i: 14, of: 15, page: 0 }, ending });
  phases.finished = { ...phases.ceremony, phase: 'finished', phaseEndsAt: NOW + 10 * MIN, scene: null };
  /** Semifinales: copas y duelos de luces a la vez. */
  phases.semis = at('duels', null, { step: semis, sky: { lights: 341, points: seen(3) }, duels: live(rounds[1].duels, 2), cups: cupsAt(1) });
  phases['cup-recap'] = at('recap', 10_000, { step: semis, sky: { lights: 402, points: seen(3) }, duels: live(rounds[1].duels, count), cups: cupsAt(2, false) });
  phases['final-vs'] = { ...phases.final, phase: 'vs', phaseEndsAt: NOW + 10_000 };
  /** Con la Copa Galaxia: quien gana cada copa lleva un equipo, y ganan Trasto y el suyo. `galaxy` solo está en sus dos fases, y en `ending` desde su escena. */
  const champs = finals.map(({ cup, who }) => ({ cup, lead: best(who) })), others = ids.filter((id) => !champs.some(({ lead }) => lead === id));
  const teams = champs.map((one, n) => ({ ...one, instead: null, who: others.filter((_, i) => i % champs.length === n) })), withGalaxy = { minutes: 22, config: { ...base.config, galaxy: true } };
  phases.teams = at('teams', 15_000, { ...withGalaxy, step: phases.final.step, sky: { lights: 452, points: seen(3) }, galaxy: { teams } });
  phases.galaxy = { ...phases.teams, phase: 'galaxy', phaseEndsAt: null };
  phases['ceremony-galaxy'] = { ...phases.ceremony, ...withGalaxy, sky: { lights: 519, points: [] }, scene: { id: 'aplauso', i: 15, of: 16, page: 0 }, ending: { ...ending, lights: 519, galaxy: { ...teams[0], lights: 9, tie: false } } };
  phases['finished-galaxy'] = { ...phases['ceremony-galaxy'], phase: 'finished', phaseEndsAt: NOW + 10 * MIN, scene: null };
  return { people, phases, ending, finals, teams, withGalaxy, league, rounds, pulse: { t: 'to_pulse', seq: 52, sky: 62, left: league[0].length - 4, live: league[0].map(({ id }, i) => ({ d: id, n: 1 + (i % 5), over: i < 4 })) } };
}

/** Una por persona y ninguna repetida. */
function mentionsOf(ids) {
  const plain = ['remontada', 'todas', 'desempate', 'racha', 'segunda', 'cuerda', 'manos', 'calma', 'rayo', 'mas', 'grada', 'siempre', 'primera', 'ultima'].map((id) => [id, null]);
  const rest = [...PLANETS.map(([id]) => ['planeta', id]), ...[100, 200, 300, 400].map((n) => ['luz', n]), ['puente', 't8'], ['igualado', 't3'], ['duelo', 't12'], ['duelo', 't6'], ...ids.slice(25).map((id) => ['duelo', id])];
  return ids.map((who, i) => { const [id, arg] = [...plain, ...rest][i]; return { who, id, arg }; });
}

/* ------------------------------------------------------------------ */
/* lo de cada cual: `you`                                               */
/* ------------------------------------------------------------------ */
const CLASS = tournamentOf(25), { phases, ending, finals, teams: TEAMS, withGalaxy } = CLASS;
const options = PLANETS.map(([id, name, emoji, color]) => ({ id, name, emoji, colors: [color, '#1B2050'], style: 'rings' })), duelOf = (tour, id) => tour.duels.find(({ who }) => who.includes(id));
const seatsOf = (who) => Object.fromEntries(who.map((id, i) => [`p${i + 1}`, id]));
const ownDuel = (tour, id, met = false) => { const duel = duelOf(tour, id); return duel ? { id: duel.id, code: 'QF7KM', seats: seatsOf(duel.who), met } : null; };
const YOU = { id: 't1', userId: 101, role: 'player', status: 'ready', duel: null, done: [], sky: 0, cup: null, alive: false, pickFrom: null, picked: null, rivalsPicked: null, fan: null, extra: null, guess: null, host: null, prizes: null };
const you = (more) => ({ ...YOU, ...more });
const done = (id, rivals, lights, theirs, won, more = {}) => ({ id, rivals, lights, theirs, won, tie: false, comeback: false, special: null, bridge: null, ...more });
const rivalsOf = (duels, id) => { const duel = duels.find(({ who }) => who.includes(id)); return [duel.id, duel.who.filter((other) => other !== id)]; };
const { league, rounds } = CLASS;
const MINE = [done(...rivalsOf(league[0], 't1'), 4, [3], true, { comeback: true }), done(...rivalsOf(league[1], 't1'), 3, [5], false, { special: 'eclipse' }), done(...rivalsOf(league[2], 't1'), 4, [3], true, { special: 'puente', bridge: { planks: 7, goal: 6 } }),
  done(...rivalsOf(rounds[0].duels, 't1'), 5, rivalsOf(rounds[0].duels, 't1')[1].map(() => 4), true), done(...rivalsOf(rounds[1].duels, 't1'), 4, [4], true, { tie: true }), done('gf', finals.find(({ cup }) => cup === 'luna').who.filter((id) => id !== 't1'), 5, [4], true, { comeback: true })];
const HERS = [done(...rivalsOf(league[0], 't4'), 2, [4], false), done(...rivalsOf(league[1], 't4'), 4, [2], true, { special: 'eclipse' }), done(...rivalsOf(league[2], 't4'), 3, [4], true, { special: 'puente', bridge: { planks: 7, goal: 6 } }),
  done(...rivalsOf(rounds[0].duels, 't4'), 3, [4], false), done(...rivalsOf(rounds[1].duels, 't4'), 5, [3], true)];
const sky = (list) => list.reduce((n, { lights }) => n + lights, 0);
const GUESS = { options: ['gato', 'ballena', 'velero', 'seta'], picked: null };

/* ------------------------------------------------------------------ */
/* preguntas                                                            */
/* ------------------------------------------------------------------ */
const Q = (id, packId, t, q, more = {}) => ({ id, packId, d: 2, t, q, options: null, image: null, optionImages: null, map: null, sound: null, ...more });
const QUESTIONS = {
  pulpo: Q('animales-2-041', 'animales', 'multiple', '¿Cuántos corazones tiene un pulpo?', { options: ['Uno', 'Dos', 'Tres', 'Ocho'] }),
  marte: Q('espacio-2-018', 'espacio', 'multiple', '¿Qué planeta se ve de color rojizo por el óxido de su suelo?', { options: ['Marte', 'Venus', 'Neptuno', 'Saturno'] }),
  ballena: Q('animales-1-087', 'animales', 'truefalse', 'Las ballenas respiran por las branquias, como los peces.'),
  ordena: Q('espacio-2-215', 'espacio', 'order', 'Ordena de más cerca a más lejos del Sol', { items: ['Tierra', 'Mercurio', 'Júpiter', 'Marte'] }),
  paga: Q('mates-2-311', 'mates', 'multiple', '¿Cuánto es la mitad de 3 euros?', { options: ['1 euro', '1 euro y 50 céntimos', '2 euros', '1 euro y 20 céntimos'] }),
};
const SOLUTIONS = {
  pulpo: { correctAnswer: 2, texts: null, explanation: 'El pulpo tiene tres corazones: dos mueven la sangre por las branquias y otro, por el resto del cuerpo.', say: null },
  marte: { correctAnswer: 0, texts: null, explanation: 'El suelo de Marte tiene mucho hierro oxidado, como un clavo viejo. Por eso se ve rojizo.', say: null },
  ballena: { correctAnswer: false, texts: null, explanation: 'Las ballenas son mamíferos: suben a la superficie a respirar aire con sus pulmones.', say: null },
};
const EXTRA = { id: 'x3', kind: 'retry', question: QUESTIONS.marte, left: 2 }, HUNT = { id: 'x9', kind: 'hunt', question: QUESTIONS.paga, left: 3 };

/* ------------------------------------------------------------------ */
/* to_state                                                             */
/* ------------------------------------------------------------------ */
const state = (tour, mine, more = {}) => ({ t: 'to_state', now: NOW, seq: 40, tour, you: mine, ...more });
const prizes = (id, more) => ({
  coins: 0, xp: 0, finish: true, reason: null, cup: null, cupPaid: false, cupReason: null,
  stamp: { shape: ending.shape, stage: ending.stage, colors: ending.colors, lights: ending.lights, mention: (({ id: mention, arg }) => ({ id: mention, arg }))(ending.mentions.find(({ who }) => who === id)), seal: false, star: ending.stars.findIndex((who) => who.includes(id)) },
  home: { duels: 6, lights: 25, shape: ending.shape, learned: SOLUTIONS.pulpo.explanation, ask: QUESTIONS.marte.q }, events: null, wallet: null, ...more,
});
const EVENTS = { coins: 101, gems: 0, xp: 270, levelUps: [], powerups: {}, chests: [], items: [], packs: [], achievements: [], missions: [] }, WALLET = { coins: 1284, gems: 12, xp: 5210, level: 23, xpIntoLevel: 210, xpForNext: 650 };
const FAN = { cup: 'luna', who: 't1', right: null };

const player = {
  lobby: state(phases.lobby, you({})),
  intro: state(phases.intro, you({})),
  draw: state(phases.draw, you({ done: MINE.slice(0, 1), sky: 4 })),
  vs: state(phases.vs, you({ done: MINE.slice(0, 1), sky: 4, duel: { ...ownDuel(phases.vs, 't1'), code: null } })),
  pick: state(phases.pick, you({ done: MINE.slice(0, 1), sky: 4, duel: { ...ownDuel(phases.pick, 't1'), code: null }, pickFrom: options, rivalsPicked: [] })),
  duels: state(phases.duels, you({ status: 'duel', duel: ownDuel({ duels: phases.duels.duels }, 't1') })),
  recap: state(phases.recap, you({ done: MINE.slice(0, 2), sky: 7, guess: GUESS, extra: EXTRA })),
  cups: state(phases.cups, you({ done: MINE.slice(0, 3), sky: 11, cup: 'luna', alive: true })),
  fans: state(phases.fans, you({ done: MINE.slice(0, 5), sky: 20, cup: 'luna', alive: true })),
  final: state(phases.final, you({ status: 'duel', done: MINE.slice(0, 5), sky: 20, cup: 'luna', alive: true, duel: ownDuel({ duels: [{ id: 'gf', who: finals.flatMap(({ who }) => who) }] }, 't1') })),
  teams: state(phases.teams, you({ done: MINE, sky: 25, cup: 'luna', alive: true })),
  galaxy: state(phases.galaxy, you({ status: 'duel', done: MINE, sky: 25, cup: 'luna', alive: true, duel: { id: 'cg', code: 'QF7KM', seats: seatsOf(TEAMS.map(({ lead }) => lead)), met: false } })),
  ceremony: state(phases.ceremony, you({ done: MINE, sky: 25, cup: 'luna', alive: true })),
  finished: state(phases.finished, you({ done: MINE, sky: 25, cup: 'luna', alive: true, prizes: prizes('t1', { coins: 101, xp: 270, cup: 'luna', cupPaid: true, events: EVENTS, wallet: WALLET }) })),
};
const other = (more) => you({ id: 't4', userId: null, cup: 'luna', ...more });
const crowd = {
  semis: state(phases.semis, other({ status: 'duel', done: HERS.slice(0, 4), sky: 12, duel: ownDuel(phases.semis, 't4') })),
  duels: state(phases.semis, other({ status: 'crowd', done: HERS, sky: 17, extra: HUNT })),
  recap: state(phases['cup-recap'], other({ done: HERS, sky: 17, guess: { ...GUESS, picked: 'ballena' } })),
  fans: state(phases.fans, other({ done: HERS, sky: 17, fan: null })),
  vs: state(phases['final-vs'], other({ done: HERS, sky: 17, fan: FAN })),
  final: state(phases.final, other({ status: 'crowd', done: HERS, sky: 17, fan: FAN, duel: { id: 'gf', code: 'QF7KM', seats: seatsOf([...finals.flatMap(({ who }) => who), 't4']), met: false } })),
  teams: state(phases.teams, other({ done: HERS, sky: 21, fan: FAN })),
  galaxy: state(phases.galaxy, other({ status: 'duel', done: HERS, sky: 21, fan: FAN, duel: { id: 'cg', code: 'QF7KM', seats: seatsOf([...TEAMS.map(({ lead }) => lead), 't4']), met: false } })),
  ceremony: state(phases.ceremony, other({ done: HERS, sky: 21, fan: { ...FAN, right: true } })),
  finished: state(phases.finished, other({ done: HERS, sky: 21, fan: { ...FAN, right: true }, prizes: prizes('t4', { finish: false, reason: 'guest', home: { duels: 5, lights: 21, shape: 'ballena', learned: SOLUTIONS.marte.explanation, ask: QUESTIONS.pulpo.q } }) })),
};
const teacher = (more) => you({ id: null, userId: 90, role: 'host', status: 'idle', host: { needsHelp: [], endsAt: NOW + 17 * MIN, until: null, suggest: null, shorterEndsAt: null, batches: 3, fill: null, reportId: null, ...more } });
const host = Object.fromEntries(['lobby', 'intro', 'draw', 'vs', 'pick', 'duels', 'recap', 'cups', 'fans', 'final', 'teams', 'galaxy', 'ceremony', 'finished'].map((phase) => [phase, state(phases[phase], teacher({
  lobby: { fill: 3 }, duels: { needsHelp: ['t7', 't19'] }, recap: { until: NOW + 15 * MIN, suggest: 'shorter', shorterEndsAt: NOW + 14 * MIN }, finished: { reportId: 12, endsAt: null },
}[phase]))]));

/** Lo que se sabe en cada escena de la ceremonia: nada antes de su hora. */
const endingAt = { crowdGoal: true, shape: null, stage: null, lights: ending.lights, colors: [], stars: [], cups: [], mentions: [] }, drawn = { ...ending, cups: [], mentions: [] };
const scene = (id, i, ms, more, page = 0) => state({ ...phases.ceremony, phaseEndsAt: NOW + ms, cups: phases.fans.cups, duels: phases.final.duels, scene: { id, i, of: 15, page }, ending: more }, teacher({ endsAt: NOW + 2 * MIN }));
const scenes = {
  telon: scene('telon', 0, 8_000, endingAt),
  cielo: scene('cielo', 1, 22_000, drawn),
  copa: scene('copa', 2, 15_000, { ...drawn, cups: ending.cups.slice(0, 1) }),
  galaxia: state({ ...phases['ceremony-galaxy'], phaseEndsAt: NOW + 15_000, scene: { id: 'galaxia', i: 5, of: 16, page: 0 }, ending: { ...phases['ceremony-galaxy'].ending, mentions: [] } }, teacher({ endsAt: NOW + 2 * MIN })),
  momentos: scene('momentos', 5, 6_000, { ...drawn, cups: ending.cups, mentions: ending.mentions.slice(0, 3) }),
  aplauso: host.ceremony,
};

/* ------------------------------------------------------------------ */
/* entre amigos                                                         */
/* ------------------------------------------------------------------ */
const FRIENDS = ['t1', 't2', 't3', 't4', 't5'], pals = { t: 'to_people', seq: 12, people: FRIENDS.map((_, i) => ({ ...personOf(i, true), here: true })) };
const small = (phase, ms, more = {}) => ({ ...phases.lobby, code: 'PN4XA', kind: 'friends', title: '', phase, phaseEndsAt: ms === null ? null : NOW + ms, host: null, hostId: 't1', past: [], ownLevel: true, minutes: 14, config: { ...phases.lobby.config, difficulty: 1 }, plan: { duels: 3, cups: 1 }, ...more });
const trio = [{ id: 'r1d1', who: ['t1', 't5'], cup: null, passes: 1, over: false, won: null, how: null }, { id: 'r1d2', who: ['t2', 't4', 't3'], cup: null, passes: 2, over: false, won: null, how: null }], lone = { kind: 'league', n: 1, of: 3, name: null, special: null, draw: null };
const friendsEnding = { ...ending, crowdGoal: false, lights: 96, stage: 3, shape: 'velero', stars: FIGURES.velero.points.map((_, i) => (i % 5 === 0 ? [`t${i / 5 + 1}`] : [])), cups: [{ cup: 'cometa', who: 't2', rivals: ['t1'] }], mentions: mentionsOf(FRIENDS) };
const oneCup = [{ id: 'cometa', who: FRIENDS, rounds: [{ name: 'semis', duels: [{ id: 'r4d1', who: ['t1', 't4', 't5'], won: 't1' }, { id: 'r4d2', who: ['t2', 't3'], won: 't2' }] }, { name: 'final', duels: [{ id: 'gf', who: ['t1', 't2'], won: 't2' }] }], winner: 't2' }];
const friendsDone = [done('r1d1', ['t5'], 3, [3], true, { tie: true }), done('r2d1', ['t2'], 2, [4], false), done('r3d1', ['t3', 't4'], 5, [4, 3], true, { special: 'puente', bridge: { planks: 12, goal: 9 } }), done('r4d1', ['t4', 't5'], 4, [2, 3], true), done('gf', ['t2'], 4, [5], false)];
const friends = {
  lobby: state(small('lobby', null), you({})),
  duels: state(small('duels', null, { step: lone, duels: trio }), you({ status: 'duel', duel: ownDuel({ duels: trio }, 't1') })),
  finished: state(small('finished', 10 * MIN, { step: { ...lone, kind: 'final', n: 2, of: 2, name: 'final' }, sky: { lights: 96, points: [] }, cups: oneCup, ending: friendsEnding }), you({
    done: friendsDone, sky: 18, cup: 'cometa', alive: true, prizes: prizes('t1', { coins: 68, xp: 152, reason: null, stamp: { shape: 'velero', stage: 3, colors: COLORS, lights: 96, mention: { id: 'remontada', arg: null }, seal: true, star: 0 }, home: { duels: 5, lights: 18, shape: 'velero', learned: SOLUTIONS.ballena.explanation, ask: QUESTIONS.pulpo.q }, events: EVENTS, wallet: WALLET }) })),
};

/* ------------------------------------------------------------------ */
/* `room`: los duelos                                                   */
/* ------------------------------------------------------------------ */
const FACE = new Map(CLASS.people.people.map((person) => [person.id, person])), BLANK = { id: null, answered: false, answer: null, near: false, deadline: null, ready: false, moment: {} };
/** Su momento, para los emotes: con la solución, calma para quien acierta si falla alguien; donde no se dice quién falla y en la última, siempre (docs/EMOTES.md §8). */
const momentAt = ({ special, finals, teams }, n, total, others) => (special === 'eclipse' || finals || teams || n === total - 1 || others.some((own) => own[n] === 0) ? { calma: true } : {});
/** Una sala de duelo a mitad de la pregunta `n` (desde 0). `who`: quiénes, en orden de asiento; `marks`: sus luces. */
function duelRoom({ who = ['t1', 't25'], marks = [[1, 0], [1, 1]], n = 2, total = 5, q = 'pulpo', phase = 'question', answered = [], mine = null, right = true, paused = null, member = 'p1', emotes = false, away = [], ready = [], duel = {} }) {
  const seat = who.map((_, i) => `p${i + 1}`), ms = { countdown: 3_000, question: 20_000, reveal: 7_000, finished: 0 }[phase], shown = phase === 'question' || phase === 'reveal', ticking = !paused && phase !== 'finished', lit = Object.fromEntries(seat.map((id, i) => [id, marks[i] ?? []]));
  const lights = Object.fromEntries(seat.map((id) => [id, lit[id].slice(0, total).reduce((sum, on, i) => sum + (on ? (i === total - 1 ? 2 : 1) : 0), 0)]));
  return {
    t: 'room',
    room: {
      code: 'QF7KM', mode: 'duel', tournament: 'KM7RT', phase, phaseStartedAt: NOW, phaseEndsAt: ticking ? NOW + ms : null, phaseDurationMs: ms, paused: Boolean(paused), pausedReason: paused, pauseRemainingMs: paused ? 12_400 : null, restart: paused === 'server_restarted', config: { seconds: 20, emotes }, preload: [],
      round: shown ? { index: n, total, question: QUESTIONS[q], answeredIds: answered, ...(phase === 'reveal' && SOLUTIONS[q]) } : null,
      players: who.map((id, i) => ({ id: seat[i], name: FACE.get(id).name, equipped: FACE.get(id).equipped, connected: !away.includes(seat[i]), answered: shown && answered.includes(seat[i]) })),
      results: phase === 'reveal' && member ? [{ id: member, correct: right, answer: mine }] : [],
      duel: { id: 'r1d1', rule: 'league', special: null, passes: who.length === 3 ? 2 : 1, questions: 5, lights, marks: lit, ready, tie: null, waiting: [], away, owners: null, bridge: null, finals: null, crowd: null, won: null, ...duel },
    },
    ...(member && { you: { ...BLANK, id: member, answered: answered.includes(member), answer: answered.includes(member) ? mine : null, deadline: shown && ticking && phase === 'question' ? NOW + ms : null, ready: ready.includes(member), ...(phase === 'reveal' && right && { moment: momentAt(duel, n, total, marks.filter((_, i) => seat[i] !== member)) }) } }),
  };
}
const three = { who: ['t2', 't14', 't13'], marks: [[1, 0], [1, 1], [0, 1]] }, tie = { n: 1, who: ['p1', 'p2'] };
const rooms = {
  countdown: duelRoom({ phase: 'countdown', marks: [[], []], n: 0 }),
  question: duelRoom({}),
  answered: duelRoom({ answered: ['p1'], mine: 2 }),
  reveal: duelRoom({ phase: 'reveal', answered: ['p1', 'p2'], mine: 2, marks: [[1, 0, 1], [1, 1, 1]], ready: ['p2'] }),
  missed: duelRoom({ phase: 'reveal', q: 'marte', answered: ['p1', 'p2'], mine: 1, right: false, marks: [[1, 0, 0], [1, 1, 1]] }),
  long: duelRoom({ q: 'ordena' }),
  last: duelRoom({ n: 4, q: 'marte', marks: [[1, 0, 1, 1], [1, 1, 1, 0]] }),
  over: duelRoom({ phase: 'finished', n: 4, marks: [[1, 0, 1, 1, 1], [1, 1, 1, 0, 0]], duel: { won: ['p1'] } }),
  trio: duelRoom(three),
  tie: duelRoom({ n: 5, total: 5, q: 'ballena', marks: [[1, 0, 1, 1, 0], [1, 1, 1, 0, 0]], duel: { tie } }),
  cup: duelRoom({ who: ['t1', 't13'], duel: { id: 'r5d5', rule: 'cup' } }),
  light: duelRoom({ who: ['t4', 't25'], duel: { id: 'r5d8', rule: 'light' } }),
  waiting: duelRoom({ answered: ['p2'], duel: { waiting: ['p1'] } }),
  away: duelRoom({ away: ['p2'] }),
  paused: duelRoom({ paused: 'host' }),
  restarted: duelRoom({ paused: 'server_restarted' }),
  back: duelRoom({ answered: ['p2'] }),
  friends: duelRoom({ who: ['t1', 't5'], emotes: true }),
};
const specials = {
  'dos-rumbos': duelRoom({ n: 1, q: 'marte', marks: [[1], [0]], duel: { id: 'r2d1', special: 'dos-rumbos', owners: ['p1', 'p2', 'p1', 'p2', null] } }),
  eclipse: { ...duelRoom({ marks: [[1, 0]], duel: { id: 'r2d1', special: 'eclipse' } }) },
  manos: duelRoom({ n: 1, q: 'ordena', marks: [[1], [0]], duel: { id: 'r2d1', special: 'manos' } }),
  puente: duelRoom({ marks: [[1, 1], [1, 0]], duel: { id: 'r3d1', special: 'puente', bridge: { planks: 3, goal: 6 } } }),
};
// En Eclipse solo viaja lo de quien mira.
Object.assign(specials.eclipse.room.duel, { lights: { p1: 1 }, marks: { p1: [1, 0] } });

/* La Gran Final: juega toda la clase, pero cada mensaje lleva solo a finalistas y a quien mira. */
const finalSeats = finals.flatMap(({ who }) => who), finalOf = (more) => duelRoom({ who: finalSeats, marks: finalSeats.map((_, i) => [1, i % 2, 1]), n: 3, q: 'marte', ...more, duel: {
  id: 'gf', rule: 'final', finals: finals.map(({ cup, who }) => ({ cup, who: who.map((id) => `p${finalSeats.indexOf(id) + 1}`) })), ...more.duel } });
/** Como la ve alguien de la grada (Galleta): los finalistas y su propio asiento. */
const asCrowd = (more) => { const p = `p${finalSeats.length + 1}`, msg = finalOf({ who: [...finalSeats, 't4'], marks: [...finalSeats.map((_, i) => [1, i % 2, 1]), [1, 1, 0]], member: p, ...more }); return msg; };
const CROWD_LIGHTS = { lights: 36, bar: 0.8 };
const finalRooms = {
  finalist: finalOf({}),
  crowd: asCrowd({}),
  reveal: asCrowd({ phase: 'reveal', answered: finalSeats.map((_, i) => `p${i + 1}`), mine: 0, marks: [...finalSeats.map((_, i) => [1, i % 2, 1, 1]), [1, 1, 0, 1]], duel: { crowd: CROWD_LIGHTS } }),
  tie: finalOf({ n: 5, q: 'ballena', marks: finalSeats.map(() => [1, 0, 1, 1, 0]), duel: { tie: { n: 1, who: ['p1', 'p2'] } } }),
};
/** La vista de quien no contesta: sin `you`, y de las opciones, solo el texto. */
const watched = (msg, seats = finalSeats.length) => { const { room } = structuredClone(msg); room.results = []; room.players = room.players.slice(0, seats); for (const key of ['lights', 'marks']) room.duel[key] = Object.fromEntries(room.players.map(({ id }) => [id, room.duel[key][id]])); return { t: 'to_watch', room }; };

/* ------------------------------------------------------------------ */
/* la Copa Galaxia (§24)                                                */
/* ------------------------------------------------------------------ */
/* Contesta toda la clase, y cada mensaje lleva solo a quienes llevan los equipos y a quien mira. De cada equipo, sus dos filas de luces. */
const LEADS = TEAMS.map(({ lead }) => lead), teamOf = (id) => TEAMS.find(({ lead, who }) => lead === id || who.includes(id));
const LIT = { cometa: [[1, 1, 0, 1, 1], [1, 0, 1, 1, 1]], estrella: [[1, 0, 1, 1, 0], [1, 1, 1, 1, 1]], luna: [[0, 1, 1, 1, 1], [1, 1, 0, 0, 1]] }, LEVEL = { ...LIT, cometa: [LIT.cometa[0], [1, 1, 1, 1, 0]], luna: [LIT.luna[0], [1, 1, 0, 0, 0]] };      // 10, 9 y 9 luces; con LEVEL, 9, 9 y 7
/** La sala vista por `as`, con `closed` preguntas cerradas. */
function galaxyRoom({ as = 't4', closed = 3, lit = LIT, duel = {}, ...more } = {}) {
  const who = LEADS.includes(as) ? LEADS : [...LEADS, as], rows = Object.entries(lit).map(([cup, [lead, crew]], i) => ({ cup, lead: `p${i + 1}`, marks: { lead: lead.slice(0, closed), crew: crew.slice(0, closed) } }));
  return duelRoom({ who, marks: who.map((id, i) => rows[i]?.marks.lead ?? [1, 0, 1, as === 't4' ? 1 : 0, 1].slice(0, closed)), n: Math.min(closed, 4), q: 'marte', member: `p${who.indexOf(as) + 1}`, ...more, duel: { id: 'cg', rule: 'galaxy', passes: 1, teams: rows, team: teamOf(as).cup, ...duel } });
}
const EVERY = LEADS.map((_, i) => `p${i + 1}`), DRAW = { n: 1, who: ['p1', 'p2'] };
const galaxyRooms = {
  countdown: galaxyRoom({ phase: 'countdown', closed: 0 }),
  lead: galaxyRoom({ as: 't1' }),
  crew: galaxyRoom(),
  answered: galaxyRoom({ answered: ['p1', 'p4'], mine: 0 }),
  away: galaxyRoom({ away: ['p2'], duel: { waiting: ['p2'] } }),      // ya no cuenta: su luz va con la del equipo (§24.4)
  dropped: galaxyRoom({ away: ['p2'] }),                                 // acaba de caerse: esta pregunta aún le cuenta
  reveal: galaxyRoom({ phase: 'reveal', closed: 4, n: 3, answered: [...EVERY, 'p4'], mine: 0 }),
  missed: galaxyRoom({ as: 't6', phase: 'reveal', closed: 4, n: 3, answered: [...EVERY, 'p4'], mine: 1, right: false }),
  last: galaxyRoom({ closed: 4, q: 'pulpo' }),
  tie: galaxyRoom({ as: 't2', closed: 5, lit: LEVEL, n: 5, q: 'ballena', duel: { tie: DRAW } }),
  'tie-watch': galaxyRoom({ closed: 5, lit: LEVEL, n: 5, q: 'ballena', duel: { tie: DRAW } }),
  over: galaxyRoom({ phase: 'finished', closed: 5, n: 4, duel: { won: ['p1'] } }),
};
galaxyRooms['tie-watch'].you.deadline = null;      // esa pregunta no es suya: mira (§24.5)
const galaxyWatch = watched(galaxyRooms.reveal, LEADS.length);
galaxyWatch.room.duel.team = null;

/** Lo que se lleva alguien de 4.º B con la Copa Galaxia jugada. `galaxy`, solo en el equipo que la gana. */
const endOf = (id, more, extra = {}) => { const { prizes: won, ...rest } = more; return state(phases['finished-galaxy'], you({ id, userId: 100 + Number(id.slice(1)), done: { t1: MINE, t4: HERS }[id] ?? [], sky: 29, cup: 'luna', ...rest, prizes: { ...prizes(id, { coins: 74, xp: 300, events: EVENTS, wallet: WALLET, ...won }), ...extra } })); };
const rival = finals.find(({ cup }) => cup === 'luna').who.find((id) => id !== 't1'), swapped = { ...phases.teams, galaxy: { teams: TEAMS.map((team) => (team.lead === 't1' ? { ...team, lead: rival, instead: 't1', who: team.who.filter((id) => id !== rival) } : { ...team, who: team.who.filter((id) => id !== rival) })) } };
const bar = Object.fromEntries(['on', 'part', 'skip', 'people', 'cups', 'time'].map((why) => [why, state({ ...phases.recap, ...withGalaxy, ...(why === 'part' && { leg: { n: 1, of: 2 } }) }, teacher({ galaxy: why, until: why === 'time' ? NOW + 15 * MIN : null }))]));
bar.after = state({ ...phases.ceremony, config: withGalaxy.config }, teacher({ galaxy: 'time', endsAt: NOW + MIN, until: NOW + 2 * MIN }));      // no se ha jugado: la razón sigue en la barra durante la ceremonia
const galaxy = {
  bar, rooms: galaxyRooms, watch: galaxyWatch,
  states: {
    lobby: state({ ...phases.lobby, ...withGalaxy }, teacher({ galaxy: 'on' })),
    instead: state(swapped, teacher()), 'instead-lead': state(swapped, you({ id: rival, userId: null, cup: 'luna', alive: false })),
    ceremony: state(phases['ceremony-galaxy'], other({ done: HERS, sky: 25 })),
    lead: endOf('t2', { cup: 'cometa', alive: true, prizes: { coins: 134, cup: 'cometa', cupPaid: true } }, { galaxy: { lead: true, coins: 20, reason: null } }),
    crew: endOf('t7', { prizes: { coins: 94 } }, { galaxy: { lead: false, coins: 20, reason: null } }),
    capped: endOf('t7', {}, { galaxy: { lead: false, coins: 0, reason: 'day-cap' } }),
    few: endOf('t7', {}, { galaxy: { lead: false, coins: 0, reason: 'few-answers' } }),
    guest: endOf('t4', { userId: null, prizes: { coins: 0, xp: 0, finish: false, reason: 'guest', events: null, wallet: null } }, { galaxy: { lead: false, coins: 0, reason: 'guest' } }),
    others: endOf('t1', { alive: true, prizes: { coins: 114, cup: 'luna', cupPaid: true } }),
  },
};

/* ------------------------------------------------------------------ */
/* lo demás                                                             */
/* ------------------------------------------------------------------ */
const INVITE = 'a1b2c3d4e5f60718';        // como los de «El Gran Viaje» (bd_invite…)
const messages = {
  to_session: { t: 'to_session', on: true, canCreate: true, canClass: false, room: { code: 'KM7RT', kind: 'class', phase: 'duels', role: 'player', here: false }, invites: [] },
  to_people: CLASS.people, to_state: player.duels, to_ok: { t: 'to_ok', rid: 't14' },
  to_extra: { t: 'to_extra', id: 'x3', kind: 'retry', correct: true, reveal: SOLUTIONS.marte, next: { id: 'x4', kind: 'retry', question: QUESTIONS.pulpo, left: 1 } },
  to_pulse: CLASS.pulse, to_moment: { t: 'to_moment', kind: 'comeback', who: ['t9'], n: null }, to_cheers: { t: 'to_cheers', items: [0, 0, 5], n: 3 }, to_watch: watched(finalRooms.reveal),
  to_left: { t: 'to_left', code: 'KM7RT', reason: 'replaced' }, to_kicked: { t: 'to_kicked', code: 'KM7RT' }, to_closed: { t: 'to_closed', code: 'KM7RT', reason: 'host_left' },
  to_invite: { t: 'to_invite', now: NOW, invite: { id: INVITE, code: 'PN4XA', game: 'tournament', mode: 'tournament', from: { id: 101, username: 'Pixelina', avatar: 'kira' }, expiresAt: NOW + MIN } },
  to_invite_sent: { t: 'to_invite_sent', inviteId: INVITE, userId: 102, expiresAt: NOW + MIN }, to_invite_result: { t: 'to_invite_result', inviteId: INVITE, userId: 102, username: 'Trasto', accepted: true }, to_invite_closed: { t: 'to_invite_closed', inviteId: INVITE, reason: 'expired' },
};

/* Lo que recibe settle() (§18.3): quien cobra, y las preguntas para el informe del profe. */
const result = {
  tournament: { kind: 'class', title: '4.º B', hostId: 90, packs: packs.map(({ id }) => id), difficulty: 2, pace: 'normal', lights: ending.lights, shape: ending.shape, stage: ending.stage, colors: ending.colors, startedAt: NOW - 19 * MIN, finishedAt: NOW },
  people: CLASS.people.people.map(({ id, name, guest }, i) => {
    // t11 se fue en la segunda ronda: contestó 7 de 30
    const asked = 30, answered = i === 10 ? 7 : asked - (i % 4), won = ending.cups.find(({ who }) => who === id)?.cup ?? null, mention = ending.mentions.find(({ who }) => who === id);
    const answers = Array.from({ length: answered }, (_, n) => ({ correct: (n * 7 + i) % 4 !== 0, difficulty: 2, crowd: n >= 25 && !finalSeats.includes(id) })), lights = answers.filter(({ correct }) => correct).length + 2;
    return { id, userId: guest ? null : 101 + i, name, isGuest: guest, here: i !== 10, lights, duels: i === 10 ? 2 : 6, answers, asked, answered, cup: won, rivalAnswered: won ? 0.9 : null, comebacks: i % 9 === 0 ? 1 : 0, notGivingUp: i % 6 === 2, mention: { id: mention.id, arg: mention.arg }, seal: i % 3 === 0,
      star: ending.stars.findIndex((who) => who.includes(id)), rounds: i === 10 ? 2 : 6, blank: asked - answered, home: { duels: i === 10 ? 2 : 6, lights, shape: ending.shape, learned: SOLUTIONS.pulpo.explanation, ask: QUESTIONS.marte.q }, eventRewards: EVENTS };
  }),
  entries: [
    { key: 'animales-2-041', q: QUESTIONS.pulpo, options: QUESTIONS.pulpo.options, order: [0, 1, 2, 3], votes: [2, 3, 17, 2], blank: 1, correct: 17, answered: 24 },
    { key: 'espacio-2-018', q: QUESTIONS.marte, options: QUESTIONS.marte.options, order: [0, 1, 2, 3], votes: [20, 2, 0, 1], blank: 2, correct: 20, answered: 23 },
    { key: 'animales-1-087', q: QUESTIONS.ballena, options: null, order: null, votes: [6, 18], blank: 1, correct: 18, answered: 24 },
  ],
};

// Con la Copa Galaxia: `galaxy`, solo en quienes son del equipo que gana, con la parte de sus preguntas que ha contestado cada cual (§24.8).
galaxy.result = { ...result, people: result.people.map((person) => (teamOf(person.id).cup === TEAMS[0].cup ? { ...person, galaxy: { lead: person.id === TEAMS[0].lead, share: person.here ? 0.8 : 0 } } : person)) };

export const EXAMPLES = {
  people: CLASS.people, peopleFriends: pals, player, crowd, host, scenes, friends,
  paused: {
    host: state({ ...phases.duels, paused: { by: 'host', at: NOW } }, player.duels.you), hush: state({ ...phases.duels, paused: { by: 'hush', at: NOW } }, teacher()),
    restart: state({ ...phases.duels, paused: { by: 'restart', at: NOW }, restart: { back: 18, expected: 25, resumesAt: null } }, teacher()),
  },
  back: { ...player.duels, rid: 't2' },
  rooms, specials, finals: finalRooms, galaxy, messages, result,
};
/** Lo que se lee de una copa o una figura, para los rótulos de las muestras. */
export const labels = { day: DAY, cups: CUP_NAMES };

export const C2S_EXAMPLES = {
  to_session: [{}], to_create: [{ kind: 'class', config: { packIds: ['espacio', 'animales'], title: '4.º B', pace: 'normal' } }, { kind: 'friends', config: { packIds: ['espacio'], pace: 'corto' } }],
  to_join: [{ code: 'KM7RT', name: 'Galleta' }, { code: 'KM7RT' }], to_resume: [{}], to_leave: [{}], to_config: [{ config: { questions: 3, surprises: false } }, { config: { galaxy: true } }], to_hello: [{ i: 2 }], to_start: [{}],
  to_pick: [{ pack: 'animales' }], to_ready: [{ index: 2 }], to_extra: [{ id: 'x3', answer: 0 }], to_guess: [{ shape: 'ballena' }], to_cheer: [{ duel: 'r2d3', i: 4 }], to_fan: [{ cup: 'luna', who: 't1' }], to_here: [{}],
  to_host: [{ do: 'pause' }, { do: 'hush' }, { do: 'resume' }, { do: 'next' }, { do: 'next', phase: 'teams' }, { do: 'shorter' }, { do: 'final' }, { do: 'end' }, { do: 'leg' }, { do: 'lock', on: true }, { do: 'kick', who: 't7' }, { do: 'until', at: NOW + 20 * MIN }, { do: 'until', at: null }, { do: 'fast', on: true }, { do: 'galaxy', on: false }],
  to_private: [{}], to_again: [{}, { pace: 'corto' }], to_invite: [{ userId: 102 }], to_invite_reply: [{ inviteId: INVITE, accept: true }],
};
