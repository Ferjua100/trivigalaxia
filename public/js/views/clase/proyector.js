// TriviGalaxia — MODO CLASE · PANTALLA DEL PROFESOR para proyectar · #/clase/:code   (pantalla completa)
//
// El profesor NO juega: recibe la instantánea `room` con you.role 'host' (API §20.2.8) y dirige la partida con
// host_next / host_pause / host_resume / host_skip / host_end, room_kick, room_again y room_leave.
//
//   fase lobby                                     → proy-lobby.js   (dirección, código gigante, QR, alumnos entrando)
//   fases countdown, question, reveal, scoreboard  → proy-juego.js   (pregunta a lo grande, respuestas en vivo, reparto)
//   fase finished                                  → proy-final.js   (podio, resumen, informe, CSV, otra ronda)
//
// Aquí: conseguir el asiento de profesor (recarga, otra pestaña), barra superior (código para los que llegan tarde,
// opciones de proyección, atajos, pantalla completa), aviso de reconexión, avisos finales y guarda de salida.

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, mount, fx } from '/js/core/dom.js';
import { ROOM } from '/shared/constants.js';
import { Button, IconButton, LoadingScreen, Segmented, Switch, openModal, confirmDialog, toast, isOutdated, reloadGame } from '/js/ui/index.js';
import { createMascot, icon } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { loadViewPrefs, saveViewPrefs, joinAddress } from './comun.js';
import { UPDATING, backText, seatAvatar } from '/js/views/sala/comun.js';
import { RankBadge } from '/js/ui/rank.js';
import { LobbyScreen } from './proy-lobby.js';
import { GameScreen } from './proy-juego.js';
import { FinalScreen } from './proy-final.js';

const PLAYING = ['countdown', 'question', 'reveal', 'scoreboard'];
const HOST_GRACE_MIN = 3;           // classHostGraceMs (API §20.2.16): minutos que espera la clase al profesor
const cleanCode = (s) => [...String(s ?? '').toUpperCase()].filter((c) => ROOM.codeAlphabet.includes(c)).join('').slice(0, ROOM.codeLength);

