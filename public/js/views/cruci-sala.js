// TriviGalaxia — SALA DE CRUCIGRAMAS · #/crucigramas/sala/:code   (pantalla completa, docs/CRUCIGRAMAS.md §6.6)
//
// Consigue el sitio (entra, o vuelve al que ya tenía) y pinta lo que toque según la fase: espera, partida o resultado. Lo demás es de las
// piezas de cruci-sala/. Aquí están los avisos (sala llena, cerrada, otra ventana…), la vuelta tras un corte y salir con confirmación.
//
//   .cruc-sala
//     .sala-banner        «Reconectando…» o «Estamos actualizando el juego»
//     .cruc-sala__sitio   la pantalla de cada fase
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, NewVersion, confirmDialog, toast } from '/js/ui/index.js';
import { icon, createMascot } from '/js/art/index.js';
import { offReason } from '/js/core/control.js';
import { ws } from '/js/core/ws.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { cruciRooms as cr } from '/js/online/cruci-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { ROOM } from '/shared/constants.js';
import { useBoardCss } from '/js/ui/cruci-board.js';
import { UPDATING, cleanCode } from '/js/views/sala/comun.js';
import { cruCss } from './cruci-partida/comun.js';
import { ADULT } from './cruci-sala/comun.js';
import { LobbyScreen } from './cruci-sala/espera.js';
import { GameScreen } from './cruci-sala/juego.js';
import { FinalScreen } from './cruci-sala/final.js';

const PLAYING = ['countdown', 'playing', 'paused'];
const HOME = '/crucigramas/online';

