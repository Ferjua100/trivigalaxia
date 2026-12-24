// TriviGalaxia — BUSCANDO RIVAL · #/crucigramas/online/cola   (pantalla completa)
//
// Entra en la búsqueda (`cw_queue_join`) y espera. Solo se juega contra personas: quien está solo espera sin límite y, mientras, puede
// crear una sala para un amigo. Al llegar otro, el servidor empareja y se va a la sala. Salir de la pantalla saca de la búsqueda.
import { h, mount, fmtTime, reducedMotion } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { control, offReason, onControl } from '/js/core/control.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { cruciRooms as cr } from '/js/online/cruci-client.js';
import { lumiMapEl } from '/js/art/crucigramas/iconos.js';
import { tileEl } from '/js/art/crucigramas/tablero.js';
import { cruCss } from './cruci-partida/comun.js';
import { ADULT, enterError, face, myLevel, setClock } from './cruci-sala/comun.js';
import { UPDATING } from './sala/comun.js';

const PLAYING = ['countdown', 'playing', 'paused'];
const TIPS = [
  'Los dos tendréis el mismo crucigrama.',
  'Gana quien acabe antes todas las filas.',
  'Si una fila se resiste, prueba con otra.',
  'Las letras de la columna dorada forman la palabra secreta.',
  'Tienes 3 ayudas en cada carrera, y no gastan las tuyas.',
];