export function ProjectorView(ctx) {
  const code = cleanCode(ctx.params.code);
  const prefs = loadViewPrefs();
  let screen = null;
  let kind = null;             // 'loading' | 'notice' | 'lobby' | 'game' | 'final'
  let leaving = false;
  let shown = false;
  let lostReason = null;
  let acquiring = false;
  let noticeLumi = null;
  let retryOnOpen = false;     // se ve «no hay conexión»: en cuanto la haya se prueba otra vez solo
  ctx.setTitle(`Clase ${code}`);

  if (!ctx.session.authed || ctx.session.mocked) {
    // un alumno que ha abierto el enlace del profe: a su pantalla
    queueMicrotask(() => ctx.navigate('/unirse/:code', { params: { code }, replace: true }));
    return h('section.view--full');
  }
  if (code.length !== ROOM.codeLength) { queueMicrotask(() => ctx.navigate('/clase', { replace: true })); return h('section.view--full'); }

  /* ================================================================ */
  /* barra superior                                                    */
  /* ================================================================ */
  const titleEl = h('span.clase-bar__name', 'Modo clase');
  // «N alumnos» abre la gestión de alumnos (sacar a alguien, cerrar la entrada) en cualquier fase de la clase
  const kidsPill = h('button.clase-bar__kids', { type: 'button', title: 'Alumnos: sacar a alguien o cerrar la entrada (A)', dataset: { act: 'alumnos' }, 'on:click': () => { ctx.sfx.play('click'); openStudents(); } }); kidsPill.hidden = true;
  const joinOpen = [h('span.clase-bar__url', joinAddress()), h('b.clase-bar__code', code)];
  const joinPill = h('span.clase-bar__join', { aria: { label: `Para entrar: ${joinAddress()} con el código ${[...code].join(' ')}` } }, joinOpen);
  const lockBtn = IconButton({ icon: 'candado-abierto', label: 'Cerrar la entrada a gente nueva', size: 'sm', round: true, variant: 'secondary', class: 'clase-bar__lock', dataset: { act: 'cerrar-entrada' }, onClick: () => setLocked(!rc.room?.locked) });
  lockBtn.hidden = true;
  const fsBtn = IconButton({ icon: 'pantalla-completa', label: 'Pantalla completa (F)', size: 'sm', round: true, variant: 'secondary', dataset: { act: 'pantalla-completa' }, onClick: toggleFullscreen });
  const bar = h('header.clase-bar',
    IconButton({ icon: 'salir', label: 'Salir de la clase', size: 'sm', round: true, variant: 'secondary', dataset: { act: 'salir' }, onClick: () => ctx.navigate('/clase') }),
    h('h1.clase-bar__title', icon('clase', { size: 30 }), titleEl),
    joinPill, h('span.clase-bar__spacer'), kidsPill, lockBtn,
    IconButton({ icon: 'ojo', label: 'Qué se proyecta', size: 'sm', round: true, variant: 'secondary', dataset: { act: 'vista' }, onClick: openViewOptions }),
    IconButton({ icon: 'ayuda', label: 'Atajos de teclado (?)', size: 'sm', round: true, variant: 'secondary', dataset: { act: 'atajos' }, onClick: openShortcuts }),
    fsBtn);

  const host = h('div.clase-proj__host');
  const banner = h('div.clase-banner', { role: 'status', aria: { live: 'polite' } }); banner.hidden = true;
  const root = h('section.view--full.clase-proj', { tabindex: '-1' }, bar, host, banner);
  const paintBadges = () => root.classList.toggle('clase-proj--sin-insignias', prefs.badges === false);
  paintBadges();

  function paintBar(snap) {
    const { room } = snap;
    titleEl.textContent = room.config.title?.trim() || 'Modo clase';
    const n = room.players.filter((p) => !p.left).length;
    kidsPill.hidden = false;
    mount(kidsPill, icon('amigos', { size: 22 }), h('b.t-num', String(n)), h('span', n === 1 ? ' alumno' : ' alumnos'));
    kidsPill.setAttribute('aria-label', `${n === 1 ? '1 alumno' : `${n} alumnos`}. Gestionar alumnos`);
    const locked = !!room.locked;
    lockBtn.hidden = false;
    lockBtn.setIcon?.(locked ? 'candado' : 'candado-abierto');
    lockBtn.setAttribute('aria-label', locked ? 'Abrir la entrada a gente nueva' : 'Cerrar la entrada a gente nueva');
    lockBtn.title = locked ? 'La entrada está cerrada: pulsa para abrirla' : 'Cerrar la entrada: nadie nuevo podrá entrar';
    lockBtn.setAttribute('aria-pressed', String(locked));
    lockBtn.classList.toggle('is-on', locked);
    if (locked) mount(joinPill, icon('candado', { size: 22 }), h('span.clase-bar__url', 'Entrada cerrada'));
    else mount(joinPill, ...joinOpen);
    joinPill.setAttribute('aria-label', locked ? 'La entrada está cerrada: no puede entrar nadie nuevo' : `Para entrar: ${joinAddress()} con el código ${[...code].join(' ')}`);
    joinPill.hidden = room.phase === 'lobby';        // en el vestíbulo el código ya está en gigante
    root.dataset.phase = room.phase;
    paintStudents?.(room);
  }

  /* ================================================================ */
  /* pantallas                                                         */
  /* ================================================================ */
  function dropScreen() {
    try { screen?.destroy?.(); } catch (e) { console.error('[clase]', e); }
    screen = null;
    noticeLumi?.destroy(); noticeLumi = null;
  }
  const env = {
    ctx, rc, code, prefs,
    kick: (id) => kickKid(id),
    exit: () => ctx.navigate('/clase'),
    finishAndLeave: async () => { leaving = true; await rc.leaveRoom().catch(() => {}); ctx.navigate('/clase', { query: { tab: 'informes' } }); },
  };
  function show(k) {
    dropScreen();
    kind = k;
    screen = k === 'lobby' ? LobbyScreen(env) : k === 'game' ? GameScreen(env) : FinalScreen(env);
    mount(host, screen.el);
    window.scrollTo(0, 0);
    ctx.fx.starfield?.setIntensity?.(k === 'game' ? .6 : 1);
    if (k === 'lobby') ctx.music.play('menu');
    if (k === 'game') ctx.music.play('juego');
    if (shown) screen.onShow?.();
  }
  function loading(title = 'Abriendo la clase…') {
    dropScreen(); kind = 'loading'; retryOnOpen = false;
    mount(host, h('div.clase-proj__loading', LoadingScreen({ title, inline: true })));
  }
  function notice({ mood = 'think', title, text, actions = [], iconName = null }) {
    dropScreen(); kind = 'notice'; retryOnOpen = false;
    ctx.fx.starfield?.setIntensity?.(1);
    kidsPill.hidden = true; joinPill.hidden = true; lockBtn.hidden = true;
    studentsModal?.close();
    noticeLumi = createMascot({ size: 170, mood });
    const el = h('div.clase-notice', { role: 'alert' },
      h('div.clase-notice__lumi', noticeLumi.el),
      h('h2.clase-notice__title', { tabindex: '-1' }, iconName ? icon(iconName, { size: 38 }) : null, title),
      text ? h('p.clase-notice__text', text) : null,
      h('div.clase-notice__actions', actions));
    mount(host, el);
    fx.popIn(el);
    el.querySelector('.btn')?.focus?.();
    ctx.setTitle(title.replace(/[¡!¿?]/g, ''));
  }
  const toPanel = (label = 'Ir al panel de clase', query) => Button({ label, icon: 'clase', variant: 'secondary', size: 'lg', dataset: { act: 'panel' }, onClick: () => { leaving = true; return ctx.navigate('/clase', { query, replace: true }); } });
  const toReports = () => Button({ label: 'Ver mis informes', icon: 'ranking', size: 'lg', dataset: { act: 'informes' }, onClick: () => { leaving = true; return ctx.navigate('/clase', { query: { tab: 'informes' }, replace: true }); } });

  /* ================================================================ */
  /* instantáneas                                                      */
  /* ================================================================ */
  const pick = (snap) => (snap.room.phase === 'lobby' ? 'lobby' : snap.room.phase === 'finished' ? 'final' : 'game');
  function onRoom(snap, prev) {
    if (leaving) return;
    if (!snap) { onSeatLost(prev); return; }
    if (snap.room.code !== code) return;                                // otra sala: no es esta pantalla
    if (snap.you.role !== 'host') { leaving = true; ctx.navigate('/sala/:code', { params: { code }, replace: true }); return; }
    lostReason = null;
    paintBar(snap);
    const k = pick(snap);
    if (k !== kind) show(k); else screen.update(snap, prev);
    paintBack(snap.room);
    if (k !== 'final') ctx.setTitle(`${snap.room.config.title?.trim() || 'Clase'} · ${code}`);
  }

  function onSeatLost(prev) {
    const reason = lostReason; lostReason = null;
    if (kind === 'final' && (!reason || reason.type === 'closed')) { screen.update(null); return; }
    if (reason?.type === 'replaced') {
      notice({ mood: 'surprised', title: 'La clase está abierta en otra ventana', text: 'Estás dirigiendo esta clase desde otra pestaña o desde otro ordenador.',
        actions: [toPanel('Salir'), Button({ label: 'Proyectar aquí', icon: 'pantalla-completa', size: 'lg', dataset: { act: 'aqui' }, onClick: async () => { try { await rc.resumeRoom(); } catch { acquire(); } } })] });
      return;
    }
    if (reason?.type === 'not_allowed') {
      notice({ iconName: 'adultos', title: 'El juego online se ha desactivado', text: 'Se ha cambiado en la Zona de adultos de esta cuenta. La clase se ha cerrado.', actions: [toPanel()] });
      return;
    }
    if (reason?.type === 'left') { leaving = true; ctx.navigate('/clase', { replace: true }); return; }
    if (reason?.type === 'closed') {
      const why = {
        idle: ['La clase se ha cerrado', 'Llevaba mucho rato sin actividad. Puedes crear otra cuando quieras.'],
        host_left: ['La clase se ha cerrado', `Estuviste fuera más de ${HOST_GRACE_MIN} minutos. Si se llegó a jugar alguna pregunta, el informe está guardado.`],
        server_closing: ['La clase no ha podido seguir', 'El juego se ha actualizado y no hemos podido recuperarla. Si se llegó a jugar alguna pregunta, el informe y los premios están guardados.'],
      }[reason.reason] ?? ['La clase se ha cerrado', 'Ha pasado algo raro con esta sala. Crea otra cuando quieras.'];
      notice({ title: why[0], text: why[1], actions: [toPanel('Nueva clase'), toReports()] });
      return;
    }
    acquire();
  }

  /* ================================================================ */
  /* conseguir el asiento de profesor                                  */
  /* ================================================================ */
  async function acquire() {
    if (acquiring || leaving) return;
    acquiring = true;
    loading();
    try {
      const s = await rc.connect();
      if (leaving) return;
      if (rc.snapshot?.room.code === code && s.room?.here !== false) { onRoom(rc.snapshot, null); return; }
      if (s.room?.code === code) {
        if (s.room.role !== 'host') { leaving = true; ctx.navigate('/sala/:code', { params: { code }, replace: true }); return; }
        await rc.resumeRoom();
        return;
      }
      if (s.room && s.room.mode === 'class' && s.room.role === 'host') {
        const other = s.room.code;
        notice({ mood: 'think', title: 'Tienes abierta otra clase', text: `Ahora mismo diriges la clase con código ${other}.`,
          actions: [toPanel('Ir al panel'), Button({ label: `Ir a la clase ${other}`, icon: 'clase', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/clase/:code', { params: { code: other }, replace: true }); } })] });
        return;
      }
      // ¿existe esa sala? (si es de otro profesor, a la pantalla del alumno)
      let info = null;
      try { info = (await ctx.api.get(`/online/rooms/${code}`, { signal: ctx.signal, retries: 1 })).room; } catch (e) { if (e.name === 'AbortError') return; if (e.status !== 404) throw e; }
      if (info && info.mode === 'class' && info.joinable) { leaving = true; ctx.navigate('/unirse/:code', { params: { code }, replace: true }); return; }
      notice({ mood: 'sad-soft', title: 'Esta clase ya no está abierta', text: 'Puede que se cerrara o que el código no sea correcto. Si se jugó, el informe está en «Mis informes».', actions: [toPanel('Crear una clase'), toReports()] });
    } catch (e) {
      if (leaving || e.name === 'AbortError') return;
      if (isOutdated(e)) { notice({ mood: 'think', title: 'Hay una versión nueva del juego', text: 'Recarga la página para seguir. La clase os espera en pausa.', actions: [toPanel('Salir'), Button({ label: 'Recargar', icon: 'recargar', size: 'lg', onClick: reloadGame })] }); return; }
      if (e.code === 'server_restarting') { notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y la clase se abrirá sola.', actions: [toPanel('Salir')] }); retryOnOpen = true; return; }
      notice({ mood: 'think', iconName: e.isNetwork ? 'sin-conexion' : null, title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido abrir la clase',
        text: e.isNetwork ? `Comprueba la conexión a internet. La clase te espera ${HOST_GRACE_MIN} minutos en pausa.` : (e.message ?? 'Prueba otra vez en un momento.'),
        actions: [toPanel('Salir'), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { try { await rc.reconnect(); } catch { /* acquire lo cuenta */ } acquiring = false; acquire(); } })] });
      retryOnOpen = e.isNetwork;
    } finally { acquiring = false; }
  }

  /* ================================================================ */
  /* reconexión                                                        */
  /* ================================================================ */
  let dropAt = 0, bannerTimer = 0, bannerHide = 0;
  function paintBanner() {
    const left = Math.max(0, Math.ceil((dropAt + HOST_GRACE_MIN * 60000 - Date.now()) / 1000));
    const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    const playing = kind === 'game' || kind === 'lobby';
    mount(banner, h('span.clase-banner__spin', { aria: { hidden: 'true' } }),
      h('span', h('b', 'Reconectando…'), playing ? ` La clase está en pausa y te espera ${mm}.` : ' Un momento.'));
  }
  const okBanner = (title, text = '') => {
    clearInterval(bannerTimer); clearTimeout(bannerHide); dropAt = 0;
    banner.hidden = false; banner.className = 'clase-banner is-ok';
    mount(banner, icon('check', { size: 24 }), h('span', h('b', title), text));
    bannerHide = setTimeout(() => { banner.hidden = true; }, 2200);
  };
  let waitingBack = false;       // tras una actualización: la banda dice cuántos han vuelto
  /** El juego se está actualizando: la clase no se mueve de donde está. En la partida lo dice la propia partida (hold); si no, la banda. */
  function onUpdating(info) {
    root.classList.toggle('is-updating', !!info);
    if (leaving) return;
    if (!info) { if (kind === 'game') banner.hidden = true; else if (!waitingBack && kind !== 'notice') okBanner('¡Ya estamos otra vez!'); return; }
    clearInterval(bannerTimer); clearTimeout(bannerHide); dropAt = 0; waitingBack = false; banner.hidden = true;
    if (kind === 'game') { screen.hold(); return; }
    banner.hidden = false; banner.className = 'clase-banner is-warn';
    const say = (text) => mount(banner, h('span.clase-banner__spin', { aria: { hidden: 'true' } }), h('span', h('b', `${UPDATING.title}.`), ` ${text}`));
    if (kind === 'notice') { say('Un momento.'); return; }
    say(UPDATING.text);
    bannerHide = setTimeout(() => say(UPDATING.slow), UPDATING.slowMs);
  }
  /** Fuera de la partida (en espera o ya terminada), cuántos alumnos han vuelto. Dentro, sale en la pausa. */
  function paintBack(room) {
    const r = !room.paused && room.restart?.expected ? room.restart : null;
    if (r) {
      waitingBack = true;
      clearInterval(bannerTimer); clearTimeout(bannerHide); dropAt = 0;
      banner.hidden = false; banner.className = 'clase-banner is-info';
      mount(banner, icon('amigos', { size: 24 }), h('span', h('b', 'El juego ya está actualizado.'), ` ${backText(r, r.expected === 1 ? 'alumno' : 'alumnos')}.`));
    } else if (waitingBack) {
      waitingBack = false;
      if (kind === 'game') banner.hidden = true; else okBanner('¡Ya estamos todos!');
    }
  }
  function onStatus(status, prev, info) {
    if (status === 'open' && retryOnOpen && kind === 'notice') { clearInterval(bannerTimer); dropAt = 0; banner.hidden = true; acquire(); return; }
    if (rc.updating && status !== 'closed') return;           // lo lleva onUpdating
    clearTimeout(bannerHide);
    if (status === 'reconnecting' || (status === 'connecting' && prev === 'reconnecting')) {
      if (!dropAt) dropAt = Date.now();
      banner.hidden = false; banner.className = 'clase-banner is-warn';
      paintBanner();
      clearInterval(bannerTimer); bannerTimer = setInterval(paintBanner, 1000);
    } else if (status === 'open') {
      clearInterval(bannerTimer);
      if (dropAt) okBanner('¡Conectado otra vez!', ' La clase sigue.'); else banner.hidden = true;
    } else if (status === 'closed') {
      clearInterval(bannerTimer); dropAt = 0; banner.hidden = true;
      if (leaving || info?.code === 4002 || info?.code === 1000) return;
      if (kind === 'final') return;
      notice({ iconName: 'sin-conexion', title: 'Se ha cortado la conexión', text: `Vuelve a conectar: la clase te espera ${HOST_GRACE_MIN} minutos en pausa.`,
        actions: [toPanel('Salir'), Button({ label: 'Reconectar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { try { await rc.reconnect(); } catch { /* */ } acquire(); } })] });
    }
  }

  /* ================================================================ */
  /* pantalla completa, opciones y atajos                              */
  /* ================================================================ */
  const fsOn = () => !!document.fullscreenElement;
  async function toggleFullscreen() {
    try {
      if (fsOn()) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch { toast.info('Este navegador no deja poner la pantalla completa. Prueba con la tecla F11.', { id: 'clase-fs' }); }
  }
  const paintFs = () => {
    fsBtn.setAttribute('aria-label', fsOn() ? 'Salir de pantalla completa (F)' : 'Pantalla completa (F)');
    fsBtn.title = fsOn() ? 'Salir de pantalla completa (F)' : 'Pantalla completa (F)';
    fsBtn.classList.toggle('is-on', fsOn());
    root.classList.toggle('is-fullscreen', fsOn());
  };
  ctx.on(document, 'fullscreenchange', paintFs);
  ctx.onCleanup(() => { if (fsOn()) document.exitFullscreen().catch(() => {}); });

  // al cerrar estas ventanas el foco vuelve a la pantalla (no al botón): así Espacio sigue siendo «siguiente»
  function refocus() { setTimeout(() => { if (!root.isConnected) return; if (!document.activeElement || document.activeElement === document.body || bar.contains(document.activeElement)) root.focus({ preventScroll: true }); }, 60); }
  function openViewOptions() {
    const rank = Segmented({ label: 'Clasificación entre preguntas', value: prefs.rank, fill: true,
      options: [{ value: 'top5', label: 'Los 5 primeros' }, { value: 'all', label: 'Hasta 10' }, { value: 'hidden', label: 'Ocultar' }],
      onChange: (v) => { prefs.rank = v; saveViewPrefs(prefs); screen?.prefsChanged?.(); } });
    const who = Switch({ checked: prefs.who !== false, label: 'Mostrar quién falta por responder', sub: 'Nombres en gris hasta que contestan (no se ve qué eligen)',
      onChange: (v) => { prefs.who = v; saveViewPrefs(prefs); screen?.prefsChanged?.(); } });
    // las insignias de rango (docs/NIVELES.md §4.10) se pueden quitar de la pizarra: es una clase de CSS en la raíz, vale para todas sus pantallas
    const badges = Switch({ checked: prefs.badges !== false, label: 'Mostrar las insignias de rango', sub: 'La chapa de cada alumno junto a su avatar (los invitados no tienen)',
      onChange: (v) => { prefs.badges = v; saveViewPrefs(prefs); paintBadges(); } });
    const m = openModal({
      onClose: refocus,
      title: 'Qué se proyecta', size: 'md', align: 'left',
      content: h('div.clase-opts',
        h('div.clase-field', h('span.clase-field__label', icon('ranking', { size: 20 }), 'Clasificación entre preguntas'), rank,
          h('span.clase-field__hint', 'Para no señalar a nadie, por defecto solo se ven los cinco primeros. El informe completo es solo para ti.')),
        h('div.clase-field', who),
        h('div.clase-field', badges)),
      actions: [Button({ label: 'Hecho', onClick: () => m.close() })],
    });
  }
  function openShortcuts() {
    const row = (keys, text) => h('li.clase-keys__row', h('span.clase-keys__k', keys.map((k) => h('kbd.kbd', k))), h('span', text));
    openModal({
      onClose: refocus,
      title: 'Atajos de teclado', size: 'md', align: 'left',
      content: h('div',
        h('p.clase-keys__intro', 'Para dirigir la clase sin ratón (también con un mando de presentaciones).'),
        h('ul.clase-keys',
          row(['Espacio', 'Intro', '→'], 'Acción principal: empezar · cerrar la pregunta · siguiente'),
          row(['P'], 'Pausar o seguir'),
          row(['S'], 'Saltar la pregunta (no puntúa)'),
          row(['E'], 'Terminar la partida (se guarda el informe)'),
          row(['L'], 'Leer la pregunta en voz alta'),
          row(['O'], 'Oír otra vez el sonido de la pregunta, si lleva'),
          row(['A'], 'Alumnos: sacar a alguien o cerrar la entrada'),
          row(['F'], 'Pantalla completa'),
          row(['?'], 'Esta ayuda'))),
    });
  }

  /* ================================================================ */
  /* alumnos: sacar a alguien y cerrar la entrada (en cualquier fase)  */
  /* ================================================================ */
  async function kickKid(id) {
    const p = rc.room?.players.find((x) => x.id === id);
    if (!p) return false;
    const ok = await confirmDialog({ title: `¿Sacar a «${p.name}»?`, message: p.isGuest ? 'Saldrá de la clase y no podrá volver a entrar con ese nombre. Si el nombre no era adecuado, pídele que entre con otro.' : 'Saldrá de la clase y no podrá volver a entrar con su cuenta.', confirmLabel: 'Sacar', cancelLabel: 'Cancelar', danger: true, hero: seatAvatar(p, 88) });
    if (!ok) return false;
    try { await rc.kick(id); toast.info(`${p.name} ha salido de la clase.`, { id: 'clase-sacar' }); return true; } catch (e) { toast.error(e.message, { id: 'clase-sacar' }); return false; }
  }
  let lockBusy = false;
  async function setLocked(locked) {
    if (lockBusy || !rc.room) return;
    lockBusy = true;
    try {
      await rc.hostLock(locked);
      toast.info(locked ? 'Entrada cerrada: nadie nuevo puede entrar.' : 'Entrada abierta otra vez.', { id: 'clase-entrada', icon: locked ? 'candado' : 'candado-abierto', duration: 2600 });
    } catch (e) { toast.error(e.message, { id: 'clase-entrada' }); } finally { lockBusy = false; }
  }
  let studentsModal = null;
  let paintStudents = null;
  function openStudents() {
    if (studentsModal?.isOpen || !rc.room) return;
    const lockSwitch = Switch({ checked: !!rc.room.locked, label: 'Cerrar la entrada', sub: 'Nadie nuevo podrá entrar con el código. Quien ya estaba puede volver si se le corta la conexión.',
      onChange: (v) => setLocked(v) });
    const list = h('ul.clase-roster', { aria: { label: 'Alumnos en la clase' } });
    const empty = h('p.clase-field__hint', 'Todavía no ha entrado nadie.');
    const rows = new Map();
    paintStudents = (room) => {
      if (!studentsModal?.isOpen) return;
      if (lockSwitch.checked !== !!room.locked) lockSwitch.setChecked?.(!!room.locked);
      const players = room.players.filter((p) => !p.left);
      const ids = new Set(players.map((p) => p.id));
      for (const [id, r] of rows) if (!ids.has(id)) { r.remove(); rows.delete(id); }
      for (const p of players) {
        let r = rows.get(p.id);
        if (!r) {
          r = h('li.clase-roster__kid', { dataset: { id: p.id } },
            h('span.clase-kid__avatar', seatAvatar(p, null), RankBadge(p.level, { pin: true })),
            h('span.clase-kid__who', h('span.clase-kid__name', p.name), h('span.clase-kid__sub')),
            Button({ label: 'Sacar', icon: 'cruz', size: 'sm', variant: 'secondary', class: 'clase-roster__kick', dataset: { act: 'sacar', name: p.name }, ariaLabel: `Sacar a ${p.name} de la clase`, onClick: () => kickKid(p.id) }));
          rows.set(p.id, r); list.append(r);
        }
        r.classList.toggle('is-off', p.connected === false);
        r.querySelector('.clase-kid__sub').textContent = [p.isGuest ? 'Invitado' : `Nivel ${p.level ?? 1}`, p.connected === false ? 'desconectado' : null].filter(Boolean).join(' · ');
      }
      empty.hidden = players.length > 0;
      list.hidden = players.length === 0;
    };
    studentsModal = openModal({
      onClose: () => { paintStudents = null; studentsModal = null; refocus(); },
      title: 'Alumnos de la clase', size: 'md', align: 'left',
      content: h('div.clase-opts',
        h('div.clase-field', lockSwitch),
        h('div.clase-field', h('span.clase-field__label', icon('amigos', { size: 20 }), 'Quién está dentro'),
          h('span.clase-field__hint', 'Si un nombre no es adecuado, saca a ese alumno: desaparece de la pizarra y no puede volver con ese nombre.'),
          empty, list)),
      actions: [Button({ label: 'Hecho', onClick: () => studentsModal?.close() })],
    });
    paintStudents(rc.room);
  }

  // atajos: si el foco está en un control, Intro/Espacio lo pulsan a él (no se roba la tecla)
  const onControl = () => { const a = document.activeElement; return !!a && a !== document.body && root.contains(a) && a.matches('button, a, input, [role="tab"], [role="radio"], [role="switch"]'); };
  const primary = () => { if (onControl()) return false; screen?.primary?.(); return undefined; };
  ctx.keys({
    Space: primary, Enter: primary, ArrowRight: () => screen?.primary?.(), PageDown: () => screen?.primary?.(),
    p: () => screen?.pauseToggle?.(), s: () => screen?.skip?.(), e: () => screen?.end?.(), l: () => screen?.speak?.(),
    a: () => { if (rc.room) openStudents(); }, f: toggleFullscreen, '?': openShortcuts,
  });

  /* ================================================================ */
  /* suscripciones                                                     */
  /* ================================================================ */
  const offs = [
    rc.on('room', onRoom),
    rc.on('status', onStatus),
    rc.on('updating', onUpdating),
    rc.on('room_left', (m) => { if (m.code === code || m.code == null) lostReason = { type: m.reason === 'replaced' ? 'replaced' : m.reason === 'not_allowed' ? 'not_allowed' : 'left' }; }),
    rc.on('room_closed', (m) => { if (m.code === code) lostReason = { type: 'closed', reason: m.reason }; }),
    rc.on('error', (m) => { if (['players_outdated', 'sounds_left_out'].includes(m.code) && m.re === null) toast.info(m.message, { id: 'clase-corta', duration: 9000 }); }), // la partida sale más corta
    rc.on('answered', (m) => screen?.onAnswered?.(m)),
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
    if (rc.status === 'closed' && rc.closeInfo?.code === 4002) return true;
    const { room } = snap;
    if (room.phase === 'finished') { leaving = true; await rc.leaveRoom().catch(() => {}); return true; }
    const playing = PLAYING.includes(room.phase);
    const n = room.players.filter((p) => !p.left).length;
    const wait = rc.updating ? 'El juego se está actualizando y vuelve en un momento. Si sales, ' : null;
    const ok = await confirmDialog(wait
      ? { title: '¿Salir ahora?', message: wait + (playing ? 'la partida acabará con las preguntas ya jugadas y se guardará el informe.' : 'la clase se cerrará y el código dejará de funcionar.'), confirmLabel: 'Salir', cancelLabel: 'Esperar', danger: true }
      : playing
      ? { title: '¿Terminar la clase?', message: 'La partida acabará ahora con las preguntas ya jugadas y se guardará el informe.', confirmLabel: 'Terminar y salir', cancelLabel: 'Seguir con la clase', danger: true }
      : { title: '¿Cerrar la clase?', message: n ? `${n === 1 ? 'El alumno que ha entrado saldrá' : `Los ${n} alumnos que han entrado saldrán`} de la sala.` : 'El código dejará de funcionar.', confirmLabel: 'Cerrar la clase', cancelLabel: 'Quedarme', danger: true });
    if (!ok) return false;
    leaving = true;
    await rc.leaveRoom().catch(() => {});
    return true;
  });

  /* ================================================================ */
  /* arranque                                                          */
  /* ================================================================ */
  paintFs();
  if (rc.snapshot?.room.code === code && rc.connected) onRoom(rc.snapshot, null);
  else acquire();

  return {
    el: root,
    onShow() { shown = true; screen?.onShow?.(); },
    destroy() { dropScreen(); },
  };
}
