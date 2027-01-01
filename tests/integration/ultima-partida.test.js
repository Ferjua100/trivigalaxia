// «Última partida» (Zona de adultos › Cuentas) y «Última vez» (Mis clases): cuentan todos los juegos, no solo el Trivial terminado (server/lib/lastPlayed.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameDay } from '../../server/lib/dates.js';
import { startTestServer } from '../helpers.js';
import { ok } from '../solo-kit.js';
import { jugador } from '../royale-kit.js';

const DAY = 86_400_000;

test('cualquier juego cuenta, se ordena por ello, y lo que no es jugar no cuenta', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { db } = srv, now = () => srv.ctx.now();
  const teacher = await srv.registerUser({ teacher: true });
  const { group } = await ok(teacher.client.post('/api/groups', { name: 'Los Cometas' }));
  const insert = (table, row) => db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row));
  const plays = {
    trivial: (userId) => srv.services.activity.recordGame({ userId, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 1, total: 2 }),
    a_medias: (userId) => srv.services.activity.recordAnswer({ userId, questionId: 'alfa-1-1', packId: 'alfa', difficulty: 1, correct: true, ms: 900, mode: 'classic' }),
    crucigrama: (user_id) => insert('crossword_plays', { user_id, play: 'esp-01', puzzle: 'p', state: '{}', created_at: now() - 1000, updated_at: now() }),
    cruci_online: (userId) => srv.services.rewards.grant(userId, { coins: 5 }, { reason: 'crossword_online', gameCoins: true }),
    clasicos: (user_id) => insert('classic_games', { user_id, game_id: 'g1', game: 'cards', variant: 'x', day: gameDay(now()), ended_at: now(), duration_ms: 1, players: 2, left_cards: 0, points: 0, won: 0, reason: 'end', paid_win: 0, coins: 0, xp: 0, calc_right: 0, calc_total: 0 }),
    ajedrez: (user_id) => insert('chess_learned', { user_id, item: 'peon', at: now() }),
    birds: (user_id) => insert('birds_runs', { user_id, run: 'r1', tipo: 'nivel', nivel: '1', started_at: now() }),
    calculo: (userId) => srv.services.classics.noteCalc(userId, { skill: 'mul', key: '3x4', level: 1, op: '3x4', ok: true }),
    // jugada sin red, y llega al día siguiente: cuenta cuando se jugó; lo que hace después sin jugar, no
    async royale(id, client) {
      const yo = await jugador(srv, { client });
      yo.hace('batalla', [{ modeId: 'classic', result: 'lose', crowns: 0, enemyCrowns: 3, durationSec: 100, mathCorrect: 0, mathWrong: 0, arenaId: 'reino_aprendices', difficulty: 'normal', cardsPlayed: [] }]);
      srv.advanceTime(DAY); yo.hace('tutorial.grantGift'); await ok(yo.manda());
    },
  };
  const nothing = {
    abrir_cruci: (user_id) => insert('crossword_plays', { user_id, play: 'esp-01', puzzle: 'p', state: '{}', created_at: now(), updated_at: now() }),
    premio: (userId) => srv.services.rewards.grant(userId, { coins: 50 }, { reason: 'teacher_gift' }),
    birds_reserva: (user_id) => insert('birds_runs', { user_id, run: 'r2', started_at: now() }),
    async royale_mirar(id, client) { const yo = await jugador(srv, { client }); yo.hace('arranque'); yo.hace('tutorial.finish', [{ gift: true }]); yo.hace('shop.buy', ['gift_daily']); await ok(yo.manda()); },
  };
  const kids = [], days = {};
  for (const name of [...Object.keys(plays), ...Object.keys(nothing)]) {
    const kid = await srv.registerUser({ username: name });
    await ok(kid.client.post('/api/groups/join', { code: group.code }));
    kids.push([name, kid]);
  }
  for (const [name, { id, client }] of kids) {
    srv.advanceTime(DAY);
    days[name] = plays[name] ? gameDay(now()) : null;
    await (plays[name] ?? nothing[name])(id, client);
  }
  const headers = await srv.adultHeaders(teacher.client);
  const list = async (dir) => (await ok(teacher.client.get(`/api/adults/accounts?sort=lastPlayedAt&dir=${dir}`, headers))).accounts;
  const shown = await list('asc');
  assert.deepEqual(Object.fromEntries(shown.map((a) => [a.username, a.lastPlayedAt && gameDay(Date.parse(a.lastPlayedAt))])), days);
  const order = Object.keys(plays);
  assert.deepEqual(shown.slice(0, order.length).map((a) => a.username), order);
  assert.deepEqual((await list('desc')).slice(0, order.length).map((a) => a.username), order.toReversed(), 'los que no han jugado, al final');

  const { members } = await ok(teacher.client.get(`/api/groups/${group.id}`));
  assert.deepEqual(Object.fromEntries(members.map((m) => [m.username, m.lastPlayedDay])), days, 'en Mis clases, lo mismo');
});
