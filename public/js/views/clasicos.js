// Clásicos · EL MENÚ · #/clasicos (contrato: docs/CLASICOS.md §10.2)
//
// La Última Carta en grande: crear, partida rápida o entrar con un código. Al lado, los amigos conectados (invitar crea una sala normal y le avisa)
// y mis números. Abajo, los juegos que vendrán, que son dibujos y no botones. Con una partida a medias, volver a ella va lo primero.
import { h, mount } from '/js/core/dom.js';
import { Button, NewVersion, SkeletonRows, isOutdated } from '/js/ui/index.js';
import { icon, guideEl } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { gameAvailable, blockedText } from '/js/core/games.js';
import { RestingState } from '/js/ui/resting.js';
import { HomeworkStrip } from './inicio/deberes.js';
import { rotuloEl } from '/js/art/clasicos/rotulo.js';
import { chessEl, dieEl, dominoEl, fanEl, pawnEl } from '/js/art/clasicos/portada.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { tables } from '/js/online/tables-client.js';
import { CLASSICS_MODE, ERRORS } from '/shared/clasicos/online.js';
import { defaultConfig } from '/shared/clasicos/opciones.js';
import { STATE, SLUG, byState, claCss, enterError, friendFace, friendsOf, openRoom, seeTutorial, stateOf } from './clasicos/comun.js';

const SHOWN = 4;             // amigos a la vista: los demás, en «Amigos»

