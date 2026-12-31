// Modo torneo · EL MÓVIL DE QUIEN JUEGA, sin servidor: la sala de verdad (views/torneo-sala.js) con sus clientes de verdad y un WebSocket de mentira que
// habla con los mensajes de torneo-ejemplos.js.
//   /dev/torneo.html?paso=duelo      una pantalla, quieta (sin nombre bueno, sale la lista)      ?paso=todo&vel=4    un torneo entero, deprisa
//   &nombres=largos (16 letras)  &letra=grande  &contraste=alto  &quieto=1 (menos movimiento)  &voz=1 (sonido y voz)  &aviso=remontada|100|todas|ultimos
//   con ?ver=… salen las escenas y las piezas sueltas (torneo-muestra.js)
// En la consola: movil.pide (lo que ha mandado la pantalla), movil.di(mensaje), movil.corta(), movil.vuelve(), movil.fuera(motivo).
import { h, mount } from '/js/core/dom.js';
import { EXAMPLES, NOW } from './torneo-ejemplos.js';

const q = new URLSearchParams(location.search), main = document.getElementById('tor-dev'), root = document.documentElement, speed = Number(q.get('vel') ?? 4);
main.removeAttribute('id');           // aquí se desplaza la página, como en el juego
root.classList.toggle('large-text', q.get('letra') === 'grande'); root.classList.toggle('high-contrast', q.get('contraste') === 'alto');
root.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);

const { player, crowd, scenes, friends, paused, back, rooms, specials, finals, galaxy, messages, people, peopleFriends } = EXAMPLES, clone = (x) => structuredClone(x);
const LONG = ['Mandarina_Lunar_', 'Wolframio_Wonder', 'MMMMMMMMMMMMMMMM', 'Rinoceronte_Azul', 'Superchocolatina', 'Capitana_Tormen_'];
const rename = (list) => (q.get('nombres') === 'largos' ? list.map((one, i) => ({ ...one, name: LONG[i % LONG.length] })) : list);

