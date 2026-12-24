// TriviGalaxia — piezas comunes de los crucigramas en línea (cruci-online, cruci-cola y cruci-sala).
//
//   MODE[mode]               nombre, frase y tope de cada modo          modeArt(kind)   su dibujo de fichas ('race' | 'duo' | 'quick')
//   colorOf(player)          su color en la sala, siempre el mismo      face(player)    su avatar con marco
//   enterError(ctx, e, go)   lo que se dice cuando no se puede crear, entrar o buscar: true si ya está dicho
//   askInvite(ctx, …)        ventana con los amigos conectados para invitarlos
import { h, mount } from '/js/core/dom.js';
import { Button, EmptyState, SkeletonRows, openModal, toast } from '/js/ui/index.js';
import { avatarEl } from '/js/art/index.js';
import { tileEl } from '/js/art/crucigramas/tablero.js';
import { offReason } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { cruciRooms as cr } from '/js/online/cruci-client.js';
import { RankBadge } from '/js/ui/rank.js';
import { CROSSWORD_ONLINE } from '/shared/crosswords.js';
import { gradeToDifficulty } from '/shared/constants.js';

export const ADULT = 'Pide a un adulto que lo active en la Zona de adultos.';
export const MODE = {
  race: { name: CROSSWORD_ONLINE.modes.race.name, text: 'De 2 a 6 jugadores. El mismo crucigrama para todos: a ver quién lo acaba antes.' },
  duo: { name: CROSSWORD_ONLINE.modes.duo.name, text: 'Dos jugadores y un solo tablero. Lo sacáis entre los dos.' },
};
/** Nivel con el que se crea una sala: el de su curso. */
export const myLevel = (ctx) => gradeToDifficulty(ctx.session.me?.grade ?? 3);

const COLORS = ['#B02A48', '#1F6F78', '#7A3FA0', '#2C5BB0', '#96480A', '#2B6E37'];
export const colorOf = (player) => COLORS[(Number(String(player.id).slice(1)) - 1 + COLORS.length) % COLORS.length] ?? COLORS[0];
export const face = (player, opts) => avatarEl(player.avatar ?? 'lumi', { size: null, frame: player.frame && player.frame !== 'basico' ? player.frame : null, ...opts });
export const rowsText = (n) => `${n} ${n === 1 ? 'fila' : 'filas'}`;

/** Fichas que cuentan el modo de un vistazo: dos tableros que compiten, uno de dos colores, o uno sin nadie enfrente todavía. */
export function modeArt(kind) {
  const row = (text, n, cls) => h('span.cruc-mini__fila', { class: cls }, [...text].map((l, i) => (i < n ? tileEl(l, 'bien') : h('i'))));
  const board = (cls, ...rows) => h('span.cruc-mini', { class: cls }, rows);
  const art = kind === 'duo' ? [board('es-duo', row('MANO', 4, 'es-a'), row('AMIGO', 5, 'es-b'), row('JUNTO', 5, 'es-a'), row('EQUIPO', 3, 'es-b'))]
    : [board('es-a', row('SOL', 3), row('MAR', 3), row('LUZ', 2)), board('es-b', ...(kind === 'quick' ? [row('???', 3), row('???', 0), row('???', 0)] : [row('SOL', 3), row('MAR', 1), row('LUZ', 0)]))];
  return h('span.cruc-modo__dibujo', { aria: { hidden: 'true' } }, art);
}

