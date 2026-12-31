// Torneo de ajedrez: que las constantes, los archivos y los mensajes de ejemplo cuadren entre sí y con docs/TORNEO-AJEDREZ.md. Aquí no se prueba el
// torneo: se vigila que el servidor, las mesas y las pantallas hablen de lo mismo mientras los construyen personas distintas. La forma exacta de un
// `ct_state` está en tests/torneo-ajedrez-forma.js. Esta prueba y los ejemplos son el acuerdo entre todos: si falla, no se cambian ellos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as online from '../../shared/clasicos/ajedrez/torneo-online.js';
import * as R from '../../shared/clasicos/ajedrez/torneo.js';
import { ENDS, TIMES } from '../../shared/clasicos/ajedrez/opciones.js';
import { CHESS_TOURNAMENT_CLIENT } from '../../shared/clasicos/ajedrez/version.js';
import { TOURNAMENT_CLIENT } from '../../shared/torneo/version.js';
import { CONTROL } from '../../shared/constants.js';
import { movesOf, replay } from '../../shared/clasicos/ajedrez/partida.js';
import { ROUTES } from '../../public/js/core/routes.js';
import { roomTarget } from '../../public/js/online/room-path.js';
import { BOARDS, EXAMPLES, INFO, PEOPLE, peopleOf } from '../../public/dev/torneo-ajedrez-ejemplos.js';
import { GAMES } from '../../server/realtime/lib/shared-seats.js';
import chess from '../../server/realtime/tables-lib/games/chess.js';
import { FILE, FINAL, GENTE, RONDAS, build, fileText } from '../torneo-ajedrez-ejemplos-kit.js';
import { boardsProblems, leakProblems, sizeProblem, stateProblems } from '../torneo-ajedrez-forma.js';

const { C2S, S2C, REPLIES, CHESS_TOURNAMENT, PHASES, STAGES, TIMINGS, REVEAL, LIMITS, ERRORS, createProblem } = online;
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL(`../../${path}`, import.meta.url));
const states = Object.entries(EXAMPLES), whole = (msg) => ({ ...msg, people: peopleOf(msg) });
const made = build();

