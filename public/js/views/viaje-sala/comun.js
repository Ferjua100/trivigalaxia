// TriviGalaxia · «El Gran Viaje» · PIEZAS COMUNES de la sala: ficha de un jugador, avisos de error, gestos y frases, cuenta atrás, invitar.
// Contrato: docs/TABLERO-ONLINE.md §10.
//
//   faceOf(player, { i, tag })        su avatar con su color y su forma (i: su sitio; tag: con el nombre al lado)
//   styled(player, i)                 el jugador con lo que piden las piezas del tablero: { …player, color, shape }
//   enterError(ctx, error, go)        el aviso que toca, o le lleva a la sala en la que ya está
//   Clock({ label, urgent, soon })    barra y segundos de una fase → { el, set({ endsAt, ms } | null), destroy() }
//   EmoteBar(env, { variant, anchor }) gestos y frases (no hay chat) → { el, show(msg), destroy() }
//   openInvite(env)                   ventana con los amigos conectados
import { h, mount, listText, reducedMotion } from '/js/core/dom.js';
import { Button, EmptyState, SkeletonRows, openModal, toast } from '/js/ui/index.js';
import { avatarEl } from '/js/art/index.js';
import { shapeEl, PLAYER_STYLES } from '/js/art/tablero.js';
import { BOARD_TIMES } from '/shared/tablero/online.js';
import { offReason } from '/js/core/control.js';
import { ws } from '/js/core/ws.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { RankBadge } from '/js/ui/rank.js';
import { EmoteTray, floatEmote } from '/js/views/sala/comun.js';

export const ADULT = 'Pide a un adulto que lo active en la Zona de adultos.';
const NAME = 'Pájaro sin nombre';
export const styled = (player, i) => ({ ...player, name: player.name ?? NAME, avatar: player.avatar ?? 'lumi', ...PLAYER_STYLES[i % PLAYER_STYLES.length] });
export const listOf = (names) => listText(names);

/** @param {object} player  de room.players, o ya con styled()   @param {{ i?:number, tag?:boolean }} o */
export function faceOf(player, { i = 0, tag = false } = {}) {
  const p = player.color ? player : styled(player, i);
  const face = h('span.via-cara', { style: { '--pc': p.color } }, avatarEl(p.avatar, { size: null, frame: p.frame && p.frame !== 'basico' ? p.frame : null }), shapeEl(p, { size: null }));
  return tag ? h('span.via-quien', { style: { '--pc': p.color } }, face, h('b', p.name)) : face;
}

