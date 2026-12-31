// Elegir juego (docs/CRUCIGRAMAS.md §6.8): el registro de juegos, adónde se entra y se vuelve, y lo pendiente de cada tarjeta.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
Object.defineProperty(globalThis, 'sessionStorage', { value: box(), configurable: true, writable: true });
Object.defineProperty(globalThis, 'localStorage', { value: box(), configurable: true, writable: true });

const { store } = await import('../../public/js/core/store.js');
const games = await import('../../public/js/core/games.js');
const { ROUTES, NAV_ITEMS } = await import('../../public/js/core/routes.js');
const { pendingOf, openPath } = await import('../../public/js/views/juegos/pendiente.js');
const { CONTROL } = await import('../../shared/constants.js');

const NONE = { packsOff: [], modesOff: [], difficultiesOff: [], soundsOff: false };
const CW = { daily: 'todo', streak: 0, sends: 0 };
const meta = (crosswords, modesOff = []) => store.set('meta', { notices: { missions: 0, crosswords }, control: { ...NONE, modesOff } });
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); games.forgetGame(); store.set('me', { id: 7 }); meta(CW); });

const routes = ROUTES.map(([path, name, opts]) => ({ path, name, ...opts }));

test('cada juego tiene su portada, su menú y un interruptor que existe, y sus rutas dicen de qué juego son', () => {
  for (const game of games.GAMES) {
    const home = routes.find((r) => r.path === game.home);
    assert.equal(home?.game, game.id, game.home);
    assert.ok(game.mode === null || CONTROL.switchableModes.includes(game.mode), game.id);
    const ids = game.nav.map((i) => i.id);
    for (const item of game.nav) assert.ok(routes.some((r) => `#${r.path}` === item.href && r.nav === item.id), `${game.id}: ${item.href}`);
    for (const r of routes.filter((x) => x.game === game.id && x.nav)) assert.ok(ids.includes(r.nav), `${r.path} marca «${r.nav}», que no está en su menú`);
  }
  for (const r of routes) assert.ok(!r.game || games.gameById(r.game), r.path);
  for (const r of routes.filter((x) => x.path.startsWith('/crucigramas'))) assert.equal(r.game, 'crosswords', r.path);
  assert.equal(games.GAMES[0].nav, NAV_ITEMS, 'el menú del Trivial es el de siempre');
});

test('lo compartido no es de ningún juego y su pestaña está en los dos menús', () => {
  for (const path of ['/tienda', '/perfil', '/amigos', '/logros', '/misiones', '/estadisticas', '/ajustes', '/ayuda', '/cofres', '/niveles', '/unirse', '/juegos']) {
    const r = routes.find((x) => x.path === path);
    assert.ok(r, path);
    assert.equal(r.game, undefined, path);
    if (r.nav) for (const g of games.GAMES) assert.ok(g.nav.some((i) => i.id === r.nav), `${path}: «${r.nav}» falta en ${g.id}`);
  }
});

test('se entra a elegir solo si hay más de un juego', () => {
  assert.equal(games.entryPath(), '/juegos');
  meta(CW, ['crosswords']);
  assert.equal(games.entryPath(), '/inicio', 'apagado por el profe');
  meta(null);
  assert.equal(games.entryPath(), '/inicio', 'sin contenido en este servidor');
  meta(undefined);
  assert.equal(games.entryPath(), '/inicio', 'un servidor de la versión anterior, que no manda el aviso');
  meta(CW, ['crosswords-online']);
  assert.equal(games.entryPath(), '/juegos', 'solo se apaga el online');
});

test('desde lo compartido se vuelve al juego en el que se estaba, y lo demás va a donde iba', () => {
  assert.equal(games.backPath('/inicio'), '/inicio');
  assert.equal(games.backPath('/online'), '/online');
  assert.equal(games.playPath(), '#/jugar');
  games.setGame('crosswords');
  assert.equal(games.backPath('/inicio'), '/crucigramas');
  assert.equal(games.backPath('/online'), '/crucigramas/online', 'los amigos son de los dos juegos');
  assert.equal(games.backPath('/perfil'), '/perfil');
  assert.equal(games.playPath(), '#/crucigramas');
  meta(CW, ['crosswords']);
  assert.equal(games.currentGame().id, 'trivia', 'apagado: el menú es el del Trivial');
  assert.equal(games.backPath('/inicio'), '/inicio');
  meta(CW);
  assert.equal(games.currentGame().id, 'crosswords', 'y al encenderlo, se sigue donde se estaba');
  games.setGame('no-existe');
  assert.equal(games.currentGame().id, 'crosswords');
});

