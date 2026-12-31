// TriviGalaxia — LOS JUEGOS que hay dentro de la aplicación (docs/CRUCIGRAMAS.md §6.8). Para añadir otro: una entrada aquí, sus
// rutas en routes.js con `game: '<id>'`, su interruptor en CONTROL.switchableModes y su aviso en GET /api/me (`notices.<id>`).
//
//   import { GAMES, gameById, availableGames, currentGame, setGame, gameHome, entryPath } from '/js/core/games.js';
//   availableGames()     los que se pueden jugar ahora: ni apagados por el profe ni sin contenido en este servidor
//   currentGame()        el juego en el que se está, o MAP si aún no se ha elegido: manda en el menú y en adónde vuelve «atrás» desde lo compartido
//   setGame('trivia', { played })   lo pone app.js al abrir una ruta de un juego (o MAP.id, al abrir el mapa); las compartidas (tienda, perfil, logros…) no lo cambian
//   gameHome()           '/inicio', '/crucigramas', '/clasicos', '/torres'… o '/juegos', si se viene del mapa
//   playPath()           a dónde lleva «¡A jugar!» desde lo compartido ('#/jugar' o '#/crucigramas')
//   entryPath()          adónde se va al entrar sin destino: a elegir juego, o al único que haya
//   backPath('/inicio')  adónde lleva de verdad «volver al inicio» (o al online): al del juego en el que se está. Otras rutas, tal cual
//   lastGame()           el último que abrió este jugador en este dispositivo (null si ninguno)
//   blockedPath(opts)    adónde ir en vez de a una pantalla de un juego que ahora no se puede jugar (null: se puede abrir)
//   noticesReady()       ¿han llegado ya los avisos de GET /api/me? Recién entrado con la contraseña, todavía no

import { TRIVIA_NAME } from '../../../shared/constants.js'; // así vale también en los tests de Node
import { TORRES, TORRES_NAME } from '../../../shared/torres/contrato.js';
import { BIRDS, BIRDS_NAME } from '../../../shared/birds/contrato.js';
import { NAV_ITEMS } from './routes.js';
import { store } from './store.js';
import { control } from './control.js';

const KEY = 'tg:juego';           // en sessionStorage: cada pestaña, el suyo; sobrevive a una recarga
const LAST_KEY = 'tg:juego:ultimo';   // en localStorage: { idDeJugador: juego }, para marcarlo al elegir

/** `mode`: su interruptor del profe (null = siempre encendido) · `notice`: su clave en `notices` de GET /api/me; sin ella, no hay juego. */
export const GAMES = Object.freeze([
  { id: 'trivia', name: TRIVIA_NAME, home: '/inicio', online: '/online', mode: null, notice: null, nav: NAV_ITEMS },
  { id: 'crosswords', name: 'Crucigramas', home: '/crucigramas', online: '/crucigramas/online', mode: 'crosswords', notice: 'crosswords', nav: Object.freeze([
    { id: 'inicio', label: 'Inicio', href: '#/crucigramas', icon: 'casa' },
    { id: 'mapas', label: 'Mapas', href: '#/crucigramas/mapas', icon: 'mapa' },
    { id: 'diario', label: 'Diario', href: '#/crucigramas/diario', icon: 'calendario' },
    { id: 'online', label: 'Online', href: '#/crucigramas/online', icon: 'online' },
    { id: 'tienda', label: 'Tienda', href: '#/tienda', icon: 'tienda' },
    { id: 'perfil', label: 'Perfil', href: '#/perfil', icon: 'perfil' },
  ]) },
  // docs/CLASICOS.md §2.1. Los `id` del menú son los de siempre: es lo que marcan las pantallas de todos (amigos → online)
  { id: 'classics', name: 'Clásicos', home: '/clasicos', online: '/clasicos', mode: 'classics', notice: 'classics', nav: Object.freeze([
    { id: 'inicio', label: 'Jugar', href: '#/clasicos', icon: 'jugar' },
    { id: 'mias', label: 'Partidas', href: '#/clasicos/mias', icon: 'trofeo' },
    { id: 'online', label: 'Amigos', href: '#/amigos', icon: 'amigos' },
    { id: 'tienda', label: 'Tienda', href: '#/tienda', icon: 'tienda' },
    { id: 'perfil', label: 'Perfil', href: '#/perfil', icon: 'perfil' },
  ]) },
  // docs/TORRES.md. `proper`: su nombre va tal cual en las frases, sin «los» ni minúsculas
  { id: TORRES, name: TORRES_NAME, proper: true, home: '/torres', online: '/amigos', mode: TORRES, notice: TORRES, nav: Object.freeze([
    { id: 'inicio', label: 'Jugar', href: '#/torres', icon: 'jugar' },
    { id: 'online', label: 'Amigos', href: '#/amigos', icon: 'amigos' },
    { id: 'tienda', label: 'Tienda', href: '#/tienda', icon: 'tienda' },
    { id: 'perfil', label: 'Perfil', href: '#/perfil', icon: 'perfil' },
  ]) },
  // docs/BIRDS.md. Es una sola pantalla, con sus propios menús dentro: este solo se ve en lo compartido, si se viene de él
  { id: BIRDS, name: BIRDS_NAME, proper: true, home: '/birds', online: '/amigos', mode: BIRDS, notice: BIRDS, nav: Object.freeze([
    { id: 'inicio', label: 'Jugar', href: '#/birds', icon: 'jugar' },
    { id: 'online', label: 'Amigos', href: '#/amigos', icon: 'amigos' },
    { id: 'tienda', label: 'Tienda', href: '#/tienda', icon: 'tienda' },
    { id: 'perfil', label: 'Perfil', href: '#/perfil', icon: 'perfil' },
  ]) },
].map(Object.freeze));

