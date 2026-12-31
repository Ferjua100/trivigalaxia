// Torneo de ajedrez · LA FORMA EXACTA de un `ct_state` y de un `ct_boards` (docs/TORNEO-AJEDREZ.md §8.2 y §8.3), y lo que no puede llevar según quién lo
// reciba (§9.2 y §16, «Privacidad»). Es el acuerdo entre quien hace el torneo y las mesas (lo que sale por el cable) y quien hace las pantallas (lo que pintan):
// lo cumplen los ejemplos de public/dev/torneo-ajedrez-ejemplos.js y lo tendrá que cumplir el servidor.
//
//   stateProblems(msg)            [] si el `ct_state` está bien; si no, qué campo falta, sobra o no es lo que tiene que ser, y lo que no cuadra por dentro
//   leakProblems(msg, role)       lo que esa conexión no debería ver. Se busca en el TEXTO del mensaje. role: 'player' | 'board' (la pizarra) | 'host' (el docente)
//   boardsProblems(msg)           lo mismo, de un `ct_boards`
//   sizeProblem(msg)              null, o cuánto se pasa de su tope (§8.6)
//
// Lo que este acuerdo añade a §8.2, porque sin ello no se podía pintar (paso 0): `tour.semis` (¿hay semifinales?, desde la ronda 1), `you.missed` (se
// ganó un sitio y no pudo venir: quién jugó) y `tour.ahead[].n` (cuántas personas, cuando no caben sus nombres).
import { ENDS } from '../shared/clasicos/ajedrez/opciones.js';
import { CUP_STATES, FLAGS, KINDS, LIMITS, MISSING, MODES, MOMENTS, PAUSES, PHASES, PLAYING, RESULTS, S2C, STAGES, TABLE_STATES, WHYS, YOU_CUP, YOU_STATES } from '../shared/clasicos/ajedrez/torneo-online.js';
import { MINUTES } from '../shared/clasicos/ajedrez/torneo.js';

// Cada pieza: (valor, sitio, apuntar) → nada. `apuntar` recibe lo que está mal.
const is = (name, test) => (v, at, bad) => { if (!test(v)) bad(`${at}: se esperaba ${name} y hay ${JSON.stringify(v)?.slice(0, 60)}`); };
const text = is('un texto', (v) => typeof v === 'string' && v.length > 0), anyText = is('un texto', (v) => typeof v === 'string'), flag = is('sí o no', (v) => typeof v === 'boolean'), yes = is('true', (v) => v === true);
const count = is('un entero desde cero', (v) => Number.isInteger(v) && v >= 0), time = is('una hora', (v) => Number.isInteger(v) && v > 1e12), id = is('una cuenta', (v) => Number.isInteger(v) && v > 0);
const oneOf = (list) => is(list.join('|'), (v) => list.includes(v));
const orNull = (what) => (v, at, bad) => { if (v !== null) what(v, at, bad); };
const listOf = (what, { min = 0, max = Infinity } = {}) => (v, at, bad) => { if (!Array.isArray(v)) return void bad(`${at}: se esperaba una lista`); if (v.length < min || v.length > max) bad(`${at}: tiene ${v.length}`); v.forEach((x, i) => what(x, `${at}[${i}]`, bad)); };
/** Ni un campo de más ni uno de menos. `extra`: los que pueden faltar. */
const object = (fields, extra = {}) => (v, at, bad) => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return void bad(`${at}: se esperaba un objeto y hay ${JSON.stringify(v)?.slice(0, 60)}`);
  for (const key of Object.keys(fields)) if (!Object.hasOwn(v, key)) bad(`${at}.${key}: falta`);
  for (const [key, value] of Object.entries(v)) { const what = fields[key] ?? extra[key]; if (what) what(value, `${at}.${key}`, bad); else bad(`${at}.${key}: sobra`); }
};
const code = is('un código', (v) => /^[A-HJ-NP-Z2-9]{5}$/.test(v)), day = is('un día', (v) => /^20\d\d-[01]\d-[0-3]\d$/.test(v)), half = count, colour = oneOf(['w', 'b']), tableN = is('un tablero', (v) => Number.isInteger(v) && v >= 1 && v <= 20);
const moves = is('unas jugadas', (v) => typeof v === 'string' && /^([a-h][1-8][a-h][1-8][qrbn]?)*$/.test(v));

