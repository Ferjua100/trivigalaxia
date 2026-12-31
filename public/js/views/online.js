// TriviGalaxia — CENTRO ONLINE · #/online   (con cromo)
//
// GET /api/online → tu liga (copa, trofeos y progreso a la siguiente), las entradas grandes (Batalla rápida →
// /online/cola · Sala privada → crea la sala y va a /sala/:code · El Gran Viaje → /online/viaje · Torneo → /torneo · Modo clase → /clase) y «Tengo un código» → /unirse.
// El Modo clase es solo para cuentas de profe (data.isTeacher, se activa en la Zona de adultos): para las demás la tarjeta
// sale apagada, sin candado, con «Para profes: se activa en la Zona de adultos» (y #/clase lo explica).
// A un lado: amigos conectados con «Invitar» (crea una sala privada y le manda la invitación) y las últimas partidas
// (GET /api/online/history). Si hay una sala o una cola a medias aparece la banda «Volver a tu sala».
// Control parental (canQuick / canRooms): lo que no está permitido se ve apagado, con una explicación amable.
// Lo que el profe ha apagado (Batalla rápida, Salas privadas) no sale: una línea lo cuenta (docs/CONTROL.md).
// `?retar=<apodo>` (lo usa la pantalla de amigos): invita a ese amigo nada más entrar.

import { h, mount, useCss, fx, countUp, fmtNumber, fmtOrdinal, fmtSigned } from '/js/core/dom.js';
import { Button, LinkButton, Panel, Stage, ModeCard, ProgressBar, SkeletonRows, Skeleton, EmptyState, RestingLine, toast } from '/js/ui/index.js';
import { copaEl } from '/js/art/torneo/copas.js';
import { trophyEl, ufoEl, rocketEl, planetEl, icon, guideEl } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { control, offReason, onControl } from '/js/core/control.js';
import { ws } from '/js/core/ws.js';
import { MODE_NAME, MODE_ICON, PLAYING, seatAvatar, leagueName } from './sala/comun.js';
import { RankBadge } from '/js/ui/rank.js';
import { TRIVIA_NAME } from '/shared/constants.js';

const ADULT_HINT = 'Pide a un adulto que lo active en la Zona de adultos.';

