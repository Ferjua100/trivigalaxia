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
const { keepOf, openPath, todayOf } = await import('../../public/js/views/juegos/pendiente.js');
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

test('sin haber elegido juego, lo compartido lleva el menú del mapa y vuelve a él', () => {
  assert.equal(games.currentGame(), games.MAP);
  for (const to of ['/inicio', '/online']) assert.equal(games.backPath(to), '/juegos', to);
  const before = globalThis.location;
  for (const [hash, to] of [['#/coleccion', '/juegos'], ['#/coleccion?tipo=emotes', '/juegos'], ['#/logros', '/perfil'], ['#/estadisticas', '/perfil']]) { globalThis.location = { hash }; assert.equal(games.backPath('/perfil'), to, `de ${hash}`); }
  globalThis.location = before;
  assert.equal(games.playPath(), '#/juegos');
  for (const item of games.MAP.nav) { const r = routes.find((x) => `#${x.path}` === item.href); assert.ok(r && !r.game, `${item.href}: el menú del mapa lleva solo lo que es de todos`); assert.ok(r.name === item.id || r.nav === item.id || r.name === 'juegos', item.href); }
  games.setGame('trivia'); games.setGame(games.MAP.id);
  assert.equal(games.currentGame(), games.MAP, 'al volver al mapa, otra vez el suyo');
  assert.equal(games.lastGame(), 'trivia', 'y el último juego sigue siendo el que era');
  games.setGame('crosswords', { played: false }); assert.equal(games.lastGame(), 'trivia', 'mirarlo sin jugar no cuenta'); games.setGame(games.MAP.id);
  meta(CW, ['crosswords']);
  assert.equal(games.currentGame().id, 'trivia', 'con un solo juego no hay mapa');
});

test('desde lo compartido se vuelve al juego en el que se estaba, y lo demás va a donde iba', () => {
  games.setGame('trivia');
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
  assert.equal(games.currentGame(), games.MAP);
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

test('«Hoy»: de lo que más importa a lo que menos, y solo lo que hay', () => {
  const ids = (...a) => todayOf(...a).map((r) => r.id), full = { dailyReward: true, dailyChallenge: true, chests: 2, missions: 1, crosswords: { daily: 'todo', nextChestIn: 1, sends: 1 }, gamesMenu: { featured: [{ gameId: 'classics' }] } };
  assert.deepEqual(ids(full), ['featured', 'prize', 'sends', 'chests', 'missions', 'daily-crossword', 'daily-challenge']);
  assert.deepEqual(ids(full, { isTeacher: true }).slice(0, 1), ['prize'], 'a quien da clase no se le destaca lo suyo');
  assert.deepEqual(ids(full, { available: (id) => id === 'trivia', modeOn: () => false }), ['prize', 'chests', 'missions'], 'nada de juegos ni modos apagados');
  const text = (n, id) => todayOf(n).find((r) => r.id === id)?.text;
  assert.equal(text(full, 'sends'), '1 crucigrama'); assert.equal(text(full, 'daily-crossword'), '¡Hoy toca cofre!');
  assert.equal(text({ crosswords: { daily: 'started', nextChestIn: 4 } }, 'daily-crossword'), 'Lo tienes a medias');
  assert.deepEqual(ids({ crosswords: { daily: 'done', nextChestIn: 1, sends: 0 } }), ['prize'], 'hecho el de hoy, el cofre es de otro día');
  assert.equal(todayOf({})[0].done, true, 'el premio recogido se ve recogido');
  assert.deepEqual(ids(undefined), ['prize']);
});

test('«Seguir jugando»: lo que hay a medias, el último juego o por dónde empezar', () => {
  assert.deepEqual(keepOf({ soloGame: { mode: 'adventure' } }), { gameId: 'trivia', title: 'Seguir jugando', text: 'TriviGalaxia · nivel de la Campaña a medias', solo: true });
  assert.equal(keepOf({ soloGame: { mode: 'homework' }, gamesMenu: { last: 'crosswords' } }, { told: true }).gameId, 'crosswords', 'los deberes a medias ya los dice su recuadro');
  assert.deepEqual(keepOf({ gamesMenu: { crossword: { play: 'p1', kind: 'daily', rowsDone: 3, rows: 8 } } }), { gameId: 'crosswords', title: 'Seguir jugando', text: 'Crucigramas · 3 de 8 palabras', to: '/crucigramas/jugar/p1' });
  assert.equal(keepOf({ chessTournament: { code: 'ABC' }, soloGame: { mode: 'classic' } }).to, '/ajedrez/torneo/ABC');
  const classics = { soloGame: { mode: 'classic' }, gamesMenu: { last: 'classics', inside: 'cards', crossword: { play: 'p1', rowsDone: 3, rows: 8 } } };
  assert.deepEqual(keepOf(classics), { gameId: 'classics', title: 'Seguir jugando', text: 'La Última Carta', to: '/clasicos/cartas/crear' });
  assert.deepEqual(keepOf(classics, { modeOn: (mode) => mode !== 'cards' }), { gameId: 'classics', title: 'Seguir jugando', text: 'Clásicos' }, 'apagado: al menú');
  assert.deepEqual(keepOf({}, { last: 'crosswords' }), { gameId: 'crosswords', title: 'Seguir jugando', text: 'Crucigramas' });
  assert.deepEqual(keepOf({}), { gameId: 'trivia', title: 'Empieza por aquí', text: 'TriviGalaxia' });
  assert.equal(keepOf({ gamesMenu: { last: 'crosswords', featured: [{ gameId: 'classics' }] } }, { available: (id) => id !== 'crosswords' }).gameId, 'classics', 'el último está apagado: por lo del profe');
});

test('el tutorial, solo a quien estrena el Trivial', () => {
  assert.equal(openPath('trivia', { flags: {} }), '/tutorial');
  assert.equal(openPath('trivia', { flags: { tutorialDone: true } }), '/inicio');
  assert.equal(openPath('trivia', { flags: {}, stars: 12 }), '/inicio', 'ya jugaba y se lo saltó');
  assert.equal(openPath('crosswords', { flags: {} }), '/crucigramas');
});
