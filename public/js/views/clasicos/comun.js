// Clásicos · piezas comunes de sus pantallas: menú, crear, cola, partidas y sala (contrato: docs/CLASICOS.md §10).
//
//   claCss()                              las hojas de estilo de estas pantallas
//   Back({ label, text, onClick })        el botón redondo de volver (con `text`, se ve a dónde lleva; `label` lo dice entero) · faceEl(persona, { i }) su cara, con el aro del color de su sitio
//   Bubble(texto)                         un bocadillo suelto
//   savedConfig() · saveConfig(config)    lo último que se eligió en este aparato
//   enterError(ctx, error, go)            el aviso que toca, o le lleva a la partida que ya tiene en marcha
//   toMine(ctx, table)                    lo mismo, si se ha visto antes de pedir nada
//   openRoom(ctx, config, { invite, ask, replace, game, group })   crea la sala y va a ella. invite: a quién se invita ya · ask: que se abra la ventana de invitar · game: 'cards' si no se dice · group: de qué clase, si el juego es de clase
//   friendsOf(ctx) · stateOf(f) · STATE   los amigos, de más a menos disponibles · openInvite(env)   la ventana de invitar de la sala; con `env.mates`, solo esas amistades (en un juego de clase, las de esa clase)
//   emoteBar(ctx, { variant, anchor })    gestos y frases → { el, show(msg), destroy() }
//   seeTutorial(ctx, kind, { specials })  abre «Cómo se juega» y apunta que ya lo ha visto. specials: también las cartas especiales
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, SkeletonRows, openModal, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { RankBadge } from '/js/ui/rank.js';
import { offReason } from '/js/core/control.js';
import { SEAT_COLORS } from '/js/art/clasicos/mesa.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { tables } from '/js/online/tables-client.js';
import { EMOTES, QUICK_PHRASES } from '/shared/constants.js';
import { CopyButton, EmoteTray, floatEmote } from '/js/views/sala/comun.js';
import { ERRORS } from '/shared/clasicos/online.js';
import { defaultConfig, mergeConfig } from '/shared/clasicos/opciones.js';
import { invitaAlLlegar, salaAparte } from './volver.js';