test('las constantes: mensajes, momentos, tiempos, topes, premios y errores de §5, §6, §8 y §12', () => {
  for (const types of [C2S, S2C]) { assert.equal(new Set(Object.values(types)).size, Object.values(types).length, 'ningún tipo repetido'); for (const type of Object.values(types)) assert.match(type, /^ct_[a-z_]+$/); }
  assert.deepEqual(Object.values(C2S).sort(), ['ct_board', 'ct_create', 'ct_do', 'ct_invite', 'ct_join', 'ct_leave', 'ct_look', 'ct_missing', 'ct_open', 'ct_resume', 'ct_start', 'ct_table'], 'los doce de §8.1, y ninguno más');
  assert.deepEqual(Object.keys(REPLIES).sort(), Object.values(C2S).sort()); for (const reply of Object.values(REPLIES)) assert.ok(Object.values(S2C).includes(reply));
  // el prefijo es libre: nadie más atiende ni manda un `ct_…`
  for (const path of ['shared/torneo/online.js', 'shared/clasicos/online.js', 'shared/tablero/online.js', 'server/realtime/online.js', 'server/realtime/crosswords.js', 'server/realtime/classics.js', 'server/realtime/tournament.js', 'server/realtime/board.js']) assert.doesNotMatch(read(path), /'ct_[a-z_]+'/, path);
  assert.deepEqual([...PHASES], ['lobby', 'resume', 'pairs', 'round', 'between', 'dayend', 'cup', 'semis', 'final', 'ceremony']); assert.deepEqual([...STAGES], ['rounds', 'semis', 'final']);
  assert.deepEqual([...online.PAIRS_BEFORE], ['round', 'semis', 'final'], '«¿Con quién te toca?», también antes de las semifinales y de la final');
  assert.deepEqual([REVEAL.holdMs, TIMINGS.revealMs, REVEAL.flyMs < REVEAL.holdMs], [7000, 7000, true], 'las caras tardan 6,5 s y el servidor se calla 7');
  assert.deepEqual([TIMINGS.pairsMs.class, TIMINGS.pairsMs.friends, TIMINGS.betweenMs, TIMINGS.betweenCupMs, TIMINGS.dayendMs, TIMINGS.cupMs, TIMINGS.ceremonyMs, TIMINGS.tieMs], [15_000, 8_000, 30_000, 15_000, 60_000, 15_000, 60_000, 12_000]);
  assert.deepEqual([TIMINGS.resumeMs, TIMINGS.resumeCupMs, TIMINGS.lateMs, TIMINGS.firstMoveMs, TIMINGS.savedBankMs, TIMINGS.bothGoneMs, TIMINGS.missingFriendsMs, TIMINGS.emptyMs].map((ms) => ms / 60_000), [6, 11, 3, 1, 3, 3, 2, 10]);
  assert.deepEqual([TIMINGS.netWindowMs, TIMINGS.restart.share, TIMINGS.restart.maxMs, TIMINGS.restart.turnMs, TIMINGS.writeMs, TIMINGS.tableCloseMs, TIMINGS.undoMs, TIMINGS.moreMs, TIMINGS.stateMs, TIMINGS.lobbyStateMs, TIMINGS.boardsMs, TIMINGS.mateMs, TIMINGS.mateGapMs],
    [10_000, 0.8, 90_000, 10_000, 10_000, 15_000, 8_000, 120_000, 150, 500, 500, 5_000, 30_000]);
  assert.deepEqual([TIMINGS.replayMoves, TIMINGS.movesDays, TIMINGS.staleDays, R.SAVED * 60_000 === 2 * TIMINGS.savedBankMs], [5, 60, 120, true]);
  assert.deepEqual([CHESS_TOURNAMENT.min, CHESS_TOURNAMENT.minLater, CHESS_TOURNAMENT.max.class, CHESS_TOURNAMENT.max.friends, LIMITS.open, LIMITS.groupOpen, LIMITS.groupUnfinished, LIMITS.hostUnfinished, LIMITS.look], [4, 2, 40, 16, 6, 1, 2, 5, 5]);
  assert.deepEqual(LIMITS.bytes, { people: 9216, host: 3072, state: 3072, boards: 3072 }); assert.deepEqual(online.RATES.other, { windowMs: 10_000, max: 20 });
  assert.deepEqual({ ...online.PRIZES, cupPerDay: { ...online.PRIZES.cupPerDay } }, { finishCoins: 40, finishXp: 60, cupCoins: 40, real: 2, cupPeople: 4, finishPerDay: 3, cupPerDay: { class: 2, friends: 1 }, reason: 'chess_tournament' });
  assert.deepEqual({ ...ERRORS }, { ct_full: 'Ahora mismo no cabe otro torneo. Prueba en un ratito.', ct_class_only: 'Este torneo es de una clase. Pide a tu profe el código de la clase.', ct_closed: 'El torneo sigue otro día.', ct_few: 'Hacen falta 4 personas.',
    ct_has_open: 'Esta clase ya tiene un torneo abierto.', ct_two: 'Esta clase ya tiene dos torneos sin acabar.' });
  assert.equal(online.RESTING, 'El ajedrez está descansando');
  for (const kind of online.KINDS) for (const one of CHESS_TOURNAMENT.switches[kind]) assert.ok(CONTROL.switchableModes.includes(one), `${one}: sin interruptor nuevo`);
  assert.deepEqual([...online.WHYS], R.TIES.filter((why) => why !== 'points')); assert.equal(online.LIMITS.entryMisses, 2);
  assert.ok(Object.isFrozen(TIMINGS.restart) && Object.isFrozen(online.HOST_DOES.friends) && Object.isFrozen(online.CREATE.defaults.class));
  assert.deepEqual([...online.HOST_DOES.class], ['pause', 'resume', 'next', 'cup', 'later', 'stop']); assert.deepEqual([...online.HOST_DOES.friends], ['pause', 'resume', 'later'], 'con amigos, sin tocar resultados ni saltar al cuadro');
  assert.match(read('public/js/art/torneo/copa-ajedrez.js'), new RegExp(`NOMBRE_COPA = '${CHESS_TOURNAMENT.cup}'`), 'la Copa se llama igual en todas partes');
});

