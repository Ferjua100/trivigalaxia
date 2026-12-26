// Clásicos · LA SALA · #/clasicos/mesa/:code · espera, mesa y final, y los avisos entre medias (contrato: docs/CLASICOS.md §6, §7 y §10.3).
//
// El armazón: consigue el sitio (y vuelve a él tras un corte), pregunta antes de salir y decide qué se ve por `room.phase`. Cada pantalla pinta lo
// suyo y se actualiza sola; aquí solo se cambia de pantalla. `?mirar=1`: entra a mirar, sin sentarse. La mesa es de clasicos-sala/mesa.js.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, NewVersion, confirmDialog, iconNode } from '/js/ui/index.js';
import { createGuide } from '/js/art/index.js';
import { offReason } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { tables } from '/js/online/tables-client.js';
import { UPDATING, cleanCode } from '/js/views/sala/comun.js';
import { ERRORS, LEFT } from '/shared/clasicos/online.js';
import { NO_WIFI, claCss, enterError } from './clasicos/comun.js';

const HOME = '/clasicos';
const KIND = { lobby: 'lobby', playing: 'table', paused: 'table', finished: 'final' };
const SCREENS = {
  lobby: () => import('./clasicos-sala/espera.js').then((m) => m.LobbyScreen),
  table: () => import('./clasicos-sala/mesa.js').then((m) => tableScreen(m.mountTable)),
  final: () => import('./clasicos-sala/final.js').then((m) => m.FinalScreen),
};
/** La mesa, con la misma forma que las otras dos pantallas. */
const tableScreen = (mountTable) => ({ ctx, exit }) => {
  const el = h('div.cla-mesa', { tabindex: '-1' });
  const table = mountTable(el, {
    act: (move) => tables.act(move), emote: (kind, id) => tables.emote(kind, id), sfx: ctx.sfx, settings: ctx.session.me?.settings ?? null, leave: exit,
    here: () => tables.here(), finish: () => tables.finish(), mute: (id, on) => tables.mute(id, on),
  });
  table.update(tables.room);
  return { el, update: (room) => table.update(room), end: (room) => table.end(room), onEmote: (m) => table.emote(m), destroy: () => table.destroy() };
};

