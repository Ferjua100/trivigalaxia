// «Clásicos» · MUESTRA del menú, crear, partida rápida, «Partidas», la espera y el final: la app de verdad, con un servidor de mentira hecho con los
// mensajes de clasicos-ejemplos.js. La mesa tiene la suya: /dev/clasicos-mesa.html.
//   (sin parámetros) el portal · ?ver=menu|crear|rapida|mias|unirse|ayuda|privacidad|perfil
//   ?ver=sala&ej=<ejemplo>   la sala con ese mensaje (espera-sola, espera-llena, espera-calculo, final-normal, final-calculo, final-puntos, final-medias, mirando…)
//   &sigue=1 una partida a medias · &invitan=1 llega una invitación · &permiso=off|private-only · &sin=1 (el servidor aún no tiene Clásicos) · &apagado=1 el modo apagado · &guia=olmo… · &nuevo=1 aún no ha jugado
//   &largos=1 con los nombres más largos que caben · &gano=1 (final) gano yo · &pierdo=1 (final) gana otra persona · &empate=1 ganan dos · &mando=0 (espera) manda otra persona · &visto=0 salen los dibujos de la primera vez
//   &calculo=1 (crear) con cálculo ya elegido, y las tablas del 6, 7 y 8
//   &sitios=0 &mirar=0 (unirse) sala llena, y sin poder mirar
//   &letra=grande|facil · &contraste=alto · &quieto=1
// window.muestra: { sala, enviar(mensaje), pedido: [mensajes que ha mandado la app], caer() corta la conexión, reiniciar() como en una actualización }
import { EXAMPLES } from '/dev/clasicos-ejemplos.js';
import { mergeConfig } from '/shared/clasicos/opciones.js';
import { BACKS } from '/shared/clasicos/premios.js';

const q = new URLSearchParams(location.search), off = q.get('permiso') ?? 'all';
/** Los ejemplos llevan una hora fija: se corren a la de ahora. */
const live = (msg) => { const gap = Date.now() - msg.now, walk = (x) => (typeof x === 'number' && Math.abs(x - msg.now) < 1e8 && x > 1e12 ? x + gap : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : x); return walk(msg); };

const CODE = 'KM7RT', settings = { sound: false, music: false, sfxVolume: 0, musicVolume: 0 };
const friends = [['Leo', 'rayo', 7, true], ['Vega', 'unicornio', 15, true], ['Hugo', 'dino', 9, true], ['Izan', 'robot', 4, false]].map(([username, avatar, level, online], i) => ({ id: 11 + i, username, level, online, equipped: { avatar, frame: 'basico' } }));
const me = {
  id: 1, username: 'Nora', grade: 3, coins: 840, gems: 12, xp: 5200, trophies: 200, bestTrophies: 220, league: 'plata', stars: 20, equipped: { avatar: 'michi', frame: 'estrellas', guide: q.get('guia') ?? 'lumi', title: 'novato', theme: 'galaxia' },
  streak: { current: 3, best: 9, lastDay: null, shieldAvailable: true }, ownedPacks: ['mates'], powerups: {}, settings, permissions: { online: off, breakMinutes: 0 }, isAdmin: false, isTeacher: false, createdAt: '2026-01-01T00:00:00.000Z',
  flags: { tutorialDone: true, onlineIntroSeen: true, ...(q.get('visto') !== '0' && { classicsCardsSeen: true, classicsCalcSeen: true }) },
};
const resisted = EXAMPLES['final-calculo'].final.you.calc.resisted;
const mine = q.has('nuevo') ? { games: { cards: { played: 0, won: 0, bestCalcStreak: 0 } }, last: [], calc: { right: 0, total: 0, resisted: [] }, backs: BACKS.map((b, i) => ({ id: b.id, owned: !i, howTo: b.how, progress: null })), back: 'galaxia' } : {
  games: { cards: { played: 31, won: 12, bestCalcStreak: 14 } }, calc: { right: 126, total: 150, resisted }, back: 'rayas',
  last: Array.from({ length: 6 }, (_, i) => ({ endedAt: new Date(Date.now() - i * 2e7).toISOString(), variant: i % 2 ? 'calc' : 'classic', players: 2 + (i % 4), won: i % 3 === 0, leftCards: i % 3 === 0 ? 0 : i, points: i === 1 ? 48 : null, calcRight: i % 2 ? 6 : 0, calcTotal: i % 2 ? 8 : 0 })),
  backs: BACKS.map((b, i) => ({ id: b.id, owned: i < 4, howTo: b.how, progress: i < 4 ? null : { value: 2, goal: Number(/\d+/.exec(b.how)?.[0] ?? 1) } })),
};
const running = q.has('sigue') ? { code: CODE, game: 'cards', phase: 'playing' } : null;
const REST = {
  '/api/me': () => ({ user: me, notices: { classics: q.has('sin') ? null : { games: ['cards'], table: running && { code: CODE, game: 'cards' } }, crosswords: { daily: null } }, control: q.has('apagado') ? { modesOff: ['classics'] } : {}, newDay: null, day: '2026-01-01', week: '2026-W01', nextDayInMs: 3.6e7, serverTime: new Date().toISOString() }),
  '/api/friends': () => ({ friends }), '/api/classics/me': () => mine, '/api/me/flags': () => ({ flags: me.flags }), '/api/classics/back': (b) => ({ back: b.id }),
  '/api/classics/review': (b) => { const x = resisted.find((r) => r.key === b.key); return { right: x.result === b.value, result: x.result, trick: x.trick, gone: x.result === b.value }; },
  [`/api/online/rooms/${CODE}`]: () => ({ room: { code: CODE, game: 'cards', hub: 'tables', phase: start.phase, seats: Number(q.get('sitios') ?? 4), max: 8, watch: q.get('mirar') !== '0', name: 'Leo' } }),
  '/api/profile/Nora': () => ({ profile: { ...me, level: 12, relation: 'self', classics: { played: 31, won: 12, calcRight: 126, bestCalcStreak: 14 }, stats: { games: 4 }, achievements: { unlocked: 0, total: 0, featured: [] } } }),
};
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const { pathname } = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (!pathname.startsWith('/api/')) return realFetch(input, init);
  const answer = REST[pathname];
  return new Response(JSON.stringify(answer ? answer(init?.body ? JSON.parse(init.body) : {}) : { error: { code: 'not_found', message: 'No está en la muestra.' } }), { status: answer ? 200 : 404, headers: { 'content-type': 'application/json' } });
};