test('crear: lo que vale y lo que no en un `ct_create`', () => {
  const now = 1_800_000_000_000, clase = { kind: 'class', groupId: 7, mode: 'days', days: [2, 4], perDay: 2, lesson: 45, minutes: 7, help: true, title: '3.º B' };
  for (const good of [clase, { ...clase, groupId: undefined }, { kind: 'class', groupId: 7, mode: 'today', until: now + 3_600_000, minutes: 5, help: false }, { kind: 'friends', mode: 'today', minutes: 5, help: true }, { kind: 'friends', mode: 'days', days: [], minutes: 10, help: true, rounds: 3 }]) assert.equal(createProblem(good, now), null, JSON.stringify(good));
  for (const [field, bad] of [['kind', { ...clase, kind: 'liga' }], ['groupId', { kind: 'friends', groupId: 7, mode: 'today', minutes: 5, help: true }], ['mode', { ...clase, mode: 'siempre' }], ['days', { ...clase, days: [2, 2] }], ['days', { ...clase, days: [8] }], ['days', { ...clase, mode: 'today', perDay: undefined, lesson: undefined }],
    ['perDay', { ...clase, perDay: 3 }], ['lesson', { ...clase, lesson: 47 }], ['lesson', { ...clase, lesson: 65 }], ['lesson', { kind: 'friends', mode: 'days', days: [1], lesson: 45, minutes: 5, help: true }], ['minutes', { ...clase, minutes: 15 }], ['minutes', { ...clase, minutes: 3 }],
    ['until', { ...clase, until: now + 1000 }], ['until', { kind: 'class', mode: 'today', until: now - 1, minutes: 5, help: true }], ['help', { ...clase, help: 1 }], ['title', { ...clase, title: 'x'.repeat(25) }], ['title', { kind: 'friends', mode: 'today', minutes: 5, help: true, title: 'Mío' }], ['rounds', { ...clase, rounds: 9 }], ['otra', { ...clase, otra: 1 }], ['config', null]]) {
    assert.equal(createProblem(bad, now)?.field, field, JSON.stringify(bad));
  }
  assert.deepEqual([R.fitDay(online.CREATE.lesson.usual), online.CREATE.defaults.class.minutes, online.CREATE.defaults.class.perDay], [{ perDay: 2, minutes: 7 }, 7, 2], 'lo que viene ya elegido es lo que proponen las reglas');
});

test('lo que se añade a lo que ya había: tiempos y finales de torneo, parámetro propio, direcciones y sitio único', async () => {
  assert.deepEqual(Object.entries(TIMES).filter(([, t]) => t.tour).map(([id, t]) => [id, t.min, t.inc]), [['3+0', 3, 0], ['7+0', 7, 0]]);
  for (const t of Object.values(TIMES)) assert.ok(t.name && t.text, 'cada tiempo, con su nombre: «Partidas» los enseña');
  for (const minutes of [R.SHORT, ...R.MINUTES]) assert.ok(TIMES[`${minutes}+0`], `falta el tiempo de ${minutes} minutos`);
  // no se ofrecen al crear una partida, ni se pueden pedir a mano
  assert.match(read('public/js/views/ajedrez/crear.js'), /Object\.entries\(TIMES\)\.filter\(\(\[, t\]\) => !t\.tour\)/);
  for (const time of ['3+0', '7+0']) assert.ok(chess.config.merge(chess.config.defaults(), { time }).problem, time);
  assert.deepEqual([ENDS.host, ENDS.hostDraw], [{ won: true, counts: true, text: 'El resultado lo ha puesto tu profe' }, { counts: true, text: 'El resultado lo ha puesto tu profe' }]);
  // ?ajedrez=1, aparte del ?torneo=1 del Trivial, que no se toca
  assert.deepEqual([CHESS_TOURNAMENT_CLIENT, online.CHESS_TOURNAMENT_CLIENT, TOURNAMENT_CLIENT], [1, 1, 2]);
  assert.match(read('public/js/core/ws.js'), /ajedrez: CHESS_TOURNAMENT_CLIENT/); assert.match(read('server/realtime/gateway.js'), /chessTournament: versionOf\(query\.get\('ajedrez'\)\)/);
  assert.doesNotMatch(read('shared/torneo/version.js'), /ajedrez/i);
  // direcciones: las cuatro de §13, «nuevo» delante de «:code», y cada una con su pantalla
  const mine = ROUTES.filter(([path]) => path.startsWith('/ajedrez/torneo'));
  assert.deepEqual(mine.map(([path, file]) => [path, file]), [['/ajedrez/torneo/nuevo', 'torneo-ajedrez-nuevo'], ['/ajedrez/torneo/:code', 'torneo-ajedrez'], ['/ajedrez/torneo/:code/mandos', 'torneo-ajedrez-mandos'], ['/ajedrez/torneo/:code/pizarra', 'torneo-ajedrez-pizarra']]);
  for (const [path, file, o] of mine) { assert.equal(o.game, 'classics', path); assert.ok((o.auth ?? 'user') === 'user', `${path}: siempre con cuenta`); assert.match(read(`public/js/views/${file}.js`), /export (default|\{[^}]*\bas default\b)/, file); }
  assert.ok(!/^[A-HJ-NP-Z2-9]{5}$/.test('NUEVO'), '«nuevo» no puede ser el código de un torneo');
  assert.deepEqual(roomTarget({ code: 'KM7RT', game: CHESS_TOURNAMENT.game }), ['/ajedrez/torneo/:code', { params: { code: 'KM7RT' } }]);
  assert.deepEqual(roomTarget({ code: 'KM7RT', game: 'tournament' }), ['/torneo/:code', { params: { code: 'KM7RT' } }], 'el del Trivial, donde siempre');
  // un solo sitio: el hub está en la lista, delante de las mesas, y lib/hub.js le avisa del permiso en línea
  assert.ok(GAMES.indexOf(CHESS_TOURNAMENT.hub) >= 0 && GAMES.indexOf(CHESS_TOURNAMENT.hub) < GAMES.indexOf('tableRooms'));
  assert.match(read('server/realtime/lib/hub.js'), /chessTournaments\?\.permissionChanged\(userId\)/); assert.match(read('server/index.js'), /tableRooms\?\.recover\(\);\s*\n\s*ctx\.services\.chessTournaments\?\.recover\(\)/);
  const global = read('public/js/online/global.js');
  assert.match(global, /import\('\.\/chess-tournament-global\.js'\)/); for (const name of ['torneo-ajedrez', 'torneo-ajedrez-pizarra', 'torneo-ajedrez-mandos']) assert.ok(global.includes(`'${name}'`), `${name}: ahí no se interrumpe`);
});