export const claCss = () => Promise.all(['/js/art/art.css', '/css/views/clasicos.css', '/css/views/clasicos-sala.css', '/css/views/sala.css'].map((c) => useCss(c)));
export const GAME = 'cards', SLUG = 'cartas';
export const Back = ({ label = 'Volver', text = '', onClick }) => h('button.cla-volver', { type: 'button', class: { 'con-texto': !!text }, aria: { label }, dataset: { act: 'volver' }, 'on:click': onClick }, icon('flecha-atras', { size: null }), text ? h('span', text) : null);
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
/** Los que no son un fallo: se dicen, sin asustar. */
const SOFT = ['tables_full', 'emote_wait', 'not_enough_players', 'wrong_phase', 'rate_limited', 'no_class', 'other_class', 'other_table', 'class_wait', 'class_off'];
export function enterError(ctx, e, go = ctx.navigate) {
  if (e?.code === 'already_in_room' && e.details?.code) {
    toast('Ya tienes una partida en marcha. ¡Te llevo a ella!', { type: 'info', id: 'clasicos' });
    go(...roomTarget(e.details));
  } else if (offReason(e)) { toast(e.message, { type: 'info', id: 'apagado', icon: 'pausa' }); ctx.session.refresh(); } else if (e?.code === 'online_off' || e?.code === 'online_private_only') toast(ERRORS[e.code], { type: 'info', id: 'online-bloqueo', icon: 'adultos' });
  else toast(e?.isNetwork ? NO_WIFI : e?.message ?? ERRORS[e?.code] ?? 'Ahora no se puede. Prueba otra vez.', { type: SOFT.includes(e?.code) ? 'info' : 'error', id: 'clasicos' });
}
/** Al ponerse a buscar resulta que ya tenía una partida empezada: se dice, para que no parezca que ha encontrado a alguien, y a ella. */
export const toMine = (ctx, table) => enterError(ctx, { code: 'already_in_room', details: { game: 'classics', code: table.code } }, (path, o) => ctx.navigate(path, { ...o, replace: true }));
export async function openRoom(ctx, config, { invite = null, ask = false, replace = false, game = GAME, group = null } = {}) {
  await tables.connect();
  const room = await tables.create(game, config, { group });
  if (invite) await sendInvite(ctx, invite);
  if (ask) invitaAlLlegar(room.code);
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
/** A quién se ha invitado y aún no ha contestado: id → { code, timer }. Es de esa sala: en otra se puede invitar otra vez. */
const invited = new Map(), windows = new Set();      // windows: las ventanas de invitar abiertas, que se repintan
const waitingFor = (f) => { const one = invited.get(f.id); return !!one && one.code === tables.room?.code; };
function answered(id) { clearTimeout(invited.get(id)?.timer); invited.delete(id); for (const paint of windows) paint(); }
tables.on('invite_result', (m) => answered(m.userId));
export async function sendInvite(ctx, f) {
  try {
    const r = await tables.invite(f.id), code = tables.room?.code;
    clearTimeout(invited.get(f.id)?.timer);
    // se le acaba el minuto sin contestar (estará jugando a otra cosa): se dice, y se puede probar otra vez
    invited.set(f.id, { code, timer: setTimeout(() => {
      answered(f.id);
      const { room } = tables;
      if (room?.code === code && room.phase === 'lobby' && !room.people.some((p) => p.name === f.username)) toast(`${f.username} no ha contestado. Puedes invitarle otra vez.`, { type: 'info', id: `inv-${f.id}`, icon: 'amigos' });
    }, Math.max(1000, tables.left(r.expiresAt))) });
    ctx.sfx.play('whoosh');
    toast(`Le hemos avisado a ${f.username}. En cuanto diga que sí, entra solo.`, { type: 'success', id: `inv-${f.id}`, icon: 'amigos' });
    return true;
  } catch (e) { toast(inviteError(e, f.username), { type: 'info', id: 'clasicos-invitar' }); return false; }
}

/** El código, con sus dos botones de copiar: a quien no está conectado o no es de tus amigos se le dice. `hint`: un párrafo que dice a quién. */
function codeCard(code, hint) {
  const copied = (ok, text) => toast(ok ? text : `No se ha podido copiar. El código es ${code}.`, { type: ok ? 'success' : 'info', id: 'sala-copia', icon: ok ? 'copiar' : undefined });
  return h('section.cla-invitar__codigo', hint, h('b', { aria: { label: `Código ${[...code].join(' ')}` }, role: 'img' }, code),
    h('div', CopyButton({ label: 'Copiar código', text: code, variant: 'info', onCopy: (ok) => copied(ok, '¡Código copiado! Pásaselo a quien quieras.') }),
      CopyButton({ label: 'Copiar enlace', icon: 'compartir', variant: 'info', text: `${location.origin}/#/unirse/${code}`, onCopy: (ok) => copied(ok, '¡Enlace copiado! Quien lo abra entrará en tu sala.') })));
}
/**
 * La ventana de invitar: primero quien puede venir ahora, con su botón; luego el código, y debajo quien no está. Se cierra sola si se reparte.
 * Se pinta una vez, y luego solo cambia la fila de quien cambia: si no, al conectarse alguien se perdería el foco, o el toque que está a medias.
 */
export function openInvite({ ctx, go = ctx.navigate, mates = null }) {
  const { code = '' } = tables.room ?? {}, body = h('div.cla-invitar', SkeletonRows({ rows: 3 }));
  const m = openModal({ title: 'Invitar a un amigo', size: 'sm', class: 'es-invitar-a', content: body, actions: [Button({ label: 'Cerrar', variant: 'ghost', block: true, onClick: () => m.close() })] });
  const inviteTo = (f, wait) => Button({ label: wait ? 'Enviada' : 'Invitar', size: 'sm', disabled: wait, ariaLabel: wait ? `Invitación enviada a ${f.username}` : `Invitar a ${f.username}`, dataset: { act: 'invitar' }, onClick: async () => { await sendInvite(ctx, f); paint(); } });
  /** A buscar amigos sin dejar la sala: una banda trae de vuelta. */
  const find = Button({ label: 'Buscar amigos', icon: 'buscar', variant: 'info', block: true, dataset: { act: 'buscar-amigos' }, onClick: async () => { salaAparte(code); m.close(); await go('/amigos'); } });
  const nobody = h('p.cla-invitar__nadie'), near = h('ul.cla-amigos__lista', { aria: { label: 'Amigos conectados' } }), hint = h('p'), card = codeCard(code, hint);
  const seek = h('div.cla-invitar__buscar', h('p', 'O búscalos para tenerlos en tu lista. Tu sala te espera abierta.'), find), title = h('h3', 'Ahora no están'), far = h('ul.cla-amigos__lista', { aria: { label: 'Amigos que no están conectados' } });
  const rows = new Map();          // id → { el, key }
  let friends = null;
  /** Quien llega, al final: con la lista delante, lo que se iba a tocar no se mueve. */
  function fill(list, els) { list.hidden = !els.length; for (const li of [...list.children]) if (!els.includes(li)) li.remove(); list.append(...els.filter((el) => el.parentElement !== list)); }
  function paint() {
    if (!friends || !m.isOpen) return;
    if (tables.room?.phase !== 'lobby') { m.close(); return; }
    const inside = new Set(tables.room.people.map((p) => p.name)), here = [], away = [], at = body.contains(document.activeElement) ? document.activeElement : null, who = at?.closest('li')?.dataset.user ?? '';
    if (!rows.size) { mount(near); mount(far); }
    for (const f of byState(friends)) {
      const st = stateOf(f), sits = inside.has(f.username), wait = waitingFor(f), key = `${st}·${sits}·${wait}`, row = rows.get(f.id) ?? { el: h('li', { dataset: { user: f.username } }) };
      if (row.key !== key) {
        row.key = key; rows.set(f.id, row); row.el.className = `es-${st}`;
        mount(row.el, friendFace(f), h('span.cla-amigos__quien', h('b', f.username), h('small', STATE[st])), sits ? h('small', '¡Está aquí!') : st === 'online' ? inviteTo(f, wait) : null);
      }
      (sits || st !== 'offline' ? here : away).push(row.el);
    }
    fill(near, here); fill(far, away);
    nobody.hidden = here.length > 0; nobody.textContent = mates ? `${friends.length ? 'Ahora no hay ninguna amistad de tu clase conectada.' : 'Aún no tienes amistades de esta clase.'} Di el código en clase y entran.` : `${friends.length ? 'Ahora no hay ningún amigo conectado.' : 'Aún no tienes amigos aquí.'} Diles el código y entran.`;
    hint.textContent = here.length ? '¿No está? Dile el código:' : 'El código de tu sala:';
    seek.hidden = friends.length > 0 || !!mates; title.hidden = !away.length;
    if (!near.isConnected) mount(body, nobody, near, card, seek, title, far);
    if (at && document.activeElement !== at) (at.isConnected ? at : body.querySelector(`li[data-user="${CSS.escape(who)}"] .btn:not(:disabled)`) ?? m.el.querySelector('.modal__actions .btn')).focus({ preventScroll: true });
  }
  const load = () => Promise.all([friendsOf(ctx), mates?.()]).then(([list, only]) => { friends = only ? list.filter((f) => only.includes(f.id)) : list; rows.clear(); paint(); }).catch((e) => {
    if (e?.name === 'AbortError' || !m.isOpen || friends) return;
    hint.textContent = 'Mientras, diles el código:';
    mount(body, h('p.cla-invitar__nadie', 'No se han podido cargar tus amigos.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', onClick: load }), code ? card : null);
  });
  windows.add(paint);
  const offs = [() => windows.delete(paint), rc.on('presence', paint), tables.on('room', () => (tables.room ? paint() : m.close())), ctx.ws.on('friends_update', load)];
  const drop = () => m.close();
  ctx.signal.addEventListener('abort', drop, { once: true });
  m.closed.then(() => {
    offs.forEach((off) => off()); ctx.signal.removeEventListener('abort', drop);
    // el botón que la abrió puede no estar ya: quien ha entrado ocupa ese sitio
    if (document.activeElement === document.body) document.querySelector('.cla-espera :is([data-act=invitar], [data-act=empezar], [data-act=repartir]):not([hidden], :disabled)')?.focus({ preventScroll: true });
  });
  load();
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