export default async function view(ctx) {
  await claCss();
  const { session, store } = ctx;
  if (!gameAvailable('classics') && !control.modeOn(CLASSICS_MODE)) return RestingState(ctx, { title: 'Los clásicos están descansando', text: blockedText('classics') });
  let busy = false, friends = null;
  const deberes = HomeworkStrip(ctx);       // sus deberes, si está en una clase: el mismo recuadro que en los otros dos juegos
  const online = () => session.me?.permissions?.online ?? 'all';

  /* ---------- la partida a medias ---------- */
  const backBtn = Button({ label: 'Volver', icon: 'jugar', variant: 'success', dataset: { act: 'seguir' }, onClick: () => ctx.navigate('/clasicos/mesa/:code', { params: { code: half() } }) });
  const band = h('div.cla-sigue', { role: 'region', aria: { label: 'Tu partida a medias' }, hidden: true }, h('span', h('b', '¡Tu partida sigue en marcha!'), h('small', 'Te guardamos el sitio y las cartas.')), backBtn);
  function half() {
    const t = tables.session?.table;
    if (t) return t.phase === 'playing' || t.phase === 'paused' ? t.code : null;
    return tables.session ? null : store.get('meta')?.notices?.classics?.table?.code ?? null;
  }
  const paintBand = () => { band.hidden = !half(); };

  /* ---------- La Última Carta ---------- */
  const create = Button({ label: 'Crear partida', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/clasicos/:juego/crear', { params: { juego: SLUG } }) });
  const quick = Button({ label: 'Partida rápida', icon: 'rayo', variant: 'info', dataset: { act: 'rapida' }, onClick: () => ctx.navigate('/clasicos/:juego/rapida', { params: { juego: SLUG } }) });
  const code = Button({ label: 'Tengo un código', icon: 'llave', variant: 'info', dataset: { act: 'codigo' }, onClick: () => ctx.navigate('/unirse') });
  const why = h('p.cla-hero__porque', { role: 'status', hidden: true });
  function paintOnline() {
    const mode = online();
    for (const b of [create, code]) b.setDisabled(mode === 'off');
    quick.setDisabled(mode !== 'all');
    why.hidden = mode === 'all';
    why.textContent = mode === 'off' ? ERRORS.online_off : 'La partida rápida está apagada para ti. Con código y con tus amigos sí puedes.';
    paintFriends();
  }
  const hero = h('section.cla-hero', { aria: { label: 'La Última Carta' } },
    h('div.cla-hero__texto', h('h1.cla-hero__rotulo', rotuloEl('cartas')), h('p', 'Echa una del mismo color o del mismo número. ¡Quien se quede sin cartas, gana!'),
      h('div.cla-hero__b', create, h('span.cla-hero__dos', quick, code)), why,
      h('ul.cla-chips', h('li', icon('amigos', { size: 20 }), '2 a 8 personas'), h('li', icon('reloj', { size: 20 }), 'Unos 5 min'),
        h('li', h('button', { type: 'button', dataset: { act: 'como' }, 'on:click': () => { ctx.sfx.play('click'); seeTutorial(ctx, 'all', { specials: true }); } }, icon('ayuda', { size: 20 }), 'Cómo se juega')))),
    h('div.cla-hero__dibujo', { aria: { hidden: 'true' } }, fanEl(), h('span.cla-hero__guia', guideEl({ size: null, mood: 'cheer', animated: true }))));

  /* ---------- amigos conectados ---------- */
  const friendsBox = h('div', SkeletonRows({ rows: 3 }));
  const allFriends = () => Button({ label: 'Ver amigos', size: 'sm', variant: 'ghost', icon: 'amigos', onClick: () => ctx.navigate('/amigos') });
  function paintFriends() {
    if (!friends) return;
    const list = byState(friends).filter((f) => stateOf(f) !== 'offline'), keep = friendsBox.contains(document.activeElement) ? document.activeElement.closest('li')?.dataset.user : null;
    if (!friends.length) mount(friendsBox, h('p.cla-fino', 'Aún no tienes amigos aquí. Cuando los tengas, los verás y podrás invitarles.'), Button({ label: 'Buscar amigos', size: 'sm', variant: 'info', icon: 'amigos', onClick: () => ctx.navigate('/amigos') }));
    else if (!list.length) mount(friendsBox, h('p.cla-fino', 'Ahora no hay nadie conectado. Crea una sala y pásales el código.'), allFriends());
    else mount(friendsBox, h('ul.cla-amigos__lista', list.slice(0, SHOWN).map((f) => {
      const st = stateOf(f);
      return h('li', { class: `es-${st}`, dataset: { user: f.username } }, friendFace(f), h('span.cla-amigos__quien', h('b', f.username), h('small', STATE[st])),
        st === 'online' && online() !== 'off' ? Button({ label: 'Invitar', size: 'sm', ariaLabel: `Invitar a ${f.username}`, dataset: { act: 'invitar' }, onClick: () => inviteTo(f) }) : null);
    })), list.length > SHOWN ? allFriends() : null);
    if (keep) friendsBox.querySelector(`li[data-user="${CSS.escape(keep)}"] .btn`)?.focus({ preventScroll: true });
  }
  /** Una sala normal, y se le avisa. */
  async function inviteTo(f) {
    if (busy) return;
    busy = true;
    try { await openRoom(ctx, defaultConfig(), { invite: f }); } catch (e) { enterError(ctx, e); } finally { busy = false; }
  }

  /* ---------- mis números ---------- */
  const mine = h('div.cla-tus__n', { aria: { live: 'polite' } });
  function paintMine(data) {
    const { played = 0, won = 0, bestCalcStreak = 0 } = data?.games?.cards ?? {};
    if (!played) { mount(mine, h('p.cla-fino', 'Cuando juegues alguna, aquí verás cómo te va.')); return; }
    mount(mine, [['trofeo', won, won === 1 ? 'ganada' : 'ganadas'], ['cerebro', data.calc?.right ?? 0, 'cálculos bien'], ['fuego', bestCalcStreak, 'seguidos']].map(([i, n, t]) => h('span', icon(i, { size: 30 }), h('b', String(n)), h('small', t))));
  }

  const soon = (name, ...art) => h('li', h('span.cla-pronto__dibujo', { aria: { hidden: 'true' } }, art), h('span', h('b', name), h('small', 'Muy pronto')));
  const el = h('section.view.view--wide.cla-menu', band, deberes.el,
    h('div.cla-menu__arriba', hero, h('aside.cla-lado',
      h('section.cla-panel.cla-amigos', h('h2', 'Amigos conectados'), friendsBox),
      h('section.cla-panel.cla-tus', h('h2', 'Tus partidas'), mine))),
    h('section.cla-pronto', h('h2', 'Más juegos de siempre'), h('ul', soon('Ajedrez', chessEl(), chessEl('rook', '#5B4BB8', '#2B1F6E')), soon('Parchís', dieEl(5), pawnEl('#1FA24D')), soon('Dominó', dominoEl(), dominoEl([[-1, -1], [1, 1]], [[0, 0]])))));

  /* ---------- lo que llega ---------- */
  const loadFriends = () => friendsOf(ctx).then((list) => { friends = list; paintFriends(); }).catch((e) => {
    if (e?.name !== 'AbortError') mount(friendsBox, h('p.cla-fino', 'No se han podido cargar tus amigos.'), Button({ label: 'Reintentar', size: 'sm', icon: 'recargar', variant: 'secondary', onClick: loadFriends }));
  });
  ctx.api.get('/classics/me', { signal: ctx.signal }).then(paintMine).catch((e) => { if (e?.name !== 'AbortError') paintMine(null); });
  loadFriends();
  tables.connect().then(paintBand).catch((e) => { if (isOutdated(e)) mount(el, NewVersion({ text: 'Recarga la página para jugar a los clásicos.' })); });
  for (const off of [rc.on('presence', paintFriends), tables.on('session', paintBand), tables.on('room', paintBand), store.subscribe('me', (me) => { if (me) paintOnline(); })]) ctx.onCleanup(off);
  onControl(ctx, () => { if (!control.modeOn(CLASSICS_MODE)) mount(el, RestingState(ctx, { title: 'Los clásicos están descansando', text: blockedText('classics') })); });
  ctx.onCleanup(() => { friends = null; });
  paintBand(); paintOnline();
  deberes.paint();
  deberes.load().catch(() => {});       // sin conexión se queda con lo que se sabía
  return el;
}
