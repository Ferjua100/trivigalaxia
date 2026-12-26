// Clásicos · piezas comunes de sus pantallas: menú, crear, cola, partidas y sala (contrato: docs/CLASICOS.md §10).
//
//   claCss()                              las hojas de estilo de estas pantallas
//   Back({ label, onClick })              el botón redondo de volver · faceEl(persona, { i }) su cara, con el aro del color de su sitio
//   Bubble(texto)                         un bocadillo suelto
//   savedConfig() · saveConfig(config)    lo último que se eligió en este aparato
//   enterError(ctx, error, go)            el aviso que toca, o le lleva a la partida que ya tiene en marcha
//   toMine(ctx, table)                    lo mismo, si se ha visto antes de pedir nada
//   openRoom(ctx, config, { invite, replace })   crea la sala, invita si hace falta y va a ella
//   friendsOf(ctx) · stateOf(f) · STATE   los amigos, de más a menos disponibles · openInvite(env)   la ventana de invitar de la sala
//   emoteBar(ctx, { variant, anchor })    gestos y frases → { el, show(msg), destroy() }
//   seeTutorial(ctx, kind, { specials })  abre «Cómo se juega» y apunta que ya lo ha visto. specials: también las cartas especiales
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, EmptyState, SkeletonRows, openModal, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { RankBadge } from '/js/ui/rank.js';
import { offReason } from '/js/core/control.js';
import { SEAT_COLORS } from '/js/art/clasicos/mesa.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { tables } from '/js/online/tables-client.js';
import { EMOTES, QUICK_PHRASES } from '/shared/constants.js';
import { EmoteTray, floatEmote } from '/js/views/sala/comun.js';
import { ERRORS } from '/shared/clasicos/online.js';
import { defaultConfig, mergeConfig } from '/shared/clasicos/opciones.js';

export const claCss = () => Promise.all(['/js/art/art.css', '/css/views/clasicos.css', '/css/views/clasicos-sala.css', '/css/views/sala.css'].map((c) => useCss(c)));
export const GAME = 'cards', SLUG = 'cartas';
export const Back = ({ label = 'Volver', onClick }) => h('button.cla-volver', { type: 'button', aria: { label }, dataset: { act: 'volver' }, 'on:click': onClick }, icon('flecha-atras', { size: null }));
export const Bubble = (text) => h('p.cla-dice', text);

/** @param {object} person  de `people`, o { avatar, frame }   @param {{ i?: number }} o  su asiento */
export const avatarOf = (person) => avatarEl(person.avatar ?? 'lumi', { size: null, frame: person.frame && person.frame !== 'basico' ? person.frame : null });
export const faceEl = (person, { i = person.seat ?? 0 } = {}) => h('span.cla-cara', { style: { '--pc': SEAT_COLORS[i % SEAT_COLORS.length] } }, avatarOf(person));

/* ---------- lo último elegido ---------- */
const KEY = 'tg:clasicos:cartas';
export function savedConfig() {
  try { return mergeConfig(defaultConfig(), JSON.parse(localStorage.getItem(KEY) ?? '{}')).config; } catch { return defaultConfig(); }
}
export function saveConfig(config) { try { localStorage.setItem(KEY, JSON.stringify(config)); } catch { /* modo privado */ } }