function ago(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.round(ms / 60000);
  if (!Number.isFinite(min) || min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const hrs = Math.round(min / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  const days = Math.round(hrs / 24);
  return days === 1 ? 'ayer' : `hace ${days} días`;
}

export default async function online(ctx) {
  await Promise.all([useCss('/css/views/online.css'), useCss('/css/views/sala.css')]);
  ctx.setTitle('Online');
  let data = null;             // GET /api/online
  let friends = null;          // GET /api/friends → friends[]
  let busy = false;            // creando sala (evita dobles clics)
  let retarDone = false;

  /* ---------- armazón ---------- */
  const band = h('div.online-band'); band.hidden = true;
  const heroBody = h('div.online-hero__body', Skeleton({ variant: 'circle', width: '7rem', height: '7rem' }), h('div.online-hero__text', Skeleton({ variant: 'text', lines: 3 })));
  const hero = Stage({ tone: 'aurora', class: 'online-hero', aria: { label: 'Tu liga' }, backdrop: [h('span.online-hero__rocket', rocketEl({ size: null, animated: true }))] }, heroBody);
  const quick = h('div.online-mode');
  const priv = h('div.online-mode');
  const viaje = h('div.online-mode');          // «El Gran Viaje» (docs/TABLERO-ONLINE.md)
  const torneo = h('div.online-mode');         // con amigos (docs/TORNEO.md); el de clase se abre en #/clase
  const klass = h('div.online-mode');
  const modes = h('div.online-modes', { role: 'group', aria: { label: 'Modos de juego online' } }, quick, priv, viaje, torneo, klass);
  const note = h('p.online-note'); note.hidden = true;
  const resting = h('div.online-resting');
  const joinBtn = Button({ label: 'Tengo un código', icon: 'sala', variant: 'secondary', dataset: { act: 'codigo' }, onClick: () => ctx.navigate('/unirse') });
  // los códigos de clase (6) no dependen del permiso online: el enlace sigue vivo aunque las salas estén apagadas
  const joinHint = h('span');
  const paintJoin = () => {
    if (ctx.session.me?.isTeacher) mount(joinHint, 'Entra en la sala de otra persona.');
    else mount(joinHint, control.modeOn('private') ? 'Con 5 letras, entras en una sala. Con 6, es de tu clase: ' : 'Con 5 letras, entras en la partida de tu profe. Con 6, es de tu clase: ', LinkButton({ label: 'unirme a mi clase', href: '#/mis-clases/unirse', class: 'online-join__class' }));
  };
  const join = h('div.online-join', h('span.online-join__icon', icon('sala', { size: null })), h('div.online-join__text', h('strong', '¿Te han dado un código?'), joinHint), joinBtn);
  const friendsBody = h('div.online-friends', SkeletonRows({ rows: 2 }));
  const friendsPanel = Panel({ pad: 'sm', title: 'Amigos conectados', icon: 'amigos', class: 'online-panel', actions: LinkButton({ label: 'Ver todos', onClick: () => ctx.navigate('/amigos') }) }, friendsBody);
  const historyBody = h('div.online-history', SkeletonRows({ rows: 3 }));
  const historyPanel = Panel({ pad: 'sm', title: 'Últimas partidas', icon: 'reloj', class: 'online-panel' }, historyBody);
  const main = h('div.online__main', hero, join, modes, resting, note);
  const side = h('div.online__side', friendsPanel, historyPanel);
  const root = h('section.view--wide.online', band, main, side);

  /* ---------- modos ---------- */
  const privateOn = () => control.modeOn('private');
  function paintModes() {
    quick.hidden = !control.modeOn('quick');
    priv.hidden = !privateOn();
    viaje.hidden = !control.modeOn('board');
    torneo.hidden = !control.modeOn('tournament');
    modes.dataset.n = 5 - quick.hidden - priv.hidden - viaje.hidden - torneo.hidden;
    mount(resting, RestingLine(ctx, [quick.hidden ? MODE_NAME.quick : null, priv.hidden ? 'Salas privadas' : null, viaje.hidden ? 'El Gran Viaje' : null, torneo.hidden ? 'Torneo' : null].filter(Boolean)));
    // sin nada más que elegir, a un alumno no se le enseña la tarjeta «Para profes»: lo suyo es el código
    klass.hidden = quick.hidden && priv.hidden && viaje.hidden && torneo.hidden && !ctx.session.me?.isTeacher;
    modes.hidden = klass.hidden;
    paintJoin();
    const canQuick = data ? data.canQuick && data.available : true;
    const canRooms = data ? data.canRooms && data.available : true;
    const why = () => { toast.info(data?.available === false ? 'El juego online no está disponible ahora mismo.' : ADULT_HINT, { id: 'online-bloqueo', icon: 'adultos' }); };
    mount(quick, ModeCard({
      title: 'Batalla rápida', sub: 'Contra otros jugadores (2-4) · ¡ganas trofeos!', tone: 'pink', size: 'lg', art: trophyEl(data?.trophies.league.id ?? 'bronce', { size: null }),
      locked: !canQuick, lockText: 'Pide permiso', onLocked: why, sound: 'clickBig', onClick: () => ctx.navigate('/online/cola'),
    }));
    mount(priv, ModeCard({
      title: 'Sala privada', sub: 'Crea una sala y juega con amigos', tone: 'blue', size: 'lg', art: ufoEl({ size: null, animated: true, beam: false }),
      locked: !canRooms, lockText: 'Pide permiso', onLocked: why, sound: 'clickBig', onClick: () => createRoom(),
    }));
    mount(viaje, ModeCard({
      title: 'El Gran Viaje', sub: 'Un tablero con dado, de 2 a 6', badge: 'Nuevo', tone: 'orange', size: 'lg', art: planetEl({ id: 'viaje', colors: ['#FFD65C', '#FF8A1F', '#7BE7F7'], style: 'rings' }, { size: null, face: true, animated: false }),
      locked: !canRooms, lockText: 'Pide permiso', onLocked: why, sound: 'clickBig', onClick: () => ctx.navigate('/online/viaje'),
    }));
    mount(torneo, ModeCard({
      title: 'Torneo', sub: 'Duelos y copas, de 4 a 16', badge: 'Nuevo', tone: 'gold', size: 'lg', art: copaEl('luna', { size: null }),
      locked: !canRooms, lockText: 'Pide permiso', onLocked: why, sound: 'clickBig', onClick: () => ctx.navigate('/torneo'),
    }));
    // Modo clase: solo para cuentas de profe (se activan en la Zona de adultos). Para las demás la tarjeta se ve
    // apagada y SIN candado (no es un premio que se consiga jugando): lleva a #/clase, que lo explica con calma.
    const teacher = data ? !!data.isTeacher : ctx.session.me?.isTeacher !== false;
    mount(klass, ModeCard({
      title: 'Modo clase', sub: teacher ? 'Para profes: toda la clase a la vez' : 'Para profes: se activa en la Zona de adultos', tone: 'teal', size: 'lg', art: icon('clase', { size: null }),
      class: teacher ? null : 'online-mode--profe-off', ariaLabel: teacher ? undefined : 'Modo clase. Para profes: se activa en la Zona de adultos.',
      locked: !canRooms, lockText: 'Pide permiso', onLocked: why, onClick: () => ctx.navigate('/clase'),
    }));
    joinBtn.setDisabled(!canRooms);
    join.classList.toggle('is-off', !canRooms);
    const locked = data && ((!canQuick && !quick.hidden) || !canRooms);
    note.hidden = !locked;
    if (locked) {
      const text = data.available === false ? 'El juego online no está disponible ahora mismo. Prueba dentro de un rato.'
        : !canRooms ? `El juego online está apagado. ${ADULT_HINT}` : `La Batalla rápida está apagada. ${ADULT_HINT}`;
      mount(note, icon('adultos', { size: 26 }), h('span', text), data.available === false ? null : LinkButton({ label: 'Zona de adultos', onClick: () => ctx.navigate('/adultos') }));
    }
  }

  async function createRoom(inviteFriend = null) {
    if (busy) return null;
    busy = true;
    let closeSlow = null;
    const slow = setTimeout(() => { closeSlow = toast.info('Conectando con el juego…', { id: 'online-sala', duration: 9000, sound: false }); }, 1200);   // sin red: que no parezca que el botón no hace nada
    try {
      await rc.connect({ timeout: 8000 });
      const snap = await rc.createRoom('private');
      clearTimeout(slow); closeSlow?.();
      if (inviteFriend) {
        try { await rc.invite(inviteFriend.id); toast.success(`¡Invitación enviada a ${inviteFriend.username}!`, { id: 'online-invite', icon: 'amigos' }); }
        catch (e) { toast.info(e.code === 'friend_offline' ? `${inviteFriend.username} ya no está conectado. Pásale el código de la sala.` : (e.message ?? 'No se ha podido enviar la invitación.'), { id: 'online-invite' }); }
      }
      await ctx.navigate('/sala/:code', { params: { code: snap.room.code } });
      return snap;
    } catch (e) {
      if (e.code === 'already_in_room' && e.details?.code) { toast.info('Ya tienes una partida en marcha. ¡Te llevo a ella!', { id: 'online-sala' }); await ctx.navigate(...roomTarget(e.details)); }
      else if (offReason(e)) { toast.info(e.message, { id: 'apagado', icon: 'pausa' }); ctx.session.refresh(); }
      else if (e.code === 'online_off') { toast.info(ADULT_HINT, { id: 'online-bloqueo', icon: 'adultos' }); load(); }
      else toast.error(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y prueba otra vez.' : (e.message ?? 'No se ha podido crear la sala. Prueba otra vez.'), { id: 'online-sala' });
      return null;
    } finally { clearTimeout(slow); busy = false; }
  }

  /* ---------- héroe: tu liga ---------- */
  function paintHero() {
    const t = data.trophies;
    const num = h('b.online-hero__num.t-num', '0');
    const next = t.nextLeague;
    mount(heroBody,
      h('div.online-hero__cup', trophyEl(t.league.id, { size: null, animated: true, title: `Copa de la Liga ${t.league.name}` })),
      h('div.online-hero__text',
        h('p.online-hero__label', 'Tu liga'),
        h('h1.online-hero__title', `Liga ${t.league.name}`),
        h('p.online-hero__trophies', icon('trofeo', { size: 30 }), num, h('span', t.trophies === 1 ? 'trofeo' : 'trofeos'), t.bestTrophies > t.trophies ? h('span.online-hero__best', `Tu récord: ${fmtNumber(t.bestTrophies)}`) : null),
        next
          ? h('div.online-hero__next', ProgressBar({ value: t.progress ?? 0, color: 'coin', size: 'md', ariaLabel: `Progreso hasta la Liga ${next.name}`, animateIn: true }),
            h('span', `Te faltan ${fmtNumber(next.missing)} ${next.missing === 1 ? 'trofeo' : 'trofeos'} para la `, h('b', `Liga ${next.name}`)))
          : h('p.online-hero__next', '¡Estás en la liga más alta de la galaxia!'),
        h('div.online-hero__links', LinkButton({ label: 'Ver clasificaciones', onClick: () => ctx.navigate('/clasificaciones') }))));
    countUp(num, 0, t.trophies, Math.min(900, 300 + t.trophies * 3));
  }

  /* ---------- banda «Volver a tu sala» ---------- */
  let bandKind = null;          // qué enseña la banda: 'room' | 'queue' | null
  let trip = null;              // sala de «El Gran Viaje» a medias: la cuenta su propio hub
  let tour = null;              // y torneo a medias: { code, kind, phase, role }
  function paintBand(room, inQueue) {
    if (!room && !inQueue && tour) room = { ...tour, mode: 'tournament' };
    if (!room && !inQueue && trip) room = { ...trip, mode: 'board' };
    bandKind = room ? (['board', 'tournament'].includes(room.mode) ? room.mode : 'room') : inQueue ? 'queue' : null;
    if (!room && !inQueue) { band.hidden = true; return; }
    let text, sub, to, label = 'Volver';
    if (room) {
      const playing = PLAYING.includes(room.phase);
      if (room.mode === 'board') {
        const going = !['lobby', 'finished'].includes(room.phase);
        text = going ? '¡Tu viaje sigue en marcha!' : `Sigues en la sala ${room.code}`; sub = going ? 'Vuelve antes de que se acabe.' : 'Te están esperando.'; to = roomTarget({ code: room.code, game: 'board' }); label = 'Volver al viaje';
      } else if (room.mode === 'tournament') {
        const host = room.kind === 'class' && room.role === 'host';
        text = room.phase === 'lobby' ? `Sigues en el torneo ${room.code}` : room.phase === 'finished' ? 'Vuestro torneo' : '¡Tu torneo sigue en marcha!';
        sub = room.phase === 'lobby' ? 'Te están esperando.' : room.phase === 'finished' ? 'Mira el cielo que habéis encendido.' : 'Tu sitio está guardado.';
        to = host ? ['/clase/torneo/:code', { params: { code: room.code } }] : roomTarget({ code: room.code, game: 'tournament' }); label = 'Volver al torneo';
      } else if (room.role === 'host' && room.mode === 'class') { text = 'Tu clase sigue abierta'; sub = `Código ${room.code}`; to = ['/clase/:code', { params: { code: room.code } }]; label = 'Volver a la clase'; }
      else {
        text = room.mode === 'quick' ? (playing ? '¡Tu batalla sigue en marcha!' : 'Tu última batalla') : playing ? '¡Tu partida sigue en marcha!' : `Sigues en ${room.mode === 'class' ? 'la clase' : 'la sala'} ${room.code}`;
        sub = playing ? 'Vuelve antes de que se acabe.' : room.phase === 'finished' ? 'Mira cómo ha quedado.' : 'Te están esperando.';
        to = ['/sala/:code', { params: { code: room.code } }]; label = 'Volver a tu sala';
      }
    } else { text = 'Estabas buscando rivales'; sub = 'La búsqueda sigue abierta en otra ventana o en otro dispositivo.'; to = ['/online/cola', {}]; label = 'Volver a la cola'; }
    mount(band, h('span.online-band__icon', icon(room ? room.mode === 'tournament' ? 'bandera' : MODE_ICON[room.mode] ?? 'sala' : 'online', { size: null })), h('div.online-band__text', h('strong', text), h('span', sub)),
      Button({ label, icon: 'jugar', size: 'sm', variant: 'success', dataset: { act: 'volver-sala' }, onClick: () => ctx.navigate(to[0], to[1]) }));
    const was = band.hidden;
    band.hidden = false;
    if (was) fx.slideUp?.(band);
  }

  // Al salir de la cola con «atrás» el `queue_leave` puede llegar al servidor después de este GET /api/online, que aún
  // dice inQueue. Un session_get por el mismo WebSocket sale DESPUÉS del queue_leave, así que su respuesta ya es la buena.
  /** La sala de un `session`. Un duelo no lo es: el sitio es el del torneo (`to_session`). */
  const seated = (s) => (s.room?.role && s.room.mode !== 'duel' ? s.room : null);
  function confirmQueue() {
    rc.connect().then(() => rc.sessionGet()).then((s) => { if (data) paintBand(seated(s), !!s.queue); }).catch(() => {});
  }

  /* ---------- amigos conectados ---------- */
  const stateOf = (f) => rc.presence.get(f.id) ?? (f.online ? 'online' : 'offline');
  function paintFriends() {
    if (!friends) return;
    const canRooms = data ? data.canRooms : true;
    if (!friends.length) {
      mount(friendsBody, h('div.online-empty', guideEl({ size: 64, mood: 'wave' }), h('p', 'Con amigos es más divertido. ¡Añade a los tuyos con su apodo!'), Button({ label: 'Buscar amigos', icon: 'buscar', size: 'sm', variant: 'secondary', onClick: () => ctx.navigate('/amigos') })));
      return;
    }
    const on = friends.filter((f) => stateOf(f) !== 'offline').sort((a, b) => (stateOf(a) === 'playing') - (stateOf(b) === 'playing') || a.username.localeCompare(b.username, 'es'));
    if (!on.length) {
      mount(friendsBody, h('div.online-empty', guideEl({ size: 64, mood: 'sleep' }), h('p', `Ahora no hay ningún amigo conectado. Tienes ${friends.length === 1 ? '1 amigo' : `${friends.length} amigos`}.`)));
      return;
    }
    mount(friendsBody, h('ul.online-rows', on.slice(0, 5).map((f) => {
      const st = stateOf(f);
      return h('li.online-row', { dataset: { user: f.username } },
        h('span.online-row__avatar', seatAvatar(f, null), RankBadge(f.level, { pin: true })),       // insignia de rango, prendida en el avatar
        h('span.online-row__who', h('strong', f.username), h('span', { class: ['online-row__state', `is-${st}`] }, h('i', { aria: { hidden: 'true' } }), st === 'playing' ? 'Jugando' : `Nivel ${f.level} · ${leagueName(f.league)}`)),
        st === 'online' && privateOn()
          ? Button({ label: 'Invitar', icon: 'anadir', size: 'sm', disabled: !canRooms, ariaLabel: `Invitar a ${f.username} a una sala`, dataset: { act: 'invitar' }, onClick: () => createRoom(f) })
          : null);
    })), on.length > 5 ? h('p.online-more', `y ${on.length - 5} más`) : null);
  }
  async function loadFriends() {
    try {
      const res = await ctx.api.get('/friends', { signal: ctx.signal });
      friends = res.friends ?? [];
      paintFriends();
      retar();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      mount(friendsBody, h('div.online-empty', h('p', 'No se han podido cargar tus amigos.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', onClick: () => { mount(friendsBody, SkeletonRows({ rows: 2 })); loadFriends(); } })));
    }
  }
  function retar() {
    const name = ctx.query.retar;
    if (!name || retarDone || !friends || !data) return;
    retarDone = true;
    const f = friends.find((x) => x.username.toLowerCase() === String(name).toLowerCase());
    if (!f) { toast.info(`No encuentro a ${name} entre tus amigos.`, { id: 'online-invite' }); return; }
    if (!privateOn()) { toast.info('Las salas privadas están descansando: tu profe las ha apagado por ahora.', { id: 'apagado', icon: 'pausa' }); return; }
    if (!data.canRooms) { toast.info(ADULT_HINT, { id: 'online-bloqueo', icon: 'adultos' }); return; }
    if (stateOf(f) !== 'online') { toast.info(stateOf(f) === 'playing' ? `${f.username} está en mitad de una partida. ¡Prueba luego!` : `${f.username} no está conectado ahora. Crea una sala y pásale el código.`, { id: 'online-invite', duration: 6000 }); return; }
    createRoom(f);
  }

  /* ---------- últimas partidas ---------- */
  let historyKey = null;
  async function loadHistory(quiet = false) {
    try {
      const res = await ctx.api.get('/online/history?limit=5', { signal: ctx.signal });
      const list = res.matches ?? [];
      const key = list.map((m) => `${m.id}:${m.finishedAt ?? ''}`).join('|');
      if (quiet && key === historyKey) return;      // repaso silencioso: solo repinta si hay novedades
      historyKey = key;
      if (!list.length) {
        mount(historyBody, h('div.online-empty', guideEl({ size: 64, mood: 'point' }), h('p', `Aquí verás tus partidas online de ${TRIVIA_NAME}. ` + (control.modeOn('quick') ? '¡Estrena tu liga con una Batalla rápida!' : ''))));
        return;
      }
      mount(historyBody, h('ul.online-rows', list.slice(0, 5).map((m) => {
        const abandoned = m.ended === 'abandoned';
        const delta = m.mode === 'quick' && m.trophiesDelta ? h('span', { class: ['online-row__delta', m.trophiesDelta > 0 ? 'is-up' : 'is-down'] }, icon('trofeo', { size: 16 }), fmtSigned(m.trophiesDelta)) : null;
        return h('li.online-row.online-row--match', { class: { 'is-won': m.won } },
          h('span.online-row__mode', icon(MODE_ICON[m.mode] ?? 'online', { size: null })),
          h('span.online-row__who', h('strong', MODE_NAME[m.mode] ?? 'Partida'), h('span.online-row__state', abandoned ? 'Sin terminar' : `${fmtOrdinal(m.place)} de ${m.playerCount} · ${ago(m.finishedAt ?? m.startedAt)}`)),
          h('span.online-row__end', h('span.online-row__score.t-num', icon('estrella', { size: 18 }), fmtNumber(m.score ?? 0)), delta));
      })));
    } catch (e) {
      if (e?.name === 'AbortError' || quiet) return;
      mount(historyBody, h('div.online-empty', h('p', 'No se han podido cargar tus partidas.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', onClick: () => { mount(historyBody, SkeletonRows({ rows: 3 })); loadHistory(); } })));
    }
  }

  /* ---------- carga ---------- */
  async function load() {
    try {
      data = await ctx.api.get('/online', { query: { torneo: 1 }, signal: ctx.signal });
      paintHero();
      paintModes();
      tour = data.room?.mode === 'tournament' ? data.room : null;
      paintBand(tour ? null : data.room, data.inQueue);
      if (data.inQueue && !data.room) confirmQueue();
      paintFriends();
      retar();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      mount(heroBody, EmptyState({ kind: 'conexion', size: 130, title: 'No se ha podido cargar tu liga', text: 'Comprueba la conexión y prueba otra vez.',
        action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => { mount(heroBody, Skeleton({ variant: 'circle', width: '7rem', height: '7rem' }), h('div.online-hero__text', Skeleton({ variant: 'text', lines: 3 }))); load(); } }) }));
    }
  }
  paintModes();
  load(); loadFriends(); loadHistory();

  // en vivo: presencia de amigos, sala a medias y control parental
  rc.connect().then(() => { ws.send('bd_session_get', {}, { queue: false }); ws.send('to_session', {}, { queue: false }); return rc.presenceGet(); }).catch(() => {});
  ctx.onCleanup(rc.on('bd_session', (m) => { trip = m.room ?? null; if (data && (trip || bandKind === 'board')) paintBand(null, false); }));
  for (const type of ['to_session', 'to_left', 'to_kicked', 'to_closed']) ctx.onCleanup(rc.on(type, (m) => { tour = m.room ?? null; if (data && (tour || bandKind === 'tournament')) paintBand(null, false); }));
  ctx.onCleanup(rc.on('presence', paintFriends));
  ctx.onCleanup(rc.on('session', (s) => { if (data) paintBand(seated(s), !!s.queue); }));
  ctx.onCleanup(rc.on('queue', (m) => { if (data && m.status !== 'waiting' && bandKind === 'queue') paintBand(null, false); }));
  ctx.onCleanup(rc.on('permission', () => load()));
  onControl(ctx, () => { paintModes(); load(); });
  ctx.onCleanup(rc.on('teacher', () => load()));
  ctx.onCleanup(rc.on('friends_update', () => loadFriends()));
  // una batalla que dejaste a medias entra en el historial cuando termina: repaso tranquilo cada 20 s y al volver a la pestaña
  ctx.interval(() => { if (data && !document.hidden) loadHistory(true); }, 20000);
  ctx.on(document, 'visibilitychange', () => { if (data && !document.hidden) loadHistory(true); });

  fx.stagger([hero, quick, priv, viaje, torneo, klass, join, friendsPanel, historyPanel], { step: 60 });
  return { el: root };
}
