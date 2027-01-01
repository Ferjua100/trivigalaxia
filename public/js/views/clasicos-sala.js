// Clásicos · LA SALA · #/clasicos/mesa/:code · espera, mesa y final, y los avisos entre medias (contrato: docs/CLASICOS.md §6, §7 y §10.3).
//
// El armazón: consigue el sitio (y vuelve a él tras un corte), pregunta antes de salir y decide qué se ve por `room.phase`. Cada pantalla pinta lo
// suyo y se actualiza sola; aquí solo se cambia de pantalla. Las pantallas y el título son los del juego de la mesa (`room.game`): las del ajedrez están
// en views/ajedrez/, y salir de una suya a medias es rendirse (docs/AJEDREZ.md §6.3); las de Dibuja y adivina, en views/dibuja/. `?mirar=1`: entra a mirar, sin sentarse. La mesa es de clasicos-sala/mesa.js.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, NewVersion, confirmDialog, iconNode, openModal, toast } from '/js/ui/index.js';
import { createGuide } from '/js/art/index.js';
import { control, offReason } from '/js/core/control.js';
import { noteVisit } from '/js/core/visits.js';
import { ws } from '/js/core/ws.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { tables } from '/js/online/tables-client.js';
import { UPDATING, cleanCode } from '/js/views/sala/comun.js';
import { CLASSICS_MODE, CLASSIC_GAMES, ERRORS, LEFT } from '/shared/clasicos/online.js';
import { CHESS_TOURNAMENT_CLIENT } from '/shared/clasicos/ajedrez/version.js';
import { NO_WIFI, claCss, enterError } from './clasicos/comun.js';
import { volver } from './clasicos/volver.js';

const KIND = { lobby: 'lobby', playing: 'table', paused: 'table', finished: 'final' };
/** Lo de cada juego: su menú, sus pantallas y lo que se dice mientras. `quiet`: sin música en ninguna. */
const GAMES = {
  cards: {
    home: '/clasicos', dealing: 'Repartiendo…', kept: 'Te guardamos el sitio y las cartas.', off: 'La Última Carta está descansando', css: ['/css/views/clasicos-mesa.css'],
    screens: {
      lobby: () => import('./clasicos-sala/espera.js').then((m) => m.LobbyScreen),
      table: () => import('./clasicos-sala/mesa.js').then((m) => tableScreen(m.mountTable)),
      final: () => import('./clasicos-sala/final.js').then((m) => m.FinalScreen),
    },
  },
  chess: {
    home: '/ajedrez', dealing: 'Colocando las piezas…', kept: 'Te guardamos el sitio.', off: 'El ajedrez está descansando', css: ['/js/art/clasicos/ajedrez.css', '/css/views/ajedrez.css', '/css/views/ajedrez-tablero.css', '/css/views/ajedrez-mesa.css'],
    screens: {
      lobby: () => import('./ajedrez/espera.js').then((m) => m.LobbyScreen),
      table: () => import('./ajedrez/mesa.js').then((m) => tableScreen(m.mountChess, 'div.aj-sala')),
      final: () => import('./ajedrez/final.js').then((m) => m.ChessFinal),
    },
  },
  draw: {
    home: '/clasicos', dealing: 'Afilando los lápices…', kept: 'Te guardamos el sitio y el dibujo.', off: 'Dibuja y adivina está descansando', quiet: true, css: ['/css/views/dibuja-arte.css', '/css/views/dibuja.css', '/css/views/dibuja-fuera.css', '/css/views/dibuja-profe.css'],
    screens: {
      lobby: () => import('./dibuja/espera.js').then((m) => m.LobbyScreen),
      table: () => import('./dibuja/mesa.js').then((m) => tableScreen(m.mountDibuja, 'div.dib-sala')),
      final: () => import('./dibuja/final.js').then((m) => m.DrawFinal),
    },
  },
};
const END_WAIT = 4000;      // al rendirse, lo que se espera el final antes de salir igualmente
/** La mesa, con la misma forma que las otras dos pantallas. */
const tableScreen = (mountTable, box = 'div.cla-mesa') => ({ ctx, exit }) => {
  const el = h(box, { tabindex: '-1' });
  const table = mountTable(el, {
    act: (move) => tables.act(move), emote: tables.emote, sfx: ctx.sfx, settings: ctx.session.me?.settings ?? null, leave: exit,
    here: () => tables.here(), finish: () => tables.finish(), mute: (id, on) => tables.mute(id, on),
    tell: (sheet) => tables.tell(sheet), me: (patch) => tables.me(patch), ws,
  });
  table.update(tables.room);
  return { el, update: (room) => table.update(room), end: (room) => table.end(room), onEmote: (m) => table.emote(m), destroy: () => table.destroy() };
};