/** Una partida del cuadro. `ids`: en el orden del dibujo (en una semifinal, blancas y negras; en la final, quien viene de cada semifinal), sin decir quién iba 1.ª ni 4.ª. */
const GAME = object({ n: orNull(tableN), ids: listOf(orNull(id), { min: 2, max: 2 }), state: oneOf(CUP_STATES), leg: oneOf([1, 2]), first: orNull(id), won: orNull(id) });
const TOUR = {
  id, code, kind: oneOf(KINDS), mode: oneOf(MODES), title: anyText, phase: oneOf(PHASES), stage: oneOf(STAGES), phaseEndsAt: orNull(time), paused: orNull(object({ by: oneOf(PAUSES) })),
  round: count, rounds: orNull(count), semis: orNull(flag), minutes: oneOf(MINUTES), mates: count, help: flag, hostId: orNull(id), here: count, total: count, resting: orNull(id),
  days: orNull(listOf(object({ day, rounds: listOf(count), semis: flag, final: flag }, { today: yes }), { min: 1 })),
  tables: listOf(object({ n: tableN, white: id, black: id, state: oneOf(TABLE_STATES) }), { max: 20 }),
  finale: orNull(object({ from: orNull(moves), moves, over: flag })),
  ahead: listOf(object({ half, ids: listOf(id) }, { n: count })), moments: listOf(object({ kind: oneOf(MOMENTS), id, text })),
  cup: orNull(object({ semis: orNull(listOf(GAME, { min: 2, max: 2 })), final: GAME, minutes: oneOf([10, 7, 5]), why: orNull(oneOf(WHYS)) })),
  champion: orNull(id), medals: orNull(object({ silver: id, bronze: listOf(id, { max: 4 }) })),
};
const PRIZE = object({ coins: count, xp: count, finish: flag, cup: flag, place: orNull(oneOf([1, 2, 3])), why: orNull(oneOf(['games', 'day', 'people'])) });
const YOU = {
  id, state: oneOf(YOU_STATES), wins: count, left: listOf(count, { min: 2, max: 2 }), table: orNull(object({ n: tableN, code })), rival: orNull(id), colour: orNull(colour),
  log: listOf(object({ round: count, rival: orNull(id), colour: orNull(colour), got: oneOf([0, 1, 2]) }, { moves })), prize: orNull(PRIZE),
};
const YOU_MAY = { half, cup: oneOf(YOU_CUP), tied: yes, can: yes, missed: object({ what: oneOf(['semis', 'final']), by: listOf(id, { min: 1, max: 2 }) }) };
const HOST = {
  all: listOf(object({ id, here: flag }, { half })), results: listOf(object({ n: tableN, won: oneOf(RESULTS), reason: oneOf(Object.keys(ENDS)) })), undo: orNull(object({ n: tableN, until: time })),
  flags: listOf(object({ n: tableN, why: oneOf(FLAGS) })), missing: orNull(object({ what: oneOf(MISSING), ids: listOf(id, { min: 1 }), next: listOf(id), day: orNull(day), minutes: object({ wait: count, next: count }) })),
  cut: orNull(object({ last: id, out: listOf(object({ id, why: oneOf(WHYS), last: is('un número', Number.isFinite), own: is('un número', Number.isFinite) })) })),
};
const HOST_MAY = { key: listOf(id), today: object({ minutes: count, resume: count }), last: listOf(object({ n: tableN, white: orNull(id), black: orNull(id), won: oneOf(RESULTS), reason: oneOf(Object.keys(ENDS)), cup: flag }), { min: 1, max: 20 }) };
const PERSON = object({ id, username: text, equipped: object({ avatar: text, frame: text, title: text, guide: text }) });
const STATE = object({ t: oneOf([S2C.state]), serverTime: time, tour: object(TOUR, { reveal: yes }), you: orNull(object(YOU, YOU_MAY)) }, { people: listOf(PERSON, { min: 1, max: 41 }), host: object(HOST, HOST_MAY), rid: text });