test('el último juego se recuerda por jugador; al cerrar la sesión, el siguiente empieza de cero', () => {
  games.setGame('crosswords');
  assert.equal(games.lastGame(), 'crosswords');
  games.forgetGame();
  store.set('me', { id: 8 });
  assert.equal(games.lastGame(), null);
  assert.equal(games.currentGame().id, 'trivia');
  store.set('me', { id: 7 });
  assert.equal(games.lastGame(), 'crosswords');
  localStorage.setItem('tg:juego:ultimo', '{roto');
  assert.equal(games.lastGame(), null);
});

test('una pantalla de un juego apagado lleva al Trivial; una partida en marcha se deja terminar', () => {
  assert.equal(games.blockedPath({ name: 'cruci-mapas', game: 'crosswords' }), null);
  meta(CW, ['crosswords']);
  assert.equal(games.blockedPath({ name: 'cruci-mapas', game: 'crosswords' }), '/inicio');
  assert.equal(games.blockedPath({ name: 'cruci-partida', game: 'crosswords' }), null);
  assert.equal(games.blockedPath({ name: 'cruci-sala', game: 'crosswords' }), null);
  meta(CW, ['crosswords', 'classics']);
  assert.equal(games.blockedPath({ name: 'ajedrez', game: 'classics' }), '/inicio');
  for (const name of ['clasicos-sala', 'torneo-ajedrez', 'torneo-ajedrez-mandos', 'torneo-ajedrez-pizarra']) assert.equal(games.blockedPath({ name, game: 'classics' }), null, `${name}: la ronda empezada termina`);
  assert.equal(games.blockedPath({ name: 'tienda' }), null);
  assert.match(games.blockedText('crosswords'), /profe ha apagado los crucigramas/);
  meta(null);
  assert.match(games.blockedText('crosswords'), /no están disponibles/);
});

test('lo pendiente de cada tarjeta', () => {
  const texts = (...a) => pendingOf(...a).map((p) => p.text);
  assert.deepEqual(texts('trivia', { soloGame: { mode: 'adventure' }, homeworkPending: 2, dailyReward: true, dailyChallenge: true }), ['Nivel de la Campaña a medias', '2 deberes por hacer', 'Tu premio de hoy', 'Reto diario']);
  assert.deepEqual(texts('trivia', { homeworkPending: 1, dailyChallenge: true }, { modeOn: () => false }), ['Deberes por hacer']);
  assert.deepEqual(texts('trivia', { homeworkPending: 3 }, { isTeacher: true }), []);
  assert.deepEqual(texts('trivia', { soloGame: { mode: 'classic' }, homeworkPending: 2, dailyReward: true }, { strips: true }), ['Tu premio de hoy'], 'lo que ya se ve encima no se repite');
  assert.deepEqual(texts('trivia', { soloGame: { mode: 'homework' }, homeworkPending: 1 }), ['Deberes a medias'], 'los deberes a medias no salen dos veces');
  assert.deepEqual(texts('crosswords', { crosswords: { daily: 'todo', nextChestIn: 1, streak: 1, sends: 1 } }), ['1 de un amigo', 'El de hoy', '¡Hoy toca cofre!']);
  assert.deepEqual(texts('crosswords', { crosswords: { daily: 'started', nextChestIn: 4, streak: 3, sends: 3 } }), ['3 de tus amigos', 'El de hoy, a medias']);
  assert.deepEqual(texts('crosswords', { crosswords: { daily: 'done', nextChestIn: 1, streak: 6, sends: 0 } }), [], 'hecho el de hoy, el cofre es de otro día');
  assert.deepEqual(pendingOf('trivia', undefined), []);
  assert.deepEqual(pendingOf('crosswords', {}), []);
});

test('el tutorial, solo a quien estrena el Trivial', () => {
  assert.equal(openPath('trivia', { flags: {} }), '/tutorial');
  assert.equal(openPath('trivia', { flags: { tutorialDone: true } }), '/inicio');
  assert.equal(openPath('trivia', { flags: {}, stars: 12 }), '/inicio', 'ya jugaba y se lo saltó');
  assert.equal(openPath('crosswords', { flags: {} }), '/crucigramas');
});