test('los archivos del paso 0 están, con lo que exportan', async () => {
  for (const path of ['shared/clasicos/ajedrez/torneo.js', 'shared/clasicos/ajedrez/torneo-online.js', 'shared/clasicos/ajedrez/version.js', 'server/realtime/tournament-chess.js', 'server/db/migrations/640_chess_tournaments.js', 'public/js/ui/torneo-ajedrez/piezas.js',
    'public/css/views/torneo-ajedrez-piezas.css', 'public/js/art/torneo/copa-ajedrez.js', 'public/js/online/chess-tournament-global.js', 'public/dev/torneo-ajedrez-ejemplos.js', 'tests/torneo-ajedrez-forma.js']) assert.ok(exists(path), path);
  for (const name of ['fromBase', 'standing', 'ranking', 'nextRound', 'seeds', 'semis', 'cupColours', 'winner', 'finale', 'medals', 'cutReport', 'canCut', 'canReach', 'gamesLeft', 'roundsFor', 'hasCup', 'daysPlan', 'fitDay', 'finalDay', 'todayMinutes', 'worth', 'proposal', 'dayMinutes', 'before']) assert.equal(typeof R[name], 'function', `torneo.js: ${name}`);
  const pieces = read('public/js/ui/torneo-ajedrez/piezas.js');
  for (const name of ['mini', 'rey', 'reloj', 'Cuadro', 'cuadroDe', 'anima', 'pasa', 'corona', 'chapa', 'recorrido', 'hechos', 'Hechos', 'Dias', 'diasDe', 'punto', 'cuantos', 'ganadas', 'persona', 'piezasCss', 'PIECES_CSS']) assert.match(pieces, new RegExp(`export (async )?(function|const) ${name}\\b`), `piezas.js: ${name}`);
  assert.match(pieces, /export \{[^}]*\bcopaAjedrez\b[^}]*\bmedalla\b[^}]*\} from '\/js\/art\/torneo\/copa-ajedrez\.js'/); assert.match(pieces, /import \{ facts, follow \} from '\/js\/views\/ajedrez\/voz\.js'/, 'lo que ha hecho cada persona: la misma facts() del juego');
  assert.doesNotMatch(read('public/js/art/torneo/copa-ajedrez.js'), /copas\.js'/, 'la Copa no depende de copas.js, que lo está cambiando otra rama');
  const css = read('public/css/views/torneo-ajedrez-piezas.css');
  for (const cls of ['.ta-mini', '.ta-rey', '.ta-reloj', '.ta-hechos', '.ta-cal', '.ta-cuadro', '.ta-cuadro.es-alto', '.es-mini .ta-cu__cinta', '.es-solo .ta-cu__f', '.es-copa .ta-cu__m', '.ta-cu__tapa']) assert.ok(css.includes(`${cls} `) || css.includes(`${cls},`), `torneo-ajedrez-piezas.css: ${cls}`);
  assert.doesNotMatch(read('public/js/ui/torneo-ajedrez/piezas.js') + read('public/js/art/torneo/copa-ajedrez.js'), /\bstyle="/, 'ningún style escrito en el HTML');
});

