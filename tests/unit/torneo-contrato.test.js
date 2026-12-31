// Modo torneo: que las constantes, los archivos y los mensajes de ejemplo cuadren entre sí y con docs/TORNEO.md (§17, «Contrato»). Aquí no se prueba
// el juego: se vigila que servidor, pantallas y premios hablen de lo mismo mientras los construyen personas distintas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import * as online from '../../shared/torneo/online.js';
import * as rules from '../../shared/torneo/reglas.js';
import { DRAWN_SHAPES, FIGURES, SKY_BOX } from '../../shared/torneo/figuras.js';
import { CONTROL, ONLINE_MODES } from '../../shared/constants.js';
import { CAN_DRAW } from '../../public/js/art/torneo/cielo.js';
import { ROUTES } from '../../public/js/core/routes.js';
import { roomTarget } from '../../public/js/online/room-path.js';
import { C2S_EXAMPLES, EXAMPLES, tournamentOf } from '../../public/dev/torneo-ejemplos.js';
import { DUEL, modeOf } from '../../server/realtime/lib/config.js';
import { assertDuelMessage, assertNoTournamentLeaks } from '../torneo-kit.js';

const { C2S, CHEERS, CUPS, CUP_NAMES, HELLOS, HOST_DOES, LIMITS, MENTIONS, PHASES, S2C, SCENES, SHAPES, SKY, SPECIALS, TOURNAMENT_CONFIG, TOURNAMENT_MODE, defaultConfig, mergeConfig, minutesOf } = online;
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const bytes = (msg) => Buffer.byteLength(JSON.stringify(msg));
const same = (value, fields, where) => assert.deepEqual(Object.keys(value).sort(), [...fields].sort(), where);

/** Todos los `to_state` de ejemplo, con su nombre. */
const states = ['player', 'crowd', 'host', 'scenes', 'friends', 'paused'].flatMap((who) => Object.entries(EXAMPLES[who]).map(([name, msg]) => [`${who}.${name}`, msg]));

test('las constantes: el modo, su interruptor, sus rutas y los tipos de los mensajes', () => {
  assert.equal(TOURNAMENT_MODE.id, 'tournament');
  assert.ok(CONTROL.switchableModes.includes(TOURNAMENT_MODE.id));
  assert.equal(online.DUEL_MODE, DUEL);
  assert.ok(!Object.keys(ONLINE_MODES).includes(DUEL) && modeOf(DUEL), 'el duelo es un modo interno: el motor lo conoce y no sale en ninguna lista');
  assert.deepEqual(ROUTES.filter(([, file]) => file.includes('torneo') && !file.startsWith('torneo-ajedrez')).map(([pattern]) => pattern), ['/torneo', '/torneo/:code', '/clase/torneo/:code']);      // las del torneo de ajedrez, en torneo-ajedrez-contrato.test.js
  assert.deepEqual(roomTarget({ code: 'KM7RT', game: 'tournament' }), ['/torneo/:code', { params: { code: 'KM7RT' } }]);
  // la sala de un duelo, tal como viene en `session` o en una instantánea, lleva a su torneo; las demás, donde siempre
  assert.deepEqual(roomTarget(EXAMPLES.rooms.question.room), ['/torneo/:code', { params: { code: 'KM7RT' } }]);
  assert.deepEqual(roomTarget({ code: 'ABCDE', mode: 'private' }), ['/sala/:code', { params: { code: 'ABCDE' } }]);
  for (const types of [C2S, S2C]) {
    assert.equal(new Set(Object.values(types)).size, Object.values(types).length, 'ningún tipo repetido');
    for (const type of Object.values(types)) assert.match(type, /^to_[a-z_]+$/);
  }
  // ni con los de los otros juegos: un tipo, un solo sitio que lo atiende
  for (const path of ['shared/tablero/online.js', 'server/realtime/online.js', 'server/realtime/crosswords.js']) assert.doesNotMatch(read(path), /'to_[a-z_]+'/, path);
  assert.ok(Object.isFrozen(online.TIMINGS.duel.revealMs) && Object.isFrozen(CUPS.ids) && Object.isFrozen(MENTIONS[0]));
  assert.deepEqual(CUPS.ids, Object.keys(CUP_NAMES)); assert.deepEqual([...CUPS.ids].sort(), CUPS.ids, 'por orden alfabético: no es un orden de mérito');
  assert.equal(online.TOURNAMENT_PRIZES.cupCoins, online.TOURNAMENT_PRIZES.finishCoins);
});