export function enterError(ctx, e, go) {
  const code = e?.details?.code;
  if (e?.code === 'already_in_room' && code) {
    toast('Ya tienes una partida en marcha. ¡Te llevo a ella!', { type: 'info', id: 'cruci-sala' });
    go(e.details.game === 'crosswords' ? '/crucigramas/sala/:code' : '/sala/:code', { params: { code } });
  } else if (offReason(e)) { toast(e.message, { type: 'info', id: 'apagado', icon: 'pausa' }); ctx.session.refresh(); }
  else if (e?.code === 'online_off' || e?.code === 'online_private_only') toast(ADULT, { type: 'info', id: 'online-bloqueo', icon: 'adultos' });
  else toast(e?.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y prueba otra vez.' : (e?.message ?? 'Ahora no se puede. Prueba otra vez.'), { type: 'error', id: 'cruci-sala' });
}

export const inviteError = (e, name) => ({
  friend_offline: `${name} ya no está conectado. Pásale el código de la sala.`,
  friend_unavailable: `${name} no puede jugar online ahora.`,
  already_in_room: `${name} ya está jugando. ¡Prueba luego!`,
  room_full: 'La sala está llena.',
}[e?.code] ?? e?.message ?? 'No se ha podido enviar la invitación.');

/** Cómo está ahora mismo un amigo: 'online' | 'playing' | 'offline'. */
export const stateOf = (f) => rc.presence.get(f.id) ?? (f.online ? 'online' : 'offline');
const ORDER = { online: 0, playing: 1, offline: 2 };
export const byState = (a, b) => ORDER[stateOf(a)] - ORDER[stateOf(b)] || a.username.localeCompare(b.username, 'es', { sensitivity: 'base' });
export const friendState = (f) => ({ online: 'Conectado', playing: 'Jugando', offline: 'No está' })[stateOf(f)];

/** Invitar desde la sala de espera. Se cierra sola si empieza la partida. */
export function openInvite(ctx) {
  const body = h('div.cruc-enviar', SkeletonRows({ rows: 3 }));
  const m = openModal({ title: 'Invitar a un amigo', size: 'sm', class: 'modal--cruci', content: body, actions: [Button({ label: 'Cerrar', variant: 'ghost', block: true, onClick: () => m.close() })] });
  const sent = new Map();         // userId → hasta cuándo vale (hora de aquí)
  let friends = null;
  function paint() {
    if (!friends || !m.isOpen) return;
    if (cr.room?.phase !== 'lobby') { m.close(); return; }
    if (!friends.length) {
      mount(body, EmptyState({ art: 'amigos', title: 'Aún no tienes amigos aquí', text: 'Mientras, puedes pasarles el código de la sala.' }));
      return;
    }
    const inside = new Set(cr.room.players.map((p) => p.userId));
    mount(body, h('ul.cruc-enviar__lista', [...friends].sort(byState).map((f) => {
      const here = inside.has(f.id), wait = (sent.get(f.id) ?? 0) > Date.now(), st = stateOf(f);
      return h('li.cruc-enviar__fila', { class: `es-${st}`, dataset: { user: f.username } },
        h('span.cruc-enviar__avatar', avatarEl(f.equipped?.avatar ?? 'lumi', { size: null, frame: f.equipped?.frame ?? null }), RankBadge(f.level, { pin: true })),
        h('span.cruc-enviar__quien', h('b', f.username), h('small.cruc-estado', { class: `es-${st}` }, friendState(f))),
        here ? h('span.cruc-enviar__hecho', '¡Está aquí!') : st === 'online'
          ? Button({ label: wait ? 'Invitado' : 'Invitar', size: 'sm', disabled: wait, ariaLabel: `Invitar a ${f.username}`, dataset: { act: 'invitar' }, onClick: async () => {
            try { const r = await cr.invite(f.id); sent.set(f.id, cr.toLocal(r.expiresAt ?? cr.serverNow() + 60_000)); ctx.sfx.play('whoosh'); } catch (e) { toast(inviteError(e, f.username), { type: 'info', id: 'cruci-invitar' }); }
            paint();
          } }) : null);
    })), h('p.cruc-enviar__pie', 'A quien no esté conectado, pásale el código.'));
  }
  const offs = [rc.on('presence', paint), cr.on('room', () => (cr.room ? paint() : m.close())), cr.on('invite_result', (r) => { if (!r.accepted) sent.delete(r.userId); paint(); })];
  const drop = () => m.close();
  ctx.signal.addEventListener('abort', drop, { once: true });
  m.closed.then(() => { offs.forEach((off) => off()); ctx.signal.removeEventListener('abort', drop); });
  Promise.all([ctx.api.get('/friends', { signal: ctx.signal }), rc.presenceGet().catch(() => null)]).then(([res]) => { friends = res.friends ?? []; paint(); }).catch((e) => {
    if (e?.name !== 'AbortError' && m.isOpen) mount(body, EmptyState({ kind: 'conexion', size: 130, title: 'No se han podido cargar tus amigos', text: 'Comprueba la conexión y prueba otra vez.' }));
  });
  return m;
}

/** Cambia el texto de un reloj solo si es otro y sin quitar ni poner nodos: a media partida, repintarlo cada poco le costaría un buen rato a un ordenador del cole. */
export function setClock(el, text) {
  const node = el.firstChild;
  if (!node) el.append(text); else if (node.data !== text) node.data = text;
}
