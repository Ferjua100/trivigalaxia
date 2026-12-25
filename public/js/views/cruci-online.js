// TriviGalaxia — CRUCIGRAMAS ONLINE · #/crucigramas/online : elegir cómo jugar con otros.
//
// Buscar rival (→ cola), Carrera y A dúo (crean la sala y se va a ella), «Tengo un código», los amigos conectados con su botón de invitar
// y la entrada a «De tus amigos». Lo que se puede hacer lo dice el servidor en `cw_session`: el permiso de su familia y el interruptor del profe.
import { h, mount, fx } from '/js/core/dom.js';
import { Button, IconButton, RestingState, SkeletonRows, iconNode, openModal, toast } from '/js/ui/index.js';
import { store } from '/js/core/store.js';
import { onControl } from '/js/core/control.js';
import { RankBadge } from '/js/ui/rank.js';
import { avatarEl, icon } from '/js/art/index.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { guideMapEl } from '/js/art/guias/gorros.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { cruciRooms as cr } from '/js/online/cruci-client.js';
import { cruCss, pantalla } from './cruci-partida/comun.js';
import { ADULT, MODE, byState, enterError, friendState, inviteError, modeArt, myLevel, stateOf } from './cruci-sala/comun.js';

const PLAYING = ['countdown', 'playing', 'paused'];

