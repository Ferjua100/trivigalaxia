// TriviGalaxia — LA SALA DEL TORNEO, para quien juega · #/torneo/:code   (pantalla completa, docs/TORNEO.md §12.2)
//
// Consigue el sitio (entra, o vuelve al que ya tenía) y pinta lo que toque según `tour.phase`, lo tuyo (`you`) y tu duelo, que es una sala de
// room-client.js (`room.mode === 'duel'`). Las pantallas, en torneo-sala/. Aquí están también los avisos (lleno, cerrado, en otra pantalla…), la
// vuelta tras un corte y salir con confirmación.
// Todas las pantallas tienen la misma forma: Pantalla(env, extra?) → { el, update(), onShow?(), destroy?() }, y se traen al entrar y no a mitad: si el
// juego se actualiza durante un torneo, no se mezclan versiones (§9.1.6).
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, IconButton, NewVersion, confirmDialog, toast } from '/js/ui/index.js';
import { icon, createMascot } from '/js/art/index.js';
import { audio } from '/js/audio/engine.js';
import { prefs } from '/js/core/store.js';
import { ws } from '/js/core/ws.js';
import { offReason } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { tournaments } from '/js/online/tournament-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { soloHoja, useScenes } from '/js/ui/torneo/escenas.js';
import { ROOM } from '/shared/constants.js';
import { C2S, TIMINGS, TOURNAMENT_MODE } from '/shared/torneo/online.js';
import { UPDATING, cleanCode } from '/js/views/sala/comun.js';
import { Overlay } from './torneo-sala/avisos.js';
import { miDuelo } from './torneo-sala/comun.js';
import { DuelScreen } from './torneo-sala/duelo.js';
import { LobbyScreen } from './torneo-sala/espera.js';
import { CeremonyScreen, EndScreen } from './torneo-sala/fin.js';
import { TeamsScreen, miEquipo } from './torneo-sala/galaxia.js';
import { GuessScreen, ResultScreen, StandScreen, rumbosText } from './torneo-sala/grada.js';
import { CupScreen, DrawScreen, FansScreen, FinalIntroScreen, IntroScreen, PickScreen, VersusScreen, WatchScreen } from './torneo-sala/momentos.js';