/* ---------- entrar ---------- */
export const NO_WIFI = 'No hay conexión con el juego. Comprueba el wifi y prueba otra vez.';
export function enterError(ctx, e, go = ctx.navigate) {
  if (e?.code === 'already_in_room' && e.details?.code) {
    toast('Ya tienes una partida en marcha. ¡Te llevo a ella!', { type: 'info', id: 'clasicos' });
    go(...roomTarget(e.details));
  } else if (offReason(e)) { toast(e.message, { type: 'info', id: 'apagado', icon: 'pausa' }); ctx.session.refresh(); } else if (e?.code === 'online_off' || e?.code === 'online_private_only') toast(ERRORS[e.code], { type: 'info', id: 'online-bloqueo', icon: 'adultos' });
  else toast(e?.isNetwork ? NO_WIFI : e?.message ?? ERRORS[e?.code] ?? 'Ahora no se puede. Prueba otra vez.', { type: ['tables_full', 'emote_wait', 'not_enough_players', 'wrong_phase', 'rate_limited'].includes(e?.code) ? 'info' : 'error', id: 'clasicos' });
}
/** Al ponerse a buscar resulta que ya tenía una partida empezada: se dice, para que no parezca que ha encontrado a alguien, y a ella. */
export const toMine = (ctx, table) => enterError(ctx, { code: 'already_in_room', details: { game: 'classics', code: table.code } }, (path, o) => ctx.navigate(path, { ...o, replace: true }));
export async function openRoom(ctx, config, { invite = null, replace = false } = {}) {
  await tables.connect();
  const room = await tables.create(GAME, config);
  if (invite) await sendInvite(ctx, invite);
  await ctx.navigate('/clasicos/mesa/:code', { params: { code: room.code }, replace });
}

/* ---------- amigos ---------- */
export const STATE = { online: 'Conectado', playing: 'Jugando', offline: 'No está' }, ORDER = { online: 0, playing: 1, offline: 2 };
export const stateOf = (f) => rc.presence.get(f.id) ?? (f.online ? 'online' : 'offline');
export const byState = (list) => [...list].sort((a, b) => ORDER[stateOf(a)] - ORDER[stateOf(b)] || a.username.localeCompare(b.username, 'es'));
export async function friendsOf(ctx) {
  const [res] = await Promise.all([ctx.api.get('/friends', { signal: ctx.signal }), rc.presenceGet().catch(() => null)]);
  return res.friends ?? [];
}
export const friendFace = (f) => h('span.cla-cara.es-amigo', avatarOf({ avatar: f.equipped?.avatar, frame: f.equipped?.frame }), f.level ? RankBadge(f.level, { pin: true }) : null);

const inviteError = (e, name) => ({
  friend_offline: `${name} ya no está en línea. Pásale el código de la sala.`,
  friend_unavailable: e?.message ?? `${name} ahora no puede jugar en línea.`,
  already_in_room: `${name} ya está jugando. ¡Prueba luego!`,
}[e?.code] ?? (e?.isNetwork ? NO_WIFI : e?.message ?? 'No se ha podido enviar la invitación.'));
/** A quién se ha invitado hace poco, para no ofrecerlo otra vez: id → cuándo caduca. */
const invited = new Map();
tables.on('invite_result', (m) => invited.delete(m.userId));
export async function sendInvite(ctx, f) {
  try {
    const r = await tables.invite(f.id);
    invited.set(f.id, Date.now() + Math.max(1000, tables.left(r.expiresAt)));
    ctx.sfx.play('whoosh');
    toast(`Le hemos avisado a ${f.username}. En cuanto diga que sí, entra solo.`, { type: 'success', id: `inv-${f.id}`, icon: 'amigos' });
    return true;
  } catch (e) { toast(inviteError(e, f.username), { type: 'info', id: 'clasicos-invitar' }); return false; }
}
const waitingFor = (f) => (invited.get(f.id) ?? 0) > Date.now();

