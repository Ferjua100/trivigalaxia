// «El Gran Viaje» en línea · MENSAJES DE EJEMPLO, uno de cada clase (docs/TABLERO-ONLINE.md §4). Son la forma EXACTA de lo que manda el
// servidor: las demos y las pantallas se construyen con ellos sin esperar al motor, y tests/unit/tablero-contrato.test.js vigila que
// cuadren con las constantes de shared/tablero/online.js. Nombres inventados. Si cambia un mensaje, se cambia aquí y en el documento.
//
//   import { EXAMPLES, C2S_EXAMPLES } from '/dev/viaje-ejemplos.js';      EXAMPLES.destino → el `bd_room` de esa fase, visto por Nora (p1)
const NOW = 1_800_000_000_000;
const PACKS = [['espacio', 'Planeta Cosmos', 'Espacio', '🌌', 'rings'], ['animales', 'Planeta Fauna', 'Animales', '🦁', 'spots'], ['historia', 'Planeta Cronos', 'Historia', '🏛️', 'craters']]
  .map(([id, name, subject, emoji, style], i) => ({ id, name, subject, emoji, colors: [['#7C5CFF', '#4B3BC4', '#FFD166'], ['#FF9F43', '#C96A12', '#FFE0A3'], ['#C98B5B', '#7A4A2B', '#F2D6A2']][i], style, custom: false }));
const config = { map: { modo: 'voto', mapa: null }, emblems: 3, packs: ['espacio', 'animales', 'historia'], surprise: true, minis: true, clock: 30, quick: false, hurry: false };
const seat = (id, userId, name, avatar, more = {}) => ({ id, userId, name, avatar, frame: null, guide: 'lumi', level: 7, connected: true, ...more });
const players = [seat('p1', 11, 'Nora', 'michi'), seat('p2', 12, 'Leo', 'rayo', { guide: 'olmo' }), seat('p3', 13, 'Hugo', 'kira')];
const room = (phase, more = {}) => ({ code: 'KM7RT', game: 'board', phase, hostId: 'p1', maxPlayers: 6, config, packs: PACKS, players, map: null, restart: null, closesAt: null, clockAuto: false, ...more });
const lobbyYou = { id: 'p1', isHost: true, difficulty: 2, difficulties: [1, 2, 3], invited: [], moment: {} };

const stats = [['p1', 28, ['espacio'], 'empujon', 2], ['p2', 9, [], null, 1], ['p3', 22, ['historia'], 'carta', 3]];
const pawns = (patch = {}) => stats.map(([id, cell, emblems, item, hits]) => ({ id, cell, emblems, item, hits, away: false, gone: false, brought: false, ...patch[id] }));
const TRIP = { round: 2, mechanic: 'tren', minis: true, train: { lever: 'izquierda' } };
const game = (phase, more = {}) => ({
  id: 'g1', seq: 41, mapa: 'juguete', packs: ['historia', 'espacio', 'animales'], quick: false, trip: TRIP, agenda: null, clockEndsAt: NOW + 1_500_000, lastRound: false,
  phase, ms: 60_000, endsAt: NOW + 60_000, turn: 0, players: pawns(), now: null, question: null, whale: null, mini: null, final: null, events: [], ...more,
});
const you = (more = {}) => ({ ...lobbyYou, index: 0, guess: null, question: null, whale: null, mini: null, ...more });
/** Su momento, para los emotes (shared/emotes.js), mientras se ve la solución: en un turno, calma si ha fallado otra persona; en lo demás, para quien no ha fallado. */
const momentAt = ({ phase, question: open, turn }, { question, mini, index = 0 }) => ((phase === 'solucion' && !open.right && turn !== index) || (phase === 'ballena-segunda' && question.correct) || (phase === 'mini-solucion' && mini.well) ? { calma: true } : {});
const msg = (r, g = null, y = lobbyYou, rid) => ({ t: 'bd_room', ...(rid && { rid }), now: NOW, room: r, game: g, you: y });
const play = (g, y = {}) => msg(room('playing'), g, you({ moment: momentAt(g, y), ...y }));