/* ------------------------------------------------------------------ */
/* los ejemplos                                                         */
/* ------------------------------------------------------------------ */
test('los ejemplos: hechos a máquina, con la forma exacta, dentro de su tope y sin nada que esa conexión no deba ver', (t) => {
  assert.equal(read('public/dev/torneo-ajedrez-ejemplos.js'), fileText(made), `los ejemplos no son los que salen de las reglas: node tests/torneo-ajedrez-ejemplos-kit.js --escribir (${FILE})`);
  assert.ok(states.length >= 90 && Object.keys(BOARDS).length >= 4);
  for (const [name, msg] of states) {
    assert.ok(INFO[name]?.about && ['player', 'board', 'host'].includes(INFO[name].role), name);
    assert.deepEqual(stateProblems(whole(msg)), [], name); assert.deepEqual(leakProblems(msg, INFO[name].role), [], name); assert.equal(sizeProblem(whole(msg)), null, name);
    assert.deepEqual(JSON.parse(JSON.stringify(msg)), msg, name);
    assert.equal(msg.you === null, INFO[name].role !== 'player', `${name}: «you», solo a quien juega`);
  }
  for (const [name, msg] of Object.entries(BOARDS)) { assert.deepEqual(boardsProblems(msg), [], name); assert.equal(sizeProblem(msg), null, name); }
  const size = (msg) => Buffer.byteLength(JSON.stringify(msg));
  t.diagnostic(`${states.length} ct_state; el mayor sin la gente, ${Math.max(...states.map(([, m]) => size({ ...m, people: undefined })))} bytes; con ella, ${Math.max(...states.map(([, m]) => size(whole(m))))}; ct_boards, ${Math.max(...Object.values(BOARDS).map(size))}`);
});

