// TriviGalaxia — LA SALA ONLINE desde el lado del jugador · #/sala/:code   (pantalla completa, auth 'any')
//
// Sirve para los tres modos: batalla rápida (quick), sala privada (private) y alumno del modo clase (class; también
// invitados sin cuenta). El servidor manda instantáneas completas por WebSocket (online/room-client.js) y aquí solo
// se elige qué pantalla las pinta:
//
//   fase lobby                                   → sala/lobby.js   (vestíbulo / sala de espera del alumno)
//   fases countdown, question, reveal, scoreboard → sala/juego.js   (la partida)
//   fase finished                                → sala/final.js   (podio, premios, repaso)
//
// Además: conseguir el asiento al entrar (recarga, enlace directo, otra pestaña), aviso de reconexión con el margen
// que da el servidor, avisos finales (expulsado, sala cerrada, asiento en otra pestaña, control parental) y guarda
// de salida con confirmación.

import { h, mount, useCss, fx } from '/js/core/dom.js';
import { ROOM } from '/shared/constants.js';
import { Button, LoadingScreen, NewVersion, confirmDialog, toast } from '/js/ui/index.js';
import { createMascot, icon } from '/js/art/index.js';
import { control, offReason } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { PLAYING, MODE_NAME, UPDATING, cleanCode, loadMemo, saveMemo, clearMemo } from './sala/comun.js';
import { LobbyScreen } from './sala/lobby.js';
import { GameScreen } from './sala/juego.js';
import { FinalScreen } from './sala/final.js';