test('la configuración: se cambia por trozos, sin tocar la de antes, y se dice qué falla', () => {
  const now = 1_800_000_000_000, base = mergeConfig('class', null, { packIds: ['a'], title: '  4.º   B ' }, now);
  assert.equal(base.title, '4.º B');
  const next = mergeConfig('class', base, { questions: 3, until: now + 60_000 }, now);
  assert.deepEqual([next.questions, next.until, base.questions, base.until], [3, now + 60_000, null, null]);
  next.packIds.push('b'); assert.deepEqual(base.packIds, ['a']);
  for (const [kind, field, patch] of [['class', 'pace', { pace: 'largo' }], ['friends', 'pace', { pace: 'sesion' }], ['class', 'packIds', { packIds: ['a', 'a'] }], ['class', 'packIds', { packIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }], ['class', 'difficulty', { difficulty: 5 }],
    ['class', 'rounds', { rounds: 0 }], ['class', 'questions', { questions: 4 }], ['class', 'calm', { calm: 'si' }], ['class', 'until', { until: now }], ['friends', 'until', { until: now + 1000 }], ['friends', 'title', { title: 'Mi torneo' }], ['class', 'title', { title: 'x'.repeat(25) }], ['class', 'config', null], ['class', 'maxPacks', { maxPacks: 9 }]]) {
    assert.throws(() => mergeConfig(kind, base, patch, now), (error) => error.field === field && error.message.length > 0, `${kind} ${field}`);
  }
  assert.throws(() => mergeConfig('otro', null, {}), { field: 'kind' });
  for (const { kind, config } of C2S_EXAMPLES.to_create) mergeConfig(kind, null, config);
  assert.deepEqual(Object.keys(defaultConfig()), [...online.CONFIG_KEYS]); assert.ok(online.CONFIG_KEYS.every((key) => key in TOURNAMENT_CONFIG));
});

test('los minutos que se enseñan se parecen a los de la tabla de §4.3 (a menos de 1,5)', () => {
  for (const [people, league, cup, questions, wanted] of [[12, 3, 2, 5, 15.4], [20, 3, 2, 5, 16], [23, 3, 2, 5, 16.4], [24, 3, 3, 5, 19.1], [25, 3, 3, 5, 19.2], [30, 3, 3, 5, 19.5], [40, 3, 3, 5, 20.3]]) {
    const got = minutesOf({ people, roundsLeague: league, roundsCup: cup, questions });
    assert.ok(Math.abs(got - wanted) < 1.5, `${people} personas: ${got}, y son ${wanted}`);
  }
});