export function stateProblems(msg) {
  const out = [], bad = (what) => out.push(what);
  STATE(msg, 'ct_state', bad);
  if (out.length) return out;
  const { tour, you, host = null, people = null } = msg, { cup, tables } = tour, seated = tables.flatMap((x) => [x.white, x.black]), inCup = cup ? [...(cup.semis ?? []), cup.final] : [];
  const need = (ok, what) => { if (!ok) bad(what); };
  // ── el momento
  need(tour.phase !== 'semis' || tour.stage === 'semis', 'tour.stage: en `semis` es «semis»'); need(!['final', 'ceremony'].includes(tour.phase) || tour.stage === 'final', 'tour.stage: en `final` y `ceremony` es «final»');
  need(tour.round === 0 ? tour.phase === 'lobby' : tour.rounds !== null && tour.semis !== null, 'tour.rounds y tour.semis: se fijan con la ronda 1');
  need(PLAYING.includes(tour.phase) || tables.every((x) => x.state !== 'playing'), 'tour.tables: fuera de una ronda no hay mesas en juego');
  need(tour.phase !== 'pairs' || tables.every((x) => x.state === 'paused'), 'tour.tables: en `pairs`, las parejas, con los relojes parados');
  need(tour.here <= tour.total, 'tour.here: más gente que apuntada');
  need(tour.kind !== 'friends' || (tour.title === '' && tour.hostId !== null), 'tour: con amigos no hay título, y lo lleva alguien');
  need(tour.days === null || tour.mode === 'days', 'tour.days: solo por jornadas');
  // ── las mesas: nadie en dos, y quien descansa no juega
  need(new Set(seated).size === seated.length, 'tour.tables: alguien en dos mesas'); need(new Set(tables.map((x) => x.n)).size === tables.length, 'tour.tables: un número de tablero repetido');
  need(tour.resting === null || !seated.includes(tour.resting), 'tour.resting: descansa y juega');
  // ── el cuadro
  need(!tour.reveal || (cup === null && you?.cup === undefined), 'tour.reveal: mientras vuelan las caras no van ni `cup` ni `you.cup`');
  need(cup === null || tour.stage !== 'rounds' || ['between', 'cup', 'dayend', 'lobby'].includes(tour.phase), 'tour.cup: aún se están jugando las rondas');
  need(cup === null || (cup.semis === null) === (tour.semis === false), 'tour.cup.semis: null solo si no hay semifinales');
  for (const [i, game] of inCup.entries()) {
    const at = `tour.cup.${cup.semis && i < 2 ? `semis[${i}]` : 'final'}`, ids = game.ids.filter((x) => x !== null);
    need(new Set(ids).size === ids.length, `${at}.ids: la misma persona dos veces`);
    need(game.won === null || (game.state === 'done' && ids.includes(game.won)), `${at}.won: solo al acabar, y de quien la juega`);
    need(game.first === null || (ids.includes(game.first) && (game.state === 'tie' || game.leg === 2)), `${at}.first: solo en la cortita, y de quien la juega`);
    need((game.state !== 'tie' && game.leg !== 2) || game.first !== null || game.state === 'done' || game.state === 'saved', `${at}.first: en la cortita se dice quién pasa si vuelven a empatar`);
    need(game.state !== 'tie' || game.leg === 1, `${at}.leg: «tie» es de la primera partida`);
    need(game.state === 'wait' || game.state === 'saved' || game.state === 'done' || game.n !== null, `${at}.n: en juego, con su tablero`);
    need(game.state !== 'playing' || (ids.length === 2 && tables.some((x) => x.n === game.n && ids.includes(x.white) && ids.includes(x.black))), `${at}: en juego, y no está entre las mesas`);
  }
  if (cup?.semis) { const four = cup.semis.flatMap((g) => g.ids).filter((x) => x !== null); need(new Set(four).size === four.length, 'tour.cup.semis: alguien en las dos'); }
  need(cup === null || tour.phase === 'ceremony' || cup.final.won === null, 'tour.cup.final.won: no va hasta `ceremony`');
  need((tour.phase === 'ceremony' && !tour.reveal) === (tour.champion !== null) && (tour.champion === null) === (tour.medals === null), 'tour.champion y tour.medals: solo en `ceremony` (a los portátiles, cuando la pizarra ha acabado de repetir la final), y juntas');
  if (tour.champion !== null) {
    const { silver, bronze } = tour.medals, all = [tour.champion, silver, ...bronze];
    need(cup !== null && cup.final.won === tour.champion && cup.final.ids.includes(silver) && silver !== tour.champion, 'tour.medals: Copa y plata, para quienes jugaron la final');
    need(new Set(all).size === all.length, 'tour.medals: una persona, una medalla'); need(tour.finale !== null && tour.finale.over, 'tour.finale: en `ceremony`, las últimas jugadas de la final');
    need(!cup?.semis || bronze.length >= 1, 'tour.medals.bronze: con semifinales son dos (más si alguien no pudo venir; una si alguien borró su cuenta)');
  }
  need(tour.ahead.every((g) => (g.ids.length > 0) !== (g.n !== undefined)), 'tour.ahead: los nombres, o cuántas personas son');
  need(tour.ahead.length === 0 || (cup === null && tour.round >= 2), 'tour.ahead: desde la ronda 2 y hasta que hay cuadro');
  // ── lo suyo
  if (you) {
    need(you.half === undefined ? cup !== null || tour.reveal === true : cup === null && !tour.reveal, 'you.half: no va desde que hay cuadro; antes, siempre');
    need(you.can === undefined || (cup === null && tour.round >= 2), 'you.can: desde la ronda 2 y hasta que hay cuadro');
    need(you.tied === undefined || (['cup', 'pairs'].includes(tour.phase) && you.cup === undefined && cup !== null), 'you.tied: solo en `cup` y el `pairs` siguiente, y a quien no entra');
    need(you.log.every((l) => l.moves === undefined) || ['between', 'dayend', 'ceremony'].includes(tour.phase), 'you.log[].moves: solo en `between`, `dayend` y `ceremony`');
    need(you.left[0] <= you.left[1], 'you.left: de menos a más');
    // en `pairs` ya se sabe con quién, con qué color y en qué tablero (está en tour.tables, con los relojes parados); la mesa se abre al empezar la ronda
    const mine = tables.find((x) => x.white === you.id || x.black === you.id) ?? null;
    need((you.table !== null) === (you.state === 'playing'), 'you.table: su mesa, mientras juega'); need(!you.table || you.table.n === mine?.n, 'you.table.n: el de su mesa');
    need(!mine || (you.rival === (mine.white === you.id ? mine.black : mine.white) && you.colour === (mine.white === you.id ? 'w' : 'b')), 'you.rival y you.colour: los de su mesa');
    need(mine || !['pairs', ...PLAYING].includes(tour.phase) || (you.rival === null && you.colour === null), 'you.rival: sin mesa en esta ronda, no hay rival');
    need((you.state === 'resting') === (tour.resting === you.id), 'you.state: «resting» es de quien descansa');
    need(you.prize === null || tour.phase === 'ceremony', 'you.prize: al entrar en `ceremony`');
    need(you.cup !== 'semis' || cup?.semis?.some((g) => g.ids.includes(you.id)), 'you.cup: «semis» es de quien está en una'); need(you.cup !== 'final' || cup?.final.ids.includes(you.id), 'you.cup: «final» es de quien la juega');
    need(you.cup !== 'silver' || tour.medals?.silver === you.id, 'you.cup: «silver», con la medalla dada'); need(you.missed === undefined || you.cup === 'bronze', 'you.missed: tiene su medalla de bronce');
    need(new Set(you.log.map((l) => l.round)).size === you.log.length && you.log.every((l) => l.round >= 1 && l.round <= tour.round && (l.rival === null) === (l.colour === null)), 'you.log: una línea por ronda, con rival y color o sin ninguno');
  }
  // ── lo del docente
  if (host) {
    need(new Set(host.all.map((p) => p.id)).size === host.all.length && host.all.length === tour.total, 'host.all: todas las personas apuntadas, una vez'); need(host.all.filter((p) => p.here).length === tour.here, 'host.all[].here: cuadra con tour.here');
    need((host.key === undefined && host.today === undefined) || tour.phase === 'lobby', 'host.key y host.today: solo en `lobby`'); need(host.results.every((r) => tables.some((x) => x.n === r.n && x.state === 'done')), 'host.results: de mesas acabadas');
    need(host.missing === null || host.missing.ids.every((x) => !host.all.find((p) => p.id === x)?.here), 'host.missing.ids: son quienes no están');
    need(host.cut === null || cup !== null, 'host.cut: desde que hay cuadro');
  }
  if (people) { const known = new Set(people.map((p) => p.id)); for (const one of [...seated, ...inCup.flatMap((g) => g.ids), tour.resting, tour.champion, you?.id, you?.rival, ...tour.ahead.flatMap((g) => g.ids), ...tour.moments.map((m) => m.id)]) need(one === null || one === undefined || known.has(one), `people: falta ${one}`); }
  return out;
}

