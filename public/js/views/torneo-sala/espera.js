// TriviGalaxia · Modo torneo · LA ESPERA (docs/TORNEO.md §12.2 y §13.1): en clase, tu avatar grande y seis saludos; con amigos, además el código,
// invitar, quiénes están y, quien manda, empezar.      LobbyScreen(env) → { el, update(), destroy() }
import { h, mount, animate, reducedMotion } from '/js/core/dom.js';
import { Button, EmptyState, IconButton, SkeletonRows, confirmDialog, glyph, openModal, toast } from '/js/ui/index.js';
import { avatarEl } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { CopyButton } from '/js/views/sala/comun.js';
import { Cara, Guia, encogeNombre, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { HELLOS, TIMINGS, TOURNAMENT_MODE } from '/shared/torneo/online.js';
import { Barra, luz, persona, repinta, yo } from './comun.js';

const FREE = 4;          // sitios vacíos que se dibujan, como mucho

/** Los seis saludos: el elegido lo verá el rival en el «VS». */
function Hellos(env) {
  const { ctx, to } = env;
  let mine = yo(env).hello ?? null;
  const buttons = HELLOS.map((text, i) => h('button', { type: 'button', dataset: { hello: i }, 'on:click': () => choose(i) }, text));
  const paint = () => buttons.forEach((b, i) => { b.classList.toggle('is-on', i === mine); b.setAttribute('aria-pressed', String(i === mine)); });
  async function choose(i) {
    if (mine === i) return;
    const before = mine;
    mine = i; paint(); ctx.sfx.play('select'); el.dispatchEvent(new CustomEvent('hello'));
    try { await to.act('hello', { i }); } catch (e) { if (mine === i) { mine = before; paint(); el.dispatchEvent(new CustomEvent('hello')); } if (e?.isNetwork) toast('No hay conexión. Prueba otra vez.', { type: 'info', id: 'torneo' }); }
  }
  const el = h('div.tor-saludos', { role: 'group', aria: { label: 'Elige tu saludo' } }, buttons);
  paint();
  return { el, get value() { return mine; }, update() { const now = yo(env).hello; if (now != null) mine = now; paint(); } };
}

export function LobbyScreen(env) { return env.to.tour.kind === 'class' ? ClassLobby(env) : FriendsLobby(env); }

function ClassLobby(env) {
  const { to } = env, { tour } = to, me = yo(env), hellos = Hellos(env), bubble = h('span.tor-vs__sal'), many = h('p.tor-cuenta');
  const el = h('section.tor-pant.tor-luz', Barra({ title: tour.title ? `Torneo de ${tour.title}` : 'Torneo de clase', sub: 'Empieza cuando diga tu profe.', onExit: env.exit }),
    h('div.tor-luz__yo', rayos(), Cara(me, { animated: true }), h('span.tor-luz__guia', Guia(me, 'cheer')), bubble), h('h2', '¡Has encendido tu luz!'), h('p', me.guest ? 'Juegas sin cuenta: hoy saldrás en la pizarra, pero la estampa no se guarda.' : 'Elige tu saludo para los duelos.'), hellos.el, h('footer.tor-pie', many));
  const hello = () => { bubble.hidden = hellos.value === null; bubble.textContent = HELLOS[hellos.value] ?? ''; };
  hellos.el.addEventListener('hello', hello);
  function update() { hellos.update(); hello(); const n = to.people?.length ?? 1; mount(many, n === 1 ? 'Ya hay ' : 'Ya sois ', h('b', luz(n)), '.'); }
  update();
  env.live('¡Has encendido tu luz! Elige tu saludo.');
  return { el, update, destroy() {} };
}

function FriendsLobby(env) {
  const { ctx, to, code } = env, min = TOURNAMENT_MODE.minPlayers, max = TOURNAMENT_MODE.maxPlayers, hellos = Hellos(env), since = Date.now();
  const copied = (ok) => toast(ok ? '¡Enlace copiado! Quien lo abra entrará en tu torneo.' : `No se ha podido copiar. El código es ${code}.`, { type: ok ? 'success' : 'info', id: 'torneo-copia', icon: ok ? 'copiar' : undefined });
  const inviteBtn = Button({ label: 'Invitar', icon: 'amigos', size: 'sm', dataset: { act: 'invitar' }, onClick: () => { invite ??= openInvite(env); invite.closed.then(() => { invite = null; }); } });
  const count = h('h2'), list = h('ul', { aria: { label: 'Quién está' } }), said = h('p', { role: 'status' }), guide = h('span.tor-esp__guia', Guia(yo(env), 'wave'));
  const quick = h('div.tor-ya', { hidden: true }, h('p'), Button({ label: 'Jugar ya', size: 'md', variant: 'secondary', dataset: { act: 'jugar-ya' }, onClick: () => run('private', {}) }));
  const start = Button({ label: '¡Que empiece!', icon: 'jugar', size: 'xl', shine: true, block: true, sound: 'clickBig', dataset: { act: 'empezar' }, onClick: () => run('start', {}) }), wait = h('p.tor-cuenta');
  let invite = null, busy = false, seen = null;
  async function run(action, data) {
    if (busy) return;
    busy = true; paintFoot();
    try { await to.act(action, data); } catch (e) { toast(e?.isNetwork ? 'No hay conexión. Prueba otra vez.' : e?.message ?? 'Ahora no se puede.', { type: 'info', id: 'torneo' }); } finally { busy = false; if (el.isConnected && to.tour) paintFoot(); }
  }
  async function kick(p) { if (await confirmDialog({ title: `¿Sacar a ${p.name}?`, message: 'No podrá volver a este torneo.', confirmLabel: 'Sacar', cancelLabel: 'No', danger: true })) run('host', { do: 'kick', who: p.id }); }
  const el = h('section.tor-pant.tor-esp', Barra({ title: 'Torneo con amigos', sub: `De ${min} a ${max} jugadores.`, onExit: env.exit }),
    h('section.tor-codigo', { aria: { label: 'Código del torneo' } }, h('div', h('p', 'Código'), h('div.tor-codigo__fichas', { role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c) => h('span', c)))), h('div.tor-codigo__b', inviteBtn, CopyButton({ label: 'Copiar enlace', icon: 'compartir', variant: 'secondary', size: 'sm', text: `${location.origin}/#/unirse/${code}`, onCopy: copied }))),
    h('section.tor-esp__sala', count, list), h('section.tor-esp__saludo', h('h2', 'Tu saludo'), hellos.el), h('div.tor-esp__dice', guide, said), quick, h('footer.tor-pie', start, wait));

  function paintFoot() {
    const { tour, you, people } = to, here = people.filter((p) => p.here).length, host = tour.hostId === you.id, enough = here >= min;
    start.hidden = !host; start.setDisabled(!enough || busy); wait.hidden = host;
    wait.textContent = `Empieza cuando quiera ${persona(env, tour.hostId).name}.`;
    const text = !enough ? `Con ${min - here} más ya se puede empezar.` : tour.ownLevel ? 'Cada cual juega a su nivel.' : host ? '¡Ya podéis empezar!' : '¡Ya sois bastantes!';
    if (said.textContent !== text) said.textContent = text;
    const offer = host && here >= 2 && here < min && Date.now() - since >= TIMINGS.privateOfferMs;
    quick.hidden = !offer; el.classList.toggle('has-offer', offer);
    if (offer) mount(quick.firstChild, h('b', `¿Sois ${here}?`), ' Podéis jugar ya en una sala privada.');
  }
  function update() {
    const { tour, you } = to, people = [yo(env), ...to.people.filter((p) => p.id !== you.id)], host = tour.hostId === you.id, free = Math.min(FREE, max - people.length, Math.max(1, 8 - people.length));
    mount(count, h('b', String(people.length)), ' dentro');
    if (repinta(list, JSON.stringify([host, tour.hostId, free, people.map(({ id, name, here, equipped }) => [id, name, here, equipped.avatar, equipped.frame])]), () => [
      ...people.map((p) => h('li', { class: { 'is-me': p.id === you.id, 'is-away': !p.here }, dataset: { id: p.id } }, Cara(p), h('span', { dataset: { fit: '' } }, p.id === you.id ? 'Tú' : nombreEl(p.name)), p.id === tour.hostId ? h('small', 'Manda') : null,
        host && p.id !== you.id ? IconButton({ icon: 'cruz', label: `Sacar a ${p.name}`, size: 'sm', round: true, variant: 'ghost', class: 'tor-esp__sacar', dataset: { act: 'sacar' }, onClick: () => kick(p) }) : null)),
      ...Array.from({ length: Math.max(0, free) }, () => h('li.is-free', { aria: { hidden: 'true' } }, h('i', glyph('plus')), h('span', 'Libre')))])) encogeNombre(list);
    const ids = people.map(({ id }) => id);
    if (seen) for (const id of ids) if (!seen.includes(id)) { ctx.sfx.play('join'); const node = list.querySelector(`[data-id="${id}"]`); if (node && !reducedMotion()) animate(node, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'spring' }); }
    seen = ids; inviteBtn.hidden = people.length >= max || !!yo(env).guest;
    hellos.update(); paintFoot();
  }
  update();
  const timer = setInterval(paintFoot, 2000), offInvite = to.on('invite_result', (m) => toast(m.accepted ? `¡${m.username} viene a jugar!` : `${m.username} ahora no puede. ¡Otra vez será!`, { type: m.accepted ? 'success' : 'info', id: `inv-${m.userId}` }));
  return { el, update, onShow: () => encogeNombre(el), destroy() { clearInterval(timer); offInvite(); invite?.close(); } };
}