/* ---------- preguntas que no están en los ejemplos: con las manos, de unir, de escribir y de mapa (esa pide el servidor de verdad) ---------- */
const BASE = { options: null, image: null, optionImages: null, map: null, sound: null }, card = (text) => ({ text, image: null });
const MORE = {
  reloj: [{ id: 'relojes-2-504', packId: 'relojes', d: 2, t: 'clock', q: 'El pirata encuentra el tesoro a las dos y diez. Pon su reloj, ¡y ojo con la larga!', ...BASE, hands: { face: 'numeros', step: 5, from: 0, say: 'place' } }, { correctAnswer: [130], explanation: 'Cada número son 5 minutos: para 10 minutos, la larga va en el 2. En el 10 serían 50.', texts: { t: 'clock', face: 'numeros', right: [130] } }, 600],
  pagar: [{ id: 'dinero-2-504', packId: 'dinero', d: 2, t: 'pay', q: 'La máquina de zumos no da cambio y pide 1,25 €. Paga justo.', ...BASE, hands: { purse: [[100, 2], [50, 1], [20, 2], [10, 2], [5, 3]], total: true } }, { correctAnswer: [100, 20, 5], explanation: 'El precio acaba en 5: sin alguna moneda de 5 céntimos no se puede pagar justo.', texts: { t: 'pay', amount: 125, way: [100, 20, 5] } }, [100, 50]],
  unir: [{ id: 'animales-1-204', packId: 'animales', d: 1, t: 'match', q: 'Une cada animal con lo que dice', ...BASE, left: ['Pato', 'Gato', 'Gallo', 'Rana'].map(card), right: ['Quiquiriquí', 'Cua, cua', 'Miau', 'Croac'].map(card) }, { correctAnswer: [1, 2, 0, 3], explanation: 'Los gallos cantan al amanecer, y las ranas croan en las charcas para llamarse.', texts: null }, [2, 1, 0, 3]],
  ordena: [clone(rooms.long.room.round.question), { correctAnswer: [1, 0, 3, 2], explanation: 'Mercurio es el que está más cerca, y después van Venus, la Tierra y Marte.', texts: null }, [1, 3, 0, 2]],
  mapa: [{ id: 'mapas-1-401', packId: 'mapas', d: 1, t: 'tap', q: 'Toca Galicia. Pista: está en la esquina de arriba a la izquierda.', ...BASE, map: { src: '/maps/bbe29388efd1.json', w: 640, h: 520, pin: null } }, { correctAnswer: [1], explanation: 'Arriba es el norte y a la izquierda, el oeste. Galicia está en el noroeste.', texts: { 1: 'Galicia', 5: 'Castilla-La Mancha' } }, 5],
  // correcciones largas: en un móvil bajo tienen que recogerse para caber (duelo.js, `ajusta`)
  larga: [{ id: 'lengua-2-901', packId: 'lengua', d: 2, t: 'multiple', q: '¿Cuál de estas palabras NO es compuesta?', ...BASE, options: ['sacacorchos', 'zapatero', 'rompecabezas', 'cumpleaños'] }, { correctAnswer: 1, explanation: '«Zapatero» viene de «zapato» más «-ero». Las otras unen dos palabras: saca + corchos, cumple + años, rompe + cabezas.', texts: null }, 0],
  ordena5: [{ id: 'lengua-2-903', packId: 'lengua', d: 2, t: 'order', q: 'Ordena estos colores del arcoíris, de la parte de fuera a la de dentro', ...BASE, items: ['Naranja', 'Verde', 'Violeta', 'Rojo', 'Amarillo'], ends: ['Fuera', 'Dentro'] }, { correctAnswer: [3, 0, 4, 1, 2], explanation: 'Los siete colores son rojo, naranja, amarillo, verde, azul, añil y violeta. El rojo es el que queda por fuera.', texts: null }, [3, 4, 0, 1, 2]],
  largavf: [{ id: 'lengua-2-902', packId: 'lengua', d: 2, t: 'truefalse', q: 'La palabra «gato» puede nombrar un animal y también una herramienta para levantar coches.', ...BASE }, { correctAnswer: true, explanation: 'Es una palabra con varios significados. El gato del coche sirve para levantarlo y poder cambiar una rueda.', texts: null }, false],
  escribir: [{ id: 'animales-1-218', packId: 'animales', d: 1, t: 'write', q: 'Un conejo tiene 2 orejas. ¿Cuántas orejas tienen 3 conejos?', ...BASE, kind: 'number', unit: null, maxLength: 12 }, { correctAnswer: '6', explanation: '2 + 2 + 2 = 6 orejas. Con ellas tan largas, los conejos oyen llegar el peligro.', texts: null }, '5'],
};
/** La sala de un duelo con otra pregunta y, si `solved`, ya corregida. */
function asks(id, solved = false, base = solved ? rooms.missed : rooms.question) {
  const msg = clone(base), [question, solution, mine] = MORE[id];
  Object.assign(msg.room.round, { question }, solved && solution);
  if (solved) { msg.room.results[0].answer = mine; msg.you.answer = mine; }
  return msg;
}
const lone = { ...player.duels, you: { ...player.duels.you, duel: null } }, mix = (state, more, mine = {}) => ({ ...state, tour: { ...state.tour, ...more }, you: { ...state.you, ...mine } });
const inDuel = (sample, state = player.duels) => { const room = { ...sample, room: { ...sample.room, tournament: state.tour.code } }, seats = Object.fromEntries(room.room.players.map(({ id, name }) => [id, people.people.find((one) => one.name === name).id])); return [mix(state, { duels: state.tour.duels.map((duel, i) => (i ? duel : { ...duel, id: room.room.duel.id, who: Object.values(seats), over: false, passes: Object.keys(seats).length === 3 ? 2 : duel.passes })) }, { duel: { id: room.room.duel.id, code: 'QF7KM', seats, met: false }, id: seats[room.you.id] }), room]; };
const special = (id) => inDuel(specials[id], mix(player.duels, { step: { ...player.vs.tour.step, special: id } })), finalists = player.final.tour.duels.flatMap(({ who }) => who), aside = people.people.find(({ id }) => !finalists.includes(id)).id, away = (state, mine = {}) => mix(state, {}, { id: aside, ...mine });
/** La Gran Final, vista desde el sitio que lleva `sample`: el de alguien que la juega o el de alguien de la grada. */
const final = (sample, state = player.final) => { const seats = Object.fromEntries(sample.room.players.map(({ id, name }) => [id, people.people.find((one) => one.name === name).id])), id = seats[sample.you.id]; return [mix(state, {}, { id, cup: state.tour.duels.find(({ who }) => who.includes(id))?.cup ?? 'luna', duel: { id: 'gf', code: 'QF7KM', seats, met: false } }), sample]; };
/** La Copa Galaxia, vista desde el sitio de `sample`, con `phase` si no es la suya. `&equipo=3…14`: con esa gente además de quien lo lleva. */
const crews = (state) => { const n = Number(q.get('equipo')); if (!n || !state.tour.galaxy) return state; const more = clone(state), me = state.you.id, { teams } = more.tour.galaxy, mine = teams.find(({ lead, who }) => lead === me || who.includes(me)), taken = new Set(teams.map(({ lead }) => lead)); mine.who = [...(mine.lead === me ? [] : [me]), ...people.people.map(({ id }) => id).filter((id) => id !== me && !taken.has(id))].slice(0, n); return more; };
const cup = (sample) => { const seats = Object.fromEntries(sample.room.players.map(({ id, name }, i) => [id, people.people.find((one) => one.name === name)?.id ?? `t${i + 1}`])), id = seats[sample.you.id]; return [crews(mix((sample.you.id === 'p4' ? crowd : player).galaxy, {}, { id, duel: { id: 'cg', code: 'QF7KM', seats, met: false } })), sample]; };
/** Quien lleva el equipo, sustituido o no conectado: lo que pide `waiting`, en la sala de quien va en ese equipo. */
const without = (sample, away, waiting) => ({ ...sample, room: { ...sample.room, duel: { ...sample.room.duel, away: away ? ['p1'] : [], waiting: waiting ? ['p1'] : [] } } });
const done = player.finished.you.done, resting = (extra, more = {}) => [mix(player.duels, { duels: player.duels.tour.duels.map((duel, i) => ({ ...duel, over: i > 4 })) }, { status: 'resting', duel: null, done: done.slice(0, 1), sky: 4, extra, ...more })];
const pals = (state) => [state, null, peopleFriends];