test('los ejemplos: un momento de cada, para cada papel, y el cuadro en cada estado', () => {
  const has = (what, test) => assert.ok(states.some(([name, m]) => test(m, INFO[name])), `ningún ejemplo de: ${what}`);
  for (const phase of PHASES) for (const role of ['player', 'board', 'host']) if (!(phase === 'pairs' && role === 'host') && !(['dayend', 'semis', 'final'].includes(phase) && role === 'host')) has(`${phase} para ${role}`, (m, i) => m.tour.phase === phase && i.role === role);
  for (const stage of STAGES) for (const phase of ['pairs', 'between']) has(`${phase} en ${stage}`, (m) => m.tour.phase === phase && m.tour.stage === stage);
  for (const state of online.YOU_STATES) has(`you.state ${state}`, (m) => m.you?.state === state);
  for (const cup of online.YOU_CUP) has(`you.cup ${cup}`, (m) => m.you?.cup === cup);
  for (const state of online.CUP_STATES) has(`una partida del cuadro en ${state}`, (m) => [...(m.tour.cup?.semis ?? []), m.tour.cup?.final].some((g) => g?.state === state));
  for (const state of online.TABLE_STATES) has(`una mesa en ${state}`, (m) => m.tour.tables.some((x) => x.state === state));
  for (const by of online.PAUSES) has(`pausa ${by}`, (m) => m.tour.paused?.by === by);
  for (const what of online.MISSING) has(`falta alguien: ${what}`, (m) => m.host?.missing?.what === what);
  for (const kind of online.KINDS) for (const mode of online.MODES) if (kind === 'class' ? mode === 'days' : mode === 'today') has(`${kind} ${mode}`, (m) => m.tour.kind === kind && m.tour.mode === mode);
  // los papeles del reparto
  has('juega', (m) => m.you?.state === 'playing' && m.tour.phase === 'round'); has('descansa', (m) => m.you?.state === 'resting' && m.tour.phase === 'round'); has('descansa en semifinales', (m) => m.you?.state === 'resting' && m.tour.stage === 'semis');
  has('ha perdido', (m) => m.you?.state === 'done' && m.you.log.at(-1)?.got === 0); has('0 puntos', (m) => m.you?.half === 0 && m.tour.round >= 2); has('llega tarde', (m) => m.you?.state === 'late');
  has('vuelve', (m) => m.tour.phase === 'lobby' && m.you?.log.some((l) => l.rival === null && l.got === R.HALF.off) && !m.you.missed); has('vuelve quien perdió su sitio', (m) => m.you?.missed && m.you.cup === 'bronze');
  has('mirando la pizarra', (m) => m.tour.reveal === true && m.tour.cup === null); has('en semifinales', (m) => m.you?.cup === 'semis' && m.tour.phase === 'cup'); has('no está y tenía los mismos puntos', (m) => m.you?.tied === true);
  has('pasa a la final', (m) => m.you?.cup === 'final' && m.tour.phase === 'semis'); has('bronce', (m) => m.you?.cup === 'bronze' && m.tour.phase === 'semis'); has('finalista', (m) => m.you?.cup === 'final' && m.tour.stage === 'final' && m.tour.phase !== 'ceremony');
  has('plata', (m) => m.you?.cup === 'silver'); has('quien gana', (m) => m.you && m.tour.champion === m.you.id && m.you.prize.cup); has('¡puedes llegar!', (m) => m.you?.can === true); has('te quedan 2 o 3', (m) => m.you?.left[0] === 2 && m.you.left[1] === 3);
  // el cuadro
  has('recién hecho', (m) => m.tour.cup?.semis?.every((g) => g.state === 'wait')); has('una semifinal acabada', (m) => m.tour.cup?.semis?.filter((g) => g.state === 'done').length === 1 && m.tour.cup.final.ids.filter(Boolean).length === 1);
  has('cortita anunciada', (m) => m.tour.cup?.semis?.some((g) => g.state === 'tie' && g.first !== null)); has('cortita en juego', (m) => m.tour.cup?.semis?.some((g) => g.leg === 2 && g.state === 'playing')); has('cortita en la final', (m) => m.tour.cup?.final.state === 'tie');
  has('una guardada a medias', (m) => m.tour.cup?.semis?.some((g) => g.state === 'saved')); has('falta una persona', (m) => m.host?.missing?.ids.length === 1 && m.host.missing.what === 'semis'); has('faltan dos', (m) => m.host?.missing?.ids.length === 2);
  has('con un hueco', (m) => m.tour.cup?.semis?.flatMap((g) => g.ids).filter((x) => x === null).length === 1); has('con 7 personas: solo la final', (m) => m.tour.cup && m.tour.cup.semis === null && m.tour.semis === false);
  has('con la Copa', (m) => m.tour.champion !== null && m.tour.cup.semis); has('tres bronces o más, o uno solo', (m) => m.tour.medals?.bronze.length === 1);
  has('lo del docente: por qué estas cuatro', (m) => m.host?.cut?.out.length > 0); has('a quién conviene esperar', (m) => m.host?.key?.length > 0); has('lo de hoy, con lo que quedó a medias', (m) => m.host?.today?.resume > 0);
  has('final acabada, sin decir quién gana', (m) => m.tour.phase === 'final' && m.tour.finale?.over && m.tour.cup.final.won === null); has('gente nueva', (m) => m.people?.length === 10);
  // tres torneos distintos, y cada ejemplo, con su gente
  assert.deepEqual(Object.keys(PEOPLE), ['muestras', 'faltas', 'amigos']); assert.deepEqual([PEOPLE.muestras.length, PEOPLE.faltas.length, PEOPLE.amigos.length], [19, 10, 7]);
  assert.deepEqual(new Set(states.map(([, m]) => m.tour.id)).size, 3);
});

test('las partidas de los ejemplos son legales, y los tableros, los suyos', () => {
  let games = 0;
  for (const [name, msg] of states) {
    for (const l of msg.you?.log ?? []) if (l.moves !== undefined) { games += 1; const g = replay(l.moves); assert.equal(movesOf(g.moves).length * 4 <= l.moves.length, true, name); if (l.got !== 1 && g.end) assert.equal(g.end.winner === l.colour, l.got === 2, `${name}: la ronda ${l.round} no acaba como dice`); }
    if (msg.tour.finale?.moves) { const g = replay(msg.tour.finale.from + msg.tour.finale.moves); assert.ok(g.end, `${name}: la final repetida llega hasta el final`); assert.equal(movesOf(msg.tour.finale.moves).length, TIMINGS.replayMoves); }
  }
  assert.ok(games > 40, String(games));
  assert.equal(replay(FINAL).end.reason, 'mate');
  for (const [name, msg] of Object.entries(BOARDS)) for (const x of msg.tables) assert.ok(x.c.every((ms) => ms > 0 && ms <= 10 * 60_000), `${name}: relojes del tablero ${x.n}`);
});

