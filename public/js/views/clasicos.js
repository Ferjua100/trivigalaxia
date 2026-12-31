// Clásicos · EL MENÚ · #/clasicos (contratos: docs/CLASICOS.md §10.2 y docs/AJEDREZ.md §12)
//
// Los tres juegos en grande: Dibuja y adivina y La Última Carta, que se juegan desde aquí, y el Ajedrez, que tiene su menú. Debajo, entrar con un código, los amigos conectados
// (invitar pregunta a cuál, crea una sala normal y le avisa), mis números y los juegos que vendrán, que son dibujos y no botones. Con una partida a medias,
// volver a ella va lo primero. Un juego apagado por el profe no sale.
// «Amigos conectados» y «¡Tu partida sigue en marcha!» salen también en el menú del ajedrez: son de ajedrez/amigos.js.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, NewVersion, isOutdated, openModal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { availableGames, gameAvailable, blockedText } from '/js/core/games.js';
import { RestingState } from '/js/ui/resting.js';
import * as hw from './inicio/deberes.js';      // con «* as»: una pestaña de la versión publicada tiene este módulo sin `homeworkCss`
import { rotuloEl } from '/js/art/clasicos/rotulo.js';
import { rotuloAjedrezEl } from '/js/art/clasicos/ajedrez.js';
import { dieEl, dominoEl, fanEl, lettersEl, pawnEl } from '/js/art/clasicos/portada.js';
import { tallerEl } from '/js/art/clasicos/dibuja.js';
import { tables } from '/js/online/tables-client.js';
import { CLASSICS_MODE, ERRORS } from '/shared/clasicos/online.js';
import { defaultConfig } from '/shared/clasicos/opciones.js';
import { SLUG, enterError, openRoom, seeTutorial } from './clasicos/comun.js';
import { BackTo, volver } from './clasicos/volver.js';
import { FriendsPanel, HalfBand } from './ajedrez/amigos.js';
import { bodegon, chessCss, gameOn, openChess } from './ajedrez/portal.js';
import { tarjetaJuegoEl } from './dibuja/fuera.js';
import { defaultConfig as chessConfig } from '/shared/clasicos/ajedrez/opciones.js';

/** Con más de un juego, antes de invitar hay que saber a cuál → 'draw' | 'cards' | 'chess' | null */
async function askGame(ctx, f) {
  const pick = (id, name, art) => h('button.me-cual', { type: 'button', dataset: { juego: id }, 'on:click': () => { ctx.sfx.play('click'); m.close(id); } }, h('span', { aria: { hidden: 'true' } }, art), h('b', name));
  const m = openModal({ title: '¿A qué jugáis?', size: 'sm', class: 'me-pregunta', content: [h('p.cla-fino', `Invitas a ${f.username}.`), h('div.me-cuales', gameOn('draw') ? pick('draw', 'Dibuja y adivina', tallerEl()) : null, gameOn('cards') ? pick('cards', 'La Última Carta', fanEl()) : null, gameOn('chess') ? pick('chess', 'Ajedrez', bodegon()) : null)] });
  const drop = () => m.close();
  ctx.signal.addEventListener('abort', drop, { once: true });
  const game = await m.closed;
  ctx.signal.removeEventListener('abort', drop);
  return game ?? null;
}