test('los archivos de §5.1 están, con lo que exportan', async () => {
  for (const path of ['public/js/online/tournament-client.js', 'public/js/online/tournament-global.js', 'public/js/views/torneo.js', 'public/js/views/torneo-sala.js', 'public/js/views/clase/torneo-pizarra.js', 'public/js/views/perfil/vitrina.js', 'public/js/art/torneo/copas.js', 'public/js/art/torneo/rondas.js',
    'public/js/ui/torneo/piezas.js', 'public/js/ui/torneo/escenas.js', 'public/css/views/torneo.css', 'public/css/views/torneo-pizarra.css', 'public/css/views/torneo-piezas.css', 'public/css/views/torneo-escenas.css', 'public/dev/torneo.html', 'public/dev/torneo-pizarra.html', 'server/db/migrations/560_tournaments.js']) assert.ok(existsSync(new URL(`../../${path}`, import.meta.url)), path);
  for (const name of ['plan', 'drawSpecial', 'pairUp', 'newHistory', 'addToHistory', 'scoreOf', 'orderOf', 'makeCups', 'cupRound', 'advance', 'duelRank', 'bridgeGoal', 'skyOf', 'mentionsFor']) assert.equal(typeof rules[name], 'function', `reglas.js: ${name}`);
  const scenes = read('public/js/ui/torneo/escenas.js'), pieces = read('public/js/ui/torneo/piezas.js');
  for (const name of ['telon', 'cielo', 'sorteo', 'regla', 'copa', 'momento']) assert.match(scenes, new RegExp(`export function ${name}\\(`), `escenas.js: ${name}`);
  for (const name of ['Marcador', 'luces', 'cuerda', 'Camino', 'chapaCopa', 'encogeNombre']) assert.match(pieces, new RegExp(`export (function|const) ${name}\\b`), `piezas.js: ${name}`);
  const { createDuels } = await import('../../server/realtime/tournament-lib/duels.js');
  for (const name of ['openRound', 'openFinal', 'closeDuel', 'closeAll', 'pauseAll', 'resumeAll', 'rebind', 'rekey', 'readyIn', 'touch', 'joinFinal']) assert.equal(typeof createDuels({ ctx: {}, timings: {} })[name], 'function', `duels.js: ${name}`);
});

/* ------------------------------------------------------------------ */
/* los mensajes                                                         */
/* ------------------------------------------------------------------ */
const TOUR = ['code', 'kind', 'title', 'phase', 'phaseStartedAt', 'phaseEndsAt', 'locked', 'leg', 'minutes', 'paused', 'restart', 'host', 'past', 'ownLevel', 'hostId', 'config', 'plan', 'step', 'sky', 'duels', 'cups', 'scene', 'ending'];
const YOU = ['id', 'userId', 'role', 'status', 'duel', 'done', 'sky', 'cup', 'alive', 'pickFrom', 'picked', 'rivalsPicked', 'fan', 'extra', 'guess', 'host', 'prizes'];
const INNER = {
  leg: ['n', 'of'], paused: ['by', 'at'], restart: ['back', 'expected', 'resumesAt'], host: ['name', 'here'], step: ['kind', 'n', 'of', 'name', 'special', 'draw'], sky: ['lights', 'points'], scene: ['id', 'i', 'of', 'page'],
  plan: ['duels', 'cups'], config: ['packs', 'difficulty', 'pace', 'rounds', 'questions', 'calm', 'surprises', 'cheers', 'fans', 'crowd', 'slowMentions'], ending: ['crowdGoal', 'shape', 'stage', 'lights', 'colors', 'stars', 'cups', 'mentions'],
};
const MINE = {
  duel: ['id', 'code', 'seats', 'met'], fan: ['cup', 'who', 'right'], extra: ['id', 'kind', 'question', 'left'], guess: ['options', 'picked'], host: ['needsHelp', 'endsAt', 'until', 'suggest', 'shorterEndsAt', 'batches', 'fill', 'reportId'],
  prizes: ['coins', 'xp', 'finish', 'reason', 'cup', 'cupPaid', 'cupReason', 'stamp', 'home', 'events', 'wallet'],
};