const animal = { id: 'animales-2-121', packId: 'animales', d: 2, t: 'multiple', q: '¿Qué ave es esta?', options: ['Un cuervo', 'Una lechuza', 'Un águila', 'Una paloma'], image: { src: '/dev/viaje-ave.svg', alt: 'La silueta de un ave de pie, con la cara redonda y grandes ojos al frente', w: 320, h: 320 }, optionImages: null, sound: null };
const truth = { id: 'animales-1-087', packId: 'animales', d: 1, t: 'truefalse', q: 'Las hormigas pueden llevar cosas más pesadas que su cuerpo.', options: null, image: null, optionImages: null, sound: null };
const write = { id: 'mates-2-219', packId: 'mates', d: 2, t: 'write', q: '¿Cómo se llama el número de abajo de una fracción?', options: null, image: null, optionImages: null, kind: 'text', unit: null, maxLength: 30, sound: null };
const order = { id: 'historia-2-215', packId: 'historia', d: 2, t: 'order', q: 'Ordena el trabajo de una arqueóloga, de lo primero a lo último', options: null, image: null, optionImages: null, items: ['Limpia lo que encuentra', 'Lo lleva a un museo', 'Busca dónde excavar', 'Excava con cuidado'].map((text) => ({ text, image: null })), ends: ['Primero', 'Último'], sound: null };
const pairs = { left: ['Loro', 'Colibrí', 'Garza', 'Águila'].map((text) => ({ text, image: null })), right: ['Partir semillas duras', 'Pescar en la orilla', 'Desgarrar la carne', 'Sorber néctar'].map((text) => ({ text, image: null })) };
const lechuza = { correctAnswer: 1, explanation: 'La lechuza caza de noche. Su cara redonda le ayuda a oír hasta los ruidos más pequeños.' };

const asked = { kind: 'turn', why: 'emblema', packId: 'animales', try: 1, tries: 2, answered: [] };
const leos = { ...asked, why: 'casilla', packId: 'historia', tries: 1 }, watched = { ...order, id: '2-1-1', d: null };      // juega Leo y Nora mira
const mini = (id, more = {}) => ({ id, stage: 'juega', together: false, resting: [], part: 0, parts: [{ id: 'jugar', ms: 24_000 }], partEndsAt: NOW + 24_000, done: [], shared: {}, ...more });
const playing = (id, own, more, parts) => play(game('mini-juega', { turn: null, ms: parts?.[0].ms ?? 24_000, mini: mini(id, { ...more, ...(parts && { parts }) }) }), { mini: { n: 0, own, solution: null, well: null, cards: null, card: null } });