export function enterError(ctx, e, go) {
  if (e?.code === 'already_in_room' && e.details?.code) {
    toast('Ya tienes una partida en marcha. ¡Te llevo a ella!', { type: 'info', id: 'viaje-sala' });
    go(...roomTarget(e.details));
  } else if (offReason(e)) { toast(e.message, { type: 'info', id: 'apagado', icon: 'pausa' }); ctx.session.refresh(); } else if (e?.code === 'online_off' || e?.code === 'online_private_only') toast(ADULT, { type: 'info', id: 'online-bloqueo', icon: 'adultos' });
  else toast(e?.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y prueba otra vez.' : (e?.message ?? 'Ahora no se puede. Prueba otra vez.'), { type: e?.code === 'packs_short' ? 'info' : 'error', id: 'viaje-sala' });
}

const LAST_MS = BOARD_TIMES.lastMs ?? 15_000;      // una pestaña de antes no lo tiene
/** Lo que queda de una fase. El minuto para decidir no se ve hasta los últimos LAST_MS, sin mover nada; entonces, `soon()`. `urgent(s)`: los cinco últimos. La barra la mueve el navegador solo (transform); los segundos se miran cuatro veces por segundo. */
export function Clock({ label = 'Tiempo', urgent = null, soon = null } = {}) {
  const num = h('b.via-reloj__n'), fill = h('i'), el = h('div.via-reloj', { role: 'timer', aria: { label, live: 'off' } }, h('span.via-reloj__barra', { aria: { hidden: 'true' } }, fill), num);
  let timer = 0, anim = null, now = null, last = null;
  const stop = () => { clearInterval(timer); timer = 0; anim?.cancel(); anim = null; };
  function tick() {
    const left = Math.max(0, now.endsAt - ws.serverNow()), s = Math.ceil(Math.min(left, now.ms) / 1000), hide = now.of > now.ms && left > now.ms;
    if (el.classList.contains('es-luego') !== hide) { el.classList.toggle('es-luego', hide); if (!hide && last !== null) soon?.(); }
    if (s === last) return;
    if (last !== null && s <= 5 && s > 0 && s < last) urgent?.(s);
    last = s; num.textContent = String(s);
    el.classList.toggle('es-poco', s <= 5);
    if (reducedMotion()) fill.style.transform = `scaleX(${Math.min(1, left / now.ms).toFixed(3)})`;
    if (left <= 0) { clearInterval(timer); timer = 0; }
  }
  const api = {
    el,
    /** `endsAt`, hora del servidor. Mientras duran las animaciones la barra espera llena. null: se esconde. */
    set(next) {
      if (next && now && next.endsAt === now.endsAt && next.ms === now.of && timer) return api;
      stop(); now = next?.endsAt && next.ms > 0 ? { endsAt: next.endsAt, of: next.ms, ms: Math.min(next.ms, LAST_MS) } : null; last = null;
      el.hidden = !now;
      if (!now) return api;
      timer = setInterval(tick, 250); tick();
      const left = Math.max(0, now.endsAt - ws.serverNow());
      if (!reducedMotion() && left > 0) anim = fill.animate([{ transform: `scaleX(${Math.min(1, left / now.ms)})` }, { transform: 'scaleX(0)' }], { duration: Math.min(left, now.ms), delay: Math.max(0, left - now.ms), fill: 'both', easing: 'linear' });
      return api;
    },
    destroy: stop,
  };
  el.hidden = true;
  return api;
}

export function EmoteBar({ ctx, br }, { variant = 'compact', anchor = () => null } = {}) {
  const el = EmoteTray({ variant, onEmote: (i) => br.emote('emote', i), onPhrase: (i) => br.emote('phrase', i) });
  return {
    el,
    show(m) {
      floatEmote(anchor(m.playerId), m, br.room?.players.find((p) => p.id === m.playerId)?.name);
      if (m.playerId !== br.you?.id) ctx.sfx.play('emote');
    },
    destroy() { el.close?.(); },
  };
}

/* ---------- invitar ---------- */
const inviteError = (e, name) => ({
  friend_offline: `${name} ya no está conectado. Pásale el código de la sala.`,
  friend_unavailable: `${name} no puede jugar a esto ahora.`,
  already_in_room: `${name} ya está jugando. ¡Prueba luego!`,
  room_full: 'La sala está llena.',
}[e?.code] ?? e?.message ?? 'No se ha podido enviar la invitación.');
const stateOf = (f) => rc.presence.get(f.id) ?? (f.online ? 'online' : 'offline');
const ORDER = { online: 0, playing: 1, offline: 2 }, STATE = { online: 'Conectado', playing: 'Jugando', offline: 'No está' };

/** Se cierra sola si empieza la partida. */
export function openInvite({ ctx, br }) {
  const body = h('div.via-invitar', SkeletonRows({ rows: 3 }));
  const m = openModal({ title: 'Invitar a la sala', size: 'sm', content: body, actions: [Button({ label: 'Cerrar', variant: 'ghost', block: true, onClick: () => m.close() })] });
  let friends = null;
  function paint() {
    if (!friends || !m.isOpen) return;
    if (br.room?.phase !== 'lobby') { m.close(); return; }
    if (!friends.length) { mount(body, EmptyState({ art: 'amigos', title: 'Aún no tienes amigos aquí', text: 'Mientras, puedes pasarles el código de la sala.' })); return; }
    const inside = new Set(br.room.players.map((p) => p.userId)), invited = new Set(br.you.invited);
    mount(body, h('ul.via-invitar__lista', [...friends].sort((a, b) => ORDER[stateOf(a)] - ORDER[stateOf(b)] || a.username.localeCompare(b.username, 'es')).map((f) => {
      const st = stateOf(f), wait = invited.has(f.id);
      return h('li', { class: `es-${st}`, dataset: { user: f.username } },
        h('span.via-invitar__cara', avatarEl(f.equipped?.avatar ?? 'lumi', { size: null, frame: f.equipped?.frame && f.equipped.frame !== 'basico' ? f.equipped.frame : null }), RankBadge(f.level, { pin: true })),
        h('span.via-invitar__quien', h('b', f.username), h('small', STATE[st])),
        inside.has(f.id) ? h('span', '¡Está aquí!') : st === 'online' ? Button({ label: wait ? 'Invitado' : 'Invitar', size: 'sm', disabled: wait, ariaLabel: `Invitar a ${f.username}`, dataset: { act: 'invitar' }, onClick: async () => {
          try { await br.invite(f.id); if (br.you && !br.you.invited.includes(f.id)) br.you.invited.push(f.id); ctx.sfx.play('whoosh'); } catch (e) { toast(inviteError(e, f.username), { type: 'info', id: 'viaje-invitar' }); }
          paint();
        } }) : null);
    })), h('p.via-invitar__pie', 'A quien no esté conectado, pásale el código.'));
  }
  const offs = [rc.on('presence', paint), br.on('room', () => (br.room ? paint() : m.close())), br.on('invite_result', paint)];
  const drop = () => m.close();
  ctx.signal.addEventListener('abort', drop, { once: true });
  m.closed.then(() => { offs.forEach((off) => off()); ctx.signal.removeEventListener('abort', drop); });
  Promise.all([ctx.api.get('/friends', { signal: ctx.signal }), rc.presenceGet().catch(() => null)]).then(([res]) => { friends = res.friends ?? []; paint(); }).catch((e) => {
    if (e?.name !== 'AbortError' && m.isOpen) mount(body, EmptyState({ kind: 'conexion', size: 130, title: 'No se han podido cargar tus amigos', text: 'Comprueba la conexión y prueba otra vez.' }));
  });
  return m;
}
