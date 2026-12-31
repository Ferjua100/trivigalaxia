// TriviGalaxia — SALA DE «EL GRAN VIAJE» · #/online/viaje/:code   (pantalla completa, docs/TABLERO-ONLINE.md §10)
//
// Consigue el sitio (entra, o vuelve al que ya tenía) y pinta lo que toque según `room.phase`: espera, mapa, partida o final. Lo demás es de
// las piezas de viaje-sala/. Aquí están los avisos (sala llena, cerrada, otra ventana…), la vuelta tras un corte y salir con confirmación.
// Todas las pantallas tienen la misma forma: Pantalla(env) → { el, update(instantánea), onEmote?(m), destroy() }.
//   env: { ctx, code, br, go(ruta, opciones), exit() }
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, NewVersion, confirmDialog, toast } from '/js/ui/index.js';
import { icon, createMascot } from '/js/art/index.js';
import { offReason } from '/js/core/control.js';
import { ws } from '/js/core/ws.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { boardRooms as br } from '/js/online/board-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { ROOM } from '/shared/constants.js';
import { BOARD_MODE, C2S } from '/shared/tablero/online.js';
import { UPDATING, cleanCode } from '/js/views/sala/comun.js';
import { ADULT } from './viaje-sala/comun.js';
import { LobbyScreen } from './viaje-sala/espera.js';

const HOME = '/online', REST = `${BOARD_MODE.name} está descansando`;
/** Cada fase se trae la primera vez que hace falta: en la espera aún no pesa el tablero. */
const SCREENS = {
  lobby: async () => LobbyScreen,
  map: () => import('./viaje-sala/mapa.js').then((m) => m.MapScreen),
  game: () => import('./viaje-sala/juego.js').then((m) => m.GameScreen),
  final: () => import('./viaje-sala/final.js').then((m) => m.FinalScreen),
};
const KIND = { lobby: 'lobby', map: 'map', playing: 'game', paused: 'game', finished: 'final' };

