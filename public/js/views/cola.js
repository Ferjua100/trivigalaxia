// TriviGalaxia — BATALLA RÁPIDA: buscando rivales · #/online/cola   (pantalla completa)
//
// Entra en la cola (`queue_join`) y enseña la búsqueda: radar con planetas, tu avatar en el centro, huecos de rival
// que se encienden según cuántos buscan (`queue.waiting`) y el tiempo que llevas esperando. Solo se juega contra
// personas (decisión del dueño): quien está solo espera sin límite y, mientras, puede invitar a un amigo a una sala
// privada. Con 2 o más buscando, el servidor espera unos segundos por si llegan más y empieza (`queue.startsAt`,
// cuenta atrás en la barra). Cuando el servidor empareja (`queue` matched) salta a #/sala/:code.
// «Cancelar» (o salir de la pantalla) saca de la cola. Respeta el control parental y la reconexión.

import { h, mount, useCss, fx, fmtTime } from '/js/core/dom.js';
import { Button, IconButton, ProgressBar, RESTING_MODE, toast } from '/js/ui/index.js';
import { createGuide, planetEl, icon } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { control, offReason, onControl } from '/js/core/control.js';
import { PLAYING, UPDATING, seatAvatar } from './sala/comun.js';

const DECOR = [
  { id: 'cola-a', colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings' },
  { id: 'cola-b', colors: ['#FF9ECD', '#F0569A', '#FFE66D'], style: 'stripes' },
  { id: 'cola-c', colors: ['#FFD166', '#FF9F1C', '#EF476F'], style: 'spots' },
];
const TIPS = [
  '¡Contesta rápido! Cuanto antes aciertes, más puntos.',
  'Si aciertas varias seguidas, tu racha da puntos extra.',
  'Ganar batallas da trofeos. ¡Con trofeos subes de liga!',
  'Puedes mandar emoticonos a tus rivales durante la batalla.',
];

export default async function cola(ctx) {
  await useCss('/css/views/cola.css');
  ctx.setTitle('Buscando rivales');
  const me = ctx.session.me ?? {};
  let state = 'connecting';     // connecting | waiting | matched | notice
  let asleep = false;           // el aviso que se ve es «está descansando» (si el profe la enciende, se ofrece buscar)
  let leaving = false;
  let matched = false;
  let joining = false;

  /* ---------- piezas ---------- */
  const slots = [0, 1, 2].map((i) => h('li.cola-slot', { style: { '--i': i }, aria: { hidden: 'true' } }, h('span.cola-slot__ph', '?'), h('span.cola-slot__on', icon('perfil', { size: null }))));
  const radar = h('div.cola-radar', { aria: { hidden: 'true' } },
    h('span.cola-radar__ring'), h('span.cola-radar__ring.cola-radar__ring--2'), h('span.cola-radar__ring.cola-radar__ring--3'),
    h('span.cola-radar__sweep'),
    DECOR.map((p, i) => h('span', { class: ['cola-radar__planet', `cola-radar__planet--${i + 1}`] }, planetEl(p, { size: null, animated: false }))),
    h('ul.cola-slots', slots),
    h('span.cola-radar__me', seatAvatar({ equipped: me.equipped }, null, { animated: true })));
  const title = h('h1.cola-title', { tabindex: '-1', dataset: { autofocus: '' } }, 'Buscando rivales…');
  const sub = h('p.cola-sub', { role: 'status', aria: { live: 'polite' } }, 'Conectando con la galaxia…');
  const clock = h('span.cola-clock.t-num', '0:00');
  const bar = ProgressBar({ value: 0, color: 'accent', size: 'sm', ariaLabel: 'La batalla está a punto de empezar', shine: false });
  const startNote = h('p.cola-start', '');
  const startBox = h('div.cola-startbox', bar, startNote);
  const inviteBtn = Button({ label: 'Crear sala privada', icon: 'sala', variant: 'secondary', size: 'sm', dataset: { act: 'sala-privada' }, onClick: () => privateRoom() });
  const invite = h('div.cola-invite', h('p.cola-invite__text', icon('amigos', { size: 26 }), h('span', 'Mientras tanto puedes invitar a un amigo a una sala privada.')), inviteBtn);
  startBox.hidden = true; invite.hidden = true;
  const meter = h('div.cola-meter', h('div.cola-meter__top', icon('cronometro', { size: 22 }), h('span.cola-meter__label', 'Esperando'), clock), startBox, invite);
  const lumi = createGuide({ size: 132, mood: 'think', bubble: 'right' });
  const cancel = Button({ label: 'Cancelar', icon: 'cruz', variant: 'secondary', size: 'lg', dataset: { act: 'cancelar' }, onClick: () => quit() });
  const actions = h('div.cola-actions', cancel);
  const body = h('div.cola-body', radar, h('div.cola-info', title, sub, meter, actions));
  const top = h('header.cola-top',
    IconButton({ icon: 'flecha-atras', label: 'Volver al centro online', round: true, size: 'sm', variant: 'secondary', dataset: { act: 'volver' }, onClick: () => quit() }),
    h('p.cola-top__title', icon('online', { size: 28 }), h('span', 'Batalla rápida')), h('span'));
  const root = h('section.view--full.cola', top, body, h('div.cola-lumi', lumi.el));

  /* ---------- pintar ---------- */
  let tipTimer = 0, tipIndex = Math.floor(Math.random() * TIPS.length);
  let countFrom = null, countFor = null;     // desde cuándo se pinta la cuenta atrás de `startsAt`
  function startTips() {
    clearInterval(tipTimer);
    const say = () => { tipIndex = (tipIndex + 1) % TIPS.length; lumi.say(TIPS[tipIndex], 5200); };
    ctx.timeout(say, 900);
    tipTimer = setInterval(say, 7000);
  }
  function tick() {
    const q = rc.queue;
    if (state !== 'waiting' || !q) return;
    const now = rc.serverNow();
    clock.textContent = fmtTime(Math.max(0, Math.floor((now - q.since) / 1000)));
    const startsAt = q.startsAt ?? null;
    if (startsAt === null) return;
    // la cuenta atrás empieza cuando llegó el segundo jugador: se mide desde que la vimos por primera vez
    if (countFrom === null || countFor !== startsAt) { countFor = startsAt; countFrom = Math.min(now, startsAt); }
    const total = Math.max(1, startsAt - countFrom);
    bar.setValue(Math.max(0, Math.min(1, (now - countFrom) / total)), { animate: false });
    const left = Math.max(0, Math.ceil((startsAt - now) / 1000));
    startNote.textContent = left > 0 ? `La batalla empieza en ${left} s, por si llega alguien más.` : '¡Empieza la batalla!';
  }
  function paintQueue(q) {
    state = 'waiting';
    root.dataset.state = 'waiting';
    meter.hidden = false; cancel.hidden = false;
    const searching = Math.max(1, q.waiting ?? 1);
    const others = searching - 1;
    slots.forEach((s, i) => {
      const on = i < others;
      if (on && !s.classList.contains('is-on')) { ctx.sfx.play('join'); fx.bump(s); }
      s.classList.toggle('is-on', on);
    });
    const alone = others === 0;
    root.dataset.alone = alone ? 'yes' : 'no';
    title.textContent = alone ? 'Buscando rivales…' : '¡Rivales a la vista!';
    sub.textContent = alone ? 'Ahora mismo solo estás tú buscando. En cuanto llegue otro jugador, ¡a jugar!' : `¡Sois ${searching} buscando batalla!`;
    startBox.hidden = alone || q.startsAt == null;
    invite.hidden = !alone || !control.modeOn('private');
    if (startBox.hidden) { countFrom = null; countFor = null; }
    tick();
  }
  function notice({ mood = 'sad-soft', head, text, buttons, sleep = false }) {
    state = 'notice'; asleep = sleep;
    root.dataset.state = 'notice';
    clearInterval(tipTimer); lumi.hush?.(); lumi.setMood(mood);
    title.textContent = head; sub.textContent = text;
    meter.hidden = true;
    mount(actions, buttons);
    ctx.setTitle(head.replace(/[¡!¿?…]/g, ''));
  }
  const goOnline = (label = 'Volver') => Button({ label, icon: 'flecha-atras', variant: 'secondary', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/online'); } });
  const retryBtn = (label = 'Reintentar') => Button({ label, icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => { mount(actions, cancel); return join(); } });

  /** Me han sentado en un duelo del torneo, o ya estaba en él: esta pantalla no lo pinta, lo hace la suya. */
  async function toTournament(room) {
    if (leaving) return;
    leaving = true;
    const [path, to] = roomTarget(room);
    await ctx.navigate(path, { ...to, replace: true });
  }
  async function go(code) {
    if (matched) return;
    matched = true; leaving = true; state = 'matched';
    root.dataset.state = 'matched';
    clearInterval(tipTimer);
    title.textContent = '¡Rivales encontrados!';
    sub.textContent = '¡Prepárate, que empieza la batalla!';
    meter.hidden = true; cancel.hidden = true;
    slots.forEach((s) => s.classList.add('is-on'));
    lumi.setMood('cheer');
    ctx.sfx.play('whoosh');
    await ctx.navigate('/sala/:code', { params: { code }, replace: true, transition: 'hyperspace' });
  }

  /* ---------- entrar en la cola ---------- */
  async function join() {
    if (joining || leaving) return;
    joining = true;
    state = 'connecting'; root.dataset.state = 'connecting';
    title.textContent = 'Buscando rivales…'; sub.textContent = 'Conectando con la galaxia…';
    lumi.setMood('think');
    try {
      const s = await rc.connect();
      if (leaving) return;
      if (s.room?.tournament) { await toTournament(s.room); return; }
      if (s.room && s.room.role !== 'host' && PLAYING.includes(s.room.phase)) { leaving = true; await ctx.navigate('/sala/:code', { params: { code: s.room.code }, replace: true }); return; }
      if (s.canQuick === false) { locked(s.onlinePermission); return; }
      const q = await rc.queueJoin();
      if (leaving) { rc.queueLeave().catch(() => {}); return; }
      if (q.status === 'matched') { go(q.code); return; }
      paintQueue(rc.queue ?? q);
      startTips();
    } catch (e) {
      if (leaving) return;
      if (e.code === 'already_in_room' && e.details?.code) { leaving = true; const [path, to] = roomTarget(e.details); await ctx.navigate(path, { ...to, replace: true }); return; }
      if (offReason(e)) { resting(); return; }
      if (e.code === 'online_off' || e.code === 'online_private_only') { locked(e.code === 'online_off' ? 'off' : 'private-only'); return; }
      if (e.code === 'rate_limited') { notice({ mood: 'surprised', head: '¡Vas muy deprisa!', text: 'Espera unos segundos y vuelve a buscar.', buttons: [goOnline(), retryBtn('Buscar otra vez')] }); return; }
      notice({ mood: 'think', head: 'No hay conexión con el juego', text: 'Comprueba el wifi y prueba otra vez.', buttons: [goOnline(), retryBtn()] });
    } finally { joining = false; }
  }
  /** El profe ha apagado la Batalla rápida (al entrar o mientras se buscaba). */
  function resting() {
    notice({ sleep: true, mood: 'sleep', head: 'La Batalla rápida está descansando', text: RESTING_MODE(ctx),
      buttons: [goOnline(), Button({ label: 'Jugar a otra cosa', icon: 'jugar', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/jugar'); } })] });
  }
  function locked(permission) {
    notice({
      head: permission === 'off' ? 'El juego online está apagado' : 'La Batalla rápida está apagada',
      text: `Pide a un adulto que ${permission === 'off' ? 'lo' : 'la'} active en la Zona de adultos.${permission !== 'off' && control.modeOn('private') ? ' Mientras, puedes jugar en salas con código.' : ''}`,
      buttons: [goOnline('Volver al centro online')],
    });
  }
  /** Sale de la cola y crea una sala privada para invitar a un amigo (con código o desde la lista de amigos). */
  async function privateRoom() {
    if (leaving) return;
    leaving = true;
    inviteBtn.setLoading(true);
    try {
      const snap = await rc.createRoom('private');      // el servidor saca de la cola al crear la sala
      await ctx.navigate('/sala/:code', { params: { code: snap.room.code }, replace: true });
    } catch (e) {
      if (e.code === 'already_in_room' && e.details?.code) { const [path, to] = roomTarget(e.details); await ctx.navigate(path, { ...to, replace: true }); return; }
      if (offReason(e)) toast.info(e.message, { id: 'apagado', icon: 'pausa' });
      else toast.error(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y prueba otra vez.' : (e.message ?? 'No se ha podido crear la sala. Prueba otra vez.'), { id: 'online-sala' });
      rc.queueLeave().catch(() => {});
      await ctx.navigate('/online');
    }
  }
  async function quit() {
    if (leaving) return;
    leaving = true;
    rc.queueLeave().catch(() => {});
    await ctx.navigate('/online');
  }

  /* ---------- suscripciones ---------- */
  ctx.onCleanup(rc.on('queue', (m) => {
    if (leaving && m.status !== 'matched') return;
    if (m.status === 'waiting') paintQueue(m);
    else if (m.status === 'matched') go(m.code);
    else if (m.status === 'left') {
      if (m.reason === 'replaced') notice({ mood: 'surprised', head: 'Estás buscando en otra ventana', text: 'La búsqueda sigue en la otra pestaña.', buttons: [goOnline(), retryBtn('Buscar aquí')] });
      else if (m.reason === 'mode_off') resting();
      else if (m.reason === 'not_allowed') locked(rc.session?.onlinePermission === 'off' ? 'off' : 'private-only');
    }
  }));
  ctx.onCleanup(rc.on('room', (snap) => { if (snap?.room.tournament) toTournament(snap.room); else if (snap && !matched && snap.you.role !== 'host' && PLAYING.includes(snap.room.phase)) go(snap.room.code); }));
  ctx.onCleanup(rc.on('status', (status, prev) => {
    if (leaving || state === 'notice') return;
    if (status === 'reconnecting') { state = 'connecting'; sub.textContent = rc.updating ? `${UPDATING.title}. En un momento seguimos buscando.` : 'Reconectando…'; }
    else if (status === 'open' && prev !== 'open') {
      // con la conexión cortada el servidor nos sacó de la cola; tras una actualización nos vuelve a meter él, sin perder el turno
      rc.whenReady().then(() => {
        if (leaving) return undefined;
        if (!rc.queue) return state === 'connecting' ? join() : undefined;
        paintQueue(rc.queue);
        return rc.queueJoin();      // quizá el turno se lo ha llevado otra pestaña de la misma cuenta que ha vuelto antes: se busca en esta
      }).catch(() => {});
    }
    else if (status === 'closed') notice({ mood: 'think', head: 'Se ha cortado la conexión', text: 'Prueba otra vez en un momento.', buttons: [goOnline(), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', onClick: async () => { mount(actions, cancel); try { await rc.reconnect(); } catch { /* join lo cuenta */ } return join(); } })] });
  }));
  onControl(ctx, () => {
    if (state === 'waiting' && rc.queue) paintQueue(rc.queue);
    else if (asleep && state === 'notice' && !leaving && control.modeOn('quick')) notice({ mood: 'cheer', head: '¡La Batalla rápida ha vuelto!', text: 'Ya se puede jugar otra vez. ¿Buscamos rivales?', buttons: [goOnline(), retryBtn('Buscar rivales')] });
  });
  ctx.interval(tick, 200);
  ctx.keys({ Escape: () => quit() });
  ctx.onCleanup(() => {
    clearInterval(tipTimer);
    lumi.destroy();
    if (!matched && rc.queue) rc.queueLeave().catch(() => {});
  });

  join();
  fx.enter(radar, 'popIn', { duration: 500, fill: 'backwards' });
  return { el: root };
}