export default async function view(ctx) {
  await cruCss('online');
  const me = ctx.session.me ?? {};
  let state = 'connecting';         // connecting | waiting | matched | notice
  let leaving = false, asleep = false, joining = false, tip = Math.floor(Math.random() * TIPS.length);

  const word = h('span.cruc-cola__palabra', { aria: { hidden: 'true' } }, [...'RIVAL'].map((l, i) => { const t = tileEl(l, 'secreta'); t.style.setProperty('--i', i); return t; }));
  const title = h('h1', { tabindex: '-1', dataset: { autofocus: '' } }, 'Buscando rival…');
  const sub = h('p.cruc-cola__sub', { role: 'status' }, 'Un momento…'), clock = h('b', '0:00');
  const waitEl = h('p.cruc-cola__reloj', icon('cronometro', { size: null }), clock), tipEl = h('p.cruc-cola__truco');
  const actions = h('div.cruc-cola__acciones'), alone = h('div.cruc-cola__sala', h('p', '¿Prefieres jugar con un amigo?'), Button({ label: 'Crear una sala', size: 'sm', variant: 'info', dataset: { act: 'sala' }, onClick: () => privateRoom() }));
  const rival = h('span.cruc-cola__cara.es-rival', h('span.cruc-cola__hueco', '?'));
  const root = h('section.view--full.cruc.cruc-cola', h('header.cruc-cola__arriba', h('button.cru-mes__flecha.cruc-cab__volver', { type: 'button', aria: { label: 'Dejar de buscar' }, 'on:click': () => { ctx.sfx.play('back'); quit(); } }, icon('atras', { size: null }))),
    h('div.cruc-cola__centro', h('div.cruc-cola__caras', { aria: { hidden: 'true' } }, h('span.cruc-cola__cara', face({ avatar: me.equipped?.avatar, frame: me.equipped?.frame })), word, rival), title, sub, waitEl, tipEl, actions, alone), h('span.cruc-cola__lumi', { aria: { hidden: 'true' } }, lumiMapEl('detectives', { size: null, mood: 'think', animated: true })));
  const cancel = () => Button({ label: 'Cancelar', variant: 'ghost', size: 'lg', dataset: { act: 'cancelar' }, onClick: () => quit() });
  const back = () => Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => quit() });
  const again = (label = 'Buscar otra vez') => Button({ label, icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => join() });

  function paint(next, head, text, buttons = [cancel()]) {
    state = next; root.dataset.estado = next;
    title.textContent = head; sub.textContent = text;
    waitEl.hidden = next !== 'waiting'; tipEl.hidden = next !== 'waiting'; alone.hidden = next !== 'waiting' || cr.session?.canRooms === false;
    mount(actions, buttons);
  }
  const notice = (head, text, buttons = [back(), again()]) => { asleep = false; paint('notice', head, text, buttons); };
  function waiting() {
    paint('waiting', 'Buscando rival…', 'En cuanto llegue otro jugador, ¡a jugar!');
    tick(); tipEl.textContent = TIPS[tip];
  }
  function tick() { if (state === 'waiting' && cr.queue) setClock(clock, fmtTime(Math.max(0, Math.floor((cr.serverNow() - cr.queue.since) / 1000)))); }
  async function go(code) {
    if (state === 'matched') return;
    paint('matched', '¡Rival encontrado!', '¡Prepárate, que empieza la carrera!', []);
    leaving = true;
    ctx.sfx.play('join'); cruSfx.play('fila', { n: 5 });
    if (!reducedMotion()) await new Promise((r) => { ctx.timeout(r, 500); });
    await ctx.navigate('/crucigramas/sala/:code', { params: { code }, replace: true });
  }
  function resting() {
    notice('Los crucigramas online están descansando', me.isTeacher ? 'Los has apagado en el Panel del profe.' : 'Tu profe los ha apagado por ahora. ¡Volverán!', [back(), Button({ label: 'Ir a los mapas', size: 'lg', onClick: () => { leaving = true; return ctx.navigate('/crucigramas/mapas'); } })]);
    asleep = true;
  }
  const locked = () => notice('Buscar rival está apagado', `${ADULT}${cr.session?.canRooms ? ' Mientras, puedes jugar en salas con código.' : ''}`, [back()]);

  async function join() {
    if (joining || leaving) return;
    joining = true; asleep = false;
    paint('connecting', 'Buscando rival…', 'Un momento…');
    try {
      const s = await cr.connect();
      if (leaving) return;
      if (s.room && PLAYING.includes(s.room.phase)) { leaving = true; await ctx.navigate('/crucigramas/sala/:code', { params: { code: s.room.code }, replace: true }); return; }
      const q = await cr.queueJoin();
      if (leaving) { if (q.status === 'waiting') cr.queueLeave().catch(() => {}); return; }
      if (q.status === 'matched') go(q.code); else waiting();
    } catch (e) {
      if (leaving) return;
      if (e.code === 'already_in_room') { leaving = true; enterError(ctx, e, (path, opts) => ctx.navigate(path, { ...opts, replace: true })); } else if (offReason(e)) resting();
      else if (e.code === 'online_off' || e.code === 'online_private_only') locked();
      else if (e.code === 'server_restarting') { paint('connecting', UPDATING.title, 'En un momento seguimos buscando.'); } else if (e.code === 'rate_limited') notice('¡Vas muy deprisa!', 'Espera unos segundos y vuelve a buscar.');
      else notice('No hay conexión con el juego', 'Comprueba el wifi y prueba otra vez.', [back(), again('Reintentar')]);
    } finally { joining = false; }
  }
  async function quit() {
    if (leaving) return;
    leaving = true;
    if (cr.queue || state === 'waiting') cr.queueLeave().catch(() => {});
    await ctx.navigate('/crucigramas/online', { replace: true });
  }
  async function privateRoom() {
    if (leaving) return;
    leaving = true;
    try {
      const snap = await cr.createRoom('race', myLevel(ctx));             // el servidor saca de la búsqueda al crear la sala
      await ctx.navigate('/crucigramas/sala/:code', { params: { code: snap.room.code }, replace: true });
    } catch (e) { leaving = false; enterError(ctx, e, (path, opts) => { leaving = true; return ctx.navigate(path, { ...opts, replace: true }); }); }
  }

  ctx.onCleanup(cr.on('queue', (m) => {
    if (m.status === 'matched') go(m.code);
    else if (leaving) return;
    else if (m.status === 'waiting') waiting();
    else if (m.reason === 'replaced') notice('Estás buscando en otra ventana', 'La búsqueda sigue en la otra pestaña.', [back(), again('Buscar aquí')]);
    else if (m.reason === 'mode_off') resting();
    else if (m.reason === 'not_allowed') locked();
  }));
  ctx.onCleanup(cr.on('room', (snap) => { if (snap && !leaving && PLAYING.includes(snap.room.phase)) go(snap.room.code); }));
  ctx.onCleanup(cr.on('status', (status) => {
    if (leaving || state === 'notice') return;
    if (status === 'reconnecting') { paint('connecting', cr.updating ? UPDATING.title : 'Volviendo a conectar…', 'En un momento seguimos buscando.'); } else if (status === 'open') join();
    else if (status === 'closed') notice('Se ha cortado la conexión', 'Prueba otra vez en un momento.', [back(), again('Reintentar')]);
  }));
  onControl(ctx, () => { if (asleep && state === 'notice' && control.modeOn('crosswords-online') && control.modeOn('crosswords')) notice('¡Los crucigramas online han vuelto!', '¿Buscamos rival?', [back(), again('Buscar rival')]); });
  ctx.interval(tick, 250);
  ctx.interval(() => { if (state === 'waiting') { tip = (tip + 1) % TIPS.length; tipEl.textContent = TIPS[tip]; } }, 7000);
  ctx.keys({ Escape: () => { quit(); } });
  ctx.onCleanup(() => { if (state !== 'matched' && cr.queue) cr.queueLeave().catch(() => {}); });
  join();
  return { el: root };
}
