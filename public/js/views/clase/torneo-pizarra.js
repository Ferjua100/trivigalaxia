// TriviGalaxia — LA PIZARRA DEL TORNEO y el mando del profe · #/clase/torneo/:code   (pantalla completa, docs/TORNEO.md §12.3)
//
// El profe no juega: recibe `to_people`, `to_state` (con you.role 'host'), `to_pulse`, `to_moment` y, en la Gran Final, `to_watch`, y manda con
// `to_host`. Aquí: conseguir el sitio (recarga, otra pestaña), qué pantalla toca, los mandos, la voz, la pausa, la reconexión y los avisos finales.
//   clase/torneo/crear.js     la pestaña de crear y «Cambiar el torneo»        espera.js   la sala de espera
//   rondas.js  copas.js       cómo va, carta, duelos, cielo · reparto, cuadro  final.js    presentación y Gran Final
//   galaxia.js                los equipos y las preguntas de la Copa Galaxia   ceremonia.js  escenas, foto final y final
//   barra.js                  los mandos
// Los sorteos, las reglas y la ceremonia salen de ui/torneo/escenas.js con size: 'pizarra'.
import { h, mount, fx, animate, useCss } from '/js/core/dom.js';
import { prefs } from '/js/core/store.js';
import { audio } from '/js/audio/engine.js';
import { Button, LoadingScreen, confirmDialog, isOutdated, reloadGame, toast } from '/js/ui/index.js';
import { createMascot, icon } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { tournaments } from '/js/online/tournament-client.js';
import { soloHoja, useScenes } from '/js/ui/torneo/escenas.js';
import { ROOM } from '/shared/constants.js';
import { TIMINGS } from '/shared/torneo/online.js';
import { UPDATING, backText } from '../sala/comun.js';
import { Barra, suena } from './torneo/barra.js';
import { Espera } from './torneo/espera.js';
import { silencioEl } from '/js/art/torneo/rondas.js';
import { Carta, Cielo, ComoVa, Ronda } from './torneo/rondas.js';
import { Cuadro, Fans, Reparto } from './torneo/copas.js';
import { GranFinal, Presenta } from './torneo/final.js';
import { CopaGalaxia, Equipos } from './torneo/galaxia.js';
import { Ceremonia, Fin } from './torneo/ceremonia.js';
import { conAspecto } from './torneo/comun.js';
import { opcionesDe } from './torneo/crear.js';

const HOST_GRACE_MIN = TIMINGS.hostGoneMs / 60_000, TICK_MS = 200, FEW_DUELS = 2;
const cleanCode = (text) => [...String(text ?? '').toUpperCase()].filter((letter) => ROOM.codeAlphabet.includes(letter)).join('').slice(0, ROOM.codeLength);
const useBoard = () => Promise.all([useScenes(), ...['/css/views/clase.css', '/css/views/torneo-pizarra.css'].map(useCss)]).then(() => soloHoja('/css/views/torneo-pizarra.css'));
const MUSIC = { lobby: 'menu', intro: 'menu', final: 'jefe', galaxy: 'jefe', ceremony: 'victoria', finished: 'menu' };

