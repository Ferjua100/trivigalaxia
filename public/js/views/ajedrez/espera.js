// Clásicos · AJEDREZ · LA ESPERA: quién juega con qué color, el código, lo que se va a jugar y empezar (docs/AJEDREZ.md §6.4 y §7.1). La monta views/clasicos-sala.js.
//
//   LobbyScreen(env) → { el, update(room), onEmote(msg), destroy() }      la misma forma que la de las cartas: env { ctx, code, go(ruta, opciones), exit() }
//
// Si se sigue una guardada, se ve el tablero parado antes de «¡Empezar!», y a la persona con la que se jugaba se la puede invitar de un toque.
import { h, mount, animate, reducedMotion, listText } from '/js/core/dom.js';
import { Button, IconButton, confirmDialog, iconNode, openModal, toast } from '/js/ui/index.js';
import { closeAllModals } from '/js/ui/modal.js';
import { icon } from '/js/art/index.js';
import { RankBadge } from '/js/ui/rank.js';
import { CopyButton } from '/js/views/sala/comun.js';
import { piezaEl, rotuloAjedrezEl } from '/js/art/clasicos/ajedrez.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { tables } from '/js/online/tables-client.js';
import { movesOf, replay } from '/shared/clasicos/ajedrez/partida.js';
import { Back, avatarOf, emoteBar, enterError, friendsOf, openInvite, sendInvite, stateOf } from '../clasicos/comun.js';
import { tocaInvitar } from '../clasicos/volver.js';
import { ChessOptions, describeChess } from './crear.js';
import { chessContent, rivalOf, saveChess } from './portal.js';
import { boardPrefs, mountBoard } from './tablero.js';

const SEATS = 2;