const hits = (string, what) => string.split(what).length - 1;
/**
 * Lo que esa conexión no debería recibir. Se busca en el texto: no vale que la pantalla lo esconda.
 * @param {'player'|'board'|'host'} role player: quien juega (con amigos, también quien lo lleva) · board: la pizarra · host: el docente
 */
export function leakProblems(msg, role) {
  const out = [], json = JSON.stringify(msg), { tour, you = null, host } = msg, cup = tour?.cup ?? null;
  if (role === 'board' && you !== null) out.push('la pizarra no tiene `you`');
  if (role === 'board' && host !== undefined) out.push('las cosas de `host` no se mandan nunca a la pizarra');
  if (role === 'player' && host !== undefined && !(tour.kind === 'friends' && tour.hostId === you?.id)) out.push('`host` solo va a quien lleva el torneo');
  // con amigos lo lleva alguien que juega: ni puntos, ni resultados, ni a cuánto se quedó nadie
  if (role === 'player' && host !== undefined && (host.all.some((p) => p.half !== undefined) || host.results.length || host.cut !== null || host.last !== undefined)) out.push('con amigos, `host` va sin puntos, sin resultados y sin el corte');
  // sin `host`, los únicos puntos que viajan son los suyos y los de quienes van delante
  const where = host ? json.replace(`"host":${JSON.stringify(host)}`, '') : json;
  const halves = (you?.half !== undefined ? 1 : 0) + (tour?.ahead?.length ?? 0);
  if (hits(where, '"half":') !== halves) out.push(`puntos de otras personas: «half» sale ${hits(where, '"half":')} veces y tocaban ${halves}`);
  // quién ha ganado: solo en el cuadro. Las mesas no lo dicen, y la final, hasta la ceremonia
  const wons = cup ? (cup.semis ? 3 : 1) : 0;
  if (hits(where, '"won":') !== wons) out.push(`resultados en lista: «won» sale ${hits(where, '"won":')} veces y tocaban ${wons}`);
  if (cup && tour.phase !== 'ceremony' && cup.final.won !== null) out.push('quién ha ganado la final, antes de `ceremony`');
  if (tour?.phase !== 'ceremony' && (tour?.champion !== null || tour?.medals !== null)) out.push('Copa y medallas, antes de `ceremony`');
  // el orden de las cuatro, y a cuánto se quedó nadie
  for (const key of ['"seeds"', '"order"', '"line"', '"next":', '"luck"', '"power"', '"place":', '"own":', '"cut":']) if (hits(where, key) && !(['"power"', '"luck"'].includes(key) && cup?.why === key.slice(1, -1) && hits(where, key) === 1) && !(key === '"place":' && you?.prize && hits(where, key) === 1)) out.push(`no viaja: ${key}`);
  if (tour?.reveal && (cup !== null || you?.cup !== undefined)) out.push('el cuadro, antes de que la pizarra acabe de enseñarlo');
  if (role !== 'host' && you?.tied && you.cup !== undefined) out.push('`tied` es de quien no entra');
  return out;
}

