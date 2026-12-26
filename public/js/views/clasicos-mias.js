// Clásicos · «PARTIDAS» · #/clasicos/mias (contrato: docs/CLASICOS.md §10.6): mis números, las 20 últimas, las que se me resisten y mis reversos.
// Y en su apartado, las del ajedrez, para repasarlas o seguirlas (docs/AJEDREZ.md §9.4): ajedrez/partidas.js, con GET /api/classics/chess/me.
//
// Sin rojos ni porcentajes: cuántas, y ya está. «Las que se me resisten» solo las ve cada cual. Todo sale de GET /api/classics/me.
import { h, mount, plural } from '/js/core/dom.js';
import { Button, EmptyState, SkeletonRows, iconNode, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { reversoEl } from '/js/art/clasicos/cartas.js';
import { BACKS, DEFAULT_BACK } from '/shared/clasicos/premios.js';
import { SLUG } from './clasicos/comun.js';
import { BackTo, volver } from './clasicos/volver.js';
import { ChessGames } from './ajedrez/partidas.js';
import { chessCss, chessMe } from './ajedrez/portal.js';

/** «Hoy», «Ayer» o «3 de mayo». */
export function whenText(iso, now = new Date()) {
  const d = new Date(iso), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), n = Math.round((day(now) - day(d)) / 86_400_000);
  return n === 0 ? 'Hoy' : n === 1 ? 'Ayer' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
}