export default async function view(ctx) {
  await Promise.all([claCss(), useCss('/css/views/clasicos-mesa.css')]);
  const code = cleanCode(ctx.params.code), banner = h('div.sala-banner', { role: 'status', hidden: true }), host = h('div.cla-sala__sitio');
  const root = h('section.view--full.cla-sala', banner, host);
  let screen = null, kind = null, turn = 0;            // kind: lobby | table | final | notice | loading
  let leaving = false, acquiring = false, lost = null, retry = false, guide = null, ending = false;
  const go = (path, opts) => { leaving = true; return ctx.navigate(path, opts); };
  const env = { ctx, code, go, shown: false, exit: () => ctx.navigate(HOME) };

  function drop() { turn++; ending = false; screen?.destroy(); screen = null; guide?.destroy(); guide = null; }
  /** `live`: se llega desde la mesa, con la partida recién acabada. */
  async function show(next, live = false) {
    drop(); kind = next; retry = false; root.dataset.ver = next;
    const mine = turn;
    mount(host, h('p.cla-cargando', { role: 'status' }, next === 'table' ? 'Repartiendo…' : 'Un momento…'));
    let Screen;
    try { Screen = await SCREENS[next](); } catch (e) { console.error('[Clásicos]', e); if (mine === turn) notice({ mood: 'think', title: 'No se ha podido cargar la partida', text: NO_WIFI, actions: [home('Salir'), again()] }); return; }
    if (mine !== turn || !tables.room || leaving) return;
    if (KIND[tables.room.phase] !== next) { show(KIND[tables.room.phase]); return; }
    screen = Screen(env, { live });
    mount(host, screen.el);
    ctx.music.play(next === 'table' ? 'juego' : 'menu');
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
  const home = (label = 'Volver') => Button({ label, variant: 'ghost', size: 'lg', sound: 'back', dataset: { act: 'inicio' }, onClick: () => go(HOME) });
  const other = () => Button({ label: 'Probar otro código', size: 'lg', onClick: () => go('/unirse') });
  const again = (label = 'Volver a entrar') => Button({ label, icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => { acquire(); } });

  /* ---------- lo que dice el servidor ---------- */
  function onRoom(room) {
    if (leaving) return;
    if (!room) { seatLost(); return; }
    if (room.code !== code) { go('/clasicos/mesa/:code', { params: { code: room.code }, replace: true }); return; }
    lost = null;
    const next = KIND[room.phase];
    ctx.setTitle(next === 'lobby' ? `Sala ${code}` : next === 'final' ? 'Fin de la partida' : 'La Última Carta');
    if (next === 'final' && kind === 'table' && screen) {
      if (ending) return;
      ending = true;                                   // la última carta se ve en la mesa, antes de los resultados
      const mine = turn, done = () => { if (mine === turn && !leaving && tables.room) show(KIND[tables.room.phase], true); };
      Promise.resolve(screen.end(room)).then(done, (e) => { console.error('[Clásicos]', e); done(); });
    } else if (next !== kind) show(next); else screen?.update(room);
  }
  function seatLost() {
    const why = lost; lost = null;
    if (why === 'left') { ctx.timeout(() => { if (!leaving && !ctx.leaving && !tables.room) go(HOME, { replace: true }); }, 700); return; }      // he salido desde otra pestaña
    if (why === 'elsewhere') { notice({ mood: 'surprised', title: 'Sigues en otro sitio', text: LEFT.elsewhere, actions: [home('Salir'), again('Jugar aquí')] }); return; }
    if (kind === 'final' && screen) { screen.update(null); return; }            // la sala se ha cerrado: los resultados se quedan
    const title = { kicked: 'Has salido de la sala', mode_off: 'Los clásicos están descansando', not_allowed: LEFT.not_allowed, lost: 'La partida se ha cerrado', broken: 'La partida se ha cerrado', timeout: 'La partida se ha cerrado', closed: LEFT.closed, idle: LEFT.closed, no_watch: 'Ya no se puede mirar' }[why];
    if (title) notice({ mood: why === 'mode_off' ? 'sleep' : 'sad-soft', title, text: LEFT[why] === title ? (why === 'not_allowed' ? ERRORS.online_off : '¡Podéis abrir otra!') : LEFT[why] }); else acquire();
  }

  /* ---------- conseguir el sitio ---------- */
  async function acquire() {
    if (acquiring || leaving) return;
    acquiring = true; loading();
    try {
      const s = await tables.connect();
      if (leaving) return;
      if (tables.room?.code === code) onRoom(tables.room);
      else if (s.table?.code === code) await tables.resume(code); else if (ctx.query.mirar) await tables.watch(code); else await tables.join(code);
      if (!leaving && tables.room?.code === code && kind === 'loading') onRoom(tables.room);
    } catch (e) { if (!leaving) joinFailed(e); } finally { acquiring = false; }
  }
  function joinFailed(e) {
    if (offReason(e)) { notice({ mood: 'sleep', title: 'Los clásicos están descansando', text: e.message }); return; }
    const say = {
      room_not_found: ['Esta sala ya no existe', 'Puede que haya terminado o que el código no esté bien escrito.', [home(), other()]],
      room_full: ['La sala está llena', 'Ya no cabe nadie más.', [home(), again('Probar otra vez')]],
      game_in_progress: ['Ya han empezado', 'En esta sala no se puede mirar. Cuando terminen podrás entrar.', [home(), again('Probar otra vez')]],
      banned: ['No puedes entrar en esta sala', 'Quien manda te ha sacado de ella. ¡Hay más partidas!'],
      online_off: ['Ahora no puedes jugar en línea', ERRORS.online_off], online_private_only: ['Ahora no puedes jugar en línea', ERRORS.online_private_only],
      tables_full: ['No cabe ni una mesa más', ERRORS.tables_full, [home(), again('Probar otra vez')]],
      rate_limited: ['¡Vas muy deprisa!', 'Espera unos segundos y prueba otra vez.', [home(), again()]],
      already_in_room: ['Ya estás en otra partida', 'Termínala o sal de ella antes de entrar en esta.', [home(), e.details?.code ? Button({ label: 'Volver a mi partida', icon: 'jugar', size: 'lg', dataset: { act: 'mi-partida' }, onClick: () => go(...roomTarget(e.details)) }) : null]],
    }[e.code];
    if (e.code === 'client_outdated') { drop(); kind = 'notice'; root.dataset.ver = 'aviso'; mount(host, NewVersion({ text: 'Recarga la página para seguir jugando. Tu sitio está guardado.' })); } else if (say) notice({ mood: 'think', title: say[0], text: say[1], actions: say[2] });
    else if (e.code === 'server_restarting') { notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y entrarás sin hacer nada.', actions: [home('Salir')] }); retry = true; } else {
      notice({ mood: 'think', title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido entrar', text: e.isNetwork ? 'Comprueba el wifi. Si estabas jugando, tu sitio te espera.' : e.message, actions: [home('Salir'), again()] });
      retry = !!e.isNetwork;
    }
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
    if (status === 'reconnecting') { cut = true; say('is-warn', h('b', 'Volviendo a conectar… '), kind === 'table' ? 'Te guardamos el sitio y las cartas.' : 'Un momento.'); } else if (status === 'open') { if (cut) ok('¡Conectado otra vez!'); } else if (status === 'closed') {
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
  ctx.setLeaveGuard(async () => {
    const room = tables.room;
    if (leaving || !room || room.code !== code) return true;
    const { you, people, phase } = room, playing = phase === 'playing' || phase === 'paused', seated = you.seat !== null;
    if (phase !== 'finished' && seated && (playing || people.length > 1)) {
      const q = playing ? { title: '¿Salir de la partida?', message: people.length > 2 ? 'Seguirán sin ti y no podrás volver a esta partida.' : 'Sois dos: si sales, la partida se acaba.' }
        : { title: '¿Salir de la sala?', message: you.host ? 'Otra persona pasará a mandar en la sala.' : 'Podrás volver con el código.' };
      if (!await confirmDialog({ ...q, confirmLabel: 'Salir', cancelLabel: playing ? 'Seguir jugando' : 'Quedarme', danger: true })) return false;
    }
    leaving = true;
    await tables.leave().catch(() => {});
    return true;
  });
  // en la mesa, Escape es de sus paneles: para salir está su botón
  ctx.keys({ Escape: () => { if (['lobby', 'final'].includes(kind)) { env.exit(); return undefined; } return false; } });

  if (tables.room?.code === code && rc.connected && !tables.updating) onRoom(tables.room); else acquire();
  return { el: root, onShow() { env.shown = true; screen?.onShow?.(); } };
}