const NAME_KEY = 'tg:online:guest-name';
const guestName = () => { try { return sessionStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };

export default async function sala(ctx) {
  await Promise.all([useCss('/css/views/sala.css'), useCss('/css/emotes-sala.css')]);
  const code = cleanCode(ctx.params.code);
  const guest = !ctx.session.authed || ctx.session.mocked;
  const home = () => (guest ? '/unirse' : '/online');
  ctx.setTitle('Sala');

  const host = h('div.sala-host');
  const banner = h('div.sala-banner', { role: 'status', aria: { live: 'polite' } }); banner.hidden = true;
  const root = h('section.view--full.sala-root', host, banner);

  const memo = loadMemo(code);
  let screen = null;
  let kind = null;             // 'lobby' | 'game' | 'final' | 'notice' | 'loading'
  let leaving = false;         // la salida ya está decidida: la guarda no pregunta
  let shown = false;
  let lostReason = null;       // por qué nos hemos quedado sin asiento (lo dicen room_left / room_closed / kicked)
  let noticeLumi = null;
  let acquiring = false;
  let retryOnOpen = false;     // se ve «no hay conexión»: en cuanto la haya se prueba otra vez solo

  if (code.length !== ROOM.codeLength) { leaving = true; queueMicrotask(() => ctx.navigate('/unirse', { replace: true })); return root; }

  /* ================================================================ */
  /* pantallas                                                         */
  /* ================================================================ */
  function dropScreen() {
    try { screen?.destroy?.(); } catch (e) { console.error('[sala]', e); }
    screen = null;
    noticeLumi?.destroy(); noticeLumi = null;
  }
  const env = {
    ctx, rc, code, guest, memo,
    saveMemo: () => saveMemo(code, memo),
    exit: () => ctx.navigate(home()),
    go: (path) => ctx.navigate(path),
  };
  function show(k) {
    dropScreen();
    kind = k;
    screen = k === 'lobby' ? LobbyScreen(env) : k === 'game' ? GameScreen(env) : FinalScreen(env);
    mount(host, screen.el);
    ctx.fx.starfield?.setIntensity?.(k === 'game' ? .55 : 1);
    if (k === 'lobby') ctx.music.play('menu');
    if (k === 'game') ctx.music.play('juego');
    if (shown) screen.onShow?.();
  }
  function loading(title = 'Entrando en la sala…') {
    dropScreen(); kind = 'loading'; retryOnOpen = false;
    mount(host, h('div.sala-loading', LoadingScreen({ title, inline: true })));
  }

  /** Aviso a pantalla completa (expulsado, sala cerrada, error…): Lumi, una frase amable y qué hacer ahora. */
  function notice({ mood = 'sad-soft', title, text, actions = [], iconName = null }) {
    dropScreen(); kind = 'notice'; retryOnOpen = false;
    ctx.fx.starfield?.setIntensity?.(1);
    noticeLumi = createMascot({ size: 170, mood });
    const el = h('div.sala-notice', { role: 'alert' },
      h('div.sala-notice__lumi', noticeLumi.el),
      h('h1.sala-notice__title', { tabindex: '-1' }, iconName ? icon(iconName, { size: 34 }) : null, title),
      text ? h('p.sala-notice__text', text) : null,
      h('div.sala-notice__actions', actions));
    mount(host, el);
    fx.popIn(el);
    el.querySelector('.btn')?.focus?.();
    ctx.setTitle(title.replace(/[¡!¿?]/g, ''));
  }
  const btnHome = (label = guest ? 'Volver' : 'Ir al centro online') => Button({ label, icon: guest ? 'flecha-atras' : 'online', variant: 'secondary', size: 'lg', dataset: { act: 'inicio' }, onClick: () => { leaving = true; return ctx.navigate(home()); } });
  /** «Otra batalla», si el profe no ha apagado la Batalla rápida. */
  const otherBattle = () => (control.modeOn('quick') ? Button({ label: 'Otra batalla', icon: 'jugar', size: 'lg', dataset: { act: 'otra' }, onClick: () => { leaving = true; return ctx.navigate('/online/cola'); } }) : null);
  const btnRetry = (label = 'Reintentar') => Button({ label, icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => acquire() });

  /* ================================================================ */
  /* memoria de la partida                                             */
  /* ================================================================ */
  function fixMemo(snap) {
    const { room } = snap;
    const has = Object.keys(memo.items).length > 0 || memo.rewarded != null;
    let stale = false;
    if (room.phase === 'lobby' || room.phase === 'countdown') stale = has;
    else if (room.phase === 'finished') {
      if (memo.finishedAt != null && memo.finishedAt !== room.phaseStartedAt) stale = true;
    } else if (room.round) {
      const idx = Object.keys(memo.items).map(Number);
      stale = memo.rewarded != null || idx.some((i) => i > room.round.index || (i === room.round.index && room.phase === 'question'));
    }
    if (stale) { memo.items = {}; memo.draft = null; memo.rewarded = null; memo.finishedAt = null; }
    if (room.phase === 'finished' && memo.finishedAt == null) memo.finishedAt = room.phaseStartedAt;
    if (stale || room.phase === 'finished') env.saveMemo();
  }

  /* ================================================================ */
  /* instantáneas                                                      */
  /* ================================================================ */
  /** Un duelo del torneo no se pinta aquí, que saldrían puestos y puntos: lo hace la sala del torneo. */
  function toTournament(room) {
    leaving = true;
    const [path, to] = roomTarget(room);
    return ctx.navigate(path, { ...to, replace: true });
  }
  const pick = (snap) => (snap.room.phase === 'lobby' ? 'lobby' : snap.room.phase === 'finished' ? 'final' : 'game');

  function onRoom(snap, prev) {
    if (leaving) return;
    if (!snap) { onSeatLost(prev); return; }
    if (snap.room.tournament) { toTournament(snap.room); return; }
    if (snap.room.code !== code) { leaving = true; ctx.navigate('/sala/:code', { params: { code: snap.room.code }, replace: true }); return; }
    if (snap.you.role === 'host' && snap.room.mode === 'class') { leaving = true; ctx.navigate('/clase/:code', { params: { code }, replace: true }); return; }
    lostReason = null;
    // el aviso de premios de la partida anterior no puede quedarse encima de las respuestas
    if (snap.room.phase === 'question' && env.closePrizeToast) { env.closePrizeToast(); env.closePrizeToast = null; }
    fixMemo(snap);
    const k = pick(snap);
    if (k !== kind) show(k); else screen.update(snap, prev);
    if (k !== 'final') ctx.setTitle(`${MODE_NAME[snap.room.mode] ?? 'Sala'}${snap.room.mode === 'private' ? ` ${code}` : ''}`);
  }

  function onSeatLost(prev) {
    const reason = lostReason; lostReason = null;
    const mode = prev?.room.mode;
    const wasFinal = kind === 'final';
    if (reason?.type === 'closed' && wasFinal) { screen.update(null); return; }   // se ven los resultados guardados
    if (reason?.type === 'kicked') {
      clearMemo(code);
      notice(mode === 'class'   // [equipo clase] en el modo clase quien saca es el profe
        ? { title: 'Has salido de la clase', text: 'Tu profe te ha sacado de la clase. Si crees que ha sido un error, díselo.', actions: [btnHome()] }
        : { title: 'Has salido de la sala', text: 'Quien manda en la sala te ha sacado. ¡No pasa nada! Hay muchas más partidas esperándote.', actions: [btnHome()] });
      return;
    }
    if (reason?.type === 'replaced') {
      notice({ mood: 'surprised', title: 'Estás jugando en otra ventana', text: 'Tu sitio en esta sala está abierto en otra pestaña o en otro dispositivo.',
        actions: [btnHome('Salir'), Button({ label: 'Jugar aquí', icon: 'jugar', size: 'lg', dataset: { act: 'aqui' }, onClick: async () => { try { await rc.resumeRoom(); } catch { acquire(); } } })] });
      return;
    }
    if (reason?.type === 'not_allowed') {
      clearMemo(code);
      notice({ iconName: 'adultos', title: 'El juego online está apagado', text: 'Un adulto lo ha cambiado en la Zona de adultos. ¡Puedes seguir jugando a todo lo demás!', actions: [Button({ label: 'Ir al inicio', icon: 'casa', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/inicio'); } })] });
      return;
    }
    if (reason?.type === 'closed') {
      clearMemo(code);
      const why = {
        host_left: mode === 'class' ? ['La clase ha terminado', 'Tu profe ha cerrado la sala. ¡Hasta la próxima!'] : ['La sala se ha cerrado', 'Ya no queda nadie en la sala.'],
        mode_off: ['Las salas privadas están descansando', 'Tu profe las ha apagado por ahora y esta sala se ha cerrado. ¡Hay más cosas a las que jugar!'],
        idle: ['La sala se ha cerrado', 'Llevaba mucho rato sin que nadie jugara.'],
        server_closing: mode === 'class'
          ? ['Esta partida no ha podido seguir', 'El juego se ha actualizado y no hemos podido recuperarla. Tu profe puede abrir otra: pídele el código nuevo.']
          : ['Esta partida no ha podido seguir', 'El juego se ha actualizado y no hemos podido recuperarla. ¡Empezad otra cuando queráis!'],
      }[reason.reason] ?? ['La sala se ha cerrado', 'Ha pasado algo raro con esta sala. ¡Prueba con otra partida!'];
      notice({ mood: reason.reason === 'mode_off' ? 'sleep' : undefined, title: why[0], text: why[1], actions: [btnHome(), reason.reason === 'server_closing' && mode === 'quick' ? otherBattle() : null] });
      return;
    }
    if (reason?.type === 'left') {
      // salí desde otra pestaña (o acepté una invitación): si en un momento no hay otra sala, al centro online
      ctx.timeout(() => { if (!leaving && !ctx.leaving && !rc.snapshot) { leaving = true; ctx.navigate(home(), { replace: true }); } }, 700);
      return;
    }
    // sin motivo: el asiento se perdió con la conexión caída (pasó el margen) o la sala ya no existe
    if (wasFinal) { screen.update(null); return; }
    if (mode === 'quick') {
      clearMemo(code);
      notice({ title: 'La batalla ha seguido sin ti', text: 'Has estado demasiado rato sin conexión. ¡No pasa nada!',
        actions: [btnHome('Salir'), otherBattle()] });
      return;
    }
    acquire();        // privada o clase: se puede volver a entrar con el código (y se conservan los puntos)
  }

  /* ================================================================ */
  /* conseguir el asiento                                              */
  /* ================================================================ */
  async function acquire() {
    if (acquiring || leaving) return;
    if (guest && !rc.hasGuestToken() && !guestName()) { leaving = true; ctx.navigate('/unirse/:code', { params: { code }, replace: true }); return; }
    acquiring = true;
    loading();
    try {
      const session = await rc.connect({ guest: true });
      if (leaving) return;
      if (session.room?.tournament) { toTournament(session.room); return; }
      if (rc.snapshot?.room.code === code && session.room?.here !== false) { onRoom(rc.snapshot, null); return; }
      if (session.room?.code === code) { await rc.resumeRoom(); return; }                 // recarga, otra pestaña…
      if (session.room && PLAYING.includes(session.room.phase)) {
        const other = session.room.code;
        notice({ mood: 'think', title: 'Ya estás en otra partida', text: 'Termínala (o sal de ella) antes de entrar en esta sala.',
          actions: [btnHome('Salir'), Button({ label: 'Volver a mi partida', icon: 'jugar', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/sala/:code', { params: { code: other } }); } })] });
        return;
      }
      if (guest) {
        const name = guestName();
        if (!name) { leaving = true; ctx.navigate('/unirse/:code', { params: { code }, replace: true }); return; }
        await rc.joinRoom(code, name);
      } else await rc.joinRoom(code);
    } catch (e) {
      if (leaving) return;
      joinFailed(e);
    } finally { acquiring = false; }
  }

  // game_in_progress: ¿batalla rápida que siguió sin mí, sala privada en juego o clase ya terminada? En batalla rápida
  // el servidor dice «Ya saliste de esa batalla» (o details.mode 'quick'); si no, lo dice la ficha pública de la sala
  // (las batallas rápidas no tienen ficha: 404).
  async function gameInProgress(e) {
    loading('Un momento…');
    let info = null, quick = e.details?.mode === 'quick' || /batalla/i.test(e.message ?? '');
    if (!quick) {
      try { info = (await ctx.api.get(`/online/rooms/${code}`, { signal: ctx.signal, retries: 1 })).room; } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.status === 404) quick = true;
      }
    }
    if (leaving) return;
    if (quick) {
      clearMemo(code);
      notice({ title: 'Esta batalla siguió sin ti', text: `Saliste de la batalla o estuviste fuera más de ${Math.round(ROOM.reconnectGraceMs / 1000)} segundos, y siguió sin ti. ¡No pasa nada!`, actions: [btnHome('Centro online'), otherBattle()] });
    } else if (info?.reason === 'finished') {
      clearMemo(code);
      notice({ mood: 'think', title: 'Esta partida ya ha terminado', text: 'Pide un código nuevo para la siguiente.', actions: [btnHome(), Button({ label: 'Probar otro código', icon: 'sala', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/unirse'); } })] });
    } else {
      notice({ mood: 'think', title: 'La partida ya ha empezado', text: 'En esta sala ya están jugando. Cuando terminen podrás entrar.', actions: [btnHome(), btnRetry('Probar otra vez')] });
    }
  }

  // Un código que no es de una sala del Trivial puede ser de otro juego (un enlace viejo, o la banda de una pestaña de antes): se le lleva a él.
  let elsewhere;
  async function findGame(e) {
    loading('Un momento…');
    const { room } = await ctx.api.get(`/online/rooms/${code}`, { query: { juegos: 1, tablero: 1, mesas: 1, torneo: 1 }, signal: ctx.signal, retries: 1 }).catch(() => ({ room: null }));
    if (leaving || ctx.signal.aborted) return;
    elsewhere = room?.game && room.game !== 'trivia' ? room : null;
    if (!elsewhere) { joinFailed(e); return; }
    const [path, to] = roomTarget({ code, game: elsewhere.hub === 'tables' ? 'classics' : elsewhere.game });      // en Clásicos, `game` es el juego de mesa
    leaving = true; ctx.navigate(path, { ...to, replace: true });
  }

  function joinFailed(e) {
    if (offReason(e)) {
      clearMemo(code);
      notice({ mood: 'sleep', title: 'Esta sala está descansando', text: e.message, actions: [btnHome()] });
      return;
    }
    const toJoin = Button({ label: 'Probar otro código', icon: 'sala', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/unirse'); } });
    switch (e.code === 'wrong_phase' && e.details?.game ? 'already_in_room' : e.code) {       // justo ahora le han sentado en un duelo del torneo
      case 'client_outdated': dropScreen(); kind = 'notice'; mount(host, NewVersion({ text: 'Recarga la página para seguir jugando. Tu sitio está guardado.' })); break;
      case 'room_not_found':
        if (elsewhere === undefined) { findGame(e); break; }
        clearMemo(code);
        notice({ mood: 'think', title: 'Esta sala ya no existe', text: 'Puede que la partida haya terminado o que el código no sea correcto.', actions: [btnHome(), toJoin] }); break;
      case 'room_full':
        notice({ title: 'La sala está llena', text: 'Ya no caben más jugadores. Pide que te avisen para la siguiente.', actions: [btnHome(), btnRetry()] }); break;
      case 'game_in_progress': gameInProgress(e); break;
      case 'room_locked':
        notice({ mood: 'think', iconName: 'candado', title: 'La entrada está cerrada', text: e.message ?? 'Ya no puede entrar nadie más en esta sala.', actions: [btnHome(), toJoin] }); break;
      case 'banned':
        notice({ title: 'No puedes entrar en esta sala', text: 'Quien manda en la sala te sacó antes. ¡Hay muchas más partidas esperándote!', actions: [btnHome()] }); break;
      case 'already_in_room': {
        const other = e.details?.code;
        notice({ mood: 'think', title: 'Ya estás en otra partida', text: 'Termínala (o sal de ella) antes de entrar en esta sala.',
          actions: [btnHome('Salir'), other ? Button({ label: 'Volver a mi partida', icon: 'jugar', size: 'lg', onClick: () => { leaving = true; return ctx.navigate(...roomTarget(e.details)); } }) : null].filter(Boolean) });
        break;
      }
      case 'online_off': case 'online_private_only':
        notice({ iconName: 'adultos', title: 'Ahora no puedes jugar online', text: 'Pide a un adulto que lo active en la Zona de adultos.', actions: [Button({ label: 'Ir al inicio', icon: 'casa', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/inicio'); } })] }); break;
      case 'guests_not_allowed': case 'bad_name': case 'name_taken': case 'unauthorized':
        leaving = true; ctx.navigate('/unirse/:code', { params: { code }, replace: true }); break;
      case 'server_restarting':
        notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y entrarás tú solo.', actions: [btnHome('Salir')] });
        retryOnOpen = true; break;
      default:
        notice({ mood: 'think', iconName: e.isNetwork ? 'sin-conexion' : null, title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido entrar',
          text: e.isNetwork ? 'Comprueba el wifi y prueba otra vez. Si estabas jugando, tu sitio te espera unos segundos.' : (e.message ?? 'Prueba otra vez en un momento.'), actions: [btnHome(), btnRetry()] });
        retryOnOpen = e.isNetwork;
    }
  }

  /* ================================================================ */
  /* reconexión                                                        */
  /* ================================================================ */
  let dropAt = 0, bannerTimer = 0, bannerHide = 0;
  function paintBanner() {
    const left = Math.max(0, Math.ceil((dropAt + ROOM.reconnectGraceMs - Date.now()) / 1000));
    const inGame = kind === 'game' || kind === 'lobby';
    mount(banner, h('span.sala-banner__spin', { aria: { hidden: 'true' } }), h('span', h('b', 'Reconectando…'), inGame && left > 0 ? ` Tu sitio te espera ${left} s.` : ' Un momento.'));
  }
  const okBanner = (text) => {
    clearInterval(bannerTimer); clearTimeout(bannerHide); dropAt = 0;
    banner.hidden = false; banner.className = 'sala-banner is-ok';
    mount(banner, icon('check', { size: 22 }), h('span', h('b', text)));
    bannerHide = setTimeout(() => { banner.hidden = true; }, 1800);
  };
  /** El juego se está actualizando: nadie se mueve de su pantalla. En la partida lo dice la propia partida (hold); si no, la banda. */
  function onUpdating(info) {
    root.classList.toggle('is-updating', !!info);
    if (leaving) return;
    clearInterval(bannerTimer); clearTimeout(bannerHide); dropAt = 0; banner.hidden = true;
    if (kind === 'game') { if (info) screen.hold(); return; }
    if (!info) { if (kind !== 'notice') okBanner('¡Ya estamos otra vez!'); return; }
    banner.hidden = false; banner.className = 'sala-banner is-warn is-long';
    const say = (text) => mount(banner, h('span.sala-banner__spin', { aria: { hidden: 'true' } }), h('span', h('b', `${UPDATING.title}.`), ` ${text}`));
    if (kind === 'notice') { say('Un momento.'); return; }
    say(UPDATING.text);
    bannerHide = setTimeout(() => say(UPDATING.slow), UPDATING.slowMs);
  }
  function onStatus(status, prev, info) {
    if (status === 'open' && retryOnOpen && kind === 'notice') { clearInterval(bannerTimer); dropAt = 0; banner.hidden = true; acquire(); return; }
    if (rc.updating && status !== 'closed') return;           // lo lleva onUpdating
    clearTimeout(bannerHide);
    if (status === 'reconnecting' || (status === 'connecting' && prev === 'reconnecting')) {
      if (!dropAt) dropAt = Date.now();
      banner.hidden = false; banner.className = 'sala-banner is-warn';
      paintBanner();
      clearInterval(bannerTimer); bannerTimer = setInterval(paintBanner, 1000);
    } else if (status === 'open') {
      clearInterval(bannerTimer);
      if (dropAt) okBanner('¡Conectado otra vez!'); else banner.hidden = true;
    } else if (status === 'closed') {
      clearInterval(bannerTimer); dropAt = 0; banner.hidden = true;
      if (leaving || info?.code === 4002 || info?.code === 1000) return;      // 4002: lo resuelve la app (GET /api/me)
      if (kind === 'final') return;
      notice({ mood: 'think', iconName: 'sin-conexion', title: 'Se ha cortado la conexión', text: 'Vuelve a intentarlo: si no ha pasado mucho rato, sigues con tus puntos.',
        actions: [btnHome('Salir'), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { try { await rc.reconnect(); } catch { /* acquire lo cuenta */ } await acquire(); } })] });
    }
  }

  /* ================================================================ */
  /* suscripciones                                                     */
  /* ================================================================ */
  const offs = [
    rc.on('room', onRoom),
    rc.on('status', onStatus),
    rc.on('updating', onUpdating),
    rc.on('kicked', (m) => { if (m.code === code) lostReason = { type: 'kicked' }; }),
    rc.on('room_left', (m) => { if (m.code === code || m.code == null) lostReason = lostReason?.type === 'kicked' ? lostReason : { type: m.reason === 'kicked' ? 'kicked' : m.reason === 'replaced' ? 'replaced' : m.reason === 'not_allowed' ? 'not_allowed' : 'left' }; }),
    rc.on('room_closed', (m) => { if (m.code === code) { lostReason = { type: 'closed', reason: m.reason }; } }),
    rc.on('emote', (m) => screen?.onEmote?.(m)),
    rc.on('answered', (m) => screen?.onAnswered?.(m)),
    rc.on('error', (m) => {
      if (m.code === 'rate_limited' && m.re === 'emote') toast.info('¡Cuántos emoticonos! Espera un poquito.', { id: 'sala-emotes' });
      else if (['players_outdated', 'sounds_left_out'].includes(m.code) && m.re === null) toast.info(m.message, { id: 'sala-corta', duration: 9000 }); // la partida sale más corta
      else if (m.code === 'emotes_off') toast.info('En esta sala no hay emoticonos.', { id: 'sala-emotes' });
    }),
  ];
  ctx.onCleanup(() => {
    offs.forEach((off) => off());
    clearInterval(bannerTimer); clearTimeout(bannerHide);
    ctx.fx.starfield?.setIntensity?.(1);
  });

  /* ================================================================ */
  /* salir                                                             */
  /* ================================================================ */
  ctx.setLeaveGuard(async () => {
    const snap = rc.snapshot;
    if (leaving || kind === 'notice' || kind === 'loading' || !snap || snap.room.code !== code) return true;
    if (rc.status === 'closed' && rc.closeInfo?.code === 4002) return true;      // sesión cerrada: la app lleva a la portada sin preguntar
    const { room, you } = snap;
    if (room.phase === 'finished') {
      leaving = true;
      await rc.leaveRoom().catch(() => {});
      clearMemo(code);
      return true;
    }
    const playing = PLAYING.includes(room.phase);
    const q = room.mode === 'quick'
      ? { title: '¿Abandonar la batalla?', message: 'Si sales ahora quedarás en el último puesto y perderás trofeos.', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando' }
      : room.mode === 'class'
        ? { title: '¿Salir de la clase?', message: 'Podrás volver a entrar con el mismo código.', confirmLabel: 'Salir', cancelLabel: 'Quedarme' }
        : playing
          ? { title: '¿Salir de la partida?', message: 'Puedes volver con el código y seguir con tus puntos.', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando' }
          : { title: '¿Salir de la sala?', message: you.isHost && room.players.length > 1 ? 'Otra persona pasará a mandar en la sala.' : 'Podrás volver con el código.', confirmLabel: 'Salir', cancelLabel: 'Quedarme' };
    if (rc.updating) {
      q.title = '¿Salir ahora?';
      q.message = `El juego se está actualizando y vuelve en un momento. ${room.mode === 'quick' ? 'Si sales, quedarás en el último puesto y perderás trofeos.' : 'Tu sitio está guardado.'}`;
      q.cancelLabel = 'Esperar';
    }
    if (!await confirmDialog({ ...q, danger: true })) return false;
    leaving = true;
    await rc.leaveRoom().catch(() => {});
    clearMemo(code);
    return true;
  });
  ctx.keys({ Escape: () => { if (kind === 'lobby' || kind === 'game') env.exit(); else return false; } });

  /* ================================================================ */
  /* arranque                                                          */
  /* ================================================================ */
  if (rc.snapshot?.room.code === code && rc.connected) onRoom(rc.snapshot, null);
  else acquire();

  return {
    el: root,
    onShow() { shown = true; screen?.onShow?.(); },
    destroy() { dropScreen(); },
  };
}