export default async function view(ctx) {
  await claCss();
  const code = cleanCode(ctx.params.code), banner = h('div.sala-banner', { role: 'status', hidden: true }), host = h('div.cla-sala__sitio');
  const root = h('section.view--full.cla-sala', banner, host);
  let screen = null, kind = null, turn = 0;            // kind: lobby | table | final | notice | loading
  let leaving = false, acquiring = false, lost = null, retry = false, guide = null, ending = false;
  let skew = 0;                                        // la hora del servidor menos la de aquí
  let game = GAMES[tables.room?.game] ? tables.room.game : 'cards';      // el de la mesa, o el de la última que se vio
  const go = (path, opts) => { leaving = true; return ctx.navigate(path, opts); };
  const env = { ctx, code, go, shown: false, exit: () => volver(ctx, GAMES[game].home) };

  function drop() { turn++; ending = false; screen?.destroy(); screen = null; guide?.destroy(); guide = null; }
  /** `live`: se llega desde la mesa, con la partida recién acabada. */
  async function show(next, live = false) {
    drop(); kind = next; retry = false; root.dataset.ver = next; root.dataset.juego = game;
    const mine = turn;
    mount(host, h('p.cla-cargando', { role: 'status' }, next === 'table' ? GAMES[game].dealing : 'Un momento…'));
    let Screen;
    try { [Screen] = await Promise.all([GAMES[game].screens[next](), ...GAMES[game].css.map((c) => useCss(c))]); } catch (e) { console.error('[Clásicos]', e); if (mine === turn) notice({ mood: 'think', title: 'No se ha podido cargar la partida', text: NO_WIFI, actions: [home('Salir'), again()] }); return; }
    if (mine !== turn || !tables.room || leaving) return;
    if (KIND[tables.room.phase] !== next) { show(KIND[tables.room.phase]); return; }
    screen = Screen(env, { live });
    mount(host, screen.el);
    if (GAMES[game].quiet) ctx.music.stop(); else ctx.music.play(next === 'table' ? 'juego' : 'menu');
    // el foco, en el título: así lo primero que se oye es dónde se está. En la mesa, dentro de ella: el siguiente tabulador ya cae en sus botones
    if (next === 'table') { if (document.activeElement === document.body) screen.el.focus({ preventScroll: true }); } else if (next === 'final') host.querySelector('h1')?.focus({ preventScroll: true });
  }
  function loading() { drop(); kind = 'loading'; retry = false; root.dataset.ver = 'aviso'; mount(host, h('p.cla-cargando', { role: 'status' }, 'Entrando en la sala…')); }
  function notice({ mood = 'sad-soft', title, text, actions = [home()] }) {
    drop(); kind = 'notice'; retry = false; root.dataset.ver = 'aviso';
    guide = createGuide({ size: 150, mood });
    mount(host, h('div.cla-aviso', { role: 'alert' }, guide.el, h('h1', title), text ? h('p', text) : null, h('div.cla-aviso__b', actions)));
    host.querySelector('.btn')?.focus();
    ctx.setTitle(title);
  }
  const home = (label = 'Volver') => Button({ label, variant: 'ghost', size: 'lg', sound: 'back', dataset: { act: 'inicio' }, onClick: () => { leaving = true; volver(ctx, GAMES[game].home); } });
  const other = () => Button({ label: 'Probar otro código', size: 'lg', onClick: () => go('/unirse') });
  const again = (label = 'Volver a entrar') => Button({ label, icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => { acquire(); } });

  /* ---------- lo que dice el servidor ---------- */
  function onRoom(room) {
    if (leaving) return;
    if (!room) { seatLost(); return; }
    if (room.code !== code) { if (!acquiring || KIND[room.phase] === 'table') go('/clasicos/mesa/:code', { params: { code: room.code }, replace: true }); return; }      // un sitio que se quedó en otra sala, sin jugar: se suelta al entrar en esta
    lost = null; if (GAMES[room.game]) { game = room.game; noteVisit(CLASSICS_MODE, game); }      // la dirección de la mesa no dice de cuál es
    skew = room.now - Date.now();
    const next = KIND[room.phase];
    ctx.setTitle(next === 'lobby' ? (room.draw?.batch ? 'Tu mesa' : `Sala ${code}`) : next === 'final' ? 'Fin de la partida' : CLASSIC_GAMES[game].name);
    if (next === 'final' && kind === 'table' && screen) {
      if (ending) return;
      ending = true;                                   // la última carta se ve en la mesa, antes de los resultados
      const mine = turn, done = () => { if (mine === turn && !leaving && tables.room) show(KIND[tables.room.phase], true); };
      Promise.resolve(screen.end(room)).then(done, (e) => { console.error('[Clásicos]', e); done(); });
    } else if (next !== kind) show(next); else screen?.update(room);
  }
  /** Al no haber podido entrar, de qué juego era lo dice el propio aviso: aún no se ha visto la mesa. */
  const offTitle = (id = game) => (control.modeOn(CLASSICS_MODE) ? GAMES[id].off : 'Los clásicos están descansando');
  /** La mesa en la que le ha puesto su profe, para poder ir desde el aviso. */
  async function toMine() {
    const mine = await ctx.api.get('/draw', { signal: ctx.signal }).then(({ groups }) => groups.find((g) => g.mine)?.mine, () => null);
    if (!mine || mine.code === code || kind !== 'notice' || leaving) return;
    const btn = Button({ label: 'Ir a mi mesa', icon: 'jugar', size: 'lg', dataset: { act: 'mi-mesa' }, onClick: () => go('/clasicos/mesa/:code', { params: { code: mine.code }, replace: true }) });
    host.querySelector('.cla-aviso__b')?.append(btn); btn.focus({ preventScroll: true });
  }
  function seatLost() {
    const why = lost; lost = null;
    if (why === 'left') { ctx.timeout(() => { if (!leaving && !ctx.leaving && !tables.room) go(GAMES[game].home, { replace: true }); }, 700); return; }      // he salido desde otra pestaña
    if (why === 'elsewhere') { notice({ mood: 'surprised', title: 'Sigues en otro sitio', text: LEFT.elsewhere, actions: [home('Salir'), again('Jugar aquí')] }); return; }
    if (kind === 'final' && screen) { screen.update(null); return; }            // la sala se ha cerrado: los resultados se quedan
    const title = { kicked: 'Has salido de la sala', mode_off: offTitle(), not_allowed: LEFT.not_allowed, lost: 'La partida se ha cerrado', broken: 'La partida se ha cerrado', timeout: 'La partida se ha cerrado', closed: LEFT.closed, idle: LEFT.closed, no_watch: 'Ya no se puede mirar', class: 'Has salido de la mesa', teacher: 'Tu profe ha cerrado la mesa', moved: 'Has cambiado de mesa' }[why];
    if (title) notice({ mood: why === 'mode_off' ? 'sleep' : 'sad-soft', title, text: LEFT[why] === title ? (why === 'not_allowed' ? ERRORS.online_off : '¡Podéis abrir otra!') : why === 'teacher' ? 'Lo que habías hecho cuenta.' : LEFT[why] }); else acquire();
    if (why === 'moved') toMine();
  }

  /* ---------- conseguir el sitio ---------- */
  async function acquire() {
    if (acquiring || leaving) return;
    acquiring = true; loading();
    try {
      const s = await tables.connect();
      if (leaving) return;
      // una mesa de torneo de ajedrez no se juega aquí: se va a la pantalla del torneo, que es quien pide el sitio y sabe qué viene después (docs/TORNEO-AJEDREZ.md §7.1)
      if ((s.table?.code === code && s.table.batch) || (tables.room?.code === code && tables.room.batch)) {
        const { room } = await ctx.api.get('/online', { query: { ajedrez: CHESS_TOURNAMENT_CLIENT }, signal: ctx.signal, retries: 1 }).catch(() => ({ room: null }));
        if (leaving) return;
        if (room?.game === 'chessTournament') { await go('/ajedrez/torneo/:code', { params: { code: room.code }, replace: true }); return; }
      }
      if (tables.room?.code === code) onRoom(tables.room);
      else if (s.table?.code === code) await tables.resume(code); else if (ctx.query.mirar) await tables.watch(code); else await tables.join(code);
      if (!leaving && tables.room?.code === code && kind === 'loading') onRoom(tables.room);
    } catch (e) { if (!leaving) joinFailed(e); } finally { acquiring = false; }
  }
  function joinFailed(e) {
    if (offReason(e)) { notice({ mood: 'sleep', title: offTitle(Object.keys(GAMES).find((id) => CLASSIC_GAMES[id].mode === e.details.mode)), text: e.message }); return; }
    const say = {
      room_not_found: ['Esta sala ya no existe', 'Puede que haya terminado o que el código no esté bien escrito.', [home(), other()]],
      room_full: ['La sala está llena', 'Ya no cabe nadie más.', [home(), again('Probar otra vez')]],
      game_in_progress: ['Ya han empezado', 'En esta sala no se puede mirar. Cuando terminen podrás entrar.', [home(), again('Probar otra vez')]],
      banned: ['No puedes entrar en esta sala', 'Quien manda te ha sacado de ella. ¡Hay más partidas!'],
      online_off: ['Ahora no puedes jugar en línea', ERRORS.online_off], online_private_only: ['Ahora no puedes jugar en línea', ERRORS.online_private_only],
      tables_full: ['No cabe ni una mesa más', ERRORS.tables_full, [home(), again('Probar otra vez')]],
      no_class: ['Te falta tu clase', ERRORS.no_class, [home(), Button({ label: 'Tengo un código de clase', icon: 'llave', size: 'lg', dataset: { act: 'clase' }, onClick: () => go('/mis-clases/unirse') })]],
      other_class: ['Esa mesa es de otra clase', 'Pide el código a alguien de la tuya.', [home(), other()]], other_table: ['Esta no es tu mesa', ERRORS.other_table],
      class_wait: ['Todavía no', ERRORS.class_wait], class_off: [GAMES.draw.off, ERRORS.class_off],
      rate_limited: ['¡Vas muy deprisa!', 'Espera unos segundos y prueba otra vez.', [home(), again()]],
      already_in_room: ['Ya estás en otra partida', 'Termínala o sal de ella antes de entrar en esta.', [home(), e.details?.code ? Button({ label: 'Volver a mi partida', icon: 'jugar', size: 'lg', dataset: { act: 'mi-partida' }, onClick: () => go(...roomTarget(e.details)) }) : null]],
    }[e.code];
    if (e.code === 'client_outdated') { drop(); kind = 'notice'; root.dataset.ver = 'aviso'; mount(host, NewVersion({ text: 'Recarga la página para seguir jugando. Tu sitio está guardado.' })); } else if (say) notice({ mood: 'think', title: say[0], text: say[1], actions: say[2] });
    else if (e.code === 'server_restarting') { notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y entrarás sin hacer nada.', actions: [home('Salir')] }); retry = true; } else {
      notice({ mood: 'think', title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido entrar', text: e.isNetwork ? 'Comprueba el wifi. Si estabas jugando, tu sitio te espera.' : e.message, actions: [home('Salir'), again()] });
      retry = !!e.isNetwork;
    }
    if (e.code === 'other_table') toMine();
  }

  /* ---------- cortes y actualizaciones ---------- */
  let cut = false, bannerHide = 0;
  const say = (cls, ...text) => { clearTimeout(bannerHide); banner.hidden = false; banner.className = `sala-banner ${cls}`; mount(banner, cls === 'is-ok' ? iconNode('check') : h('span.sala-banner__spin', { aria: { hidden: 'true' } }), h('span', text)); };
  const quiet = () => { clearTimeout(bannerHide); cut = false; banner.hidden = true; };
  const ok = (text) => { quiet(); say('is-ok', h('b', text)); bannerHide = setTimeout(quiet, 1800); };
  function onUpdating(info) {
    if (leaving) return;
    if (info) say('is-warn is-long', h('b', `${UPDATING.title}. `), UPDATING.text); else if (kind !== 'notice') ok('¡Ya estamos otra vez!'); else quiet();
  }
  function onStatus(status, prev, info) {
    if (status === 'open' && retry && kind === 'notice') { quiet(); acquire(); return; }
    if (tables.updating && status !== 'closed') return;
    if (status === 'reconnecting') { cut = true; say('is-warn', h('b', 'Volviendo a conectar… '), kind === 'table' ? GAMES[game].kept : 'Un momento.'); } else if (status === 'open') { if (cut) ok('¡Conectado otra vez!'); } else if (status === 'closed') {
      quiet();
      if (leaving || kind === 'final' || info?.code === 1000 || info?.code === 4002) return;       // salir de la cuenta ya lleva a otra pantalla
      notice({ mood: 'think', title: 'Se ha cortado la conexión', text: 'Prueba otra vez: si no ha pasado mucho rato, sigues donde estabas.',
        actions: [home('Salir'), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { await rc.reconnect().catch(() => {}); await acquire(); } })] });
    }
  }
  const offs = [
    tables.onRoom(onRoom), tables.on('updating', onUpdating), tables.on('status', onStatus),
    tables.on('left', (m) => { if (m.code === code) lost = m.reason; }),
    tables.on('emote', (m) => screen?.onEmote?.(m)),
    tables.on('error', (e) => enterError(ctx, e, go)),
  ];
  ctx.onCleanup(() => { offs.forEach((off) => off()); clearTimeout(bannerHide); drop(); });

  /* ---------- salir ---------- */
  /** En el ajedrez salir es rendirse. Tres caminos: seguir, dejarla para otro día (si se puede proponer) o salir. Si la otra persona no está, además, terminar aquí. */
  async function leaveChess(room) {
    const { IF_ENDS, follow, ifLeaves } = await import('./ajedrez/voz.js');
    const { you, people, state } = room, rival = people.find((p) => p.seat !== null && p.seat !== you.seat)?.name ?? 'tu rival', later = Boolean(state?.can?.later), juego = follow(String(state?.moves ?? ''));
    const what = ifLeaves(room, juego, you.seat), late = state?.late === 1 - you.seat, gone = Boolean(room.alone), end = late || (gone && Date.now() + skew >= room.alone.canFinishAt);      // `end`: puede terminarla quien se queda
    const text = end ? IF_ENDS[ifLeaves(room, juego, 1 - you.seat)]
      : { win: `Si sales ahora, gana ${rival}.`, draw: 'Si sales ahora, quedáis en tablas.', saved: 'Acabáis de volver: no gana nadie, y se queda guardada para otro día.', none: 'Acaba de empezar: no gana nadie.' }[what];
    const more = end ? '' : gone && what === 'win' ? ` Si esperas un poco y ${rival} no vuelve, podrás terminar tú.` : later && ['win', 'draw'].includes(what) ? ' También puedes dejarla para otro día.' : '';
    const m = openModal({ title: '¿Salir de la partida?', size: 'sm', class: 'es-salir', content: h('p', end ? `${rival} no ${late ? 'contesta' : 'está'}. ` : null, text, more), actions: [
      Button({ label: 'Seguir jugando', icon: 'jugar', size: 'lg', block: true, attrs: { 'data-autofocus': '' }, dataset: { act: 'seguir' }, onClick: () => m.close('stay') }),
      end ? Button({ label: 'Terminar aquí', icon: 'check', variant: 'info', block: true, dataset: { act: 'terminar' }, onClick: () => m.close('end') }) : null,
      later && !gone ? Button({ label: 'Dejarla para otro día', icon: 'recargar', variant: 'info', block: true, dataset: { act: 'otro-dia' }, onClick: () => m.close('later') }) : null,
      Button({ label: 'Salir', variant: 'ghost', block: true, dataset: { act: 'salir' }, onClick: () => m.close('leave') })].filter(Boolean) });
    const drop = () => m.close();
    ctx.signal.addEventListener('abort', drop, { once: true });
    const answer = await m.closed;
    ctx.signal.removeEventListener('abort', drop);
    if (answer === 'later' && tables.room?.phase === 'playing') tables.act({ type: 'ask', kind: 'later' }).catch((e) => enterError(ctx, e, go));      // «Se lo hemos dicho a Leo» lo dice la mesa
    if (answer === 'end' && tables.room?.phase === 'playing') (late ? tables.act({ type: 'close' }) : tables.finish()).catch((e) => enterError(ctx, e, go));      // y se queda a ver el final
    return answer === 'leave';
  }
  /** Se rinde, espera el final, y con él lo que se ha ganado; luego se sale. Si dicen que no, o si tarda, se sale igual. */
  async function resign() {
    const ended = new Promise((ok) => { const off = tables.onRoom((r) => { if (r?.phase !== 'finished' && r) return; off(); ok(r); }); setTimeout(() => { off(); ok(null); }, END_WAIT); });
    const last = await Promise.race([ended, tables.act({ type: 'resign' }).then((r) => (r?.phase === 'finished' ? r : r?.ok === false ? null : ended), () => null)]), coins = last?.final?.you?.rewards?.coins ?? 0;
    if (coins > 0) toast(`Por lo que has jugado: ${coins} ${coins === 1 ? 'moneda' : 'monedas'}`, { type: 'success', id: 'ajedrez-premio' });
    if (last) ctx.session.refresh().catch(() => {});
  }
  ctx.setLeaveGuard(async () => {
    const room = tables.room;
    if (leaving || !room || room.code !== code) return true;
    const { you, people, phase } = room, playing = phase === 'playing' || phase === 'paused', seated = you.seat !== null;
    if (phase !== 'finished' && seated && (playing || people.length > 1)) {
      if (playing && room.game === 'chess') {
        if (!await leaveChess(room)) return false;
        leaving = true;
        if (rc.connected && ['playing', 'paused'].includes(tables.room?.phase)) await resign();      // sin red no hay nada que esperar: la salida se apunta y se manda al volver
        await Promise.race([tables.leave().catch(() => {}), new Promise((ok) => { setTimeout(ok, END_WAIT / 2); })]);
        return true;
      }
      const batch = Boolean(room.draw?.batch), team = room.game === 'draw' && room.config.mode === 'teams';      // repartida: la ha hecho el profe, y manda él
      const q = playing ? { title: '¿Salir de la partida?', message: `${people.length > 2 ? `${team ? 'Tu equipo seguirá' : 'Seguirán'} sin ti y no podrás volver a esta partida.` : 'Sois dos: si sales, la partida se acaba.'}${batch ? ' Tu profe puede volver a meterte.' : ''}` }
        : { title: batch ? '¿Salir de tu mesa?' : '¿Salir de la sala?', message: batch ? 'Podrás volver: tu sitio te espera.' : you.host ? 'Otra persona pasará a mandar en la sala.' : 'Podrás volver con el código.' };
      if (!await confirmDialog({ ...q, confirmLabel: 'Salir', cancelLabel: playing ? 'Seguir jugando' : 'Quedarme', danger: true })) return false;
    }
    leaving = true;
    await tables.leave().catch(() => {});
    return true;
  });
  // en la mesa, Escape es de sus paneles: para salir está su botón. Dibujando, tampoco en el final (con esa tecla se cierran los dibujos de la galería, y una de más se llevaría «¡Otra!») ni en la mesa que ha repartido el profe
  const stays = () => game === 'draw' && (kind === 'final' || Boolean(tables.room?.draw?.batch));
  ctx.keys({ Escape: () => { if (['lobby', 'final'].includes(kind) && !stays()) { env.exit(); return undefined; } return false; } });

  if (tables.room?.code === code && rc.connected && !tables.updating) onRoom(tables.room); else acquire();
  return { el: root, onShow() { env.shown = true; screen?.onShow?.(); } };
}