const BOARD = object({ n: tableN, b: is('64 casillas', (v) => typeof v === 'string' && /^[KQRBNPkqrbnp.]{64}$/.test(v) && hits(v, 'K') === 1 && hits(v, 'k') === 1), t: colour, l: orNull(is('una jugada', (v) => /^[a-h][1-8][a-h][1-8]$/.test(v))),
  c: listOf(count, { min: 2, max: 2 }), k: flag, p: count }, { f: yes });      // f: la primera jugada, aparte: su reloj aún no corre
export function boardsProblems(msg) {
  const out = [], bad = (what) => out.push(what);
  object({ t: oneOf([S2C.boards]), serverTime: time, tables: listOf(BOARD, { max: 20 }) }, { rid: text })(msg, 'ct_boards', bad);
  if (!out.length && new Set(msg.tables.map((x) => x.n)).size !== msg.tables.length) bad('ct_boards.tables: un tablero dos veces');
  if (!out.length) for (const x of msg.tables) if ((x.p === 0) !== (x.l === null)) bad(`ct_boards.tables: el tablero ${x.n} lleva ${x.p} jugadas y la última es ${x.l}`);
  return out;
}

const bytes = (value) => Buffer.byteLength(JSON.stringify(value));
/** §8.6: `ct_state` con `people`, 9 KB; sin ella, 3 KB; lo que añade `host`, 3 KB; `ct_boards`, 3 KB. */
export function sizeProblem(msg) {
  if (msg.t === S2C.boards) return bytes(msg) > LIMITS.bytes.boards ? `ct_boards pesa ${bytes(msg)} bytes y el tope es ${LIMITS.bytes.boards}` : null;
  const { host, ...rest } = msg, base = bytes(rest), top = rest.people ? LIMITS.bytes.people : LIMITS.bytes.state;
  if (base > top) return `ct_state pesa ${base} bytes${rest.people ? ', con `people`,' : ''} y el tope es ${top}`;
  return host && bytes(host) > LIMITS.bytes.host ? `lo del docente pesa ${bytes(host)} bytes y el tope es ${LIMITS.bytes.host}` : null;
}
