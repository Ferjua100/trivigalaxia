// Clásicos · AJEDREZ · SU MENÚ · #/ajedrez (docs/AJEDREZ.md §12): crear, buscar rival o entrar con un código; arriba, sus deberes si los hay; al lado, aprender y los amigos conectados.
// Y el torneo (docs/TORNEO-AJEDREZ.md §13): «Crear torneo» junto a «Crear partida» y, si hay uno en marcha, su tarjeta arriba, con el próximo día.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, NewVersion, isOutdated } from '/js/ui/index.js';
import { icon, guideEl } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { rotuloAjedrezEl } from '/js/art/clasicos/ajedrez.js';
import { tables } from '/js/online/tables-client.js';
import { ERRORS } from '/shared/clasicos/online.js';
import { defaultConfig } from '/shared/clasicos/ajedrez/opciones.js';
import { enterError } from '../clasicos/comun.js';
import * as hw from '../inicio/deberes.js';      // con «* as»: una pestaña de la versión publicada tiene este módulo sin `homeworkCss`
import { BackTo, volver } from '../clasicos/volver.js';
import { FriendsPanel, HalfBand } from './amigos.js';
import { SLUG, bodegon, chessCss, chessMe, chessOn, openChess, resting } from './portal.js';

export default async function view(ctx) {
  await Promise.all([chessCss(), hw.homeworkCss?.()]);
  await useCss('/css/views/torneo-ajedrez-crear.css');          // detrás de las del ajedrez: recoloca los botones para que quepa «Crear torneo»
  ctx.keys({ Escape: () => { ctx.sfx.play('back'); volver(ctx, '/clasicos'); } });
  // el profe lo apaga o lo enciende con el menú abierto: se pinta de nuevo
  const on = chessOn(), tours = control.modeOn('tournament');
  onControl(ctx, () => { if ((chessOn() !== on || control.modeOn('tournament') !== tours) && !ctx.leaving) ctx.navigate('/ajedrez', { replace: true, force: true }); });
  if (!on) return resting(ctx);
  let busy = false;
  const { session, store } = ctx, online = () => session.me?.permissions?.online ?? 'all';
  const band = HalfBand(ctx), deberes = hw.HomeworkStrip(ctx);      // el mismo recuadro que en los otros menús

  const create = Button({ label: 'Crear partida', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'crear' }, attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/clasicos/:juego/crear', { params: { juego: SLUG } }) });
  const quick = Button({ label: 'Buscar rival', icon: 'rayo', variant: 'info', dataset: { act: 'rapida' }, onClick: () => ctx.navigate('/clasicos/:juego/rapida', { params: { juego: SLUG } }) });
  const code = Button({ label: 'Tengo un código', icon: 'llave', variant: 'info', dataset: { act: 'codigo' }, onClick: () => ctx.navigate('/unirse') });
  // el torneo: el docente lo monta para su clase (no juega, y no le hace falta permiso para jugar en línea); cualquier otra cuenta, con sus amigos, si los torneos están encendidos
  const teacher = Boolean(session.me?.isTeacher), tourOn = teacher || control.modeOn('tournament');
  const tour = Button({ label: 'Crear torneo', icon: 'corona', variant: 'success', dataset: { act: 'torneo' }, onClick: () => ctx.navigate('/ajedrez/torneo/nuevo') });
  tour.hidden = !tourOn;
  const cards = h('div.ta-tarjetas', { hidden: true });
  const why = h('p.cla-hero__porque', { role: 'status', hidden: true });
  const hero = h('section.cla-hero.es-ajedrez', { aria: { label: 'Ajedrez' } },
    h('div.cla-hero__texto', h('h1.cla-hero__rotulo', rotuloAjedrezEl()), h('p', 'Atrapa al rey y ganas. ¡Piensa antes de mover!'), h('div.cla-hero__b', create, h('span.cla-hero__dos', tour, quick, code)), why,
      h('ul.cla-chips', h('li', icon('amigos', { size: 20 }), '2 personas'), h('li', icon('reloj', { size: 20 }), 'Con reloj o sin él'))),
    h('div.cla-hero__dibujo', { aria: { hidden: 'true' } }, bodegon()));

  /* ---------- aprender: vale también sin permiso para jugar en línea ---------- */
  const howFar = h('p', '12 lecciones de un minuto');
  const learn = h('section.cla-panel.ma-aprender', h('div.ma-aprender__t', h('h2', '¿No sabes? ¡Te enseño!'), howFar), h('span.ma-aprender__g', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: 'cheer', animated: false })),
    Button({ label: 'Aprender', icon: 'jugar', variant: 'success', block: true, dataset: { act: 'aprender' }, onClick: () => ctx.navigate('/ajedrez/aprender') }),
    Button({ label: 'Retos', icon: 'cerebro', variant: 'info', block: true, dataset: { act: 'retos' }, onClick: () => ctx.navigate('/ajedrez/retos/:kind', { params: { kind: 'mate' } }) }));
  const saved = h('p.ma-guardadas', { hidden: true });
  chessMe(ctx).then(({ stats, open }) => {
    if (stats.lessons) howFar.textContent = stats.lessons >= 12 ? '¡Ya tienes las 12 lecciones!' : `Llevas ${stats.lessons} de 12 lecciones`;
    saved.hidden = !open;
    if (open) mount(saved, icon('recargar', { size: 22 }), h('a', { href: '#/clasicos/mias' }, open === 1 ? 'Tienes una partida guardada: puedes seguirla' : `Tienes ${open} partidas guardadas: puedes seguirlas`));
  }).catch(() => {});

  const friends = FriendsPanel(ctx, { canInvite: () => online() !== 'off', invite: async (f) => {
    if (busy) return;
    busy = true;
    try { await openChess(ctx, defaultConfig(), { invite: f }); } catch (e) { enterError(ctx, e); } finally { busy = false; }
  } });
  function paintOnline() {
    const mode = online();
    for (const b of [create, code]) b.setDisabled(mode === 'off');
    tour.setDisabled(mode === 'off' && !teacher);
    quick.setDisabled(mode !== 'all');
    why.hidden = mode === 'all';
    why.textContent = mode === 'off' ? `${ERRORS.online_off} Aprender y los retos sí puedes.` : 'Buscar rival está apagado para ti. Con código y con tus amigos sí puedes.';
    friends.paint();
  }
  const el = h('section.view.view--wide.cla-menu.ma', { class: { 'con-torneo': tourOn } }, BackTo(ctx, '/clasicos', 'Juegos clásicos', { ariaLabel: 'Volver a los juegos clásicos' }), band.el, deberes.el, cards, h('div.cla-menu__arriba', h('div.ma-izq', hero, saved), h('aside.cla-lado', learn, friends.el)));

  tables.connect().then(band.paint).catch((e) => { if (isOutdated(e)) mount(el, NewVersion({ text: 'Recarga la página para jugar al ajedrez.' })); });
  ctx.onCleanup(store.subscribe('me', (me) => { if (me) paintOnline(); }));
  paintOnline();
  deberes.paint(); deberes.load().catch(() => {});       // sin conexión se queda con lo que se sabía
  // el torneo en marcha: es un extra. Sus piezas solo se cargan si hay alguno
  ctx.api.get('/chess-tournaments/mine', { signal: ctx.signal, retries: 0 }).then(async ({ tournaments = [] } = {}) => {
    if (!tournaments.length) return;
    const { pintaTarjetas } = await import('../torneo-ajedrez/tarjeta.js');
    await pintaTarjetas(ctx, cards, tournaments, { tira: true });
  }).catch(() => {});
  return el;
}
