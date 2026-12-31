// Torneo de ajedrez · EL TRATO CON LAS MESAS (docs/TORNEO-AJEDREZ.md §7.1 y §8.3). Cada partida es una mesa normal de ctx.services.tableRooms, con
// `batch`: aquí se crean, se paran, se guardan y se rehacen, y de aquí salen los tableros en pequeño (`ct_boards`).
//
// Lo que se le pide a las mesas (parte A), y nada más:
//   batches: Map lote → { ended(room, { reason, won }), moved(room), broken(room) }
//   startBatch({ batch, game: 'chess', config, users: [blancas, negras], resume }) → { code }
//   batchPause(code) · batchResume(code) · batchTime(code, ms) · batchEnd(code, 'w'|'b'|'draw') · batchTake(code) · batchPeek(code) · glance(code)
// `resume`, y lo que dan batchTake y batchPeek: { moves, bank: [ms, ms], acts: [n, n], playedMs, gameId, asked }.
// UN SOLO CAMINO (§10): «otro día», reinicio y caída son lo mismo, leer la línea de la base y llamar a startBatch con `resume`.
import { S2C } from '../../../shared/clasicos/ajedrez/torneo-online.js';
import { movesOf, replay } from '../../../shared/clasicos/ajedrez/partida.js';
import { inCheck } from '../../../shared/clasicos/ajedrez/reglas.js';
import { norm } from './views.js';

const START = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR';