/** `client`: tournaments, o uno de mentira con lo mismo (public/dev/torneo-guion.js). */
export function Pizarra(ctx, client = tournaments) {
  const code = cleanCode(ctx.params.code), html = document.documentElement;
  ctx.setTitle(`Torneo ${code}`);
  if (!ctx.session.authed || ctx.session.mocked) { queueMicrotask(() => ctx.navigate('/unirse/:code', { params: { code }, replace: true })); return h('section.view--full'); }
  if (code.length !== ROOM.codeLength) { queueMicrotask(() => ctx.navigate('/clase', { query: { tab: 'torneo' }, replace: true })); return h('section.view--full'); }

  const host = h('div.tor-pizarra__sitio'), cover = h('div.tor-capa'), banner = h('div.clase-banner', { role: 'status', aria: { live: 'polite' } }), say = h('p.sr-only', { role: 'status', aria: { live: 'polite' } });
  const root = h('section.view--full.tor-pizarra', { tabindex: '-1' }, host, cover, banner, say);
  cover.hidden = true; banner.hidden = true;
  html.classList.add('es-pizarra-torneo'); ctx.onCleanup(() => html.classList.remove('es-pizarra-torneo'));

  let screen = null, key = null, ticks = [], lost = null, leaving = false, acquiring = false, retryOnOpen = false, lumi = null, live = null;

  /* ================================================================ */
  /* lo que ven las pantallas                                          */
  /* ================================================================ */
  const env = {
    ctx, root, code, memo: {}, watched: null,
    get tour() { return client.tour; }, get you() { return client.you; }, get people() { return client.people ?? []; },
    person: (id) => client.person(id), toLocal: (ms) => client.toLocal(ms), leftOf: (ms) => client.left(ms),
    left: () => (client.tour?.paused || !client.tour?.phaseEndsAt ? null : client.left(client.tour.phaseEndsAt)),
    total: () => { const { phaseStartedAt, phaseEndsAt } = client.tour; return phaseEndsAt === null ? 0 : phaseEndsAt - phaseStartedAt; },
    tick(fn) { ticks.push(fn); },
    async act(action, data) {
      try { return await client.act(action, data); } catch (e) { if (!leaving) toast.error(e.message, { id: 'torneo-pizarra' }); return null; }
    },
    host: (what, data) => env.act('host', { do: what, ...data }),
    togglePause: () => env.host(env.tour.paused ? 'resume' : 'pause'),
    toggleSound() {
      const on = !suena();
      prefs.set({ sfxOn: on, musicOn: on });
      if (!on) ctx.tts.cancel();
      bar.update();
    },
    read, readAgain, fullscreen, openPeople: () => bar.openPeople(),
    async exit() { if (await confirmDialog({ title: '¿Cerrar el torneo?', message: 'Se cierra para toda la clase. Si solo queréis parar un momento, usa la pausa.', confirmLabel: 'Cerrar', cancelLabel: 'Seguir', danger: true })) env.finish(); },
    async finish() { leaving = true; await client.leave().catch(() => {}); ctx.navigate('/clase', { query: { tab: 'torneo' }, replace: true }); },
  };
  const bar = Barra(env);
  root.append(bar.el); bar.setHidden(true);

  /* ================================================================ */
  /* la voz                                                            */
  /* ================================================================ */
  let reading = 0, readTimer = 0;
  /** Lee las frases una a una. Sin voz (o si el navegador no avisa al acabar), pasa a la siguiente por tiempo. */
  function read(lines, { onLine = null, onEnd = null } = {}) {
    const turn = ++reading;
    clearTimeout(readTimer);
    say.textContent = lines.join(' ');
    const next = (i) => {
      if (turn !== reading) return;
      clearTimeout(readTimer);
      if (i >= lines.length) { onEnd?.(); return; }
      onLine?.(i);
      const words = lines[i].split(/\s+/).length, spoken = suena() && ctx.tts.speak(lines[i], { force: true, interrupt: i === 0, onEnd: () => next(i + 1) });
      readTimer = setTimeout(() => next(i + 1), spoken ? 4000 + words * 800 : 1600 + words * 260);
    };
    next(0);
  }
  function hushVoice() { reading += 1; clearTimeout(readTimer); ctx.tts.cancel(); }
  function readAgain() { if (!suena()) { toast.info('El sonido está quitado. Ponlo en la barra.', { id: 'torneo-voz' }); return; } if (screen?.again) screen.again(); else if (screen?.lee) read(screen.lee()); }
  ctx.onCleanup(hushVoice);

  /* ================================================================ */
  /* qué pantalla toca                                                 */
  /* ================================================================ */
  /** Duelos en marcha: de lo último que se ha sabido, el estado o el pulso. */
  function running() {
    const now = client.tour.duels.filter((duel) => !duel.over).length;
    return live === null ? now : Math.min(now, live);
  }
  function wanted() {
    const { phase, step, sky, scene, leg } = client.tour, round = step ? `${leg.n}:${step.kind}:${step.name ?? step.n}` : '';
    if (phase === 'lobby') return ['lobby', Espera];
    if (phase === 'intro') return [`intro:${leg.n}`, ComoVa];
    if (phase === 'draw') return [`draw:${round}`, Carta];
    if (phase === 'cups') return ['cups', Reparto];
    if (phase === 'fans') return ['fans', Fans];
    if (phase === 'final') return ['final', GranFinal];
    if (phase === 'finished') return [`finished:${leg.n}`, Fin];
    if (phase === 'ceremony') return [`ceremony:${scene?.i}:${scene?.page}`, scene ? Ceremonia : null];
    if (phase === 'teams') return [`teams:${leg.n}`, Equipos];         // antes que la final: `step` sigue siendo el suyo
    if (phase === 'galaxy') return [`galaxy:${leg.n}`, CopaGalaxia];
    if (step.kind === 'final') return ['presenta', Presenta];
    // con pocos duelos en marcha, el cielo: así no se ve quién falta por acabar
    if ((phase === 'duels' && running() <= FEW_DUELS) || (phase === 'recap' && step.kind === 'league')) return [`sky:${round}:${sky.points.length}`, Cielo];
    return step.kind === 'cup' ? [`cup:${round}:${phase === 'recap'}`, Cuadro] : [`round:${round}`, Ronda];
  }
  function drop() {
    try { screen?.destroy?.(); } catch (e) { console.error('[torneo]', e); }
    screen = null; key = null; ticks = [];
    lumi?.destroy(); lumi = null;
  }
  function paint() {
    const [next, Screen] = wanted(), { phase } = client.tour;
    root.dataset.phase = phase;
    if (next === key) screen?.update();
    else if (Screen) {
      const first = key === null, focused = document.activeElement === document.body || root.contains(document.activeElement) && !bar.el.contains(document.activeElement);
      drop(); key = next; screen = Screen(env);
      mount(host, screen.el);
      if (!first) animate(screen.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
      if (focused) (screen.el.querySelector('h1[tabindex]') ?? root).focus({ preventScroll: true });
      ctx.fx.starfield?.setIntensity?.(['lobby', 'intro', 'finished'].includes(phase) ? 1 : 0.5);
    }
    bar.setHidden(phase === 'lobby' || phase === 'finished');
    bar.update();
    ctx.setTitle(`${client.tour.title ? `Torneo de ${client.tour.title}` : 'Torneo de clase'} · ${code}`);
  }
  ctx.interval(() => {
    if (!screen || !client.tour) return;
    const left = env.left();
    if (client.tour.paused) return;
    for (const fn of ticks) fn(left);
  }, TICK_MS);

  /* ================================================================ */
  /* pausa, silencio y vuelta                                          */
  /* ================================================================ */
  let covered = null;
  function paintCover() {
    const { paused, restart } = client.tour, now = paused ? JSON.stringify([paused.by, restart?.back, restart?.expected]) : null;
    if (now === covered) return;
    const was = covered; covered = now;
    cover.hidden = !paused;
    audio.hush(!paused ? 1 : paused.by === 'hush' ? 0 : 0.12);
    if (!paused) { cover.replaceChildren(); (host.querySelector('h1[tabindex]') ?? root).focus({ preventScroll: true }); return; }
    const [art, title, text] = { host: ['pausa', 'Pausa', 'Seguimos en un momento.'], hush: [null, 'Silencio en la nave.', 'Seguimos en un momento.'], restart: ['recargar', '¡Ya estamos de vuelta!', restart ? `${backText(restart)}.` : 'Seguimos donde estabais.'] }[paused.by];
    hushVoice();
    cover.dataset.by = paused.by;
    const go = Button({ label: 'Seguir', icon: 'jugar', size: 'xl', shine: true, dataset: { act: 'seguir' }, onClick: () => env.host('resume') });
    cover.replaceChildren(h('span.tor-capa__dibujo', paused.by === 'hush' ? silencioEl() : icon(art, { size: null })), h('h2', title), h('p', { role: 'status' }, text), go);
    if (was === null) { fx.popIn(cover.firstChild); go.focus({ preventScroll: true }); }
  }

  /* ================================================================ */
  /* conseguir el sitio                                                */
  /* ================================================================ */
  function loading() { drop(); bar.setHidden(true); cover.hidden = true; retryOnOpen = false; mount(host, h('div.tor-pizarra__centro', LoadingScreen({ title: 'Abriendo el torneo…', inline: true, guide: 'lumi' }))); }
  function notice({ mood = 'think', title, text, actions = [] }) {
    drop(); hushVoice(); retryOnOpen = false; covered = null; cover.hidden = true; bar.setHidden(true); audio.hush(1);
    lumi = createMascot({ size: 170, mood });
    const el = h('div.clase-notice', { role: 'alert' }, h('div.clase-notice__lumi', lumi.el), h('h2.clase-notice__title', title), text ? h('p.clase-notice__text', text) : null, h('div.clase-notice__actions', actions));
    mount(host, h('div.tor-pizarra__centro', el)); fx.popIn(el); el.querySelector('.btn')?.focus();
    ctx.setTitle(title);
  }
  const go = (label, query, iconName = 'clase', variant = 'secondary') => Button({ label, icon: iconName, variant, size: 'lg', dataset: { act: query.tab }, onClick: () => { leaving = true; ctx.navigate('/clase', { query, replace: true }); } });
  const toPanel = (label = 'Ir al Modo clase') => go(label, { tab: 'torneo' }), toReports = () => go('Ver mis informes', { tab: 'informes' }, 'ranking', 'primary');
  const retry = (label) => Button({ label, icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { await rc.reconnect().catch(() => {}); acquiring = false; acquire(); } });

  async function acquire() {
    if (acquiring || leaving) return;
    acquiring = true; loading();
    try {
      const { room } = await client.connect();
      if (leaving) return;
      if (client.tour?.code === code && room?.here !== false) { onState(client, null); return; }
      if (room?.code === code) {
        if (room.role !== 'host') { leaving = true; ctx.navigate('/torneo/:code', { params: { code }, replace: true }); return; }
        await client.resume();
        return;
      }
      if (room?.kind === 'class' && room.role === 'host') {
        notice({ title: 'Tienes abierto otro torneo', text: `Ahora mismo diriges el torneo con código ${room.code}.`, actions: [toPanel(), Button({ label: `Ir al torneo ${room.code}`, icon: 'bandera', size: 'lg', onClick: () => { leaving = true; ctx.navigate('/clase/torneo/:code', { params: { code: room.code }, replace: true }); } })] });
        return;
      }
      // ¿existe y es de otra persona? A entrar a jugar
      const found = await ctx.api.get(`/online/rooms/${code}`, { query: { torneo: 1 }, signal: ctx.signal, retries: 1 }).catch((e) => { if (e.status === 404) return { room: null }; throw e; });
      if (found.room?.joinable) { leaving = true; ctx.navigate('/unirse/:code', { params: { code }, replace: true }); return; }
      notice({ mood: 'sad-soft', title: 'Este torneo ya no está abierto', text: 'Puede que se cerrara o que el código no sea ese. Si se jugó, el informe está en «Mis informes».', actions: [toPanel('Crear un torneo'), toReports()] });
    } catch (e) {
      if (leaving || e.name === 'AbortError') return;
      if (isOutdated(e)) { notice({ title: 'Hay una versión nueva del juego', text: 'Recarga la página para seguir. El torneo os espera.', actions: [toPanel('Salir'), Button({ label: 'Recargar', icon: 'recargar', size: 'lg', onClick: reloadGame })] }); return; }
      if (e.code === 'server_restarting') { notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y el torneo se abrirá solo.', actions: [toPanel('Salir')] }); retryOnOpen = true; return; }
      notice({ title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido abrir el torneo', text: e.isNetwork ? `Comprueba la conexión a internet. El torneo te espera ${HOST_GRACE_MIN} minutos.` : e.message, actions: [toPanel('Salir'), retry('Reintentar')] });
      retryOnOpen = Boolean(e.isNetwork);
    } finally { acquiring = false; }
  }
  const CLOSED = {
    idle: ['El torneo se ha cerrado', 'Llevaba mucho rato sin actividad. Puedes crear otro cuando quieras.'],
    host_left: ['El torneo se ha cerrado', `Has estado fuera más de ${HOST_GRACE_MIN} minutos. Si se llegó a jugar, el informe está guardado.`],
    empty: ['El torneo se ha cerrado', 'No quedaba nadie. Puedes crear otro cuando quieras.'],
    mode_off: ['Los torneos están descansando', 'Se han apagado en el Panel del profe.'],
    server_closing: ['El torneo no ha podido seguir', 'El juego se ha actualizado y no hemos podido recuperarlo. Lo jugado está guardado en el informe.'],
  };
  function onLost() {
    const why = lost; lost = null;
    if (why?.type === 'left' && why.reason === 'replaced') {
      notice({ mood: 'surprised', title: 'El torneo está abierto en otro sitio', text: 'Lo estás dirigiendo desde otra pestaña o desde otro ordenador.', actions: [toPanel('Salir'), Button({ label: 'Seguir aquí', icon: 'pantalla-completa', size: 'lg', dataset: { act: 'aqui' }, onClick: () => client.resume().catch(() => acquire()) })] });
    } else if (why?.type === 'left' && why.reason === 'not_allowed') notice({ title: 'El juego online se ha desactivado', text: 'Se ha cambiado en la Zona de adultos de esta cuenta. El torneo se ha cerrado.', actions: [toPanel()] });
    else if (why?.type === 'left' && why.reason === 'left') { leaving = true; if (!ctx.leaving) ctx.navigate('/clase', { query: { tab: 'torneo' }, replace: true }); }      // si ya va a otra parte (sus informes, un enlace), no se le adelanta
    else if (why) { const [title, text] = CLOSED[why.reason] ?? CLOSED.idle; notice({ title, text, actions: [toPanel('Otro torneo'), toReports()] }); }
    else acquire();
  }

  /* ================================================================ */
  /* lo que llega                                                      */
  /* ================================================================ */
  let phaseSeen = null;
  function onState(state, prev) {
    if (leaving) return;
    if (!state?.tour) { if (prev) onLost(); return; }
    const { tour, you } = state;
    if (tour.code !== code) return;
    if (you.role !== 'host') { leaving = true; ctx.navigate('/torneo/:code', { params: { code }, replace: true }); return; }
    lost = null;
    const phase = `${tour.phase}:${tour.step?.kind}:${tour.step?.n}:${tour.step?.name}`;
    if (phase !== phaseSeen) { phaseSeen = phase; live = null; if (['final', 'teams', 'lobby'].includes(tour.phase)) env.watched = null; if (tour.phase === 'lobby') env.memo = {}; ctx.music.play(MUSIC[tour.phase] ?? 'juego'); }
    paint(); paintCover(); paintBack();
  }
  ctx.onCleanup(client.on('state', onState));
  ctx.onCleanup(client.on('people', () => { if (screen && client.tour) paint(); }));
  ctx.onCleanup(client.on('pulse', (msg) => { if (!screen || client.tour?.phase !== 'duels') return; live = msg.left; paint(); screen.pulse?.(msg); }));
  ctx.onCleanup(client.on('moment', (msg) => screen?.moment?.(msg)));
  ctx.onCleanup(client.on('watch', (msg) => { env.watched = msg; screen?.watch?.(msg); }));
  for (const type of ['left', 'closed']) ctx.onCleanup(client.on(type, (msg) => { if (msg.code === code) lost = { type, reason: msg.reason }; }));

  /* conexión */
  let dropped = false, bannerTimer = 0, waiting = false;
  const band = (tone, title, text = '', ms = 0) => {
    clearTimeout(bannerTimer);
    banner.hidden = false; banner.className = `clase-banner is-${tone}`;
    mount(banner, tone === 'warn' ? h('span.clase-banner__spin', { aria: { hidden: 'true' } }) : icon(tone === 'ok' ? 'check' : 'amigos', { size: 24 }), h('span', h('b', title), text));
    if (ms) bannerTimer = setTimeout(() => { banner.hidden = true; }, ms);
  };
  /** Tras una actualización, fuera de la pausa: cuántos han vuelto. */
  function paintBack() {
    const { restart, paused } = client.tour, on = Boolean(restart && !paused);
    if (on) band('info', 'El juego ya está actualizado.', ` ${backText(restart)}.`); else if (waiting) banner.hidden = true;
    waiting = on;
  }
  ctx.onCleanup(client.on('status', (status, prev, info) => {
    if (status === 'open' && retryOnOpen) { acquire(); return; }
    if (rc.updating && status !== 'closed') return;
    if (status === 'reconnecting') { dropped = true; band('warn', 'Reconectando…', ` El torneo te espera ${HOST_GRACE_MIN} minutos.`); }
    else if (status === 'open' && dropped) { dropped = false; band('ok', '¡Conectado otra vez!', ' El torneo sigue.', 2200); }
    else if (status === 'closed') {
      dropped = false; banner.hidden = true;
      if (leaving || info?.code === 4002 || info?.code === 1000) return;
      notice({ title: 'Se ha cortado la conexión', text: `Vuelve a conectar: el torneo te espera ${HOST_GRACE_MIN} minutos.`, actions: [toPanel('Salir'), retry('Reconectar')] });
    }
  }));
  ctx.onCleanup(rc.on('updating', (info) => {
    if (leaving) return;
    dropped = false;
    if (!info) { if (!waiting) band('ok', '¡Ya estamos otra vez!', '', 2200); return; }
    band('warn', `${UPDATING.title}.`, ` ${UPDATING.text}`);
    bannerTimer = setTimeout(() => band('warn', `${UPDATING.title}.`, ` ${UPDATING.slow}`), UPDATING.slowMs);
  }));
  ctx.onCleanup(() => { clearTimeout(bannerTimer); audio.hush(1); });

  /* ================================================================ */
  /* pantalla completa, teclado y salida                               */
  /* ================================================================ */
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await html.requestFullscreen({ navigationUI: 'hide' }); } catch { toast.info('Este navegador no deja poner la pantalla completa. Prueba con la tecla F11.', { id: 'torneo-fs' }); }
  }
  ctx.onCleanup(() => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
  const onControl = () => { const at = document.activeElement; return Boolean(at && root.contains(at) && at.matches('button, a, input, summary, [role="radio"], [role="switch"]')); };
  const ready = () => Boolean(screen && client.tour), playing = () => ready() && !bar.el.hidden;
  const space = () => { if (onControl()) return false; if (!ready()) return undefined; if (client.tour.paused) env.host('resume'); else if (client.tour.phase === 'lobby') screen.primary(); else if (client.tour.phase === 'intro') env.host('next', { phase: 'intro' }); else if (playing()) env.host('pause'); return undefined; };
  ctx.keys({
    Space: space, Enter: () => { if (onControl()) return false; if (ready() && ['lobby', 'intro'].includes(client.tour.phase)) return space(); return false; },
    ArrowRight: () => { if (playing() && !client.tour.paused && !onControl()) bar.next(); else return false; return undefined; }, PageDown: () => { if (playing() && !client.tour.paused) bar.next(); },
    s: () => { if (playing() && !client.tour.paused) env.host('hush'); }, p: () => { if (playing()) env.togglePause(); }, l: () => { if (ready()) readAgain(); }, a: () => { if (ready()) bar.openPeople(); }, f: fullscreen,
    Tab: () => { bar.show(8000); return false; }, Escape: () => { if (!bar.visible) return false; bar.hide(); return undefined; },
  });
  ctx.setLeaveGuard(async () => {
    if (leaving || !ready() || client.tour.phase === 'finished') { if (!leaving && client.tour?.phase === 'finished') client.leave().catch(() => {}); return true; }
    const ok = await confirmDialog({ title: '¿Salir de la pizarra?', message: 'El torneo se cierra para toda la clase. Si solo queréis parar un momento, usa la pausa.', confirmLabel: 'Cerrar el torneo', cancelLabel: 'Seguir', danger: true });
    if (ok) { leaving = true; await client.leave().catch(() => {}); }
    return ok;
  });

  opcionesDe(ctx).then(({ packs }) => { conAspecto(packs); if (screen && client.tour) screen.update(); }).catch(() => {});       // sin ellos, los planetas salen con el color de siempre
  loading();
  useBoard().then(() => acquire());
  return { el: root, destroy() { leaving = true; drop(); } };
}

export default function view(ctx) { return Pizarra(ctx); }