test('quitar o añadir un campo en cualquier ejemplo se nota', () => {
  let tried = 0;
  const every = (value, visit) => { if (value && typeof value === 'object') for (const key of Object.keys(value)) { if (!Array.isArray(value)) visit(value, key); every(value[key], visit); } };
  const MAY = new Set(['people', 'host', 'rid', 'reveal', 'half', 'cup', 'tied', 'can', 'missed', 'moves', 'key', 'today', 'n']);       // los que pueden faltar: quitarlos se nota por lo que cuadra, no siempre por la forma
  for (const [name, msg] of states) {
    const copy = structuredClone(whole(msg));
    every(copy, (owner, key) => {
      if (MAY.has(key) && !(key === 'cup' && owner === copy.tour) && !(key === 'n' && owner !== copy.tour.ahead?.[0])) return;
      const keys = Object.entries(owner);
      delete owner[key]; tried += 1;
      assert.notEqual(stateProblems(copy).length, 0, `${name}: sin «${key}» no se queja nadie`);
      for (const k of Object.keys(owner)) delete owner[k];
      Object.assign(owner, Object.fromEntries(keys));
    });
    assert.deepEqual(copy, whole(msg));
    assert.notEqual(stateProblems({ ...copy, extra: 1 }).length, 0);
    for (const part of ['tour', 'you', 'host']) if (copy[part]) assert.notEqual(stateProblems({ ...copy, [part]: { ...copy[part], extra: 1 } }).length, 0, `${name}: ${part}`);
    if (copy.tour.cup) assert.notEqual(stateProblems({ ...copy, tour: { ...copy.tour, cup: { ...copy.tour.cup, order: [1, 2, 3, 4] } } }).length, 0, `${name}: el orden de las cuatro no cabe en «cup»`);
  }
  assert.ok(tried > 5000, String(tried));
  for (const [name, msg] of Object.entries(BOARDS)) { const [first, ...rest] = msg.tables, { k, ...less } = first; assert.notEqual(boardsProblems({ ...msg, tables: [less, ...rest] }).length, 0, name); assert.notEqual(boardsProblems({ ...msg, tables: [{ ...first, won: 'w' }, ...rest] }).length, 0, name); }
});

test('lo que no puede viajar se ve en el texto: puntos ajenos, resultados, lo del docente, la final y el cuadro antes de tiempo', () => {
  const E = (name) => structuredClone(EXAMPLES[name]), leaks = (msg, role) => leakProblems(msg, role).length > 0;
  // lo del docente, a un portátil o a la pizarra
  const mandos = E('mandos'); assert.ok(leaks({ ...E('juega'), host: mandos.host }, 'player')); assert.ok(leaks({ ...E('directo-pizarra'), host: mandos.host }, 'board')); assert.ok(leaks({ ...E('directo-pizarra'), you: E('juega').you }, 'board'));
  assert.deepEqual(leakProblems(EXAMPLES['amigos-espera'], 'player'), [], 'con amigos, quien lo lleva también juega');
  // los puntos de otra persona, aunque sea en un campo con otro nombre de sitio
  const entre = E('entre-pizarra'); entre.tour.tables = [{ n: 1, white: 100, black: 101, state: 'done', half: 4 }]; assert.ok(leaks(entre, 'board'));
  const lista = E('directo-pizarra'); lista.tour.tables[2].won = 'b'; assert.ok(leaks(lista, 'board'), 'quién ha ganado cada mesa, en lista');
  // la final, antes de la ceremonia
  const final = E('final-acabada-pizarra'); final.tour.cup.final.won = 104; assert.ok(leaks(final, 'board')); assert.notEqual(stateProblems(whole(final)).length, 0);
  const copa = E('final-pizarra'); copa.tour.champion = 104; assert.ok(leaks(copa, 'board'));
  // el cuadro, antes de que la pizarra acabe de enseñarlo
  const mira = E('mira-la-pizarra'); mira.tour.cup = E('cuadro-pizarra').tour.cup; assert.ok(leaks(mira, 'player')); const mia = E('mira-la-pizarra'); mia.you.cup = 'semis'; assert.ok(leaks(mia, 'player'));
  // el orden de las cuatro y a cuánto se quedó nadie
  const cuadro = E('cuadro-pizarra'); cuadro.tour.cup.seeds = [104, 110, 100, 118]; assert.ok(leaks(cuadro, 'board')); const corte = E('no-entra'); corte.tour.cut = E('porque').host.cut; assert.ok(leaks(corte, 'player'));
  // y en los ejemplos, de verdad: ni un alumno ni la pizarra reciben la palabra «host» fuera de `hostId`
  for (const [name, msg] of states) if (INFO[name].role !== 'host' && !(msg.tour.kind === 'friends' && msg.you?.id === msg.tour.hostId)) assert.doesNotMatch(JSON.stringify(msg), /"(host|cut|key|today|missing|results|flags|undo)":/, name);
  for (const [name, msg] of states) if (msg.tour.phase !== 'ceremony') assert.equal(msg.tour.cup?.final.won ?? null, null, name);
});