test('los ejemplos: una instantánea de cada fase, con los campos de §8.2 y ninguno más', () => {
  for (const phase of PHASES) for (const who of ['player', 'host']) assert.equal(EXAMPLES[who][phase]?.tour.phase, phase, `${who}.${phase}`);
  for (const id of SCENES) assert.equal(EXAMPLES.scenes[id]?.tour.scene.id, id);
  assert.deepEqual(Object.keys(EXAMPLES.specials).sort(), [...SPECIALS].sort());
  for (const [where, { t, tour, you, ...rest }] of states) {
    assert.equal(t, S2C.state); same(rest, ['now', 'seq'], where);
    same(tour, TOUR, `${where}: tour`); same(you, YOU, `${where}: you`);
    for (const [key, fields] of Object.entries(INNER)) if (tour[key]) same(tour[key], fields, `${where}: tour.${key}`);
    for (const [key, fields] of Object.entries(MINE)) if (you[key]) same(you[key], fields, `${where}: you.${key}`);
    for (const duel of tour.duels) same(duel, ['id', 'who', 'cup', 'passes', 'over', 'won', 'how'], `${where}: duels`);
    for (const cup of tour.cups ?? []) { same(cup, ['id', 'who', 'rounds', 'winner'], `${where}: cups`); for (const round of cup.rounds) { same(round, ['name', 'duels'], where); for (const duel of round.duels) same(duel, ['id', 'who', 'won'], where); } }
    for (const duel of you.done) { same(duel, ['id', 'rivals', 'lights', 'theirs', 'won', 'tie', 'comeback', 'special', 'bridge'], `${where}: done`); assert.equal(duel.rivals.length, duel.theirs.length); }
    if (you.prizes) { same(you.prizes.stamp, ['shape', 'stage', 'colors', 'lights', 'mention', 'seal', 'star'], where); same(you.prizes.home, ['duels', 'lights', 'shape', 'learned', 'ask'], where); }
    assert.equal(you.role === 'host', you.host !== null, `${where}: lo del profe, solo al profe`);
  }
  for (const { t, seq, people } of [EXAMPLES.people, EXAMPLES.peopleFriends]) {
    assert.equal(t, S2C.people); assert.ok(seq > 0);
    for (const person of people) { same(person, ['id', 'name', 'equipped', 'guest', 'here', 'hello', ...(people === EXAMPLES.peopleFriends.people ? ['userId'] : [])], person.name); same(person.equipped, ['avatar', 'frame', 'title', 'guide'], person.name); assert.ok([...person.name].length <= 16); }
  }
});

test('los ejemplos: nadie en dos duelos, nadie que no exista, y nada antes de su hora (§8.4)', () => {
  const order = (phase) => PHASES.indexOf(phase);
  for (const [where, { tour, you }] of states) {
    const ids = new Set((tour.kind === 'class' ? EXAMPLES.people : EXAMPLES.peopleFriends).people.map(({ id }) => id)), seated = tour.duels.flatMap(({ who }) => who);
    assert.equal(new Set(seated).size, seated.length, `${where}: nadie en dos duelos`);
    for (const id of [...seated, ...(tour.cups ?? []).flatMap(({ who }) => who), ...(tour.ending?.stars ?? []).flat()]) assert.ok(ids.has(id), `${where}: ${id}`);
    if (tour.phase === 'duels') assert.equal(seated.length, ids.size, `${where}: todo el mundo tiene duelo`);
    if (['lobby', 'intro', 'draw'].includes(tour.phase)) assert.deepEqual(tour.duels, [], `${where}: las parejas, en «vs»`);
    if (['lobby', 'intro'].includes(tour.phase)) assert.equal(tour.step, null, where);
    if (tour.step?.kind === 'league' && order(tour.phase) < order('cups')) assert.equal(tour.cups, null, `${where}: la copa, en «cups»`);
    if (order(tour.phase) < order('ceremony')) assert.equal(tour.ending, null, `${where}: la figura y las menciones, en la ceremonia`);
    const seen = tour.sky.points.length; assert.ok(seen <= FIGURES.ballena.points.length * SKY.hintMax, `${where}: «¿Qué será?» no enseña más del ${SKY.hintMax * 100} %`);
    for (const duel of tour.duels) if (!duel.over || !duel.cup) assert.equal(duel.won, null, `${where}: quién gana, solo en copas y acabado`);
    if (you.guess) { assert.equal(you.guess.options.length, SKY.guessOptions); assert.ok(you.guess.options.every((id) => SHAPES.includes(id))); }
    if (you.extra) assert.ok(!/"(correctAnswer|explanation|reveal)"/.test(JSON.stringify(you.extra)), `${where}: el desquite, sin su solución`);
    if (you.prizes) assert.equal(tour.phase, 'finished', `${where}: los premios se enseñan al acabar`);
  }
  const { telon, cielo, copa, momentos } = EXAMPLES.scenes;
  assert.deepEqual([telon.tour.ending.shape, telon.tour.ending.stars.length, cielo.tour.ending.cups.length, copa.tour.ending.cups.length, copa.tour.ending.mentions.length], [null, 0, 0, 1, 0]);
  assert.equal(momentos.tour.ending.cups.length, EXAMPLES.host.ceremony.tour.ending.cups.length);
});