/* ---------- invitar ---------- */
const inviteError = (e, name) => ({ friend_offline: `${name} ya no está conectado. Pásale el código.`, friend_unavailable: `${name} no puede jugar a esto ahora.`, already_in_room: `${name} ya está jugando. ¡Prueba luego!`, room_full: 'El torneo está lleno.' }[e?.code] ?? e?.message ?? 'No se ha podido enviar la invitación.');
const stateOf = (friend) => rc.presence.get(friend.id) ?? (friend.online ? 'online' : 'offline'), ORDER = { online: 0, playing: 1, offline: 2 }, STATE = { online: 'Conectado', playing: 'Jugando', offline: 'No está' };
/** Los amigos conectados. Se cierra sola si empieza el torneo. */
function openInvite({ ctx, to }) {
  const body = h('div.tor-invitar', SkeletonRows({ rows: 3 })), sent = new Set();
  const m = openModal({ title: 'Invitar al torneo', size: 'sm', content: body, actions: [Button({ label: 'Cerrar', variant: 'ghost', block: true, onClick: () => m.close() })] });
  let friends = null;
  function paint() {
    if (!friends || !m.isOpen) return;
    if (to.tour?.phase !== 'lobby') { m.close(); return; }
    if (!friends.length) { mount(body, EmptyState({ art: 'amigos', title: 'Aún no tienes amigos aquí', text: 'Mientras, puedes pasarles el código del torneo.' })); return; }
    const inside = new Set(to.people.map((p) => p.userId));
    mount(body, h('ul', [...friends].sort((a, b) => ORDER[stateOf(a)] - ORDER[stateOf(b)] || a.username.localeCompare(b.username, 'es')).map((f) => {
      const st = stateOf(f), wait = sent.has(f.id);
      return h('li', { class: `is-${st}` }, h('span.tor-invitar__c', avatarEl(f.equipped?.avatar ?? 'lumi', { size: null })), h('span.tor-invitar__q', h('b', f.username), h('small', STATE[st])),
        inside.has(f.id) ? h('span', '¡Está aquí!') : st === 'online' ? Button({ label: wait ? 'Enviada' : 'Invitar', size: 'sm', disabled: wait, ariaLabel: `Invitar a ${f.username}`, onClick: async () => {
          try { await to.act('invite', { userId: f.id }); sent.add(f.id); ctx.sfx.play('whoosh'); } catch (e) { toast(inviteError(e, f.username), { type: 'info', id: 'torneo-invitar' }); }
          paint();
        } }) : null);
    })), h('p', 'A quien no esté conectado, pásale el código.'));
  }
  const offs = [rc.on('presence', paint), to.on('people', paint), to.on('state', () => (to.tour ? paint() : m.close())), to.on('invite_result', (msg) => { sent.delete(msg.userId); paint(); })];
  m.closed.then(() => offs.forEach((off) => off()));
  rc.presenceGet().catch(() => null);      // quién está conectado: al llegar, se repinta
  ctx.api.get('/friends', { signal: ctx.signal }).then((res) => { friends = res.friends ?? []; paint(); }).catch((e) => {
    if (e?.name !== 'AbortError' && m.isOpen) mount(body, EmptyState({ kind: 'conexion', size: 130, title: 'No se han podido cargar tus amigos', text: 'Comprueba la conexión y prueba otra vez.' }));
  });
  return m;
}