export default async function view(ctx) {
  await chessCss();
  const body = h('div.cla-mias__cuerpo', SkeletonRows({ rows: 5 }));
  const el = h('section.view.view--wide.cla-mias', BackTo(ctx, '/clasicos', 'Juegos clásicos', { ariaLabel: 'Volver a los juegos clásicos' }), h('header', h('h1', 'Mis partidas')), body);
  let data = null, chess = null;
  ctx.keys({ Escape: () => { ctx.sfx.play('back'); volver(ctx, '/clasicos'); } });

  /* ---------- las que se me resisten ---------- */
  const hard = h('section.cla-panel');
  function paintHard() {
    const list = data.calc?.resisted ?? [];
    hard.hidden = !data.calc?.total;
    mount(hard, h('h2', 'Las que se me resisten'), list.length ? [
      h('ul.cla-duras', list.slice(0, 8).map((x) => h('li', h('b', `${x.text} = ${x.result}`), h('small', x.trick)))),
      Button({ label: list.length === 1 ? 'Repasar' : `Repasar las ${list.length}`, icon: 'cerebro', variant: 'info', block: true, dataset: { act: 'repasar' }, onClick: async () => {
        const { openReview } = await import('./clasicos-sala/repasar.js'), { gone } = await openReview(list);
        if (gone.length) { data.calc.resisted = list.filter((x) => !gone.includes(x.key)); paintHard(); }
      } }),
    ] : h('p.cla-fino', 'Ninguna. ¡Las tienes todas dominadas!'));
  }

  /* ---------- los reversos ---------- */
  const backs = h('section.cla-panel');
  let choosing = false;
  async function choose(id) {
    if (choosing || data.back === id) return;
    choosing = true;
    try { data.back = (await ctx.api.post('/classics/back', { id })).back; ctx.sfx.play('select'); ctx.session.patch({ settings: { ...ctx.session.me.settings, classicsBack: data.back } }); } catch (e) { toast(e?.code === 'not_owned' ? 'Ese reverso aún no lo tienes.' : 'No se ha podido cambiar. Prueba otra vez.', { type: 'info', id: 'reverso' }); } finally { choosing = false; }
    if (ctx.signal.aborted) return;
    paintBacks(); backs.querySelector(`[data-reverso="${id}"]`)?.focus({ preventScroll: true });
  }
  function paintBacks() {
    const mine = new Map((data.backs ?? []).map((b) => [b.id, b]));
    mount(backs, h('h2', 'Mis reversos'), h('p.cla-fino', 'Es el dorso de tus cartas. Se ganan jugando.'), h('ul.cla-reversos', BACKS.map((b) => {
      const { owned = b.id === DEFAULT_BACK, howTo = b.how, progress = null } = mine.get(b.id) ?? {}, on = data.back === b.id, goal = progress?.goal ?? 0;
      const inside = [h('span', { aria: { hidden: 'true' } }, reversoEl(b.id)), h('b', b.name)];
      return h('li', owned ? h('button.cla-reverso', { type: 'button', class: { 'es-on': on }, aria: { pressed: String(on) }, dataset: { reverso: b.id }, 'on:click': () => choose(b.id) }, inside, h('small', on ? [iconNode('check'), ' Lo llevas'] : 'Ponérmelo'))
        : h('div.cla-reverso.es-falta', inside, h('small', howTo, goal > 1 ? ` (llevas ${Math.min(progress.value, goal)})` : '')));
    })));
  }

  /* ---------- las últimas ---------- */
  /** A puntos no se cuentan las cartas: serían solo las de la última ronda. */
  const toPoints = (g) => Number.isInteger(g.points);
  const row = (g) => h('li', icon(g.won ? 'trofeo' : 'juegos', { size: 32 }), h('span', h('b', g.won ? '¡Ganada!' : toPoints(g) ? plural(g.points, 'punto', 'puntos') : g.leftCards ? `Te quedaban ${plural(g.leftCards, 'carta', 'cartas')}`.replace('quedaban 1 ', 'quedaba 1 ') : 'Jugada'),
    h('small', [g.variant === 'calc' ? 'Con cálculo' : 'Normal', toPoints(g) ? (g.won ? plural(g.points, 'punto', 'puntos') : 'A puntos') : '', plural(g.players, 'persona', 'personas'), g.calcTotal ? `${g.calcRight} de ${g.calcTotal} cálculos` : ''].filter(Boolean).join(' · '))), h('time', { datetime: g.endedAt }, whenText(g.endedAt)));

  function paint() {
    const { played = 0, won = 0, bestCalcStreak = 0 } = data.games?.cards ?? {}, last = data.last ?? [];
    const numbers = [['juegos', played, played === 1 ? 'jugada' : 'jugadas'], ['trofeo', won, won === 1 ? 'ganada' : 'ganadas'], ['cerebro', data.calc?.right ?? 0, 'cálculos bien']];
    paintHard(); paintBacks();
    mount(body, h('div.cla-mias__dos', h('div', h('section.cla-panel', h('h2', 'La Última Carta'), h('div.cla-tus__n', numbers.map(([i, n, t]) => h('span', icon(i, { size: 34 }), h('b', String(n)), h('small', t)))),
      bestCalcStreak > 1 ? h('p.cla-fino.cla-racha', `Tu mejor racha de cálculo: ${bestCalcStreak} seguidas`) : null),
    last.length ? h('section.cla-panel', h('h2', 'Las últimas'), h('ul.cla-ultimas', last.map(row))) : h('section.cla-panel', EmptyState({ art: 'juegos', size: 110, title: 'Aún no hay ninguna', text: 'Cuando acabes una partida, saldrá aquí.', action: Button({ label: 'Crear partida', icon: 'jugar', onClick: () => ctx.navigate('/clasicos/:juego/crear', { params: { juego: SLUG } }) }) })), chessBox),
    h('div', hard, backs)));
    paintChess();
  }
  const chessBox = h('div');
  const paintChess = () => mount(chessBox, ChessGames(ctx, chess, { when: whenText, retry: async () => { chess = await loadChess(); if (!ctx.signal.aborted) paintChess(); } }));
  const loadChess = () => chessMe(ctx).catch((e) => { if (e?.name === 'AbortError') throw e; return null; });
  async function load() {
    mount(body, SkeletonRows({ rows: 5 }));
    try { [data, chess] = await Promise.all([ctx.api.get('/classics/me', { signal: ctx.signal }), loadChess()]); paint(); } catch (e) {
      if (e?.name !== 'AbortError') mount(body, EmptyState({ kind: 'conexion', size: 150, title: 'No se han podido cargar', text: 'Comprueba la conexión y prueba otra vez.', action: Button({ label: 'Reintentar', icon: 'recargar', onClick: load }) }));
    }
  }
  load();
  return el;
}