test('los ejemplos de los duelos: por lista blanca, y la solución solo al corregir', () => {
  const rooms = ['rooms', 'specials', 'finals'].flatMap((kind) => Object.entries(EXAMPLES[kind]).map(([name, msg]) => [`${kind}.${name}`, msg]));
  for (const [where, msg] of rooms) {
    assertDuelMessage(msg);
    same(msg.room.duel, ['id', 'rule', 'special', 'passes', 'questions', 'lights', 'marks', 'ready', 'tie', 'waiting', 'away', 'owners', 'bridge', 'finals', 'crowd', 'won'], where);
    const { duel, players, phase } = msg.room, seats = new Set(players.map(({ id }) => id));
    for (const id of [...Object.keys(duel.lights), ...Object.keys(duel.marks), ...duel.ready, ...duel.away, ...(duel.tie?.who ?? [])]) assert.ok(seats.has(id), `${where}: ${id}`);
    if (duel.crowd) assert.equal(phase, 'reveal', `${where}: la grada, solo al corregir`);
  }
  assert.deepEqual(Object.keys(EXAMPLES.specials.eclipse.room.duel.marks), ['p1'], 'en Eclipse no viaja nada de nadie más');
  const { crowd, reveal } = EXAMPLES.finals, finalists = crowd.room.duel.finals.flatMap(({ who }) => who);
  assert.deepEqual(crowd.room.players.map(({ id }) => id), [...finalists, crowd.you.id], 'en la Gran Final, los finalistas y quien mira');
  assert.ok(reveal.room.duel.crowd.bar <= 1);
  const watch = EXAMPLES.messages.to_watch; assert.equal(watch.you, undefined); assert.deepEqual(Object.keys(watch.room.duel.marks), finalists);
});

test('los ejemplos: uno de cada mensaje, y ningún campo que no pueda viajar', () => {
  assert.deepEqual(Object.keys(EXAMPLES.messages).sort(), Object.values(S2C).sort());
  assert.deepEqual(Object.keys(C2S_EXAMPLES).sort(), Object.values(C2S).sort());
  for (const [type, msg] of Object.entries(EXAMPLES.messages)) assert.equal(msg.t, type);
  for (const [type, list] of Object.entries(C2S_EXAMPLES)) { assert.ok(list.length); for (const data of list) assert.equal(data.t, undefined, type); }
  assertNoTournamentLeaks([...states.map(([, msg]) => msg), EXAMPLES.people, ...Object.values(EXAMPLES.messages), ...Object.values(EXAMPLES.rooms)]);
  for (const { do: what } of C2S_EXAMPLES.to_host) assert.ok(HOST_DOES.class.includes(what));
  assert.deepEqual([...new Set(C2S_EXAMPLES.to_host.map((msg) => msg.do))].sort(), [...HOST_DOES.class].sort());
  assert.ok(HOST_DOES.friends.every((what) => HOST_DOES.class.includes(what)));
  for (const { d, n } of EXAMPLES.messages.to_pulse.live) assert.ok(/^r\d+d\d+$/.test(d) && n >= 0);
});

