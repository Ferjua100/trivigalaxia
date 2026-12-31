// Clásicos · LA MESA de La Última Carta: cartas, turnos, calcular, avisar y pillar (contrato: docs/CLASICOS.md §10.4, §10.7 y §11).
//
//   mountTable(el, { act, emote, sfx, settings, leave, here, finish, mute }) → { update(room), end(room), emote(msg), destroy() }
//     act(move) → Promise        manda la jugada (§6.3). Se cumple con la respuesta (`tb_room` o `tb_did`); con null, o rechazada, la carta vuelve a la mano
//     emote(kind, id, { em }) → Promise  un gesto: kind 'emote' (id: el emoji; em: el emote) o 'phrase' (id: la frase)
//     sfx · settings             los de la app; se puede no pasar ninguno (los sonidos de cartas y la voz ya miran los ajustes)
//     leave()                    el botón de salir: preguntar y salir es de quien monta la mesa
//     here() · finish()          `tb_here` y `tb_finish` · mute(id, on)  `tb_mute`
//     update(room)               un `tb_room` con la partida en marcha (`playing` o `paused`), mirando o jugando. Con un `seq` ya visto no hace nada
//     end(room) → Promise        el `tb_room` de `finished`: enseña la última carta y se cumple cuando ya se puede pasar al final (4 s como mucho)
//     emote(msg)                 un `tb_emote` que ha llegado: { from, kind, id }
//
// La pantalla manda jugadas y pinta lo que dice el servidor: aquí no se decide nada. Cada instantánea se pinta entera y ya con lo nuevo, tocando
// solo lo que cambia; lo que vuela son copias en una capa aparte (./animar.js). Si se pierde una animación, la mesa está bien.
import { h, animate, on, reducedMotion, useCss } from '/js/core/dom.js';
import { keys } from '/js/core/keys.js';
import { Button, iconNode } from '/js/ui/index.js';
import { anyModalOpen } from '/js/ui/modal.js';
import { avatarWithFrame, createGuide } from '/js/art/index.js';
import { COLOR_NAMES, TIMES, bestColor, card } from '/shared/clasicos/cartas.js';
import { ANIM, TABLE_TIMES, eventMs } from '/shared/clasicos/online.js';
import { roundFromView } from '/shared/clasicos/opciones.js';
import { CLAP, emoteBubbles, emotesSwitch, tableSends } from '/js/ui/emotes.js';
import { cardSfx } from '/js/audio/clasicos.js';
import { cartaEl, formaEl, reversoEl } from '/js/art/clasicos/cartas.js';
import { SEAT_COLORS } from '/js/art/clasicos/mesa.js';
import { DEAL_MS, MINE_MS, createFlights, dealStep, queueOf } from './animar.js';
import { layout, seatsAround } from './colocar.js';
import { createHand } from './mano.js';
import { alonePanel, catchPanel, colorPanel, createPanels, doubtPanel, failPanel, gesturePanel, goodPanel, lastRow, mutePanel, restPanel, roundPanel, swapPanel, timeBar } from './paneles.js';
import { createCenter, createSeats } from './sitios.js';
import { createPad } from './teclado.js';
import { beamTo, turnOf } from './turno.js';
import { openTutorial } from './tutorial.js';
import { canSayLast, catchable, lastButton, lastMove, nextWindow } from './ultima.js';
import { createVoice, plural, poster, readAloud, sayWhy, spoken, status, opCls } from './voz.js';

const POSTER_MS = 1500, MINE_SIGN_MS = 1800, BUBBLE_MS = 2600, AUTO_MS = 380, SIDE_MS = 1700, END_MAX_MS = 4000;
const SOUND = { reshuffle: 'baraja', direction: 'sentido', swap: 'cambio', rotate: 'cambio', call: 'ultima', bell: 'campana', caught: 'pillada', doubt: 'duda', back: 'vuelve' };
const BIG = ['doubted', 'caught', 'bell', 'call', 'draw', 'skipped', 'direction', 'swap', 'rotate', 'reshuffle', 'color', 'play', 'left', 'rest', 'back', 'deal'];      // si hay varios carteles, por este orden
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