/** El mapa de juegos (docs/MAPA-JUEGOS.md §7). No es un juego: es donde se está antes de elegir, y su menú lleva solo lo que es de todos. */
export const MAP = Object.freeze({ id: 'mapa', name: 'todos los juegos', home: '/juegos', online: '/juegos', nav: Object.freeze([
  { id: 'inicio', label: 'Mapa', href: '#/juegos', icon: 'juegos' },
  { id: 'coleccion', label: 'Colección', href: '#/coleccion', icon: 'mochila' },
  { id: 'tienda', label: 'Tienda', href: '#/tienda', icon: 'tienda' },
  { id: 'online', label: 'Amigos', href: '#/amigos', icon: 'amigos' },
  { id: 'perfil', label: 'Perfil', href: '#/perfil', icon: 'perfil' },
]) });

export const gameById = (id) => GAMES.find((game) => game.id === id) ?? null;
export const gameAvailable = (id) => {
  const game = gameById(id);
  return Boolean(game) && (!game.mode || control.modeOn(game.mode)) && (!game.notice || Boolean(store.get('meta')?.notices?.[game.notice]));
};
export const availableGames = () => GAMES.filter((game) => gameAvailable(game.id));

let current = null;
export function currentGame() {
  if (!current) { try { current = placeById(sessionStorage.getItem(KEY)); } catch { /* modo privado */ } }
  if (current && current !== MAP && gameAvailable(current.id)) return current;
  return availableGames().length > 1 ? MAP : GAMES[0];      // con un solo juego no hay mapa
}
const placeById = (id) => (id === MAP.id ? MAP : gameById(id));
/** `played: false`: es de ese juego, pero mirarlo no es jugar (Mis clases): no queda como el último. */
export function setGame(id, { played = true } = {}) {
  const game = placeById(id);
  if (!game) return;
  if (game !== MAP && played) remember(id);
  if (game === current) return;
  current = game;
  try { sessionStorage.setItem(KEY, id); } catch { /* modo privado */ }
}
/** Al cerrar la sesión: el siguiente que entre en este ordenador empieza de cero. */
export function forgetGame() {
  current = null;
  try { sessionStorage.removeItem(KEY); } catch { /* modo privado */ }
}
const lastGames = () => { try { return JSON.parse(localStorage.getItem(LAST_KEY)) ?? {}; } catch { return {}; } };
export function lastGame() { return gameById(lastGames()[store.get('me')?.id])?.id ?? null; }
function remember(id) {
  const uid = store.get('me')?.id;
  if (!uid || lastGame() === id) return;
  const { [uid]: _, ...others } = lastGames();
  // en un ordenador del colegio entran muchos: se recuerdan los 40 últimos
  try { localStorage.setItem(LAST_KEY, JSON.stringify(Object.fromEntries([...Object.entries(others).slice(-39), [uid, id]]))); } catch { /* modo privado */ }
}
export const gameHome = () => currentGame().home;
/** A dónde lleva un «¡A jugar!» desde lo compartido (misiones, logros…): a jugar al juego en el que se está. */
export const playPath = () => (currentGame() === GAMES[0] ? '#/jugar' : `#${gameHome()}`);
export const entryPath = () => { const list = availableGames(); return list.length > 1 ? '/juegos' : list[0].home; };
/** La colección se abre desde el perfil o, sin haber elegido juego, desde el mapa. Lo demás del perfil (logros, estadísticas, guías) vuelve siempre a él. */
const fromMap = () => currentGame() === MAP && /^#\/coleccion(\?|$)/.test(globalThis.location?.hash ?? '');
export const backPath = (to) => (to === '/perfil' && fromMap() ? MAP.home : to === GAMES[0].home ? gameHome() : to === GAMES[0].online ? currentGame().online : to);

export const noticesReady = () => { const notices = store.get('meta')?.notices; return Boolean(notices) && GAMES.every((game) => !game.notice || game.notice in notices); };
/** Pantallas en las que se está jugando: lo que está en marcha se termina aunque el profe apague el juego. Decide el servidor. */
const IN_PLAY = new Set(['cruci-partida', 'cruci-sala', 'clasicos-sala', 'torneo-ajedrez', 'torneo-ajedrez-mandos', 'torneo-ajedrez-pizarra', 'torres-batalla', 'birds']);
export const blockedPath = (opts) => (!opts?.game || IN_PLAY.has(opts.name) || gameAvailable(opts.game) ? null : GAMES[0].home);
/** Lo que se le dice a quien se queda sin la pantalla que estaba viendo o a la que iba. */
export const blockedText = (id) => {
  const game = gameById(id);
  if (game?.proper) return control.modeOn(game.mode) ? `${game.name} no está disponible ahora.` : `Tu profe ha apagado ${game.name}.`;
  return game?.mode && !control.modeOn(game.mode) ? `Tu profe ha apagado los ${game.name.toLowerCase()}.` : `Los ${game?.name.toLowerCase() ?? 'juegos'} no están disponibles ahora.`;
};
