// Utilidades de los tests de crucigramas en solitario (tests/integration/crucigramas-{jugar,premios,secreto,ayudas}.test.js).
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';
import { solutionOf } from './fixtures/crosswords.js';

/** Lunes 12 de enero de 2026, por la tarde. Los diarios de prueba empiezan el día 1 de ese mes. */
export const MONDAY = Date.parse('2026-01-12T16:00:00Z');

/** Servidor con crucigramas de prueba, a una hora fija, y con atajos para jugar por la API. */
export async function startSolo(t, { now = MONDAY, ...opts } = {}) {
  const srv = await startTestServer({ crosswords: true, ...opts });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, [], 'todos los módulos deben cargar');
  srv.setNow(now);
  const solo = { ...srv };
  const url = (play, action = '') => `/api/crosswords/plays/${play}${action && `/${action}`}`;
  const ok = async (request) => { const res = await request; assert.equal(res.status, 200, res.text); return res.body; };
  solo.ok = ok;
  /** Comprueba el error y devuelve `error`. */
  solo.fails = async (request, status, code) => {
    const res = await request;
    assert.deepEqual([res.status, res.body?.error?.code], [status, code], res.text);
    return res.body.error;
  };
  solo.solution = (play) => solutionOf(srv.services.crosswordContent.get(srv.db.prepare('SELECT puzzle FROM crossword_plays WHERE play = ?').pluck().get(play) ?? play));
  solo.open = (who, play, extra = {}) => ok(who.client.post('/api/crosswords/plays', { play, ...extra }));
  solo.see = (who, play) => ok(who.client.get(url(play)));
  solo.word = (who, play, row, word = solo.solution(play).rows[row]) => ok(who.client.post(url(play, 'word'), { row, word }));
  solo.secret = (who, play, word = solo.solution(play).secret) => ok(who.client.post(url(play, 'secret'), { word }));
  solo.help = (who, play, body) => ok(who.client.post(url(play, 'help'), body));
  solo.url = url;
  solo.bag = (who) => srv.services.crosswordHelps.bag(who.id);
  /** Le pone ayudas en la bolsa sin pasar por ninguna fuente. */
  solo.setBag = (who, lot) => { for (const [kind, qty] of Object.entries(lot)) srv.db.prepare('INSERT INTO crossword_helps (user_id, kind, qty) VALUES (?, ?, ?) ON CONFLICT (user_id, kind) DO UPDATE SET qty = excluded.qty').run(who.id, kind, qty); };
  /** Lo termina escribiendo las filas que falten; `told` = cuántas pide antes a Lumi. Devuelve la última respuesta. */
  solo.finish = async (who, play, { told = 0, again = false } = {}) => {
    let view = await solo.open(who, play, again ? { again: true } : {});
    if (told) solo.setBag(who, { word: told });
    for (const { i, done } of view.board.rows) {
      if (done) continue;
      view = i < told ? await solo.help(who, play, { kind: 'word', row: i, seen: view.board.told }) : await solo.word(who, play, i);
    }
    assert.equal(view.board.done, true, `${play} sin terminar`);
    return view;
  };
  /** Da por hechos esos crucigramas de mapa, sin jugarlos: para abrir zonas y mapas. */
  solo.mark = (who, plays, stars = 1) => { for (const play of plays) srv.db.prepare("INSERT INTO crossword_plays (user_id, play, puzzle, state, stars, paid_stars, paid, times_done, done_day, created_at, updated_at) VALUES (?, ?, ?, NULL, ?, ?, 1, 1, '2026-01-01', 1, 1)").run(who.id, play, play, stars, stars); };
  solo.log = (who, reason) => srv.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND reason = ? AND currency = 'coins'").pluck().get(who.id, reason);
  solo.row = (who, play) => srv.db.prepare('SELECT * FROM crossword_plays WHERE user_id = ? AND play = ?').get(who.id, play);
  return solo;
}
export const range = (map, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${map}-${String(from + i).padStart(2, '0')}`);
