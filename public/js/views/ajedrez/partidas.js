// Clásicos · AJEDREZ · su apartado de «Partidas» (docs/AJEDREZ.md §6.4, §9.4 y §12): mis números, las guardadas, que se pueden seguir, y las últimas, para repasarlas.
//
//   ChessGames(ctx, me, { when, retry })  → el apartado. me: lo de GET /api/classics/chess/me, o null si no se ha podido cargar · when(fecha) → «Hoy»
//
// El resultado de cada una solo lo ve su dueño. Sin porcentajes ni cuántas se han perdido.
import { h, plural } from '/js/core/dom.js';
import { Button, EmptyState } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { piezaEl } from '/js/art/clasicos/ajedrez.js';
import { LIMITS, TIMES } from '/shared/clasicos/ajedrez/opciones.js';
import { SLUG, chessOn } from './portal.js';

export const rivalName = (g) => g.rival?.name ?? 'Alguien que ya no está';
/** «¡Ganada!», «Ganó Leo», «Tablas: empate» o «Guardada». */
export function resultText(g) { return { won: '¡Ganada!', draw: 'Tablas: empate', open: 'Guardada' }[g.result] ?? `Ganó ${g.rival?.name ?? 'la otra persona'}`; }

export function ChessGames(ctx, me, { when, retry = () => {} }) {
  if (!me) return h('section.cla-panel.ma-partidas', h('h2', 'Ajedrez'), h('p.cla-fino', 'No se han podido cargar tus partidas de ajedrez.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', onClick: retry }));
  const { games = [], stats = {} } = me, on = chessOn();
  if (!games.length && !on) return null;
  const review = (g, block) => Button({ label: 'Repasar', icon: 'ojo', size: 'sm', variant: 'info', block, ariaLabel: `Repasar la partida con ${rivalName(g)}`, dataset: { act: 'repasar-ajedrez' }, onClick: () => ctx.navigate('/ajedrez/repasar/:id', { params: { id: g.id } }) });
  const follow = (g) => Button({ label: 'Seguir', icon: 'jugar', size: 'sm', ariaLabel: `Seguir la partida con ${rivalName(g)}`, dataset: { act: 'seguir-ajedrez' }, onClick: () => ctx.navigate('/clasicos/:juego/crear', { params: { juego: SLUG }, query: { seguir: g.id } }) });
  const row = (g) => h('li', { dataset: { partida: g.id, resultado: g.result } }, h('span.ma-rey', { class: { 'es-b': g.color === 'b' }, aria: { hidden: 'true' } }, piezaEl(`${g.color}K`, { title: false })),
    h('span.ma-t', h('b', resultText(g), g.result !== 'lost' && h('span', ` · con ${rivalName(g)}`)), h('small', [g.color === 'w' ? 'Con blancas' : 'Con negras', plural(Math.ceil(g.plies / 2), 'jugada', 'jugadas'), TIMES[g.time]?.name, when(g.endedAt)].filter(Boolean).join(' · '))),
    h('span.ma-b', g.result === 'open' && on && g.plies <= LIMITS.fromPlies ? follow(g) : null, review(g)));
  const open = games.filter((g) => g.result === 'open'), rest = games.filter((g) => g.result !== 'open'), puzzles = (stats.mates ?? 0) + (stats.takes ?? 0);
  const numbers = [['juegos', stats.games ?? 0, stats.games === 1 ? 'terminada' : 'terminadas'], ['trofeo', stats.lessons ?? 0, stats.lessons === 1 ? 'lección' : 'lecciones'], ['cerebro', puzzles, puzzles === 1 ? 'reto' : 'retos']];
  return h('section.cla-panel.ma-partidas', { aria: { label: 'Ajedrez' } }, h('h2', 'Ajedrez'),
    !games.length ? EmptyState({ art: 'juegos', size: 110, title: 'Aún no hay ninguna', text: 'Aquí saldrán tus partidas, para volver a verlas.', action: Button({ label: 'Jugar al ajedrez', icon: 'jugar', onClick: () => ctx.navigate('/ajedrez') }) }) : [
      h('div.cla-tus__n', numbers.map(([i, n, t]) => h('span', icon(i, { size: 34 }), h('b', String(n)), h('small', t)))),
      open.length ? [h('h3', 'Para seguir otro día'), h('ul.ma-lista', open.map(row))] : null,
      rest.length ? [h('h3', 'Las últimas'), h('ul.ma-lista', rest.map(row))] : null]);
}