/** Cada pantalla: [to_state, room?, to_people?]. */
const SHOW = {
  espera: [player.lobby], 'espera-amigos': pals(friends.lobby), 'espera-invitado': pals(mix(friends.lobby, {}, { id: 't2', userId: 102 })), 'espera-tres': [mix(friends.lobby, {}), null, { ...peopleFriends, people: peopleFriends.people.slice(0, 3) }], 'espera-uno': [mix(friends.lobby, {}), null, { ...peopleFriends, people: peopleFriends.people.slice(0, 1) }],
  como: [player.intro], sorteo: [player.draw], regla: [mix(player.draw, { step: { ...player.draw.tour.step, draw: null } })],
  vs: [player.vs], 'vs-cuenta': inDuel(rooms.countdown), 'vs-trio': inDuel({ ...rooms.trio, room: { ...rooms.trio.room, phase: 'countdown', round: null, phaseEndsAt: NOW + 3000 } }), 'vs-copa': [mix(crowd.semis, {}, { id: 't1', status: 'ready', done: done.slice(0, 4), sky: 15, cup: 'luna', alive: true, duel: { id: crowd.semis.tour.duels.find(({ who }) => who.includes('t1')).id, code: null, seats: Object.fromEntries(crowd.semis.tour.duels.find(({ who }) => who.includes('t1')).who.map((id, i) => [`p${i + 1}`, id])), met: true } })],
  'vs-trio-manos': inDuel({ ...rooms.trio, room: { ...rooms.trio.room, phase: 'countdown', round: null, phaseEndsAt: NOW + 3000 } }, mix(player.duels, { step: { ...player.vs.tour.step, special: 'manos' } })),
  rumbos: [player.pick],
  duelo: inDuel(rooms.question), vf: inDuel({ ...rooms.tie, room: { ...rooms.tie.room, round: { ...rooms.tie.room.round, index: 2 }, duel: rooms.question.room.duel } }), contestado: inDuel(rooms.answered), bien: inDuel(rooms.reveal), casi: inDuel(rooms.missed), ultima: inDuel(rooms.last), trio: inDuel(rooms.trio), desempate: inDuel(rooms.tie), copa: inDuel(rooms.cup), esperando: inDuel(rooms.waiting), lejos: inDuel(rooms.away), 'duelo-amigos': [...inDuel(rooms.friends, friends.duels), peopleFriends], 'ultima-amigos': [...inDuel({ ...rooms.last, room: { ...rooms.last.room, config: rooms.friends.room.config, duel: { ...rooms.last.room.duel, marks: Object.fromEntries(rooms.last.room.players.map(({ id }) => [id, rooms.last.room.duel.marks[rooms.last.you.id]])) } } }, friends.duels), peopleFriends],
  ...Object.fromEntries([['puente-trio', rooms.trio.room.round], ['puente-ordena5', asks('ordena5').room.round]].map(([paso, round]) => [paso, inDuel({ ...rooms.trio, room: { ...rooms.trio.room, round, duel: { ...rooms.trio.room.duel, special: 'puente', bridge: { planks: 4, goal: 9 } } } }, mix(player.duels, { step: { ...player.vs.tour.step, special: 'puente' } }))])),
  'duelo-rumbos': special('dos-rumbos'), 'duelo-eclipse': special('eclipse'), 'duelo-manos': special('manos'), 'duelo-puente': special('puente'), 'puente-casi': [special('puente')[0], { ...rooms.missed, room: { ...special('puente')[1].room, phase: 'reveal', phaseEndsAt: rooms.missed.room.phaseEndsAt, phaseDurationMs: rooms.missed.room.phaseDurationMs, round: rooms.missed.room.round, results: rooms.missed.room.results.map((one, i) => ({ ...one, id: special('puente')[1].room.players[i]?.id ?? one.id })) } }],
  ...Object.fromEntries(Object.keys(MORE).flatMap((id) => [[id, inDuel(asks(id))], [`${id}-casi`, inDuel(asks(id, true))]])),
  resultado: resting(null), grada: resting(null), desquite: resting(player.recap.you.extra), cazaluces: [crowd.duels], 'cazaluces-figura': [mix(crowd.duels, {}, { extra: { ...crowd.duels.you.extra, question: { ...crowd.duels.you.extra.question, image: { src: '/icons/icon-192.png', w: 400, h: 400 } } } })], 'cazaluces-dibujos': [mix(crowd.duels, {}, { extra: { ...crowd.duels.you.extra, question: { ...crowd.duels.you.extra.question, q: '¿De qué planta nos comemos las hojas?', options: ['Lechuga', 'Pimiento', 'Tomate', 'Brócoli'], optionImages: Array.from({ length: 4 }, () => ({ src: '/icons/icon-192.png', w: 192, h: 192 })) } } })], 'grada-copa': [mix(crowd.duels, {}, { extra: null })], 'llegar-tarde': [mix(lone, {}, { status: 'ready', done: [], sky: 0 })],
  sera: [player.recap], 'sera-elegido': [crowd.recap], tocopa: [player.cups], pronostico: [away(crowd.fans)], 'pronostico-elegido': [away(crowd.fans, { fan: crowd.vs.you.fan })], finalista: [player.fans], 'final-vs': [mix(crowd.vs, {}, { id: 't1', fan: null, alive: true, done: done.slice(0, 5) })], 'final-presenta': [away(crowd.vs)],
  final: final(finals.finalist), 'final-desempate': final(finals.tie), 'final-grada': final(finals.crowd, crowd.final), 'final-grada-bien': final(finals.reveal, crowd.final), 'final-mira': [away(crowd.final, { duel: null, status: 'resting' })],
  'equipos-llevo': [crews(player.teams)], 'equipos-voy': [crews(crowd.teams)], 'equipos-sustituye': [crews(mix(galaxy.states['instead-lead'], {}, { id: galaxy.states['instead-lead'].tour.galaxy.teams.find(({ instead }) => instead).who[0] }))], 'equipos-llevo-sustituye': [crews(galaxy.states['instead-lead'])],
  'copa-cuenta': cup(galaxy.rooms.countdown), 'copa-llevo': cup(galaxy.rooms.lead), 'copa-voy': cup(galaxy.rooms.crew), 'copa-contestada': cup(galaxy.rooms.answered), 'copa-se-cae': cup(without(galaxy.rooms.crew, true, false)), 'copa-sin-conexion': cup(without(galaxy.rooms.crew, true, true)), 'copa-bien': cup(galaxy.rooms.reveal), 'copa-casi': cup(galaxy.rooms.missed), 'copa-ultima': cup(galaxy.rooms.last),
  'copa-empate': cup(galaxy.rooms.tie), 'copa-empate-mira': cup(galaxy.rooms['tie-watch']), 'copa-acaba': cup(galaxy.rooms.reveal), 'copa-mira': [mix(crowd.galaxy, {}, { duel: null, status: 'resting' })],
  ...Object.fromEntries(Object.keys(MORE).flatMap((id) => [[`copa-${id}`, cup(asks(id, false, galaxy.rooms.crew))], [`copa-${id}-casi`, cup(asks(id, true, galaxy.rooms.missed))]])),
  'ceremonia-galaxia': [mix(galaxy.states.lead, { ...galaxy.states.ceremony.tour }, { prizes: null })], 'ceremonia-equipo': [mix(galaxy.states.ceremony, { ending: { ...galaxy.states.ceremony.tour.ending, mentions: [] } })], 'fin-galaxia': [galaxy.states.lead], 'fin-equipo': [galaxy.states.crew], 'fin-equipo-ya': [galaxy.states.capped], 'fin-equipo-poco': [galaxy.states.few], 'fin-equipo-invitado': [galaxy.states.guest], 'fin-otros': [galaxy.states.others],
  telon: [{ ...scenes.telon, you: player.ceremony.you }], ceremonia: [{ ...scenes.copa, you: player.ceremony.you }], mencion: [crowd.ceremony], 'ceremonia-amigos': [mix(friends.finished, { phase: 'ceremony', phaseEndsAt: NOW + 15_000, scene: { id: 'copa', i: 2, of: 4, page: 0 } }), null, peopleFriends], ...Object.fromEntries(['cielo', 'momentos', 'cierre'].map((id, i) => [`${id}-amigos`, [mix(friends.finished, { phase: 'ceremony', phaseEndsAt: NOW + 15_000, scene: { id, i, of: 4, page: 0 } }), null, peopleFriends]])),
  fin: [player.finished], 'fin-invitado': [crowd.finished], 'fin-amigos': pals(friends.finished),
  pausa: [mix(player.duels, paused.host.tour, { ...player.duels.you }), rooms.paused], silencio: [mix(player.duels, paused.hush.tour, { ...player.duels.you }), rooms.paused], reinicio: [mix(player.duels, paused.restart.tour, { ...player.duels.you }), rooms.restarted], dormido: [mix(player.recap, {}, { status: 'idle' })], vuelve: [back, rooms.back],
};

