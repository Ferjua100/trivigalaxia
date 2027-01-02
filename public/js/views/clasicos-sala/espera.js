// Clásicos · LA ESPERA: el código, quién juega, lo que se va a jugar, «Mi nivel» y repartir (contrato: docs/CLASICOS.md §10.3).
//
//   LobbyScreen(env) → { el, update(room), onEmote(msg), destroy() }      env: { ctx, code, go(ruta, opciones), exit() }
//
// Nada se vuelve a pintar entero: cada persona tiene su ficha y solo cambia la suya. «Mi nivel» lo ve solo cada cual; el consejo, «Cambiar» y
// «Sacar», solo quien manda.
import { h, mount, animate, reducedMotion, listText } from '/js/core/dom.js';
import { Button, IconButton, confirmDialog, iconNode, openModal, toast } from '/js/ui/index.js';
import { closeAllModals } from '/js/ui/modal.js';
import { icon } from '/js/art/index.js';
import { GuideBeside } from '/js/ui/guides.js';
import { RankBadge } from '/js/ui/rank.js';
import { CopyButton } from '/js/views/sala/comun.js';
import { rotuloEl } from '/js/art/clasicos/rotulo.js';
import { fanEl } from '/js/art/clasicos/portada.js';
import { SEAT_COLORS } from '/js/art/clasicos/mesa.js';
import { tables } from '/js/online/tables-client.js';
import { maxSeats } from '/shared/clasicos/cartas.js';
import { advice, describe, levelsFor, rulesOf } from '/shared/clasicos/opciones.js';
import { Back, avatarOf, emoteBar, enterError, openInvite, saveConfig, seeTutorial, tutorialFor } from '../clasicos/comun.js';
import { Options } from '../clasicos/opciones.js';
import { tocaInvitar } from '../clasicos/volver.js';
import { avisarAMiClan } from '/js/online/clan-global.js';

const LINE_ICON = { calc: 'cerebro', kinds: 'editar', tables: 'editar', match: 'reloj', hand: 'mochila', pace: 'cronometro', house: 'check', watch: 'ojo-off' };
const FANS = { normal: [{ color: 'red', sign: '7' }, { color: 'green', sign: '8' }], calc: [{ color: 'red', sign: '7', op: { text: '7 × 8', mark: 0 } }, { color: 'green', sign: '8', op: { text: '16 − 8', mark: 5 } }] };