/* ---------- el servidor de mentira ---------- */
const start = EXAMPLES[q.get('ej')] ?? EXAMPLES['espera-llena'];
const muestra = window.muestra = { EXAMPLES, sala: null, pedido: [], socket: null, enviar: null, caer: null, reiniciar: null };
function sample() {
  const m = structuredClone(start);
  if (q.has('largos')) m.people.forEach((p, i) => { if (i) p.name = ['Estrella_Fugaz16', 'MMMMMMMMMMMMMMMM', 'Capitana Cometa'][i % 3]; });
  if (q.get('mando') === '0') { m.host = m.people[1].id; m.you.host = false; }
  if (m.final && q.has('pierdo')) { const other = m.people[1].seat, my = m.you.seat; m.final.winners = [other]; m.final.counts[my] = 4; m.final.counts[other] = 0; }
  if (m.final && q.has('gano')) { const my = m.you.seat; m.final.counts[m.final.winners[0]] = 4; m.final.winners = [my]; m.final.counts[my] = 0; }
  if (m.final && q.has('empate')) m.final.winners = [m.people[0].seat, m.people[1].seat];
  if (m.final && q.has('racha')) m.people.forEach((p, i) => { p.wins = i < 2 ? 2 : 0; });
  return m;
}
const invite = { id: 'i1', code: CODE, game: 'cards', mode: 'classics', from: friends[0], expiresAt: Date.now() + 60_000 };
const session = () => ({ t: 'tb_session', now: Date.now(), table: muestra.sala ? { code: CODE, game: 'cards', phase: muestra.sala.phase } : running, queue: muestra.cola ?? null, invites: q.has('invitan') ? [invite] : [] });
const change = (fn, rid) => { const m = muestra.sala; fn(m); m.seq += 1; send({ ...live(m), rid }); };
const send = (msg) => setTimeout(() => muestra.socket?.onmessage?.({ data: JSON.stringify(msg) }), 30);
const open = (rid) => { const seq = (muestra.sala?.seq ?? 0) + 1; muestra.sala = sample(); muestra.sala.seq = Math.max(seq, muestra.sala.seq); send({ ...live(muestra.sala), rid }); };
const answers = {
  session_get: () => { send({ t: 'session', now: Date.now(), onlinePermission: off, canRooms: off !== 'off', canQuick: off === 'all', room: null, queue: null, invites: [] }); }, tb_session_get: () => send(session()), presence_get: () => send({ t: 'presence_list', friends: friends.map((f) => ({ id: f.id, status: f.username === 'Hugo' ? 'playing' : f.online ? 'online' : 'offline' })) }),
  tb_create: (m) => { open(); muestra.sala.config = mergeConfig(muestra.sala.config, m.config).config; change((r) => { r.people.length = 1; r.host = 'p1'; r.you.host = true; }, m.rid); }, tb_join: (m) => open(m.rid), tb_watch: (m) => open(m.rid), tb_resume: (m) => (muestra.sala ? change(() => {}, m.rid) : open(m.rid)),
  tb_config: (m) => change((r) => { r.config = mergeConfig(r.config, m.patch).config; r.you.calcLevel = r.config.calc ? r.you.calcLevel ?? 3 : null; }, m.rid), tb_level: (m) => change((r) => { r.you.calcLevel = m.level; }, m.rid),
  tb_kick: (m) => change((r) => { r.people = r.people.filter((p) => p.id !== m.id); }, m.rid), tb_leave: (m) => { muestra.sala = null; send({ t: 'tb_left', rid: m.rid, code: CODE, reason: 'left' }); },
  tb_again: (m) => change((r) => { const mineNow = r.people.find((p) => p.id === r.you.id); if (mineNow) mineNow.again = m.yes; r.clock = m.yes && r.people.filter((p) => p.again).length > 1 ? { kind: 'again', seat: null, endsAt: r.now + 10_000, ms: 10_000 } : null; }, m.rid),
  tb_start: (m) => { const next = structuredClone(EXAMPLES['mi-turno']); next.seq = muestra.sala.seq + 1; muestra.sala = next; send({ ...live(next), rid: m.rid }); }, tb_emote: (m) => { send({ t: 'tb_did', rid: m.rid }); send({ t: 'tb_emote', from: muestra.sala.you.id, kind: m.kind, id: m.id }); },
  tb_queue: (m) => { const t = Date.now(); const line = (extra) => send(muestra.cola = { t: 'tb_queue', now: Date.now(), state: 'searching', game: 'cards', variants: m.variants, since: t - Number(q.get('llevo') ?? 0) * 1000, waiting: { classic: 0, calc: 0 }, ...extra }); line({ rid: m.rid, ...(q.has('otros') && { waiting: { classic: 0, calc: 2 } }) }); }, tb_queue_leave: (m) => (muestra.cola = null, send({ t: 'tb_queue', rid: m.rid, state: 'out', reason: 'left' })),
  tb_invite: (m) => send({ t: 'tb_invite_sent', rid: m.rid, expiresAt: Date.now() + 60_000 }), tb_invite_reply: (m) => { if (m.accept) open(m.rid); },
};
class FakeSocket {
  constructor(url) { this.url = url; this.readyState = 0; muestra.socket = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); send({ t: 'hello', now: Date.now(), user: { id: 1, username: 'Nora' } }); }, 20); }
  send(data) { const m = JSON.parse(data); if (m.t === 'ping') { send({ t: 'pong', c: m.c, now: Date.now() }); return; } muestra.pedido.push(m); answers[m.t]?.(m); }
  close(code = 1000) { this.readyState = 3; this.onclose?.({ code, reason: '' }); }
}
window.WebSocket = Object.assign(FakeSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
Object.assign(muestra, { enviar: send, cambiar: (fn) => change(fn), caer: () => muestra.socket.close(1006), reiniciar: () => muestra.socket.close(1001) });

const PATHS = { menu: '/clasicos', crear: '/clasicos/cartas/crear', rapida: '/clasicos/cartas/rapida', mias: '/clasicos/mias', sala: `/clasicos/mesa/${CODE}`, unirse: `/unirse/${CODE}`, ayuda: '/ayuda?seccion=clasicos', privacidad: '/privacidad', perfil: '/perfil', portal: '/juegos' };
Object.assign(settings, { largeText: q.get('letra') === 'grande', dyslexiaFont: q.get('letra') === 'facil', highContrast: q.get('contraste') === 'alto', reduceMotion: q.has('quieto') });
try { sessionStorage.setItem('tg:juego', 'classics'); localStorage.setItem('tg:clasicos:cartas', q.has('calculo') ? '{"calc":true,"kinds":["tablas"],"tables":[6,7,8]}' : '{}'); } catch { /* da igual */ }
location.hash = PATHS[q.get('ver') ?? 'portal'] ?? '/juegos';
await import('/js/app.js');