export const CSS = ['/css/game.css', '/css/views/sala.css', '/css/emotes-sala.css', '/css/views/torneo-piezas.css', '/css/views/torneo.css'];
const NAME_KEY = 'tg:online:guest-name', ADULT = 'Pide a un adulto que lo active en la Zona de adultos.', RESTING = 'Los torneos con amigos están descansando.';
const IN_QUESTION = ['question', 'reveal', 'scoreboard'], RESULT_MS = TIMINGS.resultMs ?? 5000, BACK_MS = 3000;
const guestName = () => { try { return sessionStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };

export default async function view(ctx) {
  await Promise.all([useScenes(), ...CSS.map((path) => useCss(path))]);      // en este orden: la hoja del torneo manda sobre las piezas
  soloHoja('/css/views/torneo.css');
  const code = cleanCode(ctx.params.code), guest = !ctx.session.authed || ctx.session.mocked, HOME = guest ? '/unirse' : '/online';
  ctx.setTitle(TOURNAMENT_MODE.name);
  const banner = h('div.sala-banner', { role: 'status', hidden: true }), host = h('div.tor-sala__sitio'), said = h('p.sr-only', { aria: { live: 'polite' } });
  const root = h('section.view--full.sala-root.tor-sala', banner, host, said);
  if (code.length !== ROOM.codeLength) { queueMicrotask(() => ctx.navigate('/unirse', { replace: true })); return root; }

  const to = tournaments;
  let screen = null, kind = null, shown = false;           // kind: 'notice' | 'loading' | la clave de la pantalla de `want()`
  let leaving = false, acquiring = false, lost = null, retry = false, lumi = null, came = false;
  let result = null, resultTimer = 0, doneN = null, last = null;           // last: lo que se vio del último duelo, para contarlo al acabar
  let touched = null, watch = null, back = false;
  const go = (path, opts) => { leaving = true; return ctx.navigate(path, opts); };
  const env = {
    ctx, to, rc, code, guest, planets: new Map(), go, exit: () => ctx.navigate(HOME),
    live(text) { if (text) { said.textContent = ''; setTimeout(() => { said.textContent = text; }, 60); } },
    block(on) { host.inert = on; },
    sound: null,
  };
  const over = Overlay(env); root.append(over.el);
  // el color de los planetas; sin cuenta no se puede pedir, y salen con su emoji
  if (!guest) ctx.api.get('/packs', { signal: ctx.signal }).then(({ packs = [] }) => { for (const pack of packs) env.planets.set(pack.id, pack); }, () => {});

  /* ---------- en clase, los aparatos empiezan en silencio: suena la pizarra (§14) ---------- */
  let hushed = false;
  const volumes = (on) => { audio.setVolume('sfx', on && prefs.get('sfxOn') ? prefs.get('sfxVolume') : 0); audio.setVolume('music', on && prefs.get('musicOn') ? prefs.get('musicVolume') : 0); };
  function SoundButton() {
    const b = IconButton({ icon: hushed ? 'sonido-off' : 'sonido-on', label: hushed ? 'Poner el sonido' : 'Quitar el sonido', size: 'sm', round: true, variant: 'secondary', sound: false, dataset: { act: 'sonido' }, onClick: () => { hushed = !hushed; volumes(!hushed); const next = SoundButton(); b.replaceWith(next); next.focus(); } });
    return b;
  }

  /* ================================================================ */
  /* pantallas                                                         */
  /* ================================================================ */
  function drop(opts) { try { screen?.destroy?.(opts); } catch (e) { console.error('[Torneo]', e); } screen = null; lumi?.destroy(); lumi = null; }
  const duelRoom = () => (rc.room?.mode === 'duel' && rc.room.tournament === code ? rc.room : null);

  /** Qué toca: [clave, cómo se hace]. Con la misma clave, la pantalla solo se pone al día. */
  function want() {
    const { tour, you } = to, room = duelRoom(), mine = miDuelo(env), asking = room && IN_QUESTION.includes(room.phase), final = tour.step?.kind === 'final';
    const duel = room && [`duel|${room.code}`, () => DuelScreen(env)], showing = result && [`result|${result.done.id}`, () => ResultScreen(env, result)];
    const stand = ['stand', () => StandScreen(env)];
    switch (tour.phase) {
      case 'lobby': return ['lobby', () => LobbyScreen(env)];
      case 'intro': return ['intro', () => IntroScreen(env)];
      case 'draw': return ['draw', () => DrawScreen(env)];
      case 'vs': return mine ? [`vs|${mine.duel.id}`, () => VersusScreen(env)] : final ? ['gran', () => FinalIntroScreen(env)] : stand;
      case 'pick': return you.pickFrom ? ['pick', () => PickScreen(env)] : stand;
      case 'duels': {
        if (asking) return duel;
        if (showing) return showing;
        if (!mine || mine.duel.over || you.done.some(({ id }) => id === mine.duel.id)) return stand;
        // entre la última corrección y su resultado no se mueve nada
        return last?.id === mine.duel.id && String(kind).startsWith('duel|') ? [kind] : [`vs|${mine.duel.id}`, () => VersusScreen(env)];
      }
      case 'recap': return showing ?? ['guess', () => GuessScreen(env)];
      case 'cups': return ['cups', () => CupScreen(env)];
      case 'fans': return ['fans', () => FansScreen(env)];
      case 'final':
        if (asking) return duel;
        if (room?.phase === 'countdown') return mine ? ['vs|gf', () => VersusScreen(env)] : ['gran', () => FinalIntroScreen(env)];
        return String(kind).startsWith('duel|') ? [kind] : ['watch', () => WatchScreen(env, { room: watch })];
      case 'teams': return miEquipo(env) ? ['teams', () => TeamsScreen(env)] : ['watch', () => WatchScreen(env)];
      case 'galaxy':
        // en un desempate que no es suyo, mira con su propia sala
        if (asking) return room.duel.tie && !room.duel.tie.who.includes(rc.snapshot.you.id) ? ['watch', () => WatchScreen(env, { room })] : duel;
        // al cerrarse la sala se queda lo que hubiera, con «¡Y ya está!»
        if (room?.phase !== 'countdown' && (kind === 'watch' || String(kind).startsWith('duel|'))) return [kind];
        return you.duel && miEquipo(env) && room?.phase !== 'finished' ? ['teams', () => TeamsScreen(env)] : ['watch', () => WatchScreen(env, { room: room ?? watch })];
      case 'ceremony': return ['ceremony', () => CeremonyScreen(env)];
      default: return ['finished', () => EndScreen(env)];
    }
  }

  function paint() {
    if (leaving || !to.tour) return;
    const [next, make] = want();
    if (next === kind) screen.update();
    else {
      const old = String(kind), over = old.startsWith('duel|');
      drop({ over });
      kind = next; retry = false; came = true;
      screen = make();
      root.dataset.screen = next.split('|')[0];
      mount(host, screen.el); host.scrollTop = 0; scrollTo(0, 0);
      if (kind === 'lobby' && to.tour.kind === 'class' || kind === 'stand' && !to.you.done.length && to.tour.kind === 'class') screen.el.querySelector('.tor-barra')?.append(SoundButton());
      ctx.music.play(next.startsWith('duel') || next.startsWith('vs') ? 'juego' : 'menu');
      ctx.fx?.starfield?.setIntensity?.(next.startsWith('duel') ? 0.4 : 1);
      if (shown) show();
    }
    over.update();
  }
  /** El foco, al título de la fase (§14): sin robárselo a un aviso ni a quien escribe. */
  function show() {
    screen?.onShow?.();
    if (over.el.hidden && !document.querySelector('.modal') && !String(kind).startsWith('duel|')) host.querySelector('h1[tabindex]')?.focus({ preventScroll: true });
  }
  function loading(text = 'Entrando en el torneo…') { drop(); kind = 'loading'; retry = false; delete root.dataset.screen; mount(host, h('p.tor-cargando', { role: 'status' }, text)); }
  function notice({ mood = 'sad-soft', title, text = null, actions = [home()], iconName = null }) {
    drop(); kind = 'notice'; retry = false; delete root.dataset.screen; over.update();
    lumi = createMascot({ size: 160, mood });
    mount(host, h('div.sala-notice', { role: 'alert' }, h('div.sala-notice__lumi', lumi.el), h('h1.sala-notice__title', { tabindex: -1 }, iconName ? icon(iconName, { size: 34 }) : null, title), text ? h('p.sala-notice__text', text) : null, h('div.sala-notice__actions', actions)));
    host.querySelector('h1').focus({ preventScroll: true });
    ctx.setTitle(title.replace(/[¡!¿?]/g, ''));
  }
  const home = (label = guest ? 'Volver' : 'Ir al centro online') => Button({ label, icon: guest ? 'flecha-atras' : 'online', variant: 'secondary', size: 'lg', sound: 'back', dataset: { act: 'inicio' }, onClick: () => go(HOME) });
  const other = () => Button({ label: 'Probar otro código', icon: 'sala', size: 'lg', onClick: () => go('/unirse') });
  const again = (label = 'Volver a entrar') => Button({ label, icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => acquire() });
  const here = () => Button({ label: 'Seguir aquí', icon: 'jugar', size: 'lg', dataset: { act: 'seguir-aqui' }, onClick: () => acquire({ take: true }) });
  const elsewhere = (title) => notice({ mood: 'surprised', title, text: 'Tu sitio en el torneo sigue guardado.', actions: [home('Salir'), here()] });

  /* ================================================================ */
  /* lo que dice el servidor                                           */
  /* ================================================================ */
  function onState(state) {
    if (leaving) return;
    if (!state) { seatLost(); return; }
    const { tour, you } = state;
    if (tour.code !== code) { go('/torneo/:code', { params: { code: tour.code }, replace: true }); return; }
    if (you.role === 'host') { go('/clase/torneo/:code', { params: { code }, replace: true }); return; }
    if (tour.kind === 'class' && !came && !hushed) { hushed = true; volumes(false); }
    lost = null;
    if (['lobby', 'intro'].includes(tour.phase)) { doneN = null; result = null; }
    // un duelo más en la lista: acaba de terminar el mío
    const done = you.done.at(-1);
    if (doneN !== null && you.done.length > doneN && done.id !== 'gf') {
      const seen = last?.id === done.id ? last : null;
      result = { done, marks: seen?.marks ?? null, learned: seen?.learned ?? null, rumbos: seen?.rounds && done.special === 'dos-rumbos' ? rumbosText(env, seen.rounds, seen.me) : null };
      clearTimeout(resultTimer); resultTimer = setTimeout(() => { result = null; paint(); }, RESULT_MS);
    }
    if (!['duels', 'recap'].includes(tour.phase)) result = null;
    doneN = you.done.length;
    paint(); welcome();
    ctx.setTitle(TOURNAMENT_MODE.name);
  }
  function onRoom(snap) {
    const room = duelRoom();
    if (room && to.you) {
      const { round, duel } = room, me = snap.you.id;
      if (last?.code !== room.code) last = { id: duel.id, code: room.code, me, marks: [], rounds: [], learned: null };
      last.marks = duel.marks[me] ?? last.marks;
      if (round?.correctAnswer !== undefined && room.phase !== 'question') {
        last.rounds[round.index] = { owner: duel.owners?.[round.index] ?? null, pack: round.question.packId, lit: last.marks[round.index] === 1 };
        if (round.explanation && !last.marks[round.index]) last.learned = round.explanation;
      }
    }
    if (to.tour && !['notice', 'loading'].includes(kind)) { paint(); welcome(); }
  }
  function seatLost() {
    const why = lost; lost = null;
    if (why === 'replaced') { elsewhere('Está abierto en otro sitio'); return; }
    if (why === 'kicked') { notice({ title: 'Has salido del torneo', text: 'Quien manda en el torneo te ha sacado. ¡Hay muchas más partidas!' }); return; }
    if (why === 'not_allowed') { notice({ iconName: 'adultos', title: 'El juego online está apagado', text: 'Un adulto lo ha cambiado en la Zona de adultos.' }); return; }
    if (kind === 'finished') return;                                          // se cierra, pero lo que te llevas se sigue viendo
    if (why === 'mode_off') { notice({ mood: 'sleep', title: RESTING, text: 'Este se ha cerrado. ¡Hay más juegos!' }); return; }
    if (why === 'left') { loading('Un momento…'); ctx.timeout(() => { if (!leaving && !ctx.leaving && !to.tour) go(HOME, { replace: true }); }, 700); return; }      // salió desde otra pestaña
    if (why) { notice({ title: 'El torneo se ha cerrado', text: why === 'host_left' ? 'Quien lo llevaba se ha ido.' : 'Llevaba mucho rato sin que nadie jugara.' }); return; }
    acquire();
  }

  /* ================================================================ */
  /* conseguir el sitio                                                */
  /* ================================================================ */
  async function acquire({ take = false } = {}) {
    if (acquiring || leaving) return;
    if (guest && !rc.hasGuestToken() && !guestName()) { go('/unirse/:code', { params: { code }, replace: true }); return; }
    acquiring = true;
    loading();
    try {
      const { room } = await to.connect({ guest: true });
      if (leaving) return;
      if (room && room.code === code) {
        if (!room.here && !take) elsewhere('Ya estás jugando en otra pantalla');
        else if (to.tour?.code === code) onState({ tour: to.tour, you: to.you }); else { kind = 'loading'; await to.resume(); }
      } else await to.join(code, guest ? guestName() || undefined : undefined);
    } catch (e) { if (!leaving) joinFailed(e); } finally { acquiring = false; }
  }
  function joinFailed(e) {
    if (offReason(e) || e.code === 'mode_off') { notice({ mood: 'sleep', title: RESTING, text: e.message }); return; }
    switch (e.code) {
      case 'client_outdated': drop(); kind = 'notice'; mount(host, NewVersion({ text: 'Recarga la página para seguir jugando. Tu sitio está guardado.' })); break;
      case 'room_not_found': notice({ mood: 'think', title: 'Este torneo ya no existe', text: 'Puede que haya terminado o que el código no esté bien escrito.', actions: [home(), other()] }); break;
      case 'room_full': notice({ title: 'El torneo está lleno', text: 'Ya no cabe nadie más. ¡Pide que te avisen para el siguiente!', actions: [home(), again('Probar otra vez')] }); break;
      case 'game_in_progress': notice({ mood: 'think', title: 'El torneo ya ha empezado', text: 'Cuando termine podrás entrar en el siguiente.', actions: [home(), again('Probar otra vez')] }); break;
      case 'room_locked': notice({ mood: 'think', iconName: 'candado', title: 'La entrada está cerrada', text: e.message, actions: [home(), other()] }); break;
      case 'banned': notice({ title: 'No puedes entrar en este torneo', text: 'Quien manda te ha sacado antes. ¡Hay muchas más partidas!' }); break;
      case 'already_in_room': notice({ mood: 'think', title: 'Ya estás en otra partida', text: 'Termínala o sal de ella antes de entrar en esta.', actions: [home('Salir'), e.details?.code ? Button({ label: 'Volver a mi partida', icon: 'jugar', size: 'lg', onClick: () => go(...roomTarget(e.details)) }) : null].filter(Boolean) }); break;
      case 'online_off': case 'online_private_only': notice({ iconName: 'adultos', title: 'Ahora no puedes jugar online', text: ADULT }); break;
      case 'guests_not_allowed': case 'bad_name': case 'name_taken': case 'unauthorized': go('/unirse/:code', { params: { code }, replace: true }); break;
      case 'server_restarting': notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y entrarás sin hacer nada.', actions: [home('Salir')] }); retry = true; break;
      default:
        notice({ mood: 'think', iconName: e.isNetwork ? 'sin-conexion' : null, title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido entrar', text: e.isNetwork ? 'Comprueba el wifi. Tu sitio te espera.' : e.message ?? 'Prueba otra vez en un momento.', actions: [home(), again('Reintentar')] });
        retry = !!e.isNetwork;
    }
  }

  /* ================================================================ */
  /* cortes y actualizaciones                                          */
  /* ================================================================ */
  let hideTimer = 0;
  const playing = () => /^(duel|vs)\|/.test(String(kind));
  const say = (cls, ...text) => { clearTimeout(hideTimer); banner.hidden = false; banner.className = `sala-banner ${cls}`; mount(banner, cls === 'is-ok' ? icon('check', { size: 22 }) : h('span.sala-banner__spin', { aria: { hidden: 'true' } }), h('span', text)); };
  const quiet = () => { clearTimeout(hideTimer); banner.hidden = true; };
  /** Al volver: en cuanto se sabe dónde está cada cosa. */
  function welcome() {
    if (!back || ws.status !== 'open' || kind === 'loading' || kind === 'notice') return;
    const room = duelRoom(), seated = to.you?.duel, asking = room && IN_QUESTION.includes(room.phase);
    if (seated && to.tour.phase === 'duels' && !room) return;                 // falta por llegar el duelo
    back = false;
    say('is-ok', h('b', asking ? '¡Aquí estabas!' : '¡Conectado otra vez!'), asking ? ` Seguimos por la pregunta ${Math.min(room.round.index, room.duel.questions - 1) + 1}.` : '');
    hideTimer = setTimeout(quiet, BACK_MS);
  }
  function onUpdating(info) {
    if (leaving) return;
    if (!info) { quiet(); if (kind === 'notice' || kind === 'loading') return; back = true; welcome(); return; }
    screen?.hold?.();
    say('is-warn is-long', h('b', `${UPDATING.title}. `), UPDATING.text);
    hideTimer = setTimeout(() => { say('is-warn is-long', h('b', `${UPDATING.title}. `), UPDATING.slow); }, UPDATING.slowMs);
  }
  function onStatus(status, prev, info) {
    if (status === 'open' && retry && kind === 'notice') { quiet(); acquire(); return; }
    if (rc.updating && status !== 'closed') return;
    if (status === 'reconnecting' || (status === 'connecting' && prev === 'reconnecting')) {
      if (kind === 'notice') return;
      back = true;
      say('is-warn', h('b', playing() ? 'Volviendo a tu duelo…' : 'Volviendo al torneo…'), ' Tu sitio te espera.');
    } else if (status === 'closed') {
      quiet();
      if (leaving || info?.code === 4002 || info?.code === 1000 || kind === 'finished') return;
      notice({ mood: 'think', iconName: 'sin-conexion', title: 'Se ha cortado la conexión', text: 'Vuelve a intentarlo: tu sitio en el torneo sigue guardado.', actions: [home('Salir'), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { try { await rc.reconnect(); } catch { /* lo cuenta acquire */ } await acquire(); } })] });
    }
  }

  /* ---------- el primer toque en cada pregunta: hay alguien (§8.1) ---------- */
  function touch() {
    const room = duelRoom();
    if (room?.phase !== 'question' || !room.round || to.you?.status === 'idle') return;
    const key = `${room.code}|${room.round.index}`;
    if (key !== touched && ws.send(C2S.here, {}, { queue: false })) touched = key;
  }

  const offs = [
    to.on('state', onState), to.on('people', () => { if (to.tour && !['notice', 'loading'].includes(kind)) paint(); }), to.on('session', (msg) => { if (msg.room?.code === code && !msg.room.here && to.tour == null && kind !== 'notice' && !acquiring) elsewhere('Ya estás jugando en otra pantalla'); }),
    to.on('left', (msg) => { if (msg.code === code) lost = msg.reason; }), to.on('kicked', (msg) => { if (msg.code === code) lost = 'kicked'; }),
    to.on('closed', (msg) => { if (msg.code !== code) return; if (msg.reason === 'private' && msg.next?.code) { go('/sala/:code', { params: { code: msg.next.code }, replace: true }); return; } lost = msg.reason; }),
    to.on('pulse', (msg) => screen?.onPulse?.(msg)), to.on('moment', (msg) => screen?.onMoment?.(msg)), to.on('cheers', (msg) => screen?.onCheers?.(msg)),
    to.on('watch', (msg) => { watch = msg.room; screen?.onWatch?.(msg.room); }),
    rc.on('room', onRoom), rc.on('status', onStatus), rc.on('updating', onUpdating),
    rc.on('emote', (msg) => screen?.onEmote?.(msg)), rc.on('answered', (msg) => screen?.onAnswered?.(msg)),
    rc.on('error', (msg) => { if (msg.code === 'rate_limited' && msg.re === 'emote') toast.info('¡Cuántos emoticonos! Espera un poquito.', { id: 'sala-emotes' }); }),
  ];
  for (const type of ['pointerdown', 'keydown']) root.addEventListener(type, touch, { capture: true, passive: true });
  ctx.onCleanup(() => {
    offs.forEach((off) => off()); clearTimeout(hideTimer); clearTimeout(resultTimer);
    if (hushed) volumes(true);
    ctx.fx?.starfield?.setIntensity?.(1);
  });

  /* ================================================================ */
  /* salir                                                             */
  /* ================================================================ */
  ctx.setLeaveGuard(async () => {
    const { tour } = to;
    if (leaving || kind === 'notice' || kind === 'loading' || !tour || tour.code !== code) return true;
    if (rc.status === 'closed' && rc.closeInfo?.code === 4002) return true;
    if (tour.phase !== 'finished') {
      const back = tour.phase === 'lobby' || tour.kind === 'class' ? 'Podrás volver a entrar con el mismo código.' : 'Tu sitio se guarda: puedes volver con el código.';
      if (!await confirmDialog({ title: '¿Salir del torneo?', message: rc.updating ? `El juego se está actualizando y vuelve en un momento. ${back}` : back, confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', danger: true })) return false;
    }
    leaving = true;
    await to.leave().catch(() => {});
    return true;
  });
  const key = (name) => () => (over.el.hidden && screen?.keys?.[name] ? screen.keys[name]() : false);
  ctx.keys({ Escape: () => { if (['notice', 'loading'].includes(kind)) return false; env.exit(); return true; }, 1: key('1'), 2: key('2'), 3: key('3') });

  if (to.tour?.code === code && ws.status === 'open') onState({ tour: to.tour, you: to.you }); else acquire();
  return { el: root, onShow() { shown = true; if (screen) show(); }, destroy() { drop(); over.destroy(); } };
}