export const EXAMPLES = {
  sesion: { t: 'bd_session', now: NOW, on: true, canRooms: true, room: { code: 'KM7RT', phase: 'playing', here: false }, invites: [] },
  espera: msg(room('lobby', { closesAt: NOW + 1_800_000 }), null, lobbyYou, 'v3'),
  'mapa-voto': msg(room('map', { map: { stage: 'vote', endsAt: NOW + 15_000, votes: { p2: 'solar' }, among: ['estelar', 'solar', 'juguete'], winner: null, how: null, hops: null } })),
  'mapa-sorteo': msg(room('map', { map: { stage: 'draw', endsAt: NOW + 6_000, votes: { p1: 'juguete', p2: 'solar', p3: null }, among: ['solar', 'juguete'], winner: 'juguete', how: 'empate', hops: ['solar', 'juguete', 'solar', 'juguete'] } })),
  'mapa-presenta': msg(room('map', { map: { stage: 'show', endsAt: NOW + 6_000, votes: {}, among: ['juguete'], winner: 'juguete', how: 'empate', hops: null } })),

  turno: play(game('turno', { players: pawns({ p1: { cell: 29, brought: true } }), now: { retry: 'animales', brought: true, final: false }, events: [{ t: 'ronda', n: 2, agenda: null }, { t: 'turno', player: 0 }] })),
  numero: play(game('numero', { now: { item: 'dados', numbers: [2, 5] }, events: [{ t: 'objeto', player: 0, item: 'dados' }, { t: 'dado', player: 0, n: 2, second: 5 }] })),
  destino: play(game('destino', { now: { roll: 3, n: 3, comet: false, item: null, options: [{ id: 0, path: [29, 30, 0] }, { id: 25, path: [27, 26, 25] }] }, events: [{ t: 'dado', player: 0, n: 3 }] })),
  justo: play(game('destino', { now: { roll: 1, n: 1, comet: false, item: null, options: [{ id: 29, path: [29] }, { id: 27, path: [27] }] }, events: [{ t: 'dado', player: 0, n: 1 }, { t: 'justo', player: 0, n: 1, cells: [29] }] })),
  estrellitas: play(game('turno', { seq: 46, turn: 1, now: { retry: null, brought: false, final: false }, players: pawns({ p1: { item: 'dados', hits: 0 }, p2: { hits: 1 } }), events: [{ t: 'estrellita', player: 0, hits: 3 }, { t: 'regalo', player: 0, item: 'dados' }, { t: 'turno', player: 1 }] })),
  palanca: play(game('palanca', { now: { lever: 'izquierda', sides: { izquierda: [{ player: 0, from: 0, to: 21 }], derecha: [{ player: 0, from: 0, to: 6 }] } }, players: pawns({ p1: { cell: 0 } }), events: [{ t: 'mueve', player: 0, path: [29, 30, 0] }] })),
  planeta: play(game('planeta', { now: { packs: ['historia', 'espacio', 'animales'] } })),
  pregunta: play(game('pregunta', { ms: 20_000, endsAt: NOW + 20_000, question: asked, players: pawns({ p1: { cell: 29 } }), events: [{ t: 'mueve', player: 0, path: [29] }, { t: 'pregunta', player: 0, packId: 'animales', why: 'emblema' }] }), { question: { q: animal, answer: null, taken: false, solution: null, correct: null, before: null } }),
  solucion: play(game('solucion', { ms: 6_000, seq: 42, players: pawns({ p1: { cell: 29 } }), question: { ...asked, answered: ['p1'], right: false, next: 'segunda' } }), { question: { q: animal, answer: 0, taken: true, solution: lechuza, correct: false, before: null } }),
  'pregunta-mira': play(game('pregunta', { seq: 47, turn: 1, ms: 40_000, endsAt: NOW + 40_000, question: leos, players: pawns({ p2: { cell: 11 } }), events: [{ t: 'mueve', player: 1, path: [10, 11] }, { t: 'pregunta', player: 1, packId: 'historia', why: 'casilla' }] }), { question: { q: watched, answer: null, taken: false, solution: null, correct: null, before: null } }),
  'solucion-mira': play(game('solucion', { ms: 6_000, seq: 48, turn: 1, players: pawns({ p2: { cell: 11, hits: 2 } }), question: { ...leos, answered: ['p2'], right: true, next: null } }), { question: { q: watched, answer: [2, 3, 0, 1], taken: true, solution: { correctAnswer: [2, 3, 0, 1], explanation: 'Primero hay que saber dónde buscar. Lo que se encuentra se limpia antes de llevarlo al museo.' }, correct: true, before: null } }),
  'tren-y-turno': play(game('turno', { seq: 44, now: { retry: null, brought: false, final: false }, trip: { ...TRIP, round: 3 }, agenda: 'mini', players: pawns({ p1: { cell: 29, emblems: ['espacio', 'animales'] }, p3: { cell: 29, brought: true } }),
    events: [{ t: 'tren', path: [22, 23, 24, 25, 26, 27, 28, 29, 30, 0, 16, 17, 18, 19, 20, 21], moves: [{ player: 2, from: 22, to: 29 }] }, { t: 'ronda', n: 3, agenda: 'mini' }, { t: 'turno', player: 0 }] })),

  'ballena-pregunta': play(game('ballena-pregunta', { ms: 15_000, endsAt: NOW + 15_000, mapa: 'estelar', turn: null, trip: { round: 2, mechanic: 'ballena', minis: true }, question: { ...asked, kind: 'whale', why: 'ballena', packId: null }, whale: { can: ['p1', 'p2'], chosen: [] }, events: [{ t: 'anuncio', what: 'ballena' }] }), { question: { q: animal, answer: null, taken: false, solution: null, correct: null, before: null }, whale: { step: 'pregunta', stops: null, choice: null } }),
  'ballena-mira': play(game('ballena-pregunta', { ms: 15_000, endsAt: NOW + 15_000, mapa: 'estelar', turn: null, trip: { round: 6, mechanic: 'ballena', minis: true }, players: pawns({ p1: { emblems: ['espacio', 'animales', 'historia'] } }), question: { ...asked, kind: 'whale', why: 'ballena', packId: null }, whale: { can: ['p2', 'p3'], chosen: [] } }), { whale: { step: 'mira', stops: null, choice: null } }),
  'ballena-segunda': play(game('ballena-segunda', { ms: 15_000, endsAt: NOW + 15_000, mapa: 'estelar', turn: null, trip: { round: 2, mechanic: 'ballena', minis: true }, question: { ...asked, kind: 'whale', why: 'ballena', packId: null, try: 2 }, whale: { can: ['p1', 'p2'], chosen: ['p2'] } }), { question: { q: animal, answer: 1, taken: true, solution: lechuza, correct: true, before: null }, whale: { step: 'elige', stops: [16, 28], choice: null } }),
  'giro-y-turno': play(game('turno', { mapa: 'solar', seq: 60, trip: { round: 3, mechanic: 'orbita', minis: true, orbit: { offset: 3, spin: 2 } }, agenda: 'mini', now: { retry: 'historia', brought: true, final: false }, players: pawns({ p1: { cell: 22, brought: true }, p2: { cell: 26 }, p3: { cell: 4 } }),
    events: [{ t: 'giro', spin: 3, offset: 3, next: 2, moves: [{ player: 0, from: 21, to: 22, path: [22], moved: true, station: true }, { player: 1, from: 23, to: 26, path: [24, 25, 26], moved: true, station: false }, { player: 2, from: 4, to: 4, path: [], moved: false, station: false }] }, { t: 'ronda', n: 3, agenda: 'mini' }, { t: 'turno', player: 0 }] })),
  'ballena-y-turno': play(game('turno', { mapa: 'estelar', seq: 70, trip: { round: 3, mechanic: 'ballena', minis: true }, agenda: 'mini', now: { retry: 'historia', brought: true, final: false }, players: pawns({ p1: { cell: 28, brought: true } }),
    events: [{ t: 'ballena', moves: [{ player: 0, from: 14, to: 28, moved: true }, { player: 1, from: 9, to: 9, moved: false }, { player: 2, from: 22, to: 22, moved: false }] }, { t: 'ronda', n: 3, agenda: 'mini' }, { t: 'turno', player: 0 }] })),

  'mini-explica': play(game('mini-explica', { turn: null, ms: 11_000, mini: mini('cielo', { stage: 'explica', together: true, first: true, part: null, partEndsAt: null }), events: [{ t: 'mini', id: 'cielo' }] }), { mini: { n: 0, own: null, solution: null, well: null, cards: null, card: null } }),
  'mini-cielo': playing('cielo', { card: 1, total: 4, question: truth, last: { card: 0, answer: false, correct: false, correctAnswer: true }, done: false }, { together: true, shared: { light: 0.38, goal: 0.7 } }),
  'mini-motor': playing('motor', { card: 0, total: 2, question: write, near: false, last: null, done: false }, { together: true, shared: { light: 0.2, goal: 0.6, engines: 1, of: 5 } }, [{ id: 'jugar', ms: 30_000 }]),
  'mini-fila': playing('fila', { group: ['p1', 'p2', 'p3'], question: order, mine: [0, 3], free: [], slots: [2, null, null, null], fixed: [false, false, false, false], try: 1, ready: ['p2'], asking: null, wrong: false, right: null, done: false }, { together: true, shared: {} }, [{ id: 'jugar', ms: 30_000 }]),
  'mini-luces': playing('luces', { round: 0, rounds: 2, question: animal, off: [0, 3], good: null, forgiven: null, stopped: false, kept: [], done: false }, {}, [{ id: 'jugar', ms: 14_000 }, { id: 'jugar', ms: 14_000 }]),
  'mini-estrellas': playing('estrellas', { question: 'Une cada ave con lo que hace con su pico', ...pairs, pairs: [[0, 0]], last: { l: 1, r: 2, ok: false }, misses: 1, maxMisses: 5, done: false }, { part: 1 }, [{ id: 'mirar', ms: 8_000 }, { id: 'jugar', ms: 20_000 }]),
  'mini-caza': playing('caza', { round: 0, rounds: 2, question: animal, firstMs: 4_000, everyMs: 1_800, missed: [0], caught: null, tries: 1, done: false }, {}, [{ id: 'jugar', ms: 15_000 }, { id: 'jugar', ms: 15_000 }]),
  'mini-solucion': play(game('mini-solucion', { turn: null, ms: 8_000, mini: mini('luces', { stage: 'solucion', part: null, partEndsAt: null }) }), { mini: { n: 3, own: null, solution: [{ question: animal, reveal: lechuza, mine: [0, 3] }], well: true, cards: null, card: null } }),
  'mini-objeto': play(game('mini-objeto', { turn: null, mini: mini('luces', { stage: 'objeto', part: null, partEndsAt: null }) }), { mini: { n: 3, own: null, solution: null, well: true, cards: ['empujon', 'dados', 'carta'], card: null } }),
  'mini-espera': play(game('mini-objeto', { turn: null, mini: mini('luces', { stage: 'objeto', part: null, partEndsAt: null }) }), { mini: { n: 3, own: null, solution: null, well: false, cards: null, card: null } }),      // no lo ha superado: no elige

  fin: msg(room('finished', { closesAt: NOW + 600_000 }), game('fin', { ms: 0, endsAt: null, turn: null, final: { reason: 'estrella', winners: ['p1', 'p3'], mentions: { p1: 'tren', p2: 'respuestas', p3: 'casillas' } }, events: [{ t: 'fin' }] }), you({ moment: { delante: true }, rewards: { coins: 62, gems: 0, xp: 135, levelUps: [], powerups: {}, chests: [], items: [], packs: [], achievements: [], missions: [] }, wallet: { coins: 812, gems: 14 }, paid: { game: true, win: true, why: null } })),

  contestado: { t: 'bd_answered', seq: 41, answered: ['p1', 'p2'], endsAt: NOW + 15_000 },      // solo en la ballena
  'numero-pensado': { t: 'bd_guess', rid: 'v33', n: 4 },
  recibido: { t: 'bd_taken', rid: 'v17', seq: 41, answer: 0 },
  'mini-vista': { t: 'bd_mini', rid: 'v21', seq: 80, now: NOW, mini: mini('luces', { parts: [{ id: 'jugar', ms: 14_000 }, { id: 'jugar', ms: 14_000 }], partEndsAt: NOW + 9_000, done: ['p2'] }), you: { n: 2, own: { round: 0, rounds: 2, question: animal, off: [0, 3], good: null, forgiven: null, stopped: false, kept: [], done: false } } },
  gesto: { t: 'bd_emote', playerId: 'p2', kind: 'phrase', i: 2 },
  emote: { t: 'bd_emote', playerId: 'p2', kind: 'emote', i: 6, em: 'animo' },
  fuera: { t: 'bd_room_left', code: 'KM7RT', reason: 'kicked' },
  invitacion: { t: 'bd_invite', now: NOW, invite: { id: 'a1b2c3d4e5f60718', code: 'KM7RT', game: 'board', mode: 'board', from: { id: 12, username: 'Leo', avatar: 'rayo' }, expiresAt: NOW + 60_000 } },
  enviada: { t: 'bd_invite_sent', rid: 'v8', inviteId: 'a1b2c3d4e5f60718', userId: 13, expiresAt: NOW + 60_000 },
  contestada: { t: 'bd_invite_result', inviteId: 'a1b2c3d4e5f60718', userId: 13, username: 'Hugo', accepted: true },
  tarde: { t: 'error', rid: 'v18', code: 'stale', message: 'La partida ya ha seguido.' },
};