export default async function view(ctx) {
  await Promise.all([chessCss(), useCss('/css/views/dibuja-arte.css'), useCss('/css/views/dibuja-fuera.css'), hw.homeworkCss?.()]);
  const { session, store } = ctx;
  if (!gameAvailable('classics') && !control.modeOn(CLASSICS_MODE)) return RestingState(ctx, { title: 'Los clásicos están descansando', text: blockedText('classics') });
  let busy = false;
  const deberes = hw.HomeworkStrip(ctx);       // sus deberes, si está en una clase: el mismo recuadro que en los otros dos juegos
  const online = () => session.me?.permissions?.online ?? 'all';

  const band = HalfBand(ctx);

  /* ---------- La Última Carta ---------- */
  const create = Button({ label: 'Jugar', ariaLabel: 'Jugar a La Última Carta: crear partida', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/clasicos/:juego/crear', { params: { juego: SLUG } }) });
  const quick = Button({ label: gameOn('draw') && gameOn('chess') ? 'Rápida' : 'Partida rápida', ariaLabel: 'Partida rápida', icon: 'rayo', size: 'lg', variant: 'info', dataset: { act: 'rapida' }, onClick: () => ctx.navigate('/clasicos/:juego/rapida', { params: { juego: SLUG } }) });
  const code = Button({ label: 'Tengo un código', icon: 'llave', variant: 'info', size: 'lg', dataset: { act: 'codigo' }, onClick: () => ctx.navigate('/unirse') });
  const why = h('p.cla-hero__porque', { role: 'status', hidden: true });
  function paintOnline() {
    const mode = online();
    for (const b of [create, code]) b.setDisabled(mode === 'off');
    draw.setDisabled(mode === 'off', ERRORS.online_off);
    quick.setDisabled(mode !== 'all');
    why.hidden = mode === 'all';
    why.textContent = mode === 'off' ? ERRORS.online_off : 'La partida rápida está apagada para ti. Con código y con tus amigos sí puedes.';
    friends.paint();
  }
  const hero = h('section.me-juego.cla-hero', { aria: { label: 'La Última Carta' } }, h('h2.me-juego__r', rotuloEl('cartas1')), h('p.me-juego__p', 'Echa una del mismo color o número'),
    h('ul.me-juego__c.cla-chips', h('li', icon('amigos', { size: 20 }), '2 a 8'), h('li', icon('reloj', { size: 20 }), '5 min'),
      h('li', h('button', { type: 'button', dataset: { act: 'como' }, 'on:click': () => { ctx.sfx.play('click'); seeTutorial(ctx, 'all', { specials: true }); } }, icon('ayuda', { size: 20 }), 'Cómo se juega'))),
    h('div.me-juego__b.cla-hero__b', create, quick), h('span.me-juego__d', { aria: { hidden: 'true' } }, fanEl()));

  /* ---------- Dibuja y adivina ---------- */
  const draw = tarjetaJuegoEl({ fresh: true, play: () => ctx.navigate('/clasicos/:juego/crear', { params: { juego: 'dibuja' } }) });

  /* ---------- el Ajedrez, que tiene su menú ---------- */
  const toChess = Button({ label: 'Jugar', ariaLabel: 'Jugar al ajedrez', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'ajedrez' }, onClick: () => ctx.navigate('/ajedrez') });
  const chess = h('section.me-juego.es-ajedrez', { aria: { label: 'Ajedrez' } }, h('h2.me-juego__r', rotuloAjedrezEl()), h('p.me-juego__p', 'El de siempre. Y si no sabes, te enseña'),
    h('ul.me-juego__c.cla-chips', h('li', icon('amigos', { size: 20 }), '2'), h('li', icon('reloj', { size: 20 }), 'Como quieras')), h('div.me-juego__b', toChess), h('span.me-juego__d', { aria: { hidden: 'true' } }, bodegon()));

  /* ---------- amigos conectados ---------- */
  /** Una sala normal, y se le avisa. */
  const friends = FriendsPanel(ctx, { canInvite: () => online() !== 'off', invite: async (f) => {
    if (busy) return;
    busy = true;
    try {
      const on = ['draw', 'cards', 'chess'].filter(gameOn), game = on.length > 1 ? await askGame(ctx, f) : on[0];
      if (game === 'draw') await (await import('./dibuja/crear.js')).inviteFrom(ctx, f); else if (game === 'chess') await openChess(ctx, chessConfig(), { invite: f }); else if (game) await openRoom(ctx, defaultConfig(), { invite: f });
    } catch (e) { enterError(ctx, e); } finally { busy = false; }
  } });

  /* ---------- mis números ---------- */
  const mine = h('div.cla-tus__n', { aria: { live: 'polite' } });
  function paintMine(data) {
    const { played = 0, won = 0, bestCalcStreak = 0 } = data?.games?.cards ?? {};
    if (!played) { mount(mine, h('p.cla-fino', 'Cuando juegues alguna, aquí verás cómo te va.')); return; }
    mount(mine, [['trofeo', won, won === 1 ? 'ganada' : 'ganadas'], ['cerebro', data.calc?.right ?? 0, 'cálculos bien'], ['fuego', bestCalcStreak, 'seguidos']].map(([i, n, t]) => h('span', icon(i, { size: 30 }), h('b', String(n)), h('small', t))));
  }

  const soon = (name, ...art) => h('li', h('span.cla-pronto__dibujo', { aria: { hidden: 'true' } }, art), h('span', h('b', name), h('small', 'Próximamente')));
  const games = h('div.me-dos'), numbers = h('section.cla-panel.cla-tus', h('h2', 'Tus partidas'), mine);
  /** Arriba, en el móvil y la tableta: el mismo «Cambiar de juego» que en el ordenador está en el menú de al lado. */
  const other = BackTo(ctx, '/juegos', 'Cambiar de juego', { ariaLabel: 'Cambiar de juego' });
  other.classList.add('es-solo-movil');
  ctx.keys({ Escape: () => { if (other.hidden) return false; ctx.sfx.play('back'); volver(ctx, '/juegos'); return undefined; } });
  /** Un juego apagado no sale; si queda uno, a lo ancho. Lo que ya se ha ganado sigue ahí. */
  function paintGames() {
    const on = [gameOn('draw') ? draw : null, gameOn('cards') ? hero : null, gameOn('chess') ? chess : null].filter(Boolean);
    games.classList.toggle('es-una', on.length === 1); games.classList.toggle('es-tres', on.length === 3);
    mount(games, on.length ? on : RestingState(ctx, { title: 'Los clásicos están descansando', text: blockedText('classics') }));
    if (gameOn('cards')) hero.querySelector('.me-juego__b').after(why); else codeRow.append(why);
    other.hidden = availableGames().length < 2; codeRow.hidden = !on.length; friends.el.hidden = !on.length;
  }
  const codeRow = h('div.me-codigo.cla-hero__b', code);
  const el = h('section.view.view--wide.cla-menu.me', h('h1.sr-only', 'Clásicos'), other, band.el, deberes.el, games,
    h('div.me-tres', h('div.me-izq', codeRow, numbers, h('section.cla-pronto', h('h2', 'Más juegos de siempre'), h('ul', soon('Letras cruzadas', lettersEl()), soon('Parchís', dieEl(5), pawnEl('#1FA24D')), soon('Dominó', dominoEl(), dominoEl([[-1, -1], [1, 1]], [[0, 0]]))))), friends.el));

  /* ---------- lo que llega ---------- */
  ctx.api.get('/classics/me', { signal: ctx.signal }).then(paintMine).catch((e) => { if (e?.name !== 'AbortError') paintMine(null); });
  tables.connect().then(band.paint).catch((e) => { if (isOutdated(e)) mount(el, NewVersion({ text: 'Recarga la página para jugar a los clásicos.' })); });
  ctx.onCleanup(store.subscribe('me', (me) => { if (me) paintOnline(); }));
  onControl(ctx, () => { if (!control.modeOn(CLASSICS_MODE)) mount(el, RestingState(ctx, { title: 'Los clásicos están descansando', text: blockedText('classics') })); else paintGames(); });
  paintGames(); paintOnline();
  deberes.paint();
  deberes.load().catch(() => {});       // sin conexión se queda con lo que se sabía
  return el;
}