export default async function view(ctx) {
  await Promise.all([cruCss('partida', 'online', 'envios', 'sala'), useBoardCss(), useCss('/css/views/sala.css'), useCss('/css/emotes-sala.css')]);
  const code = cleanCode(ctx.params.code);
  const banner = h('div.sala-banner', { role: 'status' }), host = h('div.cruc-sala__sitio');
  banner.hidden = true;
  const root = h('section.view--full.cruc-sala', banner, host);
  let screen = null, kind = null;          // kind: lobby | game | final | notice | loading
  let leaving = false, acquiring = false, lost = null, retry = false, lumi = null;
  const go = (path, opts) => { leaving = true; return ctx.navigate(path, opts); };
  const env = { ctx, code, exit: () => ctx.navigate(HOME), rival: () => ctx.navigate('/crucigramas/online/cola') };

  function drop() { screen?.destroy?.(); screen = null; lumi?.destroy(); lumi = null; }
  function show(next) {
    const from = kind === 'game' ? screen.rects() : [], fresh = kind === 'game';
    drop(); kind = next;
    screen = next === 'lobby' ? LobbyScreen(env) : next === 'game' ? GameScreen(env) : FinalScreen(env, { from, fresh });
    mount(host, screen.el);
    screen.start?.();
    ctx.music.play(next === 'game' ? 'juego' : 'menu');
  }
  function loading(text = 'Entrando en la sala…') { drop(); kind = 'loading'; retry = false; mount(host, h('div.cruc.cruc-aviso', h('p.cruc-espera__texto', { role: 'status' }, text))); }
  function notice({ mood = 'sad-soft', title, text, actions = [home()], iconName = null }) {
    drop(); kind = 'notice'; retry = false;
    lumi = createMascot({ size: 160, mood });
    mount(host, h('div.cruc.cruc-aviso', { role: 'alert' }, lumi.el, h('h1', iconName ? icon(iconName, { size: 34 }) : null, title), text ? h('p', text) : null, h('div.cruc-aviso__botones', actions)));
    host.querySelector('.btn')?.focus?.();
    ctx.setTitle(title.replace(/[¡!¿?]/g, ''));
  }
  const home = (label = 'Volver') => Button({ label, variant: 'ghost', size: 'lg', sound: 'back', dataset: { act: 'inicio' }, onClick: () => go(HOME) });
  const other = () => Button({ label: 'Probar otro código', size: 'lg', onClick: () => go('/unirse') });
  const search = () => Button({ label: 'Buscar rival', size: 'lg', onClick: () => go('/crucigramas/online/cola') });

  /* ---------- lo que dice el servidor ---------- */
  const pick = (room) => (room.phase === 'lobby' ? 'lobby' : room.phase === 'finished' ? 'final' : 'game');
  function onRoom(snap, prev) {
    if (leaving) return;
    if (!snap) { seatLost(prev); return; }
    if (snap.room.code !== code) { go('/crucigramas/sala/:code', { params: { code: snap.room.code }, replace: true }); return; }
    lost = null;
    const next = pick(snap.room);
    if (next !== kind) show(next); else screen.update(snap);
    ctx.setTitle(next === 'lobby' ? `Sala ${code}` : next === 'game' ? 'Crucigrama online' : 'Resultado');
  }
  function seatLost(prev) {
    const why = lost; lost = null;
    if (why === 'replaced') {
      notice({ mood: 'surprised', title: 'Estás jugando en otra ventana', text: 'Tu sitio en esta sala está abierto en otra pestaña o en otro aparato.', actions: [home('Salir'), Button({ label: 'Jugar aquí', icon: 'jugar', size: 'lg', dataset: { act: 'aqui' }, onClick: () => cr.resumeRoom().catch(() => acquire()) })] });
      return;
    }
    if (why === 'kicked') { notice({ title: 'Has salido de la sala', text: 'Quien manda te ha sacado de esta sala. ¡No pasa nada! Hay más partidas.' }); return; }
    if (why === 'not_allowed') { notice({ iconName: 'adultos', title: 'El juego online está apagado', text: 'Un adulto lo ha cambiado en la Zona de adultos. ¡Puedes seguir con los mapas!', actions: [Button({ label: 'Ir a los mapas', size: 'lg', onClick: () => go('/crucigramas/mapas') })] }); return; }
    if (kind === 'final') { screen.update(null); return; }          // la sala se ha cerrado: se siguen viendo los resultados
    if (why === 'mode_off') { notice({ mood: 'sleep', title: 'Los crucigramas online están descansando', text: 'Tu profe los ha apagado por ahora y esta sala se ha cerrado.' }); return; }
    if (why === 'idle' || why === 'server_closing') { notice({ title: 'La sala se ha cerrado', text: why === 'idle' ? 'Llevaba mucho rato sin que nadie jugara.' : 'El juego se ha actualizado y no hemos podido recuperarla. ¡Empezad otra!' }); return; }
    if (why === 'left') { ctx.timeout(() => { if (!leaving && !ctx.leaving && !cr.snapshot) go(HOME, { replace: true }); }, 700); return; }     // salí desde otra pestaña
    if (why === 'timeout' || prev?.room.quick) { notice({ title: 'La partida ha seguido sin ti', text: 'Has estado demasiado rato sin conexión. ¡No pasa nada!', actions: [home('Salir'), prev?.room.quick ? search() : again()] }); return; }
    acquire();
  }
  const again = () => Button({ label: 'Volver a entrar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => acquire() });

  /* ---------- conseguir el sitio ---------- */
  async function acquire() {
    if (acquiring || leaving) return;
    acquiring = true;
    loading();
    try {
      const s = await cr.connect();
      if (leaving) return;
      if (cr.snapshot?.room.code === code && s.room?.here !== false) onRoom(cr.snapshot, null);
      else if (s.room?.code === code) await cr.resumeRoom();
      else await cr.joinRoom(code);
    } catch (e) { if (!leaving) joinFailed(e); } finally { acquiring = false; }
  }
  function joinFailed(e) {
    if (offReason(e)) { notice({ mood: 'sleep', title: 'Los crucigramas online están descansando', text: e.message }); return; }
    switch (e.code) {
      case 'client_outdated': drop(); kind = 'notice'; mount(host, NewVersion({ text: 'Recarga la página para seguir jugando. Tu sitio está guardado.' })); break;
      case 'room_not_found': notice({ mood: 'think', title: 'Esta sala ya no existe', text: 'Puede que haya terminado o que el código no esté bien escrito.', actions: [home(), other()] }); break;
      case 'room_full': notice({ title: 'La sala está llena', text: 'Ya no cabe nadie más. ¡Pide que te avisen para la siguiente!', actions: [home(), again()] }); break;
      case 'game_in_progress': notice({ mood: 'think', title: 'Ya han empezado', text: 'Cuando terminen podrás entrar.', actions: [home(), again()] }); break;
      case 'banned': notice({ title: 'No puedes entrar en esta sala', text: 'Quien manda te ha sacado de ella. ¡Hay más partidas!' }); break;
      case 'already_in_room': {
        const where = e.details?.code;
        notice({ mood: 'think', title: 'Ya estás en otra partida', text: 'Termínala o sal de ella antes de entrar en esta.', actions: [home(), where ? Button({ label: 'Volver a mi partida', icon: 'jugar', size: 'lg', onClick: () => go(...roomTarget(e.details)) }) : null].filter(Boolean) }); break;
      }
      case 'online_off': case 'online_private_only': notice({ iconName: 'adultos', title: 'Ahora no puedes jugar online', text: ADULT }); break;
      case 'server_restarting': notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y entrarás tú solo.', actions: [home('Salir')] }); retry = true; break;
      default:
        notice({ mood: 'think', iconName: e.isNetwork ? 'sin-conexion' : null, title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido entrar', text: e.isNetwork ? 'Comprueba el wifi. Si estabas jugando, tu sitio te espera un momento.' : e.message, actions: [home(), again()] });
        retry = e.isNetwork;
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
    if (kind === 'game') { screen.hold(); return; }          // en la partida lo dice ella misma, encima del tablero
    if (info) say('is-warn is-long', h('b', `${UPDATING.title}. `), UPDATING.text); else if (kind !== 'notice') ok('¡Ya estamos otra vez!');
  }
  function onStatus(status, prev, info) {
    if (status === 'open' && retry && kind === 'notice') { quiet(); acquire(); return; }
    if (cr.updating && status !== 'closed') return;
    if (status === 'reconnecting' || (status === 'connecting' && prev === 'reconnecting')) {
      dropAt ||= Date.now();
      const paint = () => { const left = Math.ceil((dropAt + ROOM.reconnectGraceMs - Date.now()) / 1000); say('is-warn', h('b', 'Reconectando… '), left > 0 && (kind === 'game' || kind === 'lobby') ? `Tu sitio te espera ${left} s.` : 'Un momento.'); };
      clearInterval(bannerTimer); paint(); bannerTimer = setInterval(paint, 1000);
    } else if (status === 'open') { if (dropAt) ok('¡Conectado otra vez!'); } else if (status === 'closed') {
      quiet();
      if (leaving || kind === 'final' || info?.code === 4002 || info?.code === 1000) return;
      notice({ mood: 'think', iconName: 'sin-conexion', title: 'Se ha cortado la conexión', text: 'Vuelve a intentarlo: si no ha pasado mucho rato, sigues donde estabas.', actions: [home('Salir'), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { await rc.reconnect().catch(() => {}); await acquire(); } })] });
    }
  }
  const offs = [
    cr.on('room', onRoom), cr.on('status', onStatus), cr.on('updating', onUpdating),
    cr.on('left', (m) => { if (m.code === code) lost = m.reason; }),
    cr.on('emote', (m) => screen?.onEmote?.(m)),
    ws.on('error', (m) => { if (m.code === 'rate_limited' && m.re === 'cw_emote') toast('¡Cuántos emoticonos! Espera un poquito.', { type: 'info', id: 'sala-emotes' }); }),
  ];
  ctx.onCleanup(() => { offs.forEach((off) => off()); clearInterval(bannerTimer); clearTimeout(bannerHide); drop(); });

  /* ---------- salir ---------- */
  ctx.setLeaveGuard(async () => {
    const snap = cr.snapshot;
    if (leaving || kind === 'notice' || kind === 'loading' || !snap || snap.room.code !== code) return true;
    const { room, you } = snap;
    if (room.phase !== 'finished') {
      const playing = PLAYING.includes(room.phase), mates = room.players.length > 1;
      const q = playing && room.players.find((p) => p.id === you.id)?.finishedAt ? { title: '¿Salir ya?', message: 'Ya has terminado: tu puesto no se pierde.', cancelLabel: 'Esperar', danger: false } : room.quick ? { title: '¿Dejar la carrera?', message: 'Si sales ahora, ya no podrás volver a esta carrera.' }
        : playing ? { title: '¿Salir de la partida?', message: 'Tus filas se guardan: puedes volver con el código mientras sigan jugando.' }
          : { title: '¿Salir de la sala?', message: you.isHost && mates ? 'Otro jugador pasará a mandar en la sala.' : 'Podrás volver con el código.' };
      if (!await confirmDialog({ confirmLabel: 'Salir', cancelLabel: playing ? 'Seguir jugando' : 'Quedarme', danger: true, ...q })) return false;
    }
    leaving = true;
    await cr.leaveRoom().catch(() => {});
    return true;
  });
  ctx.keys({ Escape: () => { if (kind === 'game' && screen.closeSecret()) return undefined; if (kind === 'lobby' || kind === 'game') { env.exit(); return undefined; } return false; } });

  if (cr.snapshot?.room.code === code && rc.connected) onRoom(cr.snapshot, null); else acquire();
  return { el: root };
}
