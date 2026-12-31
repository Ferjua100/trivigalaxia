// El mapa de juegos (docs/MAPA-JUEGOS.md): las reglas comunes de shared/games-menu.js y la migración 680, con ida y vuelta a la versión anterior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import Database from 'better-sqlite3';
import { CONTROL } from '../../shared/constants.js';
import { featuredNow, halfDoneOf, keepPlaying, MENU, MENU_GAMES, MENU_TAGS, menuFilters, menuMatches, menuSearchOn } from '../../shared/games-menu.js';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const { GAMES } = await import('../../public/js/core/games.js');

const silent = { info() {}, warn() {}, error() {} };

test('los juegos del mapa son los dados de alta en el cliente, con el mismo interruptor', () => {
  assert.deepEqual(MENU_GAMES.map(({ id, mode }) => [id, mode]), GAMES.map(({ id, mode }) => [id, mode]));
  for (const { id, mode } of MENU_GAMES) assert.ok(mode === null || CONTROL.switchableModes.includes(mode), `${id}: el profe puede apagarlo`);
  for (const { tags } of MENU_GAMES) for (const tag of tags) assert.ok(MENU_TAGS.some(({ id }) => id === tag), tag);
});

test('con pocos juegos no salen ni filtros ni lupa', () => {
  const ids = MENU_GAMES.map(({ id }) => id);
  assert.ok(ids.length < MENU.filtersFrom);
  assert.deepEqual(menuFilters(ids), []);
  assert.equal(menuSearchOn(ids), false);
  assert.equal(menuSearchOn(Array(9).fill('trivia')), false);
  assert.equal(menuSearchOn(Array(10).fill('trivia')), true);
  // seis juegos: un filtro que los deja a todos, o a ninguno, no aporta
  assert.deepEqual(menuFilters(['trivia', 'trivia', 'trivia', 'crosswords', 'crosswords', 'classics']).map(({ id }) => id), ['solo', 'preguntas', 'calculo', 'palabras', 'estrategia']);
});

test('la lupa encuentra también dentro, sin tildes ni mayúsculas y desde el principio de la palabra', () => {
  for (const asked of ['AJEDREZ', 'última', 'ultima carta', 'dibu', 'clas', 'Pictio', '  ']) assert.ok(menuMatches('classics', 'Clásicos', asked), asked);
  for (const asked of ['jedrez', 'planeta', 'zzz']) assert.equal(menuMatches('classics', 'Clásicos', asked), false, asked);
});

test('«Seguir jugando»: lo que corre prisa primero, el crucigrama solo si está encendido y, sin nada a medias, el último', () => {
  const notices = {
    chessTournament: { code: 'AAAAA', phase: 'playing', role: 'player' }, classics: { games: [], table: { code: 'BBBBB', game: 'cards' } }, soloGame: { id: 'g_1', mode: 'classic' },
    gamesMenu: { last: 'crosswords', crossword: { play: 'barrio-01', kind: 'map', rowsDone: 2, rows: 5 }, featured: [] },
  };
  const off = (id) => id === 'trivia';
  assert.deepEqual(halfDoneOf(notices).map(({ kind }) => kind), ['tournament', 'table', 'solo', 'crossword']);
  assert.deepEqual(halfDoneOf(notices, off).map(({ kind }) => kind), ['tournament', 'table', 'solo'], 'lo empezado se termina; el crucigrama espera');
  assert.deepEqual(halfDoneOf(notices).at(-1), { play: 'barrio-01', kind: 'crossword', puzzle: 'map', rowsDone: 2, rows: 5, gameId: 'crosswords' });
  const quiet = { chessTournament: null, classics: null, soloGame: null, gamesMenu: { ...notices.gamesMenu, crossword: null } };
  assert.deepEqual(keepPlaying(quiet), { gameId: 'crosswords', kind: 'last' });
  assert.equal(keepPlaying(quiet, off), null, 'el último está apagado');
  assert.deepEqual(keepPlaying({}, undefined, 'trivia'), { gameId: 'trivia', kind: 'last' }, 'un servidor anterior: lo que recuerda este ordenador');
  assert.equal(keepPlaying(null), null);
});

test('lo del profe: lo último que puso y se puede jugar', () => {
  const notices = { gamesMenu: { featured: [{ groupId: 2, gameId: 'classics' }, { groupId: 1, gameId: 'trivia' }] } };
  assert.equal(featuredNow(notices).groupId, 2);
  assert.equal(featuredNow(notices, (id) => id === 'trivia').groupId, 1);
  assert.equal(featuredNow(notices, () => false), null);
  assert.equal(featuredNow({}), null);
});

test('migración 680: solo una tabla; repetirla no la vacía y la versión anterior borra clases y cuentas como siempre', async () => {
  const NAME = '680_games_menu', db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), before = all.filter(({ name }) => name !== NAME);
  assert.equal(all.filter(({ name }) => name.startsWith('680')).length, 1);
  await runMigrations(db, { migrations: before, log: silent });
  const tables = () => db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name").all(), old = tables();
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [NAME]);
  assert.deepEqual(tables().filter(({ name }) => name !== 'class_featured_games'), old);
  const teacher = Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, is_teacher, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES ('Profe', 'profe', 'x', 'x', 3, 1, 'lumi', 'basico', 'galaxia', 'novato', 1, 1, 1)`).run().lastInsertRowid);
  const group = (code) => Number(db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'A', '#fff', ?, 0, 0)").run(teacher, code).lastInsertRowid);
  const one = group('ABCDEF'), two = group('ABCDEG');
  for (const id of [one, two]) db.prepare("INSERT INTO class_featured_games VALUES (?, 'classics', '2026-12-31', 1)").run(id);
  db.exec(all.find(({ name }) => name === NAME).sql);
  assert.deepEqual(await runMigrations(db, { migrations: before, log: silent }), [], 'a la versión anterior no le estorba');
  const left = () => db.prepare('SELECT COUNT(*) FROM class_featured_games').pluck().get();
  assert.equal(left(), 2);
  db.prepare('DELETE FROM class_groups WHERE id = ?').run(one);
  assert.equal(left(), 1);
  db.prepare('DELETE FROM users WHERE id = ?').run(teacher);
  assert.equal(left(), 0);
  db.close();
});