test('lo que recibe settle(): §18.3, con quien se fue y con invitados', () => {
  const { tournament, people, entries } = EXAMPLES.result;
  same(tournament, ['kind', 'title', 'hostId', 'packs', 'difficulty', 'pace', 'lights', 'shape', 'stage', 'colors', 'startedAt', 'finishedAt']);
  for (const person of people) {
    same(person, ['id', 'userId', 'name', 'isGuest', 'here', 'lights', 'duels', 'answers', 'asked', 'answered', 'cup', 'rivalAnswered', 'comebacks', 'notGivingUp', 'mention', 'seal', 'star', 'rounds', 'blank', 'home', 'eventRewards'], person.name);
    assert.equal(person.userId === null, person.isGuest); assert.equal(person.answers.length, person.answered); assert.equal(person.answered + person.blank, person.asked);
  }
  assert.deepEqual(people.filter(({ cup }) => cup).map(({ cup }) => cup).sort(), CUPS.ids);
  assert.ok(people.some(({ here }) => !here) && people.some(({ isGuest }) => isGuest));
  for (const entry of entries) { same(entry, ['key', 'q', 'options', 'order', 'votes', 'blank', 'correct', 'answered']); assert.equal(entry.votes.reduce((sum, n) => sum + n, 0), entry.answered); }
});

test('los tamaños, con 40 personas, caben en LIMITS.maxBytes', () => {
  // docs/TORNEO.md manda: si cambia un tope aquí, cambia allí
  for (const [what, size] of Object.entries(LIMITS.maxBytes)) assert.match(read('docs/TORNEO.md'), new RegExp(`maxBytes: \\{[^}]*\\b${what}: ${size}\\b`), `docs/TORNEO.md: maxBytes.${what}`);
  const { people, phases, pulse } = tournamentOf(40), mine = (name) => EXAMPLES.crowd[name].you, max = LIMITS.maxBytes;
  // nombres de 16 letras con acentos, para el peor caso
  const long = structuredClone(people); long.people.forEach((person, i) => { person.name = `Ñandú_Ágil_Rápi${String.fromCharCode(97 + (i % 26))}`; });
  assert.ok(bytes(long) <= max.people, `to_people: ${bytes(long)}`);
  assert.ok(bytes(pulse) <= max.pulse, `to_pulse: ${bytes(pulse)}`);
  for (const [name, tour] of Object.entries(phases)) {
    const ceremony = ['ceremony', 'finished'].includes(name), you = name === 'finished' ? EXAMPLES.player.finished.you : ceremony ? mine('ceremony') : name === 'cup-recap' ? mine('recap') : name === 'semis' ? mine('duels') : EXAMPLES.player[name]?.you ?? mine('final');
    const size = bytes({ ...EXAMPLES.player.duels, tour, you });
    assert.ok(size <= (ceremony ? max.ceremony : max.state), `to_state en «${name}»: ${size}`);
  }
});

/* ------------------------------------------------------------------ */
/* textos y dibujos                                                     */
/* ------------------------------------------------------------------ */
test('las frases que se leen de lejos tienen 40 letras como mucho, y ninguna mención se repite', () => {
  const fill = { '{n}': '400', '{planeta}': 'Planeta Numerix', '{nombre}': 'M'.repeat(16) };
  for (const text of [...HELLOS, ...CHEERS, ...MENTIONS.map(({ text: phrase }) => phrase.replace(/\{\w+\}/g, (hole) => { assert.ok(fill[hole], hole); return fill[hole]; }))]) assert.ok([...text].length <= 40, `${text}: ${[...text].length}`);
  assert.equal(new Set(MENTIONS.map(({ id }) => id)).size, 20); assert.equal(new Set(MENTIONS.map(({ text }) => text)).size, 20);
  assert.deepEqual([HELLOS.length, CHEERS.length], [6, 8]);
  for (const { mentions } of [tournamentOf(12).ending, tournamentOf(25).ending, tournamentOf(40).ending]) assert.equal(new Set(mentions.map(({ id, arg }) => `${id}:${arg}`)).size, mentions.length);
});

