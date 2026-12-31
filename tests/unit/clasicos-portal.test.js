// Clásicos en el portal, la espera y el final (docs/CLASICOS.md §2, §6 y §7): cuándo se ve el juego, el cliente de las mesas con un WebSocket de
// mentira, lo que dicen los finales, y que ningún texto de estas pantallas lleva lo que no debe.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { EXAMPLES } from '../../public/dev/clasicos-ejemplos.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
for (const name of ['sessionStorage', 'localStorage']) Object.defineProperty(globalThis, name, { value: box(), configurable: true, writable: true });
let sockets = [];
globalThis.WebSocket = class {
  readyState = 0; sent = [];
  constructor(url) { this.url = url; sockets.push(this); }
  send(data) { const m = JSON.parse(data); if (m.t !== 'ping') this.sent.push(m); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen(); this.say({ t: 'hello', now: Date.now(), user: { id: 7 } }); this.say({ t: 'session', now: Date.now(), room: null, queue: null, invites: [] }); }
  drop(code) { this.readyState = 3; this.onclose({ code, reason: '' }); }
  say(msg) { this.onmessage({ data: JSON.stringify(msg) }); }
  last(type) { return this.sent.filter((m) => m.t === type).at(-1); }
};
globalThis.location ??= { protocol: 'http:', host: 'juego', hash: '' };
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible', documentElement: { classList: { contains: () => false } } };
globalThis.window ??= { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };

const { store } = await import('../../public/js/core/store.js');
const games = await import('../../public/js/core/games.js');
const { roomTarget } = await import('../../public/js/online/room-path.js');
const { keepOf } = await import('../../public/js/views/juegos/pendiente.js');
const { headline, tally } = await import('../../public/js/views/clasicos-sala/final.js');
const { youngerNote } = await import('../../public/js/views/clasicos/opciones.js');
const C = await import('../../shared/clasicos/calculo.js');
const { whenText } = await import('../../public/js/views/clasicos-mias.js');
const { tables } = await import('../../public/js/online/tables-client.js');
const { RID } = await import('../../shared/clasicos/online.js');

const NONE = { packsOff: [], modesOff: [], difficultiesOff: [], soundsOff: false };
const meta = (classics, modesOff = []) => store.set('meta', { notices: { missions: 0, crosswords: { daily: 'todo', streak: 0, sends: 0 }, classics, torres: null, birds: null }, control: { ...NONE, modesOff } });
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); games.forgetGame(); store.set('me', { id: 7 }); });
const wait = (ms = 5) => new Promise((ok) => { setTimeout(ok, ms); });

test('Clásicos sale en el portal solo si el servidor lo tiene y nadie lo ha apagado', () => {
  const seen = () => games.availableGames().map((g) => g.id);
  meta(null); assert.deepEqual(seen(), ['trivia', 'crosswords'], 'el aviso vale null hasta el cierre');
  assert.equal(games.noticesReady(), true, 'pero la clave está, y el portal no se queda esperando');
  meta({ games: ['cards'], table: null }); assert.deepEqual(seen(), ['trivia', 'crosswords', 'classics']);
  meta({ games: ['cards'], table: null }, ['classics']); assert.deepEqual(seen(), ['trivia', 'crosswords']);
  store.set('meta', { notices: { missions: 0, crosswords: null }, control: NONE }); assert.equal(games.noticesReady(), false, 'sin la clave, aún se está cargando');
});

test('«Seguir jugando» enseña la mesa a medias, y se vuelve a ella', () => {
  assert.equal(keepOf({ classics: null }).gameId, 'trivia');
  assert.equal(keepOf({ classics: { games: ['cards'], table: null } }).gameId, 'trivia');
  assert.deepEqual(keepOf({ classics: { games: ['cards'], table: { code: 'KM7RT', game: 'cards' } } }), { gameId: 'classics', title: 'Seguir jugando', code: 'KM7RT', text: 'Tu mesa: La Última Carta', to: '/clasicos/mesa/KM7RT' });
  assert.deepEqual(roomTarget({ code: 'KM7RT', game: 'classics' }), ['/clasicos/mesa/:code', { params: { code: 'KM7RT' } }]);
});