export function LobbyScreen(env) {
  const { ctx, code } = env;
  const cards = new Map();                 // id → { el, key }
  let dead = false, starting = false, box = null, options = null, learning = false, now = null;
  const fail = (e) => { if (!dead) enterError(ctx, e, env.go); };

  /* ---------- invitar y el código: lo primero que se ve ---------- */
  const ask = () => { openInvite(env); };
  const invite = Button({ label: 'Invitar a un amigo', icon: 'amigos', size: 'lg', block: true, class: 'cla-invita', dataset: { act: 'invitar' }, onClick: ask });
  const copied = (ok, text) => toast(ok ? text : `No se ha podido copiar. El código es ${code}.`, { type: ok ? 'success' : 'info', id: 'sala-copia', icon: ok ? 'copiar' : undefined });
  const codeBox = h('section.cla-panel.cla-codigo', invite, h('h2', 'Código de la sala'), h('div.cla-letras', { role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c) => h('span', c))),
    h('div.cla-codigo__b', CopyButton({ label: 'Copiar código', text: code, variant: 'info', size: 'sm', dataset: { act: 'copiar' }, onCopy: (ok) => copied(ok, '¡Código copiado! Pásaselo a tus amigos.') }),
      CopyButton({ label: 'Copiar enlace', icon: 'compartir', variant: 'info', size: 'sm', text: `${location.origin}/#/unirse/${code}`, onCopy: (ok) => copied(ok, '¡Enlace copiado! Quien lo abra entrará en tu sala.') }), avisarAMiClan({ ctx, code })),
    h('p.cla-fino', 'En otro aparato: «Tengo un código» y estas letras.'));

  /* ---------- quién juega ---------- */
  const list = h('ul.cla-sillas'), count = h('span.cla-chapa'), news = h('p.sr-only', { role: 'status' }), looking = h('p.cla-fino.cla-miran', { hidden: true });
  /** Un sitio libre invita también, si `can`: quien solo está mirando no puede. Con el teclado y el lector basta con el primero: los demás dirían lo mismo. */
  const hole = (i, can) => h('li.cla-silla.es-libre', { aria: { hidden: i || !can ? 'true' : undefined } }, can
    ? h('button', { type: 'button', tabindex: i ? '-1' : undefined, aria: { label: 'Libre: invitar a un amigo' }, dataset: { act: 'sitio' }, 'on:click': () => { ctx.sfx.play('click'); ask(); } }, h('span.cla-silla__cara', { aria: { hidden: 'true' } }, iconNode('plus')), h('b', 'Libre'))
    : [h('span.cla-silla__cara'), h('b', 'Libre')]);
  let holes = [], canAsk = null;
  /** Se quitan y se ponen por el final: el primero, el del teclado, se queda. */
  function paintHoles(n, can) {
    if (can !== canAsk) { canAsk = can; holes.splice(0).forEach((el) => el.remove()); }
    while (holes.length > n) holes.pop().remove();
    while (holes.length < n) { holes.push(hole(holes.length, can)); list.append(holes.at(-1)); }
  }
  const bump = (el) => { if (!reducedMotion()) animate(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'none' }], { duration: 300 }); };
  function paintPeople(room) {
    const { people, you } = room, max = maxSeats(rulesOf(room.config)), ids = new Set(people.map((p) => p.id)), at = list.contains(document.activeElement) ? document.activeElement : null;
    for (const [id, card] of cards) if (!ids.has(id)) { card.el.remove(); cards.delete(id); ctx.sfx.play('leave'); news.textContent = `${card.name} ha salido.`; }
    people.forEach((p, i) => {
      let card = cards.get(p.id);
      const fresh = !card, host = p.id === room.host, mine = p.id === you.id, key = [p.seat, p.connected, host, you.host, p.level, p.avatar, p.frame, p.guide].join();
      if (!card) { card = { el: h('li.cla-silla', { dataset: { id: p.id } }), name: p.name }; cards.set(p.id, card); }
      if (card.key !== key) {
        card.key = key;
        card.el.classList.toggle('es-ausente', !p.connected); card.el.style.setProperty('--pc', SEAT_COLORS[p.seat % SEAT_COLORS.length]);
        mount(card.el, h('span.cla-silla__cara', avatarOf(p), RankBadge(p.level, { pin: true })), GuideBeside(p.guide, { class: 'cla-silla__guia' }), h('b', { class: { 'es-largo': p.name.length > 9 } }, p.name), h('small', !p.connected ? 'Volviendo…' : host ? 'Manda en la sala' : '¡Ya está aquí!'),
          mine ? h('i.cla-tu', 'Tú') : null, emotes.tap(p.id), you.host && !mine ? IconButton({ icon: 'cross', label: `Sacar a ${p.name}`, size: 'sm', round: true, variant: 'ghost', class: 'cla-silla__x', dataset: { act: 'sacar' }, onClick: () => { kick(p); } }) : null);
      }
      if (fresh && now) { ctx.sfx.play('join'); bump(card.el); news.textContent = `${p.name} ha entrado.`; }
      if (list.children[i] !== card.el) list.insertBefore(card.el, list.children[i] ?? null);
    });
    const free = Math.max(0, max - people.length), seated = you.seat !== null;
    paintHoles(free, seated);
    list.dataset.max = max; list.setAttribute('aria-label', `Quién juega: ${listText(people.map((p) => p.name))}`);
    count.textContent = `${people.length} de ${max}`;
    invite.hidden = !free || !seated;
    if (at && document.activeElement !== at) (at.isConnected ? at : invite.hidden ? deal : invite).focus({ preventScroll: true });
    looking.hidden = !room.watching.length;
    looking.textContent = room.watching.length ? `${room.watching.length === 1 ? 'Mira' : 'Miran'}: ${listText(room.watching.map((p) => p.name))}` : '';
  }
  async function kick(p) {
    if (await confirmDialog({ title: `¿Sacar a ${p.name}?`, message: 'No podrá volver a esta sala.', confirmLabel: 'Sacar', cancelLabel: 'No', danger: true })) tables.kick(p.id).catch(fail);
  }

  /* ---------- la partida ---------- */
  const fan = h('div.cla-trato__cartas'), lines = h('ul'), edit = Button({ label: 'Cambiar', icon: 'ajustes', variant: 'info', size: 'sm', dataset: { act: 'cambiar' }, onClick: () => openOptions() });
  let gameKey = '';
  function paintGame(room) {
    const key = `${JSON.stringify(room.config)}·${room.people.length}`;
    edit.hidden = !room.you.host;
    if (key === gameKey) return;
    if (!gameKey || gameKey.startsWith('{"calc":true') !== room.config.calc) mount(fan, fanEl(FANS[room.config.calc ? 'calc' : 'normal'], { turn: 16 }));
    gameKey = key;
    mount(lines, describe(room.config, Math.max(2, room.people.length)).map((l) => h('li', icon(LINE_ICON[l.id] ?? 'check', { size: 22 }), l.id === 'calc' && !room.config.calc ? 'Partida normal' : l.text)));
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
      if (room && !dead) { options?.set(room.config, room.people.length); if (room.you.host) saveConfig(room.config); }
    }
  }
  function openOptions() {
    if (box || !tables.room?.you.host) return;
    options = Options({ config: tables.room.config, people: Math.max(2, tables.room.people.length), onChange: (patch) => { sendConfig(patch); } });
    box = openModal({ title: 'La partida', size: 'xl', class: 'cla-ventana', content: options.el, actions: [Button({ label: '¡Así está bien!', size: 'lg', block: true, dataset: { act: 'hecho' }, onClick: () => box?.close() })] });
    box.closed.then(() => { box = null; options = null; });
  }

  /* ---------- mi nivel: solo mío ---------- */
  const levelName = h('b'), down = h('button', { type: 'button', aria: { label: 'Bajar un curso' }, dataset: { act: 'bajar' }, 'on:click': () => step(-1) }, iconNode('down')), up = h('button', { type: 'button', aria: { label: 'Subir un curso' }, dataset: { act: 'subir' }, 'on:click': () => step(1) }, iconNode('up'));
  const levelBox = h('div.cla-nivel', { role: 'group', aria: { label: 'Mi nivel de cálculo' }, hidden: true }, h('span', { role: 'status' }, levelName, h('small', 'Solo lo ves tú')), down, up);
  const levels = levelsFor(ctx.session.me?.isTeacher ? null : ctx.session.me?.grade);
  function paintLevel({ you }) {
    levelBox.hidden = you.calcLevel === null;
    if (levelBox.hidden) return;
    const text = `Mi nivel: ${you.calcLevel}.º`;
    if (levelName.textContent !== text) levelName.textContent = text;
    // sin `disabled`: el botón que se acaba de tocar perdería el foco
    down.setAttribute('aria-disabled', String(you.calcLevel <= levels[0])); up.setAttribute('aria-disabled', String(you.calcLevel >= levels.at(-1)));
  }
  let moving = false;
  async function step(d) {
    const to = (tables.room?.you.calcLevel ?? 0) + d;
    if (moving || !levels.includes(to)) return;
    moving = true; ctx.sfx.play('select');
    try { await tables.level(to); } catch (e) { fail(e); } finally { moving = false; }
  }

  /* ---------- repartir ---------- */
  const emotes = emoteBar(ctx, { anchor: (id) => cards.get(id)?.el.querySelector('.cla-silla__cara'), avoid: '.cla-silla__cara, .cla-letras' });
  const hint = h('p.cla-pie__fino', { role: 'status' }), tipText = h('span'), tipBtn = Button({ label: '', size: 'sm', variant: 'info', dataset: { act: 'consejo' }, onClick: () => { const a = tables.room && advice(tables.room.config, tables.room.people.length); if (a) return tables.config(a.patch).then(() => saveConfig(tables.room.config)).catch(fail); return undefined; } });
  const tip = h('div.cla-consejo', { hidden: true }, tipText, tipBtn);
  const deal = Button({ label: '¡Repartir!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'repartir' }, onClick: start });
  const sit = Button({ label: 'Sentarme', icon: 'jugar', size: 'lg', dataset: { act: 'sentarme' }, onClick: () => tables.join(code).catch(fail) });
  const foot = h('footer.cla-pie', emotes.el, tip, hint, sit, deal);
  function paintFoot(room) {
    const { people, you } = room, enough = people.filter((p) => p.connected).length >= 2, a = you.host ? advice(room.config, people.length) : null, seated = you.seat !== null;
    deal.hidden = !you.host; deal.setDisabled(!enough);
    sit.hidden = seated || people.length >= maxSeats(rulesOf(room.config));
    emotes.el.hidden = !seated;
    tip.hidden = !a; foot.classList.toggle('con-consejo', !!a);
    if (a && tipText.textContent !== a.text) { tipText.textContent = a.text; tipBtn.setLabel(a.button); }
    const text = a ? '' : !seated ? 'Estás mirando' : !enough ? 'Falta alguien más para empezar' : you.host ? '¡Cuando queráis!' : `Empieza cuando quiera ${people.find((p) => p.id === room.host)?.name ?? 'quien manda'}`;
    if (hint.textContent !== text) hint.textContent = text;
    hint.hidden = !text;
  }
  async function start() {
    if (starting) return;
    starting = true;
    try { await tables.start(); } catch (e) { fail(e); } finally { starting = false; }
  }

  /* ---------- la primera vez, los dibujos ---------- */
  /** Se ha creado con «Invitar a un amigo»: la ventana, después de «Cómo se juega» si toca. */
  const offer = () => { if (env.shown && !dead && !invite.hidden && tocaInvitar(code)) ask(); };
  async function teach(room) {
    // al entrar en una pantalla se cierran los avisos que hubiera: hasta que está puesta (env.shown) no se abre, o se cerraría solo y ya contaría como visto
    const kind = learning || !env.shown || room.you.seat === null ? null : tutorialFor(ctx.session.me, room.config.calc);
    if (!kind || !ctx.session.me) { if (!learning) offer(); return; }
    learning = true;
    try { await seeTutorial(ctx, kind); } catch { /* sin él también se juega */ } finally { learning = false; }
    if (!dead && tables.room) teach(tables.room);          // mientras miraba, quien manda ha puesto cálculo
  }

  const el = h('div.cla-espera',
    h('header.cla-cab', Back({ label: 'Salir de la sala', onClick: () => { ctx.sfx.play('back'); env.exit(); } }), h('h1', rotuloEl('cartas1', { title: 'La Última Carta: sala de espera' })),
      h('button.cla-ayuda', { type: 'button', aria: { label: 'Cómo se juega' }, dataset: { act: 'como' }, 'on:click': () => { ctx.sfx.play('click'); seeTutorial(ctx, tables.room?.config.calc ? 'all' : 'cards', { specials: true }); } }, '?')),
    h('div.cla-espera__rejilla', codeBox,
      h('section.cla-panel.cla-trato', h('div.cla-h', h('h2', 'La partida'), edit), h('div.cla-trato__in', fan, lines), levelBox),
      h('section.cla-panel.cla-gente', h('div.cla-h', h('h2', 'Quién juega'), count), list, looking, news)),
    foot);

  function update(room) {
    if (!room) return;
    paintPeople(room); paintGame(room); paintLevel(room); paintFoot(room);
    if (box && !room.you.host) box.close(); else if (!sending) options?.set(room.config, Math.max(2, room.people.length));
    now = room;
    if (!learning) teach(room);
  }
  const offInvite = tables.on('invite_result', (m) => toast(m.accepted ? `¡${m.username} viene a jugar!` : `${m.username} ahora no puede. ¡Otra vez será!`, { type: m.accepted ? 'success' : 'info', id: `inv-${m.userId}` }));
  update(tables.room);
  // al repartir no puede quedar nada encima de la mesa: ni las opciones, ni los amigos, ni los dibujos
  return { el, update, onEmote: (m) => emotes.show(m), onShow() { if (tables.room) teach(tables.room); }, destroy() { dead = true; offInvite(); emotes.destroy(); closeAllModals(); } };
}