/** Un ejemplo de cada mensaje del cliente (docs/TABLERO-ONLINE.md §4.3 y §8.2). */
export const C2S_EXAMPLES = [
  { t: 'bd_session_get', rid: 'v1' }, { t: 'bd_room_create', rid: 'v2', config }, { t: 'bd_room_join', rid: 'v3', code: 'KM7RT' }, { t: 'bd_room_resume', rid: 'v4' }, { t: 'bd_room_leave', rid: 'v5' },
  { t: 'bd_room_config', rid: 'v6', config: { clock: 20 } }, { t: 'bd_difficulty', rid: 'v7', difficulty: 1 }, { t: 'bd_invite', rid: 'v8', userId: 13 }, { t: 'bd_invite_reply', rid: 'v9', inviteId: 'a1b2c3d4e5f60718', accept: true },
  { t: 'bd_kick', rid: 'v10', playerId: 'p3' }, { t: 'bd_start', rid: 'v11' }, { t: 'bd_vote', rid: 'v12', mapa: 'solar' }, { t: 'bd_skip', rid: 'v13' }, { t: 'bd_again', rid: 'v14' }, { t: 'bd_emote', rid: 'v15', kind: 'emote', i: 6, em: 'animo' },
  { t: 'bd_roll', rid: 'v20', seq: 41 }, { t: 'bd_retry', rid: 'v21', seq: 41 }, { t: 'bd_item', rid: 'v22', seq: 41, id: 'carta', n: 4 }, { t: 'bd_number', rid: 'v23', seq: 41, n: 5 }, { t: 'bd_go', rid: 'v24', seq: 41, to: 17 },
  { t: 'bd_lever', rid: 'v25', seq: 41, lever: 'derecha' }, { t: 'bd_planet', rid: 'v26', seq: 41, packId: 'historia' }, { t: 'bd_answer', rid: 'v27', seq: 41, answer: 1 }, { t: 'bd_next', rid: 'v28', seq: 42 },
  { t: 'bd_station', rid: 'v29', seq: 50, cell: 4 }, { t: 'bd_play', rid: 'v30', seq: 80, n: 3, play: { do: 'off', i: 0 } }, { t: 'bd_card', rid: 'v31', seq: 82, id: 'dados' }, { t: 'bd_here', rid: 'v32', seq: 90 }, { t: 'bd_guess', rid: 'v33', n: 4 },
];