test('lo que dice el final, con uno, con dos, con nadie y a puntos', () => {
  const at = (id, final = {}, more = {}) => { const m = structuredClone(EXAMPLES[id]); Object.assign(m.final, final); return Object.assign(m, more); };
  const normal = EXAMPLES['final-normal'], me = normal.you.seat, other = normal.people.find((p) => p.seat !== me);
  assert.deepEqual(headline(at('final-normal', { winners: [me], reason: 'empty' })), { title: '¡Has ganado!', sub: '¡Te has quedado sin cartas!', won: true });
  assert.equal(headline(at('final-normal', { winners: [other.seat] })).title, `Ha ganado ${other.name}`);
  assert.equal(headline(at('final-normal', { winners: [me, other.seat], reason: 'time' })).title, `Habéis ganado ${other.name} y tú`);
  assert.equal(headline(at('final-normal', { winners: [me, other.seat], reason: 'time' })).sub, 'Con menos cartas que nadie');
  const one = [...normal.final.counts]; one[me] = 1;
  assert.equal(headline(at('final-normal', { winners: [other.seat], counts: one })).sub, 'Te quedaba 1 carta');
  assert.deepEqual(headline(EXAMPLES['final-medias']), { title: 'Os habéis quedado a medias. No pasa nada', sub: '', won: false });
  assert.match(headline(EXAMPLES['final-puntos']).sub, /^Tienes \d+ puntos$/);
});

test('la cuenta de las que lleva cada persona: nada en la primera, y el desempate', () => {
  const room = (...wins) => ({ you: { id: 'p1' }, people: wins.map((w, i) => ({ id: `p${i + 1}`, name: ['Nora', 'Leo', 'Vega'][i], wins: w })) });
  assert.equal(tally(room(1, 0, 0)), '');
  assert.equal(tally(room(1, 2, 0)), 'Leo 2 · Nora 1');
  assert.equal(tally(room(2, 2, 0)), 'Nora y Leo van 2 a 2. ¿La del desempate?');
  assert.equal(tally(room(2, 2)), 'Vais 2 a 2. ¿La del desempate?', 'siendo dos, de tú a tú');
});

test('al elegir operaciones se dice lo que le saldrá a quien aún no ha dado alguna, y es lo que sale', () => {
  const NAMES = { suma: 'sumas', resta: 'restas', tablas: 'tablas', division: 'divisiones', dobles: 'dobles', retos: 'retos' };
  assert.equal(youngerNote(['tablas']), 'A quien sea de 1.º le saldrán dobles.'); assert.equal(youngerNote(['suma', 'resta']), '');
  assert.equal(youngerNote(['tablas', 'division']), 'A quien sea de 1.º le saldrán dobles. A quien sea de 2.º le saldrán solo tablas.');
  for (let mask = 1; mask < 64; mask++) {
    const kinds = C.KIND_IDS.filter((_, i) => mask & (1 << i)), note = youngerNote(kinds);
    for (const level of C.LEVELS) {
      const now = C.kindsAt(kinds, level), line = (note ? note.split(/(?<=\w\.) /) : []).find((x) => { const [from, to = from] = x.match(/\d/g).map(Number); return level >= from && level <= to; });
      if (now.length === kinds.length && now.every((k) => kinds.includes(k))) assert.equal(line, undefined, `${kinds} ${level}`); else for (const k of now) assert.ok(line?.includes(NAMES[k]), `${kinds}, ${level}.º: sale ${now} y dice «${line}»`);
    }
  }
});
test('cuándo fue cada partida', () => {
  const now = new Date(2026, 0, 10, 18, 0);
  assert.equal(whenText(new Date(2026, 0, 10, 9, 0).toISOString(), now), 'Hoy');
  assert.equal(whenText(new Date(2026, 0, 9, 23, 0).toISOString(), now), 'Ayer');
  assert.ok(!['Hoy', 'Ayer'].includes(whenText(new Date(2026, 0, 2).toISOString(), now)));
});

