// Torneo de ajedrez · LOS MOMENTOS de la pizarra (docs/TORNEO-AJEDREZ.md §6.6): `tour.moments`, { kind, id, text }, con la frase ya escrita.
//   mate   «¡Jaque mate de Nebu!»: solo se nombra a quien gana        pass   «¡Marea pasa a la Gran Final!»
//   point  «¡Punto para Fósil!» (por tiempo o rendirse)                draw   «Zumbo y Mochuelo, tablas: ¡qué igualado!»
//   best   lo mejor de la ronda, al acabarla: tres personas que no hayan salido antes ni vayan delante, mientras las haya. Hechos que no señalan a quien
//          perdió: mate con la dama, un peón coronado, tablas en el último minuto, la partida más larga, el primer enroque. No «el mate más rápido».
// Mientras se juega es UNA VENTANA con los últimos (WINDOW): lo nuevo va al final. A quien no pasa no se le nombra.
import { LIMITS } from '../../../shared/clasicos/ajedrez/torneo-online.js';
import { movesOf, replay } from '../../../shared/clasicos/ajedrez/partida.js';

const WINDOW = 6, MINUTE = 60_000;
const PIECES = Object.freeze({ q: 'la dama', r: 'la torre', b: 'el alfil', n: 'el caballo', p: 'un peón', k: 'el rey' });
const CASTLES = new Set(['e1g1', 'e1c1', 'e8g8', 'e8c8']);

export function createMoments(hub) {
  const moments = {}, nameOf = (tour, id) => tour.people.get(id)?.username ?? '…';
  const push = (tour, moment) => { tour.moments = [...tour.moments, moment].slice(-WINDOW); };

  /** Ha acabado una mesa. De una partida del cuadro solo se dice quién pasa (lo pone `passed`), y de la final, nada hasta la ceremonia. */
  moments.ended = (tour, x) => {
    if (x.cup) return;
    if (x.res === 'draw') { push(tour, { kind: 'draw', id: x.white, text: `${nameOf(tour, x.white)} y ${nameOf(tour, x.black)}, tablas: ¡qué igualado!` }); return; }
    const id = x.res === 'w' ? x.white : x.black;
    push(tour, x.reason === 'mate' ? { kind: 'mate', id, text: `¡Jaque mate de ${nameOf(tour, id)}!` } : { kind: 'point', id, text: `¡Punto para ${nameOf(tour, id)}!` });
  };
  moments.passed = (tour, id) => push(tour, { kind: 'pass', id, text: `¡${nameOf(tour, id)} pasa a la Gran Final!` });

  /** Con qué pieza se dio el mate, o null. */
  function matePiece(moves) {
    try { const list = movesOf(moves), last = list.at(-1), before = replay(moves, { plies: list.length - 1 }); return last.promo ?? before.pos.board['abcdefgh'.indexOf(last.from[0]) + (8 - Number(last.from[1])) * 8]?.toLowerCase() ?? null; } catch { return null; }
  }
  /** ¿Es un enroque esa jugada? Solo si quien sale de e1 o e8 es el rey. */
  function castledAt(moves) {
    const list = movesOf(moves), i = list.findIndex((m) => CASTLES.has(m.from + m.to));
    if (i < 0) return null;
    try { const pos = replay(moves, { plies: i }).pos; return pos.board['abcdefgh'.indexOf(list[i].from[0]) + (8 - Number(list[i].from[1])) * 8]?.toLowerCase() === 'k' ? i : null; } catch { return null; }
  }
  /**
   * Lo mejor de la ronda que acaba. @param {object[]} lines las partidas acabadas de la ronda (sin las del cuadro) @param {Set} ahead quienes van delante
   */
  moments.best = (tour, lines, ahead = new Set()) => {
    const found = [], add = (id, text, weight) => { if (id !== null && id !== undefined && tour.people.has(id)) found.push({ id, text, weight }); };
    let longest = null, castle = null;
    for (const l of lines) {
      const list = movesOf(l.moves ?? ''), winner = l.won === 'w' ? l.white : l.won === 'b' ? l.black : null;
      if (l.reason === 'mate' && winner !== null) { const piece = matePiece(l.moves); if (piece && piece !== 'k') add(winner, `Mate con ${PIECES[piece]}`, piece === 'q' ? 3 : 4); }
      list.forEach((m, i) => { if (m.promo) add(i % 2 ? l.black : l.white, 'Un peón coronado', 5); });
      if (l.won === 'draw' && l.bank && Math.min(...l.bank) < MINUTE && list.length >= 8) { add(l.white, 'Tablas en el último minuto', 4); add(l.black, 'Tablas en el último minuto', 4); }
      if (list.length >= 8 && (!longest || list.length > longest.n)) longest = { n: list.length, l };
      const at = castledAt(l.moves ?? ''); if (at !== null && (!castle || at < castle.at)) castle = { at, id: at % 2 ? l.black : l.white };
    }
    if (longest) { add(longest.l.white, 'La partida más larga', 2); add(longest.l.black, 'La partida más larga', 2); }
    if (castle) add(castle.id, 'El primer enroque', 3);
    // primero, quien no ha salido nunca ni va delante; una persona, una vez
    const fresh = (m) => (tour.shown.has(m.id) ? 0 : 2) + (ahead.has(m.id) ? 0 : 1), out = [];
    for (const m of found.sort((a, b) => fresh(b) - fresh(a) || b.weight - a.weight)) { if (out.length < LIMITS.best && !out.some((o) => o.id === m.id)) out.push(m); }
    for (const m of out) tour.shown.add(m.id);
    tour.moments = out.map(({ id, text }) => ({ kind: 'best', id, text }));
  };
  return moments;
}