/** Los textos de un archivo: lo que va entre comillas, sin los comentarios. */
function stringsOf(path) {
  const code = read(path).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  return [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((match) => (match[1] ?? match[2] ?? match[3]).replace(/\$\{[^}]*\}/g, ' '));
}
const filesOf = (dir, wanted = () => true) => (existsSync(new URL(`../../${dir}`, import.meta.url)) ? readdirSync(new URL(`../../${dir}`, import.meta.url)) : []).filter((name) => /\.js$/.test(name) && wanted(name)).map((name) => `${dir}/${name}`).filter((path) => statSync(new URL(`../../${path}`, import.meta.url)).isFile());
const FORBIDDEN = [/\btrofeos?\b/i, /\bpuntos?\b/i, /\bestrellas\b/i, /\beliminad[oa]s?\b/i, /\bespectador(es|as?)?\b/i, /\bconsolaci[oó]n\b/i, /\bperdid[oa]s?\b/i, /\b(has|habéis|ha) perdido\b/i, /\bderrotas?\b/i, /\búltimos?\b/i, /\bcampe[oó]n(a|es|as)?\b/i, /(?<!Copa )\bCometa\b/];

test('en los textos del torneo no sale ninguna palabra prohibida (§3)', () => {
  const files = [...filesOf('shared/torneo'), ...filesOf('public/js/art/torneo'), ...filesOf('public/js/ui/torneo'), ...filesOf('public/js/views', (name) => name.startsWith('torneo')), ...filesOf('public/js/views/torneo-sala'), ...filesOf('public/js/views/clase', (name) => name.startsWith('torneo')), ...filesOf('public/js/views/clase/torneo'),
    ...filesOf('public/js/online', (name) => name.startsWith('tournament')), ...filesOf('server/realtime/tournament-lib'), 'server/realtime/tournament.js', 'server/services/tournaments.js', 'server/routes/tournaments.js', 'public/js/views/perfil/vitrina.js'];
  assert.ok(files.length > 25, `solo se han mirado ${files.length}`);
  // «Jugador eliminado» es el nombre que deja una cuenta borrada en todo el juego (§10.3): no habla de un duelo
  for (const path of files) for (const text of stringsOf(path).filter((one) => one !== 'Jugador eliminado')) for (const word of FORBIDDEN) assert.doesNotMatch(text, word, path);
  // y que el filtro ve lo que tiene que ver
  assert.ok(FORBIDDEN.some((word) => word.test('Has ganado 3 puntos')) && !FORBIDDEN.some((word) => word.test('La última luz del cielo')));
});

test('las figuras: de 14 a 26 puntos en su caja, con su dibujo y entre las doce', () => {
  assert.deepEqual([...CAN_DRAW].sort(), [...DRAWN_SHAPES].sort(), 'los puntos y el dibujo van a la par');
  for (const [id, { name, un, points }] of Object.entries(FIGURES)) {
    assert.ok(SHAPES.includes(id), id); assert.match(name, /^(El|La) /); assert.match(un, /^una? /);
    assert.ok(points.length >= 14 && points.length <= 26, `${id}: ${points.length}`);
    for (const [x, y] of points) assert.ok(x >= 0 && x <= SKY_BOX.width && y >= 0 && y <= SKY_BOX.height, `${id}: ${x}, ${y}`);
  }
  assert.ok(DRAWN_SHAPES.length >= SKY.guessOptions, 'para «¿Qué será?» hacen falta cuatro');
});