test('el cliente de las mesas: respuesta por su número, lo viejo se tira, y al cortarse se repite con el mismo número', async () => {
  const session = (table = null) => ({ t: 'tb_session', now: Date.now(), table, queue: null, invites: [] }), room = structuredClone(EXAMPLES['espera-llena']);
  const opening = tables.connect(); await wait();
  assert.match(sockets[0].url, /[?&]mesas=3/, 'dice al conectar que conoce las mesas');
  sockets[0].open(); await wait(); sockets[0].say(session()); await opening;
  const s = sockets[0], joining = tables.join(room.code), sent = s.last('tb_join');
  assert.match(sent.rid, RID);
  s.say({ ...room, seq: 10, rid: 'otra-1' }); assert.equal(tables.room.seq, 10);
  let done = false; joining.then(() => { done = true; }); await wait(); assert.equal(done, false, 'esa respuesta era de otra petición');
  s.say({ ...room, seq: 11, rid: sent.rid }); assert.equal((await joining).seq, 11);
  s.say({ ...room, seq: 9 }); assert.equal(tables.room.seq, 11, 'uno atrasado no cuenta');
  s.say({ ...room, seq: 12 }); assert.equal(tables.room.seq, 12);

  const starting = tables.start(), first = s.last('tb_start');
  s.drop(1006);
  for (let n = 0; n < 60 && sockets.length < 2; n++) await wait(50);
  const again = sockets.at(-1); assert.notEqual(again, s, 'con mesa abierta vuelve enseguida');
  again.open(); await wait();
  assert.deepEqual(again.last('tb_start'), first, 'la misma petición, con el mismo número');
  assert.equal(tables.room.seq, 12, 'mientras, la mesa sigue ahí');
  again.say(session({ code: room.code, game: 'cards', phase: 'lobby' })); again.say({ ...room, seq: 13, rid: first.rid });
  assert.equal((await starting).seq, 13);

  const failing = tables.kick('p2'); again.say({ t: 'error', rid: again.last('tb_kick').rid, code: 'not_host', message: 'x' });
  await assert.rejects(failing, (e) => e.code === 'not_host');
  const stale = tables.act({ type: 'draw' }), act = again.last('tb_act');
  assert.equal(act.turnSeq, room.turnSeq);
  again.say({ t: 'error', rid: act.rid, code: 'stale', message: 'x' }); assert.equal(await stale, null, 'llegar tarde a una jugada no es un error');
  tables.act({ type: 'call' }).catch(() => {}); assert.ok(!('turnSeq' in again.last('tb_act')), 'avisar no depende del turno');
  again.say({ t: 'tb_left', code: room.code, reason: 'kicked' }); assert.equal(tables.room, null);
  again.drop(4001);                                              // cerrado del todo: sin reintentos no queda ningún reloj en marcha
});

test('si al volver de una actualización el servidor ya no sabe de mesas, la partida se da por perdida y nadie se queda esperando', async () => {
  const room = structuredClone(EXAMPLES['espera-llena']), left = [], off = tables.on('left', (m) => left.push(m)), before = sockets.length;
  const opening = tables.connect(); await wait();
  const s = sockets.at(-1); assert.ok(sockets.length > before); s.open(); await wait(); s.say({ t: 'tb_session', now: Date.now(), table: { code: room.code, game: 'cards', phase: 'playing' }, queue: null, invites: [] }); await opening;
  s.say({ ...room, seq: 50 }); assert.equal(tables.room.code, room.code);
  s.drop(1001);
  for (let n = 0; n < 60 && sockets.at(-1) === s; n++) await wait(50);
  const again = sockets.at(-1); assert.notEqual(again, s); again.open(); await wait();
  assert.ok(tables.updating); assert.ok(again.last('tb_session_get'));
  again.say({ t: 'error', code: 'unknown_type', message: 'x', re: 'tb_session_get' }); await wait();
  assert.equal(tables.room, null); assert.ok(!tables.updating); assert.deepEqual(left.map((m) => [m.code, m.reason]), [[room.code, 'lost']]);
  off(); again.drop(4001);
});

const ROOT = new URL('../../', import.meta.url), read = (f) => readFileSync(new URL(f, ROOT), 'utf8');
const list = (dir) => readdirSync(new URL(dir, ROOT), { recursive: true }).map((f) => `${dir}${f}`);
const MINE = [...list('public/js/views/').filter((f) => /clasicos/.test(f) && /\.js$/.test(f)), ...list('public/js/art/clasicos/').filter((f) => /\.js$/.test(f)), 'public/js/online/tables-client.js', 'public/js/online/clasicos-global.js',
  'public/css/views/clasicos.css', 'public/css/views/clasicos-sala.css', 'public/dev/clasicos.js', 'public/dev/clasicos.html'];

test('ni la marca ajena, ni las respuestas de los cálculos, ni una frase que suponga chico o chica', () => {
  assert.ok(MINE.length > 15);
  const brand = new RegExp(`\\b${['u', 'n', 'o'].join('')}\\s*!|\\b${['U', 'N', 'O'].join('')}\\b|${['mat', 'tel'].join('')}`, 'u');       // partido, para no escribirlo ni aquí
  for (const f of MINE) {
    const text = read(f), code = text.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$|\s\/\/ .*$/gm, '');
    assert.doesNotMatch(text, brand, f);
    assert.doesNotMatch(code, /clasicos\/calculo\.js/, `${f}: calculo.js es solo del servidor`);
    assert.doesNotMatch(code, /\b(bienvenido|listo para|preparado para|estás (solo|listo|seguro)|jugador\b(?!es))/iu, f);
  }
});