export default async function view(ctx) {
  await Promise.all(['/css/tablero-eleccion.css', '/css/views/viaje.css', '/css/views/viaje-sala.css', '/css/views/viaje-metas.css', '/css/views/viaje-pregunta.css', '/css/views/sala.css', '/css/emotes-sala.css', '/css/views/viaje-tallas.css'].map((c) => useCss(c)));
  const code = cleanCode(ctx.params.code);
  const banner = h('div.sala-banner', { role: 'status', hidden: true }), host = h('div.via-sala__sitio');
  const root = h('section.view--full.via-sala', banner, host);
  let screen = null, kind = null, turn = 0;          // kind: lobby | map | game | final | notice | loading
  let leaving = false, acquiring = false, lost = null, retry = false, lumi = null, ending = null;
  const go = (path, opts) => { leaving = true; return ctx.navigate(path, opts); };
  const env = { ctx, code, br, go, exit: () => ctx.navigate(HOME) };

  function drop() { turn++; ending = null; screen?.destroy?.(); screen = null; lumi?.destroy(); lumi = null; }
  async function show(next) {
    const from = kind;
    drop(); kind = next; retry = false;
    const mine = turn;
    if (next !== 'lobby') mount(host, h('p.via-cargando', { role: 'status' }, next === 'final' ? '' : 'Un momento…'));
    let Screen;
    try { Screen = await SCREENS[next](); } catch { if (mine === turn) notice({ mood: 'think', iconName: 'sin-conexion', title: 'No se ha podido cargar la partida', text: 'Comprueba el wifi y prueba otra vez.', actions: [home('Salir'), again()] }); return; }
    if (mine !== turn || !br.snapshot || leaving) return;
    if (KIND[br.room.phase] !== next) { show(KIND[br.room.phase]); return; }
    screen = Screen(env, { fresh: next === 'game' && from === 'map' });
    mount(host, screen.el);
    ctx.music.play(next === 'game' ? 'juego' : 'menu');
    if (next === 'final' && from === 'game' && br.you?.rewards) { ctx.sfx.play(br.game.final.winners.length ? 'win' : 'draw'); ctx.fx?.confetti?.(); }
  }
  function loading(text = 'Entrando en la sala…') { drop(); kind = 'loading'; retry = false; mount(host, h('p.via-cargando', { role: 'status' }, text)); }
  function notice({ mood = 'sad-soft', title, text, actions = [home()], iconName = null }) {
    drop(); kind = 'notice'; retry = false;
    lumi = createMascot({ size: 160, mood });
    mount(host, h('div.via-nota-grande', { role: 'alert' }, lumi.el, h('h1', iconName ? icon(iconName, { size: 34 }) : null, title), text ? h('p', text) : null, h('div.via-nota-grande__botones', actions)));
    host.querySelector('.btn')?.focus?.();
    ctx.setTitle(title.replace(/[¡!¿?]/g, ''));
  }
  const home = (label = 'Volver') => Button({ label, variant: 'ghost', size: 'lg', sound: 'back', dataset: { act: 'inicio' }, onClick: () => go(HOME) });
  const other = () => Button({ label: 'Probar otro código', size: 'lg', onClick: () => go('/unirse') });
  const again = () => Button({ label: 'Volver a entrar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => acquire() });

  /* ---------- lo que dice el servidor ---------- */
  function onRoom(snap, prev) {
    if (leaving) return;
    if (!snap) { seatLost(prev); return; }
    if (snap.room.code !== code) { go('/online/viaje/:code', { params: { code: snap.room.code }, replace: true }); return; }
    lost = null;
    const next = KIND[snap.room.phase];
    if (next === 'final' && kind === 'game' && screen?.finish) {
      // lo último se ve en el tablero antes de los resultados
      if (!ending) { const mine = turn; ending = screen.finish(snap).catch((e) => console.error('[El Gran Viaje]', e)).then(() => { if (mine === turn && !leaving && br.room && KIND[br.room.phase] === 'final') show('final'); }); }
    } else if (next !== kind) show(next); else screen?.update(snap);
    ctx.setTitle(next === 'lobby' ? `Sala ${code}` : next === 'final' ? 'Fin del viaje' : BOARD_MODE.name);
  }
  function seatLost(prev) {
    const why = lost; lost = null;
    if (why === 'replaced') { notice({ mood: 'surprised', title: 'Estás jugando en otra ventana', text: 'Tu sitio en esta sala está abierto en otra pestaña o en otro aparato.', actions: [home('Salir'), Button({ label: 'Jugar aquí', icon: 'jugar', size: 'lg', dataset: { act: 'jugar-aqui' }, onClick: () => acquire() })] }); return; }
    if (why === 'kicked') { notice({ title: 'Has salido de la sala', text: 'Quien manda te ha sacado de esta sala. ¡No pasa nada! Hay más partidas.' }); return; }
    if (why === 'not_allowed') { notice({ iconName: 'adultos', title: 'El juego online está apagado', text: 'Un adulto lo ha cambiado en la Zona de adultos.' }); return; }
    if (kind === 'final' && screen) { screen.update(null); return; }          // la sala se ha cerrado: se siguen viendo los resultados
    if (why === 'mode_off') { notice({ mood: 'sleep', title: REST, text: 'Tu profe lo ha apagado por ahora y esta sala se ha cerrado.' }); return; }
    if (why === 'restart_lost') { notice({ title: 'La partida se ha cerrado', text: 'El juego se ha actualizado y no hemos podido recuperarla. ¡Empezad otra!' }); return; }
    if (why === 'closed') { notice({ title: 'La sala se ha cerrado', text: 'Llevaba mucho rato sin que nadie jugara.' }); return; }
    if (why === 'timeout') { notice({ title: 'La partida ha seguido sin ti', text: 'Has estado demasiado rato sin conexión. ¡No pasa nada!', actions: [home('Salir'), again()] }); return; }
    if (why === 'left') { ctx.timeout(() => { if (!leaving && !ctx.leaving && !br.snapshot) go(HOME, { replace: true }); }, 700); return; }     // salí desde otra pestaña
    void prev; acquire();
  }

  /* ---------- conseguir el sitio ---------- */
  async function acquire() {
    if (acquiring || leaving) return;
    acquiring = true;
    loading();
    try {
      const s = await br.connect();
      if (leaving) return;
      if (br.snapshot?.room.code === code && s.room?.here !== false) onRoom(br.snapshot, null);
      else if (s.room?.code === code) await br.resume();
      else await br.join(code);
    } catch (e) { if (!leaving) joinFailed(e); } finally { acquiring = false; }
  }
  function joinFailed(e) {
    if (offReason(e)) { notice({ mood: 'sleep', title: REST, text: e.message }); return; }
    switch (e.code) {
      case 'client_outdated': drop(); kind = 'notice'; mount(host, NewVersion({ text: 'Recarga la página para seguir jugando. Tu sitio está guardado.' })); break;
      case 'room_not_found': notice({ mood: 'think', title: 'Esta sala ya no existe', text: 'Puede que haya terminado o que el código no esté bien escrito.', actions: [home(), other()] }); break;
      case 'room_full': notice({ title: 'La sala está llena', text: 'Ya no cabe nadie más. ¡Pide que te avisen para la siguiente!', actions: [home(), again()] }); break;
      case 'game_in_progress': notice({ mood: 'think', title: 'Ya han empezado', text: 'Cuando terminen podrás entrar.', actions: [home(), again()] }); break;
      case 'banned': notice({ title: 'No puedes entrar en esta sala', text: 'Quien manda te ha sacado de ella. ¡Hay más partidas!' }); break;
      case 'already_in_room': notice({ mood: 'think', title: 'Ya estás en otra partida', text: 'Termínala o sal de ella antes de entrar en esta.', actions: [home(), e.details?.code ? Button({ label: 'Volver a mi partida', icon: 'jugar', size: 'lg', onClick: () => go(...roomTarget(e.details)) }) : null] }); break;
      case 'online_off': case 'online_private_only': notice({ iconName: 'adultos', title: 'Ahora no puedes jugar online', text: ADULT }); break;
      case 'server_restarting': notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y entrarás sin hacer nada.', actions: [home('Salir')] }); retry = true; break;
      default:
        notice({ mood: 'think', iconName: e.isNetwork ? 'sin-conexion' : null, title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido entrar', text: e.isNetwork ? 'Comprueba el wifi. Si estabas jugando, tu sitio te espera un momento.' : e.message, actions: [home('Salir'), again()] });
        retry = !!e.isNetwork;
    }
  }

  /* ---------- cortes y actualizaciones ---------- */
  let dropAt = 0, bannerTimer = 0, bannerHide = 0;
  const say = (cls, ...text) => { banner.hidden = false; banner.className = `sala-banner ${cls}`; mount(banner, cls === 'is-ok' ? icon('check', { size: 22 }) : h('span.sala-banner__spin', { aria: { hidden: 'true' } }), h('span', text)); };
  const quiet = () => { clearInterval(bannerTimer); clearTimeout(bannerHide); dropAt = 0; banner.hidden = true; };
  const ok = (text) => { quiet(); say('is-ok', h('b', text)); bannerHide = setTimeout(() => { banner.hidden = true; }, 1800); };
  function onUpdating(info) {
    if (leaving) return;
    quiet();
    if (kind === 'game') { screen?.hold?.(); return; }          // en la partida lo dice ella misma, encima del tablero
    if (info) say('is-warn is-long', h('b', `${UPDATING.title}. `), UPDATING.text); else if (kind !== 'notice') ok('¡Ya estamos otra vez!');
  }
  function onStatus(status, prev, info) {
    if (status === 'open' && retry && kind === 'notice') { quiet(); acquire(); return; }
    if (br.updating && status !== 'closed') return;
    if (status === 'reconnecting' || (status === 'connecting' && prev === 'reconnecting')) {
      dropAt ||= Date.now();
      const paint = () => { const left = Math.ceil((dropAt + ROOM.reconnectGraceMs - Date.now()) / 1000); say('is-warn', h('b', 'Reconectando… '), left > 0 && kind !== 'notice' && kind !== 'final' ? `Tu sitio te espera ${left} s.` : 'Un momento.'); };
      clearInterval(bannerTimer); paint(); bannerTimer = setInterval(paint, 1000);
    } else if (status === 'open') { if (dropAt) ok('¡Conectado otra vez!'); } else if (status === 'closed') {
      quiet();
      if (leaving || kind === 'final' || info?.code === 4002 || info?.code === 1000) return;
      notice({ mood: 'think', iconName: 'sin-conexion', title: 'Se ha cortado la conexión', text: 'Vuelve a intentarlo: si no ha pasado mucho rato, sigues donde estabas.', actions: [home('Salir'), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { await rc.reconnect().catch(() => {}); await acquire(); } })] });
    }
  }
  const offs = [
    br.on('room', onRoom), br.on('status', onStatus), br.on('updating', onUpdating),
    br.on('left', (m) => { if (m.code === code) lost = m.reason; }),
    br.on('emote', (m) => screen?.onEmote?.(m)),
    ws.on('error', (m) => { if (m.code === 'rate_limited' && m.re === C2S.emote) toast('¡Cuántos emoticonos! Espera un poquito.', { type: 'info', id: 'sala-emotes' }); }),
  ];
  ctx.onCleanup(() => { offs.forEach((off) => off()); clearInterval(bannerTimer); clearTimeout(bannerHide); drop(); });

  /* ---------- salir ---------- */
  ctx.setLeaveGuard(async () => {
    const snap = br.snapshot;
    if (leaving || kind === 'notice' || kind === 'loading' || !snap || snap.room.code !== code) return true;
    const { room, you } = snap;
    if (room.phase !== 'finished') {
      const playing = room.phase !== 'lobby', mates = room.players.length > 1;
      const q = playing ? { title: '¿Salir de la partida?', message: 'El viaje seguirá sin ti y no podrás volver. Lo que has acertado es tuyo.' }
        : { title: '¿Salir de la sala?', message: you.isHost && mates ? 'Otra persona pasará a mandar en la sala.' : 'Podrás volver con el código.' };
      if (!await confirmDialog({ ...q, confirmLabel: 'Salir', cancelLabel: playing ? 'Seguir jugando' : 'Quedarme', danger: true })) return false;
    }
    leaving = true;
    await br.leave().catch(() => {});
    return true;
  });
  ctx.keys({ Escape: () => { if (kind === 'game' && screen?.back()) return undefined; if (kind === 'lobby' || kind === 'map' || kind === 'game') { env.exit(); return undefined; } return false; } });

  if (br.snapshot?.room.code === code && rc.connected) onRoom(br.snapshot, null); else acquire();
  return { el: root };
}