export function mountTable(host, { act = async () => null, emote = async () => {}, settings = null, leave = null, here = async () => {}, finish = async () => {}, mute = async () => {} } = {}) {
  void useCss('/css/views/clasicos-mesa.css');
  let room = null, L = null, W = 0, H = 0, dead = false;
  let offset = null;                                       // hora del servidor menos la de aquí
  let chosen = null, autoTimer = 0;                        // la que he dejado elegida
  let pending = null;                                      // la carta que he echado y aún no han confirmado: { id, turnSeq, flight }
  let busy = null;                                         // turnSeq de una jugada de turno ya mandada
  let good = null, fail = null, line = null;               // «¡Bien!», el panel del fallo y su línea de arriba
  let local = null;                                        // el panel que he abierto yo: { key, make, valid(room) }
  let side = null, sideDone = null;                        // «¿Y tú?» abierta · la última contestada
  let snooze = 0, skipped = new Set(), skipTimer = 0;
  const caught = new Set();
  let muted = new Set();                             // los que dice el servidor (`you.muted`): si vuelven a entrar, estrenan id
  const still = () => reducedMotion();
  const now = () => Date.now() + (offset ?? 0);
  const sound = (name, o) => cardSfx.play(name, o);

  /* ═════════ piezas fijas ═════════ */
  const round = (label, inside, cls, onClick) => h('button', { type: 'button', class: ['cme__b', cls], aria: { label }, 'on:click': onClick }, inside);
  const code = h('small'), lap = h('span.cme__vuelta', { hidden: true }, 'Última vuelta'), solved = h('p.cme__recuerda', { hidden: true });
  const mode = h('span.cme__modo', h('b'), code);
  const gestures = round('Emotes y frases', h('span.emoji', '😄'), 'is-gesto', () => openGestures());
  const head = h('header.cme__cab', leave ? round('Salir de la partida', iconNode('back'), 'is-salir', () => leave()) : null, mode, h('span.cme__hueco'), lap, round('Cómo se juega', h('b.cme__inter', '?'), 'is-ayuda', () => help()), gestures);
  const cloth = h('div.cme__tapete', { aria: { hidden: 'true' } }, ['red', 'yellow', 'green', 'blue'].map((c) => h('i', { class: `is-${c}` })), h('span.cme__hilo'));
  const beam = h('div.cme__haz', { aria: { hidden: 'true' }, hidden: true }, h('i'), h('b'));            // señala a quien le toca, desde el centro
  const center = createCenter({ onDraw: () => drawCard() });
  const seats = createSeats({ onPerson: (id) => openPerson(id), onCatch: (seat) => catchSeat(seat) });
  let guide = null, guideId = null, guideMood = null;
  const guideBox = h('div.cme__guia', { aria: { hidden: 'true' } }), bubble = h('p.cme__dice', { aria: { hidden: 'true' }, hidden: true });
  const sign = h('div.cme__cartel', { aria: { hidden: 'true' }, hidden: true }), mine = h('button.cme__mira', { type: 'button', hidden: true, 'on:click': () => openSide() }, h('small', 'Esta es para ti'), h('b'));
  const whoBox = h('span.cme__cara.is-quien', { aria: { hidden: 'true' }, hidden: true }), faceBox = h('span.cme__cara.is-mia'), title = h('b'), text = h('span'), slot = h('span.cme__hueco-boton'), number = h('span'), word = h('span.cme__cuantas', { hidden: true }, 'cartas'), yell = h('em.cme__grita', { aria: { hidden: 'true' }, hidden: true }), count = h('span.cme__n.is-mia', h('i'), number, word), track = h('span.cme__barra', { hidden: true });
  const youRow = h('div.cme__yo', whoBox, faceBox, h('span.cme__estado', title, text, yell), slot, count, track);
  const hand = createHand({ onTap: (id) => tapCard(id), onWhy: (id) => why(id) });
  const layer = h('div.cme__capa', { hidden: true }), air = h('div.cme__vuelo', { aria: { hidden: 'true' } });
  const root = h('section.cme.is-empty', { aria: { label: 'La Última Carta' } }, cloth, beam, center.orbit, seats.el, center.el, guideBox, bubble, mine, head, youRow, hand.el, sign, solved, layer, air);
  host.replaceChildren(root);
  const voice = createVoice(root), flights = createFlights(air, { still });
  const panels = createPanels(layer, { back: () => focusBack() });
  const me = () => room.you.seat, myTurn = () => me() !== null && room.phase === 'playing' && room.clock?.seat === me();
  const person = (seat) => room.people.find((p) => p.seat === seat);
  const handIds = () => (room.state.you?.hand ?? []).map((c) => c.id);

  /* ═════════ mandar ═════════ */
  /** Manda una jugada. null si no ha valido: llega tarde, o lo dice el servidor (y entonces, con su frase, si la hay). */
  async function send(move, { turn = true } = {}) {
    const at = room.turnSeq;
    if (turn) busy = at;
    try {
      const r = await act(move);
      if (dead) return null;
      if (r?.t === 'tb_room') update(r);
      return r ?? null;
    } catch (e) {
      if (!dead && e?.message && !['stale', 'not_your_turn', 'not_now'].includes(e.code)) say(e.message);
      return null;
    } finally { if (turn && busy === at) busy = null; }
  }
  const locked = () => busy === room.turnSeq || pending !== null;

  function tapCard(id) {
    if (locked()) return;
    if (!myTurn()) { chosen = chosen === id ? null : id; paintHand(); paintYou(); announce(chosen ? 'Elegida. Saldrá en tu turno.' : 'Ya no hay ninguna elegida.'); return; }
    playCard(id);
  }
  function playCard(id, extra = {}) {
    if (!room || locked() || !myTurn() || !room.state.you.can.includes(id)) return;
    const c = card(id), last = room.state.you.hand.length === 1, others = room.people.filter((p) => p.seat !== null && p.seat !== me() && !room.state.gone[p.seat]);
    if (c.wild && !last && !extra.color) return openColor(id);
    if (room.config.sevenZero && c.sign === '7' && !last && extra.swapWith === undefined && others.length) {
      if (others.length === 1) return playCard(id, { ...extra, swapWith: others[0].seat });
      return openLocal(`cambio:${id}`, () => ({ el: swapPanel({ people: others, counts: room.state.counts, onPick: (seat) => { closeLocal(); playCard(id, { ...extra, swapWith: seat }); } }), cancel: closeLocal }), () => canPlay(id));
    }
    const from = hand.spot(id), op = opOf(id), turnSeq = room.turnSeq;
    chosen = null; hush(); dropTurnSign(); setLine(null); clearTimeout(autoTimer);
    const mineCard = { id, turnSeq, landed: false };
    pending = mineCard;
    hand.hold(id); center.push(id, op); center.hold();
    sound('roba'); sound('cae', { delay: still() ? 0 : (MINE_MS.lift + MINE_MS.fly) / 1000 });
    mineCard.flight = flights.fly({ from: { ...from, y: from.y - 18 }, to: spotPile(), front: () => draw(id, op), ms: MINE_MS.lift + MINE_MS.fly, onLand: () => { mineCard.landed = true; center.release(); center.settle(); } });
    paintYou(); queue.soon(still() ? 0 : MINE_MS.lift + MINE_MS.fly);
    send({ type: 'play', card: id, ...extra }).then((r) => { if (!r && pending === mineCard) backToHand(); });
  }
  /** No ha valido: la carta vuelve a la mano, sin cartel ni sonido. */
  function backToHand() {
    const { id } = pending; pending = null;
    flights.land(); center.pull(id);
    if (!room.state.you || !handIds().includes(id)) { hand.release(id); return paint(); }
    const to = hand.spot(id);
    if (to) flights.fly({ from: spotPile(), to, front: () => draw(id, opOf(id)), ms: MINE_MS.back, lift: 0, onLand: () => hand.release(id) }); else hand.release(id);
    paint();
  }
  const canPlay = (id) => myTurn() && room.state.you.can.includes(id);
  function drawCard() {
    if (!room || locked() || me() === null) return;
    if (!myTurn()) return;
    if (room.state.phase === 'drawn') return void keepCard();
    if (room.state.phase !== 'play') return;
    chosen = null; hush(); dropTurnSign(); setLine(null); clearTimeout(autoTimer);
    send({ type: 'draw' });
    paintYou(); queue.soon(0);
  }
  const keepCard = () => { if (!locked() && myTurn() && room.state.phase === 'drawn') { send({ type: 'keep' }); paintYou(); } };
  function sayLast() { if (canSayLast(room)) { sound('ultima'); send(lastMove(room), { turn: false }); } }
  function catchSeat(seat) {
    const w = catchable(room, now(), caught).find((x) => x.seat === seat); if (!w) return;
    caught.add(w.key); paintSeats(); closeLocal();
    send({ type: 'catch', window: w.key }, { turn: false }).then((r) => { if (!dead && r && r.ok === false) showSign([{ text: 'Por poco', kind: 'info' }]); });
  }
  function catchKey() {
    if (!room) return false;
    const list = catchable(room, now(), caught);
    if (!list.length) return false;
    if (list.length === 1) return catchSeat(list[0].seat);
    openLocal('pillar', () => ({ el: catchPanel({ people: list.map((x) => person(x.seat)), onPick: catchSeat }), cancel: closeLocal }), () => catchable(room, now(), caught).length > 0);
  }

  /* ═════════ paneles ═════════ */
  function openLocal(key, make, valid = () => true) { local = { key, make, valid }; paintPanel(); }
  function closeLocal() { if (local) { local = null; paintPanel(); } }
  function openColor(id) {
    const wild = card(id), r = roundFromView(room), rest = handIds().filter((x) => x !== id);
    openLocal(`elige:${id}`, () => ({ ...colorPanel({ hand: rest, best: bestColor(r, me()), warn: wild.sign === '+4' && room.state.you.bluff ? room.state.color : null, onPick: (color) => { closeLocal(); playCard(id, { color }); } }), cancel: closeLocal }), () => canPlay(id));
  }
  function openGestures() {
    if (local?.key === 'gestos') return closeLocal();
    const mineThen = myTurn();
    openLocal('gestos', () => ({ ...gesturePanel({ moment: room.you.moment, now, emote: (...what) => { closeLocal(); sendEmote(...what); } }), cancel: closeLocal, from: gestures }), () => mineThen || !myTurn());      // si me llega el turno, se quita de encima de la mesa
  }
  const sendEmote = (...what) => { Promise.resolve(emote(...what)).catch((e) => e?.message && say(e.message)); };
  function openPerson(id) {
    const p = room.people.find((x) => x.id === id); if (!p || me() === null) return;
    openLocal(`persona:${id}`, () => ({ el: mutePanel({ person: p, muted: muted.has(id), onMute: () => { const off = !muted.has(id); if (off) muted.add(id); else muted.delete(id); closeLocal(); Promise.resolve(mute(id, off)).catch(() => {}); if (off) bubbles.clear(id); say(off ? `No verás los emotes de ${p.name}` : `Volverás a ver los emotes de ${p.name}`); } }), cancel: closeLocal }));
  }
  function help() { openTutorial(room?.config.calc ? 'all' : 'cards', { back: deckBack(), specials: true }); }
  const deckBack = () => room?.people.find((p) => p.id === room.host)?.back ?? 'galaxia';

  /** El panel que toca, por orden. Mientras la clave sea la misma no se toca: lo escrito no se pierde al llegar una instantánea. */
  function paintPanel() {
    if (!room) return;
    const s = room.state, mineNow = myTurn(), t = now(), self = room.people.find((p) => p.id === room.you.id);
    if (local && !local.valid(room)) local = null;
    if (good && (t >= good.until || (mineNow && s.phase !== 'play'))) good = null;
    if (room.phase === 'paused' && !room.alone) return panels.set(null);
    if (self?.resting && me() !== null) return panels.set('descanso', () => restPanel({ guide: self.guide, onBack: () => Promise.resolve(here()).then((r) => { if (r?.t === 'tb_room') update(r); }, () => {}) }));
    if (room.phase === 'paused') {
      if (me() !== null && t >= room.alone.canFinishAt && t >= snooze) return panels.set('solos', () => alonePanel({ people: room.people.filter((p) => p.id !== room.you.id && p.seat !== null && !s.gone[p.seat] && (p.resting || !p.connected)), onWait: () => { snooze = now() + TABLE_TIMES.aloneFinishMs; paintPanel(); }, onEnd: () => Promise.resolve(finish()).then((r) => { if (r?.t === 'tb_room' && r.phase === 'playing') update(r); }, () => {}) }));
      return panels.set(local?.key === 'gestos' ? null : local?.key ?? null, local?.make);
    }
    if (s.phase === 'end') return panels.set(room.clock?.kind === 'between' ? `ronda:${s.round.n}` : null, () => { const bar = timeBar(room.clock, t); return { ...roundPanel({ room, bar }), tick: bar.tick, destroy: bar.destroy }; });
    if (mineNow && s.phase === 'solve') return panels.set(`calcula:${s.ask.n}`, solvePanel);
    if (mineNow && s.phase === 'doubt') return panels.set(`duda:${room.turnSeq}`, () => {
      const bar = timeBar(room.clock, t), answer = (type) => { if (!locked()) send({ type }); };
      return { ...doubtPanel({ by: person(s.doubt.by), me: person(me()), color: s.doubt.color, bar, onAccept: () => answer('accept'), onDoubt: () => answer('doubt') }), tick: bar.tick, destroy: bar.destroy };
    });
    if (mineNow && s.phase === 'color') return panels.set(`color:${room.turnSeq}`, () => colorPanel({ hand: handIds(), best: bestColor(roundFromView(room), me()), onPick: (color) => { if (!locked()) send({ type: 'color', color }); } }));
    if (good) return panels.set(`bien:${good.id}:${canSayLast(room)}`, () => { const b = canSayLast(room) ? lastButton(sayLast) : null; return { el: goodPanel({ ...good, last: b && lastRow(b) }), focus: b ?? undefined, open: true }; });
    if (fail) return panels.set(`fallo:${fail.id}`, () => ({ ...failPanel({ ...fail, back: deckBack(), onClose: closeFail }), cancel: closeFail, open: true }));
    if (side) return panels.set(`lado:${side.n}`, sidePanel);
    panels.set(local?.key ?? null, local?.make);
  }
  function closeFail() { fail = null; paintPanel(); }
  function solvePanel() {
    const { ask, top } = room.state, bar = timeBar(room.clock, now()), c = card(top), button = lastButton(sayLast), row = lastRow(button);
    const pad = createPad({ op: ask, card: cartaEl({ color: c.color, sign: c.sign, op: { text: ask.text, mark: ask.mark } }, { title: false }), clock: bar, extra: row, cls: 'is-calcula', onSubmit: (value) => { pad.lock(true); send({ type: 'answer', n: ask.n, value }).then((r) => { if (!r) pad.lock(false); }); } });
    const el = h('div.cmp-marco', { role: 'dialog', aria: { label: '¡A calcular!' } }, pad.el);
    const last = () => { const show = canSayLast(room); row.hidden = !show; pad.el.classList.toggle('has-extra', show); };
    last();
    return { el, focus: pad.box, open: true, tick: bar.tick, update: last, destroy: () => { bar.destroy(); pad.destroy(); } };
  }
  /* «¿Y tú?»: la mía, mientras otra persona hace la suya */
  const sideWindow = () => room.windows.find((w) => w.key.startsWith(`side:${me()}:`));
  function openSide() {
    const s = room.state.side; if (!s || sideDone === s.n || myTurn()) return;
    const w = sideWindow();
    side = { ...s, until: w?.until ?? now() + 20_000, ms: w ? w.until - w.from : 20_000, answered: false };
    paintPanel(); paintYou();
  }
  function closeSide() { if (side) { sideDone = side.n; side = null; paintPanel(); paintYou(); } }
  function sidePanel() {
    const mineNow = side, bar = timeBar({ endsAt: side.until, ms: side.ms }, now());
    const pad = createPad({ op: side, clock: bar, cls: 'is-lado', onSubmit: async (value) => {
      mineNow.answered = true; pad.lock(true);
      const r = await send({ type: 'side', n: mineNow.n, value }, { turn: false });
      if (side !== mineNow) return;
      if (!r || r.ok === false || typeof r.right !== 'boolean') return closeSide();
      sound(r.right ? 'bien' : 'casi');
      pad.destroy(); bar.destroy();
      el.replaceChildren(h('div', { class: ['cmp-calc', r.right ? 'is-good' : 'is-soft'], role: 'status' }, h('p.cmp-calc__casi', r.right ? '¡Bien pensado!' : '¡Casi!'), h('p', { class: opCls(mineNow.text) }, `${mineNow.text} =`, h('b.cmp-calc__buena', String(r.right ? value : r.result))), r.right && r.xp ? h('p.cmp-calc__premio', iconNode('estrella'), `+${r.xp} de experiencia`) : null));
      setTimeout(() => { if (side === mineNow) closeSide(); }, SIDE_MS);
    } });
    const el = h('div.cmp-marco', { role: 'dialog', aria: { label: 'Esta es para ti' } }, h('p.cmp-lado', 'Esta es para ti'), pad.el);
    return { el, focus: pad.box, open: true, cancel: closeSide, tick: (t) => { bar.tick(t); if (t >= mineNow.until && !mineNow.answered) closeSide(); }, destroy: () => { bar.destroy(); pad.destroy(); } };
  }

  /* ═════════ pintar ═════════ */
  const opOf = (id) => { const c = room.state.you?.hand.find((x) => x.id === id); return c?.op ? { text: c.op.short, mark: c.op.shortMark } : null; };
  const draw = (id, op = null) => { const c = card(id); return cartaEl({ color: c.color, sign: c.sign, op }, { title: false }); };
  const spotPile = () => ({ ...L.pile, r: -2 }), spotDeck = () => ({ ...L.deck, r: 0 });
  const spotMe = () => ({ x: L.you.x, y: L.you.y, w: L.av * 0.6, r: 0 });
  const spotSeat = (seat) => (seat === me() ? spotMe() : seats.face(seat) ?? spotDeck());
  const others = () => seatsAround(room.people.filter((p) => p.seat !== null && !room.state.gone[p.seat]).map((p) => p.seat), me() !== null && !room.state.gone[me()] ? me() : null);
  const letter = () => { const c = document.documentElement; return Math.max(1, parseFloat(getComputedStyle(c).fontSize) / 16) * (c.classList.contains('dyslexia') ? 1.08 : 1); };
  let scale = letter(), placed = '';
  function place() {
    if (!room || !W || !H) return false;
    const list = others(), cards = hand.ids.length, key = [W, H, list.length, cards, room.config.calc, me() === null, scale].join();
    if (key === placed) { hand.place(L); return seats.place(L); }
    placed = key;
    L = layout({ w: W, h: H, others: list.length, cards, calc: room.config.calc, watching: me() === null, text: scale });
    root.dataset.form = L.form; root.classList.toggle('is-small', L.small); root.classList.toggle('is-big-text', scale > 1.12); root.classList.toggle('no-point', !L.mine.point); root.classList.toggle('is-low', L.low);
    // cada medida, donde se usa: cambiar una en la raíz obliga a recalcular la mesa entera
    const put = (el, vars) => { for (const [k, v] of Object.entries(vars)) { const t = `${v}px`; if (el.style.getPropertyValue(k) !== t) el.style.setProperty(k, t); } };
    put(root, { '--fx': L.field.x, '--fy': L.field.y, '--fw': L.field.w, '--fh': L.field.h, '--av': L.av, '--pw': L.pw, '--rx': L.rx, '--ry': L.ry, '--cx': L.center.x, '--cy': L.center.y, '--sy': L.sign.y, '--ty': L.mine.y, '--ts': L.mine.size, '--hand-top': L.hand.top });
    put(hand.el, { '--cw': L.hand.cw, '--hand-h': L.hand.height, '--hand-left': L.hand.left, '--hand-w': L.hand.view, '--hand-full': L.hand.width });
    put(youRow, { '--you-h': L.you.h, '--you-b': L.you.bottom });
    root.style.setProperty('--k', String(Math.round((L.ry / L.rx) * 1000) / 1000));
    center.place(L); hand.place(L);
    return seats.place(L);
  }
  function paintSeats() {
    seats.update(room, { order: others(), catchable: catchable(room, now(), caught), skipped, turn: turnOf(room) });
  }
  /** El haz, hacia quien le toca, por el camino más corto. Solo gira: el largo cambia de golpe. */
  let aimed = '', degrees = 0;
  function aim() {
    const turn = turnOf(room), key = turn === null || !L ? '' : `${turn === me() ? -1 : others().indexOf(turn)}:${placed}`;
    if (key === aimed) return;
    const to = key ? beamTo(L, parseInt(key, 10)) : null;
    beam.hidden = !to?.tip;                                  // sin sitio para la punta, un trozo de luz suelto no dice nada
    if (to) {
      const { x, y, r, length } = to, wide = Math.max(34, Math.min(L.av * 1.3, length * 0.5));                  // corto, también estrecho
      degrees = aimed ? degrees + ((((r - degrees) % 360) + 540) % 360) - 180 : r;
      Object.assign(beam.style, { width: `${length}px`, height: `${wide}px`, marginTop: `${-wide / 2}px`, transform: `translate(${x}px,${y}px) rotate(${degrees}deg)` });
    }
    aimed = key;
  }
  function paintHand() {
    const s = room.state, y = s.you;
    if (chosen && (!y || !y.hand.some((c) => c.id === chosen) || (!myTurn() && !s.next?.cards.includes(chosen)))) chosen = null;
    const turn = myTurn() && ['play', 'drawn'].includes(s.phase) && !pending;
    hand.update({ cards: y?.hand ?? [], can: turn ? y.can : s.next?.cards ?? [], mode: turn ? 'mine' : s.next && me() !== null ? 'ahead' : 'wait', chosen, room });
    root.classList.toggle('is-drawn', turn && s.phase === 'drawn');
  }
  let shownSlot = '', shownLine = '', shownBar = '', shownWho = '', bar = null;
  function paintYou() {
    const s = room.state, self = room.people.find((p) => p.id === room.you.id), turn = myTurn(), now2 = status(room, { chosen });
    if (title.textContent !== now2.title) title.textContent = now2.title;
    const lineKey = JSON.stringify(now2.line);
    if (lineKey !== shownLine) { shownLine = lineKey; text.replaceChildren(...now2.line.flatMap((x) => (typeof x === 'string' ? x : x.soon ? [h('i.cme-chapa.is-luego', x.soon), x.then ? h('span.cme__luego', ` ${x.then}`) : ''] : x.color ? h('i', { class: ['cme-chapa', `is-${x.color}`] }, formaEl(x.color, { fill: 'currentColor' }), COLOR_NAMES[x.color]) : h('i.cme-chapa.is-blanca', x.sign)))); }
    root.classList.toggle('is-mine', turn); root.classList.toggle('is-watching', me() === null);
    const y = s.you, last = canSayLast(room) && s.phase !== 'solve' && !good, waiting = locked();
    const which = me() === null ? 'mira' : turn && s.phase === 'drawn' && !waiting ? 'robada' : last ? 'ultima' : s.side && sideDone !== s.side.n && !side && !turn && s.phase !== 'end' ? `lado:${s.side.n}` : '';
    if (which !== shownSlot) {
      const had = slot.contains(document.activeElement);
      shownSlot = which; root.classList.toggle('has-slot', Boolean(which) && which !== 'mira');
      slot.replaceChildren(...(which === 'robada' ? [h('span.cme__dos', Button({ label: 'Echarla', size: 'sm', variant: 'success', onClick: () => tapCard(room.state.you.drawn), attrs: { 'data-act': 'echarla' } }), Button({ label: 'Me la quedo', size: 'sm', variant: 'secondary', onClick: keepCard, attrs: { 'data-act': 'quedarla' } }))]
        : which === 'ultima' ? [lastButton(sayLast, 'cme__ultima')] : which.startsWith('lado') ? [Button({ label: '¿Y tú?', icon: self ? avatarWithFrame(self.avatar, null, { size: null }) : 'cerebro', variant: 'paper', size: 'sm', class: 'cme__ytu', onClick: openSide, attrs: { 'data-act': 'ytu' } })] : which === 'mira' ? [h('span.cme__mirando', iconNode('ojo'), 'Estás mirando')] : []));
      if (had) focusBack();
    }
    mine.hidden = !which.startsWith('lado') || !sign.hidden; if (!mine.hidden) { mine.lastChild.textContent = `${s.side.text} = ?`; mine.classList.toggle('is-words', /\p{L}/u.test(s.side.text)); }
    count.hidden = me() === null; if (y) { number.textContent = String(y.hand.length); word.hidden = y.hand.length <= 12; count.setAttribute('aria-label', `Tienes ${plural(y.hand.length)}`); }
    faceBox.classList.toggle('is-last', Boolean(y && s.called[me()] && s.counts[me()] === 1));
    if (self && !faceBox.firstChild) { faceBox.append(avatarWithFrame(self.avatar, null, { size: null })); if (self.seat !== null) faceBox.style.setProperty('--pc', SEAT_COLORS[self.seat]); }
    faceBox.hidden = !self || me() === null;
    // al lado de «Le toca a Leo», la cara de Leo; la mía se va junto a mis cartas
    const at = turnOf(room), who = at === null || at === me() || self?.resting ? null : person(at), whoKey = who ? `${who.seat}:${who.avatar}` : '';
    if (whoKey !== shownWho) { shownWho = whoKey; whoBox.hidden = !who; root.classList.toggle('is-theirs', Boolean(who)); whoBox.replaceChildren(...(who ? [avatarWithFrame(who.avatar, null, { size: null })] : [])); if (who) whoBox.style.setProperty('--pc', SEAT_COLORS[who.seat]); }
    const barKey = turn && room.clock?.endsAt && s.phase !== 'solve' ? `${room.clock.endsAt}` : '';
    if (barKey !== shownBar) { shownBar = barKey; bar?.destroy(); bar = barKey ? timeBar({ ...room.clock, seconds: false }, now()) : null; track.replaceChildren(...(bar ? [bar.el] : [])); track.hidden = !bar; }
    setGuide(self?.guide ?? null, now2.mood);
  }
  /** Lo que dice el guía al empezar mi turno, cuando se quita el cartel. */
  function turnTip() {
    const y = room.state.you;
    if (!myTurn() || locked() || room.state.phase !== 'play') return;
    if (!y.can.length && !room.state.debt) think('¡A por una carta!'); else if (y.canCall) think('¡Dilo antes de echarla!');
  }
  function setGuide(id, mood) {
    if (!guide || (id ?? null) !== guideId) { guide?.destroy(); guideId = id ?? null; guideMood = mood; guide = createGuide({ ...(id ? { guide: id } : {}), size: '100%', mood, title: null }); guideBox.replaceChildren(guide.el); return; }
    if (guideMood !== mood) guide.setMood(guideMood = mood);
  }
  function setLine(t) { line = t; solved.hidden = !t; if (t) solved.textContent = t; }

  function paint() {
    if (!room || dead) return;
    const s = room.state;
    root.classList.remove('is-empty'); root.dataset.color = s.color ?? ''; root.dataset.dir = String(s.dir); root.dataset.phase = s.phase; root.classList.toggle('is-paused', room.phase === 'paused'); root.classList.toggle('is-calc', room.config.calc);
    const name = room.config.calc ? 'Con cálculo' : 'Partida normal'; if (mode.firstChild.textContent !== name) mode.firstChild.textContent = name;
    const sub = `${room.code}${s.round.of > 1 ? ` · Ronda ${s.round.n} de ${s.round.of}` : ''}`; if (code.textContent !== sub) code.textContent = sub;
    lap.hidden = !s.lap;
    paintSeats(); paintHand();
    if (place()) paintSeats();
    aim();
    const turn = myTurn() && s.phase === 'play';
    center.update(room, { mine: turn, glow: turn && !pending && !s.you.can.length, back: deckBack(), keepTop: Boolean(pending) });
    paintYou(); paintPanel(); panels.update(room);
  }

  /* ═════════ carteles, bocadillo y voz ═════════ */
  let signTimer = 0, signs = [], bubbleTimer = 0, tipDue = false;
  let call = null, callTimer = 0;                          // «¡Te toca!» que aún no se ha visto entero: { text, at, on }
  const signArt = { turn: 'recargar' }, inBand = () => Boolean(L?.mine.band);
  const pop = (el, turn = '') => { if (!still()) animate(el, [{ opacity: 0, transform: `scale(.5) ${turn}` }, { opacity: 1, transform: 'scale(1.08)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'out', fill: 'none' }); };
  function putSign(p, ms, then) {
    root.classList.add('has-sign'); sign.hidden = false; sign.classList.toggle('es-mio', p.kind === 'mio');
    hush(); mine.hidden = true;
    sign.replaceChildren(h('div', { class: ['cme-cartel', `is-${p.kind}`] }, p.color ? formaEl(p.color, { fill: 'currentColor' }) : signArt[p.kind] ? iconNode(signArt[p.kind]) : null, h('span', p.text)));
    if (p.color) sign.firstChild.classList.add(`is-${p.color}`);
    pop(sign.firstChild, 'rotate(-4deg)');
    clearTimeout(signTimer); signTimer = setTimeout(then, ms);
  }
  function hideSign() { clearTimeout(signTimer); root.classList.remove('has-sign'); sign.classList.remove('es-mio'); sign.hidden = true; if (room) paintYou(); }
  function showSign(list) {
    if (call?.on && !inBand()) call.on = false;            // pasa algo suelto en mi turno: después, otra vez «¡Te toca!»
    signs = list.slice(0, call ? 1 : 2); nextSign();
  }
  function nextSign() {
    const p = signs.shift(), n = p?.text.length, behind = signs.length > 0 || (call !== null && !inBand());
    if (p) return putSign(p, Math.max(p.ms ?? 0, behind ? Math.max(POSTER_MS * 0.8, n * 40) : Math.max(POSTER_MS, 700 + n * 45)), nextSign);
    hideSign();
    if (!sayCall()) calm();
  }
  /**
   * «¡Te toca!», en grande. En la mesa, detrás del cartel de lo que acaba de pasar (`wait`); en un móvil, en mi franja y a la vez que él. Si no lo puedo ver
   * (otra pestaña, un panel delante), espera a que pueda. `after`: lo que falta para que acabe el reparto
   */
  function callMe(text, after, wait) {
    const band = inBand();
    dropCall(); call = { text, at: performance.now() + (band ? after : 0), on: false };
    if (!band && !wait && !sign.hidden) { signs = []; hideSign(); }                             // el de antes ya se ha visto
    if (band && after) callTimer = setTimeout(sayCall, after + 20); else if (band || !wait) sayCall();
  }
  function sayCall() {
    if (dead || !L || !call || call.on || performance.now() < call.at || !myTurn() || locked() || room.state.phase !== 'play') return false;
    if (document.hidden || panels.open || anyModalOpen() || (!inBand() && (!sign.hidden || signs.length > 0))) return false;
    call.on = true;
    const over = () => { dropCall(); calm(); };
    if (!inBand()) { putSign({ text: call.text, kind: 'mio' }, MINE_SIGN_MS, over); return true; }
    yell.textContent = call.text; yell.classList.toggle('is-larga', call.text.length > 10); yell.hidden = false; root.classList.add('is-grito'); pop(yell);
    clearTimeout(callTimer); callTimer = setTimeout(over, MINE_SIGN_MS);
    return true;
  }
  function dropCall() {
    clearTimeout(callTimer); call = null;
    if (!yell.hidden) { yell.hidden = true; root.classList.remove('is-grito'); }
    if (sign.classList.contains('es-mio')) hideSign();
  }
  /** «¡Te toca!» se quita en cuanto juego, o si ya no me toca. Los demás carteles acaban su rato. */
  function dropTurnSign() { tipDue = false; dropCall(); }
  /** Con todo dicho, el consejo del guía. */
  function calm() { if (tipDue && !call && sign.hidden) { tipDue = false; turnTip(); } }
  function think(t) { if (!sign.hidden) return; clearTimeout(bubbleTimer); bubble.textContent = t; bubble.hidden = false; if (!still()) animate(bubble, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'out', fill: 'none' }); bubbleTimer = setTimeout(hush, Math.max(BUBBLE_MS, 900 + t.length * 45)); }
  function hush() { clearTimeout(bubbleTimer); bubble.hidden = true; }
  /** Algo que se dice en la mesa y también al lector. */
  function say(t) { signs = []; tipDue = false; hideSign(); dropCall(); think(t); voice.say(t, true); }
  const announce = (t) => voice.say(t, true);
  function why(id) { const t = sayWhy(room, id); if (t) say(t); }
  const seatOf = (id) => room.people.find((p) => p.id === id)?.seat ?? null;
  const bubbles = emoteBubbles({
    look: 'cartas', muted: (id) => muted.has(id), me: () => room?.you.id, name: (id) => room.people.find((p) => p.id === id)?.name, moment: () => room.you.moment, clap: (to) => tableSends(sendEmote).onEmote({ ...CLAP, to }),
    avoid: '.cme__mano, .cme__centro, .cme__sitio, .cme__placa, .cme__yo, .cmp, .cme__cartel, .cme__dice', anchor: (id) => { const seat = seatOf(id); return seat === null ? null : seat === me() ? faceBox : seats.box(seat); },
  });
  const offEmotes = emotesSwitch((yes) => { gestures.classList.toggle('es-apagado', !yes); if (!yes && local?.key === 'gestos') closeLocal(); });

  /* ═════════ lo que ha pasado ═════════ */
  /** Mueve lo que cuentan los sucesos. La mesa ya está pintada. Devuelve cuánto dura. */
  function moveCards(before, wasHand, linked) {
    let t = before.first && !still() ? 220 : 0;               // recién abierta: se reparte cuando ya se ha pintado
    const seat = me(), fresh2 = handIds().filter((id) => !wasHand.has(id)), used = new Set();
    const takeMine = (n) => { const out = fresh2.filter((id) => !used.has(id)).slice(0, n); for (const id of out) used.add(id); return out; };
    for (const e of room.events) {
      if (e.t === 'deal') {
        const list = [...others(), ...(seat === null ? [] : [seat])], total = e.n * list.length, step = dealStep(total), cards = takeMine(99);
        sound('reparte', { n: still() ? 1 : total, step: step / 1000 });
        for (let i = 0, k = 0; i < e.n; i++) for (const who of list) {
          const delay = t + step * k++;
          if (who !== seat) flights.fly({ from: spotDeck(), to: { ...spotSeat(who), r: 14 }, back: () => reversoEl(deckBack()), ms: DEAL_MS, delay });
          else if (cards[i]) dealt(cards[i], delay, DEAL_MS);
        }
        t += step * total + DEAL_MS;
      } else if (e.t === 'flip') {
        center.hold();
        flights.fly({ from: spotDeck(), to: spotPile(), front: () => draw(e.card), back: () => reversoEl(deckBack()), flip: true, ms: ANIM.flip, delay: t, onLand: () => { center.release(); center.settle(); } });
        sound('cae', { delay: (t + ANIM.flip) / 1000 }); t += ANIM.flip;
      } else if (e.t === 'play') {
        const own = e.seat === seat;
        if (own && linked?.id === e.card) { if (!linked.landed) t = Math.max(t, MINE_MS.fly); continue; }            // ya va por el aire desde que la he tocado
        const from = own ? before.spots.get(e.card) ?? spotMe() : { ...spotSeat(e.seat) };
        center.hold();
        flights.fly({ from, to: spotPile(), front: () => draw(e.card), back: own ? null : () => reversoEl(person(e.seat)?.back), flip: !own, ms: own ? MINE_MS.fly : ANIM.play, delay: t, onLand: () => { center.release(); center.settle(); } });
        sound('cae', { delay: (t + ANIM.play) / 1000 }); t += ANIM.play;
      } else if (e.t === 'draw' && e.n) {
        const step = Math.min(ANIM.drawEach, ANIM.max / e.n), cards = e.seat === seat ? takeMine(e.n) : [];
        for (let i = 0; i < e.n; i++) {
          const delay = t + step * i;
          if (cards[i]) dealt(cards[i], delay, ANIM.drawEach); else flights.fly({ from: spotDeck(), to: { ...spotSeat(e.seat), r: 12 }, back: () => reversoEl(deckBack()), ms: ANIM.drawEach, delay });
          sound('roba', { delay: delay / 1000 });
        }
        t += eventMs(e);
      } else if (e.t === 'reshuffle') {
        for (let i = 0; i < 4; i++) flights.fly({ from: spotPile(), to: spotDeck(), back: () => reversoEl(deckBack()), ms: 340, delay: t + i * 80 });
        t += eventMs(e);
      } else if (e.t === 'swap' || e.t === 'rotate') {
        const ring = [...(seat === null ? [] : [seat]), ...others()], pairs = e.t === 'swap' ? [[e.seat, e.with], [e.with, e.seat]] : ring.map((who, i) => [who, ring[(i + e.dir + ring.length) % ring.length]]);
        for (const [a, b] of pairs) for (let i = 0; i < 3; i++) flights.fly({ from: spotSeat(a), to: spotSeat(b), back: () => reversoEl(person(a)?.back), ms: 900, delay: t + i * 110, lift: 60 });
        if (pairs.some(([, b]) => b === seat)) { const cards = takeMine(99); for (const id of cards) hand.hold(id); setTimeout(() => { for (const id of cards) hand.release(id); }, still() ? 0 : t + 1000); }
        t += eventMs(e);
      } else t += e.t === 'solved' || e.t === 'end' ? 0 : Math.min(eventMs(e), 700);
      if (SOUND[e.t] && !(e.t === 'call' && e.seat === seat)) sound(SOUND[e.t], { delay: Math.max(0, t - eventMs(e)) / 1000 });
      if (e.t === 'skipped' && (e.why === 'skip' || e.why === 'turn')) sound('salta', { delay: t / 1000 });
      if (e.t === 'play' && card(e.card).wild) sound('color', { delay: t / 1000 });
      if (e.t === 'doubted' && e.ok) sound('farol', { delay: t / 1000 });
    }
    return Math.min(t, ANIM.deal + 900);
  }
  function dealt(id, delay, ms) {
    const to = hand.spot(id); if (!to) return;
    hand.hold(id);
    flights.fly({ from: spotDeck(), to, front: () => draw(id, opOf(id)), back: () => reversoEl(deckBack()), flip: true, ms, delay, onLand: () => hand.release(id) });
  }
  /** Lo que importa aunque no se anime: mi cuenta, a quién han saltado, y los ánimos de después de un fallo. */
  function absorb(before) {
    const seat = me();
    for (const e of room.events) {
      if (e.t !== 'solved' || e.seat !== seat || seat === null) continue;
      const drawn = room.events.find((x) => x.t === 'draw' && x.seat === seat && x.why === 'wrong')?.n ?? 0, mark = before?.state.ask?.mark ?? -1;
      if (e.ok) { good = { id: room.seq, text: e.text, result: e.result, until: now() + TIMES.right }; setTimeout(() => { if (!dead && good && now() >= good.until - 20) { good = null; paintPanel(); paintYou(); } }, TIMES.right + 10); sound('bien'); }
      else { fail = { id: room.seq, cardId: before?.state.ask?.card ?? room.state.top, text: e.text, mark, result: e.result, value: e.value, trick: e.trick, drawn, again: room.state.counts[seat] === drawn }; sound('casi'); }
      side = null;
    }
    const out = room.events.filter((e) => e.t === 'skipped' && e.seat !== seat).map((e) => e.seat);
    if (out.length) { skipped = new Set(out); clearTimeout(skipTimer); skipTimer = setTimeout(() => { skipped = new Set(); if (!dead) paintSeats(); }, 1900); }
  }

  /* ═════════ una instantánea ═════════ */
  function show(next, { move }) {
    if (dead) return 0;
    const before = room ? { state: room.state, spots: new Map(hand.ids.map((id) => [id, hand.spot(id)])) } : null, was = room, sameSeq = was?.seq === next.seq && was?.code === next.code;
    const wasHand = new Set(was?.state.you ? handIds() : []), first = !was;
    const sample = next.now - Date.now(); if (offset === null || Math.abs(sample - offset) > 5000 || sample > offset) offset = sample;
    const wasMine = was ? myTurn() && ['play', 'drawn'].includes(was.state.phase) : false;
    room = next;
    if (sameSeq) room = { ...next, events: [] };
    // la que he echado: confirmada, si ya no está en mi mano; si la mesa ha seguido y sigue en ella, no ha valido; si no ha cambiado el turno, se espera
    let linked = null;
    if (pending) {
      if (!handIds().includes(pending.id)) { linked = pending; pending = null; }
      else if (room.turnSeq !== pending.turnSeq) { center.pull(pending.id); hand.release(pending.id); pending = null; }
    }
    if (busy !== null && busy !== room.turnSeq) busy = null;
    if (!sameSeq) absorb(before);
    const turnNow = myTurn();
    if (turnNow && ['play', 'drawn', 'doubt', 'color'].includes(room.state.phase)) { if (fail) { setLine(`${fail.text} = ${fail.result}`); fail = null; } if (side) { sideDone = side.n; side = null; } }
    if (side && !side.answered && !room.state.side) side = null;
    if (line && !turnNow && was && wasMine) setLine(null);
    if (room.phase !== 'paused') snooze = 0;
    paint();
    // entre dos, tras un Salta o un Cambio vuelve a tocarme: no ha dejado de ser mi turno, pero empieza otro. O me quedé sin red en uno mío y vuelvo en otro
    const mineAgain = room.events.some((e) => e.t === 'turn' && e.seat === me()), again = turnNow && wasMine && room.state.phase === 'play' && (mineAgain || (room.turnSeq !== was.turnSeq && room.seq > was.seq + 1));
    if (!turnNow) dropTurnSign();
    let calls = false;
    if (turnNow && (!wasMine || again)) { turnStarts(first); calls = !sameSeq && room.state.phase === 'play' && (!chosen || room.state.you.hand.length === 2); }
    const dealing = room.events.some((e) => e.t === 'deal'), live = move && L && (!first || dealing);        // al entrar con la partida empezada no se repite lo último
    const ms = live ? moveCards(before ?? { spots: new Map(), first: true }, dealing ? new Set() : wasHand, linked) : 0;
    if (!sameSeq) {
      const list = room.events.filter((e) => live || e.t === 'caught' || e.t === 'doubted' || (e.seat === me() && e.t === 'skipped')).map((e) => { const p = poster(e, room); return p && { ...p, rank: BIG.indexOf(e.t), color: p.kind === 'color' ? e.color : null }; }).filter(Boolean).sort((a, b) => a.rank - b.rank);
      // empieza mi turno: «¡Te toca!». Si en la mesa ya lo dice el cartel de lo que ha pasado, basta con él
      const mineToo = calls && (inBand() || !list.some((p) => /Te toca/.test(p.text)));
      if (calls) tipDue = true;
      if (calls && dealing && list.length) list[0].ms = ms;               // «Repartiendo…», mientras se reparte
      if (mineToo) callMe(again && mineAgain ? '¡Otra vez tú!' : '¡Te toca!', dealing ? ms : 0, list.length > 0);
      if (list.length) showSign(list);
      const tell = spoken(room, { chosen });
      voice.say(tell.text, tell.mine);
      const readKey = `${room.turnSeq}:${room.state.phase}`;
      if (readKey !== lastRead) { lastRead = readKey; if (settings?.voice !== false) voice.read(readAloud(room)); }
      const mood = room.events.some((e) => e.t === 'play' && ['+2', '+4'].includes(card(e.card).sign)) ? 'surprised' : room.events.some((e) => e.t === 'solved' && e.seat === me() && e.ok) ? 'cheer' : room.events.some((e) => e.t === 'end' && e.winners.includes(me())) ? 'celebrate' : null;
      if (mood) guide.setMood(mood, 2200);
    }
    schedule();
    return ms;
  }
  let lastRead = '';
  function turnStarts(first) {
    if (!first) sound('turno');
    clearTimeout(autoTimer);
    if (!chosen) return;
    if (room.state.phase !== 'play' || !room.state.you.can.includes(chosen)) { chosen = null; return void paintHand(); }
    const id = chosen, at = room.turnSeq, cards = room.state.you.hand.length;
    if (cards === 2) return void hand.reveal(id);                                                  // levantada, junto a «¡Última!»: que dé tiempo a avisar
    if (card(id).wild && cards > 1) { autoTimer = setTimeout(() => { if (!dead && room.turnSeq === at && chosen === id) openColor(id); }, AUTO_MS); return; }
    autoTimer = setTimeout(() => { if (!dead && room.turnSeq === at && chosen === id) playCard(id); }, AUTO_MS);
  }

  /* ═════════ el reloj de la mesa ═════════ */
  let windowTimer = 0;
  /** «¡Te pillé!» sale y se va a su hora, no al siguiente latido. */
  function schedule() {
    clearTimeout(windowTimer);
    const t = now(), at = nextWindow(room, t);
    if (at !== null) windowTimer = setTimeout(() => { if (!dead) { paintSeats(); schedule(); } }, Math.max(15, at - t + 10));
  }
  const beat = setInterval(() => {
    if (!room || document.hidden) return;
    const t = now(), c = room.clock;
    if (c?.endsAt && c.seat !== null && c.seat !== me()) seats.ring((c.endsAt - t) / c.ms);
    bar?.tick(t); panels.tick(t); sayCall();
    if (room.phase === 'paused' && !panels.open) paintPanel();
  }, 250);

  /* ═════════ teclado, foco y tamaño ═════════ */
  function focusBack() { if (dead || anyModalOpen() || panels.open) return; if (!hand.focus()) center.deck.focus({ preventScroll: true }); }
  const offKeys = keys.bind({
    r: () => { if (!room || panels.open || me() === null) return false; drawCard(); },
    u: () => { if (!room || !canSayLast(room)) return false; sayLast(); },
    p: catchKey,
  }, { base: true });      // debajo de la ventana que quede de la pantalla anterior: si no, se irían con ella
  const measure = () => { const r = host.getBoundingClientRect(), w = Math.round(r.width), k = Math.round(r.height); if (w === W && k === H) return; W = w; H = k; if (room) { flights.land(); paint(); } };
  const ro = new ResizeObserver(measure); ro.observe(host);
  const mo = new MutationObserver(() => { const n = letter(); if (n !== scale) { scale = n; if (room) paint(); } }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  measure();

  const queue = queueOf({ show, urgent: (next) => !room || next.phase !== room.phase || (next.you.seat !== null && next.clock?.seat === next.you.seat && !myTurn()), cut: () => { flights.land(); hand.releaseAll(); center.release(); } });
  const offSeen = on(document, 'visibilitychange', () => { if (!document.hidden) queue.flush(); });
  let newest = -1, newestCode = null;
  function update(next) {
    if (dead || !next?.state) return;
    if (next.you.muted) muted = new Set(next.you.muted);
    if (newestCode === next.code && next.seq < newest) return;                                        // ha llegado tarde: ya se ha visto algo más nuevo
    const again = newestCode === next.code && next.seq === newest; newest = next.seq; newestCode = next.code;
    if (again) { if (room?.seq === next.seq) { room = next; paint(); } return; }
    queue.push(next);
  }
  return {
    update,
    async end(next) {
      if (dead) return;
      queue.flush(); const moving = !document.hidden && newest !== next.seq; newest = next.seq; newestCode = next.code;
      local = null; side = null; fail = null; good = null; panels.set(null);
      const ms = show(next, { move: moving });
      if (!moving) return;
      if (next.final?.winners.includes(next.you.seat)) { sound('ronda', { delay: ms / 1000 }); guide.setMood('celebrate'); }
      await wait(Math.min(END_MAX_MS, ms + (still() ? 900 : 1300)));
    },
    emote(msg) { if (!dead && room) bubbles.show(msg); },
    destroy() {
      if (dead) return;
      dead = true;
      clearInterval(beat); for (const t of [autoTimer, windowTimer, signTimer, callTimer, bubbleTimer, skipTimer]) clearTimeout(t);
      queue.clear(); flights.clear(); panels.clear(); bubbles.destroy(); offEmotes(); bar?.destroy(); guide?.destroy(); voice.stop(); offKeys(); offSeen(); ro.disconnect(); mo.disconnect();
      host.replaceChildren();
    },
  };
}