/* ---------- el servidor de mentira ---------- */
const wire = window.movil = { pide: [], pasos: Object.keys(SHOW), at: null, di: (msg) => socket?.say(msg), corta: () => socket?.drop(1006), vuelve: () => { down = false; }, fuera: (reason) => { wire.di({ t: 'to_left', code: state.tour.code, reason }); }, ir: (id) => put(...SHOW[id]) };
/** Las horas de los ejemplos, puestas en hora: valen desde que sale la pantalla. */
const today = (value, by) => (typeof value === 'number' ? (value > 1.7e12 && value < 1.9e12 ? value + by : value) : Array.isArray(value) ? value.map((one) => today(one, by)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, today(one, by)])) : value);
let socket = null, state = null, room = null, faces = null, seq = 100, down = false, lost = false;
class FakeSocket {
  readyState = 0;
  constructor() { socket = this; setTimeout(() => { if (down) { this.drop(1006); return; } this.readyState = 1; this.onopen?.({}); this.say({ t: 'hello', user: { id: 101, username: 'Pixelina' }, guest: null, connId: 1, serverTime: Date.now() }); }, 5); }
  say(msg) { const data = JSON.stringify(msg); setTimeout(() => { if (this.readyState === 1) this.onmessage?.({ data }); }, 0); }
  drop(code) { if (code === 1006) down = lost = true; this.readyState = 3; this.onclose?.({ code, reason: '' }); }
  close() { this.drop(1000); }
  send(raw) {
    const msg = JSON.parse(raw), { t, rid } = msg;
    if (t === 'ping') { this.say({ t: 'pong', c: msg.c, now: Date.now() }); return; }
    if (!['session_get', 'to_session'].includes(t)) wire.pide.push(msg);
    ({
      session_get: () => this.say({ t: 'session', now: Date.now(), onlinePermission: 'all', canQuick: true, canRooms: true, canClass: false, room: null, queue: null, invites: [], rid }),
      to_session: () => { this.say({ ...messages.to_session, room: { code: state.tour.code, kind: state.tour.kind, phase: state.tour.phase, role: state.you.role, here: true }, rid }); if (lost) { lost = false; send(); } },      // al volver, el servidor manda cómo está todo
      to_resume: () => send(rid), to_join: () => send(rid),
      answer: () => { room.you.answered = true; room.you.answer = msg.answer; room.room.round.answeredIds.push(room.you.id); this.say({ t: 'answer_ack', index: msg.index, answer: msg.answer, rid }); send(); },
      to_ready: () => { room.you.ready = true; room.room.duel.ready.push(room.you.id); send(rid); },
      to_hello: () => { faces.people.find(({ id }) => id === state.you.id).hello = msg.i; send(rid); }, to_guess: () => { state.you.guess.picked = msg.shape; send(rid); }, to_pick: () => { state.you.picked = msg.pack; send(rid); }, to_fan: () => { state.you.fan = { cup: msg.cup, who: msg.who, right: null }; send(rid); },
      to_extra: () => { const right = msg.answer === (state.you.extra.kind === 'hunt' ? 1 : 0); this.say({ ...messages.to_extra, id: msg.id, kind: state.you.extra.kind, correct: right, reveal: state.you.extra.kind === 'hunt' ? { correctAnswer: 1, texts: null, explanation: 'La mitad de 3 euros es 1 euro y 50 céntimos: dos veces eso son 3.', say: null } : messages.to_extra.reveal, rid }); },
      to_leave: () => this.say({ t: 'to_left', code: state.tour.code, reason: 'left', rid }), to_start: () => { state = today({ ...player.intro, tour: { ...player.intro.tour, code: state.tour.code } }, Date.now() - NOW); send(rid); },
    })[t]?.() ?? this.say({ t: 'to_ok', rid });
  }
}
function send(rid) {
  if (!socket || !state) return;
  socket.say({ ...faces, seq: seq += 1 }); socket.say({ ...state, seq: seq += 1, now: Date.now(), ...(rid && !room && { rid }) });
  if (room) { socket.say({ ...room, now: Date.now() }); if (rid) socket.say({ t: 'to_ok', rid }); }
}
function put(next, duel = null, who = people) {
  const by = Date.now() - NOW, before = room;
  state = today(clone(next), by); faces = { ...clone(who), people: rename(clone(who).people) };
  room = duel ? today(clone(duel), by) : null;
  if (room) { const names = new Map(who.people.map(({ name }, i) => [name, faces.people[i].name])); for (const one of room.room.players) one.name = names.get(one.name) ?? one.name; }
  if (before && !room) socket?.say({ t: 'room_closed', code: before.room.code, reason: 'duel_over' });
  send();
}
window.WebSocket = FakeSocket;
{ const { store } = await import('/js/core/store.js'); store.set('me', { id: 101, username: 'Pixelina' }); }      // con su cuenta, como la saluda la conexión