test('el torneo de las muestras cuadra con las reglas, y es el de las pantallas aprobadas', () => {
  const P = (i) => 100 + i, [BRISA, MAREA, TORNILLO, FOSIL, TREBOL, QUASAR] = [0, 4, 8, 9, 10, 18].map(P), { tras2, cuadro, final, faltas, amigos } = made.CHECKS;
  assert.deepEqual([...tras2.can].sort(), [BRISA, MAREA, TORNILLO, FOSIL, TREBOL, QUASAR].sort(), 'tras la ronda 2, a quién se le dice «¡Puedes llegar a semifinales!»');
  assert.deepEqual(cuadro.seeds, [MAREA, TREBOL, BRISA, QUASAR], 'las cuatro, de quien llegó por delante a quien llegó detrás'); assert.equal(cuadro.why, 'power', 'había empate a puntos: han contado los puntos de los rivales');
  assert.deepEqual(cuadro.out, [{ id: TORNILLO, why: 'power', last: 4.5, own: 4 }], 'Tornillo, con los mismos 2½ puntos, se queda fuera: sus rivales suman 4 y los de Quasar, 4½');
  // Brisa y Trébol acaban de jugar entre sí en la ronda 3: no vale 2.ª con 3.ª, así que 1.ª con 3.ª y 2.ª con 4.ª. Y en cada una, blancas y negras como en las muestras
  assert.deepEqual(cuadro.semis, [[MAREA, BRISA], [QUASAR, TREBOL]]); assert.deepEqual(cuadro.first, [MAREA, TREBOL]);
  assert.deepEqual(final, { champion: MAREA, medals: { silver: QUASAR, bronze: [BRISA, TREBOL] }, final: [MAREA, QUASAR] }, 'una Copa, una plata y dos bronces');
  assert.deepEqual(R.finalDay({ semis: 7 }), { minutes: 7, total: 38 }, 'semifinales enteras y final el mismo día, con 45 minutos de clase');
  // el segundo torneo: quien se ganó la semifinal faltó, y era quien había ganado las dos partidas del primer día
  assert.deepEqual(faltas.lack, [faltas.falta]); assert.ok(faltas.want.includes(faltas.falta));
  // el tercero: tablas en la final, y la cortita la gana quien lleva negras en ella, que llevaba blancas en la primera
  assert.equal(amigos.champion, amigos.white); assert.equal(amigos.medals.bronze.length, 1);
  // … y son las mismas personas, parejas y resultados que public/dev/torneo-ajedrez.datos.js, mientras exista (se quita al cerrar la obra)
  if (exists('public/dev/torneo-ajedrez.datos.js')) {
    const src = read('public/dev/torneo-ajedrez.datos.js');
    assert.deepEqual(JSON.parse(src.match(/const GENTE = (\[[\s\S]*?\]);\nexport/)[1].replace(/'/g, '"')), GENTE);
    assert.deepEqual(JSON.parse(src.match(/RONDAS = (\[[\s\S]*?\n\]);/)[1].replace(/\/\/.*$/gm, '').replace(/(descansa|mesas):/g, '"$1":').replace(/,(\s*\])/g, '$1')), RONDAS);
    assert.equal(src.match(/export const FINAL = '([a-h1-8]+)'/)[1], FINAL);
    assert.deepEqual(JSON.parse(src.match(/export const SEMIS = (\[\[.*?\]\]), TABLEROS = (\[.*?\]);/).slice(1).join('|').replace(/quien\((\d+)\)/g, '$1').replace('|', ',"|",').replace(/^/, '[').replace(/$/, ']')).filter((x) => x !== '|'), [[[4, 0], [18, 10]], [2, 5]]);
    const semis = EXAMPLES['semis-pizarra'].tour.cup.semis; assert.deepEqual(semis.map((g) => [g.n, g.ids]), [[2, [MAREA, BRISA]], [5, [QUASAR, TREBOL]]]);
  }
});