export function createMesas(hub) {
  const { ctx } = hub, mesas = {}, byCode = new Map();
  const tables = () => ctx.services.tableRooms;
  const batchOf = (tour) => `ct${tour.id}`;
  const safe = (what, fn, fallback = null) => { try { return fn(); } catch (err) { ctx.log.error(`torneo de ajedrez: ${what}:`, err); return fallback; } };
  const codeOf = (room) => (typeof room === 'string' ? room : room?.code);
  const snap = (data) => (data ? { moves: typeof data.moves === 'string' ? data.moves : Array.isArray(data.moves) ? data.moves.join('') : '', bank: Array.isArray(data.bank) ? [Math.max(0, Math.round(data.bank[0])), Math.max(0, Math.round(data.bank[1]))] : null,
    acts: data.acts ?? [0, 0], playedMs: data.playedMs ?? 0, gameId: data.gameId ?? null, asked: data.asked ?? null } : null);

  /** Apunta el torneo como lote: las mesas le avisan de lo que pasa en las suyas. */
  mesas.attach = (tour) => {
    const find = (room) => { const entry = byCode.get(codeOf(room)); return entry?.tour === tour && !tour.dead ? entry.x : null; };
    tables()?.batches?.set(batchOf(tour), {
      tables: tour.reserved ?? 0,
      ended(room, info = {}) { const x = find(room); if (x) hub.guard(tour, 'acaba una mesa', () => hub.flow.tableEnded(tour, x, { won: info.won, reason: info.reason, ...(snap(info.moves !== undefined ? info : safe('leer la mesa', () => tables().batchPeek(x.code))) ?? {}) })); },
      moved(room) { const x = find(room); if (x) { x.movedAt = ctx.now(); mesas.dirty(tour, x.n); } },
      broken(room) { const x = find(room); if (x) hub.guard(tour, 'se rompe una mesa', () => hub.flow.tableEnded(tour, x, { won: 'draw', reason: 'broken' })); },
    });
  };
  /** Las mesas que hacen falta para tanta gente, con un par más para quien llegue. */
  mesas.need = (people) => Math.min(20, Math.ceil(Math.max(people, 4) / 2) + 1);
  /** ¿Caben `n` mesas reservadas más? Si las mesas no saben contestar, sí. */
  mesas.fits = (n) => n <= 0 || (tables()?.batchFits?.(n) ?? true);
  /** El lote cuenta como ocupadas las mesas que tiene reservadas, aunque aún no existan (`LIMITS.tables` de las mesas, §5). Solo crece. */
  mesas.reserve = (tour, n) => { tour.reserved = Math.max(tour.reserved ?? 0, n); const lot = tables()?.batches?.get(batchOf(tour)); if (lot) lot.tables = tour.reserved; };
  mesas.detach = (tour) => {
    tables()?.batches?.delete(batchOf(tour));
    for (const [code, entry] of byCode) if (entry.tour === tour) byCode.delete(code);
    tour.boardsTimer?.cancel(); tour.boardsTimer = null;
  };

  /** Crea la mesa, sienta a las dos personas y empieza, sin sala de espera. Con `resume`, sigue desde ahí. @returns {boolean} false si no se ha podido */
  mesas.start = (tour, x, resume = null) => {
    const made = safe('abrir una mesa', () => tables().startBatch({ batch: batchOf(tour), game: 'chess', config: { time: `${x.mins}+0`, white: 0, help: tour.help, watch: false }, users: [x.white, x.black], resume }));
    if (!made?.code) return false;
    Object.assign(x, { code: made.code, state: 'playing', movedAt: ctx.now(), glance: null });
    byCode.set(made.code, { tour, x });
    mesas.dirty(tour, x.n);
    return true;
  };
  const live = (x) => x.code && byCode.has(x.code);
  mesas.forget = (x) => { if (x.code) byCode.delete(x.code); };
  mesas.pause = (x) => { if (live(x)) safe('parar una mesa', () => tables().batchPause(x.code)); };
  mesas.resume = (x) => { if (live(x)) safe('seguir una mesa', () => tables().batchResume(x.code)); };
  mesas.time = (x, ms) => { if (live(x)) safe('dar tiempo', () => tables().batchTime(x.code, ms)); };
  /** La acaba con ese resultado: la mesa avisará con `ended`. */
  mesas.end = (x, won) => (live(x) ? safe('acabar una mesa', () => { tables().batchEnd(x.code, won); return true; }, false) : false);
  /** La cierra sin resultado y devuelve con qué seguirla. */
  mesas.take = (x) => { if (!live(x)) return null; x.glance = mesas.glanceOf(x); const data = snap(safe('guardar una mesa', () => tables().batchTake(x.code))); byCode.delete(x.code); return data; };
  mesas.peek = (x) => (live(x) ? snap(safe('leer una mesa', () => tables().batchPeek(x.code))) : null);

  // ───────── los tableros en pequeño ─────────
  /** Las casillas y lo demás, sacado de las jugadas: para una mesa ya cerrada, o si la mesa no contesta. */
  function fromMoves(x) {
    const moves = x.moves ?? '';
    try { const g = replay(moves), list = movesOf(g.moves), last = list.at(-1) ?? null; return { b: g.pos.board, t: g.pos.turn, l: last ? `${last.from}${last.to}` : null, c: x.bank ?? [x.mins * 60_000, x.mins * 60_000], k: inCheck(g.pos), p: list.length }; } catch { return { b: START, t: 'w', l: null, c: x.bank ?? [0, 0], k: false, p: 0 }; }
  }
  mesas.glanceOf = (x) => {
    const g = (live(x) && x.state === 'playing' ? safe('mirar una mesa', () => tables().glance?.(x.code)) : null) ?? x.glance ?? fromMoves(x);
    return { n: x.n, b: g.b, t: g.t, l: g.l ? String(g.l).slice(0, 4) : null, c: [Math.max(0, Math.round(g.c?.[0] ?? 0)), Math.max(0, Math.round(g.c?.[1] ?? 0))], k: Boolean(g.k), p: g.p ?? 0, ...(g.f && x.state === 'playing' && { f: true }) };
  };
  /** Un `ct_boards` con esas mesas (todas, sin `only`). */
  mesas.boards = (tour, only = null) => ({ t: S2C.boards, serverTime: ctx.now(), tables: tour.tables.filter((x) => x.state !== 'saved' && (!only || only.has(x.n))).map(mesas.glanceOf) });
  /** Ha cambiado ese tablero: se manda, con los demás que cambien, como mucho cada medio segundo. */
  mesas.dirty = (tour, n) => {
    (tour.dirty ??= new Set()).add(n);
    tour.boardsTimer ??= hub.later(hub.timings.boardsMs, () => { tour.boardsTimer = null; mesas.flush(tour); }, tour);
  };
  mesas.flush = (tour) => {
    const changed = tour.dirty ?? new Set();
    tour.dirty = new Set();
    if (!changed.size) return;
    const cache = new Map(), glance = (n) => { if (!cache.has(n)) { const x = tour.tables.find((t) => t.n === n); cache.set(n, x ? mesas.glanceOf(x) : null); } return cache.get(n); };
    for (const { conn, looks } of hub.watchers(tour)) {
      const list = [...changed].filter((n) => looks === null || looks.has(n)).map(glance).filter(Boolean);
      if (list.length) hub.send(conn, { t: S2C.boards, serverTime: ctx.now(), tables: list });
    }
  };
  mesas.norm = norm;
  mesas.size = () => byCode.size;
  return mesas;
}