/* ---------- la sala ---------- */
if (!q.has('voz')) { const { prefs } = await import('/js/core/store.js'); prefs.set({ sfxOn: false, musicOn: false }); }
const wanted = q.get('paso');
const PACKS = [['relojes', 'Planeta Tictac', '⏰', ['#8EE3EF', '#2B7A9B']], ['dinero', 'Planeta Hucha', '🐷', ['#FFD166', '#C77D0A']], ['espacio', 'Planeta Cosmos', '🌌', ['#B79CFF', '#4B2FA8']], ['animales', 'Planeta Animalia', '🦁', ['#80ED99', '#22C55E']], ['mates', 'Planeta Númerix', '🔢', ['#4CC9F0', '#1D4E89']], ['lengua', 'Planeta Lengua', '📚', ['#FF9F9F', '#8A1F4D']], ['banderas', 'Planeta Banderas', '🚩', ['#F4B26A', '#C0392B']]].map(([id, name, emoji, colors]) => ({ id, name, emoji, colors, style: 'rings', enough: { 1: true, 2: true, 3: true, 4: id !== 'dinero' } }));
const API = {
  '/packs': { packs: PACKS }, '/friends': { friends: [{ id: 102, username: 'Trasto', equipped: { avatar: 'dino', frame: 'fuego' }, level: 9, online: true }, { id: 103, username: 'Rinoceronte_Azul', equipped: { avatar: 'astro', frame: 'basico' }, level: 4, online: false }], incoming: [], outgoing: [] },
  '/tournaments/options': { packs: PACKS, difficulties: [1, 2, 3, 4], paces: [{ id: 'corto', minutes: 8 }, { id: 'normal', minutes: 14 }], limits: { maxPacks: 8, roundsOptions: [2, 3, 4], questionsOptions: [3, 5, 7], minPlayers: 3, maxPlayers: 12 } },
};
const cleanups = [];
async function open(path, code) {
  const [{ keys }, { fx }, { sfx }, { tts }, { api }, view] = await Promise.all([import('/js/core/keys.js'), import('/js/core/dom.js'), import('/js/audio/sfx.js'), import('/js/core/tts.js'), import('/js/core/api.js'), import(path)]);
  const ctx = {
    params: { code }, query: {}, session: { authed: true, mocked: false, me: { id: 101, username: 'Pixelina' } }, signal: new AbortController().signal, fx: fx ?? {}, sfx, tts, music: { play() {}, stop() {} },
    setTitle: (text) => { document.title = text; }, navigate: async (to, opts) => { wire.navega = [to, opts]; }, setLeaveGuard: (fn) => { wire.salir = fn; }, api: { get: async (to) => clone(API[to] ?? {}), post: api.post, messageOf: (e) => e.message },
    onCleanup: (fn) => cleanups.push(fn), on: (target, type, fn, opts) => target.addEventListener(type, fn, opts), keys: (map) => keys.bind(map), timeout: (fn, ms) => setTimeout(fn, ms), interval: (fn, ms) => setInterval(fn, ms),
  };
  const made = await view.default(ctx), el = made.el ?? made;
  mount(main, el); made.onShow?.(); wire.vista = made;
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms / speed));
/** Un torneo entero visto por Pixelina: la clase avanza sola y el duelo se juega de verdad por la conexión de mentira. */
async function whole() {
  const seconds = (id, ms) => { wire.at = id; put(...SHOW[id]); return wait(ms); };
  const duel = async (state0, base, count, how = {}) => {
    const marks = {}, ids = base.room.players.map(({ id }) => id); for (const id of ids) marks[id] = [];
    const show = (more, index, solved) => { const msg = clone(base), sample = solved ? rooms.reveal : rooms.answered; Object.assign(msg.room, more, { round: more.phase === 'countdown' ? null : { ...clone(sample).room.round, index, total: count, answeredIds: solved ? ids : [] }, results: solved ? [{ id: 'p1', correct: marks.p1[index] === 1, answer: marks.p1[index] ? 2 : 0 }] : [] }); msg.room.duel = { ...msg.room.duel, ...how, questions: count, marks: clone(marks), lights: Object.fromEntries(ids.map((id) => [id, marks[id].reduce((sum, on, i) => sum + (on ? (i === count - 1 ? 2 : 1) : 0), 0)])), ready: [] }; msg.you = { ...msg.you, answered: solved, answer: solved ? msg.room.results[0].answer : null }; put(state0, msg); };
    show({ phase: 'countdown' }, 0); await wait(3000);
    for (let i = 0; i < count; i++) { show({ phase: 'question' }, i, false); await wait(8000); ids.forEach((id, k) => marks[id].push(k ? Number(i % 3 !== 0) : Number(i !== 1))); show({ phase: 'reveal' }, i, true); await wait(5000); }
  };
  const league = inDuel(rooms.question)[0];
  await seconds('espera', 6000); await seconds('como', 8000); await seconds('vs', 5000);
  wire.at = 'duelo'; await duel(league, rooms.question, 5); await seconds('resultado', 9000); await seconds('desquite', 12_000); await seconds('sera', 9000);
  await seconds('sorteo', 8000); await seconds('regla', 5000); await seconds('duelo-eclipse', 9000); await seconds('rumbos', 8000); await seconds('duelo-rumbos', 9000); await seconds('duelo-puente', 9000);
  await seconds('tocopa', 12_000); await seconds('vs-copa', 6000); await seconds('copa', 8000); await seconds('cazaluces', 12_000); await seconds('pronostico', 12_000); await seconds('final-vs', 8000); await seconds('final-grada', 12_000); await seconds('final-grada-bien', 6000);
  await seconds('telon', 6000); await seconds('ceremonia', 10_000); await seconds('mencion', 10_000); await seconds('fin', 3000); wire.at = 'acabado';
}
const [{ setGuide }, { loadLines }] = await Promise.all([import('/js/art/guias/index.js'), import('/js/art/guias/frases/index.js')]);
setGuide('cometa'); loadLines();
if (wanted === 'crear') await open('/js/views/torneo.js');
else if (!SHOW[wanted] && wanted !== 'todo') mount(main, h('nav.tor-dev__indice', ['todo', 'crear', ...wire.pasos].map((id) => { const link = new URLSearchParams(q); link.set('paso', id); return h('a', { href: `?${link}` }, id); })));
else {
  // el resultado sale al llegar un duelo más: antes hay que haber estado en él
  const first = wanted === 'resultado' ? 'bien' : wanted === 'todo' ? 'espera' : wanted;
  put(...SHOW[first]); wire.at = first;
  await open('/js/views/torneo-sala.js', state.tour.code);
  if (wanted === 'final-mira') setTimeout(() => wire.di(today(messages.to_watch, Date.now() - NOW)), 100);
  if (wanted === 'copa-mira') setTimeout(() => wire.di(today(galaxy.watch, Date.now() - NOW)), 100);
  if (wanted === 'copa-acaba') setTimeout(() => { const [state0, last] = SHOW['copa-acaba']; put(state0, { ...galaxy.rooms.over, you: last.you }); }, 1500);
  if (wanted === 'resultado') setTimeout(() => put(...SHOW.resultado), 400);
  const moment = { remontada: { kind: 'comeback', who: ['t9'], n: null }, 100: { kind: 'round-light', who: ['t3'], n: 100 }, todas: { kind: 'all-lights', who: ['t9'], n: null }, ultimos: { kind: 'last', who: ['t2', 't3'], n: null } }[q.get('aviso')];
  if (moment) setTimeout(() => wire.di({ t: 'to_moment', ...moment }), 500);
  if (wanted.startsWith('duelo-amigos')) setTimeout(() => wire.di({ t: 'to_cheers', items: [0, 1, 3], n: 4 }), 900);
  if (wanted === 'todo') whole();
}