export function LobbyScreen(env) {
  const { ctx, code } = env;
  let dead = false, starting = false, box = null, options = null, now = null, board = null, shown = null, friend = null;
  const fail = (e) => { if (!dead) enterError(ctx, e, env.go); };

  /* ---------- el código ---------- */
  const copied = (ok, text) => toast(ok ? text : `No se ha podido copiar. El código es ${code}.`, { type: ok ? 'success' : 'info', id: 'sala-copia', icon: ok ? 'copiar' : undefined });
  const codeBox = h('section.cla-panel.es-codigo', h('h2', 'Código de la sala'), h('div.cla-letras', { role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c) => h('span', c))),
    h('div.cla-codigo__b', CopyButton({ label: 'Copiar código', text: code, variant: 'info', size: 'sm', dataset: { act: 'copiar' }, onCopy: (ok) => copied(ok, '¡Código copiado! Pásaselo a quien quieras.') }),
      CopyButton({ label: 'Copiar enlace', icon: 'compartir', variant: 'info', size: 'sm', text: `${location.origin}/#/unirse/${code}`, onCopy: (ok) => copied(ok, '¡Enlace copiado! Quien lo abra entrará en tu sala.') })),
    h('p.cla-fino', 'En otro aparato: «Tengo un código» y estas letras.'));

  /* ---------- las dos sillas ---------- */
  const chairs = Array.from({ length: SEATS }, () => h('div.es-silla')), keys = [], duel = h('div.es-dos', chairs[0], h('span.es-vs', { aria: { hidden: 'true' } }, 'y'), chairs[1]), news = h('p.sr-only', { role: 'status' }), looking = h('p.cla-fino.cla-miran', { hidden: true });
  const cards = new Map();
  function paintPeople(room) {
    const { people, you, config } = room, ids = new Set(people.map((p) => p.id));
    for (const [id, name] of cards) if (!ids.has(id)) { cards.delete(id); ctx.sfx.play('leave'); news.textContent = `${name} ha salido.`; }
    for (const p of people) if (!cards.has(p.id)) { cards.set(p.id, p.name); if (now) { ctx.sfx.play('join'); news.textContent = `${p.name} ha entrado.`; } }
    // quien lleva blancas, a la izquierda; a suertes, por orden de llegada
    const order = config.white === 1 ? [1, 0] : [0, 1];
    order.forEach((seat, i) => {
      const p = people.find((x) => x.seat === seat) ?? null, color = config.white === null ? 'suerte' : config.white === seat ? 'w' : 'b', mine = p?.id === you.id, chair = chairs[i];
      const key = [seat, color, p?.id, p?.connected, p?.level, p?.avatar, p?.frame, mine, you.host, you.seat === null, friend && !p ? stateOf(friend) : ''].join();
      if (keys[i] === key) return;
      const fresh = p && now && keys[i] !== undefined && chair.dataset.id !== p.id;
      keys[i] = key; chair.className = `es-silla es-${color}${p ? '' : ' es-libre'}${p && !p.connected ? ' es-ausente' : ''}`; chair.dataset.id = p?.id ?? '';
      const kings = h('span.es-silla__rey', { aria: { hidden: 'true' } }, (color === 'suerte' ? ['wK', 'bK'] : [`${color}K`]).map((x) => piezaEl(x, { title: false })));
      const which = color === 'suerte' ? 'Color a suertes' : color === 'w' ? (mine ? 'Blancas: empiezas tú' : 'Blancas') : 'Negras';
      if (p) {
        mount(chair, h('span.es-silla__cara', avatarOf(p), RankBadge(p.level, { pin: true })), kings, h('b', { class: { 'es-largo': p.name.length > 9 } }, p.name), h('small', p.connected ? which : 'Volviendo…'), mine ? h('i.es-silla__tu', 'Tú') : null,
          you.host && !mine ? IconButton({ icon: 'cross', label: `Sacar a ${p.name}`, size: 'sm', round: true, variant: 'ghost', class: 'es-silla__x', dataset: { act: 'sacar' }, onClick: () => { kick(p); } }) : null);
      } else if (you.seat === null) mount(chair, h('span.es-silla__cara', iconNode('plus')), kings, h('b', 'Falta alguien'), h('small', which));
      else mount(chair, h('button.es-silla__mas', { type: 'button', aria: { label: 'Falta alguien: invitar a un amigo' }, dataset: { act: 'sitio' }, 'on:click': () => { ctx.sfx.play('click'); ask(); } }, h('span.es-silla__cara', { aria: { hidden: 'true' } }, iconNode('plus'))), kings, h('b', 'Falta alguien'), h('small', which));
      if (fresh && !reducedMotion()) animate(chair, [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'none' }], { duration: 300 });
    });
    paintInvite(room);
    looking.hidden = !room.watching.length;
    looking.textContent = room.watching.length ? `${room.watching.length === 1 ? 'Mira' : 'Miran'}: ${listText(room.watching.map((p) => p.name))}` : '';
  }
  async function kick(p) {
    if (await confirmDialog({ title: `¿Sacar a ${p.name}?`, message: 'No podrá volver a esta sala.', confirmLabel: 'Sacar', cancelLabel: 'No', danger: true })) tables.kick(p.id).catch(fail);
  }

  /* ---------- invitar: en una guardada, primero a quien jugaba ---------- */
  const invites = h('div.es-invitar'), rival = rivalOf(code);
  let inviteKey = '', asked = false, inviting = null;            // ya se sabe quiénes son sus amistades · la ventana de invitar
  const ask = () => { if (!inviting?.isOpen) inviting = openInvite(env); };
  /** Se ha creado con «Invitar a un amigo»: la ventana. */
  const offer = () => { if (env.shown && !dead && tables.room && !invites.hidden && tocaInvitar(code)) ask(); };
  /** Solo se dice que no está de quien se sabe: de quien no es amistad no llega si está conectada. */
  const missing = () => (!asked ? null : !friend ? `Pásale el código a ${rival.name}, o que toque «Seguir» en Partidas.` : stateOf(friend) === 'offline' ? `${rival.name} no está en línea ahora. Puede jugar otra persona.` : `${rival.name} está jugando ahora. Puede jugar otra persona.`);
  function paintInvite(room) {
    const free = room.people.length < SEATS && room.you.seat !== null, known = friend && stateOf(friend) === 'online', text = rival && !known ? missing() : null, key = `${free}·${known}·${text}`;
    if (!free) { inviting?.close(); inviting = null; }                // ya estáis: que la ventana no tape «¡Empezar!»
    if (key === inviteKey) return;
    inviteKey = key; invites.hidden = !free;
    mount(invites, !free ? null : [known ? Button({ label: `Invitar a ${friend.username}`, icon: 'amigos', dataset: { act: 'invitar-rival' }, onClick: () => sendInvite(ctx, friend) }) : null,
      Button({ label: known ? 'Invitar a otra persona' : 'Invitar a un amigo', icon: known ? undefined : 'amigos', size: known ? undefined : 'lg', variant: known ? 'info' : undefined, dataset: { act: 'invitar' }, onClick: ask }),
      text ? h('p.cla-fino', text) : null]);
  }
  if (rival) friendsOf(ctx).then((list) => { friend = list.find((f) => f.id === rival.id) ?? null; asked = true; if (!dead && tables.room) paintPeople(tables.room); }).catch(() => {});

  /* ---------- la guardada, parada ---------- */
  const parked = h('div.es-guardada', { hidden: true });
  function paintParked({ from }) {
    if (from === shown) return;
    shown = from; board?.destroy(); board = null; parked.hidden = !from;
    duel.parentElement?.classList.toggle('con-tablero', !!from);
    if (!from) { mount(parked); return; }
    const game = replay(from), list = movesOf(from), last = list.at(-1), place = h('div.es-guardada__t');
    mount(parked, place, h('div', h('b', 'Seguís una partida guardada'), h('p', `Jugada ${Math.floor(list.length / 2) + 1}. Les toca a las ${game.pos.turn === 'w' ? 'blancas' : 'negras'}.`)));
    board = mountBoard(place, { theme: boardPrefs().theme, readOnly: true, help: false, flip: tables.room?.you.seat != null && tables.room.config.white !== tables.room.you.seat });
    board.set({ pos: game.pos, last: last ? { from: last.from, to: last.to } : null, turn: null }, { animate: false });
  }

  /* ---------- la partida ---------- */
  const lines = h('ul.es-lista'), edit = Button({ label: 'Cambiar', icon: 'ajustes', variant: 'info', size: 'sm', dataset: { act: 'cambiar' }, onClick: () => openOptions() });
  let gameKey = '';
  function paintGame(room) {
    edit.hidden = !room.you.host;
    const key = JSON.stringify(room.config);
    if (key === gameKey) return;
    gameKey = key;
    mount(lines, describeChess(room.config).map(([i, t]) => h('li', icon(i, { size: 24 }), t)));
    paintParked(room.config);
  }
  /** Los cambios salen de uno en uno; lo que se toca mientras tanto se junta en el siguiente. */
  let waiting = null, sending = false;
  async function sendConfig(patch) {
    waiting = { ...waiting, ...patch };
    if (sending) return;
    sending = true;
    try { while (waiting && !dead) { const p = waiting; waiting = null; await tables.config(p); } } catch (e) { waiting = null; fail(e); } finally {
      sending = false;
      const room = tables.room;
      if (room && !dead) { options?.set(room.config); if (room.you.host) saveChess(room.config); }
    }
  }
  function openOptions() {
    if (box || !tables.room?.you.host) return;
    options = ChessOptions({ config: tables.room.config, seat: tables.room.you.seat ?? 0, onChange: (patch) => { sendConfig(patch); } });
    box = openModal({ title: 'La partida', size: 'xl', class: 'cla-ventana cr', content: options.el, actions: [Button({ label: '¡Así está bien!', size: 'lg', block: true, dataset: { act: 'hecho' }, onClick: () => box?.close() })] });
    box.closed.then(() => { box = null; options = null; });
  }

  /* ---------- cómo se mueven ---------- */
  async function howTo() {
    ctx.sfx.play('click');
    try {
      const { lessons } = await chessContent(ctx);
      if (dead) return;
      openModal({ title: 'Cómo se mueven', size: 'md', content: h('ul.es-mueven', lessons.filter((x) => x.group === 'piezas').map((x) => h('li', h('span', { aria: { hidden: 'true' } }, piezaEl(`w${x.piece}`, { title: false })), h('span', h('b', x.title), h('small', x.phrase))))) });
    } catch (e) { if (e?.name !== 'AbortError') toast('No se ha podido cargar. Prueba otra vez.', { type: 'info', id: 'ajedrez-como' }); }
  }

  /* ---------- empezar ---------- */
  const emotes = emoteBar(ctx, { anchor: (id) => chairs.find((c) => c.dataset.id === id)?.querySelector('.es-silla__cara'), avoid: '.es-silla__cara' });
  const hint = h('p.cla-pie__fino', { role: 'status' });
  const begin = Button({ label: '¡Empezar!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'empezar' }, onClick: start });
  const sit = Button({ label: 'Sentarme', icon: 'jugar', size: 'lg', dataset: { act: 'sentarme' }, onClick: () => tables.join(code).catch(fail) });
  const foot = h('footer.cla-pie', emotes.el, hint, sit, begin);
  function paintFoot(room) {
    const { people, you } = room, enough = people.filter((p) => p.connected).length >= SEATS, seated = you.seat !== null;
    begin.hidden = !you.host; begin.setDisabled(!enough);
    sit.hidden = seated || people.length >= SEATS; emotes.el.hidden = !seated;
    const text = !seated ? 'Estás mirando' : !enough ? 'Falta alguien más para empezar' : you.host ? '¡Ya estáis!' : `Empieza cuando quiera ${people.find((p) => p.id === room.host)?.name ?? 'quien manda'}`;
    if (hint.textContent !== text) hint.textContent = text;
  }
  async function start() {
    if (starting) return;
    starting = true;
    try { await tables.start(); } catch (e) { fail(e); } finally { starting = false; }
  }

  const el = h('div.cla-espera.es', h('header.cla-cab', Back({ label: 'Salir de la sala', onClick: () => { ctx.sfx.play('back'); env.exit(); } }), h('h1.cr-rotulo', { tabindex: '-1', aria: { label: 'Ajedrez: sala de espera' } }, rotuloAjedrezEl({ title: false })),
    h('button.cla-ayuda', { type: 'button', aria: { label: 'Cómo se mueven' }, dataset: { act: 'como' }, 'on:click': howTo }, '?')),
  h('div.es-in', h('section.cla-panel.es-duelo', { aria: { label: 'Quién juega' } }, duel, invites, parked, looking, news), codeBox,
    h('section.cla-panel.es-trato', h('div.cla-h', h('h2', 'La partida'), edit), lines)), foot);

  function update(room) {
    if (!room) return;
    const at = el.contains(document.activeElement) ? document.activeElement : null;
    paintPeople(room); paintGame(room); paintFoot(room);
    if (at && !at.isConnected) (el.querySelector(':is([data-act=invitar], [data-act=empezar]):not([hidden], :disabled)') ?? el.querySelector('h1')).focus({ preventScroll: true });      // ha entrado alguien: invitar ya no está
    if (box && !room.you.host) box.close(); else if (!sending) options?.set(room.config);
    now = room;
  }
  const offs = [tables.on('invite_result', (m) => toast(m.accepted ? `¡${m.username} viene a jugar!` : `${m.username} ahora no puede. ¡Otra vez será!`, { type: m.accepted ? 'success' : 'info', id: `inv-${m.userId}` })),
    rc.on('presence', () => { if (friend && tables.room) paintPeople(tables.room); })];
  update(tables.room); offer();
  return { el, update, onEmote: (m) => emotes.show(m), onShow() { offer(); }, destroy() { dead = true; offs.forEach((off) => off()); board?.destroy(); emotes.destroy(); closeAllModals(); } };
}