/** La ventana de invitar. Se cierra sola si se reparte o se acaba el sitio. */
export function openInvite({ ctx }) {
  const body = h('div.cla-invitar', SkeletonRows({ rows: 3 }));
  const m = openModal({ title: 'Invitar a la sala', size: 'sm', content: body, actions: [Button({ label: 'Cerrar', variant: 'ghost', block: true, onClick: () => m.close() })] });
  let friends = null;
  function paint() {
    if (!friends || !m.isOpen) return;
    if (tables.room?.phase !== 'lobby') { m.close(); return; }
    if (!friends.length) { mount(body, EmptyState({ art: 'amigos', title: 'Aún no tienes amigos aquí', text: 'Mientras, puedes pasarles el código de la sala.' })); return; }
    const inside = new Set(tables.room.people.map((p) => p.name)), keep = document.activeElement?.closest?.('li')?.dataset.user;
    mount(body, h('ul.cla-amigos__lista', byState(friends).map((f) => {
      const st = stateOf(f), wait = waitingFor(f);
      return h('li', { class: `es-${st}`, dataset: { user: f.username } }, friendFace(f), h('span.cla-amigos__quien', h('b', f.username), h('small', STATE[st])),
        inside.has(f.username) ? h('small', '¡Está aquí!') : st === 'online' ? Button({ label: wait ? 'Enviada' : 'Invitar', size: 'sm', disabled: wait, ariaLabel: `Invitar a ${f.username}`, dataset: { act: 'invitar' }, onClick: async () => { await sendInvite(ctx, f); paint(); } }) : null);
    })), h('p.cla-fino', 'A quien no esté conectado, pásale el código.'));
    if (keep) (body.querySelector(`li[data-user="${CSS.escape(keep)}"] .btn:not(:disabled)`) ?? m.el?.querySelector('.modal__actions .btn'))?.focus?.({ preventScroll: true });
  }
  const offs = [rc.on('presence', paint), tables.on('room', () => (tables.room ? paint() : m.close())), tables.on('invite_result', paint)];
  const drop = () => m.close();
  ctx.signal.addEventListener('abort', drop, { once: true });
  m.closed.then(() => { offs.forEach((off) => off()); ctx.signal.removeEventListener('abort', drop); });
  friendsOf(ctx).then((list) => { friends = list; paint(); }).catch((e) => {
    if (e?.name !== 'AbortError' && m.isOpen) mount(body, EmptyState({ kind: 'conexion', size: 130, title: 'No se han podido cargar tus amigos', text: 'Comprueba la conexión y prueba otra vez.' }));
  });
  return m;
}

/* ---------- cómo se juega ---------- */
const FLAGS = { cards: ['classicsCardsSeen'], calc: ['classicsCalcSeen'], all: ['classicsCardsSeen', 'classicsCalcSeen'] };
/** Los dibujos que aún no ha visto quien va a jugar así; null si ya los conoce. */
export function tutorialFor(me, calc) {
  const { classicsCardsSeen: cards, classicsCalcSeen: withCalc } = me?.flags ?? {};
  return calc ? (cards ? (withCalc ? null : 'calc') : 'all') : cards ? null : 'cards';
}
export async function seeTutorial(ctx, kind, { specials = false } = {}) {
  const { openTutorial } = await import('../clasicos-sala/tutorial.js');
  await openTutorial(kind, { back: ctx.session.me?.settings?.classicsBack ?? undefined, specials });
  const fresh = FLAGS[kind].filter((key) => !ctx.session.me?.flags?.[key]);
  if (!fresh.length) return;
  // en cuanto se ve vale para esta visita, aunque no haya llegado a la cuenta
  ctx.session.patch({ flags: { ...ctx.session.me.flags, ...Object.fromEntries(fresh.map((key) => [key, true])) } });
  for (const key of fresh) await ctx.api.post('/me/flags', { key, value: true }).catch(() => {});
}

/* ---------- gestos y frases (no hay chat) ---------- */
/** @param {(id: string) => Element|null} anchor  dónde sale el de cada persona */
export function emoteBar(ctx, { variant = 'bar', anchor = () => null } = {}) {
  const send = (kind, id) => tables.emote(kind, id).catch((e) => enterError(ctx, e));
  const el = EmoteTray({ variant, onEmote: (i) => send('emote', EMOTES[i]), onPhrase: (i) => send('phrase', QUICK_PHRASES[i]) });
  return {
    el,
    show({ from, kind, id }) {
      floatEmote(anchor(from), { kind, i: (kind === 'phrase' ? QUICK_PHRASES : EMOTES).indexOf(id) }, tables.room?.people.find((p) => p.id === from)?.name);
      if (from !== tables.room?.you.id) ctx.sfx.play('emote');
    },
    destroy() { el.close?.(); },
  };
}