export default async function view(ctx) {
  await cruCss('online', 'envios');
  const el = pantalla('cruc-online');
  let s = null, friends = null, busy = false, failed = null;       // s: el último cw_session
  const go = (path, opts) => ctx.navigate(path, opts);

  /* ---------- crear una sala ---------- */
  async function create(mode, friend = null) {
    if (busy) return;
    busy = true;
    try {
      await cr.connect({ timeout: 8000 });
      const snap = await cr.createRoom(mode, myLevel(ctx));
      if (friend) {
        try { await cr.invite(friend.id); toast(`¡Invitación enviada a ${friend.username}!`, { type: 'success', id: 'cruci-invitar', icon: 'amigos' }); } catch (e) { toast(inviteError(e, friend.username), { type: 'info', id: 'cruci-invitar' }); }
      }
      await go('/crucigramas/sala/:code', { params: { code: snap.room.code } });
    } catch (e) { enterError(ctx, e, go); } finally { busy = false; }
  }
  function invite(f) {
    const m = openModal({
      title: '¿A qué jugáis?', size: 'sm', class: 'modal--cruci', content: h('p', `Creo la sala y aviso a ${f.username}.`),
      actions: ['race', 'duo'].map((mode) => Button({ label: MODE[mode].name, block: true, variant: mode === 'race' ? 'primary' : 'info', dataset: { act: mode }, onClick: () => { m.close(); return create(mode, f); } })),
    });
  }

  /* ---------- piezas ---------- */
  const band = h('div.cruc-online__sigue'), modes = h('div.cruc-modos', { role: 'group', aria: { label: 'Formas de jugar' } }), friendsEl = h('div.cruc-online__amigos');
  band.hidden = true;
  const code = h('section.cruc-codigo.cruc-papel', h('span.cruc-codigo__icono', { aria: { hidden: 'true' } }, icon('sala', { size: null })), h('div', h('h2', '¿Te han dado un código?'), h('p', 'Con 5 letras entras en la sala de tu amigo.')),
    Button({ label: 'Tengo un código', variant: 'info', dataset: { act: 'codigo' }, onClick: () => go('/unirse') }));
  const sends = h('button.cruc-buzon.cruc-papel', { type: 'button', 'on:click': () => { ctx.sfx.play('click'); go('/crucigramas/envios'); } });
  function paintSends() {
    const n = store.get('meta')?.notices?.crosswords?.sends ?? 0;
    mount(sends, h('span.cruc-buzon__icono', { aria: { hidden: 'true' } }, helpIconEl('send', { size: null })), h('span.cruc-buzon__texto', h('b', 'De tus amigos'), h('small', n ? (n === 1 ? 'Tienes 1 novedad' : `Tienes ${n} novedades`) : 'Los crucigramas que os enviáis')), n ? h('span.cruc-buzon__n', String(n)) : iconNode('next'));
  }
  function mode({ id, title, text, art, off, onClick }) {
    return h('button.cruc-modo', { type: 'button', class: [`es-${id}`, { 'es-apagado': off }], aria: { disabled: off ? 'true' : null }, dataset: { act: id }, 'on:click': () => {
      if (off) { ctx.sfx.play('error'); toast(ADULT, { type: 'info', id: 'online-bloqueo', icon: 'adultos' }); return; }
      ctx.sfx.play('clickBig'); onClick();
    } }, modeArt(art), h('span.cruc-modo__texto', h('b', title), h('small', text)), off ? h('span.cruc-modo__permiso', iconNode('adultos'), 'Pide permiso') : null);
  }
  function paintModes() {
    const rooms = s?.canRooms ?? true, quick = s?.canQuick ?? true;
    mount(modes,
      mode({ id: 'quick', art: 'quick', title: 'Buscar rival', text: 'Una carrera contra otro jugador de tu nivel.', off: !quick, onClick: () => go('/crucigramas/online/cola') }),
      mode({ id: 'race', art: 'race', title: MODE.race.name, text: MODE.race.text, off: !rooms, onClick: () => create('race') }),
      mode({ id: 'duo', art: 'duo', title: MODE.duo.name, text: MODE.duo.text, off: !rooms, onClick: () => create('duo') }));
    code.hidden = !rooms;
  }
  /** Una sala abierta o una búsqueda en marcha: la forma de volver. */
  function paintBand() {
    const room = s?.room, queue = s?.queue;
    band.hidden = !room && !queue;
    if (band.hidden) return;
    const playing = room && PLAYING.includes(room.phase);
    mount(band, h('span.cruc-online__sigue-texto', h('b', !room ? 'Estabas buscando rival' : playing ? '¡Tu partida sigue en marcha!' : `Sigues en la sala ${room.code}`), h('small', playing ? 'Vuelve antes de que se acabe.' : 'Puedes volver cuando quieras.')),
      Button({ label: 'Volver', icon: 'jugar', size: 'sm', dataset: { act: 'volver-sala' }, onClick: () => (room ? go('/crucigramas/sala/:code', { params: { code: room.code } }) : go('/crucigramas/online/cola')) }));
  }
  function paintFriends() {
    if (!friends) return;
    const rooms = s?.canRooms ?? true, on = friends.filter((f) => stateOf(f) !== 'offline').sort(byState);
    const nobody = (mood, text, action) => h('div.cruc-online__nadie', h('span', { aria: { hidden: 'true' } }, guideMapEl('campamento', { size: null, mood })), h('p', text), action);
    mount(friendsEl, h('h2', 'Amigos conectados'),
      !friends.length ? nobody('wave', 'Con amigos es más divertido. ¡Añade a los tuyos!', Button({ label: 'Buscar amigos', icon: 'buscar', size: 'sm', onClick: () => go('/amigos') }))
        : !on.length ? nobody('sleep', 'Ahora no hay ninguno. Crea una sala y pásales el código, o envíales un crucigrama.', null)
          : h('ul.cruc-online__lista', on.slice(0, 6).map((f) => h('li.cruc-enviar__fila', { dataset: { user: f.username } },
            h('span.cruc-enviar__avatar', avatarEl(f.equipped?.avatar ?? 'lumi', { size: null, frame: f.equipped?.frame ?? null }), RankBadge(f.level, { pin: true })),
            h('span.cruc-enviar__quien', h('b', f.username), h('small.cruc-estado', { class: `es-${stateOf(f)}` }, friendState(f))),
            stateOf(f) === 'online' && rooms ? Button({ label: 'Invitar', size: 'sm', ariaLabel: `Invitar a ${f.username}`, dataset: { act: 'invitar' }, onClick: () => invite(f) }) : null))));
  }

  /* ---------- toda la pantalla ---------- */
  const head = h('header.cruc-cabeza', h('div', h('h1', 'Crucigramas online'), h('p', 'Con tus amigos o contra un rival')), IconButton({ icon: 'amigos', label: 'Tus amigos', round: true, variant: 'secondary', onClick: () => go('/amigos') }));
  const side = h('aside.cruc-online__lado', friendsEl, sends);
  const grid = h('div.cruc-online__rejilla', h('div.cruc-online__centro', band, modes, code), side);
  let resting = null;
  function paint() {
    const off = s && !s.on;
    if (off) {
      // apagado por el profe: los envíos siguen (dependen de los crucigramas, no del juego en línea)
      if (!resting) { resting = RestingState(ctx, { title: 'Los crucigramas online están descansando', actions: Button({ label: 'Ir a los mapas', icon: 'aventura', href: '#/crucigramas/mapas', attrs: { 'data-autofocus': '' } }) }); mount(el, head, resting, h('div.cruc-online__solo', sends)); }
      paintSends();
      return;
    }
    if (resting || !el.contains(grid)) { resting = null; side.append(sends); mount(el, head, grid); }
    paintBand(); paintModes(); paintFriends(); paintSends();
    if (failed) { mount(band, h('span.cruc-online__sigue-texto', h('b', 'No hay conexión con el juego'), h('small', 'Comprueba el wifi. Lo vuelvo a intentar yo.')), Button({ label: 'Reintentar', size: 'sm', icon: 'recargar', onClick: load })); band.hidden = false; }
  }
  async function load() {
    try { await cr.connect({ timeout: 8000 }); s = await cr.refresh(); failed = null; } catch (e) { failed = e; }
    if (!ctx.signal.aborted) paint();
  }
  async function loadFriends() {
    try { friends = (await ctx.api.get('/friends', { signal: ctx.signal })).friends ?? []; rc.presenceGet().catch(() => {}); paintFriends(); } catch (e) {
      if (e?.name !== 'AbortError') mount(friendsEl, h('h2', 'Amigos conectados'), h('p', 'No se han podido cargar.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', onClick: loadFriends }));
    }
  }
  mount(friendsEl, h('h2', 'Amigos conectados'), SkeletonRows({ rows: 2 }));
  paint(); load(); loadFriends();
  fx.stagger([...modes.children, code, friendsEl, sends], { step: 60 });

  ctx.onCleanup(cr.on('session', (m) => { s = m; failed = null; paint(); }));
  ctx.onCleanup(cr.on('left', () => { if (s) { s = { ...s, room: null }; paintBand(); } }));
  ctx.onCleanup(rc.on('presence', paintFriends));
  ctx.onCleanup(rc.on('friends_update', loadFriends));
  ctx.onCleanup(store.subscribe('meta', paintSends));
  onControl(ctx, load);
  return el;
}
